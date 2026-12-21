// Firebase Authentication + Firestore wrapper.
// Works without keys: pages show a notice and the rest of the site still functions.
//
// Roles
//   master   full control (accounts listed in config.js adminEmails and in the Firestore isMaster() rule)
//   manager  limited by city and area; created by the master admin in admin.html (collection "managers")
//   user     everyone else (customers, providers, guests)
(function () {
  const C = window.DWAARSEVA || {};
  const cfg = C.firebase || {};
  const configured = !!cfg.apiKey && !/^YOUR_/.test(cfg.apiKey) && typeof firebase !== "undefined";

  const listeners = [];
  const api = {
    configured,
    user: null,
    role: null,      // "master" | "manager" | null
    manager: null,   // manager document data when role === "manager"
    // Callbacks receive the signed-in person, or null for guests (anonymous accounts count as guests).
    onChange(cb) { listeners.push(cb); cb(api.user && !api.user.isAnonymous ? api.user : null); },
    isStaff() { return api.role === "master" || api.role === "manager"; },
    // Overwritten below when Firebase is configured.
    listLocations: async () => [],
  };
  window.dwAuth = api;
  // Resolves once Firebase has reported the first sign-in state (signed in, guest or nobody).
  let resolveReady;
  api.ready = new Promise((r) => { resolveReady = r; });

  const slug = (s) => String(s || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  api.slug = slug;
  api.areaKey = (city, area) => city + "|" + area;

  const authLink = document.getElementById("auth-link");
  const realUser = (u) => (u && !u.isAnonymous ? u : null); // guests are anonymous accounts

  function paintHeader(user) {
    if (!authLink) return;
    if (realUser(user)) {
      authLink.textContent = "Logout";
      authLink.href = "#";
      authLink.onclick = (e) => { e.preventDefault(); api.signOut().then(() => (location.href = "index.html")); };
    } else {
      authLink.textContent = "Login";
      authLink.href = document.body.dataset.login || "login.html";
      authLink.onclick = null;
    }
    const old = document.getElementById("admin-link");
    if (old) old.remove();
    if (api.isStaff()) {
      const a = document.createElement("a");
      a.id = "admin-link";
      a.href = "admin.html";
      a.textContent = api.role === "master" ? "Admin" : "Manager";
      authLink.parentNode.insertBefore(a, authLink);
    }
  }
  paintHeader(null);
  if (!configured) { resolveReady(); return; }

  firebase.initializeApp(cfg);
  const auth = firebase.auth();
  const db = firebase.firestore();
  const SV = () => firebase.firestore.FieldValue.serverTimestamp();
  const DEL = () => firebase.firestore.FieldValue.delete();
  const pick = (src, keys) => { const o = {}; keys.forEach((k) => { if (k in src) o[k] = src[k]; }); return o; };
  // Shared with shop.js (listings, orders, enquiries).
  api.db = db; api.sv = SV; api.del = DEL; api.pick = pick;
  const ts = (b) => (b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : Date.now());

  api.signIn = (email, pw) => auth.signInWithEmailAndPassword(email, pw);
  api.signUp = async (name, email, pw) => {
    const cred = await auth.createUserWithEmailAndPassword(email, pw);
    if (name) await cred.user.updateProfile({ displayName: name });
    return cred;
  };
  api.google = () => auth.signInWithPopup(new firebase.auth.GoogleAuthProvider());
  api.reset = (email) => auth.sendPasswordResetEmail(email);
  api.signOut = () => auth.signOut();

  // Guests who book without an account get an anonymous Firebase user, so their booking can be saved
  // and seen by managers. Needs "Anonymous" enabled under Authentication > Sign-in method.
  api.ensureUser = async () => {
    if (api.user) return api.user;
    const cred = await auth.signInAnonymously();
    api.user = cred.user;
    return cred.user;
  };

  const adminEmails = [].concat(C.adminEmails || []).map((e) => String(e).toLowerCase());
  api.isAdmin = (u) => !!u && !!u.email && u.emailVerified && adminEmails.includes(u.email.toLowerCase());
  const myEmail = () => String((api.user && api.user.email) || "").toLowerCase();

  async function resolveRole(user) {
    api.role = null;
    api.manager = null;
    if (!user || user.isAnonymous) return;
    if (api.isAdmin(user)) { api.role = "master"; return; }
    if (!user.emailVerified || !user.email) return;
    try {
      const d = await db.collection("managers").doc(user.email.toLowerCase()).get();
      if (d.exists) { api.role = "manager"; api.manager = d.data(); }
    } catch (_) { /* not a manager */ }
  }

  // ---- Locations (public read, master write) ----
  api.listLocations = async () => {
    const snap = await db.collection("locations").get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => String(a.city).localeCompare(String(b.city)));
  };
  api.saveLocation = (city, areas) =>
    db.collection("locations").doc(slug(city)).set({ city, areas, updatedAt: SV() });
  api.deleteLocation = (id) => db.collection("locations").doc(id).delete();

  // ---- Managers (master only) ----
  api.listManagers = async () => {
    const snap = await db.collection("managers").get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  };
  api.saveManager = (m) => {
    const email = String(m.email).trim().toLowerCase();
    return db.collection("managers").doc(email).set({
      email, name: m.name || "", cities: m.cities || [], areaKeys: m.areaKeys || [], updatedAt: SV(),
    });
  };
  api.deleteManager = (email) => db.collection("managers").doc(String(email).toLowerCase()).delete();

  // ---- Bookings ----
  // All bookings live in one top-level collection. Firestore rules (SETUP.md) let owners read their own,
  // the master read and change all, and managers read and change those inside their city or area scope.
  api.saveBooking = async (data) => {
    const u = await api.ensureUser();
    return db.collection("bookings").add({
      ...data,
      uid: u.uid,
      email: u.email || "",
      status: "requested",
      createdAt: SV(),
    });
  };
  api.listBookings = async () => {
    const snap = await db.collection("bookings").where("uid", "==", api.user.uid).get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => ts(b) - ts(a)).slice(0, 20);
  };
  // Owner edits: only these fields can change (enforced by Firestore rules).
  const EDITABLE = ["plan", "date", "slot", "community", "flat", "message"];
  api.updateMyBooking = (id, fields) => {
    const clean = pick(fields, EDITABLE);
    clean.updatedAt = SV();
    return db.collection("bookings").doc(id).update(clean);
  };
  api.cancelMyBooking = (id) =>
    db.collection("bookings").doc(id).update({ status: "cancelled", updatedAt: SV() });

  // One query per city or area in the manager's scope (Firestore rules cannot filter, so queries must match them).
  function scopeQueries(col, m) {
    const qs = [];
    (m.cities || []).forEach((c) => qs.push(db.collection(col).where("city", "==", c)));
    (m.areaKeys || []).forEach((k) => qs.push(db.collection(col).where("areaKey", "==", k)));
    return qs;
  }
  async function runMerged(qs, limit) {
    const snaps = await Promise.all(qs.map((q) => q.limit(limit).get()));
    const map = new Map();
    snaps.forEach((s) => s.docs.forEach((d) => map.set(d.id, { id: d.id, ...d.data() })));
    return [...map.values()];
  }

  // Master sees everything; a manager sees only bookings inside their scope.
  api.listStaffBookings = async () => {
    if (api.role === "master") {
      const snap = await db.collection("bookings").orderBy("createdAt", "desc").limit(500).get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    if (api.role === "manager") {
      const rows = await runMerged(scopeQueries("bookings", api.manager), 300);
      return rows.sort((a, b) => ts(b) - ts(a));
    }
    return [];
  };
  const STAFF_BOOKING_FIELDS = ["status", "date", "slot", "price", "name", "phone", "plan", "community", "flat", "message", "claimedBy", "claimedByName", "agreedAt"];
  api.STAFF_BOOKING_FIELDS = STAFF_BOOKING_FIELDS;
  api.updateBooking = (id, fields) =>
    db.collection("bookings").doc(id).update({ ...pick(fields, STAFF_BOOKING_FIELDS), updatedAt: SV() });
  api.claimBooking = (id) =>
    api.updateBooking(id, { claimedBy: myEmail(), claimedByName: (api.user.displayName || api.user.email || "").slice(0, 80) });
  api.releaseBooking = (id) => api.updateBooking(id, { claimedBy: "", claimedByName: "" });

  // ---- Service providers ----
  // providers/{uid}                 public-ish profile. Managers in scope can read it.
  // providers/{uid}/private/info    PAN, Aadhaar last 4, bank and UPI. Only the provider and the master can read it.
  // providers/{uid}/payments        payment records added by the master; the provider can read them.
  // providers/{uid}/attachments     quotations and files.
  // coverage/{uid}__{area}          one record per area a provider serves, so managers can find providers by scope.
  const MAIN_FIELDS = ["name", "phone", "address", "service", "details", "photo", "cities", "areaKeys"];
  const PRIVATE_FIELDS = ["pan", "aadhaarLast4", "accountHolder", "accountNumber", "ifsc", "bankName", "upi"];

  api.getProvider = async () => {
    const ref = db.collection("providers").doc(api.user.uid);
    const d = await ref.get();
    if (!d.exists) return null;
    const data = { id: d.id, ...d.data() };
    try {
      const p = await ref.collection("private").doc("info").get();
      if (p.exists) PRIVATE_FIELDS.forEach((k) => { if (p.data()[k] !== undefined) data[k] = p.data()[k]; });
    } catch (_) { /* private details not saved yet */ }
    return data;
  };

  async function syncCoverage(areaKeys) {
    const uid = api.user.uid;
    const existing = await db.collection("coverage").where("uid", "==", uid).get();
    const have = new Set(existing.docs.map((d) => d.id));
    const want = new Map((areaKeys || []).map((k) => [uid + "__" + slug(k), k]));
    const batch = db.batch();
    existing.docs.forEach((d) => { if (!want.has(d.id)) batch.delete(d.ref); });
    want.forEach((k, id) => {
      if (!have.has(id)) batch.set(db.collection("coverage").doc(id), { uid, city: k.split("|")[0], areaKey: k });
    });
    await batch.commit();
  }

  api.createProvider = async (data) => {
    const ref = db.collection("providers").doc(api.user.uid);
    await ref.set({
      ...pick(data, MAIN_FIELDS),
      uid: api.user.uid,
      email: api.user.email || "",
      verified: false,
      aadhaarVerified: false,
      active: false,
      rating: 0,
      servicesCount: 0,
      createdAt: SV(),
      updatedAt: SV(),
    });
    await ref.collection("private").doc("info").set({ ...pick(data, PRIVATE_FIELDS), updatedAt: SV() });
    await syncCoverage(data.areaKeys);
  };
  api.updateProvider = async (data) => {
    const ref = db.collection("providers").doc(api.user.uid);
    // Older profiles kept ID and bank details in the main record. Remove them from there.
    const legacy = {};
    PRIVATE_FIELDS.forEach((k) => { legacy[k] = DEL(); });
    await ref.update({ ...pick(data, MAIN_FIELDS), ...legacy, updatedAt: SV() });
    await ref.collection("private").doc("info").set({ ...pick(data, PRIVATE_FIELDS), updatedAt: SV() }, { merge: true });
    await syncCoverage(data.areaKeys);
  };
  api.setProviderActive = (active) =>
    db.collection("providers").doc(api.user.uid).update({ active: !!active, updatedAt: SV() });
  api.listMyPayments = async () => {
    const snap = await db.collection("providers").doc(api.user.uid).collection("payments").orderBy("createdAt", "desc").limit(200).get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  };

  // Attachments (images or PDFs stored as data URLs). uid defaults to the signed-in provider.
  const attCol = (uid) => db.collection("providers").doc(uid || api.user.uid).collection("attachments");
  api.listAttachments = async (uid) => {
    const snap = await attCol(uid).orderBy("createdAt", "desc").limit(20).get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  };
  api.addAttachment = (a) =>
    attCol().add({ name: a.name, type: a.type, size: a.size, data: a.data, createdAt: SV() });
  api.deleteAttachment = (id, uid) => attCol(uid).doc(id).delete();

  // Staff: master sees all providers, a manager sees providers who serve an area inside their scope.
  api.listProviders = async () => {
    if (api.role === "master") {
      const snap = await db.collection("providers").orderBy("createdAt", "desc").limit(500).get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    if (api.role === "manager") {
      const cover = await runMerged(scopeQueries("coverage", api.manager), 500);
      const uids = [...new Set(cover.map((c) => c.uid))];
      const docs = await Promise.all(uids.map((u) => db.collection("providers").doc(u).get().catch(() => null)));
      return docs.filter((d) => d && d.exists).map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => ts(b) - ts(a));
    }
    return [];
  };
  // Master only (enforced by Firestore rules).
  api.getProviderPrivate = async (uid) => {
    const d = await db.collection("providers").doc(uid).collection("private").doc("info").get();
    return d.exists ? d.data() : {};
  };
  const STAFF_PROVIDER_FIELDS = ["verified", "aadhaarVerified", "active", "rating", "servicesCount"];
  api.staffUpdateProvider = (uid, fields) =>
    db.collection("providers").doc(uid).update({ ...pick(fields, STAFF_PROVIDER_FIELDS), updatedAt: SV() });
  // Master only (enforced by Firestore rules).
  api.adminAddPayment = (uid, p) =>
    db.collection("providers").doc(uid).collection("payments").add({ ...p, createdAt: SV() });
  api.adminListPayments = async (uid) => {
    const snap = await db.collection("providers").doc(uid).collection("payments").orderBy("createdAt", "desc").limit(200).get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  };

  auth.onAuthStateChanged(async (user) => {
    api.user = user;
    await resolveRole(user);
    paintHeader(user);
    listeners.forEach((cb) => cb(realUser(user)));
    resolveReady();
  });
})();

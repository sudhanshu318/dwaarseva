// Shopping helpers and Firestore calls for item listings, cart, orders and enquiries (Stage 2).
// Needs config.js and auth.js first. Prices and fees shown to customers are calculated here in the browser.
window.dwShop = (function () {
  const C = window.DWAARSEVA || {};
  const A = window.dwAuth;

  // ---- Settings (the master admin edits them in admin.html > Settings) ----
  const DEFAULTS = {
    commission: { food: 15, item: 10, property: 2 },   // percent added on top of the provider's price
    delivery: { freeKm: 5, maxKm: 10, midFee: 25 },     // free up to freeKm, midFee up to maxKm, beyond that not deliverable
    defaultCancelHours: 24,
    maxQty: 10,
  };
  let settings = null;
  async function loadSettings(force) {
    if (settings && !force) return settings;
    let s = {};
    try {
      if (A.configured) {
        const d = await A.db.collection("settings").doc("app").get();
        if (d.exists) s = d.data();
      }
    } catch (_) { /* use defaults */ }
    settings = {
      commission: Object.assign({}, DEFAULTS.commission, s.commission || {}),
      delivery: Object.assign({}, DEFAULTS.delivery, s.delivery || {}),
      defaultCancelHours: Number(s.defaultCancelHours) > 0 ? Number(s.defaultCancelHours) : DEFAULTS.defaultCancelHours,
      maxQty: DEFAULTS.maxQty,
    };
    return settings;
  }

  const services = () => C.services || [];
  const itemServices = () => services().filter((s) => s.kind === "item");
  const typeOf = (serviceName) => (services().find((s) => s.name === serviceName) || {}).itemType || "";

  // Customer price = provider price + commission, GST included, rounded up to the next whole rupee.
  // Whole-number maths so the browser and any later server code give identical results.
  function finalPrice(providerPrice, type, st) {
    const price = Math.round(Number(providerPrice));
    const rate = Math.round(Number((st.commission || {})[type] || 0));
    return Math.floor((price * (100 + rate) + 99) / 100);
  }

  const toRad = (d) => (d * Math.PI) / 180;
  function distanceKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const dLat = toRad(lat2 - lat1), dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }
  const round2 = (x) => Math.round(Number(x) * 100) / 100;

  // Delivery charge for one order, from the farthest pickup. null means not deliverable.
  function deliveryFee(km, st) {
    const d = st.delivery;
    if (km <= d.freeKm) return 0;
    if (km <= d.maxKm) return d.midFee;
    return null;
  }

  const inr = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");

  // ---- Cart and delivery location: kept in this browser only ----
  const CART = "dwCart", PIN = "dwPin";
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (_) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* private mode */ } };
  const cart = {
    get: () => read(CART, []),
    count: () => read(CART, []).length,
    add(id, qty, max) {
      const l = read(CART, []);
      const hit = l.find((x) => x.id === id);
      if (hit) hit.qty = Math.min(max, hit.qty + qty);
      else l.push({ id, qty: Math.min(max, qty) });
      write(CART, l);
    },
    set(id, qty, max) { write(CART, read(CART, []).map((x) => (x.id === id ? { id, qty: Math.max(1, Math.min(max, qty)) } : x))); },
    remove(id) { write(CART, read(CART, []).filter((x) => x.id !== id)); },
    clear() { write(CART, []); },
  };
  const pin = {
    get: () => { const p = read(PIN, null); return p && isFinite(p.lat) && isFinite(p.lng) ? p : null; },
    set: (lat, lng, address) => write(PIN, { lat: Number(lat), lng: Number(lng), address: String(address || "") }),
    clear: () => write(PIN, null),
  };

  // ---- Firestore: scope helpers ----
  const db = () => A.db;
  function scopeQueries(col, m) {
    const qs = [];
    (m.cities || []).forEach((c) => qs.push(db().collection(col).where("city", "==", c)));
    (m.areaKeys || []).forEach((k) => qs.push(db().collection(col).where("areaKey", "==", k)));
    return qs;
  }
  async function runMerged(qs, limit) {
    const snaps = await Promise.all(qs.map((q) => q.limit(limit).get()));
    const map = new Map();
    snaps.forEach((s) => s.docs.forEach((d) => map.set(d.id, { id: d.id, ...d.data() })));
    return [...map.values()];
  }
  const millis = (r) => (r.createdAt && r.createdAt.toMillis ? r.createdAt.toMillis() : Date.now());
  const newest = (a, b) => millis(b) - millis(a);

  // ---- Listings ----
  const LISTING_FIELDS = ["type", "service", "name", "description", "photos", "city", "area", "areaKey", "lat2", "lng2",
    "cancelHours", "veg", "portion", "condition", "mode", "propertyType", "bedrooms", "size"];
  const PRIVATE_FIELDS = ["providerPrice", "lat", "lng", "address", "providerName"];

  // Public: only listings that are approved, available and from a verified and active provider.
  async function browseListings(serviceName) {
    const snap = await db().collection("listings")
      .where("status", "==", "approved").where("providerOk", "==", true)
      .where("available", "==", true).where("service", "==", serviceName).limit(300).get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }
  async function getListing(id) {
    const d = await db().collection("listings").doc(id).get();
    return d.exists ? { id: d.id, ...d.data() } : null;
  }
  async function listingPrivate(id) {
    const d = await db().collection("listings").doc(id).collection("private").doc("data").get();
    return d.exists ? d.data() : {};
  }
  async function providerOkFor(uid) {
    const d = await db().collection("providers").doc(uid).get();
    return d.exists && d.data().verified === true && d.data().active === true;
  }
  async function myListings() {
    const snap = await db().collection("listings").where("ownerUid", "==", A.user.uid).get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort(newest);
  }
  // Create or edit a listing. Any provider edit sends it back to "pending" and clears the customer price until a
  // manager approves it again.
  async function saveListing(id, pub, priv) {
    const uid = A.user.uid;
    const ok = await providerOkFor(uid);
    const ref = id ? db().collection("listings").doc(id) : db().collection("listings").doc();
    const batch = db().batch();
    const body = { ...A.pick(pub, LISTING_FIELDS), status: "pending", finalPrice: 0, providerOk: ok, rejectReason: "", updatedAt: A.sv() };
    if (id) batch.update(ref, body);
    else batch.set(ref, { ...body, ownerUid: uid, available: true, createdAt: A.sv() });
    batch.set(ref.collection("private").doc("data"), { ...A.pick(priv, PRIVATE_FIELDS), updatedAt: A.sv() });
    await batch.commit();
    return ref.id;
  }
  async function deleteListing(id) {
    const ref = db().collection("listings").doc(id);
    const batch = db().batch();
    batch.delete(ref.collection("private").doc("data"));
    batch.delete(ref);
    await batch.commit();
  }
  const setAvailable = (id, on) => db().collection("listings").doc(id).update({ available: !!on, updatedAt: A.sv() });

  // Keeps each listing's "providerOk" flag equal to "provider is verified and active". Safe to call often.
  async function syncProviderListings(ownerUid) {
    const ok = await providerOkFor(ownerUid);
    let list;
    if (A.role === "manager" && ownerUid !== A.user.uid) {
      // Managers can only query by their own cities and areas.
      list = (await staffListings()).filter((l) => l.ownerUid === ownerUid);
    } else {
      const snap = await db().collection("listings").where("ownerUid", "==", ownerUid).get();
      list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    await Promise.all(list.filter((l) => l.providerOk !== ok)
      .map((l) => db().collection("listings").doc(l.id).update({ providerOk: ok, updatedAt: A.sv() }).catch(() => null)));
    return ok;
  }

  // Staff: master sees every listing, a manager sees listings whose pickup area is in their scope.
  async function staffListings() {
    if (A.role === "master") {
      const snap = await db().collection("listings").orderBy("createdAt", "desc").limit(500).get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    if (A.role === "manager") return (await runMerged(scopeQueries("listings", A.manager), 300)).sort(newest);
    return [];
  }
  const approveListing = (id, price, providerOk) =>
    db().collection("listings").doc(id).update({ status: "approved", finalPrice: price, providerOk: !!providerOk, rejectReason: "", updatedAt: A.sv() });
  const rejectListing = (id, reason) =>
    db().collection("listings").doc(id).update({ status: "rejected", finalPrice: 0, rejectReason: String(reason || "").slice(0, 300), updatedAt: A.sv() });

  // ---- Orders ----
  // order: customer details and lines. perProvider: [{ownerUid, lines:[{name, qty}]}]. areaKeys: delivery + pickup areas.
  async function placeOrder(order, perProvider) {
    const u = await A.ensureUser();
    const ref = db().collection("orders").doc();
    const batch = db().batch();
    batch.set(ref, { ...order, uid: u.uid, status: "placed", payment: "cod", createdAt: A.sv() });
    perProvider.forEach((p) => {
      batch.set(db().collection("providerOrders").doc(ref.id + "__" + p.ownerUid), {
        orderId: ref.id, ownerUid: p.ownerUid, customerUid: u.uid, lines: p.lines,
        status: "placed", pickupAt: "", deliveryAt: "", createdAt: A.sv(),
      });
    });
    (order.areaKeys || []).forEach((k) => {
      batch.set(db().collection("orderAreas").doc(ref.id + "__" + A.slug(k)), { orderId: ref.id, city: k.split("|")[0], areaKey: k });
    });
    await batch.commit();
    return ref.id;
  }
  async function myOrders() {
    if (!A.user) return [];
    const snap = await db().collection("orders").where("uid", "==", A.user.uid).get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort(newest).slice(0, 50);
  }
  async function providerOrderDocs(order) {
    const docs = await Promise.all((order.ownerUids || []).map((u) =>
      db().collection("providerOrders").doc(order.id + "__" + u).get().catch(() => null)));
    return docs.filter((d) => d && d.exists).map((d) => ({ id: d.id, ...d.data() }));
  }
  async function cancelOrder(order) {
    const batch = db().batch();
    batch.update(db().collection("orders").doc(order.id), { status: "cancelled", updatedAt: A.sv() });
    (order.ownerUids || []).forEach((u) =>
      batch.update(db().collection("providerOrders").doc(order.id + "__" + u), { status: "cancelled", updatedAt: A.sv() }));
    await batch.commit();
  }
  async function staffOrders() {
    if (A.role === "master") {
      const snap = await db().collection("orders").orderBy("createdAt", "desc").limit(300).get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    if (A.role === "manager") {
      const areas = await runMerged(scopeQueries("orderAreas", A.manager), 300);
      const ids = [...new Set(areas.map((a) => a.orderId))];
      const docs = await Promise.all(ids.map((id) => db().collection("orders").doc(id).get().catch(() => null)));
      return docs.filter((d) => d && d.exists).map((d) => ({ id: d.id, ...d.data() })).sort(newest);
    }
    return [];
  }
  // Staff update: status and the final delivery charge. Provider copies get the new status too.
  async function staffUpdateOrder(order, fields) {
    const batch = db().batch();
    batch.update(db().collection("orders").doc(order.id), { ...A.pick(fields, ["status", "deliveryFee", "total", "staffNote"]), updatedAt: A.sv() });
    if (fields.status) {
      (order.ownerUids || []).forEach((u) =>
        batch.update(db().collection("providerOrders").doc(order.id + "__" + u), { status: fields.status, updatedAt: A.sv() }));
    }
    await batch.commit();
  }
  // Providers see only their own lines, never customer details.
  async function myProviderOrders() {
    const snap = await db().collection("providerOrders").where("ownerUid", "==", A.user.uid).get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort(newest).slice(0, 100);
  }
  const setProviderTimes = (id, pickupAt, deliveryAt) =>
    db().collection("providerOrders").doc(id).update({ pickupAt, deliveryAt, updatedAt: A.sv() });

  // ---- Enquiries (flats and land) ----
  async function addEnquiry(e) {
    const u = await A.ensureUser();
    return db().collection("enquiries").add({ ...e, uid: u.uid, status: "new", createdAt: A.sv() });
  }
  async function staffEnquiries() {
    if (A.role === "master") {
      const snap = await db().collection("enquiries").orderBy("createdAt", "desc").limit(300).get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    if (A.role === "manager") return (await runMerged(scopeQueries("enquiries", A.manager), 200)).sort(newest);
    return [];
  }
  const updateEnquiry = (id, fields) =>
    db().collection("enquiries").doc(id).update({ ...A.pick(fields, ["status", "note", "claimedBy", "claimedByName"]), updatedAt: A.sv() });

  // ---- Settings (master) ----
  const saveSettings = (s) => db().collection("settings").doc("app").set({ ...s, updatedAt: A.sv() });

  return {
    DEFAULTS, loadSettings, services, itemServices, typeOf, finalPrice, distanceKm, round2, deliveryFee, inr, cart, pin,
    browseListings, getListing, listingPrivate, providerOkFor, myListings, saveListing, deleteListing, setAvailable,
    syncProviderListings, staffListings, approveListing, rejectListing,
    placeOrder, myOrders, providerOrderDocs, cancelOrder, staffOrders, staffUpdateOrder, myProviderOrders, setProviderTimes,
    addEnquiry, staffEnquiries, updateEnquiry, saveSettings,
  };
})();

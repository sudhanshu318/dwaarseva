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
    // settings/public (delivery distances, cancellation time) can be read by anyone.
    // settings/app (the service charge percentages) can be read only by the master and managers.
    let pub = {}, app = {};
    try {
      if (A.configured) {
        const d = await A.db.collection("settings").doc("public").get();
        if (d.exists) pub = d.data();
      }
    } catch (_) { /* use defaults */ }
    try {
      if (A.configured && A.isStaff()) {
        const d = await A.db.collection("settings").doc("app").get();
        if (d.exists) app = d.data();
      }
    } catch (_) { /* customers cannot read it, which is correct */ }
    const hours = Number(pub.defaultCancelHours || app.defaultCancelHours);
    settings = {
      commission: Object.assign({}, DEFAULTS.commission, app.commission || {}),
      delivery: Object.assign({}, DEFAULTS.delivery, app.delivery || {}, pub.delivery || {}),
      defaultCancelHours: hours > 0 ? hours : DEFAULTS.defaultCancelHours,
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
    await syncProviderAvailability(ownerUid, ok).catch(() => null);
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
  // Item orders are created by a Firebase function ("createorder"). It works out the prices, the delivery charge and the
  // availability itself, so nothing the browser sends about money is trusted.
  // payload: { method: "online" | "cod", lines: [{listingId, qty}], customer: {...}, location: {...} }
  // Lite mode: the browser places the order (lite.js). The Stage 4 backend is not used.
  const createOrder = (payload) => window.dwLite.createOrder(payload);

  let rzpLoading = null;
  function loadRazorpay() {
    if (window.Razorpay) return Promise.resolve();
    if (rzpLoading) return rzpLoading;
    rzpLoading = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.onload = resolve;
      s.onerror = () => { rzpLoading = null; reject(new Error("Could not load the payment window. Please check your internet connection.")); };
      document.head.appendChild(s);
    });
    return rzpLoading;
  }
  // Opens Razorpay's payment window. Resolves after the server has confirmed the payment.
  // Rejects with { dismissed: true } if the customer closes the window without paying.
  async function payOnline(order, prefill) {
    const keyId = order.keyId || C.razorpayKeyId;
    if (!keyId) throw new Error("Online payment is not set up yet.");
    await loadRazorpay();
    return new Promise((resolve, reject) => {
      const rz = new window.Razorpay({
        key: keyId, amount: Number(order.total) * 100, currency: "INR", name: "Dwaarseva",
        description: "Order " + String(order.orderId || order.id).slice(0, 8).toUpperCase(),
        order_id: order.razorpayOrderId, prefill: prefill || {}, theme: { color: "#0f766e" },
        modal: { ondismiss: () => reject({ dismissed: true }) },
        handler: async (resp) => {
          try {
            await A.call("verifypayment", { orderId: order.orderId || order.id, paymentId: resp.razorpay_payment_id, signature: resp.razorpay_signature });
            resolve();
          } catch (e) { reject(e); }
        },
      });
      rz.on("payment.failed", (resp) => { /* the customer can retry inside the window */ });
      rz.open();
    });
  }  async function myOrders() {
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
    const allowed = ["status", "staffNote"];
    if (order.payment !== "online") allowed.push("deliveryFee", "total");   // the charge is locked once the customer has paid online
    const becomesDelivered = fields.status === "delivered" && order.status !== "delivered";
    const orderFields = { ...A.pick(fields, allowed), updatedAt: A.sv() };
    if (becomesDelivered) orderFields.deliveredAt = A.sv();
    batch.update(db().collection("orders").doc(order.id), orderFields);
    // Delivered: work out each provider's payout (their own price times quantity) and stamp the delivery time.
    let payouts = null;
    if (becomesDelivered && window.dwLite) {
      try { payouts = await window.dwLite.payoutsFor(order); } catch (_) { payouts = null; }
    }
    if (fields.status) {
      (order.ownerUids || []).forEach((u) => {
        const po = { status: fields.status, updatedAt: A.sv() };
        if (becomesDelivered) { po.deliveredAt = A.sv(); if (payouts) po.payout = payouts[u] || 0; }
        batch.update(db().collection("providerOrders").doc(order.id + "__" + u), po);
      });
    }
    await batch.commit();
    // Delivered: issue the GST invoice. If something is missing (rates, state) the order waits with a reason.
    if (becomesDelivered && window.dwLite) {
      try {
        const r = await window.dwLite.issueInvoice(order.id);
        if (r.state === "issued") { order.invoiceNo = r.invoiceNo; order.invoiceState = "issued"; }
        else if (r.state === "hold") { order.invoiceState = "hold"; order.invoiceHold = r.reason; }
        if (!payouts) order.payoutWarning = true;
      } catch (_) { /* the master can press Issue invoice later */ }
    }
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

  // ---- Availability (Stage 3) ----
  // An entry: one service, one area, one date, one time window and a count. A booking uses the whole window.
  // "remaining" drops when someone books and goes back up when a booking is cancelled. Every change to it is
  // paired with a booking in the same transaction, and the Firestore rules check the pairing.
  const AV_KEYS = ["service", "city", "area", "areaKey", "date", "startTime", "endTime", "total",
    "vehicleType", "seats", "airport", "careType", "shift"];
  const pad = (n) => String(n).padStart(2, "0");
  const ymd = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  function addDays(dateStr, n) { const d = new Date(dateStr + "T00:00:00"); d.setDate(d.getDate() + n); return ymd(d); }
  const TS = () => firebase.firestore.Timestamp;
  function entryTimes(dateStr, start, end) {
    const s = new Date(dateStr + "T" + start + ":00");
    let e = new Date(dateStr + "T" + end + ":00");
    if (e <= s) e = new Date(e.getTime() + 24 * 3600 * 1000);   // night shifts end the next morning
    return { startAt: TS().fromDate(s), endAt: TS().fromDate(e) };
  }
  const availCfg = () => C.availability || {};
  const cutoffMs = () => (availCfg().cutoffHours || 8) * 3600 * 1000;
  // Customers can book or cancel only until cutoffHours before the start.
  const beforeCutoff = (startAt) => !!startAt && startAt.toMillis() - Date.now() > cutoffMs();
  function time12(hhmm) {
    const [h, m] = String(hhmm || "").split(":").map(Number);
    if (!isFinite(h)) return "";
    return ((h % 12) || 12) + ":" + pad(m || 0) + " " + (h < 12 ? "am" : "pm");
  }
  function dateLabel(dateStr) {
    const d = new Date(dateStr + "T00:00:00");
    return isNaN(d) ? dateStr : d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  }

  // Customers: approved entries from verified, active providers (or manager pools), with something left.
  async function browseAvailability(serviceName, city) {
    let q = db().collection("availability").where("status", "==", "approved")
      .where("providerOk", "==", true).where("service", "==", serviceName);
    if (city) q = q.where("city", "==", city);
    const snap = await q.limit(300).get();
    const now = Date.now();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
      .filter((e) => e.remaining > 0 && e.endAt && e.endAt.toMillis() > now)
      .sort((a, b) => a.startAt.toMillis() - b.startAt.toMillis());
  }
  async function myAvailability() {
    const snap = await db().collection("availability").where("ownerUid", "==", A.user.uid).get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (b.startAt ? b.startAt.toMillis() : 0) - (a.startAt ? a.startAt.toMillis() : 0));
  }
  async function staffAvailability() {
    if (A.role === "master") {
      const snap = await db().collection("availability").orderBy("createdAt", "desc").limit(500).get();
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    if (A.role === "manager") return (await runMerged(scopeQueries("availability", A.manager), 300)).sort(newest);
    return [];
  }
  // Creates one entry per day. Providers' entries wait for approval. Staff entries are live at once.
  async function createAvailability(body, days, asStaff) {
    const uid = A.user.uid;
    const maxDays = availCfg().maxRepeatDays || 30;
    days = Math.max(1, Math.min(maxDays, Math.round(Number(days)) || 1));
    const owner = asStaff ? (body.ownerUid || "") : uid;
    const ok = owner ? await providerOkFor(owner) : true;
    const batch = db().batch();
    const batchId = db().collection("availability").doc().id;   // shared by all days of one repeat
    for (let i = 0; i < days; i++) {
      const date = addDays(body.date, i);
      const ref = db().collection("availability").doc();
      batch.set(ref, {
        ...A.pick(body, AV_KEYS), date, ...entryTimes(date, body.startTime, body.endTime),
        total: Number(body.total), remaining: Number(body.total),
        ownerUid: owner, createdBy: uid, status: asStaff ? "approved" : "pending", providerOk: ok, rejectReason: "",
        batchId, batchSize: days, createdAt: A.sv(), updatedAt: A.sv(),
      });
    }
    await batch.commit();
    return days;
  }
  async function approveAvailability(e) {
    const ok = e.ownerUid ? await providerOkFor(e.ownerUid) : true;
    return db().collection("availability").doc(e.id).update({ status: "approved", providerOk: ok, rejectReason: "", updatedAt: A.sv() });
  }
  const rejectAvailability = (id, reason) =>
    db().collection("availability").doc(id).update({ status: "rejected", rejectReason: String(reason || "").slice(0, 300), updatedAt: A.sv() });
  const adjustAvailability = (id, total, remaining) =>
    db().collection("availability").doc(id).update({ total, remaining, updatedAt: A.sv() });
  const deleteAvailability = (id) => db().collection("availability").doc(id).delete();
  async function seatsFor(aid) {
    const s = await db().collection("availability").doc(aid).collection("seats").get();
    return s.docs.map((d) => ({ id: d.id, ...d.data() }));
  }
  async function syncProviderAvailability(ownerUid, ok) {
    let list;
    if (A.role === "manager" && ownerUid !== A.user.uid) list = (await staffAvailability()).filter((e) => e.ownerUid === ownerUid);
    else {
      const snap = await db().collection("availability").where("ownerUid", "==", ownerUid).get();
      list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    await Promise.all(list.filter((e) => e.providerOk !== ok)
      .map((e) => db().collection("availability").doc(e.id).update({ providerOk: ok, updatedAt: A.sv() }).catch(() => null)));
  }

  // Customer books some of an entry. One transaction: the booking, the new count and the provider's seat record.
  async function bookAvailability(entry, qty, booking) {
    const u = await A.ensureUser();
    const aref = db().collection("availability").doc(entry.id);
    const bref = db().collection("bookings").doc();
    await db().runTransaction(async (t) => {
      const snap = await t.get(aref);
      if (!snap.exists) throw new Error("gone");
      const e = snap.data();
      if (e.status !== "approved" || e.providerOk !== true || !beforeCutoff(e.startAt)) throw new Error("closed");
      if (!(qty >= 1) || qty > e.remaining) throw new Error("not-enough");
      t.update(aref, { remaining: e.remaining - qty, lastBookingId: bref.id, updatedAt: A.sv() });
      t.set(bref, {
        ...booking, uid: u.uid, email: u.email || "", status: "requested", counted: true,
        availabilityId: entry.id, qty, entryStartAt: e.startAt, entryEndAt: e.endAt, createdAt: A.sv(),
      });
      t.set(aref.collection("seats").doc(bref.id), { bookingId: bref.id, qty, status: "requested", agreedAt: "", createdAt: A.sv() });
    });
    return bref.id;
  }
  // Cancels a counted booking and gives the count back. Customers only before the cutoff. Staff any time.
  async function cancelCounted(b, extraFields) {
    const aref = db().collection("availability").doc(b.availabilityId);
    const bref = db().collection("bookings").doc(b.id);
    await db().runTransaction(async (t) => {
      const [bs, as] = await Promise.all([t.get(bref), t.get(aref)]);
      const bd = bs.data();
      if (!["requested", "confirmed"].includes(bd.status)) throw new Error("not-open");
      const e = as.data();
      t.update(bref, { ...(extraFields || {}), status: "cancelled", updatedAt: A.sv() });
      t.update(aref, { remaining: e.remaining + bd.qty, lastBookingId: b.id, updatedAt: A.sv() });
      t.update(aref.collection("seats").doc(b.id), { status: "cancelled", updatedAt: A.sv() });
    });
  }
  // Staff edit a booking. Cancelling a counted booking returns its count. The agreed time and status are mirrored to the seat record.
  async function staffSetBooking(b, fields) {
    if (b.counted && fields.status === "cancelled" && b.status !== "cancelled") {
      const rest = { ...fields };
      delete rest.status;
      await cancelCounted(b, A.pick(rest, A.STAFF_BOOKING_FIELDS));
      if (A.log) A.log("booking.cancel", "Booking " + (A.short ? A.short(b.id) : b.id) + " cancelled, count returned to the availability entry", "bookings/" + b.id);
      return;
    }
    await A.updateBooking(b.id, fields);
    if (b.counted && (fields.agreedAt !== undefined || fields.status)) {
      const seat = {};
      if (fields.agreedAt !== undefined) seat.agreedAt = fields.agreedAt;
      if (fields.status) seat.status = fields.status;
      await db().collection("availability").doc(b.availabilityId).collection("seats").doc(b.id)
        .update({ ...seat, updatedAt: A.sv() }).catch(() => null);
    }
  }

  // ---- Settings (master) ----
  // Delivery distances and the cancellation time are public. The service charge percentages are staff only.
  async function saveSettings(s) {
    const batch = db().batch();
    batch.set(db().collection("settings").doc("public"), { delivery: s.delivery, defaultCancelHours: s.defaultCancelHours, updatedAt: A.sv() });
    batch.set(db().collection("settings").doc("app"), { commission: s.commission, updatedAt: A.sv() });
    await batch.commit();
  }
  // GST invoice details: seller, and the GST rate and HSN or SAC code for food, items and delivery. Master only.
  async function loadTax() {
    const d = await db().collection("settings").doc("tax").get();
    return d.exists ? d.data() : null;
  }
  const saveTax = (t) => db().collection("settings").doc("tax").set({ ...t, updatedAt: A.sv() });

  // ---- Earnings (master): what each provider earned from delivered item orders ----
  async function deliveredProviderOrders() {
    const snap = await db().collection("providerOrders").where("status", "==", "delivered").limit(3000).get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  }
  const staffPaymentTotal = async (uid) => (await A.adminListPayments(uid));

  // Changes made by the master or a manager are written to the activity log (see README.md, Activity log).
  const L = A.logged || ((action, fn) => fn);
  const sh = A.short || ((x) => String(x || "").slice(0, 8));
  const logApproveListing = L("listing.approve", approveListing, (id, price) => ["Listing " + sh(id) + " approved, customer price Rs " + price, "listings/" + id]);
  const logRejectListing = L("listing.reject", rejectListing, (id, reason) => ["Listing " + sh(id) + " rejected: " + String(reason || "no reason").slice(0, 100), "listings/" + id]);
  const logStaffUpdateOrder = L("order.update", staffUpdateOrder, (order, f) => ["Order " + sh(order.id).toUpperCase() + ": " + (A.brief ? A.brief(f) : ""), "orders/" + order.id]);
  const logUpdateEnquiry = L("enquiry.update", updateEnquiry, (id, f) => ["Enquiry " + sh(id) + ": " + (A.brief ? A.brief(f) : ""), "enquiries/" + id]);
  const logApproveAvail = L("availability.approve", approveAvailability, (e) => ["Availability approved: " + e.service + " on " + e.date + " in " + (e.area || e.city || "an area"), "availability/" + e.id]);
  const logRejectAvail = L("availability.reject", rejectAvailability, (id, reason) => ["Availability " + sh(id) + " rejected: " + String(reason || "no reason").slice(0, 100), "availability/" + id]);
  const logCreateAvail = L("availability.add", createAvailability, (body, days, asStaff) => {
    if (!asStaff) throw new Error("provider entry");   // a provider's own entry is not a staff change
    return ["Availability added: " + body.service + " on " + body.date + " (" + days + (days === 1 ? " day" : " days") + ", " + body.total + " available)", ""];
  });
  const logAdjustAvail = L("availability.counts", adjustAvailability, (id, total, left) => ["Availability " + sh(id) + " counts set to " + left + " of " + total, "availability/" + id]);
  const logDeleteAvail = L("availability.delete", deleteAvailability, (id) => ["Availability " + sh(id) + " deleted", "availability/" + id]);
  const logSaveSettings = L("settings.save", saveSettings, () => ["Settings changed (service charge, delivery rules, cancellation time)", "settings"]);
  const logSaveTax = L("settings.tax", saveTax, () => ["Invoice (GST) settings changed", "settings/tax"]);
  const logCancelCounted = L("booking.cancel", cancelCounted, (b) => ["Booking " + sh(b.id) + " cancelled, count returned to the availability entry", "bookings/" + b.id]);

  return {
    DEFAULTS, loadSettings, services, itemServices, typeOf, finalPrice, distanceKm, round2, deliveryFee, inr, cart, pin,
    browseListings, getListing, listingPrivate, providerOkFor, myListings, saveListing, deleteListing, setAvailable,
    syncProviderListings, staffListings, approveListing: logApproveListing, rejectListing: logRejectListing,
    createOrder, payOnline, loadRazorpay, deliveredProviderOrders, staffPaymentTotal, loadTax, saveTax: logSaveTax, myOrders, providerOrderDocs, cancelOrder, staffOrders, staffUpdateOrder: logStaffUpdateOrder, myProviderOrders, setProviderTimes,
    addEnquiry, staffEnquiries, updateEnquiry: logUpdateEnquiry, saveSettings: logSaveSettings,
    beforeCutoff, time12, dateLabel, addDays, ymd,
    browseAvailability, myAvailability, staffAvailability, createAvailability: logCreateAvail, approveAvailability: logApproveAvail, rejectAvailability: logRejectAvail,
    adjustAvailability: logAdjustAvail, deleteAvailability: logDeleteAvail, seatsFor, bookAvailability, cancelCounted: logCancelCounted, staffSetBooking,
  };
})();

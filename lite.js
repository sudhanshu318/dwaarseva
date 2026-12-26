// "Lite" mode: everything the Stage 4 backend did, done in the browser so the project can stay on the free Firebase plan (Spark).
// Needs config.js, auth.js and shop.js first. Used by the cart (placing orders) and the admin page (invoices, delivery,
// automatic cancelling, backup). The Firestore rules check what they can, see SETUP.md.
window.dwLite = (function () {
  const C = window.DWAARSEVA || {};
  const A = window.dwAuth;
  const S = window.dwShop;
  const db = () => A.db;
  const TS = () => firebase.firestore.Timestamp;
  const str = (v, max) => String(v == null ? "" : v).trim().slice(0, max);
  const slug = (s) => String(s || "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z]/g, "");
  const MAX_LINES = 20;

  // ================= Placing an order (cash or UPI on delivery) =================
  // The browser works out the totals from the public listing data. The master and managers see a price check in the order
  // details, and can correct the delivery charge, so a wrong price is caught before delivery.
  async function createOrder(payload) {
    const u = await A.ensureUser();
    const st = await S.loadSettings();
    const d = payload || {};
    const c = d.customer || {};
    const name = str(c.name, 80), phone = str(c.phone, 20), address = str(c.address, 300);
    const landmark = str(c.landmark, 100), notes = str(c.notes, 300), email = str(c.email, 120).toLowerCase();
    if (!name || !/^[+\d][\d\s-]{6,}$/.test(phone) || !address) throw new Error("Please fill in your name, a valid phone number and your address.");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("That email address does not look right.");

    const loc = d.location || {};
    const lat = Number(loc.lat), lng = Number(loc.lng);
    if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new Error("Place the pin on the map for your exact delivery location.");
    const city = str(loc.city, 60), area = str(loc.area, 60);
    const areaKey = city && area ? city + "|" + area : "";

    const raw = Array.isArray(d.lines) ? d.lines : [];
    if (!raw.length || raw.length > MAX_LINES) throw new Error("Your cart must have between 1 and " + MAX_LINES + " items.");
    const qtyById = new Map();
    raw.forEach((l) => {
      const id = str(l && l.listingId, 40);
      const q = Math.round(Number(l && l.qty));
      if (!id || !(q >= 1)) throw new Error("One of the items in your cart is not valid.");
      qtyById.set(id, (qtyById.get(id) || 0) + q);
    });

    let subtotal = 0, farthest = 0;
    const lines = [], listingKeys = [], hours = [], owners = new Set();
    for (const [id, qty] of qtyById) {
      if (qty > st.maxQty) throw new Error("You can order at most " + st.maxQty + " of each item.");
      const l = await S.getListing(id);
      if (!l || l.status !== "approved" || l.available !== true || l.providerOk !== true || (l.type !== "food" && l.type !== "item")) {
        throw new Error("An item in your cart is no longer available. Please remove it.");
      }
      const unit = Number(l.finalPrice);
      if (!Number.isInteger(unit) || unit < 1) throw new Error("\"" + l.name + "\" cannot be ordered right now.");
      if (isFinite(l.lat2) && isFinite(l.lng2)) {
        const km = S.distanceKm(lat, lng, Number(l.lat2), Number(l.lng2));
        if (km > st.delivery.maxKm) throw new Error("\"" + l.name + "\" is more than " + st.delivery.maxKm + " km from your location and cannot be delivered to you.");
        farthest = Math.max(farthest, km);
      }
      subtotal += unit * qty;
      owners.add(l.ownerUid);
      lines.push({ listingId: id, name: l.name, qty, unitPrice: unit, service: l.service, itemType: l.type, ownerUid: l.ownerUid, portion: l.portion || "" });
      if (l.areaKey) listingKeys.push(l.areaKey);
      hours.push(Number(l.cancelHours) > 0 ? Number(l.cancelHours) : st.defaultCancelHours);
    }
    const fee = S.deliveryFee(farthest, st);
    if (fee === null) throw new Error("We cannot deliver this order to your location.");
    const total = subtotal + fee;
    const areaKeys = [...new Set([areaKey, ...listingKeys].filter(Boolean))];
    const cities = [...new Set(areaKeys.map((k) => k.split("|")[0]))];
    const cancelHours = Math.min(...hours);
    const ownerUids = [...owners];

    const orderRef = db().collection("orders").doc();
    const order = {
      uid: u.uid, name, phone, email, address, landmark, notes,
      lat, lng, pinAddress: str(loc.address, 300), city, area, areaKey, cities, areaKeys, ownerUids,
      lines, subtotal, deliveryFee: fee, deliveryKm: Math.round(farthest * 10) / 10, total,
      payment: "cod", cancelHours, status: "placed", paymentStatus: "cod",
      cancelUntil: TS().fromMillis(Date.now() + cancelHours * 3600 * 1000),
      createdAt: A.sv(),
    };
    const batch = db().batch();
    batch.set(orderRef, order);
    ownerUids.forEach((uid) => {
      batch.set(db().collection("providerOrders").doc(orderRef.id + "__" + uid), {
        orderId: orderRef.id, ownerUid: uid, customerUid: u.uid,
        lines: lines.filter((l) => l.ownerUid === uid).map((l) => ({ name: l.name, qty: l.qty, portion: l.portion })),
        payout: 0, status: "placed", pickupAt: "", deliveryAt: "", createdAt: A.sv(),
      });
    });
    areaKeys.forEach((k) => {
      batch.set(db().collection("orderAreas").doc(orderRef.id + "__" + slug(k)), { orderId: orderRef.id, city: k.split("|")[0], areaKey: k });
    });
    await batch.commit();
    return { orderId: orderRef.id, method: "cod", status: "placed", total, subtotal, deliveryFee: fee };
  }

  // ================= Delivered: delivery time, provider payouts =================
  // The provider's payout is their own price times quantity. Staff can read the provider price, customers cannot.
  async function payoutsFor(order) {
    const out = {};
    for (const l of order.lines || []) {
      const p = await S.listingPrivate(l.listingId);
      const price = Math.round(Number(p.providerPrice));
      if (!(price > 0)) throw new Error("no provider price for " + l.name);
      out[l.ownerUid] = (out[l.ownerUid] || 0) + price * Number(l.qty);
    }
    return out;
  }

  // ================= GST invoices =================
  const STATES = {
    "Jammu and Kashmir": "01", "Himachal Pradesh": "02", "Punjab": "03", "Chandigarh": "04", "Uttarakhand": "05",
    "Haryana": "06", "Delhi": "07", "Rajasthan": "08", "Uttar Pradesh": "09", "Bihar": "10", "Sikkim": "11",
    "Arunachal Pradesh": "12", "Nagaland": "13", "Manipur": "14", "Mizoram": "15", "Tripura": "16", "Meghalaya": "17",
    "Assam": "18", "West Bengal": "19", "Jharkhand": "20", "Odisha": "21", "Chhattisgarh": "22", "Madhya Pradesh": "23",
    "Gujarat": "24", "Dadra and Nagar Haveli and Daman and Diu": "26", "Maharashtra": "27", "Karnataka": "29", "Goa": "30",
    "Lakshadweep": "31", "Kerala": "32", "Tamil Nadu": "33", "Puducherry": "34", "Andaman and Nicobar Islands": "35",
    "Telangana": "36", "Andhra Pradesh": "37", "Ladakh": "38",
  };
  const SELLER_DEFAULT = {
    name: "DWAARSEVA",
    gstin: "29BGOPM4805N1ZO",
    address: "Desk No. RK 1920, Unit 101, 139/88, Oxford Towers, Hal Old Airport Rd, Kodihalli, Bangalore, Bengaluru Urban, Karnataka, 560008",
    state: "Karnataka",
  };
  function stateName(name) {
    const n = norm(name);
    if (!n) return "";
    return Object.keys(STATES).find((s) => norm(s) === n) || "";
  }
  const stateCode = (name) => STATES[stateName(name)] || "";
  function financialYear(ms) {
    const d = new Date(ms + 19800000);
    const y = d.getUTCFullYear();
    const start = d.getUTCMonth() >= 3 ? y : y - 1;
    return start + "-" + String(start + 1).slice(-2);
  }
  function indianDate(ms) {
    const d = new Date(ms + 19800000);
    const p = (n) => String(n).padStart(2, "0");
    return p(d.getUTCDate()) + "/" + p(d.getUTCMonth() + 1) + "/" + d.getUTCFullYear();
  }
  function splitInclusive(totalPaise, ratePct) {
    const taxable = Math.round((totalPaise * 100) / (100 + Number(ratePct)));
    return { taxable, tax: totalPaise - taxable };
  }
  function taxReady(t) {
    if (!t || !t.seller) return false;
    const s = t.seller;
    if (!String(s.name || "").trim() || !String(s.gstin || "").trim() || !String(s.address || "").trim() || !stateCode(s.state)) return false;
    return ["food", "item", "delivery"].every((k) => {
      const c = t[k];
      if (!c || c.rate === "" || c.rate === null || c.rate === undefined) return false;
      const r = Number(c.rate);
      return isFinite(r) && r >= 0 && r <= 40 && String(c.code || "").trim() !== "";
    });
  }
  function buildInvoice(order, tax, buyerState) {
    const sellerCode = stateCode(tax.seller.state);
    const buyerCode = stateCode(buyerState);
    const intra = !!buyerCode && buyerCode === sellerCode;
    const lines = [];
    const add = (description, qty, unitPaise, totalPaise, key) => {
      const cf = tax[key];
      const rate = Number(cf.rate);
      const s = splitInclusive(totalPaise, rate);
      let cgst = 0, sgst = 0, igst = 0;
      if (intra) { cgst = Math.floor(s.tax / 2); sgst = s.tax - cgst; } else { igst = s.tax; }
      lines.push({ description, code: String(cf.code).trim(), qty, unit: unitPaise, rate, taxable: s.taxable, cgst, sgst, igst, total: totalPaise });
    };
    (order.lines || []).forEach((l) => {
      const unit = Math.round(Number(l.unitPrice)) * 100;
      add(String(l.name), Number(l.qty), unit, unit * Number(l.qty), l.itemType === "food" ? "food" : "item");
    });
    const fee = Math.round(Number(order.deliveryFee) || 0);
    if (fee > 0) add("Delivery charge", 1, fee * 100, fee * 100, "delivery");
    const totals = lines.reduce((a, l) => ({
      taxable: a.taxable + l.taxable, cgst: a.cgst + l.cgst, sgst: a.sgst + l.sgst, igst: a.igst + l.igst, total: a.total + l.total,
    }), { taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 });
    return { intra, lines, totals, placeOfSupply: { state: stateName(buyerState), code: buyerCode } };
  }

  async function hold(orderRef, reason) {
    await orderRef.update({ invoiceState: "hold", invoiceHold: reason, updatedAt: A.sv() });
    return { state: "hold", reason };
  }

  // Issues the invoice for one delivered order. Safe to call again: it never issues two.
  async function issueInvoice(orderId) {
    const orderRef = db().collection("orders").doc(orderId);
    const snap = await orderRef.get();
    if (!snap.exists) return { state: "missing", reason: "Order not found." };
    const order = snap.data();
    if (order.status !== "delivered") return { state: "not-delivered", reason: "The order is not delivered yet." };
    if (order.invoiceNo) return { state: "issued", invoiceNo: order.invoiceNo };

    const taxDoc = await S.loadTax();
    const tax = taxDoc ? { ...taxDoc, seller: { ...SELLER_DEFAULT, ...(taxDoc.seller || {}) } } : null;
    if (!tax || !taxReady(tax)) return hold(orderRef, "Enter the GST rate and HSN or SAC code for food, items and delivery in Settings > Invoices.");

    let buyerState = "";
    if (order.city) {
      const ld = await db().collection("locations").doc(slug(order.city)).get();
      buyerState = ld.exists ? String(ld.data().state || "") : "";
    }
    if (!stateCode(buyerState)) {
      return hold(orderRef, "Set the state for \"" + (order.city || "the customer's city") + "\" in the Locations tab, then issue the invoice again.");
    }
    const built = buildInvoice(order, tax, buyerState);
    if (built.totals.total !== Math.round(Number(order.total)) * 100) {
      return hold(orderRef, "The invoice total does not match the order total. Please check the order.");
    }

    const now = Date.now();
    const fy = financialYear(now);
    const counterRef = db().collection("counters").doc("invoice-" + fy);
    const invoiceRef = db().collection("invoices").doc(orderId);
    const invoiceNo = await db().runTransaction(async (t) => {
      const [cs, is, os] = await Promise.all([t.get(counterRef), t.get(invoiceRef), t.get(orderRef)]);
      if (os.data().invoiceNo) return os.data().invoiceNo;
      if (is.exists) return is.data().invoiceNo;
      const next = ((cs.exists && cs.data().n) || 0) + 1;
      const no = "DW/" + fy + "/" + String(next).padStart(6, "0");
      t.set(counterRef, { n: next, fy });
      t.set(invoiceRef, {
        orderId, invoiceNo: no, fy, customerUid: order.uid, cities: order.cities || [], areaKeys: order.areaKeys || [],
        issuedAt: A.sv(), issuedDate: indianDate(now),
        seller: { name: tax.seller.name, gstin: tax.seller.gstin, address: tax.seller.address, state: stateName(tax.seller.state), stateCode: stateCode(tax.seller.state), phone: C.phone || "" },
        buyer: { name: order.name, phone: order.phone, email: order.email || "", address: order.address, city: order.city || "", state: built.placeOfSupply.state },
        placeOfSupply: built.placeOfSupply, intra: built.intra,
        lines: built.lines, totals: built.totals, payment: order.payment, paymentStatus: order.paymentStatus || "",
      });
      t.update(orderRef, { invoiceNo: no, invoiceState: "issued", invoiceHold: A.del(), updatedAt: A.sv() });
      return no;
    });
    return { state: "issued", invoiceNo };
  }

  // The master presses "Issue pending invoices" after filling in the tax settings or a city's state.
  async function issuePending() {
    const q = await db().collection("orders").where("invoiceState", "==", "hold").limit(100).get();
    let issued = 0, stillOnHold = 0;
    for (const d of q.docs) {
      const r = await issueInvoice(d.id);
      if (r.state === "issued") issued++; else stillOnHold++;
    }
    return { issued, stillOnHold };
  }

  // ================= Automatic cancelling (runs when staff open the Bookings tab) =================
  // A counted availability booking still "requested" after the time limit is cancelled and its count returned.
  async function autoCancel(bookings) {
    const hours = Number((C.availability || {}).autoCancelHours) || 4;
    const limit = Date.now() - hours * 3600 * 1000;
    let n = 0;
    for (const b of bookings || []) {
      if (!b.counted || b.status !== "requested" || !b.availabilityId || !b.createdAt || !b.createdAt.toMillis) continue;
      if (b.createdAt.toMillis() > limit) continue;
      try { await S.cancelCounted(b); b.status = "cancelled"; n++; } catch (_) { /* someone else changed it, or it is outside the scope */ }
    }
    return n;
  }

  // ================= Activity log clean-up (master): delete records older than 12 months =================
  async function purgeActivity() {
    const q = await db().collection("activity").where("expireAt", "<", TS().now()).limit(200).get();
    if (q.empty) return 0;
    const batch = db().batch();
    q.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
    return q.size;
  }

  // ================= Backup (master): downloads the whole database as one file =================
  function plain(v) {
    if (v === null || v === undefined) return v;
    if (typeof v.toDate === "function") return { __timestamp: v.toDate().toISOString() };
    if (Array.isArray(v)) return v.map(plain);
    if (typeof v === "object") {
      if (typeof v.latitude === "number" && typeof v.longitude === "number" && Object.keys(v).length <= 4) return { __geopoint: [v.latitude, v.longitude] };
      const o = {};
      Object.keys(v).forEach((k) => { o[k] = plain(v[k]); });
      return o;
    }
    return v;
  }
  // [collection, subcollections to include]
  const BACKUP = [
    ["settings", []], ["locations", []], ["managers", []], ["providers", ["private", "payments", "attachments"]], ["coverage", []],
    ["listings", ["private"]], ["orders", []], ["orderAreas", []], ["providerOrders", []], ["invoices", []], ["counters", []],
    ["availability", ["seats"]], ["bookings", []], ["enquiries", []], ["activity", []],
  ];
  async function backup(progress) {
    const out = { app: "dwaarseva", takenAt: new Date().toISOString(), collections: {}, problems: [] };
    for (const [col, subs] of BACKUP) {
      if (progress) progress("Reading " + col + "...");
      try {
        const snap = await db().collection(col).get();
        const list = [];
        for (const d of snap.docs) {
          const item = { id: d.id, data: plain(d.data()) };
          for (const sub of subs) {
            try {
              const ss = await d.ref.collection(sub).get();
              if (!ss.empty) (item.sub = item.sub || {})[sub] = ss.docs.map((x) => ({ id: x.id, data: plain(x.data()) }));
            } catch (e) { out.problems.push(col + "/" + d.id + "/" + sub + ": " + (e && e.code || "failed")); }
          }
          list.push(item);
        }
        out.collections[col] = list;
      } catch (e) { out.problems.push(col + ": " + (e && e.code || "failed")); }
    }
    const blob = new Blob([JSON.stringify(out)], { type: "application/json" });
    const a = document.createElement("a");
    const d = new Date();
    const p = (n) => String(n).padStart(2, "0");
    a.href = URL.createObjectURL(blob);
    a.download = "dwaarseva-backup-" + d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + ".json";
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    return { counts: Object.fromEntries(Object.entries(out.collections).map(([k, v]) => [k, v.length])), problems: out.problems };
  }

  return { createOrder, payoutsFor, issueInvoice, issuePending, autoCancel, purgeActivity, backup };
})();

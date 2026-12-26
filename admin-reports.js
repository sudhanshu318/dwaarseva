// Reports tab. The master sees every report. A manager sees only the count reports for their own cities and areas.
// Sales, GST and refund reports hold money, so they are master only (the Firestore rules also stop managers from reading
// invoices and other areas' orders).
(function () {
  const D = window.dwAdmin;
  if (!D) return;
  const A = D.A;
  const S = window.dwShop;
  const $ = D.$;
  const say = D.say;
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

  const LIMIT = 2000;
  const IST = 19800000;                                    // Indian time is 5 hours 30 minutes ahead of UTC
  const ymd = (ms) => new Date(ms + IST).toISOString().slice(0, 10);
  const ms = (t) => (t && t.toMillis ? t.toMillis() : 0);
  const areaName = (x) => (x.area ? x.area + ", " + (x.city || "") : (x.city || "No area given")).replace(/, $/, "");
  const code = (id) => String(id || "").slice(0, 8).toUpperCase();

  // An order counts on the day it was delivered. Orders delivered before the backend recorded that fall back to the last update.
  const deliveredMs = (o) => ms(o.deliveredAt) || ms(o.updatedAt) || ms(o.createdAt);

  let notes = [];
  const cache = {};

  async function ordersAll() {
    if (cache.orders) return cache.orders;
    let list;
    if (A.role === "master") {
      const snap = await A.db.collection("orders").orderBy("createdAt", "desc").limit(LIMIT).get();
      list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } else list = await S.staffOrders();
    if (list.length >= LIMIT) notes.push("Only the newest " + LIMIT + " orders were read. Narrow the date range if a month looks incomplete.");
    return (cache.orders = list);
  }
  async function bookingsAll() {
    if (cache.bookings) return cache.bookings;
    let list;
    if (A.role === "master") {
      const snap = await A.db.collection("bookings").orderBy("createdAt", "desc").limit(LIMIT).get();
      list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } else list = await A.listStaffBookings();
    if (list.length >= LIMIT) notes.push("Only the newest " + LIMIT + " bookings were read. Narrow the date range if a month looks incomplete.");
    return (cache.bookings = list);
  }
  async function invoicesAll() {
    if (cache.invoices) return cache.invoices;
    const snap = await A.db.collection("invoices").orderBy("issuedAt", "desc").limit(LIMIT).get();
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (list.length >= LIMIT) notes.push("Only the newest " + LIMIT + " invoices were read. Narrow the date range.");
    return (cache.invoices = list);
  }
  async function providerOrdersAll() {
    if (cache.po) return cache.po;
    const list = await S.deliveredProviderOrders();
    if (list.length >= 3000) notes.push("Only the newest 3000 provider order records were read. Narrow the date range.");
    return (cache.po = list);
  }
  async function providerNames() {
    if (cache.names) return cache.names;
    const names = {};
    try { (await A.listProviders()).forEach((p) => { names[p.id] = p.name || p.email || p.id; }); } catch (_) { /* names are optional */ }
    return (cache.names = names);
  }

  const inRange = (day, r) => (!r.from || day >= r.from) && (!r.to || day <= r.to);

  // Adds the amounts of one row to a group, creating the group the first time.
  function add(map, key, base) { return map.get(key) || (map.set(key, { ...base }), map.get(key)); }

  // ---- The reports. Each returns { columns: [{ label, type }], rows: [[...]], totals: true | false } ----
  // Column types: text, int, money (whole rupees), rs2 (rupees with paise).
  const T = { text: "text", int: "int", money: "money", rs2: "rs2" };

  async function salesBy(r, keyOf, label) {
    const [orders, po] = await Promise.all([ordersAll(), providerOrdersAll()]);
    const payout = {};
    po.forEach((p) => { payout[p.orderId] = (payout[p.orderId] || 0) + (Number(p.payout) || 0); });
    const groups = new Map();
    orders.filter((o) => o.status === "delivered" && inRange(ymd(deliveredMs(o)), r)).forEach((o) => {
      const g = add(groups, keyOf(o), { orders: 0, items: 0, delivery: 0, total: 0, online: 0, cash: 0, earned: 0 });
      const total = Number(o.total) || 0;
      g.orders += 1; g.items += Number(o.subtotal) || 0; g.delivery += Number(o.deliveryFee) || 0; g.total += total;
      if (o.payment === "online") g.online += total; else g.cash += total;
      g.earned += payout[o.id] || 0;
    });
    notes.push("Service charge is the item amount customers paid minus what the providers earned, with GST included. Orders delivered before the backend was deployed have no provider earnings, so their service charge shows as the whole item amount.");
    return {
      columns: [{ label, type: T.text }, { label: "Orders", type: T.int }, { label: "Items", type: T.money }, { label: "Delivery", type: T.money },
        { label: "Total", type: T.money }, { label: "Paid online", type: T.money }, { label: "Cash on delivery", type: T.money },
        { label: "Provider earnings", type: T.money }, { label: "Service charge (GST incl.)", type: T.money }],
      rows: [...groups.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, g]) => [k, g.orders, g.items, g.delivery, g.total, g.online, g.cash, g.earned, g.items - g.earned]),
      totals: true,
    };
  }

  async function salesByProvider(r) {
    const [orders, po, names] = await Promise.all([ordersAll(), providerOrdersAll(), providerNames()]);
    const byId = new Map(orders.map((o) => [o.id, o]));
    const groups = new Map();
    po.forEach((p) => {
      const day = ymd(ms(p.deliveredAt) || ms(p.updatedAt) || ms(p.createdAt));
      if (!inRange(day, r)) return;
      const g = add(groups, p.ownerUid, { orders: 0, sales: 0, earned: 0 });
      g.orders += 1;
      g.earned += Number(p.payout) || 0;
      const o = byId.get(p.orderId);
      if (o) (o.lines || []).filter((l) => l.ownerUid === p.ownerUid).forEach((l) => { g.sales += (Number(l.qty) || 0) * (Number(l.unitPrice) || 0); });
    });
    return {
      columns: [{ label: "Provider", type: T.text }, { label: "Delivered orders", type: T.int }, { label: "Sold to customers", type: T.money },
        { label: "Provider earnings", type: T.money }, { label: "Service charge (GST incl.)", type: T.money }],
      rows: [...groups.entries()].map(([uid, g]) => [names[uid] || "A provider", g.orders, g.sales, g.earned, g.sales - g.earned]).sort((a, b) => b[3] - a[3]),
      totals: true,
    };
  }

  async function salesByService(r) {
    const orders = await ordersAll();
    const groups = new Map();
    orders.filter((o) => o.status === "delivered" && inRange(ymd(deliveredMs(o)), r)).forEach((o) => {
      const seen = new Set();
      (o.lines || []).forEach((l) => {
        const g = add(groups, l.service || "Other", { orders: 0, qty: 0, sales: 0 });
        if (!seen.has(l.service)) { g.orders += 1; seen.add(l.service); }
        g.qty += Number(l.qty) || 0;
        g.sales += (Number(l.qty) || 0) * (Number(l.unitPrice) || 0);
      });
    });
    return {
      columns: [{ label: "Service", type: T.text }, { label: "Orders", type: T.int }, { label: "Quantity", type: T.int }, { label: "Sales (items only)", type: T.money }],
      rows: [...groups.entries()].map(([k, g]) => [k, g.orders, g.qty, g.sales]).sort((a, b) => b[3] - a[3]),
      totals: true,
    };
  }

  async function refunds(r) {
    const orders = await ordersAll();
    const label = { refund_due: "Refund due", refunding: "Refunding", refunded: "Refunded" };
    const rows = orders.filter((o) => label[o.paymentStatus])
      .map((o) => ({ o, day: ymd(ms(o.refundedAt) || ms(o.updatedAt) || ms(o.createdAt)) }))
      .filter((x) => inRange(x.day, r)).sort((a, b) => (a.day < b.day ? -1 : 1))
      .map((x) => [x.day, code(x.o.id), areaName(x.o), Number(x.o.total) || 0, label[x.o.paymentStatus]]);
    return {
      columns: [{ label: "Date", type: T.text }, { label: "Order", type: T.text }, { label: "Area", type: T.text }, { label: "Amount", type: T.money }, { label: "Status", type: T.text }],
      rows, totals: [3],
    };
  }

  async function gst(r) {
    const invoices = await invoicesAll();
    const groups = new Map();
    invoices.forEach((inv) => {
      const t = ms(inv.issuedAt);
      if (!t || !inRange(ymd(t), r)) return;
      const month = ymd(t).slice(0, 7);
      (inv.lines || []).forEach((l) => {
        const key = month + "|" + Number(l.rate);
        const g = add(groups, key, { month, rate: Number(l.rate), ids: new Set(), taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 });
        g.ids.add(inv.id);
        g.taxable += Number(l.taxable) || 0; g.cgst += Number(l.cgst) || 0; g.sgst += Number(l.sgst) || 0; g.igst += Number(l.igst) || 0; g.total += Number(l.total) || 0;
      });
    });
    const rs = (p) => Math.round(p) / 100;
    notes.push("Taken from the invoices, on the date each invoice was issued. Prices include GST, so Taxable value plus the three tax columns equals the invoice total.");
    return {
      columns: [{ label: "Month", type: T.text }, { label: "GST rate %", type: T.text }, { label: "Invoices", type: T.int }, { label: "Taxable value", type: T.rs2 },
        { label: "CGST", type: T.rs2 }, { label: "SGST", type: T.rs2 }, { label: "IGST", type: T.rs2 }, { label: "Invoice total", type: T.rs2 }],
      rows: [...groups.values()].sort((a, b) => (a.month + a.rate < b.month + b.rate ? -1 : 1))
        .map((g) => [g.month, String(g.rate), g.ids.size, rs(g.taxable), rs(g.cgst), rs(g.sgst), rs(g.igst), rs(g.total)]),
      totals: [3, 4, 5, 6, 7],
    };
  }

  async function bookingsByServiceArea(r) {
    const list = await bookingsAll();
    const groups = new Map();
    list.filter((b) => b.createdAt && inRange(ymd(ms(b.createdAt)), r)).forEach((b) => {
      const g = add(groups, (b.service || "Other") + "|" + areaName(b), { service: b.service || "Other", area: areaName(b), total: 0, requested: 0, confirmed: 0, completed: 0, cancelled: 0 });
      g.total += 1;
      if (g[b.status] !== undefined) g[b.status] += 1;
    });
    return {
      columns: [{ label: "Service", type: T.text }, { label: "Area", type: T.text }, { label: "Bookings", type: T.int }, { label: "Requested", type: T.int },
        { label: "Confirmed", type: T.int }, { label: "Completed", type: T.int }, { label: "Cancelled", type: T.int }],
      rows: [...groups.values()].sort((a, b) => (a.service + a.area < b.service + b.area ? -1 : 1)).map((g) => [g.service, g.area, g.total, g.requested, g.confirmed, g.completed, g.cancelled]),
      totals: [2, 3, 4, 5, 6],
    };
  }

  async function ordersByArea(r) {
    const orders = await ordersAll();
    const master = A.role === "master";
    const groups = new Map();
    orders.filter((o) => o.createdAt && inRange(ymd(ms(o.createdAt)), r)).forEach((o) => {
      const g = add(groups, areaName(o), { orders: 0, placed: 0, confirmed: 0, out_for_delivery: 0, delivered: 0, cancelled: 0, value: 0 });
      g.orders += 1;
      if (g[o.status] !== undefined) g[o.status] += 1;
      if (o.status === "delivered") g.value += Number(o.total) || 0;
    });
    const columns = [{ label: "Delivery area", type: T.text }, { label: "Orders", type: T.int }, { label: "Placed", type: T.int }, { label: "Confirmed", type: T.int },
      { label: "Out for delivery", type: T.int }, { label: "Delivered", type: T.int }, { label: "Cancelled", type: T.int }];
    if (master) columns.push({ label: "Delivered value", type: T.money });
    return {
      columns,
      rows: [...groups.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, g]) => {
        const row = [k, g.orders, g.placed, g.confirmed, g.out_for_delivery, g.delivered, g.cancelled];
        if (master) row.push(g.value);
        return row;
      }),
      totals: master ? [1, 2, 3, 4, 5, 6, 7] : [1, 2, 3, 4, 5, 6],
    };
  }

  const REPORTS = [
    { id: "sales-day", label: "Sales by day", money: true, run: (r) => salesBy(r, (o) => ymd(deliveredMs(o)), "Day") },
    { id: "sales-area", label: "Sales by area", money: true, run: (r) => salesBy(r, areaName, "Delivery area") },
    { id: "sales-provider", label: "Sales by provider", money: true, run: salesByProvider },
    { id: "sales-service", label: "Sales by service", money: true, run: salesByService },
    { id: "refunds", label: "Refunds", money: true, run: refunds },
    { id: "gst", label: "GST summary by month", money: true, run: gst },
    { id: "bookings", label: "Bookings by service and area (counts)", money: false, run: bookingsByServiceArea },
    { id: "orders-area", label: "Orders by area (counts)", money: false, run: ordersByArea },
  ];

  // ---- Showing the result ----
  let current = null;   // last result, for the CSV

  const fmt = (v, type) => {
    if (type === T.money) return S.inr(v);
    if (type === T.rs2) return "₹" + Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (type === T.int) return Number(v).toLocaleString("en-IN");
    return String(v == null ? "" : v);
  };

  function render(rep, res, range) {
    $("rp-title").textContent = rep.label + ": " + (range.from || "start") + " to " + (range.to || "today");
    const head = $("rp-head"), body = $("rp-body"), foot = $("rp-foot");
    head.textContent = ""; body.textContent = ""; foot.textContent = "";
    const hr = document.createElement("tr");
    res.columns.forEach((c) => hr.appendChild(Object.assign(mk("th", c.type === T.text ? "" : "num", c.label), { scope: "col" })));
    head.appendChild(hr);
    res.rows.forEach((row) => {
      const tr = document.createElement("tr");
      row.forEach((v, i) => tr.appendChild(mk("td", res.columns[i].type === T.text ? "" : "num", fmt(v, res.columns[i].type))));
      body.appendChild(tr);
    });
    if (res.totals && res.rows.length) {
      const cols = Array.isArray(res.totals) ? res.totals : res.columns.map((c, i) => (c.type === T.text ? -1 : i)).filter((i) => i >= 0);
      const tr = document.createElement("tr");
      res.columns.forEach((c, i) => {
        if (i === 0) tr.appendChild(mk("th", "", "Total"));
        else if (cols.includes(i)) tr.appendChild(mk("th", "num", fmt(res.rows.reduce((s, row) => s + (Number(row[i]) || 0), 0), c.type)));
        else tr.appendChild(mk("th", "", ""));
      });
      foot.appendChild(tr);
    }
    $("rp-count").textContent = res.rows.length + (res.rows.length === 1 ? " row" : " rows");
    $("rp-notes").textContent = "";
    [...new Set(notes)].forEach((n) => $("rp-notes").appendChild(mk("li", "", n)));
    current = { rep, res, range };
  }

  async function run() {
    const rep = REPORTS.find((x) => x.id === $("rp-type").value);
    if (!rep) return;
    const range = { from: $("rp-from").value, to: $("rp-to").value };
    if (range.from && range.to && range.from > range.to) return say($("rp-msg"), "The From date must not be after the To date.", "error");
    notes = [];
    for (const k of Object.keys(cache)) delete cache[k];
    say($("rp-msg"), "Working it out...");
    try {
      const res = await rep.run(range);
      say($("rp-msg"), res.rows.length ? "" : "Nothing in this date range.", "");
      render(rep, res, range);
    } catch (_) {
      say($("rp-msg"), "Could not build this report. Check that the Firestore rules from SETUP.md are published.", "error");
    }
  }

  function csvCell(v) {
    let s = String(v == null ? "" : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;   // stop spreadsheet formula injection
    return '"' + s.replace(/"/g, '""') + '"';
  }
  $("rp-csv").addEventListener("click", () => {
    if (!current) return say($("rp-msg"), "Press Show first.", "error");
    const lines = [current.res.columns.map((c) => csvCell(c.label)).join(",")];
    current.res.rows.forEach((row) => lines.push(row.map(csvCell).join(",")));
    const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "dwaarseva-" + current.rep.id + ".csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });
  $("rp-print").addEventListener("click", () => {
    if (!current) return say($("rp-msg"), "Press Show first.", "error");
    document.body.classList.add("print-report");
    window.print();
    setTimeout(() => document.body.classList.remove("print-report"), 500);
  });
  $("rp-go").addEventListener("click", run);

  // Fill the list of reports for whoever is signed in. Dates start at the first day of this month.
  D.onReady(() => {
    const sel = $("rp-type");
    sel.textContent = "";
    REPORTS.filter((r) => !r.money || A.role === "master").forEach((r) => sel.appendChild(new Option(r.label, r.id)));
    const today = ymd(Date.now());
    $("rp-from").value = today.slice(0, 8) + "01";
    $("rp-to").value = today;
    $("rp-note-role").textContent = A.role === "master"
      ? "You can see every report."
      : "You see counts for your own cities and areas. Money reports are for the master admin.";
  });
})();

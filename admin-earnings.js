// Earnings tab (master only): what each provider earned from delivered item orders, and what is still to pay.
// Earned = the provider's own price times quantity (never the service charge). Paid = the payment records you added.
(function () {
  const D = window.dwAdmin;
  if (!D) return;
  const A = D.A;
  const S = window.dwShop;
  const $ = D.$;
  const say = D.say;
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

  let result = [];

  // Dates are compared as Indian dates (YYYY-MM-DD).
  const ymd = (ms) => new Date(ms + 19800000).toISOString().slice(0, 10);

  async function run() {
    const out = $("ea-msg");
    say(out, "Working it out...");
    try {
      const from = $("ea-from").value, to = $("ea-to").value;
      const inRange = (d) => (!from || d >= from) && (!to || d <= to);
      const [orders, providers] = await Promise.all([S.deliveredProviderOrders(), A.listProviders()]);
      const names = {};
      providers.forEach((p) => { names[p.id] = p.name || p.email || p.id; });

      const by = {};
      orders.forEach((o) => {
        const ms = o.deliveredAt && o.deliveredAt.toMillis ? o.deliveredAt.toMillis() : 0;
        if (!ms || !inRange(ymd(ms))) return;
        const r = (by[o.ownerUid] = by[o.ownerUid] || { uid: o.ownerUid, orders: 0, earned: 0, paid: 0 });
        r.orders += 1;
        r.earned += Number(o.payout) || 0;
      });

      // Payments recorded for each provider in the same date range.
      const uids = Object.keys(by);
      const pays = await Promise.all(uids.map((u) => A.adminListPayments(u).catch(() => [])));
      uids.forEach((u, i) => {
        pays[i].forEach((p) => { if (p.date && inRange(p.date)) by[u].paid += Number(p.amount) || 0; });
      });

      result = uids.map((u) => ({ ...by[u], name: names[u] || "A provider" })).sort((a, b) => b.earned - a.earned);
      render();
      say(out, result.length ? "" : "No delivered orders in this range yet.", "");
    } catch (_) {
      say(out, "Could not load earnings. Check that the Firestore rules from SETUP.md are published.", "error");
    }
  }

  function render() {
    const body = $("ea-body");
    body.textContent = "";
    let o = 0, e = 0, p = 0;
    result.forEach((r) => {
      const tr = document.createElement("tr");
      tr.appendChild(mk("td", "", r.name));
      tr.appendChild(mk("td", "", String(r.orders)));
      tr.appendChild(mk("td", "", S.inr(r.earned)));
      tr.appendChild(mk("td", "", S.inr(r.paid)));
      tr.appendChild(mk("td", "", S.inr(r.earned - r.paid)));
      body.appendChild(tr);
      o += r.orders; e += r.earned; p += r.paid;
    });
    const foot = $("ea-foot");
    foot.textContent = "";
    if (result.length) {
      const tr = document.createElement("tr");
      tr.appendChild(mk("th", "", "Total"));
      [String(o), S.inr(e), S.inr(p), S.inr(e - p)].forEach((v) => tr.appendChild(mk("th", "", v)));
      foot.appendChild(tr);
    }
  }

  function csvCell(v) {
    let s = String(v == null ? "" : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  $("ea-csv").addEventListener("click", () => {
    const lines = [["Provider", "Delivered orders", "Earned", "Paid", "Still to pay"].map(csvCell).join(",")];
    result.forEach((r) => lines.push([r.name, r.orders, r.earned, r.paid, r.earned - r.paid].map(csvCell).join(",")));
    const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "dwaarseva-earnings.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  $("ea-go").addEventListener("click", run);
  D.register("earnings", run);
})();

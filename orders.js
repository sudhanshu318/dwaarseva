// "My orders": status, expected delivery set by the provider, and cancellation while allowed.
(function () {
  const A = window.dwAuth;
  const S = window.dwShop;
  const C = window.DWAARSEVA || {};
  const $ = (id) => document.getElementById(id);
  const msg = $("od-msg");
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

  const LABEL = { placed: "Placed", confirmed: "Confirmed", out_for_delivery: "Out for delivery", delivered: "Delivered", cancelled: "Cancelled" };
  const when = (iso) => { const d = new Date(iso); return iso && !isNaN(d) ? d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : ""; };
  const stamp = (t) => (t && t.toDate ? t.toDate().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "");

  async function card(o) {
    const c = mk("article", "pv-card od-card");
    const head = mk("div", "od-head");
    head.appendChild(mk("h2", "", "Order " + o.id.slice(0, 8).toUpperCase()));
    head.appendChild(mk("span", "pv-badge" + (o.status === "delivered" ? " ok" : ""), LABEL[o.status] || o.status));
    c.appendChild(head);
    c.appendChild(mk("p", "note", "Placed " + stamp(o.createdAt)));

    const ul = mk("ul", "od-lines");
    (o.lines || []).forEach((l) => ul.appendChild(mk("li", "", l.qty + " x " + l.name + "  (" + S.inr(l.unitPrice * l.qty) + ")")));
    c.appendChild(ul);
    c.appendChild(mk("p", "", "Items " + S.inr(o.subtotal) + ", delivery " + (o.deliveryFee ? S.inr(o.deliveryFee) : "free") + ". Total " + S.inr(o.total) + ", cash on delivery."));
    c.appendChild(mk("p", "note", "Delivery to: " + o.address));

    // Expected delivery, set by the provider.
    const times = mk("div", "od-times");
    c.appendChild(times);
    try {
      const docs = await S.providerOrderDocs(o);
      const set = docs.map((d) => d.deliveryAt).filter(Boolean).sort();
      if (o.status === "cancelled") times.textContent = "";
      else if (set.length) times.textContent = "Expected delivery: " + when(set[set.length - 1]) + (docs.length > 1 ? " (latest of your providers)" : "");
      else times.textContent = "Waiting for the provider to confirm the expected delivery date and time.";
    } catch (_) { times.textContent = ""; }

    const open = (o.status === "placed" || o.status === "confirmed") && o.cancelUntil && o.cancelUntil.toMillis && Date.now() < o.cancelUntil.toMillis();
    if (open) {
      const b = mk("button", "btn btn-small btn-ghost", "Cancel order");
      b.type = "button";
      b.addEventListener("click", async () => {
        if (!confirm("Cancel this order?")) return;
        b.disabled = true;
        try { await S.cancelOrder(o); load(); }
        catch (_) { b.disabled = false; msg.textContent = "Could not cancel. Please call " + (C.phone || "us") + "."; msg.className = "form-status error"; }
      });
      c.appendChild(b);
      c.appendChild(mk("p", "note", "You can cancel until " + stamp(o.cancelUntil) + "."));
    } else if (o.status === "placed" || o.status === "confirmed") {
      c.appendChild(mk("p", "note", "The cancellation time has passed. Please call " + (C.phone || "us") + " if you need help."));
    }
    return c;
  }

  async function load() {
    const list = $("od-list");
    list.textContent = "";
    if (!A.configured) { msg.textContent = "Orders are not available right now."; msg.className = "form-status error"; return; }
    await A.ready;
    if (!A.user) { msg.textContent = "No orders on this device yet."; msg.className = "form-status"; return; }
    try {
      const orders = await S.myOrders();
      msg.textContent = orders.length ? "" : "No orders yet.";
      msg.className = "form-status";
      for (const o of orders) list.appendChild(await card(o));
    } catch (_) {
      msg.textContent = "Could not load your orders. Please try again.";
      msg.className = "form-status error";
    }
  }
  load();
})();

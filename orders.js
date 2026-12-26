// "My orders": status, expected delivery set by the provider, and cancellation while allowed.
(function () {
  const A = window.dwAuth;
  const S = window.dwShop;
  const C = window.DWAARSEVA || {};
  const $ = (id) => document.getElementById(id);
  const msg = $("od-msg");
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

  const LABEL = { payment_pending: "Payment pending", placed: "Placed", confirmed: "Confirmed", out_for_delivery: "Out for delivery", delivered: "Delivered", cancelled: "Cancelled", expired: "Expired" };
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
    const payText = o.payment === "online" ? "paid online" : "cash on delivery";
    c.appendChild(mk("p", "", "Items " + S.inr(o.subtotal) + ", delivery " + (o.deliveryFee ? S.inr(o.deliveryFee) : "free") + ". Total " + S.inr(o.total) + ", " + payText + "."));

    // Online payment status
    const ps = o.paymentStatus;
    const payNote = mk("p", "note");
    if (o.status === "payment_pending") {
      const left = o.expiresAt && o.expiresAt.toMillis ? Math.max(0, Math.ceil((o.expiresAt.toMillis() - Date.now()) / 60000)) : 0;
      payNote.textContent = left > 0 ? "Payment not completed yet. This order is held for about " + left + " more minute" + (left === 1 ? "" : "s") + "." : "Payment time is over. This order will expire shortly.";
      c.appendChild(payNote);
      if (left > 0) {
        const pay = mk("button", "btn btn-small", "Pay now");
        pay.type = "button";
        pay.addEventListener("click", async () => {
          pay.disabled = true;
          try { await S.payOnline({ id: o.id, total: o.total, razorpayOrderId: o.razorpayOrderId }, { name: o.name, email: o.email || "", contact: o.phone }); load(); }
          catch (err) {
            pay.disabled = false;
            msg.textContent = err && err.dismissed ? "Payment not completed." : ((err && err.message) || "The payment could not be confirmed.");
            msg.className = "form-status error";
          }
        });
        c.appendChild(pay);
      }
    } else if (o.status === "expired") {
      payNote.textContent = "Payment was not completed in time, so this order expired. You were not charged. If money was taken from your account it will be refunded.";
      c.appendChild(payNote);
    } else if (ps === "refund_due") {
      payNote.textContent = "Your order was cancelled. We will refund the full amount to your original payment method soon.";
      c.appendChild(payNote);
    } else if (ps === "refunding") {
      payNote.textContent = "Your refund is being processed.";
      c.appendChild(payNote);
    } else if (ps === "refunded") {
      payNote.textContent = "Refunded. It usually reaches your account in 5 to 7 working days.";
      c.appendChild(payNote);
    } else if (ps === "failed") {
      payNote.textContent = "The last payment attempt failed.";
      c.appendChild(payNote);
    }

    // Tax invoice, issued when the order is delivered
    if (o.invoiceNo) {
      const inv = mk("a", "btn btn-small btn-ghost", "View invoice " + o.invoiceNo);
      inv.href = "invoice.html?order=" + encodeURIComponent(o.id);
      c.appendChild(inv);
    } else if (o.status === "delivered") {
      c.appendChild(mk("p", "note", "Your invoice will appear here shortly."));
    }
    c.appendChild(mk("p", "note", "Delivery to: " + o.address));

    // Expected delivery, set by the provider.
    const times = mk("div", "od-times");
    c.appendChild(times);
    try {
      const docs = (o.status === "payment_pending" || o.status === "expired") ? [] : await S.providerOrderDocs(o);
      const set = docs.map((d) => d.deliveryAt).filter(Boolean).sort();
      if (o.status === "cancelled" || o.status === "payment_pending" || o.status === "expired") times.textContent = "";
      else if (set.length) times.textContent = "Expected delivery: " + when(set[set.length - 1]) + (docs.length > 1 ? " (latest of your providers)" : "");
      else times.textContent = "Waiting for the provider to confirm the expected delivery date and time.";
    } catch (_) { times.textContent = ""; }

    const open = (o.status === "placed" || o.status === "confirmed") && o.cancelUntil && o.cancelUntil.toMillis && Date.now() < o.cancelUntil.toMillis();
    if (open) {
      const b = mk("button", "btn btn-small btn-ghost", "Cancel order");
      b.type = "button";
      b.addEventListener("click", async () => {
        if (!confirm(window.dwT ? window.dwT("Cancel this order?") : "Cancel this order?")) return;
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

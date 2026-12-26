// Orders and Enquiries tabs. Managers see orders delivered to, or picked up from, their cities and areas.
(function () {
  const D = window.dwAdmin;
  if (!D) return;
  const A = D.A;
  const S = window.dwShop;
  const $ = D.$;
  const say = D.say;
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const stamp = (t) => (t && t.toDate ? t.toDate().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : "");
  const when = (iso) => { const d = new Date(iso); return iso && !isNaN(d) ? d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : ""; };
  const me = () => String((A.user && A.user.email) || "").toLowerCase();
  const STATUS = { payment_pending: "Payment pending", expired: "Expired", placed: "Placed", confirmed: "Confirmed", out_for_delivery: "Out for delivery", delivered: "Delivered", cancelled: "Cancelled" };

  const PAY = { cod: "Cash on delivery", pending: "Waiting for payment", paid: "Paid online", failed: "Payment failed", expired: "Payment expired", refund_due: "Refund due", refunding: "Refunding", refunded: "Refunded" };
  const payLabel = (o) => (o.payment === "online" ? (PAY[o.paymentStatus] || o.paymentStatus || "Online") : "Cash on delivery");

  // ================= Orders =================
  let orders = [];
  let ordersLoaded = false;
  let current = null;

  function omatch(o) {
    const s = $("or-status-filter").value;
    if (s && o.status !== s) return false;
    const q = $("or-search").value.trim().toLowerCase();
    if (!q) return true;
    return [o.name, o.phone, o.address, o.city, o.area, o.id].some((v) => String(v || "").toLowerCase().includes(q));
  }

  function renderOrders() {
    const body = $("or-body");
    body.textContent = "";
    const shown = orders.filter(omatch);
    shown.forEach((o) => {
      const tr = document.createElement("tr");
      tr.appendChild(mk("td", "", stamp(o.createdAt)));
      const c = mk("td");
      c.appendChild(mk("strong", "", o.name));
      c.appendChild(document.createElement("br"));
      const a = mk("a", "", o.phone);
      a.href = "tel:" + String(o.phone || "").replace(/[^\d+]/g, "");
      c.appendChild(a);
      c.appendChild(document.createElement("br"));
      c.appendChild(document.createTextNode([o.area, o.city].filter(Boolean).join(", ")));
      tr.appendChild(c);
      tr.appendChild(mk("td", "", (o.lines || []).map((l) => l.qty + " x " + l.name).join("; ")));
      const tot = mk("td", "", S.inr(o.total));
      tot.appendChild(document.createElement("br"));
      tot.appendChild(mk("span", "note", payLabel(o)));
      tr.appendChild(tot);
      const st = mk("td");
      const sel = mk("select");
      sel.setAttribute("aria-label", "Status of order " + o.id.slice(0, 8));
      Object.keys(STATUS).forEach((k) => { const op = new Option(STATUS[k], k); op.selected = k === o.status; sel.appendChild(op); });
      sel.disabled = o.status === "payment_pending" || o.status === "expired";
      sel.addEventListener("change", async () => {
        sel.disabled = true;
        try { await S.staffUpdateOrder(o, { status: sel.value }); o.status = sel.value;
          if (o.status === "delivered" && o.invoiceNo) say($("or-msg"), "Delivered. Invoice " + o.invoiceNo + " issued.", "ok");
          else if (o.status === "delivered" && o.invoiceHold) say($("or-msg"), "Delivered. The invoice is waiting: " + o.invoiceHold, "error");
          else say($("or-msg"), "Status updated.", "ok"); }
        catch (_) { sel.value = o.status; say($("or-msg"), "Could not update the status. You may not have permission for this order.", "error"); }
        sel.disabled = false;
      });
      st.appendChild(sel);
      tr.appendChild(st);
      const act = mk("td");
      const b = mk("button", "btn btn-small btn-ghost", "Details");
      b.type = "button";
      b.addEventListener("click", () => openOrder(o));
      act.appendChild(b);
      tr.appendChild(act);
      body.appendChild(tr);
    });
    $("or-count").textContent = shown.length + " of " + orders.length + " orders";
  }

  async function loadOrders() {
    say($("or-msg"), "Loading orders...");
    try {
      await S.loadSettings(true);
      orders = await S.staffOrders();
      ordersLoaded = true;
      say($("or-msg"), "");
      renderOrders();
    } catch (_) {
      say($("or-msg"), "Could not load orders. Check that the Firestore rules from SETUP.md are published.", "error");
    }
  }

  function waLink(o, delivery) {
    let digits = String(o.phone || "").replace(/\D/g, "");
    if (digits.length === 10) digits = "91" + digits;
    const text = "Hi " + o.name + ", your Dwaarseva order " + o.id.slice(0, 8).toUpperCase() + " is " + (STATUS[o.status] || o.status).toLowerCase() +
      (delivery ? ". Expected delivery: " + when(delivery) : "") + ". Total " + S.inr(o.total) + ", cash on delivery.";
    return "https://wa.me/" + digits + "?text=" + encodeURIComponent(text);
  }

  async function openOrder(o) {
    current = o;
    $("or-d-title").textContent = "Order " + o.id.slice(0, 8).toUpperCase();
    say($("or-d-status"), "");
    const dl = $("or-d-list");
    dl.textContent = "";
    const pair = (k, v, node) => { const dt = mk("dt", "", k); const dd = mk("dd"); if (node) dd.appendChild(node); else dd.textContent = v === undefined || v === "" ? "-" : String(v); dl.append(dt, dd); };
    pair("Customer", o.name + ", " + o.phone);
    pair("Address", o.address + (o.landmark ? " (near " + o.landmark + ")" : ""));
    pair("Delivery area", [o.area, o.city].filter(Boolean).join(", "));
    const map = mk("a", "", "Open delivery pin on OpenStreetMap");
    map.href = "https://www.openstreetmap.org/?mlat=" + o.lat + "&mlon=" + o.lng + "#map=17/" + o.lat + "/" + o.lng;
    map.target = "_blank"; map.rel = "noopener";
    pair("Delivery pin", "", map);
    pair("Customer notes", o.notes);
    pair("Items", (o.lines || []).map((l) => l.qty + " x " + l.name + " @ " + S.inr(l.unitPrice)).join("; "));
    pair("Items total", S.inr(o.subtotal));
    pair("Delivery charge now", o.deliveryFee ? S.inr(o.deliveryFee) : "Free");
    pair("Estimated distance", o.deliveryKm + " km (farthest pickup)");
    pair("Total", S.inr(o.total));
    pair("Payment", payLabel(o));
    if (o.payment === "online") {
      pair("Razorpay payment ID", o.razorpayPaymentId || "-");
      if (o.refundId) pair("Refund ID", o.refundId);
      if (o.refundError) pair("Last refund error", o.refundError);
    }
    if (o.invoiceNo) pair("Invoice", o.invoiceNo);
    else if (o.invoiceHold) pair("Invoice waiting", o.invoiceHold);
    pair("Cancel allowed until", stamp(o.cancelUntil));

    // Provider times.
    let latest = "";
    try {
      const docs = await S.providerOrderDocs(o);
      docs.forEach((d, i) => {
        pair("Provider " + (i + 1) + " pickup", d.pickupAt ? when(d.pickupAt) : "Not set yet");
        pair("Provider " + (i + 1) + " delivery", d.deliveryAt ? when(d.deliveryAt) : "Not set yet");
        if (d.deliveryAt && d.deliveryAt > latest) latest = d.deliveryAt;
      });
      // Delivered, but the provider's earnings were not recorded (a manager cannot read prices outside their own areas).
      const missing = docs.filter((d) => !(Number(d.payout) > 0));
      if (o.status === "delivered" && missing.length) {
        if (A.role === "master") {
          const fix = mk("button", "btn btn-small", "Calculate earnings");
          fix.type = "button";
          fix.addEventListener("click", async () => {
            fix.disabled = true;
            try {
              const payouts = await window.dwLite.payoutsFor(o);
              await Promise.all(docs.map((d) => A.db.collection("providerOrders").doc(d.id).update({ payout: payouts[d.ownerUid] || 0, updatedAt: A.sv() })));
              fix.textContent = "Done. Reopen the order to see it.";
            } catch (_) { fix.disabled = false; fix.textContent = "Could not calculate. Try again."; }
          });
          pair("Provider earnings", "", fix);
        } else pair("Provider earnings", "Not recorded yet. The master can calculate it.");
      }
    } catch (_) { pair("Provider times", "Could not load"); }

    // Browser-side totals are not server-checked in Stage 2, so flag anything that looks off.
    const ck = $("or-d-check");
    ck.textContent = "";
    const note = (text, bad) => ck.appendChild(mk("li", bad ? "form-status error" : "", text));
    let bad = false;
    for (const l of o.lines || []) {
      try {
        const cur = await S.getListing(l.listingId);
        if (!cur) { note(l.name + ": listing is not visible any more (sold, hidden or removed).", true); bad = true; }
        else if (Number(cur.finalPrice) !== Number(l.unitPrice)) { note(l.name + ": ordered at " + S.inr(l.unitPrice) + " but the current price is " + S.inr(cur.finalPrice) + ".", true); bad = true; }
      } catch (_) { note(l.name + ": could not check the price.", false); }
    }
    const sub = (o.lines || []).reduce((s, l) => s + l.qty * l.unitPrice, 0);
    if (sub !== Number(o.subtotal)) { note("Items total does not match the lines (" + S.inr(sub) + ").", true); bad = true; }
    if (Number(o.total) !== Number(o.subtotal) + Number(o.deliveryFee)) { note("Total does not equal items plus delivery.", true); bad = true; }
    if (!bad) note("Prices and totals look correct.", false);

    $("or-fee").value = o.deliveryFee || 0;
    // The delivery charge is locked once the customer has paid online.
    $("or-fee").disabled = o.payment === "online";
    $("or-refund").hidden = !(o.payment === "online" && o.paymentStatus === "refund_due");
    $("or-refund").disabled = false;
    $("or-issue").hidden = !(o.status === "delivered" && !o.invoiceNo);
    $("or-issue").disabled = false;
    $("or-invoice").hidden = !o.invoiceNo;
    if (o.invoiceNo) $("or-invoice").href = "invoice.html?order=" + encodeURIComponent(o.id);
    $("or-note").value = o.staffNote || "";
    $("or-wa").href = waLink(o, latest);
    $("or-detail").hidden = false;
    $("or-detail").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  $("or-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!current) return;
    const fee = Math.round(Number($("or-fee").value));
    if (!(fee >= 0 && fee <= 10000)) return say($("or-d-status"), "Enter the delivery charge as a whole number of rupees.", "error");
    const fields = { deliveryFee: fee, total: Number(current.subtotal) + fee, staffNote: $("or-note").value.trim() };
    try {
      await S.staffUpdateOrder(current, fields);
      Object.assign(current, fields);
      say($("or-d-status"), "Saved.", "ok");
      renderOrders();
    } catch (_) { say($("or-d-status"), "Could not save. You may not have permission for this order.", "error"); }
  });
  $("or-refund").addEventListener("click", async () => {
    if (!current) return;
    if (!confirm("Refund " + S.inr(current.total) + " to the customer through Razorpay? This cannot be undone.")) return;
    const st = $("or-d-status");
    $("or-refund").disabled = true;
    say(st, "Sending the refund to Razorpay...");
    try {
      const r = await A.call("refundorder", { orderId: current.id });
      current.paymentStatus = "refunded";
      current.refundId = r.refundId;
      say(st, "Refunded. Razorpay refund ID " + r.refundId + ".", "ok");
      $("or-refund").hidden = true;
      renderOrders();
    } catch (err) {
      say(st, (err && err.message) || "The refund did not go through.", "error");
      $("or-refund").disabled = false;
    }
  });
  $("or-issue").addEventListener("click", async () => {
    if (!current) return;
    const st = $("or-d-status");
    $("or-issue").disabled = true;
    say(st, "Issuing the invoice...");
    try {
      const r = await window.dwLite.issueInvoice(current.id);
      if (r.state === "issued") {
        if (A.log) A.log("invoice.issue", "Invoice " + r.invoiceNo + " for order " + String(current.id).slice(0, 8).toUpperCase(), "orders/" + current.id);
        current.invoiceNo = r.invoiceNo;
        say(st, "Invoice " + r.invoiceNo + " issued.", "ok");
        $("or-issue").hidden = true;
        $("or-invoice").hidden = false;
        $("or-invoice").href = "invoice.html?order=" + encodeURIComponent(current.id);
      } else {
        say(st, r.reason || "The invoice could not be issued yet.", "error");
        $("or-issue").disabled = false;
      }
    } catch (err) {
      say(st, (err && err.message) || "Could not issue the invoice. Please try again.", "error");
      $("or-issue").disabled = false;
    }
  });
  $("or-d-close").addEventListener("click", () => { $("or-detail").hidden = true; current = null; });
  $("or-search").addEventListener("input", renderOrders);
  $("or-status-filter").addEventListener("change", renderOrders);
  $("or-refresh").addEventListener("click", loadOrders);

  // ================= Enquiries =================
  let enquiries = [];
  let enLoaded = false;
  const EN = { new: "New", contacted: "Contacted", closed: "Closed" };

  function renderEnquiries() {
    const body = $("en-body");
    body.textContent = "";
    const f = $("en-status-filter").value;
    const shown = enquiries.filter((e) => !f || e.status === f);
    shown.forEach((e) => {
      const tr = document.createElement("tr");
      tr.appendChild(mk("td", "", stamp(e.createdAt)));
      const c = mk("td");
      c.appendChild(mk("strong", "", e.name));
      c.appendChild(document.createElement("br"));
      const a = mk("a", "", e.phone);
      a.href = "tel:" + String(e.phone || "").replace(/[^\d+]/g, "");
      c.appendChild(a);
      tr.appendChild(c);
      tr.appendChild(mk("td", "", e.listingName));
      tr.appendChild(mk("td", "", [e.area, e.city].filter(Boolean).join(", ")));
      const m = mk("td", "", e.message || "");
      if (e.note) m.appendChild(mk("div", "note", "Note: " + e.note));
      tr.appendChild(m);
      tr.appendChild(mk("td", "", e.claimedByName || e.claimedBy || ""));
      const st = mk("td");
      const sel = mk("select");
      sel.setAttribute("aria-label", "Status of enquiry from " + e.name);
      Object.keys(EN).forEach((k) => { const op = new Option(EN[k], k); op.selected = k === e.status; sel.appendChild(op); });
      sel.addEventListener("change", async () => {
        try { await S.updateEnquiry(e.id, { status: sel.value }); e.status = sel.value; }
        catch (_) { sel.value = e.status; say($("en-msg"), "Could not update.", "error"); }
      });
      st.appendChild(sel);
      tr.appendChild(st);
      const act = mk("td");
      const mine = String(e.claimedBy || "").toLowerCase() === me();
      if (!e.claimedBy) {
        const t = mk("button", "btn btn-small", "Take");
        t.type = "button";
        t.addEventListener("click", async () => {
          try { await S.updateEnquiry(e.id, { claimedBy: me(), claimedByName: (A.user.displayName || A.user.email || "").slice(0, 80) }); loadEnquiries(); }
          catch (_) { say($("en-msg"), "Could not take it. Someone else may have taken it.", "error"); loadEnquiries(); }
        });
        act.appendChild(t);
      } else if (mine || A.role === "master") {
        const r = mk("button", "btn btn-small btn-ghost", "Release");
        r.type = "button";
        r.addEventListener("click", async () => {
          try { await S.updateEnquiry(e.id, { claimedBy: "", claimedByName: "" }); loadEnquiries(); }
          catch (_) { say($("en-msg"), "Could not release it.", "error"); }
        });
        act.appendChild(r);
      }
      act.appendChild(document.createTextNode(" "));
      const n = mk("button", "btn btn-small btn-ghost", "Note");
      n.type = "button";
      n.addEventListener("click", async () => {
        const text = prompt("Note about this enquiry:", e.note || "");
        if (text === null) return;
        try { await S.updateEnquiry(e.id, { note: text.slice(0, 300) }); e.note = text.slice(0, 300); renderEnquiries(); }
        catch (_) { say($("en-msg"), "Could not save the note.", "error"); }
      });
      act.appendChild(n);
      tr.appendChild(act);
      body.appendChild(tr);
    });
    $("en-count").textContent = shown.length + " of " + enquiries.length + " enquiries";
  }

  async function loadEnquiries() {
    say($("en-msg"), "Loading enquiries...");
    try {
      enquiries = await S.staffEnquiries();
      enLoaded = true;
      say($("en-msg"), "");
      renderEnquiries();
    } catch (_) {
      say($("en-msg"), "Could not load enquiries. Check that the Firestore rules from SETUP.md are published.", "error");
    }
  }
  $("en-status-filter").addEventListener("change", renderEnquiries);
  $("en-refresh").addEventListener("click", loadEnquiries);

  D.register("orders", () => { if (!ordersLoaded) loadOrders(); });
  D.register("enquiries", () => { if (!enLoaded) loadEnquiries(); });
  D.onReady(() => { ordersLoaded = false; enLoaded = false; orders = []; enquiries = []; $("or-detail").hidden = true; });
})();

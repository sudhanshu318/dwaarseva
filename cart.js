// Cart and checkout (cash on delivery). Guests can order; they get an anonymous account on this device.
(function () {
  const A = window.dwAuth;
  const S = window.dwShop;
  const C = window.DWAARSEVA || {};
  const $ = (id) => document.getElementById(id);
  const msg = $("ct-msg");
  const form = $("ct-form");
  let settings = null;
  let rows = [];            // { id, qty, l (listing or null), ok, km, far }
  let mapW = null;
  let hasLoc = false;
  let onlineOk = false;
  const MAX_LINES = 20;

  function say(el, text, kind) {
    el.className = "form-status" + (kind ? " " + kind : "");
    el.textContent = text;
    el.hidden = !text;
  }
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

  async function loadRows() {
    const entries = S.cart.get();
    rows = await Promise.all(entries.map(async (e) => {
      let l = null;
      try { l = await S.getListing(e.id); } catch (_) { l = null; }
      const ok = !!l && l.type !== "property" && l.status === "approved" && l.providerOk === true && l.available === true;
      return { id: e.id, qty: Math.max(1, Math.min(settings.maxQty, Number(e.qty) || 1)), l, ok };
    }));
  }

  // Works out the totals, the farthest pickup and the delivery charge.
  function compute() {
    const pin = S.pin.get();
    let sub = 0, farthest = 0, anyFar = false;
    rows.forEach((r) => {
      r.km = undefined; r.far = false;
      if (!r.ok) return;
      sub += r.qty * Number(r.l.finalPrice);
      if (pin && isFinite(r.l.lat2) && isFinite(r.l.lng2)) {
        r.km = S.distanceKm(pin.lat, pin.lng, r.l.lat2, r.l.lng2);
        farthest = Math.max(farthest, r.km);
        if (r.km > settings.delivery.maxKm) { r.far = true; anyFar = true; }
      }
    });
    let fee = null, state = "ok";
    if (!pin) state = "needpin";
    else if (anyFar) state = "far";
    else fee = S.deliveryFee(farthest, settings);
    return { sub, fee, farthest, state, pin };
  }

  function render() {
    const body = $("ct-body");
    body.textContent = "";
    rows.forEach((r) => {
      const tr = document.createElement("tr");
      const name = mk("td");
      if (!r.ok) {
        name.appendChild(mk("strong", "", r.l ? r.l.name : "An item"));
        name.appendChild(mk("div", "form-status error", "No longer available. Please remove it."));
      } else {
        const nm = mk("strong", "", r.l.name);
        nm.setAttribute("translate", "no");   // text typed by the provider stays as typed
        name.appendChild(nm);
        if (r.far) name.appendChild(mk("div", "form-status error", "More than " + settings.delivery.maxKm + " km away. Cannot be delivered to you."));
        else if (r.km !== undefined) name.appendChild(mk("div", "note", "About " + r.km.toFixed(1) + " km"));
      }
      tr.appendChild(name);
      tr.appendChild(mk("td", "", r.ok ? S.inr(r.l.finalPrice) : ""));
      const qtyTd = mk("td");
      if (r.ok) {
        const sel = mk("select");
        sel.setAttribute("aria-label", "Quantity for " + r.l.name);
        for (let i = 1; i <= settings.maxQty; i++) sel.appendChild(new Option(String(i), String(i)));
        sel.value = String(r.qty);
        sel.addEventListener("change", () => { r.qty = Number(sel.value); S.cart.set(r.id, r.qty, settings.maxQty); refresh(); });
        qtyTd.appendChild(sel);
      }
      tr.appendChild(qtyTd);
      tr.appendChild(mk("td", "", r.ok ? S.inr(r.qty * r.l.finalPrice) : ""));
      const rm = mk("td");
      const b = mk("button", "btn btn-small btn-ghost", "Remove");
      b.type = "button";
      b.addEventListener("click", () => {
        S.cart.remove(r.id);
        rows = rows.filter((x) => x.id !== r.id);
        refresh();
      });
      rm.appendChild(b);
      tr.appendChild(rm);
      body.appendChild(tr);
    });
    refresh(true);
  }

  function refresh(skipTable) {
    if (!rows.length) { $("ct-wrap").hidden = true; $("ct-empty").hidden = false; return; }
    const t = compute();
    if (!skipTable) render();   // re-draws rows with updated distances, then calls refresh(true)
    $("ct-sub").textContent = S.inr(t.sub);
    let feeText = "Set your location";
    if (t.state === "far") feeText = "Not deliverable";
    else if (t.state === "ok") feeText = t.fee === 0 ? "Free" : S.inr(t.fee);
    $("ct-fee").textContent = feeText;
    $("ct-total").textContent = S.inr(t.sub + (t.fee || 0));
    const d = settings.delivery;
    $("ct-fee-note").textContent =
      "Delivery is free up to " + d.freeKm + " km, " + S.inr(d.midFee) + " from " + d.freeKm + " to " + d.maxKm + " km, and not available beyond " + d.maxKm +
      " km. One charge applies to the whole order, based on the farthest pickup. Distances are estimates, and our team confirms the final charge.";
    const badge = document.getElementById("cart-link");
    if (badge) badge.textContent = "Cart (" + rows.length + ")";
  }

  // ---- Place the order ----
  // The server (a Firebase function) checks everything again and works out the exact prices and delivery charge.
  function showDone(code, total, method, paid) {
    $("ct-wrap").hidden = true;
    $("ct-done").hidden = false;
    $("ct-done-text").textContent = "Your order number is " + code + ". Total " + S.inr(total) + (paid ? ", paid online." : ", cash on delivery.") +
      " The provider will confirm the expected delivery date and time, which you can see under My orders.";
    $("ct-wa").href = "https://wa.me/" + C.whatsapp + "?text=" + encodeURIComponent("Hi Dwaarseva, I placed order " + code + " (" + S.inr(total) + ").");
    say(msg, "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const st = $("ct-status");
    const f = form.elements;
    const t = compute();
    const name = f.name.value.trim(), phone = f.phone.value.trim(), address = f.address.value.trim(), email = f.email.value.trim();
    if (!name || !/^[+\d][\d\s-]{6,}$/.test(phone) || !address) return say(st, "Please fill in your name, a valid phone number and your address.", "error");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return say(st, "That email address does not look right.", "error");
    if (hasLoc && (!f.city.value || !f.area.value)) return say(st, "Please choose your city and area.", "error");
    if (!t.pin) return say(st, "Please place the pin on the map for your exact delivery location.", "error");
    if (rows.some((r) => !r.ok)) return say(st, "Remove the unavailable items from your cart first.", "error");
    if (t.state === "far") return say(st, "Some items cannot be delivered to your location. Remove them to continue.", "error");
    if (t.fee === null) return say(st, "We cannot deliver this order to your location.", "error");
    if (!rows.length || rows.length > MAX_LINES) return say(st, "Your cart must have between 1 and " + MAX_LINES + " items.", "error");
    const method = onlineOk ? form.elements.method.value : "cod";

    const payload = {
      method,
      lines: rows.map((r) => ({ listingId: r.id, qty: r.qty })),
      customer: { name, phone, email, address, landmark: f.landmark.value.trim(), notes: f.notes.value.trim() },
      location: { lat: t.pin.lat, lng: t.pin.lng, address: t.pin.address || "", city: hasLoc ? f.city.value : "", area: hasLoc ? f.area.value : "" },
    };
    const btn = $("ct-place");
    btn.disabled = true;
    say(st, "Placing your order...");
    let res;
    try {
      res = await S.createOrder(payload);
    } catch (err) {
      say(st, (err && err.message) || ("Could not place the order. Please try again, or call " + (C.phone || "us") + "."), "error");
      btn.disabled = false;
      return;
    }
    try { localStorage.setItem("dwCust", JSON.stringify({ name, phone, email, address, landmark: payload.customer.landmark })); } catch (_) { /* ignore */ }
    const code = res.orderId.slice(0, 8).toUpperCase();

    if (res.method === "cod") {
      S.cart.clear();
      return showDone(code, res.total, "cod", false);
    }

    // Online: the order is held until the payment is confirmed.
    S.cart.clear();
    const exact = S.inr(res.total);
    say(st, "Your total is " + exact + (res.deliveryFee ? " (delivery " + S.inr(res.deliveryFee) + ")" : " (delivery free)") + ". Opening the payment window...", "");
    try {
      await S.payOnline(res, { name, email, contact: phone });
      showDone(code, res.total, "online", true);
    } catch (err) {
      btn.disabled = false;
      if (err && err.dismissed) {
        say(st, "Payment not completed. Your order " + code + " is held for " + res.expiresInMinutes + " minutes. You can pay from My orders.", "error");
      } else {
        say(st, ((err && err.message) || "The payment could not be confirmed") + ". If money was taken it will be matched to your order automatically. Check My orders.", "error");
      }
      const a = document.createElement("a");
      a.href = "orders.html";
      a.textContent = " Open My orders";
      st.appendChild(a);
    }
  });
  // ---- Start ----
  async function init() {
    if (!A.configured) return say(msg, "Ordering is not available right now.", "error");
    await A.ready;
    settings = await S.loadSettings();
    await window.dwLoc.load();
    await loadRows();
    say(msg, "");
    if (!rows.length) { $("ct-empty").hidden = false; return; }
    $("ct-wrap").hidden = false;

    // Prefill from the last order or the signed-in account.
    let last = {};
    try { last = JSON.parse(localStorage.getItem("dwCust") || "{}") || {}; } catch (_) { last = {}; }
    const f = form.elements;
    f.name.value = last.name || (A.user && !A.user.isAnonymous && A.user.displayName) || "";
    f.phone.value = last.phone || "";
    f.address.value = last.address || "";
    f.landmark.value = last.landmark || "";
    f.email.value = last.email || (A.user && !A.user.isAnonymous && A.user.email) || "";
    // "Pay online" is offered only when a Razorpay Key ID is set in config.js.
    onlineOk = !!C.razorpayKeyId;
    $("ct-pay-online-l").hidden = !onlineOk;
    if (!onlineOk) form.elements.method.value = "cod";

    hasLoc = window.dwLoc.hasAny();
    if (hasLoc) {
      $("ct-area").hidden = false;
      const binder = window.dwLoc.bind(f.city, f.area, { onChange(c, a) { window.dwLoc.save(c, a); } });
      const s = window.dwLoc.saved();
      if (s.city) binder.set(s.city, s.area);
    }
    const pin = S.pin.get();
    mapW = window.dwMap.widget($("ct-map"), {
      lat: pin && pin.lat, lng: pin && pin.lng, address: pin && pin.address,
      onChange(lat, lng, address) { S.pin.set(lat, lng, address); refresh(); },
    });
    render();
  }
  init();
})();

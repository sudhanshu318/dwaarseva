// Provider dashboard: listings (food, items, flats and land) and orders for the provider's own items.
// Providers never see customer details. Customers never see provider details.
window.dwListings = (function () {
  const A = window.dwAuth;
  const S = window.dwShop;
  const $ = (id) => document.getElementById(id);
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const safePhoto = (s) => (typeof s === "string" && /^data:image\/jpeg;base64,/.test(s) ? s : "");

  let profile = null;
  let settings = null;
  let editing = null;        // listing being edited, or null for a new one
  let photos = [];           // JPEG data URLs
  let mapW = null;
  let wired = false;

  function say(el, text, kind) {
    el.className = "form-status" + (kind ? " " + kind : "");
    el.textContent = text;
    el.hidden = !text;
  }

  // ---- Photos: shrink so five of them fit inside one record ----
  function toJpeg(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const scale = Math.min(1, 800 / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        for (const q of [0.72, 0.6, 0.5, 0.4]) {
          const d = c.toDataURL("image/jpeg", q);
          if (d.length < 150000) return resolve(d);
        }
        reject(new Error("That photo is too large. Please choose a smaller one."));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not read that image.")); };
      img.src = url;
    });
  }
  function renderPhotos() {
    const box = $("lf-photos");
    box.textContent = "";
    photos.forEach((src, i) => {
      const w = mk("div", "lf-photo");
      const im = mk("img");
      im.src = src; im.alt = "Photo " + (i + 1);
      const b = mk("button", "chip-x", "×");
      b.type = "button";
      b.setAttribute("aria-label", "Remove photo " + (i + 1));
      b.addEventListener("click", () => { photos.splice(i, 1); renderPhotos(); });
      w.append(im, b);
      box.appendChild(w);
    });
    $("lf-photo-count").textContent = photos.length + " of 5 photos (at least 2)";
  }

  // ---- Form ----
  const form = () => $("pv-lst-form");
  function typeOfForm() { return S.typeOf(form().elements.service.value); }
  function syncType() {
    const t = typeOfForm();
    form().querySelectorAll("[data-t]").forEach((el) => { el.hidden = !el.dataset.t.split(" ").includes(t); });
    $("lf-price-label").textContent = t === "property" && form().elements.mode.value === "rent" ? "Monthly rent you want (₹, whole rupees)" : "Your price (₹, whole rupees)";
    if (mapW) mapW.refresh();
  }

  async function openForm(l) {
    editing = l || null;
    const f = form().elements;
    f.service.textContent = "";
    S.itemServices().forEach((s) => f.service.appendChild(new Option(s.name, s.name)));
    f.area.textContent = "";
    (profile.areaKeys || []).forEach((k) => f.area.appendChild(new Option(k.split("|").reverse().join(", "), k)));
    let priv = {};
    if (l) { try { priv = await S.listingPrivate(l.id); } catch (_) { priv = {}; } }

    $("lf-title").textContent = l ? "Edit listing" : "Add a listing";
    f.service.disabled = !!l;
    f.service.value = l ? l.service : S.itemServices()[0].name;
    f.name.value = l ? l.name : "";
    f.description.value = l ? l.description || "" : "";
    f.price.value = priv.providerPrice || "";
    f.veg.value = l && l.type === "food" ? (l.veg ? "veg" : "nonveg") : "";
    f.portion.value = (l && l.portion) || "";
    f.condition.value = (l && l.condition) || "used";
    f.mode.value = (l && l.mode) || "sale";
    f.propertyType.value = (l && l.propertyType) || "flat";
    f.bedrooms.value = l && l.bedrooms !== undefined ? l.bedrooms : "";
    f.size.value = (l && l.size) || "";
    f.area.value = (l && l.areaKey) || (profile.areaKeys || [])[0] || "";
    f.address.value = priv.address || "";
    f.cancelHours.value = (l && l.cancelHours) || settings.defaultCancelHours;
    photos = l ? (l.photos || []).map(safePhoto).filter(Boolean) : [];
    renderPhotos();
    say($("lf-status"), "");
    form().hidden = false;
    syncType();
    mapW = window.dwMap.widget($("lf-map"), isFinite(priv.lat) && isFinite(priv.lng) ? { lat: priv.lat, lng: priv.lng, address: priv.address } : {});
    form().scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function closeForm() { form().hidden = true; editing = null; mapW = null; $("lf-map").textContent = ""; }

  async function submit(e) {
    e.preventDefault();
    const f = form().elements;
    const st = $("lf-status");
    const type = typeOfForm();
    const name = f.name.value.trim();
    const price = Math.round(Number(f.price.value));
    const pin = mapW && mapW.get();
    const hasAreas = (profile.areaKeys || []).length > 0;
    if (name.length < 2 || name.length > 80) return say(st, "Enter a name of 2 to 80 characters.", "error");
    if (f.description.value.length > 600) return say(st, "The description can have up to 600 characters.", "error");
    if (!(price >= 1 && price <= 10000000)) return say(st, "Enter your price as a whole number of rupees.", "error");
    if (photos.length < 2 || photos.length > 5) return say(st, "Add 2 to 5 photos.", "error");
    if (hasAreas && !f.area.value) return say(st, "Choose the area for this listing.", "error");
    if (type === "food" && !f.veg.value) return say(st, "Choose Veg or Non-veg.", "error");
    if (type !== "property" && !pin) return say(st, "Place the pickup pin on the map. It is private and used to work out delivery distance.", "error");
    const hours = Math.round(Number(f.cancelHours.value));
    if (type !== "property" && !(hours >= 1 && hours <= 168)) return say(st, "Cancellation time must be 1 to 168 hours.", "error");
    const bedrooms = f.bedrooms.value === "" ? 0 : Math.round(Number(f.bedrooms.value));
    if (type === "property" && !(bedrooms >= 0 && bedrooms <= 20)) return say(st, "Bedrooms must be 0 to 20.", "error");

    const areaKey = f.area.value || "";
    const pub = {
      type, service: f.service.value, name, description: f.description.value.trim(), photos,
      city: areaKey ? areaKey.split("|")[0] : "", area: areaKey ? areaKey.split("|")[1] : "", areaKey,
    };
    if (type !== "property") {
      pub.cancelHours = hours;
      pub.lat2 = S.round2(pin.lat); pub.lng2 = S.round2(pin.lng);   // about 1 km accuracy, safe to show
    }
    if (type === "food") { pub.veg = f.veg.value === "veg"; pub.portion = f.portion.value.trim().slice(0, 60); }
    if (type === "item") pub.condition = f.condition.value;
    if (type === "property") {
      pub.mode = f.mode.value; pub.propertyType = f.propertyType.value; pub.bedrooms = bedrooms; pub.size = f.size.value.trim().slice(0, 40);
    }
    const priv = { providerPrice: price, providerName: profile.name || "", address: f.address.value.trim().slice(0, 300) };
    if (pin) { priv.lat = pin.lat; priv.lng = pin.lng; }

    const btn = e.target.querySelector("button[type=submit]");
    btn.disabled = true;
    say(st, "Saving...");
    try {
      await S.saveListing(editing ? editing.id : null, pub, priv);
      closeForm();
      await loadListings();
      say($("pv-lst-status"), "Saved. A manager will review it before customers can see it.", "ok");
    } catch (_) {
      say(st, "Could not save. Check your connection and that your profile is saved, then try again.", "error");
    } finally { btn.disabled = false; }
  }

  // ---- Listing list ----
  async function loadListings() {
    const box = $("pv-lst-list");
    box.textContent = "";
    let list = [];
    try { list = await S.myListings(); } catch (_) { return say($("pv-lst-status"), "Could not load your listings.", "error"); }
    // Show only the provider's own price (private record) and the customer price once approved.
    for (const l of list) {
      let priv = {};
      try { priv = await S.listingPrivate(l.id); } catch (_) { priv = {}; }
      const c = mk("article", "lst-mini");
      const p = safePhoto((l.photos || [])[0]);
      if (p) { const im = mk("img"); im.src = p; im.alt = ""; im.width = 64; im.height = 64; c.appendChild(im); }
      const info = mk("div", "lst-mini-info");
      info.appendChild(mk("strong", "", l.name));
      info.appendChild(mk("div", "note", l.service + (l.area ? " · " + l.area + ", " + l.city : "")));
      const st = l.status === "approved" ? (l.providerOk ? "Approved" : "Approved, waiting for you to be verified and active")
        : l.status === "rejected" ? "Rejected" : "Waiting for approval";
      info.appendChild(mk("span", "pv-badge" + (l.status === "approved" && l.providerOk ? " ok" : ""), st));
      info.appendChild(mk("div", "note", "Your price: " + S.inr(priv.providerPrice) + (l.status === "approved" ? ". Customers see: " + S.inr(l.finalPrice) : "")));
      if (l.status === "rejected" && l.rejectReason) info.appendChild(mk("div", "form-status error", "Reason: " + l.rejectReason));
      if (l.status === "approved" && !l.available) info.appendChild(mk("div", "note", "Marked as sold or unavailable. Customers cannot see it."));
      c.appendChild(info);
      const act = mk("div", "lst-mini-act");
      if (l.status === "approved") {
        const t = mk("button", "btn btn-small btn-ghost", l.available ? "Mark sold / unavailable" : "Make available");
        t.type = "button";
        t.addEventListener("click", async () => { try { await S.setAvailable(l.id, !l.available); loadListings(); } catch (_) { say($("pv-lst-status"), "Could not change availability.", "error"); } });
        act.appendChild(t);
      }
      const ed = mk("button", "btn btn-small btn-ghost", "Edit");
      ed.type = "button";
      ed.addEventListener("click", () => openForm(l));
      const del = mk("button", "btn btn-small btn-ghost", "Delete");
      del.type = "button";
      del.addEventListener("click", async () => {
        if (!confirm("Delete " + l.name + "?")) return;
        try { await S.deleteListing(l.id); loadListings(); } catch (_) { say($("pv-lst-status"), "Could not delete the listing.", "error"); }
      });
      act.append(ed, del);
      c.appendChild(act);
      box.appendChild(c);
    }
    if (!list.length) box.appendChild(mk("p", "note", "You have no listings yet."));
  }

  // ---- Orders for my items ----
  const LABEL = { placed: "Placed", confirmed: "Confirmed", out_for_delivery: "Out for delivery", delivered: "Delivered", cancelled: "Cancelled" };
  async function loadOrders() {
    const box = $("pv-ord-list");
    box.textContent = "";
    let list = [];
    try { list = await S.myProviderOrders(); } catch (_) { return say($("pv-ord-status"), "Could not load orders.", "error"); }
    if (!list.length) { box.appendChild(mk("p", "note", "No orders yet.")); return; }
    list.forEach((o) => {
      const c = mk("article", "pv-card od-card");
      const head = mk("div", "od-head");
      head.appendChild(mk("h3", "", "Order " + String(o.orderId || "").slice(0, 8).toUpperCase()));
      head.appendChild(mk("span", "pv-badge" + (o.status === "delivered" ? " ok" : ""), LABEL[o.status] || o.status));
      c.appendChild(head);
      const ul = mk("ul", "od-lines");
      (o.lines || []).forEach((l) => ul.appendChild(mk("li", "", l.qty + " x " + l.name + (l.portion ? " (" + l.portion + ")" : ""))));
      c.appendChild(ul);
      if (o.status === "cancelled" || o.status === "delivered") { box.appendChild(c); return; }
      const f = mk("form", "pr-pay");
      const pk = mk("input"); pk.type = "datetime-local"; pk.value = o.pickupAt || ""; pk.setAttribute("aria-label", "Pickup time");
      const dl = mk("input"); dl.type = "datetime-local"; dl.value = o.deliveryAt || ""; dl.setAttribute("aria-label", "Expected delivery time");
      const lp = mk("label", "note", "Pickup time"); const ld = mk("label", "note", "Expected delivery");
      const b = mk("button", "btn btn-small", "Save times"); b.type = "submit";
      f.append(lp, pk, ld, dl, b);
      f.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        if (!pk.value || !dl.value) return say($("pv-ord-status"), "Set both the pickup time and the expected delivery time.", "error");
        if (dl.value < pk.value) return say($("pv-ord-status"), "Delivery cannot be before pickup.", "error");
        try { await S.setProviderTimes(o.id, pk.value, dl.value); say($("pv-ord-status"), "Times saved. The customer can see the expected delivery time.", "ok"); }
        catch (_) { say($("pv-ord-status"), "Could not save the times.", "error"); }
      });
      c.appendChild(f);
      box.appendChild(c);
    });
  }

  async function init(p) {
    profile = p;
    const sec = $("pv-listings-sec");
    if (!A.configured || !sec) return;
    settings = await S.loadSettings();
    $("pv-lst-note").textContent = p ? "" : "Save your profile first, then you can add listings.";
    $("pv-lst-new").disabled = !p;
    if (!wired) {
      wired = true;
      $("pv-lst-new").addEventListener("click", () => openForm(null));
      $("lf-close").addEventListener("click", closeForm);
      form().addEventListener("submit", submit);
      form().elements.service.addEventListener("change", syncType);
      form().elements.mode.addEventListener("change", syncType);
      $("lf-photo-input").addEventListener("change", async (e) => {
        const files = [...e.target.files];
        e.target.value = "";
        for (const file of files) {
          if (photos.length >= 5) { say($("lf-status"), "You can add up to 5 photos.", "error"); break; }
          if (!/^image\//.test(file.type)) { say($("lf-status"), "Only image files are allowed.", "error"); continue; }
          try { photos.push(await toJpeg(file)); say($("lf-status"), ""); }
          catch (err) { say($("lf-status"), err.message, "error"); }
        }
        renderPhotos();
      });
    }
    if (!p) return;
    // Keep each listing's "provider is verified and active" flag up to date, then show the lists.
    try { await S.syncProviderListings(A.user.uid); } catch (_) { /* best effort */ }
    loadListings();
    loadOrders();
  }

  return { init };
})();

// Browse approved listings: food, reused and home-made items (with delivery distance) and flats and land (enquiry).
(function () {
  const A = window.dwAuth;
  const S = window.dwShop;
  const $ = (id) => document.getElementById(id);
  const q = new URLSearchParams(location.search);
  const svc = S.services().find((s) => s.name === q.get("service") && s.kind === "item");
  const msg = $("it-msg");
  const grid = $("it-grid");
  let settings = null;
  let all = [];
  let mapW = null;
  let enquiring = null;

  function say(el, text, kind) {
    el.className = "form-status" + (kind ? " " + kind : "");
    el.textContent = text;
  }
  const safePhoto = (s) => (typeof s === "string" && /^data:image\/jpeg;base64,/.test(s) ? s : "");
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

  function updateCartLink() {
    const n = S.cart.count();
    let link = $("cart-link");
    if (!link) {
      link = document.createElement("a");
      link.id = "cart-link";
      link.href = "cart.html";
      $("menu").insertBefore(link, $("auth-link"));
    }
    link.textContent = n ? "Cart (" + n + ")" : "Cart";
  }

  // ---- Delivery location (food and items only) ----
  function renderLoc() {
    const pin = S.pin.get();
    $("it-loc-text").textContent = pin
      ? "Delivering to: " + (pin.address || "your pinned location") + "."
      : "Not set yet. Set it so we can show items that can be delivered to you (within " + settings.delivery.maxKm + " km).";
    $("it-loc-btn").textContent = pin ? "Change location" : "Set my location";
  }
  $("it-loc-btn").addEventListener("click", () => {
    const pin = S.pin.get();
    $("it-map").hidden = false;
    $("it-loc-actions").hidden = false;
    $("it-loc-btn").hidden = true;
    mapW = window.dwMap.widget($("it-map"), pin ? { lat: pin.lat, lng: pin.lng, address: pin.address } : {});
  });
  function closeLoc() {
    $("it-map").hidden = true;
    $("it-loc-actions").hidden = true;
    $("it-loc-btn").hidden = false;
    $("it-map").textContent = "";
    mapW = null;
  }
  $("it-loc-cancel").addEventListener("click", closeLoc);
  $("it-loc-save").addEventListener("click", () => {
    const p = mapW && mapW.get();
    if (!p) return say(msg, "Search your address or tap the map to place the pin first.", "error");
    S.pin.set(p.lat, p.lng, p.address);
    closeLoc();
    renderLoc();
    render();
  });

  // ---- Cards ----
  function gallery(photos, name) {
    const wrap = mk("div", "lst-photos");
    const list = (photos || []).map(safePhoto).filter(Boolean);
    const main = mk("img", "lst-main");
    main.alt = name;
    main.src = list[0] || "";
    wrap.appendChild(main);
    if (list.length > 1) {
      const row = mk("div", "lst-thumbs");
      list.forEach((src, i) => {
        const b = mk("button", "lst-thumb");
        b.type = "button";
        b.setAttribute("aria-label", "Show photo " + (i + 1));
        const t = mk("img");
        t.src = src; t.alt = "";
        b.appendChild(t);
        b.addEventListener("click", () => { main.src = src; });
        row.appendChild(b);
      });
      wrap.appendChild(row);
    }
    return wrap;
  }

  function badge(text, cls) { return mk("span", "lst-badge" + (cls ? " " + cls : ""), text); }

  function card(l) {
    const c = mk("article", "lst-card");
    c.appendChild(gallery(l.photos, l.name));
    const body = mk("div", "lst-body");
    const nm = mk("h3", "", l.name);
    nm.setAttribute("translate", "no");   // text typed by the provider stays as typed
    body.appendChild(nm);
    const tags = mk("div", "lst-tags");
    if (l.type === "food") {
      tags.appendChild(badge(l.veg ? "Veg" : "Non-veg", l.veg ? "veg" : "nonveg"));
      if (l.portion) tags.appendChild(badge(l.portion));
    } else if (l.type === "item") {
      tags.appendChild(badge(l.condition === "new" ? "New" : "Used"));
    } else {
      tags.appendChild(badge(l.mode === "rent" ? "For rent" : "For sale", "mode"));
      const kinds = { flat: "Flat", house: "House", land: "Land" };
      tags.appendChild(badge(kinds[l.propertyType] || "Property"));
      if (Number(l.bedrooms) > 0) tags.appendChild(badge(l.bedrooms + " BHK"));
      if (l.size) tags.appendChild(badge(l.size));
    }
    body.appendChild(tags);
    if (l.description) { const ds = mk("p", "lst-desc", l.description); ds.setAttribute("translate", "no"); body.appendChild(ds); }
    const where = [l.area, l.city].filter(Boolean).join(", ");
    if (l.type === "property" && where) body.appendChild(mk("p", "note", "Location: " + where));
    if (l.km !== undefined) body.appendChild(mk("p", "note", "About " + l.km.toFixed(1) + " km from you"));
    body.appendChild(mk("p", "lst-price", S.inr(l.finalPrice) + (l.type === "property" && l.mode === "rent" ? " per month" : "")));

    if (l.type === "property") {
      const b = mk("button", "btn btn-small", "Enquire");
      b.type = "button";
      b.addEventListener("click", () => openEnquiry(l));
      body.appendChild(b);
    } else {
      const row = mk("div", "lst-add");
      const sel = mk("select");
      sel.setAttribute("aria-label", "Quantity for " + l.name);
      for (let i = 1; i <= settings.maxQty; i++) sel.appendChild(new Option(String(i), String(i)));
      const b = mk("button", "btn btn-small", "Add to cart");
      b.type = "button";
      const note = mk("span", "note");
      b.addEventListener("click", () => {
        S.cart.add(l.id, Number(sel.value), settings.maxQty);
        updateCartLink();
        note.textContent = "Added. ";
        const a = mk("a", "", "View cart");
        a.href = "cart.html";
        note.appendChild(a);
      });
      row.append(sel, b, note);
      body.appendChild(row);
    }
    c.appendChild(body);
    return c;
  }

  function render() {
    grid.textContent = "";
    let list = all.slice();
    if (svc.itemType === "property") {
      const city = $("f-city").value, mode = $("f-mode").value, type = $("f-type").value;
      list = list.filter((l) => (!city || l.city === city) && (!mode || l.mode === mode) && (!type || l.propertyType === type));
      list.sort((a, b) => (b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : 0) - (a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : 0));
    } else {
      const pin = S.pin.get();
      if (!pin) { say(msg, "Set your delivery location above to see what can be delivered to you.", ""); return; }
      list = list.filter((l) => isFinite(l.lat2) && isFinite(l.lng2))
        .map((l) => ({ ...l, km: S.distanceKm(pin.lat, pin.lng, l.lat2, l.lng2) }))
        .filter((l) => l.km <= settings.delivery.maxKm)
        .sort((a, b) => a.km - b.km);
    }
    say(msg, list.length ? "" : (svc.itemType === "property" ? "No listings match yet. Check back soon." : "Nothing is available within " + settings.delivery.maxKm + " km of your location yet. Check back soon."), "");
    list.forEach((l) => grid.appendChild(card(l)));
  }

  async function loadListings() {
    say(msg, "Loading...");
    try { all = await S.browseListings(svc.name); }
    catch (_) { return say(msg, "Could not load listings right now. Please try again, or call " + (window.DWAARSEVA.phone || "us") + ".", "error"); }
    render();
  }

  // ---- Enquiry (flats and land) ----
  function openEnquiry(l) {
    enquiring = l;
    $("enq-h").textContent = "Enquire: " + l.name;
    say($("enq-status"), "");
    $("enq").hidden = false;
    $("enq").scrollIntoView({ behavior: "smooth", block: "start" });
    $("enq-name").focus();
  }
  $("enq-close").addEventListener("click", () => { $("enq").hidden = true; enquiring = null; });
  $("enq-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const name = f.name.value.trim(), phone = f.phone.value.trim();
    if (!enquiring || !name || !/^[+\d][\d\s-]{6,}$/.test(phone)) return say($("enq-status"), "Please enter your name and a valid phone number.", "error");
    const btn = e.target.querySelector("button[type=submit]");
    btn.disabled = true;
    say($("enq-status"), "Sending...");
    try {
      await S.addEnquiry({
        listingId: enquiring.id, listingName: enquiring.name, service: enquiring.service,
        name, phone, message: f.message.value.trim(),
        city: enquiring.city || "", area: enquiring.area || "", areaKey: enquiring.areaKey || "",
      });
      e.target.reset();
      say($("enq-status"), "Thanks! Our team will contact you soon.", "ok");
    } catch (_) {
      say($("enq-status"), "Could not send your enquiry. Please call " + (window.DWAARSEVA.phone || "us") + ".", "error");
    } finally { btn.disabled = false; }
  });

  // ---- Start ----
  async function init() {
    if (!svc) {
      say($("it-sub"), "Choose what you are looking for.");
      const box = $("it-pick");
      box.hidden = false;
      S.itemServices().forEach((s) => {
        const a = mk("a", "card card-link");
        a.href = "items.html?service=" + encodeURIComponent(s.name);
        a.append(mk("div", "icon", s.icon), mk("h3", "", s.name), mk("p", "", s.desc));
        box.appendChild(a);
      });
      return;
    }
    $("it-title").textContent = svc.name;
    $("it-sub").textContent = svc.desc;
    document.title = svc.name + " | Dwaarseva";
    if (!A.configured) return say(msg, "Listings are not available right now.", "error");
    await A.ready;
    settings = await S.loadSettings();
    if (svc.itemType === "property") {
      await window.dwLoc.load();
      const citySel = $("f-city");
      window.dwLoc.fill(citySel, window.dwLoc.cities(), "All cities");
      const saved = window.dwLoc.saved();
      if (saved.city) citySel.value = saved.city;
      $("it-filters").hidden = false;
      ["f-city", "f-mode", "f-type"].forEach((id) => $(id).addEventListener("change", render));
    } else {
      $("it-loc").hidden = false;
      renderLoc();
    }
    updateCartLink();
    await loadListings();
  }
  init();
})();

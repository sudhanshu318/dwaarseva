// Listings tab (approval) and Settings tab (master). Managers approve listings whose pickup area is in their scope.
(function () {
  const D = window.dwAdmin;
  if (!D) return;
  const A = D.A;
  const S = window.dwShop;
  const $ = D.$;
  const say = D.say;
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const safePhoto = (s) => (typeof s === "string" && /^data:image\/jpeg;base64,/.test(s) ? s : "");
  const STATUS = { pending: "Waiting for approval", approved: "Approved", rejected: "Rejected" };

  let rows = [];
  let loaded = false;
  let current = null;
  let settings = null;

  function matches(l) {
    const s = $("ls-status").value;
    if (s && l.status !== s) return false;
    const sv = $("ls-service").value;
    if (sv && l.service !== sv) return false;
    const q = $("ls-search").value.trim().toLowerCase();
    if (!q) return true;
    return [l.name, l.area, l.city, l.service].some((v) => String(v || "").toLowerCase().includes(q));
  }

  function render() {
    const body = $("ls-body");
    body.textContent = "";
    const shown = rows.filter(matches);
    shown.forEach((l) => {
      const tr = document.createElement("tr");
      const ph = mk("td");
      const p = safePhoto((l.photos || [])[0]);
      if (p) { const im = mk("img", "pv-thumb"); im.src = p; im.alt = ""; im.width = 44; im.height = 44; ph.appendChild(im); }
      tr.appendChild(ph);
      const nm = mk("td");
      nm.appendChild(mk("strong", "", l.name));
      if (!l.available) nm.appendChild(mk("div", "note", "Marked sold or unavailable"));
      tr.appendChild(nm);
      tr.appendChild(mk("td", "", l.service));
      tr.appendChild(mk("td", "", [l.area, l.city].filter(Boolean).join(", ")));
      tr.appendChild(mk("td", "", l.status === "approved" ? S.inr(l.finalPrice) : ""));
      const st = mk("td");
      st.appendChild(mk("span", "pv-badge" + (l.status === "approved" ? " ok" : ""), STATUS[l.status] || l.status));
      if (l.status === "approved" && !l.providerOk) st.appendChild(mk("div", "note", "Hidden: provider not verified and active"));
      tr.appendChild(st);
      const act = mk("td");
      const b = mk("button", "btn btn-small" + (l.status === "pending" ? "" : " btn-ghost"), l.status === "pending" ? "Review" : "Details");
      b.type = "button";
      b.addEventListener("click", () => openDetail(l));
      act.appendChild(b);
      tr.appendChild(act);
      body.appendChild(tr);
    });
    $("ls-count").textContent = shown.length + " of " + rows.length + " listings";
  }

  async function load() {
    say($("ls-msg"), "Loading listings...");
    try {
      settings = await S.loadSettings(true);
      rows = await S.staffListings();
      loaded = true;
      say($("ls-msg"), "");
      render();
    } catch (_) {
      say($("ls-msg"), "Could not load listings. Check that the Firestore rules from SETUP.md are published.", "error");
    }
  }

  async function openDetail(l) {
    current = l;
    say($("ls-d-status"), "");
    $("ls-d-title").textContent = l.name;
    const ph = $("ls-d-photos");
    ph.textContent = "";
    (l.photos || []).map(safePhoto).filter(Boolean).forEach((src) => {
      const w = mk("div", "lf-photo");
      const im = mk("img"); im.src = src; im.alt = "";
      w.appendChild(im);
      ph.appendChild(w);
    });
    let priv = {};
    try { priv = await S.listingPrivate(l.id); } catch (_) { priv = {}; }
    const dl = $("ls-d-list");
    dl.textContent = "";
    const rows2 = [
      ["Type", l.service], ["Description", l.description], ["Provider", priv.providerName],
      ["Area", [l.area, l.city].filter(Boolean).join(", ")],
      ["Pickup or property address", priv.address],
      ["Provider's price", priv.providerPrice ? S.inr(priv.providerPrice) : ""],
    ];
    if (l.type === "food") rows2.push(["Veg or non-veg", l.veg ? "Veg" : "Non-veg"], ["Portion", l.portion]);
    if (l.type === "item") rows2.push(["Condition", l.condition]);
    if (l.type === "property") rows2.push(["For", l.mode], ["Property type", l.propertyType], ["Bedrooms", l.bedrooms], ["Size", l.size]);
    if (l.type !== "property") rows2.push(["Customers can cancel up to", (l.cancelHours || settings.defaultCancelHours) + " hours after ordering"]);
    rows2.forEach(([k, v]) => {
      const dt = mk("dt", "", k);
      const dd = mk("dd", "", v === undefined || v === "" ? "-" : String(v));
      dl.append(dt, dd);
    });
    if (isFinite(priv.lat) && isFinite(priv.lng)) {
      const dt = mk("dt", "", "Pickup pin");
      const dd = mk("dd");
      const a = mk("a", "", "Open on OpenStreetMap");
      a.href = "https://www.openstreetmap.org/?mlat=" + priv.lat + "&mlon=" + priv.lng + "#map=17/" + priv.lat + "/" + priv.lng;
      a.target = "_blank"; a.rel = "noopener";
      dd.appendChild(a);
      dl.append(dt, dd);
    }
    const price = Number(priv.providerPrice);
    const calc = $("ls-d-calc");
    if (price > 0) {
      const f = S.finalPrice(price, l.type, settings);
      calc.textContent = "Customers will see " + S.inr(f) + " (provider's price plus " + settings.commission[l.type] + "%, rounded up). They are never shown the percentage.";
      current.calcPrice = f;
    } else { calc.textContent = "The provider's price could not be read, so this cannot be approved."; current.calcPrice = 0; }
    $("ls-approve").disabled = !(price > 0);
    $("ls-approve").textContent = l.status === "approved" ? "Approve again with current price" : "Approve";
    $("ls-detail").hidden = false;
    $("ls-detail").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  $("ls-approve").addEventListener("click", async () => {
    if (!current || !current.calcPrice) return;
    const st = $("ls-d-status");
    $("ls-approve").disabled = true;
    try {
      const ok = await S.providerOkFor(current.ownerUid);
      await S.approveListing(current.id, current.calcPrice, ok);
      Object.assign(current, { status: "approved", finalPrice: current.calcPrice, providerOk: ok, rejectReason: "" });
      say(st, ok ? "Approved. Customers can now see it." : "Approved. It stays hidden until the provider is verified and active.", "ok");
      render();
    } catch (_) {
      say(st, "Could not approve. You may not have permission for this provider, or the Firestore rules need publishing.", "error");
    } finally { $("ls-approve").disabled = false; }
  });
  $("ls-reject").addEventListener("click", async () => {
    if (!current) return;
    const reason = prompt("Reason for rejecting (the provider will see this):", "");
    if (reason === null) return;
    try {
      await S.rejectListing(current.id, reason);
      Object.assign(current, { status: "rejected", finalPrice: 0, rejectReason: reason });
      say($("ls-d-status"), "Rejected.", "ok");
      render();
    } catch (_) { say($("ls-d-status"), "Could not reject.", "error"); }
  });
  $("ls-d-close").addEventListener("click", () => { $("ls-detail").hidden = true; current = null; });
  $("ls-search").addEventListener("input", render);
  $("ls-service").addEventListener("change", render);
  $("ls-status").addEventListener("change", render);
  $("ls-refresh").addEventListener("click", load);

  // ---- Settings (master) ----
  async function loadSettingsForm() {
    const s = await S.loadSettings(true);
    const f = $("st-form").elements;
    f.food.value = s.commission.food; f.item.value = s.commission.item; f.property.value = s.commission.property;
    f.freeKm.value = s.delivery.freeKm; f.maxKm.value = s.delivery.maxKm; f.midFee.value = s.delivery.midFee;
    f.hours.value = s.defaultCancelHours;
  }
  $("st-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const n = (x) => Number(x.value);
    const whole = (x, lo, hi) => Number.isInteger(n(x)) && n(x) >= lo && n(x) <= hi;
    const out = $("st-msg");
    if (![f.food, f.item, f.property].every((x) => whole(x, 0, 100))) return say(out, "Service charges must be whole numbers from 0 to 100.", "error");
    if (!whole(f.freeKm, 0, 100) || !whole(f.maxKm, 1, 200) || n(f.freeKm) >= n(f.maxKm)) return say(out, "Free distance must be a whole number smaller than the maximum distance.", "error");
    if (!whole(f.midFee, 0, 10000)) return say(out, "Delivery charge must be a whole number of rupees.", "error");
    if (!whole(f.hours, 1, 168)) return say(out, "Cancellation time must be 1 to 168 hours.", "error");
    try {
      await S.saveSettings({
        commission: { food: n(f.food), item: n(f.item), property: n(f.property) },
        delivery: { freeKm: n(f.freeKm), maxKm: n(f.maxKm), midFee: n(f.midFee) },
        defaultCancelHours: n(f.hours),
      });
      await S.loadSettings(true);
      say(out, "Settings saved. They apply to new approvals and new orders.", "ok");
    } catch (_) { say(out, "Could not save. Only the master admin can change settings, and the Firestore rules must be published.", "error"); }
  });

  D.register("listings", () => { if (!loaded) load(); });
  D.register("settings", loadSettingsForm);
  D.onReady(() => { loaded = false; rows = []; $("ls-detail").hidden = true; });
})();

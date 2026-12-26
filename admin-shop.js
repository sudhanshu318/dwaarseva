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

  // ---- Invoice settings (master) ----
  const SELLER_DEFAULT = {
    name: "DWAARSEVA", gstin: "29BGOPM4805N1ZO", state: "Karnataka",
    address: "Desk No. RK 1920, Unit 101, 139/88, Oxford Towers, Hal Old Airport Rd, Kodihalli, Bangalore, Bengaluru Urban, Karnataka, 560008",
  };
  const txForm = $("tx-form");
  (window.dwStates || []).forEach((s) => txForm.elements.sstate.appendChild(new Option(s, s)));

  function taxReady(x) {
    if (!x || !x.seller || !x.seller.name || !x.seller.gstin || !x.seller.address || !x.seller.state) return false;
    return ["food", "item", "delivery"].every((k) => x[k] && x[k].rate !== "" && x[k].rate !== null && x[k].rate !== undefined && String(x[k].code || "").trim() !== "");
  }

  async function loadTaxForm() {
    let x = null;
    try { x = await S.loadTax(); } catch (_) { x = null; }
    const f = txForm.elements;
    const s = Object.assign({}, SELLER_DEFAULT, (x && x.seller) || {});
    f.sname.value = s.name; f.gstin.value = s.gstin; f.address.value = s.address; f.sstate.value = s.state;
    ["food", "item", "delivery"].forEach((k) => {
      f[k + "Rate"].value = x && x[k] && x[k].rate !== undefined ? x[k].rate : "";
      f[k + "Code"].value = x && x[k] && x[k].code ? x[k].code : "";
    });
    $("tx-state").textContent = taxReady(x)
      ? "Invoices are ON. They are created when an order is delivered."
      : "Invoices are OFF until you enter and save every rate and code below. Delivered orders wait, and you can issue them afterwards.";
    $("tx-state").className = "note";
  }

  txForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const out = $("tx-msg");
    const gstin = f.gstin.value.trim().toUpperCase();
    if (!f.sname.value.trim() || !f.address.value.trim() || !f.sstate.value) return say(out, "Fill in the seller name, address and state.", "error");
    if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) return say(out, "The GSTIN does not look right. It has 15 letters and digits.", "error");
    const tax = { seller: { name: f.sname.value.trim(), gstin, address: f.address.value.trim(), state: f.sstate.value } };
    for (const k of ["food", "item", "delivery"]) {
      const rate = f[k + "Rate"].value.trim(), code = f[k + "Code"].value.trim();
      if (rate === "" || !(Number(rate) >= 0 && Number(rate) <= 40)) return say(out, "Enter the GST rate (0 to 40) for " + k + ".", "error");
      if (!/^\d{4,8}$/.test(code)) return say(out, "Enter the HSN or SAC code for " + k + " (4 to 8 digits).", "error");
      tax[k] = { rate: Number(rate), code };
    }
    try {
      await S.saveTax(tax);
      say(out, "Saved. Invoices are on. Press Issue pending invoices for any delivered order that was waiting.", "ok");
      loadTaxForm();
    } catch (_) { say(out, "Could not save. Only the master admin can change this, and the Firestore rules must be published.", "error"); }
  });

  $("tx-issue").addEventListener("click", async () => {
    const out = $("tx-msg");
    say(out, "Issuing invoices...");
    try {
      const r = await window.dwLite.issuePending();
      if (A.log) A.log("invoice.issue", "Issued pending invoices: " + r.issued + " issued, " + r.stillOnHold + " still waiting", "");
      say(out, "Issued " + r.issued + " invoice" + (r.issued === 1 ? "" : "s") + ". " + r.stillOnHold + " still waiting (open the order to see why).", r.stillOnHold ? "" : "ok");
    } catch (err) { say(out, (err && err.message) || "Could not issue the invoices. Please try again.", "error"); }
  });

  // ---- Backup (master): download everything as one file ----
  $("bk-download").addEventListener("click", async () => {
    const out = $("bk-dl-msg");
    const btn = $("bk-download");
    btn.disabled = true;
    say(out, "Preparing the backup...");
    try {
      const r = await window.dwLite.backup((t) => say(out, t));
      const total = Object.values(r.counts).reduce((a, b) => a + b, 0);
      if (A.log) A.log("backup.download", "Backup downloaded (" + total + " records)", "");
      say(out, "Backup downloaded: " + total + " records." + (r.problems.length ? " Some parts could not be read: " + r.problems.join("; ") + "." : ""), r.problems.length ? "error" : "ok");
    } catch (err) { say(out, (err && err.message) || "The backup failed. Please try again.", "error"); }
    btn.disabled = false;
  });

  D.register("listings", () => { if (!loaded) load(); });
  D.register("settings", async () => { await loadSettingsForm(); await loadTaxForm(); });
  D.onReady(() => { loaded = false; rows = []; $("ls-detail").hidden = true; });
})();

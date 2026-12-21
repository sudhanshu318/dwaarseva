// Providers tab. Master sees all providers and their private details.
// Managers see providers who serve an area in their scope, and can verify them and mark them active.
// Managers never see PAN, Aadhaar, bank or UPI details, or payment records (enforced by Firestore rules).
(function () {
  const D = window.dwAdmin;
  if (!D) return;
  const A = D.A;
  const $ = D.$;
  const body = $("pr-body");
  const msg = $("pr-msg");
  let rows = [];
  let loaded = false;
  let current = null;

  const say = D.say;

  function matches(p) {
    const f = $("pr-filter").value;
    if (f === "available" && !(p.verified && p.active)) return false;
    if (f === "pending" && p.verified) return false;
    if (f === "inactive" && !(p.verified && !p.active)) return false;
    const s = $("pr-service").value;
    if (s && p.service !== s) return false;
    const q = $("pr-search").value.trim().toLowerCase();
    if (!q) return true;
    return [p.name, p.phone, p.email].some((v) => String(v || "").toLowerCase().includes(q));
  }

  function td(tr, child) {
    const c = document.createElement("td");
    if (child) c.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
    tr.appendChild(c);
    return c;
  }
  function check(label, checked) {
    const i = document.createElement("input");
    i.type = "checkbox";
    i.checked = !!checked;
    i.setAttribute("aria-label", label);
    return i;
  }
  function numInput(label, value, min, max, step) {
    const i = document.createElement("input");
    i.type = "number";
    i.min = min; i.max = max; i.step = step;
    i.value = value == null ? 0 : value;
    i.className = "num";
    i.setAttribute("aria-label", label);
    return i;
  }
  // "Bengaluru|Whitefield" -> "Whitefield, Bengaluru"
  const areaText = (p) => (p.areaKeys || []).map((k) => k.split("|").reverse().join(", ")).join("; ");

  function render() {
    body.textContent = "";
    const shown = rows.filter(matches);
    shown.forEach((p) => {
      const tr = document.createElement("tr");

      const photoCell = td(tr);
      if (p.photo && /^data:image\/jpeg;base64,/.test(p.photo)) {
        const img = document.createElement("img");
        img.src = p.photo; img.alt = ""; img.width = 44; img.height = 44; img.className = "pv-thumb";
        photoCell.appendChild(img);
      }

      const who = td(tr);
      const b = document.createElement("strong");
      b.textContent = p.name || "(no name)";
      who.appendChild(b);
      [p.phone, p.email].forEach((v) => { who.appendChild(document.createElement("br")); who.appendChild(document.createTextNode(v || "")); });

      td(tr, p.service || "");
      td(tr, areaText(p));

      const who2 = p.name || "";
      const ver = check("Verified: " + who2, p.verified);
      const aad = check("Aadhaar checked: " + who2, p.aadhaarVerified);
      const act = check("Active: " + who2, p.active);
      act.disabled = !ver.checked;
      ver.addEventListener("change", () => {
        act.disabled = !ver.checked;
        if (!ver.checked) act.checked = false; // an unverified provider cannot stay active
      });
      td(tr, ver);
      td(tr, aad);
      td(tr, act);

      const rating = numInput("Rating for " + who2, p.rating, 0, 5, 0.1);
      const count = numInput("Services done by " + who2, p.servicesCount, 0, 100000, 1);
      td(tr, rating);
      td(tr, count);

      const actions = td(tr);
      const save = document.createElement("button");
      save.type = "button"; save.className = "btn btn-small"; save.textContent = "Save";
      save.addEventListener("click", async () => {
        const r = Number(rating.value), c = Number(count.value);
        if (!(r >= 0 && r <= 5) || !Number.isInteger(c) || c < 0) return say(msg, "Rating must be 0 to 5 and services done a whole number.", "error");
        const fields = {
          verified: ver.checked, aadhaarVerified: aad.checked, active: ver.checked && act.checked,
          rating: Math.round(r * 10) / 10, servicesCount: c,
        };
        save.disabled = true;
        try {
          await A.staffUpdateProvider(p.id, fields);
          Object.assign(p, fields);
          // Customers only see listings from verified, active providers. Update this provider's listings.
          if (window.dwShop) window.dwShop.syncProviderListings(p.id).catch(() => {});
          say(msg, "Saved " + (p.name || "provider") + ".", "ok");
          render();
        } catch (_) {
          say(msg, "Could not save. Check your Firestore rules.", "error");
          save.disabled = false;
        }
      });
      const det = document.createElement("button");
      det.type = "button"; det.className = "btn btn-small btn-ghost"; det.textContent = "Details";
      det.addEventListener("click", () => openDetail(p));
      actions.append(save, document.createTextNode(" "), det);

      body.appendChild(tr);
    });
    $("pr-count").textContent = shown.length + " of " + rows.length + " providers";
  }

  async function load() {
    say(msg, "Loading providers...");
    try {
      rows = await A.listProviders();
      loaded = true;
      say(msg, "");
      render();
    } catch (_) {
      say(msg, "Could not load providers. Check that the Firestore rules from SETUP.md are published.", "error");
    }
  }

  // ---- Details, attachments and (master only) private details and payments ----
  async function openDetail(p) {
    current = p;
    $("pr-d-title").textContent = p.name || "Provider details";
    const dl = $("pr-d-list");
    dl.textContent = "";
    const pairs = [
      ["Phone", p.phone], ["Email", p.email], ["Service", p.service], ["Address", p.address],
      ["Areas served", areaText(p)], ["Details / pricing / quotation", p.details],
    ];
    if (D.isMaster()) {
      let priv = {};
      try { priv = await A.getProviderPrivate(p.id); } catch (_) { /* none saved */ }
      // Older profiles may still hold these in the main record.
      const pv = (k) => priv[k] !== undefined ? priv[k] : p[k];
      pairs.push(
        ["PAN", pv("pan")], ["Aadhaar (last 4)", pv("aadhaarLast4")],
        ["Account holder", pv("accountHolder")], ["Bank", pv("bankName")], ["Account number", pv("accountNumber")],
        ["IFSC", pv("ifsc")], ["UPI ID", pv("upi")]
      );
    }
    pairs.forEach(([k, v]) => {
      const dt = document.createElement("dt"); dt.textContent = k;
      const dd = document.createElement("dd"); dd.textContent = v ? v : "-";
      dl.append(dt, dd);
    });
    $("pr-detail").hidden = false;
    $("pr-detail").scrollIntoView({ behavior: "smooth", block: "start" });
    loadAttachments();
    if (D.isMaster()) loadPayments();
  }

  async function loadAttachments() {
    const ul = $("pr-att-list");
    ul.textContent = "";
    try {
      const items = await A.listAttachments(current.id);
      if (!items.length) { const li = document.createElement("li"); li.textContent = "None"; ul.appendChild(li); return; }
      window.dwAttach.render(ul, items);
    } catch (_) {
      const li = document.createElement("li");
      li.textContent = "Could not load attachments.";
      ul.appendChild(li);
    }
  }

  async function loadPayments() {
    const pb = $("pr-pay-body");
    pb.textContent = "";
    try {
      const list = await A.adminListPayments(current.id);
      list.forEach((x) => {
        const tr = document.createElement("tr");
        [x.date, x.time, x.service, "₹" + (Number(x.amount) || 0).toLocaleString("en-IN"), x.note].forEach((v) => td(tr, v || ""));
        pb.appendChild(tr);
      });
    } catch (_) {
      say($("pr-pay-status"), "Could not load payments.", "error");
    }
  }

  $("pr-pay-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!D.isMaster()) return;
    const f = e.target.elements;
    const amount = Number(f.amount.value);
    if (!current || !(amount > 0) || !f.date.value || !f.time.value || !f.service.value) {
      return say($("pr-pay-status"), "Enter amount, date, time and service type.", "error");
    }
    try {
      await A.adminAddPayment(current.id, {
        amount, date: f.date.value, time: f.time.value, service: f.service.value, note: f.note.value.trim(),
      });
      e.target.reset();
      say($("pr-pay-status"), "Payment added.", "ok");
      loadPayments();
    } catch (_) {
      say($("pr-pay-status"), "Could not add payment. Check your Firestore rules.", "error");
    }
  });

  $("pr-d-close").addEventListener("click", () => { $("pr-detail").hidden = true; current = null; });
  $("pr-search").addEventListener("input", render);
  $("pr-service").addEventListener("change", render);
  $("pr-filter").addEventListener("change", render);
  $("pr-refresh").addEventListener("click", load);

  D.register("providers", () => { if (!loaded) load(); });
  D.onReady(() => { loaded = false; rows = []; $("pr-detail").hidden = true; });
})();

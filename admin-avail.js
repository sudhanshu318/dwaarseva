// Availability tab: approve provider entries, add entries (for a provider or as a general pool), see bookings.
// Managers see and change only entries in their cities and areas (enforced by Firestore rules).
(function () {
  const D = window.dwAdmin;
  if (!D) return;
  const A = D.A;
  const S = window.dwShop;
  const AV = window.dwAvail;
  const $ = D.$;
  const say = D.say;
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const STATUS = { pending: "Waiting for approval", approved: "Approved", rejected: "Rejected" };
  const when = (iso) => { const d = new Date(iso); return iso && !isNaN(d) ? d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : ""; };

  let rows = [];
  let loaded = false;
  let names = {};            // provider uid -> name
  let providerRows = [];     // providers this person can see
  let current = null;
  let prepared = false;

  function matches(e) {
    if ($("am-status").value && e.status !== $("am-status").value) return false;
    if ($("am-service").value && e.service !== $("am-service").value) return false;
    const q = $("am-search").value.trim().toLowerCase();
    if (!q) return true;
    return [e.area, e.city, e.service, names[e.ownerUid]].some((v) => String(v || "").toLowerCase().includes(q));
  }

  function render() {
    const body = $("am-body");
    body.textContent = "";
    const shown = rows.filter(matches);
    shown.forEach((e) => {
      const tr = document.createElement("tr");
      tr.appendChild(mk("td", "", e.service));
      tr.appendChild(mk("td", "", AV.describe(e, S)));
      tr.appendChild(mk("td", "", [e.area, e.city].filter(Boolean).join(", ")));
      tr.appendChild(mk("td", "", e.ownerUid ? (names[e.ownerUid] || "A provider") : "General pool"));
      tr.appendChild(mk("td", "", e.remaining + " of " + e.total));
      const st = mk("td");
      st.appendChild(mk("span", "pv-badge" + (e.status === "approved" ? " ok" : ""), STATUS[e.status] || e.status));
      if (e.status === "approved" && !e.providerOk) st.appendChild(mk("div", "note", "Hidden: provider not verified and active"));
      tr.appendChild(st);
      const act = mk("td");
      if (e.status === "pending") {
        const a = mk("button", "btn btn-small", "Approve");
        a.type = "button";
        a.addEventListener("click", async () => {
          // A repeat of several days is approved in one go.
          const group = e.batchId ? rows.filter((x) => x.batchId === e.batchId && x.status === "pending") : [e];
          if (group.length > 1 && !confirm("This request covers " + group.length + " days. Approve all of them?")) return;
          a.disabled = true;
          try { await Promise.all(group.map((x) => S.approveAvailability(x))); say($("am-msg"), group.length > 1 ? "Approved " + group.length + " entries." : "Approved.", "ok"); load(); }
          catch (_) { say($("am-msg"), "Could not approve. You may not have permission for this entry.", "error"); a.disabled = false; }
        });
        const r = mk("button", "btn btn-small btn-ghost", "Reject");
        r.type = "button";
        r.addEventListener("click", async () => {
          const reason = prompt("Reason for rejecting (the provider will see this):", "");
          if (reason === null) return;
          const group = e.batchId ? rows.filter((x) => x.batchId === e.batchId && x.status === "pending") : [e];
          try { await Promise.all(group.map((x) => S.rejectAvailability(x.id, reason))); load(); } catch (_) { say($("am-msg"), "Could not reject.", "error"); }
        });
        act.append(a, document.createTextNode(" "), r, document.createTextNode(" "));
      }
      const d = mk("button", "btn btn-small btn-ghost", "Details");
      d.type = "button";
      d.addEventListener("click", () => openDetail(e));
      act.appendChild(d);
      if (e.remaining === e.total) {
        act.appendChild(document.createTextNode(" "));
        const x = mk("button", "btn btn-small btn-ghost", "Delete");
        x.type = "button";
        x.addEventListener("click", async () => {
          if (!confirm("Delete this entry?")) return;
          try { await S.deleteAvailability(e.id); load(); } catch (_) { say($("am-msg"), "Could not delete it.", "error"); }
        });
        act.appendChild(x);
      }
      tr.appendChild(act);
      body.appendChild(tr);
    });
    $("am-count").textContent = shown.length + " of " + rows.length + " entries";
  }

  async function load() {
    say($("am-msg"), "Loading availability...");
    try {
      rows = await S.staffAvailability();
      try {
        providerRows = await A.listProviders();
        names = {};
        providerRows.forEach((p) => { names[p.id] = p.name || p.email || "A provider"; });
      } catch (_) { providerRows = []; }
      loaded = true;
      say($("am-msg"), "");
      render();
    } catch (_) {
      say($("am-msg"), "Could not load availability. Check that the Firestore rules from SETUP.md are published.", "error");
    }
  }

  // ---- Details ----
  async function openDetail(e) {
    current = e;
    say($("am-d-status"), "");
    $("am-d-title").textContent = e.service;
    $("am-d-info").textContent = AV.describe(e, S) + ". " + [e.area, e.city].filter(Boolean).join(", ") + ".";
    $("am-a-total").value = e.total;
    $("am-a-left").value = e.remaining;
    const ul = $("am-d-seats");
    ul.textContent = "";
    try {
      const seats = await S.seatsFor(e.id);
      if (!seats.length) ul.appendChild(mk("li", "", "No bookings yet."));
      seats.forEach((s) => ul.appendChild(mk("li", "", s.qty + " booked. Status: " + s.status + ". " + (s.agreedAt ? "Agreed time: " + when(s.agreedAt) + "." : "Agreed time not set."))));
    } catch (_) { ul.appendChild(mk("li", "", "Could not load bookings.")); }
    $("am-detail").hidden = false;
    $("am-detail").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  $("am-adjust").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!current) return;
    const total = Math.round(Number($("am-a-total").value)), left = Math.round(Number($("am-a-left").value));
    const max = (window.DWAARSEVA.availability || {}).maxCount || 100;
    if (!(total >= 0 && total <= max) || !(left >= 0 && left <= total)) return say($("am-d-status"), "Left must be between 0 and the total, and the total at most " + max + ".", "error");
    try {
      await S.adjustAvailability(current.id, total, left);
      Object.assign(current, { total, remaining: left });
      say($("am-d-status"), "Counts changed.", "ok");
      render();
    } catch (_) { say($("am-d-status"), "Could not change the counts.", "error"); }
  });
  $("am-d-close").addEventListener("click", () => { $("am-detail").hidden = true; current = null; });

  // ---- Add availability ----
  async function areaOptions() {
    let locs = [];
    try { locs = await A.listLocations(); } catch (_) { locs = []; }
    const keys = [];
    const m = A.manager || {};
    locs.forEach((l) => {
      (l.areas || []).forEach((a) => {
        const k = l.city + "|" + a;
        if (A.role === "master" || (m.cities || []).includes(l.city) || (m.areaKeys || []).includes(k)) keys.push(k);
      });
    });
    return keys.sort();
  }
  async function openForm() {
    const form = $("am-form");
    if (!prepared) { prepared = true; AV.prepare(form); }
    const f = form.elements;
    f.area.textContent = "";
    (await areaOptions()).forEach((k) => f.area.appendChild(new Option(k.split("|").reverse().join(", "), k)));
    f.owner.textContent = "";
    f.owner.appendChild(new Option("General pool (no particular provider)", ""));
    providerRows.filter((p) => p.verified && p.active).forEach((p) => f.owner.appendChild(new Option(p.name || p.email || p.id, p.id)));
    say($("am-f-status"), "");
    form.hidden = false;
    AV.toggle(form);
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  $("am-new").addEventListener("click", openForm);
  $("am-f-close").addEventListener("click", () => { $("am-form").hidden = true; });
  $("am-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const st = $("am-f-status");
    const r = AV.collect(ev.target);
    if (r.error) return say(st, r.error, "error");
    const btn = ev.target.querySelector("button[type=submit]");
    btn.disabled = true;
    say(st, "Saving...");
    try {
      const n = await S.createAvailability({ ...r.body, ownerUid: ev.target.elements.owner.value }, r.days, true);
      $("am-form").hidden = true;
      say($("am-msg"), "Added " + n + (n === 1 ? " entry." : " entries.") + " They are live for customers.", "ok");
      load();
    } catch (_) { say(st, "Could not save. You may not have permission for that area, or the Firestore rules need publishing.", "error"); }
    finally { btn.disabled = false; }
  });

  $("am-search").addEventListener("input", render);
  $("am-service").addEventListener("change", render);
  $("am-status").addEventListener("change", render);
  $("am-refresh").addEventListener("click", load);

  D.register("availability", () => { if (!loaded) load(); });
  D.onReady(() => { loaded = false; rows = []; $("am-detail").hidden = true; $("am-form").hidden = true; });
})();

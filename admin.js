// Dashboard shell and Bookings tab. Used by the master admin and by managers.
// Managers only receive the bookings inside their city or area scope (enforced by Firestore rules).
(function () {
  const A = window.dwAuth;
  const C = window.DWAARSEVA || {};
  const $ = (id) => document.getElementById(id);
  const msg = $("ad-msg");
  const panel = $("ad-panel");
  const STATUSES = ["requested", "confirmed", "completed", "cancelled"];

  function say(el, text, kind) {
    el.className = "form-status" + (kind ? " " + kind : "");
    el.textContent = text;
    el.hidden = !text;
  }

  // ---- Tabs, shared with admin-providers.js and admin-master.js ----
  const tabs = {};
  ["bookings", "providers", "locations", "managers", "listings", "orders", "enquiries", "availability", "reports", "earnings", "activity", "settings"].forEach((name) => {
    tabs[name] = { btn: $("tab-" + name), sec: $("ad-" + name), onShow: null };
  });
  const readyCbs = [];
  let granted = false;
  window.dwAdmin = {
    A, say, $,
    isMaster: () => A.role === "master",
    register(name, onShow) { tabs[name].onShow = onShow; },
    onReady(cb) { readyCbs.push(cb); if (granted) cb(); },
    show: showTab,
  };

  function showTab(name) {
    Object.keys(tabs).forEach((n) => {
      const on = n === name;
      tabs[n].sec.hidden = !on;
      tabs[n].btn.classList.toggle("active", on);
      tabs[n].btn.setAttribute("aria-selected", String(on));
    });
    if (tabs[name].onShow) tabs[name].onShow();
  }
  Object.keys(tabs).forEach((n) => tabs[n].btn.addEventListener("click", () => showTab(n)));

  // ---- Bookings ----
  const body = $("ad-body");
  const count = $("ad-count");
  const search = $("ad-search");
  const fService = $("ad-service");
  const fStatus = $("ad-filter");
  const fMine = $("ad-mine");
  let rows = [];
  let editing = null;

  const me = () => String((A.user && A.user.email) || "").toLowerCase();
  const stamp = (t) => (t && t.toDate ? t.toDate().toLocaleString() : "");
  const agreedLabel = (iso) => { const d = new Date(iso); return iso && !isNaN(d) ? d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : ""; };
  const EXTRA = { vehicleType: "Vehicle", airport: "Airport", careType: "Care", shift: "Shift", drop: "Drop", passengers: "Passengers",
    patientName: "Patient", patientAge: "Age", care: "Care needed", days: "Days" };
  const extraLines = (b) => Object.keys(b.extra || {}).map((k) => (EXTRA[k] || k) + ": " + b.extra[k]);
  const where = (b) => (b.city ? (b.area ? b.area + ", " : "") + b.city : "");

  function cell(tr, lines) {
    const td = document.createElement("td");
    lines.forEach((l, i) => {
      if (i) td.appendChild(document.createElement("br"));
      td.appendChild(document.createTextNode(l == null ? "" : String(l)));
    });
    tr.appendChild(td);
    return td;
  }

  function matches(b) {
    if (fService.value && b.service !== fService.value) return false;
    if (fStatus.value && b.status !== fStatus.value) return false;
    if (fMine.value === "mine" && String(b.claimedBy || "").toLowerCase() !== me()) return false;
    if (fMine.value === "free" && b.claimedBy) return false;
    const q = search.value.trim().toLowerCase();
    if (!q) return true;
    return [b.name, b.phone, b.email, b.community, b.flat, b.service, b.city, b.area].some((v) => String(v || "").toLowerCase().includes(q));
  }

  function smallBtn(label, onClick, ghost) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn btn-small" + (ghost ? " btn-ghost" : "");
    b.textContent = label;
    b.addEventListener("click", onClick);
    return b;
  }

  async function change(b, fields, okText) {
    try {
      // Cancelling a booking made from availability also gives the count back.
      await window.dwShop.staffSetBooking(b, fields);
      Object.assign(b, fields);
      if (okText) say(msg, okText, "ok");
      render();
    } catch (_) {
      say(msg, "Could not save. You may not have permission for this booking, or someone else took it.", "error");
      load();
    }
  }

  function render() {
    body.textContent = "";
    const shown = rows.filter(matches);
    shown.forEach((b) => {
      const tr = document.createElement("tr");
      cell(tr, [stamp(b.createdAt), b.updatedAt ? "Edited " + stamp(b.updatedAt) : ""]);
      cell(tr, [b.name, b.email]);
      const phone = cell(tr, []);
      const a = document.createElement("a");
      a.textContent = b.phone || "";
      a.href = "tel:" + String(b.phone || "").replace(/[^\d+]/g, "");
      phone.appendChild(a);
      cell(tr, [b.service, b.plan]);
      cell(tr, [where(b) || "Not given"]);
      cell(tr, [b.date, b.slot, b.agreedAt ? "Agreed: " + agreedLabel(b.agreedAt) : ""]);
      cell(tr, [b.community, b.flat]);
      cell(tr, [b.counted ? "Quantity: " + b.qty : "", b.message, ...extraLines(b)]);
      cell(tr, [b.price === undefined || b.price === "" ? "" : "₹" + Number(b.price).toLocaleString("en-IN")]);
      cell(tr, [b.claimedByName || b.claimedBy || ""]);

      const sTd = document.createElement("td");
      const sel = document.createElement("select");
      sel.setAttribute("aria-label", "Status for " + (b.name || "booking"));
      STATUSES.forEach((s) => {
        const o = document.createElement("option");
        o.textContent = s;
        o.selected = s === b.status;
        sel.appendChild(o);
      });
      sel.addEventListener("change", async () => {
        sel.disabled = true;
        await change(b, { status: sel.value });
        sel.disabled = false;
      });
      sTd.appendChild(sel);
      tr.appendChild(sTd);

      const act = document.createElement("td");
      const mine = String(b.claimedBy || "").toLowerCase() === me();
      if (!b.claimedBy) act.appendChild(smallBtn("Take", async () => {
        try { await A.claimBooking(b.id); b.claimedBy = me(); b.claimedByName = A.user.displayName || A.user.email; render(); }
        catch (_) { say(msg, "Could not take this booking. Someone else may have taken it.", "error"); load(); }
      }));
      else if (mine || A.role === "master") act.appendChild(smallBtn("Release", () => change(b, { claimedBy: "", claimedByName: "" }), true));
      act.appendChild(document.createTextNode(" "));
      act.appendChild(smallBtn("Edit", () => openEdit(b), true));
      tr.appendChild(act);
      body.appendChild(tr);
    });
    count.textContent = shown.length + " of " + rows.length + " bookings";
  }

  // ---- Edit form ----
  const form = $("bk-form");
  function fillSelect(sel, values, current) {
    sel.textContent = "";
    const list = values.slice();
    if (current && !list.includes(current)) list.unshift(current);
    list.forEach((v) => sel.appendChild(new Option(v, v)));
    sel.value = current || list[0] || "";
  }
  function openEdit(b) {
    editing = b;
    const f = form.elements;
    $("bk-edit-title").textContent = "Edit booking: " + (b.name || "") + " (" + (b.service || "") + ")";
    f.date.value = b.date || "";
    fillSelect(f.slot, C.slots || [], b.slot);
    fillSelect(f.plan, C.plans || [], b.plan);
    f.price.value = b.price === undefined ? "" : b.price;
    f.agreedAt.value = b.agreedAt || "";
    ["name", "phone", "community", "flat", "message"].forEach((k) => { f[k].value = b[k] || ""; });
    say($("bk-status"), "");
    $("bk-edit").hidden = false;
    $("bk-edit").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  $("bk-close").addEventListener("click", () => { $("bk-edit").hidden = true; editing = null; });
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!editing) return;
    const f = form.elements;
    const price = f.price.value.trim();
    if (price !== "" && !(Number(price) >= 0)) return say($("bk-status"), "Price must be a number.", "error");
    if (!/^[+\d][\d\s-]{6,}$/.test(f.phone.value.trim())) return say($("bk-status"), "Enter a valid phone number.", "error");
    const fields = {
      date: f.date.value, slot: f.slot.value, plan: f.plan.value,
      price: price === "" ? "" : Number(price),
      name: f.name.value.trim(), phone: f.phone.value.trim(),
      community: f.community.value.trim(), flat: f.flat.value.trim(), message: f.message.value.trim(),
      agreedAt: f.agreedAt.value,
    };
    try {
      await window.dwShop.staffSetBooking(editing, fields);
      Object.assign(editing, fields);
      say($("bk-status"), "Saved.", "ok");
      render();
    } catch (_) {
      say($("bk-status"), "Could not save. Check that you are allowed to edit this booking.", "error");
    }
  });

  async function load() {
    say(msg, "Loading bookings...");
    try {
      rows = await A.listStaffBookings();
      say(msg, "");
      render();
      // Lite mode: availability bookings still "requested" after the time limit are cancelled here.
      if (window.dwLite) window.dwLite.autoCancel(rows).then((n) => { if (n) { render(); say(msg, n + " old request" + (n === 1 ? " was" : "s were") + " cancelled automatically and the count returned.", "ok"); } }).catch(() => {});
    } catch (_) {
      say(msg, "Could not load bookings. Check that the Firestore rules from SETUP.md are published.", "error");
    }
  }

  function csvCell(v) {
    let s = String(v == null ? "" : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // stop spreadsheet formula injection
    return '"' + s.replace(/"/g, '""') + '"';
  }
  $("ad-csv").addEventListener("click", () => {
    const head = ["Received", "Name", "Email", "Phone", "Service", "City", "Area", "Plan", "Start date", "Slot", "Community", "Flat", "Notes", "Price", "Taken by", "Status", "Quantity", "Agreed time"];
    const lines = [head.map(csvCell).join(",")];
    rows.filter(matches).forEach((b) =>
      lines.push([stamp(b.createdAt), b.name, b.email, b.phone, b.service, b.city, b.area, b.plan, b.date, b.slot, b.community, b.flat, b.message, b.price, b.claimedByName || b.claimedBy, b.status, b.counted ? b.qty : "", b.agreedAt || ""].map(csvCell).join(","))
    );
    const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "dwaarseva-bookings.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  [search].forEach((el) => el.addEventListener("input", render));
  [fService, fStatus, fMine].forEach((el) => el.addEventListener("change", render));
  $("ad-refresh").addEventListener("click", load);
  tabs.bookings.onShow = null;

  // ---- Access ----
  function scopeText(m) {
    const parts = [];
    (m.cities || []).forEach((c) => parts.push(c + " (all areas)"));
    (m.areaKeys || []).forEach((k) => parts.push(k.split("|")[1] + ", " + k.split("|")[0]));
    return parts.join("; ");
  }

  if (!A.configured) {
    say(msg, "Login is not switched on. Add Firebase keys in config.js.", "error");
    return;
  }
  A.onChange((user) => {
    panel.hidden = true;
    granted = false;
    $("ad-role").hidden = true;
    if (!user) {
      say(msg, "");
      msg.appendChild(document.createTextNode("Please "));
      const l = document.createElement("a");
      l.href = "login.html?next=admin.html";
      l.textContent = "log in";
      msg.appendChild(l);
      msg.appendChild(document.createTextNode(" with your admin or manager account."));
      msg.hidden = false;
      return;
    }
    if (!A.isStaff()) {
      say(msg, "This account (" + user.email + ") does not have admin or manager access. Managers must sign in with Google using the email the master admin added.", "error");
      return;
    }
    const master = A.role === "master";
    $("ad-title").textContent = master ? "Admin dashboard" : "Manager dashboard";
    document.querySelectorAll("[data-master]").forEach((el) => { el.hidden = !master; });
    const note = $("ad-role");
    note.textContent = master
      ? "Signed in as master admin. You can see and change everything."
      : "Signed in as manager. You can see and edit bookings and providers in: " + (scopeText(A.manager) || "no area assigned yet") + ".";
    note.hidden = false;
    panel.hidden = false;
    granted = true;
    say(msg, "");
    showTab("bookings");
    load();
    readyCbs.forEach((cb) => cb());
  });
})();

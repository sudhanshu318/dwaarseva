// Customers: see who is available (by service, city and date) and book. No prices are shown.
(function () {
  const A = window.dwAuth;
  const S = window.dwShop;
  const C = window.DWAARSEVA || {};
  const $ = (id) => document.getElementById(id);
  const q = new URLSearchParams(location.search);
  const svc = S.services().find((s) => s.name === q.get("service") && s.kind === "service");
  const msg = $("av-msg");
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const cutoff = (C.availability || {}).cutoffHours || 8;
  let entries = [];
  let selected = null;     // { entry, qty }

  function say(el, text, kind) {
    el.className = "form-status" + (kind ? " " + kind : "");
    el.textContent = text;
  }

  function badge(text, cls) { return mk("span", "lst-badge" + (cls ? " " + cls : ""), text); }

  function card(e) {
    const c = mk("article", "av-card");
    const when = mk("div", "av-when");
    when.appendChild(mk("strong", "", S.dateLabel(e.date)));
    when.appendChild(mk("span", "", S.time12(e.startTime) + " to " + S.time12(e.endTime)));
    c.appendChild(when);
    c.appendChild(mk("div", "av-where", [e.area, e.city].filter(Boolean).join(", ")));
    const tags = mk("div", "lst-tags");
    tags.appendChild(badge(e.remaining + (e.remaining === 1 ? " available" : " available"), "veg"));
    if (e.vehicleType) tags.appendChild(badge(e.vehicleType + (e.seats ? ", " + e.seats + " seats" : "")));
    if (e.airport) tags.appendChild(badge(e.airport));
    if (e.careType) tags.appendChild(badge(e.careType));
    if (e.shift) tags.appendChild(badge(e.shift + " shift"));
    c.appendChild(tags);

    const act = mk("div", "lst-add");
    if (S.beforeCutoff(e.startAt)) {
      const sel = mk("select");
      sel.setAttribute("aria-label", "Quantity");
      const most = Math.min(e.remaining, 100);
      for (let i = 1; i <= most; i++) sel.appendChild(new Option(String(i), String(i)));
      const b = mk("button", "btn btn-small", "Book now");
      b.type = "button";
      b.addEventListener("click", () => openBook(e, Number(sel.value)));
      act.append(sel, b);
    } else {
      act.appendChild(mk("span", "note", "Booking closed: it starts in less than " + cutoff + " hours."));
    }
    c.appendChild(act);
    return c;
  }

  function render() {
    const list = $("av-list");
    list.textContent = "";
    const date = $("av-date").value;
    const saved = window.dwLoc.saved();
    let rows = entries.filter((e) => !date || e.date === date);
    // The customer's own area first, then by time.
    rows.sort((a, b) => {
      const ma = saved.area && a.areaKey === window.dwLoc.areaKey(saved.city, saved.area) ? 0 : 1;
      const mb = saved.area && b.areaKey === window.dwLoc.areaKey(saved.city, saved.area) ? 0 : 1;
      return ma - mb || a.startAt.toMillis() - b.startAt.toMillis();
    });
    say(msg, rows.length ? "" : "Nobody is listed for this yet. Send a request and our team will arrange it.", "");
    rows.forEach((e) => list.appendChild(card(e)));
  }

  async function load() {
    say(msg, "Loading...");
    try { entries = await S.browseAvailability(svc.name, $("av-city").value); }
    catch (_) { return say(msg, "Could not load availability right now. Please try again, or call " + (C.phone || "us") + ".", "error"); }
    render();
  }

  // ---- Booking form ----
  function openBook(entry, qty) {
    selected = { entry, qty };
    const t = svc.availType || "";
    const cab = t === "cab" || t === "airport";
    $("av-book-h").textContent = "Book " + qty + " x " + entry.service;
    $("av-book-sum").textContent = S.dateLabel(entry.date) + ", " + S.time12(entry.startTime) + " to " + S.time12(entry.endTime) +
      ", " + [entry.area, entry.city].filter(Boolean).join(", ") +
      ". Our team will agree the exact time with you.";
    $("av-community-label").textContent = cab ? "Pickup address" : "Apartment or community";
    $("av-flat-label").textContent = cab ? "Pickup landmark or flat number" : "Block and flat number";
    document.querySelectorAll("#av-form [data-av]").forEach((el) => { el.hidden = !el.dataset.av.split(" ").includes(t); });
    say($("av-status"), "");
    $("av-plan-note").hidden = !(svc.plans && svc.plans.length);
    $("av-book").hidden = false;
    $("av-book").scrollIntoView({ behavior: "smooth", block: "start" });
    $("av-name").focus();
  }
  $("av-cancel").addEventListener("click", () => { $("av-book").hidden = true; selected = null; });

  $("av-form").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!selected) return;
    const st = $("av-status");
    const f = ev.target.elements;
    const name = f.name.value.trim(), phone = f.phone.value.trim();
    const community = f.community.value.trim(), flat = f.flat.value.trim();
    if (!name || !/^[+\d][\d\s-]{6,}$/.test(phone) || !community || !flat) return say(st, "Please fill in your name, a valid phone number and your address.", "error");
    const contactEmail = f.contactEmail.value.trim().toLowerCase();
    if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) return say(st, "That email address does not look right.", "error");
    const t = svc.availType || "";
    const extra = {};
    const put = (k, v) => { v = String(v || "").trim(); if (v) extra[k] = v.slice(0, 200); };
    const e = selected.entry;
    if (e.vehicleType) put("vehicleType", e.vehicleType + (e.seats ? ", " + e.seats + " seats" : ""));
    if (e.airport) put("airport", e.airport);
    if (e.careType) put("careType", e.careType);
    if (e.shift) put("shift", e.shift);
    if (t === "cab" || t === "airport") { put("drop", f.drop.value); put("passengers", f.passengers.value); }
    if (t === "nursing") { put("patientName", f.patientName.value); put("patientAge", f.patientAge.value); put("care", f.care.value); put("days", f.days.value); }
    const booking = {
      service: e.service, plan: (svc.plans && svc.plans[0]) || "One-time", date: e.date, slot: S.time12(e.startTime) + " to " + S.time12(e.endTime),
      name, phone, community, flat, message: f.message.value.trim(), contactEmail,
      city: e.city || "", area: e.area || "", areaKey: e.areaKey || "", extra,
    };
    const btn = $("av-submit");
    btn.disabled = true;
    say(st, "Booking...");
    try {
      await S.bookAvailability(e, selected.qty, booking);
      try { localStorage.setItem("dwCust", JSON.stringify({ name, phone, email: contactEmail, address: community, landmark: flat })); } catch (_) { /* ignore */ }
      const text = "Hi Dwaarseva, I booked " + selected.qty + " x " + e.service + " for " + S.dateLabel(e.date) + ", " + booking.slot + ".";
      st.className = "form-status ok";
      st.textContent = "Booked. Our team will call you to confirm the time and the price. ";
      const a = mk("a", "", "Message us on WhatsApp");
      a.href = "https://wa.me/" + C.whatsapp + "?text=" + encodeURIComponent(text);
      a.target = "_blank"; a.rel = "noopener";
      st.appendChild(a);
      selected = null;
      load();
    } catch (err) {
      const m = err && err.message;
      say(st, m === "not-enough" ? "Sorry, someone else just booked and fewer are left. Please choose a smaller number." :
        m === "closed" || m === "gone" ? "Sorry, booking for this is closed." :
        "Could not book. Please try again, or call " + (C.phone || "us") + ".", "error");
      load();
    } finally { btn.disabled = false; }
  });

  // ---- Start ----
  async function init() {
    if (!svc) {
      $("av-sub").textContent = "Choose what you need.";
      const box = $("av-pick");
      box.hidden = false;
      S.services().filter((s) => s.kind === "service").forEach((s) => {
        const a = mk("a", "card card-link");
        a.href = "availability.html?service=" + encodeURIComponent(s.name);
        a.append(mk("div", "icon", s.icon), mk("h3", "", s.name), mk("p", "", s.desc));
        box.appendChild(a);
      });
      return;
    }
    $("av-title").textContent = svc.name + ": who is available";
    $("av-sub").textContent = svc.desc + " Pick a date and time that suits you. Our team confirms the price with you.";
    document.title = svc.name + " availability | Dwaarseva";
    $("av-request").href = "booking.html?service=" + encodeURIComponent(svc.name);
    $("av-filters").hidden = false;
    if (!A.configured) return say(msg, "Availability is not available right now.", "error");
    await A.ready;
    await window.dwLoc.load();
    window.dwLoc.fill($("av-city"), window.dwLoc.cities(), "All cities");
    const saved = window.dwLoc.saved();
    if (saved.city) $("av-city").value = saved.city;
    const today = new Date();
    today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
    $("av-date").min = today.toISOString().slice(0, 10);
    $("av-city").addEventListener("change", load);
    $("av-date").addEventListener("change", render);
    $("av-refresh").addEventListener("click", load);

    let last = {};
    try { last = JSON.parse(localStorage.getItem("dwCust") || "{}") || {}; } catch (_) { last = {}; }
    const f = $("av-form").elements;
    f.name.value = last.name || (A.user && !A.user.isAnonymous && A.user.displayName) || "";
    f.phone.value = last.phone || "";
    f.community.value = last.address || "";
    f.flat.value = last.landmark || "";
    f.contactEmail.value = last.email || "";
    await load();
  }
  init();
})();

// Master admin only: Locations tab (cities and areas) and Managers tab.
(function () {
  const D = window.dwAdmin;
  if (!D) return;
  const A = D.A;
  const $ = D.$;
  const say = D.say;

  let locations = [];

  const bad = (s) => !s || s.length > 60 || /[|\/]/.test(s);

  async function loadLocations() {
    try { locations = await A.listLocations(); }
    catch (_) { say($("lc-msg"), "Could not load locations.", "error"); locations = []; }
  }

  // ================= Locations =================
  function renderLocations() {
    const box = $("lc-list");
    box.textContent = "";
    if (!locations.length) {
      const p = document.createElement("p");
      p.className = "note";
      p.textContent = "No cities yet. Add your first city above.";
      box.appendChild(p);
      return;
    }
    locations.forEach((loc) => {
      const card = document.createElement("section");
      card.className = "pv-card";
      const h = document.createElement("h3");
      h.textContent = loc.city;
      card.appendChild(h);

      // The state is needed for the GST on invoices (CGST and SGST inside Karnataka, IGST elsewhere).
      const sw = document.createElement("div");
      sw.className = "pr-pay";
      const sl = document.createElement("label");
      sl.textContent = "State";
      const ss = document.createElement("select");
      ss.setAttribute("aria-label", "State of " + loc.city);
      ss.appendChild(new Option("Select state", ""));
      (window.dwStates || []).forEach((s) => ss.appendChild(new Option(s, s)));
      ss.value = loc.state || "";
      const sb = document.createElement("button");
      sb.type = "button"; sb.className = "btn btn-small btn-ghost"; sb.textContent = "Save state";
      sb.addEventListener("click", async () => {
        if (!ss.value) return say($("lc-msg"), "Choose a state.", "error");
        try { await A.saveLocation(loc.city, loc.areas || [], ss.value); await refreshLocations(); say($("lc-msg"), "Saved the state for " + loc.city + ". Press Issue pending invoices in Settings if any invoice was waiting.", "ok"); }
        catch (_) { say($("lc-msg"), "Could not save the state.", "error"); }
      });
      sw.append(sl, ss, sb);
      if (!loc.state) sw.appendChild(Object.assign(document.createElement("span"), { className: "form-status error", textContent: "State missing: invoices for this city will wait." }));
      card.appendChild(sw);

      const chips = document.createElement("ul");
      chips.className = "chips";
      (loc.areas || []).slice().sort((a, b) => a.localeCompare(b)).forEach((area) => {
        const li = document.createElement("li");
        li.appendChild(document.createTextNode(area + " "));
        const x = document.createElement("button");
        x.type = "button";
        x.className = "chip-x";
        x.textContent = "×";
        x.setAttribute("aria-label", "Remove area " + area + " from " + loc.city);
        x.addEventListener("click", async () => {
          if (!confirm("Remove " + area + " from " + loc.city + "? Existing bookings keep their area.")) return;
          try {
            await A.saveLocation(loc.city, loc.areas.filter((a) => a !== area), loc.state);
            await refreshLocations();
          } catch (_) { say($("lc-msg"), "Could not remove the area.", "error"); }
        });
        li.appendChild(x);
        chips.appendChild(li);
      });
      card.appendChild(chips);

      const f = document.createElement("form");
      f.className = "pr-pay";
      const inp = document.createElement("input");
      inp.type = "text"; inp.maxLength = 60; inp.placeholder = "New area in " + loc.city;
      inp.setAttribute("aria-label", "New area in " + loc.city);
      const add = document.createElement("button");
      add.type = "submit"; add.className = "btn btn-small"; add.textContent = "Add area";
      const del = document.createElement("button");
      del.type = "button"; del.className = "btn btn-small btn-ghost"; del.textContent = "Delete city";
      f.append(inp, add, del);
      f.addEventListener("submit", async (e) => {
        e.preventDefault();
        const area = inp.value.trim();
        if (bad(area)) return say($("lc-msg"), "Area name must be 1 to 60 characters and cannot contain | or /.", "error");
        if ((loc.areas || []).some((a) => a.toLowerCase() === area.toLowerCase())) return say($("lc-msg"), "That area already exists.", "error");
        try {
          await A.saveLocation(loc.city, [...(loc.areas || []), area], loc.state);
          await refreshLocations();
          say($("lc-msg"), "Added " + area + " to " + loc.city + ".", "ok");
        } catch (_) { say($("lc-msg"), "Could not add the area. Check your Firestore rules.", "error"); }
      });
      del.addEventListener("click", async () => {
        if (!confirm("Delete the city " + loc.city + " and all its areas? Existing bookings keep their location.")) return;
        try { await A.deleteLocation(loc.id); await refreshLocations(); }
        catch (_) { say($("lc-msg"), "Could not delete the city.", "error"); }
      });
      card.appendChild(f);
      box.appendChild(card);
    });
  }

  async function refreshLocations() {
    await loadLocations();
    renderLocations();
    renderScope([], []);
  }

  (window.dwStates || []).forEach((s) => $("lc-form").elements.state.appendChild(new Option(s, s)));
  $("lc-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const city = e.target.elements.city.value.trim();
    const state = e.target.elements.state.value;
    if (!state) return say($("lc-msg"), "Choose the state of the city. It is needed for the GST on invoices.", "error");
    if (bad(city)) return say($("lc-msg"), "City name must be 1 to 60 characters and cannot contain | or /.", "error");
    if (locations.some((l) => l.city.toLowerCase() === city.toLowerCase())) return say($("lc-msg"), "That city already exists.", "error");
    try {
      await A.saveLocation(city, [], state);
      e.target.reset();
      await refreshLocations();
      say($("lc-msg"), "Added " + city + ". Now add its areas.", "ok");
    } catch (_) { say($("lc-msg"), "Could not add the city. Check that the Firestore rules from SETUP.md are published.", "error"); }
  });

  // ================= Managers =================
  let managers = [];
  let editingEmail = "";

  function renderScope(citiesSel, areaSel) {
    const box = $("mg-scope");
    box.textContent = "";
    if (!locations.length) {
      const p = document.createElement("p");
      p.className = "note";
      p.textContent = "Add cities and areas in the Locations tab first.";
      box.appendChild(p);
      return;
    }
    locations.forEach((loc) => {
      const g = document.createElement("div");
      g.className = "area-group";
      const whole = document.createElement("label");
      whole.className = "check";
      const wc = document.createElement("input");
      wc.type = "checkbox"; wc.dataset.kind = "city"; wc.value = loc.city; wc.checked = citiesSel.includes(loc.city);
      const st = document.createElement("strong");
      st.textContent = " All of " + loc.city;
      whole.append(wc, st);
      g.appendChild(whole);
      (loc.areas || []).slice().sort((a, b) => a.localeCompare(b)).forEach((area) => {
        const key = loc.city + "|" + area;
        const l = document.createElement("label");
        l.className = "check sub";
        const c = document.createElement("input");
        c.type = "checkbox"; c.dataset.kind = "area"; c.value = key; c.checked = areaSel.includes(key);
        l.append(c, document.createTextNode(" " + area));
        g.appendChild(l);
      });
      box.appendChild(g);
    });
  }

  const scopeText = (m) => [
    ...(m.cities || []).map((c) => c + " (all areas)"),
    ...(m.areaKeys || []).map((k) => k.split("|").reverse().join(", ")),
  ].join("; ");

  async function loadManagers() {
    try { managers = await A.listManagers(); }
    catch (_) { say($("mg-msg"), "Could not load managers. Check that the Firestore rules from SETUP.md are published.", "error"); managers = []; }
    const body = $("mg-body");
    body.textContent = "";
    managers.forEach((m) => {
      const tr = document.createElement("tr");
      [m.email, m.name || "", scopeText(m) || "Nothing assigned"].forEach((v) => {
        const td = document.createElement("td");
        td.textContent = v;
        tr.appendChild(td);
      });
      const act = document.createElement("td");
      const ed = document.createElement("button");
      ed.type = "button"; ed.className = "btn btn-small btn-ghost"; ed.textContent = "Edit";
      ed.addEventListener("click", () => {
        editingEmail = m.email;
        const f = $("mg-form").elements;
        f.email.value = m.email; f.email.readOnly = true; f.name.value = m.name || "";
        renderScope(m.cities || [], m.areaKeys || []);
        $("mg-title").textContent = "Edit manager: " + m.email;
        $("mg-form").scrollIntoView({ behavior: "smooth", block: "start" });
      });
      const rm = document.createElement("button");
      rm.type = "button"; rm.className = "btn btn-small btn-ghost"; rm.textContent = "Remove";
      rm.addEventListener("click", async () => {
        if (!confirm("Remove manager " + m.email + "? They lose access immediately.")) return;
        try { await A.deleteManager(m.email); say($("mg-msg"), "Removed " + m.email + ".", "ok"); loadManagers(); }
        catch (_) { say($("mg-msg"), "Could not remove the manager.", "error"); }
      });
      act.append(ed, document.createTextNode(" "), rm);
      tr.appendChild(act);
      body.appendChild(tr);
    });
  }

  function clearManagerForm() {
    editingEmail = "";
    $("mg-form").reset();
    $("mg-form").elements.email.readOnly = false;
    $("mg-title").textContent = "Add a manager";
    renderScope([], []);
  }
  $("mg-clear").addEventListener("click", () => { clearManagerForm(); say($("mg-msg"), ""); });

  $("mg-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target.elements;
    const email = f.email.value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return say($("mg-msg"), "Enter a valid email address.", "error");
    const cities = [...$("mg-scope").querySelectorAll('input[data-kind="city"]:checked')].map((c) => c.value);
    // Areas inside a city that is already fully assigned are redundant.
    const areaKeys = [...$("mg-scope").querySelectorAll('input[data-kind="area"]:checked')].map((c) => c.value)
      .filter((k) => !cities.includes(k.split("|")[0]));
    if (!cities.length && !areaKeys.length) return say($("mg-msg"), "Tick at least one city or area for this manager.", "error");
    if (A.isAdmin({ email, emailVerified: true })) return say($("mg-msg"), "That email is already a master admin. Master admins can already do everything.", "error");
    try {
      await A.saveManager({ email, name: f.name.value.trim(), cities, areaKeys });
      say($("mg-msg"), "Saved manager " + email + ". They must sign in with Google using this email.", "ok");
      clearManagerForm();
      loadManagers();
    } catch (_) { say($("mg-msg"), "Could not save. Check that the Firestore rules from SETUP.md are published.", "error"); }
  });

  D.register("locations", async () => { await loadLocations(); renderLocations(); });
  D.register("managers", async () => { await loadLocations(); clearManagerForm(); loadManagers(); });
})();

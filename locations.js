// City and area helper shared by the home page, booking form and provider dashboard.
// The master admin maintains the list in admin.html (Locations tab).
window.dwLoc = (function () {
  const A = window.dwAuth;
  const KEY = "dwLoc";
  let list = [];
  let ready = null;

  function load() {
    if (!ready) {
      ready = (A && typeof A.listLocations === "function" ? A.listLocations() : Promise.resolve([]))
        .then((l) => { list = Array.isArray(l) ? l : []; return list; })
        .catch(() => { list = []; return list; });
    }
    return ready;
  }

  const cities = () => list.map((l) => l.city);
  const areasOf = (city) => ((list.find((l) => l.city === city) || {}).areas || []).slice().sort((a, b) => a.localeCompare(b));
  const areaKey = (city, area) => city + "|" + area;
  const hasAny = () => list.length > 0;

  function saved() {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) || "{}");
      return v && cities().includes(v.city) ? v : {};
    } catch (_) { return {}; }
  }
  function save(city, area) {
    try { localStorage.setItem(KEY, JSON.stringify({ city: city || "", area: area || "" })); } catch (_) { /* private mode */ }
  }

  function fill(sel, values, placeholder) {
    const keep = sel.value;
    sel.textContent = "";
    sel.appendChild(new Option(placeholder, ""));
    values.forEach((v) => sel.appendChild(new Option(v, v)));
    if (values.includes(keep)) sel.value = keep;
  }

  // Wires a city select and an area select together. Returns helpers to read or set the value.
  function bind(citySel, areaSel, opts) {
    opts = opts || {};
    fill(citySel, cities(), "Select city");
    fill(areaSel, [], "Select area");
    areaSel.disabled = true;
    function onCity() {
      fill(areaSel, areasOf(citySel.value), "Select area");
      areaSel.disabled = !citySel.value;
      if (opts.onChange) opts.onChange(citySel.value, areaSel.value);
    }
    citySel.addEventListener("change", () => { onCity(); });
    areaSel.addEventListener("change", () => { if (opts.onChange) opts.onChange(citySel.value, areaSel.value); });
    return {
      set(city, area) {
        if (cities().includes(city)) { citySel.value = city; onCity(); if (areasOf(city).includes(area)) areaSel.value = area; }
        if (opts.onChange) opts.onChange(citySel.value, areaSel.value);
      },
    };
  }

  return { load, cities, areasOf, areaKey, hasAny, saved, save, fill, bind };
})();

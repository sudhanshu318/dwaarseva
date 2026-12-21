// Free map picker: Leaflet (hosted in /vendor/leaflet) + OpenStreetMap tiles and address search.
// No account, key or card needed. OpenStreetMap asks for light use, so searches only run on a button press.
window.dwMap = (function () {
  let loading = null;

  function load() {
    if (window.L) return Promise.resolve();
    if (loading) return loading;
    loading = new Promise((resolve, reject) => {
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = "vendor/leaflet/leaflet.css";
      document.head.appendChild(css);
      const s = document.createElement("script");
      s.src = "vendor/leaflet/leaflet.js";
      s.onload = () => { window.L.Icon.Default.imagePath = "vendor/leaflet/images/"; resolve(); };
      s.onerror = () => { loading = null; reject(new Error("The map could not load.")); };
      document.head.appendChild(s);
    });
    return loading;
  }

  async function search(q) {
    const url = "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=in&q=" + encodeURIComponent(q);
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error("Search failed");
    return (await res.json()).map((r) => ({ lat: Number(r.lat), lng: Number(r.lon), name: r.display_name }));
  }

  function locate() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject(new Error("Your browser cannot share your location."));
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
        () => reject(new Error("Could not get your location. Allow location access, or search for your address.")),
        { enableHighAccuracy: true, timeout: 15000 }
      );
    });
  }

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    return e;
  }

  // Builds a search box, "use my location" button and a map with a draggable pin inside `root`.
  // opts: { lat, lng, address, onChange(lat, lng, address) }. Returns { get(), set(lat, lng, address) }.
  function widget(root, opts) {
    opts = opts || {};
    root.textContent = "";
    root.classList.add("map-widget");
    const tools = el("div", "map-tools");
    const input = el("input");
    input.type = "search";
    input.placeholder = "Search your address, area or landmark";
    input.setAttribute("aria-label", "Search address");
    const go = el("button", "btn btn-small", "Search");
    go.type = "button";
    const here = el("button", "btn btn-small btn-ghost", "Use my location");
    here.type = "button";
    tools.append(input, go, here);
    const results = el("ul", "map-results");
    results.hidden = true;
    const box = el("div", "map-box");
    const note = el("p", "note", "Tap the map or drag the pin to mark the exact spot.");
    const status = el("p", "form-status");
    status.setAttribute("role", "status");
    root.append(tools, results, box, note, status);

    const state = { lat: opts.lat, lng: opts.lng, address: opts.address || "" };
    let map = null, marker = null;
    const ready = load().then(() => {
      const L = window.L;
      const has = isFinite(state.lat) && isFinite(state.lng);
      map = L.map(box).setView(has ? [state.lat, state.lng] : [20.5937, 78.9629], has ? 16 : 5);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      map.on("click", (e) => place(e.latlng.lat, e.latlng.lng, true));
      if (has) place(state.lat, state.lng, false);
    }).catch((err) => { status.className = "form-status error"; status.textContent = err.message; });

    function place(lat, lng, fire, zoom) {
      state.lat = lat; state.lng = lng;
      const L = window.L;
      if (!marker) {
        marker = L.marker([lat, lng], { draggable: true }).addTo(map);
        marker.on("dragend", () => { const p = marker.getLatLng(); place(p.lat, p.lng, true); });
      } else marker.setLatLng([lat, lng]);
      if (zoom) map.setView([lat, lng], zoom);
      if (fire && opts.onChange) opts.onChange(lat, lng, state.address);
    }

    function say(text, kind) { status.className = "form-status" + (kind ? " " + kind : ""); status.textContent = text; }

    go.addEventListener("click", async () => {
      const q = input.value.trim();
      if (q.length < 3) return say("Type at least 3 letters to search.", "error");
      say("Searching...");
      results.textContent = "";
      try {
        const list = await search(q);
        say(list.length ? "Choose a result, then adjust the pin if needed." : "Nothing found. Try a nearby landmark, or tap the map.", list.length ? "" : "error");
        results.hidden = !list.length;
        list.forEach((r) => {
          const li = el("li");
          const b = el("button", "map-result", r.name);
          b.type = "button";
          b.addEventListener("click", async () => {
            await ready;
            state.address = r.name;
            place(r.lat, r.lng, true, 16);
            results.hidden = true;
            say("");
          });
          li.appendChild(b);
          results.appendChild(li);
        });
      } catch (_) { say("Address search is not available right now. Tap the map to place the pin.", "error"); }
    });
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); go.click(); } });

    here.addEventListener("click", async () => {
      say("Finding you...");
      try {
        const p = await locate();
        await ready;
        place(p.lat, p.lng, true, 17);
        say("Pin placed at your current location. Drag it if it is slightly off.", "ok");
      } catch (err) { say(err.message, "error"); }
    });

    return {
      get: () => (isFinite(state.lat) && isFinite(state.lng) ? { lat: state.lat, lng: state.lng, address: state.address } : null),
      set: async (lat, lng, address) => { await ready; if (address !== undefined) state.address = address; place(lat, lng, false, 16); },
      setAddress: (a) => { state.address = a; },
      refresh: async () => { await ready; if (map) map.invalidateSize(); },
    };
  }

  return { load, search, locate, widget };
})();

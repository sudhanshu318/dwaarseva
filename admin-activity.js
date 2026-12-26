// Activity tab (master only): who changed what, and when. Entries are written by the admin pages and kept for 12 months.
(function () {
  const D = window.dwAdmin;
  if (!D) return;
  const A = D.A;
  const $ = D.$;
  const say = D.say;
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const IST = 19800000;
  const LIMIT = 1000;
  let rows = [];

  const ymdToMs = (day, endOfDay) => Date.parse(day + (endOfDay ? "T23:59:59.999" : "T00:00:00.000") + "+05:30");
  const stamp = (t) => (t && t.toDate ? t.toDate().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "medium" }) : "");

  const LABELS = {
    booking: "Bookings", provider: "Providers", listing: "Listings", order: "Orders", enquiry: "Enquiries", availability: "Availability",
    location: "Locations", manager: "Managers", settings: "Settings", invoice: "Invoices",
  };

  function matches(r) {
    if ($("ac-who").value && r.by !== $("ac-who").value) return false;
    if ($("ac-type").value && String(r.action || "").split(".")[0] !== $("ac-type").value) return false;
    const q = $("ac-search").value.trim().toLowerCase();
    if (!q) return true;
    return [r.summary, r.by, r.action, r.target].some((v) => String(v || "").toLowerCase().includes(q));
  }

  function render() {
    const body = $("ac-body");
    body.textContent = "";
    const shown = rows.filter(matches);
    shown.forEach((r) => {
      const tr = document.createElement("tr");
      tr.appendChild(mk("td", "", stamp(r.at)));
      tr.appendChild(mk("td", "", r.by + (r.role === "manager" ? " (manager)" : " (master)")));
      tr.appendChild(mk("td", "", r.action));
      tr.appendChild(mk("td", "", r.summary));
      body.appendChild(tr);
    });
    $("ac-count").textContent = shown.length + " of " + rows.length + " entries" + (rows.length >= LIMIT ? " (the newest " + LIMIT + ", narrow the dates to see older ones)" : "");
  }

  async function load() {
    const from = $("ac-from").value, to = $("ac-to").value;
    if (!from || !to || from > to) return say($("ac-msg"), "Choose a From date that is not after the To date.", "error");
    say($("ac-msg"), "Loading...");
    try {
      rows = await A.listActivity(ymdToMs(from, false), ymdToMs(to, true), LIMIT);
      // Fill the "who" list from what was found.
      const who = $("ac-who"), keep = who.value;
      who.textContent = "";
      who.appendChild(new Option("Everyone", ""));
      [...new Set(rows.map((r) => r.by))].sort().forEach((e) => who.appendChild(new Option(e, e)));
      who.value = [...who.options].some((o) => o.value === keep) ? keep : "";
      say($("ac-msg"), rows.length ? "" : "Nothing recorded in this date range.", "");
      render();
      // Records older than 12 months are deleted here (no automatic clean-up on the free plan).
      if (window.dwLite) window.dwLite.purgeActivity().catch(() => {});
    } catch (_) {
      say($("ac-msg"), "Could not load the activity log. Check that the Firestore rules from SETUP.md are published.", "error");
    }
  }

  function csvCell(v) {
    let s = String(v == null ? "" : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  $("ac-csv").addEventListener("click", () => {
    const lines = [["When", "Who", "Role", "Action", "Details", "Record"].map(csvCell).join(",")];
    rows.filter(matches).forEach((r) => lines.push([stamp(r.at), r.by, r.role, r.action, r.summary, r.target].map(csvCell).join(",")));
    const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "dwaarseva-activity.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  const tp = $("ac-type");
  tp.appendChild(new Option("All kinds of change", ""));
  Object.keys(LABELS).forEach((k) => tp.appendChild(new Option(LABELS[k], k)));
  $("ac-go").addEventListener("click", load);
  $("ac-search").addEventListener("input", render);
  $("ac-who").addEventListener("change", render);
  $("ac-type").addEventListener("change", render);

  D.register("activity", () => { if (!rows.length) load(); });
  D.onReady(() => {
    rows = [];
    const today = new Date(Date.now() + IST).toISOString().slice(0, 10);
    const week = new Date(Date.now() + IST - 6 * 86400000).toISOString().slice(0, 10);
    $("ac-from").value = week;
    $("ac-to").value = today;
  });
})();

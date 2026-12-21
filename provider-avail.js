// Provider dashboard: availability entries. Providers see counts and agreed times, never customer details.
window.dwProviderAvail = (function () {
  const A = window.dwAuth;
  const S = window.dwShop;
  const AV = window.dwAvail;
  const $ = (id) => document.getElementById(id);
  const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const STATUS = { pending: "Waiting for approval", approved: "Approved", rejected: "Rejected" };
  let profile = null;
  let wired = false;

  function say(el, text, kind) {
    el.className = "form-status" + (kind ? " " + kind : "");
    el.textContent = text;
    el.hidden = !text;
  }
  const when = (iso) => { const d = new Date(iso); return iso && !isNaN(d) ? d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }) : ""; };

  async function showSeats(e, box) {
    box.textContent = "Loading...";
    try {
      const seats = (await S.seatsFor(e.id)).filter((s) => s.status !== "cancelled");
      box.textContent = "";
      if (!seats.length) { box.textContent = "No bookings yet."; return; }
      seats.forEach((s) => {
        box.appendChild(mk("div", "note", s.qty + " booked. " + (s.agreedAt ? "Agreed time: " + when(s.agreedAt) + "." : "The manager will agree the time with you.") + " Status: " + s.status + "."));
      });
    } catch (_) { box.textContent = "Could not load bookings."; }
  }

  async function load() {
    const box = $("pv-av-list");
    box.textContent = "";
    let list = [];
    try { list = await S.myAvailability(); } catch (_) { return say($("pv-av-status"), "Could not load your availability.", "error"); }
    if (!list.length) { box.appendChild(mk("p", "note", "You have no availability entries yet.")); return; }
    list.forEach((e) => {
      const c = mk("article", "lst-mini");
      const info = mk("div", "lst-mini-info");
      info.appendChild(mk("strong", "", e.service));
      info.appendChild(mk("div", "note", AV.describe(e, S)));
      info.appendChild(mk("div", "note", [e.area, e.city].filter(Boolean).join(", ") + ". " + e.remaining + " of " + e.total + " still free."));
      info.appendChild(mk("span", "pv-badge" + (e.status === "approved" && e.providerOk ? " ok" : ""),
        e.status === "approved" && !e.providerOk ? "Approved, hidden until you are verified and active" : (STATUS[e.status] || e.status)));
      if (e.status === "rejected" && e.rejectReason) info.appendChild(mk("div", "form-status error", "Reason: " + e.rejectReason));
      const seatsBox = mk("div", "av-seats");
      info.appendChild(seatsBox);
      c.appendChild(info);
      const act = mk("div", "lst-mini-act");
      if (e.status === "approved") {
        const b = mk("button", "btn btn-small btn-ghost", "Bookings");
        b.type = "button";
        b.addEventListener("click", () => showSeats(e, seatsBox));
        act.appendChild(b);
      }
      if (e.remaining === e.total) {
        const d = mk("button", "btn btn-small btn-ghost", "Delete");
        d.type = "button";
        d.addEventListener("click", async () => {
          if (!confirm("Delete this entry?")) return;
          try { await S.deleteAvailability(e.id); load(); } catch (_) { say($("pv-av-status"), "Could not delete it.", "error"); }
        });
        act.appendChild(d);
      } else act.appendChild(mk("span", "note", "Has bookings. Ask a manager to change it."));
      c.appendChild(act);
      box.appendChild(c);
    });
  }

  function openForm() {
    const f = $("pv-av-form").elements;
    f.area.textContent = "";
    (profile.areaKeys || []).forEach((k) => f.area.appendChild(new Option(k.split("|").reverse().join(", "), k)));
    say($("pv-av-form-status"), "");
    $("pv-av-form").hidden = false;
    AV.toggle($("pv-av-form"));
    $("pv-av-form").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function init(p) {
    profile = p;
    if (!A.configured || !$("pv-avail-sec")) return;
    $("pv-av-note").textContent = p ? "" : "Save your profile first, then you can add availability.";
    $("pv-av-new").disabled = !p;
    if (!wired) {
      wired = true;
      AV.prepare($("pv-av-form"));
      $("pv-av-new").addEventListener("click", openForm);
      $("pv-av-close").addEventListener("click", () => { $("pv-av-form").hidden = true; });
      $("pv-av-form").addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const st = $("pv-av-form-status");
        const r = AV.collect(ev.target);
        if (r.error) return say(st, r.error, "error");
        const btn = ev.target.querySelector("button[type=submit]");
        btn.disabled = true;
        say(st, "Saving...");
        try {
          const n = await S.createAvailability(r.body, r.days, false);
          $("pv-av-form").hidden = true;
          say($("pv-av-status"), "Saved " + n + (n === 1 ? " entry" : " entries") + ". A manager will approve " + (n === 1 ? "it" : "them") + " before customers can see " + (n === 1 ? "it." : "them."), "ok");
          load();
        } catch (_) { say(st, "Could not save. Check that your profile is saved and try again.", "error"); }
        finally { btn.disabled = false; }
      });
    }
    if (p) load();
  }

  return { init };
})();

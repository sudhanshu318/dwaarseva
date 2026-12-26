// Quick-request form on the home page (year and menu are handled in common.js).
const FORMSPREE_URL = "https://formspree.io/f/xdegagbk";
const form = document.getElementById("booking-form");
const status = document.getElementById("form-status");

// Cook and Maid are booked monthly only (the "plans" list in config.js). Other services offer every plan.
(function () {
  if (!form) return;
  const planSel = form.elements.plan, svcSel = form.elements.service, note = document.getElementById("plan-note");
  if (!planSel || !svcSel) return;
  const ALL = [...planSel.options].map((o) => ({ text: o.text, value: o.value }));
  function apply() {
    const s = (window.dwServices || []).find((x) => x.name === svcSel.value);
    const list = s && s.plans ? ALL.filter((p) => s.plans.includes(p.value)) : ALL;
    const keep = planSel.value;
    planSel.textContent = "";
    list.forEach((p) => planSel.appendChild(new Option(p.text, p.value)));
    planSel.value = list.some((p) => p.value === keep) ? keep : list[0].value;
    if (note) note.hidden = list.length === ALL.length;
  }
  svcSel.addEventListener("change", apply);
})();

if (form) form.addEventListener("submit", (e) => {
  e.preventDefault();
  let valid = true;
  form.querySelectorAll("[required]").forEach((field) => {
    const ok = field.value.trim() !== "";
    field.setAttribute("aria-invalid", String(!ok));
    if (!ok) valid = false;
  });

  const phone = form.elements.phone;
  if (phone.value.trim() && !/^[+\d][\d\s-]{6,}$/.test(phone.value.trim())) {
    phone.setAttribute("aria-invalid", "true");
    valid = false;
  }

  if (!valid) {
    status.className = "form-status error";
    status.textContent = "Please fill in the highlighted fields with valid details.";
    return;
  }

  // Send the request by email through Formspree (works on static hosting).
  const f = form.elements;
  const lines = [
    "New service request (Dwaarseva website)",
    "Name: " + f.name.value.trim(),
    "Phone: " + f.phone.value.trim(),
    "Community: " + f.community.value.trim(),
    "Service: " + f.service.value,
    "Plan: " + f.plan.value,
  ];
  if (f.message.value.trim()) lines.push("Notes: " + f.message.value.trim());
  const waUrl = "https://wa.me/919148702403?text=" + encodeURIComponent(lines.join("\n"));

  const submitBtn = form.querySelector("button[type=submit]");
  submitBtn.disabled = true;
  status.className = "form-status";
  status.textContent = "Sending...";

  fetch(FORMSPREE_URL, {
    method: "POST",
    headers: { Accept: "application/json" },
    body: new FormData(form),
  })
    .then((res) => {
      if (!res.ok) throw new Error("Request failed");
      status.className = "form-status ok";
      status.textContent = "Thanks! We have received your request and will be in touch soon. ";
      const link = document.createElement("a");
      link.href = waUrl;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = "Chat with us on WhatsApp";
      status.appendChild(link);
      form.reset();
    })
    .catch(() => {
      status.className = "form-status error";
      status.textContent =
        "Could not send your request. Please call +91 91487 02403 or email dwaarseva@gmail.com.";
    })
    .finally(() => {
      submitBtn.disabled = false;
    });
});

// Location bar: remember the visitor's city and area for the booking form.
(function () {
  const bar = document.getElementById("loc-bar");
  if (!bar || !window.dwLoc) return;
  window.dwLoc.load().then(() => {
    if (!window.dwLoc.hasAny()) return;
    bar.hidden = false;
    const citySel = document.getElementById("loc-city");
    const areaSel = document.getElementById("loc-area");
    const cityField = document.querySelector("[data-loc-city]");
    const areaField = document.querySelector("[data-loc-area]");
    const binder = window.dwLoc.bind(citySel, areaSel, {
      onChange(city, area) {
        window.dwLoc.save(city, area);
        if (cityField) cityField.value = city || "";
        if (areaField) areaField.value = area || "";
      },
    });
    const s = window.dwLoc.saved();
    if (s.city) binder.set(s.city, s.area);
  });
})();

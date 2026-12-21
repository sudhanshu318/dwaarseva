// Shared by the provider dashboard and the admin Availability tab: the "add availability" form.
window.dwAvail = (function () {
  const C = window.DWAARSEVA || {};
  const cfg = () => C.availability || {};
  const services = () => (C.services || []).filter((s) => s.kind === "service");
  const typeOf = (name) => ((C.services || []).find((s) => s.name === name) || {}).availType || "";

  function fillSelect(sel, values, placeholder) {
    if (!sel) return;
    sel.textContent = "";
    if (placeholder) sel.appendChild(new Option(placeholder, ""));
    values.forEach((v) => sel.appendChild(new Option(v, v)));
  }

  // Fills the service, vehicle, care and shift lists and sets the date minimum.
  function prepare(form) {
    const f = form.elements;
    fillSelect(f.service, services().map((s) => s.name), "Select a service");
    fillSelect(f.vehicleType, cfg().vehicleTypes || [], "Select");
    fillSelect(f.careType, cfg().careTypes || [], "Select");
    fillSelect(f.shift, cfg().shifts || [], "Select");
    const t = new Date();
    t.setMinutes(t.getMinutes() - t.getTimezoneOffset());
    f.date.min = t.toISOString().slice(0, 10);
    f.total.max = cfg().maxCount || 100;
    f.days.max = cfg().maxRepeatDays || 30;
    toggle(form);
    f.service.addEventListener("change", () => toggle(form));
  }

  // Shows only the extra fields that belong to the chosen service.
  function toggle(form) {
    const t = typeOf(form.elements.service.value);
    form.querySelectorAll("[data-av]").forEach((el) => { el.hidden = !el.dataset.av.split(" ").includes(t); });
  }

  // Reads and checks the form. Returns { error } or { body, days }.
  function collect(form) {
    const f = form.elements;
    const t = typeOf(f.service.value);
    if (!f.service.value) return { error: "Choose a service." };
    const hasAreas = f.area.options.length > 1 || (f.area.options.length === 1 && f.area.options[0].value);
    if (hasAreas && !f.area.value) return { error: "Choose the area." };
    if (!f.date.value) return { error: "Choose the date." };
    if (!f.startTime.value || !f.endTime.value) return { error: "Set the start and end time." };
    if (f.startTime.value === f.endTime.value) return { error: "The start and end time cannot be the same." };
    const total = Math.round(Number(f.total.value));
    const max = cfg().maxCount || 100;
    if (!(total >= 1 && total <= max)) return { error: "How many are available must be between 1 and " + max + "." };
    const days = Math.round(Number(f.days.value) || 1);
    const maxDays = cfg().maxRepeatDays || 30;
    if (!(days >= 1 && days <= maxDays)) return { error: "Repeat for 1 to " + maxDays + " days." };

    const areaKey = f.area.value || "";
    const body = {
      service: f.service.value, date: f.date.value, startTime: f.startTime.value, endTime: f.endTime.value, total,
      city: areaKey ? areaKey.split("|")[0] : "", area: areaKey ? areaKey.split("|")[1] : "", areaKey,
    };
    if (t === "cab" || t === "airport") {
      const seats = Math.round(Number(f.seats.value));
      if (!f.vehicleType.value) return { error: "Choose the vehicle type." };
      if (!(seats >= 1 && seats <= 20)) return { error: "Enter the number of seats (1 to 20)." };
      body.vehicleType = f.vehicleType.value;
      body.seats = seats;
    }
    if (t === "airport") {
      const airport = f.airport.value.trim();
      if (!airport) return { error: "Enter the airport name." };
      body.airport = airport.slice(0, 80);
    }
    if (t === "nursing") {
      if (!f.careType.value) return { error: "Choose the type of care." };
      if (!f.shift.value) return { error: "Choose the shift." };
      body.careType = f.careType.value;
      body.shift = f.shift.value;
    }
    return { body, days };
  }

  // One line that describes an entry in a list.
  function describe(e, S) {
    const bits = [S.dateLabel(e.date) + ", " + S.time12(e.startTime) + " to " + S.time12(e.endTime)];
    if (e.vehicleType) bits.push(e.vehicleType + (e.seats ? ", " + e.seats + " seats" : ""));
    if (e.airport) bits.push(e.airport);
    if (e.careType) bits.push(e.careType);
    if (e.shift) bits.push(e.shift + " shift");
    return bits.join(" · ");
  }

  return { services, typeOf, prepare, toggle, collect, describe, fillSelect };
})();

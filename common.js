// Shared behaviour for every page: footer year, mobile menu, social links,
// floating WhatsApp button, share button.
(function () {
  const C = window.DWAARSEVA || {};

  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  const toggle = document.querySelector(".nav-toggle");
  const menu = document.getElementById("menu");
  if (toggle && menu) {
    toggle.addEventListener("click", () => {
      const open = menu.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
    });
    menu.querySelectorAll("a").forEach((a) =>
      a.addEventListener("click", () => {
        menu.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      })
    );
  }

  // Fill service lists from config.js, so a service is added or renamed in one place.
  //   <select data-services>        adds one option per service (keeps the first empty option)
  //   <div data-service-cards>      home page cards linking to the booking form
  //   <div data-role-cards>         provider page cards
  const SERVICES = C.services || [];
  window.dwServices = SERVICES;
  // data-services="service" lists only services booked through the booking form (not item listings).
  document.querySelectorAll("select[data-services]").forEach((sel) => {
    const keep = sel.value;
    const kind = sel.dataset.services;   // "service", "item", or empty for all
    SERVICES.filter((s) => !kind || s.kind === kind).forEach((s) => sel.appendChild(new Option(s.name, s.name)));
    if (keep) sel.value = keep;
  });
  // Where a service card or chat link should go.
  // Item services go to the listings page. Other services show who is available, with a "send a request" option.
  window.dwServiceHref = (s) =>
    (s.kind === "item" ? "items.html?service=" : "availability.html?service=") + encodeURIComponent(s.name);
  function card(s, href) {
    const el = document.createElement(href ? "a" : "article");
    el.className = "card" + (href ? " card-link" : "");
    if (href) el.href = href;
    const i = document.createElement("div");
    i.className = "icon";
    i.setAttribute("aria-hidden", "true");
    i.textContent = s.icon || "";
    const h = document.createElement("h3");
    h.textContent = s.name;
    const p = document.createElement("p");
    p.textContent = s.desc || "";
    el.append(i, h, p);
    return el;
  }
  document.querySelectorAll("[data-service-cards]").forEach((box) =>
    SERVICES.forEach((s) => box.appendChild(card(s, window.dwServiceHref(s))))
  );
  document.querySelectorAll("[data-role-cards]").forEach((box) =>
    SERVICES.forEach((s) => box.appendChild(card(s, null)))
  );

  // Cart link in the menu, shown once the cart has items (the cart lives in this browser).
  (function () {
    if (!menu) return;
    let n = 0;
    try { n = (JSON.parse(localStorage.getItem("dwCart") || "[]") || []).length; } catch (_) { n = 0; }
    if (!n && !/(items|cart|orders)\.html$/.test(location.pathname)) return;
    const link = document.createElement("a");
    link.href = "cart.html";
    link.id = "cart-link";
    link.textContent = n ? "Cart (" + n + ")" : "Cart";
    const anchor = document.getElementById("auth-link");
    menu.insertBefore(link, anchor || null);
  })();

  // Fill social links from config.js
  document.querySelectorAll("[data-social]").forEach((a) => {
    const url = C.social && C.social[a.dataset.social];
    if (url) {
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
    } else {
      a.hidden = true;
    }
  });

  // Floating WhatsApp button
  if (C.whatsapp) {
    const wa = document.createElement("a");
    wa.className = "fab fab-wa";
    wa.href = "https://wa.me/" + C.whatsapp + "?text=" + encodeURIComponent("Hi Dwaarseva, I need help with a home service.");
    wa.target = "_blank";
    wa.rel = "noopener noreferrer";
    wa.setAttribute("aria-label", "Chat on WhatsApp");
    wa.textContent = "WhatsApp";
    document.body.appendChild(wa);
  }

  // Share button
  document.querySelectorAll("[data-share]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const data = { title: document.title, text: "Trusted home services with Dwaarseva", url: location.origin + "/" };
      try {
        if (navigator.share) await navigator.share(data);
        else {
          await navigator.clipboard.writeText(data.url);
          btn.textContent = "Link copied";
          setTimeout(() => (btn.textContent = "Share this site"), 2000);
        }
      } catch (_) { /* user cancelled */ }
    });
  });
})();

// Installable web app: service worker and "Install app" button.
(function () {
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    });
  }

  const menu = document.getElementById("menu");
  let deferred = null;
  const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (!menu || standalone) return;

  const btn = document.createElement("a");
  btn.href = "#";
  btn.id = "install-app";
  btn.className = "btn btn-small";
  btn.textContent = "Install app";
  btn.hidden = true;
  menu.appendChild(btn);

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e;
    btn.hidden = false;
  });
  btn.addEventListener("click", async (e) => {
    e.preventDefault();
    if (!deferred) return;
    deferred.prompt();
    await deferred.userChoice.catch(() => {});
    deferred = null;
    btn.hidden = true;
  });
  window.addEventListener("appinstalled", () => { btn.hidden = true; });
})();

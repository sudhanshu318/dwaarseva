// Built-in rule-based chatbot. Edit the INTENTS list to change answers.
(function () {
  const C = window.DWAARSEVA || {};

  const INTENTS = [
    { keys: ["hi", "hello", "hey", "namaste"], text: "Hello! I can help with our services, booking and joining as a provider. What would you like to know?" },
    { keys: ["price", "pricing", "cost", "rate", "plan", "fee", "charge"], text: "Prices depend on the service and your area. Book a service and our team will confirm the price with you.", links: [{ label: "Book a service", href: "booking.html" }] },
    { keys: ["book", "booking", "hire", "appointment", "need"], text: "You can book in three quick steps.", links: [{ label: "Book a service", href: "booking.html" }] },
    { keys: ["maid", "clean", "housekeeping", "laundry"], text: "Our maids handle cleaning, utensils, laundry and daily housekeeping.", links: [{ label: "Book a maid", href: "availability.html?service=Maid%20services" }] },
    { keys: ["cook", "cooking", "chef"], text: "We have daily, part-time and party cooks matched to your kitchen and taste.", links: [{ label: "Book a cook", href: "availability.html?service=Cook" }] },
    { keys: ["food", "meal", "tiffin", "home-made", "homemade"], text: "Fresh, hygienic home-made meals prepared by neighbours and delivered to you.", links: [{ label: "See food near you", href: "items.html?service=Home-made%20food" }] },
    { keys: ["driver", "drive", "car"], text: "Daily, outstation and on-demand drivers are available.", links: [{ label: "Book a driver", href: "availability.html?service=Driver" }] },
    { keys: ["delivery", "parcel", "grocery", "groceries", "errand"], text: "We handle groceries, parcels and errands within your community.", links: [{ label: "Book delivery", href: "availability.html?service=Delivery%20services" }] },
    { keys: ["buy", "sell", "second", "resale"], text: "Residents can buy and sell household items through our neighbourhood service.", links: [{ label: "Browse items", href: "items.html?service=Buy%20and%20sell" }] },
    { keys: ["nurse", "nurses", "nursing", "patient", "elderly"], text: "We arrange trained nurses for home care, elderly care and post-surgery support.", links: [{ label: "Book a nurse", href: "availability.html?service=Nursing" }] },
    { keys: ["labour", "labor", "loading", "unloading", "shifting", "movers"], text: "We send helpers for loading, unloading and shifting.", links: [{ label: "Book labour", href: "availability.html?service=Labour%20for%20loading%2Funloading" }] },
    { keys: ["party", "event", "function", "catering"], text: "We arrange extra helpers for parties, events and kitchen work.", links: [{ label: "Book a helper", href: "availability.html?service=Helper%20for%20party%2Fkitchen" }] },
    { keys: ["plumber", "plumbing", "leak", "tap", "pipe"], text: "Our plumbers handle leaks, fittings and bathroom or kitchen repairs.", links: [{ label: "Book a plumber", href: "availability.html?service=Plumber" }] },
    { keys: ["electrician", "electric", "wiring", "switch", "fan"], text: "Our electricians handle wiring, switches, fans, lights and fittings.", links: [{ label: "Book an electrician", href: "availability.html?service=Electrician" }] },
    { keys: ["ac", "aircon", "cooling"], text: "Our AC technicians do AC service, repair and installation.", links: [{ label: "Book an AC technician", href: "availability.html?service=AC%20technician" }] },
    { keys: ["outstation", "trip", "tour"], text: "We arrange cabs for outstation trips.", links: [{ label: "Book an outstation cab", href: "availability.html?service=Outstation%20cab" }] },
    { keys: ["airport", "flight", "pickup"], text: "We arrange cabs for airport pickups and drops.", links: [{ label: "Book an airport cab", href: "availability.html?service=Airport%20cab" }] },
    { keys: ["land", "flat", "apartment", "property", "rent", "sale", "house"], text: "Looking to buy or rent a flat or land? Browse the listings and send an enquiry. Our team will reach out to you.", links: [{ label: "See flats and land", href: "items.html?service=Land%2FFlat%20for%20Sale%2FRent" }] },
    { keys: ["verify", "verified", "safe", "safety", "trust", "background"], text: "Every helper is identity-checked, referenced and trained before they come to your door." },
    { keys: ["replace", "replacement", "absent", "leave", "unavailable"], text: "If your helper is unavailable, we send a replacement quickly." },
    { keys: ["join", "provider", "job", "work", "apply", "career"], text: "Want to work with us? Apply as a service provider.", links: [{ label: "Join as a provider", href: "providers.html#join" }] },
    { keys: ["login", "log in", "sign in", "signup", "sign up", "account", "register"], text: "Create an account to save your details and see your bookings.", links: [{ label: "Login or sign up", href: "login.html" }] },
    { keys: ["contact", "call", "phone", "email", "whatsapp", "talk", "human", "support"], text: "You can reach us at " + (C.phone || "") + " or " + (C.email || "") + ".", links: [{ label: "Chat on WhatsApp", href: "https://wa.me/" + (C.whatsapp || "") }] },
  ];
  // Words in Hindi and Kannada, so people can type in their own language. They are added to the intents above.
  const EXTRA = {
    hi: ["नमस्ते", "ನಮಸ್ಕಾರ"],
    price: ["कीमत", "दाम", "ಬೆಲೆ", "ದರ"],
    book: ["बुक", "बुकिंग", "ಬುಕ್", "ಬುಕಿಂಗ್"],
    maid: ["मेड", "सफाई", "सफ़ाई", "ಮನೆಕೆಲಸ", "ಸ್ವಚ್ಛ"],
    cook: ["रसोइया", "ಅಡುಗೆ"],
    food: ["खाना", "ಊಟ", "ಆಹಾರ"],
    driver: ["ड्राइवर", "ಚಾಲಕ"],
    delivery: ["डिलीवरी", "ಡೆಲಿವರಿ"],
    nurse: ["नर्स", "ನರ್ಸ್"],
    labour: ["मज़दूर", "मजदूर", "ಕಾರ್ಮಿಕ"],
    plumber: ["प्लंबर", "ಪ್ಲಂಬರ್"],
    electrician: ["इलेक्ट्रीशियन", "बिजली", "ಎಲೆಕ್ಟ್ರಿಷಿಯನ್"],
    ac: ["एसी", "ಎಸಿ"],
    outstation: ["आउटस्टेशन", "ಹೊರಊರು"],
    airport: ["एयरपोर्ट", "ವಿಮಾನ ನಿಲ್ದಾಣ"],
    land: ["फ़्लैट", "फ्लैट", "ज़मीन", "ಫ್ಲಾಟ್", "ಜಮೀನು"],
    login: ["लॉगिन", "ಲಾಗಿನ್"],
    contact: ["संपर्क", "ಸಂಪರ್ಕ"],
  };
  INTENTS.forEach((it) => { const x = EXTRA[it.keys[0]]; if (x) it.keys.push(...x); });

  const FALLBACK = { text: "I am not sure about that. Try one of the options below, or talk to our team.", links: [{ label: "Chat on WhatsApp", href: "https://wa.me/" + (C.whatsapp || "") }] };
  const QUICK = ["Services", "Book a service", "Join as provider", "Contact"];
  const QUICK_MAP = { "Services": "services", "Book a service": "book", "Join as provider": "join", "Contact": "contact" };

  function reply(input) {
    const words = input.toLowerCase();
    if (/\bservices?\b/.test(words) && !/(maid|cook|driver|nurs|plumb|electric|cab|airport)/.test(words)) {
      return { text: "We offer maids, cooks, home-made food, drivers, delivery, buy and sell, nursing, labour for loading and unloading, party and kitchen helpers, plumbers, electricians, AC technicians, outstation and airport cabs, land and flat for sale or rent, and other home services.", links: [{ label: "View services", href: "index.html#services" }] };
    }
    let best = null, score = 0;
    INTENTS.forEach((it) => {
      const s = it.keys.filter((k) => (/^[\x00-\x7f]+$/.test(k)
        ? new RegExp("\\b" + k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + (k.length <= 3 ? "\\b" : "")).test(words)
        : words.includes(k))).length;
      if (s > score) { score = s; best = it; }
    });
    return best || FALLBACK;
  }

  // UI
  const btn = document.createElement("button");
  btn.className = "fab fab-chat";
  btn.setAttribute("aria-label", "Open chat");
  btn.setAttribute("aria-expanded", "false");
  btn.textContent = "Chat";

  const panel = document.createElement("section");
  panel.className = "chat";
  panel.hidden = true;
  panel.setAttribute("aria-label", "Dwaarseva assistant");

  const head = document.createElement("div");
  head.className = "chat-head";
  head.textContent = "Dwaarseva assistant";
  const close = document.createElement("button");
  close.type = "button";
  close.setAttribute("aria-label", "Close chat");
  close.textContent = "×";
  head.appendChild(close);

  const log = document.createElement("div");
  log.className = "chat-log";
  log.setAttribute("role", "log");
  log.setAttribute("aria-live", "polite");

  const quick = document.createElement("div");
  quick.className = "chat-quick";

  const form = document.createElement("form");
  form.className = "chat-form";
  const input = document.createElement("input");
  input.type = "text";
  input.placeholder = "Type your question";
  input.setAttribute("aria-label", "Your message");
  input.maxLength = 200;
  const send = document.createElement("button");
  send.type = "submit";
  send.textContent = "Send";
  form.append(input, send);

  panel.append(head, log, quick, form);
  document.body.append(panel, btn);

  function add(who, res) {
    const m = document.createElement("div");
    m.className = "msg " + who;
    const t = document.createElement("span");
    t.textContent = typeof res === "string" ? res : res.text;
    m.appendChild(t);
    if (res.links) {
      res.links.forEach((l) => {
        const a = document.createElement("a");
        a.href = l.href;
        a.textContent = l.label;
        if (/^https?:/.test(l.href)) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
        m.appendChild(a);
      });
    }
    log.appendChild(m);
    log.scrollTop = log.scrollHeight;
  }

  function ask(text) {
    add("user", text);
    setTimeout(() => add("bot", reply(text)), 250);
  }

  QUICK.forEach((q) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = q;
    b.addEventListener("click", () => ask(QUICK_MAP[q] === "services" ? "services" : q));
    quick.appendChild(b);
  });

  function toggle(open) {
    panel.hidden = !open;
    btn.setAttribute("aria-expanded", String(open));
    if (open) {
      if (!log.children.length) add("bot", "Hi! I am the Dwaarseva assistant. How can I help?");
      input.focus();
    } else btn.focus();
  }
  btn.addEventListener("click", () => toggle(panel.hidden));
  close.addEventListener("click", () => toggle(false));
  panel.addEventListener("keydown", (e) => { if (e.key === "Escape") toggle(false); });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const v = input.value.trim();
    if (!v) return;
    input.value = "";
    ask(v);
  });
})();

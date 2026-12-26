// Language switcher (English, Hindi, Kannada) for the customer pages.
//
// How it works: the pages are written in English. When Hindi or Kannada is chosen, this script loads lang-hi.js or
// lang-kn.js (a list of "English text": "translation" lines) and swaps the text on the page, including text that other
// scripts add later. Text with no translation stays in English. The choice is remembered on the device.
//
// To fix or add a translation, edit lang-hi.js or lang-kn.js. Keep the English text exactly as it appears on the page.
// To keep a piece of text untranslated (for example text typed by a provider), put translate="no" on its element.
(function () {
  "use strict";
  const KEY = "dwLang";
  const LANGS = { en: "English", hi: "हिन्दी", kn: "ಕನ್ನಡ" };

  let lang = "en";
  try {
    const q = new URLSearchParams(location.search).get("lang");
    if (q && LANGS[q]) localStorage.setItem(KEY, q);
    lang = localStorage.getItem(KEY) || "en";
  } catch (_) { /* private mode: stay in English */ }
  if (!LANGS[lang]) lang = "en";
  document.documentElement.lang = lang;
  window.dwLang = lang;
  window.dwT = (s) => s;   // replaced below when a language is loaded

  // ---- The switcher, at the top right of the header ----
  function buildSwitcher() {
    const nav = document.querySelector(".nav");
    if (!nav || document.getElementById("lang-select")) return;
    const sel = document.createElement("select");
    sel.id = "lang-select";
    sel.className = "lang-select";
    sel.setAttribute("translate", "no");
    sel.setAttribute("aria-label", "Language / भाषा / ಭಾಷೆ");
    Object.keys(LANGS).forEach((k) => {
      const o = new Option(LANGS[k], k);
      o.selected = k === lang;
      sel.appendChild(o);
    });
    sel.addEventListener("change", () => {
      try { localStorage.setItem(KEY, sel.value); } catch (_) { /* ignore */ }
      location.reload();
    });
    nav.appendChild(sel);
  }
  buildSwitcher();
  if (lang === "en") return;

  function load(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  load("lang-" + lang + ".js").then(start).catch(() => { /* no translation file: stay in English */ });

  function start() {
    const dict = (window.DW_LANGS || {})[lang];
    if (!dict) return;
    const words = new Map(Object.entries(dict.words || {}));
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const norm = (s) => String(s).replace(/\s+/g, " ").trim();

    // A pattern is a sentence with {0}, {1} ... for the parts that change.
    const pats = (dict.patterns || []).map(([tpl, tr]) => {
      const order = [];
      const src = tpl.split(/(\{\d+\})/).map((p) => {
        const m = p.match(/^\{(\d+)\}$/);
        if (m) { order.push(Number(m[1])); return "(.+?)"; }
        return esc(p);
      }).join("");
      return { re: new RegExp("^" + src + "$", "s"), order, tr };
    });

    // Returns the translation of a piece of text, or null when there is none.
    function tr(s, depth) {
      const t = norm(s);
      if (!t) return null;
      if (words.has(t)) return words.get(t);
      if ((depth || 0) > 2 || t.length > 700) return null;
      for (const p of pats) {
        const m = t.match(p.re);
        if (!m) continue;
        const args = {};
        p.order.forEach((n, i) => { args[n] = m[i + 1]; });
        return p.tr.replace(/\{(\d+)\}/g, (all, n) => {
          const a = args[n];
          if (a === undefined) return all;
          const inner = tr(a, (depth || 0) + 1);   // translate the changing part too, for example a status word
          return inner == null ? a : inner;
        });
      }
      return null;
    }
    window.dwT = (s) => { const r = tr(s); return r == null ? s : r; };

    const SKIP = "script,style,noscript,textarea,code,pre,[translate='no']";
    const ATTRS = ["placeholder", "aria-label", "title", "alt"];

    function doText(node) {
      const p = node.parentNode;
      if (!p || p.nodeType !== 1 || p.closest(SKIP)) return;
      const orig = node.data;
      if (node.__dw === orig) return;                    // this is our own output
      const out = tr(orig);
      if (out == null) return;
      // An <option> with no value attribute uses its text as its value. Keep the English value.
      if (p.tagName === "OPTION" && !p.hasAttribute("value")) p.setAttribute("value", norm(orig));
      const lead = orig.match(/^\s*/)[0], trail = orig.match(/\s*$/)[0];
      const val = lead + out + trail;
      node.__dw = val;
      node.data = val;
    }

    function doAttr(el, name) {
      if (!el || el.nodeType !== 1 || el.closest(SKIP)) return;
      const v = el.getAttribute(name);
      if (!v) return;
      el.__dwA = el.__dwA || {};
      if (el.__dwA[name] === v) return;
      const out = tr(v);
      if (out == null) return;
      el.__dwA[name] = out;
      el.setAttribute(name, out);
    }

    function walk(root) {
      if (!root) return;
      if (root.nodeType === 3) { doText(root); return; }
      if (root.nodeType !== 1 || root.closest(SKIP)) return;
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      const nodes = [];
      while (w.nextNode()) nodes.push(w.currentNode);
      nodes.forEach(doText);
      const els = root.querySelectorAll("[placeholder],[aria-label],[title],[alt]");
      els.forEach((el) => ATTRS.forEach((a) => el.hasAttribute(a) && doAttr(el, a)));
      ATTRS.forEach((a) => root.hasAttribute(a) && doAttr(root, a));
    }

    // The page title looks like "Page name | Dwaarseva". Translate each part.
    function doTitle() {
      const parts = document.title.split(" | ");
      const out = parts.map((p) => { const r = tr(p); return r == null ? p : r; }).join(" | ");
      if (out !== document.title) { window.__dwTitle = out; document.title = out; }
    }

    walk(document.body);
    doTitle();

    new MutationObserver((muts) => {
      muts.forEach((m) => {
        if (m.type === "childList") m.addedNodes.forEach(walk);
        else if (m.type === "characterData") doText(m.target);
        else if (m.type === "attributes") doAttr(m.target, m.attributeName);
      });
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });

    const titleEl = document.querySelector("title");
    if (titleEl) {
      new MutationObserver(() => { if (document.title !== window.__dwTitle) doTitle(); })
        .observe(titleEl, { childList: true, characterData: true, subtree: true });
    }
  }
})();

// Arayüz dili. Uygulama metinleri Türkçe yazılır; İngilizce seçiliyse ekrana eklenen her metin
// (ve title / placeholder / aria-label öznitelikleri) sözlükten çevrilir. Değişken içeren
// cümleler "{0} adres taranıyor…" gibi kalıplarla eşleşir; yer tutucunun içeriği de ayrıca çevrilir.
(() => {
  'use strict';
  let lang = 'tr';
  let exact = null;
  let pats = null;
  const cache = new Map();
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const HAS_WORD = /[A-Za-zÇĞİÖŞÜçğıöşü]/;

  function build() {
    exact = new Map();
    pats = [];
    for (const [k, v] of Object.entries(window.I18N_EN || {})) {
      if (!/\{\d+\}/.test(k)) { exact.set(k, v); continue; }
      // Başta/sonda yalnızca simge yer tutucusu varsa ("{0} Ping'e…"), simgesiz hâlini de tanı
      const lone = /^\{0\}\s*([^{}]+)$/.exec(k) || /^([^{}]+?)\s*\{0\}$/.exec(k);
      if (lone && /\{0\}/.test(v) && !exact.has(lone[1].trim())) exact.set(lone[1].trim(), v.replace(/\s*\{0\}\s*/, ' ').trim());
      const parts = k.split(/\{(\d+)\}/);
      let re = '^';
      const order = [];
      parts.forEach((p, i) => { if (i % 2) { re += '([\\s\\S]+?)'; order.push(Number(p)); } else re += escRe(p); });
      const lit = k.replace(/\{\d+\}/g, '').trim().length;
      if (lit < 2) continue; // "{0} {1}" gibi her şeye uyan kalıplar işe yaramaz
      pats.push({ re: new RegExp(`${re}$`), order, v, lit });
    }
    // Daha çok sabit metin içeren kalıp daha özgüldür: önce o denensin
    pats.sort((a, b) => b.lit - a.lit);
  }

  function trCore(core, depth) {
    const norm = core.replace(/\s+/g, ' ');
    if (exact.has(norm)) return exact.get(norm);
    if (depth < 3) {
      for (const p of pats) {
        const m = norm.match(p.re);
        if (!m) continue;
        return p.v.replace(/\{(\d+)\}/g, (_, n) => { const i = p.order.indexOf(Number(n)); return i < 0 ? '' : tr(m[i + 1], depth + 1); });
      }
      // " · " ve ", " ile birleşmiş parçaları ayrı ayrı dene
      if (/ · |, |: /.test(norm)) {
        const bits = norm.split(/( · |, |: )/);
        let changed = false;
        const out = bits.map((b, i) => { if (i % 2) return b; const t = tr(b, depth + 1); if (t !== b) changed = true; return t; }).join('');
        if (changed) return out;
      }
    }
    return core;
  }

  function tr(s, depth = 0) {
    if (lang !== 'en' || !s || !exact) return s;
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(String(s));
    const core = m[2];
    if (!core || !HAS_WORD.test(core)) return s;
    let out = cache.get(core);
    if (out === undefined) {
      out = trCore(core, depth);
      if (depth === 0) { if (cache.size > 5000) cache.clear(); cache.set(core, out); }
    }
    return m[1] + out + m[3];
  }

  const ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
  const skipEl = (el) => el.closest && el.closest('script, style, textarea, .rd, [data-noi18n]');
  function trText(n) {
    const p = n.parentElement;
    if (!p || skipEl(p)) return;
    const v = n.data;
    const t = tr(v);
    if (t !== v) n.data = t;
  }
  function trAttr(el, a) {
    const v = el.getAttribute(a);
    if (!v) return;
    const t = tr(v);
    if (t !== v) el.setAttribute(a, t);
  }
  function walk(root) {
    if (root.nodeType === 3) { trText(root); return; }
    if (root.nodeType !== 1 || skipEl(root)) return;
    for (const a of ATTRS) if (root.hasAttribute(a)) trAttr(root, a);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let n = w.nextNode();
    while (n) {
      if (n.nodeType === 3) trText(n);
      else for (const a of ATTRS) if (n.hasAttribute(a)) trAttr(n, a);
      n = w.nextNode();
    }
  }

  const obs = new MutationObserver((recs) => {
    if (lang !== 'en') return;
    for (const r of recs) {
      if (r.type === 'characterData') trText(r.target);
      else if (r.type === 'attributes') trAttr(r.target, r.attributeName);
      else for (const n of r.addedNodes) walk(n);
    }
  });

  function set(l) {
    lang = l === 'en' ? 'en' : 'tr';
    document.documentElement.lang = lang;
    cache.clear();
    if (lang === 'en') {
      if (!exact) build();
      obs.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
      walk(document.body);
      document.title = tr(document.title);
    } else obs.disconnect();
  }

  window.I18N = { set, tr, get lang() { return lang; } };
  window.T = (s) => tr(s);
})();

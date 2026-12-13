'use strict';
(() => {
  const api = window.api;
  const C = window.NetCalc;
  const I = window.I;

  // ============================================================ yardımcılar
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const LOC = () => (window.I18N && window.I18N.lang === 'en' ? 'en-US' : 'tr-TR');
  const lower = (s) => String(s || '').toLocaleLowerCase('tr');
  const nf = { format: (v) => Number(v).toLocaleString(LOC()) };

  const COLORS = {
    blue: '#0A84FF', indigo: '#5E5CE6', purple: '#BF5AF2', pink: '#FF375F', red: '#FF453A',
    orange: '#FF9F0A', yellow: '#FFD60A', green: '#30D158', teal: '#40C8E0', graphite: '#8E8E93',
  };
  const PI = window.PI;
  // Profil simgesi: renkli karo + beyaz çizgi simge (iOS Kestirmeler tarzı)
  const pIcon = (p, cls = '') => `<span class="pi ${cls}" style="--c:${COLORS[p && p.color] || COLORS.blue}">${PI.svg(PI.of(p))}</span>`;
  const DNS_PRESETS = [
    { name: 'Cloudflare', s: ['1.1.1.1', '1.0.0.1'] },
    { name: 'Google', s: ['8.8.8.8', '8.8.4.4'] },
    { name: 'Quad9', s: ['9.9.9.9', '149.112.112.112'] },
    { name: 'AdGuard', s: ['94.140.14.14', '94.140.15.15'] },
    { name: 'OpenDNS', s: ['208.67.222.222', '208.67.220.220'] },
  ];
  const MASK_CHOICES = [8, 16, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30];
  const CLS_LABEL = { private: 'Özel ağ', public: 'Genel IP', linklocal: 'Link-local', cgnat: 'CGNAT', loopback: 'Loopback', multicast: 'Multicast', reserved: 'Ayrılmış' };
  const MAX_IPS = 16;

  // ============================================================ durum
  const S = {
    adapters: [], adaptersJson: '', selIf: null, view: 'adapter',
    drafts: {}, showAll: {},
    profiles: [], settings: {}, history: [],
    isAdmin: false, version: '', loading: true, refreshing: false,
    pdraft: null, menuItems: null, pal: null, flowResolve: null,
    tools: { pubIp: null, pubBusy: false, ping: null, pingBusy: false, pingHost: '1.1.1.1', calc: '192.168.1.10/24', dns: null, dnsBusy: false, dnsPct: 0, portHost: '', portList: '', portBusy: false, portRes: null },
    outages: [],
    devices: {},
    histRange: 7,
    ssid: '',
    wifi: { list: null, busy: false, admin: false, shown: {}, q: '', tab: 'saved' },
    ft: { tool: 'find', ifx: null, find: { picks: null, full: false, busy: false, res: null, err: '', dup: [], warn: [] }, trace: { host: '', busy: false, hops: [], ip: '', done: false, reached: false, err: '' }, wol: { mac: '', name: '', recent: [] }, dhcp: { on: false, server: '', start: '', end: '', router: '', dns: '', lease: 3600, leases: [], log: [], err: '' }, watch: { on: false, round: 0, seen: {}, conflicts: {}, dup: [], ev: [], t0: 0 }, link: { on: false, cur: null, ev: [], t0: 0, flaps: 0 }, lldp: { busy: false, res: null, err: '', secs: 65 }, remote: { host: '', user: '', ports: null, busy: false, tools: null, recent: [], prefer: 'vela' }, rep: { site: '', tech: '', notes: '', photos: [], sec: { net: true, speed: true, dev: true, pm: true, kit: true, ph: true } } },
    book: { list: [], q: '', loc: '*', st: {}, checking: false, draft: null },
    web: { tabs: [], cur: null, login: null },
    term: { tabs: [], cur: null, shells: null, proto: 'ssh' },
    cli: null,
    pm: { on: false, targets: [], lists: [], data: {}, ev: [], interval: 1000, timeout: 1000, downAfter: 3, sound: false, notify: true, mode: 'list', listen: null, g: 0, t0: 0 },
    scan: { busy: false, res: null, pick: null, net: null },
    mon: { samples: [], outages: [], state: 'unknown', down: null, dnsOk: true, timer: null, tick: 0, gw: '', adapter: '' },
    speed: { busy: false, live: null, history: [] },
    startup: null,
    traf: { live: [], cur: null, hist: null, histT: 0 },
    apps: { list: null, busy: false, t: 0, open: {}, total: 0, err: '' },
    wsig: { cur: null, hist: [], nets: null, band: '', err: '' },
    sec: { cats: null },
    tl: { f: 'all' },
    upd: { info: null, busy: false },
    events: [], schedules: [],
    secRun: null, secRep: null, secOpen: {}, secMem: {},
    inbox: [], hourly: { c: {} }, health: { days: {} }, wifiSeen: {}, sigmap: { maps: {} }, connSeen: null, v6: {}, prio: null,
    ipOrder: {}, favDevs: [], fd: null, fu: null,
  };

  // ============================================================ bağdaştırıcı yardımcıları
  const selAdapter = () => S.adapters.find((a) => a.ifIndex === S.selIf) || null;
  const adapterById = (id) => S.adapters.find((a) => a.ifIndex === id) || null;
  const isVirtual = (a) => !a.hardware;
  const visibleAdapters = () => S.adapters.filter((a) => S.settings.showVirtual || !isVirtual(a) || a.ifIndex === S.selIf);

  function kindOf(a) {
    if (/802\.11|wireless|wi-?fi|wlan/i.test(`${a.media} ${a.desc} ${a.name}`)) return 'wifi';
    if (isVirtual(a)) return 'virtual';
    return 'ethernet';
  }
  function statusOf(a) {
    if (a.status === 'Up') return { t: 'Bağlı', c: 'up' };
    if (a.status === 'Disabled') return { t: 'Devre dışı', c: 'off' };
    return { t: 'Bağlantı yok', c: 'down' };
  }
  const realIps = (a) => a.ips.filter((x) => !x.ip.startsWith('169.254.'));
  function primaryIp(a) {
    const x = realIps(a)[0] || a.ips[0];
    return x ? x.ip : '';
  }
  const fmtCidr = (x) => `${x.ip}/${x.prefix}`;

  function adapterToConfig(a) {
    const gw = a.gateways.find((g) => g.gw && g.gw !== '0.0.0.0');
    return {
      mode: a.dhcp ? 'dhcp' : 'static',
      ips: realIps(a).map((x) => ({ ip: x.ip, prefix: x.prefix })),
      gateway: gw ? gw.gw : '',
      metric: '',
      dnsMode: a.staticDns ? 'manual' : 'auto',
      dns: a.staticDns ? [...a.dns] : [],
    };
  }

  function cfgToDraft(cfg) {
    const ips = (cfg.ips || []).map((x) => ({ ip: x.ip, mask: C.maskText(x.prefix) }));
    const dns = [...(cfg.dns || [])];
    while (dns.length < 2) dns.push('');
    return {
      mode: cfg.mode === 'static' ? 'static' : 'dhcp',
      ips: ips.length ? ips : [{ ip: '', mask: '' }],
      gateway: cfg.gateway || '',
      metric: cfg.metric || '',
      dnsMode: cfg.dnsMode === 'manual' ? 'manual' : 'auto',
      dns,
    };
  }

  function draftToCfg(d) {
    const st = d.mode === 'static';
    return {
      mode: d.mode,
      ips: st ? d.ips.filter((x) => x.ip.trim() || x.mask.trim()).map((x) => ({ ip: x.ip.trim(), prefix: C.parseSubnet(x.mask) })) : [],
      gateway: st ? d.gateway.trim() : '',
      metric: st ? String(d.metric || '').trim() : '',
      dnsMode: d.dnsMode,
      dns: d.dnsMode === 'manual' ? d.dns.map((x) => x.trim()).filter(Boolean) : [],
    };
  }

  function normCfg(c) {
    const base = { mode: c.mode, dnsMode: c.dnsMode, dns: c.dnsMode === 'manual' ? c.dns : [] };
    if (c.mode === 'dhcp') return JSON.stringify(base);
    return JSON.stringify({ ...base, ips: c.ips, gateway: c.gateway || '', metric: c.metric || '' });
  }

  function isDirty(ifIndex = S.selIf) {
    const a = adapterById(ifIndex);
    const d = S.drafts[ifIndex];
    if (!a || !d) return false;
    return normCfg(draftToCfg(d)) !== normCfg(adapterToConfig(a));
  }

  function summary(cfg) {
    if (cfg.mode === 'dhcp') return cfg.dnsMode === 'manual' && cfg.dns && cfg.dns.length ? `DHCP · DNS ${cfg.dns[0]}` : 'Otomatik (DHCP)';
    const ips = cfg.ips || [];
    if (!ips.length) return 'Elle';
    return fmtCidr(ips[0]) + (ips.length > 1 ? ` +${ips.length - 1}` : '');
  }

  function relTime(ts) {
    if (!ts) return '';
    const s = (Date.now() - ts) / 1000;
    if (s < 60) return 'az önce';
    if (s < 3600) return `${Math.floor(s / 60)} dk önce`;
    if (s < 86400) return `${Math.floor(s / 3600)} sa önce`;
    if (s < 172800) return 'dün';
    return new Date(ts).toLocaleDateString(LOC(), { day: 'numeric', month: 'long' });
  }
  const timeOf = (ts) => new Date(ts).toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit' });

  // ============================================================ doğrulama
  function validate(d) {
    const e = {};
    const w = [];
    if (d.mode === 'static') {
      const seen = new Set();
      let any = false;
      d.ips.forEach((r, i) => {
        const ip = r.ip.trim();
        const mk = r.mask.trim();
        if (!ip && !mk) { if (i === 0) e.ip0 = 'En az bir IP adresi gerekli'; else e['ip' + i] = 'IP adresi girin veya satırı kaldırın'; return; }
        any = true;
        const n = C.parseIP(ip);
        if (n === null) e['ip' + i] = ip ? 'Geçersiz IP adresi' : 'IP adresi girin';
        const p = C.parseSubnet(mk);
        if (p === null) e['mask' + i] = mk ? 'Geçersiz alt ağ maskesi' : 'Alt ağ maskesi girin';
        if (n !== null && p !== null) {
          const inf = C.info(ip, p);
          if (inf.isNetwork) e['ip' + i] = 'Bu adres ağ adresidir, cihaza verilemez';
          else if (inf.isBroadcast) e['ip' + i] = 'Bu adres yayın (broadcast) adresidir';
          else if (['loopback', 'multicast', 'reserved'].includes(inf.cls)) e['ip' + i] = `${CLS_LABEL[inf.cls]} adresi kullanılamaz`;
          else if (seen.has(ip)) e['ip' + i] = 'Bu IP listede zaten var';
          seen.add(ip);
        }
      });
      if (!any && !e.ip0) e.ip0 = 'En az bir IP adresi gerekli';
      const gw = d.gateway.trim();
      if (gw) {
        if (C.parseIP(gw) === null) e.gateway = 'Geçersiz ağ geçidi adresi';
        else if (seen.has(gw)) e.gateway = 'Ağ geçidi, bu bilgisayarın IP adresiyle aynı olamaz';
        else {
          const inAny = d.ips.some((r) => { const p = C.parseSubnet(r.mask); return p !== null && C.sameSubnet(r.ip, gw, p); });
          if (!inAny) w.push({ k: 'gateway', m: 'Ağ geçidi, girilen IP adreslerinin hiçbirinin alt ağında değil' });
          else { const p0 = C.parseSubnet(d.ips[0].mask); if (p0 !== null && C.parseIP(d.ips[0].ip.trim()) !== null && !C.sameSubnet(d.ips[0].ip.trim(), gw, p0)) w.push({ k: 'gateway', m: 'Ağ geçidi birincil adresin bloğunda değil; ağ geçidinin bloğundaki adresi birincil yapman önerilir' }); }
        }
      }
      if (String(d.metric || '').trim() && !/^\d{1,4}$/.test(String(d.metric).trim())) e.metric = '0–9999 arası bir sayı girin';
    }
    if (d.dnsMode === 'manual') {
      const list = d.dns.map((x) => x.trim());
      if (!list.some(Boolean)) e.dns0 = 'En az bir DNS sunucusu girin';
      list.forEach((x, i) => { if (x && C.parseIP(x) === null) e['dns' + i] = 'Geçersiz DNS adresi'; });
    }
    return { e, w, ok: Object.keys(e).length === 0, count: Object.keys(e).length };
  }

  function gwSuggestion(d) {
    if (d.gateway.trim() || d.mode !== 'static') return null;
    const r = d.ips[0];
    const p = C.parseSubnet(r.mask);
    if (!r || p === null || p >= 31 || C.parseIP(r.ip) === null) return null;
    const inf = C.info(r.ip.trim(), p);
    return inf.first === r.ip.trim() ? inf.last : inf.first;
  }

  // ============================================================ kalıcılık
  const saveProfiles = () => { api.storeSet('profiles', S.profiles); pushTrayIcons(); };
  // Tepsi menüsünde de aynı simgeler görünsün: karoları küçük PNG'ye çizip ana sürece gönder
  async function pushTrayIcons() {
    if (!api.setTrayIcons) return;
    const out = {};
    for (const p of S.profiles) {
      try {
        const color = COLORS[p.color] || COLORS.blue;
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".78"/><stop offset="1" stop-color="${color}"/></linearGradient></defs><rect width="32" height="32" rx="8" fill="${color}"/><rect width="32" height="32" rx="8" fill="url(#g)"/><g transform="translate(6 6) scale(.8333)" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">${PI.list[PI.of(p)].d}</g></svg>`;
        const img = new Image();
        img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
        await img.decode();
        const cv = document.createElement('canvas');
        cv.width = cv.height = 32;
        cv.getContext('2d').drawImage(img, 0, 0, 32, 32);
        out[p.id] = cv.toDataURL('image/png');
      } catch (_) { /* simgesiz devam */ }
    }
    api.setTrayIcons(out);
  }
  const saveSettings = () => api.storeSet('settings', S.settings);
  const saveHistory = () => api.storeSet('history', S.history);

  function pushHistory(e) {
    S.history.unshift({ id: uid(), time: Date.now(), ...e });
    S.history = S.history.slice(0, 60);
    saveHistory();
  }

  // ============================================================ bildirim
  function toast(msg, type = 'info', ms = 3200) {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    const ico = type === 'ok' ? I.check : type === 'err' ? I.alert : I.info;
    el.innerHTML = `<span class="t-ico">${ico}</span><span>${esc(msg)}</span>`;
    $('#toasts').appendChild(el);
    requestAnimationFrame(() => el.classList.add('in'));
    setTimeout(() => { el.classList.remove('in'); setTimeout(() => el.remove(), 300); }, ms);
  }

  async function copyText(t, label = 'Kopyalandı') {
    try { await navigator.clipboard.writeText(t); toast(label, 'ok', 1600); } catch (_) { toast('Kopyalanamadı', 'err'); }
  }

  // ============================================================ sayfa / modal
  let sheetTok = 0;
  function sheet(html, opts = {}) {
    const root = $('#sheet');
    const already = root.classList.contains('show') && !root.classList.contains('hiding');
    const oldBody = $('.sheet-body', root);
    const st = oldBody ? oldBody.scrollTop : 0;
    sheetTok++;
    root.className = `sheet-wrap show${already ? ' still' : ''}`;
    root.dataset.dismiss = opts.dismiss === false ? '0' : '1';
    root.innerHTML = `<div class="sheet-backdrop" ${opts.dismiss === false ? '' : 'data-act="sheet-close"'}></div>
      <div class="sheet ${opts.cls || ''}" role="dialog" aria-modal="true">${html}</div>`;
    if (opts.keepScroll) { const nb = $('.sheet-body', root); if (nb) nb.scrollTop = st; }
    if (!already) sheetReturn = document.activeElement;
    const dlg = $('.sheet', root);
    const h = $('h2, h1', dlg);
    if (h) { h.id = h.id || `sh-${sheetTok}`; dlg.setAttribute('aria-labelledby', h.id); }
    if (opts.focus) { const f = $(opts.focus, root); if (f) setTimeout(() => f.focus(), 30); }
    else if (!dlg.contains(document.activeElement)) {
      // Odak pencerenin içine taşınır: ekran okuyucu ve klavye kullanıcısı nerede olduğunu bilir
      setTimeout(() => { const t = $('[data-primary]:not([disabled])', dlg) || focusables(dlg)[0] || dlg; if (t === dlg) dlg.tabIndex = -1; t.focus({ focusVisible: S.kbd }); }, 40);
    }
  }
  let sheetReturn = null;
  function closeSheet() {
    const root = $('#sheet');
    if (!root.classList.contains('show')) return;
    const tok = ++sheetTok;
    root.classList.add('hiding');
    setTimeout(() => { if (tok === sheetTok) { root.className = 'sheet-wrap'; root.innerHTML = ''; } }, 200);
    S.pdraft = null;
    if (sheetReturn && sheetReturn.isConnected && sheetReturn !== document.body) sheetReturn.focus({ focusVisible: S.kbd });
    sheetReturn = null;
  }
  const sheetOpen = () => $('#sheet').classList.contains('show') && !$('#sheet').classList.contains('hiding');

  function confirmSheet({ title, text, ok = 'Tamam', danger = false, icon = I.alert }) {
    return new Promise((resolve) => {
      S.confirmResolve = (v) => { S.confirmResolve = null; closeSheet(); resolve(v); };
      sheet(`<div class="sheet-head center"><div class="big-ico ${danger ? 'red' : 'blue'}">${icon}</div><h2>${title}</h2><p>${text}</p></div>
        <div class="sheet-foot"><button class="btn" data-act="confirm-no">Vazgeç</button><button class="btn ${danger ? 'danger' : 'primary'}" data-act="confirm-yes" data-primary>${ok}</button></div>`, { cls: 'narrow' });
    });
  }

  // ============================================================ açılır menü
  let menuAnchor = null;
  function openMenu(anchor, items, align = 'right') {
    const root = $('#menu-root');
    menuAnchor = anchor;
    S.menuItems = items;
    root.innerHTML = `<div class="menu-catch" data-act="menu-close"></div><div class="menu" role="menu">${items.map((it, i) => it === '-'
      ? '<div class="menu-sep"></div>'
      : it.head ? `<div class="menu-head">${esc(it.head)}</div>`
      : `<button class="menu-item ${it.danger ? 'danger' : ''} ${it.check ? 'checked' : ''}" data-act="menu-run" data-i="${i}" role="${it.check !== undefined ? 'menuitemradio' : 'menuitem'}" ${it.check !== undefined ? `aria-checked="${!!it.check}"` : ''} ${it.disabled ? 'disabled' : ''}>
          <span class="mi-ico">${it.check ? I.check : it.icon || ''}</span><span class="mi-label">${esc(it.label)}</span>${it.sub ? `<span class="mi-sub">${esc(it.sub)}</span>` : ''}</button>`).join('')}</div>`;
    const m = $('.menu', root);
    root.classList.add('open'); // ölçmeden önce görünür olmalı (display:none iken boyut 0 gelir)
    const r = anchor.getBoundingClientRect();
    const mw = m.offsetWidth;
    let mh = m.offsetHeight;
    // Geniş öğelerde (satırın tamamı) imlecin olduğu yere göre hizala
    const wide = r.width > mw * 1.6;
    let x = wide && S.lastClickX != null ? S.lastClickX - mw / 2 : align === 'left' ? r.left : r.right - mw;
    x = Math.max(8, Math.min(x, innerWidth - mw - 8));
    const below = innerHeight - r.bottom - 14, above = r.top - 14;
    let up = false;
    if (mh > below) {
      up = above > below;
      const room = up ? above : below;
      if (mh > room) { m.style.maxHeight = `${Math.max(120, room)}px`; mh = Math.max(120, room); }
    }
    const y = up ? Math.max(8, r.top - mh - 6) : Math.min(r.bottom + 6, innerHeight - mh - 8);
    m.style.left = `${x}px`;
    m.style.top = `${y}px`;
    m.style.transformOrigin = `${x + mw / 2 < r.left + r.width / 2 ? 'right' : 'left'} ${up ? 'bottom' : 'top'}`;
    // Klavyeyle açıldıysa ilk öğeye odaklan (fareyle açılınca odak halkası göstermeden menüye geç)
    const first = $('.menu-item:not([disabled])', m);
    if (first) first.focus({ focusVisible: S.kbd });
  }
  function closeMenu() { const r = $('#menu-root'); r.classList.remove('open'); r.innerHTML = ''; S.menuItems = null; }

  // ============================================================ veri yenileme
  function pickDefaultAdapter() {
    const vis = S.adapters.filter((a) => S.settings.showVirtual || !isVirtual(a));
    const last = S.adapters.find((a) => a.name === S.settings.lastAdapter);
    return (last || vis.find((a) => a.status === 'Up') || vis[0] || S.adapters[0] || {}).ifIndex ?? null;
  }

  async function refreshAdapters({ reset = false, quiet = false } = {}) {
    if (S.refreshing) return;
    S.refreshing = true;
    if (!quiet) $$('[data-act="refresh"]').forEach((b) => b.classList.add('spin'));
    const dirtyMap = {};
    for (const a of S.adapters) dirtyMap[a.ifIndex] = isDirty(a.ifIndex);
    const r = await api.list();
    S.refreshing = false;
    $$('[data-act="refresh"]').forEach((b) => b.classList.remove('spin'));
    if (!r.ok) { if (!quiet) toast(`Bağdaştırıcılar okunamadı: ${r.error}`, 'err', 5000); S.loading = false; render(); return; }
    const json = JSON.stringify(r.data.adapters);
    const changed = json !== S.adaptersJson;
    S.adaptersJson = json;
    S.adapters = r.data.adapters || [];
    S.adapters.forEach(orderIps);
    const wasLoading = S.loading;
    S.loading = false;
    if (!adapterById(S.selIf)) { S.selIf = pickDefaultAdapter(); reset = true; }
    for (const a of S.adapters) {
      const keep = !reset || a.ifIndex !== S.selIf ? dirtyMap[a.ifIndex] : false;
      if (!S.drafts[a.ifIndex] || !keep) S.drafts[a.ifIndex] = cfgToDraft(adapterToConfig(a));
    }
    if (reset) S.showAll.main = false;
    if (!changed && !reset && !wasLoading) return;
    const active = document.activeElement;
    if (!reset && S.view === 'adapter' && active && active.closest && active.closest('#view') && active.matches('input')) {
      // Kullanıcı yazarken formu bozma: yalnızca yan alanları güncelle
      renderSidebar();
      const side = $('.col-side');
      const a = selAdapter();
      if (side && a) side.innerHTML = sideHtml(a);
      return;
    }
    render();
  }

  // ============================================================ render: kabuk
  function render() {
    renderSidebar();
    renderTopbar();
    renderView();
  }

  function navItem(view, icon, label, extra = '') {
    return `<button class="sb-item nav ${S.view === view ? 'active' : ''}" data-act="nav" data-view="${view}" title="${label}">
      <span class="sb-ico plain">${icon}</span><span class="sb-label"><b>${label}</b></span>${extra}</button>`;
  }

  function renderSidebar() {
    const ads = visibleAdapters();
    const favs = S.profiles.filter((p) => p.favorite);
    const hidden = S.adapters.length - ads.length;
    $('#sidebar').innerHTML = `
      <div class="sb-head drag">
        <button class="brand-btn" data-act="about" title="Vela hakkında" aria-label="Vela hakkında">
          <span class="logo"><img src="images/vela-64.png" srcset="images/vela-64.png 1x, images/vela.png 3x" alt="" draggable="false"></span>
          <span class="brand"><b>${WORDMARK}</b><small id="brand-sub">${brandSub()}</small></span></button>
        ${bellHtml()}
      </div>
      <button class="sb-search" data-act="palette" title="Ara (Ctrl+K)">${I.search}<span>Ara veya komut</span><kbd>Ctrl K</kbd></button>
      <div class="sb-scroll">
        <div class="sb-sec sb-sec-row">Bağdaştırıcılar<button class="sb-sec-btn" data-act="prio" title="Ağ önceliği: hangi bağlantı önce kullanılsın?" aria-label="Ağ önceliği">${I.layers}</button></div>
        ${S.loading ? '<div class="sb-skel"></div><div class="sb-skel"></div>' : ads.map((a) => {
          const k = kindOf(a), st = statusOf(a);
          return `<button class="sb-item ${S.view === 'adapter' && S.selIf === a.ifIndex ? 'active' : ''} ${isDirty(a.ifIndex) ? 'has-draft' : ''}" data-act="nav-adapter" data-if="${a.ifIndex}" title="${esc(a.name)}">
            <span class="sb-ico k-${k}">${I[k]}<i class="dot ${st.c}"></i></span>
            <span class="sb-label"><b>${esc(a.name)}</b><small class="${primaryIp(a) && a.status === 'Up' ? 'mono' : ''}">${esc(a.status === 'Up' ? primaryIp(a) || st.t : st.t)}</small></span>
            <span class="draft-dot" title="Kaydedilmemiş değişiklik"></span></button>`;
        }).join('')}
        ${hidden > 0 ? `<button class="sb-more" data-act="toggle-virtual">${hidden} sanal bağdaştırıcıyı göster</button>` : ''}
        ${favs.length ? `<div class="sb-sec">Konumlar</div>${favs.map((p, i) => `
          <button class="sb-item" data-act="quick-apply" data-id="${p.id}" title="${esc(p.name)}${i < 9 ? ` (Ctrl+${i + 1})` : ''}">
            ${pIcon(p, 'sb-ico')}
            <span class="sb-label"><b>${esc(p.name)}</b><small class="${p.mode === 'static' ? 'mono' : ''}">${esc(summary(p))}</small></span>
            ${i < 9 ? `<kbd class="sb-kbd">^${i + 1}</kbd>` : ''}</button>`).join('')}` : ''}
        ${S.favDevs.length ? `<div class="sb-sec sb-sec-row">Cihazlar<button class="sb-sec-btn" data-act="fd-new" title="Favori cihaz ekle" aria-label="Favori cihaz ekle">${I.plus}</button></div>${S.favDevs.map((f) => `
          <button class="sb-item" data-act="fd-use" data-id="${f.id}" title="${esc(f.name)} · ${esc(f.ip)}">
            ${favIcon(f)}
            <span class="sb-label"><b>${esc(f.name)}</b><small class="mono">${esc(f.ip)}</small></span>
            ${favAny(f) ? '<i class="mon-dot c-green" title="Bloğu ekli"></i>' : ''}</button>`).join('')}` : ''}
        <div class="sb-genel"><div class="sb-sec">Ağım</div>
        ${navItem('connection', I.home, 'Ana Sayfa', `<i class="mon-dot c-${MON_STATES[S.mon.state].c}" title="${MON_STATES[S.mon.state].t}"></i>`)}
        ${navItem('wifi', I.wifi, 'Wi-Fi Ağları')}
        ${navItem('devices', I.devices, 'Ağdaki Cihazlar')}
        ${navItem('pingmon', I.activity, 'Ping İzleyici', pmDotHtml())}
        ${navItem('field', I.kit, 'Saha Kiti', ftDotHtml())}
        ${navItem('book', I.book, 'Cihaz Defteri', S.book.list.length ? `<span class="sb-count">${S.book.list.length}</span>` : '')}
        ${navItem('web', I.globe, 'Paneller', `<span class="sb-count" id="sb-web-n">${S.web.tabs.length || ''}</span>`)}
        ${navItem('term', I.terminal, 'Terminal', `<span class="sb-count" id="sb-term-n">${S.term.tabs.length || ''}</span>`)}
        ${navItem('security', I.shield, 'Güvenlik', S.secMem.last && S.secMem.last.score < 60 ? '<i class="mon-dot c-red"></i>' : '')}
        <div class="sb-sec">Vela</div>
        ${navItem('profiles', I.layers, 'Profiller', `<span class="sb-count">${S.profiles.length}</span>`)}
        ${navItem('tools', I.tools, 'Araçlar')}
        ${navItem('history', I.timeline, 'Zaman Çizelgesi')}
        ${navItem('settings', I.sliders, 'Ayarlar')}</div>
      </div>
      ${S.isAdmin ? '' : `<button class="sb-admin" data-act="relaunch-admin" title="Yönetici olarak yeniden başlat">
        <span class="sb-ico plain">${I.lock}</span><span class="sb-label"><b>Yönetici olarak başlat</b></span></button>`}`;
    sbFade();
  }

  // Kenar çubuğu sığmıyorsa altta solma: aşağıda daha fazla öğe olduğunu belli eder
  function sbFadeUpd() {
    const el = $('.sb-scroll');
    if (el) el.classList.toggle('more-below', el.scrollHeight - el.scrollTop - el.clientHeight > 4);
  }
  function sbFade() {
    const el = $('.sb-scroll');
    if (!el) return;
    el.addEventListener('scroll', sbFadeUpd, { passive: true });
    sbFadeUpd();
  }
  window.addEventListener('resize', sbFadeUpd);

  function viewTitle() {
    if (S.view === 'adapter') { const a = selAdapter(); return a ? a.name : 'Vela'; }
    return { profiles: 'Profiller', connection: 'Ana Sayfa', traffic: 'Ana Sayfa', security: 'Güvenlik', devices: 'Ağdaki Cihazlar', pingmon: 'Ping İzleyici', field: 'Saha Kiti', book: 'Cihaz Defteri', web: 'Paneller', term: 'Terminal', wifi: 'Wi-Fi Ağları', tools: 'Araçlar', history: 'Zaman Çizelgesi', settings: 'Ayarlar' }[S.view] || 'Vela';
  }

  function renderTopbar() {
    $('#topbar').innerHTML = `<button class="btn icon ghost hamburger" data-act="drawer" title="Menü">${I.menu}</button><div class="tb-title">${esc(viewTitle())}</div>`;
  }

  function renderView() {
    const v = $('#view');
    const html = { adapter: viewAdapter, profiles: viewProfiles, connection: viewConnection, traffic: viewConnection, security: viewSecurity, devices: viewDevices, pingmon: viewPingmon, field: viewField, book: viewBook, web: viewWeb, term: viewTerm, wifi: viewWifi, tools: viewTools, history: viewHistory, settings: viewSettings }[S.view]();
    v.innerHTML = html;
    v.classList.toggle('wide', !['adapter', 'history'].includes(S.view));
    v.classList.toggle('fit', ['connection', 'wifi', 'tools'].includes(S.view));
    v.classList.remove('enter');
    void v.offsetWidth;
    v.classList.add('enter');
    renderActionBar();
    if (S.view === 'adapter') { updateEditorMeta('main'); v6Load(selAdapter()); }
    if (S.view === 'wifi' && S.wifi.tab === 'signal') requestAnimationFrame(layoutChanLabels);
    if (S.view === 'pingmon') requestAnimationFrame(pmDrawAll);
    if (S.view === 'field' && S.ft.tool === 'report') requestAnimationFrame(ftA4Fit);
    if (S.view === 'web') { webShownKey = ''; requestAnimationFrame(webSync); }
    if (S.view === 'term') requestAnimationFrame(termMount);
  }

  function setView(view) {
    if (view === 'traffic') view = 'connection';
    if (S.view === view && view !== 'adapter') return;
    S.view = view;
    $('#app').classList.remove('drawer');
    $('#scroll').scrollTop = 0;
    $('#main').classList.remove('scrolled');
    render();
    if (view === 'devices' && !S.scan.busy) { const a = scanTarget(); if (a && (!S.scan.res || S.scan.res.ifIndex !== a.ifIndex)) runScan(); }
    if (view === 'wifi' && !S.wifi.list) loadWifi();
    if (view === 'settings' && S.startup === null) loadStartup();
    if (view === 'connection') { clearTimeout(S.mon.timer); S.mon.timer = setTimeout(monTick, 300); loadTrafficHist(); S.traf.histT = Date.now(); loadApps(true); }
    if (view === 'security') { secRefresh(); loadApps(true); }
    if (view === 'wifi' && S.wifi.tab === 'signal') { pollSignal(); if (!S.wsig.nets) loadNets(true); }
    if (view === 'wifi' && S.wifi.tab === 'saved') wfWarm();
  }

  // ============================================================ düzenleyici
  function seg(ctx, key, options, value) {
    const idx = Math.max(0, options.findIndex((o) => o[0] === value));
    return `<div class="seg" style="--n:${options.length};--i:${idx}" role="tablist">
      ${options.map(([v, l], i) => `<button class="${i === idx ? 'on' : ''}" role="tab" data-act="seg" data-ctx="${ctx}" data-key="${key}" data-val="${v}">${l}</button>`).join('')}</div>`;
  }

  function editorHtml(ctx, d, a) {
    return `<div class="editor" data-editor="${ctx}">
      <section class="group">
        <div class="group-head"><h3>IP Adresi</h3><span class="sub">Bu bilgisayarın ağdaki adresi</span></div>
        <div class="card pad">
          ${seg(ctx, 'mode', [['dhcp', 'Otomatik (DHCP)'], ['static', 'Elle']], d.mode)}
          <div class="part" data-part="ip">${ipPartHtml(ctx, d, a)}</div>
        </div>
      </section>
      <div class="part" data-part="gw">${gwPartHtml(ctx, d)}</div>
      <section class="group">
        <div class="group-head"><h3>DNS Sunucuları</h3><span class="sub">Alan adlarını IP adresine çevirir</span></div>
        <div class="card pad">
          ${seg(ctx, 'dnsMode', [['auto', 'Otomatik'], ['manual', 'Özel']], d.dnsMode)}
          <div class="part" data-part="dns">${dnsPartHtml(ctx, d, a)}</div>
        </div>
      </section>
    </div>`;
  }

  function ipPartHtml(ctx, d, a) {
    if (d.mode === 'dhcp') {
      const cur = a ? realIps(a) : [];
      return `<div class="explain">
        <span class="ex-ico">${I.bolt}</span>
        <div><b>Ayarları ağdaki yönlendirici belirler.</b>
        <p>IP adresi, alt ağ maskesi ve ağ geçidi DHCP sunucusundan otomatik alınır. Evde ve çoğu ofiste en kolay seçenek budur.</p>
        ${a && a.dhcp && cur.length ? `<p class="soft mono">Şu an alınan: ${cur.map((x) => esc(fmtCidr(x))).join(', ')}</p>` : ''}</div></div>`;
    }
    return `<div class="ip-list">${d.ips.map((r, i) => `
      <div class="ip-row" data-row="${i}">
        ${i === 0 ? '<div class="ip-idx primary" title="Birincil adres">1</div>' : `<button class="ip-idx mk" data-act="ip-primary" data-ctx="${ctx}" data-i="${i}" title="Birincil yap" aria-label="${i + 1}. adresi birincil yap"><span>${i + 1}</span>${I.star}</button>`}
        <label class="fld"><span>${i === 0 ? 'Birincil IP adresi' : `${i + 1}. IP adresi`}</span>
          <input class="mono" data-ctx="${ctx}" data-k="ip" data-i="${i}" value="${esc(r.ip)}" placeholder="192.168.1.${i ? 50 + i : 50}" autocomplete="off" spellcheck="false"></label>
        <label class="fld"><span>Alt ağ maskesi</span>
          <span class="mask-wrap"><input class="mono" data-ctx="${ctx}" data-k="mask" data-i="${i}" value="${esc(r.mask)}" placeholder="255.255.255.0" autocomplete="off" spellcheck="false">
          <button class="prefix-pill" data-act="mask-menu" data-ctx="${ctx}" data-i="${i}" title="Sık kullanılan maskeler" tabindex="-1"><b data-pfx="${i}">/24</b>${I.chevronDown}</button></span></label>
        <button class="icon-btn subtle rm" data-act="ip-remove" data-ctx="${ctx}" data-i="${i}" title="Bu adresi kaldır" ${d.ips.length === 1 ? 'disabled' : ''}>${I.minus}</button>
        <div class="ip-meta"><span class="err" data-err="ip${i}"></span><span class="err" data-err="mask${i}"></span><span class="hint" data-hint="${i}"></span></div>
      </div>`).join('')}</div>
      ${d.ips.length > 1 ? `<p class="note ip-prim-note">${I.info}<span>Birincil adres listede ve taramada öne çıkar. Başka bir adresi birincil yapmak için numarasına tıkla. Windows her cihaza kendi bloğundaki adresle ulaşır.</span></p>` : ''}
      ${d.ips.length < MAX_IPS ? `<button class="add-row" data-act="ip-add" data-ctx="${ctx}"><span class="plus">${I.plus}</span><span>IP adresi ekle</span><small>Aynı karta 2., 3., 4. adresi tanımla</small></button>` : ''}
      <p class="tip">${I.sparkle}<span>İpucu: <span class="mono">192.168.1.50/24</span> yazıp yapıştırabilirsin, maske kendiliğinden dolar.${ctx === 'main' ? ' <button class="link" data-act="nav" data-view="devices">Ağdaki boş IP\'leri bul →</button>' : ''}</span></p>`;
  }

  function gwPartHtml(ctx, d) {
    if (d.mode !== 'static') return '';
    const metricOpen = String(d.metric || '').trim() !== '';
    return `<section class="group">
      <div class="group-head"><h3>Ağ Geçidi</h3><span class="sub">İnternete çıkış kapısı: genelde modem / router</span></div>
      <div class="card pad">
        <label class="fld"><span>Varsayılan ağ geçidi</span>
          <input class="mono" data-ctx="${ctx}" data-k="gateway" value="${esc(d.gateway)}" placeholder="Boş bırakılabilir (yalnızca yerel ağ)" autocomplete="off" spellcheck="false"></label>
        <div class="suggest" data-suggest hidden><button class="chip accent" data-act="gw-suggest" data-ctx="${ctx}">${I.sparkle}<span><b></b> kullan</span></button></div>
        <span class="err" data-err="gateway"></span>
        <details class="adv" ${metricOpen ? 'open' : ''}><summary>${I.chevron}Gelişmiş</summary>
          <label class="fld narrow"><span>Rota metriği</span><input class="mono" data-ctx="${ctx}" data-k="metric" value="${esc(d.metric)}" placeholder="Otomatik" autocomplete="off"></label>
          <span class="err" data-err="metric"></span>
          <p class="note">Birden fazla bağlantın varsa (ör. Wi-Fi + kablo), metriği düşük olan internet için tercih edilir.</p>
        </details>
      </div></section>`;
  }

  function dnsPartHtml(ctx, d, a) {
    if (d.dnsMode === 'auto') {
      return `<div class="explain"><span class="ex-ico">${I.globe}</span><div><b>DNS sunucuları ağdan alınır.</b>
        ${a && a.dns.length ? `<p class="soft mono">Şu an: ${a.dns.map(esc).join(', ')}</p>` : '<p>Genellikle modem veya internet sağlayıcısının DNS\'i kullanılır.</p>'}</div></div>`;
    }
    return `<div class="chips">${DNS_PRESETS.map((p, i) => `<button class="chip" data-act="dns-preset" data-ctx="${ctx}" data-preset="${i}">${p.name}<small class="mono">${p.s[0]}</small></button>`).join('')}</div>
      <div class="dns-list">${d.dns.map((x, i) => `
        <div class="dns-row">
          <label class="fld"><span>${i === 0 ? 'Tercih edilen DNS' : i === 1 ? 'Alternatif DNS' : `${i + 1}. DNS`}</span>
            <input class="mono" data-ctx="${ctx}" data-k="dns" data-i="${i}" value="${esc(x)}" placeholder="${i === 0 ? '1.1.1.1' : i === 1 ? '1.0.0.1' : 'İsteğe bağlı'}" autocomplete="off" spellcheck="false"></label>
          <button class="icon-btn subtle rm" data-act="dns-remove" data-ctx="${ctx}" data-i="${i}" title="Kaldır" ${d.dns.length <= 1 ? 'disabled' : ''}>${I.minus}</button>
          <span class="err" data-err="dns${i}"></span>
        </div>`).join('')}</div>
      ${d.dns.length < 4 ? `<button class="add-row" data-act="dns-add" data-ctx="${ctx}"><span class="plus">${I.plus}</span><span>DNS sunucusu ekle</span></button>` : ''}`;
  }

  function getDraft(ctx) { return ctx === 'profile' ? S.pdraft && S.pdraft.cfg : S.drafts[S.selIf]; }
  function editorAdapter(ctx) { return ctx === 'main' ? selAdapter() : null; }

  function rerenderParts(ctx, parts = ['ip', 'gw', 'dns']) {
    const root = $(`[data-editor="${ctx}"]`);
    if (!root) return;
    const d = getDraft(ctx);
    const a = editorAdapter(ctx);
    const fn = { ip: ipPartHtml, gw: (c, dd) => gwPartHtml(c, dd), dns: dnsPartHtml };
    for (const p of parts) {
      const el = $(`[data-part="${p}"]`, root);
      if (!el) continue;
      el.innerHTML = fn[p](ctx, d, a);
      el.classList.remove('fade');
      void el.offsetWidth;
      el.classList.add('fade');
    }
    updateEditorMeta(ctx);
  }

  function inputFor(root, k) {
    const m = k.match(/^(ip|mask|dns)(\d+)$/);
    if (m) return $(`[data-k="${m[1]}"][data-i="${m[2]}"]`, root);
    return $(`[data-k="${k}"]`, root);
  }

  function hintHtml(inf) {
    return `<span class="tag ${inf.cls}">${CLS_LABEL[inf.cls] || ''}</span>Ağ <b class="mono">${inf.network}/${inf.prefix}</b> · ${nf.format(inf.hosts)} adres · <span class="mono">${inf.first} – ${inf.last}</span>`;
  }

  function updateEditorMeta(ctx) {
    const root = $(`[data-editor="${ctx}"]`);
    const d = getDraft(ctx);
    if (!root || !d) return null;
    const v = validate(d);
    const showAll = !!S.showAll[ctx];
    $$('[data-err]', root).forEach((el) => {
      const k = el.dataset.err;
      const inp = inputFor(root, k);
      const msg = v.e[k];
      const show = !!msg && (showAll || (inp && inp.value.trim() !== ''));
      el.textContent = show ? msg : '';
      el.classList.remove('warn');
      if (inp) inp.classList.toggle('invalid', show);
    });
    for (const w of v.w) {
      const el = $(`[data-err="${w.k}"]`, root);
      if (el && !el.textContent) { el.textContent = w.m; el.classList.add('warn'); }
    }
    if (d.mode === 'static') {
      d.ips.forEach((r, i) => {
        const p = C.parseSubnet(r.mask);
        const pill = $(`[data-pfx="${i}"]`, root);
        if (pill) pill.textContent = p !== null ? `/${p}` : '/?';
        const h = $(`[data-hint="${i}"]`, root);
        if (h) {
          const ok = C.parseIP(r.ip.trim()) !== null && p !== null && !v.e['ip' + i] && !v.e['mask' + i];
          h.innerHTML = ok ? hintHtml(C.info(r.ip.trim(), p)) : '';
        }
      });
    }
    const sg = $('[data-suggest]', root);
    if (sg) {
      const s = gwSuggestion(d);
      sg.hidden = !s;
      if (s) $('b', sg).textContent = s;
    }
    $$('[data-preset]', root).forEach((b) => {
      const p = DNS_PRESETS[+b.dataset.preset];
      b.classList.toggle('on', (d.dns[0] || '').trim() === p.s[0] && (d.dns[1] || '').trim() === p.s[1]);
    });
    if (ctx === 'main') updateActionBar(v);
    return v;
  }

  function onEditorInput(el) {
    const ctx = el.dataset.ctx;
    const k = el.dataset.k;
    if (k === 'pname') {
      S.pdraft.name = el.value; el.classList.remove('invalid');
      // Simge elle seçilmediyse yazılan ada göre önerilir (Ev → ev, Kafe → fincan…)
      if (S.pdraft.iconAuto) { const g = PI.guessFor(el.value, S.pdraft.cfg && S.pdraft.cfg.mode); if (g !== S.pdraft.icon) { S.pdraft.icon = g; peIconSync(); } }
      return;
    }
    const d = getDraft(ctx);
    if (!d) return;
    const i = Number(el.dataset.i);
    // Türkçe klavyede numpad "," üretir: noktaya çevir. Yalnızca rakam, nokta, eğik çizgi.
    if (['ip', 'mask', 'gateway', 'dns'].includes(k)) {
      const pos = el.selectionStart;
      const cleaned = el.value.replace(/,/g, '.').replace(/[^\d./]/g, '');
      if (cleaned !== el.value) { el.value = cleaned; try { el.setSelectionRange(pos, pos); } catch (_) {} }
    }
    if (k === 'metric') { el.value = el.value.replace(/\D/g, '').slice(0, 4); d.metric = el.value; }
    else if (k === 'ip') {
      const m = el.value.match(/^\s*([\d.]+)\s*\/\s*(\d{1,2})\s*$/);
      if (m && +m[2] >= 1 && +m[2] <= 32) {
        d.ips[i].ip = m[1];
        d.ips[i].mask = C.maskText(+m[2]);
        el.value = m[1];
        const mk = $(`[data-k="mask"][data-i="${i}"]`, el.closest('.editor'));
        if (mk) mk.value = d.ips[i].mask;
      } else d.ips[i].ip = el.value.trim();
    } else if (k === 'mask') d.ips[i].mask = el.value.trim();
    else if (k === 'gateway') d.gateway = el.value.trim();
    else if (k === 'dns') d.dns[i] = el.value.trim();
    updateEditorMeta(ctx);
    if (ctx === 'main') { const sb = $(`.sb-item[data-if="${S.selIf}"]`); if (sb) sb.classList.toggle('has-draft', isDirty()); }
  }

  function onEditorBlur(el) {
    const ctx = el.dataset.ctx;
    const d = getDraft(ctx);
    if (!d || el.dataset.k !== 'ip') return;
    const i = Number(el.dataset.i);
    const r = d.ips[i];
    // Maske boşsa en yaygın değeri öner
    if (r && C.parseIP(r.ip) !== null && !r.mask) {
      r.mask = '255.255.255.0';
      const mk = $(`[data-k="mask"][data-i="${i}"]`, el.closest('.editor'));
      if (mk) mk.value = r.mask;
      updateEditorMeta(ctx);
    }
  }

  // ============================================================ görünüm: bağdaştırıcı
  function viewAdapter() {
    if (S.loading) return skeletonHtml();
    const a = selAdapter();
    if (!a) return emptyHtml(ILL.unplugged, 'Ağ bağdaştırıcısı bulunamadı', 'Bilgisayarda IPv4 kullanan bir ağ kartı görünmüyor.', '<button class="btn primary" data-act="refresh">Yeniden tara</button>');
    const st = statusOf(a);
    const k = kindOf(a);
    return `
      <div class="hero">
        <div class="hero-icon k-${k}">${I[k]}</div>
        <div class="hero-text">
          <h1>${esc(a.name)}</h1>
          <p>${esc(a.desc)}</p>
          <div class="pills">
            <span class="pill st-${st.c}"><i></i>${st.t}</span>
            ${a.ssid ? `<span class="pill">${I.wifi}${esc(a.ssid)}</span>` : ''}
            ${a.status === 'Up' && a.speed ? `<span class="pill">${esc(a.speed)}</span>` : ''}
            <span class="pill">${a.dhcp ? 'DHCP' : 'Statik IP'}</span>
          </div>
        </div>
        <div class="hero-actions">
          <button class="btn icon" data-act="refresh" title="Yenile (Ctrl+R)">${I.refresh}</button>
          <button class="btn icon" data-act="copy-cfg" title="Yapılandırmayı panoya kopyala">${I.copy}</button>
          <button class="btn icon" data-act="adapter-menu" title="Diğer işlemler">${I.more}</button>
        </div>
      </div>
      ${a.ipv4 ? '' : `<div class="banner warn">${I.alert}<span>Bu bağdaştırıcıda IPv4 devre dışı. Ayarlar uygulanamaz.</span></div>`}
      <div class="cols">
        <div class="col-main">${editorHtml('main', S.drafts[a.ifIndex], a)}</div>
        <div class="col-side">${sideHtml(a)}</div>
      </div>`;
  }

  function row(label, value, opts = {}) {
    return `<div class="kv ${opts.copy ? 'copyable' : ''}" ${opts.copy ? `data-act="copy" data-text="${esc(opts.copy)}" title="Kopyalamak için tıkla"` : ''}>
      <span class="k">${label}</span><span class="v ${opts.mono ? 'mono' : ''}">${value}</span></div>`;
  }

  function sideHtml(a) {
    const ips = a.ips;
    const gw = a.gateways.filter((g) => g.gw && g.gw !== '0.0.0.0');
    const originLabel = (o) => ({ Dhcp: 'DHCP', Manual: 'Elle', WellKnown: 'APIPA' }[o] || o);
    const favs = [...S.profiles].sort((x, y) => (y.favorite - x.favorite) || ((y.lastUsed || 0) - (x.lastUsed || 0))).slice(0, 6);
    return `
      <section class="group">
        <div class="group-head"><h3>Şu Anki Durum</h3></div>
        <div class="card list">
          ${ips.length ? ips.map((x, i) => row(i === 0 ? 'IP adresi' : `${i + 1}. IP`, `${esc(fmtCidr(x))}<em class="badge o-${esc(lower(x.origin))}">${esc(originLabel(x.origin))}</em>`, { mono: true, copy: x.ip })).join('') : row('IP adresi', '<span class="soft">Yok</span>')}
          ${ips[0] ? row('Alt ağ maskesi', esc(C.maskText(ips[0].prefix)), { mono: true }) : ''}
          ${row('Ağ geçidi', gw.length ? gw.map((g) => esc(g.gw)).join(', ') : '<span class="soft">Yok</span>', { mono: true, copy: gw[0] ? gw[0].gw : '' })}
          ${row(`DNS <em class="badge">${a.staticDns ? 'Özel' : 'Otomatik'}</em>`, a.dns.length ? a.dns.map(esc).join('<br>') : '<span class="soft">Yok</span>', { mono: true, copy: a.dns.join(', ') })}
          ${row('MAC adresi', esc(a.mac || '—'), { mono: true, copy: a.mac })}
          ${a.mtu ? row('MTU · Metrik', `${a.mtu} · ${a.ifMetric} <button class="link" data-act="prio">Öncelik</button>`, { mono: true }) : ''}
        </div>
      </section>
      <section class="group" id="v6-sec">${v6Html(a)}</section>
      <section class="group">
        <div class="group-head"><h3>Hızlı Profiller</h3><button class="link" data-act="nav" data-view="profiles">Tümü</button></div>
        <div class="card list">
          ${favs.length ? favs.map((p) => `
            <button class="qp" data-act="quick-apply" data-id="${p.id}" data-target="${a.ifIndex}">
              ${pIcon(p, 'qp-emoji')}
              <span class="qp-text"><b>${esc(p.name)}</b><small class="${p.mode === 'static' ? 'mono' : ''}">${esc(summary(p))}</small></span>
              <span class="qp-go">${I.chevron}</span></button>`).join('') : '<p class="empty-mini">Henüz profil yok.</p>'}
          <button class="qp add" data-act="save-profile"><span class="qp-emoji plus">${I.plus}</span><span class="qp-text"><b>Bu ayarları profil olarak kaydet</b></span></button>
        </div>
      </section>`;
  }

  function renderActionBar() {
    const slot = $('#actionbar-slot');
    if (S.view !== 'adapter' || S.loading || !selAdapter()) { slot.innerHTML = ''; return; }
    slot.innerHTML = `<div class="actionbar" id="actionbar">
      <div class="ab-status" id="ab-status"></div>
      <div class="ab-btns">
        <button class="btn ghost" data-act="revert" id="ab-revert" title="Değişiklikleri at">${I.undo}<span class="lbl">Vazgeç</span></button>
        <button class="btn" data-act="save-profile" title="Profil olarak kaydet (Ctrl+S)">${I.star}<span class="lbl">Profil kaydet</span></button>
        <button class="btn primary" data-act="apply" id="ab-apply" title="Uygula (Ctrl+Enter)">${I.check}<span>Uygula</span></button>
      </div></div>`;
  }

  function updateActionBar(v) {
    const bar = $('#actionbar');
    if (!bar) return;
    const dirty = isDirty();
    bar.classList.toggle('dirty', dirty);
    let html;
    if (!dirty) html = `<i class="st ok">${I.check}</i><span>Bu yapılandırma şu anda etkin</span>`;
    else if (v && !v.ok && S.showAll.main) html = `<i class="st bad">${I.alert}</i><span>${v.count} alanı düzeltmelisin</span>`;
    else html = '<i class="st mod"></i><span>Uygulanmamış değişiklikler var</span>';
    $('#ab-status').innerHTML = html;
    $('#ab-apply').disabled = !dirty;
    $('#ab-revert').hidden = !dirty;
  }

  function skeletonHtml() {
    return `<div class="hero"><div class="hero-icon skel"></div><div class="hero-text"><div class="skel-line w40"></div><div class="skel-line w60"></div></div></div>
      <div class="cols"><div class="col-main"><div class="card skel-card"></div><div class="card skel-card"></div></div><div class="col-side"><div class="card skel-card tall"></div></div></div>`;
  }

  function emptyHtml(art, title, text, actions = '') {
    const isIll = art.startsWith('<svg viewBox="0 0 180 132"');
    return `<div class="empty">${isIll ? `<div class="empty-ill">${art}</div>` : `<div class="empty-ico">${art}</div>`}<h2>${title}</h2><p>${text}</p><div class="empty-actions">${actions}</div></div>`;
  }

  // ============================================================ görünüm: profiller
  function profileLines(p) {
    if (p.mode === 'dhcp') return ['IP: Otomatik (DHCP)', p.dnsMode === 'manual' ? `DNS: ${p.dns.join(', ')}` : 'DNS: Otomatik'];
    const lines = p.ips.slice(0, 3).map((x, i) => `${i === 0 ? 'IP' : '+'}: ${fmtCidr(x)}`);
    if (p.ips.length > 3) lines.push(`+ ${p.ips.length - 3} adres daha`);
    lines.push(`Ağ geçidi: ${p.gateway || '—'}`);
    lines.push(`DNS: ${p.dnsMode === 'manual' ? p.dns.join(', ') : 'Otomatik'}`);
    return lines;
  }

  function viewProfiles() {
    const ps = S.profiles;
    const head = `<div class="page-head">
      <div><h1>Profiller</h1><p>Sık kullandığın ağ ayarlarını kaydet, tek tıkla geçiş yap.</p></div>
      <div class="page-actions">
        <button class="btn" data-act="import-profiles">${I.download}<span class="lbl">İçe aktar</span></button>
        <button class="btn" data-act="export-profiles" ${ps.length ? '' : 'disabled'}>${I.upload}<span class="lbl">Dışa aktar</span></button>
        <button class="btn primary" data-act="new-profile">${I.plus}<span>Yeni profil</span></button>
      </div></div>`;
    if (!ps.length) return head + emptyHtml(ILL.profiles, 'Henüz profil yok', 'Ofis, ev, laboratuvar ya da modem kurulumu gibi ayarlarını profil olarak kaydet. Sonra tek tıkla, tepsi menüsünden ya da Ctrl+1…9 ile uygula.', `<button class="btn primary" data-act="new-profile">${I.plus}<span>İlk profilini oluştur</span></button>`);
    return head + `<div class="pgrid">${ps.map((p) => `
      <article class="pcard" style="--c:${COLORS[p.color] || COLORS.blue}">
        <div class="pcard-top">
          ${pIcon(p, 'pemoji')}
          <div class="pcard-tools">
            <button class="icon-btn star ${p.favorite ? 'on' : ''}" data-act="toggle-fav" data-id="${p.id}" title="${p.favorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}">${I.star}</button>
            <button class="icon-btn subtle" data-act="profile-menu" data-id="${p.id}" title="Diğer">${I.more}</button>
          </div>
        </div>
        <h3>${esc(p.name)}</h3>
        <ul class="plines ${p.mode === 'static' ? 'mono' : ''}">${profileLines(p).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
        ${p.autoSsid ? `<div class="auto-line">${I.bolt}<span>“${esc(p.autoSsid)}” ağında otomatik</span></div>` : ''}
        <div class="pcard-foot">
          <span class="soft">${p.lastUsed ? `Son kullanım ${relTime(p.lastUsed)}` : 'Hiç kullanılmadı'}</span>
          <button class="btn primary sm" data-act="quick-apply" data-id="${p.id}">Uygula</button>
        </div>
      </article>`).join('')}
      <button class="pcard new" data-act="new-profile"><span class="plus">${I.plus}</span><b>Yeni profil</b><small>Sıfırdan ya da mevcut ayarlardan</small></button>
    </div>`;
  }

  function openProfileEditor(p, cfg) {
    const a = selAdapter();
    S.pdraft = {
      id: p ? p.id : null,
      name: p ? p.name : '',
      icon: p ? PI.of(p) : PI.guessFor('', cfg && cfg.mode),
      iconAuto: !p, // kullanıcı simge seçene kadar addan tahmin edilir
      color: p ? p.color : 'blue',
      favorite: p ? !!p.favorite : true,
      adapterHint: p ? p.adapterHint || '' : a ? a.name : '',
      autoSsid: p ? p.autoSsid || '' : '',
      cfg: cfgToDraft(p || cfg || { mode: 'static', ips: [], dnsMode: 'auto', dns: [] }),
    };
    S.showAll.profile = false;
    renderProfileSheet(false);
  }

  function renderProfileSheet(keep = true) {
    const pd = S.pdraft;
    sheet(`
      <div class="sheet-head"><h2>${pd.id ? 'Profili düzenle' : 'Yeni profil'}</h2><button class="icon-btn subtle" data-act="sheet-close" title="Kapat (Esc)">${I.x}</button></div>
      <div class="sheet-body">
        <div class="pe-id">
          ${pIcon(pd, 'pe-avatar')}
          <div class="pe-fields">
            <label class="fld"><span>Profil adı</span><input data-k="pname" value="${esc(pd.name)}" placeholder="ör. Ofis, Laboratuvar, Modem kurulumu" maxlength="40"></label>
            <div class="swatches">${Object.entries(COLORS).map(([k, c]) => `<button class="sw ${pd.color === k ? 'on' : ''}" style="--c:${c}" data-act="pe-color" data-color="${k}" title="${k}"></button>`).join('')}</div>
          </div>
        </div>
        <div class="icon-picker" role="radiogroup" aria-label="Profil simgesi" style="--c:${COLORS[pd.color] || COLORS.blue}">${PI.groups.map(([g, gl]) => `<div class="ip-group"><span class="ip-h">${gl}</span><div class="ip-grid">${Object.entries(PI.list).filter(([, v]) => v.g === g).map(([k, v]) => `<button class="ip ${pd.icon === k ? 'on' : ''}" data-act="pe-icon" data-icon="${k}" role="radio" aria-checked="${pd.icon === k}" title="${v.t}" aria-label="${v.t}">${PI.svg(k)}</button>`).join('')}</div></div>`).join('')}</div>
        ${editorHtml('profile', pd.cfg, null)}
        <div class="card list">
          <label class="toggle-row"><span><b>Favorilere ekle</b><small>Kenar çubuğunda, tepsi menüsünde ve Ctrl+1…9 kısayollarında görünür</small></span>
            <input type="checkbox" class="switch" data-act="pe-fav" ${pd.favorite ? 'checked' : ''}></label>
          <div class="toggle-row"><span><b>Wi-Fi'ye göre otomatik uygula</b><small>Seçtiğin ağa bağlandığında bu profil kendiliğinden uygulanır</small></span>
            <button class="select-btn" data-act="pe-auto">${I.wifi}<span>${esc(pd.autoSsid || 'Kapalı')}</span>${I.chevronDown}</button></div>
        </div>
      </div>
      <div class="sheet-foot">
        <button class="btn" data-act="sheet-close">Vazgeç</button>
        <button class="btn primary" data-act="profile-save" data-primary>${I.check}<span>${pd.id ? 'Kaydet' : 'Profili oluştur'}</span></button>
      </div>`, { cls: 'wide', keepScroll: keep, focus: keep ? null : '[data-k="pname"]' });
    updateEditorMeta('profile');
  }

  // Düzenleyicide önizleme karosu ve seçili simgeyi eşitle (yeniden çizmeden: yazarken odak kaybolmasın)
  function peIconSync() {
    const pd = S.pdraft;
    const av = $('.pe-avatar');
    if (av) { av.style.setProperty('--c', COLORS[pd.color] || COLORS.blue); av.innerHTML = PI.svg(pd.icon); av.classList.remove('bump'); void av.offsetWidth; av.classList.add('bump'); }
    $$('.ip').forEach((b) => { const on = b.dataset.icon === pd.icon; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    const pk = $('.icon-picker'); if (pk) pk.style.setProperty('--c', COLORS[pd.color] || COLORS.blue);
  }

  function saveProfileFromSheet() {
    const pd = S.pdraft;
    if (!pd) return;
    const name = pd.name.trim();
    const v = validate(pd.cfg);
    if (!name) { const n = $('[data-k="pname"]'); n.classList.add('invalid'); n.focus(); toast('Profile bir ad ver', 'err'); return; }
    if (!v.ok) { S.showAll.profile = true; updateEditorMeta('profile'); toast('Bazı alanlar hatalı', 'err'); return; }
    const cfg = draftToCfg(pd.cfg);
    const old = S.profiles.find((x) => x.id === pd.id);
    const p = { ...(old || {}), id: pd.id || uid(), name, icon: pd.icon, color: pd.color, favorite: pd.favorite, adapterHint: pd.adapterHint, autoSsid: pd.autoSsid || '', ...cfg, created: old ? old.created : Date.now() };
    // Aynı ağ yalnızca tek profile bağlı olabilir
    if (p.autoSsid) S.profiles.forEach((x) => { if (x.id !== p.id && x.autoSsid && looseSsid(x.autoSsid) === looseSsid(p.autoSsid)) x.autoSsid = ''; });
    if (old) S.profiles = S.profiles.map((x) => (x.id === p.id ? p : x));
    else S.profiles.push(p);
    saveProfiles();
    closeSheet();
    render();
    toast(`“${name}” ${old ? 'güncellendi' : 'kaydedildi'}`, 'ok');
  }

  // ============================================================ hızlı uygulama (profil → bağdaştırıcı)
  function quickApplySheet(p, targetIf) {
    const ads = visibleAdapters().filter((a) => a.ipv4);
    if (!ads.length) { toast('Uygulanabilecek bağdaştırıcı yok', 'err'); return; }
    const hint = S.adapters.find((a) => a.name === p.adapterHint);
    S.qa = { id: p.id, target: targetIf || (hint && hint.ipv4 ? hint.ifIndex : null) || S.selIf || ads[0].ifIndex };
    if (p.mode === 'static') S.qa.devs = S.favDevs.filter((f) => f.loc === p.id).map((f) => f.id);
    renderQuickApply();
  }

  function renderQuickApply() {
    const p = S.profiles.find((x) => x.id === S.qa.id);
    if (!p) return closeSheet();
    const ads = visibleAdapters().filter((a) => a.ipv4);
    const t = adapterById(S.qa.target);
    const now = t ? adapterToConfig(t) : null;
    sheet(`
      <div class="sheet-head center">
        ${pIcon(p, 'qa-emoji')}
        <h2>“${esc(p.name)}” uygulansın mı?</h2>
        <p class="mono">${esc(summary(p))}</p>
      </div>
      <div class="sheet-body">
        <div class="pick-title">Hangi bağdaştırıcıya?</div>
        <div class="pick-list">${ads.map((a) => `
          <button class="pick ${a.ifIndex === S.qa.target ? 'on' : ''}" data-act="qa-pick" data-if="${a.ifIndex}">
            <span class="sb-ico k-${kindOf(a)}">${I[kindOf(a)]}<i class="dot ${statusOf(a).c}"></i></span>
            <span class="pick-text"><b>${esc(a.name)}</b><small class="mono">${esc(primaryIp(a) || statusOf(a).t)}</small></span>
            <span class="radio"></span></button>`).join('')}</div>
        ${now ? `<div class="diff">
          <div><span class="soft">Şu an</span><b class="mono">${esc(summary(now))}</b></div>
          <span class="arrow">${I.chevron}</span>
          <div><span class="soft">Sonra</span><b class="mono">${esc(summary(t ? qaWithDevs(p, { ...p, ips: p.ips || [] }, t) : p))}</b></div></div>` : ''}
        ${qaDevsHtml(p)}
      </div>
      <div class="sheet-foot">
        <button class="btn" data-act="sheet-close">Vazgeç</button>
        <button class="btn primary" data-act="qa-go" data-primary>${I.check}<span>Uygula</span></button>
      </div>`, { cls: 'narrow', keepScroll: true });
  }

  async function quickApplyGo() {
    const p = S.profiles.find((x) => x.id === S.qa.id);
    const a = adapterById(S.qa.target);
    if (!p || !a) return;
    const cfg = qaWithDevs(p, { mode: p.mode, ips: p.ips || [], gateway: p.gateway || '', metric: p.metric || '', dnsMode: p.dnsMode, dns: p.dns || [] }, a);
    const nDev = cfg.ips.length - (p.ips || []).length;
    const ok = await applyFlow(a, cfg, nDev > 0 ? `${p.name} + ${nDev} cihaz bloğu` : p.name);
    if (ok) {
      p.lastUsed = Date.now();
      p.adapterHint = a.name;
      saveProfiles();
      if (S.view !== 'adapter' || S.selIf !== a.ifIndex) { S.selIf = a.ifIndex; S.view = 'adapter'; }
      render();
    }
  }

  // ============================================================ uygulama akışı
  function adminSheet() {
    sheet(`<div class="sheet-head center"><div class="big-ico orange">${I.lock}</div>
      <h2>Yönetici izni gerekli</h2>
      <p>Windows, ağ ayarlarının yalnızca yönetici yetkisiyle değiştirilmesine izin verir. Vela'yı yönetici olarak yeniden başlatalım mı?</p>
      <p class="soft small">Kaydedilmemiş form değişikliklerin kaybolur, profillerin korunur.</p></div>
      <div class="sheet-foot"><button class="btn" data-act="sheet-close">Vazgeç</button>
      <button class="btn primary" data-act="relaunch-admin" data-primary>${I.shield}<span>Yönetici olarak başlat</span></button></div>`, { cls: 'narrow' });
  }

  const STEP_ICO = { wait: '', run: '<span class="spinner"></span>', ok: I.check, fail: I.x, skip: I.minus, warn: I.alert };
  function setStep(key, state, note = '') {
    const el = $(`.step[data-step="${key}"]`);
    if (!el) return;
    el.className = `step ${state}`;
    $('.st-ico', el).innerHTML = STEP_ICO[state] || '';
    $('small', el).textContent = note;
  }

  function flowAsk(html, okLabel) {
    return new Promise((resolve) => {
      const foot = $('#flow-foot');
      const box = $('#flow-ask');
      box.innerHTML = `<div class="banner warn">${I.alert}<span>${html}</span></div>`;
      foot.innerHTML = `<button class="btn" data-act="flow-answer" data-v="0">Vazgeç</button><button class="btn danger" data-act="flow-answer" data-v="1">${okLabel}</button>`;
      S.flowAnswer = (v) => { S.flowAnswer = null; box.innerHTML = ''; foot.innerHTML = ''; resolve(v); };
    });
  }

  async function applyFlow(a, cfg, label = 'Elle yapılandırma') {
    if (!S.isAdmin) { adminSheet(); return false; }
    const before = adapterToConfig(a);
    const needConflict = cfg.mode === 'static' && S.settings.conflictCheck;
    sheet(`<div class="sheet-head center"><div class="big-ico blue">${I.bolt}</div><h2>Ayarlar uygulanıyor</h2><p>${esc(a.name)} · ${esc(label)}</p></div>
      <div class="sheet-body"><div class="steps">
        ${needConflict ? '<div class="step wait" data-step="conflict"><span class="st-ico"></span><span>IP çakışması kontrol ediliyor</span><small></small></div>' : ''}
        <div class="step wait" data-step="apply"><span class="st-ico"></span><span>Yapılandırma Windows'a yazılıyor</span><small></small></div>
        <div class="step wait" data-step="verify"><span class="st-ico"></span><span>Bağlantı yenileniyor</span><small></small></div>
      </div><div id="flow-ask"></div></div>
      <div class="sheet-foot" id="flow-foot"></div>`, { cls: 'narrow', dismiss: false });

    if (needConflict) {
      const cur = new Set(a.ips.map((x) => x.ip));
      const check = cfg.ips.map((x) => x.ip).filter((ip) => !cur.has(ip));
      if (!check.length) setStep('conflict', 'skip', 'Adres değişmiyor');
      else {
        setStep('conflict', 'run');
        const r = await api.conflict(check);
        const hits = r.ok ? r.data.hits || [] : [];
        if (!r.ok) setStep('conflict', 'skip', 'Kontrol edilemedi');
        else if (hits.length) {
          setStep('conflict', 'warn', 'Adres kullanımda olabilir');
          const go = await flowAsk(`<b class="mono">${hits.map((h) => esc(h.ip)).join(', ')}</b> adresi ağdaki başka bir cihazdan yanıt veriyor${hits[0].mac ? ` (MAC <span class="mono">${esc(hits[0].mac)}</span>)` : ''}. Aynı IP iki cihazda olursa bağlantı kopabilir.`, 'Yine de uygula');
          if (!go) { closeSheet(); return false; }
        } else setStep('conflict', 'ok', 'Adres boşta');
      }
    }

    setStep('apply', 'run');
    const res = await api.apply({ ifIndex: a.ifIndex, ...cfg });
    if (!res.ok) {
      setStep('apply', 'fail');
      $('#flow-ask').innerHTML = `<div class="banner err">${I.alert}<span>${esc(res.error)}</span></div>`;
      $('#flow-foot').innerHTML = '<button class="btn primary" data-act="sheet-close" data-primary>Tamam</button>';
      $('#sheet').dataset.dismiss = '1';
      await refreshAdapters({ reset: false, quiet: true });
      return false;
    }
    setStep('apply', 'ok');
    rememberIpOrder(a, cfg);
    const hist = { ifIndex: a.ifIndex, adapter: a.name, label, before, after: cfg };
    pushHistory(hist);
    setStep('verify', 'run');
    await wait(cfg.mode === 'dhcp' ? 2500 : 1200);
    await refreshAdapters({ reset: true, quiet: true });
    setStep('verify', 'ok');

    const newIp = () => { const f = adapterById(a.ifIndex); return f ? primaryIp(f) : ''; };
    if (!S.settings.safeMode) {
      await wait(250);
      await successSheet('Ayarlar uygulandı', a.name, newIp());
      return true;
    }
    const keep = await safeCountdown(a.ifIndex, cfg);
    if (keep) { await successSheet('Değişiklikler korundu', a.name, newIp()); return true; }

    sheet(`<div class="sheet-head center"><div class="big-ico orange">${I.undo}</div><h2>Önceki ayarlar geri yükleniyor</h2><p>${esc(a.name)}</p></div>
      <div class="sheet-body"><div class="steps"><div class="step run" data-step="rb"><span class="st-ico"><span class="spinner"></span></span><span>Eski yapılandırma yazılıyor</span><small></small></div></div></div>`, { cls: 'narrow', dismiss: false });
    const rr = await api.apply({ ifIndex: a.ifIndex, ...before });
    if (rr.ok) rememberIpOrder(a, before);
    const h = S.history.find((x) => x.time && x.adapter === a.name);
    if (h) { h.reverted = true; saveHistory(); }
    await wait(1200);
    await refreshAdapters({ reset: true, quiet: true });
    closeSheet();
    toast(rr.ok ? 'Önceki ayarlara dönüldü' : `Geri alma başarısız: ${rr.error}`, rr.ok ? 'info' : 'err', 4500);
    return false;
  }

  async function runDiag(gw) {
    const targets = [{ key: 'net', host: '1.1.1.1' }];
    if (gw) targets.unshift({ key: 'gw', host: gw });
    const r = await api.diag({ targets, dnsHost: 'www.msftconnecttest.com', timeout: 1200 });
    if (!r.ok) return { gw: null, net: null, dns: null, allOk: false };
    const get = (k) => (r.data.pings || []).find((p) => p.key === k) || null;
    const out = { gw: get('gw'), net: get('net'), dns: r.data.dns };
    out.allOk = (!gw || (out.gw && out.gw.ok)) && out.net && out.net.ok && out.dns && out.dns.ok;
    return out;
  }

  // Başarı anı: yeşil daire yaylanarak gelir, onay işareti çizilir, etrafa hafif bir ışık dalgası yayılır
  async function successSheet(title, name, ip) {
    sheet(`<div class="sheet-head center success-head">
        <div class="done-ico" aria-hidden="true"><span class="done-wave"></span><span class="done-wave w2"></span>
          <svg viewBox="0 0 64 64"><path class="done-check" d="M19 33.5 28 42.5 45.5 23"/></svg></div>
        <h2>${esc(title)}</h2>
        <p>${esc(name)}${ip ? ` · <span class="mono">${esc(ip)}</span>` : ''}</p>
      </div>`, { cls: 'narrow success', dismiss: true });
    await wait(reduceMotion.matches ? 900 : 1500);
    if ($('#sheet .success-head')) closeSheet();
  }

  function safeCountdown(ifIndex, cfg) {
    return new Promise((resolve) => {
      const total = Number(S.settings.safeSeconds) || 20;
      let left = total;
      let done = false;
      const fresh = adapterById(ifIndex);
      const gwRoute = fresh && fresh.gateways.find((g) => g.gw && g.gw !== '0.0.0.0');
      const gw = cfg.mode === 'static' ? cfg.gateway : gwRoute ? gwRoute.gw : '';
      const CIRC = 2 * Math.PI * 30;
      const ip = fresh ? primaryIp(fresh) : '';
      delete rollMem.cd;
      sheet(`<div class="sheet-head center">
          <div class="ring"><svg viewBox="0 0 72 72"><circle class="ring-bg" cx="36" cy="36" r="30"/><circle class="ring-fg" id="ring-fg" cx="36" cy="36" r="30" stroke-dasharray="${CIRC}" stroke-dashoffset="0"/></svg><b id="cd-num" class="roll" data-roll="cd">${left}</b></div>
          <h2>Bağlantın çalışıyor mu?</h2>
          <p>Yeni adres: <b class="mono">${esc(ip || '—')}</b>. Onaylamazsan <b id="cd-text">${left} saniye</b> içinde önceki ayarlara otomatik dönülür.</p>
        </div>
        <div class="sheet-body"><div class="checks">
          ${gw ? `<div class="check" data-check="gw"><span class="st-ico"><span class="spinner"></span></span><span>Ağ geçidi <span class="mono soft">${esc(gw)}</span></span><small></small></div>` : ''}
          <div class="check" data-check="net"><span class="st-ico"><span class="spinner"></span></span><span>İnternet erişimi</span><small></small></div>
          <div class="check" data-check="dns"><span class="st-ico"><span class="spinner"></span></span><span>DNS çözümleme</span><small></small></div>
        </div></div>
        <div class="sheet-foot">
          <button class="btn" data-act="flow-revert">${I.undo}<span>Geri al</span></button>
          <button class="btn primary" data-act="flow-keep" data-primary>${I.check}<span>Değişiklikleri koru</span></button>
        </div>`, { cls: 'narrow', dismiss: false });

      const finish = (keep) => { if (done) return; done = true; clearInterval(tm); S.flowResolve = null; resolve(keep); };
      S.flowResolve = finish;
      const tm = setInterval(() => {
        left--;
        const fg = $('#ring-fg');
        if (fg) fg.style.strokeDashoffset = String(CIRC * (1 - left / total));
        const n = $('#cd-num'); if (n) rollTo(n, Math.max(left, 0));
        const t = $('#cd-text'); if (t) t.textContent = `${Math.max(left, 0)} saniye`;
        if (left <= 0) finish(false);
      }, 1000);

      const paint = (key, res, label) => {
        const el = $(`.check[data-check="${key}"]`);
        if (!el) return;
        const ok = res && res.ok;
        el.className = `check ${ok ? 'ok' : 'fail'}`;
        $('.st-ico', el).innerHTML = ok ? I.check : I.x;
        $('small', el).textContent = ok ? label(res) : 'Yanıt yok';
      };
      (async () => {
        for (let k = 0; k < 6 && !done; k++) {
          const r = await runDiag(gw);
          if (done) return;
          if (gw) paint('gw', r.gw, (x) => `${x.ms} ms`);
          paint('net', r.net, (x) => `${x.ms} ms`);
          paint('dns', r.dns, (x) => `${x.ms} ms`);
          if (r.allOk) return;
          await wait(2000);
        }
      })();
    });
  }

  async function applyMain() {
    const a = selAdapter();
    const d = S.drafts[S.selIf];
    if (!a || !d || !isDirty()) return;
    const v = validate(d);
    if (!v.ok) {
      S.showAll.main = true;
      updateEditorMeta('main');
      const first = $('#view .invalid');
      if (first) { first.scrollIntoView({ behavior: 'smooth', block: 'center' }); first.focus(); }
      toast('Bazı alanlar hatalı', 'err');
      return;
    }
    const cfg = draftToCfg(d);
    const match = S.profiles.find((p) => normCfg(p) === normCfg(cfg));
    await applyFlow(a, cfg, match ? match.name : 'Elle yapılandırma');
    render();
  }

  // ============================================================ görünüm: araçlar
  // ---- Araçlar: bento düzeni
  function calcParse(str) {
    const m = String(str || '').trim().match(/^([\d.]+)\s*(?:\/\s*(\d{1,2})|\s+([\d.]+))?$/);
    if (!m) return null;
    const p = m[2] ? +m[2] : m[3] ? C.parseSubnet(m[3]) : 24;
    if (C.parseIP(m[1]) === null || p === null || p < 1 || p > 32) return null;
    return { ip: m[1], prefix: p, inf: C.info(m[1], p) };
  }
  function bitsHtml(cp) {
    if (!cp) return '';
    const n = C.parseIP(cp.ip) >>> 0;
    const p = cp.prefix;
    const octs = [0, 1, 2, 3].map((o) => {
      const v = (n >>> (24 - o * 8)) & 255;
      const cells = Array.from({ length: 8 }, (_, b) => { const i = o * 8 + b; return `<i class="${i < p ? 'n' : 'h'}">${(v >>> (7 - b)) & 1}</i>`; }).join('');
      return `<div class="oct"><div class="ob">${cells}</div><small class="mono">${v}</small></div>`;
    }).join('<span class="odot">.</span>');
    return `<div class="bits" aria-label="${p} bit ağ, ${32 - p} bit cihaz">${octs}</div>
      <div class="bits-leg"><span><i class="n"></i>Ağ kısmı · <b>${p} bit</b></span><span><i class="h"></i>Cihaz kısmı · <b>${32 - p} bit</b></span></div>`;
  }
  function calcRefresh(from) {
    const cp = calcParse(S.tools.calc);
    const out = $('#calc-out'); if (out) out.innerHTML = calcHtml(cp && cp.inf);
    const bits = $('#calc-bits'); if (bits) bits.innerHTML = bitsHtml(cp);
    const sl = $('#calc-pfx');
    if (sl && cp && from !== 'slider') sl.value = cp.prefix;
    if (sl) { sl.disabled = !cp; sl.style.setProperty('--v', `${(((cp ? cp.prefix : 24) - 1) / 31) * 100}%`); }
    const pv = $('#calc-pfx-v'); if (pv) pv.textContent = cp ? `/${cp.prefix}` : '—';
  }
  function pingQuality(res) {
    const ok = res.filter((x) => x.ok);
    if (!ok.length) return { c: 'red', t: 'Yanıt yok' };
    const avg = ok.reduce((a, x) => a + x.ms, 0) / ok.length;
    if (ok.length < res.length) return { c: 'orange', t: 'Paket kaybı var' };
    if (avg < 30) return { c: 'green', t: 'Mükemmel' };
    if (avg < 80) return { c: 'green', t: 'İyi' };
    if (avg < 150) return { c: 'orange', t: 'Orta' };
    return { c: 'red', t: 'Yavaş' };
  }
  const msClass = (ms) => (ms < 30 ? 'g' : ms < 80 ? 'g2' : ms < 150 ? 'o' : 'r');
  const DNS_FACES = [['CF', 'Cloudflare', '#F38020'], ['G', 'Google', '#4285F4'], ['Q9', 'Quad9', '#E0245E'], ['AG', 'AdGuard', '#68BC71'], ['OD', 'OpenDNS', '#F5A623'], ['•', 'Şu anki DNS', '#8E8E93']];

  function viewTools() {
    const t = S.tools;
    const a = internetAdapter();
    const cp = calcParse(t.calc);
    const pingRes = t.ping;
    const gw = a ? gwOf(a) : '';

    // Kimlik kartı
    const meta = [
      ['Yerel IP', a ? primaryIp(a) || '—' : '—', true],
      ['Modem', gw || '—', true],
      ['DNS', a && a.dns.length ? a.dns[0] : '—', true],
      ['Bağlantı', a ? (S.ssid && /wi-?fi|wlan|kablosuz/i.test(a.name) ? S.ssid : a.name) : 'Bağlı değil', false],
    ];
    const hero = `<section class="tool-hero">
        <span class="th-glow g1"></span><span class="th-glow g2"></span><span class="th-glow g3"></span><span class="th-dots"></span>
        <div class="th-top"><span class="th-label">${I.globe}<span>Genel IP adresin</span></span>
          <button class="th-btn" data-act="public-ip" ${t.pubBusy ? 'disabled' : ''}>${t.pubBusy ? '<span class="spinner"></span>' : I.refresh}<span>${t.pubIp ? 'Yenile' : 'Göster'}</span></button></div>
        ${t.pubIp
          ? `<button class="th-ip mono" data-act="copy" data-text="${esc(t.pubIp)}" title="Kopyala">${esc(t.pubIp)}<span class="th-copy">${I.copy}</span></button>`
          : `<button class="th-ip mono ghost" data-act="public-ip" title="Genel IP adresini göster">•••.•••.•••.•••</button>`}
        <p class="th-sub">İnternetteki siteler seni bu adresle görür.</p>
        <div class="th-meta">${meta.map(([k, v, mono]) => `<div class="tm" ${v !== '—' && mono ? `data-act="copy" data-text="${esc(v)}" title="${esc(v)} · kopyala"` : `title="${esc(v)}"`}><span>${k}</span><b class="${mono ? 'mono' : ''}">${esc(v)}</b></div>`).join('')}</div>
      </section>`;

    // Ping kartı
    let pingBody = '<p class="note">Hedefe 4 paket gönderilir; yanıt süresi ve kayıp ölçülür.</p>';
    if (t.pingBusy) pingBody = `<div class="pg-wait"><span class="pg-radar"><i></i><i></i><i></i></span><span class="soft small">${esc(t.pingHost)} adresine paket gönderiliyor…</span></div>`;
    else if (pingRes && pingRes.length) {
      const okR = pingRes.filter((x) => x.ok);
      const avg = okR.length ? Math.round(okR.reduce((x, y) => x + y.ms, 0) / okR.length) : null;
      const q = pingQuality(pingRes);
      const maxMs = Math.max(20, ...pingRes.map((x) => x.ms || 0));
      pingBody = `<div class="pg-res">
          <div class="pg-big"><b class="mono">${avg === null ? '—' : R('ping-avg', avg)}</b><small>${avg === null ? '' : 'ms ortalama'}</small><span class="q-pill c-${q.c}">${q.t}</span></div>
          <div class="pg-bars">${pingRes.map((x, i) => `<div class="pb ${x.ok ? msClass(x.ms) : 'fail'}" style="--d:${i * 70}ms" title="${x.ok ? `${x.ms} ms` : esc(x.status)}"><i style="height:${x.ok ? Math.max(10, Math.round((x.ms / maxMs) * 100)) : 100}%"></i><small class="mono">${x.ok ? x.ms : '×'}</small></div>`).join('')}</div>
        </div>
        <div class="pg-foot"><span><b>${okR.length}/${pingRes.length}</b> yanıt</span>${okR.length ? `<span>en az <b>${Math.min(...okR.map((x) => x.ms))} ms</b></span><span>en çok <b>${Math.max(...okR.map((x) => x.ms))} ms</b></span>` : ''}</div>`;
    }
    const targets = [['1.1.1.1', 'Cloudflare'], ['8.8.8.8', 'Google'], ...(gw ? [[gw, 'Modem']] : []), ['google.com', 'google.com']];
    const ping = `<section class="card tcard ping-card">
        <div class="tc-head"><span class="tc-ico green">${I.activity}</span><div><h3>Ping</h3><p>Bir cihaza ya da siteye erişimi test et</p></div></div>
        <div class="inline-form">
          <input class="mono" id="ping-host" value="${esc(t.pingHost)}" placeholder="1.1.1.1 veya google.com" spellcheck="false" aria-label="Ping hedefi">
          <button class="btn primary" data-act="ping" ${t.pingBusy ? 'disabled' : ''}>${t.pingBusy ? '<span class="spinner"></span>' : I.activity}<span>Başlat</span></button>
          <button class="btn" data-act="pm-from-ping" title="Ping İzleyici'de kesintisiz izle">${I.timeline}<span>Sürekli izle</span></button>
        </div>
        <div class="chips">${targets.map(([v, l]) => `<button class="chip ${t.pingHost === v ? 'on' : ''}" data-act="ping-target" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div>
        ${pingBody}
      </section>`;

    // Hızlı işlemler
    const qa = (act, c, ico, title, sub) => `<button class="qa" data-act="${act}"><span class="tc-ico ${c}">${I[ico]}</span><span class="qa-t"><b>${title}</b><small>${sub}</small></span><span class="qa-go">${I.chevron}</span></button>`;
    const quick = `<div class="qa-grid">
        ${qa('flushdns', 'orange', 'flame', 'DNS önbelleğini temizle', 'Site açılmıyorsa ilk çare')}
        ${qa('renew-internet', 'blue', 'refresh', 'IP adresini yenile', 'Modemden yeni adres iste')}
        ${qa('troubleshoot', 'pink', 'search', 'İnternetim neden yok?', 'Adım adım sorunu bul')}
        ${qa('ncpa', 'graphite', 'external', 'Ağ bağlantıları', 'Klasik Windows penceresi')}
      </div>`;

    const calc = `<section class="card tcard span2 calc-card">
        <div class="tc-head"><span class="tc-ico purple">${I.calc}</span><div><h3>Alt ağ hesaplayıcı</h3><p>IP/önek ya da IP ve maske gir, sürgüyle öneki değiştir</p></div></div>
        <div class="calc-top">
          <input class="mono wide-in" id="calc-in" value="${esc(t.calc)}" placeholder="192.168.1.10/24" spellcheck="false" aria-label="IP adresi ve önek">
          <label class="pfx"><span>Önek</span><input type="range" id="calc-pfx" min="1" max="32" step="1" value="${cp ? cp.prefix : 24}" style="--v:${(((cp ? cp.prefix : 24) - 1) / 31) * 100}%" ${cp ? '' : 'disabled'} aria-label="Önek uzunluğu"><b class="mono" id="calc-pfx-v">${cp ? `/${cp.prefix}` : '—'}</b></label>
        </div>
        <div id="calc-bits" class="bits-wrap">${bitsHtml(cp)}</div>
        <div class="calc-grid" id="calc-out">${calcHtml(cp && cp.inf)}</div>
      </section>`;

    return `<div class="page-head"><div><h1>Araçlar</h1><p>Ağını tanı, ölç ve sorunları saniyeler içinde çöz.</p></div></div>
      <div class="tgrid bento">
        ${hero}
        ${ping}
        ${quick}
        <section class="card tcard span2" id="dns-card">${dnsCardHtml()}</section>
        <section class="card tcard span2" id="port-card">${portCardHtml()}</section>
        ${calc}
      </div>`;
  }

  function calcHtml(inf) {
    if (!inf) return '<p class="soft">Geçerli bir adres yaz: ör. <span class="mono">10.0.0.5/16</span> veya <span class="mono">172.16.4.20 255.255.255.0</span></p>';
    const cells = [
      ['Ağ adresi', `${inf.network}/${inf.prefix}`], ['Alt ağ maskesi', inf.mask], ['Yayın adresi', inf.broadcast],
      ['İlk kullanılabilir', inf.first], ['Son kullanılabilir', inf.last], ['Kullanılabilir adres', nf.format(inf.hosts)],
      ['Joker maske', inf.wildcard], ['Tür', CLS_LABEL[inf.cls] || ''],
    ];
    return cells.map(([k, v]) => `<div class="cc" data-act="copy" data-text="${esc(v)}" title="Kopyala"><span>${k}</span><b class="mono">${esc(v)}</b></div>`).join('');
  }

  // ============================================================ görünüm: geçmiş
  // ============================================================ görünüm: ayarlar
  function toggleRow(key, title, desc) {
    return `<label class="toggle-row"><span><b>${title}</b><small>${desc}</small></span>
      <input type="checkbox" class="switch" data-act="set-toggle" data-key="${key}" ${S.settings[key] ? 'checked' : ''}></label>`;
  }

  function viewSettings() {
    const s = S.settings;
    return `<div class="page-head"><div><h1>Ayarlar</h1><p>Vela'yı kendine göre ayarla.</p></div></div>
      <div class="masonry">
      <section class="group"><div class="group-head"><h3>Görünüm</h3></div>
        <div class="card list"><div class="toggle-row"><span><b>Tema</b><small>Sistem seçeneği Windows ayarını izler</small></span>
          ${seg('settings', 'theme', [['system', 'Sistem'], ['light', 'Açık'], ['dark', 'Koyu']], s.theme)}</div>
          <div class="toggle-row"><span><b>Yazı boyutu</b><small>Tüm arayüzü büyütür ya da küçültür · Ctrl + / Ctrl − / Ctrl 0</small></span>
          ${seg('settings', 'zoom', ZOOMS.map((z) => [String(z[0]), z[1]]), String(zoomSnap(s.zoom)))}</div>
          <div class="toggle-row"><span><b>Dil · Language</b><small>Arayüz dili · Interface language</small></span>
          ${seg('settings', 'lang', [['tr', 'Türkçe'], ['en', 'English']], s.lang || 'tr')}</div>
          ${toggleRow('showVirtual', 'Sanal bağdaştırıcıları göster', 'VMware, Hyper-V, VPN ve Bluetooth gibi sanal ağ kartlarını kenar çubuğunda listele')}
          ${toggleRow('mini', 'Mini pencere', 'Ekranın köşesinde her zaman üstte duran küçük kutu: anlık hız, ping ve bağlantı durumu. Sürükleyip istediğin yere taşıyabilirsin.')}
          ${toggleRow('compact', 'Kompakt mod', 'Boşlukları ve kartları sıklaştırır; küçük ekranlarda daha çok bilgi sığar')}</div></section>
      <section class="group"><div class="group-head"><h3>IP ayarlarını uygularken</h3></div>
        <div class="card list">
          ${toggleRow('safeMode', 'Güvenli uygulama', 'Değişiklikten sonra bağlantıyı test eder; onaylamazsan önceki ayarlara otomatik döner')}
          <div class="toggle-row ${s.safeMode ? '' : 'dim'}"><span><b>Onay süresi</b><small>Otomatik geri almadan önce beklenecek süre</small></span>
            ${seg('settings', 'safeSeconds', [['10', '10 sn'], ['20', '20 sn'], ['30', '30 sn'], ['60', '60 sn']], String(s.safeSeconds))}</div>
          ${toggleRow('conflictCheck', 'IP çakışma kontrolü', 'Statik IP vermeden önce adresin ağda kullanılıp kullanılmadığını kontrol eder')}
        </div></section>
      <section class="group"><div class="group-head"><h3>Bildirimler</h3></div>
        <div class="card list">
          ${toggleRow('notify', 'Windows bildirimleri', 'Bağlantı kopunca ve geri gelince, otomatik profil ya da zamanlanmış görev çalışınca bildirim göster')}
          <div class="toggle-row"><span><b>Sesli uyarı</b><small>İnternet kesilince ve geri gelince kısa bir ses çalar</small></span>
            <span class="btn-pair"><button class="btn sm" data-act="sound-test">${I.bell}<span>Dinle</span></button><input type="checkbox" class="switch" data-act="set-toggle" data-key="sound" ${s.sound ? 'checked' : ''}></span></div>
          <div class="toggle-row"><span><b>Haftalık özet</b><small>Her pazar akşamı: veri kullanımı, kesintiler, ortalama hız ve ağ sağlığı</small></span>
            <span class="btn-pair"><button class="btn sm" data-act="weekly-preview">${I.calendar}<span>Önizle</span></button><input type="checkbox" class="switch" data-act="set-toggle" data-key="weeklySummary" ${s.weeklySummary !== false ? 'checked' : ''}></span></div>
          <div class="kv"><span class="k">Geçmiş bildirimler</span><span class="v"><button class="btn sm" data-act="inbox">${I.bell}<span>Bildirim merkezi</span></button></span></div>
          <div class="kv"><span class="k">Güvenlik uyarıları (güvensiz ağ, yeni cihaz, modem taklidi)</span><span class="v"><button class="btn sm" data-act="nav" data-view="security">${I.shield}<span>Güvenlik sayfası</span></button></span></div>
        </div></section>
      <section class="group"><div class="group-head"><h3>Otomasyon</h3><span class="sub">Belirli saatlerde kendiliğinden yapılacak işler</span></div>
        <div class="card list">
          <div class="toggle-row"><span><b>Otomatik hız testi</b><small>Hızın zaman içinde nasıl değiştiğini görmek için. Her test yaklaşık 150 MB veri kullanır.</small></span>
            ${seg('settings', 'autoSpeed', AUTO_SPEED.map(([v, l]) => [v, l.replace(' kez', '')]), s.autoSpeed || 'off')}</div>
        </div>
        <div class="card list sch-card" id="sch-list">${schedListHtml()}</div></section>
      <section class="group"><div class="group-head"><h3>Başlangıç ve tepsi</h3></div>
        <div class="card list">
          <label class="toggle-row"><span><b>Windows açılışında başlat</b><small>Oturum açınca tepside sessizce başlar. Her seferinde yönetici izni sorulmaz.</small></span>
            ${S.startup === null ? '<span class="spinner"></span>' : `<input type="checkbox" class="switch" data-act="startup-toggle" ${S.startup ? 'checked' : ''}>`}</label>
          ${toggleRow('closeToTray', 'Kapatınca tepside çalış', 'Pencereyi kapattığında Vela sistem tepsisinde çalışmaya devam eder; izleme, bildirimler ve görevler sürer')}
          <div class="toggle-row"><span><b>Hızlı profil kısayolu</b><small>Hangi programda olursan ol, bu tuşlar profil menüsünü fare imlecinin yanında açar</small></span>
            ${seg('settings', 'hotkey', [['CommandOrControl+Alt+I', 'Ctrl+Alt+I'], ['CommandOrControl+Alt+P', 'Ctrl+Alt+P'], ['off', 'Kapalı']], s.hotkey || 'off')}</div>
        </div></section>
      <section class="group" id="cli-sec"><div class="group-head"><h3>Komut satırı</h3><span class="sub">Komut İstemi ve PowerShell'den Vela'yı yönet</span></div>
        <div class="card list"><div class="toggle-row"><span><b>vela komutu</b><small>${S.cli && S.cli.installed ? 'Kurulu. Yeni bir komut penceresinde şunu yaz: <code>vela yardım</code>' : 'Kurunca her terminalde şu tür komutlar çalışır: <code>vela profil "Saha"</code> <code>vela ekle eth 192.168.35.154</code>'}</small></span>
          <span class="btn-pair"><button class="btn sm" data-act="cli-help">${I.terminal}<span>Komutlar</span></button><button class="btn sm ${S.cli && S.cli.installed ? '' : 'primary'}" data-act="cli-install">${S.cli && S.cli.installed ? 'Kaldır' : 'Kur'}</button></span></div>
          ${toggleRow('cli', 'Komut satırından kontrol', 'Kapatırsan vela komutu ayar değiştiremez, yalnızca uyarı verir. Komutlar yalnızca bu bilgisayardaki oturumundan gelir.')}</div></section>
      <section class="group"><div class="group-head"><h3>Veriler</h3></div>
        <div class="card list"><div class="toggle-row"><span><b>Profilleri yedekle ve taşı</b><small>Profillerini JSON dosyası olarak dışa aktar veya başka bilgisayardan içe al</small></span>
          <span class="btn-pair"><button class="btn sm" data-act="import-profiles">${I.download}<span>İçe aktar</span></button><button class="btn sm" data-act="export-profiles">${I.upload}<span>Dışa aktar</span></button></span></div>
          <div class="toggle-row"><span><b>Veri klasörü</b><small>Profiller, geçmiş ve ayarların saklandığı yer</small></span>
          <button class="btn sm" data-act="open-data">${I.external}<span>Klasörü aç</span></button></div></div></section>
      <section class="group" id="upd-sec"><div class="group-head"><h3>Güncellemeler</h3></div>
        <div class="card list" id="upd-card">${updHtml()}</div></section>
      <section class="group"><div class="group-head"><h3>Hakkında</h3></div>
        <div class="card list">
          <div class="kv"><span class="k">Sürüm</span><span class="v">Vela ${esc(S.version)}</span></div>
          <div class="kv"><span class="k">Klavye kısayolları</span><span class="v"><button class="btn sm" data-act="shortcuts">${I.command || I.keyboard}<span>Tümünü göster</span></button></span></div>
          <div class="kv"><span class="k">Uygulama bilgileri</span><span class="v"><button class="btn sm" data-act="about">${I.info}<span>Vela hakkında</span></button></span></div>
          <div class="kv"><span class="k">Yetki</span><span class="v">${S.isAdmin ? '<span class="ok-text">Yönetici</span>' : '<button class="btn sm primary" data-act="relaunch-admin">Yönetici olarak başlat</button>'}</span></div>
        </div></section>
      </div>`;
  }

  // ============================================================ hakkında · kısayollar · yazı boyutu · erişilebilirlik
  function winName(sys) {
    if (!sys || !sys.os) return 'Windows';
    return `Windows ${sys.build >= 22000 ? '11' : '10'} · derleme ${sys.build}`;
  }
  function aboutSheet() {
    const y = Math.max(2026, new Date().getFullYear());
    const sys = S.sys || {};
    sheet(`<div class="about">
        <button class="sheet-x" data-act="sheet-close" aria-label="Kapat" title="Kapat">${I.x}</button>
        <div class="about-hero" aria-hidden="true">
          <div class="about-logo">${I.logo}</div>
          <svg class="about-waves" viewBox="0 0 240 36" preserveAspectRatio="none"><path class="w1" d="M0 18c20 0 20-8 40-8s20 8 40 8c20 0 20-8 40-8s20 8 40 8c20 0 20-8 40-8s20 8 40 8c20 0 20-8 40-8s20 8 40 8c20 0 20-8 40-8s20 8 40 8V36H0Z"/><path class="w2" d="M0 24c20 0 20-7 40-7s20 7 40 7c20 0 20-7 40-7s20 7 40 7c20 0 20-7 40-7s20 7 40 7c20 0 20-7 40-7s20 7 40 7c20 0 20-7 40-7s20 7 40 7V36H0Z"/></svg>
        </div>
        <h1 class="about-wm">${WORDMARK}</h1>
        <p class="about-tag">Ağ ayarlarını zahmetsizce yönet.</p>
        <span class="about-ver">Sürüm ${esc(S.version || '')}</span>
        <div class="card list about-list">
          <div class="kv"><span class="k">Yetki</span><span class="v">${S.isAdmin ? '<span class="ok-text">Yönetici</span>' : 'Salt okunur'}</span></div>
          <div class="kv"><span class="k">Sistem</span><span class="v">${esc(winName(sys))}${sys.arch ? ` · ${esc(sys.arch)}` : ''}</span></div>
          <div class="kv"><span class="k">Altyapı</span><span class="v mono">Electron ${esc(sys.electron || '—')} · Chromium ${esc(String(sys.chrome || '').split('.')[0] || '—')}</span></div>
          <div class="kv"><span class="k">IP ülke verisi</span><span class="v">NRO (nro.net) · CC BY 4.0</span></div>
          <div class="kv"><span class="k">Veriler</span><span class="v"><button class="btn sm" data-act="open-data">${I.external}<span>Klasörü aç</span></button></span></div>
        </div>
        <div class="about-actions">
          <button class="btn" data-act="copy-diag">${I.copy}<span>Tanılama bilgisini kopyala</span></button>
          <button class="btn" data-act="tour-open">${I.sparkle || I.star}<span>Tanıtımı izle</span></button>
          <button class="btn" data-act="shortcuts">${I.command || I.search}<span>Klavye kısayolları</span></button>
        </div>
        <p class="about-copy">© ${y} KAANTIUM · MIT Lisansı</p>
      </div>`, { cls: 'narrow about-sheet' });
  }
  function diagText() {
    const sys = S.sys || {};
    const ia = internetAdapter();
    return [
      `Vela ${S.version}`, `${winName(sys)} (${sys.os || '?'}) ${sys.arch || ''}`,
      `Electron ${sys.electron} · Chromium ${sys.chrome} · Node ${sys.node}`,
      `Yetki: ${S.isAdmin ? 'yönetici' : 'salt okunur'}`,
      `Bağdaştırıcı: ${S.adapters.length} (${S.adapters.filter((a) => a.status === 'Up').length} bağlı)`,
      `İnternet kartı: ${ia ? `${ia.name} · ${ia.dhcp ? 'DHCP' : 'statik'}` : 'yok'}`,
      `Bağlantı durumu: ${S.mon && S.mon.state}`,
      `Profil: ${S.profiles.length} · Güvenli mod: ${S.settings.safeMode ? 'açık' : 'kapalı'}`,
    ].join('\n');
  }
  const SHORTCUTS = [
    ['Genel', [['Ctrl K', 'Ara veya komut çalıştır'], ['Ctrl ,', 'Ayarlar'], ['Ctrl R', 'Bağdaştırıcıları yenile'], ['Ctrl /', 'Bu listeyi aç'], ['Ctrl Alt I', 'Her yerden profil menüsü']]],
    ['Profiller ve ayarlar', [['Ctrl 1 … 9', 'Favori profili uygula'], ['Ctrl Enter', 'Değişiklikleri uygula'], ['Ctrl S', 'Profil olarak kaydet']]],
    ['Gezinme', [['Tab', 'Sonraki öğe'], ['↑ ↓', 'Kenar çubuğu ve menülerde gezin'], ['← →', 'Seçenekler arasında geç'], ['Enter / Boşluk', 'Seç veya çalıştır'], ['Esc', 'Pencereyi veya menüyü kapat']]],
    ['Görünüm', [['Ctrl +', 'Yazıyı büyüt'], ['Ctrl −', 'Yazıyı küçült'], ['Ctrl 0', 'Normal boyut']]],
  ];
  function shortcutsSheet() {
    const keys = (k) => k.split(' ').map((x) => (x === '…' || x === '/' ? `<span class="soft">${x}</span>` : `<kbd>${esc(x)}</kbd>`)).join(' ');
    sheet(`<div class="sheet-head"><h2>Klavye kısayolları</h2><button class="sheet-x static" data-act="sheet-close" aria-label="Kapat" title="Kapat">${I.x}</button></div>
      <div class="sheet-body sc-body">${SHORTCUTS.map(([g, list]) => `<section><h3>${g}</h3><div class="card list kbd-list">${list.map(([k, d]) => `<div class="kv"><span class="k">${d}</span><span class="v">${keys(k)}</span></div>`).join('')}</div></section>`).join('')}</div>`, { cls: 'narrow' });
  }

  const ZOOMS = [[0.9, 'Küçük'], [1, 'Normal'], [1.1, 'Büyük'], [1.25, 'Çok büyük']];
  const ZOOM_STEPS = [0.8, 0.9, 1, 1.1, 1.25, 1.4, 1.5];
  const zoomSnap = (z) => ZOOMS.reduce((b, x) => (Math.abs(x[0] - (z || 1)) < Math.abs(b - (z || 1)) ? x[0] : b), 1);
  function stepZoom(dir) {
    const cur = Number(S.settings.zoom) || 1;
    let i = ZOOM_STEPS.findIndex((z) => z >= cur - 0.001);
    if (i < 0) i = ZOOM_STEPS.length - 1;
    const z = dir === 0 ? 1 : ZOOM_STEPS[Math.max(0, Math.min(ZOOM_STEPS.length - 1, i + dir))];
    if (z === cur && dir !== 0) return;
    S.settings.zoom = z;
    api.setZoom(z);
    saveSettings();
    toast(`Yazı boyutu: %${Math.round(z * 100)}`, 'info', 1400);
    if (S.view === 'settings') render();
  }

  // Klavye mi fare mi? Fareyle tıklamada odak halkası gösterilmez
  S.kbd = false;
  document.addEventListener('keydown', (e) => { if (['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) S.kbd = true; }, true);
  document.addEventListener('pointerdown', () => { S.kbd = false; }, true);

  const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const focusables = (root) => $$(FOCUSABLE, root).filter((e) => e.offsetParent !== null || e === document.activeElement);
  function trapTab(ev, box) {
    if (!box) return;
    const f = focusables(box);
    if (!f.length) { ev.preventDefault(); return; }
    const i = f.indexOf(document.activeElement);
    ev.preventDefault();
    const n = ev.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i === -1 || i === f.length - 1 ? 0 : i + 1);
    f[n].focus();
  }
  // Ok tuşlarıyla gezinme: menüler, kenar çubuğu, bölümlü seçiciler
  function keyNav(ev) {
    const k = ev.key;
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(k) || ev.ctrlKey || ev.altKey) return false;
    const t = document.activeElement;
    if (!t || t.matches('input, textarea, select')) return false;
    const move = (list, vertical) => {
      const i = list.indexOf(t);
      if (i < 0) return false;
      const prev = vertical ? 'ArrowUp' : 'ArrowLeft';
      const next = vertical ? 'ArrowDown' : 'ArrowRight';
      let n = k === 'Home' ? 0 : k === 'End' ? list.length - 1 : k === next ? (i + 1) % list.length : k === prev ? (i - 1 + list.length) % list.length : -1;
      if (n < 0) return false;
      ev.preventDefault();
      list[n].focus();
      return list[n];
    };
    const menu = t.closest('.menu');
    if (menu) return !!move($$('.menu-item:not([disabled])', menu), true);
    const sb = t.closest('#sidebar');
    if (sb && t.classList.contains('sb-item')) return !!move($$('.sb-item', sb).filter((e) => e.offsetParent !== null), true);
    const sg = t.closest('.seg');
    if (sg) { const b = move($$('button', sg), false); if (b) b.click(); return !!b; }
    return false;
  }
  // Dinamik çizilen öğelere ekran okuyucu bilgisi ekler
  function a11yFix(root) {
    const q = (sel) => (root.matches && root.matches(sel) ? [root] : []).concat($$(sel, root));
    q('[data-act]:not(button):not(a):not(input):not(select):not(textarea):not(.sheet-backdrop):not(.menu-catch):not(.drawer-backdrop)').forEach((e) => {
      if (!e.hasAttribute('tabindex')) e.tabIndex = 0;
      if (!e.hasAttribute('role')) e.setAttribute('role', 'button');
    });
    q('button[title]:not([aria-label])').forEach((b) => { if (!b.textContent.trim()) b.setAttribute('aria-label', b.title); });
    q('input.switch').forEach((e) => {
      e.setAttribute('role', 'switch');
      if (!e.hasAttribute('aria-label')) { const l = e.closest('label, .toggle-row'); const b = l && $('b', l); if (b) e.setAttribute('aria-label', b.textContent.trim()); }
    });
    q('.seg button').forEach((b) => { const on = b.classList.contains('on'); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
    q('.sb-item').forEach((b) => { if (b.classList.contains('active')) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  }
  // Seçim değişince (sınıf güncellemesi) segment ve kenar çubuğu durumlarını da eşitle
  new MutationObserver((recs) => {
    for (const r of recs) if (r.target.matches && r.target.matches('.seg button, .sb-item')) a11yFix(r.target);
  }).observe(document.body, { attributes: true, attributeFilter: ['class'], subtree: true });
  // role="button" verilmiş div'ler de Enter / Boşluk ile çalışsın
  document.addEventListener('keydown', (ev) => {
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.getAttribute && ev.target.getAttribute('role') === 'button' && ev.target.tagName !== 'BUTTON') {
      ev.preventDefault();
      ev.target.click();
    }
  });

  // ============================================================ komut paleti
  function palItems(q) {
    const items = [];
    const a = selAdapter();
    const ipm = q.trim().match(/^(\d{1,3}(?:\.\d{1,3}){3})(?:\s*\/\s*(\d{1,2}))?$/);
    if (ipm && C.parseIP(ipm[1]) !== null && a) {
      const p = ipm[2] ? +ipm[2] : 24;
      items.push({ ico: I.edit, t: `${ipm[1]}/${p} adresini düzenleyiciye al`, s: `${a.name} · uygulamadan önce kontrol edebilirsin`, run: () => {
        const d = S.drafts[a.ifIndex];
        d.mode = 'static';
        d.ips[0] = { ip: ipm[1], mask: C.maskText(p) };
        S.view = 'adapter';
        render();
        const g = $('[data-editor="main"] [data-k="gateway"]');
        if (g) g.focus();
      } });
      items.push({ ico: I.activity, t: `${ipm[1]} adresine ping at`, s: 'Araçlar', run: () => { S.tools.pingHost = ipm[1]; setView('tools'); doPing(); } });
    }
    for (const p of S.profiles) items.push({ ico: pIcon(p, 'pal-pi'), t: p.name, s: `Profili uygula · ${summary(p)}`, kw: 'profil uygula', run: () => quickApplySheet(p) });
    for (const x of S.adapters) items.push({ ico: I[kindOf(x)], t: x.name, s: `Bağdaştırıcı · ${primaryIp(x) || statusOf(x).t}`, kw: 'adaptör kart', run: () => { S.selIf = x.ifIndex; setView('adapter'); } });
    items.push(
      { ico: I.plus, t: 'Yeni profil oluştur', s: 'Profiller', run: () => openProfileEditor(null) },
      { ico: I.star, t: 'Mevcut ayarları profil olarak kaydet', s: a ? a.name : '', run: () => saveCurrentAsProfile() },
      { ico: I.bolt, t: 'Seçili kartı otomatiğe (DHCP) al', s: a ? a.name : '', kw: 'dhcp otomatik', run: () => { if (!a) return; const d = S.drafts[a.ifIndex]; d.mode = 'dhcp'; d.dnsMode = 'auto'; setView('adapter'); applyMain(); } },
      { ico: I.flame, t: 'DNS önbelleğini temizle', s: 'Araç', kw: 'flush', run: () => doFlush() },
      { ico: I.refresh, t: 'DHCP adresini yenile', s: a ? a.name : '', kw: 'renew release', run: () => doRenew() },
      { ico: I.globe, t: 'Genel IP adresimi göster', s: 'Araç', kw: 'public dış', run: () => { setView('tools'); doPublicIp(); } },
      { ico: I.search, t: 'İnternetim neden yok?', s: 'Sorun giderici', kw: 'sorun internet yok bağlantı düzelt', run: () => troubleshoot() },
      { ico: I.gauge, t: 'Hız testi yap', s: 'Ana Sayfa', kw: 'speed internet hız', run: () => startSpeed() },
      { ico: I.gauge, t: 'En hızlı DNS\'i bul', s: 'Araçlar', kw: 'dns hız karşılaştır cloudflare google', run: () => { setView('tools'); runDnsBench(); } },
      { ico: I.info, t: 'Vela hakkında', s: 'Sürüm ve uygulama bilgileri', kw: 'hakkında sürüm versiyon about', run: () => aboutSheet() },
      { ico: I.command || I.search, t: 'Klavye kısayolları', s: 'Ctrl /', kw: 'kısayol klavye tuş', run: () => shortcutsSheet() },
      { ico: I.shield, t: 'Port kontrolü', s: 'Araçlar', kw: 'port açık kapalı', run: () => { setView('tools'); setTimeout(() => { const c = $('#port-card'); if (c) c.scrollIntoView({ block: 'start' }); const i = $('#port-host'); if (i) i.focus(); }, 60); } },
      { ico: I.activity, t: 'Bağlantı durumu', s: 'Sayfa', kw: 'izleme kesinti gecikme', run: () => setView('connection') },
      { ico: I.radar, t: 'Ağdaki cihazları tara', s: 'Sayfa', kw: 'tarayıcı scan boş ip', run: () => setView('devices') },
      { ico: I.key, t: 'Wi-Fi şifrelerini göster', s: 'Sayfa', kw: 'wifi şifre parola qr', run: () => setView('wifi') },
      { ico: I.layers, t: 'Profiller', s: 'Sayfa', run: () => setView('profiles') },
      { ico: I.tools, t: 'Araçlar', s: 'Sayfa', kw: 'ping hesap', run: () => setView('tools') },
      { ico: I.shield, t: 'Ağ güvenlik kontrolü', s: 'Güvenlik', kw: 'güvenlik wps modem port upnp dns arp tarama security', run: () => { setView('security'); runSecurity(); } },
      { ico: I.timeline, t: 'Zaman Çizelgesi', s: 'Sayfa', kw: 'geçmiş geri al olay kesinti timeline', run: () => setView('history') },
      { ico: I.traffic, t: 'Trafik ve veri kullanımı', s: 'Ana Sayfa', kw: 'veri kullanım kota uygulama bağlantı traffic', run: () => setView('traffic') },
      { ico: I.mini, t: S.settings.mini ? 'Mini pencereyi kapat' : 'Mini pencereyi aç', s: 'Her zaman üstte hız ve ping', kw: 'mini küçük pencere', run: () => setMiniOn(!S.settings.mini) },
      { ico: I.signal, t: 'Wi-Fi sinyal ve kanal analizi', s: 'Wi-Fi Ağları', kw: 'sinyal kanal parazit rssi', run: () => { S.wifi.tab = 'signal'; S.view = ''; setView('wifi'); } },
      { ico: I.map, t: 'Ağ haritası', s: 'Ağdaki Cihazlar', kw: 'harita map topoloji', run: () => { S.scan.mode = 'map'; S.view = ''; setView('devices'); } },
      { ico: I.calendar, t: 'Zamanlanmış görev ekle', s: 'Ayarlar', kw: 'zamanla görev saat otomatik', run: () => { setView('settings'); schedSheet(); } },
      { ico: I.update, t: 'Güncellemeleri denetle', s: 'Ayarlar', kw: 'güncelle update sürüm', run: () => { setView('settings'); setTimeout(() => { const u = $('#upd-sec'); if (u) u.scrollIntoView({ block: 'start' }); }, 60); checkUpdate(); } },
      { ico: I.lang, t: S.settings.lang === 'en' ? 'Türkçe' : 'English', s: 'Dil · Language', kw: 'dil language ingilizce english türkçe', run: () => setLang(S.settings.lang === 'en' ? 'tr' : 'en') },
      { ico: I.sliders, t: 'Ayarlar', s: 'Sayfa', kw: 'tema', run: () => setView('settings') },
      { ico: I.bell, t: 'Bildirim merkezi', s: inboxUnread() ? `${inboxUnread()} okunmamış` : 'Tüm uyarılar', kw: 'bildirim uyarı inbox notification', run: () => inboxSheet() },
      { ico: I.activity, t: 'Ağ sağlık puanı', s: 'Ana Sayfa', kw: 'sağlık puan skor health', run: () => healthSheet() },
      { ico: I.star, t: 'Favori cihaz ekle', s: 'PLC, kamera, switch… bloğunu tek tıkla ekle', kw: 'cihaz favori blok plc kamera switch ek ip', run: () => favEditSheet(null) },
      ...S.favDevs.map((f) => ({ ico: I.star, t: f.name, s: `Favori cihaz · ${f.ip}`, kw: 'cihaz blok', run: () => favUseSheet(f) })),
      { ico: I.sparkle || I.star, t: 'Tanıtım', s: 'Vela turunu yeniden izle', kw: 'tanıtım tur rehber eğitim yardım nasıl tour intro help guide', run: () => tourOpen(0) },
      { ico: I.finder, t: 'Fabrika ayarlı cihaz bul', s: 'IP adresini bilmediğin yeni cihazı bul', kw: 'fabrika varsayılan default ip bul kamera yeni cihaz saha kiti', run: () => ftGo('find') },
      { ico: I.port, t: 'Switch portu (LLDP/CDP)', s: 'Kablonun bağlı olduğu switch ve port', kw: 'lldp cdp switch port vlan priz saha kiti', run: () => ftGo('lldp') },
      { ico: I.cable, t: 'Kablo ve port izleyici', s: 'Kopmalar, bağlantı hızı, hatalı paketler', kw: 'kablo link hız duplex kopma hata saha kiti', run: () => ftGo('link') },
      { ico: I.conflict, t: 'IP çakışma bekçisi', s: 'Aynı IP\'yi kullanan cihazları yakala', kw: 'çakışma conflict duplicate aynı ip saha kiti', run: () => ftGo('watch') },
      { ico: I.dhcp, t: 'DHCP sunucusu', s: 'Cihazlara IP dağıt', kw: 'dhcp sunucu server ip dağıt saha kiti', run: () => ftGo('dhcp') },
      { ico: I.route, t: 'Yol izleme', s: 'Traceroute: paket nerede takılıyor', kw: 'traceroute tracert yol izle durak hop saha kiti', run: () => ftGo('trace') },
      { ico: I.terminal, t: 'Uzaktan bağlan', s: 'SSH, Telnet, Uzak Masaüstü', kw: 'ssh telnet rdp uzak masaüstü putty bağlan saha kiti', run: () => ftGo('remote') },
      { ico: I.sun, t: 'Wake-on-LAN', s: 'Kapalı cihazı uyandır', kw: 'wol wake uyandır aç magic saha kiti', run: () => ftGo('wol') },
      { ico: I.file, t: 'Saha raporu (PDF)', s: 'Yapılan işi PDF olarak teslim et', kw: 'rapor pdf teslim müşteri saha kiti', run: () => ftGo('report') },
      { ico: I.book, t: 'Cihaz Defteri', s: 'IP, model, konum ve şifreler', kw: 'defter cihaz şifre parola envanter kamera nvr kayıt', run: () => setView('book') },
      { ico: I.plus, t: 'Deftere yeni cihaz', s: 'Cihaz Defteri', kw: 'defter ekle yeni cihaz şifre', run: () => bkEdit('') },
      { ico: I.globe, t: 'Panel aç', s: 'Cihaz web arayüzünü Vela içinde aç', kw: 'panel web arayüz tarayıcı http yönetim sayfa', run: () => setView('web') },
      { ico: I.terminal, t: 'Terminal', s: 'PowerShell, Komut İstemi, SSH', kw: 'terminal konsol powershell cmd komut istemi ssh telnet shell', run: () => (S.term.tabs.length ? setView('term') : termNew({ kind: 'ps' })) },
      { ico: I.terminal, t: 'SSH ile bağlan…', s: 'Terminal', kw: 'ssh telnet switch router bağlan konsol', run: () => termSshSheet() },
      { ico: I.terminal, t: 'Komut satırı (vela)', s: 'Ayarlar', kw: 'cli komut terminal powershell cmd vela', run: () => { setView('settings'); setTimeout(() => { const c = $('#cli-sec'); if (c) c.scrollIntoView({ block: 'start' }); }, 80); } },
      ...S.book.list.filter((e) => q.trim().length > 1).slice(0, 400).map((e) => ({ ico: I[bkIco(e)] || I.device, t: e.name || e.ip, s: [e.ip, e.model, e.loc].filter(Boolean).join(' · '), kw: `defter ${e.ip} ${e.model} ${e.loc} ${e.mac}`, run: () => (bkUrl(e) ? openPanel(bkUrl(e), { force: true }) : bkEdit(e.id)) })),
      { ico: I.activity, t: 'Ping İzleyici', s: 'Birden fazla cihazı kesintisiz izle', kw: 'ping izle sürekli monitor kesinti kopma çoklu', run: () => setView('pingmon') },
      { ico: I.layers, t: 'Ağ önceliği', s: 'Kablo mu Wi-Fi mı önce?', kw: 'öncelik metrik sıra priority ethernet', run: () => prioSheet() },
      { ico: I.map, t: 'Wi-Fi sinyal haritası', s: 'Wi-Fi Ağları', kw: 'oda harita sinyal ısı heatmap modem yer', run: () => { S.wifi.tab = 'map'; S.view = ''; setView('wifi'); api.wifiSignal().then((r) => { if (r.ok) S.wsig.cur = r.data; paint('#sm-body', sigMapHtml(), true); }); } },
      { ico: I.sparkle, t: 'Kayıtlı Wi-Fi ağlarını temizle', s: 'Wi-Fi Ağları', kw: 'temizle sil eski kayıtlı ağ', run: () => { S.wifi.tab = 'saved'; S.view = ''; setView('wifi'); wifiCleanSheet(); } },
      { ico: I.globe, t: 'Bilgisayarım kimlerle konuşuyor?', s: 'Güvenlik', kw: 'bağlantı ülke sunucu izleyici connection country', run: () => { setView('security'); setTimeout(() => { const c = $('#conn-sec-wrap'); if (c) c.scrollIntoView({ block: 'start' }); }, 80); } },
      { ico: I.clock, t: 'Saat saat hız haritası', s: 'Ana Sayfa', kw: 'saat yoğun akşam heatmap yavaş', run: () => { S.histRange = 'hm'; setView('connection'); paint('#hist-card', historyHtml(), true); } },
      { ico: I.calendar, t: 'Haftalık özet', s: 'Önizle', kw: 'hafta özet rapor weekly', run: () => weeklyPreview() },
      { ico: I.external, t: 'Windows ağ bağlantılarını aç', s: 'ncpa.cpl', run: () => api.openNcpa() },
    );
    const toks = lower(q).split(/\s+/).filter(Boolean);
    if (!toks.length || ipm) return ipm ? items.slice(0, 2).concat(items.slice(2).filter((it) => toks.every((t) => lower(`${it.t} ${it.s} ${it.kw || ''}`).includes(t)))) : items;
    return items.filter((it) => toks.every((t) => lower(`${it.t} ${it.s} ${it.kw || ''}`).includes(t)));
  }

  function openPalette() {
    closeMenu();
    S.pal = { q: '', i: 0, items: [] };
    const root = $('#palette');
    root.innerHTML = `<div class="pal-backdrop" data-act="pal-close"></div>
      <div class="pal" role="dialog"><div class="pal-input">${I.search}<input id="pal-q" placeholder="Profil, bağdaştırıcı, komut… ya da bir IP yaz" spellcheck="false" autocomplete="off"><kbd>Esc</kbd></div>
      <div class="pal-list" id="pal-list"></div></div>`;
    root.classList.add('open');
    renderPal();
    setTimeout(() => $('#pal-q').focus(), 20);
  }
  function closePalette() { const r = $('#palette'); r.classList.remove('open'); r.innerHTML = ''; S.pal = null; }
  function renderPal() {
    const items = palItems(S.pal.q);
    S.pal.items = items;
    S.pal.i = Math.min(S.pal.i, Math.max(0, items.length - 1));
    $('#pal-list').innerHTML = items.length
      ? items.map((it, i) => `<button class="pal-item ${i === S.pal.i ? 'on' : ''}" data-act="pal-run" data-i="${i}"><span class="pal-ico">${it.ico}</span><span class="pal-text"><b>${esc(it.t)}</b><small>${esc(it.s || '')}</small></span><span class="pal-enter">↵</span></button>`).join('')
      : '<div class="pal-empty">Sonuç yok</div>';
    const on = $('.pal-item.on');
    if (on) on.scrollIntoView({ block: 'nearest' });
  }
  function runPal(i) {
    const it = S.pal && S.pal.items[i];
    closePalette();
    if (it) it.run();
  }

  // ============================================================ araç işlemleri
  async function doFlush() {
    const r = await api.tool({ action: 'flushdns' });
    toast(r.ok ? 'DNS önbelleği temizlendi' : `Temizlenemedi: ${r.error}`, r.ok ? 'ok' : 'err');
  }
  async function doRenew() {
    const a = selAdapter();
    if (!a) return;
    if (!S.isAdmin) return adminSheet();
    if (!a.dhcp) return toast('Bu kart statik IP kullanıyor; DHCP yenileme yalnızca otomatik modda çalışır', 'info', 4500);
    toast(`${a.name}: DHCP adresi yenileniyor…`, 'info', 2500);
    const r = await api.tool({ action: 'renew', ifIndex: a.ifIndex });
    await refreshAdapters({ quiet: true });
    toast(r.ok ? `Yeni adres: ${primaryIp(selAdapter() || a) || '—'}` : `Yenilenemedi: ${r.error}`, r.ok ? 'ok' : 'err', 4000);
  }
  async function doToggleAdapter() {
    const a = selAdapter();
    if (!a) return;
    if (!S.isAdmin) return adminSheet();
    const disable = a.status !== 'Disabled';
    if (disable) {
      const ok = await confirmSheet({ title: `${a.name} devre dışı bırakılsın mı?`, text: 'Bu kart üzerinden olan bağlantı hemen kesilir. Buradan tekrar etkinleştirebilirsin.', ok: 'Devre dışı bırak', danger: true, icon: I.power });
      if (!ok) return;
    }
    const r = await api.tool({ action: disable ? 'disable' : 'enable', ifIndex: a.ifIndex });
    await wait(800);
    await refreshAdapters({ quiet: true });
    toast(r.ok ? `${a.name} ${disable ? 'devre dışı bırakıldı' : 'etkinleştirildi'}` : r.error, r.ok ? 'ok' : 'err');
  }
  async function doPublicIp() {
    S.tools.pubBusy = true;
    if (S.view === 'tools') renderView();
    const r = await api.publicIp();
    S.tools.pubBusy = false;
    if (r.ok) S.tools.pubIp = r.data; else toast(`Genel IP alınamadı: ${r.error}`, 'err');
    if (S.view === 'tools') renderView();
  }
  async function doPing() {
    const inp = $('#ping-host');
    if (inp) S.tools.pingHost = inp.value.trim();
    if (!S.tools.pingHost) return;
    S.tools.pingBusy = true;
    S.tools.ping = null;
    if (S.view === 'tools') renderView();
    const r = await api.ping({ host: S.tools.pingHost, count: 4 });
    S.tools.pingBusy = false;
    if (r.ok) S.tools.ping = r.data.results || []; else toast(r.error, 'err');
    if (S.view === 'tools') renderView();
  }

  function saveCurrentAsProfile() {
    const a = selAdapter();
    const d = a && S.drafts[a.ifIndex];
    if (!d) return openProfileEditor(null);
    openProfileEditor(null, draftToCfg(d));
  }

  function cfgText(a) {
    const c = adapterToConfig(a);
    return [
      `${a.name} (${a.desc})`,
      `Mod: ${a.dhcp ? 'DHCP' : 'Statik'}`,
      ...a.ips.map((x, i) => `IP ${i + 1}: ${x.ip}/${x.prefix} (${C.maskText(x.prefix)})`),
      `Ağ geçidi: ${c.gateway || '—'}`,
      `DNS: ${a.dns.join(', ') || '—'}${a.staticDns ? ' (özel)' : ' (otomatik)'}`,
      `MAC: ${a.mac || '—'}`,
    ].join('\n');
  }

  async function importProfiles() {
    const r = await api.importProfiles();
    if (!r.ok) { if (!r.canceled) toast(`İçe aktarılamadı: ${r.error}`, 'err'); return; }
    let n = 0;
    for (const raw of r.profiles) {
      if (!raw || typeof raw.name !== 'string') continue;
      const cfg = { mode: raw.mode === 'static' ? 'static' : 'dhcp', ips: Array.isArray(raw.ips) ? raw.ips.filter((x) => x && C.parseIP(String(x.ip)) !== null && +x.prefix >= 1 && +x.prefix <= 32).map((x) => ({ ip: String(x.ip), prefix: +x.prefix })) : [], gateway: C.parseIP(String(raw.gateway || '')) !== null ? String(raw.gateway) : '', metric: /^\d{1,4}$/.test(String(raw.metric || '')) ? String(raw.metric) : '', dnsMode: raw.dnsMode === 'manual' ? 'manual' : 'auto', dns: Array.isArray(raw.dns) ? raw.dns.map(String).filter((x) => C.parseIP(x) !== null) : [] };
      if (cfg.mode === 'static' && !cfg.ips.length) continue;
      const id = S.profiles.some((p) => p.id === raw.id) || !raw.id ? uid() : String(raw.id);
      S.profiles.push({ id, name: raw.name.slice(0, 40), icon: PI.list[raw.icon] ? raw.icon : PI.of({ emoji: raw.emoji, name: raw.name, mode: raw.mode }), color: COLORS[raw.color] ? raw.color : 'blue', favorite: !!raw.favorite, adapterHint: String(raw.adapterHint || ''), created: Date.now(), ...cfg });
      n++;
    }
    saveProfiles();
    render();
    toast(n ? `${n} profil içe aktarıldı` : 'Dosyada geçerli profil bulunamadı', n ? 'ok' : 'err');
  }

  // ============================================================ ortak yardımcılar (yeni özellikler)
  // netsh çıktısı OEM kod sayfasında gelir; ASCII dışı harfleri "?" sayarak karşılaştır
  const looseSsid = (s) => String(s || '').replace(/[^\x20-\x7e]/g, '?').trim();
  function notify(title, body, o = {}) {
    inboxAdd(title, body, o);
    if (S.settings.notify === false) return;
    try { const n = new Notification(window.T(title), { body: window.T(body || '') }); n.onclick = () => api.showWindow(); } catch (_) { /* yoksay */ }
  }
  function fmtDur(ms) {
    const s = Math.max(1, Math.round(ms / 1000));
    if (s < 60) return `${s} sn`;
    if (s < 3600) return `${Math.floor(s / 60)} dk ${s % 60} sn`;
    return `${Math.floor(s / 3600)} sa ${Math.floor((s % 3600) / 60)} dk`;
  }
  const gwOf = (a) => { const g = a && a.gateways.find((x) => x.gw && x.gw !== '0.0.0.0'); return g ? g.gw : ''; };
  function internetAdapter() {
    const score = (a) => a.ifMetric + Math.min(...a.gateways.map((g) => g.metric));
    return S.adapters.filter((a) => a.status === 'Up' && gwOf(a)).sort((x, y) => score(x) - score(y))[0] || null;
  }
  const profileCfg = (p) => ({ mode: p.mode, ips: p.ips || [], gateway: p.gateway || '', metric: p.metric || '', dnsMode: p.dnsMode, dns: p.dns || [] });
  const tile = (k, v, s) => `<div class="tile"><span>${k}</span><b class="mono">${v}</b><small>${s}</small></div>`;
  // ------------------------------------------------------------ yuvarlanan sayılar (iOS numericText benzeri)
  // R('anahtar', değer) ile işaretlenen sayı değişince yalnızca değişen rakamlar kayarak yenilenir.
  const rollMem = {};
  // soft: sık değişen canlı değerler için kaymasız, yumuşak geçiş
  const R = (key, v, soft = false) => `<span class="roll${soft ? ' soft' : ''}" data-roll="${key}">${esc(String(window.T ? window.T(String(v)) : v))}</span>`;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const numOf = (t) => parseFloat(String(t).replace(',', '.').replace(/[^\d.-]/g, ''));
  function rollTo(el, text) {
    text = String(text);
    const key = el.dataset.roll;
    const prev = rollMem[key];
    rollMem[key] = text;
    el.setAttribute('aria-label', text);
    if (prev == null || prev === text || reduceMotion.matches || document.hidden) { el.textContent = text; return; }
    const dir = numOf(text) < numOf(prev) ? -1 : 1;
    const len = Math.max(prev.length, text.length);
    const a = prev.padStart(len, ' ');
    const b = text.padStart(len, ' ');
    let html = '';
    let k = 0;
    for (let i = 0; i < len; i++) {
      const o = a[i];
      const n = b[i];
      if (n === ' ') continue;
      if (o === n) { html += `<span class="rd">${esc(n)}</span>`; continue; }
      const d = `style="--dir:${dir};--d:${k++ * 60}ms"`;
      html += o === ' '
        ? `<span class="rd mv" ${d}><span class="rd-n">${esc(n)}</span></span>`
        : `<span class="rd mv" ${d}><span class="rd-o" aria-hidden="true">${esc(o)}</span><span class="rd-n">${esc(n)}</span></span>`;
    }
    el.innerHTML = html;
  }
  // Yeni eklenen her [data-roll] öğesini yakalar: sayfa/kart yeniden çizilse de önceki değerden kayar
  const rollObs = new MutationObserver((recs) => {
    const seen = new Set();
    for (const r of recs) {
      for (const n of r.addedNodes) {
        if (n.nodeType !== 1) continue;
        if (n.matches('[data-roll]')) seen.add(n);
        n.querySelectorAll('[data-roll]').forEach((x) => seen.add(x));
        a11yFix(n);
      }
    }
    seen.forEach((el) => { if (el.isConnected && !el.dataset.rolled) { el.dataset.rolled = '1'; rollTo(el, el.textContent); } });
    rollObs.takeRecords();
  });

  const paintCache = {};
  function paint(sel, html, force = false) {
    const el = $(sel);
    if (!el || (!force && paintCache[sel] === html)) return;
    paintCache[sel] = html;
    el.innerHTML = html;
  }

  // ============================================================ 1) otomatik profil (Wi-Fi ağına göre)
  let seenSsid = null;
  let autoBusy = false;
  async function onSsidChange(ssid) {
    ssid = ssid || '';
    if (ssid === seenSsid) return;
    if (seenSsid !== null) {
      logEvent('net', ssid ? `${ssid} ağına bağlanıldı` : `${seenSsid || 'Wi-Fi'} bağlantısı kesildi`, ssid && seenSsid ? `Önceki ağ: ${seenSsid}` : '');
      setTimeout(secCheck, 3000);
    }
    seenSsid = ssid;
    S.ssid = ssid;
    if (S.view === 'wifi') paint('#wifi-list', wifiListHtml());
    if (!ssid || autoBusy) return;
    autoBusy = true;
    try {
      const p = S.profiles.find((x) => x.autoSsid && looseSsid(x.autoSsid) === looseSsid(ssid));
      const active = S.settings.autoActive;
      if (!p && !(active && looseSsid(active.ssid) !== looseSsid(ssid))) return;
      await wait(2500); // bağlantının oturmasını bekle
      await refreshAdapters({ quiet: true });
      const a = S.adapters.find((x) => x.ssid && looseSsid(x.ssid) === looseSsid(ssid)) || S.adapters.find((x) => kindOf(x) === 'wifi' && x.status === 'Up');
      if (!a) return;
      // Profilli bir ağdan profilsiz bir ağa geçildiyse: otomatik ayarlara (DHCP) dön
      const cfg = p ? profileCfg(p) : { mode: 'dhcp', ips: [], gateway: '', metric: '', dnsMode: 'auto', dns: [] };
      const label = p ? `Otomatik: ${p.name}` : 'Otomatik: DHCP\'ye dönüş';
      if (normCfg(cfg) === normCfg(adapterToConfig(a))) {
        S.settings.autoActive = p ? { ssid, profile: p.id } : null;
        saveSettings();
        return;
      }
      if (!S.isAdmin) { notify('Otomatik profil uygulanamadı', `“${p ? p.name : 'DHCP'}” için yönetici izni gerekli.`, { kind: 'auto', view: 'profiles' }); return; }
      const before = adapterToConfig(a);
      const r = await api.apply({ ifIndex: a.ifIndex, ...cfg });
      if (!r.ok) { notify('Otomatik profil uygulanamadı', r.error, { kind: 'auto', view: 'profiles' }); return; }
      pushHistory({ ifIndex: a.ifIndex, adapter: a.name, label, before, after: cfg });
      S.settings.autoActive = p ? { ssid, profile: p.id } : null;
      saveSettings();
      if (p) { p.lastUsed = Date.now(); saveProfiles(); }
      await wait(1500);
      await refreshAdapters({ reset: true, quiet: true });
      const msg = p ? `“${ssid}” ağı algılandı, ${p.name} uygulandı` : `“${ssid}” ağı için otomatik ayarlara (DHCP) dönüldü`;
      toast(msg, 'ok', 5000);
      notify(p ? `${p.name} uygulandı` : 'Otomatik ayarlara dönüldü', msg, { kind: 'auto', view: 'adapter' });
    } finally {
      autoBusy = false;
      // Uygulama sürerken ağ tekrar değiştiyse, son ağı da işle
      if (S.ssid !== ssid) { seenSsid = null; onSsidChange(S.ssid); }
    }
  }

  function setAutoProfile(ssid, id) {
    S.profiles.forEach((x) => { if (x.autoSsid && looseSsid(x.autoSsid) === looseSsid(ssid)) x.autoSsid = ''; });
    const p = id && S.profiles.find((x) => x.id === id);
    if (p) p.autoSsid = ssid;
    saveProfiles();
    renderSidebar();
    if (S.view === 'wifi') wfPaint();
    if (S.view === 'profiles') renderView();
    toast(p ? `“${ssid}” ağına her bağlandığında “${p.name}” uygulanacak` : `“${ssid}” için otomatik profil kaldırıldı`, 'ok', 4500);
  }

  function autoMenuItems(ssid, onPick) {
    const cur = S.profiles.find((x) => x.autoSsid && looseSsid(x.autoSsid) === looseSsid(ssid));
    return [
      { head: 'Bu ağa bağlanınca uygula' },
      ...S.profiles.map((p) => ({ icon: pIcon(p, 'mi-pi'), label: p.name, sub: summary(p), check: cur && cur.id === p.id, run: () => onPick(p.id) })),
      '-',
      { label: 'Otomatik uygulama yok', check: !cur, run: () => onPick(null) },
    ];
  }

  // ============================================================ 4) bağlantı izleme
  const MON_KEEP = 90;
  const MON_STATES = {
    unknown: { c: 'gray', t: 'Kontrol ediliyor…', d: 'Bağlantın test ediliyor.' },
    good: { c: 'green', t: 'Bağlantın iyi', d: 'Modem ve internet sorunsuz yanıt veriyor.' },
    slow: { c: 'orange', t: 'Bağlantı yavaş veya dengesiz', d: 'İnternet çalışıyor ama gecikme yüksek ya da paket kaybı var. Wi-Fi\'deysen modeme yaklaşmayı ya da kablo kullanmayı dene.' },
    nodns: { c: 'orange', t: 'DNS sorunu', d: 'İnternet var ama alan adları çözülemiyor, siteler açılmayabilir. DNS sunucusunu değiştirmek genelde çözer.' },
    noinet: { c: 'red', t: 'Modem çalışıyor, internet yok', d: 'Bilgisayar modeme ulaşıyor ama modem internete çıkamıyor. Modemi yeniden başlat, düzelmezse internet sağlayıcında arıza olabilir.' },
    nogw: { c: 'red', t: 'Modeme ulaşılamıyor', d: 'Bilgisayar ile modem arasında sorun var. Wi-Fi bağlantını ya da kabloyu kontrol et.' },
    offline: { c: 'red', t: 'Ağa bağlı değilsin', d: 'İnternete çıkışı olan bir ağa bağlı değilsin. Wi-Fi\'ye bağlan ya da kablo tak.' },
  };
  const isDown = (st) => ['offline', 'nogw', 'noinet'].includes(st);

  // Kesinti sayılması için en az bu kadar ardışık (TCP ile teyitli) başarısız ölçüm gerekir
  const DOWN_SAMPLES = 3;
  // Bundan kısa kopmalar bildirim göndermez ve kesinti geçmişine yazılmaz
  const NOTIFY_AFTER = 10000;

  async function monTick() {
    const M = S.mon;
    clearTimeout(M.timer);
    try {
      const a = internetAdapter();
      const gw = gwOf(a);
      M.gw = gw;
      M.adapter = a ? a.name : '';
      M.tick++;
      const checkDns = M.tick % 4 === 1;
      let s;
      if (!a) s = { t: Date.now(), gw: null, net: null, offline: true };
      else {
        const targets = [{ key: 'net', host: '1.1.1.1' }, { key: 'net2', host: '8.8.8.8' }];
        if (gw) targets.unshift({ key: 'gw', host: gw });
        const r = await api.diag({ targets, dnsHost: checkDns ? 'www.msftconnecttest.com' : '', timeout: 1500 });
        if (r.ok) {
          const p = (k) => (r.data.pings || []).find((x) => x.key === k);
          const g = p('gw'), n1 = p('net'), n2 = p('net2');
          s = { t: Date.now(), gw: g ? (g.ok ? g.ms : null) : undefined, net: n1 && n1.ok ? n1.ms : n2 && n2.ok ? n2.ms : null };
          if (s.net === null) {
            // Ping (ICMP) düştü. Modemler ve Wi-Fi taramaları ping'i sık sık geciktirir;
            // gerçek bir bağlantıyla (TCP) teyit et, internet çalışıyorsa kesinti sayma.
            const c = await api.netCheck();
            if (c.ok && c.data.up) { s.net = c.data.ms; s.viaTcp = true; }
          }
          if (checkDns && r.data.dns) M.dnsFail = r.data.dns.ok ? 0 : (M.dnsFail || 0) + 1;
        } else s = { t: Date.now(), gw: null, net: null, err: true };
      }
      M.samples.push(s);
      if (M.samples.length > MON_KEEP) M.samples.shift();
      hourAdd(s);
      // Hız testi hattı doldurur; ping kayıpları gerçek kesinti sayılmasın
      if (!s.err && !S.speed.busy) monEvaluate();
      paintMonitor();
    } catch (_) { /* bir sonraki turda tekrar dene */ }
    // Şüpheli durumda (kayıp ya da kesinti) daha sık ölç: süre doğru hesaplansın
    const last = S.mon.samples[S.mon.samples.length - 1];
    const suspect = S.mon.down || (last && last.net === null);
    const fast = suspect || (S.view === 'connection' && document.hasFocus());
    S.mon.timer = setTimeout(monTick, fast ? 2000 : 6000);
  }

  function monEvaluate() {
    const M = S.mon;
    const sm = M.samples.filter((x) => !x.err);
    const cur = sm[sm.length - 1];
    const tail = sm.slice(-DOWN_SAMPLES);
    const full = tail.length === DOWN_SAMPLES;
    let st;
    if (full && tail.every((x) => x.offline)) st = 'offline';
    else if (cur.offline) st = M.state; // tek ölçüm: kesinleşmedi
    else if (full && tail.every((x) => x.net === null)) st = tail.slice(-2).every((x) => x.gw === null) ? 'nogw' : 'noinet';
    else if (cur.net === null) st = M.state; // kesinleşmedi: önceki durumu koru
    else if ((M.dnsFail || 0) >= 2) st = 'nodns';
    else {
      const recent = sm.slice(-10).filter((x) => !x.offline);
      const loss = recent.filter((x) => x.net === null || x.viaTcp).length / (recent.length || 1);
      const okv = recent.filter((x) => typeof x.net === 'number').map((x) => x.net);
      const avg = okv.reduce((a, b) => a + b, 0) / (okv.length || 1);
      st = avg > 150 || loss >= 0.3 ? 'slow' : 'good';
    }
    const now = Date.now();
    if (isDown(st) && !isDown(M.state)) {
      // Kesinti ilk başarısız ölçümden başlar
      M.down = { start: tail[0] ? tail[0].t : now, kind: st, notified: false };
    }
    if (isDown(st) && M.down) {
      M.down.kind = st;
      if (!M.down.notified && now - M.down.start >= NOTIFY_AFTER) {
        M.down.notified = true;
        notify('İnternet bağlantısı koptu', MON_STATES[st].t, { kind: 'outage', view: 'connection' });
        chime('down');
      }
    } else if (!isDown(st) && M.down) {
      // Bitiş: son başarısız ölçüm ile ilk başarılı ölçümün ortası (gerçek süreye en yakın tahmin)
      const lastFail = [...sm].reverse().find((x) => x.t < cur.t && (x.net === null || x.offline));
      const o = { start: M.down.start, end: lastFail ? Math.round((lastFail.t + now) / 2) : now, kind: M.down.kind };
      if (M.down.notified || o.end - o.start >= NOTIFY_AFTER) {
        S.outages.unshift(o);
        S.outages = S.outages.slice(0, 500);
        api.storeSet('outages', S.outages);
      }
      if (M.down.notified) { notify('Bağlantı geri geldi', `Kesinti ${fmtDur(o.end - o.start)} sürdü.`, { kind: 'back', view: 'connection' }); chime('up'); }
      M.down = null;
    }
    M.state = st;
  }

  const MON_SHORT = { good: 'Bağlantı iyi', slow: 'Yavaş / dengesiz', nodns: 'DNS sorunu', noinet: 'İnternet yok', nogw: 'Modeme ulaşılamıyor', offline: 'Bağlı değil', unknown: 'Kontrol ediliyor…' };
  // Kenar çubuğu başlığı: canlı bağlantı durumu ve bağlı ağ
  function brandSub() {
    const st = MON_STATES[S.mon.state] || MON_STATES.unknown;
    const a = internetAdapter();
    const where = S.ssid || (a ? a.name : '');
    return `<i class="mon-dot c-${st.c}"></i><span>${esc(MON_SHORT[S.mon.state] || st.t)}${where && S.mon.state !== 'offline' ? ` · ${esc(where)}` : ''}</span>`;
  }
  // Uygulama adı: "Swatch it" yazı tipinden (Samuel Park) vektöre çevrilmiş "Vela"
  const WORDMARK = `<svg class="wordmark" viewBox="0 0 197.2 80" role="img" aria-label="Vela"><path fill="currentColor" d="M0 18L9.35 18L25.5 57.01L41.65 18L51 18L25.5 79.6L25.5 79.6ZM111.28 61.32A30.9 30.9 0 1 1 114.1 51.55L103.82 51.55A20.72 20.72 0 1 0 99.28 61.32ZM61.68 44.45H104.82V51.55H61.68ZM120.3 10.5L129.9 0V78H120.3ZM135.4 48A30.9 30.9 0 1 1 197.2 48A30.9 30.9 0 1 1 135.4 48ZM145.58 48A20.72 20.72 0 1 0 187.02 48A20.72 20.72 0 1 0 145.58 48ZM187.6 28.5L190.27 25.58L197.2 18V78H187.6Z"/></svg>`; // Vela'ya özel çizim: "Yelken"
  function paintMonitor() {
    pushMini();
    paint('#brand-sub', brandSub());
    const dot = $('.sb-item[data-view="connection"] .mon-dot');
    if (dot) dot.className = `mon-dot c-${MON_STATES[S.mon.state].c}`;
    if (S.view !== 'connection') return;
    paint('#mon-top', monTopHtml());
    paint('#mon-graph', graphHtml());
    paint('#mon-out', outagesHtml());
  }

  function monActions(st) {
    const ts = `<button class="btn primary sm" data-act="troubleshoot">${I.search}<span>Sorunu bul ve çöz</span></button>`;
    if (['nogw', 'noinet', 'offline', 'nodns'].includes(st)) return ts + monActionsBase(st);
    return monActionsBase(st);
  }
  function monActionsBase(st) {
    if (st === 'nodns') return `<button class="btn primary sm" data-act="fix-dns">${I.bolt}<span>DNS'i Cloudflare yap</span></button>`;
    if (st === 'noinet' && S.mon.gw) return `<button class="btn sm" data-act="open-url" data-url="http://${esc(S.mon.gw)}">${I.external}<span>Modem arayüzünü aç</span></button>`;
    if (st === 'nogw') return `<button class="btn sm" data-act="renew-internet">${I.refresh}<span>IP adresini yenile</span></button><button class="btn sm" data-act="ncpa">${I.external}<span>Ağ bağlantıları</span></button>`;
    if (st === 'slow') return `<button class="btn sm" data-act="speed-start">${I.gauge}<span>Hız testi yap</span></button>`;
    if (st === 'offline') return `<button class="btn sm" data-act="nav" data-view="wifi">${I.wifi}<span>Wi-Fi ağlarım</span></button><button class="btn sm" data-act="ncpa">${I.external}<span>Ağ bağlantıları</span></button>`;
    return '';
  }

  function monTopHtml() {
    const M = S.mon;
    const st = MON_STATES[M.state];
    const sm = M.samples.filter((x) => !x.err);
    const okNet = sm.slice(-5).filter((x) => typeof x.net === 'number').map((x) => x.net);
    const netAvg = okNet.length ? Math.round(okNet.reduce((a, b) => a + b, 0) / okNet.length) : null;
    const lastGw = [...sm].reverse().find((x) => x.gw !== undefined && !x.offline);
    const gwMs = lastGw && typeof lastGw.gw === 'number' ? lastGw.gw : null;
    const valid = sm.filter((x) => !x.offline);
    const loss = valid.length ? Math.round((valid.filter((x) => x.net === null || x.viaTcp).length / valid.length) * 100) : null;
    const week = S.outages.filter((o) => o.start > Date.now() - 7 * 864e5);
    const badge = M.state === 'good' ? I.check : M.state === 'unknown' ? '<span class="spinner"></span>' : ['slow', 'nodns'].includes(M.state) ? I.alert : I.x;
    const acts = monActions(M.state);
    return `<div class="mon-hero c-${st.c}">
        <div class="mon-badge">${badge}</div>
        <div class="mon-text"><h2>${st.t}</h2><p>${st.d}</p>
          ${M.adapter ? `<small class="soft">${esc(M.adapter)}${M.gw ? ` · modem <span class="mono">${esc(M.gw)}</span>` : ''}</small>` : ''}
          ${acts ? `<div class="mon-actions">${acts}</div>` : ''}</div>
        ${healthHtml()}
      </div>
      ${openWifiBanner()}
      <div class="tiles">
        ${tile('Modem gecikmesi', gwMs !== null ? `${R('mon-gw', gwMs, true)}<small> ms</small>` : '—', 'Bilgisayar ⇄ modem')}
        ${tile('İnternet gecikmesi', netAvg !== null ? `${R('mon-net', netAvg, true)}<small> ms</small>` : '—', 'Son ölçümlerin ortalaması')}
        ${tile('Paket kaybı', loss !== null ? `%${R('mon-loss', loss, true)}` : '—', 'Son 3 dakika')}
        ${tile('Kesinti', M.down ? 'Şu an' : week.length ? R('mon-out', week.length) : 'Yok', M.down ? fmtDur(Date.now() - M.down.start) + ' sürüyor' : 'Son 7 gün')}
      </div>`;
  }

  function graphHtml() {
    const sm = S.mon.samples;
    if (sm.length < 2) return '<div class="graph-empty"><span class="spinner"></span>Veri toplanıyor…</div>';
    const W = 600, H = 150;
    const vals = sm.flatMap((s) => [s.net, s.gw]).filter((v) => typeof v === 'number');
    const max = Math.max(40, ...vals) * 1.2;
    const off = MON_KEEP - sm.length;
    const X = (i) => ((i + off) / (MON_KEEP - 1)) * W;
    const Y = (v) => H - (v / max) * (H - 10) - 2;
    const path = (key, area) => {
      let d = '';
      let run = [];
      const flush = () => {
        if (!run.length) return;
        const pts = run.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`);
        d += area ? `M${run[0][0].toFixed(1)},${H}L${pts.join('L')}L${run[run.length - 1][0].toFixed(1)},${H}Z` : `M${pts.join('L')}`;
        run = [];
      };
      sm.forEach((s, i) => { if (typeof s[key] === 'number') run.push([X(i), Y(s[key])]); else flush(); });
      flush();
      return d;
    };
    const bw = W / MON_KEEP;
    const fails = sm.map((s, i) => (s.net === null && !s.err ? `<rect x="${(X(i) - bw / 2).toFixed(1)}" y="0" width="${bw.toFixed(1)}" height="${H}" class="g-fail"/>` : '')).join('');
    return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="graph">
        <defs><linearGradient id="g-area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".28"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>
        <line x1="0" x2="${W}" y1="${Y(max / 2).toFixed(1)}" y2="${Y(max / 2).toFixed(1)}" class="g-grid"/>
        ${fails}<path d="${path('net', true)}" fill="url(#g-area)"/><path d="${path('gw')}" class="g-gw"/><path d="${path('net')}" class="g-net"/></svg>
      <div class="g-axis"><span>${Math.round(max)} ms</span><span>${Math.round(max / 2)} ms</span><span>şimdi</span></div>`;
  }

  function outagesHtml() {
    const M = S.mon;
    const rows = [];
    if (M.down) rows.push(`<div class="kv"><span class="k"><i class="mon-dot c-red"></i>${MON_STATES[M.down.kind].t}</span><span class="v">${timeOf(M.down.start)}'den beri · ${fmtDur(Date.now() - M.down.start)}</span></div>`);
    for (const o of S.outages.slice(0, 8)) {
      const day = new Date(o.start).toDateString() === new Date().toDateString() ? 'Bugün' : new Date(o.start).toLocaleDateString(LOC(), { day: 'numeric', month: 'short' });
      rows.push(`<div class="kv"><span class="k"><i class="mon-dot c-gray"></i>${MON_STATES[o.kind].t}</span><span class="v">${day} ${timeOf(o.start)} · ${fmtDur(o.end - o.start)}</span></div>`);
    }
    return rows.length ? rows.join('') : '<p class="empty-mini">Kayıtlı kesinti yok. Uygulama açıkken (tepside de) bağlantın izlenir; 10 saniyeden uzun bir kopma olursa bildirim alırsın.</p>';
  }

  // ============================================================ 5) hız testi
  function verdict(d) {
    if (d >= 100) return 'Çok hızlı: her iş için fazlasıyla yeterli.';
    if (d >= 25) return 'Hızlı: 4K video ve görüntülü görüşme rahat.';
    if (d >= 10) return 'Orta: HD video için yeterli, büyük indirmeler zaman alır.';
    return 'Yavaş: video ve görüntülü görüşmelerde takılma olabilir.';
  }
  const GAUGE_L = Math.PI * 80;
  const gaugeOffset = (mbps) => (GAUGE_L * (1 - Math.min(1, Math.log10(1 + Math.max(0, mbps)) / Math.log10(1001)))).toFixed(1);
  const fmtMbps = (m) => (m >= 100 ? String(Math.round(m)) : m.toFixed(1));
  const step3 = (k, v, on) => `<div class="s3 ${on ? 'on' : v ? 'done' : ''}"><span>${k}</span><b class="mono">${v || (on ? '…' : '—')}</b></div>`;
  function speedSteps(lv) {
    return step3('Gecikme', lv.ping != null ? `${lv.ping} ms` : '', lv.phase === 'ping')
      + step3('İndirme', lv.down != null ? `${fmtMbps(lv.down)} Mbps` : '', lv.phase === 'down')
      + step3('Yükleme', '', lv.phase === 'up');
  }
  const PHASE = { ping: 'Gecikme ölçülüyor', down: 'İndirme hızı', up: 'Yükleme hızı' };

  function speedCardHtml() {
    const sp = S.speed;
    const lv = sp.live || {};
    const last = sp.history[0];
    if (sp.busy) {
      const m = lv.phase === 'ping' ? 0 : lv.mbps || 0;
      return `<div class="speed-run">
          <div class="gauge"><svg viewBox="0 0 200 112"><path class="gg-bg" d="M20 100 A80 80 0 0 1 180 100"/><path class="gg-fg" d="M20 100 A80 80 0 0 1 180 100" stroke-dasharray="${GAUGE_L.toFixed(1)}" stroke-dashoffset="${gaugeOffset(m)}"/></svg>
            <div class="gauge-val"><b class="mono roll soft" id="gv-num" data-roll="gv">${lv.phase === 'ping' ? '…' : fmtMbps(m)}</b><small>Mbps</small><span id="gv-label">${PHASE[lv.phase] || 'Hazırlanıyor'}</span></div></div>
          <div class="speed-steps" id="gv-steps">${speedSteps(lv)}</div>
          <button class="btn" data-act="speed-cancel">${I.x}<span>Durdur</span></button></div>`;
    }
    if (!last) {
      return `<div class="speed-intro"><span class="tc-ico blue big">${I.gauge}</span>
        <div><h3>İnternetin ne kadar hızlı?</h3><p>Yaklaşık 20 saniye sürer. Test için Cloudflare'in hız testi sunucuları kullanılır.</p></div>
        <div class="speed-btns"><button class="select-btn sm" data-act="auto-speed-menu" title="Otomatik hız testi">${I.clock}<span>Otomatik: ${autoSpeedLabel()}</span>${I.chevronDown}</button><button class="btn primary" data-act="speed-start">${I.gauge}<span>Testi başlat</span></button></div></div>`;
    }
    return `<div class="speed-res">
        <div class="sr-tiles">
          <div class="sr"><span>${I.download}İndirme</span><b class="mono">${R('sp-down', fmtMbps(last.down))}</b><small>Mbps</small></div>
          <div class="sr"><span>${I.upload}Yükleme</span><b class="mono">${R('sp-up', fmtMbps(last.up))}</b><small>Mbps</small></div>
          <div class="sr"><span>${I.activity}Gecikme</span><b class="mono">${R('sp-ping', last.ping)}</b><small>ms · titreşim ${last.jitter} ms</small></div>
        </div>
        <div class="sr-foot"><p><b>${verdict(last.down)}</b><br><span class="soft">${relTime(last.time)} ölçüldü</span></p>
          <div class="speed-btns"><button class="select-btn sm" data-act="auto-speed-menu" title="Otomatik hız testi">${I.clock}<span>Otomatik: ${autoSpeedLabel()}</span>${I.chevronDown}</button><button class="btn primary" data-act="speed-start">${I.refresh}<span>Tekrar test et</span></button></div></div>
        ${sp.history.length > 1 ? `<div class="sr-hist"><div class="sr-hist-h">Önceki testler</div>${sp.history.slice(1, 6).map((h) => `<div><span class="soft">${relTime(h.time)}${h.auto ? ' · otomatik' : ''}</span><span class="mono">↓ ${fmtMbps(h.down)} · ↑ ${fmtMbps(h.up)} Mbps · ${h.ping} ms</span></div>`).join('')}</div>` : ''}
      </div>`;
  }

  function paintSpeed() {
    const card = $('#speed-card');
    if (!card) return;
    const lv = S.speed.live || {};
    if (S.speed.busy && $('.speed-run', card)) {
      // Göstergeyi yerinde güncelle: animasyon kesilmesin
      const m = lv.phase === 'ping' ? 0 : lv.mbps || 0;
      $('.gg-fg', card).setAttribute('stroke-dashoffset', gaugeOffset(m));
      rollTo($('#gv-num'), lv.phase === 'ping' ? '…' : fmtMbps(m));
      $('#gv-label').textContent = PHASE[lv.phase] || 'Hazırlanıyor';
      $('#gv-steps').innerHTML = speedSteps(lv);
      return;
    }
    card.innerHTML = speedCardHtml();
  }

  async function startSpeed({ silent = false } = {}) {
    if (S.speed.busy) return;
    if (!silent && S.view !== 'connection') setView('connection');
    S.speed.busy = true;
    S.speed.live = { phase: 'ping' };
    delete rollMem.gv;
    paintSpeed();
    const r = await api.speedRun();
    S.speed.busy = false;
    S.speed.live = null;
    if (r.ok) {
      S.speed.history.unshift(silent ? { ...r.data, auto: true } : r.data);
      S.speed.history = S.speed.history.slice(0, 200);
      hourSpeed(r.data);
      if (S.view === 'connection') paint('#hist-card', historyHtml(), true);
      api.storeSet('speed', S.speed.history);
    } else if (!r.cancelled && !silent) toast(r.error || 'Hız testi başarısız', 'err');
    paintSpeed();
  }

  function viewConnection() {
    Object.keys(paintCache).forEach((k) => delete paintCache[k]);
    const miniOn = !!S.settings.mini;
    return `<div class="page-head"><div><h1>Ana Sayfa</h1><p>Bağlantını canlı izle, hızını ölç, ne kadar veri kullandığını gör.</p></div>
        <div class="page-actions"><button class="btn ${miniOn ? 'on' : ''}" data-act="mini-toggle" aria-pressed="${miniOn}">${I.mini}<span class="lbl">${miniOn ? 'Mini pencereyi kapat' : 'Mini pencere'}</span></button>
        <button class="btn" data-act="troubleshoot">${I.search}<span class="lbl">İnternetim neden yok?</span></button></div></div>
      <div class="home">
      <div id="mon-top" class="p-st">${monTopHtml()}</div>
      <div class="cols eq">
        <section class="group p-lat"><div class="group-head"><h3>Gecikme · son 3 dakika</h3>
          <span class="sub legend"><i class="lg net"></i>İnternet <i class="lg gw"></i>Modem <i class="lg fail"></i>Kesinti</span></div>
          <div class="card graph-card" id="mon-graph">${graphHtml()}</div></section>
        <section class="group p-live"><div class="group-head"><h3>Anlık veri akışı</h3><span class="sub">Son 90 saniye</span></div>
          <div class="card tr-live" id="tr-live">${trLiveHtml()}</div></section>
      </div>
      <div id="tr-today" class="p-td">${trTodayHtml()}</div>
      <div class="cols">
        <div class="col">
          <section class="group p-speed"><div class="group-head"><h3>Hız Testi</h3><span class="sub">İndirme, yükleme ve gecikme</span></div>
            <div class="card" id="speed-card">${speedCardHtml()}</div></section>
          <section class="group p-hist"><div class="group-head"><h3>Hız ve kesinti geçmişi</h3><span class="sub">Hızın ve kesintilerin zaman içinde</span></div>
            <div class="card pad" id="hist-card">${historyHtml()}</div></section>
        </div>
        <div class="col">
          <section class="group p-days"><div class="group-head"><h3>Son 14 gün</h3><span class="sub">Bu bilgisayarın günlük internet kullanımı</span></div>
            <div class="card pad" id="tr-days">${trDaysHtml()}</div></section>
          <section class="group p-quota"><div class="group-head"><h3>Aylık kota</h3></div><div class="card pad" id="tr-quota">${trQuotaHtml()}</div></section>
          <section class="group p-out"><div class="group-head"><h3>Son kesintiler</h3></div>
            <div class="card list" id="mon-out">${outagesHtml()}</div></section>
        </div>
      </div>
      <section class="group p-apps"><div class="group-head" id="tr-apps-head">${appsHeadHtml()}</div><div class="card list" id="tr-apps">${appsHtml()}</div>
        <p class="note">${I.info} Uygulamalar şu an açık olan bağlantılarına göre listelenir. Uzak sunucu adları ters DNS ile bulunur, bazıları görünmeyebilir.</p></section>
      </div>`;
  }

  // ============================================================ 2) ağdaki cihazlar
  function scanTarget() {
    const sel = selAdapter();
    const ok = (a) => a && a.status === 'Up' && realIps(a).length;
    const id = S.scan.pick;
    return (id && ok(adapterById(id)) && adapterById(id)) || (ok(sel) ? sel : null) || internetAdapter() || S.adapters.find(ok) || null;
  }
  function scanRange(a) {
    const x = scanIp(a);
    if (!x) return null;
    if (x.prefix >= 24 && x.prefix <= 30) {
      const inf = C.info(x.ip, x.prefix);
      const base = inf.network.split('.').slice(0, 3).join('.') + '.';
      return { base, from: C.parseIP(inf.first) & 255, to: C.parseIP(inf.last) & 255, prefix: x.prefix, label: `${inf.network}/${x.prefix}`, partial: false };
    }
    const base = x.ip.split('.').slice(0, 3).join('.') + '.';
    return { base, from: 1, to: 254, prefix: x.prefix, label: `${base}0/24`, partial: x.prefix < 24 };
  }

  async function runScan() {
    const a = scanTarget();
    if (!a || S.scan.busy) return;
    const range = scanRange(a);
    if (!range) return;
    S.scan.busy = true;
    if (S.view === 'devices') renderView();
    const r = await api.scan({ ...range, ifIndex: a.ifIndex });
    S.scan.busy = false;
    if (r.ok) { S.scan.res = { devices: r.data.devices || [], range, ifIndex: a.ifIndex, time: Date.now() }; recordScan(S.scan.res, a); }
    else toast(`Tarama başarısız: ${r.error}`, 'err');
    if (S.view === 'devices') renderView();
  }

  const devNames = () => S.settings.devNames || {};
  function devInfo(d, a) {
    const base = devGuess(d, a);
    const own = d.mac && devNames()[d.mac];
    if (!own) return base;
    const ico = base.ico !== 'device' ? base.ico : /telefon|phone|iphone|android/i.test(own) ? 'phone' : /yazıcı|printer/i.test(own) ? 'printer' : /laptop|bilgisayar|pc|mac/i.test(own) ? 'laptop' : 'device';
    return { ico, t: own, s: base.t !== 'Cihaz' && base.t !== own ? base.t : base.s, tag: base.tag };
  }
  function devGuess(d, a) {
    const host = d.name ? d.name.split('.')[0] : '';
    const rnd = d.mac && /^.[26AEae]/.test(d.mac);
    if (d.ip === gwOf(a)) return { ico: 'router', t: 'Modem / Router', s: host, tag: 'Ağ geçidi' };
    if (a.ips.some((x) => x.ip === d.ip)) return { ico: 'laptop', t: 'Bu bilgisayar', s: host, tag: 'Sen' };
    if (/iphone|ipad|android|galaxy|redmi|xiaomi|huawei|pixel|oppo|vivo|realme|phone/i.test(host)) return { ico: 'phone', t: host };
    if (/canon|epson|brother|printer|xerox|kyocera|^hp|laserjet/i.test(host)) return { ico: 'printer', t: host };
    if (/macbook|laptop|desktop|imac|^pc|-pc|lap/i.test(host)) return { ico: 'laptop', t: host };
    if (host) return { ico: 'device', t: host };
    if (rnd) return { ico: 'phone', t: 'Telefon veya tablet', s: 'Gizli (rastgele) MAC adresi kullanıyor' };
    return { ico: 'device', t: 'Cihaz' };
  }

  function freeIps(res, a) {
    const used = new Set(res.devices.map((d) => d.ip));
    a.ips.forEach((x) => used.add(x.ip));
    const gw = gwOf(a);
    if (gw) used.add(gw);
    const out = [];
    for (let k = res.range.from; k <= res.range.to; k++) { const ip = res.range.base + k; if (!used.has(ip)) out.push(k); }
    return out;
  }
  function compressRanges(nums) {
    const r = [];
    for (const n of nums) { const l = r[r.length - 1]; if (l && n === l[1] + 1) l[1] = n; else r.push([n, n]); }
    return r;
  }

  function viewDevices() {
    const a = scanTarget();
    const head = (sub, actions = '') => `<div class="page-head"><div><h1>Ağdaki Cihazlar</h1><p>${sub}</p></div><div class="page-actions">${actions}</div></div>`;
    if (!a && S.loading) return head('Ağ bilgileri okunuyor…') + '<div class="empty"><span class="spinner"></span></div>';
    if (!a) return head('Ağı taramak için bir ağa bağlı olmalısın.') + emptyHtml(ILL.unplugged, 'Bağlı ağ yok', 'Wi-Fi\'ye bağlan ya da kablo tak, sonra tekrar dene.');
    const range = scanRange(a);
    const ups = S.adapters.filter((x) => x.status === 'Up' && realIps(x).length);
    const nets = realIps(a);
    const actions = `${nets.length > 1 ? `<button class="btn" data-act="scan-net" title="Taranacak blok">${I.layers}<span class="lbl mono">${esc(range.label)}</span>${I.chevronDown}</button>` : ''}${ups.length > 1 ? `<button class="btn" data-act="scan-pick">${I[kindOf(a)]}<span class="lbl">${esc(a.name)}</span>${I.chevronDown}</button>` : ''}
      <button class="btn primary" data-act="scan" ${S.scan.busy ? 'disabled' : ''}>${S.scan.busy ? '<span class="spinner"></span>' : I.radar}<span>${S.scan.res ? 'Yeniden tara' : 'Tara'}</span></button>`;
    const sub = `${esc(a.name)} · <span class="mono">${esc(range.label)}</span> ağı`;
    let body = favSectionHtml();
    if (range.partial) body += `<div class="banner warn">${I.info}<span>Ağın büyük (/${range.prefix}). Yalnızca bu bilgisayarın bulunduğu <b class="mono">${esc(range.label)}</b> bölümü taranır.</span></div>`;
    const res = S.scan.res && S.scan.res.ifIndex === a.ifIndex && S.scan.res.range.label === range.label ? S.scan.res : null;
    if (S.scan.busy) {
      body += `<div class="card scan-busy"><div class="radar">${I.radar}</div><div><b>${range.to - range.from + 1} adres taranıyor…</b><p class="soft">Birkaç saniye sürer. Cihazlar ve boş adresler bulunuyor.</p></div><div class="bar"><i></i></div></div>`;
    } else if (!res) {
      body += emptyHtml(ILL.radar, 'Ağını tara', 'Bu ağdaki modem, telefon, yazıcı gibi cihazları ve kullanabileceğin boş IP adreslerini bul.', `<button class="btn primary" data-act="scan">${I.radar}<span>Taramayı başlat</span></button>`);
    }
    if (res && !S.scan.busy) {
      const free = freeIps(res, a);
      const pref = [...free.filter((k) => k >= 200), ...free.filter((k) => k >= 100 && k < 200), ...free.filter((k) => k < 100)].slice(0, 16).sort((x, y) => x - y);
      const devs = [...res.devices].sort((x, y) => (C.parseIP(x.ip) || 0) - (C.parseIP(y.ip) || 0));
      body += `<div class="tiles three">
          ${tile('Bulunan cihaz', R('dev-n', devs.length), 'Modem ve bu bilgisayar dahil')}
          ${tile('Boş görünen adres', R('dev-free', free.length), `${range.to - range.from + 1} adresten`)}
          ${tile('Son tarama', relTime(res.time), timeOf(res.time))}
        </div>
        <div class="page-tabs">${seg('devmode', 'mode', [['list', `Liste · ${devs.length}`], ['map', 'Harita'], ['free', `Boş IP adresleri · ${free.length}`]], S.scan.mode || 'list')}</div>`;
      const mode = S.scan.mode || 'list';
      if (mode === 'map') body += `<div class="card map-card">${mapHtml(devs, a)}</div><p class="note">${I.info} Bir cihaza tıklayarak ad verebilir, IP'sini kopyalayabilir ya da ping atabilirsin.</p>`;
      else if (mode === 'free') {
        body += `<section class="group"><div class="group-head"><h3>Önerilen boş adresler</h3><span class="sub">Birine tıkla, statik IP olarak forma eklensin</span></div>
          <div class="card pad">
            <div class="chips">${pref.map((k) => `<button class="chip ip-chip mono" data-act="use-free-ip" data-ip="${esc(res.range.base + k)}">${esc(res.range.base + k)}</button>`).join('') || '<span class="soft">Boş adres bulunamadı.</span>'}</div>
            ${free.length ? `<p class="note">Tüm boş aralıklar: <span class="mono">${compressRanges(free).map(([x, y]) => (x === y ? `.${x}` : `.${x}–.${y}`)).join(', ')}</span></p>` : ''}
            <p class="note">${I.info} Ping'e yanıt vermeyen kapalı cihazlar boş görünebilir. Uygularken ayrıca çakışma kontrolü yapılır.</p>
          </div></section>`;
      } else {
        const rows = Math.ceil(devs.length / 2);
        body += `<div class="card list dev-list" style="--rows:${rows}">${devs.map((d, di) => {
            const inf = devInfo(d, a);
            return `<button class="dev ${di === rows ? 'c2top' : ''}" data-act="dev-menu" data-ip="${esc(d.ip)}" data-mac="${esc(d.mac)}">
              <span class="dev-ico i-${inf.ico}">${I[inf.ico]}</span>
              <span class="dev-text"><b>${esc(inf.t)}${inf.tag ? ` <em class="badge">${inf.tag}</em>` : ''}${isNewDev(res, d) ? ' <em class="badge new">Yeni</em>' : ''}</b>
                <small><span class="mono">${esc(d.ip)}</span>${d.mac ? ` · <span class="mono">${esc(d.mac)}</span>` : ''}${inf.s ? ` · ${esc(inf.s)}` : ''}</small></span>
              <span class="dev-ms ${d.ms < 0 ? 'soft' : d.ms > 100 ? 'warn' : ''}">${d.ms < 0 ? 'uykuda' : `${d.ms} ms`}</span></button>`;
          }).join('')}</div><p class="note">${I.info} Ayrıntılar için bir cihaza tıkla. Cihazlara ad verirsen ağa yabancı biri katıldığında hemen fark edersin.</p>`;
      }
    }
    return head(sub, actions) + body;
  }

  function nameDevice(ip, mac) {
    sheet(`<div class="sheet-head"><h2>Cihaza ad ver</h2><p><span class="mono">${esc(ip)}</span> · <span class="mono">${esc(mac)}</span></p></div>
      <div class="sheet-body"><label class="fld"><span>Ad</span><input id="dev-name" value="${esc(devNames()[mac] || '')}" placeholder="ör. Salondaki TV, Annemin telefonu" maxlength="40"></label>
        <p class="note">Ad MAC adresine kaydedilir, IP değişse bile cihaz tanınır.</p></div>
      <div class="sheet-foot">${devNames()[mac] ? '<button class="btn ghost danger" data-act="dev-name-clear">Adı kaldır</button>' : ''}<span class="grow"></span>
        <button class="btn" data-act="sheet-close">Vazgeç</button><button class="btn primary" data-act="dev-name-save" data-mac="${esc(mac)}" data-primary>${I.check}<span>Kaydet</span></button></div>`,
    { cls: 'narrow', focus: '#dev-name' });
    S.devNameMac = mac;
  }
  function saveDevName(name) {
    const m = { ...devNames() };
    if (name) m[S.devNameMac] = name; else delete m[S.devNameMac];
    S.settings.devNames = m;
    saveSettings();
    closeSheet();
    if (S.view === 'devices') renderView();
  }

  function useFreeIp(ip) {
    const res = S.scan.res;
    const a = res && adapterById(res.ifIndex);
    if (!a) return;
    S.selIf = a.ifIndex;
    const d = S.drafts[a.ifIndex];
    d.mode = 'static';
    d.ips = [{ ip, mask: C.maskText(res.range.prefix) }];
    if (!d.gateway) d.gateway = gwOf(a);
    // DHCP'den gelen DNS, statik IP'ye geçince kaybolur: mevcut DNS'i koru
    if (d.dnsMode === 'auto' && a.dhcp && a.dns.length) { d.dnsMode = 'manual'; d.dns = a.dns.slice(0, 4); if (d.dns.length < 2) d.dns.push(''); }
    setView('adapter');
    toast(`${ip} forma eklendi. Kontrol edip “Uygula”ya bas.`, 'ok', 5000);
  }

  // ============================================================ 7) Wi-Fi ağları ve şifreleri
  const secLabel = (n) => {
    if (n.enterprise) return 'Kurumsal (802.1X)';
    const a = String(n.auth || '').toUpperCase();
    if (a === 'OPEN') return 'Şifresiz';
    if (a.includes('SAE') || a.includes('WPA3')) return 'WPA3';
    if (a.includes('WPA2')) return 'WPA2';
    if (a.includes('WPA')) return 'WPA';
    return a || 'Bilinmiyor';
  };

  async function loadWifi() {
    if (S.wifi.busy) return;
    S.wifi.busy = true;
    const r = await api.wifiList();
    S.wifi.busy = false;
    if (r.ok) { S.wifi.list = r.data.networks; S.wifi.admin = r.data.admin; } else { S.wifi.list = []; toast(`Wi-Fi ağları okunamadı: ${r.error}`, 'err'); }
    if (S.view === 'wifi') renderView();
  }

  function viewWifi() {
    const W = S.wifi;
    const head = `<div class="page-head"><div><h1>Wi-Fi Ağları</h1><p>Bu bilgisayarın kaydettiği ağlar, şifreleri ve otomatik profiller.</p></div>
      <div class="page-actions"><button class="btn" data-act="wifi-clean" ${W.list && W.list.length ? '' : 'disabled'} title="Uzun süredir kullanılmayan ve şifresiz kayıtlı ağları sil">${I.sparkle}<span class="lbl">Temizle</span></button><button class="btn" data-act="wifi-reload" ${W.busy ? 'disabled' : ''}>${W.busy ? '<span class="spinner"></span>' : I.refresh}<span class="lbl">Yenile</span></button></div></div>`;
    const search = '';
    const tabs = `<div class="wifi-tabs">${seg('wifitab', 'tab', [['saved', 'Kayıtlı ağlar'], ['signal', 'Sinyal ve kanallar'], ['map', 'Sinyal haritası']], W.tab)}${search}</div>`;
    if (W.tab === 'signal') return head.replace(/<div class="page-actions">[\s\S]*<\/div><\/div>$/, '</div>') + tabs + signalTabHtml();
    if (W.tab === 'map') return head.replace(/<div class="page-actions">[\s\S]*<\/div><\/div>$/, '</div>') + tabs + `<div id="sm-body">${sigMapHtml()}</div>`;
    return viewWifiSaved(head, tabs);
  }

  async function wifiQr(n) {
    const t = String(n.auth || '').toLowerCase() === 'open' ? 'nopass' : /wep/i.test(n.auth) ? 'WEP' : 'WPA';
    const e = (s) => String(s).replace(/([\\;,:"])/g, '\\$1');
    const text = `WIFI:T:${t};S:${e(n.ssid)};${t !== 'nopass' ? `P:${e(n.key)};` : ''};`;
    const r = await api.wifiQr(text);
    if (!r.ok) return toast('QR kod oluşturulamadı', 'err');
    sheet(`<div class="sheet-head center"><h2>${esc(n.name)}</h2><p>Telefonunun kamerasıyla okut, şifre yazmadan bağlansın.</p></div>
      <div class="sheet-body"><div class="qr-box">${r.data}</div>
        ${n.key ? `<button class="qr-pass" data-act="copy" data-text="${esc(n.key)}" title="Kopyala"><span class="soft">Şifre</span><b class="mono">${esc(n.key)}</b>${I.copy}</button>` : ''}</div>
      <div class="sheet-foot"><button class="btn primary" data-act="sheet-close" data-primary>Tamam</button></div>`, { cls: 'narrow' });
  }
  const wifiByName = (name) => (S.wifi.list || []).find((n) => n.name === name);

  // ============================================================ 3) Windows açılışında başlat
  async function loadStartup() {
    const r = await api.startupGet();
    S.startup = r.ok ? !!r.data.enabled : false;
    if (S.view === 'settings') renderView();
  }

  // ============================================================ A) "İnternetim neden yok?" sorun giderici
  const TS_STEPS = [
    ['adapter', 'Ağ bağlantısı'],
    ['ip', 'IP adresi'],
    ['gw', 'Modeme erişim'],
    ['net', 'İnternete erişim'],
    ['dns', 'Alan adı çözme (DNS)'],
    ['web', 'Web sitelerine erişim'],
  ];

  async function troubleshoot() {
    if (S.ts && S.ts.busy) return;
    S.ts = { busy: true };
    sheet(`<div class="sheet-head center"><div class="big-ico blue">${I.search}</div><h2>Bağlantın kontrol ediliyor</h2><p>Birkaç saniye sürer. Sorun bulunursa nasıl çözüleceğini göstereceğim.</p></div>
      <div class="sheet-body"><div class="steps">${TS_STEPS.map(([k, t]) => `<div class="step wait" data-step="ts-${k}"><span class="st-ico"></span><span>${t}</span><small></small></div>`).join('')}</div>
        <div id="ts-result"></div></div>
      <div class="sheet-foot" id="ts-foot"><button class="btn" data-act="sheet-close">Kapat</button></div>`, { cls: 'narrow' });
    const step = (k, st, note) => setStep(`ts-${k}`, st, note);
    const skipRest = (from) => { let on = false; for (const [k] of TS_STEPS) { if (k === from) on = true; else if (on) step(k, 'skip', 'Atlandı'); } };
    const finish = (res) => { S.ts = { busy: false, ...res }; renderTsResult(); };

    // 1) bağdaştırıcı
    step('adapter', 'run');
    await refreshAdapters({ quiet: true });
    const vis = S.adapters.filter((x) => !isVirtual(x));
    let a = internetAdapter() || vis.find((x) => x.status === 'Up') || null;
    if (!a) {
      const wifiA = vis.find((x) => kindOf(x) === 'wifi');
      const disabled = vis.find((x) => x.status === 'Disabled');
      step('adapter', 'fail', disabled && !vis.some((x) => x.status === 'Up') ? 'Ağ kartı kapalı' : 'Bağlı değil');
      skipRest('adapter');
      if (disabled && !vis.some((x) => x.status === 'Up')) return finish({ a: disabled, code: 'disabled' });
      return finish({ a: wifiA || null, code: 'nolink' });
    }
    step('adapter', 'ok', `${a.name}${a.ssid ? ` · ${a.ssid}` : ''}`);

    // 2) IP adresi
    step('ip', 'run');
    await wait(250);
    const ip = realIps(a)[0];
    if (!ip) { step('ip', 'fail', a.ips.length ? 'Modemden adres alınamadı' : 'Adres yok'); skipRest('ip'); return finish({ a, code: 'noip' }); }
    step('ip', 'ok', `${ip.ip}/${ip.prefix}`);

    // 3) modem
    step('gw', 'run');
    const gw = gwOf(a);
    let gwMs = null;
    if (!gw) { step('gw', 'fail', 'Ağ geçidi tanımlı değil'); skipRest('gw'); return finish({ a, code: 'nogwset' }); }
    const d = await api.diag({ targets: [{ key: 'gw', host: gw }, { key: 'net', host: '1.1.1.1' }], dnsHost: 'www.google.com', timeout: 1800 });
    const pg = d.ok ? (d.data.pings || []).find((x) => x.key === 'gw') : null;
    const pn = d.ok ? (d.data.pings || []).find((x) => x.key === 'net') : null;
    if (pg && pg.ok) { gwMs = pg.ms; step('gw', 'ok', `${gw} · ${pg.ms} ms`); } else step('gw', 'warn', 'Ping yanıtı yok');

    // 4) internet (ping ya da TCP)
    step('net', 'run');
    const c = await api.netCheck();
    const netUp = (pn && pn.ok) || (c.ok && c.data.up);
    if (!netUp) {
      step('net', 'fail', 'Yanıt yok');
      if (gwMs === null) setStep('ts-gw', 'fail', 'Modeme ulaşılamıyor');
      skipRest('net');
      return finish({ a, gw, code: gwMs === null ? 'nogw' : 'noinet' });
    }
    if (gwMs === null) step('gw', 'ok', `${gw} · ping'e kapalı`);
    step('net', 'ok', pn && pn.ok ? `${pn.ms} ms` : `${c.data.ms} ms`);

    // 5) DNS
    step('dns', 'run');
    const dOk = d.ok && d.data.dns && d.data.dns.ok;
    if (!dOk) { step('dns', 'fail', 'Siteler bulunamıyor'); skipRest('dns'); return finish({ a, gw, code: 'nodns' }); }
    step('dns', d.data.dns.ms > 800 ? 'warn' : 'ok', `${d.data.dns.ms} ms${d.data.dns.ms > 800 ? ' · yavaş' : ''}`);

    // 6) web
    step('web', 'run');
    const h = await api.httpCheck();
    if (h.ok && h.data.reach && h.data.captive) { step('web', 'warn', 'Giriş sayfası araya giriyor'); return finish({ a, gw, code: 'captive' }); }
    if (!(h.ok && h.data.reach)) { step('web', 'fail', 'Bağlanılamadı'); return finish({ a, gw, code: 'noweb' }); }
    step('web', 'ok', `${h.data.ms} ms`);
    finish({ a, gw, code: d.data.dns.ms > 800 ? 'slowdns' : 'ok' });
  }

  const TS_RESULT = {
    ok: { c: 'green', t: 'Her şey yolunda', d: 'Bağlantında bir sorun görünmüyor. Bir site açılmıyorsa sorun o sitede olabilir.', fix: [['speed', 'gauge', 'Hız testi yap']] },
    disabled: { c: 'red', t: 'Ağ kartın kapalı', d: 'Ağ bağdaştırıcısı devre dışı bırakılmış. Açınca bağlantı geri gelir.', fix: [['enable', 'power', 'Ağ kartını aç']] },
    nolink: { c: 'red', t: 'Bir ağa bağlı değilsin', d: 'Wi-Fi\'ye bağlan ya da Ethernet kablosunu kontrol et. Uçak modunun kapalı olduğundan emin ol.', fix: [['wifi', 'wifi', 'Wi-Fi ayarlarını aç'], ['ncpa', 'external', 'Ağ bağlantıları']] },
    noip: { c: 'red', t: 'Modemden IP adresi alınamadı', d: 'Ağa bağlısın ama modem bu bilgisayara adres vermedi. Genelde IP adresini yenilemek ya da ağ kartını yeniden başlatmak çözer.', fix: [['renew', 'refresh', 'IP adresini yenile'], ['restart', 'power', 'Ağ kartını yeniden başlat']] },
    nogwset: { c: 'red', t: 'Ağ geçidi ayarlı değil', d: 'Bilgisayar internete hangi yoldan çıkacağını bilmiyor. Statik IP kullanıyorsan ağ geçidi eksik olabilir. Otomatik (DHCP) ayarlara dönmek genelde çözer.', fix: [['dhcp', 'bolt', 'Otomatik ayarlara (DHCP) dön']] },
    nogw: { c: 'red', t: 'Modeme ulaşılamıyor', d: 'Bilgisayar ile modem arasında sorun var. Wi-Fi\'de sinyal zayıf olabilir ya da kablo gevşemiş olabilir. Ağ kartını yeniden başlatmayı dene.', fix: [['restart', 'power', 'Ağ kartını yeniden başlat'], ['renew', 'refresh', 'IP adresini yenile']] },
    noinet: { c: 'red', t: 'Modem çalışıyor ama internet yok', d: 'Sorun bilgisayarında değil. Modemi kapatıp 30 saniye bekleyip yeniden aç. Düzelmezse internet sağlayıcında arıza olabilir, onları ara.', fix: [['modem', 'external', 'Modem arayüzünü aç']] },
    nodns: { c: 'orange', t: 'DNS sorunu', d: 'İnternet var ama alan adları çözülemiyor, bu yüzden siteler açılmıyor. DNS sunucusunu Cloudflare yapmak genelde hemen çözer.', fix: [['dns', 'bolt', 'DNS\'i Cloudflare yap'], ['flush', 'flame', 'DNS önbelleğini temizle']] },
    slowdns: { c: 'orange', t: 'Bağlantı çalışıyor ama DNS yavaş', d: 'Siteler geç açılabilir. Daha hızlı bir DNS sunucusu seçmek sayfaların açılışını hızlandırır.', fix: [['dnsbench', 'gauge', 'En hızlı DNS\'i bul'], ['dns', 'bolt', 'DNS\'i Cloudflare yap']] },
    captive: { c: 'orange', t: 'Giriş yapman gerekiyor', d: 'Bu ağ (otel, kafe, okul gibi) internete çıkmadan önce bir giriş sayfası istiyor. Sayfayı açıp giriş yap ya da koşulları kabul et.', fix: [['portal', 'external', 'Giriş sayfasını aç']] },
    noweb: { c: 'orange', t: 'Web sitelerine bağlanılamıyor', d: 'İnternet ve DNS çalışıyor ama web bağlantısı kurulamadı. Bir güvenlik duvarı, VPN ya da proxy engelliyor olabilir.', fix: [['flush', 'flame', 'DNS önbelleğini temizle'], ['restart', 'power', 'Ağ kartını yeniden başlat']] },
  };

  function renderTsResult() {
    const box = $('#ts-result');
    if (!box) return;
    const R = TS_RESULT[S.ts.code];
    const head = $('#sheet .sheet-head');
    if (head) head.innerHTML = `<div class="big-ico ${R.c === 'green' ? 'green' : R.c === 'orange' ? 'orange' : 'red'}">${R.c === 'green' ? I.check : I.alert}</div><h2>${R.t}</h2>`;
    box.innerHTML = `<div class="ts-res c-${R.c}"><p>${R.d}</p></div>`;
    const needAdmin = (k) => ['renew', 'restart', 'enable', 'dhcp', 'dns'].includes(k) && !S.isAdmin;
    $('#ts-foot').innerHTML = `<button class="btn ghost" data-act="ts-again">${I.refresh}<span>Tekrar kontrol et</span></button><span class="grow"></span>
      ${R.fix.map(([k, ico, label], i) => `<button class="btn ${i === 0 ? 'primary' : ''}" data-act="ts-fix" data-fix="${k}" ${i === 0 ? 'data-primary' : ''}>${needAdmin(k) ? I.lock : I[ico]}<span>${label}</span></button>`).join('')}`;
  }

  async function tsFix(k) {
    const a = S.ts && S.ts.a;
    const admin = () => { if (!S.isAdmin) { adminSheet(); return false; } return true; };
    const rerun = async (msg, ms) => {
      sheet(`<div class="sheet-head center"><div class="big-ico blue"><span class="spinner"></span></div><h2>${msg}</h2><p>Ardından bağlantı yeniden kontrol edilecek.</p></div>`, { cls: 'narrow', dismiss: false });
      await wait(ms);
      S.ts.busy = false;
      troubleshoot();
    };
    switch (k) {
      case 'speed': closeSheet(); startSpeed(); break;
      case 'wifi': window.open('ms-settings:network-wifi'); break;
      case 'ncpa': api.openNcpa(); break;
      case 'modem': if (S.ts.gw) openPanel(`http://${S.ts.gw}`); break;
      case 'portal': window.open('http://www.msftconnecttest.com/redirect', '_blank'); break;
      case 'flush': await doFlush(); S.ts.busy = false; troubleshoot(); break;
      case 'dnsbench': closeSheet(); setView('tools'); runDnsBench(); break;
      case 'renew':
        if (!a || !admin()) break;
        if (!a.dhcp) { toast('Bu kart statik IP kullanıyor. “Otomatik ayarlara dön” seçeneğini kullan.', 'info', 5000); break; }
        api.tool({ action: 'renew', ifIndex: a.ifIndex });
        await rerun('IP adresi yenileniyor…', 6000);
        break;
      case 'restart':
      case 'enable':
        if (!a || !admin()) break;
        if (k === 'restart') { await api.tool({ action: 'disable', ifIndex: a.ifIndex }); await wait(2000); }
        await api.tool({ action: 'enable', ifIndex: a.ifIndex });
        await rerun('Ağ kartı yeniden başlatılıyor…', 9000);
        break;
      case 'dhcp':
        if (!a || !admin()) break;
        if (await applyFlow(a, { mode: 'dhcp', ips: [], gateway: '', metric: '', dnsMode: 'auto', dns: [] }, 'Sorun giderici: otomatik ayarlar')) troubleshoot();
        break;
      case 'dns':
        if (!a || !admin()) break;
        if (await applyFlow(a, { ...adapterToConfig(a), dnsMode: 'manual', dns: ['1.1.1.1', '1.0.0.1'] }, 'Sorun giderici: Cloudflare DNS')) troubleshoot();
        break;
    }
  }

  // ============================================================ B) en hızlı DNS
  async function runDnsBench() {
    const T = S.tools;
    if (T.dnsBusy) return;
    const a = internetAdapter();
    T.dnsBusy = true;
    T.dnsPct = 0;
    if (S.view === 'tools') paint('#dns-card', dnsCardHtml(), true);
    const r = await api.dnsBench(a ? a.dns : []);
    T.dnsBusy = false;
    if (r.ok) T.dns = r.data;
    else if (!r.cancelled) toast('DNS ölçümü başarısız', 'err');
    if (S.view === 'tools') paint('#dns-card', dnsCardHtml(), true);
  }

  function dnsCardHtml() {
    const T = S.tools;
    const head = `<div class="tc-head"><span class="tc-ico blue">${I.gauge}</span><div><h3>En hızlı DNS</h3><p>Siteler hangi DNS ile daha hızlı açılır, ölç ve tek tıkla kullan</p></div></div>`;
    if (T.dnsBusy) {
      return `${head}<div class="dns-run"><div class="bar"><i style="width:${T.dnsPct || 2}%"></i></div>
        <span class="soft small">Popüler siteler 6 DNS sunucusunda sorgulanıyor… %<span id="dns-pct">${T.dnsPct || 0}</span></span>
        <button class="btn sm ghost" data-act="dns-cancel">Durdur</button></div>`;
    }
    if (!T.dns) {
      return `${head}<div class="dns-intro">
          <div class="faces">${DNS_FACES.map(([k, n, c], i) => `<span class="face" style="--c:${c};--i:${i}" title="${n}">${k}</span>`).join('')}</div>
          <p>Cloudflare, Google, Quad9, AdGuard, OpenDNS ve şu anki DNS'in yarışır. Yaklaşık 10 saniye sürer.</p>
          <button class="btn primary" data-act="dns-bench">${I.gauge}<span>Yarışı başlat</span></button></div>`;
    }
    const a = internetAdapter();
    const cur = a ? a.dns : [];
    const rs = T.dns.results;
    const best = rs.find((x) => x.ms !== null);
    const max = Math.max(...rs.map((x) => x.ms || 0), 1);
    const inUse = (x) => x.id === 'current' || x.ips.some((ip) => cur.includes(ip));
    const curR = rs.find(inUse);
    let verdictTxt = '';
    if (best && curR && best === curR) verdictTxt = `<b>Şu anki DNS'in zaten en hızlısı.</b> Değiştirmene gerek yok.`;
    else if (best && curR && curR.ms !== null) verdictTxt = `<b>${esc(best.name)}</b>, şu anki DNS'inden <b>${curR.ms - best.ms} ms</b> daha hızlı${curR.ms - best.ms < 5 ? ', fark çok küçük' : ''}.`;
    else if (best) verdictTxt = `En hızlısı <b>${esc(best.name)}</b>.`;
    return `${head}
      <p class="dns-verdict">${verdictTxt}</p>
      <div class="dns-list">${rs.map((x) => `
        <div class="dns-row ${x === best ? 'best' : ''}">
          <div class="dn-name"><b>${esc(x.name)}${x === best ? ' <em class="badge o-dhcp">En hızlı</em>' : ''}${inUse(x) ? ' <em class="badge">Şu an</em>' : ''}</b><small>${esc(x.note)} · <span class="mono">${esc(x.ips.join(', '))}</span></small></div>
          <div class="dn-bar"><i style="width:${x.ms === null ? 100 : Math.max(4, Math.round((x.ms / max) * 100))}%" class="${x.ms === null ? 'fail' : ''}"></i></div>
          <span class="dn-ms mono">${x.ms === null ? 'yanıt yok' : `${x.ms} ms`}${x.fail ? ` <small class="warn-t">%${x.fail} hata</small>` : ''}</span>
          ${inUse(x) ? '<span class="dn-act"></span>' : `<button class="btn sm dn-act" data-act="dns-use" data-id="${esc(x.id)}">${S.isAdmin ? '' : I.lock}<span>Kullan</span></button>`}
        </div>`).join('')}</div>
      <div class="dns-foot"><span class="soft small">${relTime(T.dns.time)} ölçüldü · ${esc(a ? a.name : '')}</span><button class="btn sm ghost" data-act="dns-bench">${I.refresh}<span>Tekrar ölç</span></button></div>`;
  }

  async function useDns(id) {
    const r = S.tools.dns && S.tools.dns.results.find((x) => x.id === id);
    const a = internetAdapter();
    if (!r || !a) return;
    // "Şu anki" seçeneği modemin DNS'iyse otomatik ayara dönmek en doğrusu
    const cfg = r.id === 'current' && a.dhcp ? { ...adapterToConfig(a), dnsMode: 'auto', dns: [] } : { ...adapterToConfig(a), dnsMode: 'manual', dns: [...r.ips] };
    if (await applyFlow(a, cfg, `DNS: ${r.name}`) && S.view === 'tools') paint('#dns-card', dnsCardHtml(), true);
  }

  // ============================================================ C) ağa yeni cihaz katılınca bildir
  function netKeyOf(res, a) {
    const gw = gwOf(a);
    const g = res.devices.find((d) => d.ip === gw);
    return (g && g.mac) || `${gw || res.range.base}`;
  }
  function recordScan(res, a, { silent = false } = {}) {
    const key = netKeyOf(res, a);
    const known = S.devices[key];
    const baseline = !known; // bu ağdaki ilk tarama: mevcut cihazları "bilinen" say
    const map = known || {};
    const now = Date.now();
    const own = new Set(a.ips.map((x) => x.ip));
    const fresh = [];
    for (const d of res.devices) {
      if (!d.mac || own.has(d.ip)) continue;
      if (!map[d.mac]) {
        map[d.mac] = { first: baseline ? 0 : now };
        if (!baseline) fresh.push(d);
      }
      Object.assign(map[d.mac], { last: now, ip: d.ip }, d.name ? { name: d.name } : {});
    }
    S.devices[key] = map;
    api.storeSet('devices', S.devices);
    res.netKey = key;
    if (fresh.length) {
      const names = fresh.map((d) => `${devInfo(d, a).t} (${d.ip})`);
      logEvent('device', fresh.length === 1 ? `Yeni cihaz: ${names[0]}` : `${fresh.length} yeni cihaz katıldı`, fresh.length > 1 ? names.slice(0, 4).join(', ') : '');
      if (silent) notify(fresh.length === 1 ? 'Ağına yeni bir cihaz katıldı' : `Ağına ${fresh.length} yeni cihaz katıldı`, names.slice(0, 3).join(', ') + (names.length > 3 ? '…' : ''), { kind: 'device', view: 'devices' });
      else toast(fresh.length === 1 ? `Yeni cihaz: ${names[0]}` : `${fresh.length} yeni cihaz bulundu`, 'info', 5000);
    }
    return fresh;
  }
  const isNewDev = (res, d) => {
    const m = res && res.netKey && S.devices[res.netKey] && S.devices[res.netKey][d.mac];
    return !!(m && m.first && Date.now() - m.first < 24 * 3600e3);
  };

  async function bgScan() {
    if (!S.settings.newDevAlert || S.scan.busy || S.speed.busy) return;
    const a = internetAdapter();
    if (!a || !gwOf(a)) return;
    const range = scanRange(a);
    if (!range) return;
    S.scan.busy = true;
    if (S.view === 'devices') renderView();
    const r = await api.scan({ ...range, ifIndex: a.ifIndex });
    S.scan.busy = false;
    if (r.ok) {
      const res = { devices: r.data.devices || [], range, ifIndex: a.ifIndex, time: Date.now() };
      recordScan(res, a, { silent: true });
      S.scan.res = res;
    }
    if (S.view === 'devices') renderView();
  }

  // ============================================================ D) hız ve kesinti geçmişi
  function historyHtml() {
    if (S.histRange === 'hm') return heatHtml();
    const days = S.histRange || 7;
    const since = Date.now() - days * 864e5;
    const sp = S.speed.history.filter((h) => h.time >= since).sort((x, y) => x.time - y.time);
    const outs = S.outages.filter((o) => o.start >= since);
    const segH = seg('hist', 'range', [['7', '7 gün'], ['30', '30 gün'], ['hm', 'Saat saat']], String(days));
    const W = 600, H = 140, P = 6;
    const now = Date.now();
    // Eksen verinin gerçek aralığına uyar: birkaç saatlik veri 7 günlük eksene sıkışmasın
    let from = since;
    if (sp.length) from = Math.max(since, now - Math.max(now - sp[0].time, 6 * 3600e3) * 1.08);
    const span = now - from;
    const X = (t) => P + ((t - from) / span) * (W - 2 * P);
    const hourly = span <= 2 * 864e5;
    const stepMs = hourly ? (span <= 12 * 3600e3 ? 2 : 6) * 3600e3 : (span <= 8 * 864e5 ? 1 : 5) * 864e5;
    const ticks = [];
    const t0 = new Date(from); t0.setMinutes(0, 0, 0); if (!hourly) t0.setHours(0);
    for (let t = t0.getTime() + stepMs; t < now; t += stepMs) ticks.push(t);
    const dayName = (t) => { const d = new Date(t); const td = new Date(); if (d.toDateString() === td.toDateString()) return 'Bugün'; td.setDate(td.getDate() - 1); if (d.toDateString() === td.toDateString()) return 'Dün'; return d.toLocaleDateString(LOC(), { day: 'numeric', month: 'short' }); };
    const axisLabel = (t) => (hourly ? `${dayName(t)} ${timeOf(t)}` : dayName(t));
    const d0 = new Date(); d0.setHours(0, 0, 0, 0);
    const tickLabel = (t) => new Date(t).toLocaleDateString(LOC(), days <= 7 ? { weekday: 'short' } : { day: 'numeric', month: 'short' });
    let speedSvg;
    let speedStats = sp.length ? `${sp.length} ölçüm` : '';
    if (sp.length < 2) {
      speedSvg = `<div class="graph-empty small">${sp.length ? 'Grafik için en az 2 ölçüm gerekli.' : 'Bu dönemde hız testi yok.'} ${S.settings.autoSpeed === 'off' ? '<button class="link" data-act="auto-speed-menu">Otomatik testi aç</button>' : ''}</div>`;
    } else {
      const max = Math.max(...sp.map((h) => h.down)) * 1.15;
      const Y = (v) => H - 4 - (v / max) * (H - 18);
      const line = (k) => `M${sp.map((h) => `${X(h.time).toFixed(1)},${Y(h[k]).toFixed(1)}`).join('L')}`;
      const avg = sp.reduce((s, h) => s + h.down, 0) / sp.length;
      speedSvg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="graph hist">
          ${ticks.map((t) => `<line x1="${X(t).toFixed(1)}" x2="${X(t).toFixed(1)}" y1="0" y2="${H}" class="g-grid v"/>`).join('')}
          <line x1="0" x2="${W}" y1="${Y(avg).toFixed(1)}" y2="${Y(avg).toFixed(1)}" class="g-avg"/>
          <path d="${line('up')}" class="g-up"/><path d="${line('down')}" class="g-net"/>
          ${sp.map((h) => `<circle cx="${X(h.time).toFixed(1)}" cy="${Y(h.down).toFixed(1)}" r="2.6" class="g-dot"><title>${new Date(h.time).toLocaleString(LOC())} · ↓ ${fmtMbps(h.down)} ↑ ${fmtMbps(h.up)} Mbps</title></circle>`).join('')}
        </svg>
        <div class="g-axis"><span>${axisLabel(from)}</span><span>${axisLabel(from + span / 2)}</span><span>şimdi</span></div>`;
      speedStats = `ortalama ${fmtMbps(avg)} Mbps · en düşük ${fmtMbps(Math.min(...sp.map((h) => h.down)))} · en yüksek ${fmtMbps(Math.max(...sp.map((h) => h.down)))}`;
    }
    // günlük kesinti çubukları
    const nb = days;
    const buckets = Array.from({ length: nb }, (_, i) => ({ t: d0.getTime() - (nb - 1 - i) * 864e5, n: 0, ms: 0 }));
    for (const o of outs) {
      const b = buckets.find((x) => o.start >= x.t && o.start < x.t + 864e5);
      if (b) { b.n++; b.ms += o.end - o.start; }
    }
    const maxN = Math.max(1, ...buckets.map((b) => b.n));
    const totalMs = outs.reduce((s, o) => s + (o.end - o.start), 0);
    const bars = `<div class="obars ${nb > 7 ? 'dense' : ''}">${buckets.map((b) => `<div class="ob" title="${new Date(b.t).toLocaleDateString(LOC(), { day: 'numeric', month: 'long' })}: ${b.n ? `${b.n} kesinti · toplam ${fmtDur(b.ms)}` : 'kesinti yok'}">
        <i style="height:${b.n ? Math.max(12, Math.round((b.n / maxN) * 100)) : 4}%" class="${b.n ? 'on' : ''}"></i>${nb <= 7 || new Date(b.t).getDate() % 5 === 0 ? `<small>${tickLabel(b.t)}</small>` : '<small>&nbsp;</small>'}</div>`).join('')}</div>`;
    return `<div class="hist-top">${segH}
        <span class="sub legend"><i class="lg net"></i>İndirme <i class="lg up"></i>Yükleme <i class="lg avg"></i>Ortalama</span></div>
      <div class="hist-block"><h4>İnternet hızı <span class="soft">${speedStats}</span></h4>${speedSvg}</div>
      <div class="hist-block"><h4>Kesintiler <span class="soft">${outs.length ? `${outs.length} kesinti · toplam ${fmtDur(totalMs)}` : 'Bu dönemde kesinti yok'}</span></h4>${bars}</div>
      <p class="note">Hız noktalarının üzerine gelince ayrıntıyı görürsün. Kesintiler yalnızca uygulama açıkken (tepside de olur) kaydedilir.</p>`;
  }

  // ============================================================ E) otomatik hız testi
  const AUTO_SPEED = [['off', 'Kapalı'], ['24', 'Günde 1 kez'], ['8', 'Günde 3 kez'], ['4', 'Günde 6 kez']];
  const autoSpeedLabel = () => (AUTO_SPEED.find((x) => x[0] === (S.settings.autoSpeed || 'off')) || AUTO_SPEED[0])[1];
  function autoSpeedTick() {
    const hrs = Number(S.settings.autoSpeed);
    if (!hrs || S.speed.busy || S.mon.state !== 'good') return;
    const last = S.speed.history[0] ? S.speed.history[0].time : 0;
    if (Date.now() - last < hrs * 3600e3) return;
    startSpeed({ silent: true });
  }
  function setAutoSpeed(v) {
    S.settings.autoSpeed = v;
    saveSettings();
    toast(v === 'off' ? 'Otomatik hız testi kapatıldı' : `Hız testi ${autoSpeedLabel().toLowerCase()} kendiliğinden yapılacak`, 'ok', 4000);
    if (S.view === 'connection') { paint('#speed-card', speedCardHtml(), true); paint('#hist-card', historyHtml(), true); }
    if (S.view === 'settings') renderView();
  }

  // ============================================================ F) port kontrolü
  const PORT_PRESETS = [['', 'Yaygın portlar'], ['80,443,8080,8443', 'Web'], ['3389', 'Uzak Masaüstü'], ['22', 'SSH'], ['445,139', 'Dosya paylaşımı'], ['9100,631', 'Yazıcı'], ['554', 'Kamera']];
  async function runPortCheck() {
    const T = S.tools;
    if (T.portBusy) return;
    const host = (T.portHost || '').trim();
    if (!host) { toast('Bir adres yaz', 'info'); return; }
    const ports = String(T.portList || '').split(/[\s,;]+/).filter(Boolean).map(Number);
    if (ports.some((p) => !Number.isInteger(p) || p < 1 || p > 65535)) { toast('Port 1 ile 65535 arasında bir sayı olmalı', 'err'); return; }
    T.portBusy = true;
    paint('#port-card', portCardHtml(), true);
    const r = await api.portCheck({ host, ports: ports.length ? ports : undefined });
    T.portBusy = false;
    if (r.ok) T.portRes = r.data; else { T.portRes = null; toast(r.error, 'err'); }
    paint('#port-card', portCardHtml(), true);
  }
  const PORT_STATE = {
    open: ['green', 'Açık', 'Bu hizmet çalışıyor ve erişilebilir'],
    closed: ['gray', 'Kapalı', 'Cihaz yanıt verdi ama bu hizmet yok'],
    filtered: ['orange', 'Yanıt yok', 'Güvenlik duvarı engelliyor ya da cihaz kapalı'],
    unreachable: ['red', 'Ulaşılamıyor', 'Cihaza ulaşılamadı'],
  };
  function portCardHtml() {
    const T = S.tools;
    const res = T.portRes;
    let out = '<p class="note">Bir yazıcıya, kameraya ya da sunucuya ulaşılıp ulaşılamadığını gösterir. Port boş bırakılırsa yaygın 16 port denenir.</p>';
    if (T.portBusy) out = '<div class="dns-run"><span class="spinner"></span><span class="soft small">Portlar deneniyor… (en fazla birkaç saniye)</span></div>';
    else if (res) {
      const ord = { open: 0, closed: 1, filtered: 2, unreachable: 3 };
      const list = [...res.ports].sort((x, y) => ord[x.state] - ord[y.state] || x.port - y.port);
      const open = list.filter((x) => x.state === 'open').length;
      const allSilent = list.every((x) => x.state === 'filtered' || x.state === 'unreachable');
      out = `<p class="dns-verdict">${allSilent ? `<b>${esc(res.host)}</b> hiçbir porta yanıt vermedi. Cihaz kapalı olabilir ya da güvenlik duvarı tüm bağlantıları engelliyor.` : `<b>${esc(res.host)}</b>${res.addr !== res.host ? ` <span class="mono soft">(${esc(res.addr)})</span>` : ''}: <b>${open}</b> açık port`}</p>
        <div class="port-list">${list.map((x) => { const [c, t, d] = PORT_STATE[x.state]; const web = x.state === 'open' && [80, 443, 8080, 8443].includes(x.port);
          return `<div class="prow"><span class="mono pp">${x.port}</span><span class="pn"><b>${esc(x.name || 'Port')}</b><small>${d}</small></span>
            <span class="pst c-${c}"><i class="mon-dot c-${c}"></i>${t}</span>${web ? `<button class="icon-btn subtle" data-act="open-url" data-url="${x.port === 443 || x.port === 8443 ? 'https' : 'http'}://${esc(res.addr)}:${x.port}" title="Tarayıcıda aç">${I.external}</button>` : '<span class="ib-ph"></span>'}</div>`; }).join('')}</div>`;
    }
    return `<div class="tc-head"><span class="tc-ico purple">${I.shield}</span><div><h3>Port kontrolü</h3><p>Bir cihazda hangi hizmetlerin açık olduğunu gör</p></div></div>
      <div class="inline-form port-form">
        <input class="mono" id="port-host" value="${esc(T.portHost || '')}" placeholder="192.168.1.1 veya site.com" spellcheck="false">
        <input class="mono port-in" id="port-list" value="${esc(T.portList || '')}" placeholder="Port (boş = yaygın)" spellcheck="false">
        <button class="btn primary" data-act="port-check" ${T.portBusy ? 'disabled' : ''}>${T.portBusy ? '<span class="spinner"></span>' : I.search}<span>Kontrol et</span></button>
      </div>
      <div class="chips">${PORT_PRESETS.map(([v, l]) => `<button class="chip ${String(T.portList || '') === v ? 'on' : ''}" data-act="port-preset" data-v="${v}">${l}</button>`).join('')}</div>
      ${out}`;
  }

  const newActions2 = {
    troubleshoot: () => troubleshoot(),
    'ts-again': () => { S.ts.busy = false; troubleshoot(); },
    'ts-fix': (el) => tsFix(el.dataset.fix),
    'dns-bench': () => runDnsBench(),
    'dns-cancel': () => api.dnsCancel(),
    'dns-use': (el) => useDns(el.dataset.id),
    'port-check': () => runPortCheck(),
    'port-preset': (el) => { S.tools.portList = el.dataset.v; paint('#port-card', portCardHtml(), true); },
    'auto-speed-menu': (el) => openMenu(el, [{ head: 'Hız testini kendiliğinden yap' }, ...AUTO_SPEED.map(([v, l]) => ({ label: l, sub: v === 'off' ? '' : '~150 MB', check: (S.settings.autoSpeed || 'off') === v, run: () => setAutoSpeed(v) }))]),
    'dev-ports': (el) => { S.tools.portHost = el.dataset.ip; S.tools.portList = ''; setView('tools'); runPortCheck(); setTimeout(() => { const c = $('#port-card'); if (c) c.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 80); },
  };

  // ============================================================ yeni eylemler
  const newActions = {
    'speed-start': () => startSpeed(),
    'speed-cancel': () => api.speedCancel(),
    'fix-dns': () => {
      const a = internetAdapter() || selAdapter();
      if (!a) return;
      S.selIf = a.ifIndex;
      const d = S.drafts[a.ifIndex];
      d.dnsMode = 'manual';
      d.dns = ['1.1.1.1', '1.0.0.1'];
      setView('adapter');
      toast('Cloudflare DNS forma eklendi. “Uygula”ya bas.', 'ok', 5000);
    },
    'renew-internet': () => { const a = internetAdapter(); if (a) { S.selIf = a.ifIndex; doRenew(); } },
    'open-url': (el) => (webIsLocal(el.dataset.url) ? openPanel(el.dataset.url) : window.open(el.dataset.url, '_blank')),
    scan: () => runScan(),
    'scan-pick': (el) => {
      const ups = S.adapters.filter((x) => x.status === 'Up' && realIps(x).length);
      const cur = scanTarget();
      openMenu(el, ups.map((x) => ({ icon: I[kindOf(x)], label: x.name, sub: primaryIp(x), check: cur && cur.ifIndex === x.ifIndex, run: () => { S.scan.pick = x.ifIndex; S.scan.res = null; renderView(); runScan(); } })));
    },
    'use-free-ip': (el) => useFreeIp(el.dataset.ip),
    'dev-menu': (el) => {
      const ip = el.dataset.ip;
      const mac = el.dataset.mac;
      openMenu(el, [
        { icon: I.copy, label: 'IP adresini kopyala', sub: ip, run: () => copyText(ip, `Kopyalandı: ${ip}`) },
        ...(mac ? [{ icon: I.copy, label: 'MAC adresini kopyala', run: () => copyText(mac, `Kopyalandı: ${mac}`) }] : []),
        ...(mac ? [{ icon: I.edit, label: devNames()[mac] ? 'Adını değiştir' : 'Ad ver…', sub: 'Tanımadığın cihazları adlandır', run: () => nameDevice(ip, mac) }] : []),
        { icon: I.activity, label: 'Ping at', run: () => { S.tools.pingHost = ip; setView('tools'); doPing(); } },
        { icon: I.timeline, label: 'Ping İzleyici\'ye ekle', sub: 'Kesintisiz izle', run: () => { pmAdd([{ host: ip, name: (mac && devNames()[mac]) || '' }]); setView('pingmon'); } },
        { icon: I.terminal, label: 'Uzaktan bağlan…', sub: 'SSH, Telnet, Uzak Masaüstü', run: () => ftGo('remote', () => { S.ft.remote.host = ip; S.ft.remote.ports = null; setTimeout(() => newActions3['ft-remote-check'](), 60); }) },
        ...(mac ? [{ icon: I.sun, label: 'Uyandır (Wake-on-LAN)', run: () => ftWake(mac, devNames()[mac] || '') }] : []),
        { icon: I.star, label: 'Favori cihazlara ekle', sub: 'Bloğunu tek tıkla ekle', run: () => favEditSheet(null, { ip, name: mac && devNames()[mac] ? devNames()[mac] : '' }) },
        { icon: I.shield, label: 'Açık portları kontrol et', run: () => newActions2['dev-ports']({ dataset: { ip } }) },
        { icon: I.globe, label: 'Paneli aç', sub: 'Vela içinde', run: () => { const b = S.book.list.find((x) => x.ip === ip); openPanel(b ? bkUrl(b) : `http://${ip}`); } },
        { icon: I.book, label: S.book.list.some((x) => x.ip === ip) ? 'Cihaz Defterinde göster' : 'Cihaz Defterine ekle', run: () => bkAddFrom({ ip, mac, name: (mac && devNames()[mac]) || '' }) },
      ]);
    },
    'dev-name-save': () => saveDevName(($('#dev-name') || {}).value ? $('#dev-name').value.trim().slice(0, 40) : ''),
    'dev-name-clear': () => saveDevName(''),
    'wifi-reload': () => { S.wifi.list = null; renderView(); loadWifi(); },
    'wifi-eye': (el) => { S.wifi.shown[el.dataset.name] = !S.wifi.shown[el.dataset.name]; wfPaint(); },
    'wifi-copy': (el) => { const n = wifiByName(el.dataset.name); if (n && n.key) copyText(n.key, 'Şifre kopyalandı'); },
    'wifi-qr': (el) => { const n = wifiByName(el.dataset.name); if (n) wifiQr(n); },
    'wifi-auto': (el) => {
      const n = wifiByName(el.dataset.name);
      if (!n) return;
      if (!S.profiles.length) { toast('Önce bir profil oluştur', 'info'); return; }
      openMenu(el, autoMenuItems(n.ssid, (id) => setAutoProfile(n.ssid, id)), 'left');
    },
    'pe-auto': async (el) => {
      if (!S.wifi.list) await loadWifi();
      const names = (S.wifi.list || []).map((n) => n.ssid);
      if (S.ssid && !names.some((x) => looseSsid(x) === looseSsid(S.ssid))) names.unshift(S.ssid);
      const cur = S.pdraft.autoSsid || '';
      const setV = (v) => { S.pdraft.autoSsid = v; const b = $('[data-act="pe-auto"] span'); if (b) b.textContent = v || 'Kapalı'; };
      openMenu(el, [
        { label: 'Kapalı', check: !cur, run: () => setV('') },
        '-',
        { head: 'Kayıtlı Wi-Fi ağları' },
        ...names.map((x) => ({ icon: I.wifi, label: x, sub: looseSsid(x) === looseSsid(S.ssid) ? 'Bağlı' : '', check: looseSsid(cur) === looseSsid(x), run: () => setV(x) })),
      ]);
    },
    'startup-toggle': async (el) => {
      const on = el.checked;
      if (!S.isAdmin) { el.checked = !on; adminSheet(); return; }
      el.disabled = true;
      const r = await api.startupSet(on);
      el.disabled = false;
      if (!r.ok) { el.checked = !on; toast(`Ayarlanamadı: ${r.error}`, 'err'); return; }
      S.startup = !!r.data.enabled;
      if (S.startup && !S.settings.closeToTray) { S.settings.closeToTray = true; saveSettings(); }
      toast(S.startup ? 'Windows açılışında tepside başlayacak' : 'Açılışta başlatma kapatıldı', 'ok');
      renderView();
    },
  };

  // ============================================================ olaylar
  const newActions3 = {};
  // ============================================================ ortak biçimlendiriciler
  const nfx = (v, d = 0) => Number(v).toLocaleString(LOC(), { maximumFractionDigits: d, minimumFractionDigits: d });
  function fmtBytes(b) {
    b = Number(b) || 0;
    if (b < 1e3) return `${nfx(b)} B`;
    if (b < 1e6) return `${nfx(b / 1e3)} KB`;
    if (b < 1e9) return `${nfx(b / 1e6, b < 1e8 ? 1 : 0)} MB`;
    return `${nfx(b / 1e9, b < 1e10 ? 2 : 1)} GB`;
  }
  // bayt/sn → [değer, birim] (internet hızı gibi bit cinsinden)
  function fmtRate(Bps) {
    const bits = (Number(Bps) || 0) * 8;
    if (bits < 1e6) return [nfx(bits / 1e3), 'kbps'];
    return [nfx(bits / 1e6, bits < 1e7 ? 1 : 0), 'Mbps'];
  }

  // ============================================================ zaman çizelgesi kayıtları
  function logEvent(type, title, sub = '', extra = {}) {
    S.events.unshift({ id: uid(), time: Date.now(), type, title, sub, ...extra });
    S.events = S.events.slice(0, 400);
    api.storeSet('events', S.events);
    if (S.view === 'history') renderView();
  }

  // ============================================================ 1) canlı trafik
  function onTrafficTick(t) {
    const T = S.traf;
    T.cur = t;
    T.live.push({ t: t.t, rx: t.rx, tx: t.tx });
    if (T.live.length > 90) T.live.shift();
    if (S.view === 'connection') { paint('#tr-live', trLiveHtml()); paint('#tr-today', trTodayHtml()); }
  }
  async function loadTrafficHist() {
    const r = await api.trafficHistory();
    if (r) S.traf.hist = r;
    if (S.view === 'connection') { paint('#tr-days', trDaysHtml()); paint('#tr-quota', trQuotaHtml()); paint('#tr-today', trTodayHtml()); }
  }

  function trLiveHtml() {
    const T = S.traf;
    const c = T.cur || { rx: 0, tx: 0 };
    const [rv, ru] = fmtRate(c.rx), [tv, tu] = fmtRate(c.tx);
    const W = 600, H = 150;
    const pts = T.live;
    const max = Math.max(125000, ...pts.map((p) => Math.max(p.rx, p.tx))) * 1.18;
    const x = (i) => W - (pts.length - 1 - i) * (W / 89);
    const y = (v) => H - (v / max) * (H - 8);
    const line = (k) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join('');
    const area = (k) => (pts.length > 1 ? `${line(k)}L${x(pts.length - 1)},${H}L${x(0)},${H}Z` : '');
    const [mv, mu] = fmtRate(max / 1.18);
    const names = (c.adapters || []).map((a) => a.name).join(' · ');
    return `<div class="tr-nums">
        <div class="tr-num dn"><span class="tr-lbl"><i></i>İndirme</span><b>${R('tr-rx', rv, true)}<small>${ru}</small></b></div>
        <div class="tr-num up"><span class="tr-lbl"><i></i>Yükleme</span><b>${R('tr-tx', tv, true)}<small>${tu}</small></b></div>
        <div class="tr-src">${names ? `${I.activity}<span>${esc(names)}</span>` : '<span class="soft">Ölçülüyor…</span>'}</div>
      </div>
      <div class="tr-chart">
        <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="trg-rx" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0A84FF" stop-opacity=".32"/><stop offset="1" stop-color="#0A84FF" stop-opacity="0"/></linearGradient>
          <linearGradient id="trg-tx" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#AF52DE" stop-opacity=".22"/><stop offset="1" stop-color="#AF52DE" stop-opacity="0"/></linearGradient></defs>
          <path d="M0 ${H / 2}H${W}M0 ${H / 4}H${W}" class="tr-grid"/>
          <path d="${area('rx')}" fill="url(#trg-rx)"/><path d="${area('tx')}" fill="url(#trg-tx)"/>
          <path d="${line('tx')}" class="tr-l tx"/><path d="${line('rx')}" class="tr-l rx"/>
        </svg>
        <span class="tr-max">${mv} ${mu}</span><span class="tr-ago">90 sn önce</span><span class="tr-now">şimdi</span>
      </div>`;
  }

  function trTodayHtml() {
    const T = S.traf;
    const td = (T.cur && T.cur.today) || (T.hist && T.hist.today) || { r: 0, s: 0 };
    const cy = (T.cur && T.cur.cycle) || (T.hist && T.hist.cycle) || { r: 0, s: 0, start: Date.now() };
    const days = T.hist ? Object.entries(T.hist.days) : [];
    const last30 = days.filter(([k]) => Date.now() - new Date(k).getTime() < 30 * 864e5);
    const avg = last30.length ? last30.reduce((a, [, v]) => a + v.r + v.s, 0) / last30.length : 0;
    const since = new Date(cy.start).toLocaleDateString(LOC(), { day: 'numeric', month: 'long' });
    return `<div class="tiles">
      ${tile('Bugün indirilen', fmtBytes(td.r), 'Tüm fiziksel ağ kartları')}
      ${tile('Bugün yüklenen', fmtBytes(td.s), 'Gönderilen veri')}
      ${tile('Bu dönem', fmtBytes(cy.r + cy.s), `${since} tarihinden beri`)}
      ${tile('Günlük ortalama', fmtBytes(avg), last30.length ? `Son ${last30.length} gün` : 'Veri toplanıyor')}
    </div>`;
  }

  function trDaysHtml() {
    const T = S.traf;
    if (!T.hist) return '<div class="empty-mini"><span class="spinner"></span></div>';
    const out = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(Date.now() - i * 864e5);
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      out.push({ d, v: T.hist.days[k] || { r: 0, s: 0 } });
    }
    const max = Math.max(1, ...out.map((x) => x.v.r + x.v.s));
    if (out.every((x) => !x.v.r && !x.v.s)) return '<p class="empty-mini">Günlük kullanım burada birikecek. Vela açık kaldıkça (tepside de olur) her gün kaydedilir.</p>';
    return `<div class="tr-bars">${out.map(({ d, v }, i) => {
      const tot = v.r + v.s;
      const h = (tot / max) * 100;
      const rp = tot ? (v.r / tot) * 100 : 0;
      const lbl = d.toLocaleDateString(LOC(), { weekday: 'long', day: 'numeric', month: 'long' });
      return `<div class="tb ${i === 13 ? 'today' : ''}" title="${esc(lbl)}&#10;↓ ${fmtBytes(v.r)}  ↑ ${fmtBytes(v.s)}">
        <span class="tb-v">${tot ? fmtBytes(tot).replace(' ', '\u00a0') : ''}</span>
        <span class="tb-bar" style="height:${Math.max(tot ? 3 : 0, h)}%"><i style="height:${rp}%"></i></span>
        <span class="tb-d">${d.getDate()}</span></div>`;
    }).join('')}</div>
    <div class="legend-row"><span><i class="lg rx"></i>İndirme</span><span><i class="lg tx"></i>Yükleme</span></div>`;
  }

  function trQuotaHtml() {
    const gb = Number(S.settings.quotaGB) || 0;
    if (!gb) {
      return `<div class="quota-off"><span class="q-ico">${I.gauge}</span><div><b>Kota takibi kapalı</b><p>Aylık kotalı bir internetin varsa ekle. %80'e ve %100'e ulaşınca seni uyarayım.</p></div>
        <button class="btn" data-act="quota-edit">${I.plus}<span>Kota ekle</span></button></div>`;
    }
    const T = S.traf;
    const cy = (T.cur && T.cur.cycle) || (T.hist && T.hist.cycle) || { r: 0, s: 0, start: Date.now() };
    const used = cy.r + cy.s;
    const quota = gb * 1e9;
    const pct = Math.min(100, (used / quota) * 100);
    const start = new Date(cy.start);
    const end = new Date(start.getFullYear(), start.getMonth() + 1, start.getDate());
    const elapsed = Math.max(0.5, (Date.now() - start) / 864e5);
    const total = (end - start) / 864e5;
    const proj = (used / elapsed) * total;
    const left = Math.max(0, Math.ceil((end - Date.now()) / 864e5));
    const c = pct >= 100 ? 'red' : pct >= 80 ? 'orange' : 'blue';
    return `<div class="quota">
      <div class="q-top"><div><span class="soft">Bu dönem kullanılan</span><b>${fmtBytes(used)} <small>/ ${nfx(gb)} GB</small></b></div>
        <div class="q-pct c-${c}">%${nfx(pct)}</div></div>
      <div class="q-bar c-${c}"><i style="width:${pct}%"></i><em style="left:${Math.min(100, (elapsed / total) * 100)}%" title="Dönemin bugünkü noktası"></em></div>
      <div class="q-foot"><span>${left} gün kaldı · ${end.toLocaleDateString(LOC(), { day: 'numeric', month: 'long' })} yenilenir</span>
        <span class="${proj > quota ? 'warn-text' : 'soft'}">Bu hızla dönem sonunda ≈ ${fmtBytes(proj)}</span>
        <button class="btn sm ghost" data-act="quota-edit">${I.edit}<span>Düzenle</span></button></div>
    </div>`;
  }

  function quotaSheet() {
    const s = S.settings;
    sheet(`<div class="sheet-head"><h2>Aylık kota</h2><p>Hat kotanı gir. %80'e ve %100'e ulaşınca Windows bildirimi gelir.</p></div>
      <div class="sheet-body"><div class="fld-row">
        <label class="fld"><span>Kota (GB)</span><input id="q-gb" type="number" min="0" step="1" value="${Number(s.quotaGB) || ''}" placeholder="ör. 100"></label>
        <label class="fld"><span>Dönem başlangıcı (ayın günü)</span><input id="q-day" type="number" min="1" max="28" value="${Number(s.quotaDay) || 1}"></label></div>
        <p class="note">${I.info} Sayaç bu bilgisayardaki tüm fiziksel ağ kartlarını (Wi-Fi ve Ethernet) toplar. Telefonun ya da diğer cihazların kullanımı görünmez.</p></div>
      <div class="sheet-foot">${s.quotaGB ? '<button class="btn ghost danger" data-act="quota-save" data-off="1">Kotayı kaldır</button>' : ''}<span class="grow"></span>
        <button class="btn" data-act="sheet-close">Vazgeç</button><button class="btn primary" data-act="quota-save" data-primary>${I.check}<span>Kaydet</span></button></div>`, { cls: 'narrow', focus: '#q-gb' });
  }

  // ------------------------------------------------------------ 2) internete bağlanan uygulamalar
  const ORGS = [
    [/1e100\.net|google|googleusercontent|gstatic|youtube|ytimg|ggpht/i, 'Google'], [/amazonaws|aws\b/i, 'Amazon AWS'], [/cloudfront/i, 'Amazon CloudFront'],
    [/akamai|akamaitechnologies|edgekey|edgesuite/i, 'Akamai'], [/msedge|microsoft|windows|azure|live\.com|office|outlook|bing|skype|xbox|msn/i, 'Microsoft'],
    [/fbcdn|facebook|instagram|cdninstagram/i, 'Meta'], [/whatsapp/i, 'WhatsApp'], [/apple|icloud|mzstatic/i, 'Apple'], [/cloudflare/i, 'Cloudflare'],
    [/spotify|scdn\.co/i, 'Spotify'], [/discord/i, 'Discord'], [/steam|valve/i, 'Steam'], [/github/i, 'GitHub'], [/anthropic|claude/i, 'Anthropic'],
    [/netflix|nflx/i, 'Netflix'], [/twitter|twimg|x\.com/i, 'X'], [/telegram/i, 'Telegram'], [/ttnet|turktelekom|tt\.com\.tr/i, 'Türk Telekom'],
    [/superonline|turkcell/i, 'Turkcell'], [/vodafone/i, 'Vodafone'], [/zoom/i, 'Zoom'], [/slack/i, 'Slack'], [/dropbox/i, 'Dropbox'], [/yandex/i, 'Yandex'],
    [/fastly/i, 'Fastly'], [/digitalocean/i, 'DigitalOcean'], [/hetzner/i, 'Hetzner'], [/linode|akamai/i, 'Akamai'], [/oraclecloud|oracle/i, 'Oracle'],
    [/tiktok|byteoversea|ibyteimg/i, 'TikTok'], [/adobe/i, 'Adobe'], [/nvidia/i, 'NVIDIA'], [/epicgames/i, 'Epic Games'], [/riotgames/i, 'Riot Games'], [/ea\.com/i, 'EA'],
  ];
  const IP_ORGS = [[/^(142\.25[01]|172\.217|172\.253|216\.58|192\.178|74\.125|64\.233|108\.177|173\.194|209\.85)\./, 'Google'], [/^(13\.10[4-7]|20\.|40\.|52\.(9[6-9]|1[01]\d)|204\.79)/, 'Microsoft'], [/^(104\.1[6-9]|104\.2[0-9]|104\.3[01]|172\.6[4-9]|162\.15[89]|1\.1\.1\.1|1\.0\.0\.1)/, 'Cloudflare'], [/^(157\.240|31\.13|129\.134)\./, 'Meta'], [/^160\.79\.10[4-7]\./, 'Anthropic'], [/^(17)\./, 'Apple'], [/^(35\.186|34\.)/, 'Google Cloud']];
  function orgOf(c) {
    const h = c.host || '';
    for (const [re, n] of ORGS) if (re.test(h)) return n;
    for (const [re, n] of IP_ORGS) if (re.test(c.ip)) return n;
    if (h) { const p = h.split('.'); return p.slice(-2).join('.'); }
    return '';
  }
  const PORTS = { 443: 'HTTPS', 80: 'HTTP', 5228: 'Google Play', 993: 'IMAP', 587: 'SMTP', 3478: 'Sesli/görüntülü', 5222: 'Anlık mesaj', 22: 'SSH', 3389: 'Uzak masaüstü', 853: 'DNS (TLS)' };

  async function loadApps(quiet = false) {
    const A = S.apps;
    if (A.busy) return;
    A.busy = true;
    if (!quiet && S.view === 'connection') paint('#tr-apps-head', appsHeadHtml());
    const r = await api.conns();
    A.busy = false;
    A.t = Date.now();
    if (r.ok) { A.list = r.data.apps; A.total = r.data.total; A.err = ''; connTrack(); } else A.err = r.error || 'Okunamadı';
    if (S.view === 'connection') { paint('#tr-apps-head', appsHeadHtml()); paint('#tr-apps', appsHtml()); }
    if (S.view === 'security') paint('#conn-sec-wrap', connSecHtml());
  }
  const appName = (a) => {
    if (a.pid === 4 || /^system$/i.test(a.name)) return 'Windows Sistem';
    if (/^svchost$/i.test(a.name) && a.services.length) return a.services[0];
    return a.desc || a.name || `İşlem ${a.pid}`;
  };
  function appsHeadHtml() {
    const A = S.apps;
    return `<h3>Bağlanan uygulamalar</h3><span class="sub">${A.list ? `${A.list.length} uygulama · ${A.total} bağlantı` : 'İnternetle konuşan programlar'}</span>
      <span class="grow"></span><button class="btn sm ghost" data-act="apps-reload" ${A.busy ? 'disabled' : ''}>${A.busy ? '<span class="spinner"></span>' : I.refresh}<span class="lbl">Yenile</span></button>`;
  }
  function appsHtml() {
    const A = S.apps;
    if (A.err && !A.list) return `<p class="empty-mini">${esc(A.err)}</p>`;
    if (!A.list) return '<div class="sb-skel"></div><div class="sb-skel"></div><div class="sb-skel"></div>';
    if (!A.list.length) return '<p class="empty-mini">Şu an internete bağlı bir uygulama yok.</p>';
    // Aynı programın birden çok kopyasını (ör. tarayıcı süreçleri) birleştir
    const groups = new Map();
    for (const a of A.list) {
      const key = a.path || `${a.name}#${a.pid}`;
      const g = groups.get(key) || { ...a, conns: [], count: 0, pids: [] };
      g.conns.push(...a.conns); g.count += a.count; g.pids.push(a.pid);
      groups.set(key, g);
    }
    const list = [...groups.values()].sort((x, y) => y.count - x.count);
    return list.map((a) => {
      const orgs = {};
      for (const c of a.conns) { const o = orgOf(c); if (o) orgs[o] = (orgs[o] || 0) + 1; }
      const top = Object.entries(orgs).sort((x, y) => y[1] - x[1]);
      const key = a.path || a.name;
      const open = S.apps.open[key];
      return `<div class="app-row ${open ? 'open' : ''}">
        <button class="app-main" data-act="app-toggle" data-key="${esc(key)}" aria-expanded="${!!open}">
          <span class="app-ico">${a.icon ? `<img src="${a.icon}" alt="">` : I.apps}</span>
          <span class="app-text"><b>${esc(appName(a))}</b><small>${esc(a.company || (a.path ? a.name + '.exe' : a.services.join(', ') || 'Windows hizmeti'))}</small></span>
          <span class="app-orgs">${top.slice(0, 3).map(([o]) => `<em class="org">${esc(o)}</em>`).join('')}${top.length > 3 ? `<em class="org more">+${top.length - 3}</em>` : ''}</span>
          <span class="app-n" title="Açık bağlantı">${a.count}</span>
          <span class="app-chev">${I.chevronDown}</span>
        </button>
        ${open ? `<div class="app-conns">${a.conns.slice(0, 40).map((c) => `<div class="ac"><span class="mono">${esc(c.host || c.ip)}</span><span class="soft">${esc(orgOf(c))}</span><span class="mono soft">${PORTS[c.port] ? `${PORTS[c.port]} · ` : ''}${c.port}</span></div>`).join('')}
          ${a.path ? `<div class="ac path"><span class="mono soft">${esc(a.path)}</span></div>` : ''}</div>` : ''}
      </div>`;
    }).join('');
  }

  // ============================================================ 3) Wi-Fi sinyal ve kanal analizi
  const qualOf = (rssi) => (rssi == null ? { t: '—', c: 'gray', n: 0 } : rssi >= -55 ? { t: 'Mükemmel', c: 'green', n: 4 } : rssi >= -67 ? { t: 'İyi', c: 'green', n: 3 } : rssi >= -75 ? { t: 'Orta', c: 'orange', n: 2 } : { t: 'Zayıf', c: 'red', n: 1 });
  const genOf = (r) => { const m = String(r || '').match(/802\.11(\w+)/i); const g = m && { be: 7, ax: 6, ac: 5, n: 4, g: 3, a: 2, b: 1 }[m[1].toLowerCase()]; return g ? `Wi-Fi ${g}` : (r || '—'); };
  const isInsecure = (auth) => /^open$|açık|wep/i.test(String(auth || '').trim());
  const authLabel = (auth, cipher) => (/^open$|açık/i.test(auth || '') ? 'Şifresiz (açık ağ)' : /wep/i.test(`${auth} ${cipher}`) ? 'WEP (güvensiz)' : /sae|wpa3/i.test(auth || '') ? 'WPA3' : /wpa2/i.test(auth || '') ? 'WPA2' : auth || '—');

  async function pollSignal() {
    const W = S.wsig;
    if (W.sBusy) return;
    W.sBusy = true;
    try {
      const r = await api.wifiSignal();
      if (r.ok) {
        W.cur = r.data;
        if (r.data.connected) { W.hist.push(r.data.rssi); if (W.hist.length > 60) W.hist.shift(); }
      }
    } finally { W.sBusy = false; }
    if (S.view === 'wifi' && S.wifi.tab === 'signal') paint('#ws-cur', sigCurHtml());
    wfPaint();
  }
  async function loadNets(scan = false) {
    const W = S.wsig;
    if (W.nBusy) return;
    W.nBusy = true;
    if (S.view === 'wifi' && S.wifi.tab === 'signal') paint('#ws-scan', scanBtnHtml());
    const r = await api.wifiNetworks({ scan });
    W.nBusy = false;
    if (r.ok) { W.nets = r.data; W.err = ''; W.t = Date.now(); wifiTrack(r.data); } else { W.err = r.error; if (!W.nets) W.nets = []; }
    if (S.view === 'wifi' && S.wifi.tab === 'signal') { paint('#ws-scan', scanBtnHtml()); paintChan(); paint('#ws-cur', sigCurHtml()); }
    wfPaint();
  }
  const scanBtnHtml = () => `<button class="btn sm" data-act="ws-scan" ${S.wsig.nBusy ? 'disabled' : ''}>${S.wsig.nBusy ? '<span class="spinner"></span>' : I.radar}<span>${S.wsig.nBusy ? 'Taranıyor…' : 'Yeniden tara'}</span></button>`;

  function sigCurHtml() {
    const c = S.wsig.cur;
    if (!c) return '<div class="empty-mini"><span class="spinner"></span></div>';
    if (!c.connected) return emptyHtml(ILL.unplugged, 'Wi-Fi\'ye bağlı değilsin', 'Bir Wi-Fi ağına bağlandığında sinyal gücü ve kanal bilgisi burada görünür.');
    const q = qualOf(c.rssi);
    const h = S.wsig.hist;
    const W = 220, H = 44;
    const yy = (v) => H - ((Math.max(-95, Math.min(-30, v)) + 95) / 65) * (H - 4);
    const sp = h.map((v, i) => `${i ? 'L' : 'M'}${(W - (h.length - 1 - i) * (W / 59)).toFixed(1)},${yy(v).toFixed(1)}`).join('');
    const ins = isInsecure(c.auth) || /wep/i.test(c.cipher);
    return `<div class="ws-hero c-${q.c}">
        <div class="ws-bars" aria-hidden="true">${[1, 2, 3, 4].map((n) => `<i class="${n <= q.n ? 'on' : ''}" style="height:${n * 25}%"></i>`).join('')}</div>
        <div class="ws-main"><span class="soft">${esc(c.ssid)}</span><b>${R('ws-q', q.t, true)}</b>
          <span class="ws-db mono">${R('ws-db', `${c.rssi} dBm`, true)} · %${c.signal}</span></div>
        <svg class="ws-spark ${h.length < 3 ? 'empty' : ''}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path d="${sp}"/></svg>
      </div>
      <div class="kv-grid">
        <div><span>Bant ve kanal</span><b>${esc(c.band || '—')} · ${c.channel || '—'}</b></div>
        <div><span>Standart</span><b>${esc(genOf(c.radio))}</b></div>
        <div><span>Bağlantı hızı</span><b class="mono">↓ ${c.rx || '—'} · ↑ ${c.tx || '—'} Mbps</b></div>
        <div><span>Güvenlik</span><b class="${ins ? 'bad-text' : ''}">${esc(authLabel(c.auth, c.cipher))}</b></div>
      </div>
      ${bandTipHtml(c)}
      ${q.n <= 2 ? `<div class="banner warn">${I.info}<span><b>Sinyal ${q.n === 1 ? 'zayıf' : 'orta'}.</b> Modeme yaklaşmak, araya giren duvar ve metal eşyaları azaltmak ya da ${/5|6/.test(c.band) ? '2.4 GHz ağına geçmek (daha uzağa ulaşır)' : '5 GHz ağına geçmek (daha az kalabalık)'} işe yarar.</span></div>` : ''}`;
  }

  const CH5 = [36, 40, 44, 48, 52, 56, 60, 64, 100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 144, 149, 153, 157, 161, 165];
  const block5 = (ch) => (ch <= 48 ? 0 : ch <= 64 ? 1 : ch <= 112 ? 2 : ch <= 128 ? 3 : ch <= 144 ? 4 : 5);
  function chanAdvice(nets, cur, band) {
    const mine = (n) => cur && cur.connected && (n.bssid === cur.bssid || looseSsid(n.ssid) === looseSsid(cur.ssid));
    const others = nets.filter((n) => !mine(n));
    if (band === '2.4') {
      const score = (c) => others.reduce((a, n) => a + Math.max(0, 1 - Math.abs(n.channel - c) / 5) * (n.signal / 100), 0);
      const best = [1, 6, 11].map((c) => ({ c, s: score(c) })).sort((a, b) => a.s - b.s)[0];
      const ownCh = cur && cur.connected && cur.channel <= 14 ? cur.channel : null;
      return { best: best.c, own: ownCh, ownScore: ownCh ? score(ownCh) : null, bestScore: best.s };
    }
    const bs = [0, 0, 0, 0, 0, 0];
    for (const n of others) bs[block5(n.channel)] += n.signal / 100;
    const firsts = [36, 52, 100, 116, 132, 149];
    // DFS dışı bloklar (36–48, 149–161) önce: radar kesintisi yaşatmaz
    const order = [0, 5, 1, 2, 3, 4].map((i) => ({ i, s: bs[i] + (i === 0 || i === 5 ? 0 : 0.15) })).sort((a, b) => a.s - b.s);
    const ownCh = cur && cur.connected && cur.channel > 14 && cur.channel < 180 ? cur.channel : null;
    return { best: firsts[order[0].i], own: ownCh, ownScore: ownCh ? bs[block5(ownCh)] : null, bestScore: order[0].s };
  }

  const chanBand = () => S.wsig.band || (S.wsig.cur && /^2/.test(S.wsig.cur.band || '') ? '2.4' : '5');
  const bandNets = (band) => (S.wsig.nets || []).filter((n) => (band === '2.4' ? n.channel <= 14 : n.channel > 14 && n.channel < 180));
  function netKind(n) {
    const cur = S.wsig.cur;
    if (!cur || !cur.connected) return 'other';
    if (n.bssid === cur.bssid) return 'mine';
    const pre = (b) => String(b || '').slice(0, 14);
    return looseSsid(n.ssid) === looseSsid(cur.ssid) || (cur.bssid && pre(n.bssid) === pre(cur.bssid)) ? 'mynet' : 'other';
  }
  const KIND_RANK = { mine: 0, mynet: 1, other: 2 };
  const netSort = (list) => [...list].sort((a, b) => KIND_RANK[netKind(a)] - KIND_RANK[netKind(b)] || b.signal - a.signal);

  // Kanal ekseni: 2.4 GHz'de gerçek kanal aralığı, 5 GHz'de kanal sırası (bantlar arasında boşluk)
  function chanAxis(band, nets) {
    if (band === '2.4') {
      const hi = Math.max(13, ...nets.map((n) => n.channel));
      const lo = -1.6, top = hi + 2.6;
      const x = (c) => ((c - lo) / (top - lo)) * 100;
      const ticks = [];
      for (let c = 1; c <= hi; c++) ticks.push({ c, x: x(c), k: [1, 6, 11].includes(c), minor: false });
      return { x, half: 2, ticks, dfs: null };
    }
    const used = new Set(nets.map((n) => n.channel));
    const all = [...new Set([...CH5, ...used])].sort((a, b) => a - b);
    const P = {};
    let pos = 0, prev = null;
    for (const c of all) { if (prev != null) pos += c - prev > 4 ? 1.8 : 1; P[c] = pos; prev = c; }
    const lo = -1.4, top = pos + 1.4;
    const x = (c) => ((P[c] - lo) / (top - lo)) * 100;
    const major = [36, 52, 100, 116, 132, 149, 165];
    const ticks = all.map((c) => ({ c, x: x(c), k: used.has(c), minor: !major.includes(c) && !used.has(c) }));
    const unit = 100 / (top - lo);
    return { x, half: 1, unit, ticks, dfs: { l: x(52) - unit * 0.5, r: x(144) + unit * 0.5 } };
  }

  function chanHtml() {
    const W = S.wsig;
    if (W.err === 'location') {
      return `<div class="banner warn">${I.lock}<span><b>Çevredeki ağları görmek için Windows konum izni gerekli.</b> Windows 11, Wi-Fi taramasını konum bilgisi saydığı için izin ister. Konum hizmetlerini ve "Masaüstü uygulamalarının konumuna erişmesine izin ver" seçeneğini aç.
        <button class="link" data-act="open-url" data-url="ms-settings:privacy-location">Konum ayarlarını aç</button></span></div>`;
    }
    if (!W.nets) return '<div class="empty-mini"><span class="spinner"></span></div>';
    const band = chanBand();
    const nets = bandNets(band);
    const cur = W.cur;
    const ax = chanAxis(band, nets);
    const yv = (sig) => 100 - sig * 0.94;
    const span = band === '2.4' ? (c) => [ax.x(c - ax.half), ax.x(c + ax.half)] : (c) => [ax.x(c) - ax.unit * 0.95, ax.x(c) + ax.unit * 0.95];
    let svg = '';
    for (const n of [...nets].sort((a, b) => KIND_RANK[netKind(b)] - KIND_RANK[netKind(a)] || a.signal - b.signal)) {
      const [x0, x1] = span(n.channel), xm = ax.x(n.channel), y = yv(n.signal);
      svg += `<path class="hump ${netKind(n)}" data-b="${esc(n.bssid)}" d="M${x0.toFixed(2)},100 C${(x0 + (xm - x0) * 0.5).toFixed(2)},${y.toFixed(2)} ${(x1 - (x1 - xm) * 0.5).toFixed(2)},${y.toFixed(2)} ${x1.toFixed(2)},100Z"><title>${esc(n.ssid || '(gizli ağ)')} · kanal ${n.channel} · %${n.signal}</title></path>`;
    }
    // Etiketler: önce kendi ağın, sonra en güçlüler; çakışanlar çizimden sonra ölçülerek gizlenir
    const seen = new Set();
    const labels = netSort(nets).filter((n) => { const k = `${n.ssid}|${n.channel}`; if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 14)
      .map((n) => `<span class="cl ${netKind(n)}" data-b="${esc(n.bssid)}" style="left:${ax.x(n.channel).toFixed(2)}%;top:${yv(n.signal).toFixed(2)}%">${esc(n.ssid || '(gizli)')}</span>`).join('');
    const grid = [75, 50, 25].map((v) => `<i class="cc-g" style="top:${yv(v)}%"></i>`).join('');
    const yl = [100, 75, 50, 25].map((v) => `<span style="top:${yv(v)}%">%${v}</span>`).join('');
    const dfs = ax.dfs ? `<div class="cc-dfs" style="left:${ax.dfs.l}%;width:${ax.dfs.r - ax.dfs.l}%"><span>Radar (DFS) kanalları</span></div>` : '';
    const xt = ax.ticks.map((t) => `<span class="${t.k ? 'k' : ''} ${t.minor ? 'minor' : ''}" style="left:${t.x}%">${t.c}</span>`).join('');

    const adv = chanAdvice(nets, cur, band);
    let advice;
    if (!nets.length) advice = `<div class="advice">${I.info}<span>Bu bantta ağ bulunamadı.</span></div>`;
    else if (adv.own == null) advice = `<div class="advice">${I.sparkle}<span>Bu bantta en sakin kanal: <b>${adv.best}</b>. Modemini bu banda kurarsan bu kanalı seç.</span></div>`;
    else if (adv.own === adv.best || adv.ownScore - adv.bestScore < 0.35) advice = `<div class="advice good">${I.check}<span>Kanalın (<b>${adv.own}</b>) zaten iyi durumda. Değiştirmene gerek yok.</span></div>`;
    else {
      const gw = gwOf(internetAdapter());
      advice = `<div class="advice warn">${I.sparkle}<span>Kanalın <b>${adv.own}</b> komşu ağlarla kalabalık. Modem ayarlarında kanalı <b>${adv.best}</b> yaparsan parazit azalır, bağlantı daha kararlı olur.</span>
        ${gw ? `<button class="btn sm" data-act="open-url" data-url="http://${esc(gw)}">${I.external}<span>Modem arayüzü</span></button>` : ''}</div>`;
    }
    const nOther = nets.filter((n) => netKind(n) === 'other').length;
    return `<div class="chan-top">${seg('wsband', 'band', [['2.4', '2.4 GHz'], ['5', '5 GHz']], band)}
        <span class="soft small">${nets.length} erişim noktası${nOther ? ` · ${nOther} komşu` : ''}${W.t ? ` · ${relTime(W.t)}` : ''}</span></div>
      <div class="chan-chart">
        <div class="cc-y">${yl}</div>
        <div class="cc-plot">${dfs}${grid}<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${svg}</svg>${labels}</div>
        <div class="cc-x">${xt}</div>
        <div class="cc-xt">Kanal</div>
      </div>
      <div class="legend-row"><span><i class="lg mine"></i>Bağlı olduğun</span><span><i class="lg mynet"></i>Senin ağının diğer vericileri</span><span><i class="lg other"></i>Komşu ağlar</span><span class="soft">Tepe ne kadar yüksekse sinyal o kadar güçlü</span></div>
      ${advice}${chanTrendHtml(band)}`;
  }

  function netsHtml() {
    const W = S.wsig;
    if (W.err === 'location') return `<div class="empty-mini soft">${I.lock}<span>Konum izni gerekli</span></div>`;
    if (!W.nets) return '<div class="empty-mini"><span class="spinner"></span></div>';
    const band = chanBand();
    const nets = netSort(bandNets(band));
    if (!nets.length) return `<div class="empty-mini soft">${band} GHz bandında ağ bulunamadı.</div>`;
    return `<div class="nr nr-head"><span></span><span>${band} GHz · ${nets.length} ağ</span><span>Kanal</span><span>Sinyal</span><span>Güvenlik</span></div>
      ${nets.map((n) => {
        const k = netKind(n);
        const q = qualOf(n.rssi);
        const ins = isInsecure(n.auth) || /wep/i.test(`${n.auth} ${n.cipher}`);
        return `<div class="nr ${k}" data-hl="${esc(n.bssid)}">
          <i class="nr-dot"></i>
          <span class="nr-name"><b>${esc(n.ssid || '(gizli ağ)')}${k === 'mine' ? ' <em class="badge o-dhcp">Bağlı</em>' : k === 'mynet' ? ' <em class="badge">Senin ağın</em>' : apBadge(n)}</b><small class="mono">${esc(n.bssid)}</small></span>
          <span class="nr-ch mono">${n.channel}</span>
          <span class="nr-sig c-${q.c}"><span class="mbars">${[1, 2, 3, 4].map((i) => `<i class="${i <= q.n ? 'on' : ''}"></i>`).join('')}</span><span class="mono">%${n.signal}</span></span>
          <span class="nr-sec ${ins ? 'bad-text' : ''}">${esc(authLabel(n.auth, n.cipher))}</span>
        </div>`;
      }).join('')}`;
  }

  function paintChan(force) {
    paint('#ws-chan', chanHtml(), force);
    paint('#ws-nets', netsHtml(), force);
    requestAnimationFrame(layoutChanLabels);
  }

  // Ağ adlarını çizdikten sonra ölç: kenarlara sığdır, çakışanı yukarı kaydır, yine çakışıyorsa gizle
  function layoutChanLabels() {
    const plot = document.querySelector('.cc-plot');
    if (!plot) return;
    const pr = plot.getBoundingClientRect();
    const chart = plot.closest('.chan-chart').getBoundingClientRect();
    const placed = [];
    const hit = (a) => placed.some((b) => a.l < b.r + 4 && a.r > b.l - 4 && a.t < b.b + 2 && a.b > b.t - 2);
    plot.querySelectorAll('.cl').forEach((el) => {
      el.classList.remove('hid');
      el.style.setProperty('--sx', '0px');
      el.style.setProperty('--dy', '0px');
      const r = el.getBoundingClientRect();
      let sx = 0;
      if (r.left < pr.left) sx = pr.left - r.left;
      else if (r.right > pr.right) sx = pr.right - r.right;
      el.style.setProperty('--sx', `${sx}px`);
      const h = r.height + 2;
      for (const dy of [0, h, 2 * h, -h * 1.6]) {
        const box = { l: r.left + sx, r: r.right + sx, t: r.top - dy, b: r.bottom - dy };
        if (box.t < chart.top || box.b > pr.bottom) continue;
        if (!hit(box)) { placed.push(box); el.style.setProperty('--dy', `${dy}px`); return; }
      }
      el.classList.add('hid');
    });
  }
  let chanRaf = 0;
  window.addEventListener('resize', () => { cancelAnimationFrame(chanRaf); chanRaf = requestAnimationFrame(layoutChanLabels); });
  // Listede bir ağın üzerine gelince grafikte onu öne çıkar
  document.addEventListener('mouseover', (e) => {
    const row = e.target.closest && e.target.closest('[data-hl]');
    const chart = document.querySelector('.cc-plot');
    if (!chart) return;
    const b = row ? row.dataset.hl : '';
    if (chart.dataset.hl === b) return;
    chart.dataset.hl = b;
    chart.classList.toggle('hl', !!b);
    chart.querySelectorAll('[data-b]').forEach((el) => el.classList.toggle('on', el.dataset.b === b));
  });

  function signalTabHtml() {
    return `<div class="wsig"><section class="group p-cur"><div class="group-head"><h3>Bağlı olduğun ağ</h3><span class="sub">Canlı sinyal gücü</span></div>
        <div class="card pad" id="ws-cur">${sigCurHtml()}</div></section>
      <button class="sec-link p-sec" data-act="nav" data-view="security">${I.shield}<span><b>Bu ağ ne kadar güvenli?</b><small>WPS, modemin açık kapıları, DNS ve daha fazlasını kontrol et</small></span>${I.chevron}</button>
      <section class="group p-chg"><div class="group-head p-chh"><h3>Kanallar ve çevredeki ağlar</h3><span class="sub">Hangi kanal kalabalık, hangisi sakin</span><span class="grow"></span><span id="ws-scan">${scanBtnHtml()}</span></div>
        <div class="cols wsc">
          <div class="card pad p-chan" id="ws-chan">${chanHtml()}</div>
          <div class="card list nets-card p-nets" id="ws-nets">${netsHtml()}</div>
        </div></section></div>`;
  }

  // ============================================================ 8 + 13) ağ güvenliği ve paylaşım
  const netDisp = (n) => String(n || '').replace(/\s+\d+$/, '');
  async function secRefresh() {
    const r = await api.netCategory();
    if (r.ok) S.sec.cats = r.data;
    paintSec();
  }
  function paintSec() {
    if (S.view === 'security') paint('#sec-card', secCardHtml());
  }
  function secCardHtml() {
    const cats = S.sec.cats;
    if (!cats) return '';
    if (!cats.length) return '';
    const trusted = S.settings.trustedNets || [];
    const sig = S.wsig.cur;
    return `<section class="group"><div class="group-head"><h3>Paylaşım ve görünürlük</h3><span class="sub">Bu bilgisayar ağdaki diğer cihazlara görünsün mü?</span></div>
      <div class="card list">${cats.map((c) => {
        const priv = c.category === 'Private';
        const isWifi = /wi-?fi|wlan|kablosuz/i.test(c.alias);
        const ins = isWifi && sig && sig.connected && (isInsecure(sig.auth) || /wep/i.test(sig.cipher));
        const tr = trusted.includes(c.name);
        return `<div class="sec-row">
          <span class="sec-ico ${ins ? 'red' : priv ? 'blue' : 'green'}">${ins ? I.alert : priv ? I.devices : I.shield}</span>
          <div class="sec-main"><b>${esc(netDisp(c.name))}</b>
            <small>${priv ? 'Özel ağ · dosya ve yazıcı paylaşımı açık, bu bilgisayar ağda görünür' : 'Ortak ağ · paylaşım kapalı, bu bilgisayar ağda gizli'} · ${esc(c.alias)}</small>
            ${ins ? `<div class="sec-warn">${I.alert}<span><b>Bu ağ ${/wep/i.test(`${sig.auth} ${sig.cipher}`) ? 'eski ve kırılabilir WEP şifrelemesi kullanıyor' : 'şifresiz'}.</b> Aynı ağdaki biri trafiğini görebilir. Önemli şifreler girme, mümkünse VPN kullan.</span></div>` : ''}</div>
          <label class="sec-trust" title="Güvendiğin ağlarda paylaşım açık kalır"><span>Güveniyorum</span>
            <input type="checkbox" class="switch" data-act="trust-net" data-name="${esc(c.name)}" data-if="${c.ifIndex}" ${tr || (priv && !S.settings.autoShare) ? 'checked' : ''} ${ins ? 'disabled' : ''}></label>
        </div>`;
      }).join('')}</div>
      <p class="note">${I.info} Güvendiğin ağlarda (ev, ofis) dosya ve yazıcı paylaşımı açık kalır. Diğer ağlarda bilgisayarın gizlenir.</p>
    </section>`;
  }
  async function setCategory(ifIndex, category, name) {
    if (!S.isAdmin) { adminSheet(); return false; }
    const r = await api.netCategory({ action: 'set', ifIndex, category });
    if (!r.ok) { toast(`Ağ türü değiştirilemedi: ${r.error}`, 'err'); return false; }
    S.sec.cats = r.data;
    logEvent('security', category === 'Private' ? `${netDisp(name)} özel ağ yapıldı` : `${netDisp(name)} ortak ağ yapıldı`, category === 'Private' ? 'Dosya ve yazıcı paylaşımı açık' : 'Paylaşım kapatıldı, bilgisayar ağda gizli');
    paintSec();
    return true;
  }
  let secAlerted = '';
  async function secCheck() {
    if (S.sec.busy) return;
    S.sec.busy = true;
    try {
      const [sr, cr] = await Promise.all([api.wifiSignal(), api.netCategory()]);
      if (sr.ok) S.wsig.cur = sr.data;
      if (cr.ok) S.sec.cats = cr.data;
      const sig = S.wsig.cur;
      const ins = sig && sig.connected && (isInsecure(sig.auth) || /wep/i.test(sig.cipher));
      if (ins && S.settings.insecureAlert !== false && secAlerted !== sig.ssid) {
        secAlerted = sig.ssid;
        const wep = /wep/i.test(`${sig.auth} ${sig.cipher}`);
        notify('Güvensiz Wi-Fi ağı', `“${sig.ssid}” ${wep ? 'WEP kullanıyor' : 'şifresiz'}. Önemli bilgiler girmeden önce dikkat et.`, { kind: 'wifi', view: 'security' });
        logEvent('security', `Güvensiz ağ: ${sig.ssid}`, wep ? 'WEP şifreleme (kolay kırılır)' : 'Şifresiz açık ağ');
      }
      if (!ins) secAlerted = '';
      if (ins) await openWifiGuard(sig);
      if (S.settings.autoShare && S.isAdmin && S.sec.cats) {
        const trusted = S.settings.trustedNets || [];
        for (const c of S.sec.cats) {
          const isWifi = /wi-?fi|wlan|kablosuz/i.test(c.alias);
          const want = trusted.includes(c.name) && !(isWifi && ins) ? 'Private' : 'Public';
          if (c.category !== want && c.category !== 'DomainAuthenticated') await setCategory(c.ifIndex, want, c.name);
        }
      }
    } finally { S.sec.busy = false; }
    paintSec();
    if (S.view === 'connection') paint('#mon-top', monTopHtml());
    gwWatch().catch(() => {});
  }

  // ============================================================ 9) mini pencere
  function setMiniOn(on) {
    S.settings.mini = !!on;
    saveSettings();
    api.miniSet(!!on);
    syncMiniUi();
  }
  // Sayfayı yeniden çizmeden yalnızca mini pencere düğmesini ve ayar anahtarını güncelle
  function syncMiniUi() {
    const on = !!S.settings.mini;
    const b = $('[data-act="mini-toggle"]');
    if (b) {
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on);
      const l = b.querySelector('.lbl');
      if (l) l.textContent = window.T ? window.T(on ? 'Mini pencereyi kapat' : 'Mini pencere') : (on ? 'Mini pencereyi kapat' : 'Mini pencere');
    }
    const t = $('[data-act="set-toggle"][data-key="mini"]');
    if (t) t.checked = on;
  }
  function pushMini() {
    const st = MON_STATES[S.mon.state];
    const last = [...S.mon.samples].reverse().find((x) => !x.err);
    const ms = last && typeof last.net === 'number' ? Math.round(last.net) : null;
    const ssid = S.ssid ? ` · ${S.ssid}` : '';
    const short = MON_SHORT[S.mon.state] || st.t;
    const c = { green: 'green', orange: 'orange', red: 'red' }[st.c] || '';
    api.miniMon({ c, t: (window.T ? window.T(short) : short) + ssid, ms });
  }

  // ============================================================ 14) ağ haritası
  function mapHtml(devs, a) {
    const gw = gwOf(a);
    const own = new Set(a.ips.map((x) => x.ip));
    const router = devs.find((d) => d.ip === gw);
    const rest = devs.filter((d) => d !== router);
    // Bu bilgisayar haritada her zaman görünsün
    if (!rest.some((d) => own.has(d.ip))) rest.unshift({ ip: primaryIp(a), mac: a.mac || '', ms: 0, self: true });
    rest.sort((x, y) => own.has(y.ip) - own.has(x.ip) || (C.parseIP(x.ip) || 0) - (C.parseIP(y.ip) || 0));
    const cx = 50, cy = 50;
    const n = rest.length;
    // Halka sayısı cihaz sayısına göre; her halkaya çevresiyle orantılı sayıda cihaz düşer
    const radii = n <= 12 ? [[38, 34]] : n <= 26 ? [[26, 22], [44, 38]] : [[20, 17], [33, 28], [46, 39]];
    const tot = radii.reduce((a, r) => a + r[0], 0);
    const rings = [];
    let i = 0;
    radii.forEach((r, k) => { const cap = k === radii.length - 1 ? n - i : Math.round((n * r[0]) / tot); rings.push(rest.slice(i, i + cap)); i += cap; });
    const nodes = [];
    rings.forEach((ring, ri) => {
      const [rx, ry] = radii[ri];
      // Üstteki internet hattına çakışmasın diye tepe bölgesini boş bırak
      const a0 = -60, span = 300;
      ring.forEach((d, k) => {
        const ang = ((a0 + (span * (k + 0.5)) / ring.length) * Math.PI) / 180;
        nodes.push({ d, x: cx + rx * Math.sin(ang), y: cy - ry * Math.cos(ang) });
      });
    });
    const col = (ms) => (ms < 0 ? 'sleep' : ms <= 20 ? 'fast' : ms <= 100 ? 'mid' : 'slow');
    const lines = nodes.map((n) => `<line x1="${cx}" y1="${cy}" x2="${n.x}" y2="${n.y}" class="ml ${col(n.d.ms)}"/>`).join('');
    const nodeHtml = (n) => {
      const d = n.d;
      const me = own.has(d.ip) || d.self;
      const inf = me ? { ico: 'computer', t: 'Bu bilgisayar' } : devInfo(d, a);
      const fresh = S.scan.res && isNewDev(S.scan.res, d);
      return `<button class="mn ${me ? 'me' : ''} ${d.ms < 0 ? 'sleep' : ''} ${fresh ? 'fresh' : ''}" style="left:${n.x}%;top:${n.y}%" ${me ? '' : `data-act="dev-menu" data-ip="${esc(d.ip)}" data-mac="${esc(d.mac)}"`} title="${esc(inf.t)} · ${esc(d.ip)}${d.ms >= 0 ? ` · ${d.ms} ms` : ''}">
        <span class="mn-ico i-${inf.ico}">${I[inf.ico] || I.device}</span><span class="mn-t">${esc(inf.t)}</span><span class="mn-ip mono">${esc(d.ip.split('.').slice(-1)[0] ? `.${d.ip.split('.').pop()}` : d.ip)}</span></button>`;
    };
    return `<div class="netmap ${n > 26 ? 'dense' : n > 12 ? 'mid' : ''}">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><line x1="${cx}" y1="5" x2="${cx}" y2="${cy}" class="ml net"/>${lines}</svg>
      <div class="mn inet" style="left:${cx}%;top:5%"><span class="mn-ico">${I.globe}</span><span class="mn-t">İnternet</span></div>
      <button class="mn router" style="left:${cx}%;top:${cy}%" ${router ? `data-act="dev-menu" data-ip="${esc(router.ip)}" data-mac="${esc(router.mac)}"` : ''} title="Modem · ${esc(gw)}">
        <span class="mn-ico">${I.router}</span><span class="mn-t">Modem</span><span class="mn-ip mono">${esc(gw)}</span></button>
      ${nodes.map(nodeHtml).join('')}
      <div class="map-legend"><span><i class="ml-d fast"></i>Hızlı</span><span><i class="ml-d mid"></i>Orta</span><span><i class="ml-d slow"></i>Yavaş</span><span><i class="ml-d sleep"></i>Uykuda</span></div>
    </div>`;
  }

  // ============================================================ 17) zamanlanmış görevler
  const DAYN = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
  const SCH_ACTS = {
    profile: { ico: 'layers', c: 'blue', t: 'Profil uygula', d: 'Seçtiğin profili internet kartına uygular' },
    flushdns: { ico: 'flame', c: 'orange', t: 'DNS önbelleğini temizle', d: 'Siteler açılmıyorsa iyi gelir' },
    renew: { ico: 'refresh', c: 'teal', t: 'IP adresini yenile', d: 'Modemden yeni adres ister (DHCP)' },
    speed: { ico: 'gauge', c: 'purple', t: 'Hız testi yap', d: 'Sonuç Bağlantı sayfasındaki geçmişe eklenir' },
  };
  const daysLabel = (days) => {
    const d = [...days].sort();
    if (d.length === 7) return 'Her gün';
    if (d.join() === '1,2,3,4,5') return 'Hafta içi';
    if (d.join() === '0,6') return 'Hafta sonu';
    return [1, 2, 3, 4, 5, 6, 0].filter((x) => d.includes(x)).map((x) => DAYN[x]).join(', ');
  };
  const schTitle = (s) => {
    if (s.action === 'profile') { const p = S.profiles.find((x) => x.id === s.profileId); return p ? `“${p.name}” profilini uygula` : 'Profil uygula (silinmiş profil)'; }
    return SCH_ACTS[s.action].t;
  };
  function schedListHtml() {
    const list = S.schedules;
    return `<div class="toggle-row"><span><b>Zamanlanmış görevler</b><small>Vela açıkken (tepside de olur) çalışır. “Windows açılışında başlat” açıksa hiç kaçmaz.</small></span>
      <button class="btn sm" data-act="sch-edit">${I.plus}<span>Görev ekle</span></button></div>
    ${list.length ? list.map((s) => {
      const A = SCH_ACTS[s.action];
      const p = s.action === 'profile' && S.profiles.find((x) => x.id === s.profileId);
      return `<div class="sch-row ${s.on ? '' : 'off'}">
        ${p ? pIcon(p, 'sch-pi') : `<span class="tc-ico ${A.c}">${I[A.ico]}</span>`}
        <button class="sch-main" data-act="sch-edit" data-id="${s.id}"><b>${esc(schTitle(s))}</b><small><span class="mono">${esc(s.time)}</span> · ${daysLabel(s.days)}${s.lastRun ? ` · son: ${relTime(s.lastRun)}` : ''}</small></button>
        <input type="checkbox" class="switch" data-act="sch-toggle" data-id="${s.id}" ${s.on ? 'checked' : ''} aria-label="Etkin">
      </div>`;
    }).join('') : `<div class="sch-empty">${I.calendar}<span>Henüz görev yok. Örneğin her sabah 09:00'da ofis profilini uygulat.</span></div>`}
`;
  }
  function schedSheet(id) {
    const old = id && S.schedules.find((x) => x.id === id);
    S.schDraft = old ? { ...old, days: [...old.days] } : { id: '', action: 'profile', profileId: (S.profiles[0] || {}).id || '', time: '09:00', days: [1, 2, 3, 4, 5], on: true };
    renderSchedSheet();
  }
  function renderSchedSheet() {
    const d = S.schDraft;
    const preset = daysLabel(d.days);
    sheet(`<div class="sheet-head"><h2>${d.id ? 'Görevi düzenle' : 'Yeni görev'}</h2><p>Belirlediğin saatte Vela bu işi kendiliğinden yapar.</p></div>
      <div class="sheet-body">
        <div class="sch-acts" role="radiogroup">${Object.entries(SCH_ACTS).map(([k, A]) => `<button class="sch-act ${d.action === k ? 'on' : ''}" data-act="sch-set" data-k="action" data-v="${k}" role="radio" aria-checked="${d.action === k}">
          <span class="tc-ico ${A.c}">${I[A.ico]}</span><b>${A.t}</b><small>${A.d}</small></button>`).join('')}</div>
        ${d.action === 'profile' ? `<div class="fld"><span>Profil</span><div class="sch-profs">${S.profiles.map((p) => `<button class="chip ${d.profileId === p.id ? 'on' : ''}" data-act="sch-set" data-k="profileId" data-v="${p.id}">${pIcon(p, 'chip-pi')}<span>${esc(p.name)}</span></button>`).join('') || '<span class="soft">Önce bir profil oluştur.</span>'}</div></div>` : ''}
        <div class="fld-row sch-when">
          <label class="fld"><span>Saat</span><input id="sch-time" type="time" value="${esc(d.time)}"></label>
          <div class="fld sch-rep"><span>Tekrar</span>${seg('schp', 'preset', [['all', 'Her gün'], ['wd', 'Hafta içi'], ['we', 'Hafta sonu']], preset === 'Her gün' ? 'all' : preset === 'Hafta içi' ? 'wd' : preset === 'Hafta sonu' ? 'we' : '')}</div>
        </div>
        <div class="day-chips">${[1, 2, 3, 4, 5, 6, 0].map((x) => `<button class="day ${d.days.includes(x) ? 'on' : ''}" data-act="sch-day" data-d="${x}" aria-pressed="${d.days.includes(x)}">${DAYN[x]}</button>`).join('')}</div>
      </div>
      <div class="sheet-foot">${d.id ? '<button class="btn ghost danger" data-act="sch-del">Sil</button>' : ''}<span class="grow"></span>
        <button class="btn" data-act="sheet-close">Vazgeç</button><button class="btn primary" data-act="sch-save" data-primary>${I.check}<span>Kaydet</span></button></div>`, { cls: 'narrow', keepScroll: true });
  }
  async function runSchedule(s) {
    const title = schTitle(s);
    let ok = true, note = '';
    try {
      if (s.action === 'profile') {
        const p = S.profiles.find((x) => x.id === s.profileId);
        if (!p) throw new Error('Profil bulunamadı');
        if (!S.isAdmin) throw new Error('Yönetici izni gerekli');
        await refreshAdapters({ quiet: true });
        const a = S.adapters.find((x) => x.name === p.adapterHint && x.status === 'Up') || internetAdapter() || S.adapters.find((x) => x.status === 'Up' && !isVirtual(x));
        if (!a) throw new Error('Bağlı ağ kartı yok');
        const cfg = profileCfg(p);
        if (normCfg(cfg) !== normCfg(adapterToConfig(a))) {
          const before = adapterToConfig(a);
          const r = await api.apply({ ifIndex: a.ifIndex, ...cfg });
          if (!r.ok) throw new Error(r.error);
          pushHistory({ ifIndex: a.ifIndex, adapter: a.name, label: `Zamanlanmış: ${p.name}`, before, after: cfg });
          p.lastUsed = Date.now(); saveProfiles();
          await wait(1500);
          await refreshAdapters({ reset: true, quiet: true });
          note = `${a.name} kartına uygulandı`;
        } else note = 'Ayarlar zaten aynıydı';
      } else if (s.action === 'flushdns') {
        const r = await api.tool({ action: 'flushdns' });
        if (!r.ok) throw new Error(r.error);
        note = 'Önbellek temizlendi';
      } else if (s.action === 'renew') {
        const a = internetAdapter() || S.adapters.find((x) => x.status === 'Up' && x.dhcp && !isVirtual(x));
        if (!a || !a.dhcp) throw new Error('DHCP kullanan bağlı kart yok');
        const r = await api.tool({ action: 'renew', ifIndex: a.ifIndex });
        if (!r.ok) throw new Error(r.error);
        await refreshAdapters({ quiet: true });
        note = `Yeni adres: ${primaryIp(adapterById(a.ifIndex) || a) || '—'}`;
      } else if (s.action === 'speed') {
        await startSpeed({ silent: true });
        const h = S.speed.history[0];
        note = h && Date.now() - h.time < 120000 ? `↓ ${h.down} · ↑ ${h.up} Mbps · ${h.ping} ms` : 'Tamamlanamadı';
      }
    } catch (e) { ok = false; note = e.message || String(e); }
    logEvent('task', title, `${ok ? '' : 'Başarısız: '}${note}`, { ok });
    notify(ok ? `Görev tamamlandı: ${title}` : `Görev başarısız: ${title}`, note, { kind: 'task', view: 'history' });
  }
  function schedTick() {
    const now = new Date();
    const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const stamp = `${now.toDateString()} ${hm}`;
    let changed = false;
    for (const s of S.schedules) {
      if (!s.on || s.time !== hm || !s.days.includes(now.getDay()) || s.stamp === stamp) continue;
      s.stamp = stamp; s.lastRun = Date.now(); changed = true;
      runSchedule(s);
    }
    if (changed) { api.storeSet('schedules', S.schedules); if (S.view === 'settings') paint('#sch-list', schedListHtml(), true); }
  }

  // ============================================================ 20) zaman çizelgesi
  const TL_TYPES = {
    apply: { ico: 'sliders', c: 'blue', f: 'apply' }, outage: { ico: 'alert', c: 'red', f: 'outage' }, speed: { ico: 'gauge', c: 'purple', f: 'speed' },
    net: { ico: 'wifi', c: 'teal', f: 'net' }, device: { ico: 'devices', c: 'indigo', f: 'device' }, task: { ico: 'calendar', c: 'orange', f: 'task' },
    security: { ico: 'shield', c: 'green', f: 'security' }, update: { ico: 'update', c: 'blue', f: 'net' },
  };
  const TL_FILTERS = [['all', 'Tümü'], ['apply', 'Ayar değişiklikleri'], ['outage', 'Kesintiler'], ['speed', 'Hız testleri'], ['net', 'Ağ değişimleri'], ['device', 'Cihazlar'], ['task', 'Görevler'], ['security', 'Güvenlik']];
  const OUT_KIND = { offline: 'Ağ bağlantısı yoktu', nogw: 'Modeme ulaşılamadı', noinet: 'İnternet kesildi' };
  function tlItems() {
    const out = [];
    for (const e of S.history) out.push({ type: 'apply', time: e.time, e });
    for (const o of S.outages) out.push({ type: 'outage', time: o.start, title: OUT_KIND[o.kind] || 'Kesinti', sub: `${fmtDur(o.end - o.start)} sürdü · ${timeOf(o.end)}'de düzeldi` });
    for (const h of S.speed.history) out.push({ type: 'speed', time: h.time, title: `Hız testi${h.auto ? ' (otomatik)' : ''}`, sub: `↓ ${h.down} Mbps · ↑ ${h.up} Mbps · ${h.ping} ms` });
    for (const e of S.events) out.push(e);
    return out.sort((a, b) => b.time - a.time).slice(0, 500);
  }
  function viewHistory() {
    const f = S.tl.f;
    const all = tlItems();
    const items = all.filter((x) => f === 'all' || (TL_TYPES[x.type] || {}).f === f);
    const head = `<div class="page-head"><div><h1>Zaman Çizelgesi</h1><p>Ağında olan her şey tek yerde: ayar değişiklikleri, kesintiler, hız testleri, yeni cihazlar ve görevler.</p></div>
      <div class="page-actions">${S.history.length || S.events.length ? `<button class="btn ghost" data-act="clear-history">${I.trash}<span class="lbl">Temizle</span></button>` : ''}</div></div>
      <div class="chips tl-filters" role="tablist">${TL_FILTERS.map(([k, l]) => { const n = k === 'all' ? all.length : all.filter((x) => (TL_TYPES[x.type] || {}).f === k).length; return n || k === 'all' ? `<button class="chip ${f === k ? 'on' : ''}" data-act="tl-filter" data-f="${k}" role="tab" aria-selected="${f === k}">${l}<em>${n}</em></button>` : ''; }).join('')}</div>`;
    if (!all.length) return head + emptyHtml(ILL.history, 'Henüz kayıt yok', 'Uyguladığın değişiklikler, bağlantı kesintileri, hız testleri ve ağına katılan cihazlar burada birikir.');
    if (!items.length) return head + '<p class="empty-mini">Bu türde kayıt yok.</p>';
    const groups = {};
    for (const e of items) {
      const day = new Date(e.time).toLocaleDateString(LOC(), { weekday: 'long', day: 'numeric', month: 'long' });
      (groups[day] = groups[day] || []).push(e);
    }
    const row = (x) => {
      const T = TL_TYPES[x.type] || TL_TYPES.net;
      if (x.type === 'apply' && x.e) {
        const e = x.e;
        return `<div class="tl-row"><span class="tl-dot ${T.c}">${I[T.ico]}</span><span class="tl-time mono">${timeOf(e.time)}</span>
          <div class="tl-main"><b>${esc(e.label)}${e.reverted ? ' <em class="badge">Geri alındı</em>' : ''}</b><small>${esc(e.adapter)}</small>
            <div class="h-diff mono"><span>${esc(summary(e.before))}</span>${I.chevron}<span>${esc(summary(e.after))}</span></div></div>
          <button class="btn sm" data-act="history-restore" data-id="${e.id}" title="Bu değişiklikten önceki hâle dön">${I.undo}<span class="lbl">Önceki hâle dön</span></button></div>`;
      }
      return `<div class="tl-row"><span class="tl-dot ${x.ok === false ? 'red' : T.c}">${I[T.ico]}</span><span class="tl-time mono">${timeOf(x.time)}</span>
        <div class="tl-main"><b>${esc(x.title)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</div></div>`;
    };
    return head + Object.entries(groups).map(([day, list]) => `
      <section class="group"><div class="group-head"><h3>${esc(day)}</h3><span class="sub">${list.length} olay</span></div>
      <div class="card list tl">${list.map(row).join('')}</div></section>`).join('');
  }

  // ============================================================ 18) güncelleme
  async function checkUpdate({ quiet = false } = {}) {
    const U = S.upd;
    if (U.busy) return;
    if (!S.settings.updateSource) { if (!quiet) toast('Önce güncelleme kaynağını seç', 'info'); return; }
    U.busy = true; U.err = '';
    paint('#upd-card', updHtml(), true);
    const r = await api.updCheck(S.settings.updateSource);
    U.busy = false; U.checked = Date.now();
    if (r.ok) U.info = r.data; else U.err = r.error === 'nosource' ? '' : r.error;
    paint('#upd-card', updHtml(), true);
    if (!quiet) toast(r.ok ? (r.data.available ? `Vela ${r.data.version} hazır` : 'Vela güncel') : `Denetlenemedi: ${r.error}`, r.ok ? (r.data.available ? 'ok' : 'info') : 'err');
  }
  async function installUpdate() {
    const ok = await confirmSheet({ title: `Vela ${S.upd.info.version} yüklensin mi?`, text: 'Vela kapanır, yeni sürüm sessizce kurulur ve kendiliğinden yeniden açılır. Profillerin ve ayarların korunur.', ok: 'Yükle ve yeniden başlat', icon: I.update });
    if (!ok) return;
    S.upd.installing = true; S.upd.pct = 0;
    paint('#upd-card', updHtml(), true);
    const r = await api.updInstall();
    if (!r.ok) { S.upd.installing = false; toast(`Güncelleme yüklenemedi: ${r.error}`, 'err', 6000); paint('#upd-card', updHtml(), true); }
  }
  function updHtml() {
    const U = S.upd;
    const s = S.settings;
    const av = U.info && U.info.available;
    let status;
    if (U.installing) status = `<div class="upd-st blue"><span class="spinner"></span><div><b>Yükleniyor…</b><small>${U.pct ? `%${Math.round(U.pct * 100)} indirildi` : 'Hazırlanıyor'}. Vela birazdan yeniden açılacak.</small></div></div>`;
    else if (av) status = `<div class="upd-st green"><span class="upd-ico">${I.download}</span><div><b>Vela ${esc(U.info.version)} hazır</b><small>Şu anki sürüm ${esc(S.version)}. Profillerin ve ayarların korunur.</small></div>
      <button class="btn primary sm" data-act="upd-install">${I.update}<span>Yükle ve yeniden başlat</span></button></div>`;
    else status = `<div class="upd-st"><span class="upd-ico">${I.check}</span><div><b>Vela ${esc(S.version)}</b><small>${U.err ? `<span class="bad-text">${esc(U.err)}</span>` : U.checked ? `Güncel · ${relTime(U.checked)} denetlendi` : s.updateSource ? 'Henüz denetlenmedi' : 'Güncelleme kaynağı seçilmedi'}</small></div>
      <button class="btn sm" data-act="upd-check" ${U.busy || !s.updateSource ? 'disabled' : ''}>${U.busy ? '<span class="spinner"></span>' : I.refresh}<span>Denetle</span></button></div>`;
    return `${status}
      <div class="toggle-row"><span><b>Güncelleme kaynağı</b><small>Yeni kurulum dosyalarının (Vela Setup x.y.z.exe) bulunduğu klasör ya da web adresi</small></span>
        <span class="upd-src"><input id="upd-src" value="${esc(s.updateSource || '')}" placeholder="ör. \\\\sunucu\\vela ya da https://…" spellcheck="false"><button class="btn sm" data-act="upd-pick">${I.layers}<span>Klasör seç</span></button></span></div>
      ${toggleRow('autoUpdate', 'Güncellemeleri kendiliğinden denetle', 'Açılışta ve 6 saatte bir bakar, yeni sürüm varsa bildirir')}`;
  }

  // ============================================================ 22) dil
  function setLang(l) {
    S.settings.lang = l;
    saveSettings();
    window.I18N.set(l);
    Object.keys(paintCache).forEach((k) => delete paintCache[k]);
    render();
    pushMini();
    pushTrayIcons();
  }

  // ------------------------------------------------------------ yeni eylemler
  Object.assign(newActions3, {
    'quota-edit': () => quotaSheet(),
    'quota-save': (el) => {
      if (el.dataset.off) { S.settings.quotaGB = 0; }
      else {
        const gb = Math.max(0, Number($('#q-gb').value) || 0);
        const day = Math.min(28, Math.max(1, Math.round(Number($('#q-day').value) || 1)));
        S.settings.quotaGB = gb; S.settings.quotaDay = day;
      }
      saveSettings(); closeSheet(); loadTrafficHist();
      toast(S.settings.quotaGB ? `Aylık ${S.settings.quotaGB} GB kota takip ediliyor` : 'Kota takibi kapatıldı', 'ok');
    },
    'apps-reload': () => loadApps(),
    'app-toggle': (el) => { const k = el.dataset.key; S.apps.open[k] = !S.apps.open[k]; paint('#tr-apps', appsHtml()); },
    'mini-toggle': () => setMiniOn(!S.settings.mini),
    'wifi-tab': (el) => {},
    'ws-scan': () => loadNets(true),
    'trust-net': async (el) => {
      const name = el.dataset.name, ifIndex = Number(el.dataset.if);
      const on = el.checked;
      const list = new Set(S.settings.trustedNets || []);
      if (on) list.add(name); else list.delete(name);
      S.settings.trustedNets = [...list];
      saveSettings();
      const ok = await setCategory(ifIndex, on ? 'Private' : 'Public', name);
      if (ok) toast(on ? `${netDisp(name)}: paylaşım açık (Özel ağ)` : `${netDisp(name)}: paylaşım kapalı (Ortak ağ)`, 'ok');
      else { el.checked = !on; }
    },
    'tl-filter': (el) => { S.tl.f = el.dataset.f; renderView(); },
    'sch-edit': (el) => schedSheet(el.dataset.id),
    'sch-set': (el) => { S.schDraft[el.dataset.k] = el.dataset.v; const t = $('#sch-time'); if (t) S.schDraft.time = t.value || S.schDraft.time; renderSchedSheet(); },
    'sch-day': (el) => {
      const d = Number(el.dataset.d); const D = S.schDraft;
      D.days = D.days.includes(d) ? D.days.filter((x) => x !== d) : [...D.days, d];
      const t = $('#sch-time'); if (t) D.time = t.value || D.time;
      renderSchedSheet();
    },
    'sch-save': () => {
      const D = S.schDraft;
      const t = $('#sch-time');
      if (t && t.value) D.time = t.value;
      if (!/^\d\d:\d\d$/.test(D.time)) return toast('Geçerli bir saat seç', 'err');
      if (!D.days.length) return toast('En az bir gün seç', 'err');
      if (D.action === 'profile' && !S.profiles.some((p) => p.id === D.profileId)) return toast('Bir profil seç', 'err');
      if (D.action !== 'profile') delete D.profileId;
      if (D.id) S.schedules = S.schedules.map((x) => (x.id === D.id ? { ...D, stamp: '' } : x));
      else S.schedules.push({ ...D, id: uid() });
      api.storeSet('schedules', S.schedules);
      closeSheet();
      paint('#sch-list', schedListHtml(), true);
      toast(`${schTitle(D)} · ${daysLabel(D.days)} ${D.time}`, 'ok', 4000);
    },
    'sch-del': async () => {
      const id = S.schDraft.id;
      S.schedules = S.schedules.filter((x) => x.id !== id);
      api.storeSet('schedules', S.schedules);
      closeSheet();
      paint('#sch-list', schedListHtml(), true);
      toast('Görev silindi', 'info');
    },
    'sch-toggle': (el) => {
      const s = S.schedules.find((x) => x.id === el.dataset.id);
      if (!s) return;
      s.on = el.checked;
      api.storeSet('schedules', S.schedules);
      el.closest('.sch-row').classList.toggle('off', !s.on);
    },
    'upd-check': () => checkUpdate(),
    'upd-install': () => installUpdate(),
    'upd-pick': async () => {
      const p = await api.updPick();
      if (!p) return;
      S.settings.updateSource = p; saveSettings();
      paint('#upd-card', updHtml(), true);
      checkUpdate();
    },
    'set-lang': (el) => setLang(el.dataset.v),
  });

  // 2 sn'lik görünüm saati: açık sayfanın canlı verilerini tazeler
  setInterval(() => {
    if (document.hidden) return;
    if (S.view === 'wifi' && S.wifi.tab === 'signal') pollSignal();
    if (S.view === 'wifi' && S.wifi.tab === 'saved' && S.wifi.list && (S.wfTick = (S.wfTick || 0) + 1) % 3 === 0) pollSignal();
    if (S.view === 'connection' && !S.apps.busy && Date.now() - S.apps.t > 10000) loadApps(true);
    if (S.view === 'connection' && Date.now() - (S.traf.histT || 0) > 60000) { S.traf.histT = Date.now(); loadTrafficHist(); }
  }, 2000);
  setInterval(schedTick, 15000);
  setInterval(() => secCheck(), 120000);


  // ============================================================ ağ güvenlik kontrolü
  const SEC_STEPS = [
    ['enc', 'Wi-Fi şifrelemesi'], ['wps', 'WPS'], ['twin', 'Sahte erişim noktası'], ['ports', 'Modemin açık kapıları'],
    ['upnp', 'UPnP ve açılmış kapılar'], ['dns', 'DNS doğruluğu'], ['arp', 'Aradaki adam (ARP)'], ['devices', 'Ağdaki cihazlar'], ['isol', 'Cihazlar arası yalıtım'],
  ];
  const PORT_NAMES = { 21: 'FTP', 22: 'SSH', 23: 'Telnet', 53: 'DNS', 80: 'Web (HTTP)', 139: 'Dosya paylaşımı (NetBIOS)', 443: 'Web (HTTPS)', 445: 'Dosya paylaşımı (SMB)', 1900: 'UPnP', 2323: 'Telnet', 5000: 'UPnP', 7547: 'Sağlayıcı yönetimi (TR-069)', 8080: 'Web (alternatif)', 8291: 'MikroTik Winbox', 8443: 'Web (HTTPS alternatif)', 49152: 'UPnP / WPS' };
  const SEC_PEN = { bad: 20, warn: 8 };
  const secVerdict = (score) => (score >= 85 ? { c: 'green', t: 'Ağın güvenli görünüyor' } : score >= 60 ? { c: 'orange', t: 'Ağın iyileştirilebilir' } : { c: 'red', t: 'Ağında riskler var' });
  const ouiOf = (m) => { const b = String(m || '').split(':'); if (b.length < 3) return ''; b[0] = (parseInt(b[0], 16) & 0xfc).toString(16).padStart(2, '0'); return b.slice(0, 3).join(':'); };

  function secChecks(raw, a) {
    const out = [];
    const add = (id, st, sum, detail = '', fix = [], acts = '') => out.push({ id, st, sum, detail, fix, acts, t: SEC_STEPS.find((x) => x[0] === id)[1] });
    const gw = gwOf(a);
    const modemBtn = gw ? `<button class="btn sm" data-act="open-url" data-url="http://${esc(gw)}">${I.external}<span>Modem arayüzünü aç</span></button>` : '';
    const isWifi = kindOf(a) === 'wifi';
    const W = raw.wifi || {};
    const sig = W.sig && W.sig.connected ? W.sig : null;
    const bss = W.bss || [];
    const cur = sig ? bss.find((b) => b.bssid === sig.bssid) || bss.find((b) => looseSsid(b.ssid) === looseSsid(sig.ssid)) : null;

    // 1) şifreleme
    if (!isWifi || !sig) add('enc', 'skip', 'Kablolu bağlantı: Wi-Fi şifrelemesi bu bağlantıyı etkilemez.');
    else {
      const r = cur && cur.rsn;
      const akm = r ? r.akm : [];
      const pmfTip = r && !r.mfpc ? '<p>Yönetim çerçevesi koruması (PMF / 802.11w) kapalı. Biri bağlantını uzaktan düşürebilir. Modemde bu seçenek varsa “İsteğe bağlı” ya da “Gerekli” yap.</p>' : '';
      if (isInsecure(sig.auth)) add('enc', 'bad', 'Ağ şifresiz. Aynı ağdaki biri trafiğini görebilir.', '', ['Modem arayüzünde Wi-Fi güvenliğini WPA2-AES ya da WPA3 yap ve güçlü bir şifre koy.'], modemBtn);
      else if (/wep/i.test(`${sig.auth} ${sig.cipher}`)) add('enc', 'bad', 'WEP şifreleme kullanılıyor; dakikalar içinde kırılabilir.', '', ['Modemde güvenliği WPA2-AES ya da WPA3 yap.'], modemBtn);
      else if ((r && r.pairwise.includes('TKIP') && !r.pairwise.includes('CCMP')) || (!r && cur && cur.wpa1)) add('enc', 'warn', 'Eski WPA / TKIP şifreleme kullanılıyor.', '', ['Modemde şifreleme türünü “WPA2-PSK (AES)” ya da “WPA3” yap.'], modemBtn);
      else if (akm.includes('SAE') && !akm.includes('PSK')) add('enc', 'ok', 'WPA3: en güncel ve en güçlü Wi-Fi şifrelemesi.', pmfTip);
      else if (akm.includes('SAE')) add('enc', 'ok', 'WPA2/WPA3 karma mod: yeni cihazlar WPA3 ile bağlanır.', pmfTip);
      else if (akm.some((x) => /802\.1X/.test(x))) add('enc', 'ok', 'Kurumsal (802.1X) kimlik doğrulama.', pmfTip);
      else add('enc', 'ok', `WPA2 (AES) şifreleme. Güvenli; modemin destekliyorsa WPA3 daha da iyi.`, `${pmfTip}<p>Şifrenin en az 12 karakter olduğundan, sözlükte geçen bir kelime ya da telefon numarası olmadığından emin ol.</p>`);
    }

    // 2) WPS
    if (!isWifi || !sig) add('wps', 'skip', 'Kablolu bağlantı: WPS bu bağlantıyı etkilemez.');
    else if (!cur) add('wps', 'info', 'Modemin yayın bilgisi okunamadı.');
    else if (!cur.wps) add('wps', 'ok', 'WPS kapalı. PIN ile şifre kırma saldırısına kapalı.');
    else if (cur.wps.state === 1) add('wps', 'bad', 'WPS açık ve modem “yapılandırılmamış” görünüyor.', '', ['Modem arayüzünde Wi-Fi → WPS bölümünden WPS\'i kapat.'], modemBtn);
    else if (cur.wps.locked) add('wps', 'warn', 'WPS açık; modem şu an PIN denemelerini kilitlemiş.', '<p>Kilit, birkaç hatalı denemeden sonra geçici olarak devreye girer ya da modem bunu kalıcı yapıyor olabilir. Kullanmıyorsan WPS\'i tamamen kapatmak en güvenlisi.</p>', ['Modem arayüzünde Wi-Fi → WPS bölümünden WPS\'i kapat.'], modemBtn);
    else add('wps', 'bad', 'WPS açık. 8 haneli PIN ile şifren saatler içinde bulunabilir.', '', ['Modem arayüzünde Wi-Fi → WPS bölümünden WPS\'i kapat. Kapattıktan sonra cihazları şifreyle ya da QR kodla bağlayabilirsin.'], modemBtn);

    // 3) sahte erişim noktası
    if (!isWifi || !sig) add('twin', 'skip', 'Kablolu bağlantı: Wi-Fi taklidi bu bağlantıyı etkilemez.');
    else {
      const same = bss.filter((b) => looseSsid(b.ssid) === looseSsid(sig.ssid) && b.bssid !== sig.bssid);
      const weak = same.filter((b) => !b.rsn);
      const myOui = ouiOf(sig.bssid);
      const pre = sig.bssid.slice(0, 14);
      const foreign = same.filter((b) => b.rsn && ouiOf(b.bssid) !== myOui && b.bssid.slice(0, 14) !== pre);
      const li = (l) => `<ul class="sec-ul">${l.map((b) => `<li><span class="mono">${esc(b.bssid)}</span> · ${b.rsn ? 'şifreli' : '<b class="bad-text">şifresiz</b>'} · ${b.rssi} dBm</li>`).join('')}</ul>`;
      if (weak.length) add('twin', 'bad', `Ağınla aynı adda (${esc(sig.ssid)}) şifresiz bir yayın var. Biri ağını taklit ediyor olabilir.`, li(weak), ['Bu ada sahip şifresiz ağa asla bağlanma.', 'Windows\'ta ağın “Otomatik bağlan” ayarı yalnızca kendi modemine bağlanır, ama yine de dikkatli ol.']);
      else if (foreign.length) add('twin', 'warn', 'Ağınla aynı adda, farklı üreticiye ait bir verici daha var.', `${li(foreign)}<p>Evde Wi-Fi genişletici ya da mesh cihazı kullanıyorsan bu normaldir.</p>`, ['Bu cihazı tanımıyorsan modem şifreni değiştir.']);
      else add('twin', 'ok', same.length ? `Aynı adlı ${same.length} verici daha var; hepsi senin modeminle uyumlu.` : 'Ağını taklit eden başka bir yayın görünmüyor.');
    }

    // 4) modem kapıları
    const P = raw.ports;
    if (!gw) add('ports', 'skip', 'Ağ geçidi yok.');
    else if (!P) add('ports', 'info', 'Kontrol edilemedi.');
    else {
      const o = P.open;
      const chips = `<div class="chips">${o.map((p) => `<span class="chip sm ${[23, 2323].includes(p) ? 'bad' : [21, 139, 445].includes(p) ? 'warn' : ''}"><b class="mono">${p}</b> ${PORT_NAMES[p] || ''}</span>`).join('') || '<span class="soft">Açık kapı bulunamadı.</span>'}</div>`;
      const fix = [];
      let st = 'ok';
      const issues = [];
      if (o.includes(23) || o.includes(2323)) { st = 'bad'; issues.push('Telnet açık: şifreler düz metin gider.'); fix.push('Modem arayüzünde Telnet erişimini kapat.'); }
      if (o.includes(21)) { st = st === 'bad' ? st : 'warn'; issues.push('FTP açık.'); fix.push('Modemde FTP sunucusunu kullanmıyorsan kapat.'); }
      if (o.includes(139) || o.includes(445)) { st = st === 'bad' ? st : 'warn'; issues.push('Modemin dosya paylaşımı (USB disk paylaşımı) açık.'); fix.push('Modeme USB disk takıp paylaşmıyorsan modem arayüzünde “Dosya paylaşımı / Samba” özelliğini kapat.'); }
      if (o.includes(80) && P.http && !P.http.toHttps) { st = st === 'bad' ? st : 'warn'; issues.push('Yönetim sayfası şifresiz HTTP ile açılıyor.'); fix.push(o.includes(443) ? `Modem arayüzüne http:// yerine https://${gw} adresinden gir.` : 'Modemin destekliyorsa yönetim sayfası için HTTPS\'i aç.'); }
      const notes = [];
      if (o.includes(7547)) notes.push('7547 (TR-069), internet sağlayıcının modemini uzaktan yönettiği kapıdır. Sağlayıcı modemlerinde normaldir.');
      if (o.includes(22)) notes.push('SSH açık. Kullanmıyorsan kapatılabilir.');
      add('ports', st, issues.length ? issues.map((x) => `<span>${x}</span>`).join(' ') : `${o.length} açık kapı, hepsi olağan hizmetler.`, `${chips}${notes.map((n) => `<p>${n}</p>`).join('')}<p class="soft">Bu kapılar yalnızca ev ağının içinden görünür. Modemin internete hangi kapıları açtığını UPnP satırında görebilirsin.</p>`, fix, fix.length ? modemBtn : '');
    }

    // 5) UPnP
    const U = raw.upnp;
    if (!gw) add('upnp', 'skip', 'Ağ geçidi yok.');
    else if (!U) add('upnp', 'info', 'Kontrol edilemedi.');
    else if (!U.found) add('upnp', 'ok', 'UPnP kapalı. Cihazlar modemde kendiliğinden kapı açamaz.');
    else if (!U.maps.length) add('upnp', 'info', 'UPnP açık ama şu an internete açılmış bir kapı yok.', '<p>UPnP, oyun konsolları ve görüntülü görüşme için kolaylık sağlar ama ağdaki herhangi bir cihazın (zararlı bir yazılımın da) modemde internete kapı açmasına izin verir.</p>', ['Oyun konsolu ya da sunucu kullanmıyorsan modem arayüzünden UPnP\'yi kapatabilirsin.'], modemBtn);
    else {
      const res = S.scan.res;
      const nameOf = (ip) => { const d = res && res.devices.find((x) => x.ip === ip); return d ? devInfo(d, a).t : ip === primaryIp(a) ? 'Bu bilgisayar' : ''; };
      const rows = U.maps.map((m) => `<li><b class="mono">${m.ext}/${esc(m.proto)}</b> → <span class="mono">${esc(m.client)}:${m.port}</span> ${nameOf(m.client) ? `· ${esc(nameOf(m.client))}` : ''} ${m.desc ? `<span class="soft">· ${esc(m.desc)}</span>` : ''}${m.enabled ? '' : ' <em class="badge">kapalı</em>'}</li>`).join('');
      add('upnp', 'warn', `Ağındaki cihazlar internete ${U.maps.length} kapı açmış.`, `<p>Bu kapılar internetten doğrudan bu cihazlara ulaşılmasını sağlar. Tanımadığın bir cihaz ya da açıklama varsa dikkat et.</p><ul class="sec-ul">${rows}</ul>`, ['Tanımadığın kapıyı açan cihazı bul ve gerekmiyorsa kapat.', 'Kullanmıyorsan modem arayüzünden UPnP\'yi kapat. Açılmış kapılar da silinir.'], modemBtn);
    }

    // 6) DNS
    const D = raw.dns;
    if (!D) add('dns', 'info', 'Kontrol edilemedi.');
    else {
      const bad = D.wrong.length;
      const sus = D.hosts.filter((h) => !/docker|kubernetes|wsl|^(127\.|0\.0\.0\.0|::1)/i.test(`${h.name} ${h.ip}`) && !/^(127\.|0\.0\.0\.0|::1)/.test(h.ip));
      const block = D.hosts.filter((h) => /^(127\.|0\.0\.0\.0|::1)/.test(h.ip));
      const servers = (a.dns && a.dns.length ? a.dns : D.servers).filter(Boolean);
      const kind = (ip) => (C.parseIP(ip) !== null && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip) ? 'modem' : { '1.1.1.1': 'Cloudflare', '1.0.0.1': 'Cloudflare', '8.8.8.8': 'Google', '8.8.4.4': 'Google', '9.9.9.9': 'Quad9', '149.112.112.112': 'Quad9', '94.140.14.14': 'AdGuard', '94.140.15.15': 'AdGuard', '208.67.222.222': 'OpenDNS', '208.67.220.220': 'OpenDNS' }[ip] || 'sağlayıcı / bilinmiyor');
      const det = `<p>Kullanılan DNS: ${servers.map((s) => `<span class="mono">${esc(s)}</span> <span class="soft">(${kind(s)})</span>`).join(', ') || '—'}</p>`
        + (bad ? `<ul class="sec-ul">${D.wrong.map((w) => `<li><span class="mono">${esc(w.host)}</span> → <b class="bad-text mono">${esc(w.got.join(', '))}</b> <span class="soft">(olması gereken ${esc(w.want[0])})</span></li>`).join('')}</ul>` : '')
        + (sus.length ? `<p>hosts dosyasında yönlendirme var:</p><ul class="sec-ul">${sus.slice(0, 8).map((h) => `<li><span class="mono">${esc(h.name)} → ${esc(h.ip)}</span></li>`).join('')}</ul>` : '')
        + (block.length ? `<p class="soft">hosts dosyasında ${block.length} engelleme satırı var (reklam engelleyici gibi programlar ekler).</p>` : '');
      if (bad) add('dns', 'bad', 'Bilinen adresler yanlış yanıtlanıyor. DNS ele geçirilmiş olabilir.', det, ['DNS\'i Cloudflare (1.1.1.1) ya da Google (8.8.8.8) yap.', 'Modem arayüzünde DNS ayarının değiştirilip değiştirilmediğine bak ve modem şifreni değiştir.'], `<button class="btn sm primary" data-act="fix-dns">${I.bolt}<span>DNS'i Cloudflare yap</span></button>`);
      else if (sus.length) add('dns', 'warn', `hosts dosyası ${sus.length} adresi başka yere yönlendiriyor.`, det, ['Bu satırları sen ya da bir geliştirme aracı eklemediyse C:\\Windows\\System32\\drivers\\etc\\hosts dosyasını kontrol et.']);
      else if (D.nxHijack) add('dns', 'warn', 'Var olmayan siteler bir sayfaya yönlendiriliyor (sağlayıcı reklamı ya da DNS müdahalesi).', `${det}<p>Var olmayan bir alan adı <span class="mono">${esc(D.nxHijack.join(', '))}</span> adresine çözüldü.</p>`, ['Daha temiz sonuç için DNS\'i Cloudflare (1.1.1.1) yap.'], `<button class="btn sm" data-act="fix-dns">${I.bolt}<span>DNS'i Cloudflare yap</span></button>`);
      else if (!D.answered) add('dns', 'info', 'DNS yanıt vermedi, doğruluk ölçülemedi.', det);
      else add('dns', 'ok', 'DNS yanıtları doğru; yönlendirme ya da müdahale yok.', det);
    }

    // 7) ARP
    const N = raw.arp;
    if (!gw || !N) add('arp', N ? 'skip' : 'info', N ? 'Ağ geçidi yok.' : 'Kontrol edilemedi.');
    else {
      const g = N.find((x) => x.ip === gw);
      const key = `${gw}|${a.ssid || a.name}`;
      const known = (S.secMem.gwMacs || {})[key];
      if (!g) add('arp', 'info', 'Modemin donanım adresi henüz öğrenilmedi.');
      else {
        const clones = N.filter((x) => x.mac === g.mac && x.ip !== gw && !/^(224|239|255)\./.test(x.ip));
        if (clones.length) add('arp', 'bad', `Başka bir adres (${clones.map((c) => c.ip).join(', ')}) modemle aynı donanım adresini kullanıyor. Biri trafiğini araya girerek dinliyor olabilir.`, `<p>Modem: <span class="mono">${esc(gw)} · ${esc(g.mac)}</span></p>`, ['Önemli işlemleri (banka, şifre) bu ağda yapma.', 'Ağdaki Cihazlar sayfasından bu adresin hangi cihaz olduğunu bul.'], `<button class="btn sm" data-act="nav" data-view="devices">${I.devices}<span>Cihazları gör</span></button>`);
        else if (known && known !== g.mac) add('arp', 'warn', 'Modemin donanım adresi son kontrolden beri değişmiş.', `<p>Önce <span class="mono">${esc(known)}</span>, şimdi <span class="mono">${esc(g.mac)}</span>.</p><p>Modemi değiştirdiysen normaldir.</p>`, ['Modemi değiştirmediysen bu ağda önemli işlem yapmadan önce tekrar kontrol et.']);
        else add('arp', 'ok', 'Modemin kimliği tutarlı; araya giren bir cihaz görünmüyor.', `<p>Modem: <span class="mono">${esc(gw)} · ${esc(g.mac)}</span></p>`);
        S.secMem.gwMacs = { ...(S.secMem.gwMacs || {}), [key]: g.mac };
      }
    }

    // 8) cihazlar ve 9) yalıtım
    const res = raw.scan;
    if (!res) { add('devices', 'info', 'Ağ taranamadı.'); add('isol', 'info', 'Ağ taranamadı.'); }
    else {
      const own = new Set(a.ips.map((x) => x.ip));
      const others = res.devices.filter((d) => !own.has(d.ip) && d.ip !== gw);
      const fresh = others.filter((d) => isNewDev(res, d));
      const unnamed = others.filter((d) => !devNames()[d.mac] && !d.name);
      const det = `<p>${others.length} cihaz · ${unnamed.length} tanesinin adı yok${fresh.length ? ` · <b>${fresh.length} yeni</b>` : ''}</p>${fresh.length ? `<ul class="sec-ul">${fresh.map((d) => `<li>${esc(devInfo(d, a).t)} · <span class="mono">${esc(d.ip)}</span></li>`).join('')}</ul>` : ''}`;
      const act = `<button class="btn sm" data-act="nav" data-view="devices">${I.devices}<span>Cihazları gör</span></button>`;
      if (fresh.length) add('devices', 'warn', `Son 24 saatte ağına ${fresh.length} yeni cihaz katıldı.`, det, ['Tanıyorsan Ağdaki Cihazlar sayfasında ona ad ver.', 'Tanımıyorsan Wi-Fi şifreni değiştir; değişince tüm cihazlar yeniden şifre ister.'], act);
      else if (unnamed.length > 3) add('devices', 'info', `${others.length} cihaz var; ${unnamed.length} tanesinin adı yok.`, det, ['Cihazlara ad verirsen yabancı bir cihaz katıldığında hemen fark edersin.'], act);
      else add('devices', 'ok', `${others.length} cihaz, yeni katılan yok.`, det, [], act);
      const cat = (S.sec.cats || []).find((c) => c.ifIndex === a.ifIndex);
      const trusted = cat && ((S.settings.trustedNets || []).includes(cat.name) || cat.category === 'Private');
      if (!others.length) add('isol', 'ok', 'Bu ağdaki diğer cihazlara erişilemiyor; cihazlar birbirinden yalıtılmış.');
      else if (trusted) add('isol', 'ok', `${others.length} cihaz birbirini görebiliyor. Ev ve ofis ağı için normal.`);
      else add('isol', 'warn', `Bu ağdaki ${others.length} cihaz bilgisayarına ulaşabilir.`, '<p>Kafe, otel gibi ortak ağlarda cihazların birbirinden yalıtılmış olması beklenir.</p>', ['Aşağıdaki “Paylaşım ve görünürlük” bölümünden bu ağı Ortak ağ bırak; bilgisayarın ağda gizlenir.']);
    }
    return out;
  }

  async function runSecurity() {
    if (S.secRun && S.secRun.busy) return;
    const a = internetAdapter();
    if (!a) { toast('İnternete bağlı bir ağ yok', 'err'); return; }
    S.secRun = { busy: true, done: {}, cur: '' };
    if (S.view === 'security') renderView();
    const step = (k, v) => { S.secRun.done[k] = v; if (S.view === 'security') paint('#sec-steps', secStepsHtml(), true); };
    const gw = gwOf(a);
    const raw = {};
    const isWifi = kindOf(a) === 'wifi';
    const wifiP = isWifi ? api.secWifi().then((r) => { raw.wifi = r.ok ? r.data : null; ['enc', 'wps', 'twin'].forEach((k) => step(k, 1)); }) : Promise.resolve(['enc', 'wps', 'twin'].forEach((k) => step(k, 1)));
    const portP = gw ? api.secPorts(gw).then((r) => { raw.ports = r.ok ? r.data : null; step('ports', 1); }) : Promise.resolve(step('ports', 1));
    const dnsP = api.secDns().then((r) => { raw.dns = r.ok ? r.data : null; step('dns', 1); });
    const arpP = api.secArp(a.ifIndex).then((r) => { raw.arp = r.ok ? r.data : null; step('arp', 1); });
    const catP = api.netCategory().then((r) => { if (r.ok) S.sec.cats = r.data; });
    // Cihaz taraması: yakın zamanda yapılmadıysa
    const scanP = (async () => {
      const fresh = S.scan.res && S.scan.res.ifIndex === a.ifIndex && Date.now() - S.scan.res.time < 10 * 60e3;
      if (!fresh && !S.scan.busy) {
        const range = scanRange(a);
        if (range) {
          S.scan.busy = true;
          const r = await api.scan({ ...range, ifIndex: a.ifIndex });
          S.scan.busy = false;
          if (r.ok) { const res = { devices: r.data.devices || [], range, ifIndex: a.ifIndex, time: Date.now() }; recordScan(res, a, { silent: true }); S.scan.res = res; }
        }
      }
      raw.scan = S.scan.res && S.scan.res.ifIndex === a.ifIndex ? S.scan.res : null;
      step('devices', 1); step('isol', 1);
    })();
    // UPnP sonuçları cihaz adlarıyla eşleşsin diye taramadan sonra
    const upnpP = scanP.then(() => (gw ? api.secUpnp({ gw, ip: primaryIp(a) }) : null)).then((r) => { raw.upnp = r && r.ok ? r.data : null; step('upnp', 1); });
    await Promise.all([wifiP, portP, dnsP, arpP, catP, scanP, upnpP]);
    const checks = secChecks(raw, a);
    const score = Math.max(0, 100 - checks.reduce((s, c) => s + (SEC_PEN[c.st] || 0), 0));
    const w = raw.wifi && raw.wifi.bss && raw.wifi.sig && raw.wifi.bss.find((b) => b.bssid === raw.wifi.sig.bssid);
    const model = (w && w.wps && [w.wps.maker, w.wps.model].filter(Boolean).join(' ')) || (raw.upnp && [raw.upnp.maker, raw.upnp.model].filter(Boolean).join(' ')) || '';
    S.secRep = { time: Date.now(), score, checks, net: a.ssid || a.name, gw, model, adapter: a.name };
    S.secMem.last = { time: S.secRep.time, score, net: S.secRep.net };
    api.storeSet('secReport', S.secMem);
    S.secRun = null;
    const nb = checks.filter((c) => c.st === 'bad').length, nw = checks.filter((c) => c.st === 'warn').length;
    logEvent('security', `Güvenlik kontrolü: ${score}/100`, `${S.secRep.net} · ${nb ? `${nb} sorun` : 'sorun yok'}${nw ? ` · ${nw} öneri` : ''}`);
    if (S.view === 'security') renderView();
  }

  function secStepsHtml() {
    const R0 = S.secRun;
    return `<div class="steps">${SEC_STEPS.map(([k, t]) => `<div class="step ${R0.done[k] ? 'ok' : 'run'}"><span class="st-ico">${R0.done[k] ? I.check : '<span class="spinner"></span>'}</span><span>${t}</span><small></small></div>`).join('')}</div>`;
  }

  const SEC_ST = { bad: { c: 'red', t: 'Risk', i: 'alert' }, warn: { c: 'orange', t: 'Öneri', i: 'info' }, info: { c: 'blue', t: 'Bilgi', i: 'info' }, ok: { c: 'green', t: 'İyi', i: 'check' }, skip: { c: 'gray', t: '—', i: 'minus' } };
  function secRowHtml(c) {
    const st = SEC_ST[c.st];
    const open = S.secOpen[c.id];
    const more = c.detail || c.fix.length || c.acts;
    return `<div class="sec-check ${open ? 'open' : ''} st-${c.st}">
      <button class="sc-main" ${more ? `data-act="sec-toggle" data-id="${c.id}" aria-expanded="${!!open}"` : 'tabindex="-1"'}>
        <span class="sc-ico c-${st.c}">${I[st.i]}</span>
        <span class="sc-text"><b>${c.t}</b><small>${c.sum}</small></span>
        <span class="sc-pill c-${st.c}">${st.t}</span>
        ${more ? `<span class="app-chev">${I.chevronDown}</span>` : '<span class="app-chev"></span>'}
      </button>
      ${open ? `<div class="sc-more">${c.detail || ''}${c.fix.length ? `<div class="sc-fix"><b>Ne yapmalısın?</b><ol>${c.fix.map((f) => `<li>${f}</li>`).join('')}</ol></div>` : ''}${c.acts ? `<div class="sc-acts">${c.acts}</div>` : ''}</div>` : ''}
    </div>`;
  }

  const SEC_ORDER = { bad: 0, warn: 1, info: 2, ok: 3, skip: 4 };
  const secListHtml = () => [...S.secRep.checks].sort((x, y) => SEC_ORDER[x.st] - SEC_ORDER[y.st]).map(secRowHtml).join('');
  function viewSecurity() {
    const rep = S.secRep;
    const run = S.secRun;
    const head = `<div class="page-head"><div><h1>Güvenlik</h1><p>Bağlı olduğun ağ ve modem ne kadar güvenli? Sorunları bul, nasıl düzelteceğini gör.</p></div>
      <div class="page-actions">${rep && !run ? `<button class="btn primary" data-act="sec-run">${I.refresh}<span>Yeniden kontrol et</span></button>` : ''}</div></div>`;
    let top;
    if (run) {
      top = `<div class="card sec-hero busy"><div class="sec-ring spin"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" class="tr"/><circle cx="60" cy="60" r="52" class="fg" style="stroke-dasharray:80 400"/></svg><span>${I.shield}</span></div>
        <div class="sec-hero-t"><b>Ağın kontrol ediliyor…</b><p>Yaklaşık 15 saniye sürer. Hiçbir ayar değiştirilmez.</p><div id="sec-steps">${secStepsHtml()}</div></div></div>`;
    } else if (!rep) {
      top = `<div class="card sec-hero intro"><div class="sec-shield">${I.shield}</div>
        <div class="sec-hero-t"><b>Ağ güvenlik kontrolü</b><p>Wi-Fi şifrelemesi, WPS, modemin açık kapıları, UPnP, DNS doğruluğu, aradaki adam saldırısı, ağını taklit eden yayınlar ve ağdaki cihazlar tek seferde kontrol edilir.</p>
        <p class="soft small">Kontrol yalnızca ağını okur: modemine giriş yapmaz, ayar değiştirmez, dışarıya veri göndermez.</p>
        <button class="btn primary" data-act="sec-run">${I.shield}<span>Kontrolü başlat</span></button>${S.secMem.last ? `<p class="soft small">Son kontrol: ${esc(S.secMem.last.net)} · ${S.secMem.last.score}/100 · ${relTime(S.secMem.last.time)}</p>` : ''}</div></div>`;
    } else {
      const v = secVerdict(rep.score);
      const nb = rep.checks.filter((c) => c.st === 'bad').length, nw = rep.checks.filter((c) => c.st === 'warn').length;
      const len = 2 * Math.PI * 52;
      top = `<div class="card sec-hero c-${v.c}"><div class="sec-ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" class="tr"/><circle cx="60" cy="60" r="52" class="fg" style="stroke-dasharray:${(rep.score / 100) * len} ${len}"/></svg><span><b>${R('sec-score', rep.score)}</b><small>/100</small></span></div>
        <div class="sec-hero-t"><b>${v.t}</b><p>${nb ? `${nb} risk` : 'Risk yok'}${nw ? ` · ${nw} öneri` : ''} · ${esc(rep.net)}${rep.model ? ` · ${esc(rep.model)}` : ''}</p><p class="soft small">${relTime(rep.time)} kontrol edildi</p></div></div>`;
    }
    const list = rep && !run ? `<section class="group"><div class="group-head"><h3>Sonuçlar</h3><span class="sub">Ayrıntı ve çözüm için bir satıra tıkla</span></div>
      <div class="card list" id="sec-list">${secListHtml()}</div></section>` : '';
    const share = secCardHtml();
    return `${head}${top}<div class="cols ${list ? '' : 'eq'}">${list ? `<div class="col">${list}</div>` : ''}<div class="${list ? 'col' : 'contents'}">
      <div id="sec-card">${share}</div>
      <section class="group"><div class="group-head"><h3>Koruma</h3><span class="sub">Vela arka planda bunları senin için yapar</span></div>
        <div class="card list">
          ${toggleRow('insecureAlert', 'Güvensiz ağ uyarısı', 'Şifresiz ya da eski WEP şifreli bir Wi-Fi ağına bağlanınca uyarır')}
          ${toggleRow('autoShare', 'Tanımadığım ağlarda paylaşımı kapat', 'Güvendiğin ağlar (ev, ofis) Özel kalır; kafe, otel gibi diğer ağlar kendiliğinden Ortak ağ yapılır ve bilgisayarın ağda görünmez')}
          ${toggleRow('newDevAlert', 'Ağa yeni cihaz katılınca bildir', 'Ağ 10 dakikada bir sessizce taranır. Tanımadığın bir cihaz bağlanırsa haber verilir.')}
          ${toggleRow('openWifiGuard', 'Şifresiz ağlarda bilgisayarımı gizle', 'Şifresiz ya da WEP\'li bir Wi-Fi\'ye bağlanınca dosya paylaşımı kendiliğinden kapanır ve bilgisayarın ağda görünmez olur')}
          ${toggleRow('gwWatch', 'Modem taklidini izle', 'Modemin donanım kimliği 2 dakikada bir kontrol edilir. Değişirse ya da başka bir cihaz modemi taklit ederse uyarır.')}
        </div></section></div></div>
      <div id="conn-sec-wrap">${connSecHtml()}</div>`;
  }

  Object.assign(newActions3, {
    'sec-run': () => runSecurity(),
    'sec-toggle': (el) => { const k = el.dataset.id; S.secOpen[k] = !S.secOpen[k]; paint('#sec-list', secListHtml(), true); },
  });

  // ============================================================ 1.6) bildirim merkezi
  const INBOX_KIND = {
    outage: ['alert', 'red', 'Kesinti'], back: ['check', 'green', 'Kesinti'], device: ['devices', 'indigo', 'Cihaz'], security: ['shield', 'orange', 'Güvenlik'],
    wifi: ['wifi', 'teal', 'Wi-Fi'], weekly: ['calendar', 'purple', 'Özet'], auto: ['bolt', 'blue', 'Otomasyon'], task: ['calendar', 'orange', 'Görev'], info: ['bell', 'gray', 'Bilgi'],
  };
  const INBOX_FILTERS = [['all', 'Tümü'], ['security', 'Güvenlik'], ['outage', 'Kesintiler'], ['device', 'Cihazlar'], ['weekly', 'Özetler']];
  const inboxGroup = (k) => (k === 'back' ? 'outage' : k === 'wifi' ? 'security' : k);
  const saveInbox = () => { clearTimeout(S.inboxT); S.inboxT = setTimeout(() => api.storeSet('inbox', S.inbox), 400); };
  function inboxAdd(title, body, o = {}) {
    S.inbox.unshift({ id: uid(), time: Date.now(), title, body: body || '', kind: o.kind || 'info', view: o.view || '', act: o.act || null, read: false });
    S.inbox = S.inbox.slice(0, 200);
    saveInbox();
    updBell();
    if (sheetOpen() && $('#inbox-list')) paint('#inbox-list', inboxListHtml(), true);
  }
  const inboxUnread = () => S.inbox.filter((x) => !x.read).length;
  function updBell() {
    const b = $('#bell-n');
    if (!b) return;
    const n = inboxUnread();
    b.textContent = n > 99 ? '99+' : String(n);
    b.hidden = !n;
    const btn = b.closest('button');
    if (btn) btn.setAttribute('aria-label', n ? `Bildirimler, ${n} okunmamış` : 'Bildirimler');
  }
  const bellHtml = () => `<button class="sb-bell no-drag" data-act="inbox" title="Bildirimler" aria-label="Bildirimler">${I.bell}<i id="bell-n" ${inboxUnread() ? '' : 'hidden'}>${inboxUnread()}</i></button>`;
  function inboxListHtml() {
    const f = S.inboxF || 'all';
    const list = S.inbox.filter((x) => f === 'all' || inboxGroup(x.kind) === f);
    if (!S.inbox.length) return `<div class="inbox-empty">${I.bell}<b>Bildirim yok</b><small>Kesintiler, güvenlik uyarıları, yeni cihazlar ve haftalık özetler burada toplanır.</small></div>`;
    if (!list.length) return '<p class="empty-mini">Bu türde bildirim yok.</p>';
    const groups = {};
    for (const x of list) {
      const d = new Date(x.time);
      const day = d.toDateString() === new Date().toDateString() ? 'Bugün' : d.toLocaleDateString(LOC(), { weekday: 'long', day: 'numeric', month: 'long' });
      (groups[day] = groups[day] || []).push(x);
    }
    const fresh = S.inboxFresh || new Set();
    return Object.entries(groups).map(([day, xs]) => `<div class="inbox-day">${esc(day)}</div>${xs.map((x) => {
      const [ico, c] = INBOX_KIND[x.kind] || INBOX_KIND.info;
      return `<div class="inbox-row ${fresh.has(x.id) ? 'unread' : ''}">
        <button class="ib-main" ${x.view ? `data-act="inbox-go" data-id="${x.id}"` : 'tabindex="-1"'}>
          <span class="tl-dot ${c}">${I[ico]}</span>
          <span class="ib-text"><b>${esc(x.title)}</b>${x.body ? `<small>${esc(x.body)}</small>` : ''}</span>
          <span class="ib-time mono">${timeOf(x.time)}</span></button>
        ${x.act && !x.act.done ? `<button class="btn sm" data-act="inbox-act" data-id="${x.id}">${esc(x.act.label)}</button>` : ''}
        <button class="icon-btn subtle" data-act="inbox-del" data-id="${x.id}" title="Kaldır" aria-label="Kaldır">${I.x}</button></div>`;
    }).join('')}`).join('');
  }
  function inboxSheet(keep) {
    if (!keep) {
      S.inboxFresh = new Set(S.inbox.filter((x) => !x.read).map((x) => x.id));
      S.inbox.forEach((x) => { x.read = true; });
      saveInbox();
      updBell();
    }
    const f = S.inboxF || 'all';
    const chips = INBOX_FILTERS.map(([k, l]) => {
      const n = k === 'all' ? S.inbox.length : S.inbox.filter((x) => inboxGroup(x.kind) === k).length;
      return n || k === 'all' ? `<button class="chip ${f === k ? 'on' : ''}" data-act="inbox-filter" data-f="${k}">${l}<em>${n}</em></button>` : '';
    }).join('');
    sheet(`<div class="sheet-head"><h2>Bildirimler</h2><p>Vela'nın sana gönderdiği tüm uyarılar. Windows bildirimleri kapalı olsa da burada birikir.</p></div>
      <div class="sheet-body inbox-body"><div class="chips">${chips}</div><div class="inbox-list" id="inbox-list">${inboxListHtml()}</div></div>
      <div class="sheet-foot">${S.inbox.length ? `<button class="btn ghost" data-act="inbox-clear">${I.trash}<span>Tümünü temizle</span></button><span class="grow"></span>` : ''}<button class="btn primary" data-act="sheet-close" data-primary>Kapat</button></div>`, { cls: 'inbox-sheet', keepScroll: keep });
  }
  async function inboxRunAct(x) {
    const a = x.act;
    if (!a) return;
    if (a.id === 'gw-accept') {
      const W = (S.secMem.gwWatch || {})[a.key];
      if (W) { W.ok = [...new Set([...(W.ok || []), a.mac])]; W.mac = a.mac; delete W.pending; api.storeSet('secReport', S.secMem); }
      logEvent('security', 'Yeni modem onaylandı', `${a.key.split('|')[1]} · ${a.mac}`);
      toast('Tamam, bu modem artık tanıdık sayılacak', 'ok');
    }
    a.done = true;
    saveInbox();
    paint('#inbox-list', inboxListHtml(), true);
  }

  // ============================================================ 1.6) sesli uyarı
  let actx = null;
  function chime(kind, force) {
    if (!force && !S.settings.sound) return;
    try {
      actx = actx || new AudioContext();
      if (actx.state === 'suspended') actx.resume();
      // Kesinti: inen iki nota · geri geldi: çıkan iki nota
      const notes = kind === 'down' ? [659.25, 440] : [523.25, 783.99];
      const t0 = actx.currentTime + 0.03;
      notes.forEach((f, i) => {
        const o = actx.createOscillator();
        const g = actx.createGain();
        o.type = 'sine';
        o.frequency.value = f;
        const t = t0 + i * 0.17;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
        o.connect(g).connect(actx.destination);
        o.start(t);
        o.stop(t + 0.45);
      });
    } catch (_) { /* ses aygıtı yok */ }
  }

  // ============================================================ 1.6) kompakt mod
  const applyCompact = () => document.documentElement.classList.toggle('compact', !!S.settings.compact);

  // ============================================================ 1.6) açık Wi-Fi koruması
  function insecureNow() {
    const sig = S.wsig.cur;
    return sig && sig.connected && (isInsecure(sig.auth) || /wep/i.test(sig.cipher)) ? sig : null;
  }
  function openWifiBanner() {
    const sig = insecureNow();
    if (!sig) return '';
    const cat = (S.sec.cats || []).find((c) => /wi-?fi|wlan|kablosuz/i.test(c.alias));
    const hidden = cat && cat.category !== 'Private';
    const wep = /wep/i.test(`${sig.auth} ${sig.cipher}`);
    return `<div class="banner bad open-wifi">${I.alert}<span><b>“${esc(sig.ssid)}” ${wep ? 'kırılabilir WEP şifrelemesi kullanıyor' : 'şifresiz bir ağ'}.</b> ${hidden ? 'Bilgisayarın bu ağda gizlendi, dosya paylaşımı kapalı.' : 'Bilgisayarın bu ağdaki diğer cihazlara görünüyor.'} Banka ve şifre gibi önemli işlemleri yapmadan önce VPN kullan.</span>
      ${!hidden && cat ? `<button class="btn sm" data-act="open-wifi-hide" data-if="${cat.ifIndex}" data-name="${esc(cat.name)}">${I.shield}<span>Bilgisayarımı gizle</span></button>` : ''}</div>`;
  }
  async function openWifiGuard(sig) {
    if (!sig || S.settings.openWifiGuard === false || !S.isAdmin || !S.sec.cats) return;
    for (const c of S.sec.cats) {
      if (!/wi-?fi|wlan|kablosuz/i.test(c.alias) || c.category !== 'Private') continue;
      if (await setCategory(c.ifIndex, 'Public', c.name)) {
        notify('Şifresiz ağda paylaşım kapatıldı', `“${sig.ssid}” şifresiz olduğu için bilgisayarın bu ağda gizlendi.`, { kind: 'security', view: 'security' });
      }
    }
  }

  // ============================================================ 1.6) sahte modem uyarısı
  async function gwWatch() {
    if (S.settings.gwWatch === false) return;
    const a = internetAdapter();
    const gw = gwOf(a);
    if (!a || !gw) return;
    const r = await api.secArp(a.ifIndex);
    if (!r.ok) return;
    const g = r.data.find((x) => x.ip === gw);
    if (!g) return;
    const net = a.ssid || a.name;
    const key = `${gw}|${net}`;
    const W = S.secMem.gwWatch || (S.secMem.gwWatch = {});
    const clones = r.data.filter((x) => x.mac === g.mac && x.ip !== gw && !/^(224|239|255)\./.test(x.ip));
    if (clones.length) {
      if (S.gwClone !== key) {
        S.gwClone = key;
        notify('Ağında şüpheli bir cihaz var', `${clones[0].ip} adresi modeminle aynı donanım adresini kullanıyor. Biri trafiğini araya girerek dinliyor olabilir.`, { kind: 'security', view: 'security' });
        logEvent('security', 'Aradaki adam şüphesi', `${net}: ${clones.map((c) => c.ip).join(', ')} modemin adresini taklit ediyor`);
      }
    } else if (S.gwClone === key) S.gwClone = '';
    const rec = W[key];
    if (!rec) { W[key] = { mac: g.mac, ok: [g.mac], t: Date.now() }; api.storeSet('secReport', S.secMem); return; }
    rec.ok = rec.ok || [rec.mac];
    if (rec.ok.includes(g.mac)) { rec.mac = g.mac; rec.t = Date.now(); if (rec.pending) { delete rec.pending; api.storeSet('secReport', S.secMem); } return; }
    if (rec.pending === g.mac) return;
    rec.pending = g.mac;
    api.storeSet('secReport', S.secMem);
    notify('Modemin kimliği değişti', `“${net}” ağında modem (${gw}) artık başka bir cihaz gibi görünüyor. Modemi değiştirmediysen ağında modem taklidi yapan bir cihaz olabilir.`,
      { kind: 'security', view: 'security', act: { label: 'Bu benim modemim', id: 'gw-accept', key, mac: g.mac } });
    logEvent('security', 'Modemin kimliği değişti', `${net}: ${rec.mac} → ${g.mac}`);
  }

  // ============================================================ 1.6) bağlantı izleyici (ülkelere göre)
  const ccName = (cc) => { try { return new Intl.DisplayNames([LOC()], { type: 'region' }).of(cc); } catch (_) { return cc; } };
  const isSysPath = (p) => /^[a-z]:\\windows\\/i.test(p || '');
  function connTrack() {
    const list = S.apps.list;
    if (!list) return;
    const C0 = S.connSeen || (S.connSeen = { base: 0, pairs: {} });
    const first = !C0.base;
    const now = Date.now();
    let changed = false;
    for (const a of list) {
      const nm = appName(a);
      for (const c of a.conns) {
        if (!c.cc) continue;
        const k = `${nm}|${c.cc}`;
        if (!C0.pairs[k]) { C0.pairs[k] = first ? 0 : now; changed = true; }
      }
    }
    if (first) { C0.base = now; changed = true; }
    const keys = Object.keys(C0.pairs);
    if (keys.length > 3000) keys.slice(0, keys.length - 3000).forEach((k) => delete C0.pairs[k]);
    if (changed) api.storeSet('connSeen', C0);
  }
  const pairNew = (nm, cc) => { const t = S.connSeen && S.connSeen.pairs[`${nm}|${cc}`]; return !!(t && Date.now() - t < 24 * 3600e3); };
  function connGroups() {
    const by = {};
    for (const a of S.apps.list || []) {
      const nm = appName(a);
      for (const c of a.conns) {
        const cc = c.cc || '';
        const g = by[cc] || (by[cc] = { cc, n: 0, apps: {} });
        g.n++;
        const ap = g.apps[nm] || (g.apps[nm] = { a, nm, n: 0, orgs: new Set(), ports: new Set(), isNew: cc && pairNew(nm, cc) });
        ap.n++;
        const o = orgOf(c);
        if (o) ap.orgs.add(o);
        ap.ports.add(c.port);
      }
    }
    return Object.values(by).sort((x, y) => (!x.cc) - (!y.cc) || y.n - x.n);
  }
  const unsignedApp = (a) => a.pid !== 4 && !/^system$/i.test(a.name) && !a.company && !isSysPath(a.path);
  function connHtml() {
    const A = S.apps;
    if (A.err) return `<p class="empty-mini">Bağlantılar okunamadı: ${esc(A.err)}</p>`;
    if (!A.list) return '<div class="empty-mini"><span class="spinner"></span></div>';
    const gs = connGroups();
    if (!gs.length) return '<p class="empty-mini">Şu an açık bir internet bağlantısı yok.</p>';
    const total = gs.reduce((s, g) => s + g.n, 0);
    const sel = gs.find((g) => g.cc === S.connCc) || gs[0];
    const fresh = gs.flatMap((g) => Object.values(g.apps).filter((x) => x.isNew).map((x) => ({ ...x, cc: g.cc })));
    const odd = [];
    const seenOdd = new Set();
    for (const g of gs) for (const x of Object.values(g.apps)) if (unsignedApp(x.a) && !seenOdd.has(x.nm)) { seenOdd.add(x.nm); odd.push(x); }
    const countries = gs.filter((g) => g.cc).length;
    const flags = [];
    if (fresh.length) flags.push(`<div class="cm-flag warn">${I.sparkle}<span><b>Yeni:</b> ${fresh.slice(0, 4).map((x) => `${esc(x.nm)} → ${esc(ccName(x.cc))}`).join(', ')}${fresh.length > 4 ? '…' : ''}</span></div>`);
    if (odd.length) flags.push(`<div class="cm-flag">${I.info}<span><b>Yayıncısı belirsiz:</b> ${odd.slice(0, 4).map((x) => esc(x.nm)).join(', ')}. Tanımıyorsan ne olduğunu araştır.</span></div>`);
    if (!flags.length) flags.push(`<div class="cm-flag ok">${I.check}<span>Beklenmedik bir bağlantı görünmüyor.</span></div>`);
    return `<div class="cm-sum"><span><b>${countries}</b> ülke</span><span><b>${total}</b> bağlantı</span><span><b>${(A.list || []).length}</b> uygulama</span><span class="soft small">${relTime(A.t)}</span></div>
      ${flags.join('')}
      <div class="cm-grid">
        <div class="cm-cc" role="listbox" aria-label="Ülkeler">${gs.map((g) => `<button class="cm-c ${g === sel ? 'on' : ''}" data-act="conn-cc" data-cc="${esc(g.cc)}" role="option" aria-selected="${g === sel}">
          <span class="cc-badge ${g.cc ? '' : 'none'}">${esc(g.cc || '?')}</span><span class="cm-cn">${esc(g.cc ? ccName(g.cc) : 'Bilinmiyor')}</span>
          <span class="cm-bar"><i style="width:${Math.max(4, Math.round((g.n / gs[0].n) * 100))}%"></i></span><span class="mono soft">${g.n}</span>
          ${Object.values(g.apps).some((x) => x.isNew) ? '<i class="cm-dot" title="Yeni"></i>' : ''}</button>`).join('')}</div>
        <div class="cm-apps">${Object.values(sel.apps).sort((x, y) => y.n - x.n).map((x) => `<div class="cm-app">
          ${x.a.icon ? `<img src="${x.a.icon}" alt="" class="app-ico">` : `<span class="app-ico ph">${I.apps}</span>`}
          <span class="cm-at"><b>${esc(x.nm)}${x.isNew ? ' <em class="badge warn">Yeni</em>' : ''}${unsignedApp(x.a) ? ' <em class="badge">Yayıncı yok</em>' : ''}</b>
          <small>${[...x.orgs].slice(0, 4).map(esc).join(', ') || 'Sunucu adı yok'} · port ${[...x.ports].slice(0, 4).join(', ')}</small></span>
          <span class="mono soft">${x.n}</span></div>`).join('')}</div>
      </div>`;
  }
  function connSecHtml() {
    return `<section class="group conn-sec"><div class="group-head"><h3>Bilgisayarın kimlerle konuşuyor?</h3><span class="sub">Açık internet bağlantıları, ülkelere göre</span><span class="grow"></span>
      <button class="btn sm ghost" data-act="conn-reload" ${S.apps.busy ? 'disabled' : ''}>${S.apps.busy ? '<span class="spinner"></span>' : I.refresh}<span class="lbl">Yenile</span></button></div>
      <div class="card pad" id="conn-card">${connHtml()}</div>
      <p class="note">${I.info} Ülke bilgisi bilgisayarındaki çevrimdışı bir veri tabanından bulunur, hiçbir adres dışarıya sorulmaz. Ülke, adresin kayıtlı olduğu yerdir; büyük şirketlerin sunucuları başka ülkede görünebilir. Veri: NRO, CC BY 4.0.</p></section>`;
  }

  // ============================================================ 1.6) kayıtlı Wi-Fi temizliği
  const WC_DAYS = 90;
  async function wifiCleanSheet() {
    if (!S.wifi.list) { await loadWifi(); }
    S.wclean = { busy: true, items: [], sel: {} };
    renderWclean();
    const r = await api.wifiLast();
    const d = r.ok ? r.data : { reg: [], events: [], logFrom: 0 };
    const now = Date.now();
    const strip = (s) => String(s || '').replace(/\s+\d+$/, '');
    const items = (S.wifi.list || []).map((n) => {
      const ts = [
        ...d.reg.filter((x) => [n.name, n.ssid].includes(x.name) || [n.name, n.ssid].includes(strip(x.name)) || [n.name, n.ssid].includes(x.desc)).map((x) => x.last),
        ...d.events.filter((x) => x.name === n.name || x.name === n.ssid).map((x) => x.last),
      ].filter((t) => t > 0);
      const last = ts.length ? Math.max(...ts) : 0;
      const on = S.ssid && looseSsid(n.ssid) === looseSsid(S.ssid);
      const open = String(n.auth).toLowerCase() === 'open';
      const age = last ? (now - last) / 864e5 : null;
      // Kayıt yoksa: günlüğün kapsadığı süre boyunca hiç bağlanılmamış demektir
      const unseen = !last && d.logFrom ? (now - d.logFrom) / 864e5 : null;
      const why = on ? '' : open ? 'Şifresiz ağ: telefonun ve bilgisayarın aynı adlı sahte bir ağa kendiliğinden bağlanabilir' : age !== null && age >= WC_DAYS ? `${Math.floor(age / 30)} aydır kullanılmadı` : unseen !== null && unseen >= 60 ? `En az ${Math.floor(unseen)} gündür kullanılmadı` : '';
      return { n, last, on, open, why, auto: S.profiles.some((p) => p.autoSsid && looseSsid(p.autoSsid) === looseSsid(n.ssid)) };
    }).sort((x, y) => (!!y.why - !!x.why) || (x.last || 0) - (y.last || 0));
    const sel = {};
    items.forEach((x) => { if (x.why && !x.auto) sel[x.n.name] = true; });
    S.wclean = { busy: false, items, sel, logFrom: d.logFrom, regOk: d.reg.length > 0 };
    renderWclean();
  }
  function renderWclean() {
    const W = S.wclean;
    if (!W) return;
    const n = Object.values(W.sel).filter(Boolean).length;
    const body = W.busy ? '<div class="empty-mini"><span class="spinner"></span><span>Bağlantı geçmişi okunuyor…</span></div>'
      : !W.items.length ? '<p class="empty-mini">Kayıtlı Wi-Fi ağı yok.</p>'
      : `<div class="card list wc-list">${W.items.map((x) => `<label class="wc-row ${x.on ? 'dim' : ''}">
          <input type="checkbox" data-act="wclean-pick" data-name="${esc(x.n.name)}" ${W.sel[x.n.name] ? 'checked' : ''} ${x.on ? 'disabled' : ''}>
          <span class="w-ico ${x.open ? 'bad' : ''}">${I.wifi}</span>
          <span class="wc-t"><b>${esc(x.n.name)}${x.on ? ' <em class="badge o-dhcp">Bağlı</em>' : ''}${x.auto ? ' <em class="badge">Otomatik profil</em>' : ''}</b>
            <small>${x.last ? `Son bağlantı: ${relTime(x.last)}` : W.logFrom ? `${new Date(W.logFrom).toLocaleDateString(LOC(), { day: 'numeric', month: 'long' })} tarihinden beri bağlanılmadı` : 'Son bağlantı bilinmiyor'}${x.why ? ` · <span class="${x.open ? 'bad-text' : 'warn-text'}">${esc(x.why)}</span>` : ''}</small></span></label>`).join('')}</div>`;
    sheet(`<div class="sheet-head"><h2>Kayıtlı ağları temizle</h2><p>Uzun süredir kullanmadığın ve şifresiz kayıtlı ağlar seçildi. Kayıtlı bir ağın adını taklit eden sahte bir yayın, cihazını kendiliğinden ona bağlayabilir.</p></div>
      <div class="sheet-body">${body}</div>
      <div class="sheet-foot"><button class="btn" data-act="sheet-close">Vazgeç</button><button class="btn danger" data-act="wclean-go" ${n && !W.busy ? '' : 'disabled'} data-primary>${I.trash}<span>${n ? `${n} ağı sil` : 'Ağ seç'}</span></button></div>`, { cls: 'wide-sheet', keepScroll: true });
  }
  async function wifiCleanGo() {
    const W = S.wclean;
    const names = Object.keys(W.sel).filter((k) => W.sel[k]);
    if (!names.length) return;
    if (!S.isAdmin) { adminSheet(); return; }
    W.busy = true;
    renderWclean();
    let ok = 0;
    const fails = [];
    for (const nm of names) { const r = await api.wifiDelete(nm); if (r.ok) ok++; else fails.push(nm); }
    closeSheet();
    if (ok) logEvent('net', `${ok} kayıtlı Wi-Fi ağı silindi`, names.filter((x) => !fails.includes(x)).slice(0, 6).join(', '));
    toast(fails.length ? `${ok} ağ silindi, ${fails.length} ağ silinemedi` : `${ok} kayıtlı ağ silindi`, fails.length ? 'err' : 'ok', 4500);
    S.wifi.list = null;
    loadWifi();
  }

  // ============================================================ 1.7) saatlik hız haritası
  const DOWS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
  const hourKey = (t) => { const d = new Date(t); return ((d.getDay() + 6) % 7) * 24 + d.getHours(); };
  // Hücre: [ölçüm, başarılı, toplam ms, hız testi, toplam Mbps]
  function hourCell(k) { const H = S.hourly; return H.c[k] || (H.c[k] = [0, 0, 0, 0, 0]); }
  function hourSave(force) {
    const H = S.hourly;
    if (force || Date.now() - (H.saved || 0) > 5 * 60e3) { H.saved = Date.now(); api.storeSet('hourly', H); }
  }
  function hourAdd(s) {
    if (!s || s.err || s.offline || S.speed.busy) return;
    const c = hourCell(hourKey(s.t));
    c[0]++;
    if (typeof s.net === 'number' && !s.viaTcp) { c[1]++; c[2] += s.net; }
    hourSave();
  }
  function hourSpeed(h) {
    if (!h || !(h.down > 0)) return;
    const c = hourCell(hourKey(h.time));
    c[3]++;
    c[4] += h.down;
    hourSave(true);
  }
  function heatVal(c, m) {
    if (!c) return null;
    if (m === 'speed') return c[3] ? c[4] / c[3] : null;
    if (m === 'loss') return c[0] >= 15 ? ((c[0] - c[1]) / c[0]) * 100 : null;
    return c[1] >= 8 ? c[2] / c[1] : null;
  }
  function heatHtml() {
    const m = S.heatM || 'lat';
    const H = S.hourly;
    const vals = [];
    for (let k = 0; k < 168; k++) { const v = heatVal(H.c[k], m); if (v !== null) vals.push(v); }
    const avg = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0;
    const lvl = (v) => {
      if (v === null) return '';
      if (m === 'loss') return v < 0.5 ? 'h0' : v < 2 ? 'h1' : v < 5 ? 'h2' : v < 10 ? 'h3' : 'h4';
      const r = m === 'speed' ? avg / Math.max(0.1, v) : v / Math.max(1, avg);
      return r <= 1.1 ? 'h0' : r <= 1.35 ? 'h1' : r <= 1.7 ? 'h2' : r <= 2.3 ? 'h3' : 'h4';
    };
    const fmt = (v) => (m === 'speed' ? `${fmtMbps(v)} Mbps` : m === 'loss' ? `%${nfx(v, v < 10 ? 1 : 0)} kayıp` : `${Math.round(v)} ms`);
    const segM = seg('heatm', 'm', [['lat', 'Gecikme'], ['loss', 'Kayıp'], ['speed', 'Hız']], m);
    const nowK = hourKey(Date.now());
    const grid = DOWS.map((dn, di) => `<span class="hm-d">${dn}</span>${Array.from({ length: 24 }, (_, h) => {
      const k = di * 24 + h;
      const v = heatVal(H.c[k], m);
      return `<i class="hm-c ${lvl(v)} ${k === nowK ? 'now' : ''}" title="${dn} ${String(h).padStart(2, '0')}:00${v !== null ? ` · ${fmt(v)}` : ' · veri yok'}"></i>`;
    }).join('')}`).join('');
    const hours = `<span></span>${Array.from({ length: 24 }, (_, h) => `<span class="hm-h">${h % 3 === 0 ? h : ''}</span>`).join('')}`;
    let insight;
    const enough = vals.length >= 12;
    if (!enough) {
      insight = `<div class="advice">${I.clock}<span>${m === 'speed' ? 'Hız haritası hız testlerinden oluşur. Otomatik hız testini açarsan farklı saatlerde ölçüm birikir.' : 'Veri toplanıyor. Vela açıkken (tepside de) her saat için ölçüm biriktirir; birkaç gün sonra internetin hangi saatlerde yavaşladığı burada belirir.'}</span>
        ${m === 'speed' && S.settings.autoSpeed === 'off' ? '<button class="btn sm" data-act="auto-speed-menu">Otomatik testi aç</button>' : ''}</div>`;
    } else {
      const cells = [];
      for (let k = 0; k < 168; k++) { const v = heatVal(H.c[k], m); if (v !== null) cells.push({ k, v }); }
      const worst = [...cells].sort((a, b) => (m === 'speed' ? a.v - b.v : b.v - a.v))[0];
      const label = (k) => `${['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'][Math.floor(k / 24)]} ${String(k % 24).padStart(2, '0')}:00`;
      // Akşam saatleri (19–23) gündüzden belirgin kötüyse: yoğun saat uyarısı
      const part = (from, to) => { const xs = cells.filter((c) => c.k % 24 >= from && c.k % 24 < to).map((c) => c.v); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null; };
      const eve = part(19, 24), day = part(9, 18);
      const worse = m === 'speed' ? eve !== null && day !== null && eve < day * 0.8 : eve !== null && day !== null && eve > day * 1.3;
      const bad = lvl(worst.v) >= 'h2';
      insight = bad
        ? `<div class="advice warn">${I.sparkle}<span>İnternetin en çok <b>${label(worst.k)}</b> civarında ${m === 'speed' ? 'yavaşlıyor' : m === 'loss' ? 'paket kaybediyor' : 'gecikiyor'} (${fmt(worst.v)}, ortalama ${fmt(avg)}).${worse ? ' Akşam saatlerinde belirgin bir düşüş var; bu genelde internet sağlayıcısının yoğun saat sorunudur.' : ''}</span></div>`
        : `<div class="advice good">${I.check}<span>Saatler arasında belirgin bir fark yok; bağlantın gün boyu tutarlı (ortalama ${fmt(avg)}).</span></div>`;
    }
    return `<div class="hist-top">${seg('hist', 'range', [['7', '7 gün'], ['30', '30 gün'], ['hm', 'Saat saat']], 'hm')}${segM}</div>
      <div class="hm" role="img" aria-label="Haftanın günleri ve saatlere göre ${m === 'speed' ? 'hız' : m === 'loss' ? 'paket kaybı' : 'gecikme'} haritası">${hours}${grid}</div>
      <div class="legend-row hm-lg"><span class="soft">İyi</span><i class="hm-c h0"></i><i class="hm-c h1"></i><i class="hm-c h2"></i><i class="hm-c h3"></i><i class="hm-c h4"></i><span class="soft">Kötü</span><span class="grow"></span><span class="soft small">${vals.length}/168 saatte veri var</span></div>
      ${insight}`;
  }

  // ============================================================ 1.7) ağ sağlık puanı
  const dayKeyOf = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function healthCalc() {
    const M = S.mon;
    const now = Date.now();
    const parts = [];
    const sm = M.samples.filter((x) => !x.err && !x.offline);
    const ok = sm.filter((x) => typeof x.net === 'number' && !x.viaTcp).map((x) => x.net);
    if (sm.length >= 5) {
      const avg = ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : 999;
      parts.push({ t: 'Gecikme', max: 25, v: 25 * clamp(1 - (avg - 30) / 170, 0, 1), d: ok.length ? `${Math.round(avg)} ms ortalama` : 'Ölçülemedi' });
      const loss = ((sm.length - ok.length) / sm.length) * 100;
      parts.push({ t: 'Kararlılık', max: 20, v: 20 * clamp(1 - loss / 20, 0, 1), d: `%${Math.round(loss)} paket kaybı` });
    }
    const week = S.outages.filter((o) => o.start > now - 7 * 864e5);
    const downMs = week.reduce((s, o) => s + (o.end - o.start), 0);
    parts.push({ t: 'Kesintiler', max: 20, v: clamp(20 - week.length * 3 - downMs / 120000, 0, 20), d: week.length ? `Son 7 günde ${week.length} kesinti, toplam ${fmtDur(downMs)}` : 'Son 7 günde kesinti yok' });
    const sp = S.speed.history.find((h) => h.time > now - 14 * 864e5);
    if (sp) parts.push({ t: 'Hız', max: 15, v: 15 * clamp(Math.log10(1 + sp.down) / Math.log10(101), 0, 1), d: `${fmtMbps(sp.down)} Mbps indirme · ${relTime(sp.time)}` });
    if (S.secMem.last) parts.push({ t: 'Güvenlik', max: 10, v: S.secMem.last.score / 10, d: `Güvenlik puanı ${S.secMem.last.score}/100 · ${relTime(S.secMem.last.time)}`, view: 'security' });
    const a = internetAdapter();
    const c = S.wsig.cur;
    if (a && kindOf(a) === 'wifi' && c && c.connected && c.rssi != null) { const q = qualOf(c.rssi); parts.push({ t: 'Wi-Fi sinyali', max: 10, v: (q.n / 4) * 10, d: `${q.t} · ${c.rssi} dBm` }); }
    else if (a && kindOf(a) === 'ethernet') parts.push({ t: 'Bağlantı türü', max: 10, v: 10, d: 'Kablolu bağlantı: sinyal sorunu yok' });
    const tot = parts.reduce((s, p) => s + p.max, 0);
    let score = Math.round((parts.reduce((s, p) => s + p.v, 0) / tot) * 100);
    if (isDown(M.state)) score = Math.min(score, 20);
    return { score, parts, ready: sm.length >= 5 || isDown(M.state) };
  }
  function healthRecord() {
    const h = healthCalc();
    if (!h.ready) return;
    const D = S.health.days || (S.health.days = {});
    const k = dayKeyOf(Date.now());
    // Günün puanı: gün içindeki kayıtların ortalaması
    const cur = D[k] || [0, 0];
    D[k] = [cur[0] + h.score, cur[1] + 1];
    const keys = Object.keys(D).sort();
    while (keys.length > 120) delete D[keys.shift()];
    api.storeSet('health', S.health);
  }
  function healthDelta(score) {
    const D = S.health.days || {};
    const vals = [6, 7, 8].map((i) => D[dayKeyOf(Date.now() - i * 864e5)]).filter(Boolean).map((x) => x[0] / x[1]);
    return vals.length ? Math.round(score - vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  }
  const healthColor = (s) => (s >= 80 ? 'green' : s >= 55 ? 'orange' : 'red');
  function healthHtml() {
    const h = healthCalc();
    if (!h.ready) return '';
    const dl = healthDelta(h.score);
    const len = 2 * Math.PI * 21;
    return `<button class="health c-${healthColor(h.score)}" data-act="health" title="Ağ sağlık puanı: ayrıntılar">
      <span class="hl-ring"><svg viewBox="0 0 50 50"><circle cx="25" cy="25" r="21" class="tr"/><circle cx="25" cy="25" r="21" class="fg" style="stroke-dasharray:${((h.score / 100) * len).toFixed(1)} ${len.toFixed(1)}"/></svg><b>${R('health', h.score, true)}</b></span>
      <span class="hl-t"><b>Ağ sağlığı</b><small>${dl === null ? 'Haftalık değişim birikiyor' : dl === 0 ? 'Geçen haftayla aynı' : `Geçen haftaya göre <em class="${dl > 0 ? 'up' : 'down'}">${dl > 0 ? '+' : ''}${dl}</em>`}</small></span></button>`;
  }
  function healthSheet() {
    const h = healthCalc();
    const D = S.health.days || {};
    const days = Array.from({ length: 14 }, (_, i) => { const t = Date.now() - (13 - i) * 864e5; const x = D[dayKeyOf(t)]; return { t, v: x ? Math.round(x[0] / x[1]) : null }; });
    sheet(`<div class="sheet-head center"><div class="big-ico ${healthColor(h.score)}">${I.activity}</div><h2>Ağ sağlığı: ${h.score}/100</h2><p>Gecikme, kararlılık, kesintiler, hız, güvenlik ve sinyal tek puanda. Puan her gün kaydedilir.</p></div>
      <div class="sheet-body">
        <div class="card list">${h.parts.map((p) => `<div class="hp-row"><span class="hp-t"><b>${p.t}</b><small>${esc(p.d)}</small></span>
          <span class="hp-bar c-${healthColor((p.v / p.max) * 100)}"><i style="width:${Math.round((p.v / p.max) * 100)}%"></i></span><span class="mono soft">${Math.round(p.v)}/${p.max}</span></div>`).join('')}</div>
        <div class="hp-days">${days.map((d) => `<div class="hp-d" title="${new Date(d.t).toLocaleDateString(LOC(), { day: 'numeric', month: 'long' })}${d.v !== null ? `: ${d.v}` : ': veri yok'}"><i class="c-${d.v !== null ? healthColor(d.v) : 'none'}" style="height:${d.v !== null ? Math.max(6, d.v) : 4}%"></i><small>${new Date(d.t).getDate()}</small></div>`).join('')}</div>
        <p class="note">${I.info} Hız testi ya da güvenlik kontrolü yapılmadıysa o kalem puana katılmaz. Bağlantı koptuğunda puan en fazla 20 olur.</p>
      </div>
      <div class="sheet-foot"><button class="btn" data-act="sheet-close">Kapat</button>${S.secMem.last ? '' : `<button class="btn" data-act="sheet-nav" data-view="security">${I.shield}<span>Güvenlik kontrolü yap</span></button>`}<button class="btn primary" data-act="health-speed" data-primary>${I.gauge}<span>Hız testi yap</span></button></div>`, { cls: 'narrow' });
  }

  // ============================================================ 1.7) haftalık özet
  function lastSunday18(now = new Date()) {
    const d = new Date(now);
    d.setHours(18, 0, 0, 0);
    d.setDate(d.getDate() - d.getDay());
    if (d > now) d.setDate(d.getDate() - 7);
    return d;
  }
  function weekSummary(end) {
    const from = new Date(end); from.setHours(0, 0, 0, 0); from.setDate(from.getDate() - 6);
    const to = new Date(end); to.setHours(23, 59, 59, 999);
    let bytes = 0;
    const days = (S.traf.hist && S.traf.hist.days) || {};
    for (let i = 0; i < 7; i++) { const v = days[dayKeyOf(from.getTime() + i * 864e5 + 3600e3)]; if (v) bytes += v.r + v.s; }
    const outs = S.outages.filter((o) => o.start >= from.getTime() && o.start <= to.getTime());
    const outMs = outs.reduce((s, o) => s + (o.end - o.start), 0);
    const sp = S.speed.history.filter((h) => h.time >= from.getTime() && h.time <= to.getTime());
    const avg = sp.length ? sp.reduce((s, h) => s + h.down, 0) / sp.length : null;
    const h = healthCalc();
    const bits = [];
    if (bytes) bits.push(`Bu hafta ${fmtBytes(bytes)} kullandın`);
    bits.push(outs.length ? `${outs.length} kesinti oldu (toplam ${fmtDur(outMs)})` : 'hiç kesinti olmadı');
    if (avg !== null) bits.push(`ortalama hızın ${fmtMbps(avg)} Mbps`);
    let text = bits.join(', ');
    text = text.charAt(0).toUpperCase() + text.slice(1) + '.';
    if (h.ready) text += ` Ağ sağlığı: ${h.score}/100.`;
    return { text, bytes, outs: outs.length, outMs, avg, score: h.ready ? h.score : null, from: from.getTime(), to: to.getTime() };
  }
  function weeklyTick() {
    if (S.settings.weeklySummary === false) return;
    const sun = lastSunday18();
    if (Date.now() - sun.getTime() > 48 * 3600e3) return; // pazartesi akşamından sonra eski haftayı gönderme
    const wk = dayKeyOf(sun.getTime());
    if (S.settings.lastWeekly === wk) return;
    S.settings.lastWeekly = wk;
    saveSettings();
    const s = weekSummary(sun);
    notify('Haftalık özet', s.text, { kind: 'weekly', view: 'connection' });
    logEvent('net', 'Haftalık özet', s.text);
  }
  function weeklyPreview() {
    const s = weekSummary(new Date());
    sheet(`<div class="sheet-head center"><div class="big-ico purple">${I.calendar}</div><h2>Haftalık özet</h2><p>${new Date(s.from).toLocaleDateString(LOC(), { day: 'numeric', month: 'long' })} – ${new Date(s.to).toLocaleDateString(LOC(), { day: 'numeric', month: 'long' })}</p></div>
      <div class="sheet-body"><div class="tiles wk-tiles">
        ${tile('Veri kullanımı', s.bytes ? fmtBytes(s.bytes) : '—', 'Son 7 gün')}
        ${tile('Kesinti', String(s.outs), s.outs ? `toplam ${fmtDur(s.outMs)}` : 'Hiç yok')}
        ${tile('Ortalama hız', s.avg !== null ? `${fmtMbps(s.avg)}<small> Mbps</small>` : '—', 'Hız testlerinden')}
        ${tile('Ağ sağlığı', s.score !== null ? `${s.score}<small>/100</small>` : '—', 'Şu an')}</div>
        <p class="note">${I.info} Bu özet her pazar akşamı 18:00'den sonra bildirim olarak gelir.</p></div>
      <div class="sheet-foot"><button class="btn primary" data-act="sheet-close" data-primary>Tamam</button></div>`, { cls: 'narrow' });
  }

  // ============================================================ 1.7) IPv6 durum kartı
  async function v6Load(a, force) {
    if (!a) return;
    const k = a.ifIndex;
    const c = S.v6[k];
    if (c && c.busy) return;
    if (!force && c && Date.now() - c.t < 60e3) return;
    S.v6[k] = { ...(c || {}), busy: true };
    if (force && S.view === 'adapter' && S.selIf === k) paint('#v6-sec', v6Html(a), true);
    const r = await api.v6(k);
    S.v6[k] = { busy: false, t: Date.now(), data: r.ok ? r.data : null, err: r.ok ? '' : r.error || 'Okunamadı' };
    if (S.view === 'adapter' && S.selIf === k) paint('#v6-sec', v6Html(a), true);
  }
  const v6Global = (x) => /^[23]/i.test(x.ip) && x.state !== 'Deprecated';
  const v6Type = (x) => (/^fe80/i.test(x.ip) ? 'Yerel (link-local)' : /^f[cd]/i.test(x.ip) ? 'Özel (ULA)' : x.suffix === 'Random' ? 'Geçici (gizlilik)' : x.origin === 'Dhcp' ? 'DHCPv6' : x.origin === 'RouterAdvertisement' ? 'Otomatik (SLAAC)' : x.origin === 'Manual' ? 'Elle' : x.origin);
  function v6Html(a) {
    const c = S.v6[a.ifIndex];
    const head = `<div class="group-head"><h3>IPv6</h3><span class="sub">Yeni nesil internet adresi</span><span class="grow"></span>
      <button class="btn sm ghost" data-act="v6-reload" ${c && c.busy ? 'disabled' : ''}>${c && c.busy ? '<span class="spinner"></span>' : I.refresh}<span class="lbl">Yenile</span></button></div>`;
    if (a.status !== 'Up') return `${head}<div class="card pad"><p class="soft">Bağdaştırıcı bağlı değil.</p></div>`;
    if (!c || (!c.data && !c.err)) return `${head}<div class="card pad"><div class="empty-mini"><span class="spinner"></span></div></div>`;
    if (!c.data) return `${head}<div class="card pad"><p class="soft">IPv6 bilgisi okunamadı: ${esc(c.err)}</p></div>`;
    const d = c.data;
    const glob = d.addrs.filter(v6Global);
    let st;
    if (!d.enabled) st = { c: 'gray', i: 'minus', t: 'Bu bağdaştırıcıda IPv6 kapalı', p: 'Yalnızca IPv4 kullanılıyor. İnternet sağlayıcın IPv6 veriyorsa açmak bazı oyun ve görüntülü görüşmelerde bağlantıyı iyileştirebilir.', b: `<button class="btn sm" data-act="v6-set" data-on="1">${I.power}<span>IPv6'yı aç</span></button>` };
    else if (glob.length && d.test.ok) st = { c: 'green', i: 'check', t: 'IPv6 çalışıyor', p: `İnternete IPv6 ile de çıkabiliyorsun${d.test.ms ? ` (${d.test.ms} ms)` : ''}. Siteler hangisi daha hızlıysa onu kullanır.` };
    else if (glob.length) st = { c: 'red', i: 'alert', t: 'IPv6 yarım kalmış', p: 'Bu bağdaştırıcının IPv6 adresi var ama IPv6 ile internete çıkılamıyor. Bu durum bazı sitelerin geç açılmasına yol açabilir. Modemi yeniden başlatmak çözmezse IPv6\'yı bu bağdaştırıcıda kapatabilirsin.', b: `<button class="btn sm danger" data-act="v6-set" data-on="0">${I.power}<span>IPv6'yı kapat</span></button>` };
    else st = { c: 'blue', i: 'info', t: 'İnternet sağlayıcın IPv6 vermiyor', p: 'IPv6 açık ama modemden IPv6 adresi gelmedi. Yalnızca IPv4 kullanılıyor; bu normaldir ve sorun yaratmaz.' };
    const rows = [
      ...d.addrs.filter((x) => x.state !== 'Invalid').slice(0, 6).map((x) => row(v6Type(x), `${esc(x.ip)}<small class="soft">/${x.prefix}</small>`, { mono: true, copy: x.ip })),
      d.gw.length ? row('Ağ geçidi', d.gw.map(esc).join('<br>'), { mono: true }) : '',
      d.dns.length ? row('DNS', d.dns.slice(0, 3).map(esc).join('<br>'), { mono: true }) : '',
    ].join('');
    return `${head}<div class="card list">
      <div class="v6-st c-${st.c}"><span class="sc-ico c-${st.c}">${I[st.i]}</span><span class="v6-t"><b>${st.t}</b><small>${st.p}</small></span>${st.b || ''}</div>
      ${d.enabled ? rows : ''}</div>`;
  }
  async function v6Toggle(on) {
    const a = selAdapter();
    if (!a) return;
    if (!S.isAdmin) { adminSheet(); return; }
    const yes = await confirmSheet(on
      ? { title: 'IPv6 açılsın mı?', text: `“${esc(a.name)}” bağdaştırıcısında IPv6 açılacak. Bağlantı birkaç saniye kopabilir.`, ok: 'IPv6\'yı aç', icon: I.power }
      : { title: 'IPv6 kapatılsın mı?', text: `“${esc(a.name)}” bağdaştırıcısında IPv6 kapatılacak. İstediğin zaman buradan tekrar açabilirsin.`, ok: 'IPv6\'yı kapat', danger: true, icon: I.power });
    if (!yes) return;
    const r = await api.v6Set({ ifIndex: a.ifIndex, on });
    if (!r.ok) { toast(`IPv6 değiştirilemedi: ${r.error}`, 'err'); return; }
    logEvent('net', on ? `${a.name}: IPv6 açıldı` : `${a.name}: IPv6 kapatıldı`);
    toast(on ? 'IPv6 açıldı' : 'IPv6 kapatıldı', 'ok');
    await wait(2500);
    v6Load(a, true);
  }

  // ============================================================ 1.7) bant önerisi
  const bandBase = (s) => looseSsid(s).toLowerCase().replace(/[\s_-]*(2[.,]?4|5)\s*g(hz)?$/i, '').trim();
  function bandTip(c) {
    const nets = S.wsig.nets;
    if (!nets || !nets.length || !c || !c.connected || !c.channel) return null;
    const on24 = c.channel <= 14;
    const pre = (b) => String(b || '').slice(0, 14);
    const sib = nets.filter((n) => n.bssid !== c.bssid && (bandBase(n.ssid) === bandBase(c.ssid) || (c.bssid && pre(n.bssid) === pre(c.bssid))) && (on24 ? n.channel > 14 && n.channel < 180 : n.channel <= 14))
      .sort((x, y) => y.signal - x.signal);
    const best = sib[0];
    if (!best) return null;
    const saved = (S.wifi.list || []).find((w) => looseSsid(w.ssid) === looseSsid(best.ssid));
    const same = looseSsid(best.ssid) === looseSsid(c.ssid);
    if (on24 && best.rssi >= -70) return { to: '5', net: best, same, saved };
    if (!on24 && c.rssi != null && c.rssi < -76 && best.rssi > c.rssi + 8) return { to: '2.4', net: best, same, saved };
    return null;
  }
  function bandTipHtml(c) {
    const t = bandTip(c);
    if (!t) return '';
    const name = esc(t.net.ssid || c.ssid);
    const act = !t.same && t.saved ? `<button class="btn sm primary" data-act="wifi-connect" data-name="${esc(t.saved.name)}">${I.wifi}<span>${t.to} GHz ağına geç</span></button>` : '';
    if (t.to === '5') {
      return `<div class="banner tip">${I.sparkle}<span><b>Daha hızlı bir bant var.</b> 2.4 GHz'e bağlısın ama ${t.same ? 'aynı ağın' : `“${name}” adıyla ağının`} 5 GHz yayını da burada iyi çekiyor (%${t.net.signal}). 5 GHz genelde 2–3 kat daha hızlıdır ve daha az parazit alır.
        ${t.same ? ' Windows yine de 2.4 GHz\'i seçiyorsa modem ayarlarında “Band Steering”i aç ya da 5 GHz yayınına ayrı bir ad ver.' : !t.saved ? ' Bu ağa bir kez şifresiyle bağlanman yeterli.' : ''}</span>${act}</div>`;
    }
    return `<div class="banner tip">${I.info}<span><b>Burada 2.4 GHz daha iyi olabilir.</b> 5 GHz sinyalin zayıf (${c.rssi} dBm); ${t.same ? 'aynı ağın' : `“${name}”`} 2.4 GHz yayını daha güçlü (%${t.net.signal}). 2.4 GHz duvarları daha iyi geçer; uzak odalarda kopmaları azaltır.</span>${act}</div>`;
  }

  // ============================================================ 1.7) komşu ağ değişim takibi
  const CH24 = [1, 6, 11];
  function wifiTrack(nets) {
    if (!nets || !nets.length) return;
    const W = S.wifiSeen;
    const now = Date.now();
    const first = !W.base;
    W.aps = W.aps || {};
    W.ev = W.ev || [];
    for (const n of nets) {
      const r = W.aps[n.bssid];
      if (!r) {
        W.aps[n.bssid] = { s: n.ssid, c: n.channel, f: first ? 0 : now, l: now };
        if (!first) W.ev.push({ t: now, k: 'new', b: n.bssid, s: n.ssid, c: n.channel });
      } else {
        if (r.c !== n.channel && now - r.l < 7 * 864e5) { W.ev.push({ t: now, k: 'ch', b: n.bssid, s: n.ssid || r.s, from: r.c, to: n.channel }); r.pc = r.c; r.ct = now; }
        r.c = n.channel;
        r.l = now;
        if (n.ssid) r.s = n.ssid;
      }
    }
    if (first) W.base = now;
    // Kanal kalabalığının uzun dönem ortalaması (kendi ağın hariç)
    const others = nets.filter((n) => netKind(n) === 'other');
    W.cong = W.cong || { '2.4': {}, '5': {}, n24: 0, n5: 0 };
    const ema = (o, k, v) => { o[k] = o[k] === undefined ? v : o[k] * 0.85 + v * 0.15; };
    const o24 = others.filter((n) => n.channel <= 14);
    if (nets.some((n) => n.channel <= 14)) {
      for (const c of CH24) ema(W.cong['2.4'], c, o24.reduce((a, n) => a + Math.max(0, 1 - Math.abs(n.channel - c) / 5) * (n.signal / 100), 0));
      W.cong.n24++;
    }
    const o5 = others.filter((n) => n.channel > 14 && n.channel < 180);
    if (nets.some((n) => n.channel > 14 && n.channel < 180)) {
      const bs = [0, 0, 0, 0, 0, 0];
      for (const n of o5) bs[block5(n.channel)] += n.signal / 100;
      bs.forEach((v, i) => ema(W.cong['5'], i, v));
      W.cong.n5++;
    }
    for (const [b, r] of Object.entries(W.aps)) if (now - r.l > 30 * 864e5) delete W.aps[b];
    W.ev = W.ev.filter((e) => now - e.t < 30 * 864e5).slice(-300);
    clearTimeout(S.wifiSeenT);
    S.wifiSeenT = setTimeout(() => api.storeSet('wifiSeen', S.wifiSeen), 1500);
  }
  function apBadge(n) {
    const r = S.wifiSeen.aps && S.wifiSeen.aps[n.bssid];
    if (!r) return '';
    const now = Date.now();
    if (r.f && now - r.f < 3 * 864e5) return ` <em class="badge warn" title="İlk görülme: ${new Date(r.f).toLocaleString(LOC())}">Yeni</em>`;
    if (r.ct && now - r.ct < 3 * 864e5) return ` <em class="badge" title="${new Date(r.ct).toLocaleString(LOC())}">Kanal ${r.pc} → ${r.c}</em>`;
    return '';
  }
  function chanTrendHtml(band) {
    const W = S.wifiSeen;
    if (!W.base) return '';
    const now = Date.now();
    const ev = (W.ev || []).filter((e) => now - e.t < 14 * 864e5 && (band === '2.4' ? (e.to || e.c) <= 14 : (e.to || e.c) > 14));
    const nNew = ev.filter((e) => e.k === 'new').length, nCh = ev.filter((e) => e.k === 'ch').length;
    const cg = W.cong || {};
    const n = band === '2.4' ? cg.n24 || 0 : cg.n5 || 0;
    let best = '';
    if (n >= 5) {
      if (band === '2.4') { const b = CH24.map((c) => ({ c, s: (cg['2.4'] || {})[c] || 0 })).sort((a, b2) => a.s - b2.s)[0]; best = b.c; }
      else { const firsts = [36, 52, 100, 116, 132, 149]; const b = [0, 5, 1, 2, 3, 4].map((i) => ({ i, s: ((cg['5'] || {})[i] || 0) + (i === 0 || i === 5 ? 0 : 0.15) })).sort((a, b2) => a.s - b2.s)[0]; best = firsts[b.i]; }
    }
    const since = Math.max(W.base, now - 14 * 864e5);
    const bits = [];
    bits.push(nNew || nCh ? `${relTime(since) === 'az önce' ? 'Takip yeni başladı' : `${new Date(since).toLocaleDateString(LOC(), { day: 'numeric', month: 'long' })}'den beri`}: ${nNew ? `${nNew} yeni ağ` : ''}${nNew && nCh ? ', ' : ''}${nCh ? `${nCh} kanal değişikliği` : ''}` : 'Çevredeki ağlarda yakın zamanda değişiklik yok');
    if (best) bits.push(`uzun dönem ortalamasına göre en sakin kanal <b>${best}</b> (${n} tarama)`);
    return `<div class="advice soft">${I.clock}<span>${bits.join(' · ')}.</span></div>`;
  }
  async function bgNets() {
    const a = internetAdapter();
    if (!a || kindOf(a) !== 'wifi' || S.wsig.nBusy) return;
    const r = await api.wifiNetworks({ scan: false });
    if (r.ok && r.data.length) {
      if (!S.wsig.nets || Date.now() - (S.wsig.t || 0) > 60e3) { S.wsig.nets = r.data; S.wsig.t = Date.now(); }
      wifiTrack(r.data);
    }
  }

  // ============================================================ 1.6) Wi-Fi sinyal haritası (oda oda)
  const SM_COLS = 6, SM_ROWS = 4;
  const ROOM_PRESETS = ['Salon', 'Yatak odası', 'Mutfak', 'Çalışma odası', 'Çocuk odası', 'Banyo', 'Koridor', 'Balkon', 'Misafir odası', 'Bahçe'];
  const smKey = () => looseSsid(S.ssid || (S.wsig.cur && S.wsig.cur.ssid) || '').toLowerCase();
  function smMap() {
    const k = smKey();
    const M = S.sigmap.maps || (S.sigmap.maps = {});
    return k ? (M[k] || (M[k] = { cells: {}, router: '' })) : null;
  }
  const saveSigmap = () => api.storeSet('sigmap', S.sigmap);
  const smLast = (cell) => (cell && cell.m && cell.m.length ? cell.m[cell.m.length - 1] : null);
  function smInterp(map, r, c) {
    // Ölçülmemiş hücre: komşu odaların ağırlıklı ortalaması (yaklaşık ısı haritası)
    let ws = 0, vs = 0;
    for (const [pos, cell] of Object.entries(map.cells)) {
      const m = smLast(cell);
      if (!m) continue;
      const [rr, cc] = pos.split(',').map(Number);
      const d2 = (rr - r) ** 2 + (cc - c) ** 2;
      if (d2 > 5) continue;
      const w = 1 / d2;
      ws += w; vs += w * m.rssi;
    }
    return ws ? vs / ws : null;
  }
  function sigMapHtml() {
    const map = smMap();
    const cur = S.wsig.cur;
    if (!map || !cur || !cur.connected) return `<div class="card pad">${emptyHtml(ILL.unplugged, 'Wi-Fi\'ye bağlı değilsin', 'Sinyal haritası, bağlı olduğun Wi-Fi ağı için oda oda ölçüm yapar.')}</div>`;
    const rooms = Object.entries(map.cells).map(([pos, cell]) => ({ pos, cell, m: smLast(cell) })).filter((x) => x.m);
    const cells = [];
    for (let r = 0; r < SM_ROWS; r++) {
      for (let c = 0; c < SM_COLS; c++) {
        const pos = `${r},${c}`;
        const cell = map.cells[pos];
        const m = smLast(cell);
        if (cell) {
          const q = m ? qualOf(m.rssi) : null;
          cells.push(`<div class="sm-cell room ${q ? `q-${q.c}` : ''} ${map.router === pos ? 'router' : ''}" style="grid-area:${r + 1}/${c + 1}">
            <button class="sm-room" data-act="sm-room" data-pos="${pos}" title="${esc(cell.name)}: seçenekler">
              <b>${esc(cell.name)}</b>${map.router === pos ? `<span class="sm-rt">${I.router}</span>` : ''}
              ${m ? `<span class="sm-db mono">${m.rssi}<small> dBm</small></span><small>${q.t}${m.rate ? ` · ${m.rate} Mbps` : ''}${m.ms != null ? ` · ${m.ms} ms` : ''}</small>` : '<small>Ölçülmedi</small>'}
            </button></div>`);
        } else {
          const v = rooms.length >= 2 ? smInterp(map, r, c) : null;
          const q = v !== null ? qualOf(Math.round(v)) : null;
          cells.push(`<button class="sm-cell empty ${q ? `ghost q-${q.c}` : ''}" style="grid-area:${r + 1}/${c + 1}" data-act="sm-add" data-pos="${pos}" title="Buraya oda ekle" aria-label="Buraya oda ekle">${I.plus}</button>`);
        }
      }
    }
    const busy = S.smBusy;
    return `<div class="sm-wrap">
      <section class="group sm-main"><div class="group-head"><h3>Evinin sinyal haritası</h3><span class="sub">${esc(cur.ssid)} · ${esc(cur.band || '')}</span></div>
        <div class="card pad"><div class="sm-grid" style="--cols:${SM_COLS};--rows:${SM_ROWS}">${cells.join('')}</div>
        ${busy ? `<div class="sm-busy"><span class="spinner"></span><span><b>${esc(busy.name)}</b> ölçülüyor… ${busy.n}/${busy.of}</span><div class="bar"><i style="width:${Math.round((busy.n / busy.of) * 100)}%"></i></div></div>` : ''}
        <div class="legend-row"><span><i class="lg q-green"></i>İyi</span><span><i class="lg q-orange"></i>Orta</span><span><i class="lg q-red"></i>Zayıf</span><span class="soft">Boş kareler yakındaki ölçümlerden tahmin edilir · ${I.router} modem</span></div></div></section>
      <section class="group sm-side"><div class="group-head"><h3>Sonuç</h3></div><div class="card pad">${smAdviceHtml(map, rooms)}</div></section></div>`;
  }
  function smAdviceHtml(map, rooms) {
    if (!rooms.length) {
      return `<ol class="sm-steps"><li>Haritada evinin planına benzer şekilde bir kareye tıkla ve odaya ad ver.</li><li>Bilgisayarı o odanın ortasına götür ve <b>Ölç</b>'e bas (yaklaşık 8 saniye).</li><li>Diğer odalar için tekrarla. Modemin olduğu odayı işaretle.</li></ol>
        <p class="soft small">Vela hangi odalarda sinyalin zayıf olduğunu ve modemin nereye konması gerektiğini söyler.</p>`;
    }
    const sorted = [...rooms].sort((a, b) => b.m.rssi - a.m.rssi);
    const weak = sorted.filter((x) => x.m.rssi < -72);
    const mid = sorted.filter((x) => x.m.rssi >= -72 && x.m.rssi < -65);
    const list = `<div class="sm-rank">${sorted.map((x) => { const q = qualOf(x.m.rssi); return `<div class="sm-r"><i class="lg q-${q.c}"></i><span>${esc(x.cell.name)}</span><span class="sm-rb"><i class="q-${q.c}" style="width:${Math.round(clamp((x.m.rssi + 95) / 60, 0.05, 1) * 100)}%"></i></span><span class="mono soft">${x.m.rssi}</span></div>`; }).join('')}</div>`;
    const tips = [];
    if (!weak.length && !mid.length) tips.push(`<div class="advice good">${I.check}<span>Ölçtüğün her odada sinyal iyi. Modemin yeri doğru.</span></div>`);
    else {
      if (weak.length) tips.push(`<div class="advice warn">${I.alert}<span><b>${weak.map((x) => esc(x.cell.name)).join(', ')}</b> odasında sinyal zayıf. Bu odalarda video takılabilir, bağlantı kopabilir.</span></div>`);
      if (rooms.length >= 3) {
        // Önerilen yer: zayıf odalara doğru çekilmiş ağırlık merkezi; en yakın odanın adı verilir
        let wr = 0, wc = 0, ws = 0;
        for (const x of rooms) { const [r, c] = x.pos.split(',').map(Number); const w = 1 + clamp((-60 - x.m.rssi) / 10, 0, 3); wr += r * w; wc += c * w; ws += w; }
        const cr = wr / ws, cc = wc / ws;
        const near = [...rooms].sort((a, b) => { const [ar, ac] = a.pos.split(',').map(Number); const [br, bc] = b.pos.split(',').map(Number); return ((ar - cr) ** 2 + (ac - cc) ** 2) - ((br - cr) ** 2 + (bc - cc) ** 2); })[0];
        const spread = sorted[0].m.rssi - sorted[sorted.length - 1].m.rssi;
        if (map.router && near.pos !== map.router) tips.push(`<div class="advice">${I.router}<span>Modemi <b>${esc(near.cell.name)}</b> tarafına, evin ortasına yakın ve yerden yüksek bir yere taşırsan sinyal odalar arasında dengelenir.</span></div>`);
        else if (!map.router) tips.push(`<div class="advice">${I.router}<span>Modemin evin ortasına, <b>${esc(near.cell.name)}</b> civarına yakın olması en dengeli sonucu verir. Modemin olduğu odayı işaretlersen daha net öneri verebilirim.</span></div>`);
        if (spread >= 22 && weak.length) {
          const mids = sorted.filter((x) => x.m.rssi >= -67 && x.m.rssi < -55);
          tips.push(`<div class="advice">${I.sparkle}<span>Odalar arasındaki fark büyük (${spread} dB). Modemi taşımak mümkün değilse ${mids.length ? `<b>${esc(mids[0].cell.name)}</b> gibi sinyalin hâlâ iyi olduğu bir odaya` : 'arada sinyalin hâlâ iyi olduğu bir odaya'} bir mesh ünitesi ya da güçlendirici koymak zayıf odaları düzeltir.</span></div>`);
        }
      }
      if (weak.length && S.wsig.cur && S.wsig.cur.channel > 14) tips.push(`<div class="advice soft">${I.info}<span>5 GHz'e bağlısın. Zayıf odalarda 2.4 GHz duvarları daha iyi geçer.</span></div>`);
    }
    return list + tips.join('');
  }
  function smAddSheet(pos) {
    const used = new Set(Object.values((smMap() || { cells: {} }).cells).map((c) => c.name));
    S.smDraft = { pos };
    sheet(`<div class="sheet-head"><h2>Oda ekle</h2><p>Odaya bir ad ver. Sonra bilgisayarı o odanın ortasına götürüp ölç.</p></div>
      <div class="sheet-body"><label class="fld"><span>Oda adı</span><input id="sm-name" maxlength="24" placeholder="ör. Salon" spellcheck="false"></label>
        <div class="chips">${ROOM_PRESETS.filter((r) => !used.has(r)).map((r) => `<button class="chip" data-act="sm-preset" data-v="${esc(r)}">${esc(r)}</button>`).join('')}</div>
        <label class="toggle-row plain"><span><b>Modem bu odada</b><small>Öneriler modemin yerine göre yapılır</small></span><input type="checkbox" class="switch" id="sm-router"></label></div>
      <div class="sheet-foot"><button class="btn" data-act="sheet-close">Vazgeç</button><button class="btn" data-act="sm-save" data-measure="0">Yalnızca ekle</button><button class="btn primary" data-act="sm-save" data-measure="1" data-primary>${I.signal}<span>Ekle ve şimdi ölç</span></button></div>`, { cls: 'narrow', focus: '#sm-name' });
  }
  function smSave(measure) {
    const map = smMap();
    const nm = ($('#sm-name') && $('#sm-name').value.trim()) || '';
    if (!map || !S.smDraft) return;
    if (!nm) { const i = $('#sm-name'); if (i) i.focus(); toast('Odaya bir ad ver', 'info'); return; }
    const pos = S.smDraft.pos;
    map.cells[pos] = { name: nm.slice(0, 24), m: [] };
    if ($('#sm-router') && $('#sm-router').checked) map.router = pos;
    saveSigmap();
    closeSheet();
    paint('#sm-body', sigMapHtml(), true);
    if (measure) smMeasure(pos);
  }
  async function smMeasure(pos) {
    const map = smMap();
    const cell = map && map.cells[pos];
    if (!cell || S.smBusy) return;
    const OF = 8;
    S.smBusy = { name: cell.name, n: 0, of: OF };
    const draw = () => { if (S.view === 'wifi' && S.wifi.tab === 'map') paint('#sm-body', sigMapHtml(), true); };
    draw();
    const rs = [], rates = [], pings = [];
    let band = '', ch = 0, ssid = '';
    const gw = gwOf(internetAdapter());
    for (let i = 0; i < OF; i++) {
      const [s, p] = await Promise.all([api.wifiSignal(), gw && i % 2 === 0 ? api.diag({ targets: [{ key: 'gw', host: gw }], timeout: 1000 }) : Promise.resolve(null)]);
      if (s.ok && s.data.connected) { rs.push(s.data.rssi); if (s.data.rx) rates.push(s.data.rx); band = s.data.band; ch = s.data.channel; ssid = s.data.ssid; S.wsig.cur = s.data; }
      const g = p && p.ok && (p.data.pings || [])[0];
      if (g && g.ok) pings.push(g.ms);
      S.smBusy.n = i + 1;
      draw();
      await wait(700);
    }
    S.smBusy = null;
    if (!rs.length) { toast('Ölçülemedi: Wi-Fi bağlantısı yok', 'err'); draw(); return; }
    const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
    cell.m = [...(cell.m || []), { t: Date.now(), rssi: Math.round(med(rs)), rate: rates.length ? Math.round(med(rates)) : null, ms: pings.length ? Math.round(med(pings)) : null, band, ch, ssid }].slice(-5);
    saveSigmap();
    draw();
    toast(`${cell.name}: ${cell.m[cell.m.length - 1].rssi} dBm (${qualOf(cell.m[cell.m.length - 1].rssi).t})`, 'ok');
  }
  function smRoomMenu(el) {
    const pos = el.dataset.pos;
    const map = smMap();
    const cell = map && map.cells[pos];
    if (!cell) return;
    openMenu(el, [
      { head: cell.name },
      { icon: I.signal, label: 'Yeniden ölç', run: () => smMeasure(pos) },
      { icon: I.router, label: map.router === pos ? 'Modem işaretini kaldır' : 'Modem bu odada', run: () => { map.router = map.router === pos ? '' : pos; saveSigmap(); paint('#sm-body', sigMapHtml(), true); } },
      '-',
      { icon: I.trash, label: 'Odayı sil', danger: true, run: () => { delete map.cells[pos]; if (map.router === pos) map.router = ''; saveSigmap(); paint('#sm-body', sigMapHtml(), true); } },
    ]);
  }

  // ============================================================ 1.7) ağ önceliği
  function prioInit() {
    const ads = S.adapters.filter((a) => a.ipv4 && (!isVirtual(a) || S.settings.showVirtual));
    S.prio = { auto: ads.every((a) => a.autoMetric !== false), order: [...ads].sort((x, y) => (x.status === 'Up') === (y.status === 'Up') ? x.ifMetric - y.ifMetric : x.status === 'Up' ? -1 : 1).map((a) => a.ifIndex) };
  }
  function prioSheet(keep) {
    if (!keep) prioInit();
    const P = S.prio;
    const rows = P.order.map((id, i) => {
      const a = adapterById(id);
      if (!a) return '';
      const st = statusOf(a);
      return `<div class="prio-row ${P.auto ? 'off' : ''}" draggable="${!P.auto}" data-if="${id}">
        <span class="prio-n mono">${P.auto ? '' : i + 1}</span><span class="prio-grip" aria-hidden="true">${P.auto ? '' : '⋮⋮'}</span>
        <span class="sb-ico k-${kindOf(a)}">${I[kindOf(a)]}<i class="dot ${st.c}"></i></span>
        <span class="prio-t"><b>${esc(a.name)}</b><small>${esc(st.t)}${a.ssid ? ` · ${esc(a.ssid)}` : ''} · ölçüm ${a.ifMetric}</small></span>
        ${P.auto ? '' : `<span class="prio-btns"><button class="icon-btn subtle" data-act="prio-move" data-if="${id}" data-d="-1" ${i === 0 ? 'disabled' : ''} aria-label="Yukarı taşı">${I.chevron}</button><button class="icon-btn subtle down" data-act="prio-move" data-if="${id}" data-d="1" ${i === P.order.length - 1 ? 'disabled' : ''} aria-label="Aşağı taşı">${I.chevron}</button></span>`}</div>`;
    }).join('');
    sheet(`<div class="sheet-head"><h2>Ağ önceliği</h2><p>Hem kablo hem Wi-Fi bağlıyken Windows internete hangi bağlantıdan çıkacağını bu sıraya göre seçer.</p></div>
      <div class="sheet-body">${seg('prio', 'auto', [['1', 'Otomatik'], ['0', 'Benim sıram']], P.auto ? '1' : '0')}
        <p class="soft small">${P.auto ? 'Windows hızlı bağlantıyı (genelde kablo) kendisi öne alır. Çoğu kişi için en doğrusu budur.' : 'En üstteki bağlantı önce kullanılır. Sürükleyerek ya da oklarla sırala.'}</p>
        <div class="card list prio-list" id="prio-list">${rows}</div></div>
      <div class="sheet-foot"><button class="btn" data-act="sheet-close">Vazgeç</button><button class="btn primary" data-act="prio-apply" data-primary>Uygula</button></div>`, { cls: 'narrow', keepScroll: keep });
  }
  function prioMove(id, d) {
    const o = S.prio.order;
    const i = o.indexOf(id), j = i + d;
    if (i < 0 || j < 0 || j >= o.length) return;
    [o[i], o[j]] = [o[j], o[i]];
    prioSheet(true);
  }
  async function prioApply() {
    if (!S.isAdmin) { adminSheet(); return; }
    const P = S.prio;
    const list = P.order.map((id, i) => ({ ifIndex: id, metric: P.auto ? 0 : (i + 1) * 10 }));
    const r = await api.setMetrics(list);
    if (!r.ok) { toast(`Öncelik değiştirilemedi: ${r.error}`, 'err'); return; }
    closeSheet();
    logEvent('apply', P.auto ? 'Ağ önceliği: otomatik' : 'Ağ önceliği değişti', P.auto ? 'Windows bağlantı sırasını kendisi seçer' : P.order.map((id) => (adapterById(id) || {}).name).filter(Boolean).join(' → '));
    toast(P.auto ? 'Ağ önceliği otomatiğe alındı' : 'Ağ önceliği güncellendi', 'ok');
    await refreshAdapters({ quiet: true });
  }
  // Sürükle-bırak sıralama
  let prioDrag = null;
  document.addEventListener('dragstart', (ev) => { const r = ev.target.closest && ev.target.closest('.prio-row[draggable="true"]'); if (!r) return; prioDrag = Number(r.dataset.if); r.classList.add('dragging'); ev.dataTransfer.effectAllowed = 'move'; });
  document.addEventListener('dragover', (ev) => { if (prioDrag === null) return; const r = ev.target.closest && ev.target.closest('.prio-row'); if (!r) return; ev.preventDefault(); $$('.prio-row').forEach((x) => x.classList.toggle('drop', x === r)); });
  document.addEventListener('drop', (ev) => {
    if (prioDrag === null) return;
    const r = ev.target.closest && ev.target.closest('.prio-row');
    ev.preventDefault();
    if (r) { const o = S.prio.order; const to = o.indexOf(Number(r.dataset.if)); const from = o.indexOf(prioDrag); if (from >= 0 && to >= 0 && from !== to) { o.splice(from, 1); o.splice(to, 0, prioDrag); } }
    prioDrag = null;
    prioSheet(true);
  });
  document.addEventListener('dragend', () => { if (prioDrag !== null) { prioDrag = null; $$('.prio-row').forEach((x) => x.classList.remove('dragging', 'drop')); } });

  Object.assign(newActions3, {
    inbox: () => inboxSheet(),
    'inbox-filter': (el) => { S.inboxF = el.dataset.f; inboxSheet(true); },
    'inbox-go': (el) => { const x = S.inbox.find((y) => y.id === el.dataset.id); if (!x) return; closeSheet(); if (x.view) setView(x.view); },
    'inbox-act': (el) => { const x = S.inbox.find((y) => y.id === el.dataset.id); if (x) inboxRunAct(x); },
    'inbox-del': (el) => { S.inbox = S.inbox.filter((y) => y.id !== el.dataset.id); saveInbox(); updBell(); inboxSheet(true); },
    'inbox-clear': () => { S.inbox = []; saveInbox(); updBell(); inboxSheet(true); },
    'sound-test': () => { chime('down', true); setTimeout(() => chime('up', true), 900); },
    'weekly-preview': () => weeklyPreview(),
    'open-wifi-hide': async (el) => { if (await setCategory(Number(el.dataset.if), 'Public', el.dataset.name)) { toast('Bilgisayarın bu ağda gizlendi', 'ok'); paint('#mon-top', monTopHtml(), true); } },
    'conn-reload': () => { loadApps(); paint('#conn-sec-wrap', connSecHtml(), true); },
    'conn-cc': (el) => { S.connCc = el.dataset.cc; paint('#conn-card', connHtml(), true); },
    'wifi-clean': () => wifiCleanSheet(),
    'wclean-pick': (el) => { S.wclean.sel[el.dataset.name] = el.checked; renderWclean(); },
    'wclean-go': () => wifiCleanGo(),
    health: () => healthSheet(),
    'health-speed': () => { closeSheet(); startSpeed(); },
    'sheet-nav': (el) => { closeSheet(); setView(el.dataset.view); },
    'v6-reload': () => v6Load(selAdapter(), true),
    'v6-set': (el) => v6Toggle(el.dataset.on === '1'),
    'wifi-connect': async (el) => { const r = await api.wifiConnect(el.dataset.name); toast(r.ok ? `${el.dataset.name} ağına bağlanılıyor…` : `Bağlanılamadı: ${r.error}`, r.ok ? 'info' : 'err'); },
    'sm-add': (el) => smAddSheet(el.dataset.pos),
    'sm-preset': (el) => { const i = $('#sm-name'); if (i) { i.value = el.dataset.v; i.focus(); } },
    'sm-save': (el) => smSave(el.dataset.measure === '1'),
    'sm-room': (el) => smRoomMenu(el),
    prio: () => prioSheet(),
    'prio-move': (el) => prioMove(Number(el.dataset.if), Number(el.dataset.d)),
    'prio-apply': () => prioApply(),
  });

  // ============================================================ çoklu IP sırası
  // Windows adresleri kendi sırasıyla döndürür; kullanıcının seçtiği birincil adres sırası burada saklanır
  const ipOrderKey = (a) => a.mac || `if${a.ifIndex}`;
  function orderIps(a) {
    if (!a || !a.ips || a.ips.length < 2) return;
    const saved = S.ipOrder[ipOrderKey(a)] || [];
    const gw = gwOf(a);
    const inGw = (x) => !!gw && C.parseIP(gw) !== null && C.sameSubnet(x.ip, gw, x.prefix);
    const rank = (x) => { const i = saved.indexOf(x.ip); if (i >= 0) return i; return x.ip.startsWith('169.254.') ? 300 : inGw(x) ? 100 : 200; };
    a.ips.sort((x, y) => rank(x) - rank(y) || (C.parseIP(x.ip) || 0) - (C.parseIP(y.ip) || 0));
  }
  function rememberIpOrder(a, cfg) {
    if (!a || !cfg || cfg.mode !== 'static' || !Array.isArray(cfg.ips)) return;
    S.ipOrder[ipOrderKey(a)] = cfg.ips.map((x) => String(x.ip).trim()).filter(Boolean);
    api.storeSet('ipOrder', S.ipOrder);
  }

  // ============================================================ taramada blok seçimi
  function scanIp(a) {
    const ips = realIps(a);
    return ips.find((x) => x.ip === S.scan.net) || ips[0];
  }
  function scanNetMenu(el) {
    const a = scanTarget();
    if (!a) return;
    const cur = scanIp(a);
    openMenu(el, [{ head: 'Hangi blok taransın?' }, ...realIps(a).map((x, i) => {
      const inf = C.info(x.ip, x.prefix);
      return {
        icon: I.radar, label: `${inf.network}/${Math.max(24, x.prefix)}`, sub: `Bu bilgisayar: ${x.ip}${i === 0 ? ' · birincil' : ''}`, check: cur && cur.ip === x.ip,
        run: () => { S.scan.net = x.ip; S.scan.res = null; renderView(); runScan(); },
      };
    })]);
  }

  // ============================================================ favori cihazlar
  // { id, name, ip, prefix, my, loc, icon, color }  · my boşsa: cihazın bloğu + bu bilgisayarın son hanesi
  const saveFavDevs = () => { api.storeSet('favDevs', S.favDevs); };
  const favById = (id) => S.favDevs.find((f) => f.id === id) || null;
  const favIcon = (f, cls = 'sb-ico') => pIcon({ icon: f.icon || 'server', name: f.name, color: f.color || 'teal' }, cls);
  const favPrefix = (f) => (f.prefix >= 8 && f.prefix <= 30 ? f.prefix : 24);
  function favTarget() {
    const ok = (a) => a && a.ipv4;
    const sel = selAdapter();
    if (S.view === 'adapter' && ok(sel)) return sel;
    const hint = S.adapters.find((a) => a.name === S.settings.favDevAdapter && ok(a));
    if (hint) return hint;
    // Cihaz kurulumu genelde kabloyla yapılır: önce sabit IP'li kablolu kart, sonra herhangi bir kablolu kart
    const wired = S.adapters.filter((a) => ok(a) && kindOf(a) === 'ethernet');
    return wired.find((a) => a.status === 'Up' && !a.dhcp) || wired.find((a) => !a.dhcp && realIps(a).length) || wired.find((a) => a.status === 'Up')
      || (ok(sel) && sel.status === 'Up' ? sel : null) || internetAdapter() || S.adapters.find((a) => ok(a) && a.status === 'Up') || null;
  }
  // Bu bilgisayarın o bloktaki adresi: elle girilmişse o, yoksa birincil adresin son hanesi (ör. .154)
  function favMyIp(f, a) {
    if (f.my && C.parseIP(f.my) !== null) return f.my;
    const p = favPrefix(f);
    const inf = C.info(f.ip, p);
    const first = C.parseIP(inf.first), last = C.parseIP(inf.last), dev = C.parseIP(f.ip);
    const pr = a && realIps(a)[0];
    let host = pr ? (C.parseIP(pr.ip) & 255) : 200;
    const base = C.parseIP(inf.network) & ~255;
    let n = (p >= 24 ? C.parseIP(inf.network) : base) + host;
    if (n < first || n > last) n = last - 1;
    if (n === dev) n = n + 1 <= last ? n + 1 : n - 1;
    return C.toIP(n >>> 0);
  }
  // Bağdaştırıcıda bu cihazın bloğundan bir adres var mı?
  const favHas = (f, a) => (a ? realIps(a).find((x) => C.sameSubnet(x.ip, f.ip, Math.min(x.prefix, favPrefix(f)))) : null) || null;
  const favAny = (f) => S.adapters.some((a) => a.status === 'Up' && favHas(f, a));

  function favRowsHtml() {
    const a = favTarget();
    if (!S.favDevs.length) {
      return `<div class="fav-empty"><span class="fav-empty-ico">${I.star}</span><div><b>Sık bağlandığın cihazları ekle</b>
        <p class="soft">PLC, kamera, switch, NVR… Cihazın IP'sini bir kez kaydet; tek tıkla onun bloğundan bir adres mevcut ayarına eklensin, iş bitince kaldır.</p></div>
        <button class="btn sm" data-act="fd-new">${I.plus}<span>Cihaz ekle</span></button></div>`;
    }
    const locs = (f) => (f.loc ? S.profiles.find((p) => p.id === f.loc) : null);
    return `<div class="fav-grid">${S.favDevs.map((f) => {
      const has = favHas(f, a);
      const loc = locs(f);
      return `<div class="fav-card ${has ? 'on' : ''}">
        <button class="fav-main" data-act="fd-use" data-id="${f.id}" title="${has ? 'Bloğu kaldır' : 'Bloğu ekle'}">
          ${favIcon(f, 'fav-ico')}
          <span class="fav-text"><b>${esc(f.name)}</b><small class="mono">${esc(f.ip)}</small>
            <small class="fav-sub">${has ? `<i class="mon-dot c-green"></i>${esc(has.ip)} ekli` : `Eklenecek: <span class="mono">${esc(favMyIp(f, a))}/${favPrefix(f)}</span>`}${loc ? ` · ${esc(loc.name)}` : ''}</small></span></button>
        <button class="icon-btn subtle fav-more" data-act="fd-menu" data-id="${f.id}" title="Seçenekler" aria-label="${esc(f.name)}: seçenekler">${I.more}</button>
      </div>`;
    }).join('')}</div>`;
  }
  function favSectionHtml() {
    const a = favTarget();
    return `<section class="group fav-sec" id="fav-sec"><div class="group-head"><h3>Favori cihazlar</h3>
      <span class="sub">${a ? `Tıkla: cihazın bloğu <b>${esc(a.name)}</b> ayarına eklensin` : 'Cihazın bloğunu tek tıkla ekle'}</span>
      ${S.favDevs.length ? `<button class="btn sm ghost" data-act="fd-new">${I.plus}<span>Ekle</span></button>` : ''}</div>
      ${favRowsHtml()}</section>`;
  }
  const repaintFav = () => { if (S.view === 'devices') paint('#fav-sec', favSectionHtml().replace(/^<section[^>]*>|<\/section>$/g, ''), true); renderSidebar(); };

  // Ekle / düzenle
  const FD_ICONS = ['server', 'router', 'camera', 'printer', 'desktop', 'laptop', 'tv', 'phone', 'factory', 'tool', 'lab', 'ethernet'];
  const FD_COLORS = ['teal', 'blue', 'indigo', 'green', 'orange', 'pink', 'graphite'];
  function favEditSheet(f, pre = {}) {
    const isNew = !f;
    S.fd = f ? { ...f } : { id: '', name: pre.name || '', ip: pre.ip || '', prefix: 24, my: '', loc: '', icon: 'server', color: 'teal' };
    renderFavEdit(isNew);
  }
  function renderFavEdit(isNew) {
    const d = S.fd;
    const a = favTarget();
    const autoMy = d.ip && C.parseIP(d.ip) !== null ? favMyIp({ ...d, my: '' }, a) : '';
    sheet(`<div class="sheet-head"><h2>${isNew ? 'Favori cihaz ekle' : 'Favori cihazı düzenle'}</h2>
        <p>Bu cihaza bağlanman gerektiğinde Vela, onun bloğundan bir adresi mevcut IP ayarına ek adres olarak yazar. Diğer adreslerin olduğu gibi kalır.</p></div>
      <div class="sheet-body fd-form">
        <label class="fld"><span>Cihazın adı</span><input id="fd-name" data-fd="name" value="${esc(d.name)}" placeholder="ör. Hat 3 PLC, Depo NVR" maxlength="40" autocomplete="off"></label>
        <div class="fd-two">
          <label class="fld"><span>Cihazın IP adresi</span><input id="fd-ip" class="mono" data-fd="ip" value="${esc(d.ip)}" placeholder="192.168.35.10" autocomplete="off" spellcheck="false"></label>
          <label class="fld"><span>Alt ağ maskesi</span><input id="fd-mask" class="mono" data-fd="mask" value="${esc(C.maskText(favPrefix(d)))}" placeholder="255.255.255.0" autocomplete="off" spellcheck="false"></label>
        </div>
        <label class="fld"><span>Bu bilgisayarın o bloktaki adresi</span><input id="fd-my" class="mono" data-fd="my" value="${esc(d.my || '')}" placeholder="${autoMy ? `Otomatik: ${esc(autoMy)}` : 'Otomatik'}" autocomplete="off" spellcheck="false"></label>
        <p class="note fd-note">${I.info} Boş bırakırsan birincil adresinin son hanesi kullanılır${a && realIps(a)[0] ? ` (<span class="mono">.${C.parseIP(realIps(a)[0].ip) & 255}</span>)` : ''}. Eklerken çakışma kontrolü yapılır.</p>
        <span class="err" id="fd-err"></span>
        ${S.profiles.some((p) => p.mode === 'static') ? `<div class="pick-title">Hangi konumda?</div>
        <div class="chips">${[['', 'Her yerde'], ...S.profiles.filter((p) => p.mode === 'static').map((p) => [p.id, p.name])].map(([id, n]) => `<button class="chip ${d.loc === id ? 'on' : ''}" data-act="fd-loc" data-id="${esc(id)}">${esc(n)}</button>`).join('')}</div>
        <p class="note">${I.sparkle} Bir konum seçersen, o konumu uygularken bu cihazın bloğu hazır işaretli gelir.</p>` : ''}
        <div class="pick-title">Simge</div>
        <div class="fd-icons">${FD_ICONS.map((k) => `<button class="fd-ic ${d.icon === k ? 'on' : ''}" data-act="fd-icon" data-k="${k}" title="${esc(PI.list[k] ? PI.list[k].t : k)}">${pIcon({ icon: k, color: d.color }, 'fd-pi')}</button>`).join('')}</div>
        <div class="fd-colors">${FD_COLORS.map((c) => `<button class="fd-c ${d.color === c ? 'on' : ''}" data-act="fd-color" data-k="${c}" style="--c:${COLORS[c]}" aria-label="${c}"></button>`).join('')}</div>
      </div>
      <div class="sheet-foot">${isNew ? '' : `<button class="btn ghost danger" data-act="fd-del" data-id="${d.id}">${I.trash}<span>Sil</span></button>`}<span class="grow"></span>
        <button class="btn" data-act="sheet-close">Vazgeç</button>
        <button class="btn primary" data-act="fd-save" data-primary>${I.check}<span>${isNew ? 'Ekle' : 'Kaydet'}</span></button></div>`, { cls: 'narrow', keepScroll: true });
    S.fd.isNew = isNew;
  }
  function fdReadInputs() {
    const v = (id) => (($(id) || {}).value || '').trim();
    S.fd.name = v('#fd-name').slice(0, 40);
    S.fd.ip = v('#fd-ip');
    const p = C.parseSubnet(v('#fd-mask') || '24');
    S.fd.prefix = p === null ? -1 : p;
    S.fd.my = v('#fd-my');
  }
  function fdSave() {
    fdReadInputs();
    const d = S.fd;
    const err = (m) => { const e = $('#fd-err'); if (e) e.textContent = m; };
    if (C.parseIP(d.ip) === null) return err('Cihazın IP adresi geçersiz');
    if (!(d.prefix >= 8 && d.prefix <= 30)) return err('Alt ağ maskesi /8 ile /30 arasında olmalı');
    if (d.my) {
      if (C.parseIP(d.my) === null) return err('Bu bilgisayarın adresi geçersiz');
      if (!C.sameSubnet(d.my, d.ip, d.prefix)) return err('Bu bilgisayarın adresi cihazla aynı blokta olmalı');
      if (d.my === d.ip) return err('Bu bilgisayarın adresi cihazın adresiyle aynı olamaz');
    }
    const f = { id: d.id || uid(), name: d.name || d.ip, ip: d.ip, prefix: d.prefix, my: d.my, loc: d.loc || '', icon: d.icon, color: d.color };
    if (d.id) S.favDevs = S.favDevs.map((x) => (x.id === f.id ? f : x));
    else S.favDevs.push(f);
    saveFavDevs();
    closeSheet();
    repaintFav();
    toast(`“${f.name}” ${d.id ? 'güncellendi' : 'favori cihazlara eklendi'}`, 'ok');
  }

  // Bloğu ekle / kaldır
  function favUseSheet(f, targetIf) {
    const ads = visibleAdapters().filter((a) => a.ipv4);
    if (!ads.length) { toast('Uygulanabilecek bağdaştırıcı yok', 'err'); return; }
    const t0 = favTarget();
    S.fu = { id: f.id, target: targetIf || (t0 && t0.ifIndex) || ads[0].ifIndex };
    renderFavUse();
  }
  function favPlan(f, a) {
    const has = favHas(f, a);
    const now = adapterToConfig(a);
    orderCfg(a, now);
    if (has) {
      const ips = now.ips.filter((x) => x.ip !== has.ip);
      return { remove: true, has, ok: ips.length > 0, cfg: { ...now, ips } };
    }
    const my = favMyIp(f, a);
    const add = { ip: my, prefix: favPrefix(f) };
    if (now.mode === 'dhcp') {
      // DHCP'de ek adres tanımlanamaz: şu anki adres, ağ geçidi ve DNS sabitlenip blok eklenir
      const ips = realIps(a).map((x) => ({ ip: x.ip, prefix: x.prefix }));
      return { add, dhcp: true, ok: true, cfg: { mode: 'static', ips: [...ips, add], gateway: gwOf(a), metric: '', dnsMode: a.dns.length ? 'manual' : 'auto', dns: [...a.dns] } };
    }
    return { add, ok: true, cfg: { ...now, ips: [...now.ips, add] } };
  }
  const orderCfg = (a, cfg) => { const ord = realIps(a).map((x) => x.ip); cfg.ips.sort((x, y) => ord.indexOf(x.ip) - ord.indexOf(y.ip)); return cfg; };
  function renderFavUse() {
    const f = favById(S.fu.id);
    if (!f) return closeSheet();
    const ads = visibleAdapters().filter((a) => a.ipv4);
    const a = adapterById(S.fu.target);
    const plan = a ? favPlan(f, a) : null;
    const after = plan ? plan.cfg.ips.map((x, i) => `<span class="fu-ip ${plan.add && x.ip === plan.add.ip ? 'new' : ''}"><span class="mono">${esc(x.ip)}/${x.prefix}</span>${i === 0 ? '<em>birincil</em>' : ''}</span>`).join('') : '';
    sheet(`<div class="sheet-head center">${favIcon(f, 'qa-emoji')}
        <h2>${plan && plan.remove ? `“${esc(f.name)}” bloğu kaldırılsın mı?` : `“${esc(f.name)}” bloğu eklensin mi?`}</h2>
        <p class="mono">${esc(f.ip)}/${favPrefix(f)}</p></div>
      <div class="sheet-body">
        <div class="pick-title">Hangi bağdaştırıcıya?</div>
        <div class="pick-list">${ads.map((x) => `
          <button class="pick ${x.ifIndex === S.fu.target ? 'on' : ''}" data-act="fu-pick" data-if="${x.ifIndex}">
            <span class="sb-ico k-${kindOf(x)}">${I[kindOf(x)]}<i class="dot ${statusOf(x).c}"></i></span>
            <span class="pick-text"><b>${esc(x.name)}</b><small class="mono">${esc(realIps(x).map((y) => y.ip).join(', ') || statusOf(x).t)}</small></span>
            <span class="radio"></span></button>`).join('')}</div>
        ${plan ? `<div class="pick-title">Uygulandıktan sonra adreslerin</div><div class="fu-ips">${after || '<span class="soft">Adres kalmıyor</span>'}</div>
          ${plan.dhcp ? `<div class="banner warn">${I.info}<span>Bu kart adresini otomatik (DHCP) alıyor. Ek adres tanımlamak için şu anki adresi sabit olarak korunur, sonra ${esc(plan.add.ip)} eklenir. Geri dönmek için Vela'da “Otomatik (DHCP)” konumunu uygula.</span></div>` : ''}
          ${plan.remove && !plan.ok ? `<div class="banner err">${I.alert}<span>Bu kartta yalnızca bu adres var; kaldırılamaz. Önce bir konum uygula.</span></div>` : ''}` : ''}
      </div>
      <div class="sheet-foot"><button class="btn" data-act="sheet-close">Vazgeç</button>
        <button class="btn ${plan && plan.remove ? 'danger' : 'primary'}" data-act="fu-go" data-primary ${plan && plan.ok ? '' : 'disabled'}>${plan && plan.remove ? I.minus : I.plus}<span>${plan && plan.remove ? 'Bloğu kaldır' : 'Bloğu ekle'}</span></button></div>`, { cls: 'narrow', keepScroll: true });
  }
  async function favUseGo() {
    const f = favById(S.fu.id);
    const a = adapterById(S.fu.target);
    if (!f || !a) return;
    const plan = favPlan(f, a);
    if (!plan.ok) return;
    S.settings.favDevAdapter = a.name; saveSettings();
    const ok = await applyFlow(a, plan.cfg, plan.remove ? `${f.name} bloğu kaldırıldı` : `${f.name} bloğu eklendi`);
    if (ok) { f.lastUsed = Date.now(); saveFavDevs(); }
    repaintFav();
  }

  // Konum uygularken eklenecek cihaz blokları
  function qaDevsHtml(p) {
    if (!p || p.mode !== 'static' || !S.favDevs.length) return '';
    const sel = S.qa.devs || (S.qa.devs = S.favDevs.filter((f) => f.loc === p.id).map((f) => f.id));
    const list = [...S.favDevs].sort((x, y) => (y.loc === p.id) - (x.loc === p.id));
    return `<div class="pick-title">Cihaz bloklarını da ekle</div>
      <div class="qa-devs">${list.map((f) => `<button class="qa-dev ${sel.includes(f.id) ? 'on' : ''}" data-act="qa-dev" data-id="${f.id}">
        ${favIcon(f, 'fav-ico sm')}<span class="pick-text"><b>${esc(f.name)}</b><small class="mono">${esc(f.ip)} → ${esc(favMyIp(f, adapterById(S.qa.target)))}</small></span><span class="cbox">${I.check}</span></button>`).join('')}</div>`;
  }
  function qaWithDevs(p, cfg, a) {
    if (p.mode !== 'static' || !S.qa.devs || !S.qa.devs.length) return cfg;
    const ips = [...cfg.ips];
    // Konumun birincil adresi taban alınır: son hane ondan gelsin
    const tmp = { ...a, ips: ips.map((x) => ({ ...x })) };
    for (const id of S.qa.devs) {
      const f = favById(id);
      if (!f) continue;
      if (ips.some((x) => C.sameSubnet(x.ip, f.ip, Math.min(x.prefix, favPrefix(f))))) continue;
      ips.push({ ip: favMyIp(f, tmp), prefix: favPrefix(f) });
    }
    return { ...cfg, ips };
  }

  Object.assign(newActions3, {
    'ip-primary': (el) => {
      const ctx = el.dataset.ctx;
      const d = getDraft(ctx);
      const i = Number(el.dataset.i);
      if (!d || !(i > 0) || !d.ips[i]) return;
      const [r] = d.ips.splice(i, 1);
      d.ips.unshift(r);
      rerenderParts(ctx, ['ip']);
      toast(`${r.ip || 'Adres'} birincil yapıldı · uygulamayı unutma`, 'info');
    },
    'scan-net': (el) => scanNetMenu(el),
    'fd-new': () => favEditSheet(null),
    'fd-menu': (el) => {
      const f = favById(el.dataset.id);
      if (!f) return;
      openMenu(el, [
        { icon: I.edit, label: 'Düzenle', run: () => favEditSheet(f) },
        { icon: I.activity, label: 'Ping at', sub: f.ip, run: () => { S.tools.pingHost = f.ip; setView('tools'); doPing(); } },
        { icon: I.globe, label: 'Paneli aç', sub: 'Vela içinde', run: () => openPanel(`http://${f.ip}`) },
        { icon: I.copy, label: 'IP adresini kopyala', run: () => copyText(f.ip, `Kopyalandı: ${f.ip}`) },
        '-',
        { icon: I.trash, label: 'Sil', danger: true, run: () => newActions3['fd-del']({ dataset: { id: f.id } }) },
      ]);
    },
    'fd-use': (el) => { const f = favById(el.dataset.id); if (f) favUseSheet(f); $('#app').classList.remove('drawer'); },
    'fu-pick': (el) => { S.fu.target = Number(el.dataset.if); renderFavUse(); },
    'fu-go': () => favUseGo(),
    'fd-loc': (el) => { fdReadInputs(); S.fd.loc = el.dataset.id; renderFavEdit(S.fd.isNew); },
    'fd-icon': (el) => { fdReadInputs(); S.fd.icon = el.dataset.k; renderFavEdit(S.fd.isNew); },
    'fd-color': (el) => { fdReadInputs(); S.fd.color = el.dataset.k; renderFavEdit(S.fd.isNew); },
    'fd-save': () => fdSave(),
    'fd-del': async (el) => {
      const f = favById(el.dataset.id);
      if (!f) return;
      const go = await confirmSheet({ title: `“${f.name}” silinsin mi?`, text: 'Yalnızca favori kaydı silinir; bilgisayarındaki IP ayarı değişmez.', ok: 'Sil', danger: true, icon: I.trash });
      if (!go) return;
      S.favDevs = S.favDevs.filter((x) => x.id !== f.id);
      saveFavDevs();
      repaintFav();
    },
    'qa-dev': (el) => {
      const id = el.dataset.id;
      const s = S.qa.devs || (S.qa.devs = []);
      const i = s.indexOf(id);
      if (i >= 0) s.splice(i, 1); else s.push(id);
      renderQuickApply();
    },
  });

  // ---- Kayıtlı ağlar (yeni görünüm): bağlı ağ kartı, süzgeç sayaçları, menzile göre gruplu liste
  const wfNear = () => {
    const m = new Map();
    for (const n of S.wsig.nets || []) { const k = looseSsid(n.ssid); if (!k) continue; const o = m.get(k); if (!o || n.signal > o.signal) m.set(k, n); }
    return m;
  };
  const wfSeen = (ssid) => {
    const aps = (S.wifiSeen && S.wifiSeen.aps) || {};
    const k = looseSsid(ssid);
    let l = 0;
    for (const b in aps) if (looseSsid(aps[b].s) === k && aps[b].l > l) l = aps[b].l;
    return l;
  };
  const wfAuto = (n) => S.profiles.find((p) => p.autoSsid && looseSsid(p.autoSsid) === looseSsid(n.ssid));
  const wfTone = (n) => (n.enterprise ? 'indigo' : isInsecure(n.auth) ? 'orange' : /sae|wpa3/i.test(n.auth) ? 'green' : 'blue');
  const wfBars = (sig) => {
    const n = sig >= 75 ? 4 : sig >= 55 ? 3 : sig >= 35 ? 2 : 1;
    return `<span class="wf-bars q${n}" title="%${sig}" aria-label="Sinyal %${sig}">${[1, 2, 3, 4].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;
  };
  const wfGlyph = (n) => `<svg viewBox="0 0 48 40" aria-hidden="true">
      <path class="a3 ${n >= 3 ? 'on' : ''}" d="M4.6 15.4a27.5 27.5 0 0 1 38.8 0"/><path class="a2 ${n >= 2 ? 'on' : ''}" d="M10.8 21.6a18.7 18.7 0 0 1 26.4 0"/>
      <path class="a1 ${n >= 1 ? 'on' : ''}" d="M17 27.8a9.9 9.9 0 0 1 14 0"/><circle class="d ${n >= 1 ? 'on' : ''}" cx="24" cy="34" r="3.3"/></svg>`;

  function wfPassHtml(n, big = false) {
    if (!n) return '';
    const shown = S.wifi.shown[n.name];
    const nm = esc(n.name);
    if (n.key) {
      return `<div class="wf-pw ${big ? 'big' : ''}">
        ${big ? '<span class="wf-pw-l">Şifre</span>' : ''}<b class="mono ${shown ? '' : 'masked'}">${shown ? esc(n.key) : '••••••••'}</b>
        <button class="icon-btn subtle" data-act="wifi-eye" data-name="${nm}" title="${shown ? 'Gizle' : 'Göster'}">${shown ? I.eyeOff : I.eye}</button>
        <button class="icon-btn subtle" data-act="wifi-copy" data-name="${nm}" title="Şifreyi kopyala">${I.copy}</button></div>`;
    }
    if (isInsecure(n.auth)) return big ? '<div class="wf-pw big none"><span class="wf-pw-l">Şifre</span><b>Şifre yok</b></div>' : '';
    if (n.enterprise) return big ? '<div class="wf-pw big none"><span class="wf-pw-l">Şifre</span><b>Kurumsal giriş</b></div>' : '';
    return big ? `<div class="wf-pw big none"><span class="wf-pw-l">Şifre</span><b>${I.lock}<span>Yönetici izni gerekli</span></b></div>` : '';
  }

  function wfHeroHtml() {
    const c = S.wsig.cur;
    if (!c) return '<div class="wf-hero wait"><span class="spinner"></span></div>';
    if (!c.connected) {
      const near = wfNear();
      const k = (S.wifi.list || []).filter((n) => near.has(looseSsid(n.ssid))).length;
      return `<div class="wf-hero off"><div class="wf-glyph">${wfGlyph(0)}</div>
        <div class="wf-hm"><small>Wi-Fi</small><h2>Bağlı değilsin</h2><p>${S.wsig.nets ? (k ? `${k} kayıtlı ağ şu an menzilde` : 'Menzilde kayıtlı ağ görünmüyor') : 'Çevredeki ağlara bakılıyor…'}</p></div></div>`;
    }
    const q = qualOf(c.rssi);
    const n = (S.wifi.list || []).find((x) => looseSsid(x.ssid) === looseSsid(c.ssid));
    const auto = n && wfAuto(n);
    const ins = isInsecure(c.auth) || /wep/i.test(c.cipher);
    const chip = (t, cls = '') => `<span class="wf-chip ${cls}">${t}</span>`;
    return `<div class="wf-hero c-${q.c}">
      <div class="wf-glyph q${q.n}">${wfGlyph(Math.min(3, q.n))}</div>
      <div class="wf-hm">
        <small><span class="wf-live"></span>Bağlı olduğun ağ</small>
        <h2 title="${esc(c.ssid)}">${esc(c.ssid)}</h2>
        <div class="wf-chips">${chip(`<b>${q.t}</b> · <span class="mono">${c.rssi} dBm</span>`, `q c-${q.c}`)}${c.band ? chip(esc(c.band)) : ''}${c.channel ? chip(`Kanal ${c.channel}`) : ''}${chip(esc(genOf(c.radio)))}${chip(esc(authLabel(c.auth, c.cipher)), ins ? 'bad' : '')}</div>
      </div>
      <div class="wf-side">
        ${wfPassHtml(n, true)}
        <div class="wf-btns">
          ${n && (n.key || isInsecure(n.auth)) ? `<button class="btn" data-act="wifi-qr" data-name="${esc(n.name)}">${I.qr}<span>QR ile paylaş</span></button>` : ''}
          ${n ? `<button class="btn ${auto ? 'set' : ''}" data-act="wifi-auto" data-name="${esc(n.name)}">${I.bolt}<span>${auto ? esc(auto.name) : 'Otomatik profil'}</span>${I.chevronDown}</button>` : ''}
          <button class="btn icon" data-act="wf-tab" data-v="signal" title="Sinyal ve kanal ayrıntıları" aria-label="Sinyal ve kanal ayrıntıları">${I.signal}</button>
        </div>
      </div>
    </div>`;
  }

  function wfStatsHtml() {
    const list = S.wifi.list || [];
    const near = wfNear();
    const has = !!S.wsig.nets;
    const cnt = { all: list.length, near: has ? list.filter((n) => near.has(looseSsid(n.ssid))).length : '…', auto: list.filter(wfAuto).length, open: list.filter((n) => isInsecure(n.auth)).length };
    const f = S.wifi.f || 'all';
    const t = (k, ico, label, tone) => `<button class="wf-stat t-${tone} ${f === k ? 'on' : ''}" data-act="wf-filter" data-f="${k}" aria-pressed="${f === k}">
      <span class="wf-si">${ico}</span><span class="wf-st"><b class="mono">${cnt[k]}</b><small>${label}</small></span></button>`;
    return t('all', I.wifi, 'Kayıtlı ağ', 'blue') + t('near', I.radar, 'Şu an menzilde', 'teal') + t('auto', I.bolt, 'Otomatik profilli', 'purple') + t('open', I.alert, 'Şifresiz', 'orange');
  }

  function wfRow(n, near) {
    const cur = looseSsid(S.ssid);
    const on = cur && looseSsid(n.ssid) === cur;
    const auto = wfAuto(n);
    const nb = near.get(looseSsid(n.ssid));
    const tone = wfTone(n);
    const seen = !nb && wfSeen(n.ssid);
    const nm = esc(n.name);
    const hasQr = n.key || isInsecure(n.auth);
    return `<div class="wf-row ${on ? 'on' : ''}">
      <span class="wf-ico t-${on ? 'on' : tone}">${I.wifi}${!on && tone !== 'orange' ? `<i class="wf-lock">${I.lock}</i>` : ''}</span>
      <div class="wf-m"><b><span class="wf-name">${nm}</span>${on ? '<em class="wf-on">Bağlı</em>' : ''}</b>
        <small><span class="t-${tone}">${esc(secLabel(n))}</span>${seen ? `<span class="dotsep">·</span><span>Son görülme: ${esc(relTime(seen))}</span>` : ''}${nb && !on ? `<span class="dotsep">·</span><span>Kanal ${nb.channel}</span>` : ''}</small></div>
      ${auto ? `<button class="auto-chip set" data-act="wifi-auto" data-name="${nm}" title="Otomatik profil">${I.bolt}<span>${esc(auto.name)}</span></button>` : ''}
      <div class="wf-acts">
        ${wfPassHtml(n)}
        ${hasQr ? `<button class="icon-btn subtle" data-act="wifi-qr" data-name="${nm}" title="QR kod ile paylaş">${I.qr}</button>` : ''}
        ${auto ? '' : `<button class="icon-btn subtle" data-act="wifi-auto" data-name="${nm}" title="Otomatik profil ekle">${I.bolt}</button>`}
      </div>
      ${nb ? wfBars(nb.signal) : '<span class="wf-bars none" aria-hidden="true"></span>'}
    </div>`;
  }

  function wifiListHtml() {
    const W = S.wifi;
    const q = lower(W.q).trim();
    const f = W.f || 'all';
    const near = wfNear();
    const cur = looseSsid(S.ssid);
    let list = (W.list || []).filter((n) => !q || lower(n.name).includes(q));
    if (f === 'near') list = list.filter((n) => near.has(looseSsid(n.ssid)));
    else if (f === 'auto') list = list.filter(wfAuto);
    else if (f === 'open') list = list.filter((n) => isInsecure(n.auth));
    const sig = (n) => (near.get(looseSsid(n.ssid)) || { signal: -1 }).signal;
    list.sort((a, b) => ((looseSsid(b.ssid) === cur) - (looseSsid(a.ssid) === cur)) || (sig(b) - sig(a)) || (wfSeen(b.ssid) - wfSeen(a.ssid)) || a.name.localeCompare(b.name, 'tr'));
    if (!list.length) {
      const msg = q ? 'Eşleşen ağ yok.' : f === 'near' ? (S.wsig.nets ? 'Kayıtlı ağlarından hiçbiri şu an menzilde değil.' : 'Çevredeki ağlara bakılıyor…') : f === 'auto' ? 'Henüz hiçbir ağa otomatik profil bağlanmadı. Bir ağın yanındaki şimşeğe tıkla.' : f === 'open' ? 'Şifresiz kayıtlı ağ yok. Harika.' : 'Kayıtlı Wi-Fi ağı yok.';
      return `<div class="card wf-empty"><p class="empty-mini">${msg}</p></div>`;
    }
    const block = (title, sub, arr) => (arr.length ? `<div class="wf-group"><div class="wf-gh"><b>${title}</b><span>${sub}</span></div><div class="card list wf-list">${arr.map((n) => wfRow(n, near)).join('')}</div></div>` : '');
    if (f !== 'all' || q) return block(f === 'near' ? 'Menzilde' : f === 'auto' ? 'Otomatik profilli' : f === 'open' ? 'Şifresiz ağlar' : 'Sonuçlar', `${list.length} ağ`, list);
    const inR = list.filter((n) => near.has(looseSsid(n.ssid)) || looseSsid(n.ssid) === cur);
    const rest = list.filter((n) => !inR.includes(n));
    return block('Menzilde', `${inR.length} ağ`, inR) + block(inR.length ? 'Diğer kayıtlı ağlar' : 'Kayıtlı ağlar', `${rest.length} ağ`, rest);
  }

  function wfPaint() {
    if (S.view !== 'wifi' || S.wifi.tab !== 'saved') return;
    paint('#wf-hero', wfHeroHtml());
    paint('#wf-stats', wfStatsHtml());
    paint('#wifi-list', wifiListHtml());
  }
  function wfWarm() {
    pollSignal();
    if (!S.wsig.nets) loadNets(false);
  }

  function viewWifiSaved(head, tabs) {
    const W = S.wifi;
    if (!W.list) return `${head}${tabs}<div class="wf-hero wait"><span class="spinner"></span></div><div class="card list"><div class="sb-skel"></div><div class="sb-skel"></div><div class="sb-skel"></div></div>`;
    return `${head}${tabs}
      <div id="wf-hero">${wfHeroHtml()}</div>
      ${W.admin ? '' : `<div class="banner warn">${I.lock}<span>Şifreleri görmek için yönetici izni gerekli. <button class="link" data-act="relaunch-admin">Yönetici olarak başlat</button></span></div>`}
      <div class="wf-stats" id="wf-stats">${wfStatsHtml()}</div>
      <div class="wf-tools"><label class="search-in">${I.search}<input id="wifi-q" value="${esc(W.q)}" placeholder="Kayıtlı ağlarda ara" spellcheck="false"></label></div>
      <div id="wifi-list">${wifiListHtml()}</div>
      <p class="note wf-note">${I.bolt}<span><b>Otomatik profil:</b> Bir ağa profil bağla. O ağa her bağlandığında profil kendiliğinden uygulanır, başka bir ağa geçince ayarlar DHCP'ye döner.</span></p>`;
  }

  Object.assign(newActions3, {
    'wf-filter': (el) => { const f = el.dataset.f; S.wifi.f = S.wifi.f === f ? 'all' : f; paint('#wf-stats', wfStatsHtml()); paint('#wifi-list', wifiListHtml()); },
    'wf-tab': (el) => { const b = $(`.wifi-tabs [data-val="${el.dataset.v}"]`); if (b) b.click(); },
  });

  // ============================================================ Ping İzleyici
  // Birden fazla cihaza kesintisiz ping. Ölçüm ana süreçte (pingmon.js) yapılır; burada geçmiş,
  // kesinti takibi, ses ve görünüm tutulur. Sayfa değişse de izleme sürer.
  const PM_HIST = 600;
  const PM_MAX = 64;
  const PMI = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" fill="currentColor"/></svg>',
    stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="6.5" width="11" height="11" rx="2.2" fill="currentColor"/></svg>',
    sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg>',
    mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="m22 9-6 6M16 9l6 6"/></svg>',
    ear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4.5" height="6" rx="1.6"/><rect x="16.5" y="14" width="4.5" height="6" rx="1.6"/></svg>',
    grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.8"/></svg>',
    rows: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><path d="M4 6.5h16M4 12h16M4 17.5h16"/></svg>',
  };

  // ---- kayıtlı durum
  function pmLoad(st) {
    const raw = st && st.pingmon && typeof st.pingmon === 'object' ? st.pingmon : {};
    const ok = (t) => t && typeof t.host === 'string' && /^[A-Za-z0-9.\-:%_]{1,253}$/.test(t.host);
    S.pm.targets = (Array.isArray(raw.targets) ? raw.targets : []).filter(ok).slice(0, PM_MAX).map((t) => ({ id: t.id || uid(), host: t.host, name: String(t.name || '').slice(0, 40) }));
    S.pm.lists = (Array.isArray(raw.lists) ? raw.lists : []).filter((l) => l && l.name && Array.isArray(l.targets)).map((l) => ({ id: l.id || uid(), name: String(l.name).slice(0, 40), targets: l.targets.filter(ok).slice(0, PM_MAX) }));
    for (const k of ['interval', 'timeout', 'downAfter']) if (Number(raw[k])) S.pm[k] = Number(raw[k]);
    S.pm.sound = !!raw.sound;
    S.pm.notify = raw.notify !== false;
    S.pm.mode = raw.mode === 'board' ? 'board' : 'list';
  }
  function pmSave() {
    const P = S.pm;
    api.storeSet('pingmon', { targets: P.targets.map(({ id, host, name }) => ({ id, host, name })), lists: P.lists, interval: P.interval, timeout: P.timeout, downAfter: P.downAfter, sound: P.sound, notify: P.notify, mode: P.mode });
  }

  // ---- hedef ayrıştırma: "192.168.35.10-20", "10.0.0.0/28", "plc.local", "192.168.1.5  PLC 3" (Excel'den)
  function pmParse(text) {
    const out = [];
    let pre = '';
    const isHost = (t) => (/^[A-Za-z0-9-]{1,63}(\.[A-Za-z0-9-]{1,63})+$/.test(t) && /[A-Za-z]/.test(t)) || /^localhost$/i.test(t);
    for (const line of String(text || '').split(/[\r\n;,]+/)) {
      let cur = null;
      const flush = () => { if (cur) { cur.name = cur.name.replace(/^[=:\-–]+\s*/, '').trim().slice(0, 40); out.push(cur); cur = null; } };
      for (const tok of line.trim().split(/\s+/)) {
        if (!tok) continue;
        let m;
        if ((m = /^(\d+\.\d+\.\d+\.)(\d+)-(?:\d+\.\d+\.\d+\.)?(\d+)$/.exec(tok))) {
          flush();
          const lo = Number(m[2]), hi = Number(m[3]);
          if (hi <= 255 && hi >= lo) for (let i = lo; i <= hi && out.length < 256; i++) out.push({ host: m[1] + i, name: '' });
          continue;
        }
        if ((m = /^(\d+\.\d+\.\d+\.\d+)\/(\d+)$/.exec(tok)) && C.parseIP(m[1]) !== null && Number(m[2]) >= 22 && Number(m[2]) <= 32) {
          flush();
          const inf = C.info(m[1], Number(m[2]));
          const lo = C.parseIP(inf.first), hi = C.parseIP(inf.last);
          for (let i = lo; i <= hi && out.length < 256; i++) out.push({ host: C.toIP(i), name: '' });
          continue;
        }
        if (C.parseIP(tok) !== null || isHost(tok)) { flush(); cur = { host: tok, name: pre }; pre = ''; continue; }
        if (cur) cur.name += (cur.name ? ' ' : '') + tok;
        else pre += (pre ? ' ' : '') + tok;
      }
      flush();
      pre = '';
    }
    return out;
  }

  function pmAdd(items, quiet = false) {
    const P = S.pm;
    const have = new Set(P.targets.map((t) => lower(t.host)));
    let added = 0, skipped = 0;
    for (const it of items) {
      if (have.has(lower(it.host))) { skipped++; continue; }
      if (P.targets.length >= PM_MAX) { skipped++; continue; }
      P.targets.push({ id: uid(), host: it.host, name: it.name || '' });
      have.add(lower(it.host));
      added++;
    }
    if (!added) { if (!quiet) toast(skipped ? 'Bu hedefler zaten listede' : 'Geçerli bir IP adresi, aralık ya da ad yaz', 'info'); return 0; }
    if (P.targets.length >= PM_MAX && skipped) toast(`En fazla ${PM_MAX} hedef izlenebilir`, 'info');
    pmSave();
    if (P.on) pmEngine(); else pmStart();
    if (S.view === 'pingmon') renderView();
    renderSidebar();
    return added;
  }

  // ---- ölçüm motoru
  function pmEngine() {
    const P = S.pm;
    P.g = (P.g || 0) + 1;
    if (!P.targets.length) { api.pmStop(); return; }
    api.pmStart({ g: P.g, targets: P.targets.map((t) => t.host), interval: P.interval, timeout: P.timeout });
    P.order = P.targets.map((t) => t.id);
  }
  function pmStart() {
    const P = S.pm;
    if (!P.targets.length) return;
    P.on = true;
    if (!P.t0) P.t0 = Date.now();
    P.paused = 0;
    pmEngine();
    pmAudio();
    if (S.view === 'pingmon') renderView();
    renderSidebar();
  }
  function pmStop() {
    const P = S.pm;
    P.on = false;
    P.g = (P.g || 0) + 1;
    api.pmStop();
    for (const t of P.targets) { const d = P.data[t.id]; if (d) d.miss = 0; }
    if (S.view === 'pingmon') renderView();
    renderSidebar();
  }
  function pmReset() {
    const P = S.pm;
    P.data = {};
    P.ev = [];
    P.t0 = P.on ? Date.now() : 0;
    if (S.view === 'pingmon') renderView();
    renderSidebar();
  }
  const pmD = (id) => S.pm.data[id] || (S.pm.data[id] = { h: [], sent: 0, recv: 0, sum: 0, min: Infinity, max: 0, miss: 0, st: 'wait', outs: 0, outMs: 0, since: 0, last: null, err: false });

  function onPmTick(m) {
    const P = S.pm;
    if (!P.on || m.g !== P.g) return;
    const now = m.t;
    // Motorun ilk turu ısınmadır: ilk paket ARP/JIT yüzünden düşebilir, kayıp sayma
    if (P.gt !== m.g) { P.gt = m.g; P.warm = true; } else P.warm = false;
    const changes = [];
    (P.order || []).forEach((id, i) => {
      const tg = P.targets.find((x) => x.id === id);
      if (!tg) return;
      const d = pmD(id);
      const v = Number(m.v[i]);
      if (P.warm && v === -1) return;
      d.sent++;
      d.h.push(v);
      if (d.h.length > PM_HIST) d.h.shift();
      d.err = v === -2;
      if (v >= 0) {
        d.recv++; d.sum += v; d.min = Math.min(d.min, v); d.max = Math.max(d.max, v); d.last = v; d.miss = 0;
        if (d.st === 'down') { const dur = now - d.since; d.outs++; d.outMs += dur; P.ev.unshift({ t: now, id, k: 'up', dur }); changes.push([tg, 'up', dur]); }
        if (d.st !== 'up') d.since = now;
        d.st = 'up';
      } else {
        d.miss++;
        d.last = null;
        if (d.st !== 'down' && d.miss >= P.downAfter) {
          d.since = now - (d.miss - 1) * P.interval;
          if (d.st === 'up' || d.recv) { P.ev.unshift({ t: now, id, k: 'down' }); changes.push([tg, 'down']); }
          d.st = 'down';
        } else if (d.st === 'wait' && d.miss >= P.downAfter) d.st = 'down';
      }
    });
    if (P.ev.length > 500) P.ev.length = 500;
    pmSound();
    if (changes.length && P.notify && (S.view !== 'pingmon' || !document.hasFocus())) {
      const downs = changes.filter((c) => c[1] === 'down');
      const ups = changes.filter((c) => c[1] === 'up');
      if (downs.length) notify(downs.length > 1 ? `${downs.length} cihaz yanıt vermiyor` : `${pmName(downs[0][0])} yanıt vermiyor`, downs.map((c) => c[0].host).join(', '), { view: 'pingmon', kind: 'warn' });
      if (ups.length) notify(ups.length > 1 ? `${ups.length} cihaz geri geldi` : `${pmName(ups[0][0])} geri geldi`, ups.map((c) => `${c[0].host} · ${fmtDur(c[2])} kesinti`).join(', '), { view: 'pingmon', kind: 'ok' });
    }
    pmPaintLive(changes.length > 0);
  }
  const pmName = (t) => t.name || t.host;

  // ---- ses: her yanıtta kısa "bip" (yüksek ton = hızlı), kayıpta alçak çift ton
  let pmCtx = null;
  function pmAudio() {
    if (!S.pm.sound) return null;
    try { if (!pmCtx) pmCtx = new AudioContext(); if (pmCtx.state === 'suspended') pmCtx.resume(); } catch (_) { pmCtx = null; }
    return pmCtx;
  }
  function pmTone(freq, dur = 0.05, at = 0, vol = 0.08, type = 'sine') {
    const ctx = pmAudio();
    if (!ctx) return;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  function pmSound() {
    const P = S.pm;
    if (!P.sound) return;
    const ids = P.listen && P.data[P.listen] ? [P.listen] : P.targets.map((t) => t.id);
    let lost = 0, worst = 0, any = 0;
    for (const id of ids) {
      const d = P.data[id];
      if (!d || !d.h.length) continue;
      const v = d.h[d.h.length - 1];
      any++;
      if (v < 0) lost++; else worst = Math.max(worst, v);
    }
    if (!any) return;
    if (lost) { pmTone(220, 0.09, 0, 0.1, 'triangle'); pmTone(185, 0.12, 0.11, 0.1, 'triangle'); return; }
    const f = 1250 - Math.min(1, Math.log10(worst + 1) / Math.log10(400)) * 700;
    pmTone(f, 0.045);
  }

  // ---- hesaplar
  const pmMsCls = (v) => (v == null ? '' : v < 30 ? 'g' : v < 120 ? 'o' : 'r');
  function pmStats(id) {
    const d = S.pm.data[id];
    if (!d || !d.sent) return { loss: null, avg: null, min: null, max: null, last: null, st: 'wait', outs: 0, outMs: 0, jit: null };
    const ok = d.h.filter((v) => v >= 0);
    let jit = null;
    if (ok.length > 2) { let s = 0; for (let i = 1; i < ok.length; i++) s += Math.abs(ok[i] - ok[i - 1]); jit = s / (ok.length - 1); }
    const outMs = d.outMs + (d.st === 'down' ? Date.now() - d.since : 0);
    return { loss: ((d.sent - d.recv) / d.sent) * 100, avg: d.recv ? d.sum / d.recv : null, min: d.recv ? d.min : null, max: d.recv ? d.max : null, last: d.last, st: d.err && d.st !== 'up' ? 'err' : d.st, outs: d.outs + (d.st === 'down' && d.recv ? 1 : 0), outMs, jit, since: d.since };
  }
  function pmSummary() {
    const P = S.pm;
    let up = 0, down = 0, wait = 0, sum = 0, n = 0, sent = 0, recv = 0;
    for (const t of P.targets) {
      const d = P.data[t.id];
      const st = d ? d.st : 'wait';
      if (st === 'up') up++; else if (st === 'down') down++; else wait++;
      if (d) { sent += d.sent; recv += d.recv; if (d.last != null) { sum += d.last; n++; } }
    }
    return { up, down, wait, total: P.targets.length, avg: n ? sum / n : null, loss: sent ? ((sent - recv) / sent) * 100 : null };
  }
  const fmtMs = (v) => (v == null ? '—' : v < 1 ? '<1' : v < 10 ? (Math.round(v * 10) / 10).toString().replace('.', ',') : String(Math.round(v)));
  const fmtPct = (v) => (v == null ? '—' : v === 0 ? '%0' : v < 0.1 ? '%<0,1' : `%${(Math.round(v * 10) / 10).toString().replace('.', ',')}`);
  function fmtClock(ms) {
    const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    return `${h ? `${h}:` : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(x).padStart(2, '0')}`;
  }

  // ---- şerit çizimi (en yeni sağda)
  function pmDraw(cv, id) {
    if (!cv) return;
    const d = S.pm.data[id];
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const x = cv.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    x.clearRect(0, 0, w, h);
    const bw = 3, gap = 1.5, step = bw + gap;
    const n = Math.floor(w / step);
    const dark = matchMedia('(prefers-color-scheme: dark)').matches || document.documentElement.dataset.theme === 'dark';
    x.fillStyle = dark ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.045)';
    for (let i = 0; i < n; i++) x.fillRect(w - (i + 1) * step + gap, h - 2, bw, 2);
    if (!d || !d.h.length) return;
    const hs = d.h.slice(-n);
    const L = Math.log10(1000);
    for (let i = 0; i < hs.length; i++) {
      const v = hs[hs.length - 1 - i];
      const px = w - (i + 1) * step + gap;
      if (v < 0) {
        x.fillStyle = '#FF453A';
        x.globalAlpha = 0.9;
        x.fillRect(px, 0, bw, h);
        x.globalAlpha = 1;
        continue;
      }
      const k = Math.max(0.14, Math.min(1, Math.log10(v + 2) / L));
      const bh = Math.max(3, k * (h - 1));
      x.fillStyle = v < 30 ? '#30D158' : v < 120 ? '#FF9F0A' : '#FF6B3A';
      x.globalAlpha = 0.35 + 0.65 * Math.max(0, 1 - i / n);
      x.beginPath();
      if (x.roundRect) x.roundRect(px, h - bh, bw, bh, 1.2); else x.rect(px, h - bh, bw, bh);
      x.fill();
    }
    x.globalAlpha = 1;
  }

  // ---- görünüm
  const PM_ST = { up: ['Yanıt veriyor', 'g'], down: ['Yanıt yok', 'r'], wait: ['Bekleniyor', 'n'], err: ['Ad çözülemedi', 'r'], off: ['Durduruldu', 'n'] };
  function pmStateOf(id) {
    if (!S.pm.on) return S.pm.data[id] && S.pm.data[id].sent ? 'off' : 'wait';
    return pmStats(id).st;
  }

  function pmSumHtml() {
    const P = S.pm;
    const s = pmSummary();
    const el = P.on && P.t0 ? Date.now() - P.t0 : 0;
    let tone = 'idle', head = 'İzleme durduruldu', sub = P.targets.length ? 'Başlat\'a bas, tüm hedeflere aynı anda ping atılsın.' : 'Önce izlenecek cihazları ekle.';
    if (P.on) {
      if (s.down) { tone = 'bad'; head = s.down === 1 ? `${pmName(P.targets.find((t) => pmStats(t.id).st === 'down' || pmStats(t.id).st === 'err') || { host: '' })} yanıt vermiyor` : `${s.down} cihaz yanıt vermiyor`; sub = `${s.up} / ${s.total} cihaz ayakta`; }
      else if (s.wait && !s.up) { tone = 'idle'; head = 'Başlıyor…'; sub = `${s.total} hedefe ping atılıyor`; }
      else { tone = 'ok'; head = s.wait ? `${s.up} cihaz ayakta` : s.total === 1 ? 'Cihaz ayakta' : `Hepsi ayakta`; sub = `${s.total} cihaz · her ${fmtSec(P.interval)} bir ping`; }
    }
    const m = (k, v, cls = '') => `<div class="pm-met ${cls}"><span>${k}</span><b class="mono">${v}</b></div>`;
    return `<div class="pm-sum t-${tone} ${P.on ? 'live' : ''}">
      <div class="pm-pulse" aria-hidden="true"><i></i><i></i><span>${tone === 'bad' ? I.alert : tone === 'ok' ? I.check : I.activity}</span></div>
      <div class="pm-head"><b>${esc(head)}</b><small>${esc(sub)}</small></div>
      <div class="pm-mets">
        ${m('Ayakta', `${s.up}<em>/${s.total}</em>`, 'g')}
        ${m('Yanıt yok', s.down, s.down ? 'r' : '')}
        ${m('Ort. gecikme', s.avg == null ? '—' : `${fmtMs(s.avg)}<em> ms</em>`)}
        ${m('Kayıp', fmtPct(s.loss), s.loss > 1 ? 'o' : '')}
        ${m('Süre', P.on ? fmtClock(el) : '—')}
      </div>
    </div>`;
  }
  const fmtSec = (ms) => (ms < 1000 ? `${(ms / 1000).toString().replace('.', ',')} sn'de` : `${ms / 1000} sn'de`);

  function pmRowHtml(t) {
    const st = pmStateOf(t.id);
    const s = pmStats(t.id);
    const listen = S.pm.listen === t.id;
    return `<div class="pm-row s-${st}" id="pmr-${t.id}" data-id="${t.id}">
      <span class="pm-dot"></span>
      <button class="pm-id" data-act="pm-menu" data-id="${t.id}" title="Seçenekler"><b>${esc(t.name || t.host)}</b><small class="mono">${t.name ? esc(t.host) : esc(PM_ST[st][0])}</small></button>
      <div class="pm-ms ${pmMsCls(s.last)}"><b class="mono">${st === 'down' || st === 'err' ? '—' : fmtMs(s.last)}</b><small>${st === 'down' ? pmDownFor(s) : 'ms'}</small></div>
      <canvas class="pm-strip" aria-hidden="true"></canvas>
      <div class="pm-cols mono"><span class="${s.loss > 1 ? 'o' : ''}">${fmtPct(s.loss)}</span><span>${fmtMs(s.avg)}</span><span>${s.min == null ? '—' : `${fmtMs(s.min)}–${fmtMs(s.max)}`}</span><span class="${s.outs ? 'r' : ''}">${s.outs ? `${s.outs} · ${fmtDur(s.outMs)}` : '—'}</span></div>
      <div class="pm-acts">
        <button class="icon-btn subtle ${listen ? 'on' : ''}" data-act="pm-listen" data-id="${t.id}" title="${listen ? 'Dinlemeyi bırak' : 'Yalnızca bunu dinle'}">${PMI.ear}</button>
        <button class="icon-btn subtle" data-act="pm-menu" data-id="${t.id}" title="Seçenekler">${I.more}</button>
      </div>
    </div>`;
  }
  const pmDownFor = (s) => (s.since ? fmtDur(Date.now() - s.since) : '');

  function pmTileHtml(t) {
    const st = pmStateOf(t.id);
    const s = pmStats(t.id);
    return `<button class="pm-tile s-${st}" id="pmt-${t.id}" data-act="pm-menu" data-id="${t.id}">
      <span class="pt-top"><span class="pm-dot"></span><b>${esc(t.name || t.host)}</b></span>
      <small class="mono">${esc(t.host)}</small>
      <span class="pt-ms ${pmMsCls(s.last)}"><b class="mono">${st === 'down' || st === 'err' ? (st === 'err' ? '?' : '×') : fmtMs(s.last)}</b><em>${st === 'down' ? `Yanıt yok · ${pmDownFor(s)}` : st === 'err' ? 'Ad çözülemedi' : st === 'up' ? 'ms' : PM_ST[st][0]}</em></span>
      <canvas class="pm-strip" aria-hidden="true"></canvas>
      <span class="pt-foot"><span>${fmtPct(s.loss)} kayıp</span><span>ort ${fmtMs(s.avg)} ms</span></span>
    </button>`;
  }

  function pmEvHtml() {
    const P = S.pm;
    if (!P.ev.length) return `<p class="pm-ev-empty">${P.on ? 'Henüz kesinti yok. Bir cihaz düşerse ya da geri gelirse burada görünür.' : 'İzleme başladığında kesintiler burada listelenir.'}</p>`;
    return P.ev.slice(0, 80).map((e) => {
      const t = P.targets.find((x) => x.id === e.id) || { host: '?', name: '' };
      return `<div class="pm-ev ${e.k}"><span class="pe-t mono">${timeOf(e.t)}<em>:${String(new Date(e.t).getSeconds()).padStart(2, '0')}</em></span><i></i>
        <span class="pe-m"><b>${esc(pmName(t))}</b> ${e.k === 'down' ? 'yanıt vermiyor' : `geri geldi · ${fmtDur(e.dur)} kesinti`}</span></div>`;
    }).join('');
  }

  function pmAddHtml() {
    const P = S.pm;
    const a = internetAdapter();
    const gw = a ? gwOf(a) : '';
    const chips = [
      gw ? `<button class="chip" data-act="pm-quick" data-v="${esc(gw)}" data-n="Modem">${I.router}<span>Modem</span></button>` : '',
      '<button class="chip" data-act="pm-quick" data-v="1.1.1.1" data-n="Cloudflare">' + I.globe + '<span>İnternet</span></button>',
      S.favDevs.length ? `<button class="chip" data-act="pm-favs">${I.star}<span>Favori cihazlar</span></button>` : '',
      S.scan.res && S.scan.res.devices && S.scan.res.devices.length ? `<button class="chip" data-act="pm-scanned">${I.devices}<span>Ağdaki cihazlar</span></button>` : '',
      P.lists.length ? `<button class="chip" data-act="pm-lists">${I.layers}<span>Kayıtlı listeler</span>${I.chevronDown}</button>` : '',
    ].join('');
    return `<div class="pm-add">
      <label class="pm-in">${I.plus}<input id="pm-q" placeholder="IP, aralık ya da ad ekle: 192.168.35.10-20, 10.0.0.0/28, plc.local" spellcheck="false" autocomplete="off" aria-label="Hedef ekle"><kbd>Enter</kbd></label>
      <div class="chips pm-chips">${chips}</div>
    </div>`;
  }

  function pmEmptyHtml() {
    return `<div class="card pm-empty">
      <div class="pm-empty-art" aria-hidden="true"><i></i><i></i><i></i><span>${I.activity}</span></div>
      <h3>Hangi cihazları izleyelim?</h3>
      <p>Üstteki kutuya IP adreslerini yaz ya da Excel'den yapıştır. Aralık ve blok da olur: <span class="mono">192.168.35.10-20</span>, <span class="mono">10.0.0.0/28</span></p><p>Her cihaza aynı anda, kesintisiz ping atılır; kopmalar saniyesiyle kaydedilir.</p>
      <div class="pm-ex">
        <button class="chip" data-act="pm-example" data-v="192.168.1.1">192.168.1.1</button>
        <button class="chip" data-act="pm-example" data-v="192.168.35.10-20">192.168.35.10-20</button>
        <button class="chip" data-act="pm-example" data-v="1.1.1.1 Cloudflare">1.1.1.1</button>
      </div>
    </div>`;
  }

  function viewPingmon() {
    const P = S.pm;
    const head = `<div class="page-head"><div><h1>Ping İzleyici</h1><p>Birden fazla cihazı aynı anda, kesintisiz izle. Kopmalar saniyesiyle kaydedilir.</p></div>
      <div class="page-actions">
        ${seg('pmmode', 'mode', [['list', PMI.rows], ['board', PMI.grid]], P.mode)}
        <button class="btn icon ${P.sound ? 'on-tone' : ''}" data-act="pm-sound" title="${P.sound ? 'Sesi kapat' : 'Sesli mod: her yanıtta bip'}" aria-pressed="${P.sound}">${P.sound ? PMI.sound : PMI.mute}</button>
        <button class="btn icon" data-act="pm-more" title="Diğer">${I.more}</button>
        <button class="btn ${P.on ? 'pm-stopbtn' : 'primary'}" data-act="pm-toggle" ${P.targets.length ? '' : 'disabled'}>${P.on ? PMI.stop : PMI.play}<span>${P.on ? 'Durdur' : 'Başlat'}</span></button>
      </div></div>`;
    const body = !P.targets.length ? pmEmptyHtml()
      : P.mode === 'board' ? `<div class="pm-board" id="pm-body">${P.targets.map(pmTileHtml).join('')}</div>`
        : `<div class="card pm-list" id="pm-body"><div class="pm-row pm-hd"><span></span><span>Cihaz</span><span>Son</span><span>Son ${Math.round((PM_HIST * P.interval) / 60000) || 1} dk</span>
            <div class="pm-cols"><span>Kayıp</span><span>Ort.</span><span>Min–Maks</span><span>Kesinti</span></div><span></span></div>${P.targets.map(pmRowHtml).join('')}</div>`;
    return `${head}<div id="pm-sum-w">${pmSumHtml()}</div>${pmAddHtml()}${body}
      ${P.targets.length ? `<section class="group pm-evs"><div class="group-head"><h3>Olay kaydı</h3><span class="sub">Kopmalar ve geri gelişler</span><span class="grow"></span>
        <button class="link" data-act="pm-report">${I.copy}<span>Raporu kopyala</span></button><button class="link" data-act="pm-csv">${I.download}<span>CSV kaydet</span></button></div>
        <div class="card pm-evlist" id="pm-ev">${pmEvHtml()}</div></section>` : ''}`;
  }

  // Her turda yalnızca değişen parçalar güncellenir; tüm sayfa yeniden çizilmez
  function pmPaintLive(evChanged) {
    pmSbDot();
    if (S.view !== 'pingmon') return;
    paint('#pm-sum-w', pmSumHtml());
    const P = S.pm;
    for (const t of P.targets) {
      const sel = P.mode === 'board' ? `#pmt-${t.id}` : `#pmr-${t.id}`;
      const el = $(sel);
      if (!el) continue;
      const html = P.mode === 'board' ? pmTileHtml(t) : pmRowHtml(t);
      const tmp = document.createElement('div');
      tmp.innerHTML = html;
      const nu = tmp.firstElementChild;
      // Kanvası koru (titremesin), geri kalan içeriği değiştir
      const cv = $('canvas', el);
      el.className = nu.className;
      [...el.children].forEach((c) => { if (c !== cv) c.remove(); });
      [...nu.children].forEach((c) => { if (c.tagName === 'CANVAS') { el.appendChild(cv || c); } else el.appendChild(c); });
      pmDraw($('canvas', el), t.id);
    }
    if (evChanged) paint('#pm-ev', pmEvHtml());
  }
  function pmDrawAll() {
    if (S.view !== 'pingmon') return;
    for (const t of S.pm.targets) pmDraw($(`#pm${S.pm.mode === 'board' ? 't' : 'r'}-${t.id} canvas`), t.id);
  }
  function pmSbDot() {
    const el = $('#sb-pm-dot');
    const s = pmSummary();
    const key = !S.pm.on ? '' : s.down ? `r${s.down}` : 'g';
    if (el && el.dataset.k === key) return;
    if (el) el.outerHTML = pmDotHtml(); else if (S.pm.on) renderSidebar();
  }
  function pmDotHtml() {
    const s = pmSummary();
    if (!S.pm.on) return '<span id="sb-pm-dot" data-k=""></span>';
    return s.down ? `<span id="sb-pm-dot" data-k="r${s.down}" class="sb-badge red" title="${s.down} cihaz yanıt vermiyor">${s.down}</span>` : '<i id="sb-pm-dot" data-k="g" class="mon-dot c-green pm-live-dot" title="İzleniyor"></i>';
  }

  // ---- rapor
  function pmRows() {
    return S.pm.targets.map((t) => {
      const d = S.pm.data[t.id] || { sent: 0, recv: 0 };
      return { t, d, s: pmStats(t.id) };
    });
  }
  function pmReportText() {
    const P = S.pm;
    const L = [`Vela · Ping İzleyici raporu`, `${new Date().toLocaleString(LOC())}${P.t0 ? ` · izleme süresi ${fmtClock((P.on ? Date.now() : P.tEnd || Date.now()) - P.t0)}` : ''}`, ''];
    for (const { t, d, s } of pmRows()) {
      L.push(`${pmName(t)}${t.name ? ` (${t.host})` : ''}: ${d.recv}/${d.sent} yanıt, kayıp ${fmtPct(s.loss)}, ort ${fmtMs(s.avg)} ms, min ${fmtMs(s.min)} ms, maks ${fmtMs(s.max)} ms, kesinti ${s.outs ? `${s.outs} kez · toplam ${fmtDur(s.outMs)}` : 'yok'}`);
    }
    if (P.ev.length) {
      L.push('', 'Olaylar:');
      for (const e of P.ev.slice().reverse()) {
        const t = P.targets.find((x) => x.id === e.id) || { host: '?' };
        L.push(`${new Date(e.t).toLocaleTimeString(LOC())}  ${pmName(t)} ${e.k === 'down' ? 'yanıt vermiyor' : `geri geldi (${fmtDur(e.dur)} kesinti)`}`);
      }
    }
    return L.join('\n');
  }
  function pmCsv() {
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const L = [['Ad', 'Adres', 'Gönderilen', 'Alınan', 'Kayıp %', 'Ort ms', 'Min ms', 'Maks ms', 'Kesinti sayısı', 'Toplam kesinti sn'].map(q).join(';')];
    for (const { t, d, s } of pmRows()) L.push([t.name, t.host, d.sent, d.recv, s.loss == null ? '' : s.loss.toFixed(2), s.avg == null ? '' : s.avg.toFixed(1), s.min ?? '', s.max ?? '', s.outs, Math.round(s.outMs / 1000)].map(q).join(';'));
    L.push('', [q('Zaman'), q('Cihaz'), q('Adres'), q('Olay'), q('Kesinti sn')].join(';'));
    for (const e of S.pm.ev.slice().reverse()) {
      const t = S.pm.targets.find((x) => x.id === e.id) || { host: '?', name: '' };
      L.push([new Date(e.t).toLocaleString(LOC()), t.name, t.host, e.k === 'down' ? 'Düştü' : 'Geri geldi', e.dur ? Math.round(e.dur / 1000) : ''].map(q).join(';'));
    }
    return L.join('\r\n');
  }

  function pmNameSheet(t) {
    sheet(`<div class="sheet-head"><h2>Ad ver</h2><p class="mono">${esc(t.host)}</p></div>
      <div class="sheet-body"><label class="fld"><span>Ad</span><input id="pm-name" value="${esc(t.name)}" placeholder="ör. PLC Hat 3, Kamera giriş" maxlength="40"></label></div>
      <div class="sheet-foot"><span class="grow"></span><button class="btn" data-act="sheet-close">Vazgeç</button><button class="btn primary" data-act="pm-name-save" data-id="${t.id}" data-primary>${I.check}<span>Kaydet</span></button></div>`, { cls: 'narrow', focus: '#pm-name' });
  }
  function pmListSheet() {
    sheet(`<div class="sheet-head"><h2>Listeyi kaydet</h2><p>${S.pm.targets.length} hedef. Sonra tek tıkla aynı izlemeyi başlatırsın.</p></div>
      <div class="sheet-body"><label class="fld"><span>Liste adı</span><input id="pm-list-name" placeholder="ör. Hat 3 PLC'leri, Otel kameraları" maxlength="40"></label></div>
      <div class="sheet-foot"><span class="grow"></span><button class="btn" data-act="sheet-close">Vazgeç</button><button class="btn primary" data-act="pm-list-save" data-primary>${I.check}<span>Kaydet</span></button></div>`, { cls: 'narrow', focus: '#pm-list-name' });
  }

  Object.assign(newActions3, {
    'pm-toggle': () => (S.pm.on ? (S.pm.tEnd = Date.now(), pmStop()) : pmStart()),
    'pm-add': () => { const i = $('#pm-q'); if (!i) return; const n = pmAdd(pmParse(i.value)); if (n) { i.value = ''; const j = $('#pm-q'); if (j) j.focus(); } },
    'pm-quick': (el) => pmAdd([{ host: el.dataset.v, name: el.dataset.n || '' }]),
    'pm-example': (el) => pmAdd(pmParse(el.dataset.v)),
    'pm-favs': (el) => openMenu(el, [
      { icon: I.plus, label: 'Hepsini ekle', sub: `${S.favDevs.length} cihaz`, run: () => pmAdd(S.favDevs.map((f) => ({ host: f.ip, name: f.name }))) },
      '-',
      ...S.favDevs.map((f) => ({ icon: I.star, label: f.name, sub: f.ip, run: () => pmAdd([{ host: f.ip, name: f.name }]) })),
    ]),
    'pm-scanned': (el) => {
      const list = (S.scan.res && S.scan.res.devices) || [];
      const nm = devNames();
      openMenu(el, [
        { icon: I.plus, label: 'Hepsini ekle', sub: `${list.length} cihaz`, run: () => pmAdd(list.map((d) => ({ host: d.ip, name: (d.mac && nm[d.mac]) || '' }))) },
        '-',
        ...list.slice(0, 40).map((d) => ({ icon: I.device, label: (d.mac && nm[d.mac]) || d.ip, sub: (d.mac && nm[d.mac]) ? d.ip : (d.vendor || ''), run: () => pmAdd([{ host: d.ip, name: (d.mac && nm[d.mac]) || '' }]) })),
      ]);
    },
    'pm-lists': (el) => openMenu(el, [
      { head: 'Kayıtlı listeler' },
      ...S.pm.lists.map((l) => ({ icon: I.layers, label: l.name, sub: `${l.targets.length} hedef`, run: () => {
        S.pm.targets = l.targets.map((t) => ({ id: uid(), host: t.host, name: t.name || '' }));
        S.pm.data = {}; S.pm.ev = []; S.pm.t0 = 0;
        pmSave(); pmStart(); toast(`“${l.name}” izleniyor`, 'ok');
      } })),
    ]),
    'pm-sound': () => { S.pm.sound = !S.pm.sound; if (S.pm.sound) { pmAudio(); pmTone(1100, 0.05); } pmSave(); renderView(); },
    'pm-listen': (el) => {
      const id = el.dataset.id;
      S.pm.listen = S.pm.listen === id ? null : id;
      if (S.pm.listen && !S.pm.sound) { S.pm.sound = true; pmAudio(); pmSave(); }
      renderView();
      const t = S.pm.targets.find((x) => x.id === id);
      toast(S.pm.listen ? `Yalnızca ${pmName(t)} dinleniyor` : 'Tüm cihazlar dinleniyor', 'info', 2200);
    },
    'pm-menu': (el) => {
      const t = S.pm.targets.find((x) => x.id === el.dataset.id);
      if (!t) return;
      const ip = C.parseIP(t.host) !== null;
      openMenu(el, [
        { head: pmName(t) },
        { icon: I.edit, label: t.name ? 'Adını değiştir' : 'Ad ver…', run: () => pmNameSheet(t) },
        { icon: PMI.ear, label: S.pm.listen === t.id ? 'Dinlemeyi bırak' : 'Yalnızca bunu dinle', sub: 'Sesli modda yalnızca bu cihazın bipini duy', run: () => newActions3['pm-listen']({ dataset: { id: t.id } }) },
        { icon: I.terminal, label: 'Uzaktan bağlan…', sub: 'SSH, Telnet, Web', run: () => ftGo('remote', () => { S.ft.remote.host = t.host; S.ft.remote.ports = null; setTimeout(() => newActions3['ft-remote-check'](), 60); }) },
        { icon: I.route, label: 'Yol izle', run: () => ftGo('trace', () => { S.ft.trace.host = t.host; setTimeout(() => newActions3['ft-trace'](), 60); }) },
        { icon: I.copy, label: 'Adresi kopyala', sub: t.host, run: () => copyText(t.host, `Kopyalandı: ${t.host}`) },
        ...(ip ? [{ icon: I.globe, label: 'Paneli aç', sub: 'Vela içinde', run: () => openPanel(`http://${t.host}`) }, { icon: I.book, label: 'Cihaz Defterine ekle', run: () => bkAddFrom({ ip: t.host, name: t.name || '' }) }] : []),
        ...(ip ? [{ icon: I.shield, label: 'Açık portları kontrol et', run: () => newActions2['dev-ports']({ dataset: { ip: t.host } }) }] : []),
        '-',
        { icon: I.trash, label: 'Listeden çıkar', danger: true, run: () => {
          S.pm.targets = S.pm.targets.filter((x) => x.id !== t.id);
          delete S.pm.data[t.id];
          if (S.pm.listen === t.id) S.pm.listen = null;
          pmSave();
          if (!S.pm.targets.length) pmStop(); else if (S.pm.on) pmEngine();
          renderView(); renderSidebar();
        } },
      ]);
    },
    'pm-name-save': (el) => {
      const t = S.pm.targets.find((x) => x.id === el.dataset.id);
      const v = ($('#pm-name') || {}).value || '';
      if (t) { t.name = v.trim().slice(0, 40); pmSave(); }
      closeSheet(); renderView();
    },
    'pm-list-save': () => {
      const name = (($('#pm-list-name') || {}).value || '').trim();
      if (!name) { toast('Listeye bir ad ver', 'info'); return; }
      const ex = S.pm.lists.find((l) => lower(l.name) === lower(name));
      const targets = S.pm.targets.map(({ host, name: n }) => ({ host, name: n }));
      if (ex) ex.targets = targets; else S.pm.lists.push({ id: uid(), name: name.slice(0, 40), targets });
      pmSave(); closeSheet(); renderView();
      toast(`“${name}” kaydedildi`, 'ok');
    },
    'pm-more': (el) => {
      const P = S.pm;
      const set = (k, v) => () => { P[k] = v; pmSave(); if (P.on && k !== 'downAfter') pmEngine(); renderView(); };
      openMenu(el, [
        { head: 'Ping aralığı' },
        ...[[500, '0,5 saniye'], [1000, '1 saniye'], [2000, '2 saniye'], [5000, '5 saniye']].map(([v, l]) => ({ label: l, check: P.interval === v, run: set('interval', v) })),
        { head: 'Zaman aşımı' },
        ...[[500, '500 ms'], [1000, '1 saniye'], [2000, '2 saniye']].map(([v, l]) => ({ label: l, check: P.timeout === v, run: set('timeout', v) })),
        { head: 'Düştü sayılması için' },
        ...[[2, 'Art arda 2 kayıp'], [3, 'Art arda 3 kayıp'], [5, 'Art arda 5 kayıp']].map(([v, l]) => ({ label: l, check: P.downAfter === v, run: set('downAfter', v) })),
        '-',
        { icon: I.bell, label: 'Kesinti bildirimleri', check: P.notify, run: () => { P.notify = !P.notify; pmSave(); } },
        ...(P.targets.length ? [{ icon: I.layers, label: 'Listeyi kaydet…', sub: 'Sonra tek tıkla aynı izlemeyi başlat', run: pmListSheet }] : []),
        ...(P.lists.length ? [{ icon: I.trash, label: 'Kayıtlı listeyi sil…', run: () => openMenu(el, P.lists.map((l) => ({ icon: I.trash, label: l.name, danger: true, run: () => { P.lists = P.lists.filter((x) => x.id !== l.id); pmSave(); renderView(); } }))) }] : []),
        '-',
        { icon: I.undo, label: 'İstatistikleri sıfırla', run: pmReset },
        ...(P.targets.length ? [{ icon: I.trash, label: 'Tüm hedefleri kaldır', danger: true, run: async () => {
          if (!(await confirmSheet({ title: 'Tüm hedefler kaldırılsın mı?', text: `${P.targets.length} hedef ve ölçümleri silinir. Kayıtlı listeler kalır.`, ok: 'Kaldır', danger: true }))) return;
          pmStop(); P.targets = []; P.data = {}; P.ev = []; P.t0 = 0; P.listen = null; pmSave(); renderView(); renderSidebar();
        } }] : []),
      ]);
    },
    'pm-report': () => copyText(pmReportText(), 'Rapor kopyalandı'),
    'pm-csv': async () => {
      const d = new Date();
      const r = await api.pmExport({ name: `vela-ping-${d.toISOString().slice(0, 10)}.csv`, text: pmCsv() });
      if (r && r.ok) toast('CSV kaydedildi', 'ok');
    },
  });

  Object.assign(newActions3, {
    'pm-from-ping': () => { const h = (S.tools.pingHost || '').trim(); const it = pmParse(h); if (!it.length) { toast('Geçerli bir adres yaz', 'info'); return; } pmAdd(it, true); setView('pingmon'); if (!S.pm.on) pmStart(); },
  });

  // ============================================================ Saha Kiti
  // Sahada kullanılan araçlar tek sayfada: fabrika ayarlı cihaz bulma, switch portu (LLDP/CDP), kablo izleyici,
  // çakışma bekçisi, DHCP sunucusu, yol izleme, uzaktan bağlantı, Wake-on-LAN ve saha raporu.
  const FT_TOOLS = [
    ['find', 'Fabrika ayarlı cihaz', 'IP\'sini bilmediğin yeni cihazı bul', 'finder', 'orange'],
    ['lldp', 'Switch portu', 'Kablo hangi switch\'in hangi portunda?', 'port', 'indigo'],
    ['link', 'Kablo ve port', 'Bağlantı hızı, kopmalar, hatalı paketler', 'cable', 'teal'],
    ['watch', 'Çakışma bekçisi', 'Aynı IP\'yi kullanan cihazları yakala', 'conflict', 'red'],
    ['dhcp', 'DHCP sunucusu', 'Modem yokken cihazlara IP dağıt', 'dhcp', 'green'],
    ['trace', 'Yol izleme', 'Paket nerede takılıyor, adım adım gör', 'route', 'blue'],
    ['remote', 'Uzaktan bağlan', 'SSH, Telnet, Uzak Masaüstü, Web', 'terminal', 'graphite'],
    ['wol', 'Uyandır', 'Kapalı cihazı ağ üzerinden aç', 'sun', 'yellow'],
    ['report', 'Saha raporu', 'Yapılan işi PDF olarak teslim et', 'file', 'pink'],
  ];
  // Fabrika ayarı blokları: [blok, markalar, hızlı taramada denenecek adresler]
  const FT_FD = [
    ['192.168.0.', 'TP-Link, D-Link, Netgear, Axis', [1, 2, 10, 20, 50, 90, 99, 100, 101, 110, 200, 250, 254]],
    ['192.168.1.', 'Hikvision, Dahua, Uniview, Ubiquiti, ZyXEL', [1, 2, 10, 13, 20, 64, 99, 100, 108, 110, 200, 250, 254]],
    ['192.168.2.', 'Asus, Belkin, çeşitli', [1, 2, 10, 100, 254]],
    ['192.168.8.', 'Huawei modem', [1, 100]],
    ['192.168.10.', 'Tenda, çeşitli', [1, 10, 100, 254]],
    ['192.168.88.', 'MikroTik', [1, 254]],
    ['192.168.100.', 'Huawei ONT, çeşitli', [1, 100, 254]],
    ['192.168.127.', 'Moxa', [1, 253, 254]],
    ['192.168.178.', 'FRITZ!Box', [1]],
    ['10.0.0.', 'Cisco, çeşitli', [1, 2, 10, 100, 138, 254]],
    ['10.1.1.', 'Çeşitli', [1, 10, 254]],
    ['10.10.10.', 'Endüstriyel, çeşitli', [1, 10, 100, 254]],
  ];
  const FT_HINT = { '192.168.1.64': 'Hikvision kamera / NVR', '192.168.1.108': 'Dahua kamera / NVR', '192.168.1.13': 'Uniview kamera', '192.168.1.20': 'Ubiquiti', '192.168.88.1': 'MikroTik', '192.168.127.254': 'Moxa', '192.168.0.90': 'Axis kamera', '192.168.178.1': 'FRITZ!Box', '192.168.8.1': 'Huawei modem', '192.168.100.1': 'Huawei ONT', '192.168.0.1': 'Router / switch', '192.168.1.1': 'Router / switch', '10.0.0.1': 'Router' };
  const FT_TC = { orange: '#FF9F0A', indigo: '#5E5CE6', teal: '#30B0C7', red: '#FF453A', green: '#30D158', blue: '#0A84FF', graphite: '#8E8E93', yellow: '#FFB800', pink: '#FF375F', purple: '#BF5AF2' };

  function ftLoad(st) {
    const r = st && st.field && typeof st.field === 'object' ? st.field : {};
    const F = S.ft;
    if (Array.isArray(r.wol)) F.wol.recent = r.wol.filter((x) => x && /^[0-9A-F]{2}(-[0-9A-F]{2}){5}$/.test(x.mac)).slice(0, 30);
    if (r.remote) { F.remote.recent = Array.isArray(r.remote.recent) ? r.remote.recent.filter((h) => typeof h === 'string').slice(0, 12) : []; F.remote.prefer = ['putty', 'win'].includes(r.remote.prefer) ? r.remote.prefer : 'vela'; F.remote.user = String(r.remote.user || ''); }
    if (r.rep) { F.rep.site = String(r.rep.site || ''); F.rep.tech = String(r.rep.tech || ''); F.rep.notes = String(r.rep.notes || ''); F.rep.photos = Array.isArray(r.rep.photos) ? r.rep.photos.filter((p) => p && /^[a-f0-9]{16}$/.test(p.id)).map((p) => ({ id: p.id, cap: String(p.cap || '').slice(0, 80) })).slice(0, 60) : []; }
    if (r.find) { if (Array.isArray(r.find.picks)) F.find.picks = r.find.picks.filter((b) => FT_FD.some((x) => x[0] === b)); F.find.full = !!r.find.full; }
    if (r.dhcp) for (const k of ['router', 'dns']) if (typeof r.dhcp[k] === 'string') F.dhcp[k] = r.dhcp[k];
    if (r.dhcp && Number(r.dhcp.lease)) F.dhcp.lease = Number(r.dhcp.lease);
    if (FT_TOOLS.some((t) => t[0] === r.tool)) F.tool = r.tool;
  }
  function ftSave() {
    const F = S.ft;
    api.storeSet('field', { tool: F.tool, wol: F.wol.recent, remote: { recent: F.remote.recent, prefer: F.remote.prefer, user: F.remote.user }, rep: { site: F.rep.site, tech: F.rep.tech, notes: F.rep.notes, photos: F.rep.photos }, find: { picks: F.find.picks, full: F.find.full }, dhcp: { router: F.dhcp.router, dns: F.dhcp.dns, lease: F.dhcp.lease } });
  }

  // ---- bağdaştırıcı seçimi (fiziksel kartlar; kablolu öncelikli)
  function ftAdapters() { return S.adapters.filter((a) => a.hardware && a.ipv4 !== false); }
  function ftAdapter() {
    const list = ftAdapters();
    const cur = list.find((a) => a.ifIndex === S.ft.ifx);
    if (cur) return cur;
    const eth = (a) => kindOf(a) === 'ethernet';
    return list.find((a) => eth(a) && a.status === 'Up') || list.find((a) => a.status === 'Up') || list.find(eth) || list[0] || null;
  }
  function ftAdChip(lock = false) {
    const a = ftAdapter();
    if (!a) return `<span class="ft-ad none">${I.unplugged}<span>Fiziksel ağ kartı bulunamadı</span></span>`;
    const ip = primaryIp(a);
    return `<button class="ft-ad" data-act="ft-ad" ${lock ? 'disabled' : ''} title="Ağ kartını değiştir"><span class="ft-ad-ico ${a.status === 'Up' ? 'up' : ''}">${I[kindOf(a) === 'wifi' ? 'wifi' : 'ethernet']}</span>
      <span class="ft-ad-t"><b>${esc(a.name)}</b><small>${a.status === 'Up' ? `${ip ? esc(ip) : 'Adres yok'}${realIps(a).length > 1 ? ` +${realIps(a).length - 1}` : ''} · ${a.dhcp ? 'DHCP' : 'Sabit IP'}` : 'Kablo takılı değil'}</small></span>${lock ? '' : I.chevronDown}</button>`;
  }
  const ftBase = (ip) => ip.split('.').slice(0, 3).join('.') + '.';
  function ftRanges(a) {
    const out = [];
    for (const x of realIps(a)) {
      const base = ftBase(x.ip);
      if (out.some((r) => r.base === base)) continue;
      let from = 1, to = 254;
      if (x.prefix > 24) { const inf = C.info(x.ip, x.prefix); from = Number(inf.first.split('.')[3]); to = Number(inf.last.split('.')[3]); }
      out.push({ base, from, to });
    }
    return out.slice(0, 4);
  }
  const ftRunning = () => {
    const F = S.ft;
    return [F.find.busy && 'find', F.lldp.busy && 'lldp', F.link.on && 'link', F.watch.on && 'watch', F.dhcp.on && 'dhcp', F.trace.busy && 'trace'].filter(Boolean);
  };
  const ftConflicts = () => Object.keys(S.ft.watch.conflicts).length + S.ft.watch.dup.length;

  // ---- olaylar
  function onFtEv(e) {
    const F = S.ft;
    const k = e.k;
    if (e.kind === 'trace') {
      const T = F.trace;
      if (e.id !== T.id) return;
      if (k === 'start') T.ip = e.ip;
      else if (k === 'hop') T.hops.push({ ttl: e.ttl, ip: e.ip, rtt: (e.rtt || []).map(Number), name: e.name || '' });
      else if (k === 'done') { T.done = true; T.reached = !!e.reached; }
      else if (k === 'err') T.err = e.error;
      else if (k === 'exit') T.busy = false;
    } else if (e.kind === 'find') {
      const D = F.find;
      if (k === 'stage') D.stage = e.s;
      else if (k === 'added') { D.stage = 'scan'; D.added = e.ips || []; }
      else if (k === 'dup') D.dup = e.ips || [];
      else if (k === 'warn') D.warn.push(e.base);
      else if (k === 'scan') { D.stage = 'scan'; D.n = e.n; D.of = e.of; D.base = e.base; }
      else if (k === 'result') { D.res = (e.devices || []).sort((x, y) => (C.parseIP(x.ip) || 0) - (C.parseIP(y.ip) || 0)); D.stage = 'clean'; D.t = Date.now(); }
      else if (k === 'err') D.err = e.error;
      else if (k === 'exit') {
        D.busy = false;
        if (D.res && D.res.length && (S.view !== 'field' || !document.hasFocus())) notify(`${D.res.length} cihaz bulundu`, D.res.slice(0, 4).map((d) => d.ip).join(', '), { view: 'field', kind: 'ok' });
        refreshAdapters({ quiet: true });
      }
    } else if (e.kind === 'watch') {
      const W = F.watch;
      if (k === 'nb') {
        W.round = e.round;
        const now = Date.now();
        for (const [ip, mac] of e.list || []) {
          const m = W.seen[ip] || (W.seen[ip] = {});
          m[mac] = now;
          const macs = Object.keys(m);
          if (macs.length > 1 && !isOwnIp(ip)) {
            const was = W.conflicts[ip];
            W.conflicts[ip] = { macs, t: was ? was.t : now, last: now };
            if (!was) {
              W.ev.unshift({ t: now, ip, macs });
              notify(`IP çakışması: ${ip}`, `Bu adresi ${macs.length} farklı cihaz kullanıyor: ${macs.join(', ')}`, { view: 'field', kind: 'warn' });
            } else if (was.macs.length !== macs.length) W.ev.unshift({ t: now, ip, macs });
          }
        }
        const dup = (e.dup || []).filter((x) => !W.dup.includes(x));
        if (dup.length) notify('Bu bilgisayarın adresi çakışıyor', dup.join(', '), { view: 'field', kind: 'warn' });
        W.dup = e.dup || [];
      } else if (k === 'exit') W.on = false;
    } else if (e.kind === 'link') {
      const L = F.link;
      if (k === 'link') ftLinkSample(e);
      else if (k === 'err') { L.err = e.error; }
      else if (k === 'exit') L.on = false;
    } else if (e.kind === 'lldp') {
      const P = F.lldp;
      if (k === 'capturing') { P.t0 = Date.now(); P.secs = e.secs; P.cap = true; }
      else if (k === 'result') { P.res = e.neighbors || []; P.t = Date.now(); }
      else if (k === 'err') P.err = e.error;
      else if (k === 'exit') {
        P.busy = false; P.cap = false;
        if (P.res && P.res.length && (S.view !== 'field' || !document.hasFocus())) notify('Switch portu bulundu', P.res.map((n) => `${n.name || n.chassis} · ${n.port}`).join(', '), { view: 'field', kind: 'ok' });
      }
    } else if (e.kind === 'dhcp') {
      const H = F.dhcp;
      if (k === 'ack') {
        const fresh = !H.leases.some((l) => l.mac === e.lease.mac && l.ip === e.lease.ip);
        H.leases = e.leases || [];
        H.log.unshift({ t: Date.now(), k, mac: e.lease.mac, ip: e.lease.ip, host: e.lease.host });
        if (fresh) toast(`${e.lease.host || e.lease.mac} → ${e.lease.ip}`, 'ok', 4000);
      } else if (k === 'release') { H.leases = e.leases || []; H.log.unshift({ t: Date.now(), k, mac: e.mac }); }
      else if (k === 'offer' || k === 'nak' || k === 'decline' || k === 'full') H.log.unshift({ t: Date.now(), k, mac: e.mac, ip: e.ip || '', host: e.host || '' });
      else if (k === 'err') H.err = e.error;
      if (H.log.length > 200) H.log.length = 200;
    }
    ftPaint();
  }
  const isOwnIp = (ip) => S.adapters.some((a) => a.ips.some((x) => x.ip === ip));

  function ftLinkSample(e) {
    const L = S.ft.link;
    const now = Date.now();
    if (e.gone) { if (L.cur && !L.cur.gone) L.ev.unshift({ t: now, k: 'gone', text: 'Ağ kartı çıkarıldı' }); L.cur = { gone: true }; return; }
    const p = L.cur && !L.cur.gone ? L.cur : null;
    if (!L.base) L.base = { rxErr: e.rxErr, txErr: e.txErr, rxDisc: e.rxDisc, txDisc: e.txDisc };
    if (p) {
      const dt = Math.max(0.2, (now - L.ts) / 1000);
      L.rate = { rx: Math.max(0, (e.rxB - p.rxB) / dt), tx: Math.max(0, (e.txB - p.txB) / dt) };
      if (p.up !== e.up) {
        if (!e.up) { L.flaps++; L.downAt = now; L.ev.unshift({ t: now, k: 'down', text: 'Bağlantı koptu' }); if (S.view !== 'field' || !document.hasFocus()) notify('Kablo bağlantısı koptu', e.name, { view: 'field', kind: 'warn' }); }
        else {
          L.upSince = now;
          L.upSeen = true;
          const was = L.lastSpeed;
          const slower = was && e.speed && e.speed < was;
          L.ev.unshift({ t: now, k: slower ? 'warn' : 'up', text: `Bağlandı · ${ftSpeed(e.speed)}${L.downAt ? ` · ${fmtDur(now - L.downAt)} kopuk kaldı` : ''}${slower ? ` · önceki ${ftSpeed(was)}` : ''}` });
        }
      } else if (e.up && p.speed !== e.speed && e.speed > 0) L.ev.unshift({ t: now, k: e.speed < p.speed ? 'warn' : 'up', text: `Hız değişti: ${ftSpeed(p.speed)} → ${ftSpeed(e.speed)}` });
      const dErr = (e.rxErr + e.txErr) - (p.rxErr + p.txErr);
      if (dErr > 0) { L.errBurst = (L.errBurst || 0) + dErr; if (!L.errAt || now - L.errAt > 30000) { L.ev.unshift({ t: now, k: 'warn', text: `${dErr} hatalı paket` }); L.errAt = now; } }
    } else if (e.up) L.upSince = L.upSince || now;
    if (e.up && e.speed > 0) L.lastSpeed = e.speed;
    if (L.ev.length > 200) L.ev.length = 200;
    L.cur = e;
    L.ts = now;
  }
  const ftSpeed = (b) => (!b || b < 0 ? '—' : b >= 1e9 ? `${(b / 1e9).toString().replace('.', ',')} Gb/sn` : `${Math.round(b / 1e6)} Mb/sn`);
  const ftRate = (Bps) => { const b = Bps * 8; return b >= 1e6 ? `${(b / 1e6).toFixed(1).replace('.', ',')} Mb/sn` : b >= 1e3 ? `${Math.round(b / 1e3)} kb/sn` : `${Math.round(b)} b/sn`; };
  const ftClock = (t) => new Date(t).toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  // ---- sayfa
  function ftRailHtml() {
    const F = S.ft;
    const run = ftRunning();
    return FT_TOOLS.map(([id, t, d, ico, c]) => {
      let pill = '';
      if (id === 'watch' && ftConflicts()) pill = `<em class="ft-pill r">${ftConflicts()}</em>`;
      else if (id === 'dhcp' && F.dhcp.on) pill = `<em class="ft-pill g">${F.dhcp.leases.length}</em>`;
      else if (id === 'find' && !F.find.busy && F.find.res && F.find.res.length) pill = `<em class="ft-pill n">${F.find.res.length}</em>`;
      else if (id === 'lldp' && !F.lldp.busy && F.lldp.res && F.lldp.res.length) pill = `<em class="ft-pill n">${F.lldp.res.length}</em>`;
      else if (id === 'link' && F.link.on && F.link.cur && !F.link.cur.up) pill = '<em class="ft-pill r">!</em>';
      else if (run.includes(id)) pill = '<i class="ft-live"></i>';
      return `<button class="ft-tool ${F.tool === id ? 'on' : ''}" data-act="ft-tool" data-t="${id}" style="--tc:${FT_TC[c]}">
        <span class="ft-ico">${I[ico]}</span><span class="ft-tt"><b>${t}</b><small>${d}</small></span>${pill}</button>`;
    }).join('');
  }
  function viewField() {
    const F = S.ft;
    const [, t, d, ico, c] = FT_TOOLS.find((x) => x[0] === F.tool);
    if (F.tool === 'dhcp' && !F.dhcp.start) ftDhcpDefaults(ftAdapter());
    if (F.tool === 'remote' && !F.remote.tools) api.ftTools().then((x) => { F.remote.tools = x; ftPaint(); });
    return `<div class="page-head"><div><h1>Saha Kiti</h1><p>Sahada ihtiyaç duyduğun araçlar tek yerde. Kalıcı bir değişiklik yapılmaz.</p></div></div>
      <div class="ft-wrap">
        <nav class="ft-rail" id="ft-rail" aria-label="Saha araçları">${ftRailHtml()}</nav>
        <section class="card ft-panel" style="--tc:${FT_TC[c]}">
          <div class="ft-ph"><span class="ft-ico big">${I[ico]}</span><div><h2>${t}</h2><p>${d}</p></div></div>
          ${ftFormHtml()}
          <div id="ft-live">${ftLiveHtml()}</div>
        </section>
      </div>`;
  }
  // Sık yenilenen bölüm (yazılan kutular bunun dışında kalır, imleç kaybolmaz)
  function ftPaint() {
    ftSbDot();
    if (S.view !== 'field') return;
    paint('#ft-rail', ftRailHtml());
    paint('#ft-live', ftLiveHtml());
    if (S.ft.tool === 'report') ftA4Fit();
  }
  function ftSbDot() {
    const el = $('#sb-ft-dot');
    const html = ftDotHtml();
    if (el && el.outerHTML === html) return;
    if (el) el.outerHTML = html;
  }
  function ftDotHtml() {
    const n = ftConflicts();
    if (n) return `<span id="sb-ft-dot" class="sb-badge red" title="IP çakışması">${n}</span>`;
    if (S.ft.link.on && S.ft.link.cur && S.ft.link.cur.up === false) return '<span id="sb-ft-dot" class="sb-badge red" title="Kablo bağlantısı yok">!</span>';
    return ftRunning().length ? '<i id="sb-ft-dot" class="mon-dot c-green pm-live-dot" title="Çalışan araç var"></i>' : '<span id="sb-ft-dot"></span>';
  }

  function ftFormHtml() {
    const F = S.ft;
    const inp = (key, ph, o = {}) => `<input class="${o.mono === false ? '' : 'mono'}" id="ft-${key.replace('.', '-')}" data-ft="${key}" value="${esc(key.split('.').reduce((x, k) => x[k], F) || '')}" placeholder="${esc(ph)}" spellcheck="false" autocomplete="off" ${o.enter ? `data-ft-enter="${o.enter}"` : ''} ${o.dis ? 'disabled' : ''} aria-label="${esc(o.label || ph)}">`;
    if (F.tool === 'trace') {
      const a = internetAdapter();
      const gw = a ? gwOf(a) : '';
      return `<div class="ft-form"><div class="inline-form">${inp('trace.host', 'Hedef: 1.1.1.1, google.com, 10.0.5.20', { enter: 'ft-trace', label: 'Hedef' })}</div>
        <div class="chips">${[...(gw ? [[gw, 'Modem']] : []), ['1.1.1.1', 'Cloudflare'], ['8.8.8.8', 'Google DNS'], ['google.com', 'google.com']].map(([v, l]) => `<button class="chip" data-act="ft-trace-target" data-v="${esc(v)}">${esc(l)}</button>`).join('')}</div></div>`;
    }
    if (F.tool === 'wol') return `<div class="ft-form"><div class="ft-grid2"><label class="fld"><span>MAC adresi</span>${inp('wol.mac', '00-1A-2B-3C-4D-5E', { enter: 'ft-wol', label: 'MAC adresi' })}</label>
        <label class="fld"><span>Ad (isteğe bağlı)</span>${inp('wol.name', 'ör. Kayıt cihazı, Muhasebe PC', { mono: false, enter: 'ft-wol', label: 'Ad' })}</label></div></div>`;
    if (F.tool === 'dhcp') {
      const H = F.dhcp;
      return `<div class="ft-form"><div class="ft-grid4">
        <label class="fld"><span>Havuz başı</span>${inp('dhcp.start', '192.168.1.100', { dis: H.on })}</label>
        <label class="fld"><span>Havuz sonu</span>${inp('dhcp.end', '192.168.1.199', { dis: H.on })}</label>
        <label class="fld"><span>Ağ geçidi <em>isteğe bağlı</em></span>${inp('dhcp.router', 'boş bırakılabilir', { dis: H.on })}</label>
        <label class="fld"><span>DNS <em>isteğe bağlı</em></span>${inp('dhcp.dns', '1.1.1.1', { dis: H.on })}</label>
      </div></div>`;
    }
    if (F.tool === 'remote') return `<div class="ft-form"><div class="ft-grid2 wide1">
        <label class="fld"><span>Cihaz</span>${inp('remote.host', '192.168.1.10 ya da switch.local', { enter: 'ft-remote-check', label: 'Cihaz adresi' })}</label>
        <label class="fld"><span>Kullanıcı <em>SSH için, isteğe bağlı</em></span>${inp('remote.user', 'admin', { enter: 'ft-remote-check', label: 'Kullanıcı adı' })}</label></div>
        ${F.remote.recent.length ? `<div class="chips">${F.remote.recent.map((h) => `<button class="chip mono" data-act="ft-remote-pick" data-v="${esc(h)}">${esc(h)}</button>`).join('')}</div>` : ''}</div>`;
    if (F.tool === 'report') return `<div class="ft-form"><div class="ft-grid2">
        <label class="fld"><span>Müşteri / saha</span>${inp('rep.site', 'ör. Otel Lara, B Blok kamera sistemi', { mono: false, label: 'Müşteri' })}</label>
        <label class="fld"><span>Teknisyen</span>${inp('rep.tech', 'Adın', { mono: false, label: 'Teknisyen' })}</label></div>
        <label class="fld"><span>Yapılan iş ve notlar</span><textarea id="ft-rep-notes" data-ft="rep.notes" rows="3" placeholder="ör. 12 kamera 192.168.35.0/24 bloğuna alındı, NVR portu değiştirildi.">${esc(F.rep.notes)}</textarea></label>
        <div class="fld"><span>Fotoğraflar <em>önce / sonra, etiket, kabin</em></span><div class="ph-drop" data-drop="rep" id="rep-photos">${phGrid(F.rep.photos, repPhOpts())}</div></div></div>`;
    return '';
  }

  function ftLiveHtml() {
    switch (S.ft.tool) {
      case 'find': return ftFindHtml();
      case 'lldp': return ftLldpHtml();
      case 'link': return ftLinkHtml();
      case 'watch': return ftWatchHtml();
      case 'dhcp': return ftDhcpHtml();
      case 'trace': return ftTraceHtml();
      case 'remote': return ftRemoteHtml();
      case 'wol': return ftWolHtml();
      case 'report': return ftReportPanel();
      default: return '';
    }
  }
  const ftBar = (html) => `<div class="ft-bar">${html}</div>`;
  const ftNote = (html, cls = '') => `<p class="ft-note ${cls}">${I.info}<span>${html}</span></p>`;
  const ftAdminNeed = () => (S.isAdmin ? '' : `<div class="banner warn">${I.lock}<span>Bu araç yönetici yetkisi ister.</span><button class="btn sm primary" data-act="relaunch-admin">Yönetici olarak başlat</button></div>`);

  // ---- 1. fabrika ayarlı cihaz bul
  function ftFindHtml() {
    const D = S.ft.find;
    const a = ftAdapter();
    const picks = D.picks || FT_FD.map((x) => x[0]);
    if (D.busy) {
      const pct = D.stage === 'scan' && D.of ? Math.round(((D.n - 0.5) / D.of) * 100) : D.stage === 'clean' ? 100 : 4;
      const txt = D.stage === 'dhcp-off' ? 'Kart geçici olarak sabit moda alınıyor…' : D.stage === 'scan' ? `<span class="mono">${esc(D.base)}x</span> taranıyor · ${D.n}/${D.of}` : D.stage === 'clean' ? 'Geçici adresler kaldırılıyor…' : 'Geçici adresler ekleniyor…';
      return `${ftBar(`${ftAdChip(true)}<span class="grow"></span><button class="btn" data-act="ft-find-stop">${I.x}<span>Durdur</span></button>`)}
        <div class="ft-busy"><div class="ft-radar"><i></i><i></i><i></i><span>${I.finder}</span></div><div class="ft-busy-t"><b>${txt}</b>
          <div class="ft-prog"><i style="width:${pct}%"></i></div><small>Cihazlar ping ve ARP ile aranıyor. Bitince eklenen adresler kendiliğinden kaldırılır.</small></div></div>`;
    }
    const chips = FT_FD.map(([b, brands]) => `<button class="ft-blk ${picks.includes(b) ? 'on' : ''}" data-act="ft-find-pick" data-b="${b}" aria-pressed="${picks.includes(b)}"><span class="ft-cb">${I.check}</span><span><b class="mono">${b}x</b><small>${esc(brands)}</small></span></button>`).join('');
    let res = '';
    if (D.err) res += `<div class="banner err">${I.alert}<span>${esc(D.err)}</span></div>`;
    if (D.dup && D.dup.length) res += `<div class="banner warn">${I.alert}<span>Geçici adres <b class="mono">${esc(D.dup.join(', '))}</b> başka bir cihazda kullanılıyor; o blokta tarama eksik kalmış olabilir.</span></div>`;
    if (D.res) {
      res += D.res.length ? `<div class="ft-sec"><h3>${D.res.length} cihaz bulundu</h3><span class="sub">${relTime(D.t)}</span></div>
        <div class="ft-found">${D.res.map((d) => {
          const hint = FT_HINT[d.ip] || (d.ip.startsWith('169.254.') ? 'Adres alamamış cihaz (169.254)' : '');
          return `<div class="ft-dev"><span class="ft-dev-ico">${I.device}</span><span class="ft-dev-t"><b class="mono">${esc(d.ip)}</b><small>${hint ? `${esc(hint)} · ` : ''}${d.mac ? `<span class="mono">${esc(d.mac)}</span>` : 'MAC alınamadı'}${d.ms >= 0 ? ` · ${d.ms < 1 ? '<1' : d.ms} ms` : ' · ping\'e yanıt vermiyor'}</small></span>
            <span class="ft-dev-a"><button class="btn sm primary" data-act="ft-join" data-ip="${esc(d.ip)}" title="Bu bloğa kalıcı bir IP ekle">${I.plus}<span>Bu bloğa IP ekle</span></button>
            <button class="btn sm" data-act="ft-open-web" data-ip="${esc(d.ip)}" title="Tarayıcıda aç">${I.external}</button>
            <button class="btn sm" data-act="ft-dev-more" data-ip="${esc(d.ip)}" data-mac="${esc(d.mac || '')}" title="Diğer">${I.more}</button></span></div>`;
        }).join('')}</div>${ftNote('Geçici adresler kaldırıldı. Cihazla çalışmak için “Bu bloğa IP ekle” ile karta kalıcı bir adres ver; yönetim paneli ancak o zaman açılır.')}`
        : `<div class="ft-empty">${I.finder}<b>Cihaz bulunamadı</b><p>Cihazın açık ve kablonun takılı olduğundan emin ol. Hızlı tarama yalnızca bilinen adresleri dener; “Tam blok” ile tekrar dene. Cihaz IP bekliyor olabilir: DHCP sunucusunu başlatıp ona adres ver.</p>
          <div class="ft-row-btns"><button class="btn" data-act="ft-find-full">${I.radar}<span>Tam blokla tara</span></button><button class="btn" data-act="ft-tool" data-t="dhcp">${I.dhcp}<span>DHCP sunucusuna geç</span></button></div></div>`;
    }
    const n = picks.length;
    return `${ftAdminNeed()}${ftBar(`${ftAdChip()}<span class="grow"></span>${seg('ftfind', 'full', [['0', 'Hızlı'], ['1', 'Tam blok']], D.full ? '1' : '0')}
        <button class="btn primary" data-act="ft-find" ${n && a ? '' : 'disabled'}>${I.finder}<span>${n} blokta ara</span></button>`)}
      ${a && a.status !== 'Up' ? `<div class="banner warn">${I.unplugged}<span>${esc(a.name)} kartında kablo takılı görünmüyor. Cihazı doğrudan ya da bir switch üzerinden bağla.</span></div>` : ''}
      ${a && a.dhcp ? ftNote('Bu kart DHCP\'de. Tarama süresince sabit moda alınır, bitince yeniden DHCP\'ye döner.') : ''}
      ${res}
      <div class="ft-sec"><h3>Aranacak bloklar</h3><span class="sub">${D.full ? 'Her blokta 254 adresin hepsi denenir (~3 sn/blok)' : 'Yalnızca fabrika ayarı olarak bilinen adresler denenir'}</span><span class="grow"></span>
        <button class="link" data-act="ft-find-all">${n === FT_FD.length ? 'Hiçbiri' : 'Tümü'}</button></div>
      <div class="ft-blks">${chips}</div>
      ${ftNote('Vela seçtiğin bloklara geçici IP ekler (ör. <span class="mono">192.168.1.237</span>), cihazları arar, sonra bu adresleri kaldırır. Varsayılan şifre denemesi yapılmaz.')}`;
  }

  // ---- 2. switch portu (LLDP / CDP)
  function ftLldpHtml() {
    const P = S.ft.lldp;
    if (P.busy) {
      const left = P.cap ? Math.max(0, P.secs - Math.floor((Date.now() - P.t0) / 1000)) : P.secs;
      const pct = P.cap ? Math.min(100, ((P.secs - left) / P.secs) * 100) : 0;
      return `${ftBar(`<span class="soft">Tüm kablolu kartlar dinleniyor</span><span class="grow"></span><button class="btn" data-act="ft-lldp-stop">${I.check}<span>Şimdi bitir</span></button>`)}
        <div class="ft-busy"><div class="ft-ring" style="--p:${pct}"><b class="mono">${left}</b><small>sn</small></div><div class="ft-busy-t"><b>${P.cap ? 'Switch\'in duyurusu bekleniyor…' : 'Dinleme başlatılıyor…'}</b>
          <small>Yönetilebilir switch'ler LLDP ya da CDP duyurusunu genellikle 30 saniyede bir, Cisco CDP 60 saniyede bir gönderir. Bir duyuru geldiyse “Şimdi bitir” diyebilirsin.</small></div></div>`;
    }
    let res = '';
    if (P.err) res += `<div class="banner err">${I.alert}<span>${esc(P.err)}</span></div>`;
    if (P.res) {
      res += P.res.length ? P.res.map((n) => {
        const kv = [
          ['Port açıklaması', n.portDesc], ['VLAN', n.vlan != null ? String(n.vlan) : ''], ['Ses VLAN\'ı', n.voiceVlan ? String(n.voiceVlan) : ''],
          ['Yönetim adresi', n.mgmt ? `<button class="link mono" data-act="ft-open-web" data-ip="${esc(n.mgmt)}">${esc(n.mgmt)}</button>` : '', true],
          ['Model', n.platform || ''], ['Port hızı', n.mau || ''], ['Çift yönlülük', n.duplex || ''], ['Yetenekler', (n.caps || []).join(', ')],
          ['PoE', n.poe ? 'Destekliyor' : ''], ['VTP alanı', n.vtp || ''], ['Kasa kimliği', n.chassis ? `<span class="mono">${esc(n.chassis)}</span>` : '', true],
        ].filter((x) => x[1]);
        return `<div class="ft-nb"><div class="ft-nb-top"><span class="ft-nb-ico">${I.port}</span><div><small>${esc(n.proto)} · switch</small><b>${esc(n.name || n.chassis || 'Adsız cihaz')}</b></div>
            <div class="ft-nb-port"><small>Port</small><b class="mono">${esc(n.port || '—')}</b></div></div>
          <div class="ft-kv">${kv.map(([k, v, raw]) => `<div><span>${k}</span><b>${raw ? v : esc(v)}</b></div>`).join('')}</div>
          ${n.desc ? `<p class="ft-nb-desc">${esc(n.desc.slice(0, 220))}</p>` : ''}</div>`;
      }).join('') : `<div class="ft-empty">${I.port}<b>Duyuru gelmedi</b><p>Bu kablonun bağlı olduğu switch LLDP/CDP göndermiyor olabilir. Yönetilemeyen (tak-çalıştır) switch'ler ve çoğu modem bu bilgiyi yayınlamaz. Yönetilebilir switch'te LLDP kapalı da olabilir.</p></div>`;
    }
    return `${ftAdminNeed()}${ftBar(`<span class="soft">${P.res ? `Son dinleme: ${relTime(P.t)}` : 'Kabloyu bilgisayara tak ve dinlemeyi başlat'}</span><span class="grow"></span>
        <button class="btn primary" data-act="ft-lldp">${I.port}<span>${P.res ? 'Yeniden dinle' : 'Dinlemeyi başlat'}</span></button>`)}
      ${res}
      ${P.res ? '' : ftNote('Duvardaki prize ya da bir kabloya takıldığında hangi switch\'e, hangi porta ve hangi VLAN\'a gittiğini gösterir. Windows\'un yerleşik paket izleyicisi (pktmon) ile yalnızca LLDP/CDP paketleri dinlenir; başka trafik kaydedilmez.')}`;
  }

  // ---- 3. kablo ve port
  function ftLinkHtml() {
    const L = S.ft.link;
    const a = ftAdapter();
    const btn = L.on ? `<button class="btn pm-stopbtn" data-act="ft-link-stop">${I.x}<span>Durdur</span></button>` : `<button class="btn primary" data-act="ft-link" ${a ? '' : 'disabled'}>${I.cable}<span>İzlemeyi başlat</span></button>`;
    if (!L.on && !L.cur) {
      return `${ftBar(`${ftAdChip()}<span class="grow"></span>${btn}`)}
        <div class="ft-intro">${[['Kopmalar', 'Kablo çıktığında ya da gevşek konnektör yüzünden bağlantı gidip geldiğinde saniyesiyle kaydedilir.'], ['Hız düşüşü', '1 Gb/sn olması gereken bağlantı 100 Mb/sn\'de kalırsa uyarır. Genellikle kablodaki 8 telden biri kopuktur.'], ['Hatalı paketler', 'Parazit, kötü sıkılmış konnektör ya da hasarlı kablo hatalı paket olarak görünür.']].map(([t, d]) => `<div><b>${t}</b><p>${d}</p></div>`).join('')}</div>`;
    }
    if (L.on && !L.cur) return `${ftBar(`${ftAdChip(true)}<span class="grow"></span>${btn}`)}<div class="ft-wait">${I.cable}<span>Ağ kartı okunuyor…</span><span class="spinner"></span></div>`;
    const c = L.cur || {};
    const up = !!c.up && !c.gone;
    const errs = c.gone || !L.base ? 0 : (c.rxErr - L.base.rxErr) + (c.txErr - L.base.txErr);
    const disc = c.gone || !L.base ? 0 : (c.rxDisc - L.base.rxDisc) + (c.txDisc - L.base.txDisc);
    const warns = [];
    if (up && c.speed > 0 && c.speed < 1e9 && /giga|gbe|1000|2\.5g|realtek pcie gbe|i21|i22|ax88179|ASIX/i.test(c.desc || '')) warns.push(`Kart gigabit destekliyor ama bağlantı <b>${ftSpeed(c.speed)}</b>. Kabloyu, konnektörü ya da karşı portu kontrol et; 8 telden biri kopuksa hız 100 Mb/sn'e düşer.`);
    if (up && c.duplex === false) warns.push('Bağlantı <b>yarım çift yönlü</b> (half duplex). Karşı port elle sabitlenmiş olabilir; çarpışmalar ve yavaşlık beklenir.');
    if (errs > 0) warns.push(`İzleme başından beri <b>${errs}</b> hatalı paket. Kablo, konnektör ya da elektriksel parazit olabilir.`);
    if (L.flaps >= 3) warns.push(`Bağlantı <b>${L.flaps} kez</b> koptu. Gevşek konnektör, hasarlı kablo ya da güç tasarrufu ayarı olabilir.`);
    return `${ftBar(`${ftAdChip(L.on)}<span class="grow"></span>${btn}`)}
      <div class="ft-link ${c.gone ? 'gone' : up ? 'up' : 'down'}">
        <div class="ft-link-st"><span class="ft-plug">${I[up ? 'ethernet' : 'unplugged']}</span><div><small>${c.gone ? 'Kart yok' : up ? 'Bağlı' : 'Bağlantı yok'}</small>
          <b>${c.gone ? 'Ağ kartı çıkarıldı' : up ? ftSpeed(c.speed) : 'Kablo takılı değil'}</b><em>${up ? `${c.duplex === false ? 'Yarım' : 'Tam'} çift yönlü · ${L.upSeen ? `${fmtDur(Date.now() - L.upSince)}dir kesintisiz` : `izleme başından beri kesintisiz`}` : L.downAt ? `${fmtDur(Date.now() - L.downAt)} önce koptu` : ''}</em></div></div>
        <div class="ft-mets">
          <div><span>Kopma</span><b class="mono ${L.flaps ? 'r' : ''}">${L.flaps}</b></div>
          <div><span>Hatalı paket</span><b class="mono ${errs ? 'o' : ''}">${errs}</b></div>
          <div><span>Atılan paket</span><b class="mono">${disc}</b></div>
          <div><span>İndirme</span><b class="mono">${up ? ftRate(L.rate ? L.rate.rx : 0) : '—'}</b></div>
          <div><span>Yükleme</span><b class="mono">${up ? ftRate(L.rate ? L.rate.tx : 0) : '—'}</b></div>
        </div></div>
      ${warns.map((w) => `<div class="banner warn">${I.alert}<span>${w}</span></div>`).join('')}
      <div class="ft-sec"><h3>Olaylar</h3><span class="sub">${L.t0 ? `${ftClock(L.t0)}'dan beri izleniyor` : ''}</span></div>
      <div class="ft-log">${L.ev.length ? L.ev.slice(0, 60).map((e) => `<div class="ft-ev ${e.k}"><span class="mono">${ftClock(e.t)}</span><i></i><span>${esc(e.text)}</span></div>`).join('') : '<p class="soft">Henüz bir değişiklik yok. Kabloyu oynatırsan kopmalar burada görünür.</p>'}</div>`;
  }

  // ---- 4. çakışma bekçisi
  function ftWatchHtml() {
    const W = S.ft.watch;
    const a = ftAdapter();
    const ranges = a ? ftRanges(a) : [];
    const btn = W.on ? `<button class="btn pm-stopbtn" data-act="ft-watch-stop">${I.x}<span>Durdur</span></button>` : `<button class="btn primary" data-act="ft-watch" ${ranges.length ? '' : 'disabled'}>${I.conflict}<span>Bekçiyi başlat</span></button>`;
    const conf = Object.entries(W.conflicts);
    const nSeen = Object.keys(W.seen).length;
    let body = '';
    if (W.dup.length) body += `<div class="ft-conf own"><span class="ft-conf-ico">${I.alert}</span><div><b>Bu bilgisayarın adresi çakışıyor</b><p><span class="mono">${esc(W.dup.join(', '))}</span> adresini ağdaki başka bir cihaz da kullanıyor. Windows bu adresi devre dışı bıraktı.</p></div></div>`;
    body += conf.map(([ip, c]) => `<div class="ft-conf"><span class="ft-conf-ico">${I.conflict}</span><div><b class="mono">${esc(ip)}</b><p>${c.macs.length} farklı cihaz bu adresi kullanıyor · ilk görülme ${ftClock(c.t)}</p>
        <div class="ft-macs">${c.macs.map((m) => `<button class="chip mono" data-act="copy" data-text="${esc(m)}" title="Kopyala">${esc(m)}</button>`).join('')}</div></div>
        <button class="btn sm" data-act="ft-open-web" data-ip="${esc(ip)}">${I.external}</button></div>`).join('');
    if (W.on || W.round) {
      if (!conf.length && !W.dup.length) body += `<div class="ft-ok">${I.check}<div><b>${W.on ? 'Şu ana kadar çakışma yok' : 'Çakışma bulunmadı'}</b><p>${nSeen} adres gözlendi · ${W.round} tur. Çakışma bazen dakikalar sonra ortaya çıkar; bekçiyi açık bırakabilirsin.</p></div></div>`;
    } else body += `<div class="ft-intro">${[['Nasıl çalışır?', 'Ağ birkaç saniyede bir yoklanır ve her adresin hangi cihazdan (MAC) yanıt verdiği kaydedilir. Aynı adresten iki farklı cihaz yanıt verdiğinde uyarır.'], ['Belirtisi', 'Bağlantı bir gidip bir geliyorsa, kamera görüntüsü takılıyorsa ya da web paneli bazen başka bir cihazı açıyorsa sebebi çoğunlukla IP çakışmasıdır.'], ['Kapsam', ranges.length ? `Kartın blokları: <span class="mono">${ranges.map((r) => `${r.base}${r.from}–${r.to}`).join(', ')}</span>` : 'Kartta IP adresi yok.']].map(([t, d]) => `<div><b>${t}</b><p>${d}</p></div>`).join('')}</div>`;
    return `${ftBar(`${ftAdChip(W.on)}${W.on ? `<span class="soft">Tur ${W.round} · ${nSeen} adres · ${fmtDur(Date.now() - W.t0)}</span>` : ''}<span class="grow"></span>${btn}`)}${body}
      ${W.ev.length ? `<div class="ft-sec"><h3>Olaylar</h3></div><div class="ft-log">${W.ev.slice(0, 40).map((e) => `<div class="ft-ev warn"><span class="mono">${ftClock(e.t)}</span><i></i><span><b class="mono">${esc(e.ip)}</b> · ${e.macs.length} cihaz: <span class="mono">${esc(e.macs.join(', '))}</span></span></div>`).join('')}</div>` : ''}`;
  }

  // ---- 5. DHCP sunucusu
  function ftDhcpDefaults(a) {
    const H = S.ft.dhcp;
    const ips = a ? realIps(a) : [];
    if (!ips.length) return;
    const x = ips.find((i) => i.ip === H.server) || ips[0];
    if (H.server === x.ip && H.start) return;
    H.server = x.ip;
    H.prefix = x.prefix;
    const base = ftBase(x.ip);
    const host = Number(x.ip.split('.')[3]);
    const [lo, hi] = host >= 100 && host <= 199 ? [200, 249] : [100, 199];
    H.start = base + lo; H.end = base + hi;
  }
  function ftDhcpHtml() {
    const H = S.ft.dhcp;
    const a = ftAdapter();
    const ips = a ? realIps(a) : [];
    if (a && a.dhcp) return `${ftBar(ftAdChip())}<div class="ft-empty">${I.dhcp}<b>Bu kart DHCP'de</b><p>DHCP sunucusu için karta sabit bir IP lazım; dağıtılan adresler o blokta olur. Önce ${esc(a.name)} kartına sabit IP ver (ör. <span class="mono">192.168.1.154/24</span>).</p>
      <div class="ft-row-btns"><button class="btn primary" data-act="ft-goto-adapter">${I.sliders}<span>Kartı ayarla</span></button></div></div>`;
    const btn = H.on ? `<button class="btn pm-stopbtn" data-act="ft-dhcp-stop">${I.x}<span>Durdur</span></button>` : `<button class="btn primary" data-act="ft-dhcp" ${ips.length ? '' : 'disabled'}>${I.dhcp}<span>Dağıtmaya başla</span></button>`;
    const lease = [[1800, '30 dk'], [3600, '1 sa'], [86400, '1 gün']];
    let body = '';
    if (H.err) body += `<div class="banner err">${I.alert}<span>${esc(H.err)}</span></div>`;
    if (H.on) {
      body += `<div class="ft-dh-live"><div class="pm-pulse ft-dh-pulse" aria-hidden="true"><i></i><i></i><span>${I.dhcp}</span></div><div><b>Adres dağıtılıyor</b>
        <small><span class="mono">${esc(H.start)} – ${esc(H.end.split('.')[3])}</span> · sunucu <span class="mono">${esc(H.server)}</span> · ${esc(a ? a.name : '')}</small></div><span class="grow"></span><div class="pm-met g"><span>Dağıtılan</span><b>${H.leases.length}</b></div></div>`;
      body += H.leases.length ? `<div class="ft-sec"><h3>Adres alan cihazlar</h3></div><div class="ft-found">${H.leases.slice().sort((x, y) => (C.parseIP(x.ip) || 0) - (C.parseIP(y.ip) || 0)).map((l) => `<div class="ft-dev"><span class="ft-dev-ico g">${I.device}</span>
          <span class="ft-dev-t"><b class="mono">${esc(l.ip)}</b><small>${l.host ? `${esc(l.host)} · ` : ''}<span class="mono">${esc(l.mac)}</span>${l.vendor ? ` · ${esc(l.vendor)}` : ''} · ${ftClock(l.t)}</small></span>
          <span class="ft-dev-a"><button class="btn sm" data-act="ft-open-web" data-ip="${esc(l.ip)}" title="Tarayıcıda aç">${I.external}</button><button class="btn sm" data-act="ft-dev-more" data-ip="${esc(l.ip)}" data-mac="${esc(l.mac.replace(/:/g, '-'))}" title="Diğer">${I.more}</button></span></div>`).join('')}</div>`
        : `<div class="ft-wait">${I.clock}<span>Cihazların adres istemesi bekleniyor. Cihazı yeniden başlatmak ya da kablosunu çıkarıp takmak işi hızlandırır.</span></div>`;
      const LOGT = { offer: 'adres teklif edildi', ack: 'adres verildi', nak: 'isteği reddedildi', release: 'adresi bıraktı', decline: 'adresi kullanımda buldu', full: 'havuz dolu' };
      if (H.log.length) body += `<div class="ft-sec"><h3>Kayıt</h3></div><div class="ft-log">${H.log.slice(0, 40).map((e) => `<div class="ft-ev ${e.k === 'ack' ? 'up' : e.k === 'nak' || e.k === 'full' || e.k === 'decline' ? 'warn' : ''}"><span class="mono">${ftClock(e.t)}</span><i></i><span><span class="mono">${esc(e.mac || '')}</span>${e.host ? ` (${esc(e.host)})` : ''} ${LOGT[e.k] || e.k}${e.ip ? ` · <span class="mono">${esc(e.ip)}</span>` : ''}</span></div>`).join('')}</div>`;
    } else {
      body += `<div class="banner warn">${I.alert}<span>Yalnızca doğrudan bağlı cihazlarda ya da modemi olmayan, ayrı bir switch'te çalıştır. Kurumsal ya da müşterinin canlı ağında ikinci bir DHCP sunucusu ağı bozar.</span></div>`;
    }
    return `${ftBar(`${ftAdChip(H.on)}${ips.length > 1 ? `<button class="btn sm" data-act="ft-dhcp-server" ${H.on ? 'disabled' : ''} title="Sunucu adresi">${I.router}<span class="mono">${esc(H.server)}</span>${I.chevronDown}</button>` : ''}
      <span class="grow"></span>${H.on ? '' : seg('ftdhcp', 'lease', lease.map(([v, l]) => [String(v), l]), String(H.lease))}${btn}`)}${body}`;
  }

  // ---- 6. yol izleme
  function ftTraceHtml() {
    const T = S.ft.trace;
    const btn = T.busy ? `<button class="btn pm-stopbtn" data-act="ft-trace-stop">${I.x}<span>Durdur</span></button>` : `<button class="btn primary" data-act="ft-trace">${I.route}<span>İzlemeye başla</span></button>`;
    let body = '';
    if (T.err) body += `<div class="banner err">${I.alert}<span>${esc(T.err)}</span></div>`;
    const hops = T.hops;
    if (hops.length) {
      const avg = (h) => { const ok = h.rtt.filter((v) => v >= 0); return ok.length ? ok.reduce((x, y) => x + y, 0) / ok.length : null; };
      const max = Math.max(20, ...hops.map((h) => avg(h) || 0));
      // Gecikmenin kalıcı olarak arttığı ilk durak
      let jump = null;
      const av = hops.map(avg);
      for (let i = 1; i < hops.length; i++) {
        const prev = av.slice(0, i).filter((v) => v != null).pop();
        if (prev == null || av[i] == null) continue;
        const rest = av.slice(i).filter((v) => v != null);
        if (av[i] - prev >= 40 && rest.every((v) => v >= prev + 25)) { jump = { i, prev, now: av[i] }; break; }
      }
      const last = [...hops].reverse().find((h) => h.ip);
      if (T.done || !T.busy) {
        const tail = av[av.length - 1];
        body += `<div class="ft-verdict ${T.reached ? (jump ? 'o' : 'g') : 'r'}"><span>${T.reached ? (jump ? I.alert : I.check) : I.alert}</span><div>
          <b>${T.reached ? `Hedefe ${hops.length} durakta ulaşıldı${tail != null ? ` · ${fmtMs(tail)} ms` : ''}` : T.done ? 'Hedefe ulaşılamadı' : 'İzleme durduruldu'}</b>
          <p>${jump ? `Gecikme ${jump.i + 1}. durakta artıyor: ${fmtMs(jump.prev)} ms → ${fmtMs(jump.now)} ms. ${jump.i <= 2 ? 'Bu yerel ağ ya da modem tarafı.' : 'Bu servis sağlayıcı tarafı.'}` : !T.reached && last ? `Son yanıt ${last.ttl}. duraktan geldi (<span class="mono">${esc(last.ip)}</span>). Sorun büyük olasılıkla bu noktadan sonra başlıyor; hedef ping'i engelliyor da olabilir.` : T.reached ? 'Yol boyunca belirgin bir gecikme artışı yok.' : ''}</p></div></div>`;
      }
      const kind = (h, i) => (!h.ip ? '' : h.ip === T.ip ? 'Hedef' : /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(h.ip) ? (i === 0 ? 'Modem' : 'Özel ağ') : 'İnternet');
      body += `<div class="ft-hops">${hops.map((h, i) => {
        const v = av[i];
        const lossN = h.rtt.filter((x) => x < 0).length;
        return `<div class="ft-hop ${!h.ip ? 'silent' : ''} ${jump && jump.i === i ? 'jump' : ''}"><span class="ft-ttl mono">${h.ttl}</span>
          <span class="ft-hop-t">${h.ip ? `<b class="mono">${esc(h.ip)}</b><small>${h.name ? esc(h.name) : kind(h, i)}${h.name && kind(h, i) ? ` · ${kind(h, i)}` : ''}</small>` : '<b class="soft">Yanıt yok</b><small>Bu durak ping\'e yanıt vermiyor; genellikle sorun değildir</small>'}</span>
          <span class="ft-rtts">${h.rtt.map((x) => `<em class="${x < 0 ? 'x' : msClass(x)}">${x < 0 ? '*' : `${x < 1 ? '<1' : x}`}</em>`).join('')}</span>
          <span class="ft-hbar"><i class="${v == null ? '' : msClass(v)}" style="width:${v == null ? 0 : Math.max(3, (Math.log10(v + 1) / Math.log10(max + 1)) * 100)}%"></i></span>
          <span class="ft-hms mono">${v == null ? '—' : `${fmtMs(v)} ms`}${lossN && h.ip ? `<small>${lossN}/3 kayıp</small>` : ''}</span></div>`;
      }).join('')}${T.busy ? `<div class="ft-hop next"><span class="ft-ttl mono">${hops.length + 1}</span><span class="ft-hop-t"><b class="soft">Sıradaki durak yoklanıyor…</b></span><span class="spinner"></span></div>` : ''}</div>`;
    } else if (T.busy) body += `<div class="ft-wait">${I.route}<span>${T.ip ? `<span class="mono">${esc(T.ip)}</span> adresine` : 'Hedefe'} giden yol çıkarılıyor…</span><span class="spinner"></span></div>`;
    else body += ftNote('Paketin hedefe giderken geçtiği her yönlendiriciyi (durağı) ve oradaki gecikmeyi gösterir. İnternet yavaşsa sorunun senin ağında mı, modemde mi yoksa servis sağlayıcıda mı olduğunu buradan anlarsın.');
    return `${ftBar(`${T.ip && T.hops.length ? `<span class="soft">Hedef <span class="mono">${esc(T.ip)}</span></span>` : ''}<span class="grow"></span>${btn}`)}${body}`;
  }

  // ---- 7. uzaktan bağlan
  const FT_SVC = [[22, 'SSH', 'ssh'], [23, 'Telnet', 'telnet'], [80, 'Web', 'http'], [443, 'Web (HTTPS)', 'https'], [8080, 'Web 8080', 'http'], [8443, 'Web 8443', 'https'], [3389, 'Uzak Masaüstü', 'rdp'], [5900, 'VNC', 'vnc']];
  function ftRemoteHtml() {
    const R2 = S.ft.remote;
    const t = R2.tools || {};
    const open = (p) => R2.ports && R2.ports.find((x) => x.port === p && x.open);
    const svc = FT_SVC.map(([port, name, kind]) => {
      const st = !R2.ports ? '' : open(port) ? 'open' : 'closed';
      const act = kind === 'vnc' ? '' : `data-act="ft-connect" data-k="${kind}" data-p="${port}"`;
      return `<button class="ft-svc ${st}" ${act} ${kind === 'vnc' ? 'disabled' : ''}><span class="ft-svc-ico">${I[kind === 'rdp' ? 'computer' : kind === 'http' || kind === 'https' ? 'globe' : kind === 'vnc' ? 'eye' : 'terminal']}</span>
        <span><b>${name}</b><small class="mono">port ${port}</small></span><em>${st === 'open' ? 'Yanıt veriyor' : st === 'closed' ? 'Yanıt yok' : ''}</em></button>`;
    }).join('');
    const tl = [
      t.ssh ? `ssh <b>${/OpenSSH/i.test(t.ssh) ? 'Windows' : 'bulundu'}</b>` : 'ssh <b class="r">yok</b>',
      t.telnet ? 'telnet <b>bulundu</b>' : `telnet <b class="r">kurulu değil</b> <button class="link" data-act="ft-telnet-install" ${R2.tInst ? 'disabled' : ''}>${R2.tInst ? 'Kuruluyor…' : 'Kur'}</button>`,
      t.putty ? 'PuTTY <b>bulundu</b>' : '',
    ].filter(Boolean).join(' · ');
    return `${ftBar(`${seg('ftremote', 'prefer', [['vela', 'Vela içinde'], ['win', 'Windows Terminal'], ...(t.putty ? [['putty', 'PuTTY']] : [])], R2.prefer)}<span class="grow"></span>
        <button class="btn primary" data-act="ft-remote-check" ${R2.busy ? 'disabled' : ''}>${R2.busy ? '<span class="spinner"></span>' : I.search}<span>Servisleri kontrol et</span></button>`)}
      <div class="ft-svcs">${svc}</div>
      <p class="ft-note">${I.terminal}<span>${R2.tools ? tl : 'Araçlar algılanıyor…'}</span></p>
      ${ftNote('“Servisleri kontrol et” cihazda hangi bağlantıların açık olduğunu gösterir. Kapalı görünse de bir karta tıklayarak bağlanmayı deneyebilirsin.')}`;
  }

  // ---- 8. Wake-on-LAN
  const macNorm = (m) => { const h = String(m || '').replace(/[^0-9a-f]/gi, ''); return h.length === 12 ? h.toUpperCase().match(/../g).join('-') : ''; };
  function ftWolHtml() {
    const W = S.ft.wol;
    const devs = ((S.scan.res && S.scan.res.devices) || []).filter((d) => d.mac);
    return `${ftBar(`${devs.length ? `<button class="btn" data-act="ft-wol-pick">${I.devices}<span>Ağdaki cihazlardan seç</span>${I.chevronDown}</button>` : ''}<span class="grow"></span>
        <button class="btn primary" data-act="ft-wol">${I.sun}<span>Uyandır</span></button>`)}
      ${W.recent.length ? `<div class="ft-sec"><h3>Son uyandırılanlar</h3></div><div class="ft-found">${W.recent.map((r) => `<div class="ft-dev"><span class="ft-dev-ico y">${I.sun}</span>
          <span class="ft-dev-t"><b>${esc(r.name || r.mac)}</b><small><span class="mono">${esc(r.mac)}</span> · ${relTime(r.t)}</small></span>
          <span class="ft-dev-a"><button class="btn sm primary" data-act="ft-wol-again" data-mac="${esc(r.mac)}">${I.sun}<span>Uyandır</span></button><button class="btn sm" data-act="ft-wol-del" data-mac="${esc(r.mac)}" title="Listeden çıkar">${I.trash}</button></span></div>`).join('')}</div>` : ''}
      <div class="ft-intro">${[['Ne gerekir?', 'Cihazın BIOS/UEFI ayarında Wake-on-LAN açık olmalı, cihaz kabloyla bağlı ve fişe takılı olmalı.'], ['Nereye gider?', 'Sihirli paket bu bilgisayarın bağlı olduğu tüm ağlara yayın olarak gönderilir. Router arkasındaki başka bir ağa geçmez.'], ['MAC nereden?', 'Cihaz açıkken Ağdaki Cihazlar taramasında görünür. Bir kez uyandırdığın cihaz bu listede kalır.']].map(([t2, d]) => `<div><b>${t2}</b><p>${d}</p></div>`).join('')}</div>`;
  }

  // ---- 9. saha raporu
  function ftReportPanel() {
    const P = S.ft.rep;
    const sec = [['net', 'Ağ kartları ve IP\'ler'], ['speed', 'İnternet ve hız testi'], ['dev', 'Ağdaki cihazlar'], ['pm', 'Ping İzleyici'], ['kit', 'Saha Kiti bulguları'], ['ph', 'Fotoğraflar']];
    return `<div class="ft-rep">
      <div class="ft-rep-side"><div class="ft-sec"><h3>Rapora ekle</h3></div>
        <div class="card list ft-rep-secs">${sec.map(([k, l]) => `<label class="toggle-row"><span><b>${l}</b><small>${esc(ftRepSub(k))}</small></span><input type="checkbox" class="switch" data-act="ft-rep-sec" data-k="${k}" ${P.sec[k] ? 'checked' : ''}></label>`).join('')}</div>
        <div class="ft-row-btns"><button class="btn primary" data-act="ft-pdf" ${P.busy ? 'disabled' : ''}>${P.busy ? '<span class="spinner"></span>' : I.download}<span>PDF olarak kaydet</span></button></div></div>
      <div class="ft-rep-prev"><div class="ft-a4"><iframe id="ft-rep-frame" title="Rapor önizlemesi" tabindex="-1" srcdoc="${esc(ftReportHtml())}"></iframe></div></div>
    </div>`;
  }
  function ftRepSub(k) {
    const F = S.ft;
    if (k === 'net') return `${ftAdapters().filter((a) => a.status === 'Up').length} bağlı kart`;
    if (k === 'ph') return F.rep.photos.length ? `${F.rep.photos.length} fotoğraf` : 'Fotoğraf eklenmedi';
    if (k === 'speed') return S.speed.history[0] ? `Son test ${relTime(S.speed.history[0].time)}` : 'Hız testi yapılmadı';
    if (k === 'dev') return S.scan.res ? `${S.scan.res.devices.length} cihaz · ${relTime(S.scan.res.time)}` : 'Tarama yapılmadı';
    if (k === 'pm') return S.pm.targets.length ? `${S.pm.targets.length} hedef${S.pm.ev.length ? ` · ${S.pm.ev.length} olay` : ''}` : 'İzlenen cihaz yok';
    const n = [F.find.res && 'cihaz bulma', F.lldp.res && 'switch portu', F.link.cur && 'kablo', F.watch.round && 'çakışma', F.dhcp.leases.length && 'DHCP', F.trace.hops.length && 'yol izleme'].filter(Boolean);
    return n.length ? n.join(', ') : 'Henüz bulgu yok';
  }
  function ftReportHtml(full) {
    const F = S.ft, P = F.rep;
    const e = esc;
    const now = new Date();
    const tbl = (head, rows) => rows.length ? `<table><thead><tr>${head.map((h) => `<th>${e(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '';
    const m = (v) => `<span class="m">${e(v)}</span>`;
    const parts = [];
    if (P.sec.net) {
      const rows = ftAdapters().filter((a) => a.status === 'Up' || realIps(a).length).map((a) => [`<b>${e(a.name)}</b><br><small>${e(a.desc || '')}</small>`, realIps(a).map((x) => m(`${x.ip}/${x.prefix}`)).join('<br>') || '—', m(gwOf(a) || '—'), a.dns.length ? a.dns.map(m).join('<br>') : '—', `${a.dhcp ? 'DHCP' : 'Sabit'}<br><small>${e(a.status === 'Up' ? a.speed || '' : 'Bağlı değil')}</small>`]);
      if (rows.length) parts.push(`<h2>Ağ kartları</h2>${tbl(['Kart', 'IP adresleri', 'Ağ geçidi', 'DNS', 'Tür'], rows)}`);
    }
    if (P.sec.speed) {
      const h = S.speed.history[0];
      const pub = S.tools.pubIp;
      if (h || pub) parts.push(`<h2>İnternet</h2><div class="kpis">${h ? [['İndirme', `${String(h.down).replace('.', ',')} Mb/sn`], ['Yükleme', `${String(h.up).replace('.', ',')} Mb/sn`], ['Gecikme', `${h.ping} ms`], ['Dalgalanma', `${h.jitter} ms`]].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('') : ''}${pub ? `<div><span>Genel IP</span><b class="m">${e(pub)}</b></div>` : ''}</div>${h ? `<p class="note">Hız testi: ${e(new Date(h.time).toLocaleString(LOC()))}</p>` : ''}`);
    }
    if (P.sec.dev && S.scan.res && S.scan.res.devices.length) {
      const a = S.adapters.find((x) => x.ifIndex === S.scan.res.ifIndex) || internetAdapter();
      const devs = [...S.scan.res.devices].sort((x, y) => (C.parseIP(x.ip) || 0) - (C.parseIP(y.ip) || 0)).slice(0, 150);
      parts.push(`<h2>Ağdaki cihazlar <small>${devs.length} cihaz · ${e(S.scan.res.range.label || '')} · ${e(new Date(S.scan.res.time).toLocaleString(LOC()))}</small></h2>${tbl(['IP', 'MAC', 'Cihaz', 'Yanıt'], devs.map((d) => { const inf = a ? devInfo(d, a) : { t: d.name || '' }; return [m(d.ip), m(d.mac || '—'), e(inf.t || ''), d.ms < 0 ? '—' : `${d.ms} ms`]; }))}`);
    }
    if (P.sec.pm && S.pm.targets.length) {
      const rows = S.pm.targets.map((t) => { const d = S.pm.data[t.id] || { sent: 0, recv: 0 }; const s = pmStats(t.id); return [`<b>${e(t.name || t.host)}</b>${t.name ? `<br>${m(t.host)}` : ''}`, `${d.recv}/${d.sent}`, fmtPct(s.loss), s.avg == null ? '—' : `${fmtMs(s.avg)} ms`, s.outs ? `${s.outs} kez · ${fmtDur(s.outMs)}` : 'Yok']; });
      parts.push(`<h2>Ping izleme <small>${S.pm.t0 ? `${e(new Date(S.pm.t0).toLocaleString(LOC()))}'dan itibaren` : ''}</small></h2>${tbl(['Cihaz', 'Yanıt', 'Kayıp', 'Ortalama', 'Kesinti'], rows)}
        ${S.pm.ev.length ? `<h3>Olaylar</h3>${tbl(['Zaman', 'Cihaz', 'Olay'], S.pm.ev.slice(0, 40).reverse().map((v) => { const t = S.pm.targets.find((x) => x.id === v.id) || { host: '?' }; return [m(ftClock(v.t)), e(t.name || t.host), v.k === 'down' ? '<span class="bad">Yanıt vermedi</span>' : `Geri geldi · ${e(fmtDur(v.dur))} kesinti`]; }))}` : ''}`);
    }
    if (P.sec.kit) {
      if (F.find.res && F.find.res.length) parts.push(`<h2>Fabrika ayarlı cihaz araması</h2>${tbl(['IP', 'MAC', 'Not'], F.find.res.map((d) => [m(d.ip), m(d.mac || '—'), e(FT_HINT[d.ip] || '')]))}`);
      if (F.lldp.res && F.lldp.res.length) parts.push(`<h2>Switch portu</h2>${tbl(['Switch', 'Port', 'VLAN', 'Yönetim', 'Model'], F.lldp.res.map((n) => [`<b>${e(n.name || n.chassis || '')}</b><br><small>${e(n.proto)}</small>`, `${m(n.port || '')}${n.portDesc ? `<br><small>${e(n.portDesc)}</small>` : ''}`, e(n.vlan != null ? String(n.vlan) : '—'), m(n.mgmt || '—'), e(n.platform || (n.desc || '').slice(0, 60))]))}`);
      if (F.link.cur && !F.link.cur.gone) {
        const L = F.link, c = L.cur;
        const errs = L.base ? (c.rxErr - L.base.rxErr) + (c.txErr - L.base.txErr) : 0;
        parts.push(`<h2>Kablo ve port</h2><div class="kpis"><div><span>Kart</span><b>${e(c.name)}</b></div><div><span>Hız</span><b>${c.up ? ftSpeed(c.speed) : 'Bağlı değil'}</b></div><div><span>Kopma</span><b>${L.flaps}</b></div><div><span>Hatalı paket</span><b>${errs}</b></div></div>
          ${L.ev.length ? tbl(['Zaman', 'Olay'], L.ev.slice(0, 30).reverse().map((v) => [m(ftClock(v.t)), e(v.text)])) : ''}`);
      }
      if (F.watch.round) {
        const conf = Object.entries(F.watch.conflicts);
        parts.push(`<h2>IP çakışma kontrolü</h2>${conf.length ? tbl(['IP', 'Bu adresi kullanan cihazlar (MAC)'], conf.map(([ip, c]) => [m(ip), c.macs.map(m).join(', ')])) : `<p>${Object.keys(F.watch.seen).length} adres ${F.watch.round} tur boyunca gözlendi, çakışma bulunmadı.</p>`}`);
      }
      if (F.dhcp.leases.length) parts.push(`<h2>DHCP ile verilen adresler</h2>${tbl(['IP', 'MAC', 'Cihaz adı'], F.dhcp.leases.map((l) => [m(l.ip), m(l.mac), e(l.host || l.vendor || '')]))}`);
      if (F.trace.hops.length) parts.push(`<h2>Yol izleme <small>${m(F.trace.host)}${F.trace.ip && F.trace.ip !== F.trace.host ? ` (${m(F.trace.ip)})` : ''}</small></h2>${tbl(['#', 'Durak', 'Gecikme'], F.trace.hops.map((h) => [String(h.ttl), h.ip ? `${m(h.ip)}${h.name ? `<br><small>${e(h.name)}</small>` : ''}` : '<small>Yanıt yok</small>', h.rtt.map((x) => (x < 0 ? '*' : `${x} ms`)).join(' · ')]))}`);
    }
    if (P.sec.ph && P.photos.length) parts.push(`<h2>Fotoğraflar <small>${P.photos.length} fotoğraf</small></h2><div class="phs">${P.photos.map((p) => { const src = (full && full[p.id]) || PH[p.id] || ''; return src ? `<figure><img src="${src}" alt="">${p.cap ? `<figcaption>${e(p.cap)}</figcaption>` : ''}</figure>` : ''; }).join('')}</div>`);
    const css = `@page{size:A4;margin:16mm 15mm 18mm}*{box-sizing:border-box}body{margin:0;font:10pt/1.5 "Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;color:#1d1d1f;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      header{display:flex;align-items:flex-end;justify-content:space-between;padding-bottom:12px;border-bottom:2px solid #1d1d1f;margin-bottom:16px}header .wm{height:26px;color:#0A84FF}header .wm svg{height:100%;width:auto;fill:currentColor}
      header h1{font:600 20pt/1.1 "Segoe UI Variable Display","Segoe UI",sans-serif;margin:6px 0 0;letter-spacing:-.02em}header .d{text-align:right;color:#6e6e73;font-size:9pt}
      .meta{display:grid;grid-template-columns:1fr 1fr;gap:6px 24px;margin-bottom:12px}.meta div span{display:block;color:#6e6e73;font-size:8pt;text-transform:uppercase;letter-spacing:.06em}.meta div b{font-weight:600}
      .notes{background:#f5f5f7;border-radius:10px;padding:10px 12px;white-space:pre-wrap;margin-bottom:6px}
      h2{font:600 12.5pt "Segoe UI Variable Display","Segoe UI",sans-serif;margin:20px 0 8px;break-after:avoid}h2 small{font-weight:400;color:#6e6e73;font-size:9pt;margin-left:6px}h3{font-size:10pt;margin:12px 0 6px}
      table{width:100%;border-collapse:collapse;font-size:9pt;break-inside:auto}th{text-align:left;font-weight:600;color:#6e6e73;font-size:8pt;text-transform:uppercase;letter-spacing:.04em;border-bottom:1px solid #d2d2d7;padding:5px 8px 5px 0}
      td{border-bottom:1px solid #ececf0;padding:5px 8px 5px 0;vertical-align:top}tr{break-inside:avoid}small{color:#6e6e73}.m{font-family:"Cascadia Mono",Consolas,monospace;font-size:8.6pt}.bad{color:#d70015;font-weight:600}
      .kpis{display:flex;gap:8px;flex-wrap:wrap}.kpis div{flex:1;min-width:90px;background:#f5f5f7;border-radius:10px;padding:8px 12px}.kpis span{display:block;font-size:8pt;color:#6e6e73}.kpis b{font-size:12pt;font-weight:600}
      .note{color:#6e6e73;font-size:8.5pt;margin:6px 0 0}footer{margin-top:28px;padding-top:8px;border-top:1px solid #d2d2d7;color:#86868b;font-size:8pt;display:flex;justify-content:space-between}.empty{color:#86868b;padding:30px 0;text-align:center}
      .end{break-inside:avoid}.sig{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:40px;break-inside:avoid}.sig div{border-top:1px solid #1d1d1f;padding-top:6px;font-size:8.5pt;color:#6e6e73}.phs{display:grid;grid-template-columns:1fr 1fr;gap:10px}.phs figure{margin:0;break-inside:avoid}.phs img{width:100%;max-height:85mm;object-fit:contain;background:#f5f5f7;border-radius:8px;display:block}.phs figcaption{font-size:8.5pt;color:#6e6e73;margin-top:4px}@media screen{body{padding:16mm 15mm}}`;
    return `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>Saha raporu</title><style>${css}</style></head><body>
      <header><div><div class="wm">${WORDMARK}</div><h1>Saha Raporu</h1></div><div class="d">${e(now.toLocaleDateString(LOC(), { day: 'numeric', month: 'long', year: 'numeric' }))}<br>${e(now.toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit' }))}</div></header>
      <div class="meta"><div><span>Müşteri / saha</span><b>${e(P.site || '—')}</b></div><div><span>Teknisyen</span><b>${e(P.tech || '—')}</b></div></div>
      ${P.notes.trim() ? `<div class="notes">${e(P.notes.trim())}</div>` : ''}
      ${parts.join('') || '<p class="empty">Rapora eklenecek bölüm seçilmedi.</p>'}
      <div class="end"><div class="sig"><div>Teknisyen imzası</div><div>Müşteri imzası</div></div>
      <footer><span>Vela ile hazırlandı</span><span>${e(now.toLocaleString(LOC()))}</span></footer></div></body></html>`;
  }
  let ftRepT = 0;
  function ftRepRefresh() {
    clearTimeout(ftRepT);
    ftRepT = setTimeout(() => { const f = $('#ft-rep-frame'); if (f) f.srcdoc = ftReportHtml(); ftA4Fit(); }, 350);
  }
  // Önizleme gerçek A4 genişliğinde (794 px) çizilir, kutuya sığacak kadar küçültülür
  function ftA4Fit() {
    const box = $('.ft-a4');
    if (box) box.style.setProperty('--k', String(box.clientWidth / 794));
  }
  window.addEventListener('resize', () => { if (S.view === 'field' && S.ft.tool === 'report') ftA4Fit(); });

  // ---- giriş kutuları
  document.addEventListener('input', (ev) => {
    const k = ev.target && ev.target.dataset && ev.target.dataset.ft;
    if (!k) return;
    const [g, f] = k.split('.');
    S.ft[g][f] = ev.target.value;
    if (g === 'rep') { ftRepRefresh(); if (f !== 'notes') ftSaveSoon(); }
    if (g === 'remote' && f === 'host') { S.ft.remote.ports = null; paint('#ft-live', ftLiveHtml()); }
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' || !ev.target || !ev.target.dataset || !ev.target.dataset.ftEnter) return;
    ev.preventDefault();
    const fn = newActions3[ev.target.dataset.ftEnter];
    if (fn) fn(ev.target);
  });
  let ftSaveT = 0;
  const ftSaveSoon = () => { clearTimeout(ftSaveT); ftSaveT = setTimeout(ftSave, 800); };
  // Bekleme ve süre sayaçları için saniyelik yenileme
  setInterval(() => { if (S.view === 'field' && (S.ft.lldp.busy || S.ft.link.on || S.ft.watch.on)) paint('#ft-live', ftLiveHtml()); }, 1000);

  // ---- işlemler
  function ftGo(tool, prep) {
    S.ft.tool = tool;
    if (prep) prep();
    ftSave();
    if (S.view !== 'field') setView('field'); else renderView();
  }
  async function ftStartJob(a, tgt) {
    const r = await api.ftStart(a);
    if (!r || !r.ok) {
      tgt.busy = false; tgt.on = false;
      if (r && r.admin) adminSheet(); else toast((r && r.error) || 'Başlatılamadı', 'err');
      ftPaint();
      return false;
    }
    return true;
  }
  function ftConnect(kind, host, port) {
    if (kind === 'http' || kind === 'https') { openPanel(`${kind}://${host}${port && port !== 80 && port !== 443 ? `:${port}` : ''}`, { force: true }); return; }
    const R2 = S.ft.remote;
    if ((kind === 'ssh' || kind === 'telnet') && R2.prefer === 'vela') { termSsh({ kind, host, user: kind === 'ssh' ? R2.user : '', port: port && port !== (kind === 'ssh' ? 22 : 23) ? port : 0 }); return; }
    api.ftLaunch({ kind, host, port, user: kind === 'ssh' ? R2.user : '', prefer: R2.prefer }).then((r) => {
      if (r && r.ok) { toast(`${kind === 'rdp' ? 'Uzak Masaüstü' : kind.toUpperCase()} açılıyor: ${host}`, 'ok', 2500); ftRemember(host); return; }
      if (r && r.need === 'telnet') confirmSheet({ title: 'Telnet istemcisi kurulu değil', text: 'Windows\'un kendi Telnet istemcisi birkaç saniyede kurulabilir. Kurulsun mu?', ok: 'Kur' }).then((y) => y && newActions3['ft-telnet-install']());
      else toast((r && r.error) || 'Açılamadı', 'err');
    });
  }
  function ftRemember(host) {
    const R2 = S.ft.remote;
    R2.recent = [host, ...R2.recent.filter((h) => h !== host)].slice(0, 12);
    ftSave();
  }
  async function ftWake(mac, name) {
    const m = macNorm(mac);
    if (!m) { toast('Geçerli bir MAC adresi yaz: 00-1A-2B-3C-4D-5E', 'info'); return; }
    const r = await api.ftWake({ mac: m });
    if (!r || !r.ok) { toast((r && r.error) || 'Gönderilemedi', 'err'); return; }
    const W = S.ft.wol;
    const prev = W.recent.find((x) => x.mac === m);
    W.recent = [{ mac: m, name: name || (prev && prev.name) || '', t: Date.now() }, ...W.recent.filter((x) => x.mac !== m)].slice(0, 30);
    ftSave();
    toast(`Uyandırma paketi gönderildi: ${name || m}`, 'ok');
    ftPaint();
  }
  function ftDevMenu(el, ip, mac) {
    openMenu(el, [
      { head: ip },
      { icon: I.globe, label: 'Paneli aç', sub: 'Vela içinde', run: () => { const b = bkByHost(ip); openPanel(b ? bkUrl(b) : `http://${ip}`, { force: true }); } },
      { icon: I.book, label: bkByHost(ip) ? 'Cihaz Defterinde göster' : 'Cihaz Defterine ekle', run: () => bkAddFrom({ ip, mac: mac || '', model: FT_HINT[ip] || '' }) },
      { icon: I.terminal, label: 'Uzaktan bağlan…', sub: 'SSH, Telnet, Web', run: () => ftGo('remote', () => { S.ft.remote.host = ip; S.ft.remote.ports = null; setTimeout(() => newActions3['ft-remote-check'](), 60); }) },
      { icon: I.timeline, label: 'Ping İzleyici\'ye ekle', run: () => { pmAdd([{ host: ip, name: FT_HINT[ip] || '' }]); setView('pingmon'); } },
      { icon: I.route, label: 'Yol izle', run: () => ftGo('trace', () => { S.ft.trace.host = ip; setTimeout(() => newActions3['ft-trace'](), 60); }) },
      ...(mac ? [{ icon: I.sun, label: 'Uyandır (Wake-on-LAN)', run: () => ftWake(mac, devNames()[mac] || '') }] : []),
      { icon: I.copy, label: 'IP adresini kopyala', run: () => copyText(ip, `Kopyalandı: ${ip}`) },
      ...(mac ? [{ icon: I.copy, label: 'MAC adresini kopyala', run: () => copyText(mac, `Kopyalandı: ${mac}`) }] : []),
    ]);
  }

  Object.assign(newActions3, {
    'ft-tool': (el) => { S.ft.tool = el.dataset.t; ftSave(); renderView(); if (S.ft.tool === 'remote' && !S.ft.remote.tools) api.ftTools().then((t) => { S.ft.remote.tools = t; ftPaint(); }); },
    'ft-ad': (el) => openMenu(el, [{ head: 'Ağ kartı' }, ...ftAdapters().map((a) => ({ icon: I[kindOf(a) === 'wifi' ? 'wifi' : 'ethernet'], label: a.name, sub: a.status === 'Up' ? primaryIp(a) || 'Adres yok' : 'Bağlı değil', check: ftAdapter() && ftAdapter().ifIndex === a.ifIndex, run: () => { S.ft.ifx = a.ifIndex; S.ft.dhcp.start = ''; S.ft.dhcp.server = ''; if (S.ft.tool === 'dhcp') ftDhcpDefaults(a); renderView(); } }))]),
    // 1
    'ft-find-pick': (el) => { const D = S.ft.find; const p = new Set(D.picks || FT_FD.map((x) => x[0])); const b = el.dataset.b; if (p.has(b)) p.delete(b); else p.add(b); D.picks = FT_FD.map((x) => x[0]).filter((x) => p.has(x)); ftSave(); ftPaint(); },
    'ft-find-all': () => { const D = S.ft.find; D.picks = (D.picks || FT_FD).length === FT_FD.length ? [] : FT_FD.map((x) => x[0]); ftSave(); ftPaint(); },
    'ft-find-full': () => { S.ft.find.full = true; ftSave(); newActions3['ft-find'](); },
    'ft-find': async () => {
      const D = S.ft.find;
      const a = ftAdapter();
      if (!a || D.busy) return;
      if (!S.isAdmin) { adminSheet(); return; }
      const picks = D.picks || FT_FD.map((x) => x[0]);
      Object.assign(D, { busy: true, res: null, err: '', dup: [], warn: [], stage: '', n: 0, of: picks.length, base: '' });
      ftPaint();
      ftStartJob({ id: 'find', kind: 'find', ifIndex: a.ifIndex, full: D.full, subnets: FT_FD.filter((x) => picks.includes(x[0])).map(([base, , cands]) => ({ base, host: 237, cands })) }, D);
    },
    'ft-find-stop': () => { api.ftStop({ id: 'find' }); S.ft.find.stage = 'clean'; ftPaint(); },
    'ft-join': (el) => {
      const ip = el.dataset.ip;
      const a = ftAdapter();
      if (!a) return;
      const base = ftBase(ip);
      const used = new Set([ip, ...((S.ft.find.res || []).map((d) => d.ip))]);
      const mine = [154, 237, 199, 250].map((h) => base + h).find((x) => !used.has(x));
      const cfg = adapterToConfig(a);
      if (cfg.ips.some((x) => ftBase(x.ip) === base)) { toast('Bu kartta zaten bu bloktan bir adres var', 'info'); return; }
      const next = cfg.mode === 'dhcp' ? { ...cfg, mode: 'static', ips: [{ ip: mine, prefix: 24 }], gateway: '', dnsMode: 'auto', dns: [] } : { ...cfg, ips: [...cfg.ips, { ip: mine, prefix: 24 }] };
      applyFlow(a, next, `Saha Kiti: ${base}x bloğu`).then((ok) => { if (ok) toast(`${mine} eklendi. ${ip} artık erişilebilir`, 'ok', 5000); });
    },
    'ft-open-web': (el) => openPanel(`http://${el.dataset.ip}`, { force: true }),
    'ft-book': (el) => bkAddFrom({ ip: el.dataset.ip, mac: el.dataset.mac || '', name: el.dataset.name || '' }),
    'ft-dev-more': (el) => ftDevMenu(el, el.dataset.ip, el.dataset.mac),
    // 2
    'ft-lldp': async () => { const P = S.ft.lldp; if (P.busy) return; if (!S.isAdmin) { adminSheet(); return; } Object.assign(P, { busy: true, cap: false, res: null, err: '', secs: 65 }); ftPaint(); ftStartJob({ id: 'lldp', kind: 'lldp', secs: 65 }, P); },
    'ft-lldp-stop': () => api.ftStop({ id: 'lldp' }),
    // 3
    'ft-link': async () => { const L = S.ft.link; const a = ftAdapter(); if (!a || L.on) return; Object.assign(L, { on: true, cur: null, ev: [], t0: Date.now(), base: null, rate: null, flaps: 0, upSince: 0, downAt: 0, err: '', lastSpeed: 0, ifIndex: a.ifIndex }); ftPaint(); ftStartJob({ id: 'link', kind: 'link', ifIndex: a.ifIndex }, L); },
    'ft-link-stop': () => { api.ftStop({ id: 'link' }); S.ft.link.on = false; ftPaint(); },
    // 4
    'ft-watch': async () => {
      const W = S.ft.watch; const a = ftAdapter(); if (!a || W.on) return;
      Object.assign(W, { on: true, round: 0, seen: {}, conflicts: {}, dup: [], ev: [], t0: Date.now() });
      ftPaint();
      ftStartJob({ id: 'watch', kind: 'watch', ifIndex: a.ifIndex, ranges: ftRanges(a), every: 8 }, W);
    },
    'ft-watch-stop': () => { api.ftStop({ id: 'watch' }); S.ft.watch.on = false; ftPaint(); },
    // 5
    'ft-dhcp': async () => {
      const H = S.ft.dhcp; const a = ftAdapter(); if (!a || H.on) return;
      ftDhcpDefaults(a);
      const x = realIps(a).find((i) => i.ip === H.server);
      if (!x) { toast('Karta önce sabit bir IP ver', 'info'); return; }
      const mask = C.info(x.ip, x.prefix).mask;
      const dns = String(H.dns || '').split(/[\s,;]+/).filter((d) => C.parseIP(d) !== null);
      H.err = '';
      const r = await api.ftDhcpStart({ server: H.server, mask, start: H.start.trim(), end: H.end.trim(), router: H.router.trim(), dns, lease: Number(H.lease) || 3600 });
      if (!r || !r.ok) { H.err = (r && r.error) || 'Başlatılamadı'; ftPaint(); return; }
      Object.assign(H, { on: true, leases: [], log: [] });
      ftSave(); renderView(); renderSidebar();
    },
    'ft-dhcp-stop': async () => { await api.ftDhcpStop(); S.ft.dhcp.on = false; renderView(); renderSidebar(); },
    'ft-dhcp-server': (el) => { const a = ftAdapter(); if (!a) return; openMenu(el, [{ head: 'Sunucu adresi' }, ...realIps(a).map((x) => ({ label: `${x.ip}/${x.prefix}`, check: S.ft.dhcp.server === x.ip, run: () => { S.ft.dhcp.server = x.ip; S.ft.dhcp.start = ''; ftDhcpDefaults(a); renderView(); } }))]); },
    'ft-goto-adapter': () => { const a = ftAdapter(); if (a) { S.selIf = a.ifIndex; setView('adapter'); } },
    // 6
    'ft-trace-target': (el) => { S.ft.trace.host = el.dataset.v; const i = $('#ft-trace-host'); if (i) i.value = el.dataset.v; newActions3['ft-trace'](); },
    'ft-trace': async () => {
      const T = S.ft.trace;
      const host = String(T.host || '').trim();
      if (!host) { toast('Bir hedef yaz', 'info'); const i = $('#ft-trace-host'); if (i) i.focus(); return; }
      if (T.busy) await api.ftStop({ id: T.id });
      Object.assign(T, { id: `tr${Date.now().toString(36)}`, busy: true, hops: [], ip: '', done: false, reached: false, err: '', host });
      ftPaint();
      ftStartJob({ id: T.id, kind: 'trace', host, max: 30 }, T);
    },
    'ft-trace-stop': () => { api.ftStop({ id: S.ft.trace.id }); S.ft.trace.busy = false; ftPaint(); },
    // 7
    'ft-remote-pick': (el) => { S.ft.remote.host = el.dataset.v; S.ft.remote.ports = null; const i = $('#ft-remote-host'); if (i) i.value = el.dataset.v; newActions3['ft-remote-check'](); },
    'ft-remote-check': async () => {
      const R2 = S.ft.remote;
      const host = String(R2.host || '').trim();
      if (!host) { toast('Cihazın adresini yaz', 'info'); const i = $('#ft-remote-host'); if (i) i.focus(); return; }
      if (!R2.tools) api.ftTools().then((t) => { R2.tools = t; ftPaint(); });
      R2.busy = true; ftPaint();
      const r = await api.portCheck({ host, ports: FT_SVC.map((x) => x[0]) });
      R2.busy = false;
      if (r && r.ok) { R2.ports = r.data.ports; ftRemember(host); } else toast((r && r.error) || 'Kontrol edilemedi', 'err');
      ftPaint();
    },
    'ft-connect': (el) => {
      const host = String(S.ft.remote.host || '').trim();
      if (!host) { toast('Cihazın adresini yaz', 'info'); return; }
      ftConnect(el.dataset.k, host, Number(el.dataset.p));
    },
    'ft-telnet-install': async () => {
      const R2 = S.ft.remote;
      if (!S.isAdmin) { adminSheet(); return; }
      R2.tInst = true; ftPaint();
      toast('Telnet istemcisi kuruluyor…', 'info', 3000);
      const r = await api.ftTelnetInstall();
      R2.tInst = false;
      R2.tools = await api.ftTools();
      toast(r && r.ok ? 'Telnet istemcisi kuruldu' : (r && r.error) || 'Kurulamadı', r && r.ok ? 'ok' : 'err');
      ftPaint();
    },
    // 8
    'ft-wol': () => ftWake(S.ft.wol.mac, (S.ft.wol.name || '').trim()),
    'ft-wol-again': (el) => ftWake(el.dataset.mac),
    'ft-wol-del': (el) => { S.ft.wol.recent = S.ft.wol.recent.filter((x) => x.mac !== el.dataset.mac); ftSave(); ftPaint(); },
    'ft-wol-pick': (el) => {
      const nm = devNames();
      const a = S.adapters.find((x) => S.scan.res && x.ifIndex === S.scan.res.ifIndex) || internetAdapter();
      openMenu(el, ((S.scan.res && S.scan.res.devices) || []).filter((d) => d.mac).slice(0, 50).map((d) => ({ icon: I.device, label: nm[d.mac] || (a ? devInfo(d, a).t : d.ip), sub: `${d.ip} · ${d.mac}`, run: () => {
        S.ft.wol.mac = d.mac; S.ft.wol.name = nm[d.mac] || '';
        const i = $('#ft-wol-mac'); if (i) i.value = d.mac;
        const j = $('#ft-wol-name'); if (j) j.value = S.ft.wol.name;
      } })));
    },
    // 9
    'ft-rep-sec': (el) => { S.ft.rep.sec[el.dataset.k] = el.checked; ftRepRefresh(); },
    'ft-pdf': async () => {
      const P = S.ft.rep;
      P.busy = true; ftPaint();
      const d = new Date();
      const slug = (P.site || 'saha').toLocaleLowerCase('tr').replace(/[^a-z0-9çğıöşü]+/gi, '-').replace(/^-|-$/g, '').slice(0, 40) || 'saha';
      const full = {};
      if (P.sec.ph) for (const p of P.photos) full[p.id] = await api.photoGet({ id: p.id });
      const r = await api.ftPdf({ html: ftReportHtml(full), name: `vela-rapor-${slug}-${d.toISOString().slice(0, 10)}.pdf`, open: true });
      P.busy = false; ftPaint();
      ftSave();
      if (r && r.ok) toast('Rapor kaydedildi', 'ok'); else if (r && !r.canceled) toast(r.error || 'Kaydedilemedi', 'err');
    },
  });
  // Liste ve seçim kontrolleri
  function ftSeg(ctx, val) {
    if (ctx === 'ftfind') { S.ft.find.full = val === '1'; ftSave(); ftPaint(); return true; }
    if (ctx === 'ftdhcp') { S.ft.dhcp.lease = Number(val) || 3600; ftSave(); ftPaint(); return true; }
    if (ctx === 'ftremote') { S.ft.remote.prefer = ['putty', 'win'].includes(val) ? val : 'vela'; ftSave(); ftPaint(); return true; }
    return false;
  }

  // ============================================================ fotoğraflar
  // Döndürme (EXIF) ve küçültme burada yapılır; ana süreç yalnızca JPEG saklar.
  const PH = {};
  async function photoIngest(blob) {
    let bmp;
    try { bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch (_) { return null; }
    const enc = (max, q) => {
      const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas');
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.imageSmoothingQuality = 'high';
      x.drawImage(bmp, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', q);
    };
    const full = enc(1600, 0.84);
    const thumb = enc(420, 0.8);
    bmp.close && bmp.close();
    const r = await api.photoSave({ full, thumb });
    if (!r || !r.ok) { toast((r && r.error) || 'Fotoğraf kaydedilemedi', 'err'); return null; }
    PH[r.id] = thumb;
    return r.id;
  }
  async function photoPickFiles() {
    const files = await api.photoPick();
    const ids = [];
    for (const f of files || []) {
      const bin = atob(f.data);
      const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const id = await photoIngest(new Blob([u8], { type: f.type }));
      if (id) ids.push(id);
    }
    return ids;
  }
  async function photoFromEvent(ev) {
    const items = [...((ev.clipboardData || ev.dataTransfer || {}).files || [])].filter((f) => /^image\//.test(f.type));
    const ids = [];
    for (const f of items.slice(0, 30)) { const id = await photoIngest(f); if (id) ids.push(id); }
    return ids;
  }
  function phThumb(id, onload) {
    if (PH[id]) return PH[id];
    if (PH[id] === undefined) { PH[id] = ''; api.photoGet({ id, thumb: true }).then((d) => { PH[id] = d || ''; if (d && onload) onload(); }); }
    return '';
  }
  const phGrid = (ids, opt = {}) => `<div class="ph-grid ${opt.cls || ''}">${ids.map((p) => {
    const id = typeof p === 'string' ? p : p.id;
    const src = phThumb(id, opt.onload);
    return `<figure class="ph" data-id="${id}">${src ? `<img src="${src}" alt="">` : '<span class="ph-wait"></span>'}
      ${opt.cap ? `<input class="ph-cap" data-ph-cap="${id}" value="${esc(p.cap || '')}" placeholder="Açıklama" maxlength="80" aria-label="Fotoğraf açıklaması">` : ''}
      <button class="ph-x" data-act="${opt.del}" data-id="${id}" title="Kaldır">${I.x}</button></figure>`;
  }).join('')}
    <button class="ph-add" data-act="${opt.add}">${I.plus}<span>Fotoğraf ekle</span><small>ya da sürükle, yapıştır (Ctrl+V)</small></button></div>`;

  // ============================================================ Cihaz Defteri
  const BK_ICO = [[/kamera|camera|ipc|dome|bullet|ptz/i, 'camera'], [/nvr|dvr|kayıt|recorder/i, 'server'], [/switch|anahtar|sw-|catalyst|procurve/i, 'ethernet'], [/router|modem|mikrotik|gateway|firewall|fortigate|ont/i, 'router'], [/ap\b|access point|erişim noktası|unifi|wifi|wi-fi/i, 'wifi'], [/yazıcı|printer/i, 'printer'], [/plc|hmi|scada|siemens|s7|moxa|wago/i, 'device'], [/pc|bilgisayar|laptop|server|sunucu/i, 'laptop']];
  const bkIco = (e) => { const s = `${e.model} ${e.name}`; const m = BK_ICO.find(([r]) => r.test(s)); return m ? m[1] : 'device'; };
  const bkFold = (s) => String(s || '').toLocaleLowerCase('tr').replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u');
  function bkLoad(st) {
    const r = st && st.book && typeof st.book === 'object' ? st.book : {};
    S.book.list = (Array.isArray(r.list) ? r.list : []).filter((e) => e && e.id).map((e) => ({ id: String(e.id), name: String(e.name || ''), ip: String(e.ip || ''), mac: String(e.mac || ''), model: String(e.model || ''), loc: String(e.loc || ''), user: String(e.user || ''), pw: String(e.pw || ''), url: String(e.url || ''), notes: String(e.notes || ''), photos: Array.isArray(e.photos) ? e.photos.filter((p) => /^[a-f0-9]{16}$/.test(p)) : [], c: Number(e.c) || Date.now(), t: Number(e.t) || Date.now() }));
  }
  const bkSave = () => api.storeSet('book', { list: S.book.list });
  const bkByHost = (host) => {
    const full = String(host || '').toLowerCase(), h = full.replace(/:\d+$/, '');
    const m = (x) => { const ip = x.ip.toLowerCase(); if (ip === full) return 2; if (x.url) { try { const u = new URL(x.url); if (u.host.toLowerCase() === full) return 2; if (u.hostname.toLowerCase() === h) return 1; } catch (_) {} } return ip === h ? 1 : 0; };
    return S.book.list.find((x) => m(x) === 2) || S.book.list.find((x) => m(x) === 1);
  };
  const bkUrl = (e) => e.url || (e.ip ? `http://${e.ip}` : '');
  async function bkPass(e) {
    if (!e.pw) return '';
    const r = await api.vaultDec(e.pw);
    return r && r.ok ? r.data : '';
  }
  let bkClipT = 0;
  async function bkCopyPass(e) {
    const p = await bkPass(e);
    if (!p) { toast('Şifre okunamadı', 'err'); return; }
    try { await navigator.clipboard.writeText(p); } catch (_) { toast('Kopyalanamadı', 'err'); return; }
    toast('Şifre kopyalandı · 30 sn sonra panodan silinir', 'ok', 2600);
    clearTimeout(bkClipT);
    bkClipT = setTimeout(async () => { try { if ((await navigator.clipboard.readText()) === p) await navigator.clipboard.writeText(''); } catch (_) {} }, 30000);
  }

  function bkFiltered() {
    const B = S.book;
    const q = bkFold(B.q).trim();
    return B.list.filter((e) => (B.loc === '*' || (e.loc || '') === B.loc) && (!q || bkFold(`${e.name} ${e.ip} ${e.mac} ${e.model} ${e.loc} ${e.notes} ${e.user}`).includes(q)));
  }
  function bkRowHtml(e) {
    const st = S.book.st[e.ip];
    return `<div class="bk-row" data-id="${e.id}">
      <span class="bk-ico i-${bkIco(e)}">${I[bkIco(e)] || I.device}${st ? `<i class="bk-st ${st}"></i>` : ''}</span>
      <button class="bk-main" data-act="bk-edit" data-id="${e.id}"><b>${esc(e.name || e.ip || 'Adsız cihaz')}</b><small>${[e.model, e.loc].filter(Boolean).map(esc).join(' · ') || '<span class="soft">Model ya da konum yok</span>'}</small></button>
      <span class="bk-ip"><b class="mono">${esc(e.ip || '—')}</b><small class="mono">${esc(e.mac || '')}</small></span>
      <span class="bk-meta">${e.photos.length ? `<em title="${e.photos.length} fotoğraf">${I.camera}<span>${e.photos.length}</span></em>` : ''}${e.notes ? `<em title="${esc(e.notes.slice(0, 120))}">${I.edit}</em>` : ''}</span>
      <span class="bk-acts">
        ${bkUrl(e) ? `<button class="btn sm" data-act="bk-panel" data-id="${e.id}" title="Yönetim panelini Vela içinde aç">${I.globe}<span>Panel</span></button>` : ''}
        ${e.pw ? `<button class="icon-btn subtle" data-act="bk-copypw" data-id="${e.id}" title="Şifreyi kopyala">${I.key}</button>` : ''}
        <button class="icon-btn subtle" data-act="bk-menu" data-id="${e.id}" title="Diğer">${I.more}</button>
      </span></div>`;
  }
  function bkListHtml() {
    const B = S.book;
    if (!B.list.length) return `<div class="card bk-empty"><div class="bk-empty-art" aria-hidden="true"><span>${I.book}</span></div><h3>Cihaz defterin boş</h3>
      <p>Sahada çalıştığın kamera, switch, NVR ve PLC'leri buraya kaydet: IP, MAC, model, konum, kullanıcı adı ve şifre. Şifreler Windows'un kendi şifrelemesiyle yalnızca bu bilgisayarda saklanır.</p>
      <div class="ft-row-btns"><button class="btn primary" data-act="bk-new">${I.plus}<span>İlk cihazı ekle</span></button><button class="btn" data-act="bk-from-scan">${I.devices}<span>Ağdaki cihazlardan</span></button><button class="btn" data-act="bk-import">${I.download}<span>Excel'den yapıştır</span></button></div></div>`;
    const list = bkFiltered();
    if (!list.length) return `<div class="card pad soft">Aramanla eşleşen cihaz yok.</div>`;
    const groups = new Map();
    for (const e of list.slice().sort((x, y) => (x.loc || '￿').localeCompare(y.loc || '￿', 'tr') || (C.parseIP(x.ip) || 0) - (C.parseIP(y.ip) || 0) || x.name.localeCompare(y.name, 'tr'))) {
      const k = e.loc || '';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(e);
    }
    return [...groups].map(([k, arr]) => `<section class="group bk-grp"><div class="group-head"><h3>${k ? esc(k) : 'Konumsuz'}</h3><span class="sub">${arr.length} cihaz</span></div>
      <div class="card list bk-list">${arr.map(bkRowHtml).join('')}</div></section>`).join('');
  }
  function viewBook() {
    const B = S.book;
    const locs = [...new Set(B.list.map((e) => e.loc).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'tr'));
    if (B.loc !== '*' && !locs.includes(B.loc)) B.loc = '*';
    const head = `<div class="page-head"><div><h1>Cihaz Defteri</h1><p>Adres, model, konum ve şifreler tek yerde. Şifreler yalnızca bu bilgisayarda, şifreli saklanır.</p></div>
      <div class="page-actions">${B.list.length ? `<button class="btn" data-act="bk-check" ${B.checking ? 'disabled' : ''}>${B.checking ? '<span class="spinner"></span>' : I.activity}<span>Durumları kontrol et</span></button>` : ''}
        <button class="btn icon" data-act="bk-more" title="Diğer">${I.more}</button>
        <button class="btn primary" data-act="bk-new">${I.plus}<span>Yeni cihaz</span></button></div></div>`;
    const bar = B.list.length ? `<div class="bk-bar"><label class="pm-in bk-search">${I.search}<input id="bk-q" value="${esc(B.q)}" placeholder="Ad, IP, MAC, model, konum ya da notta ara" spellcheck="false" autocomplete="off" aria-label="Defterde ara"></label>
      ${locs.length ? `<div class="chips bk-locs"><button class="chip ${B.loc === '*' ? 'on' : ''}" data-act="bk-loc" data-v="*">Tümü · ${B.list.length}</button>${locs.map((l) => `<button class="chip ${B.loc === l ? 'on' : ''}" data-act="bk-loc" data-v="${esc(l)}">${esc(l)} · ${B.list.filter((e) => e.loc === l).length}</button>`).join('')}</div>` : ''}</div>` : '';
    return `${head}${bar}<div id="bk-list">${bkListHtml()}</div>`;
  }
  const bkPaint = () => { if (S.view === 'book') paint('#bk-list', bkListHtml()); };

  // ---- düzenleme
  function bkEdit(id, pre = {}) {
    const e = S.book.list.find((x) => x.id === id);
    const d = e ? { ...e, photos: [...e.photos] } : { id: '', name: '', ip: '', mac: '', model: '', loc: S.book.loc !== '*' ? S.book.loc : '', user: '', pw: '', url: '', notes: '', photos: [], ...pre };
    S.book.draft = { ...d, pwNew: null };
    bkSheet();
  }
  function bkSheet() {
    const d = S.book.draft;
    const locs = [...new Set(S.book.list.map((e) => e.loc).filter(Boolean))];
    const f = (k, label, ph, o = {}) => `<label class="fld ${o.cls || ''}"><span>${label}</span><input id="bk-${k}" data-bk="${k}" value="${esc(d[k] || '')}" placeholder="${esc(ph)}" ${o.mono ? 'class="mono"' : ''} spellcheck="false" autocomplete="off" ${o.list ? `list="${o.list}"` : ''} maxlength="${o.max || 80}"></label>`;
    sheet(`<div class="sheet-head"><h2>${d.id ? esc(d.name || d.ip || 'Cihaz') : 'Yeni cihaz'}</h2><p>${d.id ? `Son değişiklik ${relTime(d.t)}` : 'Bilmediğin alanları boş bırakabilirsin'}</p></div>
      <div class="sheet-body bk-form">
        <div class="fld-row">${f('name', 'Ad', 'ör. Giriş kamerası, Kat-2 switch')}${f('model', 'Marka / model', 'ör. Hikvision DS-2CD2143')}</div>
        <div class="fld-row">${f('ip', 'IP adresi', '192.168.1.64', { mono: true, max: 64 })}${f('mac', 'MAC adresi', 'ör. 44-19-B6-12-34-56', { mono: true, max: 24 })}</div>
        <div class="fld-row">${f('loc', 'Konum / proje', 'ör. Otel Lara · B Blok', { list: 'bk-locs' })}${f('url', 'Panel adresi', 'boşsa http://IP', { mono: true, max: 200 })}</div>
        <datalist id="bk-locs">${locs.map((l) => `<option value="${esc(l)}">`).join('')}</datalist>
        <div class="fld-row">${f('user', 'Kullanıcı adı', 'admin', { mono: true, max: 64 })}
          <label class="fld"><span>Şifre ${I.lock}<em>yalnızca bu bilgisayarda, şifreli</em></span><div class="bk-pw"><input id="bk-pw" type="password" class="mono" data-bk-pw="1" value="" placeholder="${d.pw ? '•••••••• (kayıtlı · değiştirmek için yaz)' : 'Şifre'}" autocomplete="new-password" spellcheck="false" maxlength="128">
            ${d.pw ? `<button class="icon-btn subtle" data-act="bk-pw-show" title="Kayıtlı şifreyi göster">${I.eye}</button>` : ''}</div></label></div>
        <label class="fld"><span>Notlar</span><textarea id="bk-notes" data-bk="notes" rows="3" placeholder="ör. RTSP portu 554, firmware V5.7, kurulum 2026-12">${esc(d.notes)}</textarea></label>
        <div class="fld"><span>Fotoğraflar</span><div id="bk-photos" class="ph-drop" data-drop="bk">${phGrid(d.photos, { del: 'bk-ph-del', add: 'bk-ph-add', onload: bkPhPaint })}</div></div>
      </div>
      <div class="sheet-foot">${d.id ? `<button class="btn ghost danger" data-act="bk-del" data-id="${d.id}">${I.trash}<span>Sil</span></button>` : ''}<span class="grow"></span>
        <button class="btn" data-act="sheet-close">Vazgeç</button><button class="btn primary" data-act="bk-save" data-primary>${I.check}<span>Kaydet</span></button></div>`, { cls: 'bk-sheet', focus: d.id ? null : '#bk-name' });
  }
  const repPhOpts = () => ({ cap: true, del: 'rep-ph-del', add: 'rep-ph-add', cls: 'sm', onload: () => { const z = $('#rep-photos'); if (z && !z.contains(document.activeElement)) repPhPaint(); } });
  const repPhPaint = () => { if ($('#rep-photos')) paint('#rep-photos', phGrid(S.ft.rep.photos, repPhOpts()), true); };
  const bkPhPaint = () => { const d = S.book.draft; if (d && $('#bk-photos')) paint('#bk-photos', phGrid(d.photos, { del: 'bk-ph-del', add: 'bk-ph-add', onload: bkPhPaint }), true); };
  async function bkSaveDraft() {
    const d = S.book.draft;
    if (!d) return;
    for (const k of ['name', 'model', 'ip', 'mac', 'loc', 'url', 'user', 'notes']) { const el = $(`#bk-${k}`); if (el) d[k] = el.value.trim(); }
    if (!d.name && !d.ip) { toast('En azından bir ad ya da IP adresi yaz', 'info'); return; }
    if (d.mac) d.mac = macNorm(d.mac) || d.mac.toUpperCase();
    if (d.url && !/^https?:\/\//i.test(d.url)) d.url = `http://${d.url}`;
    const pwIn = $('#bk-pw');
    if (pwIn && pwIn.value) {
      const r = await api.vaultEnc(pwIn.value);
      if (!r || !r.ok) { toast((r && r.error) || 'Şifre saklanamadı', 'err'); return; }
      d.pw = r.data;
    }
    const now = Date.now();
    const rec = { id: d.id || uid(), name: d.name, ip: d.ip, mac: d.mac, model: d.model, loc: d.loc, user: d.user, pw: d.pw, url: d.url, notes: d.notes, photos: d.photos, c: d.c || now, t: now };
    const i = S.book.list.findIndex((x) => x.id === rec.id);
    if (i >= 0) S.book.list[i] = rec; else S.book.list.push(rec);
    bkSave();
    S.book.draft = null;
    closeSheet();
    toast(i >= 0 ? 'Kaydedildi' : `${rec.name || rec.ip} deftere eklendi`, 'ok');
    if (S.view === 'book') renderView();
  }
  async function bkFind(ip, mac) {
    return S.book.list.find((e) => (ip && e.ip === ip) || (mac && e.mac && macNorm(e.mac) === macNorm(mac)));
  }
  async function bkAddFrom(o) {
    const ex = await bkFind(o.ip, o.mac);
    if (ex) { bkEdit(ex.id); return; }
    bkEdit('', { ip: o.ip || '', mac: o.mac ? macNorm(o.mac) || o.mac : '', name: o.name || '', model: o.model || '' });
  }

  // ---- toplu içe aktarma (Excel / CSV)
  function bkParseTable(text) {
    const lines = String(text || '').split(/\r?\n/).filter((l) => l.trim());
    if (!lines.length) return [];
    const sep = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
    const rows = lines.map((l) => l.split(sep).map((c) => c.trim().replace(/^"(.*)"$/, '$1')));
    const H = { name: /^(ad|isim|name|cihaz)/, ip: /^(ip|adres|address)/, mac: /^mac/, model: /^(model|marka|brand|tip|type)/, loc: /^(konum|yer|location|proje|blok|kat)/, user: /^(kullan|user|login)/, pw: /^(şifre|sifre|parola|pass)/, notes: /^(not|açıklama|aciklama|note|desc)/, url: /^(url|panel|web)/ };
    const head = rows[0].map((c) => bkFold(c));
    let map = {};
    head.forEach((c, i) => { for (const [k, r] of Object.entries(H)) if (r.test(c) && map[k] == null) map[k] = i; });
    let body = rows.slice(1);
    if (Object.keys(map).length < 2) {
      // Başlık yok: IP içeren sütunu bul, kalanı sırayla ad, model, konum, kullanıcı, şifre
      body = rows;
      const ipCol = rows[0].findIndex((c) => C.parseIP(c) !== null);
      const rest = rows[0].map((_, i) => i).filter((i) => i !== ipCol);
      map = { ip: ipCol };
      ['name', 'model', 'loc', 'user', 'pw'].forEach((k, j) => { if (rest[j] != null) map[k] = rest[j]; });
    }
    return body.map((r) => { const o = {}; for (const [k, i] of Object.entries(map)) if (i >= 0 && r[i] != null) o[k] = r[i]; return o; }).filter((o) => o.ip || o.name).slice(0, 2000);
  }
  function bkImportSheet() {
    sheet(`<div class="sheet-head"><h2>Excel'den yapıştır</h2><p>Excel'de satırları seç, kopyala ve buraya yapıştır. Başlık satırı varsa sütunlar kendiliğinden eşleşir: Ad, IP, MAC, Model, Konum, Kullanıcı, Şifre, Not.</p></div>
      <div class="sheet-body"><textarea id="bk-imp" class="mono bk-imp" rows="10" placeholder="Ad&#9;IP&#9;Model&#9;Konum&#10;Giriş kamerası&#9;192.168.35.21&#9;Hikvision&#9;B Blok"></textarea><p class="note" id="bk-imp-n"></p></div>
      <div class="sheet-foot"><span class="grow"></span><button class="btn" data-act="sheet-close">Vazgeç</button><button class="btn primary" data-act="bk-import-go" data-primary>${I.download}<span>İçe aktar</span></button></div>`, { cls: 'bk-sheet', focus: '#bk-imp' });
  }
  async function bkImportGo() {
    const rows = bkParseTable(($('#bk-imp') || {}).value);
    if (!rows.length) { toast('Tanınan satır yok', 'info'); return; }
    let add = 0, upd = 0;
    for (const o of rows) {
      let pw = '';
      if (o.pw) { const r = await api.vaultEnc(o.pw); if (r && r.ok) pw = r.data; }
      const ex = o.ip ? S.book.list.find((e) => e.ip === o.ip && (!o.name || !e.name || e.name === o.name)) : null;
      const now = Date.now();
      const base = { name: o.name || '', ip: o.ip || '', mac: o.mac ? macNorm(o.mac) || o.mac : '', model: o.model || '', loc: o.loc || '', user: o.user || '', url: o.url || '', notes: o.notes || '' };
      if (ex) { for (const [k, v] of Object.entries(base)) if (v) ex[k] = v; if (pw) ex.pw = pw; ex.t = now; upd++; }
      else { S.book.list.push({ id: uid(), ...base, pw, photos: [], c: now, t: now }); add++; }
    }
    bkSave(); closeSheet();
    toast(`${add} cihaz eklendi${upd ? `, ${upd} cihaz güncellendi` : ''}`, 'ok');
    if (S.view === 'book') renderView();
  }
  function bkCsv() {
    const q = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const L = [['Ad', 'IP', 'MAC', 'Model', 'Konum', 'Kullanıcı', 'Panel', 'Notlar', 'Şifre kayıtlı'].map(q).join(';')];
    for (const e of S.book.list) L.push([e.name, e.ip, e.mac, e.model, e.loc, e.user, e.url, e.notes, e.pw ? 'Evet' : ''].map(q).join(';'));
    return L.join('\r\n');
  }
  async function bkCheck() {
    const B = S.book;
    const ips = [...new Set(B.list.map((e) => e.ip).filter((ip) => C.parseIP(ip) !== null))];
    if (!ips.length) return;
    B.checking = true; renderView();
    const alive = new Set();
    for (let i = 0; i < ips.length; i += 32) {
      const r = await api.conflict(ips.slice(i, i + 32));
      if (r && r.ok) for (const h of r.data.hits || []) alive.add(h.ip);
    }
    const own = new Set(S.adapters.flatMap((a) => a.ips.map((x) => x.ip)));
    for (const ip of ips) B.st[ip] = alive.has(ip) || own.has(ip) ? 'up' : 'down';
    B.checking = false;
    if (S.view === 'book') renderView();
    toast(`${alive.size} / ${ips.length} cihaz yanıt veriyor`, alive.size === ips.length ? 'ok' : 'info');
  }

  // ============================================================ Vela içinde yönetim panelleri
  // Yalnızca gerçek özel IP'ler, localhost ve yerel adlar Vela içinde açılır ("10.ornek.com" gibi alan adları tarayıcıya gider)
  const webIsLocal = (u) => {
    try {
      const h = new URL(u).hostname.replace(/^\[|\]$/g, '').toLowerCase();
      const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
      if (v4) { const [a, b2] = [Number(v4[1]), Number(v4[2])]; return v4.slice(1).every((x) => Number(x) <= 255) && (a === 10 || a === 127 || (a === 192 && b2 === 168) || (a === 169 && b2 === 254) || (a === 172 && b2 >= 16 && b2 <= 31) || (a === 100 && b2 >= 64 && b2 <= 127)); }
      if (h.includes(':')) return h === '::1' || /^fe[89ab][0-9a-f]:/.test(h) || /^f[cd][0-9a-f]{2}:/.test(h);
      return h === 'localhost' || /^[a-z0-9][a-z0-9-]{0,62}$/.test(h) || /\.local$/.test(h);
    } catch (_) { return false; }
  };
  function openPanel(url, o = {}) {
    let u = String(url || '').trim();
    if (!u) return;
    if (!/^https?:\/\//i.test(u)) u = `http://${u}`;
    try { u = new URL(u).href; } catch (_) { toast('Geçersiz adres', 'err'); return; }
    if (!webIsLocal(u) && !o.force) { window.open(u, '_blank'); return; }
    const W = S.web;
    const same = W.tabs.find((t) => t.url && new URL(t.url).host === new URL(u).host);
    if (same && !o.newTab) { W.cur = same.id; if (same.url !== u && o.nav) api.webAct({ id: same.id, k: 'go', url: u }); }
    else {
      const id = `w${uid()}`;
      W.tabs.push({ id, url: u, title: '', loading: true, back: false, fwd: false, err: null });
      W.cur = id;
      api.webOpen({ id, url: u });
    }
    renderSidebar();
    if (S.view !== 'web') setView('web'); else renderView();
  }
  const webCur = () => S.web.tabs.find((t) => t.id === S.web.cur) || null;
  const webHost = (t) => { try { return new URL(t.url).host; } catch (_) { return t.url || ''; } };
  function webTabsHtml() {
    const W = S.web;
    return `${W.tabs.map((t) => `<div class="wb-tab ${t.id === W.cur ? 'on' : ''}" data-act="web-tab" data-id="${t.id}" title="${esc(t.title || t.url)}">
        <span class="wb-fav">${t.loading ? '<span class="spinner"></span>' : t.err ? I.alert : I.globe}</span><span class="wb-tt">${esc(t.title && t.title !== t.url ? t.title : webHost(t))}</span>
        <button class="wb-x" data-act="web-close" data-id="${t.id}" title="Kapat (Ctrl+W)">${I.x}</button></div>`).join('')}
      <button class="wb-new" data-act="web-new" title="Yeni panel">${I.plus}</button>`;
  }
  function webBarHtml() {
    const t = webCur();
    if (!t) return '';
    const e = bkByHost(webHost(t));
    return `<button class="icon-btn subtle" data-act="web-go" data-k="back" ${t.back ? '' : 'disabled'} title="Geri (Alt+←)">${I.chevron}</button>
      <button class="icon-btn subtle" data-act="web-go" data-k="fwd" ${t.fwd ? '' : 'disabled'} title="İleri (Alt+→)">${I.chevron}</button>
      <button class="icon-btn subtle" data-act="web-go" data-k="${t.loading ? 'stop' : 'reload'}" title="${t.loading ? 'Durdur' : 'Yenile (F5)'}">${t.loading ? I.x : I.refresh}</button>
      <label class="wb-addr"><span class="wb-lock ${/^https:/.test(t.url) ? 's' : ''}">${/^https:/.test(t.url) ? I.lock : I.info}</span><input id="web-addr" value="${esc(t.url)}" spellcheck="false" autocomplete="off" aria-label="Adres"></label>
      ${e ? `${e.pw ? `<button class="btn sm" data-act="bk-copypw" data-id="${e.id}" title="${esc(e.user ? `Kullanıcı: ${e.user}` : 'Şifreyi kopyala')}">${I.key}<span>${e.user ? esc(e.user) : 'Şifre'}</span></button>` : ''}<button class="icon-btn subtle on" data-act="bk-edit" data-id="${e.id}" title="Cihaz defterinde: ${esc(e.name || e.ip)}">${I.book}</button>`
        : `<button class="btn sm" data-act="web-save" title="Bu cihazı Cihaz Defterine kaydet">${I.book}<span>Deftere ekle</span></button>`}
      <button class="icon-btn subtle" data-act="web-more" title="Diğer">${I.more}</button>`;
  }
  function webBodyHtml() {
    const t = webCur();
    if (t && t.err && !t.loading) return `<div class="wb-err">${I.unplugged}<b>Sayfa açılamadı</b><p class="mono">${esc(webHost(t))} · ${esc(t.err.desc || '')}</p>
      <p>Cihaz kapalı, farklı bir blokta ya da web arayüzü başka bir portta olabilir.</p>
      <div class="ft-row-btns"><button class="btn primary" data-act="web-go" data-k="reload">${I.refresh}<span>Tekrar dene</span></button>${/^http:/.test(t.url) ? `<button class="btn" data-act="web-https">${I.lock}<span>HTTPS ile dene</span></button>` : ''}<button class="btn" data-act="ft-dev-more" data-ip="${esc(new URL(t.url).hostname)}" data-mac="">${I.more}<span>Diğer araçlar</span></button></div></div>`;
    return '';
  }
  function viewWeb() {
    const W = S.web;
    if (!W.tabs.length) {
      const recent = S.book.list.filter((e) => bkUrl(e)).slice().sort((x, y) => y.t - x.t).slice(0, 12);
      return `<div class="page-head"><div><h1>Paneller</h1><p>Kamera, switch ve modem yönetim panellerini Vela içinde aç. Yerel cihazların sertifika uyarıları sorun çıkarmaz.</p></div></div>
        <label class="pm-in wb-start">${I.globe}<input id="web-start" placeholder="Cihaz adresi: 192.168.1.64 ya da nvr.local" spellcheck="false" autocomplete="off" aria-label="Cihaz adresi"><kbd>Enter</kbd></label>
        ${recent.length ? `<section class="group"><div class="group-head"><h3>Cihaz defterinden</h3></div><div class="wb-recent">${recent.map((e) => `<button class="wb-rc" data-act="bk-panel" data-id="${e.id}"><span class="bk-ico i-${bkIco(e)}">${I[bkIco(e)] || I.device}</span><span><b>${esc(e.name || e.ip)}</b><small class="mono">${esc(bkUrl(e).replace(/^https?:\/\//, ''))}</small></span>${e.pw ? `<em>${I.key}</em>` : ''}</button>`).join('')}</div></section>` : ''}`;
    }
    return `<div class="wb-wrap"><div class="wb-tabs" id="wb-tabs">${webTabsHtml()}</div><div class="wb-bar" id="wb-bar">${webBarHtml()}</div>
      <div class="wb-host" id="web-host"><div id="wb-body">${webBodyHtml()}</div></div></div>`;
  }
  function webPaint() {
    renderSidebarCountWeb();
    if (S.view !== 'web') return;
    if (!S.web.tabs.length) { renderView(); return; }
    if (!$('#wb-tabs')) { renderView(); return; }
    paint('#wb-tabs', webTabsHtml());
    const a = $('#web-addr');
    if (a && document.activeElement === a) {
      // Yazarken adres kutusunu ezme: yalnızca düğmeleri güncelle
      const t = webCur();
      $('#wb-bar [data-k]').forEach((b) => { if (b.dataset.k === 'back') b.disabled = !t.back; if (b.dataset.k === 'fwd') b.disabled = !t.fwd; });
    } else paint('#wb-bar', webBarHtml());
    paint('#wb-body', webBodyHtml());
  }
  function renderSidebarCountWeb() {
    const el = $('#sb-web-n');
    if (el) el.textContent = S.web.tabs.length || '';
    else if (S.web.tabs.length) renderSidebar();
  }
  // Panel görünümü yerli bir katmandır: menü, sayfa ya da palet açıkken gizlenir, yeri değişince taşınır
  let webShownKey = '';
  function webSync() {
    const W = S.web;
    const t = webCur();
    const host = $('#web-host');
    const blocked = sheetOpen() || $('#menu-root').classList.contains('open') || $('#palette').classList.contains('open') || S.tour || ($('#app').classList.contains('drawer') && innerWidth <= 640);
    let key = '';
    if (S.view === 'web' && t && host && !blocked && !(t.err && !t.loading)) {
      const r = host.getBoundingClientRect();
      if (r.width > 20 && r.height > 20) key = `${t.id}|${Math.round(r.left)}|${Math.round(r.top)}|${Math.round(r.width)}|${Math.round(r.height)}`;
      if (key && key !== webShownKey) api.webShow({ id: t.id, b: { x: r.left, y: r.top, width: r.width, height: r.height } });
    }
    if (!key && webShownKey) api.webHide();
    webShownKey = key;
  }
  setInterval(() => { if (S.web.tabs.length || webShownKey) webSync(); }, 120);
  function webClose(id) {
    const W = S.web;
    const i = W.tabs.findIndex((t) => t.id === id);
    if (i < 0) return;
    api.webClose(id);
    W.tabs.splice(i, 1);
    if (W.cur === id) W.cur = (W.tabs[i] || W.tabs[i - 1] || {}).id || null;
    webShownKey = '';
    renderSidebar();
    if (S.view === 'web') renderView();
  }
  const webLoginTried = new Set();
  async function onWebLogin(q) {
    const e = bkByHost(q.host);
    const k = `${q.id}|${q.host}`;
    if (e && e.user && e.pw && !webLoginTried.has(k)) {
      webLoginTried.add(k);
      const p = await bkPass(e);
      if (p) { api.webLogin({ rid: q.rid, user: e.user, pass: p }); toast(`${e.name || e.ip}: defterdeki bilgiyle giriş yapılıyor`, 'info', 2200); return; }
    }
    S.web.login = q;
    sheet(`<div class="sheet-head center"><div class="big-ico blue">${I.lock}</div><h2>Giriş gerekiyor</h2><p><span class="mono">${esc(q.host)}</span>${q.realm ? ` · ${esc(q.realm)}` : ''}${webLoginTried.has(k) ? '<br><span class="err-text">Önceki bilgilerle giriş yapılamadı</span>' : ''}</p></div>
      <div class="sheet-body"><label class="fld"><span>Kullanıcı adı</span><input id="wl-user" class="mono" value="${esc((e && e.user) || 'admin')}" autocomplete="off" spellcheck="false"></label>
        <label class="fld"><span>Şifre</span><input id="wl-pass" type="password" class="mono" autocomplete="off"></label>
        <label class="toggle-row bare"><span><b>Cihaz Defterine kaydet</b><small>Bir dahaki sefere Vela kendiliğinden giriş yapar</small></span><input type="checkbox" class="switch" id="wl-save" checked></label></div>
      <div class="sheet-foot"><span class="grow"></span><button class="btn" data-act="web-login-no">Vazgeç</button><button class="btn primary" data-act="web-login-go" data-primary>${I.check}<span>Giriş yap</span></button></div>`, { cls: 'narrow', focus: '#wl-pass', dismiss: false });
    webLoginTried.add(k);
  }

  // ============================================================ komut satırı (vela ...)
  const CLI_HELP = `Vela komut satırı

  vela durum                          Bağlantı ve IP özetini göster
  vela kartlar                        Ağ kartlarını listele
  vela profiller                      Kayıtlı profilleri listele
  vela profil "Ad" [kart]             Profili uygula
  vela ekle <kart> <ip/önek> ...      Karta IP ekle   (ör. vela ekle "Ethernet 3" 192.168.35.154/24)
  vela çıkar <kart> <ip> ...          Karttan IP çıkar
  vela sabit <kart> <ip/önek>[,...] [gw <ip>] [dns <ip,ip>]
                                      Kartı sabit IP yap
  vela dhcp <kart>                    Kartı otomatik (DHCP) yap
  vela geri                           Son değişikliği geri al
  vela ping <adres> [adet]            Ping at
  vela izle <ip> [ip ...]             Ping İzleyici'ye ekle ve başlat
  vela defter [aranan]                Cihaz Defterinde ara (şifreler gösterilmez)
  vela aç <ip | ad>                   Yönetim panelini Vela içinde aç

<kart>: ad ("Ethernet 3"), numara (18), "eth" ya da "wifi". Önek yazılmazsa /24 kabul edilir.`;
  function cliAdapter(s) {
    const q = bkFold(s);
    const list = S.adapters.filter((a) => a.ipv4 !== false);
    if (!q) return null;
    if (/^\d+$/.test(q)) return list.find((a) => a.ifIndex === Number(q)) || null;
    if (q === 'eth' || q === 'ethernet' || q === 'kablo') return list.find((a) => kindOf(a) === 'ethernet' && a.status === 'Up') || list.find((a) => kindOf(a) === 'ethernet') || null;
    if (q === 'wifi' || q === 'wi-fi' || q === 'kablosuz') return list.find((a) => kindOf(a) === 'wifi') || null;
    return list.find((a) => bkFold(a.name) === q) || list.find((a) => bkFold(a.name).startsWith(q)) || list.find((a) => bkFold(a.name).includes(q)) || null;
  }
  const cliAdList = () => S.adapters.filter((a) => a.hardware || a.status === 'Up').map((a) => `  ${a.ifIndex}\t${a.name}`).join('\n');
  function cliIps(tokens) {
    const out = [];
    for (let i = 0; i < tokens.length; i++) {
      for (const piece of String(tokens[i]).split(',')) {
        const m = /^(\d+\.\d+\.\d+\.\d+)(?:\/(\d+))?$/.exec(piece.trim());
        if (!m || C.parseIP(m[1]) === null) continue;
        let prefix = m[2] ? Number(m[2]) : 24;
        const next = tokens[i + 1];
        if (!m[2] && next && /^255\.\d+\.\d+\.\d+$/.test(next)) { const p = C.maskToPrefix ? C.maskToPrefix(next) : null; if (p != null) { prefix = p; i++; } }
        if (prefix < 1 || prefix > 32) continue;
        out.push({ ip: m[1], prefix });
      }
    }
    return out;
  }
  const cliCfgText = (c) => (c.mode === 'dhcp' ? 'DHCP (otomatik)' : `${c.ips.map(fmtCidr).join(', ') || '—'}${c.gateway ? ` · ağ geçidi ${c.gateway}` : ''}${c.dnsMode === 'manual' && c.dns.length ? ` · DNS ${c.dns.join(', ')}` : ''}`);
  async function cliApply(a, cfg, label) {
    if (!S.isAdmin) return { ok: false, text: 'Vela yönetici olarak çalışmıyor; ayar değiştirilemez.' };
    const before = adapterToConfig(a);
    const r = await api.apply({ ifIndex: a.ifIndex, ...cfg });
    if (!r || !r.ok) return { ok: false, text: `${a.name}: ${(r && r.error) || 'uygulanamadı'}` };
    pushHistory({ ifIndex: a.ifIndex, adapter: a.name, label: `Komut satırı: ${label}`, before, after: cfg });
    await refreshAdapters({ quiet: true });
    toast(`Komut satırı · ${a.name}: ${label}`, 'ok', 4000);
    return { ok: true, text: `✓ ${a.name}: ${label}\n  ${cliCfgText(cfg)}` };
  }
  async function cliRun(argv) {
    const cmd = bkFold(argv[0] || 'yardim');
    const A = argv.slice(1);
    const needAd = () => { const a = cliAdapter(A[0]); return a ? { a } : { err: { ok: false, text: `${A[0] ? `"${A[0]}" adlı kart bulunamadı.` : 'Kart adı yaz.'} Kartlar:\n${cliAdList()}` } }; };
    switch (cmd) {
      case 'yardim': case 'help': case '?': case '-h': case '--help': case '/?': return { ok: true, text: CLI_HELP };
      case 'surum': case 'version': case '--version': case '-v': return { ok: true, text: `Vela ${S.version}` };
      case 'durum': case 'status': {
        const net = internetAdapter();
        const up = S.adapters.filter((a) => a.status === 'Up' && (a.hardware || a === net));
        const st = (MON_STATES[S.mon.state] || { t: S.mon.state }).t;
        return { ok: true, text: [`${st}${net ? ` · ${net.name}` : ''}`, '', ...up.map((a) => `${a.name}${a === net ? '  ← internet' : ''}\n  ${cliCfgText(adapterToConfig(a))}${a.dhcp ? ` · ${realIps(a).map(fmtCidr).join(', ')}` : ''}`)].join('\n') };
      }
      case 'kartlar': case 'list': case 'adapters': case 'liste':
        return { ok: true, text: S.adapters.filter((a) => a.hardware || a.status === 'Up').map((a) => `${String(a.ifIndex).padStart(3)}  ${a.name.padEnd(28)} ${a.status === 'Up' ? 'bağlı' : 'kopuk'}  ${a.dhcp ? 'DHCP' : 'sabit'}  ${realIps(a).map(fmtCidr).join(', ')}`).join('\n') };
      case 'profiller': case 'profiles':
        return { ok: true, text: S.profiles.length ? S.profiles.map((p) => `${p.name.padEnd(26)} ${cliCfgText(profileCfg(p))}`).join('\n') : 'Kayıtlı profil yok.' };
      case 'profil': case 'profile': {
        const q = bkFold(A[0]);
        const p = S.profiles.find((x) => bkFold(x.name) === q) || S.profiles.find((x) => bkFold(x.name).startsWith(q)) || S.profiles.find((x) => bkFold(x.name).includes(q));
        if (!q || !p) return { ok: false, text: `Profil bulunamadı. Profiller:\n${S.profiles.map((x) => `  ${x.name}`).join('\n')}` };
        const a = A[1] ? cliAdapter(A[1]) : S.adapters.find((x) => x.name === p.adapterHint) || internetAdapter() || selAdapter();
        if (!a) return { ok: false, text: `Kart bulunamadı. Kartlar:\n${cliAdList()}` };
        const r = await cliApply(a, profileCfg(p), p.name);
        if (r.ok) { p.lastUsed = Date.now(); p.adapterHint = a.name; saveProfiles(); }
        return r;
      }
      case 'ekle': case 'add': {
        const { a, err } = needAd(); if (err) return err;
        const ips = cliIps(A.slice(1));
        if (!ips.length) return { ok: false, text: 'Eklenecek IP yaz: vela ekle "Ethernet 3" 192.168.35.154/24' };
        const cfg = adapterToConfig(a);
        const fresh = ips.filter((x) => !cfg.ips.some((y) => y.ip === x.ip));
        if (!fresh.length) return { ok: true, text: `${a.name} kartında bu adresler zaten var.` };
        const next = cfg.mode === 'dhcp' ? { ...cfg, mode: 'static', ips: fresh, gateway: '', dnsMode: cfg.dnsMode === 'manual' ? 'manual' : 'auto' } : { ...cfg, ips: [...cfg.ips, ...fresh] };
        return cliApply(a, next, `${fresh.map(fmtCidr).join(', ')} eklendi`);
      }
      case 'cikar': case 'sil': case 'remove': case 'del': {
        const { a, err } = needAd(); if (err) return err;
        const drop = new Set(A.slice(1).flatMap((x) => String(x).split(',')).map((x) => x.trim().split('/')[0]).filter(Boolean));
        const cfg = adapterToConfig(a);
        if (cfg.mode === 'dhcp') return { ok: false, text: `${a.name} DHCP'de; çıkarılacak sabit adres yok.` };
        const keep = cfg.ips.filter((x) => !drop.has(x.ip));
        if (keep.length === cfg.ips.length) return { ok: false, text: `${a.name} kartında bu adres yok. Adresler: ${cfg.ips.map(fmtCidr).join(', ')}` };
        if (!keep.length) return { ok: false, text: 'Son adres çıkarılamaz. Kartı otomatiğe almak için: vela dhcp <kart>' };
        return cliApply(a, { ...cfg, ips: keep }, `${[...drop].join(', ')} çıkarıldı`);
      }
      case 'sabit': case 'set': case 'static': {
        const { a, err } = needAd(); if (err) return err;
        const rest = A.slice(1);
        const gi = rest.findIndex((x) => /^(gw|gateway|ag-?gecidi|gecit)$/.test(bkFold(x)));
        const di = rest.findIndex((x) => bkFold(x) === 'dns');
        const ipToks = rest.filter((_, i) => (gi < 0 || (i !== gi && i !== gi + 1)) && (di < 0 || (i !== di && i !== di + 1)));
        const ips = cliIps(ipToks);
        if (!ips.length) return { ok: false, text: 'IP yaz: vela sabit "Ethernet 3" 192.168.1.154/24 gw 192.168.1.1 dns 1.1.1.1,8.8.8.8' };
        const gw = gi >= 0 ? String(rest[gi + 1] || '') : '';
        const dns = di >= 0 ? String(rest[di + 1] || '').split(',').map((x) => x.trim()).filter((x) => C.parseIP(x) !== null) : [];
        if (gw && C.parseIP(gw) === null) return { ok: false, text: `Geçersiz ağ geçidi: ${gw}` };
        return cliApply(a, { mode: 'static', ips, gateway: gw, metric: '', dnsMode: dns.length ? 'manual' : 'auto', dns }, 'sabit IP');
      }
      case 'dhcp': case 'otomatik': case 'auto': {
        const { a, err } = needAd(); if (err) return err;
        return cliApply(a, { mode: 'dhcp', ips: [], gateway: '', metric: '', dnsMode: 'auto', dns: [] }, 'otomatik (DHCP)');
      }
      case 'geri': case 'undo': {
        const h = S.history.find((x) => x.before && x.ifIndex);
        if (!h) return { ok: false, text: 'Geri alınacak değişiklik yok.' };
        const a = adapterById(h.ifIndex);
        if (!a) return { ok: false, text: `${h.adapter} kartı artık yok.` };
        return cliApply(a, h.before, `geri alındı: ${h.label}`);
      }
      case 'ping': {
        const host = A[0];
        if (!host) return { ok: false, text: 'Adres yaz: vela ping 192.168.1.1' };
        const n = Math.min(10, Math.max(1, Number(A[1]) || 4));
        const r = await api.ping({ host, count: n });
        if (!r || !r.ok) return { ok: false, text: (r && r.error) || 'Ping atılamadı' };
        const list = (r.data && r.data.results) || [];
        const okR = list.filter((x) => x.ok);
        return { ok: okR.length > 0, text: `${list.map((x) => `  ${x.seq}  ${x.ok ? `${x.addr || host}  ${x.ms} ms` : x.status}`).join('\n')}\n${okR.length}/${list.length} yanıt${okR.length ? ` · ort ${Math.round(okR.reduce((s, x) => s + x.ms, 0) / okR.length)} ms` : ''}` };
      }
      case 'izle': case 'watch': case 'monitor': {
        const items = pmParse(A.join('\n'));
        if (!items.length) return { ok: false, text: 'Adres yaz: vela izle 192.168.35.10-20' };
        pmAdd(items, true);
        if (!S.pm.on) pmStart();
        return { ok: true, text: `✓ ${items.length} hedef Ping İzleyici'de. Toplam ${S.pm.targets.length} hedef izleniyor.` };
      }
      case 'defter': case 'book': case 'cihazlar': {
        const q = bkFold(A.join(' '));
        const list = S.book.list.filter((e) => !q || bkFold(`${e.name} ${e.ip} ${e.mac} ${e.model} ${e.loc} ${e.notes}`).includes(q));
        if (!list.length) return { ok: true, text: S.book.list.length ? 'Eşleşen cihaz yok.' : 'Cihaz defteri boş.' };
        return { ok: true, text: list.slice(0, 200).map((e) => `${(e.ip || '—').padEnd(16)} ${(e.name || '').padEnd(26)} ${(e.model || '').padEnd(20)} ${e.loc || ''}${e.user ? `  [${e.user}]` : ''}`).join('\n') };
      }
      case 'ac': case 'open': case 'panel': {
        const q = A.join(' ').trim();
        if (!q) return { ok: false, text: 'Adres ya da cihaz adı yaz: vela aç 192.168.1.64' };
        const e = S.book.list.find((x) => x.ip === q) || S.book.list.find((x) => bkFold(x.name) === bkFold(q)) || S.book.list.find((x) => bkFold(x.name).includes(bkFold(q)));
        const url = e ? bkUrl(e) : q;
        openPanel(url, { force: true });
        api.showWindow();
        return { ok: true, text: `✓ ${e ? `${e.name || e.ip} · ` : ''}${url} Vela içinde açıldı.` };
      }
      default: return { ok: false, text: `Bilinmeyen komut: ${argv[0]}\n\n${CLI_HELP}` };
    }
  }
  async function cliSettingsHtml() { return ''; }

  // ============================================================ olaylar ve işlemler
  document.addEventListener('paste', async (ev) => {
    const files = (ev.clipboardData && ev.clipboardData.files) || [];
    if (![...files].some((f) => /^image\//.test(f.type))) return;
    const inBook = sheetOpen() && $('#bk-photos');
    const inRep = !sheetOpen() && S.view === 'field' && S.ft.tool === 'report';
    if (!inBook && !inRep) return;
    ev.preventDefault();
    const ids = await photoFromEvent(ev);
    if (inBook && S.book.draft) { S.book.draft.photos.push(...ids); bkPhPaint(); }
    else if (inRep) { S.ft.rep.photos.push(...ids.map((id) => ({ id, cap: '' }))); ftSave(); repPhPaint(); ftRepRefresh(); }
  });
  document.addEventListener('dragover', (ev) => { const z = ev.target.closest && ev.target.closest('.ph-drop'); if (z) { ev.preventDefault(); z.classList.add('over'); } });
  document.addEventListener('dragleave', (ev) => { const z = ev.target.closest && ev.target.closest('.ph-drop'); if (z && !z.contains(ev.relatedTarget)) z.classList.remove('over'); });
  document.addEventListener('drop', async (ev) => {
    const z = ev.target.closest && ev.target.closest('.ph-drop');
    if (!z) return;
    ev.preventDefault();
    z.classList.remove('over');
    const ids = await photoFromEvent(ev);
    if (!ids.length) return;
    if (z.dataset.drop === 'bk' && S.book.draft) { S.book.draft.photos.push(...ids); bkPhPaint(); }
    else if (z.dataset.drop === 'rep') { S.ft.rep.photos.push(...ids.map((id) => ({ id, cap: '' }))); ftSave(); repPhPaint(); ftRepRefresh(); }
  });
  document.addEventListener('input', (ev) => {
    const t = ev.target;
    if (t.id === 'bk-q') { S.book.q = t.value; bkPaint(); return; }
    if (t.dataset && t.dataset.phCap) { const p = S.ft.rep.photos.find((x) => x.id === t.dataset.phCap); if (p) { p.cap = t.value; ftSaveSoon(); ftRepRefresh(); } }
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter' || !ev.target) return;
    if (ev.target.id === 'web-addr') { ev.preventDefault(); const t = webCur(); let u = ev.target.value.trim(); if (!/^https?:\/\//i.test(u)) u = `http://${u}`; if (t) api.webAct({ id: t.id, k: 'go', url: u }); ev.target.blur(); }
    else if (ev.target.id === 'web-start') { ev.preventDefault(); openPanel(ev.target.value, { force: true }); }
    else if (ev.target.id === 'wl-pass' || ev.target.id === 'wl-user') { ev.preventDefault(); newActions3['web-login-go'](); }
  });

  Object.assign(newActions3, {
    // defter
    'bk-new': () => bkEdit(''),
    'bk-edit': (el) => bkEdit(el.dataset.id),
    'bk-save': () => bkSaveDraft(),
    'bk-del': async (el) => {
      const e = S.book.list.find((x) => x.id === el.dataset.id);
      if (!e) return;
      if (!(await confirmSheet({ title: `${e.name || e.ip} silinsin mi?`, text: 'Kayıtlı şifre ve fotoğraflar da silinir.', ok: 'Sil', danger: true }))) { bkEdit(e.id); return; }
      S.book.list = S.book.list.filter((x) => x.id !== e.id);
      e.photos.forEach((p) => api.photoDel(p));
      bkSave(); renderView(); toast('Silindi', 'ok');
    },
    'bk-loc': (el) => { S.book.loc = el.dataset.v; renderView(); },
    'bk-panel': (el) => { const e = S.book.list.find((x) => x.id === el.dataset.id); if (e) openPanel(bkUrl(e), { force: true }); },
    'bk-copypw': (el) => { const e = S.book.list.find((x) => x.id === el.dataset.id); if (e) bkCopyPass(e); },
    'bk-pw-show': async () => { const d = S.book.draft; const i = $('#bk-pw'); if (!d || !i) return; const p = await bkPass(d); if (p) { i.type = 'text'; i.value = p; } else toast('Şifre okunamadı', 'err'); },
    'bk-ph-add': async () => { const ids = await photoPickFiles(); if (S.book.draft) { S.book.draft.photos.push(...ids); bkPhPaint(); } },
    'bk-ph-del': (el) => { const d = S.book.draft; if (!d) return; d.photos = d.photos.filter((p) => p !== el.dataset.id); bkPhPaint(); },
    'bk-menu': (el) => {
      const e = S.book.list.find((x) => x.id === el.dataset.id);
      if (!e) return;
      openMenu(el, [
        { head: e.name || e.ip },
        { icon: I.edit, label: 'Düzenle', run: () => bkEdit(e.id) },
        ...(bkUrl(e) ? [{ icon: I.globe, label: 'Paneli Vela içinde aç', run: () => openPanel(bkUrl(e), { force: true }) }, { icon: I.external, label: 'Tarayıcıda aç', run: () => window.open(bkUrl(e), '_blank') }] : []),
        ...(e.pw ? [{ icon: I.key, label: 'Şifreyi kopyala', sub: e.user ? `Kullanıcı: ${e.user}` : '', run: () => bkCopyPass(e) }] : []),
        ...(e.user ? [{ icon: I.copy, label: 'Kullanıcı adını kopyala', sub: e.user, run: () => copyText(e.user, 'Kopyalandı') }] : []),
        ...(e.ip ? [
          { icon: I.terminal, label: 'SSH ile bağlan', sub: 'Vela terminalinde', run: () => termSsh({ kind: 'ssh', host: e.ip.replace(/:\d+$/, ''), user: e.user }) },
          { icon: I.terminal, label: 'Uzaktan bağlan…', run: () => ftGo('remote', () => { S.ft.remote.host = e.ip; S.ft.remote.user = e.user || S.ft.remote.user; S.ft.remote.ports = null; setTimeout(() => newActions3['ft-remote-check'](), 60); }) },
          { icon: I.timeline, label: 'Ping İzleyici\'ye ekle', run: () => { pmAdd([{ host: e.ip, name: e.name }]); setView('pingmon'); } },
          { icon: I.copy, label: 'IP adresini kopyala', sub: e.ip, run: () => copyText(e.ip, `Kopyalandı: ${e.ip}`) },
        ] : []),
        ...(e.mac ? [{ icon: I.sun, label: 'Uyandır (Wake-on-LAN)', run: () => ftWake(e.mac, e.name) }] : []),
        '-',
        { icon: I.trash, label: 'Sil', danger: true, run: () => newActions3['bk-del']({ dataset: { id: e.id } }) },
      ]);
    },
    'bk-more': (el) => openMenu(el, [
      { icon: I.download, label: 'Excel\'den yapıştır…', sub: 'Toplu içe aktar', run: bkImportSheet },
      { icon: I.devices, label: 'Ağdaki cihazlardan ekle…', run: () => newActions3['bk-from-scan'](el) },
      ...(S.book.list.length ? [{ icon: I.upload, label: 'CSV olarak dışa aktar', sub: 'Şifreler dahil edilmez', run: async () => { const r = await api.pmExport({ name: `vela-cihaz-defteri-${new Date().toISOString().slice(0, 10)}.csv`, text: bkCsv(), title: 'Cihaz defterini kaydet' }); if (r && r.ok) toast('Dışa aktarıldı', 'ok'); } }] : []),
    ]),
    'bk-import': () => bkImportSheet(),
    'bk-import-go': () => bkImportGo(),
    'bk-check': () => bkCheck(),
    'bk-from-scan': (el) => {
      const list = ((S.scan.res && S.scan.res.devices) || []);
      if (!list.length) { toast('Önce Ağdaki Cihazlar sayfasında tarama yap', 'info'); return; }
      const a = S.adapters.find((x) => x.ifIndex === S.scan.res.ifIndex) || internetAdapter();
      const nm = devNames();
      openMenu(el, list.slice(0, 60).map((d) => { const ex = S.book.list.some((e) => e.ip === d.ip || (d.mac && e.mac && macNorm(e.mac) === macNorm(d.mac))); return { icon: ex ? I.check : I.device, label: nm[d.mac] || (a ? devInfo(d, a).t : d.ip), sub: d.ip, disabled: ex, run: () => bkAddFrom({ ip: d.ip, mac: d.mac, name: nm[d.mac] || '' }) }; }));
    },
    // paneller
    'web-tab': (el, ev) => { if (ev && ev.target.closest('.wb-x')) return; S.web.cur = el.dataset.id; webShownKey = ''; renderView(); },
    'web-close': (el) => webClose(el.dataset.id),
    'web-new': () => { S.web.cur = null; S.web.newOpen = true; sheet(`<div class="sheet-head"><h2>Yeni panel</h2></div><div class="sheet-body"><label class="fld"><span>Cihaz adresi</span><input id="web-start" class="mono" placeholder="192.168.1.64 ya da https://nvr.local" spellcheck="false" autocomplete="off"></label></div>
      <div class="sheet-foot"><span class="grow"></span><button class="btn" data-act="sheet-close">Vazgeç</button><button class="btn primary" data-act="web-new-go" data-primary>${I.globe}<span>Aç</span></button></div>`, { cls: 'narrow', focus: '#web-start' }); if (!S.web.cur && S.web.tabs.length) S.web.cur = S.web.tabs[S.web.tabs.length - 1].id; },
    'web-new-go': () => { const v = ($('#web-start') || {}).value; closeSheet(); openPanel(v, { force: true, newTab: true }); },
    'web-go': (el) => { const t = webCur(); if (t) { if (el.dataset.k === 'reload') t.err = null; api.webAct({ id: t.id, k: el.dataset.k }); webPaint(); } },
    'web-https': () => { const t = webCur(); if (t) { t.err = null; api.webAct({ id: t.id, k: 'go', url: t.url.replace(/^http:/, 'https:') }); } },
    'web-save': () => { const t = webCur(); if (!t) return; let h = ''; try { h = new URL(t.url).hostname; } catch (_) {} bkEdit('', { ip: C.parseIP(h) !== null ? h : '', url: t.url.replace(/\/$/, ''), name: t.title && t.title !== t.url ? t.title.slice(0, 40) : '' }); },
    'web-more': (el) => { const t = webCur(); if (!t) return; openMenu(el, [
      { icon: I.external, label: 'Tarayıcıda aç', run: () => api.webAct({ id: t.id, k: 'external' }) },
      { icon: I.copy, label: 'Adresi kopyala', run: () => copyText(t.url, 'Kopyalandı') },
      { icon: I.refresh, label: 'Önbelleği atlayarak yenile', run: () => api.webAct({ id: t.id, k: 'hard' }) },
      '-',
      { icon: I.plus, label: 'Yakınlaştır', run: () => api.webAct({ id: t.id, k: 'zoomin' }) },
      { icon: I.minus, label: 'Uzaklaştır', run: () => api.webAct({ id: t.id, k: 'zoomout' }) },
      { icon: I.undo, label: 'Gerçek boyut', run: () => api.webAct({ id: t.id, k: 'zoom0' }) },
      '-',
      { icon: I.trash, label: 'Panel oturumlarını temizle', sub: 'Çerezler ve kayıtlı girişler', danger: true, run: () => { api.webAct({ id: t.id, k: 'clear' }); webLoginTried.clear(); toast('Panel oturumları temizlendi', 'ok'); } },
    ]); },
    'web-login-go': async () => {
      const q = S.web.login;
      if (!q) return;
      const user = (($('#wl-user') || {}).value || '').trim();
      const pass = ($('#wl-pass') || {}).value || '';
      const save = ($('#wl-save') || {}).checked;
      api.webLogin({ rid: q.rid, user, pass });
      S.web.login = null;
      closeSheet();
      if (save && pass) {
        const r = await api.vaultEnc(pass);
        if (r && r.ok) {
          const h = q.host.replace(/:\d+$/, '');
          const e = bkByHost(q.host);
          if (e) { e.user = user; e.pw = r.data; e.t = Date.now(); }
          else S.book.list.push({ id: uid(), name: '', ip: C.parseIP(h) !== null ? h : '', mac: '', model: '', loc: '', user, pw: r.data, url: C.parseIP(h) !== null ? '' : `http://${q.host}`, notes: '', photos: [], c: Date.now(), t: Date.now() });
          bkSave();
          toast('Giriş bilgisi Cihaz Defterine kaydedildi', 'ok', 2400);
        }
      }
    },
    'web-login-no': () => { const q = S.web.login; if (q) api.webLogin({ rid: q.rid, cancel: true }); S.web.login = null; closeSheet(); },
    // rapor fotoğrafları
    'rep-ph-add': async () => { const ids = await photoPickFiles(); S.ft.rep.photos.push(...ids.map((id) => ({ id, cap: '' }))); ftSave(); repPhPaint(); ftRepRefresh(); },
    'rep-ph-del': (el) => { S.ft.rep.photos = S.ft.rep.photos.filter((p) => p.id !== el.dataset.id); ftSave(); repPhPaint(); ftRepRefresh(); },
    // komut satırı
    'cli-install': async (el) => {
      const on = !(S.cli && S.cli.installed);
      const r = await api.cliInstall(on);
      if (!r || !r.ok) { toast((r && r.error) || 'Kurulamadı', 'err'); return; }
      S.cli = await api.cliState();
      renderView();
      toast(on ? 'vela komutu kuruldu. Yeni bir komut penceresinde "vela" yaz.' : 'vela komutu kaldırıldı', 'ok', 4500);
    },
    'cli-copy': () => copyText(CLI_HELP, 'Komut listesi kopyalandı'),
    'cli-help': () => sheet(`<div class="sheet-head"><h2>Komut satırı</h2><p>Komut İstemi, PowerShell ya da Windows Terminal'de kullan. Vela açık değilse kendiliğinden başlar.</p></div>
      <div class="sheet-body"><pre class="cli-help mono">${esc(CLI_HELP)}</pre></div>
      <div class="sheet-foot"><button class="btn" data-act="cli-copy">${I.copy}<span>Kopyala</span></button><span class="grow"></span><button class="btn primary" data-act="sheet-close" data-primary>Tamam</button></div>`, { cls: 'wide' }),
  });

  // ============================================================ Vela terminali
  // Her sekme gerçek bir PowerShell / Komut İstemi / SSH / Telnet oturumu. Sekmelerin DOM'u kalıcıdır,
  // sayfa değişince yalnızca yerinden çıkarılır; geri gelince aynı oturum kaldığı yerden devam eder.
  const TERM_KINDS = { ps: 'PowerShell', winps: 'Windows PowerShell', cmd: 'Komut İstemi', ssh: 'SSH', telnet: 'Telnet' };
  const termDark = () => matchMedia('(prefers-color-scheme: dark)').matches;
  function termTheme() {
    if (termDark()) return { background: '#1c1c1e', foreground: '#e5e5ea', cursor: '#64d2ff', cursorAccent: '#1c1c1e', selectionBackground: 'rgba(100,210,255,.28)',
      black: '#3a3a3c', red: '#ff6961', green: '#4cd964', yellow: '#ffd60a', blue: '#64a8ff', magenta: '#da8fff', cyan: '#70d7ff', white: '#d1d1d6',
      brightBlack: '#8e8e93', brightRed: '#ff8a80', brightGreen: '#7ee787', brightYellow: '#ffe066', brightBlue: '#8ab4ff', brightMagenta: '#e5a8ff', brightCyan: '#9be7ff', brightWhite: '#ffffff' };
    // Açık tema: PowerShell'in parlak sarı ve beyaz renkleri beyaz zeminde okunur olsun diye koyulaştırıldı
    return { background: '#ffffff', foreground: '#1d1d1f', cursor: '#0a84ff', cursorAccent: '#ffffff', selectionBackground: 'rgba(10,132,255,.20)',
      black: '#1d1d1f', red: '#d70015', green: '#248a3d', yellow: '#a05a00', blue: '#0060df', magenta: '#a13cc4', cyan: '#0071a4', white: '#48484a',
      brightBlack: '#86868b', brightRed: '#e0352b', brightGreen: '#2e9e4a', brightYellow: '#b25000', brightBlue: '#0a6cff', brightMagenta: '#b44fd6', brightCyan: '#0083b8', brightWhite: '#1d1d1f' };
  }
  const termFont = () => S.settings.termFont || 13;
  function termNew(o = {}) {
    if (!window.Terminal) { toast('Terminal yüklenemedi', 'err'); return null; }
    const kind = TERM_KINDS[o.kind] ? o.kind : 'ps';
    const id = `t${uid().replace(/[^a-z0-9]/gi, '').slice(0, 12)}`;
    const el = document.createElement('div');
    el.className = 'tm-pane';
    const x = new window.Terminal({ fontFamily: '"Cascadia Mono", "Cascadia Code", Consolas, monospace', fontSize: termFont(), lineHeight: 1.15, cursorBlink: true, cursorStyle: 'bar', scrollback: 8000, allowProposedApi: true, theme: termTheme(), minimumContrastRatio: 1, ...(S.term.shells && S.term.shells.build ? { windowsPty: { backend: 'conpty', buildNumber: S.term.shells.build } } : {}) });
    const fit = new window.FitAddon.FitAddon();
    x.loadAddon(fit);
    if (window.WebLinksAddon) x.loadAddon(new window.WebLinksAddon.WebLinksAddon((ev, uri) => { ev.preventDefault(); if (webIsLocal(uri)) openPanel(uri, { force: true }); else window.open(uri, '_blank'); }));
    const title = o.title || (o.host ? `${o.user ? `${o.user}@` : ''}${o.host}` : TERM_KINDS[kind]);
    const t = { id, kind, title, host: o.host || '', user: o.user || '', port: o.port || 0, el, x, fit, alive: false, exit: null, opened: false, cmd: o.cmd || '' };
    S.term.tabs.push(t);
    S.term.cur = id;
    x.onData((d) => {
      if (!t.alive) { if (t.exit !== null && (d === '\r' || d === ' ')) termRestart(t); return; }
      api.termWrite({ id, d });
    });
    x.onTitleChange((s) => { if (s && t.kind !== 'ssh' && t.kind !== 'telnet') { t.wtitle = s.replace(/^.*\\/, '').replace(/\.exe$/i, ''); termPaintTabs(); } });
    x.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown') return true;
      const ctrl = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (ctrl && k === 'c' && (e.shiftKey || x.hasSelection())) { if (x.hasSelection()) { navigator.clipboard.writeText(x.getSelection()).catch(() => {}); x.clearSelection(); } return false; }
      if (ctrl && k === 'v') { e.preventDefault(); navigator.clipboard.readText().then((s) => s && x.paste(s)).catch(() => {}); return false; }
      if (ctrl && e.shiftKey && k === 't') { e.preventDefault(); termNew({ kind: t.kind === 'ssh' || t.kind === 'telnet' ? 'ps' : t.kind }); return false; }
      if (ctrl && e.shiftKey && k === 'w') { e.preventDefault(); termClose(t.id); return false; }
      if (ctrl && e.shiftKey && k === 'f') { e.preventDefault(); return false; }
      if (ctrl && (e.key === '+' || e.key === '=' || e.key === '-' || e.key === '0') && !e.altKey) { e.preventDefault(); termZoom(e.key === '0' ? 0 : e.key === '-' ? -1 : 1); return false; }
      if (ctrl && e.key === 'Tab') { e.preventDefault(); termCycle(e.shiftKey ? -1 : 1); return false; }
      return true;
    });
    // Sağ tık: seçim varsa kopyala, yoksa yapıştır (Windows Terminal davranışı)
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (x.hasSelection()) { navigator.clipboard.writeText(x.getSelection()).catch(() => {}); x.clearSelection(); toast('Kopyalandı', 'ok', 1000); }
      else navigator.clipboard.readText().then((s) => s && x.paste(s)).catch(() => {});
    });
    // Kabuk, terminal ekrana yerleşip gerçek boyutu ölçüldükten sonra başlar (termMount)
    renderSidebar();
    if (S.view !== 'term') setView('term'); else renderView();
    return t;
  }
  async function termStartProc(t) {
    const r = await api.termStart({ id: t.id, kind: t.kind, host: t.host, user: t.user, port: t.port, cols: t.x.cols, rows: t.x.rows });
    if (!r || !r.ok) {
      t.alive = false; t.exit = -1;
      t.x.write(`\r\n\x1b[31m${esc((r && r.error) || 'Başlatılamadı')}\x1b[0m\r\n`);
      if (r && r.need === 'telnet') confirmSheet({ title: 'Telnet istemcisi kurulu değil', text: 'Windows\'un kendi Telnet istemcisi birkaç saniyede kurulabilir. Kurulsun mu?', ok: 'Kur' }).then((y) => y && newActions3['ft-telnet-install']());
      termPaintTabs();
      return;
    }
    t.alive = true; t.exit = null;
    t.cols = t.x.cols; t.rows = t.x.rows;
    termFit(true);
    if (t.host) ftRemember(t.host);
    if (t.cmd) { const c = t.cmd; t.cmd = ''; setTimeout(() => api.termWrite({ id: t.id, d: `${c}\r` }), 700); }
    termPaintTabs();
  }
  function termRestart(t) {
    t.x.write('\x1b[2J\x1b[3J\x1b[H');
    t.x.reset();
    termStartProc(t);
  }
  function termClose(id) {
    const T = S.term;
    const i = T.tabs.findIndex((t) => t.id === id);
    if (i < 0) return;
    const t = T.tabs[i];
    api.termKill(id);
    try { t.x.dispose(); } catch (_) {}
    t.el.remove();
    T.tabs.splice(i, 1);
    if (T.cur === id) T.cur = (T.tabs[i] || T.tabs[i - 1] || {}).id || null;
    renderSidebar();
    if (S.view === 'term') renderView();
  }
  const termCur = () => S.term.tabs.find((t) => t.id === S.term.cur) || null;
  function termCycle(d) {
    const T = S.term;
    if (T.tabs.length < 2) return;
    const i = T.tabs.findIndex((t) => t.id === T.cur);
    T.cur = T.tabs[(i + d + T.tabs.length) % T.tabs.length].id;
    termPaintTabs(); termMount();
  }
  function termZoom(d) {
    S.settings.termFont = d === 0 ? 13 : Math.max(9, Math.min(24, termFont() + d));
    saveSettings();
    for (const t of S.term.tabs) t.x.options.fontSize = termFont();
    termFit();
  }
  function termFit(force) {
    const t = termCur();
    if (!t || !t.el.isConnected || t.el.clientWidth < 20) return;
    try { t.fit.fit(); } catch (_) {}
    if (t.alive && (force === true || t.cols !== t.x.cols || t.rows !== t.x.rows)) { t.cols = t.x.cols; t.rows = t.x.rows; api.termResize({ id: t.id, cols: t.x.cols, rows: t.x.rows }); }
  }
  let termRO = null;
  function termMount() {
    const host = $('#tm-host');
    const t = termCur();
    if (!host || !t) return;
    for (const c of [...host.children]) if (c !== t.el) c.remove();
    if (t.el.parentNode !== host) host.appendChild(t.el);
    if (!t.opened) { t.x.open(t.el); t.opened = true; }
    if (!termRO) termRO = new ResizeObserver(() => requestAnimationFrame(() => termFit()));
    termRO.disconnect();
    termRO.observe(host);
    requestAnimationFrame(() => {
      termFit();
      if (!t.started) { t.started = true; termStartProc(t); }
      if (!sheetOpen()) t.x.focus();
    });
  }
  function termTabsHtml() {
    const T = S.term;
    return `${T.tabs.map((t) => `<div class="wb-tab tm-tab ${t.id === T.cur ? 'on' : ''} ${t.alive ? '' : 'dead'}" data-act="term-tab" data-id="${t.id}" title="${esc(t.title)}">
        <span class="wb-fav tm-k-${t.kind}">${t.kind === 'ssh' || t.kind === 'telnet' ? I.globe : I.terminal}</span><span class="wb-tt">${esc(t.kind === 'ps' || t.kind === 'cmd' || t.kind === 'winps' ? (t.wtitle && !/powershell|pwsh|cmd/i.test(t.wtitle) ? t.wtitle : t.title) : t.title)}</span>
        <button class="wb-x" data-act="term-close" data-id="${t.id}" title="Kapat (Ctrl+Shift+W)">${I.x}</button></div>`).join('')}
      <button class="wb-new" data-act="term-new" title="Yeni sekme (Ctrl+Shift+T)">${I.plus}</button><button class="wb-new tm-more" data-act="term-newmenu" title="Diğer kabuklar">${I.chevronDown}</button>`;
  }
  const termPaintTabs = () => {
    if (S.view === 'term' && $('#tm-tabs')) { paint('#tm-tabs', termTabsHtml()); paint('#tm-bar', termBarHtml()); paint('#tm-end', termEndHtml()); }
    renderSidebarCountTerm();
  };
  const termEndHtml = () => { const t = termCur(); return t && !t.alive && t.exit !== null ? `Oturum sona erdi${t.exit > 0 ? ` (çıkış kodu ${t.exit})` : ''} · <button class="linkbtn" data-act="term-restart">Yeniden başlat</button> ya da Enter'a bas` : ''; };
  function renderSidebarCountTerm() { const el = $('#sb-term-n'); if (el) el.textContent = S.term.tabs.length || ''; }
  // Sahada en çok yazılan komutlar: tek tıkla yazılır, Enter'a basılmış gibi çalışır
  function termQuick() {
    const a = internetAdapter() || selAdapter();
    const gw = a ? gwOf(a) : '';
    const t = termCur();
    const isCmd = t && t.kind === 'cmd';
    return [
      ['vela durum', 'vela durum'],
      ['ipconfig', 'ipconfig /all'],
      ...(gw ? [[`ping ${gw}`, `ping ${gw} -t`]] : []),
      ['arp -a', 'arp -a'],
      ['tracert 8.8.8.8', 'tracert -d 8.8.8.8'],
      ['DNS temizle', 'ipconfig /flushdns'],
      [isCmd ? 'netstat' : 'Açık portlar', isCmd ? 'netstat -ano | findstr LISTENING' : 'Get-NetTCPConnection -State Listen | Sort-Object LocalPort | Format-Table LocalAddress,LocalPort,OwningProcess -AutoSize'],
    ];
  }
  function termBarHtml() {
    const t = termCur();
    return `${t && (t.kind === 'ps' || t.kind === 'cmd' || t.kind === 'winps') && t.alive ? termQuick().map(([l, c]) => `<button class="chip mono" data-act="term-run" data-c="${esc(c)}" title="${esc(c)}">${esc(l)}</button>`).join('') : t && t.alive ? `<span class="tm-note">${I.lock}<span>${esc(TERM_KINDS[t.kind])} oturumu · ${esc(t.title)}</span></span>` : ''}
        <span class="grow"></span>${S.isAdmin ? '<span class="tm-adm" title="Bu terminaldeki komutlar yönetici yetkisiyle çalışır">Yönetici</span>' : ''}
        <button class="icon-btn subtle" data-act="term-clear" title="Ekranı temizle">${I.sparkle}</button><button class="icon-btn subtle" data-act="term-more" title="Diğer">${I.more}</button>`;
  }
  function viewTerm() {
    const T = S.term;
    if (!T.tabs.length) {
      const sh = S.term.shells || {};
      const recent = S.ft.remote.recent.slice(0, 6);
      return `<div class="page-head"><div><h1>Terminal</h1><p>PowerShell, Komut İstemi ve SSH Vela'nın içinde. <code>vela</code> komutları burada kurulum gerektirmeden çalışır.</p></div></div>
        <div class="tm-start">
          <button class="tm-big" data-act="term-new" data-k="ps"><span class="tm-ico ps">${I.terminal}</span><b>PowerShell</b><small>${sh.pwsh ? 'PowerShell 7' : 'Windows PowerShell'}${S.isAdmin ? ' · yönetici' : ''}</small></button>
          <button class="tm-big" data-act="term-new" data-k="cmd"><span class="tm-ico cmd">${I.terminal}</span><b>Komut İstemi</b><small>cmd.exe${S.isAdmin ? ' · yönetici' : ''}</small></button>
          <button class="tm-big" data-act="term-ssh"><span class="tm-ico ssh">${I.globe}</span><b>SSH / Telnet</b><small>Switch, router, Linux cihaz</small></button>
        </div>
        ${recent.length ? `<section class="group"><div class="group-head"><h3>Son bağlanılan cihazlar</h3></div><div class="chips">${recent.map((h) => `<button class="chip mono" data-act="term-ssh" data-host="${esc(h)}">${esc(h)}</button>`).join('')}</div></section>` : ''}
        <section class="group"><div class="group-head"><h3>Kısayollar</h3></div><div class="card list tm-keys">
          ${[['Ctrl+C', 'Seçim varsa kopyalar, yoksa çalışan komutu durdurur'], ['Ctrl+V · sağ tık', 'Yapıştırır (seçim varsa sağ tık kopyalar)'], ['Ctrl+Shift+T / W', 'Yeni sekme / sekmeyi kapat'], ['Ctrl+Tab', 'Sekmeler arasında geç'], ['Ctrl + / −', 'Yazı boyutu']].map(([k, d]) => `<div class="toggle-row"><span><b>${d}</b></span><kbd class="tm-kbd">${k}</kbd></div>`).join('')}</div></section>`;
    }
    const t = termCur();
    return `<div class="wb-wrap tm-wrap"><div class="wb-tabs" id="tm-tabs">${termTabsHtml()}</div>
      <div class="tm-bar" id="tm-bar">${termBarHtml()}</div>
      <div class="tm-host" id="tm-host"></div>
      <div class="tm-ended" id="tm-end">${termEndHtml()}</div></div>`;
  }
  function termSshSheet(pre = {}) {
    const R2 = S.ft.remote;
    const b = pre.host ? bkByHost(pre.host) : null;
    sheet(`<div class="sheet-head"><h2>SSH / Telnet bağlantısı</h2><p>Oturum Vela'nın terminal sekmesinde açılır</p></div>
      <div class="sheet-body"><div class="fld-row"><label class="fld"><span>Cihaz</span><input id="tsh-host" class="mono" value="${esc(pre.host || '')}" placeholder="192.168.1.1 ya da switch.local" spellcheck="false" autocomplete="off"></label>
        <label class="fld"><span>Kullanıcı <em>SSH için</em></span><input id="tsh-user" class="mono" value="${esc((b && b.user) || pre.user || R2.user || '')}" placeholder="admin" spellcheck="false" autocomplete="off"></label></div>
        <div class="fld-row"><label class="fld"><span>Port <em>boşsa 22 / 23</em></span><input id="tsh-port" class="mono" inputmode="numeric" value="${esc(pre.port || '')}" placeholder="22" autocomplete="off"></label>
        <div class="fld"><span>Protokol</span>${seg('tsh', 'proto', [['ssh', 'SSH'], ['telnet', 'Telnet']], S.term.proto || 'ssh')}</div></div>
        ${b && b.pw ? `<p class="note">${I.key} Cihaz Defterinde şifre kayıtlı. Şifre sorulunca <b>Ctrl+V</b> ile yapıştırabilmen için panoya kopyalanır.</p>` : ''}</div>
      <div class="sheet-foot"><span class="grow"></span><button class="btn" data-act="sheet-close">Vazgeç</button><button class="btn primary" data-act="term-ssh-go" data-primary>${I.terminal}<span>Bağlan</span></button></div>`, { cls: 'narrow', focus: pre.host ? '#tsh-user' : '#tsh-host' });
  }
  async function termSsh(o) {
    const b = bkByHost(o.host);
    if (b && b.pw && o.kind === 'ssh') await bkCopyPass(b);
    termNew({ kind: o.kind, host: o.host, user: o.user || (b && b.user) || '', port: o.port || 0 });
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { for (const t of S.term.tabs) t.x.options.theme = termTheme(); });

  Object.assign(newActions3, {
    'term-new': (el) => termNew({ kind: (el && el.dataset && el.dataset.k) || 'ps' }),
    'term-newmenu': (el) => openMenu(el, [
      { icon: I.terminal, label: 'PowerShell', sub: S.term.shells && S.term.shells.pwsh ? 'PowerShell 7' : '', run: () => termNew({ kind: 'ps' }) },
      ...(S.term.shells && S.term.shells.pwsh ? [{ icon: I.terminal, label: 'Windows PowerShell', sub: '5.1', run: () => termNew({ kind: 'winps' }) }] : []),
      { icon: I.terminal, label: 'Komut İstemi', sub: 'cmd.exe', run: () => termNew({ kind: 'cmd' }) },
      '-',
      { icon: I.globe, label: 'SSH / Telnet…', run: () => termSshSheet() },
    ]),
    'term-tab': (el, ev) => { if (ev && ev.target.closest('.wb-x')) return; S.term.cur = el.dataset.id; termPaintTabs(); renderView(); },
    'term-close': (el) => termClose(el.dataset.id),
    'term-run': (el) => { const t = termCur(); if (t && t.alive) { api.termWrite({ id: t.id, d: `${el.dataset.c}\r` }); t.x.focus(); } },
    // Ekranı kabuğun kendisi temizlemeli: yalnızca xterm'i silmek ConPTY ile imleç konumunu kaydırır,
    // sonraki komut önceki promptun içine yazılır
    'term-clear': () => {
      const t = termCur();
      if (!t) return;
      if (t.alive) { api.termWrite({ id: t.id, d: t.kind === 'cmd' ? 'cls\r' : '\x0c' }); setTimeout(() => t.x.clear(), 300); }
      else t.x.clear();
      t.x.focus();
    },
    'term-restart': () => { const t = termCur(); if (t) termRestart(t); },
    'term-ssh': (el) => termSshSheet({ host: (el && el.dataset && el.dataset.host) || '' }),
    'term-ssh-go': () => {
      const host = (($('#tsh-host') || {}).value || '').trim();
      if (!host) { toast('Cihaz adresini yaz', 'info'); return; }
      const user = (($('#tsh-user') || {}).value || '').trim();
      const port = Number((($('#tsh-port') || {}).value || '').trim()) || 0;
      closeSheet();
      termSsh({ kind: S.term.proto || 'ssh', host, user, port });
    },
    'term-more': (el) => { const t = termCur(); if (!t) return; openMenu(el, [
      { icon: I.copy, label: 'Tüm çıktıyı kopyala', run: () => { t.x.selectAll(); copyText(t.x.getSelection(), 'Çıktı kopyalandı'); t.x.clearSelection(); } },
      { icon: I.download, label: 'Çıktıyı dosyaya kaydet', run: async () => { t.x.selectAll(); const s = t.x.getSelection(); t.x.clearSelection(); const r = await api.pmExport({ name: `vela-terminal-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}.txt`, text: s, title: 'Terminal çıktısını kaydet' }); if (r && r.ok) toast('Kaydedildi', 'ok'); } },
      '-',
      { icon: I.plus, label: 'Yazıyı büyüt', run: () => termZoom(1) },
      { icon: I.minus, label: 'Yazıyı küçült', run: () => termZoom(-1) },
      '-',
      { icon: I.refresh, label: 'Yeniden başlat', run: () => { api.termKill(t.id); t.alive = false; setTimeout(() => termRestart(t), 300); } },
    ]); },
  });

  // ============================================================ tanıtım turu (ilk açılış)
  // İlk açılışta bir kez gösterilir; Ctrl K → "Tanıtım" ve Hakkında penceresinden yeniden açılır.
  const TOUR_V = 1;
  const tSvg = (d, sw = 1.9) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const TI = {
    next: tSvg('<path d="M5 12h14M13 6l6 6-6 6"/>', 2.1),
    prev: tSvg('<path d="M19 12H5M11 6l-6 6 6 6"/>', 2.1),
    pen: tSvg('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>'),
    cursor: '<svg class="tv-cur" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 3.2 19 11.4l-6.1 1.3-3 5.9z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>',
  };
  const tPi = (k, c) => `<span class="pi" style="--c:${COLORS[c] || COLORS.blue}">${PI.svg(k)}</span>`;
  const tType = (s) => [...s].map((ch, i) => `<i style="--i:${i}">${ch}</i>`).join('');

  const TOUR = [
    { k: 'hello', c: 'blue', hero: true },
    { k: 'ip', c: 'blue', eye: 'IP yapılandırma', t: 'DHCP\'den statiğe, tek dokunuşla.',
      p: 'Kartını seç, adresi yaz ya da 192.168.1.50/24 biçiminde yapıştır. Maske, ağ geçidi ve alt ağ anında hesaplanır; hatalar uygulamadan önce yakalanır.',
      pts: [['check', 'Canlı doğrulama ve alt ağ bilgisi'], ['shield', 'Adres ağda kullanılıyorsa önceden uyarır'], ['clock', 'Onaylamazsan eski ayara kendiliğinden döner']] },
    { k: 'multi', c: 'indigo', eye: 'Çoklu IP', t: 'Birincil adresi sen seçersin.',
      p: 'Bir karta 16 adrese kadar ekle. Birincil yapmak istediğin adresin numarasına tıkla; en üste taşınır ve Vela bu sırayı hatırlar.',
      pts: [['layers', 'Her blok için ayrı adres, aynı kartta'], ['check', 'Ağ geçidi birincil blokta değilse uyarır'], ['radar', 'Taramayı istediğin bloktan yap']] },
    { k: 'loc', c: 'orange', eye: 'Konumlar', t: 'Şirket, ev, saha. Tek tık.',
      p: 'Gittiğin her yerin ayarını konum olarak kaydet. Vardığında dokun; IP, ağ geçidi ve DNS saniyeler içinde hazır.',
      pts: [['star', 'Favoriler sistem tepsisinde ve Ctrl 1…9\'da'], ['sliders', '36 simge ve renkle kişiselleştir'], ['layers', 'Konumu cihaz bloklarıyla birlikte uygula']] },
    { k: 'dev', c: 'green', eye: 'Favori cihazlar', t: 'Cihazın bloğu, bir tıkla ayarında.',
      p: 'PLC, kamera, switch… Sık çalıştığın cihazları kaydet. Seçtiğinde o bloktan bir adres mevcut yapılandırmana eklenir; iş bitince tek tıkla kaldırılır.',
      pts: [['plus', 'Son hane birincil adresinle aynı kalır'], ['ethernet', 'Doğru kartı kendisi seçer'], ['check', 'Uygulamadan önce sonucu gösterir']] },
    { k: 'scan', c: 'teal', eye: 'Ağdaki cihazlar', t: 'Ağında kim var, bir bakışta.',
      p: 'Herhangi bir bloğu tara. Cihazlar üreticisi ve gecikmesiyle listelenir ya da modem merkezli haritada görünür.',
      pts: [['map', 'Gecikmeye göre renklenen ağ haritası'], ['bell', 'Yeni bir cihaz katıldığında haber verir'], ['star', 'Bulduğun cihazı favorilere ekle']] },
    { k: 'watch', c: 'pink', eye: 'İzleme', t: 'Hız, trafik ve her değişiklik kayıt altında.',
      p: 'Hız testi, canlı trafik, kesintiler ve ağ sağlık puanı tek yerde. Zaman çizelgesindeki her ayar değişikliği tek tıkla geri alınır.',
      pts: [['gauge', 'Otomatik hız testi ve aylık kota uyarısı'], ['timeline', 'Filtrelenebilir zaman çizelgesi'], ['shield', 'Güvensiz Wi-Fi ve açık port uyarıları']] },
    { k: 'keys', c: 'purple', eye: 'Kısayollar', t: 'Klavyeden ayrılmadan.',
      p: 'Ctrl K ile komut paletini aç; bir IP yaz, doğrudan düzenleyiciye geç. Ctrl Enter uygular, Ctrl S konum olarak kaydeder.',
      pts: [['command', 'Her şey Ctrl K kadar yakın'], ['activity', 'Mini pencere: her zaman üstte hız ve ping'], ['lang', 'Türkçe ve İngilizce']] },
    { k: 'done', c: 'green', hero: true },
  ];
  const TOUR_CH = TOUR.filter((x) => !x.hero).length;

  function tourArt(k) {
    if (k === 'ip') return `<div class="tv tv-ip">
      <div class="tv-win">
        <div class="tv-bar"><span class="tv-dot"></span><b>Ethernet 3</b><small>Bağlı · 1 Gbps</small></div>
        <div class="tv-seg"><span>DHCP</span><span>Statik</span><b class="tv-thumb"></b></div>
        <div class="tv-fields">
          <div class="tv-f"><label>IP adresi</label><div class="tv-in"><span class="tv-typed">${tType('192.168.2.154')}</span><i class="tv-caret"></i></div></div>
          <div class="tv-f2">
            <div class="tv-f"><label>Alt ağ maskesi</label><div class="tv-in tv-late">255.255.255.0</div></div>
            <div class="tv-f"><label>Ağ geçidi</label><div class="tv-in tv-late">192.168.2.1</div></div>
          </div>
        </div>
        <div class="tv-ok">${I.check}<span>192.168.2.0/24 · 254 adres</span></div>
      </div>
      <div class="tv-toast tv-safe"><svg class="tv-ring" viewBox="0 0 36 36"><circle cx="18" cy="18" r="15"/><circle class="p" cx="18" cy="18" r="15"/></svg><span class="tv-tick">${I.check}</span>
        <div><b>Bağlantı doğrulandı</b><small>Önceki ayar yedekte</small></div></div>
    </div>`;
    if (k === 'multi') {
      const row = (cls, ip, from, to, prim) => `<div class="tv-ipr ${cls}"><b class="tv-n"><i>${from}</i><i>${to}</i></b><span class="mono">${ip}</span><small>/24</small>${prim}</div>`;
      return `<div class="tv tv-multi">
        <div class="tv-win">
          <div class="tv-bar"><span class="tv-dot"></span><b>Ethernet 3</b><small>3 adres</small></div>
          <div class="tv-ips">
            ${row('r1', '192.168.127.154', 1, 2, '<em class="tv-prim old">Birincil</em>')}
            ${row('r2', '192.168.35.154', 2, 3, '')}
            ${row('r3', '192.168.2.154', 3, 1, '<em class="tv-prim new">Birincil</em>')}
          </div>
          <div class="tv-gw"><span class="w">${I.alert}<span>Ağ geçidi birincil blokta değil</span></span><span class="g">${I.check}<span>Ağ geçidi 192.168.2.1 birincil blokta</span></span></div>
        </div>
        ${TI.cursor}
      </div>`;
    }
    if (k === 'loc') {
      const card = (n, icon, c, name, ip, key) => `<div class="tv-loc l${n}">${tPi(icon, c)}<b>${name}</b><small class="mono">${ip}</small><kbd>Ctrl ${key}</kbd><span class="tv-chk">${I.check}</span></div>`;
      return `<div class="tv tv-locs">
        <div class="tv-cards">${card(1, 'office', 'blue', 'Şirket', '10.0.0.154', 1)}${card(2, 'home', 'green', 'Ev', 'DHCP', 2)}${card(3, 'factory', 'orange', 'Saha', '192.168.10.154', 3)}</div>
        <div class="tv-toast tv-applied">${tPi('factory', 'orange')}<div><b>Saha uygulandı</b><small class="mono">192.168.10.154 · DNS 1.1.1.1</small></div></div>
        ${TI.cursor}
      </div>`;
    }
    if (k === 'dev') {
      const chip = (n, icon, c, name, ip) => `<div class="tv-chip c${n}">${tPi(icon, c)}<span><b>${name}</b><small class="mono">${ip}</small></span></div>`;
      return `<div class="tv tv-dev">
        <div class="tv-chips">${chip(1, 'tool', 'orange', 'PLC Hat 3', '10.0.5.20')}${chip(2, 'camera', 'green', 'Kamera', '192.168.35.10')}${chip(3, 'router', 'blue', 'Switch', '192.168.127.1')}</div>
        <svg class="tv-flow" viewBox="0 0 40 60" aria-hidden="true"><path d="M20 2v50M11 44l9 9 9-9"/></svg>
        <div class="tv-win">
          <div class="tv-bar"><span class="tv-dot"></span><b>Ethernet 3</b><small>Statik</small></div>
          <div class="tv-ipr"><b class="tv-n">1</b><span class="mono">192.168.2.154</span><small>/24</small><em class="tv-prim">Birincil</em></div>
          <div class="tv-ipr"><b class="tv-n">2</b><span class="mono">192.168.127.154</span><small>/24</small></div>
          <div class="tv-ipr tv-new"><b class="tv-n">3</b><span class="mono">192.168.35.154</span><small>/24</small><em class="tv-add">${I.plus}<span>Kamera</span></em></div>
        </div>
        ${TI.cursor}
      </div>`;
    }
    if (k === 'scan') {
      const dot = (n, x, y, label, cls = '') => `<span class="tv-node n${n} ${cls}" style="--x:${x};--y:${y}"><i></i><small>${label}</small></span>`;
      return `<div class="tv tv-scan">
        <div class="tv-radar">
          <span class="tv-rg g1"></span><span class="tv-rg g2"></span><span class="tv-rg g3"></span>
          <span class="tv-sweep"></span>
          <span class="tv-hub">${PI.svg('router')}</span>
          ${dot(1, '-38%', '-24%', 'Kamera')}${dot(2, '30%', '-34%', 'Yazıcı')}${dot(3, '36%', '22%', 'NAS')}${dot(4, '-26%', '32%', 'PLC')}${dot(5, '6%', '42%', 'Yeni', 'hot')}
        </div>
        <div class="tv-toast tv-newdev">${tPi('desktop', 'teal')}<div><b>Yeni cihaz katıldı</b><small class="mono">192.168.2.77 · 3 ms</small></div></div>
      </div>`;
    }
    if (k === 'watch') return `<div class="tv tv-watch">
      <div class="tv-win">
        <div class="tv-speed"><div><small>İndirme</small><b class="tv-num"></b><em>Mbps</em></div><div class="tv-up"><small>Yükleme</small><b>38</b><em>Mbps</em></div></div>
        <svg class="tv-spark" viewBox="0 0 260 60" preserveAspectRatio="none" aria-hidden="true"><path class="a" d="M0 48 C20 46 30 30 50 34 S80 50 100 38 130 14 150 22 180 40 200 26 230 8 260 12 V60 H0Z"/><path class="l" d="M0 48 C20 46 30 30 50 34 S80 50 100 38 130 14 150 22 180 40 200 26 230 8 260 12"/></svg>
        <div class="tv-tl">
          <div class="t1"><i style="--c:${COLORS.blue}"></i><span>Ethernet 3 statik yapıldı</span><button tabindex="-1">Geri al</button></div>
          <div class="t2"><i style="--c:${COLORS.orange}"></i><span>Kesinti · 2 dk</span></div>
          <div class="t3"><i style="--c:${COLORS.green}"></i><span>Hız testi · 412 Mbps</span></div>
        </div>
      </div>
      <div class="tv-toast tv-health"><svg class="tv-ring" viewBox="0 0 36 36"><circle cx="18" cy="18" r="15"/><circle class="p" cx="18" cy="18" r="15"/></svg><b class="tv-hn">92</b><div><b>Sağlık puanı</b><small>Mükemmel</small></div></div>
    </div>`;
    if (k === 'keys') return `<div class="tv tv-keys">
      <div class="tv-kbd"><kbd class="k1">Ctrl</kbd><span>+</span><kbd class="k2">K</kbd></div>
      <div class="tv-win tv-pal">
        <div class="tv-q">${I.search}<span class="tv-typed">${tType('192.168.35.10')}</span><i class="tv-caret"></i></div>
        <div class="tv-res r1">${TI.pen}<span><b>Düzenleyicide aç</b><small class="mono">192.168.35.10/24</small></span><kbd>Enter</kbd></div>
        <div class="tv-res r2">${I.star}<span><b>Kamera</b><small>Favori cihaz</small></span></div>
      </div>
      <div class="tv-mini"><span class="d">↓ 412</span><span class="u">↑ 38</span><span>12 ms</span></div>
    </div>`;
    return '';
  }

  function tourHero(st) {
    if (st.k === 'hello') {
      const en = S.settings.lang === 'en';
      return `<div class="tour-aura" aria-hidden="true"><i></i><i></i><i></i></div>
        <svg class="tour-waves" viewBox="0 0 480 60" preserveAspectRatio="none" aria-hidden="true"><path class="w1" d="M0 30c40 0 40-14 80-14s40 14 80 14 40-14 80-14 40 14 80 14 40-14 80-14 40 14 80 14 40-14 80-14 40 14 80 14V60H0Z"/><path class="w2" d="M0 40c40 0 40-12 80-12s40 12 80 12 40-12 80-12 40 12 80 12 40-12 80-12 40 12 80 12 40-12 80-12 40 12 80 12V60H0Z"/></svg>
        <div class="tour-lang" role="group" aria-label="Dil · Language">
          <button class="${en ? '' : 'on'}" data-act="tour-lang" data-l="tr" data-noi18n>Türkçe</button><button class="${en ? 'on' : ''}" data-act="tour-lang" data-l="en" data-noi18n>English</button>
        </div>
        <div class="tour-hero-in">
          <div class="tour-logo"><img src="images/vela.png" alt="" draggable="false"></div>
          <h1 class="tour-wm">${WORDMARK}</h1>
          <p class="tour-tag">Ağın, tek dokunuşta.</p>
          <p class="tour-sub">Vela; IP ayarlarını, gittiğin konumları ve ağdaki cihazlarını tek yerde toplar. Bir dakikada tanıyalım.</p>
          <div class="tour-cta"><button class="btn primary tour-big" data-act="tour-next" data-primary><span>Tura başla</span>${TI.next}</button></div>
          <button class="tour-link" data-act="tour-skip">Şimdilik geç</button>
        </div>`;
    }
    const n = visibleAdapters().length;
    const ia = internetAdapter();
    const row = (ok, ico, t, s, extra = '') => `<div class="tour-chk ${ok ? 'ok' : 'warn'}"><span class="ci">${ico}</span><span class="ct"><b>${t}</b><small>${s}</small></span>${extra}</div>`;
    return `<div class="tour-burst" aria-hidden="true"><i></i><i></i><i></i><svg viewBox="0 0 52 52"><circle cx="26" cy="26" r="24"/><path d="M15 27l7 7 15-16"/></svg></div>
      <div class="tour-hero-in done">
        <h1 class="tour-h">Her şey hazır.</h1>
        <p class="tour-sub">Vela sistem tepsisinde çalışmaya devam eder. Bu turu istediğin zaman Ctrl K ile "Tanıtım" yazarak yeniden açabilirsin.</p>
        <div class="tour-chks">
          ${S.isAdmin ? row(true, I.shield, 'Yönetici izni var', 'Ağ ayarlarını değiştirebilirsin')
            : row(false, I.lock, 'Salt okunur mod', 'Ayar değiştirmek için yönetici izni gerekli', '<button class="btn sm" data-act="tour-admin">Yönetici olarak başlat</button>')}
          ${row(n > 0, I.ethernet, n ? `${n} ağ kartı bulundu` : 'Ağ kartı bulunamadı', ia ? `İnternet: ${esc(ia.name)}` : 'İnternet bağlantısı yok')}
          ${row(true, I.command || I.search, 'Komut paleti', 'Ctrl K')}
        </div>
        <div class="tour-cta"><button class="btn primary tour-big" data-act="tour-done" data-primary><span>Vela'yı kullanmaya başla</span></button></div>
      </div>`;
  }

  function tourHtml() {
    const i = S.tour.i;
    const st = TOUR[i];
    const dir = S.tour.dir || 1;
    if (st.hero) return `<div class="tour-card hero c-${st.c} h-${st.k}" data-dir="${dir}">${tourHero(st)}</div>`;
    const n = TOUR.slice(0, i).filter((x) => !x.hero).length + 1;
    const prog = TOUR.map((x, j) => (x.hero ? '' : `<button class="${j === i ? 'on' : j < i ? 'past' : ''}" data-act="tour-go" data-i="${j}" aria-label="${esc(x.eye)}" title="${esc(x.eye)}"></button>`)).join('');
    return `<div class="tour-card c-${st.c}" data-dir="${dir}">
      <div class="tour-stage" aria-hidden="true">${tourArt(st.k)}</div>
      <div class="tour-copy">
        <div class="tour-eye"><span class="mono">${String(n).padStart(2, '0')}</span>${st.eye}</div>
        <h2 class="tour-h">${st.t}</h2>
        <p class="tour-p">${st.p}</p>
        <ul class="tour-pts">${st.pts.map(([ic, t]) => `<li><span class="tp-ico">${I[ic] || I.check}</span><span>${t}</span></li>`).join('')}</ul>
      </div>
      <div class="tour-foot">
        <div class="tour-prog" role="group" aria-label="${n} / ${TOUR_CH}">${prog}</div>
        <div class="tour-nav">
          <button class="btn icon" data-act="tour-prev" aria-label="Geri" title="Geri">${TI.prev}</button>
          <button class="btn primary" data-act="tour-next" data-primary><span>${n === TOUR_CH ? 'Bitir' : 'Devam'}</span>${TI.next}</button>
        </div>
      </div>
      <button class="tour-skip" data-act="tour-skip">Atla</button>
    </div>`;
  }

  function tourRender() {
    let root = $('#tour');
    if (!root) {
      root = document.createElement('div');
      root.id = 'tour';
      root.className = 'tour';
      root.setAttribute('role', 'dialog');
      root.setAttribute('aria-modal', 'true');
      root.setAttribute('aria-label', 'Vela tanıtımı');
      root.innerHTML = '<div class="tour-bg"></div><div class="tour-slot"></div>';
      document.body.appendChild(root);
    }
    const slot = $('.tour-slot', root);
    slot.classList.toggle('still', !!slot.firstChild);
    slot.innerHTML = tourHtml();
    setTimeout(() => { const p = $('#tour [data-primary]'); if (p) p.focus({ focusVisible: S.kbd }); }, 60);
  }

  function tourOpen(i = 0) {
    closePalette(); closeMenu();
    if (sheetOpen()) closeSheet();
    S.tour = { i, dir: 1 };
    tourRender();
  }
  function tourGo(i) {
    if (!S.tour) return;
    i = Math.max(0, Math.min(TOUR.length - 1, i));
    if (i === S.tour.i) return;
    S.tour.dir = i > S.tour.i ? 1 : -1;
    S.tour.i = i;
    tourRender();
  }
  function tourClose() {
    if (!S.tour) return;
    S.tour = null;
    S.settings.tourV = TOUR_V;
    saveSettings();
    const root = $('#tour');
    if (!root) return;
    root.classList.add('out');
    setTimeout(() => root.remove(), 320);
  }
  function tourKey(ev) {
    const k = ev.key;
    if (k === 'Escape') { ev.preventDefault(); tourClose(); return; }
    if (k === 'ArrowRight' || k === 'PageDown') { ev.preventDefault(); if (S.tour.i === TOUR.length - 1) tourClose(); else tourGo(S.tour.i + 1); return; }
    if (k === 'ArrowLeft' || k === 'PageUp') { ev.preventDefault(); tourGo(S.tour.i - 1); return; }
    if (k === 'Tab') { trapTab(ev, $('#tour .tour-card')); return; }
    if (k === 'Enter' && ev.target.tagName !== 'BUTTON') { const p = $('#tour [data-primary]'); if (p) { ev.preventDefault(); p.click(); } }
  }

  Object.assign(newActions3, {
    'tour-open': () => tourOpen(0),
    'tour-next': () => { if (S.tour && S.tour.i === TOUR.length - 1) tourClose(); else if (S.tour) tourGo(S.tour.i + 1); },
    'tour-prev': () => { if (S.tour) tourGo(S.tour.i - 1); },
    'tour-go': (el) => tourGo(Number(el.dataset.i)),
    'tour-skip': () => tourClose(),
    'tour-done': () => tourClose(),
    'tour-lang': (el) => { if ((S.settings.lang || 'tr') !== el.dataset.l) { setLang(el.dataset.l); tourRender(); } },
    'tour-admin': () => { tourClose(); actions['relaunch-admin'](); },
  });

  const actions = {
    nav: (el) => setView(el.dataset.view),
    'nav-adapter': (el) => {
      S.selIf = Number(el.dataset.if);
      const a = selAdapter();
      if (a) { S.settings.lastAdapter = a.name; saveSettings(); }
      S.view = 'adapter';
      $('#app').classList.remove('drawer');
      $('#scroll').scrollTop = 0;
      render();
    },
    drawer: () => $('#app').classList.toggle('drawer'),
    'drawer-close': () => $('#app').classList.remove('drawer'),
    palette: () => openPalette(),
    'pal-close': () => closePalette(),
    'pal-run': (el) => runPal(Number(el.dataset.i)),
    refresh: () => refreshAdapters(),
    'toggle-virtual': () => { S.settings.showVirtual = true; saveSettings(); render(); },
    'relaunch-admin': async () => {
      const r = await api.relaunchAdmin();
      if (!r.ok) toast(r.error || 'Yönetici izni alınamadı', 'err');
    },
    copy: (el) => { if (el.dataset.text) copyText(el.dataset.text, `Kopyalandı: ${el.dataset.text}`); },
    'copy-cfg': () => { const a = selAdapter(); if (a) copyText(cfgText(a), 'Yapılandırma panoya kopyalandı'); },
    'adapter-menu': (el) => {
      const a = selAdapter();
      if (!a) return;
      openMenu(el, [
        { icon: I.refresh, label: 'DHCP adresini yenile', sub: 'release / renew', run: doRenew, disabled: !a.dhcp },
        { icon: I.flame, label: 'DNS önbelleğini temizle', run: doFlush },
        { icon: I.star, label: 'Profil olarak kaydet', run: saveCurrentAsProfile },
        '-',
        { icon: I.power, label: a.status === 'Disabled' ? 'Bağdaştırıcıyı etkinleştir' : 'Bağdaştırıcıyı devre dışı bırak', danger: a.status !== 'Disabled', run: doToggleAdapter },
        { icon: I.external, label: 'Windows ağ bağlantıları', run: () => api.openNcpa() },
      ]);
    },
    'menu-close': () => closeMenu(),
    'menu-run': (el) => { const it = S.menuItems && S.menuItems[Number(el.dataset.i)]; closeMenu(); if (it && it.run) it.run(); },

    seg: (el) => {
      const { ctx, key, val } = el.dataset;
      const segEl = el.parentElement;
      const btns = $$('button', segEl);
      const idx = btns.indexOf(el);
      segEl.style.setProperty('--i', idx);
      btns.forEach((b) => b.classList.toggle('on', b === el));
      if (ctx === 'hist') { S.histRange = val === 'hm' ? 'hm' : Number(val); paint('#hist-card', historyHtml(), true); return; }
      if (ctx === 'heatm') { S.heatM = val; paint('#hist-card', historyHtml(), true); return; }
      if (ctx === 'prio') { S.prio.auto = val === '1'; prioSheet(true); return; }
      if (ctx === 'wifitab') {
        S.wifi.tab = val;
        renderView();
        if (val === 'signal') { pollSignal(); if (!S.wsig.nets) loadNets(true); } else if (val === 'map') { api.wifiSignal().then((r) => { if (r.ok) S.wsig.cur = r.data; if (S.view === 'wifi' && S.wifi.tab === 'map') paint('#sm-body', sigMapHtml(), true); }); } else { if (!S.wifi.list) loadWifi(); wfWarm(); }
        return;
      }
      if (ctx === 'tsh') { S.term.proto = val; const p = $('#tsh-port'); if (p) p.placeholder = val === 'telnet' ? '23' : '22'; return; }
      if (ftSeg(ctx, val)) return;
      if (ctx === 'pmmode') { S.pm.mode = val === 'board' ? 'board' : 'list'; pmSave(); renderView(); return; }
      if (ctx === 'wsband') { S.wsig.band = val; paintChan(true); return; }
      if (ctx === 'devmode') { S.scan.mode = val; renderView(); return; }
      if (ctx === 'schp') { S.schDraft.days = val === 'all' ? [0, 1, 2, 3, 4, 5, 6] : val === 'wd' ? [1, 2, 3, 4, 5] : [0, 6]; const t = $('#sch-time'); if (t) S.schDraft.time = t.value || S.schDraft.time; renderSchedSheet(); return; }
      if (ctx === 'settings' && key === 'lang') { setLang(val); return; }
      if (ctx === 'settings') {
        S.settings[key] = key === 'safeSeconds' || key === 'zoom' ? Number(val) : val;
        if (key === 'zoom') api.setZoom(S.settings.zoom);
        saveSettings();
        return;
      }
      const d = getDraft(ctx);
      if (!d || d[key] === val) return;
      d[key] = val;
      if (key === 'dnsMode' && val === 'manual' && !d.dns.some(Boolean)) {
        const a = editorAdapter(ctx);
        d.dns = a && a.dns.length ? a.dns.slice(0, 4) : ['', ''];
        if (d.dns.length < 2) d.dns.push('');
      }
      if (key === 'mode' && val === 'static' && !d.ips.length) d.ips = [{ ip: '', mask: '' }];
      let dnsKept = false;
      if (key === 'mode' && val === 'static' && d.dnsMode === 'auto') {
        // DHCP'den gelen DNS statik IP'ye geçince kaybolur: mevcut DNS'i koru
        const a = editorAdapter(ctx);
        if (a && a.dhcp && a.dns.length) { d.dnsMode = 'manual'; d.dns = a.dns.slice(0, 4); if (d.dns.length < 2) d.dns.push(''); dnsKept = true; }
      }
      if (dnsKept) {
        const ds = $(`[data-editor="${ctx}"] [data-key="dnsMode"]`).parentElement;
        ds.style.setProperty('--i', 1);
        $$('button', ds).forEach((b) => b.classList.toggle('on', b.dataset.val === 'manual'));
      }
      rerenderParts(ctx, key === 'mode' ? (dnsKept ? ['ip', 'gw', 'dns'] : ['ip', 'gw']) : ['dns']);
      if (key === 'mode' && val === 'static') {
        const first = $(`[data-editor="${ctx}"] [data-k="ip"][data-i="0"]`);
        if (first && !first.value) first.focus();
      }
    },
    'ip-add': (el) => {
      const ctx = el.dataset.ctx;
      const d = getDraft(ctx);
      const prev = d.ips[d.ips.length - 1];
      d.ips.push({ ip: '', mask: prev && prev.mask ? prev.mask : '' });
      rerenderParts(ctx, ['ip']);
      const inp = $(`[data-editor="${ctx}"] [data-k="ip"][data-i="${d.ips.length - 1}"]`);
      if (inp) inp.focus();
    },
    'ip-remove': (el) => {
      const ctx = el.dataset.ctx;
      const d = getDraft(ctx);
      if (d.ips.length <= 1) return;
      d.ips.splice(Number(el.dataset.i), 1);
      rerenderParts(ctx, ['ip']);
    },
    'mask-menu': (el) => {
      const ctx = el.dataset.ctx;
      const i = Number(el.dataset.i);
      const d = getDraft(ctx);
      const cur = C.parseSubnet(d.ips[i].mask);
      openMenu(el, [{ head: 'Sık kullanılan maskeler' }, ...MASK_CHOICES.map((p) => ({
        label: `/${p}   ${C.maskText(p)}`,
        sub: `${nf.format(p >= 31 ? (p === 32 ? 1 : 2) : 2 ** (32 - p) - 2)} cihaz`,
        check: cur === p,
        run: () => {
          d.ips[i].mask = C.maskText(p);
          const inp = $(`[data-editor="${ctx}"] [data-k="mask"][data-i="${i}"]`);
          if (inp) inp.value = d.ips[i].mask;
          updateEditorMeta(ctx);
        },
      }))]);
    },
    'gw-suggest': (el) => {
      const ctx = el.dataset.ctx;
      const d = getDraft(ctx);
      const s = gwSuggestion(d);
      if (!s) return;
      d.gateway = s;
      const inp = $(`[data-editor="${ctx}"] [data-k="gateway"]`);
      if (inp) inp.value = s;
      updateEditorMeta(ctx);
    },
    'dns-preset': (el) => {
      const ctx = el.dataset.ctx;
      const d = getDraft(ctx);
      const p = DNS_PRESETS[Number(el.dataset.preset)];
      d.dns = [...p.s];
      rerenderParts(ctx, ['dns']);
    },
    'dns-add': (el) => {
      const ctx = el.dataset.ctx;
      const d = getDraft(ctx);
      d.dns.push('');
      rerenderParts(ctx, ['dns']);
      const inp = $(`[data-editor="${ctx}"] [data-k="dns"][data-i="${d.dns.length - 1}"]`);
      if (inp) inp.focus();
    },
    'dns-remove': (el) => {
      const ctx = el.dataset.ctx;
      const d = getDraft(ctx);
      if (d.dns.length <= 1) return;
      d.dns.splice(Number(el.dataset.i), 1);
      rerenderParts(ctx, ['dns']);
    },

    revert: () => {
      const a = selAdapter();
      if (!a) return;
      S.drafts[a.ifIndex] = cfgToDraft(adapterToConfig(a));
      S.showAll.main = false;
      render();
    },
    apply: () => applyMain(),
    'save-profile': () => saveCurrentAsProfile(),
    'new-profile': () => openProfileEditor(null),
    'profile-save': () => saveProfileFromSheet(),
    'pe-color': (el) => { S.pdraft.color = el.dataset.color; $$('.sw').forEach((b) => b.classList.toggle('on', b === el)); peIconSync(); },
    'pe-icon': (el) => { S.pdraft.icon = el.dataset.icon; S.pdraft.iconAuto = false; peIconSync(); },
    'toggle-fav': (el) => {
      const p = S.profiles.find((x) => x.id === el.dataset.id);
      if (!p) return;
      p.favorite = !p.favorite;
      saveProfiles();
      render();
    },
    'profile-menu': (el) => {
      const p = S.profiles.find((x) => x.id === el.dataset.id);
      if (!p) return;
      openMenu(el, [
        { icon: I.edit, label: 'Düzenle', run: () => openProfileEditor(p) },
        { icon: I.copy, label: 'Çoğalt', run: () => { const c = { ...clone(p), id: uid(), name: `${p.name} (kopya)`, lastUsed: null, created: Date.now() }; S.profiles.push(c); saveProfiles(); render(); toast('Profil çoğaltıldı', 'ok'); } },
        '-',
        { icon: I.trash, label: 'Sil', danger: true, run: async () => {
          const ok = await confirmSheet({ title: `“${esc(p.name)}” silinsin mi?`, text: 'Bu profil kalıcı olarak silinir. Ağ ayarların değişmez.', ok: 'Sil', danger: true, icon: I.trash });
          if (!ok) return;
          S.profiles = S.profiles.filter((x) => x.id !== p.id);
          saveProfiles();
          render();
          toast('Profil silindi', 'info');
        } },
      ]);
    },
    'quick-apply': (el) => {
      const p = S.profiles.find((x) => x.id === el.dataset.id);
      if (p) quickApplySheet(p, el.dataset.target ? Number(el.dataset.target) : undefined);
      $('#app').classList.remove('drawer');
    },
    'qa-pick': (el) => { S.qa.target = Number(el.dataset.if); renderQuickApply(); },
    'qa-go': () => quickApplyGo(),
    'sheet-close': () => closeSheet(),
    'confirm-yes': () => S.confirmResolve && S.confirmResolve(true),
    'confirm-no': () => S.confirmResolve && S.confirmResolve(false),
    'flow-answer': (el) => S.flowAnswer && S.flowAnswer(el.dataset.v === '1'),
    'flow-keep': () => S.flowResolve && S.flowResolve(true),
    'flow-revert': () => S.flowResolve && S.flowResolve(false),

    'export-profiles': async () => { const r = await api.exportProfiles(); if (r.ok) toast(`${r.count} profil dışa aktarıldı`, 'ok'); },
    'import-profiles': () => importProfiles(),
    'history-restore': async (el) => {
      const e = S.history.find((x) => x.id === el.dataset.id);
      if (!e) return;
      const a = S.adapters.find((x) => x.name === e.adapter) || adapterById(e.ifIndex);
      if (!a) return toast('Bu bağdaştırıcı artık bulunamıyor', 'err');
      const ok = await applyFlow(a, e.before, `Geri dönüş: ${e.label}`);
      if (ok) { S.selIf = a.ifIndex; S.view = 'adapter'; }
      render();
    },
    'clear-history': async () => {
      const ok = await confirmSheet({ title: 'Zaman çizelgesi temizlensin mi?', text: 'Ayar değişiklikleri ve olay kayıtları silinir. Kesinti ve hız testi geçmişi Bağlantı sayfası için korunur. Ağ ayarların değişmez.', ok: 'Temizle', danger: true, icon: I.trash });
      if (!ok) return;
      S.history = [];
      saveHistory();
      S.events = [];
      api.storeSet('events', S.events);
      render();
    },
    'set-toggle': (el) => {
      S.settings[el.dataset.key] = el.checked;
      saveSettings();
      if (el.dataset.key === 'showVirtual') renderSidebar();
      if (el.dataset.key === 'safeMode') renderView();
      if (el.dataset.key === 'mini') setMiniOn(el.checked);
      if (el.dataset.key === 'autoShare' || el.dataset.key === 'insecureAlert' || el.dataset.key === 'openWifiGuard') secCheck();
      if (el.dataset.key === 'compact') applyCompact();
      if (el.dataset.key === 'sound' && el.checked) chime('up', true);
      if (el.dataset.key === 'gwWatch' && el.checked) gwWatch();
    },
    'pe-fav': (el) => { S.pdraft.favorite = el.checked; },
    'public-ip': () => doPublicIp(),
    ping: () => doPing(),
    flushdns: () => doFlush(),
    ncpa: () => api.openNcpa(),
  };

  Object.assign(actions, newActions, newActions2, newActions3, {
    about: () => { closeMenu(); aboutSheet(); },
    shortcuts: () => shortcutsSheet(),
    'open-data': () => api.openDataDir(),
    'copy-diag': () => copyText(diagText(), 'Tanılama bilgisi kopyalandı'),
    'ping-target': (el) => { S.tools.pingHost = el.dataset.v; const i = $('#ping-host'); if (i) i.value = el.dataset.v; doPing(); },
  });

  document.addEventListener('click', (ev) => {
    if (ev.isTrusted) S.lastClickX = ev.clientX;
    const el = ev.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const act = el.dataset.act;
    if (el.matches('input[type="checkbox"]')) return; // change olayında işlenir
    const fn = actions[act];
    if (fn) { if (el.tagName === 'BUTTON' || el.tagName === 'A') ev.preventDefault(); fn(el, ev); }
  });

  document.addEventListener('change', (ev) => {
    const el = ev.target;
    if (el.matches('input[type="checkbox"][data-act]')) { const fn = actions[el.dataset.act]; if (fn) fn(el); }
  });

  document.addEventListener('input', (ev) => {
    const el = ev.target;
    if (el.dataset.k) return onEditorInput(el);
    if (el.id === 'pal-q') { S.pal.q = el.value; S.pal.i = 0; renderPal(); return; }
    if (el.id === 'calc-in') { S.tools.calc = el.value; calcRefresh('input'); return; }
    if (el.id === 'calc-pfx') {
      const cp = calcParse(S.tools.calc);
      if (cp) { S.tools.calc = `${cp.ip}/${el.value}`; const ci = $('#calc-in'); if (ci) ci.value = S.tools.calc; }
      calcRefresh('slider');
      return;
    }
    if (el.id === 'ping-host') S.tools.pingHost = el.value;
    if (el.id === 'wifi-q') { S.wifi.q = el.value; paint('#wifi-list', wifiListHtml()); }
    if (el.id === 'port-host') S.tools.portHost = el.value;
    if (el.id === 'port-list') S.tools.portList = el.value;
    if (el.id === 'upd-src') { S.settings.updateSource = el.value.trim(); clearTimeout(S.updSrcT); S.updSrcT = setTimeout(saveSettings, 500); }
  });

  document.addEventListener('paste', (ev) => {
    if (ev.target.id !== 'pm-q') return;
    const txt = (ev.clipboardData && ev.clipboardData.getData('text')) || '';
    if (!/[\r\n\t]/.test(txt.trim())) return;
    ev.preventDefault();
    pmAdd(pmParse(txt));
  });
  window.addEventListener('resize', () => { if (S.view === 'pingmon') requestAnimationFrame(pmDrawAll); });

  document.addEventListener('focusout', (ev) => { if (ev.target.dataset && ev.target.dataset.k) onEditorBlur(ev.target); });

  document.addEventListener('keydown', (ev) => {
    if (S.tour) { tourKey(ev); return; }
    if (ev.target && ev.target.closest && ev.target.closest('.tm-pane') && !S.pal && !sheetOpen()) return;
    const k = ev.key;
    const ctrl = ev.ctrlKey || ev.metaKey;
    if (S.pal) {
      if (k === 'Escape') { ev.preventDefault(); closePalette(); }
      else if (k === 'ArrowDown') { ev.preventDefault(); S.pal.i = Math.min(S.pal.i + 1, S.pal.items.length - 1); renderPal(); }
      else if (k === 'ArrowUp') { ev.preventDefault(); S.pal.i = Math.max(S.pal.i - 1, 0); renderPal(); }
      else if (k === 'Enter') { ev.preventDefault(); runPal(S.pal.i); }
      return;
    }
    if (k === 'Escape') {
      if ($('#menu-root').classList.contains('open')) { closeMenu(); if (menuAnchor && menuAnchor.isConnected) menuAnchor.focus(); return; }
      if (sheetOpen() && $('#sheet').dataset.dismiss !== '0') { if (S.confirmResolve) S.confirmResolve(false); else closeSheet(); return; }
      if ($('#app').classList.contains('drawer')) return $('#app').classList.remove('drawer');
      return;
    }
    if (ctrl && lower(k) === 'k') { ev.preventDefault(); return openPalette(); }
    if (ctrl && (k === '+' || k === '=' || k === '-' || k === '0') && !ev.altKey) { ev.preventDefault(); return stepZoom(k === '0' ? 0 : k === '-' ? -1 : 1); }
    if (ctrl && (k === '/' || ev.code === 'Slash')) { ev.preventDefault(); return shortcutsSheet(); }
    if (ctrl && (k === ',' || ev.code === 'Comma') && !sheetOpen()) { ev.preventDefault(); return setView('settings'); }
    if (keyNav(ev)) return;
    if (ctrl && lower(k) === 'r') { ev.preventDefault(); return refreshAdapters(); }
    if (sheetOpen()) {
      if (k === 'Tab') return trapTab(ev, $('#sheet .sheet'));
      if (k === 'Enter' && !ev.shiftKey && ev.target.tagName !== 'BUTTON') {
        const p = $('#sheet [data-primary]');
        if (p && !p.disabled) { ev.preventDefault(); p.click(); }
      }
      return;
    }
    if (ctrl && k === 'Enter' && S.view === 'adapter') { ev.preventDefault(); return applyMain(); }
    if (ctrl && lower(k) === 's') { ev.preventDefault(); return saveCurrentAsProfile(); }
    if (ctrl && /^[1-9]$/.test(k)) {
      const p = S.profiles.filter((x) => x.favorite)[Number(k) - 1];
      if (p) { ev.preventDefault(); quickApplySheet(p); }
      return;
    }
    if (k === 'Enter' && S.view === 'adapter' && ev.target.matches('[data-editor="main"] input')) { ev.preventDefault(); applyMain(); }
    if (k === 'Enter' && ev.target.id === 'ping-host') { ev.preventDefault(); doPing(); }
    if (k === 'Enter' && ev.target.id === 'pm-q') { ev.preventDefault(); newActions3['pm-add'](); }
    if (k === 'Enter' && (ev.target.id === 'port-host' || ev.target.id === 'port-list')) { ev.preventDefault(); runPortCheck(); }
  });

  $('#scroll').addEventListener('scroll', (ev) => {
    $('#main').classList.toggle('scrolled', ev.target.scrollTop > 36);
  }, { passive: true });

  // ============================================================ başlangıç
  async function init() {
    if (new URLSearchParams(location.search).get('mica') === '1') document.documentElement.classList.add('mica');
    else document.documentElement.classList.add('no-mica');
    rollObs.observe(document.body, { childList: true, subtree: true });
    render();
    const [info, st] = await Promise.all([api.sysInfo(), api.storeGet()]);
    S.isAdmin = info.isAdmin;
    S.version = info.version;
    S.sys = info;
    S.profiles = st.profiles || [];
    // Eski emoji simgeli profilleri yeni simge setine taşı
    if (S.profiles.some((p) => !PI.list[p.icon])) {
      S.profiles = S.profiles.map((p) => { if (PI.list[p.icon]) return p; const q = { ...p, icon: PI.of(p) }; delete q.emoji; return q; });
      api.storeSet('profiles', S.profiles);
    }
    setTimeout(pushTrayIcons, 400);
    S.settings = st.settings || {};
    window.I18N.set(S.settings.lang || 'tr');
    if (S.settings.zoom && S.settings.zoom !== 1) api.setZoom(S.settings.zoom);
    S.history = st.history || [];
    S.speed.history = st.speed || [];
    S.outages = st.outages || [];
    S.devices = st.devices || {};
    S.events = st.events || [];
    S.schedules = st.schedules || [];
    S.secMem = st.secReport || {};
    S.inbox = Array.isArray(st.inbox) ? st.inbox : [];
    S.hourly = st.hourly && st.hourly.c ? st.hourly : { c: {} };
    if (!S.hourly.seeded) { S.speed.history.forEach(hourSpeed); S.hourly.seeded = 1; hourSave(true); }
    S.health = st.health && st.health.days ? st.health : { days: {} };
    S.wifiSeen = st.wifiSeen || {};
    S.sigmap = st.sigmap && st.sigmap.maps ? st.sigmap : { maps: {} };
    S.connSeen = st.connSeen && st.connSeen.pairs ? st.connSeen : null;
    S.ipOrder = st.ipOrder && typeof st.ipOrder === 'object' && !Array.isArray(st.ipOrder) ? st.ipOrder : {};
    pmLoad(st);
    api.onPm(onPmTick);
    ftLoad(st);
    api.onFt(onFtEv);
    S.favDevs = Array.isArray(st.favDevs) ? st.favDevs.filter((f) => f && f.id && C.parseIP(String(f.ip)) !== null) : [];
    applyCompact();
    api.onTraffic(onTrafficTick);
    api.onMiniChanged((v) => { S.settings.mini = !!v; saveSettings(); syncMiniUi(); });
    api.onUpdAvailable((info) => { S.upd.info = info; if (S.view === 'settings') paint('#upd-card', updHtml(), true); });
    api.onUpdProgress((p) => { S.upd.pct = p; if (S.view === 'settings') paint('#upd-card', updHtml(), true); });
    setTimeout(secCheck, 4000);
    render();
    await refreshAdapters({ reset: true });
    if ((Number(S.settings.tourV) || 0) < TOUR_V) setTimeout(() => { if (!S.tour) tourOpen(0); }, 450);
    bkLoad(st);
    api.cliState().then((c) => { S.cli = c; if (S.view === 'settings') renderView(); });
    api.onCli(async (q) => {
      let r;
      try { r = await cliRun(q.argv || []); } catch (e) { r = { ok: false, text: `Hata: ${e.message}` }; }
      api.cliReply({ id: q.id, ok: r.ok, text: r.text });
    });
    api.cliReady();
    api.onWebEv((v) => {
      const tb = S.web.tabs.find((x) => x.id === v.id);
      if (!tb) return;
      for (const k of ['url', 'title', 'loading', 'back', 'fwd']) if (v[k] !== undefined && (k !== 'url' || v.url)) tb[k] = v[k];
      if (v.err) tb.err = v.err; else if (v.loading) tb.err = null;
      webPaint();
    });
    api.termShells().then((s) => { S.term.shells = s; });
    api.onTerm((v) => {
      const tb = S.term.tabs.find((x) => x.id === v.id);
      if (!tb) return;
      if (v.d) tb.x.write(v.d);
      if (v.exit !== undefined) {
        tb.alive = false; tb.exit = v.exit;
        tb.x.write(`\r\n\x1b[90m— oturum sona erdi · yeniden başlatmak için Enter —\x1b[0m\r\n`);
        termPaintTabs();
      }
    });
    api.onWebPopup((v) => openPanel(v.url, { force: true, newTab: true }));
    api.onWebKey((v) => { if (v.k === 'close') webClose(v.id); else if (v.k === 'address') { const a = $('#web-addr'); if (a) { a.focus(); a.select(); } } });
    api.onWebLogin((q) => { if (S.web.cur !== q.id) { S.web.cur = q.id; if (S.view === 'web') renderView(); } onWebLogin(q); });
    api.onTrayApply((id) => {
      const p = S.profiles.find((x) => x.id === id);
      if (p) { closePalette(); closeMenu(); quickApplySheet(p); }
    });
    api.onFocus(() => { if (!sheetOpen()) refreshAdapters({ quiet: true }); });
    api.onSpeed((p) => { if (S.speed.busy) { S.speed.live = p; paintSpeed(); } });
    api.onNav((v) => (v === 'speed' ? startSpeed() : v === 'troubleshoot' ? troubleshoot() : v === 'about' ? aboutSheet() : v === 'update' ? (setView('settings'), setTimeout(() => { const u = $('#upd-sec'); if (u) u.scrollIntoView({ block: 'start' }); }, 80)) : setView(v)));
    api.onDnsProgress((p) => { S.tools.dnsPct = p; const b = $('#dns-card .bar i'); if (b) b.style.width = `${p}%`; const t = $('#dns-pct'); if (t) t.textContent = p; });
    api.onSsid((s) => onSsidChange(s));
    onSsidChange(await api.wifiCurrent());
    monTick();
    // Arka plan işleri: yeni cihaz taraması (10 dk) ve otomatik hız testi (5 dk'da bir kontrol)
    setTimeout(bgScan, 60000);
    setInterval(bgScan, 10 * 60000);
    setTimeout(autoSpeedTick, 3 * 60000);
    setInterval(autoSpeedTick, 5 * 60000);
    setInterval(() => { if (document.hasFocus() && !sheetOpen() && !S.pal) refreshAdapters({ quiet: true }); }, 15000);
    // 1.6/1.7: sağlık puanı kaydı, haftalık özet ve komşu ağ takibi
    setTimeout(healthRecord, 5 * 60000);
    setInterval(healthRecord, 30 * 60000);
    setTimeout(weeklyTick, 20000);
    setInterval(weeklyTick, 10 * 60000);
    setTimeout(bgNets, 90000);
    setInterval(bgNets, 30 * 60000);
    window.addEventListener('beforeunload', () => hourSave(true));
  }

  init();
})();

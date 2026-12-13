'use strict';
// Vela içinde cihaz yönetim panelleri: her sekme ayrı bir WebContentsView, ana pencerenin içerik alanına yerleşir.
// Kendi oturum bölümü (çerezler kalıcı), yerel ağdaki cihazların kendinden imzalı sertifikaları kabul edilir.

const { WebContentsView, session, Menu, clipboard, shell } = require('electron');
const net = require('net');

// Sertifika denetimi YALNIZCA gerçek özel IP adreslerinde, localhost'ta ve tek etiketli / .local yerel adlarda atlanır.
// Adres önek kalıbıyla değil, çözümlenerek denetlenir: "10.ornek.com" gibi herkese açık alan adları özel sayılmaz.
function isPrivateV4(h) {
  if (net.isIPv4(h) !== true) return false;
  const [a, b] = h.split('.').map(Number);
  return a === 10 || a === 127 || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 100 && b >= 64 && b <= 127);
}
function isPrivateV6(h) {
  if (net.isIPv6(h) !== true) return false;
  const x = h.toLowerCase();
  if (x === '::1') return true;
  const m = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(x);
  if (m) return isPrivateV4(m[1]);
  return /^fe[89ab][0-9a-f]:/.test(x) || /^f[cd][0-9a-f]{2}:/.test(x);
}
function isPrivateHost(host) {
  const h = String(host || '').trim().replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
  if (!h) return false;
  if (net.isIP(h)) return isPrivateV4(h) || isPrivateV6(h);
  if (/^[\d.x]+$/.test(h)) return false; // sayısal ama geçersiz IP biçimleri (0x7f.1, 192.168.1 …)
  if (h === 'localhost') return true;
  return /^[a-z0-9][a-z0-9-]{0,62}$/.test(h) || /^([a-z0-9][a-z0-9-]{0,62}\.)*[a-z0-9][a-z0-9-]{0,62}\.local$/.test(h);
}
const okUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (_) { return ''; } };

function create({ win, send }) {
  const tabs = new Map(); // id → { view, id }
  let shown = null;
  const logins = new Map();
  let ses = null;

  function sess() {
    if (ses) return ses;
    ses = session.fromPartition('persist:vela-panels');
    // Yerel cihazlar çoğunlukla kendinden imzalı sertifika kullanır: yalnızca yerel adreslerde kabul et
    ses.setCertificateVerifyProc((req, cb) => cb(isPrivateHost(req.hostname) ? 0 : -3));
    ses.setPermissionRequestHandler((_wc, perm, cb) => cb(['clipboard-sanitized-write', 'fullscreen'].includes(perm)));
    return ses;
  }

  function state(t, extra = {}) {
    const wc = t.view.webContents;
    if (wc.isDestroyed()) return;
    const nh = wc.navigationHistory;
    send('web:ev', { id: t.id, url: wc.getURL(), title: wc.getTitle(), loading: wc.isLoading(), back: nh ? nh.canGoBack() : wc.canGoBack(), fwd: nh ? nh.canGoForward() : wc.canGoForward(), ...extra });
  }

  function open(id, url) {
    const u = okUrl(url);
    if (!u) return { ok: false, error: 'Geçersiz adres' };
    if (tabs.has(id)) { tabs.get(id).view.webContents.loadURL(u); return { ok: true }; }
    const view = new WebContentsView({ webPreferences: { session: sess(), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false } });
    view.setBackgroundColor('#ffffff');
    view.setVisible(false);
    win.contentView.addChildView(view);
    const t = { id, view };
    tabs.set(id, t);
    const wc = view.webContents;
    const upd = () => state(t);
    wc.on('did-start-loading', upd);
    wc.on('did-stop-loading', upd);
    wc.on('did-navigate', upd);
    wc.on('did-navigate-in-page', upd);
    wc.on('page-title-updated', upd);
    wc.on('did-fail-load', (_e, code, desc, vurl, main) => { if (main && code !== -3) state(t, { err: { code, desc, url: vurl } }); });
    wc.on('page-favicon-updated', (_e, icons) => send('web:ev', { id, icon: (icons || [])[0] || '' }));
    wc.setWindowOpenHandler(({ url: nu }) => { const v = okUrl(nu); if (v) send('web:popup', { from: id, url: v }); return { action: 'deny' }; });
    wc.on('will-navigate', (e, nu) => { if (!okUrl(nu)) e.preventDefault(); });
    // HTTP kimlik doğrulama (çoğu kamera ve switch): soruyu Vela'ya sor, defterdeki bilgiyle ya da kullanıcıya
    wc.on('login', (e, det, auth, cb) => {
      e.preventDefault();
      const rid = Math.random().toString(36).slice(2, 10);
      logins.set(rid, cb);
      let host = auth.host;
      try { host = new URL(det.url).host; } catch (_) {}
      send('web:login', { rid, id, host, realm: auth.realm || '' });
      setTimeout(() => { const f = logins.get(rid); if (f) { logins.delete(rid); try { f(); } catch (_) {} } }, 5 * 60 * 1000);
    });
    wc.on('before-input-event', (e, inp) => {
      if (inp.type !== 'keyDown') return;
      const k = inp.key;
      if (k === 'F5' || ((inp.control || inp.meta) && k.toLowerCase() === 'r')) { e.preventDefault(); wc.reload(); }
      else if (inp.alt && k === 'ArrowLeft') { e.preventDefault(); if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack(); }
      else if (inp.alt && k === 'ArrowRight') { e.preventDefault(); if (wc.navigationHistory.canGoForward()) wc.navigationHistory.goForward(); }
      else if ((inp.control || inp.meta) && k.toLowerCase() === 'w') { e.preventDefault(); send('web:key', { id, k: 'close' }); }
      else if ((inp.control || inp.meta) && k.toLowerCase() === 'l') { e.preventDefault(); send('web:key', { id, k: 'address' }); }
    });
    wc.on('context-menu', (_e, p) => {
      const items = [];
      if (p.linkURL && okUrl(p.linkURL)) items.push({ label: 'Bağlantıyı yeni sekmede aç', click: () => send('web:popup', { from: id, url: p.linkURL }) }, { label: 'Bağlantıyı kopyala', click: () => clipboard.writeText(p.linkURL) }, { type: 'separator' });
      if (p.isEditable) items.push({ role: 'cut', label: 'Kes' }, { role: 'copy', label: 'Kopyala' }, { role: 'paste', label: 'Yapıştır' }, { role: 'selectAll', label: 'Tümünü seç' });
      else if (p.selectionText) items.push({ role: 'copy', label: 'Kopyala' });
      if (items.length && items[items.length - 1].type !== 'separator') items.push({ type: 'separator' });
      items.push({ label: 'Geri', enabled: wc.navigationHistory.canGoBack(), click: () => wc.navigationHistory.goBack() }, { label: 'Yenile', click: () => wc.reload() }, { label: 'Tarayıcıda aç', click: () => shell.openExternal(wc.getURL()) });
      Menu.buildFromTemplate(items).popup({ window: win });
    });
    wc.loadURL(u).catch(() => {});
    return { ok: true };
  }

  function show(id, b) {
    for (const [k, t] of tabs) {
      const vis = k === id && b && b.width > 20 && b.height > 20;
      if (vis) t.view.setBounds({ x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) });
      if (t.view.getVisible() !== vis) t.view.setVisible(vis);
    }
    shown = id;
    return true;
  }
  function hide() { for (const t of tabs.values()) if (t.view.getVisible()) t.view.setVisible(false); shown = null; return true; }
  function close(id) {
    const t = tabs.get(id);
    if (!t) return true;
    tabs.delete(id);
    try { win.contentView.removeChildView(t.view); } catch (_) {}
    try { t.view.webContents.close(); } catch (_) {}
    return true;
  }
  function act(a) {
    const t = tabs.get(a && a.id);
    if (!t) return false;
    const wc = t.view.webContents;
    const h = wc.navigationHistory;
    switch (a.k) {
      case 'back': if (h.canGoBack()) h.goBack(); break;
      case 'fwd': if (h.canGoForward()) h.goForward(); break;
      case 'reload': wc.reload(); break;
      case 'hard': wc.reloadIgnoringCache(); break;
      case 'stop': wc.stop(); break;
      case 'go': { const u = okUrl(a.url); if (u) wc.loadURL(u).catch(() => {}); break; }
      case 'external': shell.openExternal(wc.getURL()); break;
      case 'zoomin': wc.setZoomLevel(Math.min(4, wc.getZoomLevel() + 0.5)); break;
      case 'zoomout': wc.setZoomLevel(Math.max(-4, wc.getZoomLevel() - 0.5)); break;
      case 'zoom0': wc.setZoomLevel(0); break;
      case 'clear': sess().clearStorageData(); sess().clearAuthCache(); break;
      default: return false;
    }
    return true;
  }
  function login(a) {
    const cb = logins.get(a && a.rid);
    if (!cb) return false;
    logins.delete(a.rid);
    try { if (a.cancel) cb(); else cb(String(a.user || ''), String(a.pass || '')); } catch (_) {}
    return true;
  }
  return { open, show, hide, close, act, login, shownId: () => shown, closeAll() { for (const id of [...tabs.keys()]) close(id); } };
}

module.exports = { create, isPrivateHost };

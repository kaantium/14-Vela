'use strict';
const { app, BrowserWindow, ipcMain, Tray, Menu, nativeTheme, nativeImage, dialog, shell, net, globalShortcut, Notification, screen, safeStorage } = require('electron');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');
// Proje yerleşimi: src/main (bu klasör), src/renderer (arayüz), assets (simgeler, veri)
const RENDERER = path.join(__dirname, '..', 'renderer');
const ASSETS = path.join(__dirname, '..', '..', 'assets');
const ops = require('./network/netops');
const store = require('./store');
const wifi = require('./network/wifi');
const speed = require('./network/speedtest');
const probe = require('./network/probe');
const QRCode = require('qrcode');
const dns = require('dns');
const trafficMod = require('./network/traffic');
const pingmonMod = require('./tools/pingmon');
const fieldMod = require('./tools/fieldtools');
const webMod = require('./tools/webpanel');
const termMod = require('./tools/termhost');
const updater = require('./updater');
const security = require('./network/security');
const geo = require('./network/geo');
const tcp = require('net');
let EN = {};
try { EN = require('../renderer/i18n-en.js'); } catch (_) { /* sözlük yok */ }
const t = (s) => (store.get().settings.lang === 'en' && EN[s]) || s;

// Geliştirme sürümü (electron.exe) ayrı kimlik kullanır: aksi halde Windows görev çubuğu
// kurulu Vela'nın simgesi yerine Electron simgesini önbelleğe alıp gösterebilir
app.setAppUserModelId(app.isPackaged ? 'com.kaantium.vela' : 'com.kaantium.vela.dev');

let win = null;
let tray = null;
let isAdmin = false;
let quitting = false;
let ssidWatch = null;
let trayIcons = {}; // profil kimliği → 16 px simge (arayüzden çizilip gönderilir)
let mini = null;     // köşedeki mini pencere
let traffic = null;
let pingmon = null;
let field = null;
let web = null;
let term = null;
const termOf = () => term || (term = termMod.create({ binDir: cliDir(), send: (ch, v) => { if (win && !win.isDestroyed()) win.webContents.send(ch, v); } }));
const webOf = () => web || (web = webMod.create({ win, send: (ch, v) => { if (win && !win.isDestroyed()) win.webContents.send(ch, v); } }));

// ---------------------------------------------------------------- fotoğraflar (saha notu, cihaz defteri)
const photoDir = () => path.join(app.getPath('userData'), 'photos');
const PHOTO_ID = /^[a-f0-9]{16}$/;
const b64of = (s) => String(s || '').replace(/^data:image\/[a-z]+;base64,/, '');

// ---------------------------------------------------------------- komut satırı (vela.cmd → yerel TCP, belirteçli)
let cliSrv = null;
let cliReady = false;
const cliQueue = [];
const cliWait = new Map();
const cliDir = () => path.join(process.env.LOCALAPPDATA || app.getPath('userData'), 'Vela', 'cli');
const cliCmdPath = () => path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WindowsApps', 'vela.cmd');
function cliDispatch(argv) {
  return new Promise((resolve) => {
    const id = crypto.randomBytes(6).toString('hex');
    const tm = setTimeout(() => { cliWait.delete(id); resolve({ ok: false, text: 'Vela yanıt vermedi (zaman aşımı)' }); }, 180000);
    cliWait.set(id, (r) => { clearTimeout(tm); resolve(r); });
    const go = () => { if (win && !win.isDestroyed()) win.webContents.send('cli:cmd', { id, argv }); };
    if (cliReady) go(); else cliQueue.push(go);
  });
}
function writeCliFiles() {
  fs.mkdirSync(cliDir(), { recursive: true });
  fs.writeFileSync(path.join(cliDir(), 'vela-cli.ps1'), '\uFEFF' + CLI_PS.replace('__EXE__', process.execPath.replace(/'/g, "''")), 'utf8');
  fs.writeFileSync(path.join(cliDir(), 'vela.cmd'), '@echo off\r\npowershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0vela-cli.ps1" %*\r\n', 'ascii');
}
function startCli() {
  try { writeCliFiles(); } catch (_) {}
  const token = crypto.randomBytes(24).toString('hex');
  cliSrv = tcp.createServer((sock) => {
    let buf = '';
    sock.setEncoding('utf8');
    sock.on('error', () => {});
    sock.setTimeout(200000, () => sock.destroy());
    sock.on('data', async (d) => {
      buf += d;
      if (buf.length > 65536) { sock.destroy(); return; }
      const i = buf.indexOf('\n');
      if (i < 0) return;
      const line = buf.slice(0, i);
      buf = '';
      const reply = (r) => { try { sock.end(JSON.stringify(r) + '\n'); } catch (_) {} };
      let req;
      try { req = JSON.parse(line.replace(/^\uFEFF/, '')); } catch (_) { reply({ ok: false, text: 'Geçersiz istek' }); return; }
      if (!req || typeof req.token !== 'string' || req.token.length !== token.length || !crypto.timingSafeEqual(Buffer.from(req.token), Buffer.from(token))) { reply({ ok: false, text: 'Yetkisiz' }); return; }
      if (store.get().settings.cli === false) { reply({ ok: false, text: 'Komut satırı erişimi kapalı. Vela › Ayarlar › Komut satırı bölümünden açabilirsin.' }); return; }
      const argv = (Array.isArray(req.argv) ? req.argv : req.argv ? [req.argv] : []).map((x) => String(x)).slice(0, 40);
      reply(await cliDispatch(argv));
    });
  });
  cliSrv.on('error', () => {});
  cliSrv.listen(0, '127.0.0.1', () => {
    try {
      fs.mkdirSync(cliDir(), { recursive: true });
      fs.writeFileSync(path.join(cliDir(), 'endpoint.json'), JSON.stringify({ port: cliSrv.address().port, token, pid: process.pid }));
    } catch (_) {}
  });
}
const CLI_PS = String.raw`param([Parameter(ValueFromRemainingArguments = $true)][string[]]$Rest)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$ep = Join-Path $PSScriptRoot 'endpoint.json'
function Connect-Vela {
  if (-not (Test-Path -LiteralPath $ep)) { return $null }
  try {
    $e = Get-Content -LiteralPath $ep -Raw -Encoding UTF8 | ConvertFrom-Json
    $c = New-Object Net.Sockets.TcpClient
    $c.Connect('127.0.0.1', [int]$e.port)
    return ,@($c, [string]$e.token)
  } catch { return $null }
}
$conn = Connect-Vela
if (-not $conn) {
  $exe = '__EXE__'
  if (-not (Test-Path -LiteralPath $exe)) { [Console]::Error.WriteLine('Vela bulunamadı: ' + $exe); exit 2 }
  Write-Host 'Vela çalışmıyor, başlatılıyor…' -ForegroundColor DarkGray
  Start-Process -FilePath $exe -ArgumentList '--hidden'
  for ($i = 0; $i -lt 80 -and -not $conn; $i++) { Start-Sleep -Milliseconds 500; $conn = Connect-Vela }
  if (-not $conn) { [Console]::Error.WriteLine('Vela başlatılamadı.'); exit 2 }
}
$client = $conn[0]
$s = $client.GetStream()
$w = New-Object IO.StreamWriter($s, (New-Object Text.UTF8Encoding($false)))
$w.AutoFlush = $true
$r = New-Object IO.StreamReader($s, [Text.Encoding]::UTF8)
$argv = @(); if ($Rest) { $argv = @($Rest) }
$w.WriteLine((ConvertTo-Json -Compress -Depth 3 -InputObject @{ token = $conn[1]; argv = $argv }))
$line = $r.ReadLine()
$client.Close()
if (-not $line) { [Console]::Error.WriteLine('Vela yanıt vermedi.'); exit 1 }
$res = $line | ConvertFrom-Json
if ($res.ok) { [Console]::Out.WriteLine([string]$res.text); exit 0 } else { [Console]::Error.WriteLine([string]$res.text); exit 1 }
`;
const fieldOf = () => field || (field = fieldMod.create({ send: (e) => send('ft:ev', e), isAdmin: () => ops.isAdmin() }));
let lastMon = null;  // mini pencere için son bağlantı durumu
const send = (ch, v) => { if (win && !win.isDestroyed()) win.webContents.send(ch, v); if (mini && !mini.isDestroyed()) mini.webContents.send(ch, v); };

// ---------------------------------------------------------------- mini pencere
const MINI_W = 264, MINI_H = 104;
function miniBounds() {
  const ui = store.get().ui || {};
  const wa = screen.getPrimaryDisplay().workArea;
  let x = wa.x + wa.width - MINI_W - 12, y = wa.y + wa.height - MINI_H - 12;
  if (ui.miniPos) {
    // Kayıtlı konum hâlâ bir ekranın içindeyse kullan (ekran ayrıldıysa köşeye dön)
    const d = screen.getDisplayMatching({ x: ui.miniPos.x, y: ui.miniPos.y, width: MINI_W, height: MINI_H });
    const w = d.workArea;
    if (ui.miniPos.x >= w.x - 20 && ui.miniPos.y >= w.y - 20 && ui.miniPos.x + MINI_W <= w.x + w.width + 20 && ui.miniPos.y + MINI_H <= w.y + w.height + 20) ({ x, y } = ui.miniPos);
  }
  return { x, y, width: MINI_W, height: MINI_H };
}
function openMini() {
  if (mini && !mini.isDestroyed()) { mini.showInactive(); return; }
  mini = new BrowserWindow({
    ...miniBounds(), frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
    alwaysOnTop: true, skipTaskbar: true, show: false, hasShadow: false, title: 'Vela mini',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  mini.setAlwaysOnTop(true, 'floating');
  mini.removeMenu();
  mini.loadFile(path.join(RENDERER, 'mini', 'mini.html'));
  mini.once('ready-to-show', () => { mini.showInactive(); if (lastMon) mini.webContents.send('mini:mon', lastMon); });
  let mvT = null;
  mini.on('moved', () => {
    clearTimeout(mvT);
    mvT = setTimeout(() => { if (!mini || mini.isDestroyed()) return; const [x, y] = mini.getPosition(); store.set('ui', { ...(store.get().ui || {}), miniPos: { x, y } }); }, 400);
  });
  mini.on('closed', () => { mini = null; });
}
function closeMini() { if (mini && !mini.isDestroyed()) mini.close(); mini = null; }
function setMini(on, fromUi) {
  if (on) openMini(); else closeMini();
  if (!fromUi && win) win.webContents.send('mini:changed', !!on);
  buildTrayMenu();
}

// ---------------------------------------------------------------- ters DNS (uygulama bağlantıları için)
const rdnsCache = new Map();
function rdns(ip) {
  if (rdnsCache.has(ip)) return rdnsCache.get(ip);
  const p = new Promise((res) => {
    const t = setTimeout(() => res(''), 1500);
    try { dns.reverse(ip, (e, h) => { clearTimeout(t); res(!e && h && h[0] ? h[0] : ''); }); } catch (_) { clearTimeout(t); res(''); }
  });
  if (rdnsCache.size > 3000) rdnsCache.clear();
  rdnsCache.set(ip, p);
  return p;
}
const iconCache = new Map();
async function fileIcon(p) {
  if (!p) return '';
  if (iconCache.has(p)) return iconCache.get(p);
  let url = '';
  try { url = (await app.getFileIcon(p, { size: 'normal' })).toDataURL(); } catch (_) {}
  iconCache.set(p, url);
  return url;
}
// Windows açılışında görev zamanlayıcıdan --hidden ile başlarsa yalnızca tepside dur
const startHidden = process.argv.includes('--hidden');

// Mica arka planı yalnızca Windows 11 (build 22000+) üzerinde
const winBuild = Number(String(os.release()).split('.')[2] || 0);
const supportsMica = process.platform === 'win32' && winBuild >= 22000;

const overlay = () => ({
  color: '#00000000',
  symbolColor: nativeTheme.shouldUseDarkColors ? '#f5f5f7' : '#1d1d1f',
  height: 44,
});

// İlk gösterimde pencere ekranı kaplasın (büyütülmüş); sonra kullanıcının seçimi korunur
let shownOnce = false;
function revealWindow() {
  if (!win) return;
  if (!shownOnce) { shownOnce = true; win.maximize(); }
  win.show();
}
function showWindow() {
  if (!win) return createWindow();
  if (win.isMinimized()) win.restore();
  revealWindow();
  win.focus();
}

function createWindow() {
  win = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 400,
    minHeight: 560,
    show: false,
    title: 'Vela',
    titleBarStyle: 'hidden',
    titleBarOverlay: overlay(),
    backgroundColor: supportsMica ? '#00000000' : nativeTheme.shouldUseDarkColors ? '#1c1c1e' : '#ececef',
    ...(supportsMica ? { backgroundMaterial: 'mica' } : {}),
    icon: path.join(ASSETS, 'vela.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      backgroundThrottling: false, // arka planda bağlantı izleme ve otomatik profil için
    },
  });
  win.removeMenu();
  win.loadFile(path.join(RENDERER, 'index.html'), { query: { mica: supportsMica ? '1' : '0' } });
  win.once('ready-to-show', () => { if (!startHidden) revealWindow(); });
  win.on('focus', () => win && win.webContents.send('win:focus'));
  win.on('close', (e) => {
    if (!quitting && store.get().settings.closeToTray) {
      e.preventDefault();
      win.hide();
    }
  });
  win.on('closed', () => { win = null; closeMini(); });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    else if (/^ms-settings:(network(-wifi)?|privacy-location)$/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

function buildTrayMenu() {
  if (!tray) return;
  const { profiles } = store.get();
  const favs = profiles.filter((p) => p.favorite);
  const shown = (favs.length ? favs : profiles).slice(0, 12);
  const items = [{ label: 'Vela', enabled: false }, { type: 'separator' }];
  if (shown.length) {
    items.push({ label: favs.length ? 'Favori profiller' : 'Profiller', enabled: false });
    for (const p of shown) {
      items.push({
        label: p.name,
        icon: trayIcons[p.id],
        click: () => { showWindow(); setTimeout(() => win && win.webContents.send('tray:apply', p.id), 150); },
      });
    }
    items.push({ type: 'separator' });
  }
  items.push(
    { label: t('İnternetim neden yok?'), click: () => { showWindow(); setTimeout(() => win && win.webContents.send('nav', 'troubleshoot'), 150); } },
    { label: t('Hız testi'), click: () => { showWindow(); setTimeout(() => win && win.webContents.send('nav', 'speed'), 150); } },
    { label: t('DNS önbelleğini temizle'), click: () => ops.tool({ action: 'flushdns' }) },
    { label: t('Mini pencere'), type: 'checkbox', checked: !!(mini && !mini.isDestroyed()), click: (it) => setMini(it.checked) },
    { label: t('Pencereyi göster'), click: showWindow },
    { type: 'separator' },
    { label: t('Vela hakkında'), click: () => { showWindow(); setTimeout(() => win && win.webContents.send('nav', 'about'), 150); } },
    { label: t('Çıkış'), click: () => { quitting = true; app.quit(); } }
  );
  tray.setContextMenu(Menu.buildFromTemplate(items));
}

function createTray() {
  const img = nativeImage.createFromPath(path.join(ASSETS, 'vela.ico'));
  tray = new Tray(img);
  tray.setToolTip('Vela');
  tray.on('click', () => {
    if (win && win.isVisible() && win.isFocused()) win.hide();
    else showWindow();
  });
  buildTrayMenu();
}

// Genel kısayol: her yerden profil menüsünü fare imlecinin yanında açar
function applyHotkey() {
  globalShortcut.unregisterAll();
  const key = store.get().settings.hotkey;
  if (!key || key === 'off') return;
  try {
    globalShortcut.register(key, () => {
      buildTrayMenu();
      tray && tray.popUpContextMenu();
    });
  } catch (_) { /* kısayol başka uygulamada kullanılıyor olabilir */ }
}

async function relaunchAsAdmin() {
  app.releaseSingleInstanceLock();
  const r = await ops.elevate(process.execPath, process.argv.slice(1).filter((a) => a !== '--hidden'), process.cwd());
  if (r.ok) {
    quitting = true;
    setTimeout(() => app.exit(0), 50);
    return { ok: true };
  }
  app.requestSingleInstanceLock();
  return { ok: false, error: 'Yönetici izni verilmedi' };
}

function registerIpc() {
  ipcMain.handle('sys:info', () => ({
    isAdmin, version: app.getVersion(), mica: supportsMica,
    electron: process.versions.electron, chrome: process.versions.chrome, node: process.versions.node,
    os: os.release(), build: winBuild, arch: process.arch, dataDir: app.getPath('userData'),
  }));
  // Canlı trafik ve uygulama bağlantıları
  ipcMain.handle('traffic:history', () => (traffic ? traffic.history() : { days: {}, hours: {} }));
  ipcMain.handle('net:conns', async () => {
    const r = await ops.conns();
    if (!r.ok) return r;
    const apps = Array.isArray(r.data.apps) ? r.data.apps : r.data.apps ? [r.data.apps] : [];
    const ips = [...new Set(apps.flatMap((a) => (Array.isArray(a.conns) ? a.conns : [a.conns]).filter(Boolean).map((c) => c.ip)))].slice(0, 400);
    const names = await Promise.all(ips.map(rdns));
    const host = Object.fromEntries(ips.map((ip, i) => [ip, names[i]]));
    for (const a of apps) {
      a.conns = (Array.isArray(a.conns) ? a.conns : [a.conns]).filter(Boolean).map((c) => ({ ...c, host: host[c.ip] || '', cc: geo.country(c.ip) }));
      a.services = Array.isArray(a.services) ? a.services : a.services ? [a.services] : [];
      a.icon = await fileIcon(a.path);
    }
    return { ok: true, data: { apps, total: r.data.total } };
  });
  // Ağ profili: Özel (paylaşım açık) / Ortak (paylaşım kapalı)
  ipcMain.handle('net:category', async (_e, a) => {
    const r = await ops.netCategory(a || {});
    if (r.ok) r.data = Array.isArray(r.data) ? r.data : r.data ? [r.data] : [];
    return r;
  });
  // Wi-Fi sinyal ve kanal analizi
  ipcMain.handle('wifi:signal', () => wifi.signal());
  ipcMain.handle('pm:start', (_e, cfg) => { if (!pingmon) pingmon = pingmonMod.create({ onTick: (t) => send('pm:tick', t) }); return pingmon.start(cfg || {}); });
  ipcMain.handle('ft:start', (_e, a) => fieldOf().start(a || {}));
  ipcMain.handle('ft:stop', (_e, a) => fieldOf().stop(a || {}));
  ipcMain.handle('ft:wake', (_e, a) => fieldOf().wake(a || {}));
  ipcMain.handle('ft:dhcp-start', (_e, a) => fieldOf().dhcpStart(a || {}));
  ipcMain.handle('ft:dhcp-stop', () => fieldOf().dhcpStop());
  ipcMain.handle('ft:dhcp-state', () => fieldOf().dhcpState());
  ipcMain.handle('ft:tools', () => fieldOf().tools());
  ipcMain.handle('ft:launch', (_e, a) => fieldOf().launch(a || {}));
  ipcMain.handle('ft:telnet-install', () => fieldOf().installTelnet());
  // Saha raporu: HTML gizli pencerede PDF'e basılır
  ipcMain.handle('ft:pdf', async (_e, a) => {
    const html = String((a && a.html) || '');
    if (!html || html.length > 8 * 1024 * 1024) return { ok: false, error: 'Rapor boş' };
    const r = await dialog.showSaveDialog(win, { title: 'Saha raporunu kaydet', defaultPath: String((a && a.name) || 'vela-saha-raporu.pdf').replace(/[/:*?"<>|]/g, '-'), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (r.canceled || !r.filePath) return { ok: false, canceled: true };
    const pw = new BrowserWindow({ show: false, width: 900, height: 1200, webPreferences: { javascript: false, sandbox: true, offscreen: false } });
    try {
      const f = path.join(app.getPath('temp'), `vela-report-${Date.now()}.html`);
      fs.writeFileSync(f, html, 'utf8');
      await pw.loadFile(f);
      const pdf = await pw.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true });
      fs.writeFileSync(r.filePath, pdf);
      try { fs.unlinkSync(f); } catch (_) {}
      if (a.open) shell.openPath(r.filePath);
      return { ok: true, path: r.filePath };
    } catch (e) { return { ok: false, error: e.message }; } finally { pw.destroy(); }
  });
  // ---- kasa: şifreler Windows DPAPI ile (yalnızca bu kullanıcı, bu bilgisayar)
  ipcMain.handle('vault:enc', async (_e, s) => {
    try { if (safeStorage.encryptStringAsync) return { ok: true, data: (await safeStorage.encryptStringAsync(String(s || ''))).toString('base64') }; if (!safeStorage.isEncryptionAvailable()) return { ok: false, error: 'Şifreleme kullanılamıyor' }; return { ok: true, data: safeStorage.encryptString(String(s || '')).toString('base64') }; } catch (e) { return { ok: false, error: e.message }; }
  });
  ipcMain.handle('vault:dec', async (_e, b) => {
    try { const buf = Buffer.from(String(b || ''), 'base64'); if (safeStorage.decryptStringAsync) { const r = await safeStorage.decryptStringAsync(buf); return { ok: true, data: typeof r === 'string' ? r : r.result }; } return { ok: true, data: safeStorage.decryptString(buf) }; } catch (e) { return { ok: false, error: 'Şifre çözülemedi' }; }
  });
  // ---- fotoğraflar: renderer döndürür/küçültür (EXIF yönü korunur), burada yalnızca saklanır
  ipcMain.handle('photo:pick', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Fotoğraf ekle', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Fotoğraflar', extensions: ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif'] }] });
    if (r.canceled) return [];
    return r.filePaths.slice(0, 30).map((p) => { try { const st = fs.statSync(p); if (st.size > 40 * 1024 * 1024) return null; const ext = path.extname(p).slice(1).toLowerCase(); return { name: path.basename(p), type: `image/${ext === 'jpg' ? 'jpeg' : ext}`, data: fs.readFileSync(p).toString('base64') }; } catch (_) { return null; } }).filter(Boolean);
  });
  ipcMain.handle('photo:save', (_e, a) => {
    try {
      const full = Buffer.from(b64of(a && a.full), 'base64');
      const thumb = Buffer.from(b64of(a && a.thumb), 'base64');
      if (!full.length || full.length > 15 * 1024 * 1024 || full[0] !== 0xff || full[1] !== 0xd8) return { ok: false, error: 'Geçersiz fotoğraf' };
      const id = crypto.randomBytes(8).toString('hex');
      fs.mkdirSync(photoDir(), { recursive: true });
      fs.writeFileSync(path.join(photoDir(), `${id}.jpg`), full);
      if (thumb.length && thumb[0] === 0xff) fs.writeFileSync(path.join(photoDir(), `${id}.t.jpg`), thumb);
      return { ok: true, id };
    } catch (e) { return { ok: false, error: e.message }; }
  });
  ipcMain.handle('photo:get', (_e, a) => {
    const id = String((a && a.id) || '');
    if (!PHOTO_ID.test(id)) return '';
    const fp = path.join(photoDir(), `${id}${a.thumb ? '.t' : ''}.jpg`);
    try { return `data:image/jpeg;base64,${fs.readFileSync(fs.existsSync(fp) ? fp : path.join(photoDir(), `${id}.jpg`)).toString('base64')}`; } catch (_) { return ''; }
  });
  ipcMain.handle('photo:del', (_e, id) => {
    if (!PHOTO_ID.test(String(id || ''))) return false;
    for (const s of ['.jpg', '.t.jpg']) { try { fs.unlinkSync(path.join(photoDir(), `${id}${s}`)); } catch (_) {} }
    return true;
  });
  // ---- Vela içinde web panelleri
  ipcMain.handle('web:open', (_e, a) => webOf().open(String((a && a.id) || ''), String((a && a.url) || '')));
  ipcMain.handle('web:show', (_e, a) => {
    const z = win ? win.webContents.getZoomFactor() : 1;
    const b = a && a.b;
    return webOf().show(String((a && a.id) || ''), b ? { x: b.x * z, y: b.y * z, width: b.width * z, height: b.height * z } : null);
  });
  ipcMain.handle('web:hide', () => (web ? web.hide() : true));
  ipcMain.handle('web:close', (_e, id) => (web ? web.close(String(id || '')) : true));
  ipcMain.handle('web:act', (_e, a) => (web ? web.act(a || {}) : false));
  ipcMain.handle('web:login', (_e, a) => (web ? web.login(a || {}) : false));
  // ---- komut satırı
  // ---- Vela terminali
  ipcMain.handle('term:start', (_e, a) => termOf().start(a || {}));
  ipcMain.handle('term:write', (_e, a) => (term ? term.write(a) : false));
  ipcMain.handle('term:resize', (_e, a) => (term ? term.resize(a) : false));
  ipcMain.handle('term:kill', (_e, id) => (term ? term.kill(String(id || '')) : true));
  ipcMain.handle('term:shells', () => termOf().shells());
  ipcMain.handle('cli:ready', () => { cliReady = true; while (cliQueue.length) cliQueue.shift()(); return true; });
  ipcMain.handle('cli:reply', (_e, a) => { const fn = cliWait.get(a && a.id); if (fn) { cliWait.delete(a.id); fn({ ok: !!a.ok, text: String(a.text || '') }); } return true; });
  ipcMain.handle('cli:state', () => ({ installed: fs.existsSync(cliCmdPath()), path: cliCmdPath() }));
  ipcMain.handle('cli:install', (_e, on) => {
    try {
      if (on === false) { try { fs.unlinkSync(cliCmdPath()); } catch (_) {} return { ok: true, installed: false }; }
      writeCliFiles();
      fs.mkdirSync(path.dirname(cliCmdPath()), { recursive: true });
      fs.writeFileSync(cliCmdPath(), `@echo off\r\npowershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "${process.env.LOCALAPPDATA ? '%LOCALAPPDATA%\\Vela\\cli\\vela-cli.ps1' : path.join(cliDir(), 'vela-cli.ps1')}" %*\r\n`, 'ascii');
      return { ok: true, installed: true, path: cliCmdPath() };
    } catch (e) { return { ok: false, error: e.message }; }
  });
  ipcMain.handle('pm:stop', () => (pingmon ? pingmon.stop() : { ok: true }));
  ipcMain.handle('pm:export', async (_e, a) => {
    const r = await dialog.showSaveDialog(win, { title: 'Ping raporunu kaydet', defaultPath: String((a && a.name) || 'vela-ping.csv').replace(/[\/:*?"<>|]/g, '-'), filters: [{ name: 'CSV', extensions: ['csv'] }] });
    if (r.canceled || !r.filePath) return { ok: false, canceled: true };
    fs.writeFileSync(r.filePath, '﻿' + String((a && a.text) || ''), 'utf8');
    return { ok: true, path: r.filePath };
  });
  ipcMain.handle('wifi:networks', async (_e, a) => {
    if (a && a.scan) { await ops.wlanScan(); await new Promise((r) => setTimeout(r, 3800)); }
    return wifi.networks();
  });
  // Mini pencere
  ipcMain.handle('mini:set', (_e, on) => { setMini(!!on, true); return true; });
  ipcMain.handle('mini:mon', (_e, m) => { lastMon = m; if (mini && !mini.isDestroyed()) mini.webContents.send('mini:mon', m); return true; });
  ipcMain.handle('mini:open-main', () => { showWindow(); return true; });
  ipcMain.handle('mini:close', () => { setMini(false); return true; });
  // IPv6 durumu ve gerçek bağlantı testi
  const tcp6 = (host, port, ms) => new Promise((res) => {
    const t0 = Date.now();
    let s;
    const done = (ok) => { try { s.destroy(); } catch (_) {} res(ok ? Date.now() - t0 : null); };
    try { s = tcp.connect({ host, port, family: 6 }); } catch (_) { return res(null); }
    s.setTimeout(ms, () => done(false));
    s.once('connect', () => done(true));
    s.once('error', () => done(false));
  });
  ipcMain.handle('net:v6', async (_e, ifIndex) => {
    const r = await ops.v6Info(ifIndex);
    if (!r.ok) return r;
    const d = r.data || {};
    d.addrs = Array.isArray(d.addrs) ? d.addrs : d.addrs ? [d.addrs] : [];
    d.gw = Array.isArray(d.gw) ? d.gw : d.gw ? [d.gw] : [];
    d.dns = Array.isArray(d.dns) ? d.dns : d.dns ? [d.dns] : [];
    const [c1, c2, aaaa] = await Promise.all([
      tcp6('2606:4700:4700::1111', 443, 2500),
      tcp6('2001:4860:4860::8888', 443, 2500),
      dns.promises.resolve6('www.google.com').then((x) => x.length > 0, () => false),
    ]);
    d.test = { ms: c1 !== null ? c1 : c2, ok: c1 !== null || c2 !== null, aaaa };
    return { ok: true, data: d };
  });
  ipcMain.handle('net:v6set', (_e, a) => ops.v6Set(a && a.ifIndex, a && a.on));
  // Ağ önceliği (bağdaştırıcı ölçümleri)
  ipcMain.handle('net:metrics', (_e, list) => ops.setMetrics(list));
  // Kayıtlı Wi-Fi ağlarının son kullanımı ve silinmesi
  ipcMain.handle('wifi:last', async () => {
    const r = await ops.netLast();
    if (!r.ok) return r;
    const d = r.data || {};
    const arr = (v) => (Array.isArray(v) ? v : v ? [v] : []);
    return { ok: true, data: { reg: arr(d.reg), events: arr(d.events), logFrom: Number(d.logFrom) || 0 } };
  });
  ipcMain.handle('wifi:delete', (_e, name) => wifi.deleteProfile(name));
  ipcMain.handle('wifi:connect', (_e, name) => wifi.connect(name));
  // Ağ güvenlik kontrolü (yalnızca okur)
  ipcMain.handle('sec:wifi', async () => {
    await ops.wlanScan();
    await new Promise((r) => setTimeout(r, 3800));
    const [b, sig] = await Promise.all([ops.bssList(), wifi.signal()]);
    let bss = [];
    try { if (b.ok) bss = security.bssParse(JSON.parse(b.data.list)); } catch (_) {}
    return { ok: true, data: { bss, sig: sig.ok ? sig.data : null } };
  });
  ipcMain.handle('sec:ports', (_e, gw) => security.ports(String(gw)));
  ipcMain.handle('sec:upnp', async (_e, a) => {
    const r = await security.upnp(String(a.gw), String(a.ip || ''));
    if (r.ok && r.data.found && !r.data.unknown) return r;
    // SSDP yanıtları güvenlik duvarına takılabilir: Windows'un kendi UPnP hizmetine sor
    const w = await ops.natUpnp();
    if (w.ok && w.data && w.data.found) {
      const maps = Array.isArray(w.data.maps) ? w.data.maps : w.data.maps ? [w.data.maps] : [];
      return { ok: true, data: { found: true, maps, via: 'windows' } };
    }
    return r;
  });
  ipcMain.handle('sec:dns', () => security.dnsCheck());
  ipcMain.handle('sec:arp', async (_e, ifIndex) => {
    const r = await ops.neighbors(ifIndex);
    if (r.ok) r.data = Array.isArray(r.data) ? r.data : r.data ? [r.data] : [];
    return r;
  });

  // Güncelleme
  let updInfo = null;
  const updCheck = async (src) => {
    const r = await updater.check(src || store.get().settings.updateSource, app.getVersion(), (u, o) => net.fetch(u, o));
    if (r.ok && r.data.available) updInfo = r.data;
    return r;
  };
  ipcMain.handle('upd:check', (_e, src) => updCheck(src));
  ipcMain.handle('upd:pick', async () => {
    const r = await dialog.showOpenDialog(win, { title: 'Güncelleme klasörünü seç', properties: ['openDirectory'] });
    return r.canceled ? '' : r.filePaths[0];
  });
  ipcMain.handle('upd:install', async () => {
    if (!updInfo) return { ok: false, error: 'Güncelleme bulunamadı' };
    if (!app.isPackaged) return { ok: false, error: 'Geliştirme sürümünde kurulum yapılmaz' };
    try {
      const file = await updater.download(updInfo, (u, o) => net.fetch(u, o), (p) => send('upd:progress', p));
      updater.install(file, process.execPath);
      setTimeout(() => { quitting = true; app.quit(); }, 400);
      return { ok: true };
    } catch (e) { return { ok: false, error: e.message || String(e) }; }
  });
  const autoUpd = async () => {
    const st = store.get().settings;
    if (!st.autoUpdate || !st.updateSource) return;
    const r = await updCheck();
    if (r.ok && r.data.available) {
      send('upd:available', r.data);
      if (Notification.isSupported()) {
        const n = new Notification({ title: `Vela ${r.data.version} hazır`, body: 'Yüklemek için tıkla. Ayarlarını ve profillerini korur.', icon: path.join(ASSETS, 'vela.png') });
        n.on('click', () => { showWindow(); send('nav', 'update'); });
        n.show();
      }
    }
  };
  setTimeout(autoUpd, 25000);
  setInterval(autoUpd, 6 * 3600e3);
  ipcMain.handle('tray:icons', (_e, map) => {
    trayIcons = {};
    for (const [id, url] of Object.entries(map || {})) {
      try { const img = nativeImage.createFromDataURL(String(url)); if (!img.isEmpty()) trayIcons[id] = img.resize({ width: 16, height: 16, quality: 'best' }); } catch (_) {}
    }
    buildTrayMenu();
    return true;
  });
  ipcMain.handle('app:openData', () => shell.openPath(app.getPath('userData')));
  // Yazı boyutu (erişilebilirlik): tüm arayüzü ölçekler
  ipcMain.handle('win:zoom', (_e, f) => {
    const z = Math.min(1.5, Math.max(0.8, Number(f) || 1));
    if (win) win.webContents.setZoomFactor(z);
    return z;
  });
  ipcMain.handle('net:list', () => ops.list());
  ipcMain.handle('net:apply', (_e, cfg) => ops.apply(cfg));
  ipcMain.handle('net:diag', (_e, a) => ops.diag(a));
  ipcMain.handle('net:conflict', (_e, ips) => ops.conflict(ips));
  ipcMain.handle('net:ping', (_e, a) => ops.ping(a));
  ipcMain.handle('net:tool', (_e, a) => ops.tool(a));
  ipcMain.handle('net:publicip', async () => {
    try {
      const r = await net.fetch('https://api.ipify.org?format=json', { cache: 'no-store' });
      const j = await r.json();
      return { ok: true, data: String(j.ip || '') };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });

  ipcMain.handle('store:get', () => store.get());
  ipcMain.handle('store:set', (_e, key, value) => {
    const ok = store.set(key, value);
    if (key === 'profiles') buildTrayMenu();
    if (key === 'settings') { nativeTheme.themeSource = store.get().settings.theme || 'system'; applyHotkey(); }
    return ok;
  });

  // Ağdaki cihazlar
  ipcMain.handle('net:scan', (_e, a) => ops.scan(a));

  // Wi-Fi
  ipcMain.handle('wifi:current', () => (ssidWatch ? ssidWatch.get() : ''));
  ipcMain.handle('wifi:list', async () => {
    try {
      const networks = await wifi.listProfiles(isAdmin);
      return { ok: true, data: { networks, admin: isAdmin } };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });
  ipcMain.handle('wifi:qr', async (_e, text) => {
    try { return { ok: true, data: await QRCode.toString(String(text).slice(0, 500), { type: 'svg', margin: 1, errorCorrectionLevel: 'M' }) }; } catch (e) { return { ok: false, error: e.message }; }
  });

  // Ağ yoklamaları
  ipcMain.handle('net:check', () => probe.netCheck());
  ipcMain.handle('net:http', () => probe.httpCheck());
  ipcMain.handle('net:ports', (_e, a) => probe.portCheck(a));
  ipcMain.handle('dns:bench', (_e, cur) => probe.dnsBench(cur, (p) => win && win.webContents.send('dns:progress', p)));
  ipcMain.handle('dns:cancel', () => { probe.cancelDns(); return true; });

  // Hız testi
  ipcMain.handle('speed:run', () => speed.run((p) => win && win.webContents.send('speed:progress', p)));
  ipcMain.handle('speed:cancel', () => { speed.cancel(); return true; });

  // Windows açılışında başlat
  const startupArgs = () => (app.isPackaged ? '--hidden' : `"${app.getAppPath()}" --hidden`);
  ipcMain.handle('startup:get', () => ops.startupTask('status'));
  ipcMain.handle('startup:set', (_e, on) => ops.startupTask(on ? 'enable' : 'disable', process.execPath, startupArgs()));

  ipcMain.handle('app:show', () => { showWindow(); return true; });

  ipcMain.handle('profiles:export', async () => {
    const r = await dialog.showSaveDialog(win, {
      title: 'Profilleri dışa aktar',
      defaultPath: 'vela-profiller.json',
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (r.canceled || !r.filePath) return { ok: false, canceled: true };
    const profiles = store.get().profiles;
    fs.writeFileSync(r.filePath, JSON.stringify({ app: 'Vela', format: 1, profiles }, null, 2), 'utf8');
    return { ok: true, count: profiles.length };
  });

  ipcMain.handle('profiles:import', async () => {
    const r = await dialog.showOpenDialog(win, {
      title: 'Profilleri içe aktar',
      properties: ['openFile'],
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (r.canceled || !r.filePaths.length) return { ok: false, canceled: true };
    try {
      const j = JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8'));
      const arr = Array.isArray(j) ? j : j.profiles;
      if (!Array.isArray(arr)) throw new Error('Dosyada profil listesi bulunamadı');
      return { ok: true, profiles: arr };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  });

  ipcMain.handle('app:relaunchAdmin', () => relaunchAsAdmin());
  ipcMain.handle('app:ncpa', () => {
    spawn('control.exe', ['ncpa.cpl'], { detached: true, stdio: 'ignore' }).unref();
    return true;
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', showWindow);
  app.on('before-quit', () => { quitting = true; });
  app.on('will-quit', () => { globalShortcut.unregisterAll(); if (ssidWatch) ssidWatch.stop(); if (traffic) traffic.stop(); if (pingmon) pingmon.shutdown(); if (field) field.shutdown(); if (web) web.closeAll(); if (term) term.killAll(); try { fs.unlinkSync(path.join(cliDir(), 'endpoint.json')); } catch (_) {} ops.shutdown(); });
  app.on('window-all-closed', () => app.quit());

  app.whenReady().then(async () => {
    ops.warmup();
    store.init(app.getPath('userData'), [path.join(app.getPath('appData'), 'IP Pilot', 'ip-pilot-data.json')]);
    nativeTheme.themeSource = store.get().settings.theme || 'system';
    nativeTheme.on('updated', () => { if (win) win.setTitleBarOverlay(overlay()); });
    isAdmin = await ops.isAdmin();
    registerIpc();
    createWindow();
    startCli();
    createTray();
    applyHotkey();
    // IP Pilot'tan kalan "Windows açılışında başlat" görevini Vela'ya aktar
    if (isAdmin && app.isPackaged && await ops.legacyStartupTask()) {
      ops.startupTask('enable', process.execPath, '--hidden').catch(() => {});
    }
    ssidWatch = wifi.watchSsid((s) => { if (win) win.webContents.send('wifi:ssid', s); });
    traffic = trafficMod.create({
      store,
      onTick: (t) => send('traffic:tick', t),
      onQuota: ({ level, used, quota }) => {
        if (!Notification.isSupported()) return;
        const gb = (v) => (v / 1e9).toLocaleString('tr-TR', { maximumFractionDigits: 1 });
        const n = new Notification({ title: level >= 100 ? 'İnternet kotan doldu' : 'İnternet kotanın %80\'i kullanıldı', body: `${gb(used)} GB / ${gb(quota)} GB kullanıldı`, icon: path.join(ASSETS, 'vela.png') });
        n.on('click', showWindow);
        n.show();
      },
    });
    traffic.start();
    if (store.get().settings.mini) setTimeout(openMini, 1200);
  });
}

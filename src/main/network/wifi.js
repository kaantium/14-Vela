'use strict';
// Kayıtlı Wi-Fi ağları (şifreleriyle) ve bağlı ağın takibi — netsh üzerinden.
// Profiller XML olarak geçici klasöre aktarılır (UTF-8, Türkçe karakter sorunsuz),
// okunur ve klasör hemen silinir.

const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

function run(args, timeout = 20000) {
  return new Promise((resolve) => {
    try {
      execFile('netsh.exe', args, { windowsHide: true, timeout, windowsVerbatimArguments: true, encoding: 'latin1' },
        (err, stdout) => resolve({ ok: !err, out: String(stdout || '') }));
    } catch (_) {
      resolve({ ok: false, out: '' });
    }
  });
}

const decode = (s) => s
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&');

function parseProfile(xml) {
  const pick = (re) => { const m = xml.match(re); return m ? decode(m[1].trim()) : ''; };
  const name = pick(/<WLANProfile[\s\S]*?<name>([\s\S]*?)<\/name>/);
  const ssid = pick(/<SSID>[\s\S]*?<name>([\s\S]*?)<\/name>/) || name;
  const auth = pick(/<authentication>([\s\S]*?)<\/authentication>/);
  const prot = pick(/<protected>([\s\S]*?)<\/protected>/);
  const key = prot === 'false' ? pick(/<keyMaterial>([\s\S]*?)<\/keyMaterial>/) : '';
  const enterprise = /<useOneX>true<\/useOneX>/.test(xml);
  return { name, ssid, auth, key, enterprise, locked: prot === 'true' };
}

async function listProfiles(withKeys) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ipp-wifi-'));
  try {
    const args = ['wlan', 'export', 'profile', `folder="${dir}"`];
    if (withKeys) args.push('key=clear');
    await run(args);
    const nets = [];
    for (const f of fs.readdirSync(dir)) {
      if (!f.toLowerCase().endsWith('.xml')) continue;
      try { nets.push(parseProfile(fs.readFileSync(path.join(dir, f), 'utf8'))); } catch (_) { /* atla */ }
    }
    const seen = new Set();
    return nets
      .filter((n) => n.name && !seen.has(n.name) && seen.add(n.name))
      .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  } finally {
    // Şifre içeren dosyalar diskte kalmasın
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {}
  }
}

async function currentSsid() {
  const r = await run(['wlan', 'show', 'interfaces'], 8000);
  if (!r.ok) return '';
  let connected = false;
  let ssid = '';
  for (const ln of r.out.split(/\r?\n/)) {
    const st = ln.match(/^\s*(State|Durum)\s*:\s*(.+?)\s*$/i);
    if (st) connected = /^(connected|ba.l)/i.test(st[2]);
    const m = ln.match(/^\s*SSID\s*:\s*(.+?)\s*$/);
    // netsh çıktısı OEM kod sayfasında: ASCII dışı harfler eşleştirmede "?" sayılır (bkz. looseSsid)
    if (m && !ssid) ssid = m[1];
  }
  return connected ? ssid : '';
}

// Bağlı ağ değişince haber ver
function watchSsid(onChange, interval = 5000) {
  let last;
  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      const s = await currentSsid();
      if (s !== last) { last = s; onChange(s); }
    } finally { busy = false; }
  };
  tick();
  const t = setInterval(tick, interval);
  return { stop: () => clearInterval(t), get: () => last || '' };
}

// netsh "Anahtar : değer" satırlarını okur; anahtarlar İngilizce ya da Türkçe olabilir
const KEYS = {
  state: /^(State|Durum)$/i,
  ssid: /^SSID$/i,
  bssid: /^(AP BSSID|BSSID)$/i,
  band: /^(Band|Bant)$/i,
  channel: /^(Channel|Kanal)$/i,
  radio: /^(Radio type|Radyo türü|Radyo t.r.)$/i,
  auth: /^(Authentication|Kimlik doğrulama|Kimlik do.rulama)$/i,
  cipher: /^(Cipher|Şifre|.ifre|Encryption|Şifreleme|.ifreleme)$/i,
  rx: /^(Receive rate \(Mbps\)|Alma hızı \(Mbps\)|Alma h.z. \(Mbps\))$/i,
  tx: /^(Transmit rate \(Mbps\)|İletim hızı \(Mbps\)|.letim h.z. \(Mbps\))$/i,
  signal: /^(Signal|Sinyal)$/i,
  rssi: /^Rssi$/i,
};
const keyOf = (k) => { for (const [n, re] of Object.entries(KEYS)) if (re.test(k)) return n; return null; };
const num = (v) => { const m = String(v).match(/-?\d+/); return m ? Number(m[0]) : null; };
// Sinyal yüzdesinden yaklaşık dBm (Windows: %0 = -100 dBm, %100 = -50 dBm)
const pctToDbm = (p) => Math.round(p / 2 - 100);

// Bağlı Wi-Fi'nin anlık sinyal bilgisi
async function signal() {
  const r = await run(['wlan', 'show', 'interfaces'], 8000);
  if (!r.ok) return { ok: false, error: 'Wi-Fi bilgisi okunamadı' };
  const o = {};
  for (const ln of r.out.split(/\r?\n/)) {
    const m = ln.match(/^\s*([^:]+?)\s*:\s*(.*?)\s*$/);
    if (!m) continue;
    const k = keyOf(m[1]);
    if (k && o[k] === undefined) o[k] = m[2];
  }
  const connected = /^(connected|ba.l)/i.test(o.state || '');
  if (!connected) return { ok: true, data: { connected: false } };
  const pct = num(o.signal);
  const rssi = num(o.rssi);
  return { ok: true, data: {
    connected: true, ssid: o.ssid || '', bssid: (o.bssid || '').toLowerCase(), band: o.band || '', channel: num(o.channel),
    radio: o.radio || '', auth: o.auth || '', cipher: o.cipher || '',
    rx: num(o.rx), tx: num(o.tx), signal: pct, rssi: rssi !== null ? rssi : pct !== null ? pctToDbm(pct) : null,
  } };
}

// Çevredeki ağlar (her erişim noktası ayrı): kanal analizi için
async function networks() {
  const r = await run(['wlan', 'show', 'networks', 'mode=bssid'], 12000);
  if (!r.ok) {
    // Windows 11 24H2+: konum izni kapalıyken netsh ağ listesini vermez
    const loc = /location|konum/i.test(r.out);
    return { ok: false, error: loc ? 'location' : 'Ağlar okunamadı' };
  }
  const out = [];
  let net = null;
  let ap = null;
  for (const ln of r.out.split(/\r?\n/)) {
    const ss = ln.match(/^SSID\s+\d+\s*:\s*(.*?)\s*$/);
    if (ss) { net = { ssid: ss[1], auth: '', cipher: '' }; ap = null; continue; }
    if (!net) continue;
    const bs = ln.match(/^\s*BSSID\s+\d+\s*:\s*([0-9a-f:]{17})/i);
    if (bs) { ap = { ssid: net.ssid, bssid: bs[1].toLowerCase(), auth: net.auth, cipher: net.cipher }; out.push(ap); continue; }
    const m = ln.match(/^\s*([^:]+?)\s*:\s*(.*?)\s*$/);
    if (!m) continue;
    const k = keyOf(m[1]);
    if (!k) continue;
    if (!ap) { if (k === 'auth') net.auth = m[2]; if (k === 'cipher') net.cipher = m[2]; continue; }
    if (k === 'signal') { ap.signal = num(m[2]); ap.rssi = pctToDbm(ap.signal); }
    else if (k === 'channel') ap.channel = num(m[2]);
    else if (k === 'band') ap.band = m[2];
    else if (k === 'radio') ap.radio = m[2];
  }
  for (const x of out) if (!x.band && x.channel) x.band = x.channel <= 14 ? '2.4 GHz' : x.channel >= 191 ? '6 GHz' : '5 GHz';
  return { ok: true, data: out.filter((x) => x.channel) };
}

// Kayıtlı bir Wi-Fi profilini sil (yönetici gerekir; tüm kullanıcılar için kayıtlı olabilir)
async function deleteProfile(name) {
  name = String(name || '');
  if (!name || name.length > 64 || /["\r\n]/.test(name)) return { ok: false, error: 'Geçersiz ağ adı' };
  const r = await run(['wlan', 'delete', 'profile', `name="${name}"`], 15000);
  return r.ok ? { ok: true } : { ok: false, error: r.out.trim().split(/\r?\n/)[0] || 'Silinemedi' };
}

// Kayıtlı bir Wi-Fi ağına bağlan (ör. aynı modemin 5 GHz yayınına geçiş)
async function connect(name) {
  name = String(name || '');
  if (!name || name.length > 64 || /["\r\n]/.test(name)) return { ok: false, error: 'Geçersiz ağ adı' };
  const r = await run(['wlan', 'connect', `name="${name}"`], 15000);
  return r.ok ? { ok: true } : { ok: false, error: r.out.trim().split(/\r?\n/)[0] || 'Bağlanılamadı' };
}

module.exports = { connect, deleteProfile, listProfiles, currentSsid, watchSsid, signal, networks };

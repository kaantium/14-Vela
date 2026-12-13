'use strict';
// Ağ yoklamaları: TCP ile internet kontrolü, HTTP (giriş sayfası) kontrolü,
// DNS hız karşılaştırması ve port kontrolü. Hepsi Node içinde çalışır, PowerShell gerekmez.

const net = require('net');
const http = require('http');
const dns = require('dns');

const IP_RE = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const HOST_RE = /^(?=.{1,253}$)([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)*[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/;

// ----------------------------------------------------------------- TCP bağlantısı
function tcp(host, port, timeout = 2500) {
  return new Promise((resolve) => {
    const t0 = process.hrtime.bigint();
    const ms = () => Number((process.hrtime.bigint() - t0) / 1000000n);
    const s = new net.Socket();
    let done = false;
    const end = (state) => {
      if (done) return;
      done = true;
      s.destroy();
      resolve({ state, ms: ms() });
    };
    s.setTimeout(timeout);
    s.once('connect', () => end('open'));
    s.once('timeout', () => end('filtered'));
    s.once('error', (e) => end(e.code === 'ECONNREFUSED' ? 'closed' : e.code === 'EHOSTUNREACH' || e.code === 'ENETUNREACH' ? 'unreachable' : 'filtered'));
    try { s.connect(port, host); } catch (_) { end('unreachable'); }
  });
}

// İnternete gerçekten çıkılabiliyor mu? Ping (ICMP) bazı modem ve sağlayıcılarda
// ara sıra düşürülür; TCP bağlantısı gerçek kullanımı çok daha iyi yansıtır.
async function netCheck() {
  const targets = [['1.1.1.1', 443], ['8.8.8.8', 443], ['9.9.9.9', 443]];
  const res = await Promise.all(targets.map(([h, p]) => tcp(h, p, 3000)));
  const ok = res.filter((r) => r.state === 'open' || r.state === 'closed');
  return { ok: true, data: { up: ok.length > 0, ms: ok.length ? Math.min(...ok.map((r) => r.ms)) : null } };
}

// ----------------------------------------------------------------- HTTP / giriş sayfası
// Windows'un kendi bağlantı testiyle aynı adres. Farklı içerik gelirse otel/kafe
// gibi bir "giriş sayfası" (captive portal) araya giriyor demektir.
function httpCheck() {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const req = http.get('http://www.msftconnecttest.com/connecttest.txt', { timeout: 5000, headers: { 'Cache-Control': 'no-cache' } }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c) => { if (body.length < 2000) body += c; });
      res.on('end', () => {
        const ok = res.statusCode === 200 && body.trim() === 'Microsoft Connect Test';
        resolve({ ok: true, data: { reach: true, captive: !ok, status: res.statusCode, ms: Date.now() - t0 } });
      });
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', (e) => resolve({ ok: true, data: { reach: false, captive: false, error: e.code || e.message, ms: Date.now() - t0 } }));
  });
}

// ----------------------------------------------------------------- DNS karşılaştırması
const DNS_SERVERS = [
  { id: 'cloudflare', name: 'Cloudflare', ips: ['1.1.1.1', '1.0.0.1'], note: 'Hızlı ve gizlilik odaklı' },
  { id: 'google', name: 'Google', ips: ['8.8.8.8', '8.8.4.4'], note: 'En yaygın kullanılan' },
  { id: 'quad9', name: 'Quad9', ips: ['9.9.9.9', '149.112.112.112'], note: 'Zararlı siteleri engeller' },
  { id: 'adguard', name: 'AdGuard', ips: ['94.140.14.14', '94.140.15.15'], note: 'Reklamları engeller' },
  { id: 'opendns', name: 'OpenDNS', ips: ['208.67.222.222', '208.67.220.220'], note: 'Cisco tarafından' },
];
const DNS_DOMAINS = ['google.com', 'youtube.com', 'instagram.com', 'whatsapp.net', 'microsoft.com', 'wikipedia.org', 'netflix.com', 'trendyol.com', 'github.com', 'spotify.com'];

async function queryOnce(ip, domain) {
  const r = new dns.promises.Resolver({ timeout: 1500, tries: 1 });
  r.setServers([ip]);
  const t0 = process.hrtime.bigint();
  try {
    await r.resolve4(domain);
    return Number((process.hrtime.bigint() - t0) / 100000n) / 10;
  } catch (_) {
    return null;
  }
}

let dnsCancel = false;
async function dnsBench(current, onProgress) {
  dnsCancel = false;
  const list = DNS_SERVERS.map((s) => ({ ...s }));
  const cur = (Array.isArray(current) ? current : []).filter((x) => IP_RE.test(String(x))).slice(0, 2);
  // Şu an kullanılan DNS listede yoksa onu da ölç (genelde modem ya da internet sağlayıcısı)
  if (cur.length && !list.some((s) => s.ips.includes(cur[0]))) {
    list.unshift({ id: 'current', name: 'Şu anki DNS', ips: cur, note: cur[0].startsWith('192.168.') || cur[0].startsWith('10.') ? 'Modemin (genelde internet sağlayıcısına iletir)' : 'İnternet sağlayıcın' });
  }
  const times = list.map(() => []);
  const fails = list.map(() => 0);
  const rounds = 2;
  const total = rounds * DNS_DOMAINS.length;
  let step = 0;
  // Isınma: ilk sorgu bağlantı kurulumunu içerir, sonuca katılmaz
  await Promise.all(list.map((s) => queryOnce(s.ips[0], 'example.com')));
  for (let r = 0; r < rounds; r++) {
    for (const d of DNS_DOMAINS) {
      if (dnsCancel) return { ok: false, cancelled: true };
      // Sunucular aynı anda değil sırayla: birbirlerinin ölçümünü bozmasınlar
      for (let i = 0; i < list.length; i++) {
        const ms = await queryOnce(list[i].ips[0], d);
        if (ms === null) fails[i]++;
        else times[i].push(ms);
      }
      step++;
      if (onProgress) onProgress(Math.round((step / total) * 100));
    }
  }
  const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  const results = list.map((s, i) => ({
    id: s.id, name: s.name, ips: s.ips, note: s.note,
    ms: median(times[i]) === null ? null : Math.round(median(times[i])),
    fail: Math.round((fails[i] / total) * 100),
  })).sort((a, b) => (a.ms === null) - (b.ms === null) || (a.ms - b.ms) || (a.fail - b.fail));
  return { ok: true, data: { results, time: Date.now() } };
}

// ----------------------------------------------------------------- port kontrolü
const COMMON_PORTS = [
  [80, 'Web (HTTP)'], [443, 'Web (HTTPS)'], [22, 'SSH'], [3389, 'Uzak Masaüstü'], [445, 'Dosya paylaşımı (SMB)'],
  [139, 'NetBIOS'], [21, 'FTP'], [23, 'Telnet'], [53, 'DNS'], [8080, 'Web (alternatif)'],
  [554, 'Kamera (RTSP)'], [9100, 'Yazıcı'], [631, 'Yazıcı (IPP)'], [1883, 'Akıllı ev (MQTT)'], [5900, 'VNC'], [8443, 'Web yönetimi'],
];
const PORT_NAMES = Object.fromEntries(COMMON_PORTS);

async function portCheck(a) {
  const host = String((a && a.host) || '').trim();
  if (!(IP_RE.test(host) || HOST_RE.test(host))) return { ok: false, error: 'Geçersiz adres' };
  let ports = Array.isArray(a && a.ports) ? a.ports.map(Number) : COMMON_PORTS.map((p) => p[0]);
  ports = [...new Set(ports)].filter((p) => Number.isInteger(p) && p >= 1 && p <= 65535).slice(0, 32);
  if (!ports.length) return { ok: false, error: 'Geçersiz port' };
  let addr = host;
  if (!IP_RE.test(host)) {
    try { addr = (await dns.promises.lookup(host, { family: 4 })).address; } catch (_) { return { ok: false, error: 'Adres çözülemedi' }; }
  }
  const res = await Promise.all(ports.map(async (port) => ({ port, name: PORT_NAMES[port] || '', ...(await tcp(addr, port, 2500)) })));
  return { ok: true, data: { host, addr, ports: res } };
}

module.exports = { netCheck, httpCheck, dnsBench, cancelDns: () => { dnsCancel = true; }, portCheck, COMMON_PORTS, DNS_SERVERS };

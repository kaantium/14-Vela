'use strict';
// Ağ güvenlik kontrolü: yalnızca okur, hiçbir ayarı değiştirmez ve dışarıya veri göndermez.
// Modemin açık kapıları, UPnP yönlendirmeleri, DNS doğruluğu, hosts dosyası, Wi-Fi yayın bilgileri.

const net = require('net');
const dgram = require('dgram');
const dns = require('dns');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const http = require('http');

// Yerel ağ istekleri: bazı modemlerde fetch (undici) takılıyor, düz http modülü sorunsuz
function req(url, { method = 'GET', body = null, headers = {}, timeout = 3000 } = {}) {
  return new Promise((res, rej) => {
    let u;
    try { u = new URL(url); } catch (e) { rej(e); return; }
    const r = http.request({ hostname: u.hostname, port: u.port || 80, path: u.pathname + u.search, method, headers: { Connection: 'close', ...headers, ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {}) } }, (rs) => {
      let d = '';
      rs.setEncoding('utf8');
      rs.on('data', (c) => { if (d.length < 200000) d += c; });
      rs.on('end', () => res({ status: rs.statusCode, ok: rs.statusCode >= 200 && rs.statusCode < 300, headers: rs.headers, text: d }));
    });
    r.setTimeout(timeout, () => r.destroy(new Error('timeout')));
    r.on('error', rej);
    if (body) r.write(body);
    r.end();
  });
}

// ---------------------------------------------------------------- Wi-Fi yayın bilgisi (IE) ayrıştırma
const AKM = { 1: '802.1X', 2: 'PSK', 3: 'FT-802.1X', 4: 'FT-PSK', 5: '802.1X-SHA256', 6: 'PSK-SHA256', 8: 'SAE', 9: 'FT-SAE', 11: '802.1X-SuiteB', 12: '802.1X-SuiteB-192', 18: 'OWE', 24: 'SAE-EXT' };
const CIPHER = { 1: 'WEP-40', 2: 'TKIP', 4: 'CCMP', 5: 'WEP-104', 8: 'GCMP', 9: 'GCMP-256', 10: 'CCMP-256' };

function parseIE(buf) {
  const o = { rsn: null, wpa1: false, wps: null };
  let i = 0;
  while (i + 2 <= buf.length) {
    const id = buf[i], len = buf[i + 1];
    const d = buf.subarray(i + 2, i + 2 + len);
    i += 2 + len;
    if (d.length < len) break;
    if (id === 48 && len >= 2) {
      // RSN: sürüm, grup şifresi, eşli şifreler, AKM, yetenekler
      const r = { group: '', pairwise: [], akm: [], mfpr: false, mfpc: false };
      let p = 2;
      if (p + 4 <= d.length) { r.group = CIPHER[d[p + 3]] || String(d[p + 3]); p += 4; }
      if (p + 2 <= d.length) { const n = d.readUInt16LE(p); p += 2; for (let k = 0; k < n && p + 4 <= d.length; k++, p += 4) r.pairwise.push(CIPHER[d[p + 3]] || String(d[p + 3])); }
      if (p + 2 <= d.length) { const n = d.readUInt16LE(p); p += 2; for (let k = 0; k < n && p + 4 <= d.length; k++, p += 4) r.akm.push(AKM[d[p + 3]] || String(d[p + 3])); }
      if (p + 2 <= d.length) { const cap = d.readUInt16LE(p); r.mfpr = !!(cap & 0x40); r.mfpc = !!(cap & 0x80); }
      o.rsn = r;
    } else if (id === 221 && len >= 4 && d[0] === 0x00 && d[1] === 0x50 && d[2] === 0xf2) {
      if (d[3] === 1) o.wpa1 = true;
      if (d[3] === 4) {
        // WPS öznitelikleri: 2 bayt tür, 2 bayt uzunluk (büyük uç)
        const w = { state: 0, locked: false, model: '', maker: '' };
        let p = 4;
        while (p + 4 <= d.length) {
          const t = d.readUInt16BE(p), l = d.readUInt16BE(p + 2);
          const v = d.subarray(p + 4, p + 4 + l);
          if (t === 0x1044 && l >= 1) w.state = v[0];
          else if (t === 0x1057 && l >= 1) w.locked = v[0] === 1;
          else if (t === 0x1023) w.model = v.toString('utf8').replace(/\0/g, '').trim();
          else if (t === 0x1021) w.maker = v.toString('utf8').replace(/\0/g, '').trim();
          p += 4 + l;
        }
        o.wps = w;
      }
    }
  }
  return o;
}

function bssParse(list) {
  return list.map((b) => {
    const ie = parseIE(Buffer.from(b.ie || '', 'base64'));
    return { ssid: Buffer.from(b.ssid || '', 'base64').toString('utf8'), bssid: b.bssid, rssi: b.rssi, freq: b.freq, ...ie };
  });
}

// ---------------------------------------------------------------- modemin açık kapıları
const PORTS = [21, 22, 23, 53, 80, 139, 443, 445, 1900, 2323, 5000, 7547, 8080, 8291, 8443, 49152];
function probe(host, port, timeout = 1200) {
  return new Promise((res) => {
    const s = net.connect({ host, port });
    let done = false;
    const end = (open) => { if (done) return; done = true; s.destroy(); res(open); };
    s.setTimeout(timeout, () => end(false));
    s.once('connect', () => end(true));
    s.once('error', () => end(false));
  });
}
async function ports(gw) {
  const open = [];
  await Promise.all(PORTS.map(async (p) => { if (await probe(gw, p)) open.push(p); }));
  open.sort((a, b) => a - b);
  // Yönetim sayfası: HTTP'den HTTPS'e yönlendiriyor mu?
  let web = null;
  if (open.includes(80)) {
    try {
      const r = await req(`http://${gw}/`, { timeout: 3500 });
      const loc = r.headers.location || '';
      const meta = /http-equiv=["']?refresh["']?[^>]*url=([^"'>\s]+)/i.exec(r.text) || /location(?:\.href)?\s*=\s*["'](https:[^"']+)/i.exec(r.text);
      web = { status: r.status, toHttps: /^https:/i.test(loc) || !!(meta && /^https:/i.test(meta[1])), server: r.headers.server || '', title: (/<title>([^<]*)<\/title>/i.exec(r.text) || [])[1] || '' };
    } catch (_) { web = { status: 0, toHttps: false, server: '' }; }
  }
  return { ok: true, data: { open, http: web } };
}

// ---------------------------------------------------------------- UPnP (SSDP + aygıt tanımı + port yönlendirmeleri)
function ssdp(localIp, timeout = 2500) {
  return new Promise((res) => {
    const found = new Set();
    let sock;
    try { sock = dgram.createSocket({ type: 'udp4', reuseAddr: true }); } catch (_) { res([]); return; }
    const msg = Buffer.from('M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: urn:schemas-upnp-org:device:InternetGatewayDevice:1\r\n\r\n');
    sock.on('message', (m) => { const loc = /^location:\s*(\S+)/im.exec(m.toString()); if (loc) found.add(loc[1]); });
    sock.on('error', () => {});
    sock.bind({ address: localIp || undefined, port: 0 }, () => {
      try { sock.setMulticastTTL(2); } catch (_) {}
      sock.send(msg, 1900, '239.255.255.250');
      setTimeout(() => sock.send(msg, 1900, '239.255.255.250'), 400);
    });
    setTimeout(() => { try { sock.close(); } catch (_) {} res([...found]); }, timeout);
  });
}
const xmlTag = (x, t) => { const m = new RegExp(`<(?:\\w+:)?${t}>([\\s\\S]*?)</(?:\\w+:)?${t}>`, 'i').exec(x); return m ? m[1].trim() : ''; };
async function upnpService(location) {
  const r = await req(location, { timeout: 3000 });
  if (!r.ok) return null;
  const x = r.text;
  const services = x.split(/<service>/i).slice(1);
  for (const sv of services) {
    const type = xmlTag(sv, 'serviceType');
    if (/WAN(IP|PPP)Connection/i.test(type)) {
      const base = xmlTag(x, 'URLBase') || location;
      return { type, control: new URL(xmlTag(sv, 'controlURL'), base).href, model: xmlTag(x, 'modelName'), maker: xmlTag(x, 'manufacturer') };
    }
  }
  return { type: '', control: '', model: xmlTag(x, 'modelName'), maker: xmlTag(x, 'manufacturer') };
}
async function upnpMappings(svc) {
  const out = [];
  for (let i = 0; i < 100; i++) {
    const body = `<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:GetGenericPortMappingEntry xmlns:u="${svc.type}"><NewPortMappingIndex>${i}</NewPortMappingIndex></u:GetGenericPortMappingEntry></s:Body></s:Envelope>`;
    let r;
    try {
      r = await req(svc.control, { method: 'POST', body, headers: { 'Content-Type': 'text/xml; charset="utf-8"', SOAPAction: `"${svc.type}#GetGenericPortMappingEntry"` } });
    } catch (_) { break; }
    if (!r.ok) break;
    const x = r.text;
    out.push({ ext: Number(xmlTag(x, 'NewExternalPort')), proto: xmlTag(x, 'NewProtocol'), port: Number(xmlTag(x, 'NewInternalPort')), client: xmlTag(x, 'NewInternalClient'), enabled: xmlTag(x, 'NewEnabled') !== '0', desc: xmlTag(x, 'NewPortMappingDescription') });
  }
  return out;
}
// Bazı modemler SSDP'ye yanıt vermez ama aygıt tanımını bilinen adreslerde sunar
const DESC_URLS = ['1900/rootDesc.xml', '5000/rootDesc.xml', '49152/IGDdevicedesc.xml', '49153/description.xml', '49152/rootDesc.xml', '49152/description.xml', '52869/picsdesc.xml', '2869/upnphost/udhisapi.dll?content=uuid', '37215/gatewayDesc.xml', '5431/dyndev/uuid', '1900/gatedesc.xml', '80/rootDesc.xml'];
async function upnp(gw, localIp) {
  let locs = (await ssdp(localIp)).filter((l) => { try { return new URL(l).hostname === gw; } catch (_) { return false; } });
  if (!locs.length) {
    const tries = await Promise.all(DESC_URLS.map(async (u) => {
      const [port, ...rest] = u.split('/');
      if (!(await probe(gw, Number(port), 800))) return null;
      const url = `http://${gw}:${port}/${rest.join('/')}`;
      try { const r = await req(url, { timeout: 2500 }); if (r.ok && /InternetGatewayDevice|WAN(IP|PPP)Connection/i.test(r.text)) return url; } catch (_) {}
      return null;
    }));
    locs = tries.filter(Boolean);
  }
  if (!locs.length) return { ok: true, data: { found: false, maps: [] } };
  for (const l of locs) {
    try {
      const svc = await upnpService(l);
      if (svc && svc.control) return { ok: true, data: { found: true, model: svc.model, maker: svc.maker, maps: await upnpMappings(svc), via: 'ssdp' } };
    } catch (_) { /* sonrakini dene */ }
  }
  return { ok: true, data: { found: true, maps: [], unknown: true } };
}

// ---------------------------------------------------------------- DNS doğruluğu ve hosts dosyası
const KNOWN = [
  ['one.one.one.one', ['1.1.1.1', '1.0.0.1']],
  ['dns.google', ['8.8.8.8', '8.8.4.4']],
  ['dns.quad9.net', ['9.9.9.9', '149.112.112.112']],
];
async function dnsCheck() {
  const res = new dns.promises.Resolver({ timeout: 2500, tries: 2 });
  const wrong = [];
  let answered = 0;
  for (const [host, ips] of KNOWN) {
    try {
      const got = await res.resolve4(host);
      answered++;
      if (!got.some((ip) => ips.includes(ip))) wrong.push({ host, got: got.slice(0, 3), want: ips });
    } catch (_) { /* yanıt yok */ }
  }
  // Var olmayan bir alan adı: bazı sağlayıcılar hata yerine reklam sayfasına yönlendirir
  let nxHijack = null;
  const fake = `vela-${crypto.randomBytes(6).toString('hex')}.com`;
  try { const got = await res.resolve4(fake); nxHijack = got.slice(0, 2); } catch (_) { nxHijack = null; }
  // hosts dosyası: popüler siteleri başka adrese yönlendiren satırlar
  const hosts = [];
  try {
    const t = fs.readFileSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'drivers', 'etc', 'hosts'), 'utf8');
    for (const ln of t.split(/\r?\n/)) {
      const s = ln.replace(/#.*/, '').trim();
      if (!s) continue;
      const [ip, ...names] = s.split(/\s+/);
      for (const n of names) if (!/^(localhost|.*\.local|.*\.localhost)$/i.test(n)) hosts.push({ ip, name: n });
    }
  } catch (_) { /* okunamadı */ }
  return { ok: true, data: { answered, wrong, nxHijack, hosts: hosts.slice(0, 40), servers: dns.getServers() } };
}

module.exports = { bssParse, ports, upnp, dnsCheck };

'use strict';
// IP adresinden ülke kodu: tamamen çevrimdışı. Veri NRO (nro.net) bölgesel kayıt istatistiklerinden,
// CC BY 4.0. Hiçbir IP adresi dışarıya sorulmaz.
// Biçim (assets/geo.bin): 'VGEO', n4, n6, kod sayısı, kodlar (2 bayt), IPv4 başlangıçları (u32),
// IPv4 kod indeksleri (u8), IPv6 ilk 64 bit başlangıçları (u32 hi, u32 lo), IPv6 kod indeksleri (u8).

const fs = require('fs');
const path = require('path');

let db = null;
function load() {
  if (db !== null) return db;
  try {
    const b = fs.readFileSync(path.join(__dirname, '..', '..', '..', 'assets', 'geo.bin'));
    if (b.toString('ascii', 0, 4) !== 'VGEO') throw new Error('biçim');
    let o = 4;
    const n4 = b.readUInt32LE(o); o += 4;
    const n6 = b.readUInt32LE(o); o += 4;
    const nc = b.readUInt16LE(o); o += 2;
    const codes = [];
    for (let i = 0; i < nc; i++) { codes.push(b.toString('ascii', o, o + 2)); o += 2; }
    const s4 = new Uint32Array(n4);
    for (let i = 0; i < n4; i++) { s4[i] = b.readUInt32LE(o); o += 4; }
    const k4 = b.subarray(o, o + n4); o += n4;
    const h6 = new Uint32Array(n6), l6 = new Uint32Array(n6);
    for (let i = 0; i < n6; i++) { h6[i] = b.readUInt32LE(o); l6[i] = b.readUInt32LE(o + 4); o += 8; }
    const k6 = b.subarray(o, o + n6);
    db = { codes, s4, k4, h6, l6, k6 };
  } catch (_) { db = false; }
  return db;
}

// Son başlangıcı <= değer olan aralık
function find(n, le) {
  let lo = 0, hi = n - 1, r = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (le(m)) { r = m; lo = m + 1; } else hi = m - 1; }
  return r;
}

function v6Top(ip) {
  let s = String(ip).toLowerCase().split('%')[0];
  if (s.includes('.')) return null; // IPv4 gömülü biçim: yerel/geçiş adresi sayılır
  const parts = s.split('::');
  if (parts.length > 2) return null;
  const head = parts[0] ? parts[0].split(':') : [];
  const tail = parts.length === 2 && parts[1] ? parts[1].split(':') : [];
  const fill = parts.length === 2 ? 8 - head.length - tail.length : 0;
  const g = [...head, ...Array(Math.max(0, fill)).fill('0'), ...tail];
  if (g.length !== 8) return null;
  const n = g.map((x) => parseInt(x || '0', 16));
  if (n.some((x) => !(x >= 0 && x <= 0xffff))) return null;
  return [((n[0] << 16) | n[1]) >>> 0, ((n[2] << 16) | n[3]) >>> 0];
}

function country(ip) {
  const d = load();
  if (!d) return '';
  ip = String(ip || '');
  const m4 = ip.match(/^(?:::ffff:)?(\d+)\.(\d+)\.(\d+)\.(\d+)$/i);
  if (m4) {
    const [a, b] = [+m4[1], +m4[2]];
    // Yerel ve ayrılmış aralıklar bir ülkeye ait değildir (veri setinde yanlış kayıtlı olabilir)
    if (a === 10 || a === 127 || a === 0 || a >= 224 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b < 32) || (a === 169 && b === 254) || (a === 100 && b >= 64 && b < 128)) return '';
    const v = ((+m4[1] << 24) >>> 0) + (+m4[2] << 16) + (+m4[3] << 8) + +m4[4];
    const i = find(d.s4.length, (k) => d.s4[k] <= v);
    const c = i < 0 ? '--' : d.codes[d.k4[i]];
    return c === '--' ? '' : c;
  }
  const t = v6Top(ip);
  if (!t) return '';
  if (t[0] >>> 16 >= 0xfc00 || t[0] >>> 29 !== 1) return ''; // yalnızca küresel tek noktaya yayın (2000::/3)
  const i = find(d.h6.length, (k) => d.h6[k] < t[0] || (d.h6[k] === t[0] && d.l6[k] <= t[1]));
  const c = i < 0 ? '--' : d.codes[d.k6[i]];
  return c === '--' ? '' : c;
}

module.exports = { country };

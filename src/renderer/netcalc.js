'use strict';
// IPv4 hesaplamaları: doğrulama, maske ⇄ önek, alt ağ bilgisi
window.NetCalc = (() => {
  function parseIP(s) {
    if (typeof s !== 'string') return null;
    const m = s.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
    if (!m) return null;
    const parts = m.slice(1);
    if (parts.some((x) => x.length > 1 && x[0] === '0')) return null;
    const p = parts.map(Number);
    if (p.some((x) => x > 255)) return null;
    return ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3];
  }

  const toIP = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
  const maskFromPrefix = (p) => (p === 0 ? 0 : (0xffffffff << (32 - p)) >>> 0);
  const maskText = (p) => toIP(maskFromPrefix(p));

  function prefixFromMask(s) {
    const n = parseIP(s);
    if (n === null) return null;
    let p = 0;
    let zero = false;
    for (let i = 31; i >= 0; i--) {
      if ((n >>> i) & 1) { if (zero) return null; p++; } else zero = true;
    }
    return p;
  }

  // "255.255.255.0", "/24" veya "24" kabul eder
  function parseSubnet(s) {
    s = String(s || '').trim();
    if (!s) return null;
    if (s.startsWith('/')) s = s.slice(1);
    if (/^\d{1,2}$/.test(s)) { const p = +s; return p >= 1 && p <= 32 ? p : null; }
    const p = prefixFromMask(s);
    return p && p >= 1 ? p : null;
  }

  function classify(n) {
    const a = n >>> 24, b = (n >>> 16) & 255;
    if (a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return 'private';
    if (a === 169 && b === 254) return 'linklocal';
    if (a === 127) return 'loopback';
    if (a >= 224 && a <= 239) return 'multicast';
    if (a === 0 || a >= 240) return 'reserved';
    if (a === 100 && b >= 64 && b <= 127) return 'cgnat';
    return 'public';
  }

  function info(ip, prefix) {
    const n = parseIP(ip);
    if (n === null || prefix == null) return null;
    const mask = maskFromPrefix(prefix);
    const net = (n & mask) >>> 0;
    const bc = (net | (~mask >>> 0)) >>> 0;
    let first, last, hosts;
    if (prefix >= 31) { first = net; last = bc; hosts = prefix === 32 ? 1 : 2; }
    else { first = net + 1; last = bc - 1; hosts = bc - net - 1; }
    return {
      ip, prefix, mask: toIP(mask), wildcard: toIP(~mask >>> 0),
      network: toIP(net), broadcast: toIP(bc), first: toIP(first), last: toIP(last), hosts,
      isNetwork: prefix < 31 && n === net, isBroadcast: prefix < 31 && n === bc, cls: classify(n),
    };
  }

  function sameSubnet(a, b, prefix) {
    const x = parseIP(a), y = parseIP(b);
    if (x === null || y === null) return false;
    const m = maskFromPrefix(prefix);
    return ((x & m) >>> 0) === ((y & m) >>> 0);
  }

  return { parseIP, toIP, maskFromPrefix, maskText, prefixFromMask, parseSubnet, classify, info, sameSubnet };
})();

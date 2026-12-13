'use strict';
// İnternet hız testi — Cloudflare'in herkese açık hız testi sunucuları (speed.cloudflare.com).
// Yalnızca kullanıcı "Başlat"a bastığında çalışır.

const { net } = require('electron');

const BASE = 'https://speed.cloudflare.com';
let cancelled = false;

const now = () => performance.now();
const median = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

async function measureLatency(n = 8) {
  const times = [];
  for (let i = 0; i < n && !cancelled; i++) {
    const t0 = now();
    const r = await net.fetch(`${BASE}/__down?bytes=0`, { cache: 'no-store' });
    await r.arrayBuffer();
    times.push(now() - t0);
  }
  const t = times.slice(1); // ilk istek bağlantı kurulumunu içerir
  const jitter = t.length > 1 ? t.slice(1).reduce((s, x, i) => s + Math.abs(x - t[i]), 0) / (t.length - 1) : 0;
  return { ping: Math.round(median(t)), jitter: Math.round(jitter) };
}

// Belirli süre boyunca paralel akışlarla ölç; ilk ısınma süresini hesaba katma
async function measure(kind, onLive, durationMs, streams = 4) {
  let bytes = 0;
  const t0 = now();
  const samples = [];
  let stop = false;
  const payload = kind === 'up' ? new Uint8Array(2 * 1024 * 1024) : null;

  const worker = async () => {
    while (!stop && !cancelled) {
      try {
        if (kind === 'down') {
          const r = await net.fetch(`${BASE}/__down?bytes=25000000`, { cache: 'no-store' });
          const reader = r.body.getReader();
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            bytes += value.length;
            if (stop || cancelled) { reader.cancel().catch(() => {}); break; }
          }
        } else {
          const r = await net.fetch(`${BASE}/__up`, { method: 'POST', body: payload, cache: 'no-store' });
          await r.arrayBuffer();
          bytes += payload.length;
        }
      } catch (_) {
        if (!stop) await new Promise((r) => setTimeout(r, 300));
      }
    }
  };

  const timer = setInterval(() => {
    const t = now() - t0;
    samples.push({ t, bytes });
    const ref = samples.find((s) => s.t >= t - 2000) || samples[0];
    const dt = (t - ref.t) / 1000;
    if (dt > 0.2) onLive(((bytes - ref.bytes) * 8) / dt / 1e6);
  }, 250);
  const stopper = setTimeout(() => { stop = true; }, durationMs);
  await Promise.all(Array.from({ length: streams }, worker));
  clearInterval(timer);
  clearTimeout(stopper);

  const total = (now() - t0) / 1000;
  // Isınma süresinden (ilk ~1.5 sn) sonrasını kullan
  const warm = samples.find((s) => s.t >= 1500);
  if (warm && total - warm.t / 1000 > 1) return ((bytes - warm.bytes) * 8) / (total - warm.t / 1000) / 1e6;
  return total > 0 ? (bytes * 8) / total / 1e6 : 0;
}

async function run(onProgress) {
  cancelled = false;
  try {
    onProgress({ phase: 'ping' });
    const lat = await measureLatency();
    if (cancelled) return { ok: false, cancelled: true };
    onProgress({ phase: 'down', ping: lat.ping, mbps: 0 });
    const down = await measure('down', (m) => onProgress({ phase: 'down', ping: lat.ping, mbps: m }), 9000);
    if (cancelled) return { ok: false, cancelled: true };
    onProgress({ phase: 'up', ping: lat.ping, down, mbps: 0 });
    const up = await measure('up', (m) => onProgress({ phase: 'up', ping: lat.ping, down, mbps: m }), 7000);
    if (cancelled) return { ok: false, cancelled: true };
    return { ok: true, data: { ping: lat.ping, jitter: lat.jitter, down: +down.toFixed(1), up: +up.toFixed(1), time: Date.now() } };
  } catch (e) {
    return { ok: false, error: 'Hız testi sunucusuna ulaşılamadı' };
  }
}

const cancel = () => { cancelled = true; };

module.exports = { run, cancel };

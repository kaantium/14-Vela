(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const api = window.api;
  const hist = [];
  const fmt = (Bps) => {
    const bits = Bps * 8;
    if (bits < 1e6) return [String(Math.round(bits / 1e3)), 'kbps'];
    return [(bits / 1e6).toFixed(bits < 1e7 ? 1 : 0), 'Mbps'];
  };
  api.onTraffic((t) => {
    const [r, ru] = fmt(t.rx), [s, su] = fmt(t.tx);
    $('m-rx').textContent = r; $('m-rxu').textContent = ru;
    $('m-tx').textContent = s; $('m-txu').textContent = su;
    hist.push(t.rx + t.tx);
    if (hist.length > 60) hist.shift();
    const max = Math.max(50e3, ...hist);
    const pts = hist.map((v, i) => [(i / 59) * 240 + (60 - hist.length) * 4, 25 - (v / max) * 22]);
    const d = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
    $('m-line').setAttribute('d', d);
    if (pts.length) $('m-area').setAttribute('d', `${d}L${pts[pts.length - 1][0]},26L${pts[0][0]},26Z`);
  });
  api.onMiniMon((m) => {
    $('m-dot').className = `m-dot ${m.c || ''}`;
    $('m-st').textContent = m.t || '';
    $('m-ping').textContent = m.ms == null ? '–' : m.ms;
  });
  $('m-open').onclick = () => api.miniOpenMain();
  $('m-close').onclick = () => api.miniClose();
  document.addEventListener('dblclick', () => api.miniOpenMain());
})();

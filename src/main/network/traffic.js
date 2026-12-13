'use strict';
// Canlı trafik: fiziksel ağ kartlarının bayt sayaçları saniyede bir okunur.
// Tek, hafif bir PowerShell döngüsü .NET NetworkInterface sayaçlarını yazdırır;
// Node tarafı farkları hız ve günlük/saatlik toplamlara çevirir.

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const SCRIPT = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$phys = @{}
$t = 0
while ($true) {
  if ($t % 30 -eq 0) {
    $phys = @{}
    Get-NetAdapter -Physical | ForEach-Object { $phys[$_.Name] = 1 }
  }
  $t++
  $o = New-Object System.Collections.Generic.List[string]
  foreach ($n in [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
    if (-not $phys.ContainsKey($n.Name)) { continue }
    if ($n.OperationalStatus -ne 'Up') { continue }
    $s = $n.GetIPStatistics()
    $o.Add('{"n":' + (ConvertTo-Json -InputObject $n.Name -Compress) + ',"r":' + $s.BytesReceived + ',"s":' + $s.BytesSent + '}')
  }
  [Console]::Out.WriteLine('@@T@@[' + ($o -join ',') + ']')
  [Console]::Out.Flush()
  Start-Sleep -Milliseconds 1000
}
`;

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hourKey = (d = new Date()) => `${dayKey(d)}T${pad(d.getHours())}`;

function create({ store, onTick, onQuota }) {
  let proc = null;
  let buf = '';
  let prev = null;       // { t, map: { name: { r, s } } }
  let data = null;       // { days: {}, hours: {}, warned: {} }
  let dirty = false;
  let saveTimer = null;
  let restartTimer = null;
  let stopped = false;
  let file = null;

  function load() {
    const t = store.get().traffic || {};
    data = { days: t.days || {}, hours: t.hours || {}, warned: t.warned || {} };
  }
  function save() {
    if (!dirty) return;
    dirty = false;
    // Eski kayıtları buda: 400 gün, 72 saat
    const dk = Object.keys(data.days).sort();
    while (dk.length > 400) delete data.days[dk.shift()];
    const hk = Object.keys(data.hours).sort();
    while (hk.length > 72) delete data.hours[hk.shift()];
    store.set('traffic', data);
  }

  // Kota dönemi: her ayın "gün"ünde başlar
  function cycleStart(day, now = new Date()) {
    const d = Math.min(Math.max(1, day || 1), 28);
    let s = new Date(now.getFullYear(), now.getMonth(), d);
    if (s > now) s = new Date(now.getFullYear(), now.getMonth() - 1, d);
    return s;
  }
  function totals() {
    const now = new Date();
    const today = data.days[dayKey(now)] || { r: 0, s: 0 };
    const st = store.get().settings || {};
    const cs = cycleStart(st.quotaDay || 1, now);
    let mr = 0, ms = 0;
    for (const [k, v] of Object.entries(data.days)) {
      const [y, m, d] = k.split('-').map(Number);
      if (new Date(y, m - 1, d) >= new Date(cs.getFullYear(), cs.getMonth(), cs.getDate())) { mr += v.r; ms += v.s; }
    }
    return { today, cycle: { r: mr, s: ms, start: cs.getTime() } };
  }

  function checkQuota(tot) {
    const st = store.get().settings || {};
    const gb = Number(st.quotaGB) || 0;
    if (!gb) return;
    const used = tot.cycle.r + tot.cycle.s;
    const pct = used / (gb * 1e9);
    const key = String(tot.cycle.start);
    const lvl = pct >= 1 ? 100 : pct >= 0.8 ? 80 : 0;
    if (lvl && (data.warned[key] || 0) < lvl) {
      data.warned = { [key]: lvl };
      dirty = true;
      onQuota && onQuota({ level: lvl, used, quota: gb * 1e9 });
    }
  }

  function handle(list) {
    const now = Date.now();
    const map = {};
    for (const x of list) map[x.n] = { r: Number(x.r) || 0, s: Number(x.s) || 0 };
    let dr = 0, ds = 0;
    const per = [];
    if (prev) {
      const dt = Math.max(0.2, (now - prev.t) / 1000);
      for (const [n, v] of Object.entries(map)) {
        const p = prev.map[n];
        if (!p) continue;
        let r = v.r - p.r, s = v.s - p.s;
        // Sayaç sıfırlandıysa (kart yeniden başladı) ya da saçma bir sıçrama varsa atla
        if (r < 0 || r > 5e9 * dt) r = 0;
        if (s < 0 || s > 5e9 * dt) s = 0;
        dr += r; ds += s;
        per.push({ name: n, rx: r / dt, tx: s / dt });
      }
      if (dr || ds) {
        const d = new Date(now);
        const dk = dayKey(d), hk = hourKey(d);
        const day = data.days[dk] || (data.days[dk] = { r: 0, s: 0 });
        day.r += dr; day.s += ds;
        const hr = data.hours[hk] || (data.hours[hk] = { r: 0, s: 0 });
        hr.r += dr; hr.s += ds;
        dirty = true;
      }
      const tot = totals();
      onTick && onTick({ t: now, rx: dr / dt, tx: ds / dt, adapters: per, today: tot.today, cycle: tot.cycle });
    }
    prev = { t: now, map };
  }

  function start() {
    if (proc || stopped) return;
    if (!data) load();
    try {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vela-t-'));
      file = path.join(dir, 'traffic.ps1');
      fs.writeFileSync(file, '﻿' + SCRIPT, 'utf8');
      proc = spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file], { windowsHide: true });
    } catch (_) { proc = null; return; }
    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', (chunk) => {
      buf += chunk;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line.startsWith('@@T@@')) continue;
        try { handle(JSON.parse(line.slice(5))); } catch (_) { /* bozuk satır */ }
      }
    });
    proc.on('exit', () => {
      proc = null;
      prev = null;
      if (!stopped) restartTimer = setTimeout(start, 5000);
    });
    clearInterval(saveTimer);
    saveTimer = setInterval(() => { save(); checkQuota(totals()); }, 60000);
  }

  function stop() {
    stopped = true;
    clearTimeout(restartTimer);
    clearInterval(saveTimer);
    try { save(); } catch (_) {}
    if (proc) { try { proc.kill(); } catch (_) {} proc = null; }
    if (file) { try { fs.rmSync(path.dirname(file), { recursive: true, force: true }); } catch (_) {} }
  }

  function history() {
    if (!data) load();
    return { days: data.days, hours: data.hours, ...totals() };
  }

  return { start, stop, history, save };
}

module.exports = { create };

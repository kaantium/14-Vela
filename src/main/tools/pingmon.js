'use strict';
// Ping İzleyici motoru: tek bir PowerShell süreci tüm hedeflere aynı anda (.NET Ping.SendPingAsync)
// ping atar ve her turda bir satır yazar. Hedef listesi değişince süreç yeniden başlatılır.
// Hedefler betiğe metin olarak gömülmez; base64 JSON olarak ortam değişkeniyle aktarılır.

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const SCRIPT = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
$cfg = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($env:VELA_PM)) | ConvertFrom-Json
$targets = @($cfg.targets)
$iv = [int]$cfg.interval
$to = [int]$cfg.timeout
$buf = New-Object byte[] 32
$opt = New-Object System.Net.NetworkInformation.PingOptions(128, $true)
$pingers = New-Object 'System.Collections.Generic.List[object]'
foreach ($t in $targets) { $pingers.Add((New-Object System.Net.NetworkInformation.Ping)) }
$out = [Console]::Out
while ($true) {
  $sw = [Diagnostics.Stopwatch]::StartNew()
  $tasks = New-Object 'System.Collections.Generic.List[object]'
  for ($i = 0; $i -lt $targets.Count; $i++) {
    $k = $null
    try { $k = $pingers[$i].SendPingAsync([string]$targets[$i], $to, $buf, $opt) } catch { $k = $null }
    $tasks.Add($k)
  }
  $res = New-Object 'System.Collections.Generic.List[string]'
  for ($i = 0; $i -lt $tasks.Count; $i++) {
    $k = $tasks[$i]
    $v = '-2'
    if ($k -ne $null) {
      try {
        [void]$k.Wait($to + 1500)
        if ($k.IsCompleted -and -not $k.IsFaulted) {
          $r = $k.Result
          if ($r.Status -eq [System.Net.NetworkInformation.IPStatus]::Success) { $v = [string]$r.RoundtripTime } else { $v = '-1' }
        } elseif ($k.IsFaulted) { $v = '-2' }
        else { $v = '-1'; $pingers[$i] = New-Object System.Net.NetworkInformation.Ping }
      } catch { $v = '-2' }
    }
    $res.Add($v)
  }
  $out.WriteLine('@@P@@' + ($res -join ','))
  $out.Flush()
  $rest = $iv - $sw.ElapsedMilliseconds
  if ($rest -gt 5) { Start-Sleep -Milliseconds $rest }
}
`;

function create({ onTick }) {
  let proc = null;
  let file = null;
  let gen = 0;
  let buf = '';

  function kill() {
    if (proc) { try { proc.removeAllListeners('exit'); proc.kill(); } catch (_) {} proc = null; }
  }

  function ensureFile() {
    if (file && fs.existsSync(file)) return file;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vela-pm-'));
    file = path.join(dir, 'pingmon.ps1');
    fs.writeFileSync(file, '﻿' + SCRIPT, 'utf8');
    return file;
  }

  // cfg: { g, targets: [host...], interval, timeout }
  function start(cfg) {
    kill();
    const targets = (Array.isArray(cfg && cfg.targets) ? cfg.targets : [])
      .map((t) => String(t || '').trim())
      .filter((t) => /^[A-Za-z0-9.\-:%_]{1,253}$/.test(t))
      .slice(0, 128);
    if (!targets.length) return { ok: false, error: 'Hedef yok' };
    const interval = Math.max(200, Math.min(10000, Number(cfg.interval) || 1000));
    const timeout = Math.max(200, Math.min(5000, Number(cfg.timeout) || 1000));
    gen = Number(cfg.g) || gen + 1;
    const myGen = gen;
    const payload = Buffer.from(JSON.stringify({ targets, interval, timeout }), 'utf8').toString('base64');
    try {
      proc = spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', ensureFile()], {
        windowsHide: true, env: { ...process.env, VELA_PM: payload }, stdio: ['ignore', 'pipe', 'ignore'],
      });
    } catch (e) { proc = null; return { ok: false, error: e.message }; }
    buf = '';
    proc.stdout.setEncoding('utf8');
    proc.stdout.on('data', (chunk) => {
      buf += chunk;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i).trim();
        buf = buf.slice(i + 1);
        if (!line.startsWith('@@P@@')) continue;
        const v = line.slice(5).split(',').map(Number);
        if (myGen === gen) onTick({ g: myGen, t: Date.now(), v });
      }
    });
    proc.on('exit', () => {
      // Beklenmedik çıkışta aynı ayarlarla yeniden başlat
      if (myGen === gen) { proc = null; setTimeout(() => { if (myGen === gen && !proc) start({ ...cfg, g: myGen }); }, 1500); }
    });
    return { ok: true, g: myGen };
  }

  function stop() {
    gen++;
    kill();
    return { ok: true };
  }

  function shutdown() {
    stop();
    if (file) { try { fs.rmSync(path.dirname(file), { recursive: true, force: true }); } catch (_) {} file = null; }
  }

  return { start, stop, shutdown };
}

module.exports = { create };

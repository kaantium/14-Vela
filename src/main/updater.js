'use strict';
// Kendiliğinden güncelleme. Kaynak bir klasör (ör. paylaşılan ağ klasörü ya da proje\dist)
// veya bir web adresi olabilir. Klasörde "Vela Setup X.Y.Z.exe" dosyaları aranır;
// adreste electron-builder'ın latest.yml dosyası okunur.

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const cmp = (a, b) => {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0 ? 1 : -1; }
  return 0;
};
const isUrl = (s) => /^https?:\/\//i.test(s);

// latest.yml'den gerekli alanları oku (tam YAML ayrıştırıcıya gerek yok)
function parseYml(t) {
  const g = (k) => { const m = String(t).match(new RegExp(`^${k}:\\s*['"]?([^'"\\r\\n]+)`, 'm')); return m ? m[1].trim() : ''; };
  return { version: g('version'), path: g('path'), sha512: g('sha512') };
}

async function check(source, current, netFetch) {
  source = String(source || '').trim();
  if (!source) return { ok: false, error: 'nosource' };
  try {
    if (isUrl(source)) {
      const base = source.replace(/\/+$/, '');
      const r = await netFetch(`${base}/latest.yml`, { cache: 'no-store' });
      if (!r.ok) return { ok: false, error: `Sunucu yanıtı: ${r.status}` };
      const y = parseYml(await r.text());
      if (!y.version || !y.path) return { ok: false, error: 'latest.yml okunamadı' };
      return { ok: true, data: { available: cmp(y.version, current) > 0, version: y.version, url: `${base}/${encodeURI(y.path)}`, sha512: y.sha512 } };
    }
    if (!fs.existsSync(source)) return { ok: false, error: 'Klasör bulunamadı' };
    let best = null;
    for (const f of fs.readdirSync(source)) {
      const m = f.match(/^Vela Setup (\d+\.\d+\.\d+)\.exe$/i);
      if (m && (!best || cmp(m[1], best.version) > 0)) best = { version: m[1], file: path.join(source, f) };
    }
    if (!best) return { ok: true, data: { available: false, version: current } };
    // Varsa latest.yml'deki özetle doğrula
    let sha512 = '';
    const yml = path.join(source, 'latest.yml');
    if (fs.existsSync(yml)) { const y = parseYml(fs.readFileSync(yml, 'utf8')); if (y.version === best.version) sha512 = y.sha512; }
    return { ok: true, data: { available: cmp(best.version, current) > 0, version: best.version, file: best.file, sha512 } };
  } catch (e) {
    return { ok: false, error: e.message || String(e) };
  }
}

async function download(info, netFetch, onProgress) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vela-upd-'));
  const out = path.join(dir, `Vela Setup ${info.version}.exe`);
  if (info.file) {
    fs.copyFileSync(info.file, out);
  } else {
    const r = await netFetch(info.url, { cache: 'no-store' });
    if (!r.ok) throw new Error(`İndirilemedi (${r.status})`);
    const total = Number(r.headers.get('content-length')) || 0;
    const ws = fs.createWriteStream(out);
    let got = 0;
    const reader = r.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      got += value.length;
      if (!ws.write(Buffer.from(value))) await new Promise((res) => ws.once('drain', res));
      if (total && onProgress) onProgress(got / total);
    }
    await new Promise((res, rej) => ws.end((e) => (e ? rej(e) : res())));
  }
  if (info.sha512) {
    const h = crypto.createHash('sha512').update(fs.readFileSync(out)).digest('base64');
    if (h !== info.sha512) throw new Error('Dosya doğrulanamadı (özet uyuşmuyor)');
  }
  return out;
}

// Uygulama kapandıktan sonra kurulumu sessizce çalıştırıp Vela'yı yeniden açar.
// Aynı sürüm dizinine doğrudan kurulum başarısız olursa eskiyi kaldırıp yeniden kurar.
function install(setup, exePath) {
  const dir = path.dirname(exePath);
  const ps = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
$pidToWait = ${process.pid}
$setup = '${setup.replace(/'/g, "''")}'
$dir = '${dir.replace(/'/g, "''")}'
$exe = '${exePath.replace(/'/g, "''")}'
for ($i = 0; $i -lt 120; $i++) { if (-not (Get-Process -Id $pidToWait -ErrorAction SilentlyContinue)) { break }; Start-Sleep -Milliseconds 500 }
Start-Sleep -Seconds 1
$p = Start-Process -FilePath $setup -ArgumentList '/S' -Wait -PassThru
if ($p.ExitCode -ne 0) {
  $un = Join-Path $dir 'Uninstall Vela.exe'
  if (Test-Path $un) {
    Start-Process -FilePath $un -ArgumentList '/currentuser','/S' -Wait
    for ($i = 0; $i -lt 120; $i++) { if (-not (Test-Path $un)) { break }; Start-Sleep -Milliseconds 500 }
  }
  Start-Process -FilePath $setup -ArgumentList '/S' -Wait
}
if (Test-Path $exe) { Start-Process -FilePath $exe }
`;
  const f = path.join(path.dirname(setup), 'vela-update.ps1');
  fs.writeFileSync(f, '﻿' + ps, 'utf8');
  const child = spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', f], { detached: true, stdio: 'ignore', windowsHide: true });
  child.unref();
}

module.exports = { check, download, install, cmp };

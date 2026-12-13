'use strict';
// Kendiliğinden güncelleme. Kaynak bir klasör (ör. paylaşılan ağ klasörü ya da proje\dist)
// veya bir web adresi olabilir. Klasörde "Vela Setup X.Y.Z.exe" dosyaları aranır;
// adreste electron-builder'ın latest.yml dosyası okunur.

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');

const cmp = (a, b) => {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0 ? 1 : -1; }
  return 0;
};
// Güvenlik: web kaynağı yalnızca https olabilir. Düz http'de araya giren biri hem kurulum dosyasını hem
// latest.yml'deki özeti değiştirebilir; Vela yönetici olarak çalıştığı için bu, yönetici yetkisiyle kod çalıştırmak olurdu.
const isUrl = (s) => /^https:\/\//i.test(String(s || ''));
const isPlainHttp = (s) => /^http:\/\//i.test(String(s || ''));

// latest.yml'den gerekli alanları oku (tam YAML ayrıştırıcıya gerek yok)
function parseYml(t) {
  const g = (k) => { const m = String(t).match(new RegExp(`^${k}:\\s*['"]?([^'"\\r\\n]+)`, 'm')); return m ? m[1].trim() : ''; };
  return { version: g('version'), path: g('path'), sha512: g('sha512') };
}

async function check(source, current, netFetch) {
  source = String(source || '').trim();
  if (!source) return { ok: false, error: 'nosource' };
  if (isPlainHttp(source)) return { ok: false, error: 'Güvenlik için yalnızca https:// ile başlayan güncelleme adresleri kabul edilir' };
  try {
    if (isUrl(source)) {
      const base = source.replace(/\/+$/, '');
      const r = await netFetch(`${base}/latest.yml`, { cache: 'no-store' });
      if (!r.ok) return { ok: false, error: `Sunucu yanıtı: ${r.status}` };
      const y = parseYml(await r.text());
      if (!y.version || !y.path) return { ok: false, error: 'latest.yml okunamadı' };
      if (!y.sha512) return { ok: false, error: 'latest.yml içinde doğrulama özeti (sha512) yok' };
      if (/^[a-z][a-z0-9+.-]*:/i.test(y.path) || y.path.includes('..')) return { ok: false, error: 'latest.yml geçersiz bir dosya yolu içeriyor' };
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
    if (!isUrl(info.url)) throw new Error('Yalnızca https üzerinden indirilebilir');
    if (!info.sha512) throw new Error('Doğrulama özeti yok');
    const r = await netFetch(info.url, { cache: 'no-store' });
    if (!r.ok) throw new Error(`İndirilemedi (${r.status})`);
    if (r.url && !isUrl(r.url)) throw new Error('Sunucu güvensiz (http) bir adrese yönlendirdi');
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
  const sig = await verifySignature(out, process.execPath);
  if (!sig.ok) { try { fs.unlinkSync(out); } catch (_) {} throw new Error(sig.error); }
  return out;
}

// Kod imzası: çalışan Vela imzalıysa, kurulum dosyası da AYNI yayıncı tarafından geçerli şekilde imzalanmış olmalı.
// İmzasız derlemelerde bu adım bir şey engellemez; imzalı sürümlere geçilince kendiliğinden zorunlu olur.
function authenticode(file) {
  return new Promise((resolve) => {
    const ps = '$s = Get-AuthenticodeSignature -LiteralPath $env:VELA_SIGFILE; [pscustomobject]@{ status = [string]$s.Status; subject = [string]$s.SignerCertificate.Subject } | ConvertTo-Json -Compress';
    execFile('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', ps], { env: { ...process.env, VELA_SIGFILE: file }, windowsHide: true, timeout: 30000 }, (err, out) => {
      if (err) { resolve(null); return; }
      try { resolve(JSON.parse(String(out).trim())); } catch (_) { resolve(null); }
    });
  });
}
async function verifySignature(setup, exePath) {
  const me = await authenticode(exePath);
  if (!me) return { ok: false, error: 'Kod imzası denetlenemedi' };
  if (me.status !== 'Valid') return { ok: true, unsigned: true };
  const it = await authenticode(setup);
  if (!it || it.status !== 'Valid') return { ok: false, error: 'Güncelleme dosyası geçerli bir dijital imza taşımıyor' };
  if (it.subject !== me.subject) return { ok: false, error: 'Güncelleme dosyası farklı bir yayıncı tarafından imzalanmış' };
  return { ok: true };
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

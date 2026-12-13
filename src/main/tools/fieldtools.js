'use strict';
// Saha Kiti motoru: yol izleme, fabrika ayarlı cihaz bulma, Wake-on-LAN, mini DHCP sunucusu,
// IP çakışma bekçisi, kablo/port izleyici, LLDP/CDP komşu bilgisi ve uzaktan bağlantı başlatıcı.
// Kullanıcı verisi betiklere metin olarak gömülmez; base64 JSON olarak ortam değişkeniyle aktarılır.

const fs = require('fs');
const os = require('os');
const path = require('path');
const dgram = require('dgram');
const { spawn, execFile } = require('child_process');

const IP_RE = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const HOST_RE = /^[A-Za-z0-9](?:[A-Za-z0-9.\-_]{0,251}[A-Za-z0-9])?$/;
const MAC_RE = /^([0-9A-Fa-f]{2})([-:]?)([0-9A-Fa-f]{2})\2([0-9A-Fa-f]{2})\2([0-9A-Fa-f]{2})\2([0-9A-Fa-f]{2})\2([0-9A-Fa-f]{2})$/;
const PS = ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File'];
const ip2n = (s) => s.split('.').reduce((a, b) => a * 256 + Number(b), 0);
const n2ip = (n) => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');

let dir = null;
function tmp() {
  if (!dir || !fs.existsSync(dir)) dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vela-ft-'));
  return dir;
}
function scriptFile(name, text) {
  const f = path.join(tmp(), `${name}.ps1`);
  if (!fs.existsSync(f)) fs.writeFileSync(f, '\uFEFF' + PRE + text, 'utf8');
  return f;
}
const PRE = String.raw`
$ErrorActionPreference = 'SilentlyContinue'
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$c = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($env:VELA_FT)) | ConvertFrom-Json
function Emit($o) { [Console]::Out.WriteLine('@@E@@' + (ConvertTo-Json -InputObject $o -Compress -Depth 6)); [Console]::Out.Flush() }
function Cancelled { return ($c.flag -and (Test-Path -LiteralPath ([string]$c.flag))) }
`;

// Uzun süren PowerShell işi: her '@@E@@' satırı bir olay
function job(name, script, data, onEv, onExit) {
  const payload = Buffer.from(JSON.stringify(data || {}), 'utf8').toString('base64');
  let proc;
  try {
    proc = spawn('powershell.exe', [...PS, scriptFile(name, script)], { windowsHide: true, env: { ...process.env, VELA_FT: payload }, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (e) { onEv({ k: 'err', error: e.message }); onExit && onExit(); return { kill() {} }; }
  let buf = '';
  proc.stdout.setEncoding('utf8');
  proc.stdout.on('data', (ch) => {
    buf += ch;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line.startsWith('@@E@@')) continue;
      try { onEv(JSON.parse(line.slice(5))); } catch (_) {}
    }
  });
  proc.on('exit', () => { onExit && onExit(); });
  return { kill() { try { proc.kill(); } catch (_) {} }, proc };
}
// Tek seferlik betik: son olayı döndürür
function once(name, script, data, timeout = 60000) {
  return new Promise((resolve) => {
    let last = null;
    const j = job(name, script, data, (e) => { last = e; }, () => { clearTimeout(t); resolve(last || { k: 'err', error: 'Yanıt alınamadı' }); });
    const t = setTimeout(() => j.kill(), timeout);
  });
}

// ================================================================ yol izleme
const PS_TRACE = String.raw`
$to = [int]$c.timeout
$dest = $null
if ([string]$c.host -match '^\d+\.\d+\.\d+\.\d+$') { $dest = [Net.IPAddress]::Parse([string]$c.host) }
else { try { $dest = @([Net.Dns]::GetHostAddresses([string]$c.host) | Where-Object { $_.AddressFamily -eq 'InterNetwork' })[0] } catch {} }
if (-not $dest) { Emit @{ k = 'err'; error = 'Ad çözülemedi' }; exit }
Emit @{ k = 'start'; ip = $dest.ToString() }
$p = New-Object Net.NetworkInformation.Ping
$buf = New-Object byte[] 32
$silent = 0
for ($ttl = 1; $ttl -le [int]$c.max; $ttl++) {
  $opt = New-Object Net.NetworkInformation.PingOptions($ttl, $true)
  $rtt = @(); $addr = ''; $reached = $false
  for ($k = 0; $k -lt 3; $k++) {
    $sw = [Diagnostics.Stopwatch]::StartNew()
    $r = $null
    try { $r = $p.Send($dest, $to, $buf, $opt) } catch {}
    $el = [int]$sw.ElapsedMilliseconds
    if ($r -and ($r.Status -eq 'TtlExpired' -or $r.Status -eq 'Success')) {
      $addr = $r.Address.ToString()
      if ($r.Status -eq 'Success') { $reached = $true; if ($r.RoundtripTime -gt 0) { $el = [int]$r.RoundtripTime } }
      $rtt += $el
    } else { $rtt += -1 }
  }
  $name = ''
  if ($addr) {
    $silent = 0
    try { $t = [Net.Dns]::GetHostEntryAsync($addr); if ($t.Wait(700)) { $h = [string]$t.Result.HostName; if ($h -ne $addr) { $name = $h } } } catch {}
  } else { $silent++ }
  Emit @{ k = 'hop'; ttl = $ttl; ip = $addr; rtt = $rtt; name = $name }
  if ($reached) { Emit @{ k = 'done'; reached = $true }; exit }
  if ($silent -ge 6) { Emit @{ k = 'done'; reached = $false; silent = $true }; exit }
}
Emit @{ k = 'done'; reached = $false }
`;

// ================================================================ fabrika ayarlı cihaz bul
// Bilinen fabrika bloklarına geçici (yeniden başlatınca silinen) IP ekler, tarar, sonra kaldırır.
const PS_FIND = String.raw`
$if = [int]$c.ifIndex
$ipif = Get-NetIPInterface -InterfaceIndex $if -AddressFamily IPv4
if (-not $ipif) { Emit @{ k = 'err'; error = 'Bağdaştırıcı bulunamadı' }; exit }
$wasDhcp = ([string]$ipif.Dhcp -eq 'Enabled')
$mine = @(Get-NetIPAddress -InterfaceIndex $if -AddressFamily IPv4 | ForEach-Object { [string]$_.IPAddress })
$added = New-Object System.Collections.ArrayList
$found = @{}
try {
  if ($wasDhcp) {
    Emit @{ k = 'stage'; s = 'dhcp-off' }
    Set-NetIPInterface -InterfaceIndex $if -AddressFamily IPv4 -Dhcp Disabled -ErrorAction Stop
  }
  foreach ($s in @($c.subnets)) {
    if (Cancelled) { break }
    $base = [string]$s.base
    if (@($mine | Where-Object { $_.StartsWith($base) }).Count) { continue }
    $ip = $base + [string]$s.host
    try {
      New-NetIPAddress -InterfaceIndex $if -AddressFamily IPv4 -IPAddress $ip -PrefixLength 24 -PolicyStore ActiveStore -ErrorAction Stop | Out-Null
      [void]$added.Add($ip)
    } catch { Emit @{ k = 'warn'; base = $base; error = ([string]$_.Exception.Message).Trim() } }
  }
  Emit @{ k = 'added'; ips = @($added) }
  # Yeni adresler kullanılabilir hale gelsin (yinelenen adres denetimi)
  for ($w = 0; $w -lt 20; $w++) {
    $tent = @(Get-NetIPAddress -InterfaceIndex $if -AddressFamily IPv4 | Where-Object { $added -contains [string]$_.IPAddress -and [string]$_.AddressState -eq 'Tentative' })
    if (-not $tent.Count) { break }
    Start-Sleep -Milliseconds 250
  }
  $dup = @(Get-NetIPAddress -InterfaceIndex $if -AddressFamily IPv4 | Where-Object { $added -contains [string]$_.IPAddress -and [string]$_.AddressState -eq 'Duplicate' } | ForEach-Object { [string]$_.IPAddress })
  if ($dup.Count) { Emit @{ k = 'dup'; ips = $dup } }
  $n = 0
  foreach ($s in @($c.subnets)) {
    if (Cancelled) { break }
    $n++
    $base = [string]$s.base
    Emit @{ k = 'scan'; base = $base; n = $n; of = @($c.subnets).Count }
    $skip = @($added) + @($mine)
    $hosts = if ($c.full) { 1..254 } else { @($s.cands) }
    $tasks = @(foreach ($h in $hosts) {
      $ip = $base + [string]$h
      if ($skip -contains $ip) { continue }
      [pscustomobject]@{ ip = $ip; t = (New-Object Net.NetworkInformation.Ping).SendPingAsync($ip, 700) }
    })
    foreach ($x in $tasks) {
      try { $r = $x.t.GetAwaiter().GetResult(); if ([string]$r.Status -eq 'Success') { $found[$x.ip] = [int]$r.RoundtripTime } } catch {}
    }
  }
  Start-Sleep -Milliseconds 400
  $bases = @($c.subnets | ForEach-Object { [string]$_.base })
  $devs = @(foreach ($nb in @(Get-NetNeighbor -InterfaceIndex $if -AddressFamily IPv4)) {
    $ip = [string]$nb.IPAddress; $mac = [string]$nb.LinkLayerAddress
    if (-not $mac -or $mac -eq '00-00-00-00-00-00' -or $mac -eq 'FF-FF-FF-FF-FF-FF') { continue }
    if ([string]$nb.State -notin @('Reachable', 'Stale', 'Delay', 'Probe', 'Permanent')) { continue }
    if ($ip.StartsWith('224.') -or $ip.StartsWith('239.') -or $ip.EndsWith('.255')) { continue }
    $inScope = $ip.StartsWith('169.254.') -or @($bases | Where-Object { $ip.StartsWith($_) }).Count -gt 0
    if (-not $inScope -or $mine -contains $ip -or $added -contains $ip) { continue }
    [pscustomobject]@{ ip = $ip; mac = $mac; ms = $(if ($found.ContainsKey($ip)) { $found[$ip] } else { -1 }) }
  })
  foreach ($ip in @($found.Keys)) {
    if (-not @($devs | Where-Object { $_.ip -eq $ip }).Count) { $devs += [pscustomobject]@{ ip = $ip; mac = ''; ms = $found[$ip] } }
  }
  Emit @{ k = 'result'; devices = @($devs); cancelled = [bool](Cancelled) }
} catch {
  Emit @{ k = 'err'; error = ([string]$_.Exception.Message).Trim() }
} finally {
  foreach ($ip in $added) { Remove-NetIPAddress -InterfaceIndex $if -IPAddress $ip -Confirm:$false -ErrorAction SilentlyContinue }
  if ($wasDhcp) { Set-NetIPInterface -InterfaceIndex $if -AddressFamily IPv4 -Dhcp Enabled -ErrorAction SilentlyContinue }
  Emit @{ k = 'cleaned'; ips = @($added); dhcp = $wasDhcp }
}
`;
const PS_UNDO = String.raw`
foreach ($ip in @($c.ips)) { Remove-NetIPAddress -IPAddress ([string]$ip) -Confirm:$false -ErrorAction SilentlyContinue }
if ($c.dhcp -and $c.ifIndex) { Set-NetIPInterface -InterfaceIndex ([int]$c.ifIndex) -AddressFamily IPv4 -Dhcp Enabled -ErrorAction SilentlyContinue }
Emit @{ k = 'ok' }
`;

// ================================================================ çakışma bekçisi
const PS_WATCH = String.raw`
$if = [int]$c.ifIndex
$round = 0
while (-not (Cancelled)) {
  $round++
  $bases = @($c.ranges)
  $tasks = New-Object System.Collections.ArrayList
  foreach ($r in $bases) {
    for ($h = [int]$r.from; $h -le [int]$r.to; $h++) {
      $ip = [string]$r.base + $h
      [void]$tasks.Add((New-Object Net.NetworkInformation.Ping).SendPingAsync($ip, 500))
    }
  }
  foreach ($t in $tasks) { try { [void]$t.Wait(1500) } catch {} }
  $list = @(foreach ($nb in @(Get-NetNeighbor -InterfaceIndex $if -AddressFamily IPv4)) {
    $mac = [string]$nb.LinkLayerAddress
    if (-not $mac -or $mac -eq '00-00-00-00-00-00' -or $mac -eq 'FF-FF-FF-FF-FF-FF') { continue }
    if ([string]$nb.State -notin @('Reachable', 'Stale', 'Delay', 'Probe')) { continue }
    ,@([string]$nb.IPAddress, $mac)
  })
  $own = @(Get-NetIPAddress -InterfaceIndex $if -AddressFamily IPv4 | Where-Object { [string]$_.AddressState -eq 'Duplicate' } | ForEach-Object { [string]$_.IPAddress })
  Emit @{ k = 'nb'; round = $round; list = $list; dup = $own }
  # Yönetici yetkisiyle ARP önbelleği boşaltılır: iki cihaz aynı adresteyse sıradaki turda öteki görünür
  if ($c.admin) { Get-NetNeighbor -InterfaceIndex $if -AddressFamily IPv4 | Where-Object { [string]$_.State -in @('Reachable', 'Stale') } | Remove-NetNeighbor -Confirm:$false -ErrorAction SilentlyContinue }
  for ($w = 0; $w -lt [int]$c.every; $w++) { if (Cancelled) { break }; Start-Sleep -Milliseconds 500 }
}
`;

// ================================================================ kablo ve port izleyici
const PS_LINK = String.raw`
# Kart .NET ile bulunur (Get-NetAdapter ilk çağrıda saniyeler sürebilir); çift yönlülük ilk örnekten sonra okunur
$guid = $null
foreach ($x in [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
  try { if ($x.GetIPProperties().GetIPv4Properties().Index -eq [int]$c.ifIndex) { $guid = $x.Id; break } } catch {}
}
if (-not $guid) { Emit @{ k = 'err'; error = 'Bağdaştırıcı bulunamadı' }; exit }
$dup = $true
$lastUp = $null
$needDup = $true
while (-not (Cancelled)) {
  $ni = $null
  foreach ($x in [Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) { if ($x.Id -eq $guid) { $ni = $x; break } }
  if (-not $ni) { Emit @{ k = 'link'; gone = $true }; Start-Sleep -Milliseconds 1000; continue }
  $up = ([string]$ni.OperationalStatus -eq 'Up')
  if ($up -ne $lastUp) { if ($lastUp -ne $null) { $needDup = $true }; $lastUp = $up }
  $st = $ni.GetIPStatistics()
  $iv = $null; try { $iv = $ni.GetIPv4Statistics() } catch {}
  Emit @{ k = 'link'; up = $up; speed = [int64]$ni.Speed; duplex = [bool]$dup; name = [string]$ni.Name; desc = [string]$ni.Description;
    rxB = [int64]$st.BytesReceived; txB = [int64]$st.BytesSent; rxErr = [int64]$st.IncomingPacketsWithErrors; txErr = [int64]$st.OutgoingPacketsWithErrors;
    rxDisc = [int64]$st.IncomingPacketsDiscarded; txDisc = [int64]$st.OutgoingPacketsDiscarded; rxUnk = [int64]$st.IncomingUnknownProtocolPackets }
  if ($needDup -and $up) { $needDup = $false; $a2 = Get-NetAdapter -InterfaceIndex ([int]$c.ifIndex); if ($a2) { $dup = [bool]$a2.FullDuplex } }
  for ($w = 0; $w -lt 2; $w++) { if (Cancelled) { break }; Start-Sleep -Milliseconds 500 }
}
`;

// ================================================================ LLDP / CDP (pktmon ile yakalama)
const PS_LLDP = String.raw`
$etl = Join-Path ([string]$c.dir) 'lldp.etl'
$pcap = Join-Path ([string]$c.dir) 'lldp.pcapng'
Remove-Item -LiteralPath $etl, $pcap -ErrorAction SilentlyContinue
if (-not (Get-Command pktmon.exe -ErrorAction SilentlyContinue)) { Emit @{ k = 'err'; error = 'pktmon bulunamadı (Windows 10 2004 ve sonrası gerekir)' }; exit }
pktmon stop 2>&1 | Out-Null
pktmon filter remove 2>&1 | Out-Null
$f1 = pktmon filter add VelaLLDP -d 0x88CC 2>&1
$f2 = pktmon filter add VelaCDP -m 01-00-0C-CC-CC-CC 2>&1
$s = pktmon start --capture --comp nics --pkt-size 0 --file-name $etl 2>&1
if ($LASTEXITCODE -ne 0) { pktmon filter remove 2>&1 | Out-Null; Emit @{ k = 'err'; error = ('pktmon başlatılamadı: ' + (($s | Out-String).Trim() -split "\r?\n")[0]) }; exit }
Emit @{ k = 'capturing'; secs = [int]$c.secs }
try {
  for ($i = 0; $i -lt [int]$c.secs; $i++) {
    if (Cancelled) { break }
    Start-Sleep -Milliseconds 1000
    if (($i % 5) -eq 4) { Emit @{ k = 'tick'; i = $i + 1 } }
  }
} finally {
  pktmon stop 2>&1 | Out-Null
  pktmon filter remove 2>&1 | Out-Null
}
if (-not (Test-Path -LiteralPath $etl)) { Emit @{ k = 'file'; path = '' }; exit }
pktmon etl2pcapng $etl --out $pcap 2>&1 | Out-Null
Emit @{ k = 'file'; path = $(if (Test-Path -LiteralPath $pcap) { $pcap } else { '' }) }
`;

// pcapng → ethernet çerçeveleri
function pcapFrames(buf) {
  const out = [];
  let o = 0;
  let le = true;
  while (o + 12 <= buf.length) {
    let type = buf.readUInt32LE(o);
    if (type === 0x0a0d0d0a) { le = buf.readUInt32LE(o + 8) === 0x1a2b3c4d; }
    const rd = (x) => (le ? buf.readUInt32LE(x) : buf.readUInt32BE(x));
    type = rd(o);
    const len = rd(o + 4);
    if (len < 12 || o + len > buf.length) break;
    if (type === 6 && len >= 32) { const cap = rd(o + 20); out.push(buf.subarray(o + 28, o + 28 + cap)); }
    else if (type === 3 && len >= 16) { const cap = Math.min(rd(o + 8), len - 16); out.push(buf.subarray(o + 12, o + 12 + cap)); }
    o += len;
  }
  return out;
}
const macStr = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join(':').toUpperCase();
const txt = (b) => b.toString('utf8').replace(/\0+$/, '').replace(/[\x00-\x08\x0b-\x1f]/g, ' ').trim();
const ipStr = (b) => (b.length === 4 ? [...b].join('.') : '');
function lldpParse(f, o) {
  const r = { proto: 'LLDP', src: macStr(f.subarray(6, 12)) };
  const caps = ['Diğer', 'Tekrarlayıcı', 'Köprü (switch)', 'Erişim noktası', 'Yönlendirici', 'Telefon', 'DOCSIS', 'İstasyon', 'C-VLAN', 'S-VLAN', 'TPMR'];
  while (o + 2 <= f.length) {
    const h = f.readUInt16BE(o); const t = h >> 9; const l = h & 511; const v = f.subarray(o + 2, o + 2 + l);
    o += 2 + l;
    if (t === 0) break;
    if (t === 1 || t === 2) {
      const st = v[0]; const d = v.subarray(1);
      const val = st === 4 && t === 1 || st === 3 && t === 2 ? macStr(d) : st === 5 && d[0] === 1 ? ipStr(d.subarray(1)) : txt(d);
      if (t === 1) r.chassis = val; else r.port = val;
    } else if (t === 3) r.ttl = v.readUInt16BE(0);
    else if (t === 4) r.portDesc = txt(v);
    else if (t === 5) r.name = txt(v);
    else if (t === 6) r.desc = txt(v);
    else if (t === 7 && l >= 4) { const en = v.readUInt16BE(2); r.caps = caps.filter((_, i) => en & (1 << i)); }
    else if (t === 8 && l > 2) { const al = v[0]; if (v[1] === 1 && al === 5) r.mgmt = ipStr(v.subarray(2, 6)); }
    else if (t === 127 && l >= 4) {
      const oui = v.subarray(0, 3).toString('hex'); const st = v[3];
      if (oui === '0080c2' && st === 1) r.vlan = v.readUInt16BE(4);
      else if (oui === '0080c2' && st === 3) { (r.vlans = r.vlans || []).push({ id: v.readUInt16BE(4), name: txt(v.subarray(7, 7 + v[6])) }); }
      else if (oui === '00120f' && st === 2) r.poe = true;
      else if (oui === '00120f' && st === 1 && l >= 9) { const mau = v.readUInt16BE(7); r.mau = { 16: '100BASE-TX FD', 15: '100BASE-TX HD', 30: '1000BASE-T FD', 29: '1000BASE-T HD', 11: '10BASE-T FD', 10: '10BASE-T HD', 110: '10GBASE-T' }[mau] || ''; r.autoneg = !!(v[4] & 2); }
      else if (oui === '0012bb' && st === 2 && l >= 7) { const pol = v.readUInt16BE(5); r.voiceVlan = (pol >> 1) & 0xfff; }
    }
  }
  return r;
}
function cdpParse(f, o) {
  const r = { proto: 'CDP', src: macStr(f.subarray(6, 12)) };
  o += 4;
  while (o + 4 <= f.length) {
    const t = f.readUInt16BE(o); const l = f.readUInt16BE(o + 2);
    if (l < 4) break;
    const v = f.subarray(o + 4, o + l);
    o += l;
    if (t === 1) r.name = txt(v);
    else if (t === 2 && v.length >= 4) {
      const n = v.readUInt32BE(0); let p = 4;
      for (let i = 0; i < n && p + 2 < v.length; i++) {
        const pl = v[p + 1]; const al = v.readUInt16BE(p + 2 + pl); const a = v.subarray(p + 4 + pl, p + 4 + pl + al);
        if (al === 4 && !r.mgmt) r.mgmt = ipStr(a);
        p += 4 + pl + al;
      }
    } else if (t === 3) r.port = txt(v);
    else if (t === 4 && v.length >= 4) { const b = v.readUInt32BE(0); r.caps = [[1, 'Yönlendirici'], [8, 'Switch'], [0x10, 'İstasyon'], [0x80, 'Telefon']].filter(([m]) => b & m).map(([, s]) => s); }
    else if (t === 5) r.desc = txt(v);
    else if (t === 6) r.platform = txt(v);
    else if (t === 9) r.vtp = txt(v);
    else if (t === 10 && v.length >= 2) r.vlan = v.readUInt16BE(0);
    else if (t === 11 && v.length >= 1) r.duplex = v[0] ? 'Tam çift yönlü' : 'Yarım çift yönlü';
    else if (t === 14 && v.length >= 3) r.voiceVlan = v.readUInt16BE(1);
  }
  return r;
}
function neighborsFrom(buf) {
  const seen = new Map();
  for (const f of pcapFrames(buf)) {
    if (f.length < 20) continue;
    let o = 12;
    let et = f.readUInt16BE(o);
    if (et === 0x8100) { o += 4; et = f.readUInt16BE(o); }
    let r = null;
    if (et === 0x88cc) r = lldpParse(f, o + 2);
    else if (et <= 1500 && f[0] === 1 && f[1] === 0 && f[2] === 0x0c && f[3] === 0xcc && f[o + 2] === 0xaa && f.readUInt16BE(o + 8) === 0x2000) r = cdpParse(f, o + 10);
    if (r && (r.name || r.port || r.chassis)) seen.set(`${r.proto}|${r.src}|${r.port || ''}`, r);
  }
  return [...seen.values()];
}

// ================================================================ Wake-on-LAN
function wake(a) {
  const m = MAC_RE.exec(String((a && a.mac) || '').trim());
  if (!m) return Promise.resolve({ ok: false, error: 'Geçersiz MAC adresi' });
  const mac = Buffer.from([m[1], m[3], m[4], m[5], m[6], m[7]].join(''), 'hex');
  const pkt = Buffer.alloc(102, 0xff);
  for (let i = 0; i < 16; i++) mac.copy(pkt, 6 + i * 6);
  // Her IPv4 arayüzünden yönlendirilmiş yayın + genel yayın
  const dests = new Set(['255.255.255.255']);
  const binds = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const x of list || []) {
      if (x.family !== 'IPv4' || x.internal) continue;
      const ip = ip2n(x.address), mk = ip2n(x.netmask);
      dests.add(n2ip(((ip & mk) | (~mk >>> 0)) >>> 0));
      binds.push(x.address);
    }
  }
  if (a.ip && IP_RE.test(a.ip)) dests.add(a.ip);
  const sendFrom = (addr) => new Promise((res) => {
    const s = dgram.createSocket('udp4');
    s.on('error', () => { try { s.close(); } catch (_) {} res(0); });
    s.bind(addr ? { address: addr, port: 0 } : 0, () => {
      try { s.setBroadcast(true); } catch (_) {}
      let n = 0; const all = [];
      for (const d of dests) for (const port of [9, 7]) all.push(new Promise((r) => s.send(pkt, port, d, (e) => { if (!e) n++; r(); })));
      Promise.all(all).then(() => { try { s.close(); } catch (_) {} res(n); });
    });
  });
  return (async () => {
    let sent = 0;
    for (let k = 0; k < 3; k++) {
      for (const b of binds.length ? binds : [null]) sent += await sendFrom(b);
      await new Promise((r) => setTimeout(r, 120));
    }
    return { ok: sent > 0, sent, error: sent ? '' : 'Paket gönderilemedi' };
  })();
}

// ================================================================ mini DHCP sunucusu
function dhcpServer(emit) {
  let sock = null; let cfg = null; const leases = new Map(); const offers = new Map();
  const opt = (b) => { const o = {}; let i = 240; while (i < b.length) { const t = b[i]; if (t === 255) break; if (t === 0) { i++; continue; } const l = b[i + 1]; o[t] = b.subarray(i + 2, i + 2 + l); i += 2 + l; } return o; };
  const ipB = (s) => Buffer.from(s.split('.').map(Number));
  function pick(mac, want) {
    const lo = ip2n(cfg.start), hi = ip2n(cfg.end);
    const used = new Set([...leases.values()].filter((l) => l.mac !== mac).map((l) => l.ip));
    for (const [m, ip] of offers) if (m !== mac) used.add(ip);
    used.add(cfg.server);
    if (cfg.router) used.add(cfg.router);
    const ok = (ip) => ip && ip2n(ip) >= lo && ip2n(ip) <= hi && !used.has(ip);
    const prev = leases.get(mac);
    if (prev && ok(prev.ip)) return prev.ip;
    if (ok(want)) return want;
    for (let n = lo; n <= hi; n++) { const ip = n2ip(n); if (ok(ip)) return ip; }
    return null;
  }
  function reply(req, type, yi) {
    const b = Buffer.alloc(300, 0);
    b[0] = 2; b[1] = 1; b[2] = 6;
    req.copy(b, 4, 4, 8); // xid
    req.copy(b, 10, 10, 12); // flags
    req.copy(b, 12, 12, 16); // ciaddr
    if (yi) ipB(yi).copy(b, 16);
    ipB(cfg.server).copy(b, 20);
    req.copy(b, 24, 24, 28); // giaddr
    req.copy(b, 28, 28, 44); // chaddr
    b.writeUInt32BE(0x63825363, 236);
    let o = 240;
    const put = (t, v) => { b[o] = t; b[o + 1] = v.length; v.copy(b, o + 2); o += 2 + v.length; };
    put(53, Buffer.from([type]));
    put(54, ipB(cfg.server));
    if (type !== 6) {
      const lt = Buffer.alloc(4); lt.writeUInt32BE(cfg.lease);
      put(51, lt);
      const t1 = Buffer.alloc(4); t1.writeUInt32BE(Math.floor(cfg.lease / 2)); put(58, t1);
      const t2 = Buffer.alloc(4); t2.writeUInt32BE(Math.floor(cfg.lease * 0.875)); put(59, t2);
      put(1, ipB(cfg.mask));
      if (cfg.router) put(3, ipB(cfg.router));
      if (cfg.dns.length) put(6, Buffer.concat(cfg.dns.map(ipB)));
    }
    b[o++] = 255;
    const out = b.subarray(0, Math.max(o, 300));
    const gi = req.readUInt32BE(24), ci = req.readUInt32BE(12);
    let dst = '255.255.255.255', port = 68;
    if (gi) { dst = n2ip(gi); port = 67; } else if (ci && type !== 6) dst = n2ip(ci);
    sock.send(out, port, dst);
  }
  function onMsg(b) {
    if (b.length < 240 || b[0] !== 1 || b.readUInt32BE(236) !== 0x63825363) return;
    const o = opt(b);
    const t = o[53] && o[53][0];
    const mac = macStr(b.subarray(28, 28 + Math.min(16, b[2] || 6)));
    const host = o[12] ? txt(o[12]) : '';
    const vendor = o[60] ? txt(o[60]) : '';
    const want = o[50] && o[50].length === 4 ? ipStr(o[50]) : '';
    if (t === 1) { // DISCOVER
      const ip = pick(mac, want);
      if (!ip) { emit({ k: 'full', mac }); return; }
      offers.set(mac, ip);
      reply(b, 2, ip);
      emit({ k: 'offer', mac, ip, host, vendor });
    } else if (t === 3) { // REQUEST
      const sid = o[54] && o[54].length === 4 ? ipStr(o[54]) : '';
      if (sid && sid !== cfg.server) { offers.delete(mac); return; } // başka sunucuyu seçti
      const ci = b.readUInt32BE(12);
      const asked = want || (ci ? n2ip(ci) : '');
      const ip = pick(mac, asked);
      if (!ip || (asked && ip !== asked)) { reply(b, 6, null); emit({ k: 'nak', mac, ip: asked }); return; }
      offers.delete(mac);
      const l = { mac, ip, host: host || (leases.get(mac) || {}).host || '', vendor: vendor || (leases.get(mac) || {}).vendor || '', t: Date.now(), exp: Date.now() + cfg.lease * 1000 };
      leases.set(mac, l);
      reply(b, 5, ip);
      emit({ k: 'ack', lease: l, leases: [...leases.values()] });
    } else if (t === 7) { leases.delete(mac); emit({ k: 'release', mac, leases: [...leases.values()] }); }
    else if (t === 4) { offers.delete(mac); emit({ k: 'decline', mac, ip: want }); }
    else if (t === 8) { reply(b, 5, null); }
  }
  function start(a, isAdmin) {
    stop();
    const c = {
      server: String(a.server || ''), mask: String(a.mask || '255.255.255.0'), start: String(a.start || ''), end: String(a.end || ''),
      router: String(a.router || ''), dns: (Array.isArray(a.dns) ? a.dns : []).map(String).filter((x) => IP_RE.test(x)).slice(0, 3), lease: Math.max(120, Math.min(86400 * 7, Number(a.lease) || 3600)),
    };
    for (const k of ['server', 'mask', 'start', 'end']) if (!IP_RE.test(c[k])) return Promise.resolve({ ok: false, error: 'Geçersiz adres ayarı' });
    if (c.router && !IP_RE.test(c.router)) c.router = '';
    const mk = ip2n(c.mask);
    if (((ip2n(c.start) & mk) >>> 0) !== ((ip2n(c.server) & mk) >>> 0) || ((ip2n(c.end) & mk) >>> 0) !== ((ip2n(c.server) & mk) >>> 0)) return Promise.resolve({ ok: false, error: 'Havuz, sunucu adresiyle aynı ağda olmalı' });
    if (ip2n(c.end) < ip2n(c.start)) return Promise.resolve({ ok: false, error: 'Havuzun sonu başından küçük' });
    cfg = c;
    leases.clear(); offers.clear();
    if (isAdmin) {
      // Windows Güvenlik Duvarı UDP 67'yi engellemesin
      execFile('netsh.exe', ['advfirewall', 'firewall', 'delete', 'rule', 'name=Vela DHCP'], { windowsHide: true }, () => {
        execFile('netsh.exe', ['advfirewall', 'firewall', 'add', 'rule', 'name=Vela DHCP', 'dir=in', 'action=allow', 'protocol=UDP', 'localport=67', `program=${process.execPath}`], { windowsHide: true }, () => {});
      });
    }
    return new Promise((resolve) => {
      const s = dgram.createSocket({ type: 'udp4', reuseAddr: false });
      s.once('error', (e) => {
        try { s.close(); } catch (_) {}
        sock = null;
        resolve({ ok: false, error: e.code === 'EADDRINUSE' ? 'UDP 67 başka bir program tarafından kullanılıyor (ör. İnternet Bağlantı Paylaşımı)' : e.code === 'EADDRNOTAVAIL' ? `${c.server} bu bilgisayarda yok` : e.message });
      });
      // Yalnızca seçilen karttaki adrese bağlanır: başka ağlara (ör. ofis Wi-Fi'si) adres dağıtılmaz
      s.bind(67, c.server, () => {
        try { s.setBroadcast(true); } catch (_) {}
        sock = s;
        s.removeAllListeners('error');
        s.on('error', (e) => emit({ k: 'err', error: e.message }));
        s.on('message', (m) => { try { onMsg(m); } catch (_) {} });
        resolve({ ok: true });
      });
    });
  }
  function stop() { if (sock) { try { sock.close(); } catch (_) {} sock = null; } return { ok: true }; }
  return { start, stop, running: () => !!sock, leases: () => [...leases.values()] };
}

// ================================================================ uzaktan bağlantı
let toolCache = null;
function which(exe) {
  return new Promise((res) => execFile('where.exe', [exe], { windowsHide: true, timeout: 5000 }, (e, out) => res(e ? '' : String(out).split(/\r?\n/)[0].trim())));
}
async function tools() {
  if (toolCache) return toolCache;
  const sys = process.env.SystemRoot || 'C:\\Windows';
  const exists = (p) => { try { return fs.existsSync(p) ? p : ''; } catch (_) { return ''; } };
  const [ssh, wt, puttyPath] = await Promise.all([which('ssh.exe'), which('wt.exe'), which('putty.exe')]);
  const putty = puttyPath || exists('C:\\Program Files\\PuTTY\\putty.exe') || exists('C:\\Program Files (x86)\\PuTTY\\putty.exe');
  const telnet = exists(path.join(sys, 'System32', 'telnet.exe'));
  toolCache = { ssh: ssh || exists(path.join(sys, 'System32', 'OpenSSH', 'ssh.exe')), wt, putty, telnet };
  return toolCache;
}
function detach(exe, args) {
  return new Promise((res) => {
    try {
      const p = spawn(exe, args, { detached: true, stdio: 'ignore', windowsHide: false });
      p.on('error', (e) => res({ ok: false, error: e.message }));
      p.unref();
      setTimeout(() => res({ ok: true }), 250);
    } catch (e) { res({ ok: false, error: e.message }); }
  });
}
async function launch(a) {
  const kind = String((a && a.kind) || '');
  const host = String((a && a.host) || '').trim();
  const user = String((a && a.user) || '').trim();
  const port = Number(a && a.port) || 0;
  if (!IP_RE.test(host) && !HOST_RE.test(host)) return { ok: false, error: 'Geçersiz adres' };
  if (user && !/^[A-Za-z0-9._\-\\@]{1,64}$/.test(user)) return { ok: false, error: 'Geçersiz kullanıcı adı' };
  if (port && (port < 1 || port > 65535)) return { ok: false, error: 'Geçersiz port' };
  const t = await tools();
  const sys = process.env.SystemRoot || 'C:\\Windows';
  const cmd = path.join(sys, 'System32', 'cmd.exe');
  if (kind === 'rdp') return detach(path.join(sys, 'System32', 'mstsc.exe'), [`/v:${host}${port && port !== 3389 ? `:${port}` : ''}`]);
  if (kind === 'ssh') {
    if (t.putty && a.prefer === 'putty') return detach(t.putty, ['-ssh', ...(port ? ['-P', String(port)] : []), user ? `${user}@${host}` : host]);
    if (!t.ssh) return t.putty ? detach(t.putty, ['-ssh', ...(port ? ['-P', String(port)] : []), user ? `${user}@${host}` : host]) : { ok: false, error: 'ssh bulunamadı', need: 'ssh' };
    const args = [...(port && port !== 22 ? ['-p', String(port)] : []), user ? `${user}@${host}` : host];
    if (t.wt) return detach(t.wt, ['-w', 'new', '--title', `SSH ${host}`, t.ssh, ...args]);
    return detach(cmd, ['/c', 'start', `SSH ${host}`, cmd, '/k', t.ssh, ...args]);
  }
  if (kind === 'telnet') {
    if (t.putty && (a.prefer === 'putty' || !t.telnet)) return detach(t.putty, ['-telnet', ...(port ? ['-P', String(port)] : []), host]);
    if (!t.telnet) return { ok: false, error: 'Telnet istemcisi kurulu değil', need: 'telnet' };
    const args = [host, ...(port && port !== 23 ? [String(port)] : [])];
    if (t.wt) return detach(t.wt, ['-w', 'new', '--title', `Telnet ${host}`, t.telnet, ...args]);
    return detach(cmd, ['/c', 'start', `Telnet ${host}`, cmd, '/k', t.telnet, ...args]);
  }
  return { ok: false, error: 'Bilinmeyen bağlantı türü' };
}
const PS_TELNET = String.raw`
try { Enable-WindowsOptionalFeature -Online -FeatureName TelnetClient -NoRestart -All -ErrorAction Stop | Out-Null; Emit @{ k = 'ok' } }
catch { try { $o = dism.exe /online /Enable-Feature /FeatureName:TelnetClient /NoRestart 2>&1; if ($LASTEXITCODE -eq 0) { Emit @{ k = 'ok' } } else { Emit @{ k = 'err'; error = (($o | Out-String).Trim() -split "\r?\n")[-1] } } } catch { Emit @{ k = 'err'; error = ([string]$_.Exception.Message).Trim() } } }
`;
async function installTelnet() {
  const r = await once('telnet', PS_TELNET, {}, 180000);
  toolCache = null;
  return r.k === 'ok' ? { ok: true } : { ok: false, error: r.error || 'Kurulamadı' };
}

// ================================================================ dışa açılan yönetici
function create({ send, isAdmin }) {
  const jobs = new Map(); // id → { j, flag, kind, undo }
  const ev = (id, kind) => (e) => send({ id, kind, ...e });
  const flagFor = (id) => path.join(tmp(), `stop-${id}.flag`);
  function startJob(id, kind, script, data, extra = {}) {
    stopJob(id, true);
    const flag = flagFor(id);
    try { fs.unlinkSync(flag); } catch (_) {}
    const rec = { kind, flag, ...extra };
    const fwd = ev(id, kind);
    rec.j = job(kind, script, { ...data, flag }, (e) => {
      if (e.k === 'added' && kind === 'find') rec.undo = { ips: e.ips || [], ifIndex: data.ifIndex };
      if (e.k === 'stage' && e.s === 'dhcp-off') rec.dhcp = true;
      if (e.k === 'cleaned') rec.undo = null;
      if (e.k === 'file' && kind === 'lldp') {
        let list = [];
        try { if (e.path) list = neighborsFrom(fs.readFileSync(e.path)); } catch (_) {}
        fwd({ k: 'result', neighbors: list });
        return;
      }
      fwd(e);
    }, () => {
      if (rec.undo && (rec.undo.ips.length || rec.dhcp)) once('undo', PS_UNDO, { ...rec.undo, dhcp: !!rec.dhcp }, 30000);
      try { fs.unlinkSync(flag); } catch (_) {}
      if (jobs.get(id) === rec) jobs.delete(id);
      fwd({ k: 'exit' });
    });
    jobs.set(id, rec);
    return { ok: true };
  }
  // Nazik durdurma: bayrak dosyası; betik temizliğini yapıp çıkar. Zorla durdurmada kalan geçici IP'ler ayrıca silinir.
  function stopJob(id, hard = false) {
    const rec = jobs.get(id);
    if (!rec) return { ok: true };
    try { fs.writeFileSync(rec.flag, '1'); } catch (_) {}
    if (hard || rec.kind === 'trace') rec.j.kill();
    else setTimeout(() => { if (jobs.get(id) === rec) rec.j.kill(); }, rec.kind === 'find' ? 30000 : 8000);
    return { ok: true };
  }
  const dhcp = dhcpServer((e) => send({ id: 'dhcp', kind: 'dhcp', ...e }));

  return {
    async start(a) {
      const id = String((a && a.id) || '');
      const kind = String((a && a.kind) || '');
      if (!/^[a-z0-9-]{1,24}$/.test(id)) return { ok: false, error: 'Geçersiz iş' };
      if (kind === 'trace') {
        const host = String(a.host || '').trim();
        if (!IP_RE.test(host) && !HOST_RE.test(host)) return { ok: false, error: 'Geçersiz adres' };
        return startJob(id, kind, PS_TRACE, { host, max: Math.min(40, Math.max(4, Number(a.max) || 30)), timeout: Math.min(3000, Math.max(300, Number(a.timeout) || 1200)) });
      }
      if (kind === 'find') {
        if (!(await isAdmin())) return { ok: false, error: 'Yönetici yetkisi gerekir', admin: true };
        const subnets = (Array.isArray(a.subnets) ? a.subnets : []).slice(0, 40).map((s) => ({
          base: String(s.base || ''), host: Math.min(254, Math.max(2, Number(s.host) || 237)),
          cands: (Array.isArray(s.cands) ? s.cands : []).map(Number).filter((n) => n >= 1 && n <= 254).slice(0, 64),
        })).filter((s) => /^\d{1,3}\.\d{1,3}\.\d{1,3}\.$/.test(s.base) && IP_RE.test(s.base + '1'));
        if (!subnets.length) return { ok: false, error: 'Taranacak blok seçilmedi' };
        return startJob(id, kind, PS_FIND, { ifIndex: Number(a.ifIndex) || 0, subnets, full: !!a.full });
      }
      if (kind === 'watch') {
        const ranges = (Array.isArray(a.ranges) ? a.ranges : []).slice(0, 4).map((r) => ({ base: String(r.base || ''), from: Math.max(1, Number(r.from) || 1), to: Math.min(254, Number(r.to) || 254) }))
          .filter((r) => /^\d{1,3}\.\d{1,3}\.\d{1,3}\.$/.test(r.base) && r.to >= r.from);
        if (!ranges.length) return { ok: false, error: 'Geçerli bir ağ yok' };
        return startJob(id, kind, PS_WATCH, { ifIndex: Number(a.ifIndex) || 0, ranges, every: Math.min(60, Math.max(4, Number(a.every) || 8)), admin: await isAdmin() });
      }
      if (kind === 'link') return startJob(id, kind, PS_LINK, { ifIndex: Number(a.ifIndex) || 0 });
      if (kind === 'lldp') {
        if (!(await isAdmin())) return { ok: false, error: 'Yönetici yetkisi gerekir', admin: true };
        return startJob(id, kind, PS_LLDP, { dir: tmp(), secs: Math.min(120, Math.max(10, Number(a.secs) || 65)) });
      }
      return { ok: false, error: 'Bilinmeyen iş' };
    },
    stop: (a) => stopJob(String((a && a.id) || '')),
    wake,
    dhcpStart: async (a) => dhcp.start(a || {}, await isAdmin()),
    dhcpStop: () => dhcp.stop(),
    dhcpState: () => ({ running: dhcp.running(), leases: dhcp.leases() }),
    tools,
    launch,
    installTelnet,
    shutdown() {
      for (const id of [...jobs.keys()]) stopJob(id);
      dhcp.stop();
      // Bırakılan geçici IP'leri hemen temizle
      for (const rec of jobs.values()) if (rec.undo && rec.undo.ips.length) once('undo', PS_UNDO, { ...rec.undo, dhcp: !!rec.dhcp }, 15000);
    },
  };
}

module.exports = { create, neighborsFrom, pcapFrames };

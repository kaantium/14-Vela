'use strict';
// Windows ağ işlemleri — PowerShell NetTCPIP / DnsClient cmdlet'leri üzerinden.
// Kullanıcı verisi betiğe metin olarak gömülmez; base64 JSON olarak aktarılır (enjeksiyon riski yok).

const { execFile, spawn } = require('child_process');
const readline = require('readline');
const fs = require('fs');
const os = require('os');
const path = require('path');

const MARK = '@@JSON@@';
const PS_ARGS = ['-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass'];

// Betikler geçici .ps1 dosyasından -File ile çalıştırılır. -EncodedCommand kullanılmaz:
// Windows Defender'ın "karmaşıklaştırılmış betik" kuralı base64 komut satırlarını
// içeriğe göre rastgele engelleyebiliyor (spawn EPERM).
let tmpDir = null;
function writeTempScript(text) {
  if (!tmpDir || !fs.existsSync(tmpDir)) tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vela-'));
  const file = path.join(tmpDir, `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.ps1`);
  // UTF-8 BOM: Windows PowerShell 5.1 BOM'suz dosyayı ANSI okur (Türkçe karakterler bozulur)
  fs.writeFileSync(file, '\uFEFF' + text, 'utf8');
  return file;
}
const removeQuiet = (f) => { try { fs.unlinkSync(f); } catch (_) {} };

function buildScript(body, data) {
  const payload = data === undefined ? '' : Buffer.from(JSON.stringify(data), 'utf8').toString('base64');
  return [
    "$ProgressPreference='SilentlyContinue'",
    "$WarningPreference='SilentlyContinue'",
    "$ErrorActionPreference='Stop'",
    // Modül cmdlet'leri tercih değişkenini devralmaz; hatalar sessizce yutulmasın
    "$PSDefaultParameterValues=@{'*:ErrorAction'='Stop'}",
    '[Console]::OutputEncoding=[System.Text.Encoding]::UTF8',
    '$data=$null',
    payload ? `$data=[System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${payload}')) | ConvertFrom-Json` : '',
    'try {',
    `  $__r = & {\n${body}\n}`,
    `  '${MARK}' + (ConvertTo-Json -InputObject @{ ok=$true; data=$__r } -Depth 10 -Compress)`,
    '} catch {',
    `  '${MARK}' + (ConvertTo-Json -InputObject @{ ok=$false; error=([string]$_.Exception.Message).Trim() } -Compress)`,
    '}'
  ].join('\n');
}

// Tek seferlik süreç: uzun süren işlemler (DHCP yenileme) ve yetki yükseltme için
function runPS(body, data, timeout = 60000) {
  return new Promise((resolve) => {
    let file;
    try { file = writeTempScript(buildScript(body, data)); } catch (e) { return resolve({ ok: false, error: `Geçici betik yazılamadı: ${e.message}` }); }
    try {
      execFile('powershell.exe', [...PS_ARGS, '-File', file],
        { windowsHide: true, timeout, maxBuffer: 20 * 1024 * 1024, encoding: 'utf8' },
        (err, stdout, stderr) => {
          removeQuiet(file);
          const line = String(stdout || '')
            .split(/\r?\n/)
            .map((l) => l.replace(/^\uFEFF/, ''))
            .reverse()
            .find((l) => l.startsWith(MARK));
          if (line) {
            try { return resolve(JSON.parse(line.slice(MARK.length))); } catch (_) { /* aşağıya düş */ }
          }
          let error = 'Bilinmeyen hata';
          if (err && err.killed) error = 'İşlem zaman aşımına uğradı';
          else if (String(stderr || '').trim()) error = String(stderr).trim().split(/\r?\n/)[0];
          else if (err) error = err.message;
          resolve({ ok: false, error });
        });
    } catch (e) {
      removeQuiet(file);
      resolve({ ok: false, error: `PowerShell başlatılamadı: ${e.message}` });
    }
  });
}

// Kalıcı PowerShell işçisi: modüller bir kez yüklenir, okuma sorguları anında döner.
const WORKER = String.raw`
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ProgressPreference = 'SilentlyContinue'
Import-Module NetTCPIP, NetAdapter, DnsClient -ErrorAction SilentlyContinue
$null = Get-NetAdapter -ErrorAction SilentlyContinue
[Console]::Out.WriteLine('@@READY@@')
[Console]::Out.Flush()
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $sp = $line.IndexOf(' ')
  if ($sp -lt 1) { continue }
  $id = $line.Substring(0, $sp)
  $res = $null
  try {
    $code = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($line.Substring($sp + 1)))
    $out = @(& ([scriptblock]::Create($code)))
    $res = @($out | Where-Object { $_ -is [string] -and $_.StartsWith('@@JSON@@') })[-1]
  } catch {}
  if (-not $res) { $res = '@@JSON@@{"ok":false,"error":"Betik hatası"}' }
  [Console]::Out.WriteLine('@@R@@' + $id + ' ' + $res.Substring(8))
  [Console]::Out.Flush()
}
`;

const worker = {
  proc: null,
  seq: 0,
  pending: new Map(),

  start() {
    const file = writeTempScript(WORKER);
    const p = spawn('powershell.exe', [...PS_ARGS, '-File', file], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    // Dosya açıldıktan sonra silinebilir
    setTimeout(() => removeQuiet(file), 5000);
    p.stdout.setEncoding('utf8');
    readline.createInterface({ input: p.stdout }).on('line', (raw) => {
      const line = raw.replace(/^﻿/, '');
      if (!line.startsWith('@@R@@')) return;
      const sp = line.indexOf(' ');
      const id = line.slice(5, sp);
      const job = this.pending.get(id);
      if (!job) return;
      this.pending.delete(id);
      clearTimeout(job.timer);
      try { job.resolve(JSON.parse(line.slice(sp + 1))); } catch (_) { job.resolve({ ok: false, error: 'Geçersiz yanıt' }); }
    });
    p.on('exit', () => {
      if (this.proc === p) this.proc = null;
      for (const job of this.pending.values()) { clearTimeout(job.timer); job.resolve({ ok: false, error: 'PowerShell işçisi kapandı' }); }
      this.pending.clear();
    });
    p.stdin.on('error', () => {});
    this.proc = p;
  },

  run(body, data, timeout = 30000) {
    if (!this.proc) {
      try { this.start(); } catch (e) { return Promise.resolve({ ok: false, error: `PowerShell başlatılamadı: ${e.message}` }); }
    }
    const id = String(++this.seq);
    const b64 = Buffer.from(buildScript(body, data), 'utf8').toString('base64');
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        resolve({ ok: false, error: 'İşlem zaman aşımına uğradı' });
        // Takılmış işçiyi yeniden başlat
        try { this.proc && this.proc.kill(); } catch (_) {}
        this.proc = null;
      }, timeout);
      this.pending.set(id, { resolve, timer });
      this.proc.stdin.write(`${id} ${b64}\n`);
    });
  },

  stop() { try { this.proc && this.proc.kill(); } catch (_) {} this.proc = null; },
};

// ---------------------------------------------------------------- doğrulama
const IP_RE = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const HOST_RE = /^[a-zA-Z0-9.\-:]{1,253}$/;
const isIP = (s) => typeof s === 'string' && IP_RE.test(s);

function cleanCfg(c) {
  if (!c || typeof c !== 'object') throw new Error('Geçersiz yapılandırma');
  const ifIndex = Number(c.ifIndex);
  if (!Number.isInteger(ifIndex) || ifIndex <= 0) throw new Error('Geçersiz bağdaştırıcı');
  const mode = c.mode === 'static' ? 'static' : 'dhcp';
  const ips = mode === 'static' ? (Array.isArray(c.ips) ? c.ips : []).map((x) => ({ ip: String(x.ip), prefix: Number(x.prefix) })) : [];
  if (mode === 'static') {
    if (!ips.length || ips.length > 32) throw new Error('IP adresi listesi geçersiz');
    for (const x of ips) {
      if (!isIP(x.ip)) throw new Error(`Geçersiz IP: ${x.ip}`);
      if (!Number.isInteger(x.prefix) || x.prefix < 1 || x.prefix > 32) throw new Error(`Geçersiz alt ağ: /${x.prefix}`);
    }
  }
  const gateway = mode === 'static' && c.gateway ? String(c.gateway) : '';
  if (gateway && !isIP(gateway)) throw new Error('Geçersiz ağ geçidi');
  const metric = mode === 'static' && /^\d{1,4}$/.test(String(c.metric || '')) ? String(c.metric) : '';
  const dnsMode = c.dnsMode === 'manual' ? 'manual' : 'auto';
  const dns = dnsMode === 'manual' ? (Array.isArray(c.dns) ? c.dns : []).filter(Boolean).map(String).slice(0, 6) : [];
  for (const d of dns) if (!isIP(d)) throw new Error(`Geçersiz DNS: ${d}`);
  return { ifIndex, mode, ips, gateway, metric, dnsMode, dns };
}

// ---------------------------------------------------------------- betikler
const PS_LIST = String.raw`
$wl = @{}
try {
  $cur = $null
  foreach ($ln in @(& netsh.exe wlan show interfaces 2>$null)) {
    if ($ln -match '^\s*(Name|Ad\S*)\s*:\s*(.+?)\s*$') { $cur = $Matches[2] }
    elseif ($cur -and $ln -match '^\s*SSID\s*:\s*(.+?)\s*$') { $wl[$cur] = $Matches[1] }
  }
} catch {}
function Group-ByIf($items) {
  $h = @{}
  foreach ($x in @($items)) { if ($null -eq $x) { continue }; $k = [int]$x.InterfaceIndex; if (-not $h.ContainsKey($k)) { $h[$k] = New-Object System.Collections.ArrayList }; [void]$h[$k].Add($x) }
  return $h
}
$allIf  = Group-ByIf (Get-NetIPInterface -AddressFamily IPv4 -ErrorAction SilentlyContinue)
$allIp  = Group-ByIf (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue)
$allRt  = Group-ByIf (Get-NetRoute -AddressFamily IPv4 -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue)
$allDns = Group-ByIf (Get-DnsClientServerAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue)
$pIp = $null; $pRt = $null
$list = foreach ($a in @(Get-NetAdapter -ErrorAction SilentlyContinue | Sort-Object ifIndex)) {
  $i = [int]$a.ifIndex
  $ipif = $(if ($allIf.ContainsKey($i)) { $allIf[$i][0] } else { $null })
  $ips = @($(if ($allIp.ContainsKey($i)) { $allIp[$i] }))
  $routes = @($(if ($allRt.ContainsKey($i)) { $allRt[$i] }))
  if ($ips.Count -eq 0 -or $routes.Count -eq 0) {
    # Bağlantısı olmayan bağdaştırıcıların statik ayarları yalnızca kalıcı depoda görünür
    if ($null -eq $pIp) { $pIp = Group-ByIf (Get-NetIPAddress -AddressFamily IPv4 -PolicyStore PersistentStore -ErrorAction SilentlyContinue); $pRt = Group-ByIf (Get-NetRoute -AddressFamily IPv4 -DestinationPrefix '0.0.0.0/0' -PolicyStore PersistentStore -ErrorAction SilentlyContinue) }
    if ($ips.Count -eq 0 -and $pIp.ContainsKey($i)) { $ips = @($pIp[$i]) }
    if ($routes.Count -eq 0 -and $pRt.ContainsKey($i)) { $routes = @($pRt[$i]) }
  }
  $dns = @()
  if ($allDns.ContainsKey($i) -and $allDns[$i][0].ServerAddresses) { $dns = @($allDns[$i][0].ServerAddresses) }
  $staticDns = $false
  try {
    $ns = (Get-ItemProperty -Path ('HKLM:\SYSTEM\CurrentControlSet\Services\Tcpip\Parameters\Interfaces\' + $a.InterfaceGuid) -Name NameServer -ErrorAction Stop).NameServer
    if ($ns) { $staticDns = $true }
  } catch {}
  [pscustomobject]@{
    ifIndex   = [int]$i
    name      = [string]$a.Name
    desc      = [string]$a.InterfaceDescription
    status    = [string]$a.Status
    mac       = [string]$a.MacAddress
    speed     = [string]$a.LinkSpeed
    media     = [string]$a.PhysicalMediaType
    hardware  = [bool]$a.HardwareInterface
    ipv4      = [bool]$ipif
    dhcp      = [bool]($ipif -and [string]$ipif.Dhcp -eq 'Enabled')
    mtu       = $(if ($ipif) { [int]$ipif.NlMtu } else { 0 })
    ifMetric  = $(if ($ipif) { [int]$ipif.InterfaceMetric } else { 0 })
    autoMetric = $(if ($ipif) { [string]$ipif.AutomaticMetric -eq 'Enabled' } else { $true })
    ssid      = [string]$wl[$a.Name]
    ips       = @($ips | ForEach-Object { [pscustomobject]@{ ip = [string]$_.IPAddress; prefix = [int]$_.PrefixLength; origin = [string]$_.PrefixOrigin } })
    gateways  = @($routes | ForEach-Object { [pscustomobject]@{ gw = [string]$_.NextHop; metric = [int]$_.RouteMetric } })
    dns       = $dns
    staticDns = $staticDns
  }
}
[pscustomobject]@{ adapters = @($list) }
`;

const PS_APPLY = String.raw`
$i = [int]$data.ifIndex
$ad = Get-NetAdapter -InterfaceIndex $i
$ipif = Get-NetIPInterface -InterfaceIndex $i -AddressFamily IPv4
function Clear-V4 {
  foreach ($st in 'ActiveStore','PersistentStore') {
    Get-NetRoute -InterfaceIndex $i -AddressFamily IPv4 -PolicyStore $st -ErrorAction SilentlyContinue |
      Where-Object { $_.DestinationPrefix -eq '0.0.0.0/0' } |
      Remove-NetRoute -Confirm:$false -ErrorAction SilentlyContinue
    Get-NetIPAddress -InterfaceIndex $i -AddressFamily IPv4 -PolicyStore $st -ErrorAction SilentlyContinue |
      Remove-NetIPAddress -Confirm:$false -ErrorAction SilentlyContinue
  }
}
$renew = $false
if ($data.mode -eq 'dhcp') {
  if ([string]$ipif.Dhcp -ne 'Enabled') {
    Clear-V4
    Set-NetIPInterface -InterfaceIndex $i -AddressFamily IPv4 -Dhcp Enabled -ErrorAction Stop
    $renew = $true
  }
} else {
  if ([string]$ipif.Dhcp -eq 'Enabled') { Set-NetIPInterface -InterfaceIndex $i -AddressFamily IPv4 -Dhcp Disabled -ErrorAction Stop }
  Clear-V4
  foreach ($x in @($data.ips)) {
    New-NetIPAddress -InterfaceIndex $i -AddressFamily IPv4 -IPAddress ([string]$x.ip) -PrefixLength ([byte]$x.prefix) -ErrorAction Stop | Out-Null
  }
  if ($data.gateway) {
    $rp = @{ InterfaceIndex = $i; DestinationPrefix = '0.0.0.0/0'; NextHop = [string]$data.gateway; AddressFamily = 'IPv4' }
    if ([string]$data.metric -match '^\d+$') { $rp.RouteMetric = [int]$data.metric }
    New-NetRoute @rp -ErrorAction Stop | Out-Null
  }
}
if ($data.dnsMode -eq 'manual' -and @($data.dns).Count -gt 0) {
  Set-DnsClientServerAddress -InterfaceIndex $i -ServerAddresses @($data.dns | ForEach-Object { [string]$_ }) -ErrorAction Stop
} else {
  Set-DnsClientServerAddress -InterfaceIndex $i -ResetServerAddresses -ErrorAction Stop
}
if ($renew -and [string]$ad.Status -eq 'Up') {
  Start-Process -FilePath ipconfig.exe -ArgumentList '/renew', ('"' + $ad.Name + '"') -WindowStyle Hidden
}
[pscustomobject]@{ applied = $true }
`;

const PS_DIAG = String.raw`
$timeout = [int]$data.timeout
$jobs = @(foreach ($t in @($data.targets)) {
  $p = New-Object System.Net.NetworkInformation.Ping
  [pscustomobject]@{ key = [string]$t.key; host = [string]$t.host; task = $p.SendPingAsync([string]$t.host, $timeout) }
})
$res = @(foreach ($j in $jobs) {
  try {
    $r = $j.task.GetAwaiter().GetResult()
    # İlk paket (ARP / Wi-Fi güç tasarrufu) sık düşer: bir kez daha dene
    if ([string]$r.Status -ne 'Success') { $r = (New-Object System.Net.NetworkInformation.Ping).Send($j.host, $timeout) }
    [pscustomobject]@{ key = $j.key; host = $j.host; ok = ([string]$r.Status -eq 'Success'); ms = [int]$r.RoundtripTime; status = [string]$r.Status }
  } catch {
    [pscustomobject]@{ key = $j.key; host = $j.host; ok = $false; ms = 0; status = 'Error' }
  }
})
$dns = $null
if ($data.dnsHost) {
  $sw = [Diagnostics.Stopwatch]::StartNew()
  try {
    $addr = [System.Net.Dns]::GetHostAddresses([string]$data.dnsHost) | Where-Object { [string]$_.AddressFamily -eq 'InterNetwork' } | Select-Object -First 1
    $dns = [pscustomobject]@{ ok = [bool]$addr; ms = [int]$sw.ElapsedMilliseconds; addr = [string]$addr }
  } catch {
    $dns = [pscustomobject]@{ ok = $false; ms = [int]$sw.ElapsedMilliseconds; addr = '' }
  }
}
[pscustomobject]@{ pings = $res; dns = $dns }
`;

const PS_CONFLICT = String.raw`
$local = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | ForEach-Object { [string]$_.IPAddress })
$list = @(@($data.ips) | Where-Object { $local -notcontains [string]$_ })
$tasks = @(foreach ($ip in $list) {
  [pscustomobject]@{ ip = [string]$ip; t = (New-Object System.Net.NetworkInformation.Ping).SendPingAsync([string]$ip, 900) }
})
$hits = @(foreach ($x in $tasks) {
  try {
    $r = $x.t.GetAwaiter().GetResult()
    if ([string]$r.Status -eq 'Success') {
      $mac = (Get-NetNeighbor -IPAddress $x.ip -ErrorAction SilentlyContinue | Select-Object -First 1).LinkLayerAddress
      [pscustomobject]@{ ip = $x.ip; ms = [int]$r.RoundtripTime; mac = [string]$mac }
    }
  } catch {}
})
[pscustomobject]@{ checked = $list.Count; hits = $hits }
`;

const PS_PING = String.raw`
$p = New-Object System.Net.NetworkInformation.Ping
$n = [int]$data.count
$out = @(for ($k = 1; $k -le $n; $k++) {
  try {
    $r = $p.Send([string]$data.host, 1500)
    [pscustomobject]@{ seq = $k; ok = ([string]$r.Status -eq 'Success'); ms = [int]$r.RoundtripTime; status = [string]$r.Status; addr = [string]$r.Address }
  } catch {
    [pscustomobject]@{ seq = $k; ok = $false; ms = 0; status = 'Unresolved'; addr = '' }
  }
  if ($k -lt $n) { Start-Sleep -Milliseconds 300 }
})
[pscustomobject]@{ results = $out }
`;

const PS_TOOL = String.raw`
switch ([string]$data.action) {
  'flushdns' { Clear-DnsClientCache -ErrorAction Stop }
  'renew' {
    $a = Get-NetAdapter -InterfaceIndex ([int]$data.ifIndex)
    & ipconfig.exe /release $a.Name | Out-Null
    & ipconfig.exe /renew $a.Name | Out-Null
  }
  'disable' { Get-NetAdapter -InterfaceIndex ([int]$data.ifIndex) | Disable-NetAdapter -Confirm:$false -ErrorAction Stop }
  'enable'  { Get-NetAdapter -InterfaceIndex ([int]$data.ifIndex) | Enable-NetAdapter -Confirm:$false -ErrorAction Stop }
  default { throw 'Bilinmeyen işlem' }
}
[pscustomobject]@{ done = $true }
`;

const PS_ELEVATE = String.raw`
$p = @{ FilePath = [string]$data.exe; Verb = 'RunAs'; WorkingDirectory = [string]$data.cwd }
$al = @(@($data.args) | Where-Object { $_ } | ForEach-Object { '"' + [string]$_ + '"' })
if ($al.Count -gt 0) { $p.ArgumentList = $al }
Start-Process @p
[pscustomobject]@{ started = $true }
`;

const PS_SCAN = String.raw`
$base = [string]$data.base
$tasks = @(for ($k = [int]$data.from; $k -le [int]$data.to; $k++) {
  $ip = $base + $k
  [pscustomobject]@{ ip = $ip; t = (New-Object System.Net.NetworkInformation.Ping).SendPingAsync($ip, 800) }
})
$alive = @{}
foreach ($x in $tasks) {
  try { $r = $x.t.GetAwaiter().GetResult(); if ([string]$r.Status -eq 'Success') { $alive[$x.ip] = [int]$r.RoundtripTime } } catch {}
}
# Ping'e yanıt vermeyen (ör. telefonlar) ama ARP tablosunda görünen cihazlar
$nb = @{}
foreach ($n in @(Get-NetNeighbor -AddressFamily IPv4 -InterfaceIndex ([int]$data.ifIndex) -ErrorAction SilentlyContinue)) {
  $mac = [string]$n.LinkLayerAddress
  if ([string]$n.State -in @('Reachable','Stale','Delay','Probe') -and $mac -and $mac -ne '00-00-00-00-00-00' -and $mac -ne 'FF-FF-FF-FF-FF-FF') { $nb[[string]$n.IPAddress] = $mac }
}
# İlk dalgada yanıt vermeyenlere (Wi-Fi güç tasarrufu vb.) bir şans daha
$retry = @(foreach ($ip in @($nb.Keys)) { if (-not $alive.ContainsKey($ip) -and $ip.StartsWith($base)) { [pscustomobject]@{ ip = $ip; t = (New-Object System.Net.NetworkInformation.Ping).SendPingAsync($ip, 1000) } } })
foreach ($x in $retry) {
  try { $r = $x.t.GetAwaiter().GetResult(); if ([string]$r.Status -eq 'Success') { $alive[$x.ip] = [int]$r.RoundtripTime } } catch {}
}
$ips = @(@($alive.Keys) + @($nb.Keys) | Where-Object { $_.StartsWith($base) } | Select-Object -Unique)
$dn = @(foreach ($ip in $ips) { [pscustomobject]@{ ip = $ip; t = [System.Net.Dns]::GetHostEntryAsync($ip) } })
$names = @{}
$deadline = [DateTime]::Now.AddMilliseconds(2500)
foreach ($x in $dn) {
  $left = [int]($deadline - [DateTime]::Now).TotalMilliseconds
  if ($left -lt 1) { $left = 1 }
  try { if ($x.t.Wait($left)) { $h = [string]$x.t.Result.HostName; if ($h -and $h -ne $x.ip) { $names[$x.ip] = $h } } } catch {}
}
$devices = @(foreach ($ip in $ips) {
  [pscustomobject]@{ ip = $ip; ms = $(if ($alive.ContainsKey($ip)) { $alive[$ip] } else { -1 }); mac = [string]$nb[$ip]; name = [string]$names[$ip] }
})
[pscustomobject]@{ devices = $devices }
`;

const PS_TASK = String.raw`
$name = 'Vela'
$user = "$env:USERDOMAIN\$env:USERNAME"
# Eski adla (IP Pilot) kurulmuş açılış görevini temizle
Unregister-ScheduledTask -TaskName 'IP Pilot' -Confirm:$false -ErrorAction SilentlyContinue
switch ([string]$data.action) {
  'enable' {
    $a = New-ScheduledTaskAction -Execute ([string]$data.exe) -Argument ([string]$data.args)
    $t = New-ScheduledTaskTrigger -AtLogOn -User $user
    $p = New-ScheduledTaskPrincipal -UserId $user -RunLevel Highest -LogonType Interactive
    $s = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero)
    Register-ScheduledTask -TaskName $name -Action $a -Trigger $t -Principal $p -Settings $s -Force | Out-Null
  }
  'disable' { Unregister-ScheduledTask -TaskName $name -Confirm:$false -ErrorAction SilentlyContinue }
}
[pscustomobject]@{ enabled = [bool](Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) }
`;

// Hangi uygulama internete bağlı? Kurulu TCP bağlantıları süreçlere göre gruplanır
const PS_CONNS = String.raw`
$c = @(Get-NetTCPConnection -State Established -ErrorAction SilentlyContinue | Where-Object { $_.RemoteAddress -notmatch '^(127\.|::1$|0\.0\.0\.0$|::$|fe80:)' -and $_.RemoteAddress -ne $_.LocalAddress })
$procs = @{}
Get-Process -ErrorAction SilentlyContinue | ForEach-Object { $procs[[int]$_.Id] = $_ }
# Hizmet listesi pahalı: kalıcı işçide 2 dakika önbellekte tutulur
if (-not $global:VelaSvcT -or ((Get-Date) - $global:VelaSvcT).TotalSeconds -gt 120) {
  $global:VelaSvc = @{}
  Get-CimInstance Win32_Service -Filter "State='Running'" -ErrorAction SilentlyContinue | ForEach-Object { if ($_.ProcessId) { if (-not $global:VelaSvc[[int]$_.ProcessId]) { $global:VelaSvc[[int]$_.ProcessId] = @() }; $global:VelaSvc[[int]$_.ProcessId] += [string]$_.DisplayName } }
  $global:VelaSvcT = Get-Date
}
$svc = $global:VelaSvc
$out = foreach ($g in ($c | Group-Object OwningProcess)) {
  $procId = [int]$g.Name
  $p = $procs[$procId]
  $path = ''; $desc = ''; $company = ''
  if ($p) { try { $path = [string]$p.Path } catch {} }
  if ($path) { try { $vi = [System.Diagnostics.FileVersionInfo]::GetVersionInfo($path); $desc = [string]$vi.FileDescription; $company = [string]$vi.CompanyName } catch {} }
  $list = @($g.Group | Select-Object -First 40 | ForEach-Object { [pscustomobject]@{ ip = [string]$_.RemoteAddress; port = [int]$_.RemotePort; lport = [int]$_.LocalPort } })
  [pscustomobject]@{ pid = $procId; name = $(if ($p) { [string]$p.ProcessName } elseif ($procId -eq 4) { 'System' } else { '' }); path = $path; desc = $desc; company = $company; services = @($svc[$procId] | Select-Object -First 4); count = $g.Count; conns = $list }
}
[pscustomobject]@{ apps = @($out); total = $c.Count }
`;

// Ağ profili (Özel = paylaşım açık / Ortak = paylaşım kapalı)
const PS_NETCAT = String.raw`
if ([string]$data.action -eq 'set') {
  Set-NetConnectionProfile -InterfaceIndex ([int]$data.ifIndex) -NetworkCategory ([string]$data.category) -ErrorAction Stop
}
@(Get-NetConnectionProfile -ErrorAction SilentlyContinue | ForEach-Object { [pscustomobject]@{ ifIndex = [int]$_.InterfaceIndex; alias = [string]$_.InterfaceAlias; name = [string]$_.Name; category = [string]$_.NetworkCategory } })
`;

// Wi-Fi taraması başlat (wlanapi): netsh yalnızca son tarama sonuçlarını gösterir
const PS_WLANSCAN = String.raw`
if (-not ('VelaWlan' -as [type])) {
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class VelaWlan {
  [DllImport("wlanapi.dll")] static extern uint WlanOpenHandle(uint v, IntPtr r, out uint nv, out IntPtr h);
  [DllImport("wlanapi.dll")] static extern uint WlanEnumInterfaces(IntPtr h, IntPtr r, out IntPtr list);
  [DllImport("wlanapi.dll")] static extern uint WlanScan(IntPtr h, ref Guid g, IntPtr ssid, IntPtr ie, IntPtr r);
  [DllImport("wlanapi.dll")] static extern void WlanFreeMemory(IntPtr p);
  [DllImport("wlanapi.dll")] static extern uint WlanCloseHandle(IntPtr h, IntPtr r);
  public static int Scan() {
    uint nv; IntPtr h; if (WlanOpenHandle(2, IntPtr.Zero, out nv, out h) != 0) return -1;
    IntPtr list; if (WlanEnumInterfaces(h, IntPtr.Zero, out list) != 0) { WlanCloseHandle(h, IntPtr.Zero); return -1; }
    int n = Marshal.ReadInt32(list); int ok = 0;
    for (int i = 0; i < n; i++) { IntPtr p = new IntPtr(list.ToInt64() + 8 + i * 532); Guid g = (Guid)Marshal.PtrToStructure(p, typeof(Guid)); if (WlanScan(h, ref g, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero) == 0) ok++; }
    WlanFreeMemory(list); WlanCloseHandle(h, IntPtr.Zero); return ok; }
}
'@
}
[pscustomobject]@{ scanned = [VelaWlan]::Scan() }
`;

// Wi-Fi yayınlarının ham bilgileri (IE): WPS, RSN (WPA2/WPA3, PMF) güvenlik kontrolü için
const PS_BSS = String.raw`
if (-not ('VelaBss' -as [type])) {
Add-Type -TypeDefinition @'
using System; using System.Text; using System.Runtime.InteropServices;
public static class VelaBss {
  [DllImport("wlanapi.dll")] static extern uint WlanOpenHandle(uint v, IntPtr r, out uint nv, out IntPtr h);
  [DllImport("wlanapi.dll")] static extern uint WlanEnumInterfaces(IntPtr h, IntPtr r, out IntPtr list);
  [DllImport("wlanapi.dll")] static extern uint WlanGetNetworkBssList(IntPtr h, ref Guid g, IntPtr ssid, int t, bool sec, IntPtr r, out IntPtr list);
  [DllImport("wlanapi.dll")] static extern void WlanFreeMemory(IntPtr p);
  [DllImport("wlanapi.dll")] static extern uint WlanCloseHandle(IntPtr h, IntPtr r);
  public static string Get() {
    StringBuilder sb = new StringBuilder("[");
    uint nv; IntPtr h; if (WlanOpenHandle(2, IntPtr.Zero, out nv, out h) != 0) return "[]";
    IntPtr il; if (WlanEnumInterfaces(h, IntPtr.Zero, out il) != 0) { WlanCloseHandle(h, IntPtr.Zero); return "[]"; }
    int n = Marshal.ReadInt32(il); bool first = true;
    for (int i = 0; i < n; i++) {
      Guid g = (Guid)Marshal.PtrToStructure(new IntPtr(il.ToInt64() + 8 + i * 532), typeof(Guid));
      IntPtr bl; if (WlanGetNetworkBssList(h, ref g, IntPtr.Zero, 3, false, IntPtr.Zero, out bl) != 0) continue;
      int cnt = Marshal.ReadInt32(bl, 4);
      for (int k = 0; k < cnt; k++) {
        long e = bl.ToInt64() + 8 + (long)k * 360;
        int sl = Math.Min(32, Marshal.ReadInt32(new IntPtr(e)));
        byte[] ssid = new byte[sl]; Marshal.Copy(new IntPtr(e + 4), ssid, 0, sl);
        byte[] mac = new byte[6]; Marshal.Copy(new IntPtr(e + 40), mac, 0, 6);
        int rssi = Marshal.ReadInt32(new IntPtr(e + 56));
        int freq = Marshal.ReadInt32(new IntPtr(e + 92));
        int io = Marshal.ReadInt32(new IntPtr(e + 352)); int isz = Marshal.ReadInt32(new IntPtr(e + 356));
        byte[] ie = new byte[Math.Max(0, Math.Min(isz, 4096))]; if (ie.Length > 0) Marshal.Copy(new IntPtr(e + io), ie, 0, ie.Length);
        if (!first) sb.Append(","); first = false;
        sb.Append("{\"ssid\":\"" + Convert.ToBase64String(ssid) + "\",\"bssid\":\"" + BitConverter.ToString(mac).Replace("-", ":").ToLower() + "\",\"rssi\":" + rssi + ",\"freq\":" + freq + ",\"ie\":\"" + Convert.ToBase64String(ie) + "\"}");
      }
      WlanFreeMemory(bl);
    }
    WlanFreeMemory(il); WlanCloseHandle(h, IntPtr.Zero);
    return sb.Append("]").ToString();
  }
}
'@
}
[pscustomobject]@{ list = [VelaBss]::Get() }
`;

// ARP tablosu (aradaki adam / ARP sahteciliği kontrolü)
const PS_NEIGH = String.raw`
@(Get-NetNeighbor -AddressFamily IPv4 -InterfaceIndex ([int]$data.ifIndex) -ErrorAction SilentlyContinue |
  Where-Object { $_.State -in 'Reachable','Stale','Permanent','Delay','Probe' -and $_.LinkLayerAddress -and $_.LinkLayerAddress -ne '00-00-00-00-00-00' } |
  ForEach-Object { [pscustomobject]@{ ip = [string]$_.IPAddress; mac = ([string]$_.LinkLayerAddress).ToLower().Replace('-', ':'); state = [string]$_.State } })
`;

// UPnP yönlendirmeleri Windows'un kendi SSDP hizmetiyle (Node ile bulunamazsa yedek yol)
const PS_NATUPNP = String.raw`
$n = New-Object -ComObject HNetCfg.NATUPnP
$c = $n.StaticPortMappingCollection
if ($null -eq $c) { [pscustomobject]@{ found = $false; maps = @() } }
else {
  $m = @(foreach ($x in $c) { [pscustomobject]@{ ext = [int]$x.ExternalPort; proto = [string]$x.Protocol; port = [int]$x.InternalPort; client = [string]$x.InternalClient; enabled = [bool]$x.Enabled; desc = [string]$x.Description } })
  [pscustomobject]@{ found = $true; maps = $m }
}
`;

// IPv6 durumu (bir bağdaştırıcı için)
const PS_V6 = String.raw`
$i = [int]$data.ifIndex
$a = Get-NetAdapter -InterfaceIndex $i
$bd = Get-NetAdapterBinding -Name $a.Name -ComponentID ms_tcpip6 -ErrorAction SilentlyContinue
$addrs = @(Get-NetIPAddress -InterfaceIndex $i -AddressFamily IPv6 -ErrorAction SilentlyContinue | ForEach-Object {
  [pscustomobject]@{ ip = [string]$_.IPAddress; prefix = [int]$_.PrefixLength; origin = [string]$_.PrefixOrigin; suffix = [string]$_.SuffixOrigin; state = [string]$_.AddressState }
})
$gw = @(Get-NetRoute -InterfaceIndex $i -AddressFamily IPv6 -DestinationPrefix '::/0' -ErrorAction SilentlyContinue | ForEach-Object { [string]$_.NextHop })
$dns = @(Get-DnsClientServerAddress -InterfaceIndex $i -AddressFamily IPv6 -ErrorAction SilentlyContinue | ForEach-Object { $_.ServerAddresses } | Where-Object { $_ -and $_ -notmatch '^fec0:' })
[pscustomobject]@{ enabled = [bool]($bd -and $bd.Enabled); addrs = $addrs; gw = $gw; dns = @($dns | ForEach-Object { [string]$_ }) }
`;

const PS_V6SET = String.raw`
$a = Get-NetAdapter -InterfaceIndex ([int]$data.ifIndex)
if ($data.on) { Enable-NetAdapterBinding -Name $a.Name -ComponentID ms_tcpip6 -ErrorAction Stop }
else { Disable-NetAdapterBinding -Name $a.Name -ComponentID ms_tcpip6 -ErrorAction Stop }
[pscustomobject]@{ done = $true }
`;

// Ağ önceliği: bağdaştırıcı ölçümü (küçük sayı = önce kullanılır). 0 = Windows'un otomatik ölçümü
const PS_METRIC = String.raw`
foreach ($x in @($data.list)) {
  $i = [int]$x.ifIndex
  foreach ($fam in 'IPv4','IPv6') {
    if ([int]$x.metric -gt 0) { Set-NetIPInterface -InterfaceIndex $i -AddressFamily $fam -InterfaceMetric ([int]$x.metric) -ErrorAction SilentlyContinue }
    else { Set-NetIPInterface -InterfaceIndex $i -AddressFamily $fam -AutomaticMetric Enabled -ErrorAction SilentlyContinue }
  }
}
[pscustomobject]@{ done = $true }
`;

// Kayıtlı ağların en son ne zaman kullanıldığı (Windows ağ listesi kayıtları)
const PS_NETLAST = String.raw`
function To-Ms($b) {
  if (-not $b -or $b.Length -lt 16) { return 0 }
  try {
    $dt = [DateTime]::new([int][BitConverter]::ToUInt16($b,0), [int][BitConverter]::ToUInt16($b,2), [int][BitConverter]::ToUInt16($b,6), [int][BitConverter]::ToUInt16($b,8), [int][BitConverter]::ToUInt16($b,10), [int][BitConverter]::ToUInt16($b,12), [DateTimeKind]::Local)
    return ([DateTimeOffset]$dt).ToUnixTimeMilliseconds()
  } catch { return 0 }
}
$reg = @(Get-ChildItem 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\NetworkList\Profiles' -ErrorAction SilentlyContinue | ForEach-Object {
  $p = Get-ItemProperty -Path $_.PSPath -ErrorAction SilentlyContinue
  if ($p) { [pscustomobject]@{ name = [string]$p.ProfileName; desc = [string]$p.Description; last = (To-Ms $p.DateLastConnected); created = (To-Ms $p.DateCreated) } }
})
# Wi-Fi bağlantı günlüğü (8001 = bağlandı): kayıt defteri okunamazsa da son kullanımı verir
$ev = @{}
try {
  foreach ($e in @(Get-WinEvent -LogName 'Microsoft-Windows-WLAN-AutoConfig/Operational' -FilterXPath '*[System[EventID=8001]]' -MaxEvents 3000 -ErrorAction Stop)) {
    $x = [xml]$e.ToXml()
    $n = [string](@($x.Event.EventData.Data | Where-Object { $_.Name -eq 'ProfileName' })[0].'#text')
    $ms = ([DateTimeOffset]$e.TimeCreated).ToUnixTimeMilliseconds()
    if ($n -and (-not $ev.ContainsKey($n) -or $ev[$n] -lt $ms)) { $ev[$n] = $ms }
  }
} catch {}
$oldest = 0
try { $o = Get-WinEvent -LogName 'Microsoft-Windows-WLAN-AutoConfig/Operational' -Oldest -MaxEvents 1 -ErrorAction Stop; $oldest = ([DateTimeOffset]$o.TimeCreated).ToUnixTimeMilliseconds() } catch {}
[pscustomobject]@{ reg = $reg; events = @($ev.Keys | ForEach-Object { [pscustomobject]@{ name = [string]$_; last = [long]$ev[$_] } }); logFrom = [long]$oldest }
`;

// ---------------------------------------------------------------- API
// "net session" yalnızca yönetici yetkisiyle başarılı olur — PowerShell'den çok daha hızlı
function isAdmin() {
  return new Promise((resolve) => {
    execFile('net.exe', ['session'], { windowsHide: true, timeout: 8000 }, (err) => resolve(!err));
  });
}

const list = () => worker.run(PS_LIST, undefined, 45000);

async function apply(cfg) {
  let c;
  try { c = cleanCfg(cfg); } catch (e) { return { ok: false, error: e.message }; }
  return worker.run(PS_APPLY, c, 90000);
}

function diag(a) {
  const targets = (Array.isArray(a && a.targets) ? a.targets : [])
    .filter((t) => t && HOST_RE.test(String(t.host)))
    .slice(0, 6)
    .map((t) => ({ key: String(t.key), host: String(t.host) }));
  const dnsHost = a && HOST_RE.test(String(a.dnsHost || '')) ? String(a.dnsHost) : '';
  const timeout = Math.min(Math.max(Number(a && a.timeout) || 1200, 200), 4000);
  return worker.run(PS_DIAG, { targets, dnsHost, timeout }, 20000);
}

function conflict(ips) {
  const clean = (Array.isArray(ips) ? ips : []).filter(isIP).slice(0, 32);
  return worker.run(PS_CONFLICT, { ips: clean }, 20000);
}

function ping(a) {
  const host = String((a && a.host) || '').trim();
  if (!HOST_RE.test(host)) return Promise.resolve({ ok: false, error: 'Geçersiz adres' });
  const count = Math.min(Math.max(Number(a.count) || 4, 1), 10);
  return worker.run(PS_PING, { host, count }, 30000);
}

function tool(a) {
  const action = String((a && a.action) || '');
  if (!['flushdns', 'renew', 'disable', 'enable'].includes(action)) return Promise.resolve({ ok: false, error: 'Bilinmeyen işlem' });
  const ifIndex = Number(a.ifIndex) || 0;
  return runPS(PS_TOOL, { action, ifIndex }, action === 'renew' ? 90000 : 30000);
}

const elevate = (exe, args, cwd) => runPS(PS_ELEVATE, { exe, args, cwd }, 60000);


function scan(a) {
  const m = String((a && a.base) || '').match(/^(\d{1,3}\.\d{1,3}\.\d{1,3}\.)$/);
  const from = Number(a && a.from), to = Number(a && a.to);
  if (!m || !Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to > 254 || from > to) return Promise.resolve({ ok: false, error: 'Geçersiz aralık' });
  return worker.run(PS_SCAN, { base: m[1], from, to, ifIndex: Number(a.ifIndex) || 0 }, 30000);
}

// Windows açılışında (yönetici yetkisiyle, UAC sormadan) başlatma: Görev Zamanlayıcı
function startupTask(action, exe, args) {
  if (!['status', 'enable', 'disable'].includes(action)) return Promise.resolve({ ok: false, error: 'Geçersiz işlem' });
  if (action === 'status') {
    // schtasks anında yanıt verir; ScheduledTasks modülünü yüklemek saniyeler sürer
    return new Promise((resolve) => {
      try {
        execFile('schtasks.exe', ['/Query', '/TN', 'Vela'], { windowsHide: true, timeout: 8000 }, (err) => resolve({ ok: true, data: { enabled: !err } }));
      } catch (e) { resolve({ ok: false, error: e.message }); }
    });
  }
  return worker.run(PS_TASK, { action, exe: String(exe || ''), args: String(args || '') }, 30000);
}

// Eski adla (IP Pilot) açılış görevi kurulu mu?
function legacyStartupTask() {
  return new Promise((resolve) => {
    try { execFile('schtasks.exe', ['/Query', '/TN', 'IP Pilot'], { windowsHide: true, timeout: 8000 }, (err) => resolve(!err)); } catch (_) { resolve(false); }
  });
}

const warmup = () => { if (!worker.proc) worker.start(); };
const shutdown = () => {
  worker.stop();
  if (tmpDir) { try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (_) {} }
};

const conns = () => worker.run(PS_CONNS, undefined, 30000);
function netCategory(a = {}) {
  if (a.action === 'set') {
    const cat = a.category === 'Private' ? 'Private' : 'Public';
    return worker.run(PS_NETCAT, { action: 'set', ifIndex: Number(a.ifIndex) || 0, category: cat }, 20000);
  }
  return worker.run(PS_NETCAT, { action: 'get' }, 20000);
}
const wlanScan = () => worker.run(PS_WLANSCAN, undefined, 20000);

const bssList = () => worker.run(PS_BSS, undefined, 30000);
const neighbors = (ifIndex) => worker.run(PS_NEIGH, { ifIndex: Number(ifIndex) || 0 }, 15000);
const natUpnp = () => runPS(PS_NATUPNP, undefined, 25000);
const v6Info = (ifIndex) => worker.run(PS_V6, { ifIndex: Number(ifIndex) || 0 }, 15000);
const v6Set = (ifIndex, on) => worker.run(PS_V6SET, { ifIndex: Number(ifIndex) || 0, on: !!on }, 30000);
function setMetrics(list) {
  const clean = (Array.isArray(list) ? list : []).slice(0, 32).map((x) => ({ ifIndex: Number(x.ifIndex) || 0, metric: Math.min(9999, Math.max(0, Number(x.metric) || 0)) })).filter((x) => x.ifIndex > 0);
  if (!clean.length) return Promise.resolve({ ok: false, error: 'Liste boş' });
  return worker.run(PS_METRIC, { list: clean }, 30000);
}
const netLast = () => runPS(PS_NETLAST, undefined, 45000); // olay günlüğü yavaş: işçiyi meşgul etmesin

module.exports = { warmup, shutdown, isAdmin, list, apply, diag, conflict, ping, tool, elevate, scan, startupTask, legacyStartupTask, conns, netCategory, wlanScan, bssList, neighbors, natUpnp, v6Info, v6Set, setMetrics, netLast };

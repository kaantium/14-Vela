'use strict';
// Vela içindeki terminal: Windows ConPTY üzerinden gerçek PowerShell / Komut İstemi / SSH / Telnet oturumları.

const fs = require('fs');
const path = require('path');
const os = require('os');

let pty = null;
const loadPty = () => pty || (pty = require('@lydell/node-pty'));

const SYS = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32');
const exists = (p) => { try { return fs.statSync(p).isFile(); } catch (_) { return false; } };
function which(name) {
  for (const d of String(process.env.PATH || '').split(';')) {
    if (!d) continue;
    const p = path.join(d.replace(/"/g, ''), name);
    if (exists(p)) return p;
  }
  return '';
}
const HOST_RE = /^[A-Za-z0-9._:\-[\]%]{1,253}$/;
const USER_RE = /^[A-Za-z0-9._\-\\@]{1,64}$/;

function shells() {
  const pwsh = which('pwsh.exe');
  const out = { ps: path.join(SYS, 'WindowsPowerShell', 'v1.0', 'powershell.exe'), cmd: path.join(SYS, 'cmd.exe') };
  if (pwsh) out.pwsh = pwsh;
  const ssh = exists(path.join(SYS, 'OpenSSH', 'ssh.exe')) ? path.join(SYS, 'OpenSSH', 'ssh.exe') : which('ssh.exe');
  if (ssh) out.ssh = ssh;
  if (exists(path.join(SYS, 'telnet.exe'))) out.telnet = path.join(SYS, 'telnet.exe');
  return out;
}

function create({ send, binDir }) {
  const sessions = new Map();

  function start(a) {
    const id = String((a && a.id) || '');
    if (!/^[a-z0-9]{2,24}$/i.test(id)) return { ok: false, error: 'Geçersiz oturum' };
    if (sessions.has(id)) return { ok: true };
    const sh = shells();
    const kind = String(a.kind || 'ps');
    let file, args = [];
    if (kind === 'ps') { file = sh.pwsh || sh.ps; args = ['-NoLogo']; }
    else if (kind === 'winps') { file = sh.ps; args = ['-NoLogo']; }
    else if (kind === 'cmd') { file = sh.cmd; args = []; }
    else if (kind === 'ssh' || kind === 'telnet') {
      const host = String(a.host || '').trim();
      if (!HOST_RE.test(host)) return { ok: false, error: 'Geçersiz adres' };
      const port = Number(a.port) || 0;
      if (kind === 'ssh') {
        if (!sh.ssh) return { ok: false, need: 'ssh', error: 'SSH istemcisi bulunamadı' };
        const user = String(a.user || '').trim();
        if (user && !USER_RE.test(user)) return { ok: false, error: 'Geçersiz kullanıcı adı' };
        file = sh.ssh;
        args = [...(port && port !== 22 ? ['-p', String(port)] : []), '-o', 'ServerAliveInterval=30', user ? `${user}@${host}` : host];
      } else {
        if (!sh.telnet) return { ok: false, need: 'telnet', error: 'Telnet istemcisi kurulu değil' };
        file = sh.telnet;
        args = [host, ...(port && port !== 23 ? [String(port)] : [])];
      }
    } else return { ok: false, error: 'Bilinmeyen terminal' };
    const env = { ...process.env, TERM_PROGRAM: 'Vela', COLORTERM: 'truecolor' };
    delete env.ELECTRON_RUN_AS_NODE;
    if (binDir) env.PATH = `${binDir};${env.PATH || env.Path || ''}`;
    delete env.Path;
    let p;
    try {
      p = loadPty().spawn(file, args, {
        name: 'xterm-256color',
        cols: Math.max(20, Math.min(500, Number(a.cols) || 100)),
        rows: Math.max(5, Math.min(300, Number(a.rows) || 30)),
        cwd: a.cwd && fs.existsSync(a.cwd) ? a.cwd : os.homedir(),
        env,
        useConpty: true,
      });
    } catch (e) { return { ok: false, error: e.message }; }
    const s = { p, buf: '', t: null };
    sessions.set(id, s);
    // Çıktıyı ~16 ms'lik paketler hâlinde gönder: hızlı akan komutlarda (ping -t, dir /s) arayüz donmaz
    p.onData((d) => {
      s.buf += d;
      if (!s.t) s.t = setTimeout(() => { s.t = null; const out = s.buf; s.buf = ''; if (out) send('term:ev', { id, d: out }); }, 16);
    });
    p.onExit(({ exitCode }) => {
      if (s.t) { clearTimeout(s.t); s.t = null; }
      if (sessions.get(id) !== s) return; // Vela kapattı: yeni oturum aynı kimliği kullanıyor olabilir
      if (s.buf) send('term:ev', { id, d: s.buf });
      s.buf = '';
      sessions.delete(id);
      send('term:ev', { id, exit: exitCode == null ? 0 : exitCode });
    });
    return { ok: true, pid: p.pid, file: path.basename(file) };
  }
  function write(a) { const s = sessions.get(a && a.id); if (s && typeof a.d === 'string') s.p.write(a.d); return !!s; }
  function resize(a) {
    const s = sessions.get(a && a.id);
    if (!s) return false;
    const c = Math.max(20, Math.min(500, Number(a.cols) || 0)), r = Math.max(5, Math.min(300, Number(a.rows) || 0));
    try { s.p.resize(c, r); } catch (_) {}
    return true;
  }
  function kill(id) {
    const s = sessions.get(id);
    if (!s) return true;
    sessions.delete(id);
    try { s.p.kill(); } catch (_) {}
    return true;
  }
  function killAll() { for (const id of [...sessions.keys()]) kill(id); }
  return { start, write, resize, kill, killAll, shells: () => { const s = shells(); return { pwsh: !!s.pwsh, ssh: !!s.ssh, telnet: !!s.telnet, build: Number(String(os.release()).split('.')[2]) || 0 }; } };
}

module.exports = { create };

/* Uptime · Linux pour l'admin — simulateur, partie « sim-ops.js » : processus, paquets (apt/dpkg), disques, tar/gzip, logrotate, cron.
   Chargée après les parties précédentes (ordre de catalog.js) ; fonctions partagées via X._ (voir sim.js). */
(function (G) {
'use strict';
const X = G.LXSIM;
const {B, C, CAT, DAY, KINDS, MON, TZ, basename, can, clone, delNode, dfRow, dirname, diskFull, dispatch, dur, fakeB64, fmt, fsz, glob,
  globRe, gname, gr, hash, hex, iniParse, isRoot, jlog, kids, killUnitProcs, lines, loc, lpad, mkc, modeStr, mountOf, newPid, node, norm,
  openWriter, opts, p2, pad, parseSince, parseSize, pw, readFile, real, startUnit, stopUnit, svcOf, uname, under, unitName, unitText, upStr,
  vszOf } = X._;
const afterFw = (...a) => X._.afterFw(...a); // défini plus loin (sim-net.js)

// ===================================================================== processus
function psRows(H) { return H.procs.slice().sort((a, b) => a.pid - b.pid); }
C.ps = (c, args) => {
  const H = c.H, L = c.L; const a = args.join(' '); let rows = psRows(H);
  if (!/-p\s*\d|-C\s|-u\s/.test(a) && !H.procs.some(p => p.pid === 4242)) { const t = L.t0 - 35 * 6e4; // la session SSH en cours, comme sur un vrai serveur
    rows.push({ pid: 4121, ppid: 384, user: 'root', comm: 'sshd-session', cmd: 'sshd-session: quentin [priv]', stat: 'Ss', tty: '?', cpu: 0, mem: 0.3, rss: 11400, vsz: 19384, start: t, nice: 0 },
      { pid: 4135, ppid: 4121, user: 'quentin', comm: 'sshd-session', cmd: 'sshd-session: quentin@pts/0', stat: 'S', tty: '?', cpu: 0, mem: 0.2, rss: 6900, vsz: 19644, start: t, nice: 0 },
      { pid: 4242, ppid: 4135, user: 'quentin', comm: 'bash', cmd: '-bash', stat: 'Ss', tty: 'pts/0', cpu: 0, mem: 0.1, rss: 5200, vsz: 8696, start: t, nice: 0 },
      { pid: H.nextPid + 4300, ppid: 4242, user: c.user, comm: 'ps', cmd: 'ps ' + a, stat: 'R+', tty: 'pts/0', cpu: 0, mem: 0.1, rss: 4400, vsz: 11440, start: L.now, nice: 0 }); }
  const so = (/--sort[= ]([-+]?)(\S+)/.exec(a)); const sortBy = so ? so[2] : null;
  if (/-p\s*(\d+)/.test(a)) { const want = /-p\s*([\d,]+)/.exec(a)[1].split(',').map(Number); rows = rows.filter(p => want.includes(p.pid)); }
  if (/-C\s+(\S+)/.test(a)) { const nm = /-C\s+(\S+)/.exec(a)[1]; rows = rows.filter(p => p.comm === nm); }
  if (/-u\s+(\S+)/.test(a)) { const nm = /-u\s+(\S+)/.exec(a)[1]; rows = rows.filter(p => p.user === nm); }
  if (sortBy) { const k = sortBy.replace('%', ''); rows.sort((x, y) => (k === 'cpu' ? x.cpu - y.cpu : k === 'mem' ? x.mem - y.mem : k === 'rss' ? x.rss - y.rss : x.pid - y.pid) * (so[1] === '-' ? -1 : 1)); }
  const st = p => p.start ? (L.now - p.start < 864e5 ? fmt.hm(p.start) : MON[loc(p.start).getUTCMonth()] + p2(loc(p.start).getUTCDate())) : 'Dec05';
  const tm = p => { const s = p.comm === 'ps' ? 0 : Math.floor(((p.cpu || 0) * 60 + (hash(p.cmd) % 9)) ); return `${Math.floor(s / 60)}:${p2(s % 60)}`; };
  const ow = /-o\s+(\S+)/.exec(a) || /-eo\s+(\S+)/.exec(a);
  if (ow) { const cols = ow[1].split(','); const map = { pid: ['PID', p => p.pid, 7], ppid: ['PPID', p => p.ppid, 7], user: ['USER', p => p.user, 10], '%cpu': ['%CPU', p => p.cpu.toFixed(1), 5], '%mem': ['%MEM', p => p.mem.toFixed(1), 5], rss: ['RSS', p => p.rss, 7], ni: ['NI', p => p.nice, 3], comm: ['COMMAND', p => p.comm, 15], cmd: ['CMD', p => p.cmd, 0], args: ['COMMAND', p => p.cmd, 0], stat: ['STAT', p => p.stat, 4], etime: ['ELAPSED', p => dur(L.now - (p.start || H.boot)), 10] };
    const sel = cols.map(k => map[k.toLowerCase()] || [k.toUpperCase(), () => '-', 6]); c.out(sel.map(s => s[2] ? (s[0] === 'USER' || s[0] === 'COMMAND' && s[2] === 15 ? pad(s[0], s[2]) : lpad(s[0], s[2])) : s[0]).join(' ') + '\n' + rows.map(p => sel.map(s => { const v = String(s[1](p)); return s[2] ? (s[0] === 'USER' || (s[0] === 'COMMAND' && s[2] === 15) ? pad(v, s[2]) : lpad(v, s[2])) : v; }).join(' ')).join('\n') + '\n'); return 0; }
  if (/(^|\s)-?[a-z]*[aux]/.test(a) && !/-ef|-e\b/.test(a) && (a.includes('aux') || a.includes('ax') || a === 'u')) {
    c.out('USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND\n' + rows.map(p => `${pad(p.user.length > 8 ? p.user.slice(0, 7) + '+' : p.user, 8)} ${lpad(p.pid, 7)} ${lpad(p.cpu.toFixed(1), 4)} ${lpad(p.mem.toFixed(1), 4)} ${lpad(vszOf(p), 6)} ${lpad(p.rss, 5)} ${pad(p.tty || '?', 8)} ${pad(p.stat, 4)} ${pad(st(p), 5)} ${lpad(tm(p), 6)} ${p.cmd}`).join('\n') + '\n'); return 0; }
  if (/-e|-A/.test(a)) {
    if (/f/.test(a)) { c.out('UID          PID    PPID  C STIME TTY          TIME CMD\n' + rows.map(p => `${pad(p.user.length > 8 ? p.user.slice(0, 7) + '+' : p.user, 8)} ${lpad(p.pid, 7)} ${lpad(p.ppid, 7)} ${lpad(Math.round(p.cpu), 2)} ${pad(st(p), 5)} ${pad(p.tty || '?', 8)} 00:00:0${p.comm === 'ps' ? 0 : hash(p.cmd) % 9} ${p.cmd}`).join('\n') + '\n'); return 0; }
    c.out('    PID TTY          TIME CMD\n' + rows.map(p => `${lpad(p.pid, 7)} ${pad(p.tty || '?', 8)} 00:00:0${hash(p.cmd) % 9} ${p.comm}`).join('\n') + '\n'); return 0; }
  const mine = rows.filter(p => p.tty === 'pts/0' && p.pid !== 4242 && p.comm !== 'ps' && p.user === c.user);
  c.out('    PID TTY          TIME CMD\n' + [{ pid: 4242, comm: 'bash' }, ...mine, { pid: H.nextPid + 4300, comm: 'ps' }].map(p => `${lpad(p.pid, 7)} pts/0    00:00:00 ${p.comm}`).join('\n') + '\n'); return 0;
};
C.top = (c, args) => {
  const H = c.H, L = c.L; const rows = psRows(H).sort((a, b) => b.cpu - a.cpu || b.mem - a.mem).slice(0, 15); const busy = H.procs.reduce((s, p) => s + p.cpu, 0);
  const memT = H.mem || 3916.2; const used = H.procs.reduce((s, p) => s + p.rss, 0) / 1024 + 380;
  c.out(`top - ${fmt.hms(L.now)} up ${upStr(L.now - H.boot)},  1 user,  load average: ${(busy / 100).toFixed(2)}, ${(busy / 130).toFixed(2)}, ${(busy / 160).toFixed(2)}\nTasks: ${H.procs.length + 84} total,   ${H.procs.filter(p => p.cpu > 20).length + 1} running, ${H.procs.length + 83 - H.procs.filter(p => p.cpu > 20).length} sleeping,   0 stopped,   0 zombie\n%Cpu(s): ${lpad(Math.min(99, busy / 2).toFixed(1), 4)} us,  0.6 sy,  0.0 ni, ${lpad(Math.max(0, 98.9 - busy / 2).toFixed(1), 4)} id,  0.2 wa,  0.0 hi,  0.1 si,  0.0 st\nMiB Mem :   ${memT.toFixed(1)} total,   ${(memT - used - 900).toFixed(1)} free,    ${used.toFixed(1)} used,    912.4 buff/cache\nMiB Swap:    975.0 total,    975.0 free,      0.0 used.   ${(memT - used).toFixed(1)} avail Mem\n\n    PID USER      PR  NI    VIRT    RES    SHR S  %CPU  %MEM     TIME+ COMMAND\n` + rows.map(p => `${lpad(p.pid, 7)} ${pad(p.user.length > 8 ? p.user.slice(0, 7) + '+' : p.user, 8)}  ${lpad(20 + (p.nice || 0), 2)} ${lpad(p.nice || 0, 3)} ${lpad(vszOf(p), 7)} ${lpad(p.rss, 6)} ${lpad(Math.round(p.rss / 3), 6)} ${p.cpu > 20 ? 'R' : 'S'} ${lpad(p.cpu.toFixed(1), 5)} ${lpad(p.mem.toFixed(1), 5)} ${lpad(Math.floor(p.cpu * 3) + ':' + p2(hash(p.cmd) % 60) + '.' + p2(hash(p.cmd + 'x') % 100), 9)} ${p.comm}`).join('\n') + '\n');
  if (c.tty && !args.includes('-b')) c.err('(simulation : instantané unique. Dans le vrai top : q pour quitter, M trie par mémoire, P par CPU, k pour tuer.)\n');
  return 0;
};
C.htop = (c) => { c.err('(simulation) htop est interactif : utilise top -b -n 1 ou ps aux --sort=-%cpu | head.\n'); return 1; };
const SIG = { HUP: 1, INT: 2, QUIT: 3, KILL: 9, USR1: 10, TERM: 15, STOP: 19, CONT: 18 };
function signalProc(c, pid, sig) {
  const H = c.H, L = c.L; const p = H.procs.find(x => x.pid === pid);
  if (!p) return 'No such process';
  if (!isRoot(c) && p.user !== c.user) return 'Operation not permitted';
  if (sig === 0 || sig === 18 || sig === 19 || sig === 10) return null;
  if (p.svc) {
    const s = svcOf(H, p.svc);
    if (sig === 1) { if (p.svc === 'ssh.service') KINDS['ssh.service'].reload(L, H, p.svc); return null; }
    if (p.pid !== s.mainPid) { H.procs = H.procs.filter(x => x !== p); if (p.svc) { const cl = Object.assign({}, p, { pid: newPid(H) }); H.procs.push(cl); } return null; }
    killUnitProcs(H, p.svc); const ini = iniParse(s.loaded || unitText(H, p.svc)); const rs = (ini.Service || {}).Restart || 'no';
    jlog(L, H, 'systemd', `${p.svc}: Main process exited, code=killed, status=${sig}/${Object.keys(SIG).find(k => SIG[k] === sig) || sig}`, 5, { unit: p.svc, pid: 1 });
    if ((rs === 'always' || (rs === 'on-failure' && sig === 9) || (rs === 'on-abnormal' && sig === 9)) ) { jlog(L, H, 'systemd', `${p.svc}: Scheduled restart job, restart counter is at 1.`, 6, { unit: p.svc, pid: 1 }); startUnit(L, H, p.svc, { restart: true }); H.procs.filter(q => q.svc === p.svc && !q.start).forEach(q => { q.start = L.now; }); }
    else if (sig === 15) { s.active = 'inactive'; s.sub = 'dead'; s.since = L.now; s.mainPid = null; jlog(L, H, 'systemd', `${p.svc}: Deactivated successfully.`, 6, { unit: p.svc, pid: 1 }); }
    else { s.active = 'failed'; s.sub = 'failed'; s.result = 'signal'; s.since = L.now; s.mainPid = null; jlog(L, H, 'systemd', `${p.svc}: Failed with result 'signal'.`, 4, { unit: p.svc, pid: 1, cat: CAT.failed(p.svc, 'signal') }); }
    afterFw(L, H); return null;
  }
  H.procs = H.procs.filter(x => x !== p && x.ppid !== p.pid);
  H.held = (H.held || []).filter(h => H.procs.some(q => q.pid === h.pid));
  L.st.killed = (L.st.killed || []).concat({ host: H.name, pid, comm: p.comm, sig });
  return null;
}
C.kill = (c, args) => {
  if (args[0] === '-l') { c.out(' 1) SIGHUP\t 2) SIGINT\t 3) SIGQUIT\t 4) SIGILL\t 5) SIGTRAP\n 6) SIGABRT\t 7) SIGBUS\t 8) SIGFPE\t 9) SIGKILL\t10) SIGUSR1\n11) SIGSEGV\t12) SIGUSR2\t13) SIGPIPE\t14) SIGALRM\t15) SIGTERM\n'); return 0; }
  let sig = 15; const pids = [];
  for (let i = 0; i < args.length; i++) { const a = args[i]; if (a === '-s') { sig = SIG[args[++i].replace(/^SIG/, '')] || 15; continue; } const m = /^-(?:SIG)?([A-Z]+|\d+)$/.exec(a); if (m) { sig = /^\d+$/.test(m[1]) ? +m[1] : SIG[m[1]]; if (sig == null) { c.err(`bash: kill: ${m[1]}: invalid signal specification\n`); return 1; } continue; } if (!/^\d+$/.test(a)) { c.err(`bash: kill: ${a}: arguments must be process or job IDs\n`); return 1; } pids.push(+a); }
  if (!pids.length) { c.err('kill: usage: kill [-s sigspec | -n signum | -sigspec] pid | jobspec ... or kill -l [sigspec]\n'); return 2; }
  let code = 0; for (const pid of pids) { const e = signalProc(c, pid, sig); if (e) { c.err(`bash: kill: (${pid}) - ${e}\n`); code = 1; } } return code;
};
B.kill = C.kill;
C.pkill = (c, args) => { const o = opts(args, 'u'); let sig = 15; const pat = o.args.find(a => !/^-/.test(a)); for (const a of args) { const m = /^-(?:SIG)?([A-Z]+|\d+)$/.exec(a); if (m && a !== '-f') sig = /^\d+$/.test(m[1]) ? +m[1] : SIG[m[1]] || 15; } const re = new RegExp(pat); const ps = c.H.procs.filter(p => (o.f.has('f') ? re.test(p.cmd) : re.test(p.comm))); if (!ps.length) return 1; let any = false; for (const p of ps) { const e = signalProc(c, p.pid, sig); if (!e) any = true; else c.err(`pkill: killing pid ${p.pid} failed: ${e}\n`); } return any ? 0 : 1; };
C.pgrep = (c, args) => { const o = opts(args); const pat = o.args[0]; if (!pat) { c.err('pgrep: no matching criteria specified\nTry `pgrep --help\' for more information.\n'); return 2; } const re = new RegExp(pat); const ps = c.H.procs.filter(p => (o.f.has('f') ? re.test(p.cmd) : re.test(p.comm))); if (!ps.length) return 1; c.out(ps.map(p => o.f.has('a') ? `${p.pid} ${p.cmd}` : o.f.has('l') ? `${p.pid} ${p.comm}` : String(p.pid)).join('\n') + '\n'); return 0; };
C.pidof = (c, args) => { const ps = c.H.procs.filter(p => args.includes(p.comm)); if (!ps.length) return 1; c.out(ps.map(p => p.pid).reverse().join(' ') + '\n'); return 0; };
C.nice = (c, args) => { let i = 0; if (args[0] === '-n') i = 2; else if (/^-\d+$/.test(args[0] || '')) i = 1; if (!args[i]) { c.out('0\n'); return 0; } return dispatch(args.slice(i), c.ctx, c.io, {}); };
C.renice = (c, args) => { const o = opts(args, 'np'); const n = +(o.v.n != null ? o.v.n : o.args.shift()); let code = 0; for (const a of o.args.concat(o.v.p ? [o.v.p] : [])) { const p = c.H.procs.find(x => x.pid === +a); if (!p) { c.err(`renice: failed to get priority for ${a} (process ID): No such process\n`); code = 1; continue; } if (!isRoot(c) && (p.user !== c.user || n < p.nice)) { c.err(`renice: failed to set priority for ${a} (process ID): Permission denied\n`); code = 1; continue; } c.out(`${a} (process ID) old priority ${p.nice}, new priority ${n}\n`); p.nice = n; } return code; };
C.free = (c, args) => { const H = c.H; const h = args.includes('-h') || args.includes('--human'); const dv = args.some(x => /^-(m|-mebi)$/.test(x)) ? 1024 : args.some(x => /^-(g|-gibi)$/.test(x)) ? 1048576 : 1; const T = (H.mem || 3916.2) * 1024; const used = Math.round(H.procs.reduce((s, p) => s + p.rss, 0) + 380 * 1024); const cache = 934 * 1024; const f = x => h ? fmt.hsize(x * 1024).replace(/([KMG])$/, '$1i') : String(Math.floor(x / dv)); c.out(`               total        used        free      shared  buff/cache   available\nMem:      ${lpad(f(T), 10)}  ${lpad(f(used), 10)}  ${lpad(f(T - used - cache), 10)}  ${lpad(f(1200), 10)}  ${lpad(f(cache), 10)}  ${lpad(f(T - used), 10)}\nSwap:     ${lpad(f(998396), 10)}  ${lpad(f(0), 10)}  ${lpad(f(998396), 10)}\n`); return 0; };
C.uptime = (c, args) => { const H = c.H, L = c.L; const up = L.now - H.boot; const d = Math.floor(up / 864e5), hh = Math.floor(up % 864e5 / 36e5), mm = Math.floor(up % 36e5 / 6e4); if (args.includes('-p')) { c.out(`up ${d ? d + ' day' + (d > 1 ? 's' : '') + ', ' : ''}${hh} hour${hh > 1 ? 's' : ''}, ${mm} minutes\n`); return 0; } if (args.includes('-s')) { c.out(fmt.isot(H.boot) + '\n'); return 0; } const busy = H.procs.reduce((s, p) => s + p.cpu, 0); c.out(` ${fmt.hms(L.now)} up ${d ? d + ' day' + (d > 1 ? 's' : '') + ', ' : ''}${lpad(hh, 2)}:${p2(mm)},  1 user,  load average: ${(busy / 100).toFixed(2)}, ${(busy / 130).toFixed(2)}, ${(busy / 160).toFixed(2)}\n`); return 0; };
C.w = (c) => { const L = c.L; c.out(` ${fmt.hms(L.now)} up ${upStr(L.now - c.H.boot)},  1 user,  load average: 0.08, 0.03, 0.01\nUSER     TTY      FROM             LOGIN@   IDLE   JCPU   PCPU  WHAT\nquentin  pts/0    10.20.0.10       ${fmt.hm(L.t0 - 35 * 6e4)}    0.00s  0.04s  0.00s w\n`); return 0; };
C.who = (c) => { c.out(`quentin  pts/0        ${fmt.iso(c.L.t0)} ${fmt.hm(c.L.t0 - 35 * 6e4)} (10.20.0.10)\n`); return 0; };
C.uname = (c, args) => { const H = c.H; const a = args.join(''); const k = H.kernel, ver = H.os === 'ubuntu' ? '#31-Ubuntu SMP PREEMPT_DYNAMIC Wed Oct 21 10:12:44 UTC 2026' : '#1 SMP PREEMPT_DYNAMIC Debian 6.12.117-1 (2026-11-14)'; if (!a || a === '-s') { c.out('Linux\n'); return 0; } if (a === '-r') { c.out(k + '\n'); return 0; } if (a === '-n') { c.out(H.name + '\n'); return 0; } if (a === '-m') { c.out('x86_64\n'); return 0; } if (a === '-v') { c.out(ver + '\n'); return 0; } if (a === '-o') { c.out('GNU/Linux\n'); return 0; } c.out(`Linux ${H.name} ${k} ${ver} x86_64 GNU/Linux\n`); return 0; };
C.hostname = (c, args) => { const H = c.H; if (args[0] === '-I') { c.out(H.ip + ' \n'); return 0; } if (args[0] === '-f') { c.out(H.name + '.aurora-sport.fr\n'); return 0; } if (args[0] === '-i') { c.out(H.ip + '\n'); return 0; } if (args[0] && !args[0].startsWith('-')) { if (!isRoot(c)) { c.err('hostname: you must be root to change the host name\n'); return 1; } c.err('(simulation) on garde les noms des serveurs d\'Aurora.\n'); return 1; } c.out(H.name + '\n'); return 0; };
C.hostnamectl = (c, args) => { const H = c.H; if (args[0] && args[0] !== 'status') { if (args[0] === 'hostname') { c.out(H.name + '\n'); return 0; } c.err('(simulation) on garde les noms des serveurs d\'Aurora.\n'); return 1; } const os = H.fs['/etc/os-release'].c; const pretty = /PRETTY_NAME="([^"]+)"/.exec(os)[1];
  c.out(` Static hostname: ${H.name}\n       Icon name: computer-vm\n         Chassis: vm 🖴\n      Machine ID: ${H.machineId}\n         Boot ID: ${hex(H.name + 'boot', 32)}\n  Virtualization: microsoft\nOperating System: ${pretty}${H.os === 'debian' ? '\n          Kernel: Linux ' + H.kernel : '\n          Kernel: Linux ' + H.kernel}\n    Architecture: x86-64\n Hardware Vendor: Microsoft Corporation\n  Hardware Model: Virtual Machine\nFirmware Version: Hyper-V UEFI Release v4.1\n   Firmware Date: Tue 2025-03-11\n    Firmware Age: 1y 8month 4w\n`.replace(' 🖴', '')); return 0; };
C.timedatectl = (c) => { const L = c.L; c.out(`               Local time: ${fmt.sys(L.now)}\n           Universal time: ${fmt.sys(L.now - TZ).replace('CET', 'UTC')}\n                 RTC time: ${fmt.sys(L.now - TZ).replace(' CET', '')}\n                Time zone: Europe/Paris (CET, +0100)\nSystem clock synchronized: yes\n              NTP service: active\n          RTC in local TZ: no\n`); return 0; };
C.date = (c, args) => { const L = c.L; let t = L.now; let f = null; for (let i = 0; i < args.length; i++) { const a = args[i]; if (a.startsWith('+')) f = a.slice(1); else if (a === '-d' || a === '--date') { const v = args[++i]; const tt = v === 'yesterday' ? t - 864e5 : v === 'tomorrow' ? t + 864e5 : /(\d+) days? ago/.test(v) ? t - (+/(\d+)/.exec(v)[1]) * 864e5 : parseSince(v, t); if (isNaN(tt) || tt == null) { c.err(`date: invalid date '${v}'\n`); return 1; } t = tt; } else if (a.startsWith('--date=')) { const v = a.slice(7); t = v === 'yesterday' ? t - 864e5 : parseSince(v, t); } else if (a === '-I' || a === '--iso-8601') f = '%F'; else if (a === '-R') f = '%a, %d %b %Y %T +0100'; else if (a === '-u') t -= 0; }
  if (!f) { c.out(fmt.date(t) + '\n'); return 0; }
  const d = loc(t); const FULLD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], FULLM = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const map = { Y: d.getUTCFullYear(), m: p2(d.getUTCMonth() + 1), d: p2(d.getUTCDate()), e: lpad(d.getUTCDate(), 2), H: p2(d.getUTCHours()), M: p2(d.getUTCMinutes()), S: p2(d.getUTCSeconds()), F: fmt.iso(t), T: fmt.hms(t), s: Math.floor(t / 1000), A: FULLD[d.getUTCDay()], a: DAY[d.getUTCDay()], B: FULLM[d.getUTCMonth()], b: MON[d.getUTCMonth()], j: String(Math.floor((t + TZ - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5) + 1).padStart(3, '0'), u: d.getUTCDay() || 7, w: d.getUTCDay(), Z: 'CET', z: '+0100', y: String(d.getUTCFullYear()).slice(2), V: '50', n: '\n', '%': '%', R: fmt.hm(t), D: `${p2(d.getUTCMonth() + 1)}/${p2(d.getUTCDate())}/${String(d.getUTCFullYear()).slice(2)}` };
  c.out(f.replace(/%([A-Za-z%])/g, (m, k) => map[k] != null ? map[k] : m) + '\n'); return 0; };

// ===================================================================== paquets (apt 3 / dpkg)
const PK = {}; X.PK = PK;
const pkg = (name, v, desc, bins, o = {}) => { PK[name] = Object.assign({ name, v, desc, bins, size: o.size || 400 }, o); };
const BIN = '/usr/bin/', SBIN = '/usr/sbin/';
pkg('coreutils', '9.7-3', 'GNU core utilities', ['ls', 'cat', 'cp', 'mv', 'rm', 'mkdir', 'rmdir', 'touch', 'chmod', 'chown', 'chgrp', 'ln', 'head', 'tail', 'wc', 'sort', 'uniq', 'cut', 'tr', 'tee', 'echo', 'printf', 'pwd', 'whoami', 'id', 'groups', 'date', 'df', 'du', 'stat', 'basename', 'dirname', 'readlink', 'realpath', 'seq', 'sleep', 'env', 'printenv', 'nl', 'md5sum', 'sha256sum', 'truncate', 'uname', 'true', 'false', 'yes', 'nice', 'dir'].map(b => BIN + b));
pkg('bash', '5.2.37-2+b5', 'GNU Bourne Again SHell', [BIN + 'bash', BIN + 'sh', BIN + 'dash', BIN + 'clear']);
pkg('hostname', '3.25', 'utility to set/show the host name or domain name', [BIN + 'hostname']);
pkg('debianutils', '5.23.2', 'Miscellaneous utilities specific to Debian', [BIN + 'which', BIN + 'run-parts']);
pkg('grep', '3.11-4', 'GNU grep, egrep and fgrep', [BIN + 'grep', BIN + 'egrep']);
pkg('sed', '4.9-2', 'GNU stream editor for filtering/transforming text', [BIN + 'sed']);
pkg('mawk', '1.3.4.20250131-1', 'Pattern scanning and text processing language', [BIN + 'mawk', BIN + 'awk']);
pkg('diffutils', '1:3.10-4', 'File comparison utilities', [BIN + 'diff']);
pkg('findutils', '4.10.0-3', 'utilities for finding files--find, xargs', [BIN + 'find', BIN + 'xargs']);
pkg('util-linux', '2.41-5', 'miscellaneous system utilities', [BIN + 'lsblk', BIN + 'more', BIN + 'findmnt', BIN + 'mount', BIN + 'dmesg', BIN + 'rev', BIN + 'renice', BIN + 'column', BIN + 'su', BIN + 'logger', SBIN + 'chpasswd']);
pkg('procps', '2:4.0.4-9', '/proc file system utilities', [BIN + 'ps', BIN + 'top', BIN + 'free', BIN + 'uptime', BIN + 'w', BIN + 'pgrep', BIN + 'pkill', BIN + 'kill', BIN + 'pidof']);
pkg('passwd', '1:4.17.4-2', 'change and administer password and group data', [SBIN + 'useradd', SBIN + 'usermod', SBIN + 'userdel', SBIN + 'groupadd', SBIN + 'groupdel', BIN + 'passwd', BIN + 'gpasswd', BIN + 'chage']);
pkg('adduser', '3.152', 'add and remove users and groups', [SBIN + 'adduser', SBIN + 'deluser', SBIN + 'addgroup']);
pkg('login', '1:4.16.0-2+really2.41-5', 'system login tools', [BIN + 'getent', BIN + 'who']);
pkg('sudo', '1.9.16p2-3', 'Provide limited super user privileges to specific users', [BIN + 'sudo', SBIN + 'visudo']);
pkg('systemd', '257.9-1~deb13u1', 'system and service manager', [BIN + 'systemctl', BIN + 'journalctl', BIN + 'hostnamectl', BIN + 'timedatectl', BIN + 'systemd-analyze']);
pkg('iproute2', '6.15.0-1', 'networking and traffic control tools', [BIN + 'ip', BIN + 'ss']);
pkg('iputils-ping', '3:20240905-3', 'Tools to test the reachability of network hosts', [BIN + 'ping']);
pkg('apt', '3.0.3', 'commandline package manager', [BIN + 'apt', BIN + 'apt-get', BIN + 'apt-cache']);
pkg('dpkg', '1.22.21', 'Debian package management system', [BIN + 'dpkg']);
pkg('tar', '1.35+dfsg-3.1', 'GNU version of the tar archiving utility', [BIN + 'tar']);
pkg('gzip', '1.13-1', 'GNU compression utilities', [BIN + 'gzip', BIN + 'gunzip', BIN + 'zcat']);
pkg('cron', '3.0pl1-197', 'process scheduling daemon', [SBIN + 'cron', BIN + 'crontab'], { units: ['cron.service'] });
pkg('logrotate', '3.22.0-1', 'Log rotation utility', [SBIN + 'logrotate'], { units: ['logrotate.service', 'logrotate.timer'] });
pkg('openssh-client', '1:10.0p1-7', 'secure shell (SSH) client, for secure access to remote machines', [BIN + 'ssh', BIN + 'ssh-keygen', BIN + 'ssh-copy-id', BIN + 'scp']);
pkg('openssh-server', '1:10.0p1-7', 'secure shell (SSH) server, for secure access from remote machines', [SBIN + 'sshd'], { units: ['ssh.service'] });
pkg('nftables', '1.1.3-1', 'Program to control packet filtering rules by Netfilter project', [SBIN + 'nft'], { units: ['nftables.service'] });
pkg('acl', '2.3.2-2', 'access control list - utilities', [BIN + 'getfacl', BIN + 'setfacl']);
pkg('curl', '8.14.1-2', 'command line tool for transferring data with URL syntax', [BIN + 'curl']);
pkg('bind9-dnsutils', '1:9.20.15-1~deb13u1', 'Clients provided with BIND 9', [BIN + 'dig', BIN + 'host', BIN + 'nslookup']);
pkg('lsof', '4.99.4+dfsg-2', 'utility to list open files', [BIN + 'lsof']);
pkg('less', '668-1', 'pager program similar to more', [BIN + 'less']);
pkg('nano', '8.4-1', 'small, friendly text editor inspired by Pico', [BIN + 'nano']);
pkg('vim-tiny', '2:9.1.1230-2', 'Vi IMproved - enhanced vi editor - compact version', [BIN + 'vi', BIN + 'vim.tiny']);
pkg('file', '1:5.46-5', 'Recognize the type of data in a file using "magic" numbers', [BIN + 'file']);
pkg('netcat-openbsd', '1.229-1', 'TCP/IP swiss army knife', [BIN + 'nc']);
pkg('nginx', '1.26.3-3+deb13u1', 'small, powerful, scalable web/proxy server', [SBIN + 'nginx'], { units: ['nginx.service'], size: 1450 });
pkg('python3', '3.13.5-1', 'interactive high-level object-oriented language (default python3 version)', [BIN + 'python3']);
pkg('tree', '2.2.1-1', 'displays an indented directory tree, in color', [BIN + 'tree'], { size: 112 });
pkg('htop', '3.4.1-5', 'interactive processes viewer', [BIN + 'htop'], { size: 412 });
pkg('rsync', '3.4.1+ds1-5', 'fast, versatile, remote (and local) file-copying tool', [BIN + 'rsync'], { size: 822 });
pkg('ncdu', '1.22-1', 'ncurses disk usage viewer', [BIN + 'ncdu'], { size: 108 });
pkg('fail2ban', '1.1.0-8', 'ban hosts that cause multiple authentication errors', [BIN + 'fail2ban-client'], { size: 2110 });
pkg('unattended-upgrades', '2.12', 'automatic installation of security upgrades', [BIN + 'unattended-upgrade'], { size: 340 });
pkg('ufw', '0.36.2-9', 'program for managing a Netfilter firewall', [SBIN + 'ufw'], { units: ['ufw.service'] });
pkg('snmpd', '5.9.4+dfsg-2', 'SNMP (Simple Network Management Protocol) agents', [SBIN + 'snmpd'], { units: ['snmpd.service'] });
pkg('jq', '1.7.1-6', 'lightweight and flexible command-line JSON processor', [BIN + 'jq'], { size: 120 });
const BASEPKG = ['coreutils', 'hostname', 'debianutils', 'bash', 'grep', 'sed', 'mawk', 'diffutils', 'findutils', 'util-linux', 'procps', 'passwd', 'adduser', 'login', 'sudo', 'systemd', 'iproute2', 'iputils-ping', 'apt', 'dpkg', 'tar', 'gzip', 'cron', 'logrotate', 'openssh-client', 'openssh-server', 'nftables', 'acl', 'curl', 'bind9-dnsutils', 'lsof', 'less', 'nano', 'vim-tiny', 'file', 'netcat-openbsd'];
X.BASEPKG = BASEPKG;
function installBins(H, name, t) { const p = PK[name]; for (const b of p.bins) if (!H.fs[b]) H.fs[b] = { t: 'f', m: b.endsWith('sudo') ? 0o4755 : b.endsWith('passwd') && !b.includes('sbin') ? 0o4755 : 0o755, u: 0, g: 0, c: '', sz: 40000 + hash(b) % 900000, bin: true, pb: 1, mt: t }; H.pkgs[name] = { v: p.v }; }
X.installBins = installBins;
const aptLock = (c) => { c.err('Error: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\nError: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?\n'); return 100; };
const kB = n => n >= 1000 ? (n / 1000).toFixed(1) + ' MB' : n + ' kB';
C.apt = (c, args) => {
  const H = c.H, L = c.L; const o = opts(args, '', { yes: 'y', 'assume-yes': 'y', installed: 'installed', upgradable: 'upgradable' }); const verb = o.args[0]; const names = o.args.slice(1);
  const deb = H.os === 'debian';
  const mirror = deb ? ['http://deb.debian.org/debian trixie', 'http://deb.debian.org/debian trixie-updates', 'http://security.debian.org/debian-security trixie-security'] : ['http://archive.ubuntu.com/ubuntu resolute', 'http://archive.ubuntu.com/ubuntu resolute-updates', 'http://security.ubuntu.com/ubuntu resolute-security'];
  switch (verb) {
    case 'update': { if (!isRoot(c)) { c.err('Error: Could not open lock file /var/lib/apt/lists/lock - open (13: Permission denied)\nError: Unable to lock directory /var/lib/apt/lists/\n'); return 100; } c.out(`Hit:1 ${mirror[0]} InRelease\nGet:2 ${mirror[1]} InRelease [47.3 kB]\nGet:3 ${mirror[2]} InRelease [43.4 kB]\nGet:4 ${mirror[2].replace(' ', '/')}/main amd64 Packages [96.2 kB]\nFetched 187 kB in 1s (241 kB/s)\n`); H.aptUpdated = L.now; const up = Object.keys(H.upgradable || {}); c.out(up.length ? `${up.length} package${up.length > 1 ? 's' : ''} can be upgraded. Run 'apt list --upgradable' to see ${up.length > 1 ? 'them' : 'it'}.\n` : 'All packages are up to date.\n'); return 0; }
    case 'list': { if (o.f.has('upgradable')) { c.out('Listing...\n' + Object.keys(H.upgradable || {}).sort().map(n => `${n}/${deb ? 'trixie-security' : 'resolute-updates'} ${H.upgradable[n]} amd64 [upgradable from: ${H.pkgs[n] ? H.pkgs[n].v : '?'}]`).join('\n') + '\n'); return 0; } const list = (o.f.has('installed') ? Object.keys(H.pkgs) : Object.keys(PK)).filter(n => !names.length || names.some(p => globRe(p).test(n))).sort(); c.out('Listing...\n' + list.map(n => `${n}/${deb ? 'stable' : 'resolute'},now ${(H.pkgs[n] || PK[n]).v} amd64${H.pkgs[n] ? ' [installed]' : ''}`).join('\n') + '\n'); return 0; }
    case 'search': { const re = new RegExp(names.join('.*'), 'i'); c.out('Sorting...\nFull Text Search...\n' + Object.values(PK).filter(p => re.test(p.name) || re.test(p.desc)).map(p => `${p.name}/${deb ? 'stable' : 'resolute'} ${p.v} amd64${H.pkgs[p.name] ? ' [installed]' : ''}\n  ${p.desc}\n`).join('\n')); return 0; }
    case 'show': { const p = PK[names[0]]; if (!p) { c.err(`Error: No packages found\n`); return 100; } c.out(`Package: ${p.name}\nVersion: ${p.v}\nPriority: optional\nSection: admin\nMaintainer: Debian Maintainers\nInstalled-Size: ${kB(p.size)}\nDownload-Size: ${kB(Math.round(p.size / 3))}\nAPT-Manual-Installed: ${H.pkgs[p.name] ? 'yes' : 'no'}\nAPT-Sources: ${mirror[0]}/main amd64 Packages\nDescription: ${p.desc}\n\n`); return 0; }
    case 'policy': { const p = PK[names[0]]; if (!p) return 0; c.out(`${p.name}:\n  Installed: ${H.pkgs[p.name] ? H.pkgs[p.name].v : '(none)'}\n  Candidate: ${(H.upgradable || {})[p.name] || p.v}\n  Version table:\n *** ${p.v} 500\n        500 ${mirror[0]}/main amd64 Packages\n        100 /var/lib/dpkg/status\n`); return 0; }
    case 'install': case 'reinstall': {
      if (!isRoot(c)) return aptLock(c);
      if (!names.length) { c.out('Summary:\n  Upgrading: 0, Installing: 0, Removing: 0, Not Upgrading: ' + Object.keys(H.upgradable || {}).length + '\n'); return 0; }
      const todo = [], already = [];
      for (const n of names) { if (!PK[n]) { c.err(`Error: Unable to locate package ${n}\n`); return 100; } if (H.pkgs[n] && verb === 'install') already.push(n); else todo.push(n); }
      for (const n of already) c.out(`${n} is already the newest version (${H.pkgs[n].v}).\n`);
      const nu = Object.keys(H.upgradable || {}).length;
      if (!todo.length) { c.out(`Summary:\n  Upgrading: 0, Installing: 0, Removing: 0, Not Upgrading: ${nu}\n`); return 0; }
      const size = todo.reduce((s, n) => s + PK[n].size, 0); const root = H.mounts[0]; const r = dfRow(H, root);
      const plan = `Installing:\n  ${todo.join('  ')}\n\nSummary:\n  Upgrading: 0, Installing: ${todo.length}, Removing: 0, Not Upgrading: ${nu}\n  Download size: ${kB(Math.round(size / 3))}\n  Space needed: ${kB(size)} / ${fmt.hsize(r.avail)}B available\n\n`;
      if (r.avail < size * 1024 * 2) { c.out(plan); c.err(`Error: You don't have enough free space in /var/cache/apt/archives/.\n`); return 100; }
      const go = (io) => { const w = io || c; let k = 0; for (const n of todo) w.out(`Get:${++k} ${mirror[0]}/main amd64 ${n} amd64 ${PK[n].v} [${kB(Math.round(PK[n].size / 3))}]\n`); w.out(`Fetched ${kB(Math.round(size / 3))} in 0s (${kB(Math.round(size / 2))}/s)\n`);
        for (const n of todo) { w.out(`Selecting previously unselected package ${n}.\n(Reading database ... ${34512 + Object.keys(H.pkgs).length * 37} files and directories currently installed.)\nPreparing to unpack .../${n}_${PK[n].v.replace(/^\d+:/, '')}_amd64.deb ...\nUnpacking ${n} (${PK[n].v}) ...\n`); }
        for (const n of todo) { w.out(`Setting up ${n} (${PK[n].v}) ...\n`); installBins(H, n, L.now); const sub = mkc(c.ctx, { out: w.out, err: w.out }, [], {}); if (PK[n].post) PK[n].post(sub, L, H); }
        w.out(`Processing triggers for man-db (2.13.1-1) ...\n`); jlog(L, H, 'apt', `install ${todo.join(' ')}`, 6); L.st.apt = (L.st.apt || []).concat(todo.map(n => ({ host: H.name, n, op: 'install' }))); return 0; };
      c.out(plan);
      if (o.f.has('y')) return go();
      if (!c.interactive) { c.out('Continue? [Y/n] Abort.\n'); return 1; }
      return { ask: 'Continue? [Y/n] ', cont: (l, io) => { if (/^n/i.test(l.trim())) { io.out('Abort.\n'); return 1; } return go(io); } };
    }
    case 'remove': case 'purge': case 'autoremove': {
      if (!isRoot(c)) return aptLock(c);
      if (verb === 'autoremove') { c.out('Summary:\n  Upgrading: 0, Installing: 0, Removing: 0, Not Upgrading: 0\n'); return 0; }
      const todo = names.filter(n => H.pkgs[n]); for (const n of names) if (!PK[n]) { c.err(`Error: Unable to locate package ${n}\n`); return 100; } else if (!H.pkgs[n]) c.out(`Package '${n}' is not installed, so not removed\n`);
      if (!todo.length) { c.out('Summary:\n  Upgrading: 0, Installing: 0, Removing: 0, Not Upgrading: 0\n'); return 0; }
      if (todo.some(n => ['sudo', 'openssh-server', 'systemd', 'bash', 'apt', 'coreutils'].includes(n))) { c.out(`REMOVING:\n  ${todo.join('  ')}\n\n`); c.err('(simulation) On ne retire pas un composant critique ici : sur un vrai serveur, ce serait le meilleur moyen de perdre l\'accès.\n'); return 1; }
      const go = (io) => { const w = io || c; w.out(`(Reading database ... 35120 files and directories currently installed.)\n`); for (const n of todo) { for (const u of PK[n].units || []) if (H.svc[u] && H.svc[u].active !== 'inactive') stopUnit(L, H, u); w.out(`Removing ${n} (${PK[n].v}) ...\n`); for (const b of PK[n].bins) delete H.fs[b]; delete H.pkgs[n]; if (verb === 'purge' && PK[n].conf) for (const k of Object.keys(H.fs)) if (PK[n].conf.some(p => k === p || k.startsWith(p + '/'))) delete H.fs[k]; } w.out('Processing triggers for man-db (2.13.1-1) ...\n'); afterFw(L, H); return 0; };
      c.out(`REMOVING:\n  ${todo.join('  ')}\n\nSummary:\n  Upgrading: 0, Installing: 0, Removing: ${todo.length}, Not Upgrading: 0\n  Freed space: ${kB(todo.reduce((s, n) => s + PK[n].size, 0))}\n\n`);
      if (o.f.has('y')) return go(); if (!c.interactive) { c.out('Continue? [Y/n] Abort.\n'); return 1; }
      return { ask: 'Continue? [Y/n] ', cont: (l, io) => /^n/i.test(l.trim()) ? (io.out('Abort.\n'), 1) : go(io) };
    }
    case 'upgrade': case 'full-upgrade': {
      if (!isRoot(c)) return aptLock(c);
      const up = Object.keys(H.upgradable || {}); if (!up.length) { c.out('Summary:\n  Upgrading: 0, Installing: 0, Removing: 0, Not Upgrading: 0\n'); return 0; }
      const go = (io) => { const w = io || c; for (const n of up) { w.out(`Preparing to unpack .../${n}_${H.upgradable[n]}_amd64.deb ...\nUnpacking ${n} (${H.upgradable[n]}) over (${H.pkgs[n].v}) ...\n`); } for (const n of up) { w.out(`Setting up ${n} (${H.upgradable[n]}) ...\n`); H.pkgs[n] = { v: H.upgradable[n] }; } H.upgradable = {}; L.st.upgraded = (L.st.upgraded || []).concat(H.name); return 0; };
      c.out(`Upgrading:\n  ${up.join('  ')}\n\nSummary:\n  Upgrading: ${up.length}, Installing: 0, Removing: 0, Not Upgrading: 0\n  Download size: 2,489 kB\n  Space needed: 12.3 kB / ${fmt.hsize(dfRow(H, H.mounts[0]).avail)}B available\n\n`);
      if (o.f.has('y')) return go(); if (!c.interactive) { c.out('Continue? [Y/n] Abort.\n'); return 1; }
      return { ask: 'Continue? [Y/n] ', cont: (l, io) => /^n/i.test(l.trim()) ? (io.out('Abort.\n'), 1) : go(io) };
    }
    case 'history-list': c.out('ID  Command line                     Date and Time            Action   Changes\n1   apt install nginx                2026-10-02 14:12:31     Install  12\n'); return 0;
  }
  c.err(`Error: Invalid operation ${verb || ''}\n`.replace(' \n', '\n')); return 100;
};
C['apt-get'] = (c, a) => C.apt(c, a);
C['apt-cache'] = (c, a) => C.apt(c, a[0] === 'policy' ? a : ['show', ...a.slice(1)]);
C.dpkg = (c, args) => {
  const H = c.H; const o = opts(args); const nm = o.args;
  if (o.f.has('l')) { let list = Object.keys(H.pkgs).sort(); if (nm.length) list = Object.keys(PK).filter(n => nm.some(p => globRe(p).test(n))).sort(); if (!list.length) { c.err(`dpkg-query: no packages found matching ${nm.join(' ')}\n`); return 1; }
    const w = Math.max(15, ...list.map(n => n.length)), wv = Math.max(15, ...list.map(n => (H.pkgs[n] || PK[n]).v.length));
    c.out(`Desired=Unknown/Install/Remove/Purge/Hold\n| Status=Not/Inst/Conf-files/Unpacked/halF-conf/Half-inst/trig-aWait/Trig-pend\n|/ Err?=(none)/Reinst-required (Status,Err: uppercase=bad)\n||/ ${pad('Name', w)} ${pad('Version', wv)} Architecture Description\n+++-${'='.repeat(w)}-${'='.repeat(wv)}-============-${'='.repeat(40)}\n` + list.map(n => `${H.pkgs[n] ? 'ii' : 'un'}  ${pad(n, w)} ${pad(H.pkgs[n] ? H.pkgs[n].v : '<none>', wv)} ${pad(H.pkgs[n] ? 'amd64' : '<none>', 12)} ${H.pkgs[n] ? PK[n].desc : '(no description available)'}`).join('\n') + '\n'); return 0; }
  if (o.f.has('L')) { const p = PK[nm[0]]; if (!p || !H.pkgs[nm[0]]) { c.err(`dpkg-query: package '${nm[0]}' is not installed\nUse dpkg --contents (= dpkg-deb --contents) to list archive files contents.\n`); return 1; } c.out(['/.', ...new Set(p.bins.map(b => dirname(b))), ...p.bins, ...(p.conf || [])].join('\n') + '\n'); return 0; }
  if (o.f.has('S')) { const f = nm[0]; const p = Object.values(PK).find(x => x.bins.includes(f) || x.bins.some(b => basename(b) === f)); if (!p) { c.err(`dpkg-query: no path found matching pattern *${f}*\n`); return 1; } c.out(`${p.name}: ${p.bins.find(b => b === f || basename(b) === f)}\n`); return 0; }
  if (o.f.has('s')) { const p = PK[nm[0]]; if (!p || !H.pkgs[nm[0]]) { c.err(`dpkg-query: package '${nm[0]}' is not installed and no information is available\n`); return 1; } c.out(`Package: ${p.name}\nStatus: install ok installed\nVersion: ${H.pkgs[p.name].v}\nDescription: ${p.desc}\n`); return 0; }
  c.err('dpkg: error: need an action option\n\nType dpkg --help for help about installing and deinstalling packages [*];\nUse \'apt\' or \'aptitude\' for user-friendly package management;\n'); return 2;
};

// ===================================================================== disques
C.lsblk = (c, args) => { const H = c.H; c.out((args.includes('-f') ? H.lsblkF : H.lsblk) || ''); return 0; };
C.mount = (c, args) => { if (args.length) { if (!isRoot(c)) { c.err('mount: only root can do that\n'); return 1; } c.err('(simulation) les montages d\'Aurora sont fixes dans cet exercice.\n'); return 1; } c.out(c.H.mounts.map(m => `${m.dev} on ${m.mp} type ${m.fs} (${m.fs === 'tmpfs' ? 'rw,nosuid,nodev,relatime' : 'rw,relatime,errors=remount-ro'})`).join('\n') + '\n'); return 0; };
C.findmnt = (c, args) => { const H = c.H; const ms = args.filter(a => !a.startsWith('-')).length ? [mountOf(H, norm(args.filter(a => !a.startsWith('-'))[0], c.cwd))] : H.mounts; c.out('TARGET     SOURCE     FSTYPE OPTIONS\n' + ms.map(m => `${pad(m.mp, 10)} ${pad(m.dev, 10)} ${pad(m.fs, 6)} rw,relatime`).join('\n') + '\n'); return 0; };
C.lsof = (c, args) => {
  const H = c.H; if (!isRoot(c)) { c.out('COMMAND  PID    USER   FD   TYPE DEVICE SIZE/OFF   NODE NAME\n'); c.err('(simulation) sans sudo, lsof ne voit que tes propres processus.\n'); return 1; }
  const del = args.includes('+L1'); const rows = [];
  for (const h of H.held || []) { const p = H.procs.find(x => x.pid === h.pid); if (p) rows.push([p.comm, p.pid, p.user, '3w', 'REG', '8,2', h.sz, 0, hash(h.path) % 900000, h.path + ' (deleted)']); }
  if (!del) for (const p of H.procs) for (const f of p.holds || []) { const n = H.fs[f]; if (n) rows.push([p.comm, p.pid, p.user, '3w', 'REG', '8,2', fsz(n), 1, hash(f) % 900000, f]); }
  const filt = args.filter(a => !a.startsWith('-') && !a.startsWith('+')); let rs = rows; if (filt.length) rs = rows.filter(r => filt.some(f => r[9].startsWith(norm(f, c.cwd)))); if (args.includes('-i')) { const port = (/:(\d+)/.exec(args.join(' ')) || [])[1]; rs = []; for (const p of H.procs) for (const pt of p.ports || []) if (!port || pt.port === +port) rs.push([p.comm, p.pid, p.user, '6u', 'IPv4', hash(p.cmd) % 90000, '0t0', '', 'TCP', `${pt.addr === '0.0.0.0' ? '*' : pt.addr}:${pt.port} (LISTEN)`]); c.out('COMMAND   PID     USER   FD   TYPE DEVICE SIZE/OFF NODE NAME\n' + rs.map(r => `${pad(r[0], 9)} ${lpad(r[1], 5)} ${pad(r[2], 8)} ${pad(r[3], 4)} ${pad(r[4], 4)} ${lpad(r[5], 6)} ${lpad(r[6], 8)} ${pad(r[8], 4)} ${r[9]}`).join('\n') + '\n'); return rs.length ? 0 : 1; }
  if (!rs.length) return 1;
  c.out(`COMMAND    PID       USER   FD   TYPE DEVICE    SIZE/OFF NLINK   NODE NAME\n` + rs.map(r => `${pad(r[0], 9)} ${lpad(r[1], 5)} ${lpad(r[2], 10)} ${pad(r[3], 4)} ${pad(r[4], 4)} ${lpad(r[5], 6)} ${lpad(r[6], 11)} ${lpad(r[7], 5)} ${lpad(r[8], 6)} ${r[9]}`).join('\n') + '\n'); return 0;
};
// ---------------------------------------------------------------- tar / gzip
C.tar = (c, args) => {
  const H = c.H; let a0 = args.slice(); if (a0[0] && /^[a-zA-Z]+$/.test(a0[0])) a0[0] = '-' + a0[0];
  let mode = null, gz = false, verbose = false, file = null, dir = null; const paths = []; const excl = [];
  for (let i = 0; i < a0.length; i++) { const a = a0[i]; if (a.startsWith('--exclude=')) { excl.push(a.slice(10)); continue; } if (a === '-C' || a === '--directory') { dir = a0[++i]; continue; } if (a === '-f' || a === '--file') { file = a0[++i]; continue; } if (/^-[a-zA-Z]+$/.test(a)) { for (let k = 1; k < a.length; k++) { const ch = a[k]; if ('cxt'.includes(ch)) mode = ch; else if (ch === 'z') gz = true; else if (ch === 'v') verbose = true; else if (ch === 'f') { file = a.slice(k + 1) || a0[++i]; break; } else if (ch === 'C') { dir = a0[++i]; } } continue; } paths.push(a); }
  if (!mode) { c.err("tar: You must specify one of the '-Acdtrux', '--delete' or '--test-label' options\nTry 'tar --help' or 'tar --usage' for more information.\n"); return 2; }
  const base = dir ? norm(dir, c.cwd) : c.cwd;
  if (mode === 'c') {
    if (!paths.length) { c.err("tar: Cowardly refusing to create an empty archive\nTry 'tar --help' or 'tar --usage' for more information.\n"); return 2; }
    const ent = {}; let bad = false; let stripped = false; let total = 0;
    for (const p of paths) { const ap = norm(p, base); if (p.startsWith('/') && !stripped) { c.err("tar: Removing leading `/' from member names\n"); stripped = true; } const n = node(H, ap); if (!n) { c.err(`tar: ${p}: Cannot stat: No such file or directory\n`); bad = true; continue; }
      const all = [ap, ...(n.t === 'd' ? under(H, real(H, ap)).map(k => ap + k.slice(real(H, ap).length)) : [])];
      for (const k of all) { const kn = node(H, k, false); if (!kn) continue; const rel = (p.startsWith('/') ? k.slice(1) : (p.replace(/\/$/, '') + k.slice(ap.length))).replace(/^\.\//, ''); if (excl.some(e => globRe(e).test(basename(k)))) continue; if (kn.t === 'f' && !can(H, c.user, real(H, k), 'r')) { c.err(`tar: ${rel}: Cannot open: Permission denied\n`); bad = true; continue; } if (kn.t === 'd' && !can(H, c.user, real(H, k), 'r')) { c.err(`tar: ${rel}: Cannot open: Permission denied\n`); bad = true; continue; } ent[rel + (kn.t === 'd' ? '/' : '')] = { t: kn.t, m: kn.m, u: kn.u, g: kn.g, c: kn.c, sz: kn.sz, mt: kn.mt }; if (verbose) c.out(rel + (kn.t === 'd' ? '/' : '') + '\n'); total += fsz(kn); } }
    if (!file || file === '-') { c.err('(simulation) précise le fichier d\'archive avec -f.\n'); return 2; }
    const w = openWriter(c, file, false); if (w.err) { c.err(`tar (child): ${file}: Cannot open: ${w.err}\ntar (child): Error is not recoverable: exiting now\n`); return 2; } w.close();
    const n = node(H, norm(file, c.cwd)); n.bin = true; n.tar = { ent, gz }; n.gz = gz; n.sz = Math.max(gz ? 120 : 10240, Math.round(total * (gz ? 0.32 : 1.02)));
    if (diskFull(c.L, H, norm(file, c.cwd), 'root') && n.sz > 0) { c.err(`tar: ${file}: Wrote only 4096 of 10240 bytes\ntar: Error is not recoverable: exiting now\n`); return 2; }
    if (bad) { c.err('tar: Exiting with failure status due to previous errors\n'); return 2; }
    return 0;
  }
  const r = readFile(c, file || '-'); if (r.err) { c.err(`tar: ${file}: Cannot open: ${r.err}\ntar: Error is not recoverable: exiting now\n`); return 2; }
  const n = r.n; if (!n.tar) { c.err(gz ? '\ngzip: stdin: not in gzip format\ntar: Child returned status 1\ntar: Error is not recoverable: exiting now\n' : 'tar: This does not look like a tar archive\ntar: Exiting with failure status due to previous errors\n'); return 2; }
  if (mode === 't') { c.out(Object.keys(n.tar.ent).map(k => verbose ? `${modeStr(n.tar.ent[k])} ${uname(H, n.tar.ent[k].u)}/${gname(H, n.tar.ent[k].g)} ${lpad(fsz(n.tar.ent[k]), 8)} ${fmt.isot(n.tar.ent[k].mt).slice(0, 16)} ${k}` : k).join('\n') + '\n'); return 0; }
  for (const k of Object.keys(n.tar.ent)) { const dst = norm(k.replace(/\/$/, ''), base); const e = n.tar.ent[k]; if (e.t === 'd') { if (!H.fs[dst]) H.fs[dst] = { t: 'd', m: e.m, u: isRoot(c) ? e.u : pw(H, c.user).uid, g: isRoot(c) ? e.g : pw(H, c.user).gid, mt: e.mt }; } else { const par = real(H, dirname(dst)); if (!H.fs[par]) { c.err(`tar: ${k}: Cannot open: No such file or directory\n`); continue; } if (!can(H, c.user, par, 'w')) { c.err(`tar: ${k}: Cannot open: Permission denied\n`); continue; } H.fs[dst] = { t: 'f', m: e.m, u: isRoot(c) ? e.u : pw(H, c.user).uid, g: isRoot(c) ? e.g : pw(H, c.user).gid, c: e.c, sz: e.sz, mt: e.mt }; } if (verbose) c.out(k + '\n'); }
  return 0;
};
C.gzip = (c, args) => { const o = opts(args, '', { keep: 'k', decompress: 'd', stdout: 'c' }); if (o.f.has('d')) return C.gunzip(c, args.filter(a => a !== '-d')); let code = 0; for (const f of o.args) { const r = readFile(c, f); if (r.err) { c.err(`gzip: ${f}: ${r.err}\n`); code = 1; continue; } if (f.endsWith('.gz')) { c.err(`gzip: ${f} already has .gz suffix -- unchanged\n`); continue; } const w = openWriter(c, f + '.gz', false); if (w.err) { c.err(`gzip: ${f}.gz: ${w.err}\n`); code = 1; continue; } w.close(); const gn = node(c.H, norm(f + '.gz', c.cwd)); Object.assign(gn, { bin: true, gz: { c: r.n.c, sz: r.n.sz }, sz: Math.max(30, Math.round(fsz(r.n) * 0.09)), m: r.n.m, u: r.n.u, g: r.n.g, mt: r.n.mt }); if (!o.f.has('k')) delNode(c, r.p); } return code; };
C.gunzip = (c, args) => { const o = opts(args, '', { keep: 'k', stdout: 'c' }); let code = 0; for (const f of o.args) { const r = readFile(c, f); if (r.err) { c.err(`gzip: ${f}: ${r.err}\n`); code = 1; continue; } if (!r.n.gz) { c.err(`gzip: ${f}: not in gzip format\n`); code = 1; continue; } if (o.f.has('c')) { c.out(r.n.gz.c || ''); continue; } const out = f.replace(/\.gz$/, ''); const w = openWriter(c, out, false); if (w.err) { c.err(`gzip: ${out}: ${w.err}\n`); code = 1; continue; } w.write(r.n.gz.c || ''); w.close(); const on = node(c.H, norm(out, c.cwd)); if (r.n.gz.sz != null) on.sz = r.n.gz.sz; if (!o.f.has('k')) delNode(c, r.p); } return code; };
C.zcat = (c, args) => C.gunzip(c, ['-c', ...args]);
C.zgrep = (c, args) => { const f = args[args.length - 1]; const r = readFile(c, f); if (r.err || !r.n.gz) return C.grep(c, args); const sub = Object.assign({}, c, { inp: r.n.gz.c || '' }); return C.grep(Object.assign(sub, { io: Object.assign({}, c.io, { inp: r.n.gz.c || '' }) }), args.slice(0, -1)); };

// ===================================================================== logrotate
const LR_OPTS = new Set(['daily', 'weekly', 'monthly', 'yearly', 'hourly', 'rotate', 'compress', 'nocompress', 'delaycompress', 'nodelaycompress', 'missingok', 'nomissingok', 'notifempty', 'ifempty', 'copytruncate', 'nocopytruncate', 'create', 'nocreate', 'size', 'maxsize', 'minsize', 'maxage', 'dateext', 'nodateext', 'sharedscripts', 'nosharedscripts', 'postrotate', 'prerotate', 'endscript', 'su', 'olddir', 'include', 'compresscmd', 'compressext', 'tabooext', 'firstaction', 'lastaction', 'dateformat', 'extension', 'mail', 'nomail', 'copy', 'shred', 'nodelay', 'renamecopy', 'start', 'createolddir', 'noolddir']);
function lrParse(H, file, user, errs, seen = new Set()) {
  const n = node(H, file); if (!n) { errs.push(`error: cannot stat ${file}: No such file or directory`); return []; }
  if (n.t === 'd') { const out = []; for (const k of kids(H, real(H, file))) { if (/\.(dpkg-old|dpkg-dist|disabled|bak|swp|rpmsave)$|~$/.test(k)) continue; out.push(...lrParse(H, real(H, file) + '/' + k, user, errs, seen)); } return out; }
  if ((n.m & 0o022) && file !== '/etc/logrotate.conf') { errs.push(`error: Ignoring ${basename(file)} because of bad file mode - must be 0644 or 0444.`); return []; }
  const blocks = [], own = []; const glob0 = { opts: {} }; let cur = null; let inScript = false; const L2 = (n.c || '').split('\n');
  L2.forEach((raw, i) => { const l = raw.trim(); const ln = i + 1; if (!l || l.startsWith('#')) return; if (inScript) { if (l === 'endscript') inScript = false; else cur.opts[inScript] = (cur.opts[inScript] || '') + l + '\n'; return; }
    if (l.endsWith('{')) { const pats = l.slice(0, -1).trim().split(/\s+/).filter(Boolean); cur = { pats, opts: Object.assign({}, glob0.opts), file, ln }; return; }
    if (l === '}') { if (cur) { blocks.push(cur); own.push(cur); } cur = null; return; }
    const [k, ...v] = l.split(/\s+/); const tgt = cur || glob0;
    if (k === 'include') { if (!cur) blocks.push(...lrParse(H, v[0], user, errs, seen)); return; }
    if (!LR_OPTS.has(k)) { errs.push(`error: ${file}:${ln} unknown option '${k}' -- ignoring line`); return; }
    if (k === 'postrotate' || k === 'prerotate' || k === 'firstaction' || k === 'lastaction') { inScript = k; return; }
    if (k === 'rotate' && !/^\d+$/.test(v[0] || '')) { errs.push(`error: ${file}:${ln} bad rotation count '${v[0] || ''}'`); return; }
    if ((k === 'size' || k === 'maxsize' || k === 'minsize') && isNaN(parseSize(v[0] || ''))) { errs.push(`error: ${file}:${ln} unknown unit '${v[0] || ''}'`); return; }
    tgt.opts[k] = v.length ? v.join(' ') : true; if (['daily', 'weekly', 'monthly', 'yearly', 'hourly'].includes(k)) { ['daily', 'weekly', 'monthly', 'yearly', 'hourly'].filter(x => x !== k).forEach(x => delete tgt.opts[x]); } });
  if (cur) errs.push(`error: ${file}:${L2.length} missing '}' at end of file`);
  for (const b of own) for (const p of b.pats) { if (seen.has(p)) errs.push(`error: ${b.file}:${b.ln} duplicate log entry for ${p}`); seen.add(p); }
  return blocks;
}
function lrRun(c, conf, o) {
  const H = c.H, L = c.L; const errs = []; const msgs = []; const blocks = lrParse(H, conf, c.user, errs);
  H.lrState = H.lrState || {};
  if (o.debug) msgs.push('warning: logrotate in debug mode does nothing except printing debug messages!  Consider using verbose mode (-v) instead if this is not what you want.\n', `reading config file ${conf}`, 'Reading state from file: /var/lib/logrotate/status', 'Allocating hash table for state file, size 64 entries', '', `Handling ${blocks.length} logs`);
  let rotated = 0;
  for (const b of blocks) {
    const O = b.opts; const freq = O.hourly ? 'hourly' : O.daily ? 'after 1 days' : O.weekly ? 'weekly' : O.monthly ? 'monthly' : O.yearly ? 'yearly' : 'weekly'; const cnt = O.rotate != null ? +O.rotate : 0;
    if (o.debug || o.verbose) msgs.push('', `rotating pattern: ${b.pats.join(' ')}  ${O.size ? `${parseSize(O.size)} bytes` : freq} ${O.notifempty ? 'empty log files are not rotated' : 'empty log files are rotated'}, ${O.maxsize ? `only log files >= ${parseSize(O.maxsize)} bytes are rotated, ` : ''}(${cnt} rotations), old logs are removed`);
    const files = b.pats.flatMap(p => { const g = glob(H, p, '/'); return g.length ? g : (/[*?]/.test(p) ? [] : [p]); });
    if (!files.length && !O.missingok) errs.push(`error: stat of ${b.pats[0]} failed: No such file or directory`);
    for (const f of files) {
      const n = node(H, f); if (!n) { if (!O.missingok) errs.push(`error: stat of ${f} failed: No such file or directory`); else if (o.debug) msgs.push(`considering log ${f}`, `  log ${f} does not exist -- skipping`); continue; }
      const last = H.lrState[f] != null ? H.lrState[f] : (Date.UTC(loc(L.now).getUTCFullYear(), loc(L.now).getUTCMonth(), loc(L.now).getUTCDate()) - TZ);
      const per = O.hourly ? 36e5 : O.daily ? 864e5 : O.monthly ? 30 * 864e5 : O.yearly ? 365 * 864e5 : 7 * 864e5;
      let due = o.force || (O.size ? fsz(n) > parseSize(O.size) : (L.now - last >= per)); if (O.maxsize && fsz(n) > parseSize(O.maxsize)) due = true; if (O.minsize && fsz(n) < parseSize(O.minsize)) due = false; if (O.notifempty && !fsz(n)) due = false;
      if (o.debug || o.verbose) { msgs.push(`considering log ${f}`, `  Now: ${fmt.isot(L.now).slice(0, 16)}`, `  Last rotated at ${fmt.isot(last).slice(0, 16)}`); msgs.push(due ? '  log needs rotating' : (O.notifempty && !fsz(n) ? '  log does not need rotating (log is empty)' : '  log does not need rotating (log has been rotated at ' + fmt.isot(last).slice(0, 16) + ', which is less than a day ago)')); }
      if (!due) continue;
      if (o.debug || o.verbose) msgs.push(`rotating log ${f}, log->rotateCount is ${cnt}`, `renaming ${f}.${cnt}${O.compress ? '.gz' : ''} to ${f}.${cnt + 1}${O.compress ? '.gz' : ''} (rotatecount ${cnt}, logstart 1, i ${cnt}),`, O.copytruncate ? `copying ${f} to ${f}.1\ntruncating ${f}` : `renaming ${f} to ${f}.1`, O.create ? `creating new ${f} mode = 0${(O.create.split(' ')[0] || '0640').replace(/^0/, '')} uid = ${n.u} gid = ${n.g}` : '');
      if (o.debug) continue;
      rotated++;
      const ext = O.compress ? '.gz' : '';
      // décalage des anciennes archives
      for (let k = cnt; k >= 1; k--) { for (const e of ['', '.gz']) { const src = `${f}.${k}${e}`; if (H.fs[src]) { if (k >= cnt) delete H.fs[src]; else { H.fs[`${f}.${k + 1}${e}`] = H.fs[src]; delete H.fs[src]; } } } }
      if (cnt === 0) { /* rotate 0 : on supprime */ }
      const old = clone(n); old.mt = L.now;
      if (O.copytruncate) { n.c = ''; delete n.sz; n.mt = L.now; } else { delete H.fs[real(H, f)]; for (const p of H.procs) if ((p.holds || []).includes(f) && !(O.postrotate && /reload|restart|USR1|HUP|kill/.test(O.postrotate))) { H.held = H.held || []; /* le processus écrit encore dans l'ancien inode, désormais f.1 */ } if (O.create !== undefined && O.create !== false) { const cp = String(O.create === true ? '' : O.create).split(' '); H.fs[f] = { t: 'f', m: cp[0] ? parseInt(cp[0], 8) : n.m, u: cp[1] ? (pw(H, cp[1]) || { uid: n.u }).uid : n.u, g: cp[2] ? (gr(H, cp[2]) || { gid: n.g }).gid : n.g, c: '', mt: L.now }; } }
      if (cnt > 0) { if (O.compress && !O.delaycompress) { old.bin = true; old.gz = { c: old.c, sz: old.sz }; old.sz = Math.max(40, Math.round(fsz(n.t ? old : old) * 0.09)); old.c = ''; H.fs[`${f}.1.gz`] = old; } else { H.fs[`${f}.1`] = old; if (O.compress && O.delaycompress && H.fs[`${f}.2`]) { const o2 = H.fs[`${f}.2`]; H.fs[`${f}.2.gz`] = Object.assign(o2, { bin: true, gz: { c: o2.c, sz: o2.sz }, sz: Math.max(40, Math.round(fsz(o2) * 0.09)), c: '' }); delete H.fs[`${f}.2`]; } } }
      void ext;
      H.lrState[f] = L.now;
      if (O.postrotate && /systemctl (reload|restart) ([\w.-]+)/.test(O.postrotate)) { const m = /systemctl (reload|restart) ([\w.-]+)/.exec(O.postrotate); const u = unitName(m[2]); if (H.svc[u] && H.svc[u].active === 'active' && m[1] === 'restart') { stopUnit(L, H, u); startUnit(L, H, u, {}); } }
    }
  }
  return { errs, msgs, rotated };
}
C.logrotate = (c, args) => {
  const o = opts(args, 's', { debug: 'd', force: 'f', verbose: 'v' }); const conf = o.args[0];
  if (!conf) { c.err('logrotate 3.22.0 - Copyright (C) 1995-2001 Red Hat, Inc.\nThis may be freely redistributed under the terms of the GNU General Public License\n\nUsage: logrotate [-dfv?] [-d|--debug] [-f|--force] [-m|--mail=command] [-s|--state=statefile] [--skip-state-lock] [-v|--verbose] [-l|--log=logfile] [--version] [-?|--help] [--usage] [OPTION...] <configfile>\n'); return 1; }
  if (!isRoot(c) && !o.f.has('d')) { c.err('error: error creating output file /var/lib/logrotate/status.tmp: Permission denied\n'); return 1; }
  const r = lrRun(c, norm(conf, c.cwd), { debug: o.f.has('d'), force: o.f.has('f'), verbose: o.f.has('v') });
  if (r.msgs.length) c.out(r.msgs.filter(x => x !== null).join('\n') + '\n');
  if (r.errs.length) c.err(r.errs.join('\n') + '\n');
  c.L.st.logrotate = (c.L.st.logrotate || []).concat({ host: c.H.name, conf, debug: o.f.has('d'), force: o.f.has('f'), errs: r.errs.length, rotated: r.rotated });
  return r.errs.length ? 1 : 0;
};
X.lrParse = lrParse;

// ===================================================================== cron
const CRON_RANGE = [[0, 59], [0, 23], [1, 31], [1, 12], [0, 7]], CRON_NAME = ['minute', 'hour', 'day of month', 'month', 'day of week'];
const MONN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], DOWN = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
function cronField(s, k) {
  const [lo, hi] = CRON_RANGE[k]; const set = new Set();
  for (const part of s.split(',')) {
    const m = /^(\*|[0-9a-z]+(?:-[0-9a-z]+)?)(?:\/(\d+))?$/i.exec(part); if (!m) return null;
    const val = v => { v = v.toLowerCase(); if (k === 3 && MONN.includes(v)) return MONN.indexOf(v) + 1; if (k === 4 && DOWN.includes(v)) return DOWN.indexOf(v); return /^\d+$/.test(v) ? +v : NaN; };
    let a, b; if (m[1] === '*') { a = lo; b = hi; } else { const r = m[1].split('-'); a = val(r[0]); b = r[1] != null ? val(r[1]) : a; if (m[2] && r[1] == null) b = hi; }
    if (isNaN(a) || isNaN(b) || a < lo || b > hi || a > b) return null;
    const st = m[2] ? +m[2] : 1; if (!st) return null; for (let x = a; x <= b; x += st) set.add(k === 4 && x === 7 ? 0 : x);
  }
  return set;
}
function cronLine(l, system) {
  const t = l.trim(); if (!t || t.startsWith('#')) return { skip: true }; if (/^[A-Za-z_][A-Za-z0-9_]*\s*=/.test(t)) return { env: t };
  const at = /^@(reboot|yearly|annually|monthly|weekly|daily|midnight|hourly)\s+(.*)$/.exec(t);
  let f, rest; if (at) { const map = { yearly: '0 0 1 1 *', annually: '0 0 1 1 *', monthly: '0 0 1 * *', weekly: '0 0 * * 0', daily: '0 0 * * *', midnight: '0 0 * * *', hourly: '0 * * * *', reboot: null }; if (!map[at[1]]) return { reboot: true, cmd: at[2] }; f = map[at[1]].split(' '); rest = at[2]; } else { const p = t.split(/\s+/); if (p.length < 6) return { err: 'bad ' + CRON_NAME[Math.min(p.length, 4)] }; f = p.slice(0, 5); rest = t.split(/\s+/).slice(5).join(' '); }
  const sets = []; for (let k = 0; k < 5; k++) { const s = cronField(f[k], k); if (!s) return { err: 'bad ' + CRON_NAME[k] }; sets.push(s); }
  let user = null, cmd = rest; if (system) { const m = /^(\S+)\s+(.*)$/.exec(rest); if (!m) return { err: 'bad username' }; user = m[1]; cmd = m[2]; }
  return { sets, user, cmd, star: f[2] === '*' || f[4] === '*' ? [f[2] === '*', f[4] === '*'] : [false, false] };
}
const cronMatch = (j, t) => { const d = loc(t); const [mi, h, dom, mo, dow] = j.sets; const domOk = dom.has(d.getUTCDate()), dowOk = dow.has(d.getUTCDay()); const dayOk = j.star[0] || j.star[1] ? domOk && dowOk : domOk || dowOk; return mi.has(d.getUTCMinutes()) && h.has(d.getUTCHours()) && mo.has(d.getUTCMonth() + 1) && dayOk; };
function cronJobs(H) {
  const jobs = [];
  const take = (file, user, system, ignored) => { const n = H.fs[file]; if (!n) return; lines(n.c || '').forEach((l, i) => { const r = cronLine(l, system); if (r.skip || r.env) return; jobs.push(Object.assign({ file, line: i + 1, user: system ? r.user : user, text: l, ignored }, r)); }); };
  for (const k of Object.keys(H.fs).filter(k => k.startsWith('/var/spool/cron/crontabs/'))) take(k, basename(k), false, null);
  take('/etc/crontab', null, true, null);
  for (const k of kids(H, '/etc/cron.d')) { const p = '/etc/cron.d/' + k; const n = H.fs[p]; let why = null; if (!/^[A-Za-z0-9_-]+$/.test(k)) why = 'nom de fichier ignoré par cron (seuls lettres, chiffres, - et _ ; pas de point)'; else if (n.u !== 0) why = 'WRONG FILE OWNER'; else if (n.m & 0o022) why = 'BAD FILE MODE'; else if (n.c && !n.c.endsWith('\n')) why = 'missing newline before EOF'; take(p, null, true, why); }
  return jobs;
}
X.cron = { cronLine, cronMatch, cronJobs };
C.crontab = (c, args) => {
  const H = c.H; const o = opts(args, 'u'); const who = o.v.u || c.user; if (o.v.u && !isRoot(c)) { c.err('must be privileged to use -u\n'); return 1; }
  const sp = '/var/spool/cron/crontabs/' + who;
  if (o.f.has('l')) { const n = H.fs[sp]; if (!n) { c.err(`no crontab for ${who}\n`); return 1; } c.out(n.c.replace(/^# DO NOT EDIT[^\n]*\n# \([^\n]*\n# \([^\n]*\n/, '')); return 0; }
  if (o.f.has('r')) { if (!H.fs[sp]) { c.err(`no crontab for ${who}\n`); return 1; } delete H.fs[sp]; return 0; }
  if (o.f.has('e')) { c.err(`(simulation) crontab -e ouvre un éditeur. Écris plutôt la table dans un fichier puis installe-la :\n  crontab -l > ma-table 2>/dev/null; echo "30 2 * * * /chemin/script.sh" >> ma-table; crontab ma-table\nou en une ligne : (crontab -l 2>/dev/null; echo "30 2 * * * /chemin/script.sh") | crontab -\n`); return 1; }
  const src = o.args[0]; let txt; if (!src || src === '-') txt = c.inp || ''; else { const r = readFile(c, src); if (r.err) { c.err(`${src}: ${r.err}\n`); return 1; } txt = r.c; }
  const errs = []; lines(txt).forEach((l, i) => { const r = cronLine(l, false); if (r.err) errs.push(`"${src && src !== '-' ? '/tmp/crontab.' + fakeB64(src, 6) : '-'}":${i}: ${r.err}`); });
  if (errs.length) { c.err(errs.join('\n') + '\nerrors in crontab file, can\'t install.\n'); return 1; }
  if (txt && !txt.endsWith('\n')) { c.err(`new crontab file is missing newline before EOF, can't install.\n`); return 1; }
  H.fs[sp] = { t: 'f', m: 0o600, u: (pw(H, who) || { uid: 0 }).uid, g: (gr(H, 'crontab') || { gid: 0 }).gid, c: `# DO NOT EDIT THIS FILE - edit the master and reinstall.\n# (${src && src !== '-' ? src : '-'} installed on ${fmt.date(c.L.now).replace(' CET', '')})\n# (Cron version -- $Id: crontab.c,v 2.13 1994/01/17 03:20:37 vixie Exp $)\n` + txt, mt: c.L.now };
  jlog(c.L, H, 'crontab', `(${who}) REPLACE (${who})`, 6); return 0;
};

Object.assign(X._, {BASEPKG, PK, cronJobs, cronMatch, installBins, lrParse });
})(typeof window !== 'undefined' ? window : globalThis);

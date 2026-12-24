/* Uptime · Relier les sites et les télétravailleurs (BTS SIO SISR) — simulateur, partie 2 : journal, unités systemd (dont les
   modèles « nom@.service »), processus, informations système, paquets (apt 3, dpkg). Copie du moteur de « btsservices ». */
(function (G) {
'use strict';
const X = G.BVP;
const { B, BUILTIN, BreakSig, C, CMD, DAY, ExitSig, MON, PATHDIRS, ShErr, TZ, basename, can, clone, dfRow, dirname, dispatch, fakeB64, fmt, fsz, gids, globRe, gname, gr,
  hash, hex, isRoot, isSudoer, kids, lines, loc, lpad, mkHome, mkc, mountUsed, node, norm, openWriter, opts, p2, pad, parse, parseSize, pw, readFile, real, runNode,
  runScript, traverse, uname, under } = X._;
const GB = 1073741824, MB = 1048576;

// ===================================================================== journald
const PRIO = ['emerg', 'alert', 'crit', 'err', 'warning', 'notice', 'info', 'debug'];
const logPid = (H, ident) => { const p = (H.procs || []).find(x => x.comm === ident || (x.cmd || '').split(' ')[0].endsWith('/' + ident)); return p ? p.pid : ident === 'sudo' ? H.nextPid++ : H.nextPid - 1; };
function jlog(L, H, ident, msg, prio = 6, o = {}) { if (L.mute) return; H.journal.push({ t: o.t || L.now, ident, pid: o.pid != null ? o.pid : (ident === 'systemd' ? 1 : ident === 'kernel' ? null : logPid(H, ident)), msg, prio, unit: o.unit || null, cat: o.cat || null }); if (H.journal.length > 4000) H.journal.splice(0, H.journal.length - 4000); }
X.jlog = jlog; X._.jlog = jlog;
const CAT = {
  failed: (u, r) => `Subject: Unit failed\nDefined-By: systemd\nSupport: SUPPORT\n\nThe unit ${u} has entered the 'failed' state with result '${r}'.`,
  startFailed: (u, j) => `Subject: A start job for unit ${u} has failed\nDefined-By: systemd\nSupport: SUPPORT\n\nA start job for unit ${u} has finished with a failure.\n\nThe job identifier is ${j} and the job result is failed.`,
  started: (u, j) => `Subject: A start job for unit ${u} has finished successfully\nDefined-By: systemd\nSupport: SUPPORT\n\nA start job for unit ${u} has finished successfully.\n\nThe job identifier is ${j}.`,
  exited: (u, s) => `An ExecStart= process belonging to unit ${u} has exited.\n\nThe process' exit code is 'exited' and its exit status is ${s}.`,
};
const jfmt = (H, e, o = {}) => { const head = o.cat ? '' : `${fmt.jr(e.t)} ${H.name} ${e.ident}${e.pid != null ? `[${e.pid}]` : ''}: `; let s = o.cat ? e.msg : head + e.msg; if (o.x && e.cat) s += '\n' + e.cat.replace(/SUPPORT/g, 'https://www.debian.org/support').split('\n').map(l => '░░ ' + l).join('\n'); return s; };
function parseSince(s, now) {
  if (!s) return null; const d0 = loc(now); const mid = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), d0.getUTCDate()) - TZ;
  if (s === 'today') return mid; if (s === 'yesterday') return mid - 864e5; if (s === 'now') return now; if (s === 'tomorrow') return mid + 864e5;
  let m = /^-?(\d+)\s*(s|sec|second|seconds|m|min|minutes?|h|hours?|d|days?)(\s+ago)?$/.exec(s.trim()); if (m) { const u = m[2][0] === 's' ? 1e3 : m[2][0] === 'm' ? 6e4 : m[2][0] === 'h' ? 36e5 : 864e5; return now - m[1] * u; }
  m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s.trim()); if (m) return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) - TZ;
  m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(s.trim()); if (m) return mid + (+m[1] * 3600 + +m[2] * 60 + +(m[3] || 0)) * 1000;
  return NaN;
}
X.parseSince = parseSince;
function canReadJournal(H, user) { if (user === 'root') return true; const gs = gids(H, user).map(g => gname(H, g)); return gs.includes('adm') || gs.includes('systemd-journal') || gs.includes('wheel'); }
C.journalctl = (c, args) => {
  const H = c.H; let units = [], prio = null, since = null, until = null, n = null, x = false, f = false, e = false, rev = false, grep = null, tags = [], kern = false, cat = false, quiet = false;
  for (let i = 0; i < args.length; i++) { let a = args[i]; const val = () => { if (a.includes('=')) return a.slice(a.indexOf('=') + 1); return args[++i]; };
    if (/^-[a-zA-Z]{2,}$/.test(a) && !/^-[nupStUg]$/.test(a)) { const fl = a.slice(1); let consumed = false; for (const ch of fl) { if (ch === 'x') x = true; else if (ch === 'e') e = true; else if (ch === 'f') f = true; else if (ch === 'r') rev = true; else if (ch === 'k') kern = true; else if (ch === 'q') quiet = true; else if (ch === 'b') {} else if (ch === 'u') { units.push(args[++i]); consumed = true; } else if (ch === 'n') { n = +args[++i]; consumed = true; } else if (ch === 'p') { prio = args[++i]; consumed = true; } } void consumed; continue; }
    if (a === '-u' || a.startsWith('--unit')) units.push(val()); else if (a === '-p' || a.startsWith('--priority')) prio = val(); else if (a === '-S' || a.startsWith('--since')) since = val(); else if (a === '-U' || a.startsWith('--until')) until = val(); else if (a === '-n' || a.startsWith('--lines')) n = +val(); else if (a === '-x' || a === '--catalog') x = true; else if (a === '-e' || a === '--pager-end') e = true; else if (a === '-f' || a === '--follow') f = true; else if (a === '-r' || a === '--reverse') rev = true; else if (a === '-g' || a.startsWith('--grep')) grep = val(); else if (a === '-t' || a.startsWith('--identifier')) tags.push(val()); else if (a === '-k' || a === '--dmesg') kern = true; else if (a === '-b' || a === '--boot' || a === '--no-pager' || a === '--no-hostname' || a === '-a') {} else if (a === '-o') { cat = args[++i] === 'cat'; } else if (a === '-q' || a === '--quiet') quiet = true;
    else if (a === '--disk-usage') { if (!canReadJournal(H, c.user)) { c.err('Hint: You are currently not seeing messages from other users and the system.\n'); } const sz = journalSize(H); c.out(`Archived and active journals take up ${fmt.hsize(sz).replace(/([KMG])$/, '.0$1').replace(/\.(\d)\.0/, '.$1')} in the file system.\n`); return 0; }
    else if (a.startsWith('--vacuum-size') || a.startsWith('--vacuum-time')) { if (!isRoot(c)) { c.err('Failed to vacuum: Permission denied\n'); return 1; } const v = val(); const lim = a.startsWith('--vacuum-size') ? parseSize(v) : null; let freed = 0; const arch = Object.keys(H.fs).filter(k => /^\/var\/log\/journal\/[^/]+\/system@.*\.journal$|user-1000@.*\.journal$/.test(k)).sort(); for (const k of arch) { if (lim != null && journalSize(H) <= lim) break; c.out(`Deleted archived journal ${k} (${fmt.hsize(fsz(H.fs[k]))}).\n`); freed += fsz(H.fs[k]); delete H.fs[k]; } c.out(`Vacuuming done, freed ${fmt.hsize(freed)} of archived journals from /var/log/journal/${H.machineId}.\n`); return 0; }
    else if (a === '--list-boots') { c.out(`IDX BOOT ID                          FIRST ENTRY                 LAST ENTRY\n  0 ${hex(H.name + 'boot', 32)} ${fmt.sys(H.boot)} ${fmt.sys(c.L.now)}\n`); return 0; }
    else if (a === '--verify') { c.out('PASS: /var/log/journal/' + H.machineId + '/system.journal\n'); return 0; }
    else if (a.startsWith('-')) { c.err(`journalctl: unrecognized option '${a}'\n`); return 1; } }
  let E = H.journal.slice();
  const full = canReadJournal(H, c.user);
  if (!full) { const u = pw(H, c.user); E = E.filter(e => e.uid === (u && u.uid)); }
  const ns = units.map(u => /\.(service|timer|socket|target|mount)$/.test(u) ? u : u + '.service');
  if (ns.length) E = E.filter(e => ns.some(u => e.unit === u || (globRe(u).test(e.unit || '') && /[*?]/.test(u))));
  if (kern) E = E.filter(e => e.ident === 'kernel');
  if (tags.length) E = E.filter(e => tags.includes(e.ident));
  if (prio != null) { const pr = s => { const k = PRIO.indexOf(s); return k >= 0 ? k : +s; }; const [a, b] = prio.split('..'); const lo = b != null ? pr(a) : 0, hi = b != null ? pr(b) : pr(a); E = E.filter(e => e.prio >= Math.min(lo, hi) && e.prio <= Math.max(lo, hi)); }
  if (since) { const t = parseSince(since, c.L.now); if (isNaN(t)) { c.err(`Failed to parse timestamp: ${since}\n`); return 1; } E = E.filter(e => e.t >= t); }
  if (until) { const t = parseSince(until, c.L.now); if (isNaN(t)) { c.err(`Failed to parse timestamp: ${until}\n`); return 1; } E = E.filter(e => e.t <= t); }
  if (grep) { const re = new RegExp(grep, /[A-Z]/.test(grep) ? '' : 'i'); E = E.filter(e => re.test(e.msg)); }
  if (n != null) E = E.slice(-n); else if (f) E = E.slice(-10); else if (e) E = E.slice(-1000);
  if (rev) E.reverse();
  c.L.st.journal = (c.L.st.journal || []); c.L.st.journal.push({ host: H.name, units: ns, prio, user: c.user, n: E.length });
  if (!full && !quiet) c.out('Hint: You are currently not seeing messages from other users and the system.\n      Users in groups \'adm\', \'systemd-journal\' can see all messages.\n      Pass -q to turn off this notice.\n');
  if (!E.length) { c.out('-- No entries --\n'); return 0; }
  c.out(E.map(en => jfmt(H, en, { x, cat })).join('\n') + '\n');
  if (f) c.err('(simulation : journalctl -f s\'arrête ici. Sur un vrai serveur, il attend les nouvelles lignes jusqu\'à Ctrl+C.)\n');
  return 0;
};
const journalSize = H => Object.keys(H.fs).filter(k => k.startsWith('/var/log/journal/')).reduce((s, k) => s + (H.fs[k].t === 'f' ? fsz(H.fs[k]) : 0), 0);
C.logger = (c, args) => { const o = opts(args, 'tp'); const msg = o.args.join(' ') || (c.inp || '').trim(); const pr = o.v.p ? PRIO.indexOf(o.v.p.split('.').pop()) : 5; jlog(c.L, c.H, o.v.t || c.user, msg, pr < 0 ? 5 : pr, { uid: (pw(c.H, c.user) || {}).uid }); const last = c.H.journal[c.H.journal.length - 1]; last.uid = (pw(c.H, c.user) || {}).uid; return 0; };
C.dmesg = (c) => { if (!isRoot(c)) { c.err('dmesg: read kernel buffer failed: Operation not permitted\n'); return 1; } const E = c.H.journal.filter(e => e.ident === 'kernel'); c.out(E.map(e => `[${lpad(((e.t - c.H.boot) / 1000).toFixed(6), 12)}] ${e.msg}`).join('\n') + '\n'); return 0; };

// ===================================================================== unités systemd
const UNITDIRS = ['/etc/systemd/system', '/run/systemd/system', '/usr/lib/systemd/system'];
const ALIASU = { 'bind9.service': 'named.service', 'sshd.service': 'ssh.service', 'chronyd.service': 'chrony.service' };
const unitName = s0 => { const u = unitName0(s0); return ALIASU[u] || u; };
const unitName0 = s => /\.(service|timer|socket|target|mount|path|slice)$/.test(s) ? s : s + '.service';
function unitPath(H, name) { for (const d of UNITDIRS) { const p = d + '/' + name; const n = node(H, p); if (n && n.t === 'f') { if (n.t === 'l' && n.to === '/dev/null') return null; return p; } const ln = H.fs[p]; if (ln && ln.t === 'l' && ln.to === '/dev/null') return '/dev/null'; } const at = /^([^@]+@)[^.]+(\..+)$/.exec(name); return at && at[2] ? unitPath(H, at[1] + at[2]) : null; }
function iniParse(txt) { const o = {}; let sec = ''; for (let l of (txt || '').split('\n')) { l = l.trim(); if (!l || l[0] === '#' || l[0] === ';') continue; const m = /^\[(.+)\]$/.exec(l); if (m) { sec = m[1]; o[sec] = o[sec] || {}; continue; } const e = l.indexOf('='); if (e < 0) { (o[sec] = o[sec] || {}).__bad = (o[sec].__bad || []).concat(l); continue; } const k = l.slice(0, e).trim(), v = l.slice(e + 1).trim(); o[sec] = o[sec] || {}; if (o[sec][k] != null && /^(ExecStart|ExecStartPre|ExecStartPost|Environment|OnCalendar|After|Wants|Requires)$/.test(k)) o[sec][k] = [].concat(o[sec][k], v); else o[sec][k] = v; } return o; }
X.iniParse = iniParse;
// contenu effectif d'une unité (fichier + drop-ins)
function unitText(H, name) { const p = unitPath(H, name); if (!p || p === '/dev/null') return null; let t = H.fs[real(H, p)].c || ''; const ins = /@([^.]+)\./.exec(name); if (ins) t = t.replace(/%[iI]/g, ins[1]); const dd = '/etc/systemd/system/' + name + '.d'; for (const k of Object.keys(H.fs).filter(k => k.startsWith(dd + '/') && k.endsWith('.conf')).sort()) t += '\n' + H.fs[k].c; return t; }
function unitFiles(H) { const s = new Set(); for (const d of UNITDIRS) for (const k of kids(H, d)) if (/\.(service|timer|socket|target)$/.test(k) && H.fs[d + '/' + k].t !== 'd') s.add(k); return [...s].sort(); }
const svcOf = (H, name) => H.svc[name] || (H.svc[name] = { active: 'inactive', sub: 'dead', since: null });
function isEnabled(H, name) {
  const t = unitText(H, name); if (unitPath(H, name) === '/dev/null') return 'masked'; if (t == null) return null;
  const ini = iniParse(t); const wb = ini.Install && ini.Install.WantedBy; if (!wb) { if (/\.socket$|\.timer$/.test(name)) return 'disabled'; return 'static'; }
  for (const tg of [].concat(wb)) for (const w of tg.split(/\s+/)) if (H.fs[`/etc/systemd/system/${w}.wants/${name}`]) return 'enabled';
  return 'disabled';
}
X.isEnabled = isEnabled;
const unitChanged = (H, name) => { const s = H.svc[name]; const t = unitText(H, name); return s && s.loaded != null && t != null && s.loaded !== t; };
const reloadWarn = (c, name) => unitChanged(c.H, name) ? `Warning: The unit file, source configuration file or drop-ins of ${name} changed on disk. Run 'systemctl daemon-reload' to reload units.\n` : '';
const newPid = H => H.nextPid++;
const jobId = L => (L.job = (L.job || 1480) + 1);
function killUnitProcs(H, name) { H.procs = H.procs.filter(p => p.svc !== name); H.held = (H.held || []).filter(h => H.procs.some(p => p.pid === h.pid)); }
// démarrage d'une unité : renvoie { ok, msg? }
function startUnit(L, H, name, o = {}) {
  const t = H.svc[name] && H.svc[name].loaded != null ? H.svc[name].loaded : unitText(H, name);
  const s = svcOf(H, name); if (s.loaded == null) s.loaded = unitText(H, name);
  const ini = iniParse(t); const sv = ini.Service || {}; const desc = (ini.Unit && ini.Unit.Description) || name; const job = jobId(L);
  const sys = (m, p = 6, extra = {}) => jlog(L, H, 'systemd', m, p, Object.assign({ unit: name, pid: 1 }, extra));
  if (/\.timer$/.test(name)) { s.active = 'active'; s.sub = 'waiting'; s.since = L.now; sys(`Started ${name} - ${desc}.`, 6, { cat: CAT.started(name, job) }); return { ok: true }; }
  if (/\.target$/.test(name)) { s.active = 'active'; s.sub = 'active'; s.since = L.now; return { ok: true }; }
  if (s.active === 'active' && !o.restart) return { ok: true };
  sys(`Starting ${name} - ${desc}...`, 6);
  const kind = KINDS[name] || KINDS.generic;
  const r = kind.start(L, H, name, ini, o);
  s.invocation = hex(name + L.now, 32); s.lastStart = L.now; s.result = null;
  if (r.ok) {
    s.active = 'active'; s.sub = r.sub || 'running'; s.since = L.now; s.mainPid = r.pid || null; s.exec = r.exec || null; s.failSince = null;
    sys(`Started ${name} - ${desc}.`, 6, { cat: CAT.started(name, job) });
    if (r.sub === 'dead') { s.active = 'inactive'; sys(`${name}: Deactivated successfully.`, 6); }
    return { ok: true };
  }
  s.active = 'failed'; s.sub = 'failed'; s.since = L.now; s.result = r.result || 'exit-code'; s.mainPid = null; s.exec = r.exec || null; s.failSince = L.now;
  if (r.restarts) { for (let k = 1; k <= 5; k++) { sys(`${name}: Scheduled restart job, restart counter is at ${k}.`, 6); } sys(`${name}: Start request repeated too quickly.`, 4); }
  if (r.code) sys(`${name}: ${r.control ? 'Control process' : 'Main process'} exited, code=exited, status=${r.code}`, r.code.startsWith('0') ? 6 : 5, { cat: CAT.exited(name, r.code) });
  sys(`${name}: Failed with result '${s.result}'.`, 4, { cat: CAT.failed(name, s.result) });
  sys(`Failed to start ${name} - ${desc}.`, 3, { cat: CAT.startFailed(name, job) });
  return { ok: false, control: r.control, result: s.result, silent: r.silent };
}
function stopUnit(L, H, name) { const s = svcOf(H, name); const ini = iniParse(s.loaded || unitText(H, name)); const desc = (ini.Unit && ini.Unit.Description) || name; if (s.active === 'inactive') return; jlog(L, H, 'systemd', `Stopping ${name} - ${desc}...`, 6, { unit: name, pid: 1 }); const k = KINDS[name]; if (k && k.stop) k.stop(L, H, name); killUnitProcs(H, name); s.active = 'inactive'; s.sub = 'dead'; s.since = L.now; s.mainPid = null; jlog(L, H, 'systemd', `${name}: Deactivated successfully.`, 6, { unit: name, pid: 1 }); jlog(L, H, 'systemd', `Stopped ${name} - ${desc}.`, 6, { unit: name, pid: 1 }); }
X.startUnit = startUnit; X.stopUnit = stopUnit;
// ports écoutés par d'autres processus
const portBusy = (H, port, except) => H.procs.find(p => p.svc !== except && (p.ports || []).some(x => x.port === port && x.proto === 'tcp'));
const VSZ = { systemd: 22068, 'systemd-journal': 41352, 'systemd-logind': 18592, 'systemd-timesyn': 91024, cron: 6672, sshd: 11804, nginx: 13660, cupsd: 31220 };
const vszOf = p => p.vsz && p.vsz !== 20000 ? p.vsz : Math.max(p.rss + 2400, VSZ[p.comm] || p.rss * 2 + 9000);
const mkProc = (H, o) => { const p = Object.assign({ pid: newPid(H), ppid: 1, user: 'root', cpu: 0, mem: 0.1, rss: 4000, vsz: null, stat: 'Ss', start: H.L ? H.L.now : 0, tty: '?', nice: 0 }, o); H.procs.push(p); return p; };
X.mkProc = mkProc;
// ---------------------------------------------------------------- comportements des services
const KINDS = {};
X.KINDS = KINDS;
KINDS.generic = {
  start(L, H, name, ini) {
    const sv = ini.Service || {}; const ty = sv.Type || 'simple'; const exs = [].concat(sv.ExecStart || []); if (!exs.length) { jlog(L, H, 'systemd', `${name}: Service has no ExecStart=, ExecStop=, or SuccessAction=. Refusing.`, 3, { unit: name, pid: 1 }); return { ok: false, result: 'resources' }; }
    const user = sv.User || 'root';
    if (sv.WorkingDirectory && !node(H, sv.WorkingDirectory.replace(/^-/, ''))) { const pid = H.nextPid++; jlog(L, H, '(' + name.split('.')[0].slice(0, 15) + ')', `${name}: Changing to the requested working directory failed: No such file or directory`, 3, { unit: name, pid }); jlog(L, H, '(' + name.split('.')[0].slice(0, 15) + ')', `${name}: Failed at step CHDIR spawning ${exs[0].split(/\s+/)[0]}: No such file or directory`, 3, { unit: name, pid }); return { ok: false, code: '200/CHDIR', restarts: /always|on-failure/.test(sv.Restart || '') }; }
    if (sv.EnvironmentFile) { const ef = sv.EnvironmentFile; if (!ef.startsWith('-') && !node(H, ef)) { jlog(L, H, 'systemd', `${name}: Failed to load environment files: No such file or directory`, 3, { unit: name, pid: 1 }); jlog(L, H, 'systemd', `${name}: Failed to spawn 'start' task: No such file or directory`, 3, { unit: name, pid: 1 }); return { ok: false, result: 'resources' }; } }
    let code = 0, lastExe = '';
    for (const ex of exs) { const parts = ex.replace(/^[-@+!]+/, '').split(/\s+/); const exe = parts[0]; lastExe = exe; const n = node(H, exe);
      if (!exe.startsWith('/')) { jlog(L, H, 'systemd', `/etc/systemd/system/${name}:${(unitText(H, name) || '').split('\n').findIndex(l => /^ExecStart=/.test(l)) + 1}: Neither a valid executable name nor an absolute path: ${exe}`, 3, { unit: name, pid: 1 }); return { ok: false, result: 'resources' }; }
      if (!n || !can(H, user, real(H, exe), 'x')) { const pid = H.nextPid++; jlog(L, H, '(' + basename(exe).slice(0, 13) + ')', `${name}: Unable to locate executable '${exe}': ${n ? 'Permission denied' : 'No such file or directory'}`, 3, { unit: name, pid }); jlog(L, H, '(' + basename(exe).slice(0, 13) + ')', `${name}: Failed at step EXEC spawning ${exe}: ${n ? 'Permission denied' : 'No such file or directory'}`, 3, { unit: name, pid }); return { ok: false, code: '203/EXEC', restarts: /always|on-failure/.test(sv.Restart || '') }; }
      if (H.fs[real(H, exe)].bin) continue;
      // script : exécuté pour de vrai par l'interpréteur
      let out = ''; const pid = H.nextPid++; const ident = basename(exe);
      const ctx = { L, H, S: null, user, cwd: sv.WorkingDirectory || (user === 'root' ? '/' : (pw(H, user) || {}).home || '/'), vars: { HOME: user === 'root' ? '/root' : (pw(H, user) || {}).home, USER: user, PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin' }, args: [exe, ...parts.slice(1)], funcs: {}, last: 0, umask: 0o022 };
      const io = { out: t => { out += t; }, err: t => { out += t; } };
      const c = mkc(ctx, io, [exe], {});
      code = runScript(c, real(H, exe), parts.slice(1), exe);
      for (const l of lines(out)) jlog(L, H, ident, l, 6, { unit: name, pid });
      if (code !== 0) return { ok: false, code: `${code}/${code === 1 ? 'FAILURE' : code === 2 ? 'INVALIDARGUMENT' : code === 126 ? 'NOPERMISSION' : code === 127 ? 'NOTINSTALLED' : 'n/a'}`, exec: { pid, exe: ex, code }, result: 'exit-code' };
      L.st.ran = L.st.ran || []; L.st.ran.push({ host: H.name, unit: name, t: L.now, code });
    }
    if (ty === 'oneshot') return { ok: true, sub: sv.RemainAfterExit === 'yes' ? 'exited' : 'dead', exec: { exe: exs[0], code: 0 } };
    const p = mkProc(H, { user, cmd: exs[0], comm: basename(lastExe), svc: name }); return { ok: true, pid: p.pid };
  },
};
const simpleKind = (comm, cmd, extra = {}) => ({ start(L, H, name) { const p = mkProc(H, Object.assign({ cmd, comm, svc: name }, extra)); return { ok: true, pid: p.pid }; } });
KINDS['cron.service'] = simpleKind('cron', '/usr/sbin/cron -f');
KINDS['systemd-journald.service'] = simpleKind('systemd-journal', '/usr/lib/systemd/systemd-journald', { mem: 0.6, rss: 24000 });
KINDS['systemd-logind.service'] = simpleKind('systemd-logind', '/usr/lib/systemd/systemd-logind');
KINDS['systemd-timesyncd.service'] = simpleKind('systemd-timesyn', '/usr/lib/systemd/systemd-timesyncd', { user: 'systemd-timesync' });
KINDS['dbus.service'] = simpleKind('dbus-daemon', '/usr/bin/dbus-daemon --system --address=systemd: --nofork --nopidfile --systemd-activation --syslog-only', { user: 'messagebus' });

// ===================================================================== systemctl
const DOT = s => s.active === 'active' ? '●' : s.active === 'failed' ? '×' : s.active === 'reloading' ? '↻' : '○';
function upStr(up) { const d = Math.floor(up / 864e5), hh = Math.floor(up % 864e5 / 36e5), mm = Math.floor(up % 36e5 / 6e4); return `${d ? d + ' day' + (d > 1 ? 's' : '') + ', ' : ''}${lpad(hh, 2)}:${p2(mm)}`; }
function dur(ms) { const s = Math.max(0, Math.floor(ms / 1000)); const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60; return [d ? d + (d > 1 ? ' days' : ' day') : '', h ? h + 'h' : '', m ? m + 'min' : '', !d && !h && ss ? ss + 's' : ''].filter(Boolean).join(' ') || '0s'; }
function statusText(c, name, withLog = true) {
  const H = c.H, L = c.L; const p = unitPath(H, name);
  if (p === '/dev/null') return `○ ${name}\n     Loaded: masked (Reason: Unit ${name} is masked.)\n     Active: inactive (dead)\n`;
  const t = unitText(H, name); const s = svcOf(H, name); if (s.loaded == null && t != null) s.loaded = t;
  const ini = iniParse(s.loaded || t); const desc = (ini.Unit && ini.Unit.Description) || name; const en = isEnabled(H, name);
  const preset = 'enabled';
  let o = `${DOT(s)} ${name} - ${desc}\n     Loaded: loaded (${p}; ${en}; preset: ${preset})\n`;
  const drop = Object.keys(H.fs).filter(k => k.startsWith('/etc/systemd/system/' + name + '.d/') && k.endsWith('.conf')).map(k => basename(k)); if (drop.length) o += `    Drop-In: /etc/systemd/system/${name}.d\n             └─${drop.join(', ')}\n`;
  const ago = s.since ? `; ${fmt.ago(L.now - s.since)}` : '';
  if (s.active === 'active') o += `     Active: active (${s.sub}) since ${fmt.sys(s.since)}${ago}\n`;
  else if (s.active === 'failed') o += `     Active: failed (Result: ${s.result}) since ${fmt.sys(s.since)}${ago}\n`;
  else o += `     Active: inactive (dead)${s.since ? ` since ${fmt.sys(s.since)}${ago}` : ''}\n`;
  if (s.invocation && s.active !== 'inactive') o += ` Invocation: ${s.invocation}\n`;
  if (ini.Unit && ini.Unit.Documentation) o += `       Docs: ${ini.Unit.Documentation}\n`;
  const sv = ini.Service || {};
  if (name === 'nginx.service' && s.exec) { if (s.exec.pre) o += `    Process: ${s.exec.pre} ExecStartPre=/usr/sbin/nginx -t -q -g daemon on; master_process on; (code=exited, status=${s.exec.fail && !s.exec.start ? '1/FAILURE' : '0/SUCCESS'})\n`; if (s.exec.start) o += `    Process: ${s.exec.start} ExecStart=/usr/sbin/nginx -g daemon on; master_process on; (code=exited, status=${s.exec.fail ? '1/FAILURE' : '0/SUCCESS'})\n`; }
  else if (s.exec && s.exec.exe) o += `    Process: ${s.exec.pid || s.mainPid || 0} ExecStart=${s.exec.exe} (code=exited, status=${s.exec.code ? s.exec.code + '/FAILURE' : '0/SUCCESS'})\n`;
  if (s.active === 'active' && s.mainPid) { const ps = H.procs.filter(x => x.svc === name); const mp = H.procs.find(x => x.pid === s.mainPid);
    o += `   Main PID: ${s.mainPid} (${mp ? mp.comm : '?'})\n      Tasks: ${ps.length} (limit: 4596)\n     Memory: ${(ps.reduce((a, x) => a + x.rss, 0) / 1024).toFixed(1)}M (peak: ${(ps.reduce((a, x) => a + x.rss, 0) / 1024 * 1.3).toFixed(1)}M)\n        CPU: ${40 + hash(name) % 900}ms\n     CGroup: /system.slice/${name}\n`;
    ps.forEach((x, k) => { o += `             ${k === ps.length - 1 ? '└─' : '├─'}${x.pid} ${/^[^\s/]+:/.test(x.cmd) ? `"${x.cmd}"` : x.cmd}\n`; }); }
  else if (s.active === 'failed') o += `        CPU: ${12 + hash(name) % 40}ms\n`;
  if (withLog) { const E = H.journal.filter(e => e.unit === name).slice(-10); if (E.length && canReadJournal(H, c.user)) o += '\n' + E.map(e => jfmt(H, e)).join('\n') + '\n'; }
  return o;
}
X.statusText = statusText;
function listUnits(c, args) {
  const H = c.H; const failed = args.includes('--failed') || args.includes('--state=failed'); const typ = (args.find(a => a.startsWith('--type=')) || '').slice(7) || (args.includes('-t') ? args[args.indexOf('-t') + 1] : '');
  let names = unitFiles(H).filter(n => !/@\.service$/.test(n)); names = names.filter(n => !typ || n.endsWith('.' + typ));
  let rows = names.map(n => { const s = svcOf(H, n); const ini = iniParse(s.loaded || unitText(H, n)); return { n, load: 'loaded', act: s.active, sub: s.sub, desc: (ini.Unit && ini.Unit.Description) || n }; });
  if (failed) rows = rows.filter(r => r.act === 'failed'); else if (!args.includes('--all') && !args.includes('-a')) rows = rows.filter(r => r.act !== 'inactive');
  const w = Math.max(10, ...rows.map(r => r.n.length + 2));
  let o = `  ${pad('UNIT', w)} LOAD   ACTIVE SUB     DESCRIPTION\n`;
  for (const r of rows) o += `${r.act === 'failed' ? '●' : ' '} ${pad(r.n, w)} ${pad(r.load, 6)} ${pad(r.act, 6)} ${pad(r.sub, 7)} ${r.desc}\n`;
  o += `\nLegend: LOAD   → Reflects whether the unit definition was properly loaded.\n        ACTIVE → The high-level unit activation state, i.e. generalization of SUB.\n        SUB    → The low-level unit activation state, values depend on unit type.\n\n${rows.length} loaded units listed.${failed ? '' : ' Pass --all to see loaded but inactive units, too.'}\nTo show all installed unit files use 'systemctl list-unit-files'.\n`;
  if (!rows.length && failed) o = `  UNIT LOAD ACTIVE SUB DESCRIPTION\n\n0 loaded units listed.\n`;
  return o;
}
C.systemctl = (c, args) => {
  const H = c.H, L = c.L; const flags = args.filter(a => a.startsWith('-')); let rest = args.filter(a => !a.startsWith('-'));
  if (args.includes('-t')) { const v = args[args.indexOf('-t') + 1]; rest = rest.filter(x => x !== v); }
  const verb = rest[0] || 'list-units'; const units = rest.slice(1).map(unitName); const now = flags.includes('--now'); const quiet = flags.includes('-q') || flags.includes('--quiet');
  const priv = ['start', 'stop', 'restart', 'reload', 'enable', 'disable', 'daemon-reload', 'mask', 'unmask', 'reset-failed', 'try-restart', 'reload-or-restart', 'kill', 'edit', 'set-default', 'reboot', 'poweroff'];
  if (priv.includes(verb) && !isRoot(c)) { if (verb === 'daemon-reload') { c.err('Failed to reload daemon: Interactive authentication required.\n'); return 1; } if (verb === 'enable' || verb === 'disable') { c.err(`Failed to ${verb} unit: Interactive authentication required.\n`); return 1; } c.err(`Failed to ${verb.replace(/-/g, ' ')} ${units[0] || ''}: Interactive authentication required.\nSee system logs and 'systemctl status ${units[0] || ''}' for details.\n`); return 1; }
  const exists = u => unitText(H, u) != null || unitPath(H, u) === '/dev/null';
  L.st.sysctl = L.st.sysctl || []; L.st.sysctl.push({ host: H.name, verb, units, user: c.user });
  switch (verb) {
    case 'status': { if (!units.length) { const f = unitFiles(H).filter(n => svcOf(H, n).active === 'failed').length; c.out(`● ${H.name}\n    State: ${f ? 'degraded' : 'running'}\n    Units: ${unitFiles(H).length} loaded (incl. loaded aliases)\n     Jobs: 0 queued\n   Failed: ${f} units\n    Since: ${fmt.sys(H.boot)}; ${fmt.ago(L.now - H.boot)}\n  systemd: 257.9-1~deb13u1\n   CGroup: /\n`); return 0; }
      let code = 0; units.forEach((u, k) => { if (!exists(u)) { c.err(`Unit ${u} could not be found.\n`); code = 4; return; } c.out((k ? '\n' : '') + reloadWarn(c, u) + statusText(c, u)); const s = svcOf(H, u); if (s.active !== 'active') code = 3; }); return code; }
    case 'start': case 'restart': case 'try-restart': case 'reload-or-restart': {
      let code = 0;
      for (const u of units) { if (!exists(u)) { c.err(`Failed to ${verb === 'start' ? 'start' : 'restart'} ${u}: Unit ${u} not found.\n`); code = 5; continue; } if (unitPath(H, u) === '/dev/null') { c.err(`Failed to ${verb} ${u}: Unit ${u} is masked.\n`); code = 1; continue; }
        c.out(reloadWarn(c, u)); const s = svcOf(H, u); if (verb === 'try-restart' && s.active !== 'active') continue;
        if (verb !== 'start' && s.active === 'active') stopUnit(L, H, u); else if (s.active === 'failed') killUnitProcs(H, u);
        const r = startUnit(L, H, u, { restart: verb !== 'start' }); H.procs.filter(p => p.svc === u && !p.start).forEach(p => { p.start = L.now; });
        if (!r.ok) { if (r.result === 'resources') { c.err(`Job for ${u} failed because of unavailable resources or another system error.\nSee "systemctl status ${u}" and "journalctl -xeu ${u}" for details.\n`); code = 1; } else if (r.control) { c.err(`Job for ${u} failed because the control process exited with error code.\nSee "systemctl status ${u}" and "journalctl -xeu ${u}" for details.\n`); code = 1; } else if (/oneshot/.test((iniParse(unitText(H, u)).Service || {}).Type || '')) { c.err(`Job for ${u} failed because the control process exited with error code.\nSee "systemctl status ${u}" and "journalctl -xeu ${u}" for details.\n`); code = 1; } }
      }
      return code; }
    case 'stop': { for (const u of units) { if (!exists(u)) { c.err(`Failed to stop ${u}: Unit ${u} not loaded.\n`); return 5; } c.out(reloadWarn(c, u)); stopUnit(L, H, u); } return 0; }
    case 'reload': { for (const u of units) { const s = svcOf(H, u); if (s.active !== 'active') { c.err(`Failed to reload ${u}: Job type reload is not applicable for unit ${u}.\n`); return 1; } const k = KINDS[u]; if (!k || !k.reload) { c.err(`Failed to reload ${u}: Job type reload is not applicable for unit ${u}.\n`); return 1; } const r = k.reload(L, H, u); const desc = (iniParse(s.loaded).Unit || {}).Description || u; jlog(L, H, 'systemd', `Reloading ${u} - ${desc}...`, 6, { unit: u, pid: 1 }); if (!r.ok) { for (const l of lines(r.err)) jlog(L, H, k.ident || u.split('.')[0], l, 3, { unit: u }); jlog(L, H, 'systemd', `${u}: Control process exited, code=exited, status=${u === 'ssh.service' ? '255/EXCEPTION' : '1/FAILURE'}`, 5, { unit: u, pid: 1 }); jlog(L, H, 'systemd', `Reload failed for ${u} - ${desc}.`, 3, { unit: u, pid: 1 }); c.err(`Job for ${u} failed because the control process exited with error code.\nSee "systemctl status ${u}" and "journalctl -xeu ${u}" for details.\n`); return 1; } jlog(L, H, 'systemd', `Reloaded ${u} - ${desc}.`, 6, { unit: u, pid: 1 }); L.st.reloads = (L.st.reloads || []).concat({ host: H.name, unit: u, t: L.now }); } return 0; }
    case 'enable': case 'disable': {
      let code = 0;
      for (const u of units) { if (!exists(u)) { c.err(`Failed to ${verb} unit: Unit ${u} does not exist\n`); code = 1; continue; } const ini = iniParse(unitText(H, u)); const wb = ini.Install && ini.Install.WantedBy;
        if (!wb) { c.out(`The unit files have no installation config (WantedBy=, RequiredBy=, UpheldBy=,\nAlso=, or Alias= settings in the [Install] section, and DefaultInstance= for\ntemplate units). This means they are not meant to be enabled or disabled using systemctl.\n \nPossible reasons for having these kinds of units are:\n• A unit may be statically enabled by being symlinked from another unit's\n  .wants/, .requires/, or .upholds/ directory.\n• A unit's purpose may be to act as a helper for some other unit which has\n  a requirement dependency on it.\n• A unit may be started when needed via activation (socket, path, timer,\n  D-Bus, udev, scripted systemctl call, ...).\n• In case of template units, the unit is meant to be enabled with some\n  instance name specified.\n`); continue; }
        const sysv = H.fs['/etc/init.d/' + u.replace(/\.service$/, '')];
        if (sysv) c.out(`Synchronizing state of ${u} with SysV service script with /usr/lib/systemd/systemd-sysv-install.\nExecuting: /usr/lib/systemd/systemd-sysv-install ${verb} ${u.replace(/\.service$/, '')}\n`);
        for (const tg of String(wb).split(/\s+/)) { const lp = `/etc/systemd/system/${tg}.wants/${u}`; const src = unitPath(H, u);
          if (verb === 'enable') { if (!H.fs[`/etc/systemd/system/${tg}.wants`]) H.fs[`/etc/systemd/system/${tg}.wants`] = { t: 'd', m: 0o755, u: 0, g: 0, mt: L.now }; if (!H.fs[lp]) { H.fs[lp] = { t: 'l', m: 0o777, u: 0, g: 0, to: src, mt: L.now }; c.err(`Created symlink '${lp}' → '${src}'.\n`); } }
          else if (H.fs[lp]) { delete H.fs[lp]; c.err(`Removed '${lp}'.\n`); } }
        if (now) { if (verb === 'enable') { const r = startUnit(L, H, u, {}); H.procs.filter(p => p.svc === u && !p.start).forEach(p => { p.start = L.now; }); if (!r.ok) { c.err(`Job for ${u} failed because the control process exited with error code.\nSee "systemctl status ${u}" and "journalctl -xeu ${u}" for details.\n`); code = 1; } } else stopUnit(L, H, u); }
      }
      return code; }
    case 'is-active': { let code = 0; for (const u of units) { const s = exists(u) ? svcOf(H, u) : { active: 'inactive' }; if (!quiet) c.out(s.active + '\n'); if (s.active !== 'active') code = 3; } return code; }
    case 'is-failed': { let code = 1; for (const u of units) { const s = svcOf(H, u); if (!quiet) c.out((s.active === 'failed' ? 'failed' : s.active) + '\n'); if (s.active === 'failed') code = 0; } return code; }
    case 'is-enabled': { let code = 0; for (const u of units) { const e = isEnabled(H, u); if (e == null) { c.err(`Failed to get unit file state for ${u}: No such file or directory\n`); code = 1; continue; } if (!quiet) c.out(e + '\n'); if (e !== 'enabled' && e !== 'static') code = 1; } return code; }
    case 'list-units': return (c.out(listUnits(c, args)), 0);
    case 'list-unit-files': { const names = unitFiles(H).filter(n => !units.length || globRe(units[0]).test(n) || n === units[0]); const w = Math.max(...names.map(n => n.length)) + 1; c.out(`${pad('UNIT FILE', w)} STATE    PRESET\n` + names.map(n => `${pad(n, w)} ${pad(isEnabled(H, n), 8)} ${/\.target$/.test(n) ? '-' : 'enabled'}`).join('\n') + `\n\n${names.length} unit files listed.\n`); return 0; }
    case 'daemon-reload': { for (const n of unitFiles(H)) { const s = H.svc[n]; if (s) s.loaded = unitText(H, n); } jlog(L, H, 'systemd', 'Reloading requested from client PID ' + (H.nextPid++) + ' (\'systemctl\') (unit session-3.scope)...', 6); jlog(L, H, 'systemd', 'Reloading...', 6); jlog(L, H, 'systemd', `Reloading finished in ${80 + hash(String(L.now)) % 120} ms.`, 6); L.st.dreload = (L.st.dreload || 0) + 1; return 0; }
    case 'cat': { for (const u of units) { const p = unitPath(H, u); if (!p) { c.err(`No files found for ${u}.\n`); return 1; } c.out(`# ${p}\n${H.fs[real(H, p)].c}`); const dd = '/etc/systemd/system/' + u + '.d'; for (const k of Object.keys(H.fs).filter(k => k.startsWith(dd + '/')).sort()) c.out(`\n# ${k}\n${H.fs[k].c}`); } return 0; }
    case 'show': { const pi = args.indexOf('-p'); const prop = pi >= 0 ? args[pi + 1] : (args.find(a => a.startsWith('--property=')) || '').slice(11); const u = units.find(x => x !== unitName(prop)) || units[0]; const s = svcOf(H, u); const ini = iniParse(unitText(H, u)); const P = { ActiveState: s.active, SubState: s.sub, MainPID: s.mainPid || 0, UnitFileState: isEnabled(H, u), Restart: (ini.Service || {}).Restart || 'no', User: (ini.Service || {}).User || '', ExecMainStatus: s.active === 'failed' ? 1 : 0, Result: s.result || 'success', Description: (ini.Unit || {}).Description || u, FragmentPath: unitPath(H, u) }; const ks = prop ? prop.split(',') : Object.keys(P); c.out(ks.map(k => args.includes('--value') ? String(P[k]) : `${k}=${P[k] != null ? P[k] : ''}`).join('\n') + '\n'); return 0; }
    case 'mask': { for (const u of units) { const lp = '/etc/systemd/system/' + u; H.fs[lp] = { t: 'l', m: 0o777, u: 0, g: 0, to: '/dev/null', mt: L.now }; c.err(`Created symlink '${lp}' → '/dev/null'.\n`); } return 0; }
    case 'unmask': { for (const u of units) { const lp = '/etc/systemd/system/' + u; if (H.fs[lp] && H.fs[lp].to === '/dev/null') { delete H.fs[lp]; c.err(`Removed '${lp}'.\n`); } } return 0; }
    case 'reset-failed': { for (const u of (units.length ? units : unitFiles(H))) { const s = svcOf(H, u); if (s.active === 'failed') { s.active = 'inactive'; s.sub = 'dead'; } } return 0; }
    case 'edit': { c.err(`(simulation) systemctl edit ouvre un éditeur. Crée plutôt le fichier de surcharge à la main :\n  mkdir -p /etc/systemd/system/${units[0] || 'nom.service'}.d\n  cat > /etc/systemd/system/${units[0] || 'nom.service'}.d/override.conf <<'EOF'\n  [Service]\n  …\n  EOF\n  systemctl daemon-reload\n`); return 1; }
    case 'kill': { for (const u of units) killUnitProcs(H, u); return 0; }
    case 'reboot': case 'poweroff': c.err('(simulation) Pas de redémarrage ici : sur un vrai serveur, tu perdrais ta session SSH.\n'); return 1;
    case 'get-default': c.out('graphical.target\n'.replace('graphical', 'multi-user')); return 0;
    case 'list-dependencies': c.out(`${units[0] || 'default.target'}\n● ├─system.slice\n● └─sysinit.target\n`); return 0;
  }
  c.err(`Unknown command verb '${verb}', did you mean '${['status', 'start', 'stop', 'restart', 'enable', 'disable'].sort((a, b) => lev(a, verb) - lev(b, verb))[0]}'?\n`); return 1;
};
const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
C.service = (c, a) => C.systemctl(c, [a[1] || 'status', a[0]]);
// ===================================================================== processus
function psRows(H) { return H.procs.slice().sort((a, b) => a.pid - b.pid); }
C.ps = (c, args) => {
  const H = c.H, L = c.L; const a = args.join(' '); let rows = psRows(H);
  if (!/-p\s*\d|-C\s|-u\s/.test(a) && !H.procs.some(p => p.pid === 4242)) { const t = L.t0 - 35 * 6e4; // la session SSH en cours, comme sur un vrai serveur
    rows.push({ pid: 4121, ppid: 384, user: 'root', comm: 'sshd-session', cmd: 'sshd-session: alternant [priv]', stat: 'Ss', tty: '?', cpu: 0, mem: 0.3, rss: 11400, vsz: 19384, start: t, nice: 0 },
      { pid: 4135, ppid: 4121, user: 'alternant', comm: 'sshd-session', cmd: 'sshd-session: alternant@pts/0', stat: 'S', tty: '?', cpu: 0, mem: 0.2, rss: 6900, vsz: 19644, start: t, nice: 0 },
      { pid: 4242, ppid: 4135, user: 'alternant', comm: 'bash', cmd: '-bash', stat: 'Ss', tty: 'pts/0', cpu: 0, mem: 0.1, rss: 5200, vsz: 8696, start: t, nice: 0 },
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
const SIG = { HUP: 1, INT: 2, QUIT: 3, KILL: 9, USR1: 10, TERM: 15, STOP: 19, CONT: 18 };
function signalProc(c, pid, sig) {
  const H = c.H, L = c.L; const p = H.procs.find(x => x.pid === pid);
  if (!p) return 'No such process';
  if (!isRoot(c) && p.user !== c.user) return 'Operation not permitted';
  if (sig === 0 || sig === 18 || sig === 19 || sig === 10) return null;
  if (p.svc) {
    const s = svcOf(H, p.svc);
    if (sig === 1) { if (p.svc === 'ssh.service') KINDS['ssh.service'].reload(); return null; }
    if (p.pid !== s.mainPid) { H.procs = H.procs.filter(x => x !== p); if (p.svc) { const cl = Object.assign({}, p, { pid: newPid(H) }); H.procs.push(cl); } return null; }
    killUnitProcs(H, p.svc); const ini = iniParse(s.loaded || unitText(H, p.svc)); const rs = (ini.Service || {}).Restart || 'no';
    jlog(L, H, 'systemd', `${p.svc}: Main process exited, code=killed, status=${sig}/${Object.keys(SIG).find(k => SIG[k] === sig) || sig}`, 5, { unit: p.svc, pid: 1 });
    if ((rs === 'always' || (rs === 'on-failure' && sig === 9) || (rs === 'on-abnormal' && sig === 9)) ) { jlog(L, H, 'systemd', `${p.svc}: Scheduled restart job, restart counter is at 1.`, 6, { unit: p.svc, pid: 1 }); startUnit(L, H, p.svc, { restart: true }); H.procs.filter(q => q.svc === p.svc && !q.start).forEach(q => { q.start = L.now; }); }
    else if (sig === 15) { s.active = 'inactive'; s.sub = 'dead'; s.since = L.now; s.mainPid = null; jlog(L, H, 'systemd', `${p.svc}: Deactivated successfully.`, 6, { unit: p.svc, pid: 1 }); }
    else { s.active = 'failed'; s.sub = 'failed'; s.result = 'signal'; s.since = L.now; s.mainPid = null; jlog(L, H, 'systemd', `${p.svc}: Failed with result 'signal'.`, 4, { unit: p.svc, pid: 1, cat: CAT.failed(p.svc, 'signal') }); }
    return null;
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
C.free = (c, args) => { const H = c.H; const h = args.includes('-h') || args.includes('--human'); const dv = args.some(x => /^-(m|-mebi)$/.test(x)) ? 1024 : args.some(x => /^-(g|-gibi)$/.test(x)) ? 1048576 : 1; const T = (H.mem || 3916.2) * 1024; const used = Math.round(H.procs.reduce((s, p) => s + p.rss, 0) + 380 * 1024); const cache = 934 * 1024; const f = x => h ? fmt.hsize(x * 1024).replace(/([KMG])$/, '$1i') : String(Math.floor(x / dv)); c.out(`               total        used        free      shared  buff/cache   available\nMem:      ${lpad(f(T), 10)}  ${lpad(f(used), 10)}  ${lpad(f(T - used - cache), 10)}  ${lpad(f(1200), 10)}  ${lpad(f(cache), 10)}  ${lpad(f(T - used), 10)}\nSwap:     ${lpad(f(998396), 10)}  ${lpad(f(0), 10)}  ${lpad(f(998396), 10)}\n`); return 0; };
C.uptime = (c, args) => { const H = c.H, L = c.L; const up = L.now - H.boot; const d = Math.floor(up / 864e5), hh = Math.floor(up % 864e5 / 36e5), mm = Math.floor(up % 36e5 / 6e4); if (args.includes('-p')) { c.out(`up ${d ? d + ' day' + (d > 1 ? 's' : '') + ', ' : ''}${hh} hour${hh > 1 ? 's' : ''}, ${mm} minutes\n`); return 0; } if (args.includes('-s')) { c.out(fmt.isot(H.boot) + '\n'); return 0; } const busy = H.procs.reduce((s, p) => s + p.cpu, 0); c.out(` ${fmt.hms(L.now)} up ${d ? d + ' day' + (d > 1 ? 's' : '') + ', ' : ''}${lpad(hh, 2)}:${p2(mm)},  1 user,  load average: ${(busy / 100).toFixed(2)}, ${(busy / 130).toFixed(2)}, ${(busy / 160).toFixed(2)}\n`); return 0; };
C.uname = (c, args) => { const H = c.H; const a = args.join(''); const k = H.kernel, ver = '#1 SMP PREEMPT_DYNAMIC Debian 6.12.117-1 (2026-11-14)'; if (!a || a === '-s') { c.out('Linux\n'); return 0; } if (a === '-r') { c.out(k + '\n'); return 0; } if (a === '-n') { c.out(H.name + '\n'); return 0; } if (a === '-m') { c.out('x86_64\n'); return 0; } if (a === '-v') { c.out(ver + '\n'); return 0; } if (a === '-o') { c.out('GNU/Linux\n'); return 0; } c.out(`Linux ${H.name} ${k} ${ver} x86_64 GNU/Linux\n`); return 0; };
C.hostname = (c, args) => { const H = c.H; if (args[0] === '-I') { c.out(H.ip + ' \n'); return 0; } if (args[0] === '-f') { c.out(H.name + '.aurora-sport.fr\n'); return 0; } if (args[0] === '-i') { c.out(H.ip + '\n'); return 0; } if (args[0] && !args[0].startsWith('-')) { if (!isRoot(c)) { c.err('hostname: you must be root to change the host name\n'); return 1; } c.err('(simulation) on garde les noms des serveurs d\'Aurora.\n'); return 1; } c.out(H.name + '\n'); return 0; };
C.hostnamectl = (c, args) => { const H = c.H; if (args[0] && args[0] !== 'status') { if (args[0] === 'hostname') { c.out(H.name + '\n'); return 0; } c.err('(simulation) on garde les noms des serveurs d\'Aurora.\n'); return 1; } const os = H.fs['/etc/os-release'].c; const pretty = /PRETTY_NAME="([^"]+)"/.exec(os)[1];
  c.out(` Static hostname: ${H.name}\n       Icon name: computer-vm\n         Chassis: vm 🖴\n      Machine ID: ${H.machineId}\n         Boot ID: ${hex(H.name + 'boot', 32)}\n  Virtualization: kvm\nOperating System: ${pretty}\n          Kernel: Linux ${H.kernel}\n    Architecture: x86-64\n Hardware Vendor: QEMU\n  Hardware Model: Standard PC _Q35 + ICH9, 2009_\nFirmware Version: 4.2025.02-4\n   Firmware Date: Tue 2025-03-11\n    Firmware Age: 1y 8month 4w\n`.replace(' 🖴', '')); return 0; };
C.date = (c, args) => { const L = c.L; let t = L.now; let f = null; for (let i = 0; i < args.length; i++) { const a = args[i]; if (a.startsWith('+')) f = a.slice(1); else if (a === '-d' || a === '--date') { const v = args[++i]; const tt = v === 'yesterday' ? t - 864e5 : v === 'tomorrow' ? t + 864e5 : /(\d+) days? ago/.test(v) ? t - (+/(\d+)/.exec(v)[1]) * 864e5 : parseSince(v, t); if (isNaN(tt) || tt == null) { c.err(`date: invalid date '${v}'\n`); return 1; } t = tt; } else if (a.startsWith('--date=')) { const v = a.slice(7); t = v === 'yesterday' ? t - 864e5 : parseSince(v, t); } else if (a === '-I' || a === '--iso-8601') f = '%F'; else if (a === '-R') f = '%a, %d %b %Y %T +0100'; else if (a === '-u') t -= 0; }
  if (!f) { c.out(fmt.date(t) + '\n'); return 0; }
  const d = loc(t); const FULLD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], FULLM = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const map = { Y: d.getUTCFullYear(), m: p2(d.getUTCMonth() + 1), d: p2(d.getUTCDate()), e: lpad(d.getUTCDate(), 2), H: p2(d.getUTCHours()), M: p2(d.getUTCMinutes()), S: p2(d.getUTCSeconds()), F: fmt.iso(t), T: fmt.hms(t), s: Math.floor(t / 1000), A: FULLD[d.getUTCDay()], a: DAY[d.getUTCDay()], B: FULLM[d.getUTCMonth()], b: MON[d.getUTCMonth()], j: String(Math.floor((t + TZ - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5) + 1).padStart(3, '0'), u: d.getUTCDay() || 7, w: d.getUTCDay(), Z: 'CET', z: '+0100', y: String(d.getUTCFullYear()).slice(2), V: '50', n: '\n', '%': '%', R: fmt.hm(t), D: `${p2(d.getUTCMonth() + 1)}/${p2(d.getUTCDate())}/${String(d.getUTCFullYear()).slice(2)}` };
  c.out(f.replace(/%([A-Za-z%])/g, (m, k) => map[k] != null ? map[k] : m) + '\n'); return 0; };
// ===================================================================== paquets (apt 3 / dpkg)
const PK = {}; X.PK = PK;
const pkg = (name, v, desc, bins, o = {}) => { PK[name] = Object.assign({ name, v, desc, bins, size: o.size || 400 }, o); };
const BIN = '/usr/bin/', SBIN = '/usr/sbin/';
pkg('coreutils', '9.7-3', 'GNU core utilities', ['ls', 'cat', 'cp', 'mv', 'rm', 'mkdir', 'rmdir', 'touch', 'chmod', 'chown', 'chgrp', 'ln', 'head', 'tail', 'wc', 'sort', 'uniq', 'cut', 'tr', 'tee', 'echo', 'printf', 'pwd', 'whoami', 'id', 'groups', 'date', 'df', 'du', 'stat', 'basename', 'dirname', 'readlink', 'realpath', 'seq', 'sleep', 'env', 'printenv', 'nl', 'uname', 'true', 'false', 'nice'].map(b => BIN + b));
pkg('bash', '5.2.37-2+b5', 'GNU Bourne Again SHell', [BIN + 'bash', BIN + 'sh', BIN + 'dash', BIN + 'clear']);
pkg('hostname', '3.25', 'utility to set/show the host name or domain name', [BIN + 'hostname']);
pkg('debianutils', '5.23.2', 'Miscellaneous utilities specific to Debian', [BIN + 'which']);
pkg('grep', '3.11-4', 'GNU grep, egrep and fgrep', [BIN + 'grep', BIN + 'egrep']);
pkg('diffutils', '1:3.10-4', 'File comparison utilities', [BIN + 'diff']);
pkg('findutils', '4.10.0-3', 'utilities for finding files--find, xargs', [BIN + 'find', BIN + 'find']);
pkg('util-linux', '2.41-5', 'miscellaneous system utilities', [BIN + 'more', BIN + 'dmesg', BIN + 'renice', BIN + 'su', BIN + 'logger']);
pkg('procps', '2:4.0.4-9', '/proc file system utilities', [BIN + 'ps', BIN + 'top', BIN + 'free', BIN + 'uptime', BIN + 'w', BIN + 'pgrep', BIN + 'pkill', BIN + 'kill', BIN + 'pidof']);
pkg('passwd', '1:4.17.4-2', 'change and administer password and group data', [SBIN + 'useradd', SBIN + 'usermod', SBIN + 'userdel', SBIN + 'groupadd', SBIN + 'groupdel', BIN + 'passwd', BIN + 'gpasswd']);
pkg('adduser', '3.152', 'add and remove users and groups', [SBIN + 'adduser', SBIN + 'deluser', SBIN + 'addgroup']);
pkg('login', '1:4.16.0-2+really2.41-5', 'system login tools', [BIN + 'getent', BIN + 'who']);
pkg('sudo', '1.9.16p2-3', 'Provide limited super user privileges to specific users', [BIN + 'sudo']);
pkg('systemd', '257.9-1~deb13u1', 'system and service manager', [BIN + 'systemctl', BIN + 'journalctl', BIN + 'hostnamectl', BIN + 'timedatectl']);
pkg('iproute2', '6.15.0-1', 'networking and traffic control tools', [BIN + 'ip']);
pkg('iputils-ping', '3:20240905-3', 'Tools to test the reachability of network hosts', [BIN + 'ping']);
pkg('apt', '3.0.3', 'commandline package manager', [BIN + 'apt', BIN + 'apt-get', BIN + 'apt-cache']);
pkg('dpkg', '1.22.21', 'Debian package management system', [BIN + 'dpkg']);
pkg('openssh-client', '1:10.0p1-7', 'secure shell (SSH) client, for secure access to remote machines', [BIN + 'ssh', BIN + 'ssh-keygen', BIN + 'scp']);
pkg('openssh-server', '1:10.0p1-7', 'secure shell (SSH) server, for secure access from remote machines', [SBIN + 'sshd'], { units: ['ssh.service'] });
pkg('curl', '8.14.1-2', 'command line tool for transferring data with URL syntax', [BIN + 'curl']);
pkg('less', '668-1', 'pager program similar to more', [BIN + 'less']);
pkg('nano', '8.4-1', 'small, friendly text editor inspired by Pico', [BIN + 'nano']);
pkg('vim-tiny', '2:9.1.1230-2', 'Vi IMproved - enhanced vi editor - compact version', [BIN + 'vi', BIN + 'vim.tiny']);
pkg('file', '1:5.46-5', 'Recognize the type of data in a file using "magic" numbers', [BIN + 'file']);
pkg('cron', '3.0pl1-197', 'process scheduling daemon', [SBIN + 'cron'], { units: ['cron.service'] });
pkg('openssl', '3.5.4-1~deb13u1', 'Secure Sockets Layer toolkit - cryptographic utility', []);
pkg('man-db', '2.13.1-1', 'tools for reading manual pages', [BIN + 'man', BIN + 'apropos']);
pkg('tree', '2.2.1-1', 'displays an indented directory tree, in color', [BIN + 'tree'], { size: 112 });
const BASEPKG = ['coreutils', 'hostname', 'debianutils', 'bash', 'grep', 'diffutils', 'findutils', 'util-linux', 'procps', 'passwd', 'adduser', 'login', 'sudo', 'systemd', 'iproute2', 'iputils-ping', 'apt', 'dpkg', 'cron', 'openssh-client', 'openssh-server', 'openssl', 'curl', 'less', 'nano', 'vim-tiny', 'file', 'man-db'];
X.BASEPKG = BASEPKG;
// quiet : à la restauration, on remet seulement les programmes
function installBins(H, name, t, quiet) { const p = PK[name]; for (const b of p.bins) if (!H.fs[b]) H.fs[b] = { t: 'f', m: b.endsWith('sudo') ? 0o4755 : b.endsWith('passwd') && !b.includes('sbin') ? 0o4755 : 0o755, u: 0, g: 0, c: '', sz: 40000 + hash(b) % 900000, bin: true, pb: 1, mt: t }; if (!quiet) H.pkgs[name] = { v: p.v }; }
X.installBins = installBins;
const aptLock = (c) => { c.err('Error: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\nError: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?\n'); return 100; };
const kB = n => n >= 1000 ? (n / 1000).toFixed(1) + ' MB' : n + ' kB';
C.apt = (c, args) => {
  const H = c.H, L = c.L; const o = opts(args, '', { yes: 'y', 'assume-yes': 'y', installed: 'installed', upgradable: 'upgradable' }); const verb = o.args[0]; const names = o.args.slice(1);
    const mirror = ['http://deb.debian.org/debian trixie', 'http://deb.debian.org/debian trixie-updates', 'http://security.debian.org/debian-security trixie-security'];
  switch (verb) {
    case 'update': { if (!isRoot(c)) { c.err('Error: Could not open lock file /var/lib/apt/lists/lock - open (13: Permission denied)\nError: Unable to lock directory /var/lib/apt/lists/\n'); return 100; } if (!X.online(L, H)) { c.out(mirror.map((m, i) => `Err:${i + 1} ${m} InRelease\n  Temporary failure resolving '${m.split('/')[2]}'\n`).join('')); c.err('Warning: Failed to fetch http://deb.debian.org/debian/dists/trixie/InRelease  Temporary failure resolving \'deb.debian.org\'\nWarning: Some index files failed to download. They have been ignored, or old ones used instead.\n'); return 0; } c.out(`Hit:1 ${mirror[0]} InRelease\nGet:2 ${mirror[1]} InRelease [47.3 kB]\nGet:3 ${mirror[2]} InRelease [43.4 kB]\nGet:4 ${mirror[2].replace(' ', '/')}/main amd64 Packages [96.2 kB]\nFetched 187 kB in 1s (241 kB/s)\n`); H.aptUpdated = L.now; H.noLists = false; L.st.aptUpdate = (L.st.aptUpdate || []).concat(H.name); const up = Object.keys(H.upgradable || {}); c.out(up.length ? `${up.length} package${up.length > 1 ? 's' : ''} can be upgraded. Run 'apt list --upgradable' to see ${up.length > 1 ? 'them' : 'it'}.\n` : 'All packages are up to date.\n'); return 0; }
    case 'list': { if (o.f.has('upgradable')) { c.out('Listing...\n' + Object.keys(H.upgradable || {}).sort().map(n => `${n}/trixie-security ${H.upgradable[n]} amd64 [upgradable from: ${H.pkgs[n] ? H.pkgs[n].v : '?'}]`).join('\n') + '\n'); return 0; } const list = (o.f.has('installed') ? Object.keys(H.pkgs) : Object.keys(PK)).filter(n => !names.length || names.some(p => globRe(p).test(n))).sort(); c.out('Listing...\n' + list.map(n => `${n}/stable,now ${(H.pkgs[n] || PK[n]).v} amd64${H.pkgs[n] ? ' [installed]' : ''}`).join('\n') + '\n'); return 0; }
    case 'search': { if (H.noLists) { c.out(''); return 0; } const re = new RegExp(names.join('.*'), 'i'); c.out('Sorting...\nFull Text Search...\n' + Object.values(PK).filter(p => re.test(p.name) || re.test(p.desc)).map(p => `${p.name}/stable ${p.v} amd64${H.pkgs[p.name] ? ' [installed]' : ''}\n  ${p.desc}\n`).join('\n')); return 0; }
    case 'show': { const p = PK[names[0]]; if (!p) { c.err(`Error: No packages found\n`); return 100; } c.out(`Package: ${p.name}\nVersion: ${p.v}\nPriority: optional\nSection: admin\nMaintainer: Debian Maintainers\nInstalled-Size: ${kB(p.size)}\nDownload-Size: ${kB(Math.round(p.size / 3))}\nAPT-Manual-Installed: ${H.pkgs[p.name] ? 'yes' : 'no'}\nAPT-Sources: ${mirror[0]}/main amd64 Packages\nDescription: ${p.desc}\n\n`); return 0; }
    case 'policy': { const p = PK[names[0]]; if (!p) return 0; c.out(`${p.name}:\n  Installed: ${H.pkgs[p.name] ? H.pkgs[p.name].v : '(none)'}\n  Candidate: ${(H.upgradable || {})[p.name] || p.v}\n  Version table:\n *** ${p.v} 500\n        500 ${mirror[0]}/main amd64 Packages\n        100 /var/lib/dpkg/status\n`); return 0; }
    case 'install': case 'reinstall': {
      if (!isRoot(c)) return aptLock(c);
      if (!names.length) { c.out('Summary:\n  Upgrading: 0, Installing: 0, Removing: 0, Not Upgrading: ' + Object.keys(H.upgradable || {}).length + '\n'); return 0; }
      const todo = [], already = [];
      for (const n of names) { if (!PK[n] || (H.noLists && !H.pkgs[n])) { c.err(`Error: Unable to locate package ${n}\n`); return 100; } if (H.pkgs[n] && verb === 'install') already.push(n); else todo.push(n); }
      for (const n of already) c.out(`${n} is already the newest version (${H.pkgs[n].v}).\n`);
      const deps = [...new Set(todo.flatMap(n => PK[n].deps || []))].filter(n => !H.pkgs[n] && !todo.includes(n)); const asked = todo.slice(); todo.unshift(...deps);
      const nu = Object.keys(H.upgradable || {}).length;
      if (!asked.length) { c.out(`Summary:\n  Upgrading: 0, Installing: 0, Removing: 0, Not Upgrading: ${nu}\n`); return 0; }
      const size = todo.reduce((s, n) => s + PK[n].size, 0); const root = H.mounts[0]; const r = dfRow(H, root);
      const plan = `Installing:\n  ${asked.join('  ')}\n\n${deps.length ? `Installing dependencies:\n  ${deps.join('  ')}\n\n` : ''}Summary:\n  Upgrading: 0, Installing: ${todo.length}, Removing: 0, Not Upgrading: ${nu}\n  Download size: ${kB(Math.round(size / 3))}\n  Space needed: ${kB(size)} / ${fmt.hsize(r.avail).replace(/([KMGT])$/, ' $1')}B available\n\n`;
      if (r.avail < size * 1024 * 2) { c.out(plan); c.err(`Error: You don't have enough free space in /var/cache/apt/archives/.\n`); return 100; }
      const go = (io) => { const w = io || c; if (!X.online(L, H)) { w.err(`Error: Failed to fetch http://deb.debian.org/debian/pool/main/${todo[0][0]}/${todo[0]}/${todo[0]}_${PK[todo[0]].v}_amd64.deb  Temporary failure resolving 'deb.debian.org'\nError: Unable to fetch some archives, maybe run apt update or try with --fix-missing?\n`); return 100; } let k = 0; for (const n of todo) w.out(`Get:${++k} ${mirror[0]}/main amd64 ${n} amd64 ${PK[n].v} [${kB(Math.round(PK[n].size / 3))}]\n`); w.out(`Fetched ${kB(Math.round(size / 3))} in 0s (${kB(Math.round(size / 2))}/s)\n`);
        for (const n of todo) { w.out(`Selecting previously unselected package ${n}.\n(Reading database ... ${34512 + Object.keys(H.pkgs).length * 37} files and directories currently installed.)\nPreparing to unpack .../${n}_${PK[n].v.replace(/^\d+:/, '')}_amd64.deb ...\nUnpacking ${n} (${PK[n].v}) ...\n`); }
        for (const n of todo) { w.out(`Setting up ${n} (${PK[n].v}) ...\n`); installBins(H, n, L.now); X.postInstall(L, H, w.out, n); }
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
      const go = (io) => { const w = io || c; w.out(`(Reading database ... 35120 files and directories currently installed.)\n`); for (const n of todo) { for (const u of PK[n].units || []) { if (H.svc[u] && H.svc[u].active !== 'inactive') stopUnit(L, H, u); delete H.fs['/usr/lib/systemd/system/' + u]; delete H.fs['/etc/systemd/system/multi-user.target.wants/' + u]; delete H.svc[u]; } w.out(`Removing ${n} (${PK[n].v}) ...\n`); for (const b of PK[n].bins) delete H.fs[b]; delete H.pkgs[n]; if (verb === 'purge' && PK[n].conf) for (const k of Object.keys(H.fs)) if (PK[n].conf.some(p => k === p || k.startsWith(p + '/'))) delete H.fs[k]; } w.out('Processing triggers for man-db (2.13.1-1) ...\n'); return 0; };
      c.out(`REMOVING:\n  ${todo.join('  ')}\n\nSummary:\n  Upgrading: 0, Installing: 0, Removing: ${todo.length}, Not Upgrading: 0\n  Freed space: ${kB(todo.reduce((s, n) => s + PK[n].size, 0))}\n\n`);
      if (o.f.has('y')) return go(); if (!c.interactive) { c.out('Continue? [Y/n] Abort.\n'); return 1; }
      return { ask: 'Continue? [Y/n] ', cont: (l, io) => /^n/i.test(l.trim()) ? (io.out('Abort.\n'), 1) : go(io) };
    }
    case 'upgrade': case 'full-upgrade': {
      if (!isRoot(c)) return aptLock(c);
      const up = Object.keys(H.upgradable || {}); if (!up.length) { c.out('Summary:\n  Upgrading: 0, Installing: 0, Removing: 0, Not Upgrading: 0\n'); return 0; }
      const go = (io) => { const w = io || c; for (const n of up) { w.out(`Preparing to unpack .../${n}_${H.upgradable[n]}_amd64.deb ...\nUnpacking ${n} (${H.upgradable[n]}) over (${H.pkgs[n].v}) ...\n`); } for (const n of up) { w.out(`Setting up ${n} (${H.upgradable[n]}) ...\n`); H.pkgs[n] = { v: H.upgradable[n] }; } H.upgradable = {}; L.st.upgraded = (L.st.upgraded || []).concat(H.name); return 0; };
      c.out(`Upgrading:\n  ${up.join('  ')}\n\nSummary:\n  Upgrading: ${up.length}, Installing: 0, Removing: 0, Not Upgrading: 0\n  Download size: 2,489 kB\n  Space needed: 12.3 kB / ${fmt.hsize(dfRow(H, H.mounts[0]).avail).replace(/([KMGT])$/, ' $1')}B available\n\n`);
      if (o.f.has('y')) return go(); if (!c.interactive) { c.out('Continue? [Y/n] Abort.\n'); return 1; }
      return { ask: 'Continue? [Y/n] ', cont: (l, io) => /^n/i.test(l.trim()) ? (io.out('Abort.\n'), 1) : go(io) };
    }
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

Object.assign(X._, { CAT, GB, KINDS, MB, PRIO, PK, SBIN, BIN, canReadJournal, dur, installBins, iniParse, isEnabled, jfmt, killUnitProcs, lev, mkProc, pkg, portBusy, simpleKind,
  startUnit, stopUnit, svcOf, unitFiles, unitName, unitPath, unitText, vszOf });
})(typeof window !== 'undefined' ? window : globalThis);

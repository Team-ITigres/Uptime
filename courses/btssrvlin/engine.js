/* Uptime · Serveurs Linux en production (BTS SIO SISR) — simulateur : journal, services (systemd), processus, paquets (apt), réseau,
   les deux machines (poste-adm et srv-app01), redémarrage, aide en français, sessions, puis l'adaptateur window.ENGINE.
   nginx, TLS, curl et l'application sont dans engine-web.js ; SSH et la rotation des journaux dans engine-acces.js. */
(function (G) {
'use strict';
const X = G.SLX;
const { B, BUILTIN, BreakSig, C, CMD, DAY, ExitSig, MON, PATHDIRS, ShErr, TZ, basename, can, clone, dfRow, dirname, dispatch, fakeB64, fmt, fsz, gids, globRe, gname, gr,
  hash, hex, isRoot, isSudoer, kids, lines, loc, lpad, mkHome, mkc, mountUsed, node, norm, openWriter, opts, p2, pad, parse, parseSize, pw, readFile, real, runNode,
  runScript, traverse, uname, under } = X._;
const GB = 1073741824, MB = 1048576;

// ===================================================================== journald
const PRIO = ['emerg', 'alert', 'crit', 'err', 'warning', 'notice', 'info', 'debug'];
const logPid = (H, ident) => { const p = (H.procs || []).find(x => x.comm === ident || (x.cmd || '').split(' ')[0].endsWith('/' + ident)); return p ? p.pid : ident === 'sudo' ? H.nextPid++ : H.nextPid - 1; };
function jlog(L, H, ident, msg, prio = 6, o = {}) { if (L.mute) return; H.journal.push({ t: o.t || L.now, ident, pid: o.pid != null ? o.pid : (ident === 'systemd' ? 1 : ident === 'kernel' ? null : logPid(H, ident)), msg, prio, unit: o.unit || null, cat: o.cat || null }); if (H.journal.length > 4000) H.journal.splice(0, H.journal.length - 4000); }
X.jlog = jlog; X._.jlog = jlog; X.onInstall = {}; const httpReq = (...a) => X._.httpReq(...a);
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
const unitName = s => /\.(service|timer|socket|target|mount|path|slice)$/.test(s) ? s : s + '.service';
function unitPath(H, name) { for (const d of UNITDIRS) { const p = d + '/' + name; const n = node(H, p); if (n && n.t === 'f') { if (n.t === 'l' && n.to === '/dev/null') return null; return p; } const ln = H.fs[p]; if (ln && ln.t === 'l' && ln.to === '/dev/null') return '/dev/null'; } return null; }
function iniParse(txt) { const o = {}; let sec = ''; for (let l of (txt || '').split('\n')) { l = l.trim(); if (!l || l[0] === '#' || l[0] === ';') continue; const m = /^\[(.+)\]$/.exec(l); if (m) { sec = m[1]; o[sec] = o[sec] || {}; continue; } const e = l.indexOf('='); if (e < 0) { (o[sec] = o[sec] || {}).__bad = (o[sec].__bad || []).concat(l); continue; } const k = l.slice(0, e).trim(), v = l.slice(e + 1).trim(); o[sec] = o[sec] || {}; if (o[sec][k] != null && /^(ExecStart|ExecStartPre|ExecStartPost|Environment|OnCalendar|After|Wants|Requires)$/.test(k)) o[sec][k] = [].concat(o[sec][k], v); else o[sec][k] = v; } return o; }
X.iniParse = iniParse;
// contenu effectif d'une unité (fichier + drop-ins)
function unitText(H, name) { const p = unitPath(H, name); if (!p || p === '/dev/null') return null; let t = H.fs[real(H, p)].c || ''; const dd = '/etc/systemd/system/' + name + '.d'; for (const k of Object.keys(H.fs).filter(k => k.startsWith(dd + '/') && k.endsWith('.conf')).sort()) t += '\n' + H.fs[k].c; return t; }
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
  const mark = H.journal.length; const r = kind.start(L, H, name, ini, o);
  s.invocation = hex(name + L.now, 32); s.lastStart = L.now; s.result = null;
  if (r.ok) {
    s.active = 'active'; s.sub = r.sub || 'running'; s.since = L.now; s.mainPid = r.pid || null; s.exec = r.exec || null; s.failSince = null;
    sys(`Started ${name} - ${desc}.`, 6, { cat: CAT.started(name, job) });
    if (r.sub === 'dead') { s.active = 'inactive'; sys(`${name}: Deactivated successfully.`, 6); }
    return { ok: true };
  }
  s.active = 'failed'; s.sub = 'failed'; s.since = L.now; s.result = r.result || 'exit-code'; s.mainPid = null; s.exec = r.exec || null; s.failSince = L.now;
  const why = H.journal.slice(mark); // ce que le programme a écrit avant de s'arrêter
  const end = () => { if (r.code) sys(`${name}: ${r.control ? 'Control process' : 'Main process'} exited, code=exited, status=${r.code}`, r.code.startsWith('0') ? 6 : 5, { cat: CAT.exited(name, r.code) }); sys(`${name}: Failed with result '${s.result}'.`, 4, { cat: CAT.failed(name, s.result) }); };
  if (r.restarts && parseFloat(sv.RestartSec || '0.1') > 2) { // Restart= avec un délai : systemd réessaie sans fin
    end(); sys(`${name}: Scheduled restart job, restart counter is at 1.`, 6); L.now += 5000; if (!L.mute) why.forEach(e => H.journal.push(Object.assign({}, e, { t: L.now, pid: e.pid === 1 ? 1 : H.nextPid }))); H.nextPid++; end(); s.active = 'activating'; s.sub = 'auto-restart'; return { ok: true, silent: true };
  }
  if (r.restarts) { for (let k = 1; k <= 5; k++) sys(`${name}: Scheduled restart job, restart counter is at ${k}.`, 6); sys(`${name}: Start request repeated too quickly.`, 4); }
  end(); sys(`Failed to start ${name} - ${desc}.`, 3, { cat: CAT.startFailed(name, job) });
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
    const user = sv.User || 'root'; const tag = '(' + name.split('.')[0].slice(0, 15) + ')';
    if (!pw(H, user)) { const pid = H.nextPid++; jlog(L, H, tag, `${name}: Failed to determine user credentials: No such process`, 3, { unit: name, pid }); jlog(L, H, tag, `${name}: Failed at step USER spawning ${exs[0].split(/\s+/)[0]}: No such process`, 3, { unit: name, pid }); return { ok: false, code: '217/USER', restarts: /always|on-failure/.test(sv.Restart || '') }; }
    if (sv.WorkingDirectory && !node(H, sv.WorkingDirectory.replace(/^-/, ''))) { const pid = H.nextPid++; jlog(L, H, '(' + name.split('.')[0].slice(0, 15) + ')', `${name}: Changing to the requested working directory failed: No such file or directory`, 3, { unit: name, pid }); jlog(L, H, '(' + name.split('.')[0].slice(0, 15) + ')', `${name}: Failed at step CHDIR spawning ${exs[0].split(/\s+/)[0]}: No such file or directory`, 3, { unit: name, pid }); return { ok: false, code: '200/CHDIR', restarts: /always|on-failure/.test(sv.Restart || '') }; }
    if (sv.EnvironmentFile) { const ef = sv.EnvironmentFile; if (!ef.startsWith('-') && !node(H, ef)) { jlog(L, H, 'systemd', `${name}: Failed to load environment files: No such file or directory`, 3, { unit: name, pid: 1 }); jlog(L, H, 'systemd', `${name}: Failed to spawn 'start' task: No such file or directory`, 3, { unit: name, pid: 1 }); return { ok: false, result: 'resources' }; } }
    let code = 0, lastExe = '';
    for (const ex of exs) { const parts = ex.replace(/^[-@+!]+/, '').split(/\s+/); const exe = parts[0]; lastExe = exe; const n = node(H, exe);
      if (!exe.startsWith('/')) { jlog(L, H, 'systemd', `/etc/systemd/system/${name}:${(unitText(H, name) || '').split('\n').findIndex(l => /^ExecStart=/.test(l)) + 1}: Neither a valid executable name nor an absolute path: ${exe}`, 3, { unit: name, pid: 1 }); return { ok: false, result: 'resources' }; }
      if (!n || !can(H, user, real(H, exe), 'x')) { const pid = H.nextPid++; jlog(L, H, '(' + basename(exe).slice(0, 13) + ')', `${name}: Unable to locate executable '${exe}': ${n ? 'Permission denied' : 'No such file or directory'}`, 3, { unit: name, pid }); jlog(L, H, '(' + basename(exe).slice(0, 13) + ')', `${name}: Failed at step EXEC spawning ${exe}: ${n ? 'Permission denied' : 'No such file or directory'}`, 3, { unit: name, pid }); return { ok: false, code: '203/EXEC', restarts: /always|on-failure/.test(sv.Restart || '') }; }
      if (exe === '/opt/materiel/bin/materiel') return X.appStart(L, H, name, sv, H.nextPid++);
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
const DOT = s => s.active === 'active' ? '●' : s.active === 'failed' ? '×' : /^(reloading|activating)$/.test(s.active) ? '●' : '○';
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
  else if (s.active === 'activating') o += `     Active: activating (auto-restart) (Result: ${s.result}) since ${fmt.sys(s.since)}${ago}\n`;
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
        if (verb !== 'start' && s.active === 'active') stopUnit(L, H, u); else if (/^(failed|activating)$/.test(s.active)) killUnitProcs(H, u);
        const r = startUnit(L, H, u, { restart: verb !== 'start' }); H.procs.filter(p => p.svc === u && !p.start).forEach(p => { p.start = L.now; });
        if (!r.ok) { if (r.result === 'resources') { c.err(`Job for ${u} failed because of unavailable resources or another system error.\nSee "systemctl status ${u}" and "journalctl -xeu ${u}" for details.\n`); code = 1; } else if (r.control) { c.err(`Job for ${u} failed because the control process exited with error code.\nSee "systemctl status ${u}" and "journalctl -xeu ${u}" for details.\n`); code = 1; } else if (/oneshot/.test((iniParse(unitText(H, u)).Service || {}).Type || '')) { c.err(`Job for ${u} failed because the control process exited with error code.\nSee "systemctl status ${u}" and "journalctl -xeu ${u}" for details.\n`); code = 1; } }
      }
      return code; }
    case 'stop': { for (const u of units) { if (!exists(u)) { c.err(`Failed to stop ${u}: Unit ${u} not loaded.\n`); return 5; } c.out(reloadWarn(c, u)); stopUnit(L, H, u); } return 0; }
    case 'reload': { for (const u of units) { const s = svcOf(H, u); if (s.active !== 'active') { c.err(`Failed to reload ${u}: Job type reload is not applicable for unit ${u}.\n`); return 1; } const k = KINDS[u]; if (!k || !k.reload) { c.err(`Failed to reload ${u}: Job type reload is not applicable for unit ${u}.\n`); return 1; } const r = k.reload(L, H, u); const desc = (iniParse(s.loaded).Unit || {}).Description || u; jlog(L, H, 'systemd', `Reloading ${u} - ${desc}...`, 6, { unit: u, pid: 1 }); if (!r.ok) { for (const l of lines(r.err)) jlog(L, H, u.split('.')[0] === 'ssh' ? 'sshd' : 'nginx', l, 3, { unit: u }); jlog(L, H, 'systemd', `${u}: Control process exited, code=exited, status=${u === 'ssh.service' ? '255/EXCEPTION' : '1/FAILURE'}`, 5, { unit: u, pid: 1 }); jlog(L, H, 'systemd', `Reload failed for ${u} - ${desc}.`, 3, { unit: u, pid: 1 }); c.err(`Job for ${u} failed because the control process exited with error code.\nSee "systemctl status ${u}" and "journalctl -xeu ${u}" for details.\n`); return 1; } jlog(L, H, 'systemd', `Reloaded ${u} - ${desc}.`, 6, { unit: u, pid: 1 }); L.st.reloads = (L.st.reloads || []).concat({ host: H.name, unit: u, t: L.now }); } return 0; }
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
    case 'daemon-reload': { H.fstabSeen = (H.fs['/etc/fstab'] || {}).c; for (const n of unitFiles(H)) { const s = H.svc[n]; if (s) s.loaded = unitText(H, n); } jlog(L, H, 'systemd', 'Reloading requested from client PID ' + (H.nextPid++) + ' (\'systemctl\') (unit session-3.scope)...', 6); jlog(L, H, 'systemd', 'Reloading...', 6); jlog(L, H, 'systemd', `Reloading finished in ${80 + hash(String(L.now)) % 120} ms.`, 6); L.st.dreload = (L.st.dreload || 0) + 1; return 0; }
    case 'cat': { for (const u of units) { const p = unitPath(H, u); if (!p) { c.err(`No files found for ${u}.\n`); return 1; } c.out(`# ${p}\n${H.fs[real(H, p)].c}`); const dd = '/etc/systemd/system/' + u + '.d'; for (const k of Object.keys(H.fs).filter(k => k.startsWith(dd + '/')).sort()) c.out(`\n# ${k}\n${H.fs[k].c}`); } return 0; }
    case 'show': { const pi = args.indexOf('-p'); const prop = pi >= 0 ? args[pi + 1] : (args.find(a => a.startsWith('--property=')) || '').slice(11); const u = units.find(x => x !== unitName(prop)) || units[0]; const s = svcOf(H, u); const ini = iniParse(unitText(H, u)); const P = { ActiveState: s.active, SubState: s.sub, MainPID: s.mainPid || 0, UnitFileState: isEnabled(H, u), Restart: (ini.Service || {}).Restart || 'no', User: (ini.Service || {}).User || '', ExecMainStatus: s.active === 'failed' ? 1 : 0, Result: s.result || 'success', Description: (ini.Unit || {}).Description || u, FragmentPath: unitPath(H, u) }; const ks = prop ? prop.split(',') : Object.keys(P); c.out(ks.map(k => args.includes('--value') ? String(P[k]) : `${k}=${P[k] != null ? P[k] : ''}`).join('\n') + '\n'); return 0; }
    case 'mask': { for (const u of units) { const lp = '/etc/systemd/system/' + u; H.fs[lp] = { t: 'l', m: 0o777, u: 0, g: 0, to: '/dev/null', mt: L.now }; c.err(`Created symlink '${lp}' → '/dev/null'.\n`); } return 0; }
    case 'unmask': { for (const u of units) { const lp = '/etc/systemd/system/' + u; if (H.fs[lp] && H.fs[lp].to === '/dev/null') { delete H.fs[lp]; c.err(`Removed '${lp}'.\n`); } } return 0; }
    case 'reset-failed': { for (const u of (units.length ? units : unitFiles(H))) { const s = svcOf(H, u); if (s.active === 'failed') { s.active = 'inactive'; s.sub = 'dead'; } } return 0; }
    case 'edit': { c.err(`(simulation) systemctl edit ouvre un éditeur. Crée plutôt le fichier de surcharge à la main :\n  mkdir -p /etc/systemd/system/${units[0] || 'nom.service'}.d\n  cat > /etc/systemd/system/${units[0] || 'nom.service'}.d/override.conf <<'EOF'\n  [Service]\n  …\n  EOF\n  systemctl daemon-reload\n`); return 1; }
    case 'kill': { for (const u of units) killUnitProcs(H, u); return 0; }
    case 'reboot': return C.reboot(c); case 'poweroff': return C.poweroff(c);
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
C.htop = (c) => { c.err('(simulation) htop est interactif : utilise top -b -n 1 ou ps aux --sort=-%cpu | head.\n'); return 1; };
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
C.nice = (c, args) => { let i = 0; if (args[0] === '-n') i = 2; else if (/^-\d+$/.test(args[0] || '')) i = 1; if (!args[i]) { c.out('0\n'); return 0; } return dispatch(args.slice(i), c.ctx, c.io, {}); };
C.renice = (c, args) => { const o = opts(args, 'np'); const n = +(o.v.n != null ? o.v.n : o.args.shift()); let code = 0; for (const a of o.args.concat(o.v.p ? [o.v.p] : [])) { const p = c.H.procs.find(x => x.pid === +a); if (!p) { c.err(`renice: failed to get priority for ${a} (process ID): No such process\n`); code = 1; continue; } if (!isRoot(c) && (p.user !== c.user || n < p.nice)) { c.err(`renice: failed to set priority for ${a} (process ID): Permission denied\n`); code = 1; continue; } c.out(`${a} (process ID) old priority ${p.nice}, new priority ${n}\n`); p.nice = n; } return code; };
C.free = (c, args) => { const H = c.H; const h = args.includes('-h') || args.includes('--human'); const dv = args.some(x => /^-(m|-mebi)$/.test(x)) ? 1024 : args.some(x => /^-(g|-gibi)$/.test(x)) ? 1048576 : 1; const T = (H.mem || 3916.2) * 1024; const used = Math.round(H.procs.reduce((s, p) => s + p.rss, 0) + 380 * 1024); const cache = 934 * 1024; const f = x => h ? fmt.hsize(x * 1024).replace(/([KMG])$/, '$1i') : String(Math.floor(x / dv)); c.out(`               total        used        free      shared  buff/cache   available\nMem:      ${lpad(f(T), 10)}  ${lpad(f(used), 10)}  ${lpad(f(T - used - cache), 10)}  ${lpad(f(1200), 10)}  ${lpad(f(cache), 10)}  ${lpad(f(T - used), 10)}\nSwap:     ${lpad(f(998396), 10)}  ${lpad(f(0), 10)}  ${lpad(f(998396), 10)}\n`); return 0; };
C.uptime = (c, args) => { const H = c.H, L = c.L; const up = L.now - H.boot; const d = Math.floor(up / 864e5), hh = Math.floor(up % 864e5 / 36e5), mm = Math.floor(up % 36e5 / 6e4); if (args.includes('-p')) { c.out(`up ${d ? d + ' day' + (d > 1 ? 's' : '') + ', ' : ''}${hh} hour${hh > 1 ? 's' : ''}, ${mm} minutes\n`); return 0; } if (args.includes('-s')) { c.out(fmt.isot(H.boot) + '\n'); return 0; } const busy = H.procs.reduce((s, p) => s + p.cpu, 0); c.out(` ${fmt.hms(L.now)} up ${d ? d + ' day' + (d > 1 ? 's' : '') + ', ' : ''}${lpad(hh, 2)}:${p2(mm)},  1 user,  load average: ${(busy / 100).toFixed(2)}, ${(busy / 130).toFixed(2)}, ${(busy / 160).toFixed(2)}\n`); return 0; };
C.w = (c) => { const L = c.L; c.out(` ${fmt.hms(L.now)} up ${upStr(L.now - c.H.boot)},  1 user,  load average: 0.08, 0.03, 0.01\nUSER     TTY      FROM             LOGIN@   IDLE   JCPU   PCPU  WHAT\nalternant  pts/0    10.20.30.51       ${fmt.hm(L.t0 - 35 * 6e4)}    0.00s  0.04s  0.00s w\n`); return 0; };
C.who = (c) => { c.out(`alternant  pts/0        ${fmt.iso(c.L.t0)} ${fmt.hm(c.L.t0 - 35 * 6e4)} (10.20.30.51)\n`); return 0; };
C.uname = (c, args) => { const H = c.H; const a = args.join(''); const k = H.kernel, ver = '#1 SMP PREEMPT_DYNAMIC ' + X.kver(H); if (!a || a === '-s') { c.out('Linux\n'); return 0; } if (a === '-r') { c.out(k + '\n'); return 0; } if (a === '-n') { c.out(H.name + '\n'); return 0; } if (a === '-m') { c.out('x86_64\n'); return 0; } if (a === '-v') { c.out(ver + '\n'); return 0; } if (a === '-o') { c.out('GNU/Linux\n'); return 0; } c.out(`Linux ${H.name} ${k} ${ver} x86_64 GNU/Linux\n`); return 0; };
C.hostname = (c, args) => { const H = c.H; if (args[0] === '-I') { c.out(H.ip + ' \n'); return 0; } if (args[0] === '-f') { c.out(H.name + '.aurora-sport.fr\n'); return 0; } if (args[0] === '-i') { c.out(H.ip + '\n'); return 0; } if (args[0] && !args[0].startsWith('-')) { if (!isRoot(c)) { c.err('hostname: you must be root to change the host name\n'); return 1; } c.err('(simulation) on garde les noms des serveurs d\'Aurora.\n'); return 1; } c.out(H.name + '\n'); return 0; };
C.hostnamectl = (c, args) => { const H = c.H; if (args[0] && args[0] !== 'status') { if (args[0] === 'hostname') { c.out(H.name + '\n'); return 0; } c.err('(simulation) on garde les noms des serveurs d\'Aurora.\n'); return 1; } const os = H.fs['/etc/os-release'].c; const pretty = /PRETTY_NAME="([^"]+)"/.exec(os)[1];
  c.out(` Static hostname: ${H.name}\n       Icon name: computer-vm\n         Chassis: vm 🖴\n      Machine ID: ${H.machineId}\n         Boot ID: ${hex(H.name + 'boot', 32)}\n  Virtualization: microsoft\nOperating System: ${pretty}\n          Kernel: Linux ${H.kernel}\n    Architecture: x86-64\n Hardware Vendor: Microsoft Corporation\n  Hardware Model: Virtual Machine\nFirmware Version: Hyper-V UEFI Release v4.1\n   Firmware Date: Tue 2025-03-11\n    Firmware Age: 2y 10month 2w\n`.replace(' 🖴', '')); return 0; };
C.timedatectl = (c) => { const L = c.L; c.out(`               Local time: ${fmt.sys(L.now)}\n           Universal time: ${fmt.sys(L.now - TZ).replace('CET', 'UTC')}\n                 RTC time: ${fmt.sys(L.now - TZ).replace(' CET', '')}\n                Time zone: Europe/Paris (CET, +0100)\nSystem clock synchronized: yes\n              NTP service: active\n          RTC in local TZ: no\n`); return 0; };
C.date = (c, args) => { const L = c.L; let t = L.now; let f = null; for (let i = 0; i < args.length; i++) { const a = args[i]; if (a.startsWith('+')) f = a.slice(1); else if (a === '-d' || a === '--date') { const v = args[++i]; const tt = v === 'yesterday' ? t - 864e5 : v === 'tomorrow' ? t + 864e5 : /(\d+) days? ago/.test(v) ? t - (+/(\d+)/.exec(v)[1]) * 864e5 : parseSince(v, t); if (isNaN(tt) || tt == null) { c.err(`date: invalid date '${v}'\n`); return 1; } t = tt; } else if (a.startsWith('--date=')) { const v = a.slice(7); t = v === 'yesterday' ? t - 864e5 : parseSince(v, t); } else if (a === '-I' || a === '--iso-8601') f = '%F'; else if (a === '-R') f = '%a, %d %b %Y %T +0100'; else if (a === '-u') t -= 0; }
  if (!f) { c.out(fmt.date(t) + '\n'); return 0; }
  const d = loc(t); const FULLD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], FULLM = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const map = { Y: d.getUTCFullYear(), m: p2(d.getUTCMonth() + 1), d: p2(d.getUTCDate()), e: lpad(d.getUTCDate(), 2), H: p2(d.getUTCHours()), M: p2(d.getUTCMinutes()), S: p2(d.getUTCSeconds()), F: fmt.iso(t), T: fmt.hms(t), s: Math.floor(t / 1000), A: FULLD[d.getUTCDay()], a: DAY[d.getUTCDay()], B: FULLM[d.getUTCMonth()], b: MON[d.getUTCMonth()], j: String(Math.floor((t + TZ - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5) + 1).padStart(3, '0'), u: d.getUTCDay() || 7, w: d.getUTCDay(), Z: 'CET', z: '+0100', y: String(d.getUTCFullYear()).slice(2), V: '05', n: '\n', '%': '%', R: fmt.hm(t), D: `${p2(d.getUTCMonth() + 1)}/${p2(d.getUTCDate())}/${String(d.getUTCFullYear()).slice(2)}` };
  c.out(f.replace(/%([A-Za-z%])/g, (m, k) => map[k] != null ? map[k] : m) + '\n'); return 0; };
// ===================================================================== paquets (apt 3 / dpkg)
const PK = {}; X.PK = PK;
const pkg = (name, v, desc, bins, o = {}) => { PK[name] = Object.assign({ name, v, desc, bins, size: o.size || 400 }, o); };
const BIN = '/usr/bin/', SBIN = '/usr/sbin/';
pkg('coreutils', '9.7-3', 'GNU core utilities', ['ls', 'cat', 'cp', 'mv', 'rm', 'mkdir', 'rmdir', 'touch', 'chmod', 'chown', 'chgrp', 'ln', 'head', 'tail', 'wc', 'sort', 'uniq', 'cut', 'tr', 'tee', 'echo', 'printf', 'pwd', 'whoami', 'id', 'groups', 'date', 'df', 'du', 'stat', 'basename', 'dirname', 'readlink', 'realpath', 'seq', 'sleep', 'truncate', 'env', 'printenv', 'nl', 'uname', 'true', 'false', 'nice'].map(b => BIN + b));
pkg('bash', '5.2.37-2+b5', 'GNU Bourne Again SHell', [BIN + 'bash', BIN + 'sh', BIN + 'dash', BIN + 'clear']);
pkg('hostname', '3.25', 'utility to set/show the host name or domain name', [BIN + 'hostname']);
pkg('debianutils', '5.23.2', 'Miscellaneous utilities specific to Debian', [BIN + 'which', BIN + 'run-parts']);
pkg('sed', '4.9-2', 'GNU stream editor for filtering/transforming text', [BIN + 'sed']);
pkg('tar', '1.35+dfsg-3.1', 'GNU version of the tar archiving utility', [BIN + 'tar']);
pkg('grep', '3.11-4', 'GNU grep, egrep and fgrep', [BIN + 'grep', BIN + 'egrep']);
pkg('diffutils', '1:3.10-4', 'File comparison utilities', [BIN + 'diff']);
pkg('findutils', '4.10.0-3', 'utilities for finding files--find, xargs', [BIN + 'find', BIN + 'find']);
pkg('util-linux', '2.41-5', 'miscellaneous system utilities', [BIN + 'mount', BIN + 'umount', BIN + 'findmnt', BIN + 'lsblk', SBIN + 'blkid', SBIN + 'mkfs', BIN + 'more', BIN + 'dmesg', BIN + 'renice', BIN + 'su', BIN + 'logger']);
pkg('procps', '2:4.0.4-9', '/proc file system utilities', [BIN + 'ps', BIN + 'top', BIN + 'free', BIN + 'uptime', BIN + 'w', BIN + 'pgrep', BIN + 'pkill', BIN + 'kill', BIN + 'pidof']);
pkg('passwd', '1:4.17.4-2', 'change and administer password and group data', [SBIN + 'useradd', SBIN + 'usermod', SBIN + 'userdel', SBIN + 'groupadd', SBIN + 'groupdel', BIN + 'passwd', BIN + 'gpasswd']);
pkg('adduser', '3.152', 'add and remove users and groups', [SBIN + 'adduser', SBIN + 'deluser', SBIN + 'addgroup']);
pkg('login', '1:4.16.0-2+really2.41-5', 'system login tools', [BIN + 'getent', BIN + 'who']);
pkg('sudo', '1.9.16p2-3', 'Provide limited super user privileges to specific users', [BIN + 'sudo']);
pkg('systemd', '257.9-1~deb13u1', 'system and service manager', [SBIN + 'reboot', SBIN + 'shutdown', SBIN + 'poweroff', BIN + 'systemctl', BIN + 'journalctl', BIN + 'hostnamectl', BIN + 'timedatectl']);
pkg('iproute2', '6.15.0-1', 'networking and traffic control tools', [BIN + 'ip', BIN + 'ss']);
pkg('iputils-ping', '3:20240905-3', 'Tools to test the reachability of network hosts', [BIN + 'ping']);
pkg('apt', '3.0.3', 'commandline package manager', [BIN + 'apt', BIN + 'apt-get', BIN + 'apt-cache']);
pkg('dpkg', '1.22.21', 'Debian package management system', [BIN + 'dpkg']);
pkg('openssh-client', '1:10.0p1-7', 'secure shell (SSH) client, for secure access to remote machines', [BIN + 'ssh', BIN + 'ssh-keygen', BIN + 'ssh-copy-id', BIN + 'ssh-add', BIN + 'scp']);
pkg('openssh-server', '1:10.0p1-7', 'secure shell (SSH) server, for secure access from remote machines', [SBIN + 'sshd'], { units: ['ssh.service'] });
pkg('curl', '8.14.1-2', 'command line tool for transferring data with URL syntax', [BIN + 'curl']);
pkg('less', '668-1', 'pager program similar to more', [BIN + 'less']);
pkg('nano', '8.4-1', 'small, friendly text editor inspired by Pico', [BIN + 'nano']);
pkg('vim-tiny', '2:9.1.1230-2', 'Vi IMproved - enhanced vi editor - compact version', [BIN + 'vi', BIN + 'vim.tiny']);
pkg('file', '1:5.46-5', 'Recognize the type of data in a file using "magic" numbers', [BIN + 'file']);
pkg('nginx', '1.26.3-3+deb13u1', 'small, powerful, scalable web/proxy server', [SBIN + 'nginx'], { units: ['nginx.service'], size: 1450, deps: ['nginx-common'] });
pkg('cron', '3.0pl1-197', 'process scheduling daemon', [SBIN + 'cron'], { units: ['cron.service'] });
pkg('openssl', '3.5.4-1~deb13u1', 'Secure Sockets Layer toolkit - cryptographic utility', [BIN + 'openssl']);
pkg('man-db', '2.13.1-1', 'tools for reading manual pages', [BIN + 'man', BIN + 'apropos']);
pkg('nginx-common', '1.26.3-3+deb13u1', 'small, powerful, scalable web/proxy server - common files', [], { size: 192 });
pkg('lvm2', '2.03.31-2', 'Linux Logical Volume Manager', ['pvs', 'vgs', 'lvs', 'pvcreate', 'vgcreate', 'vgextend', 'vgdisplay', 'vgremove', 'lvcreate', 'lvextend', 'lvremove'].map(b => SBIN + b));
pkg('e2fsprogs', '1.47.2-3', 'ext2/ext3/ext4 file system utilities', [SBIN + 'mkfs.ext4', SBIN + 'resize2fs']);
pkg('lsof', '4.99.4+dfsg-2', 'utility to list open files', [BIN + 'lsof']);
pkg('logrotate', '3.22.0-1', 'Log rotation utility', [SBIN + 'logrotate']);
pkg('mariadb-common', '1:11.8.3-0+deb13u1', 'MariaDB common configuration files', [], { size: 96 });
pkg('mariadb-client', '1:11.8.3-0+deb13u1', 'MariaDB database client binaries', [BIN + 'mariadb', BIN + 'mysql', BIN + 'mariadb-dump', BIN + 'mysqldump'], { size: 31200 });
pkg('mariadb-server', '1:11.8.3-0+deb13u1', 'MariaDB database server binaries', [SBIN + 'mariadbd', BIN + 'mariadb-secure-installation'], { units: ['mariadb.service'], size: 118000, deps: ['mariadb-common', 'mariadb-client'] });
pkg('linux-image-amd64', '6.12.117-1', 'Linux for 64-bit PCs (meta-package)', [], { size: 13 });
pkg('tree', '2.2.1-1', 'displays an indented directory tree, in color', [BIN + 'tree'], { size: 112 });
pkg('htop', '3.4.1-5', 'interactive processes viewer', [BIN + 'htop'], { size: 412 });
const BASEPKG = ['coreutils', 'hostname', 'debianutils', 'bash', 'grep', 'sed', 'tar', 'diffutils', 'findutils', 'util-linux', 'procps', 'passwd', 'adduser', 'login', 'sudo', 'systemd', 'iproute2', 'iputils-ping', 'apt', 'dpkg', 'cron', 'openssh-client', 'openssh-server', 'openssl', 'lvm2', 'e2fsprogs', 'lsof', 'logrotate', 'linux-image-amd64', 'curl', 'less', 'nano', 'vim-tiny', 'file', 'man-db'];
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
    case 'update': { if (!isRoot(c)) { c.err('Error: Could not open lock file /var/lib/apt/lists/lock - open (13: Permission denied)\nError: Unable to lock directory /var/lib/apt/lists/\n'); return 100; } c.out(`Hit:1 ${mirror[0]} InRelease\nGet:2 ${mirror[1]} InRelease [47.3 kB]\nGet:3 ${mirror[2]} InRelease [43.4 kB]\nGet:4 ${mirror[2].replace(' ', '/')}/main amd64 Packages [96.2 kB]\nFetched 187 kB in 1s (241 kB/s)\n`); H.aptUpdated = L.now; H.noLists = false; L.st.aptUpdate = (L.st.aptUpdate || []).concat(H.name); const up = Object.keys(H.upgradable || {}); c.out(up.length ? `${up.length} package${up.length > 1 ? 's' : ''} can be upgraded. Run 'apt list --upgradable' to see ${up.length > 1 ? 'them' : 'it'}.\n` : 'All packages are up to date.\n'); return 0; }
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
      const go = (io) => { const w = io || c; let k = 0; for (const n of todo) w.out(`Get:${++k} ${mirror[0]}/main amd64 ${n} amd64 ${PK[n].v} [${kB(Math.round(PK[n].size / 3))}]\n`); w.out(`Fetched ${kB(Math.round(size / 3))} in 0s (${kB(Math.round(size / 2))}/s)\n`);
        for (const n of todo) { w.out(`Selecting previously unselected package ${n}.\n(Reading database ... ${34512 + Object.keys(H.pkgs).length * 37} files and directories currently installed.)\nPreparing to unpack .../${n}_${PK[n].v.replace(/^\d+:/, '')}_amd64.deb ...\nUnpacking ${n} (${PK[n].v}) ...\n`); }
        for (const n of todo) { w.out(`Setting up ${n} (${PK[n].v}) ...\n`); installBins(H, n, L.now); postInstall(L, H, w.out, n); }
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
      const up = Object.keys(H.upgradable || {}), kn = up.includes('linux-image-amd64'); if (!up.length) { c.out('Summary:\n  Upgrading: 0, Installing: 0, Removing: 0, Not Upgrading: 0\n'); return 0; }
      const go = (io) => { const w = io || c; for (const n of up) { w.out(`Preparing to unpack .../${n}_${H.upgradable[n]}_amd64.deb ...\nUnpacking ${n} (${H.upgradable[n]}) over (${H.pkgs[n].v}) ...\n`); } for (const n of up) { w.out(`Setting up ${n} (${H.upgradable[n]}) ...\n`); H.pkgs[n] = { v: H.upgradable[n] }; for (const u of (PK[n] || {}).units || []) if ((H.svc[u] || {}).active === 'active') { stopUnit(L, H, u); startUnit(L, H, u, {}); } } if (kn) { H.newKernel = KERNELS[1]; w.out(`Setting up linux-image-${KERNELS[1]} (6.12.121-1) ...\nupdate-initramfs: Generating /boot/initrd.img-${KERNELS[1]}\nGenerating grub configuration file ...\nFound linux image: /boot/vmlinuz-${KERNELS[1]}\nFound linux image: /boot/vmlinuz-${H.kernel}\ndone\n`); } H.procs.filter(p => !p.start).forEach(p => { p.start = L.now; }); H.upgradable = {}; L.st.upgraded = (L.st.upgraded || []).concat(H.name); return 0; };
      if (dfRow(H, H.mounts[0]).avail < 60 * MB) { c.err('Error: You don\'t have enough free space in /var/cache/apt/archives/.\n'); return 100; } c.out(`Upgrading:\n  ${up.join('  ')}\n\n${kn ? `Installing dependencies:\n  linux-image-${KERNELS[1]}\n\n` : ''}Summary:\n  Upgrading: ${up.length}, Installing: ${kn ? 1 : 0}, Removing: 0, Not Upgrading: 0\n  Download size: ${kn ? '107 MB' : '2,489 kB'}\n  Space needed: ${kn ? '128 MB' : '12.3 kB'} / ${fmt.hsize(dfRow(H, H.mounts[0]).avail).replace(/([KMGT])$/, ' $1')}B available\n\n`);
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

C.cron = (c) => { c.err('(simulation) cron se pilote avec systemctl.\n'); return 1; };

// ===================================================================== réseau : noms, ping, ip, curl
const isIp = s => /^\d+\.\d+\.\d+\.\d+$/.test(s || '');
function resolve(L, H, name) { if (!name) return null; if (isIp(name)) return { ip: name, name }; if (name === 'localhost') return { ip: '127.0.0.1', name }; if (name === H.name) return { ip: H.ip, name }; const full = name.includes('.') ? name.toLowerCase() : name.toLowerCase() + '.aurora-sport.fr'; return L.dns[full] ? { ip: L.dns[full], name: full } : null; }
const hostByIp = (L, H, ip) => ip === '127.0.0.1' || ip === H.ip ? H : Object.values(L.H).find(h => h.ip === ip) || null;
C.ping = (c, args) => {
  const o = opts(args, 'cWi'); const n = +(o.v.c || 4), host = o.args[0], H = c.H, L = c.L; if (!host) { c.err('ping: usage error: Destination address required\n'); return 1; }
  const r = resolve(L, H, host); if (!r) { c.err(`ping: ${host}: Name or service not known\n`); return 2; }
  const T = hostByIp(L, H, r.ip); const ok = T ? !T.down : Object.values(L.dns).includes(r.ip) || /^10\.20\.(0|10|30)\.1$/.test(r.ip); const lbl = r.name !== r.ip ? `${r.name} (${r.ip})` : r.ip; const ts = [];
  let out = `PING ${r.name} (${r.ip}) 56(84) bytes of data.\n`; if (ok) for (let k = 1; k <= n; k++) { const t = T === H ? 0.03 + k % 3 / 100 : 0.4 + hash(host + k) % 30 / 100; ts.push(t); out += `64 bytes from ${lbl}: icmp_seq=${k} ttl=${T === H ? 64 : 63} time=${t.toFixed(3)} ms\n`; }
  out += `\n--- ${r.name} ping statistics ---\n${n} packets transmitted, ${ts.length} received, ${ok ? 0 : 100}% packet loss, time ${(n - 1) * 1001 + 2}ms\n`; if (ok) out += `rtt min/avg/max/mdev = ${Math.min(...ts).toFixed(3)}/${(ts.reduce((a, b) => a + b, 0) / n).toFixed(3)}/${Math.max(...ts).toFixed(3)}/0.019 ms\n`;
  c.out(out); if (!o.v.c && c.tty) c.err('(simulation : ping s\'arrête après 4 paquets. Sur une vraie machine, il continue jusqu\'à Ctrl C.)\n'); return ok ? 0 : 1;
};
C.ip = (c, args) => { const H = c.H, w = args.filter(x => !x.startsWith('-')), br = args.includes('-br'), end = H.ip.split('.').pop();
  if (/^a(d(dr?)?)?$|^address$/.test(w[0] || '')) { c.out(br ? `lo               UNKNOWN        127.0.0.1/8 ::1/128 \neth0             UP             ${H.ip}/24 fe80::215:5dff:fe0a:${end}/64 \n` : `1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n    inet 127.0.0.1/8 scope host lo\n       valid_lft forever preferred_lft forever\n    inet6 ::1/128 scope host noprefixroute \n       valid_lft forever preferred_lft forever\n2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc mq state UP group default qlen 1000\n    link/ether ${H.mac} brd ff:ff:ff:ff:ff:ff\n    inet ${H.ip}/24 brd ${H.ip.replace(/\d+$/, '255')} scope global eth0\n       valid_lft forever preferred_lft forever\n    inet6 fe80::215:5dff:fe0a:${end}/64 scope link proto kernel_ll \n       valid_lft forever preferred_lft forever\n`); return 0; }
  if (/^r(o(u(te?)?)?)?$/.test(w[0] || '')) { const net = H.ip.replace(/\d+$/, ''); c.out(`default via ${net}1 dev eth0 proto static \n${net}0/24 dev eth0 proto kernel scope link src ${H.ip} \n`); return 0; }
  if (!w[0]) { c.err('Usage: ip [ OPTIONS ] OBJECT { COMMAND | help }\n'); return 255; } c.err(`Object "${w[0]}" is unknown, try "ip help".\n`); return 255; };
Object.assign(X._, { CAT, KINDS, hostByIp, resolve, mkProc, startUnit, stopUnit, unitName });
// ===================================================================== les machines d'Aurora : le poste d'administration et le serveur de production
const UNIT = {
  'ssh.service': ['OpenBSD Secure Shell server', 'man:sshd(8)', '/usr/sbin/sshd -D', 'multi-user.target'],
  'cron.service': ['Regular background program processing daemon', 'man:cron(8)', '/usr/sbin/cron -f', 'multi-user.target'],
  'nginx.service': ['A high performance web server and a reverse proxy server', 'man:nginx(8)', '/usr/sbin/nginx -g \'daemon on; master_process on;\'', 'multi-user.target'],
  'mariadb.service': ['MariaDB 11.8.3 database server', 'man:mariadbd(8)', '/usr/sbin/mariadbd', 'multi-user.target'],
  'systemd-journald.service': ['Journal Service', 'man:systemd-journald.service(8)', '/usr/lib/systemd/systemd-journald', null],
  'systemd-logind.service': ['User Login Management', 'man:systemd-logind.service(8)', '/usr/lib/systemd/systemd-logind', null],
  'systemd-timesyncd.service': ['Network Time Synchronization', 'man:systemd-timesyncd.service(8)', '/usr/lib/systemd/systemd-timesyncd', 'sysinit.target'],
};
const unitTxt = ([d, doc, ex, tg]) => `[Unit]\nDescription=${d}\nDocumentation=${doc}\nAfter=network.target\n\n[Service]\nExecStart=${ex}\nRestart=on-failure\n${tg ? `\n[Install]\nWantedBy=${tg}\n` : ''}`;
const SRV = 'srv-app01', ADM = 'poste-adm';
const HOSTS = X.HOSTS = { [ADM]: { ip: '10.20.30.51', mac: '00:15:5d:1e:30:51', mem: 7932.6, pw: 'Cadran-Gris-18' }, [SRV]: { ip: '10.20.10.40', mac: '00:15:5d:0a:10:40', mem: 3916.2, pw: 'Ancre-Rouge-31' } };
const KERNELS = ['6.12.117+deb13-amd64', '6.12.121+deb13-amd64'], KVER = { [KERNELS[0]]: 'Debian 6.12.117-1 (2026-11-14)', [KERNELS[1]]: 'Debian 6.12.121-1 (2028-01-25)' };
X.kver = H => KVER[H.kernel];
// fichiers types relus par Quentin, à copier puis à compléter
const TPL = X.TPL = {
  'site-simple.conf': 'server {\n    listen 80;\n    server_name NOM.aurora-sport.fr;\n    root /var/www/NOM;\n    index index.html;\n}\n',
  'site-https.conf': 'server {\n    listen 80;\n    server_name NOM.aurora-sport.fr;\n    return 301 https://$host$request_uri;\n}\n\nserver {\n    listen 443 ssl;\n    server_name NOM.aurora-sport.fr;\n    ssl_certificate /etc/nginx/ssl/NOM.crt;\n    ssl_certificate_key /etc/nginx/ssl/NOM.key;\n    root /var/www/NOM;\n    index index.html;\n}\n',
  'site-proxy.conf': 'server {\n    listen 80;\n    server_name NOM.aurora-sport.fr;\n    return 301 https://$host$request_uri;\n}\n\nserver {\n    listen 443 ssl;\n    server_name NOM.aurora-sport.fr;\n    ssl_certificate /etc/nginx/ssl/NOM.crt;\n    ssl_certificate_key /etc/nginx/ssl/NOM.key;\n\n    location / {\n        proxy_pass http://127.0.0.1:PORT;\n        proxy_set_header Host $host;\n        proxy_set_header X-Forwarded-For $remote_addr;\n    }\n}\n',
  'application.service': '[Unit]\nDescription=Application NOM\nAfter=network.target mariadb.service\n\n[Service]\nUser=COMPTE\nEnvironmentFile=/etc/NOM/NOM.env\nExecStart=/opt/NOM/bin/NOM\nRestart=on-failure\nRestartSec=5\n\n[Install]\nWantedBy=multi-user.target\n',
  'rotation': '/var/log/NOM/*.log {\n    daily\n    rotate JOURS\n    compress\n    delaycompress\n    missingok\n    notifempty\n    copytruncate\n}\n',
  'fiche-serveur.txt': 'FICHE SERVEUR\nNom :\nAdresse :\nRôle :\nServices :\nVolumes :\nCertificat valable jusqu\'au :\nSauvegardes :\nContact :\nDernière intervention :\n',
};
const fill = (t, o) => Object.keys(o).reduce((s, k) => s.split(k).join(o[k]), TPL[t]);
const APPUNIT = X.APPUNIT = fill('application.service', { NOM: 'materiel', COMPTE: 'materiel' }).replace('Application materiel', 'Prêt de matériel');
const ENVTXT = pw0 => `DB_HOST=127.0.0.1\nDB_NAME=materiel\nDB_USER=materiel\nDB_PASSWORD=${pw0}\nPHOTOS_DIR=/srv/materiel/photos\nPORT=8080\nLOG_LEVEL=info\n`;
const DBPW = X.DBPW = 'Kayak-Sable-64';
const SCHEMA = X.SCHEMA = `-- Application Prêt de matériel, version 2.4.1 (Ondalis)
CREATE TABLE objets (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nom VARCHAR(60) NOT NULL,
  categorie VARCHAR(30) NOT NULL,
  etat VARCHAR(20) NOT NULL DEFAULT 'disponible'
);
CREATE TABLE prets (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  objet_id INT NOT NULL,
  service VARCHAR(40) NOT NULL,
  depart DATE NOT NULL,
  retour DATE,
  FOREIGN KEY (objet_id) REFERENCES objets (id)
);
INSERT INTO objets (nom, categorie, etat) VALUES
  ('Vidéoprojecteur A', 'image', 'disponible'),
  ('Vidéoprojecteur B', 'image', 'prêté'),
  ('Barnum 3x3', 'événement', 'disponible'),
  ('Sono portable', 'événement', 'prêté'),
  ('Minibus 9 places', 'véhicule', 'disponible'),
  ('Caméra 360', 'image', 'disponible');
INSERT INTO prets (objet_id, service, depart, retour) VALUES
  (2, 'Formation', '2028-01-31', NULL),
  (4, 'Boutique', '2028-01-29', NULL),
  (1, 'Direction', '2028-01-10', '2028-01-12');
`;
const PHOTOS = ['barnum.jpg', 'camera-360.jpg', 'minibus.jpg', 'sono.jpg', 'videoprojecteur-a.jpg', 'videoprojecteur-b.jpg'];
function makeHost(L, name) {
  const def = HOSTS[name], srv = name === SRV, W = (srv && (L.spec.srv || {})) || {}, old = L.boot - 60 * 864e5; const H = { name, os: 'debian', ip: def.ip, mac: def.mac, mem: def.mem, lect: L.spec.key !== false ? { alternant: 1 } : {}, fs: {}, svc: {}, procs: [], journal: [], pkgs: {}, nextPid: 380, boot: L.boot, machineId: hex(name + 'mid', 32), kernel: KERNELS[0], upgradable: {}, pw: { alternant: def.pw }, last: {}, held: [] };
  const D = (p, m = 0o755, u = 0, g = 0) => { H.fs[p] = { t: 'd', m, u, g, mt: old }; }; const F = (p, c, m = 0o644, u = 0, g = 0, o = {}) => { H.fs[p] = Object.assign({ t: 'f', m, u, g, c, mt: old }, o); }; const Ln = (p, to) => { H.fs[p] = { t: 'l', m: 0o777, u: 0, g: 0, to, mt: old }; };
  ['/', '/boot', '/dev', '/etc', '/home', '/media', '/mnt', '/opt', '/run', '/srv', '/usr', '/var', '/usr/bin', '/usr/sbin', '/usr/lib', '/usr/lib/systemd', '/usr/lib/systemd/system', '/usr/local', '/usr/local/bin', '/usr/local/sbin', '/usr/share', '/usr/share/doc', '/var/backups', '/var/cache', '/var/cache/apt', '/var/cache/apt/archives', '/var/lib', '/var/log', '/var/log/apt', '/var/mail', '/var/spool', '/etc/systemd', '/etc/systemd/system', '/etc/systemd/system/multi-user.target.wants', '/etc/systemd/system/sysinit.target.wants', '/etc/systemd/system/timers.target.wants', '/etc/ssh', '/etc/ssh/sshd_config.d', '/etc/apt', '/etc/apt/sources.list.d', '/etc/skel', '/etc/sudoers.d', '/etc/cron.daily', '/etc/logrotate.d'].forEach(p => D(p));
  D('/root', 0o700); D('/tmp', 0o1777); D('/var/tmp', 0o1777); Ln('/bin', 'usr/bin'); Ln('/sbin', 'usr/sbin'); Ln('/lib', 'usr/lib'); F('/dev/null', '', 0o666, 0, 0, { dev: '1, 3' });
  F('/etc/os-release', 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION="13 (trixie)"\nVERSION_CODENAME=trixie\nID=debian\nHOME_URL="https://www.debian.org/"\nSUPPORT_URL="https://www.debian.org/support"\nBUG_REPORT_URL="https://bugs.debian.org/"\n');
  F('/etc/hostname', name + '\n'); F('/etc/hosts', `127.0.0.1\tlocalhost\n127.0.1.1\t${name}.aurora-sport.fr\t${name}\n`); F('/etc/resolv.conf', 'search aurora-sport.fr\nnameserver 10.20.0.53\n'); F('/etc/motd', '');
  const users = [['root', 0, 0, 'root', '/root', '/bin/bash'], ['daemon', 1, 1, 'daemon', '/usr/sbin', '/usr/sbin/nologin'], ['mail', 8, 8, 'mail', '/var/mail', '/usr/sbin/nologin'], ['www-data', 33, 33, 'www-data', '/var/www', '/usr/sbin/nologin'], ['nobody', 65534, 65534, 'nobody', '/nonexistent', '/usr/sbin/nologin'], ['sshd', 101, 65534, '', '/run/sshd', '/usr/sbin/nologin'], ['alternant', 1000, 1000, 'Alternant,,,', '/home/alternant', '/bin/bash'], ['quentin', 1001, 1001, 'Quentin (administrateur),,,', '/home/quentin', '/bin/bash']];
  const adm = W.ondalis ? 'alternant,quentin,ondalis' : 'alternant,quentin'; const groups = [['root', 0, ''], ['daemon', 1, ''], ['adm', 4, adm], ['disk', 6, ''], ['mail', 8, ''], ['sudo', 27, adm], ['www-data', 33, ''], ['shadow', 42, ''], ['users', 100, 'alternant,quentin'], ['nogroup', 65534, ''], ['alternant', 1000, ''], ['quentin', 1001, '']];
  if (srv && W.app) { users.push(['materiel', 990, 990, 'Application materiel', '/opt/materiel', '/usr/sbin/nologin']); groups.push(['materiel', 990, '']); } if (srv && W.ondalis) { users.push(['ondalis', 1006, 1006, 'Ondalis (prestataire),,,', '/home/ondalis', '/bin/bash']); groups.push(['ondalis', 1006, '']); }
  F('/etc/passwd', users.map(u => [u[0], 'x', ...u.slice(1)].join(':')).join('\n') + '\n'); F('/etc/group', groups.map(g => `${g[0]}:x:${g[1]}:${g[2]}`).join('\n') + '\n'); F('/etc/shadow', users.map(u => `${u[0]}:${u[1] >= 1000 && u[1] < 2000 ? '$y$j9T$' + fakeB64(u[0] + name, 22) + '$' + fakeB64(u[0] + name + 'h', 43) : '*'}:20380:0:99999:7:::`).join('\n') + '\n', 0o640, 0, 42);
  F('/etc/sudoers', '#\n# This file MUST be edited with the \'visudo\' command as root.\n#\nDefaults\tenv_reset\nDefaults\tmail_badpass\nDefaults\tsecure_path="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"\n\nroot\tALL=(ALL:ALL) ALL\n\n# Allow members of group sudo to execute any command\n%sudo\tALL=(ALL:ALL) ALL\n\n@includedir /etc/sudoers.d\n', 0o440);
  F('/etc/skel/.bashrc', '# ~/.bashrc: executed by bash(1) for non-login shells.\nHISTSIZE=1000\nalias ls=\'ls --color=auto\'\n'); F('/etc/skel/.profile', '# ~/.profile: executed by the command interpreter for login shells.\nif [ -f "$HOME/.bashrc" ]; then\n    . "$HOME/.bashrc"\nfi\n'); for (const u of users) if (u[1] >= 1000 && u[1] < 2000) mkHome(H, u[4], u[1], u[2], old);
  F('/etc/apt/sources.list.d/debian.sources', 'Types: deb\nURIs: http://deb.debian.org/debian\nSuites: trixie trixie-updates\nComponents: main non-free-firmware\nSigned-By: /usr/share/keyrings/debian-archive-keyring.pgp\n\nTypes: deb\nURIs: http://security.debian.org/debian-security\nSuites: trixie-security\nComponents: main non-free-firmware\nSigned-By: /usr/share/keyrings/debian-archive-keyring.pgp\n');
  F('/etc/ssh/sshd_config', '# This is the sshd server system-wide configuration file.\n# See sshd_config(5) for more information.\n\nInclude /etc/ssh/sshd_config.d/*.conf\n\n#Port 22\n#PermitRootLogin prohibit-password\n#PasswordAuthentication yes\nKbdInteractiveAuthentication no\nUsePAM yes\nX11Forwarding yes\nPrintMotd no\nAcceptEnv LANG LC_* COLORTERM NO_COLOR\nSubsystem\tsftp\t/usr/lib/openssh/sftp-server\n'); F('/etc/ssh/ssh_host_ed25519_key', '(clé de la machine)\n', 0o600); F('/var/log/apt/history.log', ''); F('/var/log/dpkg.log', '');
  F('/etc/logrotate.conf', '# see "man logrotate" for details\n\n# rotate log files weekly\nweekly\n\n# keep 4 weeks worth of backlogs\nrotate 4\n\n# create new (empty) log files after rotating old ones\ncreate\n\n# packages drop log rotation information into this directory\ninclude /etc/logrotate.d\n'); F('/etc/logrotate.d/apt', '/var/log/apt/history.log {\n  rotate 12\n  monthly\n  compress\n  missingok\n  notifempty\n}\n'); F('/etc/cron.daily/logrotate', '#!/bin/sh\n/usr/sbin/logrotate /etc/logrotate.conf\n', 0o755);
  const inst = p => { installBins(H, p, old); if (X.onInstall[p]) X.onInstall[p]({ now: old }, H); }; const en = (u, tg = 'multi-user.target') => Ln(`/etc/systemd/system/${tg}.wants/${u}`, (H.fs['/etc/systemd/system/' + u] ? '/etc/systemd/system/' : '/usr/lib/systemd/system/') + u); const unit = u => F('/usr/lib/systemd/system/' + u, unitTxt(UNIT[u])); BASEPKG.forEach(p => installBins(H, p, old));
  ['ssh.service', 'cron.service', 'systemd-journald.service', 'systemd-logind.service', 'systemd-timesyncd.service'].forEach(unit); en('ssh.service'); en('cron.service'); en('systemd-timesyncd.service', 'sysinit.target');
  H.mounts = [{ dev: '/dev/sda2', dv: '/dev/sda2', mp: '/', fs: 'ext4', size: 19.1 * GB, base: (W.base || 2.9) * GB, opt: 'rw,relatime,errors=remount-ro' }, { dev: 'udev', mp: '/dev', fs: 'devtmpfs', size: 1.9 * GB, fixed: 0, opt: 'rw,nosuid,relatime' }, { dev: 'tmpfs', mp: '/run', fs: 'tmpfs', size: 392 * MB, fixed: 1.1 * MB, opt: 'rw,nosuid,nodev,noexec,relatime' }, { dev: 'tmpfs', mp: '/tmp', fs: 'tmpfs', size: 1.9 * GB, base: 8192, opt: 'rw,nosuid,nodev' }, { dev: '/dev/sda1', dv: '/dev/sda1', mp: '/boot/efi', fs: 'vfat', size: 511 * MB, fixed: 4.4 * MB, opt: 'rw,relatime' }];
  X.blk.setup(H, srv ? W.disks || [] : []); if (!srv) { F('/home/alternant/notes.txt', `Mes notes d'alternance, deuxième année\n- srv-app01 : 10.20.10.40, premier serveur de production que je tiens\n- Empreinte de srv-app01, donnée par Quentin :\n  ${X.hostFpr({ ip: HOSTS[SRV].ip })}\n- Quentin : relit mes changements. Karim : DSI. Ondalis : a écrit l'application\n`, 0o644, 1000, 1000); if (L.spec.key !== false) keyFor(L, H); return H; }
  H.upgradable = W.up || {}; if (L.spec.key !== false) { const k = L.H[ADM].fs['/home/alternant/.ssh/id_ed25519.pub'].c; D('/home/alternant/.ssh', 0o700, 1000, 1000); F('/home/alternant/.ssh/authorized_keys', k, 0o600, 1000, 1000); }
  if (L.spec.hard !== false && L.spec.key !== false) F('/etc/ssh/sshd_config.d/10-aurora.conf', 'PasswordAuthentication no\nPermitRootLogin no\n');
  D('/srv/modeles'); for (const k in TPL) F('/srv/modeles/' + k, TPL[k]);
  D('/srv/ac'); D('/srv/ac/demandes', 0o2775, 0, 27); D('/srv/ac/certificats'); F('/srv/ac/LISEZMOI.txt', 'Autorité de certification interne d\'Aurora\n\n1. Dépose ta demande (.csr) dans /srv/ac/demandes.\n2. Le certificat signé (.crt) arrive dans /srv/ac/certificats. Un refus est expliqué dans un fichier .refus.txt.\n3. Durée : 90 jours. Ne dépose JAMAIS de clé privée ici.\n'); D('/usr/local/share/ca-certificates'); F('/usr/local/share/ca-certificates/aurora-ac.crt', X.tls.caPem(L));
  if (W.app) { D('/opt/materiel'); D('/opt/materiel/bin'); F('/opt/materiel/bin/materiel', '', 0o755, 0, 0, { sz: 14680064, bin: true }); F('/opt/materiel/schema.sql', SCHEMA); F('/opt/materiel/LISEZMOI.txt', 'Prêt de matériel, version 2.4.1, livrée par Ondalis\n\nProgramme : /opt/materiel/bin/materiel (écoute sur 127.0.0.1:8080)\nCompte    : materiel (déjà créé, sans connexion possible)\nRéglages  : variables DB_HOST, DB_NAME, DB_USER, DB_PASSWORD, PHOTOS_DIR, PORT, LOG_LEVEL\n            dans /etc/materiel/materiel.env (modèle : materiel.env.modele)\nTables    : /opt/materiel/schema.sql\nPhotos    : /srv/materiel/photos\nJournal   : /var/log/materiel/materiel.log\nContrôle  : GET /sante répond 200 si tout va bien, 503 sinon\n'); F('/opt/materiel/materiel.env.modele', ENVTXT('A_REMPLACER')); D('/etc/materiel', 0o750, 0, 990); D('/var/log/materiel', 0o750, 990, 4); D('/srv/materiel', 0o755, 990, 990); D('/srv/materiel/photos', 0o755, 990, 990); PHOTOS.forEach((p, k) => F('/srv/materiel/photos/' + p, '', 0o644, 990, 990, { sz: (W.photo || 3) * MB + k * 180000, bin: true })); }
  if (W.web) { inst('nginx-common'); inst('nginx'); unit('nginx.service'); en('nginx.service'); D('/var/www/materiel'); F('/var/www/materiel/index.html', '<!DOCTYPE html>\n<html lang="fr">\n<head><title>Prêt de matériel</title></head>\n<body>\n<h1>Prêt de matériel : ouverture prochaine</h1>\n</body>\n</html>\n'); }
  if (W.tls) { const k = 'cle-materiel'; const crt = X.tls.issue(L, { pub: k, subj: 'C = FR, O = Aurora, CN = materiel.aurora-sport.fr', san: ['materiel.aurora-sport.fr'] }, W.tls === true ? { nb: L.t0 - 9 * 864e5 } : { nb: W.tls }); F('/etc/nginx/ssl/materiel.key', X.tls.mkPem(L, 'key', { pub: k }), 0o600); F('/etc/nginx/ssl/materiel.crt', crt); F('/etc/nginx/sites-available/materiel', W.unit ? fill('site-proxy.conf', { NOM: 'materiel', PORT: '8080' }) : fill('site-https.conf', { NOM: 'materiel' })); Ln('/etc/nginx/sites-enabled/materiel', '/etc/nginx/sites-available/materiel'); delete H.fs['/etc/nginx/sites-enabled/default']; }
  if (W.db) { inst('mariadb-common'); inst('mariadb-client'); inst('mariadb-server'); unit('mariadb.service'); en('mariadb.service'); if (W.db === 'pret') { H.procs.push({ comm: 'mariadbd' }); const S = X.db.login({ now: old, mute: 1 }, H, { user: 'root', os: 'root' }).S; S.L = { now: old, st: {}, mute: 1 }; X.db.run(S, `CREATE DATABASE materiel; CREATE USER 'materiel'@'localhost' IDENTIFIED BY '${DBPW}'; GRANT SELECT, INSERT, UPDATE, DELETE ON materiel.* TO 'materiel'@'localhost'; USE materiel; ${SCHEMA}`, () => {}, () => {}, 'raw'); H.procs.pop(); } }
  if (W.unit) { F('/etc/materiel/materiel.env', ENVTXT(DBPW), 0o640, 0, 990); F('/etc/systemd/system/materiel.service', APPUNIT); en('materiel.service'); }
  if (W.vol) { const run = (cmd, a) => { const c = mkc({ L: { now: old, st: {}, sessions: [], mute: 1 }, H, user: 'root', cwd: '/', umask: 0o022 }, { out() {}, err() {} }, [cmd], {}); return C[cmd](c, a); }; run('pvcreate', ['/dev/sdb']); run('vgcreate', ['vg_donnees', '/dev/sdb']); run('lvcreate', ['-L', W.vol + 'G', '-n', 'lv_materiel', 'vg_donnees']); const dv = X.blk.lvPath('vg_donnees', 'lv_materiel'); run('mkfs.ext4', [dv]); const f = H.dev[dv].files; for (const k of ['', '/photos', ...PHOTOS.map(p => '/photos/' + p)]) { f[k] = H.fs['/srv/materiel' + k]; if (k) delete H.fs['/srv/materiel' + k]; } H.fs['/srv/materiel'] = Object.assign({}, f['']); H.fs['/etc/fstab'].c += `UUID=${H.dev[dv].uuid} /srv/materiel  ext4    defaults           0       2\n`; X.blk.doMount({ now: old }, H, dv, '/srv/materiel'); H.fstabSeen = H.fs['/etc/fstab'].c; }
  if (W.rot) F('/etc/logrotate.d/materiel', fill('rotation', { NOM: 'materiel', JOURS: '14' }));
  if (W.ondalis) { D('/home/ondalis/.ssh', 0o700, 1006, 1006); F('/home/ondalis/.ssh/authorized_keys', X.makeKey(L, 'ondalis', 'support@ondalis.example').pub, 0o600, 1006, 1006); }
  return H;
}
// clé de l'alternant, déjà créée et déjà acceptée par le serveur dans les missions qui suivent la première
const PASS = X.PASS = 'tente jaune sous la pluie';
function keyFor(L, H) { const k = X.makeKey(L, 'cle-alternant', 'alternant@poste-adm', PASS); H.fs['/home/alternant/.ssh'] = { t: 'd', m: 0o700, u: 1000, g: 1000, mt: L.boot }; const F = (n, c, m) => { H.fs['/home/alternant/.ssh/' + n] = { t: 'f', m, u: 1000, g: 1000, c, mt: L.boot }; }; F('id_ed25519', k.priv, 0o600); F('id_ed25519.pub', k.pub, 0o644); F('config', 'Host srv-app01\n    HostName srv-app01.aurora-sport.fr\n    User alternant\n    IdentityFile ~/.ssh/id_ed25519\n', 0o600); F('known_hosts', `srv-app01.aurora-sport.fr ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI${fakeB64(HOSTS[SRV].ip + 'hostkey', 43)}\n`, 0o600); L.agent = { [H.name]: [{ pub: k.b, f: '/home/alternant/.ssh/id_ed25519' }] }; }
// après « apt install » : fichiers, unité, activation et démarrage, comme les vrais paquets Debian
function postInstall(L, H, out, name) { if (X.onInstall[name]) X.onInstall[name](L, H); const u = (PK[name].units || [])[0]; if (!u) return; H.fs['/usr/lib/systemd/system/' + u] = { t: 'f', m: 0o644, u: 0, g: 0, c: unitTxt(UNIT[u]), mt: L.now }; const lp = `/etc/systemd/system/multi-user.target.wants/${u}`; if (!H.fs[lp]) { H.fs[lp] = { t: 'l', m: 0o777, u: 0, g: 0, to: '/usr/lib/systemd/system/' + u, mt: L.now }; out(`Created symlink '${lp}' → '/usr/lib/systemd/system/${u}'.\n`); } delete H.svc[u]; startUnit(L, H, u, {}); H.procs.filter(p => p.svc === u && !p.start).forEach(p => { p.start = L.now; }); }
const ORDER = ['systemd-journald.service', 'systemd-logind.service', 'systemd-timesyncd.service', 'cron.service', 'ssh.service', 'mariadb.service', 'nginx.service'];
function startAll(L, H) { mkProc(H, { pid: 1, ppid: 0, cmd: '/sbin/init', comm: 'systemd', rss: 13640, mem: 0.3, start: H.boot }); H.nextPid = 380; jlog(L, H, 'kernel', `Linux version ${H.kernel} (debian-kernel@lists.debian.org) #1 SMP PREEMPT_DYNAMIC ${KVER[H.kernel]}`, 5); const all = unitFiles(H).filter(u => /\.service$/.test(u)); for (const u of [...ORDER.filter(x => all.includes(x)), ...all.filter(x => !ORDER.includes(x))]) { const e = isEnabled(H, u); if (e !== 'enabled' && e !== 'static') continue; L.now += 900; startUnit(L, H, u, {}); } H.procs.filter(p => !p.start).forEach(p => { p.start = L.now; }); for (const n of unitFiles(H)) { const s = H.svc[n]; if (s && s.loaded == null) s.loaded = unitText(H, n); } }
function bootHost(L, H) { const t = L.now; L.now = H.boot; startAll(L, H); for (let k = H.boot + 3600e3; k < L.t0 - 6e5; k += 12 * 3600e3) jlog(L, H, 'CRON', '(root) CMD (cd / && run-parts --report /etc/cron.hourly)', 6, { t: k, unit: 'cron.service', pid: 2000 + (k / 1e5 | 0) % 900 }); L.now = t; }
// redémarrage : les services activés repartent, /etc/fstab est relu, les sessions sont coupées
function reboot(L, H) {
  for (const u of Object.keys(H.svc)) if (H.svc[u].active === 'active' && !/^systemd-/.test(u)) stopUnit(L, H, u); H.procs = []; H.held = []; H.svc = {}; for (const k of under(H, '/tmp')) delete H.fs[k]; L.now += 38e3; H.boot = L.now; if (H.newKernel) { H.kernel = H.newKernel; H.newKernel = null; } const bad = X.blk.bootMounts(L, H);
  if (bad) { H.down = 'emergency'; jlog(L, H, 'systemd', 'Reached target emergency.target - Emergency Mode.', 6); } else startAll(L, H); L.now += 9e3; L.st.reboots = (L.st.reboots || []).concat({ host: H.name, ok: !bad, t: L.now });
  for (const S of L.sessions) { let cut = false; while (S.cur.host === H.name && S.stack.length) { S.cur = S.stack.pop(); cut = true; } for (const k of Object.keys(S.sudo)) if (k.startsWith(H.name + ':')) delete S.sudo[k]; S.psql = S.cur.kind === 'sql'; if (cut) (L.R[S.name] = L.R[S.name] || { out: [] }).out.push(`Connection to ${H.name} closed by remote host.\nConnection to ${H.name} closed.${bad ? '\n(aide) le serveur est resté en mode secours : une ligne de /etc/fstab est fausse. Sur un vrai serveur, tu passerais par la console de la machine virtuelle. Ici, utilise « Réinitialiser ».' : '\n(aide) le serveur redémarre. Il répond de nouveau : reconnecte-toi avec ssh.'}`); }
}
X.reboot = reboot;
C.reboot = c => { if (!isRoot(c)) { c.err('Call to Reboot failed: Interactive authentication required.\n'); return 1; } if (c.H.name === ADM) { c.err('(simulation) garde ton poste allumé : c\'est le serveur que tu voulais redémarrer ? Vérifie l\'invite.\n'); return 1; } reboot(c.L, c.H); return 0; };
C.shutdown = (c, a) => a.includes('-r') ? C.reboot(c) : (c.err('(simulation) on n\'éteint pas srv-app01 : personne n\'est dans la salle pour le rallumer. Pour redémarrer : sudo reboot.\n'), 1); C.poweroff = c => C.shutdown(c, []);
// ===================================================================== création d'une mission, sauvegarde, restauration
let BASE = X.T0;
function createLab(spec) {
  spec = spec || {}; const t0 = BASE = spec.t0 || X.T0; const L = { spec, t0, now: t0, boot: t0 - (12 * 864e5 + 1 * 36e5 + 49 * 6e4), H: {}, st: { cmds: {} }, R: {}, sessions: [], pem: {}, keys: {}, agent: {}, job: 1480, dns: { 'poste-adm.aurora-sport.fr': HOSTS[ADM].ip, 'srv-app01.aurora-sport.fr': HOSTS[SRV].ip, 'materiel.aurora-sport.fr': HOSTS[SRV].ip, 'dc01.aurora-sport.fr': '10.20.0.53', 'deb.debian.org': '151.101.2.132', 'security.debian.org': '151.101.130.132' } };
  for (const n of [ADM, SRV]) L.H[n] = makeHost(L, n); if (spec.prep) spec.prep(L, X.helpers); for (const n in L.H) bootHost(L, L.H[n]); if (spec.after) spec.after(L, X.helpers); for (const n in L.H) L.H[n].journal.sort((a, b) => a.t - b.t); for (const r of Object.keys(spec.routers || {})) L.R[r] = { out: [] }; return L;
}
X.createLab = createLab;
const KEEP = ['now', 't0', 'boot', 'st', 'job', 'dns', 'pem', 'keys', 'agent', 'caPem'];
function snapshot(L) { const HS = {}; for (const n in L.H) { const H = L.H[n], fs = {}; for (const k in H.fs) if (!H.fs[k].pb) fs[k] = H.fs[k]; HS[n] = Object.assign({}, H, { fs }); } const o = { v: 1, H: HS, sess: L.sessions.map(S => ({ name: S.name, cur: S.cur, stack: S.stack, sudo: S.sudo, hist: S.hist.slice(-100) })) }; KEEP.forEach(k => { o[k] = L[k]; }); return JSON.stringify(o); }
function restore(spec, json) { const o = typeof json === 'string' ? JSON.parse(json) : json; const L = { spec, H: o.H, R: {}, sessions: [], saved: {} }; KEEP.forEach(k => { L[k] = o[k]; }); for (const s of o.sess || []) L.saved[s.name] = s; for (const n in L.H) for (const p of Object.keys(L.H[n].pkgs)) if (PK[p]) installBins(L.H[n], p, L.boot - 60 * 864e5, true); for (const r of Object.keys((spec && spec.routers) || {})) L.R[r] = { out: [] }; return L; }
X.snapshot = snapshot; X.restore = restore;
X.helpers = {
  write(H, p, c, m = 0o644, u = 0, g = 0, o = {}) { H.fs[p] = Object.assign({ t: 'f', m, u, g, c, mt: BASE - 3600e3 }, o); }, dir(H, p, m = 0o755, u = 0, g = 0) { H.fs[p] = { t: 'd', m, u, g, mt: BASE - 864e5 }; }, rm(H, p) { delete H.fs[p]; }, edit(H, p, f) { H.fs[p].c = f(H.fs[p].c); }, fill,
  log: (L, H, id, msg, prio, o) => jlog(L, H, id, msg, prio, o), run: (L, host, user, line) => runAs(L, host, user, line), at(L, t, f) { const n = L.now; L.now = t; f(); L.now = n; }, disable(H, u) { delete H.fs[`/etc/systemd/system/multi-user.target.wants/${u}`]; },
};
// exécution d'une ligne sans terminal (objectifs, essais)
function runAs(L, host, user, line, cwd) {
  const H = L.H[host]; let out = ''; const u = pw(H, user) || { home: '/' }; const io = { out: t => { out += t; }, err: t => { out += t; }, inp: null }; const pr = parse(line); if (pr.err || pr.incomplete) return { out: 'bash: syntax error', code: 2 };
  const ctx = { L, H, S: null, user, cwd: cwd || u.home, vars: {}, args: ['bash'], funcs: {}, last: 0, umask: 0o022 }; let code; try { code = runNode(pr.ast, ctx, io); } catch (e) { if (e instanceof ExitSig) code = e.code; else throw e; } return { out, code };
}
X.runAs = runAs;
// ===================================================================== lecture de l'état par les objectifs
const has = (L, k, v) => (L.st[k] || []).includes(v);
const api = X.api = {
  host: (L, n) => L.H[n], node: (L, n, p) => node(L.H[n], p), exists: (L, n, p) => !!node(L.H[n], p, false), file: (L, n, p) => { const x = node(L.H[n], p); return x && x.t === 'f' ? x.c || '' : null; },
  user: (L, n, u) => pw(L.H[n], u), group: (L, n, g) => gr(L.H[n], g), groups: (L, n, u) => gids(L.H[n], u).map(g => gname(L.H[n], g)), locked: (L, n, u) => X.locked(L.H[n], u), hasPw: (L, n, u) => !!(L.H[n].pw || {})[u],
  mode: (L, n, p) => { const x = node(L.H[n], p); return x ? x.m & 0o7777 : null; }, owner: (L, n, p) => { const x = node(L.H[n], p); return x ? [uname(L.H[n], x.u), gname(L.H[n], x.g)] : []; }, can: (L, n, u, p, w) => !!node(L.H[n], p) && traverse(L.H[n], u, p) && can(L.H[n], u, real(L.H[n], p), w),
  active: (L, n, u) => (L.H[n].svc[unitName(u)] || {}).active || 'inactive', enabled: (L, n, u) => isEnabled(L.H[n], unitName(u)), pkg: (L, n, p) => !!L.H[n].pkgs[p], get: (L, from, url) => httpReq(clone2(L), L.H[from], url), http: (L, from, url) => { const r = httpReq(clone2(L), L.H[from], url); return r.err ? 0 : r.code; },
  visited: (L, n, p) => has(L, 'visits', n + ':' + p), read: (L, n, p) => has(L, 'reads', n + ':' + p), listed: (L, n, p, f = '') => (L.st.lists || []).some(x => x.startsWith(`${n}:${p}:`) && [...f].every(ch => x.slice(`${n}:${p}:`.length).includes(ch))), here: L => L.st.here || '',
  helped: (L, c) => has(L, 'helps', c) || has(L, 'mans', c), man: (L, c) => has(L, 'mans', c), asUser: (L, n, u) => has(L, 'asuser', `${n}:${u}`), ssh: (L, to) => (L.st.ssh || []).some(x => x.to === to), curled: (L, to, code) => (L.st.http || []).some(x => x.to === to && (!code || x.code === code)), journal: (L, n, u) => (L.st.journal || []).some(x => x.host === n && x.units.includes(unitName(u))),
  sys: (L, n, verb, u) => (L.st.sysctl || []).some(x => x.host === n && x.verb === verb && x.units.includes(unitName(u))), ran: (L, re, n) => (L.st.lines || []).some(x => (!n || x.h === n) && re.test(x.l)), ok: (L, re, n) => (L.st.lines || []).some(x => (!n || x.h === n) && x.c === 0 && re.test(x.l)), run: runAs, st: L => L.st, clone: L => restore(L.spec, snapshot(L)),
};
// un objectif regarde sans laisser de trace : ni journal, ni statistique
const clone2 = L => ({ st: {}, now: L.now, dns: L.dns, pem: L.pem, caPem: L.caPem, H: L.H, sessions: [], view: true });

// ===================================================================== aide en français, à côté du message d'origine (jamais à sa place)
const AIDES = [
  [/nginx: \[emerg\] .* in (\S+):(\d+)/, m => `nginx donne le fichier et la ligne : ${m[1]}, ligne ${m[2]}. La vraie faute est souvent juste au-dessus : un point-virgule oublié.`],
  [/cannot load certificate(?: key)? "([^"]+)": BIO_new_file/, m => `nginx ne trouve pas ${m[1]}. Compare avec sudo ls -l /etc/nginx/ssl.`],
  [/key values mismatch/, () => 'le certificat et la clé privée ne vont pas ensemble. Le certificat doit venir de la demande faite avec cette clé.'],
  [/Bad configuration option|unsupported option/, () => 'sshd refuse ce fichier. Corrige-le AVANT de recharger le service, et garde ta session ouverte.'],
  [/^\S+: Permission denied \(publickey\)/m, () => 'le serveur n\'accepte que les clés, et aucune des tiennes n\'est acceptée. Si c\'était un essai, le durcissement fonctionne.'],
  [/UNPROTECTED PRIVATE KEY/, () => 'ta clé privée est lisible par d\'autres. SSH refuse de s\'en servir. Répare avec chmod 600.'],
  [/^curl: \(60\).*expired/m, () => 'le certificat est périmé. curl refuse, comme un navigateur.'],
  [/^curl: \(60\).*self-signed/m, () => 'ce certificat s\'est signé lui-même : aucune autorité ne se porte garante.'],
  [/^curl: \(60\) SSL: no alternative/m, () => 'le certificat est bon, mais pas pour ce nom-là.'],
  [/No space left on device/, () => 'le disque est plein. Commence par df -h pour savoir lequel, puis du pour trouver ce qui prend la place.'],
  [/ERROR 1698/, () => 'le compte root de la base n\'a pas de mot de passe : il reconnaît le root de Linux. Tape sudo mariadb.'],
  [/ERROR 1045/, () => 'compte ou mot de passe de base incorrect. Ce ne sont pas les comptes de Linux.'],
  [/ERROR 1064/, () => 'la base n\'a pas compris. La faute est au début du texte cité après « near », ou juste avant.'],
  [/ERROR 1142|ERROR 1044/, () => 'ce compte de base n\'a pas ce droit. C\'est peut-être voulu.'],
  [/ERROR 2002/, () => 'le serveur MariaDB ne répond pas. Vérifie-le avec systemctl status mariadb.'],
  [/mount point does not exist/, () => 'le dossier où poser le volume n\'existe pas encore : crée-le avec sudo mkdir.'],
  [/target is busy/, () => 'quelqu\'un ou un programme est encore dans ce dossier. Sors-en avec cd, arrête le service, puis réessaie.'],
  [/Bad magic number|wrong fs type/, () => 'il n\'y a pas de système de fichiers sur ce volume. Le créer se fait avec mkfs.ext4, et cela efface tout.'],
  [/insufficient free space|Insufficient free space/, () => 'le groupe de volumes n\'a plus assez de place libre. Regarde la colonne VFree de vgs.'],
  [/can't find UUID=|unreachable .*source/, () => 'aucun disque ne porte cet UUID. Recopie celui que donne blkid.'],
  [/Active: activating \(auto-restart\)/, () => 'le programme s\'arrête à peine lancé, et systemd réessaie sans fin. La raison est dans le journal, avant le mot « exited ».'],
  [/drop-ins of \S+ changed on disk|changed on disk\. Run/, () => 'le fichier de l\'unité a changé, mais systemd garde l\'ancien en mémoire : sudo systemctl daemon-reload.'],
  [/^sudo: cd: command not found/m, () => 'cd fait partie du shell, sudo ne peut pas la lancer. Regarde le dossier avec sudo ls et son chemin.'],
  [/enter a username matching/, () => 'un nom de compte s\'écrit en minuscules, sans accent ni espace.'],
  [/^bash: (\S+): command not found/m, m => { const n = m[1]; if (/[A-Z]/.test(n) && CMD[n.toLowerCase()]) return `Linux distingue majuscules et minuscules : essaie ${n.toLowerCase()}.`; if (['adduser', 'useradd', 'usermod', 'userdel', 'deluser', 'groupadd', 'groupdel', 'addgroup', 'nginx'].includes(n)) return `${n} est réservée à l'administrateur : mets sudo devant.`; const h = near(n); return h ? `la commande ${n} n'existe pas. Voulais-tu taper ${h} ?` : /^[a-z]+-/.test(n) ? `il manque sans doute une espace entre la commande et ses options.` : `aucune commande ne s'appelle ${n}. Vérifie l'orthographe, ou si le logiciel est installé.`; }],
  [/^sudo: (\S+): command not found/m, m => `sudo a bien marché, mais la commande ${m[1]} n'existe pas ici.`],
  [/is not in the sudoers file/, () => 'ce compte n\'a pas le droit d\'utiliser sudo. C\'est voulu : tout le monde n\'est pas administrateur.'],
  [/^Sorry, try again/m, () => 'mauvais mot de passe. Rien ne s\'affiche pendant la frappe, c\'est normal.'],
  [/invalid option -- '(.+?)'|unrecognized option '(.+?)'/, m => `l'option ${m[1] ? '-' + m[1] : m[2]} n'existe pas pour cette commande. Ajoute --help pour voir la liste.`],
  [/cannot (?:create regular file|create directory|touch|move|remove|open|access|open directory).*Permission denied|^bash: \S+: Permission denied/m, () => 'ton compte n\'a pas le droit de faire ça ici. Regarde les droits avec ls -l. Si l\'action est légitime, sudo peut aider.'],
  [/^cat: .*Permission denied|^cd: |^bash: cd: .*Permission denied|^(?:head|tail|grep|less): .*Permission denied/m, () => 'le fichier existe, mais ton compte n\'a pas le droit de l\'ouvrir.'],
  [/^bash: cd: (.+): Not a directory/m, m => `${m[1]} est un fichier. On entre dans un dossier avec cd, on lit un fichier avec cat.`],
  [/^cat: (.+): Is a directory/m, m => `${m[1]} est un dossier. Utilise ls pour voir ce qu'il contient.`],
  [/^bash: cd: (.+): No such file or directory/m, m => m[1][0] === '/' ? `le chemin ${m[1]} n'existe pas. Vérifie chaque nom avec ls.` : `il n'y a pas de dossier ${m[1]} ici. Regarde avec ls ; s'il est ailleurs, commence le chemin par /.`],
  [/^bash: cd: too many arguments/m, () => 'cd attend un seul chemin. Un nom qui contient une espace s\'écrit entre guillemets.'],
  [/No such file or directory/, () => 'ce nom n\'existe pas à cet endroit. Vérifie où tu es (pwd), ce qu\'il y a (ls), puis l\'orthographe.'],
  [/omitting directory/, () => 'pour copier un dossier entier, ajoute -r.'],
  [/^rm: cannot remove .*Is a directory/m, () => 'rm seul supprime des fichiers. Pour un dossier vide : rmdir. Pour un dossier et tout son contenu : rm -r, après vérification.'],
  [/Directory not empty/, () => 'rmdir refuse un dossier qui contient encore quelque chose. C\'est une protection.'],
  [/File exists/, () => 'ce dossier existe déjà : rien à créer.'],
  [/missing (?:file |destination file )?operand/, () => 'il manque quelque chose après la commande : le nom d\'un fichier, d\'un dossier, ou la destination.'],
  [/chmod: invalid mode/, () => 'les droits s\'écrivent comme u+x, g-w, ou avec trois chiffres de 0 à 7, comme 640.'],
  [/changing permissions of|changing ownership of/, () => 'seul le propriétaire change les droits de son fichier, et seul root change un propriétaire. Il faut sudo.'],
  [/invalid (user|group)/, m => `ce ${m[1] === 'user' ? 'compte' : 'groupe'} n'existe pas sur cette machine.`],
  [/Interactive authentication required/, () => 'commander un service demande les droits d\'administrateur : ajoute sudo.'],
  [/Unit (\S+) (?:not found|could not be found)/, m => `aucun service ne s'appelle ${m[1]}. Vérifie l'orthographe, ou si le paquet est installé.`],
  [/^Job for (\S+) failed/m, m => `le service a refusé : il garde ses anciens réglages, ou reste arrêté. La cause est dans son journal : sudo journalctl -u ${m[1].replace('.service', '')} -n 10.`],
  [/Unable to locate package (\S+)/, m => `apt ne connaît pas ${m[1]}. Rafraîchis d'abord la liste avec sudo apt update, puis vérifie le nom avec apt search.`],
  [/Could not open lock file/, () => 'installer un logiciel modifie toute la machine : il faut sudo.'],
  [/^curl: \(7\)/m, () => 'la machine existe, mais aucun serveur web ne répond sur ce port. Le service tourne-t-il ?'],
  [/^curl: \(6\)|Could not resolve hostname|Name or service not known/m, () => 'ce nom de machine est inconnu du DNS. Vérifie l\'orthographe.'],
  [/Permission denied, please try again/, () => 'compte ou mot de passe incorrect. Le compte demandé est écrit avant le @.'],
  [/^su: Authentication failure/m, () => 'mauvais mot de passe, ou compte verrouillé.'],
  [/already exists/, () => 'ce nom est déjà pris : inutile de le créer.'],
  [/does not exist/, () => 'ce nom n\'existe pas sur cette machine. Vérifie l\'orthographe.'],
  [/^bash: syntax error/m, () => 'la ligne est mal construite. Cherche un symbole en trop ou oublié : | & ; ( ) >'],
];
const near = n => { const so = x => [...x].sort().join(''); let b = null, bd = 3; for (const k of ['ls', 'cd', 'pwd', 'cat', 'less', 'head', 'tail', 'mkdir', 'touch', 'cp', 'mv', 'rm', 'grep', 'whoami', 'hostname', 'date', 'clear', 'man', 'chmod', 'chown', 'sudo', 'systemctl', 'journalctl', 'nano', 'exit', 'history', 'groups', 'passwd', 'curl', 'echo', 'sort', 'find', 'apt', 'ssh']) { if (so(n) === so(k)) return k; const d = lev(n, k); if (d < bd && d < Math.max(2, k.length - 1) && d <= Math.ceil(k.length / 3)) { b = k; bd = d; } } return b; };
function aide(out) { for (const [re, f] of AIDES) { const m = re.exec(out); if (m) return '(aide) ' + f(m); } return null; }

// ===================================================================== sessions interactives
function session(L, name) {
  const spec = (L.spec && L.spec.routers && L.spec.routers[name]) || {}; const home = spec.host || name, user = spec.user || 'alternant';
  const S = { L, name, home, cur: { host: home, user, cwd: spec.cwd || (pw(L.H[home], user) || {}).home || '/', umask: 0o022 }, stack: [], hist: [], sudo: {}, vars: {}, funcs: {}, last: 0, more: null, pend: null, mode: 'exec', noHelpKey: true };
  const sv = L.saved && L.saved[name]; if (sv) { S.cur = sv.cur; S.stack = sv.stack || []; S.hist = sv.hist || []; S.sudo = sv.sudo || {}; S.psql = S.cur.kind === 'sql'; }
  L.sessions = L.sessions.filter(x => x.name !== name); L.sessions.push(S); L.R[name] = L.R[name] || { out: [] }; return S;
}
// la ligne contient-elle un sudo qui demandera le mot de passe ?
function usesSudo(n) { if (!n || typeof n !== 'object') return false; if (n.k === 'simple') return n.words[0] === 'sudo' && n.words.length > 1 && !/^-[kKVh]/.test(n.words[1]); return Object.values(n).some(v => Array.isArray(v) ? v.some(usesSudo) : usesSudo(v)); }
const LECTURE = '\nWe trust you have received the usual lecture from the local System\nAdministrator. It usually boils down to these three things:\n\n    #1) Respect the privacy of others.\n    #2) Think before you type.\n    #3) With great power comes great responsibility.\n\nFor security reasons, the password you type will not be visible.\n\n';
function exec(S, line) {
  const L = S.L; const outs = []; const io = { out: t => outs.push(t), err: t => outs.push(t), tty: true, inp: null }; const R = L.R[S.name] = L.R[S.name] || { out: [] }; R.out = [];
  const fin = (extra = {}) => { let out = outs.join(''); if (out.endsWith('\n')) out = out.slice(0, -1); L.st.here = `${S.cur.host}:${S.cur.cwd}`; X.tls.caTick(L, L.H[SRV]); const h = aide(out) || S.doc; S.doc = null; if (h) R.out.push(h); return Object.assign({ out }, extra); };
  const post = ctx => {
    if (ctx.pushShell) { const ps = ctx.pushShell; ctx.pushShell = null; S.stack.push(Object.assign({}, S.cur)); S.cur = { host: ps.host || S.cur.host, user: ps.user, cwd: ps.cwd, umask: 0o022, kind: ps.kind }; if (ps.kind === 'sql') { S.cur.sql = ps.sql; S.cur.db = ps.db; S.cur.more = ''; S.psql = true; } }
    if (ctx.exitReq != null) { const k = S.cur.kind; if (S.stack.length) { const from = S.cur.host; S.cur = S.stack.pop(); outs.push(k === 'ssh' ? `logout\nConnection to ${from} closed.\n` : k === 'sudo' || k === 'su' ? 'logout\n' : ''); } else outs.push(`logout\n(simulation) Ce terminal reste ouvert : c'est ta session sur ${S.cur.host}.\n`); }
  };
  const handle = (r, ctx) => { if (r && typeof r === 'object' && r.ask) { S.pend = r; S.pctx = ctx; return fin(r.secret ? { ask: r.ask, secret: true } : { ask: r.ask }); } if (typeof r === 'number') { S.last = r; if (S.rec) { S.rec.c = r; S.rec = null; } } if (ctx) post(ctx); return fin(); };
  const run = (ast, text) => {
    const H = L.H[S.cur.host]; const ctx = { L, H, S, user: S.cur.user, cwd: S.cur.cwd, vars: S.vars, args: ['-bash'], funcs: S.funcs, last: S.last, umask: S.cur.umask, top: true, exp: S.exp || (S.exp = {}), oldpwd: S.oldpwd };
    const it = ast.items; const one = it.length === 1 && it[0].k === 'pipe' && it[0].cmds.length === 1 && it[0].cmds[0].k === 'simple' ? it[0].cmds[0] : null; ctx.interactive = !!one && !it[0].neg;
    if (one && !one.redir.length && (one.words[0] === 'clear' || one.words[0] === 'reset')) return fin({ clear: true });
    if (one) { const w = one.words, n = w[0] === 'man' ? w[w.length - 1] : w.includes('--help') ? w[0] === 'sudo' ? w[1] : w[0] : null; if (n && X.DOC[n]) S.doc = '(aide) ' + X.DOC[n].fr; }
    const rec = { h: S.cur.host, u: S.cur.user, l: text, c: null }; L.st.lines = (L.st.lines || []).concat(rec).slice(-300); let code = 0;
    try { code = runNode(ast, ctx, io); } catch (e) { if (e instanceof ExitSig) ctx.exitReq = e.code; else if (e instanceof ShErr) { outs.push(e.msg + '\n'); code = e.code; } else if (e instanceof BreakSig) code = 0; else { console.error(e); outs.push('(simulation) erreur interne : ' + e.message + '\n'); code = 1; } }
    S.cur.cwd = ctx.cwd; S.oldpwd = ctx.oldpwd; S.cur.umask = ctx.umask; S.last = ctx.last = code; rec.c = code;
    if (ctx.pending) { const p = ctx.pending; ctx.pending = null; rec.c = null; S.rec = rec; return handle(p, ctx); } post(ctx); return fin();
  };
  L.now += 2000;
  if (S.pend) { const p = S.pend; S.pend = null; let r; try { r = p.cont(line, p.direct ? { outs, fin, run } : io); } catch (e) { console.error(e); outs.push('(simulation) erreur interne : ' + e.message + '\n'); r = 1; } return p.direct ? r : handle(r, S.pctx); }
  if (S.cur.kind === 'sql') { if (line.trim()) S.hist.push(line); if (X.db.line(S, line, io.out) === 'exit') { S.cur = S.stack.pop(); S.psql = S.cur.kind === 'sql'; } return fin(); }
  const text = S.more != null ? S.more + '\n' + line : line; if (!text.trim()) { S.more = null; return fin(); }
  const pr = parse(text); if (pr.incomplete) { const hd = /<<-?\s*(['"]?)(\w+)\1/.exec(text); if (S.more == null) S.doc = hd ? `(aide) tout ce que tu tapes maintenant va dans le fichier. Écris ${hd[2]} seul sur une ligne pour finir.` : '(aide) la ligne n\'est pas finie, sans doute un guillemet oublié. Complète-la, ou abandonne avec Ctrl C.'; S.more = text; return fin({ ask: '> ' }); }
  S.more = null; S.hist.push(text); if (pr.err) { outs.push(`bash: ${pr.err}\n`); S.last = 2; return fin(); }
  const key = `${S.cur.host}:${S.cur.user}`, H0 = L.H[S.cur.host];
  if (S.cur.user !== 'root' && usesSudo(pr.ast) && !(S.sudo[key] > L.now - 15 * 6e4)) {
    let tries = 0; H0.lect = H0.lect || {}; if (!H0.lect[S.cur.user]) { outs.push(LECTURE); H0.lect[S.cur.user] = 1; }
    // K : sorties de l'appel en cours (chaque saisie est un nouvel appel d'exec)
    const ask = K => { S.pend = { direct: true, cont: (l, K2) => { if (l && l === (H0.pw || {})[S.cur.user]) { if (isSudoer(H0, S.cur.user)) S.sudo[key] = L.now; return K2.run(pr.ast, text); } if (++tries >= 3) { K2.outs.push('sudo: 3 incorrect password attempts\n'); S.last = 1; return K2.fin(); } K2.outs.push('Sorry, try again.\n'); return ask(K2); } }; return K.fin({ ask: `[sudo] password for ${S.cur.user}: `, secret: true }); };
    return ask({ outs, fin, run });
  }
  return run(pr.ast, text);
}
// écriture par l'éditeur nano de l'application (app/term.js)
function writeText(S, file, value) { const L = S.L, H = L.H[S.cur.host]; const ctx = { L, H, S, user: S.cur.user, cwd: S.cur.cwd, vars: S.vars, umask: S.cur.umask }; const p = file.replace(/^~(?=\/|$)/, (pw(H, S.cur.user) || {}).home); const c = mkc(ctx, { out() {}, err() {} }, ['nano'], {}); L.R[S.name].out = []; const w = openWriter(c, p, false); if (w.err) throw Error(`Error writing ${file}: ${w.err}`); w.write(value && !value.endsWith('\n') ? value + '\n' : value); w.close(); L.now += 2000; L.st.nano = (L.st.nano || 0) + 1; }
function prompt(S) { if (S.cur.kind === 'sql') return X.db.prompt(S.cur); const H = S.L.H[S.cur.host], u = S.cur.user, home = (pw(H, u) || {}).home; let d = S.cur.cwd; if (home && home !== '/' && (d === home || d.startsWith(home + '/'))) d = '~' + d.slice(home.length); return `${u}@${S.cur.host}:${d}${u === 'root' ? '#' : '$'} `; }
function complete(S, line) {
  if (S.pend || S.psql) return null; const H = S.L.H[S.cur.host]; const last = /([^\s|;&]*)$/.exec(line)[1], before = line.slice(0, line.length - last.length); const su = /(^|\s)sudo\s+$/.test(before); const first = !before.trim() || /[|;&]\s*$/.test(before) || su || /(^|\s)(which|man|type)\s+$/.test(before); let cands;
  if (first && !last.includes('/')) { const bins = new Set(Object.keys(BUILTIN).filter(x => /^[a-z]{2,}$/.test(x))); for (const d of PATHDIRS) if (S.cur.user === 'root' || su || !d.endsWith('sbin')) { const r = real(H, d); for (const k of kids(H, r)) bins.add(k); } cands = [...bins].filter(c => c.startsWith(last)).sort(); }
  else if (/systemctl\s+(status|start|stop|restart|reload|enable|disable|is-active|is-enabled)(\s+--now)?\s+$|journalctl(\s+\S+)*\s+-u\s+$/.test(before)) cands = unitFiles(H).filter(u => u.startsWith(last));
  else { const exp = last.replace(/^~(?=\/|$)/, (pw(H, S.cur.user) || {}).home || '~'); const dp = exp.includes('/') ? exp.slice(0, exp.lastIndexOf('/') + 1) : '', base = exp.slice(dp.length); const r = real(H, norm(dp || '.', S.cur.cwd)); if (!r || !H.fs[r] || H.fs[r].t !== 'd' || !can(H, S.cur.user, r, 'r')) return null; cands = kids(H, r).filter(k => k.startsWith(base) && (base.startsWith('.') || !k.startsWith('.'))).map(k => { const n = node(H, (r === '/' ? '' : r) + '/' + k); return last.slice(0, last.length - base.length) + k + (n && n.t === 'd' ? '/' : ''); }); }
  if (!cands.length) return null; if (cands.length === 1) return before + cands[0] + (cands[0].endsWith('/') ? '' : ' ');
  let pfx = cands[0]; for (const c of cands) while (!c.startsWith(pfx)) pfx = pfx.slice(0, -1); return pfx.length > last.length ? before + pfx : null;
}
function classify(t) {
  if (/^\(aide\)/.test(t)) return 'slx-aide'; if (/^\(simulation/.test(t)) return 'sys';
  if (/^●|^\s+Active: active/.test(t)) return 'slx-ok'; if (/^×|^\s+Active: (failed|activating)/.test(t)) return 'slx-ko'; if (/^○|^\s+Active: inactive/.test(t)) return 'slx-dim';
  if (/^[A-Z][a-z]{2} \d\d \d\d:\d\d:\d\d \S+ \S+: /.test(t)) return /(error|emerg|fail|Fail|denied|status=[1-9]|NOT in sudoers)/.test(t) ? 'slx-ko' : /(Started|Accepted)/.test(t) ? 'slx-ok' : 'slx-log';
  if (/^\d{4}-\d\d-\d\d \d\d:\d\d ERREUR/.test(t)) return 'slx-ko'; if (/^\d{4}-\d\d-\d\d \d\d:\d\d ALERTE|^(Warning|WARNING|Hint: )/.test(t)) return 'slx-warn';
  if (/^(bash: |Error: |Failed to |Job for |sudo: |ssh: |curl: \(|nginx: \[emerg\]|fatal: |Sorry, |su: |Host key verification|Permission denied|[a-z]+: (cannot|invalid|unrecognized|missing|failed|changing|target|.*: (No such|Is a dir|Permission|Not a dir))|(useradd|usermod|userdel|groupadd|groupdel|passwd|id): (?!password (updated|changed))|Unit \S+ could not|No manual entry|\S+ is not in the sudoers|.*Permission denied( \(.*\))?\.?$)/.test(t)) return 'err';
  if (/^(info: |Setting up |Created symlink|passwd: password (updated|changed)|nginx: .*(ok|successful)$|64 bytes from|All packages are up to date|HTTP\/1\.1 200)/.test(t)) return 'slx-ok'; if (/^HTTP\/1\.1 4/.test(t)) return 'err'; if (/^(Installing|Summary:|Upgrading:|REMOVING:|Get:\d|Hit:\d|Fetched )/.test(t)) return 'slx-dim'; return 'slx-n';
}
// ===================================================================== onglets et schéma
const health = (L, n) => { const H = L.H[n]; const bad = Object.keys(H.svc).filter(u => /^(failed|activating)$/.test(H.svc[u].active)); return { ok: !bad.length, bad }; };
function tabInfo(L, name) { const S = L.sessions.find(x => x.name === name); const n = S ? S.cur.host : name; if (!L.H[n]) return { ok: true, label: '' }; return { ok: health(L, n).ok, label: S && S.stack.some(s => s.host !== S.cur.host) ? `connecté à ${n} · ${L.H[n].ip}` : `Debian 13 · ${L.H[n].ip}` }; }
const legend = '<span class="full">service actif</span><span class="slx-lg-down">en échec, ou disque presque plein</span><span class="idle">arrêté ou absent</span>';
const SVC4 = [['ssh', 'accès'], ['nginx', 'web'], ['materiel', 'appli'], ['mariadb', 'base']];
function drawTopo(svg, lab, L, sel, RT, esc) {
  const S = L.sessions.find(x => x.name === ADM), H = L.H[SRV], rem = !!S && S.cur.host === SRV; const root = dfRow(H, H.mounts[0]), vol = H.mounts.find(m => m.mp === '/srv/materiel'), vr = vol && dfRow(H, vol); const h = health(L, SRV);
  const srv = (x, y) => `<rect x="${x}" y="${y}" width="28" height="36" rx="5" class="slx-tsrv"/><path d="M${x + 7} ${y + 10}h14M${x + 7} ${y + 18}h14" class="slx-tsl"/><circle cx="${x + 14}" cy="${y + 28}" r="3" class="slx-tled"/>`;
  const pill = ([u, t], k) => { const s = H.svc[u + '.service']; const st = !s ? 'none' : s.active === 'active' ? 'ok' : /^(failed|activating)$/.test(s.active) ? 'ko' : 'off'; const x = 390 + (k % 2) * 158, y = 118 + (k >> 1) * 40; return `<g class="slx-tsv ${st}"><rect x="${x}" y="${y}" width="152" height="32" rx="9"/><circle cx="${x + 16}" cy="${y + 16}" r="5"/><text x="${x + 30}" y="${y + 21}">${u}<tspan class="t" dx="7">${st === 'none' ? 'absent' : t}</tspan></text></g>`; };
  const bar = (y, name, r) => `<g class="slx-tdk ${!r ? 'none' : r.pct >= 90 ? 'ko' : r.pct >= 75 ? 'warn' : 'ok'}"><text x="398" y="${y + 11}">${name}</text><rect x="500" y="${y}" width="132" height="14" rx="7" class="bg"/>${r ? `<rect x="500" y="${y}" width="${Math.max(8, Math.min(132, 1.32 * r.pct)).toFixed(0)}" height="14" rx="7" class="fg"/>` : ''}<text x="688" y="${y + 11}" text-anchor="end">${r ? r.pct + ' %' : 'aucun'}</text></g>`;
  const box = (n, x, y, w, hh, extra, on, click) => `<g class="slx-tn ${on} ${(rem ? SRV : ADM) === n ? 'here' : ''}" ${click ? `data-r="${ADM}" tabindex="0" role="button" aria-label="Terminal de ${n}"` : ''}><rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="16" class="slx-tbox"/>${srv(x + 18, y + 16)}<text x="${x + 58}" y="${y + 32}" class="slx-tnm">${esc(n)}</text><text x="${x + 58}" y="${y + 50}" class="slx-tip">${L.H[n].ip}</text>${extra}</g>`;
  svg.innerHTML = `<path d="M242 150H378" class="slx-tl ${rem ? 'on' : ''}"/><text x="310" y="136" class="slx-tsub" text-anchor="middle">${rem ? 'ta session SSH' : 'réseau d\'Aurora'}</text>` + box(ADM, 42, 108, 200, 84, '', 'up', true) + box(SRV, 378, 44, 334, 214, SVC4.map(pill).join('') + bar(206, '/', root) + bar(230, '/srv/materiel', vr), H.down || !h.ok ? 'down' : 'up', false) + `<text x="${rem ? 545 : 142}" y="${rem ? 30 : 94}" class="slx-tyou" text-anchor="middle">tu es ici</text>`;
}
// ===================================================================== contrat ENGINE
X.engine = { session, exec, prompt, complete, classify, writeText, tabInfo, noHelpKey: true, help: () => X.HELP };
G.ENGINE = Object.assign({}, X.engine, { createLab, snapshot, restore, legend, drawTopo, api });
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

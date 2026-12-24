/* Uptime · Sauvegarder, restaurer, reprendre — moteur : journal, services, paquets et SSH (copie allégée de « btslinux »), puis
   disques, RAID (mdadm), mkfs, mount, tar, sha256sum, rsync, les serveurs srv-docs et srv-sauve, l'aide en français et window.ENGINE. */
(function (G) {
'use strict';
const X = G.BSV;
const { B, BUILTIN, BreakSig, C, CMD, DAY, ExitSig, MON, PATHDIRS, ShErr, TZ, basename, can, clone, dfRow, dirname, dispatch, getVar, modeStr, mountOf, note, fakeB64, fmt, fsz, gids, globRe, gname, gr,
  hash, hex, isRoot, isSudoer, kids, lines, loc, lpad, mkHome, mkc, mountUsed, node, norm, openWriter, opts, p2, pad, parse, parseSize, pw, readFile, real, runNode,
  runScript, traverse, uname, under } = X._; const { diskFull } = X.disk;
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
C.w = (c) => { const L = c.L; c.out(` ${fmt.hms(L.now)} up ${upStr(L.now - c.H.boot)},  1 user,  load average: 0.08, 0.03, 0.01\nUSER     TTY      FROM             LOGIN@   IDLE   JCPU   PCPU  WHAT\nalternant  pts/0    10.20.30.21       ${fmt.hm(L.t0 - 35 * 6e4)}    0.00s  0.04s  0.00s w\n`); return 0; };
C.who = (c) => { c.out(`alternant  pts/0        ${fmt.iso(c.L.t0)} ${fmt.hm(c.L.t0 - 35 * 6e4)} (10.20.30.21)\n`); return 0; };
C.uname = (c, args) => { const H = c.H; const a = args.join(''); const k = H.kernel, ver = '#1 SMP PREEMPT_DYNAMIC Debian 6.12.117-1 (2026-11-14)'; if (!a || a === '-s') { c.out('Linux\n'); return 0; } if (a === '-r') { c.out(k + '\n'); return 0; } if (a === '-n') { c.out(H.name + '\n'); return 0; } if (a === '-m') { c.out('x86_64\n'); return 0; } if (a === '-v') { c.out(ver + '\n'); return 0; } if (a === '-o') { c.out('GNU/Linux\n'); return 0; } c.out(`Linux ${H.name} ${k} ${ver} x86_64 GNU/Linux\n`); return 0; };
C.hostname = (c, args) => { const H = c.H; if (args[0] === '-I') { c.out(H.ip + ' \n'); return 0; } if (args[0] === '-f') { c.out(H.name + '.aurora.local\n'); return 0; } if (args[0] === '-i') { c.out(H.ip + '\n'); return 0; } if (args[0] && !args[0].startsWith('-')) { if (!isRoot(c)) { c.err('hostname: you must be root to change the host name\n'); return 1; } c.err('(simulation) on garde les noms des serveurs d\'Aurora.\n'); return 1; } c.out(H.name + '\n'); return 0; };
C.hostnamectl = (c, args) => { const H = c.H; if (args[0] && args[0] !== 'status') { if (args[0] === 'hostname') { c.out(H.name + '\n'); return 0; } c.err('(simulation) on garde les noms des serveurs d\'Aurora.\n'); return 1; } const os = H.fs['/etc/os-release'].c; const pretty = /PRETTY_NAME="([^"]+)"/.exec(os)[1];
  c.out(` Static hostname: ${H.name}\n       Icon name: computer-vm\n         Chassis: vm 🖴\n      Machine ID: ${H.machineId}\n         Boot ID: ${hex(H.name + 'boot', 32)}\n  Virtualization: microsoft\nOperating System: ${pretty}\n          Kernel: Linux ${H.kernel}\n    Architecture: x86-64\n Hardware Vendor: Microsoft Corporation\n  Hardware Model: Virtual Machine\nFirmware Version: Hyper-V UEFI Release v4.1\n   Firmware Date: Tue 2025-03-11\n    Firmware Age: 1y 8month 4w\n`.replace(' 🖴', '')); return 0; };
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
pkg('coreutils', '9.7-3', 'GNU core utilities', ['ls', 'cat', 'cp', 'mv', 'rm', 'mkdir', 'rmdir', 'touch', 'chmod', 'chown', 'chgrp', 'ln', 'head', 'tail', 'wc', 'sort', 'uniq', 'cut', 'tr', 'tee', 'echo', 'printf', 'pwd', 'whoami', 'id', 'groups', 'date', 'df', 'du', 'stat', 'basename', 'dirname', 'readlink', 'realpath', 'seq', 'sleep', 'env', 'printenv', 'nl', 'uname', 'true', 'false', 'nice'].map(b => BIN + b));
pkg('bash', '5.2.37-2+b5', 'GNU Bourne Again SHell', [BIN + 'bash', BIN + 'sh', BIN + 'dash', BIN + 'clear']);
pkg('hostname', '3.25', 'utility to set/show the host name or domain name', [BIN + 'hostname']);
pkg('debianutils', '5.23.2', 'Miscellaneous utilities specific to Debian', [BIN + 'which']);
pkg('grep', '3.11-4', 'GNU grep, egrep and fgrep', [BIN + 'grep', BIN + 'egrep']);
pkg('diffutils', '1:3.10-4', 'File comparison utilities', [BIN + 'diff']);
pkg('findutils', '4.10.0-3', 'utilities for finding files--find, xargs', [BIN + 'find', BIN + 'find']);
pkg('util-linux', '2.41-5', 'miscellaneous system utilities', [BIN + 'sha256sum', BIN + 'sync', BIN + 'more', BIN + 'dmesg', BIN + 'renice', BIN + 'su', BIN + 'logger']);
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
pkg('tar', '1.35+dfsg-3.1', 'GNU version of the tar archiving utility', [BIN + 'tar']);
pkg('rsync', '3.4.1+ds1-5', 'fast, versatile, remote (and local) file-copying tool', [BIN + 'rsync']);
pkg('mount', '2.41-5', 'tools for mounting and manipulating filesystems', [BIN + 'mount', BIN + 'umount', BIN + 'lsblk']);
pkg('e2fsprogs', '1.47.2-3+b3', 'ext2/ext3/ext4 file system utilities', [SBIN + 'mkfs.ext4', SBIN + 'blkid']);
pkg('udisks2', '2.10.1-12.1', 'D-Bus service to access and manipulate storage devices', [BIN + 'udisksctl']);
pkg('initramfs-tools', '0.148.3', 'generic modular initramfs generator (automation)', [SBIN + 'update-initramfs']);
pkg('samba', '2:4.22.4+dfsg-1~deb13u1', 'SMB/CIFS file, print, and login server for Unix', [SBIN + 'smbd'], { units: ['smbd.service'], size: 2300 });
pkg('mdadm', '4.4-11', 'Linux Software RAID', [SBIN + 'mdadm'], { size: 1240 });
const BASEPKG = ['tar', 'rsync', 'mount', 'e2fsprogs', 'udisks2', 'initramfs-tools', 'coreutils', 'hostname', 'debianutils', 'bash', 'grep', 'diffutils', 'findutils', 'util-linux', 'procps', 'passwd', 'adduser', 'login', 'sudo', 'systemd', 'iproute2', 'iputils-ping', 'apt', 'dpkg', 'cron', 'openssh-client', 'openssh-server', 'openssl', 'curl', 'less', 'nano', 'vim-tiny', 'file', 'man-db'];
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

KINDS['ssh.service'] = { start(L, H, name) { const p = mkProc(H, { cmd: 'sshd: /usr/sbin/sshd -D [listener] 0 of 10-100 startups', comm: 'sshd', svc: name, ports: [{ proto: 'tcp', addr: '0.0.0.0', port: 22 }], mem: 0.2, rss: 9000 }); jlog(L, H, 'sshd', 'Server listening on 0.0.0.0 port 22.', 6, { unit: name, pid: p.pid }); return { ok: true, pid: p.pid }; }, reload() { return { ok: true }; } };
C.smbd = (c) => { c.err('(simulation) samba se pilote avec systemctl (service smbd).\n'); return 1; };
C.sshd = (c) => { c.err('(simulation) sshd se pilote avec systemctl (service ssh).\n'); return 1; };
C.cron = (c) => { c.err('(simulation) cron se pilote avec systemctl.\n'); return 1; };

// ===================================================================== réseau : noms, ping, ip, curl
const isIp = s => /^\d+\.\d+\.\d+\.\d+$/.test(s || '');
function resolve(L, H, name) { if (!name) return null; if (isIp(name)) return { ip: name, name }; if (name === 'localhost') return { ip: '127.0.0.1', name }; if (name === H.name) return { ip: H.ip, name }; const full = name.includes('.') ? name.toLowerCase() : name.toLowerCase() + '.aurora.local'; return L.dns[full] ? { ip: L.dns[full], name: full } : null; }
const hostByIp = (L, H, ip) => ip === '127.0.0.1' || ip === H.ip ? H : Object.values(L.H).find(h => h.ip === ip) || null;
C.ping = (c, args) => {
  const o = opts(args, 'cWi'); const n = +(o.v.c || 4), host = o.args[0], H = c.H, L = c.L; if (!host) { c.err('ping: usage error: Destination address required\n'); return 1; }
  const r = resolve(L, H, host); if (!r) { c.err(`ping: ${host}: Name or service not known\n`); return 2; }
  const T = hostByIp(L, H, r.ip); const ok = !!T || Object.values(L.dns).includes(r.ip) || /^10\.20\.(0|10|30)\.1$/.test(r.ip); const lbl = r.name !== r.ip ? `${r.name} (${r.ip})` : r.ip; const ts = [];
  let out = `PING ${r.name} (${r.ip}) 56(84) bytes of data.\n`; if (ok) for (let k = 1; k <= n; k++) { const t = T === H ? 0.03 + k % 3 / 100 : 0.4 + hash(host + k) % 30 / 100; ts.push(t); out += `64 bytes from ${lbl}: icmp_seq=${k} ttl=${T === H ? 64 : 63} time=${t.toFixed(3)} ms\n`; }
  out += `\n--- ${r.name} ping statistics ---\n${n} packets transmitted, ${ts.length} received, ${ok ? 0 : 100}% packet loss, time ${(n - 1) * 1001 + 2}ms\n`; if (ok) out += `rtt min/avg/max/mdev = ${Math.min(...ts).toFixed(3)}/${(ts.reduce((a, b) => a + b, 0) / n).toFixed(3)}/${Math.max(...ts).toFixed(3)}/0.019 ms\n`;
  c.out(out); if (!o.v.c && c.tty) c.err('(simulation : ping s\'arrête après 4 paquets. Sur une vraie machine, il continue jusqu\'à Ctrl C.)\n'); return ok ? 0 : 1;
};
C.ip = (c, args) => { const H = c.H, w = args.filter(x => !x.startsWith('-')), br = args.includes('-br'), end = H.ip.split('.').pop();
  if (/^a(d(dr?)?)?$|^address$/.test(w[0] || '')) { c.out(br ? `lo               UNKNOWN        127.0.0.1/8 ::1/128 \neth0             UP             ${H.ip}/24 fe80::215:5dff:fe0a:${end}/64 \n` : `1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n    inet 127.0.0.1/8 scope host lo\n       valid_lft forever preferred_lft forever\n    inet6 ::1/128 scope host noprefixroute \n       valid_lft forever preferred_lft forever\n2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc mq state UP group default qlen 1000\n    link/ether ${H.mac} brd ff:ff:ff:ff:ff:ff\n    inet ${H.ip}/24 brd ${H.ip.replace(/\d+$/, '255')} scope global eth0\n       valid_lft forever preferred_lft forever\n    inet6 fe80::215:5dff:fe0a:${end}/64 scope link proto kernel_ll \n       valid_lft forever preferred_lft forever\n`); return 0; }
  if (/^r(o(u(te?)?)?)?$/.test(w[0] || '')) { const net = H.ip.replace(/\d+$/, ''); c.out(`default via ${net}1 dev eth0 proto static \n${net}0/24 dev eth0 proto kernel scope link src ${H.ip} \n`); return 0; }
  if (!w[0]) { c.err('Usage: ip [ OPTIONS ] OBJECT { COMMAND | help }\n'); return 255; } c.err(`Object "${w[0]}" is unknown, try "ip help".\n`); return 255; };

// ===================================================================== SSH : connexion par mot de passe, empreinte, retour avec exit
const fpr = H => 'SHA256:' + fakeB64(H.ip + 'hostkey', 43);
const motd = T => `Linux ${T.name} ${T.kernel} #1 SMP PREEMPT_DYNAMIC Debian 6.12.117-1 (2026-11-14) x86_64\n\nThe programs included with the Debian GNU/Linux system are free software;\nthe exact distribution terms for each program are described in the\nindividual files in /usr/share/doc/*/copyright.\n\nDebian GNU/Linux comes with ABSOLUTELY NO WARRANTY, to the extent\npermitted by applicable law.\n`;
C.ssh = (c, args) => {
  const H = c.H, L = c.L; const o = opts(args, 'plio'); let target = o.args[0]; const rest = o.args.slice(1);
  if (!target) { c.err('usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-B bind_interface] [-b bind_address]\n           [-c cipher_spec] [-D [bind_address:]port] [-E log_file]\n           [-e escape_char] [-F configfile] [-I pkcs11] [-i identity_file]\n           [-J destination] [-L address] [-l login_name] [-m mac_spec]\n           [-O ctl_cmd] [-o option] [-P tag] [-p port] [-R address]\n           [-S ctl_path] [-W host:port] [-w local_tun[:remote_tun]]\n           destination [command [argument ...]]\n'); return 255; }
  let user = o.v.l || c.user, host = target; if (target.includes('@')) { const k = target.lastIndexOf('@'); user = target.slice(0, k); host = target.slice(k + 1); }
  const port = +(o.v.p || 22); const r = resolve(L, H, host); if (!r) { c.err(`ssh: Could not resolve hostname ${host}: Name or service not known\n`); return 255; }
  const T = hostByIp(L, H, r.ip); if (!T || !T.procs.some(p => p.comm === 'sshd' && p.ports.some(x => x.port === port))) { c.err(`ssh: connect to host ${host} port ${port}: ${T || Object.values(L.dns).includes(r.ip) ? 'Connection refused' : 'Connection timed out'}\n`); return 255; }
  if (!c.interactive) { c.err('(simulation) tape ssh seul sur sa ligne.\n'); return 255; }
  const home = pw(H, c.user).home, kh = home + '/.ssh/known_hosts'; const known = () => { const n = H.fs[kh]; return !!n && n.c.split('\n').some(l => l.split(/\s+/)[0] === host); };
  let tries = 0; const sshPid = 5000 + hash(user + L.now) % 4000; const alog = m => jlog(L, T, 'sshd-session', m, 6, { unit: 'ssh.service', pid: sshPid });
  const askPw = () => ({ ask: `${user}@${host}'s password: `, secret: true, cont: (l, io) => {
    const u = pw(T, user); if (u && !X.locked(T, user) && l && l === (T.pw || {})[user] && !/nologin$|false$/.test(u.shell)) {
      alog(`Accepted password for ${user} from ${H.ip} port ${40000 + hash(String(L.now)) % 20000} ssh2`); alog(`pam_unix(sshd:session): session opened for user ${user}(uid=${u.uid}) by ${user}(uid=0)`);
      L.st.ssh = (L.st.ssh || []).concat({ from: H.name, to: T.name, user, t: L.now }); if (rest.length) { const x = X.runAs(L, T.name, user, rest.join(' ')); io.out(x.out); return x.code; }
      io.out(motd(T) + `Last login: ${fmt.date((T.last || {})[user] || L.t0 - 3 * 864e5).replace(' CET', '')} from 10.20.30.21\n`); T.last = T.last || {}; T.last[user] = L.now; c.ctx.pushShell = { host: T.name, user, cwd: u.home, kind: 'ssh' }; return 0; }
    alog(`Failed password for ${u ? '' : 'invalid user '}${user} from ${H.ip} port 51${sshPid % 900 + 100} ssh2`); if (++tries >= 3) { io.err(`${user}@${host}: Permission denied (publickey,password).\n`); return 255; } io.err('Permission denied, please try again.\n'); return askPw(); } });
  if (known()) return askPw();
  const cont = (l, io) => { const v = l.trim().toLowerCase(); if (v === 'no') { io.err('Host key verification failed.\n'); return 255; } if (v !== 'yes' && l.trim() !== fpr(T)) return { ask: "Please type 'yes', 'no' or the fingerprint: ", cont };
    const uid = pw(H, c.user).uid, d = home + '/.ssh'; if (!H.fs[d]) H.fs[d] = { t: 'd', m: 0o700, u: uid, g: uid, mt: L.now }; if (!H.fs[kh]) H.fs[kh] = { t: 'f', m: 0o600, u: uid, g: uid, c: '', mt: L.now }; H.fs[kh].c += `${host} ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI${fakeB64(T.ip + 'hostkey', 43)}\n`;
    io.err(`Warning: Permanently added '${host}' (ED25519) to the list of known hosts.\n`); return askPw(); };
  return { ask: `The authenticity of host '${host} (${r.ip})' can't be established.\nED25519 key fingerprint is ${fpr(T)}.\nThis key is not known by any other names.\nAre you sure you want to continue connecting (yes/no/[fingerprint])? `, cont };
};

// ===================================================================== disques, RAID logiciel, systèmes de fichiers, montages
// H.disks[nom] = { size, model, usb?, dead? } ; H.md.md0 = grappe ; H.blk['/dev/x'] = { t: 'ext4'|'raid', uuid, label, files } (contenu d'un volume démonté)
const TB = 1e12, vol = b => { const u = ['B', 'K', 'M', 'G', 'T']; let i = 0; while (b >= 1024 && i < 4) { b /= 1024; i++; } return (b < 10 ? b.toFixed(1).replace('.0', '') : String(Math.round(b))) + u[i]; };
const mkUuid = seed => hex(seed, 32).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
const devName = p => String(p || '').replace(/^\/dev\//, '');
function devOf(H, p) {
  if (/^LABEL=|^UUID=/.test(p || '')) { const [k, v] = p.split('='); const f = Object.keys(H.blk).find(d => H.blk[d][k.toLowerCase()] === v.replace(/"/g, '') && devOf(H, d)); return f ? devOf(H, f) : null; }
  if (!/^\/dev\//.test(p || '')) return null; const n = devName(p), D = H.disks[n]; if (D) return { path: p, n, size: D.size, type: 'disk', D };
  const m = /^(sd[a-z])(\d+)$/.exec(n); if (m && H.disks[m[1]] && (H.disks[m[1]].parts || {})[n]) return { path: p, n, size: H.disks[m[1]].parts[n].size, type: 'part', D: H.disks[m[1]] };
  if (H.md[n]) return { path: p, n, size: mdSize(H, H.md[n]), type: 'raid' + H.md[n].level, md: H.md[n] }; return null;
}
const mountsOf = (H, p) => H.mounts.filter(m => m.dev === p);
const holder = (H, n) => Object.values(H.md).find(a => a.mem.some(x => x.dev === n)) || null;
const diskNodes = H => { for (const k of Object.keys(H.fs)) if (/^\/dev\/(sd|md)/.test(k)) delete H.fs[k]; const add = n => { H.fs['/dev/' + n] = { t: 'f', m: 0o660, u: 0, g: 6, c: '', blk: 1, dev: '8, 0', mt: H.boot }; }; for (const n in H.disks) { add(n); Object.keys(H.disks[n].parts || {}).forEach(add); } Object.keys(H.md).forEach(add); };
// ---------------------------------------------------------------- mdadm
const TOL = { 0: 0, 1: null, 5: 1, 6: 2, 10: 1 };
const mdPer = (H, a) => Math.min(...a.mem.map(x => H.disks[x.dev] ? H.disks[x.dev].size : a.per || Infinity).concat(a.per || Infinity)) - 134217728;
function mdSize(H, a) { const per = a.per || mdPer(H, a); return Math.floor(a.level === 1 ? per : a.level === 0 ? per * a.n : a.level === 5 ? per * (a.n - 1) : a.level === 6 ? per * (a.n - 2) : per * a.n / 2); }
const mdUp = a => a.mem.filter(x => x.st === 'active').length;
const mdDead = a => a.n - mdUp(a) > (a.level === 1 ? a.n - 1 : TOL[a.level]);
const mdState = a => mdDead(a) ? 'clean, FAILED' : ['clean', mdUp(a) < a.n ? 'degraded' : '', a.sync ? (a.sync.k === 'resync' ? 'resyncing' : 'recovering') : ''].filter(Boolean).join(', ');
// la copie entre disques avance à chaque fois qu'on regarde la grappe, et avec le temps réel (ENGINE.tick)
function mdStep(L, H, a, pct) { if (!a.sync) return false; a.sync.p += pct; L.now += pct * 9e4; if (a.sync.p >= 100) { a.mem.forEach(x => { if (x.st === 'rebuild') x.st = 'active'; }); jlog(L, H, 'kernel', `md: ${a.name}: ${a.sync.k === 'resync' ? 'resync' : 'recovery'} done.`, 6); a.sync = null; a.ev += 18; } a.upd = L.now; return true; }
function mdFail(L, H, a, x) { x.st = 'faulty'; x.slot = -1; a.ev += 2; a.upd = L.now; if (a.sync) a.sync = null; jlog(L, H, 'kernel', `md/raid${a.level}:${a.name}: Disk failure on ${x.dev}, disabling device.`, 2); jlog(L, H, 'kernel', `md/raid${a.level}:${a.name}: Operation continuing on ${mdUp(a)} devices.`, 2); }
function mdAdd(L, H, a, dev) {
  const idx = a.nx = Math.max(a.nx == null ? a.n - 1 : a.nx, ...a.mem.map(y => y.idx)) + 1, x = { dev, idx, slot: -1, st: 'spare' }; a.mem.push(x); H.blk['/dev/' + dev] = { t: 'raid', uuid: a.uuid }; a.ev += 1;
  for (let i = 0; i < a.n; i++) if (!a.mem.some(y => y.slot === i) && !a.sync) { x.slot = i; x.st = 'rebuild'; a.sync = { k: 'recovery', p: 0 }; jlog(L, H, 'kernel', `md: recovery of RAID array ${a.name}`, 6); }
}
function mdCreate(L, H, name, level, devs, spares = []) {
  const a = H.md[name] = { name, level, n: devs.length, uuid: hex(H.name + name + devs, 32), t: L.now, upd: L.now, ev: 1, mem: devs.map((d, i) => ({ dev: d, idx: i, slot: i, st: 'active' })), sync: level ? { k: 'resync', p: 0 } : null }; a.per = mdPer(H, a);
  spares.forEach((d, i) => a.mem.push({ dev: d, idx: devs.length + i, slot: -1, st: 'spare' })); devs.concat(spares).forEach(d => { H.blk['/dev/' + d] = { t: 'raid', uuid: a.uuid }; }); delete H.blk['/dev/' + name]; diskNodes(H); jlog(L, H, 'kernel', `md/raid${level}:${name}: active with ${devs.length} out of ${devs.length} mirrors`, 6); return a;
}
const slots = (a, up, no) => Array.from({ length: a.n }, (_, i) => a.mem.some(x => x.slot === i && x.st === 'active') ? up : no).join('');
function mdstat(L, H) {
  const o = [`Personalities : ${Object.values(H.md).map(a => `[raid${a.level}]`).filter((x, i, t) => t.indexOf(x) === i).join(' ')}`];
  for (const a of Object.values(H.md)) { const kb = Math.floor(mdSize(H, a) / 1024), per = Math.floor(a.per / 1024);
    o.push(`${a.name} : active raid${a.level} ${a.mem.slice().sort((x, y) => y.idx - x.idx).map(x => `${x.dev}[${x.idx}]${x.st === 'faulty' ? '(F)' : x.st === 'spare' ? '(S)' : ''}`).join(' ')}`, `      ${kb} blocks super 1.2 ${a.level > 1 ? `level ${a.level}, 512k chunk, algorithm 2 ` : a.level === 0 ? '512k chunks' : ''}${a.level ? `[${a.n}/${mdUp(a)}] [${slots(a, 'U', '_')}]` : ''}`);
    if (a.sync) { const p = Math.min(99.9, a.sync.p), d = Math.floor(p / 5); o.push(`      [${'='.repeat(d)}>${'.'.repeat(20 - d)}]  ${a.sync.k} = ${p.toFixed(1).padStart(4)}% (${Math.floor(per * p / 100)}/${per}) finish=${((100 - p) * 1.8).toFixed(1)}min speed=182044K/sec`); }
    if (a.level) o.push(`      bitmap: ${a.sync ? 9 : 0}/15 pages [${a.sync ? 36 : 0}KB], 65536KB chunk`); o.push(''); }
  o.push('unused devices: <none>'); return o.join('\n') + '\n';
}
const ctime = t => fmt.date(t).replace(' CET', '');
function mdDetail(L, H, a) {
  const k = b => `${Math.floor(b / 1024)} (${(b / 1099511627776).toFixed(2)} TiB ${(b / 1e12).toFixed(2)} TB)`, cnt = s => a.mem.filter(x => s.includes(x.st)).length;
  const o = [`/dev/${a.name}:`, '           Version : 1.2', `     Creation Time : ${ctime(a.t)}`, `        Raid Level : raid${a.level}`, `        Array Size : ${k(mdSize(H, a))}`, `     Used Dev Size : ${k(a.per)}`, `      Raid Devices : ${a.n}`, `     Total Devices : ${a.mem.length}`, '       Persistence : Superblock is persistent', ''];
  if (a.level) o.push('     Intent Bitmap : Internal', ''); o.push(`       Update Time : ${ctime(a.upd)}`, `             State : ${mdState(a)} `, `    Active Devices : ${mdUp(a)}`, `   Working Devices : ${cnt(['active', 'rebuild', 'spare'])}`, `    Failed Devices : ${cnt(['faulty'])}`, `     Spare Devices : ${cnt(['spare', 'rebuild'])}`, '');
  if (a.level > 1) o.push('            Layout : left-symmetric', '        Chunk Size : 512K', ''); if (a.level) o.push('Consistency Policy : bitmap', ''); if (a.sync) o.push(`    ${a.sync.k === 'resync' ? ' Resync' : 'Rebuild'} Status : ${Math.floor(Math.min(99, a.sync.p))}% complete`, '');
  o.push(`              Name : ${H.name}:${a.name.slice(2)}  (local to host ${H.name})`, `              UUID : ${a.uuid.match(/.{8}/g).join(':')}`, `            Events : ${a.ev}`, '', '    Number   Major   Minor   RaidDevice State');
  const row = (n, d, r, s) => `   ${lpad(n, 5)}   ${lpad(d ? 8 : 0, 5)}    ${lpad(d ? (d.charCodeAt(2) - 97) * 16 : 0, 5)}    ${lpad(r, 5)}      ${s}`;
  for (let i = 0; i < a.n; i++) { const x = a.mem.find(y => y.slot === i); o.push(x ? row(x.idx, x.dev, i, `${x.st === 'rebuild' ? 'spare rebuilding' : 'active sync'}   /dev/${x.dev}`) : row('-', '', i, 'removed')); }
  const rest = a.mem.filter(x => x.slot < 0); if (rest.length) { o.push(''); rest.forEach(x => o.push(row(x.idx, x.dev, '-', `${x.st}   /dev/${x.dev}`))); } return o.join('\n') + '\n';
}
const mdNote = '(simulation) le temps est accéléré : la copie avance à chaque fois que tu regardes la grappe.\n';
C.mdadm = (c, args) => {
  const H = c.H, L = c.L, E = (m, k = 1) => { c.err('mdadm: ' + m + '\n'); return k; }; const seen = k => { if (c.S) note(c, 'md', k); };
  if (!args.length) { c.err('Usage: mdadm --help\n  for help\n'); return 2; } if (args[0] === '--version' || args[0] === '-V') { c.err('mdadm - v4.4 - 2024-11-07\n'); return 0; }
  if (args.includes('--help')) { c.out(X.helpText('mdadm')); return 0; }
  if (!isRoot(c)) return E('must be super-user to perform this action');
  const A = args.filter(a => a !== '--verbose' && a !== '-v'), dv = A.filter(a => a.startsWith('/dev/')), has = (...k) => A.some(a => k.includes(a));
  if (has('--create', '-C')) {
    const val = (...ks) => { for (let i = 0; i < A.length; i++) for (const k of ks) { if (A[i].startsWith(k + '=')) return A[i].slice(k.length + 1); if (A[i] === k) return A[i + 1]; if (/^-[a-z]$/.test(k) && new RegExp('^' + k + '\\d').test(A[i])) return A[i].slice(2); } return null; };
    const target = dv[0], devs = dv.slice(1), lv = val('--level', '-l'), n = +val('--raid-devices', '-n'), sp = +(val('--spare-devices', '-x') || 0);
    if (!/^\/dev\/md\d+$/.test(target || '')) return E('an md device must be given in this mode', 2); if (H.md[devName(target)]) return E(`${target} is already in use.`);
    if (lv == null) return E('a RAID level is needed to create an array.', 2); const level = +String(lv).replace(/^raid/, '').replace('mirror', '1').replace('stripe', '0'); if (!(level in TOL)) return E(`invalid raid level: ${lv}`, 2);
    if (!n) return E('no raid-devices specified.', 2); const min = { 0: 1, 1: 2, 5: 3, 6: 4, 10: 2 }[level]; if (n < min) return E(`at least ${min} raid-devices needed for level ${level}`, 2);
    if (devs.length > n + sp) return E(`You have listed more devices (${devs.length}) than are in the array(${n + sp})!`, 2); if (devs.length < n + sp) return E('You haven\'t given enough devices (real or missing) to create this array', 2);
    const warn = []; for (const p of devs) { const d = devOf(H, p); if (!d) return E(`cannot open ${p}: No such file or directory`); if (holder(H, d.n) || mountsOf(H, p).length || (d.D && Object.keys(d.D.parts || {}).some(q => mountsOf(H, '/dev/' + q).length))) return E(`cannot open ${p}: Device or resource busy`); if (H.blk[p] && H.blk[p].t === 'ext4') warn.push(`mdadm: ${p} appears to contain an ext2fs file system\n       size=${Math.floor(d.size / 1024)}K  mtime=${ctime(L.now - 9e8)}`); }
    if (new Set(devs).size !== devs.length) return E(`cannot open ${devs[0]}: Device or resource busy`);
    const go = io => { mdCreate(L, H, devName(target), level, devs.slice(0, n).map(devName), devs.slice(n).map(devName)); io.err('mdadm: Defaulting to version 1.2 metadata\nmdadm: array ' + target + ' started.\n'); return 0; };
    if (level === 1) c.err('mdadm: Note: this array has metadata at the start and\n    may not be suitable as a boot device.  If you plan to\n    store \'/boot\' on this device please ensure that\n    your boot-loader understands md/v1.x metadata, or use\n    --metadata=0.90\n'); if (level > 1) c.err('mdadm: layout defaults to left-symmetric\nmdadm: chunk size defaults to 512K\n'); if (warn.length) c.err(warn.join('\n') + '\n');
    if (has('--run', '-R') || (!warn.length && level !== 1)) return go(c); if (!c.interactive) { c.err('Continue creating array? \nmdadm: create aborted.\n'); return 1; }
    return { ask: 'Continue creating array? ', cont: (l, io) => /^y(es)?$/i.test(l.trim()) ? go(io) : (io.err('mdadm: create aborted.\n'), 1) };
  }
  const find = p => H.md[devName(p)];
  if (has('--detail', '-D')) { if (has('--scan', '-s') || has('-Ds')) { for (const a of Object.values(H.md)) c.out(`ARRAY /dev/${a.name} metadata=1.2 name=${H.name}:${a.name.slice(2)} UUID=${a.uuid.match(/.{8}/g).join(':')}\n`); return 0; }
    if (!dv.length) return E('No devices given.', 2); for (const p of dv) { const a = find(p); if (!a) return E(`cannot open ${p}: No such file or directory`); if (a.sync) { c.err(mdNote); mdStep(L, H, a, 34); } c.out(mdDetail(L, H, a)); seen(H.name + ':' + a.name + ':' + (mdUp(a) < a.n ? 'degraded' : 'clean')); } return 0; }
  if (has('--examine', '-E')) { for (const p of dv) { const b = H.blk[p]; if (!devOf(H, p)) return E(`cannot open ${p}: No such file or directory`); if (!b || b.t !== 'raid') { c.err(`mdadm: No md superblock detected on ${p}.\n`); return 1; } c.out(`${p}:\n          Magic : a92b4efc\n        Version : 1.2\n     Array UUID : ${b.uuid.match(/.{8}/g).join(':')}\n           Name : ${H.name}:0  (local to host ${H.name})\n`); } return 0; }
  if (has('--stop', '-S')) { for (const p of dv) { const a = find(p); if (!a) return E(`error opening ${p}: No such file or directory`); if (mountsOf(H, p).length) return E(`Cannot get exclusive access to ${p}:Perhaps a running process, mounted filesystem or active volume group?`); delete H.md[a.name]; diskNodes(H); c.err(`mdadm: stopped ${p}\n`); } return 0; }
  if (has('--zero-superblock')) { for (const p of dv) { if (holder(H, devName(p))) return E(`Couldn't open ${p} for write - not zeroing`); if (!H.blk[p] || H.blk[p].t !== 'raid') return E(`Unrecognised md component device - ${p}`); delete H.blk[p]; } return 0; }
  const toks = A.filter(a => a !== '--manage'), a = find(toks[0]); if (!a) return E(/^\/dev\//.test(toks[0]) ? `error opening ${toks[0]}: No such file or directory` : `unrecognized option '${toks[0]}'\nUsage: mdadm --help\n  for help`);
  let op = null, code = 0; for (const t of toks.slice(1)) {
    if (/^(--fail|-f|--set-faulty)$/.test(t)) { op = 'f'; continue; } if (/^(--remove|-r)$/.test(t)) { op = 'r'; continue; } if (/^(--add|-a|--re-add)$/.test(t)) { op = 'a'; continue; }
    if (!op) return E(`${t} does not appear to be an md device`); const n = devName(t), x = a.mem.find(y => y.dev === n);
    if (op === 'f') { if (!x) { code = E(`set device faulty failed for ${t}:  No such device`); continue; } if (x.st === 'active' && a.level && a.n - mdUp(a) + 1 > (a.level === 1 ? a.n - 1 : TOL[a.level])) { code = E(`set device faulty failed for ${t}:  Device or resource busy`); continue; } if (x.st !== 'faulty') mdFail(L, H, a, x); c.err(`mdadm: set ${t} faulty in /dev/${a.name}\n`); }
    if (op === 'r') { if (!x) { code = E(`hot remove failed for ${t}: No such device or address`); continue; } if (x.st === 'active' || x.st === 'rebuild') { code = E(`hot remove failed for ${t}: Device or resource busy`); continue; } a.mem.splice(a.mem.indexOf(x), 1); delete H.blk[t]; a.ev++; c.err(`mdadm: hot removed ${t} from /dev/${a.name}\n`); seen('removed:' + n); }
    if (op === 'a') { const d = devOf(H, t); if (!d) { code = E(`cannot find ${t}: No such file or directory`); continue; } if (d.D && d.D.dead) { code = E(`Failed to write metadata to ${t}`); continue; } if (x || holder(H, n) || mountsOf(H, t).length || Object.keys((d.D && d.D.parts) || {}).length) { code = E(`Cannot open ${t}: Device or resource busy`); continue; } if (d.size - 134217728 < a.per) { code = E(`${t} not large enough to join array`); continue; } mdAdd(L, H, a, n); c.err(`mdadm: added ${t}\n`); }
  } return code;
};
C['update-initramfs'] = (c, a) => { if (!isRoot(c)) { c.err('update-initramfs: you must be root\n'); return 1; } if (!a.includes('-u')) { c.err('You must specify at least one of -c, -u, or -d.\n'); return 1; } c.out(`update-initramfs: Generating /boot/initrd.img-${c.H.kernel}\n`); c.H.initrd = c.L.now; return 0; };
// ---------------------------------------------------------------- lsblk, blkid
C.lsblk = (c, args) => {
  const H = c.H, o = opts(args, 'o'), fsm = o.f.has('f'); const rows = []; if (c.S) note(c, 'lsblk', H.name); const mp = p => mountsOf(H, p).map(m => m.mp).join(',');
  const put = (pre, p, size, type, mm) => { const b = H.blk[p] || {}, m = mountsOf(H, p)[0]; let av = '', pc = ''; if (m && fsm) { const r = dfRow(H, m); av = vol(r.avail); pc = r.pct + '%'; } rows.push(fsm ? [pre + devName(p), b.t === 'raid' ? 'linux_raid_member' : b.t || '', b.t === 'raid' ? '1.2' : b.t === 'ext4' ? '1.0' : '', b.t === 'raid' ? `${H.name}:0` : b.label || '', b.t ? (b.t === 'raid' ? mkUuid(b.uuid) : b.uuid) : '', av, pc, mp(p)] : [pre + devName(p), mm, type === 'disk' && H.disks[devName(p)].usb ? '1' : '0', vol(size), '0', type, mp(p)]); };
  Object.keys(H.disks).sort().forEach(n => { const D = H.disks[n]; if (D.dead === 'gone') return; const maj = (n.charCodeAt(2) - 97) * 16; put('', '/dev/' + n, D.size, 'disk', `8:${maj}`); const ch = Object.entries(D.parts || {}).map(([k, v]) => [k, v.size, 'part']); const h = holder(H, n); if (h) ch.push([h.name, mdSize(H, h), 'raid' + h.level]); ch.forEach(([k, s, t], i) => put(i === ch.length - 1 ? '└─' : '├─', '/dev/' + k, s, t, t === 'part' ? `8:${maj + i + 1}` : '9:0')); });
  const hd = fsm ? ['NAME', 'FSTYPE', 'FSVER', 'LABEL', 'UUID', 'FSAVAIL', 'FSUSE%', 'MOUNTPOINTS'] : ['NAME', 'MAJ:MIN', 'RM', 'SIZE', 'RO', 'TYPE', 'MOUNTPOINTS']; const all = [hd, ...rows], w = hd.map((_, i) => Math.max(...all.map(r => r[i].length))), right = fsm ? [5, 6] : [2, 3, 4];
  c.out(all.map((r, k) => r.map((x, i) => i === r.length - 1 ? x : !fsm && i === 1 && k ? lpad(x, w[i]) : right.includes(i) ? lpad(x, w[i]) : pad(x, w[i])).join(' ').trimEnd()).join('\n') + '\n'); return 0;
};
C.blkid = (c, args) => { const H = c.H, l = args.filter(a => a[0] === '/'); if (!isRoot(c)) return 2; let k = 0; for (const p of (l.length ? l : Object.keys(H.blk).sort())) { const b = H.blk[p]; if (!b || !devOf(H, p)) continue; k++; c.out(b.t === 'raid' ? `${p}: UUID="${mkUuid(b.uuid)}" UUID_SUB="${mkUuid(p + b.uuid)}" LABEL="${H.name}:0" TYPE="linux_raid_member"\n` : `${p}:${b.label ? ` LABEL="${b.label}"` : ''} UUID="${b.uuid}" BLOCK_SIZE="4096" TYPE="${b.t}"\n`); } return k ? 0 : 2; };
// ---------------------------------------------------------------- mkfs, mount, umount
const V2 = 'mke2fs 1.47.2 (1-Jan-2025)\n';
C['mkfs.ext4'] = (c, args) => {
  const H = c.H, o = opts(args, 'Lm'), p = o.args[0]; if (!p) { c.err('Usage: mkfs.ext4 [-c|-l filename] [-b block-size] [-C cluster-size]\n\t[-i bytes-per-inode] [-I inode-size] [-J journal-options]\n'); return 1; }
  const d = devOf(H, p); if (!d) { c.err(`${V2}The file ${p} does not exist and no size was specified.\n`); return 1; } if (!isRoot(c)) { c.err(`${V2}Could not open ${p}: Permission denied\n`); return 1; }
  if (mountsOf(H, p).length) { c.err(`${V2}${p} is mounted; will not make a filesystem here!\n`); return 1; } if (holder(H, d.n) || Object.keys((d.type === 'disk' && d.D.parts) || {}).some(q => mountsOf(H, '/dev/' + q).length)) { c.err(`${V2}${p} is apparently in use by the system; will not make a filesystem here!\n`); return 1; }
  const go = io => { const n4 = Math.floor(d.size / 4096), lb = o.v.L || '', uuid = mkUuid(H.name + p + c.L.now); H.blk[p] = { t: 'ext4', uuid, label: lb.slice(0, 16), files: { '': { t: 'd', m: 0o755, u: 0, g: 0, mt: c.L.now }, '/lost+found': { t: 'd', m: 0o700, u: 0, g: 0, mt: c.L.now } } };
    io.out(`Creating filesystem with ${n4} 4k blocks and ${Math.floor(n4 / 4)} inodes\nFilesystem UUID: ${uuid}\nSuperblock backups stored on blocks: \n\t${[32768, 98304, 163840, 229376, 294912, 819200, 884736, 1605632, 2654208, 4096000, 7962624, 11239424].filter(x => x < n4).join(', ')}\n\nAllocating group tables: done                            \nWriting inode tables: done                            \nCreating journal (262144 blocks): done\nWriting superblocks and filesystem accounting information: done   \n\n`); c.L.now += 2e4; return 0; };
  c.out(V2); const b = H.blk[p]; if (b && b.t === 'ext4' && !o.f.has('F')) { c.out(`${p} contains a ext4 file system${b.label ? ` labelled '${b.label}'` : ''}\n`); if (!c.interactive) return 1; return { ask: 'Proceed anyway? (y,N) ', cont: (l, io) => /^y/i.test(l.trim()) ? go(io) : 1 }; } return go(c);
};
const isMp = (H, p) => H.mounts.find(m => m.mp === p);
function doMount(H, dev, mp, o = {}) { const b = H.blk[dev], d = devOf(H, dev); const hid = {}; for (const k of [mp, ...under(H, mp)]) { hid[k.slice(mp.length)] = H.fs[k]; delete H.fs[k]; } for (const k in b.files) H.fs[mp + k] = b.files[k]; b.files = null; const m = { dev, mp, fs: b.t, size: Math.floor(d.size * 0.984), base: 28672, hid }; if (o.ro) m.ro = true; H.mounts.push(m); }
function doUmount(H, m) { const f = {}; for (const k of [m.mp, ...under(H, m.mp)]) { f[k.slice(m.mp.length)] = H.fs[k]; delete H.fs[k]; } H.blk[m.dev].files = f; for (const k in m.hid) H.fs[m.mp + k] = m.hid[k]; H.mounts.splice(H.mounts.indexOf(m), 1); }
X.doMount = doMount; X.doUmount = doUmount;
const fstab = H => ((H.fs['/etc/fstab'] || {}).c || '').split('\n').map(l => l.replace(/#.*/, '').trim()).filter(Boolean).map(l => l.split(/\s+/)); X.fstab = fstab;
C.mount = (c, args) => {
  const H = c.H, o = opts(args, 'to', { all: 'a' }), E = (m, k = 32) => { c.err(m + '\n'); return k; };
  if (!args.length) { c.out(H.mounts.map(m => `${m.dev} on ${m.mp} type ${m.fs} (${m.ro ? 'ro' : 'rw'},${m.fs === 'ext4' ? 'relatime' : 'nosuid,nodev'})`).join('\n') + '\n'); return 0; }
  if (!isRoot(c)) return E(`mount: ${o.args[1] || o.args[0] || ''}: must be superuser to use mount.\n       dmesg(1) may have more information after failed mount system call.`);
  const one = (src, dst) => { const d = devOf(H, src); const mp = norm(dst, c.cwd);
    if (!node(H, mp)) return E(`mount: ${dst}: mount point does not exist.\n       dmesg(1) may have more information after failed mount system call.`); if (node(H, mp).t !== 'd') return E(`mount: ${dst}: mount point is not a directory.`);
    if (!d) return E(/^(LABEL|UUID)=/.test(src) ? `mount: ${dst}: can't find ${src}.` : `mount: ${dst}: special device ${src} does not exist.\n       dmesg(1) may have more information after failed mount system call.`);
    if (mountsOf(H, d.path).some(m => m.mp === mp)) return E(`mount: ${dst}: ${d.path} already mounted on ${mp}.\n       dmesg(1) may have more information after failed mount system call.`); const b = H.blk[d.path];
    if (!b || b.t !== 'ext4' || !b.files || (d.md && mdDead(d.md))) return E(b && b.t === 'raid' ? `mount: ${dst}: unknown filesystem type 'linux_raid_member'.\n       dmesg(1) may have more information after failed mount system call.` : `mount: ${dst}: wrong fs type, bad option, bad superblock on ${src}, missing codepage or helper program, or other error.\n       dmesg(1) may have more information after failed mount system call.`);
    doMount(H, d.path, mp, { ro: /\bro\b/.test(o.v.o || '') }); jlog(c.L, H, 'kernel', `EXT4-fs (${d.n}): mounted filesystem ${b.uuid} r/w with ordered data mode. Quota mode: none.`, 6); if (H.fs['/etc/fstab'] && H.fs['/etc/fstab'].mt > (H.sdReload || H.boot) && !H.hinted) { H.hinted = 1; c.err('mount: (hint) your fstab has been modified, but systemd still uses\n       the old version; use \'systemctl daemon-reload\' to reload.\n'); } return 0; };
  if (o.f.has('a')) { let code = 0; if (c.S) note(c, 'mounta', H.name); for (const f of fstab(H)) { if (f[1] === '/' || f[2] === 'swap' || f[1] === 'none' || /noauto/.test(f[3] || '')) continue; if (f.length < 3) { c.err(`mount: /etc/fstab: parse error at line -- ignored\n`); code = 1; continue; } if (isMp(H, f[1])) continue; code = one(f[0], f[1]) || code; } return code; }
  if (o.args.length === 1) { const f = fstab(H).find(x => x[1] === norm(o.args[0], c.cwd) || x[0] === o.args[0]); if (!f) return E(`mount: ${o.args[0]}: can't find in /etc/fstab.`, 1); if (isMp(H, f[1])) return E(`mount: ${f[1]}: ${isMp(H, f[1]).dev} already mounted on ${f[1]}.\n       dmesg(1) may have more information after failed mount system call.`); return one(f[0], f[1]); }
  return one(o.args[0], o.args[1]);
};
C.umount = (c, args) => {
  const H = c.H, o = opts(args); if (!o.args.length) { c.err('umount: bad usage\nTry \'umount --help\' for more information.\n'); return 1; } let code = 0;
  for (const t of o.args) { const p = norm(t, c.cwd), m = H.mounts.slice().reverse().find(x => x.mp === p || x.dev === t); if (!m) { c.err(`umount: ${t}: ${node(H, p) ? 'not mounted' : 'no mount point specified'}.\n`); code = 32; continue; } if (!isRoot(c)) { c.err(`umount: ${t}: must be superuser to unmount.\n`); code = 32; continue; }
    if (m.fixed != null || m.mp === '/' || c.L.sessions.some(S => [S.cur, ...S.stack].some(q => q.host === H.name && (q.cwd === m.mp || q.cwd.startsWith(m.mp + '/'))))) { c.err(`umount: ${t}: target is busy.\n`); code = 32; continue; } doUmount(H, m); } return code;
};
C.sync = () => 0;
C.udisksctl = (c, args) => {
  const H = c.H, o = opts(args, 'b', { '=block-device': 'b', 'block-device': 'b' }), v = o.args[0], p = o.v.b; if (v !== 'power-off') { c.err('Usage:\n  udisksctl COMMAND\n\nCommands:\n  power-off       Safely power off a drive\n(simulation) seule la commande power-off est reproduite ici.\n'); return 1; }
  const n = devName(p), D = H.disks[n]; if (!p || !D) { c.err(`Error looking up object for device ${p || ''}.\n`); return 1; } if (!isRoot(c)) { c.err('Error powering off drive: GDBus.Error:org.freedesktop.UDisks2.Error.NotAuthorizedCanObtain: Not authorized to perform operation (udisks-error-quark, 4)\n'); return 1; }
  if (!D.usb) { c.err(`(simulation) ${p} est un disque interne : on ne le débranche pas serveur allumé avec cette commande.\n`); return 1; } if ([p, ...Object.keys(D.parts || {}).map(k => '/dev/' + k)].some(q => mountsOf(H, q).length)) { c.err(`Error powering off drive: GDBus.Error:org.freedesktop.UDisks2.Error.DeviceBusy: The drive in use: Device ${p}1 is mounted (udisks-error-quark, 6)\n`); return 1; }
  unplug(c.L, H, n); c.err('(simulation) le disque est arrêté. Tu le débranches et tu le ranges dans le coffre de l\'accueil.\n'); return 0;
};
// un disque débranché garde son contenu : H.shelf[serial] = { D, blk }
function unplug(L, H, n) { const D = H.disks[n], b = {}; for (const p of ['/dev/' + n, ...Object.keys(D.parts || {}).map(k => '/dev/' + k)]) if (H.blk[p]) { b[p] = H.blk[p]; delete H.blk[p]; } H.shelf = H.shelf || {}; H.shelf[D.serial] = { n, D, b, t: L.now }; delete H.disks[n]; diskNodes(H); jlog(L, H, 'kernel', 'usb 2-1: USB disconnect, device number 4', 6); }
function plug(L, H, serial) { const s = (H.shelf || {})[serial]; if (!s) return; H.disks[s.n] = s.D; Object.assign(H.blk, s.b); delete H.shelf[serial]; diskNodes(H); jlog(L, H, 'kernel', `sd 6:0:0:0: [${s.n}] Attached SCSI disk`, 6); }
Object.assign(X, { mdCreate, mdAdd, mdFail, mdStep, mdUp, mdState, mdDead, diskNodes, plug, unplug, devOf });

// ===================================================================== empreintes SHA-256 (vrai calcul)
const K256 = (() => { const k = [], h = []; let n = 2; const fr = x => ((x - Math.floor(x)) * 4294967296) | 0; while (k.length < 64) { let p = true; for (let i = 2; i * i <= n; i++) if (n % i === 0) { p = false; break; } if (p) { if (h.length < 8) h.push(fr(Math.pow(n, 1 / 2))); k.push(fr(Math.pow(n, 1 / 3))); } n++; } return { k, h }; })();
function sha256(str) {
  const by = []; for (const ch of unescape(encodeURIComponent(str))) by.push(ch.charCodeAt(0)); const len = by.length * 8; by.push(128); while (by.length % 64 !== 56) by.push(0); for (let i = 7; i >= 0; i--) by.push(Math.floor(len / Math.pow(2, i * 8)) & 255);
  const H = K256.h.slice(), r = (x, n) => (x >>> n) | (x << (32 - n)); for (let o = 0; o < by.length; o += 64) { const w = []; for (let i = 0; i < 16; i++) w[i] = (by[o + i * 4] << 24) | (by[o + i * 4 + 1] << 16) | (by[o + i * 4 + 2] << 8) | by[o + i * 4 + 3]; for (let i = 16; i < 64; i++) { const a = w[i - 15], b = w[i - 2]; w[i] = (w[i - 16] + (r(a, 7) ^ r(a, 18) ^ (a >>> 3)) + w[i - 7] + (r(b, 17) ^ r(b, 19) ^ (b >>> 10))) | 0; }
    let [a, b, c, d, e, f, g, h] = H; for (let i = 0; i < 64; i++) { const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K256.k[i] + w[i]) | 0, t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0; h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0; } [a, b, c, d, e, f, g, h].forEach((x, i) => { H[i] = (H[i] + x) | 0; }); }
  return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
const sumOf = n => sha256(n.tar ? JSON.stringify(n.tar) + (n.bad ? '!' : '') : (n.c || '') + (n.sz != null ? ':' + n.sz : '') + (n.bad ? '!' : '')); X.sumOf = sumOf; X.sha256 = sha256;
C.sha256sum = (c, args) => {
  const o = opts(args, '', { check: 'c' }); let code = 0;
  if (o.f.has('c')) { let bad = 0, miss = 0; for (const f of o.args) { const r = readFile(c, f); if (r.err) { c.err(`sha256sum: ${f}: ${r.err}\n`); return 1; } const ls = lines(r.c).filter(l => /^[0-9a-f]{64} [ *]/.test(l)); if (!ls.length) { c.err(`sha256sum: ${f}: no properly formatted checksum lines found\n`); return 1; }
      for (const l of ls) { const nm = l.slice(66), q = readFile(c, nm); if (q.err) { c.err(`sha256sum: ${nm}: ${q.err}\n`); c.out(`${nm}: FAILED open or read\n`); miss++; continue; } const ok = sumOf(q.n) === l.slice(0, 64); c.out(`${nm}: ${ok ? 'OK' : 'FAILED'}\n`); if (!ok) bad++; if (c.S) (c.L.st.sums = c.L.st.sums || []).push({ h: c.H.name, p: q.p, ok, t: c.L.now }); } }
    if (miss) c.err(`sha256sum: WARNING: ${miss} listed file${miss > 1 ? 's' : ''} could not be read\n`); if (bad) c.err(`sha256sum: WARNING: ${bad} computed checksum${bad > 1 ? 's' : ''} did NOT match\n`); return bad || miss ? 1 : 0; }
  if (!o.args.length) { c.out(sha256(c.inp || '') + '  -\n'); return 0; } for (const f of o.args) { const r = readFile(c, f); if (r.err) { c.err(`sha256sum: ${f}: ${r.err}\n`); code = 1; continue; } c.out(`${sumOf(r.n)}  ${f}\n`); } return code;
};

// ===================================================================== tar (archives complètes et incrémentales) et rsync
// n.tar = { list: [[nom, nœud]], gz, dirs?: { dossier: [noms] }, lvl } ; le fichier de repères (--listed-incremental) porte n.snar = { t, files }
const TARX = 'Try \'tar --help\' or \'tar --usage\' for more information.\n';
C.tar = (c, argv) => {
  const H = c.H, L = c.L; let args = argv.slice(); if (args[0] && /^[a-zA-Z]+$/.test(args[0]) && /[ctxr]/.test(args[0])) args[0] = '-' + args[0];
  if (args.includes('--version')) { c.out('tar (GNU tar) 1.35\n'); return 0; }
  const F = new Set(), nm = []; let file = null, dir = null, snar = null; const LONG = { create: 'c', extract: 'x', get: 'x', list: 't', gzip: 'z', verbose: 'v', 'preserve-permissions': 'p' };
  for (let i = 0; i < args.length; i++) { const a = args[i]; if (a.startsWith('--')) { const m = /^--([^=]+)(?:=(.*))?$/.exec(a); if (LONG[m[1]]) F.add(LONG[m[1]]); else if (m[1] === 'file') file = m[2] != null ? m[2] : args[++i]; else if (m[1] === 'directory') dir = m[2] != null ? m[2] : args[++i]; else if (m[1] === 'listed-incremental') { snar = m[2] != null ? m[2] : args[++i]; } else { c.err(`tar: unrecognized option '${a}'\n${TARX}`); return 64; } }
    else if (a[0] === '-' && a.length > 1) { for (let k = 1; k < a.length; k++) { const ch = a[k]; if ('fCg'.includes(ch)) { const v = a.slice(k + 1) || args[++i]; if (v == null) { c.err(`tar: option requires an argument -- '${ch}'\n${TARX}`); return 64; } if (ch === 'f') file = v; else if (ch === 'C') dir = v; else snar = v; break; } if (!'cxtzvpaS'.includes(ch)) { c.err(`tar: invalid option -- '${ch}'\n${TARX}`); return 64; } F.add(ch); } } else nm.push(a); }
  const ops = ['c', 'x', 't'].filter(k => F.has(k)); if (!ops.length) { c.err(`tar: You must specify one of the '-Acdtrux', '--delete' or '--test-label' options\n${TARX}`); return 2; } if (ops.length > 1) { c.err(`tar: You may not specify more than one '-Acdtrux', '--delete' or  '--test-label' option\n${TARX}`); return 2; }
  if (!file) { c.err('tar: Refusing to read archive contents from terminal (missing -f option?)\ntar: Error is not recoverable: exiting now\n'); return 2; }
  let base = c.cwd; if (dir != null) { base = norm(dir, c.cwd); const n = node(H, base); if (!n || n.t !== 'd') { c.err(`tar: ${dir}: Cannot open: ${n ? 'Not a directory' : 'No such file or directory'}\ntar: Error is not recoverable: exiting now\n`); return 2; } }
  const fin = '\ntar: Exiting with failure status due to previous errors\n', long = (n, p) => `${X._.modeStr(n)} ${uname(H, n.u)}/${gname(H, n.g)} ${lpad(n.t === 'd' ? 0 : fsz(n), 9)} ${fmt.isot(n.mt).slice(0, 16)} ${p}`;
  if (ops[0] === 'c') {
    if (!nm.length) { c.err(`tar: Cowardly refusing to create an empty archive\n${TARX}`); return 2; }
    const w = openWriter(c, file, false); if (w.err) { c.err(`tar (child): ${file}: Cannot open: ${w.err}\ntar (child): Error is not recoverable: exiting now\n`.replace(/ \(child\)/g, F.has('z') ? ' (child)' : '')); return 2; } w.close();
    const arc = real(H, norm(file, c.cwd)); let code = 0, strip = false; const list = [], dirs = {}; let sp = null, sn = null, lvl = 0; if (snar && snar !== '/dev/null') { sp = norm(snar, c.cwd); const n = node(H, sp); if (n && n.snar) { sn = n.snar; lvl = 1; } }
    const files = {}; const seen = []; const err = m => { c.err(m + '\n'); code = 2; };
    const add = (abs, name) => { const n = node(H, abs, false); if (abs === arc) { c.err(`tar: ${name}: file is the archive; not dumped\n`); return; } if (n.t === 'd') { const nk = name.endsWith('/') ? name : name + '/'; if (!can(H, c.user, abs, 'r') || !can(H, c.user, abs, 'x')) { err(`tar: ${name}: Cannot open: Permission denied`); return; } const ks = kids(H, abs); if (snar) { dirs[nk] = ks; if (!sn || !sn.dirs[abs]) c.err(`tar: ${name.replace(/\/$/, '')}: Directory is new\n`); seen.push(abs); } list.push([nk, Object.assign({}, n)]); if (F.has('v')) c.out(nk + '\n'); ks.forEach(k => add((abs === '/' ? '' : abs) + '/' + k, nk + k)); return; }
      files[abs] = n.mt; if (sn && sn.files[abs] === n.mt) return; if (n.t === 'f' && !can(H, c.user, abs, 'r')) { err(`tar: ${name}: Cannot open: Permission denied`); return; } list.push([name, clone(n)]); if (F.has('v')) c.out(name + '\n'); };
    for (const a of nm) { const abs = norm(a, base); if (!node(H, abs)) { err(`tar: ${a}: Cannot stat: No such file or directory`); continue; } let name = a; if (a.startsWith('/')) { name = a.slice(1); if (!strip) { strip = true; c.err('tar: Removing leading `/\' from member names\n'); } } add(real(H, abs), name); }
    const n = H.fs[arc]; const tot = list.reduce((s, x) => s + 512 + (x[1].t === 'f' ? Math.ceil(fsz(x[1]) / 512) * 512 : 0), 1024); n.c = ''; n.tar = { list, lvl }; if (F.has('z')) n.tar.gz = 1; if (snar) n.tar.dirs = dirs; n.sz = F.has('z') ? Math.round(180 + list.reduce((s, x) => s + 60 + (x[1].t === 'f' ? fsz(x[1]) * 0.42 : 0), 0)) : Math.ceil(tot / 10240) * 10240; n.mt = L.now;
    if (sp) { let s = H.fs[real(H, sp)]; if (!s) { const x = openWriter(c, snar, false); if (x.err) { c.err(`tar: ${snar}: Cannot open: ${x.err}\ntar: Error is not recoverable: exiting now\n`); return 2; } x.close(); s = H.fs[real(H, sp)]; } s.c = `GNU tar-1.35-2\n${Math.floor(L.now / 1000)}\n`; s.snar = { t: L.now, files, dirs: Object.fromEntries(seen.map(d => [d, 1])) }; s.mt = L.now; }
    if (c.S) (L.st.tar = L.st.tar || []).push({ op: 'c', h: H.name, p: arc, lvl, n: list.filter(x => x[1].t === 'f').length }); if (code) c.err(fin.slice(1)); return code;
  }
  const r = readFile(c, file); if (r.err) { c.err(F.has('z') ? `tar (child): ${file}: Cannot open: ${r.err}\ntar (child): Error is not recoverable: exiting now\ntar: Child returned status 2\ntar: Error is not recoverable: exiting now\n` : `tar: ${file}: Cannot open: ${r.err}\ntar: Error is not recoverable: exiting now\n`); return 2; }
  if (!r.n.tar) { c.err(F.has('z') || /\.gz$/.test(file) ? '\ngzip: stdin: not in gzip format\ntar: Child returned status 1\ntar: Error is not recoverable: exiting now\n' : `tar: This does not look like a tar archive${fin}`); return 2; } const T = r.n.tar; if (F.has('z') && !T.gz) { c.err('\ngzip: stdin: not in gzip format\ntar: Child returned status 1\ntar: Error is not recoverable: exiting now\n'); return 2; }
  let list = T.list; const want = nm.map(x => x.replace(/^\//, '').replace(/\/$/, '')), hit = new Set(); if (want.length) list = list.filter(([p]) => want.some(w => { const ok = p.replace(/\/$/, '') === w || p.startsWith(w + '/'); if (ok) hit.add(w); return ok; })); if (r.n.bad) list = list.slice(0, Math.ceil(list.length / 2));
  let code = 0; if (c.S) (L.st.tar = L.st.tar || []).push({ op: ops[0], h: H.name, p: r.p, to: base, g: !!snar });
  for (const [p, n] of list) {
    if (ops[0] === 't') { c.out((F.has('v') ? long(n, p) : p) + '\n'); continue; }
    const abs = norm(p, base), par = real(H, dirname(abs)); if (F.has('v')) c.out(p + '\n'); if (!H.fs[par] && c.user) { let q = ''; for (const s of dirname(abs).split('/').filter(Boolean)) { q += '/' + s; if (!node(H, q)) X._.mkfile(c, q, '', true); } } const ex = node(H, abs, false), pp = real(H, dirname(abs));
    if (n.t === 'd') { if (ex) { if (c.user === 'root') Object.assign(ex, { m: n.m, u: n.u, g: n.g }); } else { if (!can(H, c.user, pp, 'w')) { c.err(`tar: ${p.replace(/\/$/, '')}: Cannot mkdir: Permission denied\n`); code = 2; continue; } H.fs[abs] = Object.assign({}, n); if (c.user !== 'root') { const u = pw(H, c.user); H.fs[abs].u = u.uid; H.fs[abs].g = u.gid; } }
      if (snar && T.dirs && T.dirs[p]) for (const k of kids(H, abs)) if (!T.dirs[p].includes(k)) { const q = abs + '/' + k; if (F.has('v')) c.out(`tar: Deleting ‘${p}${k}’\n`); under(H, q).forEach(z => delete H.fs[z]); delete H.fs[q]; } continue; }
    if (!(ex ? X._.canDelete(c, abs) : can(H, c.user, pp, 'w'))) { c.err(`tar: ${p}: Cannot open: Permission denied\n`); code = 2; continue; } if (diskFull(L, H, abs, c.user)) { c.err(`tar: ${p}: Cannot write: No space left on device\n`); code = 2; continue; }
    const nn = clone(n); if (c.user !== 'root') { const u = pw(H, c.user); nn.u = u.uid; nn.g = u.gid; } H.fs[abs] = nn;
  }
  for (const w of want) if (!hit.has(w)) { c.err(`tar: ${w}: Not found in archive\n`); code = 2; } if (r.n.bad) { c.err('\ngzip: stdin: unexpected end of file\ntar: Unexpected EOF in archive\ntar: Error is not recoverable: exiting now\n'); return 2; } if (code) c.err(fin.slice(1)); return code;
};
C.rsync = (c, args) => {
  const o = opts(args, 'e', { archive: 'a', verbose: 'v', compress: 'z', 'human-readable': 'h', 'dry-run': 'n', recursive: 'r', delete: 'delete', checksum: 'c' }), F = o.f, L = c.L, H = c.H; const A = o.args.slice(), dst = A.pop();
  if (args.includes('--version')) { c.out('rsync  version 3.4.1  protocol version 32\n'); return 0; } if (!A.length) { c.err('rsync error: syntax or usage error (code 1) at main.c(1820) [client=3.4.1]\n'); return 1; }
  const parse2 = s => { const m = /^(?:([\w.-]+)@)?([\w.-]+):(.*)$/.exec(s); return m && !s.startsWith('/') ? { user: m[1] || c.user, host: m[2], path: m[3] || '.' } : { path: s }; }; const D = parse2(dst), S0 = A.map(parse2); if (S0.some(s => s.host) && D.host) { c.err('The source and destination cannot both be remote.\nrsync error: syntax or usage error (code 1) at main.c(1428) [Receiver=3.4.1]\n'); return 1; } const R = D.host ? D : S0.find(s => s.host);
  const go = (io, T, ru) => {
    const DH = D.host ? T : H, du = D.host ? ru : c.user, home = u => (pw(DH, u) || {}).home || '/', dp = norm(D.path, D.host ? home(du) : c.cwd); const e = (m, k) => { io.err(m + '\n'); return k; }; const dc = { L, H: DH, S: c.S, user: du, cwd: '/', umask: 0o022 };
    const out = [], ch = []; let total = 0, sent = 0, code = 0; const v = F.has('v'), dry = F.has('n'), rec = F.has('a') || F.has('r');
    if (!node(DH, dp)) { const par = real(DH, dirname(dp)); if (!DH.fs[par]) return e(`rsync: [Receiver] mkdir "${dp}" failed: No such file or directory (2)\nrsync error: error in file IO (code 11) at main.c(791) [Receiver=3.4.1]`, 11); if (!can(DH, du, par, 'w')) return e(`rsync: [Receiver] mkdir "${dp}" failed: Permission denied (13)\nrsync error: error in file IO (code 11) at main.c(791) [Receiver=3.4.1]`, 11); if (!dry) X._.mkfile(dc, dp, '', true); ch.push(`created directory ${D.path.replace(/\/$/, '')}`); }
    const keep = new Set([dp]); const SHx = D.host ? H : (R ? T : H), su = D.host || !R ? c.user : ru;
    for (const s of S0) { const sp = norm(s.path, s.host ? (pw(SHx, su) || {}).home || '/' : c.cwd), sr = real(SHx, sp), sn = SHx.fs[sr]; if (!sn) { code = e(`rsync: [sender] link_stat "${sp}" failed: No such file or directory (2)`, 23); continue; }
      const walk = (abs, rel, name) => { const n = SHx.fs[abs], to = rel ? dp + '/' + rel : dp, par = real(DH, dirname(to)), ex = DH.fs[to]; keep.add(to); if (n.t === 'd') { if (!rec) { out.push(`skipping directory ${name || '.'}`); return; } if (!can(SHx, su, abs, 'r')) { code = e(`rsync: [sender] opendir "${abs}" failed: Permission denied (13)`, 23); return; } if (!ex || ex.t !== 'd') { if (rel && !(DH.fs[par] || dry)) return; if (rel && DH.fs[par] && !can(DH, du, par, 'w')) { code = e(`rsync: [generator] recv_generator: mkdir "${to}" failed: Permission denied (13)`, 23); return; } if (!dry) { const u = pw(DH, du); DH.fs[to] = Object.assign({}, n, du === 'root' ? {} : { u: u.uid, g: u.gid }); } out.push((name || '.') + '/'); } else if (!rel && !out.includes('./') && kids(SHx, abs).some(k => !DH.fs[dp + '/' + k])) out.push('./'); kids(SHx, abs).forEach(k => walk((abs === '/' ? '' : abs) + '/' + k, (rel ? rel + '/' : '') + k, (name && name !== '.' ? name + '/' : '') + k)); return; }
        const z = fsz(n); total += z; if (ex && ex.mt === n.mt && fsz(ex) === z && !(F.has('c') && sumOf(ex) !== sumOf(n))) return; if (!can(SHx, su, abs, 'r')) { code = e(`rsync: [sender] send_files failed to open "${abs}": Permission denied (13)`, 23); return; } if (!dry && !(DH.fs[par] && can(DH, du, par, 'w'))) { code = e(`rsync: [receiver] mkstemp "${dirname(to)}/.${basename(to)}.x7Qp2" failed: Permission denied (13)`, 23); return; } const mm = DH.mounts && mountOf(DH, to); if (mm && mm.ro) { code = e(`rsync: [receiver] mkstemp "${to}" failed: Read-only file system (30)`, 23); return; } if (mm && !dry && diskFull(L, DH, to, du)) { code = e(`rsync: [receiver] write failed on "${to}": No space left on device (28)`, 11); return; }
        out.push(name); sent += z; if (!dry) { const u = pw(DH, du); DH.fs[to] = Object.assign(clone(n), du === 'root' ? {} : { u: u.uid, g: u.gid }, F.has('a') ? {} : { mt: L.now }); } };
      const isDir = sn.t === 'd', slash = /\/$/.test(s.path) || s.path === '.'; walk(sr, isDir && slash ? '' : basename(sr), isDir && slash ? '' : basename(sr)); }
    if (F.has('delete') && rec) for (const k of under(DH, dp).sort((a, b) => b.length - a.length)) if (!keep.has(k) && !k.endsWith('/lost+found')) { const rel = k.slice(dp.length + 1); if (!S0.some(s => /\/$/.test(s.path)) && !S0.some(s => rel.startsWith(basename(norm(s.path, c.cwd)) + '/'))) continue; ch.push('deleting ' + rel + (DH.fs[k].t === 'd' ? '/' : '')); if (!dry) delete DH.fs[k]; }
    const nb = x => x.toLocaleString('en-US'), tx = sent + 120 + out.length * 62, rx = 35 + out.length * 19; if (v) io.out(`sending incremental file list\n${[...ch, ...out].join('\n')}${ch.length + out.length ? '\n' : ''}\nsent ${nb(tx)} bytes  received ${nb(rx)} bytes  ${nb((tx + rx) * 2 / 3 | 0)}.00 bytes/sec\ntotal size is ${nb(total)}  speedup is ${(total / (tx + rx)).toFixed(2)}${dry ? ' (DRY RUN)' : ''}\n`);
    if (code) io.err(`rsync error: some files/attrs were not transferred (see previous errors) (code ${code}) at main.c(1338) [sender=3.4.1]\n`); if (c.S) (L.st.rsync = L.st.rsync || []).push({ from: H.name, to: DH.name, dp, dry, del: F.has('delete'), n: out.length, code, t: L.now }); L.now += 6e4; return code;
  };
  if (!R) return go(c, H, c.user); const r = resolve(L, H, R.host); if (!r) { c.err(`ssh: Could not resolve hostname ${R.host}: Name or service not known\nrsync: connection unexpectedly closed (0 bytes received so far) [sender]\nrsync error: unexplained error (code 255) at io.c(232) [sender=3.4.1]\n`); return 255; } const T = hostByIp(L, H, r.ip); if (!T) { c.err(`ssh: connect to host ${R.host} port 22: Connection timed out\n`); return 255; } if (!c.interactive) { c.err('(simulation) tape rsync seul sur sa ligne quand la destination est une autre machine.\n'); return 255; }
  let tries = 0; const ask = () => ({ ask: `${R.user}@${R.host}'s password: `, secret: true, cont: (l, io) => { if (pw(T, R.user) && l === (T.pw || {})[R.user]) return go(io, T, R.user); if (++tries >= 3) { io.err(`${R.user}@${R.host}: Permission denied (publickey,password).\nrsync: connection unexpectedly closed (0 bytes received so far) [sender]\n`); return 255; } io.err('Permission denied, please try again.\n'); return ask(); } });
  const home = pw(H, c.user).home, kh = home + '/.ssh/known_hosts'; if (H.fs[kh] && H.fs[kh].c.includes(R.host + ' ')) return ask();
  const first = (l, io) => { const v = l.trim().toLowerCase(); if (v === 'no') { io.err('Host key verification failed.\n'); return 255; } if (v !== 'yes') return { ask: 'Please type \'yes\', \'no\' or the fingerprint: ', cont: first }; const uid = pw(H, c.user).uid; if (!H.fs[home + '/.ssh']) H.fs[home + '/.ssh'] = { t: 'd', m: 0o700, u: uid, g: uid, mt: L.now }; if (!H.fs[kh]) H.fs[kh] = { t: 'f', m: 0o600, u: uid, g: uid, c: '', mt: L.now }; H.fs[kh].c += `${R.host} ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI${fakeB64(T.ip + 'hostkey', 43)}\n`; io.err(`Warning: Permanently added '${R.host}' (ED25519) to the list of known hosts.\n`); return ask(); };
  return { ask: `The authenticity of host '${R.host} (${r.ip})' can't be established.\nED25519 key fingerprint is ${fpr(T)}.\nThis key is not known by any other names.\nAre you sure you want to continue connecting (yes/no/[fingerprint])? `, cont: first };
};
X.vfile = (c, p) => { if (p === '/proc/mdstat') { for (const a of Object.values(c.H.md || {})) if (a.sync) { c.io.err(mdNote); mdStep(c.L, c.H, a, 34); } if (c.S) note(c, 'mdstat', c.H.name + ':' + (Object.values(c.H.md || {}).some(a => mdUp(a) < a.n) ? 'degraded' : 'clean')); return { c: Object.keys(c.H.md || {}).length ? mdstat(c.L, c.H) : 'Personalities : \nunused devices: <none>\n', n: { t: 'f', c: '' }, p }; } if (p === '/etc/mtab' || p === '/proc/mounts') return { c: c.H.mounts.map(m => `${m.dev} ${m.mp} ${m.fs} rw,relatime 0 0`).join('\n') + '\n', n: { t: 'f', c: '' }, p }; return null; };

// ===================================================================== les machines d'Aurora
const UNIT = {
  'ssh.service': ['OpenBSD Secure Shell server', 'man:sshd(8)', '/usr/sbin/sshd -D', 'multi-user.target'],
  'cron.service': ['Regular background program processing daemon', 'man:cron(8)', '/usr/sbin/cron -f', 'multi-user.target'],
  'smbd.service': ['Samba SMB Daemon', 'man:smbd(8)', '/usr/sbin/smbd --foreground --no-process-group', 'multi-user.target'],
  'systemd-journald.service': ['Journal Service', 'man:systemd-journald.service(8)', '/usr/lib/systemd/systemd-journald', null],
  'systemd-logind.service': ['User Login Management', 'man:systemd-logind.service(8)', '/usr/lib/systemd/systemd-logind', null],
  'systemd-timesyncd.service': ['Network Time Synchronization', 'man:systemd-timesyncd.service(8)', '/usr/lib/systemd/systemd-timesyncd', 'sysinit.target'],
};
KINDS['smbd.service'] = simpleKind('smbd', '/usr/sbin/smbd --foreground --no-process-group', { rss: 21000, mem: 0.6, ports: [{ proto: 'tcp', addr: '0.0.0.0', port: 445 }] });
const unitTxt = ([d, doc, ex, tg]) => `[Unit]\nDescription=${d}\nDocumentation=${doc}\nAfter=network.target\n\n[Service]\nExecStart=${ex}\nRestart=on-failure\n${tg ? `\n[Install]\nWantedBy=${tg}\n` : ''}`;
const HOSTS = {
  'srv-docs': { ip: '10.20.10.25', mac: '00:15:5d:0a:10:25', mem: 3916.2, pw: 'Phare-Vert-77' },
  'srv-sauve': { ip: '10.20.10.60', mac: '00:15:5d:0a:10:60', mem: 7950.4, pw: 'Coffre-Bleu-31' },
};
X.HOSTS = HOSTS;
// partages de srv-docs : contenu court, mais vrai (il sert aux empreintes, à diff et aux objectifs)
const DOCS = {
  'commerce/devis-mairie.txt': ['thomas', 'commerce', 'DEVIS 2027-031\nClient : Mairie de Valmer\nObjet : 40 maillots, 12 ballons\nTotal : 1 384,00 EUR\nValable 30 jours\n'],
  'commerce/tarifs-2027.csv': ['thomas', 'commerce', 'article;prix\nmaillot;29.90\nballon;14.50\nsifflet;3.20\nchasuble;7.80\n'],
  'commerce/contrat-salle.txt': ['thomas', 'commerce', 'CONTRAT DE LOCATION\nSalle : gymnase nord\nPeriode : septembre 2026 a juin 2027\nLoyer mensuel : 850 EUR\n'],
  'compta/factures-2026.csv': ['nadia', 'compta', 'numero;client;montant\nF2026-118;Club de Brelles;412.00\nF2026-119;Mairie de Valmer;1384.00\nF2026-120;Lycee Renoir;267.50\n'],
  'compta/budget-2027.csv': ['nadia', 'compta', 'poste;montant\nequipements;18500\nsalle;10200\ninformatique;7400\ndeplacements;5600\n'],
  'accueil/planning.txt': ['lea', 'support', 'Semaine 10\nLundi : Lea\nMardi : Hugo\nMercredi : Lea\nJeudi : Hugo\nVendredi : Lea\n'],
  'accueil/procedure-badges.txt': ['lea', 'support', 'BADGES VISITEURS\n1. Demander une piece d\'identite\n2. Noter le nom et l\'heure\n3. Reprendre le badge au depart\n'],
};
X.DOCS = DOCS;
function makeHost(L, name) {
  const def = HOSTS[name], old = L.boot - 60 * 864e5; const H = { name, os: 'debian', ip: def.ip, mac: def.mac, mem: def.mem, fs: {}, svc: {}, procs: [], journal: [], pkgs: {}, nextPid: 380, boot: L.boot, machineId: hex(name + 'mid', 32), kernel: '6.12.117+deb13-amd64', upgradable: {}, pw: { alternant: def.pw }, last: {}, held: [], disks: {}, md: {}, blk: {}, shelf: {} };
  const D = (p, m = 0o755, u = 0, g = 0) => { H.fs[p] = { t: 'd', m, u, g, mt: old }; }; const F = (p, c, m = 0o644, u = 0, g = 0, o = {}) => { H.fs[p] = Object.assign({ t: 'f', m, u, g, c, mt: old }, o); }; const Ln = (p, to) => { H.fs[p] = { t: 'l', m: 0o777, u: 0, g: 0, to, mt: old }; };
  ['/', '/boot', '/dev', '/etc', '/home', '/media', '/mnt', '/opt', '/proc', '/run', '/srv', '/usr', '/var', '/usr/bin', '/usr/sbin', '/usr/games', '/usr/lib', '/usr/lib/systemd', '/usr/lib/systemd/system', '/usr/local', '/usr/local/bin', '/usr/local/sbin', '/usr/share', '/usr/share/doc', '/var/cache', '/var/lib', '/var/log', '/var/log/apt', '/var/mail', '/var/spool', '/etc/systemd', '/etc/systemd/system', '/etc/systemd/system/multi-user.target.wants', '/etc/systemd/system/sysinit.target.wants', '/etc/systemd/system/timers.target.wants', '/etc/ssh', '/etc/apt', '/etc/apt/sources.list.d', '/etc/skel', '/etc/sudoers.d'].forEach(p => D(p));
  D('/root', 0o700); D('/tmp', 0o1777); D('/var/tmp', 0o1777); Ln('/bin', 'usr/bin'); Ln('/sbin', 'usr/sbin'); Ln('/lib', 'usr/lib'); F('/dev/null', '', 0o666, 0, 0, { dev: '1, 3' }); F('/proc/mdstat', '', 0o444);
  F('/etc/os-release', 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION="13 (trixie)"\nVERSION_CODENAME=trixie\nID=debian\nHOME_URL="https://www.debian.org/"\n');
  F('/etc/hostname', name + '\n'); F('/etc/hosts', `127.0.0.1\tlocalhost\n127.0.1.1\t${name}.aurora.local\t${name}\n`); F('/etc/resolv.conf', 'search aurora.local\nnameserver 10.20.0.53\n'); F('/etc/motd', '');
  const users = [['root', 0, 0, 'root', '/root', '/bin/bash'], ['daemon', 1, 1, 'daemon', '/usr/sbin', '/usr/sbin/nologin'], ['mail', 8, 8, 'mail', '/var/mail', '/usr/sbin/nologin'], ['nobody', 65534, 65534, 'nobody', '/nonexistent', '/usr/sbin/nologin'], ['sshd', 101, 65534, '', '/run/sshd', '/usr/sbin/nologin'],
    ['alternant', 1000, 1000, 'Alternant support,,,', '/home/alternant', '/bin/bash'], ['quentin', 1001, 1001, 'Quentin (administrateur),,,', '/home/quentin', '/bin/bash'], ['lea', 1002, 1002, 'Léa (centre de services),,,', '/home/lea', '/bin/bash'], ['hugo', 1003, 1003, 'Hugo (centre de services),,,', '/home/hugo', '/bin/bash'], ['thomas', 1004, 1004, 'Thomas (commercial),,,', '/home/thomas', '/bin/bash'], ['nadia', 1006, 1006, 'Nadia (comptabilité),,,', '/home/nadia', '/bin/bash']];
  const groups = [['root', 0, ''], ['daemon', 1, ''], ['adm', 4, 'alternant,quentin'], ['disk', 6, ''], ['mail', 8, ''], ['sudo', 27, 'alternant,quentin'], ['shadow', 42, ''], ['users', 100, 'alternant,quentin,lea,hugo,thomas,nadia'], ['nogroup', 65534, ''], ...users.filter(u => u[1] >= 1000 && u[1] < 2000).map(u => [u[0], u[2], '']), ['support', 1010, 'lea,hugo,alternant'], ['compta', 1011, 'nadia'], ['commerce', 1012, 'thomas,alternant']];
  F('/etc/passwd', users.map(u => [u[0], 'x', ...u.slice(1)].join(':')).join('\n') + '\n'); F('/etc/group', groups.map(g => `${g[0]}:x:${g[1]}:${g[2]}`).join('\n') + '\n');
  F('/etc/shadow', users.map(u => `${u[0]}:${u[1] >= 1000 && u[1] < 2000 ? '$y$j9T$' + fakeB64(u[0] + name, 22) + '$' + fakeB64(u[0] + name + 'h', 43) : '*'}:20380:0:99999:7:::`).join('\n') + '\n', 0o640, 0, 42);
  F('/etc/sudoers', 'Defaults\tenv_reset\nDefaults\tmail_badpass\nDefaults\tsecure_path="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"\n\nroot\tALL=(ALL:ALL) ALL\n%sudo\tALL=(ALL:ALL) ALL\n\n@includedir /etc/sudoers.d\n', 0o440);
  F('/etc/skel/.bashrc', '# ~/.bashrc: executed by bash(1) for non-login shells.\nHISTSIZE=1000\nalias ls=\'ls --color=auto\'\n'); F('/etc/skel/.profile', '# ~/.profile: executed by the command interpreter for login shells.\n');
  for (const u of users) if (u[1] >= 1000 && u[1] < 2000) mkHome(H, u[4], u[1], u[2], old);
  F('/etc/apt/sources.list.d/debian.sources', 'Types: deb\nURIs: http://deb.debian.org/debian\nSuites: trixie trixie-updates\nComponents: main non-free-firmware\nSigned-By: /usr/share/keyrings/debian-archive-keyring.pgp\n');
  F('/etc/ssh/sshd_config', '#Port 22\nPermitRootLogin no\nPasswordAuthentication yes\n'); F('/var/log/apt/history.log', ''); F('/var/log/dpkg.log', '');
  for (const p of BASEPKG) installBins(H, p, old);
  const en = (u, tg = 'multi-user.target') => Ln(`/etc/systemd/system/${tg}.wants/${u}`, '/usr/lib/systemd/system/' + u);
  const unit = u => F('/usr/lib/systemd/system/' + u, unitTxt(UNIT[u])); ['ssh.service', 'cron.service', 'systemd-journald.service', 'systemd-logind.service', 'systemd-timesyncd.service'].forEach(unit); en('ssh.service'); en('cron.service'); en('systemd-timesyncd.service', 'sysinit.target');
  const sys = 32 * GB; H.disks.sda = { size: sys, model: 'QEMU HARDDISK', serial: 'SYS-' + name, parts: { sda1: { size: GB }, sda2: { size: sys - GB - 2 * MB } } };
  H.blk['/dev/sda1'] = { t: 'ext4', uuid: mkUuid(name + 'boot'), label: '', files: null }; H.blk['/dev/sda2'] = { t: 'ext4', uuid: mkUuid(name + 'root'), label: '', files: null };
  H.mounts = [{ dev: '/dev/sda2', mp: '/', fs: 'ext4', size: 30.3 * GB, target: 0.16 }, { dev: '/dev/sda1', mp: '/boot', fs: 'ext4', size: 973 * MB, fixed: 118 * MB }, { dev: 'udev', mp: '/dev', fs: 'devtmpfs', size: 1.9 * GB, fixed: 0 }, { dev: 'tmpfs', mp: '/run', fs: 'tmpfs', size: 392 * MB, fixed: 1.1 * MB }, { dev: 'tmpfs', mp: '/tmp', fs: 'tmpfs', size: 1.9 * GB, base: 8192 }];
  F('/etc/fstab', `# /etc/fstab: static file system information.\n#\n# <file system> <mount point> <type> <options> <dump> <pass>\nUUID=${mkUuid(name + 'root')} /     ext4 errors=remount-ro 0 1\nUUID=${mkUuid(name + 'boot')} /boot ext4 defaults          0 2\n`);
  if (name === 'srv-docs') {
    installBins(H, 'samba', old); unit('smbd.service'); en('smbd.service'); const uid = u => pw(H, u).uid, gid = g => gr(H, g).gid; D('/srv/partages');
    [['commerce', 'commerce'], ['compta', 'compta'], ['accueil', 'support']].forEach(([d, g]) => D('/srv/partages/' + d, 0o2770, 0, gid(g)));
    let k = 0; for (const p in DOCS) { const [u, g, c] = DOCS[p]; H.fs['/srv/partages/' + p] = { t: 'f', m: 0o660, u: uid(u), g: gid(g), c, mt: L.t0 - (6 + k++ * 4) * 864e5 + k * 38 * 6e4 }; }
    D('/var/sauvegardes', 0o750, 1000, 1000); F('/home/alternant/lisez-moi.txt', 'srv-docs : les documents partages d\'Aurora sont dans /srv/partages.\nTes essais d\'archives vont dans /var/sauvegardes.\nHugo\n', 0o644, 1000, 1000);
  } else {
    installBins(H, 'mdadm', old); D('/etc/mdadm'); F('/etc/mdadm/mdadm.conf', '# mdadm.conf\n#\n# !NB! Run update-initramfs -u after updating this file.\n# !NB! This will ensure that initramfs has an uptodate copy.\n#\nHOMEHOST <system>\nMAILADDR root\n\n# definitions of existing MD arrays\n');
    H.disks.sdb = { size: 2 * TB, model: 'ST2000NM000B', serial: 'WX1-0410' }; H.disks.sdc = { size: 2 * TB, model: 'ST2000NM000B', serial: 'WX1-0411' };
    F('/home/alternant/lisez-moi.txt', 'srv-sauve : le serveur de sauvegarde d\'Aurora.\nsda : le systeme. On n\'y touche pas.\nsdb et sdc : deux disques de 2 To, pour les sauvegardes.\nQuentin\n', 0o644, 1000, 1000);
  }
  diskNodes(H); return H;
}
// après « apt install » : fichiers, unité, activation et démarrage, comme les vrais paquets Debian
function postInstall(L, H, out, name) { const u = (PK[name].units || [])[0]; if (!u) return; H.fs['/usr/lib/systemd/system/' + u] = { t: 'f', m: 0o644, u: 0, g: 0, c: unitTxt(UNIT[u]), mt: L.now }; const lp = `/etc/systemd/system/multi-user.target.wants/${u}`; if (!H.fs[lp]) { H.fs[lp] = { t: 'l', m: 0o777, u: 0, g: 0, to: '/usr/lib/systemd/system/' + u, mt: L.now }; out(`Created symlink '${lp}' → '/usr/lib/systemd/system/${u}'.\n`); } delete H.svc[u]; startUnit(L, H, u, {}); H.procs.filter(p => p.svc === u && !p.start).forEach(p => { p.start = L.now; }); }
function bootHost(L, H) {
  const t = L.now; L.now = H.boot; jlog(L, H, 'kernel', `Linux version ${H.kernel} (debian-kernel@lists.debian.org) #1 SMP PREEMPT_DYNAMIC Debian 6.12.117-1 (2026-11-14)`, 5); mkProc(H, { pid: 1, ppid: 0, cmd: '/sbin/init', comm: 'systemd', rss: 13640, mem: 0.3, start: H.boot }); H.nextPid = 380;
  for (const u of ['systemd-journald.service', 'systemd-logind.service', 'systemd-timesyncd.service', 'cron.service', 'ssh.service', 'smbd.service']) if (H.fs['/usr/lib/systemd/system/' + u] && isEnabled(H, u) !== 'disabled') { L.now += 900; startUnit(L, H, u, {}); }
  H.procs.filter(p => !p.start).forEach(p => { p.start = L.now; }); for (const n of unitFiles(H)) { const s = H.svc[n]; if (s && s.loaded == null) s.loaded = unitText(H, n); } L.now = t;
}
// ===================================================================== création d'une mission, sauvegarde, restauration
let BASE = X.T0; // date de la mission en cours de création (missions étalées sur le mois de mars)
function createLab(spec) {
  spec = spec || {}; const t0 = BASE = spec.t0 || X.T0; const L = { spec, t0, now: t0, boot: t0 - (9 * 864e5 + 1 * 36e5 + 49 * 6e4), H: {}, st: { cmds: {} }, R: {}, ui: {}, sessions: [], job: 1480, dns: { 'srv-docs.aurora.local': '10.20.10.25', 'srv-sauve.aurora.local': '10.20.10.60', 'dc01.aurora.local': '10.20.0.53', 'deb.debian.org': '151.101.2.132' } };
  for (const n of Object.keys(HOSTS)) L.H[n] = makeHost(L, n);
  X.bkInit(L); if (spec.prep) spec.prep(L, X.helpers); for (const n in L.H) bootHost(L, L.H[n]); if (spec.after) spec.after(L, X.helpers);
  for (const n in L.H) { const H = L.H[n]; H.journal.sort((a, b) => a.t - b.t); for (const m of H.mounts) if (m.target != null) { m.base = 0; m.base = Math.max(0, Math.round(m.size * m.target - mountUsed(H, m))); delete m.target; } }
  for (const r of Object.keys(spec.routers || {})) L.R[r] = { out: [] };
  return L;
}
X.createLab = createLab;
function snapshot(L) { const HS = {}; for (const n in L.H) { const H = L.H[n], fs = {}; for (const k in H.fs) if (!H.fs[k].pb) fs[k] = H.fs[k]; HS[n] = Object.assign({}, H, { fs }); } return JSON.stringify({ v: 1, now: L.now, t0: L.t0, boot: L.boot, H: HS, st: L.st, ui: L.ui, bk: L.bk, pca: L.pca, job: L.job, dns: L.dns, sess: L.sessions.map(S => ({ name: S.name, cur: S.cur, stack: S.stack, sudo: S.sudo, hist: S.hist.slice(-100) })) }); }
function restore(spec, json) { const o = typeof json === 'string' ? JSON.parse(json) : json; const L = { spec, t0: o.t0, now: o.now, boot: o.boot, H: o.H, st: o.st, ui: o.ui || {}, bk: o.bk, pca: o.pca, job: o.job, dns: o.dns, R: {}, sessions: [], saved: {} }; for (const s of o.sess || []) L.saved[s.name] = s; for (const n in L.H) for (const p of Object.keys(L.H[n].pkgs)) if (PK[p]) installBins(L.H[n], p, L.boot - 60 * 864e5, true); for (const r of Object.keys((spec && spec.routers) || {})) L.R[r] = { out: [] }; return L; }
X.snapshot = snapshot; X.restore = restore;
// le scénario avance quand une étape est franchie : spec.story = [{ when(L), run(L), say }]
function story(L) { const ST = (L.spec && L.spec.story) || []; const out = []; let k = L.st.story || 0; while (k < ST.length && ST[k].when(L)) { ST[k].run(L, X.helpers); if (ST[k].say) out.push(ST[k].say); k++; } L.st.story = k; return out; }
X.story = story;
X.helpers = {
  write(H, p, c, m = 0o644, u = 0, g = 0, o = {}) { H.fs[p] = Object.assign({ t: 'f', m, u, g, c, mt: BASE - 3600e3 }, o); }, dir(H, p, m = 0o755, u = 0, g = 0) { H.fs[p] = { t: 'd', m, u, g, mt: BASE - 864e5 }; }, rm(H, p) { for (const k of under(H, p)) delete H.fs[k]; delete H.fs[p]; }, edit(H, p, f) { H.fs[p].c = f(H.fs[p].c); },
  // un utilisateur écrit dans un partage de srv-docs
  doc(L, p, c, t) { const H = L.H['srv-docs'], f = '/srv/partages/' + p, d = H.fs[f.slice(0, f.lastIndexOf('/'))], who = { commerce: 1004, compta: 1006, accueil: 1002 }[p.split('/')[0]]; H.fs[f] = { t: 'f', m: 0o660, u: who, g: d ? d.g : 0, c, mt: t || L.now }; },
  // la grappe de srv-sauve, montée sur /sauvegardes et inscrite dans fstab
  raid(L, o = {}) { const H = L.H['srv-sauve']; const devs = o.devs || ['sdb', 'sdc']; for (const d of devs) if (!H.disks[d]) H.disks[d] = { size: 2 * TB, model: 'ST2000NM000B', serial: 'WX1-04' + (d.charCodeAt(2)) }; const a = mdCreate(L, H, 'md0', 1, devs); a.sync = null; a.t = L.t0 - 12 * 864e5; H.blk['/dev/md0'] = { t: 'ext4', uuid: mkUuid('md0ext4'), label: 'sauvegardes', files: { '': { t: 'd', m: 0o755, u: 0, g: 0, mt: a.t }, '/lost+found': { t: 'd', m: 0o700, u: 0, g: 0, mt: a.t }, '/srv-docs': { t: 'd', m: 0o750, u: 1000, g: 1000, mt: a.t } } };
    H.fs['/sauvegardes'] = { t: 'd', m: 0o755, u: 0, g: 0, mt: a.t }; if (o.fstab !== false) H.fs['/etc/fstab'].c += 'LABEL=sauvegardes /sauvegardes ext4 defaults 0 2\n'; H.fs['/etc/mdadm/mdadm.conf'].c += `ARRAY /dev/md0 metadata=1.2 name=srv-sauve:0 UUID=${a.uuid.match(/.{8}/g).join(':')}\n`; if (o.mount !== false) doMount(H, '/dev/md0', '/sauvegardes'); diskNodes(H); return a; },
  // le disque externe « coffre », branché en USB sur srv-sauve
  usb(L, files = {}, plugged = true) { const H = L.H['srv-sauve']; H.disks.sde = { size: 4 * TB, model: 'Elements 25A3', serial: 'USB-COFFRE', usb: 1, parts: { sde1: { size: 4 * TB - 2 * MB } } }; H.blk['/dev/sde1'] = { t: 'ext4', uuid: mkUuid('coffre'), label: 'coffre', files: Object.assign({ '': { t: 'd', m: 0o755, u: 0, g: 0, mt: L.t0 - 40 * 864e5 }, '/lost+found': { t: 'd', m: 0o700, u: 0, g: 0, mt: L.t0 - 40 * 864e5 } }, files) }; H.fs['/media/coffre'] = { t: 'd', m: 0o755, u: 0, g: 0, mt: L.t0 - 40 * 864e5 }; diskNodes(H); if (!plugged) unplug(L, H, 'sde'); },
  log: (L, H, id, msg, prio, o) => jlog(L, H, id, msg, prio, o), run: (L, host, user, line) => runAs(L, host, user, line), at(L, t, f) { const n = L.now; L.now = t; f(); L.now = n; },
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
  mode: (L, n, p) => { const x = node(L.H[n], p); return x ? x.m & 0o7777 : null; }, can: (L, n, u, p, w) => !!node(L.H[n], p) && traverse(L.H[n], u, p) && can(L.H[n], u, real(L.H[n], p), w),
  read: (L, n, p) => has(L, 'reads', n + ':' + p), listed: (L, n, p) => (L.st.lists || []).some(x => x.startsWith(`${n}:${p}:`)), here: L => L.st.here || '',
  helped: (L, c) => has(L, 'helps', c) || has(L, 'mans', c), ran: (L, re, n) => (L.st.lines || []).some(x => (!n || x.h === n) && re.test(x.l)), ok: (L, re, n) => (L.st.lines || []).some(x => (!n || x.h === n) && x.c === 0 && re.test(x.l)), run: runAs,
  // archives tar : contenu utile (chemins relatifs aux partages), sommes, montages, grappes
  tarOf: (L, n, p) => { const x = node(L.H[n], p); return x && x.tar && !x.bad ? x.tar : null; }, inTar: (L, n, p, re) => { const t = api.tarOf(L, n, p); return !!t && t.list.some(([k, q]) => q.t === 'f' && re.test(k)); }, tarred: (L, op, n, re) => (L.st.tar || []).some(x => x.op === op && x.h === n && re.test(x.p)), note: (L, k, re) => (L.st[k] || []).some(x => re.test(x)),
  mount: (L, n, mp) => L.H[n].mounts.find(m => m.mp === mp) || null, md: (L, n, a = 'md0') => L.H[n].md[a] || null, mdOk: (L, n, a = 'md0') => { const x = L.H[n].md[a]; return !!x && mdUp(x) === x.n && !x.sync; }, fstab: (L, n) => fstab(L.H[n]), blk: (L, n, p) => L.H[n].blk[p] || null, same: (L, a, pa, b, pb) => { const x = node(L.H[a], pa), y = node(L.H[b], pb); return !!x && !!y && x.t === 'f' && y.t === 'f' && sumOf(x) === sumOf(y); }, sum: (L, n, p) => { const x = node(L.H[n], p); return x ? sumOf(x) : null; },
};

// ===================================================================== aide en français, à côté du message d'origine (jamais à sa place)
const AIDES = [
  [/^tar: Cowardly refusing/m, () => 'tar ne sait pas quoi archiver. Après le nom de l\'archive, écris le dossier à prendre.'],
  [/^tar(?: \(child\))?: (.+): Cannot open: No such file/m, m => `tar ne trouve pas ${m[1]}. Juste après -f vient toujours le nom de l'archive ; après -C, un dossier qui existe déjà.`],
  [/^tar: (.+): Not found in archive/m, m => `ce nom n'est pas dans l'archive. Le chemin doit être écrit exactement comme dans la liste donnée par tar -tzf, sans / au début.`],
  [/^tar: .*(?:Cannot open|Cannot mkdir): Permission denied/m, () => 'ton compte n\'a pas le droit de lire ou d\'écrire ici. Pour sauvegarder tout un partage, il faut sudo.'],
  [/You must specify one of the '-Acd/, () => 'dis à tar quoi faire : -c pour créer, -t pour lister, -x pour extraire.'],
  [/Removing leading/, () => 'message normal : tar retire la barre du début des chemins. À l\'extraction, les fichiers iront dans le dossier choisi, pas à leur place d\'origine.'],
  [/Unexpected EOF in archive|unexpected end of file/, () => 'cette archive est abîmée ou incomplète. Il faut une autre copie.'],
  [/not in gzip format|does not look like a tar archive/, () => 'ce fichier n\'est pas une archive de ce type. Vérifie son nom.'],
  [/^mdadm: must be super-user/m, () => 'une grappe RAID touche aux disques : il faut sudo.'],
  [/^mdadm: cannot open (\S+): Device or resource busy/m, m => `${m[1]} est déjà utilisé : par le système, une autre grappe ou un montage. Regarde avec lsblk.`],
  [/^mdadm: hot remove failed for (\S+): Device or resource busy/m, m => `${m[1]} travaille encore dans la grappe. On ne retire que le disque marqué en panne : (F) dans /proc/mdstat.`],
  [/^mdadm: Cannot open (\S+): Device or resource busy/m, m => `${m[1]} appartient déjà à la grappe. Un disque en panne se retire d'abord avec --remove.`],
  [/^mdadm: You haven't given enough devices/m, () => 'le nombre après --raid-devices doit être égal au nombre de disques cités.'],
  [/may not be suitable as a boot device/, () => 'mdadm prévient qu\'on ne démarre pas forcément sur cette grappe. Elle servira aux données : réponds y (yes).'],
  [/^mount: .*mount point does not exist/m, () => 'le dossier où attacher le disque n\'existe pas encore : crée-le avec sudo mkdir.'],
  [/^mount: .*unknown filesystem type 'linux_raid_member'/m, () => 'ce disque est un membre de la grappe. On monte la grappe, /dev/md0, jamais ses disques.'],
  [/^mount: .*wrong fs type/m, () => 'ce volume n\'a pas encore de système de fichiers. C\'est le travail de mkfs.ext4.'],
  [/^mount: .*can't find/m, () => 'le nom écrit dans /etc/fstab ne correspond à aucun volume. Compare-le avec lsblk -f.'],
  [/^mount: .*already mounted/m, () => 'c\'est déjà fait : df -h te le montre.'],
  [/must be superuser to (?:use mount|unmount)/, () => 'monter ou démonter un disque demande sudo.'],
  [/target is busy/, () => 'quelqu\'un utilise encore ce disque. Souvent, c\'est toi : sors du dossier avec cd, puis recommence.'],
  [/is mounted \(udisks/, () => 'démonte d\'abord le disque avec sudo umount, puis éteins-le.'],
  [/fstab has been modified/, () => 'simple rappel : sudo systemctl daemon-reload fait relire le fichier au système. Le montage, lui, a marché.'],
  [/is mounted; will not make a filesystem|apparently in use by the system/, () => 'refus heureux : formater ce volume effacerait des données en service.'],
  [/did NOT match/, () => 'le fichier a changé depuis le calcul de son empreinte : copie abîmée, ou fichier modifié. Ne t\'en sers pas avant d\'avoir compris.'],
  [/listed files? could not be read/, () => 'sha256sum cherche les fichiers là où tu es. Va dans leur dossier avec cd, puis recommence.'],
  [/^rsync: \[Receiver\] mkdir .*failed|^rsync: .*mkstemp .*Permission denied/m, () => 'le compte utilisé n\'a pas le droit d\'écrire à cet endroit. Choisis un dossier qui lui appartient, ou ajoute sudo pour une copie locale.'],
  [/^rsync: \[sender\] .*Permission denied/m, () => 'certains fichiers n\'ont pas pu être lus : la copie est incomplète. Avec sudo, rsync lit tout.'],
  [/^sudo: cd: command not found/m, () => 'cd fait partie du shell, sudo ne peut pas la lancer. Regarde le dossier avec sudo ls et son chemin.'],
  [/enter a username matching/, () => 'un nom de compte s\'écrit en minuscules, sans accent ni espace.'],
  [/^bash: (\S+): command not found/m, m => { const n = m[1]; if (/[A-Z]/.test(n) && CMD[n.toLowerCase()]) return `Linux distingue majuscules et minuscules : essaie ${n.toLowerCase()}.`; if (['mdadm', 'blkid', 'mkfs.ext4', 'update-initramfs'].includes(n)) return `${n} est réservée à l'administrateur : mets sudo devant.`; const h = near(n); return h ? `la commande ${n} n'existe pas. Voulais-tu taper ${h} ?` : /^[a-z]+-/.test(n) ? `il manque sans doute une espace entre la commande et ses options.` : `aucune commande ne s'appelle ${n}. Vérifie l'orthographe, ou si le logiciel est installé.`; }],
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
  [/^Job for (\S+) failed/m, m => `le service a refusé de démarrer. La cause est dans son journal : sudo journalctl -u ${m[1].replace('.service', '')} -n 10.`],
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
const near = n => { const so = x => [...x].sort().join(''); let b = null, bd = 3; for (const k of ['ls', 'cd', 'pwd', 'cat', 'less', 'head', 'tail', 'mkdir', 'touch', 'cp', 'mv', 'rm', 'grep', 'whoami', 'hostname', 'date', 'clear', 'man', 'chmod', 'chown', 'sudo', 'systemctl', 'journalctl', 'nano', 'exit', 'history', 'groups', 'passwd', 'echo', 'sort', 'find', 'apt', 'ssh', 'tar', 'rsync', 'mdadm', 'lsblk', 'mount', 'umount', 'sha256sum', 'diff', 'df', 'tee']) { if (so(n) === so(k)) return k; const d = lev(n, k); if (d < bd && d < Math.max(2, k.length - 1) && d <= Math.ceil(k.length / 3)) { b = k; bd = d; } } return b; };
function aide(out) { for (const [re, f] of AIDES) { const m = re.exec(out); if (m) return '(aide) ' + f(m); } return null; }

// ===================================================================== sessions interactives
function session(L, name) {
  const spec = (L.spec && L.spec.routers && L.spec.routers[name]) || {}; const home = spec.host || name, user = spec.user || 'alternant';
  const S = { L, name, home, cur: { host: home, user, cwd: spec.cwd || (pw(L.H[home], user) || {}).home || '/', umask: 0o022 }, stack: [], hist: [], sudo: {}, vars: {}, funcs: {}, last: 0, more: null, pend: null, mode: 'exec', noHelpKey: true };
  const sv = L.saved && L.saved[name]; if (sv) { S.cur = sv.cur; S.stack = sv.stack || []; S.hist = sv.hist || []; S.sudo = sv.sudo || {}; }
  L.sessions = L.sessions.filter(x => x.name !== name); L.sessions.push(S); L.R[name] = L.R[name] || { out: [] }; return S;
}
// la ligne contient-elle un sudo qui demandera le mot de passe ?
function usesSudo(n) { if (!n || typeof n !== 'object') return false; if (n.k === 'simple') return n.words[0] === 'sudo' && n.words.length > 1 && !/^-[kKVh]/.test(n.words[1]); return Object.values(n).some(v => Array.isArray(v) ? v.some(usesSudo) : usesSudo(v)); }
const LECTURE = '\nWe trust you have received the usual lecture from the local System\nAdministrator. It usually boils down to these three things:\n\n    #1) Respect the privacy of others.\n    #2) Think before you type.\n    #3) With great power comes great responsibility.\n\nFor security reasons, the password you type will not be visible.\n\n';
function exec(S, line) {
  const L = S.L; const outs = []; const io = { out: t => outs.push(t), err: t => outs.push(t), tty: true, inp: null }; const R = L.R[S.name] = L.R[S.name] || { out: [] }; R.out = [];
  const fin = (extra = {}) => { let out = outs.join(''); if (out.endsWith('\n')) out = out.slice(0, -1); L.st.here = `${S.cur.host}:${S.cur.cwd}`; const h = aide(out) || S.doc; S.doc = null; if (h) R.out.push(h); if (!extra.ask) for (const m of X.story(L)) R.out.push('(simulation) ' + m); return Object.assign({ out }, extra); };
  const post = ctx => {
    if (ctx.pushShell) { const ps = ctx.pushShell; ctx.pushShell = null; S.stack.push(Object.assign({}, S.cur)); S.cur = { host: ps.host || S.cur.host, user: ps.user, cwd: ps.cwd, umask: 0o022, kind: ps.kind }; }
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
  L.now += 2000; L.st.tk = (L.st.tk || 1e6) + 2000; // tk : temps de frappe, sans les sauts du simulateur (durée de validité de sudo)
  if (S.pend) { const p = S.pend; S.pend = null; let r; try { r = p.cont(line, p.direct ? { outs, fin, run } : io); } catch (e) { console.error(e); outs.push('(simulation) erreur interne : ' + e.message + '\n'); r = 1; } return p.direct ? r : handle(r, S.pctx); }
  const text = S.more != null ? S.more + '\n' + line : line; if (!text.trim()) { S.more = null; return fin(); }
  const pr = parse(text); if (pr.incomplete) { S.more = text; S.doc = '(aide) la ligne n\'est pas finie, sans doute un guillemet oublié. Complète-la, ou abandonne avec Ctrl C.'; return fin({ ask: '> ' }); }
  S.more = null; S.hist.push(text); if (pr.err) { outs.push(`bash: ${pr.err}\n`); S.last = 2; return fin(); }
  const key = `${S.cur.host}:${S.cur.user}`, H0 = L.H[S.cur.host];
  if (S.cur.user !== 'root' && usesSudo(pr.ast) && !(S.sudo[key] > L.st.tk - 15 * 6e4)) {
    let tries = 0; H0.lect = H0.lect || {}; if (!H0.lect[S.cur.user]) { outs.push(LECTURE); H0.lect[S.cur.user] = 1; }
    // K : sorties de l'appel en cours (chaque saisie est un nouvel appel d'exec)
    const ask = K => { S.pend = { direct: true, cont: (l, K2) => { if (l && l === (H0.pw || {})[S.cur.user]) { if (isSudoer(H0, S.cur.user)) S.sudo[key] = L.st.tk; return K2.run(pr.ast, text); } if (++tries >= 3) { K2.outs.push('sudo: 3 incorrect password attempts\n'); S.last = 1; return K2.fin(); } K2.outs.push('Sorry, try again.\n'); return ask(K2); } }; return K.fin({ ask: `[sudo] password for ${S.cur.user}: `, secret: true }); };
    return ask({ outs, fin, run });
  }
  return run(pr.ast, text);
}
// écriture par l'éditeur nano de l'application (app/term.js)
function writeText(S, file, value) { const L = S.L, H = L.H[S.cur.host]; const ctx = { L, H, S, user: S.cur.user, cwd: S.cur.cwd, vars: S.vars, umask: S.cur.umask }; const p = file.replace(/^~(?=\/|$)/, (pw(H, S.cur.user) || {}).home); const c = mkc(ctx, { out() {}, err() {} }, ['nano'], {}); L.R[S.name].out = []; const w = openWriter(c, p, false); if (w.err) throw Error(`Error writing ${file}: ${w.err}`); w.write(value && !value.endsWith('\n') ? value + '\n' : value); w.close(); L.now += 2000; L.st.nano = (L.st.nano || 0) + 1; }
function prompt(S) { const H = S.L.H[S.cur.host], u = S.cur.user, home = (pw(H, u) || {}).home; let d = S.cur.cwd; if (home && home !== '/' && (d === home || d.startsWith(home + '/'))) d = '~' + d.slice(home.length); return `${u}@${S.cur.host}:${d}${u === 'root' ? '#' : '$'} `; }
function complete(S, line) {
  if (S.pend) return null; const H = S.L.H[S.cur.host]; const last = /([^\s|;&]*)$/.exec(line)[1], before = line.slice(0, line.length - last.length); const su = /(^|\s)sudo\s+$/.test(before); const first = !before.trim() || /[|;&]\s*$/.test(before) || su || /(^|\s)(which|man|type)\s+$/.test(before); let cands;
  if (first && !last.includes('/')) { const bins = new Set(Object.keys(BUILTIN).filter(x => /^[a-z]{2,}$/.test(x))); for (const d of PATHDIRS) if (S.cur.user === 'root' || su || !d.endsWith('sbin')) { const r = real(H, d); for (const k of kids(H, r)) bins.add(k); } cands = [...bins].filter(c => c.startsWith(last)).sort(); }
  else if (/systemctl\s+(status|start|stop|restart|reload|enable|disable|is-active|is-enabled)(\s+--now)?\s+$|journalctl(\s+\S+)*\s+-u\s+$/.test(before)) cands = unitFiles(H).filter(u => u.startsWith(last));
  else { const exp = last.replace(/^~(?=\/|$)/, (pw(H, S.cur.user) || {}).home || '~'); const dp = exp.includes('/') ? exp.slice(0, exp.lastIndexOf('/') + 1) : '', base = exp.slice(dp.length); const r = real(H, norm(dp || '.', S.cur.cwd)); if (!r || !H.fs[r] || H.fs[r].t !== 'd' || !can(H, S.cur.user, r, 'r')) return null; cands = kids(H, r).filter(k => k.startsWith(base) && (base.startsWith('.') || !k.startsWith('.'))).map(k => { const n = node(H, (r === '/' ? '' : r) + '/' + k); return last.slice(0, last.length - base.length) + k + (n && n.t === 'd' ? '/' : ''); }); }
  if (!cands.length) return null; if (cands.length === 1) return before + cands[0] + (cands[0].endsWith('/') ? '' : ' ');
  let pfx = cands[0]; for (const c of cands) while (!c.startsWith(pfx)) pfx = pfx.slice(0, -1); return pfx.length > last.length ? before + pfx : null;
}
function classify(t) {
  if (/^\(aide\)/.test(t)) return 'bsv-aide'; if (/^\(simulation/.test(t)) return 'sys';
  if (/ : active raid\d|: OK$|^mdadm: (added|array .* started|hot removed)/.test(t)) return 'bsv-ok'; if (/: FAILED|\(F\)|degraded|faulty  |^tar: (?!Removing|.*Directory is new|Deleting).*(Cannot|Not found|Error|Exiting|Unexpected)|^rsync: |^rsync error|^(u?mount|mke2fs): |^mdadm: (cannot|Cannot|hot remove failed|You)|^sha256sum: |^gzip: |^\/dev\/\S+ is (mounted|appar)/.test(t)) return 'bsv-ko'; if (/\[=*>\.*\]|Directory is new|Deleting |Removing leading|spare rebuilding/.test(t)) return 'bsv-warn';
  if (/^●|^\s+Active: active/.test(t)) return 'bsv-ok'; if (/^×|^\s+Active: failed/.test(t)) return 'bsv-ko'; if (/^○|^\s+Active: inactive/.test(t)) return 'bsv-dim';
  if (/^[A-Z][a-z]{2} \d\d \d\d:\d\d:\d\d \S+ \S+: /.test(t)) return /(error|emerg|fail|Fail|denied|status=[1-9]|NOT in sudoers)/.test(t) ? 'bsv-ko' : /(Started|Accepted)/.test(t) ? 'bsv-ok' : 'bsv-log';
  if (/^\d{4}-\d\d-\d\d \d\d:\d\d ERREUR/.test(t)) return 'bsv-ko'; if (/^\d{4}-\d\d-\d\d \d\d:\d\d ALERTE|^(Warning|WARNING|Hint: )/.test(t)) return 'bsv-warn';
  if (/^(bash: |Error: |Failed to |Job for |sudo: |ssh: |curl: \(|nginx: \[emerg\]|fatal: |Sorry, |su: |Host key verification|Permission denied|[a-z]+: (cannot|invalid|unrecognized|missing|failed|changing|target|.*: (No such|Is a dir|Permission|Not a dir))|(useradd|usermod|userdel|groupadd|groupdel|passwd|id): (?!password (updated|changed))|Unit \S+ could not|No manual entry|\S+ is not in the sudoers|.*Permission denied( \(.*\))?\.?$)/.test(t)) return 'err';
  if (/^(info: |Setting up |Created symlink|passwd: password (updated|changed)|nginx: .*(ok|successful)$|64 bytes from|All packages are up to date|HTTP\/1\.1 200)/.test(t)) return 'bsv-ok'; if (/^HTTP\/1\.1 4/.test(t)) return 'err'; if (/^(Installing|Summary:|Upgrading:|REMOVING:|Get:\d|Hit:\d|Fetched )/.test(t)) return 'bsv-dim'; return 'bsv-n';
}
// ===================================================================== onglets et schéma (les disques de srv-sauve sont dessinés d'après l'état réel)
const health = (L, n) => { const H = L.H[n]; const bad = Object.keys(H.svc).filter(u => H.svc[u].active === 'failed'); const a = Object.values(H.md)[0]; return { ok: !bad.length && !(a && mdUp(a) < a.n), bad }; };
function tabInfo(L, name) { const S = L.sessions.find(x => x.name === name); const n = S ? S.cur.host : name; if (!L.H[n]) return { ok: true, label: '' }; return { ok: health(L, n).ok, label: S && S.stack.some(s => s.host !== S.cur.host) ? `connecté à ${n} · ${L.H[n].ip}` : `Debian 13 · ${L.H[n].ip}` }; }
const legend = '<span class="full">en service</span><span class="bsv-lg-warn">disque en cours de copie</span><span class="bsv-lg-down">disque en panne</span>';
function drawTopo(svg, lab, L, sel, RT, esc) {
  const tabs = Object.keys(lab.routers || {}), H = L.H['srv-sauve'], arr = Object.values(H.md)[0], mnt = H.mounts.find(m => m.dev === '/dev/md0'), files = Object.values(L.H['srv-docs'].fs).length;
  const S = L.sessions.find(x => x.name === sel); const cur = S ? S.cur.host : sel;
  const box = (n, x, w, sub, inner) => { const ok = health(L, n).ok, click = tabs.includes(n); return `<g class="bsv-tn ${ok ? 'up' : 'down'} ${cur === n ? 'here' : ''} ${click ? '' : 'idle'}" ${click ? `data-r="${n}" tabindex="0" role="button" aria-label="Terminal de ${n}"` : ''}><rect x="${x}" y="52" width="${w}" height="190" rx="18" class="bsv-tbox"/><text x="${x + 20}" y="84" class="bsv-tnm">${n}</text><text x="${x + 20}" y="104" class="bsv-tip">${L.H[n].ip}</text><text x="${x + 20}" y="224" class="bsv-tsub">${esc(sub)}</text>${inner}</g>`; };
  const disk = (n, i, x0) => { const m = arr && arr.mem.find(y => y.dev === n), st = !m ? 'free' : m.st === 'faulty' ? 'ko' : m.st === 'rebuild' || (arr.sync && arr.sync.k === 'resync') ? 'warn' : m.st === 'spare' ? 'free' : 'ok'; return `<g class="bsv-tdk ${st}"><rect x="${x0 + i * 62}" y="122" width="52" height="58" rx="9"/><circle cx="${x0 + i * 62 + 26}" cy="142" r="9"/><text x="${x0 + i * 62 + 26}" y="171" text-anchor="middle">${n}</text></g>`; };
  const ds = Object.keys(H.disks).filter(n => n !== 'sda' && !H.disks[n].usb).sort(), usb = H.disks.sde, shelf = H.shelf && H.shelf['USB-COFFRE'];
  const lab2 = arr ? `RAID ${arr.level} · ${mdDead(arr) ? 'arrêté' : arr.sync ? 'copie en cours' : mdUp(arr) < arr.n ? 'dégradé' : 'en bon état'}${mnt ? ' · ' + mnt.mp : ' · non monté'}` : 'disques libres';
  svg.innerHTML = `<path d="M262 147H330" class="bsv-tl"/>` + box('srv-docs', 32, 230, 'les documents partagés', `<path d="M56 128h34l8 9h46v44H56z" class="bsv-tfold"/><text x="160" y="150" class="bsv-tsub">/srv/partages</text><text x="160" y="170" class="bsv-tsub">${files ? 'commerce, compta' : ''}</text>`)
    + box('srv-sauve', 330, 262, lab2, ds.map((n, i) => disk(n, i, 350)).join('')) + (usb || shelf ? `<g class="bsv-tusb ${usb ? 'on' : ''}"><path d="M592 147H${usb ? 632 : 612}" class="bsv-tl"/><rect x="632" y="112" width="104" height="70" rx="12"/><text x="684" y="141" text-anchor="middle" class="bsv-tnm2">coffre</text><text x="684" y="162" text-anchor="middle" class="bsv-tsub">${usb ? 'branché' : 'débranché'}</text></g>` : '');
}
// en mission, la copie entre disques avance aussi toute seule
function tick(L, dt) { let ch = false; for (const n in L.H) for (const a of Object.values(L.H[n].md)) if (a.sync) { const t = L.now; mdStep(L, L.H[n], a, dt / 1000 * 1.2); L.now = Math.max(t, L.now); ch = true; } return ch; }
// ===================================================================== contrat ENGINE
X.engine = { session, exec, prompt, complete, classify, writeText, tabInfo, noHelpKey: true, help: () => X.HELP };
G.ENGINE = Object.assign({}, X.engine, { createLab, snapshot, restore, legend, drawTopo, tick, api, consoles: L => X.consoles(L) });
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

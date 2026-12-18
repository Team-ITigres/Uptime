/* Uptime · Datacenter physique — terminal du poste d'administration adm-ql01 et du nœud pve04.
   Shell bash minimal (guillemets, variables, tubes, redirections, && ;) et vrais outils : ipmitool, curl sur Redfish,
   jq, snmpget/snmpwalk/snmpset (UPS-MIB RFC 1628, PowerNet-MIB), upsc/upscmd/upsrw (NUT), apcaccess, modprobe.
   Toutes les commandes lisent et modifient l'état partagé L de sim.js (G.DCX). */
(function (G) {
'use strict';
const DC = G.DCX;
if (!DC) throw new Error('dc : sim.js doit être chargé avant engine.js');
const T = DC.TYPES;
const { sensors, sensorStatus, fmtNum, rfGet, rfRequest, rfMsg, agent, UPS_GROUPS, nutVars, nutTest } = DC;
const r1 = DC.r1;

// ===================================================================== hôtes
const HOSTS = {
  'adm-ql01': { user: 'quentin', home: '/home/quentin', kernel: '6.12.48+deb13-amd64', os: 'Debian GNU/Linux 13 (trixie)' },
  pve04: { user: 'root', home: '/root', kernel: '6.17.2-1-pve', os: 'Debian GNU/Linux 13 (trixie)' },
};
const PATHS = ['cut', 'tr', 'awk', 'ipmitool', 'curl', 'jq', 'snmpget', 'snmpwalk', 'snmpbulkwalk', 'snmpset', 'snmptranslate', 'upsc', 'upscmd', 'upsrw', 'apcaccess', 'ping', 'cat', 'ls', 'cd', 'pwd', 'echo', 'export', 'env', 'printenv', 'unset', 'grep', 'head', 'tail', 'wc', 'sort', 'uniq', 'history', 'clear', 'whoami', 'hostname', 'date', 'uname', 'which', 'man', 'help', 'modprobe', 'lsmod', 'dmidecode', 'pveversion', 'sleep', 'true', 'false', 'getent', 'ssh', 'rm', 'touch', 'mkdir', 'nano', 'vi'];
const ADM_ONLY = new Set(['upsc', 'upscmd', 'upsrw', 'apcaccess']);
const PVE_ONLY = new Set(['pveversion']);

function session(L, name) {
  L.R = L.R || {}; L.R[name] = L.R[name] || { out: [] };
  const H = HOSTS[name] || HOSTS['adm-ql01'];
  const env = { HOME: H.home, USER: H.user, LOGNAME: H.user, SHELL: '/bin/bash', PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', LANG: 'fr_FR.UTF-8', TERM: 'xterm-256color' };
  if (name === 'adm-ql01') { env.IPMI_PASSWORD = 'Oob-Aurora-2026'; env.BMC_USER = 'quentin'; env.EDITOR = 'nano'; }
  return { L, router: name, name, user: H.user, cwd: H.home, env, status: 0, mode: null, pend: null, pending: null, noHelpKey: true };
}
function prompt(S) {
  if (S.mode === 'sol') return '';
  const H = HOSTS[S.router] || HOSTS['adm-ql01'];
  const p = S.cwd === H.home ? '~' : S.cwd.startsWith(H.home + '/') ? '~' + S.cwd.slice(H.home.length) : S.cwd;
  return S.user + '@' + S.router + ':' + p + (S.user === 'root' ? '# ' : '$ ');
}

// ===================================================================== système de fichiers
function files(S) { const L = S.L; L.files[S.router] = L.files[S.router] || {}; return L.files[S.router]; }
function abs(S, p) {
  if (!p) return S.cwd;
  if (p === '~' || p.startsWith('~/')) p = S.env.HOME + p.slice(1);
  if (!p.startsWith('/')) p = (S.cwd === '/' ? '' : S.cwd) + '/' + p;
  const out = [];
  for (const part of p.split('/')) { if (!part || part === '.') continue; if (part === '..') out.pop(); else out.push(part); }
  return '/' + out.join('/');
}
function dirs(S) {
  const set = new Set(['/', '/etc', '/home', '/root', '/tmp', '/dev', '/usr', '/usr/local', '/var', '/var/log', S.env.HOME]);
  for (const p of Object.keys(files(S))) { const parts = p.split('/'); for (let i = 2; i < parts.length; i++) set.add(parts.slice(0, i).join('/')); }
  if (S.router === 'pve04' && S.L.mods.pve04.includes('ipmi_devintf')) set.add('/dev');
  return set;
}
function devFiles(S) { return S.router === 'pve04' && S.L.mods.pve04.includes('ipmi_devintf') ? ['/dev/ipmi0'] : []; }
function readFile(S, p) {
  const f = files(S); const a = abs(S, p);
  if (a in f) { if (f[a] === null) return { err: 'Permission denied' }; return { data: f[a] }; }
  if (dirs(S).has(a)) return { err: 'Is a directory' };
  if (a === '/etc/os-release') return { data: 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION="13 (trixie)"\nVERSION_CODENAME=trixie\nID=debian\n' };
  if (a === '/etc/hostname') return { data: S.router + '\n' };
  return { err: 'No such file or directory' };
}
function writeFile(S, p, data, append) {
  const f = files(S); const a = abs(S, p); const dir = a.slice(0, a.lastIndexOf('/')) || '/';
  if (!dirs(S).has(dir)) return 'No such file or directory';
  if (f[a] === null) return 'Permission denied';
  if (S.user !== 'root' && !a.startsWith(S.env.HOME) && !a.startsWith('/tmp')) return 'Permission denied';
  f[a] = append ? (f[a] || '') + data : data; S.L.ver++; return null;
}

// ===================================================================== lexer : mots, guillemets, variables, opérateurs
function lex(S, line) {
  const toks = []; let cur = '', has = false, i = 0;
  const push = () => { if (has) toks.push({ w: cur }); cur = ''; has = false; };
  const varAt = (s, j) => {
    if (s[j + 1] === '{') { const k = s.indexOf('}', j); const n = s.slice(j + 2, k); return [S.env[n] ?? '', k + 1]; }
    if (s[j + 1] === '?') return [String(S.status), j + 2];
    const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(j + 1)); if (!m) return ['$', j + 1];
    return [S.env[m[0]] ?? '', j + 1 + m[0].length];
  };
  while (i < line.length) {
    const ch = line[i];
    if (ch === '\\' && i + 1 < line.length) { cur += line[i + 1]; has = true; i += 2; continue; }
    if (ch === "'") { const k = line.indexOf("'", i + 1); if (k < 0) return { err: 'unexpected EOF while looking for matching `\'\'' }; cur += line.slice(i + 1, k); has = true; i = k + 1; continue; }
    if (ch === '"') {
      let j = i + 1; has = true;
      while (j < line.length && line[j] !== '"') {
        if (line[j] === '\\' && /["\\$`]/.test(line[j + 1] || '')) { cur += line[j + 1]; j += 2; continue; }
        if (line[j] === '$' && line[j + 1] === '(') { const k = closeParen(line, j + 1); if (k < 0) return { err: 'unexpected EOF while looking for matching `)\'' }; cur += subst(S, line.slice(j + 2, k)); j = k + 1; continue; }
        if (line[j] === '$') { const [v, k] = varAt(line, j); cur += v; j = k; continue; }
        cur += line[j]; j++;
      }
      if (j >= line.length) return { err: 'unexpected EOF while looking for matching `"\'' };
      i = j + 1; continue;
    }
    if (ch === '$' && line[i + 1] === '(') { const k = closeParen(line, i + 1); if (k < 0) return { err: 'unexpected EOF while looking for matching `)\'' }; cur += subst(S, line.slice(i + 2, k)); has = true; i = k + 1; continue; }
    if (ch === '$') { const [v, k] = varAt(line, i); cur += v; has = true; i = k; continue; }
    if (ch === ' ' || ch === '\t') { push(); i++; continue; }
    if (ch === '#' && !has) break;
    if (line.startsWith('2>&1', i)) { push(); toks.push({ op: '2>&1' }); i += 4; continue; }
    if (line.startsWith('2>', i)) { push(); toks.push({ op: '2>' }); i += 2; continue; }
    if (line.startsWith('&&', i) || line.startsWith('||', i) || line.startsWith('>>', i)) { push(); toks.push({ op: line.slice(i, i + 2) }); i += 2; continue; }
    if ('|;>'.includes(ch)) { push(); toks.push({ op: ch }); i++; continue; }
    if (ch === '~' && !has && (line[i + 1] === undefined || line[i + 1] === '/' || line[i + 1] === ' ')) { cur += S.env.HOME; has = true; i++; continue; }
    cur += ch; has = true; i++;
  }
  push();
  return { toks };
}
function closeParen(s, i) { let depth = 0, q = null; for (let k = i; k < s.length; k++) { const c = s[k]; if (q) { if (c === q) q = null; continue; } if (c === "'" || c === '"') { q = c; continue; } if (c === '(') depth++; else if (c === ')') { depth--; if (!depth) return k; } } return -1; }
// substitution de commande $( ... ) : la sortie standard remplace l'expression, sans les retours à la ligne finaux
function subst(S, src) {
  if ((S.depth || 0) > 2) return '';
  S.depth = (S.depth || 0) + 1;
  try {
    const lx = lex(S, src); if (lx.err) return ''; const ps = parse(lx.toks); if (ps.err) return '';
    let out = '';
    for (const { pipe } of ps.lists) { let stdin = null; for (let k = 0; k < pipe.length; k++) { const r = run(S, pipe[k].argv, stdin, { piped: true }); stdin = r.out || ''; } out = stdin; }
    return out.replace(/\n+$/, '');
  } finally { S.depth--; }
}
// découpe en listes (&&, ||, ;) de pipelines de commandes { argv, out, append, errNull }
function parse(toks) {
  const lists = []; let pipe = [], cmd = { argv: [] }, conn = null;
  const endCmd = () => { if (cmd.argv.length || cmd.out) pipe.push(cmd); cmd = { argv: [] }; };
  const endPipe = op => { endCmd(); if (pipe.length) lists.push({ pipe, conn }); pipe = []; conn = op; };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t.w !== undefined) { cmd.argv.push(t.w); continue; }
    if (t.op === '|') { if (!cmd.argv.length) return { err: "syntax error near unexpected token `|'" }; endCmd(); continue; }
    if (t.op === '>' || t.op === '>>') { const n = toks[i + 1]; if (!n || n.w === undefined) return { err: "syntax error near unexpected token `newline'" }; cmd.out = n.w; cmd.append = t.op === '>>'; i++; continue; }
    if (t.op === '2>') { const n = toks[i + 1]; if (n && n.w !== undefined) { cmd.errFile = n.w; i++; } continue; }
    if (t.op === '2>&1') { cmd.merge = true; continue; }
    if (t.op === '&&' || t.op === '||' || t.op === ';') { if (!cmd.argv.length && !pipe.length) return { err: "syntax error near unexpected token `" + t.op + "'" }; endPipe(t.op); }
  }
  endPipe(null);
  return { lists };
}

// ===================================================================== exécution
function exec(S, raw) {
  const line = String(raw == null ? '' : raw);
  try {
    if (S.mode === 'sol') return solInput(S, line);
    if (S.pend) return pendInput(S, line);
    if (!line.trim()) return { out: '' };
    const lx = lex(S, line); if (lx.err) { S.status = 2; return { out: '-bash: ' + lx.err }; }
    const ps = parse(lx.toks); if (ps.err) { S.status = 2; return { out: '-bash: ' + ps.err }; }
    const outs = []; let last = 0, clear = false, ask = null, secret = false;
    for (const { pipe, conn } of ps.lists) {
      if (conn === '&&' && last !== 0) continue;
      if (conn === '||' && last === 0) continue;
      let stdin = null, res = null;
      for (let k = 0; k < pipe.length; k++) {
        const c = pipe[k]; const piped = k < pipe.length - 1;
        res = run(S, c.argv, stdin, { piped: piped || !!c.out });
        if (res.clear) clear = true;
        if (res.ask) { ask = res.ask; secret = !!res.secret; }
        let out = res.out || '';
        if (res.err) { if (c.merge && (piped || c.out)) out = res.err + (out ? '\n' + out : ''); else if (!c.errFile) outs.push(res.err); }
        if (c.out) { const e = writeFile(S, c.out, out ? out + '\n' : '', c.append); if (e) { outs.push('-bash: ' + c.out + ': ' + e); res.code = 1; } out = ''; }
        stdin = out; last = res.code || 0;
        if (!piped && out) outs.push(out);
      }
      S.status = last;
      if (ask) break;
    }
    S.L.ver++;
    const r = { out: outs.filter(x => x !== '').join('\n') };
    if (clear) r.clear = true; if (ask) { r.ask = ask; if (secret) r.secret = true; }
    return r;
  } catch (e) { S.status = 1; return { out: '[simulation] erreur interne : ' + e.message }; }
}
function run(S, argv, stdin, ctx) {
  if (!argv.length) return { code: 0 };
  // affectations VAR=valeur en tête de commande
  while (argv.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(argv[0])) {
    const [k, ...v] = argv[0].split('='); if (argv.length === 1) { S.env[k] = v.join('='); return { code: 0 }; }
    argv = argv.slice(1);
  }
  let cmd = argv[0]; const args = argv.slice(1);
  if (cmd === 'sudo') {
    if (S.user === 'root') return run(S, args, stdin, ctx);
    if (!args.length) return { err: 'usage: sudo -h | -K | -k | -V', code: 1 };
    return { err: 'quentin is not in the sudoers file.', code: 1 };
  }
  if (ADM_ONLY.has(cmd) && S.router !== 'adm-ql01') return { err: '-bash: ' + cmd + ': command not found', code: 127 };
  if (PVE_ONLY.has(cmd) && S.router !== 'pve04') return { err: '-bash: ' + cmd + ': command not found', code: 127 };
  const f = CMD[cmd];
  if (!f) return { err: (cmd.includes('/') ? '-bash: ' + cmd + ': No such file or directory' : '-bash: ' + cmd + ': command not found'), code: 127 };
  const r = f(S, args, stdin, ctx) || {};
  if (r.code == null) r.code = r.err && !r.out ? 1 : 0;
  return r;
}

// ===================================================================== commandes de base
const ok = out => ({ out, code: 0 });
const ko = (err, code) => ({ err, code: code || 1 });
const CMD = {};
CMD.help = () => ok([
  'Commandes disponibles sur ce poste (bash 5.2) :',
  '  Gestion hors bande : ipmitool, curl (API Redfish), jq',
  '  PDU et onduleurs   : snmpget, snmpwalk, snmpset, snmptranslate, upsc, upscmd, upsrw, apcaccess',
  '  Système            : ls, cat, cd, pwd, echo, export, env, grep, head, tail, wc, sort, history, ping, getent,',
  '                       modprobe, lsmod, dmidecode, whoami, hostname, date, uname, clear, man <commande>',
  'Astuces : Tab complète, ↑ ↓ rappellent l\'historique, « cmd | jq . » met en forme du JSON,',
  '          « man ipmitool », « man upsc », « man snmpwalk » résument la syntaxe réelle.',
].join('\n'));
CMD.clear = () => ({ clear: true, code: 0 });
CMD.true = () => ok(''); CMD.false = () => ({ code: 1 });
CMD.sleep = () => ok('');
CMD.echo = (S, a) => { let n = false; if (a[0] === '-n') { n = true; a = a.slice(1); } if (a[0] === '-e') a = a.slice(1); return ok(a.join(' ').replace(/\\n/g, '\n')); };
CMD.export = (S, a) => { if (!a.length || a[0] === '-p') return ok(Object.entries(S.env).map(([k, v]) => 'declare -x ' + k + '="' + v + '"').join('\n')); for (const x of a) { const i = x.indexOf('='); if (i > 0) S.env[x.slice(0, i)] = x.slice(i + 1); } return ok(''); };
CMD.unset = (S, a) => { for (const k of a) delete S.env[k]; return ok(''); };
CMD.env = S => ok(Object.entries(S.env).map(([k, v]) => k + '=' + v).join('\n'));
CMD.printenv = (S, a) => a.length ? (S.env[a[0]] !== undefined ? ok(S.env[a[0]]) : { code: 1 }) : CMD.env(S);
CMD.pwd = S => ok(S.cwd);
CMD.whoami = S => ok(S.user);
CMD.hostname = (S, a) => ok(a[0] === '-f' ? S.router + '.aurora.local' : a[0] === '-I' ? (S.router === 'pve04' ? '10.20.0.24 ' : '10.10.10.42 ') : S.router);
CMD.uname = (S, a) => { const H = HOSTS[S.router]; return ok(a.includes('-a') ? 'Linux ' + S.router + ' ' + H.kernel + ' #1 SMP PREEMPT_DYNAMIC x86_64 GNU/Linux' : a.includes('-r') ? H.kernel : 'Linux'); };
CMD.date = S => { const d = new Date(S.L.now * 1000 + 3600000 * (isSummer(S.L.now) ? 2 : 1)); const J = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'], M = ['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']; return ok(J[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + M[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ' ' + d.toISOString().slice(11, 19) + ' ' + (isSummer(S.L.now) ? 'CEST' : 'CET')); };
const isSummer = t => { const m = new Date(t * 1000).getUTCMonth(); return m >= 3 && m <= 9; };
CMD.which = (S, a) => { const o = a.filter(x => CMD[x] && !['cd', 'export', 'unset', 'history', 'help'].includes(x)).map(x => (['modprobe', 'lsmod', 'dmidecode'].includes(x) ? '/usr/sbin/' : '/usr/bin/') + x); return o.length ? ok(o.join('\n')) : { code: 1 }; };
CMD.history = S => { const h = (S.L.R[S.router] && S.L.R[S.router].hist) || []; return ok(h.map((l, i) => String(i + 1).padStart(5) + '  ' + l).join('\n')); };
CMD.cd = (S, a) => { const p = abs(S, a[0] || S.env.HOME); if (!dirs(S).has(p)) return ko('-bash: cd: ' + (a[0] || '') + ': No such file or directory'); if (p === '/root' && S.user !== 'root') return ko('-bash: cd: /root: Permission denied'); S.cwd = p; return ok(''); };
CMD.ls = (S, a) => {
  const flags = a.filter(x => x.startsWith('-')).join(''); const targets = a.filter(x => !x.startsWith('-'));
  const list = t => {
    const p = abs(S, t); const f = files(S);
    if (devFiles(S).includes(p)) return { out: flags.includes('l') ? 'crw------- 1 root root 239, 0 ' + 'févr.  3 09:05 /dev/ipmi0' : p };
    if (p in f) return { out: flags.includes('l') ? (f[p] === null ? '-rw-r----- 1 root nut ' : '-rw-r--r-- 1 ' + S.user + ' ' + S.user + ' ') + String((f[p] || '').length).padStart(5) + ' ' + t : t };
    if (!dirs(S).has(p)) return { err: "ls: cannot access '" + t + "': No such file or directory" };
    const kids = new Set();
    for (const x of [...Object.keys(f), ...dirs(S), ...devFiles(S)]) if (x.startsWith(p === '/' ? '/' : p + '/') && x !== p) { const rest = x.slice(p === '/' ? 1 : p.length + 1); const n = rest.split('/')[0]; if (n) kids.add(n); }
    let names = [...kids].sort(); if (!flags.includes('a')) names = names.filter(n => !n.startsWith('.'));
    if (flags.includes('l')) return { out: 'total ' + names.length * 4 + '\n' + names.map(n => { const full = (p === '/' ? '' : p) + '/' + n; const isDir = dirs(S).has(full); return (isDir ? 'drwxr-xr-x 2 ' : '-rw-r--r-- 1 ') + S.user + ' ' + S.user + ' ' + String(isDir ? 4096 : (f[full] || '').length).padStart(5) + ' ' + n; }).join('\n') };
    return { out: names.join('  ') };
  };
  const res = (targets.length ? targets : ['.']).map(list);
  const err = res.filter(r => r.err).map(r => r.err).join('\n');
  return { out: res.filter(r => r.out !== undefined).map(r => r.out).join('\n'), err: err || undefined, code: err ? 2 : 0 };
};
CMD.cat = (S, a, stdin) => {
  if (!a.length) return ok(stdin || '');
  const outs = [], errs = [];
  for (const p of a) { const r = readFile(S, p); if (r.err) errs.push('cat: ' + p + ': ' + r.err); else outs.push(r.data.replace(/\n$/, '')); }
  return { out: outs.join('\n'), err: errs.join('\n') || undefined, code: errs.length ? 1 : 0 };
};
CMD.touch = (S, a) => { for (const p of a) { if (readFile(S, p).err === 'No such file or directory') { const e = writeFile(S, p, ''); if (e) return ko("touch: cannot touch '" + p + "': " + e); } } return ok(''); };
CMD.mkdir = (S, a) => ko('mkdir: opération non simulée sur ce poste');
CMD.rm = (S, a) => { const f = files(S); for (const p of a.filter(x => !x.startsWith('-'))) { const q = abs(S, p); if (!(q in f)) return ko("rm: cannot remove '" + p + "': No such file or directory"); if (!q.startsWith(S.env.HOME) && S.user !== 'root') return ko("rm: cannot remove '" + p + "': Permission denied"); delete f[q]; } return ok(''); };
CMD.nano = CMD.vi = (S, a) => ko('Éditeur non disponible dans ce laboratoire : utilise echo ... > fichier ou cat.');
const input = (S, a, stdin, name) => { const fl = a.filter(x => !x.startsWith('-')); if (fl.length && fl[fl.length - 1] && name !== 'grep') { const r = readFile(S, fl[fl.length - 1]); return r.err ? { err: name + ': ' + fl[fl.length - 1] + ': ' + r.err } : { data: r.data }; } return { data: stdin || '' }; };
CMD.head = (S, a, stdin) => { let n = 10; const i = a.indexOf('-n'); if (i >= 0) { n = +a[i + 1]; a = a.filter((_, k) => k !== i && k !== i + 1); } else if (/^-\d+$/.test(a[0] || '')) { n = +a[0].slice(1); a = a.slice(1); } const r = input(S, a, stdin, 'head'); if (r.err) return ko(r.err); return ok(r.data.replace(/\n$/, '').split('\n').slice(0, n).join('\n')); };
CMD.tail = (S, a, stdin) => { let n = 10; const i = a.indexOf('-n'); if (i >= 0) { n = +a[i + 1]; a = a.filter((_, k) => k !== i && k !== i + 1); } else if (/^-\d+$/.test(a[0] || '')) { n = +a[0].slice(1); a = a.slice(1); } const r = input(S, a, stdin, 'tail'); if (r.err) return ko(r.err); return ok(r.data.replace(/\n$/, '').split('\n').slice(-n).join('\n')); };
CMD.wc = (S, a, stdin) => { const r = input(S, a, stdin, 'wc'); if (r.err) return ko(r.err); const d = r.data.replace(/\n$/, ''); const lines = d ? d.split('\n').length : 0; return ok(a.includes('-l') ? String(lines) : lines + ' ' + (d.split(/\s+/).filter(Boolean).length) + ' ' + d.length); };
CMD.sort = (S, a, stdin) => { const r = input(S, a, stdin, 'sort'); if (r.err) return ko(r.err); let l = r.data.replace(/\n$/, '').split('\n'); l.sort(a.includes('-n') ? (x, y) => parseFloat(x) - parseFloat(y) : undefined); if (a.includes('-r')) l.reverse(); return ok(l.join('\n')); };
CMD.cut = (S, a, stdin) => {
  let d = '\t', f = null; for (let i = 0; i < a.length; i++) { const x = a[i]; if (x === '-d') d = a[++i]; else if (x.startsWith('-d')) d = x.slice(2); else if (x === '-f') f = a[++i]; else if (x.startsWith('-f')) f = x.slice(2); }
  if (!f) return ko('cut: you must specify a list of bytes, characters, or fields\nTry \'cut --help\' for more information.');
  const idx = f.split(',').map(Number);
  return ok((stdin || '').replace(/\n$/, '').split('\n').map(l => idx.map(n => l.split(d)[n - 1] || '').join(d)).join('\n'));
};
CMD.tr = (S, a, stdin) => { if (a[0] === '-d') { const set = (a[1] || '').replace(/\\r/g, '\r').replace(/\\n/g, '\n'); return ok((stdin || '').split('').filter(ch => !set.includes(ch)).join('')); } return ok(stdin || ''); };
CMD.awk = (S, a, stdin) => {
  const prog = a.find(x => !x.startsWith('-')) || ''; const m = prog.match(/^\s*(?:\/(.*)\/\s*)?\{\s*print\s+((?:\$\d+\s*,?\s*)+)\}\s*$/);
  if (!m) return ko('awk: ce laboratoire ne reconnaît que la forme awk \'[/motif/] {print $n}\'', 2);
  const re = m[1] ? new RegExp(m[1]) : null; const cols = m[2].match(/\$(\d+)/g).map(x => +x.slice(1));
  return ok((stdin || '').replace(/\n$/, '').split('\n').filter(l => !re || re.test(l)).map(l => { const p = l.trim().split(/\s+/); return cols.map(n => n === 0 ? l : p[n - 1] || '').join(' '); }).join('\n'));
};
CMD.uniq = (S, a, stdin) => { const l = (stdin || '').split('\n'); return ok(l.filter((x, i) => x !== l[i - 1]).join('\n')); };
CMD.grep = (S, a, stdin) => {
  let fl = '', pat = null, file = null;
  for (let i = 0; i < a.length; i++) { const x = a[i]; if (x === '-e') { pat = a[++i]; continue; } if (/^-[a-zA-Z]+$/.test(x)) { fl += x.slice(1); continue; } if (pat === null) pat = x; else file = x; }
  if (pat === null) return ko('Usage: grep [OPTION]... PATTERNS [FILE]...\nTry \'grep --help\' for more information.', 2);
  let data = stdin || ''; if (file) { const r = readFile(S, file); if (r.err) return ko('grep: ' + file + ': ' + r.err, 2); data = r.data; }
  let re; try { re = new RegExp(fl.includes('F') ? pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : pat.replace(/\\\|/g, '|'), fl.includes('i') ? 'i' : ''); } catch (e) { return ko('grep: Unmatched ( or \\(', 2); }
  const lines = data.replace(/\n$/, '').split('\n').filter(l => fl.includes('v') ? !re.test(l) : re.test(l));
  if (fl.includes('c')) return { out: String(lines.length), code: lines.length ? 0 : 1 };
  return { out: lines.join('\n'), code: lines.length ? 0 : 1 };
};
CMD.man = (S, a) => {
  const M = {
    ipmitool: 'IPMITOOL(1)\n  ipmitool [-I lanplus] [-H hôte] [-U utilisateur] [-P mdp | -E | -f fichier] [-L priv] [-C suite] <commande>\n  -E lit le mot de passe dans la variable IPMI_PASSWORD. Sans -H : interface locale /dev/ipmi0 (pilotes ipmi_si + ipmi_devintf).\n  Commandes : chassis status|power status|on|off|soft|cycle|identify [s]|policy list|always-on|previous|always-off\n              sdr [list|elist|type Temperature]   sensor [list|get "Nom"|thresh "Nom" unc|ucr <valeur>]\n              sel info|list|elist|save <fichier>|clear   lan print [canal]   lan set <canal> ipsrc|ipaddr|netmask|defgw ipaddr|cipher_privs|access\n              user list|summary|set name|set password|priv|enable|disable|test   channel setaccess|getaccess|info\n              mc info|reset cold   fru print   dcmi power reading|get_limit|set_limit limit <W>|activate|deactivate   sol activate|deactivate',
    curl: 'CURL(1)\n  curl [-s] [-k | --cacert fichier] [-u user:mdp] [-H "En-tête: valeur"] [-X MÉTHODE] [-d données | --json données] [-i] [-o fichier] URL\n  Redfish : https://<serveur>-bmc/redfish/v1/... ; sessions : POST /redfish/v1/SessionService/Sessions (en-tête X-Auth-Token en retour).',
    jq: 'JQ(1)\n  jq [-r] [-c] FILTRE   ex. jq .   jq -r \'.PowerState\'   jq \'.PowerSupplies[] | {Name, Status}\'   jq \'.Members[]."@odata.id"\'\n  Filtres pris en charge : chemins, [], [n], |, virgule, keys, length, select(cond), map(f), {clé: filtre}, [ ... ].',
    snmpwalk: 'SNMPWALK(1)\n  snmpwalk [options] hôte [OID]   snmpget [options] hôte OID...   snmpset [options] hôte OID type valeur ...\n  Options : -v 1|2c|3, -c communauté, -l authPriv -u nom -a SHA-256 -A … -x AES -X …, -Oq, -Ov, -Oqv\n  Les valeurs par défaut (version 3, compte nms-aurora, MIB PowerNet et UPS) sont dans ~/.snmp/snmp.conf.\n  Types snmpset : i (INTEGER), u (Unsigned32), s (STRING), x (hexadécimal), t (TimeTicks).',
    upsc: 'UPSC(8) — NUT\n  upsc -l [hôte]   upsc <ups>[@hôte] [variable]\n  upscmd -l <ups>   upscmd [-u utilisateur] [-p mdp] [-w] <ups> <commande>\n  upsrw <ups>   upsrw -s variable=valeur [-u utilisateur] [-p mdp] <ups>',
    apcaccess: 'APCACCESS(8)\n  apcaccess [-f fichier] [-h hôte[:port]] [-p CHAMP] [-u] [status]   (port NIS par défaut : 3551)',
  };
  M.snmpget = M.snmpset = M.snmpwalk; M.upscmd = M.upsrw = M.upsc;
  if (!a.length) return ko('Quelle page de manuel voulez-vous ?\nPar exemple, essayez « man man ».');
  return M[a[0]] ? ok(M[a[0]]) : ko('Aucune entrée de manuel pour ' + a[0], 16);
};
CMD.getent = (S, a) => { if (a[0] !== 'hosts') return ko('Usage: getent hosts NOM', 1); const ip = resolve(S, a[1]); return ip ? ok(ip.padEnd(16) + a[1]) : { code: 2 }; };
CMD.ssh = (S, a) => ko('ssh : dans ce laboratoire, ouvre directement l\'onglet du terminal de la machine (adm-ql01 ou pve04).');

// ===================================================================== résolution et joignabilité du réseau hors bande
function resolve(S, host) {
  if (!host) return null;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) return host;
  if (S.router !== 'adm-ql01') return host === 'localhost' ? '127.0.0.1' : null;
  const hosts = (files(S)['/etc/hosts'] || '').split('\n');
  for (const l of hosts) { const p = l.split(/\s+/); if (p.slice(1).includes(host)) return p[0]; }
  if (host === 'localhost') return '127.0.0.1';
  return null;
}
// BMC joignable depuis adm-ql01 (10.10.10.0/24) : il lui faut une IP dans 10.98.0.0/24 et la passerelle 10.98.0.1
function bmcByIp(S, ip) {
  for (const d of Object.values(S.L.dev)) if (d.bmc && d.bmc.ip === ip) return d;
  return null;
}
function bmcReach(S, d) {
  const b = d && d.bmc; if (!b || !b.access) return false;
  const c = DC.compute(S.L).dev[d.name]; if (!c || !c.powered) return false;
  if (!/^10\.98\.0\.\d+$/.test(b.ip) || b.mask !== '255.255.255.0') return false;
  return S.router !== 'adm-ql01' || b.gw === '10.98.0.1';
}
CMD.ping = (S, a) => {
  let n = 4; const i = a.indexOf('-c'); if (i >= 0) { n = Math.min(+a[i + 1] || 4, 10); a = a.filter((_, k) => k !== i && k !== i + 1); }
  const host = a.find(x => !x.startsWith('-')); if (!host) return ko('ping: usage error: Destination address required', 1);
  const ip = resolve(S, host); if (!ip) return ko('ping: ' + host + ': Name or service not known', 2);
  const d = bmcByIp(S, ip); const pdu = Object.values(S.L.pdu).find(p => p.ip === ip); const ups = Object.values(S.L.ups).find(u => u.ip === ip);
  const up = d ? bmcReach(S, d) : !!(pdu || ups || ip === '10.30.10.5' || ip === '127.0.0.1' || ip === '10.98.0.1');
  const head = 'PING ' + host + ' (' + ip + ') 56(84) bytes of data.';
  if (!up) return { out: head + '\n\n--- ' + host + ' ping statistics ---\n' + n + ' packets transmitted, 0 received, 100% packet loss, time ' + (n - 1) * 1000 + 'ms\n', code: 1 };
  const rows = []; for (let k = 1; k <= n; k++) rows.push('64 bytes from ' + ip + ': icmp_seq=' + k + ' ttl=63 time=' + (0.4 + (DC.hash(host + k) % 50) / 100).toFixed(2) + ' ms');
  return ok(head + '\n' + rows.join('\n') + '\n\n--- ' + host + ' ping statistics ---\n' + n + ' packets transmitted, ' + n + ' received, 0% packet loss, time ' + (n - 1) * 1001 + 'ms\nrtt min/avg/max/mdev = 0.412/0.598/0.871/0.152 ms');
};

// ===================================================================== modules noyau et matériel local (pve04)
CMD.modprobe = (S, a) => {
  const m = a.filter(x => !x.startsWith('-'))[0]; if (!m) return ko('modprobe: ERROR: missing parameters. See -h.');
  if (S.user !== 'root') return ko("modprobe: ERROR: could not insert '" + m + "': Operation not permitted");
  const known = ['ipmi_devintf', 'ipmi_si', 'ipmi_msghandler', 'ipmi_ssif', 'acpi_ipmi'];
  if (!known.includes(m)) return ko('modprobe: FATAL: Module ' + m + ' not found in directory /lib/modules/' + HOSTS[S.router].kernel);
  const mods = S.L.mods[S.router] = S.L.mods[S.router] || [];
  if (a.includes('-r')) { const i = mods.indexOf(m); if (i >= 0) mods.splice(i, 1); return ok(''); }
  if (S.router !== 'pve04') return ko('modprobe: ERROR: could not insert \'' + m + '\': No such device');
  if (!mods.includes(m)) mods.push(m); if (m === 'ipmi_devintf' && !mods.includes('ipmi_msghandler')) mods.push('ipmi_msghandler');
  DC.log(S.L, 'modprobe', { host: S.router, m }); return ok('');
};
CMD.lsmod = S => { const m = S.L.mods[S.router] || []; const sz = { ipmi_devintf: 16384, ipmi_si: 81920, ipmi_msghandler: 81920, ipmi_ssif: 45056, acpi_ipmi: 20480 }; return ok('Module                  Size  Used by\n' + m.map(x => x.padEnd(20) + String(sz[x] || 16384).padStart(10) + '  ' + (x === 'ipmi_msghandler' ? m.length - 1 + ' ' + m.filter(y => y !== x).join(',') : '0')).join('\n') + (m.length ? '' : '')); };
CMD.dmidecode = (S, a) => {
  if (S.user !== 'root') return ko('/sys/firmware/dmi/tables/smbios_entry_point: Permission denied\nScanning /dev/mem for entry point.\n/dev/mem: Permission denied');
  if (S.router !== 'pve04') return ok('');
  const d = S.L.dev.pve04 || DC.mkVirtual; const i = a.indexOf('-s'); const k = a[i + 1];
  const v = { 'system-manufacturer': 'Dell Inc.', 'system-product-name': 'PowerEdge R760', 'system-serial-number': (S.L.dev.pve04 && S.L.dev.pve04.serial) || DC.serialOf('pve04', 'r760'), 'bios-version': '2.3.5', 'chassis-asset-tag': (d && d.asset) || 'Not Specified' };
  if (i >= 0) return v[k] ? ok(v[k]) : ko('Invalid string keyword: ' + k);
  if (a.includes('-t') && a.includes('38')) return ok('# dmidecode 3.6\nGetting SMBIOS data from sysfs.\nSMBIOS 3.6.0 present.\n\nHandle 0x2600, DMI type 38, 18 bytes\nIPMI Device Information\n\tInterface Type: KCS (Keyboard Control Style)\n\tSpecification Version: 2.0\n\tI2C Slave Address: 0x10\n\tNV Storage Device: Not Present\n\tBase Address: 0x0000000000000CA8 (I/O)\n\tRegister Spacing: 32-bit Boundaries');
  return ok('# dmidecode 3.6\nGetting SMBIOS data from sysfs.\nSMBIOS 3.6.0 present.\n\nHandle 0x0100, DMI type 1, 27 bytes\nSystem Information\n\tManufacturer: Dell Inc.\n\tProduct Name: PowerEdge R760\n\tSerial Number: ' + v['system-serial-number']);
};
CMD.pveversion = () => ok('pve-manager/9.1.1/42db4a6cf33dac83 (running kernel: 6.17.2-1-pve)');

// ===================================================================== ipmitool
const PRIV = { 1: 'CALLBACK', 2: 'USER', 3: 'OPERATOR', 4: 'ADMINISTRATOR', 5: 'OEM', 15: 'NO ACCESS' };
const PRIV_N = { CALLBACK: 1, USER: 2, OPERATOR: 3, ADMINISTRATOR: 4, OEM: 5 };
function parseIpmiOpts(a) {
  const o = { args: [] };
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    if (['-I', '-H', '-U', '-P', '-f', '-L', '-C', '-p', '-N', '-R', '-y', '-k'].includes(x)) { o[x.slice(1)] = a[++i]; continue; }
    if (x === '-E') { o.E = true; continue; }
    if (x === '-v' || x === '-c' || x === '-vv') continue;
    o.args = a.slice(i); break;
  }
  return o;
}
function ipmiTarget(S, o) {
  const L = S.L;
  if (o.H) {
    const ip = resolve(S, o.H);
    if (!ip) return { err: 'Address lookup for ' + o.H + ' failed\nError: Unable to establish IPMI v2 / RMCP+ session' };
    const d = bmcByIp(S, ip);
    const iface = o.I || 'lan';
    if (!d || !bmcReach(S, d)) return { err: iface === 'lanplus' ? 'Error: Unable to establish IPMI v2 / RMCP+ session' : 'Error: Unable to establish LAN session\nError: Unable to establish IPMI v1.5 / RMCP session' };
    if (iface !== 'lanplus') return { err: 'Error: Unable to establish LAN session\nError: Unable to establish IPMI v1.5 / RMCP session' };
    const b = d.bmc; const cs = o.C != null ? +o.C : 17;
    if (cs <= 14 && (b.cipher[cs] || 'X') === 'X') return { err: 'Error in open session response message : no matching cipher suite\n\nError: Unable to establish IPMI v2 / RMCP+ session' };
    if (cs === 0) { const u = b.users.find(x => x.name === o.U && x.on) || b.users.find(x => x.on); DC.log(L, 'ipmi-c0', { dev: d.name }); return { d, priv: 4, user: u ? u.name : o.U, remote: true, cs }; }
    let pw = o.P;
    if (o.E) { pw = S.env.IPMI_PASSWORD; if (pw === undefined) return { err: 'Unable to read password from environment' }; }
    if (o.f) { const r = readFile(S, o.f); if (r.err) return { err: 'Unable to read password from file ' + o.f }; pw = r.data.split('\n')[0]; }
    if (pw === undefined) return { ask: true };
    const u = b.users.find(x => x.name === (o.U || '') && x.on && x.pw === pw && x.ipmi);
    if (!u) return { err: 'Error: Unable to establish IPMI v2 / RMCP+ session' };
    const want = o.L ? PRIV_N[o.L.toUpperCase()] : 4;
    if (!want) return { err: 'Invalid privilege level ' + o.L };
    if (want > Math.min(u.priv, u.chPriv || u.priv)) return { err: 'Set Session Privilege Level to ' + PRIV[want] + ' failed\nError: Unable to establish IPMI v2 / RMCP+ session' };
    return { d, priv: want, user: u.name, remote: true, cs };
  }
  if (o.I === 'lanplus' || o.I === 'lan') return { err: 'No hostname specified!' };
  if (S.router !== 'pve04' || !S.L.mods.pve04.includes('ipmi_devintf')) return { err: 'Could not open device at /dev/ipmi0 or /dev/ipmi/0 or /dev/ipmidev/0: No such file or directory' };
  if (S.user !== 'root') return { err: 'Could not open device at /dev/ipmi0 or /dev/ipmi/0 or /dev/ipmidev/0: Permission denied' };
  const d = L.dev.pve04; if (!d) return { err: 'Error: Unable to open interface' };
  return { d, priv: 4, user: 'root', remote: false };
}
CMD.ipmitool = (S, a) => {
  const o = parseIpmiOpts(a);
  if (!o.args.length) return ko('No command provided!\nCommands:\n\traw           Send a RAW IPMI request and print response\n\ti2c           Send an I2C Master Write-Read command and print response\n\tspd           Print SPD info from remote I2C device\n\tlan           Configure LAN Channels\n\tchassis       Get chassis status and set power state\n\tpower         Shortcut to chassis power commands\n\tevent         Send pre-defined events to MC\n\tmc            Management Controller status and global enables\n\tsdr           Print Sensor Data Repository entries and readings\n\tsensor        Print detailed sensor information\n\tfru           Print built-in FRU and scan SDR for FRU locators\n\tgendev        Read/Write Device associated with Generic Device locators sdr\n\tsel           Print System Event Log (SEL)\n\tpef           Configure Platform Event Filtering (PEF)\n\tsol           Configure and connect IPMIv2.0 Serial-over-LAN\n\ttsol          Configure and connect with Tyan IPMIv1.5 Serial-over-LAN\n\tisol          Configure IPMIv1.5 Serial-over-LAN\n\tuser          Configure Management Controller users\n\tchannel       Configure Management Controller channels\n\tsession       Print session information\n\tdcmi          Data Center Management Interface\n\tsunoem        OEM Commands for Sun servers\n\tkontronoem    OEM Commands for Kontron devices\n\tpicmg         Run a PICMG/ATCA extended cmd\n\tfwum          Update IPMC using Kontron OEM Firmware Update Manager\n\tfirewall      Configure Firmware Firewall\n\tdelloem       OEM Commands for Dell systems\n\tshell         Launch interactive IPMI shell\n\texec          Run list of commands from file\n\tset           Set runtime variable for shell and exec\n\thpm           Update HPM components using PICMG HPM.1 file\n\tekanalyzer    run FRU-Ekeying analyzer using FRU files\n\tima           Run FRU-Ekeying analyzer using FRU files\n\tvita          Run a VITA 46.11 extended cmd\n\tlan6          Configure IPv6 LAN Channels');
  const t = ipmiTarget(S, o);
  if (t.ask) { S.pend = { kind: 'ipmi-pw', argv: a }; return { ask: 'Password: ', secret: true, code: 0 }; }
  if (t.err) return ko(t.err);
  if (t.remote) DC.log(S.L, 'ipmi', { dev: t.d.name, user: t.user, cmd: o.args.join(' '), from: S.router });
  return ipmiCmd(S, t, o.args);
};
function needPriv(t, p) { return t.priv >= p ? null : 'Insufficient privilege level'; }
function ipmiCmd(S, t, a) {
  const L = S.L, d = t.d, b = d.bmc, Tt = T[d.type];
  const c = DC.compute(L).dev[d.name] || {};
  const [cmd, sub, ...rest] = a;
  switch (cmd) {
    case 'power': return ipmiCmd(S, t, ['chassis', 'power', ...a.slice(1)]);
    case 'chassis': {
      if (sub === 'status' || !sub) {
        const pol = { 'always-off': 'always-off', previous: 'previous', 'always-on': 'always-on' }[b.policy];
        return ok(['System Power         : ' + (c.running ? 'on' : 'off'), 'Power Overload       : false', 'Power Interlock      : inactive', 'Main Power Fault     : false', 'Power Control Fault  : false', 'Power Restore Policy : ' + pol, 'Last Power Event     : ' + (d.offHow === 'graceful' ? 'command' : ''), 'Chassis Intrusion    : inactive', 'Front-Panel Lockout  : inactive', 'Drive Fault          : false', 'Cooling/Fan Fault    : false', 'Sleep Button Disable : not allowed', 'Diag Button Disable  : allowed', 'Reset Button Disable : allowed', 'Power Button Disable : allowed', 'Sleep Button Disabled: false', 'Diag Button Disabled : false', 'Reset Button Disabled: false', 'Power Button Disabled: false'].join('\n'));
      }
      if (sub === 'power') {
        const act = rest[0];
        if (!act || act === 'status') return ok('Chassis Power is ' + (c.running ? 'on' : 'off'));
        if (!['on', 'off', 'soft', 'cycle', 'reset', 'diag'].includes(act)) return ko('chassis power Commands: status, on, off, cycle, reset, diag, soft');
        const e = needPriv(t, 3); if (e) return ko('Set Chassis Power Control to ' + act + ' failed: ' + e);
        if (act === 'cycle' && !c.running) return ko('Set Chassis Power Control to Cycle failed: Command not supported in present state');
        DC.powerAction(L, d.name, act, 'ipmi');
        return ok('Chassis Power Control: ' + { on: 'Up/On', off: 'Down/Off', soft: 'Soft', cycle: 'Cycle', reset: 'Reset', diag: 'Diag' }[act]);
      }
      if (sub === 'identify') {
        const e = needPriv(t, 3); if (e) return ko(e);
        const v = rest[0]; if (v === 'force') { b.identify = -1; return ok('Chassis identify interval: indefinite'); }
        const n = v === undefined ? 15 : +v; if (!Number.isInteger(n) || n < 0 || n > 255) return ko('Given interval is too big.');
        b.identify = n; DC.log(L, 'identify', { dev: d.name, n });
        return ok(n === 0 ? 'Chassis identify interval: off' : 'Chassis identify interval: ' + n + ' seconds');
      }
      if (sub === 'policy') {
        const v = rest[0];
        if (!v || v === 'list') return ok('Supported chassis power policy:  always-off always-on previous');
        if (!['always-on', 'always-off', 'previous'].includes(v)) return ko('Invalid chassis power policy: ' + v + '\nchassis policy <state>\n   list        : return supported policies\n   always-on   : turn on when power is restored\n   previous    : return to previous state when power is restored\n   always-off  : stay off after power is restored');
        const e = needPriv(t, 4); if (e) return ko(e);
        b.policy = v; DC.log(L, 'policy', { dev: d.name, v });
        return ok('Set chassis power restore policy to ' + v);
      }
      if (sub === 'bootdev') return ok('Set Boot Device to ' + (rest[0] || 'none'));
      return ko('Chassis Commands:  status, power, policy, restart_cause, poh, identify, selftest, bootdev, bootparam, bootmbox');
    }
    case 'mc': {
      if (sub === 'info') {
        const dell = Tt.rf === 'dell';
        return ok(['Device ID                 : 32', 'Device Revision           : 1', 'Firmware Revision         : ' + (dell ? b.fw.split('.').slice(0, 2).join('.') : b.fw), 'IPMI Version              : 2.0', 'Manufacturer ID           : ' + (dell ? '674' : '47196'), 'Manufacturer Name         : ' + (dell ? 'DELL Inc' : 'Hewlett Packard Enterprise'), 'Product ID                : ' + (dell ? '256 (0x0100)' : '8192 (0x2000)'), 'Product Name              : Unknown (' + (dell ? '0x100' : '0x2000') + ')', 'Device Available          : yes', 'Provides Device SDRs      : yes', 'Additional Device Support :', '    Sensor Device', '    SDR Repository Device', '    SEL Device', '    FRU Inventory Device', '    IPMB Event Receiver', '    Bridge', '    Chassis Device', 'Aux Firmware Rev Info     : ', '    0x00', '    0x0f', '    0x00', '    0x00'].join('\n'));
      }
      if (sub === 'reset') { const e = needPriv(t, 4); if (e) return ko(e); if (!['cold', 'warm'].includes(rest[0])) return ko('usage: mc reset <warm|cold>'); return ok('Sent ' + rest[0] + ' reset command to MC'); }
      return ko('MC Commands:\n  reset <warm|cold>\n  guid\n  info\n  watchdog <get|reset|off>\n  selftest\n  getenables\n  setenables <option=on|off> ...');
    }
    case 'fru': {
      if (sub && sub !== 'print' && sub !== 'list') return ko('FRU Commands:  print read write upgEkey edit internaluse get');
      const dell = Tt.rf === 'dell';
      return ok([' FRU Device Description : Builtin FRU Device (ID 0)', ' Board Mfg Date        : Tue Mar 14 08:00:00 2023 UTC', ' Board Mfg             : ' + (dell ? 'DELL' : 'HPE'), ' Board Product         : ' + Tt.model, ' Board Serial          : ' + (dell ? 'CNFCP00' : 'PWARX') + (DC.hash(d.name) % 1e7).toString().padStart(7, '0'), ' Board Part Number     : ' + (dell ? '0F3RT4A00' : 'P52537-001'), ' Product Manufacturer  : ' + (dell ? 'DELL' : 'HPE'), ' Product Name          : ' + Tt.model, ' Product Version       : 01', ' Product Serial        : ' + (d.serial || DC.serialOf(d.name, d.type)), ' Product Asset Tag     : ' + (b.asset || '')].join('\n'));
    }
    case 'sdr': {
      const all = sensors(L, d);
      const row = x => x.n.padEnd(17) + '| ' + (x.disc ? (x.ok ? '0x00' : '0x01').padEnd(17) + '| ' + (x.ok ? 'ok' : 'cr') : (x.v == null ? 'no reading' : x.v + ' ' + x.u).padEnd(17) + '| ' + (x.v == null ? 'ns' : sensorStatus(x)));
      const erow = x => x.n.padEnd(17) + '| ' + x.id + ' | ' + (x.disc ? (x.ok ? 'ok ' : 'cr ') : x.v == null ? 'ns ' : (sensorStatus(x) === 'nc' ? 'nc ' : sensorStatus(x) === 'cr' ? 'cr ' : 'ok ')) + ' | ' + x.ent.padStart(5) + ' | ' + (x.disc ? x.disc : x.v == null ? 'No Reading' : x.v + ' ' + x.u);
      if (!sub || sub === 'list') return ok(all.map(row).join('\n'));
      if (sub === 'elist') return ok(all.map(erow).join('\n'));
      if (sub === 'type') {
        const ty = rest.join(' ');
        if (!ty || ty === 'list') return ok('Sensor Types:\n\tTemperature               (0x01)   Voltage                   (0x02)\n\tCurrent                   (0x03)   Fan                       (0x04)\n\tPhysical Security         (0x05)   Platform Security         (0x06)\n\tProcessor                 (0x07)   Power Supply              (0x08)\n\tPower Unit                (0x09)   Cooling Device            (0x0a)');
        const m = all.filter(x => x.type.toLowerCase() === ty.toLowerCase());
        if (!m.length && !['temperature', 'fan', 'current', 'voltage', 'power supply'].includes(ty.toLowerCase())) return ko('Invalid sensor type: ' + ty);
        return ok(m.map(erow).join('\n'));
      }
      if (sub === 'info') return ok('SDR Version                         : 0x51\nRecord Count                        : ' + all.length + '\nFree Space                          : 16384 bytes\nMost recent Addition                : 01/04/2027 07:40:00\nMost recent Erase                   : Not Available');
      return ko('SDR Commands:  list | elist [all|full|compact|event|mclog|fru|generic]\n               type [sensor type]\n               info\n               get <sensor ID> [<sensor ID> ...]');
    }
    case 'sensor': {
      const all = sensors(L, d);
      if (!sub || sub === 'list') return ok(all.map(x => x.n.padEnd(17) + '| ' + (x.disc ? '0x0' : fmtNum(x.v)).padEnd(11) + '| ' + (x.disc ? 'discrete' : x.u).padEnd(11) + '| ' + (x.disc ? (x.ok ? '0x0180' : '0x0b80') : sensorStatus(x)).padEnd(6) + '| ' + (x.thr || []).map(v => fmtNum(v).padEnd(10)).join('| ')).join('\n'));
      if (sub === 'get') {
        const nm = rest.join(' '); const x = all.find(y => y.n === nm);
        if (!x) return ko('Locating sensor record...\nSensor data record "' + nm + '" not found!');
        return ok('Locating sensor record...\nSensor ID              : ' + x.n + ' (0x' + x.id.replace('h', '') + ')\n Entity ID             : ' + x.ent + '\n Sensor Type (Threshold)  : ' + x.type + '\n Sensor Reading        : ' + (x.v == null ? 'No Reading' : x.v + ' (+/- 0) ' + x.u) + '\n Status                : ' + ({ ok: 'ok', nc: 'Upper Non-Critical', cr: 'Upper Critical' }[sensorStatus(x)] || 'ok') + (x.thr && x.thr[3] != null ? '\n Upper non-critical    : ' + fmtNum(x.thr[3]) : '') + (x.thr && x.thr[4] != null ? '\n Upper critical        : ' + fmtNum(x.thr[4]) : ''));
      }
      if (sub === 'thresh') {
        const nm = rest[0]; const x = all.find(y => y.n === nm);
        if (!nm || rest.length < 3) return ko('sensor thresh <id> <threshold> <setting>\n   id        : name of the sensor for which threshold is to be set\n   threshold : which threshold to set\n                 unr = upper non-recoverable\n                 ucr = upper critical\n                 unc = upper non-critical\n                 lnc = lower non-critical\n                 lcr = lower critical\n                 lnr = lower non-recoverable\n   setting   : the value to set the threshold to\n\nsensor thresh <id> lower <lnr> <lcr> <lnc>\n   Set all lower thresholds at the same time\n\nsensor thresh <id> upper <unc> <ucr> <unr>\n   Set all upper thresholds at the same time');
        if (!x) return ko('Locating sensor record \'' + nm + '\'...\nSensor data record "' + nm + '" not found!');
        const e = needPriv(t, 4); if (e) return ko(e);
        const out = ['Locating sensor record \'' + nm + '\'...'];
        const set = (k, v) => {
          const n = Number(v); if (!Number.isFinite(n)) return 'Invalid threshold value ' + v;
          if (!/Inlet/.test(nm)) return 'Error setting threshold: Invalid data field in request';
          if (k === 'unc') { if (n >= b.ucr || n < 10) return 'Error setting threshold: Parameter out of range'; b.unc = n; }
          else if (k === 'ucr') { if (n <= b.unc || n > 50) return 'Error setting threshold: Parameter out of range'; b.ucr = n; }
          else return 'Error setting threshold: Invalid data field in request';
          out.push('Setting sensor "' + nm + '" ' + (k === 'unc' ? 'Upper Non-Critical' : 'Upper Critical') + ' threshold to ' + n.toFixed(3));
          return null;
        };
        let err = null;
        if (rest[1] === 'upper') { err = set('unc', rest[2]) || (rest[3] ? set('ucr', rest[3]) : null); }
        else err = set(rest[1], rest[2]);
        if (err) return { out: out.join('\n'), err, code: 1 };
        DC.log(L, 'thresh', { dev: d.name, unc: b.unc });
        return ok(out.join('\n'));
      }
      return ko('Sensor Commands:  list thresh get reading');
    }
    case 'sel': {
      const fmt = (e, i, ext) => String(i + 1).padStart(4, ' ') + ' | ' + e.date + ' | ' + e.time + ' | ' + (ext ? e.sensor : e.sensor.replace(/ (\d)( Status)?$/, ' #0x6' + '$1')) + ' | ' + e.desc + ' | ' + e.dir;
      if (!sub || sub === 'list') return ok(b.sel.length ? b.sel.map((e, i) => fmt(e, i, false)).join('\n') : 'SEL has no entries');
      if (sub === 'elist') return ok(b.sel.length ? b.sel.map((e, i) => fmt(e, i, true)).join('\n') : 'SEL has no entries');
      if (sub === 'info') return ok(['SEL Information', 'Version          : 1.5 (v1.5, v2 compliant)', 'Entries          : ' + b.sel.length, 'Free Space       : ' + (16384 - b.sel.length * 16) + ' bytes ', 'Percent Used     : ' + Math.ceil(b.sel.length * 16 / 163.84) + '%', 'Last Add Time    : ' + (b.sel.length ? b.sel[b.sel.length - 1].date + ' ' + b.sel[b.sel.length - 1].time : 'Not Available'), 'Last Del Time    : Not Available', 'Overflow         : false', "Supported Cmds   : 'Delete' 'Reserve' "].join('\n'));
      if (sub === 'clear') { const e = needPriv(t, 3); if (e) return ko(e); b.sel = [DC.selEntry(L, 'Event Logging Disabled SEL', 'Log area reset/cleared', 'Asserted')]; DC.log(L, 'sel-clear', { dev: d.name }); return ok('Clearing SEL.  Please allow a few seconds to erase.'); }
      if (sub === 'save') {
        const fn = rest[0]; if (!fn) return ko('Usage: sel save <filename>');
        const body = b.sel.map((e, i) => fmt(e, i, true)).join('\n');
        const err = writeFile(S, fn, body + '\n'); if (err) return ko('ipmitool: unable to open file ' + fn + ' for writing: ' + err);
        DC.log(L, 'sel-save', { dev: d.name, file: abs(S, fn), n: b.sel.length });
        return ok(body);
      }
      return ko('SEL Commands:  info clear delete list elist get add time save readraw writeraw interpret');
    }
    case 'lan': {
      if (sub === 'print') {
        const ch = rest[0] || '1'; if (ch !== '1') return ko('Channel ' + ch + ' is not a LAN channel');
        return ok(['Set in Progress         : Set Complete', 'Auth Type Support       : NONE MD5 PASSWORD ', 'Auth Type Enable        : Callback : MD5 ', '                        : User     : MD5 ', '                        : Operator : MD5 ', '                        : Admin    : MD5 ', '                        : OEM      :  ', 'IP Address Source       : ' + (b.src === 'dhcp' ? 'DHCP Address' : 'Static Address'), 'IP Address              : ' + b.ip, 'Subnet Mask             : ' + b.mask, 'MAC Address             : ' + b.mac, 'SNMP Community String   : public', 'IP Header               : TTL=0x40 Flags=0x40 Precedence=0x00 TOS=0x10', 'BMC ARP Control         : ARP Responses Enabled, Gratuitous ARP Disabled', 'Gratituous ARP Intrvl   : 2.0 seconds', 'Default Gateway IP      : ' + b.gw, 'Default Gateway MAC     : 00:00:00:00:00:00', 'Backup Gateway IP       : 0.0.0.0', 'Backup Gateway MAC      : 00:00:00:00:00:00', '802.1q VLAN ID          : ' + (b.vlan ? b.vlan : 'Disabled'), '802.1q VLAN Priority    : 0', 'RMCP+ Cipher Suites     : 0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17', 'Cipher Suite Priv Max   : ' + b.cipher, '                        :     X=Cipher Suite Unused', '                        :     c=CALLBACK', '                        :     u=USER', '                        :     o=OPERATOR', '                        :     a=ADMIN', '                        :     O=OEM', 'Bad Password Threshold  : 3', 'Invalid password disable: no', 'Attempt Count Reset Int.: 300', 'User Lockout Interval   : 300'].join('\n'));
      }
      if (sub === 'set') {
        const [ch, key, ...v] = rest;
        if (ch !== '1') return ko(ch && /^\d+$/.test(ch) ? 'Channel ' + ch + ' is not a LAN channel!' : 'usage: lan set <channel> <command> <parameter>');
        const e = needPriv(t, 4); if (e) return ko(e);
        const ipOk = x => /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.test(x || '') && x.split('.').every(n => +n <= 255);
        switch (key) {
          case 'ipsrc': if (!['static', 'dhcp', 'none', 'bios'].includes(v[0])) return ko('Invalid IP address source ' + v[0]); b.src = v[0] === 'dhcp' ? 'dhcp' : 'static'; if (b.src === 'dhcp') { b.ip = '0.0.0.0'; } DC.log(L, 'lan', { dev: d.name, key }); return ok('');
          case 'ipaddr': if (!ipOk(v[0])) return ko('Invalid IP address: ' + (v[0] || '')); if (b.src === 'dhcp') return ko('Unable to set LAN parameter 3: Address source is DHCP. Run « lan set ' + ch + ' ipsrc static » first.'); b.ip = v[0]; DC.log(L, 'lan', { dev: d.name, key }); return ok('Setting LAN IP Address to ' + v[0]);
          case 'netmask': if (!ipOk(v[0])) return ko('Invalid IP address: ' + (v[0] || '')); b.mask = v[0]; return ok('Setting LAN Subnet Mask to ' + v[0]);
          case 'defgw': if (v[0] !== 'ipaddr' || !ipOk(v[1])) return ko('LAN set default gateway command usage:\n  lan set <channel> defgw ipaddr <x.x.x.x>\n  lan set <channel> defgw macaddr <x:x:x:x:x:x>'); b.gw = v[1]; return ok('Setting LAN Default Gateway IP to ' + v[1]);
          case 'access': if (!['on', 'off'].includes(v[0])) return ko('lan set access <on|off>'); b.access = v[0] === 'on'; return ok('Set Channel Access for channel ' + ch + ' was successful.');
          case 'cipher_privs': if (!/^[XcuoaO]{15}$/.test(v[0] || '')) return ko('cipher_privs: invalid privilege string\nUsage: lan set <channel> cipher_privs XXXXXXXXXXXXXXX\n    X = Cipher Suite Unused\n    c = CALLBACK\n    u = USER\n    o = OPERATOR\n    a = ADMIN\n    O = OEM'); b.cipher = v[0]; DC.log(L, 'cipher', { dev: d.name, v: v[0] }); return ok('');
          case 'vlan': if (v[0] !== 'id' || !(v[1] === 'off' || (+v[1] >= 1 && +v[1] <= 4094))) return ko('lan set <channel> vlan id <off|<id>>'); b.vlan = v[1] === 'off' ? 0 : +v[1]; return ok('');
          case 'auth': case 'arp': case 'snmp': case 'password': return ok('');
          default: return ko('LAN set command: unknown parameter « ' + (key || '') + ' »\nusage: lan set <channel> <command> <parameter>\n  ipsrc <static|dhcp>  ipaddr <x.x.x.x>  netmask <x.x.x.x>  defgw ipaddr <x.x.x.x>\n  vlan id <off|<id>>  access <on|off>  cipher_privs XXXXXXXXXXXXXXX');
        }
      }
      return ko('LAN Commands:\n\t\tprint [<channel number>]\n\t\tset <channel number> <command> <parameter>\n\t\talert print <channel number> <alert destination>\n\t\tstats get [<channel number>]');
    }
    case 'user': {
      const id = +rest[sub === 'set' ? 1 : 0] || +rest[0];
      const user = n => b.users.find(u => u.id === n);
      if (sub === 'list' || sub === 'summary') {
        if (sub === 'summary') return ok('Maximum IDs\t    : 16\nEnabled User Count  : ' + b.users.filter(u => u.on).length + '\nFixed Name Count    : 1');
        const rows = []; for (let n = 1; n <= Math.max(3, b.users.length); n++) { const u = user(n) || { id: n, name: '', on: false, priv: 0 }; rows.push(String(n).padEnd(4) + (u.name || '').padEnd(17) + 'true    ' + String(!!u.on && !!u.link).padEnd(11) + String(!!u.on && !!u.ipmi).padEnd(11) + (u.on && u.chPriv ? PRIV[u.chPriv] : 'NO ACCESS')); }
        return ok('ID  Name\t     Callin  Link Auth\tIPMI Msg   Channel Priv Limit\n' + rows.join('\n'));
      }
      const e = needPriv(t, 4); if (e) return ko(e);
      if (sub === 'set' && rest[0] === 'name') {
        const n = +rest[1], nm = rest[2]; if (!Number.isInteger(n) || n < 1 || n > 16) return ko('Invalid user ID: ' + rest[1]);
        if (!nm) return ko('usage: user set name <user id> <username>'); if (nm.length > 16) return ko('Username is too long (> 16 bytes)');
        if (n === 1) return ko('Set User Name command failed (user 1, name ' + nm + '): Invalid data field in request');
        let u = user(n); if (!u) { u = { id: n, name: '', on: false, priv: 0, pw: null, callin: true }; b.users.push(u); b.users.sort((x, y) => x.id - y.id); }
        u.name = nm; DC.log(L, 'user', { dev: d.name, op: 'name', n }); return ok('');
      }
      if (sub === 'set' && rest[0] === 'password') {
        const n = +rest[1]; const u = user(n); if (!u || n === 1) return ko('Invalid user ID: ' + rest[1]);
        if (rest[2] === undefined) { S.pend = { kind: 'ipmi-setpw', t: { dev: d.name, remote: t.remote, priv: t.priv }, n, stage: 1 }; return { ask: 'Password for user ' + n + ': ', secret: true, code: 0 }; }
        const pw = rest[2]; const lim = rest[3] === '20' ? 20 : rest[3] === '16' ? 16 : 20;
        if (pw.length > lim) return ko('ipmitool: password is longer than ' + lim + ' bytes.');
        u.pw = pw; DC.log(L, 'user', { dev: d.name, op: 'password', n }); return ok('Set User Password command successful (user ' + n + ')');
      }
      if (sub === 'enable' || sub === 'disable') { const u = user(id); if (!u) return ko('Invalid user ID: ' + rest[0]); if (sub === 'disable' && t.remote && u.name === t.user) return ko('Set User Access command failed: refusing to disable the user of the current session'); u.on = sub === 'enable'; if (u.on && !u.chPriv) { u.chPriv = u.priv || 2; u.link = u.ipmi = true; } DC.log(L, 'user', { dev: d.name, op: sub, n: id }); return ok(''); }
      if (sub === 'priv') {
        const n = +rest[0], p = +rest[1]; const u = user(n); if (!u) return ko('Invalid user ID: ' + rest[0]); if (!PRIV[p]) return ko('Invalid privilege level ' + rest[1]);
        u.priv = p; u.chPriv = p; DC.log(L, 'user', { dev: d.name, op: 'priv', n }); return ok('Set Privilege Level command successful (user ' + n + ')');
      }
      if (sub === 'test') { const u = user(+rest[0]); if (!u) return ko('Invalid user ID'); return ok(u.pw === rest[2] ? 'Success' : 'Failure: password incorrect'); }
      return ko('User Commands:\n\t\tsummary      [<channel number>]\n\t\tlist         [<channel number>]\n\t\tset name     <user id> <username>\n\t\tset password <user id> [<password> <16|20>]\n\t\tdisable      <user id>\n\t\tenable       <user id>\n\t\tpriv         <user id> <privilege level> [<channel number>]\n\t\t\tPrivilege levels:\n\t\t\t * 0x1 - Callback\n\t\t\t * 0x2 - User\n\t\t\t * 0x3 - Operator\n\t\t\t * 0x4 - Administrator\n\t\t\t * 0x5 - OEM Proprietary\n\t\t\t * 0xF - No Access\n\t\ttest         <user id> <16|20> [<password]>');
    }
    case 'channel': {
      if (sub === 'info') return ok('Channel 0x' + (rest[0] || '1') + ' info:\n  Channel Medium Type   : 802.3 LAN\n  Channel Protocol Type : IPMB-1.0\n  Session Support       : multi-session\n  Active Session Count  : ' + (t.remote ? 1 : 0) + '\n  Protocol Vendor ID    : 7154\n  Volatile(active) Settings\n    Alerting            : enabled\n    Per-message Auth    : enabled\n    User Level Auth     : enabled\n    Access Mode         : always available\n  Non-Volatile Settings\n    Alerting            : enabled\n    Per-message Auth    : enabled\n    User Level Auth     : enabled\n    Access Mode         : always available');
      if (sub === 'getaccess') { const u = b.users.find(x => x.id === +rest[1]); if (!u) return ko('Invalid user ID'); return ok('Maximum User IDs     : 16\nEnabled User IDs     : ' + b.users.filter(x => x.on).length + '\n\nUser ID              : ' + u.id + '\nUser Name            : ' + u.name + '\nFixed Name           : ' + (u.id === 1 ? 'Yes' : 'No') + '\nAccess Available     : ' + (u.callin ? 'call-in / callback' : 'callback') + '\nLink Authentication  : ' + (u.link ? 'enabled' : 'disabled') + '\nIPMI Messaging       : ' + (u.ipmi ? 'enabled' : 'disabled') + '\nPrivilege Level      : ' + (PRIV[u.chPriv] || 'NO ACCESS')); }
      if (sub === 'setaccess') {
        const e = needPriv(t, 4); if (e) return ko(e);
        const ch = rest[0], n = +rest[1]; if (ch !== '1') return ko('Channel ' + ch + ' is not a LAN channel'); const u = b.users.find(x => x.id === n); if (!u) return ko('Invalid user ID: ' + rest[1]);
        for (const kv of rest.slice(2)) {
          const [k, v] = kv.split('=');
          if (k === 'callin') u.callin = v === 'on'; else if (k === 'ipmi') u.ipmi = v === 'on'; else if (k === 'link') u.link = v === 'on';
          else if (k === 'privilege') { if (!PRIV[+v]) return ko('Invalid privilege level ' + v); u.chPriv = +v; }
          else return ko('Invalid option: ' + kv);
        }
        DC.log(L, 'user', { dev: d.name, op: 'setaccess', n }); return ok('Set User Access (channel ' + ch + ' id ' + n + ') successful.');
      }
      return ko('Channel Commands: authcap   <channel number> <max privilege>\n                  getaccess <channel number> [user id]\n                  setaccess <channel number> <user id> [callin=on|off] [ipmi=on|off] [link=on|off] [privilege=level]\n                  info      [channel number]\n                  getciphers <ipmi | sol> [channel]');
    }
    case 'dcmi': {
      if (sub !== 'power') return ko('Data Center Management Interface commands: power, discover, sensors, asset_tag, set_asset_tag, get_mc_id_string, thermalpolicy');
      const act = rest[0];
      if (act === 'reading') { const w = Math.round(c.draw || 0); const dt = new Date(L.now * 1000).toUTCString().replace(',', '').replace(' GMT', ''); return ok('\n    Instantaneous power reading:              ' + String(w).padStart(5) + ' Watts\n    Minimum during sampling period:           ' + String(Math.round(w * 0.86)).padStart(5) + ' Watts\n    Maximum during sampling period:           ' + String(Math.round(w * 1.12)).padStart(5) + ' Watts\n    Average power reading over sample period: ' + String(Math.round(w * 0.98)).padStart(5) + ' Watts\n    IPMI timestamp:                           ' + dt + '\n    Sampling period:                          00000001 Seconds.\n    Power reading state is:                   activated\n'); }
      if (act === 'get_limit') return ok('\n    Current Limit State: ' + (d.capOn ? 'Power Limit Active' : 'No Active Power Limit') + '\n    Exception actions:   Log Event to SEL\n    Power Limit:         ' + (d.capW || 0) + '   Watts\n    Correction time:     1000 milliseconds\n    Sampling period:     1 seconds\n');
      if (act === 'set_limit') { const e = needPriv(t, 4); if (e) return ko(e); if (rest[1] !== 'limit' || !(+rest[2] > 0)) return ko('Usage: dcmi power set_limit limit <number in Watts>'); if (+rest[2] < Math.round(T[d.type].meas * 0.45)) return ko('    DCMI request failed because: Power limit out of range (cc=84h)'); d.capW = +rest[2]; DC.log(L, 'cap', { dev: d.name, w: d.capW }); return ipmiCmd(S, t, ['dcmi', 'power', 'get_limit']); }
      if (act === 'activate' || act === 'deactivate') { const e = needPriv(t, 4); if (e) return ko(e); if (act === 'activate' && !d.capW) return ko('    DCMI request failed because: Power limit not set (cc=80h)'); d.capOn = act === 'activate'; DC.log(L, 'cap', { dev: d.name, on: d.capOn }); return ok('\n    Power limit successfully ' + act + 'd\n'); }
      return ko('Power management commands: reading, get_limit, set_limit, activate, deactivate');
    }
    case 'sol': {
      if (sub === 'info') return ok('Info: SOL parameter \'Payload Channel (7)\' not supported - defaulting to 0x01\nSet in progress                 : set-complete\nEnabled                         : true\nForce Encryption                : true\nForce Authentication            : true\nPrivilege Level                 : ADMINISTRATOR\nCharacter Accumulate Level (ms) : 50\nCharacter Send Threshold        : 255\nRetry Count                     : 7\nRetry Interval (ms)             : 480\nVolatile Bit Rate (kbps)        : 115.2\nNon-Volatile Bit Rate (kbps)    : 115.2\nPayload Channel                 : 1 (0x01)\nPayload Port                    : 623');
      if (sub === 'deactivate') return ok('');
      if (sub === 'activate') {
        if (!t.remote) return ko('Error: No remote host specified. SOL requires the lanplus interface.');
        const e = needPriv(t, 4); if (e) return ko('Error: Unable to establish SOL session: insufficient privilege');
        S.mode = 'sol'; S.sol = d.name; DC.log(L, 'sol', { dev: d.name });
        const host = d.name; const on = c.running;
        return ok('[SOL Session operational.  Use ~? for help]\n' + (on ? '\nDebian GNU/Linux 13 ' + host + ' ttyS0\n\n' + host + ' login: ' : '\n(aucune sortie : serveur éteint)'));
      }
      return ko('SOL Commands: info [<channel number>]\n              set <parameter> <value> [channel]\n              payload <enable|disable|status> [channel] [userid]\n              activate [<usesolkeepalive|nokeepalive>] [instance=<number>]\n              deactivate [instance=<number>]\n              looptest [<loop times> [<loop interval(in ms)> [<instance>]]]');
    }
    case 'session': return ok('session handle                : 1\nslot count                    : 6\nactive sessions               : ' + (t.remote ? 1 : 0) + '\nuser id                       : 3\nprivilege level               : ' + PRIV[t.priv] + '\nsession type                  : IPMIv2/RMCP+\nchannel number                : 0x01');
    default: return ko('Invalid command: ' + cmd);
  }
}
function solInput(S, line) {
  const l = line.trim();
  if (l === '~.') { S.mode = null; const d = S.sol; S.sol = null; DC.log(S.L, 'sol-exit', { dev: d }); return { out: '[terminated ipmitool]' }; }
  if (l === '~?') return { out: 'Supported escape sequences:\n\t~.  - terminate connection\n\t~^Z - suspend ipmitool\n\t~^X - suspend ipmitool, but don\'t restore tty on restart\n\t~B  - send break\n\t~?  - this message\n\t~~  - send the escape character by typing it twice\n\t(Note that escapes are only recognized immediately after newline.)' };
  if (l === '~B') return { out: '' };
  if (!l) return { out: S.sol + ' login: ' };
  return { out: 'Password: \n\nLogin incorrect\n' + S.sol + ' login: ' };
}
function pendInput(S, line) {
  const p = S.pend; S.pend = null;
  if (p.kind === 'ipmi-pw') { const a = p.argv.slice(); a.unshift('-P', line); return toRes(CMD.ipmitool(S, a)); }
  if (p.kind === 'ipmi-setpw') {
    if (p.stage === 1) { S.pend = Object.assign({}, p, { stage: 2, pw: line }); return { ask: 'Password for user ' + p.n + ': ', secret: true }; }
    if (line !== p.pw) return { out: 'Passwords do not match.' };
    const d = S.L.dev[p.t.dev]; const u = d.bmc.users.find(x => x.id === p.n); if (line.length > 20) return { out: 'ipmitool: password is longer than 20 bytes.' };
    u.pw = line; DC.log(S.L, 'user', { dev: d.name, op: 'password', n: p.n }); return { out: 'Set User Password command successful (user ' + p.n + ')' };
  }
  if (p.kind === 'nut-user') { S.pend = Object.assign({}, p, { kind: 'nut-pw', user: line || S.user }); return { ask: 'Password: ', secret: true }; }
  if (p.kind === 'nut-pw') return toRes(nutAuthRun(S, p.tool, p.args, p.user, line));
  return { out: '' };
}
const toRes = r => { const o = [r.err, r.out].filter(Boolean).join('\n'); const x = { out: o }; if (r.ask) { x.ask = r.ask; x.secret = r.secret; } return x; };

// ===================================================================== Redfish (iDRAC9 et iLO 6), via curl
const STATUS_TXT = { 200: 'OK', 201: 'Created', 204: 'No Content', 400: 'Bad Request', 401: 'Unauthorized', 404: 'Not Found', 405: 'Method Not Allowed', 409: 'Conflict' };
CMD.curl = (S, a, stdin, ctx) => {
  const o = { H: [], X: null, d: null, u: null, s: false, k: false, i: false, out: null, cacert: null, fail: false, json: false };
  let url = null;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    if (x === '-H' || x === '--header') o.H.push(a[++i]);
    else if (x === '-X' || x === '--request') o.X = a[++i];
    else if (x === '-d' || x === '--data' || x === '--data-raw') o.d = a[++i];
    else if (x === '--json') { o.d = a[++i]; o.json = true; }
    else if (x === '-u' || x === '--user') o.u = a[++i];
    else if (x === '-o' || x === '--output') o.out = a[++i];
    else if (x === '--cacert') o.cacert = a[++i];
    else if (x === '-D' || x === '--dump-header') { if (a[++i] === '-') o.i = true; }
    else if (x === '--insecure') o.k = true;
    else if (x === '--silent') o.s = true;
    else if (x === '--fail' || x === '-f') o.fail = true;
    else if (/^-[a-zA-Z]+$/.test(x)) { for (const ch of x.slice(1)) { if (ch === 's') o.s = true; else if (ch === 'k') o.k = true; else if (ch === 'i') o.i = true; else if (ch === 'S' || ch === 'L' || ch === 'v') continue; else if (ch === 'f') o.fail = true; else return ko('curl: option -' + ch + ': is unknown\ncurl: try \'curl --help\' or \'curl --manual\' for more information', 2); } }
    else if (x.startsWith('-')) return ko('curl: option ' + x + ': is unknown\ncurl: try \'curl --help\' or \'curl --manual\' for more information', 2);
    else url = x;
  }
  if (!url) return ko('curl: no URL specified!\ncurl: try \'curl --help\' or \'curl --manual\' for more information', 2);
  const m = url.match(/^(https?):\/\/([^/:]+)(?::(\d+))?(\/.*)?$/);
  if (!m) return ko('curl: (3) URL rejected: Bad hostname', 3);
  const [, proto, host, , pathRaw] = m; const path = pathRaw || '/';
  const ip = resolve(S, host); if (!ip) return ko('curl: (6) Could not resolve host: ' + host, 6);
  const d = bmcByIp(S, ip);
  if (!d || !bmcReach(S, d)) return ko('curl: (28) Failed to connect to ' + host + ' port ' + (proto === 'https' ? 443 : 80) + ' after 10002 ms: Timeout was reached', 28);
  if (proto === 'http') return ko('curl: (7) Failed to connect to ' + host + ' port 80 after 2 ms: Couldn\'t connect to server', 7);
  if (!o.k) {
    if (o.cacert) { const r = readFile(S, o.cacert); if (r.err) return ko('curl: (77) error setting certificate file: ' + o.cacert, 77); if (/^\d/.test(host)) return ko('curl: (60) SSL: no alternative certificate subject name matches target host name \'' + host + '\'\nMore details here: https://curl.se/docs/sslcerts.html', 60); }
    else return ko('curl: (60) SSL certificate problem: self-signed certificate in certificate chain\nMore details here: https://curl.se/docs/sslcerts.html\n\ncurl failed to verify the legitimacy of the server and therefore could not\nestablish a secure connection to it. To learn more about this situation and\nhow to fix it, please visit the webpage mentioned above.', 60);
  }
  const method = (o.X || (o.d != null ? 'POST' : 'GET')).toUpperCase();
  const hdr = {}; for (const h of o.H) { const k = h.indexOf(':'); if (k > 0) hdr[h.slice(0, k).trim().toLowerCase()] = h.slice(k + 1).trim(); }
  if (o.d != null && !o.json && !hdr['content-type'] && ['POST', 'PATCH'].includes(method)) {
    const r = { status: 415, body: { error: { '@Message.ExtendedInfo': [rfMsg('Base.1.18.UnsupportedMediaType', 'The request specified a Content-Type header that is not supported.', 'Critical')], code: 'Base.1.18.GeneralError', message: 'A general error has occurred. See ExtendedInfo for more information' } } };
    return curlOut(S, o, r, ctx);
  }
  const res = rfRequest(S.L, d, method, path, o.d, { basic: o.u, token: hdr['x-auth-token'] }, S);
  return curlOut(S, o, res, ctx);
};
function curlOut(S, o, res, ctx) {
  const body = res.body == null ? '' : JSON.stringify(res.body);
  let head = '';
  if (o.i) { const h = Object.assign({ 'Cache-Control': 'no-cache', Connection: 'Keep-Alive', 'Content-Type': 'application/json;odata.metadata=minimal;charset=utf-8', 'Strict-Transport-Security': 'max-age=63072000', 'X-Frame-Options': 'DENY' }, res.headers || {}); if (res.status === 204) delete h['Content-Type']; head = 'HTTP/1.1 ' + res.status + ' ' + (STATUS_TXT[res.status] || '') + '\n' + Object.entries(h).map(([k, v]) => k + ': ' + v).join('\n') + '\n\n'; }
  if (o.fail && res.status >= 400) return ko('curl: (22) The requested URL returned error: ' + res.status, 22);
  const meter = !o.s && ctx && ctx.piped ? '  % Total    % Received % Xferd  Average Speed   Time    Time     Time  Current\n                                 Dload  Upload   Total   Spent    Left  Speed\n100 ' + String(body.length).padStart(5) + '  100 ' + String(body.length).padStart(5) + '    0     0  ' + String(body.length * 9).padStart(5) + '      0 --:--:-- --:--:-- --:--:-- ' + String(body.length * 9).padStart(5) : undefined;
  if (o.out) { const e = writeFile(S, o.out, head + body); if (e) return ko('curl: (23) Failure writing output to destination', 23); return { out: '', err: meter, code: 0 }; }
  return { out: head + body, err: meter, code: 0 };
}

// ===================================================================== jq (sous-ensemble fidèle)
function jqParse(src) {
  let i = 0; const s = src;
  const ws = () => { while (/\s/.test(s[i] || '')) i++; };
  const err = () => { throw new Error('jq: error: syntax error, unexpected INVALID_CHARACTER (Unix shell quoting issues?) at <top-level>, line 1:\n' + src + '\njq: 1 compile error'); };
  function pipe() { let l = comma(); ws(); while (s[i] === '|') { i++; const r = comma(); const a = l; l = { t: 'pipe', a, b: r }; ws(); } return l; }
  function comma() { let l = cmp(); ws(); while (s[i] === ',') { i++; const r = cmp(); l = { t: 'comma', a: l, b: r }; ws(); } return l; }
  function cmp() { const l = term(); ws(); const m = /^(==|!=|>=|<=|>|<|and|or)/.exec(s.slice(i)); if (m) { i += m[0].length; const r = term(); return { t: 'cmp', op: m[0], a: l, b: r }; } return l; }
  function str() { i++; let o = ''; while (i < s.length && s[i] !== '"') { if (s[i] === '\\') { o += s[i + 1]; i += 2; continue; } o += s[i++]; } if (s[i] !== '"') err(); i++; return o; }
  function postfix(node) {
    for (;;) {
      ws();
      if (s[i] === '.' && (s[i + 1] === '"' || /[A-Za-z_@]/.test(s[i + 1] || ''))) { i++; const k = s[i] === '"' ? str() : ident(); node = { t: 'idx', of: node, k }; continue; }
      if (s[i] === '[') { i++; ws(); if (s[i] === ']') { i++; node = { t: 'iter', of: node }; continue; } if (s[i] === '"') { const k = str(); ws(); if (s[i] !== ']') err(); i++; node = { t: 'idx', of: node, k }; continue; } const m = /^-?\d+/.exec(s.slice(i)); if (!m) err(); i += m[0].length; ws(); if (s[i] !== ']') err(); i++; node = { t: 'num', of: node, n: +m[0] }; continue; }
      if (s[i] === '?') { i++; node = { t: 'try', of: node }; continue; }
      return node;
    }
  }
  function ident() { const m = /^[A-Za-z_@$][A-Za-z0-9_@$.-]*/.exec(s.slice(i)); if (!m) err(); let id = m[0]; if (id.includes('.')) id = id.split('.')[0]; i += id.length; return id; }
  function term() {
    ws();
    if (s[i] === '.') {
      if (s[i + 1] === '.' ) { i += 2; return { t: 'recurse' }; }
      if (s[i + 1] === '[' || s[i + 1] === '"' || /[A-Za-z_@]/.test(s[i + 1] || '')) { if (s[i + 1] === '[') { i++; return postfix({ t: 'id' }); } return postfix({ t: 'id' }); }
      i++; return postfix({ t: 'id' });
    }
    if (s[i] === '"') return { t: 'lit', v: str() };
    if (/[-\d]/.test(s[i])) { const m = /^-?\d+(\.\d+)?/.exec(s.slice(i)); i += m[0].length; return { t: 'lit', v: +m[0] }; }
    if (s[i] === '(') { i++; const e = pipe(); ws(); if (s[i] !== ')') err(); i++; return postfix(e); }
    if (s[i] === '[') { i++; ws(); if (s[i] === ']') { i++; return { t: 'lit', v: [] }; } const e = pipe(); ws(); if (s[i] !== ']') err(); i++; return postfix({ t: 'arr', e }); }
    if (s[i] === '{') {
      i++; const kv = [];
      for (;;) { ws(); if (s[i] === '}') { i++; break; } let k; if (s[i] === '"') k = str(); else k = ident(); ws(); let v; if (s[i] === ':') { i++; v = cmp(); } else v = { t: 'idx', of: { t: 'id' }, k }; kv.push([k, v]); ws(); if (s[i] === ',') { i++; continue; } if (s[i] === '}') { i++; break; } err(); }
      return postfix({ t: 'obj', kv });
    }
    const m = /^(keys|length|select|map|not|true|false|null|to_entries|tostring|ascii_downcase|test|has|add|first|last)\b/.exec(s.slice(i));
    if (m) {
      i += m[0].length; ws();
      if (['select', 'map', 'test', 'has'].includes(m[0])) { if (s[i] !== '(') err(); i++; const e = pipe(); ws(); if (s[i] !== ')') err(); i++; return postfix({ t: 'fn', f: m[0], e }); }
      if (m[0] === 'true' || m[0] === 'false' || m[0] === 'null') return { t: 'lit', v: m[0] === 'null' ? null : m[0] === 'true' };
      return postfix({ t: 'fn', f: m[0] });
    }
    err();
  }
  const ast = pipe(); ws(); if (i < s.length) err(); return ast;
}
function typeName(v) { return v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'object' ? 'object' : typeof v; }
function jqEval(n, v) {
  switch (n.t) {
    case 'id': return [v];
    case 'lit': return [n.v];
    case 'pipe': return jqEval(n.a, v).flatMap(x => jqEval(n.b, x));
    case 'comma': return [...jqEval(n.a, v), ...jqEval(n.b, v)];
    case 'try': try { return jqEval(n.of, v); } catch (e) { return []; }
    case 'idx': return jqEval(n.of, v).map(x => { if (x === null) return null; if (typeof x !== 'object' || Array.isArray(x)) throw new Error('jq: error (at <stdin>:0): Cannot index ' + typeName(x) + ' with "' + n.k + '"'); return x[n.k] === undefined ? null : x[n.k]; });
    case 'num': return jqEval(n.of, v).map(x => { if (x === null) return null; if (!Array.isArray(x)) throw new Error('jq: error (at <stdin>:0): Cannot index ' + typeName(x) + ' with number'); const k = n.n < 0 ? x.length + n.n : n.n; return x[k] === undefined ? null : x[k]; });
    case 'iter': return jqEval(n.of, v).flatMap(x => { if (x === null || typeof x !== 'object') throw new Error('jq: error (at <stdin>:0): Cannot iterate over ' + typeName(x) + (x === null ? '' : ' (' + JSON.stringify(x) + ')')); return Array.isArray(x) ? x : Object.values(x); });
    case 'arr': return [jqEval(n.e, v)];
    case 'obj': { let outs = [{}]; for (const [k, e] of n.kv) { const vals = jqEval(e, v); outs = outs.flatMap(o => vals.map(x => Object.assign({}, o, { [k]: x }))); } return outs; }
    case 'recurse': { const out = []; const walk = x => { out.push(x); if (x && typeof x === 'object') (Array.isArray(x) ? x : Object.values(x)).forEach(walk); }; walk(v); return out; }
    case 'cmp': {
      const A = jqEval(n.a, v), B = jqEval(n.b, v); const out = [];
      for (const x of A) for (const y of B) {
        const eq = JSON.stringify(x) === JSON.stringify(y);
        out.push(n.op === '==' ? eq : n.op === '!=' ? !eq : n.op === '>' ? x > y : n.op === '<' ? x < y : n.op === '>=' ? x >= y : n.op === '<=' ? x <= y : n.op === 'and' ? !!(x && y) : !!(x || y));
      }
      return out;
    }
    case 'fn': {
      switch (n.f) {
        case 'keys': if (v === null || typeof v !== 'object') throw new Error('jq: error (at <stdin>:0): ' + typeName(v) + ' (' + JSON.stringify(v) + ') has no keys'); return [Array.isArray(v) ? v.map((_, i) => i) : Object.keys(v).sort()];
        case 'length': return [v === null ? 0 : typeof v === 'string' || Array.isArray(v) ? v.length : typeof v === 'object' ? Object.keys(v).length : Math.abs(v)];
        case 'not': return [!v];
        case 'tostring': return [typeof v === 'string' ? v : JSON.stringify(v)];
        case 'ascii_downcase': return [String(v).toLowerCase()];
        case 'to_entries': return [Object.entries(v || {}).map(([key, value]) => ({ key, value }))];
        case 'add': return [Array.isArray(v) ? v.reduce((s, x) => s === null ? x : s + x, null) : null];
        case 'first': return [Array.isArray(v) ? v[0] : null];
        case 'last': return [Array.isArray(v) ? v[v.length - 1] : null];
        case 'select': return jqEval(n.e, v).some(x => x !== false && x !== null) ? [v] : [];
        case 'map': if (!Array.isArray(v)) throw new Error('jq: error (at <stdin>:0): Cannot iterate over ' + typeName(v)); return [v.flatMap(x => jqEval(n.e, x))];
        case 'test': { const p = jqEval(n.e, v)[0]; return [new RegExp(p).test(String(v))]; }
        case 'has': { const k = jqEval(n.e, v)[0]; return [v != null && Object.prototype.hasOwnProperty.call(v, k)]; }
      }
    }
  }
  return [];
}
CMD.jq = (S, a, stdin) => {
  let raw = false, compact = false; const rest = [];
  for (const x of a) { if (x === '-r' || x === '--raw-output') raw = true; else if (x === '-c' || x === '--compact-output') compact = true; else if (x === '-rc' || x === '-cr') { raw = compact = true; } else if (x === '-M' || x === '-C') continue; else rest.push(x); }
  const filter = rest[0] || '.';
  let data = stdin || ''; if (rest[1]) { const r = readFile(S, rest[1]); if (r.err) return ko('jq: error: Could not open ' + rest[1] + ': ' + r.err, 2); data = r.data; }
  let ast; try { ast = jqParse(filter); } catch (e) { return ko(e.message, 3); }
  const docs = []; const t = data.trim();
  if (!t) return ok('');
  try { docs.push(JSON.parse(t.replace(/^[^{[]*/s, m => m.startsWith('HTTP/') ? '' : m))); } catch (e) {
    if (/^HTTP\/1\.1/.test(t)) { const k = t.indexOf('\n\n'); try { docs.push(JSON.parse(t.slice(k + 2))); } catch (e2) { return ko('jq: error (at <stdin>:1): Cannot parse HTTP headers as JSON (retire -i de curl)', 2); } }
    else return ko('jq: parse error: Invalid numeric literal at line 1, column ' + Math.min(t.length, 6), 2);
  }
  const out = [];
  try { for (const d of docs) for (const v of jqEval(ast, d)) out.push(raw && typeof v === 'string' ? v : compact ? JSON.stringify(v) : JSON.stringify(v, null, 2)); }
  catch (e) { return { out: out.join('\n'), err: e.message, code: 5 }; }
  return ok(out.join('\n'));
};

// ===================================================================== SNMP (Net-SNMP 5.9)
const GROUP_PREFIX = { rPDU2: 'rPDU2', rPDU2PhaseStatusTable: 'rPDU2PhaseStatus', rPDU2PhaseStatusEntry: 'rPDU2PhaseStatus', rPDU2PhaseConfigTable: 'rPDU2PhaseConfig', rPDU2PhaseConfigEntry: 'rPDU2PhaseConfig', rPDU2OutletSwitchedStatusTable: 'rPDU2OutletSwitchedStatus', rPDU2OutletSwitchedControlTable: 'rPDU2OutletSwitchedControl', rPDU2OutletMeteredStatusTable: 'rPDU2OutletMeteredStatus', rPDU2DeviceStatusTable: 'rPDU2DeviceStatus', rPDU2Ident: 'rPDU2Ident', rPDU2IdentTable: 'rPDU2Ident', upsAdvBattery: 'upsAdvBattery', upsAdvTest: 'upsAdvTest', upsBasicBattery: 'upsBasicBattery', system: 'sys', apc: '' };
function snmpOpts(S, a) {
  const o = { oids: [] };
  const conf = S.router === 'adm-ql01' && files(S)['/home/quentin/.snmp/snmp.conf'] ? files(S)['/home/quentin/.snmp/snmp.conf'] : '';
  const def = k => { const m = conf.match(new RegExp('^' + k + '\\s+(\\S+)', 'm')); return m ? m[1] : undefined; };
  o.v = def('defVersion'); o.u = def('defSecurityName'); o.l = def('defSecurityLevel'); o.A = def('defAuthPassphrase'); o.X = def('defPrivPassphrase'); o.mibs = /mibs\s+\+PowerNet-MIB/.test(conf);
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    if (/^-(v|c|l|u|a|A|x|X|m|M|r|t|O|E|e|n)$/.test(x)) { o[x.slice(1)] = a[++i]; continue; }
    if (/^-O[a-zA-Z]+$/.test(x)) { o.O = x.slice(2); continue; }
    if (/^-v(1|2c|3)$/.test(x)) { o.v = x.slice(2); continue; }
    if (/^-c\S+$/.test(x)) { o.c = x.slice(2); continue; }
    if (x.startsWith('-')) return { err: 'Invalid option: ' + x };
    o.oids.push(x);
  }
  if (o.m === 'ALL' || (o.m && /PowerNet|UPS/.test(o.m))) o.mibs = true;
  o.host = o.oids.shift();
  return o;
}
function snmpSession(S, o, tool) {
  if (!o.host) return { err: 'No hostname specified.' };
  if (!o.v) return { err: tool + ': No securityName specified' };
  const ip = resolve(S, o.host.replace(/^udp:/, '').replace(/:161$/, ''));
  if (!ip) return { err: tool + ': Unknown host (' + o.host + ')' };
  const ag = agent(S.L, ip) || agent(S.L, o.host);
  if (!ag) return { err: 'Timeout: No Response from ' + o.host + '.' };
  if (o.v !== '3') return { err: 'Timeout: No Response from ' + o.host + '.', hint: true };
  if (o.u !== 'nms-aurora') return { err: tool + ': Unknown user name' };
  if (o.l === 'authPriv' && (o.A !== 'Snmp-Oob-Auth-2026' || o.X !== 'Snmp-Oob-Priv-2026')) return { err: tool + ': Authentication failure (incorrect password, community or key)' };
  if (o.l && o.l !== 'authPriv') return { err: tool + ': Unsupported security level (noAuthNoPriv refusé par l\'agent)' };
  return { ag };
}
function oidParse(o, s) {
  let mib = null, rest = s;
  const k = s.indexOf('::'); if (k >= 0) { mib = s.slice(0, k); rest = s.slice(k + 2); }
  const m = rest.match(/^([A-Za-z][\w-]*)(?:\.(.+))?$/);
  if (!m) { if (/^\.?1\.3\.6\.1/.test(s)) return { numeric: s.replace(/^\./, '') }; return { bad: true }; }
  if (!mib && !o.mibs && /^(rPDU2|ups)/.test(m[1])) return { unknownMib: true, name: m[1] };
  return { mib, name: m[1], idx: m[2] === undefined ? null : m[2] };
}
function fmtVar(r, O) {
  const nm = r.mib + '::' + r.name + (r.idx !== '' ? '.' + r.idx : '');
  let v;
  if (r.type === 'STRING') v = 'STRING: ' + (O && O.includes('q') ? r.val : (/\s/.test(r.val) ? '"' + r.val + '"' : r.val));
  else if (r.type === 'Timeticks') { const t = r.val; const h = Math.floor(t / 360000), mi = Math.floor(t % 360000 / 6000), se = (t % 6000 / 100).toFixed(2).padStart(5, '0'); const dd = Math.floor(h / 24); v = 'Timeticks: (' + t + ') ' + (dd ? dd + ' day' + (dd > 1 ? 's' : '') + ', ' : '') + (h % 24) + ':' + String(mi).padStart(2, '0') + ':' + se; }
  else if (r.type === 'OID') v = 'OID: ' + r.val;
  else if (r.enum) v = 'INTEGER: ' + r.enum[r.val - 1] + '(' + r.val + ')';
  else v = (r.type === 'INTEGER' ? 'INTEGER' : r.type) + ': ' + r.val + (r.units ? ' ' + r.units : '');
  if (O && O.includes('q') && O.includes('v')) return v.replace(/^[A-Za-z0-9]+: /, '').replace(/^"|"$/g, '');
  if (O && O.includes('v')) return v;
  if (O && O.includes('q')) return nm + ' ' + v.replace(/^[A-Za-z0-9]+: /, '');
  return nm + ' = ' + v;
}
function findRows(ag, q) {
  if (q.numeric) { const n = q.numeric; if (n.startsWith('1.3.6.1.2.1.33')) return ag.rows.filter(r => r.mib === 'UPS-MIB'); if (n.startsWith('1.3.6.1.4.1.318')) return ag.rows.filter(r => r.mib === 'PowerNet-MIB'); if (n === '1.3.6.1.2.1.1' || n.startsWith('1.3.6.1.2.1.1.')) return ag.rows.filter(r => /SNMPv2|DISMAN/.test(r.mib)); if (n.startsWith('1.3.6.1.2.1') || n === '1.3.6.1') return ag.rows.filter(r => r.mib !== 'PowerNet-MIB'); return []; }
  if (UPS_GROUPS[q.name]) return ag.rows.filter(r => UPS_GROUPS[q.name].includes(r.name));
  if (q.name === 'upsMIB') return ag.rows.filter(r => r.mib === 'UPS-MIB');
  if (q.name in GROUP_PREFIX && q.idx == null) { const p = GROUP_PREFIX[q.name]; return q.name === 'system' ? ag.rows.filter(r => /SNMPv2|DISMAN/.test(r.mib)) : q.name === 'apc' ? ag.rows.filter(r => r.mib === 'PowerNet-MIB') : ag.rows.filter(r => r.name.startsWith(p)); }
  return ag.rows.filter(r => r.name === q.name && (q.idx == null || r.idx === q.idx || (q.idx === '0' && r.idx === '')));
}
CMD.snmpget = (S, a) => {
  const o = snmpOpts(S, a); if (o.err) return ko(o.err + '\nUSAGE: snmpget [OPTIONS] AGENT OID [OID]...');
  const s = snmpSession(S, o, 'snmpget'); if (s.err) return ko(s.err);
  if (!o.oids.length) return ko('snmpget: Missing object name');
  const out = [];
  for (const q0 of o.oids) {
    const q = oidParse(o, q0);
    if (q.bad || q.unknownMib) return ko(q0 + ': Unknown Object Identifier (Sub-id not found: (top) -> ' + (q.name || q0) + ')', 2);
    const known = s.ag.rows.some(r => r.name === q.name) || (q.name in UPS_GROUPS) || (q.name in GROUP_PREFIX);
    if (!known && !q.numeric) return ko(q0 + ': Unknown Object Identifier (Sub-id not found: (top) -> ' + q.name + ')', 2);
    const r = q.idx == null ? null : s.ag.rows.find(x => x.name === q.name && (x.idx === q.idx || (q.idx === '0' && x.idx === '')));
    if (!r) { out.push((q.mib || s.ag.rows.find(x => x.name === q.name)?.mib || 'SNMPv2-SMI') + '::' + q.name + (q.idx != null ? '.' + q.idx : '') + ' = ' + (q.idx == null ? 'No Such Object available on this agent at this OID' : 'No Such Instance currently exists at this OID')); continue; }
    out.push(fmtVar(r, o.O));
  }
  DC.log(S.L, 'snmp', { host: s.ag.name, kind: s.ag.kind, oids: o.oids.map(x => oidParse(o, x).name) });
  return ok(out.join('\n'));
};
CMD.snmpwalk = CMD.snmpbulkwalk = (S, a) => {
  const o = snmpOpts(S, a); if (o.err) return ko(o.err + '\nUSAGE: snmpwalk [OPTIONS] AGENT [OID]');
  const s = snmpSession(S, o, 'snmpwalk'); if (s.err) return ko(s.err);
  const q = o.oids.length ? oidParse(o, o.oids[0]) : { numeric: '1.3.6.1.2.1' };
  if (q.bad || q.unknownMib) return ko(o.oids[0] + ': Unknown Object Identifier (Sub-id not found: (top) -> ' + (q.name || o.oids[0]) + ')', 2);
  const rows = findRows(s.ag, q);
  DC.log(S.L, 'snmp', { host: s.ag.name, kind: s.ag.kind, oids: [q.name || q.numeric], walk: true });
  if (!rows.length) return ok((q.mib || 'PowerNet-MIB') + '::' + (q.name || q.numeric) + ' = No Such Object available on this agent at this OID');
  return ok(rows.map(r => fmtVar(r, o.O)).join('\n'));
};
CMD.snmpset = (S, a) => {
  const o = snmpOpts(S, a); if (o.err) return ko(o.err + '\nUSAGE: snmpset [OPTIONS] AGENT OID TYPE VALUE [OID TYPE VALUE]...');
  const s = snmpSession(S, o, 'snmpset'); if (s.err) return ko(s.err);
  if (!o.oids.length || o.oids.length % 3) return ko('snmpset: Missing type/value for variable');
  const L = S.L; const plan = [];
  for (let k = 0; k < o.oids.length; k += 3) {
    const [q0, ty, val] = o.oids.slice(k, k + 3);
    const q = oidParse(o, q0); if (q.bad || q.unknownMib) return ko(q0 + ': Unknown Object Identifier (Sub-id not found: (top) -> ' + (q.name || q0) + ')', 2);
    const r = s.ag.rows.find(x => x.name === q.name && (x.idx === q.idx || (q.idx === '0' && x.idx === '')));
    if (!r) return ko('Error in packet.\nReason: notWritable (That object does not support modification)\nFailed object: ' + (q.mib || 'PowerNet-MIB') + '::' + q.name + (q.idx != null ? '.' + q.idx : ''));
    if (!'iusxtaoq='.includes(ty) || ty.length !== 1) return ko(q0 + ': Bad variable type ("' + ty + '")');
    const fo = r.mib + '::' + r.name + '.' + r.idx;
    if (!r.rw) return ko('Error in packet.\nReason: notWritable (That object does not support modification)\nFailed object: ' + fo);
    if (r.type === 'INTEGER' && ty !== 'i') return ko('Error in packet.\nReason: wrongType (The set datatype does not match the data type the agent expects)\nFailed object: ' + fo);
    let n = Number(val); if (!Number.isFinite(n) && r.enum) n = r.enum.indexOf(val) + 1;
    if (!Number.isInteger(n) || n < 1 && r.rw !== 'low') return ko(q0 + ': Bad value notation (' + val + ')');
    plan.push({ r, n, fo });
  }
  // validation globale (inconsistentValue) puis application
  const P = s.ag.kind === 'pdu' ? L.pdu[s.ag.name] : null; const U = s.ag.kind === 'ups' ? L.ups[s.ag.name] : null;
  const near = P ? P.near.slice() : null, over = P ? P.over.slice() : null;
  for (const p of plan) {
    if (p.r.rw === 'near') near[p.r.ph] = p.n; if (p.r.rw === 'over') over[p.r.ph] = p.n;
    if (p.r.rw === 'outlet' && ![1, 2, 3, 5, 6, 7, 8].includes(p.n)) return ko('Error in packet.\nReason: wrongValue (The set value is illegal or unsupported in some way)\nFailed object: ' + p.fo);
    if (p.r.rw === 'lowbatt' && (p.n < 1 || p.n > 30)) return ko('Error in packet.\nReason: wrongValue (The set value is illegal or unsupported in some way)\nFailed object: ' + p.fo);
    if ((p.r.rw === 'near' || p.r.rw === 'over') && (p.n < 1 || p.n > 16)) return ko('Error in packet.\nReason: wrongValue (The set value is illegal or unsupported in some way)\nFailed object: ' + p.fo);
    if (p.r.rw === 'test' && p.n !== 2) return ko('Error in packet.\nReason: wrongValue (The set value is illegal or unsupported in some way)\nFailed object: ' + p.fo);
  }
  if (P) for (let i = 0; i < near.length; i++) if (near[i] > over[i]) return ko('Error in packet.\nReason: inconsistentValue (The set value is illegal or unsupported in some way)\nFailed object: ' + plan[0].fo);
  const out = [];
  for (const p of plan) {
    if (p.r.rw === 'near') P.near[p.r.ph] = p.n; else if (p.r.rw === 'over') P.over[p.r.ph] = p.n;
    else if (p.r.rw === 'outlet') { if ([1, 5].includes(p.n)) DC.outletSet(L, s.ag.name, p.r.n, true); else if ([2, 6].includes(p.n)) DC.outletSet(L, s.ag.name, p.r.n, false); else if ([3, 7].includes(p.n)) { DC.outletSet(L, s.ag.name, p.r.n, false); DC.outletSet(L, s.ag.name, p.r.n, true); } }
    else if (p.r.rw === 'lowbatt') U.lowRt = p.n * 60;
    else if (p.r.rw === 'test') nutTest(L, s.ag.name, 'quick');
    out.push(fmtVar(Object.assign({}, p.r, { val: p.n, idx: p.r.idx }), o.O));
    DC.log(L, 'snmpset', { host: s.ag.name, name: p.r.name, idx: p.r.idx, val: p.n });
  }
  return ok(out.join('\n'));
};
CMD.snmptranslate = (S, a) => {
  const nm = a.filter(x => !x.startsWith('-'))[0]; if (!nm) return ko('USAGE: snmptranslate [OPTIONS] OID [OID]...');
  const n = nm.replace(/^.*::/, '');
  const D = { rPDU2PhaseStatusCurrent: ['.1.3.6.1.4.1.318.1.1.26.6.3.1.5', 'Indicates the current draw of the Rack PDU phase being queried in tenths of Amps.'], rPDU2PhaseConfigNearOverloadCurrentThreshold: ['.1.3.6.1.4.1.318.1.1.26.6.1.1.6', 'A threshold that indicates the power consumption of the load is nearing an overload condition, in Amps.'], rPDU2PhaseConfigOverloadCurrentThreshold: ['.1.3.6.1.4.1.318.1.1.26.6.1.1.7', 'A threshold that indicates the power consumption of the load has entered an overload condition, in Amps.'], rPDU2OutletSwitchedControlCommand: ['.1.3.6.1.4.1.318.1.1.26.9.2.4.1.5', 'Getting this variable will return the outlet state. Setting this variable to immediateOn (1) / immediateOff (2) / immediateReboot (3) acts on the outlet immediately.'], upsEstimatedMinutesRemaining: ['.1.3.6.1.2.1.33.1.2.3', 'An estimate of the time to battery charge depletion under the present load conditions.'], upsOutputSource: ['.1.3.6.1.2.1.33.1.4.1', 'The present source of output power: other(1), none(2), normal(3), bypass(4), battery(5), booster(6), reducer(7).'], upsConfigLowBattTime: ['.1.3.6.1.2.1.33.1.9.7', 'The value of upsEstimatedMinutesRemaining at which a lowBattery condition is declared.'] };
  if (!D[n]) return ko(nm + ': Unknown Object Identifier (Sub-id not found: (top) -> ' + n + ')', 2);
  return ok(a.includes('-Td') ? (/^ups[A-Z]/.test(n) && !/^upsAdv/.test(n) ? 'UPS-MIB::' : 'PowerNet-MIB::') + n + '\n' + D[n][0] + '\nDESCRIPTION\t"' + D[n][1] + '"' : D[n][0]);
};

// ===================================================================== NUT : upsc, upscmd, upsrw
CMD.upsc = (S, a) => {
  if (!a.length) return ko('Network UPS Tools upsc 2.8.3\n\nusage: upsc -l | -L [<hostname>[:port]]\n       upsc <ups> [<variable>]\n       upsc -c <ups>\n\nDemo program to display UPS variables.');
  if (a[0] === '-l' || a[0] === '-L') { const h = a[1] || 'localhost'; if (!['localhost', '127.0.0.1', 'adm-ql01'].includes(h)) return ko('Error: Connection failure: Connection refused'); return ok(a[0] === '-L' ? Object.values(S.L.ups).map(U => U.name + ': Galaxy VS 40 kW, voie ' + U.side).join('\n') : Object.keys(S.L.ups).join('\n')); }
  if (a[0] === '-c') return ok('quentin@127.0.0.1');
  const [nm, host] = a[0].split('@');
  if (host && !['localhost', '127.0.0.1', 'adm-ql01'].includes(host)) return ko('Error: Connection failure: Connection refused');
  if (!S.L.ups[nm]) return ko('Error: Unknown UPS');
  const v = nutVars(S.L, nm); DC.log(S.L, 'upsc', { ups: nm, var: a[1] || '' });
  if (a[1]) return v[a[1]] !== undefined ? ok(v[a[1]]) : ko('Error: Variable not supported by UPS');
  return ok('Init SSL without certificate database\n' + Object.keys(v).sort().map(k => k + ': ' + v[k]).join('\n'));
};
const INSTCMDS = { 'beeper.disable': 'Disable the UPS beeper', 'beeper.enable': 'Enable the UPS beeper', 'beeper.mute': 'Temporarily mute the UPS beeper', 'bypass.start': 'Put the UPS in bypass mode', 'bypass.stop': 'Take the UPS out of bypass mode', 'calibrate.start': 'Start runtime calibration', 'calibrate.stop': 'Stop runtime calibration', 'load.off': 'Turn off the load immediately', 'load.on': 'Turn on the load immediately', 'shutdown.return': 'Turn off the load and return when power is back', 'test.battery.start.deep': 'Start a deep battery test', 'test.battery.start.quick': 'Start a quick battery test', 'test.battery.stop': 'Stop the battery test', 'test.panel.start': 'Start testing the UPS panel' };
const RWVARS = { 'battery.runtime.low': ['Remaining battery runtime when UPS switches to LB (seconds)', 'STRING', 10], 'ups.delay.shutdown': ['Interval to wait after shutdown with delay command (seconds)', 'STRING', 10], 'ups.delay.start': ['Interval to wait before (re)starting the load (seconds)', 'STRING', 10], 'ups.id': ['UPS system identifier', 'STRING', 8] };
function nutArgs(a) { const o = { rest: [] }; for (let i = 0; i < a.length; i++) { if (a[i] === '-u') o.u = a[++i]; else if (a[i] === '-p') o.p = a[++i]; else if (a[i] === '-s') o.s = a[++i]; else if (a[i] === '-l') o.l = true; else if (a[i] === '-w') o.w = true; else if (a[i] === '-t') o.t = a[++i]; else o.rest.push(a[i]); } return o; }
CMD.upscmd = (S, a) => {
  const o = nutArgs(a);
  if (o.l) { const u = o.rest[0]; if (!u) return ko('Error: Unknown UPS'); if (!S.L.ups[u.split('@')[0]]) return ko('Error: Unknown UPS'); return ok('Instant commands supported on UPS [' + u.split('@')[0] + ']:\n\n' + Object.entries(INSTCMDS).map(([k, v]) => k + ' - ' + v).join('\n')); }
  if (o.rest.length < 2) return ko('Network UPS Tools upscmd 2.8.3\n\nusage: upscmd [-h]\n       upscmd [-l <ups>]\n       upscmd [-u <username>] [-p <password>] [-w] [-t <timeout>] <ups> <command> [<value>]');
  if (!o.u) { S.pend = { kind: 'nut-user', tool: 'upscmd', args: o }; return { ask: 'Username (' + S.user + '): ', code: 0 }; }
  if (!o.p) { S.pend = { kind: 'nut-pw', tool: 'upscmd', args: o, user: o.u }; return { ask: 'Password: ', secret: true, code: 0 }; }
  return nutAuthRun(S, 'upscmd', o, o.u, o.p);
};
CMD.upsrw = (S, a) => {
  const o = nutArgs(a);
  if (!o.s) {
    const u = o.rest[0]; if (!u) return ko('Network UPS Tools upsrw 2.8.3\n\nusage: upsrw [-h]\n       upsrw [-s <variable>] [-u <username>] [-p <password>] [-w] [-t <timeout>] <ups>');
    if (!S.L.ups[u.split('@')[0]]) return ko('Error: Unknown UPS');
    const v = nutVars(S.L, u.split('@')[0]);
    return ok(Object.entries(RWVARS).map(([k, [d, ty, len]]) => '[' + k + ']\n' + d + '\nType: ' + ty + '\nMaximum length: ' + len + '\nValue: ' + (k === 'ups.id' ? u.split('@')[0] : v[k]) + '\n').join('\n'));
  }
  if (!o.rest[0]) return ko('Error: Unknown UPS');
  if (!o.u) { S.pend = { kind: 'nut-user', tool: 'upsrw', args: o }; return { ask: 'Username (' + S.user + '): ', code: 0 }; }
  if (!o.p) { S.pend = { kind: 'nut-pw', tool: 'upsrw', args: o, user: o.u }; return { ask: 'Password: ', secret: true, code: 0 }; }
  return nutAuthRun(S, 'upsrw', o, o.u, o.p);
};
function nutAuthRun(S, tool, o, user, pw) {
  const L = S.L; const u = (o.rest[0] || '').split('@')[0];
  if (!L.ups[u]) return ko('Error: Unknown UPS');
  if (user !== 'upsadmin' || pw !== 'Ups-Aurora-2026') return ko('Unexpected response from upsd: ERR ACCESS-DENIED');
  const U = L.ups[u];
  if (tool === 'upsrw') {
    const [k, v] = o.s.split('='); if (!RWVARS[k]) return ko('Unexpected response from upsd: ERR VAR-NOT-SUPPORTED');
    if (v === undefined || !/^\d+$/.test(v)) return ko('Unexpected response from upsd: ERR INVALID-VALUE');
    if (k === 'battery.runtime.low') { if (+v < 60 || +v > 1800) return ko('Unexpected response from upsd: ERR INVALID-VALUE'); U.lowRt = +v; }
    DC.log(L, 'upsrw', { ups: u, k, v: +v });
    return ok('OK');
  }
  const cmd = o.rest[1]; if (!INSTCMDS[cmd]) return ko('Unexpected response from upsd: ERR CMD-NOT-SUPPORTED');
  const mains = DC.mainsLive(L);
  switch (cmd) {
    case 'test.battery.start.quick': if (U.mode !== 'online') return ko('Unexpected response from upsd: ERR INSTCMD-FAILED'); nutTest(L, u, 'quick'); break;
    case 'test.battery.start.deep': case 'calibrate.start': if (U.mode !== 'online') return ko('Unexpected response from upsd: ERR INSTCMD-FAILED'); nutTest(L, u, 'deep'); break;
    case 'test.battery.stop': case 'calibrate.stop': if (U.test === 'In progress') U.test = 'Aborted'; break;
    case 'beeper.mute': case 'beeper.disable': U.beeper = 'disabled'; break;
    case 'beeper.enable': U.beeper = 'enabled'; break;
    case 'bypass.start': if (!mains) return ko('Unexpected response from upsd: ERR INSTCMD-FAILED'); U.mode = 'bypass'; break;
    case 'bypass.stop': if (U.mode !== 'bypass') return ko('Unexpected response from upsd: ERR INSTCMD-FAILED'); U.mode = 'online'; U.charge = Math.min(U.charge, 100); break;
    case 'load.off': case 'shutdown.return': U.mode = 'off'; break;
    case 'load.on': U.mode = 'online'; break;
    default: break;
  }
  DC.log(L, 'upscmd', { ups: u, cmd });
  return ok('OK');
}

// ===================================================================== apcupsd (onduleur du stade)
CMD.apcaccess = (S, a) => {
  let host = 'localhost', pat = null, units = true, cmd = 'status';
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '-h') host = a[++i]; else if (a[i] === '-p') pat = a[++i]; else if (a[i] === '-u') units = false; else if (a[i] === '-f') i++;
    else if (a[i] === 'status' || a[i] === 'events') cmd = a[i]; else host = a[i];
  }
  const [h, port] = host.split(':');
  if (!['srv-lt01', '10.30.10.5', 'srv-lt01.aurora.local'].includes(h) || (port && port !== '3551')) return ko('Error contacting host ' + h + ' port ' + (port || 3551) + ': Connection refused');
  const U = S.L.stadeUps; const now = new Date(S.L.now * 1000);
  const off = isSummer(S.L.now) ? 2 : 1; const ts = d => { const x = new Date(+d + off * 3600000); return x.toISOString().slice(0, 10) + ' ' + x.toISOString().slice(11, 19) + ' +0' + off + '00  '; };
  const rows = [['APC', '001,036,0874'], ['DATE', ts(now)], ['HOSTNAME', 'srv-lt01'], ['VERSION', '3.14.14 (31 May 2016) debian'], ['UPSNAME', 'ups-stade'], ['CABLE', 'USB Cable'], ['DRIVER', 'USB UPS Driver'], ['UPSMODE', 'Stand Alone'], ['STARTTIME', ts(new Date(now - 13 * 86400000))], ['MODEL', 'Smart-UPS SRT 3000'], ['STATUS', U.status + ' '], ['LINEV', U.linev.toFixed(1) + ' Volts'], ['LOADPCT', U.load.toFixed(1) + ' Percent'], ['BCHARGE', U.charge.toFixed(1) + ' Percent'], ['TIMELEFT', U.timeleft.toFixed(1) + ' Minutes'], ['MBATTCHG', '5 Percent'], ['MINTIMEL', '3 Minutes'], ['MAXTIME', '0 Seconds'], ['OUTPUTV', '230.0 Volts'], ['SENSE', 'High'], ['DWAKE', '-1 Seconds'], ['DSHUTD', '90 Seconds'], ['LOTRANS', '160.0 Volts'], ['HITRANS', '280.0 Volts'], ['ITEMP', '27.5 C'], ['ALARMDEL', '30 Seconds'], ['BATTV', '109.2 Volts'], ['LINEFREQ', '50.0 Hz'], ['LASTXFER', 'Automatic or explicit self test'], ['NUMXFERS', '1'], ['TONBATT', '0 Seconds'], ['CUMONBATT', '8 Seconds'], ['SELFTEST', U.selftest], ['STESTI', '14 days'], ['STATFLAG', '0x05000008'], ['MANDATE', '2022-03-14'], ['SERIALNO', 'AS2211' + (DC.hash('stade') % 1e6)], ['BATTDATE', U.battdate], ['NOMOUTV', '230 Volts'], ['NOMBATTV', '96.0 Volts'], ['NOMPOWER', '2700 Watts'], ['FIRMWARE', 'UPS 15.5 (ID1003)'], ['END APC', ts(now)]];
  DC.log(S.L, 'apcaccess', { host: h, pat });
  if (cmd === 'events') return ok('Thu Dec 31 03:00:12 CET 2026  Self Test switch to battery.\nThu Dec 31 03:00:20 CET 2026  Self Test completed.');
  if (pat) { const r = rows.find(x => x[0] === pat.toUpperCase()); return r ? ok(units ? r[1].trim() : r[1].trim().split(' ')[0]) : { code: 1 }; }
  return ok(rows.map(([k, v]) => k.padEnd(9) + ': ' + (units ? v : v.split(' ')[0])).join('\n'));
};

// ===================================================================== complétion, coloration, onglets
const IPMI_SUB = { '': ['chassis', 'power', 'sdr', 'sensor', 'sel', 'lan', 'user', 'channel', 'mc', 'fru', 'dcmi', 'sol', 'session'], chassis: ['status', 'power', 'identify', 'policy', 'bootdev'], power: ['status', 'on', 'off', 'soft', 'cycle', 'reset'], sdr: ['list', 'elist', 'type', 'info'], sensor: ['list', 'get', 'thresh'], sel: ['info', 'list', 'elist', 'save', 'clear'], lan: ['print', 'set'], user: ['list', 'summary', 'set', 'enable', 'disable', 'priv', 'test'], channel: ['info', 'getaccess', 'setaccess'], mc: ['info', 'reset'], dcmi: ['power'], sol: ['activate', 'deactivate', 'info'], policy: ['list', 'always-on', 'previous', 'always-off'], set: ['name', 'password', '1'], type: ['Temperature', 'Fan', 'Current', 'Voltage'] };
const LANSET = ['ipsrc', 'ipaddr', 'netmask', 'defgw', 'access', 'cipher_privs', 'vlan'];
function complete(S, line) {
  if (S.mode === 'sol' || S.pend) return null;
  const m = line.match(/(\S*)$/); const part = m ? m[1] : ''; const before = line.slice(0, line.length - part.length);
  const words = before.trim().split(/\s+/).filter(Boolean); const cmd = words[0];
  let cands = [];
  if (!words.length || /[|;&]\s*$/.test(before)) cands = PATHS.filter(c => (!ADM_ONLY.has(c) || S.router === 'adm-ql01') && (!PVE_ONLY.has(c) || S.router === 'pve04'));
  else if (cmd === 'ipmitool') {
    const prev = words[words.length - 1];
    if (prev === '-I') cands = ['lanplus', 'lan', 'open'];
    else if (prev === '-H') cands = Object.values(S.L.dev).filter(d => d.bmc && d.bmc.ip !== '0.0.0.0').map(d => d.name + '-bmc').concat(['pve04-bmc']);
    else if (prev === '-U') cands = ['quentin', 'root', 'supervision'];
    else if (prev === '-L') cands = ['ADMINISTRATOR', 'OPERATOR', 'USER'];
    else {
      const sub = words.filter(w => !w.startsWith('-') && !/^(lanplus|lan|open)$/.test(w) && !/-bmc$|^\d+\.\d+/.test(w) && !['quentin', 'root', 'supervision', 'ADMINISTRATOR', 'OPERATOR', 'USER'].includes(w) && w !== S.env.IPMI_PASSWORD).slice(1);
      if (!sub.length) cands = IPMI_SUB[''].concat(['-I', '-H', '-U', '-E', '-P', '-L', '-C']);
      else if (sub[0] === 'lan' && sub[1] === 'set' && sub.length === 3) cands = LANSET;
      else cands = IPMI_SUB[sub[sub.length - 1]] || (sub[0] === 'chassis' && sub[1] === 'policy' ? IPMI_SUB.policy : []);
    }
  } else if (/^snmp/.test(cmd)) {
    if (words.length === 1 || words[words.length - 1].startsWith('-') === false && words.length === 1) cands = Object.keys(S.L.pdu).concat(Object.keys(S.L.ups));
    else cands = ['rPDU2PhaseStatusCurrent', 'rPDU2PhaseStatusLoadState', 'rPDU2PhaseStatusTable', 'rPDU2PhaseConfigNearOverloadCurrentThreshold', 'rPDU2PhaseConfigOverloadCurrentThreshold', 'rPDU2PhaseConfigTable', 'rPDU2OutletSwitchedStatusName', 'rPDU2OutletSwitchedStatusState', 'rPDU2OutletSwitchedControlCommand', 'rPDU2OutletMeteredStatusPower', 'rPDU2DeviceStatusPower', 'upsBattery', 'upsOutput', 'upsInput', 'upsIdent', 'upsOutputSource', 'upsEstimatedMinutesRemaining', 'upsConfigLowBattTime', 'upsAdvBatteryReplaceIndicator', 'upsAdvTestDiagnosticsResults', 'upsBasicBatteryLastReplaceDate', 'system'].concat(Object.keys(S.L.pdu), Object.keys(S.L.ups));
  } else if (cmd === 'upsc' || cmd === 'upsrw') cands = Object.keys(S.L.ups).concat(Object.keys(nutVars(S.L, 'ups-a')));
  else if (cmd === 'upscmd') cands = Object.keys(S.L.ups).concat(Object.keys(INSTCMDS), ['-u', '-p', '-l', 'upsadmin']);
  else if (cmd === 'apcaccess') cands = ['status', '-h', 'srv-lt01', 'srv-lt01:3551', '-p', 'TIMELEFT', 'BCHARGE', 'LOADPCT', 'BATTDATE', 'SELFTEST'];
  else if (cmd === 'curl') {
    if (/^https?:/.test(part)) {
      const mm = part.match(/^(https:\/\/[^/]+)(\/.*)?$/); const hostp = mm ? mm[1] : part;
      const paths = ['/redfish/v1/', '/redfish/v1/Systems', '/redfish/v1/Systems/System.Embedded.1', '/redfish/v1/Systems/1', '/redfish/v1/Chassis/System.Embedded.1/Power', '/redfish/v1/Chassis/System.Embedded.1/Thermal', '/redfish/v1/Chassis/1/Power', '/redfish/v1/Chassis/1/Thermal', '/redfish/v1/Chassis/System.Embedded.1/PowerSubsystem/PowerSupplies', '/redfish/v1/Managers/iDRAC.Embedded.1/LogServices/Sel/Entries', '/redfish/v1/SessionService/Sessions'];
      cands = paths.map(p => hostp + p);
    } else cands = ['-s', '-k', '-u', '-H', '-X', '-d', '-i', '--json', '--cacert'].concat(Object.values(S.L.dev).filter(d => d.bmc && d.bmc.ip !== '0.0.0.0').map(d => 'https://' + d.name + '-bmc/redfish/v1/'));
  } else if (cmd === 'modprobe') cands = ['ipmi_devintf', 'ipmi_si', 'ipmi_msghandler'];
  else if (cmd === 'man') cands = ['ipmitool', 'curl', 'jq', 'snmpwalk', 'snmpget', 'snmpset', 'upsc', 'upscmd', 'upsrw', 'apcaccess'];
  else if (cmd === 'ping' || cmd === 'getent') cands = Object.values(S.L.dev).filter(d => d.bmc && d.bmc.ip !== '0.0.0.0').map(d => d.name + '-bmc').concat(Object.keys(S.L.pdu), Object.keys(S.L.ups), ['hosts']);
  else {
    const dir = part.includes('/') ? part.slice(0, part.lastIndexOf('/') + 1) : '';
    const base = abs(S, dir || '.');
    const all = [...Object.keys(files(S)), ...dirs(S), ...devFiles(S)].filter(p => p.startsWith(base === '/' ? '/' : base + '/') && p !== base).map(p => p.slice(base === '/' ? 1 : base.length + 1).split('/')[0]);
    cands = [...new Set(all)].map(n => dir + n);
  }
  const matching = [...new Set(cands)].filter(c => c.startsWith(part)).sort();
  if (!matching.length) return null;
  let prefix = matching[0]; while (!matching.every(c => c.startsWith(prefix))) prefix = prefix.slice(0, -1);
  if (prefix === part && matching.length > 1) return null;
  return before + prefix + (matching.length === 1 && !prefix.endsWith('/') ? ' ' : '');
}
function classify(line) {
  if (/^(Error|ERROR|Unable|Could not|Invalid|-bash:|curl: \(|jq: error|jq: parse|Timeout: No Response|Unexpected response from upsd|Error in packet|Reason: |Failed object|modprobe: (ERROR|FATAL)|.*: Unknown (host|user name|Object Identifier)|Address lookup|Insufficient privilege|Passwords do not match|Set Session Privilege)/.test(line)) return 'err';
  if (/"Health": ?"(Critical|Warning)"|"State": ?"UnavailableOffline"|LossOfInput|Redundancy Lost|AC lost|\|\s*(cr|nc)\s*\||ups\.status: .*(RB|BYPASS|OB|OFF)|ups\.test\.result: Failed|overload\(4\)|nearOverload\(3\)|batteryNeedsReplacing|bypass\(4\)|battery\(5\)|PERTE|100% packet loss|Failure: password/.test(line)) return 'err';
  if (/^(OK|Success)$|successful|Chassis Power is on|Chassis Power Control:|"Health": ?"OK"|^HTTP\/1\.1 20[014]|Fully Redundant|ups\.status: OL$|ups\.status: OL CHRG|ups\.test\.result: Ok|normal\(3\)|immediateOn\(1\)|\bon\(2\)|0% packet loss|\[SOL Session operational/.test(line)) return 'okk';
  if (/^(Setting |Set |Clearing SEL|Locating sensor)/.test(line)) return 'chg';
  if (/^\[[a-z.]+\]$|^Instant commands|^#|^PING |^---/.test(line)) return 'sys';
  return null;
}
function tabInfo(L, name) {
  if (name === 'pve04') { const d = L.dev.pve04; const b = d && d.bmc; return { ok: !!(b && b.src === 'static' && b.ip === '10.98.0.24'), label: b && b.src === 'static' ? 'BMC ' + b.ip : 'BMC non configuré' }; }
  const c = DC.compute(L); const bad = Object.values(c.ups).some(u => !u.out) || Object.values(L.ups).some(u => u.mode !== 'online');
  return { ok: !bad, label: 'Debian 13 · VLAN 98' };
}

function drawTopo(svg, lab, L, sel) {
  svg.innerHTML = DC.plan(L, { sel, nodes: Object.keys((lab && lab.routers) || {}) });
}
const legend = '<span class="dcx-lg up">voie sous tension</span><span class="dcx-lg warn">phase &gt; 80 % alloué</span><span class="dcx-lg over">phase &gt; 100 % (au-delà de la règle des 80 %)</span><span class="dcx-lg hot">point chaud &gt; 27 °C</span><span class="dcx-lg down">voie perdue</span><span class="dcx-lg open">U sans obturateur</span>';

// ===================================================================== adaptateur ENGINE
G.ENGINE = {
  createLab: DC.createLab, snapshot: DC.snapshot, restore: DC.restore, api: DC.api,
  session, prompt, exec: (S, line) => { const r = exec(S, line); if (String(line).trim() && !S.pend && S.mode !== 'sol') { const R = S.L.R[S.router] || (S.L.R[S.router] = { out: [] }); R.hist = R.hist || []; R.hist.push(String(line)); if (R.hist.length > 300) R.hist.shift(); } return r; },
  complete, help: (S, line) => '', noHelpKey: true, classify, tabInfo, drawTopo, legend,
  consoles: L => (DC.consoles ? DC.consoles(L) : []),
};
DC.exec = exec; DC.session = session;
})(typeof window !== 'undefined' ? window : globalThis);

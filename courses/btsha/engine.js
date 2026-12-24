/* Uptime · Tolérer la panne et répartir la charge (BTS SIO SISR) — interpréteur des terminaux et adaptateur G.ENGINE.
   Copie réduite de l'interpréteur du cours « ha » : bash (guillemets, tubes, redirections, heredocs, &&, ||, ;),
   commandes de fichiers, systemd, ip, ss, curl, HAProxy et son socket, keepalived, tcpdump, ssh et scp.
   Les commandes de Proxmox VE, de MariaDB et d'administration à distance sont ajoutées par engine-outils.js.
   Une ligne « (aide) » explique en français les messages d'erreur, qui restent ceux des vrais outils. */
(function (G) {
'use strict';
const HA = G.BHA;
if (!HA) throw new Error('btsha : sim.js doit être chargé avant engine.js');
const D = S => S.L.H[S.hn];
const lc = HA.lc, pad = HA.pad;

/* ====================================================================== sessions */
function session(L, name) {
  L.R[name] = L.R[name] || { out: [] };
  return { L, hn: name, cwd: '/root', code: 0, hd: null, sql: null, noHelpKey: true };
}
function prompt(S) {
  if (S.hd) return '> ';
  if (S.sql) return S.sql.buf ? '    -> ' : `MariaDB [${S.sql.db || '(none)'}]> `;
  const cwd = S.cwd === '/root' ? '~' : S.cwd.startsWith('/root/') ? '~' + S.cwd.slice(5) : S.cwd;
  return `root@${S.hn}:${cwd}# `;
}

/* ====================================================================== analyse de la ligne (bash) */
const vars = (s, S) => s.replace(/\$\{?(HOME|USER|HOSTNAME|PWD|\?)\}?/g, (m, k) => k === 'HOME' ? '/root' : k === 'USER' ? 'root' : k === 'HOSTNAME' ? S.hn : k === 'PWD' ? S.cwd : String(S.code || 0));
function lex(line, S) {
  const t = []; let i = 0, cur = null;
  const push = () => { if (cur !== null) { t.push({ w: cur }); cur = null; } };
  const OPS = ['2>&1', '2>>', '&&', '||', '>>', '<<', '2>', '|', ';', '>', '<', '&'];
  while (i < line.length) {
    const c = line[i];
    if (c === ' ' || c === '\t') { push(); i++; continue; }
    if (c === "'") { const j = line.indexOf("'", i + 1); if (j < 0) return { err: "unexpected EOF while looking for matching `''" }; cur = (cur || '') + line.slice(i + 1, j); i = j + 1; continue; }
    if (c === '"') { let j = i + 1, s = ''; while (j < line.length && line[j] !== '"') { if (line[j] === '\\' && j + 1 < line.length && '"\\$`'.includes(line[j + 1])) { s += line[j + 1]; j += 2; } else s += line[j++]; } if (j >= line.length) return { err: 'unexpected EOF while looking for matching `"\'' }; cur = (cur || '') + vars(s, S); i = j + 1; continue; }
    if (c === '\\' && i + 1 < line.length) { cur = (cur || '') + line[i + 1]; i += 2; continue; }
    if (c === '#' && cur === null) break;
    if (c === '$' && line[i + 1] === '(') { const j = line.indexOf(')', i); if (j > 0) { const sub = line.slice(i + 2, j); const r = runLine(S, sub, true); cur = (cur || '') + (r.out || '').replace(/\n+$/, '').replace(/\n/g, ' '); i = j + 1; continue; } }
    const op = OPS.find(o => line.startsWith(o, i) && (o[0] !== '2' || cur === null));
    if (op) { push(); t.push({ op }); i += op.length; continue; }
    if (c === '$') { const m = line.slice(i).match(/^\$\{?(\w+|\?)\}?/); if (m) { cur = (cur || '') + vars(m[0], S); i += m[0].length; continue; } }
    if (c === '~' && cur === null && (line[i + 1] === undefined || line[i + 1] === '/' || line[i + 1] === ' ')) { cur = '/root'; i++; continue; }
    cur = (cur || '') + c; i++;
  }
  push(); return { t };
}
function parseLine(line, S) {
  const lx = lex(line, S); if (lx.err) return { err: lx.err };
  const seq = []; let pipe = [], cmd = { argv: [], redir: [] }, heredoc = null;
  const endCmd = () => { if (cmd.argv.length || cmd.redir.length) pipe.push(cmd); cmd = { argv: [], redir: [] }; };
  const toks = lx.t;
  for (let k = 0; k < toks.length; k++) {
    const x = toks[k];
    if (x.op === '|') { if (!cmd.argv.length) return { err: "syntax error near unexpected token `|'" }; endCmd(); continue; }
    if (x.op === '&&' || x.op === '||' || x.op === ';' || x.op === '&') { endCmd(); if (!pipe.length) return { err: `syntax error near unexpected token \`${x.op}'` }; seq.push({ pipe, conn: x.op === '&' ? ';' : x.op }); pipe = []; continue; }
    if (x.op === '<<') { const nx = toks[++k]; if (!nx || nx.op) return { err: "syntax error near unexpected token `newline'" }; heredoc = nx.w; cmd.hd = true; continue; }
    if (x.op === '2>&1') { cmd.redir.push({ op: '2>&1' }); continue; }
    if (x.op) { const nx = toks[++k]; if (!nx || nx.op) return { err: "syntax error near unexpected token `newline'" }; cmd.redir.push({ op: x.op, target: nx.w }); continue; }
    cmd.argv.push(x.w);
  }
  endCmd(); if (pipe.length) seq.push({ pipe, conn: null });
  return { seq, heredoc };
}

/* ====================================================================== système de fichiers */
const BASE_DIRS = ['/', '/etc', '/root', '/tmp', '/var', '/var/log', '/var/lib', '/run', '/usr', '/usr/bin', '/usr/sbin', '/usr/local', '/usr/local/sbin', '/home', '/opt', '/srv', '/etc/ssl', '/etc/ssl/private', '/etc/ssl/certs', '/etc/sysctl.d', '/etc/systemd', '/etc/systemd/system', '/etc/default'];
const ROLE_DIRS = { lb: ['/etc/haproxy', '/etc/haproxy/errors', '/etc/haproxy/certs', '/etc/keepalived', '/run/haproxy', '/root/modeles'], app: ['/etc/nginx', '/etc/nginx/sites-available', '/etc/nginx/sites-enabled', '/etc/materiel', '/var/log/nginx', '/opt/materiel'], db: ['/etc/mysql', '/etc/mysql/mariadb.conf.d', '/var/lib/mysql'], pve: ['/etc/network', '/etc/pve', '/var/lib/vz'], mon: [], adm: [] };
function abs(S, p) {
  if (!p) return S.cwd; if (p === '~') p = '/root'; else if (p.startsWith('~/')) p = '/root' + p.slice(1);
  const parts = (p.startsWith('/') ? p : S.cwd + '/' + p).split('/'), out = [];
  for (const x of parts) { if (!x || x === '.') continue; if (x === '..') out.pop(); else out.push(x); }
  return '/' + out.join('/');
}
function dirsOf(h) { const s = new Set(BASE_DIRS.concat(ROLE_DIRS[h.role] || [])); for (const p of Object.keys(h.files)) { let d = p.slice(0, p.lastIndexOf('/')); while (d) { s.add(d); d = d.slice(0, d.lastIndexOf('/')); } } (h.dirs || []).forEach(d => s.add(d)); return s; }
const isDir = (h, p) => dirsOf(h).has(p);
// fichiers « virtuels » générés depuis l'état
function virt(S, p) {
  const L = S.L, h = D(S);
  if (p === '/var/log/nginx/access.log' && h.role === 'app') return h.hits.map(x => `${x[1]} - - [${HA.nginxDate(L, x[0] - L.t)}] "${x[2]} ${x[3]} HTTP/1.1" ${x[4]} ${x[5]} "-" "${x[6]}"`).join('\n') + (h.hits.length ? '\n' : '');
  if (p === '/proc/net/bonding/bond0' && h.role === 'pve') return HA.bondText(L, S.hn);
  if (p === '/root/suivi.log' && h.role === 'adm') return HA.suiviText(L);
  if (p === '/run/haproxy.pid' && h.hap) return h.hap.master + '\n';
  return undefined;
}
function readFile(S, p) { const v = virt(S, p); if (v !== undefined) return v; const f = D(S).files[p]; return f ? f.body : null; }
function writeFile(S, p0, content, append, tool) {
  const h = D(S), p = abs(S, p0); if (p === '/dev/null') return null;
  const who = tool ? tool + ': ' : '-bash: ';
  const dir = p.slice(0, p.lastIndexOf('/')) || '/';
  if (!isDir(h, dir)) return `${who}${p0}: No such file or directory`;
  if (isDir(h, p)) return `${who}${p0}: Is a directory`;
  if (virt(S, p) !== undefined) return `${who}${p0}: Permission denied`;
  const old = h.files[p];
  h.files[p] = { body: (append && old ? old.body : '') + content, mode: old ? old.mode : '644', owner: old ? old.owner : 'root', group: old ? old.group : 'root' };
  HA.emit(S.L, 'write', { host: S.hn, path: p });
  return null;
}

/* ====================================================================== exécution */
function exec(S, line) {
  const L = S.L;
  if (D(S).alive === false) { S.hd = S.sql = null; HA.step(L, 1); if (D(S).alive === false) { S.code = 255; return { out: 'client_loop: send disconnect: Broken pipe' }; } }
  if (S.hd) {
    if (line.replace(/^\t+/, '') === S.hd.delim) { const job = S.hd; S.hd = null; const r = runParsed(S, job.P, job.body.join('\n') + (job.body.length ? '\n' : '')); return { out: r.out, clear: r.clear }; }
    S.hd.body.push(line); return { out: '', ask: '> ' };
  }
  if (!line.trim()) return { out: '' };
  HA.step(L, 1);
  if (S.sql) return HA.sqlLine(S, line);
  const P = parseLine(line, S); if (P.err) { S.code = 2; return { out: '-bash: ' + P.err }; }
  if (P.heredoc) { S.hd = { delim: P.heredoc, body: [], P }; return { out: '', ask: '> ' }; }
  const r = runParsed(S, P, null);
  return { out: r.out, clear: r.clear, ask: S.ask || undefined, secret: S.secret };
}
function runLine(S, line, quiet) { const P = parseLine(line, S); if (P.err) return { out: '' }; return runParsed(S, P, null); }
function runParsed(S, P, hd) {
  const out = []; let code = 0, clear = false;
  for (let k = 0; k < P.seq.length; k++) {
    const prev = k ? P.seq[k - 1].conn : null;
    if ((prev === '&&' && code !== 0) || (prev === '||' && code === 0)) continue;
    const r = runPipe(S, P.seq[k].pipe, hd); if (r.out) out.push(r.out); code = r.code; S.code = code; if (r.clear) clear = true;
  }
  S.code = code; return { out: out.join('\n'), clear };
}
function runPipe(S, pipe, hd) {
  let stdin = null, code = 0, clear = false; const errs = [];
  for (let k = 0; k < pipe.length; k++) {
    const c = pipe[k]; let input = c.hd ? hd : stdin;
    const rin = c.redir.find(r => r.op === '<');
    if (rin) { const t = readFile(S, abs(S, rin.target)); if (t == null) { errs.push(`-bash: ${rin.target}: No such file or directory`); code = 1; stdin = ''; continue; } input = t; }
    let res; try { res = runCmd(S, c.argv, input); } catch (e) { res = { err: 'bash: erreur interne du simulateur : ' + e.message, code: 1 }; }
    let o = res.out == null ? '' : String(res.out), e = res.err == null ? '' : String(res.err);
    if (o && !o.endsWith('\n')) o += '\n';
    for (const r of c.redir) {
      if (r.op === '2>&1') { o += e ? e + '\n' : ''; e = ''; }
      else if (r.op === '>' || r.op === '>>') { const w = writeFile(S, r.target, o, r.op === '>>'); if (w) { e = (e ? e + '\n' : '') + w; res.code = 1; } o = ''; }
      else if (r.op === '2>' || r.op === '2>>') { if (r.target !== '/dev/null') writeFile(S, r.target, e ? e + '\n' : '', r.op === '2>>'); e = ''; }
    }
    if (e) errs.push(e);
    stdin = o; code = res.code || 0; if (res.clear) clear = true;
  }
  return { out: [...errs, (stdin || '').replace(/\n$/, '')].filter(x => x !== '').join('\n'), code, clear };
}
const CMDS = {};
function runCmd(S, argv, stdin) {
  if (!argv.length) return { out: '' };
  let [cmd, ...a] = argv;
  if (/^\w+=/.test(cmd) && !a.length) return { out: '' };
  if (cmd === 'sudo') { while (a[0] && /^-[EHn]$/.test(a[0])) a.shift(); if (a[0] === '-i' || a[0] === '-s') return { out: '' }; return runCmd(S, a, stdin); }
  if (cmd.startsWith('/usr/sbin/') || cmd.startsWith('/usr/bin/') || cmd.startsWith('/sbin/') || cmd.startsWith('/bin/')) cmd = cmd.split('/').pop();
  const f = CMDS[cmd];
  if (!f) {
    if (/^(vi|vim|emacs|mcedit)$/.test(cmd)) return { err: `${cmd} : non installé ici. Utilise nano FICHIER, ou une redirection « cat > FICHIER <<'EOF' … EOF ».`, code: 127 };
    if (cmd === 'nano') return { err: 'nano : ouvre l\'éditeur depuis l\'invite du terminal (nano FICHIER).', code: 1 };
    if (/^(ifconfig|netstat|route|arp)$/.test(cmd)) return { err: `-bash: ${cmd}: command not found\n(net-tools n'est plus installé sur Debian 13 : utilise « ip » et « ss »)`, code: 127 };
    return { err: `-bash: ${cmd}: command not found`, code: 127 };
  }
  if (f.only && !f.only(D(S))) return { err: `-bash: ${cmd}: command not found`, code: 127 };
  return f(S, a, stdin) || { out: '' };
}
const only = (f, pred) => { f.only = pred; return f; };
const isLb = h => h.role === 'lb', isApp = h => h.role === 'app', isPve = h => h.role === 'pve', isDb = h => h.role === 'db', isAdm = h => h.role === 'adm';
function flags(a) { const f = {}, args = []; let end = false; for (const x of a) { if (!end && x === '--') { end = true; continue; } if (!end && /^-[A-Za-z]+$/.test(x)) { for (const ch of x.slice(1)) f[ch] = true; } else args.push(x); } return { f, args }; }
function inputOf(S, files, stdin, tool) { if (!files.length) return { t: stdin || '' }; const p = abs(S, files[0]); if (isDir(D(S), p)) return { err: `${tool}: ${files[0]}: Is a directory` }; const t = readFile(S, p); if (t == null) return { err: `${tool}: ${files[0]}: No such file or directory` }; return { t }; }

/* ====================================================================== commandes de base */
CMDS.pwd = S => ({ out: S.cwd });
CMDS.cd = (S, a) => { const p = abs(S, a[0] || '~'); if (!isDir(D(S), p)) return { err: `-bash: cd: ${a[0]}: No such file or directory`, code: 1 }; S.cwd = p; return { out: '' }; };
CMDS.clear = () => ({ out: '', clear: true });
CMDS.hostname = (S, a) => ({ out: a.includes('-I') ? D(S).ip + ' ' + (HA.vipOn(S.L, S.hn) ? HA.VIP + ' ' : '') : a.includes('-f') ? S.hn + '.aurora.local' : S.hn });
CMDS.whoami = () => ({ out: 'root' });
CMDS.id = () => ({ out: 'uid=0(root) gid=0(root) groups=0(root)' });
CMDS.true = () => ({ out: '' });
CMDS.false = () => ({ out: '', code: 1 });
CMDS.exit = CMDS.logout = () => ({ out: 'logout\n(la session reste ouverte dans cet onglet)' });
CMDS.date = (S, a) => { if (a[0] === '+%s') return { out: String(Math.round(HA.now(S.L))) }; if (a[0] === '+%T') return { out: HA.clock(S.L) }; return { out: HA.dateCmd(S.L) }; };
CMDS.uptime = S => { const h = D(S); const up = S.L.t - h.boot; return { out: ` ${HA.clock(S.L)} up ${Math.floor(up / 86400)} days, ${pad(Math.floor(up % 86400 / 3600))}:${pad(Math.floor(up % 3600 / 60))},  1 user,  load average: 0.08, 0.05, 0.01` }; };
CMDS.sleep = (S, a) => { const n = parseFloat(a[0]); if (!(n >= 0)) return { err: `sleep: invalid time interval '${a[0] || ''}'\nTry 'sleep --help' for more information.`, code: 1 }; HA.step(S.L, Math.min(120, Math.ceil(n))); return { out: '' }; };
CMDS.echo = (S, a) => { let nl = true; if (a[0] === '-n') { nl = false; a = a.slice(1); } if (a[0] === '-e') a = a.slice(1); const s = a.join(' ').replace(/\\n/g, '\n'); return { out: s + (nl ? '' : '') }; };
CMDS.printf = (S, a) => { let fmt = a[0] || ''; let i = 1; const s = fmt.replace(/%s/g, () => a[i++] || '').replace(/\\n/g, '\n').replace(/\\t/g, '\t'); return { out: s.replace(/\n$/, '') }; };
CMDS.history = S => ({ out: (S.L.hist && S.L.hist[S.hn] || []).map((l, i) => `${String(i + 1).padStart(5)}  ${l}`).join('\n') });
CMDS.which = (S, a) => { const r = a.filter(x => CMDS[x] && (!CMDS[x].only || CMDS[x].only(D(S)))).map(x => (['haproxy', 'keepalived', 'tcpdump', 'ip', 'ss', 'qm', 'pvecm', 'ha-manager', 'pvesr', 'ethtool', 'ifreload'].includes(x) ? '/usr/sbin/' : '/usr/bin/') + x); return { out: r.join('\n'), code: r.length === a.length ? 0 : 1 }; };
CMDS.ls = (S, a) => {
  const { f, args } = flags(a); const h = D(S); const targets = args.length ? args : ['.']; const out = [];
  for (const t of targets) {
    const p = abs(S, t);
    if (!isDir(h, p)) { const fl = h.files[p] || (virt(S, p) !== undefined ? { body: virt(S, p), mode: '644', owner: 'root', group: 'root' } : null); if (!fl) { out.push(`ls: cannot access '${t}': No such file or directory`); continue; } out.push(f.l ? lsLine(S, t, fl) : t); continue; }
    const pre = p === '/' ? '/' : p + '/'; const names = new Set();
    for (const fp of Object.keys(h.files)) if (fp.startsWith(pre)) names.add(fp.slice(pre.length).split('/')[0]);
    for (const d of dirsOf(h)) if (d.startsWith(pre) && d !== p) names.add(d.slice(pre.length).split('/')[0]);
    if (p === '/var/log/nginx' && h.role === 'app') names.add('access.log');
    if (p === '/root' && h.role === 'adm') names.add('suivi.log');
    if (p === '/run/haproxy' && h.hap && h.hap.sock) names.add('admin.sock');
    const list = [...names].filter(n => f.a || !n.startsWith('.')).sort();
    if (targets.length > 1) out.push(t + ':');
    if (f.l) { out.push(`total ${list.length * 4}`); for (const n of list) { const fp = pre + n; const dir = isDir(h, fp); const fl = h.files[fp] || { body: virt(S, fp) || '', mode: n === 'admin.sock' ? 'sock' : '644', owner: 'root', group: n === 'admin.sock' ? 'haproxy' : 'root' }; out.push(dir ? `drwxr-xr-x 2 root root 4096 ${lsDate(S)} ${n}` : lsLine(S, n, fl)); } }
    else out.push(list.join('  '));
  }
  return { out: out.join('\n'), code: out.some(x => x.startsWith('ls: ')) ? 2 : 0 };
};
const lsDate = S => { const d = HA.sysDate(S.L); return d.slice(0, 12); };
const MODE = m => { if (m === 'sock') return 'srw-rw----'; const x = String(m).padStart(3, '0').slice(-3); return '-' + [...x].map(c => { const n = +c; return (n & 4 ? 'r' : '-') + (n & 2 ? 'w' : '-') + (n & 1 ? 'x' : '-'); }).join(''); };
const lsLine = (S, name, f) => `${MODE(f.mode)} 1 ${f.owner.padEnd(4)} ${f.group.padEnd(4)} ${String((f.body || '').length).padStart(5)} ${lsDate(S)} ${name}`;
CMDS.cat = (S, a, stdin) => {
  const { f, args } = flags(a); if (!args.length) return { out: stdin || '' };
  const out = [], errs = [];
  for (const x of args) { const p = abs(S, x); if (isDir(D(S), p)) { errs.push(`cat: ${x}: Is a directory`); continue; } const t = readFile(S, p); if (t == null) errs.push(`cat: ${x}: No such file or directory`); else out.push(f.n ? t.replace(/\n$/, '').split('\n').map((l, i) => `${String(i + 1).padStart(6)}\t${l}`).join('\n') + '\n' : t); }
  return { out: out.join('').replace(/\n$/, ''), err: errs.join('\n') || undefined, code: errs.length ? 1 : 0 };
};
CMDS.head = (S, a, stdin) => { let n = 10; const rest = []; for (let i = 0; i < a.length; i++) { if (a[i] === '-n') n = +a[++i]; else if (/^-\d+$/.test(a[i])) n = +a[i].slice(1); else rest.push(a[i]); } const r = inputOf(S, rest, stdin, 'head'); if (r.err) return { err: r.err, code: 1 }; return { out: r.t.replace(/\n$/, '').split('\n').slice(0, n).join('\n') }; };
CMDS.tail = (S, a, stdin) => { let n = 10, fol = false; const rest = []; for (let i = 0; i < a.length; i++) { if (a[i] === '-n') n = +a[++i]; else if (/^-\d+$/.test(a[i])) n = +a[i].slice(1); else if (a[i] === '-f' || a[i] === '-F') fol = true; else rest.push(a[i]); } if (fol) HA.step(S.L, 3); const r = inputOf(S, rest, stdin, 'tail'); if (r.err) return { err: r.err, code: 1 }; const ls = r.t.replace(/\n$/, '').split('\n'); return { out: ls.slice(Math.max(0, ls.length - n)).join('\n') + (fol ? '\n^C' : '') }; };
CMDS.wc = (S, a, stdin) => { const { f, args } = flags(a); const r = inputOf(S, args, stdin, 'wc'); if (r.err) return { err: r.err, code: 1 }; const l = (r.t.match(/\n/g) || []).length; if (f.l) return { out: `${l}${args[0] ? ' ' + args[0] : ''}` }; return { out: `${String(l).padStart(3)} ${String(r.t.split(/\s+/).filter(Boolean).length).padStart(4)} ${String(r.t.length).padStart(5)}${args[0] ? ' ' + args[0] : ''}` }; };
CMDS.sort = (S, a, stdin) => { const { f, args } = flags(a); const r = inputOf(S, args.filter(x => !/^-/.test(x)), stdin, 'sort'); if (r.err) return { err: r.err, code: 1 }; let ls = r.t.replace(/\n$/, '').split('\n').sort(); if (f.n) ls.sort((x, y) => parseFloat(x) - parseFloat(y)); if (f.r) ls.reverse(); if (f.u) ls = [...new Set(ls)]; return { out: ls.join('\n') }; };
CMDS.uniq = (S, a, stdin) => { const { f, args } = flags(a); const r = inputOf(S, args, stdin, 'uniq'); if (r.err) return { err: r.err, code: 1 }; const out = []; let prev = null, n = 0; for (const l of r.t.replace(/\n$/, '').split('\n')) { if (l === prev) n++; else { if (prev !== null) out.push(f.c ? `${String(n).padStart(7)} ${prev}` : prev); prev = l; n = 1; } } if (prev !== null) out.push(f.c ? `${String(n).padStart(7)} ${prev}` : prev); return { out: out.join('\n') }; };
CMDS.cut = (S, a, stdin) => {
  let d = '\t', fl = null; const rest = [];
  for (let i = 0; i < a.length; i++) { const x = a[i]; if (x === '-d') d = a[++i]; else if (x.startsWith('-d')) d = x.slice(2); else if (x === '-f') fl = a[++i]; else if (x.startsWith('-f')) fl = x.slice(2); else rest.push(x); }
  if (!fl) return { err: 'cut: you must specify a list of bytes, characters, or fields\nTry \'cut --help\' for more information.', code: 1 };
  const r = inputOf(S, rest, stdin, 'cut'); if (r.err) return { err: r.err, code: 1 };
  const want = []; for (const part of fl.split(',')) { const m = part.match(/^(\d*)-(\d*)$/); if (m) { const lo = +(m[1] || 1), hi = +(m[2] || 99); for (let k = lo; k <= hi; k++) want.push(k); } else want.push(+part); }
  return { out: r.t.replace(/\n$/, '').split('\n').map(l => { if (!l.includes(d)) return l; const c = l.split(d); return want.filter(k => k <= c.length).map(k => c[k - 1]).join(d); }).join('\n') };
};
CMDS.awk = (S, a, stdin) => {
  let fs = null; const rest = []; for (let i = 0; i < a.length; i++) { if (a[i] === '-F') fs = a[++i]; else if (a[i].startsWith('-F')) fs = a[i].slice(2); else rest.push(a[i]); }
  const prog = rest[0] || ''; const r = inputOf(S, rest.slice(1), stdin, 'awk'); if (r.err) return { err: r.err, code: 2 };
  const m = prog.match(/^\s*(?:\/(.*)\/\s*)?\{\s*print\s*(.*?)\s*\}\s*$/); if (!m) return { err: `awk: cmd. line:1: ${prog}\nawk: cmd. line:1: (simulateur) seule la forme '/motif/ { print $1, $2 }' est prise en charge`, code: 2 };
  const re = m[1] ? new RegExp(m[1]) : null;
  const items = m[2] ? m[2].split(/\s*,\s*/) : ['$0'];
  return { out: r.t.replace(/\n$/, '').split('\n').filter(l => !re || re.test(l)).map(l => { const f = fs ? l.split(fs) : l.trim().split(/\s+/); return items.map(it => it === '$0' ? l : /^\$\d+$/.test(it) ? (f[+it.slice(1) - 1] || '') : /^\$NF$/.test(it) ? f[f.length - 1] : it.replace(/^"|"$/g, '')).join(' '); }).join('\n') };
};
CMDS.grep = (S, a, stdin) => {
  const o = { i: false, v: false, n: false, c: false, E: false, q: false, r: false, A: 0, B: 0, h: false, l: false, w: false };
  const rest = []; let pat = null;
  for (let i = 0; i < a.length; i++) { const x = a[i]; if (x === '-e') { pat = a[++i]; continue; } if (x === '-A' || x === '-B' || x === '-C') { const v = +a[++i]; if (x !== '-B') o.A = v; if (x !== '-A') o.B = v; continue; } if (/^-[ivncEqrhlwFsHo]+$/.test(x)) { for (const ch of x.slice(1)) o[ch === 'F' ? 'F' : ch] = true; continue; } if (x === '--color=never' || x === '--color=auto') continue; if (pat == null) pat = x; else rest.push(x); }
  if (pat == null) return { err: "Usage: grep [OPTION]... PATTERNS [FILE]...\nTry 'grep --help' for more information.", code: 2 };
  let re; try { const src = o.F ? pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : o.E ? pat : pat.replace(/\\\|/g, '|').replace(/\\\(/g, '(').replace(/\\\)/g, ')').replace(/(^|[^\\])\|/g, '$1\\|').replace(/(^|[^\\])\+/g, '$1\\+').replace(/(^|[^\\])\?/g, '$1\\?'); re = new RegExp(o.w ? `\\b(?:${src})\\b` : src, o.i ? 'i' : ''); } catch (e) { return { err: `grep: Unmatched ( or \\(`, code: 2 }; }
  const h = D(S); let files = rest;
  if (o.r) { const out = []; for (const t of rest.length ? rest : ['.']) { const p = abs(S, t); for (const fp of Object.keys(h.files).sort()) if (fp === p || fp.startsWith(p + '/')) out.push(fp); } files = out; }
  const res = []; let count = 0, any = false; const multi = files.length > 1 || o.r; const errs = [];
  const srcs = files.length ? files.map(fn => ({ fn, t: readFile(S, abs(S, fn)) })) : [{ fn: null, t: stdin || '' }];
  for (const { fn, t } of srcs) {
    if (t == null) { errs.push(`grep: ${fn}: No such file or directory`); continue; }
    const ls = t.replace(/\n$/, '').split('\n'); let c = 0; let lastShown = -1;
    ls.forEach((l, i) => { const m = re.test(l) !== o.v; if (!m) return; c++; any = true; if (o.c || o.q || o.l) return; const from = Math.max(0, i - o.B, lastShown + 1); if ((o.A || o.B) && lastShown >= 0 && from > lastShown + 1) res.push('--'); for (let k = from; k <= Math.min(ls.length - 1, i + o.A); k++) { const sep = k === i ? ':' : '-'; res.push(`${multi && !o.h ? fn + sep : ''}${o.n ? (k + 1) + sep : ''}${ls[k]}`); lastShown = k; } });
    if (o.c) res.push(`${multi ? fn + ':' : ''}${c}`); if (o.l && c) res.push(fn);
    count += c;
  }
  if (o.q) return { out: '', code: any ? 0 : 1 };
  return { out: res.join('\n'), err: errs.join('\n') || undefined, code: errs.length && !any ? 2 : any ? 0 : 1 };
};
// découpe « s/a/b/; 3d; /x/a\\texte » : un « ; » à l'intérieur d'un s/…/…/ ou d'un texte ajouté ne sépare rien
function splitSed(s) {
  const o = []; let i = 0;
  while (i < s.length) {
    while (/[\s;]/.test(s[i] || '')) i++; if (i >= s.length) break; const st = i;
    const addr = () => { if (s[i] === '/') { i++; while (i < s.length && s[i] !== '/') i += s[i] === '\\' ? 2 : 1; i++; } else while (/[\d$]/.test(s[i] || '')) i++; };
    addr(); if (s[i] === ',') { i++; addr(); }
    if (s[i] === 's') { const d = s[++i]; let n = 0; while (i < s.length && n < 3) { if (s[i] === '\\') { i += 2; continue; } if (s[i] === d) n++; i++; } while (i < s.length && s[i] !== ';') i++; }
    else if (s[i] === 'a' || s[i] === 'i') i = s.length; else while (i < s.length && s[i] !== ';') i++;
    o.push(s.slice(st, i).trim());
  }
  return o;
}
function sedApply(text, script) {
  const ls = text.replace(/\n$/, '').split('\n'); let out = [], quiet = false;
  const cmds = splitSed(script);
  const ops = [];
  for (const c of cmds) {
    let m;
    if ((m = c.match(/^(?:(\d+|\/(?:[^/\\]|\\.)*\/))?s(.)(.*?)\2(.*?)\2([gI]*)$/))) { ops.push({ k: 's', addr: m[1], re: m[3], rep: m[4], fl: m[5] }); continue; }
    if ((m = c.match(/^(\d+|\/(?:[^/\\]|\\.)*\/)(?:,(\d+|\$|\/(?:[^/\\]|\\.)*\/))?d$/))) { ops.push({ k: 'd', addr: m[1], to: m[2] || null }); continue; }
    if ((m = c.match(/^(\d+)(?:,(\d+|\$))?p$/))) { ops.push({ k: 'p', from: +m[1], to: m[2] === '$' ? 1e9 : m[2] ? +m[2] : +m[1] }); continue; }
    if ((m = c.match(/^(\d+|\/(?:[^/\\]|\\.)*\/)([ai])\s*(.*)$/))) { let tx = m[3].replace(/^\\(?=[^tn])/, ''); tx = tx.replace(/\\t/g, '\t').replace(/\\n/g, '\n'); ops.push({ k: m[2], addr: m[1], txt: tx }); continue; }
    if ((m = c.match(/^\/((?:[^/\\]|\\.)*)\/p$/))) { ops.push({ k: 'pm', re: m[1] }); continue; }
    return { err: `sed: -e expression #1, char ${c.length}: unknown command: \`${c.slice(-1)}'` };
  }
  const bre = p => p.replace(/\\\(/g, '\u0001').replace(/\\\)/g, '\u0002').replace(/\\\+/g, '\u0003').replace(/\\\|/g, '\u0004').replace(/([()+?{}|])/g, '\\$1').replace(/\u0001/g, '(').replace(/\u0002/g, ')').replace(/\u0003/g, '+').replace(/\u0004/g, '|');
  const hit = (addr, l, i) => !addr || (/^\d+$/.test(addr) ? +addr === i + 1 : new RegExp(bre(addr.slice(1, -1))).test(l));
  ls.forEach((l, i) => {
    let del = false, cur = l, pre = [], post = [];
    for (const o of ops) {
      if (o.k === 's' && hit(o.addr, cur, i)) { let re; try { re = new RegExp(bre(o.re), (o.fl.includes('g') ? 'g' : '') + (o.fl.includes('I') ? 'i' : '')); } catch (e) { continue; } cur = cur.replace(re, o.rep.replace(/\$/g, '$$$$').replace(/\\(\d)/g, '$$$1').replace(/(^|[^\\])&/g, '$1$$&').replace(/\\&/g, '&').replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\\//g, '/')); }
      if (o.k === 'd') { if (o.to) { if (o.on) { del = true; if (o.to === '$' ? false : /^\d+$/.test(o.to) ? i + 1 >= +o.to : new RegExp(bre(o.to.slice(1, -1))).test(cur)) o.on = false; } else if (hit(o.addr, cur, i)) { del = true; o.on = true; } } else if (hit(o.addr, cur, i)) del = true; }
      if (o.k === 'p' && i + 1 >= o.from && i + 1 <= o.to) { quiet = true; post.push(cur); }
      if (o.k === 'pm' && new RegExp(bre(o.re)).test(cur)) { quiet = true; post.push(cur); }
      if (o.k === 'a' && hit(o.addr, cur, i)) post.push(o.txt);
      if (o.k === 'i' && hit(o.addr, cur, i)) pre.push(o.txt);
    }
    out.push(...pre); if (!del) out.push(cur); out.push(...post);
  });
  return { t: out.join('\n') + '\n', quietOps: ops.some(o => o.k === 'p' || o.k === 'pm') };
}
CMDS.sed = (S, a, stdin) => {
  let inplace = false, n = false; const scripts = [], files = [];
  for (let i = 0; i < a.length; i++) { const x = a[i]; if (x === '-i' || x.startsWith('-i')) { inplace = true; if (/^-i[a-z]*n/.test(x)) n = true; continue; } if (x === '-n') { n = true; continue; } if (x === '-E' || x === '-r') continue; if (x === '-e') { scripts.push(a[++i]); continue; } if (!scripts.length) scripts.push(x); else files.push(x); }
  if (!scripts.length) return { err: 'Usage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...', code: 1 };
  const script = scripts.join(';');
  if (inplace) {
    if (!files.length) return { err: 'sed: no input files', code: 1 };
    for (const fn of files) { const p = abs(S, fn); const t = readFile(S, p); if (t == null) return { err: `sed: can't read ${fn}: No such file or directory`, code: 2 }; const r = sedApply(t, script); if (r.err) return { err: r.err, code: 1 }; const w = writeFile(S, p, r.t, false, 'sed'); if (w) return { err: w, code: 4 }; }
    return { out: '' };
  }
  const r0 = inputOf(S, files, stdin, 'sed'); if (r0.err) return { err: r0.err.replace(/^sed: (.*): No such/, "sed: can't read $1: No such"), code: 2 };
  if (n) { const r = sedApply(r0.t, script); if (r.err) return { err: r.err, code: 1 }; const all = sedApply(r0.t, script.replace(/p$/, '').length ? script : script); const printed = []; const ls = r0.t.replace(/\n$/, '').split('\n'); const m = script.match(/^(\d+)(?:,(\d+|\$))?p$/); if (m) { const lo = +m[1], hi = m[2] === '$' ? ls.length : m[2] ? +m[2] : lo; return { out: ls.slice(lo - 1, hi).join('\n') }; } const mm = script.match(/^\/(.*)\/p$/); if (mm) return { out: ls.filter(l => new RegExp(mm[1]).test(l)).join('\n') }; return { out: '' }; }
  const r = sedApply(r0.t, script); if (r.err) return { err: r.err, code: 1 }; return { out: r.t.replace(/\n$/, '') };
};
CMDS.tee = (S, a, stdin) => { const { f, args } = flags(a); for (const fn of args) { const w = writeFile(S, fn, stdin || '', f.a, 'tee'); if (w) return { out: stdin || '', err: w, code: 1 }; } return { out: (stdin || '').replace(/\n$/, '') }; };
CMDS.touch = (S, a) => { for (const fn of a.filter(x => !x.startsWith('-'))) { const p = abs(S, fn); if (!D(S).files[p]) { const w = writeFile(S, p, '', false, 'touch'); if (w) return { err: w.replace('touch: ', "touch: cannot touch '") .replace(/: No such/, "': No such"), code: 1 }; } } return { out: '' }; };
CMDS.mkdir = (S, a) => { const { f, args } = flags(a); const h = D(S); for (const d of args) { const p = abs(S, d); if (isDir(h, p)) { if (!f.p) return { err: `mkdir: cannot create directory '${d}': File exists`, code: 1 }; continue; } const parent = p.slice(0, p.lastIndexOf('/')) || '/'; if (!f.p && !isDir(h, parent)) return { err: `mkdir: cannot create directory '${d}': No such file or directory`, code: 1 }; (h.dirs ||= []).push(p); let q = parent; while (q && !isDir(h, q)) { h.dirs.push(q); q = q.slice(0, q.lastIndexOf('/')); } } return { out: '' }; };
CMDS.rm = (S, a) => { const { f, args } = flags(a); const h = D(S); for (const fn of args) { const p = abs(S, fn); if (isDir(h, p) && !f.r) return { err: `rm: cannot remove '${fn}': Is a directory`, code: 1 }; if (!h.files[p] && !isDir(h, p)) { if (f.f) continue; return { err: `rm: cannot remove '${fn}': No such file or directory`, code: 1 }; } delete h.files[p]; if (f.r) for (const k of Object.keys(h.files)) if (k.startsWith(p + '/')) delete h.files[k]; HA.emit(S.L, 'rm', { host: S.hn, path: p }); } return { out: '' }; };
function copy(S, a, move) {
  const { f, args } = flags(a); const tool = move ? 'mv' : 'cp'; if (args.length < 2) return { err: `${tool}: missing destination file operand after '${args[0] || ''}'`, code: 1 };
  const h = D(S); const dst0 = args[args.length - 1]; let dst = abs(S, dst0);
  for (const src of args.slice(0, -1)) {
    const p = abs(S, src); const t = readFile(S, p); if (t == null) return { err: `${tool}: cannot stat '${src}': No such file or directory`, code: 1 };
    const target = isDir(h, dst) ? dst + '/' + p.split('/').pop() : dst;
    const w = writeFile(S, target, t, false, tool); if (w) return { err: w.replace(`${tool}: ${dst0}`, `${tool}: cannot create regular file '${dst0}'`), code: 1 };
    if (h.files[p] && (f.p || move)) Object.assign(h.files[target], { mode: h.files[p].mode, owner: h.files[p].owner, group: h.files[p].group });
    if (move) delete h.files[p];
  }
  return { out: '' };
}
CMDS.cp = (S, a) => copy(S, a, false);
CMDS.mv = (S, a) => copy(S, a, true);
CMDS.chmod = (S, a) => { const args = a.filter(x => !/^-[R]$/.test(x)); const mode = args[0]; const h = D(S); if (!/^[0-7]{3,4}$/.test(mode || '') && !/^[ugoa]*[+-=][rwx]+$/.test(mode || '')) return { err: `chmod: invalid mode: '${mode || ''}'\nTry 'chmod --help' for more information.`, code: 1 }; for (const fn of args.slice(1)) { const p = abs(S, fn); if (!h.files[p]) return { err: `chmod: cannot access '${fn}': No such file or directory`, code: 1 }; if (/^[0-7]+$/.test(mode)) h.files[p].mode = mode.slice(-3); else if (/^(go|og|o|g)-/.test(mode)) h.files[p].mode = h.files[p].mode[0] + '00'; HA.emit(S.L, 'chmod', { host: S.hn, path: p }); } return { out: '' }; };
CMDS.chown = (S, a) => { const args = a.filter(x => !/^-[R]$/.test(x)); const [u, g] = String(args[0] || '').split(':'); const h = D(S); for (const fn of args.slice(1)) { const p = abs(S, fn); if (!h.files[p]) return { err: `chown: cannot access '${fn}': No such file or directory`, code: 1 }; if (u) h.files[p].owner = u; if (g) h.files[p].group = g; } return { out: '' }; };
CMDS.diff = (S, a) => {
  const { f, args } = flags(a); if (args.length < 2) return { err: `diff: missing operand after '${args[0] || 'diff'}'\ndiff: Try 'diff --help' for more information.`, code: 2 };
  const ta = readFile(S, abs(S, args[0])), tb = readFile(S, abs(S, args[1]));
  if (ta == null) return { err: `diff: ${args[0]}: No such file or directory`, code: 2 }; if (tb == null) return { err: `diff: ${args[1]}: No such file or directory`, code: 2 };
  if (ta === tb) return { out: '' };
  return { out: lineDiff(ta, tb, args[0], args[1], f.u, S), code: 1 };
};
function lineDiff(ta, tb, na, nb, unified, S) {
  const A = ta.replace(/\n$/, '').split('\n'), B = tb.replace(/\n$/, '').split('\n');
  const n = A.length, m = B.length; const dp = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ops = []; let i = 0, j = 0; while (i < n || j < m) { if (i < n && j < m && A[i] === B[j]) { ops.push([' ', A[i], i, j]); i++; j++; } else if (j < m && (i >= n || dp[i][j + 1] >= dp[i + 1][j])) { ops.push(['+', B[j], i, j]); j++; } else { ops.push(['-', A[i], i, j]); i++; } }
  if (unified) {
    const out = [`--- ${na}\t${HA.longDate(S.L)}`, `+++ ${nb}\t${HA.longDate(S.L)}`]; let k = 0;
    while (k < ops.length) { if (ops[k][0] === ' ') { k++; continue; } const s = Math.max(0, k - 3); let e = k; while (e < ops.length && (ops[e][0] !== ' ' || ops.slice(e, e + 7).some(o => o[0] !== ' '))) e++; e = Math.min(ops.length, e + 3); const seg = ops.slice(s, e); const a0 = seg.find(o => o[0] !== '+'), b0 = seg.find(o => o[0] !== '-'); const ac = seg.filter(o => o[0] !== '+').length, bc = seg.filter(o => o[0] !== '-').length; out.push(`@@ -${(a0 ? a0[2] : 0) + 1},${ac} +${(b0 ? b0[3] : 0) + 1},${bc} @@`); for (const o of seg) out.push(o[0] + o[1]); k = e; }
    return out.join('\n');
  }
  const out = []; let k = 0;
  while (k < ops.length) { if (ops[k][0] === ' ') { k++; continue; } let e = k; while (e < ops.length && ops[e][0] !== ' ') e++; const del = ops.slice(k, e).filter(o => o[0] === '-'), add = ops.slice(k, e).filter(o => o[0] === '+'); const ai = ops[k][2], bj = ops[k][3]; const ar = del.length ? (del.length > 1 ? `${ai + 1},${ai + del.length}` : `${ai + 1}`) : `${ai}`, br = add.length ? (add.length > 1 ? `${bj + 1},${bj + add.length}` : `${bj + 1}`) : `${bj}`; out.push(`${ar}${del.length && add.length ? 'c' : del.length ? 'd' : 'a'}${br}`); for (const o of del) out.push('< ' + o[1]); if (del.length && add.length) out.push('---'); for (const o of add) out.push('> ' + o[1]); k = e; }
  return out.join('\n');
}
CMDS.sha256sum = (S, a, stdin) => { const { args } = flags(a); if (!args.length) return { out: `${HA.sha256(stdin || '')}  -` }; const out = [], errs = []; for (const fn of args) { const t = readFile(S, abs(S, fn)); if (t == null) errs.push(`sha256sum: ${fn}: No such file or directory`); else out.push(`${HA.sha256(t)}  ${fn}`); } HA.emit(S.L, 'sha', { host: S.hn, files: args.map(x => abs(S, x)) }); return { out: out.join('\n'), err: errs.join('\n') || undefined, code: errs.length ? 1 : 0 }; };
CMDS.md5sum = (S, a, stdin) => { const { args } = flags(a); if (!args.length) return { out: `${HA.md5(stdin || '')}  -` }; return { out: args.map(fn => { const t = readFile(S, abs(S, fn)); return t == null ? `md5sum: ${fn}: No such file or directory` : `${HA.md5(t)}  ${fn}`; }).join('\n') }; };
CMDS.man = (S, a) => ({ out: a[0] ? `(simulateur) Pas de pages de manuel ici. Essaie « ${a[0]} --help », ou « help » pour la liste des commandes.` : 'What manual page do you want?\nFor example, try \'man man\'.', code: a[0] ? 0 : 1 });
CMDS.help = S => { const h = D(S); return { out: `Commandes disponibles sur ${S.hn} (simulateur, compte root) :
  fichiers    ls cat head tail grep sed cut sort uniq wc diff tee cp mv rm mkdir chmod sha256sum
              nano FICHIER (éditeur), cat > FICHIER <<'EOF' … EOF
  système     systemctl journalctl ip ss ping curl hostname date sleep scp ssh clear history
${isLb(h) ? `  HAProxy     haproxy -c -f /etc/haproxy/haproxy.cfg
              echo "show stat" | socat stdio /run/haproxy/admin.sock | cut -d, -f1,2,5,18
              echo "set server be_app/NOM state drain" | socat stdio /run/haproxy/admin.sock
  keepalived  keepalived -t, tcpdump -ni ens18 vrrp -c 4
` : ''}${isDb(h) ? `  MariaDB     mariadb, mariadb -e "REQUÊTE", mariadb-dump
` : ''}${isPve(h) ? `  Proxmox VE  qm list | config | start | stop | shutdown | migrate, pvecm status | nodes
              ha-manager status | config | add | remove | rules | crm-command, pvesr status | list | create-local-job
  réseau      ip -br link, ifreload -a, ethtool eno1, cat /proc/net/bonding/bond0
` : ''}${isAdm(h) ? `  à distance  ipmitool -I lanplus -H 10.20.99.41 -U astreinte -f ~/.ipmi chassis power status | off | on
  suivi       tail suivi.log
` : ''}  Tab complète les commandes et les chemins ; ↑ et ↓ rappellent l'historique.` }; };

/* ====================================================================== réseau : ip, ss, ping */
CMDS.ip = (S, a) => {
  const L = S.L, h = D(S);
  const br = a.includes('-br') || a.includes('-brief'); const v4 = a.includes('-4');
  const rest = a.filter(x => !/^-/.test(x)); const obj = rest[0] || '';
  const addrs = HA.localAddrs(L, S.hn).filter(x => x !== '127.0.0.1' && x !== h.ip);
  if (/^a(d(dr?)?)?$/.test(obj) || obj === 'address') {
    const dev = rest[1] === 'show' ? rest[2] : rest[1] === 'dev' ? rest[2] : null;
    const H = HA.HOSTS[S.hn];
    const ll = 'fe80::' + H.mac.split(':').map((x, i) => i === 0 ? (parseInt(x, 16) ^ 2).toString(16).padStart(2, '0') : x).reduce((acc, x, i) => acc + (i === 3 ? 'ff:fe' : '') + x + (i % 2 && i < 5 ? ':' : ''), '').replace(/:0/g, ':');
    if (br) { const lines = []; if (!dev || dev === 'lo') lines.push(`lo               UNKNOWN        127.0.0.1/8 ${v4 ? '' : '::1/128 '}`); if (!dev || dev === 'ens18') lines.push(`ens18            UP             ${h.ip}/24 ${addrs.map(x => x + '/24 ').join('')}${v4 ? '' : 'fe80::be24:11ff:fe' + H.mac.split(':').slice(3).join('').replace(/^(..)(..)(..)$/, '$1:$2$3') + '/64 '}`); return { out: lines.join('\n') }; }
    const out = [];
    if (!dev || dev === 'lo') out.push('1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000', '    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00', '    inet 127.0.0.1/8 scope host lo', '       valid_lft forever preferred_lft forever');
    if (!dev || dev === 'ens18') { out.push('2: ens18: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000', `    link/ether ${H.mac} brd ff:ff:ff:ff:ff:ff`, '    altname enp0s18', `    inet ${h.ip}/24 brd 10.20.10.255 scope global ens18`, '       valid_lft forever preferred_lft forever'); for (const x of addrs) out.push(`    inet ${x}/24 scope global secondary proto keepalived ens18`, '       valid_lft forever preferred_lft forever'); }
    if (dev && dev !== 'lo' && dev !== 'ens18') return { err: `Device "${dev}" does not exist.`, code: 1 };
    return { out: out.join('\n') };
  }
  if (/^r(o(u(te?)?)?)?$/.test(obj)) return { out: `default via ${HA.GW} dev ens18 proto static\n10.20.10.0/24 dev ens18 proto kernel scope link src ${h.ip}` };
  if (/^n(e(i(gh?)?)?)?$/.test(obj)) {
    const L2 = []; const vt = HA.vipTarget(L);
    L2.push(`${HA.GW} dev ens18 lladdr 00:1b:17:00:01:14 REACHABLE`);
    if (vt && !HA.vipOn(L, S.hn)) L2.push(`${HA.VIP} dev ens18 lladdr ${HA.HOSTS[vt].mac} ${L.arp ? 'REACHABLE' : 'STALE'}`);
    for (const [n, x] of Object.entries(HA.HOSTS)) if (n !== S.hn && L.H[n] && L.H[n].up && (x.role === h.role || (h.role === 'lb' && x.role === 'app'))) L2.push(`${x.ip} dev ens18 lladdr ${x.mac} STALE`);
    const flt = rest[1] === 'show' && rest[2] ? rest[2] : null;
    return { out: L2.filter(l => !flt || l.startsWith(flt + ' ')).join('\n') };
  }
  if (/^l(i(nk?)?)?$/.test(obj)) return { out: `1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN mode DEFAULT group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n2: ens18: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP mode DEFAULT group default qlen 1000\n    link/ether ${HA.HOSTS[S.hn].mac} brd ff:ff:ff:ff:ff:ff\n    altname enp0s18` };
  return { err: `Object "${obj}" is unknown, try "ip help".`, code: 255 };
};
function listeners(S) {
  const L = S.L, h = D(S); const out = [];
  out.push(['0.0.0.0', 22, 'sshd', h.svc.ssh.pid || 812]);
  if (h.role === 'lb' && h.hap && h.svc.haproxy.active === 'active') { for (const p of Object.values(h.hap.cfg.px)) for (const b of p.binds) out.push([b.addr === '*' ? '0.0.0.0' : b.addr, b.port, 'haproxy', h.hap.pid]); }
  if (h.role === 'app') { if (h.svc.nginx.active === 'active') out.push(['0.0.0.0', 80, 'nginx', h.svc.nginx.pid || 1010]); if (h.svc.materiel.active === 'active') out.push(['127.0.0.1', 8080, 'materiel', h.svc.materiel.pid || 1102]); }
  if (h.role === 'db' && h.db) out.push([h.db.bind === '*' ? '0.0.0.0' : h.db.bind, 3306, 'mariadbd', h.svc.mariadb.pid || 990]);
  if (h.role === 'pve') out.push(['*', 8006, 'pveproxy', 1422]);
  return out;
}
CMDS.ss = (S, a) => {
  const fl = a.join(''); if (!/l/.test(fl)) return { out: 'Netid State  Recv-Q Send-Q Local Address:Port  Peer Address:Port Process\n(simulateur) seules les sockets en écoute sont simulées : ss -tlnp' };
  const rows = listeners(S).map(([ad, port, proc, pid], i) => [`LISTEN`, '0', '4096', `${ad}:${port}`, '0.0.0.0:*', /p/.test(fl) ? `users:(("${proc}",pid=${pid},fd=${6 + i}))` : '']);
  const w = [6, 6, 6, 20, 15]; const head = 'State  Recv-Q Send-Q      Local Address:Port      Peer Address:Port Process';
  return { out: [head, ...rows.map(r => `${r[0].padEnd(6)} ${r[1].padEnd(6)} ${r[2].padEnd(6)} ${r[3].padStart(22)} ${r[4].padStart(18)} ${r[5]}`)].join('\n') };
};
CMDS.ping = (S, a) => {
  const { args } = flags(a.filter((x, i) => !(a[i - 1] === '-c' || a[i - 1] === '-W' || a[i - 1] === '-i'))); const c = +(a[a.indexOf('-c') + 1] || 4) || 4; const host = args[0];
  if (!host) return { err: 'ping: usage error: Destination address required', code: 1 };
  const ip = HA.resolver(S.L, S.hn)(host); if (!ip) return { err: `ping: ${host}: Name or service not known`, code: 2 };
  let tgt = ip === HA.VIP ? HA.vipTarget(S.L) : HA.byIp(ip);
  if (ip === HA.GW || ip === '10.20.99.1' || ip === '10.20.0.53') tgt = 'gw';
  const ok = tgt && (tgt === 'gw' || (S.L.H[tgt] && S.L.H[tgt].up));
  HA.step(S.L, Math.min(c, 5));
  const lines = [`PING ${host} (${ip}) 56(84) bytes of data.`];
  if (ok) for (let i = 1; i <= c; i++) lines.push(`64 bytes from ${ip}: icmp_seq=${i} ttl=64 time=0.${200 + HA.hash(ip + i) % 300} ms`);
  else lines.push(`From ${D(S).ip} icmp_seq=1 Destination Host Unreachable`, `From ${D(S).ip} icmp_seq=2 Destination Host Unreachable`);
  lines.push('', `--- ${host} ping statistics ---`, ok ? `${c} packets transmitted, ${c} received, 0% packet loss, time ${(c - 1) * 1001}ms\nrtt min/avg/max/mdev = 0.214/0.338/0.471/0.089 ms` : `${c} packets transmitted, 0 received, +2 errors, 100% packet loss, time ${(c - 1) * 1001}ms`);
  return { out: lines.join('\n'), code: ok ? 0 : 1 };
};

/* ====================================================================== curl */
CMDS.curl = (S, a) => {
  const L = S.L; const o = { I: false, i: false, s: false, v: false, k: false, L: false, o: null, w: null, H: {}, b: {}, X: null, resolve: null, m: null };
  let url = null;
  for (let i = 0; i < a.length; i++) {
    const x = a[i];
    if (x === '-H' || x === '--header') { const v = a[++i] || ''; const k = v.indexOf(':'); if (k > 0) o.H[lc(v.slice(0, k).trim())] = v.slice(k + 1).trim(); continue; }
    if (x === '-b' || x === '--cookie') { for (const p of String(a[++i] || '').split(';')) { const [k, v] = p.trim().split('='); if (k && v != null) o.b[k] = v; } continue; }
    if (x === '-o' || x === '--output') { o.o = a[++i]; continue; }
    if (x === '-w' || x === '--write-out') { o.w = a[++i]; continue; }
    if (x === '-X' || x === '--request') { o.X = a[++i]; continue; }
    if (x === '-m' || x === '--max-time' || x === '--connect-timeout') { o.m = +a[++i]; continue; }
    if (x === '--resolve') { o.resolve = a[++i]; continue; }
    if (x === '-c' || x === '--cookie-jar' || x === '-A' || x === '-u' || x === '-d' || x === '--data') { i++; continue; }
    if (x === '--head') { o.I = true; continue; }
    if (x === '--silent') { o.s = true; continue; } if (x === '--insecure') { o.k = true; continue; } if (x === '--location') { o.L = true; continue; } if (x === '--verbose') { o.v = true; continue; } if (x === '--include') { o.i = true; continue; } if (x === '--fail' || x === '-f' || x === '--http1.1' || x === '--compressed') continue;
    if (/^-[IisSvkLf]+$/.test(x)) { for (const ch of x.slice(1)) { if (ch === 'I') o.I = true; if (ch === 'i') o.i = true; if (ch === 's') o.s = true; if (ch === 'v') o.v = true; if (ch === 'k') o.k = true; if (ch === 'L') o.L = true; } continue; }
    if (x.startsWith('-')) return { err: `curl: option ${x}: is unknown\ncurl: try 'curl --help' or 'curl --manual' for more information`, code: 2 };
    url = x;
  }
  if (!url) return { err: "curl: try 'curl --help' or 'curl --manual' for more information", code: 2 };
  if (!/^https?:\/\//.test(url)) url = 'http://' + url;
  let resolveTo = null; if (o.resolve) { const p = o.resolve.split(':'); resolveTo = p[2]; }
  let r = HA.httpRequest(L, S.hn, url, { method: o.I ? 'HEAD' : o.X || 'GET', hdrs: o.H, cookies: o.b, hostHdr: o.H.host, resolveTo });
  let hops = 0; const chain = [];
  while (o.L && r && !r.err && r.redirect && hops < 5) { chain.push(r); hops++; r = HA.httpRequest(L, S.hn, r.redirect, { method: o.I ? 'HEAD' : 'GET', hdrs: o.H, cookies: o.b, resolveTo }); }
  const m = String(url).match(/^https?:\/\/([^/:]+)(?::(\d+))?/); const host = m[1]; const port = m[2] || (url.startsWith('https') ? 443 : 80);
  if (r.err) {
    HA.emit(L, 'curl', { host: S.hn, url, err: r.err });
    const ip = r.ip || host;
    const msg = r.err === 'resolve' ? `curl: (6) Could not resolve host: ${host}` : r.err === 'timeout' ? `curl: (28) Failed to connect to ${host} port ${port} after ${o.m ? o.m * 1000 : 3002} ms: Timeout was reached` : r.err === 'ssl' ? `curl: (35) OpenSSL/3.5.1: error:0A00010B:SSL routines::wrong version number` : r.err === 'badurl' ? 'curl: (3) URL rejected: Malformed input to a URL function' : `curl: (7) Failed to connect to ${host} port ${port} after 0 ms: Could not connect to server`;
    if (r.err === 'timeout') HA.step(L, 2);
    return { err: o.s && !a.includes('-S') && !a.includes('-sS') ? (r.err === 'resolve' || true ? msg : '') : msg, code: r.err === 'resolve' ? 6 : r.err === 'timeout' ? 28 : r.err === 'ssl' ? 35 : 7 };
  }
  const isTls = url.startsWith('https');
  if (isTls && !o.k && host !== HA.NAME && !/^www\./.test(host)) { HA.emit(L, 'curl', { host: S.hn, url, err: 'cert' }); return { err: `curl: (60) SSL: no alternative certificate subject name matches target host name '${host}'\nMore details here: https://curl.se/docs/sslcerts.html\n\ncurl failed to verify the legitimacy of the server and therefore could not\nestablish a secure connection to it. To learn more about this situation and\nhow to fix it, please visit the webpage mentioned above.`, code: 60 }; }
  const h2 = isTls && r.alpn && /h2/.test(r.alpn) && r.via;
  const status = h2 ? `HTTP/2 ${r.code}` : `HTTP/1.1 ${r.code} ${HA.HTTP_TXT[r.code] || ''}`.trim();
  const headLines = [status, ...r.hdrs.map(([k, v]) => `${h2 ? lc(k) : k}: ${v}`)];
  HA.emit(L, 'curl', { host: S.hn, url, code: r.code, via: r.via, server: r.srvHost || r.server, be: r.be, fe: r.fe, hdrs: r.hdrs, cookies: o.b, chain: chain.map(c => c.code), tls: isTls, h2: !!h2, ip: m[1] });
  let out = '';
  if (o.v) { out += `*   Trying ${HA.resolver(L, S.hn)(host) || host}:${port}...\n* Connected to ${host} (${HA.resolver(L, S.hn)(host) || host}) port ${port}\n`; if (isTls) out += `* ALPN: curl offers h2,http/1.1\n* TLSv1.3 (OUT), TLS handshake, Client hello (1):\n* SSL connection using TLSv1.3 / TLS_AES_256_GCM_SHA384 / x25519 / RSASSA-PSS\n* ALPN: server accepted ${h2 ? 'h2' : 'http/1.1'}\n* Server certificate:\n*  subject: CN=${HA.NAME}\n*  issuer: C=US; O=Let's Encrypt; CN=R12\n*  SSL certificate verify ok.\n`; out += `> ${o.I ? 'HEAD' : o.X || 'GET'} ${url.replace(/^https?:\/\/[^/]+/, '') || '/'} HTTP/${h2 ? '2' : '1.1'}\n> Host: ${o.H.host || host}\n> User-Agent: curl/8.14.1\n> Accept: */*\n${Object.entries(o.b).length ? '> Cookie: ' + Object.entries(o.b).map(([k, v]) => k + '=' + v).join('; ') + '\n' : ''}>\n` + headLines.map(l => '< ' + l).join('\n') + '\n<\n'; }
  if (o.I || o.i) { if (!o.v) out += (o.L && chain.length ? chain.map(c => [`HTTP/1.1 ${c.code} ${HA.HTTP_TXT[c.code]}`, ...c.hdrs.map(([k, v]) => `${k}: ${v}`)].join('\n') + '\n\n').join('') : '') + headLines.join('\n') + '\n'; }
  if (!o.I) out += r.body;
  if (o.o) { if (o.o !== '/dev/null') writeFile(S, o.o, r.body); out = o.v ? out : ''; if (o.I || o.i) out = headLines.join('\n') + '\n'; }
  if (o.w) out += o.w.replace(/%\{http_code\}/g, r.code).replace(/%\{remote_ip\}/g, HA.resolver(L, S.hn)(host)).replace(/%\{time_total\}/g, '0.00' + (3 + HA.hash(url + L.t) % 6) + '412').replace(/%\{redirect_url\}/g, r.redirect || '').replace(/\\n/g, '\n');
  return { out: out.replace(/\n$/, '') };
};

/* ====================================================================== systemd */
const fullDate = (L, t) => { const d = new Date((L.t0 + t + 3600) * 1000); return `${HA.DAY[d.getUTCDay()]} ${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} CET`; };
const ago = s => { s = Math.max(0, Math.round(s)); if (s < 60) return `${s}s ago`; if (s < 3600) return `${Math.floor(s / 60)}min ${s % 60}s ago`; if (s < 86400) return `${Math.floor(s / 3600)}h ${Math.floor(s % 3600 / 60)}min ago`; return `${Math.floor(s / 86400)} day${s >= 172800 ? 's' : ''} ${Math.floor(s % 86400 / 3600)}h ago`; };
function journalLines(S, unit, n) {
  const L = S.L, h = D(S);
  const sel = h.log.filter(x => !unit || x[3] === unit || (unit === 'keepalived' && /^Keepalived/.test(x[1])) || (unit === 'haproxy' && /^haproxy/.test(x[1])));
  const rows = (n ? sel.slice(-n) : sel).map(x => `${HA.sysDate(L, x[0] - L.t)} ${S.hn} ${x[1]}: ${x[2]}`);
  return rows;
}
function statusText(S, unit) {
  const L = S.L, h = D(S), u = h.svc[unit], U = HA.UNITS[unit];
  if (!u || !U) return { err: `Unit ${unit}.service could not be found.`, code: 4 };
  const dot = u.active === 'active' ? '●' : u.active === 'failed' ? '×' : '○';
  const en = u.enabled ? 'enabled' : 'disabled';
  const lines = [`${dot} ${unit}.service - ${U.desc}`, `     Loaded: loaded (${U.file}; ${en}; preset: enabled)`];
  if (u.active === 'active') lines.push(`     Active: active (${U.oneshot ? 'exited' : 'running'}) since ${fullDate(L, u.since)}; ${ago(L.t - u.since)}`);
  else if (u.active === 'failed') lines.push(`     Active: failed (Result: ${u.result || 'exit-code'}) since ${fullDate(L, u.since)}; ${ago(L.t - u.since)}`);
  else { lines.push(`     Active: inactive (dead)${u.since && unit !== 'keepalived' ? '' : ''}`); if (u.cond) lines.push(`  Condition: start condition unmet at ${fullDate(L, u.since)}; ${ago(L.t - u.since)}`, '             └─ ConditionFileNotEmpty=/etc/keepalived/keepalived.conf was not met'); }
  if (U.doc) lines.push(`       Docs: ${U.doc}`);
  if (u.active === 'active' && !U.oneshot) {
    const pid = u.pid || 1000;
    if (unit === 'haproxy' && h.hap) lines.push(`   Main PID: ${h.hap.master} (haproxy)`, '     Status: "Ready."', '      Tasks: 9 (limit: 4645)', '     Memory: 15.8M (peak: 17.2M)', '        CPU: 1.204s', '     CGroup: /system.slice/haproxy.service', `             ├─${h.hap.master} /usr/sbin/haproxy -Ws -f /etc/haproxy/haproxy.cfg -p /run/haproxy.pid -S /run/haproxy-master.sock`, `             └─${h.hap.pid} /usr/sbin/haproxy -Ws -f /etc/haproxy/haproxy.cfg -p /run/haproxy.pid -S /run/haproxy-master.sock`);
    else if (unit === 'keepalived' && h.ka) lines.push(`   Main PID: ${h.ka.pid} (keepalived)`, '      Tasks: 2 (limit: 4645)', '     Memory: 3.1M (peak: 3.6M)', '        CPU: 412ms', '     CGroup: /system.slice/keepalived.service', `             ├─${h.ka.pid} /usr/sbin/keepalived --dont-fork`, `             └─${h.ka.vpid} /usr/sbin/keepalived --dont-fork`);
    else lines.push(`   Main PID: ${pid} (${unit === 'mariadb' ? 'mariadbd' : unit === 'ssh' ? 'sshd' : unit})`, `      Tasks: ${unit === 'materiel' ? 9 : 3} (limit: 4645)`, `     Memory: ${unit === 'materiel' ? '412.6M' : '6.2M'}`, '        CPU: 2.311s', `     CGroup: /system.slice/${unit}.service`);
  }
  const jl = journalLines(S, unit, 10);
  if (jl.length) lines.push('', ...jl);
  return { out: lines.join('\n'), code: u.active === 'active' ? 0 : 3 };
}
CMDS.systemctl = (S, a) => {
  const L = S.L, h = D(S);
  const opt = a.filter(x => x.startsWith('-')); const args = a.filter(x => !x.startsWith('-'));
  const verb = args[0] || 'list-units'; const units = args.slice(1).map(u => u.replace(/\.service$/, ''));
  const quiet = opt.includes('--quiet') || opt.includes('-q'); const now = opt.includes('--now');
  if (verb === 'status') { if (!units.length) return { out: `● ${S.hn}\n    State: running\n    Units: 312 loaded (incl. loaded aliases)\n     Jobs: 0 queued\n   Failed: ${Object.values(h.svc).filter(u => u.active === 'failed').length} units\n    Since: ${fullDate(L, h.boot)}; ${ago(L.t - h.boot)}` }; const outs = units.map(u => statusText(S, u)); return { out: outs.map(o => o.out || o.err).join('\n\n'), code: Math.max(...outs.map(o => o.code || 0)) }; }
  if (verb === 'is-active') { const r = units.map(u => h.svc[u] ? (h.svc[u].active === 'active' ? 'active' : h.svc[u].active === 'failed' ? 'failed' : 'inactive') : 'inactive'); return { out: quiet ? '' : r.join('\n'), code: r.every(x => x === 'active') ? 0 : 3 }; }
  if (verb === 'is-enabled') { const r = units.map(u => h.svc[u] ? (h.svc[u].enabled ? 'enabled' : 'disabled') : null); if (r.some(x => x == null)) return { err: `Failed to get unit file state for ${units[r.indexOf(null)]}.service: No such file or directory`, code: 1 }; return { out: quiet ? '' : r.join('\n'), code: r.every(x => x === 'enabled') ? 0 : 1 }; }
  if (verb === 'is-failed') { const r = units.map(u => h.svc[u] && h.svc[u].active === 'failed' ? 'failed' : 'active'); return { out: quiet ? '' : r.join('\n'), code: r.some(x => x === 'failed') ? 0 : 1 }; }
  if (verb === 'daemon-reload') return { out: '' };
  if (verb === 'list-units' || verb === '--failed') { const rows = Object.entries(h.svc).filter(([, u]) => !opt.includes('--failed') || u.active === 'failed').map(([n, u]) => `  ${(n + '.service').padEnd(28)} loaded ${u.active.padEnd(8)} ${(u.active === 'active' ? (HA.UNITS[n] && HA.UNITS[n].oneshot ? 'exited' : 'running') : u.active === 'failed' ? 'failed' : 'dead').padEnd(7)} ${HA.UNITS[n] ? HA.UNITS[n].desc : n}`); return { out: `  UNIT                         LOAD   ACTIVE   SUB     DESCRIPTION\n${rows.join('\n')}\n\nLegend: LOAD   → Reflects whether the unit definition was properly loaded.\n        ACTIVE → The high-level unit activation state, i.e. generalization of SUB.\n        SUB    → The low-level unit activation state, values depend on unit type.\n\n${rows.length} loaded units listed.` }; }
  if (['start', 'stop', 'restart', 'reload', 'enable', 'disable', 'try-restart', 'reload-or-restart'].includes(verb)) {
    if (!units.length) return { err: `Too few arguments.`, code: 1 };
    const out = [], errs = []; let code = 0;
    for (const u of units) {
      const v = verb === 'reload-or-restart' ? (HA.UNITS[u] && HA.UNITS[u].reload && h.svc[u] && h.svc[u].active === 'active' ? 'reload' : 'restart') : verb === 'try-restart' ? (h.svc[u] && h.svc[u].active === 'active' ? 'restart' : null) : verb;
      if (!v) continue;
      const r = HA.svcAction(L, S.hn, u, v); if (r.out) out.push(r.out); if (r.err) { errs.push(r.err); code = r.code || 1; }
      if (now && (v === 'enable' || v === 'disable') && !r.err) { const r2 = HA.svcAction(L, S.hn, u, v === 'enable' ? 'start' : 'stop'); if (r2.err) { errs.push(r2.err); code = r2.code || 1; } }
    }
    return { out: out.join('\n'), err: errs.join('\n') || undefined, code };
  }
  return { err: `Unknown command verb '${verb}', expected one of: start, stop, restart, reload, status, enable, disable, is-active, is-enabled, daemon-reload, list-units.`, code: 1 };
};
CMDS.journalctl = (S, a) => {
  let unit = null, n = null, follow = false, grepq = null;
  for (let i = 0; i < a.length; i++) { const x = a[i];
    if (x === '-u' || x === '--unit') unit = (a[++i] || '').replace(/\.service$/, '');
    else if (/^-[xe]*u$/.test(x)) unit = (a[++i] || '').replace(/\.service$/, '');
    else if (x.startsWith('--unit=')) unit = x.slice(7).replace(/\.service$/, '');
    else if (x === '-n' || x === '--lines') n = +a[++i];
    else if (/^-n\d+$/.test(x)) n = +x.slice(2);
    else if (x === '-f' || x === '--follow') follow = true;
    else if (x === '-e' || x === '-xe' || x === '-x') n = n || 30;
    else if (x === '-g' || x === '--grep') grepq = a[++i];
    else if (x === '--since' || x === '-S' || x === '-p' || x === '-o') i++;
  }
  if (follow) HA.step(S.L, 3);
  let rows = journalLines(S, unit, null);
  if (grepq) { let re; try { re = new RegExp(grepq, 'i'); } catch (e) { re = /$^/; } rows = rows.filter(l => re.test(l)); }
  if (n || follow) rows = rows.slice(-(n || 10));
  if (!rows.length) return { out: '-- No entries --' };
  return { out: rows.join('\n') + (follow ? '\n^C' : '') };
};

/* ====================================================================== HAProxy */
CMDS.haproxy = only((S, a) => {
  const L = S.L;
  if (a.includes('-v') || a.includes('-vv') || a.includes('--version')) return { out: `HAProxy version ${HA.VER.hap} 2025/06/09 - https://haproxy.org/\nStatus: long-term supported branch - will stop receiving fixes around Q2 2029.\nKnown bugs: http://www.haproxy.org/bugs/bugs-3.0.11.html\nRunning on: Linux ${HA.VER.kernel} #1 SMP PREEMPT_DYNAMIC Debian 6.12.57-1 (2025-11-05) x86_64` + (a.includes('-vv') ? '\nBuild options :\n  TARGET  = linux-glibc\n  CC      = x86_64-linux-gnu-gcc\n  OPTIONS = USE_OPENSSL=1 USE_LUA=1 USE_SLZ=1 USE_SYSTEMD=1 USE_OT=1 USE_QUIC=1 USE_PROMEX=1 USE_PCRE2=1 USE_PCRE2_JIT=1 USE_QUIC_OPENSSL_COMPAT=1\n\nBuilt with OpenSSL version : OpenSSL 3.5.1 1 Jul 2025\nRunning on OpenSSL version : OpenSSL 3.5.1 1 Jul 2025\nAvailable polling systems :\n      epoll : pref=300,  test result OK' : '') };
  const files = []; let check = false, quiet = false, verb = false;
  for (let i = 0; i < a.length; i++) { if (a[i] === '-f') files.push(a[++i]); else if (a[i] === '-c') check = true; else if (a[i] === '-q') quiet = true; else if (a[i] === '-V') verb = true; else if (a[i].startsWith('-f') && a[i].length > 2) files.push(a[i].slice(2)); }
  if (!check) return { err: `[ALERT]    (${L.pid + 3}) : (simulateur) HAProxy se lance par systemd : « systemctl start haproxy ». Pour valider : haproxy -c -f /etc/haproxy/haproxy.cfg`, code: 1 };
  if (!files.length) return { err: `[ALERT]    (${L.pid + 3}) : No configuration file specified. Use -f <file>.\nUsage : haproxy [-f <cfgfile|cfgdir>]* [ -vdVD ] [ -n <maxconn> ] [ -N <maxpconn> ]`, code: 1 };
  const pid = L.pid + 3; const out = [];
  let errs = [], warns = [], listeners = 0;
  for (const f of files) { const r = HA.hapCheck(L, S.hn, abs(S, f)); if (r.missing) return { err: `[NOTICE]   (${pid}) : haproxy version is ${HA.VER.hap}\n[NOTICE]   (${pid}) : path to executable is /usr/sbin/haproxy\n[ALERT]    (${pid}) : config : Cannot open configuration file/directory ${f} : No such file or directory`, code: 1 }; errs = errs.concat(r.errs); warns = warns.concat(r.warns); listeners += r.listeners; }
  HA.emit(L, 'hapcheck', { host: S.hn, ok: !errs.length && listeners > 0, sha: HA.sha256(HA.fileOf(L, S.hn, abs(S, files[0])) || '') });
  const head = `[NOTICE]   (${pid}) : haproxy version is ${HA.VER.hap}\n[NOTICE]   (${pid}) : path to executable is /usr/sbin/haproxy`;
  for (const w of warns) out.push(`[WARNING]  (${pid}) : config : ${w}`);
  if (errs.length) { for (const e of errs) out.push(`[ALERT]    (${pid}) : config : ${e}`); out.push(`[ALERT]    (${pid}) : config : Fatal errors found in configuration.`); return { err: head + '\n' + out.join('\n'), code: 1 }; }
  if (!listeners) return { err: (out.length ? head + '\n' + out.join('\n') + '\n' : '') + 'Configuration file has no error but will not start (no listener) => exit(2).', code: 2 };
  if (quiet) return { out: '' };
  // comme l'outil réel : silence quand tout va bien, sauf avec -V
  return { out: (warns.length ? head + '\n' + out.join('\n') + '\n' : '') + (verb ? 'Configuration file is valid' : '(aide) Pas d\'erreur signalée : le fichier est valide. HAProxy se tait quand tout va bien ; ajoute -V pour qu\'il l\'écrive.') };
}, isLb);

// socket d'administration (CLI de l'API d'exécution)
function sockCmd(S, line) {
  const L = S.L, h = D(S), hap = h.hap;
  const w = line.trim().split(/\s+/); const c = w.join(' ');
  const srvOf = id => { const [be, sv] = String(id || '').split('/'); if (!be || !sv) return { err: 'Require \'backend/server\'.\n' }; if (!hap.cfg.px[be] || hap.cfg.px[be].type === 'frontend') return { err: 'No such backend.\n' }; const s = hap.srv[be + '/' + sv]; if (!s) return { err: 'No such server.\n' }; return { s }; };
  const adminOnly = () => hap.sock && hap.sock.level !== 'admin' ? 'Permission denied\n' : null;
  if (!c) return '';
  if (c === 'help' || c === '?') return 'The following commands are valid at this level:\n  add server <bk>/<srv>                   : create a new server\n  del server <bk>/<srv>                   : remove a dynamically added server\n  disable health                          : disable health checks\n  disable server (DEPRECATED)             : disable a server for maintenance (use \'set server\' instead)\n  enable health                           : enable health checks\n  enable server  (DEPRECATED)             : enable a disabled server (use \'set server\' instead)\n  help [<command>]                        : list matching or all commands\n  set server <bk>/<srv> [opts]            : change a server\'s state, weight, address or ssl\n  show backend                            : list backends in the current running config\n  show info [desc|json|typed|float]*      : report information about the running process\n  show servers conn [<backend>]           : dump server connections status (all or for a single backend)\n  show servers state [<backend>]          : dump volatile server information (all or for a single backend)\n  show stat [desc|json|no-maint|typed|up]*: report counters for each proxy and server\n  quit                                    : disconnect\n';
  if (c === 'show info') { const up = L.t - hap.since; return `Name: HAProxy\nVersion: ${HA.VER.hap}\nRelease_date: 2025/06/09\nNbthread: 2\nNbproc: 1\nProcess_num: 1\nPid: ${hap.pid}\nUptime: ${Math.floor(up / 86400)}d ${pad(Math.floor(up % 86400 / 3600))}h${pad(Math.floor(up % 3600 / 60))}m${pad(up % 60)}s\nUptime_sec: ${up}\nMemmax_MB: 0\nPoolAlloc_bytes: 1914560\nUlimit-n: 524315\nMaxsock: 524315\nMaxconn: 262118\nHard_maxconn: 262118\nCurrConns: ${Object.values(hap.srv).reduce((x, s) => x + s.scur, 0) + 4}\nCumConns: ${Object.values(hap.fe).reduce((x, f) => x + f.stot, 0)}\nCumReq: ${Object.values(hap.fe).reduce((x, f) => x + f.req, 0)}\nMaxSslConns: 0\nCurrSslConns: 0\nSslFrontendKeyRate: 0\nRun_queue: 1\nIdle_pct: 99\nnode: ${S.hn}\nStopping: 0\nJobs: 9\nListeners: ${Object.values(hap.cfg.px).reduce((x, p) => x + p.binds.length, 0)}\nActivePeers: 0\nConnectedPeers: 0\nDroppedLogs: 0\nBusyPolling: 0\nFailedResolutions: 0\nTotalBytesOut: 18734922\nBytesOutRate: 31244\n\n`; }
  if (/^show stat/.test(c)) { let csv = HA.statCsv(L, S.hn); if (/no-maint/.test(c)) csv = csv.split('\n').filter(l => !/,MAINT,/.test(l)).join('\n'); if (/\bup\b/.test(c)) csv = csv.split('\n').filter(l => l.startsWith('#') || /,(UP|OPEN|no check)/.test(l)).join('\n'); HA.emit(L, 'showstat', { host: S.hn }); return csv + '\n'; }
  if (/^show servers state/.test(c)) {
    const only = w[3]; if (only && (!hap.cfg.px[only] || hap.cfg.px[only].type === 'frontend')) return `Can't find backend.\n`;
    const out = ['1', '# be_id be_name srv_id srv_name srv_addr srv_op_state srv_admin_state srv_uweight srv_iweight srv_time_since_last_change srv_check_status srv_check_result srv_check_health srv_check_state srv_agent_state bk_f_forced_id srv_f_forced_id srv_fqdn srv_port srvrecord srv_use_ssl srv_check_port srv_check_addr srv_agent_addr srv_agent_port'];
    let bid = 0; for (const name of hap.cfg.order) { const P = hap.cfg.px[name]; bid++; if (P.type === 'frontend' || (only && only !== name)) continue; let sid = 0; for (const s of Object.values(hap.srv).filter(x => x.be === name)) { sid++; const adm = (s.admin.maint ? 1 : 0) | (s.admin.drain ? 8 : 0); const health = s.op === 'UP' ? s.rise + s.fall - 1 - s.koc : s.okc; const chkres = s.op === 'UP' ? 3 : 1; out.push(`${bid} ${name} ${sid} ${s.name} ${s.ip} ${s.op === 'UP' && !s.admin.maint ? 2 : 0} ${adm} ${s.weight} ${s.iweight} ${Math.round(L.t - s.lastchg)} ${s.check ? (s.op === 'UP' ? 6 : 7) : 1} ${s.check ? chkres : 0} ${s.check ? health : 0} ${s.check ? 6 : 0} 0 0 0 - ${s.port} - 0 0 - - 0`); } }
    HA.emit(L, 'showstate', { host: S.hn }); return out.join('\n') + '\n\n';
  }
  if (/^show servers conn/.test(c)) { const out = ['# bkname/svname bkid/svid addr port - purge_delay used_cur used_max need_est unsafe_nb safe_nb idle_lim idle_cur idle_per_thr[2]']; let bid = 0; for (const name of hap.cfg.order) { bid++; const P = hap.cfg.px[name]; if (P.type === 'frontend') continue; let sid = 0; for (const s of Object.values(hap.srv).filter(x => x.be === name)) { sid++; out.push(`${name}/${s.name} ${bid}/${sid} ${s.ip} ${s.port} - 5000 ${s.scur} ${Math.max(s.smax, s.scur)} ${s.scur} 0 ${Math.min(4, s.scur)} -1 ${Math.min(4, s.scur)} ${Math.ceil(s.scur / 2)} ${Math.floor(s.scur / 2)}`); } } HA.emit(L, 'showconn', { host: S.hn, scur: Object.fromEntries(Object.values(hap.srv).map(s => [s.be + '/' + s.name, s.scur])) }); return out.join('\n') + '\n\n'; }
  if (c === 'show backend') return '# name\n' + hap.cfg.order.filter(n => hap.cfg.px[n].type !== 'frontend').join('\n') + '\nMASTER\n\n';
  if (/^set server /.test(c)) {
    const e = adminOnly(); if (e) return e;
    const r = srvOf(w[2]); if (r.err) return r.err; const s = r.s;
    if (w[3] === 'state') {
      const st = w[4]; if (!['ready', 'drain', 'maint'].includes(st)) return "'set server <srv> state' expects 'ready', 'drain' and 'maint'.\n";
      const was = HA.srvStatus(s);
      if (st === 'ready') { s.admin.maint = false; s.admin.drain = false; if (was === 'MAINT' && s.check) { s.op = 'DOWN'; s.okc = 0; s.koc = 0; s.next = L.t; s.lastchg = L.t; s.downSince = L.t; } }
      if (st === 'drain') { s.admin.drain = true; s.admin.maint = false; }
      if (st === 'maint') { s.admin.maint = true; s.admin.drain = false; s.lastchg = L.t; }
      const msg = st === 'maint' ? `Server ${s.be}/${s.name} is going DOWN for maintenance. ${HA.activeCount(hap, s.be)} active and 0 backup servers left. ${s.scur} sessions active, 0 requeued, 0 remaining in queue.` : st === 'drain' ? `Server ${s.be}/${s.name} enters drain state.` : `Server ${s.be}/${s.name} is ${s.check && was === 'MAINT' ? 'leaving forced maintenance but is not yet UP (health checks pending)' : 'UP/READY (leaving forced maintenance)'}.`;
      HA.log(L, S.hn, `haproxy[${hap.pid}]`, `[WARNING]  (${hap.pid}) : ${msg}`, 'haproxy');
      HA.emit(L, 'setstate', { host: S.hn, srv: s.be + '/' + s.name, st, scur: s.scur, web: HA.byIp(s.ip) });
      return '\n';
    }
    if (w[3] === 'weight') { const v = w[4] || ''; const m = v.match(/^(\d+)(%)?$/); if (!m) return 'Require <weight> or <weight%>.\n'; const n = m[2] ? Math.round(s.iweight * +m[1] / 100) : +m[1]; if (n > 256) return 'Absolute weight can only be between 0 and 256 inclusive.\n'; s.weight = n; HA.emit(L, 'setweight', { host: S.hn, srv: s.be + '/' + s.name, w: n }); return '\n'; }
    if (w[3] === 'health') { const st = w[4]; if (st === 'up') { s.op = 'UP'; s.koc = 0; } else if (st === 'down') { s.op = 'DOWN'; } else return "'set server <srv> health' expects 'up', 'stopping', or 'down'.\n"; return '\n'; }
    if (w[3] === 'addr') { if (!HA.isIp(w[4] || '')) return `Invalid addr '${w[4] || ''}'.\n`; s.ip = w[4]; if (w[5] === 'port') s.port = +w[6]; return `IP changed from '${s.ip}' to '${w[4]}', no need to change the port by 'stats socket' command\n`; }
    return "'set server <srv>' only supports 'agent', 'health', 'state', 'weight', 'addr', 'fqdn', 'check-addr', 'check-port', 'agent-addr', 'agent-port', 'agent-send' and 'ssl'.\n";
  }
  if (/^(disable|enable) server /.test(c)) { const e = adminOnly(); if (e) return e; const r = srvOf(w[2]); if (r.err) return r.err; if (w[0] === 'disable') { r.s.admin.maint = true; r.s.lastchg = L.t; } else { r.s.admin.maint = false; if (r.s.check) { r.s.op = 'DOWN'; r.s.okc = 0; r.s.next = L.t; } } HA.emit(L, 'setstate', { host: S.hn, srv: r.s.be + '/' + r.s.name, st: w[0] === 'disable' ? 'maint' : 'ready', scur: r.s.scur, web: HA.byIp(r.s.ip) }); return '\n'; }
  if (/^(disable|enable) health /.test(c)) { const e = adminOnly(); if (e) return e; const r = srvOf(w[2]); if (r.err) return r.err; r.s.chkOff = w[0] === 'disable'; if (!r.s.chkOff) { r.s.check = true; r.s.next = L.t; } return '\n'; }
  if (/^add server /.test(c)) {
    const e = adminOnly(); if (e) return e;
    const [be, sv] = String(w[2] || '').split('/'); if (!be || !sv) return "'server' expects <name> and <addr>[:<port>] as arguments.\n";
    const P = hap.cfg.px[be]; if (!P || P.type === 'frontend') return 'No such backend.\n';
    if (hap.srv[be + '/' + sv]) return `Already exists a server with the same name in backend.\n`;
    if (!['roundrobin', 'leastconn', 'first', 'random'].includes(P.balance.replace(/\(.*$/, ''))) return `Backend must use a dynamic load balancing to support dynamic servers.\n`;
    const am = String(w[3] || '').match(/^([^:]+)(?::(\d+))?$/); if (!am || !HA.isIp(am[1])) return `'server ${sv}' : invalid address: '${w[3] || ''}'\n`;
    const toks = w.slice(4); const errs = []; const opts = {};
    for (let i = 0; i < toks.length; i++) { const x = toks[i]; if (['check', 'backup', 'send-proxy', 'send-proxy-v2'].includes(x)) opts[x] = true; else if (['weight', 'cookie', 'inter', 'fall', 'rise', 'maxconn'].includes(x)) opts[x] = toks[++i]; else errs.push(`'server ${sv}' unknown keyword '${x}'.`); }
    if (errs.length) return errs[0] + '\n';
    hap.srv[be + '/' + sv] = { be, name: sv, ip: am[1], port: +(am[2] || 80), check: !!opts.check, inter: HA.timeVal(opts.inter || '2s') || 2, fall: +(opts.fall || 3), rise: +(opts.rise || 2), weight: +(opts.weight || 1), iweight: +(opts.weight || 1), cookie: opts.cookie || null, backup: !!opts.backup, op: 'UP', init: true, okc: 0, koc: 0, next: L.t, admin: { maint: true, drain: false }, chk: { st: opts.check ? 'INI' : null, code: null, desc: '', dur: 0 }, lastchg: L.t, downtime: 0, downSince: null, scur: 0, smax: 0, stot: 0, lbtot: 0, chkfail: 0, chkdown: 0, h5xx: 0, eresp: 0, econ: 0, dyn: true, chkOff: !!opts.check };
    HA.emit(L, 'addserver', { host: S.hn, srv: be + '/' + sv });
    return 'New server registered.\n';
  }
  if (/^del server /.test(c)) { const e = adminOnly(); if (e) return e; const r = srvOf(w[2]); if (r.err) return r.err; if (!r.s.admin.maint) return 'Only servers in maintenance mode can be deleted.\n'; if (!r.s.dyn) return 'Server is not dynamic and cannot be deleted.\n'; delete hap.srv[r.s.be + '/' + r.s.name]; return 'Server deleted.\n'; }
  if (c === 'quit') return '';
  return `Unknown command: '${w[0]}'\n\nThe following commands are valid at this level:\n  help [<command>]                        : list matching or all commands\n  prompt [help]                           : toggle interactive mode with prompt\n  quit                                    : disconnect\n  show info [desc|json|typed|float]*      : report information about the running process\n  show stat [desc|json|no-maint|typed|up]*: report counters for each proxy and server\n  …\n`;
}
CMDS.socat = only((S, a, stdin) => {
  const L = S.L, h = D(S); const args = a.filter(x => !/^-[dvu]+$/.test(x));
  const addrs = args.map(x => x.replace(/^unix(-connect|-client)?:/i, ''));
  const path = addrs.find(x => x.startsWith('/'));
  if (!path || !addrs.some(x => /^(stdio|-|stdin|readline)$/i.test(x))) return { err: `${HA.sysDate(L).replace(/^(\w+) (\d+) /, '2026/12/$2 ')} socat[${L.pid + 5}] E exactly 2 addresses required (there are ${args.length}); use option "-h" for help`, code: 1 };
  const ts = () => { const d = new Date((HA.now(L) + 3600) * 1000); return `${d.getUTCFullYear()}/${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`; };
  const sockPath = h.hap && h.hap.sock ? h.hap.sock.path : null;
  if (!h.hap || !HA.hapUp(L, S.hn) || path !== sockPath) return { err: `${ts()} socat[${L.pid + 5}] E connect(5, AF=1 "${path}", ${path.length + 2}): ${h.hap && path === sockPath ? 'Connection refused' : 'No such file or directory'}`, code: 1 };
  const lines = String(stdin || '').replace(/\n$/, '').split(/\n|;/).map(x => x.trim()).filter(Boolean);
  if (!lines.length) return { out: '' };
  const out = lines.map(l => sockCmd(S, l)).join('');
  return { out: out.replace(/\n$/, '') + (out.endsWith('\n\n') ? '\n' : '') };
}, isLb);

/* ====================================================================== keepalived, tcpdump */
CMDS.keepalived = only((S, a) => {
  const L = S.L;
  if (a.includes('-v') || a.includes('--version')) return { out: `Keepalived v${HA.VER.ka} (06/05,2025)\n\nCopyright(C) 2001-2025 Alexandre Cassen, <acassen@gmail.com>\n\nBuilt with kernel headers for Linux 6.12.27\nRunning on Linux ${HA.VER.kernel} #1 SMP PREEMPT_DYNAMIC Debian 6.12.57-1 (2025-11-05)\nDistro: Debian GNU/Linux 13 (trixie)` };
  if (!(a.includes('-t') || a.includes('--config-test'))) return { err: '(simulateur) keepalived se lance par systemd : « systemctl start keepalived ». Pour valider la configuration : keepalived -t', code: 1 };
  let file = '/etc/keepalived/keepalived.conf'; const fi = a.indexOf('-f'); if (fi >= 0) file = abs(S, a[fi + 1]);
  const text = HA.fileOf(L, S.hn, file);
  if (text == null) return { err: `Configuration file '${file}' is not a regular non executable file - skipping`, code: 1 };
  const r = HA.parseKa(text, { file });
  const extra = [];
  for (const sc of Object.values(r.cfg.scripts)) { const v = HA.scriptValid(L, S.hn, sc, r.cfg); if (!v.ok) extra.push(v.msg.split('\n')[0]); }
  if (!r.cfg.global.enable_script_security && Object.keys(r.cfg.scripts).length) extra.push("WARNING - default user 'keepalived_script' for script execution does not exist - please create.");
  HA.emit(L, 'katest', { host: S.hn, ok: r.ok });
  const all = [...r.errs, ...r.warns, ...extra];
  return { out: all.join('\n'), code: r.ok ? 0 : 1 };
}, isLb);
CMDS.tcpdump = only((S, a) => {
  const L = S.L, h = D(S);
  let c = null, iface = 'ens18', verbose = false; const expr = [];
  for (let i = 0; i < a.length; i++) { const x = a[i]; if (x === '-c') c = +a[++i]; else if (x === '-i') iface = a[++i]; else if (/^-[nNvlqtei]+$/.test(x)) { if (x.includes('v')) verbose = true; if (x.includes('i')) iface = a[++i]; } else expr.push(x); }
  const e = expr.join(' ');
  if (!/vrrp|proto 112|ip\[9\] *= *112|proto vrrp|ip proto 112/.test(e) && e) return { out: `tcpdump: verbose output suppressed, use -v[v]... for full protocol decode\nlistening on ${iface}, link-type EN10MB (Ethernet), snapshot length 262144 bytes\n(simulateur) seul le trafic VRRP est simulé : tcpdump -ni ens18 vrrp -c 4` };
  if (iface !== 'ens18' && iface !== 'any') return { err: `tcpdump: ${iface}: No such device exists\n(No such device exists)`, code: 1 };
  const n = c || 5; const lines = []; const seen = new Set(); let t = 0;
  for (let k = 0; k < 8 && lines.length < n; k++) {
    HA.step(L, 1); t++;
    for (const hn of Object.keys(L.H)) {
      const x = L.H[hn]; if (!x.ka || !x.up) continue;
      for (const [name, st] of Object.entries(x.ka.inst)) {
        if (st.state !== 'MASTER' || lines.length >= n) continue; const I = x.ka.cfg.inst[name];
        const src = I.unicastSrc || x.ip; let dst;
        if (I.peers.length) { if (hn === S.hn) dst = I.peers[0]; else if (I.peers.includes(h.ip)) dst = h.ip; else continue; } else dst = '224.0.0.18';
        seen.add(src);
        const us = String(100000 + lines.length % 2 * 400000 + HA.hash(src + L.t) % 300000).padStart(6, '0');
        lines.push(`${HA.clock(L)}.${us} IP ${verbose ? `(tos 0xc0, ttl 255, id ${HA.hash(src + L.t) % 60000}, offset 0, flags [none], proto VRRP (112), length 40)\n    ` : ''}${src} > ${dst}: VRRPv${I.version || 2}, Advertisement, vrid ${I.vrid}, prio ${st.prio}, ${I.version === 3 ? `intvl ${Math.round(I.advert * 100)}cs, length 12` : `authtype none, intvl ${I.advert}s, length 20`}${verbose && I.version !== 3 ? `, addrs: ${I.vips.map(v => v.split('/')[0]).join(',')}` : ''}`);
      }
    }
  }
  HA.emit(L, 'tcpdump', { host: S.hn, seen: [...seen] });
  const head = `tcpdump: verbose output suppressed, use -v[v]... for full protocol decode\nlistening on ${iface}, link-type EN10MB (Ethernet), snapshot length 262144 bytes`;
  return { out: `${verbose ? `tcpdump: listening on ${iface}, link-type EN10MB (Ethernet), snapshot length 262144 bytes` : head}\n${lines.join('\n')}${c ? '' : '\n^C'}\n${lines.length} packets captured\n${lines.length} packets received by filter\n0 packets dropped by kernel` };
}, isLb);
/* ====================================================================== scp et ssh entre nœuds */
const peers = (L, a, b) => { const A = L.H[a], B = L.H[b]; return !!A && !!B && (A.role === B.role || A.role === 'adm' || (A.role === 'lb' && B.role === 'app')); };
CMDS.scp = (S, a) => {
  const L = S.L; const args = a.filter(x => !/^-[pqrv]+$/.test(x)); const keep = a.some(x => /^-\w*p/.test(x));
  if (args.length < 2) return { err: 'usage: scp [-346ABCOpqRrsTv] [-c cipher] [-D sftp_server_path] [-F ssh_config]\n           [-i identity_file] [-J destination] [-l limit] [-o ssh_option]\n           [-P port] [-S program] [-X sftp_option] source ... target', code: 1 };
  const parse = s => { const m = s.match(/^(?:root@)?([\w.-]+):(.*)$/); if (!m) return { hn: S.hn, p: abs(S, s) }; const hn = m[1].replace(/\.aurora\.local$/, ''); return { hn, p: m[2].startsWith('/') ? m[2] : '/root/' + m[2], remote: true, raw: m[1] }; };
  const dst = parse(args[args.length - 1]); const out = [];
  for (const s of args.slice(0, -1)) {
    const src = parse(s);
    for (const x of [src, dst]) if (x.remote && !L.H[x.hn]) return { err: `ssh: Could not resolve hostname ${x.raw}: Name or service not known\nscp: Connection closed`, code: 255 };
    for (const x of [src, dst]) if (x.remote && (!L.H[x.hn].up)) return { err: `ssh: connect to host ${x.raw} port 22: No route to host\nscp: Connection closed`, code: 255 };
    for (const x of [src, dst]) if (x.remote && x.hn !== S.hn && !peers(L, S.hn, x.hn)) return { err: `root@${x.raw}: Permission denied (publickey).\nscp: Connection closed`, code: 255 };
    const sf = L.H[src.hn].files[src.p]; if (!sf) return { err: `scp: ${src.remote ? src.raw + ':' : ''}${src.p}: No such file or directory`, code: 1 };
    const DH = L.H[dst.hn]; let tp = dst.p.length > 1 ? dst.p.replace(/\/+$/, '') : dst.p; const dset = dirsOf(DH);
    if (dset.has(tp)) tp = tp.replace(/\/$/, '') + '/' + src.p.split('/').pop();
    if (!dset.has(tp.slice(0, tp.lastIndexOf('/')))) return { err: `scp: dest open "${tp}": No such file or directory\nscp: failed to upload file ${src.p} to ${tp}`, code: 1 };
    const old = DH.files[tp];
    DH.files[tp] = { body: sf.body, mode: sf.mode, owner: keep ? sf.owner : (old ? old.owner : 'root'), group: keep ? sf.group : (old ? old.group : 'root') };
    HA.emit(L, 'scp', { from: src.hn, to: dst.hn, path: tp });
    const name = src.p.split('/').pop(); const sz = sf.body.length;
    out.push(`${name.padEnd(48)}100% ${String(sz).padStart(5)}   ${(sz / 1024 / 0.4).toFixed(1)}KB/s   00:00`);
  }
  return { out: out.join('\n') };
};
CMDS.ssh = (S, a) => {
  const L = S.L; const args = a.filter(x => !/^-[tTq]+$/.test(x));
  const target = (args[0] || '').replace(/^root@/, '').replace(/\.aurora\.local$/, ''); const cmd = args.slice(1).join(' ');
  if (!target) return { err: 'usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-B bind_interface] [-b bind_address]\n           [-c cipher_spec] [-D [bind_address:]port] [-E log_file]\n           [-e escape_char] [-F configfile] [-I pkcs11] [-i identity_file]\n           destination [command [argument ...]]', code: 255 };
  if (!L.H[target]) return { err: `ssh: Could not resolve hostname ${target}: Name or service not known`, code: 255 };
  if (!L.H[target].up) return { err: `ssh: connect to host ${target} port 22: No route to host`, code: 255 };
  if (!peers(L, S.hn, target) && target !== S.hn) return { err: `root@${target}: Permission denied (publickey).`, code: 255 };
  if (!cmd) return { err: `(simulateur) Pas de session imbriquée : ouvre l'onglet ${target} si la mission le propose, ou passe la commande : ssh ${target} 'ip -br a'`, code: 1 };
  const S2 = { L, hn: target, cwd: '/root', code: 0, hd: null, sql: null };
  const r = runLine(S2, cmd); return { out: r.out, code: S2.code };
};
/* ====================================================================== fichiers calculés : agrégat, suivi des coupures */
HA.bondText = (L, n) => {
  const b = L.px.node[n].net.bond; if (!b) return null;
  const N = L.px.node[n], names = { 'balance-rr': 'load balancing (round-robin)', 'active-backup': 'fault-tolerance (active-backup)', 'balance-xor': 'load balancing (xor)', broadcast: 'fault-tolerance (broadcast)', '802.3ad': 'IEEE 802.3ad Dynamic link aggregation', 'balance-tlb': 'transmit load balancing', 'balance-alb': 'adaptive load balancing' };
  const up = e => HA.ethUp(L, n, e), mac = HA.HOSTS[n].mac, ad = b.mode === '802.3ad', first = b.slaves.find(up);
  const o = [`Ethernet Channel Bonding Driver: v${HA.VER.pvek}`, '', `Bonding Mode: ${names[b.mode]}`];
  if (ad || b.mode === 'balance-xor') o.push(`Transmit Hash Policy: ${b.hash} (${b.hash === 'layer2+3' ? 2 : b.hash === 'layer3+4' ? 1 : 0})`);
  if (b.mode === 'active-backup') o.push('Primary Slave: None', `Currently Active Slave: ${first || 'None'}`);
  o.push(`MII Status: ${first ? 'up' : 'down'}`, `MII Polling Interval (ms): ${b.miimon}`, 'Up Delay (ms): 0', 'Down Delay (ms): 0', 'Peer Notification Delay (ms): 0');
  if (ad) o.push('', '802.3ad info', 'LACP active: on', 'LACP rate: slow', 'Min links: 0', 'Aggregator selection policy (ad_select): stable');
  b.slaves.forEach((e, i) => { o.push('', `Slave Interface: ${e}`, `MII Status: ${up(e) ? 'up' : 'down'}`, `Speed: ${up(e) ? '10000 Mbps' : 'Unknown'}`, `Duplex: ${up(e) ? 'full' : 'Unknown'}`, `Link Failure Count: ${N.eth[e].fail}`, `Permanent HW addr: ${mac.slice(0, -1)}${e === 'eno1' ? '0' : '1'}`, 'Slave queue ID: 0'); if (ad) o.push(`Aggregator ID: ${up(e) ? 1 : i + 1}`); });
  return o.join('\n') + '\n';
};
const SUIVI = { OK: 'RETOUR', PANNE: 'PANNE', PARTIEL: 'ERREURS', LECTURE: 'LECTURE' };
HA.suiviRows = L => L.suivi.map((s, i) => { const d = new Date((L.t0 + s.t + 3600) * 1000), p = L.suivi[i - 1]; return { d: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`, k: i ? SUIVI[s.st] : 'DEBUT', st: s.st, code: s.code, dur: s.dur, after: p && p.st !== 'OK' ? p.dur : null, was: p && p.st }; });
HA.suiviText = L => HA.suiviRows(L).map(r => `${r.d}  ${r.k.padEnd(8)} ${r.st === 'PANNE' ? (r.code ? 'code ' + r.code : 'aucune reponse') : r.st === 'LECTURE' ? 'consultation seule' : r.st === 'PARTIEL' ? 'une partie des visites echoue' : 'code 200' + (r.after != null ? `, apres ${r.after} s` : '')}`).join('\n') + '\n';

/* ====================================================================== complétion */
const SUBS = { systemctl: ['status', 'start', 'stop', 'restart', 'reload', 'enable', 'disable', 'is-active', 'is-enabled'], ip: ['-br', 'addr', 'route', 'neigh', 'link'], journalctl: ['-u', '-n', '--no-pager', '-f'], haproxy: ['-c', '-f', '-v'] };
HA.SUBS = SUBS;
function complete(S, line) {
  if (S.sql) return null;
  const h = D(S), words = line.split(/\s+/), last = words[words.length - 1] || '', before = line.slice(0, line.length - last.length); let c;
  const two = words.slice(0, 2).join(' ');
  if (words.length === 1) c = Object.keys(CMDS).filter(x => !CMDS[x].only || CMDS[x].only(h)).concat(['nano']);
  else if (words[0] === 'systemctl' && words.length === 3) c = Object.keys(h.svc);
  else if (words.length === 3 && SUBS[two]) c = SUBS[two];
  else if (words.length === 2 && SUBS[words[0]] && !last.startsWith('/')) c = SUBS[words[0]];
  else if (/^-/.test(last)) c = [];
  else if (words[0] === 'qm') c = words.length === 3 ? HA.vmsOn(S.L, S.hn).map(([i]) => i) : HA.PVES;
  else if (words[0] === 'ha-manager') c = Object.keys(S.L.px.vm).map(i => 'vm:' + i).concat(HA.PVES, ['enable', 'disable']);
  else {
    const dir = last.includes('/') ? last.slice(0, last.lastIndexOf('/') + 1) : '', base = abs(S, dir || '.'), pre = base === '/' ? '/' : base + '/', names = new Set();
    for (const p of Object.keys(h.files)) if (p.startsWith(pre)) { const r = p.slice(pre.length); names.add(r.includes('/') ? r.split('/')[0] + '/' : r); }
    for (const d of dirsOf(h)) if (d.startsWith(pre) && d !== base) names.add(d.slice(pre.length).split('/')[0] + '/');
    if (h.role === 'adm' && base === '/root') names.add('suivi.log');
    c = [...names].map(n => dir + n); if (words[0] === 'ssh' || words[0] === 'scp') c = c.concat(Object.keys(S.L.H).filter(n => n !== S.hn).map(n => words[0] === 'scp' ? n + ':' : n));
  }
  const hits = c.filter(x => x.startsWith(last)); if (!hits.length) return null;
  let p = hits[0]; for (const x of hits) while (!x.startsWith(p)) p = p.slice(0, -1);
  if (p.length <= last.length && hits.length > 1) return null;
  return before + p + (hits.length === 1 && !/[/:]$/.test(p) ? ' ' : '');
}

/* ====================================================================== l'aide en français, à côté du vrai message */
const AIDE = [
  [/Broken pipe/, 'La machine ne répond plus : elle est éteinte ou en train de redémarrer. Rallume-la, ou patiente quelques secondes.'],
  [/no listener/, 'Le fichier est correct, mais aucune ligne bind n\'ouvre de porte : il manque un frontend.'],
  [/unknown keyword '(\S+)'/, 'Un mot n\'existe pas à cet endroit. Relis la ligne indiquée entre crochets : souvent une faute de frappe.'],
  [/unable to find required default_backend/, 'Le frontend envoie vers un backend qui n\'existe pas. Compare les deux noms, lettre par lettre.'],
  [/cannot bind|Cannot assign/, 'HAProxy veut écouter sur une adresse que cette machine ne porte pas.'],
  [/Job for haproxy.*failed/, 'HAProxy a refusé de démarrer. Lance haproxy -c -f /etc/haproxy/haproxy.cfg : il dira quelle ligne le gêne.'],
  [/Job for keepalived.*failed|Unknown keyword|Missing '[{}]'/, 'Le fichier de keepalived est mal écrit. keepalived -t donne la ligne ; vérifie aussi que chaque accolade ouverte est refermée.'],
  [/Job for mariadb.*failed/, 'MariaDB refuse son réglage. journalctl -u mariadb -n 5 montre le mot qu\'elle ne connaît pas.'],
  [/curl: \(7\)/, 'La machine répond, mais aucun programme n\'écoute sur ce port.'],
  [/curl: \(28\)/, 'Personne au bout : machine éteinte, ou adresse que personne ne porte.'],
  [/ERROR 1045|Access denied for user/, 'Mauvais nom, mauvais mot de passe, ou compte créé pour une autre adresse.'],
  [/ERROR 1290|--read-only/, 'Cette base est en lecture seule : c\'est voulu sur une copie. On écrit sur la principale.'],
  [/ERROR 1064/, 'Phrase SQL mal formée. L\'erreur est juste avant le morceau cité.'],
  [/No route to host/, 'La machine visée ne répond pas sur le réseau.'],
  [/Permission denied \(publickey\)/, 'Ce serveur n\'a pas la clé pour entrer là. Passe par l\'onglet de la machine, ou par poste-adm.'],
  [/bond-mode|unsupported keyword|bridge port .* does not exist/, 'Le fichier réseau contient un nom ou un mode inconnu. Rien n\'est perdu : corrige, puis relance ifreload -a.'],
  [/Unknown command: 'set'|No such server|No such backend/, 'Le nom doit être complet : be_app/srv-app01, tel qu\'il est écrit dans haproxy.cfg.'],
  [/command not found/, 'Cette commande n\'existe pas sur cette machine. Tape help pour voir la liste, et vérifie le nom du serveur dans l\'invite.'],
  [/No such file or directory/, 'Ce chemin n\'existe pas. Vérifie-le avec ls, ou complète avec Tab.'],
  [/not quorate|no quorum/, 'Le nœud n\'a plus la majorité des votes : il refuse toute modification.'],
];
const aide = out => { const m = AIDE.find(([re]) => re.test(out)); return m ? '\n(aide) ' + m[1] : ''; };

/* ====================================================================== schéma de la mission */
function drawTopo(svg, lab, L, sel, ROUTER, esc) {
  const e = esc || (s => String(s)), R = Object.keys(lab.routers || {});
  const box = (hn, x, y, role, ok, w = 132) => { const k = R.includes(hn), h = L.H[hn], up = h && h.up; return `<g class="bha-tn${k ? ' bha-tn-k' : ''}${sel === hn ? ' bha-tn-s' : ''}${!up ? ' bha-tn-off' : ok === false ? ' bha-tn-bad' : ''}"${k ? ` data-r="${hn}" tabindex="0" role="button" aria-label="Ouvrir le terminal de ${hn}"` : ''}><rect x="${x - w / 2}" y="${y - 21}" width="${w}" height="42" rx="9"/><text x="${x}" y="${y - 3}" text-anchor="middle" class="bha-tn-n">${e(hn)}</text><text x="${x}" y="${y + 13}" text-anchor="middle" class="bha-tn-r">${e(up ? role : 'éteinte')}</text></g>`; };
  const ln = (x1, y1, x2, y2, c) => `<path d="M${x1} ${y1}L${x2} ${y2}" class="bha-l bha-l-${c}"/>`;
  let s = '';
  if (lab.n === 1 || lab.n === 7) {
    const q = HA.quorum(L), X = { pve01: 135, pve02: 380, pve03: 625 }, SX = { 'sw-serv1': 270, 'sw-serv2': 490 };
    s += `<text x="12" y="20" class="bha-tl">Votes : ${q.votes} sur 3 · ${q.quorate ? 'majorité tenue' : 'plus de majorité'}</text>`;
    for (const w in SX) s += `<g class="bha-sw${L.px.sw[w] ? '' : ' off'}"><rect x="${SX[w] - 62}" y="30" width="124" height="30" rx="6"/><text x="${SX[w]}" y="50" text-anchor="middle">${w}</text></g>`;
    s += `<path d="M332 45H428" class="bha-l bha-l-stk"/>`;
    for (const n of HA.PVES) { const N = L.px.node[n], x = X[n], sl = HA.slaves(L, n); for (const [i, c] of ['eno1', 'eno2'].entries()) s += ln(x - 22 + i * 44, 109, SX[HA.SW_OF[c]] + (x < 380 ? -12 : x > 380 ? 12 : 0), 60, HA.ethUp(L, n, c) ? sl.includes(c) ? 'on' : 'idle' : 'ko'); s += box(n, x, 130, N.net.bond ? `bond0 · ${N.maint ? 'maintenance' : 'deux câbles'}` : 'un seul câble utile', !!N.net.bond && !N.maint, 176);
      HA.vmsOn(L, n).forEach(([id, v], i) => { const y = 164 + i * 25; s += `<g class="bha-vm${L.H[v.n].up ? '' : ' off'}"><rect x="${x - 86}" y="${y}" width="172" height="21" rx="6"/><text x="${x - 76}" y="${y + 15}">${id} ${e(v.n)}</text>${L.px.ha.res[id] ? `<text x="${x + 78}" y="${y + 15}" text-anchor="end" class="ha">HA</text>` : ''}</g>`; }); }
    svg.innerHTML = s; return;
  }
  const S = HA.service(L), hold = HA.vipHolders(L), ent = HA.entryHost(L), lbs = HA.LBS.filter(n => L.H[n]), apps = HA.APPS.filter(n => L.H[n]), dbs = HA.DBS.filter(n => L.H[n]);
  const two = hold.length > 1, X = (a, i) => a.length === 1 ? 380 : a.length === 2 ? 250 + i * 260 : 160 + i * 220, ST = { OK: 'le service répond', PANNE: 'service en panne', PARTIEL: 'erreurs pour certains', LECTURE: 'consultation seule' };
  s += `<g class="bha-vip ${S.st.toLowerCase()}${two ? ' two' : ''}"><rect x="225" y="6" width="310" height="28" rx="14"/><text x="380" y="25" text-anchor="middle">${e(HA.entryIp(L))} · ${two ? 'deux porteurs !' : ST[S.st]}</text></g>`;
  if (ent && L.H[ent].role === 'app') s += ln(380, 34, X(apps, apps.indexOf(ent)), 157, 'on');
  lbs.forEach((n, i) => { const x = X(lbs, i), h = L.H[n], k = HA.kaInst(L, n), ok = HA.hapUp(L, n); if (hold.includes(n) || (!L.viaVip && n === ent)) s += ln(380, 34, x, 71, n === ent ? 'on' : 'ko'); s += box(n, x, 92, k ? `${k.state === 'MASTER' ? 'porte l\'adresse' : 'en attente'} · ${k.prio}` : ok ? 'HAProxy actif' : 'HAProxy arrêté', ok, 168); });
  const src = ent && L.H[ent].role === 'lb' ? ent : lbs.find(n => HA.hapUp(L, n)), hap = src && L.H[src].hap;
  apps.forEach((n, i) => { const x = X(apps, i), ws = HA.webState(L, n), sv = hap && Object.values(hap.srv).find(z => z.be === 'be_app' && z.ip === HA.HOSTS[n].ip), st = sv && HA.srvStatus(sv); if (sv) s += ln(X(lbs, lbs.indexOf(src)), 113, x, 157, st.startsWith('UP') || st === 'no check' ? 'on' : st === 'DRAIN' ? 'drain' : st === 'MAINT' ? 'maint' : 'ko');
    s += box(n, x, 178, ws === 'ok' ? 'répond' : ws === 'lecture' ? 'consultation seule' : ws === 'nogw' ? '502 : appli arrêtée' : ws === 'nobase' ? '503 : pas de base' : 'nginx arrêté', ws === 'ok' || ws === 'lecture', 150); if (st) s += `<text x="${x + 80}" y="182" class="bha-st bha-st-${st.split(' ')[0].toLowerCase()}">${st}</text>`;
    const d = L.H[n].up && L.H[n].svc.materiel.active === 'active' && HA.appDb(L, n); if (d) s += ln(x, 199, X(dbs, dbs.indexOf(d.d)), 247, d.mode === 'ro' ? 'drain' : 'idle'); });
  dbs.forEach((n, i) => { const h = L.H[n], r = h.data.repl, x = X(dbs, i); s += box(n, x, 268, !h.db ? 'MariaDB arrêtée' : r ? (r.ok ? 'copie à jour' : 'copie arrêtée') : h.db.ro ? 'lecture seule' : h.data.base ? 'principale' : 'vide', !!h.db && (!r || r.ok), 160); if (r) s += ln(X(dbs, 0) + 82, 268, x - 82, 268, r.ok ? 'on' : 'ko'); });
  svg.innerHTML = s;
}

/* ====================================================================== adaptateur G.ENGINE */
Object.assign(HA, { CMDS, only, is: { isLb, isApp, isPve, isDb, isAdm }, abs, readFile, writeFile, listeners, flags });
G.ENGINE = HA.engine = {
  api: HA,
  createLab(spec) { const L = HA.base(spec.n || 6); if (spec.setup) { spec.setup(L, HA); } L.ev = []; L.seen = {}; L.R = {}; L.ui = {}; L.hist = {}; L.spec = spec.id; return L; },
  snapshot: HA.snapshot,
  restore(spec, snap) { const L = HA.restore(snap); L.R = L.R || {}; return L; },
  session, prompt, complete, drawTopo,
  exec(S, line) {
    const sql = !!S.sql, r = exec(S, line); if (line && line.trim() && !S.hd && !sql) { const H = S.L.hist || (S.L.hist = {}); (H[S.hn] ||= []).push(line); if (H[S.hn].length > 100) H[S.hn].shift(); }
    if (r.out) r.out += aide(r.out); return r;
  },
  writeText(S, file, value) { const p = abs(S, file), w = writeFile(S, p, value, false, 'nano'); if (w) throw new Error(w); HA.emit(S.L, 'nano', { host: S.hn, path: p }); },
  help: () => 'Tape help pour la liste des commandes.', noHelpKey: true,
  tick(L, dt) { const n = Math.max(1, Math.min(5, Math.round(dt / 1000))); HA.step(L, n); return true; },
  classify(l) {
    if (/^\(aide\)/.test(l)) return 'bha-aide';
    if (/^\[ALERT\]|^curl: \(|^-bash: |command not found|^Error: |^error: |^ERROR|Failed to|failed|^Job for |No such file|Permission denied|is DOWN|has no server|Fatal errors|Unknown|Broken pipe|FAULT STATE|×|^HTTP\/[12](\.1)? [45]\d\d|\bPANNE\b|MII Status: down|Quorate:\s+No|Running: No\b|Connecting$|no quorum|_Error: \S/.test(l)) return 'err';
    if (/^Configuration file is valid|is UP|Entering MASTER STATE|active \(running\)|^HTTP\/[12](\.1)? 2\d\d|\bRETOUR\b|MII Status: up|Quorate:\s+Yes|quorum OK|Running: Yes|successful|^● /.test(l)) return 'okk';
    if (/^\[WARNING\]|WARN|Entering BACKUP STATE|^HTTP\/[12](\.1)? 3\d\d|DRAIN|MAINT|maintenance|\b(LECTURE|ERREURS)\b/.test(l)) return 'chg';
    if (/^\[NOTICE\]|^# |^tcpdump: |^listening on|^-{5,}|packets (captured|received|dropped)|^\s*VMID |^JobID/.test(l)) return 'sys';
    return null;
  },
  tabInfo(L, r) {
    const h = L.H[r]; if (!h) return { ok: false, label: r }; if (!h.alive && h.role !== 'adm') return { ok: false, label: `${r} · éteinte` };
    if (h.role === 'lb') { const i = HA.kaInst(L, r), u = HA.hapUp(L, r); return { ok: u, label: `${r} · ${u ? 'HAProxy actif' : 'HAProxy arrêté'}${i ? i.state === 'MASTER' ? ' · porte l\'adresse' : ' · en attente' : ''}` }; }
    if (h.role === 'app') { const s = HA.webState(L, r); return { ok: s === 'ok', label: `${r} · ${s === 'ok' ? 'répond' : s === 'lecture' ? 'consultation seule' : 'en défaut'}` }; }
    if (h.role === 'db') return { ok: !!h.db, label: `${r} · ${!h.db ? 'arrêtée' : h.data.repl ? 'copie' : 'MariaDB'}` };
    if (h.role === 'pve') return { ok: h.up, label: `${r} · ${HA.vmsOn(L, r).length} VM` };
    return { ok: true, label: r === 'poste-adm' ? 'poste-adm · ton poste' : r };
  },
  legend: '<span class="bha-leg">Trait vert : le trafic passe. Bleu : on vide, ou consultation seule. Marron : maintenance. Rouge : coupé. Clique une machine pour ouvrir son terminal.</span>',
  consoles: L => HA.consoles ? HA.consoles(L) : [],
};
})(typeof window !== 'undefined' ? window : globalThis);

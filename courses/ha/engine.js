/* Uptime · Haute disponibilité — interpréteur des terminaux et adaptateur G.ENGINE.
   Debian 13 (session root) : bash (guillemets, tubes, redirections, heredocs, &&, ||, ;), coreutils courants, sed, grep,
   awk minimal, systemd (systemctl, journalctl), iproute2 (ip, ss), curl 8.14, socat vers le socket d'administration
   HAProxy, haproxy 3.0, keepalived 2.3, tcpdump, nftables, sysctl, scp/ssh entre nœuds, nginx, openssl x509,
   Pacemaker 3.0 / pcs 0.12 (pcs, crm_mon, crm_verify, crm_resource, corosync-quorumtool, fence_pve).
   Tout lit et modifie l'état partagé L via G.HA (sim.js). */
(function (G) {
'use strict';
const HA = G.HA;
if (!HA) throw new Error('ha : sim.js doit être chargé avant engine.js');
const D = S => S.L.H[S.hn];
const lc = HA.lc, pad = HA.pad;

/* ====================================================================== sessions */
function session(L, name) {
  L.R[name] = L.R[name] || { out: [] };
  return { L, hn: name, cwd: '/root', code: 0, hd: null, noHelpKey: true };
}
function prompt(S) {
  if (S.hd) return '> ';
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
const ROLE_DIRS = { lb: ['/etc/haproxy', '/etc/haproxy/errors', '/etc/haproxy/certs', '/etc/keepalived', '/etc/ssl/aurora', '/var/lib/haproxy', '/run/haproxy'], web: ['/etc/nginx', '/etc/nginx/conf.d', '/etc/nginx/sites-available', '/etc/nginx/sites-enabled', '/etc/billetterie', '/var/log/nginx', '/srv/billetterie'], pay: ['/etc/aurora-psp', '/etc/corosync', '/etc/cluster', '/var/lib/pacemaker', '/var/log/corosync'] };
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
  if (p === '/var/log/nginx/access.log' && h.role === 'web') return h.hits.map(x => `${x[1]} - - [${HA.nginxDate(L, x[0] - L.t)}] "${x[2]} ${x[3]} HTTP/1.1" ${x[4]} ${x[5]} "-" "${x[6]}"`).join('\n') + (h.hits.length ? '\n' : '');
  if (p === '/proc/sys/net/ipv4/ip_nonlocal_bind') return h.sysctl['net.ipv4.ip_nonlocal_bind'] + '\n';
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
  if (virt(S, p) !== undefined && !p.startsWith('/proc')) return `${who}${p0}: Permission denied`;
  if (p.startsWith('/proc/sys/')) { const k = p.slice(10).replace(/\//g, '.'); if (k in h.sysctl) { h.sysctl[k] = +String(content).trim() || 0; HA.emit(S.L, 'sysctl', { host: S.hn, k, v: h.sysctl[k] }); return null; } }
  const old = h.files[p];
  h.files[p] = { body: (append && old ? old.body : '') + content, mode: old ? old.mode : '644', owner: old ? old.owner : 'root', group: old ? old.group : 'root' };
  HA.emit(S.L, 'write', { host: S.hn, path: p });
  return null;
}

/* ====================================================================== exécution */
function exec(S, line) {
  const L = S.L;
  if (S.hd) {
    if (line.replace(/^\t+/, '') === S.hd.delim) { const job = S.hd; S.hd = null; const r = runParsed(S, job.P, job.body.join('\n') + (job.body.length ? '\n' : '')); return { out: r.out, clear: r.clear }; }
    S.hd.body.push(line); return { out: '', ask: '> ' };
  }
  if (!line.trim()) return { out: '' };
  HA.step(L, 1);
  const P = parseLine(line, S); if (P.err) { S.code = 2; return { out: '-bash: ' + P.err }; }
  if (P.heredoc) { S.hd = { delim: P.heredoc, body: [], P }; return { out: '', ask: '> ' }; }
  const r = runParsed(S, P, null);
  return { out: r.out, clear: r.clear };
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
    if (cmd === 'killall') return { err: '-bash: killall: command not found', code: 127 };
    if (cmd === 'crm') return { err: '-bash: crm: command not found\n(ce cluster est administré avec pcs ; crmsh n\'est pas installé)', code: 127 };
    return { err: `-bash: ${cmd}: command not found`, code: 127 };
  }
  if (f.only && !f.only(D(S))) return { err: `-bash: ${cmd}: command not found`, code: 127 };
  return f(S, a, stdin) || { out: '' };
}
const only = (f, pred) => { f.only = pred; return f; };
const isLb = h => h.role === 'lb', isWeb = h => h.role === 'web', isPay = h => h.role === 'pay';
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
CMDS.which = (S, a) => { const r = a.filter(x => CMDS[x] && (!CMDS[x].only || CMDS[x].only(D(S)))).map(x => (['haproxy', 'keepalived', 'tcpdump', 'nft', 'sysctl', 'nginx', 'ip', 'ss', 'crm_mon', 'crm_verify', 'crm_resource', 'corosync-quorumtool', 'fence_pve'].includes(x) ? '/usr/sbin/' : '/usr/bin/') + x); return { out: r.join('\n'), code: r.length === a.length ? 0 : 1 }; };
CMDS.ls = (S, a) => {
  const { f, args } = flags(a); const h = D(S); const targets = args.length ? args : ['.']; const out = [];
  for (const t of targets) {
    const p = abs(S, t);
    if (!isDir(h, p)) { const fl = h.files[p] || (virt(S, p) !== undefined ? { body: virt(S, p), mode: '644', owner: 'root', group: 'root' } : null); if (!fl) { out.push(`ls: cannot access '${t}': No such file or directory`); continue; } out.push(f.l ? lsLine(S, t, fl) : t); continue; }
    const pre = p === '/' ? '/' : p + '/'; const names = new Set();
    for (const fp of Object.keys(h.files)) if (fp.startsWith(pre)) names.add(fp.slice(pre.length).split('/')[0]);
    for (const d of dirsOf(h)) if (d.startsWith(pre) && d !== p) names.add(d.slice(pre.length).split('/')[0]);
    if (p === '/var/log/nginx' && h.role === 'web') { names.add('access.log'); names.add('error.log'); }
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
function sedApply(text, script) {
  const ls = text.replace(/\n$/, '').split('\n'); let out = [], quiet = false;
  const cmds = script.split(/;(?![^/]*\/[^/]*\/)/).map(x => x.trim()).filter(Boolean);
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
CMDS.help = S => ({ out: `Commandes disponibles sur ${S.hn} (simulateur, session root) :
  fichiers    ls cat head tail grep sed awk cut sort uniq wc diff tee cp mv rm mkdir touch chmod chown sha256sum
              nano FICHIER (éditeur plein écran), cat > FICHIER <<'EOF' … EOF
  système     systemctl journalctl ip ss ping hostname date uptime sleep sysctl scp ssh clear history
${isLb(D(S)) ? `  HAProxy     haproxy -c -f FICHIER, haproxy -v, curl, socat stdio /run/haproxy/admin.sock
              ex. echo "show stat" | socat stdio /run/haproxy/admin.sock | cut -d, -f1,2,18
  VRRP        keepalived -t, tcpdump -ni ens18 vrrp -c 4, nft list ruleset, nft add/insert/delete rule
  TLS         openssl x509 -in FICHIER -noout -subject -issuer -enddate
` : ''}${isWeb(D(S)) ? `  web         nginx -t, curl, tail /var/log/nginx/access.log
` : ''}${isPay(D(S)) ? `  cluster     pcs status, pcs resource …, pcs constraint …, pcs stonith …, pcs property …, pcs node standby|unstandby
              crm_mon -1rf, crm_verify -L -V, crm_resource --locate -r RESSOURCE, pcs quorum status, fence_pve
` : ''}  Tab complète les commandes et les chemins ; ↑ ↓ rappellent l'historique.` });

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
    if (!dev || dev === 'ens18') { out.push('2: ens18: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000', `    link/ether ${H.mac} brd ff:ff:ff:ff:ff:ff`, '    altname enp0s18', `    inet ${h.ip}/24 brd 10.10.20.255 scope global ens18`, '       valid_lft forever preferred_lft forever'); for (const x of addrs) out.push(`    inet ${x}/24 scope global secondary ens18`, '       valid_lft forever preferred_lft forever'); }
    if (dev && dev !== 'lo' && dev !== 'ens18') return { err: `Device "${dev}" does not exist.`, code: 1 };
    return { out: out.join('\n') };
  }
  if (/^r(o(u(te?)?)?)?$/.test(obj)) return { out: `default via ${HA.GW} dev ens18 proto static\n10.10.20.0/24 dev ens18 proto kernel scope link src ${h.ip}` };
  if (/^n(e(i(gh?)?)?)?$/.test(obj)) {
    const L2 = []; const vt = HA.vipTarget(L);
    L2.push(`${HA.GW} dev ens18 lladdr 00:1b:17:00:01:14 REACHABLE`);
    if (vt && !HA.vipOn(L, S.hn) && L.n !== 7) L2.push(`${HA.VIP} dev ens18 lladdr ${HA.HOSTS[vt].mac} ${L.arp ? 'REACHABLE' : 'STALE'}`);
    for (const [n, x] of Object.entries(HA.HOSTS)) if (n !== S.hn && L.H[n] && L.H[n].up && (x.role === h.role || (h.role === 'lb' && x.role === 'web'))) L2.push(`${x.ip} dev ens18 lladdr ${x.mac} STALE`);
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
  if (h.role === 'web') { if (h.svc.nginx.active === 'active') out.push(['0.0.0.0', 80, 'nginx', h.svc.nginx.pid || 1010]); if (h.svc.billetterie.active === 'active') out.push(['127.0.0.1', 8000, 'gunicorn', h.svc.billetterie.pid || 1102]); }
  if (h.role === 'pay') { out.push(['0.0.0.0', 2224, 'pcsd', h.svc.pcsd.pid || 990]); if (h.svc['aurora-psp-gw'].active === 'active') out.push(['0.0.0.0', 8443, 'psp-gw', h.svc['aurora-psp-gw'].pid || 3141]); }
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
  let tgt = ip === HA.VIP ? HA.vipTarget(S.L) : ip === HA.PAYVIP ? (S.L.pc && S.L.pc.res['vip-pay'].role === 'Started' ? S.L.pc.res['vip-pay'].node : null) : HA.byIp(ip);
  if (ip === HA.GW || ip.startsWith('10.10.20.5')) tgt = 'gw';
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
  const sel = h.log.filter(x => !unit || x[3] === unit || (unit === 'keepalived' && /^Keepalived/.test(x[1])) || (unit === 'haproxy' && /^haproxy/.test(x[1])) || (unit === 'pacemaker' && /^pacemaker/.test(x[1])));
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
    else lines.push(`   Main PID: ${pid} (${unit === 'billetterie' ? 'gunicorn' : unit === 'aurora-psp-gw' ? 'psp-gw' : unit === 'ssh' ? 'sshd' : unit === 'pacemaker' ? 'pacemakerd' : unit})`, `      Tasks: ${unit === 'billetterie' ? 9 : 3} (limit: 4645)`, `     Memory: ${unit === 'billetterie' ? '412.6M' : '6.2M'}`, '        CPU: 2.311s', `     CGroup: /system.slice/${unit}.service`);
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
      if (h.role === 'pay' && u === 'aurora-psp-gw' && ['start', 'stop', 'restart'].includes(v)) HA.emit(L, 'psp-systemctl', { host: S.hn, v });
      const r = HA.svcAction(L, S.hn, u, v); if (r.out) out.push(r.out); if (r.err) { errs.push(r.err); code = r.code || 1; }
      if (now && (v === 'enable' || v === 'disable') && !r.err) { const r2 = HA.svcAction(L, S.hn, u, v === 'enable' ? 'start' : 'stop'); if (r2.err) { errs.push(r2.err); code = r2.code || 1; } }
      if (L.pc) HA.pcPlace(L);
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
  const files = []; let check = false, quiet = false;
  for (let i = 0; i < a.length; i++) { if (a[i] === '-f') files.push(a[++i]); else if (a[i] === '-c') check = true; else if (a[i] === '-q') quiet = true; else if (a[i].startsWith('-f') && a[i].length > 2) files.push(a[i].slice(2)); }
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
  return { out: (warns.length ? head + '\n' + out.join('\n') + '\n' : '') + 'Configuration file is valid' };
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

/* ====================================================================== keepalived, tcpdump, nftables, sysctl */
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
  // capture : les paquets sont vus sur l'interface AVANT le filtrage nftables de la chaîne input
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
}, h => h.role === 'lb' || h.role === 'web');
function nftNorm(r) { return r.replace(/\s+/g, ' ').trim().replace(/(ip protocol|meta l4proto) 112\b/, '$1 vrrp').replace(/\{\s*/g, '{ ').replace(/\s*\}/g, ' }').replace(/\s*,\s*/g, ', ').replace(/ct state (\w+), (\w+)/, 'ct state $1,$2').replace(/meta l4proto vrrp/, 'ip protocol vrrp'); }
function nftList(S, handles, onlyInput) {
  const h = D(S); const n = h.nft; n.hs ||= n.rules.map((_, i) => i + 4);
  const rules = n.rules.map((r, i) => `\t\t${r}${handles ? ` # handle ${n.hs[i]}` : ''}`).join('\n');
  const input = `\tchain input {${handles ? ' # handle 1' : ''}\n\t\ttype filter hook input priority filter; policy ${n.policy};\n${rules}${rules ? '\n' : ''}\t}`;
  if (onlyInput) return `table inet filter {\n${input}\n}`;
  return `table inet filter {${handles ? ' # handle 1' : ''}\n${input}\n\tchain forward {${handles ? ' # handle 2' : ''}\n\t\ttype filter hook forward priority filter; policy drop;\n\t}\n\tchain output {${handles ? ' # handle 3' : ''}\n\t\ttype filter hook output priority filter; policy accept;\n\t}\n}`;
}
CMDS.nft = only((S, a) => {
  const L = S.L, h = D(S);
  let handles = false, check = false, file = null; const w = [];
  for (let i = 0; i < a.length; i++) { const x = a[i]; if (x === '-a' || x === '--handle') handles = true; else if (x === '-c' || x === '--check') check = true; else if (x === '-f' || x === '--file') file = a[++i]; else if (/^-[ac]+$/.test(x)) { if (x.includes('a')) handles = true; if (x.includes('c')) check = true; } else if (/^-[ac]*f$/.test(x)) { if (x.includes('c')) check = true; if (x.includes('a')) handles = true; file = a[++i]; } else w.push(x); }
  if (file) {
    const p = abs(S, file); const t = readFile(S, p); if (t == null) return { err: `Error: Could not process rule: No such file or directory\ninclude "${file}"\n^^^^^^^^^^^^^^^^^^^^^^^^^^^^`, code: 1 };
    const r = HA.parseNftFile(t); if (!r.ok) return { err: r.errs.join('\n'), code: 1 };
    HA.emit(L, 'nftcheck', { host: S.hn, ok: true, check, file: p });
    if (check) return { out: '' };
    const inp = r.chains.input; h.nft = { policy: inp.policy, rules: inp.rules.map(nftNorm), hs: inp.rules.map((_, i) => i + 4) }; HA.emit(L, 'nft-load', { host: S.hn }); return { out: '' };
  }
  const verb = w[0];
  if (!verb) return { err: 'Error: syntax error, unexpected end of file', code: 1 };
  if (verb === 'list') {
    if (w[1] === 'ruleset') return { out: nftList(S, handles) };
    if (w[1] === 'chain' && w[2] === 'inet' && w[3] === 'filter') { if (w[4] === 'input') return { out: nftList(S, handles, true) }; if (['forward', 'output'].includes(w[4])) return { out: `table inet filter {\n\tchain ${w[4]} {\n\t\ttype filter hook ${w[4]} priority filter; policy ${w[4] === 'output' ? 'accept' : 'drop'};\n\t}\n}` }; return { err: `Error: No such file or directory\nlist chain inet filter ${w[4] || ''}\n                       ${'^'.repeat((w[4] || ' ').length)}`, code: 1 }; }
    if (w[1] === 'tables') return { out: 'table inet filter' };
    if (w[1] === 'table' && w[2] === 'inet' && w[3] === 'filter') return { out: nftList(S, handles) };
    return { err: `Error: syntax error, unexpected ${w[1] ? 'string' : 'end of file'}\n${a.join(' ')}`, code: 1 };
  }
  if (verb === 'add' || verb === 'insert') {
    if (w[1] !== 'rule') return { err: `Error: syntax error, unexpected ${w[1] || 'end of file'}`, code: 1 };
    if (w[2] !== 'inet' || w[3] !== 'filter') return { err: `Error: Could not process rule: No such file or directory\n${a.join(' ')}\n${' '.repeat(a.join(' ').indexOf(w[3] || ''))}${'^'.repeat((w[3] || '').length)}`, code: 1 };
    if (w[4] !== 'input') return { err: `Error: Could not process rule: No such file or directory\n${a.join(' ')}`, code: 1 };
    const rule = w.slice(5).join(' '); if (!rule) return { err: 'Error: syntax error, unexpected end of file', code: 1 };
    const v = HA.nftRuleErr(rule); if (v) { const full = a.join(' '); const col = full.indexOf(rule) + v.col - 1; return { err: `Error: ${v.msg.split('\n')[0]}\n${full}\n${' '.repeat(col)}${'^'.repeat(v.len)}`, code: 1 }; }
    const n = h.nft; n.hs ||= n.rules.map((_, i) => i + 4); const nh = Math.max(3, ...n.hs) + 1;
    if (verb === 'insert') { n.rules.unshift(nftNorm(rule)); n.hs.unshift(nh); } else { n.rules.push(nftNorm(rule)); n.hs.push(nh); }
    HA.emit(L, 'nft-rule', { host: S.hn, rule }); return { out: '' };
  }
  if (verb === 'delete') {
    if (w[1] !== 'rule' || w[4] !== 'input' || w[5] !== 'handle') return { err: `Error: syntax error, unexpected end of file, expecting handle\n${a.join(' ')}`, code: 1 };
    const n = h.nft; n.hs ||= n.rules.map((_, i) => i + 4); const i = n.hs.indexOf(+w[6]); if (i < 0) return { err: `Error: Could not process rule: No such file or directory\n${a.join(' ')}\n${' '.repeat(a.join(' ').length - (w[6] || '').length)}${'^'.repeat((w[6] || '').length)}`, code: 1 };
    n.rules.splice(i, 1); n.hs.splice(i, 1); HA.emit(L, 'nft-rule', { host: S.hn, del: true }); return { out: '' };
  }
  if (verb === 'flush' && w[1] === 'ruleset') { h.nft = { policy: 'accept', rules: [], hs: [] }; return { out: '' }; }
  return { err: `Error: syntax error, unexpected string\n${a.join(' ')}\n${'^'.repeat((verb || '').length)}`, code: 1 };
}, isLb);
CMDS.sysctl = (S, a) => {
  const L = S.L, h = D(S);
  const apply = (k, v) => { if (!(k in h.sysctl)) return `sysctl: cannot stat /proc/sys/${k.replace(/\./g, '/')}: No such file or directory`; h.sysctl[k] = +v; HA.emit(L, 'sysctl', { host: S.hn, k, v: +v }); return `${k} = ${v}`; };
  const fileLines = t => String(t).split('\n').map(l => l.replace(/#.*$/, '').trim()).filter(Boolean).map(l => l.split('=').map(x => x.trim()));
  if (a[0] === '-w') { const out = []; for (const x of a.slice(1)) { const [k, v] = x.split('='); if (v == null) return { err: `sysctl: "${x}" must be of the form name=value`, code: 1 }; out.push(apply(k, v)); } return { out: out.join('\n') }; }
  if (a[0] === '-p') { const f = abs(S, a[1] || '/etc/sysctl.conf'); const t = readFile(S, f); if (t == null) return { err: `sysctl: cannot open "${a[1] || '/etc/sysctl.conf'}": No such file or directory`, code: 255 }; return { out: fileLines(t).map(([k, v]) => apply(k, v)).join('\n') }; }
  if (a[0] === '--system') { const out = []; const files = Object.keys(h.files).filter(p => /^\/etc\/sysctl\.d\/.+\.conf$/.test(p)).sort(); for (const f of files) { out.push(`* Applying ${f} ...`); for (const [k, v] of fileLines(h.files[f].body)) out.push(apply(k, v)); } out.push('* Applying /etc/sysctl.conf ...'); for (const [k, v] of fileLines(h.files['/etc/sysctl.conf'].body)) out.push(apply(k, v)); return { out: out.join('\n') }; }
  if (a[0] === '-a') return { out: Object.entries(h.sysctl).map(([k, v]) => `${k} = ${v}`).join('\n') };
  const out = []; for (const x of a) { if (x.includes('=')) { const [k, v] = x.split('='); out.push(apply(k, v)); continue; } if (!(x in h.sysctl)) return { err: `sysctl: cannot stat /proc/sys/${x.replace(/\./g, '/')}: No such file or directory`, code: 255 }; out.push(`${x} = ${h.sysctl[x]}`); }
  return { out: out.join('\n') };
};

/* ====================================================================== scp et ssh entre nœuds */
const peers = (L, a, b) => L.H[a] && L.H[b] && (L.H[a].role === L.H[b].role || (L.H[a].role === 'lb' && L.H[b].role === 'web'));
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
  if (!cmd) return { err: `(simulateur) Pas de session interactive imbriquée : ouvre l'onglet ${target} si la mission le propose, ou passe la commande : ssh ${target} 'ip -br a'`, code: 1 };
  const S2 = { L, hn: target, cwd: '/root', code: 0, hd: null };
  const r = runLine(S2, cmd); return { out: r.out, code: S2.code };
};

/* ====================================================================== nginx, openssl */
CMDS.nginx = only((S, a) => {
  if (a.includes('-v') || a.includes('-V')) return { err: `nginx version: nginx/${HA.VER.ngx}` };
  if (a.includes('-t')) { const r = HA.nginxTest(S.L, S.hn); HA.emit(S.L, 'nginx-t', { host: S.hn, ok: r.ok }); if (!r.ok) return { err: r.errs.join('\n') + '\nnginx: configuration file /etc/nginx/nginx.conf test failed', code: 1 }; return { err: 'nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful' }; }
  if (a[0] === '-s' && a[1] === 'reload') { const r = HA.svcAction(S.L, S.hn, 'nginx', 'reload'); return r.err ? { err: r.err.replace(/^Job.*\n.*/, HA.nginxTest(S.L, S.hn).errs.join('\n')), code: 1 } : { out: '' }; }
  return { err: '(simulateur) nginx se pilote par systemd : « systemctl reload nginx ». Pour valider : nginx -t', code: 1 };
}, isWeb);
CMDS.openssl = (S, a) => {
  if (a[0] === 'version') return { out: 'OpenSSL 3.5.1 1 Jul 2025 (Library: OpenSSL 3.5.1 1 Jul 2025)' };
  if (a[0] === 'x509') {
    const i = a.indexOf('-in'); if (i < 0) return { err: 'Could not read certificate from <stdin>\nUnable to load certificate', code: 1 };
    const t = readFile(S, abs(S, a[i + 1])); if (t == null) return { err: `Could not open file or uri for loading certificate from ${a[i + 1]}\n40D7A1E7AB7F0000:error:16000069:STORE routines:ossl_store_get0_loader_int:unregistered scheme:../crypto/store/store_register.c:237:scheme=file\n40D7A1E7AB7F0000:error:80000002:system library:file_open:No such file or directory:../providers/implementations/storemgmt/file_store.c:263:calling stat(${a[i + 1]})\nUnable to load certificate`, code: 1 };
    if (!/BEGIN CERTIFICATE/.test(t)) return { err: `Could not find certificate from ${a[i + 1]}\nUnable to load certificate`, code: 1 };
    const out = [];
    for (const o of a) { if (o === '-subject') out.push(`subject=CN=${HA.NAME}`); if (o === '-issuer') out.push("issuer=C=US, O=Let's Encrypt, CN=R12"); if (o === '-enddate') out.push('notAfter=Jan 24 07:12:40 2027 GMT'); if (o === '-startdate') out.push('notBefore=Oct 26 07:12:41 2026 GMT'); if (o === '-dates') out.push('notBefore=Oct 26 07:12:41 2026 GMT', 'notAfter=Jan 24 07:12:40 2027 GMT'); if (o === '-fingerprint') out.push('SHA256 Fingerprint=3A:91:0F:C4:7E:22:B1:5D:88:E0:16:9B:4C:73:A2:D5:E8:01:6F:93:2B:CC:47:10:9E:5A:D3:61:7B:04:F8:AE'); }
    const ex = a.indexOf('-ext'); if (ex >= 0 && /subjectAltName/.test(a[ex + 1])) out.push('X509v3 Subject Alternative Name: ', `    DNS:${HA.NAME}, DNS:www.${HA.NAME}`);
    if (a.includes('-text')) out.push('Certificate:', '    Data:', '        Version: 3 (0x2)', '        Serial Number:', '            04:db:6a:f6:7f:2e:d6:de:e9:55:dd:2f:e1:ad:92:de:e5:6f', '        Signature Algorithm: sha256WithRSAEncryption', "        Issuer: C=US, O=Let's Encrypt, CN=R12", '        Validity', '            Not Before: Oct 26 07:12:41 2026 GMT', '            Not After : Jan 24 07:12:40 2027 GMT', `        Subject: CN=${HA.NAME}`, '        X509v3 extensions:', '            X509v3 Extended Key Usage: ', '                TLS Web Server Authentication', '            X509v3 Subject Alternative Name: ', `                DNS:${HA.NAME}, DNS:www.${HA.NAME}`);
    HA.emit(S.L, 'x509', { host: S.hn, file: abs(S, a[i + 1]) });
    return { out: out.join('\n') };
  }
  if (a[0] === 'pkey' || a[0] === 'rsa') { const i = a.indexOf('-in'); const t = i >= 0 ? readFile(S, abs(S, a[i + 1])) : null; if (t == null) return { err: `Could not open file or uri for loading private key from ${i >= 0 ? a[i + 1] : '<stdin>'}`, code: 1 }; if (!/PRIVATE KEY/.test(t)) return { err: 'Could not find private key from ' + a[i + 1], code: 1 }; return { out: a.includes('-check') ? 'RSA key ok' : '' }; }
  return { err: `Invalid command '${a[0] || ''}'; type "help" for a list.\n(simulateur : openssl x509 et openssl pkey sont disponibles)`, code: 1 };
};

/* ====================================================================== Pacemaker : pcs, crm_mon, crm_verify, crm_resource */
const PC = S => S.L.pc;
const pcDate = (L, dt = 0) => { const d = new Date((HA.now(L) + dt + 3600) * 1000); return `${HA.DAY[d.getUTCDay()]} ${HA.MON[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} ${d.getUTCFullYear()}`; };
function pcResLines(L, ind = '  ') {
  const pc = L.pc; const out = []; const inGroup = new Set(Object.values(pc.groups).flat());
  const line = (name, x, pre) => `${pre}* ${name}\t(${x.agent.startsWith('stonith') ? x.agent : x.agent}):\t ${x.role === 'Started' ? 'Started ' + x.node : 'Stopped'}`;
  for (const [n, d] of Object.entries(pc.stonith)) out.push(line(n, Object.assign({ agent: 'stonith:' + d.agent }, d), ind));
  for (const [g, mem] of Object.entries(pc.groups)) { out.push(`${ind}* Resource Group: ${g}:`); for (const r of mem) out.push(line(r, pc.res[r], ind + '  ')); }
  for (const [n, x] of Object.entries(pc.res)) if (!inGroup.has(n)) out.push(line(n, x, ind));
  return out;
}
function pcFailLines(L) {
  const pc = L.pc; const out = [];
  for (const [r, nodes] of Object.entries(pc.fail)) for (const [n, f] of Object.entries(nodes)) out.push(`  * ${r} start on ${n} returned '${f.rc}' at ${pcDate(L, f.t - L.t)} after ${(f.exec / 1000).toFixed(3)}s`);
  return out;
}
function pcSummary(L, full) {
  const pc = L.pc; const q = HA.quorum(L);
  const nRes = Object.keys(pc.res).length + Object.keys(pc.stonith).length;
  const out = ['Cluster Summary:', `  * Stack: corosync (Pacemaker is running)`, `  * Current DC: ${pc.dc} (version ${pc.props['dc-version']}) - ${q.quorate ? 'partition with quorum' : 'partition WITHOUT quorum'}`, `  * Last updated: ${pcDate(L)} on ${L.pcNode || 'pay01'}`, `  * Last change:  ${pcDate(L, -(L.t - (pc.lastChange || -1800)))} by root via ${pc.lastVia || 'cibadmin'} on ${pc.lastOn || 'pay01'}`, `  * 3 nodes configured`, `  * ${nRes} resource instance${nRes > 1 ? 's' : ''} configured`, '', 'Node List:'];
  const sb = HA.PAYS.filter(n => pc.nodes[n].standby); for (const n of sb) out.push(`  * Node ${n}: standby${pc.res && Object.values(pc.res).some(x => x.node === n && x.role === 'Started') ? ' (with active resources)' : ''}`);
  const on = HA.PAYS.filter(n => pc.nodes[n].online && !pc.nodes[n].standby && L.H[n].up); if (on.length) out.push(`  * Online: [ ${on.join(' ')} ]`);
  const off = HA.PAYS.filter(n => !L.H[n].up || !pc.nodes[n].online); if (off.length) out.push(`  * OFFLINE: [ ${off.join(' ')} ]`);
  out.push('', 'Full List of Resources:'); const rl = pcResLines(L); out.push(...(rl.length ? rl : ['  * No resources']));
  if (full) { out.push('', 'Migration Summary:'); for (const [r, nodes] of Object.entries(pc.fail)) for (const [n, f] of Object.entries(nodes)) out.push(`  * Node: ${n}:`, `    * ${r}: migration-threshold=1000000 fail-count=1000000 last-failure='${pcDate(L, f.t - L.t)}'`); }
  const fl = pcFailLines(L); if (fl.length) out.push('', 'Failed Resource Actions:', ...fl);
  return out;
}
function pcWarnings(L) { const pc = L.pc; const w = []; if (pc.props['stonith-enabled'] !== 'false' && !Object.keys(pc.stonith).length) w.push('No stonith devices and stonith-enabled is not false'); return w; }
function pcChanged(S, via) { const pc = PC(S); pc.lastChange = S.L.t; pc.lastVia = via || 'cibadmin'; pc.lastOn = S.hn; HA.pcPlace(S.L); }
const FENCE_REQ = ['ip', 'plug'];
const FENCE_OPT = ['ip', 'ipaddr', 'username', 'login', 'password', 'password_script', 'plug', 'port', 'pcmk_host_list', 'pcmk_host_map', 'pcmk_delay_base', 'pcmk_delay_max', 'ssl_insecure', 'ssl', 'node_name', 'vmtype', 'pve_node_auto', 'method', 'power_timeout', 'shell_timeout', 'delay'];
CMDS.pcs = only((S, a) => {
  const L = S.L, pc = PC(S); L.pcNode = S.hn;
  const w = a.filter(x => x !== '--full' && x !== '--wait' && !x.startsWith('--wait=') && x !== '-f' && x !== '--force'); const full = a.includes('--full');
  const top = w[0];
  const unknownRes = r => ({ err: `Error: Unable to find resource or group with id ${r}`, code: 1 });
  const isRes = r => !!(pc.res[r] || pc.groups[r] || pc.stonith[r]);
  if (!top || top === 'status' && !w[1]) {
    const out = [`Cluster name: ${pc.name}`]; const ww = pcWarnings(L); if (ww.length) out.push('', 'WARNINGS:', ...ww);
    out.push('', ...pcSummary(L, full), '', 'Daemon Status:', ...['corosync', 'pacemaker', 'pcsd'].map(u => `  ${u}: ${D(S).svc[u].active}/${D(S).svc[u].enabled ? 'enabled' : 'disabled'}`));
    HA.emit(L, 'pcs-status', { host: S.hn });
    return { out: out.join('\n') };
  }
  if (top === 'status') {
    if (w[1] === 'resources') return { out: pcResLines(L).join('\n') };
    if (w[1] === 'nodes') return { out: `Pacemaker Nodes:\n Online: ${HA.PAYS.filter(n => !pc.nodes[n].standby).join(' ')}\n Standby: ${HA.PAYS.filter(n => pc.nodes[n].standby).join(' ')}\n Standby with resource(s) running:\n Maintenance:\n Offline:` };
    if (w[1] === 'cluster') return { out: pcSummary(L).join('\n') };
    if (w[1] === 'quorum') return CMDS['corosync-quorumtool'](S, ['-s']);
    return { err: `Error: unknown status command '${w[1]}'`, code: 1 };
  }
  if (top === 'cluster') { if (w[1] === 'status') return { out: 'Cluster Status:\n' + pcSummary(L).slice(0, 9).map(x => ' ' + x).join('\n') + '\n\nPCSD Status:\n' + HA.PAYS.map(n => `  ${n}: Online`).join('\n') }; if (w[1] === 'verify') return CMDS.crm_verify(S, ['-L', '-V']); return { err: `Error: (simulateur) « pcs cluster ${w[1] || ''} » n'est pas disponible ici : le cluster est déjà créé et ses nœuds ne s'arrêtent pas dans ce laboratoire.`, code: 1 }; }
  if (top === 'quorum') { if (!w[1] || w[1] === 'status') return CMDS['corosync-quorumtool'](S, ['-s', '--pcs']); if (w[1] === 'config') return { out: 'Options:' }; return { err: `Error: unknown quorum command '${w[1]}'`, code: 1 }; }
  if (top === 'property') {
    const sub = w[1];
    if (!sub || sub === 'config' || sub === 'show' || sub === 'list') return { out: `${sub === 'show' || sub === 'list' ? "Deprecation Warning: This command is deprecated and will be removed. Please use 'pcs property config' instead.\n" : ''}Cluster Properties: cib-bootstrap-options\n${Object.entries(pc.props).sort(([x], [y]) => x.localeCompare(y)).map(([k, v]) => `  ${k}=${v}`).join('\n')}` };
    if (sub === 'set') {
      for (const kv of w.slice(2)) { const [k, v] = kv.split('='); if (v == null) return { err: `Error: missing value of '${kv}' option`, code: 1 };
        const known = ['stonith-enabled', 'no-quorum-policy', 'maintenance-mode', 'stonith-timeout', 'symmetric-cluster', 'cluster-recheck-interval', 'stonith-action', 'start-failure-is-fatal', 'priority-fencing-delay'];
        if (!known.includes(k)) return { err: `Error: invalid cluster property: '${k}', allowed properties are: ${known.join(', ')}, ...\nError: Errors have occurred, therefore pcs is unable to continue`, code: 1 };
        if (k === 'stonith-enabled' && !['true', 'false', '1', '0', 'yes', 'no', 'on', 'off'].includes(lc(v))) return { err: `Error: '${v}' is not a valid stonith-enabled value, use a pacemaker boolean value: '0', '1', 'false', 'n', 'no', 'off', 'on', 'true', 'y', 'yes'\nError: Errors have occurred, therefore pcs is unable to continue`, code: 1 };
        pc.props[k] = k === 'stonith-enabled' ? (['true', '1', 'yes', 'on'].includes(lc(v)) ? 'true' : 'false') : v; }
      pcChanged(S, 'cibadmin'); HA.emit(L, 'pcs-prop', { host: S.hn }); return { out: '' };
    }
    if (sub === 'unset') { for (const k of w.slice(2)) delete pc.props[k]; pcChanged(S); return { out: '' }; }
    return { err: `Error: unknown property command '${sub}'`, code: 1 };
  }
  if (top === 'node') {
    const sub = w[1], n = w[2];
    if (sub === 'standby' || sub === 'unstandby') { if (!n) return { err: 'Error: You must specify a node name or use --all', code: 1 }; if (!pc.nodes[n]) return { err: `Error: Node '${n}' does not appear to exist in configuration`, code: 1 }; pc.nodes[n].standby = sub === 'standby'; pcChanged(S, 'crm_attribute'); HA.log(L, S.hn, 'pacemaker-controld[1288]', `notice: State transition S_IDLE -> S_POLICY_ENGINE`, 'pacemaker'); HA.emit(L, 'pcs-' + sub, { node: n, host: S.hn }); return { out: '' }; }
    if (sub === 'attribute' || sub === 'utilization') return { out: `Node ${sub === 'attribute' ? 'Attributes' : 'Utilization'}:` };
    return { err: `Error: unknown node command '${sub || ''}'`, code: 1 };
  }
  if (top === 'stonith') {
    const sub = w[1];
    if (!sub || sub === 'status') { const l = Object.entries(pc.stonith).map(([n, d]) => `  * ${n}\t(stonith:${d.agent}):\t ${d.role === 'Started' ? 'Started ' + d.node : 'Stopped'}`); return { out: l.length ? l.join('\n') : 'NO stonith devices configured' }; }
    if (sub === 'list') return { out: 'fence_ipmilan - Fence agent for IPMI\nfence_pve - Fencing agent for the Proxmox Virtual Environment\nfence_redfish - I/O Fencing agent for Redfish\nfence_sbd - Fence agent for sbd\nfence_vmware_rest - Fence agent for VMware REST API\nfence_xvm - Fence agent for virtual machines' };
    if (sub === 'describe') return { out: w[2] === 'fence_pve' ? 'fence_pve - Fencing agent for the Proxmox Virtual Environment\n\nThe fence_pve agent can be used to fence virtual machines acting as nodes in a virtualized cluster.\n\nStonith options:\n  ip (required): IP address or hostname of fencing device\n  username: Login name (default root@pam)\n  password: Login password or passphrase\n  password_script: Script to run to retrieve password\n  plug (required): Id of the virtual machine (VMID)\n  ssl_insecure: Use SSL connection without verifying certificate\n  pcmk_host_list: List of nodes that can be targeted by this device\n  ...' : `Error: Agent '${w[2] || ''}' is not installed or does not provide valid metadata`, code: w[2] === 'fence_pve' ? 0 : 1 };
    if (sub === 'config') { const ids = w[2] ? [w[2]] : Object.keys(pc.stonith); if (w[2] && !pc.stonith[w[2]]) return { err: `Error: unable to find a resource/stonith device: '${w[2]}'`, code: 1 }; return { out: ids.map(id => { const d = pc.stonith[id]; return `Resource: ${id} (class=stonith type=${d.agent})\n  Attributes: ${id}-instance_attributes\n${Object.entries(d.attrs).map(([k, v]) => `    ${k}=${k.startsWith('password') && k === 'password' ? '********' : v}`).join('\n')}\n  Operations:\n    monitor: ${id}-monitor-interval-60s\n      interval=60s`; }).join('\n') }; }
    if (sub === 'create') {
      const id = w[2], agent = w[3]; if (!id || !agent) return { err: 'Usage: pcs stonith create <stonith id> <stonith device type> [stonith device options]', code: 1 };
      if (pc.stonith[id] || pc.res[id]) return { err: `Error: '${id}' already exists`, code: 1 };
      if (agent !== 'fence_pve') return { err: `Error: Agent '${agent}' is not installed or does not provide valid metadata: Metadata query for stonith:${agent} failed: Input/output error, use --force to override`, code: 1 };
      const attrs = {}; for (const kv of w.slice(4)) { if (kv === 'op' || kv === 'meta' || kv === '--group') break; const i = kv.indexOf('='); if (i < 0) return { err: `Error: missing value of '${kv}' option`, code: 1 }; attrs[kv.slice(0, i)] = kv.slice(i + 1); }
      const bad = Object.keys(attrs).filter(k => !FENCE_OPT.includes(k)); if (bad.length) return { err: `Error: invalid stonith option '${bad[0]}', allowed options are: ${FENCE_OPT.slice(0, 12).map(x => `'${x}'`).join(', ')}, ..., use --force to override`, code: 1 };
      if (!attrs.ip && attrs.ipaddr) attrs.ip = attrs.ipaddr; if (!attrs.plug && attrs.port) attrs.plug = attrs.port;
      for (const k of FENCE_REQ) if (!attrs[k]) return { err: `Error: required stonith option '${k}' is missing, use --force to override`, code: 1 };
      if (!attrs.password && !attrs.password_script) return { err: "Error: none of option 'password' or 'password_script' are specified, use --force to override", code: 1 };
      pc.stonith[id] = { agent, attrs, node: null, role: 'Stopped' };
      pcChanged(S, 'cibadmin'); HA.emit(L, 'pcs-stonith', { id, attrs, host: S.hn });
      return { out: '' };
    }
    if (sub === 'delete' || sub === 'remove') { if (!pc.stonith[w[2]]) return { err: `Error: Resource '${w[2] || ''}' does not exist.`, code: 1 }; delete pc.stonith[w[2]]; pc.loc = pc.loc.filter(c => c.r !== w[2]); pcChanged(S); return { out: `Deleting Resource - ${w[2]}` }; }
    if (sub === 'fence') return { err: `Error: (simulateur) clôturer un nœud de production redémarre sa VM pour de vrai : ce laboratoire ne le permet pas. Pour tester l'agent : fence_pve … -o status`, code: 1 };
    return { err: `Error: unknown stonith command '${sub}'`, code: 1 };
  }
  if (top === 'resource') {
    const sub = w[1];
    if (!sub || sub === 'status') return { out: pcResLines(L).join('\n') };
    if (sub === 'config' || sub === 'show') { const ids = w[2] ? [w[2]] : Object.keys(pc.res); for (const id of ids) if (!pc.res[id]) return unknownRes(id); return { out: ids.map(id => { const x = pc.res[id]; const [cls, prov, type] = x.agent.split(':'); return `Resource: ${id} (class=${cls}${type ? ` provider=${prov} type=${type}` : ` type=${prov}`})\n${Object.keys(x.attrs).length ? `  Attributes: ${id}-instance_attributes\n${Object.entries(x.attrs).map(([k, v]) => `    ${k}=${v}`).join('\n')}\n` : ''}  Operations:\n    monitor: ${id}-monitor-interval-${x.ops.match(/interval=(\S+)/)[1]}\n      ${x.ops.replace('monitor ', '').replace(/ /g, '\n      ')}`; }).join('\n') }; }
    if (sub === 'cleanup' || sub === 'refresh') {
      const r = w[2] && !w[2].includes('=') ? w[2] : null; if (r && !isRes(r)) return unknownRes(r);
      const list = r ? [r] : Object.keys(pc.fail);
      for (const x of list) delete pc.fail[x];
      pcChanged(S, 'crm_resource'); HA.emit(L, 'pcs-cleanup', { r, host: S.hn });
      return { out: (r ? HA.PAYS.slice().reverse().map(n => `Cleaned up ${r} on ${n}`).join('\n') : 'Cleaned up all resources on all nodes') + '\nWaiting for 1 reply from the controller\n... got reply (done)' };
    }
    if (sub === 'failcount') { const r = w[3] || w[2]; if (w[2] === 'show' || w[2] === 'reset' || !['show', 'reset'].includes(w[2])) { const rr = ['show', 'reset'].includes(w[2]) ? w[3] : w[2]; if (w[2] === 'reset') { if (rr) delete pc.fail[rr]; else pc.fail = {}; pcChanged(S); return { out: '' }; } const out = []; for (const [x, nodes] of Object.entries(pc.fail)) { if (rr && x !== rr) continue; out.push(`Failcounts for resource '${x}'`); for (const [n, f] of Object.entries(nodes)) out.push(`  ${n}: ${f.count}`); } return { out: out.length ? out.join('\n') : rr ? `No failcounts for resource '${rr}'` : 'No failcounts' }; } }
    if (sub === 'defaults') {
      const rest = w.slice(2);
      if (!rest.length || rest[0] === 'config') return { out: `Meta Attrs: build-resource-defaults\n${Object.entries(pc.defaults).map(([k, v]) => `  ${k}=${v}`).join('\n')}` };
      let dep = ''; let kvs = rest; if (rest[0] === 'update') kvs = rest.slice(1); else dep = "Deprecation Warning: This command is deprecated and will be removed. Please use 'pcs resource defaults update' instead.\n";
      for (const kv of kvs) { const [k, v] = kv.split('='); if (v == null) return { err: `Error: missing value of '${kv}' option`, code: 1 }; if (!['resource-stickiness', 'migration-threshold', 'failure-timeout', 'priority', 'target-role'].includes(k)) return { err: `Error: invalid meta attribute '${k}'`, code: 1 }; pc.defaults[k] = v; }
      pcChanged(S); HA.emit(L, 'pcs-defaults', { host: S.hn }); return { out: dep.replace(/\n$/, '') };
    }
    if (sub === 'group') {
      if (w[2] !== 'add') return { err: `Error: unknown group command '${w[2] || ''}'`, code: 1 };
      const g = w[3], mem = w.slice(4); if (!g || !mem.length) return { err: 'Usage: pcs resource group add <group id> <resource id> [resource id] ...', code: 1 };
      for (const r of mem) if (!pc.res[r]) return { err: `Error: '${r}' is not a resource`, code: 1 };
      if (pc.res[g]) return { err: `Error: '${g}' already exists`, code: 1 };
      pc.groups[g] = (pc.groups[g] || []).concat(mem.filter(r => !(pc.groups[g] || []).includes(r)));
      pcChanged(S); HA.emit(L, 'pcs-group', { g, host: S.hn }); return { out: '' };
    }
    if (sub === 'move' || sub === 'ban' || sub === 'clear') return { err: `Error: (simulateur) « pcs resource ${sub} » pose ou retire une contrainte temporaire (cli-prefer/cli-ban) : utilise plutôt « pcs node standby NŒUD » pour éprouver une bascule.`, code: 1 };
    if (sub === 'create') return { err: 'Error: (simulateur) les ressources du cluster sont déjà créées ; on corrige ici leur placement, pas leur définition.', code: 1 };
    return { err: `Error: unknown resource command '${sub}'`, code: 1 };
  }
  if (top === 'constraint') {
    const sub = w[1];
    if (!sub || sub === 'config' || sub === 'show' || sub === 'list') {
      const out = ['Location Constraints:']; for (const c of pc.loc) out.push(`  resource '${c.r}' ${c.score < 0 ? 'avoids' : 'prefers'} node '${c.node}' with score ${Math.abs(c.score) >= 1e6 ? 'INFINITY' : Math.abs(c.score)}`);
      out.push('Colocation Constraints:'); for (const c of pc.col) out.push(`  resource '${c.a}' with resource '${c.b}'`, `    score=${c.score}`);
      out.push('Order Constraints:'); for (const c of pc.ord) out.push(`  start resource '${c.first}' then start resource '${c.second}'`);
      return { out: out.join('\n') };
    }
    if (sub === 'colocation' && w[2] === 'add') {
      let i = 3; if (['started', 'promoted', 'unpromoted'].includes(lc(w[i]))) i++;
      const A = w[i], kw = w[i + 1]; let j = i + 2; if (['started', 'promoted', 'unpromoted'].includes(lc(w[j]))) j++; const B = w[j]; let score = w[j + 1] || 'INFINITY';
      if (kw !== 'with' || !A || !B) return { err: 'Error: Usage: pcs constraint colocation add [<role>] <source resource id> with [<role>] <target resource id> [score] [options]', code: 1 };
      if (!isRes(A)) return unknownRes(A); if (!isRes(B)) return unknownRes(B);
      score = score.replace(/^score=/, ''); if (!/^-?(INFINITY|\d+)$/.test(score)) return { err: `Error: invalid score '${score}', use integer or INFINITY or -INFINITY`, code: 1 };
      if (pc.col.some(c => c.a === A && c.b === B)) return { err: `Error: duplicate constraint already exists, use --force to override\n  resource '${A}' with resource '${B}' (id: colocation-${A}-${B}-INFINITY)`, code: 1 };
      pc.col.push({ a: A, b: B, score: score === 'INFINITY' || score === '+INFINITY' ? 'INFINITY' : score }); pcChanged(S); HA.emit(L, 'pcs-col', { a: A, b: B }); return { out: '' };
    }
    if (sub === 'order') {
      let k = 2; if (w[k] === 'add') k++;
      let act1 = 'start'; if (['start', 'stop', 'promote', 'demote'].includes(w[k])) act1 = w[k++];
      const A = w[k], th = w[k + 1]; let m = k + 2; if (['start', 'stop', 'promote', 'demote'].includes(w[m])) m++; const B = w[m];
      if (th !== 'then' || !A || !B) return { err: 'Error: Usage: pcs constraint order [action] <resource id> then [action] <resource id> [options]', code: 1 };
      if (!isRes(A)) return unknownRes(A); if (!isRes(B)) return unknownRes(B);
      pc.ord.push({ first: A, second: B }); pcChanged(S); HA.emit(L, 'pcs-ord', { a: A, b: B });
      return { out: `Adding ${A} ${B} (kind: Mandatory) (Options: first-action=${act1} then-action=start)` };
    }
    if (sub === 'location') {
      const r = w[2], kind = w[3]; if (!r || !['prefers', 'avoids'].includes(kind)) return { err: 'Error: Usage: pcs constraint location <resource id> prefers|avoids <node>[=<score>]...', code: 1 };
      if (!isRes(r)) return unknownRes(r);
      for (const ns of w.slice(4)) { const [n, s] = ns.split('='); if (!pc.nodes[n]) return { err: `Error: Node '${n}' does not seem to be in the cluster, use --force to override`, code: 1 }; const sc = s == null || /INFINITY/.test(s) ? 1e6 : +s; pc.loc.push({ r, node: n, score: kind === 'avoids' ? -sc : sc }); }
      pcChanged(S); HA.emit(L, 'pcs-loc', { r }); return { out: '' };
    }
    if (sub === 'delete' || sub === 'remove') { pc.col = []; pc.ord = []; pcChanged(S); return { out: '' }; }
    return { err: `Error: unknown constraint command '${sub}'`, code: 1 };
  }
  if (top === 'config') return { out: `Cluster Name: ${pc.name}\nCorosync Nodes:\n pay01 pay02 pay03\nPacemaker Nodes:\n pay01 pay02 pay03\n\nResources:\n${Object.keys(pc.res).map(r => '  Resource: ' + r + ' (' + pc.res[r].agent + ')').join('\n')}\n\nStonith Devices:\n${Object.keys(pc.stonith).map(r => '  Resource: ' + r + ' (class=stonith type=fence_pve)').join('\n')}` };
  if (top === '--version' || top === '-v') return { out: HA.VER.pcs };
  return { err: `Error: Unknown command '${top}'\nUsage: pcs [-f file] [-h] [commands]...\nControl and configure pacemaker and corosync.\n\nCommands:\n    cluster     Configure cluster options and nodes.\n    resource    Manage cluster resources.\n    stonith     Manage fence devices.\n    constraint  Manage resource constraints.\n    property    Manage pacemaker properties.\n    node        Manage cluster nodes.\n    quorum      Manage cluster quorum settings.\n    status      View cluster status.\n    config      View and manage cluster configuration.`, code: 1 };
}, isPay);
CMDS.crm_mon = only((S, a) => {
  const one = a.some(x => /^-\w*1/.test(x) || x === '--one-shot'); const f = a.some(x => /^-\w*f/.test(x) || x === '--failcounts');
  const out = pcSummary(S.L, f); HA.emit(S.L, 'pcs-status', { host: S.hn });
  return { out: (one ? '' : '(simulateur) crm_mon sans -1 rafraîchit l\'écran en continu ; voici un instantané.\n\n') + out.join('\n') };
}, isPay);
CMDS.crm_verify = only((S, a) => {
  const pc = PC(S); const out = [];
  if (pc.props['stonith-enabled'] !== 'false' && !Object.keys(pc.stonith).length) { out.push('error: Resource start-up disabled since no STONITH resources have been defined', 'error: Either configure some or disable STONITH with the stonith-enabled option', 'error: NOTE: Clusters with shared data need STONITH to ensure data integrity', 'Errors found during check: config not valid'); return { err: out.join('\n'), code: 78 }; }
  if (pc.props['stonith-enabled'] === 'false' && a.includes('-V')) out.push('(aucune erreur de syntaxe ; rappel : stonith-enabled=false n\'est jamais une configuration de production)');
  HA.emit(S.L, 'crmverify', { host: S.hn });
  return { out: out.join('\n') };
}, isPay);
CMDS.crm_resource = only((S, a) => {
  const pc = PC(S); const ri = a.findIndex(x => x === '-r' || x === '--resource'); const r = ri >= 0 ? a[ri + 1] : null;
  if (!(a.includes('--locate') || a.includes('-W'))) return { err: 'crm_resource: (simulateur) seule l\'option --locate (-W) est disponible ici', code: 1 };
  if (!r) return { err: 'crm_resource: --resource cannot be empty', code: 64 };
  const x = pc.res[r] || pc.stonith[r]; if (!x) return { err: `crm_resource: Resource '${r}' not found\nError performing operation: No such object`, code: 105 };
  return { out: x.role === 'Started' ? `resource ${r} is running on: ${x.node}` : `resource ${r} is NOT running` };
}, isPay);
CMDS['corosync-quorumtool'] = only((S, a) => {
  const q = HA.quorum(S.L); const id = HA.PAYS.indexOf(S.hn) + 1; const pcsFmt = a.includes('--pcs');
  return { out: `Quorum information\n------------------\nDate:             ${pcDate(S.L)}\nQuorum provider:  corosync_votequorum\nNodes:            ${q.votes}\nNode ID:          ${id}\nRing ID:          1.2c\nQuorate:          ${q.quorate ? 'Yes' : 'No'}\n\nVotequorum information\n----------------------\nExpected votes:   3\nHighest expected: 3\nTotal votes:      ${q.votes}\nQuorum:           2  \nFlags:            ${q.quorate ? 'Quorate ' : ''}\n\nMembership information\n----------------------\n    Nodeid      Votes${pcsFmt ? '    Qdevice' : ''} Name\n${HA.PAYS.filter(n => S.L.H[n].up).map((n, i) => `${String(HA.PAYS.indexOf(n) + 1).padStart(10)} ${String(1).padStart(10)}${pcsFmt ? '         NR' : ''} ${n}${n === S.hn ? ' (local)' : ''}`).join('\n')}` };
}, isPay);
CMDS.fence_pve = only((S, a) => {
  const o = {}; for (let i = 0; i < a.length; i++) { const m = a[i].match(/^--?([\w-]+)(?:=(.*))?$/); if (m) { const k = m[1]; let v = m[2]; if (v == null && a[i + 1] && !a[i + 1].startsWith('-')) v = a[++i]; o[k === 'o' ? 'action' : k === 'a' ? 'ip' : k === 'n' ? 'plug' : k === 'l' ? 'username' : k.replace(/-/g, '_')] = v == null ? true : v; } }
  if (!o.ip) return { err: 'Failed: You have to enter fence address', code: 1 };
  if (!o.plug) return { err: 'Failed: You have to enter plug number or machine identification', code: 1 };
  if (!o.password && !o.password_script) return { err: 'Failed: You have to enter password or password script', code: 1 };
  const act = o.action || 'reboot';
  if (act !== 'status' && act !== 'list' && act !== 'monitor') return { err: '(simulateur) seule l\'action -o status (ou list) est autorisée : un reboot couperait une VM de production.', code: 1 };
  if (act === 'list') return { out: Object.values(HA.HOSTS).map(h => `${h.vmid},`).join('\n') };
  const vm = Object.entries(HA.HOSTS).find(([, h]) => String(h.vmid) === String(o.plug));
  HA.emit(S.L, 'fence-status', { plug: o.plug });
  return vm ? { out: 'Status: ON' } : { err: `Failed: Unable to obtain correct plug status or plug is not available`, code: 1 };
}, isPay);

/* ====================================================================== complétion */
const SUBS = {
  systemctl: ['status', 'start', 'stop', 'restart', 'reload', 'enable', 'disable', 'is-active', 'is-enabled', 'daemon-reload', 'list-units'],
  pcs: ['status', 'resource', 'stonith', 'constraint', 'property', 'node', 'quorum', 'cluster', 'config'],
  nft: ['list', 'add', 'insert', 'delete', '-c', '-f', '-a'],
  ip: ['-br', 'addr', 'route', 'neigh', 'link'],
  journalctl: ['-u', '-n', '--no-pager', '-f', '-xeu'],
  haproxy: ['-c', '-f', '-v', '-vv'],
};
const SUB2 = { resource: ['status', 'config', 'cleanup', 'failcount', 'defaults', 'group'], stonith: ['status', 'create', 'config', 'list', 'describe', 'delete'], constraint: ['config', 'colocation', 'order', 'location'], property: ['config', 'set'], node: ['standby', 'unstandby'], quorum: ['status'] };
function complete(S, line) {
  const h = D(S); const words = line.split(/\s+/); const last = words[words.length - 1] || ''; const before = line.slice(0, line.length - last.length);
  let cands;
  if (words.length === 1) cands = Object.keys(CMDS).filter(c => !CMDS[c].only || CMDS[c].only(h)).concat(['nano']);
  else if (words[0] === 'systemctl' && words.length === 3) cands = Object.keys(h.svc);
  else if (words[0] === 'pcs' && words.length === 3 && SUB2[words[1]]) cands = SUB2[words[1]];
  else if (words.length === 2 && SUBS[words[0]] && !last.startsWith('/')) cands = SUBS[words[0]];
  else if (/^-/.test(last)) cands = [];
  else if (words[0] === 'pcs' && L_RES(S)) cands = L_RES(S);
  else {
    const dir = last.includes('/') ? last.slice(0, last.lastIndexOf('/') + 1) : ''; const base = abs(S, dir || '.'); const pre = base === '/' ? '/' : base + '/';
    const names = new Set(); for (const p of Object.keys(h.files)) if (p.startsWith(pre)) { const rest = p.slice(pre.length); names.add(rest.includes('/') ? rest.split('/')[0] + '/' : rest); }
    for (const d of dirsOf(h)) if (d.startsWith(pre) && d !== base) names.add(d.slice(pre.length).split('/')[0] + '/');
    cands = [...names].map(n => dir + n);
    if (words[0] === 'ssh' || words[0] === 'scp') cands = cands.concat(Object.keys(S.L.H).filter(n => n !== S.hn).map(n => words[0] === 'scp' ? n + ':' : n));
  }
  const hits = cands.filter(c => c.startsWith(last)); if (!hits.length) return null;
  let common = hits[0]; for (const x of hits) while (!x.startsWith(common)) common = common.slice(0, -1);
  if (common.length <= last.length && hits.length > 1) return null;
  return before + common + (hits.length === 1 && !common.endsWith('/') && !common.endsWith(':') ? ' ' : '');
}
const L_RES = S => S.L.pc ? Object.keys(S.L.pc.res).concat(Object.keys(S.L.pc.stonith), Object.keys(S.L.pc.groups), HA.PAYS) : null;

/* ====================================================================== topologie */
function drawTopo(svg, lab, L, sel, ROUTER, esc) {
  const e = esc || (s => String(s));
  const routers = Object.keys(lab.routers || {});
  const box = (hn, x, y, role, ok, extra = '') => { const click = routers.includes(hn); const up = L.H[hn] && L.H[hn].up; return `<g class="ha-tn${click ? ' ha-tn-click' : ''}${sel === hn ? ' ha-tn-sel' : ''}${up ? '' : ' ha-tn-off'}${ok === false ? ' ha-tn-bad' : ''}"${click ? ` data-r="${hn}" tabindex="0" role="button" aria-label="Ouvrir le terminal de ${hn}"` : ''}><rect x="${x - 62}" y="${y - 24}" width="124" height="48" rx="9"/><text x="${x}" y="${y - 5}" text-anchor="middle" class="ha-tn-n">${e(hn)}</text><text x="${x}" y="${y + 12}" text-anchor="middle" class="ha-tn-r">${e(up ? role : 'éteint')}</text>${extra}</g>`; };
  if (L.pc) {
    const pc = L.pc; const pos = { pay01: [150, 190], pay02: [380, 190], pay03: [610, 190] };
    let s = `<text x="20" y="26" class="ha-tl">Cluster cl-pay · Corosync ${HA.quorum(L).quorate ? 'avec quorum' : 'SANS quorum'} · stonith-enabled=${e(pc.props['stonith-enabled'])} · ${Object.keys(pc.stonith).length} agent(s) de clôture</text>`;
    s += `<line x1="150" y1="268" x2="610" y2="268" class="ha-ring"/><text x="380" y="290" text-anchor="middle" class="ha-tl">anneau Corosync (knet)</text>`;
    for (const n of HA.PAYS) { const [x, y] = pos[n]; s += `<line x1="${x}" y1="${y + 24}" x2="${x}" y2="268" class="ha-ring"/>`; const N = pc.nodes[n]; s += box(n, x, y, N.standby ? 'standby' : 'en ligne', !N.standby); const rs = Object.entries(pc.res).filter(([, r]) => r.role === 'Started' && r.node === n).map(([k]) => k); rs.forEach((r, i) => { s += `<g class="ha-res${r === 'psp-gw' ? ' ha-res-app' : ''}"><rect x="${x - 54}" y="${y - 78 + i * 24}" width="108" height="20" rx="10"/><text x="${x}" y="${y - 64 + i * 24}" text-anchor="middle">${e(r === 'vip-pay' ? 'VIP ' + HA.PAYVIP : r)}</text></g>`; }); const fd = Object.entries(pc.stonith).filter(([, d]) => d.role === 'Started' && d.node === n).length; if (fd) s += `<text x="${x + 8}" y="${y + 42}" class="ha-tl">${fd} agent(s) fence_pve</text>`; const fails = Object.entries(pc.fail).filter(([, f]) => f[n]).map(([k]) => k); if (fails.length) s += `<text x="${x + 8}" y="${y + 58}" class="ha-bad">échec : ${e(fails.join(', '))}</text>`; }
    svg.innerHTML = s; return;
  }
  const lbs = HA.LBS.filter(n => L.H[n]); const webs = HA.WEBS.filter(n => L.H[n]);
  const holders = HA.vipHolders(L); const tgt = HA.vipTarget(L);
  let s = '';
  const vipY = 40; const lbY = 120; const webY = 240;
  const lbX = lbs.length === 2 ? { lb01: 260, lb02: 500 } : { lb01: 380 };
  // clients / VIP
  const entry = holders.length ? `VIP ${HA.VIP}` : L.n <= 5 ? `${HA.HOSTS.lb01.ip} (NAT fw01)` : `VIP ${HA.VIP} · absente`;
  s += `<g class="ha-vip${holders.length > 1 ? ' ha-vip-split' : holders.length ? '' : ' ha-vip-none'}"><rect x="270" y="${vipY - 20}" width="220" height="34" rx="17"/><text x="380" y="${vipY + 2}" text-anchor="middle">${e(entry)}</text></g>`;
  if (holders.length > 1) s += `<text x="502" y="${vipY - 4}" class="ha-bad">deux maîtres VRRP</text><text x="502" y="${vipY + 12}" class="ha-bad">ARP vers ${e(tgt || '?')}</text>`;
  for (const n of lbs) {
    const x = lbX[n]; const h = L.H[n]; const inst = HA.kaInst(L, n);
    const role = h.ka ? (inst ? `VRRP ${inst.state === 'MASTER' ? 'maître' : inst.state === 'BACKUP' ? 'secours' : inst.state} · ${inst.prio}` : 'keepalived') : HA.hapUp(L, n) ? 'HAProxy actif' : 'HAProxy arrêté';
    const ok = HA.hapUp(L, n);
    if (holders.includes(n) || (L.n <= 5 && n === 'lb01')) s += `<line x1="380" y1="${vipY + 14}" x2="${x}" y2="${lbY - 24}" class="ha-l ${n === tgt || L.n <= 5 ? 'ha-l-on' : 'ha-l-ko'}"/>`;
    s += box(n, x, lbY, role, ok, holders.includes(n) ? `<circle cx="${x + 54}" cy="${lbY - 18}" r="7" class="ha-dot-vip"/>` : '');
  }
  const wx = { web01: 170, web02: 380, web03: 590 };
  const src = tgt || (L.n <= 5 ? 'lb01' : lbs.find(n => HA.hapUp(L, n)));
  for (const w of webs) {
    const x = wx[w]; const st = HA.webState(L, w);
    let srvSt = null; if (src && L.H[src] && L.H[src].hap) { const sv = L.H[src].hap.srv['be_web/' + w]; if (sv) srvSt = HA.srvStatus(sv); }
    if (src && srvSt) { const cls = srvSt.startsWith('UP') ? 'ha-l-on' : srvSt === 'DRAIN' ? 'ha-l-drain' : srvSt === 'MAINT' ? 'ha-l-maint' : 'ha-l-ko'; s += `<line x1="${lbX[src]}" y1="${lbY + 24}" x2="${x}" y2="${webY - 24}" class="ha-l ${cls}"/>`; }
    const lab2 = st === 'down' ? 'éteint' : st === 'refused' ? 'nginx arrêté' : st === 'nogw' ? 'appli en panne (502)' : 'nginx + appli OK';
    s += box(w, x, webY, lab2, st === 'ok');
    if (srvSt) s += `<text x="${x}" y="${webY + 40}" text-anchor="middle" class="ha-st ha-st-${srvSt.split(' ')[0].toLowerCase()}">be_web : ${e(srvSt)}</text>`;
  }
  svg.innerHTML = s;
}

/* ====================================================================== adaptateur G.ENGINE */
G.ENGINE = {
  api: HA,
  createLab(spec) {
    const L = HA.base(spec.n);
    if (spec.setup) spec.setup(L, HA);
    L.ev = []; L.seen = {}; L.R = {}; L.ui = {}; L.hist = {}; L.spec = spec.id;
    return L;
  },
  snapshot: L => HA.snapshot(L),
  restore(spec, snap) { const L = HA.restore(snap); L.R = L.R || {}; return L; },
  session,
  prompt,
  exec(S, line) { const r = exec(S, line); if (line && line.trim() && !S.hd) { const H = S.L.hist || (S.L.hist = {}); (H[S.hn] ||= []).push(line); if (H[S.hn].length > 100) H[S.hn].shift(); } return r; },
  writeText(S, file, value) { const p = abs(S, file); const w = writeFile(S, p, value, false, 'nano'); if (w) throw new Error(w); HA.emit(S.L, 'nano', { host: S.hn, path: p }); },
  complete,
  help: () => 'Tape help pour la liste des commandes simulées.',
  noHelpKey: true,
  tick(L, dt) { const n = Math.max(1, Math.min(5, Math.round(dt / 1000))); return HA.step(L, n) || true; },
  classify(line) {
    if (/^\[ALERT\]|^curl: \(|^-bash: |command not found|^Error: |^error: |Failed to|failed|^Job for |No such file|Permission denied|is DOWN|has no server available|Fatal errors|Unknown keyword|Unknown command|^nginx: \[emerg\]|test failed|Errors found|Could not|FAULT STATE|×|could not resolve|cannot bind|Connection refused|^HTTP\/[12](\.1)? [45]\d\d|Stopped$|Stopped |OFFLINE|WITHOUT quorum|returned 'error'|INFINITY$/.test(line)) return 'err';
    if (/^Configuration file is valid|is UP|Entering MASTER STATE|active \(running\)|test is successful|syntax is ok|^HTTP\/[12](\.1)? 2\d\d|New server registered|Status: ON|got reply \(done\)|partition with quorum|Started pay|^● /.test(line)) return 'okk';
    if (/^\[WARNING\]|WARNING|Entering BACKUP STATE|^HTTP\/[12](\.1)? 3\d\d|DRAIN|MAINT|standby|Deprecation Warning/.test(line)) return 'chg';
    if (/^\[NOTICE\]|^# |^tcpdump: |^listening on|packets (captured|received|dropped)|^(Cluster|Node List|Full List|Daemon Status|Failed Resource|Migration Summary|Location|Colocation|Order) /.test(line)) return 'sys';
    return null;
  },
  tabInfo(L, r) {
    const h = L.H[r]; if (!h) return { ok: false, label: r };
    if (!h.up) return { ok: false, label: `${r} · éteint` };
    if (h.role === 'lb') { const i = HA.kaInst(L, r); const hp = HA.hapUp(L, r); return { ok: hp, label: `${r} · ${hp ? 'HAProxy actif' : 'HAProxy arrêté'}${i ? ' · VRRP ' + i.state : ''}` }; }
    if (h.role === 'web') { const st = HA.webState(L, r); return { ok: st === 'ok', label: `${r} · ${st === 'ok' ? 'nginx + appli OK' : st === 'nogw' ? 'appli en panne' : 'nginx arrêté'}` }; }
    if (h.role === 'pay') { const pc = L.pc; return { ok: !pc.nodes[r].standby, label: `${r} · ${pc.nodes[r].standby ? 'standby' : 'en ligne'}` }; }
    return { ok: true, label: r };
  },
  drawTopo,
  legend: '<span class="ha-leg"><b>Répartiteurs</b> : trait vert = serveur UP dans be_web, bleu = DRAIN, brun = MAINT, rouge pointillé = DOWN ; la pastille verte marque le maître VRRP qui porte la VIP. <b>Cluster cl-pay</b> : les étiquettes au-dessus d’un nœud sont les ressources qui y tournent.</span>',
  consoles: () => [],
};
})(typeof window !== 'undefined' ? window : globalThis);

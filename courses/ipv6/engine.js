/* Uptime — cours IPv6 : shell Debian 13 simulé (bash, iproute2, iputils, systemd, ndisc6, dig, curl…)
   et adaptateur window.ENGINE (terminaux IOS et Linux, topologie SVG). Le modèle réseau vit dans sim.js (G.V6). */
(function (G) {
'use strict';
const V = G.V6;
if (!V) throw new Error('IPv6 : sim.js doit être chargé avant engine.js');
const { p6, f6, pp, cn, netOf, isLL } = V;
const HOME = '/home/quentin';

// ================================================================ sessions
function session(L, name) {
  const d = L.D[name]; L.R[name] = L.R[name] || { out: [] };
  if (!d) return { L, rn: name, kind: 'none', noHelpKey: true };
  if (d.kind === 'ios') return V.iosSession(L, name);
  return { L, rn: name, kind: 'linux', cwd: HOME, root: false, hd: null, noHelpKey: true, code: 0 };
}
function prompt(S) {
  if (S.kind === 'ios') return V.iosPrompt(S);
  if (S.kind !== 'linux') return '$ ';
  const d = S.L.D[S.rn], home = S.root ? '/root' : HOME;
  const cwd = S.cwd === home ? '~' : S.cwd.startsWith(home + '/') ? '~' + S.cwd.slice(home.length) : S.cwd;
  return `${S.root ? 'root' : 'quentin'}@${d.host}:${cwd}${S.root ? '#' : '$'} `;
}

// ================================================================ analyse de la ligne bash
function lex(line) {
  const t = []; let i = 0, cur = null, q = false;
  const push = () => { if (cur !== null) { t.push({ w: cur, q }); cur = null; q = false; } };
  const OPS = ['2>&1', '2>>', '&&', '||', '>>', '<<', '2>', '|', ';', '>', '<'];
  while (i < line.length) {
    const c = line[i];
    if (c === ' ' || c === '\t') { push(); i++; continue; }
    if (c === "'") { const j = line.indexOf("'", i + 1); if (j < 0) return { err: "unexpected EOF while looking for matching `''" }; cur = (cur || '') + line.slice(i + 1, j); q = true; i = j + 1; continue; }
    if (c === '"') { let j = i + 1, s = ''; while (j < line.length && line[j] !== '"') { if (line[j] === '\\' && j + 1 < line.length && '"\\$`'.includes(line[j + 1])) { s += line[j + 1]; j += 2; } else s += line[j++]; } if (j >= line.length) return { err: 'unexpected EOF while looking for matching `"\'' }; cur = (cur || '') + vars(s); q = true; i = j + 1; continue; }
    if (c === '\\' && i + 1 < line.length) { cur = (cur || '') + line[i + 1]; i += 2; continue; }
    if (c === '#' && cur === null) break;
    const op = OPS.find(o => line.startsWith(o, i) && (o[0] !== '2' || cur === null));
    if (op) { push(); t.push({ op }); i += op.length; continue; }
    if (c === '$' && cur !== null || c === '$') { const m = line.slice(i).match(/^\$(\w+|\?)/); if (m) { cur = (cur || '') + vars(m[0]); i += m[0].length; continue; } }
    cur = (cur || '') + c; i++;
  }
  push(); return { t };
}
let LASTCODE = 0;
const vars = s => s.replace(/\$(HOME|USER|\?)/g, (m, k) => k === 'HOME' ? HOME : k === 'USER' ? 'quentin' : String(LASTCODE));
function parseLine(line) {
  const lx = lex(line); if (lx.err) return { err: lx.err };
  const seq = []; let pipe = [], cmd = { argv: [], redir: [] }, heredoc = null;
  const endCmd = () => { if (cmd.argv.length || cmd.redir.length) pipe.push(cmd); cmd = { argv: [], redir: [] }; };
  const toks = lx.t;
  for (let k = 0; k < toks.length; k++) {
    const x = toks[k];
    if (x.op === '|') { if (!cmd.argv.length) return { err: "syntax error near unexpected token `|'" }; endCmd(); continue; }
    if (x.op === '&&' || x.op === '||' || x.op === ';') { endCmd(); if (!pipe.length) return { err: `syntax error near unexpected token \`${x.op}'` }; seq.push({ pipe, conn: x.op }); pipe = []; continue; }
    if (x.op === '<<') { const nx = toks[++k]; if (!nx || nx.op) return { err: "syntax error near unexpected token `newline'" }; heredoc = nx.w; cmd.hd = true; continue; }
    if (x.op === '2>&1') { cmd.redir.push({ op: '2>&1' }); continue; }
    if (x.op) { const nx = toks[++k]; if (!nx || nx.op) return { err: "syntax error near unexpected token `newline'" }; cmd.redir.push({ op: x.op, target: nx.w }); continue; }
    cmd.argv.push(x.w);
  }
  endCmd(); if (pipe.length) seq.push({ pipe, conn: null });
  return { seq, heredoc };
}

// ================================================================ système de fichiers
const DIRS = ['/', '/etc', '/etc/systemd', '/etc/systemd/network', '/etc/sysctl.d', '/etc/nginx', '/etc/nginx/sites-available', '/etc/nginx/sites-enabled', '/etc/unbound', '/etc/unbound/unbound.conf.d', '/etc/kea', '/home', HOME, '/root', '/tmp', '/var', '/var/lib', '/var/lib/kea', '/var/log', '/run', '/run/systemd', '/run/systemd/resolve', '/proc', '/proc/sys', '/proc/sys/net', '/proc/sys/net/ipv6', '/proc/sys/net/ipv6/conf', '/usr', '/usr/lib', '/var/www'];
function abs(S, p) {
  if (!p) return S.cwd; if (p === '~') p = S.root ? '/root' : HOME; else if (p.startsWith('~/')) p = (S.root ? '/root' : HOME) + p.slice(1);
  const parts = (p.startsWith('/') ? p : S.cwd + '/' + p).split('/'), out = [];
  for (const x of parts) { if (!x || x === '.') continue; if (x === '..') out.pop(); else out.push(x); }
  return '/' + out.join('/');
}
function isDir(d, p) { if (DIRS.includes(p)) return true; if (p.startsWith('/proc/sys/net/ipv6/conf/')) return /^\/proc\/sys\/net\/ipv6\/conf\/(all|default|ens18|lo)$/.test(p); const pre = p.replace(/\/$/, '') + '/'; return Object.keys(d.files).concat(Object.keys(d.links)).some(f => f.startsWith(pre)); }
function procKey(p) { const m = p.match(/^\/proc\/sys\/(.+)$/); return m ? m[1].replace(/\//g, '.') : null; }
function readFile(S, p) {
  const L = S.L, d = L.D[S.rn], c = L.c, H = c.H[d.name] || { dns: [], dom: [] };
  if (p === '/etc/resolv.conf') return '# This is /run/systemd/resolve/stub-resolv.conf managed by man:systemd-resolved(8).\n# Do not edit.\n#\n# This file might be symlinked as /etc/resolv.conf. If you\'re looking at\n# /etc/resolv.conf and seeing this text, you have followed the symlink.\n#\n# Run "resolvectl status" to see details about the uplink DNS servers\n# currently in use.\n\nnameserver 127.0.0.53\noptions edns0 trust-ad\nsearch ' + (H.dom.length ? H.dom.join(' ') : '.') + '\n';
  if (p === '/run/systemd/resolve/resolv.conf') return '# This is /run/systemd/resolve/resolv.conf managed by man:systemd-resolved(8).\n# Do not edit.\n\n' + H.dns.map(x => 'nameserver ' + x).join('\n') + (H.dom.length ? '\nsearch ' + H.dom.join(' ') : '') + '\n';
  const k = procKey(p); if (k) return d.sysctl[k] != null ? d.sysctl[k] + '\n' : null;
  if (p === '/var/lib/kea/kea-leases6.csv' && d.svc['kea-dhcp6-server']) {
    const rows = c.lease.filter(x => x.srv === d.name && x.addr).map(x => `${x.addr},${x.duid},${x.valid},${1797415200 + x.valid},${x.sub},${x.pref},0,${x.iaid},128,0,0,${x.client},${V.macLinux(L.D[x.client].ifs.ens18.mac)},0,,1,4,0`);
    return 'address,duid,valid_lifetime,expire,subnet_id,pref_lifetime,lease_type,iaid,prefix_len,fqdn_fwd,fqdn_rev,hostname,hwaddr,state,user_context,hwtype,hwaddr_source,pool_id\n' + rows.map(r => r + '\n').join('');
  }
  return V.rd(d, p);
}
const writable = (S, p) => S.root || p.startsWith(HOME + '/') || p.startsWith('/tmp/');
function writeFile(S, p0, content, append, tool) {
  const d = S.L.D[S.rn], p = abs(S, p0); if (p === '/dev/null') return null;
  const who = tool ? tool + ': ' : 'bash: ';
  const dir = p.slice(0, p.lastIndexOf('/')) || '/';
  if (!isDir(d, dir)) return `${who}${p0}: No such file or directory`;
  const k = procKey(p);
  if (k) { if (!S.root) return `${who}${p0}: Permission denied`; if (d.sysctl[k] == null) return `${who}${p0}: No such file or directory`; setSys(S, k, String(content).trim()); return null; }
  if (!writable(S, p)) return `${who}${p0}: Permission denied`;
  const q = d.links[p] || p; d.files[q] = (append && d.files[q] ? d.files[q] : '') + content; return null;
}
function setSys(S, k, v) {
  const d = S.L.D[S.rn]; d.sysctl[k] = v;
  if (k === 'net.ipv6.conf.all.forwarding') { d.sysctl['net.ipv6.conf.default.forwarding'] = v; d.sysctl['net.ipv6.conf.ens18.forwarding'] = v; }
  if (k === 'net.ipv6.conf.all.disable_ipv6') d.sysctl['net.ipv6.conf.ens18.disable_ipv6'] = v;
}

// ================================================================ exécution
function exec(S, line) {
  if (S.kind === 'ios') return V.iosExec(S, line);
  if (S.kind !== 'linux') return { out: '' };
  const L = S.L;
  if (S.hd) {
    if (line.replace(/^\t+/, '') === S.hd.delim) { const job = S.hd; S.hd = null; return finish(S, runParsed(S, job.P, job.body.join('\n') + (job.body.length ? '\n' : ''))); }
    S.hd.body.push(line); return { out: '', ask: '> ' };
  }
  if (!line.trim()) return { out: '' };
  const P = parseLine(line); if (P.err) { S.code = 2; return { out: 'bash: ' + P.err }; }
  if (P.heredoc) { S.hd = { delim: P.heredoc, body: [], P }; return { out: '', ask: '> ' }; }
  return finish(S, runParsed(S, P, null));
}
function finish(S, r) { V.compute(S.L); return { out: r.out, clear: r.clear }; }
function runParsed(S, P, hd) {
  const out = []; let code = 0, clear = false;
  for (let k = 0; k < P.seq.length; k++) {
    const prev = k ? P.seq[k - 1].conn : null;
    if ((prev === '&&' && code !== 0) || (prev === '||' && code === 0)) continue;
    const r = runPipe(S, P.seq[k].pipe, hd); if (r.out) out.push(r.out); code = r.code; LASTCODE = code; if (r.clear) clear = true;
    V.compute(S.L);
  }
  S.code = code; return { out: out.join('\n'), clear };
}
function runPipe(S, pipe, hd) {
  let stdin = null, code = 0, clear = false; const errs = [];
  for (let k = 0; k < pipe.length; k++) {
    const c = pipe[k]; let input = c.hd ? hd : stdin;
    const rin = c.redir.find(r => r.op === '<');
    if (rin) { const t = readFile(S, abs(S, rin.target)); if (t == null) { errs.push(`bash: ${rin.target}: No such file or directory`); code = 1; stdin = ''; continue; } input = t; }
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
function runCmd(S, argv, stdin) {
  if (!argv.length) return { out: '' };
  let [cmd, ...a] = argv;
  if (cmd === 'sudo') {
    if (!a.length) return { err: 'usage: sudo -h | -K | -k | -V\nusage: sudo [-ABbEHknPSsv] [-g group] [-h host] [-p prompt] [-u user] command [arg ...]', code: 1 };
    if (a[0] === '-i' || a[0] === '-s' || (a[0] === 'su' && a.length <= 2)) { S.root = true; S.cwd = '/root'; return { out: '' }; }
    while (a[0] && /^-[EHn]$/.test(a[0])) a.shift();
    const was = S.root; S.root = true; try { return runCmd(S, a, stdin); } finally { S.root = was; }
  }
  const f = CMDS[cmd];
  if (!f) {
    if (/^(nano|vi|vim|emacs|mcedit)$/.test(cmd)) return { err: `${cmd} : éditeur plein écran indisponible dans ce terminal simulé. Écris le fichier avec « sudo tee FICHIER <<'EOF' » … « EOF », ou modifie-le avec « sudo sed -i ».`, code: 1 };
    if (/^(ifconfig|route|netstat|ping6|ndp|ipconfig)$/.test(cmd)) return { err: `bash: ${cmd}: command not found${cmd === 'ifconfig' || cmd === 'netstat' || cmd === 'route' ? `\n(net-tools n'est plus installé sur Debian 13 : utilise ${cmd === 'netstat' ? 'ss' : 'ip'})` : ''}`, code: 127 };
    return { err: `bash: ${cmd}: command not found`, code: 127 };
  }
  return f(S, a, stdin) || { out: '' };
}
const NEED_ROOT = { err: '', code: 1 };
const D = S => S.L.D[S.rn];
const H = S => S.L.c.H[S.rn] || { addrs: [], routes: [], dns: [], dom: [], up: false };
function flags(a, spec) { // spec : lettres booléennes ; renvoie { f:{}, args:[] }
  const f = {}, args = []; for (const x of a) { if (/^-[A-Za-z0-9]+$/.test(x) && !/^-\d/.test(x)) { for (const ch of x.slice(1)) f[ch] = true; } else args.push(x); } return { f, args };
}

// ================================================================ commandes de base
const CMDS = {};
CMDS.help = () => ({ out: `Shell Debian 13 simulé (bash). Commandes disponibles :
  Réseau  : ip (addr, route, neigh, link, maddr), ping, traceroute, rdisc6, ss, sysctl
  systemd : systemctl, journalctl, networkctl, resolvectl
  DNS/Web : dig, host, curl
  Services: nginx -t, kea-dhcp6 -t, unbound-checkconf, radvd --configtest, radvdump
  Fichiers: ls, cat, tee, sed, grep, head, tail, wc, echo, ln, rm, cd, pwd
  Divers  : sudo, whoami, id, hostname, uname, clear, exit
Écrire un fichier : sudo tee /chemin <<'EOF'  … lignes …  EOF` });
CMDS.clear = () => ({ out: '', clear: true });
CMDS.whoami = S => ({ out: S.root ? 'root' : 'quentin' });
CMDS.id = S => ({ out: S.root ? 'uid=0(root) gid=0(root) groups=0(root)' : 'uid=1000(quentin) gid=1000(quentin) groups=1000(quentin),4(adm),27(sudo),100(users)' });
CMDS.hostname = (S, a) => { const d = D(S); if (a[0] === '-I') { const g = H(S).addrs.filter(x => x.scope === 'global').map(x => f6(x.n)); return { out: [(d.ifs.ens18.v4 || '').split('/')[0], ...g].filter(Boolean).join(' ') + ' ' }; } return { out: d.host }; };
CMDS.uname = (S, a) => ({ out: a.includes('-a') ? `Linux ${D(S).host} 6.12.57+deb13-amd64 #1 SMP PREEMPT_DYNAMIC Debian 6.12.57-1 (2025-11-05) x86_64 GNU/Linux` : a.includes('-r') ? '6.12.57+deb13-amd64' : 'Linux' });
CMDS.pwd = S => ({ out: S.cwd });
CMDS.cd = (S, a) => { const p = abs(S, a[0] || '~'); if (!isDir(D(S), p)) return { err: `bash: cd: ${a[0]}: No such file or directory`, code: 1 }; if (p === '/root' && !S.root) return { err: `bash: cd: ${a[0]}: Permission denied`, code: 1 }; S.cwd = p; return { out: '' }; };
CMDS.exit = CMDS.logout = S => { if (S.root) { S.root = false; S.cwd = HOME; return { out: 'logout' }; } return { out: 'logout\n(Simulateur : la session reste ouverte. Ferme l\'onglet du terminal pour quitter.)' }; };
CMDS.echo = (S, a) => { let n = false; if (a[0] === '-n') { n = true; a = a.slice(1); } if (a[0] === '-e') a = a.slice(1); return { out: a.join(' ') + (n ? '' : '') }; };
CMDS.ls = (S, a) => {
  const { f, args } = flags(a); const d = D(S); const p = abs(S, args[0] || '.');
  const file = readFile(S, p);
  if (file != null && !isDir(d, p)) return { out: f.l ? `-rw-r--r-- 1 root root ${file.length} Dec 16 09:30 ${args[0]}` : args[0] };
  if (!isDir(d, p)) return { err: `ls: cannot access '${args[0]}': No such file or directory`, code: 2 };
  const pre = p === '/' ? '/' : p + '/', names = new Set();
  for (const x of Object.keys(d.files).concat(Object.keys(d.links), DIRS)) if (x.startsWith(pre) && x.length > pre.length) names.add(x.slice(pre.length).split('/')[0]);
  if (p === '/proc/sys/net/ipv6/conf') ['all', 'default', 'ens18', 'lo'].forEach(x => names.add(x));
  if (/^\/proc\/sys\/net\/ipv6\/conf\/\w+$/.test(p)) { const ifn = p.split('/').pop(); Object.keys(d.sysctl).filter(k => k.startsWith('net.ipv6.conf.' + ifn + '.')).forEach(k => names.add(k.split('.').pop())); }
  const list = [...names].filter(x => f.a || !x.startsWith('.')).sort();
  if (!f.l) return { out: list.join('  ') };
  return { out: `total ${list.length * 4}\n` + list.map(x => { const q = pre + x; if (d.links[q]) return `lrwxrwxrwx 1 root root   ${d.links[q].length} Dec 16 09:30 ${x} -> ${d.links[q]}`; if (isDir(d, q)) return `drwxr-xr-x 2 root root 4096 Dec 16 09:30 ${x}`; const t = readFile(S, q) || ''; return `-rw-r--r-- 1 ${q.startsWith(HOME) ? 'quentin quentin' : 'root    root   '} ${String(t.length).padStart(5)} Dec 16 09:30 ${x}`; }).join('\n') };
};
CMDS.cat = (S, a, stdin) => {
  const files = a.filter(x => !/^-/.test(x)); if (!files.length) return { out: stdin || '' };
  const out = [], err = [];
  for (const x of files) { const p = abs(S, x); if (isDir(D(S), p) && readFile(S, p) == null) { err.push(`cat: ${x}: Is a directory`); continue; } const t = readFile(S, p); if (t == null) err.push(`cat: ${x}: No such file or directory`); else if (p === '/etc/kea/kea-dhcp6.conf' && false) out.push(t); else out.push(t.replace(/\n$/, '')); }
  return { out: out.join('\n'), err: err.join('\n'), code: err.length ? 1 : 0 };
};
CMDS.tee = (S, a, stdin) => {
  const app = a.includes('-a'); const files = a.filter(x => !/^-/.test(x)); const data = stdin || '';
  const errs = []; for (const x of files) { const w = writeFile(S, x, data, app, 'tee'); if (w) errs.push(w); }
  return { out: data.replace(/\n$/, ''), err: errs.join('\n'), code: errs.length ? 1 : 0 };
};
CMDS.ln = (S, a) => {
  const { f, args } = flags(a); if (!f.s || args.length < 2) return { err: 'ln: (simulateur) seule la forme « ln -s CIBLE LIEN » est prise en charge', code: 1 };
  const d = D(S), link = abs(S, args[1]); if (!S.root) return { err: `ln: failed to create symbolic link '${args[1]}': Permission denied`, code: 1 };
  if (d.links[link] || d.files[link] != null) { if (!f.f) return { err: `ln: failed to create symbolic link '${args[1]}': File exists`, code: 1 }; }
  d.links[link] = abs(S, args[0]); return { out: '' };
};
CMDS.rm = (S, a) => {
  const { args } = flags(a); const d = D(S); const errs = [];
  for (const x of args) { const p = abs(S, x); if (!writable(S, p)) { errs.push(`rm: cannot remove '${x}': Permission denied`); continue; } if (d.links[p]) delete d.links[p]; else if (d.files[p] != null) delete d.files[p]; else errs.push(`rm: cannot remove '${x}': No such file or directory`); }
  return { err: errs.join('\n'), code: errs.length ? 1 : 0 };
};
CMDS.mkdir = (S, a) => { const { args } = flags(a); for (const x of args) { const p = abs(S, x); if (!writable(S, p)) return { err: `mkdir: cannot create directory '${x}': Permission denied`, code: 1 }; if (!DIRS.includes(p)) DIRS.push(p); } return { out: '' }; };
function inputOf(S, files, stdin, tool) { if (!files.length) return { t: stdin || '' }; const t = readFile(S, abs(S, files[0])); if (t == null) return { err: `${tool}: ${files[0]}: No such file or directory` }; return { t }; }
CMDS.grep = (S, a, stdin) => {
  const f = {}, rest = []; for (const x of a) { if (/^-[a-zA-Z]+$/.test(x)) for (const ch of x.slice(1)) f[ch] = true; else rest.push(x); }
  if (!rest.length) return { err: 'Usage: grep [OPTION]... PATTERNS [FILE]...', code: 2 };
  const pat = rest[0]; let re; try { re = new RegExp(f.F ? pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : f.E ? pat : pat.replace(/\\\|/g, '|').replace(/([+?(){}|])/g, '\\$1').replace(/\\\\([+?(){}|])/g, '$1'), f.i ? 'i' : ''); } catch (e) { return { err: 'grep: Unmatched ( or \\(', code: 2 }; }
  const src = inputOf(S, rest.slice(1), stdin, 'grep'); if (src.err) return { err: src.err, code: 2 };
  const lines = src.t.replace(/\n$/, '').split('\n'); const hits = [];
  lines.forEach((l, k) => { if (re.test(l) !== !!f.v) hits.push(f.n ? `${k + 1}:${l}` : l); });
  if (f.c) return { out: String(hits.length), code: hits.length ? 0 : 1 };
  return { out: hits.join('\n'), code: hits.length ? 0 : 1 };
};
const headTail = tail => (S, a, stdin) => { let n = 10; const files = []; for (let k = 0; k < a.length; k++) { if (a[k] === '-n') n = +a[++k]; else if (/^-\d+$/.test(a[k])) n = +a[k].slice(1); else files.push(a[k]); } const src = inputOf(S, files, stdin, tail ? 'tail' : 'head'); if (src.err) return { err: src.err, code: 1 }; const l = src.t.replace(/\n$/, '').split('\n'); return { out: (tail ? l.slice(-n) : l.slice(0, n)).join('\n') }; };
CMDS.head = headTail(false); CMDS.tail = headTail(true);
CMDS.wc = (S, a, stdin) => { const files = a.filter(x => !/^-/.test(x)); const src = inputOf(S, files, stdin, 'wc'); if (src.err) return { err: src.err, code: 1 }; const n = src.t ? src.t.replace(/\n$/, '').split('\n').length : 0; return { out: a.includes('-l') ? `${n}${files[0] ? ' ' + files[0] : ''}` : `${n} ${src.t.split(/\s+/).filter(Boolean).length} ${src.t.length}${files[0] ? ' ' + files[0] : ''}` }; };
// sed : s/motif/remplacement/[g] et /motif/d, syntaxe BRE convertie en expression JavaScript
function bre2js(p, ere) {
  if (ere) return p; let o = '';
  for (let i = 0; i < p.length; i++) { const c = p[i]; if (c === '\\' && i + 1 < p.length) { const n = p[++i]; o += '(){}|+?'.includes(n) ? n : '\\' + n; } else o += '(){}|+?'.includes(c) ? '\\' + c : c; }
  return o;
}
function sedScript(script, ere) {
  let m = script.match(/^s(.)/);
  if (m) {
    const dl = m[1], parts = []; let cur = '', i = 2;
    for (; i < script.length; i++) { const c = script[i]; if (c === '\\' && script[i + 1] === dl) { cur += dl === '/' ? '\\/' : dl; i++; continue; } if (c === dl) { parts.push(cur); cur = ''; if (parts.length === 2) { i++; break; } continue; } cur += c; }
    if (parts.length < 2) return { err: `sed: -e expression #1, char ${script.length}: unterminated \`s' command` };
    const fl = script.slice(i); if (!/^[gI]*$/.test(fl)) return { err: `sed: -e expression #1, char ${script.length}: unknown option to \`s'` };
    let re; try { re = new RegExp(bre2js(parts[0].replace(/\\\//g, '/'), ere), (fl.includes('g') ? 'g' : '') + (fl.includes('I') ? 'i' : '')); } catch (e) { return { err: 'sed: -e expression #1, char 0: Invalid regular expression' }; }
    const rep = parts[1].replace(/\\\//g, '/').replace(/\$/g, '$$$$').replace(/\\(\d)/g, '$$$1').replace(/(^|[^\\])&/g, '$1$$&').replace(/\\&/g, '&').replace(/\\n/g, '\n');
    return { f: l => l.replace(re, rep) };
  }
  m = script.match(/^\/(.*)\/d$/);
  if (m) { let re; try { re = new RegExp(bre2js(m[1], ere)); } catch (e) { return { err: 'sed: -e expression #1: Invalid regular expression' }; } return { f: l => re.test(l) ? null : l }; }
  return { err: `sed: -e expression #1, char 1: unknown command: \`${script[0] || ''}'` };
}
CMDS.sed = (S, a, stdin) => {
  let inplace = false, ere = false, script = null; const files = [];
  for (let k = 0; k < a.length; k++) { const x = a[k]; if (x === '-i' || x === '--in-place') inplace = true; else if (x === '-E' || x === '-r') ere = true; else if (x === '-e') script = a[++k]; else if (/^-[iE]+$/.test(x)) { inplace ||= x.includes('i'); ere ||= x.includes('E'); } else if (script == null) script = x; else files.push(x); }
  if (script == null) return { err: 'Usage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...', code: 1 };
  const sc = sedScript(script, ere); if (sc.err) return { err: sc.err, code: 1 };
  const apply = t => { const end = t.endsWith('\n'); const out = t.replace(/\n$/, '').split('\n').map(sc.f).filter(x => x !== null).join('\n'); return out + (end ? '\n' : ''); };
  if (!files.length) return { out: apply(stdin || '').replace(/\n$/, '') };
  const out = [];
  for (const x of files) {
    const p = abs(S, x), t = readFile(S, p); if (t == null) return { err: `sed: can't read ${x}: No such file or directory`, code: 2 };
    if (inplace) { if (!writable(S, p)) return { err: `sed: couldn't open temporary file ${p.replace(/[^/]+$/, '')}sedAb12Cd: Permission denied`, code: 4 }; const d = D(S); d.files[d.links[p] || p] = apply(t); }
    else out.push(apply(t).replace(/\n$/, ''));
  }
  return { out: out.join('\n') };
};

// ================================================================ iproute2
const scopeTxt = a => a.scope === 'link' ? 'link' : a.scope === 'host' ? 'host' : 'global';
const lft = s => s < 0 ? 'forever' : Math.max(0, Math.floor(s)) + 'sec';
function ifLines(S, v6only, v4only) {
  const d = D(S), i = d.ifs.ens18, h = H(S), up = V.hostUp(S.L, d, 'ens18'), o = [];
  const flagsTxt = up ? '<BROADCAST,MULTICAST,UP,LOWER_UP>' : i.up ? '<NO-CARRIER,BROADCAST,MULTICAST,UP>' : '<BROADCAST,MULTICAST>';
  o.push(`1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 ${v6only || v4only ? '' : 'qdisc noqueue '}state UNKNOWN ${v6only || v4only ? '' : 'group default '}qlen 1000`);
  if (!v6only && !v4only) o.push('    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00');
  if (!v6only) o.push('    inet 127.0.0.1/8 scope host lo', '       valid_lft forever preferred_lft forever');
  if (!v4only) o.push('    inet6 ::1/128 scope host noprefixroute ', '       valid_lft forever preferred_lft forever');
  o.push(`2: ens18: ${flagsTxt} mtu 1500 ${v6only || v4only ? '' : 'qdisc fq_codel '}state ${up ? 'UP' : 'DOWN'} ${v6only || v4only ? '' : 'group default '}qlen 1000`);
  if (!v6only && !v4only) o.push(`    link/ether ${V.macLinux(i.mac)} brd ff:ff:ff:ff:ff:ff`, '    altname enp0s18');
  if (!v6only && i.v4 && up) { const [ip, l] = i.v4.split('/'); o.push(`    inet ${ip}/${l} brd ${ip.replace(/\d+$/, '255')} scope global ens18`, '       valid_lft forever preferred_lft forever'); }
  if (!v4only) for (const a of h.addrs.slice().reverse()) o.push(`    inet6 ${f6(a.n)}/${a.l} scope ${scopeTxt(a)} ${a.flags}${a.pref === 0 && a.valid > 0 ? ' deprecated' : ''} `.replace(/(\S)  +/g, '$1 '), `       valid_lft ${lft(a.valid)} preferred_lft ${lft(a.pref)}`);
  return o;
}
function routeLine(r, short) {
  const dst = r.l === 0 ? 'default' : r.l === 128 ? f6(r.n) : f6(r.n) + '/' + r.l;
  return `${dst}${r.via != null ? ' via ' + f6(r.via) : ''} dev ${r.dev}${r.proto !== 'boot' ? ' proto ' + r.proto : ''} metric ${r.metric}${r.exp != null ? ' expires ' + Math.max(0, Math.floor(r.exp)) + 'sec' : ''} pref ${r.pref || 'medium'}`;
}
function sortedRoutes(h) { return h.routes.slice().sort((a, b) => (a.l === 0) - (b.l === 0) || (a.n < b.n ? -1 : a.n > b.n ? 1 : b.l - a.l)); }
CMDS.ip = (S, a) => {
  let fam = 0, br = false; const args = [];
  for (const x of a) { if (x === '-6') fam = 6; else if (x === '-4') fam = 4; else if (x === '-br' || x === '-brief') br = true; else if (x === '-c' || x === '-color' || x === '-d' || x === '-s') continue; else args.push(x); }
  const obj = args[0] || '', sub = args[1] || 'show', rest = args.slice(2);
  const is = (w, full, min) => w.length >= min && full.startsWith(w);
  if (!obj) return { err: 'Usage: ip [ OPTIONS ] OBJECT { COMMAND | help }\n       ip [ -force ] -batch filename\nwhere  OBJECT := { address | link | maddress | neighbor | route | rule | ... }', code: 255 };
  if (is(obj, 'address', 1)) return ipAddr(S, fam, br, sub, rest);
  if (is(obj, 'route', 1)) return ipRoute(S, fam, sub, rest);
  if (is(obj, 'neighbor', 1) || is(obj, 'neighbour', 1)) return ipNeigh(S);
  if (is(obj, 'link', 1)) return ipLink(S, br, sub, rest);
  if (is(obj, 'maddress', 2)) return ipMaddr(S);
  return { err: `Object "${obj}" is unknown, try "ip help".`, code: 255 };
};
function devArg(rest) { const k = rest.indexOf('dev'); return k >= 0 ? rest[k + 1] : null; }
function ipAddr(S, fam, br, sub, rest) {
  const d = D(S), i = d.ifs.ens18;
  if (/^(show|list|ls|sh|s)$/.test(sub) || sub === 'show') {
    const dv = devArg([sub, ...rest]) || (rest[0] && rest[0] !== 'dev' ? rest[0] : null);
    if (dv && dv !== 'ens18' && dv !== 'lo') return { err: `Device "${dv}" does not exist.`, code: 1 };
    if (br) { const h = H(S), up = V.hostUp(S.L, d, 'ens18'); const v6 = h.addrs.slice().reverse().map(x => f6(x.n) + '/' + x.l); const lines = [`lo               UNKNOWN        ${fam === 6 ? '' : '127.0.0.1/8 '}${fam === 4 ? '' : '::1/128 '}`, `ens18            ${up ? 'UP' : 'DOWN'}           ${fam !== 6 && i.v4 && up ? i.v4 + ' ' : ''}${fam === 4 ? '' : v6.join(' ') + ' '}`]; return { out: (dv ? lines.filter(l => l.startsWith(dv)) : lines).join('\n') }; }
    let L = ifLines(S, fam === 6, fam === 4);
    if (dv) { const k = L.findIndex(l => /^2: /.test(l)); L = dv === 'ens18' ? L.slice(k) : L.slice(0, k); }
    return { out: L.join('\n') };
  }
  if (sub === 'add' || sub === 'del' || sub === 'delete') {
    if (!S.root) return { err: 'RTNETLINK answers: Operation not permitted', code: 2 };
    const q = pp(rest[0] || ''); const dv = devArg(rest);
    if (!q) return { err: `Error: inet6 prefix is expected rather than "${rest[0] || ''}".`, code: 1 };
    if (!dv) return { err: 'Not enough information: "dev" argument is required.', code: 2 };
    if (dv !== 'ens18') return { err: `Cannot find device "${dv}"`, code: 1 };
    const key = f6(q.n) + '/' + q.l;
    if (sub === 'add') { if (i.man.includes(key) || H(S).addrs.some(x => x.n === q.n)) return { err: 'RTNETLINK answers: File exists', code: 2 }; i.man.push(key); }
    else { if (!i.man.includes(key)) return { err: 'RTNETLINK answers: Cannot assign requested address', code: 2 }; i.man = i.man.filter(x => x !== key); }
    return { out: '' };
  }
  if (sub === 'flush') { if (!S.root) return { err: 'Failed to send flush request: Operation not permitted', code: 2 }; i.man = []; i.ra.pf = {}; return { out: '' }; }
  return { err: `Command "${sub}" is unknown, try "ip address help".`, code: 255 };
}
function ipRoute(S, fam, sub, rest) {
  const d = D(S), h = H(S);
  if (fam === 4) return { out: (d.ifs.ens18.v4 ? `default via ${d.ifs.ens18.v4.replace(/\.\d+\/\d+$/, '.1')} dev ens18 proto static\n${d.ifs.ens18.v4.replace(/\.\d+\//, '.0/')} dev ens18 proto kernel scope link src ${d.ifs.ens18.v4.split('/')[0]}` : '') };
  if (/^(show|list|ls|sh|s)$/.test(sub)) {
    let rs = sortedRoutes(h);
    if (rest[0] === 'default') rs = rs.filter(r => r.l === 0); else if (rest[0] && rest[0] !== 'dev') { const q = pp(rest[0]) || (p6(rest[0]) != null ? { n: p6(rest[0]), l: 128 } : null); if (q) rs = rs.filter(r => r.n === netOf(q.n, q.l) && r.l === q.l); }
    const lines = rs.map(r => routeLine(r)); if (fam !== 6 && !rest.length && d.ifs.ens18.v4) lines.unshift(...ipRoute(S, 4, 'show', []).out.split('\n'));
    return { out: (!rest.length ? ['::1 dev lo proto kernel metric 256 pref medium'] : []).concat(lines).join('\n') };
  }
  if (sub === 'get') {
    const n = p6(rest[0] || ''); if (n == null) return { err: `Error: inet6 prefix is expected rather than "${rest[0] || ''}".`, code: 1 };
    const r = V.hostLookup(S.L, S.rn, n); if (!r) return { err: 'RTNETLINK answers: Network is unreachable', code: 2 };
    const src = V.srcFor(S.L, S.rn, n);
    return { out: `${f6(n)} from :: ${r.via != null ? 'via ' + f6(r.via) + ' ' : ''}dev ${r.ifn} proto ${r.r.proto === 'boot' ? 'boot' : r.r.proto} src ${src != null ? f6(src) : '::'} metric ${r.r.metric} pref ${r.r.pref || 'medium'}` };
  }
  if (sub === 'add' || sub === 'del' || sub === 'delete' || sub === 'replace') {
    if (!S.root) return { err: 'RTNETLINK answers: Operation not permitted', code: 2 };
    const dst = rest[0]; const q = dst === 'default' ? { n: 0n, l: 0 } : pp(dst || '') || (p6(dst || '') != null ? { n: p6(dst), l: 128 } : null);
    if (!q) return { err: `Error: inet6 prefix is expected rather than "${dst || ''}".`, code: 1 };
    const k = rest.indexOf('via'), via = k >= 0 ? p6(rest[k + 1] || '') : null; if (k >= 0 && via == null) return { err: `Error: inet6 address is expected rather than "${rest[k + 1] || ''}".`, code: 1 };
    const km = rest.indexOf('metric'), metric = km >= 0 ? +rest[km + 1] : 1024;
    const dv = devArg(rest);
    if (sub === 'add' || sub === 'replace') {
      if (via != null && isLL(via) && !dv) return { err: 'Error: Nexthop has invalid gateway.', code: 2 };
      if (via != null && !isLL(via) && !V.hostLookup(S.L, S.rn, via)) return { err: 'Error: Nexthop has invalid gateway.', code: 2 };
      const e = { n: f6(netOf(q.n, q.l)), l: q.l, via: via != null ? f6(via) : null, dev: 'ens18', metric };
      if (sub === 'add' && d.mr.some(r => r.n === e.n && r.l === e.l && r.metric === metric)) return { err: 'RTNETLINK answers: File exists', code: 2 };
      d.mr = d.mr.filter(r => !(r.n === e.n && r.l === e.l && r.metric === metric)); d.mr.push(e); return { out: '' };
    }
    const nn = f6(netOf(q.n, q.l)), before = d.mr.length;
    d.mr = d.mr.filter(r => !(r.n === nn && r.l === q.l && (via == null || r.via === f6(via))));
    if (d.mr.length !== before) return { out: '' };
    if (q.l === 0) { const rt = d.ifs.ens18.ra.rt; const key = via != null ? f6(via) : Object.keys(rt)[0]; if (key && rt[key]) { delete rt[key]; return { out: '' }; } }
    else { const ol = d.ifs.ens18.ra.ol || {}; if (ol[nn + '/' + q.l]) { delete ol[nn + '/' + q.l]; return { out: '' }; } }
    return { err: 'RTNETLINK answers: No such process', code: 2 };
  }
  if (sub === 'flush') { if (!S.root) return { err: 'Failed to send flush request: Operation not permitted', code: 2 }; d.mr = []; const i = D(S).ifs.ens18; if (rest[0] === 'default' || rest.includes('proto')) i.ra.rt = {}; else { i.ra.rt = {}; i.ra.ol = {}; } return { out: '' }; }
  return { err: `Command "${sub}" is unknown, try "ip route help".`, code: 255 };
}
function ipNeigh(S) {
  const L = S.L, d = D(S), i = d.ifs.ens18, o = [];
  const seen = new Set();
  for (const r of Object.values(i.ra.rt)) { seen.add(r.ll); o.push(`${r.ll} dev ens18 lladdr ${V.macLinux(r.mac)} router ${V.hostLookup(L, S.rn, p6('2001:db8:ffff::1')) && V.hostLookup(L, S.rn, p6('2001:db8:ffff::1')).via === p6(r.ll) ? 'REACHABLE' : 'STALE'}`); }
  for (const g of (H(S).routes || []).filter(r => r.l === 0 && r.via != null && r.proto !== 'ra')) { const ll = f6(g.via); if (seen.has(ll)) continue; seen.add(ll); const m = (L.c.seg[i.seg] || []).find(x => V.owns(L, x.d, g.via)); o.push(m ? `${ll} dev ens18 lladdr ${V.macLinux(L.D[m.d].ifs[m.ifn].mac)} router REACHABLE` : `${ll} dev ens18 FAILED`); }
  for (const e of L.ev.filter(x => x.k === 'ping' && x.d === S.rn && x.onlink)) { if (seen.has(e.dst)) continue; seen.add(e.dst); o.push(`${e.dst} dev ens18 ${e.mac ? 'lladdr ' + e.mac + ' REACHABLE' : 'FAILED'}`); }
  return { out: o.join('\n') };
}
function ipLink(S, br, sub, rest) {
  const d = D(S), i = d.ifs.ens18;
  if (sub === 'set') {
    if (!S.root) return { err: 'RTNETLINK answers: Operation not permitted', code: 2 };
    const dv = rest[0] === 'dev' ? rest[1] : rest[0]; if (dv !== 'ens18') return { err: `Cannot find device "${dv}"`, code: 1 };
    if (rest.includes('down')) { i.up = false; i.ra = { rt: {}, pf: {}, ol: {} }; } else if (rest.includes('up')) i.up = true;
    return { out: '' };
  }
  const up = V.hostUp(S.L, d, 'ens18');
  if (br) return { out: `lo               UNKNOWN        00:00:00:00:00:00 <LOOPBACK,UP,LOWER_UP> \nens18            ${up ? 'UP' : 'DOWN'}           ${V.macLinux(i.mac)} ${up ? '<BROADCAST,MULTICAST,UP,LOWER_UP>' : '<BROADCAST,MULTICAST>'} ` };
  return { out: `1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN mode DEFAULT group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n2: ens18: ${up ? '<BROADCAST,MULTICAST,UP,LOWER_UP>' : '<BROADCAST,MULTICAST>'} mtu 1500 qdisc fq_codel state ${up ? 'UP' : 'DOWN'} mode DEFAULT group default qlen 1000\n    link/ether ${V.macLinux(i.mac)} brd ff:ff:ff:ff:ff:ff\n    altname enp0s18` };
}
function ipMaddr(S) {
  const d = D(S), h = H(S), groups = new Set();
  for (const a of h.addrs) groups.add(f6(V.solNode(a.n)));
  const macs = [...groups].map(g => '33:33:' + (p6(g) & 0xffffffffn).toString(16).padStart(8, '0').match(/../g).join(':'));
  return { out: ['1:\tlo', '\tinet  224.0.0.1', '\tinet6 ff02::1', '\tinet6 ff01::1', '2:\tens18', '\tlink  33:33:00:00:00:01', ...[...new Set(macs)].map(m => '\tlink  ' + m), '\tlink  01:00:5e:00:00:01', '\tinet  224.0.0.1', ...[...groups].map(g => '\tinet6 ' + g), '\tinet6 ff02::1', '\tinet6 ff01::1'].join('\n') };
}

// ================================================================ ping, traceroute, rdisc6
function routerHopAddr(L, r) {
  const last = r.hops && r.hops.length ? r.hops[r.hops.length - 1] : null;
  if (!last) return null; const A = L.c.A[last.d + '|' + last.ifn]; if (!A) return null; const g = A.gl.find(x => !x.dup); return g ? g.n : A.ll;
}
CMDS.ping = (S, a) => {
  let count = 4, iface = null, fam = 0; const args = [];
  for (let k = 0; k < a.length; k++) { const x = a[k]; if (x === '-c') count = Math.min(20, Math.max(1, +a[++k] || 4)); else if (/^-c\d+$/.test(x)) count = +x.slice(2); else if (x === '-I') iface = a[++k]; else if (x === '-6') fam = 6; else if (x === '-4') fam = 4; else if (x === '-n' || x === '-q') continue; else if (x === '-W' || x === '-i' || x === '-s') k++; else if (/^-/.test(x)) return { err: `ping: invalid option -- '${x.slice(1)}'`, code: 2 }; else args.push(x); }
  if (!args.length) return { err: 'ping: usage error: Destination address required', code: 1 };
  const L = S.L, host = args[0]; let name = null, dst; const warn = [];
  let raw = host.replace(/%(\w+)$/, (m, i) => { iface = iface || i; return ''; });
  if (V.v4n(raw) != null || fam === 4) return { err: '(simulateur) ce laboratoire ne modélise que le plan IPv6 : utilise une adresse ou un nom IPv6.', code: 2 };
  dst = p6(raw);
  if (dst == null) { const r = V.lookupName(L, S.rn, raw); if (r.err) return { err: `ping: ${host}: ${r.err}`, code: 2 }; if (r.v4) return { err: '(simulateur) ce nom ne possède qu\'un enregistrement A : ce laboratoire ne modélise que le plan IPv6.', code: 2 }; dst = r.addr; name = r.name; }
  if (isLL(dst) && !iface) warn.push('ping: Warning: IPv6 link-local address on ICMP datagram socket may require ifname or scope-id => use: address%<ifname|scope-id>');
  if (iface && iface !== 'ens18' && iface !== 'lo') return { err: `ping: SO_BINDTODEVICE ${iface}: No such device`, code: 2 };
  const r = V.ping(L, S.rn, dst, { count: true });
  const label = name ? `${name} (${f6(dst)})` : f6(dst) + (iface && isLL(dst) ? '%' + iface : '');
  V.ev(L, 'ping', { d: S.rn, dst: f6(dst), ok: r.ok, name, src: r.src != null ? f6(r.src) : null, nat64: !!r.nat64 });
  if (!r.ok && (r.why === 'nosrc' || (r.why === 'noroute' && r.at === S.rn))) return { err: [...warn, 'ping: connect: Network is unreachable'].join('\n'), code: 2 };
  const scope = iface && isLL(dst) ? '%' + iface : ''; // iputils garde l'identifiant de zone des adresses lien-local
  const o = [...warn, `PING ${name ? host : f6(dst) + scope} (${f6(dst)}${scope}) 56 data bytes`];
  const routers = r.hops ? r.hops.filter(h => L.D[h.d].kind === 'ios').length - (r.ok && L.D[r.at] && L.D[r.at].kind === 'ios' ? 1 : 0) : 0;
  const ttl = 64 - Math.max(0, routers) - (r.nat64 ? 7 : 0);
  if (r.ok) {
    const base = r.nat64 ? 18.4 : 0.3 + routers * 0.21; const t = [];
    for (let k = 1; k <= count; k++) { const v = +(base + ((k * 37) % 11) / 100).toFixed(3); t.push(v); o.push(`64 bytes from ${label}: icmp_seq=${k} ttl=${ttl} time=${v.toFixed(v < 1 ? 3 : v < 10 ? 2 : 1)} ms`); }
    const avg = t.reduce((s, x) => s + x, 0) / t.length;
    o.push('', `--- ${name ? host : f6(dst) + (iface && isLL(dst) ? '%' + iface : '')} ping statistics ---`, `${count} packets transmitted, ${count} received, 0% packet loss, time ${(count - 1) * 1001}ms`, `rtt min/avg/max/mdev = ${Math.min(...t).toFixed(3)}/${avg.toFixed(3)}/${Math.max(...t).toFixed(3)}/0.021 ms`);
    return { out: o.join('\n') };
  }
  let errLine = null;
  if (r.why === 'nd' && r.at === S.rn) errLine = `From ${r.src != null ? f6(r.src) : '::'} icmp_seq=%d Destination unreachable: Address unreachable`;
  else if (r.why === 'noroute' && L.D[r.at].kind === 'ios') { const ad = routerHopAddr(L, r); errLine = `From ${ad != null ? f6(ad) : r.at} icmp_seq=%d Destination unreachable: No route`; }
  else if (r.why === 'noroute' && L.D[r.at].kind === 'linux') { const x = (L.c.H[r.at] || { addrs: [] }).addrs.find(z => z.scope === 'global'); errLine = `From ${x ? f6(x.n) : r.at} icmp_seq=%d Destination unreachable: No route`; }
  else if (r.why === 'acl' && !r.back) { const ad = routerHopAddr(L, r); errLine = `From ${ad != null ? f6(ad) : r.at} icmp_seq=%d Destination unreachable: Administratively prohibited`; }
  else if (r.why === 'nd' && L.D[r.at].kind === 'ios' && !r.back) { const ad = routerHopAddr(L, r); errLine = `From ${ad != null ? f6(ad) : r.at} icmp_seq=%d Destination unreachable: Address unreachable`; }
  if (errLine) for (let k = 1; k <= count; k++) o.push(errLine.replace('%d', k));
  o.push('', `--- ${name ? host : f6(dst) + (iface && isLL(dst) ? '%' + iface : '')} ping statistics ---`, `${count} packets transmitted, 0 received, ${errLine ? `+${count} errors, ` : ''}100% packet loss, time ${(count - 1) * 1013 + 29}ms`, '');
  return { out: o.join('\n').replace(/\n$/, ''), code: 1 };
};
CMDS.traceroute = CMDS.traceroute6 = (S, a) => {
  const args = a.filter(x => !/^-/.test(x)); if (!args.length) return { err: 'Usage:\n  traceroute [ -46dFITnreAUDV ] [ -f first_ttl ] [ -g gate,... ] [ -i device ] [ -m max_ttl ] host', code: 2 };
  const L = S.L; let dst = p6(args[0]), name = args[0];
  if (dst == null) { const r = V.lookupName(L, S.rn, args[0]); if (r.err || r.v4) return { err: `${args[0]}: ${r.err || 'Address family for hostname not supported'}\nCannot handle "host" cmdline arg \`${args[0]}' on position 1 (argc 2)`, code: 2 }; dst = r.addr; }
  const src = V.srcFor(L, S.rn, dst); if (src == null) return { err: 'connect: Network is unreachable', code: 1 };
  const r = V.fwd(L, S.rn, dst, { proto: 'udp', dport: 33434, src, dst }, {});
  V.ev(L, 'trace', { d: S.rn, dst: f6(dst), ok: r.ok });
  const o = [`traceroute to ${name} (${f6(dst)}), 30 hops max, 80 byte packets`];
  r.hops.forEach((h, k) => { const ad = f6(V.hopAddr(L, h, dst)); const t = (0.3 + k * 0.25).toFixed(3); o.push(` ${k + 1}  ${ad} (${ad})  ${t} ms  ${(+t - 0.03).toFixed(3)} ms  ${(+t - 0.05).toFixed(3)} ms`); });
  if (r.nat64) o.push(` ${r.hops.length + 1}  ${f6(dst)} (${f6(dst)})  18.412 ms  18.377 ms  18.402 ms`);
  if (!r.ok) for (let k = r.hops.length + 1; k <= r.hops.length + 3; k++) o.push(` ${k}  * * *`);
  return { out: o.join('\n') };
};
function raText(ra) {
  const yn = b => (b ? 'Yes' : 'No').padStart(13);
  const o = ['', 'Hop limit                 :           64 (      0x40)', `Stateful address conf.    :${yn(ra.M)}`, `Stateful other conf.      :${yn(ra.O)}`, 'Mobile home agent         :           No', `Router preference         :${ra.pref.padStart(13)}`, 'Neighbor discovery proxy  :           No',
    `Router lifetime           : ${String(ra.life).padStart(12)} (0x${ra.life.toString(16).padStart(8, '0')}) seconds`, 'Reachable time            :  unspecified (0x00000000)', 'Retransmit time           :  unspecified (0x00000000)',
    ` Source link-layer address: ${V.macLinux(ra.mac).toUpperCase()}`];
  if (ra.mtu) o.push(` MTU                      : ${String(ra.mtu).padStart(12)} bytes (valid)`);
  for (const p of ra.pfx) o.push(` Prefix                   : ${p.n}/${p.l}`, `  On-link                 :${yn(p.L)}`, `  Autonomous address conf.:${yn(p.A)}`, `  Valid time              : ${String(p.valid).padStart(12)} (0x${p.valid.toString(16).padStart(8, '0')}) seconds`, `  Pref. time              : ${String(p.pref).padStart(12)} (0x${p.pref.toString(16).padStart(8, '0')}) seconds`);
  for (const r of ra.rdnss) o.push(` Recursive DNS server     : ${r}`, '  DNS servers lifetime    :         1800 (0x00000708) seconds');
  o.push(` from ${ra.ll}`);
  return o.join('\n');
}
CMDS.rdisc6 = (S, a) => {
  const args = a.filter(x => !/^-/.test(x)); const ifn = args[0];
  if (!ifn) return { err: 'rdisc6: missing interface name\nUsage: rdisc6 [options] [IPv6 address] <interface>\nTry "rdisc6 -h" for more information.', code: 2 };
  if (ifn !== 'ens18') return { err: `rdisc6: ${ifn}: No such device`, code: 2 };
  const L = S.L, d = D(S), i = d.ifs.ens18; const list = V.hostUp(L, d, 'ens18') ? (L.c.ra[i.seg] || []).filter(x => x.from !== d.name) : [];
  V.ev(L, 'rdisc6', { d: S.rn, n: list.length, flags: list.map(x => ({ M: x.M, O: x.O, ll: x.ll, pref: x.pref })) });
  const o = ['Soliciting ff02::2 (ff02::2) on ens18...'];
  if (!list.length) { o.push('Timed out.', 'Timed out.', 'Timed out.', 'No response.'); return { out: o.join('\n'), code: 2 }; }
  for (const ra of a.includes('-1') ? list.slice(0, 1) : list) o.push(raText(ra));
  return { out: o.join('\n') };
};
CMDS.radvdump = S => {
  const L = S.L, d = D(S); if (!d.svc.radvd) return { err: 'bash: radvdump: command not found', code: 127 };
  const list = (L.c.ra[d.ifs.ens18.seg] || []).filter(x => x.from !== d.name); const o = [];
  for (const ra of list) {
    o.push('#', '# radvd configuration generated by radvdump 2.20', `# based on Router Advertisement from ${ra.ll}`, '# received by interface ens18', '#', '', 'interface ens18', '{', '\tAdvSendAdvert on;', '\t# Note: {Min,Max}RtrAdvInterval cannot be obtained with radvdump', `\tAdvManagedFlag ${ra.M ? 'on' : 'off'};`, `\tAdvOtherConfigFlag ${ra.O ? 'on' : 'off'};`, '\tAdvReachableTime 0;', '\tAdvRetransTimer 0;', '\tAdvCurHopLimit 64;', `\tAdvDefaultLifetime ${ra.life};`, '\tAdvHomeAgentFlag off;', `\tAdvDefaultPreference ${ra.pref};`, '\tAdvSourceLLAddress on;');
    if (ra.mtu) o.push(`\tAdvLinkMTU ${ra.mtu};`);
    for (const p of ra.pfx) o.push('', `\tprefix ${p.n}/${p.l}`, '\t{', `\t\tAdvValidLifetime ${p.valid};`, `\t\tAdvPreferredLifetime ${p.pref};`, `\t\tAdvOnLink ${p.L ? 'on' : 'off'};`, `\t\tAdvAutonomous ${p.A ? 'on' : 'off'};`, '\t\tAdvRouterAddr off;', '\t}; # End of prefix definition');
    o.push('', '}; # End of interface definition', '');
  }
  V.ev(L, 'rdisc6', { d: S.rn, n: list.length });
  return { out: o.join('\n') };
};

// ================================================================ ss, sysctl
CMDS.ss = (S, a) => {
  const f = {}; for (const x of a) if (/^-[a-zA-Z0-9]+$/.test(x)) for (const ch of x.slice(1)) f[ch] = true;
  let socks = V.sockets(S.L, D(S));
  const tcp = f.t || (!f.t && !f.u), udp = f.u;
  socks = socks.filter(s => (s.proto === 'tcp' && tcp) || (s.proto === 'udp' && udp));
  if (f['6']) socks = socks.filter(s => s.v6); if (f['4']) socks = socks.filter(s => !s.v6);
  if (!f.l) socks = f.a ? socks : [];
  const both = tcp && udp;
  const rows = socks.map(s => { const svc = s.port === 443 ? 'https' : s.port === 80 ? 'http' : s.port === 53 ? 'domain' : s.port === 22 ? 'ssh' : s.port === 547 ? 'dhcpv6-server' : s.port; const port = f.n ? s.port : svc; return [both ? s.proto : null, s.proto === 'tcp' ? 'LISTEN' : 'UNCONN', '0', s.proto === 'tcp' ? '4096' : '0', `${s.addr}:${port}`, `${s.v6 ? '[::]' : '0.0.0.0'}:*`, f.p ? (S.root ? `users:(("${s.proc}",pid=${s.pid},fd=${s.fd}))` : '') : ''].filter(x => x !== null); });
  const head = [both ? 'Netid' : null, 'State', 'Recv-Q', 'Send-Q', 'Local Address:Port', 'Peer Address:Port', 'Process'].filter(x => x !== null);
  const w = head.map((h, k) => Math.max(h.length, ...rows.map(r => String(r[k]).length)));
  const fmt = r => r.map((c, k) => k === head.length - 1 ? c : (k === head.length - 3 ? String(c).padStart(w[k]) : String(c).padEnd(w[k]))).join(' ');
  V.ev(S.L, 'ss', { d: S.rn });
  return { out: [fmt(head), ...rows.map(fmt)].join('\n') };
};
CMDS.sysctl = (S, a) => {
  const d = D(S); const out = [], err = [];
  const show = k => d.sysctl[k] != null ? out.push(`${k} = ${d.sysctl[k]}`) : err.push(`sysctl: cannot stat /proc/sys/${k.replace(/\./g, '/')}: No such file or directory`);
  const set = (k, v) => { if (d.sysctl[k] == null) { err.push(`sysctl: cannot stat /proc/sys/${k.replace(/\./g, '/')}: No such file or directory`); return; } if (!S.root) { err.push(`sysctl: permission denied on key "${k}"`); return; } setSys(S, k, v); out.push(`${k} = ${v}`); };
  const loadFile = p => { const t = V.rd(d, p); if (t == null) { err.push(`sysctl: cannot open "${p}": No such file or directory`); return; } for (const l of t.split('\n')) { const m = l.match(/^\s*([\w.]+)\s*=\s*(\S+)/); if (m) set(m[1], m[2]); } };
  if (!a.length) return { err: 'Usage:\n sysctl [options] [variable[=value] ...]', code: 255 };
  for (let k = 0; k < a.length; k++) {
    const x = a[k];
    if (x === '-a' || x === '--all') { Object.keys(d.sysctl).sort().forEach(show); continue; }
    if (x === '-w' || x === '-q' || x === '-n') continue;
    if (x === '-p') { loadFile(a[k + 1] && !a[k + 1].startsWith('-') ? a[++k] : '/etc/sysctl.conf'); continue; }
    if (x === '--system') { for (const p of V.glob(d, '/etc/sysctl.d', '.conf')) { out.push(`* Applying ${p} ...`); loadFile(p); } continue; }
    const m = x.match(/^([\w.]+)=(.*)$/); if (m) set(m[1], m[2]); else show(x);
  }
  return { out: out.join('\n'), err: err.join('\n'), code: err.length ? 1 : 0 };
};

// ================================================================ systemd
const unitOf = u => String(u || '').replace(/\.service$/, '');
const ALIAS = { 'systemd-networkd.service': 'systemd-networkd', sshd: 'ssh', 'kea-dhcp6': 'kea-dhcp6-server' };
function ago(L, since) { const s = Math.max(1, Math.floor(L.t - since)); return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.floor(s / 60)}min ago` : `${Math.floor(s / 3600)}h ago`; }
function svcStatus(S, u) {
  const L = S.L, d = D(S), x = d.svc[u]; const [desc, unit, bin] = V.SVCDESC[u];
  const dot = x.active === 'active' ? '●' : x.active === 'failed' ? '×' : '○';
  const when = `Wed 2026-12-16 ${V.two(V.clk({ t: x.since }).getUTCHours())}:${V.two(V.clk({ t: x.since }).getUTCMinutes())}:${V.two(V.clk({ t: x.since }).getUTCSeconds())} CET`;
  const o = [`${dot} ${u}.service - ${desc}`, `     Loaded: loaded (${unit}; ${x.enabled ? 'enabled' : 'disabled'}; preset: enabled)`];
  if (x.active === 'active') o.push(`     Active: active (running) since ${when}; ${ago(L, x.since)}`, `   Main PID: ${x.pid || d.pid} (${bin})`, '      Tasks: 2 (limit: 4596)', '     Memory: 4.8M (peak: 6.1M)', '        CPU: 38ms', `     CGroup: /system.slice/${u}.service`, `             └─${x.pid || d.pid} ${bin}`);
  else if (x.active === 'failed') o.push(`     Active: failed (Result: exit-code) since ${when}; ${ago(L, x.since)}`, `    Process: ${d.pid} ExecStart=/usr/sbin/${bin} (code=exited, status=1/FAILURE)`, `   Main PID: ${d.pid} (code=exited, status=1/FAILURE)`, '        CPU: 12ms');
  else o.push('     Active: inactive (dead)');
  const j = (d.jr[u] || []).slice(-8); if (j.length) o.push('', ...j);
  return o.join('\n');
}
CMDS.systemctl = (S, a) => {
  const L = S.L, d = D(S); const now = a.includes('--now'); const args = a.filter(x => !/^-/.test(x));
  const verb = args[0] || 'list-units';
  if (verb === 'daemon-reload') return S.root ? { out: '' } : { err: 'Failed to reload daemon: Interactive authentication required.', code: 1 };
  if (verb === 'list-units') return { out: '  UNIT                       LOAD   ACTIVE SUB     DESCRIPTION\n' + Object.entries(d.svc).map(([u, x]) => `  ${(u + '.service').padEnd(26)} loaded ${x.active.padEnd(6)} ${(x.active === 'active' ? 'running' : 'dead').padEnd(7)} ${V.SVCDESC[u][0]}`).join('\n') + `\n\n${Object.keys(d.svc).length} loaded units listed.` };
  const units = args.slice(1).map(x => ALIAS[x] || unitOf(x));
  if (!units.length) return { err: `Too few arguments.`, code: 1 };
  const out = [], err = []; let code = 0;
  for (const u of units) {
    const x = d.svc[u];
    if (!x) { if (verb === 'status') { err.push(`Unit ${u}.service could not be found.`); code = 4; } else { err.push(`Failed to ${verb} ${u}.service: Unit ${u}.service not found.`); code = 5; } continue; }
    if (verb === 'status') { out.push(svcStatus(S, u)); if (x.active !== 'active') code = 3; continue; }
    if (verb === 'is-active') { out.push(x.active); if (x.active !== 'active') code = 3; continue; }
    if (verb === 'is-enabled') { out.push(x.enabled ? 'enabled' : 'disabled'); if (!x.enabled) code = 1; continue; }
    if (!S.root) { err.push(`Failed to ${verb} ${u}.service: Interactive authentication required.\nSee system logs and 'systemctl status ${u}.service' for details.`); code = 1; continue; }
    const fail = () => { err.push(`Job for ${u}.service failed because the control process exited with error code.\nSee "systemctl status ${u}.service" and "journalctl -xeu ${u}.service" for details.`); code = 1; };
    const sysv = ['nginx', 'radvd', 'unbound', 'ssh'].includes(u);
    if (verb === 'start' || verb === 'restart') { if (verb === 'restart' || x.active !== 'active') { if (x.active === 'active') V.svcStop(L, d, u); if (u === 'systemd-networkd') V.reconfigure(L, d); if (!V.svcStart(L, d, u).ok) fail(); } }
    else if (verb === 'stop') V.svcStop(L, d, u);
    else if (verb === 'reload') {
      if (x.active !== 'active') { err.push(`${u}.service is not active, cannot reload.`); code = 1; }
      else if (u === 'kea-dhcp6-server') { err.push(`Failed to reload ${u}.service: Job type reload is not applicable for unit ${u}.service.`); code = 1; }
      else if (u === 'nginx') { const n = V.parseNginx(d); if (n.err) { V.jr(d, u, `${V.jts(L)} ${d.host} nginx[${d.pid}]: ${n.err.replace(/^nginx: /, '')}`); err.push(`Job for nginx.service failed.\nSee "systemctl status nginx.service" and "journalctl -xeu nginx.service" for details.`); code = 1; } else { d.ngx = n; V.jr(d, u, `${V.jts(L)} ${d.host} systemd[1]: Reloaded nginx.service - ${V.SVCDESC.nginx[0]}.`); } }
      else if (u === 'systemd-networkd') d.net = V.netConfig(d, 'ens18');
      else if (!V.loadService(L, d, u)) fail();
    }
    else if (verb === 'enable' || verb === 'disable') {
      const was = x.enabled; x.enabled = verb === 'enable';
      if (sysv) out.push(`Synchronizing state of ${u}.service with SysV service script with /usr/lib/systemd/systemd-sysv-install.`, `Executing: /usr/lib/systemd/systemd-sysv-install ${verb} ${u}`);
      if (verb === 'enable' && !was) out.push(`Created symlink '/etc/systemd/system/multi-user.target.wants/${u}.service' → '/usr/lib/systemd/system/${u}.service'.`);
      if (verb === 'disable' && was) out.push(`Removed '/etc/systemd/system/multi-user.target.wants/${u}.service'.`);
      if (now) { if (verb === 'enable' && x.active !== 'active') { if (!V.svcStart(L, d, u).ok) fail(); } if (verb === 'disable') V.svcStop(L, d, u); }
    }
    else { err.push(`Unknown command verb '${verb}'.`); code = 1; }
  }
  V.ev(L, 'systemctl', { d: S.rn, verb, units });
  return { out: out.join('\n'), err: err.join('\n'), code };
};
CMDS.journalctl = (S, a) => {
  const d = D(S); let u = null, n = 10;
  for (let k = 0; k < a.length; k++) { if (a[k] === '-u') u = a[++k]; else if (/^-u.+/.test(a[k])) u = a[k].slice(2); else if (a[k] === '-n') n = +a[++k] || 10; else if (/^-xeu$/.test(a[k])) u = a[++k]; }
  if (!u) return { err: '(simulateur) précise une unité : journalctl -u <service>', code: 1 };
  u = ALIAS[u] || unitOf(u);
  const lines = (d.jr[u] || []).slice(-n);
  return { out: lines.length ? lines.join('\n') : '-- No entries --' };
};
CMDS.networkctl = (S, a) => {
  const L = S.L, d = D(S), h = H(S); const verb = a[0] || 'list';
  const managed = d.net && d.svc['systemd-networkd'].active === 'active';
  const oper = !V.hostUp(L, d, 'ens18') ? 'no-carrier' : h.addrs.some(x => x.scope === 'global') ? 'routable' : h.addrs.length ? 'degraded' : 'carrier';
  if (verb === 'list') return { out: `IDX LINK  TYPE     OPERATIONAL SETUP     \n  1 lo    loopback carrier     unmanaged\n  2 ens18 ether    ${oper.padEnd(11)} ${managed ? 'configured' : 'unmanaged'}\n\n2 links listed.` };
  if (verb === 'status') {
    if (a[1] && a[1] !== 'ens18') return { err: `Interface "${a[1]}" not found.`, code: 1 };
    const gw = h.routes.filter(r => r.l === 0 && r.via != null).map(r => f6(r.via));
    const addrs = h.addrs.slice().reverse().map(x => f6(x.n) + (x.src === 'dhcp6' ? ' (DHCPv6 via ' + ((L.c.lease.find(z => z.client === d.name) || {}).link || '?') + ')' : ''));
    const o = ['● 2: ens18', '                   Link File: /usr/lib/systemd/network/99-default.link', `                Network File: ${managed ? d.net.file : 'n/a'}`, `                       State: ${oper} (${managed ? 'configured' : 'unmanaged'})`, `                Online state: ${oper === 'routable' ? 'online' : 'offline'}`, '                        Type: ether', '                      Driver: virtio_net', `            Hardware Address: ${V.macLinux(d.ifs.ens18.mac)}`, '                         MTU: 1500 (min: 68, max: 65535)'];
    if (addrs.length) o.push(`                     Address: ${addrs[0]}`, ...addrs.slice(1).map(x => '                              ' + x));
    if (gw.length) o.push(`                     Gateway: ${gw[0]}`, ...gw.slice(1).map(x => '                              ' + x));
    if (h.dns.length) o.push(`                         DNS: ${h.dns.join(' ')}`); if (h.dom.length) o.push(`              Search Domains: ${h.dom.join(' ')}`);
    if (h.want) o.push(`       DHCPv6 Client DUID: DUID-EN/Vendor:${V.duidOf(d).slice(12).replace(/:/g, '')}`);
    const j = (d.jr['systemd-networkd'] || []).slice(-5); if (j.length) o.push('', ...j);
    V.ev(L, 'networkctl', { d: S.rn, verb });
    return { out: o.join('\n') };
  }
  if (verb === 'reload' || verb === 'reconfigure' || verb === 'renew') {
    if (!S.root) return { err: `Failed to ${verb === 'reload' ? 'reload network settings' : verb + ' interface'}: Interactive authentication required.`, code: 1 };
    if (d.svc['systemd-networkd'].active !== 'active') return { err: 'Failed to connect to bus: systemd-networkd is not running', code: 1 };
    if (verb === 'reload') { const before = JSON.stringify(d.net); V.loadService(L, d, 'systemd-networkd'); if (JSON.stringify(d.net) !== before) V.reconfigure(L, d); }
    else { if (a[1] && a[1] !== 'ens18') return { err: `Failed to resolve interface "${a[1]}": No such device`, code: 1 }; if (!a[1]) return { err: 'Interface name not specified.', code: 1 }; V.reconfigure(L, d); V.jr(d, 'systemd-networkd', `${V.jts(L)} ${d.host} systemd-networkd[${d.pid}]: ens18: Reconfiguring with ${d.net ? d.net.file : '(none)'}.`); }
    V.ev(L, 'networkctl', { d: S.rn, verb }); return { out: '' };
  }
  return { err: `Unknown command verb '${verb}'.`, code: 1 };
};
CMDS.resolvectl = (S, a) => {
  const L = S.L, h = H(S); const verb = a[0] || 'status';
  V.ev(L, 'resolvectl', { d: S.rn, verb });
  if (verb === 'status') {
    const o = ['Global', '         Protocols: +LLMNR +mDNS -DNSOverTLS DNSSEC=no/unsupported', '  resolv.conf mode: stub', '', 'Link 2 (ens18)', `    Current Scopes: ${h.dns.length ? 'DNS ' : ''}LLMNR/IPv4 LLMNR/IPv6`, `         Protocols: ${h.dns.length ? '+DefaultRoute' : '-DefaultRoute'} +LLMNR -mDNS -DNSOverTLS DNSSEC=no/unsupported`];
    if (h.dns.length) o.push(`Current DNS Server: ${h.dns[0]}`, `       DNS Servers: ${h.dns.join(' ')}`); if (h.dom.length) o.push(`        DNS Domain: ${h.dom.join(' ')}`);
    return { out: o.join('\n') };
  }
  if (verb === 'dns') return { out: `Global:\nLink 2 (ens18): ${h.dns.join(' ')}` };
  if (verb === 'domain') return { out: `Global:\nLink 2 (ens18): ${h.dom.join(' ')}` };
  if (verb === 'flush-caches') return { out: '' };
  if (verb === 'query') {
    const name = a[1]; if (!name) return { err: 'Too few arguments.', code: 1 };
    if (!h.dns.length) return { err: `${name}: resolve call failed: No appropriate name servers or networks for name found`, code: 1 };
    const r6 = V.lookupName(L, S.rn, name); if (r6.err) return { err: `${name}: resolve call failed: ${/Temporary/.test(r6.err) ? 'All attempts to contact name servers or networks failed' : `'${name}' not found`}`, code: 1 };
    return { out: `${r6.name || name}: ${r6.addr != null ? f6(r6.addr) : r6.v4}${' '.repeat(10)}-- link: ens18\n\n-- Information acquired via protocol DNS in 2.8ms.\n-- Data is authenticated: no; Data was acquired via local or encrypted transport: no\n-- Data from: network` };
  }
  return { err: `Unknown command verb '${verb}'.`, code: 1 };
};

// ================================================================ DNS et web
const DIGV = '9.20.15-1~deb13u1-Debian';
CMDS.dig = (S, a) => {
  const L = S.L, d = D(S); let server = null, type = 'A', name = null, short = false;
  for (const x of a) { if (x.startsWith('@')) server = x.slice(1); else if (x === '+short') short = true; else if (/^\+/.test(x)) continue; else if (/^(A|AAAA|MX|TXT|PTR|NS|SOA|CNAME|ANY)$/i.test(x)) type = x.toUpperCase(); else if (x === '-6' || x === '-4') continue; else name = x; }
  if (!name) name = '.';
  const q = name.replace(/\.?$/, '.');
  let r, srvTxt;
  if (server) { if (p6(server) == null) { const lk = V.lookupName(L, S.rn, server); if (lk.err) return { err: `dig: couldn't get address for '${server}': not found`, code: 10 }; server = f6(lk.addr); } r = V.resolve(L, S.rn, name, type, server); srvTxt = `${cn(server)}#53(${cn(server)}) (UDP)`; }
  else { const h = H(S); r = h.dns.length ? V.resolve(L, S.rn, name, type) : { st: 'SERVFAIL', ans: [] }; if (r.st === 'timeout' || r.st === 'refused-port') r = { st: 'SERVFAIL', ans: [] }; srvTxt = '127.0.0.53#53(127.0.0.53) (UDP)'; }
  V.ev(L, 'dig', { d: S.rn, name: q, type, st: r.st, ans: (r.ans || []).map(x => x.val), server: server || null });
  if (r.st === 'timeout' || r.st === 'noserver' || r.st === 'refused-port') {
    const s = server || '127.0.0.53';
    const why = r.st === 'refused-port' ? 'connection refused' : 'timed out';
    return { out: `;; communications error to ${s}#53: ${why}\n;; communications error to ${s}#53: ${why}\n;; communications error to ${s}#53: ${why}\n\n; <<>> DiG ${DIGV} <<>> ${a.join(' ')}\n;; global options: +cmd\n;; no servers could be reached`, code: 9 };
  }
  if (short) return { out: (r.ans || []).map(x => x.val).join('\n') };
  const ans = r.ans || [];
  const o = ['', `; <<>> DiG ${DIGV} <<>> ${a.join(' ')}`, ';; global options: +cmd', ';; Got answer:', `;; ->>HEADER<<- opcode: QUERY, status: ${r.st}, id: ${(V.hash(q + L.t) % 65535)}`, `;; flags: qr${r.zone ? ' aa' : ''} rd ra; QUERY: 1, ANSWER: ${ans.length}, AUTHORITY: 0, ADDITIONAL: 1`, '', ';; OPT PSEUDOSECTION:', '; EDNS: version: 0, flags:; udp: 1232', ';; QUESTION SECTION:', `;${q}\t\t\tIN\t${type}`, ''];
  if (ans.length) o.push(';; ANSWER SECTION:', ...ans.map(x => `${q}\t\t${x.ttl}\tIN\t${x.type}\t${x.val}`), '');
  o.push(';; Query time: 1 msec', `;; SERVER: ${srvTxt}`, `;; WHEN: Wed Dec 16 ${V.two(V.clk(L).getUTCHours())}:${V.two(V.clk(L).getUTCMinutes())}:${V.two(V.clk(L).getUTCSeconds())} CET 2026`, `;; MSG SIZE  rcvd: ${40 + q.length + ans.length * 28}`, '');
  return { out: o.join('\n') };
};
CMDS.host = (S, a) => {
  const L = S.L, name = a.filter(x => !/^-/.test(x))[0]; if (!name) return { err: 'Usage: host [-aCdilrTvVw] [-c class] [-N ndots] [-t type] [-W time]\n            [-R number] [-m flag] [-p port] hostname [server]', code: 1 };
  if (!H(S).dns.length) return { err: `;; communications error to 127.0.0.53#53: timed out\n;; no servers could be reached`, code: 1 };
  const c = [name, ...H(S).dom.map(x => name + '.' + x)]; const o = [];
  for (const n of name.includes('.') ? [name] : c) {
    const r6 = V.resolve(L, S.rn, n, 'AAAA'), r4 = V.resolve(L, S.rn, n, 'A');
    if (r6.st === 'timeout' || r6.st === 'SERVFAIL') return { err: `Host ${name} not found: 2(SERVFAIL)`, code: 1 };
    if (r6.st === 'NXDOMAIN' && r4.st === 'NXDOMAIN') continue;
    for (const x of r4.ans || []) o.push(`${n} has address ${x.val}`); for (const x of r6.ans || []) o.push(`${n} has IPv6 address ${x.val}`);
    V.ev(L, 'dig', { d: S.rn, name: n.replace(/\.?$/, '.'), type: 'AAAA', st: r6.st, ans: (r6.ans || []).map(x => x.val) });
    return { out: o.join('\n') };
  }
  return { err: `Host ${name} not found: 3(NXDOMAIN)`, code: 1 };
};
CMDS.curl = (S, a) => {
  const L = S.L; let url = null, head = false, insec = false, silent = false, w = null, o = null, fam = 0, verbose = false;
  for (let k = 0; k < a.length; k++) { const x = a[k]; if (x === '-I' || x === '--head') head = true; else if (x === '-k' || x === '--insecure') insec = true; else if (x === '-s' || x === '--silent' || x === '-S' || x === '-sS') silent = true; else if (x === '-6') fam = 6; else if (x === '-4') fam = 4; else if (x === '-v') verbose = true; else if (x === '-w') w = a[++k]; else if (x === '-o') o = a[++k]; else if (x === '-L' || x === '-f') continue; else if (x === '--connect-timeout' || x === '-m' || x === '--max-time') k++; else if (/^-[a-zA-Z]+$/.test(x)) { for (const ch of x.slice(1)) { if (ch === 'I') head = true; else if (ch === 'k') insec = true; else if (ch === 's' || ch === 'S') silent = true; else if (ch === '6') fam = 6; } } else url = x; }
  if (!url) return { err: "curl: try 'curl --help' or 'curl --manual' for more information", code: 2 };
  const m = url.match(/^(https?):\/\/(\[[^\]]+\]|[^/:]+)(?::(\d+))?(\/.*)?$/); if (!m) return { err: `curl: (3) URL rejected: Bad hostname`, code: 3 };
  const scheme = m[1], hostp = m[2], port = +(m[3] || (scheme === 'https' ? 443 : 80));
  if (fam === 4) return { err: '(simulateur) ce laboratoire ne modélise que le plan IPv6.', code: 7 };
  let dst, hostname = null;
  if (hostp.startsWith('[')) { dst = p6(hostp.slice(1, -1)); if (dst == null) return { err: 'curl: (3) URL rejected: Malformed input to a URL function', code: 3 }; }
  else { const r = V.lookupName(L, S.rn, hostp); if (r.err || r.v4) return { err: `curl: (6) Could not resolve host: ${hostp}`, code: 6 }; dst = r.addr; hostname = hostp; }
  const t = V.tcp(L, S.rn, dst, port, { count: true });
  V.ev(L, 'curl', { d: S.rn, dst: f6(dst), port, ok: t.ok, host: hostname, why: t.why });
  const shown = hostname || f6(dst);
  if (!t.ok) {
    if (t.why === 'timeout' || t.why === 'drop' || (t.why === 'nd' && t.at !== S.rn)) return { err: `curl: (28) Failed to connect to ${shown} port ${port} after 10002 ms: Timeout was reached`, code: 28 };
    return { err: `curl: (7) Failed to connect to ${shown} port ${port} after ${t.why === 'refused' ? 0 : 3} ms: Couldn't connect to server`, code: 7 };
  }
  if (scheme === 'https' && !insec && hostname !== 'billetterie.aurora-sport.fr') return { err: `curl: (60) SSL: no alternative certificate subject name matches target host name '${hostname || f6(dst)}'\nMore details here: https://curl.se/docs/sslcerts.html\n\ncurl failed to verify the legitimacy of the server and therefore could not\nestablish a secure connection to it. To learn more about this situation and\nhow to fix it, please visit the webpage mentioned above.`, code: 60 };
  const date = `Wed, 16 Dec 2026 ${V.two(V.clk(L).getUTCHours() - 1)}:${V.two(V.clk(L).getUTCMinutes())}:${V.two(V.clk(L).getUTCSeconds())} GMT`;
  let code, hdr, body;
  if (scheme === 'http') { code = 301; hdr = ['HTTP/1.1 301 Moved Permanently', 'Server: nginx', 'Date: ' + date, 'Content-Type: text/html', 'Content-Length: 169', 'Connection: keep-alive', 'Location: https://billetterie.aurora-sport.fr/']; body = '<html>\n<head><title>301 Moved Permanently</title></head>\n<body>\n<center><h1>301 Moved Permanently</h1></center>\n<hr><center>nginx</center>\n</body>\n</html>'; }
  else { code = 200; hdr = ['HTTP/2 200 ', 'server: nginx', 'date: ' + date, 'content-type: text/html', 'content-length: 2318', 'last-modified: Mon, 14 Dec 2026 16:02:11 GMT', 'etag: "675dac43-90e"', 'strict-transport-security: max-age=31536000', 'accept-ranges: bytes']; body = '<!doctype html>\n<html lang="fr"><head><meta charset="utf-8"><title>Billetterie — Aurora Sport</title></head>\n<body><h1>Billetterie Aurora Sport</h1><p>Match du samedi 19 décembre : ouverture des portes à 19 h.</p></body></html>'; }
  let out = head ? hdr.join('\n') + '\n' : body;
  if (o === '/dev/null' || o) out = '';
  if (w) out += w.replace(/%\{http_code\}/g, String(code)).replace(/%\{remote_ip\}/g, f6(dst)).replace(/\\n/g, '\n');
  if (verbose) out = `*   Trying [${f6(dst)}]:${port}...\n* Connected to ${shown} (${f6(dst)}) port ${port}\n` + out;
  return { out };
};

// ================================================================ outils des services
CMDS.nginx = (S, a) => {
  const L = S.L, d = D(S); if (!d.svc.nginx) return { err: 'bash: nginx: command not found', code: 127 };
  if (a.includes('-v') || a.includes('-V')) return { err: 'nginx version: nginx/1.26.3' };
  if (a.includes('-t') || a.includes('-T')) {
    if (!S.root) return { err: 'nginx: [alert] could not open error log file: open() "/var/log/nginx/error.log" failed (13: Permission denied)\n2026/12/16 09:41:07 [emerg] 2051#2051: open() "/run/nginx.pid" failed (13: Permission denied)\nnginx: configuration file /etc/nginx/nginx.conf test failed', code: 1 };
    const n = V.parseNginx(d); V.ev(L, 'nginx-t', { d: S.rn, ok: !n.err });
    if (n.err) return { err: `${n.err}\nnginx: configuration file /etc/nginx/nginx.conf test failed`, code: 1 };
    return { err: 'nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful' };
  }
  const k = a.indexOf('-s');
  if (k >= 0) {
    if (!S.root) return { err: 'nginx: [alert] could not open error log file: open() "/var/log/nginx/error.log" failed (13: Permission denied)\nnginx: [alert] kill(812, 1) failed (1: Operation not permitted)', code: 1 };
    if (d.svc.nginx.active !== 'active') return { err: 'nginx: [error] invalid PID number "" in "/run/nginx.pid"', code: 1 };
    if (a[k + 1] === 'reload') { const n = V.parseNginx(d); if (n.err) return { err: n.err, code: 1 }; d.ngx = n; return { out: '' }; }
    if (a[k + 1] === 'stop' || a[k + 1] === 'quit') { V.svcStop(L, d, 'nginx'); return { out: '' }; }
  }
  return { err: 'nginx: [emerg] bind() to 0.0.0.0:80 failed (98: Address already in use)', code: 1 };
};
CMDS['kea-dhcp6'] = (S, a) => {
  const L = S.L, d = D(S); if (!d.svc['kea-dhcp6-server']) return { err: 'bash: kea-dhcp6: command not found', code: 127 };
  if (a.includes('-v')) return { out: '2.6.3' };
  const k = a.indexOf('-t'); if (k < 0) return { err: 'Usage: kea-dhcp6 -[v|V|W] [-d] [-{c|t|T} cfgfile] [-p number] [-P number]', code: 1 };
  if (a[k + 1] !== '/etc/kea/kea-dhcp6.conf') return { err: `Syntax check failed with: Unable to open file ${a[k + 1] || ''}`, code: 1 };
  const r = V.parseKea(d); V.ev(L, 'kea-t', { d: S.rn, ok: !r.err });
  if (r.err) return { err: r.err, code: 1 };
  const T = '2026-12-16 ' + V.jts(L).slice(7, 15) + '.' + String(L.seq % 1000).padStart(3, '0');
  return { out: [`${T} INFO  [kea-dhcp6.hosts/3172.140179] HOSTS_BACKENDS_REGISTERED the following host backend types are available: mysql postgresql`, ...r.ifs.map(i => `${T} INFO  [kea-dhcp6.dhcpsrv/3172.140179] DHCPSRV_CFGMGR_ADD_IFACE listening on interface ${String(i).split('/')[0]}`), ...r.subs.map(s => `${T} INFO  [kea-dhcp6.dhcpsrv/3172.140179] DHCPSRV_CFGMGR_NEW_SUBNET6 a new subnet has been added to configuration: ${s.n}/${s.l} with params: t1=${r.pref / 2 | 0}, t2=${r.pref * 0.8 | 0}, preferred-lifetime=${r.pref}, valid-lifetime=${r.valid}, rapid-commit is false`)].join('\n') };
};
CMDS['unbound-checkconf'] = (S, a) => {
  const d = D(S); if (!d.svc.unbound) return { err: 'bash: unbound-checkconf: command not found', code: 127 };
  const u = V.parseUnbound(d); V.ev(S.L, 'unbound-checkconf', { d: S.rn, ok: !u.err.length });
  if (u.err.length) return { err: u.err.join('\n') + `\nread /etc/unbound/unbound.conf failed: ${u.err.length} errors in configuration file`, code: 1 };
  return { out: 'unbound-checkconf: no errors in /etc/unbound/unbound.conf' };
};
CMDS.radvd = (S, a) => {
  const d = D(S); if (!d.svc.radvd) return { err: 'bash: radvd: command not found', code: 127 };
  if (a.includes('--configtest') || a.includes('-c')) { const r = V.parseRadvd(V.rd(d, '/etc/radvd.conf') || ''); return r.err ? { err: r.err, code: 1 } : { out: 'config file, /etc/radvd.conf, syntax ok' }; }
  if (a.includes('-v') || a.includes('--version')) return { out: 'Version: 2.20' };
  return { err: '(simulateur) lance radvd via systemctl (sudo systemctl start radvd)', code: 1 };
};

// ================================================================ complétion et aide
const SUB = {
  systemctl: ['status', 'start', 'stop', 'restart', 'reload', 'enable', 'disable', 'is-active', 'is-enabled', 'daemon-reload', 'list-units'],
  networkctl: ['list', 'status', 'reload', 'reconfigure', 'renew'], resolvectl: ['status', 'dns', 'domain', 'query', 'flush-caches'],
  ip: ['addr', 'route', 'neigh', 'link', 'maddr', '-6', '-br'], journalctl: ['-u'],
};
function complete(S, line) {
  if (S.kind === 'ios') return V.iosComplete(S, line);
  if (S.kind !== 'linux' || /\s$/.test(line) || !line.trim()) return null;
  const toks = line.split(/\s+/); const last = toks[toks.length - 1]; const pre = line.slice(0, line.length - last.length);
  let cands;
  const first = toks.length === 1 || (toks.length === 2 && toks[0] === 'sudo');
  if (first) cands = Object.keys(CMDS);
  else if (last.includes('/') || last.startsWith('~')) {
    const d = D(S), p = abs(S, last.endsWith('/') ? last + 'x' : last), dir = p.slice(0, p.lastIndexOf('/')) || '/', base = last.endsWith('/') ? '' : p.slice(p.lastIndexOf('/') + 1);
    const names = new Set(); const px = dir === '/' ? '/' : dir + '/';
    for (const x of Object.keys(d.files).concat(Object.keys(d.links), DIRS)) if (x.startsWith(px) && x.length > px.length) names.add(x.slice(px.length).split('/')[0]);
    const m = [...names].filter(n => n.startsWith(base)); if (!m.length) return null;
    const lp = last.slice(0, last.length - base.length);
    const common = m.reduce((acc, n) => { let k = 0; while (k < acc.length && acc[k] === n[k]) k++; return acc.slice(0, k); });
    if (m.length === 1) return pre + lp + m[0] + (isDir(d, (px + m[0])) ? '/' : ' ');
    return common.length > base.length ? pre + lp + common : null;
  } else {
    const cmd = toks[0] === 'sudo' ? toks[1] : toks[0];
    cands = (SUB[cmd] || []).slice(); if (cmd === 'systemctl' || cmd === 'journalctl') cands.push(...Object.keys(D(S).svc));
    if (['rdisc6', 'networkctl'].includes(cmd)) cands.push('ens18');
  }
  const m = (cands || []).filter(c => c.startsWith(last)); if (!m.length) return null;
  if (m.length === 1) return pre + m[0] + ' ';
  const common = m.reduce((acc, n) => { let k = 0; while (k < acc.length && acc[k] === n[k]) k++; return acc.slice(0, k); });
  return common.length > last.length ? pre + common : null;
}
function help(S, line) { if (S.kind === 'ios') return V.iosHelp(S, line); return CMDS.help().out; }
function classify(t) {
  if (/^\*\w{3} \d+ [\d:.]+: %(OSPFv3-5|LINK-3|LINEPROTO|LINK-5)/.test(t)) return 'log';
  if (/^\*\w{3} \d+ [\d:.]+: %/.test(t)) return 'err';
  if (/^(From \S+ icmp_seq=\d+ Destination unreachable|ping: |curl: \(|RTNETLINK answers|Error: |Job for |Failed to |Unit \S+ could not|sysctl: |sed: |tee: |ls: |cat: |rm: |ln: |grep: |bash: |nginx: \[(emerg|alert)\]|Syntax check failed|read \/etc\/unbound|.*: error: |;; communications error|;; no servers|Host \S+ not found|Cannot find device|Device ".*" does not exist|.*\btest failed$)/.test(t)) return 'err';
  if (/(syntax is ok|test is successful|no errors in \/etc|syntax ok$| 0% packet loss|^64 bytes from|status: NOERROR|^HTTP\/[\d.]+ [23]\d\d)/.test(t)) return 'okk';
  if (/status: (NXDOMAIN|SERVFAIL|REFUSED)|100% packet loss|^Timed out\.|^No response\./.test(t)) return 'err';
  if (/^[●○×] \S+\.service/.test(t)) return 'sys';
  return null;
}

// ================================================================ onglets, légende, topologie
function tabInfo(L, rn) {
  const d = L.D[rn]; if (!d) return { ok: false, label: '' };
  if (d.kind === 'ios' && d.sw) { const n = Object.values(d.ifs).filter(i => i.sw.rag).length; return { ok: n > 0, label: n ? `RA Guard · ${n} ports` : 'sans RA Guard' }; }
  if (d.kind === 'ios') { const n = L.c.adj.filter(j => j.a.d === rn).length; return { ok: d.v6r, label: !d.v6r ? 'routage IPv6 inactif' : n ? `${n} voisin${n > 1 ? 's' : ''} OSPFv3` : 'IPv6 routé' }; }
  const h = L.c.H[rn]; const g = h && h.addrs.find(a => a.scope === 'global');
  return { ok: !!g, label: g ? f6(g.n) : 'pas d\'adresse globale' };
}
const legend = '<span class="full">lien IPv6 actif</span><span class="stuck">annonces RA concurrentes</span><span class="idle">IPv6 non configuré</span><span class="down">lien coupé</span>';
const SEGLBL = { v10: 'VLAN 10 · utilisateurs', v20: 'VLAN 20 · serveurs', v30: 'VLAN 30 · Wi-Fi invités', v40: 'VLAN 40 · billetterie', v50: 'VLAN 50 · boutique', wan: 'Internet (opérateur)', 'tr-stade': 'transit stade', 'tr-bout': 'transit boutique' };
function short6(n) { const s = f6(n); return s.length > 24 ? s.slice(0, 22) + '…' : s; }
function hostIcon(x, y, cls) { return `<g class="v6-host ${cls}"><rect x="${x - 22}" y="${y - 17}" width="44" height="30" rx="4"/><path d="M${x - 10},${y + 19}h20M${x},${y + 13}v6"/></g>`; }
function swIcon(x, y) { return `<g class="v6-sw"><rect x="${x - 30}" y="${y - 13}" width="60" height="26" rx="6"/><path d="M${x - 18},${y - 3}h36M${x + 18},${y + 4}h-36"/></g>`; }
function drawTopo(svg, lab, L, sel, RT, esc) {
  RT = RT || G.ROUTER_SVG; esc = esc || (s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]));
  const pos = lab.pos || {}, c = L.c; let s = '';
  const devState = (dn, ifn) => { const d = L.D[dn]; if (d.kind === 'ios') { const A = c.A[dn + '|' + ifn]; return !A.up ? 'down' : A.on && d.v6r ? 'full' : A.on ? 'two' : 'idle'; } const h = c.H[dn]; return !h || !h.up ? 'down' : h.addrs.some(a => a.scope === 'global') ? 'full' : 'idle'; };
  for (const [seg, P] of Object.entries(lab.segs || {})) {
    const [sx, sy] = P; const mem = [];
    for (const [dn, d] of Object.entries(L.D)) { if (!pos[dn] || (d.kind === 'ios' && d.sw)) continue; for (const [ifn, i] of Object.entries(d.ifs)) if (i.seg === seg) mem.push([dn, ifn]); }
    const ras = /^v\d/.test(seg) ? (c.ra[seg] || []).length : 0; // des RA concurrents n'inquiètent que sur un VLAN d'hôtes
    for (const [dn, ifn] of mem) { const [x, y] = pos[dn]; const st = devState(dn, ifn); s += `<line x1="${sx}" y1="${sy}" x2="${x}" y2="${y}" class="lk ${st}"/>`; }
    if (L.D['sw-acces01'] && pos['sw-acces01'] && seg === 'v10') s += '';
    const lbl = (SEGLBL[seg] || seg) + (ras > 1 ? ' · ' + ras + ' RA' : ''), hw = Math.max(60, Math.ceil(lbl.length * 3.5) + 14); // 11 px mono : ~7 px par caractère
    s += `<g class="v6-seg ${ras > 1 ? 'warn' : ''}"><rect x="${sx - hw}" y="${sy - 13}" width="${hw * 2}" height="26" rx="13"/><text x="${sx}" y="${sy + 4}">${esc(lbl)}</text></g>`;
    if (ras > 1) s = s.replace(new RegExp(`(<line x1="${sx}" y1="${sy}"[^>]*class="lk) full"`, 'g'), '$1 stuck"');
  }
  for (const [a, b] of lab.p2p || []) {
    const [ra, ia] = a.split(':'), [rb, ib] = b.split(':'); if (!pos[ra] || !pos[rb]) continue;
    const [x1, y1] = pos[ra], [x2, y2] = pos[rb]; const st = [devState(ra, ia), devState(rb, ib)];
    const cls = st.includes('down') ? 'down' : st.every(z => z === 'full') ? 'full' : 'idle';
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk ${cls}"/><text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 8}" class="tsn">${esc(SEGLBL[L.D[ra].ifs[ia].seg] || '')}</text>`;
  }
  for (const [dn, [x, y]] of Object.entries(pos)) {
    const d = L.D[dn]; if (!d) continue; const term = !!(lab.routers || {})[dn];
    let icon, sub;
    if (d.kind === 'ios' && d.sw) { icon = swIcon(x, y); sub = Object.values(d.ifs).some(i => i.sw.rag) ? 'RA Guard actif' : 'commutateur d\'accès'; }
    else if (d.kind === 'ios') { icon = RT(x, y, 24, d.v6r ? '' : 'dim'); const lo = c.A[dn + '|Lo0']; sub = d.hidden ? 'opérateur' : lo && lo.gl.length ? short6(lo.gl[0].n) : d.v6r ? 'ipv6 unicast-routing' : 'IPv6 non routé'; }
    else { const h = c.H[dn], g = h && h.addrs.filter(a => a.scope === 'global'); icon = hostIcon(x, y, g && g.length ? 'ok' : ''); sub = g && g.length ? short6(g[g.length - 1].n) + (g.length > 1 ? ` (+${g.length - 1})` : '') : 'lien local seul'; }
    s += `<g class="tnode ${sel === dn ? 'sel' : ''} ${term ? '' : 'v6-passive'}" ${term ? `data-r="${dn}" tabindex="0" role="button" aria-label="Terminal de ${dn}"` : ''}><circle cx="${x}" cy="${y + 6}" r="38" fill="transparent"/>${icon}<text x="${x}" y="${y + 40}" class="tnm sm">${esc(dn)}</text><text x="${x}" y="${y + 54}" class="trid">${esc(sub)}</text></g>`;
  }
  svg.innerHTML = s;
}

G.ENGINE = {
  createLab: V.createLab, snapshot: V.snapshot, restore: V.restore, tick: V.tick, api: V.api,
  session, prompt, exec, complete, help, classify, tabInfo, legend, drawTopo,
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

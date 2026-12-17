/* Uptime — cours « DNS, DHCP et NTP » : interpréteurs des terminaux et adaptateur window.ENGINE.
   - Debian 13 : bash (guillemets, tubes, redirections, heredocs, &&/||/;), systemd, BIND 9.20 (dig, host,
     named-checkconf, named-checkzone, rndc, tsig-keygen), Kea 2.6 (kea-dhcp4 -t, socat vers le socket de
     contrôle), chrony 4.6 (chronyc), systemd-networkd/resolved, Kerberos (kinit, klist), nmap, scp.
   - Windows Server 2025 : Windows PowerShell 5.1 (rôles DNS et DHCP, w32tm, registre du fournisseur de temps).
   - IOS-XE : interpréteur dans sim.js (G.NSV). Le modèle et la logique réseau vivent dans sim.js. */
(function (G) {
'use strict';
const N = G.NSV;
if (!N) throw new Error('netsvc : sim.js doit être chargé avant engine.js');
const { ip4, f4, nodot, lc } = N;
const HOME = '/home/quentin';
const D = S => S.L.D[S.rn];

// ================================================================ sessions et invites
function session(L, name) {
  const d = L.D[name]; L.R[name] = L.R[name] || { out: [] };
  if (!d) return { L, rn: name, kind: 'none', noHelpKey: true };
  if (d.kind === 'ios') return N.iosSession(L, name);
  if (d.kind === 'win') return { L, rn: name, kind: 'ps', cwd: 'C:\\Windows\\system32', noHelpKey: true };
  return { L, rn: name, kind: 'linux', cwd: HOME, root: false, hd: null, noHelpKey: true, code: 0 };
}
function prompt(S) {
  if (S.kind === 'ios') return N.iosPrompt(S);
  if (S.kind === 'ps') return `PS ${S.cwd}> `;
  if (S.kind !== 'linux') return '$ ';
  const d = D(S), home = S.root ? '/root' : HOME;
  const cwd = S.cwd === home ? '~' : S.cwd.startsWith(home + '/') ? '~' + S.cwd.slice(home.length) : S.cwd;
  return `${S.root ? 'root' : 'quentin'}@${d.host}:${cwd}${S.root ? '#' : '$'} `;
}

// ================================================================ bash : analyse de la ligne
function lex(line, S) {
  const t = []; let i = 0, cur = null;
  const push = () => { if (cur !== null) { t.push({ w: cur }); cur = null; } };
  const OPS = ['2>&1', '2>>', '&&', '||', '>>', '<<', '2>', '|', ';', '>', '<'];
  while (i < line.length) {
    const c = line[i];
    if (c === ' ' || c === '\t') { push(); i++; continue; }
    if (c === "'") { const j = line.indexOf("'", i + 1); if (j < 0) return { err: "unexpected EOF while looking for matching `''" }; cur = (cur || '') + line.slice(i + 1, j); i = j + 1; continue; }
    if (c === '"') { let j = i + 1, s = ''; while (j < line.length && line[j] !== '"') { if (line[j] === '\\' && j + 1 < line.length && '"\\$`'.includes(line[j + 1])) { s += line[j + 1]; j += 2; } else s += line[j++]; } if (j >= line.length) return { err: 'unexpected EOF while looking for matching `"\'' }; cur = (cur || '') + vars(s, S); i = j + 1; continue; }
    if (c === '\\' && i + 1 < line.length) { cur = (cur || '') + line[i + 1]; i += 2; continue; }
    if (c === '#' && cur === null) break;
    const op = OPS.find(o => line.startsWith(o, i) && (o[0] !== '2' || cur === null));
    if (op) { push(); t.push({ op }); i += op.length; continue; }
    if (c === '$') { const m = line.slice(i).match(/^\$(\w+|\?)/); if (m) { cur = (cur || '') + vars(m[0], S); i += m[0].length; continue; } }
    if (c === '~' && cur === null && (line[i + 1] === undefined || line[i + 1] === '/' || line[i + 1] === ' ')) { cur = S && S.root ? '/root' : HOME; i++; continue; }
    cur = (cur || '') + c; i++;
  }
  push(); return { t };
}
const vars = (s, S) => s.replace(/\$(HOME|USER|HOSTNAME|\?)/g, (m, k) => k === 'HOME' ? (S && S.root ? '/root' : HOME) : k === 'USER' ? (S && S.root ? 'root' : 'quentin') : k === 'HOSTNAME' ? (S ? D(S).host : '') : String(S ? S.code || 0 : 0));
function parseLine(line, S) {
  const lx = lex(line, S); if (lx.err) return { err: lx.err };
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
const DIRS = ['/', '/etc', '/etc/bind', '/etc/bind/zones', '/etc/kea', '/etc/chrony', '/etc/chrony/conf.d', '/etc/chrony/sources.d', '/etc/systemd', '/etc/systemd/network', '/etc/systemd/resolved.conf.d', '/etc/dhcp', '/etc/network', '/home', HOME, '/root', '/tmp', '/var', '/var/cache', '/var/cache/bind', '/var/lib', '/var/lib/kea', '/var/lib/chrony', '/var/log', '/run', '/run/kea', '/run/chrony-dhcp', '/run/systemd', '/run/systemd/netif', '/run/systemd/netif/leases', '/run/systemd/resolve', '/usr', '/usr/share', '/usr/share/dns', '/usr/lib', '/usr/lib/x86_64-linux-gnu', '/usr/lib/x86_64-linux-gnu/kea', '/usr/lib/x86_64-linux-gnu/kea/hooks'];
const HOOKFILES = ['libdhcp_ha.so', 'libdhcp_lease_cmds.so', 'libdhcp_stat_cmds.so', 'libdhcp_bootp.so', 'libdhcp_flex_option.so', 'libdhcp_mysql.so', 'libdhcp_pgsql.so', 'libdhcp_perfmon.so', 'libdhcp_run_script.so'];
function abs(S, p) {
  if (!p) return S.cwd; if (p === '~') p = S.root ? '/root' : HOME; else if (p.startsWith('~/')) p = (S.root ? '/root' : HOME) + p.slice(1);
  const parts = (p.startsWith('/') ? p : S.cwd + '/' + p).split('/'), out = [];
  for (const x of parts) { if (!x || x === '.') continue; if (x === '..') out.pop(); else out.push(x); }
  return '/' + out.join('/');
}
function isDir(d, p) { if (DIRS.includes(p)) return true; const pre = p.replace(/\/$/, '') + '/'; return Object.keys(d.files).some(f => f.startsWith(pre)); }
const SECRET = p => /^\/etc\/kea\//.test(p) || p === '/etc/bind/rndc.key' || /^\/etc\/bind\/.*\.key$/.test(p) || p === '/etc/chrony/chrony.keys' || /^\/var\/lib\/kea\//.test(p) || p.startsWith('/root');
function virt(S, p) {
  const L = S.L, d = D(S);
  if (d.role === 'poste' && p === '/etc/resolv.conf') { const doms = N.linkDom(d).concat(d.res ? d.res.dom : []); return `# This is /run/systemd/resolve/stub-resolv.conf managed by man:systemd-resolved(8).\n# Do not edit.\n#\n# This file might be symlinked as /etc/resolv.conf. If you're looking at\n# /etc/resolv.conf and seeing this text, you have followed the symlink.\n#\n# This is a dynamic resolv.conf file for connecting local clients to the\n# internal DNS stub resolver of systemd-resolved. This file lists all\n# configured search domains.\n#\n# Run "resolvectl status" to see details about the uplink DNS servers\n# currently in use.\n#\n# Third party programs should typically not access this file directly, but only\n# through the symlink at /etc/resolv.conf. To manage man:resolv.conf(5) in a\n# different way, replace this symlink by a static file or a different symlink.\n#\n# See man:systemd-resolved.service(8) for details about the supported modes of\n# operation for /etc/resolv.conf.\n\nnameserver 127.0.0.53\noptions edns0 trust-ad\n${doms.length ? 'search ' + doms.join(' ') + '\n' : ''}`; }
  if (d.role === 'poste' && p === '/run/systemd/resolve/resolv.conf') { return `# This is /run/systemd/resolve/resolv.conf managed by man:systemd-resolved(8).\n# Do not edit.\n#\n\n${N.stubServers(d).map(s => 'nameserver ' + s).join('\n')}\n`; }
  if (d.role === 'poste' && p === '/run/systemd/netif/leases/2') { const l = d.lease; if (!l) return null; return `# This is private data. Do not parse.\nADDRESS=${l.ip}\nNETMASK=${l.mask}\nROUTER=${l.gw}\nSERVER_ADDRESS=${l.srv}\nT1=${Math.round(l.valid / 2)}\nT2=${Math.round(l.valid * 0.875)}\nLIFETIME=${l.valid}\n${l.dns.length ? 'DNS=' + l.dns.join(' ') + '\n' : ''}${l.ntp.length ? 'NTP=' + l.ntp.join(' ') + '\n' : ''}${l.dom ? 'DOMAINNAME=' + l.dom + '\n' : ''}CLIENTID=ff11e5a7f100020000ab11c3f1b2e4a8d6b0e4\n`; }
  if (p === '/var/lib/kea/kea-leases4.csv' && d.role === 'dhcp') { const now = Math.floor(N.ms(L, d) / 1000); return 'address,hwaddr,client_id,valid_lifetime,expire,subnet_id,fqdn_fwd,fqdn_rev,hostname,state,user_context,pool_id\n' + d.leases.map(l => `${l.ip},${l.mac},,${l.valid},${now + Math.round(l.exp - L.t)},${l.sid},0,0,${l.host},0,,0`).join('\n') + (d.leases.length ? '\n' : ''); }
  if (/^\/usr\/lib\/x86_64-linux-gnu\/kea\/hooks\//.test(p) && d.role === 'dhcp') return HOOKFILES.includes(p.split('/').pop()) ? '\u007fELF\u0002\u0001\u0001' : null;
  if (p === '/etc/hostname') return d.host + '\n';
  return undefined;
}
function readFile(S, p) {
  const v = virt(S, p); if (v !== undefined) return v;
  const t = D(S).files[p]; return t == null ? null : t;
}
function canRead(S, p) { return S.root || !SECRET(p); }
function writeFile(S, p0, content, append, tool) {
  const d = D(S), p = abs(S, p0); if (p === '/dev/null') return null;
  const who = tool ? tool + ': ' : 'bash: ';
  const dir = p.slice(0, p.lastIndexOf('/')) || '/';
  if (!isDir(d, dir)) return `${who}${p0}: No such file or directory`;
  if (isDir(d, p)) return `${who}${p0}: Is a directory`;
  if (!S.root && !(p.startsWith(HOME + '/') || p.startsWith('/tmp/'))) return `${who}${p0}: Permission denied`;
  if (virt(S, p) !== undefined && p !== '/etc/hostname') return `${who}${p0}: Read-only file system`;
  d.files[p] = (append && d.files[p] ? d.files[p] : '') + content; return null;
}

// ================================================================ exécution
function exec(S, line) {
  S.L.t += 2; S.L.seq++;
  if (S.kind === 'ios') { const r = N.iosExec(S, line); N.compute(S.L); return r; }
  if (S.kind === 'ps') return psExec(S, line);
  if (S.kind !== 'linux') return { out: '' };
  if (S.ask) { const f = S.ask; S.ask = null; const r = f(line); N.compute(S.L); return { out: r.out || r.err || '' }; }
  if (S.hd) {
    if (line.replace(/^\t+/, '') === S.hd.delim) { const job = S.hd; S.hd = null; return finish(S, runParsed(S, job.P, job.body.join('\n') + (job.body.length ? '\n' : ''))); }
    S.hd.body.push(line); return { out: '', ask: '> ' };
  }
  if (!line.trim()) return { out: '' };
  const P = parseLine(line, S); if (P.err) { S.code = 2; return { out: '-bash: ' + P.err }; }
  if (P.heredoc) { S.hd = { delim: P.heredoc, body: [], P }; return { out: '', ask: '> ' }; }
  return finish(S, runParsed(S, P, null));
}
function finish(S, r) { N.compute(S.L); if (r.ask) return { out: r.out, ask: r.ask, secret: r.secret }; return { out: r.out, clear: r.clear }; }
function runParsed(S, P, hd) {
  const out = []; let code = 0, clear = false, ask = null, secret = false;
  for (let k = 0; k < P.seq.length; k++) {
    const prev = k ? P.seq[k - 1].conn : null;
    if ((prev === '&&' && code !== 0) || (prev === '||' && code === 0)) continue;
    const r = runPipe(S, P.seq[k].pipe, hd); if (r.out) out.push(r.out); code = r.code; S.code = code; if (r.clear) clear = true; if (r.ask) { ask = r.ask; secret = r.secret; }
    N.compute(S.L);
  }
  S.code = code; return { out: out.join('\n'), clear, ask, secret };
}
function runPipe(S, pipe, hd) {
  let stdin = null, code = 0, clear = false, ask = null, secret = false; const errs = [];
  for (let k = 0; k < pipe.length; k++) {
    const c = pipe[k]; let input = c.hd ? hd : stdin;
    const rin = c.redir.find(r => r.op === '<');
    if (rin) { const t = readFile(S, abs(S, rin.target)); if (t == null) { errs.push(`-bash: ${rin.target}: No such file or directory`); code = 1; stdin = ''; continue; } input = t; }
    let res; try { res = runCmd(S, c.argv, input); } catch (e) { res = { err: 'bash: erreur interne du simulateur : ' + e.message, code: 1 }; }
    if (res.ask) { ask = res.ask; secret = !!res.secret; }
    let o = res.out == null ? '' : String(res.out), e = res.err == null ? '' : String(res.err);
    if (o && !o.endsWith('\n')) o += '\n';
    for (const r of c.redir) {
      if (r.op === '2>&1') { o += e ? e + '\n' : ''; e = ''; }
      else if (r.op === '>' || r.op === '>>') { const w = writeFile(S, r.target, o, r.op === '>>'); if (w) { e = (e ? e + '\n' : '') + w.replace(/^bash/, '-bash'); res.code = 1; } o = ''; }
      else if (r.op === '2>' || r.op === '2>>') { if (r.target !== '/dev/null') writeFile(S, r.target, e ? e + '\n' : '', r.op === '2>>'); e = ''; }
    }
    if (e) errs.push(e);
    stdin = o; code = res.code || 0; if (res.clear) clear = true;
  }
  return { out: [...errs, (stdin || '').replace(/\n$/, '')].filter(x => x !== '').join('\n'), code, clear, ask, secret };
}
function runCmd(S, argv, stdin) {
  if (!argv.length) return { out: '' };
  let [cmd, ...a] = argv;
  if (cmd === 'sudo') {
    if (!a.length) return { err: 'usage: sudo -h | -K | -k | -V\nusage: sudo -v [-ABkNnS] [-g group] [-h host] [-p prompt] [-u user]\nusage: sudo -l [-ABkNnS] [-g group] [-h host] [-p prompt] [-U user]\n            [-u user] [command [arg ...]]\nusage: sudo [-ABbEHkNnPS] [-C num] [-D directory]\n            [-g group] [-h host] [-p prompt] [-R directory] [-T timeout]\n            [-u user] [VAR=value] [-i | -s] [command [arg ...]]', code: 1 };
    if (a[0] === '-i' || a[0] === '-s' || (a[0] === 'su' && a.length <= 2)) { S.root = true; S.cwd = '/root'; return { out: '' }; }
    while (a[0] && /^-[EHn]$/.test(a[0])) a.shift();
    const was = S.root; S.root = true; try { return runCmd(S, a, stdin); } finally { S.root = was; }
  }
  const f = CMDS[cmd];
  if (!f) {
    if (/^(nano|vi|vim|emacs|mcedit)$/.test(cmd)) return { err: `${cmd} : éditeur plein écran indisponible dans ce terminal simulé. Écris le fichier avec « sudo tee FICHIER <<'EOF' » … « EOF », ou modifie-le avec « sudo sed -i ».`, code: 1 };
    if (/^(ifconfig|route|netstat|nslookup6|ntpq|ntpdate|dhclient)$/.test(cmd)) return { err: `bash: ${cmd}: command not found${cmd === 'ifconfig' || cmd === 'route' || cmd === 'netstat' ? '\n(net-tools n\'est plus installé sur Debian 13 : utilise « ip » et « ss »)' : cmd === 'ntpq' || cmd === 'ntpdate' ? '\n(ce serveur utilise chrony : « chronyc sources », « chronyc tracking », « chronyc makestep »)' : cmd === 'dhclient' ? '\n(isc-dhcp-client n\'est pas installé : le bail est géré par systemd-networkd, « networkctl renew ens18 »)' : ''}`, code: 127 };
    return { err: `bash: ${cmd}: command not found`, code: 127 };
  }
  const notHere = f.only && !f.only(D(S));
  if (notHere) return { err: `bash: ${cmd}: command not found`, code: 127 };
  return f(S, a, stdin) || { out: '' };
}
function flags(a) { const f = {}, args = []; for (const x of a) { if (/^-[A-Za-z]+$/.test(x)) { for (const ch of x.slice(1)) f[ch] = true; } else args.push(x); } return { f, args }; }
const NOPERM = (S, verb, unit) => ({ err: `Failed to ${verb} ${unit}.service: Interactive authentication required.\nSee system logs and 'systemctl status ${unit}.service' for details.`, code: 1 });

// ================================================================ commandes de base
const CMDS = {};
const only = (f, pred) => { f.only = pred; return f; };
const isDns = d => d.role === 'dns', isDhcp = d => d.role === 'dhcp', isPoste = d => d.role === 'poste';
CMDS.help = S => ({ out: `Shell Debian 13 simulé (bash) — ${D(S).host}. Commandes disponibles :
  DNS      : dig, host, nslookup, getent hosts, resolvectl${isDns(D(S)) ? ', named-checkconf, named-checkzone, rndc, tsig-keygen' : ''}
  ${isDhcp(D(S)) ? 'DHCP     : kea-dhcp4 -t, socat (socket de contrôle Kea), cat /var/lib/kea/kea-leases4.csv' : 'DHCP     : networkctl (status, renew, reconfigure), nmap --script broadcast-dhcp-discover'}
  Temps    : chronyc (sources, tracking, makestep, reload sources, clients), timedatectl, date${isPoste(D(S)) ? ', kinit, klist' : ''}
  systemd  : systemctl, journalctl, networkctl
  Réseau   : ip (addr, route, neigh), ping, scp
  Fichiers : ls, cat, tee, sed, grep, head, tail, wc, cp, mv, rm, mkdir, install, echo, cd, pwd
  Divers   : sudo, whoami, id, hostname, uname, clear
Écrire un fichier : sudo tee /chemin <<'EOF'   … lignes …   EOF` });
CMDS.clear = () => ({ out: '', clear: true });
CMDS.whoami = S => ({ out: S.root ? 'root' : 'quentin' });
CMDS.id = S => ({ out: S.root ? 'uid=0(root) gid=0(root) groups=0(root)' : `uid=1000(quentin) gid=1000(quentin) groups=1000(quentin),4(adm),27(sudo)${isDns(D(S)) ? ',122(bind)' : ''},100(users)` });
CMDS.hostname = (S, a) => { const d = D(S); if (a[0] === '-I') return { out: (N.hostIp(d) || '') + ' ' }; if (a[0] === '-f') return { out: d.host + '.aurora.local' }; return { out: d.host }; };
CMDS.uname = (S, a) => ({ out: a.includes('-a') ? `Linux ${D(S).host} 6.12.57+deb13-amd64 #1 SMP PREEMPT_DYNAMIC Debian 6.12.57-1 (2025-11-05) x86_64 GNU/Linux` : a.includes('-r') ? '6.12.57+deb13-amd64' : 'Linux' });
CMDS.pwd = S => ({ out: S.cwd });
CMDS.cd = (S, a) => { const p = abs(S, a[0] || '~'); if (!isDir(D(S), p)) return { err: `-bash: cd: ${a[0]}: No such file or directory`, code: 1 }; if (p.startsWith('/root') && !S.root) return { err: `-bash: cd: ${a[0]}: Permission denied`, code: 1 }; S.cwd = p; return { out: '' }; };
CMDS.exit = CMDS.logout = S => { if (S.root) { S.root = false; S.cwd = HOME; return { out: 'logout' }; } return { out: 'logout\n(Simulateur : la session reste ouverte. Ferme l\'onglet du terminal pour quitter.)' }; };
CMDS.echo = (S, a) => { if (a[0] === '-n' || a[0] === '-e') a = a.slice(1); return { out: a.join(' ') }; };
CMDS.date = (S, a) => { const d = D(S); if (a.includes('-u') || a.includes('--utc')) return { out: N.dateStr(S.L, d).replace(/\d\d:(\d\d:\d\d) CET/, (m, r) => `${String(+m.slice(0, 2) - 1).padStart(2, '0')}:${r} UTC`) }; return { out: N.dateStr(S.L, d) }; };
CMDS.ls = (S, a) => {
  const { f, args } = flags(a); const d = D(S); const p = abs(S, args[0] || '.');
  if (readFile(S, p) != null && !isDir(d, p)) return { out: f.l ? `-rw-r--r-- 1 root root ${String(readFile(S, p).length).padStart(5)} Dec 16 09:12 ${args[0]}` : args[0] };
  if (!isDir(d, p)) return { err: `ls: cannot access '${args[0]}': No such file or directory`, code: 2 };
  if (p.startsWith('/root') && !S.root) return { err: `ls: cannot open directory '${args[0]}': Permission denied`, code: 2 };
  const pre = p === '/' ? '/' : p + '/', names = new Set();
  for (const x of Object.keys(d.files).concat(DIRS)) if (x.startsWith(pre) && x.length > pre.length) names.add(x.slice(pre.length).split('/')[0]);
  if (p === '/usr/lib/x86_64-linux-gnu/kea/hooks' && isDhcp(d)) HOOKFILES.forEach(h => names.add(h));
  if (p === '/var/lib/kea' && isDhcp(d)) names.add('kea-leases4.csv');
  if (p === '/run/systemd/netif/leases' && d.lease) names.add('2');
  const list = [...names].filter(x => f.a || !x.startsWith('.')).sort();
  if (!f.l) return { out: list.join('  ') };
  return { out: `total ${list.length * 4}\n` + list.map(n => { const full = pre + n, dir = isDir(d, full); const sz = dir ? 4096 : (readFile(S, full) || '').length; const own = /^\/etc\/(bind|kea)/.test(full) ? (SECRET(full) ? 'root _kea ' : 'root bind ') : /^\/var\/cache\/bind/.test(full) ? 'bind bind ' : 'root root '; return `${dir ? 'drwxr-xr-x' : SECRET(full) ? '-rw-r-----' : '-rw-r--r--'} 1 ${own}${String(sz).padStart(6)} Dec 16 09:12 ${n}`; }).join('\n') };
};
CMDS.cat = (S, a, stdin) => {
  const files = a.filter(x => !/^-/.test(x)); if (!files.length) return { out: stdin || '' };
  const out = [], err = [];
  for (const x of files) { const p = abs(S, x); if (isDir(D(S), p)) { err.push(`cat: ${x}: Is a directory`); continue; } const t = readFile(S, p); if (t == null) { err.push(`cat: ${x}: No such file or directory`); continue; } if (!canRead(S, p)) { err.push(`cat: ${x}: Permission denied`); continue; } out.push(t.startsWith('\u0000RAW') ? garble(t) : t.replace(/\n$/, '')); }
  return { out: out.join('\n'), err: err.join('\n') || null, code: err.length ? 1 : 0 };
};
CMDS.less = CMDS.more = CMDS.cat;
function garble(t) { const z = t.slice(4, t.indexOf('\u0001')); return '\u0000\u0000\u0000\u0002\u0000\u0000\u0000\u0001\u0000\u0000\u0000\u0000\u0000\u0000\u0000\u0000' + z.replace(/\u0000/g, '') + '\u0000\u0006\u0000\u0001\u0000\u0000\u000e\u0010\u0000\u0000\u0000\u0000�\u0003ns1\u0006aurora\u0005sport\u0002fr\u0000\u000ahostmaster�\u000e\u0010\n(fichier de zone secondaire au format « raw » de BIND : binaire, illisible avec cat ; interroge plutôt le serveur avec dig ou rndc zonestatus)'; }
function inputOf(S, files, stdin, tool) { if (!files.length) return { t: stdin || '' }; const p = abs(S, files[0]); const t = readFile(S, p); if (t == null) return { err: `${tool}: ${files[0]}: No such file or directory` }; if (!canRead(S, p)) return { err: `${tool}: ${files[0]}: Permission denied` }; return { t }; }
CMDS.head = (S, a, stdin) => { let n = 10; const rest = []; for (let k = 0; k < a.length; k++) { if (a[k] === '-n') n = +a[++k]; else if (/^-\d+$/.test(a[k])) n = +a[k].slice(1); else rest.push(a[k]); } const src = inputOf(S, rest, stdin, 'head'); if (src.err) return { err: src.err, code: 1 }; return { out: src.t.replace(/\n$/, '').split('\n').slice(0, n).join('\n') }; };
CMDS.tail = (S, a, stdin) => { let n = 10; const rest = []; for (let k = 0; k < a.length; k++) { if (a[k] === '-n') n = +a[++k]; else if (/^-\d+$/.test(a[k])) n = +a[k].slice(1); else if (a[k] !== '-f') rest.push(a[k]); } const src = inputOf(S, rest, stdin, 'tail'); if (src.err) return { err: src.err, code: 1 }; return { out: src.t.replace(/\n$/, '').split('\n').slice(-n).join('\n') }; };
CMDS.wc = (S, a, stdin) => { const { f, args } = flags(a); const src = inputOf(S, args, stdin, 'wc'); if (src.err) return { err: src.err, code: 1 }; const n = (src.t.match(/\n/g) || []).length; return { out: f.l ? `${n}${args[0] ? ' ' + args[0] : ''}` : `${String(n).padStart(3)} ${String(src.t.split(/\s+/).filter(Boolean).length).padStart(4)} ${String(src.t.length).padStart(5)}${args[0] ? ' ' + args[0] : ''}` }; };
CMDS.grep = (S, a, stdin) => {
  const f = {}, rest = []; let A = 0, B = 0;
  for (let k = 0; k < a.length; k++) { const x = a[k]; let m;
    if ((m = x.match(/^-([ABC])(\d*)$/))) { const n = +(m[2] || a[++k]); if (!Number.isFinite(n) || (m[2] === '' && !/^\d+$/.test(a[k] || ''))) return { err: `grep: ${a[k] || ''}: invalid context length argument`, code: 2 }; if (m[1] !== 'B') A = n; if (m[1] !== 'A') B = n; }
    else if (/^-[a-zA-Z]+$/.test(x)) for (const ch of x.slice(1)) f[ch] = true; else rest.push(x); }
  if (!rest.length) return { err: 'Usage: grep [OPTION]... PATTERNS [FILE]...\nTry \'grep --help\' for more information.', code: 2 };
  let re; try { re = new RegExp(f.F ? rest[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : f.E ? rest[0] : rest[0].replace(/\\\|/g, '|'), f.i ? 'i' : ''); } catch (e) { return { err: 'grep: Unmatched ( or \\(', code: 2 }; }
  const src = inputOf(S, rest.slice(1), stdin, 'grep'); if (src.err) return { err: src.err, code: 2 };
  const lines = src.t.replace(/\n$/, '').split('\n');
  const match = lines.map(l => re.test(l) !== !!f.v), hits = match.filter(Boolean);
  if (f.c) return { out: String(hits.length), code: hits.length ? 0 : 1 };
  // contexte -A/-B/-C : lignes voisines avec « - » au lieu de « : » sous -n, groupes séparés par « -- »
  const keep = new Set(); match.forEach((h, i) => { if (h) for (let k = Math.max(0, i - B); k <= Math.min(lines.length - 1, i + A); k++) keep.add(k); });
  const out = []; let prev = -2; for (const i of [...keep].sort((x, y) => x - y)) { if ((A || B) && prev >= 0 && i > prev + 1) out.push('--'); out.push(f.n ? `${i + 1}${match[i] ? ':' : '-'}${lines[i]}` : lines[i]); prev = i; }
  return { out: out.join('\n'), code: hits.length ? 0 : 1 };
};
function splitSed(sc) {
  const out = []; let i = 0;
  while (i < sc.length) {
    while (sc[i] === ' ' || sc[i] === ';' || sc[i] === '\n') i++;
    if (i >= sc.length) break;
    let j = i;
    if (sc[j] === '/') { j++; while (j < sc.length && sc[j] !== '/') { if (sc[j] === '\\') j++; j++; } j++; }
    else while (/\d/.test(sc[j] || '')) j++;
    if (sc[j] === 's' && sc[j + 1]) { const dl = sc[j + 1]; let k = j + 2, n = 0; while (k < sc.length && n < 2) { if (sc[k] === '\\') { k += 2; continue; } if (sc[k] === dl) n++; k++; } while (k < sc.length && /[gIp0-9]/.test(sc[k])) k++; out.push(sc.slice(i, k)); i = k; continue; }
    if (sc[j] === 'a' || sc[j] === 'i') { out.push(sc.slice(i)); break; }
    let k = sc.indexOf(';', j); if (k < 0) k = sc.length; out.push(sc.slice(i, k)); i = k;
  }
  return out;
}
function sedScript(script) {
  const cmds = splitSed(script).map(s => s.trim()).filter(Boolean);
  const fns = [];
  for (const c of cmds) {
    let m = c.match(/^(?:\/((?:[^/\\]|\\.)*)\/)?s(.)(.*?)\2(.*?)\2([gI]*)$/);
    if (m) { let re; try { re = new RegExp(bre(m[3]), m[5].includes('g') ? 'g' : ''); } catch (e) { return { err: `sed: -e expression #1, char ${c.length}: unterminated \`s' command` }; } const addr = m[1] ? new RegExp(bre(m[1])) : null; const rep = m[4].replace(/\\\//g, '/').replace(/\\n/g, '\n').replace(/\\&/g, '\u0004').replace(/&/g, '$$&').replace(/\u0004/g, '&').replace(/\\(\d)/g, '$$$1'); fns.push(l => (!addr || addr.test(l)) ? l.replace(re, rep) : l); continue; }
    m = c.match(/^\/((?:[^/\\]|\\.)*)\/d$/); if (m) { const re = new RegExp(bre(m[1])); fns.push(l => re.test(l) ? null : l); continue; }
    m = c.match(/^(\d+)d$/); if (m) { const n = +m[1]; fns.push((l, i) => i + 1 === n ? null : l); continue; }
    m = c.match(/^\/((?:[^/\\]|\\.)*)\/a\s?(.*)$/); if (m) { const re = new RegExp(bre(m[1])); const txt = m[2].replace(/^\\/, ''); fns.push(l => l !== null && re.test(l) ? l + '\n' + txt : l); continue; }
    m = c.match(/^\/((?:[^/\\]|\\.)*)\/i\s?(.*)$/); if (m) { const re = new RegExp(bre(m[1])); const txt = m[2].replace(/^\\/, ''); fns.push(l => l !== null && re.test(l) ? txt + '\n' + l : l); continue; }
    return { err: `sed: -e expression #1, char ${c.length}: unknown command: \`${c.slice(-1)}'` };
  }
  return { f: (l, i) => { for (const fn of fns) { if (l === null) return null; l = fn(l, i); } return l; } };
}
function bre(p) { return p.replace(/\\\(/g, '\u0001').replace(/\\\)/g, '\u0002').replace(/\\\+/g, '\u0003').replace(/([()+?{}|])/g, '\\$1').replace(/\u0001/g, '(').replace(/\u0002/g, ')').replace(/\u0003/g, '+'); }
CMDS.sed = (S, a, stdin) => {
  let inplace = false; const exprs = [], files = [];
  for (let k = 0; k < a.length; k++) { const x = a[k]; if (x === '-i' || x.startsWith('-i')) inplace = true; else if (x === '-e') exprs.push(a[++k]); else if (x === '-E' || x === '-r' || x === '-n') continue; else if (!exprs.length) exprs.push(x); else files.push(x); }
  if (!exprs.length) return { err: 'Usage: sed [OPTION]... {script-only-if-no-other-script} [input-file]...', code: 1 };
  const sc = sedScript(exprs.join(';')); if (sc.err) return { err: sc.err, code: 1 };
  const apply = t => { const end = t.endsWith('\n'); const out = t.replace(/\n$/, '').split('\n').map(sc.f).filter(x => x !== null).join('\n'); return out + (end ? '\n' : ''); };
  if (!files.length) return { out: apply(stdin || '').replace(/\n$/, '') };
  const out = [];
  for (const x of files) {
    const p = abs(S, x), t = readFile(S, p);
    if (t == null) return { err: `sed: can't read ${x}: No such file or directory`, code: 2 };
    if (!canRead(S, p)) return { err: `sed: couldn't open file ${x}: Permission denied`, code: 4 };
    if (inplace) { if (!S.root && !p.startsWith(HOME) && !p.startsWith('/tmp')) return { err: `sed: couldn't open temporary file ${p.slice(0, p.lastIndexOf('/'))}/sedX1b2c3: Permission denied`, code: 4 }; D(S).files[p] = apply(t); }
    else out.push(apply(t).replace(/\n$/, ''));
  }
  return { out: out.join('\n') };
};
CMDS.tee = (S, a, stdin) => { const app = a.includes('-a'); const files = a.filter(x => !/^-/.test(x)); const data = stdin || ''; const errs = []; for (const x of files) { const w = writeFile(S, x, data, app, 'tee'); if (w) errs.push(w); } return { out: data.replace(/\n$/, ''), err: errs.join('\n') || null, code: errs.length ? 1 : 0 }; };
CMDS.touch = (S, a) => { for (const x of a.filter(y => !/^-/.test(y))) { const p = abs(S, x); if (D(S).files[p] == null) { const w = writeFile(S, x, '', false, 'touch'); if (w) return { err: w.replace(/: (Permission denied|No such file or directory)$/, (m, r) => `: cannot touch '${x}': ${r}`).replace(/^touch: \S+: /, 'touch: '), code: 1 }; } } return { out: '' }; };
CMDS.mkdir = (S, a) => { const d = D(S); for (const x of a.filter(y => !/^-/.test(y))) { const p = abs(S, x); if (!S.root && !p.startsWith(HOME) && !p.startsWith('/tmp')) return { err: `mkdir: cannot create directory '${x}': Permission denied`, code: 1 }; if (isDir(d, p) && !a.includes('-p')) return { err: `mkdir: cannot create directory '${x}': File exists`, code: 1 }; d.files[p + '/.keep'] = ''; } return { out: '' }; };
function copy(S, a, move, tool) {
  const args = a.filter(x => !/^-/.test(x)); if (args.length < 2) return { err: `${tool}: missing destination file operand after '${args[0] || ''}'`, code: 1 };
  const d = D(S), src = abs(S, args[0]); let dst = abs(S, args[1]);
  const t = readFile(S, src); if (t == null) return { err: `${tool}: cannot stat '${args[0]}': No such file or directory`, code: 1 };
  if (!canRead(S, src)) return { err: `${tool}: cannot open '${args[0]}' for reading: Permission denied`, code: 1 };
  if (isDir(d, dst)) dst = dst + '/' + src.split('/').pop();
  const w = writeFile(S, dst, t, false, tool); if (w) return { err: w.replace(/^(\w+): \S+: /, `$1: cannot create regular file '${args[1]}': `), code: 1 };
  if (move) delete d.files[src];
  return { out: '' };
}
CMDS.cp = (S, a) => copy(S, a, false, 'cp');
CMDS.mv = (S, a) => copy(S, a, true, 'mv');
CMDS.install = (S, a) => { const rest = []; for (let k = 0; k < a.length; k++) { if (['-o', '-g', '-m'].includes(a[k])) k++; else if (!/^-/.test(a[k])) rest.push(a[k]); } return copy(S, rest, false, 'install'); };
CMDS.rm = (S, a) => { const d = D(S); for (const x of a.filter(y => !/^-/.test(y))) { const p = abs(S, x); if (d.files[p] == null) { if (!a.some(y => /f/.test(y) && /^-/.test(y))) return { err: `rm: cannot remove '${x}': No such file or directory`, code: 1 }; continue; } if (!S.root && !p.startsWith(HOME) && !p.startsWith('/tmp')) return { err: `rm: cannot remove '${x}': Permission denied`, code: 1 }; delete d.files[p]; } return { out: '' }; };
CMDS.chown = CMDS.chmod = (S, a) => { const files = a.filter(x => !/^-/.test(x)).slice(1); for (const x of files) if (readFile(S, abs(S, x)) == null && !isDir(D(S), abs(S, x))) return { err: `chown: cannot access '${x}': No such file or directory`, code: 1 }; return S.root ? { out: '' } : { err: `chown: changing ownership of '${files[0]}': Operation not permitted`, code: 1 }; };
CMDS.sort = (S, a, stdin) => ({ out: (stdin || '').replace(/\n$/, '').split('\n').sort().join('\n') });
CMDS.uniq = (S, a, stdin) => ({ out: (stdin || '').replace(/\n$/, '').split('\n').filter((l, i, arr) => i === 0 || l !== arr[i - 1]).join('\n') });
CMDS.ssh = (S, a) => ({ err: `(simulateur) pas de rebond SSH ici : ouvre l'onglet du terminal de ${a.filter(x => !/^-/.test(x))[0] || 'la machine'} dans la topologie.`, code: 255 });
CMDS.scp = (S, a) => {
  const args = a.filter(x => !/^-/.test(x)); if (args.length < 2) return { err: 'usage: scp [-346ABCOpqRrsTv] [-c cipher] [-D sftp_server_path] [-F ssh_config]\n           [-i identity_file] [-J destination] [-l limit] [-o ssh_option]\n           [-P port] [-S program] [-X sftp_option] source ... target', code: 1 };
  const src = abs(S, args[0]), t = readFile(S, src);
  if (t == null) return { err: `scp: stat local "${args[0]}": No such file or directory`, code: 1 };
  if (!canRead(S, src)) return { err: `scp: open local "${args[0]}": Permission denied`, code: 1 };
  const m = args[1].match(/^(?:([\w.-]+)@)?([\w.-]+):(.*)$/); if (!m) return copy(S, args, false, 'cp');
  const L = S.L; const ip = ip4(m[2]) != null ? m[2] : (N.nss(L, D(S), m[2]).ip || null);
  const R = ip && Object.values(L.D).find(x => x.kind === 'linux' && x.ip === ip);
  if (!R) return { err: `ssh: connect to host ${m[2]} port 22: ${ip ? 'No route to host' : 'Name or service not known'}\nscp: Connection closed`, code: 255 };
  let dst = m[3] || '/home/quentin'; if (!dst.startsWith('/')) dst = '/home/quentin/' + dst;
  if (isDir(R, dst) || dst.endsWith('/')) dst = dst.replace(/\/$/, '') + '/' + src.split('/').pop();
  if (!dst.startsWith('/tmp/') && !dst.startsWith('/home/quentin/')) return { err: `scp: dest open "${dst}": Permission denied\nscp: failed to upload file ${args[0]} to ${dst}`, code: 1 };
  R.files[dst] = t; N.ev(L, 'scp', { from: S.rn, to: R.name, path: dst });
  return { out: `${src.split('/').pop().padEnd(40)}100%  ${String(t.length).padStart(4)}   ${(t.length / 1.8).toFixed(1)}KB/s   00:00` };
};

// ================================================================ systemd
function unitOk(d, u) { return !!d.svc[u]; }
CMDS.systemctl = (S, a) => {
  const L = S.L, d = D(S); const args = a.filter(x => !/^-/.test(x)); const sub = args[0] || 'list-units'; const units = args.slice(1).map(N.unitName);
  const now = a.includes('--now');
  if (sub === 'daemon-reload') return S.root ? { out: '' } : { err: 'Failed to reload daemon: Interactive authentication required.', code: 1 };
  if (sub === 'list-units') return { out: '  UNIT                          LOAD   ACTIVE SUB     DESCRIPTION\n' + Object.entries(d.svc).map(([u, s]) => `${s.active === 'failed' ? '●' : ' '} ${(u + '.service').padEnd(30)}loaded ${s.active.padEnd(6)} ${(s.active === 'active' ? 'running' : s.active === 'failed' ? 'failed' : 'dead').padEnd(7)} ${N.UDESC[u] || u}`).join('\n') + `\n\nLegend: LOAD   → Reflects whether the unit definition was properly loaded.\n        ACTIVE → The high-level unit activation state, i.e. generalization of SUB.\n        SUB    → The low-level unit activation state, values depend on unit type.\n\n${Object.keys(d.svc).length} loaded units listed.` };
  if (!units.length) return { err: `Too few arguments.`, code: 1 };
  const out = [], err = []; let code = 0;
  for (const u of units) {
    if (!unitOk(d, u)) { err.push(sub === 'status' ? `Unit ${u}.service could not be found.` : `Failed to ${sub} ${u}.service: Unit ${u}.service not found.`); code = sub === 'status' ? 4 : 5; continue; }
    const s = d.svc[u];
    if (sub === 'status') { out.push(statusText(S, u)); if (s.active !== 'active') code = 3; continue; }
    if (sub === 'is-active') { out.push(s.active); if (s.active !== 'active') code = 3; continue; }
    if (sub === 'is-enabled') { out.push(s.enabled ? 'enabled' : 'disabled'); if (!s.enabled) code = 1; continue; }
    if (!S.root) return NOPERM(S, sub, u);
    if (sub === 'start') { if (s.active !== 'active' && !N.svcStart(L, d, u)) { err.push(failMsg(u, 'start')); code = 1; } }
    else if (sub === 'stop') N.svcStop(L, d, u);
    else if (sub === 'restart') { if (s.active === 'active') N.svcStop(L, d, u); if (!N.svcStart(L, d, u)) { err.push(failMsg(u, 'restart')); code = 1; } if (u === 'systemd-networkd') N.netUp(L, d, 'restart'); }
    else if (sub === 'reload') {
      if (s.active !== 'active') { err.push(`${u}.service is not active, cannot reload.`); code = 1; continue; }
      if (u === 'named') { const r = N.reloadNamed(L, d, 'reload'); if (r.err) { err.push(`Job for named.service failed because the control process exited with error code.\nSee "systemctl status named.service" and "journalctl -xeu named.service" for details.`); code = 1; } }
      else if (u === 'kea-dhcp4-server') { const r = N.keaCheck(d.files['/etc/kea/kea-dhcp4.conf'], '/etc/kea/kea-dhcp4.conf', d.files); if (r.err) { N.jr(L, d, u, `ERROR DHCP4_DYNAMIC_RECONFIGURATION_FAIL dynamic server reconfiguration failed with file: /etc/kea/kea-dhcp4.conf`, 'kea-dhcp4'); } else { d.kea = r.cfg; N.jr(L, d, u, 'INFO  DHCP4_DYNAMIC_RECONFIGURATION initiate server reconfiguration using file: /etc/kea/kea-dhcp4.conf, after receiving SIGHUP signal', 'kea-dhcp4'); } }
      else if (u === 'systemd-networkd') N.netUp(L, d, 'reload');
      else if (u === 'chrony') { err.push('Failed to reload chrony.service: Job type reload is not applicable for unit chrony.service.'); code = 1; }
    }
    else if (sub === 'enable' || sub === 'disable') { const was = s.enabled; s.enabled = sub === 'enable'; err.push(enableMsg(u, sub, was)); if (now) { if (sub === 'enable' && s.active !== 'active') { if (!N.svcStart(L, d, u)) { err.push(failMsg(u, 'start')); code = 1; } } else if (sub === 'disable') N.svcStop(L, d, u); } }
    else if (sub === 'mask') { s.enabled = false; err.push(`Created symlink '/etc/systemd/system/${u}.service' → '/dev/null'.`); }
    else return { err: `Unknown command verb '${sub}'.`, code: 1 };
  }
  return { out: out.join('\n\n'), err: err.join('\n') || null, code };
};
// isc-dhcp-server n'existe que sous forme de script SysV (unité générée) ; les autres ont une unité systemd native (systemd 257 : chemins entre apostrophes)
function enableMsg(u, sub, was) {
  const wants = `/etc/systemd/system/multi-user.target.wants/${u}.service`;
  if (u === 'isc-dhcp-server') return `Synchronizing state of ${u}.service with SysV service script with /usr/lib/systemd/systemd-sysv-install.\nExecuting: /usr/lib/systemd/systemd-sysv-install ${sub} ${u}${sub === 'disable' && was ? `\nRemoved '${wants}'.` : ''}`;
  if (sub === 'enable') return was ? '' : `Created symlink '${wants}' → '/usr/lib/systemd/system/${u}.service'.`;
  return was ? `Removed '${wants}'.` : '';
}
const failMsg = (u, v) => `Job for ${u}.service failed because the control process exited with error code.\nSee "systemctl status ${u}.service" and "journalctl -xeu ${u}.service" for details.`;
const PROC = { 'kea-dhcp4-server': 'kea-dhcp4', chrony: 'chronyd', 'isc-dhcp-server': 'dhcpd', 'systemd-networkd': 'systemd-network', 'systemd-resolved': 'systemd-resolve', ssh: 'sshd' };
const CMDLINE = { 'kea-dhcp4-server': '/usr/sbin/kea-dhcp4 -c /etc/kea/kea-dhcp4.conf', chrony: '/usr/sbin/chronyd -F 1', 'isc-dhcp-server': '/usr/sbin/dhcpd -4 -q -cf /etc/dhcp/dhcpd.conf ens18', 'systemd-networkd': '/usr/lib/systemd/systemd-networkd', 'systemd-resolved': '/usr/lib/systemd/systemd-resolved' };
function statusText(S, u) {
  const L = S.L, d = D(S), s = d.svc[u];
  const dot = s.active === 'active' ? '●' : s.active === 'failed' ? '×' : '○';
  const sx = N.loc(N.BASE + (s.since + (d.off || 0)) * 1000); const since = `${N.DAY[sx.getUTCDay()]} ${sx.getUTCFullYear()}-${N.two(sx.getUTCMonth() + 1)}-${N.two(sx.getUTCDate())} ${N.two(sx.getUTCHours())}:${N.two(sx.getUTCMinutes())}:${N.two(sx.getUTCSeconds())} CET`;
  const el = Math.max(1, Math.round(L.t - s.since)); const ago = el < 60 ? `${el}s ago` : el < 3600 ? `${Math.floor(el / 60)}min ${el % 60}s ago` : el < 86400 ? `${Math.floor(el / 3600)}h ${Math.floor(el % 3600 / 60)}min ago` : `${Math.floor(el / 86400)} day ${Math.floor(el % 86400 / 3600)}h ago`;
  const sub = s.active === 'active' ? 'active (running)' : s.active === 'failed' ? 'failed (Result: exit-code)' : 'inactive (dead)';
  const unitf = { named: '/usr/lib/systemd/system/named.service', 'kea-dhcp4-server': '/usr/lib/systemd/system/kea-dhcp4-server.service', chrony: '/usr/lib/systemd/system/chrony.service', 'isc-dhcp-server': '/etc/init.d/isc-dhcp-server' }[u] || `/usr/lib/systemd/system/${u}.service`;
  const head = [`${dot} ${u}.service - ${N.UDESC[u] || u}`, `     Loaded: loaded (${unitf}; ${u === 'isc-dhcp-server' ? 'generated' : `${s.enabled ? 'enabled' : 'disabled'}; preset: enabled`})`, `     Active: ${sub} since ${since}; ${ago}`];
  if (u === 'named') head.push(...(s.active === 'active' ? [`       Docs: man:named(8)`, `   Main PID: ${s.pid} (named)`, `     Status: "running"`, `      Tasks: 8 (limit: 4652)`, `     Memory: 31.2M (peak: 34.0M)`, `        CPU: 412ms`, `     CGroup: /system.slice/named.service`, `             └─${s.pid} /usr/sbin/named -f -u bind`] : []));
  else if (s.active === 'active') head.push(`   Main PID: ${s.pid} (${PROC[u] || u})`, `      Tasks: ${u === 'kea-dhcp4-server' ? 7 : 2} (limit: 4652)`, `     Memory: ${u === 'kea-dhcp4-server' ? '6.1M' : '2.4M'}`, `     CGroup: /system.slice/${u}.service`, ...(CMDLINE[u] ? [`             └─${s.pid} ${CMDLINE[u]}`] : []));
  const j = (d.jr[u] || []).slice(-8);
  return head.join('\n') + (j.length ? '\n\n' + j.join('\n') : '');
}
CMDS.journalctl = (S, a) => {
  const d = D(S); let u = null, n = 40;
  for (let k = 0; k < a.length; k++) { if (a[k] === '-u') u = N.unitName(a[++k]); else if (/^-u.+/.test(a[k])) u = N.unitName(a[k].slice(2)); else if (a[k] === '-n') n = +a[++k] || 10; else if (/^--lines=/.test(a[k])) n = +a[k].split('=')[1]; else if (/^-[a-zA-Z]*e/.test(a[k])) n = Math.min(n, 30); }
  const lines = u ? (d.jr[u] || []) : Object.values(d.jr).flat();
  if (!lines.length) return { out: '-- No entries --' };
  return { out: lines.slice(-n).join('\n') };
};

// ================================================================ réseau du poste
CMDS.ip = (S, a) => {
  const d = D(S); const br = a.includes('-br') || a.includes('-brief'); const args = a.filter(x => !/^-/.test(x));
  const obj = args[0] || 'help', ip = N.hostIp(d), mask = d.lease ? N.m2l(d.lease.mask) : 24, gw = d.lease ? d.lease.gw : d.net && d.net.gw ? d.net.gw : (d.seg === 'ext' ? '198.51.100.1' : (N.SEGS[d.seg] || {}).gw);
  const is = (w, full) => w && full.startsWith(w);
  if (is(obj, 'address') || obj === 'a') {
    if (br) return { out: `lo               UNKNOWN        127.0.0.1/8 ::1/128 \nens18            UP             ${ip ? ip + '/' + mask + ' ' : ''}fe80::be24:11ff:fe${d.mac.slice(-8).replace(/:/g, '').replace(/^(..)(..)(..)$/, '$1:$2$3')}/64 ` };
    return { out: `1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n    inet 127.0.0.1/8 scope host lo\n       valid_lft forever preferred_lft forever\n2: ens18: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000\n    link/ether ${d.mac} brd ff:ff:ff:ff:ff:ff\n    altname enp0s18\n${ip ? `    inet ${ip}/${mask} ${d.lease ? `metric 1024 brd ${ip.replace(/\.\d+$/, '.255')} scope global dynamic ens18\n       valid_lft ${Math.max(0, Math.round(d.lease.exp - S.L.t))}sec preferred_lft ${Math.max(0, Math.round(d.lease.exp - S.L.t))}sec` : `brd ${ip.replace(/\.\d+$/, '.255')} scope global ens18\n       valid_lft forever preferred_lft forever`}\n` : ''}` };
  }
  if (is(obj, 'route') || obj === 'r') { if (!ip) return { out: '' }; const net = ip.replace(/\.\d+$/, '.0'); return { out: `default via ${gw} dev ens18 proto ${d.lease ? 'dhcp' : 'static'} src ${ip} metric 1024 \n${net}/${mask} dev ens18 proto kernel scope link src ${ip}${d.lease ? ' metric 1024' : ''} ` }; }
  if (is(obj, 'neighbour') || obj === 'n') { if (!ip) return { out: '' }; const rogue = d.lease && d.lease.by === 'rogue' ? (S.L.rogue || []).find(r => r.id === d.lease.rogue) : null; return { out: rogue ? `192.168.8.1 dev ens18 lladdr ${rogue.mac} REACHABLE ` : `${gw} dev ens18 lladdr 0c:75:bd:12:00:01 REACHABLE ` }; }
  if (is(obj, 'link') || obj === 'l') return { out: `1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN mode DEFAULT group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n2: ens18: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP mode DEFAULT group default qlen 1000\n    link/ether ${d.mac} brd ff:ff:ff:ff:ff:ff` };
  return { err: 'Usage: ip [ OPTIONS ] OBJECT { COMMAND | help }\n       ip [ -force ] -batch filename\nwhere  OBJECT := { address | link | neighbour | route | rule | ... }', code: 255 };
};
CMDS.ping = (S, a) => {
  const L = S.L, d = D(S); let c = 4; const args = []; for (let k = 0; k < a.length; k++) { if (a[k] === '-c') c = +a[++k] || 4; else if (/^-c\d+$/.test(a[k])) c = +a[k].slice(2); else if (/^-[nqW]$/.test(a[k])) { if (a[k] === '-W') k++; } else args.push(a[k]); }
  if (!args.length) return { err: 'ping: usage error: Destination address required', code: 1 };
  const host = args[0]; const r = N.nss(L, d, host);
  if (r.err) return { err: `ping: ${host}: ${r.err === 'timeout' ? 'Temporary failure in name resolution' : 'Name or service not known'}`, code: 2 };
  const ip = r.ip, me = N.hostIp(d);
  if (!me) return { err: 'ping: connect: Network is unreachable', code: 2 };
  const tgt = Object.values(L.D).find(x => x.kind !== 'ios' && x.ip === ip && x.up) || Object.values(L.D).find(x => x.kind === 'ios' && Object.values(x.ifs).some(i => i.ip === ip && !i.shut)) || (N.PASSIVE_DNS[ip] ? {} : null) || (/^198\.51\.100\./.test(ip) && d.inet ? {} : null) || (ip === '192.168.8.1' && d.lease && d.lease.by === 'rogue' ? {} : null) || (ip === '127.0.0.1' ? {} : null);
  const reach = tgt && (ip === '127.0.0.1' || N.canReach(L, d, ip) || ip === (d.lease || {}).gw);
  const label = host === ip ? ip : `${host} (${ip})`;
  N.ev(L, 'ping', { d: d.name, host, ip, ok: !!reach, src: r.src });
  const o = [`PING ${label} 56(84) bytes of data.`];
  if (reach) { for (let i = 1; i <= c; i++) o.push(`64 bytes from ${host === ip ? ip : `${nodot(r.name || host)} (${ip})`}: icmp_seq=${i} ttl=${ip.startsWith('10.10.' + (me.split('.')[2]) + '.') ? 64 : 63} time=${(0.31 + ((i * 37) % 23) / 100).toFixed(3)} ms`); o.push('', `--- ${host} ping statistics ---`, `${c} packets transmitted, ${c} received, 0% packet loss, time ${c * 1003 - 1000}ms`, `rtt min/avg/max/mdev = 0.312/0.401/0.533/0.071 ms`); return { out: o.join('\n') }; }
  for (let i = 1; i <= Math.min(c, 3); i++) o.push(`From ${d.lease ? d.lease.gw : '10.10.20.1'} icmp_seq=${i} Destination Host Unreachable`);
  o.push('', `--- ${host} ping statistics ---`, `${c} packets transmitted, 0 received, +${Math.min(c, 3)} errors, 100% packet loss, time ${c * 1003 - 1000}ms`);
  return { out: o.join('\n'), code: 1 };
};
CMDS.getent = (S, a) => {
  if (!['hosts', 'ahosts', 'ahostsv4'].includes(a[0]) || !a[1]) return { err: a[0] ? `Unknown database: ${a[0]}\nTry \`getent --help' or \`getent --usage' for more information.` : 'Usage: getent [OPTION...] database [key ...]', code: 1 };
  const r = N.nss(S.L, D(S), a[1]); N.ev(S.L, 'getent', { d: S.rn, q: a[1], ip: r.ip || null, src: r.src });
  if (!r.ip) return { out: '', code: 2 };
  const name = r.src === 'files' ? (D(S).files['/etc/hosts'] || '').split('\n').find(l => l.split(/\s+/).slice(1).includes(nodot(a[1]))) : null;
  if (a[0] !== 'hosts') return { out: `${r.ip.padEnd(15)} STREAM ${nodot(r.name || a[1])}\n${r.ip.padEnd(15)} DGRAM  \n${r.ip.padEnd(15)} RAW    ` };
  return { out: name ? name.replace(/\t/g, ' ').replace(/^(\S+)\s+/, (m, ip) => ip.padEnd(16)) : `${r.ip.padEnd(16)}${nodot(r.name || a[1])}` };
};
function netStatus(S) {
  const L = S.L, d = D(S), l = d.lease, ip = N.hostIp(d);
  const lines = [`● 2: ens18`, `                   Link File: /usr/lib/systemd/network/99-default.link`, `                Network File: /etc/systemd/network/10-ens18.network`, `                       State: ${ip ? 'routable' : 'degraded'} (configured)`, `                Online state: ${ip ? 'online' : 'partial'}`, `                        Type: ether`, `                        Path: pci-0000:00:12.0`, `                      Driver: virtio_net`, `                      Vendor: Red Hat, Inc.`, `                       Model: Virtio network device`, `            Hardware Address: ${d.mac} (Proxmox Server Solutions GmbH)`, `                         MTU: 1500 (min: 68, max: 65535)`];
  if (ip) lines.push(`                     Address: ${ip}${l ? ` (DHCPv4 via ${l.srv})` : ''}`, `                              fe80::be24:11ff:fe5e:7a01`, `                     Gateway: ${l ? l.gw : d.net.gw || '10.10.10.1'}`);
  const dns = N.linkDns(d); if (dns.length) lines.push(`                         DNS: ${dns[0]}`, ...dns.slice(1).map(x => `                              ${x}`));
  const dom = N.linkDom(d); if (dom.length) lines.push(`              Search Domains: ${dom.join(' ')}`);
  const ntp = l && l.ntp.length ? l.ntp : (d.net && d.net.ntp) || []; if (ntp.length) lines.push(`                         NTP: ${ntp[0]}`, ...ntp.slice(1).map(x => `                              ${x}`));
  if (l) lines.push(`            DHCPv4 Client ID: IAID:0x9a1f3c21/DUID`, `           DHCP6 Client DUID: DUID-EN/Vendor:0000ab11c3f1b2e4a8d6b0e4`);
  lines.push(`           Activation Policy: up`, `         Required For Online: yes`, '', ...(d.jr['systemd-networkd'] || []).slice(-4));
  return lines.join('\n');
}
CMDS.networkctl = only((S, a) => {
  const L = S.L, d = D(S); const args = a.filter(x => !/^-/.test(x)); const sub = args[0] || 'list';
  if (sub === 'list') return { out: `IDX LINK  TYPE     OPERATIONAL SETUP     \n  1 lo    loopback carrier     unmanaged\n  2 ens18 ether    ${N.hostIp(d) ? 'routable' : 'degraded'}    configured\n\n2 links listed.` };
  if (sub === 'status') return { out: netStatus(S) };
  if (['reload', 'reconfigure', 'renew', 'forcerenew', 'up', 'down'].includes(sub)) {
    if (!S.root) return { err: `Failed to ${sub === 'reload' ? 'reload network settings' : sub + ' interface ens18'}: Interactive authentication required.`, code: 1 };
    if (sub !== 'reload' && args[1] !== 'ens18') return { err: args[1] ? `Failed to resolve interface "${args[1]}": No such device` : `Interface name or index required.`, code: 1 };
    if (!N.svcOn(d, 'systemd-networkd')) return { err: 'Failed to connect to bus: Connection refused', code: 1 };
    N.netUp(L, d, sub); return { out: '' };
  }
  return { err: `Unknown command verb '${sub}'.`, code: 1 };
}, isPoste);
CMDS.resolvectl = only((S, a) => {
  const L = S.L, d = D(S); const args = a.filter(x => !/^-/.test(x)); const sub = args[0] || 'status';
  if (!N.svcOn(d, 'systemd-resolved') || !d.res) return { err: 'Failed to get global data: Unit dbus-org.freedesktop.resolve1.service not found.', code: 1 };
  const dns = N.linkDns(d), dom = N.linkDom(d), g = d.res.dns, cur = d.res.cur && (dns.includes(d.res.cur) || g.includes(d.res.cur)) ? d.res.cur : (g[0] || dns[0]);
  if (sub === 'status') {
    const o = ['Global', '         Protocols: +LLMNR +mDNS -DNSOverTLS DNSSEC=no/unsupported', '  resolv.conf mode: stub'];
    if (g.length) o.push(`Current DNS Server: ${g.includes(cur) ? cur : g[0]}`, `       DNS Servers: ${g.join(' ')}`);
    if (d.res.dom.length) o.push(`        DNS Domain: ${d.res.dom.join(' ')}`);
    o.push('', 'Link 2 (ens18)', `    Current Scopes: ${dns.length ? 'DNS ' : ''}LLMNR/IPv4 LLMNR/IPv6`, '         Protocols: +DefaultRoute +LLMNR -mDNS -DNSOverTLS DNSSEC=no/unsupported');
    if (dns.length) o.push(`Current DNS Server: ${dns.includes(cur) ? cur : dns[0]}`, `       DNS Servers: ${dns.join(' ')}`);
    if (dom.length) o.push(`        DNS Domain: ${dom.join(' ')}`);
    N.ev(L, 'resolvectl-status', { d: d.name });
    return { out: o.join('\n') };
  }
  if (sub === 'dns') return { out: `Global: ${g.join(' ')}\nLink 2 (ens18): ${dns.join(' ')}` };
  if (sub === 'domain') return { out: `Global: ${d.res.dom.join(' ')}\nLink 2 (ens18): ${dom.join(' ')}` };
  if (sub === 'flush-caches') { d.rcache = {}; N.ev(L, 'flush', { d: d.name }); return { out: '' }; }
  if (sub === 'statistics') return { out: `DNSSEC supported by current servers: no\n\nTransactions\nCurrent Transactions: 0\n  Total Transactions: ${40 + L.seq}\n\nCache\n  Current Cache Size: ${Object.keys(d.rcache).length}\n          Cache Hits: ${12 + L.seq % 30}\n        Cache Misses: ${31 + L.seq % 17}` };
  if (sub === 'query') {
    const out = []; let code = 0;
    for (const q0 of args.slice(1)) {
      if (ip4(q0) != null) { const ptr = q0.split('.').reverse().join('.') + '.in-addr.arpa'; const r = N.stub(L, d, ptr, 'PTR'); const p = (r.an || []).filter(x => x.type === 'PTR'); if (!p.length) { out.push(`${q0}: resolve call failed: '${ptr}' not found`); code = 1; continue; } out.push(`${q0}: ${nodot(p[0].data).padEnd(26)}-- link: ens18`); continue; }
      const tries = q0.includes('.') ? [nodot(q0)] : [...dom.concat(d.res.dom).map(x => q0 + '.' + x), q0];
      let hit = null, last = null; for (const n of tries) { const r = N.stub(L, d, n, 'A'); last = r; if ((r.an || []).some(x => x.type === 'A')) { hit = { n, r }; break; } }
      N.ev(L, 'resolvectl-query', { d: d.name, q: q0, ok: !!hit, ip: hit ? hit.r.an.filter(x => x.type === 'A').map(x => x.data) : [] });
      if (!hit) { out.push(`${q0}: resolve call failed: ${last && last.fail ? 'All attempts to contact name servers or networks failed' : `'${tries[0]}' not found`}`); code = 1; continue; }
      const A = hit.r.an.filter(x => x.type === 'A'), C = hit.r.an.filter(x => x.type === 'CNAME');
      out.push(`${q0}: ${A[0].data.padEnd(30)}-- link: ens18`, ...A.slice(1).map(x => ' '.repeat(q0.length + 2) + x.data.padEnd(30) + '-- link: ens18'));
      if (C.length || hit.n !== q0) out.push(`${' '.repeat(q0.length + 2)}(${nodot(A[0].name)})`);
      out.push('', `-- Information acquired via protocol DNS in ${hit.r.cached ? '0.4' : '2.1'}ms.`, '-- Data is authenticated: no; Data was acquired via local or encrypted transport: no', `-- Data from: ${hit.r.cached ? 'cache' : 'network'}`);
    }
    return { out: out.join('\n'), code };
  }
  return { err: `Unknown command verb '${sub}'.`, code: 1 };
}, isPoste);

// ================================================================ DNS : dig, host, nslookup
const QTYPES = ['A', 'AAAA', 'NS', 'CNAME', 'MX', 'TXT', 'PTR', 'SOA', 'SRV', 'CAA', 'ANY', 'AXFR', 'IXFR', 'DS', 'DNSKEY'];
const DIGV = 'DiG 9.20.15-1~deb13u1-Debian';
// dig aligne la classe de la question sur la colonne 32 (tabulations de 8), comme le champ TTL + classe des réponses
function qLine(q, t) { const n = `;${q === '.' ? '' : q}.`; let col = n.length, pad = ''; if (col >= 32) pad = ' '; while (col < 32) { pad += '\t'; col = (Math.floor(col / 8) + 1) * 8; } return `${n}${pad}IN\t${t}`; }
const rrLine = r => `${nodot(r.name)}.${' '.repeat(Math.max(1, 24 - nodot(r.name).length - 1))}${r.ttl}\tIN\t${r.type}\t${r.data}`;
function defaultServer(S) { const d = D(S); if (d.role === 'poste') return '127.0.0.53'; const rc = N.resolvConf(readFile(S, '/etc/resolv.conf')); return rc.ns[0] || '127.0.0.1'; }
function serverArg(S, s) { if (ip4(s) != null) return s; if (s === 'localhost') return '127.0.0.1'; const r = N.nss(S.L, D(S), s); return r.ip || null; }
function digQuery(S, server, q, t, o) {
  const L = S.L, d = D(S);
  if (server === '127.0.0.53' && d.role === 'poste') return N.stub(L, d, q, t);
  return N.query(L, d, server, q, t, { rd: !o.norec, key: o.key, src: server === '127.0.0.1' ? '127.0.0.1' : undefined });
}
function tsigFrom(S, a) {
  const k = a.indexOf('-k'); if (k >= 0) { const p = abs(S, a[k + 1] || ''); const t = readFile(S, p); if (t == null) return { err: `could not read key from ${a[k + 1]}: file not found` }; if (!canRead(S, p)) return { err: `could not read key from ${a[k + 1]}: permission denied` }; const m = t.match(/key\s+"?([\w.-]+)"?\s*{[^}]*algorithm\s+([\w-]+);[^}]*secret\s+"([^"]+)"/); return m ? { name: m[1], alg: m[2], secret: m[3] } : { err: `could not read key from ${a[k + 1]}: unexpected token` }; }
  const y = a.indexOf('-y'); if (y >= 0) { const p = (a[y + 1] || '').split(':'); if (p.length === 3) return { alg: p[0], name: p[1], secret: p[2] }; if (p.length === 2) return { alg: 'hmac-sha256', name: p[0], secret: p[1] }; }
  return null;
}
CMDS.dig = (S, a) => {
  const L = S.L, d = D(S); let server = null, q = null, t = null; const o = { short: false, noall: false, answer: false, auth: false, add: false, norec: false };
  let rev = null; const key = tsigFrom(S, a); if (key && key.err) return { err: key.err, code: 1 };
  for (let k = 0; k < a.length; k++) {
    const x = a[k];
    if (x[0] === '@') server = x.slice(1);
    else if (x === '-x') rev = a[++k];
    else if (x === '-t') t = (a[++k] || '').toUpperCase();
    else if (x === '-k' || x === '-y' || x === '-p' || x === '-b') k++;
    else if (x === '-4' || x === '-6') continue;
    else if (x[0] === '+') { const v = lc(x.slice(1)); if (v === 'short') o.short = true; else if (v === 'noall') o.noall = true; else if (v === 'answer') o.answer = true; else if (v === 'authority') o.auth = true; else if (v === 'additional') o.add = true; else if (v === 'norecurse' || v === 'norec') o.norec = true; else if (v === 'trace') o.trace = true; }
    else if (!t && QTYPES.includes(x.toUpperCase()) && q) t = x.toUpperCase();
    else if (!t && QTYPES.includes(x.toUpperCase()) && !q && a.slice(k + 1).some(y => !/^[-+@]/.test(y))) t = x.toUpperCase();
    else if (lc(x) === 'in') continue;
    else if (!q) q = x;
  }
  if (rev) { if (ip4(rev) == null) return { err: `Invalid IP address ${rev}`, code: 1 }; q = rev.split('.').reverse().join('.') + '.in-addr.arpa'; t = 'PTR'; }
  if (!q) { q = '.'; t = t || 'NS'; }
  t = t || 'A'; q = nodot(q) || '.';
  const srvRaw = server || defaultServer(S); const srv = serverArg(S, srvRaw);
  if (!srv) return { err: `dig: couldn't get address for '${srvRaw}': not found`, code: 10 };
  const cmd = `; <<>> ${DIGV} <<>> ${a.join(' ')}`;
  if (t === 'AXFR' || t === 'IXFR') return axfr(S, srv, q, key, cmd, !!server);
  const r = digQuery(S, srv, q, t, { norec: o.norec, key: key && key.name });
  N.ev(L, 'dig', { d: d.name, q, t, srv, rcode: r.rcode, err: r.err || null, an: (r.an || []).map(x => x.data), aa: !!r.aa, view: r.view || null });
  if (r.err) {
    const msg = r.err === 'timeout' ? 'timed out' : 'connection refused';
    if (o.short) return { out: `;; communications error to ${srv}#53: ${msg}\n;; communications error to ${srv}#53: ${msg}\n;; communications error to ${srv}#53: ${msg}\n;; no servers could be reached`, code: 9 };
    return { out: `;; communications error to ${srv}#53: ${msg}\n;; communications error to ${srv}#53: ${msg}\n;; communications error to ${srv}#53: ${msg}\n\n${cmd}\n${server ? '; (1 server found)\n' : ''};; global options: +cmd\n;; no servers could be reached`, code: 9 };
  }
  if (o.short) return { out: r.an.map(x => x.data).join('\n') };
  const id = (L.seq * 7919 + 4321) % 65536;
  const fl = ['qr', r.aa ? 'aa' : null, o.norec ? null : 'rd', r.ra ? 'ra' : null].filter(Boolean).join(' ');
  const out = [];
  if (!o.noall) {
    out.push('', cmd, server ? '; (1 server found)' : null, ';; global options: +cmd', ';; Got answer:');
    if (!o.norec && !r.ra) out.push(';; WARNING: recursion requested but not available');
    out.push(`;; ->>HEADER<<- opcode: QUERY, status: ${r.rcode}, id: ${id}`, `;; flags: ${fl}; QUERY: 1, ANSWER: ${r.an.length}, AUTHORITY: ${r.ns.length}, ADDITIONAL: ${(r.ad || []).length + 1}`, '', ';; OPT PSEUDOSECTION:', `; EDNS: version: 0, flags:; udp: ${srv === '127.0.0.53' ? 65494 : 1232}`, srv === '127.0.0.53' ? null : `; COOKIE: ${(0x9a3c41e7 + L.seq * 977 >>> 0).toString(16).padStart(8, '0')}c1d2e3f40102030465a1b2c3d4e5f607 (good)`, ';; QUESTION SECTION:', qLine(q, t));
  }
  const showAn = !o.noall || o.answer, showNs = !o.noall || o.auth, showAd = !o.noall || o.add;
  if (showAn && r.an.length) out.push(o.noall ? null : '', o.noall ? null : ';; ANSWER SECTION:', ...r.an.map(rrLine));
  if (showNs && r.ns.length) out.push(o.noall ? null : '', o.noall ? null : ';; AUTHORITY SECTION:', ...r.ns.map(rrLine));
  if (showAd && (r.ad || []).length) out.push(o.noall ? null : '', o.noall ? null : ';; ADDITIONAL SECTION:', ...r.ad.map(rrLine));
  if (!o.noall) out.push('', `;; Query time: ${r.cached ? 0 : srv === '127.0.0.53' ? 3 : 1} msec`, `;; SERVER: ${srv}#53(${srvRaw}) (UDP)`, `;; WHEN: ${N.dateStr(L, d)}`, `;; MSG SIZE  rcvd: ${60 + r.an.length * 31 + r.ns.length * 40}`, '');
  return { out: out.filter(x => x !== null).join('\n') };
};
function axfr(S, srv, z, key, cmd, explicit) {
  const L = S.L, d = D(S); const P = N.devByIp(L, srv, d); const src = srv === '127.0.0.1' ? '127.0.0.1' : N.hostIp(d);
  const fail = why => { N.ev(L, 'axfr', { d: d.name, srv, zone: z, ok: false, why }); return { out: `\n${cmd}\n${explicit ? '; (1 server found)\n' : ''};; global options: +cmd\n; Transfer failed.`, code: 0 }; };
  if (!P || P.kind !== 'linux' || !N.svcOn(P, 'named') || !P.bind || !N.canReach(L, d, srv)) return { out: `;; Connection to ${srv}#53(${srv}) for ${z} failed: ${P ? 'connection refused' : 'timed out'}.`, code: 9 };
  if (key) { const kk = P.bind.cfg.keys[key.name]; if (!kk || kk.secret !== key.secret) { N.jr(L, P, 'named', `client @0x7f1d9c0aa168 ${src}#41022: request has invalid signature: TSIG ${key.name}: tsig verify failure (${kk ? 'BADSIG' : 'BADKEY'})`); return { out: `\n${cmd}\n;; global options: +cmd\n;; Couldn't verify signature: tsig indicates error\n;; failed. ${kk ? 'BADSIG' : 'BADKEY'}`, code: 9 }; } }
  const V = N.pickView(P, src, key && key.name); const Z = V && V.zones[z];
  if (!Z || !Z.loaded || !['primary', 'secondary'].includes(Z.type)) return fail('notauth');
  const allowed = (() => { const list = Z.allowXfer || V.o.allowXfer || [{ k: 'none' }]; for (const e of list) { let m = false; if (e.k === 'any') m = true; else if (e.k === 'net') m = N.inNet(src, e.n, e.l); else if (e.k === 'key') m = !!key && key.name === e.v; else if (e.k === 'localhost') m = src === '127.0.0.1'; else if (e.k === 'acl') { const al = P.bind.cfg.acls[e.v] || []; m = al.some(x => (x.k === 'net' && N.inNet(src, x.n, x.l)) || x.k === 'any'); } if (m) return !e.neg; } return false; })();
  if (!allowed) { N.jr(L, P, 'named', `client @0x7f1d9c0aa168 ${src}#41022${key ? '/key ' + key.name : ''} (${z}): zone transfer '${z}/AXFR/IN' denied`); return fail('refused'); }
  const soa = Z.recs.find(r => r.type === 'SOA');
  N.ev(L, 'axfr', { d: d.name, srv, zone: z, ok: true, key: key ? key.name : null });
  N.jr(L, P, 'named', `client @0x7f1d9c0aa168 ${src}#41022${key ? '/key ' + key.name : ''} (${z}): transfer of '${z}/IN': AXFR started${key ? ': TSIG ' + key.name : ''} (serial ${Z.serial})`);
  const recs = [soa, ...Z.recs.filter(r => r !== soa), soa];
  return { out: `\n${cmd}\n${explicit ? '; (1 server found)\n' : ''};; global options: +cmd\n${recs.map(rrLine).join('\n')}${key ? `\n${key.name}.\t\t0\tANY\tTSIG\t${key.alg}. 1797432067 300 32 ${key.secret.slice(0, 20)}... NOERROR 0` : ''}\n;; Query time: 2 msec\n;; SERVER: ${srv}#53(${srv}) (TCP)\n;; WHEN: ${N.dateStr(L, d)}\n;; XFR size: ${recs.length} records (messages 1, bytes ${recs.length * 31 + 60})\n` };
}
CMDS.host = (S, a) => {
  const L = S.L, d = D(S); let t = null; const args = [];
  for (let k = 0; k < a.length; k++) { if (a[k] === '-t') t = (a[++k] || '').toUpperCase(); else if (a[k] === '-a') t = 'ANY'; else if (/^-/.test(a[k])) continue; else args.push(a[k]); }
  if (!args.length) return { err: 'Usage: host [-aCdilrTvVw] [-c class] [-N ndots] [-t type] [-W time]\n            [-R number] [-m flag] [-p port] hostname [server]', code: 1 };
  let q = args[0]; const srvRaw = args[1] || defaultServer(S); const srv = serverArg(S, srvRaw);
  const head = args[1] ? `Using domain server:\nName: ${args[1]}\nAddress: ${srv}#53\nAliases: \n\n` : '';
  if (ip4(q) != null) { const ptr = q.split('.').reverse().join('.') + '.in-addr.arpa'; const r = digQuery(S, srv, ptr, 'PTR', {}); N.ev(L, 'host', { d: d.name, q, t: 'PTR', rcode: r.rcode, an: (r.an || []).map(x => x.data) }); if (r.err) return { out: head + ';; communications error to ' + srv + '#53: timed out\n;; no servers could be reached', code: 1 }; if (!r.an.length) return { out: head + `Host ${ptr} not found: ${r.rcode === 'NXDOMAIN' ? '3(NXDOMAIN)' : r.rcode === 'SERVFAIL' ? '2(SERVFAIL)' : '5(REFUSED)'}`, code: 1 }; return { out: head + r.an.map(x => `${ptr} domain name pointer ${x.data}`).join('\n') }; }
  const tries = q.includes('.') ? [nodot(q)] : (d.role === 'poste' ? N.linkDom(d).map(x => q + '.' + x) : N.resolvConf(readFile(S, '/etc/resolv.conf')).search.map(x => q + '.' + x)).concat([q]);
  let r = null, name = null;
  for (const n of tries) { r = digQuery(S, srv, n, t || 'A', {}); name = n; if (r.err || r.rcode === 'NOERROR' && r.an.length) break; }
  N.ev(L, 'host', { d: d.name, q: name, t: t || 'A', rcode: r.rcode, an: (r.an || []).map(x => x.data) });
  if (r.err) return { out: head + `;; communications error to ${srv}#53: ${r.err === 'timeout' ? 'timed out' : 'connection refused'}\n;; no servers could be reached`, code: 1 };
  if (r.rcode !== 'NOERROR') return { out: head + `Host ${q} not found: ${r.rcode === 'NXDOMAIN' ? '3(NXDOMAIN)' : r.rcode === 'SERVFAIL' ? '2(SERVFAIL)' : '5(REFUSED)'}`, code: 1 };
  const out = [];
  for (const x of r.an) { const n = nodot(x.name); if (x.type === 'A') out.push(`${n} has address ${x.data}`); else if (x.type === 'CNAME') out.push(`${n} is an alias for ${x.data}`); else if (x.type === 'MX') out.push(`${n} mail is handled by ${x.data}`); else if (x.type === 'NS') out.push(`${n} name server ${x.data}`); else if (x.type === 'TXT') out.push(`${n} descriptive text ${x.data}`); else if (x.type === 'SOA') out.push(`${n} has SOA record ${x.data}`); else if (x.type === 'SRV') out.push(`${n} has SRV record ${x.data}`); else out.push(`${n} has ${x.type} record ${x.data}`); }
  if (!t) { const mx = digQuery(S, srv, name, 'MX', {}); for (const x of (mx.an || []).filter(y => y.type === 'MX')) out.push(`${nodot(x.name)} mail is handled by ${x.data}`); }
  if (!out.length) return { out: head + (t ? `${name} has no ${t} record` : '') };
  return { out: head + out.join('\n') };
};
CMDS.nslookup = (S, a) => {
  const args = a.filter(x => !/^-/.test(x)); if (!args.length) return { err: '(simulateur) mode interactif non pris en charge : nslookup NOM [SERVEUR]', code: 1 };
  const srvRaw = args[1] || defaultServer(S), srv = serverArg(S, srvRaw); const q = args[0];
  const head = `Server:\t\t${srvRaw}\nAddress:\t${srv}#53\n`;
  if (ip4(q) != null) { const ptr = q.split('.').reverse().join('.') + '.in-addr.arpa'; const r = digQuery(S, srv, ptr, 'PTR', {}); if (r.err) return { out: `;; communications error to ${srv}#53: timed out\n;; no servers could be reached`, code: 1 }; if (!r.an.length) return { out: head + `\n** server can't find ${ptr}: ${r.rcode}\n`, code: 1 }; return { out: head + '\n' + (r.aa ? '' : 'Non-authoritative answer:\n') + r.an.map(x => `${ptr}\tname = ${x.data}`).join('\n') + '\n' }; }
  const r = digQuery(S, srv, nodot(q), 'A', {});
  if (r.err) return { out: `;; communications error to ${srv}#53: timed out\n;; no servers could be reached`, code: 1 };
  if (!r.an.length) return { out: head + `\n** server can't find ${nodot(q)}: ${r.rcode}\n`, code: 1 };
  return { out: head + '\n' + (r.aa ? '' : 'Non-authoritative answer:\n') + r.an.map(x => x.type === 'CNAME' ? `${nodot(x.name)}\tcanonical name = ${x.data}` : `Name:\t${nodot(x.name)}\nAddress: ${x.data}`).join('\n') + '\n' };
};

// ================================================================ BIND : contrôles et pilotage
CMDS['named-checkconf'] = only((S, a) => {
  const L = S.L, d = D(S); const z = a.includes('-z'); const file = a.filter(x => !/^-/.test(x))[0] || '/etc/bind/named.conf';
  if (abs(S, file) !== '/etc/bind/named.conf') { const t = readFile(S, abs(S, file)); if (t == null) return { err: `${file}:1: open: ${file}: file not found`, code: 1 }; }
  const r = N.bindCheck(d.files); N.ev(L, 'checkconf', { d: d.name, ok: !r.err });
  if (r.err) return { err: r.err.join('\n'), code: 1 };
  if (!z) return { out: '' };
  const out = []; let bad = false;
  for (const v of r.cfg.views) for (const Z of Object.values(v.zones)) { if (Z.type !== 'primary') continue; const p = N.parseZone(d.files[Z.file], Z.name, Z.file); if (d.files[Z.file] == null) { out.push(`zone ${Z.name}/IN: loading from master file ${Z.file} failed: file not found`, `zone ${Z.name}/IN: not loaded due to errors.`, `${v.name}/${Z.name}/IN: file not found`); bad = true; continue; } out.push(...p.out.filter(l => !/^zone .*: loaded serial/.test(l) || true)); if (!p.ok) { out.push(`${v.name}/${Z.name}/IN: bad zone`); bad = true; } }
  return { out: out.join('\n'), code: bad ? 1 : 0 };
}, isDns);
CMDS['named-checkzone'] = only((S, a) => {
  const args = a.filter(x => !/^-/.test(x)); if (args.length < 2) return { err: 'usage: named-checkzone [-djqvD] [-c class] [-f inputformat] [-F outputformat] [-J filename] [-s (full|relative)] [-t directory] [-w directory] [-k (ignore|warn|fail)] [-m (ignore|warn|fail)] [-n (ignore|warn|fail)] [-r (ignore|warn|fail)] [-i (full|full-sibling|local|local-sibling|none)] [-M (ignore|warn|fail)] [-S (ignore|warn|fail)] [-W (ignore|warn)] [-o filename] zonename [ (filename|-) ]', code: 1 };
  const p = abs(S, args[1]), t = readFile(S, p);
  if (t == null) return { err: `zone ${nodot(args[0])}/IN: loading from master file ${args[1]} failed: file not found\nzone ${nodot(args[0])}/IN: not loaded due to errors.`, code: 1 };
  const r = N.parseZone(t, args[0], args[1]); N.ev(S.L, 'checkzone', { d: S.rn, zone: nodot(args[0]), ok: r.ok, serial: r.serial });
  return r.ok ? { out: r.out.join('\n') + '\nOK' } : { err: r.out.join('\n'), code: 1 };
}, isDns);
CMDS['named-compilezone'] = only((S, a) => ({ err: '(simulateur) utilise « named-checkzone » pour vérifier une zone, ou « rndc zonestatus » pour une zone secondaire.', code: 1 }), isDns);
function zoneStatus(S, z) {
  const d = D(S), out = [];
  // rndc affiche ses dates en GMT (RFC 1123) ; refresh et expire viennent du SOA de la copie locale
  const now = N.ms(S.L, d), gmt = t => new Date(t).toUTCString();
  for (const v of d.bind.views) { const Z = v.zones[z]; if (!Z) continue; const soa = (Z.recs.find(r => r.type === 'SOA') || { data: '' }).data.split(/\s+/); const soaF = k => +soa[2 + k] || [0, 3600, 900, 1209600][k]; out.push(`name: ${z}`, `type: ${Z.type}`, `files: ${Z.file || `/var/cache/bind/${z}.db`}`, `serial: ${Z.serial == null ? 0 : Z.serial}`, `nodes: ${new Set(Z.recs.map(r => r.name)).size}`, `last loaded: ${gmt(now)}`, ...(Z.type === 'secondary' ? [`next refresh: ${gmt(now + soaF(1) * 1000)}`, `expires: ${gmt(now + soaF(3) * 1000)}`] : []), 'secure: no', 'dynamic: no', 'reconfigurable via modzone: no'); if (d.bind.views.length > 1) out.push(`view: ${v.name}`); out.push(''); }
  return out.length ? { out: out.join('\n').replace(/\n$/, '') } : { err: `rndc: 'zonestatus' failed: not found\nno matching zone '${z}' in any view`, code: 1 };
}
CMDS.rndc = only((S, a) => {
  const L = S.L, d = D(S); const args = a.filter(x => !/^-/.test(x)); const sub = args[0];
  if (!S.root) return { err: 'open: /etc/bind/rndc.key: permission denied\nrndc: could not load rndc configuration', code: 1 };
  if (!sub) return { err: 'Usage: rndc [-b address] [-c config] [-s server] [-p port]\n\t[-k key-file ] [-y key] [-r] [-V] [-4 | -6] command\n\ncommand is one of the following:\n\n  flush\t\tFlushes all of the server\'s caches.\n  flushname name [view]\n  notify zone [class [view]]\n  reconfig\tReload configuration file and new zones only.\n  reload\tReload configuration file and zones.\n  reload zone [class [view]]\n  retransfer zone [class [view]]\n  status\tDisplay status of the server.\n  zonestatus zone [class [view]]', code: 1 };
  if (!N.svcOn(d, 'named') || !d.bind) return { err: 'rndc: connect failed: 127.0.0.1#953: connection refused', code: 1 };
  N.ev(L, 'rndc', { d: d.name, sub, arg: args[1] || null });
  if (sub === 'reload') { const r = N.reloadNamed(L, d, args[1] ? 'zone' : 'reload', args[1] ? nodot(args[1]) : null); return r.err ? { err: r.err, code: 1 } : { out: r.out }; }
  if (sub === 'reconfig') { const r = N.reloadNamed(L, d, 'reconfig'); return r.err ? { err: r.err, code: 1 } : { out: '' }; }
  if (sub === 'status') { const nz = d.bind.views.reduce((n, v) => n + Object.keys(v.zones).length, 0); return { out: `version: BIND 9.20.15-1~deb13u1-Debian (Stable Release) <id:3c9c0a4>\nrunning on localhost: Linux x86_64 6.12.57+deb13-amd64 #1 SMP PREEMPT_DYNAMIC Debian 6.12.57-1 (2025-11-05)\nboot time: Wed, 16 Dec 2026 07:58:02 GMT\nlast configured: Wed, 16 Dec 2026 ${N.hms(L, d).replace(/^(\d\d)/, m => String(+m - 1).padStart(2, '0'))} GMT\nconfiguration file: /etc/bind/named.conf\nCPUs found: 4\nworker threads: 4\nnumber of zones: ${nz + 97} (97 automatic)\ndebug level: 0\nxfers running: 0\nxfers deferred: 0\nsoa queries in progress: 0\nquery logging is OFF\nresponse policy zone count: 0\nrecursive clients: 0/900/1000\nrecursive high-water: 3\ntcp clients: 0/150\nTCP high-water: 2\nserver is up and running` }; }
  if (sub === 'flush') { d.bcache = {}; return { out: '' }; }
  if (sub === 'flushname') { if (!args[1]) return { err: 'rndc: \'flushname\' failed: unexpected end of input', code: 1 }; const n = nodot(args[1]); for (const v of Object.values(d.bcache)) for (const k of Object.keys(v)) if (k.startsWith(n + '|')) delete v[k]; return { out: '' }; }
  if (sub === 'zonestatus') return args[1] ? zoneStatus(S, nodot(args[1])) : { err: 'rndc: \'zonestatus\' failed: unexpected end of input', code: 1 };
  if (sub === 'retransfer' || sub === 'refresh') {
    const z = nodot(args[1] || ''); let hit = false;
    for (const v of d.bind.views) { const Z = v.zones[z]; if (!Z) continue; if (Z.type !== 'secondary') return { err: `rndc: '${sub}' failed: not found\nzone '${z}' is not a secondary`, code: 1 }; hit = true; if (sub === 'retransfer') Z.serial = null; N.refreshSec(L, d, v, Z, 'retransfer'); }
    return hit ? { out: sub === 'refresh' ? 'zone refresh queued' : '' } : { err: `rndc: '${sub}' failed: not found\nno matching zone '${z}' in any view`, code: 1 };
  }
  if (sub === 'notify') { const z = nodot(args[1] || ''); let hit = false; for (const v of d.bind.views) { const Z = v.zones[z]; if (Z && Z.type === 'primary') { hit = true; Z.changed = true; } } if (!hit) return { err: `rndc: 'notify' failed: not found\nno matching zone '${z}' in any view`, code: 1 }; N.reloadNamed(L, d, 'zone', z); for (const v of d.bind.views) { const Z = v.zones[z]; if (Z && Z.changed) Z.changed = false; } return { out: 'zone notify queued' }; }
  return { err: `rndc: '${sub}' failed: unknown command`, code: 1 };
}, isDns);
CMDS['tsig-keygen'] = only((S, a) => {
  let alg = 'hmac-sha256'; const args = []; for (let k = 0; k < a.length; k++) { if (a[k] === '-a') alg = lc(a[++k] || ''); else if (!/^-/.test(a[k])) args.push(a[k]); }
  if (!['hmac-sha256', 'hmac-sha384', 'hmac-sha512', 'hmac-sha1', 'hmac-md5', 'hmac-sha224'].includes(alg)) return { err: `tsig-keygen: unsupported algorithm '${alg}'`, code: 1 };
  const name = args[0] || 'tsig-key'; const B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; let s = '';
  for (let i = 0; i < 43; i++) s += B[Math.floor(N.rnd(S.L) * 64)];
  s = s.slice(0, 42) + 'AEIMQUYcgkosw048'[Math.floor(N.rnd(S.L) * 16)] + '=';
  N.ev(S.L, 'tsig', { d: S.rn, name });
  return { out: `key "${name}" {\n\talgorithm ${alg};\n\tsecret "${s}";\n};` };
}, isDns);

// ================================================================ Kea
CMDS['kea-dhcp4'] = only((S, a) => {
  if (a.includes('-v')) return { out: '2.6.3' };
  if (a.includes('-V')) return { out: '2.6.3 (stable)\nlinked with:\nlog4cplus 2.0.8\nOpenSSL 3.5.4 30 Sep 2025\n\nlease backends:\n- Memfile backend 3.0\n- MySQL backend 22.2, library 3.3.14 (hook)\n- PostgreSQL backend 22.2, library 170004 (hook)' };
  const k = a.indexOf('-t'); if (k < 0) return { err: a.includes('-c') ? '(simulateur) démarre Kea avec « sudo systemctl start kea-dhcp4-server »' : 'Usage: kea-dhcp4 -[v|V|W] [-d] [-{c|t|T} cfgfile] [-p number] [-P number]\n  -v: print version number and exit\n  -V: print extended version and exit\n  -W: display the configuration report and exit\n  -d: debug mode with extra verbosity (former -v)\n  -c file: specify configuration file\n  -t file: check the configuration file syntax and exit\n  -T file: check the configuration file doing hooks load and extra checks and exit\n  -p number: specify non-standard server port number 1-65535 (useful for testing only)\n  -P number: specify non-standard client port number 1-65535 (useful for testing only)', code: 1 };
  const f = a[k + 1] || ''; const p = abs(S, f); const d = D(S);
  const t = readFile(S, p);
  if (t == null || !canRead(S, p)) return { err: `Syntax check failed with: Unable to open file ${f}`, code: 1 };
  const r = N.keaCheck(t, f, d.files); N.ev(S.L, 'kea-t', { d: d.name, ok: !r.err });
  if (r.err) return { err: `Syntax check failed with: ${r.err}`, code: 1 };
  const T = N.keaTs(S.L, d);
  return { out: [`${T} INFO  [kea-dhcp4.hosts/${d.pid}.140245829887872] HOSTS_BACKENDS_REGISTERED the following host backend types are available: mysql postgresql`, `${T} INFO  [kea-dhcp4.dhcpsrv/${d.pid}.140245829887872] DHCPSRV_CFGMGR_SOCKET_TYPE_DEFAULT "dhcp-socket-type" not specified , using default socket type raw`, ...r.cfg.subs.map(s => `${T} INFO  [kea-dhcp4.dhcpsrv/${d.pid}.140245829887872] DHCPSRV_CFGMGR_NEW_SUBNET4 a new subnet has been added to configuration: ${s.net} with params: valid-lifetime=${s.valid != null ? s.valid : r.cfg.valid}`), ...(r.cfg.ha ? [`${T} INFO  [kea-dhcp4.hooks/${d.pid}.140245829887872] HOOKS_LIBRARY_LOADED hooks library /usr/lib/x86_64-linux-gnu/kea/hooks/libdhcp_ha.so successfully loaded`] : [])].join('\n') };
}, isDhcp);
function keaCmd(S, json) {
  const L = S.L, d = D(S); let j; try { j = JSON.parse(json); } catch (e) { return { result: 1, text: 'invalid first character ' + (String(json).trim()[0] || '') }; }
  const c = j.command; N.ev(L, 'kea-cmd', { d: d.name, cmd: c });
  const hs = N.haState(L, d);
  if (c === 'list-commands') return { arguments: ['build-report', 'config-get', 'config-reload', 'config-test', 'config-write', 'list-commands', 'shutdown', 'status-get', 'version-get', ...(d.kea.leaseCmds ? ['lease4-add', 'lease4-del', 'lease4-get', 'lease4-get-all', 'lease4-wipe'] : []), ...(d.kea.ha ? ['ha-continue', 'ha-heartbeat', 'ha-maintenance-start', 'ha-sync', 'status-get'] : [])], result: 0 };
  if (c === 'version-get') return { arguments: { extended: '2.6.3 (stable)' }, result: 0, text: '2.6.3' };
  if (c === 'status-get') { const a = { pid: d.svc['kea-dhcp4-server'].pid, uptime: Math.round(L.t - d.svc['kea-dhcp4-server'].since), reload: Math.round(L.t - d.svc['kea-dhcp4-server'].since), 'multi-threading-enabled': true, 'thread-pool-size': 4, 'packet-queue-size': 64, sockets: { status: 'ready' } }; if (hs) { const me = d.kea.ha.peers.find(p => p.name === d.kea.ha.me); a['high-availability'] = [{ 'ha-mode': d.kea.ha.mode, 'ha-servers': { local: { role: me.role, scopes: hs.state === 'hot-standby' && me.role === 'primary' || hs.state === 'partner-down' ? [d.kea.ha.me] : [], 'server-name': d.kea.ha.me, state: hs.state }, remote: hs.partner ? { age: 4, 'in-touch': hs.state !== 'partner-down', 'last-scopes': [], 'last-state': hs.state === 'partner-down' ? '' : hs.state, role: hs.partner.role, 'server-name': hs.partner.name, 'communication-interrupted': hs.state === 'partner-down' } : undefined } }]; } return { arguments: a, result: 0 }; }
  if (c === 'config-reload' || c === 'config-test') { const r = N.keaCheck(d.files['/etc/kea/kea-dhcp4.conf'], '/etc/kea/kea-dhcp4.conf', d.files); if (r.err) return { result: 1, text: `${c === 'config-reload' ? 'Config reload failed: ' : ''}${r.err}` }; if (c === 'config-test') return { result: 0, text: 'Configuration seems sane. Control-socket, hook-libraries, and D2 configuration were sanity checked, but not applied.' }; d.kea = r.cfg; N.jr(L, d, 'kea-dhcp4-server', 'INFO  COMMAND_RECEIVED Received command \'config-reload\'', 'kea-dhcp4'); N.jr(L, d, 'kea-dhcp4-server', `INFO  DHCP4_CONFIG_COMPLETE DHCPv4 server has completed configuration: added IPv4 subnets: ${r.cfg.subs.length}; DDNS: disabled`, 'kea-dhcp4'); return { result: 0, text: 'Configuration successful.' }; }
  if (c === 'config-get') return { arguments: { Dhcp4: { 'subnet4': d.kea.subs.map(s => ({ id: s.id, subnet: s.net, pools: s.pools.map(([x, y]) => ({ pool: `${f4(x)}-${f4(y)}` })) })), 'valid-lifetime': d.kea.valid } }, result: 0 };
  if (c === 'ha-heartbeat') { if (!d.kea.ha) return { result: 2, text: "'ha-heartbeat' command not supported." }; return { arguments: { 'date-time': N.dateStr(L, d).replace(/^(\w+) (\w+) (\d+) ([\d:]+) CET (\d+)$/, (m, w, mo, dd, t, y) => `${w}, ${dd} ${mo} ${y} ${String(+t.slice(0, 2) - 1).padStart(2, '0')}${t.slice(2)} GMT`), scopes: hs.state === 'partner-down' || hs.role === 'primary' && hs.state === 'hot-standby' ? [d.kea.ha.me] : [], state: hs.state, 'unsent-update-count': 0 }, result: 0, text: 'HA peer status returned.' }; }
  if (c === 'lease4-get-all') { if (!d.kea.leaseCmds) return { result: 2, text: "'lease4-get-all' command not supported." }; const now = Math.floor(N.ms(L, d) / 1000); const ls = d.leases.filter(l => l.exp > L.t); return { arguments: { leases: ls.map(l => ({ cltt: now - Math.round(l.valid - (l.exp - L.t)), 'fqdn-fwd': false, 'fqdn-rev': false, hostname: l.host, 'hw-address': l.mac, 'ip-address': l.ip, state: 0, 'subnet-id': l.sid, 'valid-lft': l.valid })) }, result: ls.length ? 0 : 3, text: `${ls.length} IPv4 lease(s) found.` }; }
  if (c === 'lease4-wipe') return { result: 1, text: 'lease4-wipe is deprecated: use lease4-del on each lease instead.' };
  return { result: 2, text: `'${c}' command not supported.` };
}
CMDS.socat = (S, a, stdin) => {
  const L = S.L, d = D(S); const u = a.find(x => /^UNIX(-CONNECT|-CLIENT)?:/.test(x)); if (!u) return { err: `${N.jts(L, d).replace(/^(\w+) (\d+)/, '2026/12/16')} socat[${4000 + L.seq}] E exactly 2 addresses required (there are ${a.length}); use option "-h" for help`, code: 1 };
  const path = u.split(':').slice(1).join(':');
  const pre = `2026/12/16 ${N.hms(L, d)} socat[${4000 + L.seq % 900}] E`;
  if (!isDhcp(d) || !N.svcOn(d, 'kea-dhcp4-server') || !d.kea || d.kea.sock !== path) return { err: `${pre} connect(5, AF=1 "${path}", ${path.length + 2}): No such file or directory`, code: 1 };
  if (!S.root) return { err: `${pre} connect(5, AF=1 "${path}", ${path.length + 2}): Permission denied`, code: 1 };
  if (!stdin || !stdin.trim()) return { out: '' };
  return { out: JSON.stringify(keaCmd(S, stdin)) };
};

// ================================================================ temps : chronyc, timedatectl, Kerberos
const sOff = v => { const a = Math.abs(v); const s = v < 0 ? '-' : '+'; return a < 1e-3 ? `${s}${Math.round(a * 1e6)}us` : a < 1 ? `${s}${Math.round(a * 1e3)}ms` : `${s}${Math.round(a)}s`; };
function chronySources(S, verbose) {
  const d = D(S), n = d.ntp; const o = [];
  if (verbose) o.push('  .-- Source mode  \'^\' = server, \'=\' = peer, \'#\' = local clock.', ' / .- Source state \'*\' = current best, \'+\' = combined, \'-\' = not combined,', '| /             \'x\' = may be in error, \'~\' = too variable, \'?\' = unusable.', '||                                                 .- xxxx [ yyyy ] +/- zzzz', '||      Reachability register (octal) -.           |  xxxx = adjusted offset,', '||      Log2(Polling interval) --.      |          |  yyyy = measured offset,', '||                                \\     |          |  zzzz = estimated error.', '||                                 |    |           \\');
  o.push('MS Name/IP address         Stratum Poll Reach LastRx Last sample               ', '===============================================================================');
  for (const [i, s] of (n ? n.srcs : []).entries()) {
    if (!s.ip) continue;
    const st = !s.ok ? '?' : i === n.best ? '*' : '+';
    const err = (d.off || 0) - (s.soff || 0);
    const sample = s.ok ? `${sOff(-err * 0.3 + 0.000128 * (i + 1)).padStart(7)}[${sOff(-err * 0.3 + 0.000201 * (i + 1)).padStart(7)}] +/- ${(11 + i * 2) + 'ms'}`.padStart(5) : '    +0ns[   +0ns] +/-    0ns';
    const rx = s.ok ? Math.min(17 + i * 5, Math.max(1, Math.round(S.L.t - ((d.chr && d.chr.t0) || 0)) - i)) : 0;
    o.push(`^${st} ${s.name.padEnd(27)}${String(s.ok ? s.st : 0).padStart(2)}   6   ${(s.ok ? (s.reach || 255).toString(8) : '0').padStart(3)}   ${s.ok ? String(rx).padStart(4) : '   -'}  ${sample}`);
  }
  return o.join('\n');
}
function hexIp(ip) { return ip ? ip.split('.').map(x => (+x).toString(16).padStart(2, '0')).join('').toUpperCase() : '00000000'; }
CMDS.chronyc = (S, a) => {
  const L = S.L, d = D(S); const args = a.filter(x => !/^-/.test(x)); const sub = (args[0] || 'tracking').toLowerCase();
  if (!N.svcOn(d, 'chrony') || !d.chr) return { err: '506 Cannot talk to daemon', code: 1 };
  N.ev(L, 'chronyc', { d: d.name, sub });
  const n = d.ntp;
  if (sub === 'sources') return { out: chronySources(S, a.includes('-v')) };
  if (sub === 'sourcestats') return { out: 'Name/IP Address            NP  NR  Span  Frequency  Freq Skew  Offset  Std Dev\n==============================================================================\n' + n.srcs.filter(s => s.ip).map((s, i) => `${s.name.padEnd(27)}${s.ok ? ' 12   7   710     -0.012      0.041   +128us    42us' : '  0   0     0     +0.000   2000.000     +0ns  4000ms'}`).join('\n') };
  if (sub === 'tracking') {
    const b = n.best >= 0 ? n.srcs[n.best] : null; const err = b ? (d.off || 0) - (b.soff || 0) : 0;
    if (!b) return { out: 'Reference ID    : 00000000 ()\nStratum         : 0\nRef time (UTC)  : Thu Jan 01 00:00:00 1970\nSystem time     : 0.000000000 seconds fast of NTP time\nLast offset     : +0.000000000 seconds\nRMS offset      : 0.000000000 seconds\nFrequency       : 12.214 ppm slow\nResidual freq   : +0.000 ppm\nSkew            : 0.000 ppm\nRoot delay      : 1.000000000 seconds\nRoot dispersion : 1.000000000 seconds\nUpdate interval : 0.0 seconds\nLeap status     : Not synchronised' };
    return { out: `Reference ID    : ${hexIp(b.ip)} (${b.name})\nStratum         : ${n.st}\nRef time (UTC)  : ${N.dateStr(L, d).replace(/ CET /, ' ').replace(/(\d\d):(\d\d:\d\d)/, (m, h, r) => `${String(+h - 1).padStart(2, '0')}:${r}`)}\nSystem time     : ${Math.abs(err).toFixed(9)} seconds ${err >= 0 ? 'fast' : 'slow'} of NTP time\nLast offset     : ${err >= 0 ? '+' : '-'}${Math.abs(err * 0.12 + 0.000031).toFixed(9)} seconds\nRMS offset      : 0.000065120 seconds\nFrequency       : 12.214 ppm slow\nResidual freq   : +0.002 ppm\nSkew            : 0.041 ppm\nRoot delay      : 0.001532901 seconds\nRoot dispersion : 0.000412765 seconds\nUpdate interval : 64.4 seconds\nLeap status     : Normal` };
  }
  if (sub === 'makestep') { if (!S.root) return { err: '501 Not authorised', code: 1 }; const b = n.best >= 0 ? n.srcs[n.best] : null; if (b) { const e = (d.off || 0) - (b.soff || 0); if (Math.abs(e) > 0.001) { N.jr(L, d, 'chrony', `System clock wrong by ${(-e).toFixed(6)} seconds, adjustment started`, 'chronyd'); d.off = (b.soff || 0) + 0.000187; N.jr(L, d, 'chrony', `System clock was stepped by ${(-e).toFixed(6)} seconds`, 'chronyd'); N.ev(L, 'ntp-step', { d: d.name }); } } return { out: '200 OK' }; }
  if (sub === 'reload' && lc(args[1] || '') === 'sources') { if (!S.root) return { err: '501 Not authorised', code: 1 }; const r = N.chronyCheck(d.files); if (r.err) { N.jr(L, d, 'chrony', r.err, 'chronyd'); return { out: '200 OK' }; } d.chr.cfg.srcs = r.cfg.srcs; return { out: '200 OK' }; }
  if (sub === 'clients') {
    if (!S.root) return { err: '501 Not authorised', code: 1 };
    const cl = [];
    for (const x of Object.values(L.D)) { if (x === d) continue; if (x.kind === 'linux' && x.ntp && x.ntp.srcs.some(s => s.ip === d.ip && s.ok)) cl.push(N.hostIp(x)); if (x.kind === 'ios' && (x.ntpAssoc || []).some(s => s.ip === d.ip && s.st < 16)) cl.push({ 'rt-siege': '10.10.20.1', 'rt-stade': '10.10.255.1', 'sw-acces01': '10.10.10.2' }[x.name]); if (x.kind === 'win' && x.w32.refIp === d.ip) cl.push(x.ip); }
    return { out: 'Hostname                      NTP   Drop Int IntL Last     Cmd   Drop Int  Last\n===============================================================================\n' + cl.map((c, i) => `${c.padEnd(28)}${String(12 + i * 3).padStart(5)}      0   6   -    ${String(23 + i * 7).padStart(2)}       0      0   -     -`).join('\n') };
  }
  if (sub === 'activity') { const on = n.srcs.filter(s => s.ok).length, off = n.srcs.filter(s => s.ip && !s.ok).length; return { out: `200 OK\n${on} sources online\n${off} sources offline\n0 sources doing burst (return to online)\n0 sources doing burst (return to offline)\n${n.srcs.filter(s => !s.ip).length} sources with unknown address` }; }
  if (sub === 'serverstats') return { out: `NTP packets received       : ${1200 + L.seq}\nNTP packets dropped        : 0\nCommand packets received   : ${30 + L.seq % 40}\nCommand packets dropped    : 0\nClient log records dropped : 0` };
  return { err: `Unrecognized command`, code: 1 };
};
CMDS.timedatectl = (S, a) => {
  const L = S.L, d = D(S); const sub = a.filter(x => !/^-/.test(x))[0] || 'status';
  if (sub === 'set-ntp') return S.root ? { out: '' } : { err: 'Failed to set ntp: Interactive authentication required.', code: 1 };
  if (sub === 'timesync-status' || sub === 'show-timesync') return { err: 'Failed to query server: Could not activate remote peer \'org.freedesktop.timesync1\': activation request failed: unknown unit.', code: 1 };
  if (sub !== 'status') return { err: `Unknown command verb '${sub}'.`, code: 1 };
  const loc = N.dateStr(L, d).replace(/^(\w+) (\w+) (\d+) ([\d:]+) CET (\d+)$/, (m, w, mo, dd, t, y) => `${w} ${y}-12-${dd} ${t}`);
  const utc = loc.replace(/ (\d\d):/, (m, h) => ` ${String(+h - 1).padStart(2, '0')}:`);
  const sync = !!(d.ntp && d.ntp.best >= 0 && Math.abs((d.off || 0) - ((d.ntp.srcs[d.ntp.best] || {}).soff || 0)) < 1);
  N.ev(L, 'timedatectl', { d: d.name, sync });
  return { out: `               Local time: ${loc} CET\n           Universal time: ${utc} UTC\n                 RTC time: ${utc.replace(/^\w+ /, '').replace(/^/, utc.slice(0, 4))}\n                Time zone: Europe/Paris (CET, +0100)\nSystem clock synchronized: ${sync ? 'yes' : 'no'}\n              NTP service: ${N.svcOn(d, 'chrony') ? 'active' : 'inactive'}\n          RTC in local TZ: no`.replace(/RTC time: (\w+) /, 'RTC time: $1 ') };
};
CMDS.kinit = only((S, a) => {
  const L = S.L, d = D(S); const pr = a.filter(x => !/^-/.test(x))[0] || 'quentin'; const princ = pr.includes('@') ? pr : pr + '@AURORA.LOCAL';
  if (!/@AURORA\.LOCAL$/.test(princ)) return { err: `kinit: Cannot find KDC for realm "${princ.split('@')[1]}" while getting initial credentials`, code: 1 };
  S.ask = pw => {
    const kdc = N.nss(L, d, 'srv-ad01.aurora.local');
    const ad = L.D['SRV-AD01'];
    if (!kdc.ip || !ad) { N.ev(L, 'kinit', { d: d.name, ok: false, why: 'kdc' }); return { err: 'kinit: Cannot find KDC for realm "AURORA.LOCAL" while getting initial credentials' }; }
    if (pw !== 'Aurora-Lab-2026') { N.ev(L, 'kinit', { d: d.name, ok: false, why: 'pw' }); return { err: 'kinit: Password incorrect while getting initial credentials' }; }
    const skew = Math.abs((d.off || 0) - (ad.off || 0));
    if (skew > 300) { N.ev(L, 'kinit', { d: d.name, ok: false, why: 'skew', skew }); return { err: 'kinit: Clock skew too great while getting initial credentials' }; }
    d.krb = { princ, t: L.t + (ad.off || 0) }; N.ev(L, 'kinit', { d: d.name, ok: true, skew });
    return { out: '' };
  };
  return { out: '', ask: `Password for ${princ}: `, secret: true };
}, isPoste);
CMDS.klist = only((S) => {
  const L = S.L, d = D(S); if (!d.krb) return { err: 'klist: No credentials cache found (filename: /tmp/krb5cc_1000)', code: 1 };
  const t0 = N.BASE + d.krb.t * 1000; const f = N.usDate; N.ev(L, 'klist', { d: d.name });
  return { out: `Ticket cache: FILE:/tmp/krb5cc_1000\nDefault principal: ${d.krb.princ}\n\nValid starting       Expires              Service principal\n${f(t0)}  ${f(t0 + 36000000)}  krbtgt/AURORA.LOCAL@AURORA.LOCAL\n\trenew until ${f(t0 + 86400000)}` };
}, isPoste);
CMDS.kdestroy = only(S => { D(S).krb = null; return { out: '' }; }, isPoste);

// ================================================================ nmap (découverte DHCP)
CMDS.nmap = (S, a) => {
  const L = S.L, d = D(S);
  if (!a.includes('broadcast-dhcp-discover') && !a.some(x => /broadcast-dhcp-discover/.test(x))) return { err: '(simulateur) seul le script de découverte DHCP est disponible : sudo nmap --script broadcast-dhcp-discover -e ens18', code: 1 };
  if (!S.root) return { err: 'You requested a scan type which requires root privileges.\nQUITTING!', code: 1 };
  if (d.role !== 'poste') return { out: `Starting Nmap 7.95 ( https://nmap.org ) at 2026-12-16 ${N.hms(L, d).slice(0, 5)} CET\nWARNING: No targets were specified, so 0 hosts scanned.\nNmap done: 0 IP addresses (0 hosts up) scanned in 10.21 seconds` };
  const offers = N.dhcpRun(L, { id: d.name, mac: 'de:ad:c0:de:ca:fe', seg: d.seg, host: 'nmap', port: N.HW[d.name].port }, false, true);
  N.ev(L, 'nmap-dhcp', { d: d.name, n: offers.length, rogue: offers.some(o => o.by === 'rogue') });
  const lt = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h >= 24 ? `${Math.floor(h / 24)}d${String(h % 24).padStart(2, '0')}h${String(m).padStart(2, '0')}m${'00'}s` : `${h}h${String(m).padStart(2, '0')}m00s`; };
  const o = [`Starting Nmap 7.95 ( https://nmap.org ) at 2026-12-16 ${N.hms(L, d).slice(0, 5)} CET`, 'Pre-scan script results:', '| broadcast-dhcp-discover: '];
  offers.forEach((x, i) => { o.push(`|   Response ${i + 1} of ${offers.length}: `, '|     Interface: ens18', `|     IP Offered: ${x.ip}`, '|     DHCP Message Type: DHCPOFFER', `|     Server Identifier: ${x.srv}`, `|     IP Address Lease Time: ${lt(x.valid)}`, `|     Subnet Mask: ${x.mask}`, `|     Router: ${x.gw}`, `|     Domain Name Server: ${x.dns.join(', ')}`); if (x.dom) o.push(`|     Domain Name: ${x.dom}`); if (x.ntp && x.ntp.length) o.push(`|     NTP Servers: ${x.ntp.join(', ')}`); });
  if (!offers.length) o.splice(1, 2);
  if (offers.length) o[o.length - 1] = o[o.length - 1].replace(/^\|/, '|_');
  o.push('WARNING: No targets were specified, so 0 hosts scanned.', 'Nmap done: 0 IP addresses (0 hosts up) scanned in 10.27 seconds');
  return { out: o.join('\n') };
};

// ================================================================ Windows PowerShell 5.1 (SRV-AD01, SRV-AD02)
function psSplit(line) { // découpe le tube en respectant guillemets, accolades et parenthèses
  const segs = []; let cur = '', q = null, depth = 0;
  for (const c of line) {
    if (q) { cur += c; if (c === q) q = null; continue; }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    if (c === '{' || c === '(') depth++; if (c === '}' || c === ')') depth--;
    if (c === '|' && depth === 0) { segs.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  if (q) return { err: 'The string is missing the terminator: ' + q + '.' };
  segs.push(cur.trim()); return { segs };
}
function psTok(s) {
  const out = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === ',') { out.push({ op: ',' }); i++; continue; }
    if (c === "'" || c === '"') { const j = s.indexOf(c, i + 1); out.push({ v: s.slice(i + 1, j < 0 ? s.length : j), q: true }); i = j < 0 ? s.length : j + 1; continue; }
    if (c === '{') { let dep = 0, j = i; for (; j < s.length; j++) { if (s[j] === '{') dep++; else if (s[j] === '}' && --dep === 0) break; } out.push({ v: s.slice(i + 1, j), blk: true }); i = j + 1; continue; }
    if (c === '(') { let dep = 0, j = i; for (; j < s.length; j++) { if (s[j] === '(') dep++; else if (s[j] === ')' && --dep === 0) break; } out.push({ v: s.slice(i + 1, j), par: true }); i = j + 1; continue; }
    let j = i; let w = '';
    while (j < s.length && !/[\s,]/.test(s[j])) { if (s[j] === '"' || s[j] === "'") { const k = s.indexOf(s[j], j + 1); w += s.slice(j + 1, k < 0 ? s.length : k); j = k < 0 ? s.length : k + 1; continue; } w += s[j++]; }
    out.push({ v: w }); i = j;
  }
  const m = []; // fusion des listes a,b,c
  for (let k = 0; k < out.length; k++) { const t = out[k]; if (t.op === ',' && m.length && out[k + 1] && !out[k + 1].op) { const prev = m[m.length - 1]; const nx = out[++k]; prev.arr = (prev.arr || [prev.v]).concat([nx.v]); continue; } if (!t.op) m.push(t); }
  return m;
}
const psVal = t => { if (!t) return null; if (t.arr) return t.arr; if (!t.q && /^\$true$/i.test(t.v)) return true; if (!t.q && /^\$false$/i.test(t.v)) return false; return t.v; };
const arr = v => v == null ? [] : Array.isArray(v) ? v : String(v).split(',').map(x => x.trim()).filter(Boolean);
function tsParse(v) { if (v == null) return null; const s = String(v); let m = s.match(/^(?:(\d+)\.)?(\d{1,2}):(\d{2}):(\d{2})$/); if (m) return (+(m[1] || 0)) * 86400 + (+m[2]) * 3600 + (+m[3]) * 60 + (+m[4]); m = s.match(/^New-TimeSpan\s+-(Days|Hours|Minutes)\s+(\d+)$/i); if (m) return +m[2] * { days: 86400, hours: 3600, minutes: 60 }[lc(m[1])]; if (/^\d+$/.test(s)) return +s * 86400; return null; }
function tsFmt(sec) { const dd = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), mi = Math.floor(sec % 3600 / 60), s = sec % 60; return `${dd ? dd + '.' : ''}${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}:${String(s).padStart(2, '0')}`; }
const COMMON = ['ComputerName', 'ErrorAction', 'WhatIf', 'Confirm', 'Verbose', 'CimSession', 'ThrottleLimit', 'AsJob'];
function bind(cmd, toks, spec) {
  const P = {}, pos = []; const all = spec.p.concat(spec.s || [], COMMON);
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k];
    if (!t.q && !t.arr && /^-[A-Za-z]/.test(t.v)) {
      let [nm, inl] = t.v.slice(1).split(/:(.*)/);
      const hits = all.filter(x => lc(x).startsWith(lc(nm))); const exact = all.find(x => lc(x) === lc(nm));
      const name = exact || (hits.length === 1 ? hits[0] : null);
      if (!name) return { err: hits.length > 1 ? { msg: `Parameter cannot be processed because the parameter name '${nm}' is ambiguous. Possible matches include: ${hits.map(h => '-' + h).join(' ')}.`, cat: `InvalidArgument: (:) [${cmd}], ParameterBindingException`, id: `AmbiguousParameter,${cmd}` } : { msg: `A parameter cannot be found that matches parameter name '${nm}'.`, cat: `InvalidArgument: (:) [${cmd}], ParameterBindingException`, id: `NamedParameterNotFound,${cmd}` } };
      if ((spec.s || []).includes(name) || ['WhatIf', 'Confirm', 'Verbose', 'AsJob'].includes(name)) { P[name] = inl != null ? !/^\$false$/i.test(inl) : true; continue; }
      if (inl != null && inl !== '') { P[name] = inl; continue; }
      const nx = toks[k + 1]; if (!nx) return { err: { msg: `Missing an argument for parameter '${name}'. Specify a parameter of type '${spec.types && spec.types[name] || 'System.String'}' and try again.`, cat: `InvalidArgument: (:) [${cmd}], ParameterBindingException`, id: `MissingArgument,${cmd}` } };
      P[name] = psVal(nx); k++; continue;
    }
    pos.push(psVal(t));
  }
  (spec.pos || []).forEach((n, i) => { if (P[n] == null && pos[i] != null) P[n] = pos[i]; });
  if (pos.length > (spec.pos || []).length) return { err: { msg: `A positional parameter cannot be found that accepts argument '${pos[(spec.pos || []).length]}'.`, cat: `InvalidArgument: (:) [${cmd}], ParameterBindingException`, id: `PositionalParameterNotFound,${cmd}` } };
  for (const r of spec.req || []) if (P[r] == null) return { err: { msg: `Cannot process command because of one or more missing mandatory parameters: ${r}.`, cat: `InvalidArgument: (:) [${cmd}], ParameterBindingException`, id: `MissingMandatoryParameter,${cmd}` } };
  return { P };
}
function psErr(line, cmd, msg, cat, id) {
  const l = line.length > 75 ? line.slice(0, 71) + ' ...' : line;
  return `${cmd} : ${msg}\nAt line:1 char:1\n+ ${l}\n+ ${'~'.repeat(Math.min(l.length, 75))}\n    + CategoryInfo          : ${cat}\n    + FullyQualifiedErrorId : ${id}\n `;
}
const cim = (cmd, kind, what) => `${kind}: (${what}:root/Microsoft/...${cmd.replace(/^(Add|Get|Set|Remove)-/, '')}) [${cmd}], CimException`;
// ---------------------------------------------------------------- formatage des objets
const VIEWS = {
  DnsZone: { t: ['ZoneName', 'ZoneType', 'IsAutoCreated', 'IsDsIntegrated', 'IsReverseLookupZone', 'IsSigned'] },
  DnsRec: { t: ['HostName', 'RecordType', 'Type', 'Timestamp', 'TimeToLive', 'RecordData'] },
  DnsFwd: { l: ['UseRootHint', 'Timeout(s)', 'EnableReordering', 'IPAddress', 'ReorderedIPAddress'] },
  DnsScav: { l: ['NoRefreshInterval', 'RefreshInterval', 'ScavengingInterval', 'ScavengingState', 'LastScavengeTime'] },
  ZoneAging: { l: ['ZoneName', 'AgingEnabled', 'AvailForScavengeTime', 'RefreshInterval', 'NoRefreshInterval', 'ScavengeServers'] },
  Scope: { t: ['ScopeId', 'SubnetMask', 'Name', 'State', 'StartRange', 'EndRange', 'LeaseDuration'] },
  Opt: { t: ['OptionId', 'Name', 'Type', 'Value', 'VendorClass', 'UserClass', 'PolicyName'] },
  Resv: { t: ['IPAddress', 'ScopeId', 'ClientId', 'Name', 'Type', 'Description'] },
  Lease: { t: ['IPAddress', 'ScopeId', 'ClientId', 'HostName', 'AddressState', 'LeaseExpiryTime'] },
  Stats: { t: ['ScopeId', 'Free', 'InUse', 'PercentageInUse', 'Reserved', 'Pending', 'SuperscopeName'] },
  InDC: { t: ['IPAddress', 'DnsName'] },
  Fo: { l: ['Name', 'PartnerServer', 'Mode', 'LoadBalancePercent', 'ServerRole', 'ReservePercent', 'MaxClientLeadTime', 'StateSwitchInterval', 'State', 'ScopeId', 'AutoStateTransition', 'EnableAuth'] },
  ResA: { t: ['Name', 'Type', 'TTL', 'Section', 'IPAddress'] },
  ResC: { t: ['Name', 'Type', 'TTL', 'Section', 'NameHost'] },
  ResO: { t: ['Name', 'Type', 'TTL', 'Section', 'Strings'] },
  Svc: { t: ['Status', 'Name', 'DisplayName'] },
  Prop: { l: null },
};
const show = v => v == null ? '' : Array.isArray(v) ? `{${v.join(', ')}}` : v === true ? 'True' : v === false ? 'False' : String(v);
function fmtTable(objs, cols) {
  const w = cols.map(c => Math.max(c.length, ...objs.map(o => show(o[c]).length)));
  const line = r => r.map((v, i) => i === r.length - 1 ? v : v.padEnd(w[i])).join(' ').replace(/\s+$/, '');
  return '\n' + [line(cols), line(cols.map((c, i) => '-'.repeat(c.length))), ...objs.map(o => line(cols.map(c => show(o[c]))))].join('\n') + '\n';
}
function fmtList(objs, cols) {
  return '\n' + objs.map(o => { const cs = cols || Object.keys(o).filter(k => k !== '__t'); const w = Math.max(...cs.map(c => c.length)); return cs.map(c => `${c.padEnd(w)} : ${show(o[c])}`).join('\n'); }).join('\n\n') + '\n';
}
function render(objs) {
  if (!objs.length) return '';
  const groups = []; for (const o of objs) { const g = groups[groups.length - 1]; if (g && g.t === o.__t) g.o.push(o); else groups.push({ t: o.__t, o: [o] }); }
  return groups.map(g => { const v = VIEWS[g.t] || {}; if (v.t) return fmtTable(g.o, v.t); return fmtList(g.o, v.l); }).join('');
}
// ---------------------------------------------------------------- DNS Windows
const W = S => D(S);
function zoneObj(z) { return { __t: 'DnsZone', ZoneName: z.name, ZoneType: z.type, IsAutoCreated: z.auto, IsDsIntegrated: z.ds, IsReverseLookupZone: z.rev, IsSigned: false }; }
const RTNUM = { A: 1, NS: 2, CNAME: 5, SOA: 6, PTR: 12, MX: 15, TXT: 16, AAAA: 28, SRV: 33 };
function recObj(z, r) { return { __t: 'DnsRec', HostName: r.name, RecordType: r.type, Type: RTNUM[r.type] || 0, Timestamp: r.ts ? N.frDate(r.ts).replace(/:\d\d$/, ':00').replace(/ (\d\d):\d\d:00$/, ' $1:00:00') : '0' /* enregistrement statique */, TimeToLive: tsFmt(r.ttl), RecordData: r.type === 'SOA' ? r.data : r.data, __z: z.name, __r: r }; }
function findZone(d, n) { return Object.values(d.dns.zones).find(z => lc(z.name) === lc(n || '')); }
const zErr = (cmd, line, n, d) => ({ err: psErr(line, cmd, `The zone ${n} was not found on server ${d.name}.`, cim(cmd, 'ObjectNotFound', n), `WIN32 9601,${cmd}`) });
const PS = {};
function psCmd(name, spec, f) { PS[lc(name)] = { name, spec, f }; }
psCmd('Get-DnsServerZone', { p: ['Name'], pos: ['Name'] }, (S, P, line) => { const d = W(S); if (P.Name) { const z = findZone(d, P.Name); return z ? { objs: [zoneObj(z)] } : zErr('Get-DnsServerZone', line, P.Name, d); } return { objs: Object.values(d.dns.zones).sort((a, b) => lc(a.name) < lc(b.name) ? -1 : 1).map(zoneObj) }; });
psCmd('Add-DnsServerPrimaryZone', { p: ['Name', 'NetworkId', 'ReplicationScope', 'ZoneFile', 'DynamicUpdate'], s: ['PassThru'], pos: ['Name'] }, (S, P, line) => {
  const d = W(S), cmd = 'Add-DnsServerPrimaryZone';
  if (!P.ReplicationScope && !P.ZoneFile) return { err: psErr(line, cmd, 'Parameter set cannot be resolved using the specified named parameters.', `InvalidArgument: (:) [${cmd}], ParameterBindingException`, `AmbiguousParameterSet,${cmd}`) };
  let name = P.Name; if (P.NetworkId) { const c = N.cidr(P.NetworkId); if (!c || c.l % 8) return { err: psErr(line, cmd, `The network ID ${P.NetworkId} is not valid.`, cim(cmd, 'InvalidArgument', P.NetworkId), `WIN32 87,${cmd}`) }; name = N.f4(c.n).split('.').slice(0, c.l / 8).reverse().join('.') + '.in-addr.arpa'; }
  if (!name) return { err: psErr(line, cmd, 'Cannot process command because of one or more missing mandatory parameters: Name.', `InvalidArgument: (:) [${cmd}], ParameterBindingException`, `MissingMandatoryParameter,${cmd}`) };
  if (findZone(d, name)) return { err: psErr(line, cmd, `Failed to create zone ${name} on server ${d.name}.`, cim(cmd, 'ResourceExists', name), `WIN32 9609,${cmd}`) };
  const rep = P.ReplicationScope ? (['Forest', 'Domain', 'Legacy'].find(x => lc(x) === lc(P.ReplicationScope)) || 'Domain') : 'None';
  d.dns.zones[name] = { name, type: 'Primary', ds: !!P.ReplicationScope, rep, dyn: P.DynamicUpdate || (P.ReplicationScope ? 'Secure' : 'None'), aging: false, auto: false, rev: /in-addr\.arpa$/.test(name), master: [], recs: [N.rec('@', 'SOA', `[1][srv-ad01.aurora.local.][hostmaster.aurora.local.]`), N.rec('@', 'NS', `${lc(d.name)}.aurora.local.`)] };
  N.ev(S.L, 'win-zone', { d: d.name, zone: name });
  return P.PassThru ? { objs: [zoneObj(d.dns.zones[name])] } : { objs: [] };
});
psCmd('Add-DnsServerConditionalForwarderZone', { p: ['Name', 'MasterServers', 'ReplicationScope', 'ForwarderTimeout', 'UseRecursion'], s: ['PassThru'], pos: ['Name', 'MasterServers'], req: ['Name', 'MasterServers'] }, (S, P, line) => {
  const d = W(S), cmd = 'Add-DnsServerConditionalForwarderZone';
  const ms = arr(P.MasterServers); const bad = ms.find(x => ip4(x) == null);
  if (bad) return { err: psErr(line, cmd, `Cannot process argument transformation on parameter 'MasterServers'. Cannot convert value "${bad}" to type "System.Net.IPAddress[]". Error: "An invalid IP address was specified."`, `InvalidData: (:) [${cmd}], ParameterBindingArgumentTransformationException`, `ParameterArgumentTransformationError,${cmd}`) };
  if (findZone(d, P.Name)) return { err: psErr(line, cmd, `Failed to create conditional forwarder zone ${P.Name} on server ${d.name}.`, cim(cmd, 'ResourceExists', P.Name), `WIN32 9609,${cmd}`) };
  const name = nodot(P.Name);
  d.dns.zones[name] = { name, type: 'Forwarder', ds: !!P.ReplicationScope, rep: P.ReplicationScope || 'None', dyn: 'None', aging: false, auto: false, rev: false, master: ms, recs: [] };
  if (P.ReplicationScope && /forest/i.test(P.ReplicationScope)) for (const o of Object.values(S.L.D)) if (o.kind === 'win' && o !== d) o.dns.zones[name] = JSON.parse(JSON.stringify(d.dns.zones[name]));
  N.ev(S.L, 'win-condfwd', { d: d.name, zone: name });
  return P.PassThru ? { objs: [zoneObj(d.dns.zones[name])] } : { objs: [] };
});
psCmd('Remove-DnsServerZone', { p: ['Name'], s: ['Force', 'PassThru'], pos: ['Name'], req: ['Name'] }, (S, P, line) => {
  const d = W(S); const z = findZone(d, P.Name); if (!z) return zErr('Remove-DnsServerZone', line, P.Name, d);
  const go = () => { delete d.dns.zones[z.name]; return { out: '' }; };
  if (P.Force) return go();
  return { ask: `\nConfirm\nRemoving zone ${z.name} from server ${d.name}. Do you want to continue?\n[Y] Yes  [N] No  [S] Suspend  [?] Help (default is "Y"): `, then: a => /^(y|)$/i.test(a.trim()) ? go() : { out: '' } };
});
psCmd('Get-DnsServerResourceRecord', { p: ['ZoneName', 'Name', 'RRType', 'Node'], s: ['Node'], pos: ['ZoneName'], req: ['ZoneName'] }, (S, P, line) => {
  const d = W(S), cmd = 'Get-DnsServerResourceRecord'; const z = findZone(d, P.ZoneName); if (!z) return zErr(cmd, line, P.ZoneName, d);
  let rs = z.recs; if (P.Name) { const n = lc(nodot(P.Name).replace('.' + lc(z.name), '')); rs = rs.filter(r => lc(r.name) === (n === lc(z.name) ? '@' : n)); if (!rs.length) return { err: psErr(line, cmd, `Failed to get ${P.Name} record in ${z.name} zone on ${d.name} server.`, cim(cmd, 'ObjectNotFound', P.Name), `WIN32 9714,${cmd}`) }; }
  if (P.RRType) rs = rs.filter(r => r.type === String(P.RRType).toUpperCase());
  return { objs: rs.map(r => recObj(z, r)) };
});
function addRec(S, P, line, cmd, type, data) {
  const d = W(S); const z = findZone(d, P.ZoneName); if (!z) return zErr(cmd, line, P.ZoneName, d);
  if (z.type === 'Forwarder') return { err: psErr(line, cmd, `Failed to create resource record ${P.Name} in zone ${z.name} on server ${d.name}.`, cim(cmd, 'InvalidOperation', P.Name), `WIN32 9611,${cmd}`) };
  const n = lc(nodot(P.Name)).replace('.' + lc(z.name), '') || '@';
  if (z.recs.some(r => lc(r.name) === n && r.type === type && r.data === data)) return { err: psErr(line, cmd, `Failed to create resource record ${P.Name} in zone ${z.name} on server ${d.name}.`, cim(cmd, 'ResourceExists', P.Name), `WIN32 9711,${cmd}`) };
  if (type === 'CNAME' && z.recs.some(r => lc(r.name) === n)) return { err: psErr(line, cmd, `Failed to create resource record ${P.Name} in zone ${z.name} on server ${d.name}.`, cim(cmd, 'ResourceExists', P.Name), `WIN32 9709,${cmd}`) };
  const ttl = P.TimeToLive ? tsParse(P.TimeToLive) : 3600;
  const r = N.rec(n, type, data, ttl == null ? 3600 : ttl, P.AgeRecord ? N.BASE + S.L.t * 1000 : 0); z.recs.push(r);
  if (P.CreatePtr && type === 'A') { const o = data.split('.'); const rz = Object.values(d.dns.zones).find(x => x.rev && (o.slice(0, 3).reverse().join('.') + '.in-addr.arpa') === lc(x.name)); if (!rz) return { err: psErr(line, cmd, `Failed to create PTR record. Resource record ${P.Name} in zone ${z.name} on server ${d.name} is created successfully, but corresponding PTR record could not be created.`, cim(cmd, 'ObjectNotFound', P.Name), `WIN32 9715,${cmd}`) }; rz.recs.push(N.rec(o[3], 'PTR', `${n}.${z.name}.`, r.ttl)); }
  N.ev(S.L, 'win-rec', { d: d.name, zone: z.name, name: n, type, data });
  return P.PassThru ? { objs: [recObj(z, r)] } : { objs: [] };
}
psCmd('Add-DnsServerResourceRecordA', { p: ['ZoneName', 'Name', 'IPv4Address', 'TimeToLive'], s: ['CreatePtr', 'AllowUpdateAny', 'AgeRecord', 'PassThru'], pos: ['ZoneName', 'Name', 'IPv4Address'], req: ['ZoneName', 'Name', 'IPv4Address'] }, (S, P, line) => { if (ip4(P.IPv4Address) == null) return { err: psErr(line, 'Add-DnsServerResourceRecordA', `Cannot process argument transformation on parameter 'IPv4Address'. Cannot convert value "${P.IPv4Address}" to type "System.Net.IPAddress[]". Error: "An invalid IP address was specified."`, 'InvalidData: (:) [Add-DnsServerResourceRecordA], ParameterBindingArgumentTransformationException', 'ParameterArgumentTransformationError,Add-DnsServerResourceRecordA') }; return addRec(S, P, line, 'Add-DnsServerResourceRecordA', 'A', P.IPv4Address); });
psCmd('Add-DnsServerResourceRecordCName', { p: ['ZoneName', 'Name', 'HostNameAlias', 'TimeToLive'], s: ['AllowUpdateAny', 'AgeRecord', 'PassThru'], pos: ['ZoneName', 'Name', 'HostNameAlias'], req: ['ZoneName', 'Name', 'HostNameAlias'] }, (S, P, line) => addRec(S, P, line, 'Add-DnsServerResourceRecordCName', 'CNAME', nodot(P.HostNameAlias) + '.'));
psCmd('Add-DnsServerResourceRecordPtr', { p: ['ZoneName', 'Name', 'PtrDomainName', 'TimeToLive'], s: ['AllowUpdateAny', 'AgeRecord', 'PassThru'], pos: ['ZoneName', 'Name', 'PtrDomainName'], req: ['ZoneName', 'Name', 'PtrDomainName'] }, (S, P, line) => addRec(S, P, line, 'Add-DnsServerResourceRecordPtr', 'PTR', nodot(P.PtrDomainName) + '.'));
psCmd('Remove-DnsServerResourceRecord', { p: ['ZoneName', 'Name', 'RRType', 'RecordData', 'InputObject'], s: ['Force', 'PassThru'], pos: ['ZoneName', 'RRType', 'Name', 'RecordData'] }, (S, P, line, input) => {
  const d = W(S), cmd = 'Remove-DnsServerResourceRecord';
  let targets = [];
  if (input && input.length) { for (const o of input) if (o.__t === 'DnsRec') targets.push([findZone(d, o.__z), o.__r]); if (P.ZoneName == null) return { err: psErr(line, cmd, 'Cannot process command because of one or more missing mandatory parameters: ZoneName.', `InvalidArgument: (:) [${cmd}], ParameterBindingException`, `MissingMandatoryParameter,${cmd}`) }; }
  else {
    const z = findZone(d, P.ZoneName); if (!z) return zErr(cmd, line, P.ZoneName, d);
    if (!P.Name || !P.RRType) return { err: psErr(line, cmd, 'Parameter set cannot be resolved using the specified named parameters.', `InvalidArgument: (:) [${cmd}], ParameterBindingException`, `AmbiguousParameterSet,${cmd}`) };
    const n = lc(nodot(P.Name)).replace('.' + lc(z.name), '');
    targets = z.recs.filter(r => lc(r.name) === n && r.type === String(P.RRType).toUpperCase() && (P.RecordData == null || nodot(r.data) === nodot(String(P.RecordData)))).map(r => [z, r]);
    if (!targets.length) return { err: psErr(line, cmd, `Failed to get ${P.Name} record in ${z.name} zone on ${d.name} server.`, cim(cmd, 'ObjectNotFound', P.Name), `WIN32 9714,${cmd}`) };
  }
  const go = () => { for (const [z, r] of targets) { if (!z) continue; const i = z.recs.indexOf(z.recs.find(x => x.name === r.name && x.type === r.type && x.data === r.data)); if (i >= 0) z.recs.splice(i, 1); N.ev(S.L, 'win-rmrec', { d: d.name, zone: z.name, name: r.name, type: r.type, data: r.data }); } return { out: '' }; };
  if (P.Force) return go();
  return { ask: `\nConfirm\nRemoving DNS resource record set by name ${targets[0][1].name} of type ${targets[0][1].type} from zone ${targets[0][0].name} on ${d.name} server. Do you want to continue?\n[Y] Yes  [N] No  [S] Suspend  [?] Help (default is "Y"): `, then: a => /^(y|)$/i.test(a.trim()) ? go() : { out: '' } };
});
const fwdObj = d => ({ __t: 'DnsFwd', UseRootHint: d.dns.root, 'Timeout(s)': 3, EnableReordering: true, IPAddress: d.dns.fwd.slice(), ReorderedIPAddress: d.dns.fwd.slice() });
psCmd('Get-DnsServerForwarder', { p: [] }, S => ({ objs: [fwdObj(W(S))] }));
psCmd('Set-DnsServerForwarder', { p: ['IPAddress', 'UseRootHint', 'Timeout'], s: ['PassThru'], pos: ['IPAddress'] }, (S, P) => { const d = W(S); if (P.IPAddress != null) d.dns.fwd = arr(P.IPAddress); if (P.UseRootHint != null) d.dns.root = !!P.UseRootHint && P.UseRootHint !== 'False'; d.dns.cache = {}; return P.PassThru ? { objs: [fwdObj(d)] } : { objs: [] }; });
psCmd('Add-DnsServerForwarder', { p: ['IPAddress'], s: ['PassThru'], pos: ['IPAddress'], req: ['IPAddress'] }, (S, P) => { const d = W(S); for (const x of arr(P.IPAddress)) if (!d.dns.fwd.includes(x)) d.dns.fwd.push(x); return { objs: P.PassThru ? [fwdObj(d)] : [] }; });
psCmd('Remove-DnsServerForwarder', { p: ['IPAddress'], s: ['Force', 'PassThru'], pos: ['IPAddress'], req: ['IPAddress'] }, (S, P) => { const d = W(S); const x = arr(P.IPAddress); d.dns.fwd = d.dns.fwd.filter(y => !x.includes(y)); return { objs: [] }; });
const scavObj = d => ({ __t: 'DnsScav', NoRefreshInterval: tsFmt(d.dns.scav.norefresh || 604800), RefreshInterval: tsFmt(d.dns.scav.refresh || 604800), ScavengingInterval: d.dns.scav.on ? tsFmt(d.dns.scav.int || 604800) : '00:00:00', ScavengingState: d.dns.scav.on, LastScavengeTime: d.dns.scav.last ? N.frDate(d.dns.scav.last) : '' });
psCmd('Get-DnsServerScavenging', { p: [] }, S => ({ objs: [scavObj(W(S))] }));
psCmd('Set-DnsServerScavenging', { p: ['ScavengingState', 'ScavengingInterval', 'RefreshInterval', 'NoRefreshInterval'], s: ['ApplyOnAllZones', 'PassThru'] }, (S, P) => {
  const d = W(S), sc = d.dns.scav;
  if (P.ScavengingState != null) sc.on = P.ScavengingState === true || /^\$?true$/i.test(String(P.ScavengingState));
  if (P.ScavengingInterval != null) sc.int = tsParse(P.ScavengingInterval); if (P.RefreshInterval != null) sc.refresh = tsParse(P.RefreshInterval); if (P.NoRefreshInterval != null) sc.norefresh = tsParse(P.NoRefreshInterval);
  if (P.ApplyOnAllZones) for (const z of Object.values(d.dns.zones)) if (z.type === 'Primary' && z.ds && !z.rev && !z.auto) { if (!z.aging) z.agingAt = S.L.t; z.aging = true; }
  N.ev(S.L, 'win-scav', { d: d.name, on: sc.on });
  return { objs: P.PassThru ? [scavObj(d)] : [] };
});
const agingObj = z => ({ __t: 'ZoneAging', ZoneName: z.name, AgingEnabled: z.aging, AvailForScavengeTime: z.aging ? N.frDate(N.BASE + ((z.agingAt || 0) + 604800) * 1000) : '', RefreshInterval: '7.00:00:00', NoRefreshInterval: '7.00:00:00', ScavengeServers: '' });
psCmd('Get-DnsServerZoneAging', { p: ['Name'], pos: ['Name'], req: ['Name'] }, (S, P, line) => { const z = findZone(W(S), P.Name); return z ? { objs: [agingObj(z)] } : zErr('Get-DnsServerZoneAging', line, P.Name, W(S)); });
psCmd('Set-DnsServerZoneAging', { p: ['Name', 'Aging', 'RefreshInterval', 'NoRefreshInterval', 'ScavengeServers'], s: ['PassThru'], pos: ['Name'], req: ['Name'] }, (S, P, line) => { const z = findZone(W(S), P.Name); if (!z) return zErr('Set-DnsServerZoneAging', line, P.Name, W(S)); if (P.Aging != null) { const on = P.Aging === true || /^\$?true$/i.test(String(P.Aging)); if (on && !z.aging) z.agingAt = S.L.t; z.aging = on; } N.ev(S.L, 'win-aging', { zone: z.name, on: z.aging }); return { objs: P.PassThru ? [agingObj(z)] : [] }; });
psCmd('Start-DnsServerScavenging', { p: [], s: ['Force'] }, (S, P) => {
  const d = W(S); const go = () => { const lim = N.BASE + S.L.t * 1000 - ((d.dns.scav.norefresh || 604800) + (d.dns.scav.refresh || 604800)) * 1000; let n = 0; for (const z of Object.values(d.dns.zones)) if (z.aging && S.L.t - (z.agingAt || 0) >= (d.dns.scav.refresh || 604800)) { const before = z.recs.length; z.recs = z.recs.filter(r => !(r.ts && r.ts < lim)); n += before - z.recs.length; } d.dns.scav.last = N.BASE + S.L.t * 1000; N.ev(S.L, 'win-scavenged', { d: d.name, n }); return { out: '' }; };
  return P.Force ? go() : { ask: `\nConfirm\nAre you sure you want to perform this action?\nStarting scavenging on server ${d.name}.\n[Y] Yes  [A] Yes to All  [N] No  [L] No to All  [S] Suspend  [?] Help (default is "Y"): `, then: a => /^(y|a|)$/i.test(a.trim()) ? go() : { out: '' } };
});
psCmd('Clear-DnsServerCache', { p: [], s: ['Force'] }, (S, P) => { const d = W(S); const go = () => { d.dns.cache = {}; N.ev(S.L, 'win-flush', { d: d.name }); return { out: '' }; }; return P.Force ? go() : { ask: `\nConfirm\nAre you sure you want to perform this action?\nClearing all resource records from cache on server ${d.name}.\n[Y] Yes  [A] Yes to All  [N] No  [L] No to All  [S] Suspend  [?] Help (default is "Y"): `, then: a => /^(y|a|)$/i.test(a.trim()) ? go() : { out: '' } }; });
psCmd('Clear-DnsClientCache', { p: [] }, S => { W(S).ccache = {}; return { objs: [] }; });
psCmd('Resolve-DnsName', { p: ['Name', 'Server', 'Type'], s: ['DnsOnly', 'NoHostsFile', 'QuickTimeout', 'NoRecursion'], pos: ['Name', 'Type'], req: ['Name'] }, (S, P, line) => {
  const L = S.L, d = W(S), cmd = 'Resolve-DnsName'; const t = String(P.Type || 'A').toUpperCase(); let q = nodot(P.Name);
  if (!q.includes('.')) q += '.aurora.local';
  const srv = P.Server ? (ip4(P.Server) != null ? P.Server : N.nss(L, d, P.Server).ip) : '127.0.0.1';
  const r = N.query(L, d, srv || '0.0.0.0', q, t, { rd: !P.NoRecursion });
  N.ev(L, 'resolve-dnsname', { d: d.name, q, t, rcode: r.rcode, an: (r.an || []).map(x => x.data), srv });
  if (r.err) return { err: psErr(line, cmd, `${P.Name} : This operation returned because the timeout period expired`, `OperationTimeout: (${P.Name}:String) [${cmd}], Win32Exception`, `ERROR_TIMEOUT,Microsoft.DnsClient.Commands.ResolveDnsName`) };
  if (r.rcode === 'NXDOMAIN') return { err: psErr(line, cmd, `${P.Name} : DNS name does not exist`, `ResourceUnavailable: (${P.Name}:String) [${cmd}], Win32Exception`, `DNS_ERROR_RCODE_NAME_ERROR,Microsoft.DnsClient.Commands.ResolveDnsName`) };
  if (r.rcode === 'SERVFAIL' || r.rcode === 'REFUSED') return { err: psErr(line, cmd, `${P.Name} : ${r.rcode === 'SERVFAIL' ? 'DNS server failure' : 'DNS request refused'}`, `OperationTimeout: (${P.Name}:String) [${cmd}], Win32Exception`, `${r.rcode === 'SERVFAIL' ? 'DNS_ERROR_RCODE_SERVER_FAILURE' : 'DNS_ERROR_RCODE_REFUSED'},Microsoft.DnsClient.Commands.ResolveDnsName`) };
  if (!r.an.length) return { objs: [] };
  return { objs: r.an.map(x => x.type === 'A' ? { __t: 'ResA', Name: nodot(x.name), Type: 'A', TTL: x.ttl, Section: 'Answer', IPAddress: x.data } : x.type === 'CNAME' || x.type === 'PTR' || x.type === 'NS' ? { __t: 'ResC', Name: nodot(x.name), Type: x.type, TTL: x.ttl, Section: 'Answer', NameHost: nodot(x.data) } : { __t: 'ResO', Name: nodot(x.name), Type: x.type, TTL: x.ttl, Section: 'Answer', Strings: x.data }) };
});
// ---------------------------------------------------------------- DHCP Windows
const scopeObj = s => ({ __t: 'Scope', ScopeId: s.id, SubnetMask: s.mask, Name: s.name, State: s.state, StartRange: s.start, EndRange: s.end, LeaseDuration: tsFmt(s.lease) });
const findScope = (d, id) => d.dhcp.scopes[String(id || '')];
const sErr = (cmd, line, id, d) => ({ err: psErr(line, cmd, `Failed to get the scope ${id} on DHCP server ${d.name}. The specified DHCP scope does not exist.`, cim(cmd, 'ObjectNotFound', id), `DHCP 20022,${cmd}`) });
const dhcpUnauth = (cmd, line, d) => null;
psCmd('Get-DhcpServerInDC', { p: [] }, S => ({ objs: Object.values(S.L.D).filter(x => x.kind === 'win' && x.dhcp.auth).map(x => ({ __t: 'InDC', IPAddress: x.ip, DnsName: lc(x.name) + '.aurora.local' })) }));
psCmd('Add-DhcpServerInDC', { p: ['DnsName', 'IPAddress'], s: ['PassThru'], pos: ['DnsName', 'IPAddress'] }, (S, P) => { const d = W(S); let t = d; if (P.DnsName) t = Object.values(S.L.D).find(x => x.kind === 'win' && lc(P.DnsName).startsWith(lc(x.name))) || d; t.dhcp.auth = true; N.ev(S.L, 'win-auth', { d: t.name }); return { objs: [] }; });
psCmd('Get-DhcpServerv4Scope', { p: ['ScopeId'], pos: ['ScopeId'] }, (S, P, line) => { const d = W(S); if (P.ScopeId) { const s = findScope(d, P.ScopeId); return s ? { objs: [scopeObj(s)] } : sErr('Get-DhcpServerv4Scope', line, P.ScopeId, d); } return { objs: Object.values(d.dhcp.scopes).map(scopeObj) }; });
psCmd('Add-DhcpServerv4Scope', { p: ['Name', 'StartRange', 'EndRange', 'SubnetMask', 'LeaseDuration', 'State', 'Description', 'Type'], s: ['PassThru'], pos: ['StartRange', 'EndRange', 'SubnetMask', 'Name'], req: ['Name', 'StartRange', 'EndRange', 'SubnetMask'] }, (S, P, line) => {
  const d = W(S), cmd = 'Add-DhcpServerv4Scope'; const a = ip4(P.StartRange), b = ip4(P.EndRange), l = N.m2l(P.SubnetMask);
  if (a == null || b == null || l == null || a > b || ((a & N.mask(l)) >>> 0) !== ((b & N.mask(l)) >>> 0)) return { err: psErr(line, cmd, `Failed to add scope ${P.StartRange} on DHCP server ${d.name}. The specified IP address range is not valid.`, cim(cmd, 'InvalidArgument', P.StartRange), `DHCP 20020,${cmd}`) };
  const id = N.f4((a & N.mask(l)) >>> 0); if (d.dhcp.scopes[id]) return { err: psErr(line, cmd, `Failed to add scope ${id} on DHCP server ${d.name}. The specified subnet already exists on the DHCP server.`, cim(cmd, 'ResourceExists', id), `DHCP 20044,${cmd}`) };
  const lease = P.LeaseDuration ? tsParse(P.LeaseDuration) : 691200;
  d.dhcp.scopes[id] = { id, name: P.Name, mask: P.SubnetMask, start: P.StartRange, end: P.EndRange, lease: lease == null ? 691200 : lease, state: P.State && /inactive/i.test(P.State) ? 'Inactive' : 'Active', opts: {}, res: [], excl: [], desc: P.Description || '' };
  N.ev(S.L, 'win-scope', { d: d.name, id });
  return { objs: P.PassThru ? [scopeObj(d.dhcp.scopes[id])] : [] };
});
psCmd('Set-DhcpServerv4Scope', { p: ['ScopeId', 'State', 'Name', 'LeaseDuration', 'StartRange', 'EndRange', 'Description'], s: ['PassThru'], pos: ['ScopeId'], req: ['ScopeId'] }, (S, P, line) => { const d = W(S); const s = findScope(d, P.ScopeId); if (!s) return sErr('Set-DhcpServerv4Scope', line, P.ScopeId, d); if (P.State) s.state = /inactive/i.test(P.State) ? 'Inactive' : 'Active'; if (P.Name) s.name = P.Name; if (P.LeaseDuration) s.lease = tsParse(P.LeaseDuration) || s.lease; if (P.StartRange) s.start = P.StartRange; if (P.EndRange) s.end = P.EndRange; return { objs: P.PassThru ? [scopeObj(s)] : [] }; });
function syncFo(S, d, s) { for (const f of Object.values(d.dhcp.fo)) if (f.scopes.includes(s.id)) { const P = S.L.D[f.partner]; if (P) P.dhcp.scopes[s.id] = JSON.parse(JSON.stringify(s)); } }
const OPTN = { 3: ['Router', 'IPv4Address'], 6: ['DNS Servers', 'IPv4Address'], 15: ['DNS Domain Name', 'String'], 42: ['NTP Servers', 'IPv4Address'], 51: ['Lease', 'DWord'], 44: ['WINS/NBNS Servers', 'IPv4Address'] };
psCmd('Set-DhcpServerv4OptionValue', { p: ['ScopeId', 'Router', 'DnsServer', 'DnsDomain', 'OptionId', 'Value', 'WinsServer'], s: ['Force', 'PassThru'], pos: ['OptionId', 'Value'] }, (S, P, line) => {
  const L = S.L, d = W(S), cmd = 'Set-DhcpServerv4OptionValue'; let tgt = d.dhcp.sopts;
  if (P.ScopeId) { const s = findScope(d, P.ScopeId); if (!s) return sErr(cmd, line, P.ScopeId, d); tgt = s.opts; }
  if (P.DnsServer != null && !P.Force) { for (const x of arr(P.DnsServer)) { const r = N.query(L, d, x, 'aurora.local', 'SOA', {}); if (r.err) return { err: psErr(line, cmd, `The DNS server ${x} is not a valid DNS server.`, `InvalidArgument: (${x}:String) [${cmd}], Exception`, `InvalidDnsServer,${cmd}`) }; } }
  if (P.Router != null) tgt[3] = arr(P.Router); if (P.DnsServer != null) tgt[6] = arr(P.DnsServer); if (P.DnsDomain != null) tgt[15] = String(P.DnsDomain);
  if (P.OptionId != null) { const id = +P.OptionId; tgt[id] = OPTN[id] && OPTN[id][1] === 'String' ? String(arr(P.Value)[0] || '') : arr(P.Value); }
  N.ev(L, 'win-opt', { d: d.name, scope: P.ScopeId || null });
  return { objs: [] };
});
psCmd('Get-DhcpServerv4OptionValue', { p: ['ScopeId', 'OptionId'], s: ['All'], pos: ['ScopeId'] }, (S, P, line) => { const d = W(S); let o = d.dhcp.sopts; if (P.ScopeId) { const s = findScope(d, P.ScopeId); if (!s) return sErr('Get-DhcpServerv4OptionValue', line, P.ScopeId, d); o = P.All ? Object.assign({}, d.dhcp.sopts, s.opts) : s.opts; } return { objs: Object.entries(o).sort((a, b) => a[0] - b[0]).map(([k, v]) => ({ __t: 'Opt', OptionId: +k, Name: (OPTN[k] || ['Option ' + k])[0], Type: (OPTN[k] || [0, 'String'])[1], Value: Array.isArray(v) ? v : [v], VendorClass: '', UserClass: '', PolicyName: '' })) }; });
psCmd('Add-DhcpServerv4Reservation', { p: ['ScopeId', 'IPAddress', 'ClientId', 'Name', 'Description', 'Type'], s: ['PassThru'], pos: ['ScopeId', 'IPAddress', 'ClientId'], req: ['ScopeId', 'IPAddress', 'ClientId'] }, (S, P, line) => {
  const d = W(S), cmd = 'Add-DhcpServerv4Reservation'; const s = findScope(d, P.ScopeId); if (!s) return sErr(cmd, line, P.ScopeId, d);
  if (!N.inNet(P.IPAddress, ip4(s.id), N.m2l(s.mask))) return { err: psErr(line, cmd, `Failed to add reservation ${P.IPAddress} to scope ${s.id} on DHCP server ${d.name}. The specified IPv4 address does not belong to the scope.`, cim(cmd, 'InvalidArgument', P.IPAddress), `DHCP 20021,${cmd}`) };
  if (ip4(P.IPAddress) < ip4(s.start) || ip4(P.IPAddress) > ip4(s.end)) return { err: psErr(line, cmd, `Failed to add reservation ${P.IPAddress} to scope ${s.id} on DHCP server ${d.name}. The specified IPv4 address is not in the scope range.`, cim(cmd, 'InvalidArgument', P.IPAddress), `DHCP 20021,${cmd}`) };
  if (s.res.some(r => r.ip === P.IPAddress)) return { err: psErr(line, cmd, `Failed to add reservation ${P.IPAddress} to scope ${s.id} on DHCP server ${d.name}. The specified address is already in use.`, cim(cmd, 'ResourceExists', P.IPAddress), `DHCP 20032,${cmd}`) };
  s.res.push({ ip: P.IPAddress, cid: lc(String(P.ClientId)).replace(/:/g, '-'), name: P.Name || '', desc: P.Description || '' });
  return { objs: [] };
});
psCmd('Get-DhcpServerv4Reservation', { p: ['ScopeId', 'IPAddress'], pos: ['ScopeId'] }, (S, P, line) => { const d = W(S); const s = findScope(d, P.ScopeId); if (!s) return sErr('Get-DhcpServerv4Reservation', line, P.ScopeId, d); return { objs: s.res.map(r => ({ __t: 'Resv', IPAddress: r.ip, ScopeId: s.id, ClientId: r.cid, Name: r.name, Type: 'Both', Description: r.desc })) }; });
psCmd('Add-DhcpServerv4ExclusionRange', { p: ['ScopeId', 'StartRange', 'EndRange'], s: ['PassThru'], pos: ['ScopeId', 'StartRange', 'EndRange'], req: ['ScopeId', 'StartRange', 'EndRange'] }, (S, P, line) => { const d = W(S); const s = findScope(d, P.ScopeId); if (!s) return sErr('Add-DhcpServerv4ExclusionRange', line, P.ScopeId, d); s.excl.push([P.StartRange, P.EndRange]); return { objs: [] }; });
psCmd('Get-DhcpServerv4Lease', { p: ['ScopeId', 'IPAddress'], s: ['AllLeases'], pos: ['ScopeId'] }, (S, P, line) => { const d = W(S); const s = P.ScopeId && findScope(d, P.ScopeId); if (P.ScopeId && !s) return sErr('Get-DhcpServerv4Lease', line, P.ScopeId, d); return { objs: d.dhcp.leases.filter(l => !s || l.scope === s.id).map(l => ({ __t: 'Lease', IPAddress: l.ip, ScopeId: l.scope, ClientId: l.mac.match(/../g).join('-'), HostName: l.host, AddressState: l.res ? 'ActiveReservation' : 'Active', LeaseExpiryTime: N.frDate(N.BASE + l.exp * 1000) })) }; });
psCmd('Get-DhcpServerv4ScopeStatistics', { p: ['ScopeId'], s: ['Failover'], pos: ['ScopeId'] }, (S, P) => { const d = W(S); return { objs: Object.values(d.dhcp.scopes).filter(s => !P.ScopeId || s.id === P.ScopeId).map(s => { const tot = ip4(s.end) - ip4(s.start) + 1 - s.excl.reduce((n, [a, b]) => n + ip4(b) - ip4(a) + 1, 0); const used = d.dhcp.leases.filter(l => l.scope === s.id).length; return { __t: 'Stats', ScopeId: s.id, Free: tot - used, InUse: used, PercentageInUse: Number((used / tot * 100).toPrecision(7)) /* System.Single */, Reserved: s.res.length, Pending: 0, SuperscopeName: '' }; }) }; });
const foObj = (f, d) => ({ __t: 'Fo', Name: f.name, PartnerServer: f.partner.toLowerCase() + '.aurora.local', Mode: f.mode, LoadBalancePercent: f.mode === 'LoadBalance' ? f.lb : 0, ServerRole: f.role || '', ReservePercent: f.mode === 'HotStandby' ? 5 : 0, MaxClientLeadTime: '01:00:00', StateSwitchInterval: f.ssi ? tsFmt(f.ssi) : '', State: 'Normal', ScopeId: f.scopes.length === 1 ? f.scopes[0] : f.scopes, AutoStateTransition: !!f.ssi, EnableAuth: !!f.secret });
psCmd('Add-DhcpServerv4Failover', { p: ['Name', 'PartnerServer', 'ScopeId', 'LoadBalancePercent', 'SharedSecret', 'MaxClientLeadTime', 'ServerRole', 'ReservePercent', 'StateSwitchInterval', 'AutoStateTransition'], s: ['Force', 'PassThru'], pos: ['Name', 'PartnerServer', 'ScopeId'], req: ['Name', 'PartnerServer', 'ScopeId'] }, (S, P, line) => {
  const L = S.L, d = W(S), cmd = 'Add-DhcpServerv4Failover';
  const pn = Object.keys(L.D).find(x => L.D[x].kind === 'win' && lc(P.PartnerServer).startsWith(lc(x)) || L.D[x].ip === P.PartnerServer);
  const Pd = pn && L.D[pn];
  if (!Pd || Pd === d) return { err: psErr(line, cmd, `Failed to connect to the partner server ${P.PartnerServer}. The RPC server is unavailable.`, cim(cmd, 'ConnectionError', P.PartnerServer), `WIN32 1722,${cmd}`) };
  if (!Pd.dhcp.auth) return { err: psErr(line, cmd, `Failed to create failover relationship ${P.Name}. The partner server ${P.PartnerServer} is not authorized in Active Directory.`, cim(cmd, 'PermissionDenied', P.Name), `DHCP 20121,${cmd}`) };
  const ids = arr(P.ScopeId); for (const id of ids) { if (!d.dhcp.scopes[id]) return sErr(cmd, line, id, d); if (Pd.dhcp.scopes[id]) return { err: psErr(line, cmd, `Failed to add failover relationship ${P.Name}. The scope ${id} is already present on the partner server ${P.PartnerServer}.`, cim(cmd, 'ResourceExists', id), `DHCP 20113,${cmd}`) }; if (Object.values(d.dhcp.fo).some(f => f.scopes.includes(id))) return { err: psErr(line, cmd, `Failed to add failover relationship ${P.Name}. The scope ${id} is already part of a failover relationship.`, cim(cmd, 'ResourceExists', id), `DHCP 20118,${cmd}`) }; }
  const hs = P.ServerRole != null || P.ReservePercent != null;
  const f = { name: P.Name, partner: pn, mode: hs ? 'HotStandby' : 'LoadBalance', lb: P.LoadBalancePercent != null ? +P.LoadBalancePercent : 50, role: hs ? (P.ServerRole || 'Active') : '', scopes: ids, secret: P.SharedSecret || null, ssi: P.StateSwitchInterval ? tsParse(P.StateSwitchInterval) : null };
  d.dhcp.fo[P.Name] = f; Pd.dhcp.fo[P.Name] = Object.assign({}, f, { partner: d.name, lb: 100 - f.lb, role: hs ? (f.role === 'Active' ? 'Standby' : 'Active') : '' });
  for (const id of ids) Pd.dhcp.scopes[id] = JSON.parse(JSON.stringify(d.dhcp.scopes[id]));
  Pd.dhcp.sopts = Object.assign({}, d.dhcp.sopts);
  N.ev(L, 'win-fo', { d: d.name, partner: pn, scopes: ids });
  return { objs: P.PassThru ? [foObj(f, d)] : [] };
});
psCmd('Invoke-DhcpServerv4FailoverReplication', { p: ['Name', 'ScopeId'], s: ['Force'], pos: ['Name'] }, (S, P, line) => {
  const d = W(S), cmd = 'Invoke-DhcpServerv4FailoverReplication';
  const rel = Object.values(d.dhcp.fo).filter(f => (!P.Name || f.name === P.Name) && (!P.ScopeId || f.scopes.includes(String(P.ScopeId))));
  if (!rel.length) return { err: psErr(line, cmd, `Failed to get failover relationship ${P.Name || P.ScopeId || ''} on DHCP server ${d.name}. The failover relationship does not exist.`, cim(cmd, 'ObjectNotFound', P.Name || ''), `DHCP 20115,${cmd}`) };
  const go = () => { const done = []; for (const f of rel) for (const id of f.scopes) { syncFo(S, d, d.dhcp.scopes[id]); done.push(id); } N.ev(S.L, 'win-fo-repl', { d: d.name, scopes: done }); return { out: `\nScopeId\n-------\n${done.join('\n')}\n` }; };
  return P.Force ? go() : { ask: `\nConfirm\nAre you sure you want to perform this action?\nReplicating the configuration of the failover relationship ${rel[0].name} to the partner server ${rel[0].partner.toLowerCase()}.aurora.local.\n[Y] Yes  [A] Yes to All  [N] No  [L] No to All  [S] Suspend  [?] Help (default is "Y"): `, then: a => /^(y|a|)$/i.test(a.trim()) ? go() : { out: '' } };
});
psCmd('Get-DhcpServerv4Failover', { p: ['Name', 'ScopeId'], pos: ['Name'] }, (S, P) => ({ objs: Object.values(W(S).dhcp.fo).filter(f => !P.Name || f.name === P.Name).map(f => foObj(f, W(S))) }));
// ---------------------------------------------------------------- temps, services, divers
const VMIC = 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\W32Time\\TimeProviders\\VMICTimeProvider';
psCmd('Get-ItemProperty', { p: ['Path', 'Name'], pos: ['Path', 'Name'], req: ['Path'] }, (S, P, line) => { const d = W(S); if (lc(String(P.Path)).replace(/registry::hkey_local_machine/, 'hklm:') !== lc(VMIC)) return { err: psErr(line, 'Get-ItemProperty', `Cannot find path '${P.Path}' because it does not exist.`, `ObjectNotFound: (${P.Path}:String) [Get-ItemProperty], ItemNotFoundException`, 'PathNotFound,Microsoft.PowerShell.Commands.GetItemPropertyCommand') }; return { objs: [{ __t: 'Prop', DllName: 'C:\\Windows\\System32\\vmictimeprovider.dll', Enabled: d.w32.vmic ? 1 : 0, InputProvider: 1, PSPath: 'Microsoft.PowerShell.Core\\Registry::HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Services\\W32Time\\TimeProviders\\VMICTimeProvider', PSParentPath: 'Microsoft.PowerShell.Core\\Registry::HKEY_LOCAL_MACHINE\\SYSTEM\\CurrentControlSet\\Services\\W32Time\\TimeProviders', PSChildName: 'VMICTimeProvider', PSDrive: 'HKLM', PSProvider: 'Microsoft.PowerShell.Core\\Registry' }] }; });
psCmd('Set-ItemProperty', { p: ['Path', 'Name', 'Value', 'Type'], s: ['PassThru', 'Force'], pos: ['Path', 'Name', 'Value'], req: ['Path', 'Name'] }, (S, P, line) => { const d = W(S); if (lc(String(P.Path)) !== lc(VMIC)) return { err: psErr(line, 'Set-ItemProperty', `Cannot find path '${P.Path}' because it does not exist.`, `ObjectNotFound: (${P.Path}:String) [Set-ItemProperty], ItemNotFoundException`, 'PathNotFound,Microsoft.PowerShell.Commands.SetItemPropertyCommand') }; if (lc(P.Name) === 'enabled') { d.w32.vmic = String(P.Value) !== '0'; N.ev(S.L, 'vmic', { d: d.name, on: d.w32.vmic }); } return { objs: [] }; });
const SVCDN = { w32time: ['W32Time', 'Windows Time'], dns: ['DNS', 'DNS Server'], dhcpserver: ['DHCPServer', 'DHCP Server'], ntds: ['NTDS', 'Active Directory Domain Services'], netlogon: ['Netlogon', 'Netlogon'], kdc: ['Kdc', 'Kerberos Key Distribution Center'] };
psCmd('Get-Service', { p: ['Name'], pos: ['Name'] }, (S, P, line) => { const d = W(S); const ks = P.Name ? arr(P.Name).map(lc) : Object.keys(SVCDN); const bad = ks.find(k => !SVCDN[k]); if (bad) return { err: psErr(line, 'Get-Service', `Cannot find any service with service name '${bad}'.`, `ObjectNotFound: (${bad}:String) [Get-Service], ServiceCommandException`, 'NoServiceFoundForGivenName,Microsoft.PowerShell.Commands.GetServiceCommand') }; return { objs: ks.map(k => ({ __t: 'Svc', Status: d.svc[SVCDN[k][0]] || 'Running', Name: SVCDN[k][0], DisplayName: SVCDN[k][1] })) }; });
function svcAct(S, P, line, cmd, act) { const d = W(S); const k = lc(String(P.Name || '')); if (!SVCDN[k]) return { err: psErr(line, cmd, `Cannot find any service with service name '${P.Name}'.`, `ObjectNotFound: (${P.Name}:String) [${cmd}], ServiceCommandException`, `NoServiceFoundForGivenName,Microsoft.PowerShell.Commands.${cmd.replace('-', '')}Command`) }; const n = SVCDN[k][0]; if (act === 'stop') d.svc[n] = 'Stopped'; else { d.svc[n] = 'Running'; if (n === 'W32Time') { const r = N.w32Sync(S.L, d, true); N.ev(S.L, 'w32-restart', { d: d.name, ok: !r.err }); } if (n === 'DNS') d.dns.cache = {}; } return { out: act === 'restart' && n === 'DNS' ? `WARNING: Waiting for service 'DNS Server (DNS)' to stop...` : '' }; }
psCmd('Restart-Service', { p: ['Name'], s: ['Force', 'PassThru'], pos: ['Name'], req: ['Name'] }, (S, P, line) => svcAct(S, P, line, 'Restart-Service', 'restart'));
psCmd('Start-Service', { p: ['Name'], s: ['PassThru'], pos: ['Name'], req: ['Name'] }, (S, P, line) => svcAct(S, P, line, 'Start-Service', 'start'));
psCmd('Stop-Service', { p: ['Name'], s: ['Force', 'PassThru'], pos: ['Name'], req: ['Name'] }, (S, P, line) => svcAct(S, P, line, 'Stop-Service', 'stop'));
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'], MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
psCmd('Get-Date', { p: ['Format'], s: ['AsUTC'] }, (S) => { const x = N.loc(N.ms(S.L, W(S))); return { out: `\n${JOURS[x.getUTCDay()]} ${x.getUTCDate()} ${MOIS[x.getUTCMonth()]} ${x.getUTCFullYear()} ${N.hms(S.L, W(S))}\n` }; });
psCmd('Clear-Host', { p: [] }, () => ({ clear: true }));
psCmd('hostname', { p: [] }, S => ({ out: W(S).name }));
psCmd('whoami', { p: [] }, () => ({ out: 'aurora\\adm-quentin' }));
psCmd('Get-Help', { p: ['Name'], pos: ['Name'] }, () => ({ out: `Windows PowerShell 5.1 simulé (SRV-AD01, Windows Server 2025, en-US, format régional fr-FR).
Cmdlets disponibles :
  DNS   : Get-DnsServerZone, Add-DnsServerPrimaryZone, Add-DnsServerConditionalForwarderZone, Remove-DnsServerZone,
          Get-DnsServerResourceRecord, Add-DnsServerResourceRecordA / CName / Ptr, Remove-DnsServerResourceRecord,
          Get/Set/Add/Remove-DnsServerForwarder, Get/Set-DnsServerScavenging, Get/Set-DnsServerZoneAging,
          Start-DnsServerScavenging, Clear-DnsServerCache, Resolve-DnsName, Clear-DnsClientCache, nslookup, ipconfig
  DHCP  : Get/Add-DhcpServerInDC, Get/Add/Set-DhcpServerv4Scope, Get/Set-DhcpServerv4OptionValue,
          Get/Add-DhcpServerv4Reservation, Add-DhcpServerv4ExclusionRange, Get-DhcpServerv4Lease,
          Get-DhcpServerv4ScopeStatistics, Add/Get-DhcpServerv4Failover, Invoke-DhcpServerv4FailoverReplication
  Temps : w32tm (/query /status|/source|/configuration|/peers, /config, /resync, /stripchart), Get-Date,
          Get/Set-ItemProperty (fournisseur VMICTimeProvider), Get/Start/Stop/Restart-Service
  Tube  : Format-Table (ft), Format-List (fl), Select-Object, Where-Object, Sort-Object, Measure-Object` }));
// ---------------------------------------------------------------- exécutables natifs
function w32tm(S, raw) {
  const L = S.L, d = W(S), W3 = d.w32; const a = raw.replace(/^w32tm(\.exe)?\s*/i, '');
  const opt = k => { const m = a.match(new RegExp('/' + k + ':(?:"([^"]*)"|\'([^\']*)\'|(\\S+))', 'i')); return m ? (m[1] != null ? m[1] : m[2] != null ? m[2] : m[3]) : null; };
  const has = k => new RegExp('/' + k + '(\\s|$|:)', 'i').test(a);
  if (has('query')) {
    N.ev(L, 'w32tm-query', { d: d.name });
    if (has('source')) return W3.src;
    if (has('status')) { if (W3.src === 'Local CMOS Clock') return 'Leap Indicator: 3(not synchronized)\nStratum: 0 (unspecified)\nPrecision: -23 (119.209ns per tick)\nRoot Delay: 0.0000000s\nRoot Dispersion: 0.0000000s\nReferenceId: 0x00000000 (unspecified)\nLast Successful Sync Time: unspecified\nSource: Local CMOS Clock\nPoll Interval: 6 (64s)'; if (/VM IC/.test(W3.src)) return `Leap Indicator: 0(no warning)\nStratum: 2 (secondary reference - syncd by (S)NTP)\nPrecision: -23 (119.209ns per tick)\nRoot Delay: 0.0000000s\nRoot Dispersion: 10.0000000s\nReferenceId: 0x564D4943 (source name:  "VMIC")\nLast Successful Sync Time: ${N.frDate(N.ms(L, d))}\nSource: VM IC Time Synchronization Provider\nPoll Interval: 6 (64s)`; const ip = W3.refIp || '10.10.20.53'; return `Leap Indicator: 0(no warning)\nStratum: ${W3.st || 4} (secondary reference - syncd by (S)NTP)\nPrecision: -23 (119.209ns per tick)\nRoot Delay: 0.0011562s\nRoot Dispersion: 0.0105331s\nReferenceId: 0x${ip.split('.').map(x => (+x).toString(16).padStart(2, '0')).join('').toUpperCase()} (source IP:  ${ip})\nLast Successful Sync Time: ${N.frDate(N.BASE + (W3.last + d.off) * 1000)}\nSource: ${W3.src}\nPoll Interval: 10 (1024s)`; }
    if (has('configuration')) return `[Configuration]\n\nEventLogFlags: 2 (Local)\nAnnounceFlags: ${W3.reliable ? 5 : 10} (Local)\nTimeJumpAuditOffset: 28800 (Local)\nMinPollInterval: 6 (Local)\nMaxPollInterval: 10 (Local)\nMaxNegPhaseCorrection: 172800 (Local)\nMaxPosPhaseCorrection: 172800 (Local)\nMaxAllowedPhaseOffset: 300 (Local)\n\nFrequencyCorrectRate: 4 (Local)\nPollAdjustFactor: 5 (Local)\nLargePhaseOffset: 50000000 (Local)\nSpikeWatchPeriod: 900 (Local)\nLocalClockDispersion: 10 (Local)\nHoldPeriod: 5 (Local)\nPhaseCorrectRate: 7 (Local)\nUpdateInterval: 100 (Local)\n\n\n[TimeProviders]\n\nNtpClient (Local)\nDllName: C:\\Windows\\system32\\w32time.dll (Local)\nEnabled: 1 (Local)\nInputProvider: 1 (Local)\nCrossSiteSyncFlags: 2 (Local)\nAllowNonstandardModeCombinations: 1 (Local)\nResolvePeerBackoffMinutes: 15 (Local)\nResolvePeerBackoffMaxTimes: 7 (Local)\nCompatibilityFlags: 2147483648 (Local)\nEventLogFlags: 1 (Local)\nLargeSampleSkew: 3 (Local)\nSpecialPollInterval: 1024 (Local)\nType: ${W3.type} (Local)\n${W3.type === 'NTP' ? `NtpServer: ${W3.peers} (Local)\n` : ''}\nVMICTimeProvider (Local)\nDllName: C:\\Windows\\System32\\vmictimeprovider.dll (Local)\nEnabled: ${W3.vmic ? 1 : 0} (Local)\nInputProvider: 1 (Local)\n\nNtpServer (Local)\nDllName: C:\\Windows\\system32\\w32time.dll (Local)\nEnabled: 1 (Local)\nInputProvider: 0 (Local)`;
    if (has('peers')) { const ps = W3.type === 'NTP' ? W3.peers.split(/\s+/).filter(Boolean) : []; return `#Peers: ${ps.length}\n` + ps.map(p => `\nPeer: ${p}\nState: ${W3.src === p ? 'Active' : 'Pending'}\nTime Remaining: 1012.3120314s\nMode: 3 (Client)\nStratum: ${W3.src === p ? (W3.st || 4) - 1 : 0} (${W3.src === p ? 'secondary reference - syncd by (S)NTP' : 'unspecified'})\nPeerPoll Interval: 10 (1024s)\nHostPoll Interval: 10 (1024s)`).join('\n'); }
    return 'The following error occurred: The parameter is incorrect. (0x80070057)';
  }
  if (has('config')) {
    const mp = opt('manualpeerlist'), sf = opt('syncfromflags'), rel = opt('reliable');
    if (mp != null) W3.peers = mp.trim();
    if (sf) W3.type = /manual/i.test(sf) ? 'NTP' : /domhier/i.test(sf) ? 'NT5DS' : /no/i.test(sf) ? 'NoSync' : W3.type;
    if (rel) W3.reliable = /yes/i.test(rel);
    N.ev(L, 'w32tm-config', { d: d.name, peers: W3.peers, type: W3.type, update: has('update') });
    return 'The command completed successfully.';
  }
  if (has('resync')) {
    const r = N.w32Sync(L, d, has('force')); N.ev(L, 'w32tm-resync', { d: d.name, ok: !r.err, src: W3.src });
    return r.err ? `Sending resync command to local computer\n${r.err}` : 'Sending resync command to local computer\nThe command completed successfully.';
  }
  if (has('stripchart')) {
    const c = opt('computer'); const n = +(opt('samples') || 5); if (!c) return 'The following error occurred: The parameter is incorrect. (0x80070057)';
    const ip = ip4(c) != null ? c : N.nss(L, d, c).ip; const R = ip && N.devByIp(L, ip); const ok = R && (R.kind === 'linux' ? N.svcOn(R, 'chrony') && R.chr && R.chr.cfg.allow.some(x => N.inNet(d.ip, x.n, x.l)) : R.kind === 'win');
    N.ev(L, 'w32tm-strip', { d: d.name, ip, ok: !!ok });
    const head = `Tracking ${c} [${ip || c}:123].\nCollecting ${n} samples.\nThe current time is ${N.frDate(N.ms(L, d))}.`;
    if (!ok) return head + '\n' + Array.from({ length: n }, (_, i) => `${N.hms(L, Object.assign({}, d, { off: (d.off || 0) + 2 * i }))}, error: 0x800705B4`).join('\n');
    const off = (R.off || 0) - (d.off || 0);
    // un échantillon toutes les 2 s, décalage au format « +00.0004100s » de w32tm
    return head + '\n' + Array.from({ length: n }, (_, i) => { const v = off + i * 0.0000123; return `${N.hms(L, Object.assign({}, d, { off: (d.off || 0) + 2 * i }))}, ${v >= 0 ? '+' : '-'}${Math.abs(v).toFixed(7).padStart(10, '0')}s`; }).join('\n');
  }
  return 'w32tm [/? | /register | /unregister ]\n  ? - this help screen.\n  register - register to run as a service and add default\n    configuration to the registry.\n  unregister - unregister service and remove all configuration\n    information from the registry.\n\nw32tm /monitor [/domain:<domain name>]\n  [/computers:<name>[,<name>[,<name>...]]]\n\nw32tm /resync [/computer:<computer>] [/nowait] [/rediscover] [/soft]\n\nw32tm /stripchart /computer:<target> [/period:<refresh>]\n  [/dataonly] [/samples:<count>] [/packetinfo]\n\nw32tm /config [/computer:<target>] [/update]\n  [/manualpeerlist:<peers>] [/syncfromflags:<source>]\n  [/LocalClockDispersion:<seconds>]\n  [/reliable:(YES|NO)]\n  [/largephaseoffset:<milliseconds>]\n\nw32tm /query [/computer:<target>]\n  {/source | /configuration | /peers | /status}\n  [/verbose]';
}
function psNative(S, raw) {
  const L = S.L, d = W(S); const t = raw.trim().split(/\s+/); const c = lc(t[0]).replace(/\.exe$/, '');
  if (c === 'w32tm') return { out: w32tm(S, raw) };
  if (c === 'ipconfig') { if (/\/flushdns/i.test(raw)) { d.ccache = {}; return { out: '\nWindows IP Configuration\n\nSuccessfully flushed the DNS Resolver Cache.' }; } return { out: `\nWindows IP Configuration\n\n\nEthernet adapter Ethernet:\n\n   Connection-specific DNS Suffix  . :\n   IPv4 Address. . . . . . . . . . . : ${d.ip}\n   Subnet Mask . . . . . . . . . . . : 255.255.255.0\n   Default Gateway . . . . . . . . . : 10.10.20.1${/\/all/i.test(raw) ? `\n   DNS Servers . . . . . . . . . . . : 127.0.0.1\n                                       ${d.name === 'SRV-AD01' ? '10.10.20.11' : '10.10.20.10'}` : ''}` }; }
  if (c === 'nslookup') {
    const args = t.slice(1).filter(x => !/^-/.test(x)); if (!args.length) return { out: '(simulateur) mode interactif non pris en charge : nslookup NOM [SERVEUR]' };
    const srv = args[1] ? (ip4(args[1]) != null ? args[1] : N.nss(L, d, args[1]).ip) : '127.0.0.1'; const q = nodot(args[0]).includes('.') ? nodot(args[0]) : nodot(args[0]) + '.aurora.local';
    const r = N.query(L, d, srv || '0.0.0.0', q, 'A', {}); N.ev(L, 'nslookup', { d: d.name, q, an: (r.an || []).map(x => x.data) });
    const head = `Server:  ${srv === '127.0.0.1' ? 'localhost' : 'UnKnown'}\nAddress:  ${srv}\n`;
    if (r.err) return { out: `DNS request timed out.\n    timeout was 2 seconds.\n${head}\n*** Request to ${srv} timed-out` };
    if (!r.an.length) return { out: `${head}\n*** ${srv === '127.0.0.1' ? 'localhost' : 'UnKnown'} can't find ${args[0]}: ${r.rcode === 'NXDOMAIN' ? 'Non-existent domain' : r.rcode === 'SERVFAIL' ? 'Server failed' : 'No response from server'}` };
    const A = r.an.filter(x => x.type === 'A'), C = r.an.filter(x => x.type === 'CNAME');
    return { out: `${head}\n${r.aa ? '' : 'Non-authoritative answer:\n'}Name:    ${nodot(A.length ? A[0].name : q)}\n${A.length > 1 ? 'Addresses:  ' + A.map(x => x.data).join('\n          ') : 'Address:  ' + (A[0] || {}).data}${C.length ? '\nAliases:  ' + C.map(x => nodot(x.name)).join('\n          ') : ''}\n` };
  }
  return null;
}
// ---------------------------------------------------------------- exécution d'une ligne PowerShell
const ALIASES = { ft: 'format-table', fl: 'format-list', select: 'select-object', where: 'where-object', '?': 'where-object', sort: 'sort-object', measure: 'measure-object', cls: 'clear-host', clear: 'clear-host', gsv: 'get-service', help: 'get-help', man: 'get-help', gp: 'get-itemproperty', sp: 'set-itemproperty', echo: 'write-output', 'write-host': 'write-output' };
function psWhere(objs, toks) {
  let prop, op, val;
  if (toks[0] && toks[0].blk) { const m = toks[0].v.match(/^\s*\$_\.(\w+)\s+-(eq|ne|like|notlike|match|gt|lt|ge|le)\s+['"]?([^'"]*?)['"]?\s*$/i); if (!m) return { err: '(simulateur) Where-Object : seule une comparaison simple est prise en charge, ex. { $_.HostName -eq \'srv-print01\' }' }; [, prop, op, val] = m; }
  else { prop = toks[0] && toks[0].v; op = toks[1] && toks[1].v.replace(/^-/, ''); val = toks[2] && toks[2].v; if (!prop || !op) return { err: '(simulateur) Where-Object Propriété -eq Valeur' }; }
  op = lc(op); const re = s => new RegExp('^' + String(s).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i');
  return { objs: objs.filter(o => { const v = show(o[prop]); switch (op) { case 'eq': return lc(v) === lc(val); case 'ne': return lc(v) !== lc(val); case 'like': return re(val).test(v); case 'notlike': return !re(val).test(v); case 'match': return new RegExp(val, 'i').test(v); case 'gt': return +v > +val; case 'lt': return +v < +val; case 'ge': return +v >= +val; case 'le': return +v <= +val; } return false; }) };
}
function psExec(S, line) {
  const L = S.L, d = W(S);
  if (S.ask) { const f = S.ask; S.ask = null; const r = f(line); N.compute(L); return { out: r.out || r.err || '' }; }
  const raw = line.trim(); if (!raw) return { out: '' };
  const sp = psSplit(raw); if (sp.err) return { out: `At line:1 char:${raw.length}\n+ ${raw}\n+ ${' '.repeat(raw.length - 1)}~\n${sp.err}\n    + CategoryInfo          : ParserError: (:) [], ParentContainsErrorRecordException\n    + FullyQualifiedErrorId : TerminatorExpectedAtEndOfString\n ` };
  let objs = null, text = null, fmt = null;
  for (let k = 0; k < sp.segs.length; k++) {
    const seg = sp.segs[k]; const nat = psNative(S, seg);
    if (nat && k === 0) { text = nat.out; continue; }
    const toks = psTok(seg); if (!toks.length) return { out: `An empty pipe element is not allowed.` };
    let name = lc(toks[0].v); name = ALIASES[name] || name;
    const rest = toks.slice(1);
    if (k > 0 && ['format-table', 'format-list', 'select-object', 'where-object', 'sort-object', 'measure-object', 'out-string', 'out-host'].includes(name)) {
      const cur = objs || [];
      if (name === 'format-table') { const props = rest.filter(t => !/^-/.test(t.v)).flatMap(t => t.arr || [t.v]); fmt = { t: 'table', props: props.length ? props : null }; continue; }
      if (name === 'format-list') { const props = rest.filter(t => !/^-/.test(t.v)).flatMap(t => t.arr || [t.v]); fmt = { t: 'list', props: props.length && props[0] !== '*' ? props : null }; continue; }
      if (name === 'select-object') { let first = null, exp = null; const props = []; for (let j = 0; j < rest.length; j++) { const v = rest[j].v; if (/^-first$/i.test(v)) first = +rest[++j].v; else if (/^-expandproperty$/i.test(v)) exp = rest[++j].v; else if (/^-property$/i.test(v)) continue; else props.push(...(rest[j].arr || [v])); } let o = cur; if (first != null) o = o.slice(0, first); if (exp) { text = o.map(x => show(x[exp])).join('\n'); objs = []; continue; } if (props.length) o = o.map(x => { const n = { __t: 'Sel' }; for (const p of props) { const kk = Object.keys(x).find(z => lc(z) === lc(p)); n[kk || p] = kk ? x[kk] : ''; } return n; }); objs = o; if (props.length) VIEWS.Sel = { t: Object.keys(o[0] || { __t: 1 }).filter(z => z !== '__t') }; continue; }
      if (name === 'where-object') { const r = psWhere(cur, rest); if (r.err) return { out: r.err }; objs = r.objs; continue; }
      if (name === 'sort-object') { const p = (rest.find(t => !/^-/.test(t.v)) || {}).v; const desc = rest.some(t => /^-desc/i.test(t.v)); if (p) objs = cur.slice().sort((a, b) => (show(a[p]) < show(b[p]) ? -1 : show(a[p]) > show(b[p]) ? 1 : 0) * (desc ? -1 : 1)); continue; }
      if (name === 'measure-object') { text = `\nCount    : ${cur.length}\nAverage  :\nSum      :\nMaximum  :\nMinimum  :\nProperty :\n`; objs = []; continue; }
      continue;
    }
    const c = PS[name];
    if (!c) { const nm = toks[0].v; return { out: `${nm} : The term '${nm}' is not recognized as the name of a cmdlet, function, script file, or operable program. Check the spelling of the name, or if a path was included, verify that the path is correct and try again.\nAt line:1 char:1\n+ ${raw.length > 75 ? raw.slice(0, 71) + ' ...' : raw}\n+ ${'~'.repeat(nm.length)}\n    + CategoryInfo          : ObjectNotFound: (${nm}:String) [], CommandNotFoundException\n    + FullyQualifiedErrorId : CommandNotFoundException\n ` }; }
    const b = bind(c.name, rest, c.spec);
    if (b.err) return { out: psErr(raw, c.name, b.err.msg, b.err.cat, b.err.id) };
    if (/dhcp/i.test(c.name) && !/InDC$/i.test(c.name) && d.svc.DHCPServer !== 'Running') return { out: psErr(raw, c.name, `Failed to get version of the DHCP server ${d.name}.`, cim(c.name, 'ObjectNotFound', d.name), `WIN32 1753,${c.name}`) };
    const r = c.f(S, b.P, raw, objs);
    if (r.err) return { out: r.err };
    if (r.ask) { S.ask = a => { const x = r.then(a); return x; }; N.compute(L); return { out: '', ask: r.ask }; }
    if (r.clear) return { out: '', clear: true };
    if (r.out != null) text = r.out; objs = r.objs || null;
  }
  N.compute(L);
  let out = text != null ? text : '';
  if (objs && objs.length) {
    if (fmt && fmt.t === 'list') out = fmtList(objs, fmt.props);
    else if (fmt && fmt.t === 'table') out = fmtTable(objs, fmt.props || (VIEWS[objs[0].__t] || {}).t || Object.keys(objs[0]).filter(k => !k.startsWith('__')));
    else out = render(objs);
  }
  return { out };
}

// ================================================================ complétion, aide, coloration
const SUB = {
  systemctl: ['status', 'start', 'stop', 'restart', 'reload', 'enable', 'disable', 'is-active', 'is-enabled', 'daemon-reload', 'list-units', 'mask'],
  rndc: ['reload', 'reconfig', 'status', 'flush', 'flushname', 'retransfer', 'refresh', 'notify', 'zonestatus'],
  chronyc: ['sources', 'sourcestats', 'tracking', 'makestep', 'reload', 'clients', 'activity', 'serverstats'],
  resolvectl: ['status', 'query', 'dns', 'domain', 'flush-caches', 'statistics'], networkctl: ['list', 'status', 'reload', 'reconfigure', 'renew'],
  journalctl: ['-u', '-n', '--no-pager'], ip: ['addr', 'route', 'neigh', 'link', '-br'], timedatectl: ['status', 'set-ntp'], getent: ['hosts', 'ahosts'],
  dig: ['+short', '+noall', '+answer', '+norecurse', 'AXFR', 'SOA', 'NS', 'MX', 'PTR', 'TXT', 'CNAME'], 'kea-dhcp4': ['-t', '-v', '-V'],
};
const common = m => m.reduce((acc, n) => { let k = 0; while (k < acc.length && acc[k] === n[k]) k++; return acc.slice(0, k); });
function complete(S, line) {
  if (S.kind === 'ios') return N.iosComplete(S, line);
  if (S.kind === 'ps') return psComplete(S, line);
  if (S.kind !== 'linux' || /\s$/.test(line) || !line.trim()) return null;
  const toks = line.split(/\s+/); const last = toks[toks.length - 1]; const pre = line.slice(0, line.length - last.length);
  let cands; const d = D(S);
  const first = toks.length === 1 || (toks.length === 2 && toks[0] === 'sudo');
  if (first) cands = Object.keys(CMDS).filter(k => !CMDS[k].only || CMDS[k].only(d));
  else if (last.includes('/') || last.startsWith('~')) {
    const p = abs(S, last.endsWith('/') ? last + 'x' : last), dir = p.slice(0, p.lastIndexOf('/')) || '/', base = last.endsWith('/') ? '' : p.slice(p.lastIndexOf('/') + 1);
    const names = new Set(); const px = dir === '/' ? '/' : dir + '/';
    for (const x of Object.keys(d.files).concat(DIRS)) if (x.startsWith(px) && x.length > px.length) names.add(x.slice(px.length).split('/')[0]);
    if (px === '/var/lib/kea/' && isDhcp(d)) names.add('kea-leases4.csv');
    const m = [...names].filter(n => n.startsWith(base) && n !== '.keep'); if (!m.length) return null;
    const lp = last.slice(0, last.length - base.length);
    if (m.length === 1) return pre + lp + m[0] + (isDir(d, px + m[0]) ? '/' : ' ');
    const c = common(m); return c.length > base.length ? pre + lp + c : null;
  } else {
    const cmd = toks[0] === 'sudo' ? toks[1] : toks[0];
    cands = (SUB[cmd] || []).slice(); if (cmd === 'systemctl' || cmd === 'journalctl') cands.push(...Object.keys(d.svc));
    if (cmd === 'networkctl') cands.push('ens18'); if (cmd === 'rndc' || cmd === 'named-checkzone') cands.push('aurora-sport.fr', '20.10.10.in-addr.arpa');
  }
  const m = (cands || []).filter(c => c.startsWith(last)); if (!m.length) return null;
  if (m.length === 1) return pre + m[0] + ' ';
  const c = common(m); return c.length > last.length ? pre + c : null;
}
function psComplete(S, line) {
  if (/\s$/.test(line) || !line.trim()) return null;
  const seg = line.split('|').pop(); const toks = seg.trim().split(/\s+/); const last = toks[toks.length - 1]; const pre = line.slice(0, line.length - last.length);
  if (toks.length === 1) { const names = Object.values(PS).map(c => c.name).concat(['Format-Table', 'Format-List', 'Select-Object', 'Where-Object', 'Sort-Object', 'w32tm', 'ipconfig', 'nslookup']); const m = names.filter(n => lc(n).startsWith(lc(last))).sort(); return m.length ? pre + m[0] + ' ' : null; }
  if (last.startsWith('-')) { const c = PS[lc(toks[0])]; if (!c) return null; const m = c.spec.p.concat(c.spec.s || []).filter(p => lc(p).startsWith(lc(last.slice(1)))); return m.length ? pre + '-' + m[0] + ' ' : null; }
  return null;
}
function help(S, line) { if (S.kind === 'ios') return N.iosHelp(S, line); if (S.kind === 'ps') return PS['get-help'].f(S, {}).out; return CMDS.help(S).out; }
function classify(t) {
  if (/^\*?\w{3} \d+ [\d:.]+: %(LINK|LINEPROTO|SYS-5|NTP-5)/.test(t)) return 'sys';
  if (/^(bash: |-bash: |Failed to |Job for |\S+: .*Permission denied|;; communications error|;; no servers could be reached|;; Connection to|; Transfer failed|Host \S+ not found|\*\* server can't find|Syntax check failed|dns_rdata_fromtext|dns_master_load|zone \S+: (not loaded|loading from master file .* failed|has (0|no))|.*: (unknown option|missing ';'|undefined (ACL|key)|when using 'view')|rndc: |kinit: |klist: No credentials|501 Not authorised|506 Cannot talk|% (Invalid|Incomplete|Ambiguous|Bad mask)|\S+ : (The term|Failed|Cannot|A parameter|A positional|Parameter|The zone|The DNS server|.* not)|    \+ (CategoryInfo|FullyQualifiedErrorId)|\d{4}\/\d\d\/\d\d [\d:]+ socat\[\d+\] E|Fatal error|.*: resolve call failed|ping: |From \S+ icmp_seq=\d+ Destination|cat: |sed: |ls: |rm: |cp: |mv: |tee: |ssh: |scp: |The following error occurred|.* error: 0x)/.test(t)) return 'err';
  if (/status: (NXDOMAIN|SERVFAIL|REFUSED)|;; WARNING: recursion requested|100% packet loss|Success rate is 0 percent|"result": ?[12]|Leap Indicator: 3|System clock synchronized: no|^\^\? |Leap status +: Not synchronised|× \S+\.service|Active: failed/.test(t)) return 'err';
  if (/(status: NOERROR|^OK$|loaded serial \d+$|The command completed successfully|"result": ?0|Success rate is 100|, 0% packet loss|^64 bytes from|server reload successful|zone reload queued|^200 OK$|System clock synchronized: yes|^\^\* |Transfer completed|transferred serial|Active: active \(running\)|HA_SYNC_SUCCESSFUL|Clock is synchronized|^\*~)/.test(t)) return 'okk';
  if (/^WARNING|^\s*WARN |zone serial \(\d+\) unchanged|DHCPOFFER|Server Identifier: 192\.168\./.test(t)) return 'chg';
  if (/^PS [A-Z]:\\/.test(t)) return 'ps';
  if (/^[●○] \S+\.service/.test(t)) return 'sys';
  return null;
}
function tabInfo(L, rn) {
  const d = L.D[rn]; if (!d) return { ok: false, label: '' };
  if (d.kind === 'ios') { if (d.sw) return { ok: d.snoop.on, label: d.snoop.on ? `DHCP snooping · VLAN ${d.snoop.vlans.join(',') || '—'}` : 'DHCP snooping inactif' }; const h = Object.values(d.ifs).reduce((n, i) => n + i.helpers.length, 0); return { ok: Object.values(d.ifs).some(i => i.ip && !i.shut), label: `${h} relais DHCP${d.ntpSync ? ' · NTP ✓' : ''}` }; }
  if (d.kind === 'win') return { ok: d.svc.DNS === 'Running', label: `${d.ip} · PowerShell` };
  if (d.role === 'dns') return { ok: N.svcOn(d, 'named'), label: N.svcOn(d, 'named') ? `named actif · ${d.ip}` : `named ${d.svc.named ? d.svc.named.active : 'absent'}` };
  if (d.role === 'dhcp') { const on = N.svcOn(d, 'kea-dhcp4-server'); const hs = on ? N.haState(L, d) : null; return { ok: on, label: on ? `Kea${hs ? ' · ' + hs.state : ''} · ${d.leases.filter(l => l.exp > L.t).length} baux` : 'kea-dhcp4 arrêté' }; }
  const ip = N.hostIp(d); return { ok: !!ip, label: ip || 'sans adresse' };
}
const legend = '<span class="full">lien actif</span><span class="stuck">service en défaut / serveur pirate</span><span class="idle">non configuré</span><span class="down">interface coupée</span>';
const SVG_ESC = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function srvIcon(x, y, cls, win) { return `<g class="ns-srv ${cls}${win ? ' ns-win' : ''}"><rect x="${x - 20}" y="${y - 22}" width="40" height="44" rx="5"/><path d="M${x - 13},${y - 10}h26M${x - 13},${y}h26M${x - 13},${y + 10}h26"/>${win ? `<path class="ns-wl" d="M${x - 6},${y - 17}h5v5h-5zM${x + 1},${y - 17}h5v5h-5z"/>` : `<circle cx="${x + 12}" cy="${y - 16}" r="2.4"/>`}</g>`; }
function pcIcon(x, y, cls) { return `<g class="ns-pc ${cls}"><rect x="${x - 22}" y="${y - 17}" width="44" height="30" rx="4"/><path d="M${x - 10},${y + 19}h20M${x},${y + 13}v6"/></g>`; }
function swIcon(x, y) { return `<g class="swg"><rect x="${x - 32}" y="${y - 13}" width="64" height="26" rx="6"/><path d="M${x - 20},${y - 3}h40M${x + 20},${y + 4}h-40"/></g>`; }
function devSub(L, d) {
  if (d.kind === 'win' || d.role === 'web' || d.role === 'sonde') return d.ip;
  if (d.role === 'dns') return N.svcOn(d, 'named') ? d.ip : 'named arrêté';
  if (d.role === 'dhcp') return N.svcOn(d, 'kea-dhcp4-server') ? d.ip : 'DHCP arrêté';
  const ip = N.hostIp(d); return ip ? `${ip}${d.lease ? ' (DHCP)' : ''}` : 'sans adresse';
}
// Un lien part sous l'étiquette d'un nœud placé au-dessus de son segment, ou du haut de l'icône d'un nœud placé dessous :
// il ne traverse jamais le nom ni l'adresse affichés sous l'icône.
const nodeEnd = (x, y, sy) => sy > y ? [x, y + 60] : [x, y - 24];
const segW = label => Math.max(120, String(label).length * 7 + 28);
function drawTopo(svg, lab, L, sel, RT, esc) {
  RT = RT || G.ROUTER_SVG; esc = esc || SVG_ESC;
  const pos = lab.pos || {}, segs = lab.segs || {}; let s = '';
  const segOf = {}; // positions des pastilles de segment
  for (const [seg, [x, y]] of Object.entries(segs)) segOf[seg] = [x, y];
  const linkCls = (dn, seg) => {
    const d = L.D[dn]; if (!d) return 'idle';
    if (d.kind === 'ios') { const i = Object.values(d.ifs).find(z => z.seg === seg); if (!i) return 'idle'; return i.shut ? 'down' : i.ip ? 'full' : 'idle'; }
    if (d.kind === 'linux' && d.role === 'poste') return N.hostIp(d) ? (d.lease && d.lease.by === 'rogue' ? 'stuck' : 'full') : 'idle';
    if (d.kind === 'linux') { const bad = Object.values(d.svc).some(x => x.active === 'failed'); return bad ? 'stuck' : 'full'; }
    return 'full';
  };
  for (const [dn, [x, y]] of Object.entries(pos)) {
    const d = L.D[dn]; if (!d) continue;
    const mySegs = d.kind === 'ios' ? Object.values(d.ifs).map(i => i.seg).filter(g => g && segOf[g]) : [d.seg].filter(g => segOf[g]);
    for (const g of [...new Set(mySegs)]) { const [sx, sy] = segOf[g]; const [ex, ey] = nodeEnd(x, y, sy); s += `<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" class="lk ${linkCls(dn, g)}"/>`; }
  }
  if (pos['rt-siege'] && pos['rt-stade'] && L.D['rt-siege'] && L.D['rt-stade']) { const [x1, y1] = pos['rt-siege'], [x2, y2] = pos['rt-stade']; const a = L.D['rt-siege'].ifs['GigabitEthernet0/0/4'], b = L.D['rt-stade'].ifs['GigabitEthernet0/0/0']; s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk ${a.shut || b.shut ? 'down' : 'full'}"/><text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 8}" class="tsn">transit /31</text>`; }
  if (pos['sw-acces01'] && segOf.v10) { const [x0, y0] = pos['sw-acces01']; const [sx, sy] = segOf.v10; const [x, y] = nodeEnd(x0, y0, sy); s += `<line x1="${sx}" y1="${sy}" x2="${x}" y2="${y}" class="lk ${L.D['sw-acces01'] ? 'full' : 'idle'}"/>`; }
  for (const r of L.rogue || []) { const p = (lab.rpos || {})[r.id]; if (!p || !segOf[r.seg]) continue; const sw = L.D['sw-acces01']; const port = sw && sw.ifs[r.port]; const dead = port && port.shut; const muzzled = sw && sw.snoop.on && sw.snoop.vlans.includes(10) && !(port && port.trust); const [sx, sy] = segOf[r.seg]; const [ex, ey] = nodeEnd(p[0], p[1], sy); s += `<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" class="lk ${dead ? 'down' : muzzled ? 'idle' : 'stuck'}"/><g class="ns-rogue ${dead || muzzled ? 'ns-off' : ''}">${pcIcon(p[0], p[1], 'bad')}<text x="${p[0]}" y="${p[1] + 36}" class="tnm sm">${esc(r.id)}</text><text x="${p[0]}" y="${p[1] + 50}" class="trid">${dead ? 'port coupé' : muzzled ? 'bloqué par le snooping' : 'DHCP non autorisé ?'}</text></g>`; }
  for (const [g, [x, y]] of Object.entries(segOf)) { const lb = (N.SEGS[g] || {}).label || g, w = segW(lb); s += `<g class="ns-seg"><rect x="${x - w / 2}" y="${y - 13}" width="${w}" height="26" rx="13"/><text x="${x}" y="${y + 4}">${esc(lb)}</text></g>`; }
  for (const [dn, [x, y]] of Object.entries(pos)) {
    const d = L.D[dn]; if (!d) continue; const term = !!(lab.routers || {})[dn];
    let icon;
    if (d.kind === 'ios') icon = d.sw ? swIcon(x, y) : RT(x, y, 24, '');
    else if (d.role === 'poste' || d.role === 'sonde') icon = pcIcon(x, y, N.hostIp(d) ? 'ok' : '');
    else icon = srvIcon(x, y, Object.values(d.svc || {}).some(z => z.active === 'failed') ? 'bad' : 'ok', d.kind === 'win');
    const sub = d.kind === 'ios' ? (d.sw ? (d.snoop.on ? 'snooping actif' : 'commutateur d\'accès') : d.ntpSync ? 'NTP synchronisé' : 'routeur') : devSub(L, d);
    s += `<g class="tnode ${sel === dn ? 'sel' : ''} ${term ? '' : 'ns-passive'}" ${term ? `data-r="${dn}" tabindex="0" role="button" aria-label="Terminal de ${dn}"` : ''}><circle cx="${x}" cy="${y + 4}" r="36" fill="transparent"/>${icon}<text x="${x}" y="${y + 40}" class="tnm sm">${esc(dn)}</text><text x="${x}" y="${y + 54}" class="trid">${esc(sub)}</text></g>`;
  }
  svg.innerHTML = s;
}

G.ENGINE = {
  createLab: N.createLab, snapshot: N.snapshot, restore: N.restore, tick: N.tick, api: N.api,
  session, prompt, exec, complete, help, classify, tabInfo, legend, drawTopo, noHelpKey: false,
};
})(typeof window !== 'undefined' ? window : globalThis);

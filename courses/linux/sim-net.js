/* Uptime · Linux pour l'admin — simulateur, partie « sim-net.js » : résolution de noms, pare-feu (nftables, ufw), nginx, curl, réseau (ip, ss, ping, dig, nc), OpenSSH.
   Chargée après les parties précédentes (ordre de catalog.js) ; fonctions partagées via X._ (voir sim.js). */
(function (G) {
'use strict';
const X = G.LXSIM;
const {C, can, dirname, fakeB64, fmt, fsz, getVar, glob, hash, isRoot, jlog, lines, lpad, mkc, mkfile, node, norm, notFound, openWriter,
  opts, pad, pw, readFile, real, runSource, traverse } = X._;

// ===================================================================== résolution de noms
const ip2n = ip => ip.split('.').reduce((a, b) => a * 256 + +b, 0);
const inCidr = (ip, c) => { const [n, b] = c.split('/'); const bits = b == null ? 32 : +b; if (!/^\d+\.\d+\.\d+\.\d+$/.test(ip) || !/^\d+\.\d+\.\d+\.\d+$/.test(n)) return false; const m = bits ? (0xffffffff << (32 - bits)) >>> 0 : 0; return ((ip2n(ip) & m) >>> 0) === ((ip2n(n) & m) >>> 0); };
const isIp = s => /^\d+\.\d+\.\d+\.\d+$/.test(s || '');
function hostsLookup(H, name) { const n = H.fs['/etc/hosts']; if (!n) return null; for (const l of lines(n.c || '')) { const t = l.replace(/#.*/, '').trim().split(/\s+/); if (t.length < 2 || !isIp(t[0])) continue; if (t.slice(1).includes(name)) return { ip: t[0], name: t[1], alias: t.slice(2).join(' ') }; } return null; }
function resolvConf(H) { const n = H.fs['/etc/resolv.conf']; const t = n ? n.c || '' : ''; return { ns: [...t.matchAll(/^\s*nameserver\s+(\S+)/gm)].map(m => m[1]), search: ((/^\s*search\s+(.+)$/m.exec(t) || [])[1] || '').trim().split(/\s+/).filter(Boolean) }; }
function dnsQuery(L, H, name) { const rc = resolvConf(H); const ns = rc.ns.find(x => L.dnsServers.includes(x)); if (!ns) return { err: 'timeout', ns: rc.ns[0] }; const cands = name.endsWith('.') ? [name.slice(0, -1)] : name.includes('.') ? [name, ...rc.search.map(s => name + '.' + s)] : [...rc.search.map(s => name + '.' + s), name]; for (const q of cands) if (L.dns[q.toLowerCase()]) return { ip: L.dns[q.toLowerCase()], name: q, ns }; return { nx: true, ns }; }
function resolve(L, H, name, useHosts = true) {
  if (!name) return null; if (isIp(name)) return { ip: name, name };
  if (name === 'localhost' || name === H.name) { const h = useHosts && hostsLookup(H, name); return h || { ip: name === 'localhost' ? '127.0.0.1' : H.ip, name }; }
  if (useHosts) { const h = hostsLookup(H, name); if (h) return h; }
  const r = dnsQuery(L, H, name); return r.ip ? { ip: r.ip, name: r.name } : null;
}
X.resolve = resolve;
const hostByIp = (L, ip) => Object.values(L.H).find(h => h.ip === ip) || null;
const extByIp = (L, ip) => (L.ext || {})[ip] || null;

// ===================================================================== pare-feu : nftables
const SVC = { ssh: 22, http: 80, https: 443, domain: 53, snmp: 161, smtp: 25, ntp: 123, 'http-alt': 8080 };
function nftTok(s) { const T = []; let i = 0; while (i < s.length) { const c = s[i]; if (/\s/.test(c)) { i++; continue; } if (c === '"') { const e = s.indexOf('"', i + 1); T.push({ v: s.slice(i + 1, e < 0 ? s.length : e), q: true, at: i }); i = e < 0 ? s.length : e + 1; continue; } if (c === '{') { const e = s.indexOf('}', i); if (e < 0) return { err: i }; T.push({ set: s.slice(i + 1, e).split(',').map(x => x.trim().replace(/^"|"$/g, '')).filter(Boolean), at: i }); i = e + 1; continue; } if (c === ';') { T.push({ v: ';', at: i }); i++; continue; } let w = ''; const at = i; while (i < s.length && !/[\s{};"]/.test(s[i])) w += s[i++]; T.push({ v: w, at }); } return T; }
function nftRule(txt, defs) {
  const src = txt.replace(/\$([A-Za-z_][A-Za-z0-9_]*)/g, (m, k) => defs && defs[k] != null ? defs[k] : m);
  const T = nftTok(src); if (T.err != null) return { err: 'syntax error, unexpected end of file', at: T.err };
  const m = []; let v = null, i = 0; const vals = t => t.set || [t.v];
  const port = x => { const r = /^(\w[\w-]*?)(?:-(\d+))?$/.exec(x); if (!r) return null; const a = SVC[r[1]] != null ? SVC[r[1]] : +r[1]; if (isNaN(a)) return null; return [a, r[2] ? +r[2] : a]; };
  const bad = t => ({ err: 'syntax error, unexpected ' + (t ? (/^\d/.test(t.v || '') ? 'number' : 'string') : 'end of file'), at: t ? t.at : src.length, len: t && t.v ? t.v.length : 1 });
  while (i < T.length) {
    const t = T[i]; const w = t.v;
    if (w === 'ct' && T[i + 1] && T[i + 1].v === 'state') { const s = vals(T[i + 2] || {}).flatMap(x => x.split(',')).map(x => x.trim()).filter(Boolean); if (!T[i + 2] || s.some(x => !['established', 'related', 'invalid', 'new', 'untracked'].includes(x))) return bad(T[i + 2]); m.push({ k: 'ct', s: s.flatMap(x => x.split(',')) }); i += 3; continue; }
    if (w === 'iif' || w === 'iifname') { m.push({ k: 'iif', v: vals(T[i + 1] || {}) }); i += 2; continue; }
    if (w === 'oif' || w === 'oifname') { i += 2; continue; }
    if (w === 'ip' && T[i + 1] && (T[i + 1].v === 'saddr' || T[i + 1].v === 'daddr')) { const s = vals(T[i + 2] || {}); if (!T[i + 2] || s.some(x => !/^\d+\.\d+\.\d+\.\d+(\/\d+)?$/.test(x))) return bad(T[i + 2]); m.push({ k: T[i + 1].v, v: s }); i += 3; continue; }
    if (w === 'ip' && T[i + 1] && T[i + 1].v === 'protocol') { m.push({ k: 'l4', v: vals(T[i + 2] || {}) }); i += 3; continue; }
    if (w === 'ip6') { m.push({ k: 'never' }); i += 3; continue; }
    if ((w === 'tcp' || w === 'udp') && T[i + 1] && (T[i + 1].v === 'dport' || T[i + 1].v === 'sport')) { const ps = vals(T[i + 2] || {}).map(port); if (!T[i + 2] || ps.some(x => !x)) return bad(T[i + 2]); m.push({ k: T[i + 1].v, proto: w, v: ps }); i += 3; continue; }
    if (w === 'meta' && T[i + 1] && T[i + 1].v === 'l4proto') { m.push({ k: 'l4', v: vals(T[i + 2] || {}) }); i += 3; continue; }
    if (w === 'icmp' && T[i + 1] && T[i + 1].v === 'type') { m.push({ k: 'l4', v: ['icmp'] }); i += 3; continue; }
    if (w === 'icmpv6') { m.push({ k: 'never' }); i += 3; continue; }
    if (w === 'counter') { i++; while (T[i] && (T[i].v === 'packets' || T[i].v === 'bytes')) i += 2; continue; }
    if (w === 'log') { i++; while (T[i] && ['prefix', 'level', 'flags'].includes(T[i].v)) i += 2; continue; }
    if (w === 'limit') { i += 3; while (T[i] && (T[i].v === 'burst' || T[i].v === 'packets')) i++; continue; }
    if (w === 'accept' || w === 'drop') { v = w; i++; continue; }
    if (w === 'reject') { v = 'reject'; i++; if (T[i] && T[i].v === 'with') i += 3; continue; }
    if (w === 'jump' || w === 'goto') { v = 'jump:' + (T[i + 1] || {}).v; i += 2; continue; }
    if (w === 'return') { v = 'return'; i++; continue; }
    if (w === 'tcp' && T[i + 1] && T[i + 1].v === 'flags') { i += 3; continue; }
    return bad(t);
  }
  const norm2 = src.trim().replace(/\s+/g, ' ').replace(/\{\s*/g, '{ ').replace(/\s*\}/g, ' }').replace(/\s*,\s*/g, ', ').replace(/ct state \{ ([^}]*) \}/, (x, a) => 'ct state ' + a.replace(/, /g, ',')).replace(/(iifname?) ([^"\s]+)/, '$1 "$2"').replace(/\bcounter(?! packets)/, 'counter packets 0 bytes 0');
  return { m, v, txt: norm2 };
}
function nftParse(text, file) {
  const out = { tables: [] }; const defs = {}; let tb = null, ch = null; const L2 = text.split('\n');
  const E = (ln, col, msg, len = 1) => ({ err: `${file}:${ln + 1}:${col + 1}-${col + len}: Error: ${msg}\n${L2[ln]}\n${L2[ln].slice(0, col).replace(/[^\t]/g, ' ')}${'^'.repeat(len)}` });
  for (let k = 0; k < L2.length; k++) {
    let l = L2[k].replace(/#.*$/, ''); const lead = l.length - l.trimStart().length; l = l.trim(); if (!l) continue;
    let m;
    if (/^flush ruleset;?$/.test(l)) { out.tables = []; out.flushed = true; continue; }
    if ((m = /^define\s+(\w+)\s*=\s*(.+?);?$/.exec(l))) { defs[m[1]] = m[2]; continue; }
    if ((m = /^(?:add\s+)?table\s+(inet|ip|ip6|netdev|bridge|arp)\s+(\w+)\s*\{$/.exec(l))) { tb = { fam: m[1], name: m[2], chains: [] }; out.tables.push(tb); continue; }
    if ((m = /^(?:add\s+)?chain\s+(\w+)\s*\{$/.exec(l))) { if (!tb) return E(k, lead, 'syntax error, unexpected chain'); ch = { name: m[1], hook: null, policy: 'accept', rules: [] }; tb.chains.push(ch); continue; }
    if (l === '}') { if (ch) ch = null; else if (tb) tb = null; else return E(k, lead, "syntax error, unexpected '}'"); continue; }
    if (/^type\s/.test(l)) { if (!ch) return E(k, lead, 'syntax error, unexpected type'); const hm = /^type\s+filter\s+hook\s+(input|output|forward|prerouting|postrouting)\s+priority\s+(filter|[-\d]+)\s*;?\s*(?:policy\s+(accept|drop)\s*;?)?$/.exec(l); if (!hm) return E(k, lead, 'syntax error, unexpected string', l.length); ch.hook = hm[1]; if (hm[3]) ch.policy = hm[3]; continue; }
    if ((m = /^policy\s+(accept|drop)\s*;?$/.exec(l))) { if (!ch) return E(k, lead, 'syntax error'); ch.policy = m[1]; continue; }
    if (!ch) return E(k, lead, 'syntax error, unexpected string', l.split(/\s/)[0].length);
    const r = nftRule(l.replace(/;$/, ''), defs); if (r.err) return E(k, lead + r.at, r.err, r.len || 1);
    ch.rules.push(r);
  }
  if (ch || tb) return { err: `${file}:${L2.length}:1-1: Error: syntax error, unexpected end of file\n` };
  return out;
}
function nftLoadFile(L, H, f) { const n = node(H, f); if (!n) return { err: `Error: Could not process rule: No such file or directory\n${f}` }; const r = nftParse(n.c || '', f); if (r.err) return r; if (r.flushed || !H.nft) H.nft = { tables: [] }; for (const t of r.tables) { const ex = H.nft.tables.findIndex(x => x.fam === t.fam && x.name === t.name); if (ex >= 0) H.nft.tables[ex] = t; else H.nft.tables.push(t); } return { ok: true }; }
X.nft = { nftParse, nftRule, nftLoadFile };
function nftEval(H, p) {
  if (!H.nft) return 'accept';
  const tests = { ct: m => m.s.includes(p.state === 'established' ? 'established' : 'new'), iif: m => m.v.includes(p.iif || 'eth0'), saddr: m => m.v.some(c => inCidr(p.src, c)), daddr: m => m.v.some(c => inCidr(p.dst || H.ip, c)), dport: m => p.proto === m.proto && m.v.some(([a, b]) => p.dport >= a && p.dport <= b), sport: m => p.proto === m.proto, l4: m => m.v.some(x => x === p.proto || (x === 'icmp' && p.proto === 'icmp') || x === 'ipv6-icmp' && false), never: () => false };
  const runChain = (t, ch, depth) => { for (const r of ch.rules) { if (!r.m.every(m => tests[m.k](m))) continue; if (!r.v) continue; if (r.v.startsWith('jump:')) { const sub = t.chains.find(c => c.name === r.v.slice(5)); if (sub && depth < 5) { const v = runChain(t, sub, depth + 1); if (v) return v; } continue; } if (r.v === 'return') return null; return r.v; } return null; };
  for (const t of H.nft.tables) { if (!['inet', 'ip'].includes(t.fam)) continue; for (const ch of t.chains.filter(c => c.hook === 'input')) { const v = runChain(t, ch, 0) || ch.policy; if (v !== 'accept') return v; } }
  return 'accept';
}
// ufw (Ubuntu)
function ufwEval(H, p) { const U = H.ufw; if (!U || !U.active) return 'accept'; if (p.state === 'established' || p.iif === 'lo') return 'accept'; if (p.proto === 'icmp') return 'accept';
  for (const r of U.rules) { if (r.v6) continue; if (r.from !== 'any' && !inCidr(p.src, r.from)) continue; if (r.port != null && !(p.dport >= r.port[0] && p.dport <= r.port[1])) continue; if (r.proto && r.proto !== p.proto) continue; return r.act === 'allow' || r.act === 'limit' ? 'accept' : r.act === 'reject' ? 'reject' : 'drop'; }
  return U.def === 'allow' ? 'accept' : U.def === 'reject' ? 'reject' : 'drop'; }
function fwVerdict(L, T, p) { if (p.src === T.ip || p.src === '127.0.0.1') p.iif = 'lo'; const a = nftEval(T, p); if (a !== 'accept') return a; return ufwEval(T, p); }
X.fwVerdict = fwVerdict;
// après un changement de pare-feu : les sessions SSH des onglets survivent-elles ?
function afterFw(L, H) { for (const S of L.sessions || []) { if (!S.via || S.console) continue; const T = L.H[S.home]; if (!T || (H && T !== H)) continue; const v = fwVerdict(L, T, { src: L.H[S.via].ip, proto: 'tcp', dport: 22, state: 'established' }); if (v !== 'accept') S.broken = true; } }
X.afterFw = afterFw;
function onWrite() { /* rien : les services relisent leurs fichiers au démarrage / rechargement */ }

C.nft = (c, args) => {
  const H = c.H, L = c.L; const a = args.slice(); const check = a.includes('-c') || a.includes('--check'); const handles = a.includes('-a'); const rest = a.filter(x => !['-c', '--check', '-a', '-n', '-s'].includes(x));
  if (!isRoot(c)) { c.err('Error: cache initialization failed: Operation not permitted\n'); return 1; }
  if (rest[0] === '-f' || rest[0] === '--file') { const f = rest[1]; const n = node(H, norm(f, c.cwd)); if (!n) { c.err(`Error: Could not process rule: No such file or directory\n${f}\n`); return 1; } const r = nftParse(n.c || '', f); if (r.err) { c.err(r.err.replace(/\n?$/, '\n')); return 1; } if (check) return 0; nftLoadFile(L, H, norm(f, c.cwd)); L.st.nftLoads = (L.st.nftLoads || 0) + 1; afterFw(L, H); return 0; }
  const show = tabs => tabs.map(t => `table ${t.fam} ${t.name} {\n` + t.chains.map(ch => `\tchain ${ch.name} {\n${ch.hook ? `\t\ttype filter hook ${ch.hook} priority filter; policy ${ch.policy};\n` : ''}` + ch.rules.map((r, k) => `\t\t${r.txt}${handles ? ` # handle ${k + 4}` : ''}\n`).join('') + '\t}\n').join('') + '}\n').join('');
  if (rest[0] === 'list') { const tabs = (H.nft || { tables: [] }).tables; if (rest[1] === 'ruleset') { c.out(show(tabs)); return 0; } if (rest[1] === 'tables') { c.out(tabs.map(t => `table ${t.fam} ${t.name}`).join('\n') + (tabs.length ? '\n' : '')); return 0; } if (rest[1] === 'table') { const t = tabs.find(x => x.fam === rest[2] && x.name === rest[3]); if (!t) { c.err(`Error: No such file or directory\nlist table ${rest[2]} ${rest[3]}\n${' '.repeat(11)}${'^'.repeat((rest[3] || '').length)}\n`); return 1; } c.out(show([t])); return 0; } if (rest[1] === 'chain') { const t = tabs.find(x => x.fam === rest[2] && x.name === rest[3]); const ch = t && t.chains.find(x => x.name === rest[4]); if (!ch) { c.err('Error: No such file or directory\n'); return 1; } c.out(show([{ fam: t.fam, name: t.name, chains: [ch] }])); return 0; } }
  if (rest[0] === 'flush' && rest[1] === 'ruleset') { H.nft = null; afterFw(L, H); return 0; }
  if ((rest[0] === 'add' || rest[0] === 'insert') && rest[1] === 'rule') { const [fam, tn, cn] = rest.slice(2, 5); const t = H.nft && H.nft.tables.find(x => x.fam === fam && x.name === tn); const ch = t && t.chains.find(x => x.name === cn); if (!ch) { c.err(`Error: No such file or directory; did you mean table ‘filter’ in family inet?\n${rest.join(' ')}\n`); return 1; } const r = nftRule(rest.slice(5).join(' ')); if (r.err) { const line = rest.join(' '); c.err(`Error: ${r.err}\n${line}\n${' '.repeat(line.length - rest.slice(5).join(' ').length + r.at)}${'^'.repeat(r.len || 1)}\n`); return 1; } if (rest[0] === 'add') ch.rules.push(r); else ch.rules.unshift(r); afterFw(L, H); return 0; }
  if (rest[0] === 'delete' && rest[1] === 'rule') { const [fam, tn, cn, , hd] = rest.slice(2); const t = H.nft && H.nft.tables.find(x => x.fam === fam && x.name === tn); const ch = t && t.chains.find(x => x.name === cn); if (!ch || !ch.rules[+hd - 4]) { c.err('Error: Could not process rule: No such file or directory\n'); return 1; } ch.rules.splice(+hd - 4, 1); afterFw(L, H); return 0; }
  if (rest[0] === 'add' && (rest[1] === 'table' || rest[1] === 'chain')) { c.err('(simulation) crée tables et chaînes dans /etc/nftables.conf, puis nft -f /etc/nftables.conf.\n'); return 1; }
  c.err(`Error: syntax error, unexpected ${rest[0] ? 'string' : 'end of file'}\n${rest.join(' ')}\n^\n`); return 1;
};
C.ufw = (c, args) => {
  const H = c.H, L = c.L; if (!isRoot(c)) { c.err('ERROR: You need to be root to run this script\n'); return 1; }
  const U = H.ufw = H.ufw || { active: false, def: 'deny', rules: [] }; const [verb, ...r] = args;
  const label = x => `${x.port ? (x.port[0] === x.port[1] ? x.port[0] : x.port[0] + ':' + x.port[1]) + (x.proto ? '/' + x.proto : '') : 'Anywhere'}${x.app ? x.app : ''}${x.v6 ? ' (v6)' : ''}`;
  const tbl = (verbose, num) => { const rows = U.rules.map((x, k) => [(num ? `[${lpad(k + 1, 2)}] ` : '') + (x.app || label(x)), (x.act.toUpperCase() + (verbose || num ? ' IN' : '')), x.from === 'any' ? 'Anywhere' + (x.v6 ? ' (v6)' : '') : x.from]); return `To                         Action      From\n--                         ------      ----\n` + rows.map(rw => `${pad(rw[0], 26)} ${pad(rw[1], 11)} ${rw[2]}`).join('\n') + '\n'; };
  switch (verb) {
    case 'status': if (!U.active) { c.out('Status: inactive\n'); return 0; } c.out(`Status: active\n${r[0] === 'verbose' ? `Logging: on (low)\nDefault: ${U.def} (incoming), allow (outgoing), disabled (routed)\nNew profiles: skip\n` : ''}\n${tbl(r[0] === 'verbose', r[0] === 'numbered')}`); return 0;
    case 'enable': { const go = (io) => { U.active = true; (io || c).out('Firewall is active and enabled on system startup\n'); afterFw(L, H); return 0; }; if (!c.interactive) return go(); return { ask: 'Command may disrupt existing ssh connections. Proceed with operation (y|n)? ', cont: (l, io) => /^y/i.test(l) ? go(io) : (io.out('Aborted\n'), 0) }; }
    case 'disable': U.active = false; c.out('Firewall stopped and disabled on system startup\n'); return 0;
    case 'reset': U.rules = []; U.active = false; c.out('Resetting all rules to installed defaults. Proceed with operation (y|n)? y\nBacking up \'user.rules\' to \'/etc/ufw/user.rules.20261207_094712\'\n'); return 0;
    case 'default': { const p = r[0]; if (!['allow', 'deny', 'reject'].includes(p)) { c.err('ERROR: Invalid syntax\n'); return 1; } if ((r[1] || 'incoming') === 'incoming') U.def = p; c.out(`Default ${r[1] || 'incoming'} policy changed to '${p}'\n(be sure to update your rules accordingly)\n`); afterFw(L, H); return 0; }
    case 'app': c.out('Available applications:\n  OpenSSH\n'); return 0;
    case 'allow': case 'deny': case 'reject': case 'limit': {
      const x = { act: verb, from: 'any', port: null, proto: null }; let i = 0;
      if (r[0] && /^(\d+)(?::(\d+))?(?:\/(tcp|udp))?$/.test(r[0])) { const m = /^(\d+)(?::(\d+))?(?:\/(tcp|udp))?$/.exec(r[0]); x.port = [+m[1], +(m[2] || m[1])]; x.proto = m[3] || null; }
      else if (r[0] === 'OpenSSH' || r[0] === 'ssh') { x.port = [22, 22]; x.proto = 'tcp'; if (r[0] === 'OpenSSH') x.app = 'OpenSSH'; }
      else { while (i < r.length) { const k = r[i]; if (k === 'from') { x.from = r[i + 1] === 'any' ? 'any' : r[i + 1]; i += 2; } else if (k === 'to') i += 2; else if (k === 'port') { const pp = r[i + 1].split(':'); x.port = [+pp[0], +(pp[1] || pp[0])]; i += 2; } else if (k === 'proto') { x.proto = r[i + 1]; i += 2; } else if (k === 'in' || k === 'on') i += k === 'on' ? 2 : 1; else { c.err('ERROR: Wrong number of arguments\n'); return 1; } } if (x.from !== 'any' && !/^\d+\.\d+\.\d+\.\d+(\/\d+)?$/.test(x.from)) { c.err('ERROR: Bad source address\n'); return 1; } }
      if (U.rules.some(y => JSON.stringify(y) === JSON.stringify(x))) { c.out('Skipping adding existing rule\n' + (x.from === 'any' ? 'Skipping adding existing rule (v6)\n' : '')); return 0; }
      U.rules.push(x); let out = 'Rule added\n'; if (x.from === 'any') { U.rules.push(Object.assign({}, x, { v6: true })); out += 'Rule added (v6)\n'; } c.out(out); afterFw(L, H); return 0; }
    case 'delete': { if (/^\d+$/.test(r[0] || '')) { const k = +r[0] - 1; const x = U.rules[k]; if (!x) { c.err('ERROR: Could not find rule \'' + r[0] + '\'\n'); return 1; } const go = io => { U.rules.splice(k, 1); (io || c).out('Rule deleted\n'); afterFw(L, H); return 0; }; if (!c.interactive) return go(); return { ask: `Deleting:\n ${x.act} ${x.app || label(x)}${x.from !== 'any' ? ' from ' + x.from : ''}\nProceed with operation (y|n)? `, cont: (l, io) => /^y/i.test(l) ? go(io) : (io.out('Aborted\n'), 0) }; } const before = U.rules.length; const sub = r.join(' '); U.rules = U.rules.filter(x => !(`${x.act} ${label(x).replace(' (v6)', '')}` === sub)); c.out(before !== U.rules.length ? 'Rule deleted\nRule deleted (v6)\n' : 'Could not delete non-existent rule\n'); afterFw(L, H); return 0; }
  }
  c.err(`ERROR: Invalid syntax\n\nUsage: ufw COMMAND\n`); return 1;
};

// ===================================================================== nginx
const NGX = { user: [1, 2], worker_processes: [1, 1], pid: [1, 1], include: [1, 1], error_log: [1, 2], access_log: [1, 9], events: 'b', http: 'b', server: 'b', location: 'b2', upstream: 'b1', types: 'b', worker_connections: [1, 1], multi_accept: [1, 1], sendfile: [1, 1], tcp_nopush: [1, 1], types_hash_max_size: [1, 1], default_type: [1, 1], gzip: [1, 1], ssl_protocols: [1, 9], ssl_prefer_server_ciphers: [1, 1], listen: [1, 9], server_name: [1, 99], root: [1, 1], index: [1, 99], try_files: [2, 99], proxy_pass: [1, 1], proxy_set_header: [2, 2], return: [1, 2], ssl_certificate: [1, 1], ssl_certificate_key: [1, 1], add_header: [2, 3], client_max_body_size: [1, 1], server_tokens: [1, 1], keepalive_timeout: [1, 2], charset: [1, 1], autoindex: [1, 1], deny: [1, 1], allow: [1, 1], alias: [1, 1], expires: [1, 1], rewrite: [2, 3], error_page: [2, 99], load_module: [1, 1], ssl_session_cache: [1, 2], ssl_session_timeout: [1, 1], http2: [1, 1], proxy_read_timeout: [1, 1], log_format: [2, 99] };
function nginxTest(H) {
  const errs = []; const listen = new Set(); const servers = []; let fatal = null;
  const parseFile = (file, ctxStack) => {
    const n = node(H, file); if (!n) { fatal = `nginx: [emerg] open() "${file}" failed (2: No such file or directory)`; return; }
    const src = n.c || ''; let i = 0, line = 1; let toks = []; let tokLine = 1;
    const stack = ctxStack; const cur = () => stack[stack.length - 1];
    while (i <= src.length && !fatal) {
      const ch = src[i];
      if (ch === undefined) break;
      if (ch === '\n') { line++; i++; continue; } if (/\s/.test(ch)) { i++; continue; }
      if (ch === '#') { while (i < src.length && src[i] !== '\n') i++; continue; }
      if (ch === ';' || ch === '{' || ch === '}') {
        if (ch === '}' ) { if (toks.length) { fatal = `nginx: [emerg] unexpected "}" in ${file}:${line}`; return; } if (stack.length <= 1 || stack[stack.length - 1].file !== file && stack.length <= ctxStack.base) { fatal = `nginx: [emerg] unexpected "}" in ${file}:${line}`; return; } stack.pop(); i++; continue; }
        if (!toks.length) { fatal = `nginx: [emerg] unexpected "${ch}" in ${file}:${line}`; return; }
        const [d, ...a] = toks; const spec = cur().d === 'types' ? [1, 99] : NGX[d];
        if (!spec) { fatal = `nginx: [emerg] unknown directive "${d}" in ${file}:${tokLine}`; return; }
        if (ch === '{') { if (typeof spec !== 'string') { fatal = `nginx: [emerg] directive "${d}" has no opening "{" in ${file}:${line}`.replace('has no opening', 'is not terminated by ";"'); return; } const blk = { d, a, file, kids: [] }; cur().kids.push(blk); stack.push(blk); if (d === 'server') servers.push(blk); }
        else { if (typeof spec === 'string') { fatal = `nginx: [emerg] directive "${d}" has no opening "{" in ${file}:${line}`; return; } if (a.length < spec[0] || a.length > spec[1]) { fatal = `nginx: [emerg] invalid number of arguments in "${d}" directive in ${file}:${line}`; return; }
          cur().kids.push({ d, a, file, line });
          if (d === 'include') { const pat = a[0].startsWith('/') ? a[0] : '/etc/nginx/' + a[0]; const fs2 = /[*?]/.test(pat) ? glob(H, pat, '/') : [pat]; const base = stack.length; for (const f of fs2) { if (fatal) return; const sub = stack.slice(); sub.base = base; parseFile(f, sub); if (sub.length !== base && !fatal) fatal = `nginx: [emerg] unexpected end of file, expecting "}" in ${f}:${(node(H, f).c || '').split('\n').length}`; } }
          if (d === 'listen') { const pm = /(\d+)$/.exec(a[0].split(':').pop()); if (pm) listen.add(+pm[1]); }
          if (d === 'ssl_certificate' || d === 'ssl_certificate_key') { if (!node(H, a[0])) { fatal = `nginx: [emerg] cannot load certificate${d.endsWith('key') ? ' key' : ''} "${a[0]}": BIO_new_file() failed (SSL: error:80000002:system library::No such file or directory:calling fopen(${a[0]}, r) error:10000080:BIO routines::no such file)`; return; } } }
        toks = []; i++; continue;
      }
      if (!toks.length) tokLine = line;
      let w = ''; if (ch === '"' || ch === "'") { const e = src.indexOf(ch, i + 1); w = src.slice(i + 1, e); i = e + 1; } else { while (i < src.length && !/[\s;{}]/.test(src[i])) w += src[i++]; }
      toks.push(w);
    }
    if (!fatal && toks.length) fatal = `nginx: [emerg] unexpected end of file, expecting ";" or "}" in ${file}:${line}`;
  };
  const root = { d: 'main', kids: [] }; const st = [root]; st.base = 1; parseFile('/etc/nginx/nginx.conf', st);
  if (!fatal && st.length > 1) fatal = `nginx: [emerg] unexpected end of file, expecting "}" in /etc/nginx/nginx.conf:${(node(H, '/etc/nginx/nginx.conf').c || '').split('\n').length}`;
  if (fatal) return { err: [fatal], listen: [] };
  return { err: null, listen: [...listen].sort((a, b) => a - b), servers };
}
X.nginxTest = nginxTest;
C.nginx = (c, args) => {
  const H = c.H, L = c.L; if (args.includes('-v') || args.includes('-V')) { c.err('nginx version: nginx/1.26.3\n'); return 0; }
  if (args.includes('-t') || args.includes('-T')) { const r = nginxTest(H); const ts = `${fmt.iso(L.now).replace(/-/g, '/')} ${fmt.hms(L.now)}`; const pid = H.nextPid++;
    if (!isRoot(c)) { c.err(`nginx: [alert] could not open error log file: open() "/var/log/nginx/error.log" failed (13: Permission denied)\n`); if (r.err) { c.err(r.err.map(x => x.replace('nginx: [emerg]', `${ts} [emerg] ${pid}#${pid}:`)).join('\n') + '\nnginx: configuration file /etc/nginx/nginx.conf test failed\n'); return 1; } c.err(`${ts} [warn] ${pid}#${pid}: the "user" directive makes sense only if the master process runs with super-user privileges, ignored in /etc/nginx/nginx.conf:1\nnginx: the configuration file /etc/nginx/nginx.conf syntax is ok\n${ts} [emerg] ${pid}#${pid}: open() "/run/nginx.pid" failed (13: Permission denied)\nnginx: configuration file /etc/nginx/nginx.conf test failed\n`); return 1; }
    if (r.err) { c.err(r.err.join('\n') + '\nnginx: configuration file /etc/nginx/nginx.conf test failed\n'); L.st.nginxT = (L.st.nginxT || []).concat({ host: H.name, ok: false }); return 1; }
    c.err('nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful\n'); L.st.nginxT = (L.st.nginxT || []).concat({ host: H.name, ok: true, t: L.now }); if (args.includes('-T')) c.out(`# configuration file /etc/nginx/nginx.conf:\n${H.fs['/etc/nginx/nginx.conf'].c}`); return 0; }
  if (args.includes('-s')) { if (!isRoot(c)) { c.err('nginx: [alert] kill(…, 1) failed (1: Operation not permitted)\n'); return 1; } return C.systemctl(c, ['reload', 'nginx']); }
  c.err('(simulation) lance nginx via systemd : sudo systemctl start nginx\n'); return 1;
};

// ===================================================================== HTTP (curl)
function httpReq(L, H, url, o = {}) {
  const m = /^(?:(https?):\/\/)?([^/:]+)(?::(\d+))?(\/.*)?$/.exec(url); if (!m) return { err: 3, msg: `URL rejected: Malformed input to a URL function` };
  const scheme = m[1] || 'http', host = m[2], port = +(m[3] || (scheme === 'https' ? 443 : 80)), path = m[4] || '/';
  const r = resolve(L, H, host); if (!r) return { err: 6, msg: `Could not resolve host: ${host}` };
  const local = r.ip === '127.0.0.1' || r.ip === H.ip; const T = local ? H : hostByIp(L, r.ip); const ext = !T && extByIp(L, r.ip);
  if (!T && !ext) return { err: 28, msg: `Failed to connect to ${host} port ${port} after 134 ms: Could not connect to server`.replace('134 ms', '133998 ms') };
  if (ext) { if (!(ext.ports || []).includes(port)) return { err: 7, msg: `Failed to connect to ${host} port ${port} after 1 ms: Could not connect to server` }; return { code: 200, head: {}, body: '' }; }
  if (!local) { const v = fwVerdict(L, T, { src: H.ip, proto: 'tcp', dport: port, state: 'new' }); if (v === 'drop') return { err: 28, msg: `Failed to connect to ${host} port ${port} after 133998 ms: Could not connect to server`, drop: true }; if (v === 'reject') return { err: 7, msg: `Failed to connect to ${host} port ${port} after 2 ms: Could not connect to server` }; }
  const p = T.procs.find(x => (x.ports || []).some(pt => pt.port === port && pt.proto === 'tcp' && (pt.addr === '0.0.0.0' || local)));
  if (!p) return { err: 7, msg: `Failed to connect to ${host} port ${port} after 0 ms: Could not connect to server` };
  L.st.http = (L.st.http || []).concat({ from: H.name, to: T.name, port, path, t: L.now });
  if (p.comm === 'gunicorn') return { code: 200, head: { 'Server': 'gunicorn', 'Content-Type': 'application/json' }, body: '{"status":"ok","db":"ok","version":"4.12.0"}\n' };
  if (p.comm === 'python3') return { code: 200, head: { 'Server': 'SimpleHTTP/0.6 Python/3.13.5', 'Content-type': 'text/html; charset=utf-8' }, body: '<!DOCTYPE HTML>\n<html lang="en">\n<head><title>Directory listing for /</title></head>\n<body><h1>Directory listing for /</h1>\n<hr>\n<ul>\n<li><a href="test.html">test.html</a></li>\n</ul>\n<hr>\n</body>\n</html>\n' };
  if (p.comm !== 'nginx') return { err: 52, msg: 'Empty reply from server' };
  if (scheme === 'http' && port === 443) return { code: 400, head: { Server: 'nginx/1.26.3', 'Content-Type': 'text/html' }, body: '<html>\r\n<head><title>400 The plain HTTP request was sent to HTTPS port</title></head>\r\n<body>\r\n<center><h1>400 Bad Request</h1></center>\r\n<center>The plain HTTP request was sent to HTTPS port</center>\r\n<hr><center>nginx/1.26.3</center>\r\n</body>\r\n</html>\r\n' };
  const t = nginxTest(T); const srv = (t.servers || []).filter(s => s.kids.some(k => k.d === 'listen' && new RegExp('(^|:)' + port + '$').test(k.a[0])));
  const named = srv.find(s => s.kids.some(k => k.d === 'server_name' && k.a.includes(host))) || srv.find(s => s.kids.some(k => k.d === 'listen' && k.a.includes('default_server'))) || srv[0];
  const pageErr = (code, txt) => ({ code, head: { Server: 'nginx/1.26.3', 'Content-Type': 'text/html' }, body: `<html>\r\n<head><title>${code} ${txt}</title></head>\r\n<body>\r\n<center><h1>${code} ${txt}</h1></center>\r\n<hr><center>nginx/1.26.3</center>\r\n</body>\r\n</html>\r\n` });
  if (!named) return pageErr(404, 'Not Found');
  const ret = named.kids.find(k => k.d === 'return'); if (ret) { const loc2 = (ret.a[1] || '').replace('$host', host).replace('$request_uri', path).replace('$server_name', host); return { code: +ret.a[0], head: { Server: 'nginx/1.26.3', 'Content-Type': 'text/html', Location: loc2 }, body: '' }; }
  const locs = named.kids.filter(k => k.d === 'location').sort((a, b) => b.a[b.a.length - 1].length - a.a[a.a.length - 1].length); const lc = locs.find(l => path.startsWith(l.a[l.a.length - 1]));
  const pp = lc && lc.kids.find(k => k.d === 'proxy_pass');
  if (pp) { const pm = /:(\d+)/.exec(pp.a[0]); const up = T.procs.find(x => (x.ports || []).some(pt => pt.port === +(pm ? pm[1] : 80))); if (!up) { T.fs['/var/log/nginx/error.log'] && (T.fs['/var/log/nginx/error.log'].c += `${fmt.iso(L.now).replace(/-/g, '/')} ${fmt.hms(L.now)} [error] 715#715: *${hash(String(L.now)) % 999} connect() failed (111: Connection refused) while connecting to upstream, client: ${H.ip === T.ip ? '127.0.0.1' : H.ip}, server: ${host}, request: "GET ${path} HTTP/1.1", upstream: "${pp.a[0]}${path}", host: "${host}"\n`); return pageErr(502, 'Bad Gateway'); } return { code: 200, head: { Server: 'nginx/1.26.3', 'Content-Type': 'application/json' }, body: '{"status":"ok","db":"ok","version":"4.12.0"}\n' }; }
  const rootD = ((lc && lc.kids.find(k => k.d === 'root')) || named.kids.find(k => k.d === 'root') || { a: ['/var/www/html'] }).a[0];
  const idx = (named.kids.find(k => k.d === 'index') || { a: ['index.html'] }).a; const fp = path.endsWith('/') ? idx.map(i => rootD + path + i).find(f => node(T, f)) : rootD + path;
  if (!fp || !node(T, fp)) return pageErr(path.endsWith('/') && node(T, rootD + path) ? 403 : 404, path.endsWith('/') && node(T, rootD + path) ? 'Forbidden' : 'Not Found');
  if (!can(T, 'www-data', real(T, fp), 'r') || !traverse(T, 'www-data', fp)) return pageErr(403, 'Forbidden');
  const n = node(T, fp); return { code: 200, head: { Server: 'nginx/1.26.3', 'Content-Type': 'text/html', 'Content-Length': fsz(n), 'Last-Modified': new Date(n.mt).toUTCString(), 'Connection': 'keep-alive', 'ETag': `"${(Math.floor(n.mt / 1000)).toString(16)}-${fsz(n).toString(16)}"`, 'Accept-Ranges': 'bytes' }, body: n.c || '' };
}
X.httpReq = httpReq;
const REASON = { 200: 'OK', 301: 'Moved Permanently', 302: 'Found', 400: 'Bad Request', 403: 'Forbidden', 404: 'Not Found', 502: 'Bad Gateway' };
C.curl = (c, args) => {
  let head = false, silent = false, outF = null, wfmt = null, url = null, follow = false, verbose = false, failS = false;
  for (let i = 0; i < args.length; i++) { const a = args[i]; if (a === '-I' || a === '--head') head = true; else if (a === '-s' || a === '--silent') silent = true; else if (a === '-o' || a === '--output') outF = args[++i]; else if (a === '-w' || a === '--write-out') wfmt = args[++i]; else if (a === '-L' || a === '--location') follow = true; else if (a === '-v' || a === '--verbose') verbose = true; else if (a === '-f' || a === '--fail') failS = true; else if (a === '-k' || a === '--insecure' || a === '-S' || a === '--show-error') {} else if (a === '-m' || a === '--max-time' || a === '--connect-timeout' || a === '-H' || a === '-X' || a === '-d' || a === '-u') i++; else if (/^-[sSIkLfv]+$/.test(a)) { if (a.includes('s')) silent = true; if (a.includes('I')) head = true; if (a.includes('L')) follow = true; if (a.includes('v')) verbose = true; if (a.includes('f')) failS = true; } else url = a; }
  if (!url) { c.err("curl: try 'curl --help' or 'curl --manual' for more information\n"); return 2; }
  let r = httpReq(c.L, c.H, url); let hops = 0; while (follow && r.code >= 300 && r.code < 400 && r.head.Location && hops++ < 5) r = httpReq(c.L, c.H, r.head.Location);
  if (r.err) { if (!silent || args.includes('-S') || /S/.test(args.join(''))) c.err(`curl: (${r.err}) ${r.msg}\n`); if (wfmt) c.out(wfmt.replace('%{http_code}', '000').replace(/\\n/g, '\n')); return r.err; }
  if (verbose) c.err(`* Host ${url.replace(/^https?:\/\//, '').split('/')[0]} was resolved.\n*   Trying ${url}...\n* Connected\n> GET ${(/\/\/[^/]+(\/.*)$/.exec(url) || [0, '/'])[1]} HTTP/1.1\n> User-Agent: curl/8.14.1\n> Accept: */*\n>\n< HTTP/1.1 ${r.code} ${REASON[r.code] || ''}\n`);
  const hdr = `HTTP/1.1 ${r.code} ${REASON[r.code] || ''}\n` + Object.entries(Object.assign({ Server: r.head.Server, Date: new Date(c.L.now).toUTCString() }, r.head)).filter(([k, v]) => v != null).map(([k, v]) => `${k}: ${v}`).filter((v, i, a) => a.indexOf(v) === i).join('\n') + '\n\n';
  if (failS && r.code >= 400) { if (!silent) c.err(`curl: (22) The requested URL returned error: ${r.code}\n`); if (wfmt) c.out(wfmt.replace('%{http_code}', r.code).replace(/\\n/g, '\n')); return 22; }
  const payload = head ? hdr : r.body;
  if (outF) { const w = openWriter(c, outF, false); if (w.err) { c.err(`curl: (23) Failure writing output to destination\n`); return 23; } w.write(payload); w.close(); } else c.out(payload);
  if (wfmt) c.out(wfmt.replace('%{http_code}', r.code).replace(/\\n/g, '\n'));
  return 0;
};
C.wget = (c) => { c.err('bash: wget: command not found\n'); return 127; };

// ===================================================================== réseau : ip, ss, ping, dig, host, nc
C.ip = (c, args) => {
  const H = c.H; const a = args.filter(x => !/^-(4|6|c|color)/.test(x) || x === '-br'); const br = a.includes('-br'); const w = a.filter(x => x !== '-br'); const obj = w[0] || '';
  const mac = H.mac;
  if (/^a(d(dr?)?)?$|^address$/.test(obj) || (!obj && false)) { if (br) { c.out(`lo               UNKNOWN        127.0.0.1/8 ::1/128 \neth0             UP             ${H.ip}/24 fe80::215:5dff:fe0a:${H.ip.split('.').pop()}/64 \n`); return 0; }
    c.out(`1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n    inet 127.0.0.1/8 scope host lo\n       valid_lft forever preferred_lft forever\n    inet6 ::1/128 scope host noprefixroute \n       valid_lft forever preferred_lft forever\n2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc mq state UP group default qlen 1000\n    link/ether ${mac} brd ff:ff:ff:ff:ff:ff\n    altname enx${mac.replace(/:/g, '')}\n    inet ${H.ip}/24 brd ${H.ip.replace(/\d+$/, '255')} scope global eth0\n       valid_lft forever preferred_lft forever\n    inet6 fe80::215:5dff:fe0a:${H.ip.split('.').pop()}/64 scope link proto kernel_ll \n       valid_lft forever preferred_lft forever\n`); return 0; }
  if (/^r(o(u(te?)?)?)?$/.test(obj)) { c.out(`default via ${H.gw} dev eth0 proto static \n${H.ip.replace(/\d+$/, '0')}/24 dev eth0 proto kernel scope link src ${H.ip} \n`); return 0; }
  if (/^l(i(nk?)?)?$/.test(obj)) { c.out(`1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN mode DEFAULT group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n2: eth0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc mq state UP mode DEFAULT group default qlen 1000\n    link/ether ${mac} brd ff:ff:ff:ff:ff:ff\n`); return 0; }
  if (/^n(e(i(gh?)?)?)?$/.test(obj)) { c.out(`${H.gw} dev eth0 lladdr 00:1b:17:00:01:10 REACHABLE\n`); return 0; }
  c.err(`Object "${obj}" is unknown, try "ip help".\n`); return 255;
};
C.ifconfig = (c) => notFound(c, 'ifconfig');
C.netstat = (c) => notFound(c, 'netstat');
C.ss = (c, args) => {
  const H = c.H; const f = args.join('').replace(/-/g, ''); const tcp = f.includes('t') || !/[tu]/.test(f), udp = f.includes('u'), lis = f.includes('l'), proc = f.includes('p'), num = f.includes('n'), all = f.includes('a');
  const rows = [];
  for (const p of H.procs) for (const pt of p.ports || []) { if ((pt.proto === 'tcp' && !tcp) || (pt.proto === 'udp' && !udp)) continue; const nm = num ? pt.port : ({ 22: 'ssh', 80: 'http', 443: 'https', 161: 'snmp' }[pt.port] || pt.port); rows.push({ st: pt.proto === 'udp' ? 'UNCONN' : 'LISTEN', proto: pt.proto, rq: 0, sq: pt.proto === 'udp' ? 0 : (p.comm === 'nginx' ? 511 : p.comm === 'gunicorn' ? 2048 : 128), la: `${pt.addr}:${nm}`, pa: '0.0.0.0:*', pr: `users:((${H.procs.filter(q => q.comm === p.comm && (q.ports || []).some(x => x.port === pt.port) || (q.ppid === p.pid && q.comm === p.comm)).map(q => `"${q.comm}",pid=${q.pid},fd=${3 + hash(q.comm) % 5}`).map(s => '(' + s + ')').join(',').replace(/^\(|\)$/g, '')}))` }); }
  if (!lis || all) for (const S of c.L.sessions || []) if (S.home === H.name && S.via && !S.console && tcp) rows.push({ st: 'ESTAB', proto: 'tcp', rq: 0, sq: 0, la: `${H.ip}:${num ? 22 : 'ssh'}`, pa: `${c.L.H[S.via].ip}:5${hash(S.home) % 9000 + 1000}`, pr: `users:(("sshd-session",pid=${4100 + hash(S.home) % 90},fd=7))` });
  const sel = rows.filter(r => lis ? r.st !== 'ESTAB' || all : r.st === 'ESTAB' || all);
  const showP = proc && isRoot(c);
  // format d'iproute2 6.x : files d'attente alignées à gauche, adresse alignée à droite sur le « : », port à gauche
  const sp = a => { const k = a.lastIndexOf(':'); return [a.slice(0, k), a.slice(k + 1)]; };
  const la = sel.map(r => sp(r.la)), pa = sel.map(r => sp(r.pa));
  const wla = Math.max(13, ...la.map(x => x[0].length)), wlp = Math.max(4, ...la.map(x => x[1].length)), wpa = Math.max(13, ...pa.map(x => x[0].length)), wpp = Math.max(4, ...pa.map(x => x[1].length));
  const hd = `${udp && tcp ? 'Netid ' : ''}${pad('State', 6)} Recv-Q Send-Q ${lpad('Local Address', wla)}:${pad('Port', wlp)} ${lpad('Peer Address', wpa)}:${pad('Port', wpp)}${proc ? 'Process' : ''}`;
  c.out(hd.trimEnd() + '\n' + sel.map((r, k) => `${udp && tcp ? pad(r.proto, 5) + ' ' : ''}${pad(r.st, 6)} ${pad(r.rq, 6)} ${pad(r.sq, 6)} ${lpad(la[k][0], wla)}:${pad(la[k][1], wlp)} ${lpad(pa[k][0], wpa)}:${pad(pa[k][1], wpp)}${showP ? ' ' + r.pr : ''}`.trimEnd()).join('\n') + (sel.length ? '\n' : ''));
  return 0;
};
C.ping = (c, args) => {
  const o = opts(args, 'cWi'); const n = +(o.v.c || 4); const host = o.args[0]; const H = c.H, L = c.L;
  if (!host) { c.err('ping: usage error: Destination address required\n'); return 1; }
  const r = resolve(L, H, host); if (!r) { c.err(`ping: ${host}: ${dnsQuery(L, H, host).err ? 'Temporary failure in name resolution' : 'Name or service not known'}\n`); return 2; }
  const local = r.ip === '127.0.0.1' || r.ip === H.ip; const T = local ? H : hostByIp(L, r.ip); const ext = extByIp(L, r.ip);
  const ok = local || (T && fwVerdict(L, T, { src: H.ip, proto: 'icmp', state: 'new' }) === 'accept') || (ext && ext.icmp);
  const lbl = r.name !== r.ip ? `${r.name} (${r.ip})` : r.ip;
  let out = `PING ${r.name} (${r.ip}) 56(84) bytes of data.\n`; const times = [];
  for (let k = 1; k <= n; k++) { if (ok) { const t = local ? 0.03 + (k % 3) / 100 : 0.3 + (hash(host + k) % 30) / 100; times.push(t); out += `64 bytes from ${lbl}: icmp_seq=${k} ttl=${local ? 64 : 64} time=${t.toFixed(3)} ms\n`; } }
  out += `\n--- ${r.name} ping statistics ---\n${n} packets transmitted, ${times.length} received, ${ok ? '0' : '100'}% packet loss, time ${(n - 1) * 1001 + 2}ms\n`;
  if (ok) out += `rtt min/avg/max/mdev = ${Math.min(...times).toFixed(3)}/${(times.reduce((a, b) => a + b, 0) / n).toFixed(3)}/${Math.max(...times).toFixed(3)}/0.019 ms\n`;
  c.out(out); if (!o.v.c && c.tty) c.err('(simulation : ping s\'arrête après 4 paquets ; sur un vrai serveur, Ctrl+C. Pense à -c 4.)\n');
  return ok ? 0 : 1;
};
C.dig = (c, args) => {
  const H = c.H, L = c.L; const short = args.includes('+short'); let srv = null; const names = []; let type = 'A';
  for (const a of args) { if (a.startsWith('@')) srv = a.slice(1); else if (a.startsWith('+')) {} else if (/^(A|AAAA|MX|NS|TXT|PTR|SOA|CNAME|ANY)$/i.test(a)) type = a.toUpperCase(); else names.push(a); }
  const q = names[0] || '.'; const rc = resolvConf(H); const ns = srv || rc.ns[0];
  const reach = L.dnsServers.includes(ns);
  if (!reach) { if (short) { c.out(`;; communications error to ${ns}#53: timed out\n;; communications error to ${ns}#53: timed out\n;; communications error to ${ns}#53: timed out\n`); return 9; } c.out(`;; communications error to ${ns}#53: timed out\n;; communications error to ${ns}#53: timed out\n;; communications error to ${ns}#53: timed out\n\n; <<>> DiG 9.20.15-1~deb13u1-Debian <<>> ${args.join(' ')}\n;; global options: +cmd\n;; no servers could be reached\n`); return 9; }
  const fq = (q.endsWith('.') ? q.slice(0, -1) : q).toLowerCase(); const ip = L.dns[fq];
  if (short) { if (ip && type === 'A') c.out(ip + '\n'); return 0; }
  c.out(`\n; <<>> DiG 9.20.15-1~deb13u1-Debian <<>> ${args.join(' ')}\n;; global options: +cmd\n;; Got answer:\n;; ->>HEADER<<- opcode: QUERY, status: ${ip ? 'NOERROR' : 'NXDOMAIN'}, id: ${hash(q) % 65535}\n;; flags: qr ${ip ? 'aa ' : ''}rd ra; QUERY: 1, ANSWER: ${ip && type === 'A' ? 1 : 0}, AUTHORITY: ${ip ? 0 : 1}, ADDITIONAL: 1\n\n;; OPT PSEUDOSECTION:\n; EDNS: version: 0, flags:; udp: 1232\n;; QUESTION SECTION:\n;${fq}.\t\t\tIN\t${type}\n\n${ip && type === 'A' ? `;; ANSWER SECTION:\n${fq}.\t3600\tIN\tA\t${ip}\n\n` : !ip ? (/(^|\.)aurora-sport\.fr$/.test(fq) ? `;; AUTHORITY SECTION:\naurora-sport.fr.\t3600\tIN\tSOA\tdc01.aurora-sport.fr. hostmaster.aurora-sport.fr. 2026120701 900 600 86400 3600\n\n` : `;; AUTHORITY SECTION:\n.\t\t\t86400\tIN\tSOA\ta.root-servers.net. nstld.verisign-grs.com. 2026120700 1800 900 604800 86400\n\n`) : ''};; Query time: 1 msec\n;; SERVER: ${ns}#53(${ns}) (UDP)\n;; WHEN: ${fmt.date(L.now).replace(/  ?(\d) /, ' 0$1 ')}\n;; MSG SIZE  rcvd: ${ip ? 65 : 112}\n\n`);
  return 0;
};
C.host = (c, args) => { const r = dnsQuery(c.L, c.H, args[0] || ''); if (r.err) { c.out(`;; communications error to ${r.ns}#53: timed out\n;; no servers could be reached\n`); return 1; } if (!r.ip) { c.out(`Host ${args[0]} not found: 3(NXDOMAIN)\n`); return 1; } c.out(`${r.name} has address ${r.ip}\n`); return 0; };
C.nslookup = (c, args) => { const r = dnsQuery(c.L, c.H, args[0] || ''); const ns = resolvConf(c.H).ns[0]; if (r.err) { c.out(`;; communications error to ${ns}#53: timed out\n;; no servers could be reached\n\n`); return 1; } c.out(`Server:\t\t${ns}\nAddress:\t${ns}#53\n\n${r.ip ? `Name:\t${r.name}\nAddress: ${r.ip}\n` : `** server can't find ${args[0]}: NXDOMAIN\n`}\n`); return r.ip ? 0 : 1; };
C.nc = (c, args) => { const o = opts(args, 'w'); const [host, port] = o.args; const H = c.H, L = c.L; if (!o.f.has('z')) { c.err('(simulation) utilise nc -zv hôte port pour tester un port.\n'); return 1; } const r = resolve(L, H, host); if (!r) { c.err(`nc: getaddrinfo for host "${host}" port ${port}: Name or service not known\n`); return 1; } const local = r.ip === H.ip || r.ip === '127.0.0.1'; const T = local ? H : hostByIp(L, r.ip); const ext = extByIp(L, r.ip); const pn = { 22: 'ssh', 80: 'http', 443: 'https', 5432: 'postgresql', 161: 'snmp', 8080: 'http-alt' }[port] || '*';
  let v = 'accept'; if (T && !local) v = fwVerdict(L, T, { src: H.ip, proto: o.f.has('u') ? 'udp' : 'tcp', dport: +port, state: 'new' });
  const open = T ? T.procs.some(p => (p.ports || []).some(pt => pt.port === +port && (pt.addr === '0.0.0.0' || local))) : ext && (ext.ports || []).includes(+port);
  if (v === 'drop' || (!T && !ext)) { c.err(`nc: connect to ${host} (${r.ip}) port ${port} (${o.f.has('u') ? 'udp' : 'tcp'}) timed out: Operation now in progress\n`); return 1; }
  if (v === 'reject' || !open) { c.err(`nc: connect to ${host} (${r.ip}) port ${port} (${o.f.has('u') ? 'udp' : 'tcp'}) failed: Connection refused\n`); return 1; }
  c.err(`Connection to ${host} (${r.ip}) ${port} port [${o.f.has('u') ? 'udp' : 'tcp'}/${pn}] succeeded!\n`); return 0; };

// ===================================================================== OpenSSH : configuration serveur
const SSHD_KW = { port: '22', addressfamily: 'any', listenaddress: '[::]:22', hostkey: '/etc/ssh/ssh_host_ed25519_key', syslogfacility: 'AUTH', loglevel: 'INFO', logingracetime: '120', permitrootlogin: 'without-password', strictmodes: 'yes', maxauthtries: '6', maxsessions: '10', pubkeyauthentication: 'yes', authorizedkeysfile: '.ssh/authorized_keys .ssh/authorized_keys2', hostbasedauthentication: 'no', ignorerhosts: 'yes', passwordauthentication: 'yes', permitemptypasswords: 'no', kbdinteractiveauthentication: 'yes', challengeresponseauthentication: 'yes', kerberosauthentication: 'no', gssapiauthentication: 'no', usepam: 'no', allowagentforwarding: 'yes', allowtcpforwarding: 'yes', gatewayports: 'no', x11forwarding: 'no', printmotd: 'yes', printlastlog: 'yes', tcpkeepalive: 'yes', permituserenvironment: 'no', compression: 'yes', clientaliveinterval: '0', clientalivecountmax: '3', usedns: 'no', maxstartups: '10:30:100', permittunnel: 'no', banner: 'none', acceptenv: '', subsystem: '', allowusers: '', allowgroups: '', denyusers: '', denygroups: '', authenticationmethods: 'any', include: '', match: '', pidfile: '/run/sshd.pid', debianbanner: 'yes' };
const YESNO = new Set(['strictmodes', 'pubkeyauthentication', 'passwordauthentication', 'permitemptypasswords', 'kbdinteractiveauthentication', 'challengeresponseauthentication', 'usepam', 'x11forwarding', 'printmotd', 'printlastlog', 'tcpkeepalive', 'allowagentforwarding', 'hostbasedauthentication', 'ignorerhosts', 'usedns', 'gssapiauthentication', 'kerberosauthentication', 'debianbanner']);
function sshdEff(H) {
  const eff = {}; const errs = []; const multi = { port: [], acceptenv: [], subsystem: [], hostkey: [], allowusers: [], allowgroups: [] }; let inMatch = false;
  const walk = (f, depth) => {
    const n = node(H, f); if (!n) { if (depth === 0) errs.push(`${f}: No such file or directory`); return; }
    lines(n.c || '').forEach((raw, i) => { const l = raw.trim(); if (!l || l.startsWith('#')) return; const m = /^(\S+)\s*(?:=\s*|\s+)?(.*)$/.exec(l); const kw = m[1].toLowerCase(); const v = m[2].trim();
      if (!(kw in SSHD_KW)) { errs.push(`${f}: line ${i + 1}: Bad configuration option: ${m[1]}`); return; }
      if (kw === 'match') { inMatch = true; return; } if (inMatch) return;
      if (kw === 'include') { for (const pat of v.split(/\s+/)) { const ps = pat.startsWith('/') ? pat : '/etc/ssh/' + pat; const fs2 = /[*?]/.test(ps) ? glob(H, ps, '/').sort() : [ps]; fs2.forEach(x => walk(x, depth + 1)); } return; }
      if (!v) { errs.push(`${f} line ${i + 1}: ${m[1]} missing argument.`); return; }
      if (YESNO.has(kw) && !/^(yes|no)$/.test(v)) { errs.push(`${f} line ${i + 1}: unsupported option "${v}".`); return; }
      if (kw === 'permitrootlogin' && !/^(yes|no|prohibit-password|without-password|forced-commands-only)$/.test(v)) { errs.push(`${f} line ${i + 1}: unsupported option "${v}".`); return; }
      if (kw === 'port' && !/^\d+$/.test(v)) { errs.push(`${f} line ${i + 1}: Badly formatted port number.`); return; }
      if (multi[kw]) { if (kw === 'port' && eff.__portFrom && eff.__portFrom !== f) return; eff.__portFrom = eff.__portFrom || (kw === 'port' ? f : null); multi[kw].push(...v.split(/\s+/)); return; }
      if (eff[kw] == null) eff[kw] = v === 'prohibit-password' ? 'without-password' : v; });
  };
  walk('/etc/ssh/sshd_config', 0);
  const o = {}; for (const k of Object.keys(SSHD_KW)) o[k] = eff[k] != null ? eff[k] : SSHD_KW[k];
  o.port = multi.port.length ? multi.port : ['22']; o.allowusers = multi.allowusers; o.allowgroups = multi.allowgroups; o.acceptenv = multi.acceptenv; o.subsystem = multi.subsystem;
  o.errs = errs; return o;
}
function sshdTest(H) { const e = sshdEff(H); if (e.errs.length) { const bad = e.errs.filter(x => /Bad configuration option/.test(x)); return { err: e.errs.join('\n') + (bad.length ? `\n${bad[0].split(':')[0]}: terminating, ${bad.length} bad configuration options` : '') }; } if (!H.fs['/etc/ssh/ssh_host_ed25519_key']) return { err: 'sshd: no hostkeys available -- exiting.' }; return { ok: true }; }
X.sshdEff = sshdEff; X.sshdTest = sshdTest;
C.sshd = (c, args) => {
  const H = c.H; if (args.includes('-t') || args.includes('-T')) {
    if (!isRoot(c)) { c.err(`sshd: no hostkeys available -- exiting.\n`); return 1; }
    const t = sshdTest(H); c.L.st.sshdT = (c.L.st.sshdT || []).concat({ host: H.name, ok: !t.err, t: c.L.now });
    if (t.err) { c.err(t.err + '\n'); return 255; }
    if (args.includes('-T')) { const e = sshdEff(H); const ord = ['port', 'addressfamily', 'listenaddress', 'usepam', 'logingracetime', 'x11forwarding', 'strictmodes', 'maxauthtries', 'maxsessions', 'pubkeyauthentication', 'passwordauthentication', 'kbdinteractiveauthentication', 'hostbasedauthentication', 'permitemptypasswords', 'permitrootlogin', 'printmotd', 'printlastlog', 'tcpkeepalive', 'allowagentforwarding', 'allowtcpforwarding', 'gatewayports', 'permittunnel', 'clientaliveinterval', 'clientalivecountmax', 'maxstartups', 'authorizedkeysfile', 'authenticationmethods', 'syslogfacility', 'loglevel', 'pidfile', 'usedns', 'compression', 'debianbanner'];
      let o = ''; for (const k of ord) { if (k === 'port') { for (const p of e.port) o += `port ${p}\n`; continue; } if (k === 'listenaddress') { o += `listenaddress [::]:${e.port[0]}\nlistenaddress 0.0.0.0:${e.port[0]}\n`; continue; } o += `${k} ${e[k]}\n`; }
      if (e.allowusers.length) o += `allowusers ${e.allowusers.join(' ')}\n`; if (e.allowgroups.length) o += `allowgroups ${e.allowgroups.join(' ')}\n`; o += `hostkey /etc/ssh/ssh_host_rsa_key\nhostkey /etc/ssh/ssh_host_ecdsa_key\nhostkey /etc/ssh/ssh_host_ed25519_key\nkexalgorithms mlkem768x25519-sha256,sntrup761x25519-sha512,sntrup761x25519-sha512@openssh.com,curve25519-sha256,curve25519-sha256@libssh.org\n${e.acceptenv.map(x => 'acceptenv ' + x).join('\n')}\nsubsystem sftp /usr/lib/openssh/sftp-server\n`;
      c.out(o); }
    return 0; }
  if (args.includes('-V')) { c.err('OpenSSH_10.0p2 Debian-7, OpenSSL 3.5.4 30 Sep 2025\n'); return 0; }
  c.err('(simulation) sshd est géré par systemd : sudo systemctl status ssh\n'); return 1;
};
// ===================================================================== clés et connexions SSH
const keyLine = (seed, comment) => `ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI${fakeB64(seed, 43)} ${comment}`;
const fpr = seed => 'SHA256:' + fakeB64(seed + 'fp', 43);
C['ssh-keygen'] = (c, args) => {
  const H = c.H; const o = opts(args, 'tCfNbFRl'); const home = getVar(c.ctx, 'HOME');
  if (o.f.has('l') || o.v.l) { const f = o.v.f || o.v.l; const r = readFile(c, f); if (r.err) { c.err(`${f}: ${r.err === 'No such file or directory' ? 'No such file or directory' : r.err}\n`); return 255; } const k = (r.c.trim().split(/\s+/)); c.out(`256 ${fpr(k[1] || '')} ${k.slice(2).join(' ') || 'no comment'} (ED25519)\n`); return 0; }
  if (o.v.R) { c.out(`# Host ${o.v.R} found: line 1\n${home}/.ssh/known_hosts updated.\nOriginal contents retained as ${home}/.ssh/known_hosts.old\n`); const n = H.fs[home + '/.ssh/known_hosts']; if (n) n.c = n.c.split('\n').filter(l => !l.startsWith(o.v.R + ' ') && !l.startsWith(o.v.R + ',')).join('\n'); return 0; }
  const type = (o.v.t || 'ed25519').toLowerCase(); if (!['ed25519', 'rsa', 'ecdsa'].includes(type)) { c.err(`unknown key type ${type}\n`); return 1; }
  if (type === 'rsa' && o.v.b && +o.v.b < 3072) { /* accepté */ }
  const comment = o.v.C != null ? o.v.C : `${c.user}@${H.name}`;
  const def = `${home}/.ssh/id_${type}`;
  const make = (f, io) => { const w = io || c; const p = norm(f, c.cwd); const d = dirname(p); if (!node(H, d)) { if (d === home + '/.ssh') { mkfile(c, d, null, true).m = 0o700; w.out(`Created directory '${d}'.\n`); } else { w.out(`Saving key "${f}" failed: No such file or directory\n`); return 1; } }
    if (!can(H, c.user, real(H, d), 'w')) { w.out(`Saving key "${f}" failed: Permission denied\n`); return 1; }
    const seed = H.name + c.user + f + c.L.now; const u = pw(H, c.user);
    H.fs[p] = { t: 'f', m: 0o600, u: u.uid, g: u.gid, c: `-----BEGIN OPENSSH PRIVATE KEY-----\n${fakeB64(seed + 'priv', 70)}\n${fakeB64(seed + 'priv2', 70)}\n${fakeB64(seed + 'priv3', 70)}\n-----END OPENSSH PRIVATE KEY-----\n`, mt: c.L.now, keySeed: seed };
    H.fs[p + '.pub'] = { t: 'f', m: 0o644, u: u.uid, g: u.gid, c: keyLine(seed, comment) + '\n', mt: c.L.now };
    w.out(`Your identification has been saved in ${f}\nYour public key has been saved in ${f}.pub\nThe key fingerprint is:\n${fpr(seed)} ${comment}\nThe key's randomart image is:\n+--[ED25519 256]--+\n|      .o+=*B=.   |\n|     . +=*oo+.   |\n|      ..=E=+ .   |\n|       .o+=o.    |\n|        So=o     |\n|       . *.+.    |\n|        + o.o    |\n|       . . +.    |\n|          o.     |\n+----[SHA256]-----+\n`.replace('ED25519 256', type === 'rsa' ? 'RSA ' + (o.v.b || 3072) : type === 'ecdsa' ? 'ECDSA 256' : 'ED25519 256'));
    c.L.st.keys = (c.L.st.keys || []).concat({ host: H.name, user: c.user, f: p, pass: !!o.pass }); return 0; };
  c.out(`Generating public/private ${type} key pair.\n`);
  const afterFile = (f) => { const p = norm(f, c.cwd); const askPass = io => { if (o.v.N != null) return make(f, io); if (!c.interactive) return make(f, io); return { ask: `Enter passphrase for "${f}" (empty for no passphrase): `, secret: true, cont: (p1) => { o.pass = !!p1; return { ask: 'Enter same passphrase again: ', secret: true, cont: (p2, io2) => { if (p1 !== p2) { io2.out('Passphrases do not match.  Try again.\n'); return 1; } return make(f, io2); } }; } }; };
    if (H.fs[p]) { if (!c.interactive) { c.out(`${f} already exists.\nOverwrite (y/n)? `); return 1; } return { ask: `${f} already exists.\nOverwrite (y/n)? `, cont: (yn, io) => /^y/i.test(yn) ? askPass(io) : 1 }; }
    return askPass(); };
  if (o.v.f) return afterFile(o.v.f);
  if (!c.interactive) return afterFile(def);
  return { ask: `Enter file in which to save the key (${def}): `, cont: (l) => afterFile(l.trim() || def) };
};
function identities(H, user, explicit) { const home = (pw(H, user) || {}).home; const fs2 = explicit ? [explicit] : ['id_ed25519', 'id_ecdsa', 'id_rsa'].map(k => home + '/.ssh/' + k); return fs2.map(f => ({ f, n: H.fs[f], pub: H.fs[f + '.pub'] })).filter(x => x.n); }
function authKeysOk(T, user) { const u = pw(T, user); if (!u) return { ok: false }; const h = T.fs[u.home], d = T.fs[u.home + '/.ssh'], ak = T.fs[u.home + '/.ssh/authorized_keys']; if (!ak) return { ok: false, none: true };
  const bad = (n, p) => n && ((n.u !== u.uid && n.u !== 0) || (n.m & 0o022)) ? p : null;
  const b = bad(h, u.home) || bad(d, u.home + '/.ssh') || bad(ak, u.home + '/.ssh/authorized_keys');
  return { ok: !b, bad: b, keys: lines(ak.c || '').map(l => l.trim().split(/\s+/)[1]).filter(Boolean) }; }
function sshReach(c, target, o) {
  const H = c.H, L = c.L; let host = target.includes('@') ? target.split('@')[1] : target;
  const r = resolve(L, H, host); if (!r) return { err: `ssh: Could not resolve hostname ${host}: ${dnsQuery(L, H, host).err ? 'Temporary failure in name resolution' : 'Name or service not known'}`, code: 255 };
  const T = r.ip === '127.0.0.1' || r.ip === H.ip ? H : hostByIp(L, r.ip); const port = +(o.p || 22);
  if (!T) return { err: `ssh: connect to host ${host} port ${port}: ${extByIp(L, r.ip) ? 'Connection refused' : 'Connection timed out'}`, code: 255 };
  if (T !== H) { const v = fwVerdict(L, T, { src: H.ip, proto: 'tcp', dport: port, state: 'new' }); if (v === 'drop') return { err: `ssh: connect to host ${host} port ${port}: Connection timed out`, code: 255 }; if (v === 'reject') return { err: `ssh: connect to host ${host} port ${port}: Connection refused`, code: 255 }; }
  if (!T.procs.some(p => p.comm === 'sshd' && (p.ports || []).some(pt => pt.port === port))) return { err: `ssh: connect to host ${host} port ${port}: Connection refused`, code: 255 };
  return null;
}
function sshConnect(c, target, o) {
  // renvoie { ok, T, user, method } ou { err, code } ou { ask }
  const H = c.H, L = c.L; let user = c.user, host = target; if (target.includes('@')) [user, host] = target.split('@');
  const r = resolve(L, H, host); if (!r) return { err: `ssh: Could not resolve hostname ${host}: ${dnsQuery(L, H, host).err ? 'Temporary failure in name resolution' : 'Name or service not known'}`, code: 255 };
  const T = r.ip === '127.0.0.1' || r.ip === H.ip ? H : hostByIp(L, r.ip); const port = +(o.p || 22);
  if (!T) return { err: `ssh: connect to host ${host} port ${port}: ${extByIp(L, r.ip) ? 'Connection refused' : 'Connection timed out'}`, code: 255 };
  if (T !== H) { const v = fwVerdict(L, T, { src: H.ip, proto: 'tcp', dport: port, state: 'new' }); if (v === 'drop') return { err: `ssh: connect to host ${host} port ${port}: Connection timed out`, code: 255 }; if (v === 'reject') return { err: `ssh: connect to host ${host} port ${port}: Connection refused`, code: 255 }; }
  if (!T.procs.some(p => p.comm === 'sshd' && (p.ports || []).some(pt => pt.port === port))) return { err: `ssh: connect to host ${host} port ${port}: Connection refused`, code: 255 };
  const cfg = T.sshdRun || sshdEff(T); const u = pw(T, user); const pid = 5000 + hash(user + L.now) % 4000;
  const alog = (m, p = 6) => jlog(L, T, 'sshd-session', m, p, { unit: 'ssh.service', pid });
  const sport = 40000 + hash(String(L.now)) % 20000;
  const methods = []; if (cfg.pubkeyauthentication !== 'no') methods.push('publickey'); if (cfg.passwordauthentication !== 'no') methods.push('password');
  const denyAll = (user === 'root' && cfg.permitrootlogin === 'no') || (cfg.allowusers.length && !cfg.allowusers.includes(user)) || !u || /nologin|false$/.test(u.shell);
  if (cfg.allowusers.length && !cfg.allowusers.includes(user) && u) alog(`User ${user} from ${H.ip} not allowed because not listed in AllowUsers`, 6);
  if (user === 'root' && cfg.permitrootlogin === 'no') alog(`ROOT LOGIN REFUSED FROM ${H.ip} port ${sport}`, 3);
  // clé publique
  if (!denyAll && cfg.pubkeyauthentication !== 'no') {
    for (const id of identities(H, c.user, o.i ? norm(o.i, c.cwd) : null)) {
      if (id.n.m & 0o077) { c.err(`@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\n@         WARNING: UNPROTECTED PRIVATE KEY FILE!          @\n@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@\nPermissions 0${(id.n.m & 0o777).toString(8)} for '${id.f}' are too open.\nIt is required that your private key files are NOT accessible by others.\nThis private key will be ignored.\nLoad key "${id.f}": bad permissions\n`); continue; }
      const pubB = id.pub ? (id.pub.c || '').trim().split(/\s+/)[1] : null; const ak = authKeysOk(T, user);
      if (pubB && ak.keys && ak.keys.includes(pubB)) { if (!ak.ok) { alog(`Authentication refused: bad ownership or modes for ${T.fs[ak.bad].t === 'd' ? 'directory' : 'file'} ${ak.bad}`, 3); continue; } if (user === 'root' && cfg.permitrootlogin === 'forced-commands-only') continue; alog(`Accepted publickey for ${user} from ${H.ip} port ${sport} ssh2: ED25519 ${fpr(id.n.keySeed || id.f)}`, 6); return { ok: true, T, user, method: 'publickey', host, pid }; }
    }
  }
  const pwOK = !denyAll && cfg.passwordauthentication !== 'no' && !(user === 'root' && cfg.permitrootlogin !== 'yes');
  if (pwOK && !o.batch) {
    if (!c.interactive) return { err: `${user}@${host}: Permission denied (${methods.join(',')}).`, code: 255 };
    let tries = 0; const sh = (T.fs['/etc/shadow'].c.split('\n').find(l => l.startsWith(user + ':')) || '').split(':')[1] || '!';
    const ask = { ask: `${user}@${host}'s password: `, secret: true, cont: (l, io) => { if (l && !/^[!*]/.test(sh)) { alog(`Accepted password for ${user} from ${H.ip} port ${sport} ssh2`, 6); return { ok: true, T, user, method: 'password', host, pid }; } alog(`Failed password for ${u ? '' : 'invalid user '}${user} from ${H.ip} port ${sport} ssh2`, 6); tries++; if (tries >= 3) { io.err(`${user}@${host}: Permission denied (${methods.join(',')}).\n`); return { code: 255 }; } io.err('Permission denied, please try again.\n'); return ask; } };
    return ask;
  }
  alog(`Connection closed by authenticating user ${user} ${H.ip} port ${sport} [preauth]`, 6);
  return { err: `${user}@${host}: Permission denied (${methods.length ? methods.join(',') : 'publickey'}).`, code: 255 };
}
const motd = T => T.os === 'ubuntu' ? `Welcome to Ubuntu 26.04.1 LTS (GNU/Linux ${T.kernel} x86_64)\n\n * Documentation:  https://help.ubuntu.com\n * Management:     https://landscape.canonical.com\n * Support:        https://ubuntu.com/pro\n\nLast login: Mon Dec  7 08:02:11 2026 from 10.20.0.10\n` : `Linux ${T.name} ${T.kernel} #1 SMP PREEMPT_DYNAMIC Debian 6.12.117-1 (2026-11-14) x86_64\n\nThe programs included with the Debian GNU/Linux system are free software;\nthe exact distribution terms for each program are described in the\nindividual files in /usr/share/doc/*/copyright.\n\nDebian GNU/Linux comes with ABSOLUTELY NO WARRANTY, to the extent\npermitted by applicable law.\nLast login: Mon Dec  7 08:12:40 2026 from 10.20.0.10\n`;
function knownHost(c, host, ip) { const H = c.H; const home = getVar(c.ctx, 'HOME'); const n = H.fs[home + '/.ssh/known_hosts']; const t = n ? n.c || '' : ''; return t.split('\n').some(l => { const f = l.split(/\s+/)[0] || ''; return f.split(',').includes(host) || f.split(',').includes(ip); }); }
function addKnown(c, host, ip) { const H = c.H; const home = getVar(c.ctx, 'HOME'); const d = home + '/.ssh'; if (!H.fs[d]) { mkfile(c, d, null, true).m = 0o700; } const p = d + '/known_hosts'; if (!H.fs[p]) mkfile(c, p, '').m = 0o600; H.fs[p].c += `${host} ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI${fakeB64(ip + 'hostkey', 43)}\n`; }
function withHostKey(c, host, next) {
  const r = resolve(c.L, c.H, host.split('@').pop()); if (!r || knownHost(c, host.split('@').pop(), r.ip)) return next();
  const T = hostByIp(c.L, r.ip) || (r.ip === '127.0.0.1' ? c.H : null); if (!T) return next();
  const h = host.split('@').pop(); const q = `The authenticity of host '${h} (${r.ip})' can't be established.\nED25519 key fingerprint is ${fpr(r.ip + 'hostkey')}.\nThis key is not known by any other names.\nAre you sure you want to continue connecting (yes/no/[fingerprint])? `;
  if (!c.interactive) { c.err('Host key verification failed.\n'); return 255; }
  const cont = (l, io) => { if (!/^(yes|y)$/i.test(l.trim())) { if (/^no?$/i.test(l.trim())) { io.err('Host key verification failed.\n'); return 255; } return { ask: "Please type 'yes', 'no' or the fingerprint: ", cont }; } addKnown(c, h, r.ip); io.err(`Warning: Permanently added '${h}' (ED25519) to the list of known hosts.\n`); return next(io); };
  return { ask: q, cont };
}
C.ssh = (c, args) => {
  const o = {}; let target = null; const rest = [];
  for (let i = 0; i < args.length; i++) { const a = args[i]; if (target == null) { if (a === '-p') { o.p = args[++i]; continue; } if (a === '-i') { o.i = args[++i]; continue; } if (a === '-o') { const v = args[++i]; if (/BatchMode=yes/i.test(v)) o.batch = true; if (/PubkeyAuthentication=no/i.test(v)) o.nopub = true; if (/PreferredAuthentications=password/i.test(v)) o.nopub = true; continue; } if (a === '-v' || a === '-t' || a === '-A' || a === '-4' || a === '-q' || a === '-T' || a === '-N') continue; if (a === '-l') { o.l = args[++i]; continue; } if (a.startsWith('-')) continue; target = o.l ? o.l + '@' + a : a; continue; } rest.push(a); }
  if (!target) { c.err('usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-B bind_interface] [-b bind_address]\n           [-c cipher_spec] [-D [bind_address:]port] [-E log_file]\n           [-e escape_char] [-F configfile] [-I pkcs11] [-i identity_file]\n           [-J destination] [-L address] [-l login_name] [-m mac_spec]\n           [-O ctl_cmd] [-o option] [-P tag] [-p port] [-R address]\n           [-S ctl_path] [-W host:port] [-w local_tun[:remote_tun]]\n           destination [command [argument ...]]\n'); return 255; }
  const H = c.H, L = c.L;
  const finish = (res, io) => { const w = io || c; if (res.code != null && !res.ok) { if (res.err) w.err(res.err + '\n'); return res.code; } if (res.ask) return wrap(res); if (!res.ok) return 255;
    const cr = res.T.sshdRun || {}; L.st.ssh = (L.st.ssh || []).concat({ from: H.name, to: res.T.name, user: res.user, method: res.method, t: L.now, fromUser: c.user, hard: cr.passwordauthentication === 'no' && cr.permitrootlogin === 'no' });
    if (rest.length) { let out = ''; const ctx = { L, H: res.T, S: c.S, user: res.user, cwd: pw(res.T, res.user).home, vars: { HOME: pw(res.T, res.user).home, USER: res.user }, args: ['bash'], funcs: {}, last: 0, umask: 0o022 }; const sc = mkc(ctx, { out: t => { out += t; }, err: t => { out += t; } }, ['bash'], {}); const code = runSource(sc, rest.join(' '), ['bash'], 'bash'); w.out(out); return code; }
    if (!c.interactive) { w.err('Pseudo-terminal will not be allocated because stdin is not a terminal.\n'); return 0; }
    c.ctx.pushShell = { host: res.T.name, user: res.user, cwd: pw(res.T, res.user).home, kind: 'ssh', from: H.name };
    w.out(motd(res.T)); return 0; };
  const wrap = a => ({ ask: a.ask, secret: a.secret, cont: (l, io) => { const r = a.cont(l, io); if (r && r.ask) return wrap(r); if (r && r.code != null && !r.ok) return r.code; return finish(r, io); } });
  const go = (io) => { const r = sshConnect(Object.assign({}, c, { err: io ? io.err : c.err }), target, o); if (r.ask) return wrap(r); return finish(r, io); };
  const pre = sshReach(c, target, o); if (pre) { c.err(pre.err + '\n'); return pre.code; }
  return withHostKey(c, target, go);
};
C['ssh-copy-id'] = (c, args) => {
  const o = opts(args, 'ip'); const target = o.args[0]; const H = c.H, L = c.L; const home = getVar(c.ctx, 'HOME');
  if (!target) { c.err('Usage: /usr/bin/ssh-copy-id [-h|-?|-f|-n|-s|-x] [-i [identity_file]] [-p port] [-F alternative ssh_config file] [-t target_path] [[-o <ssh -o options>] ...] [user@]hostname\n'); return 1; }
  const keyf = o.v.i ? norm(o.v.i.endsWith('.pub') ? o.v.i : o.v.i + '.pub', c.cwd) : ['id_ed25519', 'id_ecdsa', 'id_rsa'].map(k => `${home}/.ssh/${k}.pub`).find(f => H.fs[f]);
  if (!keyf || !H.fs[keyf]) { c.err(`/usr/bin/ssh-copy-id: ERROR: No identities found\n`); return 1; }
  c.out(`/usr/bin/ssh-copy-id: INFO: Source of key(s) to be installed: "${keyf}"\n/usr/bin/ssh-copy-id: INFO: attempting to log in with the new key(s), to filter out any that are already installed\n`);
  const pubTxt = H.fs[keyf].c.trim(); const pubB = pubTxt.split(/\s+/)[1];
  let user = c.user, host = target; if (target.includes('@')) [user, host] = target.split('@');
  const install = (res, io) => { const w = io || c; if (!res || !res.ok) { if (res && res.err) w.err(res.err + '\n'); return 1; } const T = res.T; const u = pw(T, user); const d = u.home + '/.ssh', f = d + '/authorized_keys';
    if (!T.fs[d]) T.fs[d] = { t: 'd', m: 0o700, u: u.uid, g: u.gid, mt: L.now }; if (!T.fs[f]) T.fs[f] = { t: 'f', m: 0o600, u: u.uid, g: u.gid, c: '', mt: L.now };
    T.fs[f].c += (T.fs[f].c && !T.fs[f].c.endsWith('\n') ? '\n' : '') + pubTxt + '\n';
    L.st.copyid = (L.st.copyid || []).concat({ from: H.name, to: T.name, user });
    w.out(`\nNumber of key(s) added: 1\n\nNow try logging into the machine, with: "ssh '${target}'"\nand check to make sure that only the key(s) you wanted were added.\n\n`); return 0; };
  const go = (io) => { const w = io || c;
    const r0 = resolve(L, H, host); const T0 = r0 && hostByIp(L, r0.ip); const ak = T0 && authKeysOk(T0, user);
    if (ak && ak.keys && ak.keys.includes(pubB)) { w.err(`\n/usr/bin/ssh-copy-id: WARNING: All keys were skipped because they already exist on the remote system.\n\t\t(if you think this is a mistake, you may want to use -f option)\n\n`); return 0; }
    w.out('/usr/bin/ssh-copy-id: INFO: 1 key(s) remain to be installed -- if you are prompted now it is to install the new keys\n');
    const sub = Object.assign({}, c, { interactive: c.interactive, err: w.err, out: w.out }); const r = sshConnect(Object.assign(sub, { user: c.user }), target, { nopub: true });
    const wrap = a => ({ ask: a.ask, secret: a.secret, cont: (l, io2) => { const x = a.cont(l, io2); if (x && x.ask) return wrap(x); if (x && x.code != null && !x.ok) return x.code; return install(x, io2); } });
    if (r.ask) return wrap(r); return install(r, io); };
  const pre = sshReach(c, target, {}); if (pre) { c.err(pre.err + '\n'); return 1; }
  return withHostKey(c, target, go);
};
C.scp = (c) => { c.err('(simulation) scp n\'est pas simulé : copie le contenu avec cat et un heredoc, ou passe par ssh hôte \'commande\'.\n'); return 1; };

Object.assign(X._, {afterFw, fwVerdict, httpReq, nftLoadFile, nginxTest, onWrite, resolve, sshdEff, sshdTest });
})(typeof window !== 'undefined' ? window : globalThis);

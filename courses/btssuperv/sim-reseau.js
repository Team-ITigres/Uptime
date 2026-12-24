/* Uptime · Superviser (BTS SIO SISR) — simulateur, partie 3 : les machines d'Aurora et leur réseau.
   Copie allégée du moteur de « btsservices » : adresses, noms, nginx, OpenSSH, ping, curl, ss. Chaque service lit son vrai fichier
   de configuration au démarrage : tant qu'il n'est pas relancé, il garde l'ancien réglage. */
(function (G) {
'use strict';
const X = G.BSU;
const { BIN, C, GB, KINDS, MB, MON, PK, SBIN, can, dirname, fmt, fsz, gids, gname, hash, hex, installBins, isRoot, kids, loc, lpad, mkProc, node,
  openWriter, opts, p2, pad, pkg, pw, real, startUnit, traverse, svcOf } = X._;

const jlog = X.jlog, DOC = X.DOC;
const lc = s => String(s).toLowerCase(), nodot = s => lc(s).replace(/\.$/, '');
// « k » est la sorte d'évènement ; pour la console (cen), la ressource concernée est rangée dans « r »
const ev = (L, k, o = {}) => { if (L.mute) return; if (o.k != null) { o = Object.assign({}, o, { r: o.k }); delete o.k; } (L.st.ev = L.st.ev || []).push(Object.assign({ k, t: L.now }, o)); if (L.st.ev.length > 260) L.st.ev.splice(0, 60); };
const seen = (L, k, f) => (L.st.ev || []).some(e => e.k === k && (!f || f(e)));

// ===================================================================== adresses IPv4
function ip4(s) { const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(s == null ? '' : s).trim()); if (!m) return null; const o = m.slice(1).map(Number); return o.some(x => x > 255) ? null : ((o[0] << 24) >>> 0) + (o[1] << 16) + (o[2] << 8) + o[3]; }
const f4 = n => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
const mask = l => l === 0 ? 0 : (0xffffffff << (32 - l)) >>> 0;
const inNet = (ip, n, l) => { const a = typeof ip === 'number' ? ip : ip4(ip); return a != null && ((a & mask(l)) >>> 0) === ((n & mask(l)) >>> 0); };
function cidr(s) { const m = /^([\d.]+)\/(\d{1,2})$/.exec(String(s || '').trim()); if (!m) return null; const n = ip4(m[1]), l = +m[2]; return n == null || l > 32 ? null : { n: (n & mask(l)) >>> 0, l, raw: n }; }
function m2l(m) { if (/^\d{1,2}$/.test(m || '')) return +m <= 32 ? +m : null; const n = ip4(m); if (n == null) return null; let l = 0; while (l < 32 && (n & (0x80000000 >>> l))) l++; return mask(l) === n ? l : null; }

// ===================================================================== le plan d'Aurora : appareils, adresses, noms
const DOMAINE = 'aurora-sport.fr', DNSIP = '10.20.0.53';
// machines Linux complètes (terminal), puis appareils sans terminal
const HOSTS = X.HOSTS = {
  mon01: { ip: '10.20.0.45', mac: 'bc:24:11:20:00:45', mem: 7951.4, role: 'supervision Centreon' },
  'srv-app01': { ip: '10.20.10.40', mac: 'bc:24:11:20:10:40', mem: 3916.2, role: 'site de prêt de matériel' },
  'srv-log01': { ip: '10.20.10.45', mac: 'bc:24:11:20:10:45', mem: 1967.4, role: 'journaux centralisés' },
  web01: { ip: '172.16.10.10', mac: 'bc:24:11:ac:10:10', mem: 3916.2, role: 'billetterie du stade' },
};
const APPAREILS = X.APPAREILS = {
  'sw-core01': { ip: '10.20.99.11', kind: 'switch', role: 'switch de cœur de réseau' }, fw01: { ip: '10.20.99.1', kind: 'pare-feu', role: 'pare-feu' },
  'srv-ad01': { ip: '10.20.10.10', kind: 'windows', role: 'annuaire' }, 'srv-fichiers01': { ip: '10.20.10.20', kind: 'windows', role: 'partages de fichiers' },
  'sw-stade01': { ip: '10.20.99.21', kind: 'switch', role: 'switch du stade' }, 'imp-compta': { ip: '10.20.30.8', kind: 'imprimante', role: 'imprimante de la comptabilité' },
};
const ALIAS = { 'materiel.aurora-sport.fr': '10.20.10.40', 'billetterie.aurora-sport.fr': '172.16.10.10', 'supervision.aurora-sport.fr': '10.20.0.45', 'deb.debian.org': '151.101.2.132', 'security.debian.org': '151.101.130.132' };
const LOIN = { '151.101.2.132': 1, '151.101.130.132': 1, [DNSIP]: 1 };
const gwOf = ip => ip.replace(/\.\d+$/, '.1');
const conf = (L, D) => D.os === 'debian' ? D.net || {} : D.ip ? { ip: D.ip, len: 24, gw: gwOf(D.ip) } : {};
const devs = L => [...Object.values(L.H), ...Object.values(L.P)];
const dev = (L, n) => L.H[n] || L.P[n] || null;
const devByIp = (L, ip) => devs(L).find(D => conf(L, D).ip === ip) || null;
// un appareil peut-il joindre cette adresse ? 'ok' | 'moi' | 'pas-ip' | 'voisin' (personne à cette adresse) | 'loin' (perdu au-delà du routeur)
function reach(L, D, ip) {
  if (ip4(ip) == null) return 'loin'; if (inNet(ip, ip4('127.0.0.0'), 8)) return 'moi'; const c = conf(L, D); if (D.off || !c.ip) return 'pas-ip'; if (ip === c.ip) return 'moi';
  const T = devByIp(L, ip), up = !!T && !T.off; if (inNet(ip, ip4(c.ip), c.len)) return up || ip === c.gw || LOIN[ip] ? 'ok' : 'voisin'; if (!c.gw) return 'pas-ip'; return up || LOIN[ip] || /\.1$/.test(ip) ? 'ok' : 'loin';
}
X.ll6 = m => `fe80::be24:11ff:fe${m.slice(9, 11)}:${parseInt(m.slice(12, 14) + m.slice(15), 16).toString(16)}`;
const joint = (L, D, ip) => /^(ok|moi)$/.test(reach(L, D, ip));
const online = (L, D) => joint(L, D, '151.101.2.132');
const target = (L, D, ip) => inNet(ip, ip4('127.0.0.0'), 8) || conf(L, D).ip === ip ? D : devByIp(L, ip);
const isIp = s => ip4(s) != null;
const rcOf = H => { const o = { ns: [], search: [] }; for (const l of String((node(H, '/etc/resolv.conf') || {}).c || '').split('\n')) { const w = l.replace(/[#;].*/, '').trim().split(/\s+/); if (w[0] === 'nameserver' && ip4(w[1]) != null) o.ns.push(w[1]); if (w[0] === 'search') o.search = w.slice(1); } return o; };
// résolution d'un nom : /etc/hosts, puis le serveur DNS du siège
function resolve(L, H, name) {
  if (!name) return null; if (isIp(name)) return { ip: name, name }; name = nodot(name);
  for (const l of String((node(H, '/etc/hosts') || {}).c || '').split('\n')) { const w = l.replace(/#.*/, '').trim().split(/\s+/); if (w.slice(1).map(lc).includes(name) && ip4(w[0]) != null) return { ip: w[0], name }; }
  const rc = rcOf(H); if (!rc.ns.includes(DNSIP) || !joint(L, H, DNSIP)) return null; const fq = name.includes('.') ? name : `${name}.${rc.search[0] || DOMAINE}`; if (ALIAS[fq]) return { ip: ALIAS[fq], name: fq };
  const s = fq.endsWith('.' + DOMAINE) ? fq.slice(0, -DOMAINE.length - 1) : null, D = s && (HOSTS[s] || APPAREILS[s]); return D ? { ip: D.ip, name: fq } : null;
}
X.resolve = resolve;
const nameOf = (L, ip) => { const D = devByIp(L, ip); return D ? D.name : ip; };
C.host = (c, a) => { const n = a.filter(x => x[0] !== '-')[0]; if (!n) { c.err('Usage: host [-t type] {name} [server]\n'); return 1; } if (isIp(n)) { const D = devByIp(c.L, n); if (!D) { c.out(`Host ${n.split('.').reverse().join('.')}.in-addr.arpa. not found: 3(NXDOMAIN)\n`); return 1; } c.out(`${n.split('.').reverse().join('.')}.in-addr.arpa domain name pointer ${D.name}.${DOMAINE}.\n`); return 0; } const r = resolve(c.L, c.H, n); if (!r) { c.out(`Host ${n} not found: 3(NXDOMAIN)\n`); return 1; } c.out(`${r.name} has address ${r.ip}\n`); return 0; };
const dhcp = () => null; // ici, tout le monde a une adresse fixe

// ===================================================================== ifupdown : /etc/network/interfaces
const IF = 'ens18';
function ifParse(text) {
  const o = { auto: [], ifs: {} }; let cur = null; const L2 = String(text || '').split('\n');
  for (let i = 0; i < L2.length; i++) { const l = L2[i].replace(/^\s*#.*/, '').trim(); if (!l) continue; const w = l.split(/\s+/), k = w[0];
    if (k === 'auto' || k === 'allow-hotplug') { o.auto.push(...w.slice(1)); cur = null; } else if (k === 'source' || k === 'source-directory') cur = null;
    else if (k === 'iface') { if (w.length < 4) return { err: `ifup: /etc/network/interfaces:${i + 1}: too few parameters for iface line` }; if (!['static', 'dhcp', 'loopback', 'manual'].includes(w[3])) return { err: `ifup: /etc/network/interfaces:${i + 1}: unknown or no method and no inherits keyword specified` }; if (w[2] === 'inet6') { cur = {}; continue; } if (w[2] !== 'inet') return { err: `ifup: /etc/network/interfaces:${i + 1}: unknown address type "${w[2]}"` }; cur = o.ifs[w[1]] = { method: w[3], ln: i + 1 }; }
    else if (!cur) return { err: `ifup: /etc/network/interfaces:${i + 1}: misplaced option` };
    else if (w.length < 2) return { err: `ifup: /etc/network/interfaces:${i + 1}: option with empty value` }; else cur[k] = w.slice(1).join(' '); }
  return o;
}
function ifUp(L, H, name = IF) {
  const p = ifParse((node(H, '/etc/network/interfaces') || {}).c); if (p.err) return { err: `${p.err}\nifup: couldn't read interfaces file "/etc/network/interfaces"` };
  const i = p.ifs[name]; if (!i) return { err: `ifup: unknown interface ${name}` };
  if (name === 'lo') return { ok: true }; if (name !== IF) return { err: `Cannot find device "${name}"\nifup: failed to bring up ${name}` };
  if (i.method === 'dhcp') { H.net = {}; H.ip = null; const l = dhcp(L, H); if (l) { H.net = { ip: l.ip, len: l.len, gw: l.gw, src: 'dhcp' }; H.ip = l.ip; return { ok: true }; } return { err: `No DHCPOFFERS received.\nNo working leases in persistent database - sleeping.\nifup: failed to bring up ${name}` }; }
  if (i.method === 'manual') { H.net = {}; H.ip = null; return { ok: true }; }
  if (!i.address) return { err: `Error: any valid prefix is expected rather than "".\nMissing required variable: address\nMissing required configuration variables for interface ${name}/inet.\nifup: failed to bring up ${name}` };
  const a = String(i.address).split('/'), ip = ip4(a[0]), len = a[1] != null ? m2l(a[1]) : i.netmask ? m2l(i.netmask) : 8;
  if (ip == null || len == null) return { err: `Error: any valid prefix is expected rather than "${i.address}${i.netmask && !a[1] ? '/' + i.netmask : ''}".\nifup: failed to bring up ${name}` };
  H.net = { ip: f4(ip), len, gw: null, src: 'static' }; H.ip = f4(ip);
  if (i.gateway) { if (ip4(i.gateway) == null) return { err: `Error: any valid address is expected rather than "${i.gateway}".\nifup: failed to bring up ${name}` }; if (!inNet(i.gateway, ip, len)) return { err: `Error: Nexthop has invalid gateway.\nifup: failed to bring up ${name}` }; H.net.gw = i.gateway; }
  return { ok: true };
}
const ifDown = H => { H.net = {}; H.ip = null; };
KINDS['networking.service'] = { ident: 'ifup', start(L, H, name) { ifDown(H); const p = ifParse((node(H, '/etc/network/interfaces') || {}).c); const pid = H.nextPid++; let bad = null;
  if (p.err) bad = `${p.err}\nifup: couldn't read interfaces file "/etc/network/interfaces"`; else for (const n of [...new Set(p.auto)]) { const r = ifUp(L, H, n); if (r.err) { bad = r.err; break; } }
  if (bad) { for (const l of bad.split('\n')) jlog(L, H, 'ifup', l, 3, { unit: name, pid }); return { ok: false, control: true, code: '1/FAILURE', exec: { pid, exe: '/usr/sbin/ifup -a --read-environment', code: 1 } }; }
  return { ok: true, sub: 'exited', exec: { pid, exe: '/usr/sbin/ifup -a --read-environment', code: 0 } }; }, stop(L, H) { ifDown(H); } };
C.ifup = (c, a) => { const n = a.filter(x => x[0] !== '-')[0]; if (!n) { c.err('Usage: ifup <options> <ifaces...>\n       ifdown <options> <ifaces...>\n\nUse --help for help\n'); return 1; } if (!isRoot(c)) { c.err('ifup: failed to open lockfile /run/network/.ifstate.lock: Permission denied\n'); return 1; } if ((c.H.net || {}).ip) { c.err(`ifup: interface ${n} already configured\n`); return 0; } const r = ifUp(c.L, c.H, n); if (r.err) { c.err(r.err + '\n'); return 1; } return 0; };
C.ifdown = (c, a) => { if (!isRoot(c)) { c.err('ifdown: failed to open lockfile /run/network/.ifstate.lock: Permission denied\n'); return 1; } if (!(c.H.net || {}).ip) { c.err(`ifdown: interface ${a[0]} not configured\n`); return 0; } ifDown(c.H); return 0; };
const svcOn = (H, u) => (H.svc[u + '.service'] || {}).active === 'active';
// ===================================================================== nginx : plusieurs sites (blocs server), rechargement réel
const NGXARG = { listen: [1, 9], server_name: [1, 99], root: [1, 1], index: [1, 9], try_files: [2, 9], access_log: [1, 3], error_log: [1, 2], charset: [1, 1], autoindex: [1, 1], return: [1, 2], expires: [1, 2], default_type: [1, 1] };
function ngxParse(H) {
  const out = { sites: [], err: null }, dir = '/etc/nginx/sites-enabled';
  for (const f of kids(H, dir).sort()) { const n = node(H, `${dir}/${f}`), P = `${dir}/${f}`; if (!n) { out.err = `open() "${P}" failed (2: No such file or directory) in /etc/nginx/nginx.conf:16`; return out; }
    const tk = []; (n.c || '').split('\n').forEach((l, i) => { for (const m of l.replace(/#.*/, '').matchAll(/[{};]|"[^"]*"|[^\s{};]+/g)) tk.push([m[0].replace(/^"|"$/g, ''), i + 1]); });
    const stack = []; let w = [], srv = null; const last = (n.c || '').split('\n').length;
    for (const [t, ln] of tk) { const at = ` in ${P}:${ln}`; const bad = m => { out.err = m + at; };
      if (t === '{') { const k = w[0]; if (!k) { bad('unexpected "{"'); return out; } if (k === 'server') { if (stack.length) { bad('"server" directive is not allowed here'); return out; } if (w.length > 1) { bad('invalid number of arguments in "server" directive'); return out; } srv = { listen: [], names: [], root: null, index: ['index.html'], file: f, log: '/var/log/nginx/access.log' }; out.sites.push(srv); } else if (k === 'location') { if (!srv) { bad('"location" directive is not allowed here'); return out; } } else { bad(NGXARG[k] ? `directive "${k}" is not terminated by ";"` : `unknown directive "${k}"`); return out; } stack.push(k); w = []; continue; }
      if (t === '}') { if (w.length) { bad('unexpected "}"'); return out; } if (!stack.length) { bad('unexpected "}"'); return out; } if (stack.pop() === 'server') srv = null; continue; }
      if (t === ';') { const k = w[0], v = w.slice(1); w = []; if (!k) { bad('unexpected ";"'); return out; } if (!NGXARG[k]) { bad(`unknown directive "${k}"`); return out; } if (!srv && ['listen', 'server_name'].includes(k)) { bad(`"${k}" directive is not allowed here`); return out; } if (v.length < NGXARG[k][0] || v.length > NGXARG[k][1]) { bad(`invalid number of arguments in "${k}" directive`); return out; } if (k === 'autoindex' && !/^(on|off)$/.test(v[0])) { bad(`invalid value "${v[0]}" in "autoindex" directive, it must be "on" or "off"`); return out; }
        if (!srv) continue; const top = stack[stack.length - 1] === 'server'; if (k === 'listen') { const p = /(\d+)$/.exec(v[0]); if (!/^(\[::\]:|[\d.]+:|\*:)?\d+$/.test(v[0])) { bad(`host not found in "${v[0]}" of the "listen" directive`); return out; } const px = v.slice(1).find(x => !/^(default_server|ssl|reuseport|deferred|bind|proxy_protocol|(backlog|rcvbuf|sndbuf|fastopen|so_keepalive|ipv6only)=.*)$/.test(x)); if (px) { bad(`invalid parameter "${px}"`); return out; } if (!srv.listen.includes(+p[1])) srv.listen.push(+p[1]); if (v.includes('default_server')) { if (out.sites.some(s => s !== srv && s.def && s.listen.includes(+p[1]))) { bad(`a duplicate default server for 0.0.0.0:${p[1]}`); return out; } srv.def = true; } }
        if (k === 'server_name') srv.names.push(...v.map(lc)); if (k === 'root' && (top || !srv.root)) srv.root = v[0]; if (k === 'index') srv.index = v; if (k === 'autoindex') srv.auto = v[0] === 'on'; if (k === 'access_log' && v[0] !== 'off') srv.log = v[0]; continue; }
      w.push(t); }
    if (stack.length || w.length) { out.err = `unexpected end of file, expecting ${w.length ? '";" or "}"' : '"}"'} in ${P}:${last}`; return out; } }
  for (const s of out.sites) if (!s.listen.length) s.listen.push(80); return out;
}
const NGE = m => `nginx: [emerg] ${m}\nnginx: configuration file /etc/nginx/nginx.conf test failed\n`;
KINDS['nginx.service'] = { ident: 'nginx', start(L, H, name) { const t = ngxParse(H), pre = H.nextPid++; if (t.err) { jlog(L, H, 'nginx', `${fmt.iso(L.now).replace(/-/g, '/')} ${fmt.hms(L.now)} [emerg] ${pre}#${pre}: ${t.err}`, 3, { unit: name, pid: pre }); jlog(L, H, 'nginx', 'nginx: configuration file /etc/nginx/nginx.conf test failed', 3, { unit: name, pid: pre }); return { ok: false, code: '1/FAILURE', control: true, result: 'exit-code', exec: { pre, fail: true } }; }
  H.ngx = t; const st = H.nextPid++, m = mkProc(H, { cmd: 'nginx: master process /usr/sbin/nginx -g daemon on; master_process on;', comm: 'nginx', svc: name, ports: [...new Set(t.sites.flatMap(s => s.listen))].map(p => ({ proto: 'tcp', addr: '0.0.0.0', port: p })), rss: 2100 }); [1, 2].forEach(() => mkProc(H, { ppid: m.pid, user: 'www-data', cmd: 'nginx: worker process', comm: 'nginx', svc: name, stat: 'S', mem: 0.2, rss: 6800 })); return { ok: true, pid: m.pid, exec: { pre, start: st } }; },
reload(L, H) { const t = ngxParse(H); if (t.err) return { ok: false, err: NGE(t.err).trim() }; H.ngx = t; const m = H.procs.find(p => p.comm === 'nginx' && p.ports); if (m) m.ports = [...new Set(t.sites.flatMap(s => s.listen))].map(p => ({ proto: 'tcp', addr: '0.0.0.0', port: p })); return { ok: true }; } };
C.nginx = (c, a) => { if (a.includes('-v')) { c.err('nginx version: nginx/1.26.3\n'); return 0; } if (!a.includes('-t')) { c.err('(simulation) ici, nginx se pilote avec systemctl. nginx -t vérifie sa configuration.\n'); return 1; } if (!isRoot(c)) { c.err('nginx: [emerg] open() "/run/nginx.pid" failed (13: Permission denied)\nnginx: configuration file /etc/nginx/nginx.conf test failed\n'); return 1; } const t = ngxParse(c.H); ev(c.L, 'nginx-t', { h: c.H.name, ok: !t.err }); if (t.err) { c.err(NGE(t.err)); return 1; } c.err('nginx: the configuration file /etc/nginx/nginx.conf syntax is ok\nnginx: configuration file /etc/nginx/nginx.conf test is successful\n'); return 0; };
const REASON = { 200: 'OK', 403: 'Forbidden', 404: 'Not Found' };
// requête web depuis D (serveur ou poste) ; res(nom) traduit le nom
function httpReq(L, D, url, res, ua) {
  const m = /^(?:(https?):\/\/)?([^/:]+)(?::(\d+))?(\/.*)?$/.exec(url); if (!m) return { err: 3, msg: 'URL rejected: Malformed input to a URL function' }; const port = +(m[3] || (m[1] === 'https' ? 443 : 80)), path = m[4] || '/', host = lc(m[2]), r = res(host); if (!r) return { err: 6, msg: `Could not resolve host: ${m[2]}` };
  ev(L, 'web', { from: D.name, host }); const no = { err: 7, ip: r.ip, msg: `Failed to connect to ${m[2]} port ${port} after ${joint(L, D, r.ip) ? 0 : 3062} ms: Could not connect to server` }; if (!joint(L, D, r.ip)) return no;
  const T = target(L, D, r.ip); if (!T || T.os !== 'debian' || !T.ngx || !T.procs.some(p => p.comm === 'nginx' && (p.ports || []).some(x => x.port === port))) return no;
  const S0 = T.ngx.sites.filter(s => s.listen.includes(port)), s = S0.find(x => x.names.includes(host)) || S0.find(x => x.def) || S0[0]; const hd = { Server: 'nginx/1.26.3', 'Content-Type': 'text/html' }, src = inNet(r.ip, ip4('127.0.0.0'), 8) ? '127.0.0.1' : conf(L, D).ip;
  const page = code => ({ code, head: hd, body: `<html>\n<head><title>${code} ${REASON[code]}</title></head>\n<body>\n<center><h1>${code} ${REASON[code]}</h1></center>\n<hr><center>nginx/1.26.3</center>\n</body>\n</html>\n` }); const elog = (f, w) => { const n = T.fs['/var/log/nginx/error.log'], pid = (T.procs.find(p => p.comm === 'nginx' && !p.ports) || {}).pid; if (n && !L.mute) n.c += `${fmt.iso(L.now).replace(/-/g, '/')} ${fmt.hms(L.now)} [error] ${pid}#${pid}: *${hash(String(L.now)) % 900} ${w}, client: ${src}, server: ${s.names[0] || '_'}, request: "GET ${path} HTTP/1.1", host: "${host}"\n`; };
  const root = (s.root || '/usr/share/nginx/html').replace(/\/$/, ''), dirq = path.endsWith('/'); const fp = dirq ? s.index.map(i => root + path + i).find(f => node(T, f)) : root + path; let z;
  if (dirq && !fp) { const d = node(T, root + path); if (!d) { z = page(404); elog('', `"${root + path}${s.index[0]}" is not found (2: No such file or directory)`); } else if (s.auto && can(T, 'www-data', real(T, root + path), 'r')) z = { code: 200, head: hd, body: `<html>\n<head><title>Index of ${path}</title></head>\n<body>\n<h1>Index of ${path}</h1><hr><pre><a href="../">../</a>\n${kids(T, real(T, root + path)).map(k => `<a href="${k}">${k}</a>`).join('\n')}\n</pre><hr></body>\n</html>\n` }; else { z = page(403); elog('', `directory index of "${root + path}" is forbidden`); } }
  else if (!node(T, fp)) { z = page(404); elog('', `open() "${fp}" failed (2: No such file or directory)`); } else if (!traverse(T, 'www-data', fp) || !can(T, 'www-data', real(T, fp), 'r')) { z = page(403); elog('', `open() "${fp}" failed (13: Permission denied)`); } else z = { code: 200, head: Object.assign({}, hd, { 'Content-Length': fsz(node(T, fp)) }), body: node(T, fp).c || '' };
  const al = T.fs[s.log] || (T.fs[s.log] = { t: 'f', m: 0o640, u: 33, g: 4, c: '', mt: L.now }); if (!L.mute) { const d = loc(L.now); al.c += `${src} - - [${p2(d.getUTCDate())}/${MON[d.getUTCMonth()]}/${d.getUTCFullYear()}:${fmt.hms(L.now)} +0100] "GET ${path} HTTP/1.1" ${z.code} ${fsz({ t: 'f', c: z.body })} "-" "${ua}"\n`; }
  return Object.assign(z, { to: T.name, ip: r.ip, host, path, site: s.names[0] || '_' });
}
C.curl = (c, a) => { const o = opts(a, 'oH', { head: 'I', silent: 's' }), url = o.args[0]; if (!url) { c.err('curl: try \'curl --help\' for more information\n'); return 2; } const r = httpReq(c.L, c.H, url, n => resolve(c.L, c.H, n), 'curl/8.14.1'); if (r.err) { if (!o.f.has('s')) c.err(`curl: (${r.err}) ${r.msg}\n`); return r.err; } if (c.S) ev(c.L, 'http', { from: c.H.name, to: r.to, host: r.host, path: r.path, code: r.code }); const txt = o.f.has('I') ? `HTTP/1.1 ${r.code} ${REASON[r.code]}\n${Object.entries(r.head).map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n` : r.body; if (o.v.o) { const w = openWriter(c, o.v.o, false); if (w.err) { c.err('curl: (23) client returned ERROR on write, 0 bytes written\n'); return 23; } w.write(txt); w.close(); } else c.out(txt); return 0; };

// ===================================================================== OpenSSH : sshd_config, dépôt SFTP enfermé (ChrootDirectory)
const SSHKW = ['include', 'port', 'listenaddress', 'permitrootlogin', 'passwordauthentication', 'pubkeyauthentication', 'kbdinteractiveauthentication', 'usepam', 'x11forwarding', 'printmotd', 'acceptenv', 'subsystem', 'match', 'chrootdirectory', 'forcecommand', 'allowtcpforwarding', 'allowusers', 'allowgroups', 'denyusers', 'denygroups', 'banner', 'maxauthtries', 'loglevel', 'logingracetime', 'clientaliveinterval', 'permittunnel', 'allowagentforwarding'];
function sshdParse(H) {
  const g = {}, match = []; let cur = g; const L2 = String((node(H, '/etc/ssh/sshd_config') || {}).c || '').split('\n'), F = '/etc/ssh/sshd_config', bad = [];
  for (let i = 0; i < L2.length; i++) { const l = L2[i].replace(/^\s*#.*/, '').trim(); if (!l) continue; const w = l.split(/[\s=]+/), k = lc(w[0]); if (!SSHKW.includes(k)) { bad.push(`${F}: line ${i + 1}: Bad configuration option: ${w[0]}`); continue; } if (w.length < 2) return { err: `${F} line ${i + 1}: no argument after keyword "${w[0]}"` };
    if (k === 'match') { const t = lc(w[1]); if (t !== 'all' && !['user', 'group', 'address', 'host'].includes(t)) return { err: `Unsupported Match attribute ${w[1]}\n${F} line ${i + 1}: Bad Match condition` }; if (t !== 'all' && !w[2]) return { err: `Missing Match criteria for ${w[1]}\n${F} line ${i + 1}: Bad Match condition` }; cur = { __t: t, __v: (w[2] || '').split(',') }; match.push(cur); continue; }
    if (cur !== g && ['port', 'subsystem', 'listenaddress', 'usepam'].includes(k)) return { err: `${F} line ${i + 1}: Directive '${w[0]}' is not allowed within a Match block` }; if (['passwordauthentication', 'allowtcpforwarding', 'x11forwarding'].includes(k) && !/^(yes|no|local|remote|all)$/i.test(w[1])) return { err: `${F} line ${i + 1}: unsupported option "${w[1]}".` }; if (cur[k] == null) cur[k] = w.slice(1).join(' '); }
  if (bad.length) return { err: `${bad.join('\n')}\n${F}: terminating, ${bad.length} bad configuration options` }; return { g, match };
}
KINDS['ssh.service'] = { ident: 'sshd', start(L, H, name) { const r = sshdParse(H), pid = H.nextPid++; if (r.err) { for (const l of r.err.split('\n')) jlog(L, H, 'sshd', l, 3, { unit: name, pid }); return { ok: false, control: true, code: '255/EXCEPTION', exec: { pid, exe: '/usr/sbin/sshd -t', code: 255 } }; } H.sshd = r; const port = +r.g.port || 22, p = mkProc(H, { cmd: 'sshd: /usr/sbin/sshd -D [listener] 0 of 10-100 startups', comm: 'sshd', svc: name, ports: [{ proto: 'tcp', addr: '0.0.0.0', port }], mem: 0.2, rss: 9000 }); jlog(L, H, 'sshd', `Server listening on 0.0.0.0 port ${port}.`, 6, { unit: name, pid: p.pid }); return { ok: true, pid: p.pid }; }, reload(L, H) { const r = sshdParse(H); if (r.err) return { ok: false, err: r.err }; H.sshd = r; return { ok: true }; } };
C.sshd = (c, a) => { if (!a.includes('-t')) { c.err('(simulation) sshd se pilote avec systemctl (service ssh). sshd -t vérifie sa configuration.\n'); return 1; } if (!isRoot(c)) { c.err('sshd: no hostkeys available -- exiting.\n'); return 1; } const r = sshdParse(c.H); ev(c.L, 'sshd-t', { h: c.H.name, ok: !r.err }); if (r.err) { c.err(r.err + '\n'); return 255; } return 0; };
// règles appliquées à un compte
function sshRules(H, user) { const s = H.sshd || { g: {}, match: [] }, o = Object.assign({}, s.g), gs = gids(H, user).map(g => gname(H, g)); for (const m of s.match) if (m.__t === 'all' || (m.__t === 'user' && m.__v.includes(user)) || (m.__t === 'group' && m.__v.some(g => gs.includes(g)))) for (const k in m) if (!k.startsWith('__') && (m[k] != null) && !(o['_' + k])) { o[k] = m[k]; o['_' + k] = 1; } return o; }
// ouverture d'une session depuis un poste : { err } ou { user, root, cwd }
function sshLogin(L, H, user, pass, ip, sftp) {
  const pid = 5000 + hash(user + L.now) % 4000, log = (m, p = 6) => jlog(L, H, 'sshd-session', m, p, { unit: 'ssh.service', pid }), u = pw(H, user), port = 49000 + pid % 900;
  if (!u || X.locked(H, user) || !pass || pass !== (H.pw || {})[user]) { log(`Failed password for ${u ? '' : 'invalid user '}${user} from ${ip} port ${port} ssh2`); return { err: 'mdp' }; }
  const r = sshRules(H, user), forced = /^internal-sftp/.test(r.forcecommand || ''); if (lc(r.passwordauthentication || 'yes') === 'no') { log(`Connection closed by authenticating user ${user} ${ip} port ${port} [preauth]`); return { err: 'cle' }; }
  log(`Accepted password for ${user} from ${ip} port ${port} ssh2`); log(`pam_unix(sshd:session): session opened for user ${user}(uid=${u.uid}) by ${user}(uid=0)`); let root = ''; if (r.chrootdirectory && lc(r.chrootdirectory) !== 'none') { root = r.chrootdirectory.replace(/%u/g, user).replace(/%h/g, u.home).replace(/\/$/, '');
    for (let p = root; p; p = p === '/' ? '' : dirname(p)) { const n = H.fs[real(H, p) || '']; if (!n) { log(`fatal: safely_chroot: stat("${p}"): No such file or directory`, 2); return { err: 'chroot' }; } if (n.t !== 'd' || n.u !== 0 || (n.m & 0o022)) { log(`fatal: bad ownership or modes for chroot directory ${p === root ? '' : 'component '}"${p}${p === root || p === '/' ? '' : '/'}"`, 2); return { err: 'chroot' }; } } }
  if (sftp && !r.subsystem && !forced) return { err: 'subsystem' }; if (!sftp && forced) return { err: 'sftponly' }; if (!sftp && /nologin$|false$/.test(u.shell)) return { err: 'nologin' }; if (sftp && !forced && !/^sftp\s+internal-sftp/.test(r.subsystem || '') && /nologin$|false$/.test(u.shell)) return { err: 'nologin' };
  ev(L, sftp ? 'sftp' : 'ssh', { h: H.name, user, ip }); const hm = root ? (H.fs[real(H, root + u.home) || ''] ? u.home : '/') : u.home; return { user, root, cwd: hm };
}
// ssh d'une machine à l'autre : la clé de l'alternant est déjà déposée partout (cours « Serveurs Linux en production »)
C.ssh = (c, a) => {
  const o = opts(a, 'pli'), t = o.args[0]; if (!t) { c.err('usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-l login_name] [-p port] destination [command [argument ...]]\n'); return 255; } const [u0, h0] = t.includes('@') ? t.split('@') : [o.v.l || c.user, t], L = c.L, r = resolve(L, c.H, h0);
  if (!r) { c.err(`ssh: Could not resolve hostname ${h0}: Name or service not known\n`); return 255; } if (!joint(L, c.H, r.ip)) { c.err(`ssh: connect to host ${h0} port 22: No route to host\n`); return 255; } const T = target(L, c.H, r.ip);
  if (!T || T.os !== 'debian') { c.err(T && T.kind === 'switch' ? `(simulation) ${T.name} a son propre onglet quand la mission en a besoin.\n` : `ssh: connect to host ${h0} port 22: Connection refused\n`); return 255; }
  if (!svcOn(T, 'ssh')) { c.err(`ssh: connect to host ${h0} port 22: Connection refused\n`); return 255; } if (u0 !== 'alternant') { c.err(`${u0}@${h0}: Permission denied (publickey).\n`); jlog(L, T, 'sshd-session', `Connection closed by authenticating user ${u0} ${conf(L, c.H).ip} port ${49000 + hash(String(L.now)) % 900} [preauth]`, 6, { unit: 'ssh.service', pid: T.nextPid++ }); return 255; }
  const pid = T.nextPid++, port = 49000 + pid % 900; jlog(L, T, 'sshd-session', `Accepted publickey for ${u0} from ${conf(L, c.H).ip} port ${port} ssh2: ED25519 SHA256:${X._.fakeB64('cle-alternant', 43)}`, 6, { unit: 'ssh.service', pid }); jlog(L, T, 'sshd-session', `pam_unix(sshd:session): session opened for user ${u0}(uid=1000) by ${u0}(uid=0)`, 6, { unit: 'ssh.service', pid });
  ev(L, 'ssh', { h: T.name, user: u0 }); if (o.args.length > 1) { const x = X.runAs(L, T.name, u0, o.args.slice(1).join(' ')); c.out(x.out); return x.code || 0; }
  c.out(`Linux ${T.name} ${T.kernel} #1 SMP PREEMPT_DYNAMIC Debian 6.12.57-1 (2025-11-05) x86_64\n\nLast login: ${fmt.date(L.now - 72e6).replace(' CET', '').replace(/ \d{4}$/, '')} from ${conf(L, c.H).ip}\n`); c.ctx.pushShell = { host: T.name, user: u0, cwd: '/home/' + u0, kind: 'ssh' }; return 0; };
C.scp = c => { c.err('(simulation) pas de copie de fichiers entre machines ici : écris directement sur la bonne machine.\n'); return 1; }; C['ssh-keygen'] = c => { c.err('(simulation) tes clés SSH sont déjà en place.\n'); return 1; };

// ===================================================================== heure
C.timedatectl = (c, a) => { const L = c.L, H = c.H; if (a[0] && a[0] !== 'status') { c.err('(simulation) timedatectl affiche seulement l\'état de l\'horloge ici.\n'); return 1; } const on = svcOn(H, 'systemd-timesyncd'), sy = on && online(L, H); c.out(`               Local time: ${fmt.sys(L.now)}\n           Universal time: ${fmt.sys(L.now - 3600e3).replace('CET', 'UTC')}\n                 RTC time: ${fmt.sys(L.now - 3600e3).replace(' CET', '')}\n                Time zone: Europe/Paris (CET, +0100)\nSystem clock synchronized: ${sy ? 'yes' : 'no'}\n              NTP service: ${on ? 'active' : 'inactive'}\n          RTC in local TZ: no\n`); return 0; };
// ===================================================================== ping, ip, ss
C.ping = (c, a) => {
  const o = opts(a, 'cWi'), n = Math.min(+(o.v.c || 4), 20), host = o.args[0], H = c.H, L = c.L; if (!host) { c.err('ping: usage error: Destination address required\n'); return 1; } const r = resolve(L, H, host); if (!r) { c.err(`ping: ${host}: ${rcOf(H).ns.some(s => joint(L, H, s)) ? 'Name or service not known' : 'Temporary failure in name resolution'}\n`); return 2; }
  const j = reach(L, H, r.ip); if (c.S) ev(L, 'ping', { to: nameOf(L, r.ip), h: H.name, ip: r.ip, name: host, ok: /^(ok|moi)$/.test(j) }); if (j === 'pas-ip') { c.err('ping: connect: Network is unreachable\n'); return 2; } const ok = j === 'ok' || j === 'moi', lbl = r.name !== r.ip ? `${r.name} (${r.ip})` : r.ip, ttl = j === 'moi' || inNet(r.ip, ip4(H.ip), H.net.len) ? 64 : 62, ts = []; let out = `PING ${r.name} (${r.ip}) 56(84) bytes of data.\n`;
  for (let k = 1; k <= n; k++) if (ok) { const t = j === 'moi' ? 0.03 + k % 3 / 100 : 0.4 + hash(host + k) % 30 / 100; ts.push(t); out += `64 bytes from ${lbl}: icmp_seq=${k} ttl=${ttl} time=${t.toFixed(3)} ms\n`; } else if (j === 'voisin' || j === 'passerelle') out += `From ${H.ip} icmp_seq=${k} Destination Host Unreachable\n`;
  out += `\n--- ${r.name} ping statistics ---\n${n} packets transmitted, ${ts.length} received, ${!ok && j !== 'loin' ? `+${n} errors, ` : ''}${ok ? 0 : 100}% packet loss, time ${(n - 1) * 1001 + 2}ms\n`; if (ok) out += `rtt min/avg/max/mdev = ${Math.min(...ts).toFixed(3)}/${(ts.reduce((x, y) => x + y, 0) / n).toFixed(3)}/${Math.max(...ts).toFixed(3)}/0.019 ms\n`; c.out(out); if (!o.v.c && c.tty) c.err('(simulation : ping s\'arrête après 4 paquets. Sur une vraie machine, il continue jusqu\'à Ctrl C.)\n'); return ok ? 0 : 1;
};
C.ip = (c, a) => { const H = c.H, w = a.filter(x => x[0] !== '-'), br = a.includes('-br'), N = H.net || {}, ll = X.ll6(H.mac); if (c.S) ev(c.L, 'ip', { h: H.name, w: w[0] || '' });
  if (/^a(d(dr?)?)?$|^address$/.test(w[0] || '')) { if (w[1] === 'add' || w[1] === 'del') { c.err(isRoot(c) ? '(simulation) règle l\'adresse dans /etc/network/interfaces : elle survivra au redémarrage.\n' : 'RTNETLINK answers: Operation not permitted\n'); return 2; } c.out(br ? `lo               UNKNOWN        127.0.0.1/8 ::1/128 \n${pad(IF, 17)}UP             ${N.ip ? `${N.ip}/${N.len} ` : ''}${ll}/64 \n` : `1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n    inet 127.0.0.1/8 scope host lo\n       valid_lft forever preferred_lft forever\n    inet6 ::1/128 scope host noprefixroute \n       valid_lft forever preferred_lft forever\n2: ${IF}: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000\n    link/ether ${H.mac} brd ff:ff:ff:ff:ff:ff\n    altname enp0s18\n${N.ip ? `    inet ${N.ip}/${N.len} brd ${f4((ip4(N.ip) | ~mask(N.len)) >>> 0)} scope global ${IF}\n       valid_lft forever preferred_lft forever\n` : ''}    inet6 ${ll}/64 scope link proto kernel_ll \n       valid_lft forever preferred_lft forever\n`); return 0; }
  if (/^r(o(u(te?)?)?)?$/.test(w[0] || '')) { c.out((N.gw ? `default via ${N.gw} dev ${IF} \n` : '') + (N.ip ? `${f4((ip4(N.ip) & mask(N.len)) >>> 0)}/${N.len} dev ${IF} proto kernel scope link src ${N.ip} \n` : '')); return 0; } if (/^l(i(nk?)?)?$/.test(w[0] || '')) { c.out(`1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN mode DEFAULT group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n2: ${IF}: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP mode DEFAULT group default qlen 1000\n    link/ether ${H.mac} brd ff:ff:ff:ff:ff:ff\n`); return 0; }
  if (!w[0]) { c.err('Usage: ip [ OPTIONS ] OBJECT { COMMAND | help }\n'); return 255; } c.err(`Object "${w[0]}" is unknown, try "ip help".\n`); return 255; };
C.ss = (c, a) => {
  const f = new Set(a.filter(x => /^-[a-zA-Z]+$/.test(x)).join('').replace(/-/g, '')); const t = f.has('t') || !f.has('u'), u = f.has('u') || !f.has('t'), pr = f.has('p'), num = f.has('n'); if (c.S) ev(c.L, 'ss', { h: c.H.name }); const SV = { 22: 'ssh', 514: 'syslog', 161: 'snmp', 162: 'snmp-trap', 53: 'domain', 80: 'http', 67: 'bootps', 123: 'ntp', 443: 'https', 953: 'rndc' }, rows = [];
  for (const p of c.H.procs) for (const x of p.ports || []) if ((x.proto === 'tcp' && t) || (x.proto === 'udp' && u)) rows.push([x.proto, x.proto === 'tcp' ? 'LISTEN' : 'UNCONN', x.proto === 'tcp' ? (p.comm === 'nginx' ? 511 : p.comm === 'named' ? 10 : 128) : 0, `${x.addr}:${num ? x.port : SV[x.port] || x.port}`, `0.0.0.0:*`, pr && isRoot(c) ? `users:(("${p.comm}",pid=${p.pid},fd=${3 + x.port % 9}))` : '']);
  if (!f.has('l') && !f.has('a')) rows.length = 0; rows.sort((x, y) => x[0] === y[0] ? +/(\d*)$/.exec(x[3])[1] - +/(\d*)$/.exec(y[3])[1] : x[0] < y[0] ? 1 : -1); const both = t && u; c.out(`${both ? 'Netid ' : ''}State  Recv-Q Send-Q Local Address:Port  Peer Address:Port${pr ? 'Process' : ''}\n` + rows.map(r => `${both ? pad(r[0], 6) : ''}${pad(r[1], 7)}${pad(0, 7)}${pad(r[2], 7)}${lpad(r[3], 18)}  ${lpad(r[4], 17)}${r[5] ? ' ' + r[5] : ''}`).join('\n') + (rows.length ? '\n' : '')); return 0; };

// ===================================================================== modèles de configuration, paquets, unités
const T = X.T = {
  iface: ip => `# This file describes the network interfaces available on your system\n# and how to activate them. For more information, see interfaces(5).\n\nsource /etc/network/interfaces.d/*\n\nauto lo\niface lo inet loopback\n\nauto ${IF}\niface ${IF} inet static\n    address ${ip}/24\n    gateway ${gwOf(ip)}\n`,
  site: (name, root) => `server {\n    listen 80 default_server;\n    server_name ${name};\n    root ${root};\n    index index.html;\n}\n`,
};
const SSHD = `# This is the sshd server system-wide configuration file.\n\nInclude /etc/ssh/sshd_config.d/*.conf\n\n#Port 22\n#PermitRootLogin prohibit-password\nPasswordAuthentication yes\nKbdInteractiveAuthentication no\nUsePAM yes\nX11Forwarding yes\nPrintMotd no\nAcceptEnv LANG LC_* COLORTERM NO_COLOR\nSubsystem sftp /usr/lib/openssh/sftp-server\n`;
pkg('bind9-host', '1:9.20.15-1~deb13u1', 'DNS Lookup Utility', [BIN + 'host']); pkg('ifupdown', '0.8.44', 'high level tools to configure network interfaces', [SBIN + 'ifup', SBIN + 'ifdown']);
pkg('nginx-common', '1.26.3-3+deb13u1', 'small, powerful, scalable web/proxy server - common files', [], { size: 192 });
pkg('nginx', '1.26.3-3+deb13u1', 'small, powerful, scalable web/proxy server', [SBIN + 'nginx'], { units: ['nginx.service'], size: 1450, deps: ['nginx-common'], conf: ['/etc/nginx'] });
PK.iproute2.bins.push(BIN + 'ss'); X.BASEPKG.push('bind9-host', 'ifupdown'); C.cron = c => { c.err('(simulation) cron se pilote avec systemctl.\n'); return 1; };
// description des unités ; les autres parties du simulateur ajoutent les leurs
const UNIT = X.UNIT = {
  'ssh.service': ['OpenBSD Secure Shell server', 'man:sshd(8)', '/usr/sbin/sshd -D', 'multi-user.target'], 'cron.service': ['Regular background program processing daemon', 'man:cron(8)', '/usr/sbin/cron -f', 'multi-user.target'],
  'networking.service': ['Raise network interfaces', 'man:interfaces(5)', '/usr/sbin/ifup -a --read-environment', 'multi-user.target', 'Type=oneshot\nRemainAfterExit=yes\n'],
  'systemd-journald.service': ['Journal Service', 'man:systemd-journald.service(8)', '/usr/lib/systemd/systemd-journald', null], 'systemd-logind.service': ['User Login Management', 'man:systemd-logind.service(8)', '/usr/lib/systemd/systemd-logind', null],
  'systemd-timesyncd.service': ['Network Time Synchronization', 'man:systemd-timesyncd.service(8)', '/usr/lib/systemd/systemd-timesyncd', 'sysinit.target'],
  'nginx.service': ['A high performance web server and a reverse proxy server', 'man:nginx(8)', '/usr/sbin/nginx -g \'daemon on; master_process on;\'', 'multi-user.target'],
};
const unitTxt = ([d, doc, ex, tg, x]) => `[Unit]\nDescription=${d}\nDocumentation=${doc}\nAfter=network.target\n\n[Service]\n${x || ''}ExecStart=${ex}\n${x ? '' : 'Restart=on-failure\n'}${tg ? `\n[Install]\nWantedBy=${tg}\n` : ''}`;
// fichiers posés par chaque paquet (X.PF : ceux des autres parties)
const PF = X.PF = {};
function pkgFiles(H, name, t) {
  const D = (p, m = 0o755, u = 0, g = 0) => { if (!H.fs[p]) H.fs[p] = { t: 'd', m, u, g, mt: t }; }, F = (p, c, m = 0o644, u = 0, g = 0) => { if (!H.fs[p]) H.fs[p] = { t: 'f', m, u, g, c, mt: t }; }, U = (n, id) => { const P = H.fs['/etc/passwd']; if (!new RegExp(`^${n}:`, 'm').test(P.c)) { P.c += `${n}:x:${id}:${id}::/nonexistent:/usr/sbin/nologin\n`; H.fs['/etc/group'].c += `${n}:x:${id}:\n`; H.fs['/etc/shadow'].c += `${n}:!:20465::::::\n`; } };
  if (name === 'nginx') { ['/etc/nginx', '/etc/nginx/sites-available', '/etc/nginx/sites-enabled', '/var/www', '/var/www/html', '/var/log/nginx'].forEach(p => D(p)); F('/etc/nginx/nginx.conf', 'user www-data;\nworker_processes auto;\npid /run/nginx.pid;\nerror_log /var/log/nginx/error.log;\n\nevents {\n    worker_connections 768;\n}\n\nhttp {\n    sendfile on;\n    include /etc/nginx/mime.types;\n    access_log /var/log/nginx/access.log;\n\n    include /etc/nginx/sites-enabled/*;\n}\n'); F('/etc/nginx/sites-available/default', 'server {\n    listen 80 default_server;\n    root /var/www/html;\n    index index.html index.htm index.nginx-debian.html;\n    server_name _;\n}\n'); if (!H.fs['/etc/nginx/sites-enabled/default']) H.fs['/etc/nginx/sites-enabled/default'] = { t: 'l', m: 0o777, u: 0, g: 0, to: '/etc/nginx/sites-available/default', mt: t }; F('/var/www/html/index.nginx-debian.html', '<!DOCTYPE html>\n<html>\n<head>\n<title>Welcome to nginx!</title>\n</head>\n<body>\n<h1>Welcome to nginx!</h1>\n<p>If you see this page, the nginx web server is successfully installed and\nworking. Further configuration is required.</p>\n</body>\n</html>\n'); F('/var/log/nginx/access.log', '', 0o640, 33, 4); F('/var/log/nginx/error.log', '', 0o640, 33, 4); }
  if (PF[name]) PF[name]({ H, D, F, U, t });
}
const enLink = (H, u, t) => { const tg = UNIT[u][3], lp = `/etc/systemd/system/${tg}.wants/${u}`; if (H.fs[lp]) return null; H.fs[lp] = { t: 'l', m: 0o777, u: 0, g: 0, to: '/usr/lib/systemd/system/' + u, mt: t }; return lp; };
// après « apt install » : fichiers, unité, activation et démarrage, comme les vrais paquets Debian
X.postInstall = (L, H, out, name) => {
  pkgFiles(H, name, L.now); const u = (PK[name].units || [])[0]; if (!u) return; H.fs['/usr/lib/systemd/system/' + u] = { t: 'f', m: 0o644, u: 0, g: 0, c: unitTxt(UNIT[u]), mt: L.now };
  const lp = enLink(H, u, L.now); if (lp) out(`Created symlink '${lp}' → '/usr/lib/systemd/system/${u}'.\n`); delete H.svc[u]; startUnit(L, H, u, {}); H.procs.filter(p => p.svc === u && !p.start).forEach(p => { p.start = L.now; });
};

// ===================================================================== les machines
function makeHost(L, name) {
  const def = HOSTS[name], old = L.boot - 6 * 864e5; const H = { name, os: 'debian', ip: null, net: {}, mac: def.mac, mem: def.mem, fs: {}, svc: {}, procs: [], journal: [], pkgs: {}, nextPid: 380, boot: L.boot, machineId: hex(name + 'mid', 32), kernel: '6.12.57+deb13-amd64', upgradable: {}, pw: { alternant: X.PASS }, last: {}, held: [], lect: { alternant: 1 } };
  const D = (p, m = 0o755, u = 0, g = 0) => { H.fs[p] = { t: 'd', m, u, g, mt: old }; }, F = (p, c, m = 0o644, u = 0, g = 0, o = {}) => { H.fs[p] = Object.assign({ t: 'f', m, u, g, c, mt: old }, o); }, Ln = (p, to) => { H.fs[p] = { t: 'l', m: 0o777, u: 0, g: 0, to, mt: old }; };
  ['/', '/boot', '/dev', '/etc', '/home', '/media', '/mnt', '/opt', '/run', '/srv', '/usr', '/var', '/usr/bin', '/usr/sbin', '/usr/games', '/usr/lib', '/usr/lib/systemd', '/usr/lib/systemd/system', '/usr/local', '/usr/local/bin', '/usr/local/sbin', '/usr/share', '/usr/share/doc', '/var/cache', '/var/lib', '/var/log', '/var/log/apt', '/var/mail', '/var/spool', '/etc/systemd', '/etc/systemd/system', '/etc/systemd/system/multi-user.target.wants', '/etc/systemd/system/sysinit.target.wants', '/etc/systemd/system/timers.target.wants', '/etc/ssh', '/etc/ssh/sshd_config.d', '/etc/network', '/etc/network/interfaces.d', '/etc/apt', '/etc/apt/sources.list.d', '/etc/skel', '/etc/sudoers.d'].forEach(p => D(p));
  D('/root', 0o700); D('/tmp', 0o1777); D('/var/tmp', 0o1777); Ln('/bin', 'usr/bin'); Ln('/sbin', 'usr/sbin'); Ln('/lib', 'usr/lib'); F('/dev/null', '', 0o666, 0, 0, { dev: '1, 3' });
  F('/etc/os-release', 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION="13 (trixie)"\nVERSION_CODENAME=trixie\nID=debian\nHOME_URL="https://www.debian.org/"\n');
  F('/etc/hostname', name + '\n'); F('/etc/hosts', `127.0.0.1\tlocalhost\n127.0.1.1\t${name}\n`); F('/etc/resolv.conf', 'search aurora-sport.fr\nnameserver 10.20.0.53\n'); F('/etc/network/interfaces', T.iface(def.ip));
  const users = [['root', 0, 0, 'root', '/root', '/bin/bash'], ['daemon', 1, 1, 'daemon', '/usr/sbin', '/usr/sbin/nologin'], ['bin', 2, 2, 'bin', '/bin', '/usr/sbin/nologin'], ['www-data', 33, 33, 'www-data', '/var/www', '/usr/sbin/nologin'], ['nobody', 65534, 65534, 'nobody', '/nonexistent', '/usr/sbin/nologin'], ['sshd', 101, 65534, '', '/run/sshd', '/usr/sbin/nologin'], ['alternant', 1000, 1000, 'Alternant support,,,', '/home/alternant', '/bin/bash'], ['quentin', 1001, 1001, 'Quentin (administrateur),,,', '/home/quentin', '/bin/bash']];
  const groups = [['root', 0, ''], ['daemon', 1, ''], ['bin', 2, ''], ['adm', 4, 'alternant,quentin'], ['sudo', 27, 'alternant,quentin'], ['www-data', 33, ''], ['shadow', 42, ''], ['users', 100, 'alternant,quentin'], ['nogroup', 65534, ''], ['alternant', 1000, ''], ['quentin', 1001, '']];
  F('/etc/passwd', users.map(u => [u[0], 'x', ...u.slice(1)].join(':')).join('\n') + '\n'); F('/etc/group', groups.map(g => `${g[0]}:x:${g[1]}:${g[2]}`).join('\n') + '\n'); F('/etc/shadow', users.map(u => `${u[0]}:${u[1] >= 1000 && u[1] < 2000 ? '$y$j9T$' + X._.fakeB64(u[0] + name, 22) + '$' + X._.fakeB64(u[0] + name + 'h', 43) : '*'}:20465:0:99999:7:::`).join('\n') + '\n', 0o640, 0, 42);
  F('/etc/sudoers', '#\n# This file MUST be edited with the \'visudo\' command as root.\n#\nDefaults\tenv_reset\nDefaults\tmail_badpass\nDefaults\tsecure_path="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"\n\nroot\tALL=(ALL:ALL) ALL\n%sudo\tALL=(ALL:ALL) ALL\n\n@includedir /etc/sudoers.d\n', 0o440);
  F('/etc/skel/.bashrc', '# ~/.bashrc: executed by bash(1) for non-login shells.\nHISTSIZE=1000\nalias ls=\'ls --color=auto\'\n'); F('/etc/skel/.profile', '# ~/.profile\n'); for (const u of users) if (u[1] >= 1000 && u[1] < 2000) X._.mkHome(H, u[4], u[1], u[2], old);
  F('/etc/apt/sources.list.d/debian.sources', 'Types: deb\nURIs: http://deb.debian.org/debian\nSuites: trixie trixie-updates\nComponents: main non-free-firmware\nSigned-By: /usr/share/keyrings/debian-archive-keyring.pgp\n'); F('/etc/ssh/sshd_config', SSHD); F('/var/log/apt/history.log', '');
  for (const p of X.BASEPKG) installBins(H, p, old); for (const u of ['ssh.service', 'cron.service', 'networking.service', 'systemd-journald.service', 'systemd-logind.service', 'systemd-timesyncd.service']) { F('/usr/lib/systemd/system/' + u, unitTxt(UNIT[u])); if (UNIT[u][3]) enLink(H, u, old); }
  H.mounts = [{ dev: '/dev/sda1', mp: '/', fs: 'ext4', size: 19.5 * GB, target: 0.09 }, { dev: 'udev', mp: '/dev', fs: 'devtmpfs', size: 980 * MB, fixed: 0 }, { dev: 'tmpfs', mp: '/run', fs: 'tmpfs', size: 197 * MB, fixed: 0.6 * MB }]; return H;
}
X.bootHost = (L, H) => {
  const t = L.now; L.now = H.boot; jlog(L, H, 'kernel', `Linux version ${H.kernel} (debian-kernel@lists.debian.org) #1 SMP PREEMPT_DYNAMIC Debian 6.12.57-1 (2025-11-05)`, 5); mkProc(H, { pid: 1, ppid: 0, cmd: '/sbin/init', comm: 'systemd', rss: 13640, mem: 0.3, start: H.boot }); H.nextPid = 380;
  for (const u of ['systemd-journald.service', 'systemd-logind.service', 'networking.service', 'systemd-timesyncd.service', 'rsyslog.service', 'cron.service', 'ssh.service', 'snmpd.service', 'nginx.service', 'centengine.service']) if (H.fs['/usr/lib/systemd/system/' + u] && X._.isEnabled(H, u) !== 'disabled') { L.now += 700; startUnit(L, H, u, {}); }
  H.procs.filter(p => !p.start).forEach(p => { p.start = L.now; }); for (const n of X._.unitFiles(H)) { const s = H.svc[n]; if (s && s.loaded == null) s.loaded = X._.unitText(H, n); } L.now = t;
};
// un paquet déjà installé quand la mission commence ; on = false : installé mais pas activé au démarrage
X.pose = (L, H, name, on = true) => { const t = L.boot - 864e5; installBins(H, name, t); for (const d of PK[name].deps || []) installBins(H, d, t); pkgFiles(H, name, t); const u = (PK[name].units || [])[0]; if (!u) return; H.fs['/usr/lib/systemd/system/' + u] = { t: 'f', m: 0o644, u: 0, g: 0, c: unitTxt(UNIT[u]), mt: t }; if (on) enLink(H, u, t); };

// ===================================================================== aide des commandes (--help, man, ligne « (aide) »)
const doc = X.doc = (n, short, use, fr, o = [], sec = 8) => { DOC[n] = { sec, short, use: [].concat(use), desc: short[0].toUpperCase() + short.slice(1) + '.', opts: o, fr }; };
doc('ip', 'show / manipulate routing, network devices, interfaces and tunnels', 'ip [ OPTIONS ] OBJECT { COMMAND | help }', 'ip montre les réglages réseau. ip -br a : les adresses, en bref. ip r : la table de routage.', [['a, addr', 'show addresses'], ['r, route', 'show the routing table'], ['-br, -brief', 'print only basic information in a tabular format']]);
doc('ping', 'send ICMP ECHO_REQUEST to network hosts', 'ping [options] <destination>', 'ping demande à une machine si elle répond. -c 2 : deux essais, puis arrêt.', [['-c <count>', 'stop after <count> replies']]);
doc('ss', 'another utility to investigate sockets', 'ss [options] [ FILTER ]', 'ss liste les ports. -t : TCP, -u : UDP, -l : ceux qui attendent un client, -n : en chiffres, -p : le programme (avec sudo).', [['-t, --tcp', 'display only TCP sockets'], ['-u, --udp', 'display only UDP sockets'], ['-l, --listening', 'display listening sockets'], ['-n, --numeric', 'don\'t resolve service names'], ['-p, --processes', 'show process using socket']]);
doc('host', 'DNS lookup utility', 'host [-t type] {name} [server]', 'host traduit un nom en adresse, ou l\'inverse.', [], 1);
doc('nginx', 'HTTP and reverse proxy server', 'nginx [-t]', 'nginx -t relit la configuration du serveur web sans l\'appliquer.', [['-t', 'test configuration and exit']]);
doc('sshd', 'OpenSSH daemon', 'sshd [-t]', 'sshd -t relit la configuration de SSH. Rien ne s\'affiche : aucune faute.', [['-t', 'test mode: only check the validity of the configuration file']]);
doc('timedatectl', 'control the system time and date', 'timedatectl [status]', 'timedatectl affiche l\'heure, le fuseau et l\'état de la synchronisation.', [], 1);
doc('ifup', 'take a network interface up', 'ifup IFACE', 'ifup allume une carte réseau selon /etc/network/interfaces.'); doc('ifdown', 'take a network interface down', 'ifdown IFACE', 'ifdown éteint une carte réseau.');
doc('ln', 'make links between files', 'ln [OPTION]... TARGET LINK_NAME', 'ln -s cible nom crée un lien symbolique : un raccourci vers un autre fichier.', [['-s, --symbolic', 'make symbolic links instead of hard links']], 1); doc('diff', 'compare files line by line', 'diff [OPTION]... FILE1 FILE2', 'diff montre les lignes qui changent entre deux fichiers. < : l\'ancien, > : le nouveau.', [], 1);
doc('ssh', 'OpenSSH remote login client', 'ssh [user@]hostname [command]', 'ssh ouvre un terminal sur une autre machine. exit te ramène ici.', [], 1);
doc('curl', 'transfer a URL', 'curl [options...] <url>', 'curl demande une page web et l\'affiche en texte. -I : seulement l\'en-tête, avec le code de réponse.', [['-I, --head', 'Show document info only'], ['-o, --output <file>', 'Write to file instead of stdout'], ['-s, --silent', 'Silent mode']], 1);

Object.assign(X, { DOMAINE, IF, ev, seen, ip4, f4, inNet, cidr, conf, dev, devs, devByIp, nameOf, reach, joint, online, target, isIp, ngxParse, httpReq, REASON, sshLogin, sshdParse, sshRules, makeHost, svcOn, lc, nodot });
})(typeof window !== 'undefined' ? window : globalThis);

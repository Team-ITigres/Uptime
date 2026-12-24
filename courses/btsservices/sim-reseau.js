/* Uptime · Installer les services du réseau (BTS SIO SISR) — simulateur, partie 3 : le réseau de l'atelier et ses services.
   Adresse de la carte (ifupdown), DHCP (Kea 2.6), DNS (BIND 9.20), web (nginx 1.26), dépôt SFTP (OpenSSH 10), heure (chrony 4.6).
   Chaque service lit son vrai fichier de configuration au démarrage : tant qu'il n'est pas relancé, il garde l'ancien réglage. */
(function (G) {
'use strict';
const X = G.BSV;
const { BIN, C, GB, KINDS, MB, MON, PK, SBIN, basename, can, clone, dirname, fmt, fsz, gids, gname, hash, hex, installBins, isRoot, kids, lines, loc, lpad, mkProc, node, norm,
  openWriter, opts, p2, pad, pkg, pw, real, startUnit, stopUnit, traverse, svcOf, readFile } = X._;
const jlog = X.jlog, DOC = X.DOC;
const lc = s => String(s).toLowerCase(), nodot = s => lc(s).replace(/\.$/, '');
const ev = (L, k, o = {}) => { if (L.mute) return; (L.st.ev = L.st.ev || []).push(Object.assign({ k, t: L.now }, o)); if (L.st.ev.length > 260) L.st.ev.splice(0, 60); };
const seen = (L, k, f) => (L.st.ev || []).some(e => e.k === k && (!f || f(e)));

// ===================================================================== adresses IPv4
function ip4(s) { const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(s == null ? '' : s).trim()); if (!m) return null; const o = m.slice(1).map(Number); return o.some(x => x > 255) ? null : ((o[0] << 24) >>> 0) + (o[1] << 16) + (o[2] << 8) + o[3]; }
const f4 = n => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
const mask = l => l === 0 ? 0 : (0xffffffff << (32 - l)) >>> 0;
const inNet = (ip, n, l) => { const a = typeof ip === 'number' ? ip : ip4(ip); return a != null && ((a & mask(l)) >>> 0) === ((n & mask(l)) >>> 0); };
function cidr(s) { const m = /^([\d.]+)\/(\d{1,2})$/.exec(String(s || '').trim()); if (!m) return null; const n = ip4(m[1]), l = +m[2]; return n == null || l > 32 ? null : { n: (n & mask(l)) >>> 0, l, raw: n }; }
function m2l(m) { if (/^\d{1,2}$/.test(m || '')) return +m <= 32 ? +m : null; const n = ip4(m); if (n == null) return null; let l = 0; while (l < 32 && (n & (0x80000000 >>> l))) l++; return mask(l) === n ? l : null; }

// ===================================================================== le plan : réseaux, appareils voisins, serveurs du siège
const SEG = { atelier: { gw: '10.10.60.1', n: ip4('10.10.60.0'), l: 26 }, boutique: { gw: '10.10.40.1', n: ip4('10.10.40.0'), l: 26 } };
const LOIN = { '10.10.20.53': 'srv-dns01.aurora-sport.fr', '10.10.20.11': 'srv-fichiers.aurora-sport.fr', '10.10.20.10': 'srv-ad01.aurora-sport.fr', '203.0.113.80': 'www.aurora-sport.fr', '198.51.100.21': 'ntp1.example.net', '198.51.100.34': 'ntp2.example.net', '151.101.2.132': 'deb.debian.org', '151.101.130.132': 'security.debian.org' };
const SIEGE = '10.10.20.53';
const R = (name, type, data, ttl = 3600) => ({ name, type, data, ttl });
const SOA_SIEGE = R('aurora-sport.fr', 'SOA', 'srv-dns01.aurora-sport.fr. admin.aurora-sport.fr. 2026121401 3600 900 1209600 3600');
const ZSIEGE = [SOA_SIEGE, R('aurora-sport.fr', 'NS', 'srv-dns01.aurora-sport.fr.'), R('srv-dns01.aurora-sport.fr', 'A', SIEGE), R('srv-fichiers.aurora-sport.fr', 'A', '10.10.20.11'), R('srv-ad01.aurora-sport.fr', 'A', '10.10.20.10'), R('ntp.aurora-sport.fr', 'CNAME', 'srv-dns01.aurora-sport.fr.'), R('www.aurora-sport.fr', 'A', '203.0.113.80'), R('intranet.aurora-sport.fr', 'CNAME', 'srv-fichiers.aurora-sport.fr.'), R('rt-atelier.aurora-sport.fr', 'A', '10.10.60.1')];
const ZNET = [R('deb.debian.org', 'A', '151.101.2.132', 300), R('security.debian.org', 'A', '151.101.130.132', 300), R('www.example.com', 'A', '192.0.2.80', 300), R('2.debian.pool.ntp.org', 'A', '198.51.100.21', 150), R('2.debian.pool.ntp.org', 'A', '198.51.100.34', 150), R('www.aurora-sport.fr', 'A', '203.0.113.80')];
const PTRS = { '10.10.20.53': 'srv-dns01.aurora-sport.fr.', '10.10.20.11': 'srv-fichiers.aurora-sport.fr.', '10.10.20.10': 'srv-ad01.aurora-sport.fr.' };

// configuration IP en vigueur d'un appareil : serveur Linux, poste Windows ou appareil sans terminal
function conf(L, D) {
  if (D.os === 'debian') return D.net || {};
  if (D.kind === 'win') return X.winConf(L, D);
  return D.ip ? { ip: D.ip, len: 26, gw: SEG[D.seg].gw } : D.lease ? { ip: D.lease.ip, len: D.lease.len, gw: D.lease.gw } : {};
}
const devs = L => [...Object.values(L.H), ...Object.values(L.W), ...Object.values(L.P)];
const devByIp = (L, ip, seg) => devs(L).find(D => (!seg || D.seg === seg) && conf(L, D).ip === ip) || null;
// un appareil peut-il joindre cette adresse ? 'ok' | 'moi' | 'pas-ip' | 'voisin' (personne à cette adresse) | 'passerelle' (réglage de sortie faux) | 'loin' (perdu au-delà)
function reach(L, D, ip) {
  if (ip4(ip) == null) return 'loin'; if (inNet(ip, ip4('127.0.0.0'), 8)) return 'moi'; const c = conf(L, D);
  if (!c.ip) return 'pas-ip'; if (ip === c.ip) return 'moi';
  if (inNet(ip, ip4(c.ip), c.len)) return ip === SEG[D.seg].gw || devByIp(L, ip, D.seg) ? 'ok' : 'voisin';
  if (!c.gw) return 'pas-ip'; if (!inNet(c.gw, ip4(c.ip), c.len) || c.gw !== SEG[D.seg].gw) return 'passerelle';
  if (L.coupe) return 'loin'; return LOIN[ip] || Object.values(SEG).some(s => s.gw === ip) || devByIp(L, ip) ? 'ok' : 'loin';
}
X.ll6 = m => `fe80::be24:11ff:fe${m.slice(9, 11)}:${parseInt(m.slice(12, 14) + m.slice(15), 16).toString(16)}`;
const joint = (L, D, ip) => /^(ok|moi)$/.test(reach(L, D, ip));
const online = (L, D) => joint(L, D, '151.101.2.132');
// machine qui porte cette adresse, vue depuis D
const target = (L, D, ip) => inNet(ip, ip4('127.0.0.0'), 8) || conf(L, D).ip === ip ? D : devByIp(L, ip);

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

// ===================================================================== Kea : lecture du JSON (commentaires admis), contrôle, bail
const DHCP4KW = ['interfaces-config', 'control-socket', 'control-sockets', 'lease-database', 'valid-lifetime', 'min-valid-lifetime', 'max-valid-lifetime', 'renew-timer', 'rebind-timer', 'option-data', 'option-def', 'subnet4', 'shared-networks', 'hooks-libraries', 'loggers', 'multi-threading', 'authoritative', 'reservations', 'client-classes', 'dhcp-ddns', 'expired-leases-processing', 'comment', 'user-context'];
const SUB4KW = ['id', 'subnet', 'pools', 'option-data', 'reservations', 'valid-lifetime', 'renew-timer', 'rebind-timer', 'relay', 'interface', 'client-class', 'user-context', 'comment', 'authoritative'];
const OPTC = { 'subnet-mask': 1, routers: 3, 'time-servers': 4, 'domain-name-servers': 6, 'host-name': 12, 'domain-name': 15, 'broadcast-address': 28, 'ntp-servers': 42, 'domain-search': 119 };
const OPTIP = ['routers', 'domain-name-servers', 'ntp-servers', 'time-servers', 'broadcast-address'];
function keaJson(text) {
  const s = String(text || ''); let i = 0; const at = p => { const pre = s.slice(0, p).split('\n'); return [pre.length, pre[pre.length - 1].length + 1]; };
  const ws = () => { for (;;) { while (i < s.length && /\s/.test(s[i])) i++; if (s[i] === '#' || (s[i] === '/' && s[i + 1] === '/')) { while (i < s.length && s[i] !== '\n') i++; continue; } if (s[i] === '/' && s[i + 1] === '*') { const j = s.indexOf('*/', i + 2); i = j < 0 ? s.length : j + 2; continue; } break; } };
  const fail = exp => { ws(); const [l, col] = at(i); let tok, n = 1; if (i >= s.length) tok = 'end of file'; else if (s[i] === '"') { const j = s.indexOf('"', i + 1); const w = s.slice(i + 1, j < 0 ? s.length : j); n = w.length + 2; const k = /^\s*:/.test(s.slice(j + 1)); tok = k && (DHCP4KW.includes(w) || SUB4KW.includes(w) || ['pool', 'name', 'data', 'hw-address', 'ip-address', 'hostname'].includes(w)) ? w : 'constant string'; } else if (s[i] === ',') tok = '","'; else if (/[{}[\]:]/.test(s[i])) tok = s[i]; else if (/[-\d]/.test(s[i])) { tok = 'integer'; n = /^-?\d+/.exec(s.slice(i))[0].length; } else { const [ll, cc] = at(i); throw { kea: `${ll}.${cc}: Invalid character: ${s[i]}` }; }
    throw { kea: `${l}.${col}${n > 1 ? '-' + (col + n - 1) : ''}: syntax error, unexpected ${tok}${exp ? ', expecting ' + exp : ''}` }; };
  const str = () => { const j = s.indexOf('"', i + 1), e = s.indexOf('\n', i); if (j < 0 || (e >= 0 && e < j)) { const [l, col] = at(i); throw { kea: `${l}.${col}: Invalid character: "` }; } const v = s.slice(i + 1, j); i = j + 1; return v; };
  const val = () => { ws(); const c = s[i];
    if (c === '{') { i++; const o = {}; Object.defineProperty(o, '__p', { value: {}, enumerable: false }); ws(); if (s[i] === '}') { i++; return o; }
      for (;;) { ws(); if (s[i] !== '"') { if (s[i] === '}') { i++; return o; } fail(); } const p = i, k = str(); o.__p[k] = p; ws(); if (s[i] !== ':') fail(':'); i++; o[k] = val(); ws(); if (s[i] === ',') { i++; continue; } if (s[i] === '}') { i++; return o; } fail('"," or }'); } }
    if (c === '[') { i++; const a = []; ws(); if (s[i] === ']') { i++; return a; } for (;;) { a.push(val()); ws(); if (s[i] === ',') { i++; ws(); if (s[i] === ']') { i++; return a; } continue; } if (s[i] === ']') { i++; return a; } fail('"," or ]'); } }
    if (c === '"') return str(); const m = /^(-?\d+(\.\d+)?|true|false|null)/.exec(s.slice(i)); if (m) { i += m[0].length; return JSON.parse(m[0]); } return fail(); };
  const v = val(); ws(); if (i < s.length) fail('end of file'); return { v, at };
}
function keaCheck(text, file) {
  let P; try { P = keaJson(text); } catch (e) { if (e && e.kea) return { err: `${file}:${e.kea}` }; throw e; }
  const j = P.v, src = String(text), pos = nd => { const i = src.indexOf(nd); const [l, c] = P.at(Math.max(0, i)); return `${l}:${c}`; }, kwAt = (o, k) => { const [l, c] = P.at(o.__p[k]); return `${l}.${c}-${c + k.length + 1}`; };
  if (!j || !j.Dhcp4) return { err: `${file}:1.1: syntax error, unexpected end of file, expecting Dhcp4` }; const D4 = j.Dhcp4;
  for (const k of Object.keys(j)) if (k !== 'Dhcp4') return { err: `${file}:${kwAt(j, k)}: got unexpected keyword "${k}" in toplevel map.` };
  for (const k of Object.keys(D4)) if (!DHCP4KW.includes(k)) return { err: `${file}:${kwAt(D4, k)}: got unexpected keyword "${k}" in Dhcp4 map.` };
  const errs = [], optl = arr => { const o = {}; for (const x of arr || []) { if (!OPTC[x.name]) { errs.push(`definition for the option 'dhcp4.${x.name}' does not exist (${file}:${pos('"' + x.name + '"')})`); continue; } const data = String(x.data == null ? '' : x.data); if (OPTIP.includes(x.name)) { const ips = data.split(',').map(t => t.trim()).filter(Boolean), bad = ips.find(t => ip4(t) == null); if (bad || !ips.length) { errs.push(`option data does not match option definition (space: dhcp4, code: ${OPTC[x.name]}): Failed to convert string to address '${bad || ''}': Invalid argument (${file}:${pos(data)})`); continue; } o[x.name] = ips; } else o[x.name] = data; } return o; };
  const ifs = ((D4['interfaces-config'] || {}).interfaces || []).slice(); for (const n of ifs) if (n !== '*' && n.split('/')[0] !== IF && n !== 'lo') errs.push(`Failed to select interface: interface '${n}' doesn't exist in the system (${file}:${pos('"' + n + '"')})`);
  const gopts = optl(D4['option-data']), valid = +D4['valid-lifetime'] || 7200, subs = [], ids = new Set();
  for (const s of D4.subnet4 || []) {
    for (const k of Object.keys(s)) if (!SUB4KW.includes(k)) return { err: `${file}:${kwAt(s, k)}: got unexpected keyword "${k}" in subnet4 map.` };
    const c = cidr(s.subnet); if (!c) { errs.push(`subnet configuration failed: Failed to convert string to address '${s.subnet}' (${file}:${pos('"subnet"')})`); continue; }
    if (s.id != null && ids.has(+s.id)) { errs.push(`subnet configuration failed: ID of the new IPv4 subnet '${s.id}' is already in use (${file}:${pos('"id"')})`); continue; } ids.add(+s.id);
    const pools = [], res = [];
    for (const p of s.pools || []) { const m = /^\s*([\d.]+)\s*-\s*([\d.]+)\s*$/.exec(p.pool || ''), a = m && ip4(m[1]), b = m && ip4(m[2]); if (a == null || b == null || a > b) { errs.push(`Failed to create pool defined by: ${p.pool} (${file}:${pos(String(p.pool))})`); continue; }
      if (!inNet(a, c.n, c.l) || !inNet(b, c.n, c.l)) { errs.push(`subnet configuration failed: a pool of type V4, with the following address range: ${f4(a)}-${f4(b)} does not match the prefix of a subnet: ${f4(c.n)}/${c.l} to which it is being added (${file}:${pos(String(p.pool))})`); continue; } pools.push([a, b]); }
    for (const r of s.reservations || []) { const a = ip4(r['ip-address']), mac = lc(r['hw-address'] || ''); if (!/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/.test(mac)) { errs.push(`failed to add new host using the HW address '${mac}': invalid format of the decoded string '${mac}' (${file}:${pos('"reservations"')})`); continue; } if (r['ip-address'] != null && (a == null || !inNet(a, c.n, c.l))) { errs.push(`specified reservation '${r['ip-address']}' is not within the IPv4 subnet '${f4(c.n)}/${c.l}' (${file}:${pos(String(r['ip-address']))})`); continue; } if (res.some(x => x.mac === mac)) { errs.push(`failed to add new host using the HW address '${mac}' to the IPv4 subnet id '${s.id}' for the address ${r['ip-address']}: There's already a reservation for this address (${file}:${pos(mac)})`); continue; } res.push({ mac, ip: r['ip-address'], host: r.hostname || '' }); }
    subs.push({ id: +s.id || subs.length + 1, n: c.n, l: c.l, net: f4(c.n) + '/' + c.l, pools, res, opts: optl(s['option-data']), valid: s['valid-lifetime'] != null ? +s['valid-lifetime'] : null });
  }
  return errs.length ? { err: errs[0] } : { cfg: { ifs, gopts, valid, subs } };
}
const KEAF = '/etc/kea/kea-dhcp4.conf', KEAL = '/var/lib/kea/kea-leases4.csv';
const keaLine = (L, pid, lvl, m) => `${fmt.isot(L.now)}.${String(L.kt === L.now ? L.kn = Math.min(999, L.kn + 4) : (L.kt = L.now, L.kn = 100 + hash(String(L.now)) % 500)).padStart(3, '0')} ${pad(lvl, 5)} [kea-dhcp4.${/LEASE/.test(m) ? 'leases' : /ALLOC_ENGINE/.test(m) ? 'alloc-engine' : /DHCPSRV/.test(m) ? 'dhcpsrv' : 'dhcp4'}/${pid}.140245829887872] ${m}`;
const klog = (L, H, lvl, m) => { const s = H.svc['kea-dhcp4-server.service'] || {}, pid = s.mainPid || H.nextPid; jlog(L, H, 'kea-dhcp4', keaLine(L, pid, lvl, m), lvl === 'ERROR' ? 3 : lvl === 'WARN' ? 4 : 6, { unit: 'kea-dhcp4-server.service', pid }); };
KINDS['kea-dhcp4-server.service'] = { start(L, H, name) {
  const pid = H.nextPid, f = node(H, KEAF), r = f ? keaCheck(f.c, KEAF) : { err: `Unable to open file ${KEAF}` }; const s = svcOf(H, name); s.mainPid = pid;
  if (!f || !can(H, '_kea', KEAF, 'r')) r.err = `Unable to open file ${KEAF}`;
  klog(L, H, 'INFO', 'DHCP4_STARTING Kea DHCPv4 server version 2.6.3 (stable) starting');
  if (r.err) { H.nextPid++; klog(L, H, 'ERROR', `DHCP4_INIT_FAIL failed to initialize Kea server: configuration error using file '${KEAF}': ${r.err}`); return { ok: false, code: '1/FAILURE', exec: { pid, exe: `/usr/sbin/kea-dhcp4 -c ${KEAF}`, code: 1 } }; }
  H.kea = r.cfg; const on = !!H.ip && r.cfg.ifs.some(i => i === '*' || i.split('/')[0] === IF);
  const p = mkProc(H, { user: '_kea', cmd: `/usr/sbin/kea-dhcp4 -c ${KEAF}`, comm: 'kea-dhcp4', svc: name, rss: 18400, mem: 0.9, ports: on ? [{ proto: 'udp', addr: H.ip, port: 67 }] : [] });
  for (const x of r.cfg.subs) klog(L, H, 'INFO', `DHCPSRV_CFGMGR_NEW_SUBNET4 a new subnet has been added to configuration: ${x.net} with params: valid-lifetime=${x.valid != null ? x.valid : r.cfg.valid}`);
  if (on) klog(L, H, 'INFO', `DHCPSRV_CFGMGR_ADD_IFACE listening on interface ${IF}`); else klog(L, H, 'WARN', 'DHCPSRV_NO_SOCKETS_OPEN no interface configured to listen to DHCP traffic');
  klog(L, H, 'INFO', `DHCP4_STARTED Kea DHCPv4 server version 2.6.3 started`); H.keaOn = on; s.active = 'active';
  for (const D of Object.values(L.P)) if (D.seg === H.seg && !D.ip && D.on !== false) dhcp(L, D);
  return { ok: true, pid: p.pid }; }, stop(L, H) { H.keaOn = false; } };
const keaFile = H => { const n = H.fs[KEAL]; if (!n) return; n.c = 'address,hwaddr,client_id,valid_lifetime,expire,subnet_id,fqdn_fwd,fqdn_rev,hostname,state,user_context,pool_id\n' + (H.leases || []).map(l => `${l.ip},${l.mac},${l.passive ? '' : '01:' + l.mac},${l.valid},${Math.floor(l.exp / 1000)},${l.sid},0,0,${lc(l.host)},0,,0`).join('\n') + ((H.leases || []).length ? '\n' : ''); };
function keaServe(L, H, D) {
  if (!H.keaOn || (H.svc['kea-dhcp4-server.service'] || {}).active !== 'active' || !H.ip) return null; const S = H.kea.subs.find(s => inNet(H.ip, s.n, s.l)); const id = `[hwtype=1 ${D.mac}], cid=[${D.kind === 'win' ? '01:' + D.mac : 'no info'}], tid=0x${hex(D.mac + L.now, 8)}`;
  if (!S) { klog(L, H, 'WARN', `DHCP4_SUBNET_SELECTION_FAILED ${id}: failed to select subnet for the client`); return null; }
  H.leases = (H.leases || []).filter(l => l.exp > L.now); const rs = S.res.find(r => r.mac === D.mac), cur = H.leases.find(l => l.mac === D.mac), took = ip => H.leases.some(l => l.ip === ip && l.mac !== D.mac) || S.res.some(r => r.ip === ip && r.mac !== D.mac);
  let ip = rs && rs.ip; if (!ip && cur && !took(cur.ip) && S.pools.some(([a, b]) => ip4(cur.ip) >= a && ip4(cur.ip) <= b)) ip = cur.ip;
  if (!ip) for (const [a, b] of S.pools) { for (let k = a; k <= b && !ip; k++) if (!took(f4(k))) ip = f4(k); if (ip) break; }
  if (!ip) { klog(L, H, 'WARN', `ALLOC_ENGINE_V4_ALLOC_FAIL_SUBNET ${id}: failed to allocate an IPv4 address in the subnet ${S.net}, subnet-id ${S.id}, shared network (none)`); klog(L, H, 'WARN', S.pools.length ? `ALLOC_ENGINE_V4_ALLOC_FAIL ${id}: failed to allocate an IPv4 address after ${S.pools.reduce((n, [a, b]) => n + b - a + 1, 0)} attempt(s)` : `ALLOC_ENGINE_V4_ALLOC_FAIL_NO_POOLS ${id}: no pools were available for the address allocation`); return null; }
  const o = Object.assign({}, H.kea.gopts, S.opts), valid = S.valid != null ? S.valid : H.kea.valid; H.leases = H.leases.filter(l => l.mac !== D.mac); H.leases.push({ ip, mac: D.mac, host: D.name, valid, exp: L.now + valid * 1000, sid: S.id, passive: D.kind !== 'win' }); H.leases.sort((a, b) => ip4(a.ip) - ip4(b.ip)); keaFile(H);
  klog(L, H, 'INFO', `DHCP4_LEASE_OFFER ${id}: lease ${ip} will be offered`); klog(L, H, 'INFO', `DHCP4_LEASE_ALLOC ${id}: lease ${ip} has been allocated for ${valid} seconds`);
  return { ip, len: S.l, gw: (o.routers || [])[0] || null, dns: o['domain-name-servers'] || [], dom: o['domain-name'] || '', srv: H.ip, t: L.now, valid };
}
// la demande part en diffusion : le premier serveur du même réseau qui accepte l'emporte
function dhcp(L, D) {
  let l = null; for (const H of Object.values(L.H)) if (H !== D && H.seg === D.seg) l = l || keaServe(L, H, D);
  for (const W of Object.values(L.W)) if (W !== D && W.seg === D.seg) l = l || X.winDhcp(L, W, D);
  D.lease = l; return l;
}
C['kea-dhcp4'] = (c, a) => {
  if (a[0] === '-v') { c.out('2.6.3\n'); return 0; } const k = a.indexOf('-t'); if (k < 0) { c.err(a.includes('-c') ? '(simulation) Kea se démarre avec systemctl start kea-dhcp4-server.\n' : 'Usage: kea-dhcp4 -[v|V|W] [-d] [-{c|t|T} cfgfile] [-p number] [-P number]\n  -v: print version number and exit\n  -c file: specify configuration file\n  -t file: check the configuration file syntax and exit\n'); return 1; }
  const f = a[k + 1], r0 = f && readFile(c, f); if (!f || r0.err) { c.err(`Syntax check failed with: Unable to open file ${f || ''}\n`); return 1; }
  const r = keaCheck(r0.c, f); ev(c.L, 'kea-t', { h: c.H.name, ok: !r.err }); if (r.err) { c.err(`Syntax check failed with: ${r.err}\n`); return 1; }
  const pid = c.H.nextPid++; c.out(r.cfg.subs.map(s => keaLine(c.L, pid, 'INFO', `DHCPSRV_CFGMGR_NEW_SUBNET4 a new subnet has been added to configuration: ${s.net} with params: valid-lifetime=${s.valid != null ? s.valid : r.cfg.valid}`)).join('\n') + (r.cfg.subs.length ? '\n' : '')); return 0;
};

// ===================================================================== BIND : fichiers de zone (parseur du cours « netsvc »)
const RRTYPES = ['A', 'AAAA', 'NS', 'CNAME', 'MX', 'TXT', 'PTR', 'SOA', 'SRV', 'CAA'];
function absName(n, origin) { n = lc(n); if (n === '@') return origin; if (n.endsWith('.')) return n.slice(0, -1); return origin ? n + '.' + origin : n; }
function ttlVal(s) { if (/^\d+$/.test(s)) return +s; if (!/^(\d+[smhdw])+$/i.test(s)) return null; let t = 0; for (const m of s.matchAll(/(\d+)([smhdw])/gi)) t += +m[1] * { s: 1, m: 60, h: 3600, d: 86400, w: 604800 }[m[2].toLowerCase()]; return t; }
function splitQ(s) { const out = []; const re = /"(?:[^"\\]|\\.)*"|\S+/g; let m; while ((m = re.exec(s))) out.push(m[0]); return out; }
function stripSemi(s) { let q = false; for (let i = 0; i < s.length; i++) { if (s[i] === '"' && s[i - 1] !== '\\') q = !q; else if (s[i] === ';' && !q) return s.slice(0, i); } return s; }
function parseZone(text, origin0, file) {
  let origin = nodot(origin0); const apex = origin;
  const recs = [], errs = [], warn = []; let ttl = null, owner = null;
  const raw = String(text || '').split('\n'), lines = [];
  let buf = null, start = 0, depth = 0;
  for (let i = 0; i < raw.length; i++) {
    const s = stripSemi(raw[i]);
    if (buf === null) { if (!s.trim()) continue; buf = s; start = i; } else buf += ' ' + s;
    for (const ch of s.replace(/"(?:[^"\\]|\\.)*"/g, '')) { if (ch === '(') depth++; else if (ch === ')') depth--; }
    if (depth <= 0) { lines.push({ s: buf.replace(/[()]/g, ' '), ln: start + 1, lead: /^[ \t]/.test(raw[start]) }); buf = null; depth = 0; }
  }
  if (buf !== null) errs.push(`dns_master_load: ${file}:${raw.length}: unbalanced parentheses`);
  for (const { s, ln, lead } of lines) {
    const t = splitQ(s); if (!t.length) continue;
    if (t[0][0] === '$') {
      const d = t[0].toUpperCase();
      if (d === '$TTL') { const v = ttlVal(t[1] || ''); if (v == null) errs.push(`dns_master_load: ${file}:${ln}: bad ttl`); else ttl = v; }
      else if (d === '$ORIGIN') origin = absName(t[1] || '@', origin);
      else errs.push(`dns_master_load: ${file}:${ln}: unknown meta-command '${t[0]}'`);
      continue;
    }
    let k = 0;
    if (!lead) { owner = absName(t[0], origin); k = 1; }
    else if (owner === null) { errs.push(`dns_master_load: ${file}:${ln}: no current owner name`); continue; }
    let rttl = null;
    for (let z = 0; z < 2 && k < t.length; z++) {
      const u = t[k].toUpperCase();
      if (u === 'IN') { k++; continue; }
      if (!RRTYPES.includes(u) && ttlVal(t[k]) != null) { rttl = ttlVal(t[k]); k++; continue; }
      break;
    }
    const type = (t[k] || '').toUpperCase(); const rd = t.slice(k + 1);
    if (!type) { errs.push(`dns_master_load: ${file}:${ln}: unexpected end of input`); continue; }
    if (!RRTYPES.includes(type)) { errs.push(`dns_master_load: ${file}:${ln}: unknown RR type '${t[k]}'`); continue; }
    const bad = (near, why) => errs.push(`dns_rdata_fromtext: ${file}:${ln}: near '${near}': ${why}`);
    const name = n => absName(n, origin) + '.';
    let data = null;
    if (type === 'A') { if (rd.length !== 1 || ip4(rd[0]) == null) { bad(rd[0] || 'eol', rd.length ? 'bad dotted quad' : 'unexpected end of input'); continue; } data = rd[0]; }
    else if (type === 'AAAA') { if (rd.length !== 1 || !/^[0-9a-f:.]+$/i.test(rd[0]) || !rd[0].includes(':')) { bad(rd[0] || 'eol', 'bad IPv6 address'); continue; } data = lc(rd[0]); }
    else if (type === 'NS' || type === 'CNAME' || type === 'PTR') { if (rd.length < 1) { bad('eol', 'unexpected end of input'); continue; } if (rd.length > 1) { bad(rd[1], 'extra input text'); continue; } data = name(rd[0]); }
    else if (type === 'MX') { if (rd.length < 2 || !/^\d+$/.test(rd[0])) { bad(rd[0] || 'eol', rd.length < 2 ? 'unexpected end of input' : 'not a valid number'); continue; } data = rd[0] + ' ' + name(rd[1]); }
    else if (type === 'SRV') { if (rd.length < 4 || !rd.slice(0, 3).every(x => /^\d+$/.test(x))) { bad(rd[0] || 'eol', 'not a valid number'); continue; } data = rd.slice(0, 3).join(' ') + ' ' + name(rd[3]); }
    else if (type === 'TXT') { if (!rd.length) { bad('eol', 'unexpected end of input'); continue; } data = rd.map(x => x.startsWith('"') ? x : `"${x}"`).join(' '); }
    else if (type === 'CAA') { if (rd.length < 3) { bad('eol', 'unexpected end of input'); continue; } data = rd.join(' '); }
    else if (type === 'SOA') {
      if (rd.length < 7) { bad('eol', 'unexpected end of input'); continue; }
      const nums = rd.slice(2, 7).map(ttlVal); if (nums.some(x => x == null)) { bad(rd[2 + nums.findIndex(x => x == null)], 'not a valid number'); continue; }
      if (nums[0] > 4294967295) { bad(rd[2], 'out of range'); continue; }
      data = `${name(rd[0])} ${name(rd[1])} ${nums.join(' ')}`;
      if (ttl == null && rttl == null) { warn.push(`dns_master_load: ${file}:${ln}: no TTL specified; using SOA MINTTL instead`); ttl = nums[4]; }
    }
    if (owner !== apex && !owner.endsWith('.' + apex)) { warn.push(`dns_master_load: ${file}:${ln}: ignoring out-of-zone data (${owner})`); continue; }
    const rt = rttl != null ? rttl : ttl != null ? ttl : 3600;
    if (!recs.some(r => r.name === owner && r.type === type && r.data === data)) recs.push({ name: owner, ttl: rt, type, data, ln });
  }
  if (!errs.length) {
    const byName = {}; for (const r of recs) (byName[r.name] ||= []).push(r);
    for (const [n, rs] of Object.entries(byName)) if (rs.some(r => r.type === 'CNAME') && rs.some(r => r.type !== 'CNAME')) { const c = rs.find(r => r.type === 'CNAME'); errs.push(`dns_master_load: ${file}:${c.ln}: ${n}: CNAME and other data`); }
  }
  const sem = [];
  if (!errs.length) {
    const soa = recs.filter(r => r.name === apex && r.type === 'SOA'), ns = recs.filter(r => r.name === apex && r.type === 'NS');
    if (soa.length !== 1) sem.push(`zone ${apex}/IN: has ${soa.length} SOA records`);
    if (!ns.length) sem.push(`zone ${apex}/IN: has no NS records`);
    for (const r of recs.filter(x => x.type === 'NS')) {
      const tg = nodot(r.data);
      if ((tg === apex || tg.endsWith('.' + apex)) && !recs.some(x => x.name === tg && (x.type === 'A' || x.type === 'AAAA'))) sem.push(`zone ${apex}/IN: NS '${tg}' has no address records (A or AAAA)`);
    }
    for (const r of recs.filter(x => x.type === 'MX')) { const tg = nodot(r.data.split(' ')[1]); if (recs.some(x => x.name === tg && x.type === 'CNAME')) sem.push(`zone ${apex}/IN: ${r.name}/MX '${tg}' is a CNAME (illegal)`); }
  }
  const soa = recs.find(r => r.name === apex && r.type === 'SOA');
  const serial = soa ? +soa.data.split(' ')[2] : null;
  const ok = !errs.length && !sem.length;
  const out = [...warn, ...errs];
  if (errs.length) out.push(`zone ${apex}/IN: loading from master file ${file} failed: ${/CNAME and other/.test(errs[0]) ? 'CNAME and other data' : /bad dotted/.test(errs[0]) ? 'bad dotted quad' : /unknown RR/.test(errs[0]) ? 'unknown class/type' : /unbalanced/.test(errs[0]) ? 'unbalanced parentheses' : 'syntax error'}`, `zone ${apex}/IN: not loaded due to errors.`);
  else if (sem.length) out.push(...sem, `zone ${apex}/IN: not loaded due to errors.`);
  else out.push(`zone ${apex}/IN: loaded serial ${serial}`);
  return { ok, recs: ok ? recs : [], serial, out, apex };
}
// ---------------------------------------------------------------- named.conf (syntaxe BIND 9)
function confTokens(text, file) {
  const t = []; const s = String(text || ''); let i = 0, ln = 1;
  while (i < s.length) {
    const c = s[i];
    if (c === '\n') { ln++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === '#' || (c === '/' && s[i + 1] === '/')) { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (c === '/' && s[i + 1] === '*') { const j = s.indexOf('*/', i + 2); const end = j < 0 ? s.length : j + 2; for (let k = i; k < end; k++) if (s[k] === '\n') ln++; i = end; continue; }
    if (c === '"') { const j = s.indexOf('"', i + 1); if (j < 0) { t.push({ t: 'err', v: 'unterminated string', ln, file }); break; } t.push({ t: 'str', v: s.slice(i + 1, j), ln, file }); i = j + 1; continue; }
    if (c === '{' || c === '}' || c === ';') { t.push({ t: c, v: c, ln, file }); i++; continue; }
    let j = i; while (j < s.length && !/[\s{};"#]/.test(s[j]) && !(s[j] === '/' && (s[j + 1] === '/' || s[j + 1] === '*'))) j++;
    t.push({ t: 'w', v: s.slice(i, j), ln, file }); i = j;
  }
  return t;
}
function confParse(files, path, depth = 0) {
  const text = files[path]; if (text == null) return { err: `open: ${path}: file not found` };
  const toks = confTokens(text, path); let i = 0;
  const bad = (tk, msg) => ({ err: `${tk ? tk.file : path}:${tk ? tk.ln : 1}: ${msg}` });
  function block(inner) {
    const list = [];
    while (i < toks.length) {
      const tk = toks[i];
      if (tk.t === 'err') return bad(tk, tk.v);
      if (tk.t === '}') { if (inner) return { list }; return bad(tk, "unexpected token near '}'"); }
      if (tk.t === ';') { i++; continue; }
      const st = { kw: tk.v, args: [], body: null, ln: tk.ln, file: tk.file }; i++;
      for (;;) {
        const x = toks[i];
        if (!x) return bad(toks[toks.length - 1], 'unexpected end of input');
        if (x.t === ';') { i++; break; }
        if (x.t === '}') return bad(x, "missing ';' before '}'");
        if (x.t === '{') {
          i++; const b = block(true); if (b.err) return b; st.body = b.list;
          if (!toks[i] || toks[i].t !== '}') return bad(toks[toks.length - 1], 'unexpected end of input');
          i++; const nx = toks[i];
          if (!nx) return bad(toks[i - 1], "missing ';' at end of input");
          if (nx.t !== ';') return bad(nx, `missing ';' before '${nx.v}'`);
          i++; break;
        }
        if (st.args.length === 1 && /^(type|file|directory|recursion|notify|dnssec-validation)$/i.test(st.kw)) return bad(x, `missing ';' before '${x.v}'`);
        st.args.push(x.v); i++;
      }
      if (lc(st.kw) === 'include') {
        if (depth > 6) return bad(tk, 'include nesting too deep');
        const sub = confParse(files, st.args[0], depth + 1); if (sub.err) return { err: `${tk.file}:${tk.ln}: ${sub.err}`.replace(/^(\S+:\d+: )(\S+:\d+: )/, '$2') };
        list.push(...sub.list); continue;
      }
      list.push(st);
    }
    if (inner) return bad(toks[toks.length - 1], 'unexpected end of input');
    return { list };
  }
  return block(false);
}
const TOPKW = ['options', 'zone', 'acl', 'key', 'logging', 'controls', 'server', 'include'];
const OPTKW = ['directory', 'recursion', 'allow-query', 'allow-recursion', 'allow-query-cache', 'allow-transfer', 'forwarders', 'forward', 'dnssec-validation', 'listen-on', 'listen-on-v6', 'notify', 'querylog', 'version', 'auth-nxdomain', 'minimal-responses'];
const ZONEKW = ['type', 'file', 'primaries', 'masters', 'allow-transfer', 'allow-query', 'allow-update', 'also-notify', 'notify', 'forwarders', 'forward'];
const arg0 = st => st && st.args.length ? st.args[0] : null, find = (list, kw) => (list || []).find(s => lc(s.kw) === kw);
const ipsOf = body => (body || []).map(s => s.kw).filter(x => ip4(x) != null);
function amlOk(body, ip, self, len) { for (const st of body || []) { let w = st.kw, neg = false; if (w[0] === '!') { neg = true; w = w.slice(1) || st.args[0]; } const c = cidr(w), m = w === 'any' || (w === 'localhost' && (ip === '127.0.0.1' || ip === self)) || (w === 'localnets' && (ip === '127.0.0.1' || inNet(ip, ip4(self), len))) || (ip4(w) != null && w === ip) || (c && inNet(ip, c.n, c.l)); if (m) return !neg; } return false; }
const NC = '/etc/bind/named.conf';
const bindFiles = H => { const o = {}; for (const k in H.fs) if (/^\/(etc|var\/cache|var\/lib)\/bind\//.test(k) && H.fs[k].t === 'f') o[k] = H.fs[k].c || ''; return o; };
function bindCheck(files) {
  const p = confParse(files, NC); if (p.err) return { err: [p.err] }; const errs = [], zones = {}; let o = { body: [] };
  for (const st of p.list) { const k = lc(st.kw); if (!TOPKW.includes(k)) { errs.push(`${st.file}:${st.ln}: unknown option '${st.kw}'`); continue; }
    if (k === 'options') { o = st; for (const s of st.body || []) if (!OPTKW.includes(lc(s.kw))) errs.push(`${s.file}:${s.ln}: unknown option '${s.kw}'`); }
    if (k === 'zone') { const b = st.body || [], name = nodot(st.args[0] || ''); for (const s of b) if (!ZONEKW.includes(lc(s.kw))) errs.push(`${s.file}:${s.ln}: unknown option '${s.kw}'`);
      let type = lc(arg0(find(b, 'type')) || ''); if (type === 'master') type = 'primary'; if (type === 'slave') type = 'secondary'; const file = arg0(find(b, 'file'));
      if (!type) errs.push(`${st.file}:${st.ln}: zone '${name}': type not present`); else if (!['primary', 'secondary', 'forward', 'hint'].includes(type)) errs.push(`${st.file}:${st.ln}: '${type}' unexpected`); else if (type !== 'forward' && !file) errs.push(`${st.file}:${st.ln}: zone '${name}': missing 'file' entry`);
      if (zones[name]) errs.push(`${st.file}:${st.ln}: zone '${name}': already exists previous definition: ${zones[name].src}:${zones[name].ln}`); const fw = find(b, 'forwarders'); zones[name] = { name, type, file: file && file[0] !== '/' ? '/var/cache/bind/' + file : file, src: st.file, ln: st.ln, fwd: fw ? ipsOf(fw.body) : null }; } }
  if (errs.length) return { err: errs };
  const b = o.body, fw = find(b, 'forwarders'), rec = find(b, 'recursion'), ar = find(b, 'allow-recursion'), aq = find(b, 'allow-query');
  return { cfg: { zones, fwd: fw ? ipsOf(fw.body) : [], only: lc(arg0(find(b, 'forward')) || '') === 'only', rec: !rec || lc(arg0(rec)) !== 'no', allowRec: ar && ar.body, allowQ: aq && aq.body, fwdLn: fw ? [fw.file, fw.ln] : null } };
}
const nlog = (L, H, m, prio = 6) => { const s = H.svc['named.service'] || {}; jlog(L, H, 'named', m, prio, { unit: 'named.service', pid: s.mainPid || H.nextPid }); };
function loadZones(L, H, cfg, old) {
  const Z = {}; for (const z of Object.values(cfg.zones)) { if (z.type !== 'primary') { Z[z.name] = z; continue; } const f = H.fs[real(H, z.file) || '']; const sys = /^(localhost|\d+\.in-addr\.arpa)$/.test(z.name) || z.name === '';
    if (!f || !can(H, 'bind', real(H, z.file), 'r')) { nlog(L, H, `zone ${z.name}/IN: loading from master file ${z.file} failed: ${f ? 'permission denied' : 'file not found'}`, 3); nlog(L, H, `zone ${z.name}/IN: not loaded due to errors.`, 3); Z[z.name] = Object.assign({}, z, { loaded: false, recs: [] }); continue; }
    const p = parseZone(f.c, z.name, z.file), was = old && old[z.name]; if (!p.ok) { for (const l of p.out) nlog(L, H, l, 3); Z[z.name] = was && was.loaded ? was : Object.assign({}, z, { loaded: false, recs: [] }); continue; }
    if (was && was.loaded && was.serial === p.serial && JSON.stringify(was.recs) !== JSON.stringify(p.recs)) nlog(L, H, `zone ${z.name}/IN: zone serial (${p.serial}) unchanged. zone may fail to transfer to secondaries.`, 4);
    if (was && was.loaded && p.serial < was.serial) nlog(L, H, `zone ${z.name}/IN: zone serial (${p.serial}/${was.serial}) has gone backwards`, 4);
    if (!sys || !old) nlog(L, H, `zone ${z.name}/IN: loaded serial ${p.serial}`); Z[z.name] = Object.assign({}, z, { loaded: true, recs: p.recs, serial: p.serial }); }
  H.named = { cfg, zones: Z };
}
const reloadNamed = (L, H) => { const r = bindCheck(bindFiles(H)); if (r.err) { for (const e of r.err) nlog(L, H, e, 3); nlog(L, H, 'reloading configuration failed: failure', 3); return { ok: false, err: r.err.join('\n') }; } nlog(L, H, 'received control channel command \'reload\''); loadZones(L, H, r.cfg, H.named && H.named.zones); nlog(L, H, 'all zones loaded'); return { ok: true }; };
KINDS['named.service'] = { ident: 'named', start(L, H, name) { const pid = H.nextPid; svcOf(H, name).mainPid = pid; nlog(L, H, 'starting BIND 9.20.15-1~deb13u1-Debian (Stable Release) <id:a1c1d24>', 5); nlog(L, H, `loading configuration from '${NC}'`); const r = bindCheck(bindFiles(H));
  if (r.err) { H.nextPid++; for (const e of r.err) nlog(L, H, e, 3); nlog(L, H, 'loading configuration: failure', 2); nlog(L, H, 'exiting (due to fatal error)', 2); return { ok: false, code: '1/FAILURE', restarts: true }; }
  const p53 = a => [{ proto: 'udp', addr: a, port: 53 }, { proto: 'tcp', addr: a, port: 53 }]; mkProc(H, { user: 'bind', cmd: '/usr/sbin/named -f -u bind', comm: 'named', svc: name, rss: 42800, mem: 2.1, ports: [...p53('127.0.0.1'), ...(H.ip ? p53(H.ip) : []), { proto: 'tcp', addr: '127.0.0.1', port: 953 }] });
  loadZones(L, H, r.cfg, null); nlog(L, H, 'all zones loaded', 5); nlog(L, H, 'running', 5); return { ok: true, pid }; }, reload: reloadNamed, stop(L, H) { nlog(L, H, 'shutting down'); } };
const svcOn = (H, u) => (H.svc[u + '.service'] || {}).active === 'active';

// ===================================================================== DNS : une question, une réponse
const RESP = (rcode, o = {}) => Object.assign({ rcode, aa: false, ra: true, an: [], ns: [] }, o);
function lookup(recs, q, t, extra) { // suit les CNAME dans la même zone
  const an = []; let n = q; for (let k = 0; k < 8; k++) { const here = recs.filter(r => nodot(r.name) === n), hit = here.filter(r => r.type === t || t === 'ANY'); if (hit.length) { an.push(...hit); return { an, found: true }; } const cn = here.find(r => r.type === 'CNAME'); if (!cn) return { an, found: here.length > 0 || an.length > 0 || recs.some(r => nodot(r.name).endsWith('.' + n)), next: an.length ? n : null }; an.push(cn); n = nodot(cn.data); if (extra && !recs.some(r => nodot(r.name) === n)) return { an, found: true, next: n }; } return { an, found: true }; }
const zoneIn = (zones, q) => Object.values(zones).filter(z => q === z.name || (z.name && q.endsWith('.' + z.name))).sort((a, b) => b.name.length - a.name.length)[0] || null;
const ptrOf = ip => ip.split('.').reverse().join('.') + '.in-addr.arpa';
function siegeDns(q, t) { // SRV-DNS01 : la zone d'Aurora, l'inverse de ses serveurs, et Internet pour ses clients
  if (/\.in-addr\.arpa$/.test(q)) { const ip = q.replace('.in-addr.arpa', '').split('.').reverse().join('.'); return PTRS[ip] && t === 'PTR' ? RESP('NOERROR', { aa: true, an: [R(q, 'PTR', PTRS[ip])] }) : RESP('NXDOMAIN', { ns: [SOA_SIEGE] }); }
  if (q === 'aurora-sport.fr' || q.endsWith('.aurora-sport.fr')) { const r = lookup(ZSIEGE, q, t); return r.found ? RESP('NOERROR', { aa: true, an: r.an, ns: r.an.length ? [] : [SOA_SIEGE] }) : RESP('NXDOMAIN', { aa: true, ns: [SOA_SIEGE] }); }
  const r = lookup(ZNET, q, t); return r.found ? RESP('NOERROR', { an: r.an }) : RESP('NXDOMAIN');
}
function netDns(q, t) { const r = lookup(ZNET, q, t); return r.found ? RESP('NOERROR', { an: r.an }) : RESP('NXDOMAIN'); }
function query(L, D, srv, q, t, depth = 0) {
  q = nodot(q); if (depth > 4) return RESP('SERVFAIL'); const j = reach(L, D, srv); if (!/^(ok|moi)$/.test(j)) return { err: 'timeout', why: j }; if (srv === SIEGE) return siegeDns(q, t);
  const T = target(L, D, srv); if (!T) return { err: 'timeout' }; const src = inNet(srv, ip4('127.0.0.0'), 8) ? '127.0.0.1' : conf(L, D).ip;
  if (T.kind === 'win') return X.winDns(L, T, q, t, depth); if (T.os !== 'debian') return { err: 'timeout' }; if (!svcOn(T, 'named') || !T.named) return { err: 'refused' };
  const N = T.named, c = N.cfg, len = (T.net || {}).len || 24; if (c.allowQ && !amlOk(c.allowQ, src, T.ip, len)) return RESP('REFUSED', { ra: false });
  if (H_LOG(T)) nlog(L, T, `client @0x7f3c5c0a1e68 ${src}#${40000 + hash(q + L.now) % 20000} (${q}): query: ${q} IN ${t} +E(0)K (${T.ip})`);
  const Z = zoneIn(N.zones, q), mayRec = c.rec && amlOk(c.allowRec || [{ kw: 'localnets', args: [] }, { kw: 'localhost', args: [] }], src, T.ip, len);
  if (Z && Z.type === 'primary') { if (!Z.loaded) return RESP('SERVFAIL', { ra: mayRec }); const soa = Z.recs.find(r => r.type === 'SOA'), r = lookup(Z.recs, q, t, true); if (r.next && mayRec) { const u = query(L, T, '127.0.0.1', r.next, t, depth + 1); r.an.push(...(u.an || [])); } return r.found ? RESP('NOERROR', { aa: true, ra: mayRec, an: r.an, ns: r.an.length ? [] : [soa] }) : RESP('NXDOMAIN', { aa: true, ra: mayRec, ns: [soa] }); }
  if (!mayRec) return RESP('REFUSED', { ra: false });
  const fw = Z && Z.fwd ? Z.fwd : c.fwd; for (const f of fw) { const u = query(L, T, f, q, t, depth + 1); if (!u.err) return Object.assign({}, u, { aa: false, ra: true, ns: [] }); }
  if (fw.length && c.only) return RESP('SERVFAIL'); return online(L, T) ? netDns(q, t) : RESP('SERVFAIL');
}
const H_LOG = T => !!T.qlog;
const rcOf = H => { const o = { ns: [], search: [] }; for (const l of String((node(H, '/etc/resolv.conf') || {}).c || '').split('\n')) { const w = l.replace(/[#;].*/, '').trim().split(/\s+/); if (w[0] === 'nameserver' && ip4(w[1]) != null) o.ns.push(w[1]); if (w[0] === 'search' || w[0] === 'domain') o.search = w.slice(1); } return o; };
const isIp = s => ip4(s) != null;
// résolution d'un nom depuis un serveur Linux : /etc/hosts, puis les serveurs de /etc/resolv.conf
function resolve(L, H, name) {
  if (!name) return null; if (isIp(name)) return { ip: name, name }; name = nodot(name);
  for (const l of String((node(H, '/etc/hosts') || {}).c || '').split('\n')) { const w = l.replace(/#.*/, '').trim().split(/\s+/); if (w.slice(1).map(lc).includes(name) && ip4(w[0]) != null) return { ip: w[0], name }; }
  const rc = rcOf(H), tries = name.includes('.') ? [name] : [...rc.search.map(s => name + '.' + s), name]; if (!rc.ns.length) return null;
  for (const n of tries) for (const s of rc.ns.slice(0, 3)) { const r = query(L, H, s, n, 'A'); if (r.err) continue; const a = r.an.find(x => x.type === 'A'); if (a) return { ip: a.data, name: nodot(a.name) }; break; }
  return null;
}
X.resolve = resolve;

// ---------------------------------------------------------------- dig, host, nslookup
const QT = [...RRTYPES, 'ANY'], DIGV = 'DiG 9.20.15-1~deb13u1-Debian';
function qLine(q, t) { const n = `;${q}.`; let col = n.length, pd = col >= 32 ? ' ' : ''; while (col < 32) { pd += '\t'; col = (Math.floor(col / 8) + 1) * 8; } return `${n}${pd}IN\t${t}`; }
const rrLine = r => `${nodot(r.name)}.${' '.repeat(Math.max(1, 23 - nodot(r.name).length))}${r.ttl}\tIN\t${r.type}\t${r.data}`;
const srvArg = (L, H, s) => isIp(s) ? s : s === 'localhost' ? '127.0.0.1' : (resolve(L, H, s) || {}).ip || null;
C.dig = (c, a) => {
  const L = c.L, H = c.H; let srv = null, q = null, t = null, short = false, ans = false, noall = false;
  for (let k = 0; k < a.length; k++) { const x = a[k]; if (x[0] === '@') srv = x.slice(1); else if (x === '-x') { const v = a[++k]; if (ip4(v) == null) { c.err(`Invalid IP address ${v || ''}\n`); return 1; } q = ptrOf(v); t = 'PTR'; } else if (x === '-t') t = String(a[++k] || '').toUpperCase(); else if (x[0] === '+') { const v = lc(x.slice(1)); if (v === 'short') short = true; if (v === 'noall') noall = true; if (v === 'answer') ans = true; } else if (x[0] === '-') continue; else if (q && QT.includes(x.toUpperCase())) t = x.toUpperCase(); else if (!q) q = nodot(x); }
  q = q || '.'; t = t || 'A'; const raw = srv || rcOf(H).ns[0] || '127.0.0.1', s = srvArg(L, H, raw); if (!s) { c.err(`dig: couldn't get address for '${raw}': not found\n`); return 10; }
  const r = query(L, H, s, q, t); if (c.S) ev(L, 'dig', { h: H.name, q, t, srv: s, rcode: r.rcode || r.err, an: (r.an || []).map(x => x.data) }); const head = `\n; <<>> ${DIGV} <<>> ${a.join(' ')}\n${srv ? '; (1 server found)\n' : ''};; global options: +cmd\n`;
  if (r.err) { const m = `;; communications error to ${s}#53: ${r.err === 'refused' ? 'connection refused' : 'timed out'}\n`; c.out(m.repeat(3) + (short ? ';; no servers could be reached\n' : `${head};; no servers could be reached\n`)); return 9; }
  if (short) { c.out(r.an.map(x => x.data).join('\n') + (r.an.length ? '\n' : '')); return 0; } if (noall) { c.out(ans ? r.an.map(rrLine).join('\n') + (r.an.length ? '\n' : '') : ''); return 0; }
  const id = hash(q + L.now) % 65536; c.out(`${head};; Got answer:\n;; ->>HEADER<<- opcode: QUERY, status: ${r.rcode}, id: ${id}\n;; flags: qr ${r.aa ? 'aa ' : ''}rd${r.ra ? ' ra' : ''}; QUERY: 1, ANSWER: ${r.an.length}, AUTHORITY: ${r.ns.length}, ADDITIONAL: 1\n${r.ra ? '' : ';; WARNING: recursion requested but not available\n'}\n;; OPT PSEUDOSECTION:\n; EDNS: version: 0, flags:; udp: 1232\n;; QUESTION SECTION:\n${qLine(q, t)}\n${r.an.length ? `\n;; ANSWER SECTION:\n${r.an.map(rrLine).join('\n')}\n` : ''}${r.ns.length ? `\n;; AUTHORITY SECTION:\n${r.ns.map(rrLine).join('\n')}\n` : ''}\n;; Query time: ${s === '127.0.0.1' ? 0 : 1} msec\n;; SERVER: ${s}#53(${raw}) (UDP)\n;; WHEN: ${fmt.date(L.now).replace(/ {2}/, ' 0')}\n;; MSG SIZE  rcvd: ${56 + r.an.length * 31 + r.ns.length * 40}\n\n`); return 0;
};
C.host = (c, a) => {
  const L = c.L, H = c.H, o = opts(a, 't'); let q = o.args[0]; if (!q) { c.err('Usage: host [-aCdilrTvVw] [-c class] [-N ndots] [-t type] [-W time]\n            [-R number] [-m flag] [-p port] hostname [server]\n'); return 1; } const raw = o.args[1] || rcOf(H).ns[0] || '127.0.0.1', s = srvArg(L, H, raw) || raw, hd = o.args[1] ? `Using domain server:\nName: ${raw}\nAddress: ${s}#53\nAliases: \n\n` : '';
  const rev = isIp(q), t = rev ? 'PTR' : String(o.v.t || 'A').toUpperCase(), names = rev ? [ptrOf(q)] : q.includes('.') ? [nodot(q)] : [...rcOf(H).search.map(x => lc(q) + '.' + x), lc(q)]; let r, n; for (n of names) { r = query(L, H, s, n, t); if (r.err || r.an.length) break; }
  if (c.S) ev(L, 'dig', { h: H.name, q: n, t, srv: s, rcode: r.rcode || r.err, an: (r.an || []).map(x => x.data) }); if (r.err) { c.out(`;; communications error to ${s}#53: ${r.err === 'refused' ? 'connection refused' : 'timed out'}\n`.repeat(2) + ';; no servers could be reached\n'); return 1; } if (r.rcode !== 'NOERROR') { c.out(`${hd}Host ${rev ? n : q} not found: ${{ NXDOMAIN: '3(NXDOMAIN)', SERVFAIL: '2(SERVFAIL)', REFUSED: '5(REFUSED)' }[r.rcode]}\n`); return 1; }
  if (!r.an.length) { c.out(`${hd}${n} has no ${t} record\n`); return 0; } c.out(hd + r.an.map(x => x.type === 'A' ? `${nodot(x.name)} has address ${x.data}` : x.type === 'CNAME' ? `${nodot(x.name)} is an alias for ${x.data}` : x.type === 'PTR' ? `${n} domain name pointer ${x.data}` : x.type === 'NS' ? `${nodot(x.name)} name server ${x.data}` : `${nodot(x.name)} has ${x.type} record ${x.data}`).join('\n') + '\n'); return 0;
};
C.nslookup = (c, a) => { const L = c.L, H = c.H, w = a.filter(x => x[0] !== '-'); if (!w.length) { c.err('(simulation) écris le nom sur la même ligne : nslookup nom serveur\n'); return 1; } const raw = w[1] || rcOf(H).ns[0] || '127.0.0.1', s = srvArg(L, H, raw) || raw, rev = isIp(w[0]), q = rev ? ptrOf(w[0]) : nodot(w[0]), r = query(L, H, s, q, rev ? 'PTR' : 'A'); if (c.S) ev(L, 'dig', { h: H.name, q, t: rev ? 'PTR' : 'A', srv: s, rcode: r.rcode || r.err, an: (r.an || []).map(x => x.data) }); if (r.err) { c.out(`;; communications error to ${s}#53: timed out\n;; no servers could be reached\n`); return 1; } const hd = `Server:\t\t${raw}\nAddress:\t${s}#53\n\n`; if (!r.an.length) { c.out(`${hd}** server can't find ${q}: ${r.rcode}\n\n`); return 1; } c.out(hd + (r.aa ? '' : 'Non-authoritative answer:\n') + r.an.map(x => x.type === 'CNAME' ? `${nodot(x.name)}\tcanonical name = ${x.data}` : x.type === 'PTR' ? `${q}\tname = ${x.data}` : `Name:\t${nodot(x.name)}\nAddress: ${x.data}`).join('\n') + '\n\n'); return 0; };
C['named-checkconf'] = (c, a) => { const r = bindCheck(bindFiles(c.H)), z = a.includes('-z'); ev(c.L, 'checkconf', { h: c.H.name, ok: !r.err }); if (r.err) { c.out(r.err.join('\n') + '\n'); return 1; } if (!z) return 0; let code = 0; for (const Z of Object.values(r.cfg.zones)) { if (Z.type !== 'primary') continue; const f = node(c.H, Z.file); const o = f ? parseZone(f.c, Z.name, Z.file) : { ok: false, out: [`zone ${Z.name}/IN: loading from master file ${Z.file} failed: file not found`, `zone ${Z.name}/IN: not loaded due to errors.`] }; c.out(o.out.join('\n') + '\n'); if (!o.ok) { c.out(`_default/${Z.name}/IN: bad zone\n`); code = 1; } } return code; };
C['named-checkzone'] = (c, a) => { const w = a.filter(x => x[0] !== '-'); if (w.length < 2) { c.err('usage: named-checkzone [-djqvD] [-c class] [-t directory] [-o filename] zonename [ (filename|-) ]\n'); return 1; } const f = readFile(c, w[1]), z = nodot(w[0]); if (f.err) { c.out(`zone ${z}/IN: loading from master file ${w[1]} failed: ${lc(f.err).replace('no such file or directory', 'file not found')}\nzone ${z}/IN: not loaded due to errors.\n`); return 1; } const r = parseZone(f.c, z, w[1]); ev(c.L, 'checkzone', { h: c.H.name, z, ok: r.ok }); c.out(r.out.join('\n') + (r.ok ? '\nOK\n' : '\n')); return r.ok ? 0 : 1; };
C.rndc = (c, a) => { const H = c.H, L = c.L; if (!isRoot(c)) { c.err('rndc: neither /etc/bind/rndc.conf nor /etc/bind/rndc.key was found\n'); return 1; } if (!a[0]) { c.err('Usage: rndc [-b address] [-c config] [-s server] [-p port]\n\t[-k key-file ] [-y key] [-r] [-V] [-4 | -6] command\n\ncommand is one of the following:\n\n  flush\t\tFlushes all of the server\'s caches.\n  querylog [ on | off ]\n\t\tEnable / disable query logging.\n  reload\tReload configuration file and zones.\n  status\tDisplay status of the server.\n'); return 1; } if (!svcOn(H, 'named')) { c.err('rndc: connect failed: 127.0.0.1#953: connection refused\n'); return 1; }
  if (a[0] === 'reload') { const z = a[1] && nodot(a[1]); if (z && !(H.named.zones[z])) { c.err(`rndc: 'reload' failed: not found\nno matching zone '${z}' in any view\n`); return 1; } const r = reloadNamed(L, H); if (!r.ok) { c.err('rndc: \'reload\' failed: failure\n'); return 1; } c.out(z ? 'zone reload queued\n' : 'server reload successful\n'); return 0; }
  if (a[0] === 'reconfig') { reloadNamed(L, H); return 0; } if (a[0] === 'flush') return 0; if (a[0] === 'querylog') { H.qlog = a[1] ? a[1] === 'on' : !H.qlog; nlog(L, H, `query logging is now ${H.qlog ? 'on' : 'off'}`); return 0; } if (a[0] === 'status') { c.out(`version: BIND 9.20.15-1~deb13u1-Debian (Stable Release) <id:a1c1d24>\nrunning on ${H.name}: Linux x86_64 ${H.kernel}\nconfiguration file: ${NC}\nCPUs found: 2\nworker threads: 2\nnumber of zones: ${Object.keys(H.named.zones).length + 97} (97 automatic)\ndebug level: 0\nquery logging is ${H.qlog ? 'ON' : 'OFF'}\nrecursive clients: 0/900/1000\nserver is up and running\n`); return 0; }
  c.err(`rndc: '${a[0]}' failed: unknown command\n`); return 1; };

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
  const no = { err: 7, ip: r.ip, msg: `Failed to connect to ${m[2]} port ${port} after ${joint(L, D, r.ip) ? 0 : 3062} ms: Could not connect to server` }; if (!joint(L, D, r.ip)) return no;
  if (r.ip === '203.0.113.80') return { code: 200, ip: r.ip, host, path, head: { Server: 'nginx', 'Content-Type': 'text/html; charset=utf-8' }, body: '<!DOCTYPE html>\n<html lang="fr">\n<head><title>Aurora</title></head>\n<body><h1>Aurora, articles de sport</h1></body>\n</html>\n' };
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
C.ssh = (c, a) => { c.err('(simulation) dans ce cours, chaque machine a son propre onglet : pas besoin de ssh depuis le serveur.\n'); return 1; }; C.scp = c => C.ssh(c); C['ssh-keygen'] = c => { c.err('(simulation) les clés SSH viendront plus tard dans le parcours.\n'); return 1; }; C.wget = c => { c.err('(simulation) utilise curl ici.\n'); return 1; };

// ===================================================================== chrony (NTP)
const CHK = ['server', 'pool', 'peer', 'allow', 'deny', 'local', 'makestep', 'confdir', 'sourcedir', 'keyfile', 'driftfile', 'ntsdumpdir', 'log', 'logdir', 'maxupdateskew', 'rtcsync', 'leapsectz', 'leapseclist', 'bindaddress', 'port', 'cmdallow'], CHF = '/etc/chrony/chrony.conf';
function chronyParse(H) {
  const o = { src: [], allow: [], deny: [], local: null }; let bad = null; const one = (p, only) => { const n = node(H, p); (n ? n.c || '' : '').split('\n').forEach((l, i) => { if (bad) return; l = l.replace(/^\s*[#!;%].*/, '').trim(); if (!l) return; const w = l.split(/\s+/), k = lc(w[0]); if (!CHK.includes(k) || (only && !/^(server|pool|peer)$/.test(k))) { bad = `Invalid directive at line ${i + 1} in file ${p}`; return; } if (/^(server|pool|peer)$/.test(k)) { if (!w[1]) { bad = `Missing arguments for ${k} directive at line ${i + 1} in file ${p}`; return; } o.src.push({ k, host: lc(w[1]) }); } else if (k === 'allow' || k === 'deny') { const c = !w[1] || w[1] === 'all' ? { n: 0, l: 0 } : ip4(w[1]) != null ? { n: ip4(w[1]), l: 32 } : cidr(w[1]); if (!c) { bad = `Could not parse ${k} directive at line ${i + 1} in file ${p}`; return; } o[k].push(c); } else if (k === 'local') o.local = +(/stratum (\d+)/.exec(l) || [0, 10])[1]; else if (k === 'confdir' || k === 'sourcedir') for (const f of kids(H, w[1]).sort()) if (f.endsWith(k === 'confdir' ? '.conf' : '.sources')) one(w[1] + '/' + f, k === 'sourcedir'); }); };
  if (!node(H, CHF)) return { err: `Could not open ${CHF} : No such file or directory` }; one(CHF); return bad ? { err: bad } : { cfg: o };
}
const NTPSTR = { [SIEGE]: 3, '198.51.100.21': 2, '198.51.100.34': 2 };
KINDS['chrony.service'] = { ident: 'chronyd', start(L, H, name) { const pid = H.nextPid, lg = (m, p = 6) => jlog(L, H, 'chronyd', m, p, { unit: name, pid }), r = chronyParse(H); if (r.err) { H.nextPid++; lg('Fatal error : ' + r.err, 3); return { ok: false, control: true, code: '1/FAILURE', exec: { pid, exe: '/usr/sbin/chronyd $DAEMON_OPTS', code: 1 } }; } H.chr = r.cfg; lg('chronyd version 4.6.1 starting (+CMDMON +NTP +REFCLOCK +RTC +PRIVDROP +SCFILTER +SIGND +ASYNCDNS +NTS +SECHASH +IPV6 -DEBUG)'); mkProc(H, { user: '_chrony', cmd: '/usr/sbin/chronyd -F 1', comm: 'chronyd', svc: name, rss: 4300, ports: [...(r.cfg.allow.length ? [{ proto: 'udp', addr: '0.0.0.0', port: 123 }] : []), { proto: 'udp', addr: '127.0.0.1', port: 323 }] }); svcOf(H, name).active = 'active'; const b = chrSrc(L, H).find(s => s.best); lg(b ? `Selected source ${b.ip} (${b.name})` : 'Can\'t synchronise: no selectable sources'); H.chrT = L.now; return { ok: true, pid }; } };
KINDS['systemd-timesyncd.service'] = Object.assign({}, KINDS['systemd-timesyncd.service'], { ident: 'systemd-timesyncd' });
function chrSrc(L, H) { const o = []; if (!H.chr || !svcOn(H, 'chrony')) return o; for (const s of H.chr.src) { const rc = rcOf(H).ns[0], ips = isIp(s.host) ? [s.host] : rc ? ((query(L, H, rc, s.host, 'A') || {}).an || []).filter(x => x.type === 'A').map(x => x.data) : []; for (const ip of s.k === 'pool' ? ips : ips.slice(0, 1)) o.push({ name: s.k === 'pool' ? LOIN[ip] || ip : LOIN[ip] || s.host, ip, ok: !!NTPSTR[ip] && joint(L, H, ip), st: NTPSTR[ip] || 0 }); } const b = o.filter(x => x.ok).sort((x, y) => x.st - y.st)[0]; if (b) b.best = true; return o; }
// heure donnée par une machine à un client : strate, ou null si elle se tait
function ntpAsk(L, D, ip) { if (!joint(L, D, ip)) return null; if (NTPSTR[ip]) return { st: NTPSTR[ip] }; const T = target(L, D, ip); if (!T) return null; if (T.kind === 'win') return null; const src = conf(L, D).ip; if (T.os !== 'debian' || !svcOn(T, 'chrony') || !T.chr.allow.some(a => inNet(src, a.n, a.l)) || T.chr.deny.some(a => inNet(src, a.n, a.l))) return null; const b = chrSrc(L, T).find(s => s.best); if (!b && T.chr.local == null) return null; T.ntpCl = T.ntpCl || []; if (!L.mute && !T.ntpCl.includes(src)) T.ntpCl.push(src); return { st: b ? b.st + 1 : T.chr.local }; }
C.chronyc = (c, a) => { const L = c.L, H = c.H, w = a.filter(x => x[0] !== '-'), s = lc(w[0] || 'tracking'); if (!svcOn(H, 'chrony')) { c.err('506 Cannot talk to daemon\n'); return 1; } ev(L, 'chronyc', { h: H.name, s }); const E = chrSrc(L, H), b = E.find(x => x.best);
  if (s === 'sources') { c.out('MS Name/IP address         Stratum Poll Reach LastRx Last sample               \n===============================================================================\n' + E.map((x, i) => `^${!x.ok ? '?' : x.best ? '*' : '+'} ${pad(x.name, 27)}${lpad(x.st, 2)}   6   ${lpad(x.ok ? '377' : '0', 3)}   ${lpad(x.ok ? 12 + i * 7 : '-', 4)}  ${x.ok ? `${lpad('+' + (112 + i * 40) + 'us', 7)}[${lpad('+' + (187 + i * 33) + 'us', 7)}] +/-   ${9 + i * 3}ms` : '   +0ns[   +0ns] +/-    0ns'}`).join('\n') + '\n'); return 0; }
  if (s === 'tracking') { c.out(b ? `Reference ID    : ${b.ip.split('.').map(x => (+x).toString(16).padStart(2, '0')).join('').toUpperCase()} (${b.name})\nStratum         : ${b.st + 1}\nRef time (UTC)  : ${fmt.date(L.now - 3636e3).replace(' CET', '')}\nSystem time     : 0.000041873 seconds fast of NTP time\nLast offset     : +0.000112004 seconds\nRMS offset      : 0.000098120 seconds\nFrequency       : 11.402 ppm slow\nResidual freq   : +0.001 ppm\nSkew            : 0.038 ppm\nRoot delay      : 0.004532901 seconds\nRoot dispersion : 0.000812765 seconds\nUpdate interval : 64.4 seconds\nLeap status     : Normal\n` : 'Reference ID    : 00000000 ()\nStratum         : 0\nRef time (UTC)  : Thu Jan 01 00:00:00 1970\nSystem time     : 0.000000000 seconds fast of NTP time\nLast offset     : +0.000000000 seconds\nRMS offset      : 0.000000000 seconds\nFrequency       : 11.402 ppm slow\nResidual freq   : +0.000 ppm\nSkew            : 0.000 ppm\nRoot delay      : 1.000000000 seconds\nRoot dispersion : 1.000000000 seconds\nUpdate interval : 0.0 seconds\nLeap status     : Not synchronised\n'); return 0; }
  if (s === 'clients') { if (!isRoot(c)) { c.err('501 Not authorised\n'); return 1; } c.out('Hostname                      NTP   Drop Int IntL Last     Cmd   Drop Int  Last\n===============================================================================\n' + (H.ntpCl || []).map((x, i) => `${pad(x, 28)}${lpad(4 + i * 3, 5)}      0   1   -     ${lpad(8 + i * 11, 2)}       0      0   -     -`).join('\n') + ((H.ntpCl || []).length ? '\n' : '')); return 0; } if (s === 'makestep') { if (!isRoot(c)) { c.err('501 Not authorised\n'); return 1; } c.out('200 OK\n'); return 0; } c.err('Unrecognized command\n'); return 1; };
C.timedatectl = (c, a) => { const L = c.L, H = c.H; if (a[0] && a[0] !== 'status') { c.err('(simulation) timedatectl affiche seulement l\'état de l\'horloge ici.\n'); return 1; } const on = svcOn(H, 'chrony') || svcOn(H, 'systemd-timesyncd'), sy = svcOn(H, 'chrony') ? chrSrc(L, H).some(s => s.best) : on && online(L, H); c.out(`               Local time: ${fmt.sys(L.now)}\n           Universal time: ${fmt.sys(L.now - 3600e3).replace('CET', 'UTC')}\n                 RTC time: ${fmt.sys(L.now - 3600e3).replace(' CET', '')}\n                Time zone: Europe/Paris (CET, +0100)\nSystem clock synchronized: ${sy ? 'yes' : 'no'}\n              NTP service: ${on ? 'active' : 'inactive'}\n          RTC in local TZ: no\n`); return 0; };

// ===================================================================== ping, ip, ss
C.ping = (c, a) => {
  const o = opts(a, 'cWi'), n = Math.min(+(o.v.c || 4), 20), host = o.args[0], H = c.H, L = c.L; if (!host) { c.err('ping: usage error: Destination address required\n'); return 1; } const r = resolve(L, H, host); if (!r) { c.err(`ping: ${host}: ${rcOf(H).ns.some(s => joint(L, H, s)) ? 'Name or service not known' : 'Temporary failure in name resolution'}\n`); return 2; }
  const j = reach(L, H, r.ip); if (c.S) ev(L, 'ping', { h: H.name, ip: r.ip, name: host, ok: /^(ok|moi)$/.test(j) }); if (j === 'pas-ip') { c.err('ping: connect: Network is unreachable\n'); return 2; } const ok = j === 'ok' || j === 'moi', lbl = r.name !== r.ip ? `${r.name} (${r.ip})` : r.ip, ttl = j === 'moi' || inNet(r.ip, ip4(H.ip), H.net.len) ? 64 : 62, ts = []; let out = `PING ${r.name} (${r.ip}) 56(84) bytes of data.\n`;
  for (let k = 1; k <= n; k++) if (ok) { const t = j === 'moi' ? 0.03 + k % 3 / 100 : 0.4 + hash(host + k) % 30 / 100; ts.push(t); out += `64 bytes from ${lbl}: icmp_seq=${k} ttl=${ttl} time=${t.toFixed(3)} ms\n`; } else if (j === 'voisin' || j === 'passerelle') out += `From ${H.ip} icmp_seq=${k} Destination Host Unreachable\n`;
  out += `\n--- ${r.name} ping statistics ---\n${n} packets transmitted, ${ts.length} received, ${!ok && j !== 'loin' ? `+${n} errors, ` : ''}${ok ? 0 : 100}% packet loss, time ${(n - 1) * 1001 + 2}ms\n`; if (ok) out += `rtt min/avg/max/mdev = ${Math.min(...ts).toFixed(3)}/${(ts.reduce((x, y) => x + y, 0) / n).toFixed(3)}/${Math.max(...ts).toFixed(3)}/0.019 ms\n`; c.out(out); if (!o.v.c && c.tty) c.err('(simulation : ping s\'arrête après 4 paquets. Sur une vraie machine, il continue jusqu\'à Ctrl C.)\n'); return ok ? 0 : 1;
};
C.ip = (c, a) => { const H = c.H, w = a.filter(x => x[0] !== '-'), br = a.includes('-br'), N = H.net || {}, ll = X.ll6(H.mac); if (c.S) ev(c.L, 'ip', { h: H.name, w: w[0] || '' });
  if (/^a(d(dr?)?)?$|^address$/.test(w[0] || '')) { if (w[1] === 'add' || w[1] === 'del') { c.err(isRoot(c) ? '(simulation) règle l\'adresse dans /etc/network/interfaces : elle survivra au redémarrage.\n' : 'RTNETLINK answers: Operation not permitted\n'); return 2; } c.out(br ? `lo               UNKNOWN        127.0.0.1/8 ::1/128 \n${pad(IF, 17)}UP             ${N.ip ? `${N.ip}/${N.len} ` : ''}${ll}/64 \n` : `1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n    inet 127.0.0.1/8 scope host lo\n       valid_lft forever preferred_lft forever\n    inet6 ::1/128 scope host noprefixroute \n       valid_lft forever preferred_lft forever\n2: ${IF}: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000\n    link/ether ${H.mac} brd ff:ff:ff:ff:ff:ff\n    altname enp0s18\n${N.ip ? `    inet ${N.ip}/${N.len} brd ${f4((ip4(N.ip) | ~mask(N.len)) >>> 0)} scope global ${IF}\n       valid_lft forever preferred_lft forever\n` : ''}    inet6 ${ll}/64 scope link proto kernel_ll \n       valid_lft forever preferred_lft forever\n`); return 0; }
  if (/^r(o(u(te?)?)?)?$/.test(w[0] || '')) { c.out((N.gw ? `default via ${N.gw} dev ${IF} \n` : '') + (N.ip ? `${f4((ip4(N.ip) & mask(N.len)) >>> 0)}/${N.len} dev ${IF} proto kernel scope link src ${N.ip} \n` : '')); return 0; } if (/^l(i(nk?)?)?$/.test(w[0] || '')) { c.out(`1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN mode DEFAULT group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00\n2: ${IF}: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP mode DEFAULT group default qlen 1000\n    link/ether ${H.mac} brd ff:ff:ff:ff:ff:ff\n`); return 0; }
  if (!w[0]) { c.err('Usage: ip [ OPTIONS ] OBJECT { COMMAND | help }\n'); return 255; } c.err(`Object "${w[0]}" is unknown, try "ip help".\n`); return 255; };
C.ss = (c, a) => {
  const f = new Set(a.filter(x => /^-[a-zA-Z]+$/.test(x)).join('').replace(/-/g, '')); const t = f.has('t') || !f.has('u'), u = f.has('u') || !f.has('t'), pr = f.has('p'), num = f.has('n'); if (c.S) ev(c.L, 'ss', { h: c.H.name }); const SV = { 22: 'ssh', 53: 'domain', 80: 'http', 67: 'bootps', 123: 'ntp', 443: 'https', 953: 'rndc' }, rows = [];
  for (const p of c.H.procs) for (const x of p.ports || []) if ((x.proto === 'tcp' && t) || (x.proto === 'udp' && u)) rows.push([x.proto, x.proto === 'tcp' ? 'LISTEN' : 'UNCONN', x.proto === 'tcp' ? (p.comm === 'nginx' ? 511 : p.comm === 'named' ? 10 : 128) : 0, `${x.addr}:${num ? x.port : SV[x.port] || x.port}`, `0.0.0.0:*`, pr && isRoot(c) ? `users:(("${p.comm}",pid=${p.pid},fd=${3 + x.port % 9}))` : '']);
  if (!f.has('l') && !f.has('a')) rows.length = 0; rows.sort((x, y) => x[0] === y[0] ? +/(\d*)$/.exec(x[3])[1] - +/(\d*)$/.exec(y[3])[1] : x[0] < y[0] ? 1 : -1); const both = t && u; c.out(`${both ? 'Netid ' : ''}State  Recv-Q Send-Q Local Address:Port  Peer Address:Port${pr ? 'Process' : ''}\n` + rows.map(r => `${both ? pad(r[0], 6) : ''}${pad(r[1], 7)}${pad(0, 7)}${pad(r[2], 7)}${lpad(r[3], 18)}  ${lpad(r[4], 17)}${r[5] ? ' ' + r[5] : ''}`).join('\n') + (rows.length ? '\n' : '')); return 0; };

// ===================================================================== modèles de configuration (missions, exemples du cours)
const T = X.T = {
  iface: (o = {}) => `# This file describes the network interfaces available on your system\n# and how to activate them. For more information, see interfaces(5).\n\nsource /etc/network/interfaces.d/*\n\n# The loopback network interface\nauto lo\niface lo inet loopback\n\n# The primary network interface\n${o.dhcp ? `allow-hotplug ${IF}\niface ${IF} inet dhcp\n` : `auto ${IF}\niface ${IF} inet static\n    address ${o.ip || '10.10.60.5/26'}\n    gateway ${o.gw || '10.10.60.1'}\n`}`,
  kea: (o = {}) => `{
  "Dhcp4": {
    "interfaces-config": { "interfaces": [ "${o.if || IF}" ] },
    "valid-lifetime": ${o.bail || 14400},
    "subnet4": [
      {
        "id": 1,
        "subnet": "10.10.60.0/26",
        "pools": [ { "pool": "${o.pool || '10.10.60.20 - 10.10.60.50'}" } ],
        "option-data": [
          { "name": "routers", "data": "${o.gw || '10.10.60.1'}" },
          { "name": "domain-name-servers", "data": "${o.dns || '10.10.20.53'}" }${o.dom ? `,\n          { "name": "domain-name", "data": "${o.dom}" }` : ''}
        ]${o.res ? `,\n        "reservations": [\n${o.res.map(r => `          { "hw-address": "${r[0]}", "ip-address": "${r[1]}", "hostname": "${r[2]}" }`).join(',\n')}\n        ]` : ''}
      }
    ]
  }
}
`,
  zone: (o = {}) => `$TTL 3600\n@            IN SOA  srv-atelier.atelier.aurora-sport.fr. admin.aurora-sport.fr. (\n                     ${o.serial || 2027021501} ; numéro de série\n                     3600       ; refresh\n                     900        ; retry\n                     1209600    ; expire\n                     3600 )     ; réponse négative\n@            IN NS   srv-atelier.atelier.aurora-sport.fr.\nsrv-atelier  IN A    ${o.srv || '10.10.60.5'}\nimprimante   IN A    10.10.60.8\nfichiers     IN CNAME srv-atelier\n${o.more || ''}`,
  rev: (o = {}) => `$TTL 3600\n@   IN SOA  srv-atelier.atelier.aurora-sport.fr. admin.aurora-sport.fr. (\n            ${o.serial || 2027021601} 3600 900 1209600 3600 )\n@   IN NS   srv-atelier.atelier.aurora-sport.fr.\n5   IN PTR  srv-atelier.atelier.aurora-sport.fr.\n8   IN PTR  imprimante.atelier.aurora-sport.fr.\n`,
  local: (o = {}) => `// Les zones de l'atelier\nzone "atelier.aurora-sport.fr" {\n    type primary;\n    file "/etc/bind/db.atelier";\n};\n${o.rev ? `\nzone "60.10.10.in-addr.arpa" {\n    type primary;\n    file "/etc/bind/db.10.10.60";\n};\n` : ''}`,
  options: (o = {}) => `options {\n    directory "/var/cache/bind";\n\n    // If there is a firewall between you and nameservers you want\n    // to talk to, you may need to fix the firewall to allow multiple\n    // ports to talk.  See http://www.kb.cert.org/vuls/id/800113\n\n${o.fwd ? `    forwarders {\n        ${o.fwd};\n    };\n` : `    // If your ISP provided one or more IP addresses for stable\n    // nameservers, you probably want to use them as forwarders.\n    // Uncomment the following block, and insert the addresses replacing\n    // the all-0's placeholder.\n\n    // forwarders {\n    //     0.0.0.0;\n    // };\n`}\n    dnssec-validation auto;\n\n    listen-on-v6 { any; };\n};\n`,
  site: (o = {}) => `server {\n    listen 80;\n    server_name patrons.atelier.aurora-sport.fr;\n    root ${o.root || '/srv/patrons'};\n    index index.html;\n}\n`,
  sftp: `\n# Dépôt de fichiers de l'atelier\nMatch Group depot\n    ChrootDirectory /srv/depot\n    ForceCommand internal-sftp\n    AllowTcpForwarding no\n    X11Forwarding no\n`,
};
const SSHD = `# This is the sshd server system-wide configuration file.\n\nInclude /etc/ssh/sshd_config.d/*.conf\n\n#Port 22\n#PermitRootLogin prohibit-password\nPasswordAuthentication yes\nKbdInteractiveAuthentication no\nUsePAM yes\nX11Forwarding yes\nPrintMotd no\nAcceptEnv LANG LC_* COLORTERM NO_COLOR\nSubsystem sftp /usr/lib/openssh/sftp-server\n`;
const KEADEF = `// This is a basic configuration for the Kea DHCPv4 server. Subnet declarations are\n// mostly commented out and no interfaces are listed. Therefore, the servers will not\n// listen or respond to any queries.\n{\n"Dhcp4": {\n    "interfaces-config": {\n        // See section 8.2.4 of the Kea ARM for more details. You probably want to\n        // add just interface name (e.g. "eth0") or specific IPv4 address.\n        "interfaces": [ ]\n    },\n    "lease-database": {\n        "type": "memfile",\n        "lfc-interval": 3600\n    },\n    "valid-lifetime": 3600,\n    "subnet4": [\n        {\n            "id": 1,\n            "subnet": "192.0.2.0/24",\n            "pools": [ { "pool": "192.0.2.1 - 192.0.2.200" } ],\n            "option-data": [ { "name": "routers", "data": "192.0.2.1" } ]\n        }\n    ]\n}\n}\n`;
const DBLOCAL = `;\n; BIND data file for local loopback interface\n;\n$TTL\t604800\n@\tIN\tSOA\tlocalhost. root.localhost. (\n\t\t\t      2\t\t; Serial\n\t\t\t 604800\t\t; Refresh\n\t\t\t  86400\t\t; Retry\n\t\t\t2419200\t\t; Expire\n\t\t\t 604800 )\t; Negative Cache TTL\n;\n@\tIN\tNS\tlocalhost.\n@\tIN\tA\t127.0.0.1\n@\tIN\tAAAA\t::1\n`;
const CHRONY = `# Welcome to the chrony configuration file. See chrony.conf(5) for more\n# information about usable directives.\n\n# Include configuration files found in /etc/chrony/conf.d.\nconfdir /etc/chrony/conf.d\n\n# Use Debian vendor zone.\npool 2.debian.pool.ntp.org iburst\n\n# Use NTP sources found in /etc/chrony/sources.d.\nsourcedir /etc/chrony/sources.d\n\nkeyfile /etc/chrony/chrony.keys\ndriftfile /var/lib/chrony/chrony.drift\nntsdumpdir /var/lib/chrony\nlogdir /var/log/chrony\nmaxupdateskew 100.0\nrtcsync\nmakestep 1 3\nleapseclist /usr/share/zoneinfo/leap-seconds.list\n`;

// ===================================================================== paquets, unités
pkg('bind9-dnsutils', '1:9.20.15-1~deb13u1', 'Clients provided with BIND 9', [BIN + 'dig', BIN + 'nslookup']); pkg('bind9-host', '1:9.20.15-1~deb13u1', 'DNS Lookup Utility', [BIN + 'host']);
pkg('ifupdown', '0.8.44', 'high level tools to configure network interfaces', [SBIN + 'ifup', SBIN + 'ifdown']);
pkg('kea-common', '2.6.3-1+deb13u1', 'common libraries for the Kea DHCP server', [], { size: 9800 });
pkg('kea-dhcp4-server', '2.6.3-1+deb13u1', 'IPv4 DHCP server', [SBIN + 'kea-dhcp4'], { units: ['kea-dhcp4-server.service'], size: 640, deps: ['kea-common'], conf: ['/etc/kea'] });
pkg('bind9-utils', '1:9.20.15-1~deb13u1', 'Utilities for BIND 9', [BIN + 'named-checkconf', BIN + 'named-checkzone', SBIN + 'rndc'], { size: 460 });
pkg('bind9', '1:9.20.15-1~deb13u1', 'Internet Domain Name Server', [SBIN + 'named'], { units: ['named.service'], size: 1080, deps: ['bind9-utils'], conf: ['/etc/bind'] });
pkg('nginx-common', '1.26.3-3+deb13u1', 'small, powerful, scalable web/proxy server - common files', [], { size: 192 });
pkg('nginx', '1.26.3-3+deb13u1', 'small, powerful, scalable web/proxy server', [SBIN + 'nginx'], { units: ['nginx.service'], size: 1450, deps: ['nginx-common'], conf: ['/etc/nginx'] });
pkg('chrony', '4.6.1-3', 'Versatile implementation of the Network Time Protocol', [BIN + 'chronyc', SBIN + 'chronyd'], { units: ['chrony.service'], size: 680, conf: ['/etc/chrony'] });
PK.iproute2.bins.push(BIN + 'ss'); X.BASEPKG.push('bind9-dnsutils', 'bind9-host', 'ifupdown');
C.named = c => { c.err('(simulation) named se pilote avec systemctl.\n'); return 1; }; C.chronyd = c => { c.err('(simulation) chronyd se pilote avec systemctl (service chrony).\n'); return 1; }; C.cron = c => { c.err('(simulation) cron se pilote avec systemctl.\n'); return 1; };
const UNIT = {
  'ssh.service': ['OpenBSD Secure Shell server', 'man:sshd(8)', '/usr/sbin/sshd -D', 'multi-user.target'], 'cron.service': ['Regular background program processing daemon', 'man:cron(8)', '/usr/sbin/cron -f', 'multi-user.target'],
  'networking.service': ['Raise network interfaces', 'man:interfaces(5)', '/usr/sbin/ifup -a --read-environment', 'multi-user.target', 'Type=oneshot\nRemainAfterExit=yes\n'],
  'systemd-journald.service': ['Journal Service', 'man:systemd-journald.service(8)', '/usr/lib/systemd/systemd-journald', null], 'systemd-logind.service': ['User Login Management', 'man:systemd-logind.service(8)', '/usr/lib/systemd/systemd-logind', null],
  'systemd-timesyncd.service': ['Network Time Synchronization', 'man:systemd-timesyncd.service(8)', '/usr/lib/systemd/systemd-timesyncd', 'sysinit.target'],
  'kea-dhcp4-server.service': ['Kea IPv4 DHCP daemon', 'man:kea-dhcp4(8)', '/usr/sbin/kea-dhcp4 -c /etc/kea/kea-dhcp4.conf', 'multi-user.target'], 'named.service': ['BIND Domain Name Server', 'man:named(8)', '/usr/sbin/named -f $OPTIONS', 'multi-user.target'],
  'nginx.service': ['A high performance web server and a reverse proxy server', 'man:nginx(8)', '/usr/sbin/nginx -g \'daemon on; master_process on;\'', 'multi-user.target'], 'chrony.service': ['chrony, an NTP client/server', 'man:chronyd(8)', '/usr/sbin/chronyd $DAEMON_OPTS', 'multi-user.target'],
};
const unitTxt = ([d, doc, ex, tg, x]) => `[Unit]\nDescription=${d}\nDocumentation=${doc}\nAfter=network.target\n\n[Service]\n${x || ''}ExecStart=${ex}\n${x ? '' : 'Restart=on-failure\n'}${tg ? `\n[Install]\nWantedBy=${tg}\n` : ''}`;
// fichiers posés par chaque paquet
function pkgFiles(H, name, t) {
  const D = (p, m = 0o755, u = 0, g = 0) => { if (!H.fs[p]) H.fs[p] = { t: 'd', m, u, g, mt: t }; }, F = (p, c, m = 0o644, u = 0, g = 0) => { if (!H.fs[p]) H.fs[p] = { t: 'f', m, u, g, c, mt: t }; }, U = (n, id) => { const P = H.fs['/etc/passwd']; if (!new RegExp(`^${n}:`, 'm').test(P.c)) { P.c += `${n}:x:${id}:${id}::/nonexistent:/usr/sbin/nologin\n`; H.fs['/etc/group'].c += `${n}:x:${id}:\n`; H.fs['/etc/shadow'].c += `${n}:!:20465::::::\n`; } };
  if (name === 'kea-dhcp4-server') { U('_kea', 111); D('/etc/kea'); D('/var/lib/kea', 0o750, 111, 111); F(KEAF, KEADEF); F(KEAL, '', 0o640, 111, 111); keaFile(H); }
  if (name === 'bind9') { U('bind', 112); D('/etc/bind', 0o2755, 0, 112); D('/var/cache/bind', 0o775, 0, 112); D('/usr/share/dns'); F('/usr/share/dns/root.hints', '; serveurs racine\n'); F(NC, '// This is the primary configuration file for the BIND DNS server named.\n//\n// If you are just adding zones, please do that in /etc/bind/named.conf.local\n\ninclude "/etc/bind/named.conf.options";\ninclude "/etc/bind/named.conf.local";\ninclude "/etc/bind/named.conf.default-zones";\n'); F('/etc/bind/named.conf.options', T.options()); F('/etc/bind/named.conf.local', '//\n// Do any local configuration here\n//\n\n// Consider adding the 1918 zones here, if they are not used in your\n// organization\n//include "/etc/bind/zones.rfc1918";\n\n'); F('/etc/bind/named.conf.default-zones', '// prime the server with knowledge of the root servers\nzone "." {\n\ttype hint;\n\tfile "/usr/share/dns/root.hints";\n};\n\nzone "localhost" {\n\ttype master;\n\tfile "/etc/bind/db.local";\n};\n\nzone "127.in-addr.arpa" {\n\ttype master;\n\tfile "/etc/bind/db.127";\n};\n'); F('/etc/bind/db.local', DBLOCAL); F('/etc/bind/db.127', DBLOCAL.replace(/@\tIN\tA\t[\s\S]*/, '1.0.0\tIN\tPTR\tlocalhost.\n').replace('data file', 'reverse data file')); F('/etc/bind/rndc.key', 'key "rndc-key" {\n\talgorithm hmac-sha256;\n\tsecret "(masqué)";\n};\n', 0o640, 112, 112); }
  if (name === 'nginx') { ['/etc/nginx', '/etc/nginx/sites-available', '/etc/nginx/sites-enabled', '/var/www', '/var/www/html', '/var/log/nginx'].forEach(p => D(p)); F('/etc/nginx/nginx.conf', 'user www-data;\nworker_processes auto;\npid /run/nginx.pid;\nerror_log /var/log/nginx/error.log;\n\nevents {\n    worker_connections 768;\n}\n\nhttp {\n    sendfile on;\n    include /etc/nginx/mime.types;\n    access_log /var/log/nginx/access.log;\n\n    include /etc/nginx/sites-enabled/*;\n}\n'); F('/etc/nginx/sites-available/default', 'server {\n    listen 80 default_server;\n    root /var/www/html;\n    index index.html index.htm index.nginx-debian.html;\n    server_name _;\n}\n'); if (!H.fs['/etc/nginx/sites-enabled/default']) H.fs['/etc/nginx/sites-enabled/default'] = { t: 'l', m: 0o777, u: 0, g: 0, to: '/etc/nginx/sites-available/default', mt: t }; F('/var/www/html/index.nginx-debian.html', '<!DOCTYPE html>\n<html>\n<head>\n<title>Welcome to nginx!</title>\n</head>\n<body>\n<h1>Welcome to nginx!</h1>\n<p>If you see this page, the nginx web server is successfully installed and\nworking. Further configuration is required.</p>\n</body>\n</html>\n'); F('/var/log/nginx/access.log', '', 0o640, 33, 4); F('/var/log/nginx/error.log', '', 0o640, 33, 4); }
  if (name === 'chrony') { U('_chrony', 113); ['/etc/chrony', '/etc/chrony/conf.d', '/etc/chrony/sources.d', '/var/lib/chrony', '/var/log/chrony'].forEach(p => D(p)); F(CHF, CHRONY); }
}
const enLink = (H, u, t) => { const tg = UNIT[u][3], lp = `/etc/systemd/system/${tg}.wants/${u}`; if (H.fs[lp]) return null; H.fs[lp] = { t: 'l', m: 0o777, u: 0, g: 0, to: '/usr/lib/systemd/system/' + u, mt: t }; return lp; };
// après « apt install » : fichiers, unité, activation et démarrage, comme les vrais paquets Debian
X.postInstall = (L, H, out, name) => {
  pkgFiles(H, name, L.now); const u = (PK[name].units || [])[0]; if (!u) return; if (name === 'chrony' && H.fs['/usr/lib/systemd/system/systemd-timesyncd.service']) { stopUnit(L, H, 'systemd-timesyncd.service'); delete H.fs['/usr/lib/systemd/system/systemd-timesyncd.service']; delete H.fs['/etc/systemd/system/sysinit.target.wants/systemd-timesyncd.service']; delete H.svc['systemd-timesyncd.service']; out('Removing systemd-timesyncd (257.9-1~deb13u1) ...\n'); }
  H.fs['/usr/lib/systemd/system/' + u] = { t: 'f', m: 0o644, u: 0, g: 0, c: unitTxt(UNIT[u]), mt: L.now }; const lp = enLink(H, u, L.now); if (lp) out(`Created symlink '${lp}' → '/usr/lib/systemd/system/${u}'.\n`); if (name === 'bind9') H.fs['/etc/systemd/system/bind9.service'] = { t: 'l', m: 0o777, u: 0, g: 0, to: '/usr/lib/systemd/system/named.service', mt: L.now };
  delete H.svc[u]; startUnit(L, H, u, {}); H.procs.filter(p => p.svc === u && !p.start).forEach(p => { p.start = L.now; });
};

// ===================================================================== les machines
const HOSTS = X.HOSTS = { 'srv-atelier': { mac: 'bc:24:11:60:00:05', seg: 'atelier', mem: 1967.4, pw: 'Navette-Verte-15', ip: '10.10.60.5' } };
function makeHost(L, name) {
  const def = HOSTS[name], old = L.boot - 6 * 864e5; const H = { name, os: 'debian', seg: def.seg, ip: null, net: {}, mac: def.mac, mem: def.mem, fs: {}, svc: {}, procs: [], journal: [], pkgs: {}, nextPid: 380, boot: L.boot, machineId: hex(name + 'mid', 32), kernel: '6.12.57+deb13-amd64', upgradable: {}, pw: { alternant: def.pw }, last: {}, held: [], leases: [], lect: { alternant: 1 } };
  const D = (p, m = 0o755, u = 0, g = 0) => { H.fs[p] = { t: 'd', m, u, g, mt: old }; }, F = (p, c, m = 0o644, u = 0, g = 0, o = {}) => { H.fs[p] = Object.assign({ t: 'f', m, u, g, c, mt: old }, o); }, Ln = (p, to) => { H.fs[p] = { t: 'l', m: 0o777, u: 0, g: 0, to, mt: old }; };
  ['/', '/boot', '/dev', '/etc', '/home', '/media', '/mnt', '/opt', '/run', '/srv', '/usr', '/var', '/usr/bin', '/usr/sbin', '/usr/games', '/usr/lib', '/usr/lib/systemd', '/usr/lib/systemd/system', '/usr/local', '/usr/local/bin', '/usr/local/sbin', '/usr/share', '/usr/share/doc', '/var/cache', '/var/lib', '/var/log', '/var/log/apt', '/var/mail', '/var/spool', '/etc/systemd', '/etc/systemd/system', '/etc/systemd/system/multi-user.target.wants', '/etc/systemd/system/sysinit.target.wants', '/etc/systemd/system/timers.target.wants', '/etc/ssh', '/etc/ssh/sshd_config.d', '/etc/network', '/etc/network/interfaces.d', '/etc/apt', '/etc/apt/sources.list.d', '/etc/skel', '/etc/sudoers.d'].forEach(p => D(p));
  D('/root', 0o700); D('/tmp', 0o1777); D('/var/tmp', 0o1777); Ln('/bin', 'usr/bin'); Ln('/sbin', 'usr/sbin'); Ln('/lib', 'usr/lib'); F('/dev/null', '', 0o666, 0, 0, { dev: '1, 3' });
  F('/etc/os-release', 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nVERSION="13 (trixie)"\nVERSION_CODENAME=trixie\nID=debian\nHOME_URL="https://www.debian.org/"\n');
  F('/etc/hostname', name + '\n'); F('/etc/hosts', `127.0.0.1\tlocalhost\n127.0.1.1\t${name}\n`); F('/etc/resolv.conf', 'nameserver 10.10.20.53\n'); F('/etc/network/interfaces', T.iface());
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
  for (const u of ['systemd-journald.service', 'systemd-logind.service', 'networking.service', 'systemd-timesyncd.service', 'chrony.service', 'cron.service', 'ssh.service', 'named.service', 'kea-dhcp4-server.service', 'nginx.service']) if (H.fs['/usr/lib/systemd/system/' + u] && X._.isEnabled(H, u) !== 'disabled') { L.now += 700; startUnit(L, H, u, {}); }
  H.procs.filter(p => !p.start).forEach(p => { p.start = L.now; }); for (const n of X._.unitFiles(H)) { const s = H.svc[n]; if (s && s.loaded == null) s.loaded = X._.unitText(H, n); } L.now = t;
};
// état de départ d'une mission : l'atelier tel que les missions précédentes l'ont laissé
X.pose = (L, H, name) => { installBins(H, name, L.boot - 864e5); for (const d of PK[name].deps || []) installBins(H, d, L.boot - 864e5); pkgFiles(H, name, L.boot - 864e5); const u = PK[name].units[0]; H.fs['/usr/lib/systemd/system/' + u] = { t: 'f', m: 0o644, u: 0, g: 0, c: unitTxt(UNIT[u]), mt: L.boot - 864e5 }; enLink(H, u, L.boot - 864e5); if (name === 'bind9') H.fs['/etc/systemd/system/bind9.service'] = { t: 'l', m: 0o777, u: 0, g: 0, to: '/usr/lib/systemd/system/named.service', mt: L.boot }; if (name === 'chrony') { delete H.fs['/usr/lib/systemd/system/systemd-timesyncd.service']; delete H.fs['/etc/systemd/system/sysinit.target.wants/systemd-timesyncd.service']; } };

// ===================================================================== aide des nouvelles commandes (--help, man, ligne « (aide) »)
const doc = (n, short, use, fr, o = [], sec = 8) => { DOC[n] = { sec, short, use: [].concat(use), desc: short[0].toUpperCase() + short.slice(1) + '.', opts: o, fr }; };
doc('ip', 'show / manipulate routing, network devices, interfaces and tunnels', 'ip [ OPTIONS ] OBJECT { COMMAND | help }', 'ip montre les réglages réseau. ip -br a : les adresses, en bref. ip r : la table de routage.', [['a, addr', 'show addresses'], ['r, route', 'show the routing table'], ['-br, -brief', 'print only basic information in a tabular format']]);
doc('ping', 'send ICMP ECHO_REQUEST to network hosts', 'ping [options] <destination>', 'ping demande à une machine si elle répond. -c 2 : deux essais, puis arrêt.', [['-c <count>', 'stop after <count> replies']]);
doc('ss', 'another utility to investigate sockets', 'ss [options] [ FILTER ]', 'ss liste les ports. -t : TCP, -u : UDP, -l : ceux qui attendent un client, -n : en chiffres, -p : le programme (avec sudo).', [['-t, --tcp', 'display only TCP sockets'], ['-u, --udp', 'display only UDP sockets'], ['-l, --listening', 'display listening sockets'], ['-n, --numeric', 'don\'t resolve service names'], ['-p, --processes', 'show process using socket']]);
doc('dig', 'DNS lookup utility', 'dig [@server] [name] [type] [+short]', 'dig pose une question à un serveur DNS. @adresse choisit le serveur, +short ne garde que la réponse, -x cherche le nom d\'une adresse.', [['@server', 'the name server to query'], ['-x addr', 'simplified reverse lookups'], ['+short', 'provide a terse answer']], 1);
doc('host', 'DNS lookup utility', 'host [-t type] {name} [server]', 'host traduit un nom en adresse, ou l\'inverse.', [], 1);
doc('named-checkconf', 'named configuration file syntax checking tool', 'named-checkconf [-z] [filename]', 'named-checkconf relit la configuration de BIND. Rien ne s\'affiche : aucune faute.', [['-z', 'perform a test load of all primary zones']], 1);
doc('named-checkzone', 'zone file validity checking tool', 'named-checkzone zonename filename', 'named-checkzone relit un fichier de zone : d\'abord le nom de la zone, puis le fichier.', [], 1);
doc('rndc', 'name server control utility', 'rndc command', 'rndc pilote BIND. rndc reload relit la configuration et les zones sans couper le service.');
doc('kea-dhcp4', 'DHCPv4 server in Kea', 'kea-dhcp4 -t config-file', 'kea-dhcp4 -t relit un fichier de configuration sans l\'appliquer.', [['-t file', 'check the configuration file and exit']]);
doc('nginx', 'HTTP and reverse proxy server', 'nginx [-t]', 'nginx -t relit la configuration du serveur web sans l\'appliquer.', [['-t', 'test configuration and exit']]);
doc('sshd', 'OpenSSH daemon', 'sshd [-t]', 'sshd -t relit la configuration de SSH. Rien ne s\'affiche : aucune faute.', [['-t', 'test mode: only check the validity of the configuration file']]);
doc('chronyc', 'command-line interface for chrony daemon', 'chronyc [COMMAND]', 'chronyc interroge chrony. sources : qui donne l\'heure, tracking : l\'écart, clients : qui la demande.', [['sources', 'display information about current sources'], ['tracking', 'display system time information'], ['clients', 'report on clients that have accessed the server']], 1);
doc('timedatectl', 'control the system time and date', 'timedatectl [status]', 'timedatectl affiche l\'heure, le fuseau et l\'état de la synchronisation.', [], 1);
doc('ifup', 'take a network interface up', 'ifup IFACE', 'ifup allume une carte réseau selon /etc/network/interfaces.'); doc('ifdown', 'take a network interface down', 'ifdown IFACE', 'ifdown éteint une carte réseau.');
doc('ln', 'make links between files', 'ln [OPTION]... TARGET LINK_NAME', 'ln -s cible nom crée un lien symbolique : un raccourci vers un autre fichier.', [['-s, --symbolic', 'make symbolic links instead of hard links']], 1); doc('diff', 'compare files line by line', 'diff [OPTION]... FILE1 FILE2', 'diff montre les lignes qui changent entre deux fichiers. < : l\'ancien, > : le nouveau.', [], 1);

Object.assign(X, { SEG, LOIN, SIEGE, IF, ev, seen, ip4, f4, mask, inNet, cidr, m2l, conf, devs, devByIp, reach, joint, online, target, ifParse, keaCheck, dhcp, parseZone, bindCheck, bindFiles, query, lookup, zoneIn, ptrOf, siegeDns, netDns, ngxParse, httpReq, REASON, sshLogin, sshdParse, sshRules, chrSrc, ntpAsk, makeHost, svcOn, lc, nodot, R, UNIT, reloadNamed });
})(typeof window !== 'undefined' ? window : globalThis);

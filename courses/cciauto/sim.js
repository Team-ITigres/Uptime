/* Uptime — cours CCIE « Automatiser sur l'équipement » : modèle du simulateur, sans DOM (espace G.CAUT).
   Équipements IOS XE 17.9 (deux familles d'adresses), réseau de la Ligue (liens, OSPFv2 et OSPFv3, routes statiques, listes d'accès,
   IP SLA et objets suivis), écoulement du temps, puis cycle de vie d'une mission.
   JSON, XML et YAML sont dans sim-data.js ; la CLI et EEM dans engine-ios.js ; Python et Jinja dans engine-py.js ; les shells dans engine.js.
   createLab accepte n'importe quelle définition : { devs, parc, links, hosts, routers, fs, init, base }. */
(function (G) {
'use strict';
const X = G.CAUT = {};
const clone = o => o === undefined ? undefined : JSON.parse(JSON.stringify(o));
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n), two = n => String(n).padStart(2, '0');
const HOME = '/home/netops/cciauto', GHOME = '/home/guestshell';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const now = L => new Date((L.spec.base || Date.UTC(2027, 1, 8, 9, 4, 11)) + L.t);
const hms = d => `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`;
const stamp = L => { const d = now(L); return `*${MON[d.getUTCMonth()]} ${lpad(d.getUTCDate(), 2)} ${hms(d)}.${String(d.getUTCMilliseconds()).padStart(3, '0')}`; };
const longDate = L => { const d = now(L); return `${DAY[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${d.getUTCDate()} ${hms(d)} ${d.getUTCFullYear()}`; };
const ev = (L, k, o = {}) => { L.ev.push(Object.assign({ k }, o)); if (L.ev.length > 400) L.ev.shift(); };
const hash = s => { let h = 0x811c9dc5; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; };
const hex = (s, n) => { let o = ''; for (let i = 0; o.length < n; i++) o += hash(s + '#' + i).toString(16).padStart(8, '0'); return o.slice(0, n); };

// ================================================================ adresses IPv4 et IPv6
const isIp = s => /^(\d{1,3}\.){3}\d{1,3}$/.test(s) && s.split('.').every(x => +x < 256);
const isMask = s => isIp(s) && /^1*0*$/.test(s.split('.').map(x => (+x).toString(2).padStart(8, '0')).join(''));
const n4 = s => s.split('.').reduce((a, x) => a * 256 + +x, 0), s4 = n => [24, 16, 8, 0].map(k => Math.floor(n / 2 ** k) % 256).join('.');
const mlen = m => m.split('.').map(x => (+x).toString(2).replace(/0/g, '').length).reduce((a, b) => a + b);
const lmask = n => s4(n ? 2 ** 32 - 2 ** (32 - n) : 0);
const net4 = (ip, len) => { const k = 2 ** (32 - len); return Math.floor(n4(ip) / k) * k; };
const n6 = s => { // texte -> BigInt, ou null
  const t = String(s).toLowerCase(); if (!/^[0-9a-f:]+$/.test(t) || (t.match(/::/g) || []).length > 1 || /:::/.test(t)) return null;
  const h = t.split('::'), a = h[0] ? h[0].split(':') : [], b = h.length > 1 && h[1] ? h[1].split(':') : [];
  if (h.length === 1 ? a.length !== 8 : a.length + b.length > 7) return null; const g = h.length === 1 ? a : [...a, ...Array(8 - a.length - b.length).fill('0'), ...b];
  return g.every(x => /^[0-9a-f]{1,4}$/.test(x)) ? BigInt('0x' + g.map(x => x.padStart(4, '0')).join('')) : null;
};
const s6 = (n, up = true) => { // BigInt -> forme abrégée ; majuscules comme IOS
  const g = n.toString(16).padStart(32, '0').match(/.{4}/g).map(x => x.replace(/^0+(?=.)/, '')); let bs = -1, bl = 1;
  for (let i = 0; i < 8; i++) { let j = i; while (j < 8 && g[j] === '0') j++; if (j - i > bl) { bs = i; bl = j - i; } }
  const o = bs < 0 ? g.join(':') : g.slice(0, bs).join(':') + '::' + g.slice(bs + bl).join(':'); return up ? o.toUpperCase() : o;
};
const isIp6 = s => n6(s) != null, isPfx6 = s => { const m = /^([0-9a-f:]+)\/(\d{1,3})$/i.exec(s); return !!m && isIp6(m[1]) && +m[2] <= 128; };
const net6 = (a, len) => { const k = BigInt(128 - len); return ((typeof a === 'bigint' ? a : n6(a)) >> k) << k; };
const is6 = s => String(s).includes(':');
const inNet = (ip, net, len) => is6(ip) === is6(net) && (is6(ip) ? net6(ip, len) === net6(net, len) : net4(ip, len) === net4(net, len));
const same = (a, b) => is6(a) ? is6(b) && n6(a) === n6(b) : a === b;

// ================================================================ équipements
const PH = { gi: 'GigabitEthernet', lo: 'Loopback', vl: 'Vlan', vi: 'VirtualPortGroup', ap: 'AppGigabitEthernet' };
function longIf(t) { const m = /^([a-z-]+)\s*(\d[\d/.]*)$/i.exec(String(t).trim()); if (!m) return null; const k = m[1].toLowerCase(); for (const f of Object.values(PH)) if (f.toLowerCase().startsWith(k)) return f + m[2]; return null; }
const splitIf = n => { const m = /^([A-Za-z]+)(.*)$/.exec(n); return [m[1], m[2]]; };
const shortIf = n => { const [a, b] = splitIf(n); return a.slice(0, 2) + b; };
const virt = n => /^(Loopback|Vlan|VirtualPortGroup)/.test(n) || n.includes('.');
const base = n => n.split('.')[0];
const newIf = () => ({ desc: '', ip: '', mask: '', ip6: [], shut: false, phys: true, mode: '', vlan: 0, dot1q: 0, o4: null, o6: null, cost4: 0, cost6: 0, acl: '', acl6: '', err: 0 });
function mkDev(name, o = {}) {
  const d = { name, host: o.host || name, kind: o.kind || 'rt', ver: '17.09.04a', ifs: {}, order: [], users: { netops: { priv: 15, enc: `9 $9$${hex(name, 14)}$${hex(name + 'pw', 43)}` } }, aaa: false, aaaCmd: false, ospf: null, ospf6: null, routes: [], routes6: [], acls: {}, acls6: {}, sla: {}, track: {}, vlans: {}, ntp: ['10.10.20.50', '2001:DB8:10:20::50'], logh: ['10.10.20.50'], loc: '', nc: true, scp: true, fquiet: false, iox: false, app: null, gs: { st: 'none', home: {}, net: null }, eem: { ap: {}, env: {}, hist: [], n: 0, user: '', dir: '', dbg: false, stat: {} }, log: [], files: {}, cfgT: 0, cnt: { cmd: 0, wr: 0 }, unsaved: false };
  for (const [n, i] of Object.entries(o.ifs || {})) addIf(d, longIf(n), i);
  for (const [v, n] of Object.entries(o.vlans || {})) d.vlans[v] = n;
  Object.assign(d, clone(o.set || {})); d.startup = runCfg(d); return d;
}
const RANK = { Loopback: 0, VirtualPortGroup: 1, Vlan: 5, GigabitEthernet: 3, AppGigabitEthernet: 4 };
function addIf(d, n, i = {}) {
  if (!d.ifs[n]) { d.ifs[n] = Object.assign(newIf(), clone(i)); d.ifs[n].ip6 = [].concat(i.ip6 || []); d.order.push(n); const r = x => { const [t, p] = splitIf(x); return [RANK[t] ?? 9, ...p.split(/[/.]/).map(Number)]; }; d.order.sort((a, b) => { const x = r(a), y = r(b); for (let k = 0; k < 5; k++) if ((x[k] || 0) !== (y[k] || 0)) return (x[k] || 0) - (y[k] || 0); return 0; }); }
  return d.ifs[n];
}
const ll = (d, n) => 'FE80::' + hex(d.name + n, 12).toUpperCase().replace(/^(....)(....)(....)$/, (m, a, b, c) => [a, b, c].map(z => z.replace(/^0+(?=.)/, '')).join(':'));
const ifUp = (d, n) => { const i = d.ifs[n]; if (!i || i.shut) return false; if (/^VirtualPortGroup/.test(n)) return true; if (/^Vlan/.test(n)) return !!d.vlans[n.slice(4)] || n === 'Vlan1'; if (n.includes('.')) return !!i.dot1q && !!d.ifs[base(n)] && ifUp(d, base(n)); return i.phys; };
const a6 = s => { const [a, l] = s.split('/'); return s6(n6(a)) + '/' + l; };
function ifCfg(d, n) {
  const i = d.ifs[n], o = ['interface ' + n], sw = d.kind === 'sw' && /^GigabitEthernet/.test(n); if (i.desc) o.push(' description ' + i.desc); if (i.dot1q) o.push(' encapsulation dot1Q ' + i.dot1q);
  if (sw && i.ip) o.push(' no switchport'); if (i.vlan) o.push(' switchport access vlan ' + i.vlan); if (i.mode) o.push(' switchport mode ' + i.mode);
  if (i.ip) o.push(` ip address ${i.ip} ${i.mask}`); else if (!sw && !/^App/.test(n)) o.push(' no ip address'); if (i.acl) o.push(` ip access-group ${i.acl} in`); if (i.o4) o.push(` ip ospf ${i.o4[0]} area ${i.o4[1]}`); if (i.cost4) o.push(' ip ospf cost ' + i.cost4); if (i.shut) o.push(' shutdown');
  for (const a of i.ip6) o.push(' ipv6 address ' + a6(a)); if (i.acl6) o.push(` ipv6 traffic-filter ${i.acl6} in`); if (i.o6) o.push(` ospfv3 ${i.o6[0]} ipv6 area ${i.o6[1]}`); if (i.cost6) o.push(' ospfv3 cost ' + i.cost6); return o;
}
const evCfg = e => ' event ' + (e.tag ? `tag ${e.tag} ` : '') + e.raw;
function apCfg(n, a) {
  if (a.type === 'script') return [`event manager policy ${n}${a.byp ? ' authorization bypass' : ''}`];
  const o = [`event manager applet ${n}${a.byp ? ' authorization bypass' : ''}`]; if (a.desc) o.push(' description ' + a.desc); for (const e of a.evs) o.push(evCfg(e));
  if (a.trig) { o.push(` trigger${a.trig.occ ? ' occurs ' + a.trig.occ : ''}${a.trig.per ? ' period ' + a.trig.per : ''}`); if (a.trig.corr) o.push('  correlate ' + a.trig.corr); for (const [t, x] of Object.entries(a.trig.att || {})) o.push(`  attribute tag ${t} occurs ${x}`); }
  return o.concat(a.act.map(x => ` action ${pad(x.l, 3)} ${x.raw}`));
}
const slaCfg = (n, s) => [`ip sla ${n}`, ` icmp-echo ${s.dst}${s.src ? ' source-interface ' + s.src : ''}`, ...(s.to ? [' timeout ' + s.to] : []), ` frequency ${s.freq}`, ...(s.on ? [`ip sla schedule ${n} life forever start-time now`] : [])];
function runCfg(d) {
  const o = ['!', 'version 17.9', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', '!', `hostname ${d.host}`, '!'];
  if (d.aaa) o.push('aaa new-model', 'aaa authentication login default local', 'aaa authorization exec default local', ...(d.aaaCmd ? ['aaa authorization commands 15 default group tacacs+ local'] : []), '!');
  o.push('ip domain name aurora.local', 'ipv6 unicast-routing', '!'); for (const [u, x] of Object.entries(d.users)) o.push(`username ${u} privilege ${x.priv} secret ${x.enc}`); o.push('!');
  for (const [v, n] of Object.entries(d.vlans)) o.push('vlan ' + v, ' name ' + n, '!');
  for (const [n, t] of Object.entries(d.track)) o.push(...trkCfg(n, t), '!');
  for (const n of d.order) o.push(...ifCfg(d, n), '!');
  if (d.app) o.push(...appCfg(d), '!');
  if (d.ospf) o.push('router ospf ' + d.ospf.pid, ' router-id ' + d.ospf.rid, '!'); if (d.ospf6) o.push('router ospfv3 ' + d.ospf6.pid, ' router-id ' + d.ospf6.rid, '!');
  if (d.scp) o.push('ip scp server enable'); for (const r of d.routes) o.push('ip route ' + rtTxt(r)); for (const r of d.routes6) o.push('ipv6 route ' + rtTxt(r)); o.push('ip ssh version 2', '!');
  for (const [n, l] of Object.entries(d.acls)) o.push('ip access-list extended ' + n, ...l.map(x => ` ${x.seq} ${x.raw}`), '!'); for (const [n, l] of Object.entries(d.acls6)) o.push('ipv6 access-list ' + n, ...l.map(x => ` sequence ${x.seq} ${x.raw}`), '!');
  for (const [n, s] of Object.entries(d.sla)) o.push(...slaCfg(n, s)); for (const h of d.logh) o.push('logging host ' + (is6(h) ? 'ipv6 ' : '') + h); if (d.loc) o.push('snmp-server location ' + d.loc);
  o.push('!', 'line con 0', ' stopbits 1', 'line vty 0 4', ' login local', ' transport input ssh', 'line vty 5 15', ' login local', ' transport input ssh', '!'); for (const h of d.ntp) o.push('ntp server ' + h);
  if (d.iox) o.push('iox'); if (d.eem.dir) o.push('event manager directory user policy ' + d.eem.dir); if (d.eem.user) o.push(`event manager session cli username "${d.eem.user}"`); for (const [k, v] of Object.entries(d.eem.env)) o.push(`event manager environment ${k} ${v}`); for (const [n, a] of Object.entries(d.eem.ap)) o.push(...apCfg(n, a)); if (d.fquiet) o.push('file prompt quiet');
  o.push('!'); if (d.nc) o.push('netconf-yang'); o.push('end'); return o.join('\n');
}
const rtTxt = r => [r.p, ...(r.i ? [r.i] : []), ...(r.nh ? [r.nh] : []), ...(r.ad > 1 ? [r.ad] : []), ...(r.trk ? ['track ' + r.trk] : [])].join(' ');
const trkCfg = (n, t) => [t.sla ? `track ${n} ip sla ${t.sla} reachability` : `track ${n} interface ${t.i} line-protocol`, ...(t.dn || t.up ? [` delay${t.dn ? ' down ' + t.dn : ''}${t.up ? ' up ' + t.up : ''}`] : [])];
const appCfg = d => { const a = d.app, o = ['app-hosting appid guestshell']; if (a.vnic) { o.push(' app-vnic ' + a.vnic); if (a.vlan) o.push(`  vlan ${a.vlan} guest-interface 0`); if (a.ip) o.push(`${a.vlan ? '   ' : '  '}guest-ipaddress ${a.ip} netmask ${a.mask}`); } if (a.gw) o.push(` app-default-gateway ${a.gw} guest-interface 0`); if (a.dns) o.push(' name-server0 ' + a.dns); return o; };
const isSaved = d => d.startup === runCfg(d), save = d => { d.startup = runCfg(d); d.cnt.wr++; };

// ================================================================ journal et interfaces
// un message part vers la console ouverte, le tampon, puis vers EEM (engine-ios.js pose X.onLog)
function log(L, d, msg) { const s = `${stamp(L)}: ${msg}`; if (L.quiet) return s; d.log.push(s); if (d.log.length > 150) d.log.shift(); d.logn = (d.logn || 0) + 1; const R = L.R[d.name]; if (R) { R.out.push(s); if (R.out.length > 60) R.out.shift(); } if (X.onLog) X.onLog(L, d, msg); return s; }
function linkEv(L, d, n, was) { const i = d.ifs[n], up = ifUp(d, n); if (!i || was === up) return; const t = up ? 'up' : 'down'; if (!virt(n)) log(L, d, i.shut ? `%LINK-5-CHANGED: Interface ${n}, changed state to administratively down` : `%LINK-3-UPDOWN: Interface ${n}, changed state to ${t}`); if (!n.includes('.')) log(L, d, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to ${t}`); }
function setPhys(L, d, n, v) { d = typeof d === 'string' ? L.D[d] : d; const was = ifUp(d, n); d.ifs[n].phys = v; linkEv(L, d, n, was); settle(L); }
// coupe un lien « en silence » : les interfaces restent up, plus rien ne passe
const setCut = (L, a, v) => { const k = L.links.find(l => l.a === a || l.b === a); k.cut = v; settle(L); };

// ================================================================ réseau : voisinages, tables de routage, chemins
const end = (L, s) => { const i = s.indexOf(':'); return [L.D[s.slice(0, i)], s.slice(i + 1)]; };
const peer = (L, d, n) => { const s = d.name + ':' + base(n), k = L.links.find(l => l.a === s || l.b === s); if (!k) return null; const [e, m] = end(L, k.a === s ? k.b : k.a); return e ? { d: e, n: m, k } : null; };
const wired = (L, d, n) => { const p = peer(L, d, n); return p && !p.k.cut && ifUp(d, base(n)) && ifUp(p.d, base(p.n)) ? p : null; };
// deux interfaces peuvent être voisines OSPF si la configuration, l'état et les adresses des deux bouts concordent
function canAdj(L, k, f) {
  const [a, n] = end(L, k.a), [b, m] = end(L, k.b); if (!a || !b) return 'conf'; const i = a.ifs[n], j = b.ifs[m], o = f === 6 ? 'o6' : 'o4'; if (!i || !j || !i[o] || !j[o] || i[o][1] !== j[o][1] || !(f === 6 ? a.ospf6 && b.ospf6 : a.ospf && b.ospf)) return 'conf';
  if (!ifUp(a, n) || !ifUp(b, m)) return 'down'; if (f === 4 && !(i.ip && j.ip && i.mask === j.mask && inNet(i.ip, j.ip, mlen(j.mask)))) return 'conf'; if (f === 6 && !(i.ip6.length && j.ip6.length)) return 'conf'; return k.cut ? 'cut' : 'ok';
}
function adjLog(L, k, f, up, why) { for (const [s, o] of [[k.a, k.b], [k.b, k.a]]) { const [d, n] = end(L, s), [e] = end(L, o); const P = f === 6 ? '%OSPFv3-5-ADJCHG: Process 1, IPv6' : '%OSPF-5-ADJCHG: Process 1', r = ((f === 6 ? e.ospf6 : e.ospf) || {}).rid || '0.0.0.0'; log(L, d, `${P}, Nbr ${r} on ${n} from ${up ? 'LOADING to FULL, Loading Done' : `FULL to DOWN, Neighbor Down: ${why}`}`); } }
// remet les voisinages en accord avec les liens ; les délais passent par L.adj[clé] = { up, at (échéance), to }
function settle(L) {
  for (const k of L.links) for (const f of [4, 6]) {
    const key = k.a + '|' + f, A = L.adj[key] ||= { up: false, at: 0 }, st = canAdj(L, k, f);
    if (A.up) { if (st === 'ok') A.at = 0; else if (st === 'cut') { if (!A.at) A.at = L.t + 38000; } else { A.up = false; A.at = 0; adjLog(L, k, f, false, 'Interface down or detached'); } }
    else if (st !== 'ok') A.at = 0; else if (!A.at) A.at = L.quiet ? -1 : L.t + 6000;
  }
}
const adjDue = L => { for (const k of L.links) for (const f of [4, 6]) { const A = L.adj[k.a + '|' + f]; if (!A || !A.at || A.at > L.t) continue; const st = canAdj(L, k, f); A.at = 0; if (A.up && st === 'cut') { A.up = false; adjLog(L, k, f, false, 'Dead timer expired'); } else if (!A.up && st === 'ok') { A.up = true; adjLog(L, k, f, true); } } };
function nbrs(L, d, f) { const o = []; for (const k of L.links) { if (!(L.adj[k.a + '|' + f] || {}).up) continue; const [a, n] = end(L, k.a), [b, m] = end(L, k.b); if (a === d) o.push({ d: b, n, m }); else if (b === d) o.push({ d: a, n: m, m: n }); } return o; }
const cost = (i, n, f) => (f === 6 ? i.cost6 : i.cost4) || (f === 6 && /^Loopback/.test(n) ? 0 : 1);
function rib(L, d, f) {
  const R = [], add = r => { const k = R.findIndex(x => x.p === r.p); if (k < 0) R.push(r); else if (r.ad < R[k].ad) R[k] = r; }, pf = (a, len) => f === 6 ? s6(net6(a, len)) + '/' + len : s4(net4(a, len)) + '/' + len;
  for (const n of d.order) if (ifUp(d, n)) { const i = d.ifs[n]; if (f === 4 && i.ip) add({ p: pf(i.ip, mlen(i.mask)), t: 'C', ad: 0, i: n }); if (f === 6) for (const a of i.ip6) { const [x, l] = a.split('/'); add({ p: pf(x, +l), t: 'C', ad: 0, i: n }); } }
  const con = R.slice(), via = nh => { const c = con.find(r => { const [a, l] = r.p.split('/'); return inNet(nh, a, +l); }); return c && c.i; };
  for (const r of f === 6 ? d.routes6 : d.routes) { if (r.trk && (d.track[r.trk] || {}).st === 'Down') continue; const i = r.i || (r.nh && via(r.nh)); if (!i || !ifUp(d, i)) continue; const p = f === 6 ? r.p.split('/') : [r.p.split(' ')[0], mlen(r.p.split(' ')[1])]; add({ p: pf(p[0], +p[1]), t: 'S', ad: r.ad || 1, i, nh: r.nh }); }
  // plus courts chemins OSPF
  const D = new Map([[d, { c: 0 }]]), Q = [d]; while (Q.length) { Q.sort((a, b) => D.get(a).c - D.get(b).c); const u = Q.shift(), U = D.get(u); for (const e of nbrs(L, u, f)) { const c = U.c + cost(u.ifs[e.n], e.n, f), i = e.d.ifs[e.m], h = u === d ? { i: e.n, nh: f === 6 ? ll(e.d, e.m) : i.ip } : { i: U.i, nh: U.nh }; if (!D.has(e.d) || c < D.get(e.d).c) { D.set(e.d, Object.assign({ c }, h)); Q.push(e.d); } } }
  const O = []; for (const [e, h] of D) if (e !== d) for (const n of e.order) { const i = e.ifs[n]; if (!i[f === 6 ? 'o6' : 'o4'] || !ifUp(e, n)) continue; for (const a of f === 6 ? i.ip6 : i.ip ? [i.ip + '/' + mlen(i.mask)] : []) { const [x, l] = a.split('/'); O.push({ p: pf(x, +l), t: 'O', ad: 110, m: h.c + cost(i, n, f), i: h.i, nh: h.nh, to: e.name }); } }
  O.sort((a, b) => a.m - b.m).forEach(add); return R;
}
const lookup = (R, ip) => { let b = null, bl = -1; for (const r of R) { const [a, l] = r.p.split('/'); if (+l > bl && inNet(ip, a, +l)) { b = r; bl = +l; } } return b; };
const owns = (d, ip) => d.order.some(n => ifUp(d, n) && (is6(ip) ? d.ifs[n].ip6.some(a => same(a.split('/')[0], ip)) : d.ifs[n].ip === ip));
const hostUp = (L, h) => { const d = L.D[h.dev], n = h.port; return d && ifUp(d, n) && (d.kind !== 'sw' || ((h.vlan == null || d.ifs[n].vlan === h.vlan || d.ifs[n].mode === 'trunk') && !!d.vlans[d.ifs[n].vlan])); };
const hostVlan = (L, h) => { const d = L.D[h.dev]; return d && d.kind === 'sw' ? d.ifs[h.port].vlan : h.vlan || 0; };
// passerelle réelle d'un hôte : l'interface de routeur (ou de switch) qui porte son VLAN et son préfixe
function gate(L, h, f) { const v = hostVlan(L, h), d = L.D[h.dev], me = f === 6 ? h.ip6 : h.ip; if (!hostUp(L, h) || !me) return null; const T = d.kind === 'sw' ? L.links.filter(k => (k.a + '|' + k.b).includes(d.name + ':')).map(k => end(L, k.a)[0] === d ? k.b : k.a).map(s => end(L, s)).filter(([e, n]) => e && wired(L, e, n)).map(([e]) => e) : [d]; for (const e of T) for (const n of e.order) { const i = e.ifs[n]; if (!ifUp(e, n) || (i.dot1q || 0) !== v || (v ? !n.includes('.') : false)) continue; const A = f === 6 ? i.ip6 : i.ip ? [i.ip + '/' + mlen(i.mask)] : []; if (A.some(a => { const [x, l] = a.split('/'); return inNet(me, x, +l); })) return { d: e, n }; } return null; }
const aclHit = (l, s, t) => { for (const x of l) { const ok = (a, ip) => a === 'any' || inNet(ip, a.split('/')[0], +a.split('/')[1]); if (ok(x.s, s) && ok(x.d, t)) return x.act === 'permit'; } return false; };
const filt = (d, n, s, t) => { const i = d.ifs[n], N = is6(t) ? i.acl6 : i.acl, l = N && (is6(t) ? d.acls6 : d.acls)[N]; return !l || !l.length || aclHit(l, s, t); };
// un aller simple ; renvoie { ok, hops, why }
function fwd(L, d, src, dst, inn) {
  const f = is6(dst) ? 6 : 4, hops = [d.name]; let e = d, n = inn;
  for (let k = 0; k < 12; k++) {
    if (n && !filt(e, n, src, dst)) return { ok: false, hops, why: 'acl' }; if (owns(e, dst)) return { ok: true, hops };
    const r = lookup(rib(L, e, f), dst); if (!r) return { ok: false, hops, why: 'route' };
    const g = e.gs, nt = g && g.st === 'run' && g.net; if (nt && nt.ip === dst && gsLan(e)) return { ok: true, hops: hops.concat('guestshell') };
    if (r.t === 'C') { const h = Object.values(L.hosts).find(x => same(f === 6 ? x.ip6 || '' : x.ip || '', dst)); if (h) { const q = gate(L, h, f); if (q && q.d === e && q.n === r.i) return { ok: true, hops: hops.concat(h.name) }; return { ok: false, hops, why: 'hôte' }; } }
    const v = e.ifs[r.i].dot1q, p = wired(L, e, r.i) || (/^Vlan/.test(r.i) ? L.links.filter(q => (q.a + '|' + q.b).includes(e.name + ':')).map(q => end(L, end(L, q.a)[0] === e ? q.b : q.a)).filter(([x, y]) => x && wired(L, x, y)).map(([x, y]) => ({ d: x, n: x.order.find(z => x.ifs[z].dot1q === +r.i.slice(4)) || y }))[0] : null);
    if (!p) return { ok: false, hops, why: 'lien' }; if (p.d.kind === 'sw' && v) { if (owns(p.d, dst) && ifUp(p.d, 'Vlan' + v)) return { ok: true, hops: hops.concat(p.d.name) }; return { ok: false, hops, why: 'hôte' }; }
    if (r.t === 'C' && !owns(p.d, dst)) return { ok: false, hops, why: 'hôte' }; e = p.d; n = p.n; hops.push(e.name);
  }
  return { ok: false, hops, why: 'boucle' };
}
const gsLan = d => { const n = d.gs.net; if (!n || !n.ip) return false; const i = /^gateway0/.test(n.vnic || '') ? 'VirtualPortGroup0' : /^App/.test(n.vnic || '') ? 'Vlan' + n.vlan : null, a = i && d.ifs[i]; return !!a && !!a.ip && ifUp(d, i) && inNet(n.ip, a.ip, mlen(a.mask)); };
// aller et retour depuis un équipement ou un hôte ; o.src : interface source
function trip(L, from, dst, o = {}) {
  if (typeof dst === 'string' && L.hosts[dst]) dst = o.f === 6 ? L.hosts[dst].ip6 : L.hosts[dst].ip; if (!dst) return { ok: false, why: 'adresse', hops: [] }; const f = is6(dst) ? 6 : 4, h = L.hosts[from]; let d, src, inn;
  if (h) { const g = gate(L, h, f); src = f === 6 ? h.ip6 : h.ip; if (!g) return { ok: false, why: 'hôte', hops: [from] }; d = g.d; inn = g.n; }
  else { d = L.D[from]; if (!d) return { ok: false, why: 'source', hops: [] }; if (o.gs) { if (d.gs.st !== 'run' || !gsLan(d) || (!owns(d, dst) && !same(d.gs.net.gw || '', d.ifs[/^gateway0/.test(d.gs.net.vnic) ? 'VirtualPortGroup0' : 'Vlan' + d.gs.net.vlan].ip)) || f === 6) return { ok: false, why: 'conteneur', hops: [] }; src = d.gs.net.ip; } else { const r = lookup(rib(L, d, f), dst), n = o.src || (r && r.i); if (!n || !ifUp(d, n)) return { ok: false, why: 'route', hops: [from] }; const i = d.ifs[n]; src = f === 6 ? (i.ip6[0] || '').split('/')[0] : i.ip; if (!src) return { ok: false, why: 'source', hops: [from] }; } }
  const a = fwd(L, d, src, dst, inn); if (!a.ok) return a; if (owns(d, dst)) return a; const lh = Object.values(L.hosts).find(x => same((f === 6 ? x.ip6 : x.ip) || '', dst)); let b, bin; if (lh) { const g = gate(L, lh, f); if (!g) return { ok: false, why: 'retour', hops: a.hops }; b = g.d; bin = g.n; } else b = Object.values(L.D).find(x => owns(x, dst)) || Object.values(L.D).find(x => x.gs.net && x.gs.net.ip === dst); if (!b) return { ok: false, why: 'retour', hops: a.hops };
  const r = fwd(L, b, dst, src, bin); return r.ok ? a : { ok: false, why: 'retour', hops: a.hops };
}
const reach = (L, from, dst, o) => trip(L, from, dst, o).ok;

// ================================================================ temps : sondes, objets suivis, voisinages, rendez-vous
const trkWant = (L, d, t) => t.sla ? ((d.sla[t.sla] || {}).ok ? 'Up' : 'Down') : ifUp(d, t.i) ? 'Up' : 'Down';
function setTrk(L, d, n, t, st) { const was = t.st; t.st = st; t.at = 0; t.chg = (t.chg || 0) + 1; t.last = L.t; log(L, d, `%TRACK-6-STATE: ${n} ${t.sla ? `ip sla ${t.sla} reachability` : `interface ${shortIf(t.i)} line-protocol`} ${was} -> ${st}`); if (X.onTrack) X.onTrack(L, d, +n, st.toLowerCase()); }
function trkEval(L) { for (const d of Object.values(L.D)) for (const [n, t] of Object.entries(d.track)) { const w = trkWant(L, d, t); if (!t.st) { t.st = w; continue; } if (w === t.st) { t.at = 0; continue; } if (!t.at) t.at = L.t + (w === 'Up' ? t.up || 0 : t.dn || 0) * 1000; if (t.at <= L.t) setTrk(L, d, n, t, w); } }
function slaRun(L, d, s) { s.n = (s.n || 0) + 1; const ok = reach(L, d.name, s.dst, s.src ? { src: s.src } : {}); s.ok = ok; if (!ok) s.ko = (s.ko || 0) + 1; s.next = L.t + s.freq * 1000; s.last = L.t; }
function due(L) { let m = Infinity; const c = x => { if (x && x < m) m = x; }; for (const A of Object.values(L.adj)) c(A.at); for (const s of L.sched) c(s.at || 1); for (const d of Object.values(L.D)) { for (const s of Object.values(d.sla)) if (s.on) c(s.next); for (const t of Object.values(d.track)) c(t.at); c(d.ioxAt); } if (X.eemDue) m = Math.min(m, X.eemDue(L)); return m; }
function fire(L) {
  for (const s of L.sched.filter(x => x.at <= L.t)) { L.sched.splice(L.sched.indexOf(s), 1); if (s.k === 'cut') setCut(L, s.a, s.v); if (s.k === 'phys') setPhys(L, s.d, s.i, s.v); if (s.every) L.sched.push(Object.assign({}, s, { at: s.at + s.every, v: s.flip ? !s.v : s.v })); }
  adjDue(L); for (const d of Object.values(L.D)) { for (const s of Object.values(d.sla)) if (s.on && s.next <= L.t) slaRun(L, d, s); if (d.ioxAt && d.ioxAt <= L.t) d.ioxAt = 0; } trkEval(L);
}
// fait passer du temps sans lancer de politique EEM (elles restent en file) : c'est ce que vit un script qui attend
function pass(L, ms) { const e = L.t + ms; for (let g = 0; g < 20000; g++) { const n = Math.max(L.t, netDue(L)); if (n > e) break; L.t = n; fire(L); } L.t = e; }
function netDue(L) { const f = X.eemDue; X.eemDue = null; const n = due(L); X.eemDue = f; return n; }
function advance(L, dt) {
  const e = L.t + dt, n0 = L.ev.length + Object.values(L.D).reduce((a, d) => a + (d.logn || 0), 0); L.quiet = false; if (X.drain) X.drain(L, e);
  for (let g = 0; g < 40000; g++) { const n = Math.max(L.t, due(L)); if (n > e || L.t >= e) break; L.t = n; fire(L); if (X.eemFire) X.eemFire(L); if (X.drain) X.drain(L, e); }
  if (L.t < e) L.t = e; return n0 !== L.ev.length + Object.values(L.D).reduce((a, d) => a + (d.logn || 0), 0);
}

// ================================================================ vue YANG native (show running-config | format …)
const NS = 'http://cisco.com/ns/yang/Cisco-IOS-XE-native';
function native(d) {
  const I = {}; for (const n of d.order) { const [t, p] = splitIf(n), i = d.ifs[n], o = { name: /^(Loopback|Vlan|VirtualPortGroup)/.test(n) ? +p : p }; if (i.desc) o.description = i.desc; if (i.dot1q) o.encapsulation = { dot1Q: { 'vlan-id': i.dot1q } }; if (i.shut) o.shutdown = [null]; if (i.ip) o.ip = { address: { primary: { address: i.ip, mask: i.mask } } }; if (i.ip6.length) o.ipv6 = { address: { 'prefix-list': i.ip6.map(a => ({ prefix: a6(a) })) } }; (I[t] ||= []).push(o); }
  const o = { version: '17.9', hostname: d.host }; if (Object.keys(d.vlans).length) o.vlan = { 'Cisco-IOS-XE-vlan:vlan-list': Object.entries(d.vlans).map(([i, n]) => ({ id: +i, name: n })) }; o.interface = I; if (d.logh.length) o.logging = { host: { 'ipv4-host-list': d.logh.filter(h => !is6(h)).map(h => ({ 'ipv4-host': h })) } }; if (d.ntp.length) o.ntp = { 'Cisco-IOS-XE-ntp:server': { 'server-list': d.ntp.map(h => ({ 'ip-address': h })) } }; return o;
}
const xe = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function natXml(o, ind) { const q = '  '.repeat(ind); return Object.entries(o).map(([k0, v]) => { const [m, n] = k0.includes(':') ? k0.split(':') : [null, k0], k = m ? `${n} xmlns="http://cisco.com/ns/yang/${m}"` : n, one = x => x === null ? `${q}<${k}/>` : typeof x === 'object' ? `${q}<${k}>\n${natXml(x, ind + 1)}\n${q}</${n}>` : `${q}<${k}>${xe(x)}</${n}>`; return Array.isArray(v) ? v.map(one).join('\n') : one(v); }).join('\n'); }
const asXml = d => `<config xmlns="http://tail-f.com/ns/config/1.0">\n  <native xmlns="${NS}">\n${natXml(native(d), 2)}\n  </native>\n</config>`;
const asJson = d => JSON.stringify({ data: { 'Cisco-IOS-XE-native:native': native(d) } }, null, 2);

// ================================================================ réseau de la Ligue
const M24 = '255.255.255.0', M30 = '255.255.255.252', M32 = '255.255.255.255', O4 = [1, 0], P6 = '2001:db8:';
const lo = n => ({ ip: '10.255.0.' + n, mask: M32, ip6: `${P6}ff::${n}/128`, o4: O4, o6: O4, desc: 'Administration' });
const wan = (ip, ip6, desc, o) => Object.assign({ ip, mask: M30, ip6: ip6 + '/64', desc, o4: O4, o6: O4 }, o);
const lan = (c, v, desc) => ({ ip: `10.${c}.${v}.1`, mask: M24, ip6: `${P6}${c}:${v}::1/64`, dot1q: v, desc, o4: O4, o6: O4 });
const ro = n => ({ ospf: { pid: 1, rid: '10.255.0.' + n }, ospf6: { pid: 1, rid: '10.255.0.' + n } });
const PARC = {
  'rt-ligue': { ifs: { Lo0: lo(1), Gi1: { ip: '10.10.20.1', mask: M24, ip6: P6 + '10:20::1/64', desc: 'Siege', o4: O4, o6: O4 }, Gi2: wan('10.71.1.1', P6 + '71:1::1', 'Fibre Nord'), Gi3: wan('10.71.2.1', P6 + '71:2::1', 'Fibre Cap'), Gi4: wan('10.72.1.1', P6 + '72:1::1', '4G Nord', { cost4: 100, cost6: 100 }) }, set: Object.assign({ loc: 'Siege Aurora' }, ro(1)) },
  'rt-nord': { ifs: { Lo0: lo(11), Gi1: wan('10.71.1.2', P6 + '71:1::2', 'Fibre vers le siege'), Gi2: wan('10.72.1.2', P6 + '72:1::2', 'Secours 4G, facture a l heure', { cost4: 100, cost6: 100, shut: true }), Gi3: { desc: 'Trunk sw-nord' }, 'Gi3.10': lan(11, 10, 'CAISSES'), 'Gi3.20': lan(11, 20, 'PUBLIC'), 'Gi3.99': lan(11, 99, 'ADMIN') }, set: Object.assign({ loc: 'Club Nord' }, ro(11)) },
  'sw-nord': { kind: 'sw', vlans: { 10: 'CAISSES', 20: 'PUBLIC', 99: 'ADMIN' }, ifs: { 'Gi1/0/1': { vlan: 10, mode: 'access', desc: 'caisse-n1' }, 'Gi1/0/2': { vlan: 10, mode: 'access', desc: 'caisse-n2' }, 'Gi1/0/3': { vlan: 20, mode: 'access', desc: 'borne-n1' }, 'Gi1/0/4': { vlan: 20, mode: 'access', desc: 'borne-n2' }, 'Gi1/0/5': { vlan: 99, mode: 'access', desc: 'camera-n1' }, 'Gi1/0/24': { mode: 'trunk', desc: 'Uplink rt-nord' }, 'App1/0/1': { mode: 'trunk' }, Vlan99: { ip: '10.11.99.2', mask: M24, ip6: P6 + '11:99::2/64', desc: 'Administration' } }, set: { loc: 'Club Nord', routes: [{ p: '0.0.0.0 0.0.0.0', nh: '10.11.99.1', ad: 1 }], routes6: [{ p: '::/0', nh: '2001:DB8:11:99::1', ad: 1 }] } },
  'rt-cap': { ifs: { Lo0: lo(12), Gi1: wan('10.71.2.2', P6 + '71:2::2', 'Fibre vers le siege'), Gi2: { shut: true }, Gi3: { desc: 'Trunk du club' }, 'Gi3.10': lan(12, 10, 'CAISSES'), 'Gi3.99': lan(12, 99, 'ADMIN') }, set: Object.assign({ loc: 'Club du Cap' }, ro(12)) },
};
const LINKS = [['rt-ligue:GigabitEthernet2', 'rt-nord:GigabitEthernet1'], ['rt-ligue:GigabitEthernet3', 'rt-cap:GigabitEthernet1'], ['rt-ligue:GigabitEthernet4', 'rt-nord:GigabitEthernet2'], ['rt-nord:GigabitEthernet3', 'sw-nord:GigabitEthernet1/0/24']];
const H = (name, dev, port, ip, ip6, vlan) => ({ name, dev, port: longIf(port), ip, ip6: P6 + ip6, vlan });
const HOSTS = [H('ctrl', 'rt-ligue', 'Gi1', '10.10.20.30', '10:20::30'), H('srv-billet', 'rt-ligue', 'Gi1', '10.10.20.60', '10:20::60'), H('caisse-n1', 'sw-nord', 'Gi1/0/1', '10.11.10.21', '11:10::21', 10), H('caisse-n2', 'sw-nord', 'Gi1/0/2', '10.11.10.22', '11:10::22', 10), H('borne-n1', 'sw-nord', 'Gi1/0/3', '10.11.20.31', '11:20::31', 20), H('camera-n1', 'sw-nord', 'Gi1/0/5', '10.11.99.41', '11:99::41', 99), H('caisse-c1', 'rt-cap', 'Gi3', '10.12.10.21', '12:10::21', 10), H('borne-c1', 'rt-cap', 'Gi3', '10.12.20.31', '12:20::31', 20), H('camera-c1', 'rt-cap', 'Gi3', '10.12.99.41', '12:99::41', 99)];

// ================================================================ cycle de vie d'une mission
const README = `Poste ctrl (10.10.20.30, 2001:db8:10:20::30), compte netops. Dossier de travail : ~/cciauto

Routeurs (Catalyst 8000V, IOS XE 17.9) : rt-ligue (siege), rt-nord, rt-cap
Commutateur (Catalyst 9300, IOS XE 17.9) : sw-nord

La cle SSH de ctrl est deja connue des equipements : aucun mot de passe.
  ssh netops@rt-nord
  scp -O fichier netops@rt-nord:bootflash:guest-share/fichier
« help » liste les commandes de ce poste.
`;
function createLab(spec) {
  const P = spec.parc || PARC, L = { id: spec.id, spec, t: 0, D: {}, R: {}, links: (spec.links || LINKS).map(l => Array.isArray(l) ? { a: l[0], b: l[1], cut: false } : clone(l)), hosts: Object.fromEntries((spec.hosts || HOSTS).map(h => [h.name, clone(h)])), adj: {}, sched: [], q: [], fs: Object.assign({ 'README.txt': README }, clone(spec.fs || {})), dirs: clone(spec.dirs || []), env: { HOME: '/home/netops', USER: 'netops', LANG: 'C.UTF-8', PWD: HOME }, ev: [], ui: {}, quiet: true, mem: {} };
  for (const n of spec.devs || Object.keys(P)) L.D[n] = mkDev(n, P[n]); L.links = L.links.filter(k => L.D[k.a.split(':')[0]] && L.D[k.b.split(':')[0]]);
  for (const r of Object.keys(spec.routers || {})) L.R[r] = { out: [] }; if (spec.init) spec.init(L, X);
  settle(L); adjDue(L); trkEval(L); for (const d of Object.values(L.D)) { for (const s of Object.values(d.sla)) if (s.on) slaRun(L, d, s); d.track && Object.values(d.track).forEach(t => { t.st = trkWant(L, d, t); t.at = 0; }); if (!d.unsaved) save(d); d.cnt = { cmd: 0, wr: 0 }; if (!d.keepLog) d.log = d.log.filter(x => /^\*/.test(x)); }
  L.ev = []; L.q = []; L.quiet = false; for (const r of Object.values(L.R)) r.out = []; return L;
}
const KEEP = ['t', 'D', 'links', 'hosts', 'adj', 'sched', 'q', 'fs', 'dirs', 'env', 'ev', 'ui', 'mem'];
const snapshot = L => JSON.stringify(Object.fromEntries(KEEP.map(k => [k, L[k]])));
function restore(spec, s) { const o = typeof s === 'string' ? JSON.parse(s) : s, L = createLab(spec); for (const k of KEEP) if (o[k] !== undefined) L[k] = clone(o[k]); return L; }

// ================================================================ assistants des objectifs
const api = {
  ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))), n: (L, k, f) => L.ev.filter(e => e.k === k && (!f || f(e))).length, D: (L, n) => L.D[n], intf: (L, d, n) => L.D[d].ifs[longIf(n)], saved: (L, ...n) => n.every(x => isSaved(L.D[x])), run: d => runCfg(d),
  reach, trip, both: (L, a, b) => reach(L, a, b, { f: 4 }) && reach(L, a, b, { f: 6 }), nbrs: (L, d, f) => nbrs(L, L.D[d], f).map(x => x.d.name), rib: (L, d, f) => rib(L, L.D[d], f || 4), ifUp: (L, d, n) => ifUp(L.D[d], longIf(n)), setPhys, setCut, advance, settle,
  // rejoue une action sur une copie de l'état : rien n'est modifié dans la mission ; q : vide la file des événements en attente
  what: (L, f) => { const M = restore(L.spec, snapshot(L)); M.ev = []; M.sim = 1; for (const r of Object.values(M.R)) r.out = []; return f(M); },
};
Object.assign(X, { ll, clone, pad, lpad, two, HOME, GHOME, now, stamp, longDate, hms, ev, hash, hex, isIp, isMask, n4, s4, n6, s6, mlen, lmask, net4, net6, isIp6, isPfx6, is6, inNet, same, a6, longIf, shortIf, splitIf, virt, base, newIf, addIf, ifUp, ifCfg, apCfg, evCfg, runCfg, slaCfg, trkCfg, isSaved, save, log, linkEv, setPhys, setCut, peer, wired, end, settle, nbrs, rib, lookup, owns, trip, reach, gsLan, pass, advance, native, asXml, asJson, PARC, LINKS, HOSTS, mkDev, createLab, snapshot, restore, api, MON });
})(typeof window !== 'undefined' ? window : globalThis);

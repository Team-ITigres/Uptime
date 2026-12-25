/* Uptime — cours ENAFILTRE (ENARSI 3.2.a à 3.2.c et 3.4) : filtrage IPv4 et IPv6, uRPF et IPv6 First Hop Security sur
   IOS XE 17.12, modèle sans DOM. L'état persistant (configuration, listes, horloges, politiques) vit dans L.D ; compute(L) en
   dérive L.c : interfaces, voisinages, routes, adresses IPv6 apprises, table de liaisons, synchronisation NTP.
   Un paquet suit le vrai ordre d'un routeur : liste en entrée, uRPF, table de routage, MTU, liste en sortie. En IPv6, il faut
   aussi que la découverte de voisins (NS puis NA) traverse les listes. Sur le commutateur d'accès, chaque trame passe par les
   politiques de SON port : RA guard, DHCPv6 guard, device-tracking, source guard.
   Adresses : nombre en IPv4, 32 chiffres hexadécimaux en IPv6. Les sorties « show » sont en fin de fichier, la grammaire dans
   engine.js. */
(function (G) {
'use strict';
const X = G.EFL = {};

// ================================================================ utilitaires
const two = n => String(n).padStart(2, '0');
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAYL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const clone = o => JSON.parse(JSON.stringify(o));
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const hms = s => { s = Math.max(0, Math.floor(s)); return s < 86400 ? [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(two).join(':') : `${s / 86400 | 0}d${two((s % 86400) / 3600 | 0)}h`; };

// ---------------------------------------------------------------- IPv4
const ip2n = s => { const p = String(s == null ? '' : s).split('.'); if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || +x > 255)) return null; return p.reduce((a, x) => a * 256 + +x, 0) >>> 0; };
const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const maskOf = l => l <= 0 ? 0 : (0xffffffff << (32 - l)) >>> 0;
const lenOf = m => { let n = 0; for (let i = 31; i >= 0; i--) { if (m >>> i & 1) n++; else break; } return n; };
const isMask = m => m != null && maskOf(lenOf(m)) === m;

// ---------------------------------------------------------------- IPv6 : toujours 32 chiffres hexadécimaux en minuscules
function p6(s) {
  s = String(s == null ? '' : s).toLowerCase(); if (!/^[0-9a-f:]+$/.test(s) || !s.includes(':') || /:::/.test(s) || s.split('::').length > 2) return null;
  const [a, b] = s.split('::'), l = a ? a.split(':') : [], r = b ? b.split(':') : [], n = l.length + r.length;
  if (b === undefined ? n !== 8 : n > 7) return null; const g = b === undefined ? l : [...l, ...Array(8 - n).fill('0'), ...r];
  return g.every(x => /^[0-9a-f]{1,4}$/.test(x)) ? g.map(x => x.padStart(4, '0')).join('') : null;
}
// écriture compressée : IOS affiche en majuscules (f6), Linux en minuscules (l6)
function f6(h) {
  const g = h.match(/.{4}/g).map(x => parseInt(x, 16).toString(16).toUpperCase()); let bi = -1, bl = 1;
  for (let i = 0; i < 8; i++) { let j = i; while (j < 8 && g[j] === '0') j++; if (j - i > bl) { bi = i; bl = j - i; } }
  return bi < 0 ? g.join(':') : g.slice(0, bi).join(':') + '::' + g.slice(bi + bl).join(':');
}
const l6 = h => f6(h).toLowerCase();
const net6 = (h, l) => { const f = Math.floor(l / 4), r = l % 4; let o = h.slice(0, f); if (r) o += (parseInt(h[f], 16) & (15 << (4 - r)) & 15).toString(16); return o.padEnd(32, '0'); };
const isLL = h => typeof h === 'string' && /^fe[89ab]/.test(h), isMc = a => typeof a === 'string' ? a.startsWith('ff') : a >>> 28 === 14;
const eui = mac => { const m = mac.replace(/\./g, ''); return (parseInt(m.slice(0, 2), 16) ^ 2).toString(16).padStart(2, '0') + m.slice(2, 6) + 'fffe' + m.slice(6); };
const llOf = mac => 'fe80000000000000' + eui(mac);

// ---------------------------------------------------------------- les deux familles
const isV6 = a => typeof a === 'string', addr = s => ip2n(s) != null ? ip2n(s) : p6(s), txt = a => a == null ? '' : isV6(a) ? f6(a) : n2ip(a), lin = a => txt(a).toLowerCase();
const netOf = (a, l) => isV6(a) ? net6(a, l) : (a & maskOf(l)) >>> 0, inNet = (a, p, l) => isV6(a) === isV6(p) && netOf(a, l) === netOf(p, l);
const cidr = s => { const [a, l] = String(s).split('/'); return { a: addr(a), l: +l }; };

// ================================================================ matériel et machines d'Aurora
const RTP = ['Gi0/0/0', 'Gi0/0/1', 'Gi0/0/2', 'Gi0/0/3', 'Te0/0/4', 'Te0/0/5'], SWP = Array.from({ length: 24 }, (_, k) => 'Gi1/0/' + (k + 1));
const HW = {
  'rt-siege01': { kind: 'rt', model: 'C8300-1N1S-4T2X', mac: '6c8b.d3f0.1100', sn: 'FDO2651M0A1', ports: RTP },
  'rt-siege02': { kind: 'rt', model: 'C8300-1N1S-4T2X', mac: '6c8b.d3f0.1200', sn: 'FDO2651M0A7', ports: RTP },
  'rt-stade01': { kind: 'rt', model: 'C8200-1N-4T', mac: '6c8b.d3f0.2100', sn: 'FGL2614L1K2', ports: RTP.slice(0, 4) },
  'rt-oper01': { kind: 'rt', model: 'ASR1001-HX', mac: '0c75.bd10.7000', sn: 'JAE2519P0Q4', ports: RTP },
  'rt-oper02': { kind: 'rt', model: 'ASR1001-HX', mac: '0c75.bd10.8000', sn: 'JAE2519P0R9', ports: RTP },
  'sw-acces01': { kind: 'sw', model: 'C9300-24T', mac: '7c21.0e4a.a100', sn: 'FOC2540L0A1', ports: SWP },
};
const HOSTS = {
  'adm-ql01': 'poste d\'administration de Quentin', 'pc-lea': 'poste de Léa', 'pc-hugo': 'poste de Hugo', 'pc-guichet1': 'guichet 1 de la billetterie', 'pc-guichet2': 'guichet 2 de la billetterie', 'pc-ondalis': 'portable du prestataire Ondalis',
  web01: 'site de la billetterie', 'srv-dns01': 'serveur DNS', 'srv-ntp01': 'serveur de temps', 'srv-dhcp01': 'serveur DHCPv6', 'srv-caisse': 'serveur des caisses', mon01: 'supervision', 'client-ext': 'supporter, depuis chez lui', 'client-ext2': 'supporter, chez l\'opérateur 1', 'pc-stage': 'portable d\'un stagiaire', 'imp-hall': 'imprimante du hall', 'pc-inconnu': 'machine inconnue',
};
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['tengigabitethernet', 'Te', 'TenGigabitEthernet'], ['vlan', 'Vl', 'Vlan'], ['loopback', 'Lo', 'Loopback'], ['null', 'Nu', 'Null']];
function normIf(t) {
  const m = String(t || '').toLowerCase().replace(/\s+/g, '').match(/^([a-z]+)(\d+(?:\/\d+)*)$/); if (!m) return null;
  const x = IFT.find(i => i[0].startsWith(m[1])); return x ? x[1] + m[2] : null;
}
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const ifKey = s => s.replace(/\d+/g, d => d.padStart(5, '0'));
const ifSort = (a, b) => { const o = x => ['Gi', 'Te', 'Vl', 'Lo', 'Nu'].indexOf(x.slice(0, 2)); return o(a) - o(b) || (ifKey(a) < ifKey(b) ? -1 : 1); };
const macOf = n => { const h = hash('mac' + n).toString(16).padStart(8, '0'); return `0050.56${h.slice(0, 2)}.${h.slice(2, 6)}`; };

// ================================================================ fabrication des équipements
/* interface : ip et l (IPv4), v6 : [{ a, l }], ll : adresse de lien ; in4, out4, in6, out6 : listes posées ; rpf4, rpf6 :
   { mode: 'rx' | 'any', def, acl } ; dt, rag, dhg, sg : politiques First Hop Security d'un port de commutateur */
const mkIf = (o = {}) => Object.assign({ desc: '', shut: false, ip: null, l: null, v6: [], ll: null, en6: false, in4: null, out4: null, in6: null, out6: null, rpf4: null, rpf6: null, unr: true, unr6: true, mtu6: 1500, rly6: null, l2: false, vlan: 1, dt: null, rag: null, dhg: null, sg: null, rc4: [0, 0], rc6: [0, 0] }, o);
function mkDev(name) {
  const hw = HW[name], d = { kind: hw.kind, name, host: hw.kind === 'sw' ? 'Switch' : 'Router', model: hw.model, mac: hw.mac, sn: hw.sn, ifs: {}, routes: [], r6: false, acl: {}, acl6: {}, pl6: {}, tr: {},
    tz: { n: 'UTC', o: 0 }, dst: null, skew: 0, auth: true, ntp: [], sync: null, dtp: {}, ragp: {}, dhgp: {}, sgp: {}, vc: {}, sbind: [], dtlog: {}, dbg: {}, log: [], saved: true, extra: '' };
  hw.ports.forEach(p => { d.ifs[p] = mkIf({ shut: hw.kind === 'rt', l2: hw.kind === 'sw' }); }); return d;
}
const ifMac = (d, n) => { const k = parseInt(d.mac.slice(-4), 16) + (n.startsWith('Vl') ? 64 + parseInt(n.slice(2), 10) % 64 : 1 + Object.keys(d.ifs).indexOf(n)); return d.mac.slice(0, -4) + k.toString(16).padStart(4, '0'); };
const has6 = i => i.en6 || i.v6.length > 0 || !!i.ll, ifLL = (d, n) => d.ifs[n].ll || llOf(ifMac(d, n));

// ================================================================ horloges et journaux
/* mardi 30 mars 2027 : l'Europe est passée à l'heure d'été l'avant-veille. L'heure vraie est commune à tous ; chaque équipement
   y ajoute son erreur (skew), son fuseau et, s'il la connaît, l'heure d'été. */
const T0 = Date.UTC(2027, 2, 30, 6, 0, 0) - 600000;
const trueMs = L => T0 + (L.off || 0) + Math.floor(L.t * 1000);
const lastSun = (y, m) => { const t = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m, t.getUTCDate() - t.getUTCDay(), 1); };
const summer = ms => { const y = new Date(ms).getUTCFullYear(); return ms >= lastSun(y, 2) && ms < lastSun(y, 9); };
const zoneOf = (L, d) => { const u = trueMs(L) + d.skew, s = !!d.dst && summer(u); return { ms: u + d.tz.o * 60000 + (s ? 3600000 : 0), n: s ? d.dst : d.tz.n }; };
const hour = (t, ms) => `${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}${ms ? '.' + String(t.getUTCMilliseconds()).padStart(3, '0') : ''}`;
// « * » : heure sans autorité ; « . » : heure reçue un jour de NTP, mais plus synchronisée ; rien : heure sûre
const mark = d => d.sync != null ? '' : !d.auth ? '*' : d.ntp.length ? '.' : '';
function fmtClock(L, d) { const z = zoneOf(L, d), t = new Date(z.ms); return `${mark(d)}${hour(t, true)} ${z.n} ${DAY[t.getUTCDay()]} ${MON[t.getUTCMonth()]} ${t.getUTCDate()} ${t.getUTCFullYear()}`; }
const hostDate = L => { const t = new Date(trueMs(L) + 7200000); return `${DAY[t.getUTCDay()]} ${MON[t.getUTCMonth()]} ${t.getUTCDate()} ${hour(t)} CEST ${t.getUTCFullYear()}`; };
function emit(L, dn, line, dbg) {
  const d = L.D[dn]; if (!d || !d.log) return; if (L.lt !== L.t) { L.lt = L.t; L.sn = 0; } L.sn++;
  const t = new Date(zoneOf(L, d).ms + 12 + L.sn * 7), s = `${mark(d)}${MON[t.getUTCMonth()]} ${lpad(t.getUTCDate(), 2)} ${hour(t, true)}: ${line}`;
  if (!dbg) { d.log.push(s); if (d.log.length > 100) d.log.splice(0, d.log.length - 100); } if (!L.quiet && L.R[dn]) L.R[dn].out.push(s);
}
const ev = (L, k, o) => { L.ev.push(Object.assign({ k, t: L.t }, o)); if (L.ev.length > 260) L.ev.splice(0, L.ev.length - 260); };

/* plage horaire : { abs: { s, e } | null, per: [{ days, a, b, txt }] }, bornes en minutes ; une période peut courir d'un jour à
   l'autre (span). L'heure lue est celle de l'équipement, juste ou fausse. */
function trActive(L, d, name) {
  const r = d.tr[name]; if (!r || (!r.abs && !r.per.length)) return true; const ms = zoneOf(L, d).ms, t = new Date(ms), wd = t.getUTCDay(), m = t.getUTCHours() * 60 + t.getUTCMinutes();
  if (r.abs && ((r.abs.s != null && ms < r.abs.s) || (r.abs.e != null && ms > r.abs.e))) return false; if (!r.per.length) return true;
  return r.per.some(p => { if (p.to == null) return p.days.includes(wd) && m >= p.a && m <= p.b; const x = wd * 1440 + m, a = p.days[0] * 1440 + p.a, b = p.to * 1440 + p.b; return a <= b ? x >= a && x <= b : x >= a || x <= b; });
}

// ================================================================ création, sauvegarde, reprise
/* spec.net = { at: 'HH:MM', devs, hosts: { nom: { ip, gw, v6: 'adresse/64' | 'slaac' | 'dhcp', gw6, dns, svc: ['tcp/443'], ra, dhcp6, steal, mute, zone } },
   segs: [{ id, kind, ends: ['équipement:interface'], sw, vlan, port: { nom: port } }], cfg: { équipement: 'commandes IOS' }, adj: [{ pr, a, b, as }],
   routes: { équipement: [['réseau/l', 'saut suivant', 'interface', 'O' | 'B', métrique]] }, names: { nom: [IPv4, IPv6] }, clock: { équipement: écart en s },
   bg: [{ from, dst, pr, dp, s, n }] : trafic de fond, n paquets déjà passés, journal: [[équipement, texte, secondes écoulées]], extra, init } */
function createLab(spec) {
  const net = spec.net || {}, L = { D: {}, R: {}, ev: [], t: 0, off: 0, segs: [], adj: [], proutes: net.routes || {}, names: net.names || {}, bg: net.bg || [], quiet: true, boot: true, c: null, st: { nb: {}, at: {}, fhs: {} }, spec: { id: spec.id, view: spec.view } };
  if (net.at) { const [h, m] = net.at.split(':'); L.off = ((+h) * 60 + (+m) - 480) * 60000; } L.off += (net.day || 0) * 86400000; // net.day : jours après le mardi 30 mars
  for (const n of net.devs || []) L.D[n] = mkDev(n);
  for (const [n, h] of Object.entries(net.hosts || {})) {
    const a = h.ip ? cidr(h.ip) : {}, s = h.v6 && h.v6.includes('/') ? cidr(h.v6) : null;
    L.D[n] = Object.assign({ svc: [], role: HOSTS[n] }, clone(h), { kind: 'host', name: n, ip: a.a != null ? a.a : null, l: a.l || null, gw: h.gw ? ip2n(h.gw) : null, mac: h.mac || macOf(n), a6: s ? s.a : null, l6: s ? s.l : 64, gw6: h.gw6 ? p6(h.gw6) : null, dns: h.dns ? addr(h.dns) : null, steal: h.steal ? p6(h.steal) : null, down: false, seen: [] });
  }
  L.segs = (net.segs || []).map(s => ({ id: s.id, kind: s.kind || 'p2p', sw: s.sw || null, vlan: s.vlan || null, port: s.port || {}, ends: s.ends.map(e => { const [d, i] = e.split(':'); return { d, i: i || 'eth0' }; }) }));
  L.adj = (net.adj || []).map(g => { const [a, b] = [g.a, g.b].map(e => { const [d, i] = e.split(':'); return { d, i }; }); return Object.assign({}, g, { a, b }); });
  compute(L);
  for (const [n, cfg] of Object.entries(net.cfg || {})) loadCfg(L, n, cfg);
  for (const [n, x] of Object.entries(net.extra || {})) L.D[n].extra = x;
  for (const [n, s] of Object.entries(net.clock || {})) { L.D[n].skew = s * 1000; L.D[n].auth = false; }
  if (net.init) net.init(L);
  L.t = 600; compute(L); L.boot = false;
  for (const d of devsOf(L)) { d.log = []; d.saved = true; d.start = X.runCfg ? X.runCfg(L, d.name) : null; }
  (net.journal || []).forEach(([n, x, ago]) => { L.t = 600 - (ago || 0); emit(L, n, x); }); L.t = 599; bgRun(L, true); L.t = 600;
  for (const r of Object.values(L.R)) r.out.length = 0; L.quiet = false; L.ev = []; return L;
}
function loadCfg(L, n, cfg) {
  const S = X.iosSession(L, n); S.mode = 'conf';
  for (const line of cfg.split('\n')) { const t = line.trim(); if (!t || t === '!') continue; const r = X.iosExec(S, line); if (r.out && /^%|\^/m.test(r.out)) (L.bootErr = L.bootErr || []).push(n + ' : ' + t + ' => ' + r.out.trim()); }
}
// le trafic de fond fait monter les compteurs ; au départ, « n » paquets sont déjà passés
function bgRun(L, first) { const q = L.quiet; for (const b of L.bg) { L.quiet = true; flow(L, b.from, b.dst, { pr: b.pr, dp: b.dp, sp: b.sp, src: b.s ? addr(b.s) : null, n: first ? b.n || 40 : Math.max(1, Math.round((b.n || 40) / 60)), bg: true }); } L.quiet = q; }
function snapshot(L) { return JSON.stringify({ v: 1, D: L.D, ev: L.ev, t: L.t, st: L.st }); }
function restore(spec, snap) {
  const L = createLab(spec); let s = snap; if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } } if (!s || s.v !== 1 || !s.D) return L;
  L.D = s.D; L.ev = s.ev || []; L.t = s.t || 0; L.st = s.st; L.quiet = true; compute(L); for (const r of Object.values(L.R)) r.out.length = 0; L.quiet = false; return L;
}

// ================================================================ interfaces, segments, ports
const isDev = d => !!d && (d.kind === 'rt' || d.kind === 'sw'), devsOf = L => Object.values(L.D).filter(isDev);
const segOf = (L, dn, ifn) => L.segs.find(s => s.ends.some(e => e.d === dn && e.i === ifn)) || null;
// port du commutateur où aboutit une machine : coupé, il isole la machine
const portUp = (L, s, n) => { if (!s.sw || !s.port[n]) return true; const i = L.D[s.sw].ifs[s.port[n]]; return !i.shut && i.vlan === s.vlan; };
function ifUp(L, dn, ifn) {
  const d = L.D[dn], i = d.ifs[ifn]; if (!i || i.shut) return false; if (/^(Lo|Nu)/.test(ifn)) return true; if (i.l2) return L.segs.some(s => s.sw === dn && Object.values(s.port).includes(ifn));
  const s = segOf(L, dn, ifn); if (!s) return false; if (s.kind !== 'p2p') return portUp(L, s, dn); return s.ends.every(e => { const o = L.D[e.d]; return !isDev(o) || (o.ifs[e.i] && !o.ifs[e.i].shut); });
}
const ifState = (L, dn, ifn) => { const i = L.D[dn].ifs[ifn]; if (i.shut) return ['administratively down', 'down']; return ifUp(L, dn, ifn) ? ['up', 'up'] : ['down', 'down']; };

// ================================================================ routes, dans les deux familles
const PRC = { O: 'ospf', B: 'bgp' }, ADM = { O: 110, B: 20 };
function routesOf(L, d) {
  const o = [];
  for (const [n, i] of Object.entries(d.ifs)) {
    if (!L.c.up[d.name + '|' + n]) continue;
    if (i.ip != null) o.push({ code: 'C', p: netOf(i.ip, i.l), l: i.l, ifn: n, nh: null, ad: 0, me: 0 }, ...(i.l < 32 ? [{ code: 'L', p: i.ip, l: 32, ifn: n, nh: null, ad: 0, me: 0 }] : []));
    for (const x of i.v6) o.push({ code: 'C', p: net6(x.a, x.l), l: x.l, ifn: n, nh: null, ad: 0, me: 0 }, ...(x.l < 128 ? [{ code: 'L', p: x.a, l: 128, ifn: n, nh: null, ad: 0, me: 0 }] : []));
  }
  const con = o.filter(r => r.code === 'C');
  for (const r of d.routes) { if (r.ifn === 'Nu0') { o.push({ code: 'S', p: r.p, l: r.l, ifn: 'Nu0', nh: null, ad: r.ad, me: 0 }); continue; } if (r.ifn) { if (L.c.up[d.name + '|' + r.ifn]) o.push({ code: 'S', p: r.p, l: r.l, ifn: r.ifn, nh: r.nh, ad: r.ad, me: 0 }); continue; } const c = con.find(x => inNet(r.nh, x.p, x.l)); if (c) o.push({ code: 'S', p: r.p, l: r.l, ifn: c.ifn, nh: r.nh, ad: r.ad, me: 0 }); }
  for (const [p, nh, ifn, code = 'O', me = 2] of L.proutes[d.name] || []) { const c = cidr(p), pr = PRC[code] + (code === 'O' && isV6(c.a) ? 'v3' : ''); if (L.c.nb.some(n => n.d === d.name && n.i === ifn && n.pr === pr && n.up)) o.push({ code, p: c.a, l: c.l, ifn, nh: addr(nh), ad: ADM[code], me: code === 'B' ? 0 : me }); }
  const best = {}; for (const r of o) { const k = r.p + '/' + r.l + (r.code === 'L' ? 'L' : ''), b = best[k]; if (!b || r.ad < b[0].ad || (r.ad === b[0].ad && r.me < b[0].me)) best[k] = [r]; else if (r.ad === b[0].ad && r.me === b[0].me && r.code !== 'C') b.push(r); }
  return Object.values(best).flat();
}
// toutes les routes à égalité vers une adresse : la plus longue correspondance, puis les chemins de même coût
const lookupAll = (L, d, a) => { let b = []; for (const r of L.c.rt[d.name] || []) if (inNet(a, r.p, r.l)) { if (!b.length || r.l > b[0].l) b = [r]; else if (r.l === b[0].l) b.push(r); } return b; };
const lookup = (L, d, a) => lookupAll(L, d, a)[0] || null;

// ================================================================ listes d'accès, IPv4 et IPv6
/* entrée : { seq, act, pr, s, d, so, do, est, ic, log, tr } ou { seq, rem }. Adresse : 'any', [adresse, masque générique] en IPv4,
   [adresse, longueur] en IPv6. Port : ['eq' | 'neq' | 'gt' | 'lt', n] ou ['range', a, b]. */
const PORTN = { www: 80, domain: 53, ntp: 123, smtp: 25, telnet: 23, tacacs: 49, bgp: 179, ftp: 21, 'ftp-data': 20, tftp: 69, isakmp: 500, syslog: 514, snmp: 161, bootps: 67, bootpc: 68 };
const TCPN = ['www', 'domain', 'smtp', 'telnet', 'tacacs', 'bgp', 'ftp', 'ftp-data'], UDPN = ['domain', 'ntp', 'tftp', 'isakmp', 'syslog', 'snmp', 'bootps', 'bootpc'];
const portTxt = (pr, n) => (pr === 'tcp' ? TCPN : UDPN).find(k => PORTN[k] === n) || String(n);
const PRN = { icmp: 1, igmp: 2, tcp: 6, udp: 17, gre: 47, esp: 50, ahp: 51, eigrp: 88, ospf: 89 };
const IC4 = { echo: 8, 'echo-reply': 0, unreachable: 3, 'ttl-exceeded': 11, 'time-exceeded': 11, redirect: 5 };
const IC6 = { 'destination-unreachable': 1, 'packet-too-big': 2, 'time-exceeded': 3, 'parameter-problem': 4, 'echo-request': 128, 'echo-reply': 129, 'router-solicitation': 133, 'router-advertisement': 134, 'nd-ns': 135, 'nd-na': 136, redirect: 137 };
const opOk = (v, o) => !o || (o[0] === 'eq' ? v === o[1] : o[0] === 'neq' ? v !== o[1] : o[0] === 'gt' ? v > o[1] : o[0] === 'lt' ? v < o[1] : v >= o[1] && v <= o[2]);
const adOk = (ip, a) => a === 'any' || (isV6(a[0]) ? isV6(ip) && inNet(ip, a[0], a[1]) : !isV6(ip) && ((ip ^ a[0]) & ~a[1]) === 0);
function aceHit(L, d, e, p, std) {
  if (e.rem != null || (e.tr && !trActive(L, d, e.tr))) return false; if (std) return adOk(p.s, e.s);
  if (e.pr !== 'ip' && e.pr !== 'ipv6' && e.pr !== p.pr && String(PRN[p.pr]) !== String(e.pr)) return false;
  if (e.ic && (isV6(p.s) ? IC6 : IC4)[e.ic] !== p.ty) return false; if (e.est && !p.ack) return false;
  return adOk(p.s, e.s) && adOk(p.d, e.d) && opOk(+p.sp, e.so) && opOk(+p.dp, e.do);
}
// une liste IPv4 et une liste IPv6 ne peuvent pas porter le même nom : engine.js le refuse à la création
const aclOf = (d, name, p) => (isV6(p.s) ? d.acl6 : d.acl)[name], aceFor = (L, d, name, p) => { const a = aclOf(d, name, p); return a ? a.ent.find(e => aceHit(L, d, e, p, a.std)) || null : null; };
function aclLog(L, d, name, e, p, std, n) {
  const v = e.act === 'permit' ? 'permitted' : 'denied', s = txt(p.s), t = txt(p.d), six = isV6(p.s), c = `${n} packet${n > 1 ? 's' : ''}`, P = six ? '%IPV6_ACL-6-ACCESSLOG' : '%SEC-6-IPACCESSLOG', nm = six ? `${name}/${e.seq}` : name;
  emit(L, d.name, std ? `%SEC-6-IPACCESSLOGS: list ${name} ${v} ${s} ${c}` : p.pr === 'icmp' ? `${P}DP: list ${nm} ${v} icmp${six ? 'v6' : ''} ${s} -> ${t} (${p.ty}/0), ${c}` : p.pr === 'tcp' || p.pr === 'udp' ? `${P}P: list ${nm} ${v} ${p.pr} ${s}(${p.sp}) -> ${t}(${p.dp}), ${c}` : six ? `${P}NP: list ${nm} ${v} ${PRN[p.pr] || p.pr} ${s} -> ${t}, ${c}` : `${P}RP: list ${nm} ${v} ${p.pr} ${s} -> ${t}, ${c}`);
}
/* true (permit), false (deny explicite ou implicite), null (liste absente ou vide : elle ne filtre rien). En IPv6, deux permit
   implicites (nd-na et nd-ns) précèdent le deny implicite. n = nombre de paquets à compter. */
function aclEval(L, d, name, p, n) {
  const a = aclOf(d, name, p); if (!a || !a.ent.some(e => e.rem == null)) return null; const e = aceFor(L, d, name, p);
  if (!e) return isV6(p.s) && p.pr === 'icmp' && (p.ty === 135 || p.ty === 136); if (n) { e.hits = (e.hits || 0) + n; if (e.log) aclLog(L, d, name, e, p, a.std, n); } return e.act === 'permit';
}
const agOk = (L, d, name, p, n) => !name || aclEval(L, d, name, p, n) !== false;

// ================================================================ uRPF : la route vers la SOURCE
/* rend { ok, why, r } : why = 'noroute', 'default' (seule la route par défaut convient), 'iface' (mauvaise interface), 'null0'. Le paquet
   refusé est ensuite soumis à la liste d'exception : permit le laisse passer et compte un « suppressed drop ». */
function rpfCheck(L, d, ifn, p) {
  const i = d.ifs[ifn], q = isV6(p.s) ? i.rpf6 : i.rpf4; if (!q || isMc(p.d) || isLL(p.s) || p.s === 0) return { ok: true, off: true }; const R = lookupAll(L, d, p.s); let why = null;
  if (!R.length) why = 'noroute'; else if (R[0].l === 0 && !q.def) why = 'default'; else if (R.every(r => r.ifn === 'Nu0')) why = 'null0'; else if (q.mode === 'rx' && !R.some(r => r.ifn === ifn)) why = 'iface';
  if (!why) return { ok: true, r: R[0] }; const sup = !!q.acl && aclEval(L, d, q.acl, p) === true; return { ok: sup, sup, why, r: R[0] || null };
}
function rpfOk(L, d, ifn, p, n) {
  const v = rpfCheck(L, d, ifn, p); if (v.off || (v.ok && !v.sup)) return true; const i = d.ifs[ifn], q = isV6(p.s) ? i.rpf6 : i.rpf4;
  if (n) { if (q.acl) aclEval(L, d, q.acl, p, n); (isV6(p.s) ? i.rc6 : i.rc4)[v.sup ? 1 : 0] += n; if (d.dbg.rpf) emit(L, d.name, `CEF-Drop${v.sup ? '-Suppress' : ''}: Packet from ${txt(p.s)} via ${longIf(ifn)} -- unicast rpf check`, true); } return v.ok;
}

// ================================================================ First Hop Security : politiques d'un port
const DEF = { dt: () => ({ lvl: 'guard', trust: false, role: 'node', lim: null, trk: null }), rag: () => ({ role: 'host', trust: false, pl: null, pref: null }), dhg: () => ({ role: 'client', trust: false, pl: null }), sg: () => ({ trust: false, ll: false, noauto: false }) };
// une politique posée sur le port l'emporte sur celle du VLAN
function polOf(L, s, n, f) { if (!s.sw || !s.port[n]) return null; const w = L.D[s.sw], i = w.ifs[s.port[n]], nm = i[f] || (w.vc[s.vlan] || {})[f]; return nm ? nm === 'default' ? DEF[f]() : w[f + 'p'][nm] || null : null; }
const plOk = (w, name, p, l) => { const e = (w.pl6[name] || []).find(x => inNet(p, x.p, x.l) && (x.ge || x.le ? l >= (x.ge || x.l) && l <= (x.le || 128) : l === x.l)); return !!e && e.act === 'permit'; };
const PRF = { low: 0, medium: 1, high: 2 };
// une annonce de routeur entre-t-elle par ce port ?
function raOk(L, s, ra) {
  const g = polOf(L, s, ra.from, 'rag'), t = polOf(L, s, ra.from, 'dt');
  if (g) { if (g.trust) return true; if (g.role === 'host') return 'rag'; const w = L.D[s.sw]; if (g.pl && !ra.pfx.every(p => plOk(w, g.pl, p, 64))) return 'rag'; if (g.pref && PRF[ra.pref] > PRF[g.pref]) return 'rag'; return true; } return t && t.lvl === 'guard' && !t.trust ? 'dt' : true;
}
function dhOk(L, s, from) { const g = polOf(L, s, from, 'dhg'), t = polOf(L, s, from, 'dt'); if (g) return g.trust || g.role === 'server' || 'dhg'; return t && t.lvl === 'guard' && !t.trust ? 'dt' : true; }
// source guard : l'adresse source doit figurer dans la table de liaisons, sur ce port
function sgOk(L, s, from, p) {
  const g = polOf(L, s, from, 'sg'); if (!g || !isV6(p.s) || g.trust || isMc(p.d)) return true; if (g.ll && isLL(p.s)) return true;
  const b = (L.c.bind[s.sw] || []).find(x => x.a === p.s && x.vlan === s.vlan && x.ifn === s.port[from]); return !!b && !(g.noauto && b.o === 'ND' && !isLL(b.a));
}

// ================================================================ adresses IPv6 des machines : RA, DHCPv6, vol d'adresse
function rasOn(L, s) {
  const o = [];
  for (const e of s.ends) {
    const d = L.D[e.d]; if (isDev(d)) { const i = d.ifs[e.i]; if (d.kind === 'rt' && d.r6 && i.v6.length && !i.raoff && L.c.up[e.d + '|' + e.i]) o.push({ from: e.d, ll: ifLL(d, e.i), pfx: i.v6.map(x => net6(x.a, x.l)), pref: 'medium' }); }
    else if (d.ra && !d.down && portUp(L, s, e.d)) o.push({ from: e.d, ll: llOf(d.mac), pfx: [p6(d.ra.pfx)], pref: d.ra.pref || 'medium', rogue: true });
  }
  return o;
}
const hostSeg = (L, n) => segOf(L, n, 'eth0');
function hosts6(L) {
  const H = L.c.h6 = {}, all = Object.values(L.D).filter(d => d.kind === 'host' && d.v6);
  for (const h of all) H[h.name] = { ll: llOf(h.mac), a: h.a6 ? [h.a6] : [], gw: h.gw6 ? [{ ip: h.gw6, pref: 'medium', from: null }] : [], dns: h.dns, dh: null };
  for (const h of all) {
    if (h.a6) continue; const s = hostSeg(L, h.name), z = H[h.name]; if (!s || !portUp(L, s, h.name)) continue; const ras = rasOn(L, s).filter(r => r.from !== h.name && raOk(L, s, r) === true);
    z.gw = ras.map(r => ({ ip: r.ll, pref: r.pref, from: r.from })).sort((a, b) => PRF[b.pref] - PRF[a.pref]); if (h.v6 === 'slaac') z.a = ras.flatMap(r => r.pfx).map(p => p.slice(0, 16) + (h.iid ? p6('::' + h.iid).slice(16) : eui(h.mac)));
  }
  for (const h of all) if (h.v6 === 'dhcp') H[h.name].dh = dhcp6(L, h);
  for (const h of all) { const z = H[h.name]; if (z.dh) { z.a = [z.dh.a]; z.dns = z.dh.dns; } }
}
// le client diffuse un SOLICIT vers ff02::1:2 ; il garde la première réponse, et un pirate voisin est toujours le plus rapide
function dhcp6(L, h) {
  const s = hostSeg(L, h.name); if (!s || !portUp(L, s, h.name)) return null; const all = p6('ff02::1:2'), q = { pr: 'udp', s: llOf(h.mac), d: all, sp: 546, dp: 547 };
  for (const e of s.ends) { const o = L.D[e.d]; if (!isDev(o) && o.dhcp6 && !o.down && portUp(L, s, e.d) && dhOk(L, s, e.d) === true) return { a: net6(p6(o.dhcp6.pfx), 64).slice(0, 16) + eui(h.mac), dns: p6(o.dhcp6.dns), from: e.d }; }
  for (const e of s.ends) { const o = L.D[e.d]; if (!isDev(o) || !o.ifs[e.i].rly6 || !L.c.up[e.d + '|' + e.i] || !agOk(L, o, o.ifs[e.i].in6, q)) continue; const srv = Object.values(L.D).find(z => z.kind === 'host' && z.a6 === o.ifs[e.i].rly6); if (srv && srv.pool && dhOk(L, s, e.d) === true && flow(L, e.d, srv.a6, { pr: 'udp', dp: 547, sp: 547, n: 0 }).ok) return { a: p6(srv.pool[h.name] || '2001:db8:a0:ffff::1'), dns: p6(srv.pool.dns), from: srv.name }; }
  return null;
}

// ================================================================ table de liaisons (SISF, « device-tracking »)
/* chaque commutateur retient, par VLAN : adresse, MAC, port, origine, niveau de préférence. Ordre d'autorité : liaison statique, port de
   confiance, puis premier arrivé. Un voleur est refusé si SON port est inspecté (inspect ou guard) et si la liaison existe déjà. */
function bindings(L) {
  const B = L.c.bind = {}, T = L.c.steal = {}, E = L.c.fe = [];
  for (const w of devsOf(L)) {
    if (w.kind !== 'sw') continue; const t = B[w.name] = [];
    for (const [n, i] of Object.entries(w.ifs)) if (n.startsWith('Vl') && L.c.up[w.name + '|' + n]) { const v = +n.slice(2), base = { o: 'L', mac: ifMac(w, n), ifn: n, vlan: v, pl: '0100', st: 'REACHABLE' }; if (i.ip != null) t.push(Object.assign({ a: i.ip }, base)); for (const x of i.v6) t.push(Object.assign({ a: x.a }, base)); if (has6(i)) t.push(Object.assign({ a: ifLL(w, n) }, base)); }
    for (const b of w.sbind) t.push(Object.assign({ o: 'S', pl: '0100', st: 'REACHABLE' }, b));
  }
  for (const s of L.segs) {
    if (!s.sw) continue; const t = B[s.sw], EN = s.ends.filter(e => s.port[e.d] && portUp(L, s, e.d)).map(e => ({ e, p: polOf(L, s, e.d, 'dt') })), rank = x => x.p && x.p.trust ? 0 : 1; EN.sort((a, b) => rank(a) - rank(b));
    for (const { e, p } of EN) {
      if (!p || (p.role === 'switch' && p.trust)) continue; const d = L.D[e.d], port = s.port[e.d]; if (d.mute || d.down) continue; const h = L.c.h6[e.d], dev = isDev(d), i = dev && d.ifs[e.i], mac = dev ? ifMac(d, e.i) : d.mac, l = [];
      if (dev) { if (has6(i)) l.push(['ND', ifLL(d, e.i)], ...i.v6.map(x => ['ND', x.a])); if (i.ip != null) l.push(['ARP', i.ip]); } else { if (h) l.push(['ND', h.ll], ...h.a.map(a => [h.dh ? 'DH6' : 'ND', a])); if (d.ip != null) l.push(['ARP', d.ip]); }
      let k = 0; for (const [o, a] of l) { if (t.some(x => x.a === a && x.vlan === s.vlan)) continue; if (p.lim != null && k >= p.lim) { E.push({ sw: s.sw, port, f: 'lim', vlan: s.vlan, mac, a, pr: 'NDP::NS', n: e.d }); continue; } k++; t.push({ o, a, mac, ifn: port, vlan: s.vlan, pl: '00' + (o === 'DH6' ? 2 : p.trust ? 1 : 0) + (o === 'DH6' ? (p.trust ? '0' : '4') : p.trust ? '1' : '5'), st: 'REACHABLE' }); }
    }
    // une machine qui revendique l'adresse d'une autre
    for (const { e, p } of EN) {
      const d = L.D[e.d], a = d.steal; if (!a || d.down) continue; const b = t.find(x => x.a === a && x.vlan === s.vlan), port = s.port[e.d], own = b && b.ifn !== port;
      if (p && p.lvl !== 'glean' && !p.trust && own) E.push({ sw: s.sw, port, f: 'theft', vlan: s.vlan, mac: d.mac, a, pr: 'NDP::NA', n: e.d, b }); else { T[a] = e.d; if (p && b && b.o !== 'S') Object.assign(b, { mac: d.mac, ifn: port }); else if (p && !b) t.push({ o: 'ND', a, mac: d.mac, ifn: port, vlan: s.vlan, pl: '0005', st: 'REACHABLE' }); }
    }
    for (const r of rasOn(L, s)) { const v = raOk(L, s, r); if (v !== true) E.push({ sw: s.sw, port: s.port[r.from], f: v, vlan: s.vlan, mac: isDev(L.D[r.from]) ? ifMac(L.D[r.from], s.ends.find(e => e.d === r.from).i) : L.D[r.from].mac, a: r.ll, pr: 'NDP::RA', n: r.from }); }
    for (const e of s.ends) { const o = L.D[e.d]; if (!isDev(o) && o.dhcp6 && !o.down && portUp(L, s, e.d)) { const v = dhOk(L, s, e.d); if (v !== true) E.push({ sw: s.sw, port: s.port[e.d], f: v, vlan: s.vlan, mac: o.mac, a: llOf(o.mac), pr: 'DHCPv6::ADV', n: e.d }); } }
  }
  // journal et compteurs : un message refusé revient toutes les dix secondes tant que son émetteur insiste
  const now = new Set(); for (const x of E) { const k = [x.sw, x.port, x.f, x.pr, x.a].join('|'); now.add(k); let q = L.st.fhs[k]; if (!q) q = L.st.fhs[k] = Object.assign({ n: L.boot ? 212 : 0, on: null }, { x: Object.assign({}, x, { b: undefined }) }); if (q.on == null) { q.on = L.t; if (!L.boot) fhsLog(L, x); } }
  for (const [k, q] of Object.entries(L.st.fhs)) if (q.on != null && !now.has(k)) { q.n += 1 + Math.floor((L.t - q.on) / 10); q.on = null; }
}
const fhsCount = (L, q) => q.n + (q.on != null ? 1 + Math.floor((L.t - q.on) / 10) : 0);
function fhsLog(L, x) {
  const w = L.D[x.sw]; if (x.f === 'theft') { if (w.dtlog.theft) emit(L, x.sw, `%SISF-4-IP_THEFT: IP Theft IP=${txt(x.a)} VLAN=${x.vlan} MAC=${x.b.mac} IF=${x.b.ifn} New MAC=${x.mac} New I/F=${x.port}`); return; }
  if (w.dtlog.drop) emit(L, x.sw, `%SISF-4-PAK_DROP: Message dropped A=${txt(x.a)} G=- V=${x.vlan} I=${x.port} P=${x.pr} Reason=${x.f === 'lim' ? 'Address Family limit per mac reached' : 'Packet not authorized on port'}`);
}

// ================================================================ calcul de l'état dérivé
function compute(L) {
  L.c = { up: {}, rt: {}, nb: [], h6: {}, bind: {}, steal: {}, fe: [] };
  for (const d of devsOf(L)) for (const n of Object.keys(d.ifs)) L.c.up[d.name + '|' + n] = ifUp(L, d.name, n);
  for (const g of L.adj) {
    const E = [[g.a, g.b], [g.b, g.a]], six = g.pr === 'ospfv3', A = x => { const d = L.D[x.d], i = d.ifs[x.i]; return six ? has6(i) ? ifLL(d, x.i) : null : i.ip; };
    const pass = init => E.every(([x, y]) => { if (!L.c.up[x.d + '|' + x.i] || !L.c.up[y.d + '|' + y.i] || A(x) == null || A(y) == null) return false; const d = L.D[x.d], i = d.ifs[x.i], bgp = g.pr === 'bgp'; return agOk(L, d, six ? i.in6 : i.in4, bgp ? { pr: 'tcp', s: A(y), d: A(x), sp: init === x.d ? 179 : 41000, dp: init === x.d ? 41000 : 179, ack: true } : { pr: 'ospf', s: A(y), d: addr(six ? 'ff02::5' : '224.0.0.5'), sp: 0, dp: 0 }); });
    const ok = pass(g.a.d) || (g.pr === 'bgp' && pass(g.b.d));
    for (const [x, y] of E) {
      const o = L.D[y.d], rid = o.ifs.Lo0 && o.ifs.Lo0.ip != null ? o.ifs.Lo0.ip : o.ifs[y.i].ip, key = g.pr + '|' + x.d + '|' + x.i, was = L.st.nb[key];
      L.c.nb.push({ d: x.d, i: x.i, nb: y.d, pr: g.pr, rid, ip: A(y), as: g.as ? g.as[y === g.b ? 1 : 0] : null, my: g.as ? g.as[y === g.b ? 0 : 1] : null, up: ok }); if (!L.boot && was != null && was !== ok) { nbLog(L, x, g, rid, A(y), ok); L.st.at[key] = L.t; } L.st.nb[key] = ok;
    }
  }
  for (const d of devsOf(L)) L.c.rt[d.name] = routesOf(L, d); hosts6(L); bindings(L); clocks(L);
}
function nbLog(L, x, g, rid, ip, up) {
  if (g.pr === 'bgp') { if (!up) emit(L, x.d, `%BGP-3-NOTIFICATION: sent to neighbor ${n2ip(ip)} 4/0 (hold time expired) 0 bytes`); emit(L, x.d, `%BGP-5-ADJCHANGE: neighbor ${n2ip(ip)} ${up ? 'Up' : 'Down BGP Notification sent'}`); return; }
  emit(L, x.d, `${g.pr === 'ospf' ? '%OSPF' : '%OSPFv3'}-5-ADJCHG: Process 1, ${g.pr === 'ospf' ? '' : 'IPv6, '}Nbr ${n2ip(rid)} on ${longIf(x.i)} from ${up ? 'LOADING to FULL, Loading Done' : 'FULL to DOWN, Neighbor Down: Dead timer expired'}`);
}
// NTP : la demande part du port 123, la réponse revient DU port 123. Synchronisé, l'équipement oublie son erreur
function clocks(L) {
  for (const d of devsOf(L)) {
    const was = d.sync, s = d.ntp.find(a => flow(L, d.name, a, { pr: 'udp', dp: 123, sp: 123, n: 0 }).ok); d.sync = s != null ? s : null;
    if (d.sync != null) { if (!L.boot && was == null) { if (d.skew) emit(L, d.name, `%SYS-6-CLOCKUPDATE: System clock has been updated from ${fmtClock(L, Object.assign({}, d, { sync: null })).replace(/^[*.]/, '')} to ${fmtClock(L, Object.assign({}, d, { skew: 0 }))}, configured from NTP by ${txt(s)}.`); d.skew = 0; emit(L, d.name, `%NTP-5-PEERSYNC: NTP synced to peer ${txt(s)}`); } d.skew = 0; d.auth = true; } else if (was != null && !L.boot) emit(L, d.name, '%NTP-4-UNSYNC: NTP sync is lost');
  }
}
function tick(L, ms) { const t0 = L.t; L.t += Math.min(5000, ms || 1000) / 1000; if (Math.floor(L.t / 15) !== Math.floor(t0 / 15)) { bgRun(L); compute(L); return true; } return false; }

// ================================================================ acheminement paquet par paquet
function owners(L, s, a, not) {
  if (L.c.steal[a] && s.ends.some(e => e.d === L.c.steal[a]) && L.c.steal[a] !== not) return [{ d: L.c.steal[a], i: 'eth0' }];
  return s.ends.filter(e => { const o = L.D[e.d]; if (e.d === not || !portUp(L, s, e.d)) return false; if (!isDev(o)) return isV6(a) ? !!L.c.h6[e.d] && (L.c.h6[e.d].a.includes(a) || L.c.h6[e.d].ll === a) : o.ip === a; const i = o.ifs[e.i]; return L.c.up[e.d + '|' + e.i] && (isV6(a) ? i.v6.some(x => x.a === a) || (has6(i) && ifLL(o, e.i) === a) : i.ip === a); });
}
/* une étape sur un segment : source guard du port, puis, en IPv6, la découverte de voisins. NS chez la cible, NA chez l'émetteur : les
   listes en entrée des deux côtés peuvent les refuser. */
function hop(L, s, at, ifn, nh, p, n) {
  if (!s || !portUp(L, s, at)) return { why: 'nolink' }; const D = L.D[at], o = owners(L, s, nh, at)[0]; if (!o) return { why: 'noarp' };
  if (isV6(nh)) {
    const T = L.D[o.d], me = isDev(D) ? ifLL(D, ifn) : isLL(nh) ? L.c.h6[at].ll : L.c.h6[at].a.includes(p.s) ? p.s : L.c.h6[at].ll, dbg = (d, x) => { if (n && d.dbg && d.dbg.nd) emit(L, d.name, 'ICMPv6-ND: ' + x, true); };
    dbg(D, `Sending NS for ${f6(nh)} on ${longIf(ifn || '')}`); if (isDev(T) && !agOk(L, T, T.ifs[o.i].in6, { pr: 'icmp', s: me, d: nh, ty: 135 }, n)) return { why: 'nd', nd: 'NS', by: o.d }; dbg(T, `Received NS for ${f6(nh)} on ${longIf(o.i)} from ${f6(me)}`);
    if (isDev(D) && !agOk(L, D, D.ifs[ifn].in6, { pr: 'icmp', s: nh, d: me, ty: 136 }, n)) { dbg(D, `INCMP deleted: ${f6(nh)}`); return { why: 'nd', nd: 'NA', by: at }; } dbg(D, `Received NA for ${f6(nh)} on ${longIf(ifn || '')} from ${f6(nh)}`);
  }
  if (!sgOk(L, s, at, p)) return { why: 'sg', port: s.port[at], sw: s.sw }; return { o };
}
function walk(L, from, p, n) {
  let at = from, inIf = null; const hops = [], six = isV6(p.d), fail = (why, x) => Object.assign({ ok: false, at, why, hops, inIf }, x);
  for (let k = 0; k < 16; k++) {
    const node = L.D[at]; let r;
    if (node.kind === 'host') {
      if (k) { const h = L.c.h6[at], mine = six ? h && (h.a.includes(p.d) || h.ll === p.d) || L.c.steal[p.d] === at : node.ip === p.d; return mine ? { ok: true, at, hops: hops.concat({ n: at, ip: p.d }), thief: L.c.steal[p.d] === at } : fail('trou'); }
      const h = L.c.h6[at], on = six ? isLL(p.d) || (h && h.a.some(a => inNet(p.d, a, 64))) : node.l != null && inNet(p.d, node.ip, node.l), nh = on ? p.d : six ? h && h.gw[0] && h.gw[0].ip : node.gw; if (nh == null) return fail('nogw');
      r = hop(L, hostSeg(L, at), at, null, nh, p, n); if (r.why) return fail(r.why, Object.assign({ self: true }, r)); at = r.o.d; inIf = r.o.i; continue;
    }
    const i = inIf && node.ifs[inIf], by = i ? six ? (i.v6[0] ? i.v6[0].a : ifLL(node, inIf)) : i.ip : null;
    if (i) {
      const ag = six ? i.in6 : i.in4, unr = six ? i.unr6 : i.unr; if (!agOk(L, node, ag, p, n)) return fail('acl', { acl: ag, dir: 'in', by, unr }); if (!rpfOk(L, node, inIf, p, n)) return fail('urpf', { by, ver: rpfCheck(L, node, inIf, p) }); hops.push({ n: at, ip: by });
    }
    if (Object.entries(node.ifs).some(([z, x]) => L.c.up[at + '|' + z] && (six ? x.v6.some(y => y.a === p.d) || (has6(x) && isLL(p.d) && ifLL(node, z) === p.d) : x.ip === p.d))) return { ok: true, at, hops, local: true, inIf };
    if (six && i && !node.r6) return fail('noroute', { by, unr: false }); const rt = isLL(p.d) ? p.oif ? { ifn: p.oif, nh: null } : null : lookup(L, node, p.d); if (!rt) return fail('noroute', { by, unr: true }); if (rt.ifn === 'Nu0') return fail('null', { by, unr: true }); const o = node.ifs[rt.ifn];
    if (six && p.big && i && o.mtu6 < 1500) { const b = walk(L, at, { pr: 'icmp', s: by, d: p.s, ty: 2 }, n); if (!b.ok) return fail('mtu', { by, ptb: b }); }
    // une liste en sortie ne filtre pas les paquets créés par le routeur lui-même
    const ag = six ? o.out6 : o.out4; if (i && !agOk(L, node, ag, p, n)) return fail('acl', { acl: ag, dir: 'out', by, unr: six ? i.unr6 : i.unr });
    r = hop(L, segOf(L, at, rt.ifn), at, rt.ifn, rt.nh != null ? rt.nh : p.d, p, n); if (r.why) return fail(r.why, Object.assign({ by, unr: true, out: rt.ifn }, r, { by })); at = r.o.d; inIf = r.o.i;
  }
  return fail('ttl');
}
function srcOf(L, dn, dst, ifn) {
  const d = L.D[dn], six = isV6(dst); if (d.kind === 'host') { if (!six) return d.ip; const h = L.c.h6[dn]; if (!h) return null; return isLL(dst) ? h.ll : h.a.find(a => h.gw[0] && h.gw[0].from && L.D[h.gw[0].from].ra ? inNet(a, p6(L.D[h.gw[0].from].ra.pfx), 64) : true) || h.a[0] || null; }
  const r = ifn ? { ifn } : lookup(L, d, dst); if (!r || !d.ifs[r.ifn] || !L.c.up[dn + '|' + r.ifn]) return null; const i = d.ifs[r.ifn]; return six ? i.v6[0] && !isLL(dst) ? i.v6[0].a : has6(i) ? ifLL(d, r.ifn) : null : i.ip;
}
/* aller puis retour. o = { pr, dp, sp, src, n : paquets à compter (0 = essai à blanc), big : la réponse porte de gros paquets } */
function flow(L, from, dst, o = {}) {
  dst = typeof dst === 'string' && !/^[0-9a-f]{32}$/.test(dst) ? addr(dst) : dst; const pr = o.pr || 'icmp', n = o.n == null ? 1 : o.n, six = isV6(dst), src = o.src != null ? o.src : srcOf(L, from, dst); if (src == null) return { ok: false, why: six && L.D[from].kind === 'host' ? 'noaddr' : 'noroute', hops: [], way: 'aller' };
  const sp = o.sp || 49152 + hash(from + txt(dst) + (o.dp || '')) % 9000, p = { pr, s: src, d: dst, sp: pr === 'icmp' ? 0 : sp, dp: pr === 'icmp' ? 0 : o.dp, ty: six ? 128 : 8, ack: false, oif: o.oif }, a = walk(L, from, p, n); if (!a.ok) return Object.assign(a, { way: 'aller', src }); const T = L.D[a.at];
  if (n && T.kind === 'host' && pr !== 'icmp') { T.seen.push({ s: txt(src).toLowerCase(), d: lin(dst), pr, sp, dp: o.dp, n }); if (T.seen.length > 20) T.seen.shift(); }
  if (a.thief) return Object.assign(a, { ok: false, why: 'vol', way: 'aller', src }); if (pr !== 'icmp' && !service(L, a.at, pr, o.dp)) return Object.assign(a, { ok: false, why: 'closed', way: 'aller', src }); const q = { pr, s: dst, d: src, sp: p.dp, dp: p.sp, ty: six ? 129 : 0, ack: pr === 'tcp', oif: a.inIf }, b = walk(L, a.at, q, n);
  if (!b.ok) return Object.assign({}, b, { ok: false, way: 'retour', unr: false, hops: a.hops, at: a.at, stop: b.at, src }); if (b.at !== from) return { ok: false, way: 'retour', why: 'usurpe', hops: a.hops, at: a.at, src };
  if (o.big && six) { const g = walk(L, a.at, Object.assign({}, q, { big: true }), 0); if (!g.ok) return { ok: true, data: false, why: g.why, ptb: g.ptb, hops: a.hops, at: a.at, src }; } return { ok: true, data: true, hops: a.hops, at: a.at, back: b.hops, local: !!a.local, src };
}
const service = (L, at, pr, dp) => { const d = L.D[at]; if (d.kind === 'host') return !d.down && d.svc.includes(pr + '/' + dp); return (pr === 'tcp' && dp === 22) || (pr === 'udp' && dp === 161); };
// résolution d'un nom : sans serveur DNS déclaré, la machine lit son fichier hosts ; sinon le serveur DNS de la machine doit répondre ; un faux serveur rend une fausse zone
function resolve(L, from, name) {
  const h = L.D[from], z = L.c.h6[from], dns = z && z.dns != null ? z.dns : h.dns; if (dns == null) { const e = L.names[name]; return e ? { a4: e[0] ? ip2n(e[0]) : null, a6: e[1] ? p6(e[1]) : null, dns: null } : { why: 'nx', dns: null }; } const r = flow(L, from, dns, { pr: 'udp', dp: 53 }); if (!r.ok) return { why: 'timeout', dns, r }; const S = L.D[r.at], e = (S.zone || L.names)[name];
  return e ? { a4: e[0] ? ip2n(e[0]) : null, a6: e[1] ? p6(e[1]) : null, dns, by: r.at } : { why: 'nx', dns };
}

// ================================================================ lecture seule pour les objectifs, exports
const api = {
  D: (L, n) => L.D[n], addr, txt,
  // essais sans effet de bord sur les compteurs, les journaux ni l'horloge
  try: (L, f) => { const K = ['D', 'c', 'quiet', 'R', 'ev', 'st', 'lt', 'sn', 't', 'off'], k = K.map(x => L[x]); L.D = clone(L.D); L.st = clone(L.st); L.quiet = true; L.R = {}; L.ev = L.ev.slice(); try { compute(L); return f(L); } finally { K.forEach((x, i) => { L[x] = k[i]; }); } },
  what: (L, m, f) => api.try(L, M => { m(M); compute(M); return f(M); }),
  // le même réseau, à une autre heure vraie de Paris : when(L, '21:00', f, jours en plus)
  when: (L, hm, f, days = 0) => api.try(L, M => { const [h, m] = hm.split(':'); M.off = ((+h) * 60 + (+m) - 480) * 60000 + days * 86400000; M.t = 600; compute(M); return f(M); }),
  flow: (L, from, dst, pr, dp, o = {}) => api.try(L, M => flow(M, from, dst, Object.assign({ pr: pr || 'icmp', dp, n: 0 }, o, { src: o.src ? addr(o.src) : null }))),
  ok: (L, from, dst, pr, dp, o) => { const r = api.flow(L, from, dst, pr, dp, o); return r.ok && r.data !== false; },
  // un paquet à source usurpée arrive-t-il à destination ? on regarde l'aller seul
  spoof: (L, from, src, dst, pr = 'tcp', dp = 443) => api.try(L, M => walk(M, from, { pr, s: addr(src), d: addr(dst), sp: 50000, dp, ty: 8, ack: false }, 0)),
  nb: (L, dev, pr) => L.c.nb.filter(n => n.d === dev && n.up && (!pr || n.pr === pr)).length,
  acl: (L, dev, name, p) => aclEval(L, L.D[dev], name, Object.assign({ pr: 'tcp', sp: 50000, dp: 0, ty: 8 }, p, { s: addr(p.s), d: addr(p.d) })),
  bind: (L, sw, a) => (L.c.bind[sw] || []).find(b => b.a === addr(a)) || null, h6: (L, n) => L.c.h6[n], resolve: (L, from, n) => api.try(L, M => resolve(M, from, n)),
  ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))), saved: (L, ...n) => n.every(x => L.D[x].saved), quiet: (L, ...n) => n.every(x => !Object.values(L.D[x].dbg).some(Boolean)),
};
const mgmt = d => { const i = d.ifs.Lo0 && d.ifs.Lo0.ip != null ? d.ifs.Lo0 : d.ifs.Vl99 || Object.values(d.ifs).find(x => x.ip != null); return i && i.ip != null ? i.ip : null; };
Object.assign(X, { HW, HOSTS, createLab, snapshot, restore, tick, compute, api, emit, ev, flow, walk, lookup, lookupAll, segOf, hostSeg, owners, hop, aclEval, aceFor, agOk, rpfCheck, ifState, mkIf, devsOf, isDev, mgmt, macOf, ifMac, ifLL, has6, portUp, polOf, DEF, resolve, srcOf, fhsCount, trActive, rasOn, raOk,
  PORTN, PRN, IC4, IC6, portTxt, fmtClock, hostDate, zoneOf, trueMs, DAY, DAYL, MON, MONL, ip2n, n2ip, p6, f6, l6, net6, isV6, isLL, isMc, addr, txt, lin, netOf, inNet, maskOf, lenOf, isMask, cidr, normIf, longIf, ifSort, hms, pad, lpad, two, clone, hash, llOf });
})(typeof window !== 'undefined' ? window : globalThis);

// ======================================================================================================================
// Sorties « show » et configuration en texte : cette partie ne fait que lire l'état.
// ======================================================================================================================
(function (G) {
'use strict';
const X = G.EFL, { n2ip, f6, txt, isV6, isLL, maskOf, netOf, inNet, longIf, ifSort, ifState, pad, lpad, two, hash, hms, portTxt, ifLL, has6 } = X;
const show = X.show = {};
const up = s => s.charAt(0).toUpperCase() + s.slice(1), age = L => hms(L.t + 7200);

// ================================================================ interfaces
show.ipBrief = (L, d) => ['Interface              IP-Address      OK? Method Status                Protocol'].concat(Object.keys(d.ifs).sort(ifSort).map(n => { const i = d.ifs[n], s = ifState(L, d.name, n); return `${pad(longIf(n).length > 22 ? n : longIf(n), 23)}${pad(i.ip != null ? n2ip(i.ip) : 'unassigned', 16)}YES ${pad(i.ip != null ? 'NVRAM' : 'unset', 7)}${pad(s[0], 22)}${s[1]}`; })).join('\n');
show.v6Brief = (L, d) => Object.keys(d.ifs).sort(ifSort).filter(n => !d.ifs[n].l2).map(n => { const i = d.ifs[n], s = ifState(L, d.name, n); return [`${pad(longIf(n), 23)}[${s[0]}/${s[1]}]`, ...(has6(i) ? [ifLL(d, n), ...i.v6.map(x => x.a)].map(a => '    ' + f6(a)) : ['    unassigned'])].join('\n'); }).join('\n');
const rpf4 = i => i.rpf4 ? [`  IP verify source reachable-via ${i.rpf4.mode.toUpperCase()}${i.rpf4.def ? ', allow default' : ''}${i.rpf4.acl ? ', ACL ' + i.rpf4.acl : ''}`, `   ${i.rc4[0]} verification drops`, `   ${i.rc4[1]} suppressed verification drops`, '   0 verification drop-rate'] : [];
const rpf6 = i => i.rpf6 ? [`  IPv6 verify source reachable-via ${i.rpf6.mode}${i.rpf6.def ? ', allow default' : ''}${i.rpf6.acl ? ', ACL ' + i.rpf6.acl : ''}`, `   0 verification drop(s) (process), ${i.rc6[0]} (CEF)`, `   0 suppressed verification drop(s) (process), ${i.rc6[1]} (CEF)`] : [];
show.ipInt = (L, d, n) => {
  const i = d.ifs[n], s = ifState(L, d.name, n), h = `${longIf(n)} is ${s[0]}, line protocol is ${s[1]}`; if (i.ip == null) return h + '\n  Internet protocol processing disabled';
  return [h, `  Internet address is ${n2ip(i.ip)}/${i.l}`, '  Broadcast address is 255.255.255.255', '  Address determined by non-volatile memory', '  MTU is 1500 bytes', '  Helper address is not set', '  Directed broadcast forwarding is disabled', '  Outgoing Common access list is not set ', `  Outgoing access list is ${i.out4 || 'not set'}`, '  Inbound Common access list is not set ', `  Inbound  access list is ${i.in4 || 'not set'}`, '  Proxy ARP is enabled', '  Local Proxy ARP is disabled', '  Security level is default', '  Split horizon is enabled', '  ICMP redirects are always sent', `  ICMP unreachables are ${i.unr ? 'always' : 'never'} sent`, '  ICMP mask replies are never sent', '  IP CEF switching is enabled', `  Input features: ${[i.in4 && 'Access List', i.rpf4 && 'uRPF', 'MCI Check'].filter(Boolean).join(', ')}`, ...rpf4(i)].join('\n');
};
show.v6Int = (L, d, n) => {
  const i = d.ifs[n], s = ifState(L, d.name, n), h = `${longIf(n)} is ${s[0]}, line protocol is ${s[1]}`; if (!has6(i)) return ''; const sol = a => 'ff0200000000000000000001ff' + a.slice(26), J = [...new Set([ifLL(d, n), ...i.v6.map(x => x.a)].map(sol))];
  return [h, `  IPv6 is enabled, link-local address is ${f6(ifLL(d, n))} `, '  No Virtual link-local address(es):', ...(i.desc ? ['  Description: ' + i.desc] : []), ...(i.v6.length ? ['  Global unicast address(es):', ...i.v6.map(x => `    ${f6(x.a)}, subnet is ${f6(netOf(x.a, x.l))}/${x.l} `)] : ['  No global unicast address is configured']), '  Joined group address(es):', '    FF02::1', ...(d.r6 ? ['    FF02::2'] : []), ...J.map(x => '    ' + f6(x)), `  MTU is ${i.mtu6} bytes`, '  ICMP error messages limited to one every 100 milliseconds', '  ICMP redirects are enabled', `  ICMP unreachables are ${i.unr6 ? 'sent' : 'not sent'}`, ...(i.in6 ? ['  Input features: Access List', '  Inbound access list ' + i.in6] : []), ...(i.out6 ? ['  Output features: Access List', '  Outgoing access list ' + i.out6] : []), ...rpf6(i), '  ND DAD is enabled, number of DAD attempts: 1', '  ND reachable time is 30000 milliseconds (using 30000)', ...(d.r6 && i.v6.length ? ['  ND advertised reachable time is 0 (unspecified)', '  ND router advertisements are sent every 200 seconds', '  ND router advertisements live for 1800 seconds', '  ND advertised default router preference is Medium', '  Hosts use stateless autoconfig for addresses.'] : [])].join('\n');
};
show.cefInt = (L, d, n) => { const i = d.ifs[n], s = ifState(L, d.name, n); return [`${longIf(n)} is ${s[0]} (if_number ${7 + Object.keys(d.ifs).indexOf(n)})`, `  Corresponding hwidb fast_if_number ${7 + Object.keys(d.ifs).indexOf(n)}`, ...(i.ip != null ? [`  Internet address is ${n2ip(i.ip)}/${i.l}`] : ['  Internet Protocol processing disabled']), '  ICMP redirects are always sent', '  Per packet load-sharing is disabled', `  IP unicast RPF check is ${i.rpf4 ? 'enabled' : 'disabled'}`, `  Input features: ${[i.in4 && 'Access List', i.rpf4 && 'uRPF'].filter(Boolean).join(', ') || 'none'}`, '  IP policy routing is disabled', '  Hardware idb is ' + longIf(n), '  IP CEF switching enabled', '  IP MTU 1500'].join('\n'); };
show.swStatus = (L, d) => ['', 'Port         Name               Status       Vlan       Duplex  Speed Type'].concat(Object.keys(d.ifs).filter(n => d.ifs[n].l2).sort(ifSort).map(n => { const i = d.ifs[n]; return `${pad(n, 13)}${pad(i.desc.slice(0, 18), 19)}${pad(i.shut ? 'disabled' : L.c.up[d.name + '|' + n] ? 'connected' : 'notconnect', 13)}${pad(i.vlan, 11)}${pad('a-full', 7)}${lpad('a-1000', 6)} 10/100/1000BaseTX`; })).join('\n');
// les MAC vues derrière chaque port
show.mac = (L, d) => { const o = ['          Mac Address Table', '-------------------------------------------', '', 'Vlan    Mac Address       Type        Ports', '----    -----------       --------    -----'], r = []; for (const s of L.segs) if (s.sw === d.name) for (const e of s.ends) if (s.port[e.d] && X.portUp(L, s, e.d)) { const o1 = L.D[e.d]; r.push(`${lpad(s.vlan, 4)}    ${X.isDev(o1) ? X.ifMac(o1, e.i) : o1.mac}    DYNAMIC     ${s.port[e.d]}`); } return o.concat(r, `Total Mac Addresses for this criterion: ${r.length}`).join('\n'); };

// ================================================================ routes, CEF, voisins
show.route = (L, d) => {
  const R = L.c.rt[d.name].filter(r => !isV6(r.p)), df = R.find(r => r.l === 0), o = ['Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP', '       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area ', '       * - candidate default, U - per-user static route', '', df ? `Gateway of last resort is ${df.nh != null ? n2ip(df.nh) : '0.0.0.0'} to network 0.0.0.0` : 'Gateway of last resort is not set', ''], via = r => r.nh != null ? `[${r.ad}/${r.me}] via ${n2ip(r.nh)}${r.code !== 'S' ? `, ${age(L)}` : ''}${r.code === 'O' ? ', ' + longIf(r.ifn) : ''}` : `is directly connected, ${longIf(r.ifn)}`;
  R.filter(r => r.l === 0).forEach((r, k) => o.push(k ? ' '.repeat(16) + via(r) : `${r.code}*    0.0.0.0/0 ${via(r)}`)); const by = {}; for (const r of R) { if (!r.l) continue; const a = r.p >>> 24, c = Math.min(r.l, a < 128 ? 8 : a < 192 ? 16 : 24), k = netOf(r.p, c) + '/' + c; (by[k] ||= []).push(r); }
  for (const k of Object.keys(by).sort((a, b) => parseFloat(a) - parseFloat(b))) { const l = by[k].sort((a, b) => a.p - b.p || a.l - b.l), ms = new Set(l.map(r => r.l)).size, nn = new Set(l.map(r => r.p + '/' + r.l)).size, [p, c] = k.split('/'); o.push(`      ${n2ip(+p)}/${c} is ${ms > 1 ? 'variably ' : ''}subnetted, ${nn} subnet${nn > 1 ? 's' : ''}${ms > 1 ? `, ${ms} masks` : ''}`); l.forEach((r, j) => { const same = j && l[j - 1].p === r.p && l[j - 1].l === r.l, t = n2ip(r.p) + '/' + r.l; o.push(same ? ' '.repeat(10 + t.length) + via(r) : `${pad(r.code, 9)}${t} ${via(r)}`); }); }
  return o.join('\n');
};
const NM = { S: 'static', C: 'connected', L: 'connected', O: 'ospf 1', B: 'bgp 64512' };
show.routeTo = (L, d, a) => { const R = X.lookupAll(L, d, a).filter(r => r.code !== 'L' || r.p === a), r = R[0]; if (!r || r.l === 0) return '% Network not in table'; return [`Routing entry for ${n2ip(r.p)}/${r.l}`, `  Known via "${NM[r.code]}", distance ${r.ad}, metric ${r.me}${r.code === 'O' ? ', type intra area' : r.code === 'C' || r.code === 'L' ? ' (connected, via interface)' : ''}`, '  Routing Descriptor Blocks:', ...R.map((x, k) => `  ${k ? ' ' : '*'} ${x.nh != null ? n2ip(x.nh) + (x.code === 'O' ? `, from ${n2ip(x.nh)}, ${age(L)} ago, via ${longIf(x.ifn)}` : '') : 'directly connected, via ' + longIf(x.ifn)}\n      Route metric is ${x.me}, traffic share count is 1`)].join('\n'); };
show.route6 = (L, d) => { const R = L.c.rt[d.name].filter(r => isV6(r.p)).sort((a, b) => a.p < b.p ? -1 : a.p > b.p ? 1 : a.l - b.l), N = new Set(R.map(r => r.p + r.l)).size + 1, o = [`IPv6 Routing Table - default - ${N} entries`, 'Codes: C - Connected, L - Local, S - Static, U - Per-user Static route', '       B - BGP, R - RIP, O - OSPF Intra, OI - OSPF Inter, OE1 - OSPF ext 1', '       OE2 - OSPF ext 2, ND - ND Default, NDp - ND Prefix, a - Application']; R.forEach((r, k) => { const same = k && R[k - 1].p === r.p && R[k - 1].l === r.l; if (!same) o.push(`${pad(r.code, 4)}${f6(r.p)}/${r.l} [${r.ad}/${r.me}]`); o.push(`     via ${r.nh != null ? f6(r.nh) + (r.code === 'O' || isLL(r.nh) ? ', ' + longIf(r.ifn) : '') : `${longIf(r.ifn)}, ${r.code === 'L' ? 'receive' : 'directly connected'}`}`); }); return o.concat('L   FF00::/8 [0/0]', '     via Null0, receive').join('\n'); };
show.cef = (L, d, a) => { const R = X.lookupAll(L, d, a), r = R[0]; if (!r) return isV6(a) ? '::/0\n  no route' : '0.0.0.0/0\n  no route'; return [`${txt(r.p)}/${r.l}`, ...R.map(x => x.ifn === 'Nu0' ? '  attached to Null0' : x.code === 'L' ? '  receive for ' + longIf(x.ifn) : x.nh != null ? `  nexthop ${txt(x.nh)} ${longIf(x.ifn)}` : `  attached to ${longIf(x.ifn)}`)].join('\n'); };
const nbs = (L, d, pr) => L.c.nb.filter(n => n.d === d.name && n.pr === pr), dead = n => two(31 + hash(n.nb) % 8);
const nbAge = (L, n) => { const at = L.st.at[n.pr + '|' + n.d + '|' + n.i]; return hms(at != null ? L.t - at : n.up ? 190000 + L.t : 5000 + L.t); };
show.ospfNb = (L, d) => { const l = nbs(L, d, 'ospf').filter(n => n.up); return l.length ? ['', 'Neighbor ID     Pri   State           Dead Time   Address         Interface'].concat(l.map(n => `${pad(n2ip(n.rid), 16)}${lpad(0, 3)}   FULL/  -        00:00:${dead(n)}    ${pad(n2ip(n.ip), 16)}${longIf(n.i)}`)).join('\n') : ''; };
show.ospf6Nb = (L, d) => { const a = nbs(L, d, 'ospfv3'), l = a.filter(n => n.up); return a.length ? ['', `            OSPFv3 Router with ID (${n2ip(X.mgmt(d) || 0)}) (Process ID 1)`, '', ...(l.length ? ['Neighbor ID     Pri   State           Dead Time   Interface ID    Interface'] : [])].concat(l.map(n => `${pad(n2ip(n.rid), 16)}${lpad(0, 3)}   FULL/  -        00:00:${dead(n)}    ${pad(5 + hash(n.nb) % 6, 16)}${longIf(n.i)}`)).join('\n') : '%OSPFv3: Routing process not enabled'; };
show.bgpSum = (L, d) => { const l = nbs(L, d, 'bgp'); if (!l.length) return '% BGP not active'; return [`BGP router identifier ${n2ip(X.mgmt(d))}, local AS number ${l[0].my}`, 'BGP table version is 214, main routing table version 214', '', 'Neighbor        V           AS MsgRcvd MsgSent   TblVer  InQ OutQ Up/Down  State/PfxRcd'].concat(l.map(n => `${pad(n2ip(n.ip), 16)}4${lpad(n.as, 13)}${lpad(n.up ? 1840 : 1212, 8)}${lpad(n.up ? 1822 : 1230, 8)}${lpad(n.up ? 214 : 1, 9)}${lpad(0, 5)}${lpad(0, 5)} ${pad(nbAge(L, n), 8)} ${n.up ? lpad((L.proutes[d.name] || []).filter(r => r[3] === 'B' && r[2] === n.i).length, 8) : 'Active'}`)).join('\n'); };
// voisins IPv6 : on rejoue la découverte pour chaque adresse connue du segment
show.nd = (L, d) => { const o = ['IPv6 Address                              Age Link-layer Addr State Interface']; for (const [n, i] of Object.entries(d.ifs)) { if (!has6(i) || !L.c.up[d.name + '|' + n]) continue; const s = X.segOf(L, d.name, n); if (!s) continue; for (const e of s.ends) { if (e.d === d.name) continue; const t = L.D[e.d], h = L.c.h6[e.d], l = X.isDev(t) ? has6(t.ifs[e.i]) ? [ifLL(t, e.i), ...t.ifs[e.i].v6.map(x => x.a)] : [] : h ? [h.ll, ...h.a] : []; for (const a of l) { const r = X.hop(L, s, d.name, n, a, { s: ifLL(d, n), d: a }, 0), w = r.o && L.D[r.o.d]; if (!r.o && r.why !== 'nd') continue; o.push(`${pad(f6(a), 42)}${lpad(r.o ? hash(a) % 9 : 0, 3)} ${r.o ? X.isDev(w) ? X.ifMac(w, r.o.i) : w.mac : '-             '}  ${r.o ? hash(a) % 3 ? 'STALE' : 'REACH' : 'INCMP'} ${n}`); } } } return o.join('\n'); };
show.traffic = (L, d) => { const D = Object.values(d.ifs).reduce((a, i) => a + i.rc4[0], 0), S = Object.values(d.ifs).reduce((a, i) => a + i.rc4[1], 0); return ['IP statistics:', `  Rcvd:  ${184220 + Math.round(L.t * 30)} total, ${2823 + Math.round(L.t)} local destination`, '         0 format errors, 0 checksum errors, 0 bad hop count', '         0 unknown protocol, 0 not a gateway', '         0 security failures, 0 bad options, 0 with options', `  Sent:  ${2799 + Math.round(L.t)} generated, ${181002 + Math.round(L.t * 29)} forwarded`, '  Drop:  1 encapsulation failed, 0 unresolved, 0 no adjacency', `         0 no route, ${D} unicast RPF, 0 forced drop`, '         0 options denied', '  Drop:  0 packets with source IP address zero', '  Drop:  0 packets with internal loop back IP address', '         0 physical broadcast'].join('\n'); };
show.traffic6 = (L, d) => { const q = k => Object.values(d.ifs).reduce((a, i) => a + i.rc6[k], 0); return ['IPv6 statistics:', `        Rcvd:  ${90310 + Math.round(L.t * 12)} total, ${1412 + Math.round(L.t)} local destination`, '               0 source-routed, 0 truncated', '               0 format errors, 0 hop count exceeded', `        Sent:  ${1804 + Math.round(L.t)} generated, ${88220 + Math.round(L.t * 11)} forwarded`, '               0 fragmented into 0 fragments, 0 failed', '               0 encapsulation failed, 0 no route, 0 too big', `               ${q(0)} RPF drops, ${q(1)} RPF suppressed drops`].join('\n'); };

// ================================================================ listes d'accès et plages horaires
const adTxt = a => a === 'any' ? 'any' : isV6(a[0]) ? a[1] === 128 ? 'host ' + f6(a[0]) : `${f6(a[0])}/${a[1]}` : a[1] === 0 ? 'host ' + n2ip(a[0]) : `${n2ip(a[0])} ${n2ip(a[1])}`;
const opTxt = (pr, o) => !o ? '' : o[0] === 'range' ? ` range ${portTxt(pr, o[1])} ${portTxt(pr, o[2])}` : ` ${o[0]} ${portTxt(pr, o[1])}`;
const aceTxt = X.aceTxt = (e, std, sh) => e.rem != null ? 'remark ' + e.rem : std ? `${e.act}${sh && e.act === 'deny' ? '  ' : ' '}${e.s === 'any' ? 'any' : e.s[1] === 0 ? n2ip(e.s[0]) : sh ? `${n2ip(e.s[0])}, wildcard bits ${n2ip(e.s[1])}` : adTxt(e.s)}${e.log ? ' log' : ''}` : `${e.act} ${e.pr} ${adTxt(e.s)}${opTxt(e.pr, e.so)} ${adTxt(e.d)}${opTxt(e.pr, e.do)}${e.ic ? ' ' + e.ic : ''}${e.est ? ' established' : ''}${e.tr ? ' time-range ' + e.tr : ''}${e.log ? ' log' : ''}`;
const trSt = (L, d, e) => e.tr && d.tr[e.tr] ? ` (${X.trActive(L, d, e.tr) ? '' : 'in'}active)` : '', mt = e => e.hits ? ` (${e.hits} match${e.hits > 1 ? 'es' : ''})` : '';
show.acl = (L, d, only) => Object.entries(d.acl).filter(([n]) => !only || n === only).map(([n, a]) => [`${a.std ? 'Standard' : 'Extended'} IP access list ${n}`].concat(a.ent.filter(e => e.rem == null).map(e => `    ${e.seq} ${aceTxt(e, a.std, true)}${trSt(L, d, e)}${mt(e)}`)).join('\n')).join('\n');
show.acl6 = (L, d, only) => Object.entries(d.acl6).filter(([n]) => !only || n === only).map(([n, a]) => [`IPv6 access list ${n}`].concat(a.ent.filter(e => e.rem == null).map(e => `    ${aceTxt(e)}${trSt(L, d, e)}${mt(e)} sequence ${e.seq}`)).join('\n')).join('\n');
const hm = n => `${Math.floor(n / 60)}:${two(n % 60)}`, dt = ms => { const t = new Date(ms); return `${two(t.getUTCHours())}:${two(t.getUTCMinutes())} ${two(t.getUTCDate())} ${X.MONL[t.getUTCMonth()]} ${t.getUTCFullYear()}`; };
const trLines = r => [...(r.abs ? [`absolute${r.abs.s != null ? ' start ' + dt(r.abs.s) : ''}${r.abs.e != null ? ' end ' + dt(r.abs.e) : ''}`] : []), ...r.per.map(p => `periodic ${p.txt} ${hm(p.a)} to ${p.to != null ? X.DAYL[p.to] + ' ' : ''}${hm(p.b)}`)];
show.tr = (L, d, only) => Object.entries(d.tr).filter(([n]) => !only || n === only).map(([n, r]) => { const u = q => Object.values(q).reduce((a, l) => a + l.ent.filter(e => e.tr === n).length, 0); return [`time-range entry: ${n} (${X.trActive(L, d, n) ? '' : 'in'}active)`, ...trLines(r).map(x => '   ' + x), ...Array(u(d.acl)).fill('   used in: IP ACL entry'), ...Array(u(d.acl6)).fill('   used in: IPv6 ACL entry')].join('\n'); }).join('\n');
show.ntpA = (L, d) => d.ntp.length ? ['  address         ref clock       st   when   poll reach  delay  offset   disp', ...d.ntp.map(a => { const ok = d.sync === a; return `${ok ? '*' : ' '}~${pad(txt(a), 16)}${pad(ok ? '.GNSS.' : '.INIT.', 15)}${lpad(ok ? 1 : 16, 3)}${lpad(ok ? 21 : '-', 7)}${lpad(64, 7)}${lpad(ok ? 377 : 0, 6)}${lpad(ok ? '0.912' : '0.000', 7)}${lpad(ok ? '0.041' : '0.000', 8)}${lpad(ok ? ' 1.020' : '15937.', 7)}`; }), ' * sys.peer, # selected, + candidate, - outlyer, x falseticker, ~ configured'].join('\n') : '';
show.ntpS = (L, d) => d.sync != null ? `Clock is synchronized, stratum 2, reference is ${txt(d.sync)}\nnominal freq is 250.0000 Hz, actual freq is 249.9998 Hz, precision is 2**10\nclock offset is 0.0410 msec, root delay is 0.91 msec` : 'Clock is unsynchronized, stratum 16, no reference clock\nnominal freq is 250.0000 Hz, actual freq is 250.0000 Hz, precision is 2**10\nclock offset is 0.0000 msec, root delay is 0.00 msec';

// ================================================================ First Hop Security
const CODES = ['Codes: L - Local, S - Static, ND - Neighbor Discovery, ARP - Address Resolution Protocol, DH4 - IPv4 DHCP, DH6 - IPv6 DHCP, PKT - Other Packet, API - API created', 'Preflevel flags (prlvl):', '0001:MAC and LLA match     0002:Orig trunk            0004:Orig access           ', '0008:Orig trusted trunk    0010:Orig trusted access   0020:DHCP assigned         ', '0040:Cga authenticated     0080:Cert authenticated    0100:Statically assigned   ', '', ''];
show.dtDb = (L, d, f) => { const T = (L.c.bind[d.name] || []).filter(b => !f || f(b)), dy = T.filter(b => b.o !== 'L' && b.o !== 'S').length; return [`Binding Table has ${T.length} entries, ${dy} dynamic (limit 200000)`, ...CODES, '    Network Layer Address                   Link Layer Address Interface  vlan  prlvl age    state     Time left', ...T.map(b => { const h = hash(b.a + '') % 200, own = b.o === 'L' || b.o === 'S'; return `${pad(b.o, 4)}${pad(txt(b.a), 40)}${pad(b.mac, 19)}${pad(b.ifn, 11)}${pad(b.vlan, 6)}${pad(b.pl, 6)}${pad(own ? 4210 + Math.floor(L.t / 60) + 'mn' : 20 + h + 's', 7)}${pad(b.st, 10)}${b.o === 'S' ? 'N/A' : own ? '' : `${290 - h} s${b.o === 'DH6' ? ' try 0(84211 s)' : ' try 0'}`}`; })].join('\n'); };
const FN = { dt: 'Device-tracking', rag: 'RA guard', dhg: 'DHCP Guard', sg: 'Source guard' };
const targets = (d, f, nm) => { const o = []; for (const n of Object.keys(d.ifs).sort(ifSort)) for (const k of f) { const p = d.ifs[n][k]; if (p && (!nm || p === nm)) o.push([n, 'PORT', p, k]); } for (const [v, c] of Object.entries(d.vc)) for (const k of f) if (c[k] && (!nm || c[k] === nm)) o.push(['vlan ' + v, 'VLAN', c[k], k]); return o.map(([t, ty, p, k]) => `${pad(t, 21)}${pad(ty, 6)}${pad(p, 21)}${pad(FN[k], 15)} vlan all`); };
const TH = 'Target               Type  Policy               Feature        Target range';
show.dtPols = (L, d, f) => [TH].concat(targets(d, ['dt', 'dhg', 'sg', 'rag']).filter(x => !f || f(x))).join('\n');
const applied = (d, k, n) => { const t = targets(d, [k], n); return t.length ? [`Policy ${n} is applied on the following targets: `, TH, ...t] : []; };
show.dtPol = (L, d, n) => { const p = n === 'default' ? X.DEF.dt() : d.dtp[n]; if (!p) return `% Policy ${n} not found`; return [`Device-tracking policy ${n} configuration: `, ...(p.trust ? ['  trusted-port'] : []), `  security-level ${p.lvl}`, `  device-role ${p.role}`, '  gleaning from Neighbor Discovery', '  gleaning from DHCP6', '  gleaning from ARP', '  gleaning from DHCP4', '  NOT gleaning from protocol unkn', ...(p.lim != null ? [`  limit address-count ${p.lim}`] : []), ...(p.trk ? ['  tracking ' + p.trk] : []), ...applied(d, 'dt', n)].join('\n'); };
show.rag = (L, d, n) => { const p = d.ragp[n]; return p ? [`RA guard policy ${n} configuration: `, ...(p.trust ? ['  trusted-port'] : []), '  device-role ' + p.role, ...(p.pref ? ['  router-preference maximum ' + p.pref] : []), ...(p.pl ? ['  match ra prefix-list ' + p.pl] : []), ...applied(d, 'rag', n)].join('\n') : `% Policy ${n} not found`; };
show.dhg = (L, d, n) => { const p = d.dhgp[n]; return p ? [`Dhcp guard policy ${n} configuration: `, ...(p.trust ? ['        Trusted Port'] : []), 'Device Role: dhcp ' + p.role, ...applied(d, 'dhg', n)].join('\n') : `% Policy ${n} not found`; };
show.sg = (L, d, n) => { const p = d.sgp[n]; return p ? [`Source guard policy ${n} configuration: `, ...(p.trust ? ['  trusted'] : []), '  validate address', ...(p.ll ? ['  permit link-local'] : []), ...(p.noauto ? ['  deny global-autoconf'] : []), ...applied(d, 'sg', n)].join('\n') : `% Policy ${n} not found`; };
const FT = { rag: 'RA guard:', dhg: 'DHCP Guard:', dt: 'Device-tracking:', theft: 'Device-tracking:', lim: 'Device-tracking:' }, CR = { rag: 'Message unauthorized on port', dhg: 'Message unauthorized on port', dt: 'Message unauthorized on port', theft: 'Packet accepted but not forwarded', lim: 'Address Family limit per mac reached' };
const fhs = (L, d) => Object.values(L.st.fhs).filter(q => q.x.sw === d.name), PR = x => { const [a, b] = x.pr.split('::'); return pad(a, 9) + pad(b, 3); };
show.dtCnt = (L, d, n) => {
  const on = [], N = {}; for (const s of L.segs) if (s.sw === d.name) for (const e of s.ends) if (s.port[e.d] === n && X.portUp(L, s, e.d)) on.push(L.D[e.d]); const dp = fhs(L, d).filter(q => q.x.port === n); for (const x of on) { const s = 14 + hash(x.name) % 30 + Math.floor(L.t / 60); N.NS = s; N.NA = Math.round(s / 2); if (X.isDev(x)) N.RA = 40 + Math.floor(L.t / 200); else N.RS = 2; } const ra = dp.find(q => q.x.pr === 'NDP::RA'); if (ra) N.RA = X.fhsCount(L, ra); const l = Object.entries(N).map(([k, v]) => `${k}[${v}]`).join(' ');
  return [`Received messages on ${n}:`, 'Protocol        Protocol message', 'NDP             ' + l, 'DHCPv6          ' + dp.filter(q => /DHCP/.test(q.x.pr)).map(q => `ADV[${X.fhsCount(L, q)}]`).join(''), 'ARP             ', 'DHCPv4          ', '', `Dropped messages on ${n}:`, 'Feature             Protocol Msg [Total dropped]', ...dp.flatMap(q => { const c = X.fhsCount(L, q); return [`${pad(FT[q.x.f], 20)}${PR(q.x)} [${c}]`, `                    reason:  ${CR[q.x.f]} [${c}]`, '']; }), `Faults on ${n}:`].join('\n');
};
show.dtMsg = (L, d) => { const o = [], now = X.trueMs(L), st = ms => { const t = new Date(ms + 7200000); return `[${X.DAY[t.getUTCDay()]} ${X.MON[t.getUTCMonth()]} ${two(t.getUTCDate())} ${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}.000]`; }; for (const b of (L.c.bind[d.name] || []).filter(x => !['L', 'S'].includes(x.o)).slice(0, 8)) o.push([now - 1000 * (20 + hash(b.a + '') % 200), `VLAN ${b.vlan}, From ${b.ifn} MAC ${b.mac}: ${b.o === 'ND' ? 'NDP::NS' : b.o === 'ARP' ? 'ARP::REP' : 'DHCPv6::REP'}, ${txt(b.a)}, `]); for (const q of fhs(L, d)) if (q.on != null) for (let k = 0; k < 3; k++) o.push([now - 1000 * (4 + 10 * k), `VLAN ${q.x.vlan}, From ${q.x.port} MAC ${q.x.mac}: ${q.x.pr}, ${txt(q.x.a)}, Drop reason=${q.x.f === 'theft' ? 'Packet accepted but not forwarded' : 'Packet not authorized on port'}`]); return o.sort((a, b) => a[0] - b[0]).map(([t, x]) => `${st(t)} ${x}`).join('\n'); };

// ================================================================ divers
show.log = d => ['Syslog logging: enabled (0 messages dropped, 3 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', 'No Active Message Discriminator.', '', '    Console logging: level debugging', '    Monitor logging: level debugging', `    Buffer logging:  level debugging, ${d.log.length} messages logged`, '', 'Log Buffer (102400 bytes):', ''].concat(d.log).join('\n');
show.version = (L, d) => ['Cisco IOS XE Software, Version 17.12.04', `Cisco IOS Software [Dublin], ${d.kind === 'sw' ? 'Catalyst L3 Switch Software (CAT9K_IOSXE)' : 'c8000be Software (X86_64_LINUX_IOSD-UNIVERSALK9-M)'}, Version 17.12.4, RELEASE SOFTWARE (fc5)`, '', `${d.host} uptime is ${d.up || '6 weeks, 2 days, 4 hours, 11 minutes'}`, `System returned to ROM by ${d.up ? 'power-on' : 'reload'}`, '', `cisco ${d.model} processor with 8 GB of physical memory.`, `Processor board ID ${d.sn}`, '', 'Configuration register is 0x2102'].join('\n');
const DBT = { rpf: 'IP CEF:\n  IP CEF drops for RPF debugging is on', nd: 'Generic IPv6:\n  ICMPv6 Neighbor Discovery events debugging is on', ntp: 'NTP:\n  NTP packets debugging is on' };
show.debug = d => Object.keys(d.dbg).filter(k => d.dbg[k]).map(k => DBT[k]).join('\n');

// ================================================================ show running-config
const rpfTxt = (six, q) => ` ip${six ? 'v6' : ''} verify unicast source reachable-via ${q.mode}${q.def ? ' allow-default' : ''}${q.acl ? ' ' + q.acl : ''}`, ATT = { dt: 'device-tracking', rag: 'ipv6 nd raguard', dhg: 'ipv6 dhcp guard', sg: 'ipv6 source-guard' }, att = i => ['dt', 'rag', 'dhg', 'sg'].filter(k => i[k]).map(k => ` ${ATT[k]}${k === 'dt' && i[k] === 'default' ? '' : ' attach-policy ' + i[k]}`);
X.runIf = (L, d, n) => {
  const i = d.ifs[n], o = ['interface ' + longIf(n)]; if (i.desc) o.push(' description ' + i.desc); if (i.l2) { if (i.vlan !== 1) o.push(` switchport access vlan ${i.vlan}`); if (i.desc) o.push(' switchport mode access'); }
  if (i.ip != null) o.push(` ip address ${n2ip(i.ip)} ${n2ip(maskOf(i.l))}`); else if (!i.l2) o.push(' no ip address'); if (i.in4) o.push(` ip access-group ${i.in4} in`); if (i.out4) o.push(` ip access-group ${i.out4} out`); if (!i.unr) o.push(' no ip unreachables'); if (i.rpf4) o.push(rpfTxt(false, i.rpf4)); if (i.shut) o.push(' shutdown');
  if (i.ll) o.push(` ipv6 address ${f6(i.ll)} link-local`); i.v6.forEach(x => o.push(` ipv6 address ${f6(x.a)}/${x.l}`)); if (i.en6) o.push(' ipv6 enable'); if (i.mtu6 !== 1500) o.push(` ipv6 mtu ${i.mtu6}`); if (!i.unr6) o.push(' no ipv6 unreachables'); if (i.rly6) o.push(` ipv6 dhcp relay destination ${f6(i.rly6)}`); if (i.in6) o.push(` ipv6 traffic-filter ${i.in6} in`); if (i.out6) o.push(` ipv6 traffic-filter ${i.out6} out`); if (i.rpf6) o.push(rpfTxt(true, i.rpf6)); return o.concat(att(i)).join('\n');
};
X.runCfg = (L, dn) => {
  const d = L.D[dn], o = [], b = (...x) => { if (x.length) o.push(...x, '!'); };
  b('version 17.12', 'service timestamps debug datetime msec localtime', 'service timestamps log datetime msec localtime'); b('hostname ' + d.host); if (d.tz.n !== 'UTC' || d.tz.o) b(`clock timezone ${d.tz.n} ${Math.trunc(d.tz.o / 60)} ${Math.abs(d.tz.o % 60)}`, ...(d.dst ? [`clock summer-time ${d.dst} recurring last Sun Mar 2:00 last Sun Oct 3:00`] : [])); if (d.r6) b('ipv6 unicast-routing');
  const E = (k, h, f) => { for (const [n, p] of Object.entries(d[k])) b(`${h} ${n}`, ...f(p)); };
  E('dtp', 'device-tracking policy', p => [...(p.trust ? [' trusted-port'] : []), ...(p.role !== 'node' ? [' device-role ' + p.role] : []), ...(p.lvl !== 'guard' ? [' security-level ' + p.lvl] : []), ...(p.lim != null ? [' limit address-count ' + p.lim] : []), ...(p.trk ? [' tracking ' + p.trk] : [])]);
  E('ragp', 'ipv6 nd raguard policy', p => [...(p.trust ? [' trusted-port'] : []), ...(p.role !== 'host' ? [' device-role ' + p.role] : []), ...(p.pref ? [' router-preference maximum ' + p.pref] : []), ...(p.pl ? [' match ra prefix-list ' + p.pl] : [])]);
  E('dhgp', 'ipv6 dhcp guard policy', p => [...(p.trust ? [' trusted-port'] : []), ...(p.role !== 'client' ? [' device-role ' + p.role] : [])]); E('sgp', 'ipv6 source-guard policy', p => [...(p.trust ? [' trusted'] : []), ...(p.ll ? [' permit link-local'] : []), ...(p.noauto ? [' deny global-autoconf'] : [])]);
  if (d.dtlog.drop) b('device-tracking logging packet drop'); if (d.dtlog.theft) b('device-tracking logging theft'); d.sbind.forEach(x => b(`device-tracking binding vlan ${x.vlan} ${txt(x.a)} interface ${x.ifn} ${x.mac}`)); for (const [v, c] of Object.entries(d.vc)) b('vlan configuration ' + v, ...att(c));
  for (const i of Object.keys(d.ifs).sort(ifSort)) b(X.runIf(L, d, i)); if (d.extra) b(...d.extra.split('\n')); const nx = r => r.ifn ? longIf(r.ifn) + (r.nh != null ? ' ' + txt(r.nh) : '') : txt(r.nh); b(...d.routes.filter(r => !isV6(r.p)).map(r => `ip route ${n2ip(r.p)} ${n2ip(maskOf(r.l))} ${nx(r)}${r.ad > 1 ? ' ' + r.ad : ''}`));
  for (const [k, a] of Object.entries(d.acl)) b(`ip access-list ${a.std ? 'standard' : 'extended'} ${k}`, ...a.ent.map(e => ` ${e.seq} ${aceTxt(e, a.std)}`)); b(...d.routes.filter(r => isV6(r.p)).map(r => `ipv6 route ${f6(r.p)}/${r.l} ${nx(r)}`)); for (const [k, l] of Object.entries(d.pl6)) b(...l.map(x => `ipv6 prefix-list ${k} seq ${x.seq} ${x.act} ${f6(x.p)}/${x.l}${x.ge ? ' ge ' + x.ge : ''}${x.le ? ' le ' + x.le : ''}`));
  for (const [k, a] of Object.entries(d.acl6)) b('ipv6 access-list ' + k, ...a.ent.map(e => ` sequence ${e.seq} ${aceTxt(e)}`)); b(...d.ntp.map(a => 'ntp server ' + txt(a))); for (const [k, r] of Object.entries(d.tr)) b('time-range ' + k, ...trLines(r).map(x => ' ' + x)); o.push('end'); return o.join('\n');
};
})(typeof window !== 'undefined' ? window : globalThis);

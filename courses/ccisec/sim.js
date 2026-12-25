/* Uptime — cours CCIE « Sécuriser le port, le routeur et le plan de contrôle » (programme v1.1, 4.1 et 4.2) : modèle sans DOM.
   L'état persistant (configuration, listes, baux, liaisons, compteurs) vit dans L.D et L.st ; compute(L) en dérive L.c. Moteur recopié
   d'enafiltre (listes, uRPF, First Hop Security IPv6) et d'enactrl (AAA, CoPP), réunis, puis complété : port d'accès IPv4 entier.
   Une trame suit l'ordre d'un Catalyst 9300 : port coupé, port security, ARP vérifié, source vérifiée, liste de port, sinon carte de VLAN,
   puis liste routée. Un segment peut traverser deux commutateurs (accès puis distribution) : chacun juge la trame à son tour.
   Adresses : nombre en IPv4, 32 chiffres hexadécimaux en IPv6. Grammaire du terminal dans engine.js. */
(function (G) {
'use strict';
const X = G.CSC = {};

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
const RTP = ['Gi0/0/0', 'Gi0/0/1', 'Gi0/0/2', 'Gi0/0/3', 'Te0/0/4', 'Te0/0/5'], SWP = Array.from({ length: 24 }, (_, k) => 'Gi1/0/' + (k + 1)).concat('Te1/1/1', 'Te1/1/2');
const HW = {
  'rt-siege01': { kind: 'rt', model: 'C8300-1N1S-4T2X', mac: '6c8b.d3f0.1100', sn: 'FDO2651M0A1', ports: RTP },
  'rt-siege02': { kind: 'rt', model: 'C8300-1N1S-4T2X', mac: '6c8b.d3f0.1200', sn: 'FDO2651M0A7', ports: RTP },
  'rt-stade01': { kind: 'rt', model: 'C8200-1N-4T', mac: '6c8b.d3f0.2100', sn: 'FGL2614L1K2', ports: RTP.slice(0, 4) },
  'rt-oper01': { kind: 'rt', model: 'ASR1001-HX', mac: '0c75.bd10.7000', sn: 'JAE2519P0Q4', ports: RTP },
  'rt-oper02': { kind: 'rt', model: 'ASR1001-HX', mac: '0c75.bd10.8000', sn: 'JAE2519P0R9', ports: RTP },
  'sw-acces01': { kind: 'sw', model: 'C9300-24T', mac: '7c21.0e4a.a100', sn: 'FOC2540L0A1', ports: SWP },
  'sw-dist01': { kind: 'sw', model: 'C9300-24T', mac: '7c21.0e4a.d100', sn: 'FOC2540L0D1', ports: SWP },
};
const HOSTS = {
  'adm-ql01': 'poste d\'administration de Quentin', 'pc-lea': 'poste de Léa', 'pc-hugo': 'poste de Hugo', 'pc-sofiane': 'poste de Sofiane', 'tel-lea': 'téléphone IP de Léa', 'tel-hugo': 'téléphone IP de Hugo', caisse1: 'caisse 1', caisse2: 'caisse 2', 'imp-hall': 'imprimante du hall',
  web01: 'site de la billetterie', 'srv-dns01': 'serveur DNS', 'srv-dhcp01': 'serveur DHCP', 'srv-caisse': 'serveur des caisses', 'srv-tac01': 'serveur TACACS+', 'srv-rad01': 'serveur RADIUS des équipements', mon01: 'supervision', 'client-ext': 'supporter, chez l\'opérateur 1', 'client-ext2': 'supporter, chez l\'opérateur 2', 'pc-stage': 'portable d\'un stagiaire', 'pc-inconnu': 'machine inconnue', 'pc-ondalis': 'portable du prestataire Ondalis',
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
const mkIf = (o = {}) => Object.assign({ desc: '', shut: false, ip: null, l: null, v6: [], ll: null, en6: false, in4: null, out4: null, in6: null, out6: null, rpf4: null, rpf6: null, unr: true, unr6: true, mtu6: 1500, rly6: null, l2: false, vlan: 1, dt: null, rag: null, dhg: null, sg: null, rc4: [0, 0], rc6: [0, 0],
  // port de commutateur : VLAN voix, trunk, coupure automatique, port security, storm control, snooping, DAI, source guard ; interface L3 : relais DHCP
  voice: null, trunk: false, allow: null, acc: false, pf: false, err: null, errAt: 0, ps: { on: false, max: 1, viol: 'shutdown', sticky: false, macs: [], age: 0, n: 0, last: null }, storm: { bc: null, mc: null, uc: null, act: null }, snT: false, snR: null, daiT: false, daiR: null, vs: null, help: [], relT: false }, o);
function mkDev(name) {
  const hw = HW[name], d = { kind: hw.kind, name, host: hw.kind === 'sw' ? 'Switch' : 'Router', model: hw.model, mac: hw.mac, sn: hw.sn, ifs: {}, routes: [], r6: false, acl: {}, acl6: {}, pl6: {},
    tz: { n: 'UTC', o: 0 }, dst: null, dtp: {}, ragp: {}, dhgp: {}, sgp: {}, vc: {}, sbind: [], dtlog: {}, dbg: {}, log: [], saved: true, extra: '',
    sn: { on: false, vl: [], o82: true, allow: false }, sb: [], sbs: [], dai: { vl: [], filt: {}, val: [] }, arpacl: {}, daiN: {}, snN: {}, erc: { c: [], t: 300 }, vam: {}, vf: {}, relAll: false, ...X.ctrlDev() };
  hw.ports.forEach(p => { d.ifs[p] = mkIf({ shut: hw.kind === 'rt', l2: hw.kind === 'sw' }); }); return d;
}
const ifMac = (d, n) => { const k = parseInt(d.mac.slice(-4), 16) + (n.startsWith('Vl') ? 64 + parseInt(n.slice(2), 10) % 64 : 1 + Object.keys(d.ifs).indexOf(n)); return d.mac.slice(0, -4) + k.toString(16).padStart(4, '0'); };
const has6 = i => i.en6 || i.v6.length > 0 || !!i.ll, ifLL = (d, n) => d.ifs[n].ll || llOf(ifMac(d, n));

// ================================================================ horloges et journaux
// lundi 10 mai 2027 : l'heure est juste partout, NTP est supposé réglé (cours enafiltre)
const T0 = Date.UTC(2027, 4, 10, 6, 0, 0) - 600000;
const trueMs = L => T0 + (L.off || 0) + Math.floor(L.t * 1000);
const lastSun = (y, m) => { const t = new Date(Date.UTC(y, m + 1, 0)); return Date.UTC(y, m, t.getUTCDate() - t.getUTCDay(), 1); };
const summer = ms => { const y = new Date(ms).getUTCFullYear(); return ms >= lastSun(y, 2) && ms < lastSun(y, 9); };
const zoneOf = (L, d) => { const u = trueMs(L), s = !!d.dst && summer(u); return { ms: u + d.tz.o * 60000 + (s ? 3600000 : 0), n: s ? d.dst : d.tz.n }; };
const hour = (t, ms) => `${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}${ms ? '.' + String(t.getUTCMilliseconds()).padStart(3, '0') : ''}`;
function fmtClock(L, d) { const z = zoneOf(L, d), t = new Date(z.ms); return `${hour(t, true)} ${z.n} ${DAY[t.getUTCDay()]} ${MON[t.getUTCMonth()]} ${t.getUTCDate()} ${t.getUTCFullYear()}`; }
const hostDate = L => { const t = new Date(trueMs(L) + 7200000); return `${DAY[t.getUTCDay()]} ${MON[t.getUTCMonth()]} ${t.getUTCDate()} ${hour(t)} CEST ${t.getUTCFullYear()}`; };
function emit(L, dn, line, dbg) {
  const d = L.D[dn]; if (!d || !d.log) return; if (L.lt !== L.t) { L.lt = L.t; L.sn = 0; } L.sn++;
  const t = new Date(zoneOf(L, d).ms + 12 + L.sn * 7), s = `${MON[t.getUTCMonth()]} ${lpad(t.getUTCDate(), 2)} ${hour(t, true)}: ${line}`;
  if (!dbg) { d.log.push(s); if (d.log.length > 100) d.log.splice(0, d.log.length - 100); } if (!L.quiet && L.R[dn]) L.R[dn].out.push(s);
}
const ev = (L, k, o) => { L.ev.push(Object.assign({ k, t: L.t }, o)); if (L.ev.length > 260) L.ev.splice(0, L.ev.length - 260); };

// ================================================================ création, sauvegarde, reprise
/* spec.net = { at: 'HH:MM', devs, hosts: { nom: { ip: 'adresse/l' | 'dhcp', gw, v6: 'adresse/64' | 'slaac' | 'dhcp', gw6, dns, svc: ['tcp/443'], pool4: { nom: adresse, l, gw, dns },
     pool, ra, dhcp6, dhcp4: { ip, l, gw, dns }, steal, steal4, bcast: % de diffusion, arp: requêtes ARP/s, extra: adresses MAC en plus, tac | rad: { clients, users } } },
   segs: [{ id, kind, ends: ['équipement:interface'], sw, vlan, port: { nom: port }, up: { sw, a: port montant de l'accès, b: port du second commutateur }, far: { nom: port ou null (SVI) } }],
   cfg: { équipement: 'commandes IOS' }, old: [machines dont le bail précède le snooping], adj: [{ pr, a, b, as, pps }], routes: { équipement: [['réseau/l', 'saut suivant', 'interface', 'O' | 'B', métrique]] },
   names: { nom: [IPv4, IPv6] }, traffic: [{ n, d, i, pr, s, dst, sp, dp, ty, pps, sz, good }] : trafic vers le processeur, bg: [{ from, dst, pr, dp, s, n }] : trafic de fond,
   tel: [{ h, f: [destination, protocole, port], off, on }] : qui téléphone quand un service tombe ou revient, journal: [[équipement, texte, secondes écoulées]], extra, init } */
function createLab(spec) {
  const net = spec.net || {}, L = { D: {}, R: {}, ev: [], t: 0, off: 0, segs: [], adj: [], proutes: net.routes || {}, names: net.names || {}, bg: net.bg || [], traffic: clone(net.traffic || []), tel: net.tel || [], quiet: true, boot: true, c: null, st: { nb: {}, at: {}, fhs: {}, l4: {}, sec: {}, tel: {}, init: {} }, spec: { id: spec.id, view: spec.view } };
  if (net.at) { const [h, m] = net.at.split(':'); L.off = ((+h) * 60 + (+m) - 480) * 60000; }
  for (const n of net.devs || []) L.D[n] = mkDev(n);
  for (const [n, h] of Object.entries(net.hosts || {})) {
    const dh = h.ip === 'dhcp', a = h.ip && !dh ? cidr(h.ip) : {}, s = h.v6 && h.v6.includes('/') ? cidr(h.v6) : null;
    L.D[n] = Object.assign({ svc: [], role: HOSTS[n] }, clone(h), { kind: 'host', name: n, dh4: dh, ip: a.a != null ? a.a : null, l: a.l || null, gw: h.gw ? ip2n(h.gw) : null, mac: h.mac || macOf(n), a6: s ? s.a : null, l6: s ? s.l : 64, gw6: h.gw6 ? p6(h.gw6) : null, dns: h.dns ? addr(h.dns) : null, steal: h.steal ? p6(h.steal) : null, steal4: h.steal4 ? ip2n(h.steal4) : null, down: false, seen: [], auth: [], acct: [] });
  }
  L.segs = (net.segs || []).map(s => { const far = s.far || {}, port = Object.assign({}, s.port); if (s.up) for (const n of Object.keys(far)) port[n] = s.up.a; return { id: s.id, kind: s.kind || 'p2p', sw: s.sw || null, vlan: s.vlan || null, port, up: s.up || null, far, ends: s.ends.map(e => { const [d, i] = e.split(':'); return { d, i: i || 'eth0' }; }) }; });
  L.adj = (net.adj || []).map(g => { const [a, b] = [g.a, g.b].map(e => { const [d, i] = e.split(':'); return { d, i }; }); return Object.assign({ pps: 2, sz: 100 }, g, { a, b }); });
  for (const g of L.segs) for (const e of g.ends) { const d = L.D[e.d]; if (isDev(d) && !d.ifs[e.i]) d.ifs[e.i] = mkIf(); }
  compute(L);
  for (const [n, cfg] of Object.entries(net.cfg || {})) loadCfg(L, n, cfg);
  for (const [n, x] of Object.entries(net.extra || {})) L.D[n].extra = x;
  L.st.l4 = {}; compute(L); for (const n of net.old || []) for (const d of devsOf(L)) d.sb = d.sb.filter(b => b.h !== n);
  if (net.init) net.init(L);
  L.t = 600; for (const d of devsOf(L)) d.cpAt = 0; compute(L); L.boot = false;
  for (const d of devsOf(L)) { d.log = []; d.fails = []; d.stat = {}; d.start = X.runCfg ? X.runCfg(L, d.name) : null; d.saved = true; }
  (net.journal || []).forEach(([n, x, ago]) => { L.t = 600 - (ago || 0); emit(L, n, x); }); L.t = 599; bgRun(L, true); L.t = 600;
  for (const r of Object.values(L.R)) r.out.length = 0; L.quiet = false; L.ev = []; return L;
}
function loadCfg(L, n, cfg) {
  const S = X.iosSession(L, n); S.mode = 'conf'; S.priv = 15;
  for (const line of cfg.split('\n')) { const t = line.trim(); if (!t || t === '!') continue; const r = X.iosExec(S, line); if (r.out && /^%|\^/m.test(r.out) && !/^%(Warning|Portfast| Generating)/m.test(r.out)) (L.bootErr = L.bootErr || []).push(n + ' : ' + t + ' => ' + r.out.trim()); }
}
// le trafic de fond fait monter les compteurs ; au départ, « n » paquets sont déjà passés
function bgRun(L, first) { const q = L.quiet; for (const b of L.bg) { L.quiet = true; flow(L, b.from, b.dst, { pr: b.pr, dp: b.dp, sp: b.sp, src: b.s ? addr(b.s) : null, n: first ? b.n || 40 : Math.max(1, Math.round((b.n || 40) / 60)), bg: true }); } L.quiet = q; }
function snapshot(L) { return JSON.stringify({ v: 1, D: L.D, ev: L.ev, t: L.t, st: L.st, traffic: L.traffic }); }
function restore(spec, snap) {
  const L = createLab(spec); let s = snap; if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } } if (!s || s.v !== 1 || !s.D) return L;
  L.D = s.D; L.ev = s.ev || []; L.t = s.t || 0; L.st = s.st; L.traffic = s.traffic || L.traffic; X.seePw(L); L.quiet = true; compute(L); for (const r of Object.values(L.R)) r.out.length = 0; L.quiet = false; return L;
}

// ================================================================ interfaces, segments, ports
const isDev = d => !!d && (d.kind === 'rt' || d.kind === 'sw'), devsOf = L => Object.values(L.D).filter(isDev);
const segOf = (L, dn, ifn) => L.segs.find(s => s.ends.some(e => e.d === dn && e.i === ifn)) || null;
/* Où aboutit une machine ? { w: commutateur, p: port }, p = null pour l'interface de VLAN du commutateur lui-même. trail() rend les
   commutateurs traversés de x vers y, avec le port d'entrée et le port de sortie de chacun. */
const vlist = t => { const o = []; for (const p of String(t).split(',')) { const m = p.match(/^(\d+)(?:-(\d+))?$/); if (!m || +(m[2] || m[1]) > 4094) return null; for (let v = +m[1]; v <= +(m[2] || m[1]); v++) o.push(v); } return o; };
const vtxt = l => { const s = [...new Set(l)].sort((a, b) => a - b), o = []; for (let i = 0; i < s.length; i++) { let j = i; while (s[j + 1] === s[j] + 1) j++; o.push(j > i ? s[i] + '-' + s[j] : '' + s[i]); i = j; } return o.join(','); };
const locate = (s, n) => n in s.far && s.up ? { w: s.up.sw, p: s.far[n] } : { w: s.sw, p: s.port[n] || null };
function trail(s, x, y) {
  if (!s.sw) return []; const a = locate(s, x), b = locate(s, y); if (a.w === b.w) return [{ w: a.w, in: a.p, out: b.p }];
  return a.w === s.sw ? [{ w: s.sw, in: a.p, out: s.up.a }, { w: s.up.sw, in: s.up.b, out: b.p }] : [{ w: s.up.sw, in: a.p, out: s.up.b }, { w: s.sw, in: s.up.a, out: b.p }];
}
const portOk = (d, p, v) => { const i = d.ifs[p]; return !!i && !i.shut && !i.err && (i.trunk ? !i.allow || vlist(i.allow).includes(v) : i.vlan === v || i.voice === v); };
// port du commutateur où aboutit une machine : coupé, il isole la machine
function portUp(L, s, n) {
  if (!s.sw) return true; const a = locate(s, n), w = L.D[a.w]; if (a.p && !portOk(w, a.p, s.vlan)) return false;
  return !(n in s.far && s.up) || (portOk(L.D[s.sw], s.up.a, s.vlan) && portOk(L.D[s.up.sw], s.up.b, s.vlan));
}
const plugged = (L, dn, ifn) => L.segs.some(s => (s.sw === dn && Object.values(s.port).includes(ifn)) || (s.up && ((s.up.sw === dn && (s.up.b === ifn || Object.values(s.far).includes(ifn))) || (s.sw === dn && s.up.a === ifn))));
// machines branchées derrière un port, dans tous les VLAN ; un port montant n'en compte aucune
const behind = (L, dn, ifn) => L.segs.flatMap(s => s.ends.filter(e => { if (!s.sw) return false; const a = locate(s, e.d); return a.w === dn && a.p === ifn; }).map(e => ({ s, n: e.d, i: e.i })));
function ifUp(L, dn, ifn) {
  const d = L.D[dn], i = d.ifs[ifn]; if (!i || i.shut || i.err) return false; if (/^(Lo|Nu)/.test(ifn)) return true; if (i.l2) return plugged(L, dn, ifn);
  const s = segOf(L, dn, ifn); if (!s) return false; if (s.kind !== 'p2p') return portUp(L, s, dn); return s.ends.every(e => { const o = L.D[e.d]; return !isDev(o) || (o.ifs[e.i] && !o.ifs[e.i].shut); });
}
const ifState = (L, dn, ifn) => { const i = L.D[dn].ifs[ifn]; if (i.shut) return ['administratively down', 'down']; if (i.err) return ['down', 'down (err-disabled)']; return ifUp(L, dn, ifn) ? ['up', 'up'] : ['down', 'down']; };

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
/* entrée : { seq, act, pr, s, d, so, do, est, ic, log } ou { seq, rem }. Adresse : 'any', [adresse, masque générique] en IPv4,
   [adresse, longueur] en IPv6. Port : ['eq' | 'neq' | 'gt' | 'lt', n] ou ['range', a, b]. */
const PORTN = { www: 80, domain: 53, ntp: 123, smtp: 25, telnet: 23, tacacs: 49, bgp: 179, ftp: 21, 'ftp-data': 20, tftp: 69, isakmp: 500, syslog: 514, snmp: 161, snmptrap: 162, bootps: 67, bootpc: 68 };
const TCPN = ['www', 'domain', 'smtp', 'telnet', 'tacacs', 'bgp', 'ftp', 'ftp-data'], UDPN = ['domain', 'ntp', 'tftp', 'isakmp', 'syslog', 'snmp', 'snmptrap', 'bootps', 'bootpc'];
const portTxt = (pr, n) => (pr === 'tcp' ? TCPN : UDPN).find(k => PORTN[k] === n) || String(n);
const PRN = { icmp: 1, igmp: 2, tcp: 6, udp: 17, gre: 47, esp: 50, ahp: 51, eigrp: 88, ospf: 89 };
const IC4 = { echo: 8, 'echo-reply': 0, unreachable: 3, 'ttl-exceeded': 11, 'time-exceeded': 11, redirect: 5 };
const IC6 = { 'destination-unreachable': 1, 'packet-too-big': 2, 'time-exceeded': 3, 'parameter-problem': 4, 'echo-request': 128, 'echo-reply': 129, 'router-solicitation': 133, 'router-advertisement': 134, 'nd-ns': 135, 'nd-na': 136, redirect: 137 };
const opOk = (v, o) => !o || (o[0] === 'eq' ? v === o[1] : o[0] === 'neq' ? v !== o[1] : o[0] === 'gt' ? v > o[1] : o[0] === 'lt' ? v < o[1] : v >= o[1] && v <= o[2]);
const adOk = (ip, a) => a === 'any' || (isV6(a[0]) ? isV6(ip) && inNet(ip, a[0], a[1]) : !isV6(ip) && ((ip ^ a[0]) & ~a[1]) === 0);
function aceHit(L, d, e, p, std) {
  if (e.rem != null) return false; if (std) return adOk(p.s, e.s);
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
  if (!e) return isV6(p.s) && p.pr === 'icmp' && (p.ty === 135 || p.ty === 136); if (n && d.kind !== 'sw') { e.hits = (e.hits || 0) + n; if (e.log) aclLog(L, d, name, e, p, a.std, n); } return e.act === 'permit';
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
  const pi = s.sw && s.port[ra.from] && L.D[s.sw].ifs[s.port[ra.from]], w0 = s.sw && L.D[s.sw], rp = { pr: 'icmp', s: ra.ll, d: addr('ff02::1'), ty: 134 }; if (pi && (pi.in6 ? !agOk(L, w0, pi.in6, rp) : !X.vaclOk(L, w0, s.vlan, rp))) return 'pacl';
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
    else if (d.ra && !d.down && portUp(L, s, e.d) && !X.muted(L, s, e.d)) o.push({ from: e.d, ll: llOf(d.mac), pfx: [p6(d.ra.pfx)], pref: d.ra.pref || 'medium', rogue: true });
  }
  return o;
}
const hostSeg = (L, n) => segOf(L, n, 'eth0');
function hosts6(L) {
  const H = L.c.h6 = {}, all = Object.values(L.D).filter(d => d.kind === 'host' && d.v6);
  for (const h of all) H[h.name] = { ll: llOf(h.mac), a: h.a6 ? [h.a6] : [], gw: h.gw6 ? [{ ip: h.gw6, pref: 'medium', from: null }] : [], dns: h.dns, dh: null };
  for (const h of all) {
    if (h.a6) continue; const s = hostSeg(L, h.name), z = H[h.name]; if (!s || !portUp(L, s, h.name) || X.muted(L, s, h.name)) continue; const ras = rasOn(L, s).filter(r => r.from !== h.name && raOk(L, s, r) === true);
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
      if (!p || (p.role === 'switch' && p.trust)) continue; const d = L.D[e.d], port = s.port[e.d]; if (d.mute || d.down || X.muted(L, s, e.d)) continue; const h = L.c.h6[e.d], dev = isDev(d), i = dev && d.ifs[e.i], mac = dev ? ifMac(d, e.i) : d.mac, l = [];
      if (dev) { if (has6(i)) l.push(['ND', ifLL(d, e.i)], ...i.v6.map(x => ['ND', x.a])); if (i.ip != null) l.push(['ARP', i.ip]); } else { if (h) l.push(['ND', h.ll], ...h.a.map(a => [h.dh ? 'DH6' : 'ND', a])); if (d.ip != null) l.push(['ARP', d.ip]); }
      let k = 0; for (const [o, a] of l) { if (t.some(x => x.a === a && x.vlan === s.vlan)) continue; if (p.lim != null && k >= p.lim) { E.push({ sw: s.sw, port, f: 'lim', vlan: s.vlan, mac, a, pr: 'NDP::NS', n: e.d }); continue; } k++; t.push({ o, a, mac, ifn: port, vlan: s.vlan, pl: '00' + (o === 'DH6' ? 2 : p.trust ? 1 : 0) + (o === 'DH6' ? (p.trust ? '0' : '4') : p.trust ? '1' : '5'), st: 'REACHABLE' }); }
    }
    // une machine qui revendique l'adresse d'une autre
    for (const { e, p } of EN) {
      const d = L.D[e.d], a = d.steal; if (!a || d.down) continue; const b = t.find(x => x.a === a && x.vlan === s.vlan), port = s.port[e.d], own = b && b.ifn !== port;
      if (p && p.lvl !== 'glean' && !p.trust && own) E.push({ sw: s.sw, port, f: 'theft', vlan: s.vlan, mac: d.mac, a, pr: 'NDP::NA', n: e.d, b }); else { T[a] = e.d; if (p && b && b.o !== 'S') Object.assign(b, { mac: d.mac, ifn: port }); else if (p && !b) t.push({ o: 'ND', a, mac: d.mac, ifn: port, vlan: s.vlan, pl: '0005', st: 'REACHABLE' }); }
    }
    for (const r of rasOn(L, s)) { const v = raOk(L, s, r); if (v !== true && v !== 'pacl') E.push({ sw: s.sw, port: s.port[r.from], f: v, vlan: s.vlan, mac: isDev(L.D[r.from]) ? ifMac(L.D[r.from], s.ends.find(e => e.d === r.from).i) : L.D[r.from].mac, a: r.ll, pr: 'NDP::RA', n: r.from }); }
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
  L.c = { up: {}, rt: {}, nb: [], h6: {}, bind: {}, steal: {}, steal4: {}, fe: [], sat: {}, flt: {}, mut: {}, cp: {}, dh4: {} };
  const ups = () => { for (const d of devsOf(L)) for (const n of Object.keys(d.ifs)) L.c.up[d.name + '|' + n] = ifUp(L, d.name, n); };
  ups(); X.portPass(L); ups(); L.c.cp = X.copp(L);
  // une voisine tient si ses paquets passent les listes de l'interface, puis la classe de CoPP qui les reçoit
  const hold = (g, init) => [[g.a, g.b], [g.b, g.a]].every(([x, y]) => { if (!L.c.up[x.d + '|' + x.i] || !L.c.up[y.d + '|' + y.i]) return false; const p = X.adjPk(L, g, x, y, init), d = L.D[x.d], i = d.ifs[x.i]; return !!p && agOk(L, d, g.pr === 'ospfv3' ? i.in6 : i.in4, p) && !X.coppHit(L, d, p); });
  L.adj.forEach((g, k) => {
    let ok = hold(g, L.st.init[k] || g.a.d); if (!ok && g.pr === 'bgp') { const was = L.st.init[k] || g.a.d; L.st.init[k] = was === g.a.d ? g.b.d : g.a.d; L.c.cp = X.copp(L); ok = hold(g, L.st.init[k]); if (!ok) { L.st.init[k] = was; L.c.cp = X.copp(L); } }
    for (const [x, y] of [[g.a, g.b], [g.b, g.a]]) {
      const o = L.D[y.d], six = g.pr === 'ospfv3', ip = six ? has6(o.ifs[y.i]) ? ifLL(o, y.i) : null : o.ifs[y.i].ip, rid = o.ifs.Lo0 && o.ifs.Lo0.ip != null ? o.ifs.Lo0.ip : o.ifs[y.i].ip, key = g.pr + '|' + x.d + '|' + x.i, was = L.st.nb[key];
      L.c.nb.push({ d: x.d, i: x.i, nb: y.d, pr: g.pr, rid, ip, as: g.as ? g.as[y === g.b ? 1 : 0] : null, my: g.as ? g.as[y === g.b ? 0 : 1] : null, up: ok }); if (!L.boot && was != null && was !== ok) { nbLog(L, x, g, rid, ip, ok); L.st.at[key] = L.t; } L.st.nb[key] = ok;
    }
  });
  for (const d of devsOf(L)) L.c.rt[d.name] = routesOf(L, d); X.dhcpPass(L); X.arpPass(L); hosts6(L); bindings(L); X.phones(L);
}
function nbLog(L, x, g, rid, ip, up) {
  if (g.pr === 'bgp') { if (!up) emit(L, x.d, `%BGP-3-NOTIFICATION: sent to neighbor ${n2ip(ip)} 4/0 (hold time expired) 0 bytes`); emit(L, x.d, `%BGP-5-ADJCHANGE: neighbor ${n2ip(ip)} ${up ? 'Up' : 'Down BGP Notification sent'}`); return; }
  emit(L, x.d, `${g.pr === 'ospf' ? '%OSPF' : '%OSPFv3'}-5-ADJCHG: Process 1, ${g.pr === 'ospf' ? '' : 'IPv6, '}Nbr ${n2ip(rid)} on ${longIf(x.i)} from ${up ? 'LOADING to FULL, Loading Done' : 'FULL to DOWN, Neighbor Down: Dead timer expired'}`);
}
function tick(L, ms) {
  const t0 = L.t; L.t += Math.min(5000, ms || 1000) / 1000; let ch = false;
  for (const d of devsOf(L)) for (const [n, i] of Object.entries(d.ifs)) if (i.err && d.erc.c.includes(i.err) && L.t - i.errAt >= d.erc.t) { emit(L, d.name, `%PM-4-ERR_RECOVER: Attempting to recover from ${i.err} err-disable state on ${n}`); i.err = null; ch = true; }
  if (ch || Math.floor(L.t / 15) !== Math.floor(t0 / 15)) { X.settle(L); bgRun(L); compute(L); return true; } return false;
}

// ================================================================ acheminement paquet par paquet
function owners(L, s, a, not) {
  const T4 = L.c.steal4 && L.c.steal4[s.id + '|' + a]; if (T4 && T4 !== not) return [{ d: T4, i: 'eth0' }];
  if (L.c.steal[a] && s.ends.some(e => e.d === L.c.steal[a]) && L.c.steal[a] !== not) return [{ d: L.c.steal[a], i: 'eth0' }];
  return s.ends.filter(e => { const o = L.D[e.d]; if (e.d === not || !portUp(L, s, e.d)) return false; if (!isDev(o)) return isV6(a) ? !!L.c.h6[e.d] && (L.c.h6[e.d].a.includes(a) || L.c.h6[e.d].ll === a) : o.ip === a; const i = o.ifs[e.i]; return L.c.up[e.d + '|' + e.i] && (isV6(a) ? i.v6.some(x => x.a === a) || (has6(i) && ifLL(o, e.i) === a) : i.ip === a); });
}
/* une étape sur un segment : source guard du port, puis, en IPv6, la découverte de voisins. NS chez la cible, NA chez l'émetteur : les
   listes en entrée des deux côtés peuvent les refuser. */
function hop(L, s, at, ifn, nh, p, n) {
  if (!s || !portUp(L, s, at)) return { why: 'nolink' }; if (s.sw && L.c.sat[s.id]) return { why: 'storm' }; if (X.muted(L, s, at)) return { why: 'ps', port: s.port[at], sw: s.sw }; const D = L.D[at], o = owners(L, s, nh, at)[0]; if (!o || X.muted(L, s, o.d)) return { why: 'noarp' };
  if (s.sw && !isV6(nh)) { const a = X.arpPath(L, s, at, o.d, D.kind === 'host' ? D.ip : D.ifs[ifn].ip) || X.arpPath(L, s, o.d, at, nh); if (a) return Object.assign({ why: 'dai' }, a); }
  if (isV6(nh)) {
    const T = L.D[o.d], F = (x, y, k) => s.sw ? X.l2ok(L, s, x, y, k, n) : null, me = isDev(D) ? ifLL(D, ifn) : isLL(nh) ? L.c.h6[at].ll : L.c.h6[at].a.includes(p.s) ? p.s : L.c.h6[at].ll, dbg = (d, x) => { if (n && d.dbg && d.dbg.nd) emit(L, d.name, 'ICMPv6-ND: ' + x, true); };
    { const b = F(at, o.d, { pr: 'icmp', s: me, d: nh, ty: 135 }) || F(o.d, at, { pr: 'icmp', s: nh, d: me, ty: 136 }); if (b) return { why: 'nd', nd: 'L2', by: at }; if (isDev(T) && X.coppHit(L, T, { pr: 'icmp', s: me, d: nh, ty: 135 })) return { why: 'nd', nd: 'NS', by: o.d }; }
    dbg(D, `Sending NS for ${f6(nh)} on ${longIf(ifn || '')}`); if (isDev(T) && !agOk(L, T, T.ifs[o.i].in6, { pr: 'icmp', s: me, d: nh, ty: 135 }, n)) return { why: 'nd', nd: 'NS', by: o.d }; dbg(T, `Received NS for ${f6(nh)} on ${longIf(o.i)} from ${f6(me)}`);
    if (isDev(D) && !agOk(L, D, D.ifs[ifn].in6, { pr: 'icmp', s: nh, d: me, ty: 136 }, n)) { dbg(D, `INCMP deleted: ${f6(nh)}`); return { why: 'nd', nd: 'NA', by: at }; } dbg(D, `Received NA for ${f6(nh)} on ${longIf(ifn || '')} from ${f6(nh)}`);
  }
  if (!sgOk(L, s, at, p)) return { why: 'sg', port: s.port[at], sw: s.sw }; if (s.sw) { const b = X.l2ok(L, s, at, o.d, p, n); if (b) return b; } return { o, skip: X.skipRacl(L, s, at, o.d, p) };
}
function walk(L, from, p, n) {
  let at = from, inIf = null, skip = false; const hops = [], six = isV6(p.d), fail = (why, x) => Object.assign({ ok: false, at, why, hops, inIf }, x);
  for (let k = 0; k < 16; k++) {
    const node = L.D[at]; let r;
    if (node.kind === 'host') {
      if (k) { const h = L.c.h6[at], t4 = !six && Object.values(L.c.steal4).includes(at), mine = six ? h && (h.a.includes(p.d) || h.ll === p.d) || L.c.steal[p.d] === at : node.ip === p.d || t4; return mine ? { ok: true, at, hops: hops.concat({ n: at, ip: p.d }), thief: t4 || L.c.steal[p.d] === at } : fail('trou'); }
      const h = L.c.h6[at], on = six ? isLL(p.d) || (h && h.a.some(a => inNet(p.d, a, 64))) : node.l != null && inNet(p.d, node.ip, node.l), nh = on ? p.d : six ? h && h.gw[0] && h.gw[0].ip : node.gw; if (nh == null) return fail('nogw');
      r = hop(L, hostSeg(L, at), at, null, nh, p, n); if (r.why) return fail(r.why, Object.assign({ self: true }, r)); at = r.o.d; inIf = r.o.i; skip = r.skip; continue;
    }
    const i = inIf && node.ifs[inIf], by = i ? six ? (i.v6[0] ? i.v6[0].a : ifLL(node, inIf)) : i.ip : null;
    if (i) {
      const ag = six ? i.in6 : i.in4, unr = six ? i.unr6 : i.unr; if (!skip && !agOk(L, node, ag, p, n)) return fail('acl', { acl: ag, dir: 'in', by, unr }); if (!rpfOk(L, node, inIf, p, n)) return fail('urpf', { by, ver: rpfCheck(L, node, inIf, p) }); hops.push({ n: at, ip: by });
    }
    if (Object.entries(node.ifs).some(([z, x]) => L.c.up[at + '|' + z] && (six ? x.v6.some(y => y.a === p.d) || (has6(x) && isLL(p.d) && ifLL(node, z) === p.d) : x.ip === p.d))) { if (at !== from && X.coppHit(L, node, p)) return fail('copp'); if (at !== from && !X.mppOk(L, node, inIf, p)) return fail('mpp'); return { ok: true, at, hops, local: true, inIf }; }
    if (six && i && !node.r6) return fail('noroute', { by, unr: false }); const rt = isLL(p.d) ? p.oif ? { ifn: p.oif, nh: null } : null : lookup(L, node, p.d); if (!rt) return fail('noroute', { by, unr: true }); if (rt.ifn === 'Nu0') return fail('null', { by, unr: true }); const o = node.ifs[rt.ifn];
    if (six && p.big && i && o.mtu6 < 1500) { const b = walk(L, at, { pr: 'icmp', s: by, d: p.s, ty: 2 }, n); if (!b.ok) return fail('mtu', { by, ptb: b }); }
    // une liste en sortie ne filtre pas les paquets créés par le routeur lui-même
    const ag = six ? o.out6 : o.out4; if (i && !agOk(L, node, ag, p, n)) return fail('acl', { acl: ag, dir: 'out', by, unr: six ? i.unr6 : i.unr });
    r = hop(L, segOf(L, at, rt.ifn), at, rt.ifn, rt.nh != null ? rt.nh : p.d, p, n); if (r.why) return fail(r.why, Object.assign({ by, unr: true, out: rt.ifn }, r, { by })); at = r.o.d; inIf = r.o.i; skip = r.skip;
  }
  return fail('ttl');
}
function srcOf(L, dn, dst, ifn) {
  const d = L.D[dn], six = isV6(dst); if (d.kind === 'host') { if (!six) return d.ip; const h = L.c.h6[dn]; if (!h) return null; return isLL(dst) ? h.ll : h.a.find(a => h.gw[0] && h.gw[0].from && L.D[h.gw[0].from].ra ? inNet(a, p6(L.D[h.gw[0].from].ra.pfx), 64) : true) || h.a[0] || null; }
  const r = ifn ? { ifn } : lookup(L, d, dst); if (!r || !d.ifs[r.ifn] || !L.c.up[dn + '|' + r.ifn]) return null; const i = d.ifs[r.ifn]; return six ? i.v6[0] && !isLL(dst) ? i.v6[0].a : has6(i) ? ifLL(d, r.ifn) : null : i.ip;
}
/* aller puis retour. o = { pr, dp, sp, src, n : paquets à compter (0 = essai à blanc), big : la réponse porte de gros paquets } */
function flow(L, from, dst, o = {}) {
  dst = typeof dst === 'string' && !/^[0-9a-f]{32}$/.test(dst) ? addr(dst) : dst; const pr = o.pr || 'icmp', n = o.n == null ? 1 : o.n, six = isV6(dst), src = o.src != null ? o.src : srcOf(L, from, dst); if (src == null) return { ok: false, why: L.D[from].kind === 'host' ? 'noaddr' : 'noroute', hops: [], way: 'aller' };
  const sp = o.sp || 49152 + hash(from + txt(dst) + (o.dp || '')) % 9000, p = { pr, s: src, d: dst, sp: pr === 'icmp' ? 0 : sp, dp: pr === 'icmp' ? 0 : o.dp, ty: six ? 128 : 8, ack: false, oif: o.oif }, a = walk(L, from, p, n); if (!a.ok) return Object.assign(a, { way: 'aller', src }); const T = L.D[a.at];
  if (n && T.kind === 'host' && pr !== 'icmp') { T.seen.push({ s: txt(src).toLowerCase(), d: lin(dst), pr, sp, dp: o.dp, n }); if (T.seen.length > 20) T.seen.shift(); }
  if (a.thief) return Object.assign(a, { ok: false, why: 'vol', way: 'aller', src }); if (pr !== 'icmp') { const v = X.service(L, a.at, pr, o.dp, src, n); if (v !== true) return Object.assign(a, { ok: false, why: v, way: 'aller', src }); } const q = { pr, s: dst, d: src, sp: p.dp, dp: p.sp, ty: six ? 129 : 0, ack: pr === 'tcp', oif: a.inIf }, b = walk(L, a.at, q, n);
  if (!b.ok) return Object.assign({}, b, { ok: false, way: 'retour', unr: false, hops: a.hops, at: a.at, stop: b.at, src }); if (b.at !== from) return { ok: false, way: 'retour', why: 'usurpe', hops: a.hops, at: a.at, src };
  if (o.big && six) { const g = walk(L, a.at, Object.assign({}, q, { big: true }), 0); if (!g.ok) return { ok: true, data: false, why: g.why, ptb: g.ptb, hops: a.hops, at: a.at, src }; } return { ok: true, data: true, hops: a.hops, at: a.at, back: b.hops, local: !!a.local, src };
}
// résolution d'un nom : sans serveur DNS déclaré, la machine lit son fichier hosts ; sinon le serveur DNS de la machine doit répondre ; un faux serveur rend une fausse zone
function resolve(L, from, name) {
  const h = L.D[from], z = L.c.h6[from], dns = z && z.dns != null ? z.dns : h.dns; if (dns == null) { const e = L.names[name]; return e ? { a4: e[0] ? ip2n(e[0]) : null, a6: e[1] ? p6(e[1]) : null, dns: null } : { why: 'nx', dns: null }; } const r = flow(L, from, dns, { pr: 'udp', dp: 53 }); if (!r.ok) return { why: 'timeout', dns, r }; const S = L.D[r.at], e = (S.zone || L.names)[name];
  return e ? { a4: e[0] ? ip2n(e[0]) : null, a6: e[1] ? p6(e[1]) : null, dns, by: r.at } : { why: 'nx', dns };
}

// ================================================================ lecture seule pour les objectifs, exports
const api = {
  D: (L, n) => L.D[n], addr, txt,
  // essais sans effet de bord sur les compteurs, les journaux, les coupures de port ni l'horloge
  try: (L, f) => { const K = ['D', 'c', 'quiet', 'R', 'ev', 'st', 'traffic', 'lt', 'sn', 't', 'off'], k = K.map(x => L[x]); L.D = clone(L.D); L.st = clone(L.st); L.traffic = clone(L.traffic); L.quiet = true; L.R = {}; L.ev = L.ev.slice(); try { compute(L); return f(L); } finally { K.forEach((x, i) => { L[x] = k[i]; }); } },
  // « et si… » : modifie une copie, recalcule, puis évalue
  what: (L, m, f) => api.try(L, M => { m(M); compute(M); return f(M); }),
  flow: (L, from, dst, pr, dp, o = {}) => api.try(L, M => flow(M, from, dst, Object.assign({ pr: pr || 'icmp', dp, n: 0 }, o, { src: o.src ? addr(o.src) : null }))),
  ok: (L, from, dst, pr, dp, o) => { const r = api.flow(L, from, dst, pr, dp, o); return r.ok && r.data !== false; },
  // un paquet à source usurpée arrive-t-il à destination ? on regarde l'aller seul
  spoof: (L, from, src, dst, pr = 'tcp', dp = 443) => api.try(L, M => walk(M, from, { pr, s: addr(src), d: addr(dst), sp: 50000, dp, ty: 8, ack: false }, 0)),
  // une machine jette son bail et recommence : obtient-elle une adresse, et de qui ?
  lease: (L, h) => api.try(L, M => { delete M.st.l4[h]; compute(M); return M.st.l4[h] || null; }),
  // machine de plus derrière un port (un petit commutateur caché sous le bureau, par exemple)
  plug: (L, seg, h, o, port, f) => api.try(L, M => { const s = M.segs.find(x => x.id === seg), k = M.segs; M.D[h] = Object.assign({ svc: [], role: '', kind: 'host', name: h, dh4: o.ip === 'dhcp', ip: null, l: null, gw: null, mac: macOf(h), a6: null, l6: 64, gw6: null, dns: null, steal: null, steal4: null, down: false, seen: [], auth: [], acct: [] }, o, o.ip && o.ip !== 'dhcp' ? { ip: cidr(o.ip).a, l: cidr(o.ip).l } : { ip: null }, o.gw ? { gw: ip2n(o.gw) } : {}, o.steal4 ? { steal4: ip2n(o.steal4) } : {}, o.steal ? { steal: p6(o.steal) } : {}); M.segs = k.map(x => x === s ? Object.assign({}, s, { ends: s.ends.concat({ d: h, i: 'eth0' }), port: Object.assign({}, s.port, { [h]: port }) }) : x); try { compute(M); return f(M); } finally { M.segs = k; } }),
  nb: (L, dev, pr) => L.c.nb.filter(n => n.d === dev && n.up && (!pr || n.pr === pr)).length,
  acl: (L, dev, name, p) => aclEval(L, L.D[dev], name, Object.assign({ pr: 'tcp', sp: 50000, dp: 0, ty: 8 }, p, { s: addr(p.s), d: addr(p.d) })),
  bind: (L, sw, a) => (L.c.bind[sw] || []).find(b => b.a === addr(a)) || null, sb: (L, sw, h) => L.D[sw].sb.find(b => b.h === h) || null, h6: (L, n) => L.c.h6[n], resolve: (L, from, n) => api.try(L, M => resolve(M, from, n)),
  // connexion SSH essayée de bout en bout
  ssh: (L, from, ip, user, pw, o = {}) => api.try(L, M => { const r = flow(M, from, ip, { pr: 'tcp', dp: o.kind === 'telnet' ? 23 : 22, n: 0 }); if (!r.ok || !isDev(M.D[r.at])) return { ok: false, net: r.why || 'autre' }; const d = M.D[r.at], v = X.freeVty(d), x = X.login(M, { d: r.at, kind: 'ssh', v, user, pw, from, src: r.src }); x.cmd = c => api.try(L, N => X.cmdAuthor(N, N.D[r.at], { user, line: 'vty', v }, c, 15, false)); return x; }),
  con: (L, dev, user, pw) => api.try(L, M => X.login(M, { d: dev, kind: 'con', user, pw })),
  cp: (L, dev) => L.c.cp[dev], loss: (L, dev, n) => { const f = L.c.cp[dev].fl.find(z => z.n === n); return f ? f.loss : 1; }, cpu: (L, dev) => L.c.cp[dev].cpu,
  ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))), saved: (L, ...n) => n.every(x => L.D[x].saved), quiet: (L, ...n) => n.every(x => !Object.values(L.D[x].dbg).some(Boolean)),
};
const mgmt = d => { const i = d.ifs.Lo0 && d.ifs.Lo0.ip != null ? d.ifs.Lo0 : d.ifs.Vl99 || Object.values(d.ifs).find(x => x.ip != null); return i && i.ip != null ? i.ip : null; };
Object.assign(X, { HW, HOSTS, createLab, snapshot, restore, tick, compute, api, emit, ev, flow, walk, lookup, lookupAll, segOf, hostSeg, owners, hop, aclEval, aceFor, agOk, rpfCheck, ifState, mkIf, devsOf, isDev, mgmt, macOf, ifMac, ifLL, has6, portUp, polOf, DEF, resolve, srcOf, fhsCount, rasOn, raOk,
  locate, trail, behind, plugged, vlist, vtxt, PORTN, PRN, IC4, IC6, portTxt, fmtClock, hostDate, zoneOf, trueMs, hour, DAY, DAYL, MON, MONL, ip2n, n2ip, p6, f6, l6, net6, isV6, isLL, isMc, addr, txt, lin, netOf, inNet, maskOf, lenOf, isMask, cidr, normIf, longIf, ifSort, hms, pad, lpad, two, clone, hash, llOf });
})(typeof window !== 'undefined' ? window : globalThis);

// ======================================================================================================================
// Le port d'accès en IPv4 : port security, storm control, DHCP snooping et option 82, ARP inspection, source guard, listes de couche 2
// ======================================================================================================================
(function (G) {
'use strict';
const X = G.CSC, { emit, devsOf, isDev, locate, trail, behind, plugged, portUp, hostSeg, segOf, ifMac, agOk, aceFor, isV6, n2ip, ip2n, longIf, hash, netOf } = X;
const macAt = (L, s, n) => { const d = L.D[n], e = s.ends.find(z => z.d === n); return isDev(d) ? e ? ifMac(d, e.i) : d.mac : d.mac; };
const muted = (L, s, n) => !!s.sw && !!L.c.mut[n + '|' + s.id], rtMac = (L, d, i) => ifMac(d, i);
// un évènement répété n'est journalisé qu'à son apparition
const once = (L, k, on, f) => { if (on && !L.st.sec[k]) { L.st.sec[k] = L.t || 1; if (!L.boot) f(); } else if (!on) delete L.st.sec[k]; };
function errDis(L, w, p, why, lines) { const i = w.ifs[p]; if (i.err) return; lines.forEach(x => emit(L, w.name, x)); emit(L, w.name, `%PM-4-ERR_DISABLE: ${why} error detected on ${p}, putting ${p} in err-disable state`); emit(L, w.name, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(p)}, changed state to down`); i.err = why; i.errAt = L.t; X.ev(L, 'err', { d: w.name, p, why }); }

// ================================================================ ce que le port compte : adresses MAC, ARP, DHCP, diffusion
// machines dont le trafic entre par ce port, y compris à travers un trunk entre deux commutateurs
const crowd = (L, dn, p) => behind(L, dn, p).concat(L.segs.filter(s => s.up).flatMap(s => s.ends.filter(e => { const w = locate(s, e.d).w; return (s.up.sw === dn && s.up.b === p && w === s.sw) || (s.sw === dn && s.up.a === p && w === s.up.sw); }).map(e => ({ s, n: e.d, i: e.i }))));
const PPS = 14880, pct = (q, v) => q.unit === 'pps' ? v / PPS : q.unit === 'bps' ? v / 1e7 : v; // 1 % d'un lien à 1 Gbit/s
function portPass(L) {
  const raw = {};
  for (const w of devsOf(L)) {
    if (w.kind !== 'sw') continue;
    for (const [p, i] of Object.entries(w.ifs)) {
      if (!i.l2) continue; if (i.shut || i.err || !plugged(L, w.name, p)) { i.ps.dyn = []; if (i.shut) for (const k of Object.keys(L.st.sec)) if (k.startsWith(w.name + '|' + p + '|')) delete L.st.sec[k]; continue; }
      const on = behind(L, w.name, p).filter(x => !L.D[x.n].down && (i.vlan === x.s.vlan || i.voice === x.s.vlan)), K = w.name + '|' + p + '|';
      if (i.ps.on) {
        const seen = on.flatMap(x => [{ m: macAt(L, x.s, x.n), v: x.s.vlan, n: x.n, s: x.s }, ...(L.D[x.n].extra ? Array.from({ length: L.D[x.n].extra }, (_, k) => ({ m: X.macOf(x.n + k), v: x.s.vlan, n: null })) : [])]), old = (i.ps.dyn || []).filter(z => seen.some(y => y.m === z.m && y.v === z.v)); i.ps.dyn = old; const has = z => i.ps.macs.some(y => y.m === z.m) || i.ps.dyn.some(y => y.m === z.m && y.v === z.v); let bad = null, nb = 0;
        for (const z of seen) { if (has(z)) continue; const other = Object.entries(w.ifs).find(([q, j]) => q !== p && j.ps && j.ps.on && j.ps.macs.some(y => y.m === z.m)); if (!other && i.ps.macs.length + i.ps.dyn.length < i.ps.max) { (i.ps.sticky ? i.ps.macs : i.ps.dyn).push(i.ps.sticky ? { m: z.m, v: z.v, st: true } : { m: z.m, v: z.v }); continue; } bad = bad || z; nb++; if (i.ps.viol !== 'shutdown' && z.n) L.c.mut[z.n + '|' + z.s.id] = true; }
        if (bad) { i.ps.last = bad.m + ':' + bad.v; const say = `%PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address ${bad.m} on port ${longIf(p)}.`; if (i.ps.viol === 'shutdown') { i.ps.n = 1; errDis(L, w, p, 'psecure-violation', [say]); i.ps.dyn = []; continue; } if (i.ps.viol === 'restrict') i.ps.n0 = i.ps.n0 || L.t || 1; once(L, K + 'ps', true, () => { if (i.ps.viol === 'restrict') emit(L, w.name, say); }); } else { once(L, K + 'ps', false); if (i.ps.n0) { i.ps.n = viol(L, i); i.ps.n0 = null; } }
      }
      const all = crowd(L, w.name, p), arp = all.filter(x => w.dai.vl.includes(x.s.vlan)).reduce((a, x) => a + (L.D[x.n].arp || 1), 0), al = i.daiR != null ? i.daiR : i.daiT ? Infinity : 15;
      if (arp > al) { errDis(L, w, p, 'arp-inspection', [`%SW_DAI-4-PACKET_RATE_EXCEEDED: ${Math.floor(al) + 1} packets received in ${Math.round(1000 * al / arp)} milliseconds on ${p}.`]); continue; }
      const dh = w.sn.on ? all.filter(x => w.sn.vl.includes(x.s.vlan)).reduce((a, x) => a + (L.D[x.n].dhr || (L.D[x.n].dh4 ? 1 : 0)), 0) : 0; if (i.snR != null && dh > i.snR) { errDis(L, w, p, 'dhcp-rate-limit', [`%DHCP_SNOOPING-4-DHCP_SNOOPING_ERRDISABLE_WARNING: DHCP Snooping received ${dh} DHCP packets on interface ${p}`]); continue; }
      let b = on.reduce((a, x) => a + (L.D[x.n].bcast || 0.05), 0); const q = i.storm.bc, hot = q && b >= pct(q, q.u);
      if (hot && i.storm.act === 'shutdown') { errDis(L, w, p, 'storm-control', [`%STORM_CONTROL-3-SHUTDOWN: A packet storm was detected on ${p}. The interface has been disabled.`]); continue; }
      once(L, K + 'st', !!hot, () => emit(L, w.name, `%STORM_CONTROL-3-FILTERED: A Broadcast storm detected on ${p}. A packet filter action has been applied on the interface.`)); i.bnow = b; if (hot) { L.c.flt[w.name + '|' + p] = true; b = pct(q, q.u); }
      for (const s of new Set(on.map(x => x.s))) raw[s.id] = (raw[s.id] || 0) + b;
    }
  }
  for (const [k, v] of Object.entries(raw)) if (v >= 20) L.c.sat[k] = v;
}
const viol = (L, i) => i.ps.n + (i.ps.n0 ? 1 + Math.floor((L.t - i.ps.n0) / 5) : 0);

// ================================================================ listes de port et carte de VLAN
/* Une séquence sans « match » concerne tout. Un paquet d'une famille citée par la carte, mais reconnu par aucune séquence, est jeté ; une
   famille que la carte ne cite pas passe. Un « deny » dans la liste veut dire « pas concerné ». L'ARP n'est jamais filtré. */
function vaclOk(L, w, vlan, p) {
  const nm = w.vf[vlan], m = nm && w.vam[nm]; if (!m) return true; const six = isV6(p.s); let cited = false;
  for (const q of Object.keys(m).map(Number).sort((a, b) => a - b)) { const z = m[q], mine = six ? z.m6 : z.m4; if (!z.m4.length && !z.m6.length) return z.act !== 'drop'; if (!mine.length) continue; cited = true; if (mine.some(n => { const e = aceFor(L, w, n, p); return !!e && e.act === 'permit'; })) return z.act !== 'drop'; }
  return !cited;
}
const isDhcp = p => p.pr === 'udp' && !isV6(p.s) && (p.dp === 67 || p.dp === 68);
/* La trame de x vers y franchit-elle chaque commutateur ? Sur un port qui porte une liste, cette liste décide seule : ni la carte de VLAN ni la
   liste routée en entrée ne voient le paquet (règle de priorité du Catalyst 9300). */
function l2ok(L, s, x, y, p) {
  for (const t of trail(s, x, y)) {
    const w = L.D[t.w], six = isV6(p.s), i = t.in && w.ifs[t.in], o = t.out && w.ifs[t.out], at = { port: t.in, sw: t.w };
    if (i && i.vs && !six && !isDhcp(p) && !sbFind(w, s.vlan, p.s, i.vs.mac ? macAt(L, s, x) : null, t.in)) return Object.assign({ why: 'ipsg' }, at);
    const a = i && (six ? i.in6 : i.in4); if (a) { if (!agOk(L, w, a, p)) return Object.assign({ why: 'pacl', acl: a }, at); } else if (!vaclOk(L, w, s.vlan, p)) return Object.assign({ why: 'vacl', acl: w.vf[s.vlan] }, at);
    const b = o && (six ? o.out6 : o.out4); if (b && !agOk(L, w, b, p)) return { why: 'pacl', acl: b, port: t.out, sw: t.w };
  }
  return null;
}
function skipRacl(L, s, x, y, p) { if (!s.sw || L.D[y].kind !== 'sw') return false; const t = trail(s, x, y).pop(), i = t.w === y && t.in && L.D[y].ifs[t.in]; return !!i && !!(isV6(p.s) ? i.in6 : i.in4); }

// ================================================================ table de liaisons IPv4, ARP inspection
const sbFind = (w, v, ip, mac, p) => w.sb.concat(w.sbs).find(b => b.ip === ip && b.vlan === v && (!mac || b.mac === mac) && (!p || b.ifn === p));
// true, ou la raison du refus : 'acl' (liste ARP), 'dhcp' (aucune liaison)
function arpChk(w, p, v, ip, mac) {
  if (!p || !w.dai.vl.includes(v) || w.ifs[p].daiT) return true; const f = w.dai.filt[v];
  if (f) { const e = (w.arpacl[f.n] || []).find(z => (z.ip === 'any' || z.ip === ip) && (z.mac === 'any' || z.mac === mac)); if (e) return e.act === 'permit' || 'acl'; if (f.st) return 'acl'; } return sbFind(w, v, ip, mac) ? true : 'dhcp';
}
function arpPath(L, s, x, y, ip) { const m = macAt(L, s, x); for (const t of trail(s, x, y)) { const v = arpChk(L.D[t.w], t.in, s.vlan, ip, m); if (v !== true) return { port: t.in, sw: t.w, r: v, who: x }; } return null; }
function arpPass(L) {
  for (const s of L.segs) {
    if (!s.sw) continue; const gw = s.ends.find(e => isDev(L.D[e.d]));
    for (const e of s.ends) {
      const d = L.D[e.d]; if (d.down || !portUp(L, s, e.d) || muted(L, s, e.d)) continue; const a = locate(s, e.d), w = L.D[a.w], mac = macAt(L, s, e.d), ip = isDev(d) ? d.ifs[e.i].ip : d.ip, to = gw && gw.d !== e.d ? gw.d : (s.ends.find(z => z.d !== e.d) || e).d;
      for (const [who, q] of [['own', ip], ['vol', d.steal4]]) {
        if (q == null) continue; const v = arpPath(L, s, e.d, to, q), sw = v ? L.D[v.sw] : w, k = `${e.d}|${s.id}|arp${who}`; if (who === 'vol' && !v) L.c.steal4[s.id + '|' + q] = e.d;
        if (v) { const z = sw.daiN[s.vlan] ||= { d: 0, a: 0 }; if (!L.st.sec[k]) z[v.r === 'acl' ? 'a' : 'd'] += L.boot ? 34 : 1; }
        once(L, k, !!v, () => emit(L, sw.name, `%SW_DAI-4-${v.r === 'acl' ? 'ACL' : 'DHCP_SNOOPING'}_DENY: 1 Invalid ARPs (${who === 'vol' ? 'Res' : 'Req'}) on ${v.port}, vlan ${s.vlan}.([${mac}/${n2ip(q)}/0000.0000.0000/${n2ip(gw && L.D[gw.d].ifs[gw.i].ip != null ? L.D[gw.d].ifs[gw.i].ip : q)}/${X.fmtClock(L, sw).replace(/\.\d+/, '')}])`));
        if (v) L.c.arpKo = (L.c.arpKo || []).concat({ sw: v.sw, port: v.port, vlan: s.vlan, mac, ip: q, r: v.r, n: e.d });
      }
    }
  }
}

// ================================================================ DHCPv4 : diffusion, snooping, option 82, relais, serveur
const snOn = (w, v) => w.sn.on && w.sn.vl.includes(v);
/* Le client diffuse un DISCOVER. Chaque commutateur qui surveille le VLAN ne le transmet que vers ses ports de confiance ; le premier y
   ajoute l'option 82 ; un second commutateur, ou un relais, refuse une option 82 déjà présente avec giaddr nul, sauf avis contraire. */
function ask(L, h, s, c, srv) {
  const q = { pr: 'udp', s: 0, d: 0xffffffff, sp: 68, dp: 67, ty: 0 }, F = trail(s, h.name, c.d), bind = []; let o82 = null; const no = (why, sw, port) => ({ ok: false, why, sw, port, c: c.d });
  for (const t of F) {
    const w = L.D[t.w], i = t.in && w.ifs[t.in], a = i && i.in4; if (a ? !agOk(L, w, a, q) : !vaclOk(L, w, s.vlan, q)) return no('acl', t.w, t.in);
    if (snOn(w, s.vlan)) { if (i && !i.snT) { if (o82 && !w.sn.allow) return no('o82', t.w, t.in); bind.push([w, t.in]); if (w.sn.o82 && !o82) o82 = t.w; } if (t.out && !w.ifs[t.out].snT) return no('untrust', t.w, t.out); }
  }
  const D = L.D[c.d], dev = isDev(D), ci = dev && D.ifs[c.i]; let r;
  if (dev) {
    if (!agOk(L, D, X.skipRacl(L, s, h.name, c.d, q) ? null : ci.in4, q)) return no('racl', c.d, c.i); if (o82 && o82 !== c.d && !ci.relT && !D.relAll) return no('relay82', c.d, c.i);
    const o = ci.help.map(ip => [ip, X.flow(L, c.d, ip, { pr: 'udp', dp: 67, sp: 67, src: ci.ip, n: 0 })]), g = o.find(([, f]) => f.ok), S = g && L.D[g[1].at]; if (!g) return no(ci.help.length ? 'server' : 'nohelper', c.d, c.i); if (!S.pool4 || !S.pool4[h.name]) return no('nopool', S.name);
    r = { ip: ip2n(S.pool4[h.name]), l: ci.l, gw: ci.ip, dns: S.pool4.dns ? ip2n(S.pool4.dns) : null, from: S.name, via: c.d };
  } else { const z = D.dhcp4; r = { ip: ip2n(z.ip), l: z.l || 24, gw: ip2n(z.gw), dns: z.dns ? ip2n(z.dns) : null, from: c.d, via: c.d }; }
  const b = { pr: 'udp', s: dev ? ci.ip : D.ip != null ? D.ip : r.gw, d: 0xffffffff, sp: 67, dp: 68, ty: 0 };
  for (const t of trail(s, c.d, h.name)) { const w = L.D[t.w], i = t.in && w.ifs[t.in], o = t.out && w.ifs[t.out]; if (snOn(w, s.vlan) && i && !i.snT) return no('offer', t.w, t.in); if (i && i.in4 ? !agOk(L, w, i.in4, b) : !vaclOk(L, w, s.vlan, b)) return no('acl', t.w, t.in); if (o && o.out4 && !agOk(L, w, o.out4, b)) return no('acl', t.w, t.out); }
  return Object.assign({ ok: true, o82, bind }, r);
}
function dhcp4(L, h) {
  const s = hostSeg(L, h.name); if (!s || !portUp(L, s, h.name) || muted(L, s, h.name)) return { ok: false, why: 'link' }; if (L.c.sat[s.id]) return { ok: false, why: 'storm' }; if (s.sw) { const a = locate(s, h.name); if (L.c.flt[a.w + '|' + a.p]) return { ok: false, why: 'filtered', sw: a.w, port: a.p }; }
  const C = s.ends.filter(e => e.d !== h.name && portUp(L, s, e.d) && !muted(L, s, e.d) && (isDev(L.D[e.d]) ? L.c.up[e.d + '|' + e.i] && L.D[e.d].ifs[e.i].ip != null : L.D[e.d].dhcp4 && !L.D[e.d].down)).sort((a, b) => isDev(L.D[a.d]) - isDev(L.D[b.d])); let ko = { ok: false, why: 'nobody' };
  for (const c of C) { const r = ask(L, h, s, c); if (r.ok) return r; if (ko.why === 'nobody' || isDev(L.D[c.d])) ko = r; } return ko;
}
function grant(L, h, r) {
  const s = hostSeg(L, h.name), l = { ip: r.ip, l: r.l, gw: r.gw, dns: r.dns, from: r.from, at: L.t }; L.st.l4[h.name] = l; Object.assign(h, { ip: l.ip, l: l.l, gw: l.gw, dns: l.dns });
  for (const [w, p] of r.bind) { w.sb = w.sb.filter(b => !(b.mac === h.mac && b.vlan === s.vlan)); w.sb.push({ mac: h.mac, ip: r.ip, vlan: s.vlan, ifn: p, h: h.name, at: L.t }); }
}
const DROPS = { o82: x => `%DHCP_SNOOPING-5-DHCP_SNOOPING_NONZERO_GIADDR: DHCP_SNOOPING drop message with non-zero giaddr or option82 value on untrusted port, message type: DHCPDISCOVER, MAC sa: ${x.mac}`, offer: x => `%DHCP_SNOOPING-5-DHCP_SNOOPING_UNTRUSTED_PORT: DHCP_SNOOPING drop message on untrusted port, message type: DHCPOFFER, MAC sa: ${x.mac}` };
function dhcpPass(L) {
  for (const h of Object.values(L.D)) {
    if (h.kind !== 'host' || !h.dh4) continue; const s = hostSeg(L, h.name), up = s && portUp(L, s, h.name); if (!up) delete L.st.l4[h.name]; const l = L.st.l4[h.name];
    if (l) { Object.assign(h, { ip: l.ip, l: l.l, gw: l.gw, dns: l.dns }); continue; } h.ip = h.gw = h.dns = null; if (!up || h.down) continue;
    const r = dhcp4(L, h); if (r.ok) grant(L, h, r); else { L.c.dh4[h.name] = r; const k = h.name + '|dhcp|' + r.why; for (const z of Object.keys(L.st.sec)) if (z.startsWith(h.name + '|dhcp|') && z !== k) delete L.st.sec[z]; if (r.why === 'untrust' && !L.st.sec[k]) { const w = L.D[r.sw]; w.snN.untrust = (w.snN.untrust || 0) + (L.boot ? 57 : 1); L.st.sec[k] = 1; } if (DROPS[r.why]) { const w = L.D[r.sw]; if (!L.st.sec[k]) w.snN[r.why] = (w.snN[r.why] || 0) + (L.boot ? 57 : 1); once(L, k, true, () => emit(L, r.sw, DROPS[r.why]({ mac: r.why === 'offer' ? macAt(L, s, r.c) : h.mac }))); } }
  }
  // un faux serveur continue de répondre, même quand personne ne l'écoute
  for (const s of L.segs) if (s.sw) for (const e of s.ends) { const d = L.D[e.d]; if (isDev(d) || !d.dhcp4 || d.down || !portUp(L, s, e.d)) continue; const a = locate(s, e.d), w = L.D[a.w], ko = snOn(w, s.vlan) && !w.ifs[a.p].snT; if (ko && !L.st.sec[e.d + '|rogue']) w.snN.offer = (w.snN.offer || 0) + (L.boot ? 12 : 1); once(L, e.d + '|rogue', ko, () => emit(L, a.w, DROPS.offer({ mac: d.mac }))); }
}
// renouvellement demandé par la machine : en cas d'échec, elle garde son bail jusqu'à son terme
function renew(L, n, full) { const h = L.D[n]; if (!h.dh4) return { ok: true, fixe: true }; if (full) { delete L.st.l4[n]; X.compute(L); return { ok: !!L.st.l4[n], why: (L.c.dh4[n] || {}).why }; } const r = dhcp4(L, h); if (r.ok) { grant(L, h, r); X.compute(L); } return r; }

// ================================================================ ceux qui téléphonent quand un service tombe
function phones(L) {
  if (!L.tel.length || L.quiet && !L.boot) return; const q = L.quiet; L.quiet = true;
  for (const t of L.tel) { const ok = X.flow(L, t.h, t.f[0], { pr: t.f[1] || 'icmp', dp: t.f[2], n: 0 }).ok, k = t.h + '|' + t.f.join('|'), was = L.st.tel[k]; L.st.tel[k] = ok; if (!L.boot && was != null && was !== ok) { const r = L.R[L.cur]; if (r) r.out.push(`[Téléphone] ${ok ? t.on : t.off}`); X.ev(L, 'tel', { h: t.h, ok }); } } L.quiet = q;
}
Object.assign(X, { macAt, muted, portPass, vaclOk, l2ok, skipRacl, sbFind, arpChk, arpPath, arpPass, dhcp4, dhcpPass, renew, phones, viol, crowd, pct, snOn });
})(typeof window !== 'undefined' ? window : globalThis);

// ======================================================================================================================
// Plan de contrôle : mots de passe, AAA (TACACS+, RADIUS, base locale), CoPP et interfaces de gestion (MPP)
// ======================================================================================================================
(function (G) {
'use strict';
const X = G.CSC, { emit, ev, devsOf, isDev, aclEval, aceFor, agOk, flow, addr, txt, isV6, ip2n, n2ip, hash, two, lpad, hour, has6, ifLL, DAY, MON, longIf } = X;
const localMs = (L, d) => X.zoneOf(L, d).ms, longDate = (L, d) => { const z = X.zoneOf(L, d), t = new Date(z.ms); return `${hour(t)} ${z.n} ${DAY[t.getUTCDay()]} ${MON[t.getUTCMonth()]} ${t.getUTCDate()} ${t.getUTCFullYear()}`; };
/* Type 7 : le vrai brouillage réversible d'IOS. Types 5, 8 et 9 : empreintes de forme fidèle ; la table SEEN permet de recoller une empreinte
   affichée par « show running-config ». */
const T7 = 'dsfd;kfoA,.iyewrkldJKDHSUBsgvca69834ncxv9873254k;fg87';
const enc7 = (s, k) => two(k) + [...s].map((c, i) => (c.charCodeAt(0) ^ T7.charCodeAt((k + i) % 53)).toString(16).toUpperCase().padStart(2, '0')).join('');
const dec7 = s => { const k = parseInt(s.slice(0, 2), 10); if (!/^\d\d([0-9A-F]{2})+$/i.test(s) || k > 15) return null; return s.slice(2).match(/../g).map((h, i) => String.fromCharCode(parseInt(h, 16) ^ T7.charCodeAt((k + i) % 53))).join(''); };
const B64 = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const rnd64 = (seed, n) => { let o = '', h = hash(seed); for (let i = 0; i < n; i++) { h = Math.imul(h ^ (h >>> 13), 1540483477) + i * 2654435761 >>> 0; o += B64[(h >>> 7) % 64]; } return o; };
const SEEN = {};
function hashPw(type, pw) {
  const h = type === 5 ? `$1$${rnd64('s' + pw, 4)}$${rnd64('m' + pw, 22)}` : `$${type}$${rnd64(type + 's' + pw, 14)}$${rnd64(type + 'h' + pw, 43)}`;
  SEEN[h] = pw; return h;
}
// secret saisi : { t: type, h: empreinte affichée, pw: valeur connue du simulateur }
const mkSecret = (type, pw) => ({ t: type, h: hashPw(type, pw), pw });
const fromHash = (type, h) => ({ t: type, h, pw: SEEN[h] != null ? SEEN[h] : null });

const seePw = L => { for (const d of devsOf(L)) [d.en.s, ...Object.values(d.users).map(u => u.sec)].forEach(x => { if (x && x.h) SEEN[x.h] = x.pw; }); };
// login : 'none', 'line' ou 'local' ; ll, ex, cx : listes AAA nommées
const mkLine = vty => ({ pw: null, login: vty ? 'line' : 'none', ll: null, ex: null, cx: {}, tmo: [10, 0], tin: vty ? 'ssh' : null, acl: null, acl6: null, sync: false, priv: 1 });
X.ctrlDev = () => ({ users: {}, en: { s: null, p: null }, con: mkLine(false), vty: Array.from({ length: 16 }, () => mkLine(true)), busy: [], dom: null, rsa: 0, sshv: 2, spe: false, http: false, https: false, blk: null, dly: 0, qacl: null, logF: false, logS: false, fails: [], quiet: 0, nfail: [],
  aaa: { nm: false, login: {}, enable: null, exec: {}, cmds: {}, acct: {}, console: false, cfgc: false, maxf: 0 }, dead: {}, tac: {}, rad: {}, grp: {}, tacSrc: null, radSrc: null, stat: {}, snmp: [], cm: {}, pm: {}, cp: null, cpAt: 0, mpp: {} });

// ================================================================ CoPP : quel trafic arrive au processeur ?
function inClass(L, d, cn, p) {
  if (cn === 'class-default') return true; const c = d.cm[cn]; if (!c || !c.m.length) return false;
  const f = m => m.k === 'acl' ? (aceFor(L, d, m.v, p) || {}).act === 'permit' : // une classe ne retient que les lignes écrites, pas les permits implicites de l'IPv6
     m.k === 'dscp' ? (p.dscp || 0) === m.n : m.k === 'proto' ? p.pr === m.v : m.k === 'any';
  return c.any ? c.m.some(f) : c.m.every(f);
}
const DSCP = { ef: 46, default: 0, cs1: 8, cs2: 16, cs3: 24, cs4: 32, cs5: 40, cs6: 48, cs7: 56, af11: 10, af21: 18, af31: 26, af41: 34 };
const classesOf = pm => pm ? pm.cl.filter(c => c.n !== 'class-default').concat(pm.cl.find(c => c.n === 'class-default') || { n: 'class-default', act: null }) : [];
const classFor = (L, d, p) => { const pm = d.cp && d.pm[d.cp]; return pm ? classesOf(pm).find(c => inClass(L, d, c.n, p)) : null; };
// part perdue dans une classe : 0 = tout passe, 1 = tout est jeté
function lossOf(c, bps, pps) {
  if (!c || !c.act) return 0; if (c.act.k === 'drop') return 1; const a = c.act, off = a.unit === 'pps' ? pps : bps; if (a.ca === 'drop') return 1; if (!off || off <= a.rate || a.ea === 'transmit') return 0; return 1 - a.rate / off;
}
const coppHit = (L, d, p) => { const c = classFor(L, d, p); if (!c || !c.act) return false; const k = (L.c.cp[d.name] || { K: {} }).K[c.n]; return c.act.k === 'drop' || c.act.ca === 'drop' || (!!k && k.loss > 0.5); };
/* paquet reçu par x de son voisin y. BGP est une connexion TCP : si x l'a ouverte, le voisin répond DEPUIS le port 179 ; sinon il écrit VERS lui */
function adjPk(L, g, x, y, init) {
  const o = L.D[y.d], d = L.D[x.d], oi = o.ifs[y.i], di = d.ifs[x.i], eph = 20000 + hash(x.d + y.d) % 40000; if (g.pr === 'ospfv3') return has6(oi) && has6(di) ? { pr: 'ospf', s: ifLL(o, y.i), d: addr('ff02::5'), sp: 0, dp: 0, dscp: 48 } : null; if (oi.ip == null || di.ip == null) return null;
  return g.pr === 'bgp' ? { pr: 'tcp', s: oi.ip, d: di.ip, sp: init === x.d ? 179 : eph, dp: init === x.d ? eph : 179, ack: true, dscp: 48 } : { pr: 'ospf', s: oi.ip, d: ip2n('224.0.0.5'), sp: 0, dp: 0, dscp: 48 };
}
const NBN = { ospf: 'OSPF', ospfv3: 'OSPFv3', bgp: 'BGP' };
function flowsOf(L) {
  const out = L.traffic.slice(); L.adj.forEach((g, k) => { for (const [x, y] of [[g.a, g.b], [g.b, g.a]]) { if (!L.c.up[y.d + '|' + y.i]) continue; const p = adjPk(L, g, x, y, L.st.init[k] || g.a.d); if (p) out.push({ n: NBN[g.pr] + ' ' + y.d, d: x.d, i: x.i, pr: p.pr, s: txt(p.s), dst: txt(p.d), sp: p.sp, dp: p.dp, ack: p.ack, dscp: 48, pps: g.pps, sz: g.sz, adj: true }); } }); return out;
}
function copp(L) {
  const out = {}, FL = flowsOf(L);
  for (const d of devsOf(L)) {
    const pm = d.cp && d.pm[d.cp], fl = [], K = {};
    for (const f of FL) {
      if (f.d !== d.name || !L.c.up[d.name + '|' + f.i]) continue; const p = pktOf(f), i = d.ifs[f.i]; if (p.s != null && !agOk(L, d, isV6(p.s) ? i.in6 : i.in4, p)) { fl.push(Object.assign({ cut: true, cls: null }, f)); continue; }
      const c = pm ? classFor(L, d, p) : null; fl.push(Object.assign({ cut: false, cls: c ? c.n : null }, f)); if (c) { const k = K[c.n] || (K[c.n] = { pps: 0, bps: 0 }); k.pps += f.pps; k.bps += f.pps * f.sz * 8; }
    }
    if (pm) for (const c of classesOf(pm)) { const k = K[c.n] || (K[c.n] = { pps: 0, bps: 0 }); k.loss = lossOf(c, k.bps, k.pps); }
    let load = 0; for (const f of fl) { f.loss = f.cut ? 1 : f.cls && pm ? K[f.cls].loss : 0; load += f.cut ? f.pps * 0.0004 : f.pps * (1 - f.loss) * 0.0045 + f.pps * f.loss * 0.0003; }
    out[d.name] = { fl, K, cpu: Math.min(99, Math.round(4 + hash(d.name) % 3 + load)) };
  }
  return out;
}
const pktOf = f => ({ pr: f.pr, s: addr(f.s), d: addr(f.dst), sp: f.sp || 0, dp: f.dp || 0, ty: f.ty != null ? f.ty : 8, ack: !!f.ack, dscp: f.dscp || 0 });


// ================================================================ interfaces de gestion (Management Plane Protection)
// dès qu'une interface est déclarée, les protocoles de gestion ne sont plus reçus que par elle, et seulement ceux qui sont listés
const MGT = { 'tcp/22': 'ssh', 'tcp/23': 'telnet', 'tcp/80': 'http', 'tcp/443': 'https', 'udp/161': 'snmp' };
// (IPv4 seulement : en IPv6, MPP ne bloque rien, d'après le guide IOS XE 17)
const mppOk = (L, d, ifn, p) => { if (isV6(p.d)) return true; const m = MGT[p.pr + '/' + p.dp]; if (!m || !Object.keys(d.mpp).length) return true; const a = d.mpp[ifn]; return !!a && a.includes(m); };
// le port est-il ouvert ? true, ou 'closed' (refus immédiat)
function service(L, at, pr, dp, src, n) {
  const d = L.D[at]; if (d.kind === 'host') return d.svc.includes(pr + '/' + dp) && (!d.down || dp === 22) ? true : 'closed'; if (pr === 'udp') return dp === 161 ? (d.snmp.length ? true : 'closed') : dp === 123 ? true : 'closed'; if (dp === 80) return d.http ? true : 'closed'; if (dp === 443) return d.https ? true : 'closed'; if (dp !== 22 && dp !== 23) return 'closed';
  if (dp === 22 && !d.rsa) return 'closed'; const v = freeVty(d); if (v < 0) return 'closed'; const l = d.vty[v], six = isV6(src), a = six ? l.acl6 : l.acl; if (!tinOk(l, dp === 22 ? 'ssh' : 'telnet')) return 'closed';
  if (a && aclEval(L, d, a, { pr: 'tcp', s: src, d: six ? '0'.repeat(32) : 0, sp: 40000, dp }, n) === false) return 'closed'; if (isQuiet(L, d) && !(d.qacl && aclEval(L, d, d.qacl, { pr: 'tcp', s: src, d: 0, dp }) === true)) return 'closed'; return true;
}
const tinOk = (l, k) => l.tin === 'all' || (l.tin || '').split(' ').includes(k);
const freeVty = d => d.vty.findIndex((_, i) => !d.busy.some(b => b.v === i));
const isQuiet = (L, d) => d.quiet > L.t;

// ================================================================ serveurs TACACS+ et RADIUS
/* réponse : { r: 'PASS' | 'FAIL' | 'ERROR', priv, why } */
const srcFor = (L, d, t) => t === 'tac' ? d.tacSrc : d.radSrc;
const radDate = (L, d) => { const t = new Date(localMs(L, d)); return `${DAY[t.getUTCDay()]} ${MON[t.getUTCMonth()]} ${lpad(t.getUTCDate(), 2)} ${hour(t)} ${t.getUTCFullYear()}`; };
function askServer(L, d, t, name, q) {
  const s = d[t][name], tac = t === 'tac', st = d.stat[t + name] || (d.stat[t + name] = { ok: 0, ko: 0, to: 0 }); const dbg = x => { if (d.dbg[t]) emit(L, d.name, x, true); };
  if (!s || s.ip == null) return { r: 'ERROR', why: 'undef' }; const src = srcFor(L, d, t), sip = X.srcOf(L, d.name, s.ip, src), P = tac ? 'TPLUS' : 'RADIUS';
  dbg(tac ? `TPLUS: Using server ${txt(s.ip)}` : `RADIUS(00000024): Send Access-Request to ${txt(s.ip)}:${s.auth || 1812} id 1645/${1 + L.ev.length % 200}, len 78`);
  const id = `1645/${1 + L.ev.length % 200}`, at = `${txt(s.ip)}:${s.auth || 1812}`;
  /* silence : TACACS+ attend « timeout » (5 s) une fois ; RADIUS envoie 1 + « retransmit » (3) demandes. L'horloge avance. */
  const err = why => {
    if (tac && why !== 'path' && why !== 'src') st.cf = (st.cf || 0) + 1; else st.to++; const n = tac ? 1 : 1 + (s.rtx == null ? 3 : s.rtx), one = s.tmo || 5;
    if (tac && why === 'closed') { dbg(`TAC+: TCP/IP open to ${txt(s.ip)}/${s.port || 49} failed -- Connection refused by remote host`); return { r: 'ERROR', why }; }
    if (tac && why === 'key') { dbg('TPLUS: received bad AUTHEN packet: length = 6, expected 43974'); dbg('TPLUS: Invalid AUTHEN packet (check keys).'); return { r: 'ERROR', why }; }
    if (tac && why === 'client') { dbg(`TPLUS(00000054)/0/READ/7F2C: socket closed by ${txt(s.ip)}`); return { r: 'ERROR', why }; }
    for (let k = 0; k < n; k++) { L.t += one; if (tac) dbg('TPLUS(00000054)/0/NB_WAIT/7F2C: timed out'); else if (k < n - 1) { dbg('RADIUS(00000024): Request timed out!'); dbg(`RADIUS: Retransmit to (${at},${s.acct || 1813}) for id ${id}`); } }
    if (!tac) { dbg(`RADIUS: No response from (${at},${s.acct || 1813}) for id ${id}`); if (!d.dead[name]) { d.dead[name] = true; emit(L, d.name, `%RADIUS-4-RADIUS_DEAD: RADIUS server ${at},${s.acct || 1813} is not responding.`); } }
    return { r: 'ERROR', why };
  };
  if (sip == null) return err('src'); const f = flow(L, d.name, s.ip, { pr: tac ? 'tcp' : 'udp', dp: tac ? s.port || 49 : s.auth || 1812, src: sip, n: 0 });
  // RADIUS (UDP) : la demande est arrivée, la réponse s'est perdue au retour. En TCP, la connexion ne se serait même pas établie
  if (!f.ok && !tac && f.way === 'retour') { const H = L.D[f.at], u = H.rad && H.rad.clients[txt(sip)] === s.key && H.rad.users[q.user]; if (u && q.k === 'auth') H.auth.push(`${radDate(L, d)} : Auth: (${H.auth.length}) Login ${u.pw === q.pw ? 'OK' : 'incorrect'}: [${q.user}] (from client ${txt(sip)} port 2)`); }
  if (!f.ok) return err(f.why === 'closed' ? 'closed' : 'path');
  const H = L.D[f.at], A = H[t]; if (!A) return err('path'); const me = txt(sip), key = A.clients[me], note = x => { H.auth.push(tac ? `${longDate(L, d)}  ${me}  ${x}` : `${radDate(L, d)} : ${x}`); if (H.auth.length > 40) H.auth.shift(); };
  if (key == null) { note(tac ? `connection refused: unknown client ${me}` : `Error: Ignoring request to auth address * port 1812 bound to server default from unknown client ${me} port 1645 proto udp`); return err('client'); }
  if (key !== s.key) {
    if (tac) note(`invalid packet body from ${me}: check shared secret`);
    else { note(`Auth: (${H.auth.length}) Login incorrect (pap: Cleartext password does not match "known good" password): [${q.user || 'quentin'}] (from client ${me} port 2)`); dbg(`RADIUS: Received from id ${id} ${at}, Access-Reject, len 20`); dbg('RADIUS: response-authenticator decrypt fail, pak len 20'); dbg(`RADIUS: Response (${id.split('/')[1]}) failed decrypt`); }
    return err('key');
  }
  const u = A.users[q.user], res = (r, x) => { st[r === 'PASS' ? 'ok' : 'ko']++; if (!tac && d.dead[name]) { delete d.dead[name]; emit(L, d.name, `%RADIUS-4-RADIUS_ALIVE: RADIUS server ${at},${s.acct || 1813} is being marked alive.`); } return Object.assign({ r }, x); };
  if (q.k === 'auth') { const ok = !!u && u.pw === q.pw; note(tac ? `login ${ok ? 'accepted' : 'failed'} for ${q.user}` : ok ? `Auth: (${H.auth.length}) Login OK: [${q.user}] (from client ${me} port 2)` : `Auth: (${H.auth.length}) Login incorrect (${u ? 'pap: Cleartext password does not match "known good" password' : 'No Auth-Type found: rejecting the user via Post-Auth-Type = Reject'}): [${q.user}] (from client ${me} port 2)`); if (tac) { dbg('TPLUS: Received authen response status GET_PASSWORD (8)'); dbg(`TPLUS: Received authen response status ${ok ? 'PASS (2)' : 'FAIL (3)'}`); } else dbg(`RADIUS: Received from id 1645/${1 + L.ev.length % 200} ${txt(s.ip)}:${s.auth || 1812}, ${ok ? 'Access-Accept' : 'Access-Reject'}, len ${ok ? 64 : 20}`); return res(ok ? 'PASS' : 'FAIL', { priv: ok ? u.priv : null }); }
  if (q.k === 'exec') { if (!u) return res('FAIL'); dbg(tac ? `TPLUS: received authorization response for 84: PASS` : `RADIUS:  Cisco AVpair       [1]   ${18 + String(u.priv || 1).length}  "shell:priv-lvl=${u.priv || 1}"`); return res('PASS', { priv: u.priv || 1 }); }
  if (q.k === 'cmd') { if (!tac) return { r: 'ERROR', why: 'proto' }; const ok = !!u && cmdAllowed(u, q.cmd); note(`cmd "${q.cmd}" ${ok ? 'permitted' : 'denied'} for ${q.user}`); dbg(`TPLUS: received authorization response for 84: ${ok ? 'PASS' : 'FAIL'}`); return res(ok ? 'PASS' : 'FAIL'); }
  if (q.k === 'acct') { H.acct.push(`${longDate(L, d)}  ${d.host}  ${q.user}  ${q.tty}  ${q.from || 'async'}  ${q.txt}`); if (H.acct.length > 60) H.acct.shift(); return res('PASS'); }
  return { r: 'ERROR' };
}
const cmdAllowed = (u, cmd) => u.permit ? u.permit.some(x => new RegExp('^' + x).test(cmd)) : true;
// groupe : le serveur suivant n'est interrogé que si le précédent ne répond pas
function askGroup(L, d, g, q) {
  let t, l; if (g === 'tacacs+') { t = 'tac'; l = Object.keys(d.tac); } else if (g === 'radius') { t = 'rad'; l = Object.keys(d.rad); } else { const G1 = d.grp[g]; if (!G1) return { r: 'ERROR', why: 'nogroup' }; t = G1.t; l = G1.s; }
  let r = { r: 'ERROR', why: 'empty' }; for (const n of l) { r = askServer(L, d, t, n, q); if (r.r !== 'ERROR') return Object.assign(r, { srv: n, t }); } return r;
}

// ================================================================ connexion : authentification puis autorisation du shell
const pwOk = (sec, pw) => !!sec && sec.pw === pw;
// base locale : un nom absent rend ERROR (méthode suivante), un mauvais secret rend FAIL (arrêt)
function localAuth(d, user, pw, L) {
  const u = d.users[user]; if (!u) return 'ERROR'; if (u.lock) return 'FAIL'; if (u.sec ? pwOk(u.sec, pw) : pw === '') { delete u.bad; return 'PASS'; }
  if (d.aaa.nm && d.aaa.maxf && u.priv < 15) { u.bad = (u.bad || 0) + 1; if (u.bad >= d.aaa.maxf) { u.lock = longDate(L, d); emit(L, d.name, `%AAA-5-USER_LOCKED: User ${user} locked out on authentication failure`); } }
  return 'FAIL';
}
// méthodes de connexion en vigueur sur une ligne : [{ m, g }], et le nom de la liste
function loginMethods(d, l, kind) {
  if (!d.aaa.nm) return { n: null, ms: l.login === 'none' ? [{ m: 'none' }] : l.login === 'local' ? [{ m: 'local' }] : [{ m: 'line' }] };
  const n = l.ll || 'default', x = d.aaa.login[n]; if (x) return { n, ms: x }; if (l.ll) return { n, ms: [] }; return { n, ms: kind === 'con' ? [{ m: 'none' }] : [{ m: 'local' }] };
}
// la première méthode demande-t-elle un nom d'utilisateur ?
const asksUser = (d, l, kind) => { const x = loginMethods(d, l, kind); return d.aaa.nm ? !(x.ms[0] && (x.ms[0].m === 'none' || x.ms[0].m === 'line' || x.ms[0].m === 'enable') && x.ms.length === 1) : x.ms[0].m === 'local'; };
function authenticate(L, d, l, kind, user, pw) {
  const { n, ms } = loginMethods(d, l, kind), dbg = x => { if (d.dbg.authen) emit(L, d.name, x, true); }; dbg(`AAA/BIND(00000054): Bind i/f  `); if (d.aaa.nm) dbg(`AAA/AUTHEN/LOGIN (00000054): Pick method list '${n}' `);
  const tried = [];
  for (const m of ms) {
    let r; if (m.m === 'group') r = askGroup(L, d, m.g, { k: 'auth', user, pw }); else if (m.m === 'local' || m.m === 'local-case') r = { r: localAuth(d, user, pw, L) }; else if (m.m === 'enable') r = { r: d.en.s || d.en.p ? (pwOk(d.en.s || d.en.p, pw) ? 'PASS' : 'FAIL') : 'ERROR' }; else if (m.m === 'line') r = { r: l.pw ? (pwOk(l.pw, pw) ? 'PASS' : 'FAIL') : d.aaa.nm ? 'ERROR' : 'NOPW' }; else r = { r: 'PASS' };
    tried.push({ m, r: r.r, why: r.why }); if (r.r === 'PASS' || r.r === 'FAIL' || r.r === 'NOPW') return { r: r.r, by: m, tried, srvPriv: r.priv, n, srv: r.srv };
  }
  return { r: 'FAIL', by: null, tried, n, exhausted: true };
}
// RADIUS : l'Access-Accept portait déjà les droits, on ne redemande rien ; TACACS+ : une question de plus
const inRad = (d, g, srv) => srv && d.rad[srv] && (g === 'radius' || (d.grp[g] && d.grp[g].t === 'rad' && d.grp[g].s.includes(srv)));
function execAuthor(L, d, l, kind, user, by, au) {
  const base = l.priv || 1; if (!d.aaa.nm) return { ok: true, priv: by && by.m === 'local' && d.users[user] ? Math.max(d.users[user].priv, base) : base };
  if (kind === 'con' && !d.aaa.console) return { ok: true, priv: base, skip: true }; const n = l.ex || 'default', ms = d.aaa.exec[n]; if (!ms) return { ok: true, priv: base, none: true };
  for (const m of ms) {
    let r; if (m.m === 'group' && au && inRad(d, m.g, au.srv)) r = { r: 'PASS', priv: au.srvPriv || 1 }; else if (m.m === 'group') r = askGroup(L, d, m.g, { k: 'exec', user }); else if (m.m === 'local') r = d.users[user] ? { r: 'PASS', priv: d.users[user].priv } : { r: 'FAIL' }; else r = { r: 'PASS', priv: base };
    if (d.dbg.author && r.r !== 'ERROR') emit(L, d.name, `AAA/AUTHOR/EXEC(00000054): Authorization ${r.r === 'PASS' ? 'successful' : 'FAILED'}`, true);
    if (r.r === 'PASS') return { ok: true, priv: r.priv || base, by: m }; if (r.r === 'FAIL') return { ok: false, by: m };
  }
  return { ok: false, by: null };
}
/* tentative complète. o = { d, kind: 'con' | 'ssh' | 'telnet', v, user, pw, from, src } */
function login(L, o) {
  const t0 = L.t, d = L.D[o.d], con = o.kind === 'con', l = con ? d.con : d.vty[o.v], a = authenticate(L, d, l, con ? 'con' : 'vty', o.user, o.pw), src = o.src == null ? null : txt(o.src), port = con ? 0 : o.kind === 'ssh' ? 22 : 23; let res;
  if (a.r === 'PASS') { const x = execAuthor(L, d, l, con ? 'con' : 'vty', o.user, a.by, a); res = { ok: x.ok, priv: x.priv, by: a.by, tried: a.tried, exec: x, denied: !x.ok }; } else res = { ok: false, by: a.by, tried: a.tried, nopw: a.r === 'NOPW' };
  const good = a.r === 'PASS', tag = `[user: ${o.user || ''}] [Source: ${src || 'LOCAL'}] [localport: ${port}]`;
  if (good) { if (d.logS) emit(L, d.name, `%SEC_LOGIN-5-LOGIN_SUCCESS: Login Success ${tag} at ${longDate(L, d)}`); if (res.ok) acct(L, d, l, 'exec', { user: o.user, tty: con ? 'tty0' : 'tty' + (o.v + 2), from: src, txt: 'start  service=shell' }); }
  else { d.nfail.push({ user: o.user || '', src, port, at: longDate(L, d) }); if (d.nfail.length > 20) d.nfail.shift(); if (d.logF) emit(L, d.name, `%SEC_LOGIN-4-LOGIN_FAILED: Login failed ${tag} [Reason: Login Authentication Failed] at ${longDate(L, d)}`); if (d.blk && !con) { d.fails = d.fails.filter(t => L.t - t < d.blk.w).concat(L.t); if (d.fails.length >= d.blk.n) { d.quiet = L.t + d.blk.b; d.fails = []; emit(L, d.name, `%SEC_LOGIN-1-QUIET_MODE_ON: Still timeleft for watching failures is ${Math.max(1, d.blk.w - 9)} secs, ${tag} [Reason: Login Authentication Failed] [ACL: ${d.qacl || 'sl_def_acl'}] at ${longDate(L, d)}`); } } }
  res.wait = Math.round(L.t - t0); res.srv = a.srv || null; ev(L, 'login', { wait: res.wait, srv: res.srv, d: o.d, kind: o.kind, user: o.user || '', from: o.from || null, src, ok: res.ok, priv: res.priv || 0, by: a.by ? a.by.m : null, v: o.v == null ? -1 : o.v }); return res;
}
// comptabilité : une trace par session et par commande, si une liste le demande
function acct(L, d, l, what, q) { if (!d.aaa.nm) return; const x = d.aaa.acct[what]; if (!x) return; const g = x.ms.find(m => m.m === 'group'); if (g) askGroup(L, d, g.g, Object.assign({ k: 'acct' }, q)); }
/* autorisation d'une commande : true, ou false avec le message « Command authorization failed. » */
function cmdAuthor(L, d, S, cmd, level, isCfg) {
  if (!d.aaa.nm || L.boot) return true; const con = S.line === 'con', l = con ? d.con : d.vty[S.v]; if (con && !d.aaa.console) return true; if (isCfg && !d.aaa.cfgc) return true;
  const n = l.cx[level] || 'default', T = d.aaa.cmds[level], ms = T && T[n]; if (!ms) return true;
  for (const m of ms) { let r; if (m.m === 'group') r = askGroup(L, d, m.g, { k: 'cmd', user: S.user, cmd }); else if (m.m === 'local') r = { r: d.users[S.user] && d.users[S.user].priv >= level ? 'PASS' : 'FAIL' }; else r = { r: 'PASS' }; if (r.r === 'PASS') return true; if (r.r === 'FAIL') return false; }
  return false;
}
function enableAuth(L, d, S, lvl, pw) {
  const e = d.en.s || d.en.p; if (d.aaa.nm && d.aaa.enable) { for (const m of d.aaa.enable) { let r; if (m.m === 'group') { const x = askGroup(L, d, m.g, { k: 'auth', user: S.user || '$enab15$', pw }); r = x.r; } else if (m.m === 'enable') r = e ? (pwOk(e, pw) ? 'PASS' : 'FAIL') : 'ERROR'; else if (m.m === 'line') r = d.con.pw ? (pwOk(d.con.pw, pw) ? 'PASS' : 'FAIL') : 'ERROR'; else r = 'PASS'; if (r !== 'ERROR') return r; } return 'ERROR'; }
  return e ? (pwOk(e, pw) ? 'PASS' : 'FAIL') : S.line === 'con' ? 'PASS' : 'NOPW';
}

Object.assign(X, { mkLine, mkSecret, fromHash, hashPw, enc7, dec7, seePw, longDate, localMs, inClass, DSCP, classesOf, classFor, lossOf, coppHit, adjPk, copp, pktOf, mppOk, MGT, service, freeVty, isQuiet, tinOk, askServer, askGroup, loginMethods, asksUser, authenticate, execAuthor, login, acct, cmdAuthor, enableAuth });
})(typeof window !== 'undefined' ? window : globalThis);

// ======================================================================================================================
// Sorties « show » et configuration en texte : cette partie ne fait que lire l'état.
// ======================================================================================================================
(function (G) {
'use strict';
const X = G.CSC, { n2ip, isDev, addr, ip2n, isMask, f6, txt, isV6, isLL, maskOf, netOf, inNet, longIf, ifSort, ifState, pad, lpad, two, hash, hms, portTxt, ifLL, has6 } = X;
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
// les MAC vues derrière chaque port
show.mac = (L, d) => { const o = ['          Mac Address Table', '-------------------------------------------', '', 'Vlan    Mac Address       Type        Ports', '----    -----------       --------    -----'], r = []; for (const s of L.segs) if (s.sw) for (const e of s.ends) { const a = X.locate(s, e.d), o1 = L.D[e.d], here = a.w === d.name, p = here ? a.p : s.up && s.sw === d.name ? s.up.a : s.up && s.up.sw === d.name ? s.up.b : null; if (p && X.portUp(L, s, e.d) && !X.muted(L, s, e.d) && !o1.down) r.push(`${lpad(s.vlan, 4)}    ${X.macAt(L, s, e.d)}    ${here && d.ifs[p].ps.on ? 'STATIC ' : 'DYNAMIC'}     ${p}`); } return o.concat(r, `Total Mac Addresses for this criterion: ${r.length}`).join('\n'); };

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
const aceTxt = X.aceTxt = (e, std, sh) => e.rem != null ? 'remark ' + e.rem : std ? `${e.act}${sh && e.act === 'deny' ? '  ' : ' '}${e.s === 'any' ? 'any' : e.s[1] === 0 ? n2ip(e.s[0]) : sh ? `${n2ip(e.s[0])}, wildcard bits ${n2ip(e.s[1])}` : adTxt(e.s)}${e.log ? ' log' : ''}` : `${e.act} ${e.pr} ${adTxt(e.s)}${opTxt(e.pr, e.so)} ${adTxt(e.d)}${opTxt(e.pr, e.do)}${e.ic ? ' ' + e.ic : ''}${e.est ? ' established' : ''}${e.log ? ' log' : ''}`;
// le trafic de fond du réseau compte aussi : listes d'interface et listes citées par le CoPP
function bgHits(L, d, name, flush) {
  const h = {}, T = L.c.cp[d.name]; if (!T) return h; const pm = d.cp && d.pm[d.cp], cl = pm ? X.classesOf(pm).map(c => c.n) : [], dt = Math.max(flush ? 0 : 2, L.t - (d.cpAt || 0));
  // une liste de classe n'est consultée que si aucune classe précédente n'a gardé le paquet
  const at = cl.map((n, k) => d.cm[n] && d.cm[n].m.some(m => m.k === 'acl' && m.v === name) ? k : -1).filter(k => k >= 0);
  for (const f of T.fl) { const i = d.ifs[f.i], used = !f.cut && at.some(k => k <= cl.indexOf(f.cls)); if (i.in4 === name || i.in6 === name || used) { const e = X.aceFor(L, d, name, X.pktOf(f)); if (e) h[e.seq] = (h[e.seq] || 0) + Math.round(f.pps * dt); } } return h;
}
/* range dans les compteurs le trafic passé depuis le dernier relevé, au débit d'avant le changement */
X.settle = L => {
  for (const d of X.devsOf(L)) {
    for (const [n, a] of [...Object.entries(d.acl), ...Object.entries(d.acl6)]) { const h = bgHits(L, d, n, true); a.ent.forEach(e => { if (h[e.seq]) e.hits = (e.hits || 0) + h[e.seq]; }); }
    const pm = d.cp && d.pm[d.cp], T = L.c.cp[d.name], dt = Math.max(0, L.t - (d.cpAt || 0)), A = d.cpc || (d.cpc = {});
    if (pm) for (const c of X.classesOf(pm)) { const k = T.K[c.n] || { pps: 0, bps: 0 }, l = X.lossOf(c, k.bps, k.pps), z = A[c.n] || (A[c.n] = { p: 0, b: 0, xp: 0, xb: 0 }); z.p += k.pps * dt; z.b += k.bps / 8 * dt; z.xp += k.pps * dt * l; z.xb += k.bps / 8 * dt * l; }
    d.cpAt = L.t;
  }
};
const mt = e => e.hits ? ` (${e.hits} match${e.hits > 1 ? 'es' : ''})` : '', live = (L, d, n, e, b) => mt({ hits: (e.hits || 0) + (b[e.seq] || 0) });
show.acl = (L, d, only) => Object.entries(d.acl).filter(([n]) => !only || n === only).map(([n, a]) => { const b = bgHits(L, d, n); return [`${a.std ? 'Standard' : 'Extended'} IP access list ${n}`].concat(a.ent.filter(e => e.rem == null).map(e => `    ${e.seq} ${aceTxt(e, a.std, true)}${live(L, d, n, e, b)}`)).join('\n'); }).join('\n');
show.acl6 = (L, d, only) => Object.entries(d.acl6).filter(([n]) => !only || n === only).map(([n, a]) => { const b = bgHits(L, d, n); return [`IPv6 access list ${n}`].concat(a.ent.filter(e => e.rem == null).map(e => `    ${aceTxt(e)}${live(L, d, n, e, b)} sequence ${e.seq}`)).join('\n'); }).join('\n');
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

// ================================================================ port d'accès : port security, storm control, coupures
const VM = { shutdown: 'Shutdown', restrict: 'Restrict', protect: 'Protect' }, phys = d => Object.keys(d.ifs).filter(n => d.ifs[n].l2).sort(ifSort), macCol = m => m.replace(/\./g, '').match(/../g).join(':').toUpperCase(), cnt = i => i.ps.on ? i.ps.macs.length + (i.ps.dyn || []).length : 0;
const PSF = d => { const t = phys(d).filter(n => d.ifs[n].ps.on).reduce((a, n) => a + Math.max(0, cnt(d.ifs[n]) - 1), 0); return [`Total Addresses in System (excluding one mac per port)     : ${t}`, 'Max Addresses limit in System (excluding one mac per port) : 4096']; };
show.ps = (L, d) => ['Secure Port  MaxSecureAddr  CurrentAddr  SecurityViolation  Security Action', '                (Count)       (Count)          (Count)', '---------------------------------------------------------------------------', ...phys(d).filter(n => d.ifs[n].ps.on).map(n => { const i = d.ifs[n]; return `${lpad(n, 11)}${lpad(i.ps.max, 15)}${lpad(cnt(i), 13)}${lpad(X.viol(L, i), 19)}${lpad(VM[i.ps.viol], 18)}`; }), '---------------------------------------------------------------------------', ...PSF(d)].join('\n');
show.psIf = (L, d, n) => { const i = d.ifs[n], st = i.err === 'psecure-violation' ? 'Secure-shutdown' : i.ps.on && L.c.up[d.name + '|' + n] ? 'Secure-up' : 'Secure-down'; return [['Port Security', i.ps.on ? 'Enabled' : 'Disabled'], ['Port Status', st], ['Violation Mode', VM[i.ps.viol]], ['Aging Time', i.ps.age + ' mins'], ['Aging Type', 'Absolute'], ['SecureStatic Address Aging', 'Disabled'], ['Maximum MAC Addresses', i.ps.max], ['Total MAC Addresses', cnt(i)], ['Configured MAC Addresses', i.ps.macs.filter(m => !m.st).length], ['Sticky MAC Addresses', i.ps.macs.filter(m => m.st).length], ['Last Source Address:Vlan', i.ps.last || (() => { const z = i.ps.macs.concat(i.ps.dyn || []).pop(); return z ? `${z.m}:${z.v}` : '0000.0000.0000:0'; })()], ['Security Violation Count', X.viol(L, i)]].map(([a, b]) => `${pad(a, 27)}: ${b}`).join('\n'); };
show.psAddr = (L, d) => ['               Secure Mac Address Table', '-----------------------------------------------------------------------------', 'Vlan    Mac Address       Type                          Ports   Remaining Age', '                                                                   (mins)    ', '----    -----------       ----                          -----   -------------', ...phys(d).filter(n => d.ifs[n].ps.on).flatMap(n => d.ifs[n].ps.macs.map(m => [m, m.st ? 'SecureSticky' : 'SecureConfigured']).concat((d.ifs[n].ps.dyn || []).map(m => [m, 'SecureDynamic'])).map(([m, t]) => `${lpad(m.v, 4)}    ${m.m}    ${pad(t, 30)}${pad(n, 12)}${lpad(d.ifs[n].ps.age && t !== 'SecureConfigured' ? d.ifs[n].ps.age - 1 : '-', 6)}`)), '-----------------------------------------------------------------------------', ...PSF(d)].join('\n');
const lvl = (q, v) => q.unit === 'pps' ? Math.round(v) + ' pps' : q.unit === 'bps' ? Math.round(v) + ' bps' : v.toFixed(2) + '%';
show.storm = (L, d, a) => ['Key: U - Unicast, B - Broadcast, M - Multicast', 'Interface       Filter State   Upper        Lower        Current         Action     Type', '---------       -------------  -----------  -----------  -------------   ---------  ----', ...phys(d).filter(n => !a.i || n === a.i).flatMap(n => [['bc', 'B'], ['mc', 'M'], ['uc', 'U']].filter(([k]) => d.ifs[n].storm[k] && (!a.k || a.k[0].toUpperCase() === { bc: 'B', mc: 'M', uc: 'U' }[k])).map(([k, t]) => { const i = d.ifs[n], q = i.storm[k], up1 = L.c.up[d.name + '|' + n], hot = k === 'bc' && L.c.flt[d.name + '|' + n], now = !up1 ? 0 : k === 'bc' ? i.bnow || 0.05 : 0.02, v = q.unit === 'pps' ? now * 14880 : q.unit === 'bps' ? now * 1e7 : now; return `${pad(n, 16)}${pad(!up1 ? 'Link Down' : hot ? 'Blocking' : 'Forwarding', 14)}${lpad(lvl(q, q.u), 12)}${lpad(lvl(q, q.lo != null ? q.lo : q.u), 13)}${lpad(lvl(q, v), 15)}   ${lpad(i.storm.act === 'shutdown' ? 'Shutdown' : i.storm.act === 'trap' ? 'Trap' : 'None', 9)}${lpad(t, 6)}`; }))].join('\n');
const ERC = ['arp-inspection', 'bpduguard', 'dhcp-rate-limit', 'link-flap', 'loopback', 'psecure-violation', 'security-violation', 'storm-control', 'udld']; X.ERC = ERC;
show.errRec = (L, d) => ['ErrDisable Reason            Timer Status', '-----------------            --------------', ...ERC.map(c => pad(c, 29) + (d.erc.c.includes(c) ? 'Enabled' : 'Disabled')), '', `Timer interval: ${d.erc.t} seconds`, '', 'Interfaces that will be enabled at the next timeout:', ...(() => { const l = phys(d).filter(n => d.ifs[n].err && d.erc.c.includes(d.ifs[n].err)); return l.length ? ['', 'Interface       Errdisable reason       Time left(sec)', '---------       -----------------       --------------', ...l.map(n => `${pad(n, 16)}${pad(d.ifs[n].err, 24)}${lpad(Math.max(0, Math.ceil(d.erc.t - (L.t - d.ifs[n].errAt))), 14)}`)] : []; })()].join('\n');
show.swStatus = (L, d, a) => { const er = a && a['$err-disabled']; return ['', er ? 'Port         Name               Status       Reason               Err-disabled Vlans' : 'Port         Name               Status       Vlan       Duplex  Speed Type'].concat(phys(d).filter(n => er ? d.ifs[n].err : !a || !a.i || a.i === n).map(n => { const i = d.ifs[n]; if (er) return `${pad(n, 13)}${pad(i.desc.slice(0, 18), 19)}${pad('err-disabled', 13)}${i.err}`; return `${pad(n, 13)}${pad(i.desc.slice(0, 18), 19)}${pad(i.err ? 'err-disabled' : i.shut ? 'disabled' : L.c.up[d.name + '|' + n] ? 'connected' : 'notconnect', 13)}${pad(i.trunk ? 'trunk' : i.vlan, 11)}${pad('a-full', 7)}${lpad(n.startsWith('Te') ? 'a-10G' : 'a-1000', 6)} ${n.startsWith('Te') ? 'SFP-10GBase-SR' : '10/100/1000BaseTX'}`; })).join('\n'); };

// ================================================================ DHCP snooping, ARP inspection, source guard
const SBH = ['MacAddress          IpAddress        Lease(sec)  Type           VLAN  Interface', '------------------  ---------------  ----------  -------------  ----  --------------------'], sbRow = (L, b, st) => `${pad(macCol(b.mac), 20)}${pad(n2ip(b.ip), 17)}${pad(st ? 'infinite' : b.exp || Math.max(60, 28800 - Math.floor(L.t - (b.at || 0))), 12)}${pad(st ? 'static' : 'dhcp-snooping', 15)}${pad(b.vlan, 6)}${longIf(b.ifn)}`;
show.snBind = (L, d) => [...SBH, ...d.sb.map(b => sbRow(L, b)), `Total number of bindings: ${d.sb.length}`].join('\n');
show.srcBind = (L, d) => [...SBH, ...d.sb.map(b => sbRow(L, b)), ...d.sbs.map(b => sbRow(L, b, true)), `Total number of bindings: ${d.sb.length + d.sbs.length}`].join('\n');
show.sn = (L, d) => { const v = d.sn.vl.length ? X.vtxt(d.sn.vl) : 'none', T = phys(d).filter(n => d.ifs[n].snT || d.ifs[n].snR != null); return [`Switch DHCP snooping is ${d.sn.on ? 'enabled' : 'disabled'}`, 'Switch DHCP gleaning is disabled', 'DHCP snooping is configured on following VLANs:', v, 'DHCP snooping is operational on following VLANs:', d.sn.on ? v : 'none', 'Proxy bridge is configured on following VLANs:', 'none', 'Proxy bridge is operational on following VLANs:', 'none', 'DHCP snooping is configured on the following L3 Interfaces:', '', `Insertion of option 82 is ${d.sn.o82 ? 'enabled' : 'disabled'}`, '   circuit-id default format: vlan-mod-port', `   remote-id: ${d.mac} (MAC)`, `Option 82 on untrusted port is ${d.sn.allow ? 'allowed' : 'not allowed'}`, 'Verification of hwaddr field is enabled', 'Verification of giaddr field is enabled', 'DHCP snooping trust/rate is configured on the following Interfaces:', '', 'Interface                  Trusted    Allow option    Rate limit (pps)', '-----------------------    -------    ------------    ----------------   ', ...T.flatMap(n => [`${pad(longIf(n), 27)}${pad(d.ifs[n].snT ? 'yes' : 'no', 11)}${pad(d.ifs[n].snT || d.sn.allow ? 'yes' : 'no', 16)}${d.ifs[n].snR != null ? d.ifs[n].snR : 'unlimited'}`, '  Custom circuit-ids:'])].join('\n'); };
show.snStat = (L, d, a) => { const n = d.snN, k = x => n[x] || 0, tot = Object.values(n).reduce((x, y) => x + y, 0), fw = 40 + d.sb.length * 4 + Math.floor(L.t / 60), q = (t, v) => ` ${pad(t, 54)}= ${v}`; return a.$detail ? [q('Packets Processed by DHCP Snooping', fw + tot), ' Packets Dropped Because', ...[['IDB not known', 0], ['Queue full', 0], ['Interface is in errdisabled', 0], ['Rate limit exceeded', 0], ['Received on untrusted ports', k('offer')], ['Nonzero giaddr', k('o82')], ['Source mac not equal to chaddr', 0], ['No binding entry', 0], ['Insertion of opt82 fail', 0], ['Unknown packet', 0], ['Interface Down', 0], ['Unknown output interface', k('untrust')]].map(([t, v]) => q('  ' + t, v))].join('\n') : [q('Packets Forwarded', fw), q('Packets Dropped', tot), q('Packets Dropped From untrusted ports', k('offer') + k('o82'))].join('\n'); };
show.relTrust = (L, d) => { const l = Object.keys(d.ifs).filter(n => d.ifs[n].relT); return d.relAll ? 'All interfaces are trusted source of relay agent information option' : ['List of trusted sources of relay agent information option:', ...l.map(n => longIf(n))].join('\n'); };
const YN = (d, k) => d.dai.val.includes(k) ? 'Enabled' : 'Disabled', dvl = (d, a) => a.v ? [a.v] : [...new Set(d.dai.vl.concat(Object.keys(d.dai.filt).map(Number)))].sort((x, y) => x - y);
const daiS = (L, d, vs) => ['', ' Vlan      Forwarded        Dropped     DHCP Drops      ACL Drops', ' ----      ---------        -------     ----------      ---------', ...vs.map(v => { const z = d.daiN[v] || { d: 0, a: 0 }, live = (L.c.arpKo || []).filter(x => x.sw === d.name && x.vlan === v), more = k => live.filter(x => (x.r === 'acl') === k).length * Math.floor(Math.max(0, L.t - 600) / 10), D = z.d + more(false), A = z.a + more(true); return `${lpad(v, 5)}${lpad(d.dai.vl.includes(v) ? 210 + Math.floor(L.t / 5) : 0, 15)}${lpad(D + A, 15)}${lpad(D, 15)}${lpad(A, 15)}`; })];
show.dai = (L, d, a) => { const vs = dvl(d, a); return ['', `Source Mac Validation      : ${YN(d, 'src-mac')}`, `Destination Mac Validation : ${YN(d, 'dst-mac')}`, `IP Address Validation      : ${YN(d, 'ip')}`, '', ' Vlan     Configuration    Operation   ACL Match          Static ACL', ' ----     -------------    ---------   ---------          ----------', ...vs.map(v => { const f = d.dai.filt[v], on = d.dai.vl.includes(v); return `${lpad(v, 5)}     ${pad(on ? 'Enabled' : 'Disabled', 17)}${pad(on ? 'Active' : 'Inactive', 12)}${pad(f ? f.n : '', 19)}${f ? f.st ? 'Yes' : 'No' : ''}`; }), '', ' Vlan     ACL Logging      DHCP Logging      Probe Logging', ' ----     -----------      ------------      -------------', ...vs.map(v => `${lpad(v, 5)}     Deny             Deny              Off`), ...(a.v ? [] : daiS(L, d, vs))].join('\n'); };
show.daiStat = (L, d, a) => { const vs = dvl(d, a); return [...daiS(L, d, vs), '', ' Vlan   DHCP Permits    ACL Permits  Probe Permits   Source MAC Failures', ' ----   ------------    -----------  -------------   -------------------', ...vs.map(v => `${lpad(v, 5)}${lpad(d.sb.filter(b => b.vlan === v).length * 41, 15)}${lpad(d.dai.filt[v] ? 37 : 0, 15)}${lpad(0, 15)}${lpad(0, 22)}`)].join('\n'); };
show.daiIf = (L, d, a) => ['', ' Interface        Trust State     Rate (pps)    Burst Interval', ' ---------------  -----------     ----------    --------------', ...phys(d).filter(n => !a.i || a.i === n).map(n => { const i = d.ifs[n]; return ` ${pad(n, 17)}${pad(i.daiT ? 'Trusted' : 'Untrusted', 16)}${lpad(i.daiR >= 1e9 || (i.daiR == null && i.daiT) ? 'None' : i.daiR != null ? i.daiR : 15, 10)}${lpad(i.daiT && i.daiR == null ? 'N/A' : 1, 18)}`; })].join('\n');
show.arpacl = (L, d, a) => Object.entries(d.arpacl).filter(([n]) => !a.n || n === a.n).map(([n, l]) => [`ARP access list ${n}`, ...l.map(e => '    ' + arpTxt(e))].join('\n')).join('\n');
const arpTxt = e => `${e.act} ip ${e.ip === 'any' ? 'any' : 'host ' + n2ip(e.ip)} mac ${e.mac === 'any' ? 'any' : 'host ' + e.mac}${e.log ? ' log' : ''}`;
show.vs = (L, d, a) => ['Interface  Filter-type  Filter-mode  IP-address       Mac-address        Vlan', '---------  -----------  -----------  ---------------  -----------------  ----', ...phys(d).filter(n => d.ifs[n].vs && (!a.i || a.i === n)).flatMap(n => { const i = d.ifs[n], t = i.vs.mac ? 'ip-mac' : 'ip', l = d.sb.concat(d.sbs).filter(b => b.ifn === n), on = L.c.up[d.name + '|' + n]; if (!on) return [`${pad(n, 11)}${pad(t, 13)}inactive-no-active-vlan`]; return l.length ? l.map(b => `${pad(n, 11)}${pad(t, 13)}${pad('active', 13)}${pad(n2ip(b.ip), 17)}${pad(i.vs.mac ? macCol(b.mac) : '', 19)}${b.vlan}`) : [`${pad(n, 11)}${pad(t, 13)}${pad('active', 13)}${pad('deny-all', 17)}${pad(i.vs.mac ? 'deny-all' : '', 19)}${i.vlan}`]; })].join('\n');

// ================================================================ cartes de VLAN, interfaces de gestion, table ARP
show.vam = (L, d, a) => Object.entries(d.vam).filter(([n]) => !a.n || n === a.n).map(([n, m]) => Object.entries(m).map(([q, z]) => [`Vlan access-map "${n}"  ${q}`, '  Match clauses:', ...(z.m4.length ? ['    ip  address: ' + z.m4.join(' ')] : []), ...(z.m6.length ? ['    ipv6  address: ' + z.m6.join(' ')] : []), '  Action:', '    ' + z.act].join('\n')).join('\n')).join('\n');
show.vf = (L, d) => [...new Set(Object.values(d.vf))].map(n => `VLAN Map ${n} is filtering VLANs:\n  ${X.vtxt(Object.keys(d.vf).filter(v => d.vf[v] === n).map(Number))}`).join('\n');
show.mpp = (L, d) => Object.entries(d.mpp).map(([n, l]) => [`Management interface ${longIf(n)}`, '        Protocol        Packets processed', ...l.map(p => `        ${lpad(p, 8)}${lpad(12 + hash(n + p) % 80, 16)}`)].join('\n')).join('\n');
show.arp = (L, d) => ['Protocol  Address          Age (min)  Hardware Addr   Type   Interface', ...Object.keys(d.ifs).sort(ifSort).flatMap(n => { const i = d.ifs[n], s = X.segOf(L, d.name, n); if (i.ip == null || !s || !L.c.up[d.name + '|' + n]) return []; return [`Internet  ${pad(n2ip(i.ip), 24)}-   ${X.ifMac(d, n)}  ARPA   ${longIf(n)}`, ...s.ends.filter(e => e.d !== d.name).flatMap(e => { const o = L.D[e.d], ip = X.isDev(o) ? o.ifs[e.i].ip : o.ip; if (ip == null || !X.inNet(ip, i.ip, i.l)) return []; const r = X.hop(L, s, d.name, n, ip, { pr: 'x', s: i.ip, d: ip }, 0), w = r.o || (r.why !== 'dai' && r.why !== 'noarp' && r.why !== 'ps' && r.why !== 'nolink' ? { d: e.d } : null); return [`Internet  ${pad(n2ip(ip), 16)}${lpad(w ? hash(n2ip(ip)) % 40 : 0, 9)}   ${w ? X.macAt(L, s, w.d) : 'Incomplete    '}  ARPA${w ? '   ' + longIf(n) : ''}`]; })]; })].join('\n');

// ================================================================ lignes, sessions, connexion
const sess = (L, d, S) => { const o = d.busy.map(b => { const me = S.line === 'vty' && S.v === b.v; return { tty: b.v + 2, line: 'vty ' + b.v, user: b.u, from: b.from, idle: me ? '00:00:00' : b.idle || '00:00:12', me }; }); o.unshift({ tty: 0, line: 'con 0', user: S.line === 'con' ? S.user : '', from: '', idle: '00:00:00', me: S.line === 'con' }); return o; };
show.users = (L, d, a, S) => ['    Line       User       Host(s)              Idle       Location'].concat(sess(L, d, S).filter(x => x.me || x.line !== 'con 0').map(x => `${x.me ? '*' : ' '}${lpad(x.tty, 3)} ${pad(x.line, 11)}${pad(x.user, 11)}${pad('idle', 21)}${pad(x.idle, 9)}  ${x.from}`), '', '  Interface    User               Mode         Idle     Peer Address').join('\n');
show.line = (L, d, a, S) => { const u = sess(L, d, S), row = (n, t, l, ac) => { const x = u.find(z => z.tty === n && (n || z.me)); return `${x ? '*' : ' '}${lpad(n, 6)} ${t}                 -    ${lpad(l.acl ? l.acl.slice(0, 6) : '-', 6)}    -${lpad(x ? 3 : 0, 7)}       0     0/0       -`; }; return ['   Tty Typ     Tx/Rx    A Modem  Roty AccO AccI   Uses   Noise  Overruns   Int'].concat(row(0, 'CTY         ', d.con), ...d.vty.map((l, i) => row(i + 2, 'VTY         ', l))).join('\n'); };
show.lineOne = (L, d, S, v) => { const l = d.vty[v]; return [`   Tty Typ     Tx/Rx    A Modem  Roty AccO AccI   Uses   Noise  Overruns   Int`, `${lpad(v + 2, 7)} VTY                          -    -      -    ${lpad(l.acl ? l.acl : '-', 5)}      0       0     0/0       -`, '', `Line ${v + 2}, Location: "", Type: ""`, 'Length: 24 lines, Width: 80 columns', `Timeouts:      Idle EXEC    Idle Session   Modem Answer  Session   Dispatch`, `               ${l.tmo[0] || l.tmo[1] ? hms(l.tmo[0] * 60 + l.tmo[1]) : 'never   '}        never                        none     not set`, `Allowed input transports are ${l.tin === 'all' ? 'lapb-ta mop pad telnet rlogin ssh' : l.tin}.`, `Privilege level is ${l.priv}.`].join('\n'); };
show.ssh = d => d.rsa ? [`SSH Enabled - version ${d.sshv === 2 ? '2.0' : '1.99'}`, 'Authentication methods:publickey,keyboard-interactive,password', 'Authentication timeout: 120 secs; Authentication retries: 3', `Minimum expected Diffie Hellman key size : 2048 bits`, `IOS Keys in SECSH format(ssh-rsa, base64 encoded): ${d.host}.${d.dom}`, `Modulus Size : ${d.rsa} bits`, 'ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAABAQ' + X.hashPw(9, d.host + d.rsa).slice(18, 50)].join('\n') : 'SSH Disabled - version 2.0\n%Please create RSA keys to enable SSH (and of atleast 2048 bits for SSH v2).';
show.login = (L, d) => {
  if (!d.blk) return ['     No login delay has been applied.', '     No Quiet-Mode access list has been configured.', '', '     Router NOT enabled to watch for login Attacks'].join('\n'); const q = X.isQuiet(L, d);
  return [`     A login delay of ${d.dly || 1} seconds is applied.`, d.qacl ? `     Quiet-Mode access list ${d.qacl} is applied.` : '     No Quiet-Mode access list has been configured.', '', '     Router enabled to watch for login Attacks.', `     If more than ${d.blk.n - 1} login failures occur in ${d.blk.w} seconds or less,`, `     logins will be disabled for ${d.blk.b} seconds.`, '', ...(q ? [`     Router presently in Quiet-Mode.`, `     Will remain in Quiet-Mode for ${Math.ceil(d.quiet - L.t)} seconds.`, d.qacl ? `     Restricted logins filtered by applied ACL ${d.qacl}.` : '     Denying logins from all sources.'] : ['     Router presently in Normal-Mode.', '     Current Watch Window', `         Time remaining: ${Math.max(1, d.blk.w - Math.floor(L.t % d.blk.w))} seconds.`, `         Login failures for current window: ${d.fails.filter(t => L.t - t < d.blk.w).length}.`, `     Total login failures: ${d.nfail.length}.`])].join('\n');
};
show.loginFail = d => { if (!d.nfail.length) return '*** No logged failed login attempts with the device.***'; const by = {}; d.nfail.forEach(f => { const k = f.user + '|' + f.src; by[k] = Object.assign({ n: (by[k] ? by[k].n : 0) + 1 }, f); }); return [`Total failed logins: ${d.nfail.length}`, 'Detailed information about last 50 failures', '', 'Username        SourceIPAddr    lPort Count TimeStamp'].concat(Object.values(by).map(f => `${pad(f.user, 16)}${pad(f.src || 'LOCAL', 16)}${pad(f.port, 6)}${pad(f.n, 6)}${f.at}`)).join('\n'); };

// ================================================================ AAA
const mTxt = m => m.m === 'group' ? 'group ' + m.g : m.m;
const msTxt = ms => ms.map(mTxt).join(' ');
show.tacacs = d => Object.entries(d.tac).map(([n, s]) => { const t = d.stat['tac' + n] || { ok: 0, ko: 0, to: 0 }, c = t.ok + t.ko, l = (a, b) => `${lpad(a, 26)} ${lpad(b, 10)}`; return [`Tacacs+ Server -  public  :`, `               Server name: ${n}`, `            Server address: ${s.ip != null ? txt(s.ip) : ''}`, `               Server port: ${s.port || 49}`, l('Socket opens:', c + t.to + (t.cf || 0)), l('Socket closes:', c + t.to + (t.cf || 0)), l('Socket aborts:', 0), l('Socket errors:', 0), l('Socket Timeouts:', t.to), l('Failed Connect Attempts:', t.to + (t.cf || 0)), l('Total Packets Sent:', c * 2), l('Total Packets Recv:', c * 2), '             Server Status: Alive'].join('\n'); }).join('\n\n');
show.aaaSrv = d => Object.entries(d.rad).map(([n, s], k) => { const t = d.stat['rad' + n] || { ok: 0, ko: 0, to: 0 }, q = t.ok + t.ko; return [`RADIUS: id ${k + 1}, priority ${k + 1}, host ${s.ip != null ? txt(s.ip) : '0.0.0.0'}, auth-port ${s.auth || 1812}, acct-port ${s.acct || 1813}, hostname ${n}`, `     State: current ${t.to && !q ? 'DEAD' : 'UP'}, duration ${q || t.to ? 214 : 600}s, previous duration 0s`, `     Dead: total time 0s, count ${t.to && !q ? 1 : 0}`, '     Quarantined: No', `     Authen: request ${q + t.to * 4}, timeouts ${t.to * 4}, failover 0, retransmission ${t.to * 3}`, `             Response: accept ${t.ok}, reject ${t.ko}, challenge 0`, `             Response: unexpected 0, server error 0, incorrect 0, time 9ms`, `             Transaction: success ${q}, failure ${t.to}`].join('\n'); }).join('\n\n');
show.methods = d => { if (!d.aaa.nm) return ''; const o = [], q = (t, h) => { o.push(t); Object.entries(h).forEach(([n, ms]) => o.push(`  name=${n} valid=TRUE id=${(hash(t + n) & 0xffffff).toString(16).toUpperCase()} :state=ALIVE : ${ms.map(m => m.m === 'group' ? 'SERVER_GROUP ' + m.g : m.m.toUpperCase().replace('IF-AUTHENTICATED', 'IF_AUTHENTICATED')).join('  ')}`)); }; q('authen queue=AAA_ML_AUTHEN_LOGIN', d.aaa.login); q('author queue=AAA_ML_AUTHOR_SHELL', d.aaa.exec); Object.entries(d.aaa.cmds).forEach(([l, h]) => q(`author queue=AAA_ML_AUTHOR_CMD level=${l}`, h)); return o.join('\n'); };

show.radGrp = d => { const g = Object.entries(d.grp).filter(([, x]) => x.t === 'rad').map(([n, x]) => [n, x.s]); g.unshift(['radius', Object.keys(d.rad)]); return g.map(([n, s]) => [`Server group ${n}`, '    Sharecount = 1  sg_unconfigured = FALSE', '    Type = standard  Memlocks = 1', ...s.flatMap(k => { const v = d.rad[k], t = d.stat['rad' + k] || { ok: 0, ko: 0, to: 0 }; return v ? [`    Server(${v.ip != null ? txt(v.ip) : '0.0.0.0'}:${v.auth || 1812},${v.acct || 1813},${k}) Transactions:`, `    Authen: ${t.ok + t.ko}   Author: 0       Acct: 0`, '    Server_auto_test_enabled: FALSE', '     Keywrap enabled: FALSE'] : []; })].join('\n')).join('\n'); };
show.lockout = d => ['', '        Local-user          Lock time', ...Object.entries(d.users).filter(([, u]) => u.lock).map(([n, u]) => `        ${pad(n, 20)}${u.lock}`), ''].join('\n');

// ================================================================ CoPP
const rateTxt = n => Math.round(n);
function actLines(c, k, z, ind) {
  const a = c.act; if (!a) return []; const s = ' '.repeat(ind); if (a.k === 'drop') return [s + 'drop']; const l = X.lossOf(c, k.bps, k.pps), xp = Math.round(z.xp), cp = Math.round(z.p) - xp, W = { transmit: 'transmit ', drop: 'drop ' };
  return [s + 'police:', s + (a.unit === 'pps' ? `    rate ${a.rate} pps, burst ${a.burst} packets` : `    cir ${a.rate} bps, bc ${a.burst} bytes`), `${s}  conformed ${cp} packets, ${Math.round(z.b - z.xb)} bytes; actions:`, `${s}    ${W[a.ca]}`, `${s}  exceeded ${xp} packets, ${Math.round(z.xb)} bytes; actions:`, `${s}    ${W[a.ea]}`, `${s}  conformed ${rateTxt(a.unit === 'pps' ? k.pps * (1 - l) : k.bps * (1 - l))} ${a.unit === 'pps' ? 'pps' : 'bps'}, exceeded ${rateTxt(a.unit === 'pps' ? k.pps * l : k.bps * l)} ${a.unit === 'pps' ? 'pps' : 'bps'}`];
}
const DS = n => Object.keys(X.DSCP).find(k => X.DSCP[k] === n) || n;
const mLine = m => m.k === 'acl' ? 'access-group name ' + m.v : m.k === 'dscp' ? `dscp ${DS(m.n)} (${m.n})` : m.k === 'proto' ? 'protocol ' + m.v : 'any';
show.cpPol = (L, d, only) => {
  const pm = d.cp && d.pm[d.cp]; if (!pm) return ''; const T = L.c.cp[d.name], dt = Math.max(2, L.t - (d.cpAt || 0)), o = ['', ' Control Plane ', '', `  Service-policy input: ${d.cp}`];
  for (const c of X.classesOf(pm)) { if (only && c.n !== only) continue; const k = T.K[c.n] || { pps: 0, bps: 0 }, cm = d.cm[c.n], l = X.lossOf(c, k.bps, k.pps), z0 = (d.cpc || {})[c.n] || { p: 0, b: 0, xp: 0, xb: 0 }, z = { p: z0.p + k.pps * dt, b: z0.b + k.bps / 8 * dt, xp: z0.xp + k.pps * dt * l, xb: z0.xb + k.bps / 8 * dt * l }; o.push('', `    Class-map: ${c.n} (match-${c.n === 'class-default' || (cm && cm.any) ? 'any' : 'all'})  `, `      ${Math.round(z.p)} packets, ${Math.round(z.b)} bytes`, `      5 minute offered rate ${rateTxt(k.bps) || '0000'} bps, drop rate ${rateTxt(k.bps * l) || '0000'} bps`, ...(cm ? cm.m.map(m => '      Match: ' + mLine(m)) : ['      Match: any ']), ...actLines(c, k, z, 6)); }
  return o.join('\n');
};
show.pm = (d, only) => Object.entries(d.pm).filter(([n]) => !only || n === only).map(([n, p]) => [`  Policy Map ${n}`].concat(p.cl.flatMap(c => [`    Class ${c.n}`, ...(!c.act ? [] : c.act.k === 'drop' ? ['      drop'] : [c.act.unit === 'pps' ? `     police rate ${c.act.rate} pps burst ${c.act.burst} packets` : `     police cir ${c.act.rate} bc ${c.act.burst}`, `       conform-action ${c.act.ca} `, `       exceed-action ${c.act.ea} `])])).join('\n')).join('\n\n');
show.cm = (d, only) => Object.entries(d.cm).filter(([n]) => !only || n === only).map(([n, c], k) => [` Class Map match-${c.any ? 'any' : 'all'} ${n} (id ${k + 1})`, ...(c.m.length ? c.m.map(m => '   Match ' + mLine(m)) : ['   Match none']), ''].join('\n')).concat(only ? [] : [' Class Map match-any class-default (id 0)\n   Match any ']).join('\n');
show.cpu = (L, d) => {
  const T = L.c.cp[d.name], c = T.cpu, ad = f => f.pps * (1 - f.loss), sum = q => T.fl.filter(q).reduce((a, f) => a + ad(f), 0) * 0.0045, P = [['IP Input', sum(f => f.pr === 'icmp' || (f.pr === 'udp' && f.dp !== 161 && f.dp !== 123)), 143], ['SSH Process', sum(f => f.pr === 'tcp' && f.dp === 22), 402], ['BGP Router', sum(f => f.adj && f.pr === 'tcp') + 0.02, 318], ['TCP Protocols', sum(f => f.pr === 'tcp' && f.dp !== 22 && !f.adj), 201], ['SNMP ENGINE', sum(f => f.dp === 161) + 0.3, 377], ['OSPF-1 Hello', 0.08, 512], ['NTP', 0.07, 288], ['TPLUS', 0.05, 231]].sort((a, b) => b[1] - a[1]), pc = x => lpad(x.toFixed(2) + '%', 6);
  return [`CPU utilization for five seconds: ${c}%/${Math.max(0, Math.round(c * 0.2))}%; one minute: ${Math.max(3, c - 2)}%; five minutes: ${Math.max(3, c - 5)}%`, ' PID Runtime(ms)     Invoked      uSecs   5Sec   1Min   5Min TTY Process '].concat(P.map(([n, v, id]) => `${lpad(id, 4)}${lpad(Math.round(v * 41000 + 900), 12)}${lpad(Math.round(v * 90000 + 4000), 12)}${lpad(120 + hash(n) % 300, 11)} ${pc(v)} ${pc(v * 0.96)} ${pc(v * 0.9)}   0 ${n}`)).join('\n');
};

// ================================================================ divers
show.log = d => ['Syslog logging: enabled (0 messages dropped, 3 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', 'No Active Message Discriminator.', '', '    Console logging: level debugging', '    Monitor logging: level debugging', `    Buffer logging:  level debugging, ${d.log.length} messages logged`, '', 'Log Buffer (102400 bytes):', ''].concat(d.log).join('\n');
show.version = (L, d) => ['Cisco IOS XE Software, Version 17.09.04a', `Cisco IOS Software [Cupertino], ${d.kind === 'sw' ? 'Catalyst L3 Switch Software (CAT9K_IOSXE)' : 'c8000be Software (X86_64_LINUX_IOSD-UNIVERSALK9-M)'}, Version 17.9.4a, RELEASE SOFTWARE (fc5)`, '', `${d.host} uptime is ${d.up || '6 weeks, 2 days, 4 hours, 11 minutes'}`, `System returned to ROM by ${d.up ? 'power-on' : 'reload'}`, '', `cisco ${d.model} processor with 8 GB of physical memory.`, `Processor board ID ${d.sn}`, '', 'Configuration register is 0x2102'].join('\n');
const DBT = { rpf: 'IP CEF:\n  IP CEF drops for RPF debugging is on', nd: 'Generic IPv6:\n  ICMPv6 Neighbor Discovery events debugging is on', tac: 'General OS:\n  TACACS+ events debugging is on', rad: 'Radius protocol debugging is on', authen: 'General OS:\n  AAA Authentication debugging is on', author: 'General OS:\n  AAA Authorization debugging is on' };
show.debug = d => Object.keys(d.dbg).filter(k => d.dbg[k]).map(k => DBT[k]).join('\n');

// ================================================================ show running-config
const spw = (d, p) => p.t === 0 && d.spe ? `7 ${X.enc7(p.pw, hash(d.host + p.pw) % 15)}` : p.t === 0 ? p.pw : p.t === 7 ? `7 ${X.enc7(p.pw, hash(d.host + p.pw) % 15)}` : `${p.t} ${p.h}`;
const rpfTxt = (six, q) => ` ip${six ? 'v6' : ''} verify unicast source reachable-via ${q.mode}${q.def ? ' allow-default' : ''}${q.acl ? ' ' + q.acl : ''}`, ATT = { dt: 'device-tracking', rag: 'ipv6 nd raguard', dhg: 'ipv6 dhcp guard', sg: 'ipv6 source-guard' }, att = i => ['dt', 'rag', 'dhg', 'sg'].filter(k => i[k]).map(k => ` ${ATT[k]}${k === 'dt' && i[k] === 'default' ? '' : ' attach-policy ' + i[k]}`);
function lineCfg(d, l, con) {
  const o = [` exec-timeout ${l.tmo[0]} ${l.tmo[1]}`]; if (l.priv !== 1) o.push(' privilege level ' + l.priv); if (l.pw) o.push(' password ' + spw(d, l.pw)); if (l.sync) o.push(' logging synchronous'); if (l.acl) o.push(` access-class ${l.acl} in`); if (l.acl6) o.push(` ipv6 access-class ${l.acl6} in`);
  if (d.aaa.nm) { for (const [k, v] of Object.entries(l.cx)) o.push(` authorization commands ${k} ${v}`); if (l.ex) o.push(' authorization exec ' + l.ex); if (l.ll) o.push(' login authentication ' + l.ll); } else if (l.login === 'local') o.push(' login local'); else if (l.login === 'line') o.push(' login'); else if (!con) o.push(' no login');
  if (con) o.push(' stopbits 1'); else o.push(' transport input ' + l.tin); return o;
}
const mLn = m => ' match ' + mLine(m).replace(/ \(\d+\)$/, '');
X.runIf = (L, d, n) => {
  const i = d.ifs[n], o = ['interface ' + longIf(n)], six = has6(i), lv = (k, w) => { const q = i.storm[k]; if (q) { const u = q.unit === '%' ? '' : q.unit + ' ', f = v => q.unit === '%' ? v.toFixed(2) : v; o.push(` storm-control ${w} level ${u}${f(q.u)}${q.lo != null ? ' ' + f(q.lo) : ''}`); } }; if (i.desc) o.push(' description ' + i.desc);
  if (i.l2) {
    if (i.vlan !== 1) o.push(` switchport access vlan ${i.vlan}`); if (i.trunk) { if (i.allow) o.push(' switchport trunk allowed vlan ' + i.allow); o.push(' switchport mode trunk'); } else if (i.acc) o.push(' switchport mode access'); if (i.voice) o.push(` switchport voice vlan ${i.voice}`);
    const p = i.ps; if (p.max !== 1) o.push(' switchport port-security maximum ' + p.max); if (p.viol !== 'shutdown') o.push(' switchport port-security violation ' + p.viol); if (p.age) o.push(' switchport port-security aging time ' + p.age); if (p.sticky) o.push(' switchport port-security mac-address sticky'); p.macs.forEach(m => o.push(` switchport port-security mac-address ${m.st ? 'sticky ' : ''}${m.m}${m.v === i.voice ? ' vlan voice' : ''}`)); if (p.on) o.push(' switchport port-security');
    if (i.daiT) o.push(' ip arp inspection trust'); if (i.daiR != null) o.push(` ip arp inspection limit ${i.daiR >= 1e9 ? 'none' : 'rate ' + i.daiR}`);
  } else if (d.kind === 'sw' && !/^(Vl|Lo)/.test(n)) o.push(' no switchport');
  if (i.ip != null) o.push(` ip address ${n2ip(i.ip)} ${n2ip(maskOf(i.l))}`); else if (!i.l2) o.push(' no ip address'); i.help.forEach(h => o.push(' ip helper-address ' + n2ip(h))); if (i.relT) o.push(' ip dhcp relay information trusted');
  if (i.in4) o.push(` ip access-group ${i.in4} in`); if (i.out4) o.push(` ip access-group ${i.out4} out`); if (!i.unr) o.push(' no ip unreachables'); if (i.rpf4) o.push(rpfTxt(false, i.rpf4)); if (i.shut) o.push(' shutdown');
  if (i.ll) o.push(` ipv6 address ${f6(i.ll)} link-local`); i.v6.forEach(x => o.push(` ipv6 address ${f6(x.a)}/${x.l}`)); if (i.en6) o.push(' ipv6 enable'); if (i.mtu6 !== 1500) o.push(` ipv6 mtu ${i.mtu6}`); if (!i.unr6) o.push(' no ipv6 unreachables'); if (i.rly6) o.push(` ipv6 dhcp relay destination ${f6(i.rly6)}`); if (i.in6) o.push(` ipv6 traffic-filter ${i.in6} in`); if (i.out6) o.push(` ipv6 traffic-filter ${i.out6} out`); if (i.rpf6) o.push(rpfTxt(true, i.rpf6)); o.push(...att(i));
  lv('bc', 'broadcast'); lv('mc', 'multicast'); lv('uc', 'unicast'); if (i.storm.act) o.push(' storm-control action ' + i.storm.act); if (i.pf) o.push(' spanning-tree portfast'); if (i.vs) o.push(' ip verify source' + (i.vs.mac ? ' mac-check' : '')); if (i.snR != null) o.push(' ip dhcp snooping limit rate ' + i.snR); if (i.snT) o.push(' ip dhcp snooping trust'); return o.join('\n');
};
X.runCfg = (L, dn) => {
  const d = L.D[dn], A = d.aaa, o = [], b = (...x) => { if (x.length) o.push(...x, '!'); }, M = (p, h) => Object.entries(h).map(([n, ms]) => `${p} ${n} ${msTxt(ms)}`);
  b('version 17.9', 'service timestamps debug datetime msec localtime', 'service timestamps log datetime msec localtime', ...(d.spe ? ['service password-encryption'] : [])); b('hostname ' + d.host); if (d.en.s || d.en.p) b(...(d.en.s ? [`enable secret ${d.en.s.t} ${d.en.s.h}`] : []), ...(d.en.p ? ['enable password ' + spw(d, d.en.p)] : []));
  if (A.nm) {
    b('aaa new-model'); for (const [n, g] of Object.entries(d.grp)) b(`aaa group server ${g.t === 'tac' ? 'tacacs+' : 'radius'} ${n}`, ...g.s.map(s => ' server name ' + s));
    b(...M('aaa authentication login', A.login), ...(A.enable ? ['aaa authentication enable default ' + msTxt(A.enable)] : []), ...(A.maxf ? ['aaa local authentication attempts max-fail ' + A.maxf] : []), ...(A.console ? ['aaa authorization console'] : []), ...(A.cfgc ? ['aaa authorization config-commands'] : []), ...M('aaa authorization exec', A.exec), ...Object.entries(A.cmds).flatMap(([l, h]) => M('aaa authorization commands ' + l, h)), ...Object.entries(A.acct).map(([k, x]) => `aaa accounting ${k} default start-stop ${msTxt(x.ms)}`));
  } else b('no aaa new-model');
  if (d.tz.n !== 'UTC' || d.tz.o) b(`clock timezone ${d.tz.n} ${Math.trunc(d.tz.o / 60)} ${Math.abs(d.tz.o % 60)}`, ...(d.dst ? [`clock summer-time ${d.dst} recurring last Sun Mar 2:00 last Sun Oct 3:00`] : [])); if (d.dom) b('ip domain name ' + d.dom); if (d.relAll) b('ip dhcp relay information trust-all'); if (d.r6) b('ipv6 unicast-routing'); if (d.logF) b('login on-failure log'); if (d.logS) b('login on-success log');
  if (d.sn.vl.length) o.push('ip dhcp snooping vlan ' + X.vtxt(d.sn.vl)); if (!d.sn.o82) o.push('no ip dhcp snooping information option'); if (d.sn.allow) o.push('ip dhcp snooping information option allow-untrusted'); if (d.sn.on) b('ip dhcp snooping'); if (d.dai.val.length) o.push('ip arp inspection validate ' + d.dai.val.join(' ')); for (const [v, f] of Object.entries(d.dai.filt)) o.push(`ip arp inspection filter ${f.n} vlan ${v}${f.st ? ' static' : ''}`); if (d.dai.vl.length) b('ip arp inspection vlan ' + X.vtxt(d.dai.vl));
  const E = (k, h, f) => { for (const [n, p] of Object.entries(d[k])) b(`${h} ${n}`, ...f(p)); };
  E('dtp', 'device-tracking policy', p => [...(p.trust ? [' trusted-port'] : []), ...(p.role !== 'node' ? [' device-role ' + p.role] : []), ...(p.lvl !== 'guard' ? [' security-level ' + p.lvl] : []), ...(p.lim != null ? [' limit address-count ' + p.lim] : []), ...(p.trk ? [' tracking ' + p.trk] : [])]);
  E('ragp', 'ipv6 nd raguard policy', p => [...(p.trust ? [' trusted-port'] : []), ...(p.role !== 'host' ? [' device-role ' + p.role] : []), ...(p.pref ? [' router-preference maximum ' + p.pref] : []), ...(p.pl ? [' match ra prefix-list ' + p.pl] : [])]);
  E('dhgp', 'ipv6 dhcp guard policy', p => [...(p.trust ? [' trusted-port'] : []), ...(p.role !== 'client' ? [' device-role ' + p.role] : [])]); E('sgp', 'ipv6 source-guard policy', p => [...(p.trust ? [' trusted'] : []), ...(p.ll ? [' permit link-local'] : []), ...(p.noauto ? [' deny global-autoconf'] : [])]);
  if (d.dtlog.drop) b('device-tracking logging packet drop'); if (d.dtlog.theft) b('device-tracking logging theft'); d.sbind.forEach(x => b(`device-tracking binding vlan ${x.vlan} ${txt(x.a)} interface ${x.ifn} ${x.mac}`)); b(...d.erc.c.map(c => 'errdisable recovery cause ' + c), ...(d.erc.t !== 300 ? ['errdisable recovery interval ' + d.erc.t] : []));
  b(...Object.entries(d.users).map(([n, u]) => `username ${n}${u.priv !== 1 ? ' privilege ' + u.priv : ''}${u.sec ? (u.sec.t === 0 || u.sec.t === 7 ? ' password ' + (u.sec.t === 0 && !d.spe ? '0 ' : '') : ' secret ') + spw(d, u.sec) : ''}`));
  for (const [n, c] of Object.entries(d.cm)) b(`class-map match-${c.any ? 'any' : 'all'} ${n}`, ...c.m.map(mLn)); for (const [n, p] of Object.entries(d.pm)) b(`policy-map ${n}`, ...p.cl.flatMap(c => [` class ${c.n}`, ...(!c.act ? [] : c.act.k === 'drop' ? ['  drop'] : [c.act.unit === 'pps' ? `  police rate ${c.act.rate} pps burst ${c.act.burst} packets` : `  police cir ${c.act.rate} bc ${c.act.burst}`, `   conform-action ${c.act.ca} `, `   exceed-action ${c.act.ea} `])]));
  for (const [n, m] of Object.entries(d.vam)) for (const [q, z] of Object.entries(m)) b(`vlan access-map ${n} ${q}`, ...(z.m4.length ? [' match ip address ' + z.m4.join(' ')] : []), ...(z.m6.length ? [' match ipv6 address ' + z.m6.join(' ')] : []), ' action ' + z.act); b(...[...new Set(Object.values(d.vf))].map(n => `vlan filter ${n} vlan-list ${X.vtxt(Object.keys(d.vf).filter(v => d.vf[v] === n).map(Number))}`)); for (const [v, c] of Object.entries(d.vc)) b('vlan configuration ' + v, ...att(c));
  for (const i of Object.keys(d.ifs).sort(ifSort)) b(X.runIf(L, d, i)); if (d.extra) b(...d.extra.split('\n')); if (d.kind === 'rt') b(`${d.http ? '' : 'no '}ip http server`, `${d.https ? '' : 'no '}ip http secure-server`);
  const nx = r => r.ifn ? longIf(r.ifn) + (r.nh != null ? ' ' + txt(r.nh) : '') : txt(r.nh); b(...d.routes.filter(r => !isV6(r.p)).map(r => `ip route ${n2ip(r.p)} ${n2ip(maskOf(r.l))} ${nx(r)}${r.ad > 1 ? ' ' + r.ad : ''}`)); b(...(d.tacSrc ? ['ip tacacs source-interface ' + longIf(d.tacSrc)] : []), ...(d.radSrc ? ['ip radius source-interface ' + longIf(d.radSrc)] : []), ...(d.rsa ? ['ip ssh version 2'] : []));
  for (const x of d.sbs) o.push(`ip source binding ${macCol(x.mac)} vlan ${x.vlan} ${n2ip(x.ip)} interface ${x.ifn}`); for (const [k, a] of Object.entries(d.acl)) b(`ip access-list ${a.std ? 'standard' : 'extended'} ${k}`, ...a.ent.map(e => ` ${e.seq} ${aceTxt(e, a.std)}`)); b(...d.routes.filter(r => isV6(r.p)).map(r => `ipv6 route ${f6(r.p)}/${r.l} ${nx(r)}`)); for (const [k, l] of Object.entries(d.pl6)) b(...l.map(x => `ipv6 prefix-list ${k} seq ${x.seq} ${x.act} ${f6(x.p)}/${x.l}${x.ge ? ' ge ' + x.ge : ''}${x.le ? ' le ' + x.le : ''}`)); for (const [k, l] of Object.entries(d.arpacl)) b('arp access-list ' + k, ...l.map(e => ' ' + arpTxt(e)));
  const ky = s => s.key == null ? [] : [' key ' + spw(d, { t: 0, pw: s.key })], ad = s => s.ip == null ? [] : [` address ${isV6(s.ip) ? 'ipv6' : 'ipv4'} ${txt(s.ip)}`]; for (const [n, s] of Object.entries(d.tac)) b('tacacs server ' + n, ...ad(s), ...ky(s), ...(s.tmo ? [' timeout ' + s.tmo] : [])); for (const [n, s] of Object.entries(d.rad)) b('radius server ' + n, ...ad(s).map(x => `${x} auth-port ${s.auth || 1812} acct-port ${s.acct || 1813}`), ...(s.tmo ? [' timeout ' + s.tmo] : []), ...(s.rtx != null ? [' retransmit ' + s.rtx] : []), ...ky(s));
  for (const [k, a] of Object.entries(d.acl6)) b('ipv6 access-list ' + k, ...a.ent.map(e => ` sequence ${e.seq} ${aceTxt(e)}`)); b(...d.snmp.map(s => `snmp-server community ${s.c} RO${s.a ? ' ' + s.a : ''}`)); if (d.kind === 'rt') { b('control-plane', ...(d.cp ? [' service-policy input ' + d.cp] : [])); if (Object.keys(d.mpp).length) b('control-plane host', ...Object.entries(d.mpp).map(([n, l]) => ` management-interface ${longIf(n)} allow ${l.join(' ')}`)); }
  o.push('line con 0', ...lineCfg(d, d.con, true)); let s = 0; const T = d.vty.map(l => lineCfg(d, l).join('\n')); for (let v = 1; v <= 16; v++) if (v === 16 || v === 5 || T[v] !== T[s]) { o.push(`line vty ${s}${v - 1 > s ? ' ' + (v - 1) : ''}`, T[s]); s = v; } o.push('!', 'end'); return o.join('\n');
};
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime — cours CCIE « Services dual-stack » (4.5) : modèle IOS XE 17.9 sans DOM.
   L'état persistant vit dans L.D (configuration, baux, table NAT) et L.st (états HSRP et VRRP, objets suivis, durées de bascule).
   compute(L) en dérive L.c : routes IPv4 et IPv6 par VRF, élections, sondes, annonces de routeur entendues, sources NTP. Un paquet suit
   son vrai chemin : ACL, traduction, table de la VRF, paire VASI, ARP ou ND du prochain saut. Les coupures sont mesurées au pire cas.
   Le DHCP vient du cours enadhcp, HSRP, VRRP et NAT du cours encsvc, la paire VASI du principe de cciroute : tout est recopié ici sous
   G.CSRV, sans lien avec ces cours. Les sorties « show » sont en fin de fichier, la grammaire des commandes dans engine.js. */
(function (G) {
'use strict';
const X = G.CSRV = {};
// ================================================================ utilitaires IPv4
const two = n => String(n).padStart(2, '0');
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ip2n = s => { const p = String(s == null ? '' : s).split('.'); if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || +x > 255)) return null; return p.reduce((a, x) => a * 256 + +x, 0) >>> 0; };
const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const maskOf = l => l <= 0 ? 0 : (0xffffffff << (32 - l)) >>> 0;
const lenOf = m => { let n = 0; for (let i = 31; i >= 0; i--) { if (m >>> i & 1) n++; else break; } return n; };
const isMask = m => m != null && maskOf(lenOf(m)) === m;
const netOf = (a, m) => (a & m) >>> 0;
const same = (a, b, m) => netOf(a, m) === netOf(b, m);
const bcast = (a, m) => (netOf(a, m) | ~m) >>> 0;
const cidr = s => { const [a, l] = String(s).split('/'); return { ip: ip2n(a), m: maskOf(+l), l: +l }; };
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 1540483477); return (h ^ h >>> 15) >>> 0; };
const clone = o => JSON.parse(JSON.stringify(o));
const FULL = 0xffffffff;

// ================================================================ utilitaires IPv6 : une adresse est une chaîne de 32 chiffres hexadécimaux
const Z6 = '0'.repeat(32);
function p6(s) {
  s = String(s || '').toLowerCase(); if (!/^[0-9a-f:]+$/.test(s) || !s.includes(':')) return null; const h = s.split('::'); if (h.length > 2) return null;
  const f = x => x === '' ? [] : x.split(':'), a = f(h[0]), b = h.length === 2 ? f(h[1]) : []; if (h.length === 1 ? a.length !== 8 : a.length + b.length > 7) return null;
  const g = h.length === 1 ? a : [...a, ...Array(8 - a.length - b.length).fill('0'), ...b]; if (g.some(x => !/^[0-9a-f]{1,4}$/.test(x))) return null; return g.map(x => x.padStart(4, '0')).join('');
}
function f6(h, low) {
  const g = h.match(/.{4}/g).map(x => parseInt(x, 16).toString(16)); let bs = -1, bl = 1; for (let i = 0; i < 8; i++) { let j = i; while (j < 8 && g[j] === '0') j++; if (j - i > bl) { bs = i; bl = j - i; } if (j > i) i = j; }
  const s = bs < 0 ? g.join(':') : g.slice(0, bs).join(':') + '::' + g.slice(bs + bl).join(':'); return low ? s : s.toUpperCase();
}
const big = h => BigInt('0x' + h), unbig = b => b.toString(16).padStart(32, '0');
const mk6 = l => ((1n << BigInt(l)) - 1n) << BigInt(128 - l);
const net6 = (h, l) => l === 128 ? h : unbig(big(h) & mk6(l));
const in6 = (h, p, l) => net6(h, l) === net6(p, l);
const pfx6 = s => { const [a, l] = String(s).split('/'), h = p6(a); return h == null || !/^\d+$/.test(l || '') || +l > 128 ? null : { ip: h, l: +l }; };
const join6 = (p, l, sub) => unbig((big(p) & mk6(l)) | (big(sub) & ~mk6(l) & ((1n << 128n) - 1n)));
const macHex = m => m.replace(/\./g, '');
const eui = m => { const h = macHex(m); return (parseInt(h.slice(0, 2), 16) ^ 2).toString(16).padStart(2, '0') + h.slice(2, 6) + 'fffe' + h.slice(6); };
const llOf = m => 'fe80' + '0'.repeat(12) + eui(m);
const isLL = h => /^fe[89ab]/.test(h);
const iid = s => { const a = hash('i' + s), b = hash(s + 'd'); return ((a & 0x3fffffff) >>> 0).toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0'); };

// ================================================================ matériel
const RTP = ['Gi0/0/0', 'Gi0/0/1', 'Gi0/0/2', 'Gi0/0/3'], SWP = Array.from({ length: 8 }, (_, k) => 'Gi1/0/' + (k + 1));
const HW = {
  'rt-siege01': { model: 'C8300-1N1S-4T2X', mac: '6c8b.d3f0.11' }, 'rt-siege02': { model: 'C8300-1N1S-4T2X', mac: '6c8b.d3f0.12' }, 'rt-stade01': { model: 'C8200-1N-4T', mac: '6c8b.d3f0.21' }, 'rt-stade02': { model: 'C8200-1N-4T', mac: '6c8b.d3f0.22' },
  'rt-bout01': { model: 'C8200L-1N-4T', mac: '70ea.1ab5.31' }, 'rt-bout02': { model: 'C8200L-1N-4T', mac: '70ea.1ab5.32' }, 'rt-fai01': { model: 'ASR1001-HX', mac: '0c75.bd10.70' }, 'rt-fai02': { model: 'ASR1001-HX', mac: '0c75.bd10.71' }, 'rt-inet01': { model: 'ASR1001-HX', mac: '0c75.bd10.7f' }, 'rt-part01': { model: 'C8200-1N-4T', mac: '5c31.92aa.41' },
  'sw-siege01': { model: 'C9300-24T', mac: '7c21.0e4a.c1', sw: true }, 'sw-stade01': { model: 'C9300-24T', mac: '7c21.0e4a.d1', sw: true },
};
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['loopback', 'Lo', 'Loopback'], ['vasileft', 'vasileft', 'vasileft'], ['vasiright', 'vasiright', 'vasiright']];
function normIf(t) {
  const m = String(t || '').toLowerCase().replace(/\s+/g, '').match(/^([a-z]+)(\d+(?:\/\d+)*(?:\.\d+)?)$/); if (!m) return null;
  const c = IFT.filter(i => i[0].startsWith(m[1])), x = c.length === 1 ? c[0] : null; return x && (x[1] === 'Gi' ? /^\d+\/\d+\/\d+(\.\d+)?$/ : /^\d+$/).test(m[2]) ? x[1] + m[2] : null;
}
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(x[1].length) : n; };
const ifKey = s => s.replace(/\d+/g, d => d.padStart(5, '0')), ifSort = (a, b) => ifKey(a) < ifKey(b) ? -1 : 1, parent = n => n.split('.')[0], isVasi = n => /^vasi/.test(n || ''), virt = n => /^(Lo|vasi)/.test(n);
const mateOf = n => n.startsWith('vasileft') ? 'vasiright' + n.slice(8) : 'vasileft' + n.slice(9);
const mkIf = (o = {}) => Object.assign({ desc: '', shut: false, vlan: null, vrf: '', ip: null, mask: null, sec: [], dhcp: false, lease: null, noReq: [], cidIf: null, agIn: null, agOut: null, nat: null, help: [], trust: false,
  v6: false, ll: null, a6: [], auto6: false, autoDef: false, c6: false, l6: null, pd: null, lpd: null, M: false, O: false, noA: [], raSup: false, raLife: 1800, raInt: 200, rp: 'medium', reach: 0, s6: null, r6: [], hsv: 1, hs: {}, vr: {} }, o);
const mkStat = () => ({ rx: {}, tx: {}, fw: {} });
const mkPool = () => ({ net: null, mask: null, host: null, cid: null, hw: null, gw: [], dns: [], dom: null, lease: [1, 0, 0], opt: {}, ns: null, bf: null, vrf: '', imp: false, mark: null });
const mkPool6 = () => ({ addr: null, life: [172800, 86400], pd: null, pdLife: [2592000, 604800], dns: [], dom: null, link: [], imp: false, vrf: '' });
function mkDev(name) {
  const hw = HW[name], P = hw.sw ? SWP : RTP, d = { kind: hw.sw ? 'sw' : 'rt', name, host: name, model: hw.model, mac: hw.mac, ports: P, ifs: {}, vrf: {}, routes: [], routes6: [], acl: {}, rm: {}, trk: {}, sla: {}, v3: false, uni6: false, svc: true,
    nat: { st: [], dyn: [], out: [], pool: {}, tr: [], hits: 0, miss: 0, exp: 0, id: 1, pid: 1, tmo: {}, drop: 0 }, ntp: { srv: [], auth: false, keys: {}, trust: [], src: null, master: null },
    dh: { ex: [], pools: {}, ping: 2, pto: 500, o82: false, vpn: false, tall: false, smart: false, pol: 'replace', bind: [], conf: [], st: mkStat() }, d6: { pools: {}, loc: {}, bind: [], st: mkStat(), vrfOn: false }, dbg: {}, log: [], saved: true };
  P.forEach(p => { d.ifs[p] = mkIf({ shut: !hw.sw }); }); return d;
}
const macOf = (d, n) => d.mac + two(isVasi(n) ? 0 : Math.max(0, d.ports.indexOf(parent(n))));
const duidOf = d => ('00030001' + macHex(d.mac + '00')).toUpperCase();

// ================================================================ horloge et journal
const T0 = Date.UTC(2027, 4, 14, 6, 30, 0); // vendredi 14 mai 2027, 8 h 30 à Paris
const localMs = (L, t) => T0 + 7200000 + (L.off || 0) + Math.floor((t == null ? L.t : t) * 1000);
const hour = (t, ms) => `${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}${ms ? '.' + String(t.getUTCMilliseconds()).padStart(3, '0') : ''}`;
const fmtClock = L => { const t = new Date(localMs(L)); return `${hour(t, true)} CEST ${DAY[t.getUTCDay()]} ${MON[t.getUTCMonth()]} ${t.getUTCDate()} ${t.getUTCFullYear()}`; };
const ampm = (L, s) => { const t = new Date(localMs(L, s)), h = t.getUTCHours(); return `${MON[t.getUTCMonth()]} ${two(t.getUTCDate())} ${t.getUTCFullYear()} ${two(h % 12 || 12)}:${two(t.getUTCMinutes())} ${h < 12 ? 'AM' : 'PM'}`; };
const hms = s => { s = Math.max(0, Math.floor(s)); return [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(two).join(':'); };
function emit(L, dn, line, dbg) {
  const d = L.D[dn]; if (!d || !d.log || (dbg && L.quiet)) return; if (L.lt !== L.t) { L.lt = L.t; L.sn = 0; } L.sn++;
  const t = new Date(localMs(L) + 12 + L.sn * 3), s = `${MON[t.getUTCMonth()]} ${lpad(t.getUTCDate(), 2)} ${hour(t, true)}: ${line}`;
  if (!dbg) { d.log.push(s); if (d.log.length > 60) d.log.splice(0, d.log.length - 60); }
  if (!L.quiet && L.R[dn]) L.R[dn].out.push(s);
}
const ev = (L, k, o) => { if (L.boot) return; L.ev.push(Object.assign({ k, t: L.t }, o)); if (L.ev.length > 260) L.ev.splice(0, L.ev.length - 260); };
const dbg = (L, d, k, ...l) => { if (d.dbg[k] || (k === 'v6' && d.dbg.v6d)) for (const x of l.flat()) emit(L, d.name, x, true); };

// ================================================================ création, sauvegarde, reprise
/* spec.net = { devs: [...], cfg: { routeur: 'commandes IOS' }, late: { idem, après les premiers baux }, at: 'HH:MM', init(L),
   hosts: { nom: { mac, os, ip, gw, dhcp, cid, v6, ip6, gw6, only6, svc: ['tcp/443'], ntp: { st, keys } } },
   segs: [{ id, p2p, snoop, ends: ['routeur:interface', 'poste'] }], sw: { commutateur: { 'Gi1/0/1': 'routeur:Gi0/0/1' } },
   warm: [[poste, adresse, protocole/port]] (flux qui remplissent les tables NAT au départ) } */
const mkSt = () => ({ fh: {}, trk: {}, told: {}, up: {} });
function createLab(spec) {
  const net = spec.net || {}, L = { D: {}, R: {}, ev: [], t: 0, segs: [], swp: {}, st: mkSt(), quiet: true, boot: true, c: mkC(), spec: { id: spec.id, view: spec.view } };
  if (net.at) { const [h, m] = net.at.split(':'); L.off = ((+h) * 60 + (+m) - 520) * 60000; }
  for (const n of net.devs || []) L.D[n] = mkDev(n);
  for (const [n, h] of Object.entries(net.hosts || {})) { const a = h.ip ? cidr(h.ip) : null; L.D[n] = Object.assign({ kind: 'host', name: n, os: 'linux', dhcp: false, cid: false, noping: false, want: null, v6: false, lease: null, l6: null, ra: null, def6: null }, clone(h), { ip: a && a.ip, mask: a && a.m, gw: h.gw ? ip2n(h.gw) : null, ip6: h.ip6 ? pfx6(h.ip6) : null, gw6: h.gw6 ? p6(h.gw6) : null }); }
  L.segs = (net.segs || []).map(s => ({ id: s.id, snoop: !!s.snoop, p2p: !!s.p2p, ends: s.ends.map(e => { const [d, i] = e.split(':'); return { d, i: i || 'eth0' }; }) }));
  for (const [s, P] of Object.entries(net.sw || {})) for (const [p, e] of Object.entries(P)) L.swp[e.replace(':', '|')] = { s, p };
  for (const [n, cfg] of Object.entries(net.cfg || {})) loadCfg(L, n, cfg);
  if (net.init) net.init(L);
  compute(L); if (net.late) for (const [n, cfg] of Object.entries(net.late)) loadCfg(L, n, cfg); L.t = 600; compute(L);
  for (const [h, ip, k] of net.warm || []) { const [pr, dp] = (k || 'icmp').split('/'); flow4(L, h, ip2n(ip), { pr, dp: +dp || 0 }); }
  for (const d of kit(L)) { d.saved = true; Object.values(d.acl).flat().forEach(e => { delete e.hits; }); }
  L.base = {}; for (const d of devs(L)) L.base[d.name] = X.runCfg(L, d); L.boot = false; L.quiet = false; L.ev = []; for (const r of Object.values(L.R)) r.out.length = 0; return L;
}
function loadCfg(L, n, cfg) {
  const S = X.iosSession(L, n); S.mode = 'conf';
  for (const line of cfg.split('\n')) { const t = line.trim(); if (!t || t === '!') continue; const r = X.iosExec(S, line); if (r.out && /^%|\^|^\[Sim/m.test(r.out)) (L.bootErr = L.bootErr || []).push(n + ' : ' + t + ' => ' + r.out.trim()); }
}
const snapshot = L => JSON.stringify({ v: 1, D: L.D, ev: L.ev, t: L.t, st: L.st });
function restore(spec, snap) {
  const L = createLab(spec); let s = snap; if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } } if (!s || s.v !== 1 || !s.D) return L;
  L.D = s.D; L.ev = s.ev || []; L.t = s.t || 600; L.st = Object.assign(mkSt(), s.st); L.quiet = true; compute(L); for (const r of Object.values(L.R)) r.out.length = 0; L.quiet = false; return L;
}
const mkC = () => ({ rt: {}, rt6: {}, fh: [], trk: {}, sla: {}, ntp: {} });

// ================================================================ interfaces, segments, adresses
const isDev = d => !!d && d.kind === 'rt', isKit = d => !!d && d.kind !== 'host';
const devs = L => Object.values(L.D).filter(isDev), kit = L => Object.values(L.D).filter(isKit), hosts = L => Object.values(L.D).filter(d => d.kind === 'host');
const segOf = (L, dn, ifn) => L.segs.find(s => s.ends.some(e => e.d === dn && e.i === ifn)) || null;
const portOk = (L, dn, n) => { const s = L.swp[dn + '|' + parent(n)]; return !s || (!L.D[s.s].off && !L.D[s.s].ifs[s.p].shut); };
function ifUp(L, d, n) {
  const i = d.ifs[n]; if (!i || i.shut || d.off) return false; if (d.kind === 'sw') { const k = Object.keys(L.swp).find(x => L.swp[x].s === d.name && L.swp[x].p === n); return !!k && !L.D[k.split('|')[0]].ifs[k.split('|')[1]].shut && !L.D[k.split('|')[0]].off; }
  if (n.startsWith('Lo')) return true; if (isVasi(n)) { const m = d.ifs[mateOf(n)]; return !!m && !m.shut; } if (!portOk(L, d.name, n)) return false;
  if (n.includes('.')) { const p = d.ifs[parent(n)]; if (!p || p.shut || i.vlan == null || !segOf(L, d.name, n)) return false; }
  const has = segOf(L, d.name, n) || L.segs.some(s => s.ends.some(e => e.d === d.name && parent(e.i) === n)); if (!has) return false; const s = segOf(L, d.name, n);
  return !s || !s.p2p || s.ends.every(e => !isDev(L.D[e.d]) || (!L.D[e.d].off && L.D[e.d].ifs[e.i] && !L.D[e.d].ifs[e.i].shut && !L.D[e.d].ifs[parent(e.i)].shut));
}
// adresse IPv4 effective : saisie, ou reçue en bail
const ip4 = i => i.dhcp ? (i.lease ? { ip: i.lease.ip, m: i.lease.mask } : null) : i.ip != null ? { ip: i.ip, m: i.mask } : null;
const all4 = i => { const a = ip4(i); return a ? [a, ...i.sec.map(x => ({ ip: x.ip, m: x.m }))] : []; };
const hip = h => h.ip != null ? { ip: h.ip, m: h.mask, gw: h.gw } : h.lease ? { ip: h.lease.ip, m: h.lease.mask, gw: h.lease.gw[0] != null ? h.lease.gw[0] : null } : null;
const linkL = (d, n) => d.ifs[n].ll || (isVasi(n) ? llOf(d.mac + (n.startsWith('vasileft') ? 'e' : 'f') + (+n.replace(/\D/g, '') % 16).toString(16)) : llOf(macOf(d, n)));
const on6 = i => i.v6 || i.a6.length > 0 || i.auto6 || i.c6 || i.ll != null || Object.values(i.hs).some(g => g.fam === 6);
// préfixes généraux appris par délégation : nom => { p, l }
function gpOf(d) { const o = {}; for (const [n, i] of Object.entries(d.ifs)) if (i.pd && i.lpd) o[i.pd] = Object.assign({ via: n }, i.lpd); return o; }
function glob6(L, d, n) {
  const i = d.ifs[n], g = gpOf(d), o = []; for (const a of i.a6) { if (!a.gp) o.push({ ip: a.ip, l: a.l, how: 'man' }); else if (g[a.gp]) o.push({ ip: join6(g[a.gp].p, g[a.gp].l, a.ip), l: a.l, how: 'gp', gp: a.gp }); }
  if (i.auto6 && !i.shut) for (const r of rasOn(L, d.name, n)) for (const p of r.pfx) if (p.A) o.push({ ip: join6(p.p, 64, Z6.slice(0, 16) + eui(macOf(d, n))), l: 64, how: 'nd' });
  if (i.c6 && i.l6 && i.l6.ip) o.push({ ip: i.l6.ip, l: 128, how: 'dhcp' }); return o;
}
/* Annonces de routeur entendues sur un segment. Dès qu'un groupe HSRP ou VRRP IPv6 existe sur l'interface, le routeur cesse d'annoncer sa
   propre adresse de lien : seul le routeur actif annonce, avec l'adresse de lien virtuelle. */
function rasOn(L, dn, ifn) {
  const g = segOf(L, dn, ifn); if (!g) return []; const o = [];
  for (const e of g.ends) { const d = L.D[e.d]; if (!isDev(d) || e.d === dn || !d.uni6 || !ifUp(L, d, e.i)) continue; const i = d.ifs[e.i]; if (!on6(i) || i.raSup) continue;
    const pf = []; for (const a of i.a6) { const r = a.gp ? gpOf(d)[a.gp] : null; if (a.gp && !r) continue; const p = net6(a.gp ? join6(r.p, r.l, a.ip) : a.ip, a.l); if (a.l < 128) pf.push({ p, l: a.l, A: a.l === 64 && !i.noA.includes(p + '/' + a.l) }); }
    const B = { d: e.d, i: e.i, M: i.M, O: i.O, pfx: pf, pref: i.rp, life: i.raLife, reach: i.reach }, V = L.c.fh.filter(m => m.fam === 6 && m.d === e.d && m.i === e.i && m.vip); if (!V.length) o.push(Object.assign({ ll: linkL(d, e.i) }, B)); else for (const m of V) if (lead(m)) o.push(Object.assign({ ll: m.vip, vm: m.mac }, B)); }
  return o;
}
const RK = { high: 2, medium: 1, low: 0 };
/* routeur par défaut d'un poste : durée de vie non nulle, puis préférence (RFC 4191), puis celui qu'il utilisait déjà */
function def6(h) { if (h.gw6) return { ll: h.gw6, man: true }; const c = (h.ra || []).filter(r => r.life > 0); if (!c.length) return null; const top = Math.max(...c.map(r => RK[r.pref])), t = c.filter(r => RK[r.pref] === top); return t.find(r => r.ll === h.def6) || t[0]; }

// ================================================================ tables de routage, une par VRF et par famille
const tUp = (L, d, n) => n == null || !d.trk[n] || L.c.trk[d.name + '|' + n] !== false;
function tables(L) {
  L.c.rt = {}; L.c.rt6 = {};
  for (const d of devs(L)) {
    const T = L.c.rt[d.name] = {}, U = L.c.rt6[d.name] = {}, V = ['', ...Object.keys(d.vrf)], N = Object.keys(d.ifs); for (const v of V) { T[v] = []; U[v] = []; }
    for (const n of N) { const i = d.ifs[n]; if (!T[i.vrf] || !ifUp(L, d, n)) continue; for (const a of all4(i)) { T[i.vrf].push({ code: 'C', p: netOf(a.ip, a.m), m: a.m, ifn: n, nh: null, ad: 0 }); T[i.vrf].push({ code: 'L', p: a.ip, m: FULL, ifn: n, nh: null, ad: 0 }); } }
    const con = {}; for (const v of V) con[v] = T[v].filter(r => r.code === 'C');
    for (const v of V) {
      const st = d.routes.filter(r => r.v === v && tUp(L, d, r.track)).map(r => Object.assign({}, r));
      for (const n of N) { const i = d.ifs[n]; if (i.vrf === v && i.dhcp && i.lease && i.lease.gw.length && !i.noReq.includes('router')) st.push({ p: 0, m: 0, nh: i.lease.gw[0], ad: 254, v }); }
      for (const r of st) { let f = r.ifn; if (!f) { const c = (con[r.nv != null ? r.nv : v] || []).filter(x => same(x.p, r.nh, x.m)).sort((a, b) => lenOf(b.m) - lenOf(a.m))[0]; f = c && c.ifn; } if (!f || !ifUp(L, d, f)) continue; const o = T[v].findIndex(x => x.code === 'S' && x.p === r.p && x.m === r.m); if (o >= 0) { if (T[v][o].ad <= r.ad) continue; T[v].splice(o, 1); } T[v].push({ code: 'S', p: r.p, m: r.m, nh: r.nh, ifn: f, ad: r.ad, nv: r.nv, si: r.ifn }); }
    }
    for (const n of d.nat.out) if (n.add) { const b = pick4(T[n.v] || [], n.og); if (b) T[n.v].push({ code: 'S', p: n.ol, m: FULL, ifn: b.ifn, nh: b.nh != null ? b.nh : n.og, ad: 1 }); }
    for (const n of N) { const i = d.ifs[n]; if (!U[i.vrf] || !on6(i) || !ifUp(L, d, n)) continue; const R = U[i.vrf]; for (const a of glob6(L, d, n)) { if (a.l < 128) R.push({ code: a.how === 'nd' ? 'NDp' : 'C', p: net6(a.ip, a.l), l: a.l, ifn: n, nh: null, ad: a.how === 'nd' ? 2 : 0 }); R.push({ code: a.how === 'dhcp' ? 'LC' : 'L', p: a.ip, l: 128, ifn: n, nh: null, ad: 0 }); }
      if (i.auto6 && i.autoDef) { const r = rasOn(L, d.name, n).filter(x => x.life > 0).sort((a, b) => RK[b.pref] - RK[a.pref])[0]; if (r) R.push({ code: 'ND', p: Z6, l: 0, ifn: n, nh: r.ll, ad: 2 }); } }
    for (const r of d.routes6) { if (!U[r.v]) continue; let f = r.ifn; if (!f) { const c = (U[r.nv != null ? r.nv : r.v] || []).filter(x => x.nh == null && x.l < 128 && in6(r.nh, x.p, x.l))[0]; f = c && c.ifn; } if (!f || !ifUp(L, d, f)) continue; const o = U[r.v].findIndex(x => x.code === 'S' && x.p === r.p && x.l === r.l); if (o >= 0) { if (U[r.v][o].ad <= r.ad) continue; U[r.v].splice(o, 1); } U[r.v].push({ code: 'S', p: r.p, l: r.l, ifn: f, nh: r.nh, ad: r.ad, nv: r.nv }); }
    for (const b of d.d6.bind) if (b.pfx && b.via && ifUp(L, d, b.via)) (U[d.ifs[b.via].vrf] || []).push({ code: 'S', p: b.pfx, l: b.l, ifn: b.via, nh: b.ll, ad: 1 });
  }
}
const pick4 = (R, ip) => { let b = null; for (const r of R) if (netOf(ip, r.m) === r.p && (!b || r.m > b.m)) b = r; return b; };
const look4 = (L, dn, v, ip) => pick4((L.c.rt[dn] || {})[v] || [], ip);
const look6 = (L, dn, ip, v = '') => { let b = null; for (const r of (L.c.rt6[dn] || {})[v] || []) if (in6(ip, r.p, r.l) && (!b || r.l > b.l || (r.l === b.l && r.ad < b.ad))) b = r; return b; };

// ================================================================ listes d'accès IPv4
/* entrée : { seq, act, pr, s, d, so, do } ou { seq, rem }. Adresse : 'any' ou [adresse, masque générique]. Port : ['eq', n]. */
const PORTN = { bootps: 67, bootpc: 68, tftp: 69, domain: 53, www: 80, telnet: 23, snmp: 161, ntp: 123, syslog: 514 };
const portTxt = (pr, n) => (pr === 'udp' ? ['bootps', 'bootpc', 'tftp', 'domain', 'snmp', 'ntp', 'syslog'] : ['www', 'telnet', 'domain']).find(k => PORTN[k] === n) || String(n);
const wcOk = (ip, a) => a === 'any' || ((ip ^ a[0]) & ~a[1]) === 0;
// true, false (explicite ou implicite) ou null (liste absente ou vide)
function aclEval(L, d, name, p) {
  const a = d.acl[name]; if (!a || !a.some(e => e.rem == null)) return null;
  for (const e of a) if (e.rem == null && (e.std || e.pr === 'ip' || e.pr === p.pr) && wcOk(p.s, e.s) && (e.std || (wcOk(p.d, e.d) && (!e.so || e.so[1] === p.sp) && (!e.do || e.do[1] === p.dp)))) { if (!L.quiet || L.boot) e.hits = (e.hits || 0) + 1; return e.act === 'permit'; }
  return false;
}
const aclOk = (L, d, name, p) => aclEval(L, d, name, p) !== false;

// ================================================================ NAT
/* Règle : v = VRF du côté inside ('' : globale), miv = match-in-vrf. Traduction : v (côté inside) et ov (côté outside).
   Trois cas sur IOS XE : globale vers globale ; VRF vers globale (vrf X) ; dans une même VRF (match-in-vrf, ou paire VASI). De VRF à VRF sans
   VASI, IOS XE ne traduit pas. */
const poolSize = p => p.b - p.a + 1, natIp = (d, r) => r.ifn ? (d.ifs[r.ifn] && ip4(d.ifs[r.ifn]) ? ip4(d.ifs[r.ifn]).ip : null) : r.ig;
const vasiNat = (d, v) => Object.keys(d.ifs).some(n => isVasi(n) && d.ifs[n].vrf === v && d.ifs[n].nat);
const ctxOk = (r, v, ov, vasi) => r.v === v && (ov === v ? v === '' ? !r.miv : r.miv || vasi : ov === '' && !r.miv);
function rmOk(L, d, name, p, oif) { const rm = d.rm[name]; if (!rm) return false; for (const e of rm) { if ((!e.acl.length || e.acl.some(n => aclEval(L, d, n, p) === true)) && (!e.ifn.length || e.ifn.includes(oif))) return e.act === 'permit'; } return false; }
function poolFree(d, p, il, v) { const own = d.nat.tr.find(t => t.kind === 'dyn' && t.pool === p.name && t.il === il && t.v === v); if (own) return own.ig; for (let a = p.a; a <= p.b; a++) if (!d.nat.tr.some(t => t.ig === a) && !d.nat.st.some(t => t.ig === a)) return a; return null; }
function patPort(d, pr, ig, want) { const used = x => d.nat.tr.some(t => t.pr === pr && t.ig === ig && t.igp === x) || d.nat.st.some(t => t.pr === pr && natIp(d, t) === ig && t.igp === x); if (!used(want)) return want; let x = want < 512 ? 1 : want < 1024 ? 512 : 1024; while (used(x)) x++; return x; }
const natDbg = (L, d, t) => { if (d.dbg.nat) emit(L, d.name, `NAT: ${t} [${1000 + hash(t + L.t) % 60000}]`, true); };
// inside vers outside, après la décision de routage
function natOut(L, d, v, ov, p, oif, iif) {
  const n = d.nat, q = Object.assign({}, p), vasi = isVasi(oif) || isVasi(iif); if (ov !== '' && ov !== v) return { p: q, nat: false, why: 'intervrf' };
  const o0 = n.out.find(r => r.v === v && r.ol === p.d); if (o0) q.d = o0.og;
  const same5 = t => t.v === v && t.ov === ov && t.pr === p.pr && t.il === p.s && t.ilp === p.sp && t.ol === p.d && t.olp === p.dp && t.igp != null;
  const put = (ig, igp, kind, x) => { let t = n.tr.find(same5); if (t) { n.hits++; t.t = L.t; } else { n.miss++; t = Object.assign({ v, ov, pr: p.pr, il: p.s, ilp: p.sp, ig, igp, ol: p.d, olp: p.dp, og: q.d, ogp: p.dp, kind, t0: L.t, t: L.t }, x); n.tr.push(t); } q.s = t.ig; q.sp = t.igp; natDbg(L, d, `s=${n2ip(p.s)}->${n2ip(q.s)}, d=${n2ip(q.d)}`); return { p: q, nat: true }; };
  const S = n.st.filter(r => ctxOk(r, v, ov, vasi) && r.il === p.s && natIp(d, r) != null && (!r.rm || rmOk(L, d, r.rm, p, oif))), sp = S.find(r => r.pr && r.pr === p.pr && r.ilp === p.sp); if (sp) return put(natIp(d, sp), sp.igp, 'stx');
  const st = S.find(r => !r.pr); if (st) return put(st.ig, p.sp, 'stx'); if (n.tr.some(t => same5(t) && (!t.oif || t.oif === oif))) return put(); n.tr = n.tr.filter(t => !same5(t));
  for (const r of n.dyn) {
    if (!ctxOk(r, v, ov, vasi) || !(r.acl ? aclEval(L, d, r.acl, p) === true : rmOk(L, d, r.rm, p, oif))) continue;
    if (r.pool) {
      const po = n.pool[r.pool]; if (!po) return { drop: 'nat' }; if (r.over) return put(po.a, patPort(d, p.pr, po.a, p.sp), 'pat', { rid: r.id, pool: r.pool, oif });
      const ig = poolFree(d, po, p.s, v); if (ig == null) { po.miss = (po.miss || 0) + 1; n.drop++; if (!po.told) { po.told = true; emit(L, d.name, `%NAT-6-ADDR_ALLOC_FAILURE: Address allocation failed; pool ${po.id} may be exhausted [2]`); } return { drop: 'nat' }; }
      if (!n.tr.some(t => t.kind === 'dyn' && t.il === p.s && t.v === v && t.igp == null)) n.tr.push({ v, ov, pr: null, il: p.s, ilp: null, ig, igp: null, kind: 'dyn', rid: r.id, pool: r.pool, t0: L.t, t: L.t }); return put(ig, p.sp, 'dyx', { rid: r.id, pool: r.pool, oif });
    }
    const ig = natIp(d, r); if (ig == null) return { drop: 'nat' }; return put(ig, r.over ? patPort(d, p.pr, ig, p.sp) : p.sp, 'pat', { rid: r.id, oif, own: isVasi(iif) });
  }
  return { p: q, nat: false };
}
// outside vers inside, avant la décision de routage ; rend la VRF où continuer. Une surcharge sur l'adresse de l'interface WAN derrière une
// paire VASI ne revient pas : le routeur garde le paquet pour lui (guide VASI de Cisco)
function natIn(L, d, ov, p) {
  const n = d.nat, q = Object.assign({}, p); let hit = null, v = ov; const cx = r => r.v === '' ? ov === '' : r.miv ? ov === r.v : ov === '' || (ov === r.v && vasiNat(d, r.v));
  const t = n.tr.find(t => t.ov === ov && t.pr === p.pr && t.igp != null && t.ig === p.d && t.igp === p.dp && t.og === p.s && t.ogp === p.sp); if (t && t.own) return null; if (t) { hit = { ip: t.il, port: t.ilp, v: t.v }; t.t = L.t; }
  if (!hit) { const s = n.st.find(r => cx(r) && r.pr === p.pr && natIp(d, r) === p.d && r.igp === p.dp) || n.st.find(r => cx(r) && !r.pr && r.ig === p.d); if (s) hit = { ip: s.il, port: s.pr ? s.ilp : p.dp, v: s.v }; }
  if (!hit) { const s = n.tr.find(r => r.ov === ov && r.kind === 'dyn' && r.igp == null && r.ig === p.d); if (s) hit = { ip: s.il, port: p.dp, v: s.v }; }
  if (hit) { n.hits++; q.d = hit.ip; q.dp = hit.port; v = hit.v; if (!t) n.tr.push({ v, ov, pr: p.pr, il: q.d, ilp: q.dp, ig: p.d, igp: p.dp, ol: p.s, olp: p.sp, og: p.s, ogp: p.sp, kind: 'stx', t0: L.t, t: L.t }); }
  const o = n.out.find(r => r.v === v && r.og === p.s); if (o) q.s = o.ol; if (!hit && !o) return null; natDbg(L, d, `s=${n2ip(p.s)}${q.s !== p.s ? '->' + n2ip(q.s) : ''}, d=${n2ip(p.d)}${q.d !== p.d ? '->' + n2ip(q.d) : ''}`); return { p: q, v };
}
const natTmo = (d, t) => t.kind === 'dyn' ? (d.nat.tmo.timeout || 86400) : t.pr === 'icmp' ? (d.nat.tmo['icmp-timeout'] || 60) : t.pr === 'udp' ? (d.nat.tmo['udp-timeout'] || 300) : (d.nat.tmo['tcp-timeout'] || 86400);
function natExpire(L) { let c = false; for (const d of devs(L)) { const k = d.nat.tr.filter(t => L.t - t.t < natTmo(d, t)); if (k.length !== d.nat.tr.length) { d.nat.exp += d.nat.tr.length - k.length; d.nat.tr = k; c = true; } } return c; }
// le routeur répond-il en ARP pour une adresse traduite ? Avec redundancy NOM, seulement s'il est l'actif de ce groupe HSRP, côté outside
const natAlias = (L, d, ip, ov) => d.nat.st.some(r => r.ig === ip && (r.v === ov || ov === '') && (!r.red || L.c.fh.some(m => m.d === d.name && m.proto === 'hsrp' && m.cfg.name === r.red && d.ifs[m.i].nat === 'outside' && lead(m)))) || Object.values(d.nat.pool).some(p => ip >= p.a && ip <= p.b && d.nat.dyn.some(r => r.pool === p.name && (ov === '' ? !r.miv : r.v === ov)));

// ================================================================ acheminement IPv4
const vipOn = (L, dn, ifn, ip) => L.c.fh.find(m => m.d === dn && m.i === ifn && lead(m) && (m.fam === 6 ? m.vip === ip || m.cfg.g6.some(x => x.ip === ip) : m.vip === ip || m.cfg.sec.includes(ip)));
function owners4(L, g, ip, not) {
  const o = []; for (const e of g.ends) { if (e.d === not) continue; const d = L.D[e.d]; if (isDev(d)) { if (!ifUp(L, d, e.i)) continue; const i = d.ifs[e.i], a = ip4(i); if (all4(i).some(x => x.ip === ip) || vipOn(L, e.d, e.i, ip) || (i.nat === 'outside' && a && same(ip, a.ip, a.m) && natAlias(L, d, ip, i.vrf))) o.push(e); } else { const a = hip(d); if (a && a.ip === ip && !d.off) o.push(e); } } return o;
}
const owner4 = (L, g, ip, not) => owners4(L, g, ip, not)[0] || null;
/* suit un paquet de routeur en routeur. p = { s, d, pr, sp, dp } ; rend { ok, at, v, inIf, p, hops } ou { ok: false, why, at, … } */
function walk4(L, dn, v, p0, inIf) {
  const hops = []; let p = Object.assign({}, p0), via = [];
  for (let k = 0; k < 24; k++) {
    const d = L.D[dn], I = inIf ? d.ifs[inIf] : null, no = (why, x) => Object.assign({ ok: false, why, at: dn, v, inIf, p, hops, via }, x); if (d.off) return no('down');
    if (I) { const a = ip4(I); hops.push({ n: dn, i: inIf, ip: a ? a.ip : null }); if (I.agIn && !aclOk(L, d, I.agIn, p)) return no('acl', { acl: I.agIn }); if (I.nat === 'outside') { const z = natIn(L, d, I.vrf, p); if (z) { p = z.p; v = z.v; } } }
    if (Object.keys(d.ifs).some(n => d.ifs[n].vrf === v && ifUp(L, d, n) && (all4(d.ifs[n]).some(a => a.ip === p.d) || vipOn(L, dn, n, p.d)))) return { ok: true, at: dn, v, inIf, p, hops, via };
    const r = look4(L, dn, v, p.d); if (!r) return no('noroute'); const O = d.ifs[r.ifn]; if (O.nat === 'outside' && (!I || I.nat === 'inside')) { const z = natOut(L, d, v, O.vrf, p, r.ifn, inIf); if (z.drop) return no(z.drop); p = z.p; }
    if (I && O.agOut && !aclOk(L, d, O.agOut, p)) return no('acl', { acl: O.agOut }); via.push(dn + '|' + r.ifn);
    if (isVasi(r.ifn)) { inIf = mateOf(r.ifn); if (!ifUp(L, d, inIf)) return no('down'); v = d.ifs[inIf].vrf; continue; }
    const g = segOf(L, dn, r.ifn); if (!g) return no('down'); const o = owner4(L, g, r.nh != null ? r.nh : p.d, dn); if (!o) return no('arp');
    if (!isDev(L.D[o.d])) return r.nh != null && r.nh !== p.d ? no('arp') : { ok: true, at: o.d, host: true, p, hops, via, v: '' }; dn = o.d; inIf = o.i; v = L.D[dn].ifs[inIf].vrf;
  }
  return { ok: false, why: 'loop', at: dn, p, hops, via };
}
function send4(L, from, p, v) {
  const h = L.D[from]; if (isDev(h)) return walk4(L, from, v || '', p, null); const a = hip(h), g = segOf(L, from, 'eth0'), no = why => ({ ok: false, why, at: from, hops: [], via: [], p }); if (h.off || !a || !g) return no('noip');
  const nh = same(a.ip, p.d, a.m) ? p.d : a.gw; if (nh == null) return no('nogw'); const o = owner4(L, g, nh, from); if (!o) return no('arp');
  if (!isDev(L.D[o.d])) return { ok: nh === p.d, at: o.d, host: true, hops: [], via: [], p }; return walk4(L, o.d, L.D[o.d].ifs[o.i].vrf, p, o.i);
}
const ntpOn = d => !!(d.ntp && (d.ntp.st || (d.ntp.srv && (d.ntp.srv.length || d.ntp.master != null))));
// le service demandé existe-t-il à l'arrivée ?
const svcUp = (T, pr, dp) => pr === 'icmp' || (T.kind === 'host' ? !T.svc || T.svc.includes(pr + '/' + dp) || (dp === 123 && pr === 'udp' && !!T.ntp) : pr === 'udp' ? dp !== 123 || ntpOn(T) : dp === 22);
// aller et retour d'un échange (ICMP par défaut) ; saw = paquet vu par la destination
function flow4(L, from, dst, o = {}) {
  const d = L.D[from], v = o.v || '', no = (why, x) => Object.assign({ ok: false, why, at: from, hops: [], via: [] }, x); let s = o.src; if (s == null) { if (isDev(d)) { const r = look4(L, from, v, dst), a = r && ip4(d.ifs[r.ifn]); if (!a) return no('noroute'); s = a.ip; } else { const a = hip(d); if (!a) return no('noip'); s = a.ip; } }
  const pr = o.pr || 'icmp', sp = o.sp || (pr === 'icmp' ? 1 + hash(from + dst) % 40 : 49152 + hash(from + dst + (o.dp || '')) % 9000), a = send4(L, from, { s, d: dst, pr, sp, dp: pr === 'icmp' ? sp : o.dp || 0 }, v); if (!a.ok) return a; const T = L.D[a.at];
  if (a.host && T.noping && pr === 'icmp') return Object.assign({}, a, { ok: false, why: 'mute' }); if (!svcUp(T, pr, a.p.dp)) return Object.assign({}, a, { ok: false, why: 'closed' });
  const b = send4(L, a.at, { s: a.p.d, d: a.p.s, pr, sp: a.p.dp, dp: a.p.sp }, a.v), fin = b.ok && b.at === from && b.p.d === s && b.p.s === dst; return fin ? Object.assign(a, { saw: a.p }) : { ok: false, why: b.ok ? 'back' : 'back-' + b.why, at: b.at, hops: a.hops, via: a.via, saw: a.p, dst: a.at };
}

// ================================================================ acheminement IPv6
const addrs6 = (L, h) => { const o = []; if (h.ip6) o.push({ ip: h.ip6.ip, l: h.ip6.l, how: 'man' }); if (!h.v6 || !(h.dhcp || h.slaac)) return o; const seen = new Set(); for (const r of h.ra || []) for (const p of r.pfx) if (p.A && !seen.has(p.p)) { seen.add(p.p); o.push({ ip: join6(p.p, 64, Z6.slice(0, 16) + iid(h.name + p.p)), l: 64, how: 'slaac' }); } if (h.l6 && h.l6.ip) o.push({ ip: h.l6.ip, l: 128, how: 'dhcp' }); return o; };
const owner6 = (L, g, ip, not) => { for (const e of g.ends) { if (e.d === not) continue; const d = L.D[e.d]; if (isDev(d)) { if (ifUp(L, d, e.i) && on6(d.ifs[e.i]) && (linkL(d, e.i) === ip || glob6(L, d, e.i).some(a => a.ip === ip) || vipOn(L, e.d, e.i, ip))) return e; } else if (!d.off && (addrs6(L, d).some(a => a.ip === ip) || llOf(d.mac) === ip)) return e; } return null; };
function walk6(L, dn, dst, inIf, v) {
  const hops = [], via = []; if (v == null) v = inIf ? L.D[dn].ifs[inIf].vrf : ''; for (let k = 0; k < 24; k++) {
    const d = L.D[dn], no = why => ({ ok: false, why, at: dn, inIf, v, hops, via }); if (d.off) return no('down'); if (inIf) { const a = glob6(L, d, inIf)[0]; hops.push({ n: dn, i: inIf, ip: a ? a.ip : linkL(d, inIf) }); }
    if (Object.keys(d.ifs).some(n => d.ifs[n].vrf === v && ifUp(L, d, n) && (glob6(L, d, n).some(a => a.ip === dst) || vipOn(L, dn, n, dst)))) return { ok: true, at: dn, inIf, v, hops, via }; if (inIf && !d.uni6) return no('noroute');
    const r = look6(L, dn, dst, v); if (!r) return no('noroute'); via.push(dn + '|' + r.ifn); if (isVasi(r.ifn)) { inIf = mateOf(r.ifn); if (!ifUp(L, d, inIf)) return no('down'); v = d.ifs[inIf].vrf; continue; } const g = segOf(L, dn, r.ifn); if (!g) return no('down'); const o = owner6(L, g, r.nh || dst, dn); if (!o) return no('nd'); if (!isDev(L.D[o.d])) return { ok: true, at: o.d, host: true, hops, via, v: '' }; dn = o.d; inIf = o.i; v = L.D[dn].ifs[inIf].vrf;
  } return { ok: false, why: 'loop', at: dn, hops, via };
}
function send6(L, from, dst, v) {
  const h = L.D[from]; if (isDev(h)) return walk6(L, from, dst, null, v || ''); const A = addrs6(L, h), g = segOf(L, from, 'eth0'), no = why => ({ ok: false, why, at: from, hops: [], via: [] }); if (h.off || !A.length || !g) return no('noip');
  const on = (h.ra || []).some(r => r.pfx.some(p => in6(dst, p.p, p.l))) || A.some(a => a.l < 128 && in6(dst, a.ip, a.l)), gw = def6(h), nh = on ? dst : gw && gw.ll; if (!nh) return no('nogw'); const o = owner6(L, g, nh, from); if (!o) return no('nd');
  return isDev(L.D[o.d]) ? walk6(L, o.d, dst, o.i) : { ok: nh === dst, at: o.d, host: true, hops: [], via: [] };
}
function flow6(L, from, dst, src, o = {}) {
  const d = L.D[from], no = why => ({ ok: false, why, at: from, hops: [], via: [] }); let s = src; if (!s) { if (isDev(d)) { const r = look6(L, from, dst, o.v), a = r && (glob6(L, d, r.ifn)[0] || Object.keys(d.ifs).filter(n => d.ifs[n].vrf === (o.v || '') && ifUp(L, d, n)).flatMap(n => glob6(L, d, n))[0]); if (!a) return no('noroute'); s = a.ip; } else { const A = addrs6(L, d); if (!A.length) return no('noip'); s = (A.find(a => a.how === 'dhcp') || A[0]).ip; } }
  const a = send6(L, from, dst, o.v); if (!a.ok) return a; if (!svcUp(L.D[a.at], o.pr || 'icmp', o.dp)) return Object.assign({}, a, { ok: false, why: 'closed' }); const b = send6(L, a.at, s, a.v); return b.ok && b.at === from ? a : { ok: false, why: b.ok ? 'back' : 'back-' + b.why, at: b.at, hops: a.hops, via: a.via };
}

// ================================================================ HSRP et VRRPv3, en IPv4 et en IPv6
/* Un groupe = { g, fam, ip (IPv4 ou adresse de lien virtuelle), g6: [adresses globales virtuelles], sec, prio, pre, dly, hello, hold | adv, auth, trk, name } */
const lead = m => m.state === 'Active' || m.state === 'Master', PRIO = (L, d, g) => { let v = g.prio, down = false; for (const t of g.trk) if (!tUp(L, d, t.o)) { if (t.shut) down = true; else v -= t.dec; } return { v, down }; };
const hx = (n, w) => n.toString(16).padStart(w, '0'), VMAC = { hsrp4: (g, v) => v === 2 ? '0000.0c9f.f' + hx(g, 3) : '0000.0c07.ac' + hx(g & 255, 2), hsrp6: g => '0005.73a0.0' + hx(g, 3), vrrp4: g => '0000.5e00.01' + hx(g, 2), vrrp6: g => '0000.5e00.02' + hx(g, 2) };
function fhMembers(L) {
  const out = []; for (const s of L.segs) for (const e of s.ends) {
    const d = L.D[e.d], i = isDev(d) && d.ifs[e.i]; if (!i) continue; const a = ip4(i), U = ifUp(L, d, e.i);
    const mk = (proto, g) => { const P = PRIO(L, d, g), six = g.fam === 6, ip = six ? (on6(i) ? linkL(d, e.i) : null) : a && a.ip, own = proto === 'vrrp' && g.ip != null && g.ip === ip, vip = g.auto ? 'fe80' + '0'.repeat(12) + '000573fffea00' + hx(g.g, 3) : g.ip; out.push({ d: e.d, i: e.i, seg: s.id, proto, fam: g.fam, ver: proto === 'vrrp' ? 3 : i.hsv, g: g.g, cfg: g, vip, ip, own, prio: own ? 255 : Math.max(proto === 'vrrp' ? 1 : 0, P.v), up: U && ip != null && vip != null && !P.down && !g.off, dead: !U, k: [e.d, e.i, proto, g.fam, g.g].join('|'), mac: VMAC[proto + g.fam](g.g, i.hsv), pre: own || g.pre, state: 'Init', deaf: [] }); };
    for (const g of Object.values(i.hs)) mk('hsrp', g); if (d.v3) for (const g of Object.values(i.vr)) mk('vrrp', g);
  } return out;
}
const authStr = m => m.cfg.auth ? m.cfg.auth.t + ':' + m.cfg.auth.k : m.proto === 'hsrp' ? 'text:cisco' : '';
function deaf(L, a, b) {
  const d = L.D[a.d], i = d.ifs[a.i]; if (a.fam === 4 && i.agIn && !aclOk(L, d, i.agIn, a.proto === 'hsrp' ? { pr: 'udp', s: b.ip, sp: 1985, d: ip2n(b.ver === 2 ? '224.0.0.102' : '224.0.0.2'), dp: 1985 } : { pr: 'vrrp', s: b.ip, d: ip2n('224.0.0.18') })) return 'acl';
  if (a.ver !== b.ver) return 'version'; if (authStr(a) !== authStr(b)) return 'auth'; if (a.proto === 'vrrp' && a.cfg.match !== false && a.vip !== b.vip) return 'address'; return null;
}
const better = (a, b) => a.prio !== b.prio ? a.prio > b.prio : a.ip > b.ip;
const holdOf = m => m.proto === 'hsrp' ? m.cfg.hold : 3 * m.cfg.adv + (256 - m.prio) / 256 * m.cfg.adv, beatOf = m => m.proto === 'hsrp' ? m.cfg.hello : m.cfg.adv;
const trkMs = (d, n) => { const t = d.trk[n]; if (!t) return 0; const own = t.k === 'if' ? 1000 : t.k === 'route' ? 15000 : t.k === 'sla' ? ((d.sla[t.n] || {}).freq || 60) * 1000 + 5000 : Math.max(1000, ...t.l.map(x => trkMs(d, x.o))); return own + (t.dd || 0) * 1000; };
function fhrp(L, log) {
  const M = fhMembers(L), ACT = { hsrp: 'Active', vrrp: 'Master' }, SBY = { hsrp: 'Standby', vrrp: 'Backup' }, S = L.st.fh, groups = {};
  for (const m of M) if (m.up) (groups[[m.seg, m.proto, m.fam, m.g].join('|')] ||= []).push(m);
  for (const G0 of Object.values(groups)) {
    const comp = new Map(G0.map((m, k) => [m, k])), hears = new Map();
    for (const a of G0) { hears.set(a, []); for (const b of G0) if (a !== b) { const why = deaf(L, a, b); if (why) a.deaf.push({ why, b }); else hears.get(a).push(b); } }
    for (const a of G0) for (const b of hears.get(a)) if (hears.get(b).includes(a) && comp.get(a) !== comp.get(b)) { const x = comp.get(a), y = comp.get(b); for (const [m, c] of comp) if (c === y) comp.set(m, x); }
    for (const c of new Set(comp.values())) {
      const g = G0.filter(m => comp.get(m) === c), prev = g.filter(m => S[m.k] && S[m.k].s === ACT[m.proto]); let act;
      if (prev.length === 1) { act = prev[0]; const ch = g.filter(m => m !== act && m.prio > act.prio && m.pre && (!m.cfg.dly || L.st.up[m.d + '|' + m.i] == null || L.t - L.st.up[m.d + '|' + m.i] >= m.cfg.dly)).sort((a, b) => better(a, b) ? -1 : 1); if (ch.length) act = ch[0]; }
      else act = (prev.length ? prev : g).slice().sort((a, b) => better(a, b) ? -1 : 1)[0];
      const rest = g.filter(m => m !== act).sort((a, b) => better(a, b) ? -1 : 1); act.state = ACT[act.proto]; act.act = act; act.sby = rest[0] || null; rest.forEach((m, k) => { m.state = m.proto === 'vrrp' || !k ? SBY[m.proto] : 'Listen'; m.act = act; m.sby = rest[0]; });
    }
    for (const a of G0) if (lead(a)) { const y = hears.get(a).find(b => lead(b) && better(b, a)); if (y && a.act === a) { a.state = SBY[a.proto]; a.act = y; } }
  }
  if (!log) return M;
  for (const m of M) {
    const o = S[m.k] || { s: 'Init', since: L.t, n: 0 }, LI = longIf(m.i);
    if (o.s !== m.state) {
      const say = (x, y) => emit(L, m.d, m.proto === 'hsrp' ? `%HSRP-5-STATECHANGE: ${LI} Grp ${m.g} state ${x} -> ${y}` : `%VRRP-6-STATE: ${LI} IPv${m.fam} group ${m.g} state ${x.toUpperCase()} -> ${y.toUpperCase()}`);
      if (m.proto === 'hsrp') { if (m.state === 'Active') { if (o.s !== 'Standby') say('Speak', 'Standby'); say('Standby', 'Active'); } else if (m.state === 'Standby') { if (o.s === 'Active') say('Active', 'Speak'); say('Speak', 'Standby'); } else say(o.s, m.state); } else if (o.s === 'Init' && m.state === 'Master') { say('Init', 'Backup'); say('Backup', 'Master'); } else say(o.s, m.state);
      S[m.k] = { s: m.state, since: L.t, n: o.n + 1 };
    } else if (!S[m.k]) S[m.k] = o; m.since = S[m.k].since; m.n = S[m.k].n;
  }
  for (const k of Object.keys(S)) if (!M.some(m => m.k === k)) delete S[k]; const live = new Set();
  for (const m of M) for (const x of m.deaf) { const both = lead(m) && lead(x.b), id = [m.k, x.why, x.b.d].join('|'); if (!both && x.why !== 'auth') continue; live.add(id); if (L.st.told[id]) continue; L.st.told[id] = 1; if (x.why === 'auth' && m.proto === 'hsrp') emit(L, m.d, `%HSRP-4-BADAUTH: Bad authentication from ${ad(x.b.ip)}, group ${m.g}, remote state ${x.b.state}`); if (both && m.vip === x.b.vip) emit(L, m.d, `%HSRP-4-DUPADDR: Duplicate address ${ad(m.vip)} on ${longIf(m.i)}, sourced by ${x.b.mac}`.replace('HSRP-4', m.proto === 'hsrp' ? 'HSRP-4' : 'IP-4')); }
  for (const k of Object.keys(L.st.told)) if (!live.has(k) && !/^nat/.test(k)) delete L.st.told[k]; return M;
}
const ad = a => a == null ? 'unknown' : typeof a === 'string' ? f6(a) : n2ip(a);

// ================================================================ objets suivis et sondes
const slaRun = (L, d, n, s) => !s.run || s.dst == null ? null : (typeof s.dst === 'string' ? flow6(L, d.name, s.dst, s.src && d.ifs[s.src] ? (glob6(L, d, s.src)[0] || {}).ip : null, { v: s.v }) : flow4(L, d.name, s.dst, { v: s.v, sp: 900 + +n, src: s.src && d.ifs[s.src] && ip4(d.ifs[s.src]) ? ip4(d.ifs[s.src]).ip : null })).ok;
function trkVal(L, d, t, dep = 0) {
  if (t.k === 'if') { const i = d.ifs[t.ifn]; return !!i && ifUp(L, d, t.ifn) && (t.what === 'line' || (t.what === 'ip' ? !!ip4(i) : glob6(L, d, t.ifn).length > 0)); } if (t.k === 'route') return (((L.c.rt[d.name] || {})[t.v || '']) || []).some(x => x.p === t.p && x.m === t.m);
  if (t.k === 'sla') return L.c.sla[d.name + '|' + t.n] === true; if (dep > 5) return false; const l = t.l.map(x => { const o = d.trk[x.o], v = !!o && trkVal(L, d, o, dep + 1); return x.not ? !v : v; }); return l.length > 0 && (t.op === 'and' ? l.every(Boolean) : l.some(Boolean));
}
const trkName = t => t.k === 'if' ? `interface ${t.ifn} ${t.what === 'line' ? 'line-protocol' : t.what === 'ip' ? 'ip routing' : 'ipv6 routing'}` : t.k === 'route' ? `ip route ${n2ip(t.p)}/${lenOf(t.m)} reachability` : t.k === 'sla' ? `ip sla ${t.n} ${t.what}` : `list boolean ${t.op}`;

// ================================================================ client DHCPv4 : qui demande ?
const ascii = s => [...s].map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
const dotted = h => (h.match(/.{1,4}/g) || []).join('.');
/* un client = { d, i, mac, cid (hexadécimal ou null), host | r, name } ; cid : option 61 envoyée par ce client */
const cliHost = h => ({ d: h.name, i: 'eth0', mac: h.mac, cid: h.cid ? '01' + macHex(h.mac) : null, host: h, name: h.name });
const cliIf = (d, n) => { const mac = macOf(d, n), t = `cisco-${mac}-${n}`; return { d: d.name, i: n, mac, cid: d.ifs[n].cidIf ? '01' + macHex(macOf(d, d.ifs[n].cidIf)) : '00' + ascii(t), txt: d.ifs[n].cidIf ? mac : t, r: d, name: d.host }; };
const idOf = c => c.cid || macHex(c.mac), idTxt = c => dotted(idOf(c));
const leaseOf = c => c.host ? c.host.lease : c.r.ifs[c.i].lease;
const setLease = (c, l) => { if (c.host) c.host.lease = l; else c.r.ifs[c.i].lease = l; };
const lsec = l => l === 'inf' ? Infinity : l[0] * 86400 + l[1] * 3600 + l[2] * 60;
const bindOf = (L, c) => { const l = leaseOf(c), s = l && L.D[l.srv]; return s ? s.dh.bind.find(b => b.ip === l.ip && b.v === l.v && b.id === idOf(c)) || null : null; };
const count = (L, d, w, m) => { if (!L.mute) d.dh.st[w][m] = (d.dh.st[w][m] || 0) + 1; };

// ================================================================ serveur DHCPv4
const poolFor = (d, v, gi) => Object.entries(d.dh.pools).filter(([, p]) => p.net != null && p.vrf === v && netOf(gi, p.mask) === p.net).sort((a, b) => b[1].mask - a[1].mask)[0] || null;
const manual = (d, v, gi, c) => Object.entries(d.dh.pools).find(([, p]) => p.host && p.vrf === v && same(p.host.ip, gi, p.host.mask) && ((p.cid && p.cid === c.cid) || (p.hw && !c.cid && p.hw === macHex(c.mac)))) || null;
const isEx = (d, v, ip) => d.dh.ex.some(e => e.v === v && ip >= e.lo && ip <= e.hi);
const own = (d, ip) => Object.values(d.ifs).some(i => all4(i).some(a => a.ip === ip));
function noteConflict(L, d, ip, v, how, c) { if (d.dh.conf.some(x => x.ip === ip && x.v === v)) return; d.dh.conf.push({ ip, v, how, t: L.t }); emit(L, d.name, how === 'Ping' ? `%DHCPD-4-PING_CONFLICT: DHCP address conflict:  server pinged ${n2ip(ip)}.` : `%DHCPD-4-DECLINE_CONFLICT: DHCP address conflict:  client ${idTxt(c)} declined ${n2ip(ip)}.`); }
/* première adresse libre d'un pool : ni exclue, ni prêtée, ni en conflit, ni silencieuse au ping. Rend null si le pool est vide */
function pickIp(L, d, v, p) {
  const taken = new Set(d.dh.bind.filter(b => b.v === v).map(b => b.ip)), last = bcast(p.net, p.mask) - 1;
  for (let ip = p.net + 1; ip <= last; ip++) {
    if (isEx(d, v, ip) || taken.has(ip) || own(d, ip) || d.dh.conf.some(x => x.v === v && x.ip === ip)) continue; if (Object.values(d.dh.pools).some(q => q.host && q.vrf === v && q.host.ip === ip)) continue;
    if (d.dh.ping > 0 && flow4(L, d.name, ip, { v }).ok) { noteConflict(L, d, ip, v, 'Ping'); continue; } return ip;
  }
  return null;
}
/* q = { c, gi: adresse qui désigne le réseau, v: VRF du pool, ifn: interface d'arrivée, rel: giaddr ou null, me: adresse du serveur } */
function serve4(L, d, q) {
  const c = q.c, id = idTxt(c), DB = (k, ...l) => dbg(L, d, k, ...l); count(L, d, 'rx', 'DHCPDISCOVER');
  DB('evt', 'DHCPD: Sending notification of DISCOVER:', `  DHCPD: htype 1 chaddr ${c.mac}`, ...(q.rel != null ? [`  DHCPD: giaddr = ${n2ip(q.rel)}`] : []), `  DHCPD: interface = ${longIf(q.ifn)}`, ...(c.r ? ['  DHCPD: class id 636973636f706e70'] : []));
  if (q.vpn != null) DB('pk', `DHCPD: client's VPN is ${q.vpn}.`); DB('pk', `DHCPD: DHCPDISCOVER received from client ${id} ${q.rel != null ? `through relay ${n2ip(q.rel)}` : `on interface ${longIf(q.ifn)}`}.`);
  const man = manual(d, q.v, q.gi, c), dyn = poolFor(d, q.v, q.gi); if (!man && !dyn) { const m = `DHCPD: there is no address pool for ${n2ip(q.gi)}.`; if (d.dbg.pk) DB('pk', m); else DB('evt', m); return { ok: false, why: 'nopool', at: d.name }; }
  const [pn, p] = man || dyn; let ip, old = d.dh.bind.find(b => b.id === idOf(c) && b.v === q.v);
  if (man) ip = p.host.ip; else { if (old && (old.type === 'Manual' || netOf(old.ip, p.mask) !== p.net || isEx(d, q.v, old.ip))) old = null; ip = old ? old.ip : pickIp(L, d, q.v, p); if (old) DB('evt', 'DHCPD: Found previous server binding'); }
  if (ip == null) { const m = `DHCPD: subnet [${n2ip(p.net + 1)},${n2ip(bcast(p.net, p.mask) - 1)}] in address pool ${pn} is empty.`; if (d.dbg.evt) DB('evt', m); else DB('pk', m); return { ok: false, why: 'empty', at: d.name, pool: pn }; }
  DB('evt', `DHCPD: assigned IP address ${n2ip(ip)} to client ${id}.`); DB('pk', `DHCPD: Sending DHCPOFFER to client ${id} (${n2ip(ip)}).`, q.rel != null ? `DHCPD: unicasting BOOTREPLY for client ${c.mac} to relay ${n2ip(q.rel)}.` : c.r ? `DHCPD: broadcasting BOOTREPLY to client ${c.mac}.` : `DHCPD: unicasting BOOTREPLY to client ${c.mac} (${n2ip(ip)}).`); count(L, d, 'tx', 'DHCPOFFER');
  // arbre des pools : un réseau hérite des options du réseau plus large qui le contient, une réservation de son réseau ; la durée du bail ne s'hérite pas
  const up = Object.values(d.dh.pools).filter(x => x !== p && x.net != null && x.vrf === p.vrf && netOf(ip, x.mask) === x.net && (man || x.mask < p.mask)).sort((a, b) => b.mask - a.mask), inh = (k, ok) => { const x = [p, ...up].find(z => ok(z[k])); return x ? x[k] : p[k]; }, some = v => v.length > 0, set = v => v != null;
  const imp = p.imp ? Object.values(d.ifs).map(i => i.dhcp && i.lease).filter(Boolean)[0] : null;
  return { ok: true, at: d.name, lease: { ip, mask: man ? p.host.mask : p.mask, gw: inh('gw', some).slice(), dns: p.dns.length || !imp ? inh('dns', some).slice() : imp.dns.slice(), dom: p.dom || (imp && imp.dom) || inh('dom', set) || null, sec: lsec(p.lease), opt: clone(Object.assign({}, ...up.slice().reverse().map(x => x.opt), p.opt)), ns: inh('ns', set), bf: inh('bf', set), sid: q.me, srv: d.name, v: q.v, pool: pn, man: !!man, t: L.t, seg: null } };
}
function commit4(L, d, c, l, q) {
  const D = d.dh, id = idOf(c); D.bind = D.bind.filter(b => !((b.id === id && b.v === l.v) || (b.ip === l.ip && b.v === l.v))); count(L, d, 'rx', 'DHCPREQUEST'); count(L, d, 'tx', 'DHCPACK');
  D.bind.push({ ip: l.ip, v: l.v, id, exp: l.man || l.sec === Infinity ? null : L.t + l.sec, type: l.man ? 'Manual' : 'Automatic', ifn: q.ifn, pool: l.pool }); const P = D.pools[l.pool], n = P && P.mark && P.net != null ? D.bind.filter(b => b.pool === l.pool).length : 0, cap = n ? ~P.mask - 1 >>> 0 : 0; if (n && n * 100 >= cap * P.mark && !P.high) { P.high = true; emit(L, d.name, `%DHCPD-6-HIGH_UTIL: Pool "${l.pool}" is in high utilization state (${n} addresses used out of ${cap}). Threshold set at ${P.mark}%.`); } else if (P && P.high && n * 100 < cap * P.mark) P.high = false; l.inf = l.man || l.sec === Infinity; if (l.inf) l.sec = null;
  dbg(L, d, 'pk', `DHCPD: DHCPREQUEST received from client ${idTxt(c)}.`); dbg(L, d, 'evt', 'DHCPD: Sending notification of ASSIGNMENT:', ` DHCPD: address ${n2ip(l.ip)} mask ${n2ip(l.mask)}`, `  DHCPD: htype 1 chaddr ${c.mac}`, `  DHCPD: lease time remaining (secs) = ${l.inf ? 'infinite' : l.sec}`);
  dbg(L, d, 'pk', `DHCPD: Sending DHCPACK to client ${idTxt(c)} (${n2ip(l.ip)}).`, q.rel != null ? `DHCPD: unicasting BOOTREPLY for client ${c.mac} to relay ${n2ip(q.rel)}.` : c.r ? `DHCPD: broadcasting BOOTREPLY to client ${c.mac}.` : `DHCPD: unicasting BOOTREPLY to client ${c.mac} (${n2ip(l.ip)}).`);
}

// ================================================================ un échange DHCPv4 complet
/* Rend { ok, lease, path } ou { ok: false, why, at } : seg, svc, acl, o82, nopool, empty, noroute, arp, notsrv, back */
function dora4(L, c) {
  const g = segOf(L, c.d, c.i), F = why => ({ ok: false, why, at: c.d }); if (!g || (c.r && !ifUp(L, c.r, c.i))) return F('seg'); if (c.r) sdisc(L, c); let last = F('none');
  for (const e of g.ends) {
    const r = L.D[e.d]; if (e.d === c.d || !isDev(r) || !ifUp(L, r, e.i)) continue; const i = r.ifs[e.i], a = ip4(i), no = (why, x) => { last = Object.assign({ ok: false, why, at: e.d }, x); };
    if (!a) { no('noif'); continue; } if (i.agIn && !aclOk(L, r, i.agIn, { s: 0, d: FULL, pr: 'udp', sp: 68, dp: 67 })) { no('acl'); continue; } if (!r.svc) { no('svc'); continue; }
    if (g.snoop && !i.trust && !r.dh.tall) { dbg(L, r, 'pk', 'DHCPD: inconsistent relay information.', 'DHCPD: relay information option exists, but giaddr is zero.'); no('o82'); continue; }
    if (g.snoop && r.dh.pol === 'drop' && (r.dh.o82 || r.dh.vpn)) { no('o82'); continue; } // politique drop : une étiquette déjà présente suffit à jeter la demande
    let res = null; if (!i.help.length || poolFor(r, i.vrf, a.ip)) { const q = { c, gi: a.ip, v: i.vrf, ifn: e.i, rel: null, me: a.ip, d: r }; res = tryServer(L, c, g, () => serve4(L, r, q), q); if (res.ok) return res; if (!i.help.length) { last = res; continue; } }
    for (const h of i.help) { let z = relay4(L, c, g, r, e.i, h, a); if (z.ok) return z; if (r.dh.smart) for (const x of i.sec) { const y = relay4(L, c, g, r, e.i, h, { ip: x.ip, m: x.m }); if (y.ok) return y; } last = z; } // smart relay : sans réponse, le relais essaie ses adresses secondaires comme giaddr
  }
  if (c.r) dbg(L, c.r, 'cli', 'DHCP: QScan: Timed out Selecting state', '%Unknown DHCP problem.. No allocation possible'); return last;
}
function relay4(L, c, g, r, ifn, h, a) {
  const i = r.ifs[ifn], v = h.v != null ? h.v : i.vrf, cross = v !== i.vrf, rt = look4(L, r.name, v, h.ip), eg = rt && ip4(r.ifs[rt.ifn]), vpn = cross && r.dh.vpn, gi = vpn && eg ? eg.ip : a.ip;
  count(L, r, 'rx', 'DHCPDISCOVER'); dbg(L, r, 'pk', `DHCPD: setting giaddr to ${n2ip(gi)}.`, `DHCPD: BOOTREQUEST from ${idTxt(c)} forwarded to ${n2ip(h.ip)}.`); count(L, r, 'fw', 'DHCPDISCOVER');
  const w = walk4(L, r.name, v, { s: gi, d: h.ip, pr: 'udp', sp: 67, dp: 67 }, null); if (!w.ok) return { ok: false, why: w.why, at: w.at, stage: 'aller' }; const s = L.D[w.at]; if (!isDev(s)) return { ok: false, why: 'notsrv', at: w.at }; if (!s.svc) return { ok: false, why: 'svc', at: w.at };
  const q = { c, gi: a.ip, v: vpn ? i.vrf : s.ifs[w.inIf] ? s.ifs[w.inIf].vrf : '', ifn: w.inIf || Object.keys(s.ifs)[0], rel: gi, vpn: vpn ? i.vrf : null, me: vpn ? a.ip : h.ip, d: s };
  const z = tryServer(L, c, g, () => {
    const o = serve4(L, s, q); if (!o.ok) return o; const b = walk4(L, s.name, w.v, { s: h.ip, d: gi, pr: 'udp', sp: 67, dp: 67 }, null); if (!b.ok || b.at !== r.name || (cross && !vpn)) return { ok: false, why: 'back', at: b.ok ? r.name : b.at, sub: b.why };
    dbg(L, r, 'pk', `DHCPD: forwarding BOOTREPLY to client ${c.mac}.`); count(L, r, 'fw', 'DHCPOFFER'); return o;
  }, q); if (z.ok) { z.relay = r.name; count(L, r, 'rx', 'DHCPREQUEST'); count(L, r, 'fw', 'DHCPREQUEST'); count(L, r, 'fw', 'DHCPACK'); dbg(L, r, 'pk', `DHCPD: forwarding BOOTREPLY to client ${c.mac}.`); } return z;
}
// le client vérifie l'adresse offerte par ARP avant de l'utiliser ; occupée, il la refuse (DHCPDECLINE) et recommence
function tryServer(L, c, g, ask, q) {
  for (let k = 0; k < 10; k++) {
    const o = ask(); if (!o.ok) return o; if (owner4(L, g, o.lease.ip, c.d)) { count(L, q.d, 'rx', 'DHCPDECLINE'); noteConflict(L, q.d, o.lease.ip, q.v, 'Gratuitous ARP', c); if (o.lease.man) return { ok: false, why: 'dup', at: c.d }; continue; }
    o.lease.seg = g.id; commit4(L, q.d, c, o.lease, q); setLease(c, o.lease); if (c.r) bound(L, c); return o;
  } return { ok: false, why: 'dup', at: c.d };
}
const xid = c => (hash('x' + c.mac + c.i) >>> 0).toString(16).toUpperCase().slice(0, 7);
function sdisc(L, c) { dbg(L, c.r, 'cli', `DHCP: Try 1 to acquire address for ${longIf(c.i)}`, `DHCP: new entry. add to queue, interface ${longIf(c.i)}`, 'DHCP: SDiscover attempt # 1 for entry:', `Temp IP addr: 0.0.0.0  for peer on Interface: ${longIf(c.i)}`, 'Temp  sub net mask: 0.0.0.0', '   DHCP Lease server: 0.0.0.0, state: 3 Selecting', `   DHCP transaction id: ${xid(c)}`, 'DHCP: SDiscover: sending 303 byte length DHCP packet', `            B'cast on ${longIf(c.i)} interface from 0.0.0.0`); }
function bound(L, c) {
  const l = leaseOf(c), s = n2ip(l.sid), w = longIf(c.i); dbg(L, c.r, 'cli', 'DHCP: Received a BOOTREP pkt', `DHCP: offer received from ${s}`, 'DHCP: SRequest attempt # 1 for entry:', `DHCP: SRequest- Server ID option: ${s}`, `DHCP: SRequest- Requested IP addr option: ${n2ip(l.ip)}`, 'DHCP: Received a BOOTREP pkt', 'DHCP: Scan: Message type: DHCP Ack', ...(l.gw.length ? [`DHCP: Scan: Router Option: ${n2ip(l.gw[0])}`] : []), `Allocated IP address = ${n2ip(l.ip)}  ${n2ip(l.mask)}`);
  if (c.r.ifs[c.i].told !== l.ip) { c.r.ifs[c.i].told = l.ip; emit(L, c.r.name, `%DHCP-6-ADDRESS_ASSIGN: Interface ${w} assigned DHCP address ${n2ip(l.ip)}, mask ${n2ip(l.mask)}, hostname ${c.r.host}`); }
}
function release4(L, c) {
  const l = leaseOf(c); if (!l) return; const s = L.D[l.srv]; if (s) { const b = s.dh.bind.find(x => x.ip === l.ip && x.v === l.v && x.id === idOf(c)); if (b && b.type !== 'Manual') { s.dh.bind = s.dh.bind.filter(x => x !== b); count(L, s, 'rx', 'DHCPRELEASE'); dbg(L, s, 'pk', `DHCPD: DHCPRELEASE message received from client ${idTxt(c)} (${n2ip(l.ip)}).`); dbg(L, s, 'evt', 'DHCPD: Sending notification of TERMINATION:', ` DHCPD: address ${n2ip(l.ip)} mask ${n2ip(l.mask)}`, ' DHCPD: reason flags: RELEASE ', `DHCPD: returned ${n2ip(l.ip)} to address pool ${l.pool}.`); } }
  setLease(c, null); if (c.r) delete c.r.ifs[c.i].told;
}

// ================================================================ ce qu'un équipement fait de ses options
const optIps = o => !o ? [] : o.t === 'ip' ? o.v : [];
// option 43 d'une borne Wi-Fi Cisco : type f1, longueur 4 x n, puis les adresses des contrôleurs
function opt43(o) { if (!o || o.t !== 'hex') return []; const h = o.v, n = parseInt(h.slice(2, 4), 16); if (!/^f1/.test(h) || !n || n % 4 || h.length !== 4 + n * 2) return []; return h.slice(4).match(/.{8}/g).map(x => parseInt(x, 16) >>> 0); }
function svcOk(L, h) {
  const l = h.lease; if (!h.want) return !!hip(h); if (!l) return false; const w = ip2n(h.want), z = h.os === 'phone' ? optIps(l.opt[150]).includes(w) || (l.opt[66] && l.opt[66].t === 'ascii' && l.opt[66].v === h.want) : h.os === 'ap' ? opt43(l.opt[43]).includes(w) : h.os === 'pxe' ? (l.ns === w || (l.opt[66] && l.opt[66].v === h.want)) && !!(l.bf || l.opt[67]) : true;
  return !!z && flow4(L, h.name, w, { pr: 'udp', dp: 69 }).ok;
}

// ================================================================ serveur et relais DHCPv6
const MSG6 = { SOLICIT: 1, ADVERTISE: 2, REQUEST: 3, REPLY: 7, 'INFORMATION-REQUEST': 11, 'RELAY-FORWARD': 12, 'RELAY-REPLY': 13 };
const count6 = (d, w, m) => { d.d6.st[w][m] = (d.d6.st[w][m] || 0) + 1; };
const cl6H = h => ({ d: h.name, i: 'eth0', mac: h.mac, duid: '00010001' + hash('d' + h.name).toString(16).padStart(8, '0').toUpperCase() + macHex(h.mac).toUpperCase(), ll: llOf(h.mac), iaid: hash(h.mac).toString(16).padStart(8, '0').toUpperCase(), host: h });
const cl6I = (d, n) => ({ d: d.name, i: n, mac: macOf(d, n), duid: duidOf(d), ll: linkL(d, n), iaid: lpad(RTP.indexOf(parent(n)) + 3, 4).replace(/ /g, '0') + '0001', r: d });
const pool6For = (d, link, v) => Object.entries(d.d6.pools).find(([, p]) => p.vrf === v && ((p.addr && in6(link, p.addr.p, p.addr.l)) || p.link.some(x => in6(link, x.p, x.l)))) || null;
const pdNext = (d, lp) => { const o = d.d6.loc[lp]; if (!o) return null; const n = 1n << BigInt(128 - o.al); for (let k = 0n, b = big(o.p); k < (1n << BigInt(o.al - o.l)) && k < 4096n; k++) { const p = unbig(b + k * n); if (!d.d6.bind.some(x => x.pfx === p)) return { p, l: o.al }; } return null; };
/* q = { c, kind: 'na' | 'info' | 'pd', link: adresse du lien (hexadécimal), ifn, rel: adresse du relais ou null } */
function serve6(L, d, q) {
  const c = q.c, s = d.ifs[q.ifn].s6, LL = f6(c.ll), D = (...l) => dbg(L, d, 'v6', ...l), first = q.kind === 'info' ? 'INFORMATION-REQUEST' : 'SOLICIT', on = longIf(q.ifn);
  const det = (t, m, ...o) => { if (d.dbg.v6d) D('IPv6 DHCP: detailed packet contents', t ? `  src ${LL} (${on})` : `  src ${f6(linkL(d, q.ifn))} (${on})`, t ? '  dst FF02::1:2' : `  dst ${LL} (${on})`, `  type ${m}(${MSG6[m]}), xid ${hash(c.duid + m) % 16777216}`, ...o); };
  const cid = ['  option CLIENTID(1), len ' + c.duid.length / 2, '    ' + c.duid], ia = q.kind === 'na' ? ['  option IA-NA(3), len 12', `    IAID 0x${c.iaid}, T1 0, T2 0`] : q.kind === 'pd' ? ['  option IA-PD(25), len 12', `    IAID 0x${c.iaid}, T1 0, T2 0`] : [];
  count6(d, 'rx', first); D(q.rel ? `IPv6 DHCP: Received RELAY-FORWARD from ${f6(q.rel)} on ${on}` : `IPv6 DHCP: Received ${first} from ${LL} on ${on}`); det(true, first, ...cid, ...ia);
  // une demande née dans une VRF n'est servie que si le serveur les gère (ipv6 dhcp server vrf enable) et si le pool y est rattaché
  const v = d.ifs[q.ifn].vrf, P0 = s.pool ? (d.d6.pools[s.pool] ? [s.pool, d.d6.pools[s.pool]] : null) : pool6For(d, q.link, v), P = P0 && P0[1].vrf === v && (!v || d.d6.vrfOn) ? P0 : null; if (!P) { D('IPv6 DHCP: Matching pool cannot be found'); d.d6.st.drop = (d.d6.st.drop || 0) + 1; return { ok: false, why: 'nopool', at: d.name }; }
  const [pn, p] = P, w = p.imp ? impOf(d) : null, base = { srv: d.name, pool: pn, dns: p.dns.length ? p.dns.slice() : w ? w.dns.slice() : [], dom: p.dom || (w && w.dom) || null, sll: q.rel ? null : linkL(d, q.ifn), sd: duidOf(d), t: L.t }; D(`IPv6 DHCP: Using ${s.pool ? 'interface pool' : 'pool'} ${pn}`);
  const say = (m, ...o) => { D(q.rel ? `IPv6 DHCP: Sending RELAY-REPLY to ${f6(q.rel)} on ${on}` : `IPv6 DHCP: Sending ${m} to ${LL} on ${on}`); det(false, m, '  option SERVERID(2), len 10', '    ' + duidOf(d), ...cid, ...o); count6(d, 'tx', m); };
  const inf = [...(base.dns.length ? [`  option DNS-SERVERS(23), len ${16 * base.dns.length}`, ...base.dns.map(x => '    ' + f6(x))] : []), ...(base.dom ? [`  option DOMAIN-LIST(24), len ${base.dom.length + 2}`, '    ' + base.dom] : [])];
  if (q.kind === 'info') { say('REPLY', ...inf); return { ok: true, lease: base }; }
  const bad = st => { say('ADVERTISE', `  option ${q.kind === 'pd' ? 'IA-PD(25)' : 'IA-NA(3)'}, len 31`, `    IAID 0x${c.iaid}, T1 0, T2 0`, '    option STATUS-CODE(13), len 15', `      status code ${st}`, `      status message: ${st.split('(')[0]}`, ...inf); return { ok: false, why: q.kind === 'pd' ? 'nopfx' : 'noaddr', at: d.name }; };
  let b = d.d6.bind.find(x => x.duid === c.duid && x.iaid === c.iaid && x.kind === q.kind);
  if (q.kind === 'na') {
    if (!p.addr) return bad('NOADDRS-AVAIL(2)'); if (b && !in6(b.ip, p.addr.p, p.addr.l)) b = null; const ip = b ? b.ip : join6(p.addr.p, p.addr.l, iid(c.duid + p.addr.p).padStart(32, '0')); D(`IPv6 DHCP: ${b ? 'Found' : 'Creating'} binding for ${LL} in pool ${pn}`, ...(b ? [] : [`IPv6 DHCP: Allocated new address ${f6(ip)}`]));
    say('ADVERTISE'); count6(d, 'rx', 'REQUEST'); D(`IPv6 DHCP: Received ${q.rel ? 'RELAY-FORWARD from ' + f6(q.rel) : 'REQUEST from ' + LL} on ${on}`); say('REPLY', '  option IA-NA(3), len 40', `    IAID 0x${c.iaid}, T1 ${p.life[1] / 2}, T2 ${p.life[1] * 0.8}`, '    option IAADDR(5), len 24', `      IPv6 address ${f6(ip)}`, `      preferred ${p.life[1]}, valid ${p.life[0]}`, ...inf);
    d.d6.bind = d.d6.bind.filter(x => x !== b); d.d6.bind = d.d6.bind.filter(x => !(x.duid === c.duid && x.iaid === c.iaid && x.kind === 'na')); d.d6.bind.push({ vrf: v, kind: 'na', duid: c.duid, iaid: c.iaid, ll: c.ll, ip, life: p.life, exp: L.t + p.life[0], ifn: q.ifn, rel: !!q.rel, pool: pn }); return { ok: true, lease: Object.assign(base, { ip, life: p.life }) };
  }
  if (!p.pd) return bad('NOPREFIX-AVAIL(6)'); const pf = b ? { p: b.pfx, l: b.l } : pdNext(d, p.pd); if (!pf) return bad('NOPREFIX-AVAIL(6)');
  say('ADVERTISE'); count6(d, 'rx', 'REQUEST'); D(`IPv6 DHCP: Received REQUEST from ${LL} on ${on}`, `IPv6 DHCP: Allocated prefix ${f6(pf.p)}/${pf.l} in binding for ${LL}, IAID ${c.iaid}`); say('REPLY', '  option IA-PD(25), len 41', `    IAID 0x${c.iaid}, T1 ${p.pdLife[1] / 2}, T2 ${p.pdLife[1] * 0.8}`, '    option IAPREFIX(26), len 25', `      preferred ${p.pdLife[1]}, valid ${p.pdLife[0]}, prefix ${f6(pf.p)}/${pf.l}`, ...inf);
  if (!b) d.d6.bind.push({ vrf: v, kind: 'pd', duid: c.duid, iaid: c.iaid, ll: c.ll, pfx: pf.p, l: pf.l, life: p.pdLife, exp: L.t + p.pdLife[0], ifn: q.ifn, rel: !!q.rel, via: q.rel ? null : q.ifn, pool: pn }); return { ok: true, lease: Object.assign(base, { p: pf.p, l: pf.l, life: p.pdLife }) };
}
// options IPv6 reçues par le routeur lui-même, réutilisables avec « import »
const impOf = d => Object.values(d.ifs).map(i => (i.lpd && i.lpd.dns.length ? i.lpd : i.l6 && i.l6.dns.length ? i.l6 : null)).filter(Boolean)[0] || null;
function ask6(L, c, kind) {
  const g = segOf(L, c.d, c.i), F = (why, at) => ({ ok: false, why, at: at || c.d }); if (!g || (c.r && !ifUp(L, c.r, c.i))) return F('seg'); let last = F('none'); const first = kind === 'info' ? 'INFORMATION-REQUEST' : 'SOLICIT';
  if (c.r) { dbg(L, c.r, 'v6', `IPv6 DHCP: Sending ${first} to FF02::1:2 on ${longIf(c.i)}`); count6(c.r, 'tx', first); }
  for (const e of g.ends) {
    const r = L.D[e.d]; if (e.d === c.d || !isDev(r) || !ifUp(L, r, e.i)) continue; const i = r.ifs[e.i]; if (!on6(i)) continue; const A = glob6(L, r, e.i).filter(a => a.l < 128)[0], link = A ? A.ip : linkL(r, e.i);
    if (i.s6) { const o = serve6(L, r, { c, kind, link, ifn: e.i, rel: null }); if (o.ok) { if (c.r) heard(L, c, kind, o.lease); return o; } if (c.r && (o.why === 'nopfx' || o.why === 'noaddr')) dbg(L, c.r, 'v6', `IPv6 DHCP: Received ADVERTISE from ${f6(linkL(r, e.i))} on ${longIf(c.i)}`, `IPv6 DHCP: ADVERTISE: ${o.why === 'nopfx' ? 'NOPREFIX' : 'NOADDRS'}-AVAIL status, ignored`); last = o; continue; }
    for (const h of i.r6) {
      dbg(L, r, 'v6', `IPv6 DHCP_RELAY: Relaying ${first} from ${f6(c.ll)} on ${longIf(e.i)}`, `IPv6 DHCP_RELAY:     to ${f6(h.ip)}`); count6(r, 'rx', first); count6(r, 'tx', 'RELAY-FORWARD');
      const rv = h.v != null ? h.v : i.vrf, w = walk6(L, r.name, h.ip, null, rv); if (!w.ok) { last = F(w.why, w.at); continue; } const s = L.D[w.at]; if (!isDev(s) || !w.inIf || !s.ifs[w.inIf].s6) { last = F('notsrv', w.at); continue; }
      const rt = look6(L, r.name, h.ip, rv), src = rt && (glob6(L, r, rt.ifn)[0] || A), o = serve6(L, s, { c, kind, link, ifn: w.inIf, rel: src ? src.ip : link }); if (!o.ok) { last = o; continue; } const b = src && walk6(L, s.name, src.ip, null, w.v); if (!b || !b.ok || b.at !== r.name) { last = F('back', b ? b.at : s.name); continue; }
      dbg(L, r, 'v6', `IPv6 DHCP_RELAY: Relaying RELAY-REPLY from ${f6(h.ip)}`, `IPv6 DHCP_RELAY:     to ${f6(c.ll)}, interface ${longIf(e.i)}`); count6(r, 'rx', 'RELAY-REPLY'); o.lease.sll = linkL(r, e.i); o.relay = r.name; return o;
    }
  } return last;
}
function heard(L, c, kind, l) { const f = f6(l.sll), D = (...x) => dbg(L, c.r, 'v6', ...x), on = longIf(c.i); if (kind !== 'info') { D(`IPv6 DHCP: Received ADVERTISE from ${f} on ${on}`, `IPv6 DHCP: Adding server ${f}`, `IPv6 DHCP: Sending REQUEST to FF02::1:2 on ${on}`); count6(c.r, 'rx', 'ADVERTISE'); count6(c.r, 'tx', 'REQUEST'); } D(`IPv6 DHCP: Received REPLY from ${f} on ${on}`, 'IPv6 DHCP: Processing options', ...(l.p ? [`IPv6 DHCP: Adding prefix ${f6(l.p)}/${l.l} to ${c.r.ifs[c.i].pd}`] : []), ...l.dns.map(x => `IPv6 DHCP: Configuring DNS server ${f6(x)}`), ...(l.dom ? [`IPv6 DHCP: Configuring domain name ${l.dom}`] : []), ...(kind === 'info' ? [] : ['IPv6 DHCP: DHCPv6 changes state from REQUEST to OPEN (REPLY_RECEIVED) on ' + on])); count6(c.r, 'rx', 'REPLY'); }

// ================================================================ NTP, côté client
/* source = { v, a: adresse (nombre ou hexadécimal), key, prefer, src } ; hôte serveur : ntp = { st, keys: { 1: 'secret' } } */
const ntpHost = (L, a) => { for (const o of Object.values(L.D)) { if (o.kind === 'host' ? (typeof a === 'string' ? addrs6(L, o).some(x => x.ip === a) : (hip(o) || {}).ip === a) : isDev(o) && Object.keys(o.ifs).some(n => typeof a === 'string' ? glob6(L, o, n).some(x => x.ip === a) : all4(o.ifs[n]).some(x => x.ip === a))) return o; } return null; };
function ntp(L) {
  const res = {}, D = devs(L).filter(ntpOn), base = {};
  for (const d of D) base[d.name] = d.ntp.srv.map(a => {
    const si = a.src || d.ntp.src, six = typeof a.a === 'string', src = si && d.ifs[si] ? six ? (glob6(L, d, si)[0] || {}).ip : (ip4(d.ifs[si]) || {}).ip : null, f = six ? flow6(L, d.name, a.a, src, { v: a.v, pr: 'udp', dp: 123 }) : flow4(L, d.name, a.a, { v: a.v, pr: 'udp', dp: 123, sp: 123, src }), T = f.ok ? L.D[f.at] : null; let why = f.ok ? null : 'unreach';
    if (T && a.key != null && d.ntp.auth) { const k = d.ntp.keys[a.key], tk = T.kind === 'host' ? (T.ntp.keys || {})[a.key] : (T.ntp.keys[a.key] || {}).s; if (!k || !d.ntp.trust.includes(a.key) || tk !== k.s) why = 'auth'; } return { a, T, why };
  });
  for (let k = 0; k < 8; k++) for (const d of D) {
    const as = base[d.name].map(b => { const st = b.why ? 16 : b.T.kind === 'host' ? b.T.ntp.st : (res[b.T.name] || { st: 16 }).st; return { a: b.a, T: b.T, why: b.why || (st >= 16 ? 'unsync' : b.T.kind === 'rt' && res[b.T.name].peer === d.name ? 'loop' : null), st, flag: ' ' }; }), ok = as.filter(x => !x.why).sort((x, y) => (y.a.prefer ? 1 : 0) - (x.a.prefer ? 1 : 0) || x.st - y.st);
    let p = ok[0] || null; if (!p && d.ntp.master != null) p = { local: true, st: d.ntp.master - 1, a: { a: ip2n('127.127.1.1') } }; ok.forEach(x => { x.flag = x === p ? '*' : '+'; }); res[d.name] = { as, p, sync: !!p, st: p ? p.st + 1 : 16, peer: p && p.T ? p.T.name : null };
  }
  return res;
}

// ================================================================ faire revenir les clients qui en ont besoin
function need4(L, c) { const l = leaseOf(c), g = segOf(L, c.d, c.i); if (!l) return true; const b = bindOf(L, c); return !b || !g || (c.host && c.host.want && !svcOk(L, c.host)); }
const clients = L => [...devs(L).flatMap(d => Object.keys(d.ifs).filter(n => d.ifs[n].dhcp && !d.ifs[n].rel).map(n => cliIf(d, n))), ...hosts(L).filter(h => h.dhcp && !h.off && !h.rel && h.ip == null && !h.only6).map(cliHost)];
// pendant un recalcul, une tentative ratée ne remplit pas l'écran : les échecs se lisent au rythme des clients (tick) ou à la demande
const hush = (L, f) => { if (!L.calc) return f(); const m = Object.entries(L.R).map(([k, r]) => [k, r.out.length]), r = f(); if (!r.ok) for (const [k, n] of m) L.R[k].out = L.R[k].out.slice(0, n).concat(L.R[k].out.slice(n).filter(x => /: %/.test(x))); return r; };
function run4(L, c) {
  const old = JSON.stringify(leaseOf(c) && Object.assign({}, leaseOf(c), { t: 0 })), r = hush(L, () => dora4(L, c)); if (!r.ok && leaseOf(c) && !bindOf(L, c)) setLease(c, null); L.last = L.last || {}; L.last[c.d + '|' + c.i] = r.ok ? { ok: true } : { why: r.why, at: r.at, stage: r.stage };
  const now = leaseOf(c); return JSON.stringify(now && Object.assign({}, now, { t: 0 })) !== old;
}
const have6 = (L, c, l, k) => { const s = l && L.D[l.srv]; return !!s && s.d6.bind.some(b => b.duid === c.duid && b.kind === k && (k === 'na' ? b.ip === l.ip : b.pfx === l.p)); };
function settle(L) {
  let ch = false; for (const c of clients(L)) if (leaseOf(c) && !bindOf(L, c)) { setLease(c, null); if (c.r) { delete c.r.ifs[c.i].told; tables(L); } ch = true; } // un bail oublié du serveur n'est pas gardé : le temps du simulateur est accéléré
  for (const c of clients(L)) if (need4(L, c)) { if (run4(L, c)) { ch = true; tables(L); } }
  for (const d of devs(L)) for (const [n, i] of Object.entries(d.ifs)) {
    if (!i.dhcp && i.lease) { i.lease = null; ch = true; } const c = cl6I(d, n);
    if (i.pd) { if (!have6(L, c, i.lpd, 'pd')) { const r = hush(L, () => ask6(L, c, 'pd')), o = !!i.lpd; i.lpd = r.ok ? r.lease : null; if (r.ok || o) { ch = true; tables(L); } } } else if (i.lpd) { i.lpd = null; ch = true; }
    if (i.c6) { if (!have6(L, c, i.l6, 'na')) { const r = hush(L, () => ask6(L, c, 'na')), o = !!i.l6; i.l6 = r.ok ? r.lease : null; if (r.ok || o) { ch = true; tables(L); } } } else if (i.l6) { i.l6 = null; ch = true; }
  }
  for (const h of hosts(L)) { if (!h.v6 || h.off) continue; const ra = rasOn(L, h.name, 'eth0'); if (JSON.stringify(ra) !== JSON.stringify(h.ra)) { h.ra = ra; ch = true; } const g = def6(h), ll = g ? g.ll : null; if (ll !== h.def6) { h.def6 = ll; ch = true; } if (!h.dhcp) continue; if (go6(L, h)) ch = true; }
  return ch;
}
// M : adresse et options par DHCPv6 ; O seul : options seulement ; aucun des deux : le client ne demande rien
function go6(L, h, force) {
  const M = (h.ra || []).some(r => r.M), O = (h.ra || []).some(r => r.O), k = force || (M ? 'na' : O ? 'info' : null), c = cl6H(h), old = JSON.stringify(h.l6 && Object.assign({}, h.l6, { t: 0 }));
  if (!k) h.l6 = h.l6 && h.l6.forced ? h.l6 : null; else if (force || (k === 'na' ? !have6(L, c, h.l6, 'na') : !h.l6 || h.l6.ip || stale(L, h))) { const r = hush(L, () => ask6(L, c, k)); h.l6 = r.ok ? r.lease : null; if (r.ok && force) h.l6.forced = true; L.last = L.last || {}; L.last[h.name + '|v6'] = r.ok ? { ok: true } : { why: r.why, at: r.at }; }
  return JSON.stringify(h.l6 && Object.assign({}, h.l6, { t: 0 })) !== old;
}
const stale = (L, h) => { const s = L.D[h.l6.srv], p = s && s.d6.pools[h.l6.pool]; if (!p) return true; const w = p.imp ? impOf(s) : null, dns = p.dns.length ? p.dns : w ? w.dns : []; return JSON.stringify([dns, p.dom || (w && w.dom) || null]) !== JSON.stringify([h.l6.dns, h.l6.dom]) || !segOf(L, h.name, 'eth0').ends.some(e => isDev(L.D[e.d]) && (L.D[e.d].ifs[e.i].s6 || L.D[e.d].ifs[e.i].r6.length)); };

// ================================================================ boucle de calcul
function links(L) {
  for (const d of kit(L)) for (const n of Object.keys(d.ifs)) { const k = d.name + '|' + n, u = ifUp(L, d, n), was = L.st.up[k + '#']; if (was !== undefined && was !== u && !d.off) { if (!L.boot) { emit(L, d.name, d.ifs[n].shut ? `%LINK-5-CHANGED: Interface ${longIf(n)}, changed state to administratively down` : `%LINK-3-UPDOWN: Interface ${longIf(n)}, changed state to ${u ? 'up' : 'down'}`); emit(L, d.name, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(n)}, changed state to ${u ? 'up' : 'down'}`); } if (u) L.st.up[k] = L.t; } L.st.up[k + '#'] = u; }
}
const hold = (L, f) => { const q = L.quiet, bt = L.boot; L.quiet = true; L.boot = false; const K = devs(L).map(d => [d, d.nat.tr.slice(), d.nat.hits, d.nat.miss, d.nat.drop]); try { return f(); } finally { L.quiet = q; L.boot = bt; for (const [d, t, h, m, x] of K) Object.assign(d.nat, { tr: t, hits: h, miss: m, drop: x }); } };
function core(L) {
  const c = L.c; let sig = ''; for (let r = 0; r < 8; r++) {
    tables(L); c.fh = fhrp(L); hold(L, () => { for (const d of devs(L)) for (const [n, s] of Object.entries(d.sla)) c.sla[d.name + '|' + n] = slaRun(L, d, n, s); }); for (const d of devs(L)) for (const [n, t] of Object.entries(d.trk)) c.trk[d.name + '|' + n] = trkVal(L, d, t);
    const s2 = JSON.stringify([c.trk, c.sla, c.fh.map(m => m.state + m.prio)]); if (s2 === sig) break; sig = s2;
  } tables(L);
}
const gwSig = (L, h, six) => { const g = segOf(L, h.name, 'eth0'); if (!g) return null; const a = six ? (def6(h) || {}).ll : (hip(h) || {}).gw; if (a == null) return null; const o = six ? owner6(L, g, a, h.name) : owner4(L, g, a, h.name); return { a, d: o && o.d }; };
const path = (L, h, dst) => { const six = typeof dst === 'string', f = hold(L, () => six ? flow6(L, h.name, dst) : flow4(L, h.name, dst)); const b = six && f.ok ? hold(L, () => send6(L, f.at, (addrs6(L, h).find(x => x.how === 'dhcp') || addrs6(L, h)[0]).ip, f.v)) : null; return { ok: f.ok, via: (f.via || []).join(), back: ((b || {}).hops || []).map(x => x.n + '|' + x.i), gw: gwSig(L, h, six), fh: L.c.fh.map(m => ({ k: m.k, fam: m.fam, i: m.i, seg: m.seg, d: m.d, vip: m.vip, lead: lead(m), v3: m.proto === 'vrrp', prio: m.prio, hold: holdOf(m), beat: beatOf(m), up: m.up, dead: m.dead, raw: ifUp(L, L.D[m.d], m.i), trk: m.cfg.trk.map(t => t.o) })), trk: Object.assign({}, L.c.trk) }; };
/* Durée d'une coupure, au pire cas, entre deux états du réseau : temps que met le poste, ou le groupe, ou le suivi, à s'en apercevoir.
   Passerelle virtuelle dont le porteur meurt : hold time (HSRP) ou Master Down Interval (VRRP). Priorité baissée par un objet suivi : délai du
   suivi, puis un Hello. Annonces de routeur seules : détection par le poste (NUD, RFC 4861) : 1,5 x reachable time, 5 s, puis 3 essais d'une seconde. */
function lossMs(L, h, A, B) {
  const x = gapMs(L, h, A, B); if (x === Infinity) return x;
  // en IPv6, sans NAT, le retour peut viser une autre passerelle virtuelle, côté opérateur : elle a ses propres minuteries
  return Math.max(x, ...A.fh.filter(m => m.lead && m.fam === 6 && (A.back || []).includes(m.d + '|' + m.i)).map(m => { const o = B.fh.find(z => z.k === m.k); return o && !o.raw ? Math.round(m.hold) : 0; }));
}
function gapMs(L, h, A, B) {
  if (!B.ok) return Infinity; const chg = Object.keys(B.trk).filter(k => A.trk[k] !== B.trk[k]).map(k => { const [d, n] = k.split('|'); return trkMs(L.D[d], n); }), late = Math.max(0, ...chg); if (!A.gw || !B.gw) return 0;
  if (A.gw.a !== B.gw.a) return (h.nud ? h.nud : 1.5 * ((A.reach || 0) || 30000)) + 8000;
  if (A.gw.d !== B.gw.d) { const o = A.fh.find(m => m.vip === A.gw.a && m.d === A.gw.d), n = B.fh.find(m => m.vip === B.gw.a && m.d === B.gw.d), old = B.fh.find(m => o && m.k === o.k); if (!o || !n) return 0; if (!old || !old.raw) return Math.round(o.v3 ? 3 * o.beat + (256 - n.prio) / 256 * o.beat : o.hold); return late ? late + o.beat : 50; }
  return A.via !== B.via ? late || (A.ok ? 0 : 50) : 0;
}
const withReach = (h, P) => { const r = (h.ra || []).find(x => P.gw && x.ll === P.gw.a); P.reach = r ? r.reach : 0; return P; };
function compute(L) {
  const J = L.boot ? [] : hosts(L).filter(h => h.job); links(L);
  for (const d of devs(L)) { d.dh.bind = d.dh.bind.filter(b => b.exp == null || b.exp > L.t); d.d6.bind = d.d6.bind.filter(b => b.exp > L.t); }
  core(L); L.c.fh = fhrp(L, true); L.calc = true; for (let k = 0; k < 6; k++) { if (!settle(L)) break; core(L); L.c.fh = fhrp(L, true); } L.calc = false;
  for (const d of devs(L)) { for (const [n, t] of Object.entries(d.trk)) { const k = d.name + '|' + n, u = !!L.c.trk[k], o = L.st.trk[k]; if (!o) L.st.trk[k] = { u, since: L.t, n: 1 }; else if (o.u !== u) { L.st.trk[k] = { u, since: L.t, n: o.n + 1 }; emit(L, d.name, `%TRACK-6-STATE: ${n} ${trkName(t)} ${o.u ? 'Up' : 'Down'} -> ${u ? 'Up' : 'Down'}`); } } for (const p of Object.values(d.nat.pool)) if (d.nat.tr.filter(t => t.kind === 'dyn' && t.pool === p.name).length < poolSize(p)) p.told = false; }
  L.c.ntp = hold(L, () => ntp(L)); natDup(L);
  for (const h of J) { const j = h.job, B = withReach(h, path(L, h, j.dst)), ms = lossMs(L, h, j.P, B); if (ms === Infinity) { if (j.bad == null) j.bad = L.t; } else { if (j.bad != null) { j.lost += (L.t - j.bad) * 1000; j.bad = null; } if (ms > 0) { j.lost += ms; j.max = Math.max(j.max || 0, ms); L.t += ms / 1000; } } if (B.ok) j.P = B; }
}
// deux routeurs qui répondent pour la même adresse traduite : conflit visible dans les journaux
function natDup(L) {
  for (const g of L.segs) { const by = {}; for (const e of g.ends) { const d = L.D[e.d]; if (!isDev(d) || !ifUp(L, d, e.i) || d.ifs[e.i].nat !== 'outside') continue; const a = ip4(d.ifs[e.i]); for (const r of d.nat.st) if (a && !r.pr && r.ig != null && same(r.ig, a.ip, a.m) && natAlias(L, d, r.ig, d.ifs[e.i].vrf)) (by[r.ig] ||= []).push(e); }
    for (const [ip, E] of Object.entries(by)) { const k = 'nat|' + ip; if (E.length < 2) { delete L.st.told[k]; continue; } if (L.st.told[k]) continue; L.st.told[k] = 1; E.forEach((e, n) => { const o = E[(n + 1) % E.length]; emit(L, e.d, `%IP-4-DUPADDR: Duplicate address ${n2ip(+ip)} on ${longIf(e.i)}, sourced by ${macOf(L.D[o.d], o.i)}`); }); } }
}
/* Le temps avance d'une seconde par seconde. Toutes les 9 secondes, un client sans bail retente sa chance : c'est ce qui fait parler les « debug ». */
function tick(L, ms) {
  L.t += Math.min(5000, ms || 1000) / 1000; let ch = natExpire(L); const wait = L.c.fh.some(m => m.cfg.dly && L.st.up[m.d + '|' + m.i] != null && L.t - L.st.up[m.d + '|' + m.i] < m.cfg.dly + 4); if (wait && !L.hold) { compute(L); ch = true; }
  const k = Math.floor(L.t / 9); if (L.beat === k || L.hold) return ch; L.beat = k; if (k % 2 === 0) devs(L).filter(d => d.dbg.nd).forEach(d => raDebug(L, d)); devs(L).filter(d => d.dbg.hs).forEach(d => hsDebug(L, d));
  const W = clients(L).filter(c => need4(L, c)), V = hosts(L).filter(h => h.v6 && h.dhcp && !h.off && (h.ra || []).some(r => r.M || r.O) && !h.l6), N = [...W.map(c => () => run4(L, c)), ...V.map(h => () => go6(L, h))]; if (N.length && N[k % N.length]()) { compute(L); ch = true; }
  if (devs(L).some(d => d.dh.bind.some(b => b.exp != null && b.exp <= L.t))) { compute(L); ch = true; } return ch || Object.values(L.R).some(r => r.out.length > 0);
}
function hsDebug(L, d) { for (const m of L.c.fh) { if (m.d !== d.name || m.proto !== 'hsrp' || !m.up || m.state === 'Listen') continue; emit(L, d.name, `HSRP: ${m.i} Grp ${m.g} Hello  out ${ad(m.ip)} ${m.state} pri ${m.prio} vIP ${ad(m.vip)}`, true); for (const b of L.c.fh) { if (b === m || b.seg !== m.seg || b.proto !== 'hsrp' || b.g !== m.g || b.fam !== m.fam || !b.up || b.state === 'Listen') continue; const x = m.deaf.find(z => z.b === b); if (x && x.why !== 'auth') continue; emit(L, d.name, `HSRP: ${m.i} Grp ${m.g} ${x ? 'Auth failed for Hello pkt from ' + ad(b.ip) : `Hello  in  ${ad(b.ip)} ${b.state} pri ${b.prio} vIP ${ad(b.vip)}`}`, true); } } }

// ================================================================ assistants des objectifs : lecture seule, essais sur une copie
const D = (L, n) => L.D[n], quietly = hold;
function trial(L, f) { const M = { D: clone(L.D), R: {}, ev: [], t: L.t, off: L.off, segs: L.segs, swp: L.swp, st: clone(L.st), quiet: true, boot: false, c: Object.assign(mkC(), { fh: [] }), spec: L.spec }; for (const h of hosts(M)) delete h.job; core(M); M.c.fh = fhrp(M, true); core(M); return f(M); }
const to = a => /:/.test(a) ? p6(a) : ip2n(a), any = (L, n, a, o = {}) => /:/.test(a) ? flow6(L, n, p6(a), null, o) : flow4(L, n, ip2n(a), o);
const api = X.api = {
  D, ip2n, n2ip, p6, f6, leaseOf: (L, n) => D(L, n).lease,
  in4: (L, n, net) => { const l = D(L, n).lease, c = cidr(net); return !!l && netOf(l.ip, c.m) === c.ip; },
  gw: (L, n, ip) => { const l = D(L, n).lease; return !!l && l.gw[0] === ip2n(ip); }, dns: (L, n, ip) => { const l = D(L, n).lease; return !!l && l.dns.includes(ip2n(ip)); },
  // échange complet, aller et retour ; o = { pr, dp, v } ; saw : adresse source vue par la destination
  can: (L, n, a, o) => quietly(L, () => any(L, n, a, o).ok), why: (L, n, a, o) => quietly(L, () => { const r = any(L, n, a, o); return r.ok ? null : r.why + '@' + r.at; }), saw: (L, n, a, o) => quietly(L, () => { const r = any(L, n, a, o); return r.ok && r.saw ? n2ip(r.saw.s) : null; }), via: (L, n, a, o) => quietly(L, () => { const r = any(L, n, a, o); return r.ok ? r.via : []; }),
  ping: (L, n, a, o) => api.can(L, n, a, o), svc: (L, n) => quietly(L, () => svcOk(L, D(L, n))),
  // « et si… » : applique une panne à une copie, recalcule, puis évalue. down : équipement éteint ; cut : interface coupée
  what: (L, cut, f) => trial(L, M => { cut(M); compute(M); return f(M); }), down: (...n) => M => n.forEach(x => { M.D[x].off = true; }), cut: (...l) => M => l.forEach(x => { const [d, i] = x.split(':'); M.D[d].ifs[i].shut = true; }),
  // durée de la coupure en millisecondes, au pire cas, pour ce poste vers cette adresse (Infinity : jamais rétabli)
  loss: (L, n, a, cut) => trial(L, M => { const h = M.D[n], A = withReach(h, path(M, h, to(a))); if (!A.ok) return Infinity; cut(M); compute(M); return lossMs(M, h, A, path(M, h, to(a))); }),
  fh: (L, r, i, g, fam = 4, proto) => L.c.fh.find(m => m.d === r && m.i === i && m.g === g && m.fam === fam && (!proto || m.proto === proto)) || null, lead: (L, seg, fam = 4) => [...new Set(L.c.fh.filter(m => m.seg === seg && m.fam === fam && lead(m)).map(m => m.d))].join(), leads: (L, seg, fam = 4) => L.c.fh.filter(m => m.seg === seg && m.fam === fam && lead(m)).length,
  gw6: (L, n) => { const h = D(L, n), g = def6(h); if (!g) return null; const o = owner6(L, segOf(L, n, 'eth0'), g.ll, n); return { ll: f6(g.ll), d: o && o.d, virt: L.c.fh.some(m => m.fam === 6 && m.vip === g.ll) }; },
  fresh: (L, n) => trial(L, M => { const c = cliHost(M.D[n]); release4(M, c); const r = dora4(M, c); return r.ok ? M.D[n].lease : null; }),
  newcomer: (L, seg, k = 1) => trial(L, M => { let l = null; for (let j = 0; j < k; j++) { const n = 'essai' + j; M.D[n] = { kind: 'host', name: n, os: 'linux', dhcp: true, cid: true, mac: 'bc24.11ff.f' + (100 + j), ip: null, lease: null, v6: false }; M.segs = M.segs.map(s => s.id === seg ? Object.assign({}, s, { ends: s.ends.concat({ d: n, i: 'eth0' }) }) : s); if (!dora4(M, cliHost(M.D[n])).ok) return null; l = M.D[n].lease; } return l; }),
  addrs6: (L, n) => addrs6(L, D(L, n)), dhcp6: (L, n, p) => { const l = D(L, n).l6, c = pfx6(p); return !!l && !!l.ip && in6(l.ip, c.ip, c.l); }, dns6: (L, n, ip) => { const l = D(L, n).l6; return !!l && l.dns.includes(p6(ip)); }, slaac: (L, n, p) => { const c = pfx6(p); return addrs6(L, D(L, n)).some(a => a.how === 'slaac' && in6(a.ip, c.ip, c.l)); },
  up: (L, r, i) => ifUp(L, D(L, r), i), if4: (L, r, n) => ip4(D(L, r).ifs[n]), if6: (L, r, n) => glob6(L, D(L, r), n), gp: (L, r) => gpOf(D(L, r)), rt4: (L, r, v, ip) => look4(L, r, v, ip2n(ip)), rt6: (L, r, ip, v) => look6(L, r, p6(ip), v),
  pools: (L, r) => Object.values(D(L, r).dh.pools), excluded: (L, r, ip, v = '') => isEx(D(L, r), v, ip2n(ip)), conflicts: (L, r) => D(L, r).dh.conf.length, ntp: (L, r) => L.c.ntp[r] || { sync: false, st: 16, as: [] }, trk: (L, r, n) => !!L.c.trk[r + '|' + n],
  // la configuration de ces équipements est-elle celle du départ ? (hors mots-clés passés en exception)
  same: (L, r) => L.base && X.runCfg(L, D(L, r)) === L.base[r], statics: (L, r) => D(L, r).routes.length + D(L, r).routes6.length, acl: (L, r, n, p) => quietly(L, () => aclOk(L, D(L, r), n, p)),
  ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))), saved: (L, ...r) => r.every(n => D(L, n).saved), noDbg: (L, ...r) => r.every(n => !Object.values(D(L, n).dbg).some(Boolean)),
};

// ================================================================ sorties « show » : DHCPv4
const show = {};
const wrapId = h => { const g = h.match(/.{1,4}/g), o = []; for (let k = 0; k < g.length; k += 4) o.push(g.slice(k, k + 4).join('.') + (k + 4 < g.length ? '.' : '')); return o; };
const BH = 'IP address      Client-ID/              Lease expiration        Type       State      Interface\n                Hardware address/\n                User name';
function bindRows(L, l) { return l.slice().sort((a, b) => a.ip - b.ip).flatMap(b => { const w = wrapId(b.id); return [pad(n2ip(b.ip), 16) + pad(w[0], 24) + pad(b.exp == null ? 'Infinite' : ampm(L, b.exp), 24) + pad(b.type, 11) + pad('Active', 11) + longIf(b.ifn), ...w.slice(1).map(x => ' '.repeat(16) + x)]; }); }
show.binding = (L, d, a) => {
  if (a.ip != null) { const b = d.dh.bind.filter(x => x.ip === a.ip); return b.length ? [BH, ...bindRows(L, b)].join('\n') : ''; } const o = [], V = Object.keys(d.vrf).filter(v => d.dh.bind.some(b => b.v === v));
  if (a.v != null) return ['Bindings from VRF pool ' + a.v + ':', BH, ...bindRows(L, d.dh.bind.filter(b => b.v === a.v))].join('\n'); o.push('Bindings from all pools not associated with VRF:', BH, ...bindRows(L, d.dh.bind.filter(b => b.v === ''))); for (const v of V) o.push('', 'Bindings from VRF pool ' + v + ':', BH, ...bindRows(L, d.dh.bind.filter(b => b.v === v))); return o.join('\n');
};
show.pool = (L, d, a) => {
  if (a.n && !d.dh.pools[a.n]) return `% Pool ${a.n} not found.`;
  return Object.entries(d.dh.pools).filter(([n]) => !a.n || a.n === n).map(([n, p]) => {
    if (p.net == null && !p.host) return `\nPool ${n} :\n Utilization mark (high/low)    : 100 / 0\n Subnet size (first/next)       : 0 / 0 \n Total addresses                : 0\n Leased addresses               : 0\n Excluded addresses             : 0\n Pending event                  : none`;
    const lo = p.host ? p.host.ip : p.net + 1, hi = p.host ? p.host.ip : bcast(p.net, p.mask) - 1; let ex = 0, cur = null; const B = d.dh.bind.filter(b => b.v === p.vrf && b.ip >= lo && b.ip <= hi), T = new Set(B.map(b => b.ip)); for (let k = lo; k <= hi; k++) { const e = isEx(d, p.vrf, k); if (e) ex++; else if (cur == null && !T.has(k) && !d.dh.conf.some(c => c.ip === k && c.v === p.vrf)) cur = k; }
    return ['', `Pool ${n} :`, ` Utilization mark (high/low)    : ${p.mark || 100} / 0`, ' Subnet size (first/next)       : 0 / 0 ', ...(p.vrf ? [` VRF name                       : ${p.vrf}`] : []), ` Total addresses                : ${hi - lo + 1}`, ` Leased addresses               : ${B.length}`, ` Excluded addresses             : ${ex}`, ' Pending event                  : none', ' 1 subnet is currently in the pool :', ' Current index        IP address range                    Leased/Excluded/Total', ` ${pad(n2ip(cur == null ? 0 : cur), 21)}${pad(n2ip(lo), 17)}- ${pad(n2ip(hi), 18)}${pad(B.length, 5)} / ${pad(ex, 5)} / ${hi - lo + 1}`].join('\n');
  }).join('\n');
};
show.conflict = (L, d, a) => ['IP address        Detection method   Detection time          VRF', ...d.dh.conf.filter(c => a.v == null || c.v === a.v).sort((x, y) => x.ip - y.ip).map(c => pad(n2ip(c.ip), 18) + pad(c.how, 19) + pad(ampm(L, c.t), 24) + c.v)].join('\n');
show.excluded = (L, d) => ['Exclude Address list :', 'Start IP        End IP          Number of IP\'s  VRF             ', '================================================================', ...d.dh.ex.map(e => pad(n2ip(e.lo), 16) + pad(n2ip(e.hi), 16) + pad(e.hi - e.lo + 1, 16) + pad(e.v, 16))].join('\n');
const M4 = ['BOOTREQUEST', 'DHCPDISCOVER', 'DHCPREQUEST', 'DHCPDECLINE', 'DHCPRELEASE', 'DHCPINFORM', 'DHCPVENDOR'], R4 = ['BOOTREPLY', 'DHCPOFFER', 'DHCPACK', 'DHCPNAK'];
show.stats = (L, d) => {
  const s = d.dh.st, r = (k, v) => pad(k, 21) + v, B = d.dh.bind, t = (h, w, l) => ['', r('Message', h), ...l.map(m => r(m, s[w][m] || 0))]; return [r('Memory usage', 17342 + Object.keys(d.dh.pools).length * 1840 + B.length * 112), r('Address pools', Object.keys(d.dh.pools).length), r('Database agents', 0), r('Automatic bindings', B.filter(b => b.type !== 'Manual').length), r('Manual bindings', B.filter(b => b.type === 'Manual').length), r('Expired bindings', 0), r('Malformed messages', 0), r('Secure arp entries', 0), r('Renew messages', 0), r('Workspace timeouts', 0), r('Static routes', 0), r('Relay bindings', 0), r('Relay bindings active', '       0'), r('Relay bindings terminated', '   0'), r('Relay bindings selecting', '    0'),
    ...t('Received', 'rx', [...M4, ...R4]), ...t('Sent', 'tx', R4), ...t('Forwarded', 'fw', [...M4, ...R4])].join('\n');
};
show.import = (L, d) => Object.entries(d.dh.pools).filter(([, p]) => p.imp).flatMap(([n]) => { const l = Object.values(d.ifs).map(i => i.dhcp && i.lease).filter(Boolean)[0]; return ['Address Pool Name: ' + n, ...(l && l.dns.length ? ['Domain Name Server(s): ' + l.dns.map(n2ip).join(' ')] : []), ...(l && l.dom ? ['Domain Name: ' + l.dom] : [])]; }).join('\n');
show.trusted = (L, d) => d.dh.tall ? 'All interfaces are trusted source of relay agent information option' : ['List of trusted sources of relay agent information option:', ...Object.keys(d.ifs).filter(n => d.ifs[n].trust).sort(ifSort).map(n => ' ' + longIf(n))].join('\n');
show.lease = (L, d, a) => Object.keys(d.ifs).filter(n => d.ifs[n].dhcp && (!a.i || a.i === n)).map(n => {
  const l = d.ifs[n].lease, c = cliIf(d, n), h = c.cid.toUpperCase().replace(/^0[01]/, ''), hx = h.match(/.{1,32}/g); if (!l) return `Temp IP addr: 0.0.0.0  for peer on Interface: ${longIf(n)}\nTemp  sub net mask: 0.0.0.0\n   DHCP Lease server: 0.0.0.0, state: 3 Selecting\n   DHCP transaction id: ${xid(c)}\n   Lease: 0 secs,  Renewal: 0 secs,  Rebind: 0 secs\n   Next timer fires after: 00:00:03\n   Retry count: 2   Client-ID: ${c.txt}\n   Client-ID hex dump: ${hx.join('\n                       ')}\n   Hostname: ${d.host}`;
  return [`Temp IP addr: ${n2ip(l.ip)}  for peer on Interface: ${longIf(n)}`, `Temp  sub net mask: ${n2ip(l.mask)}`, `   DHCP Lease server: ${n2ip(l.sid)}, state: 5 Bound`, `   DHCP transaction id: ${xid(c)}`, ...(l.inf ? ['   Lease: Infinite'] : [`   Lease: ${l.sec} secs,  Renewal: ${l.sec / 2 | 0} secs,  Rebind: ${l.sec * 0.875 | 0} secs`]), ...(l.gw.length && !d.ifs[n].noReq.includes('router') ? [`Temp default-gateway addr: ${n2ip(l.gw[0])}`] : []), l.inf ? '   No timer running' : `   Next timer fires after: ${hms(l.sec / 2 - (L.t - l.t))}`, `   Retry count: 0   Client-ID: ${c.txt}`, `   Client-ID hex dump: ${hx.join('\n                       ')}`, `   Hostname: ${d.host}`].join('\n');
}).join('\n');

// ================================================================ sorties « show » : DHCPv6
const dur = s => s >= 86400 ? `${s / 86400 | 0}d${two((s % 86400) / 3600 | 0)}h` : hms(s);
show.duid = d => `This device's DHCPv6 unique identifier(DUID): ${duidOf(d)}`;
show.pool6 = (L, d, a) => Object.entries(d.d6.pools).filter(([n]) => !a.n || a.n === n).map(([n, p]) => { const B = d.d6.bind.filter(b => b.pool === n), w = p.imp ? impOf(d) : null; return [`DHCPv6 pool: ${n}`, ...(p.addr ? [`  Address allocation prefix: ${f6(p.addr.p)}/${p.addr.l} valid ${p.life[0]} preferred ${p.life[1]} (${B.filter(b => b.kind === 'na').length} in use, 0 conflicts)`] : []), ...(p.vrf ? [`  VRF ${p.vrf}`] : []), ...p.link.map(x => `  Link-address prefix: ${f6(x.p)}/${x.l}`), ...(p.pd ? [`  Prefix pool: ${p.pd}`, `               preferred lifetime ${p.pdLife[1]}, valid lifetime ${p.pdLife[0]}`] : []), ...p.dns.map(x => `  DNS server: ${f6(x)}`), ...(w ? w.dns.map(x => `  Imported DNS server: ${f6(x)}`) : []), ...(p.dom ? [`  Domain name: ${p.dom}`] : []), `  Active clients: ${new Set(B.map(b => b.duid)).size}`].join('\n'); }).join('\n');
const exp6 = (L, b, i) => `${i}preferred lifetime ${b.life[1]}, valid lifetime ${b.life[0]}\n${i}expires at ${ampm(L, b.exp)} (${Math.round(b.exp - L.t)} seconds)`;
show.bind6 = (L, d, a) => d.d6.bind.filter(b => (b.vrf || '') === ((a && a.v) || '')).map(b => [`Client: ${f6(b.ll)} `, `  DUID: ${b.duid}`, '  Username : unassigned', `  VRF : ${b.vrf || 'default'}`, ...(b.rel ? ['  Interface : relayed'] : b.kind === 'pd' ? [`  Interface : ${longIf(b.ifn)}`] : []), `  IA ${b.kind === 'pd' ? 'PD' : 'NA'}: IA ID 0x${b.iaid}, T1 ${b.life[1] / 2}, T2 ${b.life[1] * 0.8}`, b.kind === 'pd' ? `    Prefix: ${f6(b.pfx)}/${b.l}` : `    Address: ${f6(b.ip)}`, exp6(L, b, '            ')].join('\n')).join('\n');
show.if6 = (L, d, a) => Object.keys(d.ifs).sort(ifSort).filter(n => !a.i || a.i === n).map(n => {
  const i = d.ifs[n]; if (i.s6) return [`${longIf(n)} is in server mode`, `  Using pool: ${i.s6.pool || '(automatic)'}`, `  Preference value: ${i.s6.pref || 0}`, `  Hint from client: ${i.s6.hint ? 'accepted' : 'ignored'}`, `  Rapid-Commit: ${i.s6.rapid ? 'enabled' : 'disabled'}`].join('\n'); if (i.r6.length) return [`${longIf(n)} is in relay mode`, '  Relay destinations:', ...i.r6.map(h => '    ' + f6(h.ip))].join('\n'); if (!i.pd && !i.c6) return null;
  const o = [`${longIf(n)} is in client mode`], K = [i.pd && ['Prefix State', i.lpd, 'Renew'], i.c6 && ['Address State', i.l6, 'Renew for address']].filter(Boolean), l = i.lpd || i.l6; for (const [t, z, r] of K) { o.push(`  ${t} is ${z ? 'OPEN' : 'SOLICIT'}`); if (z) o.push(`  ${r} will be sent in ${dur(z.life[1] / 2 - (L.t - z.t))}`); }
  if (l) { o.push('  List of known servers:', `    Reachable via address: ${f6(l.sll)}`, `    DUID: ${l.sd}`, '    Preference: 0', '    Configuration parameters:'); const q = (z, k) => { const c = cl6I(d, n); o.push(`      IA ${k}: IA ID 0x${c.iaid}, T1 ${z.life[1] / 2}, T2 ${z.life[1] * 0.8}`, k === 'PD' ? `        Prefix: ${f6(z.p)}/${z.l}` : `        Address: ${f6(z.ip)}/128`, exp6(L, { life: z.life, exp: z.t + z.life[0] }, '                ')); }; if (i.lpd) q(i.lpd, 'PD'); if (i.l6) q(i.l6, 'NA'); l.dns.forEach(x => o.push(`      DNS server: ${f6(x)}`)); if (l.dom) o.push(`      Domain name: ${l.dom}`); o.push('      Information refresh time: 0'); }
  if (i.pd) o.push(`  Prefix name: ${i.pd}`, '  Prefix Rapid-Commit: disabled'); if (i.c6) o.push('  Address Rapid-Commit: disabled'); return o.join('\n');
}).filter(Boolean).join('\n');
show.stat6 = (L, d) => { const s = d.d6.st, n = w => Object.values(s[w]).reduce((a, b) => a + b, 0), t = (h, w) => n(w) ? ['', pad('Messages', 33) + h, ...Object.entries(s[w]).map(([k, v]) => pad(k, 33) + v)] : []; return [pad('Messages received', 33) + n('rx'), pad('Messages sent', 33) + n('tx'), pad('Messages discarded', 33) + (s.drop || 0), pad('Messages could not be sent', 33) + 0, ...t('Received', 'rx'), ...t('Sent', 'tx')].join('\n'); };
show.gp = (L, d) => Object.entries(gpOf(d)).map(([n, g]) => [`IPv6 Prefix ${n}, acquired via DHCP PD`, `  ${f6(g.p)}/${g.l} Valid lifetime ${Math.round(g.life[0] - (L.t - g.t))}, preferred lifetime ${Math.round(g.life[1] - (L.t - g.t))}`, ...Object.keys(d.ifs).sort(ifSort).filter(k => d.ifs[k].a6.some(a => a.gp === n)).map(k => `   ${longIf(k)} (Address command)`)].join('\n')).join('\n');
show.loc6 = (L, d, a) => [pad('Pool', 24) + pad('Prefix', 40) + 'Free  In use', ...Object.entries(d.d6.loc).filter(([n]) => !a.n || a.n === n).map(([n, o]) => { const u = d.d6.bind.filter(b => b.pfx && in6(b.pfx, o.p, o.l)).length; return pad(n, 24) + pad(`${f6(o.p)}/${o.l}`, 38) + lpad(2 ** Math.min(24, o.al - o.l) - u, 6) + lpad(u, 8); })].join('\n');

// ================================================================ sorties « show » : interfaces et routes
const stat = (L, d, n) => d.ifs[n].shut || (n.includes('.') && d.ifs[parent(n)].shut) ? ['administratively down', 'down'] : ifUp(L, d, n) ? ['up', 'up'] : ['down', 'down'];
const ifl = d => Object.keys(d.ifs).sort(ifSort), short = n => longIf(n).length > 22 ? n : longIf(n);
show.brief = (L, d) => ['Interface              IP-Address      OK? Method Status                Protocol', ...ifl(d).map(n => { const i = d.ifs[n], a = ip4(i), s = stat(L, d, n); return pad(short(n), 23) + pad(a ? n2ip(a.ip) : 'unassigned', 16) + 'YES ' + pad(i.dhcp ? 'DHCP' : i.ip != null ? 'NVRAM' : 'unset', 7) + pad(s[0], 22) + s[1]; })].join('\n');
show.ipInt = (L, d, a) => {
  if (!d.ifs[a.i]) return null; const i = d.ifs[a.i], s = stat(L, d, a.i), p = ip4(i), h = i.help.map(x => n2ip(x.ip) + (x.v != null ? x.v ? ` (VRF ${x.v})` : ' (global)' : '')), o = [`${longIf(a.i)} is ${s[0]}, line protocol is ${s[1]}`]; if (!p && !i.dhcp) return o.concat('  Internet protocol processing disabled').join('\n');
  o.push(p ? `  Internet address is ${n2ip(p.ip)}/${lenOf(p.m)}` : '  Internet address will be negotiated using DHCP', '  Broadcast address is 255.255.255.255', ...i.sec.map(x => `  Secondary address ${n2ip(x.ip)}/${lenOf(x.m)}`), `  Address determined by ${i.dhcp ? 'DHCP' : 'non-volatile memory'}`, '  MTU is 1500 bytes', h.length > 1 ? '  Helper addresses are ' + h.join('\n                       ') : h.length ? '  Helper address is ' + h[0] : '  Helper address is not set', '  Directed broadcast forwarding is disabled', '  Outgoing Common access list is not set ', `  Outgoing access list is ${i.agOut || 'not set'}`, '  Inbound Common access list is not set ', `  Inbound  access list is ${i.agIn || 'not set'}`, '  Proxy ARP is enabled'); if (i.vrf) o.push(`  VPN Routing/Forwarding "${i.vrf}"`); if (i.nat) o.push(`  Network address translation is enabled, interface in domain ${i.nat}`); return o.join('\n');
};
const C4 = ['Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP', '       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area ', '       * - candidate default, U - per-user static route', '       o - ODR, P - periodic downloaded static route, H - NHRP'];
const viaTxt = r => r.nh == null ? ` is directly connected, ${longIf(r.ifn)}` : ` [${r.ad}/0] via ${n2ip(r.nh)}${r.nv != null ? r.nv === '' ? ' (global)' : ` (${r.nv})` : ''}${r.si ? ', ' + longIf(r.ifn) : ''}`;
show.route = (L, d, a) => {
  if (a.v && !d.vrf[a.v]) return `% IP routing table ${a.v} does not exist`; const R = (L.c.rt[d.name] || {})[a.v || ''] || []; if (a.ip != null) { const r = look4(L, d.name, a.v || '', a.ip); if (!r) return '% Network not in table'; return [...(a.v ? ['Routing Table: ' + a.v] : []), `Routing entry for ${n2ip(r.p)}/${lenOf(r.m)}${r.m === 0 ? ', supernet' : ''}`, `  Known via "${r.code === 'S' ? 'static' : 'connected'}", distance ${r.ad}, metric 0${r.code === 'S' ? r.m === 0 ? ', candidate default path' : '' : ' (connected, via interface)'}`, '  Routing Descriptor Blocks:', `  * ${r.nh != null ? n2ip(r.nh) + (r.nv === '' ? ' (default)' : r.nv ? ` (${r.nv})` : '') + (r.si ? `, via ${longIf(r.ifn)}` : '') : 'directly connected, via ' + longIf(r.ifn)}`, '      Route metric is 0, traffic share count is 1'].join('\n'); }
  const df = R.find(r => r.m === 0), o = [...(a.v ? ['Routing Table: ' + a.v] : []), ...C4, '', df ? `Gateway of last resort is ${df.nh != null ? n2ip(df.nh) : '0.0.0.0'} to network 0.0.0.0` : 'Gateway of last resort is not set', '']; if (df) o.push(`S*    0.0.0.0/0${viaTxt(df)}`);
  const by = {}; for (const r of R) { if (r.m === 0) continue; const x = r.p >>> 24, c = Math.min(lenOf(r.m), x < 128 ? 8 : x < 192 ? 16 : 24), k = netOf(r.p, maskOf(c)) + '/' + c; (by[k] = by[k] || []).push(r); }
  for (const k of Object.keys(by).sort((x, y) => parseInt(x, 10) - parseInt(y, 10))) { const l = by[k].sort((x, y) => x.p - y.p || x.m - y.m), [n, c] = k.split('/'), M = new Set(l.map(r => r.m)), flat = l.length === 1 && lenOf(l[0].m) === +c; if (!flat) o.push(`      ${n2ip(+n)}/${M.size > 1 ? c : lenOf([...M][0])} is ${M.size > 1 ? 'variably subnetted' : 'subnetted'}, ${l.length} subnets${M.size > 1 ? `, ${M.size} masks` : ''}`); for (const r of l) o.push(`${pad(r.code, flat ? 6 : 9)}${n2ip(r.p)}/${lenOf(r.m)}${viaTxt(r)}`); } return o.join('\n');
};
show.route6 = (L, d, a = {}) => { if (a.v && !d.vrf[a.v]) return `% IPv6 routing table ${a.v} does not exist`; const R = ((L.c.rt6[d.name] || {})[a.v || ''] || []).slice().sort((x, y) => x.p < y.p ? -1 : x.p > y.p ? 1 : x.l - y.l), o = [`IPv6 Routing Table - ${a.v || 'default'} - ${R.length + (R.length ? 1 : 0)} entries`, 'Codes: C - Connected, L - Local, S - Static, U - Per-user Static route', '       B - BGP, R - RIP, H - NHRP, I1 - ISIS L1', '       I2 - ISIS L2, IA - ISIS interarea, IS - ISIS summary, D - EIGRP', '       EX - EIGRP external, ND - ND Default, NDp - ND Prefix, DCE - Destination', '       NDr - Redirect, O - OSPF Intra, OI - OSPF Inter, OE1 - OSPF ext 1']; for (const r of R) o.push(`${pad(r.code, 4)}${f6(r.p)}/${r.l} [${r.ad}/0]`, r.nh ? `     via ${f6(r.nh)}${r.nv != null ? '%' + (r.nv || 'default') : ''}${isLL(r.nh) || r.nv != null || isVasi(r.ifn) ? ', ' + longIf(r.ifn) : ''}` : `     via ${longIf(r.ifn)}, ${/^L/.test(r.code) ? 'receive' : 'directly connected'}`); if (R.length) o.push('L   FF00::/8 [0/0]', '     via Null0, receive'); return o.join('\n'); };
show.brief6 = (L, d) => ifl(d).map(n => { const i = d.ifs[n], s = stat(L, d, n), on = on6(i); return [pad(short(n), 23) + `[${s[0]}/${s[1]}]`, ...(on ? ['    ' + f6(linkL(d, n)), ...glob6(L, d, n).map(a => '    ' + f6(a.ip))] : ['    unassigned'])].join('\n'); }).join('\n');
const cap = s => s[0].toUpperCase() + s.slice(1);
show.ipInt6 = (L, d, a) => {
  const n = a.i, i = d.ifs[n]; if (!i) return null; if (!on6(i)) return ''; const s = stat(L, d, n), G6 = glob6(L, d, n), V = L.c.fh.filter(m => m.fam === 6 && m.d === d.name && m.i === n && m.vip), ra = d.uni6 && !i.raSup && s[0] === 'up', o = [`${longIf(n)} is ${s[0]}, line protocol is ${s[1]}`, `  IPv6 is enabled, link-local address is ${f6(linkL(d, n))} `, ...(V.some(lead) ? ['  Virtual link-local address(es):', ...V.filter(lead).map(m => '    ' + f6(m.vip))] : ['  No Virtual link-local address(es):']), ...(i.vrf ? [`  VPN Routing/Forwarding "${i.vrf}"`] : []), ...(i.auto6 ? ['  Stateless address autoconfig enabled'] : []), ...(G6.length ? ['  Global unicast address(es):', ...G6.map(x => `    ${f6(x.ip)}, subnet is ${f6(net6(x.ip, x.l))}/${x.l} `)] : ['  No global unicast address is configured']), '  Joined group address(es):', '    FF02::1', ...(d.uni6 ? ['    FF02::2'] : []), ...(V.some(m => m.proto === 'vrrp') ? ['    FF02::12'] : []), ...(V.some(m => m.proto === 'hsrp') ? ['    FF02::66'] : []), ...(i.s6 || i.r6.length ? ['    FF02::1:2'] : []), '    ' + f6('ff0200000000000000000001ff' + linkL(d, n).slice(26)), '  MTU is 1500 bytes', '  ND DAD is enabled, number of DAD attempts: 1', `  ND reachable time is ${i.reach || 30000} milliseconds (using ${i.reach || 30000})`];
  if (ra) o.push(`  ND advertised reachable time is ${i.reach} (${i.reach ? 'milliseconds' : 'unspecified'})`.replace(/(\d+) \(milliseconds\)/, '$1 milliseconds'), '  ND advertised retransmit interval is 0 (unspecified)', `  ND router advertisements are sent every ${i.raInt} seconds`, `  ND router advertisements live for ${i.raLife} seconds`, `  ND advertised default router preference is ${cap(i.rp)}`, `  Hosts use ${i.M ? 'DHCP to obtain routable addresses' : 'stateless autoconfig for addresses'}.`, ...(i.O ? ['  Hosts use DHCP to obtain other configuration.'] : [])); else if (i.raSup) o.push('  ND RAs are suppressed (all)'); return o.join('\n');
};
// routeurs entendus en écoutant les annonces des autres
show.routers6 = (L, d, a = {}) => ifl(d).filter(n => (!a.i || a.i === n) && ifUp(L, d, n) && on6(d.ifs[n]) && !virt(n)).flatMap(n => rasOn(L, d.name, n).map(r => [`Router ${f6(r.ll)} on ${longIf(n)}, last update ${hash(r.d + Math.floor(L.t / 60)) % 3} min`, `  Hops 64, Lifetime ${r.life} sec, AddrFlag=${+r.M}, OtherFlag=${+r.O}, MTU=1500`, `  HomeAgentFlag=0, Preference=${cap(r.pref)}`, `  Reachable time ${r.reach || '0 (unspecified)'}${r.reach ? ' msec' : ''}, Retransmit time 0 (unspecified)`, ...r.pfx.flatMap(p => [`  Prefix ${f6(p.p)}/${p.l} onlink${p.A ? ' autoconfig' : ''}`, '    Valid lifetime 2592000, preferred lifetime 604800'])].join('\n'))).join('\n');
show.arp = (L, d, a = {}) => ['Protocol  Address          Age (min)  Hardware Addr   Type   Interface', ...ifl(d).flatMap(n => { const i = d.ifs[n], p = ip4(i), g = segOf(L, d.name, n); if (!p || !ifUp(L, d, n) || virt(n) || i.vrf !== (a.v || '')) return []; const r = (ip, age, mac) => `Internet  ${pad(n2ip(ip), 17)}${lpad(age, 9)}  ${mac}  ARPA   ${longIf(n)}`, V = L.c.fh.filter(m => g && m.seg === g.id && m.fam === 4 && lead(m));
  return [r(p.ip, '-', macOf(d, n)), ...V.map(m => r(m.vip, m.d === d.name ? '-' : 1, m.mac)), ...(g ? g.ends.filter(e => e.d !== d.name).map(e => { const o = L.D[e.d], x = isDev(o) ? ip4(o.ifs[e.i]) : hip(o); return x && !o.off && same(x.ip, p.ip, p.m) ? r(x.ip, 1 + hash(e.d) % 40, isDev(o) ? macOf(o, e.i) : o.mac) : null; }).filter(Boolean) : [])]; })].join('\n');
const aTxt = a => a === 'any' ? 'any' : a[1] === 0 ? 'host ' + n2ip(a[0]) : `${n2ip(a[0])} ${n2ip(a[1])}`;
const aceTxt = (e, sh) => e.rem != null ? 'remark ' + e.rem : e.std ? `${e.act} ${e.s === 'any' ? 'any' : e.s[1] === 0 ? n2ip(e.s[0]) : sh ? `${n2ip(e.s[0])}, wildcard bits ${n2ip(e.s[1])}` : aTxt(e.s)}` : [e.act, e.pr, aTxt(e.s), e.so && 'eq ' + portTxt(e.pr, e.so[1]), aTxt(e.d), e.do && 'eq ' + portTxt(e.pr, e.do[1])].filter(Boolean).join(' ');
const stdL = l => l.some(e => e.std) || l.std;
show.acl = (L, d, n) => Object.keys(d.acl).filter(k => !n || k === n).map(k => [`${d.acl[k].some(e => e.std) ? 'Standard' : 'Extended'} IP access list ${k}`, ...d.acl[k].filter(e => e.rem == null).map(e => `    ${e.seq} ${aceTxt(e, true)}${e.hits ? ` (${e.hits} match${e.hits > 1 ? 'es' : ''})` : ''}`)].join('\n')).join('\n');
show.rm = (L, d, n) => Object.entries(d.rm).filter(([k]) => !n || k === n).map(([k, l]) => l.map(e => [`route-map ${k}, ${e.act}, sequence ${e.seq}`, '  Match clauses:', ...(e.acl.length ? ['    ip address (access-lists): ' + e.acl.join(' ') + ' '] : []), ...(e.ifn.length ? ['    interface ' + e.ifn.map(longIf).join(' ') + ' '] : []), '  Set clauses:', '  Policy routing matches: 0 packets, 0 bytes'].join('\n')).join('\n')).join('\n');
show.helper = (L, d) => { const R = ifl(d).flatMap(n => d.ifs[n].help.map(h => [longIf(n).length > 20 ? n : longIf(n), n2ip(h.ip), h.v != null ? h.v || 'global' : d.ifs[n].vrf || '0'])), w = Math.max(4, ...R.map(r => r[2].length + 2)); return ['Interface            Helper-Address  ' + pad('VPN', w) + 'VRG Name     VRG State', ...R.map(r => pad(r[0], 21) + pad(r[1], 16) + pad(r[2], w) + 'None         Unknown')].join('\n'); };
show.nei6 = (L, d) => ['IPv6 Address                              Age Link-layer Addr State Interface', ...ifl(d).flatMap(n => { const g = segOf(L, d.name, n); if (!g || !on6(d.ifs[n]) || !ifUp(L, d, n)) return []; return g.ends.filter(e => e.d !== d.name).flatMap(e => { const o = L.D[e.d], w = isDev(o) ? on6(o.ifs[e.i]) ? [linkL(o, e.i), ...glob6(L, o, e.i).map(a => a.ip)] : [] : o.v6 ? [llOf(o.mac), ...addrs6(L, o).map(a => a.ip)] : []; return w.map(ip => pad(f6(ip), 42) + lpad(hash(e.d + ip) % 4, 3) + ' ' + pad(isDev(o) ? macOf(o, e.i) : o.mac, 16) + 'STALE ' + (longIf(n).length > 20 ? n : longIf(n))); }); })].join('\n');
show.ifs = (L, d, a) => { const i = d.ifs[a.i]; if (!i) return null; const s = stat(L, d, a.i), p = ip4(i); return [`${longIf(a.i)} is ${s[0]}, line protocol is ${s[1]} `, isVasi(a.i) ? '  Hardware is VASI' : `  Hardware is ${a.i.startsWith('Lo') ? 'Loopback' : `${d.model}, address is ${macOf(d, a.i)} (bia ${macOf(d, a.i)})`}`, ...(i.desc ? ['  Description: ' + i.desc] : []), ...(p ? [`  Internet address is ${n2ip(p.ip)}/${lenOf(p.m)}`] : i.dhcp ? ['  Internet address will be negotiated using DHCP'] : []), '  MTU 1500 bytes, BW 1000000 Kbit/sec, DLY 10 usec, ', `  Encapsulation ${i.vlan != null ? `802.1Q Virtual LAN, Vlan ID  ${i.vlan}.` : 'ARPA, loopback not set'}`].join('\n'); };
show.ifStat = (L, d) => ['Port         Name               Status       Vlan       Duplex  Speed Type', ...ifl(d).map(n => pad(n, 13) + pad(d.ifs[n].desc.slice(0, 18), 19) + pad(d.ifs[n].shut ? 'disabled' : ifUp(L, d, n) ? 'connected' : 'notconnect', 13) + pad(d.ifs[n].desc ? 'trunk' : '1', 11) + 'a-full a-1000 10/100/1000BaseTX')].join('\n');
function raDebug(L, d) { for (const n of ifl(d)) { const i = d.ifs[n]; if (!d.uni6 || !on6(i) || i.raSup || virt(n) || !ifUp(L, d, n) || !segOf(L, d.name, n)) continue; const V = L.c.fh.filter(m => m.fam === 6 && m.d === d.name && m.i === n && m.vip), S = V.length ? V.filter(lead).map(m => m.vip) : [linkL(d, n)]; for (const s of S) { const x = [`ICMPv6-ND: Request to send RA for ${f6(s)}`, `ICMPv6-ND: Setup RA from ${f6(s)} to FF02::1 on ${longIf(n)}`]; if (i.M || i.O) x.push('ICMPv6-ND: Setup RA common:' + [i.M && 'Managed address configuration', i.O && 'Other stateful configuration'].filter(Boolean).join(', ')); x.push('ICMPv6-ND:  MTU = 1500'); for (const a of glob6(L, d, n)) { if (a.l === 128) continue; const p = net6(a.ip, a.l); x.push(`ICMPv6-ND:     prefix = ${f6(p)}/${a.l} onlink${a.l === 64 && !i.noA.includes(p + '/' + a.l) ? ' autoconfig' : ''}`, 'ICMPv6-ND:           2592000/604800 (valid/preferred)'); } dbg(L, d, 'nd', ...x); } } }
show.vrf = (L, d) => ['  Name                             Default RD            Protocols   Interfaces', ...Object.keys(d.vrf).map(v => { const l = ifl(d).filter(n => d.ifs[n].vrf === v), h = `  ${pad(v, 33)}${pad(d.vrf[v].rd || '<not set>', 22)}${pad([d.vrf[v].a4 && 'ipv4', d.vrf[v].a6 && 'ipv6'].filter(Boolean).join(','), 12)}`; return l.length ? l.map((n, k) => (k ? ' '.repeat(h.length) : h) + n).join('\n') : h.trimEnd(); })].join('\n');
show.log = d => ['Syslog logging: enabled (0 messages dropped, 0 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', '    Console logging: level debugging, ' + d.log.length + ' messages logged, xml disabled,', '                     filtering disabled', '    Buffer logging:  level debugging, ' + d.log.length + ' messages logged, xml disabled,', '                    filtering disabled', '', 'Log Buffer (4096 bytes):', '', ...d.log].join('\n');
show.debug = d => { const o = []; if (d.dbg.cli) o.push('DHCP client activity debugging is on' + (d.dbg.cli === 'detail' ? ' (detailed)' : '')); if (d.dbg.pk) o.push('DHCP server packet debugging is on.'); if (d.dbg.evt) o.push('DHCP server event debugging is on.'); if (d.dbg.nd) o.push('  ICMP Neighbor Discovery events debugging is on'); if (d.dbg.v6 || d.dbg.v6d) o.push('IPv6 DHCP debugging is on' + (d.dbg.v6d ? ' (detailed)' : '')); if (d.dbg.hs) o.push('HSRP:', '  HSRP Packets debugging is on'); if (d.dbg.nat) o.push('Generic IP:', '  IP NAT debugging is on'); return o.join('\n'); };

// ================================================================ sorties « show » : NAT
const ep = (ip, po) => ip == null ? '---' : n2ip(ip) + (po != null ? ':' + po : '');
function natRows(d, v) {
  const ok = r => v == null || r.v === v, rows = [...d.nat.st.filter(ok).map(r => ({ pr: r.pr || '---', a: ep(natIp(d, r), r.pr ? r.igp : null), b: ep(r.il, r.pr ? r.ilp : null), c: '---', e: '---', v: r.v })), ...d.nat.out.filter(ok).map(r => ({ pr: '---', a: '---', b: '---', c: ep(r.ol), e: ep(r.og), v: r.v }))];
  for (const t of d.nat.tr.filter(ok)) rows.push({ pr: t.pr || '---', a: ep(t.ig, t.igp), b: ep(t.il, t.ilp), c: t.pr ? ep(t.ol, t.olp) : '---', e: t.pr ? ep(t.og, t.ogp) : '---', t, v: t.v }); return rows;
}
show.natTr = (L, d, a = {}) => {
  if (a.v && !d.vrf[a.v]) return `% VRF ${a.v} does not exist`; const R = natRows(d, a.v); if (a.total) return 'Total number of translations: ' + R.length; if (!R.length) return 'Total number of translations: 0'; const o = ['Pro  Inside global         Inside local          Outside local         Outside global'];
  for (const r of R) { o.push(`${pad(r.pr, 5)}${pad(r.a, 22)}${pad(r.b, 22)}${pad(r.c, 22)}${r.e}`); if (a.verb) { const f = t => { const m = new Date(localMs(L, t)); return `${two(m.getUTCMonth() + 1)}/${two(m.getUTCDate())}/${two(m.getUTCFullYear() % 100)} ${hour(m)}`; }; o.push(r.t ? `  create: ${f(r.t.t0)}, use: ${f(r.t.t)}, timeout: ${hms(natTmo(d, r.t))}` : '  create: static, timeout: 00:00:00', `  Flags: ${r.t ? 'unknown' : 'static'}`, ...(r.v ? [`  VRF: ${r.v}`] : [])); } } return o.concat('Total number of translations: ' + R.length).join('\n');
};
show.natStat = (L, d) => {
  const n = d.nat, st = n.st.length + n.out.length, ext = n.tr.filter(t => t.pr).length + n.st.filter(r => r.pr).length, side = k => ifl(d).filter(i => d.ifs[i].nat === k).map(i => '  ' + longIf(i)), o = [`Total active translations: ${st + n.tr.length} (${st} static, ${n.tr.length} dynamic; ${ext} extended)`, 'Outside interfaces:', ...side('outside'), 'Inside interfaces: ', ...side('inside'), `Hits: ${n.hits}  Misses: ${n.miss}`, `Expired translations: ${n.exp}`, 'Dynamic mappings:']; if (n.dyn.length) o.push('-- Inside Source');
  for (const r of n.dyn) { o.push(`[Id: ${r.id}] ${r.acl ? 'access-list ' + r.acl : 'route-map ' + r.rm} ${r.pool ? 'pool ' + r.pool : 'interface ' + longIf(r.ifn)}${r.v ? ' vrf ' + r.v : ''} refcount ${n.tr.filter(t => t.rid === r.id && t.pr).length}`); const p = n.pool[r.pool]; if (p) { const u = new Set(n.tr.filter(t => t.pool === p.name).map(t => t.ig)).size; o.push(` pool ${p.name}: id ${p.id}, netmask ${n2ip(p.m)}`, `\tstart ${n2ip(p.a)} end ${n2ip(p.b)}`, `\ttype generic, total addresses ${poolSize(p)}, allocated ${u} (${Math.floor(100 * u / poolSize(p))}%), misses ${p.miss || 0}`); } }
  return o.concat('nat-limit statistics:', ' max entry: max allowed 0, used 0, missed 0', `In-to-out drops: ${n.drop}  Out-to-in drops: 0`, 'Pool stats drop: 0  Mapping stats drop: 0', 'Port block alloc fail: 0', 'IP alias add fail: 0', 'Limit entry add fail: 0').join('\n');
};

// ================================================================ sorties « show » : HSRP, VRRP, objets suivis, sondes
const tm = ms => ms % 1000 ? ms + ' msec' : ms / 1000 + ' sec', left = (L, m, ms) => (0.1 + (hash(m.k + Math.floor(L.t)) % 1000) / 1000 * Math.max(0, ms / 1000 - 0.15)).toFixed(3), fhSort = (a, b) => ifSort(a.i, b.i) || a.g - b.g || a.fam - b.fam;
const trkLines = (L, d, g) => g.trk.map(t => `Track object ${t.o}${d.trk[t.o] ? ' state ' + (tUp(L, d, t.o) ? 'Up' : 'Down') : ' (unknown)'}${t.shut ? ' shutdown' : ' decrement ' + t.dec}`);
function hsrpBlock(L, d, m) {
  const g = m.cfg, me = m.state === 'Active', a = m.act, s = m.sby, o = [`${longIf(m.i)} - Group ${m.g}${m.ver === 2 ? ' (version 2)' : ''}`, `  State is ${m.up ? m.state : 'Init' + (m.dead ? ' (interface down)' : m.vip == null ? ' (virtual IP not configured)' : m.ip == null ? ' (no IP address)' : ' (tracking shutdown)')}`, `    ${m.n} state change${m.n > 1 ? 's' : ''}, last state change ${hms(L.t - m.since)}`];
  trkLines(L, d, g).forEach(x => o.push('    ' + x)); if (m.fam === 6) { o.push(`  Link-Local Virtual IPv6 address is ${ad(m.vip)}${g.auto ? ' (conf auto EUI64)' : ''}`); g.g6.forEach(x => o.push(`    Virtual IPv6 address ${f6(x.ip)}/${x.l}`)); } else { o.push(`  Virtual IP address is ${ad(m.vip)}`); g.sec.forEach(x => o.push(`    Secondary virtual IP address ${n2ip(x)}`)); }
  o.push(`  Active virtual MAC address is ${a ? a.mac : 'unknown'} (MAC ${me ? '' : 'Not '}In Use)`, `    Local virtual MAC address is ${m.mac} (v${m.ver}${m.fam === 6 ? ' IPv6' : ''} default)`, `  Hello time ${tm(g.hello)}, hold time ${tm(g.hold)}`); if (m.up && m.state !== 'Listen') o.push(`    Next hello sent in ${left(L, m, g.hello)} secs`); if (g.auth) o.push(`  Authentication ${g.auth.t === 'md5' ? 'MD5, key-string' : `text, string "${g.auth.k}"`}`);
  o.push(`  Preemption ${g.pre ? 'enabled' + (g.dly ? `, delay min ${g.dly} secs` : '') : 'disabled'}`, `  Active router is ${me ? 'local' : a ? `${ad(a.ip)}, priority ${a.prio} (expires in ${left(L, a, g.hold)} sec)` : 'unknown'}`, ...(a && !me && m.fam === 6 ? [`    MAC address is ${macOf(L.D[a.d], a.i)}`] : []), `  Standby router is ${m.state === 'Standby' ? 'local' : s ? `${ad(s.ip)}, priority ${s.prio} (expires in ${left(L, s, g.hold)} sec)` : 'unknown'}`, `  Priority ${m.prio} (${g.prio === 100 ? 'default 100' : 'configured ' + g.prio})`, `  Group name is "${g.name || `hsrp-${m.i}-${m.g}`}" (${g.name ? 'cfgd' : 'default'})`, `  FLAGS: ${me ? 1 : 0}/1`); return o.join('\n');
}
show.standby = (L, d, a = {}) => {
  const M = L.c.fh.filter(m => m.d === d.name && m.proto === 'hsrp' && (!a.i || m.i === a.i) && (a.g == null || m.g === a.g)).sort(fhSort); if (!M.length) return ''; if (!a.brief) return M.map(m => hsrpBlock(L, d, m)).join('\n');
  const o = ['                     P indicates configured to preempt.', '                     |', 'Interface   Grp  Pri P State   Active          Standby         Virtual IP']; for (const m of M) { const c = [m.state === 'Active' ? 'local' : m.act ? ad(m.act.ip) : 'unknown', m.state === 'Standby' ? 'local' : m.sby ? ad(m.sby.ip) : 'unknown', ad(m.vip)]; let l = `${pad(m.i, 12)}${pad(m.g, 5)}${pad(m.prio, 4)}${m.cfg.pre ? 'P' : ' '} ${pad(m.state, 8)}`; c.forEach((x, k) => { const at = 31 + 16 * k; if (l.length > at) { o.push(l); l = ' '.repeat(at); } l = pad(l, at) + x; }); o.push(l); } return o.join('\n');
};
show.vrrp = (L, d, a = {}) => {
  const M = L.c.fh.filter(m => m.d === d.name && m.proto === 'vrrp' && (!a.i || m.i === a.i)).sort(fhSort), dn = m => Math.round(holdOf(Object.assign({}, m, { cfg: { adv: (m.act || m).cfg.adv } })));
  if (a.brief) return ['  Interface          Grp  A-F Pri  Time Own Pre State   Master addr/Group addr'].concat(M.map(m => `  ${pad(m.i, 18)}${lpad(m.g, 4)} IPv${m.fam} ${lpad(m.prio, 3)}${lpad(m.state === 'Master' ? 0 : dn(m), 6)}  ${m.own ? 'Y' : 'N'}   ${m.cfg.pre ? 'Y' : 'N'}  ${pad(m.up ? m.state.toUpperCase() : 'INIT', 8)}${m.state === 'Master' ? ad(m.ip) + '(local)' : m.act ? ad(m.act.ip) : 'AF-UNDEFINED'} ${m.vip != null ? ad(m.vip) : 'no address'}`)).join('\n');
  return M.map(m => { const g = m.cfg, me = m.state === 'Master', x = m.act, adv = (x || m).cfg.adv, D = L.t - m.since, o = [`${longIf(m.i)} - Group ${m.g} - Address-Family IPv${m.fam}`, `  State is ${m.up ? m.state.toUpperCase() : 'INIT (' + (m.vip == null ? 'No Primary virtual IP address configured' : g.off ? 'Shutdown' : 'Interface down') + ')'}`, `  State duration ${D >= 60 ? Math.floor(D / 60) + ' mins ' : ''}${(D % 60).toFixed(3)} secs`, `  Virtual IP address is ${m.vip != null ? ad(m.vip) : 'no address'}`]; if (m.fam === 6 && g.g6.length) o.push('  Virtual secondary IP addresses:', ...g.g6.map(y => `    ${f6(y.ip)}/${y.l}`)); g.sec.forEach(y => o.push(`  Virtual secondary IP address is ${n2ip(y)}`));
    o.push(`  Virtual MAC address is ${m.mac.toUpperCase()}`, `  Advertisement interval is ${g.adv} msec`, `  Preemption ${g.pre ? 'enabled' + (g.dly ? `, delay min ${g.dly} secs` : '') : 'disabled'}`, `  Priority is ${m.prio}${m.own ? ' (owner mode)' : m.prio !== g.prio ? ` (Configured ${g.prio})` : ''}`, ...trkLines(L, d, g).map(y => '    ' + y.replace(/ Up| Down/, z => z.toUpperCase())), `  Master Router is ${me ? ad(m.ip) + ' (local)' : x ? ad(x.ip) : 'unknown'}, priority is ${me ? m.prio : x ? x.prio : 'unknown'}`, `  Master Advertisement interval is ${m.up ? adv + ' msec' + (me ? ` (expires in ${Math.floor(+left(L, m, adv) * 1000)} msec)` : ' (learned)') : 'unknown'}`, `  Master Down interval is ${me || !m.up ? 'unknown' : `${dn(m)} msec (expires in ${Math.round(dn(m) * 0.86)} msec)`}`, `  FLAGS: ${me ? 1 : 0}/1`); return o.join('\n'); }).join('\n\n');
};
function trkUsers(d, n) { const o = []; for (const [i, x] of Object.entries(d.ifs)) { for (const g of Object.values(x.hs)) if (g.trk.some(t => t.o === n)) o.push(`HSRP ${longIf(i)} ${g.g}`); for (const g of Object.values(x.vr)) if (g.trk.some(t => t.o === n)) o.push(`VRRPv3 ${longIf(i)} IPv${g.fam} group ${g.g}`); } if (d.routes.some(r => r.track === n)) o.push('Static IP Routing 0'); for (const [k, t] of Object.entries(d.trk)) if (t.k === 'list' && t.l.some(x => x.o === n)) o.push('Track List ' + k); return o; }
show.track = (L, d, a = {}) => {
  const T = Object.entries(d.trk).filter(([n]) => a.n == null || +n === a.n); if (a.brief) return ['Track Type        Instance                   Parameter        State Last Change'].concat(T.map(([n, t]) => { const s = L.st.trk[d.name + '|' + n]; return `${pad(n, 6)}${pad({ if: 'interface', route: 'ip route', sla: 'ip sla', list: 'list' }[t.k], 12)}${pad(t.k === 'if' ? longIf(t.ifn) : t.k === 'route' ? n2ip(t.p) + '/' + lenOf(t.m) : t.k === 'sla' ? t.n : '', 27)}${pad(t.k === 'if' ? trkName(t).split(' ').slice(2).join(' ') : t.k === 'route' ? 'reachability' : t.k === 'sla' ? t.what : 'boolean', 17)}${pad(s.u ? 'Up' : 'Down', 6)}${hms(L.t - s.since)}`; })).join('\n');
  return T.map(([n, t]) => { const s = L.st.trk[d.name + '|' + n] || { u: false, n: 1, since: L.t }, u = s.u ? 'Up' : 'Down', o = [`Track ${n}`]; if (t.k === 'if') o.push(`  Interface ${longIf(t.ifn)} ${trkName(t).split(' ').slice(2).join(' ')}`, t.what === 'line' ? `  Line protocol is ${u}` : `  ${t.what === 'ip' ? 'IP' : 'IPv6'} routing is ${u}`); else if (t.k === 'route') o.push(`  IP route ${n2ip(t.p)} ${n2ip(t.m)} reachability`, `  Reachability is ${s.u ? 'Up (static)' : 'Down (no ip route)'}`); else if (t.k === 'sla') o.push(`  IP SLA ${t.n} ${t.what}`, `  ${t.what === 'state' ? 'State' : 'Reachability'} is ${u}`); else o.push(`  List boolean ${t.op}`, `  Boolean ${t.op.toUpperCase()} is ${u}`);
    o.push(`    ${s.n} change${s.n > 1 ? 's' : ''}, last change ${hms(L.t - s.since)}`); if (t.k === 'list') t.l.forEach(x => o.push(`    object ${x.o}${x.not ? ' not' : ''} ${tUp(L, d, x.o) ? 'Up' : 'Down'}`)); if (t.dd || t.du) o.push(`  Delay ${[t.du && `up ${t.du} secs`, t.dd && `down ${t.dd} secs`].filter(Boolean).join(', ')}`); if (t.k === 'sla') o.push(`  Latest operation return code: ${s.u ? 'OK' : 'Timeout'}`); const us = trkUsers(d, +n); if (us.length) o.push('  Tracked by:', ...us.map(x => '    ' + x)); return o.join('\n'); }).join('\n');
};
show.sla = (L, d) => Object.entries(d.sla).map(([n, s]) => { const u = L.c.sla[d.name + '|' + n]; return ['IPSLAs Latest Operation Statistics', '', `IPSLA operation id: ${n}`, `        Latest RTT: ${u ? 2 + hash(d.name + n) % 5 + ' milliseconds' : 'NoConnection/Busy/Timeout'}`, `Latest operation start time: ${fmtClock(L).replace(/\.\d+/, '')}`, `Latest operation return code: ${u ? 'OK' : u === null ? 'Unknown' : 'Timeout'}`, `Number of successes: ${u ? Math.max(1, Math.floor(L.t / s.freq)) : 0}`, `Number of failures: ${u === false ? 1 + Math.floor(L.t % 300 / s.freq) : 0}`, `Operation time to live: ${s.run ? 'Forever' : '0'}`].join('\n'); }).join('\n\n');

// ================================================================ sorties « show » : NTP
const jit = (k, a, b) => a + (hash(k) % 1000) / 1000 * (b - a), wd = (s, n) => String(s).length >= n ? ' ' + s : lpad(s, n);
show.ntpStat = (L, d) => { const n = L.c.ntp[d.name]; if (!n) return '%NTP is not enabled.'; const k = d.name; return [n.sync ? `Clock is synchronized, stratum ${n.st}, reference is ${ad(n.p.a.a)}` : 'Clock is unsynchronized, stratum 16, no reference clock', 'nominal freq is 250.0000 Hz, actual freq is ' + jit(k, 249.996, 250.003).toFixed(4) + ' Hz, precision is 2**10', `ntp uptime is ${Math.floor(L.t * 100)} (1/100 of seconds), resolution is 4000`, `clock offset is ${n.sync ? jit(k + 'o', -0.9, 0.9).toFixed(4) : '0.0000'} msec, root delay is ${n.sync ? jit(k + 'd', 0.8, 3.9).toFixed(2) : '0.00'} msec`, `root dispersion is ${n.sync ? jit(k + 'r', 3, 18).toFixed(2) : '16.00'} msec, peer dispersion is ${n.sync ? jit(k + 'p', 0.9, 3.9).toFixed(2) : '0.00'} msec`, `loopfilter state is '${n.sync ? 'CTRL\' (Normal Controlled Loop)' : 'FSET\' (Drift set from file)'}, drift is ${jit(k + 'f', 0.000001, 0.00001).toFixed(9)} s/s`, `system poll interval is ${n.sync ? 64 : 8}, last update was ${n.sync ? 12 + Math.floor(L.t % 50) + ' sec ago.' : 'never.'}`].join('\n'); };
show.ntpAs = (L, d) => { const n = L.c.ntp[d.name]; if (!n) return '%NTP is not enabled.'; return ['  address         ref clock       st   when   poll reach  delay  offset   disp', ...n.as.flatMap(x => { const ok = !x.why || x.why === 'loop', k = d.name + ad(x.a.a), A = ad(x.a.a), r = `${pad(ok ? x.T.kind === 'host' ? '.GNSS.' : ad(x.a.a).slice(0, 15) : '.INIT.', 16)}${lpad(x.st, 2)}${lpad(ok ? 3 + hash(k + Math.floor(L.t / 9)) % 60 : '-', 7)}${lpad(64, 7)}${lpad(ok ? 377 : 0, 6)}${wd(ok ? jit(k, 0.6, 2.4).toFixed(3) : '0.000', 7)}${wd(ok ? jit(k + 'o', -0.9, 0.9).toFixed(3) : '0.000', 8)}${wd(ok ? jit(k + 'p', 0.9, 3.9).toFixed(3) : '15937.', 7)}`; return A.length > 15 ? [`${x.flag}~${A}`, ' '.repeat(18) + r] : [`${x.flag}~${pad(A, 16)}${r}`]; }), ' * sys.peer, # selected, + candidate, - outlyer, x falseticker, ~ configured'].join('\n'); };

// ================================================================ configuration affichée
const optV = o => o.t === 'ip' ? 'ip ' + o.v.map(n2ip).join(' ') : o.t === 'hex' ? 'hex ' + dotted(o.v) : `ascii "${o.v}"`, tmr = ms => ms % 1000 || ms < 1000 ? 'msec ' + ms : ms / 1000;
const trkCfg = t => `track ${t.o}${t.shut ? ' shutdown' : t.dec !== 10 ? ' decrement ' + t.dec : ''}`;
function runIf(d, n) {
  const i = d.ifs[n], o = ['interface ' + longIf(n)], a = x => o.push(' ' + x); if (i.desc) a('description ' + i.desc); if (d.kind === 'sw') { if (i.desc) a('switchport mode trunk'); if (i.shut) a('shutdown'); return o; } if (i.vlan != null) a('encapsulation dot1Q ' + i.vlan); if (i.vrf) a('vrf forwarding ' + i.vrf); if (i.trust) a('ip dhcp relay information trusted'); if (i.cidIf) a('ip dhcp client client-id ' + longIf(i.cidIf)); i.noReq.forEach(r => a('no ip dhcp client request ' + r));
  a(i.dhcp ? 'ip address dhcp' : i.ip != null ? `ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : 'no ip address'); i.sec.forEach(x => a(`ip address ${n2ip(x.ip)} ${n2ip(x.m)} secondary`)); i.help.forEach(h => a(`ip helper-address ${h.v != null ? h.v ? `vrf ${h.v} ` : 'global ' : ''}${n2ip(h.ip)}`)); if (i.nat) a('ip nat ' + i.nat); if (i.agIn) a(`ip access-group ${i.agIn} in`); if (i.agOut) a(`ip access-group ${i.agOut} out`);
  if (i.hsv === 2) a('standby version 2'); for (const g of Object.values(i.hs)) { const p = `standby ${g.g} `; if (g.fam === 6) { if (g.auto) a(p + 'ipv6 autoconfig'); else if (g.ip != null) a(p + 'ipv6 ' + f6(g.ip)); g.g6.forEach(x => a(p + `ipv6 ${f6(x.ip)}/${x.l}`)); } else if (g.ip != null) a(p + 'ip ' + n2ip(g.ip)); g.sec.forEach(x => a(p + `ip ${n2ip(x)} secondary`)); if (g.hello !== 3000 || g.hold !== 10000) a(p + `timers ${tmr(g.hello)} ${tmr(g.hold)}`); if (g.prio !== 100) a(p + 'priority ' + g.prio); if (g.pre) a(p + 'preempt' + (g.dly ? ' delay minimum ' + g.dly : '')); if (g.auth) a(p + 'authentication ' + (g.auth.t === 'md5' ? 'md5 key-string ' : '') + g.auth.k); if (g.name) a(p + 'name ' + g.name); g.trk.forEach(t => a(p + trkCfg(t))); }
  if (i.shut) a('shutdown'); if (!virt(n) && !n.includes('.')) a('negotiation auto');
  if (i.ll) a(`ipv6 address ${f6(i.ll)} link-local`); i.a6.forEach(x => a(`ipv6 address ${x.gp ? x.gp + ' ' : ''}${f6(x.ip)}/${x.l}`)); if (i.c6) a('ipv6 address dhcp'); if (i.auto6) a('ipv6 address autoconfig' + (i.autoDef ? ' default' : '')); if (i.v6) a('ipv6 enable'); if (i.reach) a('ipv6 nd reachable-time ' + i.reach); i.noA.forEach(p => { const [x, l] = p.split('/'); a(`ipv6 nd prefix ${f6(x)}/${l} 2592000 604800 no-autoconfig`); }); if (i.M) a('ipv6 nd managed-config-flag'); if (i.O) a('ipv6 nd other-config-flag'); if (i.rp !== 'medium') a('ipv6 nd router-preference ' + cap(i.rp)); if (i.raLife !== 1800) a('ipv6 nd ra lifetime ' + i.raLife); if (i.raInt !== 200) a('ipv6 nd ra interval ' + i.raInt); if (i.raSup) a('ipv6 nd ra suppress all');
  if (i.pd) a('ipv6 dhcp client pd ' + i.pd); if (i.s6) a(`ipv6 dhcp server${i.s6.pool ? ' ' + i.s6.pool : ''}${i.s6.rapid ? ' rapid-commit' : ''}${i.s6.pref ? ' preference ' + i.s6.pref : ''}${i.s6.hint ? ' allow-hint' : ''}`); i.r6.forEach(h => a(`ipv6 dhcp relay destination ${h.v != null ? h.v ? `vrf ${h.v} ` : 'global ' : ''}${f6(h.ip)}`));
  for (const g of Object.values(i.vr)) { a(`vrrp ${g.g} address-family ipv${g.fam}`); const b = x => a(' ' + x); if (g.desc) b('description ' + g.desc); if (g.adv !== 1000) b('timers advertise ' + g.adv); if (g.prio !== 100) b('priority ' + g.prio); if (!g.pre) b('no preempt'); else if (g.dly) b('preempt delay minimum ' + g.dly); if (g.match === false) b('no match-address'); g.trk.forEach(t => b(`track ${t.o} ${t.shut ? 'shutdown' : 'decrement ' + t.dec}`)); if (g.ip != null) b(`address ${ad(g.ip)} primary`); g.sec.forEach(x => b(`address ${n2ip(x)} secondary`)); g.g6.forEach(x => b(`address ${f6(x.ip)}/${x.l}`)); if (g.off) b('shutdown'); b('exit-vrrp'); } return o;
}
function runPool(n, p) {
  const o = ['ip dhcp pool ' + n], a = x => o.push(' ' + x); if (p.vrf) a('vrf ' + p.vrf); if (p.imp) a('import all'); if (p.net != null) a(`network ${n2ip(p.net)} ${n2ip(p.mask)}`); if (p.host) a(`host ${n2ip(p.host.ip)} ${n2ip(p.host.mask)}`); if (p.cid) a('client-identifier ' + dotted(p.cid)); if (p.hw) a('hardware-address ' + dotted(p.hw)); if (p.mark) a(`utilization mark high ${p.mark} log`); if (p.bf) a('bootfile ' + p.bf); if (p.ns != null) a('next-server ' + n2ip(p.ns)); if (p.gw.length) a('default-router ' + p.gw.map(n2ip).join(' ') + ' '); if (p.dns.length) a('dns-server ' + p.dns.map(n2ip).join(' ') + ' '); if (p.dom) a('domain-name ' + p.dom); Object.keys(p.opt).forEach(k => a(`option ${k} ${optV(p.opt[k])}`)); if (p.lease === 'inf') a('lease infinite'); else if (p.lease.join() !== '1,0,0') a('lease ' + p.lease.join(' ').replace(/( 0)+$/, '')); return o;
}
function runPool6(n, p) { const o = ['ipv6 dhcp pool ' + n], a = x => o.push(' ' + x); if (p.vrf) a('vrf forwarding ' + p.vrf); if (p.pd) a(`prefix-delegation pool ${p.pd}${p.pdLife.join() === '2592000,604800' ? '' : ` lifetime ${p.pdLife.join(' ')}`}`); if (p.addr) a(`address prefix ${f6(p.addr.p)}/${p.addr.l}${p.life.join() === '172800,86400' ? '' : ` lifetime ${p.life.join(' ')}`}`); p.link.forEach(x => a(`link-address ${f6(x.p)}/${x.l}`)); p.dns.forEach(x => a('dns-server ' + f6(x))); if (p.imp) a('import dns-server'); if (p.dom) a('domain-name ' + p.dom); return o; }
const nvrf = (r, w) => r.v ? ` ${w || 'vrf'} ${r.v}${r.miv ? ' match-in-vrf' : ''}` : '';
function runCfg(L, d) {
  const o = ['version 17.9', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', ...(d.svc ? [] : ['no service dhcp']), '!', 'hostname ' + d.host, '!'], D = d.dh, sep = () => { if (o[o.length - 1] !== '!') o.push('!'); }, ifs = () => { for (const n of ifl(d).sort((a, b) => (virt(b) - virt(a)) || ifSort(a, b))) o.push(...runIf(d, n), '!'); }; if (d.kind === 'sw') { ifs(); o.push('end'); return o.join('\n'); }
  for (const [v, x] of Object.entries(d.vrf)) o.push('vrf definition ' + v, ...(x.rd ? [' rd ' + x.rd] : []), ' !', ...(x.a4 ? [' address-family ipv4', ' exit-address-family'] : []), ...(x.a6 ? [' !', ' address-family ipv6', ' exit-address-family'] : []), '!'); if (D.vpn) o.push('ip dhcp relay information option vpn'); else if (D.o82) o.push('ip dhcp relay information option'); if (D.pol !== 'replace') o.push('ip dhcp relay information policy ' + D.pol); if (D.smart) o.push('ip dhcp smart-relay'); if (D.tall) o.push('ip dhcp relay information trust-all'); D.ex.forEach(e => o.push(`ip dhcp excluded-address ${e.v ? `vrf ${e.v} ` : ''}${n2ip(e.lo)}${e.hi !== e.lo ? ' ' + n2ip(e.hi) : ''}`)); if (D.ping !== 2) o.push('ip dhcp ping packets ' + D.ping); if (D.pto !== 500) o.push('ip dhcp ping timeout ' + D.pto); sep();
  for (const [n, p] of Object.entries(D.pools)) o.push(...runPool(n, p), '!'); if (d.uni6) o.push('ipv6 unicast-routing'); if (d.d6.vrfOn) o.push('ipv6 dhcp server vrf enable'); for (const [n, x] of Object.entries(d.d6.loc)) o.push(`ipv6 local pool ${n} ${f6(x.p)}/${x.l} ${x.al}`); for (const [n, p] of Object.entries(d.d6.pools)) o.push(...runPool6(n, p), '!'); sep(); if (d.v3) o.push('fhrp version vrrp v3', '!');
  for (const [k, t] of Object.entries(d.trk)) o.push(`track ${k} ${t.k === 'if' ? `interface ${longIf(t.ifn)} ${t.what === 'line' ? 'line-protocol' : t.what + ' routing'}` : t.k === 'route' ? `ip route ${n2ip(t.p)} ${n2ip(t.m)} reachability` : t.k === 'sla' ? `ip sla ${t.n} ${t.what}` : 'list boolean ' + t.op}`, ...(t.v ? [' ip vrf ' + t.v] : []), ...(t.l || []).map(x => ` object ${x.o}${x.not ? ' not' : ''}`), ...(t.dd || t.du ? [` delay${t.dd ? ' down ' + t.dd : ''}${t.du ? ' up ' + t.du : ''}`] : []), '!');
  ifs(); const n = d.nat; for (const p of Object.values(n.pool)) o.push(`ip nat pool ${p.name} ${n2ip(p.a)} ${n2ip(p.b)} netmask ${n2ip(p.m)}`); for (const [k, v] of Object.entries(n.tmo)) o.push(`ip nat translation ${k} ${v}`);
  for (const r of n.st) o.push(`ip nat inside source static ${r.pr ? `${r.pr} ${n2ip(r.il)} ${r.ilp} ${r.ifn ? 'interface ' + longIf(r.ifn) : n2ip(r.ig)} ${r.igp}` : `${n2ip(r.il)} ${n2ip(r.ig)}`}${nvrf(r)}${r.rm ? ' route-map ' + r.rm : ''}${r.ext ? ' extendable' : ''}${r.red ? ' redundancy ' + r.red : ''}`); for (const r of n.dyn) o.push(`ip nat inside source ${r.acl ? 'list ' + r.acl : 'route-map ' + r.rm} ${r.pool ? 'pool ' + r.pool : 'interface ' + longIf(r.ifn)}${nvrf(r)}${r.over ? ' overload' : ''}`); for (const r of n.out) o.push(`ip nat outside source static ${n2ip(r.og)} ${n2ip(r.ol)}${nvrf(r)}${r.add ? ' add-route' : ''}`);
  d.routes.forEach(r => o.push(`ip route ${r.v ? `vrf ${r.v} ` : ''}${n2ip(r.p)} ${n2ip(r.m)}${r.ifn ? ' ' + longIf(r.ifn) : ''}${r.nh != null ? ' ' + n2ip(r.nh) : ''}${r.nv === '' ? ' global' : ''}${r.ad !== 1 ? ' ' + r.ad : ''}${r.track != null ? ' track ' + r.track : ''}${r.name ? ' name ' + r.name : ''}`)); for (const [k, s] of Object.entries(d.sla)) o.push('ip sla ' + k, ...(s.dst != null ? [` icmp-echo ${ad(s.dst)}${s.src ? ' source-interface ' + longIf(s.src) : ''}`, ...(s.v ? ['  vrf ' + s.v] : []), '  frequency ' + s.freq] : []), ...(s.run ? [`ip sla schedule ${k} life forever start-time now`] : []));
  for (const [k, l] of Object.entries(d.acl)) o.push(`ip access-list ${l.some(e => e.std) ? 'standard' : 'extended'} ${k}`, ...l.map(e => ` ${e.seq} ${aceTxt(e)}`)); d.routes6.forEach(r => o.push(`ipv6 route ${r.v ? `vrf ${r.v} ` : ''}${f6(r.p)}/${r.l}${r.ifn ? ' ' + longIf(r.ifn) : ''} ${f6(r.nh)}${r.nv != null ? ' nexthop-vrf ' + (r.nv || 'default') : ''}${r.ad !== 1 ? ' ' + r.ad : ''}`)); for (const [k, l] of Object.entries(d.rm)) for (const e of l) o.push('!', `route-map ${k} ${e.act} ${e.seq}`, ...(e.acl.length ? [' match ip address ' + e.acl.join(' ')] : []), ...(e.ifn.length ? [' match interface ' + e.ifn.map(longIf).join(' ')] : []));
  const T = d.ntp; o.push('!', ...Object.entries(T.keys).map(([k, v]) => `ntp authentication-key ${k} ${v.al} ${v.s}`), ...(T.auth ? ['ntp authenticate'] : []), ...T.trust.map(k => 'ntp trusted-key ' + k), ...(T.src ? ['ntp source ' + longIf(T.src)] : []), ...(T.master != null ? ['ntp master ' + T.master] : []), ...T.srv.map(s => `ntp server${s.v ? ' vrf ' + s.v : ''} ${ad(s.a)}${s.key != null ? ' key ' + s.key : ''}${s.prefer ? ' prefer' : ''}${s.src ? ' source ' + longIf(s.src) : ''}`), 'line con 0', 'line vty 0 4', ' transport input ssh', '!', 'end'); return o.join('\n');
}

Object.assign(X, { ip2n, n2ip, maskOf, lenOf, isMask, netOf, same, bcast, cidr, hash, clone, pad, lpad, p6, f6, net6, in6, pfx6, join6, macHex, llOf, isLL, dotted, RTP, SWP, normIf, longIf, ifSort, parent, isVasi, mateOf, virt, mkIf, mkPool, mkPool6, macOf, duidOf, fmtClock, ampm, hms, emit, ev, createLab, snapshot, restore, tick, isDev, isKit, devs, hosts, segOf, ifUp, ip4, hip, all4, glob6, gpOf, rasOn, def6, addrs6, on6, linkL, owner4, owners4, owner6, flow4, flow6, send4, look4, look6, walk4, walk6, lead, holdOf, cliHost, cliIf, cl6H, cl6I, idTxt, leaseOf, setLease, bindOf, dora4, run4, release4, go6, need4, svcOk, opt43, compute, core, tables, quietly, trial, path, withReach, lossMs, show, runCfg, runIf, PORTN, aceTxt, poolFor, serve4, raDebug, hsDebug, natIp, natRows, ad, trkMs });
})(typeof window !== 'undefined' ? window : globalThis);

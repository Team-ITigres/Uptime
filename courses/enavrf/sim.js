/* Uptime — cours ENARSI « PBR, VRF-Lite et BFD » : modèle pur (sans DOM) d'un réseau de routeurs Cisco IOS XE 17.12.
   Base : le moteur du cours ENCOR « Virtualisation, VRF et tunnels », sans tunnels ni IPsec, étendu à IPv6.
   - une table IPv4 et une table IPv6 par VRF ; routes statiques, OSPFv2, OSPFv3 (address-family ipv6), EIGRP named et BGP, chacun par VRF ;
   - policy-based routing IPv4 et IPv6, local ou d'interface, avec changement de VRF (set vrf, set ip vrf, set ip global) ;
   - IP SLA et object tracking ; listes d'accès IPv4 et IPv6 ;
   - sessions BFD (négociation, echo, clients) et temps de détection : une coupure silencieuse laisse vivre un voisinage
     jusqu'à la fin de son minuteur, sauf si BFD l'a prévenu.
   compute(L) recalcule tout ; l'état persistant tient dans L.R et L.st (JSON pur). L'interpréteur vit dans engine.js. */
(function (G) {
'use strict';
const NS = G.XNVF = {};

// ================================================================ adresses IPv4 et IPv6, noms d'interfaces, horloge
const ip2n = s => { if (typeof s !== 'string') return null; const p = s.split('.'); if (p.length !== 4) return null; let n = 0; for (const x of p) { if (!/^\d{1,3}$/.test(x) || +x > 255) return null; n = n * 256 + +x; } return n; };
const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const bits = m => { let c = 0; m >>>= 0; while (m) { c += m & 1; m >>>= 1; } return c; };
const validMask = m => { const inv = (~m) >>> 0; return ((inv + 1) & inv) === 0; };
const len2mask = l => l <= 0 ? 0 : (0xFFFFFFFF << (32 - l)) >>> 0;
const netOf = (a, m) => (a & m) >>> 0;
const pk = (p, m) => n2ip(p) + '/' + bits(m);
const FULL = 0xFFFFFFFF;
const ALL6 = (1n << 128n) - 1n;
function p6(s) {
  if (typeof s !== 'string') return null; s = s.trim().toLowerCase(); if (!s || /[^0-9a-f:]/.test(s) || /:::/.test(s)) return null;
  const hv = s.split('::'); if (hv.length > 2) return null; const grp = x => x === '' ? [] : x.split(':'), h = grp(hv[0]), t = hv.length === 2 ? grp(hv[1]) : [];
  if ([...h, ...t].some(g => !/^[0-9a-f]{1,4}$/.test(g))) return null; const fill = 8 - h.length - t.length; if (hv.length === 2 ? fill < 1 : fill !== 0) return null;
  return [...h, ...Array(fill).fill('0'), ...t].reduce((a, g) => (a << 16n) | BigInt(parseInt(g, 16)), 0n);
}
function f6(n) { // forme canonique (RFC 5952), en majuscules comme IOS
  const g = []; for (let i = 7; i >= 0; i--) g.push(Number((n >> BigInt(i * 16)) & 0xffffn)); let bs = -1, bl = 0;
  for (let i = 0; i < 8;) { if (g[i] === 0) { let j = i; while (j < 8 && g[j] === 0) j++; if (j - i > bl && j - i > 1) { bs = i; bl = j - i; } i = j; } else i++; }
  const hx = a => a.map(x => x.toString(16)).join(':'); return (bs < 0 ? hx(g) : hx(g.slice(0, bs)) + '::' + hx(g.slice(bs + bl))).toUpperCase();
}
const mask6 = l => l <= 0 ? 0n : (ALL6 >> BigInt(128 - l)) << BigInt(128 - l);
const net6 = (n, l) => n & mask6(l);
function pp6(s) { const m = /^([^/\s]+)\/(\d{1,3})$/.exec(String(s || '').trim()); if (!m) return null; const n = p6(m[1]), l = +m[2]; return n == null || l > 128 ? null : { n, l }; }
const isLL = n => (n >> 118n) === 0x3fan;
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; return h >>> 0; };
const hms = s => { s = Math.max(0, s | 0); return [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(x => String(x).padStart(2, '0')).join(':'); };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const now = L => Date.now() + (L && L.skew || 0);
const stamp = L => { const d = new Date(now(L)); return `*${MON[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${hms(d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}: `; };
const clone = o => JSON.parse(JSON.stringify(o));
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['tengigabitethernet', 'Te', 'TenGigabitEthernet'], ['loopback', 'Lo', 'Loopback'], ['null', 'Nu', 'Null']];
function normIf(t) { const m = /^([a-z]+)\s*(\d+(?:\/\d+)*(?:\.\d+)?)$/i.exec(String(t).trim()); if (!m) return null; const k = m[1].toLowerCase(), h = IFT.filter(x => x[0].startsWith(k) || x[1].toLowerCase() === k); if (h.length !== 1 || (m[2].includes('.') && h[0][1] !== 'Gi')) return null; return h[0][1] + m[2]; }
const longIf = n => { const x = IFT.find(i => String(n).startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const isLo = n => n.startsWith('Lo'), isSub = n => n.includes('.'), baseOf = n => n.split('.')[0];
const ifOrder = (a, b) => { const k = x => { const m = /^(\D+)([\d/]+)(?:\.(\d+))?$/.exec(x); return [m[1] === 'Lo' ? 9 : IFT.findIndex(i => i[1] === m[1]), ...m[2].split('/').map(Number), m[3] ? +m[3] : -1]; }, A = k(a), B = k(b); for (let i = 0; i < Math.max(A.length, B.length); i++) if ((A[i] ?? -1) !== (B[i] ?? -1)) return (A[i] ?? -1) - (B[i] ?? -1); return 0; };
const macOf = s => { const h = hash(s).toString(16).padStart(8, '0'); return `5254.00${h.slice(0, 2)}.${h.slice(2, 6)}`; };
// adresse lien-local EUI-64, dérivée de la MAC simulée de l'interface physique
const LLC = {};
const llOf = (rn, ifn) => LLC[rn + '|' + baseOf(ifn)] ??= (() => { const h = macOf(rn + baseOf(ifn)).replace(/\./g, ''), b = h.match(/../g).map(x => parseInt(x, 16)); b[0] ^= 2; const e = [b[0], b[1], b[2], 255, 254, b[3], b[4], b[5]]; return (0xfe80n << 112n) | e.reduce((a, x) => (a << 8n) | BigInt(x), 0n); })();

// ================================================================ fabrique de l'état
const mkIf = name => ({ name, ip: null, mask: null, ip6: [], en6: false, shut: false, pd: false, desc: '', vrf: '', vlan: null, acg: null, acgOut: null, acg6: null, bw: null, dly: null, pol: null, pol6: null, rcv: [], redir: true, bfd: null, echo: true, os: { pid: null, area: null, cost: null, net: null, hello: null, dead: null, bfd: null }, o3: { pid: null, area: null, cost: null, net: null, bfd: null } });
const mkOspf = (pid, vrf) => ({ pid, vrf, rid: null, nets: [], pass: [], passDef: false, act: [], defO: null, red: {}, bfdAll: false, lite: false });
const mkO3af = vrf => ({ vrf, rid: null, pass: [], passDef: false, act: [], defO: null, red: {}, bfdAll: false });
const mkEaf = (vrf, as) => ({ vrf, as, rid: null, nets: [], ifs: {}, red: {} });
const mkBaf = vrf => ({ vrf, nb: {}, nets: [], red: {} });
function mkR(name) { return { name, host: name, sw: false, v6r: false, vrf: {}, ifs: {}, routes: [], routes6: [], ospf: {}, o3: {}, eig: {}, bgp: null, sbfd: [], echo: true, slow: 1000, acl: {}, acl6: {}, rm: {}, hits: {}, sla: {}, trk: {}, lpol: null, lpol6: null, log: [], out: [], dbg: {}, startup: null, init: null }; }
const freshSt = () => ({ t: {}, ifs: {}, adj: {}, bfd: {}, trk: {}, ghost: {}, fl: {} });

function createLab(spec) {
  const L = { spec, R: {}, st: freshSt(), quiet: true, mute: false, c: null, skew: 0 };
  for (const [rn, rs] of Object.entries(spec.routers)) { if (rs.host) continue; const r = mkR(rn); r.sw = !!rs.sw; for (const ifn of rs.phy || []) { r.ifs[ifn] = mkIf(ifn); r.ifs[ifn].shut = !!rs.off; } L.R[rn] = r; }
  for (const [rn, rs] of Object.entries(spec.routers)) if (rs.cfg) { const S = NS.session(L, rn); S.mode = 'conf'; for (const line of rs.cfg.split('\n')) { const t = line.trim(); if (t && t !== '!') { const o = NS.exec(S, t); if (o && /\^|Incomplete|Ambiguous/.test(o.out || '') && G.console && NS.dev) G.console.log(rn, t, o.out); } } }
  for (const r of Object.values(L.R)) r.startup = r.init = runText(r);
  L.quiet = false; L.mute = true; compute(L); L.mute = false;
  for (const r of Object.values(L.R)) { r.out.length = 0; r.log = r.log.slice(-40); }
  return L;
}
const snapshot = L => JSON.stringify({ v: 1, R: Object.fromEntries(Object.entries(L.R).map(([k, r]) => [k, { ...r, out: [], log: r.log.slice(-60) }])), st: L.st });
function restore(spec, s) {
  const o = typeof s === 'string' ? JSON.parse(s) : s; if (!o || o.v !== 1 || !o.R) throw new Error('instantané enavrf incompatible');
  const L = { spec, R: o.R, st: Object.assign(freshSt(), o.st), quiet: false, mute: true, c: null, skew: 0 };
  for (const r of Object.values(L.R)) r.out = []; compute(L); L.mute = false; return L;
}
function emit(L, rn, line) { const r = L.R[rn]; if (L.quiet || !r) return; const s = stamp(L) + line; r.log.push(s); if (r.log.length > 200) r.log.shift(); if (!L.mute) r.out.push(s); }

// ================================================================ liens, équipement de l'opérateur, état des interfaces
// Un lien : ['A:if', 'B:if', { via, a, b, t, gap }]. « via » nomme le commutateur de l'opérateur : a et b sont ses ports
// d'accès, t son cœur de réseau. Cœur coupé : les deux interfaces d'extrémité restent up. « gap » : micro-coupures, en ms.
const split = k => { const i = k.indexOf(':'); return [k.slice(0, i), k.slice(i + 1)]; };
function linkOf(L, rn, base) { const k = rn + ':' + base; for (const [a, b, o = {}] of L.spec.links || []) { if (a === k) return { o: b, x: o, me: o.a, ot: o.b }; if (b === k) return { o: a, x: o, me: o.b, ot: o.a }; } return null; }
const swUp = (L, l, p) => { const s = L.R[l.x.via]; return !s || !p || !s.ifs[p] || !s.ifs[p].shut; };
function linkState(L) {
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) if (!isLo(i.name) && !isSub(i.name)) {
    i.pd = false; const l = linkOf(L, r.name, i.name); if (!l) continue;
    if (l.x.via) i.pd = !swUp(L, l, l.me); else { const [b, j] = split(l.o), x = L.R[b] && L.R[b].ifs[j]; i.pd = !x || x.shut; }
  }
  for (const r of Object.values(L.R)) if (r.sw) for (const [a, b, o = {}] of L.spec.links || []) if (o.via === r.name) for (const [e, p] of [[a, o.a], [b, o.b]]) { const [n, j] = split(e); if (r.ifs[p]) r.ifs[p].pd = L.R[n].ifs[j].shut; }
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) if (isSub(i.name)) { const p = r.ifs[baseOf(i.name)]; i.pd = !p || p.shut || p.pd; }
}
const lineUp = i => !!i && !i.shut && !i.pd;
const ifUp = i => lineUp(i) && i.ip != null;
const v6on = i => i.en6 || i.ip6.length > 0;
const ifUp6 = i => lineUp(i) && v6on(i);
// Interface d'en face, si les trames passent vraiment (câble, cœur de l'opérateur, étiquette 802.1Q)
function peerIf(L, rn, ifn) {
  const l = linkOf(L, rn, baseOf(ifn)); if (!l || (l.x.via && !(swUp(L, l, l.me) && swUp(L, l, l.ot) && swUp(L, l, l.x.t)))) return null;
  const [b, j] = split(l.o), R = L.R[b], me = L.R[rn].ifs[ifn]; if (!R || !me) return null;
  const x = isSub(ifn) ? Object.values(R.ifs).find(z => isSub(z.name) && baseOf(z.name) === j && z.vlan === me.vlan && me.vlan != null) : R.ifs[j];
  return x && lineUp(x) ? { r: R, i: x, gap: l.x.gap || 0 } : null;
}
const hostsOn = (L, rn, ifn) => (L.spec.hosts || []).filter(h => h.r === rn && h.ifn === ifn);
const hasIp = (r, i, a) => typeof a === 'bigint' ? v6on(i) && (i.ip6.some(x => p6(x.a) === a) || llOf(r.name, i.name) === a) : i.ip === a;

// ================================================================ listes d'accès
const wcHit = (x, ip) => ((ip ^ x.ip) & ~x.wc) >>> 0 === 0;
const pfHit = (x, n) => { if (x === 'any') return true; const q = x.startsWith('host ') ? { n: p6(x.slice(5)), l: 128 } : pp6(x); return net6(n, q.l) === net6(q.n, q.l); };
const portHit = (x, p) => (x.sp == null || x.sp === p.sp) && (x.dp == null || x.dp === p.dp);
const aclEnt = (acl, p) => acl.e.find(x => (x.proto === 'ip' || x.proto === 'ipv6' || x.proto === p.proto) && (typeof p.src === 'bigint' ? pfHit(x.s, p.src) && pfHit(x.d, p.dst) : wcHit(x.s, p.src) && wcHit(x.d, p.dst)) && portHit(x, p)) || null;
const aclOf = (r, name, p) => (typeof p.src === 'bigint' ? r.acl6 : r.acl)[name];
function aclPass(r, name, p) { const acl = name && aclOf(r, name, p); if (!acl || !acl.e.length) return true; const x = aclEnt(acl, p); if (x && p.cnt) x.hits = (x.hits || 0) + p.cnt; return !!x && x.act === 'permit'; }

// ================================================================ tables de routage : une par VRF et par famille ('' = table globale)
const vrfs = r => ['', ...Object.keys(r.vrf)];
const ent4 = (p, m, o) => ({ k: pk(p, m), p, m, len: bits(m), ...o });
const ent6 = (n, l, o) => ({ k: f6(net6(n, l)) + '/' + l, n: net6(n, l), len: l, ...o });
function conn4(r, v) { const out = []; for (const i of Object.values(r.ifs)) if ((i.vrf === v || (v && i.rcv.includes(v))) && ifUp(i)) { out.push(ent4(netOf(i.ip, i.mask), i.mask, { ifn: i.name, code: 'C', ad: 0, met: 0 })); if (i.mask !== FULL) out.push(ent4(i.ip, FULL, { ifn: i.name, code: 'L', ad: 0, met: 0 })); } return out; }
function conn6(r, v) { const out = []; for (const i of Object.values(r.ifs)) if (i.vrf === v && ifUp6(i)) for (const a of i.ip6) { const n = p6(a.a); out.push(ent6(n, a.l, { ifn: i.name, code: 'C', ad: 0, met: 0 })); if (a.l < 128) out.push(ent6(n, 128, { ifn: i.name, code: 'L', ad: 0, met: 0 })); } return out; }
const inPfx = (e, a) => typeof a === 'bigint' ? net6(a, e.len) === e.n : netOf(a, e.m) === e.p;
const lpm = (rib, a) => { let b = null; for (const e of rib || []) if (inPfx(e, a) && (!b || e.len > b.len)) b = e; return b; };
const onLink = (i, nh) => typeof nh === 'bigint' ? isLL(nh) || i.ip6.some(a => net6(p6(a.a), a.l) === net6(nh, a.l)) : i.ip != null && netOf(nh, i.mask) === netOf(i.ip, i.mask);
// Routes statiques : next-hop résolu dans la VRF (ou dans la table globale), ou interface de sortie imposée, même dans une autre VRF.
// Une route associée à un voisin BFD n'est installée que si la session est Up ; une route suivie, que si l'objet est Up.
function statics(L, r, v, base, dyn, glob, f) {
  const cand = [], list = f === 6 ? r.routes6 : r.routes, mk = (s, o) => ({ s, ...(f === 6 ? ent6(p6(s.p), s.l, {}) : ent4(s.p, s.m, {})), code: 'S', ad: s.ad, met: 0, ...o });
  for (let it = 0; it < 3; it++) for (const s of list) {
    if (s.vrf !== v || cand.some(c => c.s === s)) continue; if (s.trk != null && !trkUp(L, r, s.trk)) continue;
    const nh = s.nh == null ? null : f === 6 ? p6(s.nh) : s.nh, ifn = s.ifn; if (ifn === 'Nu0') { cand.push(mk(s, { ifn })); continue; }
    if (ifn) { const i = r.ifs[ifn]; if (!(f === 6 ? ifUp6(i) : ifUp(i)) || (nh != null && !onLink(i, nh))) continue; if (f === 4 && nh != null && bfdHolds(L, r, s)) continue; cand.push(mk(s, { nh, via: nh, ifn })); continue; }
    const tb = s.glob ? glob : [...base, ...cand, ...dyn], e = lpm(tb, nh), me = mk(s, {}); if (!e || e.k === me.k || e.ifn === 'Nu0' || e.code === 'L') continue;
    cand.push(mk(s, { nh, via: e.code === 'C' ? nh : e.via ?? e.nh ?? nh, ifn: e.ifn, auto: true }));
  }
  return cand;
}
const isDyn = c => c[0] === 'O' || c[0] === 'D' || c[0] === 'B';
function mergeRib(base, cand) {
  const g = new Map(); for (const c of cand) { if (base.some(b => b.k === c.k)) continue; const o = g.get(c.k); if (!o || c.ad < o[0].ad || (c.ad === o[0].ad && c.met < o[0].met && isDyn(c.code))) g.set(c.k, [c]); else if (c.ad === o[0].ad && c.met === o[0].met && c.code[0] === o[0].code[0]) o.push(c); }
  return [...base, ...[...g.values()].flat()].sort((a, b) => a.n != null ? (a.n < b.n ? -1 : a.n > b.n ? 1 : a.len - b.len) : a.p - b.p || a.len - b.len);
}
const ribOf = (L, rn, v, f = 4) => ((f === 6 ? L.c.rib6 : L.c.rib)[rn] || {})[v || ''] || [];
const famOf = a => typeof a === 'bigint' ? 6 : 4;
function nextHop(L, rn, v, dst) { const e = lpm(ribOf(L, rn, v, famOf(dst)), dst); if (!e || e.ifn === 'Nu0') return null; return { e, ifn: e.ifn, gw: e.code === 'C' || e.via == null ? dst : e.via }; }

// ================================================================ policy-based routing
// Ordre d'évaluation : set vrf / set global ; set ip vrf … next-hop ; set ip global next-hop ; set ip next-hop (hérite de la VRF
// d'entrée) ; set interface ; puis les variantes « default », seulement sans route explicite. Un next-hop n'est utilisable que s'il
// appartient à un réseau directement connecté de sa table, sur une interface up. Rien d'autre n'est vérifié.
const adjV = (L, r, v, nh) => { const e = (nh != null && (famOf(nh) === 6 ? conn6(r, v) : conn4(r, v)).find(x => x.code === 'C' && inPfx(x, nh))); return e && !hasIp(r, r.ifs[e.ifn], nh) ? { gw: nh, ifn: e.ifn } : null; };
const outIf = (r, ifn) => ifn === 'Nu0' ? { drop: true } : lineUp(r.ifs[ifn]) ? { ifn } : null;
function rmHit(r, e, p, f) { const nm = f === 6 ? e.m6 : e.m4, ot = f === 6 ? e.m4 : e.m6; if (nm) { const a = aclOf(r, nm, p); if (!a) return true; const x = aclEnt(a, p); if (x && p.cnt) x.hits = (x.hits || 0) + p.cnt; if (!x || x.act !== 'permit') return false; } else if (ot) return false; return !e.len || (p.len >= e.len[0] && p.len <= e.len[1]); }
function pbrDecide(L, r, name, p, v) {
  const rm = r.rm[name], f = famOf(p.src); if (!rm) return { act: 'fib', why: 'norm' }; const N = x => f === 6 ? p6(x) : x;
  for (const [seq, e] of Object.entries(rm).sort((a, b) => +a[0] - +b[0])) {
    if (!rmHit(r, e, p, f)) continue; if (e.act === 'deny') return { act: 'fib', seq: +seq, why: 'deny' };
    if (p.cnt) { const h = r.hits[name + '|' + seq] ||= { p: 0, b: 0 }; h.p += p.cnt; h.b += p.cnt * Math.max(60, p.len + 14); }
    const s = e.set, hit = (x, how) => ({ act: 'pbr', seq: +seq, how, ...x }), sfx = f === 6 ? '6' : '';
    if (s.vrf != null) return { act: 'pbr', seq: +seq, how: s.vrf ? 'vrf' : 'global', tab: s.vrf };
    const va = (s['va' + sfx] || []).filter(x => trkUp(L, r, x.trk)), tryNh = (l, vv, how) => { for (const nh of l || []) { const x = adjV(L, r, vv, N(nh)); if (x) return hit(x, how); } return null; };
    const vn = s['vnh' + sfx]; let g = vn && tryNh([...va.filter(x => x.vrf === vn.vrf).map(x => x.ip), ...vn.l], vn.vrf, 'vrf next-hop'); if (g) return g;
    for (const x of va.filter(z => z.vrf && !(vn && vn.vrf === z.vrf))) { g = tryNh([x.ip], x.vrf, 'verify-availability'); if (g) return g; }
    g = tryNh(s['gnh' + sfx], '', 'global next-hop') || tryNh(va.filter(x => !x.vrf).map(x => x.ip), v, 'verify-availability') || tryNh(s['nh' + sfx], v, 'next-hop'); if (g) return g;
    if (f === 4 && s.rec != null) { const q = lpm(ribOf(L, r.name, v), s.rec), x = q && q.ifn !== 'Nu0' && adjV(L, r, v, q.code === 'C' ? s.rec : q.via); if (x) return hit(x, 'recursive'); }
    for (const ifn of s.oif || []) { const x = outIf(r, ifn); if (x) return hit(x, 'interface'); }
    const rt = lpm(ribOf(L, r.name, v, f), p.dst); if (!rt || rt.len === 0) { g = tryNh(s['dnh' + sfx], v, 'default next-hop'); if (g) return g; }
    return { act: 'fib', seq: +seq, why: 'match', set: Object.keys(s).length > 0 };
  }
  return { act: 'fib', why: 'nomatch' };
}
const ad = a => typeof a === 'bigint' ? f6(a) : n2ip(a);
function pbrDebug(L, r, ifn, p, d) {
  if (!r.dbg.pbr || !p.cnt || famOf(p.src) === 6) return; const s = `IP: s=${n2ip(p.src)} (${ifn ? longIf(ifn) : 'local'}), d=${n2ip(p.dst)}`;
  for (let k = 0; k < Math.min(p.cnt, 5); k++) {
    if (d.act === 'pbr') { emit(L, r.name, `${s}, len ${p.len}, FIB policy match`); emit(L, r.name, `${s}, len ${p.len}, PBR Counted`); emit(L, r.name, `${s},${d.gw != null ? ' g=' + n2ip(d.gw) + ',' : ''} len ${p.len}, FIB policy routed`); }
    else if (d.why === 'match') { emit(L, r.name, `${s}, len ${p.len}, FIB policy match`); emit(L, r.name, `${s}, len ${p.len}, FIB policy rejected - normal forwarding`); }
    else emit(L, r.name, `${s}, len ${p.len}, FIB policy rejected(${d.why === 'deny' ? 'explicit deny' : 'no match'}) - normal forwarding`);
  }
}

// ================================================================ acheminement, paquet par paquet
// p : { src, dst, proto, sp, dp, len, cnt }. Résultat : { ok, why, hops, end: { r, vrf, host, ifn } }
// why : 'U' pas de route, '.' silence, 'A' liste d'accès
function walk(L, rn, v, p, inIf = null) {
  p = { proto: 'icmp', len: 100, ...p }; const hops = [], f = famOf(p.dst); let cur = rn; v = v || '';
  for (let t = 0; t < 16; t++) {
    const r = L.R[cur], bad = why => ({ ok: false, why, hops, at: cur, vrf: v }), up = i => f === 6 ? ifUp6(i) : ifUp(i); if (r.sw) return bad('.');
    if (inIf && !aclPass(r, f === 6 ? r.ifs[inIf].acg6 : r.ifs[inIf].acg, p)) return bad('A');
    const pn = inIf ? r.ifs[inIf][f === 6 ? 'pol6' : 'pol'] : f === 6 ? r.lpol6 : r.lpol; let g = null, tab = v;
    if (Object.values(r.ifs).some(i => (i.vrf === v || i.rcv.includes(v)) && up(i) && hasIp(r, i, p.dst))) return { ok: true, hops, end: { r: cur, vrf: v } };
    if (pn) { const d = pbrDecide(L, r, pn, p, v); pbrDebug(L, r, inIf, p, d); if (d.drop) return bad('U'); if (d.tab != null) tab = d.tab; else if (d.act === 'pbr') g = { ifn: d.ifn, gw: d.gw ?? p.dst, oif: d.gw == null }; }
    if (!g) { if (tab !== v && Object.values(r.ifs).some(i => i.vrf === tab && up(i) && hasIp(r, i, p.dst))) return { ok: true, hops, end: { r: cur, vrf: tab } }; g = nextHop(L, cur, tab, p.dst); }
    if (!g) return bad('U'); const i = r.ifs[g.ifn]; if (!up(i)) return bad('.'); if (inIf && f === 4 && !aclPass(r, i.acgOut, p)) return bad('A');
    const h = hostsOn(L, cur, g.ifn).find(x => (f === 6 ? x.ip6 && p6(x.ip6) : ip2n(x.ip)) === p.dst); if (h) return hostOk(r, h, f) ? { ok: true, hops: [...hops, { r: h.n, ip: p.dst, vrf: '', host: true }], end: { r: cur, vrf: i.vrf, host: h, ifn: g.ifn } } : bad('.');
    const nx = peerIf(L, cur, g.ifn); if (!nx || !up(nx.i) || !(g.oif || hasIp(nx.r, nx.i, g.gw))) return bad('.');
    cur = nx.r.name; inIf = nx.i.name; v = nx.i.vrf; hops.push({ r: cur, ip: f === 6 ? (nx.i.ip6.length ? p6(nx.i.ip6[0].a) : llOf(cur, inIf)) : nx.i.ip, vrf: v });
  }
  return { ok: false, why: '.', hops, loop: true, at: cur, vrf: v };
}
function hostOk(r, h, f) { const i = r.ifs[h.ifn]; return f === 6 ? !!h.ip6 && ifUp6(i) && i.ip6.some(a => a.a === f6(p6(h.gw6))) : ifUp(i) && n2ip(i.ip) === h.gw; }
const swap = p => ({ ...p, src: p.dst, dst: p.src, sp: p.dp, dp: p.sp });
const back = (L, w, p) => { const e = w.end; return e.host ? walk(L, e.r, L.R[e.r].ifs[e.ifn].vrf, swap(p), e.ifn) : walk(L, e.r, e.vrf, swap(p)); };
function srcFor(L, rn, v, dst) { const g = nextHop(L, rn, v, dst); if (!g) return null; const i = L.R[rn].ifs[g.ifn]; return famOf(dst) === 6 ? (i.ip6.length ? p6(i.ip6[0].a) : llOf(rn, i.name)) : i.ip; }
// Résultat : '!' succès, 'U' pas de route ou refus, '.' silence
function probe(L, rn, v, p) {
  if (p.src == null) { p = { ...p, src: srcFor(L, rn, v, p.dst) }; if (p.src == null) return 'U'; }
  const w = walk(L, rn, v, p); if (!w.ok) return w.why === 'A' ? 'U' : w.why === 'U' && w.at === rn ? '.' : w.why; return back(L, w, p).ok ? '!' : '.';
}
const hostBy = (L, n) => (L.spec.hosts || []).find(h => h.n === n);
// Un flux depuis un hôte : { ok, path: routeurs traversés à l'aller, ret: au retour, w }
function flow(L, name, dst, x = {}) {
  const h = hostBy(L, name), d = hostBy(L, dst), no = { ok: false, path: [], ret: [] }; if (!h) return no; const six = x.f === 6 || /:/.test(dst), f = six ? 6 : 4, P = six ? p6 : ip2n, r = L.R[h.r]; delete x.f;
  if (!hostOk(r, h, f)) return no; const to = P(d ? (six ? d.ip6 : d.ip) : dst), src = P(six ? h.ip6 : h.ip); if (to == null || src == null) return no;
  const p = { src, dst: to, sp: x.dp ? 49152 : undefined, ...x }, w = walk(L, h.r, r.ifs[h.ifn].vrf, p, h.ifn), path = [h.r, ...w.hops.filter(z => !z.host).map(z => z.r)]; if (!w.ok || (d && (!w.end.host || w.end.host.n !== d.n))) return { ...no, path, w };
  const b = back(L, w, p); return { ok: b.ok && !!b.end.host && b.end.host.n === h.n, path, ret: [w.end.r, ...b.hops.filter(z => !z.host).map(z => z.r)], w, b };
}

// ================================================================ IP SLA et object tracking
const trkName = t => t.k === 'sla' ? `ip sla ${t.n} ${t.w}` : `interface ${longIf(t.ifn)} line-protocol`;
function slaUp(L, r, n) { const s = r.sla[n]; if (!s || s.dst == null || !s.sched) return false; const i = s.srcIf ? r.ifs[s.srcIf] : null; if (s.srcIf && !ifUp(i)) return false; return probe(L, r.name, s.vrf || '', { dst: s.dst, src: s.srcIp ?? (i ? i.ip : null) }) === '!'; }
function tracks(L) { const o = {}; for (const r of Object.values(L.R)) for (const [n, t] of Object.entries(r.trk)) o[r.name + '|' + n] = t.k === 'sla' ? slaUp(L, r, t.n) : lineUp(r.ifs[t.ifn]); return o; }
const trkUp = (L, r, n) => !!(L.c && L.c.trk[r.name + '|' + n]);

// ================================================================ OSPFv2 (un processus par VRF) et OSPFv3 (une famille par VRF)
function osIf(r, i) {
  if (i.ip == null) return null; if (i.os.pid != null) { const p = r.ospf[i.os.pid]; return p && p.vrf === i.vrf ? { p, area: i.os.area } : null; }
  for (const p of Object.values(r.ospf)) if (p.vrf === i.vrf) { const n = p.nets.slice().sort((a, b) => bits(a.wc) - bits(b.wc)).find(x => wcHit({ ip: x.p, wc: x.wc }, i.ip)); if (n) return { p, area: n.area }; } return null;
}
function o3If(r, i) { if (!v6on(i) || i.o3.pid == null) return null; const q = r.o3[i.o3.pid], p = q && q.afs[i.vrf]; return p ? { p: { ...p, pid: q.pid }, area: i.o3.area } : null; }
const osPass = (p, ifn) => p.passDef ? !p.act.includes(ifn) : p.pass.includes(ifn);
const osCost = (i, o = i.os) => o.cost ?? (isLo(i.name) ? 1 : Math.max(1, Math.floor(100000 / (i.bw || 1000000))));
const osType = (i, o = i.os) => isLo(i.name) ? 'LOOPBACK' : o.net === 'p2p' ? 'POINT_TO_POINT' : 'BROADCAST';
const osHello = i => i.os.hello ?? 10, osDead = i => i.os.dead ?? osHello(i) * 4;
function autoRid(r, v) { const l = Object.values(r.ifs).filter(i => i.vrf === v && ifUp(i)), lo = l.filter(i => isLo(i.name)); const s = lo.length ? lo : l; return s.length ? Math.max(...s.map(i => i.ip)) : 0; }
const ridOf = (r, p) => p.rid ?? autoRid(r, p.vrf);
const PK = (i, q, proto, x = {}) => ({ src: q.i.ip, dst: ip2n('224.0.0.5'), proto, ...x });
function osAdj(L, f) {
  const out = [], IF = f === 6 ? o3If : osIf, UP = f === 6 ? ifUp6 : ifUp;
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) {
    const o = IF(r, i), oc = f === 6 ? i.o3 : i.os; if (!o || isLo(i.name) || !UP(i) || osPass(o.p, i.name)) continue; const q = peerIf(L, r.name, i.name); if (!q || !UP(q.i)) continue; const u = IF(q.r, q.i), uc = f === 6 ? q.i.o3 : q.i.os; if (!u || osPass(u.p, q.i.name)) continue;
    if (f === 4 && (!aclPass(r, i.acg, PK(i, q, 'ospf')) || !aclPass(q.r, q.i.acg, PK(q.i, { i }, 'ospf')))) continue;
    if (String(o.area) !== String(u.area) || osHello(i) !== osHello(q.i) || osDead(i) !== osDead(q.i)) continue; if (f === 4 && osType(i) === 'BROADCAST' && (i.mask !== q.i.mask || netOf(i.ip, i.mask) !== netOf(q.i.ip, q.i.mask))) continue;
    const ra = ridOf(r, o.p), rb = ridOf(q.r, u.p); if (ra === rb || !ra || !rb) continue;
    out.push({ pr: f === 6 ? 'o3' : 'ospf', a: r.name, ai: i.name, pid: o.p.pid, vrf: i.vrf, b: q.r.name, bi: q.i.name, bpid: u.p.pid, bvrf: q.i.vrf, area: o.area, rid: rb, ip: f === 6 ? f6(llOf(q.r.name, q.i.name)) : q.i.ip, use: osType(i, oc) === osType(q.i, uc), cost: osCost(i, oc), hold: osDead(i) * 1000 });
  }
  return out;
}
function osRoutes(L, r, p, adj, f) { // SPF, puis réseaux annoncés par chaque nœud atteint
  const id = (rn, pid, v) => rn + '|' + pid + '|' + v, D = { [id(r.name, p.pid, p.vrf)]: { d: 0, via: [] } }, done = new Set(), out = [], IF = f === 6 ? o3If : osIf, same = (R, i, P) => { const o = IF(R, i); return o && o.p.pid === P.pid && o.p.vrf === P.vrf ? o : null; };
  const myAreas = new Set(Object.values(r.ifs).map(i => same(r, i, p)).filter(Boolean).map(o => String(o.area)));
  for (;;) {
    const k = Object.keys(D).filter(x => !done.has(x)).sort((a, b) => D[a].d - D[b].d)[0]; if (!k) break; done.add(k); const n = D[k];
    for (const e of adj) if (id(e.a, e.pid, e.vrf) === k && e.use) { const t = id(e.b, e.bpid, e.bvrf), d = n.d + e.cost, via = n.via.length ? n.via : [{ ifn: e.ai, nh: f === 6 ? p6(e.ip) : e.ip }]; if (!D[t] || d < D[t].d) D[t] = { d, via }; else if (d === D[t].d && !done.has(t)) D[t].via = [...D[t].via, ...via]; }
  }
  for (const [k, n] of Object.entries(D)) {
    if (!n.via.length) continue; const [rn, pid, pv] = k.split('|'), R = L.R[rn], P = f === 6 ? { ...R.o3[pid].afs[pv], pid: +pid } : R.ospf[pid]; if (!P) continue;
    const add = (e, met, code) => { for (const v of n.via) out.push({ ...e, s: undefined, nh: v.nh, via: v.nh, ifn: v.ifn, code, ad: 110, met, auto: false }); };
    for (const i of Object.values(R.ifs)) { const o = same(R, i, P); if (!o || !(f === 6 ? ifUp6(i) : ifUp(i))) continue; const c = myAreas.has(String(o.area)) ? 'O' : f === 6 ? 'OI' : 'O IA', lo = isLo(i.name), M = n.d + (f === 6 && lo ? 0 : osCost(i, f === 6 ? i.o3 : i.os)); for (const e of f === 6 ? i.ip6.map(a => ent6(p6(a.a), lo ? 128 : a.l, {})) : [ent4(netOf(i.ip, lo ? FULL : i.mask), lo ? FULL : i.mask, {})]) add(e, M, c); }
    const rib = ribOf(L, rn, P.vrf, f), X = f === 6 ? 'OE2' : 'O E2';
    for (const e of rib) if (e.len && ((P.red.static && e.code === 'S') || (P.red.connected && e.code === 'C' && !same(R, R.ifs[e.ifn], P)) || (P.red.eigrp && e.code[0] === 'D' && e.as === P.red.eigrp) || (P.red.bgp && e.code === 'B'))) add(e, P.red.bgp && e.code === 'B' ? 1 : 20, X);
    if (P.defO && (P.defO === 'always' || rib.some(e => e.len === 0 && e.code[0] !== 'O'))) add(f === 6 ? ent6(0n, 0, {}) : ent4(0, 0, {}), 1, f === 6 ? 'OE2' : 'O*E2');
  }
  const best = new Map(), rank = c => c === 'O' ? 0 : /I/.test(c) ? 1 : 2; for (const e of out) { const o = best.get(e.k); if (!o || rank(e.code) < rank(o[0].code) || (rank(e.code) === rank(o[0].code) && e.met < o[0].met)) best.set(e.k, [e]); else if (e.met === o[0].met && e.code === o[0].code && !o.some(x => x.nh === e.nh)) o.push(e); }
  return [...best.values()].flat();
}

// ================================================================ EIGRP named mode, une famille IPv4 par VRF (métriques larges)
const eAfs = r => Object.values(r.eig).flatMap(E => Object.values(E.afs).map(a => ({ E, a })));
function eIf(r, i) { if (i.ip == null) return null; for (const { E, a } of eAfs(r)) if (a.vrf === i.vrf && a.nets.some(n => wcHit({ ip: n.p, wc: n.wc }, i.ip))) return { E, a }; return null; }
const eCfg = (a, ifn, k) => (a.ifs[ifn] || {})[k] ?? (a.ifs.default || {})[k] ?? null;
const eHold = (a, ifn) => eCfg(a, ifn, 'hold') ?? 15, eHello = (a, ifn) => eCfg(a, ifn, 'hello') ?? 5;
const eBw = i => i.bw || (isLo(i.name) ? 8000000 : 1000000), eDly = i => i.dly != null ? i.dly * 10 : isLo(i.name) ? 1.25 : 10;
const eMet = x => Math.round(65536 * 1e7 / x.bw + 65536 * x.dly);
function eigAdj(L) {
  const out = []; for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) {
    const o = eIf(r, i); if (!o || isLo(i.name) || !ifUp(i) || eCfg(o.a, i.name, 'pass')) continue; const q = peerIf(L, r.name, i.name); if (!q || !ifUp(q.i)) continue; const u = eIf(q.r, q.i); if (!u || eCfg(u.a, q.i.name, 'pass') || u.a.as !== o.a.as || !onLink(i, q.i.ip) || !onLink(q.i, i.ip)) continue;
    if (!aclPass(r, i.acg, PK(i, q, 'eigrp', { dst: ip2n('224.0.0.10') })) || !aclPass(q.r, q.i.acg, PK(q.i, { i }, 'eigrp', { dst: ip2n('224.0.0.10') }))) continue;
    out.push({ pr: 'eig', a: r.name, ai: i.name, as: o.a.as, vrf: i.vrf, b: q.r.name, bi: q.i.name, bvrf: q.i.vrf, ip: q.i.ip, hold: eHold(u.a, q.i.name) * 1000 });
  } return out;
}
function eigTop(L, adj) { // { 'routeur|vrf|as': { préfixe: [chemins] } }
  const T = {}, id = (rn, v, as) => rn + '|' + v + '|' + as, own = {};
  for (const r of Object.values(L.R)) for (const { a } of eAfs(r)) {
    const o = own[id(r.name, a.vrf, a.as)] = {}; for (const i of Object.values(r.ifs)) if (i.vrf === a.vrf && ifUp(i) && a.nets.some(n => wcHit({ ip: n.p, wc: n.wc }, i.ip))) o[pk(netOf(i.ip, i.mask), i.mask)] = { bw: eBw(i), dly: eDly(i), conn: i.name };
    for (const e of ribOf(L, r.name, a.vrf)) if (!o[e.k] && ((a.red.static && e.code === 'S') || (a.red.connected && e.code === 'C'))) o[e.k] = { bw: 1000000, dly: 10, ext: true, red: true };
  }
  for (let it = 0; it < 12; it++) { const N = {}; for (const k of Object.keys(own)) { const [rn, v, as] = k.split('|'), t = N[k] = {}; for (const [p, x] of Object.entries(own[k])) t[p] = [{ ...x, d: eMet(x), rd: 0 }];
    for (const j of adj) if (j.a === rn && j.vrf === v && String(j.as) === as) { const nt = T[id(j.b, j.bvrf, j.as)] || {}, i = L.R[rn].ifs[j.ai]; for (const [p, l] of Object.entries(nt)) { const b = l[0]; if (!b || b.via === j.bi || own[k][p]) continue; const x = { bw: Math.min(b.bw, eBw(i)), dly: b.dly + eDly(i), ext: b.ext, via: j.ai, nh: j.ip, rd: b.d }; x.d = eMet(x); (t[p] ||= []).push(x); } }
    for (const l of Object.values(t)) l.sort((x, y) => x.d - y.d); } const s = JSON.stringify(N) === JSON.stringify(T); Object.keys(T).forEach(k => delete T[k]); Object.assign(T, N); if (s) break; }
  return T;
}

// ================================================================ BGP entre voisins directement reliés, une famille IPv4 par VRF
function bgpAdj(L) {
  const out = []; for (const r of Object.values(L.R)) if (r.bgp) for (const a of Object.values(r.bgp.afs)) for (const [ip, n] of Object.entries(a.nb)) {
    const x = ip2n(ip), i = Object.values(r.ifs).find(z => z.vrf === a.vrf && ifUp(z) && onLink(z, x)); if (!i || !n.as || n.shut || (a.vrf && !n.act)) continue; const q = peerIf(L, r.name, i.name); if (!q || q.i.ip !== x || !q.r.bgp) continue;
    const m = (q.r.bgp.afs[q.i.vrf] || { nb: {} }).nb[n2ip(i.ip)]; if (!m || m.shut || (q.i.vrf && !m.act) || m.as !== r.bgp.as || n.as !== q.r.bgp.as) continue; const T = (s, d) => ({ src: s, dst: d, proto: 'tcp', sp: 179, dp: 179 }); if (!aclPass(r, i.acg, T(x, i.ip)) || !aclPass(q.r, q.i.acg, T(i.ip, x))) continue;
    out.push({ pr: 'bgp', a: r.name, ai: i.name, vrf: a.vrf, b: q.r.name, bi: q.i.name, bvrf: q.i.vrf, ip: x, as: n.as, hold: 180000 });
  } return out;
}
function bgpTab(L, adj) { // { 'routeur|vrf': { préfixe: [chemins triés] } }
  const T = {}, own = {}, id = (rn, v) => rn + '|' + v, cmp = (x, y) => (y.loc ? 1 : 0) - (x.loc ? 1 : 0) || x.as.length - y.as.length || (x.ib ? 1 : 0) - (y.ib ? 1 : 0) || (x.nh || 0) - (y.nh || 0);
  for (const r of Object.values(L.R)) if (r.bgp) for (const a of Object.values(r.bgp.afs)) { const o = own[id(r.name, a.vrf)] = {}, rib = ribOf(L, r.name, a.vrf); for (const e of rib) if (e.code !== 'L' && e.code !== 'B') { const net = a.nets.some(n => pk(n.p, n.m) === e.k), red = (a.red.connected && e.code === 'C') || (a.red.static && e.code === 'S') || (a.red.ospf && e.code[0] === 'O') || (a.red.eigrp && e.code[0] === 'D'); if (net || red) o[e.k] = { loc: true, as: [], or: net ? 'i' : '?' }; } }
  for (let it = 0; it < 8; it++) { const N = {}; for (const [k, o] of Object.entries(own)) { const [rn, v] = k.split('|'), t = N[k] = Object.fromEntries(Object.entries(o).map(([p, x]) => [p, [x]])), me = L.R[rn].bgp.as;
    for (const j of adj) if (j.a === rn && j.vrf === v) { const B = L.R[j.b].bgp, ib = B.as === me; for (const [p, l] of Object.entries(T[id(j.b, j.bvrf)] || {})) { const b = l[0]; if (!b || (ib && b.ib) || b.fr === rn) continue; const as = ib ? b.as : [B.as, ...b.as]; if (as.includes(me)) continue; (t[p] ||= []).push({ as, nh: ib && b.nh ? b.nh : j.ip, or: b.or, ib, fr: j.b, ifn: j.ai, from: j.ip }); } }
    for (const l of Object.values(t)) l.sort(cmp); } const s = JSON.stringify(N) === JSON.stringify(T); Object.keys(T).forEach(k => delete T[k]); Object.assign(T, N); if (s) break; }
  return T;
}

// ================================================================ BFD
// Une session = un voisin direct + au moins un client (protocole ou route statique) + « bfd interval » sur l'interface.
// Elle n'est Up que si l'autre bout a la sienne, et si UDP 3784 passe dans les deux sens.
function bfdOn(L, j) {
  const r = L.R[j.a], i = r.ifs[j.ai]; if (j.pr === 'ospf') { const p = r.ospf[j.pid]; return !!p && (i.os.bfd === 'on' || (p.bfdAll && i.os.bfd !== 'off')); }
  if (j.pr === 'o3') { const p = r.o3[j.pid] && r.o3[j.pid].afs[j.vrf]; return !!p && (i.o3.bfd === 'on' || (p.bfdAll && i.o3.bfd !== 'off')); }
  if (j.pr === 'eig') { const o = eIf(r, i); return !!o && !!eCfg(o.a, i.name, 'bfd'); } const a = r.bgp && r.bgp.afs[j.vrf], n = a && a.nb[n2ip(j.ip)]; return !!n && !!n.bfd;
}
const CL = { ospf: 'OSPF', o3: 'OSPFv3', eig: 'EIGRP', bgp: 'BGP', st: 'IPv4 Static' };
const sbMatch = (r, s) => r.sbfd.find(b => b.ifn === s.ifn && b.nh === s.nh && !b.un);
const bfdHolds = (L, r, s) => !!sbMatch(r, s) && !((L.c.bfd[r.name + '|' + s.ifn + '|' + n2ip(s.nh)] || {}).st === 'Up'); // la route attend sa session
const echoUse = (A, i, B, j) => A.echo && i.echo && B.echo && j.echo; // l'écho n'est possible que si les deux bouts l'acceptent
// Temps de détection vu d'un bout, en ms. Écho : mon multiplicateur × mon rythme d'écho. Sans écho : celui du voisin × l'intervalle négocié.
function detectOf(A, i, B, j) { const E = echoUse(A, i, B, j), x = i.bfd, y = j.bfd; return E ? { ms: x[2] * Math.max(x[0], y[1]), every: Math.max(x[0], y[1]), echo: true } : { ms: y[2] * Math.max(x[1], y[0]), every: Math.max(x[1], y[0]), echo: false }; }
function bfdCalc(L, adj) {
  const W = {}, add = (rn, ifn, addr, c, fam) => { const i = L.R[rn].ifs[ifn]; if (!i || !i.bfd || !lineUp(i)) return; const k = rn + '|' + ifn + '|' + addr; (W[k] ||= { k, rn, ifn, addr, fam, vrf: i.vrf, cl: [], st: 'Down' }); if (!W[k].cl.includes(c)) W[k].cl.push(c); };
  for (const j of adj) if (bfdOn(L, j)) add(j.a, j.ai, j.pr === 'o3' ? j.ip : n2ip(j.ip), j.pr, j.pr === 'o3' ? 6 : 4);
  for (const r of Object.values(L.R)) for (const b of r.sbfd) if (r.ifs[b.ifn] && ifUp(r.ifs[b.ifn]) && onLink(r.ifs[b.ifn], b.nh) && (b.un || r.routes.some(s => s.ifn === b.ifn && s.nh === b.nh))) add(r.name, b.ifn, n2ip(b.nh), 'st', 4);
  for (const s of Object.values(W)) {
    const r = L.R[s.rn], i = r.ifs[s.ifn], q = peerIf(L, s.rn, s.ifn); if (!q) continue; const me = s.fam === 6 ? f6(llOf(s.rn, s.ifn)) : n2ip(i.ip), m = W[q.r.name + '|' + q.i.name + '|' + me]; if (!m) continue; s.mate = m.k;
    if (s.fam === 4) { const P = (a, b, dp) => ({ src: a, dst: b, proto: 'udp', sp: 49152, dp }); if (![3784].every(d => aclPass(r, i.acg, P(q.i.ip, i.ip, d)) && aclPass(q.r, q.i.acg, P(i.ip, q.i.ip, d)))) { s.acl = true; continue; } }
    Object.assign(s, { det: detectOf(r, i, q.r, q.i), st: 'Up', q: [q.r.name, q.i.name] }); if (q.gap && Math.min(s.det.ms, detectOf(q.r, q.i, r, i).ms) <= q.gap) { s.st = 'Down'; s.flap = true; }
  }
  return W;
}

// ================================================================ calcul complet, jusqu'au point fixe
const adjKey = j => [j.a, j.ai, j.pr].join('|');
function compute(L) {
  linkState(L); const C = L.c = { rib: {}, rib6: {}, adj: [], bfd: {}, trk: {}, eig: {}, bgp: {} }, Rs = Object.values(L.R).filter(r => !r.sw), st = L.st, T = now(L);
  let adj = [...osAdj(L, 4), ...osAdj(L, 6), ...eigAdj(L), ...bgpAdj(L)]; C.bfd = bfdCalc(L, adj);
  // Une session BFD instable emporte ses clients
  const sess = j => C.bfd[j.a + '|' + j.ai + '|' + (j.pr === 'o3' ? j.ip : n2ip(j.ip))];
  adj = adj.filter(j => !(bfdOn(L, j) && sess(j) && sess(j).flap)); const have = new Set(adj.map(adjKey));
  // Coupure silencieuse : interface up, plus rien en face. Sans BFD, le voisinage survit jusqu'à la fin de son minuteur.
  for (const [k, o] of Object.entries(st.adj)) {
    if (have.has(k)) { delete st.ghost[k]; continue; } const r = L.R[o.a], i = r && r.ifs[o.ai]; if (!lineUp(i) || peerIf(L, o.a, o.ai) || i.vrf !== o.vrf || (o.pr === 'o3' ? !o3If(r, i) : i.ip == null) || (o.pr === 'ospf' && !osIf(r, i)) || (o.pr === 'eig' && !eIf(r, i)) || (o.pr === 'bgp' && !r.bgp) || o.bfd) { delete st.ghost[k]; continue; }
    const g = st.ghost[k] ||= { until: T + o.hold }; if (T < g.until) adj.push({ ...o, ghost: true }); else delete st.ghost[k];
  }
  for (const j of adj) j.bfd = bfdOn(L, j) && !!sess(j) && sess(j).st === 'Up';
  C.adj = adj; const of = (pr, r) => adj.filter(j => j.pr === pr && (!r || j.a === r.name)); let sig = '';
  for (let pass = 0; pass < 16; pass++) {
    const n4 = {}, n6 = {}; C.eig = eigTop(L, of('eig')); C.bgp = bgpTab(L, of('bgp'));
    for (const r of Rs) {
      n4[r.name] = {}; n6[r.name] = {}; const g4 = conn4(r, ''), g6 = conn6(r, '');
      for (const v of vrfs(r)) {
        const b = v ? conn4(r, v) : g4, dyn = []; for (const p of Object.values(r.ospf)) if (p.vrf === v) dyn.push(...osRoutes(L, r, p, of('ospf'), 4));
        for (const { a } of eAfs(r)) if (a.vrf === v) for (const [p, l] of Object.entries(C.eig[r.name + '|' + v + '|' + a.as] || {})) for (const x of l) if (x.nh != null && x.d === l[0].d) { const [q, z] = p.split('/'); dyn.push(ent4(ip2n(q), len2mask(+z), { nh: x.nh, via: x.nh, ifn: x.via, code: x.ext ? 'D EX' : 'D', ad: x.ext ? 170 : 90, met: Math.round(x.d / 128), as: a.as })); }
        for (const [p, l] of Object.entries(C.bgp[r.name + '|' + v] || {})) if (l[0].nh) { const [q, z] = p.split('/'), x = l[0], e = lpm(b, x.nh); if (e) dyn.push(ent4(ip2n(q), len2mask(+z), { nh: x.nh, via: x.nh, ifn: e.ifn, code: 'B', ad: x.ib ? 200 : 20, met: 0, asp: x.as })); }
        n4[r.name][v] = mergeRib(b, [...statics(L, r, v, b, dyn, v ? n4[r.name][''] || g4 : b, 4), ...dyn]);
        const c = v ? conn6(r, v) : g6, d6 = []; for (const q of Object.values(r.o3)) if (q.afs[v]) d6.push(...osRoutes(L, r, { ...q.afs[v], pid: q.pid }, of('o3'), 6)); n6[r.name][v] = r.v6r ? mergeRib(c, [...statics(L, r, v, c, d6, v ? n6[r.name][''] || g6 : c, 6), ...d6]) : c;
      }
    }
    C.rib = n4; C.rib6 = n6; C.trk = tracks(L);
    const s2 = JSON.stringify([n4, n6, C.trk], (k, x) => typeof x === 'bigint' ? f6(x) : k === 's' ? undefined : x); if (s2 === sig) break; sig = s2;
  }
  logs(L);
}
const split2 = k => { const i = k.indexOf('|'); return [k.slice(0, i), k.slice(i + 1)]; };
const vT = v => v ? ` vpn vrf ${v}` : '';
function adjMsg(j, up, why) {
  const n = longIf(j.ai); if (j.pr === 'eig') return `%DUAL-5-NBRCHANGE: EIGRP-IPv4 ${j.as}: Neighbor ${n2ip(j.ip)} (${n}) is ${up ? 'up: new adjacency' : 'down: ' + { bfd: 'BFD peer down notified', timer: 'holding time expired', if: 'interface down', cfg: 'Interface PEER-TERMINATION received' }[why]}`;
  if (j.pr === 'bgp') return `%BGP-5-ADJCHANGE: neighbor ${n2ip(j.ip)}${vT(j.vrf)} ${up ? 'Up' : 'Down ' + { bfd: 'BFD adjacency down', timer: 'BGP Notification sent', if: 'Interface flap', cfg: 'Peer closed the session' }[why]}`;
  return `%OSPF${j.pr === 'o3' ? 'v3' : ''}-5-ADJCHG: Process ${j.pid},${j.pr === 'o3' ? ' IPv6,' : ''} Nbr ${n2ip(j.rid)} on ${n} from ${up ? 'LOADING to FULL, Loading Done' : 'FULL to DOWN, Neighbor Down: ' + { bfd: 'BFD node down', timer: 'Dead timer expired', if: 'Interface down or detached', cfg: 'Dead timer expired' }[why]}`;
}
function logs(L) {
  const C = L.c, st = L.st, T = now(L), ifs = {}, adj = {}, bfd = {}, why = {};
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) ifs[r.name + '|' + i.name] = i.shut ? 'a' : i.pd ? 'd' : 'u';
  for (const j of C.adj) { const { ghost, ...o } = j; adj[adjKey(j)] = o; } for (const s of Object.values(C.bfd)) bfd[s.k] = { st: s.st, cl: s.cl, ld: (st.bfd[s.k] || {}).ld || nextLd(st, s.rn), echo: s.det ? s.det.echo : (st.bfd[s.k] || {}).echo, flap: s.flap };
  for (const [k, v] of Object.entries(ifs)) { const o = st.ifs[k]; if (o === v) continue; st.t['if' + k] = T; const [rn, ifn] = split2(k), n = longIf(ifn); if (o == null || isLo(ifn) || isSub(ifn)) continue; emit(L, rn, v === 'a' ? `%LINK-5-CHANGED: Interface ${n}, changed state to administratively down` : `%LINK-3-UPDOWN: Interface ${n}, changed state to ${v === 'd' ? 'down' : 'up'}`); if ((v === 'u') !== (o === 'u')) emit(L, rn, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to ${v === 'u' ? 'up' : 'down'}`); }
  // BFD : créée, montée, tombée (avec sa raison), détruite
  const pc = cl => CL[cl[0]].replace('IPv4 Static', 'IPv4 Static'), H = k => ((bfd[k] || st.bfd[k] || {}).ld || 4097) - 4096;
  for (const [k, o] of Object.entries(st.bfd)) { const s = bfd[k], [rn, rest] = split2(k), ifn = rest.split('|')[0], i = L.R[rn].ifs[ifn]; if (o.st === 'Up' && (!s || s.st !== 'Up')) { why[rn + '|' + ifn] = 1; const rs = !lineUp(i) || (!s && peerIf(L, rn, ifn)) ? null : peerIf(L, rn, ifn) && !(s && (s.flap || C.bfd[k].acl)) ? 'RX ADMINDOWN' : o.echo ? 'ECHO FAILURE' : 'DETECT TIMER EXPIRED'; if (rs) emit(L, rn, `%BFDFSM-6-BFD_SESS_DOWN: BFD-SYSLOG: BFD session ld:${o.ld} handle:${H(k)},is going Down Reason: ${rs}`); } if (!s) emit(L, rn, `%BFD-6-BFD_SESS_DESTROYED: BFD-SYSLOG: bfd_session_destroyed,  ld:${o.ld} neigh proc:${pc(o.cl)}, handle:${H(k)} act`); }
  for (const [k, s] of Object.entries(bfd)) { const o = st.bfd[k], [rn, rest] = split2(k), [ifn, ad_] = rest.split('|'); if (!o) emit(L, rn, `%BFD-6-BFD_SESS_CREATED: BFD-SYSLOG: bfd_session_created, neigh ${ad_} proc:${pc(s.cl)}, idb:${longIf(ifn)} handle:${H(k)} act`); if (s.st === 'Up' && (!o || o.st !== 'Up')) { st.t['bf' + k] = T; emit(L, rn, `%BFDFSM-6-BFD_SESS_UP: BFD-SYSLOG: BFD session ld:${s.ld} handle:${H(k)} is going UP`); } if (s.flap && !(o && o.flap)) for (let n = 0; n < 2; n++) { emit(L, rn, `%BFDFSM-6-BFD_SESS_UP: BFD-SYSLOG: BFD session ld:${s.ld} handle:${H(k)} is going UP`); emit(L, rn, `%BFDFSM-6-BFD_SESS_DOWN: BFD-SYSLOG: BFD session ld:${s.ld} handle:${H(k)},is going Down Reason: ${n ? 'RX DOWN' : 'ECHO FAILURE'}`); for (const c of s.cl) if (c === 'ospf') { const i = L.R[rn].ifs[ifn], q = peerIf(L, rn, ifn), u = q && osIf(q.r, q.i); if (u && osIf(L.R[rn], i)) emit(L, rn, adjMsg({ pr: 'ospf', pid: osIf(L.R[rn], i).p.pid, rid: ridOf(q.r, u.p), ai: ifn }, false, 'bfd')); } } }
  for (const [k, o] of Object.entries(st.adj)) if (!adj[k]) { const i = L.R[o.a] && L.R[o.a].ifs[o.ai]; emit(L, o.a, adjMsg(o, false, !lineUp(i) ? 'if' : o.bfd && (why[o.a + '|' + o.ai] || !bfd[o.a + '|' + o.ai]) && !peerIf(L, o.a, o.ai) || (o.bfd && why[o.a + '|' + o.ai]) ? 'bfd' : peerIf(L, o.a, o.ai) ? 'cfg' : 'timer')); }
  for (const [k, o] of Object.entries(adj)) if (!st.adj[k]) { st.t['ad' + k] = T; emit(L, o.a, adjMsg(o, true)); }
  for (const [k, v] of Object.entries(C.trk)) { if (st.trk[k] === v) continue; const [rn, n] = split2(k), had = st.trk[k] != null; st.t['tk' + k] = T; if (had || v) emit(L, rn, `%TRACK-6-STATE: ${n} ${trkName(L.R[rn].trk[n])} ${v ? 'Down -> Up' : 'Up -> Down'}`); }
  st.ifs = ifs; st.adj = adj; st.bfd = bfd; st.trk = { ...C.trk };
}
const nextLd = (st, rn) => 4097 + (st.t['ld' + rn] = (st.t['ld' + rn] ?? -1) + 1);
// Le temps passe : un minuteur de voisinage est-il arrivé au bout ?
function tick(L) { const T = now(L); if (Object.values(L.st.ghost).some(g => T >= g.until)) { compute(L); return true; } return Object.keys(L.st.ghost).length > 0; }

// ================================================================ running-config
const adT = x => x.wc === FULL ? 'any' : x.wc === 0 ? 'host ' + n2ip(x.ip) : `${n2ip(x.ip)} ${n2ip(x.wc)}`;
const PN = { 53: 'domain', 80: 'www', 23: 'telnet', 179: 'bgp', 514: 'syslog', 162: 'snmptrap', 123: 'ntp' };
const pn = (x, pr) => x === 514 && pr === 'tcp' ? 514 : PN[x] || x;
const aclText = x => typeof x.s === 'string' ? `${x.act} ${x.proto} ${x.s}${x.sp != null ? ' eq ' + pn(x.sp, x.proto) : ''} ${x.d}${x.dp != null ? ' eq ' + pn(x.dp, x.proto) : ''}` : `${x.act} ${x.proto} ${adT(x.s)}${x.sp != null ? ' eq ' + pn(x.sp, x.proto) : ''} ${adT(x.d)}${x.dp != null ? ' eq ' + pn(x.dp, x.proto) : ''}`;
function setText(e) { // commandes set, telles que saisies
  const s = e.set, o = [], ip = x => x.map(n2ip).join(' '); if (s.vrf != null) o.push(s.vrf ? 'set vrf ' + s.vrf : 'set global'); for (const v of s.va || []) o.push(`set ip ${v.vrf ? `vrf ${v.vrf} ` : ''}next-hop verify-availability ${n2ip(v.ip)} ${v.seq} track ${v.trk}`);
  if (s.vnh) o.push(`set ip vrf ${s.vnh.vrf} next-hop ${ip(s.vnh.l)}`); if (s.gnh) o.push('set ip global next-hop ' + ip(s.gnh)); if (s.nh) o.push('set ip next-hop ' + ip(s.nh)); if (s.rec != null) o.push('set ip next-hop recursive ' + n2ip(s.rec)); if (s.oif) o.push('set interface ' + s.oif.map(longIf).join(' ')); if (s.dnh) o.push('set ip default next-hop ' + ip(s.dnh));
  if (s.dscp != null) o.push('set ip dscp ' + s.dscp); if (s.prec != null) o.push('set ip precedence ' + s.prec); if (s.vnh6) o.push(`set ipv6 vrf ${s.vnh6.vrf} next-hop ${s.vnh6.l.join(' ')}`); if (s.gnh6) o.push('set ipv6 global next-hop ' + s.gnh6.join(' ')); if (s.nh6) o.push('set ipv6 next-hop ' + s.nh6.join(' ')); if (s.dnh6) o.push('set ipv6 default next-hop ' + s.dnh6.join(' ')); return o;
}
function ifText(r, i) {
  const o = ['interface ' + longIf(i.name)]; if (i.desc) o.push(' description ' + i.desc); if (r.sw) { if (i.shut) o.push(' shutdown'); return o; } if (i.bw) o.push(' bandwidth ' + i.bw); if (i.dly != null) o.push(' delay ' + i.dly); if (i.vlan != null) o.push(' encapsulation dot1Q ' + i.vlan); if (i.vrf) o.push((r.vrf[i.vrf] || {}).old ? ' ip vrf forwarding ' + i.vrf : ' vrf forwarding ' + i.vrf);
  for (const v of i.rcv) o.push(' ip vrf receive ' + v); o.push(i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address'); if (!i.redir) o.push(' no ip redirects'); if (i.acg) o.push(` ip access-group ${i.acg} in`); if (i.acgOut) o.push(` ip access-group ${i.acgOut} out`); if (i.pol) o.push(' ip policy route-map ' + i.pol);
  const s = i.os, t = i.o3; if (s.net) o.push(' ip ospf network ' + (s.net === 'p2p' ? 'point-to-point' : 'broadcast')); if (s.hello) o.push(' ip ospf hello-interval ' + s.hello); if (s.dead) o.push(' ip ospf dead-interval ' + s.dead); if (s.bfd) o.push(' ip ospf bfd' + (s.bfd === 'off' ? ' disable' : '')); if (s.pid != null) o.push(` ip ospf ${s.pid} area ${s.area}`); if (s.cost) o.push(' ip ospf cost ' + s.cost);
  for (const a of i.ip6) o.push(` ipv6 address ${a.a}/${a.l}`); if (i.en6) o.push(' ipv6 enable'); if (i.acg6) o.push(` ipv6 traffic-filter ${i.acg6} in`); if (i.pol6) o.push(' ipv6 policy route-map ' + i.pol6); if (i.bfd) o.push(` bfd interval ${i.bfd[0]} min_rx ${i.bfd[1]} multiplier ${i.bfd[2]}`); if (!i.echo) o.push(' no bfd echo');
  if (t.net) o.push(' ospfv3 network ' + (t.net === 'p2p' ? 'point-to-point' : 'broadcast')); if (t.bfd) o.push(' ospfv3 bfd' + (t.bfd === 'off' ? ' disable' : '')); if (t.cost) o.push(' ospfv3 cost ' + t.cost); if (t.pid != null) o.push(` ospfv3 ${t.pid} ipv6 area ${t.area}`); if (i.shut) o.push(' shutdown'); return o;
}
const passTxt = (p, ind) => p.passDef ? [ind + 'passive-interface default', ...p.act.map(x => ind + 'no passive-interface ' + longIf(x))] : p.pass.map(x => ind + 'passive-interface ' + longIf(x));
const redTxt = (p, ind) => Object.entries(p.red).map(([k, v]) => `${ind}redistribute ${k}${v !== true ? ' ' + v : ''}`);
function runText(r) {
  const o = ['!', 'version 17.12', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', '!', 'hostname ' + r.host, '!']; const X = a => o.push(...a);
  if (!r.sw) {
  for (const [n, v] of Object.entries(r.vrf)) { if (v.old) X(['ip vrf ' + n, ...(v.desc ? [' description ' + v.desc] : []), ...(v.rd ? [' rd ' + v.rd] : []), '!']); else X(['vrf definition ' + n, ...(v.desc ? [' description ' + v.desc] : []), ...(v.rd ? [' rd ' + v.rd] : []), ' !', ...(v.af4 ? [' address-family ipv4', ' exit-address-family'] : []), ...(v.af6 ? [...(v.af4 ? [' !'] : []), ' address-family ipv6', ' exit-address-family'] : []), '!']); }
  if (r.v6r) X(['ipv6 unicast-routing', '!']); if (!r.echo) X(['no bfd echo', '!']); if (r.slow !== 1000) X(['bfd slow-timers ' + r.slow, '!']);
  for (const [n, t] of Object.entries(r.trk)) X([`track ${n} ${trkName(t)}`, '!']);
  }
  for (const n of Object.keys(r.ifs).sort((a, b) => isLo(b) - isLo(a) || ifOrder(a, b))) X([...ifText(r, r.ifs[n]), '!']);
  if (r.sw) { o.push('end'); return o.join('\n'); }
  for (const E of Object.values(r.eig)) X(['router eigrp ' + E.name, ...Object.values(E.afs).flatMap(a => [' !', ` address-family ipv4 unicast ${a.vrf ? `vrf ${a.vrf} ` : ''}autonomous-system ${a.as}`, ...Object.entries(a.ifs).flatMap(([n, x]) => ['  !', '  af-interface ' + (n === 'default' ? n : longIf(n)), ...(x.hello ? ['   hello-interval ' + x.hello] : []), ...(x.hold ? ['   hold-time ' + x.hold] : []), ...(x.bfd != null ? [(x.bfd ? '   ' : '   no ') + 'bfd'] : []), ...(x.pass != null ? [(x.pass ? '   ' : '   no ') + 'passive-interface'] : []), '  exit-af-interface']), '  !', '  topology base', ...redTxt(a, '   '), '  exit-af-topology', ...a.nets.map(n => `  network ${n2ip(n.p)} ${n2ip(n.wc)}`), ...(a.rid != null ? ['  eigrp router-id ' + n2ip(a.rid)] : []), ' exit-address-family']), '!']);
  for (const q of Object.values(r.o3)) X(['router ospfv3 ' + q.pid, ...Object.values(q.afs).flatMap(p => [' !', ' address-family ipv6 unicast' + (p.vrf ? ' vrf ' + p.vrf : ''), ...(p.rid != null ? ['  router-id ' + n2ip(p.rid)] : []), ...redTxt(p, '  '), ...passTxt(p, '  '), ...(p.defO ? ['  default-information originate' + (p.defO === 'always' ? ' always' : '')] : []), ...(p.bfdAll ? ['  bfd all-interfaces'] : []), ' exit-address-family']), '!']);
  for (const p of Object.values(r.ospf)) X([`router ospf ${p.pid}${p.vrf ? ' vrf ' + p.vrf : ''}`, ...(p.rid != null ? [' router-id ' + n2ip(p.rid)] : []), ...(p.lite ? [' capability vrf-lite'] : []), ...redTxt(p, ' '), ...passTxt(p, ' '), ...p.nets.map(n => ` network ${n2ip(n.p)} ${n2ip(n.wc)} area ${n.area}`), ...(p.defO ? [' default-information originate' + (p.defO === 'always' ? ' always' : '')] : []), ...(p.bfdAll ? [' bfd all-interfaces'] : []), '!']);
  if (r.bgp) { const B = r.bgp, nb = (a, ind) => Object.entries(a.nb).flatMap(([ip, n]) => [`${ind}neighbor ${ip} remote-as ${n.as || ''}`, ...(n.desc ? [`${ind}neighbor ${ip} description ${n.desc}`] : []), ...(n.shut ? [`${ind}neighbor ${ip} shutdown`] : []), ...(n.bfd ? [`${ind}neighbor ${ip} fall-over bfd`] : []), ...(a.vrf && n.act ? [`${ind}neighbor ${ip} activate`] : [])]); X(['router bgp ' + B.as, ...(B.rid != null ? [' bgp router-id ' + n2ip(B.rid)] : []), ' bgp log-neighbor-changes', ...Object.values(B.afs).flatMap(a => { const d = a.vrf ? '  ' : ' ', b = [...a.nets.map(n => `${d}network ${n2ip(n.p)} mask ${n2ip(n.m)}`), ...redTxt(a, d), ...nb(a, d)]; return a.vrf ? [' !', ' address-family ipv4 vrf ' + a.vrf, ...b, ' exit-address-family'] : b; }), '!']); }
  for (const b of r.sbfd) o.push(`ip route static bfd ${longIf(b.ifn)} ${n2ip(b.nh)}${b.un ? ' unassociate' : ''}`);
  for (const s of r.routes) o.push(`ip route ${s.vrf ? 'vrf ' + s.vrf + ' ' : ''}${n2ip(s.p)} ${n2ip(s.m)}${s.ifn ? ' ' + longIf(s.ifn) : ''}${s.nh != null ? ' ' + n2ip(s.nh) : ''}${s.glob ? ' global' : ''}${s.ad !== 1 ? ' ' + s.ad : ''}${s.trk != null ? ' track ' + s.trk : ''}${s.name ? ' name ' + s.name : ''}`);
  if (r.routes.length) o.push('!'); if (r.lpol) X(['ip local policy route-map ' + r.lpol, '!']);
  for (const [n, a] of Object.entries(r.acl)) X([`ip access-list ${a.std ? 'standard' : 'extended'} ${n}`, ...a.e.map(x => ` ${x.seq} ${a.std ? `${x.act} ${adT(x.s).replace(/^host (?=.*)/, '')}` : aclText(x)}`), '!']);
  for (const [n, s] of Object.entries(r.sla)) { o.push('ip sla ' + n); if (s.dst != null) { o.push(` icmp-echo ${n2ip(s.dst)}${s.srcIf ? ' source-interface ' + longIf(s.srcIf) : s.srcIp != null ? ' source-ip ' + n2ip(s.srcIp) : ''}`); if (s.vrf) o.push('  vrf ' + s.vrf); if (s.freq !== 60) o.push('  frequency ' + s.freq); } if (s.sched) o.push(`ip sla schedule ${n} life forever start-time now`); }
  for (const s of r.routes6) o.push(`ipv6 route ${s.vrf ? 'vrf ' + s.vrf + ' ' : ''}${s.p}/${s.l}${s.ifn ? ' ' + longIf(s.ifn) : ''}${s.nh != null ? ' ' + s.nh : ''}${s.ad !== 1 ? ' ' + s.ad : ''}`);
  if (r.lpol6) o.push('ipv6 local policy route-map ' + r.lpol6); if (r.routes6.length || r.lpol6 || Object.keys(r.sla).length) o.push('!');
  for (const [n, a] of Object.entries(r.acl6)) X(['ipv6 access-list ' + n, ...a.e.map(x => ` sequence ${x.seq} ${aclText(x)}`), '!']);
  for (const [n, m] of Object.entries(r.rm)) for (const [s, e] of Object.entries(m).sort((a, b) => a[0] - b[0])) X([`route-map ${n} ${e.act} ${s} `, ...(e.desc ? [' description ' + e.desc] : []), ...(e.m4 ? [' match ip address ' + e.m4] : []), ...(e.m6 ? [' match ipv6 address ' + e.m6] : []), ...(e.len ? [` match length ${e.len.join(' ')}`] : []), ...setText(e).map(x => ' ' + x), '!']);
  o.push('end'); return o.join('\n');
}
const saved = r => r.startup === runText(r) && r.startup !== r.init;

// ================================================================ API des objectifs : c(L, api)
const N = x => /:/.test(x) ? p6(x) : ip2n(x);
const api = {
  ip2n, n2ip, pk, p6, f6, R: (L, rn) => L.R[rn], ifc: (L, rn, ifn) => (L.R[rn] || { ifs: {} }).ifs[ifn] || null, up: (L, rn, ifn) => lineUp(L.R[rn].ifs[ifn]),
  addr: (L, rn, ifn, cidr, vrf) => { const i = L.R[rn].ifs[ifn]; if (!i || (vrf != null && i.vrf !== vrf)) return false; if (/:/.test(cidr)) { const q = pp6(cidr); return i.ip6.some(a => a.l === q.l && p6(a.a) === q.n); } return i.ip != null && `${n2ip(i.ip)}/${bits(i.mask)}` === cidr; },
  adj: (L, rn, ifn, pr = 'ospf') => L.c.adj.find(a => a.a === rn && a.ai === ifn && a.pr === pr && !a.ghost) || null,
  rib: (L, rn, v, pfx) => { const f = /:/.test(pfx) ? 6 : 4, k = f === 6 ? (q => f6(net6(q.n, q.l)) + '/' + q.l)(pp6(pfx)) : pfx; return ribOf(L, rn, v, f).find(e => e.k === k) || null; }, table: (L, rn, v, f) => ribOf(L, rn, v, f),
  route: (L, rn, v, dst) => lpm(ribOf(L, rn, v, /:/.test(dst) ? 6 : 4), N(dst)), ping: (L, rn, v, dst, src) => probe(L, rn, v, { dst: N(dst), src: src ? N(src) : null }) === '!',
  flow: (L, a, b, x) => flow(L, a, b, { ...x }), can: (L, a, b, x) => flow(L, a, b, { ...x }).ok, via: (L, a, b, rn, x) => { const f = flow(L, a, b, { ...x }); return f.ok && f.path.includes(rn); },
  policy: (L, rn, p) => { const r = L.R[rn]; return walk(L, rn, p.vrf || '', { ...p, src: N(p.src), dst: N(p.dst) }).hops.map(h => h.r); },
  bfd: (L, rn, ifn, cl) => Object.values(L.c.bfd).find(s => s.rn === rn && s.ifn === ifn && (!cl || s.cl.includes(cl))) || null, detect: (L, rn, ifn) => { const s = Object.values(L.c.bfd).find(z => z.rn === rn && z.ifn === ifn && z.st === 'Up'); return s ? s.det.ms : null; },
  trk: (L, rn, n) => trkUp(L, L.R[rn], n), saved: (L, ...rs) => rs.every(r => saved(L.R[r])),
  // Et si… ? f modifie une copie du réseau ; « after » laisse ensuite passer autant de millisecondes
  whatIf: (L, f, after = 0) => { const M = restore(L.spec, snapshot(L)); M.mute = true; f(M); compute(M); if (after) { M.skew = after; compute(M); } return M; },
  cut: (L, sw, port, after = 900) => api.whatIf(L, M => { M.R[sw].ifs[port].shut = true; }, after),
};
Object.assign(NS, { ip2n, n2ip, bits, validMask, len2mask, netOf, pk, FULL, p6, f6, net6, pp6, isLL, pad, lpad, hash, hms, now, stamp, clone, normIf, longIf, isLo, isSub, baseOf, ifOrder, macOf, llOf, mkIf, mkOspf, mkO3af, mkEaf, mkBaf, createLab, snapshot, restore, emit, linkOf, lineUp, ifUp, ifUp6, v6on, peerIf, hostsOn, hostBy, hostOk, aclEnt, aclText, aclPass, adT, vrfs, lpm, ribOf, nextHop, onLink, inPfx, pbrDecide, walk, back, swap, srcFor, probe, flow, trkName, slaUp, trkUp, osIf, o3If, osPass, osCost, osType, osHello, osDead, ridOf, eAfs, eIf, eCfg, eHold, eHello, eMet, bfdOn, CL, detectOf, echoUse, compute, tick, setText, ifText, runText, saved, ad, api });
})(typeof window !== 'undefined' ? window : globalThis);

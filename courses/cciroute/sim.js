/* Uptime — cours CCIE « Plusieurs tables, plusieurs protocoles » : modèle pur (sans DOM) d'un réseau IOS XE 17.9 double pile.
   Base : moteur du cours enavrf (VRF, PBR, BFD, suivi) ; la redistribution suit les règles de celui d'enaredist.
   Ce qui est neuf : une « table » est un trio (routeur, VRF, famille). Protocoles, filtres, redistributions, fuites par
   route-target ou par map, paires VASI, authentification et MTU agissent tous par table.
     sim.js            adresses, état, liens, listes, route-maps, clés, PBR, acheminement, sondes, API des objectifs
     sim-protocoles.js voisinages, OSPF, EIGRP, BGP, redistribution, fuites, BFD, équilibre, journaux
     sim-config.js     running-config
   Les adresses IPv4 sont des nombres, les IPv6 des BigInt : typeof suffit à connaître la famille. */
(function (G) {
'use strict';
const NS = G.CRT = {};

// ================================================================ adresses, noms, horloge
const ip2n = s => { if (typeof s !== 'string') return null; const p = s.split('.'); if (p.length !== 4) return null; let n = 0; for (const x of p) { if (!/^\d{1,3}$/.test(x) || +x > 255) return null; n = n * 256 + +x; } return n; };
const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const bits = m => { let c = 0; m >>>= 0; while (m) { c += m & 1; m >>>= 1; } return c; };
const validMask = m => { const inv = (~m) >>> 0; return ((inv + 1) & inv) === 0; };
const len2mask = l => l <= 0 ? 0 : (0xFFFFFFFF << (32 - l)) >>> 0;
const netOf = (a, m) => (a & m) >>> 0;
const FULL = 0xFFFFFFFF, ALL6 = (1n << 128n) - 1n;
const memo = f => { const M = new Map(); return s => { if (M.has(s)) return M.get(s); const v = f(s); if (M.size > 5000) M.clear(); M.set(s, v); return v; }; };
const p6 = memo(s => {
  if (typeof s !== 'string') return null; s = s.trim().toLowerCase(); if (!s || /[^0-9a-f:]/.test(s) || /:::/.test(s) || !s.includes(':')) return null;
  const hv = s.split('::'); if (hv.length > 2) return null; const grp = x => x === '' ? [] : x.split(':'), h = grp(hv[0]), t = hv.length === 2 ? grp(hv[1]) : [];
  if ([...h, ...t].some(g => !/^[0-9a-f]{1,4}$/.test(g))) return null; const fill = 8 - h.length - t.length; if (hv.length === 2 ? fill < 1 : fill !== 0) return null;
  return [...h, ...Array(fill).fill('0'), ...t].reduce((a, g) => (a << 16n) | BigInt(parseInt(g, 16)), 0n);
});
const f6 = memo(n => { // forme canonique (RFC 5952), en majuscules comme IOS
  const g = []; for (let i = 7; i >= 0; i--) g.push(Number((n >> BigInt(i * 16)) & 0xffffn)); let bs = -1, bl = 0;
  for (let i = 0; i < 8;) { if (g[i] === 0) { let j = i; while (j < 8 && g[j] === 0) j++; if (j - i > bl && j - i > 1) { bs = i; bl = j - i; } i = j; } else i++; }
  const hx = a => a.map(x => x.toString(16)).join(':'); return (bs < 0 ? hx(g) : hx(g.slice(0, bs)) + '::' + hx(g.slice(bs + bl))).toUpperCase();
});
const mask6 = l => l <= 0 ? 0n : (ALL6 >> BigInt(128 - l)) << BigInt(128 - l);
const net6 = (n, l) => n & mask6(l);
const pp6 = s => { const m = /^([^/\s]+)\/(\d{1,3})$/.exec(String(s || '').trim()); if (!m) return null; const n = p6(m[1]), l = +m[2]; return n == null || l > 128 ? null : { n, l }; };
const isLL = n => (n >> 118n) === 0x3fan;
// --- la même chose pour les deux familles
const famOf = a => typeof a === 'bigint' ? 6 : 4;
const netA = (a, l) => typeof a === 'bigint' ? net6(a, l) : netOf(a, len2mask(l));
const ad = a => typeof a === 'bigint' ? f6(a) : n2ip(a);
const N = s => /:/.test(s) ? p6(s) : ip2n(s);
const kOf = (a, l) => ad(netA(a, l)) + '/' + l;
const pk = memo(s => { const m = /^([^/\s]+)\/(\d{1,3})$/.exec(String(s || '').trim()), a = m && N(m[1]); if (a == null || +m[2] > (famOf(a) === 6 ? 128 : 32)) return null; const l = +m[2]; return { a: netA(a, l), len: l, f: famOf(a), k: kOf(a, l), host: a }; });
const ent = (a, l, o) => ({ k: kOf(a, l), a: netA(a, l), len: l, f: famOf(a), ...o });
const inPfx = (e, x) => e.f === famOf(x) && netA(x, e.len) === e.a;
const cmpA = (x, y) => x.f - y.f || (x.a < y.a ? -1 : x.a > y.a ? 1 : x.len - y.len);
const full = f => f === 6 ? 128 : 32;
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; return h >>> 0; };
const hms = s => { s = Math.max(0, s | 0); return [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(x => String(x).padStart(2, '0')).join(':'); };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const now = L => Date.now() + (L && L.skew || 0);
const stamp = L => { const d = new Date(now(L)); return `*${MON[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${hms(d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}: `; };
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['tengigabitethernet', 'Te', 'TenGigabitEthernet'], ['loopback', 'Lo', 'Loopback'], ['null', 'Nu', 'Null'], ['vasileft', 'vasileft', 'vasileft'], ['vasiright', 'vasiright', 'vasiright']];
const normIf = t => { const m = /^([a-z]+)\s*(\d+(?:\/\d+)*(?:\.\d+)?)$/i.exec(String(t).trim()); if (!m) return null; const k = m[1].toLowerCase(), h = IFT.filter(x => x[0].startsWith(k) || x[1].toLowerCase() === k); if (h.length !== 1 || (m[2].includes('.') && h[0][1] !== 'Gi')) return null; return h[0][1] + m[2]; };
const longIf = n => { const x = IFT.find(i => String(n).startsWith(i[1])); return x ? x[2] + n.slice(x[1].length) : n; };
const isLo = n => n.startsWith('Lo'), isSub = n => n.includes('.'), isVasi = n => n.startsWith('vasi'), baseOf = n => n.split('.')[0];
const ifOrder = (a, b) => { const k = x => { const m = /^(\D+)([\d/]+)(?:\.(\d+))?$/.exec(x); return [{ Gi: 0, Te: 1, Lo: 5, vasileft: 7, vasiright: 8 }[m[1]] ?? 9, ...m[2].split('/').map(Number), m[3] ? +m[3] : -1]; }, A = k(a), B = k(b); for (let i = 0; i < Math.max(A.length, B.length); i++) if ((A[i] ?? -1) !== (B[i] ?? -1)) return (A[i] ?? -1) - (B[i] ?? -1); return 0; };
const macOf = s => { const h = hash(s).toString(16).padStart(8, '0'); return `5254.00${h.slice(0, 2)}.${h.slice(2, 6)}`; };
const LLC = {}; // adresse lien-local EUI-64, dérivée de la MAC simulée
const llOf = (rn, ifn) => LLC[rn + '|' + baseOf(ifn)] ??= (() => { const h = macOf(rn + baseOf(ifn)).replace(/\./g, ''), b = h.match(/../g).map(x => parseInt(x, 16)); b[0] ^= 2; const e = [b[0], b[1], b[2], 255, 254, b[3], b[4], b[5]]; return (0xfe80n << 112n) | e.reduce((a, x) => (a << 8n) | BigInt(x), 0n); })();

// ================================================================ fabrique de l'état (JSON pur)
const mkIf = name => ({ name, ip: null, mask: null, ip6: [], en6: false, shut: false, pd: false, desc: '', vrf: '', vlan: null, mtu: null, mtu4: null, mtu6: null, acg: null, acgOut: null, acg6: null, bw: null, dly: null, pol: null, pol6: null, rcv: [], bfd: null, echo: true, os: { pid: null, area: null, cost: null, net: null, hello: null, dead: null, bfd: null, auth: null, kc: null, keys: {}, txt: null, mi: false }, o3: { pid: null, area: null, cost: null, net: null, hello: null, dead: null, bfd: null, auth: null, kc: null, keys: {}, mi: false } });
const mkVrf = () => ({ rd: null, desc: '', af4: false, af6: false, imp: { 0: [], 4: [], 6: [] }, exp: { 0: [], 4: [], 6: [] }, im: { 4: null, 6: null }, em: { 4: null, 6: null }, iu: null, eu: { 4: null, 6: null } });
const mkProto = () => ({ rid: null, redist: {}, dl: [], dist: [], defMet: null, maxPaths: 4 });
const mkOspf = (pid, vrf, f = 4) => ({ kind: 'ospf', f, pid, vrf, ...mkProto(), nets: [], pass: [], passDef: false, act: [], defO: null, ad: { intra: 110, inter: 110, ext: 110 }, sums: [], fl: [], aauth: {}, bfdAll: false, lite: false });
const mkEaf = (name, f, vrf, as) => ({ kind: 'eigrp', name, f, vrf, as, ...mkProto(), nets: [], ifs: {}, ad: { int: 90, ext: 170 }, stub: null, variance: 1 });
const mkBaf = (f, vrf) => ({ kind: 'bgp', f, vrf, ...mkProto(), nb: {}, nets: [], aggs: [], ad: { ext: 20, int: 200, loc: 200 }, rint: false, defO: false });
const mkR = name => ({ name, host: name, sw: false, v6r: false, vrf: {}, ifs: {}, routes: [], osp: [], o3: {}, eig: {}, bgp: null, sbfd: [], echo: true, slow: 1000, kc: {}, acl: {}, acl6: {}, pl: {}, rm: {}, hits: {}, sla: {}, trk: {}, lpol: null, lpol6: null, log: [], out: [], dbg: {}, startup: null, init: null });
const freshSt = () => ({ t: {}, ifs: {}, adj: {}, bfd: {}, trk: {}, ghost: {}, inj: {}, src: {}, rt: {}, errs: {}, next: null, boot: 0 });

// Une mission est une définition quelconque : { routers: { NOM: { phy, cfg, sw, host } }, links, hosts, after }. Rien ne dépend de son identifiant.
function createLab(spec) {
  const L = { spec, R: {}, st: freshSt(), quiet: true, mute: false, c: null, skew: 0 };
  for (const [rn, rs] of Object.entries(spec.routers)) { if (rs.host) continue; const r = mkR(rn); r.sw = !!rs.sw; for (const ifn of rs.phy || []) { r.ifs[ifn] = mkIf(ifn); r.ifs[ifn].shut = !!rs.off; } L.R[rn] = r; }
  for (const [rn, rs] of Object.entries(spec.routers)) if (rs.cfg) { const S = NS.session(L, rn); S.mode = 'conf'; for (const line of rs.cfg.split('\n')) { const t = line.trim(); if (!t || t === '!') continue; const o = NS.exec(S, t); if (o && /\^|Incomplete|Ambiguous|simulateur|not configured|Specify remote/.test(o.out || '')) throw new Error(`${spec.id} ${rn} : configuration initiale refusée : ${t}\n${o.out}`); } }
  L.quiet = false; L.mute = true; NS.compute(L); if (spec.after) { spec.after(L, NS); NS.compute(L); }
  for (const r of Object.values(L.R)) { r.startup = r.init = NS.runText(r); r.out.length = 0; r.log = r.log.slice(-40); }
  L.mute = false; return L;
}
const snapshot = L => JSON.stringify({ v: 1, R: Object.fromEntries(Object.entries(L.R).map(([k, r]) => [k, { ...r, out: [], log: r.log.slice(-60) }])), st: L.st });
function restore(spec, s) {
  const o = typeof s === 'string' ? JSON.parse(s) : s; if (!o || o.v !== 1 || !o.R) throw new Error('instantané cciroute incompatible');
  const L = { spec, R: o.R, st: Object.assign(freshSt(), o.st), quiet: false, mute: true, c: null, skew: 0 };
  for (const r of Object.values(L.R)) r.out = []; NS.compute(L); L.mute = false; return L;
}
function emit(L, rn, line) { const r = L.R[rn]; if (L.quiet || !r) return; const s = stamp(L) + line; r.log.push(s); if (r.log.length > 200) r.log.shift(); if (!L.mute) r.out.push(s); }

// ================================================================ liens et interfaces
// Un lien : ['A:if', 'B:if', { via, a, b, t, gap, mtu }]. « via » : commutateur de l'opérateur, a et b ses ports d'accès, t son cœur.
// « mtu » : plus grand paquet que le chemin transporte vraiment ; au-delà, il est jeté sans un mot. « gap » : micro-coupures, en ms.
const split = k => { const i = k.indexOf(':'); return [k.slice(0, i), k.slice(i + 1)]; };
function linkOf(L, rn, base) { const k = rn + ':' + base; for (const [a, b, o = {}] of L.spec.links || []) { if (a === k) return { o: b, x: o, me: o.a, ot: o.b }; if (b === k) return { o: a, x: o, me: o.b, ot: o.a }; } return null; }
const mateOf = n => n.startsWith('vasileft') ? 'vasiright' + n.slice(8) : 'vasileft' + n.slice(9);
const swUp = (L, l, p) => { const s = L.R[l.x.via]; return !s || !p || !s.ifs[p] || !s.ifs[p].shut; };
function linkState(L) {
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) if (!isLo(i.name) && !isSub(i.name)) {
    i.pd = false; if (isVasi(i.name)) { const m = r.ifs[mateOf(i.name)]; i.pd = !m || m.shut; continue; }
    const l = linkOf(L, r.name, i.name); if (!l) continue;
    if (l.x.via) i.pd = !swUp(L, l, l.me); else { const [b, j] = split(l.o), x = L.R[b] && L.R[b].ifs[j]; i.pd = !x || x.shut; }
  }
  for (const r of Object.values(L.R)) if (r.sw) for (const [a, b, o = {}] of L.spec.links || []) if (o.via === r.name) for (const [e, p] of [[a, o.a], [b, o.b]]) { const [n, j] = split(e); if (r.ifs[p]) r.ifs[p].pd = L.R[n].ifs[j].shut; }
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) if (isSub(i.name)) { const p = r.ifs[baseOf(i.name)]; i.pd = !p || p.shut || p.pd; }
}
const lineUp = i => !!i && !i.shut && !i.pd;
const v6on = i => i.en6 || i.ip6.length > 0;
const ifUp = (i, f = 4) => lineUp(i) && (f === 6 ? v6on(i) : i.ip != null);
const addrs = (i, f) => f === 6 ? i.ip6.map(x => ({ a: p6(x.a), l: x.l })) : i.ip != null ? [{ a: i.ip, l: bits(i.mask) }] : [];
const ifA = (r, i, f) => f === 6 ? (i.ip6.length ? p6(i.ip6[0].a) : llOf(r.name, i.name)) : i.ip; // adresse source habituelle
// MTU de couche 3 : « ip mtu » / « ipv6 mtu » si elle existe, sinon celle de l'interface (« mtu », 1500 par défaut)
const physMtu = (r, i) => (isSub(i.name) ? r.ifs[baseOf(i.name)] : i)?.mtu ?? 1500;
const mtuOf = (r, i, f = 4) => Math.min((f === 6 ? i.mtu6 : i.mtu4) ?? Infinity, physMtu(r, i));
// Interface d'en face, si les trames passent vraiment (câble, cœur de l'opérateur, étiquette 802.1Q, paire VASI)
function peerIf(L, rn, ifn) {
  const R0 = L.R[rn], me = R0 && R0.ifs[ifn]; if (!me) return null;
  if (isVasi(ifn)) { const m = R0.ifs[mateOf(ifn)]; return m && lineUp(m) && lineUp(me) ? { r: R0, i: m, gap: 0, mtu: Infinity, vasi: true } : null; }
  const l = linkOf(L, rn, baseOf(ifn)); if (!l || (l.x.via && !(swUp(L, l, l.me) && swUp(L, l, l.ot) && swUp(L, l, l.x.t)))) return null;
  const [b, j] = split(l.o), R = L.R[b]; if (!R) return null;
  const x = isSub(ifn) ? Object.values(R.ifs).find(z => isSub(z.name) && baseOf(z.name) === j && z.vlan === me.vlan && me.vlan != null) : R.ifs[j];
  return x && lineUp(x) ? { r: R, i: x, gap: l.x.gap || 0, mtu: l.x.mtu || Infinity } : null;
}
const hostsOn = (L, rn, ifn) => (L.spec.hosts || []).filter(h => h.r === rn && h.ifn === ifn);
const hostBy = (L, n) => (L.spec.hosts || []).find(h => h.n === n);
const hasIp = (r, i, a) => typeof a === 'bigint' ? v6on(i) && (i.ip6.some(x => p6(x.a) === a) || llOf(r.name, i.name) === a) : i.ip === a;
const onLink = (i, nh) => typeof nh === 'bigint' ? isLL(nh) || i.ip6.some(a => net6(p6(a.a), a.l) === net6(nh, a.l)) : i.ip != null && netOf(nh, i.mask) === netOf(i.ip, i.mask);

// ================================================================ listes d'accès, prefix-lists, route-maps
const wcHit = (x, ip) => ((ip ^ x.ip) & ~x.wc) >>> 0 === 0;
const pfHit = (x, n) => { if (x === 'any') return true; const q = x.startsWith('host ') ? { n: p6(x.slice(5)), l: 128 } : pp6(x); return net6(n, q.l) === net6(q.n, q.l); };
const portHit = (x, p) => (x.sp == null || x.sp === p.sp) && (x.dp == null || x.dp === p.dp);
const aclEnt = (acl, p) => acl.e.find(x => (x.proto === 'ip' || x.proto === 'ipv6' || x.proto === p.proto) && (typeof p.src === 'bigint' ? pfHit(x.s, p.src) && pfHit(x.d, p.dst) : wcHit(x.s, p.src) && wcHit(x.d, p.dst)) && portHit(x, p)) || null;
const aclOf = (r, name, p) => (typeof p.src === 'bigint' ? r.acl6 : r.acl)[name];
function aclPass(r, name, p) { const acl = name && aclOf(r, name, p); if (!acl || !acl.e.length) return true; const x = aclEnt(acl, p); if (x && p.cnt) x.hits = (x.hits || 0) + p.cnt; return !!x && x.act === 'permit'; }
// Une ACL lue comme un filtre de routes : la standard regarde l'adresse réseau ; l'étendue, le réseau (source) et le masque (destination)
function aclRoute(r, name, x) { if (x.f === 6) return false; const A = r.acl[name]; if (!A || !A.e.length) return true; const e = A.e.find(z => wcHit(z.s, x.a) && (A.std || wcHit(z.d, len2mask(x.len)))); return !!e && e.act === 'permit'; }
function plRoute(r, name, x) { // liste inexistante : tout passe ; fin de liste : refus
  const q = r.pl[(x.f === 6 ? '6|' : '4|') + name]; if (!q || !q.length) return true;
  for (const e of q) { const P = pk(e.k); if (x.len < P.len || netA(x.a, P.len) !== P.a) continue; const lo = e.ge ?? P.len, hi = e.le ?? (e.ge != null ? full(x.f) : P.len); if (x.len >= lo && x.len <= hi) return e.act === 'permit'; } return false;
}
const seqs = m => Object.keys(m).map(Number).sort((a, b) => a - b);
// x : { a, len, f, tag, metric, ifn, types, src }. Plusieurs valeurs sur une ligne match : OU. Plusieurs lignes : ET. Fin de route-map : refus.
function rmEval(r, name, x) {
  const m = r.rm[name]; if (!m) return { ok: false, seq: null, none: true };
  for (const s of seqs(m)) {
    const e = m[s], c = e.m, mine = x.f === 6 ? [c.acl6, c.pl6] : [c.acl, c.pl], other = x.f === 6 ? [c.acl, c.pl] : [c.acl6, c.pl6];
    if (!mine.some(Boolean) && other.some(Boolean)) continue; // « match ip address » ne reconnaît aucune route IPv6, et inversement
    const hit = (!mine[0] || mine[0].some(n => aclRoute(r, n, x))) && (!mine[1] || mine[1].some(n => plRoute(r, n, x))) && (!c.tag || c.tag.includes(x.tag || 0)) && (!c.metric || c.metric.includes(x.metric || 0)) && (!c.ifn || c.ifn.includes(x.ifn)) && (!c.type || c.type.some(t => (x.types || []).includes(t))) && (!c.srcp || c.srcp.includes(x.src));
    if (hit) return { ok: e.act === 'permit', seq: s, set: e.set };
  }
  return { ok: false, seq: null, end: true, set: {} };
}
const listOk = (r, d, x) => d.kind === 'acl' ? aclRoute(r, d.name, x) : d.kind === 'pl' ? plRoute(r, d.name, x) : rmEval(r, d.name, x).ok;
const dlOk = (r, o, dir, ifn, proto, x) => o.dl.every(d => d.dir !== dir || (d.proto || null) !== (proto || null) || (d.ifn && d.ifn !== ifn) || listOk(r, d, x));

// ================================================================ chaînes de clés
// Émission : EIGRP prend la clé valide de plus petit numéro ; OSPF (pr : 'ospf' ou 'o3'), celle qui expire le plus tard, puis le plus grand numéro.
// Sans clé valide, OSPFv2 garde la dernière clé expirée. Réception : le numéro reçu doit exister, être acceptable maintenant, et porter le même secret.
const inLife = (w, t) => !w || (t >= w[0] && (w[1] == null || t < w[1]));
const kcSend = (L, r, name, pr) => {
  const c = r.kc[name]; if (!c) return null; const t = now(L), l = seqs(c).filter(k => c[k].str != null), ok = l.filter(k => inLife(c[k].snd, t)), end = k => c[k].snd && c[k].snd[1] != null ? c[k].snd[1] : Infinity;
  const last = x => x.sort((a, b) => end(a) === end(b) ? b - a : end(b) - end(a))[0], id = !pr ? ok[0] : last(ok) ?? (pr === 'ospf' ? last(l.filter(k => end(k) <= t)) : null);
  return id == null ? null : { id, str: c[id].str, alg: c[id].alg || null, old: !ok.length };
};
const kcAcc = (L, r, name, k) => { const c = r.kc[name], e = c && k && c[k.id]; return !!e && e.str === k.str && (e.alg || null) === k.alg && inLife(e.acc, now(L)); };
const kcOk = (L, r, a, q, b) => { const x = kcSend(L, r, a), y = kcSend(L, q, b); return !!x && !!y && kcAcc(L, q, b, x) && kcAcc(L, r, a, y); };

// ================================================================ tables : clé « VRF|famille »
const tid = (v, f) => (v || '') + '|' + f;
const vrfs = r => ['', ...Object.keys(r.vrf)];
const tabsOf = r => vrfs(r).flatMap(v => [[v, 4], [v, 6]]).filter(([v, f]) => !v || r.vrf[v]['af' + f]);
const ribOf = (L, rn, v, f = 4) => ((L.c && L.c.rib[rn]) || {})[tid(v, f)] || [];
const lpm = (rib, a) => { let b = null; for (const e of rib || []) if (inPfx(e, a) && (!b || e.len > b.len)) b = e; return b; };
const connOf = (r, v, f) => { const out = []; for (const i of Object.values(r.ifs)) if ((i.vrf === v || (f === 4 && v && i.rcv.includes(v))) && ifUp(i, f)) for (const { a, l } of addrs(i, f)) { out.push(ent(a, l, { ifn: i.name, code: 'C', src: 'connected', ad: 0, met: 0, tag: 0, types: ['internal'] })); if (l < full(f)) out.push(ent(a, full(f), { ifn: i.name, code: 'L', src: 'local', ad: 0, met: 0, tag: 0 })); } return out; };
function nextHop(L, rn, v, dst, src) { const T = ribOf(L, rn, v, famOf(dst)), e = lpm(T, dst); if (!e || e.ifn === 'Nu0') return null; const all = T.filter(x => x.k === e.k && x.code !== 'L'), p = all.length > 1 ? all[hash(ad(dst) + '|' + (src != null ? ad(src) : '')) % all.length] : e; return { e: p, ifn: p.ifn, gw: p.via == null ? dst : p.via }; }

// ================================================================ policy-based routing (ordre d'évaluation d'IOS XE)
const adjV = (r, v, nh) => { const e = nh != null && connOf(r, v, famOf(nh)).find(x => x.code === 'C' && inPfx(x, nh)); return e && !hasIp(r, r.ifs[e.ifn], nh) ? { gw: nh, ifn: e.ifn } : null; };
const outIf = (r, ifn) => ifn === 'Nu0' ? { drop: true } : lineUp(r.ifs[ifn]) ? { ifn } : null;
function rmHit(r, e, p, f) {
  const nm = f === 6 ? e.m.acl6 : e.m.acl, ot = f === 6 ? e.m.acl : e.m.acl6;
  if (nm) { if (!nm.some(n => { const a = aclOf(r, n, p); if (!a) return true; const x = aclEnt(a, p); if (x && p.cnt) x.hits = (x.hits || 0) + p.cnt; return !!x && x.act === 'permit'; })) return false; } else if (ot) return false;
  return !e.m.len || (p.len >= e.m.len[0] && p.len <= e.m.len[1]);
}
function pbrDecide(L, r, name, p, v) {
  const rm = r.rm[name], f = famOf(p.src); if (!rm) return { act: 'fib', why: 'norm' };
  for (const seq of seqs(rm)) {
    const e = rm[seq]; if (!rmHit(r, e, p, f)) continue; if (e.act === 'deny') return { act: 'fib', seq, why: 'deny' };
    if (p.cnt) { const h = r.hits[name + '|' + seq] ||= { p: 0, b: 0 }; h.p += p.cnt; h.b += p.cnt * Math.max(60, p.len + 14); }
    const s = e.set, hit = (x, how) => ({ act: 'pbr', seq, how, ...x }), sfx = f === 6 ? '6' : '';
    if (s.vrf != null) return { act: 'pbr', seq, how: s.vrf ? 'vrf' : 'global', tab: s.vrf };
    const va = (f === 4 && s.va || []).filter(x => trkUp(L, r, x.trk)), tryNh = (l, vv, how) => { for (const nh of l || []) { const x = adjV(r, vv, typeof nh === 'string' ? N(nh) : nh); if (x) return hit(x, how); } return null; };
    const vn = s['vnh' + sfx]; let g = vn && tryNh([...va.filter(x => x.vrf === vn.vrf).map(x => x.ip), ...vn.l], vn.vrf, 'vrf next-hop'); if (g) return g;
    for (const x of va.filter(z => z.vrf && !(vn && vn.vrf === z.vrf))) { g = tryNh([x.ip], x.vrf, 'verify-availability'); if (g) return g; }
    g = tryNh(s['gnh' + sfx], '', 'global next-hop') || tryNh(va.filter(x => !x.vrf).map(x => x.ip), v, 'verify-availability') || tryNh(s['nh' + sfx], v, 'next-hop'); if (g) return g;
    for (const ifn of s.oif || []) { const x = outIf(r, ifn); if (x) return hit(x, 'interface'); }
    const rt = lpm(ribOf(L, r.name, v, f), p.dst); if (!rt || rt.len === 0) { g = tryNh(s['dnh' + sfx], v, 'default next-hop'); if (g) return g; }
    return { act: 'fib', seq, why: 'match', set: Object.keys(s).length > 0 };
  }
  return { act: 'fib', why: 'nomatch' };
}
function pbrDebug(L, r, ifn, p, d) {
  if (!r.dbg.pbr || !p.cnt || famOf(p.src) === 6) return; const s = `IP: s=${n2ip(p.src)} (${ifn ? longIf(ifn) : 'local'}), d=${n2ip(p.dst)}`;
  for (let k = 0; k < Math.min(p.cnt, 5); k++) {
    if (d.act === 'pbr') { emit(L, r.name, `${s}, len ${p.len}, FIB policy match`); emit(L, r.name, `${s}, len ${p.len}, PBR Counted`); emit(L, r.name, `${s},${d.gw != null ? ' g=' + n2ip(d.gw) + ',' : ''} len ${p.len}, FIB policy routed`); }
    else emit(L, r.name, `${s}, len ${p.len}, FIB policy rejected${d.why === 'match' ? '' : d.why === 'deny' ? '(explicit deny)' : '(no match)'} - normal forwarding`);
  }
}

// ================================================================ acheminement, paquet par paquet
// p : { src, dst, proto, sp, dp, len, df, cnt }. Résultat : { ok, why, hops, end: { r, vrf, host, ifn } }
// why : 'U' pas de route, '.' silence, 'A' liste d'accès, 'M' trop gros et infragmentable (mtu : la taille admise)
function walk(L, rn, v, p, inIf = null) {
  p = { proto: 'icmp', len: 100, ...p }; const hops = [], f = famOf(p.dst); let cur = rn, len = p.len; v = v || '';
  for (let t = 0; t < 30; t++) {
    const r = L.R[cur], bad = (why, x) => ({ ok: false, why, hops, at: cur, vrf: v, ...x }); if (r.sw) return bad('.');
    if (inIf && !aclPass(r, f === 6 ? r.ifs[inIf].acg6 : r.ifs[inIf].acg, p)) return bad('A');
    const pn = inIf ? r.ifs[inIf][f === 6 ? 'pol6' : 'pol'] : f === 6 ? r.lpol6 : r.lpol; let g = null, tab = v;
    if (Object.values(r.ifs).some(i => (i.vrf === v || i.rcv.includes(v)) && ifUp(i, f) && hasIp(r, i, p.dst))) return { ok: true, hops, end: { r: cur, vrf: v } };
    if (pn) { const d = pbrDecide(L, r, pn, { ...p, len }, v); pbrDebug(L, r, inIf, p, d); if (d.drop) return bad('U'); if (d.tab != null) tab = d.tab; else if (d.act === 'pbr') g = { ifn: d.ifn, gw: d.gw ?? p.dst, oif: d.gw == null }; }
    if (!g) { if (tab !== v && Object.values(r.ifs).some(i => i.vrf === tab && ifUp(i, f) && hasIp(r, i, p.dst))) return { ok: true, hops, end: { r: cur, vrf: tab } }; g = nextHop(L, cur, tab, p.dst, p.src); }
    if (!g) return bad('U'); const i = r.ifs[g.ifn]; if (!ifUp(i, f)) return bad('.'); if (inIf && f === 4 && !aclPass(r, i.acgOut, p)) return bad('A');
    const M = mtuOf(r, i, f); if (len > M) { if (p.df || f === 6) return bad('M', { mtu: M }); len = M; }
    const h = hostsOn(L, cur, g.ifn).find(x => (f === 6 ? x.ip6 && p6(x.ip6) : ip2n(x.ip)) === p.dst); if (h) return hostOk(r, h, f) ? { ok: true, hops: [...hops, { r: h.n, ip: p.dst, vrf: '', host: true }], end: { r: cur, vrf: i.vrf, host: h, ifn: g.ifn } } : bad('.');
    const nx = peerIf(L, cur, g.ifn); if (!nx || !ifUp(nx.i, f) || !(g.oif || hasIp(nx.r, nx.i, g.gw)) || len > nx.mtu || len > physMtu(nx.r, nx.i)) return bad('.');
    cur = nx.r.name; inIf = nx.i.name; v = nx.i.vrf; hops.push({ r: cur, ip: ifA(nx.r, nx.i, f), vrf: v });
  }
  return { ok: false, why: '.', hops, loop: true, at: cur, vrf: v };
}
function hostOk(r, h, f) { const i = r.ifs[h.ifn]; return f === 6 ? !!h.ip6 && ifUp(i, 6) && i.ip6.some(a => a.a === f6(p6(h.gw6))) : ifUp(i) && n2ip(i.ip) === h.gw; }
const swap = p => ({ ...p, src: p.dst, dst: p.src, sp: p.dp, dp: p.sp });
const back = (L, w, p) => { const e = w.end; return e.host ? walk(L, e.r, L.R[e.r].ifs[e.ifn].vrf, swap(p), e.ifn) : walk(L, e.r, e.vrf, swap(p)); };
function srcFor(L, rn, v, dst) { const g = nextHop(L, rn, v, dst); if (!g) return null; return ifA(L.R[rn], L.R[rn].ifs[g.ifn], famOf(dst)); }
// Résultat d'un ping : '!' succès, 'U' refus ou pas de route, 'M' trop gros, '.' silence
function probe(L, rn, v, p) {
  if (p.src == null) { p = { ...p, src: srcFor(L, rn, v, p.dst) }; if (p.src == null) return '.'; }
  const w = walk(L, rn, v, p); if (!w.ok) return w.why === 'A' ? 'U' : w.why === 'U' && w.at === rn ? '.' : w.why; const b = back(L, w, p); return b.ok && b.end.r === rn ? '!' : '.';
}
// Un flux depuis un poste : { ok, path : routeurs traversés à l'aller, ret : au retour, w, b }
function flow(L, name, dst, x = {}) {
  const h = hostBy(L, name), d = hostBy(L, dst), no = { ok: false, path: [], ret: [] }; if (!h) return no; const six = x.f === 6 || /:/.test(dst), f = six ? 6 : 4, r = L.R[h.r]; x = { ...x }; delete x.f;
  if (!hostOk(r, h, f)) return no; const to = N(d ? (six ? d.ip6 : d.ip) || '' : dst), src = N(six ? h.ip6 : h.ip); if (to == null || src == null) return no;
  const p = { src, dst: to, sp: x.dp ? 49152 : undefined, ...x }, w = walk(L, h.r, r.ifs[h.ifn].vrf, p, h.ifn), path = [h.r, ...w.hops.filter(z => !z.host).map(z => z.r)]; if (!w.ok || (d && (!w.end.host || w.end.host.n !== d.n))) return { ...no, path, w };
  const b = back(L, w, p); return { ok: b.ok && !!b.end.host && b.end.host.n === h.n, path, ret: [w.end.r, ...b.hops.filter(z => !z.host).map(z => z.r)], w, b };
}
// Un gros transfert TCP : le poste part de 1500 octets et suit les « fragmentation needed ». Un trou noir le bloque à jamais.
function bulk(L, a, b, x = {}) {
  let len = 1500; for (let k = 0; k < 8; k++) { const f = flow(L, a, b, { proto: 'tcp', dp: 443, ...x, len, df: true }); if (f.ok) return { ok: true, mss: len - (x.f === 6 ? 60 : 40), len }; const w = f.w && !f.w.ok ? f.w : f.b; if (!w || w.why !== 'M') return { ok: false, len }; len = w.mtu; } return { ok: false, len };
}

// ================================================================ IP SLA et object tracking
const trkName = t => t.k === 'sla' ? `ip sla ${t.n} ${t.w}` : `interface ${longIf(t.ifn)} line-protocol`;
function slaUp(L, r, n) { const s = r.sla[n]; if (!s || s.dst == null || !s.sched) return false; const i = s.srcIf ? r.ifs[s.srcIf] : null; if (s.srcIf && !ifUp(i)) return false; return probe(L, r.name, s.vrf || '', { dst: s.dst, src: s.srcIp ?? (i ? i.ip : null) }) === '!'; }
function tracks(L) { const o = {}; for (const r of Object.values(L.R)) for (const [n, t] of Object.entries(r.trk)) o[r.name + '|' + n] = t.k === 'sla' ? slaUp(L, r, t.n) : lineUp(r.ifs[t.ifn]); return o; }
const trkUp = (L, r, n) => !!(L.c && L.c.trk[r.name + '|' + n]);

// ================================================================ API des objectifs : c(L, api)
const saved = r => r.startup === NS.runText(r) && r.startup !== r.init;
const api = {
  N, ad, pk, R: (L, rn) => L.R[rn], ifc: (L, rn, ifn) => (L.R[rn] || { ifs: {} }).ifs[ifn] || null, up: (L, rn, ifn) => lineUp(L.R[rn].ifs[ifn]),
  table: (L, rn, v, f = 4) => ribOf(L, rn, v, f), rib: (L, rn, v, p) => { const q = pk(p); return ribOf(L, rn, v, q.f).find(e => e.k === q.k && e.code !== 'L') || null; },
  code: (L, rn, v, p) => { const e = api.rib(L, rn, v, p); return e ? e.code : null; }, src: (L, rn, v, p) => { const e = api.rib(L, rn, v, p); return e ? e.src : null; },
  via: (L, rn, v, p) => { const q = pk(p); return ribOf(L, rn, v, q.f).filter(e => e.k === q.k && e.code !== 'L').map(e => { const x = e.ifn !== 'Nu0' && peerIf(L, rn, e.ifn); return x ? x.r.name : null; }); },
  route: (L, rn, v, dst) => lpm(ribOf(L, rn, v, famOf(N(dst))), N(dst)),
  nbr: (L, a, b, pr, v) => L.c.adj.some(j => j.a === a && j.b === b && (!pr || j.pr === pr) && (v == null || j.vrf === v) && !j.ghost), adj: (L, rn, ifn, pr) => L.c.adj.find(j => j.a === rn && j.ai === ifn && (!pr || j.pr === pr) && !j.ghost) || null,
  inst: (L, rn, kind, v, f = 4) => NS.insts(L.R[rn]).find(o => o.kind === kind && o.vrf === v && o.f === f) || null,
  inj: (L, rn, to, v, p) => { const m = L.st.inj[[rn, to, v, pk(p).f].join('|')] || {}; return m[pk(p).k] || null; },
  ping: (L, rn, v, dst, src, x) => probe(L, rn, v, { dst: N(dst), src: src ? N(src) : null, ...x }) === '!',
  flow, can: (L, a, b, x) => flow(L, a, b, x || {}).ok, both: (L, a, b, x) => [4, 6].every(f => flow(L, a, b, { ...x, f }).ok), none: (L, a, b) => [4, 6].every(f => !flow(L, a, b, { f }).ok),
  thru: (L, a, b, rn, x) => { const f = flow(L, a, b, x || {}); return f.ok && f.path.includes(rn); }, bulk: (L, a, b, x) => bulk(L, a, b, x).ok,
  noStatic: (L, list, allow = 0) => (list || Object.keys(L.R)).every(rn => L.R[rn].routes.length <= allow),
  bfd: (L, rn, ifn, cl) => Object.values(L.c.bfd).find(s => s.rn === rn && s.ifn === ifn && (!cl || s.cl.includes(cl))) || null, detect: (L, rn, ifn) => { const s = Object.values(L.c.bfd).find(z => z.rn === rn && z.ifn === ifn && z.st === 'Up'); return s ? s.det.ms : null; },
  trk: (L, rn, n) => trkUp(L, L.R[rn], n), saved: (L, ...rs) => rs.every(r => saved(L.R[r])),
  // Et si… ? f modifie une copie du réseau ; « after » laisse ensuite passer autant de millisecondes
  whatIf: (L, f, after = 0) => { const M = restore(L.spec, snapshot(L)); M.mute = true; M.skew = L.skew; f(M); NS.compute(M); if (after) { M.skew += after; NS.compute(M); } return M; },
  cut: (L, sw, port, after = 900) => api.whatIf(L, M => { M.R[sw].ifs[port].shut = true; }, after), later: (L, ms) => api.whatIf(L, () => {}, ms),
};
Object.assign(NS, { ip2n, n2ip, bits, validMask, len2mask, netOf, FULL, p6, f6, net6, pp6, isLL, famOf, netA, ad, N, kOf, pk, ent, inPfx, cmpA, full, pad, lpad, hash, hms, MON, now, stamp, normIf, longIf, isLo, isSub, isVasi, baseOf, ifOrder, macOf, llOf, mateOf, mkIf, mkVrf, mkOspf, mkEaf, mkBaf, createLab, snapshot, restore, emit, linkOf, linkState, lineUp, v6on, ifUp, addrs, ifA, physMtu, mtuOf, peerIf, hostsOn, hostBy, hostOk, hasIp, onLink, wcHit, aclEnt, aclPass, aclRoute, plRoute, seqs, rmEval, listOk, dlOk, inLife, kcSend, kcAcc, kcOk, tid, vrfs, tabsOf, ribOf, lpm, connOf, nextHop, pbrDecide, walk, back, swap, srcFor, probe, flow, bulk, trkName, slaUp, tracks, trkUp, saved, api });
})(typeof window !== 'undefined' ? window : globalThis);

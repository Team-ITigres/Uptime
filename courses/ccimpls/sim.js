/* Uptime — cours CCIE « MPLS et L3VPN dual-stack » : modèle pur (sans DOM) d'un réseau d'opérateur sous Cisco IOS XE 17.9.
   Interfaces IPv4 et IPv6, une table de routage par VRF et par famille, routes statiques, OSPFv2, OSPFv3, LDP (LIB, LFIB),
   BGP (IPv4, IPv6, VPNv4, VPNv6, route reflector, route-maps, site of origin), acheminement paquet par paquet avec la pile
   de labels, partage entre chemins égaux et MTU. compute(L) recalcule tout jusqu'au point fixe. L'état tient dans L.R et L.st.
   Base IPv4 et LDP reprise du cours « MPLS et VPN de niveau 3 » (enampls). L'interpréteur vit dans engine.js. */
(function (G) {
'use strict';
const NS = G.CMPL = G.CMPL || {};

// ================================================================ adresses, noms d'interfaces, horloge
// Une adresse IPv4 est un nombre, une adresse IPv6 un texte canonique : les fonctions ci-dessous acceptent les deux.
// Le masque d'un préfixe est un masque de 32 bits en IPv4, une longueur (0 à 128) en IPv6.
const is6 = a => typeof a === 'string', famOf = a => is6(a) ? 6 : 4;
const memo = f => { const M = new Map(); return (...k) => { const s = k.join('/'); if (!M.has(s)) M.set(s, f(...k)); return M.get(s); }; };
const grp = memo(s => { if (!/^[\da-f:]+$/i.test(s) || !s.includes(':')) return null; const h = s.split('::'); if (h.length > 2) return null; const f = x => x ? x.split(':') : [], a = f(h[0]), b = h.length > 1 ? f(h[1]) : []; if ([...a, ...b].some(x => !/^[\da-f]{1,4}$/i.test(x))) return null; const n = 8 - a.length - b.length; if (h.length > 1 ? n < 1 : n !== 0) return null; return [...a, ...Array(n).fill('0'), ...b].map(x => parseInt(x, 16)); });
const canon = g => { let b = -1, bl = 1; for (let i = 0; i < 8; i++) { let j = i; while (j < 8 && !g[j]) j++; if (j - i > bl) { b = i; bl = j - i; } } const t = l => l.map(x => x.toString(16).toUpperCase()).join(':'); return b < 0 ? t(g) : t(g.slice(0, b)) + '::' + t(g.slice(b + bl)); };
const parse6 = memo(s => { const g = grp(s); return g ? canon(g) : null; });
const hex6 = memo(s => grp(s).map(x => x.toString(16).padStart(4, '0')).join(''));
const net6 = memo((s, l) => canon(grp(s).map((x, i) => { const k = Math.max(0, Math.min(16, l - 16 * i)); return x & (0xFFFF << (16 - k)) & 0xFFFF; })));
const isLL = a => is6(a) && /^FE[89AB]/.test(a);
const cmpA = (a, b) => is6(a) !== is6(b) ? (is6(a) ? 1 : -1) : is6(a) ? (hex6(a) < hex6(b) ? -1 : a === b ? 0 : 1) : a - b;
const ip2n = s => { if (typeof s !== 'string') return null; if (s.includes(':')) return parse6(s); const p = s.split('.'); if (p.length !== 4) return null; let n = 0; for (const x of p) { if (!/^\d{1,3}$/.test(x) || +x > 255) return null; n = n * 256 + +x; } return n; };
const n2ip = n => is6(n) ? n : [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const bits = m => { let c = 0; m >>>= 0; while (m) { c += m & 1; m >>>= 1; } return c; };
const validMask = m => { const inv = (~m) >>> 0; return ((inv + 1) & inv) === 0; };
const len2mask = l => l <= 0 ? 0 : (0xFFFFFFFF << (32 - l)) >>> 0;
const netOf = (a, m) => is6(a) ? net6(a, m) : (a & m) >>> 0;
const lenOf = (p, m) => is6(p) ? m : bits(m);
const pk = (p, m) => n2ip(p) + '/' + lenOf(p, m);
const FULL = 0xFFFFFFFF;
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; return h >>> 0; };
const hms = s => { s = Math.max(0, s | 0); return [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(x => String(x).padStart(2, '0')).join(':'); };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const stamp = () => { const d = new Date(); return `*${MON[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${hms(d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}: `; };
const clone = o => JSON.parse(JSON.stringify(o));
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['loopback', 'Lo', 'Loopback'], ['null', 'Nu', 'Null']];
function normIf(t) { const m = /^([a-z]+)\s*(\d+(?:\/\d+)*(?:\.\d+)?)$/i.exec(String(t).trim()); if (!m) return null; const k = m[1].toLowerCase(), h = IFT.filter(x => x[0].startsWith(k) || x[1].toLowerCase() === k); if (h.length !== 1 || m[2].includes('.')) return null; return h[0][1] + m[2]; }
const longIf = n => { const x = IFT.find(i => String(n).startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const isLo = n => n.startsWith('Lo');
const ifOrder = (a, b) => { const k = x => { const m = /^(\D+)([\d/]+)$/.exec(x); return [IFT.findIndex(i => i[1] === m[1]) === 0 ? 0 : m[1] === 'Lo' ? 1 : 2, ...m[2].split('/').map(Number)]; }, A = k(a), B = k(b); for (let i = 0; i < Math.max(A.length, B.length); i++) if ((A[i] ?? -1) !== (B[i] ?? -1)) return (A[i] ?? -1) - (B[i] ?? -1); return 0; };
const isHost = (p, m) => is6(p) ? m === 128 : m === FULL, hostM = p => is6(p) ? 128 : FULL;
// Clé d'une table : le nom de la VRF ('' = table globale), suivi de ~6 pour l'IPv6
const T6 = '~6', vn = t => t.endsWith(T6) ? t.slice(0, -2) : t, tf = t => t.endsWith(T6) ? 6 : 4, tkey = (v, f) => vn(v) + (f === 6 ? T6 : ''), tkA = (v, a) => tkey(v, famOf(a));

// ================================================================ fabrique de l'état
const mac = (rn, ifn) => hash(rn + ifn).toString(16).padStart(8, '0');
const autoLL = (rn, ifn) => { const h = mac(rn, ifn); return parse6(`FE80::5054:FF:FE${h.slice(0, 2)}:${h.slice(2, 6)}`); };
function mkIf(name, rn) { return { name, ip: null, mask: null, ip6: [], ll: autoLL(rn, name), shut: false, pd: false, desc: '', vrf: '', acg: null, acgOut: null, bw: null, mp: false, mtu: null, imtu: null, mmtu: null, os: { pid: null, area: null, cost: null, net: null, hello: null, dead: null }, o3: { pid: null, area: null, cost: null, net: null } }; }
const mkOspf = (pid, vrf) => ({ pid, vrf, rid: null, dom: null, nets: [], pass: [], passDef: false, act: [], defO: null, red: {}, auto: null, sync: false, lite: false });
const mkMpls = () => ({ ip: true, rid: null, force: false, min: 16, max: 1048575, ttl: 'all', pw: {}, xnull: false, host: false, lm: {} });
const mkBvrf = () => ({ nb: {}, nets: [], red: {}, defO: false, bx: false });
const mkBgp = as => ({ as, rid: null, cid: null, a4: true, rtf: true, bx: { 4: false, 6: false }, nb: {}, nets: [], red: {}, defO: false, vrf: {} });
const mkVpn = () => ({ act: false, ext: 'ext', rrc: false });
const mkNb = (a4, a6 = false) => ({ as: null, src: null, desc: '', shut: false, pw: null, mh: false, a4, a6, nhs: false, aso: false, aai: 0, soo: null, rmi: null, rmo: null, v4: mkVpn(), v6: mkVpn() });
// VRF : rd ; c = route targets communs aux deux familles ; 4 et 6 = chaque famille, avec ses propres route targets
const mkVrf = old => ({ rd: null, desc: '', old, c: { imp: [], exp: [] }, 4: { on: old, imp: [], exp: [] }, 6: { on: false, imp: [], exp: [] } });
const rts = (V, f) => { const A = V[f]; return A.imp.length || A.exp.length ? A : V.c; }; // ceux de la famille priment sur les communs
function mkR(name) { return { name, host: name, v6: false, vrf: {}, ifs: {}, routes: [], ospf: {}, ospf3: {}, bgp: null, mpls: mkMpls(), acl: {}, pl: { 4: {}, 6: {} }, rm: {}, log: [], out: [], dbg: {}, ev: [], startup: null, init: null }; }
// st : ce qui dure entre deux calculs (âges, états journalisés, labels déjà attribués, compteurs, LDP ID en service)
const freshSt = () => ({ t: {}, cnt: {}, ifs: {}, adj: {}, ldp: {}, bgp: {}, lab: {}, rid: {}, ver: 1, deny: {} });

function createLab(spec) {
  const L = { spec, R: {}, st: freshSt(), quiet: true, mute: false, c: null };
  for (const [rn, rs] of Object.entries(spec.routers)) { const r = mkR(rn); for (const ifn of rs.phy || []) { r.ifs[ifn] = mkIf(ifn, rn); r.ifs[ifn].shut = !!rs.off; } L.R[rn] = r; }
  for (const [rn, rs] of Object.entries(spec.routers)) if (rs.cfg) { const S = NS.session(L, rn); S.mode = 'conf'; for (const line of rs.cfg.split('\n')) { const t = line.trim(); if (t && t !== '!') NS.exec(S, t); } }
  for (const r of Object.values(L.R)) r.startup = r.init = runText(r);
  L.quiet = false; L.mute = true; compute(L); L.mute = false;
  for (const r of Object.values(L.R)) { r.out.length = 0; r.log = r.log.slice(-40); }
  return L;
}
const snapshot = L => JSON.stringify({ v: 1, R: Object.fromEntries(Object.entries(L.R).map(([k, r]) => [k, { ...r, out: [], log: r.log.slice(-60) }])), st: L.st });
function restore(spec, s) {
  const o = typeof s === 'string' ? JSON.parse(s) : s;
  if (!o || o.v !== 1 || !o.R) throw new Error('instantané ccimpls incompatible');
  const L = { spec, R: o.R, st: Object.assign(freshSt(), o.st), quiet: false, mute: true, c: null };
  for (const r of Object.values(L.R)) r.out = [];
  compute(L); L.mute = false; return L;
}
function emit(L, rn, line) { const r = L.R[rn]; if (L.quiet || !r) return; const s = stamp() + line; r.log.push(s); if (r.log.length > 200) r.log.shift(); if (!L.mute) r.out.push(s); }
// Copie du réseau, modifiée par fn puis recalculée : « que se passerait-il si… ? »
function whatIf(L, fn) { const M = restore(L.spec, snapshot(L)); M.quiet = true; fn(M); compute(M); return M; }

// ================================================================ état des interfaces et voisin de niveau 2
const split = k => { const i = k.indexOf(':'); return [k.slice(0, i), k.slice(i + 1)]; };
const linkOf = (L, rn, ifn) => { const k = rn + ':' + ifn; for (const [a, b] of L.spec.links || []) { if (a === k) return b; if (b === k) return a; } return null; };
function linkState(L) { for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) if (!isLo(i.name)) { const o = linkOf(L, r.name, i.name); i.pd = false; if (o) { const [b, j] = split(o), x = L.R[b] && L.R[b].ifs[j]; i.pd = !x || x.shut; } } }
const lineUp = (L, r, i) => !!i && !i.shut && !i.pd;
const ifUp = (L, r, i, f = 4) => lineUp(L, r, i) && (f === 6 ? i.ip6.length > 0 : i.ip != null);
const owns = (i, a) => is6(a) ? i.ll === a || i.ip6.some(x => x.a === a) : i.ip === a;
const a1 = (i, f) => f === 6 ? (i.ip6[0] ? i.ip6[0].a : null) : i.ip;
function peerIf(L, rn, ifn) { const o = linkOf(L, rn, ifn); if (!o) return null; const [b, j] = split(o), R = L.R[b]; return R && R.ifs[j] ? { r: R, i: R.ifs[j] } : null; }
// Tailles maximales : paquet IP (« ip mtu », sinon « mtu ») et paquet étiqueté (« mpls mtu », sinon « mtu »)
const ifMtu = i => i.mtu || 1500, ipMtu = i => i.imtu || ifMtu(i), mplsMtu = i => i.mmtu || ifMtu(i);
const hostsOn = (L, rn, ifn) => (L.spec.hosts || []).filter(h => h.r === rn && h.ifn === ifn);
// Un hôte répond si sa passerelle est bien une adresse de l'interface du routeur
const hostOk = (L, r, h, f = 4) => { const i = r.ifs[h.ifn], gw = f === 6 ? h.gw6 : h.gw; return !!gw && ifUp(L, r, i, f) && owns(i, ip2n(gw)); };
const hostA = (h, f) => { const a = f === 6 ? h.ip6 : h.ip; return a ? ip2n(a) : null; };

// ================================================================ listes d'accès (IPv4), prefix-lists et route-maps
const wcHit = (x, ip) => ((ip ^ x.ip) & ~x.wc) >>> 0 === 0;
const aclEnt = (acl, p) => acl.e.find(x => (x.proto === 'ip' || x.proto === p.proto) && wcHit(x.s, p.src) && wcHit(x.d, p.dst) && (x.sp == null || x.sp === p.sp) && (x.dp == null || x.dp === p.dp)) || null;
function aclPass(r, name, p) { if (is6(p.src) || is6(p.dst)) return true; const acl = name && r.acl[name]; if (!acl || !acl.e.length) return true; const x = aclEnt(acl, p); if (x && p.cnt) x.hits = (x.hits || 0) + p.cnt; return !!x && x.act === 'permit'; }
const plHit = (l, q) => { const n = lenOf(q.p, q.m), e = (l || []).find(x => { const k = lenOf(x.p, x.m); return n >= k && netOf(q.p, x.m) === x.p && (x.ge == null && x.le == null ? n === k : n >= (x.ge ?? k) && n <= (x.le ?? (x.ge != null ? (is6(q.p) ? 128 : 32) : k))); }); return !!e && e.act === 'permit'; };
// Passe une route dans une route-map : la route modifiée, ou null si elle est refusée
function rmap(r, name, q) {
  const m = name && r.rm[name]; if (!m || !m.length) return q; const f = famOf(q.p);
  for (const e of m) { const other = e.mpl[f === 4 ? 6 : 4], mine = e.mpl[f]; if (mine ? !plHit(r.pl[f][mine], q) : !!other) continue; if (e.act === 'deny') return null; const s = e.set, o = { ...q }; if (s.lp != null) o.lp = s.lp; if (s.med != null) o.med = s.med; if (s.w != null) o.w = s.w; if (s.soo) o.soo = s.soo; if (s.prep) o.as = [...s.prep, ...o.as]; return o; }
  return null;
}
// ================================================================ tables de routage : une par VRF et par famille
const vrfs = r => ['', T6, ...Object.keys(r.vrf).flatMap(v => [r.vrf[v][4].on && v, r.vrf[v][6].on && v + T6].filter(Boolean))];
function baseRib(L, r, t) {
  const out = [], v = vn(t), f = tf(t);
  for (const i of Object.values(r.ifs)) if (i.vrf === v && ifUp(L, r, i, f)) for (const [a, m] of f === 6 ? i.ip6.map(x => [x.a, x.l]) : [[i.ip, i.mask]]) { out.push({ p: netOf(a, m), m, ifn: i.name, code: 'C', ad: 0, met: 0 }); if (!isHost(a, m)) out.push({ p: a, m: hostM(a), ifn: i.name, code: 'L', ad: 0, met: 0 }); }
  return out;
}
const lpm = (rib, ip) => { let b = null; for (const e of rib || []) if (netOf(ip, e.m) === e.p && (!b || e.m > b.m)) b = e; return b; };
// Routes statiques : next-hop résolu dans la VRF (ou dans la table globale avec « global »), ou interface de sortie imposée, même dans une autre VRF
function addStatics(L, r, t, rib, dyn, glob) {
  const cand = [], v = vn(t), f = tf(t);
  for (let it = 0; it < 3; it++) for (const s of r.routes) {
    if (s.vrf !== v || famOf(s.p) !== f || cand.some(c => c.s === s)) continue;
    let ifn = s.ifn;
    if (ifn === 'Nu0') { cand.push({ s, p: s.p, m: s.m, nh: null, ifn, code: 'S', ad: s.ad, met: 0 }); continue; }
    if (ifn) { const i = r.ifs[ifn]; if (!ifUp(L, r, i, f)) continue; if (s.nh != null && !isLL(s.nh) && !lpm(rib.filter(e => e.code === 'C' && e.ifn === ifn), s.nh)) continue; }
    else { const e = lpm(s.glob ? glob : [...rib, ...cand, ...dyn], s.nh); if (!e || (e.p === s.p && e.m === s.m) || e.ifn === 'Nu0') continue; if (Object.values(r.ifs).some(i => owns(i, s.nh) && i.vrf === (s.glob ? '' : v))) continue; ifn = e.ifn; cand.push({ s, p: s.p, m: s.m, nh: s.nh, via: e.code === 'C' ? s.nh : e.via ?? e.nh ?? s.nh, ifn, auto: true, code: 'S', ad: s.ad, met: 0 }); continue; }
    cand.push({ s, p: s.p, m: s.m, nh: s.nh, via: s.nh, ifn, code: 'S', ad: s.ad, met: 0 });
  }
  return cand;
}
function mergeRib(base, cand) { const g = new Map(); for (const c of cand) { if (base.some(b => b.p === c.p && b.m === c.m)) continue; const k = c.p + '/' + c.m, o = g.get(k); if (!o || c.ad < o[0].ad || (c.ad === o[0].ad && c.met < o[0].met && c.code[0] === 'O')) g.set(k, [c]); else if (c.ad === o[0].ad && c.met === o[0].met) o.push(c); } return [...base, ...[...g.values()].flat()].sort((a, b) => cmpA(a.p, b.p) || a.m - b.m); }
const ribOf = (L, rn, t) => (L.c.rib[rn] || {})[t || ''] || [];
// Chemins égaux : un flux (source, destination) suit toujours le même, comme le fait CEF
const equal = (rib, e) => rib.filter(x => x.p === e.p && x.m === e.m && x.code === e.code);
const pickE = (l, rn, key) => l.length > 1 && key != null ? l[hash(rn + '>' + key) % l.length] : l[0];
// Prochain saut : { e, ifn, gw }. La famille de la destination choisit la table
function nextHop(L, rn, v, dst, key) { const rib = ribOf(L, rn, tkA(v, dst)), b = lpm(rib, dst); if (!b || b.ifn === 'Nu0') return null; const e = key == null ? b : pickE(equal(rib, b), rn, key); return { e, ifn: e.ifn, gw: e.code === 'C' || e.via == null ? dst : e.via }; }

// ================================================================ étiquettes : attribution, LIB et LFIB
// Un label est local à un routeur. Il est attribué une fois par destination (clé), puis gardé.
function labFor(L, r, key) { const s = L.st.lab[r.name] ||= {}; if (s[key] == null) { const used = new Set(Object.values(s)); let n = r.mpls.min; while (used.has(n) && n < r.mpls.max) n++; s[key] = n; } return s[key]; }
// Label sortant vers la route e de la table globale : celui que le voisin LDP propriétaire du next-hop a annoncé
function outOf(L, rn, e) {
  if (!e || e.via == null) return null; const s = L.c.ldp.ses.find(x => x.a === rn && x.ok && Object.values(L.R[x.b].ifs).some(i => i.ip === e.via && !i.vrf)); if (!s) return null;
  const b = (L.c.lib[s.b] || {})[pk(e.p, e.m)]; return b ? b.loc : null; // 'imp' (implicit null), 'exp' (explicit null) ou un numéro
}
function buildLabels(L) {
  const C = L.c; C.lib = {}; C.lfib = {};
  for (const r of Object.values(L.R)) {
    if (!r.mpls.ip || !Object.values(r.ifs).some(i => ldpIf(r, i))) continue; const lib = C.lib[r.name] = {};
    for (const e of ribOf(L, r.name, '')) { if (e.code === 'L' || e.code === 'B' || e.m === 0 || e.ifn === 'Nu0' || (r.mpls.host && e.m !== FULL)) continue; const k = pk(e.p, e.m); if (!lib[k]) lib[k] = { p: e.p, m: e.m, loc: e.code === 'C' ? (r.mpls.xnull ? 'exp' : 'imp') : labFor(L, r, 'g|' + k) }; }
  }
  for (const r of Object.values(L.R)) {
    const F = C.lfib[r.name] = {}, lib = C.lib[r.name] || {}; for (const [k, b] of Object.entries(lib)) if (typeof b.loc === 'number') F[b.loc] = { k: 'g', key: k, p: b.p, m: b.m, paths: ribOf(L, r.name, '').filter(e => e.p === b.p && e.m === b.m).map(e => ({ ifn: e.ifn, nh: e.via, out: outOf(L, r.name, e) })) };
    for (const x of (C.inl[r.name] || [])) F[x.lab] = { k: 'v', ...x };
  }
}
const remotes = (L, rn, k) => L.c.ldp.ses.filter(s => s.a === rn && s.ok).map(s => ({ rid: s.rid, peer: s.b, b: (L.c.lib[s.b] || {})[k] })).filter(x => x.b);

// ================================================================ acheminement, paquet par paquet
// p : { src, dst, proto, sp, dp, cnt }. Résultat : { ok, why, hops: [{ r, ip, vrf, lab }], end: { r, vrf, host, ifn } }
// why : 'U' pas de route, 'M' trop gros avec le bit DF, '.' silence, 'A' liste d'accès, 'L' label inconnu, 'N' pas de label sortant alors qu'il en faut un
const cntLab = (L, rn, lab, p) => { if (p.cnt) { const k = rn + '|' + lab; L.st.cnt[k] = (L.st.cnt[k] || 0) + p.cnt * (p.len || 100); } };
function walk(L, rn, v, p, inIf = null) {
  p = { proto: 'icmp', len: 100, ...p }; const hops = [], f6 = is6(p.dst), F = f6 ? 6 : 4, key = `${p.src}|${p.dst}`; let cur = rn, stack = []; v = vn(v || '');
  const see = i => a1(i, F) ?? (f6 && i.ip != null ? '::FFFF:' + n2ip(i.ip) : i.ip); // un P sans IPv6 répond avec son adresse IPv4 « mappée »
  for (let t = 0; t < 30; t++) {
    const r = L.R[cur], bad = (why, x = {}) => ({ ok: false, why, hops, at: cur, vrf: v, stack, ...x }), H = hops[hops.length - 1]; let g = null;
    if (!stack.length && inIf && !aclPass(r, r.ifs[inIf].acg, p)) return bad('A');
    if (stack[0] === 0) { stack = stack.slice(1); if (!stack.length) v = ''; }
    if (stack.length) {
      const f = (L.c.lfib[cur] || {})[stack[0]]; if (!f) return bad('L'); cntLab(L, cur, stack[0], p);
      if (f.k === 'v') { if (stack.length > 1) return bad('L'); stack = []; v = f.vrf; if (H) H.vrf = v; if (!f.agg) { g = { ifn: f.ifn, gw: f.nh }; if (H) H.ip = see(r.ifs[f.ifn]); } else if (H) { const q = nextHop(L, cur, v, p.dst, key); if (q && r.ifs[q.ifn]) H.ip = see(r.ifs[q.ifn]); } }
      else { const q = pickE(f.paths, cur, key); if (!q) return bad('L'); if (q.out == null) { if (stack.length > 1) return bad('N', { ifn: q.ifn }); stack = []; } else if (q.out === 'imp') stack = stack.slice(1); else stack = [q.out === 'exp' ? 0 : q.out, ...stack.slice(1)]; g = { ifn: q.ifn, gw: q.nh }; }
    }
    if (!g) {
      const o = Object.values(r.ifs).find(i => i.vrf === v && owns(i, p.dst) && ifUp(L, r, i, F)); if (o) return { ok: true, hops, end: { r: cur, vrf: v } };
      if (f6 && !r.v6 && hops.length) return bad('U'); g = nextHop(L, cur, v, p.dst, key); if (!g) return bad('U');
      if (g.e.vpn) { // route VPN : label du VPN dessous, label de transport dessus
        const rib = ribOf(L, cur, ''), b = lpm(rib, g.e.nh); if (!b || b.m === 0 || b.via == null) return bad('U'); const e = pickE(equal(rib, b), cur, key), o2 = outOf(L, cur, e); if (o2 == null) return bad('N', { ifn: e.ifn });
        stack = o2 === 'imp' ? [g.e.vpn.lab] : [o2 === 'exp' ? 0 : o2, g.e.vpn.lab]; g = { ifn: e.ifn, gw: e.via };
      } else if (v === '' && !f6 && g.e.via != null) { const o2 = outOf(L, cur, g.e); if (o2 != null && o2 !== 'imp') stack = [o2 === 'exp' ? 0 : o2]; }
    }
    const i = r.ifs[g.ifn]; if (!i || !lineUp(L, r, i)) return bad('.');
    if (!stack.length) {
      if (inIf && !aclPass(r, i.acgOut, p)) return bad('A');
      const h = hostsOn(L, cur, g.ifn).find(x => hostA(x, F) === p.dst); if (h) return hostOk(L, r, h, F) ? { ok: true, hops: [...hops, { r: h.n, ip: p.dst, vrf: '', lab: [] }], end: { r: cur, vrf: i.vrf, host: h, ifn: g.ifn } } : bad('.');
    }
    // Trop gros : un routeur fragmente l'IPv4 sans bit DF, jamais l'IPv6
    const lim = (stack.length ? mplsMtu(i) : ipMtu(i)) - 4 * stack.length; if (p.len > lim && (p.df || f6)) return bad('M', { lim, ifn: i.name });
    const nx = peerIf(L, cur, g.ifn); if (!nx || !lineUp(L, nx.r, nx.i) || !owns(nx.i, g.gw)) return bad('.');
    cur = nx.r.name; inIf = nx.i.name; v = nx.i.vrf; hops.push({ r: cur, ip: see(nx.i), vrf: v, lab: stack.slice(), ifn: inIf });
  }
  return { ok: false, why: '.', hops, loop: true, at: cur, vrf: v, stack };
}

// ================================================================ OSPFv2 (cœur et PE-CE) et OSPFv3 (IPv6, dans la table globale d'un client)
function osIf(r, i, f = 4) { // { p: processus, area } si OSPF est actif sur l'interface
  if (f === 6) { const p = i.o3.pid != null && r.v6 && i.ip6.length && !i.vrf && r.ospf3[i.o3.pid]; return p ? { p, area: i.o3.area } : null; }
  if (i.ip == null) return null; if (i.os.pid != null) { const p = r.ospf[i.os.pid]; return p && p.vrf === i.vrf ? { p, area: i.os.area } : null; }
  for (const p of Object.values(r.ospf)) if (p.vrf === i.vrf) { const n = p.nets.slice().sort((a, b) => bits(a.wc) - bits(b.wc)).find(x => wcHit({ ip: x.p, wc: x.wc }, i.ip)); if (n) return { p, area: n.area }; }
  return null;
}
const osPass = (p, ifn) => p.passDef ? !p.act.includes(ifn) : p.pass.includes(ifn);
const osBase = (i, f = 4) => (f === 6 ? i.o3 : i.os).cost ?? (isLo(i.name) ? 1 : Math.max(1, Math.floor(100000 / (i.bw || 1000000))));
// « mpls ldp sync » : tant que la session LDP du lien n'est pas montée, OSPF l'annonce au coût maximal
const osCost = (L, r, i, f = 4) => { if (f === 6) return osBase(i, 6); const o = osIf(r, i); return o && o.p.sync && !i.vrf && ldpIf(r, i) && !isLo(i.name) && !(L.c && L.c.ldp.ses.some(s => s.a === r.name && s.ok && s.ifs.includes(i.name))) ? 65535 : osBase(i); };
const osType = (i, f = 4) => { const n = (f === 6 ? i.o3 : i.os).net; return isLo(i.name) ? (n === 'p2p' ? 'POINT_TO_POINT' : 'LOOPBACK') : n === 'p2p' ? 'POINT_TO_POINT' : 'BROADCAST'; };
const osHello = i => i.os.hello ?? 10, osDead = i => i.os.dead ?? osHello(i) * 4;
function osRid(L, r, p) { if (p.rid != null) return p.rid; let lo = null, any = null; for (const i of Object.values(r.ifs)) if (i.vrf === p.vrf && i.ip != null && !i.shut) { if (isLo(i.name)) lo = Math.max(lo ?? 0, i.ip); else any = Math.max(any ?? 0, i.ip); } return lo ?? any ?? 0; }
const domOf = p => p.dom || `0.0.${p.pid >> 8 & 255}.${p.pid & 255}`;
function osAdj(L, f = 4) {
  const out = [];
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) {
    const o = osIf(r, i, f); if (!o || isLo(i.name) || !ifUp(L, r, i, f) || osPass(o.p, i.name)) continue; const q = peerIf(L, r.name, i.name);
    if (!q || !ifUp(L, q.r, q.i, f)) continue; const u = osIf(q.r, q.i, f); if (!u || osPass(u.p, q.i.name)) continue;
    if (f === 4) { const pkt = s => ({ src: s.ip, dst: ip2n('224.0.0.5'), proto: 'ospf' }); if (!aclPass(r, i.acg, pkt(q.i)) || !aclPass(q.r, q.i.acg, pkt(i)) || osHello(i) !== osHello(q.i) || osDead(i) !== osDead(q.i)) continue; if (osType(i) === 'BROADCAST' && (i.mask !== q.i.mask || netOf(i.ip, i.mask) !== netOf(q.i.ip, q.i.mask))) continue; }
    if (String(o.area) !== String(u.area)) continue; const M = f === 6 ? ifMtu : ipMtu, x = M(i), y = M(q.i);
    const ra = osRid(L, r, o.p), rb = osRid(L, q.r, u.p); if (ra === rb) continue;
    // La MTU n'est comparée qu'à la formation (DBD) : une relation déjà FULL des deux côtés survit à son changement
    const was = (n, k, rid) => { const z = L.st.adj[n + '|' + k + (f === 6 ? '|6' : '')]; return !!z && z.rid === rid; }, same = x === y || (was(r.name, i.name, rb) && was(q.r.name, q.i.name, ra));
    out.push({ a: r.name, ai: i.name, pid: o.p.pid, b: q.r.name, bi: q.i.name, bpid: u.p.pid, area: o.area, rid: rb, ip: f === 6 ? q.i.ll : q.i.ip, st: same ? 'FULL' : x < y ? 'EXSTART' : 'EXCHANGE', use: osType(i, f) === osType(q.i, f) && same, cost: osCost(L, r, i, f) });
  }
  return out;
}
function osRoutes(L, r, p, adj, f = 4) { // SPF, puis réseaux annoncés par chaque nœud atteint
  const id = (rn, pid) => rn + '|' + pid, D = { [id(r.name, p.pid)]: { d: 0, via: [] } }, done = new Set(), out = [], PR = R => f === 6 ? R.ospf3 : R.ospf;
  const myAreas = new Set(Object.values(r.ifs).map(i => osIf(r, i, f)).filter(o => o && o.p === p).map(o => String(o.area)));
  for (;;) {
    const k = Object.keys(D).filter(x => !done.has(x)).sort((a, b) => D[a].d - D[b].d)[0]; if (!k) break; done.add(k); const n = D[k];
    for (const e of adj) if (id(e.a, e.pid) === k && e.use) { const t = id(e.b, e.bpid), d = n.d + e.cost, via = n.via.length ? n.via : [{ ifn: e.ai, nh: e.ip }]; if (!D[t] || d < D[t].d) D[t] = { d, via }; else if (d === D[t].d && !done.has(t)) D[t].via = [...D[t].via, ...via]; }
  }
  const cf = (e, x) => x.sub || is6(e.p) || e.m === len2mask(e.p >>> 31 === 0 ? 8 : e.p >>> 30 === 2 ? 16 : 24);
  for (const [k, n] of Object.entries(D)) {
    if (!n.via.length) continue; const [rn, pid] = k.split('|'), R = L.R[rn], P = PR(R)[pid];
    const add = (pfx, m, met, code) => { for (const v of n.via) out.push({ p: netOf(pfx, m), m, nh: v.nh, via: v.nh, ifn: v.ifn, code, ad: 110, met }); };
    for (const i of Object.values(R.ifs)) { const o = osIf(R, i, f); if (!o || o.p !== P || !ifUp(L, R, i, f)) continue; for (const [a, m] of f === 6 ? i.ip6.map(x => [x.a, x.l]) : [[i.ip, i.mask]]) add(a, osType(i, f) === 'LOOPBACK' ? hostM(a) : m, n.d + osCost(L, R, i, f), myAreas.has(String(o.area)) ? 'O' : 'O IA'); }
    for (const e of ribOf(L, rn, tkey(P.vrf, f))) {
      if (e.m && ((P.red.static && e.code === 'S' && cf(e, P.red.static)) || (P.red.connected && e.code === 'C' && !osIf(R, R.ifs[e.ifn], f) && cf(e, P.red.connected)))) add(e.p, e.m, 20, 'O E2');
      // Superbackbone MPLS VPN : même domaine OSPF, la route repart en inter-area ; sinon, en externe. Un PE ignore ces annonces (bit DN).
      if (e.m && P.red.bgp && e.code === 'B' && (e.ad === 20 || e.vpn) && cf(e, P.red.bgp) && !(p.vrf && !p.lite)) { const same = e.osp && e.osp.dom === domOf(P) && e.osp.t === 'O'; add(e.p, e.m, same ? n.d + (e.met || 0) : e.met || 1, same ? 'O IA' : 'O E2'); }
    }
    if (P.defO && (P.defO === 'always' || ribOf(L, rn, tkey(P.vrf, f)).some(e => e.m === 0 && e.code[0] !== 'O'))) add(f === 6 ? '::' : 0, 0, 1, 'O*E2');
  }
  const best = new Map(), rank = c => c === 'O' ? 0 : c === 'O IA' ? 1 : 2; for (const e of out) { const k = e.p + '/' + e.m, o = best.get(k); if (!o || rank(e.code) < rank(o[0].code) || (rank(e.code) === rank(o[0].code) && e.met < o[0].met)) best.set(k, [e]); else if (e.met === o[0].met && e.code === o[0].code && !o.some(x => x.nh === e.nh)) o.push(e); }
  return [...best.values()].flat();
}

// ================================================================ LDP : hellos UDP 646, puis session TCP 646 entre LDP ID
const ldpIf = (r, i) => { if (i.vrf || isLo(i.name)) return false; if (i.mp) return true; const o = osIf(r, i); return !!o && o.p.auto != null && (o.p.auto === 'all' || String(o.p.auto) === String(o.area)); };
const ldpOn = r => r.mpls.ip && Object.values(r.ifs).some(i => ldpIf(r, i));
const ALLR = ip2n('224.0.0.2');
// LDP ID : l'interface imposée si elle est utilisable ; sans « force », un ID déjà en service reste en place
function ldpRid(L, r) {
  const g = Object.values(r.ifs).filter(i => !i.vrf && ifUp(L, r, i)), c = r.mpls.rid && g.find(i => i.name === r.mpls.rid), cur = L.st.rid[r.name], live = cur != null && g.some(i => i.ip === cur);
  const lo = g.filter(i => isLo(i.name)).map(i => i.ip), pick = c ? c.ip : lo.length ? Math.max(...lo) : g.length ? Math.max(...g.map(i => i.ip)) : null;
  return live && !(c && r.mpls.force) ? cur : pick;
}
function ldpRun(L) {
  const disc = [], ses = [], rid = {};
  for (const r of Object.values(L.R)) if (ldpOn(r)) { rid[r.name] = ldpRid(L, r); if (rid[r.name] != null) L.st.rid[r.name] = rid[r.name]; }
  const hello = (r, i) => ldpOn(r) && ldpIf(r, i) && ifUp(L, r, i) && rid[r.name] != null;
  const hears = (r, i, q) => aclPass(r, i.acg, { src: q.i.ip, dst: ALLR, proto: 'udp', sp: 646, dp: 646 });
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) if (hello(r, i)) {
    const q = peerIf(L, r.name, i.name), rx = !!q && hello(q.r, q.i) && hears(r, i, q), e = rx && lpm(ribOf(L, r.name, ''), rid[q.r.name]);
    disc.push({ a: r.name, ifn: i.name, rx, b: rx ? q.r.name : null, rid: rx ? rid[q.r.name] : null, src: rx ? q.i.ip : null, noroute: rx && !(e && e.m), both: rx && hears(q.r, q.i, { i }) });
  }
  for (const d of disc) {
    if (!d.rx) continue; const o = ses.find(s => s.a === d.a && s.b === d.b); if (o) { o.ifs.push(d.ifn); o.srcs.push(d.src); continue; }
    const me = rid[d.a], pe = d.rid, back = disc.find(x => x.a === d.b && x.b === d.a), s = { a: d.a, b: d.b, me, rid: pe, ifs: [d.ifn], srcs: [d.src], ok: false, why: null }; ses.push(s);
    const [hi, lo, hr, lr] = me > pe ? [me, pe, d.a, d.b] : [pe, me, d.b, d.a];
    if (me === pe) s.why = 'rid'; else if (!back) s.why = 'hello'; else if (d.noroute || back.noroute) s.why = 'route';
    else if ((L.R[d.a].mpls.pw[n2ip(pe)] || null) !== (L.R[d.b].mpls.pw[n2ip(me)] || null)) s.why = 'pw';
    else { const x = walk(L, hr, '', { src: hi, dst: lo, proto: 'tcp', sp: 40000, dp: 646 }), y = walk(L, lr, '', { src: lo, dst: hi, proto: 'tcp', sp: 646, dp: 40000 }); if (!x.ok || !y.ok) s.why = 'tcp'; else s.ok = true; }
  }
  L.c.ldp = { disc, ses, rid };
}

// ================================================================ BGP : IPv4 et IPv6 (table globale et par VRF), VPNv4 et VPNv6
const bRid = (L, r) => { if (r.bgp && r.bgp.rid != null) return r.bgp.rid; const g = Object.values(r.ifs).filter(i => !i.vrf && i.ip != null && !i.shut), lo = g.filter(i => isLo(i.name)); const l = (lo.length ? lo : g).map(i => i.ip); return l.length ? Math.max(...l) : 0; };
const nbOf = (r, t) => !r.bgp || t === T6 ? {} : t ? (r.bgp.vrf[t] || { nb: {} }).nb : r.bgp.nb;
const afc = (r, t) => !r.bgp ? null : t ? r.bgp.vrf[t] : r.bgp;
const vk = f => f === 6 ? 'v6' : 'v4';
const isRR = (r, f = 4) => !!r.bgp && Object.values(r.bgp.nb).some(n => n[vk(f)].act && n[vk(f)].rrc);
const vpnVrf = (r, t) => { const V = r.vrf[vn(t)]; return !!V && !!V.rd && V[tf(t)].on; };
const uniOn = (n, x, t) => t || !x.includes(':') ? n.a4 : n.a6;
const sooOf = (r, n) => n.soo || ((r.rm[n.rmi] || []).find(e => e.set.soo) || { set: {} }).set.soo || null; // « neighbor soo », ou route-map d'entrée
const perVrf = (r, v, f) => { const m = r.mpls.lm[v] || r.mpls.lm['*'] || {}; return m[f] === 'vrf'; };
function srcOf(L, r, t, n, ip) { const f = famOf(ip); if (n.src) { const i = r.ifs[n.src]; return ifUp(L, r, i, f) && i.vrf === vn(t) ? a1(i, f) : null; } const g = nextHop(L, r.name, t, ip); return g && r.ifs[g.ifn] ? a1(r.ifs[g.ifn], f) : null; }
function sessions(L) {
  const S = [];
  for (const r of Object.values(L.R)) if (r.bgp) for (const t of ['', ...Object.keys(r.bgp.vrf)]) for (const [x, n] of Object.entries(nbOf(r, t))) {
    const ip = ip2n(x), s = { a: r.name, v: t, ip: x, n, st: 'Idle', why: null }; S.push(s); if (n.as == null) { s.why = 'cfg'; continue; } if (n.shut) { s.why = 'shut'; s.st = 'Idle (Admin)'; continue; }
    const live = (m, y, u) => uniOn(m, y, u) || (!u && (m.v4.act || m.v6.act)); if (!live(n, x, t)) { s.why = 'af'; continue; }
    const g = nextHop(L, r.name, t, ip), src = srcOf(L, r, t, n, ip), e = n.as !== r.bgp.as; if (!g || src == null) { s.why = 'route'; continue; } if (e && !n.mh && g.e.code !== 'C') { s.why = 'direct'; continue; }
    s.src = src; s.st = 'Active'; const w = walk(L, r.name, t, { src, dst: ip, proto: 'tcp', sp: 40001, dp: 179 }); if (!w.ok || w.end.host) { s.why = 'path'; continue; }
    const b = L.R[w.end.r], bt = w.end.vrf ? tkA(w.end.vrf, ip) : '', y = n2ip(src), m = nbOf(b, bt)[y]; if (!m || m.shut || !live(m, y, bt)) { s.why = 'peer'; continue; }
    // Celui qui décroche : un « update-source » écrit doit désigner l'adresse appelée ; absent, il accepte
    if (m.src && srcOf(L, b, bt, m, src) !== ip) { s.why = 'src'; continue; } if (e && !m.mh && (nextHop(L, b.name, bt, src) || { e: {} }).e.code !== 'C') { s.why = 'direct'; continue; } if (n.as !== b.bgp.as || m.as !== r.bgp.as) { s.why = 'as'; s.st = 'Idle'; continue; } if ((n.pw || '') !== (m.pw || '')) { s.why = 'pw'; continue; }
    if (!walk(L, b.name, bt, { src: ip, dst: src, proto: 'tcp', sp: 179, dp: 40001 }).ok) { s.why = 'path'; continue; }
    Object.assign(s, { st: 'Established', b: b.name, bv: bt, m, peer: y, ebgp: e, ta: t || tkA('', ip), tb: bt || tkA('', ip), uni: uniOn(n, x, t) && uniOn(m, y, bt), vpn4: !t && !bt && n.v4.act && m.v4.act, vpn6: !t && !bt && n.v6.act && m.v6.act });
  }
  // Un seul appel réussi suffit : la session vaut aussi pour le routeur dont l'appel échoue (« update-source » oublié d'un côté)
  for (const s of S.filter(z => z.st === 'Established')) { const o = S.find(z => z.a === s.b && z.v === s.bv && z.ip === s.peer); if (o && o.st !== 'Established') Object.assign(o, { st: 'Established', why: null, src: ip2n(s.ip), b: s.a, bv: s.v, m: s.n, peer: s.ip, ebgp: s.ebgp, ta: s.tb, tb: s.ta, uni: s.uni, vpn4: s.vpn4, vpn6: s.vpn6 }); }
  return S;
}
// Meilleur chemin : renvoie [plus petit que 0 si a gagne, motif]
const ORD = { i: 0, e: 1, '?': 2 };
function better(a, b) { return b.w - a.w || b.lp - a.lp || (b.local ? 1 : 0) - (a.local ? 1 : 0) || a.as.length - b.as.length || ORD[a.o] - ORD[b.o] || (a.as[0] === b.as[0] ? (a.med || 0) - (b.med || 0) : 0) || (b.ebgp ? 1 : 0) - (a.ebgp ? 1 : 0) || (a.igp || 0) - (b.igp || 0) || (a.orig || a.prid || 0) - (b.orig || b.prid || 0) || (a.cl || []).length - (b.cl || []).length || cmpA(ip2n(a.from || '0.0.0.0'), ip2n(b.from || '0.0.0.0')); }
function originate(L, r, t) {
  const af = afc(r, t); if (!af) return []; const v = vn(t), rib = ribOf(L, r.name, t), out = [], O = new Map();
  const mk = (e, o, x = {}) => { const k = pk(e.p, e.m); if (O.has(k) && o === '?') return; const q = { p: e.p, m: e.m, nh: e.code === 'C' ? 0 : e.via ?? e.nh ?? 0, as: [], lp: 100, med: e.met || 0, o, w: 32768, local: true, valid: true, from: '0.0.0.0', prid: bRid(L, r), ifn: e.ifn, conn: e.code === 'C' || e.ifn === 'Nu0', ...x }; O.set(k, q); };
  for (const n of af.nets) { const e = rib.find(z => z.p === n.p && z.m === n.m && z.code !== 'B' && z.code !== 'L'); if (e) mk(e, 'i'); }
  for (const e of rib) {
    if (e.code === 'L' || e.code === 'B' || (e.m === 0 && !af.defO)) continue;
    if (af.red.connected && e.code === 'C') mk(e, '?'); if (af.red.static && e.code === 'S') mk(e, '?');
    if (af.red.ospf) { const P = r.ospf[af.red.ospf.pid]; if (P && P.vrf === v) { const o = e.code === 'C' && osIf(r, r.ifs[e.ifn]); if (e.code[0] === 'O' && (af.red.ospf.ext || !/E2/.test(e.code))) mk(e, '?', { osp: { dom: domOf(P), t: /E2/.test(e.code) ? 'E' : 'O', rid: osRid(L, r, P), area: 0 } }); else if (o && o.p === P) mk(e, '?', { osp: { dom: domOf(P), t: 'O', rid: osRid(L, r, P), area: 0 } }); } }
  }
  out.push(...O.values()); return out;
}
function bgpRun(L) {
  const C = L.c, Rs = Object.values(L.R).filter(r => r.bgp), S = sessions(L); let tab = C.tab || {}, sig = '', adv = [], deny = {}, vpnIn = {}, inl = {};
  const up = S.filter(s => s.st === 'Established'), cid = r => r.bgp.cid ?? bRid(L, r), noExt = n => n.ext === 'none';
  const igp = (r, nh) => { const e = lpm(ribOf(L, r.name, ''), nh); return e && e.m ? e.met : null; };
  for (let it = 0; it < 14; it++) {
    adv = []; inl = {};
    for (const r of Rs) {
      const l = inl[r.name] = [];
      for (const t of vrfs(r)) {
        const v = vn(t), f = tf(t); if (!v || !vpnVrf(r, t) || !Object.values(r.bgp.nb).some(n => n[vk(f)].act)) continue; const pv = perVrf(r, v, f), bx = r.bgp.bx[f] || (r.bgp.vrf[t] || {}).bx;
        for (const [k, x] of Object.entries((tab[r.name] || {})[t] || {})) {
          let q = x.best; if (!q) continue; if (!(q.local || q.ebgp) || q.imp) { if (!bx) continue; q = x.list.filter(z => z.valid && z.ebgp && !z.imp).sort(better)[0]; if (!q) continue; } // « best external »
          const agg = pv || !!q.conn, ifn = q.conn ? q.ifn : q.ifn || (nextHop(L, r.name, v, q.nh) || {}).ifn; if (agg || ifn) l.push({ lab: labFor(L, r, pv ? `v|${t}` : `v|${t}|${k}`), t, vrf: v, p: q.p, m: q.m, key: k, pv, agg, nh: agg ? null : q.via ?? q.nh, ifn, q });
        }
      }
    }
    for (const s of up) {
      const r = L.R[s.a], me = bRid(L, r), own = r.bgp.as; if (s.uni) for (const x of Object.values((tab[s.a] || {})[s.ta] || {})) {
        const q = x.best; if (!q || q.from === s.ip || (!s.ebgp && !q.local && !q.ebgp && !q.imp)) continue; if (s.ebgp && q.soo && q.soo === sooOf(r, s.n)) continue; // site of origin : ne pas rendre la route à son site
        const as = s.ebgp && s.n.aso ? q.as.map(z => z === s.n.as ? own : z) : q.as, y = rmap(r, s.n.rmo, { p: q.p, m: q.m, as, o: q.o, med: s.ebgp && !q.local ? null : q.med, lp: s.ebgp ? 100 : q.lp, nh: s.ebgp || s.n.nhs || q.local ? ip2n(s.peer) : q.nh, prid: me, osp: null }); if (!y) continue;
        adv.push({ s, f: 'uni', x: s.ebgp ? { ...y, as: [own, ...y.as], soo: null } : y });
      }
      for (const f of [4, 6]) {
        if (!s['vpn' + f]) continue; const k = vk(f), nx = noExt(s.n[k]);
        for (const l of inl[s.a]) if (tf(l.t) === f) { const q = l.q, V = r.vrf[l.vrf]; adv.push({ s, f: 'vpn' + f, x: { rd: V.rd, p: q.p, m: q.m, as: q.as, o: q.o, med: q.med ?? 0, lp: q.lp, nh: ip2n(s.peer), lab: l.lab, rt: nx ? [] : rts(V, f).exp.slice(), soo: nx ? null : q.soo || null, osp: nx ? null : q.osp || null, prid: me } }); }
        if (isRR(r, f)) { const g = {}; for (const q of vpnIn[s.a] || []) { if (famOf(q.p) !== f) continue; const z = q.rd + '|' + pk(q.p, q.m); if (q.valid && (!g[z] || better(q, g[z]) < 0)) g[z] = q; } for (const q of Object.values(g)) if (q.from !== s.ip && (s.n[k].rrc || q.client)) adv.push({ s, f: 'vpn' + f, x: { ...q, orig: q.orig || q.prid, cl: [cid(r), ...(q.cl || [])], prid: me, from: undefined, rt: nx ? [] : q.rt, soo: nx ? null : q.soo } }); }
      }
    }
    const nt = {}; vpnIn = {}; deny = {};
    for (const r of Rs) {
      const T = nt[r.name] = {}, me = bRid(L, r), mine = vrfs(r).filter(t => vn(t) && vpnVrf(r, t)), imps = { 4: new Set(), 6: new Set() }; for (const t of mine) for (const x of rts(r.vrf[vn(t)], tf(t)).imp) imps[tf(t)].add(x); vpnIn[r.name] = []; deny[r.name] = [];
      const inb = adv.filter(a => a.s.b === r.name);
      for (const a of inb) if (a.f !== 'uni') { const f = +a.f[3], q = { ...a.x, from: a.s.peer, w: 0, client: a.s.m[vk(f)].rrc, igp: igp(r, a.x.nh), ebgp: false }; q.valid = q.igp != null; if (q.orig === me || (q.cl || []).includes(cid(r))) continue; if (isRR(r, f) || !r.bgp.rtf || q.rt.some(t => imps[f].has(t))) vpnIn[r.name].push(q); else deny[r.name].push(q); }
      for (const t of vrfs(r)) {
        const v = vn(t), f = tf(t), l = originate(L, r, t);
        for (const a of inb) if (a.f === 'uni' && a.s.tb === t) {
          const n = a.s.m; if (a.s.ebgp && a.x.as.filter(z => z === r.bgp.as).length > n.aai) { deny[r.name].push({ ...a.x, loop: true, from: a.s.peer }); continue; } const g = nextHop(L, r.name, v, a.x.nh), y = rmap(r, n.rmi, { ...a.x, from: a.s.peer, w: 0 }); if (!y) continue;
          const on = g && g.e.code === 'C' && is6(a.x.nh) ? peerIf(L, r.name, g.ifn) : null; l.push({ ...y, soo: y.soo || (a.s.ebgp ? n.soo : null) || null, ebgp: a.s.ebgp, valid: !!g && !g.e.vpn, igp: g ? g.e.met : 0, ifn: g ? g.ifn : null, via: g ? (on && owns(on.i, a.x.nh) ? on.i.ll : g.gw) : null });
        }
        if (v && vpnVrf(r, t)) { const I = rts(r.vrf[v], f).imp; for (const q of vpnIn[r.name]) if (famOf(q.p) === f && q.rt.some(z => I.includes(z))) l.push({ ...q, imp: q.rd, ebgp: false }); for (const u of mine) if (u !== t && tf(u) === f && rts(r.vrf[vn(u)], f).exp.some(z => I.includes(z))) for (const x of Object.values((tab[r.name] || {})[u] || {})) { const q = x.best; if (q && !q.imp) l.push({ ...q, imp: r.vrf[vn(u)].rd, lvrf: vn(u), rt: rts(r.vrf[vn(u)], f).exp.slice() }); } }
        const g = T[t] = {}; for (const q of l) (g[pk(q.p, q.m)] ||= { list: [] }).list.push(q); for (const x of Object.values(g)) x.best = x.list.filter(q => q.valid).sort(better)[0] || null;
      }
    }
    const s2 = JSON.stringify([nt, inl], (k, x) => k === 's' || k === 'q' ? undefined : x); tab = nt; if (s2 === sig) break; sig = s2;
  }
  C.tab = tab; C.ses = S; C.adv = adv; C.vpnIn = vpnIn; C.deny = deny; C.inl = inl;
}
// Routes BGP à proposer à la table de routage de la VRF v
function bgpRib(L, r, v) {
  const out = []; for (const t of Object.values(((L.c.tab || {})[r.name] || {})[v] || {})) { const q = t.best; if (!q || (q.local && !q.lvrf)) continue;
    if (q.lvrf) out.push({ p: q.p, m: q.m, nh: q.conn || !q.nh ? null : q.nh, via: q.conn ? null : q.via ?? q.nh, ifn: q.ifn, code: 'B', ad: 20, met: q.med || 0, lvrf: q.lvrf, osp: q.osp });
    else if (q.imp) out.push({ p: q.p, m: q.m, nh: q.nh, via: q.nh, ifn: null, code: 'B', ad: 200, met: q.med || 0, vpn: { lab: q.lab }, osp: q.osp, as: q.as, from: q.from });
    else out.push({ p: q.p, m: q.m, nh: q.nh, via: q.via, ifn: q.ifn, code: 'B', ad: q.ebgp ? 20 : 200, met: q.med || 0, as: q.as, from: q.from }); }
  return out;
}


// ================================================================ calcul complet, jusqu'au point fixe
function compute(L) {
  linkState(L); const C = L.c = { rib: {}, adj: [], adj6: [], ldp: { disc: [], ses: [], rid: {} }, lib: {}, lfib: {}, inl: {}, tab: {}, ses: [], adv: [], vpnIn: {}, deny: {} }, Rs = Object.values(L.R), has3 = Rs.some(r => Object.keys(r.ospf3).length); let sig = '';
  for (let pass = 0; pass < 24; pass++) {
    const nr = {}; for (const r of Rs) { nr[r.name] = {}; for (const t of vrfs(r)) { const b = baseRib(L, r, t), dyn = [], f = tf(t); for (const p of Object.values(f === 6 ? r.ospf3 : r.ospf)) if (p.vrf === vn(t)) dyn.push(...osRoutes(L, r, p, f === 6 ? C.adj6 : C.adj, f)); if (r.bgp) dyn.push(...bgpRib(L, r, t)); nr[r.name][t] = mergeRib(b, [...addStatics(L, r, t, b, dyn, t === '' || t === T6 ? b : nr[r.name][f === 6 ? T6 : '']), ...dyn]); } }
    C.rib = nr; C.adj = osAdj(L); C.adj6 = has3 ? osAdj(L, 6) : []; ldpRun(L); buildLabels(L); bgpRun(L); buildLabels(L);
    const s2 = JSON.stringify([nr, [...C.adj, ...C.adj6].map(a => a.a + a.ai + a.cost + a.st), C.ldp.ses.map(s => s.a + s.b + s.ok), C.ses.map(s => s.a + s.ip + s.st), C.inl], (k, x) => k === 'q' ? undefined : x); if (s2 === sig) break; sig = s2;
  }
  logs(L);
}
const split2 = k => { const i = k.indexOf('|'); return [k.slice(0, i), k.slice(i + 1)]; };
const LDPWHY = { hello: 'Discovery Hello Hold Timer expired', route: 'TCP connection closed by peer', tcp: 'Session KeepAlive Timer expired', pw: 'TCP connection closed by peer', rid: 'TCP connection closed by peer' };
function logs(L) {
  const C = L.c, st = L.st, ifs = {}, adj = {}, ldp = {}, bgp = {}, now = Date.now();
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) ifs[r.name + '|' + i.name] = i.shut ? 'a' : i.pd ? 'd' : 'u';
  for (const a of C.adj) if (a.st === 'FULL') adj[a.a + '|' + a.ai] = { rid: a.rid, pid: a.pid }; for (const a of C.adj6) if (a.st === 'FULL') adj[a.a + '|' + a.ai + '|6'] = { rid: a.rid, pid: a.pid }; for (const s of C.ldp.ses) if (s.ok) ldp[s.a + '|' + s.b] = s.rid; for (const s of C.ses) if (s.st === 'Established') bgp[s.a + '|' + s.v + '|' + s.ip] = 1;
  for (const [k, v] of Object.entries(ifs)) { const o = st.ifs[k]; if (o === v) continue; const [rn, ifn] = split2(k), n = longIf(ifn); st.t['if' + k] = now; if (o == null) continue; if (!isLo(ifn)) emit(L, rn, v === 'a' ? `%LINK-5-CHANGED: Interface ${n}, changed state to administratively down` : `%LINK-3-UPDOWN: Interface ${n}, changed state to ${v === 'd' ? 'down' : 'up'}`); if ((v === 'u') !== (o === 'u')) emit(L, rn, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to ${v === 'u' ? 'up' : 'down'}`); }
  const live = (rn, ifn) => { const r = L.R[rn]; return r && lineUp(L, r, r.ifs[ifn]); }, oh = (k, a) => { const [rn, x] = split2(k), [ifn, six] = x.split('|'); return [rn, ifn, `%OSPF${six ? 'v3' : ''}-5-ADJCHG: Process ${a.pid}, ${six ? 'IPv6, ' : ''}Nbr ${n2ip(a.rid)} on ${longIf(ifn)}`]; };
  for (const [k, a] of Object.entries(st.adj)) if (!adj[k]) { const [rn, ifn, h] = oh(k, a); emit(L, rn, `${h} from FULL to DOWN, Neighbor Down: ${live(rn, ifn) ? 'Dead timer expired' : 'Interface down or detached'}`); }
  for (const [k, a] of Object.entries(adj)) if (!st.adj[k]) { st.t['ad' + k] = now; const [rn, , h] = oh(k, a); emit(L, rn, `${h} from LOADING to FULL, Loading Done`); }
  for (const [k, x] of Object.entries(st.ldp)) if (ldp[k] !== x) { const [a, b] = split2(k), s = C.ldp.ses.find(z => z.a === a && z.b === b); emit(L, a, `%LDP-5-NBRCHG: LDP Neighbor ${n2ip(x)}:0 (${hash(b) % 7 + 1}) is DOWN (${s ? LDPWHY[s.why] || 'TCP connection closed by peer' : 'Discovery Hello Hold Timer expired'})`); }
  for (const [k, x] of Object.entries(ldp)) if (st.ldp[k] !== x) { st.t['ldp' + k] = now; const [a, b] = split2(k); emit(L, a, `%LDP-5-NBRCHG: LDP Neighbor ${n2ip(x)}:0 (${hash(b) % 7 + 1}) is UP`); }
  const bn = k => { const p = k.split('|'); return [p[0], `neighbor ${p[2]} ${p[1] ? `vpn vrf ${vn(p[1])} ` : ''}`]; };
  for (const k of Object.keys(st.bgp)) if (!bgp[k]) { const [a, t] = bn(k); emit(L, a, `%BGP-5-ADJCHANGE: ${t}Down ${C.ses.some(s => k === s.a + '|' + s.v + '|' + s.ip) ? 'Peer closed the session' : 'Neighbor deleted'}`); }
  for (const k of Object.keys(bgp)) if (!st.bgp[k]) { st.t['bg' + k] = now; const [a, t] = bn(k); emit(L, a, `%BGP-5-ADJCHANGE: ${t}Up `); }
  for (const s of C.ldp.ses) if (s.why === 'pw' && st.t['pw' + s.a + s.b] !== 1) { st.t['pw' + s.a + s.b] = 1; badAuth(L, s); } else if (s.ok) delete st.t['pw' + s.a + s.b];
  for (const s of C.ses) { const k = 'bpw' + s.a + s.ip; if (s.why === 'pw') { if (st.t[k] !== 1) { st.t[k] = 1; const w = Object.values(L.R).find(r => Object.values(r.ifs).some(i => owns(i, ip2n(s.ip)))), m = w && nbOf(w, s.v)[n2ip(s.src)]; if (s.n.pw) emit(L, s.a, `%TCP-6-BADAUTH: ${m && m.pw ? 'Invalid' : 'No'} MD5 digest from ${s.ip}(179) to ${n2ip(s.src)}(${20000 + hash(k) % 30000}) tableid - 0`); } } else delete st.t[k]; }
  for (const r of Object.values(L.R)) { const d = (C.deny[r.name] || []).map(q => (q.loop ? 'L' : 'R') + (q.rd || '') + pk(q.p, q.m) + q.from).join(); if ((r.dbg.bgpv || r.dbg.bgpv6 || r.dbg.bgpu) && d && st.deny[r.name] !== d) dbgDeny(L, r.name); st.deny[r.name] = d; }
  const sv = JSON.stringify([C.inl, Object.keys(bgp)]); const h = hash(sv); if (st.vh !== h) { st.vh = h; st.ver += 2; }
  Object.assign(st, { ifs, adj, ldp, bgp });
}
// Mot de passe LDP : c'est TCP qui refuse, avec un message différent selon que le résumé manque ou qu'il est faux
function badAuth(L, s) { const [hi, lo] = s.me > s.rid ? [s.a, s.b] : [s.b, s.a]; if (s.a !== lo) return; const ph = L.R[hi].mpls.pw[n2ip(s.me)], a = n2ip(s.rid), b = n2ip(s.me); if (L.R[lo].mpls.pw[a]) emit(L, lo, `%TCP-6-BADAUTH: ${ph ? 'Invalid' : 'No'} MD5 digest from ${a}(${40000 + hash(hi) % 9999}) to ${b}(646) tableid - 0`); }
const mapNh = (q, f) => f === 6 ? '::FFFF:' + n2ip(q.nh) : n2ip(q.nh);
// debug des mises à jour BGP : une route sans route target voulu, ou qui contient notre AS, est refusée à l'entrée
function dbgDeny(L, rn) {
  const say = x => emit(L, rn, x), D = L.R[rn].dbg;
  for (const q of L.c.deny[rn] || []) {
    const f = famOf(q.p), a = q.as.length ? q.as.join(' ') : ''; if (q.loop) { if (D.bgpu) say(`BGP(${f === 6 ? 1 : 0}): ${q.from} rcv UPDATE about ${pk(q.p, q.m)} -- DENIED due to: AS-PATH contains our own AS;`); continue; } if (!D[f === 6 ? 'bgpv6' : 'bgpv']) continue; const n = f === 6 ? 5 : 4;
    say(`BGP(${n}): ${q.from} rcvd UPDATE w/ attr: nexthop ${mapNh(q, f)}, origin ${q.o}, localpref ${q.lp}, metric ${q.med || 0}${a ? ', merged path ' + a + ', AS_PATH ' : ''}${q.rt.length ? ', extended community ' + q.rt.map(t => 'RT:' + t).join(' ') : ''}`); say(`BGP(${n}): ${q.from} rcvd ${f === 6 ? `[${q.rd}]` : q.rd + ':'}${pk(q.p, q.m)}, label ${q.lab} -- DENIED due to:  extended community not supported;`);
  }
}

// ================================================================ ping, aller et retour
function srcFor(L, rn, v, dst) { const f = famOf(dst), g = nextHop(L, rn, v, dst); if (!g) return null; const r = L.R[rn]; if (g.e.vpn || (g.ifn && r.ifs[g.ifn].vrf !== vn(v))) { const i = Object.values(r.ifs).find(x => x.vrf === vn(v) && ifUp(L, r, x, f)); return i ? a1(i, f) : null; } return a1(r.ifs[g.ifn], f); }
function back(L, w, p) { const e = w.end; return e.host ? walk(L, e.r, L.R[e.r].ifs[e.ifn].vrf, p, null) : walk(L, e.r, e.vrf, p); }
function ping(L, rn, v, dst, src, x = {}) {
  if (src == null) { src = srcFor(L, rn, v, dst); if (src == null) return 'U'; }
  const w = walk(L, rn, v, { src, dst, ...x }); if (!w.ok) return w.why === 'M' ? 'M' : w.why === 'A' ? (w.at === rn ? '.' : 'U') : w.why === 'U' ? (w.at === rn ? '.' : walk(L, w.at, w.vrf, { src: dst, dst: src }).ok ? 'U' : '.') : '.';
  return back(L, w, { src: dst, dst: src, ...x }).ok ? '!' : '.';
}
function hostWalk(L, name, dst, x = {}) {
  const H = L.spec.hosts || [], f = x.f || (dst.includes(':') ? 6 : 4), h = H.find(z => z.n === name), d = H.find(z => z.n === dst); if (!h) return { ok: false }; const r = L.R[h.r]; if (!hostOk(L, r, h, f)) return { ok: false }; const src = hostA(h, f), to = d ? hostA(d, f) : ip2n(dst); if (to == null) return { ok: false };
  const w = walk(L, h.r, r.ifs[h.ifn].vrf, { src, dst: to, ...x }, h.ifn); if (!w.ok || (d && (!w.end.host || w.end.host.n !== d.n))) return { ...w, ok: false }; const b = back(L, w, { src: to, dst: src, ...x }); return { ...w, ok: b.ok && !!b.end.host && b.end.host.n === h.n, back: b };
}
const hostPing = (L, a, b, x) => hostWalk(L, a, b, x).ok;

// ================================================================ running-config
const adT = x => x.wc === FULL ? 'any' : x.wc === 0 ? 'host ' + n2ip(x.ip) : `${n2ip(x.ip)} ${n2ip(x.wc)}`;
const PN = { 53: 'domain', 123: 'ntp', 80: 'www', 23: 'telnet', 179: 'bgp' };
const aclText = x => `${x.act} ${x.proto} ${adT(x.s)}${x.sp != null ? ' eq ' + (PN[x.sp] || x.sp) : ''} ${adT(x.d)}${x.dp != null ? ' eq ' + (PN[x.dp] || x.dp) : ''}`;
function ifText(r, i) {
  const o = ['interface ' + longIf(i.name)]; if (i.desc) o.push(' description ' + i.desc); if (i.bw) o.push(' bandwidth ' + i.bw); if (i.mtu) o.push(' mtu ' + i.mtu); if (i.vrf) o.push((r.vrf[i.vrf] && r.vrf[i.vrf].old ? ' ip vrf forwarding ' : ' vrf forwarding ') + i.vrf);
  o.push(i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address'); if (i.imtu) o.push(' ip mtu ' + i.imtu); if (i.acg) o.push(` ip access-group ${i.acg} in`); if (i.acgOut) o.push(` ip access-group ${i.acgOut} out`);
  const s = i.os; if (s.net) o.push(' ip ospf network ' + (s.net === 'p2p' ? 'point-to-point' : 'broadcast')); if (s.hello) o.push(' ip ospf hello-interval ' + s.hello); if (s.dead) o.push(' ip ospf dead-interval ' + s.dead); if (s.pid != null) o.push(` ip ospf ${s.pid} area ${s.area}`); if (s.cost) o.push(' ip ospf cost ' + s.cost);
  if (i.shut) o.push(' shutdown'); if (i.ll !== autoLL(r.name, i.name)) o.push(` ipv6 address ${i.ll} link-local`); for (const x of i.ip6) o.push(` ipv6 address ${x.a}/${x.l}`); if (i.mp) o.push(' mpls ip'); if (i.mmtu) o.push(' mpls mtu ' + i.mmtu);
  const s3 = i.o3; if (s3.net) o.push(' ospfv3 network ' + (s3.net === 'p2p' ? 'point-to-point' : 'broadcast')); if (s3.pid != null) o.push(` ospfv3 ${s3.pid} ipv6 area ${s3.area}`); if (s3.cost) o.push(' ospfv3 cost ' + s3.cost); return o;
}
const redT = (k, x) => k === 'ospf' ? `redistribute ospf ${x.pid}${x.ext ? ' match internal external 1 external 2' : ''}` : 'redistribute ' + k;
function bgpText(r) {
  const b = r.bgp, o = [`router bgp ${b.as}`]; if (b.rid != null) o.push(' bgp router-id ' + n2ip(b.rid)); if (b.cid != null) o.push(' bgp cluster-id ' + n2ip(b.cid)); o.push(' bgp log-neighbor-changes'); if (!b.a4) o.push(' no bgp default ipv4-unicast'); if (!b.rtf) o.push(' no bgp default route-target filter');
  const srt = N => Object.entries(N).filter(([, n]) => n.as != null).sort((x, y) => cmpA(ip2n(x[0]), ip2n(y[0]))), N = srt(b.nb), ses = (p, x, n) => [`${p}neighbor ${x} remote-as ${n.as}`, ...(n.desc ? [`${p}neighbor ${x} description ${n.desc}`] : []), ...(n.pw ? [`${p}neighbor ${x} password ${n.pw}`] : []), ...(n.shut ? [`${p}neighbor ${x} shutdown`] : []), ...(n.mh ? [`${p}neighbor ${x} ebgp-multihop 255`] : []), ...(n.src ? [`${p}neighbor ${x} update-source ${longIf(n.src)}`] : [])];
  const pol = (p, x, n) => [...(n.aso ? [`${p}neighbor ${x} as-override`] : []), ...(n.nhs ? [`${p}neighbor ${x} next-hop-self`] : []), ...(n.aai ? [`${p}neighbor ${x} allowas-in ${n.aai}`] : []), ...(n.soo ? [`${p}neighbor ${x} soo ${n.soo}`] : []), ...(n.rmi ? [`${p}neighbor ${x} route-map ${n.rmi} in`] : []), ...(n.rmo ? [`${p}neighbor ${x} route-map ${n.rmo} out`] : [])];
  const src = (p, a) => [...(a.bx === true ? [p + 'bgp advertise-best-external'] : []), ...a.nets.map(n => is6(n.p) ? `${p}network ${pk(n.p, n.m)}` : `${p}network ${n2ip(n.p)} mask ${n2ip(n.m)}`), ...Object.entries(a.red).map(([k, x]) => p + redT(k, x)), ...(a.defO ? [p + 'default-information originate'] : [])];
  for (const [x, n] of N) o.push(...ses(' ', x, n)); const s6 = x => x.includes(':'), any6 = N.some(([x, n]) => s6(x) || n.a6) || b.vrf[T6], fam = N.some(([, n]) => n.v4.act || n.v6.act) || Object.keys(b.vrf).length || !b.a4 || any6;
  if (!fam) { o.splice(o.length - N.reduce((a, [x, n]) => a + ses(' ', x, n).length, 0), 0, ...src(' ', b)); for (const [x, n] of N) { o.push(...pol(' ', x, n)); if (!n.a4) o.push(` no neighbor ${x} activate`); } return [...o, '!']; }
  o.push(' !', ' address-family ipv4', ...src('  ', b), ...N.flatMap(([x, n]) => [`  ${n.a4 ? '' : 'no '}neighbor ${x} activate`, ...(s6(x) ? [] : pol('  ', x, n))]), ' exit-address-family');
  for (const [k, w] of [['v4', 'vpnv4'], ['v6', 'vpnv6']]) if (N.some(([, n]) => n[k].act)) o.push(' !', ` address-family ${w}`, ...(b.bx[+w[4]] ? ['  bgp advertise-best-external'] : []), ...N.filter(([, n]) => n[k].act).flatMap(([x, n]) => [`  neighbor ${x} activate`, ...(n[k].ext === 'none' ? [] : [`  neighbor ${x} send-community ${n[k].ext === 'both' ? 'both' : 'extended'}`]), ...(n[k].rrc ? [`  neighbor ${x} route-reflector-client`] : [])]), ' exit-address-family');
  if (any6) o.push(' !', ' address-family ipv6', ...(b.vrf[T6] ? src('  ', b.vrf[T6]) : []), ...N.filter(([, n]) => n.a6).flatMap(([x, n]) => [`  neighbor ${x} activate`, ...pol('  ', x, n)]), ' exit-address-family');
  for (const [t, a] of Object.entries(b.vrf)) if (vn(t)) o.push(' !', ` address-family ipv${tf(t)} vrf ${vn(t)}`, ...src('  ', a), ...srt(a.nb).flatMap(([x, n]) => [...ses('  ', x, n), `  ${n.a4 ? '' : 'no '}neighbor ${x} activate`, ...pol('  ', x, n)]), ' exit-address-family'); return [...o, '!'];
}
const rtLines = (p, x) => [...x.exp.map(t => `${p}route-target export ${t}`), ...x.imp.map(t => `${p}route-target import ${t}`)];
function vrfText(n, v) { const h = [...(v.desc ? [' description ' + v.desc] : []), ...(v.rd ? [' rd ' + v.rd] : [])]; return v.old ? ['ip vrf ' + n, ...h, ...rtLines(' ', v[4]), '!'] : ['vrf definition ' + n, ...h, ...rtLines(' ', v.c), ' !', ...[4, 6].flatMap(f => v[f].on ? [` address-family ipv${f}`, ...rtLines('  ', v[f]), ' exit-address-family', ' !'] : [])].slice(0, -1).concat('!'); }
function ospfText(p) { return [`router ospf ${p.pid}${p.vrf ? ' vrf ' + p.vrf : ''}`, ...(p.dom ? [' domain-id ' + p.dom] : []), ...(p.rid != null ? [' router-id ' + n2ip(p.rid)] : []), ...(p.lite ? [' capability vrf-lite'] : []), ...Object.entries(p.red).map(([k, x]) => ` redistribute ${k}${k === 'bgp' ? ' ' + x.as : ''}${x.sub ? ' subnets' : ''}`), ...(p.passDef ? [' passive-interface default', ...p.act.map(x => ' no passive-interface ' + longIf(x))] : p.pass.map(x => ' passive-interface ' + longIf(x))), ...p.nets.map(n => ` network ${n2ip(n.p)} ${n2ip(n.wc)} area ${n.area}`), ...(p.defO ? [' default-information originate' + (p.defO === 'always' ? ' always' : '')] : []), ...(p.sync ? [' mpls ldp sync'] : []), ...(p.auto != null ? [' mpls ldp autoconfig' + (p.auto === 'all' ? '' : ' area ' + p.auto)] : []), '!']; }
const ifRank = n => isLo(n) ? 0 : 2;
const osp3Text = p => [`router ospfv3 ${p.pid}`, ...(p.rid != null ? [' router-id ' + n2ip(p.rid)] : []), ' !', ' address-family ipv6 unicast', ...(p.passDef ? ['  passive-interface default', ...p.act.map(x => '  no passive-interface ' + longIf(x))] : p.pass.map(x => '  passive-interface ' + longIf(x))), ...Object.entries(p.red).map(([k, x]) => `  redistribute ${k}${k === 'bgp' ? ' ' + x.as : ''}`), ...(p.defO ? ['  default-information originate' + (p.defO === 'always' ? ' always' : '')] : []), ' exit-address-family', '!'];
const plText = (f, n, e) => `${f === 6 ? 'ipv6' : 'ip'} prefix-list ${n} seq ${e.seq} ${e.act} ${pk(e.p, e.m)}${e.ge != null ? ' ge ' + e.ge : ''}${e.le != null ? ' le ' + e.le : ''}`;
const rmSets = s => [...(s.lp != null ? ['local-preference ' + s.lp] : []), ...(s.med != null ? ['metric ' + s.med] : []), ...(s.w != null ? ['weight ' + s.w] : []), ...(s.prep ? ['as-path prepend ' + s.prep.join(' ')] : []), ...(s.soo ? ['extcommunity soo ' + s.soo] : [])];
const rmText = (n, e) => [`route-map ${n} ${e.act} ${e.seq}`, ...(e.mpl[4] ? [' match ip address prefix-list ' + e.mpl[4]] : []), ...(e.mpl[6] ? [' match ipv6 address prefix-list ' + e.mpl[6]] : []), ...rmSets(e.set).map(x => ' set ' + x), '!'];
const AFS = { 4: 'bgp-vpnv4', 6: 'bgp-vpnv6' };
function runText(r) {
  const o = ['!', 'version 17.9', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', '!', 'hostname ' + r.host, '!'], M = r.mpls;
  for (const [n, v] of Object.entries(r.vrf)) o.push(...vrfText(n, v)); if (r.v6) o.push('ipv6 unicast-routing', '!'); if (!M.ip) o.push('no mpls ip');
  for (const [v, m] of Object.entries(M.lm)) { const h = `mpls label mode ${v === '*' ? 'all-vrfs' : 'vrf ' + v} protocol`; if (m[4] === 'vrf' && m[6] === 'vrf') o.push(h + ' all-afs per-vrf'); else for (const f of [4, 6]) if (m[f] === 'vrf') o.push(`${h} ${AFS[f]} per-vrf`); }
  if (M.min !== 16 || M.max !== 1048575) o.push(`mpls label range ${M.min} ${M.max}`); if (M.ttl === 'none') o.push('no mpls ip propagate-ttl'); if (M.ttl === 'local') o.push('no mpls ip propagate-ttl forwarded'); if (M.xnull) o.push('mpls ldp explicit-null'); if (M.host) o.push('mpls ldp label', ' allocate global host-routes'); for (const [x, w] of Object.entries(M.pw)) o.push(`mpls ldp neighbor ${x} password ${w}`); o.push('!');
  for (const n of Object.keys(r.ifs).sort((a, b) => ifRank(a) - ifRank(b) || ifOrder(a, b))) o.push(...ifText(r, r.ifs[n]), '!');
  for (const p of Object.values(r.ospf3)) o.push(...osp3Text(p)); for (const p of Object.values(r.ospf)) o.push(...ospfText(p)); if (r.bgp) o.push(...bgpText(r));
  for (const s of r.routes) { const x = is6(s.p); o.push(`${x ? 'ipv6' : 'ip'} route ${s.vrf ? 'vrf ' + s.vrf + ' ' : ''}${x ? pk(s.p, s.m) : n2ip(s.p) + ' ' + n2ip(s.m)}${s.ifn ? ' ' + longIf(s.ifn) : ''}${s.nh != null ? ' ' + n2ip(s.nh) : ''}${s.ad !== 1 ? ' ' + s.ad : ''}${s.glob ? ' global' : ''}${s.name ? ' name ' + s.name : ''}`); } if (r.routes.length) o.push('!');
  for (const [n, a] of Object.entries(r.acl)) o.push('ip access-list extended ' + n, ...a.e.map(x => ` ${x.seq} ${aclText(x)}`), '!'); for (const f of [4, 6]) { const l = Object.entries(r.pl[f]); for (const [n, e] of l) o.push(...e.map(x => plText(f, n, x))); if (l.length) o.push('!'); } for (const [n, l] of Object.entries(r.rm)) for (const e of l) o.push(...rmText(n, e));
  if (M.rid) o.push(`mpls ldp router-id ${longIf(M.rid)}${M.force ? ' force' : ''}`, '!'); o.push('end'); return o.join('\n');
}
const saved = r => r.startup === runText(r);

// ================================================================ API des objectifs : c(L, api)
const labIn = (L, rn, k) => { const b = (L.c.lib[rn] || {})[k]; return b ? b.loc : null; };
const F2 = [4, 6];
const api = {
  ip2n, n2ip, pk, whatIf, R: (L, rn) => L.R[rn], ifc: (L, rn, ifn) => (L.R[rn] || { ifs: {} }).ifs[ifn] || null,
  full: (L, rn, ifn, f = 4) => (f === 6 ? L.c.adj6 : L.c.adj).some(a => a.a === rn && a.ai === ifn && a.st === 'FULL'), rib: (L, rn, v, pfx) => ribOf(L, rn, tkA(v, ip2n(pfx.split('/')[0]))).find(e => pk(e.p, e.m) === pfx) || null, table: (L, rn, v, f = 4) => ribOf(L, rn, tkey(v, f)),
  ldp: (L, a, b) => L.c.ldp.ses.some(s => s.a === a && s.b === b && s.ok), ldpRid: (L, rn) => L.c.ldp.rid[rn] == null ? null : n2ip(L.c.ldp.rid[rn]),
  bgp: (L, rn, ip, v = '') => { const x = n2ip(ip2n(ip)); return L.c.ses.find(s => s.a === rn && s.ip === x && vn(s.v) === v && s.st === 'Established') || null; },
  // Session entre deux routeurs, et familles négociées : est(L, 'PE1', 'RR1', 'vpn6')
  est: (L, a, b, w = 'uni') => L.c.ses.some(s => s.a === a && s.b === b && s.st === 'Established' && s[w]),
  best: (L, rn, v, pfx) => (((L.c.tab[rn] || {})[tkA(v, ip2n(pfx.split('/')[0]))] || {})[pfx] || {}).best || null, paths: (L, rn, v, pfx) => (((L.c.tab[rn] || {})[tkA(v, ip2n(pfx.split('/')[0]))] || {})[pfx] || { list: [] }).list, vpnIn: (L, rn, f) => (L.c.vpnIn[rn] || []).filter(q => !f || famOf(q.p) === f),
  out: (L, rn, pfx) => outOf(L, rn, ribOf(L, rn, '').find(e => pk(e.p, e.m) === pfx)), labIn,
  // LSP complet sur TOUS les chemins égaux ; labels en service ; entrées de la LIB
  lsp: (L, rn, pfx) => { const l = lspPaths(L, rn, pfx); return l.length > 0 && l.every(w => w.ok); }, lspN: (L, rn, pfx) => lspPaths(L, rn, pfx).filter(w => w.ok).length, lfibN: (L, rn) => Object.keys(L.c.lfib[rn] || {}).length, libN: (L, rn) => Object.keys(L.c.lib[rn] || {}).length,
  ping: (L, rn, v, dst, src) => ping(L, rn, v, ip2n(dst), src ? ip2n(src) : null) === '!', saved: (L, ...rs) => rs.every(r => saved(L.R[r])),
  host: (L, a, b, x = {}) => hostPing(L, a, b, x), both: (L, a, b, x = {}) => F2.every(f => hostPing(L, a, b, { ...x, f }) && hostPing(L, b, a, { ...x, f })),
  // Paquet de 1500 octets qu'aucun routeur n'a le droit de fragmenter, dans les deux familles
  big: (L, a, b, len = 1500) => F2.every(f => hostPing(L, a, b, { f, len, df: true }) && hostPing(L, b, a, { f, len, df: true })),
  path: (L, a, b, f = 4) => { const w = hostWalk(L, a, b, { f }); return w.ok ? w.hops.map(h => h.r) : []; }, walk: (L, rn, v, src, dst) => walk(L, rn, v, { src: ip2n(src), dst: ip2n(dst) }),
  rt: (L, rn, v, f = 4) => L.R[rn].vrf[v] ? rts(L.R[rn].vrf[v], f) : { imp: [], exp: [] }, noStatic: (L, ...rs) => rs.every(rn => L.R[rn].routes.length <= ((L.R[rn].init.match(/^ip(v6)? route /gm) || []).length)), intact: (L, ...rs) => rs.every(rn => runText(L.R[rn]) === L.R[rn].init),
  ran: (L, rn, re) => (L.R[rn] ? L.R[rn].ev : []).some(x => re.test(x)),
};
// Suit un LSP comme « traceroute mpls » : chaque saut doit avoir un label sortant, ou l'implicit null du dernier. Un résultat par chemin égal
function lspPaths(L, rn, pfx) {
  const E = ribOf(L, rn, '').filter(x => pk(x.p, x.m) === pfx && x.code !== 'L' && x.code !== 'B'), res = [];
  if (!E.length || E[0].via == null) return [{ ok: false, code: 'Q', hops: [], key: [], start: E.length ? { ip: L.R[rn].ifs[E[0].ifn].ip, out: null, mtu: 1500 } : null }];
  E.forEach((e0, k0) => {
    const I = L.R[rn].ifs[e0.ifn], o0 = outOf(L, rn, e0), start = { ip: I.ip, out: o0, mtu: mplsMtu(I), ifn: I.name, nh: e0.via }; if (o0 == null) { res.push({ ok: false, code: 'Q', hops: [], start, key: [k0] }); return; }
    const go = (cur, ifn, nh, out, hops, key) => {
      const end = (code, ok = false, h = hops) => res.push({ ok, code, hops: h, start, key }); if (hops.length > 18) return end('.'); const nx = peerIf(L, cur, ifn); if (!nx || !lineUp(L, nx.r, nx.i) || nx.i.ip !== nh) return end('.'); const c = nx.r.name;
      if (out === 'imp' || out === 'exp') return end('!', true, [...hops, { r: c, ip: nx.i.ip, code: '!' }]); const f = (L.c.lfib[c] || {})[out]; if (!f || f.k !== 'g' || !f.paths[0]) return end('N', false, [...hops, { r: c, ip: nx.i.ip, code: 'N' }]);
      f.paths.forEach((p, k) => { const h = [...hops, { r: c, ip: nx.i.ip, out: p.out, mtu: mplsMtu(nx.r.ifs[p.ifn]), code: p.out == null ? 'B' : 'L' }], ky = [...key, k]; if (p.out == null) res.push({ ok: false, code: 'B', hops: h, start, key: ky }); else go(c, p.ifn, p.nh, p.out, h, ky); });
    }; go(rn, e0.ifn, e0.via, o0, [], [k0]);
  }); return res;
}
// « ping mpls » et « traceroute mpls » ne testent qu'un chemin : celui que suit la destination 127.0.0.1
function lspWalk(L, rn, pfx) { let cur = rn, l = lspPaths(L, rn, pfx), d = 0; while (l.length > 1) { const ks = [...new Set(l.map(x => x.key[d]))]; if (ks.length > 1) { const k = ks[hash(cur + '>127.0.0.1') % ks.length]; l = l.filter(x => x.key[d] === k); } const h = l[0].hops[d]; if (h) cur = h.r; if (++d > 20) break; } return l[0]; }
Object.assign(NS, { is6, famOf, cmpA, isLL, lenOf, isHost, hostM, T6, vn, tf, tkey, tkA, mkVrf, rts, owns, a1, ipMtu, hostA, plHit, rmap, equal, vk, afc, uniOn, vpnVrf, perVrf, whatIf, hostWalk, lspPaths, osp3Text, plText, rmText, rmSets, mapNh, autoLL,
  ip2n, n2ip, bits, validMask, len2mask, netOf, pk, pad, lpad, hash, hms, normIf, longIf, isLo, ifOrder, ifRank, clone, FULL, mkIf, mkOspf, mkBgp, mkBvrf, mkNb, createLab, snapshot, restore, emit, lineUp, ifUp, peerIf, ifMtu, mplsMtu, hostsOn, hostOk, aclEnt, aclText, lpm, ribOf, nextHop, vrfs, walk, lspWalk, outOf, labFor, labIn, remotes, osIf, osPass, osCost, osType, osHello, osDead, osRid, domOf, ldpIf, ldpOn, bRid, nbOf, isRR, better, compute, badAuth, dbgDeny, ping, hostPing, srcFor, back, ifText, vrfText, ospfText, bgpText, runText, saved, api });
})(typeof window !== 'undefined' ? window : globalThis);

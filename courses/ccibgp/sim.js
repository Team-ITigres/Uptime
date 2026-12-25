/* Uptime — cours CCIE « BGP expert : politiques, multihoming et échelle » : modèle pur (sans DOM) d'un réseau de routeurs Cisco IOS XE 17.9.
   Repris du cours enapolicy, étendu à l'échelle et à l'expertise. Ce que le modèle calcule à chaque changement :
     1. les tables de base (connectées, statiques, OSPF aire 0), par famille d'adresses et par VRF ;
     2. les sessions, avec l'héritage des peer groups et des peer templates (session et policy) ;
     3. les échanges d'UPDATE jusqu'au point fixe : filtres, communities standard et étendues, ORF, annonces conditionnelles, agrégats ;
     4. l'élection, le partage de charge (parts égales ou proportionnelles au débit, dmzlink-bw), puis l'installation dans la table de routage ;
     5. les journaux et les « debug ».
   Une politique n'agit qu'après l'ouverture de la session ou un « clear … soft » : r.applied (entrée) et r.appliedOut (sortie) en gardent la copie.
   En sortie, IOS XE finit par agir seul : tick() applique le changement au bout d'une minute. La liste poussée par ORF est dans r.orf.
   Conventions : une adresse est une chaîne au format affiché par IOS, un préfixe est « réseau/longueur », une table se désigne par sa clé tk :
   « 4 », « 6 », « 4|VRF » ou « 6|VRF » ; dans un AS_PATH, un AS_SET est un tableau imbriqué. */
(function (G) {
'use strict';
const NS = G.CBGP = G.CBGP || {};

// ---------------------------------------------------------------- adresses et préfixes (IPv4 et IPv6, même interface)
const BIN = new Map(); // adresse canonique -> entier (cache)
const fam = a => String(a).includes(':') ? '6' : '4';
const WID = { 4: 32n, 6: 128n };
function parse4(s) { const p = s.split('.'); if (p.length !== 4) return null; let n = 0n; for (const x of p) { if (!/^\d{1,3}$/.test(x) || +x > 255) return null; n = n * 256n + BigInt(+x); } return n; }
function parse6(s) {
  let t = s; const m = /^(.*:)(\d+\.\d+\.\d+\.\d+)$/.exec(t); // forme « ::FFFF:192.0.2.1 »
  if (m) { const v = parse4(m[2]); if (v == null) return null; t = m[1] + (v >> 16n).toString(16) + ':' + (v & 0xFFFFn).toString(16); }
  const h = t.split('::'); if (h.length > 2 || /[^0-9a-f:]/i.test(t)) return null;
  const a = h[0] ? h[0].split(':') : [], b = h.length > 1 && h[1] ? h[1].split(':') : [], fill = 8 - a.length - b.length;
  if (h.length === 1 ? a.length !== 8 : fill < 1) return null;
  const all = [...a, ...Array(h.length === 1 ? 0 : fill).fill('0'), ...b]; let n = 0n;
  for (const x of all) { if (!/^[0-9a-f]{1,4}$/i.test(x)) return null; n = n * 65536n + BigInt(parseInt(x, 16)); }
  return n;
}
const fmt4 = n => [24n, 16n, 8n, 0n].map(k => String(n >> k & 255n)).join('.');
function fmt6(n) {
  if (n >> 32n === 0xFFFFn) return '::FFFF:' + fmt4(n & 0xFFFFFFFFn);
  const g = []; for (let i = 7n; i >= 0n; i--) g.push(Number(n >> (16n * i) & 0xFFFFn));
  let bs = -1, bl = 1; for (let i = 0; i < 8; i++) { let j = i; while (j < 8 && !g[j]) j++; if (j - i > bl) { bs = i; bl = j - i; } if (j > i) i = j; }
  const hx = l => l.map(x => x.toString(16).toUpperCase()).join(':');
  return bs < 0 ? hx(g) : hx(g.slice(0, bs)) + '::' + hx(g.slice(bs + bl));
}
const fmt = (n, f) => f === '4' ? fmt4(n) : fmt6(n);
// Forme canonique d'une adresse, ou null si elle est invalide
function addr(s) { if (typeof s !== 'string' || !s) return null; const f = fam(s), n = f === '4' ? parse4(s) : parse6(s); if (n == null) return null; const c = fmt(n, f); BIN.set(c, n); return c; }
const bin = a => { let n = BIN.get(a); if (n == null) { n = fam(a) === '4' ? parse4(a) : parse6(a); BIN.set(a, n); } return n; };
const maskN = (len, f) => { const w = WID[f]; return ((1n << BigInt(len)) - 1n) << (w - BigInt(len)); };
const netPfx = (a, len) => fmt(bin(a) & maskN(len, fam(a)), fam(a)) + '/' + len;
const pnet = p => p.slice(0, p.lastIndexOf('/')), plen = p => +p.slice(p.lastIndexOf('/') + 1);
const inPfx = (a, p) => fam(a) === fam(p) && (bin(a) & maskN(plen(p), fam(a))) === bin(pnet(p));
const covers = (p, q) => plen(p) <= plen(q) && inPfx(pnet(q), p); // p contient q (ou lui est égal)
function pfx(s) { const m = /^(.+)\/(\d+)$/.exec(String(s || '')); if (!m) return null; const a = addr(m[1]); if (!a || +m[2] > Number(WID[fam(a)])) return null; return netPfx(a, +m[2]); }
const mask2len = m => { const a = addr(m); if (!a || fam(a) !== '4') return null; const n = bin(a), inv = n ^ 0xFFFFFFFFn; if ((inv & (inv + 1n)) !== 0n) return null; let c = 0; for (let x = n; x; x >>= 1n) c += Number(x & 1n); return c; };
const len2mask = l => fmt4(maskN(l, '4')), wild = l => fmt4(maskN(l, '4') ^ 0xFFFFFFFFn);
const cmpA = (a, b) => fam(a) !== fam(b) ? (fam(a) < fam(b) ? -1 : 1) : bin(a) < bin(b) ? -1 : bin(a) > bin(b) ? 1 : 0;
const cmpP = (p, q) => cmpA(pnet(p), pnet(q)) || plen(p) - plen(q);
const tk = (f, vrf) => vrf ? f + '|' + vrf : f, tkF = k => k[0], tkV = k => k.slice(2) || null;

// ---------------------------------------------------------------- petits outils
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n), clone = o => JSON.parse(JSON.stringify(o)), two = n => String(n).padStart(2, '0');
const hms = s => { s = Math.max(0, s | 0); return [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(two).join(':'); };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const stamp = () => { const d = new Date(); return `*${MON[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}: `; };
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['loopback', 'Lo', 'Loopback'], ['null', 'Nu', 'Null']];
function normIf(t) { const m = /^([a-z]+)\s*(\d+(?:\/\d+)*(?:\.\d+)?)$/i.exec(String(t).trim()); if (!m) return null; const k = m[1].toLowerCase(), h = IFT.filter(x => x[0].startsWith(k) || x[1].toLowerCase() === k); return h.length === 1 ? h[0][1] + m[2] : null; }
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const isLo = n => n.startsWith('Lo'), phys = n => n.split('.')[0];

// ---------------------------------------------------------------- numéros d'AS
const AS_TRANS = 23456;
const isPriv = as => (as >= 64512 && as <= 65534) || (as >= 4200000000 && as <= 4294967294);
const parseAs = s => { const t = String(s || ''); let v = null; if (/^\d+$/.test(t)) v = +t; else { const m = /^(\d+)\.(\d+)$/.exec(t); if (m && +m[1] <= 65535 && +m[2] <= 65535) v = +m[1] * 65536 + +m[2]; } return v >= 1 && v <= 4294967295 ? v : null; };
// Un routeur limité à 16 bits (r.old) voit 23456 à la place de tout AS plus grand que 65535
const seen = (r, as) => r.old && as > 65535 ? AS_TRANS : as;
const asTxt = (r, as) => { const v = seen(r, as); return r.bgp && r.bgp.dot && v > 65535 ? Math.floor(v / 65536) + '.' + v % 65536 : String(v); };
// AS_PATH affiché : le segment de confédération est entre parenthèses et ne compte pas dans la longueur
const pathTxt = (r, p) => [...(p.cs.length ? ['(' + p.cs.map(x => asTxt(r, x)).join(' ') + ')'] : []), ...p.as.map(x => Array.isArray(x) ? '{' + x.map(y => asTxt(r, y)).join(',') + '}' : asTxt(r, x))].join(' ');
const flat = as => as.flat(), nAs = p => typeof p.as[0] === 'number' ? p.as[0] : 0; // AS_SET : un tableau imbriqué, compté pour un seul AS

// ---------------------------------------------------------------- communautés
const WK = { 'no-export': 0xFFFFFF01, 'no-advertise': 0xFFFFFF02, 'local-AS': 0xFFFFFF03, internet: 0 }, WKN = { 0xFFFFFF01: 'no-export', 0xFFFFFF02: 'no-advertise', 0xFFFFFF03: 'local-AS' };
function parseComm(s) { const w = Object.keys(WK).find(k => k.toLowerCase() === String(s).toLowerCase()); if (w) return WK[w]; const m = /^(\d{1,5}):(\d{1,5})$/.exec(s); if (m && +m[1] <= 65535 && +m[2] <= 65535) return +m[1] * 65536 + +m[2]; return /^\d{1,10}$/.test(s) && +s <= 4294967295 ? +s : null; }
const commTxt = (r, v) => WKN[v] || (r.newfmt ? `${Math.floor(v / 65536)}:${v % 65536}` : String(v));

// ---------------------------------------------------------------- objets de configuration
const mkIf = name => ({ name, vrf: null, ip: null, ip6: [], ll: null, v6en: false, shut: false, pd: false, desc: '', acg: null, tag: null, ospf: false, ospf6: false, cost: null, cost6: null, bw: null });
const mkAf = () => ({ nets: [], aggs: [], redist: {}, a: {}, mpE: 1, mpI: 1, sync: false, dmz: false });
const OWN = new WeakMap(); // processus BGP d'une famille d'adresses : c'est lui qui porte les templates
const own = b => { if (b) { b.ts ||= {}; b.tp ||= {}; OWN.set(b, b); for (const af of Object.values(b.af)) OWN.set(af, b); } return b; };
const mkBgp = asn => own({ asn, ts: {}, tp: {}, rid: null, noV4: false, det: false, acm: false, maw: false, crid: false, asIgn: false, relax: false, cfId: null, cfPeers: [], cluster: null, c2c: true, dot: false, ka: 60, hold: 180, minh: 0, deflp: 100, listen: [], limit: 100, nb: {}, pg: {}, af: { 4: mkAf() } });
const mkR = name => ({ name, host: name, old: false, ro: false, ifs: {}, vrf: {}, routes: [], ospf: null, ospf6: null, pl: {}, rm: {}, aspl: {}, cl: {}, ecl: {}, orf: {}, acl: {}, newfmt: false, bgp: null, log: [], out: [], dbg: {}, applied: null, appliedOut: null, startup: null, init: null });

// Portée d'un voisin : le processus BGP pour la table globale, la famille « ipv4|ipv6 vrf X » pour une VRF
const scope = (b, vrf, f) => vrf ? b.af[tk(f, vrf)] : b;
const scopes = b => [[null, null, b], ...Object.entries(b.af).filter(([k]) => tkV(k)).map(([k, a]) => [tkV(k), tkF(k), a])];
const merge = (g, n) => { const o = { ...(g || {}) }; for (const [k, v] of Object.entries(n || {})) if (v != null && v !== '') o[k] = v; return o; };
// Peer templates. Session : un seul parent direct, en chaîne. Policy : plusieurs parents numérotés, le plus grand numéro écrase les autres.
// Dans les deux cas, ce qui est écrit dans le template lui-même l'emporte sur ce qu'il hérite.
const sesT = (b, name, d = 0) => { const t = (b.ts || {})[name]; return t && d < 9 ? merge(t.inh ? sesT(b, t.inh, d + 1) : null, { ...t, inh: null }) : {}; };
const polT = (tp, name, d = 0) => { const t = (tp || {})[name]; if (!t || d > 8) return {}; let o = {}; for (const [, x] of Object.entries(t.inh || {}).sort((p, q) => +p[0] - +q[0])) o = merge(o, polT(tp, x, d + 1)); return merge(o, { ...t, inh: null }); };
// Réglages effectifs : le groupe ou le template d'abord, puis ce qui est écrit sur le voisin lui-même
const nbE = (sc, ip, dyn) => { const n = (sc.nb || {})[ip] || (dyn ? { pg: dyn } : null); return n ? { ...(n.pg ? merge((sc.pg || {})[n.pg], n) : n.ts ? merge(sesT(OWN.get(sc) || sc, n.ts), n) : n), pg: n.pg } : null; };
const afE = (af, sc, ip, dyn) => { const n = (sc.nb || {})[ip], g = n ? n.pg : dyn, a = (af.a || {})[ip]; return merge(g ? (af.a || {})[g] : a && a.tp ? polT((OWN.get(af) || {}).tp, a.tp) : null, a); };
// Familles activées pour un voisin : dans une VRF, celle où il est déclaré ; ailleurs, IPv4 d'office sauf « no bgp default ipv4-unicast »
function nbAfs(b, vrf, ip, dyn) {
  if (vrf) { const f = fam(ip), af = b.af[tk(f, vrf)]; return af && afE(af, af, ip, dyn).act !== false ? [f] : []; }
  return ['4', '6'].filter(f => { const af = b.af[f]; if (!af) return false; const x = afE(af, b, ip, dyn).act; return x != null ? x : f === '4' && !b.noV4; });
}

// ---------------------------------------------------------------- création, sauvegarde, restauration
const freshSt = () => ({ up: {}, t: {}, errs: {}, ver: 1, n: 0, arr: {}, ifs: {}, upd: {}, fsm: {}, rst: {}, pfx: {}, od: {} });
function createLab(spec) {
  const L = { spec, R: {}, st: freshSt(), quiet: true, mute: false, c: null };
  for (const [rn, rs] of Object.entries(spec.routers)) {
    const r = L.R[rn] = mkR(rn); r.old = !!rs.old; r.ro = !!rs.ro;
    for (const [ifn, v] of Object.entries(rs.ifs || {})) {
      const i = r.ifs[ifn] = mkIf(ifn), l6 = [].concat(v.ip6 || []);
      if (v.ip) i.ip = addr(v.ip.split('/')[0]) + '/' + v.ip.split('/')[1];
      i.ip6 = l6.map(x => addr(x.split('/')[0]) + '/' + x.split('/')[1]); i.v6en = l6.length > 0;
      if (v.ll) i.ll = addr(v.ll); if (v.desc) i.desc = v.desc; if (v.shut) i.shut = true; if (v.vrf) i.vrf = v.vrf; if (v.tag) i.tag = v.tag; if (v.bw) i.bw = v.bw;
    }
  }
  for (const r of Object.values(L.R)) r.v6 = Object.values(r.ifs).some(i => i.v6en);
  for (const [rn, rs] of Object.entries(spec.routers)) if (rs.cfg) { const S = NS.session(L, rn); S.mode = 'conf'; for (const line of rs.cfg.split('\n')) if (line.trim() && line.trim() !== '!') { const o = NS.exec(S, line.trim()).out; if (o && NS.strict) throw new Error(`${rn} : « ${line.trim()} » → ${o}`); } }
  for (const r of Object.values(L.R)) { r.applied = snap(r); r.appliedOut = snap(r); r.startup = r.init = runText(r); }
  compute(L);
  for (const [rn, rs] of Object.entries(spec.routers)) if (rs.late) { const S = NS.session(L, rn); S.mode = 'conf'; for (const line of rs.late.split('\n')) { const o = NS.exec(S, line.trim()).out; if (o && NS.strict) throw new Error(`${rn} : « ${line.trim()} » → ${o}`); } L.R[rn].startup = L.R[rn].init = runText(L.R[rn]); } // politique écrite après coup, jamais appliquée
  compute(L); L.quiet = false; compute(L); for (const r of Object.values(L.R)) r.out.length = 0; // 1er calcul muet : les sessions montées ont déjà quelques heures
  return L;
}
function snapshot(L) { return JSON.stringify({ v: 1, R: Object.fromEntries(Object.entries(L.R).map(([k, r]) => [k, { ...r, out: [] }])), st: L.st }); }
function restore(spec, s) {
  const o = typeof s === 'string' ? JSON.parse(s) : s; if (!o || o.v !== 1 || !o.R) throw new Error('instantané BGP incompatible');
  const L = { spec, R: o.R, st: Object.assign(freshSt(), o.st), quiet: false, mute: true, c: null };
  for (const r of Object.values(L.R)) { r.out = []; own(r.bgp); }
  compute(L); L.mute = false; for (const r of Object.values(L.R)) r.out.length = 0;
  return L;
}

// ---------------------------------------------------------------- liens, voisinage physique, tables de base
const lineUp = i => !!i && !i.shut && !i.pd;
const a4 = i => i.ip ? i.ip.split('/')[0] : null, a6 = i => i.ip6.map(x => x.split('/')[0]);
// Adresse de lien local, dérivée du routeur et de l'interface si elle n'est pas configurée
const llOf = (r, i) => i.ll || (i.v6en ? addr('FE80::' + (([...r.name].reduce((a, c) => (a * 33 + c.charCodeAt(0)) & 0xFFFF, 7)) || 1).toString(16) + ':' + ([...i.name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) & 0xFFFF, 3)).toString(16)) : null);
const hasAddr = (r, i, a) => lineUp(i) && (fam(a) === '4' ? a4(i) === a : a6(i).includes(a) || llOf(r, i) === a);
function linkState(L) { // un lien direct coupé d'un côté tombe de l'autre, sauf si un commutateur est au milieu (« sw »)
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) i.pd = false;
  const get = x => { const k = x.indexOf(':'), r = L.R[x.slice(0, k)]; return r && r.ifs[x.slice(k + 1)]; };
  for (const [x, y, opt] of L.spec.links || []) { const a = get(x), b = get(y); if (a && b && opt !== 'sw') { a.pd = b.shut; b.pd = a.shut; } }
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) if (i.name.includes('.')) { const m = r.ifs[phys(i.name)]; i.pd = !m || m.shut || m.pd; }
}
function seg(L, rn, ifn) { // interfaces d'en face, sur le même câble et dans le même VLAN 802.1Q
  const i = L.R[rn].ifs[ifn]; if (!i || !lineUp(i)) return []; const me = rn + ':' + phys(ifn), out = [];
  for (const [x, y] of L.spec.links || []) { const o = x === me ? y : y === me ? x : null; if (!o) continue; const k = o.indexOf(':'), r = L.R[o.slice(0, k)], base = o.slice(k + 1); if (!r) continue; for (const j of Object.values(r.ifs)) if (phys(j.name) === base && (j.tag || 0) === (i.tag || 0) && lineUp(j) && (j.name === base) === !j.tag) out.push({ r, i: j }); }
  return out;
}
const lpm = (rib, a, noDef) => { let b = null; for (const e of rib || []) if ((!noDef || plen(e.p)) && inPfx(a, e.p) && (!b || plen(e.p) > plen(b.p) || (plen(e.p) === plen(b.p) && e.ad < b.ad))) b = e; return b; };
function ospfOn(r, i, f) { if (i.vrf || !lineUp(i)) return false; if (f === '6') return !!r.ospf6 && i.ospf6 && i.v6en; if (!r.ospf || !i.ip) return false; return i.ospf || r.ospf.nets.some(n => ((bin(a4(i)) ^ bin(n.a)) & (bin(n.w) ^ 0xFFFFFFFFn)) === 0n); }
const ospfCost = (i, f) => (f === '6' ? i.cost6 : i.cost) ?? 1; // OSPFv3 a son propre coût
function ospfAdj(L, r, f) { // voisins OSPF FULL de ce routeur : [{ r, i, my }]
  const o = f === '4' ? r.ospf : r.ospf6, out = []; if (!o) return out;
  for (const my of Object.values(r.ifs)) if (!isLo(my.name) && ospfOn(r, my, f) && !(o.passive || []).includes(my.name)) for (const x of seg(L, r.name, my.name)) { const p = f === '4' ? x.r.ospf : x.r.ospf6; if (p && ospfOn(x.r, x.i, f) && !(p.passive || []).includes(x.i.name) && (f === '6' || inPfx(a4(x.i), netPfx(a4(my), +my.ip.split('/')[1])))) out.push({ r: x.r, i: x.i, my }); }
  return out;
}
function ospfRoutes(L, r, f) {
  const dist = { [r.name]: 0 }, hop = {}, done = new Set();
  for (;;) { const u = Object.keys(dist).filter(x => !done.has(x)).sort((x, y) => dist[x] - dist[y] || (x < y ? -1 : 1))[0]; if (!u) break; done.add(u);
    for (const v of ospfAdj(L, L.R[u], f)) { const d = dist[u] + ospfCost(v.my, f); if (dist[v.r.name] == null || d < dist[v.r.name]) { dist[v.r.name] = d; hop[v.r.name] = u === r.name ? { nh: f === '4' ? a4(v.i) : llOf(v.r, v.i), ifn: v.my.name } : hop[u]; } } }
  const o = {}; for (const [n, d] of Object.entries(dist)) if (n !== r.name) for (const i of Object.values(L.R[n].ifs)) if (ospfOn(L.R[n], i, f)) for (const x of f === '4' ? [i.ip] : i.ip6) { const [a, l] = x.split('/'), p = isLo(i.name) ? a + (f === '4' ? '/32' : '/128') : netPfx(a, +l), c = d + ospfCost(i, f); if (!o[p] || c < o[p].m) o[p] = { p, code: 'O', ad: 110, m: c, ...hop[n] }; }
  return Object.values(o);
}
function baseRibs(L, r) { // { tk: [routes] } sans BGP ; code C, L, S ou O
  const T = { 4: [], 6: [] }; for (const v of Object.keys(r.vrf)) { T['4|' + v] = []; T['6|' + v] = []; }
  for (const i of Object.values(r.ifs)) if (lineUp(i)) {
    const put = (f, x) => { const t = T[tk(f, i.vrf)], [a, l] = x.split('/'), host = f === '4' ? 32 : 128; if (!t) return; t.push({ p: netPfx(a, +l), code: 'C', ad: 0, m: 0, ifn: i.name }); if (+l !== host) t.push({ p: a + '/' + host, code: 'L', ad: 0, m: 0, ifn: i.name }); };
    if (i.ip) put('4', i.ip); i.ip6.forEach(x => put('6', x));
  }
  for (const s of r.routes) { const t = T[tk(fam(s.p), s.vrf)]; if (!t || t.some(e => e.p === s.p && e.ad <= 1)) continue; if (s.ifn === 'Nu0') t.push({ p: s.p, code: 'S', ad: 1, m: 0, ifn: 'Nu0', drop: true }); else { const c = lpm(t.filter(e => e.code === 'C'), s.nh); if (c) t.push({ p: s.p, code: 'S', ad: 1, m: 0, nh: s.nh, ifn: c.ifn }); } }
  for (const f of ['4', '6']) for (const o of ospfRoutes(L, r, f)) if (!T[f].some(e => e.p === o.p)) T[f].push(o);
  return T;
}

// ---------------------------------------------------------------- acheminement, paquet par paquet
function nextGw(ribs, rn, k, dst) { // prochain saut résolu jusqu'à une interface (récursion comprise)
  let a = dst; for (let d = 0; d < 5; d++) { const e = lpm(ribs[rn][k], a); if (!e || e.drop) return null; if (e.code === 'L') return { self: true }; if (e.code === 'C') return { gw: a, ifn: e.ifn, e }; if (e.ifn && e.nh) return { gw: e.nh, ifn: e.ifn, e }; a = e.nh; } return null;
}
const aclHit = (x, a) => ((bin(a) ^ bin(x.a)) & (bin(x.w) ^ 0xFFFFFFFFn)) === 0n, portHit = (x, v) => x == null || x === v;
function aclOk(r, i, p) { // liste d'accès IPv4 en entrée ; les compteurs suivent si p.count
  const l = i && i.acg && r.acl[i.acg]; if (!l || !l.e.length || fam(p.dst) === '6') return true;
  const x = l.e.find(e => (e.pr === 'ip' || e.pr === p.pr) && aclHit(e.s, p.src) && aclHit(e.d, p.dst) && portHit(e.sp, p.sp) && portHit(e.dp, p.dp)); if (x && p.count) x.hits = (x.hits || 0) + p.count; return !!x && x.act === 'permit';
}
// Suit un paquet depuis (routeur, VRF). Retour : { ok, r, vrf, hops: [{ r, ip }], why } ; ttl limite le nombre de sauts
function walk(L, ribs, rn, vrf, p, ttl = 30) {
  const hops = [], f = fam(p.dst); let cur = L.R[rn], v = vrf || null, inIf = null;
  for (let t = 0; ; t++) {
    if (inIf && !aclOk(cur, inIf, { pr: 'icmp', ...p })) return { ok: false, why: 'A', r: cur.name, hops };
    if (Object.values(cur.ifs).some(i => (i.vrf || null) === v && hasAddr(cur, i, p.dst))) return { ok: true, r: cur.name, vrf: v, hops };
    if (t >= ttl) return { ok: false, why: 'T', hops };
    if (!ribs[cur.name][tk(f, v)]) return { ok: false, why: 'U', hops };
    if (f === '6' && t && !cur.v6) return { ok: false, why: 'U', r: cur.name, hops };
    const g = nextGw(ribs, cur.name, tk(f, v), p.dst); if (!g) return { ok: false, why: 'U', r: cur.name, hops }; if (g.self) return { ok: false, why: '.', hops };
    const n = seg(L, cur.name, g.ifn).find(x => hasAddr(x.r, x.i, g.gw)); if (!n) return { ok: false, why: '.', hops };
    cur = n.r; inIf = n.i; v = n.i.vrf || null; hops.push({ r: cur.name, ip: f === '4' ? a4(n.i) : a6(n.i)[0] || g.gw });
  }
}
function srcFor(L, ribs, rn, vrf, dst) { const f = fam(dst), r = L.R[rn], own = Object.values(r.ifs).find(i => (i.vrf || null) === (vrf || null) && hasAddr(r, i, dst)); if (own) return dst; const g = ribs[rn][tk(f, vrf)] && nextGw(ribs, rn, tk(f, vrf), dst), i = g && r.ifs[g.ifn]; return i ? (f === '4' ? a4(i) : a6(i)[0]) || null : null; }
function ping(L, rn, dst, src, vrf, n = 0) { // '!' réussi, 'U' sans route, '.' perdu, 'A' filtré
  src = src || srcFor(L, L.c.rib, rn, vrf, dst); if (!src) return 'U'; const w = walk(L, L.c.rib, rn, vrf, { src, dst, count: n }); if (!w.ok) return w.why === 'A' ? 'A' : w.hops.length ? w.why === 'U' ? 'H' : '.' : w.why;
  return walk(L, L.c.rib, w.r, w.vrf, { src: dst, dst: src, count: n }).ok ? '!' : '.';
}

// ---------------------------------------------------------------- sessions, étape 1 : ouvrir TCP 179
function rid(r) { if (r.bgp && r.bgp.rid) return r.bgp.rid; let lo = null, any = null; for (const i of Object.values(r.ifs)) { const a = a4(i); if (!a || i.vrf || !lineUp(i)) continue; if (isLo(i.name)) { if (!lo || cmpA(a, lo) > 0) lo = a; } else if (!any || cmpA(a, any) > 0) any = a; } return lo || any; }
const clusterId = r => r.bgp.cluster || rid(r);
// Relation avec un voisin : 'i' interne, 'c' autre sous-AS de la confédération, 'e' externe
const kindOf = (b, ras) => ras === b.asn ? 'i' : b.cfId && b.cfPeers.includes(ras) ? 'c' : 'e';
const ownAs = b => b.cfId || b.asn; // AS vu de l'extérieur
const advAs = (b, n) => kindOf(b, n.ras) !== 'e' ? b.asn : n.las ? n.las.as : ownAs(b); // AS annoncé dans l'OPEN
const listenPg = (sc, a) => { const l = (sc.listen || []).filter(x => inPfx(a, x.p)).sort((x, y) => plen(y.p) - plen(x.p))[0]; return l ? l.pg : null; };
function srcOf(L, ribs, r, vrf, n, X) { const f = fam(X); if (n.us) { const i = r.ifs[n.us]; return i && lineUp(i) ? (f === '4' ? a4(i) : a6(i)[0]) || null : null; } return srcFor(L, ribs, r.name, vrf, X); }
// Tentative d'ouverture par A vers X. Retour : { ok, src, B, vB, nB, dyn } ou { st, why, tcp, ndc, log }
function tryOpen(L, ribs, C, A, vrf, X, n) {
  const f = fam(X), rib = ribs[A.name][tk(f, vrf)] || [];
  if (n.ras == null) return { st: 'Idle', why: 'aucun remote-as' };
  if (n.shut) return { st: 'Idle (Admin)', why: 'neighbor shutdown' };
  if (L.st.pfx[sk(A.name, vrf, X)]) return { st: 'Idle (PfxCt)', why: 'maximum-prefix dépassé' };
  if (!rid(A)) return { st: 'Idle', why: 'aucun router-id : ni « bgp router-id », ni adresse IPv4 à reprendre', norid: true };
  const rt = lpm(rib, X, true), ext = kindOf(A.bgp, n.ras) !== 'i';
  if (!rt || rt.drop) return { st: 'Idle', why: `pas de route précise vers ${X}` + (lpm(rib, X) ? ' (la route par défaut ne suffit pas pour ouvrir une session)' : ''), noroute: true };
  if (ext && rt.code !== 'C' && !(n.mh > 1) && !n.ttl && !n.dcc) return { st: 'Idle', why: `${X} n'est pas directement connecté et ebgp-multihop n'est pas configuré`, ndc: true };
  const src = srcOf(L, ribs, A, vrf, n, X); if (!src) return { st: 'Idle', why: 'aucune adresse source utilisable (update-source ?)', noroute: true };
  const ttl = n.ttl ? 255 : ext ? n.mh || 1 : 255, w = walk(L, ribs, A.name, vrf, { src, dst: X, pr: 'tcp', sp: 37000, dp: 179, count: L.quiet || L.mute ? 0 : 1 }, ttl);
  const T = (why, tcp, x) => ({ st: 'Active', why, tcp, src, ...x });
  if (!w.ok) return T(w.why === 'A' ? `une liste d'accès de ${w.r} bloque TCP 179` : w.why === 'T' ? `le TTL de ${ttl} expire avant ${X} (ebgp-multihop trop court)` : `${X} ne répond pas`, 'to');
  const B = L.R[w.r], vB = w.vrf; if (B === A) return { st: 'Idle', why: 'cette adresse est la mienne' };
  const sc = B.bgp && scope(B.bgp, vB, f), dyn = sc && !(sc.nb || {})[src] ? listenPg(sc, src) : null, nB = sc && nbE(sc, src, dyn);
  if (!nB || nB.ras == null || nB.shut || !nbAfs(B.bgp, vB, src, dyn).length || L.st.pfx[sk(B.name, vB, src)]) return T(`${B.name} n'a pas de voisin ${src} actif${vB ? ' dans la VRF ' + vB : ' dans sa table globale'} (connexion refusée)`, 'rst', { B, vB });
  const extB = kindOf(B.bgp, nB.ras) !== 'i', ttlB = nB.ttl ? 255 : extB ? nB.mh || 1 : 255, bk = walk(L, ribs, B.name, vB, { src: X, dst: src, pr: 'tcp', sp: 179, dp: 37000 }, ttlB);
  if (!bk.ok) return T(bk.why === 'A' ? `une liste d'accès de ${bk.r} bloque la réponse de TCP 179` : bk.why === 'T' ? `côté ${B.name}, le TTL de ${ttlB} expire en route` : `${B.name} n'a pas de route retour vers ${src}`, 'to');
  const bRt = lpm(ribs[B.name][tk(f, vB)], src); if (extB && (!bRt || bRt.code !== 'C') && !(nB.mh > 1) && !nB.ttl && !nB.dcc) return T(`côté ${B.name} : voisin externe non directement connecté, sans ebgp-multihop`, 'rst');
  if (n.ttl && 256 - Math.max(1, bk.hops.length) - (255 - ttlB) < 255 - n.ttl) return T('ttl-security : les paquets du voisin arrivent avec un TTL trop bas', 'to');
  if ((n.pwd || '') !== (nB.pwd || '')) return T('mot de passe MD5 différent', 'to', { log: n.pwd ? `%TCP-6-BADAUTH: ${nB.pwd ? 'Invalid' : 'No'} MD5 digest from ${X}(179) to ${src}(${11000 + Number(bin(src) & 0x3FFFn)}) tableid - 0` : null, md5: true });
  if (dyn) { const d = C.dyn[B.name] ||= {}, cur = Object.keys(d); if (!d[src]) { if (cur.length >= B.bgp.limit) return T(`${B.name} a atteint sa limite de voisins dynamiques (${B.bgp.limit})`, 'rst', { full: B.name }); } }
  return { ok: true, src, B, vB, nB, dyn, hops: w.hops.length };
}

// ---------------------------------------------------------------- sessions, étape 2 : comparer les OPEN
const hexAs = as => as > 65535 ? as.toString(16).toUpperCase().padStart(8, '0') : as.toString(16).toUpperCase().padStart(4, '0');
function negotiate(A, vA, X, nA, o) {
  const { B, vB, src, nB } = o, wide = !A.old && !B.old, as16 = as => wide || as <= 65535 ? as : AS_TRANS;
  const two = (b, n, want) => n.las && n.las.dual && want.includes(ownAs(b)) ? ownAs(b) : advAs(b, n), rB = two(B.bgp, nB, [nA.ras]), rA = two(A.bgp, nA, [nB.ras, ...(nB.alt || [])]); // dual-as : l'un ou l'autre numéro
  const bAs = as16(rB), aAs = as16(rA), okA = bAs === nA.ras, okB = aAs === nB.ras || (nB.alt || []).includes(aAs);
  const no = (code, txt, data, byA, why) => ({ st: 'Idle', why, code, logA: `%BGP-3-NOTIFICATION: ${byA ? 'sent to' : 'received from'} neighbor ${X} active ${code} (${txt}) ${data.length / 2} bytes ${data}`, logB: `%BGP-3-NOTIFICATION: ${byA ? 'received from' : 'sent to'} neighbor ${src} passive ${code} (${txt}) ${data.length / 2} bytes ${data}` });
  if (!okA) return no('2/2', 'peer in wrong AS', hexAs(bAs), true, `le voisin annonce l'AS ${bAs}, ${A.name} attend ${nA.ras}`);
  if (!okB) return no('2/2', 'peer in wrong AS', hexAs(aAs), false, `${B.name} attend l'AS ${nB.ras}, il reçoit ${aAs}`);
  if (!rid(B)) return { st: 'Active', tcp: 'rst', why: `${B.name} n'a pas de router-id` };
  if (rid(A) === rid(B)) return no('2/3', 'BGP identifier wrong', bin(rid(B)).toString(16).toUpperCase().padStart(8, '0'), true, `les deux routeurs ont le même router-id ${rid(A)}`);
  const hA = nA.hold ?? A.bgp.hold, hB = nB.hold ?? B.bgp.hold, mA = nA.minh ?? A.bgp.minh ?? 0, mB = nB.minh ?? B.bgp.minh ?? 0, hx = h => h.toString(16).toUpperCase().padStart(4, '0');
  if (mA && hB < mA) return no('2/6', 'unacceptable hold time', hx(hB), true, `le voisin propose un hold time de ${hB} s, ${A.name} exige au moins ${mA} s`);
  if (mB && hA < mB) return no('2/6', 'unacceptable hold time', hx(hA), false, `${B.name} exige un hold time d'au moins ${mB} s, il reçoit ${hA} s`);
  const fA = nbAfs(A.bgp, vA, X), fB = nbAfs(B.bgp, vB, src, o.dyn), afs = fA.filter(f => fB.includes(f));
  if (!afs.length) return no('2/8', 'no supported AFI/SAFI', '000000', true, 'aucune famille d\'adresses commune');
  const hold = Math.min(hA, hB), ka = n => hold ? Math.min(n, Math.floor(hold / 3)) : 0, mk = (r, n, my, B2, vB2, peer, mine, dyn, sent, recv) => ({ st: 'Established', B: B2.name, vB: vB2, peer, src: mine, kind: kindOf(r.bgp, n.ras), hold, ka: ka(n.ka ?? r.bgp.ka), afs, sent, recv, as4: wide, old: B2.old, dyn, hops: o.hops, real: !!n.las && my !== n.las.as });
  return { ok: true, a: mk(A, nA, rA, B, vB, src, src, null, fA, fB), b: mk(B, nB, rB, A, vA, X, X, o.dyn, fB, fA) };
}
const sk = (rn, vrf, ip) => `${rn}|${vrf || ''}|${ip}`;
function sessions(L, ribs, C) {
  const tries = [];
  for (const A of Object.values(L.R)) if (A.bgp) for (const [vrf, f, sc] of scopes(A.bgp)) for (const X of Object.keys(sc.nb || {}).sort(cmpA)) {
    if (f && fam(X) !== f) continue; const n = nbE(sc, X), k = sk(A.name, vrf, X), afs = nbAfs(A.bgp, vrf, X);
    if (!afs.length) { C.sess[k] = { st: 'Idle', naf: true, why: 'aucune famille d\'adresses activée', sent: [] }; continue; }
    const o = n.passive && !n.shut ? { st: 'Active', why: 'connection-mode passive : ce routeur attend l\'appel de l\'autre', passive: true } : tryOpen(L, ribs, C, A, vrf, X, n); C.sess[k] = { ...o, B: o.B && o.B.name, nB: undefined, sent: afs, kind: n.ras != null ? kindOf(A.bgp, n.ras) : null };
    if (o.ok) { tries.push({ A, vrf, X, n, o, k }); if (o.dyn) (C.dyn[o.B.name] ||= {})[o.src] = { pg: o.dyn }; }
  }
  for (const { A, vrf, X, n, o, k } of tries) {
    if (C.sess[k].st === 'Established') continue; const kB = sk(o.B.name, o.vB, o.src), z = negotiate(A, vrf, X, n, o);
    if (z.ok) { C.sess[k] = z.a; C.sess[kB] = z.b; continue; }
    C.sess[k] = { st: z.st, why: z.why, log: z.logA, code: z.code, tcp: z.tcp, sent: C.sess[k].sent, kind: C.sess[k].kind }; if (o.dyn) { delete (C.dyn[o.B.name] || {})[o.src]; if (z.logB) C.errs.push({ rn: o.B.name, msg: z.logB }); }
    else if (!C.sess[kB] || C.sess[kB].st !== 'Established') C.sess[kB] = { ...(C.sess[kB] || {}), st: z.st, why: C.sess[kB] && C.sess[kB].why || z.why, code: z.code, log: z.logB };
  }
}

// ---------------------------------------------------------------- politiques (listes et route-maps)
function plMatch(list, p) { for (const e of list.slice().sort((a, b) => a.seq - b.seq)) { if (!covers(e.p, p)) continue; const l = plen(p), lo = e.ge ?? plen(e.p), hi = e.le ?? (e.ge != null ? Number(WID[fam(p)]) : plen(e.p)); if (l >= lo && l <= hi) return e.act === 'permit'; } return false; }
const reOf = s => new RegExp(s.replace(/_/g, '(?:^|$|[ ,{}()])'));
const asplMatch = (list, txt) => { for (const e of list || []) if (reOf(e.re).test(txt)) return e.act === 'permit'; return false; };
const cmNew = v => WKN[v] || `${Math.floor(v / 65536)}:${v % 65536}`;
const clMatch = (list, cm, exact) => { for (const e of list || []) if (e.re != null ? reOf(e.re).test(cm.map(cmNew).join(' ')) : e.vals.every(v => cm.includes(v)) && (!exact || e.vals.length === cm.length)) return e.act === 'permit'; return false; };
// Une liste d'accès appliquée à une route : standard = l'adresse du réseau seule ; étendue = réseau en source, masque en destination
const aclRoute = (l, p) => { if (!l) return true; const x = l.e.find(e => aclHit(e.s, pnet(p)) && (l.std || aclHit(e.d, len2mask(plen(p))))); return !!x && x.act === 'permit'; };
const plOk = (ap, name, p) => !ap.pl[name] || plMatch(ap.pl[name], p); // une prefix-list qui n'existe pas laisse tout passer
function rmHit(r, ap, e, path) { // toutes les lignes match doivent correspondre (ET) ; sur une même ligne, une valeur suffit (OU)
  const f = fam(path.p);
  if (e.mpl && !(f === '4' && e.mpl.some(n => plOk(ap, n, path.p)))) return false;
  if (e.mpl6 && !(f === '6' && e.mpl6.some(n => plOk(ap, n, path.p)))) return false;
  if (e.macl && !(f === '4' && e.macl.some(n => aclRoute((ap.acl || {})[n], path.p)))) return false;
  if (e.mnh && !(fam(path.nh) === '4' && e.mnh.some(n => plOk(ap, n, path.nh + '/32')))) return false;
  if (e.mas && !e.mas.some(n => asplMatch(ap.aspl[n], pathTxt(r, path)))) return false;
  if (e.mcl && !e.mcl.some(n => clMatch(ap.cl[n], path.cm, e.mclx))) return false;
  if (e.mec && !e.mec.some(n => clMatch((ap.ecl || {})[n], path.ec || []))) return false;
  if (e.mmed != null && (path.med || 0) !== e.mmed) return false;
  if (e.mlp != null && path.lp !== e.mlp) return false;
  return true;
}
function rmSets(ap, s, path) {
  const q = { ...path, cm: path.cm.slice() }, f = fam(path.p);
  if (s.lp != null) { q.lp = s.lp; q.lpSet = true; } if (s.med != null) { q.med = s.med; q.medSet = true; } if (s.w != null) q.w = s.w; if (s.ori) q.o = s.ori;
  if (s.prep) q.prep = [...(q.prep || []), ...s.prep]; if (s.last && nAs(path)) q.prep = [...(q.prep || []), ...Array(s.last).fill(nAs(path))];
  if (s.cdel) q.cm = q.cm.filter(v => !clMatch(ap.cl[s.cdel], [v]));
  if (s.cm) q.cm = s.cm.none ? [] : [...new Set([...(s.cm.add ? q.cm : []), ...s.cm.vals])];
  if (s.ert) q.ec = [...(s.ert.add ? q.ec || [] : (q.ec || []).filter(v => !v.startsWith('RT:'))), ...s.ert.vals]; if (s.eso) q.ec = [...(q.ec || []).filter(v => !v.startsWith('SoO:')), s.eso]; if (q.ec) q.ec = [...new Set(q.ec)];
  if (f === '4' && s.nh) q.nhSet = s.nh; if (f === '6' && s.nh6) q.nhSet = s.nh6;
  return q;
}
// Première séquence qui correspond, puis arrêt, sauf « continue ». Les match se lisent toujours sur la route d'origine ; null = route refusée
function applyRM(r, ap, name, path, trace) {
  let q = null, target = 0;
  for (const [seq, e] of Object.entries(ap.rm[name] || {}).sort((x, y) => +x[0] - +y[0])) {
    if (+seq < target) { if (trace) trace.push([+seq, 'skip']); continue; }
    if (!rmHit(r, ap, e, path)) { if (trace) trace.push([+seq, 'no']); continue; }
    if (trace) trace.push([+seq, e.act]);
    if (e.act === 'deny') return null;
    q = rmSets(ap, e.set, q || path); if (e.cont == null) return q; target = +e.cont || 0;
  }
  return q;
}
// Politique en vigueur : figée à l'établissement de la session ou au dernier « clear … soft »
const snap = r => clone({ pl: r.pl, rm: r.rm, aspl: r.aspl, cl: r.cl, ecl: r.ecl, acl: r.acl, tp: r.bgp ? r.bgp.tp : {}, af: r.bgp ? Object.fromEntries(Object.entries(r.bgp.af).map(([k, a]) => [k, a.a])) : {} });
function policy(r, k, ip, dyn, dir) { const ap = (dir === 'Out' ? r.appliedOut : r.applied) || snap(r), sc = scope(r.bgp, tkV(k), tkF(k)), n = (sc.nb || {})[ip], g = n ? n.pg : dyn, a = ap.af[k] || {}, x = merge(g ? a[g] : a[ip] && a[ip].tp ? polT(ap.tp, a[ip].tp) : null, a[ip]); return { ap, rm: x['rm' + dir], pl: x['pl' + dir], fl: x['fl' + dir], dl: x['dl' + dir], wt: x.wt }; }
function filter(r, k, ip, dyn, dir, path) { // [chemin ou null, motif] ; ordre de la FAQ Cisco : in = route-map, filter-list, prefix-list ; out = filter-list, route-map, prefix-list
  const P = policy(r, k, ip, dyn, dir); let q = path; if (dir === 'In' && P.wt != null) q.w = P.wt;
  const FL = () => !P.fl || asplMatch(P.ap.aspl[P.fl], pathTxt(r, q)); if (dir === 'Out' && !FL()) return [null, 'filter-list'];
  if (P.rm) { q = applyRM(r, P.ap, P.rm, q); if (!q) return [null, 'route-map']; if (dir === 'In' && q.prep) q = { ...q, as: [...q.prep, ...q.as], prep: undefined }; }
  if (dir === 'In' && !FL()) return [null, 'filter-list'];
  if ((P.pl && !plOk(P.ap, P.pl, path.p)) || (P.dl && !aclRoute((P.ap.acl || {})[P.dl], path.p))) return [null, 'distribute/prefix-list'];
  return [q, ''];
}

// ---------------------------------------------------------------- meilleur chemin (ordre Cisco)
// MED absent : 0 par défaut (le meilleur), 4294967295 avec « bgp bestpath med missing-as-worst »
const medOf = (p, o) => p.med == null ? (o.maw && p.kind !== 'l' ? 4294967295 : 0) : p.med;
const ORI = { i: 0, e: 1, '?': 2 }, ext = p => p.kind === 'e';
function better(a, b, o = {}) { // [a gagne ?, critère décisif]
  if (a.w !== b.w) return [a.w > b.w, 'weight'];
  if (a.lp !== b.lp) return [a.lp > b.lp, 'lp'];
  if ((a.kind === 'l') !== (b.kind === 'l')) return [a.kind === 'l', 'local']; if (a.kind === 'l' && !a.agg !== !b.agg) return [!a.agg, 'local'];
  if (!o.asIgn && a.as.length !== b.as.length) return [a.as.length < b.as.length, 'aspath'];
  if (ORI[a.o] !== ORI[b.o]) return [ORI[a.o] < ORI[b.o], 'origin'];
  if ((o.acm || nAs(a) === nAs(b)) && medOf(a, o) !== medOf(b, o)) return [medOf(a, o) < medOf(b, o), 'med'];
  if (ext(a) !== ext(b)) return [ext(a), 'ebgp'];
  if (a.igp !== b.igp) return [a.igp < b.igp, 'igp'];
  if (ext(a) && ext(b) && !o.crid && a.prid !== b.prid && a.seq !== b.seq) return [a.seq < b.seq, 'age'];
  const ra = a.orig || a.prid, rb = b.orig || b.prid; if (ra !== rb) return [cmpA(ra, rb) < 0, 'rid'];
  if (a.cl.length !== b.cl.length) return [a.cl.length < b.cl.length, 'cluster'];
  return [cmpA(a.from, b.from) < 0, 'peer'];
}
// Comparaison deux à deux, du plus récent au plus ancien ; avec deterministic-med, d'abord un gagnant par AS voisin
function elect(list, o = {}) {
  const run = l => l.reduce((bp, p) => !bp || better(p, bp, o)[0] ? p : bp, null), l = list.slice().sort((a, b) => b.seq - a.seq); if (!o.det) return run(l);
  const g = new Map(); for (const p of l) { if (!g.has(nAs(p))) g.set(nAs(p), []); g.get(nAs(p)).push(p); } return run([...g.values()].map(run));
}
const gcd = (a, b) => b ? gcd(b, a % b) : a;
// Parts de trafic : égales, sauf si « bgp dmzlink-bw » est actif et si tous les chemins portent un débit
const parts = (mp, af) => { if (!af.dmz || !mp.length || mp.some(x => !x.bw)) return mp.map(() => 1); const g = mp.map(x => x.bw).reduce(gcd); return mp.map(x => x.bw / g); };
const ifBw = i => i.bw || (isLo(i.name) ? 8000000 : 1000000); // kbit/s
function multi(list, best, af, b = {}) { // chemins en partage de charge (maximum-paths, maximum-paths ibgp)
  if (!best || best.kind === 'l') return []; const max = ext(best) ? af.mpE : af.mpI; if (max < 2) return [];
  const o = list.filter(p => p !== best && ext(p) === ext(best) && p.nh !== best.nh && (b.relax ? p.as.length === best.as.length : p.as.join() === best.as.join()) && medOf(p, b) === medOf(best, b) && ['age', 'rid', 'cluster', 'peer'].includes(better(best, p, b)[1])); return o.length ? [best, ...o.slice(0, max - 1)] : [];
}

// ---------------------------------------------------------------- UPDATE : ce qui part, ce qui est accepté
const mapped = v4 => '::FFFF:' + v4, first32 = v6 => fmt4(bin(v6) >> 96n);
function nextHop(a, b, s, k, path, n) { // next-hop écrit dans l'UPDATE envoyé par a sur la session s, table k
  const f = tkF(k), own = fam(s.src) === f ? s.src : f === '6' ? mapped(s.src) : first32(s.src);
  if (path.nhSet) return path.nhSet; if (s.kind === 'e') return own; if (path.kind === 'l' || n.nhsAll) return own;
  return n.nhs && (path.kind !== 'i' || s.kind === 'c') ? own : path.nh;
}
// Condition d'une annonce conditionnelle : la table BGP contient-elle (exist) ou non (non-exist) une route reconnue par la condition ?
const camOn = (r, now, c) => Object.values(now || {}).some(p => applyRM(r, r, c.cond, p)) !== !!c.non;
// ORF : a accepte de filtrer pour b (receive), b lui envoie sa prefix-list d'entrée (send)
const orfOn = (xA, xB) => ['receive', 'both'].includes(xA.orf) && ['send', 'both'].includes(xB.orf);
function pushOrf(r, key) { const [, v, ip] = key.split('|'), b = r.bgp; for (const f of ['4', '6']) { const k = tk(f, v || null), af = b.af[k]; if (!af) continue; const x = afE(af, scope(b, v || null, f), ip, null); if (['send', 'both'].includes(x.orf) && x.plIn && r.pl[x.plIn]) r.orf[k + '|' + ip] = clone(r.pl[x.plIn]); else delete r.orf[k + '|' + ip]; } }
// Retour : { tx, rx, why } ; tx = null si a n'envoie pas, rx = null si b refuse (why donne le motif affiché par debug)
function update(L, a, kA, X, s, path) {
  const b = L.R[s.B], bA = a.bgp, afA = bA.af[kA], scA = scope(bA, tkV(kA), tkF(kA)), n = nbE(scA, X, s.dyn), x = afE(afA, scA, X, s.dyn), kB = tk(tkF(kA), s.vB), none = { tx: null };
  const las = s.real ? null : n.las;
  if (path.from === X || (path.supp && !(x.um && applyRM(a, a, x.um, path)))) return none;
  if (path.kind === 'i' && s.kind === 'i') { const from = afE(afA, scA, path.from, (L.c.dyn[a.name] || {})[path.from]?.pg); if (!from.rrc && !x.rrc) return none; if (from.rrc && x.rrc && !bA.c2c) return none; }
  if (path.cm.includes(WK['no-advertise']) || (s.kind === 'e' && path.cm.includes(WK['no-export'])) || (s.kind !== 'i' && path.cm.includes(WK['local-AS']))) return none;
  const [q] = filter(a, kA, X, s.dyn, 'Out', { ...path }); if (!q) return none;
  if (x.cam) { const l = x.cam.filter(c => applyRM(a, a, c.adv, path)); if (l.length && !l.some(c => camOn(a, L.c.now[a.name + '/' + kA], c))) return none; } // annonce conditionnelle
  let as = q.as, cs = q.cs; const refl = path.kind === 'i' && s.kind === 'i';
  if (s.kind === 'e') {
    if (x.rpa) { const all = flat(as).every(isPriv); if (x.rpa === 'std' ? all : true) as = x.rpa === 'replace' ? as.map(v => isPriv(v) ? ownAs(bA) : v) : as.filter(v => !isPriv(v)); }
    as = [...(las ? las.ra ? [las.as] : [las.as, ownAs(bA)] : [ownAs(bA)]), ...(q.prep || []), ...as]; cs = [];
  } else if (s.kind === 'c') cs = [bA.asn, ...cs];
  if (s.kind !== 'e' && q.prep) as = [...q.prep, ...as];
  const nh = nextHop(a, b, s, kA, q, x), i = Object.values(a.ifs).find(z => hasAddr(a, z, s.src));
  const tx = { p: q.p, nh, ll: s.kind === 'e' && fam(nh) === '6' && nh === s.src && i && !isLo(i.name) ? llOf(a, i) : null, as, cs, o: q.o, lp: s.kind === 'e' ? null : q.lp, med: s.kind === 'e' && path.kind !== 'l' && !q.medSet ? null : q.med, cm: x.sc && x.sc !== 'extended' ? q.cm : [], ec: x.sc && x.sc !== 'standard' ? q.ec || [] : [], bw: s.kind !== 'e' && x.sc && x.sc !== 'standard' ? q.bw || null : null, agr: path.agr || null, atom: !!path.atom, orig: refl ? path.orig || path.prid : null, cl: refl ? [clusterId(a), ...path.cl] : [] };
  tx.medSet = undefined; const bB = b.bgp, scB = scope(bB, s.vB, tkF(kA)), sB = L.c.sess[sk(b.name, s.vB, s.src)] || {}, dynB = sB.dyn, nB = nbE(scB, s.src, dynB) || {}, xB = afE(bB.af[kB], scB, s.src, dynB), kind = kindOf(bB, nB.ras);
  if (orfOn(x, xB)) { const l = b.orf[kB + '|' + s.src]; if (l && !plMatch(l, q.p)) return none; } // le voisin nous a confié son filtre
  const rx = { ...tx, cm: tx.cm.slice(), lp: kind === 'e' ? bB.deflp : tx.lp, lpSet: kind !== 'e', w: 0, kind, from: s.src, prid: rid(a) }, no = why => ({ tx, rx: null, raw: rx, why });
  if (tx.orig && tx.orig === rid(b)) return no('ORIGINATOR is us');
  if (tx.cl.includes(clusterId(b))) return no('reflected from the same cluster');
  if (Object.values(b.ifs).some(z => (z.vrf || null) === (s.vB || null) && hasAddr(b, z, nh))) return no('NEXTHOP is our own address');
  if (kind === 'e' && xB.dmz) { const z = Object.values(b.ifs).find(y => lineUp(y) && y.ip && (y.vrf || null) === (s.vB || null) && fam(s.src) === '4' && inPfx(s.src, netPfx(a4(y), +y.ip.split('/')[1]))); if (z) rx.bw = Math.round(ifBw(z) / 8); }
  if (kind === 'e' && nB.las && !sB.real && !nB.las.np) rx.as = [nB.las.as, ...rx.as];
  if (kind === 'e' ? flat(tx.as).filter(v => v === ownAs(bB) || v === bB.asn).length > (xB.aai || 0) : kind === 'c' && cs.includes(bB.asn)) return no('AS-PATH contains our own AS');
  const [r2, why] = filter(b, kB, s.src, dynB, 'In', { ...rx }); return r2 ? { tx, rx: r2.nhSet ? { ...r2, nh: r2.nhSet, ll: null, nhSet: undefined } : r2, raw: rx } : no(why);
}

// ---------------------------------------------------------------- calcul complet
function compute(L) { linkState(L); for (let i = 0; i < 6; i++) if (!once(L)) break; logs(L); }
function once(L) {
  const C = L.c = { sess: {}, dyn: {}, errs: [], best: {}, tbl: {}, rib: {}, adv: {}, rcv: {}, cnt: {}, upd: {} }, Rs = Object.values(L.R).filter(r => r.bgp), ribs = {};
  for (const r of Object.values(L.R)) ribs[r.name] = baseRibs(L, r);
  C.base = ribs; sessions(L, ribs, C);
  for (const r of Rs) if (Object.entries(C.sess).some(([k, s]) => k.startsWith(r.name + '|') && s.st === 'Established' && !L.st.up[k])) { r.applied = snap(r); r.appliedOut = snap(r); for (const [k, s] of Object.entries(C.sess)) if (k.startsWith(r.name + '|') && s.st === 'Established' && !L.st.up[k]) pushOrf(r, k); }
  const tabs = Rs.flatMap(r => Object.keys(r.bgp.af).filter(k => ribs[r.name][k]).map(k => [r, k])); let best = {}, tbl = {};
  for (let it = 0; it < 30; it++) {
    const cand = {}; C.now = best; C.adv = {}; C.rcv = {}; C.cnt = {}; C.upd = {}; const T = (rn, k) => cand[rn + '/' + k] ||= {}, add = (rn, k, p) => (T(rn, k)[p.p] ||= []).push(p);
    for (const [r, k] of tabs) { // origine locale : network (correspondance exacte), redistribution, agrégats
      const af = r.bgp.af[k], rb = ribs[r.name][k], loc = x => add(r.name, k, { nh: tkF(k) === '4' ? '0.0.0.0' : '::', ll: null, as: [], cs: [], cl: [], orig: null, lp: r.bgp.deflp, med: 0, w: 32768, kind: 'l', from: 'local', prid: rid(r) || '0.0.0.0', cm: [], ec: [], ...x });
      const put = (x, m) => { const y = m ? applyRM(r, { ...r, rm: { [m]: Object.fromEntries(Object.entries(r.rm[m] || {}).map(([n, q]) => [n, { ...q, cont: null }])) } }, m, { cm: [], ec: [], as: [], nh: '0.0.0.0', lp: r.bgp.deflp, ...x }) : x; if (y) { if (m) delete y.nh; loc(y); } }; // « continue » n'a pas d'effet dans la route-map d'une commande network
      for (const p of af.nets) { const e = rb.find(z => z.p === p && z.code !== 'L'); if (e) put({ p, o: 'i', med: e.m, ...(e.nh && !e.nh.startsWith('FE80') ? { lnh: e.nh } : {}) }, (af.nrm || {})[p]); }
      for (const src of Object.keys(af.redist)) for (const e of rb) if (e.code === { connected: 'C', static: 'S', ospf: 'O' }[src]) put({ p: e.p, o: '?', med: e.m }, af.redist[src].rm);
      for (const g of af.aggs) { // au moins un préfixe plus précis dans la table BGP ; advertise-map choisit ceux qui comptent
        const comp = Object.values(best[r.name + '/' + k] || {}).filter(z => z.p !== g.p && !z.agg && covers(g.p, z.p) && (!g.adm || applyRM(r, r, g.adm, z))); if (!comp.length) continue;
        let x = { p: g.p, o: 'i', med: null, agg: true, agr: [ownAs(r.bgp), rid(r)], atom: !g.as, as: [], cm: [], from: 'local', w: 32768, lp: r.bgp.deflp, nh: '0.0.0.0' };
        if (g.as) { let i = 0; while (comp.every(z => typeof z.as[i] === 'number' && z.as[i] === comp[0].as[i])) i++; const seq = comp[0].as.slice(0, i), set = [...new Set(comp.flatMap(z => flat(z.as.slice(i))))].filter(v => !seq.includes(v)).sort((u, v) => u - v); x.as = set.length ? [...seq, set] : seq; x.cm = [...new Set(comp.flatMap(z => z.cm))]; x.o = comp.map(z => z.o).sort((u, v) => ORI[v] - ORI[u])[0]; }
        if (g.am) { const e = Object.values(r.rm[g.am] || {})[0]; if (e) x = rmSets(r, e.set, x); }
        delete x.nh; loc(x);
      }
    }
    for (const [r, k] of tabs) for (const [key, s] of Object.entries(C.sess)) {
      if (s.st !== 'Established' || !key.startsWith(r.name + '|') || !s.afs.includes(tkF(k))) continue; const [, v, X] = key.split('|'); if (v !== (tkV(k) || '')) continue;
      const send = path => { const u = update(L, r, k, X, s, path); if (!u.tx) return; const kB = tk(tkF(k), s.vB), id = `${s.B}/${kB}/${s.src}`; (C.adv[`${r.name}/${k}/${X}`] ||= []).push({ ...path, ...u.tx, shown: path }); (C.rcv[id] ||= []).push(u.raw); (C.upd[id] ||= []).push({ ...u.raw, ok: !!u.rx, why: u.why }); if (u.rx) { C.cnt[id] = (C.cnt[id] || 0) + 1; add(s.B, kB, u.rx); } };
      for (const path of Object.values(best[r.name + '/' + k] || {})) send(path);
      const sc = scope(r.bgp, tkV(k), tkF(k)); if (afE(r.bgp.af[k], sc, X, s.dyn).defOrig) send({ p: tkF(k) === '4' ? '0.0.0.0/0' : '::/0', nh: '0.0.0.0', as: [], cs: [], cl: [], cm: [], ec: [], o: 'i', lp: 100, med: 0, w: 0, kind: 'l', from: 'default', prid: rid(r) });
    }
    const nb = {}, nt = {};
    for (const [r, k] of tabs) {
      const id = r.name + '/' + k, af = r.bgp.af[k], rb = ribs[r.name][k], B = nb[id] = {}, Tb = nt[id] = {};
      for (const [p, list] of Object.entries(T(r.name, k))) {
        const l = list.map(x => { const e = x.kind === 'l' ? null : lpm(rb, x.nh), q = { ...x, valid: x.kind === 'l' || (!!e && !e.drop), igp: e ? e.m : 0, seq: x.kind === 'l' ? 0 : L.st.arr[`${id}|${x.from}|${p}`] ?? 1e9 }; if (af.sync && x.kind === 'i') q.nosync = !rb.some(z => z.p === p); return q; });
        const ok = l.filter(x => x.valid && !x.nosync), bp = elect(ok, r.bgp), mp = multi(ok, bp, af, r.bgp), sh = parts(mp, af); Tb[p] = { list: l.sort((x, y) => y.seq - x.seq || cmpA(y.from === 'local' ? '0.0.0.0' : y.from, x.from === 'local' ? '0.0.0.0' : x.from)), best: bp, mp, sh };
        if (bp) B[p] = { ...bp, supp: !bp.agg && af.aggs.some(g => g.p !== p && covers(g.p, p) && T(r.name, k)[g.p]?.some(z => z.agg) && (g.sm ? !!applyRM(r, r, g.sm, bp) : g.so)), mp: mp.map(x => x.nh), sh };
      }
    }
    const same = JSON.stringify(nb) === JSON.stringify(best); best = nb; tbl = nt; if (same) break;
  }
  C.best = best; C.tbl = tbl; let cut = false;
  for (const [r, k] of tabs) for (const [key, s] of Object.entries(C.sess)) { // trop de préfixes acceptés : la session tombe et reste en Idle (PfxCt)
    const [rn, v, X] = key.split('|'); if (rn !== r.name || v !== (tkV(k) || '') || s.st !== 'Established' || !s.afs.includes(tkF(k))) continue; const mx = afE(r.bgp.af[k], scope(r.bgp, tkV(k), tkF(k)), X, s.dyn).mx, c = C.cnt[`${rn}/${k}/${X}`] || 0; if (!mx || c <= mx.n) continue;
    if (mx.warn) { C.errs.push({ rn, msg: `%BGP-4-MAXPFX: Number of prefixes received from ${X} (afi ${tkF(k) === '4' ? 0 : 1}) reaches ${c}, max ${mx.n}` }); continue; }
    const say = m => L.quiet ? L.R[rn].log.push(stamp() + m) : emit(L, rn, m); say(`%BGP-3-MAXPFXEXCEED: Number of prefixes received from ${X} (afi ${tkF(k) === '4' ? 0 : 1}): ${c} exceeds limit ${mx.n}`); say(`%BGP-3-NOTIFICATION: sent to neighbor ${X} 6/1 (Maximum Number of Prefixes Reached) 7 bytes 000101${mx.n.toString(16).toUpperCase().padStart(8, '0')}`); L.st.pfx[key] = c; cut = true;
  }
  if (cut) return true;
  const seenA = {}; let fresh = false; // ancienneté : un chemin disparu puis revenu redevient le plus récent
  for (const [id, T] of Object.entries(tbl)) for (const [p, e] of Object.entries(T)) for (const x of e.list) if (x.kind !== 'l') { const key = `${id}|${x.from}|${p}`; if (L.st.arr[key] == null) fresh = true; seenA[key] = L.st.arr[key] ?? L.st.n + 1; }
  L.st.arr = seenA; if (fresh) { L.st.n++; return true; }
  for (const r of Object.values(L.R)) { // la distance administrative tranche entre BGP et les autres sources
    C.rib[r.name] = {}; for (const [k, base] of Object.entries(ribs[r.name])) {
      const rb = base.slice(); for (const p of Object.values(best[r.name + '/' + k] || {})) { if (p.kind === 'l') { if (p.agg && !rb.some(e => e.p === p.p)) rb.push({ p: p.p, code: 'B', ad: 200, m: 0, drop: true, ifn: 'Nu0', path: p }); continue; } const ad = p.kind === 'e' ? 20 : 200, x = rb.findIndex(e => e.p === p.p); if (x >= 0 && rb[x].ad <= ad) { p.ribf = true; continue; } if (x >= 0) rb.splice(x, 1); const g = tkF(k) === '6' ? lpm(base, p.nh) : null; rb.push({ p: p.p, code: 'B', ad, m: p.med || 0, nh: p.ll && g ? p.ll : p.nh, ifn: p.ll && g ? g.ifn : null, path: p, nhs: p.mp.length > 1 ? p.mp : null, sh: p.sh }); }
      C.rib[r.name][k] = rb.sort((x, y) => cmpP(x.p, y.p));
    }
  }
  return false;
}

// ---------------------------------------------------------------- journaux et debug
function emit(L, rn, line) { const r = L.R[rn]; if (L.quiet || !r) return; const s = stamp() + line; r.log.push(s); if (r.log.length > 200) r.log.shift(); if (!L.mute) r.out.push(s); }
const nbName = (v, ip) => `neighbor ${ip}${v ? ' vpn vrf ' + v : ''}`;
function logs(L) {
  const C = L.c, st = L.st, cur = {}, ifs = {}, now = Date.now(); for (const [k, s] of Object.entries(C.sess)) if (s.st === 'Established') cur[k] = 1; else if (s.log) C.errs.push({ rn: k.split('|')[0], msg: s.log });
  for (const r of Object.values(L.R)) { for (const i of Object.values(r.ifs)) ifs[r.name + '|' + i.name] = i.shut ? 'a' : i.pd ? 'd' : 'u'; if (r.bgp && !rid(r)) C.errs.push({ rn: r.name, msg: '%BGP-4-NORTRID: BGP could not pick a router-id. Please configure manually.' }); }
  if (L.quiet) { Object.keys(cur).forEach((k, i) => { st.t[k] = now - 11843e3 - i * 97e3; }); st.up = cur; st.ifs = ifs; return; }
  for (const [k, v] of Object.entries(ifs)) { const o = st.ifs[k]; if (!o || o === v) continue; const [rn, ifn] = k.split('|'), n = longIf(ifn); if (!isLo(ifn) && !ifn.includes('.')) emit(L, rn, v === 'a' ? `%LINK-5-CHANGED: Interface ${n}, changed state to administratively down` : `%LINK-3-UPDOWN: Interface ${n}, changed state to ${v === 'u' ? 'up' : 'down'}`); if ((v === 'u') !== (o === 'u') && !ifn.includes('.')) emit(L, rn, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to ${v === 'u' ? 'up' : 'down'}`); }
  for (const k of Object.keys(cur)) if (!st.up[k]) { const [rn, v, ip] = k.split('|'); st.t[k] = now; emit(L, rn, `%BGP-5-ADJCHANGE: ${nbName(v, ip)} Up `); }
  for (const k of Object.keys(st.up)) if (!cur[k]) { const [rn, v, ip] = k.split('|'), r = L.R[rn], s = C.sess[k], sc = r.bgp && scope(r.bgp, v || null, fam(ip)), n = sc && nbE(sc, ip); delete st.t[k]; if (!r.bgp) continue; const why = !n ? 'Neighbor deleted' : n.shut ? 'Admin. shutdown' : st.pfx[k] ? 'BGP Notification sent' : s && s.log ? 'BGP Notification ' + (/sent to/.test(s.log) ? 'sent' : 'received') : s && s.noroute ? 'Route to peer lost' : 'Peer closed the session'; st.rst[k] = why; emit(L, rn, `%BGP-5-ADJCHANGE: ${nbName(v, ip)} Down ${why}`); }
  const ne = {}; for (const e of C.errs) { const k = e.rn + '|' + e.msg; if (ne[k]) continue; ne[k] = 1; if (!st.errs[k]) emit(L, e.rn, e.msg); } st.errs = ne;
  debugUpd(L); debugFsm(L);
  const h = [...JSON.stringify(Object.entries(C.best).map(([k, b]) => [k, Object.values(b).map(p => [p.p, p.from, p.nh, p.lp, p.med, p.w])]))].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7); if (h !== st.bh) { st.bh = h; st.ver++; }
  st.up = cur; st.ifs = ifs;
}
const AFN = { 4: 0, 6: 1 }, dbgN = k => tkV(k) ? 4 : AFN[tkF(k)], updSig = u => [u.p, u.nh, u.as, u.cs, u.o, u.med, u.lp, u.ok ? 'ok' : u.why].join('|');
// debug ip bgp updates | debug bgp ipv6 unicast updates | debug bgp vpnv4 unicast updates
function debugUpd(L, force) {
  const st = L.st, all = {};
  for (const [id, l] of Object.entries(L.c.upd)) {
    const [rn, k, ip] = id.split('/'), r = L.R[rn], on = r.dbg[tkV(k) ? 'updV' : 'upd' + tkF(k)], old = st.upd[id] || [], sig = all[id] = l.map(updSig), T = `BGP(${dbgN(k)}): ${ip}`, rd = tkV(k) && r.vrf[tkV(k)] && r.vrf[tkV(k)].rd ? r.vrf[tkV(k)].rd + ':' : '';
    if (!on || (force && force !== rn)) continue;
    l.forEach((u, i) => { if (!force && old.includes(sig[i])) return; const at = `origin ${u.o}${u.kind !== 'e' && u.lp != null ? ', localpref ' + u.lp : ''}${u.med != null ? ', metric ' + u.med : ''}${u.orig ? ', originator ' + u.orig + ', clusterlist ' + u.cl.join(' ') : ''}${u.as.length || u.cs.length ? ', merged path ' + pathTxt(r, u) + ', AS_PATH ' : ''}`;
      if (u.ok) { emit(L, rn, `${T} rcvd UPDATE w/ attr: nexthop ${u.nh}${u.ll ? ' (' + u.ll + ')' : ''}, ${at}`); emit(L, rn, `${T} rcvd ${rd}${u.p}`); } else emit(L, rn, `${T} rcv UPDATE about ${rd}${u.p} -- DENIED due to: ${u.why};`); });
    if (!force) { const now = new Set(l.map(u => u.p)); for (const x of old) if (!now.has(x.split('|')[0])) emit(L, rn, `${T} rcv UPDATE about ${rd}${x.split('|')[0]} -- withdrawn`); }
  }
  if (!force) st.upd = all;
}
// debug ip bgp : ouverture des sessions qui n'aboutissent pas
function fsmLines(ip, s) {
  if (s.st === 'Established' || s.naf || s.passive || /Admin/.test(s.st)) return [];
  if (s.norid) return [`BGP: ${ip} Active open failed - no router ID`];
  if (s.noroute || s.ndc) return [`BGP: ${ip} Active open failed - no route to peer, open active delayed 10240ms (35000ms max, 60% jitter)`];
  if (s.log && /NOTIFICATION/.test(s.log)) return [`BGP: ${ip} active went from Active to OpenSent`, `BGP: ${ip} active sending OPEN, version 4`, `BGP: ${ip} active went from OpenSent to Closing`, `BGP: ${ip} active went from Closing to Idle`];
  return [`BGP: ${ip} active went from Idle to Active`, `BGP: ${ip} open active, local address ${s.src || 'unknown'}`, `BGP: ${ip} open failed: ${s.tcp === 'rst' ? 'Connection refused by remote host' : 'Connection timed out; remote host not responding'}`, `BGP: ${ip} Active open failed - open timer running`];
}
function debugFsm(L, only) { for (const [k, s] of Object.entries(L.c.sess)) { const [rn, v, ip] = k.split('|'), r = L.R[rn], sig = s.st + (s.tcp || '') + (s.src || ''); if (r && (v ? r.dbg.fsmV : r.dbg.fsm) && (only ? only === rn : L.st.fsm[k] !== sig)) fsmLines(ip, s).forEach(x => emit(L, rn, x)); if (!only) L.st.fsm[k] = sig; } }

// ---------------------------------------------------------------- clear ip bgp
// keys : clés de session visées ; soft : politiques réappliquées sans couper. Retour : texte affiché par IOS
function clearBgp(L, rn, keys, soft, reason = 'User reset') {
  const r = L.R[rn], out = []; if (soft === 'orf') { for (const k of keys) pushOrf(r, k); soft = 'in'; }
  if (soft) {
    const mute = keys.filter(k => { const s = L.c.sess[k]; if (!s || !s.old) return false; const [, v, ip] = k.split('|'), sc = scope(r.bgp, v || null, fam(ip)); return soft !== 'out' && !s.afs.some(f => afE(r.bgp.af[tk(f, v || null)], sc, ip, s.dyn).sri); });
    for (const k of mute) out.push(`% BGP: Inbound soft reconfig for ${k.split('|')[2]} not possible as it\n      has neither refresh capability, nor inbound soft reconfig`);
    const old = r.applied, neu = snap(r); for (const k of mute) for (const [t, a] of Object.entries(neu.af)) { const ip = k.split('|')[2], o = (old.af[t] || {})[ip]; if (o) for (const d of ['rmIn', 'plIn', 'flIn', 'wt']) (a[ip] ||= {})[d] = o[d]; }
    if (soft !== 'out') r.applied = neu; if (soft !== 'in') r.appliedOut = snap(r); compute(L); if (soft !== 'out') debugUpd(L, rn); return out.join('\n');
  }
  for (const k of keys) { delete L.st.pfx[k]; const s = L.c.sess[k]; if (!s || s.st !== 'Established') continue; const kB = sk(s.B, s.vB, s.src); for (const [x, why] of [[k, reason], [kB, 'Peer closed the session']]) { const [n, v, ip] = x.split('|'); emit(L, n, `%BGP-5-ADJCHANGE: ${nbName(v, ip)} Down ${why}`); delete L.st.up[x]; L.st.rst[x] = why; for (const a of Object.keys(L.st.arr)) if (a.startsWith(n + '/') && a.split('|').slice(-2)[0] === ip) delete L.st.arr[a]; } }
  r.applied = snap(r); r.appliedOut = snap(r); compute(L); return '';
}

// Horloge : une politique de sortie modifiée s'applique d'elle-même après une minute environ, sans « clear »
function tick(L, dt) {
  let ch = false; for (const r of Object.values(L.R)) { if (!r.bgp) continue; if (JSON.stringify(snap(r)) === JSON.stringify(r.appliedOut)) { delete L.st.od[r.name]; continue; } L.st.od[r.name] = (L.st.od[r.name] || 0) + dt; if (L.st.od[r.name] >= 60000) { r.appliedOut = snap(r); delete L.st.od[r.name]; ch = true; } }
  if (ch) compute(L); return ch;
}

// ---------------------------------------------------------------- running-config
const aAddr = x => x.w === '255.255.255.255' ? 'any' : x.w === '0.0.0.0' ? 'host ' + x.a : x.a + ' ' + x.w;
const PORTN = { 80: 'www', 179: 'bgp', 53: 'domain', 23: 'telnet', 161: 'snmp', 514: 'syslog', 123: 'ntp' };
const aceTxt = e => `${e.act} ${e.pr} ${aAddr(e.s)}${e.sp != null ? ' eq ' + (PORTN[e.sp] || e.sp) : ''} ${aAddr(e.d)}${e.dp != null ? ' eq ' + (PORTN[e.dp] || e.dp) : ''}`;
const stdTxt = e => `${e.act} ${e.s.w === '255.255.255.255' ? 'any' : e.s.w === '0.0.0.0' ? e.s.a : e.s.a + ' ' + e.s.w}`;
function sesLines(r, x, n, gAs) { // réglages de session d'un voisin ou d'un groupe
  const o = [], as = v => asTxt(r, v), q = ` neighbor ${x} `;
  if (n.ts) { if (n.ras != null) o.push(q + 'remote-as ' + as(n.ras)); o.push(q + 'inherit peer-session ' + n.ts); } else if (n.pg) { if (n.ras != null && n.ras !== gAs) o.push(q + 'remote-as ' + as(n.ras)); o.push(q + 'peer-group ' + n.pg); } else if (n.ras != null) o.push(q + 'remote-as ' + as(n.ras) + (n.alt && n.alt.length ? ' alternate-as ' + n.alt.map(as).join(' ') : ''));
  if (n.las) o.push(q + 'local-as ' + as(n.las.as) + (n.las.np ? ' no-prepend' : '') + (n.las.ra ? ' replace-as' : '') + (n.las.dual ? ' dual-as' : ''));
  if (n.desc) o.push(q + 'description ' + n.desc); if (n.pwd) o.push(q + 'password ' + n.pwd); if (n.ttl) o.push(q + 'ttl-security hops ' + n.ttl); if (n.mh) o.push(q + 'ebgp-multihop ' + n.mh); if (n.dcc) o.push(q + 'disable-connected-check');
  if (n.us) o.push(q + 'update-source ' + longIf(n.us)); if (n.passive != null) o.push(q + 'transport connection-mode ' + (n.passive ? 'passive' : 'active')); if (n.fo) o.push(q + 'fall-over'); if (n.ka != null) o.push(q + `timers ${n.ka} ${n.hold}${n.minh ? ' ' + n.minh : ''}`); if (n.shut) o.push(q + 'shutdown');
  return o;
}
function afLines(x, a) { // politiques d'une famille d'adresses
  const o = [], q = ` neighbor ${x} `; if (a.tp) o.push(q + 'inherit peer-policy ' + a.tp); if (a.advi != null) o.push(q + 'advertisement-interval ' + a.advi); if (a.orf) o.push(q + 'capability orf prefix-list ' + a.orf); if (a.dmz) o.push(q + 'dmzlink-bw'); for (const c of a.cam || []) o.push(`${q}advertise-map ${c.adv} ${c.non ? 'non-exist-map' : 'exist-map'} ${c.cond}`); if (a.sc) o.push(q + 'send-community' + (a.sc === 'standard' ? '' : ' ' + a.sc)); if (a.rrc) o.push(q + 'route-reflector-client'); if (a.nhs || a.nhsAll) o.push(q + 'next-hop-self' + (a.nhsAll ? ' all' : '')); if (a.defOrig) o.push(q + 'default-originate');
  if (a.rpa) o.push(q + 'remove-private-as' + { std: '', all: ' all', replace: ' all replace-as' }[a.rpa]); if (a.aai) o.push(q + 'allowas-in' + (a.aai === 3 ? '' : ' ' + a.aai)); if (a.sri) o.push(q + 'soft-reconfiguration inbound'); if (a.mx) o.push(q + 'maximum-prefix ' + a.mx.n + (a.mx.thr !== 75 ? ' ' + a.mx.thr : '') + (a.mx.warn ? ' warning-only' : a.mx.rs ? ' restart ' + a.mx.rs : '')); if (a.um) o.push(q + 'unsuppress-map ' + a.um); if (a.wt != null) o.push(q + 'weight ' + a.wt);
  for (const [f, w, d] of [['plIn', 'prefix-list', 'in'], ['plOut', 'prefix-list', 'out'], ['rmIn', 'route-map', 'in'], ['rmOut', 'route-map', 'out'], ['flIn', 'filter-list', 'in'], ['flOut', 'filter-list', 'out'], ['dlIn', 'distribute-list', 'in'], ['dlOut', 'distribute-list', 'out']]) if (a[f]) o.push(`${q}${w} ${a[f]} ${d}`); return o;
}
const netTxt = p => fam(p) === '4' ? `${pnet(p)} mask ${len2mask(plen(p))}` : p;
const bgpBody = af => [...(af.dmz ? [' bgp dmzlink-bw'] : []), ...af.nets.map(p => ' network ' + netTxt(p) + ((af.nrm || {})[p] ? ' route-map ' + af.nrm[p] : '')), ...af.aggs.map(g => ' aggregate-address ' + (fam(g.p) === '4' ? `${pnet(g.p)} ${len2mask(plen(g.p))}` : g.p) + (g.as ? ' as-set' : '') + (g.so ? ' summary-only' : '') + (g.sm ? ' suppress-map ' + g.sm : '') + (g.adm ? ' advertise-map ' + g.adm : '') + (g.am ? ' attribute-map ' + g.am : '')), ...Object.entries(af.redist).map(([k, v]) => ' redistribute ' + k + (v.pid ? ' ' + v.pid : '') + (v.rm ? ' route-map ' + v.rm : '')), ...(af.sync ? [' synchronization'] : [])];
const bgpTail = af => [...(af.mpE > 1 ? [' maximum-paths ' + af.mpE] : []), ...(af.mpI > 1 ? [' maximum-paths ibgp ' + af.mpI] : [])];
function bgpText(r) {
  const b = r.bgp, o = ['router bgp ' + asTxt(r, b.asn)], split = b.noV4 || Object.keys(b.af).length > 1 || b.v4af;
  const tl = (t, f) => f.map(x => ' ' + x.replace(/^ neighbor T /, ' ')); // lignes d'un template : les mêmes que sur un voisin, sans « neighbor X »
  for (const [n, t] of Object.entries(b.tp || {})) o.push(' template peer-policy ' + n, ...tl(t, afLines('T', t)), ...Object.entries(t.inh || {}).sort((x, y) => +x[0] - +y[0]).map(([s, x]) => `  inherit peer-policy ${x} ${s}`), ' exit-peer-policy', ' !');
  for (const [n, t] of Object.entries(b.ts || {})) o.push(' template peer-session ' + n, ...tl(t, sesLines(r, 'T', { ...t, inh: null })), ...(t.inh ? ['  inherit peer-session ' + t.inh] : []), ' exit-peer-session', ' !');
  if (b.rid) o.push(' bgp router-id ' + b.rid); if (b.dot) o.push(' bgp asnotation dot'); if (b.cluster) o.push(' bgp cluster-id ' + b.cluster); o.push(' bgp log-neighbor-changes');
  if (b.acm) o.push(' bgp always-compare-med'); if (b.det) o.push(' bgp deterministic-med'); if (b.asIgn) o.push(' bgp bestpath as-path ignore'); if (b.relax) o.push(' bgp bestpath as-path multipath-relax'); if (b.crid) o.push(' bgp bestpath compare-routerid'); if (b.maw) o.push(' bgp bestpath med missing-as-worst');
  if (!b.c2c) o.push(' no bgp client-to-client reflection'); if (b.cfId) o.push(' bgp confederation identifier ' + asTxt(r, b.cfId)); if (b.cfPeers.length) o.push(' bgp confederation peers ' + b.cfPeers.map(x => asTxt(r, x)).join(' ')); if (b.noV4) o.push(' no bgp default ipv4-unicast');
  for (const l of b.listen) o.push(` bgp listen range ${l.p} peer-group ${l.pg}`); if (b.limit !== 100) o.push(' bgp listen limit ' + b.limit); if (b.deflp !== 100) o.push(' bgp default local-preference ' + b.deflp); if (b.ka !== 60 || b.hold !== 180 || b.minh) o.push(` timers bgp ${b.ka} ${b.hold}${b.minh ? ' ' + b.minh : ''}`);
  const ids = sc => [...Object.keys(sc.pg || {}), ...Object.keys(sc.nb || {}).sort(cmpA)], v4 = b.af[4], ses = sc => ids(sc).flatMap(x => { const g = (sc.pg || {})[x], n = g || sc.nb[x]; return [...(g ? [` neighbor ${x} peer-group`] : []), ...sesLines(r, x, n, n.pg && (sc.pg[n.pg] || {}).ras)]; });
  if (split) o.push(...ses(b)); else { o.push(...bgpBody(v4)); for (const x of ids(b)) { const g = b.pg[x], n = g || b.nb[x]; if (g) o.push(` neighbor ${x} peer-group`); o.push(...sesLines(r, x, n, n.pg && (b.pg[n.pg] || {}).ras), ...((v4.a[x] || {}).act === false ? [` no neighbor ${x} activate`] : []), ...afLines(x, v4.a[x] || {})); } o.push(...bgpTail(v4)); }
  if (split) for (const [k, af] of Object.entries(b.af).sort((x, y) => (tkV(x[0]) || '').localeCompare(tkV(y[0]) || '') || (x[0] < y[0] ? -1 : 1))) {
    const v = tkV(k), f = tkF(k), sc = v ? af : b; o.push(' !', ` address-family ipv${f}${v ? ' vrf ' + v : ''}`, ...bgpBody(af).map(x => ' ' + x)); if (v) o.push(...ses(af).map(x => ' ' + x));
    for (const x of ids(sc)) { const a = af.a[x] || {}, on = v ? !(sc.pg || {})[x] && a.act !== false : (sc.pg || {})[x] ? a.act === true : a.act ?? (f === '4' && !b.noV4); if (on) o.push(`  neighbor ${x} activate`); else if (f === '4' && !v && !b.noV4 && a.act === false) o.push(`  no neighbor ${x} activate`); o.push(...afLines(x, a).map(z => ' ' + z)); }
    o.push(...bgpTail(af).map(x => ' ' + x), ' exit-address-family');
  }
  return o;
}
function runText(r) {
  const o = ['!', `version ${r.old ? '12.2' : '17.9'}`, 'service timestamps debug datetime msec', 'service timestamps log datetime msec', '!', 'hostname ' + r.host, '!'];
  for (const [n, v] of Object.entries(r.vrf)) { o.push('vrf definition ' + n); if (v.rd) o.push(' rd ' + v.rd); for (const x of v.rt || []) o.push(' route-target ' + x); for (const f of ['4', '6']) if (v['v' + f]) o.push(' !', ` address-family ipv${f}`, ' exit-address-family'); o.push('!'); }
  if (r.v6) o.push('ipv6 unicast-routing', '!');
  for (const i of Object.values(r.ifs)) o.push('interface ' + longIf(i.name), ...(i.desc ? [' description ' + i.desc] : []), ...(i.tag ? [' encapsulation dot1Q ' + i.tag] : []), ...(i.bw ? [' bandwidth ' + i.bw] : []), ...(i.vrf ? [' vrf forwarding ' + i.vrf] : []), i.ip ? ` ip address ${a4(i)} ${len2mask(+i.ip.split('/')[1])}` : ' no ip address', ...(i.acg ? [` ip access-group ${i.acg} in`] : []), ...(i.ospf ? [` ip ospf ${r.ospf ? r.ospf.pid : 1} area 0`] : []), ...(i.cost ? [' ip ospf cost ' + i.cost] : []), ...(i.shut ? [' shutdown'] : []), ...(i.ll ? [` ipv6 address ${i.ll} link-local`] : []), ...i.ip6.map(x => ' ipv6 address ' + x), ...(i.v6en && !i.ip6.length ? [' ipv6 enable'] : []), ...(i.cost6 ? [' ospfv3 cost ' + i.cost6] : []), ...(i.ospf6 ? [' ospfv3 1 ipv6 area 0'] : []), '!');
  if (r.ospf6) o.push('router ospfv3 1', ...(r.ospf6.rid ? [' router-id ' + r.ospf6.rid] : []), ' !', ' address-family ipv6 unicast', ' exit-address-family', '!');
  if (r.ospf) o.push('router ospf ' + r.ospf.pid, ...(r.ospf.rid ? [' router-id ' + r.ospf.rid] : []), ...r.ospf.passive.map(x => ' passive-interface ' + longIf(x)), ...r.ospf.nets.map(n => ` network ${n.a} ${n.w} area 0`), '!');
  if (r.bgp) o.push(...bgpText(r), '!'); if (r.newfmt) o.push('ip bgp-community new-format');
  for (const s of r.routes) o.push(fam(s.p) === '4' ? `ip route ${s.vrf ? 'vrf ' + s.vrf + ' ' : ''}${pnet(s.p)} ${len2mask(plen(s.p))} ${s.ifn ? longIf(s.ifn) : s.nh}` : `ipv6 route ${s.vrf ? 'vrf ' + s.vrf + ' ' : ''}${s.p} ${s.ifn ? longIf(s.ifn) : s.nh}`);
  for (const [n, l] of Object.entries(r.acl)) o.push(`ip access-list ${l.std ? 'standard' : 'extended'} ${n}`, ...l.e.map(e => ` ${e.seq} ${l.std ? stdTxt(e) : aceTxt(e)}`));
  for (const [n, l] of Object.entries(r.aspl)) for (const e of l) o.push(`ip as-path access-list ${n} ${e.act} ${e.re}`);
  for (const [n, l] of Object.entries(r.cl)) for (const e of l) o.push(`ip community-list ${/^\d+$/.test(n) ? n : (e.re != null ? 'expanded ' : 'standard ') + n} ${e.act} ${e.re ?? e.vals.map(v => commTxt(r, v)).join(' ')}`);
  for (const [n, l] of Object.entries(r.ecl || {})) for (const e of l) o.push(`ip extcommunity-list ${/^\d+$/.test(n) ? n : 'standard ' + n} ${e.act} ${ecCfg(e.vals)}`);
  for (const [n, l] of Object.entries(r.pl)) for (const e of l) o.push(`${fam(e.p) === '4' ? 'ip' : 'ipv6'} prefix-list ${n} seq ${e.seq} ${e.act} ${e.p}${e.ge != null ? ' ge ' + e.ge : ''}${e.le != null ? ' le ' + e.le : ''}`);
  for (const [n, m] of Object.entries(r.rm)) for (const [s, e] of Object.entries(m).sort((x, y) => +x[0] - +y[0])) o.push('!', `route-map ${n} ${e.act} ${s}`, ...(e.desc ? [' description ' + e.desc] : []), ...rmLines(r, e).m.map(x => ' match ' + x), ...(e.cont != null ? [' continue' + (e.cont ? ' ' + e.cont : '')] : []), ...rmLines(r, e).s.map(x => ' set ' + x));
  return [...o, '!', 'end'].join('\n');
}
const ecCfg = l => l.map(v => v.replace(/^RT:/, 'rt ').replace(/^SoO:/, 'soo ')).join(' ');
const ORN = { i: 'igp', '?': 'incomplete' };
const rmLines = (r, e) => ({
  m: [...(e.macl ? ['ip address ' + e.macl.join(' ')] : []), ...(e.mpl ? ['ip address prefix-list ' + e.mpl.join(' ')] : []), ...(e.mpl6 ? ['ipv6 address prefix-list ' + e.mpl6.join(' ')] : []), ...(e.mnh ? ['ip next-hop prefix-list ' + e.mnh.join(' ')] : []), ...(e.mas ? ['as-path ' + e.mas.join(' ')] : []), ...(e.mcl ? ['community ' + e.mcl.join(' ') + (e.mclx ? ' exact-match' : '')] : []), ...(e.mec ? ['extcommunity ' + e.mec.join(' ')] : []), ...(e.mmed != null ? ['metric ' + e.mmed] : []), ...(e.mlp != null ? ['local-preference ' + e.mlp] : [])],
  s: [...(e.set.med != null ? ['metric ' + e.set.med] : []), ...(e.set.w != null ? ['weight ' + e.set.w] : []), ...(e.set.lp != null ? ['local-preference ' + e.set.lp] : []), ...(e.set.ori ? ['origin ' + ORN[e.set.ori]] : []), ...(e.set.nh ? ['ip next-hop ' + e.set.nh] : []), ...(e.set.nh6 ? ['ipv6 next-hop ' + e.set.nh6] : []), ...(e.set.prep ? ['as-path prepend ' + e.set.prep.map(x => asTxt(r, x)).join(' ')] : []), ...(e.set.last ? ['as-path prepend last-as ' + e.set.last] : []), ...(e.set.cdel ? ['comm-list ' + e.set.cdel + ' delete'] : []), ...(e.set.cm ? ['community ' + (e.set.cm.none ? 'none' : e.set.cm.vals.map(v => commTxt(r, v)).join(' ') + (e.set.cm.add ? ' additive' : ''))] : []), ...(e.set.ert ? ['extcommunity ' + e.set.ert.vals.map(v => v.replace('RT:', 'rt ')).join(' ') + (e.set.ert.add ? ' additive' : '')] : []), ...(e.set.eso ? ['extcommunity soo ' + e.set.eso.slice(4)] : [])],
});

// ---------------------------------------------------------------- lecture de l'état, pour les objectifs c(L, api)
const T = (o, L, rn, p, vrf) => (L.c[o][rn + '/' + tk(fam(p), vrf)] || {})[p] || null;
const api = {
  R: (L, rn) => L.R[rn], run: (L, rn) => runText(L.R[rn]),
  sess: (L, rn, ip, vrf) => L.c.sess[sk(rn, vrf, ip)] || null,
  // session Established entre deux routeurs, en portant la famille f si elle est donnée
  est: (L, a, b, f, vrf) => Object.entries(L.c.sess).some(([k, s]) => k.startsWith(`${a}|${vrf || ''}|`) && s.st === 'Established' && s.B === b && (!f || s.afs.includes(f))),
  best: (L, rn, p, vrf) => T('best', L, rn, p, vrf), paths: (L, rn, p, vrf) => (T('tbl', L, rn, p, vrf) || { list: [] }).list,
  rib: (L, rn, p, vrf) => ((L.c.rib[rn] || {})[tk(fam(p), vrf)] || []).find(e => e.p === p) || null,
  ping: (L, rn, dst, src, vrf) => ping(L, rn, addr(dst), src ? addr(src) : null, vrf) === '!',
  path: (L, rn, dst, src, vrf) => { dst = addr(dst); src = src ? addr(src) : null; const w = walk(L, L.c.rib, rn, vrf, { src: src || srcFor(L, L.c.rib, rn, vrf, dst), dst }); return w.ok ? w.hops.map(h => h.r) : []; },
  af: (L, rn, ip, f = '4', vrf) => { const b = L.R[rn].bgp; if (!b || !b.af[tk(f, vrf)]) return {}; return afE(b.af[tk(f, vrf)], scope(b, vrf, f), ip, (L.c.dyn[rn] || {})[ip]?.pg); },
  nb: (L, rn, ip, vrf) => { const b = L.R[rn].bgp, sc = b && scope(b, vrf, fam(ip)); return sc ? nbE(sc, ip, (L.c.dyn[rn] || {})[ip]?.pg) : null; },
  dyn: (L, rn) => Object.keys(L.c.dyn[rn] || {}), adv: (L, rn, ip, f = '4', vrf) => L.c.adv[`${rn}/${tk(f, vrf)}/${ip}`] || [],
  saved: (L, ...rs) => rs.every(rn => { const r = L.R[rn], t = runText(r); return r.startup === t && t !== r.init; }),
  noStatic: (L, ...rs) => rs.every(rn => { const n = r => r.routes.length; const init = (L.R[rn].init.match(/^ip(v6)? route /gm) || []).length; return n(L.R[rn]) <= init; }), // pas de route statique ajoutée
  // partage de charge : { « next-hop » : part }
  shares: (L, rn, p, vrf) => { const e = T('best', L, rn, p, vrf); return e && e.mp.length > 1 ? Object.fromEntries(e.mp.map((nh, i) => [nh, e.sh[i]])) : e ? { [e.nh]: 1 } : {}; },
  // routes reçues d'un voisin puis jetées par la politique d'entrée : du travail inutile
  denied: (L, rn, ip, f = '4', vrf) => (L.c.upd[`${rn}/${tk(f, vrf)}/${ip}`] || []).filter(u => !u.ok && /route-map|list/.test(u.why)).length,
  // l'ORF est-il négocié et la liste confiée à l'autre à jour ?
  orf: (L, rn, ip, f = '4') => { const r = L.R[rn], s = L.c.sess[sk(rn, null, ip)], x = api.af(L, rn, ip, f), b = s && s.st === 'Established' && L.R[s.B]; return !!b && orfOn(api.af(L, s.B, s.src, f), x) && !!r.orf[f + '|' + ip] && JSON.stringify(r.orf[f + '|' + ip]) === JSON.stringify(r.pl[x.plIn]); },
  // annonce conditionnelle vers un voisin : 'Advertise', 'Withdraw' ou null
  cond: (L, rn, ip, f = '4') => { const c = (api.af(L, rn, ip, f).cam || [])[0]; return c ? camOn(L.R[rn], L.c.best[rn + '/' + f], c) ? 'Advertise' : 'Withdraw' : null; },
  nSess: (L, ...rs) => Object.entries(L.c.sess).filter(([k, s]) => s.st === 'Established' && (!rs.length || rs.includes(k.split('|')[0]))).length,
  // et si… : applique f à une copie du réseau, sans toucher à celui de l'apprenant
  whatIf: (L, f) => { const M = restore(L.spec, snapshot(L)); M.mute = true; f(M); compute(M); return M; },
};

Object.assign(NS, { own, sesT, polT, camOn, orfOn, ifBw, tick, ecCfg, sesLines, stdTxt, aclRoute, applyRM, rmHit, reOf, flat, nAs, medOf, afLines, fam, addr, bin, pfx, pnet, plen, netPfx, inPfx, covers, mask2len, len2mask, wild, cmpA, cmpP, tk, tkF, tkV, pad, lpad, hms, stamp, clone, MON, normIf, longIf, isLo, phys, AS_TRANS, isPriv, parseAs, seen, asTxt, pathTxt, parseComm, commTxt, mkIf, mkAf, mkBgp, mkR, scope, scopes, nbE, afE, nbAfs, createLab, snapshot, restore, lineUp, a4, a6, llOf, seg, lpm, ospfAdj, baseRibs, nextGw, walk, srcFor, ping, rid, clusterId, kindOf, ownAs, sk, plMatch, asplMatch, clMatch, better, elect, compute, emit, debugUpd, debugFsm, clearBgp, aceTxt, PORTN, snap, runText, rmLines, api });
})(typeof window !== 'undefined' ? window : globalThis);

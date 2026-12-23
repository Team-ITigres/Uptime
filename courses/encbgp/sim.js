/* Uptime — cours ENCOR « eBGP et policy-based routing » : modèle pur (sans DOM) d'un réseau de routeurs Cisco IOS XE 17.
   Voisinage eBGP entre voisins directement connectés (TCP 179, ACL, MD5, familles d'adresses), algorithme du meilleur
   chemin complet (options MED, chemin le plus ancien, maximum-paths), listes d'accès, policy-based routing
   (set ip next-hop, verify-availability, default next-hop, ip local policy), IP SLA et object tracking,
   acheminement paquet par paquet et sérialisation. Base reprise du cours BGP ; l'interpréteur CLI vit dans engine.js. */
(function (G) {
'use strict';
const NS = G.XBGP = G.XBGP || {};

// ---------------------------------------------------------------- outils d'adressage
const ip2n = s => { if (typeof s !== 'string') return null; const p = s.split('.'); if (p.length !== 4) return null; let n = 0; for (const x of p) { if (!/^\d{1,3}$/.test(x) || +x > 255) return null; n = n * 256 + +x; } return n; };
const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const bits = m => { let c = 0; m >>>= 0; while (m) { c += m & 1; m >>>= 1; } return c; };
const validMask = m => { const inv = (~m) >>> 0; return ((inv + 1) & inv) === 0; };
const len2mask = l => l <= 0 ? 0 : (0xFFFFFFFF << (32 - l)) >>> 0;
const netOf = (a, m) => (a & m) >>> 0;
const pk = (p, m) => n2ip(p) + '/' + bits(m);
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const hms = s => { s = Math.max(0, s | 0); return [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(x => String(x).padStart(2, '0')).join(':'); };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const stamp = () => { const d = new Date(); return `*${MON[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}.${String(d.getMilliseconds()).padStart(3, '0')}: `; };
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['loopback', 'Lo', 'Loopback'], ['null', 'Nu', 'Null']];
function normIf(t) { const m = /^([a-z-]+)\s*(\d+(?:\/\d+)*)$/i.exec(String(t).trim()); if (!m) return null; const k = m[1].toLowerCase(); const h = IFT.filter(x => x[0].startsWith(k) || x[1].toLowerCase() === k); return h.length === 1 ? h[0][1] + m[2] : null; }
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const clone = o => JSON.parse(JSON.stringify(o));
const parsePfx = s => { const m = /^(\d+\.\d+\.\d+\.\d+)\/(\d+)$/.exec(String(s || '')); if (!m || +m[2] > 32) return null; const a = ip2n(m[1]); if (a == null) return null; const len = +m[2]; return { p: netOf(a, len2mask(len)), len, m: len2mask(len) }; };

// ---------------------------------------------------------------- communautés (RFC 1997, RFC 7999)
// Valeur 32 bits : 16 bits d'ASN, 16 bits de valeur. Communautés bien connues : no-export, no-advertise, local-AS (no-export-subconfed), blackhole.
const WK = { 'no-export': 0xFFFFFF01, 'no-advertise': 0xFFFFFF02, 'local-AS': 0xFFFFFF03, 'internet': 0, 'blackhole': 0xFFFF029A, 'gshut': 0xFFFF0000 };
const WKN = { 0xFFFFFF01: 'no-export', 0xFFFFFF02: 'no-advertise', 0xFFFFFF03: 'local-AS' };
function parseComm(s) {
  const t = String(s || '');
  const w = Object.keys(WK).find(k => k.toLowerCase() === t.toLowerCase()); if (w) return WK[w];
  let m = /^(\d{1,5}):(\d{1,5})$/.exec(t); if (m && +m[1] <= 65535 && +m[2] <= 65535) return (+m[1] * 65536 + +m[2]) >>> 0;
  m = /^\d{1,10}$/.exec(t); if (m && +t <= 4294967295) return +t >>> 0;
  return null;
}
const commStr = (v, newfmt) => WKN[v] || (newfmt ? `${v >>> 16}:${v & 0xFFFF}` : String(v >>> 0));

// ---------------------------------------------------------------- routeurs
function mkIf(name) { return { name, ip: null, mask: null, shut: false, pd: false, desc: '', pol: null, acg: null }; }
function mkR(name) { return { name, host: name, ifs: {}, routes: [], pl: {}, rm: {}, aspl: {}, cl: {}, cnf: { newfmt: false }, acl: {}, sla: {}, trk: {}, lpol: null, hits: {}, bgp: null, log: [], out: [], applied: null, startup: null, init: null }; }
function mkBgp(asn) { return { asn, rid: null, nb: {}, pg: {}, nets: [], aggs: [], redist: {}, deflp: 100, noV4: false, af: false, mpaths: 1, relax: false, acm: false, maw: false, det: false, crid: false, asIgn: false, ka: 60, hold: 180 }; }
const snap = r => clone({ pl: r.pl, rm: r.rm, aspl: r.aspl, cl: r.cl, acl: r.acl, nb: r.bgp ? Object.fromEntries(Object.keys(r.bgp.nb).map(k => { const n = nbE(r.bgp, k); return [k, { rmIn: n.rmIn, rmOut: n.rmOut, plIn: n.plIn, plOut: n.plOut, flIn: n.flIn, flOut: n.flOut, wt: n.wt }]; })) : {} });
// Voisin effectif : réglages du peer-group, surchargés par ceux posés directement sur le voisin
function nbE(b, ip) { const n = b && b.nb[ip]; if (!n || !n.pg || !b.pg || !b.pg[n.pg]) return n; const o = { ...b.pg[n.pg] }; for (const [k, v] of Object.entries(n)) if (v != null && v !== '') o[k] = v; o.ip = n.ip; return o; }

function createLab(spec) {
  const L = { spec, R: {}, st: { up: {}, t: {}, errs: {}, ver: 1, pfx: {}, warn: {}, arr: {}, n: 0, trk: {}, ifs: {} }, quiet: true, mute: false, c: null };
  for (const [rn, rs] of Object.entries(spec.routers)) { const r = mkR(rn); for (const [ifn, v] of Object.entries(rs.ifs || {})) { const i = mkIf(ifn); if (v.ip) { const [a, l] = v.ip.split('/'); i.ip = ip2n(a); i.mask = len2mask(+l); } if (v.desc) i.desc = v.desc; if (v.shut) i.shut = true; r.ifs[ifn] = i; } L.R[rn] = r; }
  for (const [rn, rs] of Object.entries(spec.routers)) if (rs.cfg) { const S = NS.session(L, rn); S.mode = 'conf'; for (const line of rs.cfg.split('\n')) { const t = line.trim(); if (t && t !== '!') NS.exec(S, t); } }
  for (const r of Object.values(L.R)) { r.applied = snap(r); r.startup = r.init = runText(r); }
  L.quiet = false; compute(L); for (const r of Object.values(L.R)) r.out.length = 0;
  return L;
}
// Sérialisation : tout l'état des routeurs (configuration, configuration appliquée, startup-config, journal) et l'état des sessions.
function snapshot(L) { return JSON.stringify({ v: 1, R: Object.fromEntries(Object.entries(L.R).map(([k, r]) => [k, { ...r, out: [] }])), st: L.st }); }
function restore(spec, s) {
  const o = typeof s === 'string' ? JSON.parse(s) : s;
  if (!o || o.v !== 1 || !o.R) throw new Error('instantané eBGP incompatible');
  const L = { spec, R: o.R, st: Object.assign({ up: {}, t: {}, errs: {}, ver: 1, pfx: {}, warn: {}, arr: {}, n: 0, trk: {}, ifs: {} }, o.st), quiet: false, mute: true, c: null };
  for (const r of Object.values(L.R)) r.out = [];
  compute(L); L.mute = false; for (const r of Object.values(L.R)) r.out.length = 0;
  return L;
}

// ---------------------------------------------------------------- RIB de base (connectées, locales, statiques)
const lineUp = i => !!i && !i.shut && !i.pd;
const ifUp = i => lineUp(i) && i.ip != null;
function baseRib(r) {
  const out = [];
  for (const i of Object.values(r.ifs)) if (ifUp(i)) { out.push({ p: netOf(i.ip, i.mask), m: i.mask, ifn: i.name, code: 'C', ad: 0 }); if (i.mask !== 0xFFFFFFFF) out.push({ p: i.ip, m: 0xFFFFFFFF, ifn: i.name, code: 'L', ad: 0 }); }
  for (const s of r.routes) {
    if (s.ifn === 'Nu0') { if (!out.some(e => e.p === s.p && e.m === s.m && e.ad <= 1)) out.push({ p: s.p, m: s.m, ifn: 'Nu0', code: 'S', ad: 1, null0: true }); continue; }
    const c = out.find(e => e.code === 'C' && netOf(s.nh, e.m) === e.p);
    if (c && !out.some(e => e.p === s.p && e.m === s.m && e.ad <= 1)) out.push({ p: s.p, m: s.m, ifn: c.ifn, nh: s.nh, code: 'S', ad: 1 });
  }
  return out;
}
const lpm = (rib, ip) => { let b = null; for (const e of rib) if (netOf(ip, e.m) === e.p && (!b || e.m > b.m || (e.m === b.m && e.ad < b.ad))) b = e; return b; };
function owner(L, ip) { for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) if (ifUp(i) && i.ip === ip) return r; return null; }
function rid(r) { if (r.bgp && r.bgp.rid != null) return r.bgp.rid; let lo = null, any = null; for (const i of Object.values(r.ifs)) { if (!ifUp(i)) continue; if (i.name.startsWith('Lo')) { if (lo == null || i.ip > lo) lo = i.ip; } else if (any == null || i.ip > any) any = i.ip; } return lo ?? any ?? 0; }
// ---------------------------------------------------------------- archive et rollback (show archive config differences, configure replace)
const PRUNE = /^(!|version |service |end$)/;
function cfgTree(text) { // lignes de premier niveau et leurs sous-commandes
  const out = []; let cur = null;
  for (const l of String(text || '').split('\n')) { if (!l.trim() || PRUNE.test(l.trim()) && !/^\s/.test(l)) { cur = null; continue; } if (/^\s/.test(l) && cur) cur.kids.push(l.trim()); else { cur = { h: l.trim(), kids: [] }; out.push(cur); } }
  return out;
}
function cfgDiff(fromText, toText) {
  const A = cfgTree(fromText), B = cfgTree(toText), o = [];
  const key = x => x.h, mA = new Map(A.map(x => [key(x), x])), mB = new Map(B.map(x => [key(x), x]));
  for (const b of B) { const a = mA.get(key(b)); if (!a) { o.push('+' + b.h); b.kids.forEach(k => o.push(' +' + k)); continue; } const add = b.kids.filter(k => !a.kids.includes(k)), del = a.kids.filter(k => !b.kids.includes(k)); if (add.length || del.length) { o.push(b.h); del.forEach(k => o.push(' -' + k)); add.forEach(k => o.push(' +' + k)); } }
  for (const a of A) if (!mB.has(key(a))) { o.push('-' + a.h); a.kids.forEach(k => o.push(' -' + k)); }
  return o;
}
// Remplace la configuration courante par un texte complet (rollback vers la startup-config)
function cfgReplace(L, rn, text) {
  const r = L.R[rn], before = runText(r);
  r.routes = []; r.pl = {}; r.rm = {}; r.aspl = {}; r.cl = {}; r.cnf = { newfmt: false }; r.bgp = null; r.acl = {}; r.sla = {}; r.trk = {}; r.lpol = null;
  for (const i of Object.values(r.ifs)) { if (i.name.startsWith('Lo') && !new RegExp('^interface ' + longIf(i.name) + '$', 'm').test(text)) { delete r.ifs[i.name]; continue; } i.ip = i.mask = null; i.shut = false; i.desc = ''; i.pol = i.acg = null; }
  const q = L.quiet; L.quiet = true; const S = NS.session(L, rn); S.mode = 'conf';
  for (const l of String(text).split('\n')) { const t = l.trim(); if (!t || t === '!' || /^(version|service|end)\b/.test(t)) continue; if (!/^\s/.test(l)) S.mode = 'conf'; NS.exec(S, t); }
  L.quiet = q; r.applied = snap(r);
  return cfgDiff(before, runText(r)).length;
}

// ---------------------------------------------------------------- sessions
// TTL des paquets BGP émis : 255 avec GTSM (ttl-security), sinon 1 en eBGP (ou la valeur d'ebgp-multihop), 255 en iBGP.
const isPrivAs = as => (as >= 64512 && as <= 65534) || (as >= 4200000000 && as <= 4294967294);
const ttlOut = (n, ebgp) => n.ttl ? 255 : ebgp ? (n.mh || 1) : 255;
// Famille IPv4 unicast active pour ce voisin : explicite (activate), sinon le défaut d'IOS, sauf « no bgp default ipv4-unicast »
const afOn = (b, n) => n.act != null ? n.act : !b.noV4;
// TCP 179 passe si l'une des deux ouvertures possibles (a vers b, ou b vers a) traverse les ACL d'entrée des deux côtés
function tcp179(L, a, ifA, ipA, b, ipB) {
  const iA = a.ifs[ifA], iB = Object.values(b.ifs).find(i => i.ip === ipB);
  const okA = p => aclIn(a, iA, p), okB = p => aclIn(b, iB, p), hi = 37000;
  const t = (src, dst, sp, dp, est) => ({ src, dst, proto: 'tcp', sp, dp, est });
  return (okB(t(ipA, ipB, hi, 179, false)) && okA(t(ipB, ipA, 179, hi, true))) || (okA(t(ipB, ipA, hi, 179, false)) && okB(t(ipA, ipB, 179, hi, true)));
}
function sessCheck(L, A, ipX) {
  const a = L.R[A], n = nbE(a.bgp, ipX); const X = ip2n(ipX);
  if (n.ras == null) return { st: 'Idle', why: 'remote-as non configuré' };
  if (!afOn(a.bgp, n)) return { st: 'Idle', naf: true, why: 'aucune famille d\'adresses activée' };
  if (n.shut) return { st: 'Idle (Admin)', why: 'neighbor shutdown' };
  if (L.st.pfx[A + '|' + ipX]) { const z = L.st.pfx[A + '|' + ipX]; return { st: 'Idle (PfxCt)', why: `${z.cnt} préfixes reçus pour un maximum de ${z.max} : session coupée par maximum-prefix. Corrige la cause puis « clear ip bgp ${ipX} ».`, log: `%BGP-3-MAXPFXEXCEED: Number of prefixes received from ${ipX} (afi 0): ${z.cnt} exceeds limit ${z.max}` }; }
  const ribA = baseRib(a); const ebgp = n.ras !== a.bgp.asn;
  let src = null;
  if (n.us) { const i = a.ifs[n.us]; if (!ifUp(i)) return { st: 'Idle', why: 'update-source down' }; src = i.ip; }
  const rt = lpm(ribA, X); if (!rt || rt.null0) return { st: 'Idle', why: `pas de route vers ${ipX}` };
  if (src == null) src = a.ifs[rt.ifn].ip;
  const direct = rt.code === 'C';
  if (ebgp && !direct && !n.mh && !n.ttl && !n.dcc) return { st: 'Idle', why: `${ipX} n'est pas directement connecté et ebgp-multihop n'est pas configuré`, ndc: true };
  const b = owner(L, X); if (!b) return { st: 'Active', tcp: 'to', why: `${ipX} ne répond pas` };
  if (!tcp179(L, a, rt.ifn, src, b, X)) { if (!L.mute) aclIn(a, a.ifs[rt.ifn], { src: X, dst: src, proto: 'tcp', sp: 37000, dp: 179 }, 1); return { st: 'Active', tcp: 'to', why: 'une liste d\'accès bloque TCP 179' }; }
  if (!b.bgp) return { st: 'Active', tcp: 'rst', why: `le pair ${ipX} n'écoute pas sur TCP 179` };
  const nb = nbE(b.bgp, n2ip(src));
  if (!nb || !afOn(b.bgp, nb)) return { st: 'Active', tcp: 'rst', why: `${b.name} n'a pas de « neighbor ${n2ip(src)} » (connexion TCP refusée)` };
  const rtB = lpm(baseRib(b), src); if (!rtB || rtB.null0) return { st: 'Active', why: `${b.name} n'a pas de route retour vers ${n2ip(src)}` };
  if (ebgp && rtB.code !== 'C' && !nb.mh && !nb.ttl && !nb.dcc) return { st: 'Active', why: `côté ${b.name} : session eBGP non directement connectée sans ebgp-multihop` };
  if (nb.shut) return { st: 'Active', tcp: 'rst', why: `${b.name} a ce voisin en shutdown` };
  if (L.st.pfx[b.name + '|' + n2ip(src)]) return { st: 'Active', why: `${b.name} a coupé la session : tu lui as envoyé plus de préfixes que son maximum-prefix` };
  { const srcB = nb.us ? (ifUp(b.ifs[nb.us]) ? b.ifs[nb.us].ip : null) : b.ifs[rtB.ifn].ip; if (srcB !== X) return { st: 'Active', why: `${b.name} contacte ${n2ip(src)} depuis ${srcB != null ? n2ip(srcB) : '?'} au lieu de ${ipX} : les adresses ne correspondent pas (update-source ?)` }; }
  // GTSM (RFC 5082) : chaque côté qui l'active jette les paquets reçus avec un TTL < 255 - hops
  const hops = direct ? 1 : 2, ebgpB = nb.ras !== b.bgp.asn;
  const rcvA = ttlOut(nb, ebgpB) - (hops - 1), rcvB = ttlOut(n, ebgp) - (hops - 1);
  if (n.ttl && rcvA < 255 - n.ttl) return { st: 'Active', why: `GTSM : les paquets de ${ipX} arrivent avec un TTL de ${rcvA}, alors que « ttl-security hops ${n.ttl} » exige au moins ${255 - n.ttl}. Ils sont jetés.` };
  if (nb.ttl && rcvB < 255 - nb.ttl) return { st: 'Active', why: `${b.name} applique « ttl-security hops ${nb.ttl} » : il exige un TTL d'au moins ${255 - nb.ttl}, tes paquets lui arrivent avec un TTL de ${rcvB}` };
  if ((n.pwd || '') !== (nb.pwd || '')) return { st: 'Active', tcp: 'to', why: 'mot de passe MD5 différent', log: `%TCP-6-BADAUTH: ${n.pwd && nb.pwd ? 'Invalid' : 'No'} MD5 digest from ${ipX}(179) to ${n2ip(src)}(${11000 + (src & 0x3FFF)}) tableid - 0` };
  if (n.ras !== b.bgp.asn) return { st: 'Idle', why: `le pair est en AS ${b.bgp.asn}, pas ${n.ras}`, log: `%BGP-3-NOTIFICATION: sent to neighbor ${ipX} passive 2/2 (peer in wrong AS) 2 bytes ${(b.bgp.asn & 0xFFFF).toString(16).toUpperCase().padStart(4, '0')}` };
  if (nb.ras !== a.bgp.asn) return { st: 'Idle', why: `${b.name} attend l'AS ${nb.ras}`, log: `%BGP-3-NOTIFICATION: received from neighbor ${ipX} active 2/2 (peer in wrong AS) 2 bytes ${(a.bgp.asn & 0xFFFF).toString(16).toUpperCase().padStart(4, '0')}` };
  if (rid(a) === rid(b)) return { st: 'Idle', why: 'router-id identiques', log: `%BGP-3-NOTIFICATION: sent to neighbor ${ipX} active 2/3 (BGP identifier wrong) 4 bytes ${(rid(b) >>> 0).toString(16).toUpperCase().padStart(8, '0')}` };
  const hold = Math.min(n.hold ?? a.bgp.hold ?? 180, nb.hold ?? b.bgp.hold ?? 180), ka = hold ? Math.min(n.ka ?? a.bgp.ka ?? 60, Math.floor(hold / 3)) : 0;
  return { st: 'Established', B: b.name, src, ebgp, srcB: X, hold, ka, ttlIn: rcvA };
}

// ---------------------------------------------------------------- politiques
// Listes d'accès : wildcard masks, ports, « established » ; première entrée qui correspond, sinon deny implicite.
const wcHit = (x, ip) => ((ip ^ x.ip) & ~x.wc) >>> 0 === 0;
const ptHit = (x, v) => !x || (v != null && (x.op === 'eq' ? v === x.v : x.op === 'neq' ? v !== x.v : x.op === 'gt' ? v > x.v : x.op === 'lt' ? v < x.v : v >= x.v && v <= x.w));
function aclEnt(acl, p) { return acl.e.find(x => (x.proto === 'ip' || x.proto === p.proto) && wcHit(x.s, p.src) && wcHit(x.d, p.dst) && ptHit(x.sp, p.sp) && ptHit(x.dp, p.dp) && (!x.est || p.est)) || null; }
function aclPass(acl, p, n) { if (!acl || !acl.e.length) return true; const x = aclEnt(acl, p); if (x && n) x.hits = (x.hits || 0) + n; return !!x && x.act === 'permit'; }
const aclIn = (r, i, p, n) => !i || !i.acg || aclPass(r.acl[i.acg], p, n);
function plMatch(list, p, m) {
  if (!list) return true; const len = bits(m);
  for (const e of list.slice().sort((a, b) => a.seq - b.seq)) { if (len < e.len || netOf(p, len2mask(e.len)) !== e.p) continue; let lo = e.len, hi = e.len; if (e.ge != null || e.le != null) { lo = e.ge ?? e.len; hi = e.le ?? 32; } if (len >= lo && len <= hi) return e.act === 'permit'; }
  return false;
}
// Première entrée d'une prefix-list qui correspond à un préfixe (pour les compteurs « hit count »)
function plFirst(list, p, m) { const len = bits(m); for (const e of (list || []).slice().sort((a, b) => a.seq - b.seq)) { if (len < e.len || netOf(p, len2mask(e.len)) !== e.p) continue; let lo = e.len, hi = e.len; if (e.ge != null || e.le != null) { lo = e.ge ?? e.len; hi = e.le ?? 32; } if (len >= lo && len <= hi) return e; } return null; }
function reOf(s) { return new RegExp(s.replace(/_/g, '(?:^|$|[ ,{}()])')); }
function asplMatch(list, as) { if (!list) return false; const str = as.join(' '); for (const e of list) { try { if (reOf(e.re).test(str)) return e.act === 'permit'; } catch (x) { /* expression invalide : ignorée comme sur IOS */ } } return false; }
function clMatch(list, cm) { if (!list) return false; for (const e of list) if (e.vals.every(v => (cm || []).includes(v))) return e.act === 'permit'; return false; }
function applyRM(ap, name, path) {
  const rm = ap.rm[name]; if (!rm) return null;
  for (const [seq, e] of Object.entries(rm).sort((a, b) => +a[0] - +b[0])) {
    let ok = true;
    if (e.macl) ok = ok && aclPass((ap.acl || {})[e.macl], { proto: 'ip', src: path.p, dst: path.m });
    if (e.mpl) ok = ok && !!ap.pl[e.mpl] && plMatch(ap.pl[e.mpl], path.p, path.m);
    if (e.mas) ok = ok && asplMatch(ap.aspl[e.mas], path.as);
    if (e.mcl) ok = ok && clMatch((ap.cl || {})[e.mcl], path.cm);
    if (!ok) continue;
    if (e.act === 'deny') return null;
    const q = { ...path, as: path.as.slice(), cm: (path.cm || []).slice() };
    if (e.set.lp != null) { q.lp = e.set.lp; q.lpSet = true; } if (e.set.med != null) q.med = e.set.med; if (e.set.weight != null) q.w = e.set.weight; if (e.set.ori) q.o = e.set.ori;
    if (e.set.prep) q.prep = (q.prep || []).concat(e.set.prep);
    if (e.set.cm) q.cm = e.set.cm.none ? [] : [...new Set([...(e.set.cm.add ? q.cm : []), ...e.set.cm.vals])];
    return q;
  }
  return null;
}
let denyWhy = '';
function polIn(L, r, ipX, path) {
  const ap = r.applied || snap(r), n = ap.nb[ipX] || {};
  if (n.wt != null) path.w = n.wt;
  if (n.plIn && ap.pl[n.plIn] && !plMatch(ap.pl[n.plIn], path.p, path.m)) { denyWhy = 'distribute/prefix-list'; return null; }
  if (n.flIn && !asplMatch(ap.aspl[n.flIn], path.as)) { denyWhy = 'filter-list'; return null; }
  if (n.rmIn) { const q = applyRM(ap, n.rmIn, path); if (!q) denyWhy = 'route-map'; return q; }
  return path;
}
function polOut(r, ipX, path) { const ap = r.applied || snap(r), n = ap.nb[ipX] || {}; if (n.plOut && ap.pl[n.plOut] && !plMatch(ap.pl[n.plOut], path.p, path.m)) return null; if (n.flOut && !asplMatch(ap.aspl[n.flOut], path.as)) return null; if (n.rmOut) return applyRM(ap, n.rmOut, path); return path; }

// ---------------------------------------------------------------- meilleur chemin (ordre Cisco)
const ORI = { i: 0, e: 1, '?': 2 };
// MED absent : 0 par défaut (le meilleur possible), 4294967295 avec « bgp bestpath med missing-as-worst »
const medOf = (p, o) => p.med == null ? (o.maw && !p.local ? 4294967295 : 0) : p.med;
function better(a, b, o = {}) { // a meilleur que b ? [booléen, critère décisif] ; o : options bgp bestpath … du routeur
  if (a.w !== b.w) return [a.w > b.w, 'weight'];
  if (a.lp !== b.lp) return [a.lp > b.lp, 'lp'];
  if (!!a.local !== !!b.local) return [!!a.local, 'local'];
  if (!o.asIgn && a.as.length !== b.as.length) return [a.as.length < b.as.length, 'aspath'];
  if (ORI[a.o] !== ORI[b.o]) return [ORI[a.o] < ORI[b.o], 'origin'];
  if ((o.acm || (a.as[0] || 0) === (b.as[0] || 0)) && medOf(a, o) !== medOf(b, o)) return [medOf(a, o) < medOf(b, o), 'med'];
  if (!!a.ebgp !== !!b.ebgp) return [!!a.ebgp, 'ebgp'];
  if ((a.igp || 0) !== (b.igp || 0)) return [(a.igp || 0) < (b.igp || 0), 'igp'];
  if (a.ebgp && b.ebgp && !o.crid && a.prid !== b.prid && (a.seq ?? 1e9) !== (b.seq ?? 1e9)) return [(a.seq ?? 1e9) < (b.seq ?? 1e9), 'age'];
  if (a.prid !== b.prid) return [a.prid < b.prid, 'rid'];
  if ((a.cll || 0) !== (b.cll || 0)) return [(a.cll || 0) < (b.cll || 0), 'cluster'];
  return [a.pip < b.pip, 'peer'];
}
const nAs = p => p.as[0] || 0;
// Élection : comparaison deux à deux du plus récent au plus ancien ; avec deterministic-med, d'abord un gagnant par AS voisin
function elect(list, o = {}) {
  const run = l => l.reduce((bp, p) => !bp || better(p, bp, o)[0] ? p : bp, null);
  const l = list.slice().sort((a, b) => (b.seq ?? 1e9) - (a.seq ?? 1e9));
  if (!o.det) return run(l);
  const g = new Map(); for (const p of l) { if (!g.has(nAs(p))) g.set(nAs(p), []); g.get(nAs(p)).push(p); }
  return run([...g.values()].map(run));
}
// Chemins utilisables en partage de charge avec le meilleur (maximum-paths, eBGP) : égaux jusqu'au coût IGP, même AS_PATH
function multi(list, best, b) {
  if (!best || !best.ebgp || b.mpaths < 2) return [];
  const o = list.filter(p => p !== best && p.ebgp && p.nh !== best.nh && (b.relax ? p.as.length === best.as.length : p.as.join(' ') === best.as.join(' ')) && ['age', 'rid', 'cluster', 'peer'].includes(better(best, p, b)[1]) && medOf(p, b) === medOf(best, b));
  return o.length ? [best, ...o.slice(0, b.mpaths - 1)] : [];
}

// Calcul complet : sessions, échanges d'UPDATE jusqu'au point fixe, sélection, RIB, journaux. Relancé si un maximum-prefix saute.
function linkState(L) { // un lien direct coupé d'un côté fait tomber l'interface de l'autre, sauf si un commutateur est au milieu (« sw »)
  const get = x => { const k = x.indexOf(':'), r = L.R[x.slice(0, k)]; return r && r.ifs[x.slice(k + 1)]; };
  for (const [x, y, opt] of (L.spec && L.spec.links) || []) { const a = get(x), b = get(y); if (!a || !b) continue; a.pd = b.pd = false; if (opt === 'sw') continue; a.pd = b.shut; b.pd = a.shut; }
}
function compute(L) {
  linkState(L);
  for (let pass = 0; pass < 6; pass++) if (!computeOnce(L)) break;
  tracks(L);
  logs(L);
}
function computeOnce(L) {
  const Rs = Object.values(L.R).filter(r => r.bgp);
  const C = { sess: {}, best: {}, tbl: {}, rib: {}, errs: [], adv: {}, rcv: {}, cnt: {}, upd: {}, trk: {} };
  L.c = C;
  for (const r of Rs) { C.sess[r.name] = {}; for (const ip of Object.keys(r.bgp.nb)) C.sess[r.name][ip] = sessCheck(L, r.name, ip); }
  for (const r of Rs) for (const [ip, s] of Object.entries(C.sess[r.name])) { const k = r.name + '|' + ip; if (s.st === 'Established' && !L.st.up[k]) r.applied = snap(r); }
  const rib0 = {}; for (const r of Object.values(L.R)) rib0[r.name] = baseRib(r);
  let best = {}; for (const r of Rs) best[r.name] = {};
  let tbl = {};
  for (let it = 0; it < 25; it++) {
    const cand = {}; for (const r of Rs) cand[r.name] = {};
    C.rcv = {}; C.cnt = {}; C.upd = {};
    const add = (rn, path) => { const k = pk(path.p, path.m); (cand[rn][k] ||= []).push(path); };
    const loc = (r, x) => ({ nh: 0, as: [], lp: r.bgp.deflp, med: 0, w: 32768, local: true, from: 'local', cm: [], ...x });
    // origine locale : network (correspondance exacte), redistribution, agrégats
    for (const r of Rs) {
      const b = r.bgp, rb = rib0[r.name];
      for (const n of b.nets) if (rb.some(e => e.p === n.p && e.m === n.m)) add(r.name, loc(r, { p: n.p, m: n.m, o: 'i' }));
      for (const k of Object.keys(b.redist)) for (const e of rb) if ((k === 'connected' && e.code === 'C') || (k === 'static' && e.code === 'S')) add(r.name, loc(r, { p: e.p, m: e.m, o: '?' }));
      for (const g of b.aggs) { const comps = Object.values(best[r.name]).filter(x => bits(x.m) > bits(g.m) && netOf(x.p, g.m) === g.p); if (comps.length) add(r.name, loc(r, { p: g.p, m: g.m, o: 'i', agg: true })); }
    }
    // échanges d'UPDATE sur chaque session établie
    C.adv = {};
    for (const a of Rs) for (const [ipX, s] of Object.entries(C.sess[a.name])) {
      if (s.st !== 'Established') continue;
      const b = L.R[s.B], nA = nbE(a.bgp, ipX), fromB = n2ip(s.src);
      const advList = C.adv[a.name + '|' + ipX] = [];
      const rcvList = C.rcv[b.name + '|' + fromB] ||= [];
      const send = (path) => {
        if (path.from === ipX) return;
        if (!s.ebgp && path.from !== 'local' && !path.ebgp) { if (!nbE(a.bgp, path.from)?.rrc && !nA.rrc) return; } // split horizon iBGP, sauf route reflector
        if (path.supp) return;
        if ((path.cm || []).includes(WK['no-advertise'])) return;
        if (s.ebgp && (path.cm || []).includes(WK['no-export'])) return;
        const q = polOut(a, ipX, { ...path }); if (!q) return;
        const tail = s.ebgp && nA.rpa && q.as.every(x => isPrivAs(x)) ? [] : q.as;
        const asOut = s.ebgp ? [a.bgp.asn, ...(q.prep || []), ...tail] : [...(q.prep || []), ...q.as];
        const nh = s.ebgp || path.local || nA.nhs ? s.src : path.nh;
        const rx = { p: q.p, m: q.m, nh, as: asOut, o: q.o, lp: s.ebgp ? b.bgp.deflp : q.lp, lpSet: !s.ebgp && q.lpSet, med: s.ebgp ? (q.med !== path.med || path.local ? q.med : null) : q.med, w: 0, ebgp: s.ebgp, from: fromB, prid: rid(a), pip: s.src, cm: nA.sc ? (q.cm || []).slice() : [] };
        if (nA.gs) { if (nA.gs.cm != null && nA.sc && !rx.cm.includes(nA.gs.cm)) rx.cm.push(nA.gs.cm); if (nA.gs.lp != null && !s.ebgp) { rx.lp = nA.gs.lp; rx.lpSet = true; } } // arrêt gracieux (RFC 8326)
        advList.push({ ...q, as: asOut.slice(s.ebgp ? 1 : 0), nh: path.local ? 0 : path.nh, valid: true });
        const nB = nbE(b.bgp, fromB) || {};
        if (s.ebgp && rx.as.filter(x => x === b.bgp.asn).length > (nB.aai || 0)) return; // anti-boucle : mon ASN est déjà dans l'AS_PATH (sauf allowas-in)
        rcvList.push({ ...rx, as: rx.as.slice() });
        const r2 = polIn(L, b, fromB, rx);
        (C.upd[b.name + '|' + fromB] ||= []).push({ p: rx.p, m: rx.m, nh: rx.nh, as: rx.as, o: rx.o, med: rx.med, ok: !!r2, why: r2 ? '' : denyWhy });
        if (!r2) return;
        C.cnt[b.name + '|' + fromB] = (C.cnt[b.name + '|' + fromB] || 0) + 1;
        add(b.name, r2);
      };
      for (const path of Object.values(best[a.name])) send(path);
      if (nA.defOrig) send(loc(a, { p: 0, m: 0, o: 'i' }));
    }
    // sélection du meilleur chemin
    const nb2 = {}; const t2 = {};
    for (const r of Rs) {
      nb2[r.name] = {}; t2[r.name] = {};
      const sumSupp = r.bgp.aggs.filter(g => g.so);
      for (const [k, list] of Object.entries(cand[r.name])) {
        const valid = list.map(p => ({ ...p, seq: p.local ? 0 : L.st.arr[`${r.name}|${p.from}|${k}`] ?? null, valid: p.local || (() => { const e = lpm(rib0[r.name], p.nh); return !!e && !e.null0; })() }));
        const ok = valid.filter(p => p.valid), bp = elect(ok, r.bgp), mp = multi(ok, bp, r.bgp);
        if (bp) { const supp = sumSupp.some(g => bits(bp.m) > bits(g.m) && netOf(bp.p, g.m) === g.p); nb2[r.name][k] = { ...bp, supp, mp: mp.map(p => p.nh) }; }
        t2[r.name][k] = { list: valid.sort((x, y) => (y.seq ?? 1e9) - (x.seq ?? 1e9)), best: bp, mp };
      }
    }
    const same = JSON.stringify(nb2) === JSON.stringify(best);
    best = nb2; tbl = t2;
    if (same) break;
  }
  C.best = best; C.tbl = tbl;
  // Ancienneté des chemins : même lot, même âge ; un chemin disparu puis revenu redevient le plus récent
  { const seen = {}; let fresh = false;
    for (const [rn, T] of Object.entries(tbl)) for (const [k, e] of Object.entries(T)) for (const p of e.list) if (!p.local) { const id = `${rn}|${p.from}|${k}`; seen[id] = L.st.arr[id] ?? L.st.n + ((L.spec.late || []).includes(`${rn}|${p.from}`) && !L.st.n ? 2 : 1); if (L.st.arr[id] == null) fresh = true; }
    L.st.arr = seen; if (fresh) { L.st.n = Math.max(L.st.n, ...Object.values(seen)); if ((L.spec.late || []).length || L.st.n > 1) return true; } }
  // maximum-prefix : avertissement au seuil, coupure au dépassement (sauf warning-only)
  let tripped = false;
  for (const r of Rs) for (const ip of Object.keys(r.bgp.nb)) {
    const n = nbE(r.bgp, ip); if (!n.maxp) continue; const k = r.name + '|' + ip, cnt = C.cnt[k] || 0;
    if (cnt * 100 >= n.maxp.n * (n.maxp.thr || 75) && !L.st.warn[k]) { L.st.warn[k] = 1; emit(L, r.name, `%BGP-4-MAXPFX: Number of prefixes received from ${ip} (afi 0) reaches ${cnt}, max ${n.maxp.n}`); }
    if (cnt * 100 < n.maxp.n * (n.maxp.thr || 75)) delete L.st.warn[k];
    if (cnt > n.maxp.n && !n.maxp.wo && !L.st.pfx[k]) { L.st.pfx[k] = { cnt, max: n.maxp.n }; tripped = true; emit(L, r.name, `%BGP-3-NOTIFICATION: sent to neighbor ${ip} 6/1 (Maximum Number of Prefixes Reached) 7 bytes 00010100${n.maxp.n.toString(16).toUpperCase().padStart(6, '0')}`); }
  }
  // RIB finale : la distance administrative tranche entre BGP et les autres sources
  for (const r of Object.values(L.R)) {
    const rb = rib0[r.name].slice();
    if (r.bgp) for (const p of Object.values(best[r.name] || {})) {
      if (p.local) continue;
      const ad = p.ebgp ? 20 : 200;
      const ex = rb.find(e => e.p === p.p && e.m === p.m); if (ex && ex.ad <= ad) { p.ribf = true; continue; } if (ex) rb.splice(rb.indexOf(ex), 1);
      rb.push({ p: p.p, m: p.m, nh: p.nh, code: 'B', ad, ifn: null, path: p, ...(p.mp && p.mp.length > 1 ? { nhs: p.mp } : {}) });
    }
    C.rib[r.name] = rb.sort((a, b) => a.p - b.p || a.m - b.m);
  }
  return tripped;
}
// Horloge : décompte des arrêts gracieux (neighbor … shutdown graceful) ; appelé par l'application toutes les secondes
function tick(L, dt) {
  let ch = false;
  for (const r of Object.values(L.R)) if (r.bgp) for (const n of [...Object.values(r.bgp.nb), ...Object.values(r.bgp.pg || {})]) if (n.gs) { n.gs.left -= Math.max(1, Math.round(dt / 1000)); if (n.gs.left <= 0) { n.gs = null; n.shut = true; ch = true; } }
  if (ch) compute(L);
  return ch;
}
function logs(L) {
  const C = L.c, Rs = Object.values(L.R).filter(r => r.bgp);
  const cur = {};
  for (const r of Rs) for (const [ip, s] of Object.entries(C.sess[r.name])) { const k = r.name + '|' + ip; if (s.st === 'Established') cur[k] = 1; else if (s.log) C.errs.push({ rn: r.name, msg: s.log }); }
  const ifs = {}; for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) ifs[r.name + '|' + i.name] = i.shut ? 'a' : i.pd ? 'd' : 'u';
  const tk = {}; for (const [rn, t] of Object.entries(C.trk)) for (const [n, v] of Object.entries(t)) tk[rn + '|' + n] = v;
  if (!L.quiet) {
    for (const [k, v] of Object.entries(ifs)) { const o = L.st.ifs[k]; if (!o || o === v) continue; const [rn, ifn] = k.split('|'), n = longIf(ifn); if (ifn[0] !== 'L') emit(L, rn, v === 'a' ? `%LINK-5-CHANGED: Interface ${n}, changed state to administratively down` : `%LINK-3-UPDOWN: Interface ${n}, changed state to ${v === 'u' ? 'up' : 'down'}`); if ((v === 'u') !== (o === 'u')) emit(L, rn, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to ${v === 'u' ? 'up' : 'down'}`); }
    for (const [k, v] of Object.entries(tk)) if (v !== (L.st.trk[k] ?? false)) { const [rn, n] = k.split('|'); emit(L, rn, `%TRACK-6-STATE: ${n} ${trkName(L.R[rn].trk[n])} ${v ? 'Down -> Up' : 'Up -> Down'}`); }
    for (const k of Object.keys(cur)) if (!L.st.up[k]) { const [rn, ip] = k.split('|'); L.st.t[k] = Date.now(); emit(L, rn, `%BGP-5-ADJCHANGE: neighbor ${ip} Up `); }
    for (const k of Object.keys(L.st.up)) if (!cur[k]) { const [rn, ip] = k.split('|'); const r = L.R[rn]; if (r) emit(L, rn, `%BGP-5-ADJCHANGE: neighbor ${ip} Down ${L.st.pfx[k] ? 'BGP Notification sent' : r.bgp && r.bgp.nb[ip] ? (r.bgp.nb[ip].shut ? 'Admin. shutdown' : C.sess[rn][ip].st === 'Idle' && !C.sess[rn][ip].log ? 'Interface flap' : 'Peer closed the session') : 'Neighbor deleted'}`); }
    const ne = {}; for (const e of C.errs) { if (!e.msg) continue; const k = e.rn + '|' + e.msg; ne[k] = 1; if (!L.st.errs[k]) emit(L, e.rn, e.msg); } L.st.errs = ne;
    debugUpd(L); debugFsm(L);
    { const h = [...JSON.stringify(Object.values(C.best).map(b => Object.values(b).map(p => [p.p, p.m, p.from, p.lp, p.med, p.w])))].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7); if (h !== L.st.bh) { L.st.bh = h; L.st.ver++; } }
  } else { for (const k of Object.keys(cur)) L.st.t[k] = Date.now(); }
  L.st.up = cur; L.st.ifs = ifs; L.st.trk = tk;
}
// debug ip bgp updates : UPDATE reçus (acceptés, refusés, retirés) et installations dans la RIB, depuis le dernier calcul
const updSig = u => `${pk(u.p, u.m)}|${n2ip(u.nh)}|${u.as.join(' ')}|${u.o}|${u.med}|${u.ok ? '' : u.why}`;
function debugUpd(L) {
  const C = L.c; L.st.dbg ||= {}; L.st.rs ||= {};
  for (const r of Object.values(L.R).filter(x => x.bgp)) {
    const ks = Object.keys(r.bgp.nb).map(ip => r.name + '|' + ip);
    for (const k of ks) {
      const ip = k.split('|')[1], cur = (C.upd[k] || []), sig = cur.map(updSig), old = L.st.dbg[k] || [];
      if (r.dbg) {
        cur.forEach((u, i) => { if (old.includes(sig[i])) return; if (u.ok) { emit(L, r.name, `BGP(0): ${ip} rcvd UPDATE w/ attr: nexthop ${n2ip(u.nh)}, origin ${u.o}, ${u.med != null ? 'metric ' + u.med + ', ' : ''}merged path ${u.as.join(' ')}, AS_PATH `); emit(L, r.name, `BGP(0): ${ip} rcvd ${pk(u.p, u.m)}`); } else emit(L, r.name, `BGP(0): ${ip} rcvd UPDATE about ${pk(u.p, u.m)} -- DENIED due to: ${u.why};`); });
        const now = new Set(cur.filter(u => u.ok).map(u => pk(u.p, u.m)));
        old.filter(x => x.endsWith('|')).forEach(x => { const pf = x.split('|')[0]; if (!now.has(pf)) emit(L, r.name, `BGP(0): ${ip} rcv UPDATE about ${pf} -- withdrawn`); });
      }
      L.st.dbg[k] = sig;
    }
    const rs = {}; for (const e of C.rib[r.name] || []) if (e.code === 'B') rs[pk(e.p, e.m)] = n2ip(e.nh);
    const ors = L.st.rs[r.name] || {};
    if (r.dbg) { for (const [pf, nh] of Object.entries(rs)) if (ors[pf] !== nh) emit(L, r.name, `BGP(0): Revise route installing 1 of 1 routes for ${pf} -> ${nh}(global) to main IP table`); for (const pf of Object.keys(ors)) if (!rs[pf]) emit(L, r.name, `BGP(0): no valid path for ${pf}`); }
    L.st.rs[r.name] = rs;
  }
}
// debug ip bgp : tentatives d'ouverture des sessions qui ne sont pas Established
function fsmLines(ip, s) {
  if (s.st === 'Established' || /^Idle \(/.test(s.st) || s.naf) return [];
  if (s.ndc) return [`BGP: ${ip} Active open failed - no route to peer, open active delayed 10240ms (35000ms max, 60% jitter)`];
  if (s.st === 'Idle' && !s.log) return [`BGP: ${ip} Active open failed - no route to peer, open active delayed 10240ms (35000ms max, 60% jitter)`];
  if (s.st === 'Idle') return [`BGP: ${ip} active went from Active to OpenSent`, `BGP: ${ip} active went from OpenSent to Closing`, `BGP: ${ip} active went from Closing to Idle`];
  return [`BGP: ${ip} active went from Idle to Active`, `BGP: ${ip} open active, local address ${s.lsrc || ''}`.trimEnd(), `BGP: ${ip} open failed: ${s.tcp === 'rst' ? 'Connection refused by remote host' : 'Connection timed out; remote host not responding'}`, `BGP: ${ip} Active open failed - open timer running`];
}
function debugFsm(L, only) {
  L.st.fsm ||= {};
  for (const r of Object.values(L.R)) for (const [ip, s] of Object.entries(L.c.sess[r.name] || {})) {
    const k = r.name + '|' + ip, sig = s.st + (s.tcp || ''); if (r.dbgF && (only === r.name || L.st.fsm[k] !== sig)) fsmLines(ip, { ...s, lsrc: srcTo(r, ip2n(ip)) }).forEach(x => emit(L, r.name, x)); L.st.fsm[k] = sig;
  }
}
const srcTo = (r, ip) => { const e = lpm(baseRib(r), ip); return e && e.ifn && r.ifs[e.ifn] ? n2ip(r.ifs[e.ifn].ip) : ''; };
function emit(L, rn, line) { const r = L.R[rn]; if (L.quiet || !r) return; const s = stamp() + line; r.log.push(s); if (r.log.length > 200) r.log.shift(); if (!L.mute) r.out.push(s); }

// Réinitialisation d'une ou de toutes les sessions (clear ip bgp) : dure (la session tombe) ou douce (route refresh)
function clearBgp(L, rn, target, soft) {
  const r = L.R[rn]; if (!r.bgp) return '% BGP not active';
  const ips = target === '*' ? Object.keys(r.bgp.nb) : [target];
  if (target !== '*' && !r.bgp.nb[target]) return `% No such neighbor or address family`;
  r.applied = snap(r);
  if (soft) { compute(L); return ''; }
  for (const ip of ips) {
    const k = rn + '|' + ip; delete L.st.pfx[k]; delete L.st.warn[k]; const old = x => { for (const id of Object.keys(L.st.arr)) if (id.startsWith(x + '|')) delete L.st.arr[id]; }; old(k);
    if (L.st.up[k]) emit(L, rn, `%BGP-5-ADJCHANGE: neighbor ${ip} Down User reset`); delete L.st.up[k];
    const o = owner(L, ip2n(ip));
    if (o && o.bgp) for (const k2 of Object.keys(L.st.up)) { const [on, oip] = k2.split('|'); if (on === o.name && owner(L, ip2n(oip)) === r) { emit(L, o.name, `%BGP-5-ADJCHANGE: neighbor ${oip} Down Peer closed the session`); delete L.st.up[k2]; old(k2); o.applied = snap(o); } }
  }
  compute(L); return '';
}

// ---------------------------------------------------------------- IP SLA et object tracking (au service de verify-availability)
const trkName = t => t.k === 'sla' ? `ip sla ${t.n} ${t.w}` : `interface ${longIf(t.ifn)} ${t.w}`;
function slaUp(L, r, n) { const s = r.sla[n]; if (!s || !s.dst || !s.sched) return false; const i = s.srcIf ? r.ifs[s.srcIf] : null; if (s.srcIf && !ifUp(i)) return false; return ping(L, r.name, s.dst, s.srcIp ?? (i ? i.ip : null)) === '!'; }
function tracks(L) {
  L.c.trk = {};
  for (let it = 0; it < 2; it++) for (const r of Object.values(L.R)) { const o = L.c.trk[r.name] ||= {}; for (const [n, t] of Object.entries(r.trk)) o[n] = t.k === 'sla' ? slaUp(L, r, t.n) : t.w === 'line-protocol' ? lineUp(r.ifs[t.ifn]) : ifUp(r.ifs[t.ifn]); }
}
const trkUp = (L, r, n) => !!(L.c.trk[r.name] || {})[n];

// ---------------------------------------------------------------- policy-based routing
// Next-hop utilisable : sur un réseau directement connecté dont l'interface est up. Aucune vérification au-delà (d'où verify-availability).
const adj = (r, nh) => { const e = baseRib(r).find(x => x.code === 'C' && netOf(nh, x.m) === x.p); return e && r.ifs[e.ifn].ip !== nh ? { gw: nh, ifn: e.ifn } : null; };
const outIf = (r, ifn) => { const i = r.ifs[ifn]; if (ifn === 'Nu0') return { drop: true }; return lineUp(i) ? { ifn } : null; };
function rmPkt(r, e, p) { if (e.macl && !(r.acl[e.macl] ? aclPass(r.acl[e.macl], p, p.cnt) : true)) return false; if (e.mlen && !(p.len >= e.mlen[0] && p.len <= e.mlen[1])) return false; return !(e.mpl || e.mas || e.mcl); }
// Décision pour un paquet : { act: 'pbr' | 'fib', seq, why, gw, ifn }. Ordre des set : next-hop, recursive, interface, default next-hop, default interface.
function pbrDecide(L, r, name, p) {
  const rm = r.rm[name]; if (!rm) return { act: 'fib', why: 'norm' };
  for (const [seq, e] of Object.entries(rm).sort((a, b) => +a[0] - +b[0])) {
    if (!rmPkt(r, e, p)) continue;
    if (e.act === 'deny') return { act: 'fib', seq: +seq, why: 'deny' };
    if (p.cnt) { const h = r.hits[name + '|' + seq] ||= { p: 0, b: 0 }; h.p += p.cnt; h.b += p.cnt * Math.max(60, p.len + 14); }
    const s = e.set, R = L.c.rib[r.name] || [], hit = (x, how) => ({ act: 'pbr', seq: +seq, how, ...x });
    for (const v of (s.va || []).slice().sort((a, b) => a.seq - b.seq)) if (trkUp(L, r, v.trk)) { const x = adj(r, v.ip); if (x) return hit(x, 'verify-availability'); }
    for (const nh of s.nh || []) { const x = adj(r, nh); if (x) return hit(x, 'next-hop'); }
    if (s.rec != null) { const f = lpm(R, s.rec), x = f && !f.null0 && (f.code === 'C' ? adj(r, s.rec) : f.nh != null ? adj(r, f.nh) : null); if (x) return hit(x, 'recursive'); }
    for (const ifn of s.oif || []) { const x = outIf(r, ifn); if (x) return hit(x, 'interface'); }
    const rt = lpm(R, p.dst), expl = rt && !(rt.p === 0 && rt.m === 0);
    if (!expl) { for (const nh of s.dnh || []) { const x = adj(r, nh); if (x) return hit(x, 'default next-hop'); } for (const ifn of s.doif || []) { const x = outIf(r, ifn); if (x) return hit(x, 'default interface'); } }
    return { act: 'fib', seq: +seq, why: 'match', set: Object.keys(s).length > 0 };
  }
  return { act: 'fib', why: 'nomatch' };
}
function pbrDebug(L, r, ifn, p, d) {
  if (!r.dbgP || !p.cnt) return; const s = `IP: s=${n2ip(p.src)} (${ifn ? longIf(ifn) : 'local'}), d=${n2ip(p.dst)}`;
  for (let k = 0; k < Math.min(p.cnt, 5); k++) {
    if (d.act === 'pbr') { emit(L, r.name, `${s}, len ${p.len}, FIB policy match`); emit(L, r.name, `${s}, len ${p.len}, PBR Counted`); emit(L, r.name, `${s},${d.gw != null ? ' g=' + n2ip(d.gw) + ',' : ''} len ${p.len}, FIB policy routed`); }
    else if (d.why === 'match') { emit(L, r.name, `${s}, len ${p.len}, FIB policy match`); emit(L, r.name, `${s}, len ${p.len}, FIB policy rejected - normal forwarding`); }
    else emit(L, r.name, `${s}, len ${p.len}, FIB policy rejected(${d.why === 'deny' ? 'explicit deny' : 'no match'}) - normal forwarding`);
  }
}

// ---------------------------------------------------------------- acheminement, paquet par paquet
function nextGw(L, rn, dst) {
  const e = lpm(L.c.rib[rn] || [], dst); if (!e || e.null0) return null;
  if (e.code === 'C') return { gw: dst, ifn: e.ifn }; if (e.code === 'L') return { gw: dst, self: true };
  let gw = e.nh;
  for (let d = 0; d < 4; d++) { const f = lpm(L.c.rib[rn] || [], gw); if (!f || f.null0) return null; if (f.code === 'C') return { gw, ifn: f.ifn }; if (f.code === 'L') return null; gw = f.nh; }
  return null;
}
// pkt : { src, dst, proto, sp, dp, len } ; cnt(i) : nombre de paquets à compter au i-ième routeur (0 = simple prévision, sans compteur)
function walk(L, rn, pkt, cnt) {
  const hops = []; let cur = rn, inIf = null;
  for (let t = 0; t < 20; t++) {
    const r = L.R[cur], p = { len: 100, proto: 'icmp', ...pkt, cnt: cnt ? cnt(t) : 0 };
    if (inIf && !aclIn(r, r.ifs[inIf], p, p.cnt)) return { ok: false, why: 'U', acl: true, hops };
    if (Object.values(r.ifs).some(i => ifUp(i) && i.ip === p.dst)) return { ok: true, hops };
    const name = inIf ? r.ifs[inIf].pol : r.lpol; let g = null;
    if (name) { const d = pbrDecide(L, r, name, p); pbrDebug(L, r, inIf, p, d); if (d.drop) return { ok: false, why: 'U', hops }; if (d.act === 'pbr') g = d.gw != null ? { gw: d.gw, ifn: d.ifn } : { gw: p.dst, ifn: d.ifn, oif: true }; }
    if (!g) g = nextGw(L, cur, p.dst); if (!g) { const e = lpm(L.c.rib[cur] || [], p.dst); return { ok: false, why: !e || e.null0 ? 'U' : '.', hops }; }
    let nx = owner(L, g.gw);
    if (g.oif && !(nx && Object.values(nx.ifs).some(i => i.ip === g.gw && netOf(i.ip, i.mask) === netOf(r.ifs[g.ifn].ip, i.mask)))) { const i0 = r.ifs[g.ifn]; nx = Object.values(L.R).find(o => o !== r && Object.values(o.ifs).some(i => ifUp(i) && netOf(i.ip, i.mask) === netOf(i0.ip, i0.mask))); if (nx) g.gw = Object.values(nx.ifs).find(i => ifUp(i) && netOf(i.ip, i.mask) === netOf(i0.ip, i0.mask)).ip; }
    if (!nx || nx.name === cur) return { ok: false, why: '.', hops };
    inIf = Object.values(nx.ifs).find(i => i.ip === g.gw).name;
    hops.push({ r: nx.name, ip: g.gw }); cur = nx.name;
  }
  return { ok: false, why: '.', hops, loop: true };
}
const srcFor = (L, rn, dst) => { const g = nextGw(L, rn, dst); return !g ? null : g.self ? dst : L.R[rn].ifs[g.ifn].ip; };
function ping(L, rn, dst, src, n = 0, len = 100) {
  const r = L.R[rn]; if (src == null) { src = srcFor(L, rn, dst); if (src == null) { if (!r.lpol) return 'U'; const i = Object.values(r.ifs).find(ifUp); src = i ? i.ip : 0; } }
  const c = n ? () => n : null, a = walk(L, rn, { src, dst, len }, c); if (!a.ok) return a.why;
  const o = owner(L, dst); if (!o) return '.'; const b = walk(L, o.name, { src: dst, dst: src, len }, c); return b.ok ? '!' : '.';
}
// Traceroute IOS : 3 datagrammes UDP de 28 octets par TTL ; le routeur du rang i relaie ceux dont le TTL le dépasse
function trace(L, rn, dst, src) {
  if (src == null) src = srcFor(L, rn, dst) ?? (Object.values(L.R[rn].ifs).find(ifUp) || { ip: 0 }).ip;
  const p = { src, dst, proto: 'udp', sp: 49200, dp: 33434, len: 28 }, w = walk(L, rn, p), H = w.hops.length + (w.ok ? 0 : 1);
  walk(L, rn, p, i => 3 * Math.max(0, H - i)); return w;
}

// ---------------------------------------------------------------- running-config (texte canonique, sert aussi à write memory)
function runText(r) {
  const o = ['!', 'version 17.12', 'service timestamps log datetime msec', '!', 'hostname ' + r.host, '!'];
  if (r.cnf && r.cnf.newfmt) o.push('ip bgp-community new-format', '!');
  for (const i of Object.values(r.ifs)) o.push('interface ' + longIf(i.name), ...(i.desc ? [' description ' + i.desc] : []), i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address', ...(i.acg ? [` ip access-group ${i.acg} in`] : []), ...(i.pol ? [' ip policy route-map ' + i.pol] : []), ...(i.shut ? [' shutdown'] : []), '!');
  for (const [n, t] of Object.entries(r.trk)) o.splice(o.indexOf('interface ' + longIf(Object.keys(r.ifs)[0])), 0, `track ${n} ${trkName(t)}`, '!');
  const b = r.bgp;
  if (b) {
    o.push('router bgp ' + b.asn); if (b.rid != null) o.push(' bgp router-id ' + n2ip(b.rid)); o.push(' bgp log-neighbor-changes');
    if (b.acm) o.push(' bgp always-compare-med'); if (b.det) o.push(' bgp deterministic-med'); if (b.noV4) o.push(' no bgp default ipv4-unicast'); if (b.deflp !== 100) o.push(' bgp default local-preference ' + b.deflp);
    if (b.asIgn) o.push(' bgp bestpath as-path ignore'); if (b.relax) o.push(' bgp bestpath as-path multipath-relax'); if (b.crid) o.push(' bgp bestpath compare-routerid'); if (b.maw) o.push(' bgp bestpath med missing-as-worst');
    const af = b.af || b.noV4, body = [];
    for (const n of b.nets) body.push(` network ${n2ip(n.p)} mask ${n2ip(n.m)}`);
    for (const g of b.aggs) body.push(` aggregate-address ${n2ip(g.p)} ${n2ip(g.m)}${g.so ? ' summary-only' : ''}`);
    for (const k of Object.keys(b.redist)) body.push(' redistribute ' + k);
    const ses = [];
    if ((b.ka ?? 60) !== 60 || (b.hold ?? 180) !== 180) ses.push(` timers bgp ${b.ka} ${b.hold}`);
    for (const [g, n] of Object.entries(b.pg || {})) { ses.push(` neighbor ${g} peer-group`); nbSess(ses, g, n); nbAf(body, g, n); }
    for (const [ip, n] of Object.entries(b.nb)) {
      if (n.pg) { if (n.ras != null && n.ras !== (b.pg[n.pg] || {}).ras) ses.push(` neighbor ${ip} remote-as ${n.ras}`); ses.push(` neighbor ${ip} peer-group ${n.pg}`); nbSess(ses, ip, { ...n, ras: null }); } else nbSess(ses, ip, n);
      if (af && afOn(b, nbE(b, ip))) body.push(` neighbor ${ip} activate`); if (n.act === false && !b.noV4) body.push(` no neighbor ${ip} activate`);
      nbAf(body, ip, n);
    }
    if (b.mpaths > 1) body.push(' maximum-paths ' + b.mpaths);
    if (af) o.push(...ses, ' !', ' address-family ipv4', ...body.map(x => ' ' + x), ' exit-address-family'); else o.push(...body.filter(x => /^ (network|aggregate|redist)/.test(x)), ...ses.flatMap(x => { const m = /^ neighbor (\S+) (remote-as|peer-group)/.exec(x); return m ? ['\0' + m[1], x] : [x]; }).reduce((acc, x) => { if (x[0] === '\0') { flush(acc, x.slice(1)); return acc; } acc.push(x); return acc; }, []), ...flushEnd());
    o.push('!');
    function flush(acc, ip) { if (flush.cur && flush.cur !== ip) acc.push(...body.filter(x => x.startsWith(` neighbor ${flush.cur} `) || x.startsWith(` no neighbor ${flush.cur} `))); flush.cur = ip; }
    function flushEnd() { const l = flush.cur ? body.filter(x => x.startsWith(` neighbor ${flush.cur} `) || x.startsWith(` no neighbor ${flush.cur} `)) : []; return [...l, ...body.filter(x => x.startsWith(' maximum-paths'))]; }
  }
  return tailText(r, o);
}
function nbSess(o, ip, n) { // réglages de session
  if (n.ras != null) o.push(` neighbor ${ip} remote-as ${n.ras}`); if (n.desc) o.push(` neighbor ${ip} description ${n.desc}`); if (n.pwd) o.push(` neighbor ${ip} password ${n.pwd}`); if (n.dcc) o.push(` neighbor ${ip} disable-connected-check`);
  if (n.us) o.push(` neighbor ${ip} update-source ${longIf(n.us)}`); if (n.mh) o.push(` neighbor ${ip} ebgp-multihop ${n.mh}`); if (n.ttl) o.push(` neighbor ${ip} ttl-security hops ${n.ttl}`);
  if (n.ka != null) o.push(` neighbor ${ip} timers ${n.ka} ${n.hold}`); if (n.shut) o.push(` neighbor ${ip} shutdown`);
}
function nbAf(o, ip, n) { // réglages de la famille d'adresses IPv4
  if (n.rrc) o.push(` neighbor ${ip} route-reflector-client`);
  if (n.nhs) o.push(` neighbor ${ip} next-hop-self`); if (n.defOrig) o.push(` neighbor ${ip} default-originate`); if (n.sc) o.push(` neighbor ${ip} send-community${n.sc === 'standard' ? '' : ' ' + n.sc}`);
  if (n.sri) o.push(` neighbor ${ip} soft-reconfiguration inbound`); if (n.wt != null) o.push(` neighbor ${ip} weight ${n.wt}`);
  if (n.maxp) o.push(` neighbor ${ip} maximum-prefix ${n.maxp.n}${n.maxp.thr && n.maxp.thr !== 75 ? ' ' + n.maxp.thr : ''}${n.maxp.wo ? ' warning-only' : ''}${n.maxp.rs ? ' restart ' + n.maxp.rs : ''}`);
  if (n.rpa) o.push(` neighbor ${ip} remove-private-as`); if (n.aai) o.push(` neighbor ${ip} allowas-in${n.aai !== 3 ? ' ' + n.aai : ''}`);
  for (const [f, w, d] of [['plIn', 'prefix-list', 'in'], ['plOut', 'prefix-list', 'out'], ['flIn', 'filter-list', 'in'], ['flOut', 'filter-list', 'out'], ['rmIn', 'route-map', 'in'], ['rmOut', 'route-map', 'out']]) if (n[f]) o.push(` neighbor ${ip} ${w} ${n[f]} ${d}`);
}
const PORTN = { 80: 'www', 443: '443', 179: 'bgp', 53: 'domain', 22: '22', 23: 'telnet', 25: 'smtp', 514: 'syslog', 123: 'ntp', 161: 'snmp' };
const adT = x => x.wc === 0xFFFFFFFF ? 'any' : x.wc === 0 ? 'host ' + n2ip(x.ip) : `${n2ip(x.ip)} ${n2ip(x.wc)}`;
const ptT = x => !x ? '' : ` ${x.op} ${PORTN[x.v] || x.v}${x.op === 'range' ? ' ' + (PORTN[x.w] || x.w) : ''}`;
const aclText = (x, std) => std ? `${x.act} ${x.s.wc === 0 ? n2ip(x.s.ip) : adT(x.s)}` : `${x.act} ${x.proto} ${adT(x.s)}${ptT(x.sp)} ${adT(x.d)}${ptT(x.dp)}${x.est ? ' established' : ''}`;
function tailText(r, o) {
  if (r.lpol) o.push('ip local policy route-map ' + r.lpol);
  for (const s of r.routes) o.push(`ip route ${n2ip(s.p)} ${n2ip(s.m)} ${s.ifn ? longIf(s.ifn) : n2ip(s.nh)}`);
  if (Object.keys(r.acl).length) o.push('!');
  for (const [n, a] of Object.entries(r.acl)) { o.push(`ip access-list ${a.std ? 'standard' : 'extended'} ${n}`); for (const x of a.e) o.push(` ${x.seq} ${aclText(x, a.std)}`); }
  if (Object.keys(r.acl).length) o.push('!');
  for (const [n, s] of Object.entries(r.sla)) { o.push(`ip sla ${n}`); if (s.dst != null) { o.push(` icmp-echo ${n2ip(s.dst)}${s.srcIf ? ' source-interface ' + longIf(s.srcIf) : s.srcIp != null ? ' source-ip ' + n2ip(s.srcIp) : ''}`); if (s.freq !== 60) o.push(`  frequency ${s.freq}`); } if (s.sched) o.push(`ip sla schedule ${n} life forever start-time now`); }
  for (const [n, l] of Object.entries(r.aspl)) for (const e of l) o.push(`ip as-path access-list ${n} ${e.act} ${e.re}`);
  for (const [n, l] of Object.entries(r.cl || {})) for (const e of l) o.push(`ip community-list ${/^\d+$/.test(n) ? n : 'standard ' + n} ${e.act} ${e.vals.map(v => commStr(v, r.cnf && r.cnf.newfmt)).join(' ')}`);
  for (const [n, l] of Object.entries(r.pl)) for (const e of l.slice().sort((a, b) => a.seq - b.seq)) o.push(`ip prefix-list ${n} seq ${e.seq} ${e.act} ${n2ip(e.p)}/${e.len}${e.ge != null ? ' ge ' + e.ge : ''}${e.le != null ? ' le ' + e.le : ''}`);
  for (const [n, m] of Object.entries(r.rm)) for (const [s, e] of Object.entries(m).sort((x, y) => +x[0] - +y[0])) {
    o.push('!', `route-map ${n} ${e.act} ${s}`);
    if (e.desc) o.push(' description ' + e.desc); if (e.macl) o.push(' match ip address ' + e.macl); if (e.mlen) o.push(` match length ${e.mlen[0]} ${e.mlen[1]}`);
    if (e.mpl) o.push(' match ip address prefix-list ' + e.mpl); if (e.mas) o.push(' match as-path ' + e.mas); if (e.mcl) o.push(' match community ' + e.mcl);
    if (e.set.lp != null) o.push(' set local-preference ' + e.set.lp); if (e.set.med != null) o.push(' set metric ' + e.set.med); if (e.set.weight != null) o.push(' set weight ' + e.set.weight);
    for (const v of e.set.va || []) o.push(` set ip next-hop verify-availability ${n2ip(v.ip)} ${v.seq} track ${v.trk}`); if (e.set.nh) o.push(' set ip next-hop ' + e.set.nh.map(n2ip).join(' ')); if (e.set.rec != null) o.push(' set ip next-hop recursive ' + n2ip(e.set.rec));
    if (e.set.oif) o.push(' set interface ' + e.set.oif.map(longIf).join(' ')); if (e.set.dnh) o.push(' set ip default next-hop ' + e.set.dnh.map(n2ip).join(' ')); if (e.set.doif) o.push(' set default interface ' + e.set.doif.map(longIf).join(' '));
    if (e.set.prec != null) o.push(' set ip precedence ' + e.set.prec); if (e.set.dscp != null) o.push(' set ip dscp ' + e.set.dscp); if (e.set.ori) o.push(' set origin ' + { i: 'igp', '?': 'incomplete' }[e.set.ori]);
    if (e.set.prep) o.push(' set as-path prepend ' + e.set.prep.join(' '));
    if (e.set.cm) o.push(' set community ' + (e.set.cm.none ? 'none' : e.set.cm.vals.map(v => commStr(v, true)).join(' ') + (e.set.cm.add ? ' additive' : '')));
  }
  o.push('!', 'end');
  return o.join('\n');
}
const saved = r => r.startup === runText(r) && r.startup !== r.init;

// ---------------------------------------------------------------- API des objectifs (c(L, api))
const api = {
  est: (L, a, b) => { const A = L.R[a]; if (!A || !A.bgp) return false; return Object.values(L.c.sess[a] || {}).some(s => s.st === 'Established' && s.B === b); },
  best: (L, rn, pfx) => (L.c.best[rn] || {})[pfx] || null,
  paths: (L, rn, pfx) => ((L.c.tbl[rn] || {})[pfx] || {}).list || [],
  rib: (L, rn, pfx) => (L.c.rib[rn] || []).find(e => pk(e.p, e.m) === pfx) || null,
  ping: (L, rn, dst, src) => ping(L, rn, ip2n(dst), src ? ip2n(src) : null) === '!',
  R: (L, rn) => L.R[rn], n2ip, ip2n, pk,
  nb: (L, rn, ip) => ((L.R[rn] || {}).bgp || { nb: {} }).nb[ip] || null,
  sess: (L, rn, ip) => (L.c.sess[rn] || {})[ip] || null,
  saved: (L, rn) => !!L.R[rn] && saved(L.R[rn]),
  // chemin suivi par un paquet : liste des routeurs traversés (vide si perdu), sans toucher aux compteurs
  path: (L, rn, src, dst, x = {}) => { const w = walk(L, rn, { src: ip2n(src), dst: ip2n(dst), ...x }); return w.ok ? w.hops.map(h => h.r) : []; },
  // et si… : applique f à une copie du réseau, recalcule, et renvoie cette copie (le réseau de l'apprenant n'est pas modifié)
  whatIf: (L, f) => { const M = restore(L.spec, snapshot(L)); M.mute = true; f(M); compute(M); return M; },
  hits: (L, rn, name) => Object.entries(L.R[rn].hits).filter(([k]) => k.split('|')[0] === name).reduce((a, [, h]) => a + h.p, 0),
  trkUp: (L, rn, n) => trkUp(L, L.R[rn], n),
  adv: (L, rn, ip) => L.c.adv[rn + '|' + ip] || [],
  rcvd: (L, rn, ip) => L.c.cnt[rn + '|' + ip] || 0,
};

Object.assign(NS, {
  ip2n, n2ip, bits, validMask, len2mask, netOf, pk, pad, lpad, hms, normIf, longIf, clone, parsePfx, parseComm, commStr, WK,
  mkIf, mkR, mkBgp, snap, nbE, afOn, isPrivAs, plFirst, createLab, snapshot, restore, baseRib, lpm, owner, rid, ifUp, lineUp, plMatch, asplMatch, clMatch,
  aclEnt, aclPass, aclText, better, elect, medOf, compute, tick, emit, debugFsm, clearBgp, trkName, slaUp, trkUp, pbrDecide, nextGw, walk, ping, trace, runText, saved, api, cfgDiff, cfgReplace,
});
})(typeof window !== 'undefined' ? window : globalThis);

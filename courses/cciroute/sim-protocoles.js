/* Uptime — cours CCIE « Plusieurs tables, plusieurs protocoles » : les protocoles, par table, et leur équilibre.
   Une instance = un protocole dans une table (routeur, VRF, famille). Le calcul tourne en boucle, un routeur à la fois :
     injections -> protocoles -> fuites BGP -> tables -> nouvelles injections, jusqu'à ce que plus rien ne bouge.
   Les injections du dernier équilibre sont gardées (L.st.inj) : une route fantôme entretenue par une boucle survit à son origine. */
(function (G) {
'use strict';
const NS = G.CRT, { ip2n, n2ip, bits, netOf, isLL, netA, ad, N, kOf, pk, inPfx, cmpA, full, hash, now, stamp, longIf, isLo, isSub, isVasi, llOf, lineUp, v6on, ifUp, addrs, ifA, mtuOf, peerIf, onLink, hasIp, wcHit, aclPass, aclRoute, plRoute, rmEval, dlOk, kcOk, kcSend, tid, vrfs, tabsOf, ribOf, lpm, connOf, walk, trkUp, tracks, trkName, emit } = NS;

// ================================================================ instances de routage
const srcOf = o => o.kind === 'ospf' ? 'ospf ' + o.pid : o.kind === 'eigrp' ? 'eigrp ' + o.as : 'bgp ' + o.asn;
const insts = r => [...r.osp, ...Object.values(r.o3).flatMap(q => Object.values(q.afs)), ...Object.values(r.eig).flatMap(E => Object.values(E.afs)), ...(r.bgp ? Object.values(r.bgp.afs) : [])];
const iid = (rn, o) => [rn, srcOf(o), o.vrf, o.f].join('|');
const autoRid = (r, v) => { const l = Object.values(r.ifs).filter(i => i.vrf === v && ifUp(i)), lo = l.filter(i => isLo(i.name)), s = lo.length ? lo : l; return s.length ? Math.max(...s.map(i => i.ip)) : null; };
const ridOf = (r, o) => o.rid ?? autoRid(r, o.vrf);
const bRid = (r, o) => o.rid ?? (o.vrf && r.bgp.vauto ? autoRid(r, o.vrf) : null) ?? r.bgp.rid ?? autoRid(r, '') ?? (o.vrf ? autoRid(r, o.vrf) : null);

// ================================================================ OSPFv2 et OSPFv3 : interfaces, voisinages
function osIf(r, i) { // processus OSPFv2 d'une interface : commande d'interface d'abord, sinon network le plus précis
  if (i.ip == null) return null; if (i.os.pid != null) { const p = r.osp.find(o => o.pid === i.os.pid); return p && p.vrf === i.vrf ? { p, area: i.os.area } : null; }
  for (const p of r.osp) if (p.vrf === i.vrf) { const n = p.nets.slice().sort((a, b) => bits(a.wc) - bits(b.wc)).find(x => wcHit({ ip: x.p, wc: x.wc }, i.ip)); if (n) return { p, area: n.area }; } return null;
}
const o3If = (r, i) => { if (!v6on(i) || i.o3.pid == null) return null; const q = r.o3[i.o3.pid], p = q && q.afs[i.vrf]; return p ? { p, area: i.o3.area } : null; };
const osOf = (i, f) => f === 6 ? i.o3 : i.os, osMember = (r, i, f) => f === 6 ? o3If(r, i) : osIf(r, i);
const osPass = (p, ifn) => p.passDef ? !p.act.includes(ifn) : p.pass.includes(ifn);
const osCost = (i, o = i.os) => o.cost ?? (isLo(i.name) ? 1 : Math.max(1, Math.floor(100000 / (i.bw || 1000000))));
const osType = (i, o = i.os) => isLo(i.name) ? 'LOOPBACK' : o.net === 'p2p' ? 'POINT_TO_POINT' : 'BROADCAST';
const osHello = (i, o = i.os) => o.hello ?? 10, osDead = (i, o = i.os) => o.dead ?? osHello(i, o) * 4;
// Authentification d'une interface OSPF : { t: 0 | 1 | 2 | 'kc' }. L'interface l'emporte sur l'area.
function osAuth(i, o, area, f) { const s = osOf(i, f), a = s.auth ?? (f === 4 ? o.aauth[area] : null) ?? null; if (s.kc && a === 'kc') return { t: 'kc', kc: s.kc, pr: f === 6 ? 'o3' : 'ospf' }; if (a === 'md') return { t: 2, keys: s.keys }; if (a === 'text') return { t: 1, txt: s.txt }; return { t: 0 }; }
function osAuthOk(L, r, a, q, b) { // null si tout va bien, sinon le motif que montre « debug ip ospf adj » ('' : seul l'autre bout refuse, rien à montrer ici)
  const ty = x => x.t === 'kc' ? 2 : x.t; if (ty(a) !== ty(b)) return `Mismatched Authentication type. Input packet specified type ${ty(b)}, we use type ${ty(a)}`; if (a.t === 0) return null; if (a.t === 1) return a.txt === b.txt ? null : 'Mismatched Authentication Key - Clear Text';
  const ks = x => Object.keys(x.keys).length ? x.keys : { 0: '' }, send = (R, x) => x.t === 'kc' ? [kcSend(L, R, x.kc, x.pr)].filter(Boolean) : Object.entries(ks(x)).map(([id, str]) => ({ id: +id, str, alg: 'md5' })), acc = (R, x, k) => x.t === 'kc' ? NS.kcAcc(L, R, x.kc, k) || (k.alg === 'md5' && NS.kcAcc(L, R, x.kc, { ...k, alg: null })) : k.alg !== 'md5' && k.alg ? false : ks(x)[k.id] === k.str; // sans clé configurée : clé 0, vide
  const A = send(r, a), B = send(q, b); if (!A.length) return 'No valid authentication send key is available on interface'; if (B.some(k => acc(r, a, k))) return A.some(k => acc(q, b, k)) ? null : ''; const k = B[0]; return k ? `Mismatched Authentication Key - ${a.t === 'kc' ? 'Invalid cryptographic authentication Key ID' : 'Message Digest Key'} ${k.id}` : 'Mismatched Authentication type. Input packet specified type 0, we use type 2';
}
const MC6 = (q, i, proto) => ({ src: llOf(q.r.name, q.i.name), dst: N('ff02::5'), proto });
const MC = (i, q, proto, d) => ({ src: q.i.ip, dst: ip2n(d), proto });
function osScan(L) { // nœuds, puis voisinages dans les deux sens
  const nodes = {}, on = {}, adj = [], errs = [], dbg = [];
  for (const r of Object.values(L.R)) for (const o of insts(r)) if (o.kind === 'ospf') { const rid = ridOf(r, o); if (rid == null) { errs.push({ rn: r.name, m: `%OSPF-4-NORTRID: OSPF process ${o.pid} failed to allocate unique router-id and cannot start` }); continue; } nodes[iid(r.name, o)] = { id: iid(r.name, o), r, rn: r.name, o, f: o.f, rid, ifs: [], areas: new Set() }; }
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) for (const f of [4, 6]) { const m = osMember(r, i, f); if (!m || !ifUp(i, f)) continue; const n = nodes[iid(r.name, m.p)]; if (!n) continue; const area = String(m.area), x = { n, i, ifn: i.name, area, cost: osCost(i, osOf(i, f)), pas: osPass(m.p, i.name), nb: [] }; n.ifs.push(x); n.areas.add(area); on[[r.name, i.name, f].join('|')] = x; }
  for (const [k, x] of Object.entries(on)) {
    const { n, i } = x, f = n.f, r = n.r, c = osOf(i, f), name = longIf(i.name); if (isLo(i.name) || x.pas) continue; const au = osAuth(i, n.o, x.area, f), q = peerIf(L, r.name, i.name), y = q && on[[q.r.name, q.i.name, f].join('|')]; if (au.t === 'kc' && f === 4 && kcSend(L, r, au.kc, 'ospf')?.old) errs.push({ rn: r.name, m: `%OSPF-5-LASTKEYEXP: The last key has expired for interface ${name}, packets sent using last valid key.` }); if (!y || y.pas) continue;
    const d = osOf(q.i, f), him = f === 6 ? f6s(llOf(q.r.name, q.i.name)) : n2ip(q.i.ip), pfx = f === 6 ? 'OSPFv3' : 'OSPF', say = t => dbg.push({ rn: r.name, m: `${pfx}-${n.o.pid} ADJ   ${i.name}: ${t}` });
    if (f === 4 && (!aclPass(r, i.acg, MC(i, q, 'ospf', '224.0.0.5')) || !aclPass(q.r, q.i.acg, MC(q.i, { i }, 'ospf', '224.0.0.5')))) continue;
    if (f === 6 && (!aclPass(r, i.acg6, MC6(q, i, '89')) || !aclPass(q.r, q.i.acg6, MC6({ r, i }, q.i, '89')))) continue;
    if (f === 4 && osType(i) === 'BROADCAST' && (i.mask !== q.i.mask || netOf(i.ip, i.mask) !== netOf(q.i.ip, q.i.mask))) { say(`Mismatched hello parameters from ${him}`); continue; }
    if (x.area !== y.area) { errs.push({ rn: r.name, m: `%${pfx}-4-${f === 6 ? 'AREA_MISMATCH: Received packet with incorrect area' : 'ERRRCV: Received invalid packet: mismatched area ID'} from ${him}, ${name}` }); continue; }
    if (osHello(i, c) !== osHello(q.i, d) || osDead(i, c) !== osDead(q.i, d)) { say(`Mismatched hello parameters from ${him}`); say(`Dead R ${osDead(q.i, d)} C ${osDead(i, c)}, Hello R ${osHello(q.i, d)} C ${osHello(i, c)}${f === 4 ? ` Mask R ${n2ip(q.i.mask)} C ${n2ip(i.mask)}` : ''}`); continue; }
    if (n.rid === y.n.rid) { errs.push({ rn: r.name, m: `%${pfx}-4-DUP_RTRID_NBR: ${pfx} detected duplicate router-id ${n2ip(n.rid)} from ${him} on interface ${name}` }); continue; }
    const why = osAuthOk(L, r, osAuth(i, n.o, x.area, f), q.r, osAuth(q.i, y.n.o, y.area, f)); if (why != null) { if (why) say(`Rcv pkt from ${him}, ${name} : ${why}`); continue; }
    const m1 = mtuOf(r, i, f), m2 = mtuOf(q.r, q.i, f), stuck = m1 !== m2 && !(m1 < m2 ? c : d).mi, j = { pr: f === 6 ? 'o3' : 'ospf', a: r.name, ai: i.name, vrf: i.vrf, f, pid: n.o.pid, b: q.r.name, bi: q.i.name, bvrf: q.i.vrf, bpid: y.n.o.pid, area: x.area, rid: y.n.rid, ip: f === 6 ? llOf(q.r.name, q.i.name) : q.i.ip, use: osType(i, c) === osType(q.i, d), hold: osDead(i, c) * 1000, st: 'FULL' };
    if (stuck) { j.st = m1 < m2 ? 'EXSTART' : 'EXCHANGE'; if (m1 < m2) say(`Nbr ${n2ip(y.n.rid)} has larger interface MTU`); } adj.push(j);
  }
  return { nodes, on, adj, errs, dbg };
}
const f6s = n => NS.f6(n);

// ================================================================ OSPF : SPF par aire, routes inter-aires, externes
function osTree(n, area) {
  const D = new Map([[n, 0]]), H = new Map([[n, []]]), done = new Set();
  for (;;) {
    let u = null; for (const k of D.keys()) if (!done.has(k) && (!u || D.get(k) < D.get(u))) u = k; if (!u) break; done.add(u);
    for (const x of u.ifs) if (x.area === area) for (const { y, ip } of x.nb) { const v = y.n, d = D.get(u) + x.cost, h = u === n ? [{ ifn: x.ifn, via: ip }] : H.get(u); if (done.has(v)) continue; if (!D.has(v) || d < D.get(v)) { D.set(v, d); H.set(v, h.slice()); } else if (d === D.get(v)) joinNh(H.get(v), h); }
  }
  const intra = {}; for (const [v, d] of D) for (const x of v.ifs) if (x.area === area) for (const { a, l } of addrs(x.i, v.f)) {
    const lo = isLo(x.ifn) && osOf(x.i, v.f).net !== 'p2p', L_ = lo ? full(v.f) : l, k = kOf(a, L_), c = d + (lo && v.f === 6 ? 0 : x.cost), e = intra[k]; if (!e || c < e.cost) intra[k] = { k, cost: c, nh: H.get(v).slice(), dir: v === n, rid: v.rid }; else if (c === e.cost && !e.dir) joinNh(e.nh, H.get(v)); }
  return { D, H, intra };
}
function joinNh(a, b, max = 16) { for (const h of b) if (a.length < max && !a.some(z => z.ifn === h.ifn && z.via === h.via)) a.push(h); return a; }
const DTAG = asn => asn <= 65535 ? (0xD0000000 + asn) >>> 0 : 0; // domain tag posé par la redistribution BGP -> OSPF dans une VRF
function osSolve(L, S, inj, hasDef) {
  const out = { rt: {}, t5: [], t3: [] }, NN = Object.values(S.nodes), abr = NN.filter(n => n.abr);
  const flt = (n, area, dir, k) => { const g = n.o.fl.find(z => z.area === area && z.dir === dir), P = pk(k); return !g || plRoute(n.r, g.name, P); };
  for (const n of abr) for (const X of n.areas) if (X !== '0') for (const [k, e] of Object.entries(n.t[X].intra)) if (flt(n, X, 'out', k) && flt(n, '0', 'in', k)) out.t3.push({ k, cost: e.cost, area: '0', n });
  for (const n of abr) {
    const inter = {}; for (const e of out.t3) if (e.area === '0' && e.n !== n && n.t['0'].D.has(e.n)) { const c = n.t['0'].D.get(e.n) + e.cost; if (!inter[e.k] || c < inter[e.k].cost) inter[e.k] = { k: e.k, cost: c }; }
    for (const Y of n.areas) if (Y !== '0') { const it = {}; for (const e of [...Object.values(n.t['0'].intra), ...Object.values(inter), ...[...n.areas].filter(z => z !== '0' && z !== Y).flatMap(z => Object.values(n.t[z].intra))]) if (!n.t[Y].intra[e.k] && (!it[e.k] || e.cost < it[e.k].cost)) it[e.k] = e; for (const e of Object.values(it)) if (flt(n, '0', 'out', e.k) && flt(n, Y, 'in', e.k)) out.t3.push({ k: e.k, cost: e.cost, area: Y, n }); }
  }
  for (const n of NN) {
    const o = n.o, zero = n.f === 6 ? '::/0' : '0.0.0.0/0'; let list = Object.values(inj[n.id] || {}); if (o.defO && (o.defO === 'always' || hasDef(n))) list = list.concat({ k: zero, metric: 1, mt: 2, tag: n.f === 6 ? 0 : o.pid });
    const cov = new Set(); for (const s of o.sums) { const P = pk(s.k), c = list.filter(e => { const q = pk(e.k); return q.len >= P.len && q.len && netA(q.a, P.len) === P.a; }); s.on = c.length; if (!c.length) continue; c.forEach(e => cov.add(e)); if (!s.no) out.t5.push({ k: s.k, metric: Math.min(...c.map(e => e.metric)), mt: Math.max(...c.map(e => e.mt)), tag: s.tag || 0, n }); }
    for (const e of list) if (!cov.has(e)) out.t5.push({ ...e, dn: !!o.vrf && !!e.from && e.from.src.startsWith('bgp'), n }); n.asbr = list.length > 0 || Object.keys(o.redist).length > 0 || !!o.defO;
  }
  const toNode = (n, s) => { let b = null; for (const X of n.areas) { const d = n.t[X].D.get(s); if (d != null && (!b || d < b.c)) b = { c: d, nh: n.t[X].H.get(s) }; } if (b) return b; const far = a => { let m = null; for (const X of a.areas) { const d = a.t[X].D.get(s); if (d != null && (m == null || d < m)) m = d; } return m; };
    for (const X of n.abr ? ['0'] : n.areas) for (const a of abr) { const d = n.t[X].D.get(a); if (a === n || d == null) continue; let g = far(a); if (g == null && X !== '0') for (const q of abr) { const u = a.t['0'].D.get(q), h = far(q); if (u != null && h != null && (g == null || u + h < g)) g = u + h; } if (g != null && (!b || d + g < b.c)) b = { c: d + g, nh: n.t[X].H.get(a) }; } return b; };
  for (const n of NN) {
    const best = {}, o = n.o, six = n.f === 6, own = new Set(n.ifs.flatMap(x => addrs(x.i, n.f).map(z => kOf(z.a, z.l)))), put = e => { if (!e.nh || !e.nh.length || own.has(e.k)) return; const c = best[e.k], A = [e.rank, e.cost, e.fwd || 0], B = c && [c.rank, c.cost, c.fwd || 0], j = B ? A.findIndex((z, i) => z !== B[i]) : 0; if (!c || (j >= 0 && A[j] < B[j])) best[e.k] = { ...e, nh: e.nh.slice(0, o.maxPaths) }; else if (j < 0) joinNh(c.nh, e.nh, o.maxPaths); };
    for (const X of n.areas) for (const e of Object.values(n.t[X].intra)) if (!e.dir) put({ ...e, code: 'O', rank: 1, area: X, ad: o.ad.intra, types: ['internal'] });
    for (const e of out.t3) if ((n.abr ? e.area === '0' : n.areas.has(e.area)) && e.n !== n) { const d = n.t[e.area]?.D.get(e.n); if (d != null) put({ k: e.k, cost: d + e.cost, nh: n.t[e.area].H.get(e.n), code: six ? 'OI' : 'O IA', rank: 2, area: e.area, ad: o.ad.inter, rid: e.n.rid, types: ['internal'] }); }
    for (const e of out.t5) { if (e.n === n) continue;
      if (o.vrf && !o.lite && (e.dn || (!six && n.r.bgp && e.tag && e.tag === DTAG(n.r.bgp.as)))) continue; // contrôles d'un PE : bit DN et domain tag
      const g = toNode(n, e.n); if (g) put({ k: e.k, nh: g.nh, tag: e.tag, rid: e.n.rid, ad: o.ad.ext, types: ['external', 'type-' + e.mt], ...(e.mt === 1 ? { cost: g.c + e.metric, code: six ? 'OE1' : 'O E1', rank: 3 } : { cost: e.metric, fwd: g.c, code: six ? 'OE2' : 'O E2', rank: 4 }) }); }
    const src = srcOf(o), rt = out.rt[n.id] = []; for (const e of Object.values(best)) {
      const P = pk(e.k); let A = e.ad; for (const d of o.dist) if (wcHit({ ip: d.ip, wc: d.wc }, e.rid) && (!d.acl || (n.f === 4 ? aclRoute(n.r, d.acl, P) : plRoute(n.r, d.acl, P)))) A = d.ad;
      if (!dlOk(n.r, o, 'in', e.nh[0].ifn, null, { ...P, tag: e.tag, metric: e.cost, types: e.types, src })) continue; // filtre la table, jamais les LSA
      for (const h of e.nh) rt.push({ ...P, host: undefined, code: e.code, src, ad: A, met: e.cost, tag: e.tag || 0, via: h.via, ifn: h.ifn, rid: e.rid, fwd: e.fwd, types: e.types, area: e.area }); }
    for (const s of o.sums) if (s.on && !s.no) rt.push({ ...pk(s.k), host: undefined, code: 'O', src, ad: 254, met: 0, tag: 0, ifn: 'Nu0', types: ['internal'] });
  }
  return out;
}

// ================================================================ EIGRP named mode (métriques larges)
const eCfg = (o, ifn) => ({ ...(o.ifs.default || {}), ...(o.ifs[ifn] || {}) });
const eHello = (o, ifn) => eCfg(o, ifn).hello ?? 5, eHold = (o, ifn) => eCfg(o, ifn).hold ?? 15;
const eIf = (r, i, f) => { for (const E of Object.values(r.eig)) for (const o of Object.values(E.afs)) if (o.f === f && o.vrf === i.vrf && ifUp(i, f) && !eCfg(o, i.name).shut && (f === 6 || o.nets.some(n => wcHit({ ip: n.p, wc: n.wc }, i.ip)))) return o; return null; };
const eBw = i => i.bw || (isLo(i.name) ? 8000000 : 1000000), ePs = i => i.dly != null ? i.dly * 1e7 : isLo(i.name) ? 1250000 : 10000000; // kbit/s, picosecondes
const eMetric = v => Math.floor(1e7 * 65536 / v.bw) + Math.floor(v.dly * 65536 / 1e6), eRib = m => Math.floor(m / 128);
const eAuthBad = (L, r, a, q, b) => { const m = x => x.amode || null; if (m(a) !== m(b)) return true; if (!m(a)) return false; if (a.amode === 'sha') return a.apw !== b.apw; return !kcOk(L, r, a.akc, q, b.akc); };
function eigScan(L) {
  const nodes = {}, on = {}, adj = [], errs = [], dbg = [];
  for (const r of Object.values(L.R)) for (const o of insts(r)) if (o.kind === 'eigrp') { const rid = ridOf(r, o); if (rid == null || o.shut) continue; nodes[iid(r.name, o)] = { id: iid(r.name, o), r, rn: r.name, o, f: o.f, rid, ifs: [] }; }
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) for (const f of [4, 6]) { const o = eIf(r, i, f), n = o && nodes[iid(r.name, o)]; if (!n) continue; const x = { n, i, ifn: i.name, c: eCfg(o, i.name), bw: eBw(i), dly: ePs(i), nb: [] }; n.ifs.push(x); on[[r.name, i.name, f].join('|')] = x; }
  for (const x of Object.values(on)) {
    const { n, i, c } = x, r = n.r, f = n.f; if (isLo(i.name) || c.pas) continue; const q = peerIf(L, r.name, i.name), y = q && on[[q.r.name, q.i.name, f].join('|')]; if (!y || y.c.pas || y.n.o.as !== n.o.as) continue; const ip = f === 6 ? llOf(q.r.name, q.i.name) : q.i.ip, who = `EIGRP-IPv${f} ${n.o.as}: Neighbor ${ad(ip)} (${longIf(i.name)})`;
    if (f === 4 && (!onLink(i, q.i.ip) || !onLink(q.i, i.ip))) { errs.push({ rn: r.name, m: `%DUAL-6-NBRINFO: ${who} is blocked: not on common subnet (${n2ip(i.ip)}/${bits(i.mask)})` }); continue; }
    if (f === 4 && (!aclPass(r, i.acg, MC(i, q, 'eigrp', '224.0.0.10')) || !aclPass(q.r, q.i.acg, MC(q.i, { i }, 'eigrp', '224.0.0.10')))) continue;
    if (f === 6 && (!aclPass(r, i.acg6, MC6(q, i, '88')) || !aclPass(q.r, q.i.acg6, MC6({ r, i }, q.i, '88')))) continue;
    if (eAuthBad(L, r, c, q.r, y.c)) { dbg.push({ rn: r.name, m: `EIGRP: ${i.name}: ignored packet from ${ad(ip)}, opcode = 5 (${!y.c.amode ? 'missing authentication' : !c.amode ? 'authentication off' : 'invalid authentication'})`, k: 'e' }); errs.push({ rn: r.name, m: `%DUAL-5-NBRCHANGE: ${who} is down: Auth failure`, late: 1 }); continue; }
    adj.push({ pr: 'eig', a: r.name, ai: i.name, vrf: i.vrf, f, as: n.o.as, b: q.r.name, bi: q.i.name, bvrf: q.i.vrf, ip, hold: eHold(y.n.o, q.i.name) * 1000, st: 'FULL', use: true });
  }
  return { nodes, on, adj, errs, dbg };
}
const eCtx = (e, o) => ({ ...pk(e.k), tag: e.vec.ext ? e.vec.ext.tag : 0, types: [e.vec.ext ? 'external' : 'internal'], src: srcOf(o) });
function eigAdv(T, y, src) { // ce que l'interface y annonce ; une route que la table n'utilise pas n'est pas annoncée
  const { n } = y, o = n.o, out = {}, S = src[[n.rn, o.vrf, n.f].join('|')] || {}, sums = (y.c.sum || []).map(s => ({ k: s, P: pk(s), l: [] }));
  for (const [k, e] of Object.entries(T[n.id])) {
    if (!e.conn && !e.red && S[k] && S[k] !== srcOf(o)) continue; const P = pk(k), c = sums.find(s => P.len > s.P.len && netA(P.a, s.P.len) === s.P.a); if (c) { c.l.push(e); continue; }
    if (y.c.sh !== false && (e.conn ? e.conn === y.ifn : e.succ.some(h => h.ifn === y.ifn))) continue; out[k] = { k, vec: e.vec };
  }
  for (const s of sums) if (s.l.length) { const b = s.l.reduce((a, e) => e.fd < a.fd ? e : a); out[s.k] = { k: s.k, vec: { ...b.vec, orig: n.rid, on: n.id, ext: null } }; }
  for (const [k, e] of Object.entries(out)) if (!dlOk(n.r, o, 'out', y.ifn, null, eCtx(e, o))) delete out[k]; return out;
}
function eigSolve(L, S, inj, src) {
  const own = {}, out = { top: {}, rt: {} }, NN = Object.values(S.nodes);
  for (const n of NN) {
    const t = own[n.id] = {}; for (const x of n.ifs) for (const { a, l } of addrs(x.i, n.f)) { const v = { bw: x.bw, dly: x.dly, hops: 0, orig: n.rid, on: n.id, ext: null }, k = kOf(a, l); t[k] ||= { k, conn: x.ifn, vec: v, fd: eMetric(v), succ: [], cands: [] }; }
    for (const e of Object.values(inj[n.id] || {})) if (!t[e.k]) { const v = { ...e.vec, hops: 0, orig: n.rid, on: n.id, ext: { src: e.from.src, metric: e.from.metric, tag: e.tag || 0 } }; t[e.k] = { k: e.k, red: e.from, vec: v, fd: eMetric(v), succ: [], cands: [] }; }
  }
  let T = own; const sg = q => JSON.stringify(Object.entries(q).map(([n, t]) => [n, Object.keys(t).sort().map(k => [k, t[k].fd, t[k].vec.ext && t[k].vec.ext.tag, t[k].cands.map(c => [ad(c.gw), c.rd, c.metric])])])); let last = sg(T);
  for (let it = 0; it < 40; it++) {
    const nx = {}; for (const n of NN) {
      const t = nx[n.id] = {}; for (const [k, e] of Object.entries(own[n.id])) t[k] = { ...e, succ: [], cands: [] };
      for (const x of n.ifs) for (const { y, ip } of x.nb) for (const [k, e] of Object.entries(eigAdv(T, y, src))) {
        if (e.vec.hops >= 100 || e.vec.orig === n.rid || !dlOk(n.r, n.o, 'in', x.ifn, null, eCtx(e, n.o))) continue; // un routeur ignore une route qui porte son propre router-id
        const v = { ...e.vec, bw: Math.min(e.vec.bw, x.bw), dly: e.vec.dly + x.dly, hops: e.vec.hops + 1 }; (t[k] ||= { k, fd: Infinity, succ: [], cands: [] }).cands.push({ ifn: x.ifn, gw: ip, rd: eMetric(e.vec), metric: eMetric(v), vec: v });
      }
      for (const e of Object.values(t)) { if (!e.cands.length) continue; e.cands.sort((a, b) => a.metric - b.metric || (a.gw < b.gw ? -1 : 1)); const int = e.cands.filter(c => !c.vec.ext), pool = int.length ? int : e.cands, b = pool[0]; e.rfd = b.metric; e.rvec = b.vec; if (e.conn || e.red) continue; e.fd = b.metric; e.vec = b.vec; e.succ = pool.filter(c => c.metric === b.metric); }
    }
    const s = sg(nx); T = nx; if (s === last) break; last = s;
  }
  out.top = T;
  for (const n of NN) {
    const o = n.o, t = T[n.id], rt = out.rt[n.id] = [], src_ = srcOf(o);
    for (const e of Object.values(t)) {
      if (e.conn || !e.cands.length) continue; const ext = !!e.rvec.ext, use = e.cands.filter(c => !!c.vec.ext === ext && (c.metric === e.rfd || (c.rd < e.rfd && c.metric <= o.variance * e.rfd))).slice(0, o.maxPaths); let A = ext ? o.ad.ext : o.ad.int;
      if (!ext && n.f === 4) for (const d of o.dist) if (wcHit({ ip: d.ip, wc: d.wc }, use[0].gw) && (!d.acl || aclRoute(n.r, d.acl, pk(e.k)))) A = d.ad; // distance par voisin : routes internes seulement
      for (const c of use) rt.push({ ...pk(e.k), host: undefined, code: ext ? (n.f === 6 ? 'EX' : 'D EX') : 'D', src: src_, ad: A, met: eRib(c.metric), tag: ext ? e.rvec.ext.tag : 0, vec: c.vec, types: [ext ? 'external' : 'internal'], via: c.gw, ifn: c.ifn });
    }
    for (const x of n.ifs) for (const s of x.c.sum || []) { const P = pk(s), c = Object.values(t).filter(e => !e.sum && pk(e.k).len > P.len && netA(pk(e.k).a, P.len) === P.a); if (!c.length) continue; const b = c.reduce((a, e) => e.fd < a.fd ? e : a); t[s] = { ...(t[s] || { k: s, cands: [] }), fd: b.fd, vec: { ...b.vec, ext: null }, sum: true, succ: [] }; const j = rt.findIndex(z => z.k === s); if (j >= 0) rt.splice(j, 1); rt.push({ ...P, host: undefined, code: 'D', src: src_, ad: 5, met: eRib(b.fd), tag: 0, vec: b.vec, types: ['internal'], ifn: 'Nu0' }); }
  }
  return out;
}

// ================================================================ BGP : sessions, chemins, fuites entre tables
function bgpSess(L) {
  const out = [], errs = []; for (const r of Object.values(L.R)) if (r.bgp) for (const o of Object.values(r.bgp.afs)) for (const [ip, n] of Object.entries(o.nb)) {
    const dst = N(ip), s = { rn: r.name, o, ip, n, st: 'Idle', ib: n.ras === r.bgp.as }; out.push(s); if (n.ras == null || n.shut || !n.act) continue;
    const ui = n.us && r.ifs[n.us], g = NS.nextHop(L, r.name, o.vrf, dst), me = n.us ? (ui && ifUp(ui, o.f) && ui.vrf === o.vrf ? ifA(r, ui, o.f) : null) : g ? ifA(r, r.ifs[g.ifn], o.f) : null, con = connOf(r, o.vrf, o.f).some(c => c.code === 'C' && inPfx(c, dst)); if (me == null || (!s.ib && !con && !n.mh)) continue; s.st = 'Active'; s.me = me; s.ai = g && g.ifn; s.con = con;
    const w = walk(L, r.name, o.vrf, { src: me, dst, proto: 'tcp', sp: 49152, dp: 179, len: 60 }); if (!w.ok || w.end.host) continue; const B = L.R[w.end.r], bo = B.bgp && B.bgp.afs[tid(w.end.vrf, o.f)], m = bo && bo.nb[ad(me)]; if (!m || m.shut || !m.act) continue;
    if (n.ras !== B.bgp.as || m.ras !== r.bgp.as) { s.st = 'Idle'; errs.push({ rn: r.name, m: `%BGP-3-NOTIFICATION: received from neighbor ${ip} active 2/2 (peer in wrong AS) 2 bytes` }); continue; }
    const bs = m.us ? ifA(B, B.ifs[m.us] || {}, o.f) : dst; if (bs !== dst || (!m.us && !hasIp(B, Object.values(B.ifs).find(i => i.vrf === w.end.vrf && hasIp(B, i, dst)) || { ip6: [] }, dst))) continue; if (!walk(L, B.name, w.end.vrf, { src: dst, dst: me, proto: 'tcp', sp: 179, dp: 49152, len: 60 }).ok) continue;
    if ((n.pw || '') !== (m.pw || '')) { if (n.pw) errs.push({ rn: r.name, m: `%TCP-6-BADAUTH: ${m.pw ? 'Invalid' : 'No'} MD5 digest from ${ip}(${30000 + hash(ip) % 9000}) to ${ad(me)}(179) tableid - ${vrfs(r).indexOf(o.vrf)}` }); continue; }
    if (bRid(r, o) === bRid(B, bo)) { errs.push({ rn: r.name, m: `%BGP-3-NOTIFICATION: sent to neighbor ${ip} active 2/3 (BGP identifier wrong) 4 bytes ${bRid(r, o).toString(16).toUpperCase().padStart(8, '0')}` }); s.why = 'rid'; continue; }
    Object.assign(s, { st: 'Established', B, bo, m, bvrf: w.end.vrf });
  }
  return { out, errs };
}
const bCmp = (a, b) => b.w - a.w || b.lp - a.lp || !!b.local - !!a.local || a.as.length - b.as.length || 'ie?'.indexOf(a.or) - 'ie?'.indexOf(b.or) || (a.med || 0) - (b.med || 0) || !!a.ib - !!b.ib || !!a.imp - !!b.imp || a.prid - b.prid;
const bCtx = x => ({ ...pk(x.k), metric: x.med, tag: x.as[0] || 0, types: x.local ? ['local'] : [x.ib ? 'internal' : 'external'] });
function bFilt(r, n, d, x) {
  const P = bCtx(x); if (n['pl' + d] && !plRoute(r, n['pl' + d], P)) return null; if (n['dl' + d] && !aclRoute(r, n['dl' + d], P)) return null; const rm = n['rm' + d]; if (!rm) return x; const q = rmEval(r, rm, P); if (!q.ok) return null; return bSet(x, q.set);
}
const bSet = (x, s) => { const y = { ...x }; if (s.metric) y.med = s.metric[0]; if (s.lp != null) y.lp = s.lp; if (s.weight != null) y.w = s.weight; if (s.pre) y.as = [...s.pre, ...y.as]; if (s.rt) y.rts = s.rtAdd ? [...new Set([...(y.rts || []), ...s.rt])] : s.rt.slice(); return y; };
const rtsOf = (v, d, f) => [...v[d][0], ...v[d][f]];
function bgpSolve(L, inj, sess) {
  const out = { tbl: {}, best: {}, rt: {}, adv: {} }, own = {}, AF = []; for (const r of Object.values(L.R)) if (r.bgp) for (const o of Object.values(r.bgp.afs)) AF.push({ r, o, id: iid(r.name, o), tb: ribOf(L, r.name, o.vrf, o.f) });
  for (const { r, o, id, tb } of AF) {
    const l = own[id] = [], mk = (e, or, med, w) => ({ k: e.k, as: [], nh: e.via ?? 0, lr: { via: e.via, ifn: e.ifn, code: e.code }, lp: 100, w: 32768, local: true, prid: bRid(r, o) || 0, from: null, or, med, rts: [] });
    for (const k of o.nets) { const e = tb.find(z => z.k === k && z.code !== 'L' && !(z.code[0] === 'B' && !z.imp)); if (e) l.push(mk(e, 'i', e.met)); }
    for (const e of Object.values(inj[id] || {})) if (!l.some(z => z.k === e.k)) { const q = tb.find(z => z.k === e.k && z.code !== 'L'); if (q) { const x = mk(q, '?', e.metric); l.push(e.set ? bSet(x, e.set) : x); } }
  }
  let best = {}; const S = JSON.stringify, rep = (k, v) => typeof v === 'bigint' ? 'x' + v.toString(16) : v, zero = f => f === 6 ? '::/0' : '0.0.0.0/0';
  const okNh = (r, o, x) => { if (x.local) return true; const v = x.nhv ?? o.vrf, e = lpm(ribOf(L, r.name, v, o.f), x.nh); return !!e && e.ifn !== 'Nu0' && e.len > 0 && !(e.code === 'B' && e.k === x.k); };
  for (let it = 0; it < 24; it++) {
    const T = {}; for (const { id } of AF) { T[id] = {}; for (const x of own[id]) (T[id][x.k] ||= []).push(x); } out.adv = {};
    for (const s of sess) if (s.st === 'Established') { // s : le côté qui envoie
      const r = L.R[s.rn], id = iid(s.rn, s.o), bid = iid(s.B.name, s.bo), sup = supp(s.o, best[id]), list = out.adv[id + '|' + s.ip] = []; if (!T[bid]) continue;
      for (const x of Object.values(best[id] || {})) {
        if (sup.has(x.k) || (s.ib && !x.local && x.ib)) continue; let y = bFilt(r, s.n, 'Out', { ...x, med: s.ib || x.local ? x.med : null }); if (!y) continue;
        if (!s.ib) y = { ...y, as: [r.bgp.as, ...y.as], lp: 100, nh: s.me }; else if (s.n.nhs || !y.nh) y = { ...y, nh: s.me }; else y = { ...y }; list.push(y); if (y.as.includes(s.B.bgp.as)) continue;
        const z = bFilt(s.B, s.m, 'In', { k: y.k, as: y.as, nh: y.nh, lp: y.lp, med: y.med, or: y.or, w: 0, ib: s.ib, prid: bRid(r, s.o) || 0, from: ad(s.me), ifn: s.m && s.ai, rts: [] }); if (z) (T[bid][z.k] ||= []).push(z);
      }
    }
    // fuites locales : la meilleure route d'une table, si ses route-targets (ou la map) plaisent à une autre table du même routeur
    for (const { r, o, id } of AF) for (const [vn, V] of Object.entries(r.vrf)) if (V['af' + o.f] && V.rd) {
      const fam = o.f; for (const x of Object.values(best[id] || {})) { if (x.imp != null) continue; const P = bCtx(x);
        if (o.vrf === '' && fam === 4 && V.iu) { const q = rmEval(r, V.iu.map, P), to = iid(r.name, { kind: 'bgp', asn: r.bgp.as, vrf: vn, f: fam }); if (q.ok) ((T[to] ||= {})[x.k] ||= []).push({ ...bSet(x, q.set), imp: '', nhv: x.nhv ?? '' }); continue; }
        if (!o.vrf || o.vrf === vn) continue; const A = r.vrf[o.vrf]; if (!A || !A.rd) continue; let rts = rtsOf(A, 'exp', fam), y = x; if (A.em[fam]) { const q = rmEval(r, A.em[fam], P); if (q.ok) { y = bSet({ ...x, rts }, q.set); rts = y.rts; } } // une map d'export ajoute ou remplace des RT ; elle ne filtre pas
        if (!rtsOf(V, 'imp', fam).some(t => rts.includes(t))) continue; if (V.im[fam]) { const q = rmEval(r, V.im[fam], { ...P }); if (!q.ok) continue; y = bSet(y, { ...q.set, rt: null }); }
        const to = iid(r.name, { kind: 'bgp', asn: r.bgp.as, vrf: vn, f: fam }); ((T[to] ||= {})[x.k] ||= []).push({ ...y, rts, imp: o.vrf, nhv: x.nhv ?? o.vrf }); }
    }
    for (const { r, o, id } of AF) if (o.vrf && r.vrf[o.vrf] && r.vrf[o.vrf].eu[o.f]) { const E = r.vrf[o.vrf].eu[o.f], to = iid(r.name, { kind: 'bgp', asn: r.bgp.as, vrf: '', f: o.f }); for (const x of Object.values(best[id] || {})) { if (x.imp != null) continue; const q = rmEval(r, E.map, bCtx(x)); if (q.ok) ((T[to] ||= {})[x.k] ||= []).push({ ...bSet(x, q.set), imp: o.vrf, nhv: x.nhv ?? o.vrf }); } }
    const nb = {}; for (const id of Object.keys(T)) { const [rn, , v, f] = id.split('|'), r = L.R[rn], o = r.bgp.afs[tid(v, +f)] || { vrf: v, f: +f, aggs: [] }, t = T[id]; nb[id] = {};
      for (const g of o.aggs) { const P = pk(g.k); if (Object.values(t).flat().some(x => { const q = pk(x.k); return q.len > P.len && netA(q.a, P.len) === P.a; })) (t[g.k] ||= []).push({ k: g.k, as: [], nh: 0, lp: 100, w: 32768, local: true, agg: true, prid: bRid(r, o) || 0, from: null, or: 'i', med: 0, rts: [] }); }
      for (const [k, l] of Object.entries(t)) { for (const x of l) x.valid = okNh(r, o, x); l.sort(bCmp); const b = l.find(x => x.valid); if (b) nb[id][k] = b; } }
    out.tbl = T; const same = S(nb, rep) === S(best, rep); best = nb; if (same) break;
  }
  out.best = best;
  for (const [id, b] of Object.entries(best)) { const [rn, src, v, f] = id.split('|'), r = L.R[rn], o = r.bgp.afs[tid(v, +f)] || { ad: { ext: 20, int: 200, loc: 200 } }, rt = out.rt[id] = [];
    for (const x of Object.values(b)) { if (x.local && !x.agg && x.imp == null) continue; const base = { ...pk(x.k), host: undefined, code: 'B', src, met: x.med || 0, tag: x.as[0] || 0, asp: x.as, imp: x.imp, nhv: x.nhv, ib: !!x.ib, types: [x.agg ? 'local' : x.ib ? 'internal' : 'external'], ad: x.agg ? o.ad.loc : x.ib ? o.ad.int : o.ad.ext };
      if (x.agg && x.imp == null) rt.push({ ...base, ifn: 'Nu0' }); else if (x.local) { if (x.lr && x.lr.ifn !== 'Nu0') rt.push({ ...base, via: x.lr.via, bv: x.lr.via, ifn: x.lr.ifn, lcl: true }); } else { const h = resolve(ribOf(L, rn, x.nhv ?? v, +f), x.nh); if (h) rt.push({ ...base, via: h.via, bv: x.nh, ifn: h.ifn, from: x.from }); } } }
  return out;
}
const supp = (o, best) => { const s = new Set(); for (const g of o.aggs || []) if (g.only) { const P = pk(g.k); for (const k of Object.keys(best || {})) { const q = pk(k); if (q.len > P.len && netA(q.a, P.len) === P.a) s.add(k); } } return s; };
const resolve = (rib, nh) => { let ip = nh; for (let i = 0; i < 5; i++) { const e = lpm(rib, ip); if (!e || e.ifn === 'Nu0') return null; if (e.via == null) return { ifn: e.ifn, via: ip }; if (e.code !== 'B') return { ifn: e.ifn, via: e.via }; ip = e.via; } return null; };

// ================================================================ routes statiques et fusion par distance
const sbMatch = (r, s) => r.sbfd.find(b => b.ifn === s.ifn && b.nh === s.nh && !b.un);
const bfdHolds = (L, r, s) => !!sbMatch(r, s) && !((L.c.bfd[[r.name, s.ifn, s.nh].join('|')] || {}).st === 'Up'); // la route attend sa session
function statics(L, r, v, f, base, dyn) {
  const cand = [], mk = (s, o) => ({ ...pk(s.k), host: undefined, s: s.k + s.ad, code: 'S', src: 'static', ad: s.ad, met: 0, tag: s.tag || 0, types: ['internal'], ...o }), list = r.routes.filter(s => s.vrf === v && s.f === f);
  for (let it = 0; it < 3; it++) for (const s of list) {
    if (cand.some(c => c.st === s) || (s.trk != null && !trkUp(L, r, s.trk))) continue; const nh = s.nh == null ? null : N(s.nh), ifn = s.ifn, put = o => cand.push({ ...mk(s, o), st: s }); if (ifn === 'Nu0') { put({ ifn }); continue; }
    if (ifn) { const i = r.ifs[ifn]; if (!i || !ifUp(i, f) || (nh != null && !onLink(i, nh)) || (nh != null && bfdHolds(L, r, s))) continue; put({ via: nh ?? undefined, ifn }); continue; }
    const e = lpm(s.nhv != null ? ribOf(L, r.name, s.nhv, f) : [...base, ...cand, ...dyn], nh); if (!e || (e.k === s.k && s.nhv == null) || e.ifn === 'Nu0' || e.code === 'L') continue; put({ via: e.code === 'C' ? nh : e.via ?? nh, sv: nh, ifn: e.ifn, auto: true });
  }
  return cand.map(({ st, ...c }) => c);
}
function mergeRib(base, cand) {
  const g = new Map(); for (const c of cand) { if (c.ad >= 255 || base.some(b => b.k === c.k && b.code === 'C')) continue; const o = g.get(c.k); if (!o || c.ad < o[0].ad || (c.ad === o[0].ad && c.src !== o[0].src && c.met < o[0].met)) g.set(c.k, [c]); else if (c.ad === o[0].ad && c.src === o[0].src) o.push(c); }
  return [...base, ...[...g.values()].flat()].sort(cmpA);
}

// ================================================================ redistribution : ce qu'une table donne à ses protocoles
const one = m => m && m.length === 1 ? m[0] : null, five = m => m && m.length === 5 ? m : null;
function injFor(L, C, r, v, f, rib) {
  const out = {}, why = {}, all = insts(r).filter(o => o.vrf === v && o.f === f), cov = q => { const o = all.find(z => srcOf(z) === q), n = o && (o.kind === 'ospf' ? C.os : C.eg).nodes?.[iid(r.name, o)]; return new Set(n ? n.ifs.flatMap(x => addrs(x.i, f).map(z => kOf(z.a, z.l))) : []); };
  for (const o of all) {
    const id = iid(r.name, o), m = out[id] = {}, W = why[id] = [], mine = o.kind === 'bgp' ? new Set() : cov(srcOf(o));
    for (const q of Object.keys(o.redist).sort((a, b) => (b === 'connected') - (a === 'connected'))) {
      const d = o.redist[q], cv = q === 'connected' || q === 'static' ? new Set() : cov(q), drop = (e, w) => W.push({ from: q, k: e.k, w }), done = new Set();
      for (const e of rib) {
        const isC = e.code === 'C'; if (e.code === 'L' || done.has(e.k) || !(e.src === q || (isC && cv.has(e.k)))) continue; if (isC && mine.has(e.k)) continue; done.add(e.k); if (m[e.k]) continue; if (e.ifn === 'Nu0' && e.src.startsWith('ospf')) continue;
        if (isC && q !== 'connected' && f === 6 && !d.inc) { drop(e, 'include-connected'); continue; } // en IPv6, les réseaux connectés du protocole source restent à la porte
        if (e.len === 0 && o.kind !== 'eigrp' && !(o.kind === 'bgp' && o.defO)) { drop(e, 'default'); continue; }
        if (e.ib && !o.rint && !bgpAf(r, v, f).rint) { drop(e, 'ibgp'); continue; }
        if (q.startsWith('ospf') && !isC) { const t = /E1$/.test(e.code) ? 'e1' : /E2$/.test(e.code) ? 'e2' : 'int', ok = d.match || (o.kind === 'bgp' ? ['int'] : ['int', 'e1', 'e2']); if (!ok.includes(t)) { drop(e, 'match'); continue; } }
        const x = { ...pk(e.k), tag: e.tag || 0, metric: e.met, ifn: e.ifn, types: e.types, src: q }; let set = {}; if (d.rm) { const z = rmEval(r, d.rm, x); if (!z.ok) { drop(e, 'route-map'); continue; } set = z.set || {}; }
        if (!(dlOk(r, o, 'out', null, q, x) && (o.kind !== 'ospf' || dlOk(r, o, 'out', null, null, x)))) { drop(e, 'distribute-list'); continue; }
        const from = { src: q, metric: e.met, code: e.code }, z = { k: e.k, tag: set.tag ?? d.tag ?? (o.kind === 'ospf' && v && f === 4 && q.startsWith('bgp') && DTAG(r.bgp.as) || e.tag || 0), from };
        if (o.kind === 'ospf') { z.metric = one(set.metric) ?? one(d.metric) ?? one(o.defMet) ?? (q.startsWith('bgp') ? 1 : q.startsWith('ospf') && !isC ? e.met : 20); z.mt = set.mt ?? d.mt ?? 2; }
        else if (o.kind === 'bgp') { z.metric = one(set.metric) ?? one(d.metric) ?? one(o.defMet) ?? e.met; if (set.lp != null || set.weight != null) z.set = { lp: set.lp, weight: set.weight }; }
        else { const v5 = five(set.metric) || five(d.metric) || five(o.defMet), i = r.ifs[e.ifn]; if (v5) z.vec = { bw: v5[0], dly: v5[1] * 1e7 }; else if (isC || q === 'static') z.vec = { bw: i ? eBw(i) : 10000000, dly: i ? ePs(i) : 0 }; else if (q.startsWith('eigrp') && e.vec) z.vec = { bw: e.vec.bw, dly: e.vec.dly }; else { drop(e, 'metric'); continue; } }
        m[e.k] = z;
      }
    }
  }
  return { out, why };
}
const bgpAf = (r, v, f) => (r.bgp && r.bgp.afs[tid(v, f)]) || {};

// ================================================================ BFD
function bfdOn(L, j) {
  const r = L.R[j.a], i = r.ifs[j.ai]; if (j.pr === 'ospf' || j.pr === 'o3') { const m = osMember(r, i, j.f), s = osOf(i, j.f); return !!m && (s.bfd === 'on' || (m.p.bfdAll && s.bfd !== 'off')); }
  if (j.pr === 'eig') { const o = eIf(r, i, j.f); return !!o && !!eCfg(o, i.name).bfd; } const n = bgpAf(r, j.vrf, j.f).nb?.[ad(j.ip)]; return !!n && !!n.bfd;
}
const CL = { ospf: 'OSPF', o3: 'OSPFv3', eig: 'EIGRP', bgp: 'BGP', st: 'IPv4 Static', st6: 'IPv6 Static' };
const echoUse = (A, i, B, j) => A.echo && i.echo && B.echo && j.echo;
function detectOf(A, i, B, j) { const E = echoUse(A, i, B, j), x = i.bfd, y = j.bfd; return E ? { ms: x[2] * Math.max(x[0], y[1]), every: Math.max(x[0], y[1]), echo: true } : { ms: y[2] * Math.max(x[1], y[0]), every: Math.max(x[1], y[0]), echo: false }; }
function bfdCalc(L, adj) {
  const W = {}, add = (rn, ifn, addr, c, fam) => { const i = L.R[rn].ifs[ifn]; if (!i || !i.bfd || !lineUp(i) || isVasi(ifn)) return; const k = [rn, ifn, addr].join('|'); (W[k] ||= { k, rn, ifn, addr, fam, vrf: i.vrf, cl: [], st: 'Down' }); if (!W[k].cl.includes(c)) W[k].cl.push(c); };
  for (const j of adj) if (bfdOn(L, j) && (j.pr !== 'bgp' || j.con)) add(j.a, j.ai, ad(j.ip), j.pr, j.f);
  for (const r of Object.values(L.R)) for (const b of r.sbfd) { const i = r.ifs[b.ifn], a = N(b.nh); if (i && ifUp(i, b.f) && onLink(i, a) && (b.un || r.routes.some(s => s.ifn === b.ifn && s.nh === b.nh))) add(r.name, b.ifn, b.nh, b.f === 6 ? 'st6' : 'st', b.f); }
  for (const s of Object.values(W)) {
    const r = L.R[s.rn], i = r.ifs[s.ifn], q = peerIf(L, s.rn, s.ifn); if (!q) continue; const ll = isLL(s.fam === 6 ? N(s.addr) : 0n), me = s.fam === 6 ? ad(ll ? llOf(s.rn, s.ifn) : ifA(r, i, 6)) : n2ip(i.ip), m = W[[q.r.name, q.i.name, me].join('|')]; if (!m) continue; s.mate = m.k;
    if (s.fam === 4) { const P = (a, b) => ({ src: a, dst: b, proto: 'udp', sp: 49152, dp: 3784 }); if (!(aclPass(r, i.acg, P(q.i.ip, i.ip)) && aclPass(q.r, q.i.acg, P(i.ip, q.i.ip)))) { s.acl = true; continue; } }
    Object.assign(s, { det: detectOf(r, i, q.r, q.i), st: 'Up', q: [q.r.name, q.i.name] }); if (q.gap && Math.min(s.det.ms, detectOf(q.r, q.i, r, i).ms) <= q.gap) { s.st = 'Down'; s.flap = true; }
  }
  return W;
}

// ================================================================ l'équilibre
const akey = j => [j.a, j.ai, j.pr, j.vrf, j.pr === 'bgp' ? ad(j.ip) : j.f].join('|');
const sj = x => JSON.stringify(x, (k, v) => typeof v === 'bigint' ? 'x' + v.toString(16) : v);
function ghosts(L, list, prs) { // coupure silencieuse : interface up, plus rien en face. Sans BFD, le voisinage survit jusqu'à la fin de son minuteur.
  const st = L.st, T = now(L), have = new Set(list.map(akey)), out = list.slice();
  for (const [k, o] of Object.entries(st.adj)) {
    if (!prs.includes(o.pr) || o.st !== 'FULL') continue; if (have.has(k)) { delete st.ghost[k]; continue; } const r = L.R[o.a], i = r && r.ifs[o.ai]; if (!lineUp(i) || isVasi(o.ai) || peerIf(L, o.a, o.ai) || i.vrf !== o.vrf || o.bfd || (o.pr === 'bgp' && (!r.bgp || !bgpAf(r, o.vrf, o.f).nb?.[ad(revive(o).ip)])) || ((o.pr === 'ospf' || o.pr === 'o3') && !osMember(r, i, o.f)) || (o.pr === 'eig' && !eIf(r, i, o.f))) { delete st.ghost[k]; continue; }
    const g = st.ghost[k] ||= { until: T + o.hold }; if (T < g.until) out.push({ ...revive(o), ghost: true }); else delete st.ghost[k];
  }
  return out;
}
const revive = o => typeof o.ip === 'string' ? { ...o, ip: N(o.ip) } : o;
function compute(L) {
  NS.linkState(L); const old = L.c, st = L.st, C = L.c = { rib: old ? { ...old.rib } : {}, adj: [], bfd: {}, trk: old ? old.trk : {}, os: osScan(L), eg: eigScan(L), why: {}, errs: [], osc: null }, Rs = (L.spec.order || Object.keys(L.R)).map(n => L.R[n]).filter(r => r && !r.sw), inj = st.inj, src = st.src;
  C.dbg = [...C.os.dbg, ...C.eg.dbg]; let igp = [...C.os.adj, ...C.eg.adj]; C.bfd = bfdCalc(L, igp);
  const live = () => { const l = igp.filter(j => !(bfdOn(L, j) && sess(j) && sess(j).flap)); return ghosts(L, l, ['ospf', 'o3', 'eig']); }, sess = j => C.bfd[[j.a, j.ai, ad(j.ip)].join('|')]; igp = live();
  for (const j of igp) { const S = j.pr === 'eig' ? C.eg : C.os, x = S.on[[j.a, j.ai, j.f].join('|')], y = S.on[[j.b, j.bi, j.f].join('|')]; if (x && y && j.st === 'FULL' && j.use) x.nb.push({ y, ip: j.ip }); }
  for (const n of Object.values(C.os.nodes)) { n.abr = n.areas.size > 1 && n.areas.has('0'); n.t = {}; for (const X of n.areas) n.t[X] = osTree(n, X); }
  const oi = Object.keys(C.os.nodes), ei = Object.keys(C.eg.nodes), sigI = ids => sj(ids.map(i => inj[i])), idAll = new Set(Rs.flatMap(r => insts(r).map(o => iid(r.name, o)))); for (const k of Object.keys(inj)) if (!idAll.has(k)) delete inj[k]; for (const r of Rs) C.rib[r.name] ||= {};
  const hasDef = n => ribOf(L, n.rn, n.o.vrf, n.f).some(e => e.len === 0 && e.src !== srcOf(n.o)); let so = null, se = null, sb = null, bs = null, trkSig = '';
  const solve = () => {
    const a = sigI(oi) + oi.map(i => +hasDef(C.os.nodes[i])).join(''); if (a !== so) { so = a; C.ospf = osSolve(L, C.os, inj, hasDef); } const b = sigI(ei) + sj(src); if (b !== se) { se = b; C.eig = eigSolve(L, C.eg, inj, src); }
    const c = sj([C.rib, Object.entries(inj).filter(([k]) => k.includes('|bgp '))]); if (c !== sb) { sb = c; bs = bgpSess(L); C.sess = bs.out; const gh = ghosts(L, bs.out.filter(s => s.st === 'Established').map(s => ({ pr: 'bgp', a: s.rn, ai: s.ai, vrf: s.o.vrf, f: s.o.f, b: s.B.name, bvrf: s.bvrf, ip: N(s.ip), as: s.n.ras, hold: 180000, st: 'FULL', con: s.con })), ['bgp']); C.badj = gh; for (const g of gh) if (g.ghost) { const s = bs.out.find(z => z.rn === g.a && z.o.vrf === g.vrf && z.o.f === g.f && z.ip === ad(g.ip)); if (s && s.st !== 'Established') { const B = L.R[g.b], bo = B.bgp && B.bgp.afs[tid(g.bvrf, g.f)], m = bo && bo.nb[ad(s.me)]; if (m) Object.assign(s, { st: 'Established', B, bo, m, bvrf: g.bvrf }); } } C.bgp = bgpSolve(L, inj, C.sess); }
  };
  for (let round = 0; round < 6; round++) {
    let calm = 0; for (let step = 0; step < 40 * Rs.length && calm < Rs.length; step++) { // un routeur à la fois : la réalité non plus n'est pas synchrone
      const r = Rs[step % Rs.length]; solve(); const nw = {}; let ch = false;
      for (const [v, f] of tabsOf(r)) {
        const base = connOf(r, v, f); if (f === 6 && !r.v6r) { nw[tid(v, f)] = base; continue; } const dyn = []; for (const o of insts(r)) if (o.vrf === v && o.f === f && o.kind !== 'bgp') dyn.push(...((o.kind === 'ospf' ? C.ospf : C.eig).rt[iid(r.name, o)] || [])); if (r.bgp) dyn.push(...(C.bgp.rt[[r.name, 'bgp ' + r.bgp.as, v, f].join('|')] || []));
        const T = nw[tid(v, f)] = mergeRib(base, [...statics(L, r, v, f, base, dyn), ...dyn]), j = injFor(L, C, r, v, f, T), tk = [r.name, v, f].join('|'), s = {}; for (const e of T) if (e.code !== 'L') s[e.k] = e.src;
        C.why[tk] = j.why; for (const [id, m] of Object.entries(j.out)) if (sj(inj[id]) !== sj(m)) { inj[id] = m; ch = true; } if (sj(src[tk]) !== sj(s)) { src[tk] = s; ch = true; }
      }
      const g = sj(nw); if (sj(C.rib[r.name]) !== g) ch = true; C.rib[r.name] = nw; calm = ch ? 0 : calm + 1;
    }
    if (calm < Rs.length) C.osc = true; C.trk = tracks(L); const bf = bfdCalc(L, [...igp, ...C.badj]), t = sj([C.trk, Object.values(bf).map(s => [s.k, s.st, s.cl])]); C.bfd = bf; if (t === trkSig) break; trkSig = t; so = se = sb = null;
  }
  C.adj = [...igp, ...C.badj]; for (const j of C.adj) j.bfd = bfdOn(L, j) && !!sess(j) && sess(j).st === 'Up'; C.errs = [...C.os.errs, ...C.eg.errs, ...bs.errs];
  meta(L, C); logs(L, C, old); lifeNext(L); return C;
}
function meta(L, C) { const rt = {}; for (const [rn, T] of Object.entries(C.rib)) for (const [t, l] of Object.entries(T)) for (const e of l) if (!'CLS'.includes(e.code)) { const k = [rn, t, e.k].join('|'), g = e.src + '|' + e.met + '|' + e.ifn, o = L.st.rt[k]; if (rt[k]) continue; rt[k] = o && o.g === g ? o : { g, t: L.st.boot ? now(L) : now(L) - 252000 - hash(k) % 90000 }; } L.st.rt = rt; }
function lifeNext(L) { const T = now(L); let n = null; for (const r of Object.values(L.R)) for (const c of Object.values(r.kc)) for (const k of Object.values(c)) for (const w of [k.snd, k.acc]) for (const t of w || []) if (t != null && t > T && (n == null || t < n)) n = t; L.st.next = n; }
// Le temps passe : minuteur de voisinage épuisé, ou clé qui change
function tick(L) { const T = now(L); if (Object.values(L.st.ghost).some(g => T >= g.until) || (L.st.next && T >= L.st.next)) { compute(L); return true; } return Object.keys(L.st.ghost).length > 0; }

// ================================================================ journaux
const split2 = k => { const i = k.indexOf('|'); return [k.slice(0, i), k.slice(i + 1)]; }, vT = v => v ? ` vpn vrf ${v}` : '';
function adjMsg(j, up, why) {
  const n = longIf(j.ai); if (j.pr === 'eig') return `%DUAL-5-NBRCHANGE: EIGRP-IPv${j.f} ${j.as}: Neighbor ${ad(j.ip)} (${n}) is ${up ? 'up: new adjacency' : 'down: ' + { bfd: 'BFD peer down notified', timer: 'holding time expired', if: 'interface down', cfg: 'Interface PEER-TERMINATION received' }[why]}`;
  if (j.pr === 'bgp') return `%BGP-5-ADJCHANGE: neighbor ${ad(j.ip)}${vT(j.vrf)} ${up ? 'Up' : 'Down ' + { bfd: 'BFD adjacency down', timer: 'BGP Notification sent', if: 'Interface flap', cfg: 'Peer closed the session' }[why]}`;
  return `%OSPF${j.pr === 'o3' ? 'v3' : ''}-5-ADJCHG: Process ${j.pid},${j.pr === 'o3' ? ' IPv6,' : ''} Nbr ${n2ip(j.rid)} on ${n} from ${up ? j.st === 'FULL' ? 'LOADING to FULL, Loading Done' : 'EXSTART to DOWN, Neighbor Down: Too many retransmissions' : 'FULL to DOWN, Neighbor Down: ' + { bfd: 'BFD node down', timer: 'Dead timer expired', if: 'Interface down or detached', cfg: 'Dead timer expired' }[why]}`;
}
const nextLd = (st, rn) => 4097 + (st.t['ld' + rn] = (st.t['ld' + rn] ?? -1) + 1);
function rtDiff(L, r, a, b) { // debug ip routing
  for (const t of new Set([...Object.keys(a), ...Object.keys(b)])) { const [v, f] = t.split('|'); if (f !== '4') continue; const M = l => { const o = {}; for (const e of l || []) if (e.code !== 'L') o[e.k] ||= e; return o; }, A = M(a[t]), B = M(b[t]), say = s => r.out.push(stamp(L) + `RT${v ? `(${v})` : ''}: ${s}`), g = e => e.via != null ? ad(e.via) : e.ifn === 'Nu0' ? 'Null0' : '0.0.0.0', m = e => `${e.src.split(' ')[0]} metric [${e.ad}/${e.met}]`;
    for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) { const x = A[k], y = B[k]; if (x && y && x.src === y.src && x.ad === y.ad && x.met === y.met && g(x) === g(y)) continue; if (x && y && y.ad < x.ad) say(`closer admin distance for ${k.split('/')[0]}, flushing 1 routes`); else if (x) { say(`del ${k} via ${g(x)}, ${m(x)}`); if (!y) say(`delete subnet route to ${k}`); } if (y) say(`add ${k} via ${g(y)}, ${m(y)}`); } }
}
function logs(L, C, old) {
  const st = L.st, T = now(L), ifs = {}, adj = {}, bfd = {}, why = {}, boot = !st.boot;
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) ifs[r.name + '|' + i.name] = i.shut ? 'a' : i.pd ? 'd' : 'u';
  for (const j of C.adj) { const { ghost, ...o } = j; adj[akey(j)] = { ...o, ip: ad(j.ip) }; } for (const s of Object.values(C.bfd)) bfd[s.k] = { st: s.st, cl: s.cl, ld: (st.bfd[s.k] || {}).ld || nextLd(st, s.rn), echo: s.det ? s.det.echo : (st.bfd[s.k] || {}).echo, flap: s.flap };
  for (const [k, v] of Object.entries(ifs)) { const o = st.ifs[k]; if (o === v) continue; st.t['if' + k] = T; const [rn, ifn] = split2(k), n = longIf(ifn); if (o == null || isLo(ifn) || isSub(ifn)) continue; emit(L, rn, v === 'a' ? `%LINK-5-CHANGED: Interface ${n}, changed state to administratively down` : `%LINK-3-UPDOWN: Interface ${n}, changed state to ${v === 'd' ? 'down' : 'up'}`); if ((v === 'u') !== (o === 'u')) emit(L, rn, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to ${v === 'u' ? 'up' : 'down'}`); }
  const H = k => ((bfd[k] || st.bfd[k] || {}).ld || 4097) - 4096, pc = cl => CL[cl[0]];
  for (const [k, o] of Object.entries(st.bfd)) { const s = bfd[k], [rn, rest] = split2(k), ifn = rest.split('|')[0], i = L.R[rn].ifs[ifn]; if (o.st === 'Up' && (!s || s.st !== 'Up')) { why[rn + '|' + ifn] = 1; const p = i && peerIf(L, rn, ifn), rs = !lineUp(i) || (!s && p) ? null : p && !(s && (s.flap || C.bfd[k].acl)) ? 'RX ADMINDOWN' : o.echo ? 'ECHO FAILURE' : 'DETECT TIMER EXPIRED'; if (rs) emit(L, rn, `%BFDFSM-6-BFD_SESS_DOWN: BFD-SYSLOG: BFD session ld:${o.ld} handle:${H(k)},is going Down Reason: ${rs}`); } if (!s) emit(L, rn, `%BFD-6-BFD_SESS_DESTROYED: BFD-SYSLOG: bfd_session_destroyed,  ld:${o.ld} neigh proc:${pc(o.cl)}, handle:${H(k)} act`); }
  for (const [k, s] of Object.entries(bfd)) { const o = st.bfd[k], [rn, rest] = split2(k), [ifn, a] = rest.split('|'); if (!o) emit(L, rn, `%BFD-6-BFD_SESS_CREATED: BFD-SYSLOG: bfd_session_created, neigh ${a} proc:${pc(s.cl)}, idb:${longIf(ifn)} handle:${H(k)} act`); if (s.st === 'Up' && (!o || o.st !== 'Up')) { st.t['bf' + k] = T; emit(L, rn, `%BFDFSM-6-BFD_SESS_UP: BFD-SYSLOG: BFD session ld:${s.ld} handle:${H(k)} is going UP`); } }
  for (const [k, o] of Object.entries(st.adj)) if (!adj[k] && o.st === 'FULL') { const i = L.R[o.a] && L.R[o.a].ifs[o.ai], p = i && peerIf(L, o.a, o.ai); emit(L, o.a, adjMsg(revive(o), false, !lineUp(i) ? 'if' : o.bfd && (why[o.a + '|' + o.ai] || !p) ? 'bfd' : p ? 'cfg' : 'timer')); }
  for (const [k, o] of Object.entries(adj)) if (!st.adj[k] || st.adj[k].st !== o.st) { st.t['ad' + k] = boot ? T - 7340000 : T; emit(L, o.a, adjMsg(revive(o), true)); }
  for (const [k, v] of Object.entries(C.trk)) { if (st.trk[k] === v) continue; const [rn, n] = split2(k), had = st.trk[k] != null; st.t['tk' + k] = T; if (had || v) emit(L, rn, `%TRACK-6-STATE: ${n} ${trkName(L.R[rn].trk[n])} ${v ? 'Down -> Up' : 'Up -> Down'}`); }
  const er = {}; for (const e of C.errs) { const k = e.rn + '|' + e.m; if (er[k]) continue; er[k] = 1; if (!st.errs[k]) emit(L, e.rn, e.m); }
  for (const d of C.dbg) if (L.R[d.rn].dbg[d.k === 'e' ? 'eig' : 'adj'] && !L.mute) L.R[d.rn].out.push(stamp(L) + d.m);
  if (old && !L.quiet && !L.mute) for (const r of Object.values(L.R)) if (r.dbg.rt) rtDiff(L, r, old.rib[r.name] || {}, C.rib[r.name] || {});
  st.ifs = ifs; st.adj = adj; st.bfd = bfd; st.trk = { ...C.trk }; st.errs = er; st.boot = 1;
}
Object.assign(NS, { srcOf, insts, iid, autoRid, ridOf, bRid, osIf, o3If, osOf, osMember, osPass, osCost, osType, osHello, osDead, osAuth, DTAG, eCfg, eHello, eHold, eIf, eMetric, eRib, eBw, ePs, bCmp, rtsOf, supp, bgpAf, bfdOn, CL, echoUse, detectOf, akey, compute, tick, one, five });
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime — cours ENARSI redistribution : modèle du réseau et moteur multi-protocole, sans DOM.
   Trois protocoles (OSPFv2 à plusieurs processus et areas, EIGRP classic et named, BGP IPv4), les routes statiques et connectées
   se disputent UNE table de routage par routeur ; la redistribution y puise et réinjecte. Le calcul tourne donc en boucle :
     injections -> protocoles -> tables -> nouvelles injections, un routeur après l'autre, jusqu'à l'équilibre.
   Les injections du dernier équilibre sont gardées (L.st.inj, L.st.src) : une route fantôme entretenue par une boucle de
   redistribution survit donc à la disparition de son origine, comme sur de vrais routeurs.
   Base : moteur EIGRP du cours enaeigrp, règles OSPF du cours enaospf. Interpréteur : engine.js ; sorties show : engine-show.js. */
(function (G) {
'use strict';
// ================================================================ adresses (IPv4, en nombres)
function ip4(s) { if (typeof s !== 'string') return null; const p = s.split('.'); if (p.length !== 4) return null; let n = 0; for (const x of p) { if (!/^\d{1,3}$/.test(x) || +x > 255) return null; n = n * 256 + +x; } return n; }
const f4 = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const l2m = l => l <= 0 ? 0 : (0xFFFFFFFF << (32 - l)) >>> 0;
const bits = m => { let c = 0; m = m >>> 0; while (m) { c += m & 1; m >>>= 1; } return c; };
const validMask = m => { const inv = (~m) >>> 0; return ((inv + 1) & inv) === 0; };
const net = (a, l) => (a & l2m(l)) >>> 0;
const key = (a, l) => f4(net(a, l)) + '/' + l;
const classLen = n => { const a = n >>> 24; return a < 128 ? 8 : a < 192 ? 16 : 24; };
function parsePfx(s) { const m = /^([\d.]+)\/(\d{1,2})$/.exec(String(s || '').trim()), a = m && ip4(m[1]); return a == null || +m[2] > 32 ? null : { p: net(a, +m[2]), l: +m[2], a, k: key(a, +m[2]) }; }
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const now = () => Date.now();
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const z2 = (n, w = 2) => String(n).padStart(w, '0');
const stamp = (t = now()) => { const d = new Date(t); return `*${MON[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${z2(d.getHours())}:${z2(d.getMinutes())}:${z2(d.getSeconds())}.${z2(d.getMilliseconds(), 3)}: `; };
const byPfx = (a, b) => a.p - b.p || a.l - b.l;

// ================================================================ interfaces
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['tengigabitethernet', 'Te', 'TenGigabitEthernet'], ['fastethernet', 'Fa', 'FastEthernet'], ['serial', 'Se', 'Serial'], ['loopback', 'Lo', 'Loopback']];
function normIf(t) {
  const m = /^([a-z-]+)\s*(\d+(?:\/\d+)*)$/i.exec(String(t).trim()); if (!m) return null;
  const k = m[1].toLowerCase(), hits = IFT.filter(x => x[0].startsWith(k) || x[1].toLowerCase() === k);
  return hits.length === 1 ? hits[0][1] + m[2] : null;
}
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const defBw = n => ({ Gi: 1000000, Te: 10000000, Fa: 100000, Se: 1544, Lo: 8000000 })[n.slice(0, 2)] || 1000000; // kbit/s
const defDly = n => ({ Gi: 10, Te: 10, Fa: 100, Se: 20000, Lo: 5000 })[n.slice(0, 2)] || 10;                    // microsecondes
const bwOf = i => i.bw ?? defBw(i.name);
const dlyOf = i => i.dly != null ? i.dly * 10 : defDly(i.name);
const psOf = (i, wide) => wide && i.dly == null && defBw(i.name) > 1000000 ? 1e13 / defBw(i.name) : dlyOf(i) * 1e6; // picosecondes
const isLo = n => n.startsWith('Lo');

// ================================================================ modèle
const mkIf = name => ({ name, ip: null, len: null, shut: false, desc: '', bw: null, dly: null, cost: null, onet: null, opid: null, oarea: null, e: {} });
const mkSet = () => ({ sum: [], sh: null, pas: null, shut: null });
const mkEig = (style, id, as) => ({ style, id: String(id), as, rid: null, arid: null, nets: [], pasDef: false, pas: new Set(), npas: new Set(), k: [1, 0, 1, 0, 0], variance: 1, maxPaths: 4, adInt: 90, adExt: 170, dist: [], redist: {}, defMet: null, stub: null, auto: false, rs: 128, afi: {}, dl: [], off: [], sumM: [], t0: now() });
const mkOsp = pid => ({ pid, rid: null, arid: null, nets: [], pasDef: false, pas: new Set(), npas: new Set(), refbw: 100, redist: {}, defMet: null, defOrig: null, sums: [], ranges: [], ad: { intra: 110, inter: 110, ext: 110 }, disc: { int: 110, ext: 254 }, dist: [], dl: [], maxPaths: 4, t0: now() });
const mkBgp = asn => ({ asn, rid: null, nets: [], aggs: [], redist: {}, nb: {}, ad: [20, 200, 200], rint: false, defMet: null, t0: now() });
const mkR = rn => ({ name: rn, host: rn, old: false, ifs: {}, statics: [], osp: [], ep: [], eig: [], bgp: null, acl: {}, pl: {}, rm: {}, log: [], out: [], dbg: {} });
const freshSt = () => ({ inj: {}, src: {}, rt: {}, en: {}, booted: 0 });

function createLab(spec) {
  const L = { spec, R: {}, segs: [], segOf: {}, st: freshSt(), quiet: true, c: null, ev: [], ui: {}, seen: {} };
  for (const [rn, rs] of Object.entries(spec.routers)) {
    const r = L.R[rn] = mkR(rn); if (rs.old) r.old = true; // old : IOS 12.4, où « subnets » n'est pas encore implicite
    for (const [ifn, v] of Object.entries(rs.ifs || {})) {
      const i = r.ifs[ifn] = mkIf(ifn); if (v.ip) { const [a, l] = v.ip.split('/'); i.ip = ip4(a); i.len = +l; }
      if (v.up) i.forceUp = true; if (v.shut) i.shut = true; if (v.bw) i.bw = v.bw; if (v.dly) i.dly = v.dly; if (v.desc) i.desc = v.desc;
    }
  }
  wire(L, spec);
  for (const [rn, rs] of Object.entries(spec.routers)) {
    if (!rs.cfg) continue; const S = session(L, rn); S.mode = 'conf';
    for (const line of rs.cfg.split('\n')) {
      const t = line.trim(); if (!t || t === '!') continue; const o = N.exec(S, t).out;
      if (/Invalid input|Incomplete|Ambiguous|simulateur|does not exist/.test(o || '')) throw new Error(`${spec.id} ${rn} : configuration initiale refusée : ${t}\n${o}`);
    }
  }
  compute(L); if (spec.after) { spec.after(L, N); compute(L); } // after : un événement survenu après la première convergence
  L.quiet = false; for (const r of Object.values(L.R)) r.out.length = 0; return L;
}
function wire(L, spec) { // liens point à point et LAN communs
  const k = x => x.replace(':', '|');
  (spec.links || []).forEach((l, i) => L.segs.push({ id: 'P' + i, kind: 'p2p', ends: [k(l[0]), k(l[1])] }));
  (spec.lans || []).forEach(l => L.segs.push({ id: l.id, kind: 'lan', ends: l.ends.map(k) }));
  for (const s of L.segs) for (const e of s.ends) L.segOf[e] = s;
}
const session = (L, rn) => ({ L, rn, kind: 'ios', mode: 'exec', ctx: {}, ifn: null, pending: null });
function snapshot(L) { return JSON.stringify({ v: 1, R: L.R, st: L.st, ev: L.ev }, (k, v) => v instanceof Set ? { $set: [...v] } : k === 'out' ? [] : v); }
function restore(spec, snap) {
  const d = JSON.parse(typeof snap === 'string' ? snap : JSON.stringify(snap), (k, v) => v && typeof v === 'object' && Array.isArray(v.$set) ? new Set(v.$set) : v);
  const L = { spec, R: d.R, segs: [], segOf: {}, st: Object.assign(freshSt(), d.st), quiet: true, c: null, ev: d.ev || [], ui: {}, seen: {} };
  wire(L, spec); compute(L); L.quiet = false; return L;
}
const ev = (L, k, o) => { L.ev.push({ k, ...o }); if (L.ev.length > 200) L.ev.shift(); };

function ifUp(L, r, i) {
  if (!i || i.shut) return false; if (isLo(i.name)) return true;
  const k = r.name + '|' + i.name, s = L.segOf[k]; if (!s) return !!i.forceUp; if (s.kind === 'lan') return true;
  const [on, oi] = s.ends.find(x => x !== k).split('|'), z = L.R[on].ifs[oi]; return !!z && !z.shut;
}
function connectedOf(L, r) { const out = []; for (const i of Object.values(r.ifs)) if (i.ip != null && ifUp(L, r, i)) out.push({ p: net(i.ip, i.len), l: i.len, ip: i.ip, ifn: i.name }); return out; }
function staticNh(L, r, s) {
  if (s.ifn === 'Null0') return { ifn: 'Null0', gw: null };
  if (s.ifn) { const i = r.ifs[s.ifn]; return i && ifUp(L, r, i) ? { ifn: s.ifn, gw: s.nh } : null; }
  for (const c of connectedOf(L, r)) if (net(s.nh, c.l) === c.p && s.nh !== c.ip) return { ifn: c.ifn, gw: s.nh };
  return null;
}
function autoRid(L, r) { let lo = null, any = null; for (const i of Object.values(r.ifs)) { if (i.ip == null || !ifUp(L, r, i)) continue; if (isLo(i.name)) { if (lo == null || i.ip > lo) lo = i.ip; } else if (any == null || i.ip > any) any = i.ip; } return lo ?? any; }

// ================================================================ listes, route-maps, filtres
// ACL standard : première ligne qui couvre l'adresse RÉSEAU de la route ; fin de liste = deny ; liste inexistante = tout passe
function aclMatch(r, name, p) { const a = r.acl[name]; if (!a || !a.length) return true; for (const e of a) if (((p & ~e.wc) >>> 0) === ((e.ip & ~e.wc) >>> 0)) return e.act === 'permit'; return false; }
function plMatch(r, name, p, l) {
  const q = r.pl[name]; if (!q || !q.length) return true;
  for (const e of q.slice().sort((a, b) => a.seq - b.seq)) { if (l < e.l || net(p, e.l) !== e.p) continue; const lo = e.ge ?? e.l, hi = e.le ?? (e.ge != null ? 32 : e.l); if (l >= lo && l <= hi) return e.act === 'permit'; }
  return false;
}
// route : { p, l, tag, metric, ifn, types: ['internal' | 'external' | 'type-1' | 'type-2' | 'local'], src }
// plusieurs valeurs sur une ligne match = OU ; plusieurs lignes match = ET ; aucune ligne match = tout correspond
function rmEval(r, name, x) {
  const m = r.rm[name]; if (!m) return { ok: false, seq: null, none: true };
  for (const s of Object.keys(m).map(Number).sort((a, b) => a - b)) {
    const e = m[s], c = e.m, hit = (!c.acl || c.acl.some(a => aclMatch(r, a, x.p))) && (!c.pl || c.pl.some(a => plMatch(r, a, x.p, x.l))) && (!c.tag || c.tag.includes(x.tag || 0)) && (!c.metric || c.metric.includes(x.metric || 0))
      && (!c.ifn || c.ifn.includes(x.ifn)) && (!c.type || c.type.some(t => (x.types || []).includes(t))) && (!c.srcp || c.srcp.includes(x.src));
    if (hit) return { ok: e.act === 'permit', seq: s, set: e.set };
  }
  return { ok: false, seq: null, end: true }; // deny implicite
}
const listOk = (r, d, x) => d.kind === 'acl' ? aclMatch(r, d.name, x.p) : d.kind === 'pl' ? plMatch(r, d.name, x.p, x.l) : rmEval(r, d.name, x).ok;
const dlOk = (r, o, dir, ifn, proto, x) => o.dl.every(d => d.dir !== dir || (d.proto || null) !== (proto || null) || (d.ifn && d.ifn !== ifn) || listOk(r, d, x));

// ================================================================ OSPF
const eigSrc = o => 'eigrp ' + o.as, ospSrc = o => 'ospf ' + o.pid, bgpSrc = b => 'bgp ' + b.asn;
const costOf = (o, i) => i.cost ?? (isLo(i.name) ? 1 : Math.max(1, Math.min(65535, Math.floor(o.refbw * 1000 / bwOf(i)))));
const passiveIn = (o, n) => o.pasDef ? !o.npas.has(n) : o.pas.has(n);
function joinNh(a, b, max = 32) { for (const h of b) if (a.length < max && !a.some(z => z.ifn === h.ifn && z.gw === h.gw)) a.push(h); return a; }
function ospfNodes(L) { // un nœud par processus ; ses interfaces, ses areas, ses voisins
  const nodes = [], onKey = {}; const errs = [];
  for (const r of Object.values(L.R)) for (const o of r.osp) {
    if (o.arid == null) o.arid = o.rid ?? autoRid(L, r); if (o.arid == null) continue;
    const n = { id: r.name + '#' + o.pid, r, o, rn: r.name, ifs: [], areas: new Set() }; nodes.push(n);
    for (const i of Object.values(r.ifs)) {
      if (i.ip == null || !ifUp(L, r, i)) continue; let area = null;
      if (i.opid === o.pid) area = i.oarea; else if (i.opid == null) { let b = null; for (const z of o.nets) if (((i.ip & ~z.wc) >>> 0) === z.ip && (!b || bits(~z.wc >>> 0) > bits(~b.wc >>> 0))) b = z; if (b) area = b.area; }
      if (area == null || r.osp.some(q => q !== o && nodes.some(m => m.r === r && m.o === q && m.ifs.some(x => x.i === i)))) continue;
      const x = { n, i, ifn: i.name, key: r.name + '|' + i.name, area, cost: costOf(o, i), passive: passiveIn(o, i.name), nb: [] }; n.ifs.push(x); n.areas.add(area); onKey[x.key] = x;
    }
  }
  for (const s of L.segs) for (let a = 0; a < s.ends.length; a++) for (let b = a + 1; b < s.ends.length; b++) {
    const x = onKey[s.ends[a]], y = onKey[s.ends[b]]; if (!x || !y || x.passive || y.passive) continue;
    if (net(x.i.ip, x.i.len) !== net(y.i.ip, y.i.len) || x.i.len !== y.i.len) continue;
    if (x.area !== y.area) { for (const [u, v] of [[x, y], [y, x]]) errs.push({ rn: u.n.rn, msg: `%OSPF-4-ERRRCV: Received invalid packet: mismatched area ID from ${f4(v.i.ip)}, ${longIf(u.ifn)}` }); continue; }
    if (x.n.o.arid === y.n.o.arid) { errs.push({ rn: x.n.rn, msg: `%OSPF-4-DUP_RTRID_NBR: OSPF detected duplicate router-id ${f4(y.n.o.arid)} from ${f4(y.i.ip)} on interface ${longIf(x.ifn)}` }); continue; }
    x.nb.push(y); y.nb.push(x);
  }
  for (const n of nodes) n.abr = n.areas.size > 1 && n.areas.has('0');
  return { nodes, onKey, errs };
}
function ospfTree(n, area) { // Dijkstra dans une area : distance et prochains sauts vers chaque nœud
  const dist = new Map([[n, 0]]), nh = new Map([[n, []]]), done = new Set();
  for (;;) {
    let u = null; for (const k of dist.keys()) if (!done.has(k) && (!u || dist.get(k) < dist.get(u))) u = k; if (!u) break; done.add(u);
    for (const x of u.ifs) if (x.area === area) for (const y of x.nb) {
      const d = dist.get(u) + x.cost, h = u === n ? [{ ifn: x.ifn, gw: y.i.ip }] : nh.get(u), v = y.n; if (done.has(v)) continue;
      if (!dist.has(v) || d < dist.get(v)) { dist.set(v, d); nh.set(v, h.slice()); } else if (d === dist.get(v)) joinNh(nh.get(v), h);
    }
  }
  const intra = {}; for (const [v, d] of dist) for (const x of v.ifs) if (x.area === area) {
    const l = isLo(x.ifn) && x.i.onet !== 'p2p' ? 32 : x.i.len, k = key(x.i.ip, l), c = d + x.cost, e = intra[k];
    if (!e || c < e.cost) intra[k] = { p: net(x.i.ip, l), l, cost: c, nh: nh.get(v).slice(), dir: v === n, rid: v.o.arid }; else if (c === e.cost && !e.dir) joinNh(e.nh, nh.get(v));
  }
  return { dist, nh, intra };
}
function ospfSolve(L, T, inj) { // T : nœuds et voisins (indépendants des routes)
  const out = { rt: {}, t5: [], t3: [], asbr: new Set(), trees: T.trees };
  const range = (n, area, routes) => { // area X range, sur l'ABR
    const res = [], cov = new Set(); for (const g of n.o.ranges.filter(z => z.area === area)) { const comp = Object.entries(routes).filter(([, e]) => e.l >= g.l && net(e.p, g.l) === g.p); g.on = comp.length; if (!comp.length) continue; comp.forEach(([k]) => cov.add(k)); if (!g.noAdv) { res.push({ p: g.p, l: g.l, cost: Math.min(...comp.map(([, e]) => e.cost)) }); if (n.o.disc.int) (n.disc ||= []).push({ p: g.p, l: g.l, ad: n.o.disc.int }); } }
    for (const [k, e] of Object.entries(routes)) if (!cov.has(k)) res.push({ p: e.p, l: e.l, cost: e.cost }); return res;
  };
  for (const n of T.nodes) n.disc = [];
  const abrs = T.nodes.filter(n => n.abr);
  for (const n of abrs) { n.up = {}; for (const X of n.areas) if (X !== '0') { n.up[X] = range(n, X, n.t[X].intra); for (const e of n.up[X]) out.t3.push({ ...e, area: '0', n }); } n.bb = range(n, '0', n.t['0'].intra); }
  for (const n of abrs) {
    const inter = {}; for (const e of out.t3) if (e.area === '0' && e.n !== n && n.t['0'].dist.has(e.n)) { const k = key(e.p, e.l), c = n.t['0'].dist.get(e.n) + e.cost; if (!inter[k] || c < inter[k].cost) inter[k] = { p: e.p, l: e.l, cost: c }; }
    for (const Y of n.areas) if (Y !== '0') { const it = {}; for (const e of [...n.bb, ...Object.values(inter), ...Object.entries(n.up).filter(([z]) => z !== Y).flatMap(z => z[1])]) { const k = key(e.p, e.l); if (!n.t[Y].intra[k] && (!it[k] || e.cost < it[k].cost)) it[k] = e; } for (const e of Object.values(it)) out.t3.push({ p: e.p, l: e.l, cost: e.cost, area: Y, n }); }
  }
  // externes : une LSA 5 par route injectée, après résumé éventuel (summary-address)
  for (const n of T.nodes) {
    let list = Object.values((inj[n.rn] || {})[ospSrc(n.o)] || {}); const o = n.o;
    if (o.defOrig && (o.defOrig.always || n.hasDef)) list = list.concat({ p: 0, l: 0, metric: o.defOrig.metric ?? 1, mt: o.defOrig.mt ?? 2, tag: o.pid });
    const keep = [], cov = new Set(); for (const s of o.sums) { const comp = list.filter(e => e.l && e.l >= s.l && net(e.p, s.l) === s.p); s.on = comp.length; if (!comp.length) continue; comp.forEach(e => cov.add(e)); if (!s.noAdv) { keep.push({ p: s.p, l: s.l, metric: Math.min(...comp.map(e => e.metric)), mt: Math.max(...comp.map(e => e.mt)), tag: s.tag ?? 0, sum: true }); if (o.disc.ext) n.disc.push({ p: s.p, l: s.l, ad: o.disc.ext }); } }
    for (const e of keep.concat(list.filter(z => !cov.has(z)))) out.t5.push({ ...e, n }); if (list.length || Object.keys(o.redist).length) out.asbr.add(n);
  }
  const toNode = (n, s) => { // vers un ASBR : par une area commune, sinon par un ABR (LSA 4)
    let b = null; for (const X of n.areas) { const d = n.t[X].dist.get(s); if (d != null && (!b || d < b.c)) b = { c: d, nh: n.t[X].nh.get(s) }; } if (b) return b;
    const far = a => { let m = null; for (const X of a.areas) { const d = a.t[X].dist.get(s); if (d != null && (m == null || d < m)) m = d; } return m; };
    for (const X of n.abr ? ['0'] : n.areas) for (const a of abrs) { const d = n.t[X].dist.get(a); if (a === n || d == null) continue; let f = far(a); if (f == null && X !== '0') for (const q of abrs) { const g = a.t['0'].dist.get(q), h = far(q); if (g != null && h != null && (f == null || g + h < f)) f = g + h; } if (f != null && (!b || d + f < b.c)) b = { c: d + f, nh: n.t[X].nh.get(a) }; } return b;
  };
  for (const n of T.nodes) {
    const best = {}, o = n.o, put = e => { if (!e.nh || !e.nh.length) return; const k = key(e.p, e.l), c = best[k], a = [e.rank, e.cost, e.fwd || 0], b = c && [c.rank, c.cost, c.fwd || 0], j = b ? a.findIndex((z, i) => z !== b[i]) : 0; if (!c || (j >= 0 && a[j] < b[j])) best[k] = { ...e, k, nh: e.nh.slice(0, o.maxPaths) }; else if (j < 0) joinNh(c.nh, e.nh, o.maxPaths); };
    const own = new Set(n.ifs.map(x => key(x.i.ip, x.i.len)));
    for (const X of n.areas) for (const e of Object.values(n.t[X].intra)) if (!e.dir) put({ ...e, code: 'O', rank: 1, area: X, ad: o.ad.intra, types: ['internal'] });
    for (const e of out.t3) if ((n.abr ? e.area === '0' : n.areas.has(e.area)) && e.n !== n) { const d = n.t[e.area]?.dist.get(e.n); if (d != null) put({ p: e.p, l: e.l, cost: d + e.cost, nh: n.t[e.area].nh.get(e.n), code: 'O IA', rank: 2, area: e.area, ad: o.ad.inter, rid: e.n.o.arid, types: ['internal'] }); }
    for (const e of out.t5) { if (e.n === n) continue; const f = toNode(n, e.n); if (!f) continue; put({ p: e.p, l: e.l, nh: f.nh, tag: e.tag, rid: e.n.o.arid, ad: o.ad.ext, types: ['external', 'type-' + e.mt], ...(e.mt === 1 ? { cost: f.c + e.metric, code: 'O E1', rank: 3 } : { cost: e.metric, fwd: f.c, code: 'O E2', rank: 4 }) }); }
    const src = ospSrc(o), rt = []; for (const e of Object.values(best)) {
      if (own.has(e.k)) continue; let ad = e.ad; for (const d of o.dist) if ((!d.wc || ((e.rid & ~d.wc) >>> 0) === ((d.ip & ~d.wc) >>> 0)) && (d.wc !== 0 || e.rid === d.ip) && (!d.acl || aclMatch(n.r, d.acl, e.p))) ad = d.ad;
      if (!dlOk(n.r, o, 'in', e.nh[0].ifn, null, { p: e.p, l: e.l, tag: e.tag, metric: e.cost, types: e.types, src })) continue; rt.push({ ...e, metric: e.cost, ad, src, tag: e.tag || 0 }); // filtre la table, jamais les LSA
    }
    for (const d of n.disc) rt.push({ k: key(d.p, d.l), p: d.p, l: d.l, code: 'O', src, ad: d.ad, metric: 0, tag: 0, nh: [], null0: true, types: ['internal'] });
    out.rt[n.id] = rt;
  }
  return out;
}

// ================================================================ EIGRP
const wideOf = o => o.style === 'named';
const instId = (rn, o) => rn + '#' + o.as;
function eff(o, i) { const b = { sum: [], sh: true, pas: false, shut: false }, put = s => { if (s) for (const k in b) if (s[k] != null && !(Array.isArray(s[k]) && !s[k].length)) b[k] = s[k]; }; if (o.style === 'classic') { put(i.e[o.as]); b.pas = passiveIn(o, i.name); } else { put(o.afi.default); put(o.afi[i.name]); } return b; }
// classic : 256 × (10^7/débit + délai/10 µs) ; named : 65536 × (10^7/débit + délai en µs)
function eMetric(k, v, wide) { const thr = wide ? Math.floor(1e7 * 65536 / v.bw) : 256 * Math.floor(1e7 / v.bw), lat = Math.floor(wide ? v.dly * 65536 / 1e6 : v.dly * 256 / 1e7); let m = k[0] * thr + Math.floor(k[1] * thr / 255) + k[2] * lat; if (k[4]) m = Math.floor(m * k[4] / (255 + k[3])); return m; }
const ribOf = (o, m) => wideOf(o) ? Math.floor(m / o.rs) : m;
function eigNodes(L) {
  const list = [], onKey = {}, errs = [];
  for (const r of Object.values(L.R)) for (const o of r.eig) {
    if (o.as == null) continue; if (o.arid == null) o.arid = o.rid ?? autoRid(L, r); if (o.arid == null) continue; const X = { id: instId(r.name, o), r, o, rn: r.name, ifs: [] }; list.push(X);
    for (const i of Object.values(r.ifs)) { if (i.ip == null || !ifUp(L, r, i) || !o.nets.some(n => ((i.ip & ~n.wc) >>> 0) === n.ip)) continue; const s = eff(o, i); if (s.shut) continue; const x = { X, o, i, ifn: i.name, key: r.name + '|' + i.name, s, ip: i.ip, bw: bwOf(i), dly: psOf(i, wideOf(o)), nb: [] }; X.ifs.push(x); (onKey[x.key] ||= []).push(x); }
    X.majors = [...new Set(X.ifs.map(x => key(x.ip, classLen(x.ip))))];
  }
  for (const s of L.segs) for (let p = 0; p < s.ends.length; p++) for (let q = p + 1; q < s.ends.length; q++) for (const a of onKey[s.ends[p]] || []) for (const b of onKey[s.ends[q]] || []) {
    if (a.s.pas || b.s.pas || a.o.as !== b.o.as) continue; const say = m => { for (const [u, v] of [[a, b], [b, a]]) errs.push({ rn: u.X.rn, msg: m(u, v) }); }, who = (u, v) => `EIGRP-IPv4 ${u.o.as}: Neighbor ${f4(v.ip)} (${longIf(u.ifn)})`;
    if (net(a.ip, a.i.len) !== net(b.ip, a.i.len)) { say((u, v) => `%DUAL-6-NBRINFO: ${who(u, v)} is blocked: not on common subnet (${f4(u.ip)}/${u.i.len})`); continue; }
    if (a.o.k.join() !== b.o.k.join()) { say((u, v) => `%DUAL-5-NBRCHANGE: ${who(u, v)} is down: K-value mismatch`); continue; } a.nb.push(b); b.nb.push(a);
  }
  return { list, errs };
}
const sumM = (o, p, l) => o.sumM.find(z => z.p === p && z.l === l); // summary-metric : métrique fixe et distance du résumé
const eCtx = (e, o) => ({ p: e.p, l: e.l, tag: e.vec.ext ? e.vec.ext.tag : 0, types: [e.vec.ext ? 'external' : 'internal'], src: eigSrc(o) });
// table annoncée par l'interface y. Une route apprise que la table de routage n'utilise pas n'est pas annoncée.
function adverts(T, y, src) {
  const o = y.o, r = y.X.r, out = {}, mine = T[y.X.id], sums = y.s.sum.map(s => ({ ...s, list: [] })), autos = {}, majors = o.auto ? new Set(y.X.majors) : null, here = majors ? key(y.ip, classLen(y.ip)) : null, S = src[y.X.rn] || {};
  for (const [k, e] of Object.entries(mine)) {
    if (!e.conn && !e.red && S[k] && S[k] !== eigSrc(o)) continue;
    if (o.stub && !(e.conn ? o.stub.connected : e.red ? o.stub.redistributed || (e.red.src === 'static' && o.stub.static) : false)) continue;
    const c = sums.find(s => e.l > s.l && net(e.p, s.l) === s.p); if (c) { c.list.push(e); if (!(c.leak && rmEval(r, c.leak, eCtx(e, o)).ok)) continue; }
    if (majors && !(e.vec.ext && !e.conn)) { const cl = classLen(e.p), M = key(e.p, cl); if (e.l > cl && M !== here && majors.has(M)) { (autos[M] ||= []).push(e); continue; } }
    if (y.s.sh && (e.conn ? e.ifn === y.ifn : e.succ.some(h => h.ifn === y.ifn))) continue;
    out[k] = { p: e.p, l: e.l, vec: e.vec };
  }
  const sm = (p, l, list) => { const b = list.reduce((a, e) => e.fd < a.fd ? e : a), m = sumM(o, p, l); out[key(p, l)] = { p, l, vec: { ...b.vec, ...(m && m.v5 ? { bw: m.v5[0], dly: m.v5[1] * 1e7 } : {}), orig: o.arid, on: y.X.rn, ext: null } }; };
  if (!o.stub || o.stub.summary) { for (const s of sums) if (s.list.length) sm(s.p, s.l, s.list); for (const [M, l] of Object.entries(autos)) { const q = parsePfx(M); sm(q.p, q.l, l); } }
  for (const [k, e] of Object.entries(out)) if (!dlOk(r, o, 'out', y.ifn, null, eCtx(e, o))) delete out[k]; else e.vec = offset(r, o, 'out', y.ifn, e);
  return out;
}
function offset(r, o, dir, ifn, e) { let add = 0; for (const f of o.off) if (f.dir === dir && (!f.ifn || f.ifn === ifn) && (f.acl === '0' || aclMatch(r, f.acl, e.p))) { add = f.n; break; } return add ? { ...e.vec, dly: e.vec.dly + (wideOf(o) ? add * 1e6 / 65536 : add * 1e7 / 256) } : e.vec; } // offset-list : la valeur s'ajoute par le délai
function eigSolve(L, E, inj, src) {
  const own = {}, out = { top: {}, rt: {}, dup: [] };
  for (const X of E.list) {
    const { o, id } = X, t = own[id] = {}, w = wideOf(o);
    for (const x of X.ifs) { const v = { bw: x.bw, dly: x.dly, hops: 0, orig: o.arid, on: X.rn, ext: null }, k = key(x.ip, x.i.len); t[k] ||= { p: net(x.ip, x.i.len), l: x.i.len, conn: longIf(x.ifn), ifn: x.ifn, vec: v, fd: eMetric(o.k, v, w), succ: [], cands: [] }; }
    for (const e of Object.values((inj[X.rn] || {})[eigSrc(o)] || {})) { const k = key(e.p, e.l); if (t[k]) continue; const v = { ...e.vec, hops: 0, orig: o.arid, on: X.rn, ext: { src: e.from.src, metric: e.from.metric, tag: e.tag || 0 } }; t[k] = { p: e.p, l: e.l, red: e.from, vec: v, fd: eMetric(o.k, v, w), succ: [], cands: [] }; }
  }
  let T = own;
  for (let it = 0; it < 60; it++) {
    const nx = {}; out.dup = [];
    for (const X of E.list) {
      const { r, o, id } = X, t = nx[id] = {}, w = wideOf(o); for (const [k, e] of Object.entries(own[id])) t[k] = { ...e, succ: [], cands: [] };
      for (const x of X.ifs) for (const y of x.nb) for (const [k, e] of Object.entries(adverts(T, y, src))) {
        if (e.vec.hops >= 100) continue; if (e.vec.orig === o.arid) { if (e.vec.on !== X.rn) out.dup.push({ rn: X.rn, k }); continue; } if (!dlOk(r, o, 'in', x.ifn, null, eCtx(e, o))) continue;
        const av = offset(r, o, 'in', x.ifn, e), v = { ...av, bw: Math.min(av.bw, x.bw), dly: av.dly + x.dly, hops: e.vec.hops + 1 };
        (t[k] ||= { p: e.p, l: e.l, fd: Infinity, succ: [], cands: [] }).cands.push({ ifn: x.ifn, gw: y.ip, nbr: y.X.rn, rd: eMetric(o.k, av, w), metric: eMetric(o.k, v, w), vec: v });
      }
      for (const e of Object.values(t)) { e.cands.sort((a, b) => a.metric - b.metric || a.gw - b.gw); if (!e.cands.length) continue; const int = e.cands.filter(c => !c.vec.ext), pool = int.length ? int : e.cands, b = pool[0]; e.rfd = b.metric; e.rvec = b.vec; const succ = pool.filter(c => c.metric === b.metric); if (e.conn || e.red) continue; e.fd = b.metric; e.vec = b.vec; e.succ = succ; }
    }
    const sig = q => JSON.stringify(Object.entries(q).map(([n, t]) => [n, Object.keys(t).sort().map(k => [k, t[k].fd, t[k].vec.ext && t[k].vec.ext.tag, t[k].cands.map(c => [c.gw, c.rd, c.metric])])]));
    const same = sig(nx) === sig(T); T = nx; if (same) break;
  }
  out.top = T;
  for (const X of E.list) {
    const { r, o, id } = X, t = T[id], rt = out.rt[id] = [], srcId = eigSrc(o);
    for (const [k, e] of Object.entries(t)) {
      if (e.conn || !e.cands.length) continue; const ext = !!e.rvec.ext, use = e.cands.filter(c => !!c.vec.ext === ext && (c.metric === e.rfd || (c.rd < e.rfd && c.metric <= o.variance * e.rfd))).slice(0, o.maxPaths), mx = Math.max(...use.map(c => c.metric));
      let ad = ext ? o.adExt : o.adInt; if (!ext) for (const d of o.dist) if ((!d.wc ? use[0].gw === d.ip : ((use[0].gw & ~d.wc) >>> 0) === ((d.ip & ~d.wc) >>> 0)) && (!d.acl || aclMatch(r, d.acl, e.p))) ad = d.ad; // distance par source : routes internes seulement
      rt.push({ k, p: e.p, l: e.l, code: ext ? 'D EX' : 'D', src: srcId, ad, metric: ribOf(o, e.rfd), tag: ext ? e.rvec.ext.tag : 0, vec: e.rvec, types: [ext ? 'external' : 'internal'], nh: use.map(c => ({ ifn: c.ifn, gw: c.gw, metric: ribOf(o, c.metric), vec: c.vec, share: Math.floor(mx / c.metric) })) });
    }
    const disc = (p, l, ad, auto) => { const comp = Object.values(t).filter(e => !e.sum && e.l > l && net(e.p, l) === p && (!auto || !e.vec.ext)); if (!comp.length) return; const b = comp.reduce((a, e) => e.fd < a.fd ? e : a), k = key(p, l), j = rt.findIndex(z => z.k === k); t[k] = { ...(t[k] || { p, l, succ: [], cands: [] }), p, l, fd: b.fd, vec: { ...b.vec, ext: null }, sum: true, succ: [] }; if (ad >= 255) return; if (j >= 0) rt.splice(j, 1); rt.push({ k, p, l, code: 'D', src: srcId, ad, metric: ribOf(o, b.fd), tag: 0, vec: b.vec, types: ['internal'], null0: true, nh: [] }); };
    for (const x of X.ifs) for (const s of x.s.sum) disc(s.p, s.l, sumM(o, s.p, s.l)?.ad ?? s.ad ?? 5); if (o.auto && X.majors.length > 1) for (const M of X.majors) { const q = parsePfx(M); disc(q.p, q.l, 5, true); }
  }
  return out;
}

// ================================================================ BGP (IPv4 unicast)
const lpmIn = (rib, ip) => { let b = null; for (const e of rib || []) if (net(ip, e.l) === e.p && (!b || e.l > b.l)) b = e; return b; };
const ownerOf = (L, ip) => { for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) if (i.ip === ip && ifUp(L, r, i)) return r; return null; };
const bgpRid = (L, r) => r.bgp.arid ??= r.bgp.rid ?? autoRid(L, r);
function bgpSessions(L, rib) {
  const out = {}, srcIp = (r, n, ip) => { if (n.us) { const i = r.ifs[n.us]; return i && ifUp(L, r, i) ? i.ip : null; } const e = lpmIn(rib[r.name], ip), h = e && e.nh[0]; return h && r.ifs[h.ifn] ? r.ifs[h.ifn].ip : null; };
  for (const r of Object.values(L.R)) if (r.bgp) for (const [ip, n] of Object.entries(r.bgp.nb)) {
    const a = ip4(ip), B = ownerOf(L, a), ib = n.ras === r.bgp.asn, s = out[r.name + '|' + ip] = { rn: r.name, ip, n, ib, st: 'Idle' }; if (n.ras == null || n.shut) continue; const me = srcIp(r, n, a);
    const conn = connectedOf(L, r).some(c => net(a, c.l) === c.p); if (!ib && !conn) continue; if (me == null) continue; s.st = 'Active'; if (!B || !B.bgp) continue; const back = Object.entries(B.bgp.nb).find(([q]) => ip4(q) === me); if (!back || back[1].shut) continue;
    if (n.ras !== B.bgp.asn || back[1].ras !== r.bgp.asn) { s.st = 'Idle'; s.why = 'as'; continue; } if (srcIp(B, back[1], me) !== a) continue; s.st = 'Established'; s.me = me; s.B = B; s.back = back[1];
  }
  return out;
}
const bCmp = (a, b) => b.w - a.w || b.lp - a.lp || !!b.local - !!a.local || a.as.length - b.as.length || 'ie?'.indexOf(a.o) - 'ie?'.indexOf(b.o) || (a.med || 0) - (b.med || 0) || !!b.ebgp - !!a.ebgp || a.prid - b.prid;
function bgpSolve(L, inj, rib) {
  const sess = bgpSessions(L, rib), out = { sess, tbl: {}, best: {}, rt: {}, adv: {} }, Rs = Object.values(L.R).filter(r => r.bgp), own = {};
  for (const r of Rs) {
    const b = r.bgp, l = own[r.name] = [], loc = { as: [], nh: 0, lp: 100, w: 32768, local: true, prid: bgpRid(L, r), from: null };
    for (const n of b.nets) { const e = (rib[r.name] || []).find(z => z.k === n.k && z.code !== 'L'); if (e) l.push({ ...loc, k: n.k, p: n.p, l: n.l, med: e.metric || 0, o: 'i', nh: e.nh[0]?.gw || 0 }); }
    for (const e of Object.values((inj[r.name] || {})[bgpSrc(b)] || {})) { const k = key(e.p, e.l); if (!l.some(z => z.k === k)) l.push({ ...loc, k, p: e.p, l: e.l, med: e.metric, o: '?', nh: e.from.gw || 0 }); }
  }
  let best = {}; const filt = (r, n, d, x) => { const pl = n['pl' + d], rm = n['rm' + d]; if (pl && !plMatch(r, pl, x.p, x.l)) return null; if (!rm) return x; const q = rmEval(r, rm, { p: x.p, l: x.l, metric: x.med, tag: 0, types: x.local ? ['local'] : [x.ebgp ? 'external' : 'internal'] }); if (!q.ok) return null; const y = { ...x }; if (q.set.metric != null) y.med = [].concat(q.set.metric)[0]; if (q.set.lp != null) y.lp = q.set.lp; if (q.set.weight != null) y.w = q.set.weight; return y; };
  for (let it = 0; it < 30; it++) {
    const tbl = {}; for (const r of Rs) { tbl[r.name] = {}; for (const x of own[r.name]) (tbl[r.name][x.k] ||= []).push(x); }
    out.adv = {}; for (const s of Object.values(sess)) if (s.st === 'Established') { // s : le côté qui envoie
      const r = L.R[s.rn], sup = supp(r, best[s.rn]), B = s.B, list = out.adv[s.rn + '|' + s.ip] = [];
      for (const x of Object.values(best[s.rn] || {})) {
        if (sup.has(x.k) || (s.ib && !x.local && !x.ebgp)) continue; let y = filt(r, s.n, 'Out', { ...x, med: s.ib || x.local ? x.med : null }); if (!y) continue; if (!s.ib) y = { ...y, as: [r.bgp.asn, ...y.as], lp: 100, nh: s.me }; else if (x.local || s.n.nhs) y = { ...y, nh: x.local && x.nh && !s.n.nhs ? x.nh : s.me }; list.push(y);
        if (y.as.includes(B.bgp.asn)) continue; let z = { ...y, local: false, agg: false, ebgp: !s.ib, w: 0, prid: bgpRid(L, r), from: f4(s.me) }; z = filt(B, s.back, 'In', z); if (z) (tbl[B.name][z.k] ||= []).push(z);
      }
    }
    const nb = {}; for (const r of Rs) {
      const t = tbl[r.name]; for (const g of r.bgp.aggs) if (Object.values(t).flat().some(x => x.l > g.l && net(x.p, g.l) === g.p)) (t[g.k] ||= []).push({ as: [], nh: 0, lp: 100, w: 32768, local: true, agg: true, prid: bgpRid(L, r), from: null, k: g.k, p: g.p, l: g.l, med: 0, o: 'i' });
      nb[r.name] = {}; for (const [k, l] of Object.entries(t)) { for (const x of l) { const e = x.local ? null : lpmIn(rib[r.name], x.nh); x.valid = x.local || (!!e && !e.null0 && e.l > 0 && !(e.src === bgpSrc(r.bgp) && e.k === k)); } l.sort(bCmp); const v = l.find(x => x.valid); if (v) nb[r.name][k] = v; }
    }
    out.tbl = tbl; const sig = q => JSON.stringify(q), same = sig(nb) === sig(best); best = nb; if (same) break;
  }
  out.best = best;
  for (const r of Rs) out.rt[r.name] = Object.values(best[r.name]).filter(x => !x.local || x.agg).map(x => ({ k: x.k, p: x.p, l: x.l, code: 'B', src: bgpSrc(r.bgp), ad: x.agg ? r.bgp.ad[2] : x.ebgp ? r.bgp.ad[0] : r.bgp.ad[1], metric: x.med || 0, tag: x.as[0] || 0, via: x.nh, as: x.as, ibgp: !x.local && !x.ebgp, null0: !!x.agg, types: [x.agg ? 'local' : x.ebgp ? 'external' : 'internal'], nh: x.agg ? [] : resolve(rib[r.name], x.nh) }));
  return out;
}
const supp = (r, best) => { const s = new Set(); for (const g of r.bgp.aggs) if (g.only) for (const x of Object.values(best || {})) if (x.l > g.l && net(x.p, g.l) === g.p) s.add(x.k); return s; };
const resolve = (rib, nh) => { let ip = nh; for (let i = 0; i < 5; i++) { const e = lpmIn(rib, ip); if (!e || !e.nh.length) return []; if (e.nh[0].gw == null) return [{ ifn: e.nh[0].ifn, gw: ip }]; if (e.code !== 'B') return e.nh.map(h => ({ ifn: h.ifn, gw: h.gw })); ip = e.nh[0].gw; } return []; };

// ================================================================ table de routage : la plus petite distance l'emporte, préfixe par préfixe
function ribFor(L, C, r) {
  const M = {}, L32 = [], put = e => { const o = M[e.k]; if (e.ad >= 255) return; if (!o || e.ad < o.ad || (e.ad === o.ad && e.src !== o.src && e.metric < o.metric)) M[e.k] = e; };
  for (const c of connectedOf(L, r)) { put({ k: key(c.p, c.l), p: c.p, l: c.l, code: 'C', src: 'connected', ad: 0, metric: 0, tag: 0, types: ['internal'], nh: [{ ifn: c.ifn, gw: null }] }); if (c.l < 32) L32.push({ k: f4(c.ip) + '/32', p: c.ip, l: 32, code: 'L', src: 'local', ad: 0, metric: 0, tag: 0, nh: [{ ifn: c.ifn, gw: null }] }); }
  for (const s of r.statics) { const h = staticNh(L, r, s); if (h) { const k = key(s.p, s.l), o = M[k]; if (o && o.src === 'static' && o.ad === s.ad && h.ifn !== 'Null0') o.nh.push(h); else put({ k, p: s.p, l: s.l, code: 'S', src: 'static', ad: s.ad, metric: 0, tag: s.tag || 0, types: ['internal'], nh: h.ifn === 'Null0' ? [] : [h], null0: h.ifn === 'Null0', ifOnly: h.gw == null }); } }
  for (const o of r.osp) for (const e of C.ospf.rt[r.name + '#' + o.pid] || []) put(e); for (const o of r.eig) for (const e of C.eig.rt[instId(r.name, o)] || []) put(e); if (r.bgp) for (const e of C.bgp.rt[r.name] || []) if (e.null0 || e.nh.length) put(e);
  return Object.values(M).concat(L32).sort(byPfx);
}
// ================================================================ redistribution : ce que r injecte dans chacun de ses protocoles
function covered(C, r, q) { // réseaux connectés couverts par le protocole source : ils sont redistribués avec lui (IPv4)
  const n = q.startsWith('ospf') ? C.on.nodes.find(z => z.r === r && ospSrc(z.o) === q) : q.startsWith('eigrp') ? C.en.list.find(z => z.r === r && eigSrc(z.o) === q) : null; return new Set(n ? n.ifs.map(x => key(x.i.ip, x.i.len)) : []);
}
function injFor(L, C, r, rib) {
  const out = {}, why = []; const T = [...r.osp.map(o => ({ k: 'ospf', o, id: ospSrc(o) })), ...r.eig.filter(o => o.as != null).map(o => ({ k: 'eigrp', o, id: eigSrc(o) })), ...(r.bgp ? [{ k: 'bgp', o: r.bgp, id: bgpSrc(r.bgp) }] : [])];
  for (const t of T) {
    const m = out[t.id] = {}, mine = covered(C, r, t.id), qs = Object.keys(t.o.redist).sort((a, b) => (b === 'connected') - (a === 'connected'));
    for (const q of qs) {
      const d = t.o.redist[q], cov = covered(C, r, q), drop = (e, w) => why.push({ to: t.id, from: q, k: e.k, w });
      for (const e of rib) {
        if (e.code === 'L' || !(e.src === q || (e.code === 'C' && cov.has(e.k))) || (e.null0 && q.startsWith('ospf'))) continue; if (e.code === 'C' && mine.has(e.k)) continue; if (m[e.k]) continue;
        if (e.l === 0 && t.k !== 'eigrp') { drop(e, 'default'); continue; } // la route par défaut demande default-information originate
        if (e.ibgp && !r.bgp.rint) { drop(e, 'ibgp'); continue; }
        if (q.startsWith('ospf')) { const ty = e.code === 'O E1' ? 'e1' : e.code === 'O E2' ? 'e2' : 'int', ok = d.match || (t.k === 'bgp' ? ['int'] : ['int', 'e1', 'e2']); if (!ok.includes(ty)) { drop(e, 'match'); continue; } }
        if (t.k === 'ospf' && r.old && !d.subnets && e.l !== classLen(e.p)) { drop(e, 'subnets'); continue; }
        const x = { p: e.p, l: e.l, tag: e.tag || 0, metric: e.metric, ifn: e.nh[0]?.ifn, types: e.types || ['internal'], src: q }; let set = {};
        if (d.rm) { const v = rmEval(r, d.rm, x); if (!v.ok) { drop(e, 'route-map'); continue; } set = v.set || {}; }
        if (t.k !== 'bgp' && !(dlOk(r, t.o, 'out', null, q, x) && (t.k !== 'ospf' || dlOk(r, t.o, 'out', null, null, x)))) { drop(e, 'distribute-list'); continue; }
        const from = { src: q, metric: e.metric, code: e.code, gw: e.nh[0]?.gw || 0 }, z = { p: e.p, l: e.l, tag: set.tag ?? d.tag ?? e.tag ?? 0, from };
        if (t.k === 'ospf') { z.metric = one(set.metric) ?? d.metric ?? t.o.defMet ?? (q.startsWith('bgp') ? 1 : q.startsWith('ospf') && e.code !== 'C' ? e.metric : 20); z.mt = set.mt ?? d.mt ?? 2; }
        else if (t.k === 'bgp') z.metric = one(set.metric) ?? d.metric ?? t.o.defMet ?? e.metric;
        else {
          const v5 = five(set.metric) || five(d.metric) || five(t.o.defMet), i = r.ifs[e.nh[0]?.ifn]; // cinq valeurs, ou une métrique déductible : statique, connectée, autre AS EIGRP
          if (v5) z.vec = { bw: v5[0], dly: v5[1] * 1e7 }; else if (e.code === 'C' || q === 'static') z.vec = { bw: i ? bwOf(i) : 10000000, dly: i ? psOf(i, wideOf(t.o)) : 0 }; else if (q.startsWith('eigrp') && e.vec) z.vec = { bw: e.vec.bw, dly: e.vec.dly }; else { drop(e, 'metric'); continue; }
        }
        m[e.k] = z;
      }
    }
  }
  return { out, why };
}
const one = m => m == null ? null : Array.isArray(m) ? m.length === 1 ? m[0] : null : m, five = m => Array.isArray(m) && m.length === 5 ? m : null;

// ================================================================ l'équilibre
function compute(L) {
  const old = L.c, C = L.c = { on: ospfNodes(L), en: eigNodes(L), rib: old ? { ...old.rib } : {}, why: {}, osc: null }, Rs = (L.spec.order || Object.keys(L.R)).map(n => L.R[n]);
  for (const n of C.on.nodes) { n.t = {}; for (const X of n.areas) n.t[X] = ospfTree(n, X); }
  const inj = L.st.inj, src = L.st.src, sj = x => JSON.stringify(x), sig = {}; for (const r of Rs) { inj[r.name] ||= {}; src[r.name] ||= {}; if (!C.rib[r.name]) C.rib[r.name] = []; }
  const ribSig = b => b.map(e => [e.k, e.src, e.ad, e.metric, e.tag, e.via, e.nh.map(h => h.ifn + h.gw).join()].join('|')).join(';');
  const solve = () => { for (const n of C.on.nodes) n.hasDef = (C.rib[n.rn] || []).some(e => e.l === 0 && e.src !== ospSrc(n.o)); C.ospf = ospfSolve(L, C.on, inj); C.eig = eigSolve(L, C.en, inj, src); C.bgp = bgpSolve(L, inj, C.rib); };
  let dirty = true, calm = 0, last = [];
  for (let step = 0; step < 60 * Rs.length && calm < Rs.length; step++) { // un routeur à la fois : la réalité non plus n'est pas synchrone
    const r = Rs[step % Rs.length]; if (dirty) { solve(); dirty = false; }
    const b = ribFor(L, C, r), j = injFor(L, C, r, b), s = Object.fromEntries(b.filter(e => e.code !== 'L').map(e => [e.k, e.src])), g = ribSig(b) + sj(j.out) + sj(s); C.why[r.name] = j.why;
    if (sig[r.name] === g) { calm++; continue; } sig[r.name] = g; if (sj(inj[r.name]) !== sj(j.out) || sj(src[r.name]) !== sj(s) || ribSig(C.rib[r.name]) !== ribSig(b)) dirty = true; C.rib[r.name] = b; inj[r.name] = j.out; src[r.name] = s; calm = dirty ? 0 : calm + 1; last = [r.name, ...last].slice(0, 8);
  }
  if (calm < Rs.length) C.osc = [...new Set(last)]; // jamais d'équilibre : routes qui battent
  meta(L, C); logs(L, C, old); return C;
}
function meta(L, C) { // âge des routes, stable tant qu'elles ne changent pas
  const rt = {}; for (const [rn, b] of Object.entries(C.rib)) for (const e of b) if (!'CLS'.includes(e.code)) { const k = rn + '|' + e.k, g = e.src + e.metric + e.nh.map(h => h.gw).join(), o = L.st.rt[k]; rt[k] = o && o.g === g ? o : { g, t: L.st.booted ? now() : now() - 252000 - hash(k) % 90000 }; } L.st.rt = rt;
}
function emit(L, rn, line, sys, t) { const r = L.R[rn], s = stamp(t) + line; if (L.quiet) return; if (sys) { r.log.push(s); if (r.log.length > 200) r.log.shift(); } r.out.push(s); }
const PN = s => s.split(' ')[0];
function rtDiff(L, r, a, b) { // debug ip routing
  const A = Object.fromEntries(a.map(e => [e.k, e])), B = Object.fromEntries(b.map(e => [e.k, e])), say = t => r.out.push(stamp() + 'RT: ' + t), g = e => e.nh[0]?.gw != null ? f4(e.via ?? e.nh[0].gw) : e.null0 ? 'Null0' : '0.0.0.0', m = e => `${PN(e.src)} metric [${e.ad}/${e.metric}]`;
  for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) { const x = A[k], y = B[k]; if (x && y && x.src === y.src && x.ad === y.ad && x.metric === y.metric && g(x) === g(y)) continue; if (x && y && x.src !== y.src && y.ad < x.ad) say(`closer admin distance for ${k.split('/')[0]}, flushing ${Math.max(1, x.nh.length)} routes`); else if (x) { say(`del ${k} via ${g(x)}, ${m(x)}`); if (!y) say(`delete subnet route to ${k}`); } if (y) say(`add ${k} via ${g(y)}, ${m(y)}`); }
}
function logs(L, C, old) {
  const cur = {}, t0 = now() - 7340000;
  for (const n of C.on.nodes) for (const x of n.ifs) for (const y of x.nb) cur[`o|${n.id}|${x.ifn}|${y.n.o.arid}`] = { rn: n.rn, up: `%OSPF-5-ADJCHG: Process ${n.o.pid}, Nbr ${f4(y.n.o.arid)} on ${longIf(x.ifn)} from LOADING to FULL, Loading Done`, dn: `%OSPF-5-ADJCHG: Process ${n.o.pid}, Nbr ${f4(y.n.o.arid)} on ${longIf(x.ifn)} from FULL to DOWN, Neighbor Down: Interface down or detached` };
  for (const X of C.en.list) for (const x of X.ifs) for (const y of x.nb) { const w = `%DUAL-5-NBRCHANGE: EIGRP-IPv4 ${X.o.as}: Neighbor ${f4(y.ip)} (${longIf(x.ifn)})`; cur[`e|${X.id}|${x.ifn}|${y.ip}`] = { rn: X.rn, up: w + ' is up: new adjacency', dn: w + ' is down: interface down' }; }
  for (const s of Object.values(C.bgp.sess)) if (s.st === 'Established') cur[`b|${s.rn}|${s.ip}`] = { rn: s.rn, up: `%BGP-5-ADJCHANGE: neighbor ${s.ip} Up `, dn: `%BGP-5-ADJCHANGE: neighbor ${s.ip} Down Peer closed the session` };
  for (const [k, c] of Object.entries(cur)) { const o = L.st.en[k]; c.t = o ? o.t : L.st.booted ? now() : t0; if (!o) emit(L, c.rn, c.up, true); } for (const [k, c] of Object.entries(L.st.en)) if (!cur[k]) emit(L, c.rn, c.dn, true);
  for (const e of [...C.on.errs, ...C.en.errs]) { const k = 'x|' + e.rn + e.msg; cur[k] = { rn: e.rn, t: 0, up: e.msg, dn: '' }; if (!L.st.en[k]) { if (L.st.booted) emit(L, e.rn, e.msg, true); else L.R[e.rn].log.push(stamp(now() - 95000) + e.msg); } }
  for (const k of Object.keys(L.st.en)) if (k[0] === 'x' && !cur[k]) L.R[L.st.en[k].rn].out = L.R[L.st.en[k].rn].out.filter(z => !/: $/.test(z));
  if (!L.st.booted) { L.st.booted = 1; for (const [rn, l] of Object.entries(L.spec.logs || {})) l.forEach((m, j) => L.R[rn].log.push(stamp(now() - 640000 + j * 61000) + m)); }
  if (old && !L.quiet) for (const r of Object.values(L.R)) if (r.dbg.rt) rtDiff(L, r, old.rib[r.name] || [], C.rib[r.name]); L.st.en = cur;
}

// ================================================================ acheminement
const lookup = (L, rn, ip) => lpmIn(L.c.rib[rn], ip);
const owns = (L, r, ip) => Object.values(r.ifs).some(i => i.ip === ip && ifUp(L, r, i));
function hop(L, rn, h, dst) { // le routeur qui répond à l'adresse visée sur ce segment
  const k = rn + '|' + h.ifn, s = L.segOf[k], want = h.gw ?? dst; if (!s) return null;
  for (const e of s.ends) { if (e === k) continue; const [on, oi] = e.split('|'), i = L.R[on].ifs[oi]; if (i.ip === want && ifUp(L, L.R[on], i)) return { rn: on, ip: i.ip }; } return null;
}
function walk(L, from, dst, src) {
  const hops = [], seen = {}; let cur = from;
  for (let ttl = 0; ttl < 30; ttl++) {
    const r = L.R[cur]; if (owns(L, r, dst)) return { ok: true, hops, end: cur }; const e = lookup(L, cur, dst); if (!e || e.null0 || !e.nh.length) return { ok: false, why: 'U', at: cur, hops, none: !e, null0: !!(e && e.null0) };
    const nx = hop(L, cur, e.nh[hash(dst + '|' + (src || 0)) % e.nh.length], dst); if (!nx) return { ok: false, why: '.', at: cur, hops }; hops.push(nx); seen[cur] = (seen[cur] || 0) + 1; cur = nx.rn;
  }
  return { ok: false, why: '.', hops, loop: true };
}
function srcFor(L, rn, dst) { const e = lookup(L, rn, dst), h = e && e.nh[0], i = h && L.R[rn].ifs[h.ifn]; return i ? i.ip : null; }
function ping(L, rn, dst, src) { const s = src ?? srcFor(L, rn, dst), a = walk(L, rn, dst, s); if (!a.ok) return { r: a.why, none: a.none && a.at === rn }; if (owns(L, L.R[rn], dst)) return { r: '!' }; if (s == null) return { r: '.' }; const b = walk(L, a.end, s, dst); return { r: b.ok && b.end === rn ? '!' : '.' }; }

// ================================================================ API des objectifs
const route = (L, rn, p) => { const q = parsePfx(p); return (L.c.rib[rn] || []).find(e => e.k === q.k && e.code !== 'L') || null; };
const api = {
  R: (L, rn) => L.R[rn], ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))), route, code: (L, rn, p) => route(L, rn, p)?.code || null, routes: (L, rn) => L.c.rib[rn] || [],
  via: (L, rn, p) => { const e = route(L, rn, p); return e ? e.nh.map(h => { const n = hop(L, rn, h, e.p); return n && n.rn; }) : []; },
  ospf: (L, rn, pid = 1) => L.R[rn].osp.find(o => o.pid === pid) || null, eig: (L, rn, as = 100) => L.R[rn].eig.find(o => o.as === as) || null, bgp: (L, rn) => L.R[rn].bgp,
  nbr: (L, a, b) => L.c.on.nodes.some(n => n.rn === a && n.ifs.some(x => x.nb.some(y => y.n.rn === b))) || L.c.en.list.some(X => X.rn === a && X.ifs.some(x => x.nb.some(y => y.X.rn === b))) || Object.values(L.c.bgp.sess).some(s => s.rn === a && s.st === 'Established' && s.B.name === b),
  inj: (L, rn, to, p) => { const m = (L.st.inj[rn] || {})[to] || {}; return p ? m[parsePfx(p).k] || null : Object.keys(m); },
  t5: (L, p) => L.c.ospf.t5.filter(e => key(e.p, e.l) === p).map(e => e.n.rn), lsa5: (L, p) => L.c.ospf.t5.find(e => key(e.p, e.l) === p) || null,
  top: (L, rn, p, as = 100) => (L.c.eig.top[rn + '#' + as] || {})[p] || null, tbl: (L, rn, p) => (L.c.bgp.tbl[rn] || {})[p] || null,
  ping: (L, rn, dst, src) => ping(L, rn, ip4(dst), src ? ip4(src) : null).r === '!', path: (L, rn, dst, src) => walk(L, rn, ip4(dst), src ? ip4(src) : null).hops.map(h => h.rn),
  loop: (L, rn, dst) => !!walk(L, rn, ip4(dst), null).loop, noStatic: (L, list) => (list || Object.keys(L.R)).every(rn => L.R[rn].statics.length <= (L.spec.routers[rn].statics || 0)),
  aclMatch, plMatch, rmEval, ip4, f4, key, parsePfx, longIf, ifUp,
};
function linkState(L, seg) { // état d'un lien pour la topologie : protocoles réellement voisins
  if (seg.ends.some(k => { const [rn, ifn] = k.split('|'); return !ifUp(L, L.R[rn], L.R[rn].ifs[ifn]); })) return { st: 'down', on: [] };
  const [a, b] = seg.ends, on = new Set(), want = new Set(), C = L.c; for (const n of C.on.nodes) for (const x of n.ifs) if (seg.ends.includes(x.key)) { want.add('OSPF'); if (x.nb.some(y => seg.ends.includes(y.key))) on.add('OSPF'); }
  for (const X of C.en.list) for (const x of X.ifs) if (seg.ends.includes(x.key)) { const t = 'EIGRP ' + X.o.as; want.add(t); if (x.nb.some(y => seg.ends.includes(y.key))) on.add(t); }
  const ipOf = k => { const [rn, ifn] = k.split('|'); return f4(L.R[rn].ifs[ifn].ip || 0); }; for (const [k, z] of [[a, b], [b, a]]) { const s = C.bgp.sess[k.split('|')[0] + '|' + ipOf(z)]; if (s) { want.add('BGP'); if (s.st === 'Established') on.add('BGP'); } } return { st: on.size ? 'full' : want.size ? 'idle' : 'none', on: [...on], want: [...want] };
}
const N = G.NRD = {
  ip4, f4, l2m, bits, validMask, net, key, classLen, parsePfx, hash, now, stamp, MON, normIf, longIf, bwOf, dlyOf, psOf, isLo, mkIf, mkSet, mkEig, mkOsp, mkBgp, createLab, session, snapshot, restore, compute, ev, emit, ifUp, connectedOf, autoRid,
  aclMatch, plMatch, rmEval, eigSrc, ospSrc, bgpSrc, costOf, passiveIn, wideOf, instId, eff, eMetric, ribOf, lpmIn, lookup, walk, ping, linkState, supp, bCmp, bgpRid, PN, api,
};
})(typeof window !== 'undefined' ? window : globalThis);

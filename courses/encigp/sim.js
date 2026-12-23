/* Uptime — cours EIGRP et OSPF avancé : modèle du réseau et protocoles, sans DOM.
   Trois plans de contrôle calculés à partir de la configuration : EIGRP pour IPv4 (métrique classique, DUAL en régime
   établi), OSPFv2 (LSA 1 à 5 et 7, SPF, ABR, ASBR) et OSPFv3 pour IPv6. La partie OSPFv2 part du moteur du cours OSPF.
   L'interpréteur de commandes IOS XE est dans engine.js. */
(function (G) {
'use strict';
// ---------------------------------------------------------------- outils
const ip2n = s => { if (typeof s !== 'string') return null; const p = s.split('.'); if (p.length !== 4) return null; let n = 0; for (const x of p) { if (!/^\d{1,3}$/.test(x)) return null; const v = +x; if (v > 255) return null; n = n * 256 + v; } return n; };
const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const bits = m => { let c = 0; m = m >>> 0; while (m) { c += m & 1; m >>>= 1; } return c; };
const validMask = m => { const inv = (~m) >>> 0; return ((inv + 1) & inv) === 0; };
const len2mask = l => l <= 0 ? 0 : (0xFFFFFFFF << (32 - l)) >>> 0;
const netOf = (a, m) => (a & m) >>> 0;
const pk = (p, m) => n2ip(p) + '/' + bits(m);
const FULLM = 0xFFFFFFFF;
const classful = ip => { const a = ip >>> 24; return a < 128 ? 0xFF000000 : a < 192 ? 0xFFFF0000 : 0xFFFFFF00; };
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const now = () => Date.now();
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const stamp = () => { const d = new Date(), z = (n, w) => String(n).padStart(w, '0'); return `*${MON[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${z(d.getHours(), 2)}:${z(d.getMinutes(), 2)}:${z(d.getSeconds(), 2)}.${z(d.getMilliseconds(), 3)}: `; };

const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['tengigabitethernet', 'Te', 'TenGigabitEthernet'], ['fastethernet', 'Fa', 'FastEthernet'], ['serial', 'Se', 'Serial'], ['loopback', 'Lo', 'Loopback'], ['tunnel', 'Tu', 'Tunnel']];
function normIf(t) {
  const m = /^([a-z-]+)\s*(\d+(?:\/\d+)*)$/i.exec(String(t).trim()); if (!m) return null;
  const k = m[1].toLowerCase();
  const hits = IFT.filter(x => x[0].startsWith(k) || x[1].toLowerCase() === k);
  return hits.length === 1 ? hits[0][1] + m[2] : null;
}
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const defBw = n => ({ Gi: 1000000, Te: 10000000, Fa: 100000, Se: 1544, Lo: 8000000, Tu: 100 })[n.slice(0, 2)] || 1000000; // kbit/s
const defDly = n => ({ Gi: 10, Te: 10, Fa: 100, Se: 20000, Lo: 5000, Tu: 50000 })[n.slice(0, 2)] || 10; // microsecondes
const bwOf = i => i.bw ?? defBw(i.name);
const dlyOf = i => i.dly != null ? i.dly * 10 : defDly(i.name); // « delay » se saisit en dizaines de microsecondes
const defNet = n => { const p = n.slice(0, 2); return p === 'Lo' ? 'LOOPBACK' : (p === 'Se' || p === 'Tu') ? 'POINT_TO_POINT' : 'BROADCAST'; };
const isDRT = t => t === 'BROADCAST' || t === 'NON_BROADCAST';

// ---------------------------------------------------------------- arithmétique IPv6 (BigInt, jamais stockée dans l'état)
const ALL6 = (1n << 128n) - 1n;
function p6(s) {
  if (typeof s !== 'string') return null; s = s.trim().toLowerCase();
  if (!s || /[^0-9a-f:]/.test(s) || /:::/.test(s)) return null;
  const halves = s.split('::'); if (halves.length > 2) return null;
  const grp = x => x === '' ? [] : x.split(':'), h = grp(halves[0]), t = halves.length === 2 ? grp(halves[1]) : [];
  if ([...h, ...t].some(g => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  const fill = 8 - h.length - t.length; if (halves.length === 2 ? fill < 1 : fill !== 0) return null;
  return [...h, ...Array(fill).fill('0'), ...t].reduce((a, g) => (a << 16n) | BigInt(parseInt(g, 16)), 0n);
}
function f6(n) { // forme canonique (RFC 5952)
  const g = []; for (let i = 7; i >= 0; i--) g.push(Number((n >> BigInt(i * 16)) & 0xffffn));
  let bs = -1, bl = 0;
  for (let i = 0; i < 8;) { if (g[i] === 0) { let j = i; while (j < 8 && g[j] === 0) j++; if (j - i > bl && j - i > 1) { bs = i; bl = j - i; } i = j; } else i++; }
  const hx = a => a.map(x => x.toString(16)).join(':');
  return bs < 0 ? hx(g) : hx(g.slice(0, bs)) + '::' + hx(g.slice(bs + bl));
}
const mask6 = l => l <= 0 ? 0n : (ALL6 >> BigInt(128 - l)) << BigInt(128 - l);
const net6 = (n, l) => n & mask6(l);
function pp6(s) { const m = /^([^/\s]+)\/(\d{1,3})$/.exec(String(s || '').trim()); if (!m) return null; const n = p6(m[1]), l = +m[2]; return n == null || l > 128 ? null : { n, l }; }
const k6 = (n, l) => f6(net6(n, l)) + '/' + l;
const isLL = n => (n >> 118n) === 0x3fan;
const U6 = n => f6(n).toUpperCase();
// adresse lien-local EUI-64 d'une interface, dérivée d'une MAC simulée stable (00 5e 00 + empreinte)
function llOf(rn, ifn) { const h = hash(rn + '|' + ifn); return (0xfe80n << 112n) | (0x0250b6n << 40n) | (0xfffen << 24n) | BigInt(h & 0xffffff); }

// ---------------------------------------------------------------- modèle
function mkIf(name) {
  return { name, ip: null, mask: null, shut: false, desc: '', bw: null, dly: null, mtu: 1500,
    o: { cost: null, hello: null, dead: null, prio: 1, net: null, pid: null, area: null, auth: null, akey: null, md: {}, mtuIgn: false },
    e: { hello: null, hold: null, sum: [] },
    v6: [], ll: null, v6en: false, o3: { pid: null, area: null, net: null, cost: null, hello: null, dead: null, prio: 1, pas: false } };
}
function mkOspf(pid) { return { pid, rid: null, arid: null, nets: [], pasDef: false, pas: new Set(), npas: new Set(), areas: {}, refbw: 100, defOrig: null, redist: {}, sumAddr: [], nbrs: [], vlinks: [], maxPaths: 4, maxMetric: false, rfc1583: true, spf: [50, 200, 5000], dlIn: null, dist: 110, t0: now() }; }
function mkEigrp(as) { return { as, rid: null, arid: null, nets: [], pasDef: false, pas: new Set(), npas: new Set(), k: [1, 0, 1, 0, 0], variance: 1, maxPaths: 4, adInt: 90, adExt: 170, redist: {}, stub: null, t0: now() }; }
function mkO3(pid, style) { return { pid, style, af: style === 'legacy', rid: null, arid: null, pasDef: false, pas: new Set(), npas: new Set(), areas: {}, refbw: 100, defOrig: null, redist: {}, maxPaths: 4, t0: now() }; }
function getArea(o, a) { return o.areas[a] || (o.areas[a] = { type: 'normal', noSum: false, nssaDef: false, ranges: [], auth: null, defCost: 1, filtIn: null, filtOut: null }); }
function parseArea(s) { if (s == null) return null; if (/^\d+$/.test(s)) { const v = +s; return v <= 4294967295 ? String(v) : null; } const n = ip2n(s); return n == null ? null : String(n); }

const freshSt = () => ({ dr: {}, nb: {}, en: {}, n3: {}, lsa: {}, errs: {}, rt: {}, flap: new Set(), spf: {} });
function createLab(spec) {
  const L = { spec, R: {}, segs: [], segOf: {}, st: freshSt(), quiet: true, c: null, ev: [], ui: {}, seen: {} };
  for (const [rn, rs] of Object.entries(spec.routers)) {
    const r = { name: rn, host: rn, ifs: {}, statics: [], st6: [], ospf: null, eigrp: null, o3: null, v6r: false, log: [], out: [], dbg: { hello: false, adj: false }, pl: {}, pl6: {} };
    for (const [ifn, v] of Object.entries(rs.ifs || {})) {
      const i = mkIf(ifn);
      if (v.ip) { const [a, l] = v.ip.split('/'); i.ip = ip2n(a); i.mask = len2mask(+l); }
      if (v.v6) i.v6.push(v.v6); if (v.ll) i.ll = v.ll;
      if (v.shut) i.shut = true; if (v.up) i.forceUp = true; if (v.bw) i.bw = v.bw; if (v.dly) i.dly = v.dly; if (v.desc) i.desc = v.desc;
      r.ifs[ifn] = i;
    }
    L.R[rn] = r;
  }
  wire(L, spec);
  for (const [rn, rs] of Object.entries(spec.routers)) {
    if (!rs.cfg) continue;
    const S = session(L, rn); S.mode = 'conf';
    for (const line of rs.cfg.split('\n')) { const t = line.trim(); if (t && t !== '!') { const o = N.exec(S, t).out; if (/Invalid input|Incomplete|Ambiguous/.test(o || '')) throw new Error(`${spec.id} ${rn} : configuration initiale refusée : ${t}\n${o}`); } }
  }
  L.quiet = false;
  compute(L);
  for (const r of Object.values(L.R)) r.out.length = 0;
  return L;
}
function wire(L, spec) {
  (spec.links || []).forEach((l, i) => L.segs.push({ id: 'P' + i, kind: 'p2p', ends: [l[0], l[1]].map(x => x.replace(':', '|')) }));
  (spec.lans || []).forEach(l => L.segs.push({ id: l.id, kind: 'lan', ends: l.ends.map(x => x.replace(':', '|')) }));
  for (const s of L.segs) for (const k of s.ends) L.segOf[k] = s;
}
function session(L, rn) { return { L, rn, kind: 'ios', mode: 'exec', ifn: null, pending: null }; }
// Sérialisation : seule la configuration et la mémoire des protocoles (DR élus, LSA, voisins) sont gardées, le reste se recalcule
function snapshot(L) { return JSON.stringify({ v: 1, R: L.R, st: L.st, ev: L.ev }, (k, v) => v instanceof Set ? { $set: [...v] } : k === 'out' ? [] : v); }
function restore(spec, snap) {
  const d = JSON.parse(typeof snap === 'string' ? snap : JSON.stringify(snap), (k, v) => v && typeof v === 'object' && Array.isArray(v.$set) ? new Set(v.$set) : v);
  const L = { spec, R: d.R, segs: [], segOf: {}, st: Object.assign(freshSt(), d.st), quiet: true, c: null, ev: d.ev || [], ui: {}, seen: {} };
  wire(L, spec); compute(L); L.quiet = false; return L;
}
const ev = (L, k, o) => { L.ev.push({ k, ...o }); if (L.ev.length > 200) L.ev.shift(); };
function ifUp(L, r, i) {
  if (!i || i.shut) return false;
  if (i.name.startsWith('Lo')) return true;
  const k = r.name + '|' + i.name, s = L.segOf[k]; if (!s) return !!i.forceUp;
  if (s.kind === 'lan') return true;
  const o = s.ends.find(x => x !== k); if (!o) return false;
  const [orn, oif] = o.split('|'); const oi = L.R[orn].ifs[oif];
  return !!oi && !oi.shut;
}
function autoRid(L, r) {
  let lo = null, any = null;
  for (const i of Object.values(r.ifs)) {
    if (i.ip == null || i.shut) continue;
    if (i.name.startsWith('Lo')) { if (lo == null || i.ip > lo) lo = i.ip; }
    else if (ifUp(L, r, i)) { if (any == null || i.ip > any) any = i.ip; }
  }
  return lo ?? any;
}
function connectedOf(L, r) {
  const out = [];
  for (const i of Object.values(r.ifs)) if (i.ip != null && ifUp(L, r, i)) out.push({ p: netOf(i.ip, i.mask), m: i.mask, ifn: i.name, ip: i.ip });
  return out;
}
function staticNh(L, r, st) {
  if (st.ifn) { const i = r.ifs[st.ifn]; return i && ifUp(L, r, i) ? { ifn: st.ifn, gw: st.nh ?? null } : null; }
  for (const c of connectedOf(L, r)) if (netOf(st.nh, c.m) === c.p && st.nh !== c.ip) return { ifn: c.ifn, gw: st.nh };
  return null;
}
function plMatch(L, r, name, p, m) {
  const pl = r.pl[name]; if (!pl || !pl.length) return true;
  const len = bits(m);
  for (const e of pl.slice().sort((a, b) => a.seq - b.seq)) {
    if (netOf(p, len2mask(e.len)) !== e.p || len < e.len) continue;
    let lo = e.len, hi = e.len;
    if (e.ge != null || e.le != null) { lo = e.ge ?? e.len; hi = e.le ?? 32; }
    if (len >= lo && len <= hi) return e.act === 'permit';
  }
  return false;
}

// ---------------------------------------------------------------- compute
function compute(L) {
  const C = { oif: {},  byR: {}, adj: [], errs: [], A: {}, sp: {}, areas: {}, rt: {}, rib: {}, vl: [], t5: [], asbr: new Set(), disc: {}, inter0: {}, sumOut: {}, abr: new Set() };
  L.c = C;
  const Rs = Object.values(L.R);
  for (const r of Rs) { const o = r.ospf; if (o && o.arid == null) o.arid = o.rid ?? autoRid(L, r); }
  // ---- OSPF interfaces
  for (const r of Rs) {
    const o = r.ospf; C.byR[r.name] = []; C.disc[r.name] = [];
    if (!o || o.arid == null) continue;
    for (const i of Object.values(r.ifs)) {
      if (i.ip == null || !ifUp(L, r, i)) continue;
      let area = null, via = null;
      if (i.o.area != null && i.o.pid === o.pid) { area = i.o.area; via = 'Interface Config'; }
      else {
        let best = null;
        for (const n of o.nets) { const m = (~n.wc) >>> 0; if (netOf(i.ip, m) === netOf(n.ip, m)) { const sp = bits(m); if (!best || sp > best.sp) best = { sp, n }; } }
        if (best) { area = best.n.area; via = 'Network Statement'; }
      }
      if (area == null) continue;
      const type = i.o.net || defNet(i.name);
      const hello = i.o.hello ?? ((type === 'NON_BROADCAST' || type === 'POINT_TO_MULTIPOINT') ? 30 : 10);
      const dead = i.o.dead ?? hello * 4;
      const bw = i.bw ?? defBw(i.name);
      const cost = i.o.cost ?? Math.max(1, Math.min(65535, Math.floor(o.refbw * 1000 / bw)));
      const key = r.name + '|' + i.name;
      const passive = type !== 'LOOPBACK' && (o.pasDef ? !o.npas.has(i.name) : o.pas.has(i.name));
      const ar = o.areas[area];
      const auth = i.o.auth ?? (ar && ar.auth) ?? 'null';
      const atype = area === '0' ? 'normal' : (ar ? ar.type : 'normal');
      const x = { r, rn: r.name, i, n: i.name, key, area, via, type, hello, dead, cost, prio: i.o.prio, passive, ip: i.ip, mask: i.mask, auth, atype, rid: o.arid, seg: L.segOf[key], nb: [], dr: null, bdr: null };
      C.oif[key] = x; C.byR[r.name].push(x);
    }
  }
  // ---- hello processing
  const AC = { null: 0, plain: 1, md5: 2 };
  const err = (rn, kind, msg) => C.errs.push({ rn, kind, msg });
  function hear(a, b) { // can a accept b's hellos
    const sh = a.n;
    if (netOf(b.ip, a.mask) !== netOf(a.ip, a.mask)) return null;
    if (a.area !== b.area) { err(a.rn, 'sys', `%OSPF-4-ERRRCV: Received invalid packet: mismatched area ID${b.area === '0' ? ', from backbone area must be virtual-link but not found' : ''} from ${n2ip(b.ip)}, ${longIf(a.n)}`); return null; }
    if (a.auth !== b.auth) { err(a.rn, 'adj', `OSPF-1 ADJ   ${sh}: Rcv pkt from ${n2ip(b.ip)} : Mismatched Authentication type. Input packet specified type ${AC[b.auth]}, we use type ${AC[a.auth]}`); return null; }
    if (a.auth === 'plain' && (a.i.o.akey || '') !== (b.i.o.akey || '')) { err(a.rn, 'adj', `OSPF-1 ADJ   ${sh}: Rcv pkt from ${n2ip(b.ip)} : Mismatched Authentication Key - Clear Text`); return null; }
    if (a.auth === 'md5') {
      const ids = Object.keys(b.i.o.md).map(Number); const kid = ids.length ? Math.max(...ids) : 0;
      const kb = b.i.o.md[kid], ka = a.i.o.md[kid];
      if (kb == null || ka == null || ka !== kb) { err(a.rn, 'adj', `OSPF-1 ADJ   ${sh}: Rcv pkt from ${n2ip(b.ip)} : Mismatched Authentication Key - ${ka == null ? 'No message digest key ' + kid + ' on interface' : 'Message Digest Key ' + kid}`); return null; }
    }
    if (a.hello !== b.hello || a.dead !== b.dead || (isDRT(a.type) && a.mask !== b.mask)) {
      err(a.rn, 'hello', `OSPF-1 HELLO ${sh}: Mismatched hello parameters from ${n2ip(b.ip)}`);
      err(a.rn, 'hello', `OSPF-1 HELLO ${sh}: Dead R ${b.dead} C ${a.dead}, Hello R ${b.hello} C ${a.hello} Mask R ${n2ip(b.mask)} C ${n2ip(a.mask)}`);
      return null;
    }
    if (a.atype !== b.atype) { err(a.rn, 'hello', `OSPF-1 HELLO ${sh}: Hello from ${n2ip(b.rid)} with mismatched Stub/Transit area option bit`); return null; }
    if (a.rid === b.rid) { err(a.rn, 'sys', `%OSPF-4-DUP_RTRID_NBR: OSPF detected duplicate router-id ${n2ip(b.rid)} from ${n2ip(b.ip)} on interface ${longIf(a.n)}`); return null; }
    return true;
  }
  for (const s of L.segs) {
    const xs = s.ends.map(k => C.oif[k]).filter(x => x && !x.passive && x.type !== 'LOOPBACK');
    for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) {
      const a = xs[i], b = xs[j]; if (a.rn === b.rn) continue;
      if (a.type === 'NON_BROADCAST' || b.type === 'NON_BROADCAST') {
        if (!a.r.ospf.nbrs.includes(b.ip) && !b.r.ospf.nbrs.includes(a.ip)) continue;
      }
      const h1 = hear(a, b), h2 = hear(b, a);
      if (h1 && h2) C.adj.push({ a, b });
    }
  }
  // ---- DR election
  for (const s of L.segs) {
    const xs = s.ends.map(k => C.oif[k]).filter(x => x && isDRT(x.type));
    const par = new Map(xs.map(x => [x.key, x.key]));
    const f = k => { while (par.get(k) !== k) k = par.get(k); return k; };
    for (const { a, b } of C.adj) if (par.has(a.key) && par.has(b.key)) par.set(f(a.key), f(b.key));
    const comps = {};
    for (const x of xs) (comps[f(x.key)] ||= []).push(x);
    for (const comp of Object.values(comps)) elect(L, comp);
  }
  // ---- neighbor states
  for (const { a, b } of C.adj) {
    let sa, sb;
    if (isDRT(a.type) && isDRT(b.type)) {
      const adjd = k => k === a.dr || k === a.bdr;
      const full = a.dr && (adjd(a.key) || adjd(b.key));
      sa = sb = full ? 'FULL' : '2WAY';
    } else sa = sb = 'FULL';
    if (sa === 'FULL' && a.i.mtu !== b.i.mtu) {
      const [lo, hi] = a.i.mtu < b.i.mtu ? [a, b] : [b, a];
      if (!lo.i.o.mtuIgn) {
        if (lo === a) { sa = 'EXSTART'; sb = 'EXCHANGE'; } else { sb = 'EXSTART'; sa = 'EXCHANGE'; }
        err(lo.rn, 'adj', `OSPF-1 ADJ   ${lo.n}: Nbr ${n2ip(hi.rid)} has larger interface MTU`);
      }
    }
    const role = (v, w) => isDRT(v.type) && !isDRT(w.type) ? (w.rid > v.rid ? 'DR' : 'BDR') : isDRT(v.type) && isDRT(w.type) ? (w.key === v.dr ? 'DR' : w.key === v.bdr ? 'BDR' : 'DROTHER') : '-';
    a.nb.push({ x: b, st: sa, role: role(a, b) });
    b.nb.push({ x: a, st: sb, role: role(b, a) });
  }
  // ---- router LSAs
  const A = C.A;
  const AR = a => A[a] || (A[a] = { id: a, r1: {}, r2: {}, r3: [], r4: [], r7: [] });
  for (const r of Rs) {
    const xs = C.byR[r.name]; if (!xs || !xs.length) continue;
    const o = r.ospf; const ars = new Set(xs.map(x => x.area)); C.areas[r.name] = ars;
    const mc = c => o.maxMetric ? 65535 : c;
    for (const a of ars) {
      const lsa = { t: 1, id: o.arid, adv: o.arid, links: [], B: false, E: false, V: false, rn: r.name };
      for (const x of xs.filter(x => x.area === a)) {
        if (x.type === 'LOOPBACK') { lsa.links.push({ t: 3, id: x.ip, mask: FULLM, cost: 1, x }); continue; }
        const full = x.nb.filter(n => n.st === 'FULL');
        if (x.type === 'POINT_TO_POINT') {
          for (const n of full) lsa.links.push({ t: 1, id: n.x.rid, data: x.ip, cost: mc(x.cost), x, nx: n.x });
          lsa.links.push({ t: 3, id: netOf(x.ip, x.mask), mask: x.mask, cost: x.cost, x });
        } else if (x.type === 'POINT_TO_MULTIPOINT') {
          for (const n of full) lsa.links.push({ t: 1, id: n.x.rid, data: x.ip, cost: mc(x.cost), x, nx: n.x });
          lsa.links.push({ t: 3, id: x.ip, mask: FULLM, cost: 0, x });
        } else {
          const drx = x.dr ? C.oif[x.dr] : null;
          const tr = drx && full.length && (x.key === x.dr || full.some(n => n.x.key === x.dr));
          if (tr) lsa.links.push({ t: 2, id: drx.ip, data: x.ip, cost: mc(x.cost), x });
          else lsa.links.push({ t: 3, id: netOf(x.ip, x.mask), mask: x.mask, cost: x.cost, x });
        }
      }
      AR(a).r1[o.arid] = lsa;
    }
  }
  for (const x of Object.values(C.oif)) {
    if (!isDRT(x.type) || x.key !== x.dr) continue;
    const full = x.nb.filter(n => n.st === 'FULL'); if (!full.length) continue;
    AR(x.area).r2[x.ip] = { t: 2, id: x.ip, mask: x.mask, adv: x.rid, att: [x.rid, ...full.map(n => n.x.rid)], x };
  }
  // ---- SPF
  function spf(a, r) {
    const D = A[a], root = r.ospf.arid, maxP = r.ospf.maxPaths;
    const dist = {}, nh = {}, done = new Set(), rk = 'R' + root;
    dist[rk] = 0; nh[rk] = [];
    const add = (w, c, h) => {
      if (dist[w] === undefined || c < dist[w]) { dist[w] = c; nh[w] = h.slice(0, maxP); }
      else if (c === dist[w]) for (const e of h) if (!nh[w].some(f => f.ifn === e.ifn && f.gw === e.gw) && nh[w].length < maxP) nh[w].push(e);
    };
    for (;;) {
      let v = null; for (const k in dist) if (!done.has(k) && (v === null || dist[k] < dist[v])) v = k;
      if (v === null) break; done.add(v); const d = dist[v];
      if (v[0] === 'R') {
        const rid = +v.slice(1), l = D.r1[rid]; if (!l) continue;
        for (const k of l.links) {
          if (k.t === 1 || k.t === 4) {
            const pl = D.r1[k.id]; if (!pl || !pl.links.some(z => z.t === k.t && z.id === rid)) continue;
            const w = 'R' + k.id; if (done.has(w)) continue;
            add(w, d + k.cost, rid === root ? (k.t === 4 ? k.vnh : [{ ifn: k.x.n, gw: k.nx.ip }]) : nh[v]);
          } else if (k.t === 2) {
            const nl = D.r2[k.id]; if (!nl || !nl.att.includes(rid)) continue;
            const w = 'N' + k.id; if (done.has(w)) continue;
            add(w, d + k.cost, rid === root ? [{ ifn: k.x.n, gw: null }] : nh[v]);
          }
        }
      } else {
        const id = +v.slice(1), nl = D.r2[id]; if (!nl) continue;
        for (const ar of nl.att) {
          const pl = D.r1[ar]; if (!pl) continue;
          const back = pl.links.find(z => z.t === 2 && z.id === id); if (!back) continue;
          const w = 'R' + ar; if (done.has(w)) continue;
          const h = nh[v].length && nh[v].every(e => e.gw === null) ? nh[v].map(e => ({ ifn: e.ifn, gw: back.data })) : nh[v];
          add(w, d, h);
        }
      }
    }
    // intra-area routes
    const intra = {};
    const put = (p, m, c, h, dir) => {
      const k = pk(p, m), e = intra[k];
      if (!e || c < e.cost) intra[k] = { p, m, cost: c, nh: h.slice(), area: a, dir };
      else if (c === e.cost) for (const z of h) if (!e.nh.some(f => f.ifn === z.ifn && f.gw === z.gw) && e.nh.length < maxP) e.nh.push(z);
    };
    for (const v in dist) {
      const d = dist[v];
      if (v[0] === 'N') { const nl = D.r2[+v.slice(1)]; put(netOf(nl.id, nl.mask), nl.mask, d, nh[v], false); }
      else { const l = D.r1[+v.slice(1)]; if (!l) continue; for (const k of l.links) if (k.t === 3) put(netOf(k.id, k.mask), k.mask, d + k.cost, nh[v], v === rk); }
    }
    return { dist, nh, intra };
  }
  const runSpf = (pred) => { for (const r of Rs) { const ars = C.areas[r.name]; if (!ars) continue; C.sp[r.name] ||= {}; for (const a of ars) if (pred(a) && A[a]) C.sp[r.name][a] = spf(a, r); } };
  runSpf(a => a !== '0');
  // ---- virtual links
  for (const r of Rs) {
    const o = r.ospf; if (!o || !C.areas[r.name]) continue;
    for (const vl of o.vlinks) {
      const pr = Rs.find(z => z.ospf && z.ospf.arid === vl.peer && z.name !== r.name);
      const T = vl.area, sp = C.sp[r.name][T];
      const ok = pr && pr.ospf.vlinks.some(v => v.area === T && v.peer === o.arid) && sp && (o.areas[T]?.type || 'normal') === 'normal' && sp.dist['R' + vl.peer] !== undefined;
      const e = { rn: r.name, peer: vl.peer, T, up: !!ok, cost: ok ? sp.dist['R' + vl.peer] : null, nh: ok ? sp.nh['R' + vl.peer] : [] };
      C.vl.push(e);
      if (ok) {
        const z = AR('0'); const lsa = z.r1[o.arid] || (z.r1[o.arid] = { t: 1, id: o.arid, adv: o.arid, links: [], B: true, E: false, V: true, rn: r.name });
        const tx = C.byR[r.name].find(x => x.area === T);
        lsa.links.push({ t: 4, id: vl.peer, data: tx ? tx.ip : 0, cost: e.cost, vnh: e.nh });
        lsa.V = true; C.areas[r.name].add('0');
      }
    }
  }
  runSpf(a => a === '0');
  for (const r of Rs) { const s = C.areas[r.name]; if (s && s.size > 1 && s.has('0')) C.abr.add(r.name); }
  for (const r of Rs) { const s = C.areas[r.name]; if (!s) continue; for (const a of s) if (A[a]?.r1[r.ospf.arid]) A[a].r1[r.ospf.arid].B = s.size > 1; }
  // ---- summaries (type 3)
  const summarize = (r, X, routes) => {
    const out = [], cov = new Set(); const o = r.ospf;
    for (const rg of (o.areas[X]?.ranges || [])) {
      const comps = Object.values(routes).filter(c => bits(c.m) >= bits(rg.mask) && netOf(c.p, rg.mask) === rg.ip);
      rg.active = comps.length; rg.metric = comps.length ? rg.cost ?? (o.rfc1583 ? Math.min : Math.max)(...comps.map(c => c.cost)) : 0; // IOS XE : compatibilité RFC 1583 active, donc le plus petit coût
      if (!comps.length) continue;
      comps.forEach(c => cov.add(pk(c.p, c.m)));
      if (rg.adv) { out.push({ p: rg.ip, m: rg.mask, cost: rg.metric }); C.disc[r.name].push({ p: rg.ip, m: rg.mask, ad: 110 }); }
    }
    for (const c of Object.values(routes)) if (!cov.has(pk(c.p, c.m))) out.push({ p: c.p, m: c.m, cost: c.cost });
    return out;
  };
  for (const rn of C.abr) {
    const r = L.R[rn], o = r.ospf; C.sumOut[rn] = {};
    for (const X of C.areas[rn]) {
      if (X === '0' || !C.sp[rn][X]) continue;
      let list = summarize(r, X, C.sp[rn][X].intra);
      const fo = o.areas[X]?.filtOut; if (fo) list = list.filter(e => plMatch(L, r, fo, e.p, e.m));
      C.sumOut[rn][X] = list;
      const fi = o.areas['0']?.filtIn;
      for (const e of list) if (!fi || plMatch(L, r, fi, e.p, e.m)) AR('0').r3.push({ t: 3, id: e.p, mask: e.m, adv: o.arid, metric: e.cost, rn });
    }
  }
  for (const rn of C.abr) {
    const r = L.R[rn], o = r.ospf, rid = o.arid, bb = C.sp[rn]['0'];
    const inter0 = {};
    if (bb) for (const l of A['0'].r3) {
      if (l.adv === rid) continue; const d = bb.dist['R' + l.adv]; if (d === undefined) continue;
      const k = pk(l.id, l.mask), c = d + l.metric;
      if (!inter0[k] || c < inter0[k].cost) inter0[k] = { p: l.id, m: l.mask, cost: c, nh: bb.nh['R' + l.adv] };
    }
    C.inter0[rn] = inter0;
    let bbList = bb ? summarize(r, '0', bb.intra) : [];
    const fo0 = o.areas['0']?.filtOut; if (fo0) bbList = bbList.filter(e => plMatch(L, r, fo0, e.p, e.m));
    for (const Y of C.areas[rn]) {
      if (Y === '0' || !A[Y]) continue;
      const cfg = o.areas[Y] || { type: 'normal' };
      const items = {};
      const addI = e => { const k = pk(e.p, e.m); if (!items[k] || e.cost < items[k].cost) items[k] = { p: e.p, m: e.m, cost: e.cost }; };
      if ((cfg.type === 'stub' || cfg.type === 'nssa') && cfg.noSum) addI({ p: 0, m: 0, cost: cfg.defCost });
      else {
        if (cfg.type === 'stub') addI({ p: 0, m: 0, cost: cfg.defCost });
        bbList.forEach(addI);
        Object.values(inter0).forEach(addI);
        for (const Z of C.areas[rn]) if (Z !== Y && Z !== '0' && C.sumOut[rn][Z]) C.sumOut[rn][Z].forEach(addI);
      }
      const own = C.sp[rn][Y] ? C.sp[rn][Y].intra : {};
      const fi = cfg.filtIn;
      for (const [k, e] of Object.entries(items)) {
        if (own[k]) continue;
        if (fi && !(e.p === 0 && e.m === 0) && !plMatch(L, r, fi, e.p, e.m)) continue;
        AR(Y).r3.push({ t: 3, id: e.p, mask: e.m, adv: rid, metric: e.cost, rn });
      }
    }
  }
  // ---- externals
  const sumAddr = (r, list, ext) => {
    const out = [], cov = new Set();
    for (const sa of r.ospf.sumAddr) {
      const comps = list.filter(e => !(e.p === 0 && e.m === 0) && bits(e.m) >= bits(sa.mask) && netOf(e.p, sa.mask) === sa.ip);
      if (!comps.length) continue;
      comps.forEach(c => cov.add(c));
      if (!sa.noAdv) { out.push({ p: sa.ip, m: sa.mask, metric: Math.min(...comps.map(c => c.metric)), mt: comps[0].mt, fa: 0 }); if (ext) C.disc[r.name].push({ p: sa.ip, m: sa.mask, ad: 254 }); }
    }
    for (const e of list) if (!cov.has(e)) out.push(e);
    return out;
  };
  const fwdAddr = (r, X) => { const xs = C.byR[r.name].filter(x => x.area === X); const lo = xs.filter(x => x.type === 'LOOPBACK'); const pool = lo.length ? lo : xs; return pool.length ? Math.max(...pool.map(x => x.ip)) : 0; };
  for (const r of Rs) {
    const o = r.ospf; if (!o || !C.areas[r.name]) continue;
    let ext = [];
    const rs = o.redist.static, rc = o.redist.connected;
    if (rs) for (const st of r.statics) {
      if (st.p === 0 && st.m === 0) continue; if (!staticNh(L, r, st)) continue;
      if (!rs.subnets && st.m !== classful(st.p)) continue;
      ext.push({ p: st.p, m: st.m, metric: rs.metric ?? 20, mt: rs.mt ?? 2 });
    }
    if (rc) for (const c of connectedOf(L, r)) {
      if (C.oif[r.name + '|' + c.ifn]) continue;
      if (!rc.subnets && c.m !== classful(c.p)) continue;
      ext.push({ p: c.p, m: c.m, metric: rc.metric ?? 20, mt: rc.mt ?? 2 });
    }
    if (o.defOrig) {
      const has = o.defOrig.always || r.statics.some(s => s.p === 0 && s.m === 0 && staticNh(L, r, s));
      if (has) ext.push({ p: 0, m: 0, metric: o.defOrig.metric ?? 1, mt: o.defOrig.mt ?? 2 });
    }
    ext = sumAddr(r, ext, true);
    if (!ext.length) continue;
    const ars = [...C.areas[r.name]];
    const normal = ars.filter(a => a === '0' || (o.areas[a]?.type || 'normal') === 'normal');
    const nssas = ars.filter(a => a !== '0' && o.areas[a]?.type === 'nssa');
    if (normal.length) { ext.forEach(e => C.t5.push({ t: 5, id: e.p, mask: e.m, metric: e.metric, mt: e.mt, adv: o.arid, fa: 0, rn: r.name })); C.asbr.add(r.name); }
    for (const X of nssas) {
      const P = !normal.length; const fa = P ? fwdAddr(r, X) : 0;
      ext.forEach(e => AR(X).r7.push({ t: 7, id: e.p, mask: e.m, metric: e.metric, mt: e.mt, adv: o.arid, fa, P, rn: r.name }));
    }
  }
  for (const rn of C.abr) {
    const o = L.R[rn].ospf;
    for (const Y of C.areas[rn]) { const cfg = o.areas[Y]; if (Y !== '0' && cfg?.type === 'nssa' && cfg.nssaDef && A[Y]) A[Y].r7.push({ t: 7, id: 0, mask: 0, metric: 1, mt: 2, adv: o.arid, fa: 0, P: false, rn }); }
  }
  for (const [X, D] of Object.entries(A)) {
    if (X === '0' || !D.r7.length) continue;
    const abrs = [...C.abr].filter(rn => C.areas[rn].has(X)); if (!abrs.length) continue;
    const tr = abrs.map(rn => L.R[rn]).reduce((m, r) => !m || r.ospf.arid > m.ospf.arid ? r : m, null);
    D.translator = tr.name;
    let list = D.r7.filter(e => e.P && e.adv !== tr.ospf.arid || (e.P && e.adv === tr.ospf.arid)).filter(e => e.P).map(e => ({ p: e.id, m: e.mask, metric: e.metric, mt: e.mt, fa: e.fa }));
    list = sumAddr(tr, list, true);
    for (const e of list) if (!C.t5.some(z => z.id === e.p && z.mask === e.m && z.adv === tr.ospf.arid)) C.t5.push({ t: 5, id: e.p, mask: e.m, metric: e.metric, mt: e.mt, adv: tr.ospf.arid, fa: e.fa || 0, rn: tr.name, tr: true });
    if (list.length) C.asbr.add(tr.name);
  }
  // ---- type 4
  const isNormal = (rn, Y) => Y === '0' || (L.R[rn].ospf.areas[Y]?.type || 'normal') === 'normal';
  for (const rn of C.abr) {
    const rid = L.R[rn].ospf.arid;
    for (const Y of C.areas[rn]) {
      if (!isNormal(rn, Y) || !A[Y]) continue;
      for (const s of C.asbr) {
        if (s === rn) continue; const sr = L.R[s].ospf.arid;
        if (C.sp[rn][Y]?.dist['R' + sr] !== undefined) continue;
        let best = null;
        for (const Z of C.areas[rn]) { if (Z === Y) continue; const d = C.sp[rn][Z]?.dist['R' + sr]; if (d !== undefined && (best === null || d < best)) best = d; }
        if (best !== null) A[Y].r4.push({ t: 4, id: sr, adv: rid, metric: best, rn });
      }
    }
  }
  for (const rn of C.abr) {
    const rid = L.R[rn].ospf.arid, bb = C.sp[rn]['0']; if (!bb) continue;
    const t4s = A['0'].r4.filter(l => l.adv !== rid);
    for (const Y of C.areas[rn]) {
      if (Y === '0' || !isNormal(rn, Y) || !A[Y]) continue;
      for (const l of t4s) {
        if (A[Y].r4.some(z => z.id === l.id && z.adv === rid)) continue;
        if (C.sp[rn][Y]?.dist['R' + l.id] !== undefined) continue;
        const d = bb.dist['R' + l.adv]; if (d === undefined) continue;
        A[Y].r4.push({ t: 4, id: l.id, adv: rid, metric: d + l.metric, rn });
      }
    }
  }
  for (const s of C.asbr) { const r = L.R[s]; for (const a of C.areas[s] || []) if (A[a]?.r1[r.ospf.arid]) A[a].r1[r.ospf.arid].E = true; }
  // ---- route computation
  for (const r of Rs) {
    const o = r.ospf, rn = r.name; if (!o || !C.areas[rn]) { C.rt[rn] = []; continue; }
    const rid = o.arid, ars = [...C.areas[rn]], abr = C.abr.has(rn), maxP = o.maxPaths;
    const best = {};
    const put = (e) => {
      const k = pk(e.p, e.m), c = best[k];
      const f = x => x.fwd ?? 0;
      if (!c || e.rank < c.rank || (e.rank === c.rank && (e.cost < c.cost || (e.cost === c.cost && f(e) < f(c))))) best[k] = { ...e, nh: e.nh.slice(0, maxP) };
      else if (e.rank === c.rank && e.cost === c.cost && f(e) === f(c)) for (const z of e.nh) if (!c.nh.some(q => q.ifn === z.ifn && q.gw === z.gw) && c.nh.length < maxP) c.nh.push(z);
    };
    for (const a of ars) { const s = C.sp[rn][a]; if (!s) continue; for (const e of Object.values(s.intra)) if (!e.dir) put({ p: e.p, m: e.m, cost: e.cost, nh: e.nh, code: 'O', rank: 1, area: a }); }
    for (const a of (abr ? ['0'] : ars)) {
      const s = C.sp[rn][a]; if (!s || !A[a]) continue;
      for (const l of A[a].r3) { if (l.adv === rid) continue; const d = s.dist['R' + l.adv]; if (d === undefined) continue; put({ p: l.id, m: l.mask, cost: d + l.metric, nh: s.nh['R' + l.adv], code: 'O IA', rank: 2, area: a, via: l.adv }); }
    }
    const lookup = ip => { let b = null; for (const e of Object.values(best)) if (e.rank <= 2 && netOf(ip, e.m) === e.p && (!b || e.m > b.m)) b = e; return b; };
    const toAsbr = (sr, areas) => {
      let b = null;
      for (const a of areas) { const s = C.sp[rn][a]; const d = s?.dist['R' + sr]; if (d !== undefined && (!b || d < b.c)) b = { c: d, nh: s.nh['R' + sr] }; }
      if (b) return b;
      for (const a of (abr ? areas.filter(x => x === '0') : areas)) {
        const s = C.sp[rn][a]; if (!s || !A[a]) continue;
        for (const l of A[a].r4) { if (l.id !== sr || l.adv === rid) continue; const d = s.dist['R' + l.adv]; if (d === undefined) continue; const c = d + l.metric; if (!b || c < b.c) b = { c, nh: s.nh['R' + l.adv] }; }
      }
      return b;
    };
    const normals = ars.filter(a => a === '0' || (o.areas[a]?.type || 'normal') === 'normal');
    if (normals.length) for (const e of C.t5) {
      if (e.adv === rid) continue;
      let fw = null;
      if (e.fa) { const fr = lookup(e.fa); if (fr) fw = { c: fr.cost, nh: fr.nh }; } else fw = toAsbr(e.adv, normals);
      if (!fw) continue;
      if (e.mt === 1) put({ p: e.id, m: e.mask, cost: fw.c + e.metric, nh: fw.nh, code: 'O E1', rank: 3, via: e.adv });
      else put({ p: e.id, m: e.mask, cost: e.metric, fwd: fw.c, nh: fw.nh, code: 'O E2', rank: 4, via: e.adv });
    }
    for (const X of ars.filter(a => a !== '0' && o.areas[a]?.type === 'nssa')) {
      const s = C.sp[rn][X]; if (!s || !A[X]) continue;
      for (const e of A[X].r7) {
        if (e.adv === rid) continue;
        let fw = null;
        if (e.fa) { const fr = Object.values(s.intra).filter(z => netOf(e.fa, z.m) === z.p).sort((x, y) => y.m - x.m)[0]; if (fr) fw = { c: fr.cost, nh: fr.nh }; }
        else { const d = s.dist['R' + e.adv]; if (d !== undefined) fw = { c: d, nh: s.nh['R' + e.adv] }; }
        if (!fw) continue;
        if (e.mt === 1) put({ p: e.id, m: e.mask, cost: fw.c + e.metric, nh: fw.nh, code: 'O N1', rank: 3, via: e.adv });
        else put({ p: e.id, m: e.mask, cost: e.metric, fwd: fw.c, nh: fw.nh, code: 'O N2', rank: 4, via: e.adv });
      }
    }
    let list = Object.values(best).filter(e => e.nh && e.nh.length);
    if (o.dlIn) list = list.filter(e => plMatch(L, r, o.dlIn, e.p, e.m));
    for (const d of C.disc[rn]) if (!list.some(e => e.p === d.p && e.m === d.m && e.null0)) list.push({ p: d.p, m: d.m, code: 'O', cost: 0, nh: [], null0: true, ad: d.ad, rank: 0 });
    C.rt[rn] = list;
  }
  eigrp(L, C);
  // ---- RIB
  for (const r of Rs) {
    const rib = [];
    for (const c of connectedOf(L, r)) {
      rib.push({ p: c.p, m: c.m, code: 'C', ad: 0, cost: 0, nh: [{ ifn: c.ifn, gw: null }] });
      if (c.m !== FULLM) rib.push({ p: c.ip, m: FULLM, code: 'L', ad: 0, cost: 0, nh: [{ ifn: c.ifn, gw: null }] });
    }
    for (const st of r.statics) { const h = staticNh(L, r, st); if (h && !rib.some(e => e.p === st.p && e.m === st.m && e.ad <= (st.ad ?? 1))) rib.push({ p: st.p, m: st.m, code: 'S', ad: st.ad ?? 1, cost: 0, nh: [h] }); }
    for (const e of (C.eg.rt[r.name] || []).concat(C.rt[r.name] || [])) {
      const ad = e.ad ?? r.ospf.dist;
      const ex = rib.find(z => z.p === e.p && z.m === e.m);
      if (ex && ex.ad <= ad) continue;
      if (ex) rib.splice(rib.indexOf(ex), 1);
      rib.push({ ...e, ad });
    }
    rib.sort((a, b) => a.p - b.p || a.m - b.m);
    C.rib[r.name] = rib;
    for (const e of rib) {
      const k = r.name + pk(e.p, e.m), sig = e.code + e.cost + JSON.stringify(e.nh);
      const o = L.st.rt[k]; if (!o || o.sig !== sig) L.st.rt[k] = { sig, t: now() };
    }
  }
  // ---- LSA meta (seq, age)
  const meta = (k, obj) => {
    const h = hash(JSON.stringify(obj)); const m = L.st.lsa[k];
    if (!m) L.st.lsa[k] = { h, seq: 0x80000001, t: now(), k };
    else if (m.h !== h) { m.h = h; m.seq++; m.t = now(); }
    return L.st.lsa[k];
  };
  for (const [a, D] of Object.entries(A)) {
    for (const l of Object.values(D.r1)) l.meta = meta(`1|${a}|${l.id}`, [l.B, l.E, l.links.map(z => [z.t, z.id, z.data, z.mask, z.cost])]);
    for (const l of Object.values(D.r2)) l.meta = meta(`2|${a}|${l.id}`, [l.mask, l.att]);
    for (const l of D.r3) l.meta = meta(`3|${a}|${l.id}|${l.adv}`, [l.mask, l.metric]);
    for (const l of D.r4) l.meta = meta(`4|${a}|${l.id}|${l.adv}`, [l.metric]);
    for (const l of D.r7) l.meta = meta(`7|${a}|${l.id}|${l.adv}`, [l.mask, l.metric, l.mt, l.fa]);
    const sig = hash(JSON.stringify(Object.values(D.r1).map(l => l.meta.seq).concat(Object.values(D.r2).map(l => l.meta.seq))));
    for (const r of Rs) if (C.areas[r.name]?.has(a)) { const k = r.name + '|' + a; const s = L.st.spf[k]; if (!s || s.sig !== sig) L.st.spf[k] = { sig, n: (s ? s.n : 0) + 1, t: now() }; }
  }
  for (const D of Object.values(A)) D.r3.sort((x, y) => x.id - y.id || x.adv - y.adv);
  for (const l of C.t5) l.meta = meta(`5|${l.id}|${l.adv}`, [l.mask, l.metric, l.mt, l.fa]);
  ospf3(L, C);
  logChanges(L);
}


function elect(L, comp) {
  const elig = comp.filter(x => x.prio > 0);
  const better = (a, b) => a.prio !== b.prio ? a.prio > b.prio : a.rid > b.rid;
  const best = list => list.reduce((m, x) => !m || better(x, m) ? x : m, null);
  const byKey = k => elig.find(x => x.key === k);
  const cl = (f) => { const s = new Set(); for (const x of comp) { const v = L.st.dr[x.key]; if (v && v[f] && byKey(v[f])) s.add(v[f]); } return best([...s].map(byKey)); };
  let pDR = cl('dr'), pBDR = cl('bdr');
  let dr = pDR ? pDR.key : null, bdr = pBDR ? pBDR.key : null;
  if (!dr) { if (bdr) { dr = bdr; bdr = null; } else { const b = best(elig); dr = b ? b.key : null; } }
  if (bdr === dr) bdr = null;
  if (!bdr) { const b = best(elig.filter(x => x.key !== dr)); bdr = b ? b.key : null; }
  for (const x of comp) { L.st.dr[x.key] = { dr, bdr }; x.dr = dr; x.bdr = bdr; }
}
// ---------------------------------------------------------------- journal
function emit(L, rn, line, sys) {
  const r = L.R[rn]; if (L.quiet) return;
  const s = stamp() + line;
  if (sys) { r.log.push(s); if (r.log.length > 200) r.log.shift(); }
  r.out.push(s);
}
function logChanges(L) {
  const C = L.c, cur = {}, curE = {}, cur3 = {};
  for (const x of Object.values(C.oif)) for (const n of x.nb) cur[x.key + '>' + n.x.rid] = { st: n.st, rn: x.rn, ifn: longIf(x.n), key: x.key, nrid: n.x.rid, pid: x.r.ospf.pid };
  for (const v of C.vl) if (v.up) cur[v.rn + '|VL>' + v.peer] = { st: 'FULL', rn: v.rn, ifn: 'OSPF_VL0', key: '', nrid: v.peer, pid: L.R[v.rn].ospf.pid };
  for (const x of Object.values(C.eg.oif)) for (const y of x.nb) curE[x.key + '>' + n2ip(y.ip)] = { rn: x.rn, ifn: longIf(x.n), key: x.key, ip: n2ip(y.ip), as: x.r.eigrp.as, peer: y.key };
  for (const x of Object.values(C.o3.oif)) for (const n of x.nb) if (n.st === 'FULL') cur3[x.key + '>' + n.x.rid] = { rn: x.rn, ifn: longIf(x.n), key: x.key, nrid: n.x.rid, pid: x.r.o3.pid, af: x.r.o3.style === 'v3' };
  const ifDown = key => { const [rn, ifn] = key.split('|'); const r = L.R[rn], i = r && r.ifs[ifn]; return i && !ifUp(L, r, i); };
  if (!L.quiet) {
    for (const [k, p] of Object.entries(L.st.nb)) {
      const c = cur[k];
      if (p.st === 'FULL' && (!c || c.st !== 'FULL')) {
        const why = !c && p.key && (ifDown(p.key) || !C.oif[p.key]) ? 'Interface down or detached' : 'Dead timer expired';
        emit(L, p.rn, `%OSPF-5-ADJCHG: Process ${p.pid}, Nbr ${n2ip(p.nrid)} on ${p.ifn} from FULL to DOWN, Neighbor Down: ${why}`, true);
      }
    }
    for (const [k, c] of Object.entries(cur)) {
      const p = L.st.nb[k];
      const flap = L.st.flap.has(c.nrid) || (L.R[c.rn].ospf && L.st.flap.has(L.R[c.rn].ospf.arid));
      if (c.st === 'FULL' && p && p.st === 'FULL' && flap) emit(L, c.rn, `%OSPF-5-ADJCHG: Process ${c.pid}, Nbr ${n2ip(c.nrid)} on ${c.ifn} from FULL to DOWN, Neighbor Down: Interface down or detached`, true);
      if (c.st === 'FULL' && (!p || p.st !== 'FULL' || flap)) emit(L, c.rn, `%OSPF-5-ADJCHG: Process ${c.pid}, Nbr ${n2ip(c.nrid)} on ${c.ifn} from LOADING to FULL, Loading Done`, true);
    }
    for (const [k, p] of Object.entries(L.st.en)) if (!curE[k] && (C.eg.oif[p.key] || ifDown(p.key))) emit(L, p.rn, `%DUAL-5-NBRCHANGE: EIGRP-IPv4 ${p.as}: Neighbor ${p.ip} (${p.ifn}) is down: ${ifDown(p.key) ? 'interface down' : C.eg.oif[p.peer] && !C.eg.oif[p.peer].passive ? 'holding time expired' : 'Interface PEER-TERMINATION received'}`, true);
    for (const [k, c] of Object.entries(curE)) if (!L.st.en[k]) emit(L, c.rn, `%DUAL-5-NBRCHANGE: EIGRP-IPv4 ${c.as}: Neighbor ${c.ip} (${c.ifn}) is up: new adjacency`, true);
    for (const [k, p] of Object.entries(L.st.n3)) if (!cur3[k]) emit(L, p.rn, `%OSPFv3-5-ADJCHG: Process ${p.pid}, ${p.af ? 'IPv6, ' : ''}Nbr ${n2ip(p.nrid)} on ${p.ifn} from FULL to DOWN, Neighbor Down: ${ifDown(p.key) || !C.o3.oif[p.key] ? 'Interface down or detached' : 'Dead timer expired'}`, true);
    for (const [k, c] of Object.entries(cur3)) if (!L.st.n3[k]) emit(L, c.rn, `%OSPFv3-5-ADJCHG: Process ${c.pid}, ${c.af ? 'IPv6, ' : ''}Nbr ${n2ip(c.nrid)} on ${c.ifn} from LOADING to FULL, Loading Done`, true);
  }
  const ne = {};
  for (const e of C.errs) {
    const k = e.rn + '|' + e.msg; if (ne[k]) continue; ne[k] = 1;
    if (L.quiet || L.st.errs[k]) continue;
    if (e.kind === 'sys') emit(L, e.rn, e.msg, true); else if (L.R[e.rn].dbg[e.kind]) emit(L, e.rn, e.msg, false);
  }
  // au chargement d'un lab, les anomalies déjà présentes figurent dans show logging
  if (!L.st.booted) { L.st.booted = 1; for (const e of C.errs) if (e.kind === 'sys' && !L.R[e.rn].log.some(l => l.endsWith(e.msg))) L.R[e.rn].log.push(stamp() + e.msg); }
  L.st.errs = ne; L.st.nb = cur; L.st.en = curE; L.st.n3 = cur3; L.st.flap.clear();
}

// ================================================================ EIGRP (IPv4, mode classique, métrique 32 bits)
// métrique = 256 × (K1 × 10^7 / débit minimal + K3 × délai cumulé en dizaines de µs), avec K2 = K4 = K5 = 0 par défaut
function eMetric(k, v) {
  const bw = Math.floor(1e7 / v.bw), d = Math.floor(v.dly / 10);
  let m = k[0] * bw + Math.floor(k[1] * bw / 255) + k[2] * d;
  if (k[4]) m = Math.floor(m * k[4] / (255 + k[3]));
  return 256 * m;
}
const eRid = (L, r) => r.eigrp.rid ?? autoRid(L, r);
function eigrp(L, C) {
  const E = C.eg = { oif: {}, byR: {}, top: {}, rt: {} };
  const Rs = Object.values(L.R).filter(r => r.eigrp);
  for (const r of Rs) {
    const o = r.eigrp; E.byR[r.name] = []; if (o.arid == null || o.rid != null) o.arid = eRid(L, r);
    if (o.arid == null) continue;
    for (const i of Object.values(r.ifs)) {
      if (i.ip == null || !ifUp(L, r, i)) continue;
      if (!o.nets.some(n => netOf(i.ip, ~n.wc >>> 0) === n.ip)) continue;
      const lo = i.name.startsWith('Lo');
      const x = { r, rn: r.name, i, n: i.name, key: r.name + '|' + i.name, ip: i.ip, mask: i.mask, lo, seg: L.segOf[r.name + '|' + i.name],
        passive: o.pasDef ? !o.npas.has(i.name) : o.pas.has(i.name), hello: i.e.hello ?? 5, hold: i.e.hold ?? 15, bw: bwOf(i), dly: dlyOf(i), nb: [] };
      E.oif[x.key] = x; E.byR[r.name].push(x);
    }
  }
  const err = (rn, kind, msg) => C.errs.push({ rn, kind, msg });
  for (const s of L.segs) {
    const xs = s.ends.map(k => E.oif[k]).filter(x => x && !x.passive && !x.lo);
    for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) {
      const a = xs[i], b = xs[j]; if (a.r.eigrp.as !== b.r.eigrp.as) continue; // AS différent : paquets ignorés, sans message
      let bad = false;
      for (const [u, v] of [[a, b], [b, a]]) if (netOf(u.ip, u.mask) !== netOf(v.ip, u.mask)) { bad = true; err(u.rn, 'sys', `%DUAL-6-NBRINFO: EIGRP-IPv4 ${u.r.eigrp.as}: Neighbor ${n2ip(v.ip)} (${longIf(u.n)}) is blocked: not on common subnet (${n2ip(u.ip)}/${bits(u.mask)})`); }
      if (bad) continue;
      if (a.r.eigrp.k.join() !== b.r.eigrp.k.join()) { for (const [u, v] of [[a, b], [b, a]]) err(u.rn, 'sys', `%DUAL-5-NBRCHANGE: EIGRP-IPv4 ${u.r.eigrp.as}: Neighbor ${n2ip(v.ip)} (${longIf(u.n)}) is down: K-value mismatch`); continue; }
      a.nb.push(b); b.nb.push(a);
    }
  }
  // ce que chaque routeur connaît sans ses voisins : réseaux connectés et routes redistribuées
  const own = {};
  for (const r of Rs) {
    const t = own[r.name] = {}, o = r.eigrp;
    for (const x of E.byR[r.name]) { const p = netOf(x.ip, x.mask), v = { bw: x.bw, dly: x.dly, hops: 0, orig: o.arid }; t[pk(p, x.mask)] = { p, m: x.mask, conn: longIf(x.n), ifn: x.n, vec: v, fd: eMetric(o.k, v), succ: [], cands: [] }; }
    const inj = (p, m, ifn, how) => { const k = pk(p, m), i = r.ifs[ifn]; if (t[k] || !i) return; const v = { bw: bwOf(i), dly: dlyOf(i), hops: 0, orig: o.arid, ext: how }; t[k] = { p, m, red: how, ifn, vec: v, fd: eMetric(o.k, v), succ: [], cands: [] }; };
    if (o.redist.connected) for (const c of connectedOf(L, r)) inj(c.p, c.m, c.ifn, 'Connected');
    if (o.redist.static) for (const st of r.statics) { const h = staticNh(L, r, st); if (h) inj(st.p, st.m, h.ifn, 'Static'); }
  }
  let T = own;
  // table annoncée par un voisin v vers l'interface y : split horizon, stub et résumés
  const adverts = (v, y) => {
    const out = {}, o = v.eigrp, sums = v.ifs[y.n].e.sum.filter(s => s.as === o.as);
    const part = sums.map(s => ({ s, list: [] }));
    for (const [k, e] of Object.entries(T[v.name])) {
      if (o.stub && !(e.conn ? o.stub.connected : e.red === 'Static' ? o.stub.static : e.red === 'Connected' ? o.stub.connected : false)) continue;
      const c = part.find(z => bits(e.m) > bits(z.s.m) && netOf(e.p, z.s.m) === z.s.p);
      if (c) { c.list.push(e); continue; }
      if (e.conn ? e.ifn === y.n : e.succ.some(h => h.ifn === y.n)) continue;
      out[k] = e;
    }
    for (const { s, list } of part) if (list.length && (!o.stub || o.stub.summary)) { const b = list.reduce((a, e) => e.fd < a.fd ? e : a); out[pk(s.p, s.m)] = { p: s.p, m: s.m, fd: b.fd, vec: { ...b.vec, orig: o.arid, ext: null } }; }
    return out;
  };
  for (let it = 0; it < 40; it++) {
    const next = {};
    for (const r of Rs) {
      const o = r.eigrp, t = next[r.name] = {};
      for (const [k, e] of Object.entries(own[r.name])) t[k] = { ...e, succ: [], cands: [] };
      for (const x of E.byR[r.name]) for (const y of x.nb) for (const [k, e] of Object.entries(adverts(y.r, y))) {
        if (e.vec.hops >= 99) continue;
        const v = { bw: Math.min(e.vec.bw, x.bw), dly: e.vec.dly + x.dly, hops: e.vec.hops + 1, orig: e.vec.orig, ext: e.vec.ext || null };
        const c = { ifn: x.n, gw: y.ip, nbr: y.rn, rd: e.fd, metric: eMetric(o.k, v), vec: v };
        (t[k] || (t[k] = { p: e.p, m: e.m, fd: Infinity, succ: [], cands: [] })).cands.push(c);
      }
      for (const e of Object.values(t)) {
        if (e.conn || e.red) continue;
        const int = e.cands.filter(c => !c.vec.ext), pool = int.length ? int : e.cands;
        const b = pool.reduce((a, c) => c.metric < a.metric ? c : a); e.fd = b.metric; e.vec = b.vec; e.succ = pool.filter(c => c.metric === b.metric);
      }
      for (const e of Object.values(t)) e.cands.sort((a, b) => a.metric - b.metric || a.gw - b.gw);
    }
    const sig = q => JSON.stringify(Object.entries(q).map(([n, t]) => [n, Object.entries(t).map(([k, e]) => [k, e.fd, e.succ.map(c => c.gw), e.cands.map(c => [c.gw, c.rd, c.metric])])]));
    const same = sig(next) === sig(T); T = next; if (same) break;
  }
  for (const r of Rs) {
    const o = r.eigrp, t = E.top[r.name] = T[r.name], rt = E.rt[r.name] = [];
    for (const e of Object.values(t)) {
      if (e.conn || e.red) continue;
      const ext = !!e.vec.ext;
      const use = e.cands.filter(c => !!c.vec.ext === ext && (c.metric === e.fd || (c.rd < e.fd && c.metric <= o.variance * e.fd))).slice(0, o.maxPaths);
      const mx = Math.max(...use.map(c => c.metric));
      rt.push({ p: e.p, m: e.m, code: ext ? 'D EX' : 'D', ad: ext ? o.adExt : o.adInt, cost: e.fd, vec: e.vec, nh: use.map(c => ({ ifn: c.ifn, gw: c.gw, metric: c.metric, rd: c.rd, vec: c.vec, share: Math.floor(mx / c.metric) })) });
    }
    for (const i of Object.values(r.ifs)) for (const s of i.e.sum) {
      if (s.as !== o.as || !E.oif[r.name + '|' + i.name]) continue; const comps = Object.values(t).filter(e => bits(e.m) > bits(s.m) && netOf(e.p, s.m) === s.p); if (!comps.length) continue;
      const k = pk(s.p, s.m), fd = Math.min(...comps.map(e => e.fd));
      if (!rt.some(z => z.null0 && pk(z.p, z.m) === k)) { const j = rt.findIndex(z => pk(z.p, z.m) === k); if (j >= 0) rt.splice(j, 1); rt.push({ p: s.p, m: s.m, code: 'D', ad: 5, cost: fd, null0: true, nh: [] }); t[k] = { ...(t[k] || { p: s.p, m: s.m, succ: [], cands: [] }), fd, sum: true }; }
    }
  }
}

// ================================================================ OSPFv3 (IPv6 unicast)
const v6on = i => i.v6.length > 0 || i.v6en || !!i.ll;
const llAddr = (rn, i) => i.ll ? p6(i.ll) : llOf(rn, i.name);
const ifIdx = (r, ifn) => { const a = Object.keys(r.ifs).filter(n => !n.startsWith('Lo')).sort(), j = a.indexOf(ifn); return j < 0 ? 14 + +ifn.slice(2) : 5 + j; };
function pl6Match(r, name, n, l) {
  const pl = r.pl6[name]; if (!pl || !pl.length) return true;
  for (const e of pl.slice().sort((a, b) => a.seq - b.seq)) {
    const q = pp6(e.p); if (l < q.l || net6(n, q.l) !== q.n) continue;
    const lo = e.ge ?? q.l, hi = e.le ?? (e.ge != null ? 128 : q.l);
    if (l >= lo && l <= hi) return e.act === 'permit';
  }
  return false;
}
function ospf3(L, C) {
  const Q = C.o3 = { oif: {}, byR: {}, areas: {}, abr: new Set(), asbr: new Set(), sp: {}, r3: {}, ext: [], rib: {}, disc: {} };
  const Rs = Object.values(L.R), err = (rn, kind, msg) => C.errs.push({ rn, kind, msg });
  for (const r of Rs) {
    Q.byR[r.name] = []; const o = r.o3; if (!o || !r.v6r) continue;
    if (o.arid == null) o.arid = o.rid ?? autoRid(L, r);
    if (o.arid == null) { err(r.name, 'sys', `%OSPFv3-4-NORTRID: Process OSPFv3-${o.pid}-IPv6 could not pick a router-id, please configure manually`); continue; }
    for (const i of Object.values(r.ifs)) {
      if (i.o3.area == null || !ifUp(L, r, i) || !v6on(i)) continue;
      const type = i.o3.net || defNet(i.name), lo = i.name.startsWith('Lo'), key = r.name + '|' + i.name, hello = i.o3.hello ?? 10;
      const x = { r, rn: r.name, i, n: i.name, key: '6|' + key, area: i.o3.area, type, lo, hello, dead: i.o3.dead ?? hello * 4, prio: i.o3.prio, rid: o.arid,
        cost: lo ? (type === 'LOOPBACK' ? 0 : 1) : i.o3.cost ?? Math.max(1, Math.min(65535, Math.floor(o.refbw * 1000 / bwOf(i)))),
        passive: !lo && (o.pasDef ? !o.npas.has(i.name) : o.pas.has(i.name)), ll: llAddr(r.name, i), gl: i.v6.map(pp6), atype: o.areas[i.o3.area]?.type || 'normal', nb: [], dr: null, bdr: null };
      Q.oif[key] = x; Q.byR[r.name].push(x);
    }
    if (Q.byR[r.name].length) Q.areas[r.name] = new Set(Q.byR[r.name].map(x => x.area));
  }
  const adj = [];
  for (const s of L.segs) {
    const xs = s.ends.map(k => Q.oif[k]).filter(x => x && !x.passive);
    for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) {
      const a = xs[i], b = xs[j]; let ok = true;
      for (const [u, v] of [[a, b], [b, a]]) {
        if (u.area !== v.area) { ok = false; err(u.rn, 'sys', `%OSPFv3-4-ERRRCV: OSPFv3-${u.r.o3.pid}-IPv6: Received invalid packet: mismatched area ID from ${U6(v.ll)}, ${longIf(u.n)}`); }
        else if (u.hello !== v.hello || u.dead !== v.dead) { ok = false; err(u.rn, 'hello', `OSPFv3-${u.r.o3.pid}-IPv6 HELLO ${u.n}: Mismatched hello parameters from ${U6(v.ll)}`); err(u.rn, 'hello', `OSPFv3-${u.r.o3.pid}-IPv6 HELLO ${u.n}: Dead R ${v.dead} C ${u.dead}, Hello R ${v.hello} C ${u.hello}`); }
        else if (u.rid === v.rid) { ok = false; err(u.rn, 'sys', `%OSPFv3-4-DUP_RTRID_NBR: OSPFv3-${u.r.o3.pid}-IPv6: OSPF detected duplicate router-id ${n2ip(v.rid)} from ${U6(v.ll)} on interface ${longIf(u.n)}`); }
      }
      if (ok) adj.push({ a, b });
    }
    for (const ar of new Set(xs.map(x => x.area))) { const drs = xs.filter(x => x.area === ar && isDRT(x.type)); if (drs.length) elect(L, drs); }
  }
  for (const s of L.segs) for (const k of s.ends) { const x = Q.oif[k]; if (x && x.passive && isDRT(x.type)) x.dr = x.key; }
  for (const { a, b } of adj) {
    const both = isDRT(a.type) && isDRT(b.type), full = !both || [a.key, b.key].some(k => k === a.dr || k === a.bdr);
    const role = (v, w) => isDRT(v.type) ? (!isDRT(w.type) ? (w.rid > v.rid ? 'DR' : 'BDR') : w.key === v.dr ? 'DR' : w.key === v.bdr ? 'BDR' : 'DROTHER') : '-';
    a.nb.push({ x: b, st: full ? 'FULL' : '2WAY', role: role(a, b), via: 'l' }); b.nb.push({ x: a, st: full ? 'FULL' : '2WAY', role: role(b, a) });
  }
  // SPF par area : un lien ne compte que si les deux extrémités le décrivent de la même façon
  const all = Object.values(Q.oif), inArea = a => all.filter(x => x.area === a);
  const spf = (r, a) => {
    const xs = inArea(a), dist = { [r.name]: 0 }, nh = { [r.name]: [] }, done = new Set();
    for (;;) {
      let u = null; for (const k in dist) if (!done.has(k) && (u === null || dist[k] < dist[u])) u = k;
      if (u === null) break; done.add(u);
      for (const x of xs.filter(z => z.rn === u)) for (const n of x.nb) {
        if (isDRT(x.type) !== isDRT(n.x.type)) continue;
        const v = n.x.rn, d = dist[u] + x.cost, h = u === r.name ? [{ ifn: x.n, gw: n.x.ll }] : nh[u];
        if (dist[v] === undefined || d < dist[v]) { dist[v] = d; nh[v] = h.slice(0, r.o3.maxPaths); }
        else if (d === dist[v]) for (const z of h) if (!nh[v].some(q => q.gw === z.gw && q.ifn === z.ifn) && nh[v].length < r.o3.maxPaths) nh[v].push(z);
      }
    }
    const intra = {};
    for (const x of xs) { if (dist[x.rn] === undefined) continue; for (const g of x.gl) { const l = x.type === 'LOOPBACK' ? 128 : g.l, k = k6(g.n, l), c = dist[x.rn] + x.cost; const e = intra[k]; if (!e || c < e.cost) intra[k] = { n: net6(g.n, l), l, cost: c, nh: nh[x.rn], own: x.rn === r.name }; else if (c === e.cost && !e.own) for (const z of nh[x.rn]) if (!e.nh.some(q => q.gw === z.gw && q.ifn === z.ifn) && e.nh.length < r.o3.maxPaths) e.nh = e.nh.concat(z); } }
    return { dist, nh, intra };
  };
  for (const [rn, as] of Object.entries(Q.areas)) { Q.sp[rn] = {}; for (const a of as) { Q.sp[rn][a] = spf(L.R[rn], a); Q.r3[a] ||= []; } if (as.size > 1 && as.has('0')) Q.abr.add(rn); }
  const sum = (r, a, list) => {
    const out = {}, cov = new Set();
    for (const g of r.o3.areas[a]?.ranges || []) {
      const q = pp6(g.p), comps = Object.entries(list).filter(([, e]) => e.l >= q.l && net6(e.n, q.l) === q.n); g.active = comps.length; if (!comps.length) continue;
      comps.forEach(([k]) => cov.add(k)); g.metric = g.cost ?? Math.min(...comps.map(([, e]) => e.cost));
      if (g.adv) { out[g.p] = { n: q.n, l: q.l, cost: g.metric }; (Q.disc[r.name] ||= []).push({ n: q.n, l: q.l }); }
    }
    for (const [k, e] of Object.entries(list)) if (!cov.has(k)) out[k] = { n: e.n, l: e.l, cost: e.cost };
    return out;
  };
  const push3 = (r, a, items, own, from) => { for (const [k, e] of Object.entries(items)) { if (own && own[k]) continue; const fo = from && r.o3.areas[from]?.filtOut, fi = r.o3.areas[a]?.filtIn; if ((fo && !pl6Match(r, fo, e.n, e.l)) || (fi && !pl6Match(r, fi, e.n, e.l))) continue; const o = Q.r3[a].find(z => z.k === k && z.rn === r.name); if (!o) Q.r3[a].push({ k, n: e.n, l: e.l, metric: e.cost, rn: r.name, adv: r.o3.arid }); else if (e.cost < o.metric) o.metric = e.cost; } };
  const outs = {};
  for (const rn of Q.abr) { const r = L.R[rn]; outs[rn] = {}; for (const a of Q.areas[rn]) if (a !== '0') { outs[rn][a] = sum(r, a, Q.sp[rn][a].intra); push3(r, '0', outs[rn][a], null, a); } }
  const bb3 = Q.r3['0'] ? Q.r3['0'].slice() : [];
  for (const rn of Q.abr) {
    const r = L.R[rn], s0 = Q.sp[rn]['0'], from0 = {};
    for (const l of bb3) { const d = s0.dist[l.rn]; if (l.rn === rn || d === undefined) continue; if (!from0[l.k] || d + l.metric < from0[l.k].cost) from0[l.k] = { n: l.n, l: l.l, cost: d + l.metric }; }
    for (const a of Q.areas[rn]) if (a !== '0') { const own = Q.sp[rn][a].intra; push3(r, a, sum(r, '0', s0.intra), own, '0'); push3(r, a, from0, own); for (const b of Q.areas[rn]) if (b !== '0' && b !== a) push3(r, a, outs[rn][b], own, b); }
  }
  // externes : route par défaut et redistribution, en E2
  for (const r of Rs) {
    const o = r.o3; if (!Q.areas[r.name]) continue;
    const add = (n, l, m) => { Q.asbr.add(r.name); Q.ext.push({ n, l, metric: m, rn: r.name, adv: o.arid }); };
    if (o.defOrig && (o.defOrig.always || r.st6.some(s => s.p === '::/0'))) add(0n, 0, o.defOrig.metric ?? 1);
    if (o.redist.static) for (const s of r.st6) { const q = pp6(s.p); if (q.l) add(q.n, q.l, 20); }
    if (o.redist.connected) for (const i of Object.values(r.ifs)) if (!Q.oif[r.name + '|' + i.name] && ifUp(L, r, i)) for (const g of i.v6.map(pp6)) add(net6(g.n, g.l), g.l, 20);
  }
  const abrDist = (rn, target) => { // coût et prochain saut vers un ASBR, éventuellement à travers un ABR
    let b = null; const best = (c, h) => { if (!b || c < b.c) b = { c, nh: h }; };
    for (const a of Q.areas[rn]) { const s = Q.sp[rn][a]; if (s.dist[target] !== undefined) best(s.dist[target], s.nh[target]); }
    if (!b) for (const a of Q.areas[rn]) { const s = Q.sp[rn][a]; for (const z of Q.abr) { if (z === rn || s.dist[z] === undefined) continue; for (const a2 of Q.areas[z]) { const d = Q.sp[z][a2].dist[target]; if (d !== undefined) best(s.dist[z] + d, s.nh[z]); else if (a2 === '0') for (const y of Q.abr) { const d1 = Q.sp[z]['0'].dist[y]; if (y === z || d1 === undefined) continue; for (const a3 of Q.areas[y]) { const d2 = Q.sp[y][a3].dist[target]; if (d2 !== undefined) best(s.dist[z] + d1 + d2, s.nh[z]); } } } } }
    return b;
  };
  for (const r of Rs) {
    const rib = Q.rib[r.name] = []; if (!r.v6r && !Object.values(r.ifs).some(v6on)) continue;
    for (const i of Object.values(r.ifs)) if (ifUp(L, r, i)) for (const g of i.v6.map(pp6)) { if (g.l < 128) rib.push({ n: net6(g.n, g.l), l: g.l, code: 'C', ad: 0, cost: 0, nh: [{ ifn: i.name, gw: null }] }); rib.push({ n: g.n, l: 128, code: g.l < 128 ? 'L' : 'LC', ad: 0, cost: 0, nh: [{ ifn: i.name, gw: null }] }); }
    if (!r.v6r) continue;
    for (const s of r.st6) { const q = pp6(s.p); let ifn = s.ifn, gw = s.nh ? p6(s.nh) : null; if (!ifn && gw != null) { const c = rib.find(e => e.code === 'C' && net6(gw, e.l) === e.n); if (!c) continue; ifn = c.nh[0].ifn; } if (ifn !== 'Nu0' && !(r.ifs[ifn] && ifUp(L, r, r.ifs[ifn]))) continue; rib.push({ n: q.n, l: q.l, code: 'S', ad: s.ad, cost: 0, null0: ifn === 'Nu0', nh: [{ ifn, gw }] }); }
    if (Q.areas[r.name]) {
      const best = {}, abr = Q.abr.has(r.name);
      const put = (n, l, code, rank, cost, nh, area, fwd = 0) => { const k = k6(n, l), b = best[k]; if (!nh.length) return; if (!b || rank < b.rank || (rank === b.rank && (cost < b.cost || (cost === b.cost && fwd < b.fwd)))) best[k] = { n, l, code, rank, cost, fwd, area, ad: 110, nh: nh.slice() }; else if (rank === b.rank && cost === b.cost && fwd === b.fwd) for (const z of nh) if (!b.nh.some(q => q.gw === z.gw && q.ifn === z.ifn) && b.nh.length < r.o3.maxPaths) b.nh.push(z); };
      for (const a of Q.areas[r.name]) for (const e of Object.values(Q.sp[r.name][a].intra)) if (!e.own) put(e.n, e.l, 'O', 1, e.cost, e.nh, a);
      for (const a of abr ? ['0'] : Q.areas[r.name]) for (const l of Q.r3[a]) { const s = Q.sp[r.name][a], d = s.dist[l.rn]; if (l.rn !== r.name && d !== undefined) put(l.n, l.l, 'OI', 2, d + l.metric, s.nh[l.rn], a); }
      for (const e of Q.ext) { if (e.rn === r.name) continue; const f = abrDist(r.name, e.rn); if (f) put(e.n, e.l, 'OE2', 4, e.metric, f.nh, null, f.c); }
      for (const d of Q.disc[r.name] || []) best[k6(d.n, d.l)] = { n: d.n, l: d.l, code: 'O', cost: 0, ad: 110, null0: true, nh: [{ ifn: 'Nu0', gw: null }] };
      for (const e of Object.values(best)) if (!rib.some(z => z.n === e.n && z.l === e.l && z.ad < e.ad)) rib.push(e);
    }
    rib.sort((a, b) => a.n < b.n ? -1 : a.n > b.n ? 1 : a.l - b.l);
  }
}

// ---------------------------------------------------------------- forwarding
function lookup(L, rn, ip) { let b = null; for (const e of L.c.rib[rn] || []) if (netOf(ip, e.m) === e.p && (!b || e.m > b.m || (e.m === b.m && e.ad < b.ad))) b = e; return b; }
function owner(L, ip) { for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) if (i.ip === ip && ifUp(L, r, i)) return { r, i }; return null; }
function walk(L, srcRn, dst) {
  const hops = []; let cur = srcRn; const seen = {};
  for (let ttl = 0; ttl < 30; ttl++) {
    const r = L.R[cur];
    if (Object.values(r.ifs).some(i => i.ip === dst && ifUp(L, r, i))) return { ok: true, hops };
    const e = lookup(L, cur, dst);
    if (!e) return { ok: false, why: 'U', hops };
    if (e.null0 || !e.nh.length) return { ok: false, why: 'U', hops };
    const h = e.nh[0]; const seg = L.segOf[cur + '|' + h.ifn];
    const target = h.gw ?? dst;
    let nxt = null;
    if (seg) for (const k of seg.ends) { const [orn, oif] = k.split('|'); if (orn === cur) continue; const oi = L.R[orn].ifs[oif]; if (oi && oi.ip === target && ifUp(L, L.R[orn], oi)) nxt = { rn: orn, ip: oi.ip }; }
    if (!nxt) return { ok: false, why: '.', hops };
    hops.push(nxt); seen[cur] = (seen[cur] || 0) + 1;
    if (seen[cur] > 3) return { ok: false, why: '.', hops };
    cur = nxt.rn;
  }
  return { ok: false, why: '.', hops, ttl: true };
}
function srcIpFor(L, rn, dst) { const e = lookup(L, rn, dst); if (!e || !e.nh.length) return null; const i = L.R[rn].ifs[e.nh[0].ifn]; return i ? i.ip : null; }
function ping(L, rn, dst, src) {
  const a = walk(L, rn, dst); if (!a.ok) return a.why;
  const s = src ?? srcIpFor(L, rn, dst); if (s == null) return 'U';
  const ow = owner(L, dst); if (!ow) return '.';
  const b = walk(L, ow.r.name, s); return b.ok ? '!' : '.';
}
// ---- acheminement IPv6
function lookup6(L, rn, n) { let b = null; for (const e of L.c.o3.rib[rn] || []) if (net6(n, e.l) === e.n && (!b || e.l > b.l)) b = e; return b; }
function walk6(L, src, dst) {
  const hops = []; let cur = src;
  for (let t = 0; t < 30; t++) {
    const r = L.R[cur]; if (Object.values(r.ifs).some(i => ifUp(L, r, i) && i.v6.some(a => pp6(a).n === dst))) return { ok: true, hops };
    const e = lookup6(L, cur, dst); if (!e || e.null0) return { ok: false, hops, why: 'U' };
    const h = e.nh[0], seg = L.segOf[cur + '|' + h.ifn], want = h.gw ?? dst; let nxt = null;
    if (seg) for (const k of seg.ends) { const [on, oi] = k.split('|'); if (on === cur) continue; const o = L.R[on], i = o.ifs[oi]; if (ifUp(L, o, i) && v6on(i) && (llAddr(on, i) === want || i.v6.some(a => pp6(a).n === want))) nxt = { rn: on, ip: i.v6.length ? pp6(i.v6[0]).n : llAddr(on, i) }; }
    if (!nxt) return { ok: false, hops, why: '.' };
    hops.push(nxt); cur = nxt.rn;
  }
  return { ok: false, hops, why: '.' };
}
function ping6(L, rn, dst, src) {
  const a = walk6(L, rn, dst); if (!a.ok) return a.why;
  let s = src; if (s == null) { const e = lookup6(L, rn, dst); if (!e) return 'U'; const i = L.R[rn].ifs[e.nh[0].ifn]; s = i && i.v6.length ? pp6(i.v6[0]).n : null; if (s == null) { const j = Object.values(L.R[rn].ifs).find(z => z.v6.length); if (!j) return '.'; s = pp6(j.v6[0]).n; } }
  const own = Object.values(L.R).find(r => Object.values(r.ifs).some(i => ifUp(L, r, i) && i.v6.some(z => pp6(z).n === dst)));
  return walk6(L, own.name, s).ok ? '!' : '.';
}

// ---------------------------------------------------------------- API des objectifs
function ifState(x) { if (x.type === 'LOOPBACK') return 'LOOP'; if (x.type === 'POINT_TO_POINT') return 'P2P'; if (x.type === 'POINT_TO_MULTIPOINT') return 'P2MP'; if (x.key === x.dr) return 'DR'; if (x.key === x.bdr) return 'BDR'; return x.dr ? 'DROTH' : 'WAIT'; }
const RANK = { FULL: 4, EXCHANGE: 3, EXSTART: 2, '2WAY': 1 };
const bestNb = (xs, b) => { let r = null; for (const x of xs || []) for (const n of x.nb) if (n.x.rn === b && (!r || RANK[n.st] > RANK[r])) r = n.st; return r; };
const api = {
  R: (L, rn) => L.R[rn],
  ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))),
  rid: (L, rn) => { const o = L.R[rn].ospf; return o && o.arid != null ? n2ip(o.arid) : null; },
  nbr: (L, a, b) => bestNb(L.c.byR[a], b),
  role: (L, rn, ifn) => { const x = L.c.oif[rn + '|' + ifn]; return x ? ifState(x) : null; },
  oif: (L, rn, ifn) => L.c.oif[rn + '|' + ifn] || null,
  route: (L, rn, pfx) => { const [p, l] = pfx.split('/'), m = len2mask(+l), ip = netOf(ip2n(p), m); return (L.c.rib[rn] || []).find(e => e.p === ip && e.m === m) || null; },
  routes: (L, rn) => L.c.rib[rn] || [],
  via: (L, rn, pfx) => { const e = api.route(L, rn, pfx); return e ? e.nh.map(h => { const o = h.gw != null && owner(L, h.gw); return o ? o.r.name : null; }) : []; },
  ping: (L, rn, dst, src) => ping(L, rn, ip2n(dst), src ? ip2n(src) : null) === '!',
  abr: (L, rn) => L.c.abr.has(rn), asbr: (L, rn) => L.c.asbr.has(rn),
  area: (L, a) => L.c.A[parseArea(a)] || null, t5: L => L.c.t5,
  lsa3: (L, a, pfx) => (L.c.A[parseArea(a)]?.r3 || []).filter(l => pk(l.id, l.mask) === pfx).map(l => l.rn),
  // EIGRP
  eig: (L, rn) => L.R[rn].eigrp,
  enbr: (L, a, b) => (L.c.eg.byR[a] || []).some(x => x.nb.some(y => y.rn === b)),
  eif: (L, rn, ifn) => L.c.eg.oif[rn + '|' + ifn] || null,
  top: (L, rn, pfx) => (L.c.eg.top[rn] || {})[pfx] || null,
  isFS: (L, rn, pfx, nb) => { const e = api.top(L, rn, pfx); return !!e && e.cands.some(c => c.nbr === nb && c.metric > e.fd && c.rd < e.fd); },
  isSucc: (L, rn, pfx, nb) => { const e = api.top(L, rn, pfx); return !!e && e.succ.some(c => c.nbr === nb); },
  // OSPFv3
  nbr3: (L, a, b) => bestNb(L.c.o3.byR[a], b),
  oif3: (L, rn, ifn) => L.c.o3.oif[rn + '|' + ifn] || null,
  abr3: (L, rn) => L.c.o3.abr.has(rn),
  route6: (L, rn, pfx) => { const q = pp6(pfx); return (L.c.o3.rib[rn] || []).find(e => e.n === q.n && e.l === q.l) || null; },
  routes6: (L, rn) => L.c.o3.rib[rn] || [],
  lsa3v6: (L, a, pfx) => (L.c.o3.r3[a] || []).filter(l => l.k === pfx).map(l => l.rn),
  ping6: (L, rn, dst, src) => ping6(L, rn, p6(dst), src ? p6(src) : null) === '!',
  pk, n2ip, ip2n, longIf, ifUp,
};

// ---------------------------------------------------------------- état des liens pour la topologie
function linkState(L, seg) {
  const has = { d: false, o: false, o3: false }; let st = 'none';
  if (seg.ends.some(k => { const [rn, ifn] = k.split('|'); return !ifUp(L, L.R[rn], L.R[rn].ifs[ifn]); })) return { st: 'down', has };
  const [a, b] = seg.ends, lim = (m, k) => m[k] && m[k].nb;
  has.d = (lim(L.c.eg.oif, a) || []).some(y => y.key === b);
  const n = (lim(L.c.oif, a) || []).find(z => z.x.key === b), n3 = (lim(L.c.o3.oif, a) || []).find(z => z.x.key === '6|' + b);
  has.o = !!n && n.st === 'FULL'; has.o3 = !!n3 && n3.st === 'FULL';
  if (n && n.st !== 'FULL' && n.st !== '2WAY') st = 'stuck'; else if (has.d || has.o || has.o3) st = 'full'; else if (L.c.oif[a] || L.c.oif[b] || L.c.eg.oif[a] || L.c.eg.oif[b] || L.c.o3.oif[a] || L.c.o3.oif[b]) st = 'idle';
  return { st, has };
}
function endState(L, key) {
  const [rn, ifn] = key.split('|'); if (!ifUp(L, L.R[rn], L.R[rn].ifs[ifn])) return 'down';
  const x = L.c.oif[key]; if (!x) return 'none'; if (x.passive) return 'passive'; if (!x.nb.length) return 'idle';
  if (x.nb.some(n => n.st === 'EXSTART' || n.st === 'EXCHANGE')) return 'stuck'; return x.nb.some(n => n.st === 'FULL') ? 'full' : 'two';
}

// Espace du cours : tout ce dont engine.js, labs.js et games.js ont besoin
const N = G.IGP = {
  ip2n, n2ip, bits, validMask, len2mask, netOf, pk, FULLM, classful, hash, now, stamp, normIf, longIf, bwOf, dlyOf, defNet, isDRT, plMatch,
  p6, f6, U6, net6, pp6, k6, isLL, v6on, llAddr, ifIdx,
  mkIf, mkOspf, mkEigrp, mkO3, getArea, parseArea, createLab, session, snapshot, restore, compute, ev, emit, ifUp, autoRid, eMetric,
  lookup, owner, walk, ping, lookup6, walk6, ping6, ifState, linkState, endState, api,
};
})(typeof window !== 'undefined' ? window : globalThis);

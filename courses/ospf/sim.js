/* OSPFv2 simulation engine + Cisco IOS-like CLI.  (c) cours OSPF interactif */
(function (G) {
'use strict';
// ---------------------------------------------------------------- utils
const ip2n = s => { if (typeof s !== 'string') return null; const p = s.split('.'); if (p.length !== 4) return null; let n = 0; for (const x of p) { if (!/^\d{1,3}$/.test(x)) return null; const v = +x; if (v > 255) return null; n = n * 256 + v; } return n; };
const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const bits = m => { let c = 0; m = m >>> 0; while (m) { c += m & 1; m >>>= 1; } return c; };
const validMask = m => { const inv = (~m) >>> 0; return ((inv + 1) & inv) === 0; };
const len2mask = l => l <= 0 ? 0 : (0xFFFFFFFF << (32 - l)) >>> 0;
const netOf = (a, m) => (a & m) >>> 0;
const pk = (p, m) => n2ip(p) + '/' + bits(m);
const FULLM = 0xFFFFFFFF;
const classful = ip => { const a = ip >>> 24; return a < 128 ? 0xFF000000 : a < 192 ? 0xFFFF0000 : 0xFFFFFF00; };
const pad = (s, n) => String(s).padEnd(n);
const lpad = (s, n) => String(s).padStart(n);
const hms = s => { s = Math.max(0, Math.floor(s)); return [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(x => String(x).padStart(2, '0')).join(':'); };
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const hex = (n, w) => '0x' + (n >>> 0).toString(16).toUpperCase().padStart(w, '0');
const now = () => Date.now();
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const stamp = () => { const d = new Date(); return `*${MON[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}:${String(d.getSeconds()).padStart(2,'0')}.${String(d.getMilliseconds()).padStart(3,'0')}: `; };

const IFT = [['gigabitethernet','Gi','GigabitEthernet'],['fastethernet','Fa','FastEthernet'],['ethernet','Et','Ethernet'],['serial','Se','Serial'],['loopback','Lo','Loopback'],['tunnel','Tu','Tunnel']];
function normIf(t) {
  const m = /^([a-z-]+)\s*(\d+(?:\/\d+)*)$/i.exec(String(t).trim()); if (!m) return null;
  const k = m[1].toLowerCase();
  const hits = IFT.filter(x => x[0].startsWith(k) || x[1].toLowerCase() === k);
  return hits.length === 1 ? hits[0][1] + m[2] : null;
}
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const defBw = n => ({ Gi: 1000000, Fa: 100000, Et: 10000, Se: 1544, Lo: 8000000, Tu: 100 })[n.slice(0, 2)] || 1000000;
const defNet = n => { const p = n.slice(0, 2); return p === 'Lo' ? 'LOOPBACK' : (p === 'Se' || p === 'Tu') ? 'POINT_TO_POINT' : 'BROADCAST'; };
const isDRT = t => t === 'BROADCAST' || t === 'NON_BROADCAST';

function mkIf(name) { return { name, ip: null, mask: null, shut: false, desc: '', bw: null, mtu: 1500, o: { cost: null, hello: null, dead: null, prio: 1, net: null, pid: null, area: null, auth: null, akey: null, md: {}, mtuIgn: false } }; }
function mkOspf(pid) { return { pid, rid: null, arid: null, nets: [], pasDef: false, pas: new Set(), npas: new Set(), areas: {}, refbw: 100, defOrig: null, redist: {}, sumAddr: [], nbrs: [], vlinks: [], maxPaths: 4, maxMetric: false, spf: [5000, 10000, 10000], dlIn: null, t0: now(), runs: 0 }; }
function getArea(o, a) { return o.areas[a] || (o.areas[a] = { type: 'normal', noSum: false, nssaDef: false, ranges: [], auth: null, defCost: 1, filtIn: null, filtOut: null }); }
function parseArea(s) { if (s == null) return null; if (/^\d+$/.test(s)) { const v = +s; return v <= 4294967295 ? String(v) : null; } const n = ip2n(s); return n == null ? null : String(n); }

// ---------------------------------------------------------------- lab
function createLab(spec) {
  const L = { spec, R: {}, segs: [], segOf: {}, st: { dr: {}, nb: {}, lsa: {}, errs: {}, rt: {}, flap: new Set(), spf: {} }, quiet: true, mute: false, c: null, pl: {} };
  for (const [rn, rs] of Object.entries(spec.routers)) {
    const r = { name: rn, host: rn, ifs: {}, statics: [], ospf: null, log: [], out: [], dbg: { hello: false, adj: false }, pl: {} };
    for (const [ifn, v] of Object.entries(rs.ifs || {})) {
      const i = mkIf(ifn);
      if (v.ip) { const [a, l] = v.ip.split('/'); i.ip = ip2n(a); i.mask = len2mask(+l); }
      if (v.shut) i.shut = true; if (v.up) i.forceUp = true; if (v.bw) i.bw = v.bw; if (v.desc) i.desc = v.desc;
      r.ifs[ifn] = i;
    }
    L.R[rn] = r;
  }
  (spec.links || []).forEach((l, i) => L.segs.push({ id: 'P' + i, kind: 'p2p', ends: [l[0], l[1]].map(x => x.replace(':', '|')) }));
  (spec.lans || []).forEach(l => L.segs.push({ id: l.id, kind: 'lan', ends: l.ends.map(x => x.replace(':', '|')) }));
  for (const s of L.segs) for (const k of s.ends) L.segOf[k] = s;
  for (const [rn, rs] of Object.entries(spec.routers)) {
    if (!rs.cfg) continue;
    const S = session(L, rn); S.mode = 'conf';
    for (const line of rs.cfg.split('\n')) { const t = line.trim(); if (t && t !== '!') exec(S, t); }
  }
  L.quiet = false;
  compute(L);
  for (const r of Object.values(L.R)) r.out.length = 0;
  return L;
}
function session(L, rn) { return { L, rn, mode: 'exec', ifn: null, pending: null, hist: [] }; }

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
  const C = { oif: {}, byR: {}, adj: [], errs: [], A: {}, sp: {}, areas: {}, rt: {}, rib: {}, vl: [], t5: [], asbr: new Set(), disc: {}, inter0: {}, sumOut: {}, abr: new Set() };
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
    const role = (v, w) => isDRT(v.type) && isDRT(w.type) ? (w.key === v.dr ? 'DR' : w.key === v.bdr ? 'BDR' : 'DROTHER') : '-';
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
      rg.active = comps.length; rg.metric = comps.length ? Math.max(...comps.map(c => c.cost)) : 0;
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
  // ---- RIB
  for (const r of Rs) {
    const rib = [];
    for (const c of connectedOf(L, r)) {
      rib.push({ p: c.p, m: c.m, code: 'C', ad: 0, cost: 0, nh: [{ ifn: c.ifn, gw: null }] });
      if (c.m !== FULLM) rib.push({ p: c.ip, m: FULLM, code: 'L', ad: 0, cost: 0, nh: [{ ifn: c.ifn, gw: null }] });
    }
    for (const st of r.statics) { const h = staticNh(L, r, st); if (h && !rib.some(e => e.p === st.p && e.m === st.m && e.ad <= (st.ad ?? 1))) rib.push({ p: st.p, m: st.m, code: 'S', ad: st.ad ?? 1, cost: 0, nh: [h] }); }
    for (const e of (C.rt[r.name] || [])) {
      const ad = e.ad ?? 110;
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
  for (const l of C.t5) l.meta = meta(`5|${l.id}|${l.adv}`, [l.mask, l.metric, l.mt, l.fa]);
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

function emit(L, rn, line, sys) {
  const r = L.R[rn]; if (L.quiet) return;
  const s = stamp() + line;
  if (sys) { r.log.push(s); if (r.log.length > 200) r.log.shift(); }
  if (!L.mute) r.out.push(s);
}
function logChanges(L) {
  const C = L.c, cur = {};
  for (const x of Object.values(C.oif)) for (const n of x.nb) cur[x.key + '>' + n.x.rid] = { st: n.st, rn: x.rn, ifn: longIf(x.n), nrid: n.x.rid, pid: x.r.ospf.pid };
  for (const v of C.vl) if (v.up) cur[v.rn + '|VL>' + v.peer] = { st: 'FULL', rn: v.rn, ifn: 'OSPF_VL0', nrid: v.peer, pid: L.R[v.rn].ospf.pid };
  const prev = L.st.nb;
  if (!L.quiet) {
    for (const [k, p] of Object.entries(prev)) {
      const c = cur[k];
      if (p.st === 'FULL' && (!c || c.st !== 'FULL')) {
        const r = L.R[p.rn]; const ifn = p.ifn;
        const i = Object.values(r.ifs).find(z => longIf(z.name) === ifn);
        const why = !c && i && (!ifUp(L, r, i) || !C.oif[p.rn + '|' + i.name]) ? 'Interface down or detached' : 'Dead timer expired';
        emit(L, p.rn, `%OSPF-5-ADJCHG: Process ${p.pid}, Nbr ${n2ip(p.nrid)} on ${ifn} from FULL to ${c ? c.st : 'DOWN'}, Neighbor Down: ${why}`, true);
      }
    }
    for (const [k, c] of Object.entries(cur)) {
      const p = prev[k];
      const flap = L.st.flap.has(c.nrid) || L.st.flap.has(L.R[c.rn].ospf.arid);
      if (c.st === 'FULL' && p && p.st === 'FULL' && flap) emit(L, c.rn, `%OSPF-5-ADJCHG: Process ${c.pid}, Nbr ${n2ip(c.nrid)} on ${c.ifn} from FULL to DOWN, Neighbor Down: Interface down or detached`, true);
      if (c.st === 'FULL' && (!p || p.st !== 'FULL' || flap)) emit(L, c.rn, `%OSPF-5-ADJCHG: Process ${c.pid}, Nbr ${n2ip(c.nrid)} on ${c.ifn} from LOADING to FULL, Loading Done`, true);
    }
    const ne = {};
    for (const e of C.errs) {
      const k = e.rn + '|' + e.msg; ne[k] = e;
      if (L.st.errs[k]) continue;
      const r = L.R[e.rn];
      if (e.kind === 'sys') emit(L, e.rn, e.msg, true);
      else if (r.dbg[e.kind]) emit(L, e.rn, e.msg, false);
    }
    L.st.errs = ne;
  } else { const ne = {}; for (const e of C.errs) ne[e.rn + '|' + e.msg] = e; L.st.errs = ne; }
  L.st.nb = cur; L.st.flap.clear();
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

// ---------------------------------------------------------------- CLI
const MODES = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', rtr: '(config-router)#' };
const isCfg = m => m === 'conf' || m === 'if' || m === 'rtr';
const R = S => S.L.R[S.rn];
const INV = '__INV__';
const parseIfArgs = a => { if (!a.length) return null; let n = normIf(a[0]); if (n) return { ifn: n, used: 1 }; if (a.length > 1) { n = normIf(a[0] + a[1]); if (n) return { ifn: n, used: 2 }; } return null; };
const ipArg = s => ip2n(s);

const HELP = { show: 'Show running system information', configure: 'Enter configuration mode', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands', ping: 'Send echo messages', traceroute: 'Trace route to destination', clear: 'Reset functions', exit: 'Exit from the EXEC', end: 'Exit from configure mode', interface: 'Select an interface to configure', router: 'Enable a routing process', hostname: 'Set system\'s network name', ip: 'Global IP configuration subcommands', ospf: 'OSPF information', neighbor: 'Neighbor list', database: 'Database summary', route: 'IP routing table', network: 'Enable routing on an IP network', area: 'OSPF area parameters', 'router-id': 'router-id for this OSPF process', 'passive-interface': 'Suppress routing updates on an interface', redistribute: 'Redistribute information from another routing protocol', 'default-information': 'Control distribution of default information', 'summary-address': 'Configure IP address summaries', 'auto-cost': 'Calculate OSPF interface cost according to bandwidth', shutdown: 'Shutdown the selected interface', address: 'Set the IP address of an interface', cost: 'Interface cost', 'hello-interval': 'Time between HELLO packets', 'dead-interval': 'Interval after which a neighbor is declared dead', priority: 'Router priority', authentication: 'Enable authentication', 'authentication-key': 'Authentication password (key)', 'message-digest-key': 'Message digest authentication password (key)', 'mtu-ignore': 'Ignores the MTU in DBD packets', mtu: 'Set IP Maximum Transmission Unit', bandwidth: 'Set bandwidth informational parameter', description: 'Interface specific description', 'running-config': 'Current operating configuration', brief: 'Brief summary of IP status and configuration', 'border-routers': 'Border and Boundary Router Information', 'virtual-links': 'Virtual link information', protocols: 'IP routing protocol process parameters and statistics', logging: 'Show the contents of logging buffers', interfaces: 'Interface status and configuration', debug: 'Debugging functions', undebug: 'Disable debugging functions', do: 'To run exec commands in config mode', no: 'Negate a command or set its defaults', 'prefix-list': 'Build a prefix list', 'distribute-list': 'Filter networks in routing updates', 'maximum-paths': 'Forward packets over multiple paths', 'max-metric': 'Set maximum metric', copy: 'Copy from one file to another', write: 'Write running configuration to memory', terminal: 'Set terminal line parameters', 'log-adjacency-changes': 'Log changes in adjacency state', process: 'Reset OSPF process', timers: 'Adjust routing timers', 'compatible': 'Compatibility list', 'bfd': 'BFD configuration commands' };

function C_(w, f, opt = {}) { return { w: w.split(' '), f, rest: !!opt.rest, sub: opt.sub || null, ph: opt.ph || null, cfg: !!opt.cfg }; }
const SHOW = [
  C_('show running-config', (S, a) => showRun(S, a), { rest: 1 }),
  C_('show ip interface brief', S => showIpIntBrief(S)),
  C_('show ip interface', (S, a) => showIpInt(S, a), { rest: 1, ph: '<interface>' }),
  C_('show ip route', (S, a) => showRoute(S, a), { rest: 1, sub: [['ospf', 'Open Shortest Path First (OSPF)'], ['connected', 'Connected'], ['static', 'Static routes'], ['A.B.C.D', 'Network to display information about']] }),
  C_('show ip ospf', S => showOspf(S)),
  C_('show ip ospf neighbor', (S, a) => showNbr(S, a), { rest: 1, sub: [['detail', 'detail of all neighbors']] }),
  C_('show ip ospf interface', (S, a) => showOIf(S, a), { rest: 1, sub: [['brief', 'Brief summary of OSPF interface']] }),
  C_('show ip ospf database', (S, a) => showDb(S, a), { rest: 1, sub: [['router', 'Router Link States'], ['network', 'Network Link States'], ['summary', 'Network Summary Link States'], ['asbr-summary', 'ASBR Summary Link States'], ['external', 'External Link States'], ['nssa-external', 'NSSA External Link States'], ['self-originate', 'Self-originated link states']] }),
  C_('show ip ospf border-routers', S => showBR(S)),
  C_('show ip ospf virtual-links', S => showVL(S)),
  C_('show ip protocols', S => showProto(S)),
  C_('show ip prefix-list', S => showPL(S)),
  C_('show logging', S => showLog(S)),
  C_('show interfaces', (S, a) => showInterfaces(S, a), { rest: 1 }),
  C_('show clock', () => new Date().toString()),
];
const EXEC_COMMON = [
  ...SHOW,
  C_('ping', (S, a) => doPing(S, a), { rest: 1, ph: 'A.B.C.D' }),
  C_('traceroute', (S, a) => doTrace(S, a), { rest: 1, ph: 'A.B.C.D' }),
  C_('terminal length', () => '', { rest: 1 }),
  C_('exit', S => { S.mode = 'exec'; return ''; }),
];
const CMD = {
  exec: [...EXEC_COMMON, C_('enable', S => { S.mode = 'priv'; return ''; })],
  priv: [...EXEC_COMMON,
    C_('enable', () => ''),
    C_('disable', S => { S.mode = 'exec'; return ''; }),
    C_('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
    C_('clear ip ospf process', S => { S.pending = ans => { if (/^y(es)?$/i.test(ans)) { clearProc(S); } return ''; }; return { ask: 'Reset ALL OSPF processes? [no]: ' }; }),
    C_('copy running-config startup-config', () => 'Destination filename [startup-config]? \nBuilding configuration...\n[OK]'),
    C_('write memory', () => 'Building configuration...\n[OK]'),
    C_('debug ip ospf hello', S => { R(S).dbg.hello = true; replayDbg(S, 'hello'); return 'OSPF hello debugging is on'; }),
    C_('debug ip ospf adj', S => { R(S).dbg.adj = true; replayDbg(S, 'adj'); return 'OSPF adjacency debugging is on'; }),
    C_('undebug all', S => { R(S).dbg.hello = R(S).dbg.adj = false; return 'All possible debugging has been turned off'; }),
    C_('no debug all', S => { R(S).dbg.hello = R(S).dbg.adj = false; return 'All possible debugging has been turned off'; }),
  ],
  conf: [
    C_('hostname', (S, a, n) => { if (n) { R(S).host = R(S).name; return ''; } if (!a[0]) return INV; R(S).host = a[0]; return ''; }, { rest: 1, ph: 'WORD' }),
    C_('interface', cfgInterface, { rest: 1, ph: '<interface>' }),
    C_('router ospf', cfgRouterOspf, { rest: 1, ph: '<1-65535>' }),
    C_('ip route', cfgIpRoute, { rest: 1, ph: 'A.B.C.D A.B.C.D A.B.C.D|<interface>' }),
    C_('ip prefix-list', cfgPL, { rest: 1, ph: 'WORD [seq N] permit|deny A.B.C.D/LEN [ge N] [le N]' }),
    C_('end', S => { S.mode = 'priv'; return ''; }),
    C_('exit', S => { S.mode = 'priv'; return ''; }),
  ],
  if: [
    C_('ip address', cfgIpAddr, { rest: 1, ph: 'A.B.C.D A.B.C.D' }),
    C_('shutdown', cfgShut),
    C_('description', (S, a, n) => { curIf(S).desc = n ? '' : a.join(' '); return ''; }, { rest: 1, ph: 'LINE' }),
    C_('bandwidth', (S, a, n) => { const v = +a[0]; if (n) { curIf(S).bw = null; return ''; } if (!(v >= 1 && v <= 10000000)) return INV; curIf(S).bw = v; return ''; }, { rest: 1, ph: '<1-10000000> kilobits' }),
    C_('ip mtu', (S, a, n) => { if (n) { curIf(S).mtu = 1500; return ''; } const v = +a[0]; if (!(v >= 68 && v <= 1500)) return '% Invalid input: <68-1500>'; curIf(S).mtu = v; return ''; }, { rest: 1, ph: '<68-1500>' }),
    C_('ip ospf', cfgIpOspfArea, { rest: 1, ph: '<1-65535> area <id>' }),
    C_('ip ospf cost', (S, a, n) => ospfIfNum(S, a, n, 'cost', 1, 65535), { rest: 1, ph: '<1-65535>' }),
    C_('ip ospf hello-interval', (S, a, n) => ospfIfNum(S, a, n, 'hello', 1, 65535), { rest: 1, ph: '<1-65535> seconds' }),
    C_('ip ospf dead-interval', (S, a, n) => ospfIfNum(S, a, n, 'dead', 1, 65535), { rest: 1, ph: '<1-65535> seconds' }),
    C_('ip ospf priority', (S, a, n) => { const r = ospfIfNum(S, a, n, 'prio', 0, 255); if (n) curIf(S).o.prio = 1; return r; }, { rest: 1, ph: '<0-255>' }),
    C_('ip ospf network', cfgNetType, { rest: 1, sub: [['broadcast', 'Specify OSPF broadcast multi-access network'], ['non-broadcast', 'Specify OSPF NBMA network'], ['point-to-point', 'Specify OSPF point-to-point network'], ['point-to-multipoint', 'Specify OSPF point-to-multipoint network']] }),
    C_('ip ospf authentication', (S, a, n) => { const i = curIf(S); if (n) { i.o.auth = null; return ''; } const k = (a[0] || '').toLowerCase(); if (!k) i.o.auth = 'plain'; else if ('message-digest'.startsWith(k)) i.o.auth = 'md5'; else if ('null'.startsWith(k)) i.o.auth = 'null'; else return INV; return ''; }, { rest: 1, sub: [['message-digest', 'Use message-digest authentication'], ['null', 'Use no authentication']] }),
    C_('ip ospf authentication-key', (S, a, n) => { const i = curIf(S); i.o.akey = n ? null : (a.join(' ').slice(0, 8) || null); return ''; }, { rest: 1, ph: 'LINE (max 8 car.)' }),
    C_('ip ospf message-digest-key', cfgMd, { rest: 1, ph: '<1-255> md5 LINE' }),
    C_('ip ospf mtu-ignore', (S, a, n) => { curIf(S).o.mtuIgn = !n; return ''; }),
    C_('exit', S => { S.mode = 'conf'; S.ifn = null; return ''; }),
    C_('end', S => { S.mode = 'priv'; S.ifn = null; return ''; }),
  ],
  rtr: [
    C_('router-id', cfgRid, { rest: 1, ph: 'A.B.C.D' }),
    C_('network', cfgNetwork, { rest: 1, ph: 'A.B.C.D wildcard area <id>' }),
    C_('passive-interface', cfgPassive, { rest: 1, sub: [['default', 'Suppress routing updates on all interfaces']], ph: '<interface>' }),
    C_('area', cfgArea, { rest: 1, ph: '<id> stub|nssa|range|authentication|virtual-link|default-cost|filter-list' }),
    C_('auto-cost reference-bandwidth', (S, a, n) => { const o = ospf(S); if (n) { o.refbw = 100; return ''; } const v = +a[0]; if (!(v >= 1 && v <= 4294967)) return INV; o.refbw = v; return '% OSPF: Reference bandwidth is changed.\n        Please ensure reference bandwidth is consistent across all routers.'; }, { rest: 1, ph: '<1-4294967> Mbits per second' }),
    C_('default-information originate', cfgDefOrig, { rest: 1, sub: [['always', 'Always advertise default route'], ['metric', 'OSPF default metric'], ['metric-type', 'OSPF metric type for default routes']] }),
    C_('redistribute', cfgRedist, { rest: 1, sub: [['static', 'Static routes'], ['connected', 'Connected']] }),
    C_('summary-address', cfgSumAddr, { rest: 1, ph: 'A.B.C.D A.B.C.D [not-advertise]' }),
    C_('neighbor', (S, a, n) => { const ip = ipArg(a[0]); if (ip == null) return INV; const o = ospf(S); o.nbrs = o.nbrs.filter(x => x !== ip); if (!n) o.nbrs.push(ip); return ''; }, { rest: 1, ph: 'A.B.C.D' }),
    C_('maximum-paths', (S, a, n) => { const v = +a[0]; if (n) { ospf(S).maxPaths = 4; return ''; } if (!(v >= 1 && v <= 32)) return INV; ospf(S).maxPaths = v; return ''; }, { rest: 1, ph: '<1-32>' }),
    C_('max-metric router-lsa', (S, a, n) => { ospf(S).maxMetric = !n; return ''; }, { rest: 1 }),
    C_('distribute-list prefix', (S, a, n) => { if (n) { ospf(S).dlIn = null; return ''; } if (!a[0] || !/^in$/i.test(a[1] || '')) return '% Ce simulateur supporte : distribute-list prefix NOM in'; ospf(S).dlIn = a[0]; return ''; }, { rest: 1, ph: 'WORD in' }),
    C_('log-adjacency-changes', () => '', { rest: 1 }),
    C_('timers throttle spf', (S, a) => { const v = a.map(Number); if (v.length !== 3 || v.some(x => !(x >= 1))) return INV; ospf(S).spf = v; return ''; }, { rest: 1, ph: '<start> <hold> <max> (ms)' }),
    C_('compatible rfc1583', () => ''),
    C_('bfd all-interfaces', () => '% (simulateur) BFD accepté mais non simulé'),
    C_('exit', S => { S.mode = 'conf'; return ''; }),
    C_('end', S => { S.mode = 'priv'; return ''; }),
  ],
};
const curIf = S => R(S).ifs[S.ifn];
const ospf = S => R(S).ospf;

function cfgInterface(S, a, n) {
  const p = parseIfArgs(a); if (!p) return INV;
  const r = R(S), ifn = p.ifn;
  if (n) { if (ifn.startsWith('Lo') && r.ifs[ifn]) { delete r.ifs[ifn]; return ''; } return '% Only loopback interfaces can be removed in this lab'; }
  if (!r.ifs[ifn]) {
    if (!ifn.startsWith('Lo')) return `% Interface ${longIf(ifn)} does not exist on this router`;
    r.ifs[ifn] = mkIf(ifn); S.mode = 'if'; S.ifn = ifn;
    return `${stamp()}%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(ifn)}, changed state to up`;
  }
  S.mode = 'if'; S.ifn = ifn; return '';
}
function cfgRouterOspf(S, a, n) {
  const pid = +a[0]; if (!(pid >= 1 && pid <= 65535)) return INV;
  const r = R(S);
  if (n) { if (r.ospf && r.ospf.pid === pid) { r.ospf = null; for (const k of Object.keys(S.L.st.dr)) if (k.startsWith(r.name + '|')) delete S.L.st.dr[k]; } return ''; }
  if (r.ospf && r.ospf.pid !== pid) return `% Ce simulateur gère un seul processus OSPF par routeur (déjà : ospf ${r.ospf.pid})`;
  if (!r.ospf) r.ospf = mkOspf(pid);
  S.mode = 'rtr'; return '';
}
function cfgIpRoute(S, a, n) {
  const p = ipArg(a[0]), m = ipArg(a[1]); if (p == null || m == null || !validMask(m)) return INV;
  const r = R(S); let nh = null, ifn = null, ad = 1, rest = a.slice(2);
  if (rest[0] && ipArg(rest[0]) != null) { nh = ipArg(rest[0]); rest = rest.slice(1); }
  else if (rest.length) { const q = parseIfArgs(rest); if (!q) return INV; ifn = q.ifn; rest = rest.slice(q.used); if (rest[0] && ipArg(rest[0]) != null) { nh = ipArg(rest[0]); rest = rest.slice(1); } }
  if (rest[0] && /^\d+$/.test(rest[0])) ad = +rest[0];
  const pp = netOf(p, m);
  if (n) { r.statics = r.statics.filter(s => !(s.p === pp && s.m === m && (nh == null || s.nh === nh))); return ''; }
  if (nh == null && ifn == null) return '% Incomplete command.';
  if (!r.statics.some(s => s.p === pp && s.m === m && s.nh === nh && s.ifn === ifn)) r.statics.push({ p: pp, m, nh, ifn, ad });
  return '';
}
function cfgPL(S, a, n) {
  const r = R(S), name = a[0]; if (!name) return INV;
  let i = 1, seq = null;
  if (/^seq$/i.test(a[i] || '')) { seq = +a[i + 1]; i += 2; }
  if (n && a.length === 1) { delete r.pl[name]; return ''; }
  const act = (a[i] || '').toLowerCase(); if (act !== 'permit' && act !== 'deny') return INV;
  const pm = /^(\d+\.\d+\.\d+\.\d+)\/(\d+)$/.exec(a[i + 1] || ''); if (!pm) return INV;
  const len = +pm[2], pp = netOf(ip2n(pm[1]), len2mask(len));
  let ge = null, le = null; for (let j = i + 2; j < a.length; j += 2) { if (/^ge$/i.test(a[j])) ge = +a[j + 1]; else if (/^le$/i.test(a[j])) le = +a[j + 1]; }
  const list = r.pl[name] || (r.pl[name] = []);
  if (seq == null) seq = (list.length ? Math.max(...list.map(e => e.seq)) : 0) + 5;
  const idx = list.findIndex(e => e.seq === seq); if (idx >= 0) list.splice(idx, 1);
  if (!n) list.push({ seq, act, p: pp, len, ge, le });
  return '';
}
function cfgIpAddr(S, a, n) {
  const i = curIf(S);
  if (n) { i.ip = null; i.mask = null; return ''; }
  const ip = ipArg(a[0]), m = ipArg(a[1]); if (ip == null || m == null || !validMask(m)) return INV;
  if (m !== FULLM && (netOf(ip, m) === ip || (ip | ~m) >>> 0 === ip >>> 0 && m !== 0xFFFFFFFE)) return 'Bad mask /' + bits(m) + ' for address ' + n2ip(ip);
  for (const o of Object.values(R(S).ifs)) if (o !== i && o.ip != null) { const mm = Math.min(o.mask, m) >>> 0; const mk = bits(o.mask) < bits(m) ? o.mask : m; if (netOf(o.ip, mk) === netOf(ip, mk)) return `% ${n2ip(netOf(ip, m))} overlaps with ${longIf(o.name)}`; }
  i.ip = ip; i.mask = m; return '';
}
function cfgShut(S, a, n) {
  const i = curIf(S), r = R(S), was = i.shut; i.shut = !n;
  if (was === i.shut) return '';
  if (i.shut) return `${stamp()}%LINK-5-CHANGED: Interface ${longIf(i.name)}, changed state to administratively down\n${stamp()}%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(i.name)}, changed state to down`;
  const up = ifUp(S.L, r, i);
  return `${stamp()}%LINK-3-UPDOWN: Interface ${longIf(i.name)}, changed state to up` + (up ? `\n${stamp()}%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(i.name)}, changed state to up` : '');
}
function ospfIfNum(S, a, n, f, lo, hi) { const i = curIf(S); if (n) { i.o[f] = null; return ''; } const v = +a[0]; if (!(Number.isInteger(v) && v >= lo && v <= hi)) return INV; i.o[f] = v; return ''; }
function cfgIpOspfArea(S, a, n) {
  const pid = +a[0]; if (!(pid >= 1 && pid <= 65535) || !/^area$/i.test(a[1] || '')) return INV;
  const ar = parseArea(a[2]); if (ar == null) return INV;
  const i = curIf(S), r = R(S);
  if (n) { i.o.pid = null; i.o.area = null; return ''; }
  if (r.ospf && r.ospf.pid !== pid) return `% Ce simulateur gère un seul processus OSPF (ospf ${r.ospf.pid})`;
  if (!r.ospf) r.ospf = mkOspf(pid);
  i.o.pid = pid; i.o.area = ar; return '';
}
function cfgNetType(S, a, n) {
  const i = curIf(S); if (n) { i.o.net = null; return ''; }
  const k = (a[0] || '').toLowerCase(), k2 = (a[1] || '').toLowerCase();
  const map = [['broadcast', 'BROADCAST'], ['non-broadcast', 'NON_BROADCAST'], ['point-to-point', 'POINT_TO_POINT'], ['point-to-multipoint', 'POINT_TO_MULTIPOINT']];
  const h = map.filter(x => x[0].startsWith(k)); if (!k || h.length !== 1) return h.length > 1 ? '% Ambiguous command' : INV;
  if (h[0][1] === 'POINT_TO_POINT' && i.name.startsWith('Lo')) { i.o.net = 'POINT_TO_POINT'; return ''; }
  i.o.net = h[0][1] === 'POINT_TO_MULTIPOINT' && k2 && 'non-broadcast'.startsWith(k2) ? 'POINT_TO_MULTIPOINT' : h[0][1];
  return '';
}
function cfgMd(S, a, n) {
  const i = curIf(S), id = +a[0]; if (!(id >= 1 && id <= 255)) return INV;
  if (n) { delete i.o.md[id]; return ''; }
  if (!/^md5$/i.test(a[1] || '') || !a[2]) return INV;
  let k = a.slice(2); if (k[0] === '0' || k[0] === '7') k = k.slice(1);
  i.o.md[id] = k.join(' ').slice(0, 16); return '';
}
function cfgRid(S, a, n) {
  const o = ospf(S); let msg = '';
  if (n) { o.rid = null; return '% OSPF: Reload or use "clear ip ospf process" command, for this to take effect'; }
  const ip = ipArg(a[0]); if (ip == null) return INV;
  const dup = Object.values(S.L.R).find(z => z !== R(S) && z.ospf && z.ospf.arid === ip);
  o.rid = ip;
  if (o.arid != null && o.arid !== ip) msg = '% OSPF: Reload or use "clear ip ospf process" command, for this to take effect';
  if (dup && !msg) msg = '';
  return msg;
}
function cfgNetwork(S, a, n) {
  const ip = ipArg(a[0]), wc = ipArg(a[1]); if (ip == null || wc == null || !/^area$/i.test(a[2] || '')) return a.length < 4 ? '% Incomplete command.' : INV;
  const ar = parseArea(a[3]); if (ar == null) return INV;
  const o = ospf(S);
  const nip = (ip & ~wc) >>> 0;
  if (n) { o.nets = o.nets.filter(x => !(x.ip === nip && x.wc === wc)); return ''; }
  const ex = o.nets.find(x => x.ip === nip && x.wc === wc);
  if (ex) { if (ex.area !== ar) return `% Network area ID mismatch with configured network ${n2ip(ip)} ${n2ip(wc)} area ${ex.area}`; return ''; }
  o.nets.push({ ip: nip, wc, area: ar });
  return '';
}
function cfgPassive(S, a, n) {
  const o = ospf(S);
  if ((a[0] || '').toLowerCase() === 'default' || ('default'.startsWith((a[0] || '').toLowerCase()) && a[0] && !normIf(a[0]))) { o.pasDef = !n; o.pas.clear(); o.npas.clear(); return ''; }
  const p = parseIfArgs(a); if (!p) return INV; if (!R(S).ifs[p.ifn]) return `% Interface ${p.ifn} absente`;
  if (n) { if (o.pasDef) o.npas.add(p.ifn); else o.pas.delete(p.ifn); }
  else { if (o.pasDef) o.npas.delete(p.ifn); else o.pas.add(p.ifn); }
  return '';
}
function cfgArea(S, a, n) {
  const o = ospf(S), ar = parseArea(a[0]); if (ar == null) return INV;
  const k = (a[1] || '').toLowerCase(); const A = getArea(o, ar);
  const is = w => k && w.startsWith(k);
  if (is('stub')) {
    if (ar === '0') return '% OSPF: Backbone can not be configured as stub area';
    const ns = (a[2] || '').toLowerCase().startsWith('no-s');
    if (n) { if (ns) A.noSum = false; else { A.type = 'normal'; A.noSum = false; } return ''; }
    A.type = 'stub'; A.noSum = ns || (A.type === 'stub' && A.noSum && false); if (ns) A.noSum = true; return '';
  }
  if (is('nssa')) {
    if (ar === '0') return '% OSPF: Backbone can not be configured as NSSA area';
    const rest = a.slice(2).map(x => x.toLowerCase());
    const ns = rest.some(x => x.startsWith('no-s')), di = rest.some(x => x.startsWith('default-i'));
    if (n) { if (ns) A.noSum = false; if (di) A.nssaDef = false; if (!ns && !di) { A.type = 'normal'; A.noSum = false; A.nssaDef = false; } return ''; }
    A.type = 'nssa'; if (ns) A.noSum = true; if (di) A.nssaDef = true; return '';
  }
  if (is('range')) {
    const ip = ipArg(a[2]), m = ipArg(a[3]); if (ip == null || m == null || !validMask(m)) return INV;
    const p = netOf(ip, m); A.ranges = A.ranges.filter(x => !(x.ip === p && x.mask === m));
    if (!n) A.ranges.push({ ip: p, mask: m, adv: !(a[4] || '').toLowerCase().startsWith('not'), active: 0 });
    return '';
  }
  if (is('authentication')) { A.auth = n ? null : ((a[2] || '').toLowerCase().startsWith('m') ? 'md5' : 'plain'); return ''; }
  if (is('virtual-link')) {
    if (ar === '0') return '% OSPF: Area 0 can not be a transit area';
    const rid = ipArg(a[2]); if (rid == null) return INV;
    o.vlinks = o.vlinks.filter(v => !(v.area === ar && v.peer === rid)); if (!n) o.vlinks.push({ area: ar, peer: rid });
    return '';
  }
  if (is('default-cost')) { const v = +a[2]; if (n) { A.defCost = 1; return ''; } if (!(v >= 0)) return INV; A.defCost = v; return ''; }
  if (is('filter-list')) {
    if (!/^prefix$/i.test(a[2] || '') || !a[3] || !/^(in|out)$/i.test(a[4] || '')) return '% Syntaxe : area X filter-list prefix NOM in|out';
    const f = a[4].toLowerCase() === 'in' ? 'filtIn' : 'filtOut'; A[f] = n ? null : a[3]; return '';
  }
  return INV;
}
function cfgDefOrig(S, a, n) {
  const o = ospf(S); if (n) { o.defOrig = null; return ''; }
  const d = { always: false, metric: null, mt: null };
  for (let i = 0; i < a.length; i++) { const k = a[i].toLowerCase(); if ('always'.startsWith(k)) d.always = true; else if (k === 'metric') d.metric = +a[++i]; else if (k === 'metric-type') d.mt = +a[++i]; else return INV; }
  o.defOrig = d; return '';
}
function cfgRedist(S, a, n) {
  const o = ospf(S), k = (a[0] || '').toLowerCase();
  const src = 'static'.startsWith(k) && k ? 'static' : 'connected'.startsWith(k) && k ? 'connected' : null; if (!src) return '% Ce simulateur supporte : redistribute static|connected';
  if (n) { delete o.redist[src]; return ''; }
  const d = { subnets: false, metric: null, mt: null };
  for (let i = 1; i < a.length; i++) { const w = a[i].toLowerCase(); if ('subnets'.startsWith(w)) d.subnets = true; else if (w === 'metric') d.metric = +a[++i]; else if (w === 'metric-type') d.mt = +a[++i]; else return INV; }
  o.redist[src] = d;
  return d.subnets ? '' : '% Only classful networks will be redistributed';
}
function cfgSumAddr(S, a, n) {
  const ip = ipArg(a[0]), m = ipArg(a[1]); if (ip == null || m == null || !validMask(m)) return INV;
  const o = ospf(S), p = netOf(ip, m); o.sumAddr = o.sumAddr.filter(x => !(x.ip === p && x.mask === m));
  if (!n) o.sumAddr.push({ ip: p, mask: m, noAdv: (a[2] || '').toLowerCase().startsWith('not') });
  return '';
}
function clearProc(S) {
  const L = S.L, r = R(S), o = r.ospf; if (!o) return;
  const old = o.arid; o.arid = null; o.arid = o.rid ?? autoRid(L, r);
  for (const v of Object.values(L.st.dr)) { if (v.dr && v.dr.startsWith(r.name + '|')) v.dr = null; if (v.bdr && v.bdr.startsWith(r.name + '|')) v.bdr = null; }
  for (const k of Object.keys(L.st.dr)) if (k.startsWith(r.name + '|')) delete L.st.dr[k];
  if (old != null) L.st.flap.add(old); if (o.arid != null) L.st.flap.add(o.arid);
  o.t0 = now();
  compute(L);
}
function replayDbg(S, kind) { const L = S.L; for (const e of L.c.errs) if (e.rn === S.rn && e.kind === kind) R(S).out.push(stamp() + e.msg); }

// --------------------------------------------------- exec / help / complete
function prompt(S) { return R(S).host + MODES[S.mode]; }
function tokenize(s) { return s.trim().split(/\s+/).filter(Boolean); }
function resolve(list, toks) {
  const lt = toks.map(t => t.toLowerCase());
  let best = null;
  for (const c of list) { const w = c.w; let i = 0; for (; i < w.length && i < lt.length; i++) if (!w[i].startsWith(lt[i])) break; if (i === w.length && (!best || w.length > best.w.length)) best = c; }
  if (best) {
    for (let i = 0; i < best.w.length; i++) {
      if (best.w[i] === lt[i]) continue;
      const alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i).every((x, j) => x === best.w[j]) && c.w[i].startsWith(lt[i])).map(c => c.w[i]));
      if (alts.size > 1) return { err: 'amb' };
    }
    if (lt.length > best.w.length && !best.rest) return { err: 'inv', pos: best.w.length };
    return { c: best, args: toks.slice(best.w.length) };
  }
  let maxI = 0, partial = false;
  for (const c of list) { let i = 0; for (; i < c.w.length && i < lt.length; i++) if (!c.w[i].startsWith(lt[i])) break; if (i > maxI) maxI = i; if (i === lt.length && i < c.w.length) partial = true; }
  if (partial) {
    const i = lt.length - 1;
    const alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i + 1).every((x, j) => x.startsWith(lt[j]))).map(c => c.w.slice(0, i + 1).join(' ')));
    if (alts.size > 1 && ![...alts].some(a => a.split(' ')[i] === lt[i])) return { err: 'amb' };
    return { err: 'inc' };
  }
  return { err: 'inv', pos: maxI };
}
function caret(S, line, pos) {
  const toks = tokenize(line); let idx = 0, from = 0;
  for (let i = 0; i < toks.length; i++) { const j = line.indexOf(toks[i], from); if (i === pos) { idx = j; break; } from = j + toks[i].length; idx = from + 1; }
  return ' '.repeat(prompt(S).length + idx) + '^\n% Invalid input detected at \'^\' marker.';
}
function applyPipes(text, pipes) {
  let lines = text.split('\n');
  for (const p of pipes) {
    const t = tokenize(p); if (!t.length) continue; const k = t[0].toLowerCase(); const re = new RegExp(t.slice(1).join(' ').replace(/[.*+?^${}()|[\]\\]/g, m => m === '.' || m === '*' ? m : '\\' + m));
    if ('include'.startsWith(k)) lines = lines.filter(l => re.test(l));
    else if ('exclude'.startsWith(k)) lines = lines.filter(l => !re.test(l));
    else if ('begin'.startsWith(k)) { const i = lines.findIndex(l => re.test(l)); lines = i < 0 ? [] : lines.slice(i); }
    else if ('section'.startsWith(k)) { const out = []; let on = false; for (const l of lines) { if (!/^\s/.test(l)) on = re.test(l); if (on) out.push(l); } lines = out; }
  }
  return lines.join('\n');
}
// returns {out, ask?}
function exec(S, line) {
  const L = S.L;
  if (S.pending) { const f = S.pending; S.pending = null; const o = f(line.trim()); return { out: o || '' }; }
  const [cmd, ...pipes] = line.split('|');
  let toks = tokenize(cmd); if (!toks.length) return { out: '' };
  let mode = S.mode;
  if (isCfg(mode) && toks[0].toLowerCase() === 'do' && toks.length > 1) {
    const save = S.mode; S.mode = 'priv'; const r = exec(S, toks.slice(1).join(' ') + (pipes.length ? '|' + pipes.join('|') : '')); if (S.mode === 'priv') S.mode = save; return r;
  }
  if (/^\^z$/i.test(toks[0])) { if (isCfg(mode)) S.mode = 'priv'; return { out: '' }; }
  let neg = false;
  if (toks[0].toLowerCase() === 'no' && (isCfg(mode) || toks[1] && /^deb/i.test(toks[1]))) { neg = true; toks = toks.slice(1); if (!toks.length) return { out: '% Incomplete command.' }; }
  let list = CMD[mode];
  if (neg && !isCfg(mode)) { list = CMD.priv; neg = false; toks = ['no', ...toks]; }
  let res = resolve(list, toks);
  if (!res.c && (mode === 'if' || mode === 'rtr')) { const r2 = resolve(CMD.conf, toks); if (r2.c) { S.mode = 'conf'; S.ifn = null; res = r2; } }
  if (!res.c && !isCfg(mode) && mode === 'exec') { const r3 = resolve(CMD.priv, toks); if (r3.c) return { out: '% Commande disponible en mode privilégié — tapez "enable" d\'abord.' }; }
  if (!res.c) {
    if (res.err === 'amb') return { out: `% Ambiguous command:  "${line.trim()}"` };
    if (res.err === 'inc') return { out: '% Incomplete command.' };
    return { out: caret(S, (neg ? 'no ' : '') + cmd, res.pos + (neg ? 1 : 0)) };
  }
  if ((mode === 'if' && !curIf(S)) || (mode === 'rtr' && !ospf(S))) { S.mode = 'conf'; }
  let o = res.c.f(S, res.args, neg);
  let ask = null;
  if (o && typeof o === 'object') { ask = o.ask; o = ''; }
  if (o === INV) o = caret(S, cmd, toks.length - 1 + (neg ? 1 : 0));
  if (Array.isArray(o)) o = o.join('\n');
  o = o || '';
  if (pipes.length && o) o = applyPipes(o, pipes);
  if (isCfg(mode) && !L.quiet) compute(L);
  return { out: o, ask };
}
function words(S, line) {
  const ends = /\s$/.test(line) || line === '';
  let toks = tokenize(line);
  let list = CMD[S.mode];
  if (isCfg(S.mode) && toks[0] && toks[0].toLowerCase() === 'do' && (toks.length > 1 || ends)) { toks = toks.slice(1); list = CMD.priv; }
  if (isCfg(S.mode) && toks[0] && toks[0].toLowerCase() === 'no' && (toks.length > 1 || ends)) toks = toks.slice(1);
  const prev = ends ? toks : toks.slice(0, -1), part = ends ? '' : (toks[toks.length - 1] || '').toLowerCase();
  const opts = new Map();
  for (const c of list) {
    const w = c.w; const n = Math.min(prev.length, w.length);
    let ok = true; for (let i = 0; i < n; i++) if (!w[i].startsWith(prev[i].toLowerCase())) { ok = false; break; }
    if (!ok) continue;
    if (prev.length < w.length) { if (w[prev.length].startsWith(part)) opts.set(w[prev.length], HELP[w[prev.length]] || ''); }
    else if (c.rest) {
      if (prev.length === w.length) { (c.sub || []).forEach(([s, d]) => { if (s.toLowerCase().startsWith(part)) opts.set(s, d); }); if (c.ph && !part) opts.set(c.ph, ''); }
    }
    if (prev.length === w.length && !part && !c.ph) opts.set('<cr>', '');
  }
  return opts;
}
function help(S, line) {
  const o = words(S, line);
  if (!o.size) return '% Unrecognized command';
  const ks = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b));
  const w = Math.max(...ks.map(k => k.length)) + 2;
  return ks.map(k => '  ' + pad(k, w) + (o.get(k) || '')).join('\n');
}
function complete(S, line) {
  if (/\s$/.test(line) || !line.trim()) return null;
  const o = [...words(S, line).keys()].filter(k => !/^[<A-Z]/.test(k));
  const toks = tokenize(line), last = toks[toks.length - 1];
  if (o.length === 1) return line.slice(0, line.length - last.length) + o[0] + ' ';
  const iff = normIf(last); if (iff && /\d/.test(last) && longIf(iff) !== last) return line.slice(0, line.length - last.length) + longIf(iff) + ' ';
  return null;
}

// ------------------------------------------------------------ SHOW output
const NO_OSPF = '%OSPF: Router process not running';
function hdr(r) { return `\n            OSPF Router with ID (${n2ip(r.ospf.arid)}) (Process ID ${r.ospf.pid})\n`; }
function showRun(S, a) {
  const r = R(S), o = r.ospf; const out = ['Building configuration...', '', 'Current configuration : 1683 bytes', '!', 'version 15.9', 'service timestamps log datetime msec', '!', 'hostname ' + r.host, '!'];
  const ifs = Object.values(r.ifs).sort((x, y) => (x.name.startsWith('Lo') ? 0 : 1) - (y.name.startsWith('Lo') ? 0 : 1) || x.name.localeCompare(y.name, undefined, { numeric: true }));
  for (const i of ifs) {
    out.push('interface ' + longIf(i.name));
    if (i.desc) out.push(' description ' + i.desc);
    if (i.bw) out.push(' bandwidth ' + i.bw);
    out.push(i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address');
    if (i.mtu !== 1500) out.push(' ip mtu ' + i.mtu);
    const q = i.o;
    if (q.auth === 'md5') out.push(' ip ospf authentication message-digest'); else if (q.auth === 'plain') out.push(' ip ospf authentication'); else if (q.auth === 'null') out.push(' ip ospf authentication null');
    if (q.akey) out.push(' ip ospf authentication-key ' + q.akey);
    for (const [k, v] of Object.entries(q.md)) out.push(` ip ospf message-digest-key ${k} md5 ${v}`);
    if (q.net) out.push(' ip ospf network ' + q.net.toLowerCase().replace(/_/g, '-'));
    if (q.hello != null) out.push(' ip ospf hello-interval ' + q.hello);
    if (q.dead != null) out.push(' ip ospf dead-interval ' + q.dead);
    if (q.prio !== 1) out.push(' ip ospf priority ' + q.prio);
    if (q.area != null) out.push(` ip ospf ${q.pid} area ${q.area}`);
    if (q.cost != null) out.push(' ip ospf cost ' + q.cost);
    if (q.mtuIgn) out.push(' ip ospf mtu-ignore');
    if (i.shut) out.push(' shutdown');
    out.push('!');
  }
  if (o) {
    out.push('router ospf ' + o.pid);
    if (o.rid != null) out.push(' router-id ' + n2ip(o.rid));
    if (o.maxMetric) out.push(' max-metric router-lsa');
    if (o.refbw !== 100) out.push(' auto-cost reference-bandwidth ' + o.refbw);
    for (const [id, A] of Object.entries(o.areas)) {
      if (A.auth) out.push(` area ${id} authentication${A.auth === 'md5' ? ' message-digest' : ''}`);
      if (A.defCost !== 1) out.push(` area ${id} default-cost ${A.defCost}`);
      if (A.filtIn) out.push(` area ${id} filter-list prefix ${A.filtIn} in`);
      if (A.filtOut) out.push(` area ${id} filter-list prefix ${A.filtOut} out`);
      if (A.type === 'stub') out.push(` area ${id} stub${A.noSum ? ' no-summary' : ''}`);
      if (A.type === 'nssa') out.push(` area ${id} nssa${A.nssaDef ? ' default-information-originate' : ''}${A.noSum ? ' no-summary' : ''}`);
      for (const rg of A.ranges) out.push(` area ${id} range ${n2ip(rg.ip)} ${n2ip(rg.mask)}${rg.adv ? '' : ' not-advertise'}`);
    }
    for (const v of o.vlinks) out.push(` area ${v.area} virtual-link ${n2ip(v.peer)}`);
    if (o.spf.join() !== '5000,10000,10000') out.push(' timers throttle spf ' + o.spf.join(' '));
    for (const s of o.sumAddr) out.push(` summary-address ${n2ip(s.ip)} ${n2ip(s.mask)}${s.noAdv ? ' not-advertise' : ''}`);
    for (const [k, d] of Object.entries(o.redist)) out.push(` redistribute ${k}${d.metric != null ? ' metric ' + d.metric : ''}${d.mt != null ? ' metric-type ' + d.mt : ''}${d.subnets ? ' subnets' : ''}`);
    if (o.pasDef) { out.push(' passive-interface default'); for (const x of o.npas) out.push(' no passive-interface ' + longIf(x)); }
    else for (const x of o.pas) out.push(' passive-interface ' + longIf(x));
    for (const n of o.nets) out.push(` network ${n2ip(n.ip)} ${n2ip(n.wc)} area ${n.area}`);
    for (const n of o.nbrs) out.push(' neighbor ' + n2ip(n));
    if (o.dlIn) out.push(` distribute-list prefix ${o.dlIn} in`);
    if (o.maxPaths !== 4) out.push(' maximum-paths ' + o.maxPaths);
    if (o.defOrig) out.push(' default-information originate' + (o.defOrig.always ? ' always' : '') + (o.defOrig.metric != null ? ' metric ' + o.defOrig.metric : '') + (o.defOrig.mt != null ? ' metric-type ' + o.defOrig.mt : ''));
    out.push('!');
  }
  for (const s of r.statics) out.push(`ip route ${n2ip(s.p)} ${n2ip(s.m)}${s.ifn ? ' ' + longIf(s.ifn) : ''}${s.nh != null ? ' ' + n2ip(s.nh) : ''}${s.ad !== 1 ? ' ' + s.ad : ''}`);
  for (const [nm, l] of Object.entries(r.pl)) for (const e of l) out.push(`ip prefix-list ${nm} seq ${e.seq} ${e.act} ${n2ip(e.p)}/${e.len}${e.ge != null ? ' ge ' + e.ge : ''}${e.le != null ? ' le ' + e.le : ''}`);
  out.push('!', 'end');
  return out.join('\n');
}
function ifStatus(L, r, i) { if (i.shut) return ['administratively down', 'down']; return ifUp(L, r, i) ? ['up', 'up'] : ['down', 'down']; }
function showIpIntBrief(S) {
  const r = R(S), out = ['Interface                  IP-Address      OK? Method Status                Protocol'];
  for (const i of Object.values(r.ifs).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))) {
    const [s, p] = ifStatus(S.L, r, i);
    out.push(pad(longIf(i.name), 27) + pad(i.ip != null ? n2ip(i.ip) : 'unassigned', 16) + pad(i.ip != null ? 'YES' : 'NO', 4) + pad(i.ip != null ? 'manual' : 'unset', 7) + pad(s, 22) + p);
  }
  return out.join('\n');
}
function showIpInt(S, a) {
  const p = parseIfArgs(a); if (!p) return INV; const r = R(S), i = r.ifs[p.ifn]; if (!i) return '% Invalid interface';
  const [s, pr] = ifStatus(S.L, r, i);
  const out = [`${longIf(i.name)} is ${s}, line protocol is ${pr}`];
  if (i.ip != null) out.push(`  Internet address is ${n2ip(i.ip)}/${bits(i.mask)}`, `  Broadcast address is 255.255.255.255`, `  MTU is ${i.mtu} bytes`);
  else out.push('  Internet protocol processing disabled');
  const x = S.L.c.oif[r.name + '|' + i.name];
  out.push('  Multicast reserved groups joined: ' + (x && !x.passive ? (x.key === x.dr || x.key === x.bdr ? '224.0.0.5 224.0.0.6' : '224.0.0.5') : ''));
  return out.join('\n');
}
function showInterfaces(S, a) {
  const r = R(S); const p = a.length ? parseIfArgs(a) : null; const list = p ? [r.ifs[p.ifn]].filter(Boolean) : Object.values(r.ifs);
  if (!list.length) return '% Invalid interface';
  return list.map(i => { const [s, pr] = ifStatus(S.L, r, i); const bw = i.bw ?? defBw(i.name); return `${longIf(i.name)} is ${s}, line protocol is ${pr}\n  Hardware is ${i.name.startsWith('Lo') ? 'Loopback' : i.name.startsWith('Se') ? 'M4T' : 'iGbE'}\n  ${i.desc ? 'Description: ' + i.desc + '\n  ' : ''}${i.ip != null ? 'Internet address is ' + n2ip(i.ip) + '/' + bits(i.mask) + '\n  ' : ''}MTU ${i.name.startsWith('Lo') ? 1514 : 1500} bytes, BW ${bw} Kbit/sec, DLY ${i.name.startsWith('Lo') ? 5000 : 10} usec,\n     reliability 255/255, txload 1/255, rxload 1/255`; }).join('\n');
}
const CODES = `Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP
       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area
       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2
       E1 - OSPF external type 1, E2 - OSPF external type 2
       i - IS-IS, su - IS-IS summary, L1 - IS-IS level-1, L2 - IS-IS level-2
       ia - IS-IS inter area, * - candidate default, U - per-user static route
       o - ODR, P - periodic downloaded static route, H - NHRP, l - LISP
       + - replicated route, % - next hop override, p - overrides from PfR
`;
function routeLine(S, e, top) {
  const L = S.L; let code = e.code;
  if (e.p === 0 && e.m === 0) code = code.replace(/^(\w)\s?/, '$1*');
  const k = S.rn + pk(e.p, e.m), age = hms((now() - (L.st.rt[k]?.t ?? now())) / 1000);
  const dst = top ? pk(e.p, e.m) : (e._sub ? n2ip(e.p) : pk(e.p, e.m));
  const lead = (top ? pad(code, 6) : pad(code, 9)) + dst;
  if (e.code === 'C' || e.code === 'L') return `${lead} is directly connected, ${longIf(e.nh[0].ifn)}`;
  if (e.null0) return `${lead} is a summary, ${age}, Null0`;
  if (e.code === 'S') { const h = e.nh[0]; return h.gw != null ? `${lead} [${e.ad}/0] via ${n2ip(h.gw)}` : `${lead} is directly connected, ${longIf(h.ifn)}`; }
  const m = `[${e.ad}/${e.cost}]`;
  return e.nh.map((h, j) => (j === 0 ? `${lead} ${m}` : ' '.repeat(lead.length + 1) + m) + ` via ${h.gw != null ? n2ip(h.gw) : '0.0.0.0'}, ${age}, ${longIf(h.ifn)}`).join('\n');
}
function showRoute(S, a) {
  const L = S.L, r = R(S); let rib = L.c.rib[r.name] || [];
  const f = (a[0] || '').toLowerCase();
  if (f && ip2n(a[0]) != null) return routeEntry(S, ip2n(a[0]), a[1] ? ip2n(a[1]) : null);
  if (f) { if ('ospf'.startsWith(f)) rib = rib.filter(e => e.code[0] === 'O'); else if ('connected'.startsWith(f)) rib = rib.filter(e => e.code === 'C' || e.code === 'L'); else if ('static'.startsWith(f)) rib = rib.filter(e => e.code === 'S'); else return INV; }
  const def = (L.c.rib[r.name] || []).find(e => e.p === 0 && e.m === 0);
  const out = [CODES, def ? `Gateway of last resort is ${def.nh[0] && def.nh[0].gw != null ? n2ip(def.nh[0].gw) : '0.0.0.0'} to network 0.0.0.0` : 'Gateway of last resort is not set', ''];
  const groups = new Map();
  for (const e of rib) { if (e.p === 0 && e.m === 0) { out.push(routeLine(S, e, true)); continue; } const cm = classful(e.p), cn = netOf(e.p, cm); const k = cn + '|' + cm; if (!groups.has(k)) groups.set(k, { cn, cm, list: [] }); groups.get(k).list.push(e); }
  for (const g of groups.values()) {
    if (g.list.length === 1 && g.list[0].m === g.cm) { out.push(routeLine(S, g.list[0], true)); continue; }
    const masks = new Set(g.list.map(e => e.m));
    if (masks.size === 1) { out.push(`      ${n2ip(g.cn)}/${bits([...masks][0])} is subnetted, ${g.list.length} subnets`); g.list.forEach(e => { e._sub = true; out.push(routeLine(S, e, false)); delete e._sub; }); }
    else { out.push(`      ${n2ip(g.cn)}/${bits(g.cm)} is variably subnetted, ${g.list.length} subnets, ${masks.size} masks`); g.list.forEach(e => out.push(routeLine(S, e, false))); }
  }
  return out.join('\n');
}
function routeEntry(S, ip, m) {
  const L = S.L; const rib = L.c.rib[S.rn] || [];
  const e = m != null ? rib.find(z => z.p === netOf(ip, m) && z.m === m) : lookup(L, S.rn, ip);
  if (!e) return '% Network not in table';
  const type = { 'O': 'intra area', 'O IA': 'inter area', 'O E1': 'extern 1', 'O E2': 'extern 2', 'O N1': 'NSSA extern 1', 'O N2': 'NSSA extern 2' }[e.code];
  const out = [`Routing entry for ${pk(e.p, e.m)}`];
  if (e.code === 'C' || e.code === 'L') out.push('  Known via "connected", distance 0, metric 0 (connected, via interface)');
  else if (e.code === 'S') out.push(`  Known via "static", distance ${e.ad}, metric 0`);
  else {
    out.push(`  Known via "ospf ${R(S).ospf.pid}", distance ${e.ad}, metric ${e.cost}${type ? ', type ' + type : ''}${e.fwd != null ? ', forward metric ' + e.fwd : ''}`);
    if (e.null0) out.push('  Routing Descriptor Blocks:', '  * directly connected, via Null0', '      Route metric is 0, traffic share count is 1');
    else { out.push('  Routing Descriptor Blocks:'); e.nh.forEach((h, j) => out.push(`  ${j === 0 ? '*' : ' '} ${h.gw != null ? n2ip(h.gw) : '0.0.0.0'}, from ${e.via != null ? n2ip(e.via) : n2ip(h.gw ?? 0)}, via ${longIf(h.ifn)}`, `      Route metric is ${e.cost}, traffic share count is 1`)); }
  }
  return out.join('\n');
}
function showOspf(S) {
  const L = S.L, r = R(S), o = r.ospf; if (!o) return NO_OSPF;
  const C = L.c, ars = [...(C.areas[r.name] || [])].sort((a, b) => +a - +b);
  const out = [` Routing Process "ospf ${o.pid}" with ID ${o.arid != null ? n2ip(o.arid) : '0.0.0.0'}`, ` Start time: 00:00:${String(o.t0 % 60).padStart(2, '0')}.000, Time elapsed: ${hms((now() - o.t0) / 1000)}.000`, ' Supports only single TOS(TOS0) routes', ' Supports opaque LSA', ' Supports Link-local Signaling (LLS)', ' Supports area transit capability', ' Supports NSSA (compatible with RFC 3101)', ' Event-log enabled, Maximum number of events: 1000, Mode: cyclic'];
  if (C.abr.has(r.name)) out.push(' It is an area border router');
  if (C.asbr.has(r.name)) out.push(' It is an autonomous system boundary router');
  const rd = Object.entries(o.redist); if (rd.length || o.defOrig) { out.push(' Redistributing External Routes from,'); rd.forEach(([k, d]) => out.push(`    ${k}${d.subnets ? ', includes subnets in redistribution' : ''}`)); }
  out.push(` Router is ${o.maxMetric ? '' : 'not '}originating router-LSAs with maximum metric`);
  out.push(` Initial SPF schedule delay ${o.spf[0]} msecs`, ` Minimum hold time between two consecutive SPFs ${o.spf[1]} msecs`, ` Maximum wait time between two consecutive SPFs ${o.spf[2]} msecs`, ' Incremental-SPF disabled', ' Minimum LSA interval 5 secs', ' Minimum LSA arrival 1000 msecs', ' LSA group pacing timer 240 secs', ' Interface flood pacing timer 33 msecs', ' Retransmission pacing timer 66 msecs');
  const ns = ars.filter(a => a === '0' || (o.areas[a]?.type || 'normal') === 'normal').length;
  const st = ars.filter(a => o.areas[a]?.type === 'stub').length, nssa = ars.filter(a => o.areas[a]?.type === 'nssa').length;
  out.push(` Number of external LSA ${ns ? C.t5.length : 0}. Checksum Sum ${hex(C.t5.reduce((s, l) => s + hash(l.id + '' + l.adv), 0) & 0xFFFFFF, 6)}`);
  out.push(` Number of areas in this router is ${ars.length}. ${ns} normal ${st} stub ${nssa} nssa`, ` Number of areas transit capable is ${C.vl.some(v => v.rn === r.name && v.up) ? 1 : 0}`, ' External flood list length 0', ' IETF NSF helper support enabled', ' Cisco NSF helper support enabled', ` Reference bandwidth unit is ${o.refbw} mbps`);
  for (const a of ars) {
    const xs = (C.byR[r.name] || []).filter(x => x.area === a); const A = o.areas[a];
    out.push(`    Area ${a === '0' ? 'BACKBONE(0)' : a}`);
    out.push(`        Number of interfaces in this area is ${xs.length}${xs.some(x => x.type === 'LOOPBACK') ? ` (${xs.filter(x => x.type === 'LOOPBACK').length} loopback)` : ''}`);
    if (A?.type === 'stub') out.push(`        It is a stub area${A.noSum ? ', no summary LSA in this area' : ''}`, ...(C.abr.has(r.name) ? [`        Generates stub default route with cost ${A.defCost}`] : []));
    if (A?.type === 'nssa') { out.push(`        It is a NSSA area${A.noSum ? ', no summary LSA in this area' : ''}`); if (C.abr.has(r.name)) { out.push(`        Perform type-7/type-5 LSA translation${C.A[a]?.translator === r.name ? '' : ' (standby)'}`); if (A.nssaDef || A.noSum) out.push('        Generates NSSA default route with cost 1'); } }
    out.push(`        Area has ${A?.auth === 'md5' ? 'message digest authentication' : A?.auth === 'plain' ? 'simple password authentication' : 'no authentication'}`);
    const sp = L.st.spf[r.name + '|' + a]; out.push(`        SPF algorithm last executed ${hms(sp ? (now() - sp.t) / 1000 : 0)}.${String(now() % 1000).padStart(3, '0')} ago`, `        SPF algorithm executed ${sp ? sp.n : 0} times`);
    out.push('        Area ranges are');
    for (const rg of (A?.ranges || [])) out.push(`           ${pk(rg.ip, rg.mask)} ${rg.active ? 'Active(' + rg.metric + ')' : 'Passive'} ${rg.adv ? 'Advertise' : 'DoNotAdvertise'}`);
    const D = C.A[a]; const n = D ? Object.keys(D.r1).length + Object.keys(D.r2).length + D.r3.length + D.r4.length + D.r7.length : 0;
    out.push(`        Number of LSA ${n}. Checksum Sum ${hex(n * 0x1A2B3 & 0xFFFFFF, 6)}`, '        Number of opaque link LSA 0. Checksum Sum 0x000000', '        Number of DCbitless LSA 0', '        Number of indication LSA 0', '        Number of DoNotAge LSA 0', '        Flood list length 0');
  }
  return out.join('\n');
}
function deadLeft(x) { return hms(x.dead - (Math.floor(now() / 1000) % x.hello)); }
function showNbr(S, a) {
  const L = S.L, r = R(S); if (!r.ospf) return NO_OSPF;
  const xs = L.c.byR[r.name] || [];
  if ((a[0] || '').toLowerCase().startsWith('d')) {
    const out = [];
    for (const x of xs) for (const n of x.nb) {
      out.push(` Neighbor ${n2ip(n.x.rid)}, interface address ${n2ip(n.x.ip)}`, `    In the area ${x.area} via interface ${longIf(x.n)}`, `    Neighbor priority is ${isDRT(x.type) ? n.x.prio : 0}, State is ${n.st}, 6 state changes`);
      if (isDRT(x.type)) out.push(`    DR is ${x.dr ? n2ip(L.c.oif[x.dr].ip) : '0.0.0.0'} BDR is ${x.bdr ? n2ip(L.c.oif[x.bdr].ip) : '0.0.0.0'}`);
      out.push(`    Options is 0x${x.atype === 'stub' ? '10' : x.atype === 'nssa' ? '18' : '12'} in Hello (${x.atype === 'normal' ? 'E-bit, ' : x.atype === 'nssa' ? 'N-bit, ' : ''}L-bit)`, `    Dead timer due in ${deadLeft(x)}`, '    Neighbor is up for 00:0' + (Math.floor(now() / 7000) % 10) + ':1' + (Math.floor(now() / 1000) % 10), '    Index 1/1/1, retransmission queue length 0, number of retransmission 0', '    First 0x0(0)/0x0(0)/0x0(0) Next 0x0(0)/0x0(0)/0x0(0)', '    Last retransmission scan length is 0, maximum is 0', '    Last retransmission scan time is 0 msec, maximum is 0 msec', '');
    }
    return out.join('\n');
  }
  const out = ['', 'Neighbor ID     Pri   State           Dead Time   Address         Interface'];
  for (const x of xs) for (const n of x.nb) {
    const st = n.st + '/' + (n.role === '-' ? '  -' : n.role);
    out.push(pad(n2ip(n.x.rid), 16) + lpad(isDRT(x.type) ? n.x.prio : 0, 3) + '   ' + pad(st, 16) + pad(deadLeft(x), 12) + pad(n2ip(n.x.ip), 16) + longIf(x.n));
  }
  for (const v of L.c.vl) if (v.rn === r.name && v.up) out.push(pad(n2ip(v.peer), 16) + lpad(0, 3) + '   ' + pad('FULL/  -', 16) + pad('-', 12) + pad(n2ip(L.c.byR[Object.values(L.R).find(z => z.ospf && z.ospf.arid === v.peer).name].find(x => x.area === v.T)?.ip ?? 0), 16) + 'OSPF_VL0');
  return out.join('\n');
}
function ifState(x) { if (x.type === 'LOOPBACK') return 'LOOP'; if (x.type === 'POINT_TO_POINT') return 'P2P'; if (x.type === 'POINT_TO_MULTIPOINT') return 'P2MP'; if (x.key === x.dr) return 'DR'; if (x.key === x.bdr) return 'BDR'; return x.dr ? 'DROTH' : 'WAIT'; }
function showOIf(S, a) {
  const L = S.L, r = R(S); if (!r.ospf) return NO_OSPF;
  let xs = (L.c.byR[r.name] || []).slice().sort((p, q) => q.n.localeCompare(p.n, undefined, { numeric: true }));
  if ((a[0] || '').toLowerCase().startsWith('b')) {
    const out = ['Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C'];
    for (const x of xs) out.push(pad(x.n, 13) + pad(r.ospf.pid, 6) + pad(x.area, 16) + pad(n2ip(x.ip) + '/' + bits(x.mask), 19) + pad(x.cost, 6) + pad(ifState(x), 6) + x.nb.filter(n => n.st === 'FULL').length + '/' + x.nb.length);
    return out.join('\n');
  }
  if (a.length) { const p = parseIfArgs(a); if (!p) return INV; xs = xs.filter(x => x.n === p.ifn); if (!xs.length) return `%OSPF: OSPF not enabled on ${longIf(p.ifn)}`; }
  const out = [];
  for (const x of xs) {
    const L2 = [`${longIf(x.n)} is up, line protocol is up `, `  Internet Address ${n2ip(x.ip)}/${bits(x.mask)}, Area ${x.area}, Attached via ${x.via}`, `  Process ID ${r.ospf.pid}, Router ID ${n2ip(x.rid)}, Network Type ${x.type}, Cost: ${x.cost}`, '  Topology-MTID    Cost    Disabled    Shutdown      Topology Name', `        0           ${pad(x.cost, 8)}  no          no            Base`];
    if (x.type === 'LOOPBACK') { L2.push('  Loopback interface is treated as a stub Host'); out.push(...L2); continue; }
    L2.push(`  Transmit Delay is 1 sec, State ${({ DROTH: 'DROTHER', P2P: 'POINT_TO_POINT', P2MP: 'POINT_TO_MULTIPOINT' })[ifState(x)] || ifState(x)}${isDRT(x.type) ? ', Priority ' + x.prio : ''}`);
    if (isDRT(x.type)) {
      const d = x.dr && L.c.oif[x.dr], b = x.bdr && L.c.oif[x.bdr];
      L2.push(d ? `  Designated Router (ID) ${n2ip(d.rid)}, Interface address ${n2ip(d.ip)}` : '  No designated router on this network');
      L2.push(b ? `  Backup Designated router (ID) ${n2ip(b.rid)}, Interface address ${n2ip(b.ip)}` : '  No backup designated router on this network');
    }
    L2.push(`  Timer intervals configured, Hello ${x.hello}, Dead ${x.dead}, Wait ${x.dead}, Retransmit 5`, '    oob-resync timeout ' + x.dead);
    L2.push(x.passive ? '    No Hellos (Passive interface) ' : `    Hello due in 00:00:0${Math.floor(now() / 1000) % Math.min(x.hello, 10)}`);
    L2.push('  Supports Link-local Signaling (LLS)', '  Cisco NSF helper support enabled', '  IETF NSF helper support enabled', '  Index 1/1/1, flood queue length 0', '  Next 0x0(0)/0x0(0)/0x0(0)', '  Last flood scan length is 1, maximum is 1', '  Last flood scan time is 0 msec, maximum is 0 msec');
    const full = x.nb.filter(n => n.st === 'FULL');
    L2.push(`  Neighbor Count is ${x.nb.length}, Adjacent neighbor count is ${full.length} `);
    for (const n of full) L2.push(`    Adjacent with neighbor ${n2ip(n.x.rid)}${n.role === 'DR' ? '  (Designated Router)' : n.role === 'BDR' ? '  (Backup Designated Router)' : ''}`);
    L2.push('  Suppress hello for 0 neighbor(s)');
    if (x.auth === 'md5') { const ids = Object.keys(x.i.o.md); L2.push('  Cryptographic authentication enabled'); if (ids.length) L2.push('    Youngest key id is ' + Math.max(...ids.map(Number))); else L2.push('    No key configured, using default key id 0'); }
    if (x.auth === 'plain') L2.push('  Simple password authentication enabled');
    out.push(...L2);
  }
  return out.join('\n');
}
function age(l) { return Math.floor((now() - l.meta.t) / 1000) % 1800; }
function dbRowHdr(cols) { return cols; }
function showDb(S, a) {
  const L = S.L, r = R(S); if (!r.ospf) return NO_OSPF;
  const C = L.c, rid = r.ospf.arid; const ars = [...(C.areas[r.name] || [])].sort((x, y) => +x - +y);
  const t = (a[0] || '').toLowerCase(); const self = t.startsWith('self'); const filt = a[1] ? ip2n(a[1]) : null;
  const which = !t || self ? null : 'router'.startsWith(t) ? 1 : 'network'.startsWith(t) ? 2 : t === 'summary' || 'summary'.startsWith(t) && t.length > 1 && !t.startsWith('asbr') ? 3 : 'asbr-summary'.startsWith(t) ? 4 : 'external'.startsWith(t) ? 5 : 'nssa-external'.startsWith(t) ? 7 : 'database-summary'.startsWith(t) ? 'ds' : -1;
  if (which === -1) return INV;
  const out = [hdr(r)];
  const ckm = l => hex(hash(l.meta.k + l.meta.h + l.meta.seq) & 0xFFFF, 6);
  const seq = l => hex(l.meta.seq, 8);
  const keep = l => (!self || l.adv === rid) && (filt == null || l.id === filt);
  const nrm = ars.some(a => a === '0' || (r.ospf.areas[a]?.type || 'normal') === 'normal');
  if (which === null) {
    for (const a of ars) {
      const D = C.A[a]; if (!D) continue;
      const r1 = Object.values(D.r1).filter(keep).sort((p, q) => p.id - q.id);
      out.push(`                Router Link States (Area ${a})`, '', 'Link ID         ADV Router      Age         Seq#       Checksum Link count');
      r1.forEach(l => out.push(pad(n2ip(l.id), 16) + pad(n2ip(l.adv), 16) + pad(age(l), 12) + pad(seq(l), 11) + pad(ckm(l), 9) + l.links.length)); out.push('');
      const r2 = Object.values(D.r2).filter(keep); if (r2.length) { out.push(`                Net Link States (Area ${a})`, '', 'Link ID         ADV Router      Age         Seq#       Checksum'); r2.forEach(l => out.push(pad(n2ip(l.id), 16) + pad(n2ip(l.adv), 16) + pad(age(l), 12) + pad(seq(l), 11) + ckm(l))); out.push(''); }
      const r3 = D.r3.filter(keep).sort((p, q) => p.id - q.id || p.adv - q.adv); if (r3.length) { out.push(`                Summary Net Link States (Area ${a})`, '', 'Link ID         ADV Router      Age         Seq#       Checksum'); r3.forEach(l => out.push(pad(n2ip(l.id), 16) + pad(n2ip(l.adv), 16) + pad(age(l), 12) + pad(seq(l), 11) + ckm(l))); out.push(''); }
      const r4 = D.r4.filter(keep); if (r4.length) { out.push(`                Summary ASB Link States (Area ${a})`, '', 'Link ID         ADV Router      Age         Seq#       Checksum'); r4.forEach(l => out.push(pad(n2ip(l.id), 16) + pad(n2ip(l.adv), 16) + pad(age(l), 12) + pad(seq(l), 11) + ckm(l))); out.push(''); }
      const r7 = D.r7.filter(keep); if (r7.length) { out.push(`                Type-7 AS External Link States (Area ${a})`, '', 'Link ID         ADV Router      Age         Seq#       Checksum Tag'); r7.forEach(l => out.push(pad(n2ip(l.id), 16) + pad(n2ip(l.adv), 16) + pad(age(l), 12) + pad(seq(l), 11) + pad(ckm(l), 9) + '0')); out.push(''); }
    }
    const t5 = nrm ? C.t5.filter(keep) : [];
    if (t5.length) { out.push('                Type-5 AS External Link States', '', 'Link ID         ADV Router      Age         Seq#       Checksum Tag'); t5.forEach(l => out.push(pad(n2ip(l.id), 16) + pad(n2ip(l.adv), 16) + pad(age(l), 12) + pad(seq(l), 11) + pad(ckm(l), 9) + '0')); }
    return out.join('\n');
  }
  if (which === 'ds') { for (const a of ars) { const D = C.A[a]; out.push(`  Area ${a} database summary`, '    LSA Type      Count', `    Router        ${Object.keys(D.r1).length}`, `    Network       ${Object.keys(D.r2).length}`, `    Summary Net   ${D.r3.length}`, `    Summary ASBR  ${D.r4.length}`, `    Type-7 Ext    ${D.r7.length}`, ''); } out.push(`  Process ${r.ospf.pid} database summary`, `    Type-5 Ext    ${nrm ? C.t5.length : 0}`); return out.join('\n'); }
  const head = (l, typeName, opt) => [`  LS age: ${age(l)}`, `  Options: (No TOS-capability, ${opt || 'DC'})`, `  LS Type: ${typeName}`, `  Link State ID: ${n2ip(l.id)}${l.t === 3 || l.t === 5 || l.t === 7 ? ' (summary Network Number)'.replace(' (summary Network Number)', l.t === 3 ? ' (summary Network Number)' : ' (External Network Number )') : l.t === 2 ? ' (address of Designated Router)' : l.t === 4 ? ' (AS Boundary Router address)' : ''}`, `  Advertising Router: ${n2ip(l.adv)}`, `  LS Seq Number: ${l.meta.seq.toString(16).toUpperCase()}`, `  Checksum: ${ckm(l)}`];
  if (which === 5) {
    if (!nrm) return out.join('\n');
    out.push('                Type-5 AS External Link States', '');
    for (const l of C.t5.filter(keep)) out.push(...head(l, 'AS External Link'), '  Length: 36', `  Network Mask: /${bits(l.mask)}`, '        Metric Type: ' + (l.mt === 1 ? '1 (Comparable directly to link state metric)' : '2 (Larger than any link state path)'), '        MTID: 0 ', `        Metric: ${l.metric} `, `        Forward Address: ${n2ip(l.fa)}`, '        External Route Tag: 0', '');
    return out.join('\n');
  }
  for (const a of ars) {
    const D = C.A[a]; if (!D) continue;
    if (which === 1) {
      out.push(`                Router Link States (Area ${a})`, '');
      for (const l of Object.values(D.r1).filter(keep).sort((p, q) => p.id - q.id)) {
        out.push(...head(l, 'Router Links'), `  Length: ${24 + 12 * l.links.length}`);
        if (l.B) out.push('  Area Border Router'); if (l.E) out.push('  AS Boundary Router'); if (l.V) out.push('  Virtual Link Endpoint');
        out.push(`  Number of Links: ${l.links.length}`, '');
        for (const k of l.links) {
          if (k.t === 3) out.push('    Link connected to: a Stub Network', `     (Link ID) Network/subnet number: ${n2ip(k.id)}`, `     (Link Data) Network Mask: ${n2ip(k.mask)}`);
          if (k.t === 2) out.push('    Link connected to: a Transit Network', `     (Link ID) Designated Router address: ${n2ip(k.id)}`, `     (Link Data) Router Interface address: ${n2ip(k.data)}`);
          if (k.t === 1) out.push('    Link connected to: another Router (point-to-point)', `     (Link ID) Neighboring Router ID: ${n2ip(k.id)}`, `     (Link Data) Router Interface address: ${n2ip(k.data)}`);
          if (k.t === 4) out.push('    Link connected to: a Virtual Link', `     (Link ID) Neighboring Router ID: ${n2ip(k.id)}`, `     (Link Data) Router Interface address: ${n2ip(k.data)}`);
          out.push('      Number of MTID metrics: 0', `       TOS 0 Metrics: ${k.cost}`, '');
        }
      }
    }
    if (which === 2) { out.push(`                Net Link States (Area ${a})`, ''); for (const l of Object.values(D.r2).filter(keep)) out.push(...head(l, 'Network Links'), `  Length: ${24 + 4 * l.att.length}`, `  Network Mask: /${bits(l.mask)}`, ...l.att.map(z => `        Attached Router: ${n2ip(z)}`), ''); }
    if (which === 3) { out.push(`                Summary Net Link States (Area ${a})`, ''); for (const l of D.r3.filter(keep)) out.push(...head(l, 'Summary Links(Network)'), '  Length: 28', `  Network Mask: /${bits(l.mask)}`, `        MTID: 0         Metric: ${l.metric} `, ''); }
    if (which === 4) { out.push(`                Summary ASB Link States (Area ${a})`, ''); for (const l of D.r4.filter(keep)) out.push(...head(l, 'Summary Links(AS Boundary Router)'), '  Length: 28', '  Network Mask: /0', `        MTID: 0         Metric: ${l.metric} `, ''); }
    if (which === 7) { out.push(`                Type-7 AS External Link States (Area ${a})`, ''); for (const l of D.r7.filter(keep)) out.push(...head(l, 'AS External Link', l.P ? 'Type 7/5 translation, DC' : 'No Type 7/5 translation, DC'), '  Length: 36', `  Network Mask: /${bits(l.mask)}`, '        Metric Type: ' + (l.mt === 1 ? '1 (Comparable directly to link state metric)' : '2 (Larger than any link state path)'), '        MTID: 0 ', `        Metric: ${l.metric} `, `        Forward Address: ${n2ip(l.fa)}`, '        External Route Tag: 0', ''); }
  }
  return out.join('\n');
}
function showBR(S) {
  const L = S.L, r = R(S); if (!r.ospf) return NO_OSPF; const C = L.c, rn = r.name;
  const out = [hdr(r), '                Base Topology (MTID 0)', '', 'Internal Router Routing Table', 'Codes: i - Intra-area route, I - Inter-area route', ''];
  const sp = C.sp[rn] || {};
  for (const [a, s] of Object.entries(sp)) for (const [v, d] of Object.entries(s.dist)) {
    if (v[0] !== 'R' || d === 0) continue; const rid = +v.slice(1); const z = Object.values(L.R).find(q => q.ospf && q.ospf.arid === rid); if (!z) continue;
    const abr = C.abr.has(z.name), asbr = C.asbr.has(z.name); if (!abr && !asbr) continue;
    for (const h of s.nh[v]) out.push(`i ${n2ip(rid)} [${d}] via ${h.gw != null ? n2ip(h.gw) : '0.0.0.0'}, ${longIf(h.ifn)}, ${[abr && 'ABR', asbr && 'ASBR'].filter(Boolean).join('/')}, Area ${a}, SPF ${L.st.spf[rn + '|' + a]?.n ?? 1}`);
  }
  for (const a of Object.keys(sp)) for (const l of (C.A[a]?.r4 || [])) { if (l.adv === r.ospf.arid) continue; const d = sp[a].dist['R' + l.adv]; if (d === undefined || sp[a].dist['R' + l.id] !== undefined) continue; for (const h of sp[a].nh['R' + l.adv]) out.push(`I ${n2ip(l.id)} [${d + l.metric}] via ${h.gw != null ? n2ip(h.gw) : '0.0.0.0'}, ${longIf(h.ifn)}, ASBR, Area ${a}, SPF ${L.st.spf[rn + '|' + a]?.n ?? 1}`); }
  return out.join('\n');
}
function showVL(S) {
  const L = S.L, r = R(S); if (!r.ospf) return NO_OSPF;
  const out = [];
  for (const v of L.c.vl.filter(v => v.rn === r.name)) {
    out.push(`Virtual Link OSPF_VL0 to router ${n2ip(v.peer)} is ${v.up ? 'up' : 'down'}`, '  Run as demand circuit', '  DoNotAge LSA allowed.');
    if (v.up) out.push(`  Transit area ${v.T}, via interface ${longIf(v.nh[0]?.ifn || '')}`, '  Topology-MTID    Cost    Disabled     Shutdown      Topology Name', `        0           ${pad(v.cost, 8)}  no          no            Base`, '  Transmit Delay is 1 sec, State POINT_TO_POINT,', '  Timer intervals configured, Hello 10, Dead 40, Wait 40, Retransmit 5', '    Hello due in 00:00:0' + (Math.floor(now() / 1000) % 10), '    Adjacency State FULL (Hello suppressed)');
    else out.push(`  Transit area ${v.T}`, '  Transmit Delay is 1 sec, State DOWN,');
  }
  return out.length ? out.join('\n') : '';
}
function showProto(S) {
  const L = S.L, r = R(S), o = r.ospf; if (!o) return '*** IP Routing is NSF aware ***\n';
  const C = L.c, ars = [...(C.areas[r.name] || [])];
  const out = ['*** IP Routing is NSF aware ***', '', `Routing Protocol is "ospf ${o.pid}"`, '  Outgoing update filter list for all interfaces is not set', `  Incoming update filter list for all interfaces is ${o.dlIn ? '(prefix-list) ' + o.dlIn : 'not set'}`, `  Router ID ${n2ip(o.arid ?? 0)}`];
  if (C.abr.has(r.name)) out.push('  It is an area border router'); if (C.asbr.has(r.name)) out.push('  It is an autonomous system boundary router');
  out.push(`  Number of areas in this router is ${ars.length}. ${ars.filter(a => (o.areas[a]?.type || 'normal') === 'normal').length} normal ${ars.filter(a => o.areas[a]?.type === 'stub').length} stub ${ars.filter(a => o.areas[a]?.type === 'nssa').length} nssa`, `  Maximum path: ${o.maxPaths}`, '  Routing for Networks:');
  for (const n of o.nets) out.push(`    ${n2ip(n.ip)} ${n2ip(n.wc)} area ${n.area}`);
  const ic = Object.values(r.ifs).filter(i => i.o.area != null && i.o.pid === o.pid);
  if (ic.length) { out.push('  Routing on Interfaces Configured Explicitly (Area ' + ic[0].o.area + '):'); ic.forEach(i => out.push('    ' + longIf(i.name))); }
  const pas = (C.byR[r.name] || []).filter(x => x.passive); if (pas.length) { out.push('  Passive Interface(s):'); pas.forEach(x => out.push('    ' + longIf(x.n))); }
  out.push('  Routing Information Sources:', '    Gateway         Distance      Last Update');
  const src = new Set(); for (const a of ars) for (const l of Object.values(C.A[a]?.r1 || {})) if (l.adv !== o.arid && C.sp[r.name]?.[a]?.dist['R' + l.adv] !== undefined) src.add(l.adv);
  [...src].sort((p, q) => p - q).forEach(s => out.push('    ' + pad(n2ip(s), 16) + lpad(110, 8) + '      00:0' + (s % 9) + ':' + String(s % 60).padStart(2, '0')));
  out.push('  Distance: (default is 110)');
  return out.join('\n');
}
function showPL(S) { const out = []; for (const [n, l] of Object.entries(R(S).pl)) { out.push(`ip prefix-list ${n}: ${l.length} entries`); for (const e of l.slice().sort((a, b) => a.seq - b.seq)) out.push(`   seq ${e.seq} ${e.act} ${n2ip(e.p)}/${e.len}${e.ge != null ? ' ge ' + e.ge : ''}${e.le != null ? ' le ' + e.le : ''}`); } return out.join('\n'); }
function showLog(S) { const r = R(S); return ['Syslog logging: enabled (0 messages dropped, 0 flushes, 0 overruns)', '    Console logging: level debugging', '    Buffer logging:  level debugging, ' + r.log.length + ' messages logged', '', 'Log Buffer (8192 bytes):', ...r.log].join('\n'); }
function doPing(S, a) {
  const L = S.L; const dst = ip2n(a[0] || ''); if (dst == null) return '% Unrecognized host or address, or protocol not running.';
  let src = null; const si = a.findIndex(x => /^so/i.test(x));
  if (si >= 0) { const v = a.slice(si + 1); src = ip2n(v[0] || ''); if (src == null) { const p = parseIfArgs(v); if (p && R(S).ifs[p.ifn]) src = R(S).ifs[p.ifn].ip; } if (src == null) return '% Invalid source address'; }
  const res = ping(L, S.rn, dst, src);
  const ch = res === '!' ? '!!!!!' : res === 'U' ? 'U.U.U' : '.....';
  const ok = res === '!';
  return `Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ${n2ip(dst)}, timeout is 2 seconds:${src != null ? '\nPacket sent with a source address of ' + n2ip(src) : ''}\n${ch}\nSuccess rate is ${ok ? 100 : 0} percent (${ok ? 5 : 0}/5)${ok ? ', round-trip min/avg/max = 1/2/4 ms' : ''}`;
}
function doTrace(S, a) {
  const L = S.L; const dst = ip2n(a[0] || ''); if (dst == null) return '% Unrecognized host or address';
  const w = walk(L, S.rn, dst); const out = ['Type escape sequence to abort.', `Tracing the route to ${n2ip(dst)}`, 'VRF info: (vrf in name/id, vrf out name/id)'];
  w.hops.forEach((h, i) => out.push(`  ${i + 1} ${n2ip(h.ip)} ${1 + i} msec ${2 + i} msec ${1 + i} msec`));
  if (!w.ok) { const n = w.hops.length + 1; out.push(`  ${n} ${w.why === 'U' ? '  !H  *  !H' : ' *  *  *'}`); }
  return out.join('\n');
}

// ---------------------------------------------------------------- API (lab checks)
const api = {
  rid: (L, rn) => { const o = L.R[rn].ospf; return o && o.arid != null ? n2ip(o.arid) : null; },
  nbr: (L, a, b) => { const xs = L.c.byR[a] || []; let best = null; const rank = { FULL: 4, EXCHANGE: 3, EXSTART: 2, '2WAY': 1 }; for (const x of xs) for (const n of x.nb) if (n.x.rn === b && (!best || rank[n.st] > rank[best])) best = n.st; const vl = L.c.vl.find(v => v.rn === a && v.up && L.R[b].ospf && v.peer === L.R[b].ospf.arid); if (vl && !best) best = 'FULL'; return best; },
  role: (L, rn, ifn) => { const x = L.c.oif[rn + '|' + ifn]; return x ? ifState(x) : null; },
  oif: (L, rn, ifn) => L.c.oif[rn + '|' + ifn] || null,
  route: (L, rn, pfx) => { const [p, l] = pfx.split('/'); const m = len2mask(+l), ip = netOf(ip2n(p), m); return (L.c.rib[rn] || []).find(e => e.p === ip && e.m === m) || null; },
  routes: (L, rn) => L.c.rib[rn] || [],
  ping: (L, rn, dst, src) => ping(L, rn, ip2n(dst), src ? ip2n(src) : null) === '!',
  abr: (L, rn) => L.c.abr.has(rn),
  asbr: (L, rn) => L.c.asbr.has(rn),
  area: (L, a) => L.c.A[parseArea(a)] || null,
  t5: L => L.c.t5,
  vl: (L, rn) => L.c.vl.filter(v => v.rn === rn),
  R: (L, rn) => L.R[rn],
  pk, n2ip, ip2n, longIf,
};
// topology state for drawing
function linkState(L, seg) {
  const xs = seg.ends.map(k => L.c.oif[k]).filter(Boolean);
  const ups = seg.ends.map(k => { const [rn, ifn] = k.split('|'); const r = L.R[rn]; return ifUp(L, r, r.ifs[ifn]); });
  if (ups.some(u => !u)) return 'down';
  if (xs.length < 2) return 'none';
  let best = 'idle';
  const rank = { idle: 0, '2WAY': 1, EXSTART: 2, EXCHANGE: 2, FULL: 3 };
  if (seg.kind === 'p2p') { const n = xs[0].nb.find(z => z.x === xs[1]); return n ? (n.st === 'FULL' ? 'full' : n.st === '2WAY' ? 'two' : 'stuck') : 'idle'; }
  return best;
}
function endState(L, key) {
  const x = L.c.oif[key]; if (!x) { const [rn, ifn] = key.split('|'); const r = L.R[rn]; return ifUp(L, r, r.ifs[ifn]) ? 'none' : 'down'; }
  if (x.passive) return 'passive';
  if (!x.nb.length) return 'idle';
  if (x.nb.some(n => n.st === 'FULL')) return x.nb.some(n => n.st === 'EXSTART' || n.st === 'EXCHANGE') ? 'stuck' : 'full';
  if (x.nb.some(n => n.st === 'EXSTART' || n.st === 'EXCHANGE')) return 'stuck';
  return 'two';
}

G.OSPF = { createLab, session, exec, help, complete, prompt, compute, api, linkState, endState, ifState, longIf, n2ip, ip2n, pk };
if (typeof module !== 'undefined') module.exports = G.OSPF;
})(typeof window !== 'undefined' ? window : globalThis);

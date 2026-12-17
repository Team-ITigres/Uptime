/* Simulateur BGP-4 (style Cisco IOS) : sessions eBGP/iBGP, attributs, meilleur chemin, route-maps, prefix-lists, as-path */
(function (G) {
'use strict';
const ip2n = s => { if (typeof s !== 'string') return null; const p = s.split('.'); if (p.length !== 4) return null; let n = 0; for (const x of p) { if (!/^\d{1,3}$/.test(x) || +x > 255) return null; n = n * 256 + +x; } return n; };
const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const bits = m => { let c = 0; m >>>= 0; while (m) { c += m & 1; m >>>= 1; } return c; };
const validMask = m => { const inv = (~m) >>> 0; return ((inv + 1) & inv) === 0; };
const len2mask = l => l <= 0 ? 0 : (0xFFFFFFFF << (32 - l)) >>> 0;
const netOf = (a, m) => (a & m) >>> 0;
const pk = (p, m) => n2ip(p) + '/' + bits(m);
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const hms = s => { s = Math.max(0, s | 0); return [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(x => String(x).padStart(2, '0')).join(':'); };
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const stamp = () => { const d = new Date(); return `*${MON[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}:${String(d.getSeconds()).padStart(2,'0')}.${String(d.getMilliseconds()).padStart(3,'0')}: `; };
const IFT = [['gigabitethernet','Gi','GigabitEthernet'],['loopback','Lo','Loopback'],['null','Nu','Null']];
function normIf(t) { const m = /^([a-z-]+)\s*(\d+(?:\/\d+)*)$/i.exec(String(t).trim()); if (!m) return null; const k = m[1].toLowerCase(); const h = IFT.filter(x => x[0].startsWith(k) || x[1].toLowerCase() === k); return h.length === 1 ? h[0][1] + m[2] : null; }
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const clone = o => JSON.parse(JSON.stringify(o));

// ---------------------------------------------------------------- lab
function mkIf(name) { return { name, ip: null, mask: null, shut: false, desc: '' }; }
function mkR(name) { return { name, host: name, ifs: {}, routes: [], pl: {}, rm: {}, aspl: {}, bgp: null, log: [], out: [], applied: null }; }
function createLab(spec) {
  const L = { spec, R: {}, st: { up: {}, t: {}, errs: {}, ver: 1 }, quiet: true, mute: false, c: null };
  for (const [rn, rs] of Object.entries(spec.routers)) { const r = mkR(rn); for (const [ifn, v] of Object.entries(rs.ifs || {})) { const i = mkIf(ifn); if (v.ip) { const [a, l] = v.ip.split('/'); i.ip = ip2n(a); i.mask = len2mask(+l); } r.ifs[ifn] = i; } L.R[rn] = r; }
  for (const [rn, rs] of Object.entries(spec.routers)) if (rs.cfg) { const S = session(L, rn); S.mode = 'conf'; for (const line of rs.cfg.split('\n')) { const t = line.trim(); if (t && t !== '!') exec(S, t); } }
  for (const r of Object.values(L.R)) r.applied = snap(r);
  L.quiet = false; compute(L); for (const r of Object.values(L.R)) r.out.length = 0;
  return L;
}
function session(L, rn) { return { L, rn, mode: 'exec', ctx: {}, pending: null }; }
const snap = r => clone({ pl: r.pl, rm: r.rm, aspl: r.aspl, nb: r.bgp ? Object.fromEntries(Object.entries(r.bgp.nb).map(([k, n]) => [k, { rmIn: n.rmIn, rmOut: n.rmOut, plIn: n.plIn, plOut: n.plOut, flIn: n.flIn, flOut: n.flOut }])) : {} });

// ---------------------------------------------------------------- RIB de base
const ifUp = i => i && !i.shut && i.ip != null;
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

// ---------------------------------------------------------------- sessions
function sessCheck(L, A, ipX) {
  const a = L.R[A], n = a.bgp.nb[ipX]; const X = ip2n(ipX);
  if (n.ras == null) return { st: 'Idle', why: 'remote-as non configuré' };
  if (n.shut) return { st: 'Idle (Admin)', why: 'neighbor shutdown' };
  const ribA = baseRib(a); const ebgp = n.ras !== a.bgp.asn;
  let src = null;
  if (n.us) { const i = a.ifs[n.us]; if (!ifUp(i)) return { st: 'Idle', why: 'update-source down' }; src = i.ip; }
  const rt = lpm(ribA, X); if (!rt || rt.null0) return { st: 'Idle', why: `pas de route vers ${ipX}` };
  if (src == null) src = a.ifs[rt.ifn].ip;
  if (ebgp && rt.code !== 'C' && !n.mh) return { st: 'Idle', why: `${ipX} n'est pas directement connecté et ebgp-multihop n'est pas configuré`, log: `BGP: ${ipX} active Interface not directly connected and ebgp-multihop not configured` };
  const b = owner(L, X); if (!b || !b.bgp) return { st: 'Active', why: `le pair ${ipX} ne répond pas sur TCP 179` };
  const nb = b.bgp.nb[n2ip(src)];
  if (!nb) return { st: 'Active', why: `${b.name} n'a pas de « neighbor ${n2ip(src)} » (connexion TCP refusée)` };
  const rtB = lpm(baseRib(b), src); if (!rtB || rtB.null0) return { st: 'Active', why: `${b.name} n'a pas de route retour vers ${n2ip(src)}` };
  if (ebgp && rtB.code !== 'C' && !nb.mh) return { st: 'Active', why: `côté ${b.name} : session eBGP non directement connectée sans ebgp-multihop` };
  if (nb.shut) return { st: 'Active', why: `${b.name} a ce voisin en shutdown` };
  { const srcB = nb.us ? (ifUp(b.ifs[nb.us]) ? b.ifs[nb.us].ip : null) : b.ifs[rtB.ifn].ip; if (srcB !== X) return { st: 'Active', why: `${b.name} contacte ${n2ip(src)} depuis ${srcB != null ? n2ip(srcB) : '?'} au lieu de ${ipX} : les adresses ne correspondent pas (update-source ?)` }; }
  if ((n.pwd || '') !== (nb.pwd || '')) return { st: 'Active', why: 'mot de passe MD5 différent', log: `%TCP-6-BADAUTH: ${n.pwd && nb.pwd ? 'Invalid' : 'No'} MD5 digest from ${ipX}(179) to ${n2ip(src)}(${11000 + (src & 0x3FFF)}) tableid - 0` };
  if (n.ras !== b.bgp.asn) return { st: 'Idle', why: `le pair est en AS ${b.bgp.asn}, pas ${n.ras}`, log: `%BGP-3-NOTIFICATION: sent to neighbor ${ipX} passive 2/2 (peer in wrong AS) 2 bytes ${(b.bgp.asn & 0xFFFF).toString(16).toUpperCase().padStart(4, '0')}` };
  if (nb.ras !== a.bgp.asn) return { st: 'Idle', why: `${b.name} attend l'AS ${nb.ras}`, log: `%BGP-3-NOTIFICATION: received from neighbor ${ipX} active 2/2 (peer in wrong AS) 2 bytes ${(a.bgp.asn & 0xFFFF).toString(16).toUpperCase().padStart(4, '0')}` };
  if (rid(a) === rid(b)) return { st: 'Idle', why: 'router-id identiques', log: `%BGP-3-NOTIFICATION: sent to neighbor ${ipX} active 2/3 (BGP identifier wrong) 4 bytes ${(rid(b) >>> 0).toString(16).toUpperCase().padStart(8, '0')}` };
  return { st: 'Established', B: b.name, src, ebgp, srcB: X };
}

// ---------------------------------------------------------------- politiques
function plMatch(list, p, m) {
  if (!list) return true; const len = bits(m);
  for (const e of list.slice().sort((a, b) => a.seq - b.seq)) { if (len < e.len || netOf(p, len2mask(e.len)) !== e.p) continue; let lo = e.len, hi = e.len; if (e.ge != null || e.le != null) { lo = e.ge ?? e.len; hi = e.le ?? 32; } if (len >= lo && len <= hi) return e.act === 'permit'; }
  return false;
}
function reOf(s) { return new RegExp(s.replace(/_/g, '(?:^|$|[ ,{}()])')); }
function asplMatch(list, as) { if (!list) return false; const str = as.join(' '); for (const e of list) { try { if (reOf(e.re).test(str)) return e.act === 'permit'; } catch (x) { } } return false; }
function applyRM(ap, name, path, ownAs) {
  const rm = ap.rm[name]; if (!rm) return null;
  for (const [seq, e] of Object.entries(rm).sort((a, b) => +a[0] - +b[0])) {
    let ok = true;
    if (e.mpl) ok = ok && plMatch(ap.pl[e.mpl], path.p, path.m) && !!ap.pl[e.mpl];
    if (e.mas) ok = ok && asplMatch(ap.aspl[e.mas], path.as);
    if (!ok) continue;
    if (e.act === 'deny') return null;
    const q = { ...path, as: path.as.slice() };
    if (e.set.lp != null) { q.lp = e.set.lp; q.lpSet = true; } if (e.set.med != null) q.med = e.set.med; if (e.set.weight != null) q.w = e.set.weight;
    if (e.set.prep) q.prep = (q.prep || []).concat(e.set.prep);
    return q;
  }
  return null;
}
function polIn(r, ipX, path) { const ap = r.applied || snap(r), n = ap.nb[ipX] || {}; if (n.plIn && ap.pl[n.plIn] && !plMatch(ap.pl[n.plIn], path.p, path.m)) return null; if (n.flIn && !asplMatch(ap.aspl[n.flIn], path.as)) return null; if (n.rmIn) return applyRM(ap, n.rmIn, path); return path; }
function polOut(r, ipX, path) { const ap = r.applied || snap(r), n = ap.nb[ipX] || {}; if (n.plOut && ap.pl[n.plOut] && !plMatch(ap.pl[n.plOut], path.p, path.m)) return null; if (n.flOut && !asplMatch(ap.aspl[n.flOut], path.as)) return null; if (n.rmOut) return applyRM(ap, n.rmOut, path); return path; }

// ---------------------------------------------------------------- meilleur chemin
const ORI = { i: 0, e: 1, '?': 2 };
function better(a, b) { // a meilleur que b ?
  if (a.w !== b.w) return [a.w > b.w, 'weight'];
  if (a.lp !== b.lp) return [a.lp > b.lp, 'local-preference'];
  if (!!a.local !== !!b.local) return [!!a.local, 'origine locale'];
  if (a.as.length !== b.as.length) return [a.as.length < b.as.length, 'longueur d\'AS_PATH'];
  if (ORI[a.o] !== ORI[b.o]) return [ORI[a.o] < ORI[b.o], 'origin'];
  if ((a.as[0] || 0) === (b.as[0] || 0) && (a.med || 0) !== (b.med || 0)) return [(a.med || 0) < (b.med || 0), 'MED'];
  if (!!a.ebgp !== !!b.ebgp) return [!!a.ebgp, 'eBGP préféré à iBGP'];
  if (a.prid !== b.prid) return [a.prid < b.prid, 'plus petit router-id'];
  return [a.pip < b.pip, 'plus petite adresse de voisin'];
}
function compute(L) {
  const Rs = Object.values(L.R).filter(r => r.bgp);
  const C = { sess: {}, best: {}, tbl: {}, rib: {}, errs: [], adv: {} };
  L.c = C;
  for (const r of Rs) { C.sess[r.name] = {}; for (const ip of Object.keys(r.bgp.nb)) C.sess[r.name][ip] = sessCheck(L, r.name, ip); }
  // snapshot à l'établissement
  for (const r of Rs) for (const [ip, s] of Object.entries(C.sess[r.name])) { const k = r.name + '|' + ip; if (s.st === 'Established' && !L.st.up[k]) r.applied = snap(r); }
  const rib0 = {}; for (const r of Object.values(L.R)) rib0[r.name] = baseRib(r);
  let best = {}; // rn -> key -> path
  for (const r of Rs) best[r.name] = {};
  let tbl = {};
  for (let it = 0; it < 25; it++) {
    const cand = {}; for (const r of Rs) cand[r.name] = {};
    const add = (rn, path) => { const k = pk(path.p, path.m); (cand[rn][k] ||= []).push(path); };
    // origine locale
    for (const r of Rs) {
      const b = r.bgp, rb = rib0[r.name];
      for (const n of b.nets) if (rb.some(e => e.p === n.p && e.m === n.m)) add(r.name, { p: n.p, m: n.m, nh: 0, as: [], o: 'i', lp: b.deflp, med: 0, w: 32768, local: true, from: 'local' });
      for (const [k, d] of Object.entries(b.redist)) for (const e of rb) if ((k === 'connected' && e.code === 'C') || (k === 'static' && e.code === 'S')) add(r.name, { p: e.p, m: e.m, nh: 0, as: [], o: '?', lp: b.deflp, med: 0, w: 32768, local: true, from: 'local' });
      for (const g of b.aggs) { const comps = Object.values(best[r.name]).filter(x => bits(x.m) > bits(g.m) && netOf(x.p, g.m) === g.p); if (comps.length) add(r.name, { p: g.p, m: g.m, nh: 0, as: [], o: 'i', lp: b.deflp, med: 0, w: 32768, local: true, agg: true, from: 'local' }); }
    }
    // échanges
    C.adv = {};
    for (const a of Rs) for (const [ipX, s] of Object.entries(C.sess[a.name])) {
      if (s.st !== 'Established') continue;
      const b = L.R[s.B], nA = a.bgp.nb[ipX], nB = b.bgp.nb[n2ip(s.src)];
      const advList = C.adv[a.name + '|' + ipX] = [];
      const send = (path) => {
        if (path.from === ipX) return;
        if (!s.ebgp && path.from !== 'local' && !path.ebgp) { // appris en iBGP
          if (!a.bgp.nb[path.from]?.rrc && !nA.rrc) return; // RR : client → tous ; non-client → clients
        }
        if (path.supp) return;
        let q = polOut(a, ipX, { ...path }); if (!q) return;
        const asOut = s.ebgp ? [a.bgp.asn, ...(q.prep || []), ...q.as] : [...(q.prep || []), ...q.as];
        const nh = s.ebgp || path.local || nA.nhs ? s.src : path.nh;
        const rx = { p: q.p, m: q.m, nh, as: asOut, o: q.o, lp: s.ebgp ? b.bgp.deflp : q.lp, lpSet: !s.ebgp && q.lpSet, med: s.ebgp ? (q.med !== path.med || path.local ? q.med : null) : q.med, w: 0, ebgp: s.ebgp, from: n2ip(s.src), prid: rid(a), pip: s.src };
        advList.push({ ...path, valid: true });
        if (s.ebgp && rx.as.includes(b.bgp.asn)) return;
        const r2 = polIn(b, n2ip(s.src), rx); if (!r2) return;
        add(b.name, r2);
      };
      for (const path of Object.values(best[a.name])) send(path);
      if (nA.defOrig) send({ p: 0, m: 0, nh: 0, as: [], o: 'i', lp: 100, med: 0, w: 32768, local: true, from: 'local' });
    }
    // sélection
    const nb2 = {}; const t2 = {};
    for (const r of Rs) {
      nb2[r.name] = {}; t2[r.name] = {};
      const sumSupp = r.bgp.aggs.filter(g => g.so);
      for (const [k, list] of Object.entries(cand[r.name])) {
        const valid = list.map(p => ({ ...p, valid: p.local || (() => { const e = lpm(rib0[r.name], p.nh); return !!e && !e.null0; })() }));
        let bp = null, why = null;
        for (const p of valid) if (p.valid) { if (!bp) bp = p; else { const [ok, w] = better(p, bp); if (ok) { bp = p; why = w; } else why = why || w; } }
        if (bp) { const supp = sumSupp.some(g => bits(bp.m) > bits(g.m) && netOf(bp.p, g.m) === g.p); nb2[r.name][k] = { ...bp, supp }; }
        t2[r.name][k] = { list: valid, best: bp };
      }
    }
    const same = JSON.stringify(nb2) === JSON.stringify(best);
    best = nb2; tbl = t2;
    if (same) break;
  }
  C.best = best; C.tbl = tbl;
  // RIB finale
  for (const r of Object.values(L.R)) {
    const rb = rib0[r.name].slice();
    if (r.bgp) for (const p of Object.values(best[r.name] || {})) {
      if (p.local) continue;
      const ad = p.ebgp ? 20 : 200;
      const ex = rb.find(e => e.p === p.p && e.m === p.m); if (ex && ex.ad <= ad) continue; if (ex) rb.splice(rb.indexOf(ex), 1);
      rb.push({ p: p.p, m: p.m, nh: p.nh, code: 'B', ad, ifn: null, path: p });
    }
    C.rib[r.name] = rb.sort((a, b) => a.p - b.p || a.m - b.m);
  }
  // logs
  const cur = {};
  for (const r of Rs) for (const [ip, s] of Object.entries(C.sess[r.name])) { const k = r.name + '|' + ip; if (s.st === 'Established') cur[k] = 1; else if (s.log || s.plog) C.errs.push({ rn: r.name, msg: s.log }), s.plog && C.errs.push({ rn: s.plog.r, msg: s.plog.m }); }
  if (!L.quiet) {
    for (const k of Object.keys(cur)) if (!L.st.up[k]) { const [rn, ip] = k.split('|'); L.st.t[k] = Date.now(); emit(L, rn, `%BGP-5-ADJCHANGE: neighbor ${ip} Up `); }
    for (const k of Object.keys(L.st.up)) if (!cur[k]) { const [rn, ip] = k.split('|'); if (L.R[rn]) emit(L, rn, `%BGP-5-ADJCHANGE: neighbor ${ip} Down ${L.R[rn].bgp && L.R[rn].bgp.nb[ip] ? 'Peer closed the session' : 'Neighbor deleted'}`); }
    const ne = {}; for (const e of C.errs) { if (!e.msg) continue; const k = e.rn + '|' + e.msg; ne[k] = 1; if (!L.st.errs[k]) emit(L, e.rn, e.msg); } L.st.errs = ne;
    L.st.ver++;
  } else { for (const k of Object.keys(cur)) L.st.t[k] = Date.now(); }
  L.st.up = cur;
}
function emit(L, rn, line) { const r = L.R[rn]; if (L.quiet || !r) return; const s = stamp() + line; r.log.push(s); if (r.log.length > 200) r.log.shift(); if (!L.mute) r.out.push(s); }

// ---------------------------------------------------------------- acheminement
function nextGw(L, rn, dst) {
  let e = lpm(L.c.rib[rn] || [], dst); if (!e || e.null0) return null;
  if (e.code === 'C') return { gw: dst, ifn: e.ifn }; if (e.code === 'L') return { gw: dst, self: true };
  let gw = e.nh;
  for (let d = 0; d < 4; d++) { const f = lpm(L.c.rib[rn] || [], gw); if (!f || f.null0) return null; if (f.code === 'C') return { gw, ifn: f.ifn }; if (f.code === 'L') return null; gw = f.nh; }
  return null;
}
function walk(L, rn, dst) {
  const hops = []; let cur = rn;
  for (let t = 0; t < 20; t++) {
    const r = L.R[cur]; if (Object.values(r.ifs).some(i => ifUp(i) && i.ip === dst)) return { ok: true, hops };
    const g = nextGw(L, cur, dst); if (!g) { const e = lpm(L.c.rib[cur] || [], dst); return { ok: false, why: !e || e.null0 ? 'U' : '.', hops }; }
    const nx = owner(L, g.gw); if (!nx || nx.name === cur) return { ok: false, why: '.', hops };
    hops.push({ r: nx.name, ip: g.gw }); cur = nx.name;
  }
  return { ok: false, why: '.', hops };
}
function ping(L, rn, dst, src) {
  const r = L.R[rn]; if (src == null) { const g = nextGw(L, rn, dst); if (!g) return 'U'; src = g.self ? dst : r.ifs[g.ifn].ip; }
  const a = walk(L, rn, dst); if (!a.ok) return a.why; const o = owner(L, dst); if (!o) return '.'; const b = walk(L, o.name, src); return b.ok ? '!' : b.why;
}

// ---------------------------------------------------------------- CLI
const MODES = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', rtr: '(config-router)#', rm: '(config-route-map)#', af: '(config-router-af)#' };
const isCfg = m => !['exec', 'priv'].includes(m);
const R_ = S => S.L.R[S.rn];
const INV = '__INV__';
const C_ = (w, f, o = {}) => ({ w: w.split(' '), f, rest: !!o.rest, sub: o.sub || null, ph: o.ph || null, cr: !!o.cr });
const pIf = a => { if (!a.length) return null; let n = normIf(a[0]); if (n) return { ifn: n, used: 1 }; if (a.length > 1) { n = normIf(a[0] + a[1]); if (n) return { ifn: n, used: 2 }; } return null; };
const bgp = S => R_(S).bgp;
function nbCmd(S, a, n) {
  const b = bgp(S), ipS = a[0], ip = ip2n(ipS); if (ip == null) return INV;
  const k = (a[1] || '').toLowerCase(); const N = b.nb[ipS];
  const need = () => { if (!N) return '% Specify remote-as or peer-group commands first'; return null; };
  const is = w => k && w.startsWith(k);
  if (!k) return '% Incomplete command.';
  if (is('remote-as')) { if (n) { delete b.nb[ipS]; return ''; } const as = +a[2]; if (!(as >= 1 && as <= 4294967295)) return INV; (b.nb[ipS] ||= { ip, ras: null }).ras = as; return ''; }
  const e = need(); if (e) return e;
  if (is('update-source')) { if (n) { N.us = null; return ''; } const p = pIf(a.slice(2)); if (!p) return INV; N.us = p.ifn; return ''; }
  if (is('ebgp-multihop')) { N.mh = n ? null : (+a[2] || 255); return ''; }
  if (is('next-hop-self')) { N.nhs = !n; return ''; }
  if (is('password')) { N.pwd = n ? null : a.slice(2).join(' ') || null; return ''; }
  if (is('shutdown')) { N.shut = !n; return ''; }
  if (is('description')) { N.desc = n ? '' : a.slice(2).join(' '); return ''; }
  if (is('route-reflector-client')) { N.rrc = !n; return ''; }
  if (is('default-originate')) { N.defOrig = !n; return ''; }
  if (is('activate') || is('soft-reconfiguration') || is('send-community') || is('timers') || is('maximum-prefix')) return '';
  if (is('route-map') || is('prefix-list') || is('filter-list')) {
    const dir = (a[3] || '').toLowerCase(); if (!a[2] || !/^(in|out)$/.test(dir)) return INV;
    const f = (is('route-map') ? 'rm' : is('prefix-list') ? 'pl' : 'fl') + (dir === 'in' ? 'In' : 'Out');
    N[f] = n ? null : a[2]; return 'NOTE : politique enregistrée : elle ne s\'appliquera aux routes déjà échangées qu\'après « clear ip bgp * soft ».';
  }
  return INV;
}
const CMD = {};
const SHOW = [
  C_('show running-config', S => showRun(S), { rest: 1 }),
  C_('show ip interface brief', S => ['Interface              IP-Address      OK? Method Status                Protocol', ...Object.values(R_(S).ifs).map(i => pad(longIf(i.name), 23) + pad(i.ip != null ? n2ip(i.ip) : 'unassigned', 16) + 'YES manual ' + pad(i.shut ? 'administratively down' : 'up', 22) + (i.shut ? 'down' : 'up'))].join('\n')),
  C_('show ip route', (S, a) => showRoute(S, a), { rest: 1, cr: 1, ph: 'A.B.C.D', sub: [['bgp', 'Border Gateway Protocol (BGP)'], ['connected', 'Connected'], ['static', 'Static routes']] }),
  C_('show ip bgp', (S, a) => showBgp(S, a), { rest: 1, ph: 'A.B.C.D', cr: 1 }),
  C_('show ip bgp summary', S => showSum(S)),
  C_('show ip bgp neighbors', (S, a) => showNbr(S, a), { rest: 1, ph: 'A.B.C.D [advertised-routes|routes]' }),
  C_('show ip prefix-list', S => Object.entries(R_(S).pl).map(([n, l]) => `ip prefix-list ${n}: ${l.length} entries\n` + l.slice().sort((a, b) => a.seq - b.seq).map(e => `   seq ${e.seq} ${e.act} ${n2ip(e.p)}/${e.len}${e.ge != null ? ' ge ' + e.ge : ''}${e.le != null ? ' le ' + e.le : ''}`).join('\n')).join('\n')),
  C_('show route-map', S => Object.entries(R_(S).rm).map(([n, m]) => Object.entries(m).map(([s, e]) => `route-map ${n}, ${e.act}, sequence ${s}\n  Match clauses:\n${e.mpl ? '    ip address prefix-lists: ' + e.mpl + '\n' : ''}${e.mas ? '    as-path (as-path filter): ' + e.mas + '\n' : ''}  Set clauses:\n${e.set.lp != null ? '    local-preference ' + e.set.lp + '\n' : ''}${e.set.med != null ? '    metric ' + e.set.med + '\n' : ''}${e.set.weight != null ? '    weight ' + e.set.weight + '\n' : ''}${e.set.prep ? '    as-path prepend ' + e.set.prep.join(' ') + '\n' : ''}`).join('\n')).join('\n')),
  C_('show ip as-path-access-list', S => Object.entries(R_(S).aspl).map(([n, l]) => `AS path access list ${n}\n` + l.map(e => `    ${e.act} ${e.re}`).join('\n')).join('\n')),
  C_('show logging', S => ['Syslog logging: enabled', '', 'Log Buffer (8192 bytes):', ...R_(S).log].join('\n')),
];
const EXECC = [...SHOW, C_('ping', (S, a) => doPing(S, a), { rest: 1, ph: 'A.B.C.D [source <interface>]' }), C_('traceroute', (S, a) => doTrace(S, a), { rest: 1, ph: 'A.B.C.D' }), C_('terminal length', () => '', { rest: 1 }), C_('exit', S => { S.mode = 'exec'; return ''; })];
CMD.exec = [...EXECC, C_('enable', S => { S.mode = 'priv'; return ''; })];
CMD.priv = [...EXECC, C_('enable', () => ''), C_('disable', S => { S.mode = 'exec'; return ''; }), C_('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
  C_('clear ip bgp', (S, a) => { const r = R_(S); if (!r.bgp) return '% BGP not active'; r.applied = snap(r); const soft = a.some(x => /^soft/i.test(x)); if (!soft) { for (const ip of Object.keys(r.bgp.nb)) { const k = S.rn + '|' + ip; if (S.L.st.up[k]) emit(S.L, S.rn, `%BGP-5-ADJCHANGE: neighbor ${ip} Down User reset`); delete S.L.st.up[k]; } for (const o of Object.values(S.L.R)) if (o.bgp) for (const k of Object.keys(S.L.st.up)) if (k.startsWith(o.name + '|') && owner(S.L, ip2n(k.split('|')[1])) === r) { emit(S.L, o.name, `%BGP-5-ADJCHANGE: neighbor ${k.split('|')[1]} Down Peer closed the session`); delete S.L.st.up[k]; o.applied = snap(o); } } compute(S.L); return ''; }, { rest: 1, ph: '* [soft [in|out]]' }),
  C_('write memory', () => 'Building configuration...\n[OK]')];
const ENDC = [C_('end', S => { S.mode = 'priv'; return ''; })];
const toConf = S => { S.mode = 'conf'; return ''; };
function plCmd(S, a, n) {
  const r = R_(S), name = a[0]; if (!name) return INV; let i = 1, seq = null;
  if (/^seq$/i.test(a[i] || '')) { seq = +a[i + 1]; i += 2; }
  if (n && a.length === 1) { delete r.pl[name]; return ''; }
  const act = (a[i] || '').toLowerCase(); if (act !== 'permit' && act !== 'deny') return INV;
  const m = /^(\d+\.\d+\.\d+\.\d+)\/(\d+)$/.exec(a[i + 1] || ''); if (!m) return INV;
  const len = +m[2], p = netOf(ip2n(m[1]), len2mask(len)); let ge = null, le = null;
  for (let j = i + 2; j < a.length; j += 2) { if (/^ge$/i.test(a[j])) ge = +a[j + 1]; else if (/^le$/i.test(a[j])) le = +a[j + 1]; }
  const list = r.pl[name] ||= []; if (seq == null) seq = (list.length ? Math.max(...list.map(e => e.seq)) : 0) + 5;
  const k = list.findIndex(e => e.seq === seq); if (k >= 0) list.splice(k, 1); if (!n) list.push({ seq, act, p, len, ge, le });
  return '';
}
CMD.conf = [
  C_('hostname', (S, a, n) => { R_(S).host = n ? R_(S).name : a[0] || R_(S).host; return ''; }, { rest: 1 }),
  C_('interface', (S, a) => { const p = pIf(a); if (!p) return INV; const r = R_(S); if (!r.ifs[p.ifn]) { if (!p.ifn.startsWith('Lo')) return `% Interface ${longIf(p.ifn)} absente`; r.ifs[p.ifn] = mkIf(p.ifn); } S.mode = 'if'; S.ctx.ifn = p.ifn; return ''; }, { rest: 1, ph: '<interface>' }),
  C_('ip route', (S, a, n) => { const p = ip2n(a[0]), m = ip2n(a[1]); if (p == null || m == null || !validMask(m)) return INV; const r = R_(S), pp = netOf(p, m); if (n && a.length === 2) { r.routes = r.routes.filter(s => !(s.p === pp && s.m === m)); return ''; } let nh = null, ifn = null; const q = pIf(a.slice(2)); if (q) ifn = q.ifn; else { nh = ip2n(a[2]); if (nh == null) return INV; } r.routes = r.routes.filter(s => !(s.p === pp && s.m === m && s.nh === nh && s.ifn === ifn)); if (!n) r.routes.push({ p: pp, m, nh, ifn }); return ''; }, { rest: 1, ph: 'A.B.C.D A.B.C.D <next-hop|Null0>' }),
  C_('ip prefix-list', plCmd, { rest: 1, ph: 'NOM [seq N] permit|deny A.B.C.D/LEN [ge N] [le N]' }),
  C_('ip as-path access-list', (S, a, n) => { const r = R_(S), num = a[0], act = (a[1] || '').toLowerCase(); if (!num || !/^(permit|deny)$/.test(act) || !a[2]) { if (n && num) { delete r.aspl[num]; return ''; } return INV; } const re = a.slice(2).join(' '); const l = r.aspl[num] ||= []; const k = l.findIndex(e => e.re === re); if (k >= 0) l.splice(k, 1); if (!n) l.push({ act, re }); return ''; }, { rest: 1, ph: '<1-500> permit|deny REGEX' }),
  C_('route-map', (S, a, n) => { const r = R_(S), name = a[0]; if (!name) return INV; const act = (a[1] || 'permit').toLowerCase(); const seq = +(a[2] || 10); if (!/^(permit|deny)$/.test(act)) return INV; if (n) { if (a.length === 1) delete r.rm[name]; else if (r.rm[name]) delete r.rm[name][seq]; return ''; } const m = r.rm[name] ||= {}; m[seq] ||= { act, mpl: null, mas: null, set: {} }; m[seq].act = act; S.mode = 'rm'; S.ctx.rm = [name, seq]; return ''; }, { rest: 1, ph: 'NOM permit|deny <seq>' }),
  C_('router bgp', (S, a, n) => { const as = +a[0]; if (!(as >= 1 && as <= 4294967295)) return INV; const r = R_(S); if (n) { if (r.bgp && r.bgp.asn === as) r.bgp = null; return ''; } if (r.bgp && r.bgp.asn !== as) return `% BGP is already running; AS is ${r.bgp.asn}`; r.bgp ||= { asn: as, rid: null, nb: {}, nets: [], aggs: [], redist: {}, deflp: 100 }; S.mode = 'rtr'; return ''; }, { rest: 1, ph: '<1-4294967295>' }),
  ...ENDC, C_('exit', S => { S.mode = 'priv'; return ''; }),
];
CMD.if = [
  C_('ip address', (S, a, n) => { const i = R_(S).ifs[S.ctx.ifn]; if (n) { i.ip = i.mask = null; return ''; } const ip = ip2n(a[0]), m = ip2n(a[1]); if (ip == null || m == null || !validMask(m)) return INV; i.ip = ip; i.mask = m; return ''; }, { rest: 1, ph: 'A.B.C.D A.B.C.D' }),
  C_('shutdown', (S, a, n) => { R_(S).ifs[S.ctx.ifn].shut = !n; return ''; }), C_('description', () => '', { rest: 1 }),
  C_('exit', toConf), ...ENDC];
CMD.rtr = [
  C_('bgp router-id', (S, a, n) => { if (n) { bgp(S).rid = null; return ''; } const ip = ip2n(a[0]); if (ip == null) return INV; bgp(S).rid = ip; return ''; }, { rest: 1, ph: 'A.B.C.D' }),
  C_('bgp default local-preference', (S, a, n) => { bgp(S).deflp = n ? 100 : (+a[0] || 100); return ''; }, { rest: 1 }),
  C_('bgp log-neighbor-changes', () => ''),
  C_('neighbor', nbCmd, { rest: 1, ph: 'A.B.C.D remote-as|update-source|next-hop-self|route-map|prefix-list|filter-list|password|ebgp-multihop|route-reflector-client|default-originate|shutdown' }),
  C_('network', (S, a, n) => { const p = ip2n(a[0]); if (p == null) return INV; let m; if (/^mask$/i.test(a[1] || '')) { m = ip2n(a[2]); if (m == null || !validMask(m)) return INV; } else { const f = p >>> 24; m = f < 128 ? 0xFF000000 : f < 192 ? 0xFFFF0000 : 0xFFFFFF00; } const b = bgp(S), pp = netOf(p, m); b.nets = b.nets.filter(x => !(x.p === pp && x.m === m)); if (!n) b.nets.push({ p: pp, m }); return ''; }, { rest: 1, ph: 'A.B.C.D mask A.B.C.D' }),
  C_('aggregate-address', (S, a, n) => { const p = ip2n(a[0]), m = ip2n(a[1]); if (p == null || m == null) return INV; const b = bgp(S), pp = netOf(p, m); b.aggs = b.aggs.filter(x => !(x.p === pp && x.m === m)); if (!n) b.aggs.push({ p: pp, m, so: a.some(x => /^summ/i.test(x)) }); return ''; }, { rest: 1, ph: 'A.B.C.D A.B.C.D [summary-only]' }),
  C_('redistribute', (S, a, n) => { const k = (a[0] || '').toLowerCase(); const src = 'connected'.startsWith(k) && k ? 'connected' : 'static'.startsWith(k) && k ? 'static' : null; if (!src) return '% Ce simulateur gère : redistribute connected|static'; if (n) delete bgp(S).redist[src]; else bgp(S).redist[src] = {}; return ''; }, { rest: 1 }),
  C_('address-family ipv4', S => { S.mode = 'af'; return ''; }, { rest: 1 }),
  C_('no bgp default ipv4-unicast', () => ''),
  C_('exit', toConf), ...ENDC];
CMD.af = [C_('neighbor', nbCmd, { rest: 1 }), C_('network', (S, a, n) => CMD.rtr.find(c => c.w[0] === 'network').f(S, a, n), { rest: 1 }), C_('aggregate-address', (S, a, n) => CMD.rtr.find(c => c.w[0] === 'aggregate-address').f(S, a, n), { rest: 1 }), C_('exit-address-family', S => { S.mode = 'rtr'; return ''; }), C_('exit', S => { S.mode = 'rtr'; return ''; }), ...ENDC];
const rmE = S => R_(S).rm[S.ctx.rm[0]][S.ctx.rm[1]];
CMD.rm = [
  C_('match ip address prefix-list', (S, a, n) => { rmE(S).mpl = n ? null : a[0] || null; return ''; }, { rest: 1, ph: 'NOM' }),
  C_('match as-path', (S, a, n) => { rmE(S).mas = n ? null : a[0] || null; return ''; }, { rest: 1, ph: '<1-500>' }),
  C_('set local-preference', (S, a, n) => { rmE(S).set.lp = n ? null : +a[0]; return ''; }, { rest: 1, ph: '<0-4294967295>' }),
  C_('set metric', (S, a, n) => { rmE(S).set.med = n ? null : +a[0]; return ''; }, { rest: 1, ph: '<0-4294967295>' }),
  C_('set weight', (S, a, n) => { rmE(S).set.weight = n ? null : +a[0]; return ''; }, { rest: 1, ph: '<0-65535>' }),
  C_('set as-path prepend', (S, a, n) => { if (n) { delete rmE(S).set.prep; return ''; } const v = a.map(Number); if (!v.length || v.some(x => !(x >= 1))) return INV; rmE(S).set.prep = v; return ''; }, { rest: 1, ph: '<ASN> [<ASN>…]' }),
  C_('exit', toConf), ...ENDC];
const HELP = { show: 'Show running system information', configure: 'Enter configuration mode', enable: 'Turn on privileged commands', ping: 'Send echo messages', traceroute: 'Trace route to destination', clear: 'Reset functions', router: 'Enable a routing process', bgp: 'Border Gateway Protocol (BGP)', neighbor: 'Specify a neighbor router', network: 'Specify a network to announce via BGP', 'route-map': 'Route map tag', 'prefix-list': 'Build a prefix list', 'as-path': 'BGP autonomous system path filter', 'aggregate-address': 'Configure BGP aggregate entries', match: 'Match values from routing table', set: 'Set values in destination routing protocol', summary: 'Summary of BGP neighbor status', neighbors: 'Detailed information on TCP and BGP neighbor connections', 'local-preference': 'BGP local preference path attribute', metric: 'Metric value for destination routing protocol', weight: 'BGP weight for routing table', prepend: 'Prepend to the as-path', route: 'IP routing table', redistribute: 'Redistribute information from another routing protocol', interface: 'Select an interface to configure',
  ip: 'Global IP configuration subcommands', end: 'Exit from configure mode', exit: 'Exit from the EXEC', hostname: 'Set system\'s network name', 'address-family': 'Enter Address Family command mode', no: 'Negate a command or set its defaults', disable: 'Turn off privileged commands', terminal: 'Set terminal line parameters', write: 'Write running configuration to memory, network, or terminal', logging: 'Show the contents of logging buffers', 'running-config': 'Current operating configuration', 'router-id': 'Override configured router identifier (peers will reset)', 'log-neighbor-changes': 'Log neighbor up/down and reset reason', default: 'Configure BGP defaults', shutdown: 'Shutdown the selected interface', description: 'Interface specific description', 'exit-address-family': 'Exit from Address Family configuration mode',
  'show ip': 'IP information', 'show ip interface': 'IP interface status and configuration', 'show ip prefix-list': 'List IP prefix lists', 'show ip as-path-access-list': 'List AS path access lists', 'show route-map': 'route-map information', 'conf ip': 'Global IP configuration subcommands', 'conf route-map': 'Create route-map or enter route-map command mode', 'rtr exit': 'Exit from routing protocol configuration mode', 'if exit': 'Exit from interface configuration mode', 'rm exit': 'Exit from route-map configuration mode', 'rm match': 'Match values from routing table', 'if ip': 'Interface Internet Protocol config commands', 'clear ip': 'IP', 'match ip': 'IP specific information', 'match as-path': 'Match BGP AS path list', 'as-path': 'BGP autonomous system path filter', 'set as-path': 'Prepend string for a BGP AS-path attribute', 'set metric': 'Metric value for destination routing protocol', 'match ip address': 'Match address of route or match packet', 'ip address': 'Set the IP address of an interface', 'ip route': 'Establish static routes', 'show ip bgp': 'BGP information', 'clear ip bgp': 'Clear BGP connections' };
const NBH = { 'remote-as': 'Specify a BGP neighbor', 'update-source': 'Source of routing updates', 'next-hop-self': 'Disable the next hop calculation for this neighbor', 'route-map': 'Apply route map to neighbor', 'prefix-list': 'Filter updates to/from this neighbor', 'filter-list': 'Establish BGP filters', password: 'Set a password', 'ebgp-multihop': 'Allow EBGP neighbors not on directly connected networks', 'route-reflector-client': 'Configure a neighbor as Route Reflector client', 'default-originate': 'Originate default route to this neighbor', shutdown: 'Administratively shut down this neighbor', description: 'Neighbor specific description' };
function prompt(S) { return R_(S).host + MODES[S.mode]; }
const tok = s => s.trim().split(/\s+/).filter(Boolean);
function resolveCmd(list, toks) {
  const lt = toks.map(t => t.toLowerCase()); let best = null;
  for (const c of list) { let i = 0; for (; i < c.w.length && i < lt.length; i++) if (!c.w[i].startsWith(lt[i])) break; if (i === c.w.length && (!best || c.w.length > best.w.length)) best = c; }
  if (best) { for (let i = 0; i < best.w.length; i++) { if (best.w[i] === lt[i]) continue; const alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i).every((x, j) => x === best.w[j]) && c.w[i].startsWith(lt[i])).map(c => c.w[i])); if (alts.size > 1) return { err: 'amb' }; } if (lt.length > best.w.length && !best.rest) return { err: 'inv', pos: best.w.length }; return { c: best, args: toks.slice(best.w.length) }; }
  let maxI = 0, partial = false; for (const c of list) { let i = 0; for (; i < c.w.length && i < lt.length; i++) if (!c.w[i].startsWith(lt[i])) break; if (i > maxI) maxI = i; if (i === lt.length && i < c.w.length) partial = true; }
  if (partial) { const i = lt.length - 1; const alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i + 1).every((x, j) => x.startsWith(lt[j]))).map(c => c.w.slice(0, i + 1).join(' '))); if (alts.size > 1 && ![...alts].some(a => a.split(' ')[i] === lt[i])) return { err: 'amb' }; return { err: 'inc' }; }
  return { err: 'inv', pos: maxI };
}
function caret(S, line, pos) { const t = tok(line); let idx = 0, from = 0; for (let i = 0; i < t.length; i++) { const j = line.indexOf(t[i], from); if (i === pos) { idx = j; break; } from = j + t[i].length; idx = from + 1; } return ' '.repeat(prompt(S).length + idx) + '^\n% Invalid input detected at \'^\' marker.'; }
function pipes(text, ps) { let lines = text.split('\n'); for (const p of ps) { const t = tok(p); if (!t.length) continue; const k = t[0].toLowerCase(); const re = new RegExp(t.slice(1).join(' ').replace(/[+?^${}()|[\]\\]/g, '\\$&')); if ('include'.startsWith(k)) lines = lines.filter(l => re.test(l)); else if ('exclude'.startsWith(k)) lines = lines.filter(l => !re.test(l)); else if ('begin'.startsWith(k)) { const i = lines.findIndex(l => re.test(l)); lines = i < 0 ? [] : lines.slice(i); } else if ('section'.startsWith(k)) { const o = []; let on = false; for (const l of lines) { if (!/^\s/.test(l)) on = re.test(l); if (on) o.push(l); } lines = o; } } return lines.join('\n'); }
function exec(S, line) {
  const L = S.L;
  const [cmd, ...pp] = line.split('|'); let t = tok(cmd); if (!t.length) return { out: '' };
  const mode = S.mode;
  if (isCfg(mode) && t[0].toLowerCase() === 'do' && t.length > 1) { const sv = S.mode, ctx = S.ctx; S.mode = 'priv'; const r = exec(S, t.slice(1).join(' ') + (pp.length ? '|' + pp.join('|') : '')); if (S.mode === 'priv') { S.mode = sv; S.ctx = ctx; } return r; }
  let neg = false;
  if (t[0].toLowerCase() === 'no' && isCfg(mode)) { neg = true; t = t.slice(1); if (!t.length) return { out: '% Incomplete command.' }; }
  if (mode === 'rtr' && neg && /^bgp$/i.test(t[0]) && /^def/i.test(t[1] || '') && /^ipv4/i.test(t[2] || '')) return { out: '' };
  let res = resolveCmd(CMD[mode] || [], t);
  if (!res.c && mode !== 'conf' && isCfg(mode)) { const r2 = resolveCmd(CMD.conf, t); if (r2.c && r2.c.w[0] !== 'exit' && r2.c.w[0] !== 'end') { S.mode = 'conf'; res = r2; } }
  if (!res.c && mode === 'exec') { const r3 = resolveCmd(CMD.priv, t); if (r3.c) return { out: '% Commande disponible en mode privilégié — tape « enable » d\'abord.' }; }
  if (!res.c) { if (res.err === 'amb') return { out: `% Ambiguous command:  "${line.trim()}"` }; if (res.err === 'inc') return { out: '% Incomplete command.' }; return { out: caret(S, (neg ? 'no ' : '') + cmd, res.pos + (neg ? 1 : 0)) }; }
  if (mode === 'rtr' && !bgp(S)) S.mode = 'conf';
  let o = res.c.f(S, res.args, neg);
  if (o === INV) o = caret(S, cmd, t.length - 1 + (neg ? 1 : 0));
  o = o || '';
  if (L.quiet && /^NOTE : politique/.test(o)) o = '';
  if (pp.length && o) o = pipes(o, pp);
  if (isCfg(mode) && !L.quiet) compute(L);
  return { out: o };
}
function words(S, line) {
  const ends = /\s$/.test(line) || line === ''; let t = tok(line); let list = CMD[S.mode] || [];
  if (isCfg(S.mode) && t[0] && t[0].toLowerCase() === 'do' && (t.length > 1 || ends)) { t = t.slice(1); list = CMD.priv; }
  if (isCfg(S.mode) && t[0] && t[0].toLowerCase() === 'no' && (t.length > 1 || ends)) t = t.slice(1);
  const prev = ends ? t : t.slice(0, -1), part = ends ? '' : (t[t.length - 1] || '').toLowerCase(); const o = new Map();
  for (const c of list) { const n = Math.min(prev.length, c.w.length); let ok = true; for (let i = 0; i < n; i++) if (!c.w[i].startsWith(prev[i].toLowerCase())) { ok = false; break; } if (!ok) continue; if (prev.length < c.w.length) { if (c.w[prev.length].startsWith(part)) { const w = c.w[prev.length], ctx = c.w.slice(0, prev.length + 1).join(' '); o.set(w, HELP[S.mode + ' ' + ctx] || HELP[ctx] || HELP[w] || ''); } } else if (c.rest && prev.length === c.w.length) { (c.sub || []).forEach(([s, d]) => { if (s.startsWith(part)) o.set(s, d); }); if (c.ph && !part) o.set(c.ph, ''); } if (prev.length === c.w.length && !part && (!c.ph || c.cr)) o.set('<cr>', ''); }
  c_nbHelp(S, prev, part, o);
  return o;
}
function c_nbHelp(S, prev, part, o) { // aide contextuelle pour « neighbor X ? »
  if (!['rtr', 'af'].includes(S.mode) || prev.length !== 2 || !'neighbor'.startsWith((prev[0] || '').toLowerCase()) || ip2n(prev[1]) == null) return false;
  o.clear(); ['remote-as', 'update-source', 'next-hop-self', 'route-map', 'prefix-list', 'filter-list', 'password', 'ebgp-multihop', 'route-reflector-client', 'default-originate', 'shutdown', 'description'].filter(w => w.startsWith(part)).forEach(w => o.set(w, NBH[w])); return true;
}
function help(S, line) { const o = words(S, line); if (!o.size) return '% Unrecognized command'; const ks = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b)); const w = Math.max(...ks.map(k => k.length)) + 2; return ks.map(k => '  ' + pad(k, w) + (o.get(k) || '')).join('\n'); }
function complete(S, line) { if (/\s$/.test(line) || !line.trim()) return null; const o = [...words(S, line).keys()].filter(k => !/^[<A-Z[]/.test(k)); const t = tok(line), last = t[t.length - 1]; if (o.length === 1) return line.slice(0, line.length - last.length) + o[0] + ' '; return null; }

// ---------------------------------------------------------------- show
function showRun(S) {
  const r = R_(S), o = ['Building configuration...', '', 'Current configuration : 1822 bytes', '!', 'hostname ' + r.host, '!'];
  for (const i of Object.values(r.ifs)) o.push('interface ' + longIf(i.name), i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address', ...(i.shut ? [' shutdown'] : []), '!');
  const b = r.bgp;
  if (b) {
    o.push('router bgp ' + b.asn); if (b.rid != null) o.push(' bgp router-id ' + n2ip(b.rid)); o.push(' bgp log-neighbor-changes'); if (b.deflp !== 100) o.push(' bgp default local-preference ' + b.deflp);
    for (const n of b.nets) o.push(` network ${n2ip(n.p)} mask ${n2ip(n.m)}`);
    for (const g of b.aggs) o.push(` aggregate-address ${n2ip(g.p)} ${n2ip(g.m)}${g.so ? ' summary-only' : ''}`);
    for (const k of Object.keys(b.redist)) o.push(' redistribute ' + k);
    for (const [ip, n] of Object.entries(b.nb)) { o.push(` neighbor ${ip} remote-as ${n.ras}`); if (n.desc) o.push(` neighbor ${ip} description ${n.desc}`); if (n.pwd) o.push(` neighbor ${ip} password ${n.pwd}`); if (n.us) o.push(` neighbor ${ip} update-source ${longIf(n.us)}`); if (n.mh) o.push(` neighbor ${ip} ebgp-multihop ${n.mh}`); if (n.shut) o.push(` neighbor ${ip} shutdown`); if (n.rrc) o.push(` neighbor ${ip} route-reflector-client`); if (n.nhs) o.push(` neighbor ${ip} next-hop-self`); if (n.defOrig) o.push(` neighbor ${ip} default-originate`); for (const [f, w, d] of [['plIn', 'prefix-list', 'in'], ['plOut', 'prefix-list', 'out'], ['flIn', 'filter-list', 'in'], ['flOut', 'filter-list', 'out'], ['rmIn', 'route-map', 'in'], ['rmOut', 'route-map', 'out']]) if (n[f]) o.push(` neighbor ${ip} ${w} ${n[f]} ${d}`); }
    o.push('!');
  }
  for (const s of r.routes) o.push(`ip route ${n2ip(s.p)} ${n2ip(s.m)} ${s.ifn ? longIf(s.ifn) : n2ip(s.nh)}`);
  for (const [n, l] of Object.entries(r.aspl)) for (const e of l) o.push(`ip as-path access-list ${n} ${e.act} ${e.re}`);
  for (const [n, l] of Object.entries(r.pl)) for (const e of l.slice().sort((a, b) => a.seq - b.seq)) o.push(`ip prefix-list ${n} seq ${e.seq} ${e.act} ${n2ip(e.p)}/${e.len}${e.ge != null ? ' ge ' + e.ge : ''}${e.le != null ? ' le ' + e.le : ''}`);
  for (const [n, m] of Object.entries(r.rm)) for (const [s, e] of Object.entries(m)) { o.push('!', `route-map ${n} ${e.act} ${s}`); if (e.mpl) o.push(' match ip address prefix-list ' + e.mpl); if (e.mas) o.push(' match as-path ' + e.mas); if (e.set.lp != null) o.push(' set local-preference ' + e.set.lp); if (e.set.med != null) o.push(' set metric ' + e.set.med); if (e.set.weight != null) o.push(' set weight ' + e.set.weight); if (e.set.prep) o.push(' set as-path prepend ' + e.set.prep.join(' ')); }
  o.push('!', 'end'); return o.join('\n');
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
const classful = p => { const f = p >>> 24; return f < 128 ? 0xFF000000 : f < 192 ? 0xFFFF0000 : 0xFFFFFF00; };
function routeLine(S, e, top, sub) {
  const code = e.code + (e.p === 0 && e.m === 0 ? '*' : ''), dst = sub ? n2ip(e.p) : pk(e.p, e.m);
  const lead = pad(code, top ? 6 : 9) + dst;
  if (e.code === 'B') return `${lead} [${e.ad}/${e.path.med || 0}] via ${n2ip(e.nh)}, ${hms((Date.now() - (S.L.st.t[S.rn + '|' + e.path.from] || Date.now())) / 1000)}`;
  if (e.code === 'S') return e.null0 ? `${lead} is directly connected, Null0` : `${lead} [1/0] via ${n2ip(e.nh)}`;
  return `${lead} is directly connected, ${longIf(e.ifn)}`;
}
function routeEntry(S, ip) {
  const e = lpm(S.L.c.rib[S.rn] || [], ip); if (!e) return '% Network not in table';
  const o = [`Routing entry for ${pk(e.p, e.m)}`];
  if (e.code === 'C' || e.code === 'L') o.push('  Known via "connected", distance 0, metric 0 (connected, via interface)', '  Routing Descriptor Blocks:', `  * directly connected, via ${longIf(e.ifn)}`, '      Route metric is 0, traffic share count is 1');
  else if (e.code === 'S') o.push('  Known via "static", distance 1, metric 0', '  Routing Descriptor Blocks:', e.null0 ? '  * directly connected, via Null0' : `  * ${n2ip(e.nh)}`, '      Route metric is 0, traffic share count is 1');
  else {
    const p = e.path, age = hms((Date.now() - (S.L.st.t[S.rn + '|' + p.from] || Date.now())) / 1000);
    o.push(`  Known via "bgp ${R_(S).bgp.asn}", distance ${e.ad}, metric ${p.med || 0}`, ...(p.as.length ? [`  Tag ${p.as[0]}, type ${p.ebgp ? 'external' : 'internal'}`] : [`  Type ${p.ebgp ? 'external' : 'internal'}`]), `  Last update from ${n2ip(e.nh)} ${age} ago`, '  Routing Descriptor Blocks:', `  * ${n2ip(e.nh)}, from ${p.from}, ${age} ago`, `      Route metric is ${p.med || 0}, traffic share count is 1`, `      AS Hops ${p.as.length}`, ...(p.as.length ? [`      Route tag ${p.as[0]}`] : []), '      MPLS label: none');
  }
  return o.join('\n');
}
function showRoute(S, a) {
  const all = S.L.c.rib[S.rn] || [], f = (a[0] || '').toLowerCase();
  let rb = all;
  if (f && ip2n(a[0]) != null) return routeEntry(S, ip2n(a[0]));
  if (f) { if ('bgp'.startsWith(f)) rb = all.filter(e => e.code === 'B'); else if ('static'.startsWith(f)) rb = all.filter(e => e.code === 'S'); else if ('connected'.startsWith(f)) rb = all.filter(e => e.code === 'C' || e.code === 'L'); else return INV; }
  const def = all.find(e => e.p === 0 && e.m === 0);
  const o = [CODES, def ? `Gateway of last resort is ${def.nh != null ? n2ip(def.nh) : '0.0.0.0'} to network 0.0.0.0` : 'Gateway of last resort is not set', ''];
  const groups = new Map();
  for (const e of rb) { if (e.p === 0 && e.m === 0) { o.push(routeLine(S, e, true)); continue; } const cm = classful(e.p), cn = netOf(e.p, cm), k = cn + '|' + cm; if (!groups.has(k)) groups.set(k, { cn, cm, list: [] }); groups.get(k).list.push(e); }
  for (const g of groups.values()) {
    if (g.list.length === 1 && g.list[0].m === g.cm) { o.push(routeLine(S, g.list[0], true)); continue; }
    const masks = new Set(g.list.map(e => e.m)), n = g.list.length;
    if (masks.size === 1) { o.push(`      ${n2ip(g.cn)}/${bits([...masks][0])} is subnetted, ${n} subnets`); g.list.forEach(e => o.push(routeLine(S, e, false, true))); }
    else { o.push(`      ${n2ip(g.cn)}/${bits(g.cm)} is variably subnetted, ${n} subnets, ${masks.size} masks`); g.list.forEach(e => o.push(routeLine(S, e, false))); }
  }
  return o.join('\n');
}
function line(p, isBest, first, r) {
  const st = (p.supp ? 's' : p.valid ? '*' : ' ') + (isBest ? '>' : ' ') + (p.ebgp || p.local ? ' ' : 'i');
  const lp = (!p.ebgp && !p.local) || p.lpSet ? p.lp : '';
  return ` ${pad(st, 4)}${pad(first ? pk(p.p, p.m) : '', 17)}${pad(p.local ? '0.0.0.0' : n2ip(p.nh), 20)}${lpad(p.med == null ? '' : p.med, 6)}${lpad(lp, 7)}${lpad(p.w, 7)} ${[...p.as].join(' ')}${p.as.length ? ' ' : ''}${p.o}`;
}
const same = (x, y) => !!x && !!y && x.from === y.from && x.nh === y.nh;
const TBLHDR = ['Status codes: s suppressed, d damped, h history, * valid, > best, i - internal,', '              r RIB-failure, S Stale, m multipath, b backup-path, f RT-Filter,', '              x best-external, a additional-path, c RIB-compressed,', '              t secondary path, L long-lived-stale,', 'Origin codes: i - IGP, e - EGP, ? - incomplete', 'RPKI validation codes: V valid, I invalid, N Not found', '', '     Network          Next Hop            Metric LocPrf Weight Path'];
const tblHead = (S, r) => [`BGP table version is ${S.L.st.ver}, local router ID is ${n2ip(rid(r))}`, ...TBLHDR];
const byPfx = (x, y) => ip2n(x.split('/')[0]) - ip2n(y.split('/')[0]) || +x.split('/')[1] - +y.split('/')[1];
function showBgp(S, a) {
  const r = R_(S); if (!r.bgp) return '% BGP not active';
  const T = S.L.c.tbl[S.rn] || {};
  if (a[0] && ip2n(a[0]) != null) {
    const ip = ip2n(a[0]); const keys = Object.keys(T).filter(k => { const [n, l] = k.split('/'); return netOf(ip, len2mask(+l)) === ip2n(n); }).sort((x, y) => +y.split('/')[1] - +x.split('/')[1]);
    if (!keys.length) return '% Network not in table';
    const k = keys[0], e = T[k], bi = e.list.findIndex(x => same(x, e.best));
    const o = [`BGP routing table entry for ${k}, version ${S.L.st.ver}`, `Paths: (${e.list.length} available, ${bi >= 0 ? 'best #' + (bi + 1) : 'no best path'}, table default)`];
    if (bi < 0) o.push('  Not advertised to any peer');
    e.list.forEach(p => {
      const isB = same(p, e.best), supp = isB && S.L.c.best[S.rn][k]?.supp;
      o.push('  Refresh Epoch 1', `  ${p.as.length ? p.as.join(' ') : 'Local'}${p.agg ? ', (aggregated by ' + r.bgp.asn + ' ' + n2ip(rid(r)) + ')' : ''}${supp ? ', (suppressed due to aggregation)' : ''}`,
        `    ${p.local ? '0.0.0.0 from 0.0.0.0 (' + n2ip(rid(r)) + ')' : `${n2ip(p.nh)}${p.valid ? '' : ' (inaccessible)'} from ${p.from} (${n2ip(p.prid)})`}`,
        `      Origin ${{ i: 'IGP', e: 'EGP', '?': 'incomplete' }[p.o]}${p.med == null ? '' : ', metric ' + p.med}, localpref ${p.lp}${p.w ? ', weight ' + p.w : ''}${p.valid ? ', valid' : ''}, ${p.local ? (p.agg ? 'aggregated, local, atomic-aggregate' : 'sourced, local') : p.ebgp ? 'external' : 'internal'}${isB ? ', best' : ''}`,
        `      rx pathid: 0, tx pathid: ${isB ? '0x0' : '0'}`);
    });
    return o.join('\n');
  }
  const o = tblHead(S, r);
  for (const k of Object.keys(T).sort(byPfx)) {
    const e = T[k];
    e.list.forEach((p, i) => { const isB = same(p, e.best); o.push(line({ ...p, supp: isB && S.L.c.best[S.rn][k]?.supp }, isB, i === 0, r)); });
  }
  return o.join('\n');
}
function showSum(S) {
  const r = R_(S); if (!r.bgp) return '% BGP not active';
  const T = S.L.c.tbl[S.rn] || {}, nN = Object.keys(T).length, nP = Object.values(T).reduce((x, e) => x + e.list.length, 0);
  const o = [`BGP router identifier ${n2ip(rid(r))}, local AS number ${r.bgp.asn}`, `BGP table version is ${S.L.st.ver}, main routing table version ${S.L.st.ver}`];
  if (nN) o.push(`${nN} network entries using ${nN * 248} bytes of memory`, `${nP} path entries using ${nP * 136} bytes of memory`, `BGP using ${nN * 248 + nP * 136} total bytes of memory`, `BGP activity ${nN}/0 prefixes, ${nP}/0 paths, scan interval 60 secs`);
  o.push('', 'Neighbor        V           AS MsgRcvd MsgSent   TblVer  InQ OutQ Up/Down  State/PfxRcd');
  for (const [ip, n] of Object.entries(r.bgp.nb).sort((x, y) => ip2n(x[0]) - ip2n(y[0]))) {
    const s = S.L.c.sess[S.rn][ip]; const up = s.st === 'Established';
    const rcv = up ? Object.values(T).reduce((a, e) => a + e.list.filter(p => p.from === ip).length, 0) : 0;
    o.push(pad(ip, 16) + '4' + lpad(n.ras ?? '?', 13) + lpad(up ? 20 + rcv * 3 : 0, 8) + lpad(up ? 18 : 0, 8) + lpad(up ? S.L.st.ver : 1, 9) + lpad(0, 5) + lpad(0, 5) + ' ' + pad(up ? hms((Date.now() - (S.L.st.t[S.rn + '|' + ip] || Date.now())) / 1000) : 'never', 9) + (up ? rcv : s.st));
  }
  return o.join('\n');
}
function showNbr(S, a) {
  const r = R_(S); if (!r.bgp) return '% BGP not active';
  const ip = a[0]; const k = (a[1] || '').toLowerCase();
  if (ip && !r.bgp.nb[ip]) return `% No such neighbor or address family`;
  if (ip && k && (k.startsWith('adv') || k.startsWith('r'))) {
    const list = k.startsWith('adv') ? (S.L.c.adv[S.rn + '|' + ip] || []) : Object.values(S.L.c.tbl[S.rn] || {}).flatMap(e => e.list.filter(p => p.from === ip).map(p => ({ ...p, isB: same(p, e.best) })));
    const sorted = list.slice().sort((x, y) => x.p - y.p || x.m - y.m);
    return [...tblHead(S, r), ...sorted.map(p => line(p, k.startsWith('adv') || p.isB, true, r)), '', `Total number of prefixes ${list.length} `].join('\n');
  }
  return Object.entries(r.bgp.nb).filter(([x]) => !ip || x === ip).sort((x, y) => ip2n(x[0]) - ip2n(y[0])).map(([x, n]) => {
    const s = S.L.c.sess[S.rn][x], up = s.st === 'Established', ibgp = n.ras === r.bgp.asn;
    const o = [`BGP neighbor is ${x},  remote AS ${n.ras}, ${ibgp ? 'internal' : 'external'} link`];
    if (n.desc) o.push(` Description: ${n.desc}`);
    o.push(`  BGP version 4, remote router ID ${up ? n2ip(rid(S.L.R[s.B])) : '0.0.0.0'}`, `  BGP state = ${s.st}${up ? ', up for ' + hms((Date.now() - (S.L.st.t[S.rn + '|' + x] || Date.now())) / 1000) : ''}`);
    if (!up && s.why) o.push(`  (simulateur) raison : ${s.why}`);
    o.push(`  Last read ${up ? '00:00:12' : 'never'}, last write ${up ? '00:00:17' : 'never'}, hold time is 180, keepalive interval is 60 seconds`);
    o.push('', ' For address family: IPv4 Unicast');
    if (up) o.push('  Session: ' + x);
    if (n.rrc) o.push('  Route-Reflector Client');
    if (n.nhs) o.push('  NEXT_HOP is always this router for eBGP paths');
    for (const [f, t] of [['plIn', 'Incoming update prefix filter list is '], ['plOut', 'Outgoing update prefix filter list is '], ['flIn', 'Incoming update AS path filter list is '], ['flOut', 'Outgoing update AS path filter list is '], ['rmIn', 'Route map for incoming advertisements is '], ['rmOut', 'Route map for outgoing advertisements is ']]) if (n[f]) o.push('  ' + t + n[f]);
    if (n.defOrig) o.push('  Default information originate, default sent');
    o.push('');
    if (n.us) o.push(`  Update source: ${longIf(n.us)}`);
    if (!ibgp) o.push('  ' + (n.mh ? 'External BGP neighbor may be up to ' + n.mh + ' hops away.' : 'External BGP neighbor configured for connected checks (single-hop no-disable-connected-check)'));
    if (up) o.push(`Local host: ${n2ip(s.src)}, Local port: 179`, `Foreign host: ${x}, Foreign port: ${11000 + (ip2n(x) & 0x3FFF)}`);
    else o.push('  No active TCP connection');
    return o.join('\n');
  }).join('\n\n');
}
function doPing(S, a) {
  const dst = ip2n(a[0] || ''); if (dst == null) return '% Unrecognized host or address.';
  let src = null; const si = a.findIndex(x => /^so/i.test(x)); if (si >= 0) { const v = a.slice(si + 1); src = ip2n(v[0] || ''); if (src == null) { const p = pIf(v); if (p && R_(S).ifs[p.ifn]) src = R_(S).ifs[p.ifn].ip; } if (src == null) return '% Invalid source address'; }
  const res = ping(S.L, S.rn, dst, src), ok = res === '!';
  return `Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ${n2ip(dst)}, timeout is 2 seconds:${src != null ? '\nPacket sent with a source address of ' + n2ip(src) : ''}\n${ok ? '!!!!!' : res === 'U' ? 'U.U.U' : '.....'}\nSuccess rate is ${ok ? 100 : 0} percent (${ok ? 5 : 0}/5)${ok ? ', round-trip min/avg/max = 12/16/22 ms' : ''}`;
}
function doTrace(S, a) { const dst = ip2n(a[0] || ''); if (dst == null) return '% Unrecognized host'; const w = walk(S.L, S.rn, dst); const o = ['Type escape sequence to abort.', `Tracing the route to ${n2ip(dst)}`]; w.hops.forEach((h, i) => { const r = S.L.R[h.r]; o.push(`  ${i + 1} ${n2ip(h.ip)} ${r.bgp ? '[AS ' + r.bgp.asn + '] ' : ''}${8 + i * 4} msec ${9 + i * 4} msec ${8 + i * 4} msec`); }); if (!w.ok) o.push(`  ${w.hops.length + 1}  *  *  *`); return o.join('\n'); }

// ---------------------------------------------------------------- API & dessin
const api = {
  est: (L, a, b) => { const A = L.R[a]; if (!A.bgp) return false; return Object.values(L.c.sess[a] || {}).some(s => s.st === 'Established' && s.B === b); },
  best: (L, rn, pfx) => (L.c.best[rn] || {})[pfx] || null,
  paths: (L, rn, pfx) => ((L.c.tbl[rn] || {})[pfx] || {}).list || [],
  rib: (L, rn, pfx) => (L.c.rib[rn] || []).find(e => pk(e.p, e.m) === pfx) || null,
  ping: (L, rn, dst, src) => ping(L, rn, ip2n(dst), src ? ip2n(src) : null) === '!',
  R: (L, rn) => L.R[rn], n2ip, ip2n, pk,
};
function tabInfo(L, rn) { const r = L.R[rn]; if (!r.bgp) return { ok: false, label: 'BGP inactif' }; const n = Object.values(L.c.sess[rn]).filter(s => s.st === 'Established').length, t = Object.keys(r.bgp.nb).length; return { ok: n > 0, label: `AS ${r.bgp.asn} · ${n}/${t}` }; }
const legend = '<span class="full">session Established</span><span class="stuck">session configurée, pas Established</span><span class="idle">lien sans session</span>';
// étiquettes d'un routeur : dessous par défaut, ou à gauche / à droite (lab.side) quand un lien vertical passerait dessus
function lblNode(lab, rn, x, y, esc) {
  const side = (lab.side || {})[rn], tag = esc((lab.tag || {})[rn] || '');
  if (!side) return `<text x="${x}" y="${y + 42}" class="tnm">${rn}</text><text x="${x}" y="${y + 57}" class="trid">${tag}</text>`;
  const tx = side === 'l' ? x - 38 : x + 38, an = `style="text-anchor:${side === 'l' ? 'end' : 'start'}"`;
  return `<text x="${tx}" y="${y + 6}" class="tnm" ${an}>${rn}</text><text x="${tx}" y="${y + 21}" class="trid" ${an}>${tag}</text>`;
}
function drawTopo(svg, lab, L, sel, RT, esc) {
  const P = lab.pos; let s = '';
  for (const a of lab.ases || []) s += `<rect x="${a.x}" y="${a.y}" width="${a.w}" height="${a.h}" rx="26" class="tar ${a.cls || 'a1'}"/><text x="${a.mid ? a.x + a.w / 2 : a.x + 16}" y="${a.y + 22}" class="tarl"${a.mid ? ' style="text-anchor:middle"' : ''}>${esc(a.label)}</text>`;
  for (const [x, y] of lab.links) {
    const [ra] = x.split(':'), [rb] = y.split(':'); const [x1, y1] = P[ra], [x2, y2] = P[rb];
    const A = L.R[ra], B = L.R[rb];
    const conf = (A.bgp && Object.values(A.bgp.nb).some(n => { const o = owner(L, n.ip); return o && o.name === rb; })) || (B.bgp && Object.values(B.bgp.nb).some(n => { const o = owner(L, n.ip); return o && o.name === ra; }));
    const up = api.est(L, ra, rb);
    s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="lk ${up ? 'full' : conf ? 'stuck' : 'idle'}"/>`;
    const ifa = A.ifs[x.split(':')[1]]; if (ifa && ifa.ip != null) s += Math.abs(x1 - x2) < 20 ? `<text x="${x1 + 10}" y="${(y1 + y2) / 2 + 22}" class="tsn" style="text-anchor:start">${n2ip(netOf(ifa.ip, ifa.mask))}/${bits(ifa.mask)}</text>` : `<text x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2 - 10}" class="tsn">${n2ip(netOf(ifa.ip, ifa.mask))}/${bits(ifa.mask)}</text>`;
  }
  for (const [rn, [x, y]] of Object.entries(P)) { const r = L.R[rn]; if (!r) continue; s += `<g class="tnode ${sel === rn ? 'sel' : ''}" data-r="${rn}" tabindex="0" role="button" aria-label="Terminal de ${rn}"><circle cx="${x}" cy="${y + 10}" r="42" fill="transparent"/>${RT(x, y, 24, r.bgp && Object.values(L.c.sess[rn] || {}).some(z => z.st === 'Established') ? 'asbr' : '')}${lblNode(lab, rn, x, y, esc)}</g>`; }
  svg.innerHTML = s;
}
G.ENGINE = { createLab, session, exec, help, complete, prompt, api, tabInfo, legend, drawTopo, n2ip, ip2n };
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

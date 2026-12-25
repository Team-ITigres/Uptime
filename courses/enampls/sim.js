/* Uptime — cours ENARSI « MPLS et VPN de niveau 3 » : modèle pur (sans DOM) d'un réseau d'opérateur sous Cisco IOS XE 17.
   Interfaces, une table de routage par VRF, routes statiques, OSPFv2 (cœur et PE-CE), LDP (découverte, sessions, LIB, LFIB),
   BGP (IPv4, VPNv4, une famille par VRF, route reflector), import et export par route target, acheminement paquet par paquet
   avec la pile de labels. compute(L) recalcule tout jusqu'au point fixe. L'état persistant tient dans L.R et L.st (JSON pur).
   Adresses, listes d'accès et OSPF viennent du cours « Virtualisation, VRF et tunnels ». L'interpréteur vit dans engine.js. */
(function (G) {
'use strict';
const NS = G.XMPL = G.XMPL || {};

// ================================================================ adresses, noms d'interfaces, horloge
const ip2n = s => { if (typeof s !== 'string') return null; const p = s.split('.'); if (p.length !== 4) return null; let n = 0; for (const x of p) { if (!/^\d{1,3}$/.test(x) || +x > 255) return null; n = n * 256 + +x; } return n; };
const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const bits = m => { let c = 0; m >>>= 0; while (m) { c += m & 1; m >>>= 1; } return c; };
const validMask = m => { const inv = (~m) >>> 0; return ((inv + 1) & inv) === 0; };
const len2mask = l => l <= 0 ? 0 : (0xFFFFFFFF << (32 - l)) >>> 0;
const netOf = (a, m) => (a & m) >>> 0;
const pk = (p, m) => n2ip(p) + '/' + bits(m);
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

// ================================================================ fabrique de l'état
function mkIf(name) { return { name, ip: null, mask: null, shut: false, pd: false, desc: '', vrf: '', acg: null, acgOut: null, bw: null, mp: false, mtu: null, mmtu: null, os: { pid: null, area: null, cost: null, net: null, hello: null, dead: null } }; }
const mkOspf = (pid, vrf) => ({ pid, vrf, rid: null, dom: null, nets: [], pass: [], passDef: false, act: [], defO: null, red: {}, auto: null, sync: false, lite: false });
const mkMpls = () => ({ ip: true, rid: null, force: false, min: 16, max: 1048575, ttl: 'all', pw: {}, xnull: false });
const mkBgp = as => ({ as, rid: null, a4: true, nb: {}, nets: [], red: {}, defO: false, vrf: {} });
const mkBvrf = () => ({ nb: {}, nets: [], red: {}, defO: false });
const mkNb = a4 => ({ as: null, src: null, desc: '', shut: false, pw: null, mh: false, a4, nhs: false, aso: false, aai: 0, rrc: false, soo: null, v4: { act: false, ext: 'ext', rrc: false } });
function mkR(name) { return { name, host: name, vrf: {}, ifs: {}, routes: [], ospf: {}, bgp: null, mpls: mkMpls(), acl: {}, log: [], out: [], dbg: {}, ev: [], startup: null, init: null }; }
// st : ce qui dure entre deux calculs (âges, états journalisés, labels déjà attribués, compteurs, LDP ID en service)
const freshSt = () => ({ t: {}, cnt: {}, ifs: {}, adj: {}, ldp: {}, bgp: {}, lab: {}, rid: {}, ver: 1, deny: {} });

function createLab(spec) {
  const L = { spec, R: {}, st: freshSt(), quiet: true, mute: false, c: null };
  for (const [rn, rs] of Object.entries(spec.routers)) { const r = mkR(rn); for (const ifn of rs.phy || []) { r.ifs[ifn] = mkIf(ifn); r.ifs[ifn].shut = !!rs.off; } L.R[rn] = r; }
  for (const [rn, rs] of Object.entries(spec.routers)) if (rs.cfg) { const S = NS.session(L, rn); S.mode = 'conf'; for (const line of rs.cfg.split('\n')) { const t = line.trim(); if (t && t !== '!') NS.exec(S, t); } }
  for (const r of Object.values(L.R)) r.startup = r.init = runText(r);
  L.quiet = false; L.mute = true; compute(L); L.mute = false;
  for (const r of Object.values(L.R)) { r.out.length = 0; r.log = r.log.slice(-40); }
  return L;
}
const snapshot = L => JSON.stringify({ v: 1, R: Object.fromEntries(Object.entries(L.R).map(([k, r]) => [k, { ...r, out: [], log: r.log.slice(-60) }])), st: L.st });
function restore(spec, s) {
  const o = typeof s === 'string' ? JSON.parse(s) : s;
  if (!o || o.v !== 1 || !o.R) throw new Error('instantané enampls incompatible');
  const L = { spec, R: o.R, st: Object.assign(freshSt(), o.st), quiet: false, mute: true, c: null };
  for (const r of Object.values(L.R)) r.out = [];
  compute(L); L.mute = false; return L;
}
function emit(L, rn, line) { const r = L.R[rn]; if (L.quiet || !r) return; const s = stamp() + line; r.log.push(s); if (r.log.length > 200) r.log.shift(); if (!L.mute) r.out.push(s); }

// ================================================================ état des interfaces et voisin de niveau 2
const split = k => { const i = k.indexOf(':'); return [k.slice(0, i), k.slice(i + 1)]; };
const linkOf = (L, rn, ifn) => { const k = rn + ':' + ifn; for (const [a, b] of L.spec.links || []) { if (a === k) return b; if (b === k) return a; } return null; };
function linkState(L) { for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) if (!isLo(i.name)) { const o = linkOf(L, r.name, i.name); i.pd = false; if (o) { const [b, j] = split(o), x = L.R[b] && L.R[b].ifs[j]; i.pd = !x || x.shut; } } }
const lineUp = (L, r, i) => !!i && !i.shut && !i.pd;
const ifUp = (L, r, i) => lineUp(L, r, i) && i.ip != null;
function peerIf(L, rn, ifn) { const o = linkOf(L, rn, ifn); if (!o) return null; const [b, j] = split(o), R = L.R[b]; return R && R.ifs[j] ? { r: R, i: R.ifs[j] } : null; }
// Taille maximale : celle du paquet IP sur l'interface, et celle du paquet étiqueté (« mpls mtu », sinon la même)
const ifMtu = i => i.mtu || 1500, mplsMtu = i => i.mmtu || ifMtu(i);
const hostsOn = (L, rn, ifn) => (L.spec.hosts || []).filter(h => h.r === rn && h.ifn === ifn);
// Un hôte répond si sa passerelle est bien l'adresse de l'interface du routeur
const hostOk = (L, r, h) => { const i = r.ifs[h.ifn]; return ifUp(L, r, i) && n2ip(i.ip) === h.gw; };

// ================================================================ listes d'accès
const wcHit = (x, ip) => ((ip ^ x.ip) & ~x.wc) >>> 0 === 0;
const aclEnt = (acl, p) => acl.e.find(x => (x.proto === 'ip' || x.proto === p.proto) && wcHit(x.s, p.src) && wcHit(x.d, p.dst) && (x.sp == null || x.sp === p.sp) && (x.dp == null || x.dp === p.dp)) || null;
function aclPass(r, name, p) { const acl = name && r.acl[name]; if (!acl || !acl.e.length) return true; const x = aclEnt(acl, p); if (x && p.cnt) x.hits = (x.hits || 0) + p.cnt; return !!x && x.act === 'permit'; }
// ================================================================ tables de routage : une par VRF ('' = table globale)
const vrfs = r => ['', ...Object.keys(r.vrf)];
function baseRib(L, r, v) {
  const out = [];
  for (const i of Object.values(r.ifs)) if (i.vrf === v && ifUp(L, r, i)) { out.push({ p: netOf(i.ip, i.mask), m: i.mask, ifn: i.name, code: 'C', ad: 0, met: 0 }); if (i.mask !== FULL) out.push({ p: i.ip, m: FULL, ifn: i.name, code: 'L', ad: 0, met: 0 }); }
  return out;
}
const lpm = (rib, ip) => { let b = null; for (const e of rib || []) if (netOf(ip, e.m) === e.p && (!b || e.m > b.m)) b = e; return b; };
// Routes statiques : next-hop résolu dans la VRF (ou dans la table globale avec « global »), ou interface de sortie imposée, même dans une autre VRF
function addStatics(L, r, v, rib, dyn, glob) {
  const cand = [];
  for (let it = 0; it < 3; it++) for (const s of r.routes) {
    if (s.vrf !== v || cand.some(c => c.s === s)) continue;
    let ifn = s.ifn;
    if (ifn === 'Nu0') { cand.push({ s, p: s.p, m: s.m, nh: null, ifn, code: 'S', ad: s.ad, met: 0 }); continue; }
    if (ifn) { const i = r.ifs[ifn]; if (!ifUp(L, r, i)) continue; if (s.nh != null && netOf(s.nh, i.mask) !== netOf(i.ip, i.mask)) continue; }
    else { const e = lpm(s.glob ? glob : [...rib, ...cand, ...dyn], s.nh); if (!e || (e.p === s.p && e.m === s.m) || e.ifn === 'Nu0') continue; if (Object.values(r.ifs).some(i => i.ip === s.nh && i.vrf === (s.glob ? '' : v))) continue; ifn = e.ifn; cand.push({ s, p: s.p, m: s.m, nh: s.nh, via: e.code === 'C' ? s.nh : e.via ?? e.nh ?? s.nh, ifn, auto: true, code: 'S', ad: s.ad, met: 0 }); continue; }
    cand.push({ s, p: s.p, m: s.m, nh: s.nh, via: s.nh, ifn, code: 'S', ad: s.ad, met: 0 });
  }
  return cand;
}
function mergeRib(base, cand) { const g = new Map(); for (const c of cand) { if (base.some(b => b.p === c.p && b.m === c.m)) continue; const k = c.p + '/' + c.m, o = g.get(k); if (!o || c.ad < o[0].ad || (c.ad === o[0].ad && c.met < o[0].met && c.code[0] === 'O')) g.set(k, [c]); else if (c.ad === o[0].ad && c.met === o[0].met) o.push(c); } return [...base, ...[...g.values()].flat()].sort((a, b) => a.p - b.p || a.m - b.m); }
const ribOf = (L, rn, v) => (L.c.rib[rn] || {})[v || ''] || [];
// Prochain saut : { ifn, gw }
function nextHop(L, rn, v, dst) { const e = lpm(ribOf(L, rn, v), dst); if (!e || e.ifn === 'Nu0') return null; return { e, ifn: e.ifn, gw: e.code === 'C' || e.via == null ? dst : e.via }; }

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
    for (const e of ribOf(L, r.name, '')) { if (e.code === 'L' || e.code === 'B' || e.m === 0 || e.ifn === 'Nu0') continue; const k = pk(e.p, e.m); if (!lib[k]) lib[k] = { p: e.p, m: e.m, loc: e.code === 'C' ? (r.mpls.xnull ? 'exp' : 'imp') : labFor(L, r, 'g|' + k) }; }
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
  p = { proto: 'icmp', len: 100, ...p }; const hops = []; let cur = rn, stack = []; v = v || '';
  for (let t = 0; t < 24; t++) {
    const r = L.R[cur], bad = why => ({ ok: false, why, hops, at: cur, vrf: v, stack }), H = hops[hops.length - 1]; let g = null;
    if (!stack.length && inIf && !aclPass(r, r.ifs[inIf].acg, p)) return bad('A');
    if (stack[0] === 0) { stack = stack.slice(1); if (!stack.length) v = ''; }
    if (stack.length) {
      const f = (L.c.lfib[cur] || {})[stack[0]]; if (!f) return bad('L'); cntLab(L, cur, stack[0], p);
      if (f.k === 'v') { if (stack.length > 1) return bad('L'); stack = []; v = f.vrf; if (H) H.vrf = v; if (!f.agg) { g = { ifn: f.ifn, gw: f.nh }; if (H) H.ip = r.ifs[f.ifn].ip; } else if (H) { const q = nextHop(L, cur, v, p.dst); if (q && r.ifs[q.ifn]) H.ip = r.ifs[q.ifn].ip; } }
      else { const q = f.paths[0]; if (!q) return bad('L'); if (q.out == null) { if (stack.length > 1) return bad('N'); stack = []; } else if (q.out === 'imp') stack = stack.slice(1); else stack = [q.out === 'exp' ? 0 : q.out, ...stack.slice(1)]; g = { ifn: q.ifn, gw: q.nh }; }
    }
    if (!g) {
      const o = Object.values(r.ifs).find(i => i.vrf === v && i.ip === p.dst && ifUp(L, r, i)); if (o) return { ok: true, hops, end: { r: cur, vrf: v } };
      g = nextHop(L, cur, v, p.dst); if (!g) return bad('U');
      if (g.e.vpn) { // route VPN : label du VPN dessous, label de transport dessus
        const e = lpm(ribOf(L, cur, ''), g.e.nh); if (!e || e.m === 0 || e.via == null) return bad('U'); const o2 = outOf(L, cur, e); if (o2 == null) return bad('N');
        stack = o2 === 'imp' ? [g.e.vpn.lab] : [o2 === 'exp' ? 0 : o2, g.e.vpn.lab]; g = { ifn: e.ifn, gw: e.via };
      } else if (v === '' && g.e.via != null) { const o2 = outOf(L, cur, g.e); if (o2 != null && o2 !== 'imp') stack = [o2 === 'exp' ? 0 : o2]; }
    }
    const i = r.ifs[g.ifn]; if (!ifUp(L, r, i)) return bad('.');
    if (!stack.length) {
      if (inIf && !aclPass(r, i.acgOut, p)) return bad('A');
      const h = hostsOn(L, cur, g.ifn).find(x => ip2n(x.ip) === p.dst); if (h) return hostOk(L, r, h) ? { ok: true, hops: [...hops, { r: h.n, ip: p.dst, vrf: '', lab: [] }], end: { r: cur, vrf: i.vrf, host: h, ifn: g.ifn } } : bad('.');
    }
    const big = p.len + 4 * stack.length > (stack.length ? mplsMtu(i) : ifMtu(i)); if (big && p.df) return bad('M'); // sans le bit DF, le routeur fragmente
    const nx = peerIf(L, cur, g.ifn); if (!nx || !ifUp(L, nx.r, nx.i) || nx.i.ip !== g.gw) return bad('.');
    cur = nx.r.name; inIf = nx.i.name; v = nx.i.vrf; hops.push({ r: cur, ip: nx.i.ip, vrf: v, lab: stack.slice(), ifn: inIf });
  }
  return { ok: false, why: '.', hops, loop: true, at: cur, vrf: v, stack };
}


// ================================================================ OSPFv2 : cœur de l'opérateur, et un processus par VRF côté client
function osIf(r, i) { // { p: processus, area } si OSPF est actif sur l'interface
  if (i.ip == null) return null; if (i.os.pid != null) { const p = r.ospf[i.os.pid]; return p && p.vrf === i.vrf ? { p, area: i.os.area } : null; }
  for (const p of Object.values(r.ospf)) if (p.vrf === i.vrf) { const n = p.nets.slice().sort((a, b) => bits(a.wc) - bits(b.wc)).find(x => wcHit({ ip: x.p, wc: x.wc }, i.ip)); if (n) return { p, area: n.area }; }
  return null;
}
const osPass = (p, ifn) => p.passDef ? !p.act.includes(ifn) : p.pass.includes(ifn);
const osBase = i => i.os.cost ?? (isLo(i.name) ? 1 : Math.max(1, Math.floor(100000 / (i.bw || 1000000))));
// « mpls ldp sync » : tant que la session LDP du lien n'est pas montée, OSPF l'annonce au coût maximal
const osCost = (L, r, i) => { const o = osIf(r, i); return o && o.p.sync && !i.vrf && ldpIf(r, i) && !isLo(i.name) && !(L.c && L.c.ldp.ses.some(s => s.a === r.name && s.ok && s.ifs.includes(i.name))) ? 65535 : osBase(i); };
const osType = i => isLo(i.name) ? (i.os.net === 'p2p' ? 'POINT_TO_POINT' : 'LOOPBACK') : i.os.net === 'p2p' ? 'POINT_TO_POINT' : 'BROADCAST';
const osHello = i => i.os.hello ?? 10, osDead = i => i.os.dead ?? osHello(i) * 4;
function osRid(L, r, p) { if (p.rid != null) return p.rid; let lo = null, any = null; for (const i of Object.values(r.ifs)) if (i.vrf === p.vrf && i.ip != null && !i.shut) { if (isLo(i.name)) lo = Math.max(lo ?? 0, i.ip); else any = Math.max(any ?? 0, i.ip); } return lo ?? any ?? 0; }
const domOf = p => p.dom || `0.0.${p.pid >> 8 & 255}.${p.pid & 255}`;
function osAdj(L) {
  const out = [];
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) {
    const o = osIf(r, i); if (!o || isLo(i.name) || !ifUp(L, r, i) || osPass(o.p, i.name)) continue; const q = peerIf(L, r.name, i.name);
    if (!q || !ifUp(L, q.r, q.i)) continue; const u = osIf(q.r, q.i); if (!u || osPass(u.p, q.i.name)) continue;
    const pkt = s => ({ src: s.ip, dst: ip2n('224.0.0.5'), proto: 'ospf' }); if (!aclPass(r, i.acg, pkt(q.i)) || !aclPass(q.r, q.i.acg, pkt(i))) continue;
    if (String(o.area) !== String(u.area) || osHello(i) !== osHello(q.i) || osDead(i) !== osDead(q.i)) continue;
    if (osType(i) === 'BROADCAST' && (i.mask !== q.i.mask || netOf(i.ip, i.mask) !== netOf(q.i.ip, q.i.mask))) continue;
    const ra = osRid(L, r, o.p), rb = osRid(L, q.r, u.p); if (ra === rb) continue;
    out.push({ a: r.name, ai: i.name, pid: o.p.pid, b: q.r.name, bi: q.i.name, bpid: u.p.pid, area: o.area, rid: rb, ip: q.i.ip, st: ifMtu(i) === ifMtu(q.i) ? 'FULL' : ifMtu(i) < ifMtu(q.i) ? 'EXSTART' : 'EXCHANGE', use: osType(i) === osType(q.i) && ifMtu(i) === ifMtu(q.i), cost: osCost(L, r, i) });
  }
  return out;
}
function osRoutes(L, r, p, adj) { // SPF, puis réseaux annoncés par chaque nœud atteint
  const id = (rn, pid) => rn + '|' + pid, D = { [id(r.name, p.pid)]: { d: 0, via: [] } }, done = new Set(), out = [];
  const myAreas = new Set(Object.values(r.ifs).map(i => osIf(r, i)).filter(o => o && o.p === p).map(o => String(o.area)));
  for (;;) {
    const k = Object.keys(D).filter(x => !done.has(x)).sort((a, b) => D[a].d - D[b].d)[0]; if (!k) break; done.add(k); const n = D[k];
    for (const e of adj) if (id(e.a, e.pid) === k && e.use) { const t = id(e.b, e.bpid), d = n.d + e.cost, via = n.via.length ? n.via : [{ ifn: e.ai, nh: e.ip }]; if (!D[t] || d < D[t].d) D[t] = { d, via }; else if (d === D[t].d && !done.has(t)) D[t].via = [...D[t].via, ...via]; }
  }
  const cf = (e, x) => x.sub || e.m === len2mask(e.p >>> 31 === 0 ? 8 : e.p >>> 30 === 2 ? 16 : 24);
  for (const [k, n] of Object.entries(D)) {
    if (!n.via.length) continue; const [rn, pid] = k.split('|'), R = L.R[rn], P = R.ospf[pid];
    const add = (pfx, m, met, code) => { for (const v of n.via) out.push({ p: netOf(pfx, m), m, nh: v.nh, via: v.nh, ifn: v.ifn, code, ad: 110, met }); };
    for (const i of Object.values(R.ifs)) { const o = osIf(R, i); if (!o || o.p !== P || !ifUp(L, R, i)) continue; add(i.ip, osType(i) === 'LOOPBACK' ? FULL : i.mask, n.d + osCost(L, R, i), myAreas.has(String(o.area)) ? 'O' : 'O IA'); }
    for (const e of ribOf(L, rn, P.vrf)) {
      if (e.m && ((P.red.static && e.code === 'S' && cf(e, P.red.static)) || (P.red.connected && e.code === 'C' && !osIf(R, R.ifs[e.ifn]) && cf(e, P.red.connected)))) add(e.p, e.m, 20, 'O E2');
      // Superbackbone MPLS VPN : même domaine OSPF, la route repart en inter-area ; sinon, en externe. Un PE ignore ces annonces (bit DN).
      if (e.m && P.red.bgp && e.code === 'B' && (e.ad === 20 || e.vpn) && cf(e, P.red.bgp) && !(p.vrf && !p.lite)) { const same = e.osp && e.osp.dom === domOf(P) && e.osp.t === 'O'; add(e.p, e.m, same ? n.d + (e.met || 0) : e.met || 1, same ? 'O IA' : 'O E2'); }
    }
    if (P.defO && (P.defO === 'always' || ribOf(L, rn, P.vrf).some(e => e.m === 0 && e.code[0] !== 'O'))) add(0, 0, 1, 'O*E2');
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


// ================================================================ BGP : IPv4 (table globale et par VRF) et VPNv4
const bRid = (L, r) => { if (r.bgp && r.bgp.rid != null) return r.bgp.rid; const g = Object.values(r.ifs).filter(i => !i.vrf && i.ip != null && !i.shut), lo = g.filter(i => isLo(i.name)); const l = (lo.length ? lo : g).map(i => i.ip); return l.length ? Math.max(...l) : 0; };
const nbOf = (r, v) => !r.bgp ? {} : v ? (r.bgp.vrf[v] || { nb: {} }).nb : r.bgp.nb;
const isRR = r => !!r.bgp && Object.values(r.bgp.nb).some(n => n.v4.act && n.v4.rrc);
const vpnVrf = (r, v) => r.vrf[v] && r.vrf[v].rd && r.vrf[v].af4;
function srcOf(L, r, v, n, ip) { if (n.src) { const i = r.ifs[n.src]; return ifUp(L, r, i) && i.vrf === v ? i.ip : null; } const g = nextHop(L, r.name, v, ip); return g && r.ifs[g.ifn] ? r.ifs[g.ifn].ip : null; }
function sessions(L) {
  const S = [];
  for (const r of Object.values(L.R)) if (r.bgp) for (const v of ['', ...Object.keys(r.bgp.vrf)]) for (const [x, n] of Object.entries(nbOf(r, v))) {
    const ip = ip2n(x), s = { a: r.name, v, ip: x, n, st: 'Idle', why: null }; S.push(s); if (n.as == null) { s.why = 'cfg'; continue; } if (n.shut) { s.why = 'shut'; s.st = 'Idle (Admin)'; continue; } if (!n.a4 && !(n.v4.act && !v)) { s.why = 'af'; continue; }
    const g = nextHop(L, r.name, v, ip), src = srcOf(L, r, v, n, ip), e = n.as !== r.bgp.as; if (!g || src == null) { s.why = 'route'; continue; } if (e && !n.mh && g.e.code !== 'C') { s.why = 'direct'; continue; }
    s.src = src; s.st = 'Active'; const w = walk(L, r.name, v, { src, dst: ip, proto: 'tcp', sp: 40001, dp: 179 }); if (!w.ok || w.end.host) { s.why = 'path'; continue; }
    const b = L.R[w.end.r], bv = w.end.vrf, m = nbOf(b, bv)[n2ip(src)]; if (!m) { s.why = 'peer'; continue; } if (m.shut || (!m.a4 && !(m.v4.act && !bv))) { s.why = 'peer'; continue; }
    if (srcOf(L, b, bv, m, src) !== ip) { s.why = 'src'; continue; } if (n.as !== b.bgp.as || m.as !== r.bgp.as) { s.why = 'as'; s.st = 'Idle'; continue; } if ((n.pw || '') !== (m.pw || '')) { s.why = 'pw'; continue; }
    if (!walk(L, b.name, bv, { src: ip, dst: src, proto: 'tcp', sp: 179, dp: 40001 }).ok) { s.why = 'path'; continue; }
    Object.assign(s, { st: 'Established', b: b.name, bv, m, peer: n2ip(src), ebgp: e, uni: !!n.a4 && !!m.a4, vpn: !v && !bv && n.v4.act && m.v4.act });
  }
  return S;
}
// Meilleur chemin : renvoie [plus petit que 0 si a gagne, motif]
const ORD = { i: 0, e: 1, '?': 2 };
function better(a, b) { return b.w - a.w || b.lp - a.lp || (b.local ? 1 : 0) - (a.local ? 1 : 0) || a.as.length - b.as.length || ORD[a.o] - ORD[b.o] || (a.as[0] === b.as[0] ? (a.med || 0) - (b.med || 0) : 0) || (b.ebgp ? 1 : 0) - (a.ebgp ? 1 : 0) || (a.igp || 0) - (b.igp || 0) || (a.orig || a.prid || 0) - (b.orig || b.prid || 0) || (a.cl || []).length - (b.cl || []).length || ip2n(a.from || '0.0.0.0') - ip2n(b.from || '0.0.0.0'); }
function originate(L, r, v) {
  const af = v ? r.bgp.vrf[v] : r.bgp; if (!af) return []; const rib = ribOf(L, r.name, v), out = [], O = new Map();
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
  const up = S.filter(s => s.st === 'Established');
  const igp = (r, nh) => { const e = lpm(ribOf(L, r.name, ''), nh); return e && e.m ? e.met : null; };
  for (let it = 0; it < 12; it++) {
    adv = []; inl = {};
    for (const r of Rs) { const l = inl[r.name] = []; for (const v of Object.keys(r.vrf)) if (vpnVrf(r, v) && Object.values(r.bgp.nb).some(n => n.v4.act)) for (const [k, t] of Object.entries((tab[r.name] || {})[v] || {})) { const q = t.best; if (!q || !(q.local || q.ebgp) || q.imp) continue; l.push({ lab: labFor(L, r, `v|${v}|${k}`), vrf: v, p: q.p, m: q.m, key: k, agg: !!q.conn, nh: q.conn ? null : q.via ?? q.nh, ifn: q.conn ? q.ifn : q.ifn || (nextHop(L, r.name, v, q.nh) || {}).ifn }); } inl[r.name] = l.filter(x => x.agg || x.ifn); }
    for (const s of up) {
      const r = L.R[s.a], me = bRid(L, r), own = r.bgp.as; if (s.uni) for (const t of Object.values((tab[s.a] || {})[s.v] || {})) {
        const q = t.best; if (!q || q.from === s.ip || (!s.ebgp && !q.local && !q.ebgp && !q.imp)) continue; const as = s.ebgp ? [own, ...(s.n.aso ? q.as.map(z => z === s.n.as ? own : z) : q.as)] : q.as;
        adv.push({ s, f: 'uni', x: { p: q.p, m: q.m, as, o: q.o, med: s.ebgp && !q.local ? null : q.med, lp: s.ebgp ? 100 : q.lp, nh: s.ebgp || s.n.nhs || q.local ? ip2n(s.peer) : q.nh, prid: me, osp: null } });
      }
      if (!s.vpn) continue;
      for (const l of inl[s.a]) { const q = tab[s.a][l.vrf][l.key].best, V = r.vrf[l.vrf]; adv.push({ s, f: 'vpn', x: { rd: V.rd, p: q.p, m: q.m, as: q.as, o: q.o, med: q.med ?? 0, lp: q.lp, nh: ip2n(s.peer), lab: l.lab, rt: s.n.v4.ext === 'none' ? [] : V.exp.slice(), osp: s.n.v4.ext === 'none' ? null : q.osp || null, prid: me } }); }
      if (isRR(r)) { const g = {}; for (const q of vpnIn[s.a] || []) { const k = q.rd + '|' + pk(q.p, q.m); if (!g[k] || better(q, g[k]) < 0) g[k] = q; } for (const q of Object.values(g)) if (q.from !== s.ip && (s.n.v4.rrc || q.client)) adv.push({ s, f: 'vpn', x: { ...q, orig: q.orig || q.prid, cl: [me, ...(q.cl || [])], prid: me, from: undefined, rt: s.n.v4.ext === 'none' ? [] : q.rt } }); }
    }
    const nt = {}; vpnIn = {}; deny = {};
    for (const r of Rs) {
      const T = nt[r.name] = {}, me = bRid(L, r), mine = Object.keys(r.vrf).filter(v => vpnVrf(r, v)), rr = isRR(r), imps = new Set(mine.flatMap(v => r.vrf[v].imp)); vpnIn[r.name] = []; deny[r.name] = [];
      const inb = adv.filter(a => a.s.b === r.name);
      for (const a of inb) if (a.f === 'vpn') { const q = { ...a.x, from: a.s.peer, w: 0, client: a.s.m.v4.rrc, igp: igp(r, a.x.nh), ebgp: false }; q.valid = q.igp != null; if (q.orig === me || (q.cl || []).includes(me)) continue; if (rr || q.rt.some(t => imps.has(t))) vpnIn[r.name].push(q); else deny[r.name].push(q); }
      for (const v of ['', ...Object.keys(r.vrf)]) {
        if (v && !r.vrf[v].af4) continue; const l = originate(L, r, v);
        for (const a of inb) if (a.f === 'uni' && a.s.bv === v) { const n = a.s.m; if (a.s.ebgp && a.x.as.filter(z => z === r.bgp.as).length > n.aai) { (deny[r.name]).push({ ...a.x, loop: true, from: a.s.peer }); continue; } const g = nextHop(L, r.name, v, a.x.nh); l.push({ ...a.x, from: a.s.peer, w: 0, ebgp: a.s.ebgp, valid: !!g && !g.e.vpn, igp: g ? g.e.met : 0, ifn: g ? g.ifn : null, via: g ? g.gw : null }); }
        if (v && vpnVrf(r, v)) { const I = r.vrf[v].imp; for (const q of vpnIn[r.name]) if (q.rt.some(t => I.includes(t))) l.push({ ...q, imp: q.rd, ebgp: false }); for (const u of mine) if (u !== v && r.vrf[u].exp.some(t => I.includes(t))) for (const t of Object.values((tab[r.name] || {})[u] || {})) { const q = t.best; if (q && !q.imp) l.push({ ...q, imp: r.vrf[u].rd, lvrf: u, rt: r.vrf[u].exp.slice() }); } }
        const g = T[v] = {}; for (const q of l) (g[pk(q.p, q.m)] ||= { list: [] }).list.push(q); for (const t of Object.values(g)) t.best = t.list.filter(q => q.valid).sort(better)[0] || null;
      }
    }
    const s2 = JSON.stringify([nt, inl], (k, x) => k === 's' ? undefined : x); tab = nt; if (s2 === sig) break; sig = s2;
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
  linkState(L); const C = L.c = { rib: {}, adj: [], ldp: { disc: [], ses: [], rid: {} }, lib: {}, lfib: {}, inl: {}, tab: {}, ses: [], adv: [], vpnIn: {}, deny: {} }, Rs = Object.values(L.R); let sig = '';
  for (let pass = 0; pass < 24; pass++) {
    const nr = {}; for (const r of Rs) { nr[r.name] = {}; for (const v of vrfs(r)) { const b = baseRib(L, r, v), dyn = []; for (const p of Object.values(r.ospf)) if (p.vrf === v) dyn.push(...osRoutes(L, r, p, C.adj)); if (r.bgp) dyn.push(...bgpRib(L, r, v)); nr[r.name][v] = mergeRib(b, [...addStatics(L, r, v, b, dyn, v === '' ? b : nr[r.name]['']), ...dyn]); } }
    C.rib = nr; C.adj = osAdj(L); ldpRun(L); buildLabels(L); bgpRun(L); buildLabels(L);
    const s2 = JSON.stringify([nr, C.adj.map(a => a.a + a.ai + a.cost + a.st), C.ldp.ses.map(s => s.a + s.b + s.ok), C.ses.map(s => s.a + s.ip + s.st), C.inl]); if (s2 === sig) break; sig = s2;
  }
  logs(L);
}
const split2 = k => { const i = k.indexOf('|'); return [k.slice(0, i), k.slice(i + 1)]; };
const LDPWHY = { hello: 'Discovery Hello Hold Timer expired', route: 'TCP connection closed by peer', tcp: 'Session KeepAlive Timer expired', pw: 'TCP connection closed by peer', rid: 'TCP connection closed by peer' };
function logs(L) {
  const C = L.c, st = L.st, ifs = {}, adj = {}, ldp = {}, bgp = {}, now = Date.now();
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) ifs[r.name + '|' + i.name] = i.shut ? 'a' : i.pd ? 'd' : 'u';
  for (const a of C.adj) if (a.st === 'FULL') adj[a.a + '|' + a.ai] = { rid: a.rid, pid: a.pid }; for (const s of C.ldp.ses) if (s.ok) ldp[s.a + '|' + s.b] = s.rid; for (const s of C.ses) if (s.st === 'Established') bgp[s.a + '|' + s.v + '|' + s.ip] = 1;
  for (const [k, v] of Object.entries(ifs)) { const o = st.ifs[k]; if (o === v) continue; const [rn, ifn] = split2(k), n = longIf(ifn); st.t['if' + k] = now; if (o == null) continue; if (!isLo(ifn)) emit(L, rn, v === 'a' ? `%LINK-5-CHANGED: Interface ${n}, changed state to administratively down` : `%LINK-3-UPDOWN: Interface ${n}, changed state to ${v === 'd' ? 'down' : 'up'}`); if ((v === 'u') !== (o === 'u')) emit(L, rn, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to ${v === 'u' ? 'up' : 'down'}`); }
  const live = (rn, ifn) => { const r = L.R[rn]; return r && ifUp(L, r, r.ifs[ifn]); };
  for (const [k, a] of Object.entries(st.adj)) if (!adj[k]) { const [rn, ifn] = split2(k); emit(L, rn, `%OSPF-5-ADJCHG: Process ${a.pid}, Nbr ${n2ip(a.rid)} on ${longIf(ifn)} from FULL to DOWN, Neighbor Down: ${live(rn, ifn) ? 'Dead timer expired' : 'Interface down or detached'}`); }
  for (const [k, a] of Object.entries(adj)) if (!st.adj[k]) { st.t['ad' + k] = now; const [rn, ifn] = split2(k); emit(L, rn, `%OSPF-5-ADJCHG: Process ${a.pid}, Nbr ${n2ip(a.rid)} on ${longIf(ifn)} from LOADING to FULL, Loading Done`); }
  for (const [k, x] of Object.entries(st.ldp)) if (ldp[k] !== x) { const [a, b] = split2(k), s = C.ldp.ses.find(z => z.a === a && z.b === b); emit(L, a, `%LDP-5-NBRCHG: LDP Neighbor ${n2ip(x)}:0 (${hash(b) % 7 + 1}) is DOWN (${s ? LDPWHY[s.why] || 'TCP connection closed by peer' : 'Discovery Hello Hold Timer expired'})`); }
  for (const [k, x] of Object.entries(ldp)) if (st.ldp[k] !== x) { st.t['ldp' + k] = now; const [a, b] = split2(k); emit(L, a, `%LDP-5-NBRCHG: LDP Neighbor ${n2ip(x)}:0 (${hash(b) % 7 + 1}) is UP`); }
  const bn = k => { const p = k.split('|'); return [p[0], `neighbor ${p[2]} ${p[1] ? `vpn vrf ${p[1]} ` : ''}`]; };
  for (const k of Object.keys(st.bgp)) if (!bgp[k]) { const [a, t] = bn(k); emit(L, a, `%BGP-5-ADJCHANGE: ${t}Down ${C.ses.some(s => k === s.a + '|' + s.v + '|' + s.ip) ? 'Peer closed the session' : 'Neighbor deleted'}`); }
  for (const k of Object.keys(bgp)) if (!st.bgp[k]) { st.t['bg' + k] = now; const [a, t] = bn(k); emit(L, a, `%BGP-5-ADJCHANGE: ${t}Up `); }
  for (const s of C.ldp.ses) if (s.why === 'pw' && st.t['pw' + s.a + s.b] !== 1) { st.t['pw' + s.a + s.b] = 1; badAuth(L, s); } else if (s.ok) delete st.t['pw' + s.a + s.b];
  for (const r of Object.values(L.R)) { const d = (C.deny[r.name] || []).map(q => (q.loop ? 'L' : 'R') + (q.rd || '') + pk(q.p, q.m) + q.from).join(); if (r.dbg.bgpv && d && st.deny[r.name] !== d) dbgDeny(L, r.name); st.deny[r.name] = d; }
  const sv = JSON.stringify([C.inl, Object.keys(bgp)]); const h = hash(sv); if (st.vh !== h) { st.vh = h; st.ver += 2; }
  Object.assign(st, { ifs, adj, ldp, bgp });
}
// Mot de passe LDP : c'est TCP qui refuse, avec un message différent selon que le résumé manque ou qu'il est faux
function badAuth(L, s) { const [hi, lo] = s.me > s.rid ? [s.a, s.b] : [s.b, s.a]; if (s.a !== lo) return; const ph = L.R[hi].mpls.pw[n2ip(s.me)], a = n2ip(s.rid), b = n2ip(s.me); if (L.R[lo].mpls.pw[a]) emit(L, lo, `%TCP-6-BADAUTH: ${ph ? 'Invalid' : 'No'} MD5 digest from ${a}(${40000 + hash(hi) % 9999}) to ${b}(646) tableid - 0`); }
// debug bgp vpnv4 unicast updates : une route VPN sans route target voulu est refusée à l'entrée
function dbgDeny(L, rn) { const say = x => emit(L, rn, x); for (const q of L.c.deny[rn] || []) { const a = q.as.length ? q.as.join(' ') : ''; if (q.loop) { say(`BGP(0): ${q.from} rcv UPDATE about ${pk(q.p, q.m)} -- DENIED due to: AS-PATH contains our own AS;`); continue; } say(`BGP(4): ${q.from} rcvd UPDATE w/ attr: nexthop ${n2ip(q.nh)}, origin ${q.o}, localpref ${q.lp}, metric ${q.med || 0}${a ? ', merged path ' + a + ', AS_PATH ' : ''}${q.rt.length ? ', extended community ' + q.rt.map(t => 'RT:' + t).join(' ') : ''}`); say(`BGP(4): ${q.from} rcvd ${q.rd}:${pk(q.p, q.m)}, label ${q.lab} -- DENIED due to:  extended community not supported;`); } }

// ================================================================ ping, aller et retour
function srcFor(L, rn, v, dst) { const g = nextHop(L, rn, v, dst); if (!g) return null; const r = L.R[rn]; if (g.e.vpn || (g.ifn && r.ifs[g.ifn].vrf !== v)) { const i = Object.values(r.ifs).find(x => x.vrf === v && ifUp(L, r, x)); return i ? i.ip : null; } return r.ifs[g.ifn].ip; }
function back(L, w, p) { const e = w.end; return e.host ? walk(L, e.r, L.R[e.r].ifs[e.ifn].vrf, p, null) : walk(L, e.r, e.vrf, p); }
function ping(L, rn, v, dst, src, x = {}) {
  if (src == null) { src = srcFor(L, rn, v, dst); if (src == null) return 'U'; }
  const w = walk(L, rn, v, { src, dst, ...x }); if (!w.ok) return w.why === 'M' ? 'M' : w.why === 'A' ? (w.at === rn ? '.' : 'U') : w.why === 'U' ? (w.at === rn ? '.' : walk(L, w.at, w.vrf, { src: dst, dst: src }).ok ? 'U' : '.') : '.';
  return back(L, w, { src: dst, dst: src, ...x }).ok ? '!' : '.';
}
function hostPing(L, name, dst, x = {}) {
  const h = (L.spec.hosts || []).find(z => z.n === name), d = (L.spec.hosts || []).find(z => z.n === dst); if (!h) return false; const r = L.R[h.r]; if (!hostOk(L, r, h)) return false;
  const src = ip2n(h.ip), to = d ? ip2n(d.ip) : ip2n(dst), w = walk(L, h.r, r.ifs[h.ifn].vrf, { src, dst: to, ...x }, h.ifn); if (!w.ok || (d && (!w.end.host || w.end.host.n !== d.n))) return false;
  const b = back(L, w, { src: to, dst: src, ...x }); return b.ok && !!b.end.host && b.end.host.n === h.n;
}

// ================================================================ running-config
const adT = x => x.wc === FULL ? 'any' : x.wc === 0 ? 'host ' + n2ip(x.ip) : `${n2ip(x.ip)} ${n2ip(x.wc)}`;
const PN = { 53: 'domain', 123: 'ntp', 80: 'www', 23: 'telnet', 179: 'bgp' };
const aclText = x => `${x.act} ${x.proto} ${adT(x.s)}${x.sp != null ? ' eq ' + (PN[x.sp] || x.sp) : ''} ${adT(x.d)}${x.dp != null ? ' eq ' + (PN[x.dp] || x.dp) : ''}`;
function ifText(r, i) {
  const o = ['interface ' + longIf(i.name)]; if (i.desc) o.push(' description ' + i.desc); if (i.bw) o.push(' bandwidth ' + i.bw); if (i.mtu) o.push(' mtu ' + i.mtu); if (i.vrf) o.push(' vrf forwarding ' + i.vrf);
  o.push(i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address'); if (i.acg) o.push(` ip access-group ${i.acg} in`); if (i.acgOut) o.push(` ip access-group ${i.acgOut} out`);
  const s = i.os; if (s.net) o.push(' ip ospf network ' + (s.net === 'p2p' ? 'point-to-point' : 'broadcast')); if (s.hello) o.push(' ip ospf hello-interval ' + s.hello); if (s.dead) o.push(' ip ospf dead-interval ' + s.dead); if (s.pid != null) o.push(` ip ospf ${s.pid} area ${s.area}`); if (s.cost) o.push(' ip ospf cost ' + s.cost);
  if (i.shut) o.push(' shutdown'); if (i.mp) o.push(' mpls ip'); if (i.mmtu) o.push(' mpls mtu ' + i.mmtu); return o;
}
const redT = (k, x) => k === 'ospf' ? `redistribute ospf ${x.pid}${x.ext ? ' match internal external 1 external 2' : ''}` : 'redistribute ' + k;
function bgpText(r) {
  const b = r.bgp, o = [`router bgp ${b.as}`]; if (b.rid != null) o.push(' bgp router-id ' + n2ip(b.rid)); o.push(' bgp log-neighbor-changes'); if (!b.a4) o.push(' no bgp default ipv4-unicast');
  const N = Object.entries(b.nb).filter(([, n]) => n.as != null).sort((x, y) => ip2n(x[0]) - ip2n(y[0])), ses = (p, x, n) => [`${p}neighbor ${x} remote-as ${n.as}`, ...(n.desc ? [`${p}neighbor ${x} description ${n.desc}`] : []), ...(n.pw ? [`${p}neighbor ${x} password ${n.pw}`] : []), ...(n.shut ? [`${p}neighbor ${x} shutdown`] : []), ...(n.mh ? [`${p}neighbor ${x} ebgp-multihop 255`] : []), ...(n.src ? [`${p}neighbor ${x} update-source ${longIf(n.src)}`] : [])];
  const pol = (p, x, n) => [...(n.aso ? [`${p}neighbor ${x} as-override`] : []), ...(n.nhs ? [`${p}neighbor ${x} next-hop-self`] : []), ...(n.aai ? [`${p}neighbor ${x} allowas-in ${n.aai}`] : [])];
  const src = (p, a) => [...a.nets.map(n => `${p}network ${n2ip(n.p)} mask ${n2ip(n.m)}`), ...Object.entries(a.red).map(([k, x]) => p + redT(k, x)), ...(a.defO ? [p + 'default-information originate'] : [])];
  for (const [x, n] of N) o.push(...ses(' ', x, n)); const fam = N.some(([, n]) => n.v4.act) || Object.keys(b.vrf).length || !b.a4;
  if (!fam) { o.splice(3 - (b.rid == null), 0, ...src(' ', b)); for (const [x, n] of N) { o.push(...pol(' ', x, n)); if (!n.a4) o.push(` no neighbor ${x} activate`); } return [...o, '!']; }
  o.push(' !', ' address-family ipv4', ...src('  ', b), ...N.flatMap(([x, n]) => [`  ${n.a4 ? '' : 'no '}neighbor ${x} activate`, ...pol('  ', x, n)]), ' exit-address-family');
  if (N.some(([, n]) => n.v4.act)) o.push(' !', ' address-family vpnv4', ...N.filter(([, n]) => n.v4.act).flatMap(([x, n]) => [`  neighbor ${x} activate`, ...(n.v4.ext === 'none' ? [] : [`  neighbor ${x} send-community ${n.v4.ext === 'both' ? 'both' : 'extended'}`]), ...(n.v4.rrc ? [`  neighbor ${x} route-reflector-client`] : [])]), ' exit-address-family');
  for (const [v, a] of Object.entries(b.vrf)) o.push(' !', ` address-family ipv4 vrf ${v}`, ...src('  ', a), ...Object.entries(a.nb).filter(([, n]) => n.as != null).flatMap(([x, n]) => [...ses('  ', x, n), `  ${n.a4 ? '' : 'no '}neighbor ${x} activate`, ...pol('  ', x, n)]), ' exit-address-family'); return [...o, '!'];
}
function vrfText(n, v) { return v.old ? ['ip vrf ' + n, ...(v.desc ? [' description ' + v.desc] : []), ...(v.rd ? [' rd ' + v.rd] : []), ...v.exp.map(t => ' route-target export ' + t), ...v.imp.map(t => ' route-target import ' + t), '!'] : ['vrf definition ' + n, ...(v.desc ? [' description ' + v.desc] : []), ...(v.rd ? [' rd ' + v.rd] : []), ' !', ...(v.af4 ? [' address-family ipv4', ...v.exp.map(t => '  route-target export ' + t), ...v.imp.map(t => '  route-target import ' + t), ' exit-address-family'] : []), '!']; }
function ospfText(p) { return [`router ospf ${p.pid}${p.vrf ? ' vrf ' + p.vrf : ''}`, ...(p.dom ? [' domain-id ' + p.dom] : []), ...(p.rid != null ? [' router-id ' + n2ip(p.rid)] : []), ...(p.lite ? [' capability vrf-lite'] : []), ...Object.entries(p.red).map(([k, x]) => ` redistribute ${k}${k === 'bgp' ? ' ' + x.as : ''}${x.sub ? ' subnets' : ''}`), ...(p.passDef ? [' passive-interface default', ...p.act.map(x => ' no passive-interface ' + longIf(x))] : p.pass.map(x => ' passive-interface ' + longIf(x))), ...p.nets.map(n => ` network ${n2ip(n.p)} ${n2ip(n.wc)} area ${n.area}`), ...(p.defO ? [' default-information originate' + (p.defO === 'always' ? ' always' : '')] : []), ...(p.sync ? [' mpls ldp sync'] : []), ...(p.auto != null ? [' mpls ldp autoconfig' + (p.auto === 'all' ? '' : ' area ' + p.auto)] : []), '!']; }
const ifRank = n => isLo(n) ? 0 : 2;
function runText(r) {
  const o = ['!', 'version 17.12', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', '!', 'hostname ' + r.host, '!'], M = r.mpls;
  for (const [n, v] of Object.entries(r.vrf)) o.push(...vrfText(n, v)); if (!M.ip) o.push('no mpls ip'); if (M.min !== 16 || M.max !== 1048575) o.push(`mpls label range ${M.min} ${M.max}`); if (M.ttl === 'none') o.push('no mpls ip propagate-ttl'); if (M.ttl === 'local') o.push('no mpls ip propagate-ttl forwarded'); if (M.xnull) o.push('mpls ldp explicit-null'); for (const [x, w] of Object.entries(M.pw)) o.push(`mpls ldp neighbor ${x} password ${w}`); o.push('!');
  for (const n of Object.keys(r.ifs).sort((a, b) => ifRank(a) - ifRank(b) || ifOrder(a, b))) o.push(...ifText(r, r.ifs[n]), '!');
  for (const p of Object.values(r.ospf)) o.push(...ospfText(p)); if (r.bgp) o.push(...bgpText(r));
  for (const s of r.routes) o.push(`ip route ${s.vrf ? 'vrf ' + s.vrf + ' ' : ''}${n2ip(s.p)} ${n2ip(s.m)}${s.ifn ? ' ' + longIf(s.ifn) : ''}${s.nh != null ? ' ' + n2ip(s.nh) : ''}${s.ad !== 1 ? ' ' + s.ad : ''}${s.glob ? ' global' : ''}${s.name ? ' name ' + s.name : ''}`); if (r.routes.length) o.push('!');
  for (const [n, a] of Object.entries(r.acl)) o.push('ip access-list extended ' + n, ...a.e.map(x => ` ${x.seq} ${aclText(x)}`), '!'); if (M.rid) o.push(`mpls ldp router-id ${longIf(M.rid)}${M.force ? ' force' : ''}`, '!'); o.push('end'); return o.join('\n');
}
const saved = r => r.startup === runText(r);

// ================================================================ API des objectifs : c(L, api)
const labIn = (L, rn, k) => { const b = (L.c.lib[rn] || {})[k]; return b ? b.loc : null; };
const api = {
  ip2n, n2ip, pk, R: (L, rn) => L.R[rn], ifc: (L, rn, ifn) => (L.R[rn] || { ifs: {} }).ifs[ifn] || null,
  addr: (L, rn, ifn, cidr, vrf) => { const i = L.R[rn].ifs[ifn]; return !!i && i.ip != null && `${n2ip(i.ip)}/${bits(i.mask)}` === cidr && (vrf == null || i.vrf === vrf); },
  full: (L, rn, ifn) => L.c.adj.some(a => a.a === rn && a.ai === ifn && a.st === 'FULL'), rib: (L, rn, v, pfx) => ribOf(L, rn, v).find(e => pk(e.p, e.m) === pfx) || null, table: (L, rn, v) => ribOf(L, rn, v),
  ldp: (L, a, b) => L.c.ldp.ses.some(s => s.a === a && s.b === b && s.ok), ldpRid: (L, rn) => L.c.ldp.rid[rn] == null ? null : n2ip(L.c.ldp.rid[rn]),
  bgp: (L, rn, ip, v = '') => L.c.ses.find(s => s.a === rn && s.ip === ip && s.v === v && s.st === 'Established') || null,
  tab: (L, rn, v, pfx) => (((L.c.tab[rn] || {})[v] || {})[pfx] || {}).best || null, vpnIn: (L, rn) => L.c.vpnIn[rn] || [],
  // Label sortant du routeur rn vers le préfixe : un numéro, 'imp' (pop) ou null
  out: (L, rn, pfx) => outOf(L, rn, ribOf(L, rn, '').find(e => pk(e.p, e.m) === pfx)), labIn,
  lsp: (L, rn, pfx) => { const w = lspWalk(L, rn, pfx); return w.ok; },
  ping: (L, rn, v, dst, src) => ping(L, rn, v, ip2n(dst), src ? ip2n(src) : null) === '!', host: (L, a, b) => hostPing(L, a, b), saved: (L, ...rs) => rs.every(r => saved(L.R[r])),
  walk: (L, rn, v, src, dst) => walk(L, rn, v, { src: ip2n(src), dst: ip2n(dst) }), rt: (L, rn, v) => ({ imp: (L.R[rn].vrf[v] || { imp: [] }).imp, exp: (L.R[rn].vrf[v] || { exp: [] }).exp }),
  ran: (L, rn, re) => (L.R[rn] ? L.R[rn].ev : []).some(x => re.test(x)),
};
// Suit le LSP comme « traceroute mpls ipv4 » : chaque saut doit avoir un label sortant ou l'implicit null du dernier
function lspWalk(L, rn, pfx) {
  let e = ribOf(L, rn, '').find(x => pk(x.p, x.m) === pfx && x.code !== 'L'); if (!e) return { ok: false, code: 'Q', hops: [] }; let cur = rn, out = outOf(L, rn, e); if (e.via == null || out == null) return { ok: false, code: 'Q', hops: [], start: { ip: e.ifn && L.R[rn].ifs[e.ifn].ip, out, mtu: e.ifn && L.R[rn].ifs[e.ifn] ? mplsMtu(L.R[rn].ifs[e.ifn]) : 1500 } };
  const start = { ip: L.R[rn].ifs[e.ifn].ip, out, mtu: mplsMtu(L.R[rn].ifs[e.ifn]) }, hops = []; for (let t = 0; t < 20; t++) {
    const nx = peerIf(L, cur, e.ifn); if (!nx || nx.i.ip !== e.via) return { ok: false, code: '.', hops, start }; cur = nx.r.name; if (out === 'imp' || out === 'exp') { hops.push({ r: cur, ip: nx.i.ip, code: '!' }); return { ok: true, hops, start }; }
    const f = (L.c.lfib[cur] || {})[out]; if (!f || f.k !== 'g' || !f.paths[0]) { hops.push({ r: cur, ip: nx.i.ip, code: 'N' }); return { ok: false, code: 'N', hops, start }; } e = { ...f.paths[0], via: f.paths[0].nh }; out = e.out; hops.push({ r: cur, ip: nx.i.ip, out, mtu: mplsMtu(nx.r.ifs[e.ifn]), code: out == null ? 'B' : 'L' }); if (out == null) return { ok: false, code: 'B', hops, start };
  } return { ok: false, code: '.', hops, start };
}
Object.assign(NS, { ip2n, n2ip, bits, validMask, len2mask, netOf, pk, pad, lpad, hash, hms, normIf, longIf, isLo, ifOrder, ifRank, clone, FULL, mkIf, mkOspf, mkBgp, mkBvrf, mkNb, createLab, snapshot, restore, emit, lineUp, ifUp, peerIf, ifMtu, mplsMtu, hostsOn, hostOk, aclEnt, aclText, lpm, ribOf, nextHop, vrfs, walk, lspWalk, outOf, labFor, labIn, remotes, osIf, osPass, osCost, osType, osHello, osDead, osRid, domOf, ldpIf, ldpOn, bRid, nbOf, isRR, better, compute, badAuth, dbgDeny, ping, hostPing, srcFor, back, ifText, vrfText, ospfText, bgpText, runText, saved, api });
})(typeof window !== 'undefined' ? window : globalThis);

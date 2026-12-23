/* Uptime — cours ENCOR « Virtualisation, VRF et tunnels » : modèle pur (sans DOM) d'un réseau de routeurs Cisco IOS XE 17.
   Interfaces physiques, sous-interfaces 802.1Q, loopbacks et tunnels ; une table de routage par VRF ; routes statiques
   (y compris les fuites entre VRF) ; OSPFv2 par VRF ; tunnels GRE (clé, keepalive, MTU, récursion) ; IKEv2 et IPsec
   (GRE protégé et VTI, VRF de transport) ; listes d'accès ; hôtes de test ; acheminement paquet par paquet.
   compute(L) recalcule tout jusqu'au point fixe. L'état persistant tient dans L.R et L.st (JSON pur).
   L'interpréteur de commandes vit dans engine.js. */
(function (G) {
'use strict';
const NS = G.XVRT = G.XVRT || {};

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
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['tunnel', 'Tu', 'Tunnel'], ['loopback', 'Lo', 'Loopback'], ['null', 'Nu', 'Null']];
function normIf(t) { const m = /^([a-z]+)\s*(\d+(?:\/\d+)*(?:\.\d+)?)$/i.exec(String(t).trim()); if (!m) return null; const k = m[1].toLowerCase(), h = IFT.filter(x => x[0].startsWith(k) || x[1].toLowerCase() === k); if (h.length !== 1 || (m[2].includes('.') && h[0][1] !== 'Gi')) return null; return h[0][1] + m[2]; }
const longIf = n => { const x = IFT.find(i => String(n).startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const isTu = n => n.startsWith('Tu'), isLo = n => n.startsWith('Lo'), isSub = n => n.includes('.'), baseOf = n => n.split('.')[0];
const ifOrder = (a, b) => { const k = x => { const m = /^(\D+)([\d/]+)(?:\.(\d+))?$/.exec(x); return [IFT.findIndex(i => i[1] === m[1]) === 0 ? 0 : m[1] === 'Lo' ? 1 : 2, ...m[2].split('/').map(Number), m[3] ? +m[3] : -1]; }, A = k(a), B = k(b); for (let i = 0; i < Math.max(A.length, B.length); i++) if ((A[i] ?? -1) !== (B[i] ?? -1)) return (A[i] ?? -1) - (B[i] ?? -1); return 0; };

// ================================================================ fabrique de l'état
const mkTun = () => ({ src: null, dst: null, mode: 'gre', key: null, vrf: '', prot: null, pmtud: false });
function mkIf(name) { return { name, ip: null, mask: null, shut: false, pd: false, desc: '', vrf: '', vlan: null, acg: null, acgOut: null, mtu: null, mss: null, bw: null, ka: null, tun: isTu(name) ? mkTun() : null, os: { pid: null, area: null, cost: null, net: null, hello: null, dead: null, mtuIgn: false } }; }
const mkOspf = (pid, vrf) => ({ pid, vrf, rid: null, nets: [], pass: [], passDef: false, act: [], defO: null, red: {} });
function mkR(name) { return { name, host: name, vrf: {}, ifs: {}, routes: [], ospf: {}, acl: {}, prop: {}, pol: {}, kr: {}, prof: {}, tset: {}, ipsp: {}, isa: {}, isk: [], log: [], out: [], dbg: {}, startup: null, init: null }; }
const freshSt = () => ({ up: {}, t: {}, cnt: {}, ifs: {}, adj: {}, sa: {}, why: {}, rec: {}, gap: {} });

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
  if (!o || o.v !== 1 || !o.R) throw new Error('instantané encvirt incompatible');
  const L = { spec, R: o.R, st: Object.assign(freshSt(), o.st), quiet: false, mute: true, c: null };
  for (const r of Object.values(L.R)) r.out = [];
  compute(L); L.mute = false; return L;
}
function emit(L, rn, line) { const r = L.R[rn]; if (L.quiet || !r) return; const s = stamp() + line; r.log.push(s); if (r.log.length > 200) r.log.shift(); if (!L.mute) r.out.push(s); }

// ================================================================ état des interfaces et voisin de niveau 2
const linkOf = (L, rn, base) => { const k = rn + ':' + base; for (const [a, b] of L.spec.links || []) { if (a === k) return b; if (b === k) return a; } return null; };
const split = k => { const i = k.indexOf(':'); return [k.slice(0, i), k.slice(i + 1)]; };
function linkState(L) { // un lien direct coupé d'un côté fait tomber l'interface d'en face ; une sous-interface suit son interface physique
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) if (!isTu(i.name) && !isLo(i.name) && !isSub(i.name)) { const o = linkOf(L, r.name, i.name); i.pd = false; if (o) { const [b, j] = split(o), x = L.R[b] && L.R[b].ifs[j]; i.pd = !x || x.shut; } }
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) if (isSub(i.name)) { const p = r.ifs[baseOf(i.name)]; i.pd = !p || p.shut || p.pd; }
}
const lineUp = (L, r, i) => !!i && !i.shut && !i.pd && (!i.tun || !!(L.c && L.c.tun[r.name + '|' + i.name] && L.c.tun[r.name + '|' + i.name].up));
const ifUp = (L, r, i) => lineUp(L, r, i) && i.ip != null;
// Interface d'en face sur le même câble, avec le même étiquetage 802.1Q
function peerIf(L, rn, ifn) {
  const o = linkOf(L, rn, baseOf(ifn)); if (!o) return null; const [b, j] = split(o), R = L.R[b]; if (!R) return null; const me = L.R[rn].ifs[ifn];
  const x = isSub(ifn) ? Object.values(R.ifs).find(z => isSub(z.name) && baseOf(z.name) === j && z.vlan === me.vlan && me.vlan != null) : R.ifs[j];
  return x ? { r: R, i: x } : null;
}
const hostsOn = (L, rn, ifn) => (L.spec.hosts || []).filter(h => h.r === rn && h.ifn === ifn);
// Un hôte répond si son réseau et sa passerelle correspondent à l'interface du routeur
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
    if (ifn) { const i = r.ifs[ifn]; if (!ifUp(L, r, i)) continue; if (s.nh != null && !isTu(ifn) && netOf(s.nh, i.mask) !== netOf(i.ip, i.mask)) continue; }
    else { const e = lpm(s.glob ? glob : [...rib, ...cand, ...dyn], s.nh); if (!e || (e.p === s.p && e.m === s.m) || e.ifn === 'Nu0') continue; if (Object.values(r.ifs).some(i => i.ip === s.nh && i.vrf === (s.glob ? '' : v))) continue; ifn = e.ifn; cand.push({ s, p: s.p, m: s.m, nh: s.nh, via: e.code === 'C' ? s.nh : e.via ?? e.nh ?? s.nh, ifn, auto: true, code: 'S', ad: s.ad, met: 0 }); continue; }
    cand.push({ s, p: s.p, m: s.m, nh: s.nh, via: s.nh, ifn, code: 'S', ad: s.ad, met: 0 });
  }
  return cand;
}
function mergeRib(base, cand) { const g = new Map(); for (const c of cand) { if (base.some(b => b.p === c.p && b.m === c.m)) continue; const k = c.p + '/' + c.m, o = g.get(k); if (!o || c.ad < o[0].ad || (c.ad === o[0].ad && c.met < o[0].met && c.code[0] === 'O')) g.set(k, [c]); else if (c.ad === o[0].ad && c.met === o[0].met) o.push(c); } return [...base, ...[...g.values()].flat()].sort((a, b) => a.p - b.p || a.m - b.m); }
const ribOf = (L, rn, v) => (L.c.rib[rn] || {})[v || ''] || [];
// Prochain saut : { ifn, gw }
function nextHop(L, rn, v, dst) { const e = lpm(ribOf(L, rn, v), dst); if (!e || e.ifn === 'Nu0') return null; return { e, ifn: e.ifn, gw: e.code === 'C' || e.via == null ? dst : e.via }; }

// ================================================================ tailles : MTU d'un tunnel selon son encapsulation
// ESP avec un en-tête IP externe de 20 octets : SPI et séquence (8), IV, bourrage, 2 octets de fin, contrôle d'intégrité.
function espRoom(t, mtu = 1500) { const g = /gcm/.test(t.enc), iv = g ? 8 : 16, icv = g ? 16 : /sha512/.test(t.int || '') ? 32 : /sha384/.test(t.int || '') ? 24 : /sha256/.test(t.int || '') ? 16 : 12, blk = g ? 4 : 16; return Math.floor((mtu - 28 - iv - icv) / blk) * blk - 2; }
function tunMtu(r, i) {
  const t = i.tun, k = t.key != null ? 4 : 0, pf = t.prot && r.ipsp[t.prot], ts = pf && (r.tset[pf.tset] || (pf.tset == null ? null : null));
  if (!t.prot || !ts) return t.mode === 'ipsec' ? 1438 : 1476 - k;
  if (t.mode === 'ipsec') return espRoom(ts);
  return espRoom(ts) - (ts.mode === 'transport' ? 4 : 24) - k;
}
const ipMtu = (r, i) => i.mtu ?? (i.tun ? tunMtu(r, i) : 1500);

// ================================================================ acheminement, paquet par paquet
// p : { src, dst, proto, sp, dp, len, df, cnt }. Résultat : { ok, why, hops, end: { r, vrf, host } }
// why : 'U' pas de route, '.' silence, 'A' liste d'accès, 'M' trop gros avec DF
function walk(L, rn, v, p, inIf = null, depth = 0) {
  p = { proto: 'icmp', len: 100, ...p }; const hops = []; let cur = rn; v = v || '';
  for (let t = 0; t < 16; t++) {
    const r = L.R[cur], bad = why => ({ ok: false, why, hops, at: cur, vrf: v });
    if (inIf && !aclPass(r, r.ifs[inIf].acg, p)) return bad('A');
    if (Object.values(r.ifs).some(i => i.vrf === v && i.ip === p.dst && ifUp(L, r, i))) return { ok: true, hops, end: { r: cur, vrf: v } };
    const g = nextHop(L, cur, v, p.dst); if (!g) return bad('U');
    const i = r.ifs[g.ifn]; if (!ifUp(L, r, i)) return bad('.');
    if (p.df && p.len > ipMtu(r, i)) return { ...bad('M'), mtu: ipMtu(r, i) };
    if (inIf && !aclPass(r, i.acgOut, p)) return bad('A');
    const h = hostsOn(L, cur, g.ifn).find(x => ip2n(x.ip) === p.dst); if (h) return hostOk(L, r, h) ? { ok: true, hops: [...hops, { r: h.n, ip: p.dst, vrf: '' }], end: { r: cur, vrf: i.vrf, host: h, ifn: g.ifn } } : bad('.');
    let nx;
    if (i.tun) { if (depth > 2) return bad('.'); nx = tunTx(L, cur, i, p, depth); if (!nx.r) return bad('.'); }
    else { nx = peerIf(L, cur, g.ifn); if (!nx || !ifUp(L, nx.r, nx.i) || nx.i.ip !== g.gw) return bad('.'); }
    cur = nx.r.name; inIf = nx.i.name; v = nx.i.vrf; hops.push({ r: cur, ip: nx.i.ip, vrf: v });
  }
  return { ok: false, why: '.', hops, loop: true };
}
const tunSrc = (r, i) => { const t = i.tun; if (t.src == null) return null; if (typeof t.src === 'number') { const x = Object.values(r.ifs).find(z => z.ip === t.src && z.vrf === t.vrf); return x ? { i: x, ip: x.ip } : null; } const x = r.ifs[t.src]; return x && x.ip != null ? { i: x, ip: x.ip } : null; };
const bump = (L, rn, ifn, k, n) => { if (!n) return; const c = L.st.cnt[rn + '|' + ifn] ||= { enc: 0, dec: 0 }; c[k] += n; };
// Le tunnel d'en face qui acceptera nos paquets : mêmes adresses croisées, même VRF de transport, même mode, même clé
function tunMate(L, rn, i, proto, cnt, depth = 0) {
  const r = L.R[rn], s = tunSrc(r, i), t = i.tun; if (!s || t.dst == null) return { why: 'cfg' };
  const w = walk(L, rn, t.vrf, { src: s.ip, dst: t.dst, proto, sp: proto === 'udp' ? 500 : null, dp: proto === 'udp' ? 500 : null, len: 124, cnt }, null, depth + 1);
  if (!w.ok || w.end.host) return { why: w.why === 'A' ? 'acl' : 'path', w };
  const b = L.R[w.end.r]; let why = 'none';
  for (const j of Object.values(b.ifs)) { if (!j.tun || j.shut) continue; const z = tunSrc(b, j); if (!z || z.ip !== t.dst || j.tun.dst !== s.ip || j.tun.vrf !== w.end.vrf) continue; if (j.tun.mode !== t.mode || !!j.tun.prot !== !!t.prot) { why = 'mode'; continue; } if (j.tun.key !== t.key) { why = 'key'; continue; } return { r: b, i: j }; }
  return { why, b };
}
function tunTx(L, rn, i, p, depth) {
  const prot = !!i.tun.prot; bump(L, rn, i.name, 'enc', p.cnt);
  const m = tunMate(L, rn, i, prot ? 'esp' : 'gre', p.cnt, depth); if (!m.r || !lineUp(L, m.r, m.i)) return { why: m.why };
  bump(L, m.r.name, m.i.name, 'dec', p.cnt); return m;
}

// ================================================================ IKEv2 et IPsec
const AEAD = e => /gcm/.test(e);
const DEFPROP = { name: 'default', enc: ['aes-cbc-256'], int: ['sha512', 'sha384'], prf: ['sha512', 'sha384'], grp: ['19', '14', '21'] };
const DHN = { 1: '768_MODP', 2: '1024_MODP', 5: '1536_MODP', 14: '2048_MODP', 15: '3072_MODP', 16: '4096_MODP', 19: '256_ECP', 20: '384_ECP', 21: '521_ECP', 24: '2048_256_MODP' };
const propOk = p => p && p.enc.length && p.grp.length && (p.enc.some(AEAD) ? p.prf.length : p.int.length);
// Une politique sans « match fvrf » ne vaut que pour la table globale ; faute de politique applicable, IOS retombe sur la politique par défaut
function propsFor(r, fv) { const ps = Object.values(r.pol).filter(p => p.fvrf === '*' || (p.fvrf || '') === fv).flatMap(p => p.props.map(n => r.prop[n]).filter(propOk)); return ps.length ? ps : [DEFPROP]; }
function choose(A, B) { for (const a of A) for (const b of B) { const enc = a.enc.find(e => b.enc.includes(e)), grp = a.grp.find(g => b.grp.includes(g)); if (!enc || !grp) continue; const pa = a.prf.length ? a.prf : a.int, pb = b.prf.length ? b.prf : b.int, prf = pa.find(x => pb.includes(x)); if (!prf) continue; if (AEAD(enc)) return { enc, int: null, prf, grp }; const int = a.int.find(x => b.int.includes(x)); if (int) return { enc, int, prf, grp }; } return null; }
const pskOf = (r, krn, ip) => { const k = r.kr[krn]; if (!k) return null; const p = Object.values(k).find(x => x.addr != null && netOf(ip, x.mask) === netOf(x.addr, x.mask) && x.psk); return p ? p.psk : null; };
// Négociation vue du routeur rn : { ok, ch } ou { stage, code, why } (why : phrase en français, code : libellé court)
function nego(L, rn, i) {
  const r = L.R[rn], t = i.tun, s = tunSrc(r, i), E = (stage, code, why, dbg) => ({ ok: false, stage, code, why, dbg });
  const pf = r.ipsp[t.prot]; if (!pf) return E('cfg', 'noprof', `le profil IPsec ${t.prot} n'existe pas`);
  if (!s || t.dst == null) return E('cfg', 'cfg', 'source ou destination du tunnel absente');
  const m = tunMate(L, rn, i, 'udp', 0); const me = n2ip(s.ip), pe = n2ip(t.dst);
  if (!m.r) { if (m.why === 'mode') return E('child', 'mode', 'les deux extrémités n\'ont pas le même mode de tunnel', 'Received NOTIFY payload: TS_UNACCEPTABLE'); return E('timeout', m.why === 'acl' ? 'acl' : 'path', m.why === 'acl' ? 'une liste d\'accès bloque UDP 500' : 'le pair ne répond pas sur UDP 500', 'Maximum number of retransmissions reached'); }
  const b = m.r, u = m.i.tun, pb = b.ipsp[u.prot]; if (!pb) return E('timeout', 'peer', 'le pair n\'a pas de profil IPsec', 'Maximum number of retransmissions reached');
  const back = tunMate(L, b.name, m.i, 'udp', 0); if (!back.r) return E('timeout', back.why === 'acl' ? 'acl' : 'path', 'les réponses du pair ne reviennent pas', 'Maximum number of retransmissions reached');
  if (!pf.prof && !pb.prof) { const v = negoV1(r, b, t, u, s.ip, E); return v.ok ? childSa(r, b, pf, pb, E) || { ok: true, v1: true, ch: v.ch, peer: b.name, pif: m.i.name, me, pe, fv: t.vrf, ts: r.tset[pf.tset], pfs: pf.pfs, prof: null } : v; }
  if (!pf.prof !== !pb.prof) return E('timeout', 'version', 'un côté parle IKEv1 et l\'autre IKEv2', 'Maximum number of retransmissions reached');
  const ka = r.prof[pf.prof], kb = b.prof[pb.prof];
  if (!ka) return E('cfg', 'noike', 'le profil IPsec n\'appelle aucun profil IKEv2 existant', 'Failed to locate an item in the database');
  if (!kb) return E('auth', 'peer', 'le pair n\'a pas de profil IKEv2', 'Received NOTIFY payload: AUTHENTICATION_FAILED');
  const ch = choose(propsFor(r, t.vrf), propsFor(b, u.vrf)); if (!ch) return E('init', 'prop', 'aucune proposition IKEv2 commune', 'Received NOTIFY payload: NO_PROPOSAL_CHOSEN');
  const side = (R, P, fv, peer, mine) => {
    if (P.fvrf !== '*' && (P.fvrf || '') !== fv) return ['fvrf', `le profil IKEv2 de ${R.name} ne correspond pas à la VRF de transport`, 'Failed to locate an item in the database'];
    if (!P.match.some(x => netOf(peer, x.mask) === netOf(x.ip, x.mask))) return ['id', `le profil IKEv2 de ${R.name} n'accepte pas l'identité ${n2ip(peer)}`, 'Failed to locate an item in the database'];
    if (P.authL !== 'pre-share' || P.authR !== 'pre-share') return ['auth', `méthode d'authentification incomplète dans le profil IKEv2 de ${R.name}`, 'Authentication method not configured'];
    if (pskOf(R, P.kr, peer) == null) return ['key0', `${R.name} n'a aucune clé pour ${n2ip(peer)}`, 'Failed to locate an item in the database']; return null;
  };
  const e1 = side(r, ka, t.vrf, t.dst), e2 = side(b, kb, u.vrf, s.ip), e = e1 || e2; if (e) return E('auth', e[0], e[1], e1 ? e[2] : 'Received NOTIFY payload: AUTHENTICATION_FAILED');
  if (pskOf(r, ka.kr, t.dst) !== pskOf(b, kb.kr, s.ip)) return E('auth', 'psk', 'les clés pré-partagées sont différentes', 'Received NOTIFY payload: AUTHENTICATION_FAILED');
  const ko = childSa(r, b, pf, pb, E); if (ko) return ko;
  // IKEv2 : la première Child SA naît dans IKE_AUTH, sans groupe DH. Un écart de PFS n'apparaît qu'au renouvellement (RFC 7296, 1.2 et 1.3).
  const gap = (pf.pfs || '') !== (pb.pfs || ''), mate = b.name + '|' + m.i.name;
  if (gap && gapDue(L, rn + '|' + i.name)) return { ...E('child', 'pfs', 'la PFS diffère entre les deux profils IPsec : le renouvellement des clés échoue', 'Received NOTIFY payload: NO_PROPOSAL_CHOSEN'), mate };
  return { ok: true, ch, peer: b.name, pif: m.i.name, me, pe, fv: t.vrf, ts: r.tset[pf.tset], pfs: gap ? null : pf.pfs, gap, mate, prof: pf.prof };
}
// Renouvellement des clés ESP, en secondes : un peu avant la fin des 3600 s de vie de l'association
const REKEY = 3500;
const gapDue = (L, k) => L.st.gap[k] != null && Date.now() - L.st.gap[k] >= REKEY * 1000;
// Un tunnel encore monté dont le renouvellement vient d'échouer : l'état est à recalculer
const rekeyDue = L => Object.keys(L.st.gap).some(k => L.c.tun[k] && L.c.tun[k].up && gapDue(L, k));
// Association ESP : mêmes algorithmes et même mode ; en IKEv1, même PFS aussi (null si tout concorde).
// En IKEv2, le mode transport est une demande (USE_TRANSPORT_MODE) que le pair peut décliner ; faute de source sur le répondeur IOS XE, le simulateur refuse.
function childSa(r, b, pf, pb, E) {
  const ta = r.tset[pf.tset], tb = b.tset[pb.tset];
  if (!ta || !tb || ta.enc !== tb.enc || (ta.int || '') !== (tb.int || '')) return E('child', 'tset', 'les transform-sets ne correspondent pas', 'Received NOTIFY payload: NO_PROPOSAL_CHOSEN');
  if (ta.mode !== tb.mode) return E('child', 'tmode', 'les transform-sets n\'ont pas le même mode (simulateur)', 'Received NOTIFY payload: NO_PROPOSAL_CHOSEN\n(simulateur) Un côté est en mode transport, l\'autre en mode tunnel : ici, l\'association est refusée.');
  if (!pf.prof && (pf.pfs || '') !== (pb.pfs || '')) return E('child', 'pfs', 'la PFS diffère entre les deux profils IPsec', 'Received NOTIFY payload: NO_PROPOSAL_CHOSEN');
  return null;
}
// IKEv1 (historique) : première politique ISAKMP commune, puis clé pré-partagée. « crypto isakmp key … address » ne vaut que pour la table globale.
const ISA_DEF = { enc: 'des', hash: 'sha', auth: 'rsa-sig', grp: '1' };
const isaOf = r => Object.entries(r.isa).sort((a, b) => a[0] - b[0]).map(([n, p]) => ({ n, ...ISA_DEF, ...p }));
const iskOf = (r, ip, fv) => { if (fv) return null; const k = r.isk.slice().sort((a, b) => bits(b.mask) - bits(a.mask)).find(x => netOf(ip, x.mask) === netOf(x.addr, x.mask)); return k ? k.key : null; };
function negoV1(r, b, t, u, me, E) {
  const P = isaOf(b), ch = isaOf(r).find(x => P.some(y => x.enc === y.enc && x.hash === y.hash && x.auth === y.auth && x.grp === y.grp));
  if (!ch) return E('init', 'prop', 'aucune politique ISAKMP commune', 'phase 1 SA policy not acceptable!'); if (ch.auth !== 'pre-share') return E('auth', 'auth', 'la politique ISAKMP commune n\'utilise pas de clé pré-partagée', 'No Cert or pre-shared address key.');
  const ka = iskOf(r, t.dst, t.vrf), kb = iskOf(b, me, u.vrf); if (ka == null) return E('auth', 'key0', `${r.name} n'a aucune clé ISAKMP pour ${n2ip(t.dst)}`, `No pre-shared key with ${n2ip(t.dst)}!`); if (ka !== kb) return E('auth', 'psk', 'les clés ISAKMP sont différentes', 'retransmitting phase 1 MM_KEY_EXCH...');
  return { ok: true, ch };
}

// ================================================================ OSPFv2, un processus par VRF
function osIf(r, i) { // { p: processus, area } si OSPF est actif sur l'interface
  if (i.ip == null) return null; if (i.os.pid != null) { const p = r.ospf[i.os.pid]; return p && p.vrf === i.vrf ? { p, area: i.os.area } : null; }
  for (const p of Object.values(r.ospf)) if (p.vrf === i.vrf) { const n = p.nets.slice().sort((a, b) => bits(a.wc) - bits(b.wc)).find(x => wcHit({ ip: x.p, wc: x.wc }, i.ip)); if (n) return { p, area: n.area }; }
  return null;
}
const osPass = (p, ifn) => p.passDef ? !p.act.includes(ifn) : p.pass.includes(ifn);
const osCost = i => i.os.cost ?? (isLo(i.name) ? 1 : i.tun ? Math.floor(100000 / (i.bw || 100)) : Math.max(1, Math.floor(100000 / (i.bw || 1000000))));
const osType = i => isLo(i.name) ? 'LOOPBACK' : i.os.net === 'p2p' ? 'POINT_TO_POINT' : i.os.net === 'bcast' ? 'BROADCAST' : i.tun ? 'POINT_TO_POINT' : 'BROADCAST';
const osHello = i => i.os.hello ?? 10, osDead = i => i.os.dead ?? osHello(i) * 4;
function osRid(L, r, p) { if (p.rid != null) return p.rid; let lo = null, any = null; for (const i of Object.values(r.ifs)) if (i.vrf === p.vrf && i.ip != null && !i.shut) { if (isLo(i.name)) lo = Math.max(lo ?? 0, i.ip); else any = Math.max(any ?? 0, i.ip); } return lo ?? any ?? 0; }
// Voisinages : { a, ai, b, bi, st, why }
function osAdj(L) {
  const out = [];
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) {
    const o = osIf(r, i); if (!o || isLo(i.name) || !ifUp(L, r, i) || osPass(o.p, i.name)) continue;
    let q; if (i.tun) { q = tunMate(L, r.name, i, i.tun.prot ? 'esp' : 'gre', 0); if (q.r) { const z = tunMate(L, q.r.name, q.i, i.tun.prot ? 'esp' : 'gre', 0); if (!z.r || !lineUp(L, q.r, q.i)) q = {}; } } else q = peerIf(L, r.name, i.name);
    if (!q || !q.r || !ifUp(L, q.r, q.i)) continue; const u = osIf(q.r, q.i); if (!u || osPass(u.p, q.i.name)) continue;
    const pkt = (s, d) => ({ src: s.ip, dst: ip2n('224.0.0.5'), proto: 'ospf' }); if (!aclPass(r, i.acg, pkt(q.i)) || !aclPass(q.r, q.i.acg, pkt(i))) continue;
    if (String(o.area) !== String(u.area) || osHello(i) !== osHello(q.i) || osDead(i) !== osDead(q.i)) continue;
    if (osType(i) === 'BROADCAST' && (i.mask !== q.i.mask || netOf(i.ip, i.mask) !== netOf(q.i.ip, q.i.mask))) continue;
    const ra = osRid(L, r, o.p), rb = osRid(L, q.r, u.p); if (ra === rb) continue;
    const ma = ipMtu(r, i), mb = ipMtu(q.r, q.i), st = ma !== mb && !(ma < mb ? i.os.mtuIgn : q.i.os.mtuIgn) ? (ma < mb ? 'EXSTART' : 'EXCHANGE') : 'FULL';
    out.push({ a: r.name, ai: i.name, pid: o.p.pid, b: q.r.name, bi: q.i.name, bpid: u.p.pid, area: o.area, rid: rb, ip: q.i.ip, st, use: st === 'FULL' && osType(i) === osType(q.i), cost: osCost(i) });
  }
  return out;
}
function osRoutes(L, r, p, adj) { // SPF puis réseaux annoncés par chaque nœud atteint
  const id = (rn, pid) => rn + '|' + pid, D = { [id(r.name, p.pid)]: { d: 0, via: [] } }, done = new Set(), out = [];
  const myAreas = new Set(Object.values(r.ifs).map(i => osIf(r, i)).filter(o => o && o.p === p).map(o => String(o.area)));
  for (;;) {
    const k = Object.keys(D).filter(x => !done.has(x)).sort((a, b) => D[a].d - D[b].d)[0]; if (!k) break; done.add(k); const n = D[k];
    for (const e of adj) if (id(e.a, e.pid) === k && e.use) { const t = id(e.b, e.bpid), d = n.d + e.cost, via = n.via.length ? n.via : [{ ifn: e.ai, nh: e.ip }]; if (!D[t] || d < D[t].d) D[t] = { d, via }; else if (d === D[t].d && !done.has(t)) D[t].via = [...D[t].via, ...via]; }
  }
  for (const [k, n] of Object.entries(D)) {
    if (!n.via.length) continue; const [rn, pid] = k.split('|'), R = L.R[rn], P = R.ospf[pid];
    const add = (pfx, m, met, code) => { for (const v of n.via) out.push({ p: netOf(pfx, m), m, nh: v.nh, via: v.nh, ifn: v.ifn, code, ad: 110, met }); };
    for (const i of Object.values(R.ifs)) { const o = osIf(R, i); if (!o || o.p !== P || !ifUp(L, R, i)) continue; add(i.ip, isLo(i.name) && i.os.net !== 'p2p' ? FULL : i.mask, n.d + osCost(i), myAreas.has(String(o.area)) ? 'O' : 'O IA'); }
    for (const e of ribOf(L, rn, P.vrf)) if ((P.red.static && e.code === 'S' && e.m) || (P.red.connected && e.code === 'C' && !osIf(R, R.ifs[e.ifn]))) add(e.p, e.m, 20, 'O E2');
    if (P.defO && (P.defO === 'always' || ribOf(L, rn, P.vrf).some(e => e.m === 0 && e.code[0] !== 'O'))) add(0, 0, 1, 'O*E2');
  }
  const best = new Map(), rank = c => c === 'O' ? 0 : c === 'O IA' ? 1 : 2; for (const e of out) { const k = e.p + '/' + e.m, o = best.get(k); if (!o || rank(e.code) < rank(o[0].code) || (rank(e.code) === rank(o[0].code) && e.met < o[0].met)) best.set(k, [e]); else if (e.met === o[0].met && e.code === o[0].code && !o.some(x => x.nh === e.nh)) o.push(e); }
  return [...best.values()].flat();
}

// ================================================================ calcul complet, jusqu'au point fixe
function compute(L) {
  linkState(L);
  const C = L.c = { rib: {}, tun: {}, adj: [], nego: {}, rec: {} }, Rs = Object.values(L.R); let sig = '';
  for (let pass = 0; pass < 20; pass++) {
    const nr = {};
    for (const r of Rs) { nr[r.name] = {}; for (const v of vrfs(r)) { const b = baseRib(L, r, v), dyn = []; for (const p of Object.values(r.ospf)) if (p.vrf === v) dyn.push(...osRoutes(L, r, p, C.adj)); nr[r.name][v] = mergeRib(b, [...addStatics(L, r, v, b, dyn, v === '' ? b : nr[r.name]['']), ...dyn]); } }
    C.rib = nr;
    // tunnels : source, route vers la destination (jamais par le tunnel lui-même), puis keepalive ou association IPsec
    const nt = {};
    for (const r of Rs) for (const i of Object.values(r.ifs)) if (i.tun) {
      const k = r.name + '|' + i.name, t = i.tun, s = tunSrc(r, i), dn = (why, x = {}) => { nt[k] = { up: false, why, ...x }; };
      if (i.shut) { dn('admin'); continue; } if (t.src == null || t.dst == null) { dn('cfg'); continue; }
      if (!s || !ifUp(L, r, s.i)) { dn('src'); continue; } if (s.i.vrf !== t.vrf) { dn('vrf'); continue; }
      const g = nextHop(L, r.name, t.vrf, t.dst); if (!g) { dn('route'); continue; }
      if (g.ifn === i.name || C.rec[k]) { C.rec[k] = true; dn('rec'); continue; }
      if (t.prot) { const n = nego(L, r.name, i); C.nego[k] = n; if (!n.ok) { dn('sa', { n }); continue; } const m = nego(L, n.peer, L.R[n.peer].ifs[n.pif]); if (!m.ok) { C.nego[k] = m; dn('sa', { n: m }); continue; } nt[k] = { up: true, sa: n }; continue; }
      if (t.mode === 'ipsec') { dn('noprot'); continue; }
      if (i.ka) { const m = tunMate(L, r.name, i, 'gre', 0), z = m.r && tunMate(L, m.r.name, m.i, 'gre', 0); if (!z || !z.r) { dn('ka', { m }); continue; } }
      nt[k] = { up: true };
    }
    C.tun = nt; C.adj = osAdj(L);
    const s2 = JSON.stringify([Object.entries(nt).map(([k, x]) => k + x.up + x.why), C.adj.map(a => a.a + a.ai + a.st), nr]); if (s2 === sig) break; sig = s2;
  }
  logs(L);
}
const OSD = '%OSPF-5-ADJCHG: Process ';
function logs(L) {
  const C = L.c, st = L.st, ifs = {}, adj = {}, sa = {};
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) ifs[r.name + '|' + i.name] = i.shut ? 'a' : i.pd ? 'd' : lineUp(L, r, i) ? 'u' : 'l';
  for (const a of C.adj) adj[a.a + '|' + a.ai] = { st: a.st, rid: a.rid, pid: a.pid };
  for (const [k, t] of Object.entries(C.tun)) if (t.sa) sa[k] = t.sa.pe;
  for (const [k, v] of Object.entries(ifs)) {
    const o = st.ifs[k]; if (o === v) continue; const [rn, ifn] = split2(k), n = longIf(ifn); st.t['if' + k] = Date.now(); if (o == null && v !== 'u') { if (C.rec[k]) rec(k); continue; }
    if (!isLo(ifn) && !isTu(ifn) && !isSub(ifn) && o != null) { if (v === 'a') emit(L, rn, `%LINK-5-CHANGED: Interface ${n}, changed state to administratively down`); else if (o !== 'l') emit(L, rn, `%LINK-3-UPDOWN: Interface ${n}, changed state to ${v === 'd' ? 'down' : 'up'}`); }
    if (C.rec[k] && !st.rec[k]) rec(k);
    if ((v === 'u') !== (o === 'u') && !isSub(ifn)) emit(L, rn, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to ${v === 'u' ? 'up' : 'down'}`);
  }
  function rec(k) { const [rn, ifn] = split2(k); emit(L, rn, `%ADJ-5-PARENT: Midchain parent maintenance for IP midchain out of ${longIf(ifn)} - looped chain attempting to stack`); emit(L, rn, `%TUN-5-RECURDOWN: ${longIf(ifn)} temporarily disabled due to recursive routing`); }
  for (const [k, p] of Object.entries(sa)) if (!st.sa[k]) { st.t['sa' + k] = Date.now(); delete st.cnt[k]; if (L.R[split2(k)[0]].dbg.ike) ikeOk(L, k); emit(L, split2(k)[0], `%CRYPTO-5-SESSION_STATUS: Crypto tunnel is UP  .  Peer ${p}:500       Id: ${p}`); }
  for (const [k, p] of Object.entries(st.sa)) if (!sa[k]) { delete st.cnt[k]; emit(L, split2(k)[0], `%CRYPTO-5-SESSION_STATUS: Crypto tunnel is DOWN. Peer ${p}:500       Id: ${p}`); }
  for (const [k, a] of Object.entries(adj)) { const o = st.adj[k]; if (a.st === 'FULL' && (!o || o.st !== 'FULL')) { st.t['ad' + k] = Date.now(); const [rn, ifn] = split2(k); emit(L, rn, `${OSD}${a.pid}, Nbr ${n2ip(a.rid)} on ${longIf(ifn)} from LOADING to FULL, Loading Done`); } else if (a.st !== 'FULL' && (!o || o.st !== a.st)) st.t['ad' + k] = Date.now(); }
  for (const [k, a] of Object.entries(st.adj)) if (a.st === 'FULL' && (!adj[k] || adj[k].st !== 'FULL')) { const [rn, ifn] = split2(k), i = L.R[rn] && L.R[rn].ifs[ifn]; emit(L, rn, `${OSD}${a.pid}, Nbr ${n2ip(a.rid)} on ${longIf(ifn)} from FULL to DOWN, Neighbor Down: ${i && ifUp(L, L.R[rn], i) ? 'Dead timer expired' : 'Interface down or detached'}`); }
  // debug crypto ikev2 : une trace par échec différent
  for (const [k, n] of Object.entries(C.nego)) { const w = n.ok ? '' : n.stage + n.code; if (!n.ok && st.why[k] !== w && L.R[split2(k)[0]].dbg.ike) ikeKo(L, k); if (!n.ok && st.why[k] !== w && L.R[split2(k)[0]].dbg.isa) isaKo(L, k); st.why[k] = w; }
  // écart de PFS : l'heure où il apparaît fixe celle du renouvellement qui échouera
  for (const k of Object.keys(st.gap)) { const n = C.nego[k]; if (!n || !(n.gap || n.code === 'pfs')) delete st.gap[k]; } for (const [k, n] of Object.entries(C.nego)) if (n.gap) st.gap[k] ??= Date.now();
  st.ifs = ifs; st.adj = adj; st.sa = sa; st.rec = { ...C.rec };
}
function split2(k) { const i = k.indexOf('|'); return [k.slice(0, i), k.slice(i + 1)]; }
const SID = '(SESSION ID = 1,SA ID = 1)';
function ikeHead(L, k) { const [rn, ifn] = split2(k), r = L.R[rn], i = r.ifs[ifn], s = tunSrc(r, i), a = n2ip(s ? s.ip : 0), b = n2ip(i.tun.dst || 0); return { rn, a, b, snd: x => emit(L, rn, `IKEv2:${SID}:Sending Packet [To ${b}:500/From ${a}:500/VRF i0:f${i.tun.vrf ? 1 : 0}] \n${x}`), rcv: x => emit(L, rn, `IKEv2:${SID}:Received Packet [From ${b}:500/To ${a}:500/VRF i0:f${i.tun.vrf ? 1 : 0}] \n${x}`), say: x => emit(L, rn, `IKEv2:${SID}:${x}`), err: x => emit(L, rn, `IKEv2-ERROR:${SID}:: ${x}`) }; }
function ikeOk(L, k) { if (L.c.tun[k].sa.v1) return; const h = ikeHead(L, k); h.snd('IKEv2 IKE_SA_INIT Exchange REQUEST'); h.rcv('IKEv2 IKE_SA_INIT Exchange RESPONSE'); h.say('Verify SA init message'); h.snd('IKEv2 IKE_AUTH Exchange REQUEST'); h.rcv('IKEv2 IKE_AUTH Exchange RESPONSE'); h.say('Verification of peer\'s authenctication data PASSED'); h.say('Session with IKE ID PAIR (' + h.b + ', ' + h.a + ') is UP'); }
function ikeKo(L, k) {
  const n = L.c.nego[k], h = ikeHead(L, k); if (!n || n.ok || !L.R[h.rn].ipsp[L.R[h.rn].ifs[split2(k)[1]].tun.prot]?.prof) return; if (n.stage === 'cfg') { h.err(n.dbg || 'Failed to initiate sa'); return; }
  if (n.code === 'pfs') { h.snd('IKEv2 CREATE_CHILD_SA Exchange REQUEST'); h.rcv('IKEv2 CREATE_CHILD_SA Exchange RESPONSE'); h.err(n.dbg); return; }
  h.snd('IKEv2 IKE_SA_INIT Exchange REQUEST'); if (n.stage === 'timeout') { h.say('Retransmitting packet'); h.err('Maximum number of retransmissions reached'); return; }
  h.rcv('IKEv2 IKE_SA_INIT Exchange RESPONSE'); if (n.stage === 'init') { h.err(n.dbg); return; }
  if (!/Failed to locate|not configured/.test(n.dbg)) { h.snd('IKEv2 IKE_AUTH Exchange REQUEST'); h.rcv('IKEv2 IKE_AUTH Exchange RESPONSE'); if (n.stage === 'child') h.say('Verification of peer\'s authenctication data PASSED'); } h.err(n.dbg);
}

// debug crypto isakmp : l'étape du main mode où la négociation IKEv1 s'arrête
function isaKo(L, k) {
  const n = L.c.nego[k], [rn, ifn] = split2(k), i = L.R[rn].ifs[ifn], pf = L.R[rn].ipsp[i.tun.prot], pe = n2ip(i.tun.dst || 0), say = x => emit(L, rn, 'ISAKMP: (0):' + x); if (!n || n.ok || !pf || pf.prof) return;
  say('beginning Main Mode exchange'); say(`sending packet to ${pe} my_port 500 peer_port 500 (I) MM_NO_STATE`);
  if (n.stage === 'timeout' || n.stage === 'cfg') { say('retransmitting phase 1 MM_NO_STATE...'); return; } if (n.stage === 'init') { say(`Notify has no hash. Rejected.`); say(n.dbg); return; }
  say(`received packet from ${pe} dport 500 sport 500 Global (I) MM_NO_STATE`); if (n.stage === 'auth') { if (n.code === 'psk') say(`sending packet to ${pe} my_port 500 peer_port 500 (I) MM_KEY_EXCH`); say(n.dbg); return; }
  say(`SA has been authenticated with ${pe}`); say('IPSec policy invalidated proposal with error 256'); say('phase 2 SA policy not acceptable!');
}

// ================================================================ ping et traceroute, aller et retour
// Résultat : '!' succès, 'U' pas de route, 'M' trop gros avec DF, '.' silence
function srcFor(L, rn, v, dst) { const g = nextHop(L, rn, v, dst); return g ? L.R[rn].ifs[g.ifn].ip : null; }
function back(L, w, p) { const e = w.end; return e.host ? walk(L, e.r, L.R[e.r].ifs[e.ifn].vrf, p, null) : walk(L, e.r, e.vrf, p); }
function ping(L, rn, v, dst, src, x = {}) {
  if (src == null) { src = srcFor(L, rn, v, dst); if (src == null) return 'U'; }
  const w = walk(L, rn, v, { src, dst, ...x }); if (!w.ok) return w.why === 'A' ? (w.at === rn ? '.' : 'U') : w.why === 'U' && w.at === rn ? '.' : w.why;
  const b = back(L, w, { src: dst, dst: src, ...x }); return b.ok ? '!' : '.';
}
// Depuis un hôte de test, avec la liste d'accès de son interface
function hostPing(L, name, dst, x = {}) {
  const h = (L.spec.hosts || []).find(z => z.n === name), d = (L.spec.hosts || []).find(z => z.n === dst); if (!h) return false; const r = L.R[h.r]; if (!hostOk(L, r, h)) return false;
  const src = ip2n(h.ip), to = d ? ip2n(d.ip) : ip2n(dst), w = walk(L, h.r, r.ifs[h.ifn].vrf, { src, dst: to, ...x }, h.ifn); if (!w.ok || (d && (!w.end.host || w.end.host.n !== d.n))) return false;
  const b = back(L, w, { src: to, dst: src, ...x }); return b.ok && !!b.end.host && b.end.host.n === h.n;
}

// ================================================================ running-config
const adT = x => x.wc === FULL ? 'any' : x.wc === 0 ? 'host ' + n2ip(x.ip) : `${n2ip(x.ip)} ${n2ip(x.wc)}`;
const PN = { 500: 'isakmp', 4500: 'non500-isakmp', 53: 'domain', 123: 'ntp', 80: 'www', 23: 'telnet', 22: '22' };
const aclText = x => `${x.act} ${x.proto} ${adT(x.s)}${x.sp != null ? ' eq ' + (PN[x.sp] || x.sp) : ''} ${adT(x.d)}${x.dp != null ? ' eq ' + (PN[x.dp] || x.dp) : ''}`;
const srcTxt = s => typeof s === 'number' ? n2ip(s) : longIf(s);
const tsetTxt = t => { const m = /^(aes|gcm)-(\d+)$/.exec(t.enc); return m[1] === 'gcm' ? `esp-gcm ${m[2] === '128' ? '' : m[2]}`.trim() : `esp-aes ${m[2] === '128' ? '' : m[2] + ' '}${t.int ? 'esp-' + t.int + '-hmac' : ''}`.trim(); };
function ifText(r, i) {
  const o = ['interface ' + longIf(i.name)]; if (i.desc) o.push(' description ' + i.desc); if (i.bw) o.push(' bandwidth ' + i.bw); if (i.vlan != null) o.push(' encapsulation dot1Q ' + i.vlan); if (i.vrf) o.push(' vrf forwarding ' + i.vrf);
  o.push(i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address'); if (i.acg) o.push(` ip access-group ${i.acg} in`); if (i.acgOut) o.push(` ip access-group ${i.acgOut} out`); if (i.mtu) o.push(' ip mtu ' + i.mtu); if (i.mss) o.push(' ip tcp adjust-mss ' + i.mss);
  const s = i.os; if (s.net) o.push(' ip ospf network ' + (s.net === 'p2p' ? 'point-to-point' : 'broadcast')); if (s.hello) o.push(' ip ospf hello-interval ' + s.hello); if (s.dead) o.push(' ip ospf dead-interval ' + s.dead); if (s.mtuIgn) o.push(' ip ospf mtu-ignore'); if (s.pid != null) o.push(` ip ospf ${s.pid} area ${s.area}`); if (s.cost) o.push(' ip ospf cost ' + s.cost);
  if (i.ka) o.push(` keepalive ${i.ka[0]} ${i.ka[1]}`); const t = i.tun; if (t) { if (t.src != null) o.push(' tunnel source ' + srcTxt(t.src)); if (t.mode === 'ipsec') o.push(' tunnel mode ipsec ipv4'); if (t.dst != null) o.push(' tunnel destination ' + n2ip(t.dst)); if (t.key != null) o.push(' tunnel key ' + t.key); if (t.pmtud) o.push(' tunnel path-mtu-discovery'); if (t.vrf) o.push(' tunnel vrf ' + t.vrf); if (t.prot) o.push(' tunnel protection ipsec profile ' + t.prot); }
  if (i.shut) o.push(' shutdown'); return o;
}
function runText(r) {
  const o = ['!', 'version 17.12', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', '!', 'hostname ' + r.host, '!'];
  for (const [n, v] of Object.entries(r.vrf)) { if (v.old) o.push('ip vrf ' + n, ...(v.desc ? [' description ' + v.desc] : []), ...(v.rd ? [' rd ' + v.rd] : []), '!'); else o.push('vrf definition ' + n, ...(v.desc ? [' description ' + v.desc] : []), ...(v.rd ? [' rd ' + v.rd] : []), ' !', ...(v.af4 ? [' address-family ipv4', ' exit-address-family'] : []), '!'); }
  for (const p of Object.values(r.prop)) o.push(`crypto ikev2 proposal ${p.name} `, ...(p.enc.length ? [' encryption ' + p.enc.join(' ')] : []), ...(p.int.length ? [' integrity ' + p.int.join(' ')] : []), ...(p.prf.length ? [' prf ' + p.prf.join(' ')] : []), ...(p.grp.length ? [' group ' + p.grp.join(' ')] : []), '!');
  for (const [n, p] of Object.entries(r.pol)) o.push(`crypto ikev2 policy ${n} `, ...(p.fvrf ? [' match fvrf ' + (p.fvrf === '*' ? 'any' : p.fvrf)] : []), ...p.props.map(x => ' proposal ' + x), '!');
  for (const [n, k] of Object.entries(r.kr)) o.push('crypto ikev2 keyring ' + n, ...Object.entries(k).flatMap(([pn, p]) => [' peer ' + pn, ...(p.addr != null ? [`  address ${n2ip(p.addr)}${p.mask !== FULL ? ' ' + n2ip(p.mask) : ''}`] : []), ...(p.psk ? ['  pre-shared-key ' + p.psk] : []), ' !']), '!');
  for (const [n, p] of Object.entries(r.prof)) o.push('crypto ikev2 profile ' + n, ...(p.fvrf ? [' match fvrf ' + (p.fvrf === '*' ? 'any' : p.fvrf)] : []), ...p.match.map(m => ` match identity remote address ${n2ip(m.ip)} ${n2ip(m.mask)} `), ...(p.authR ? [' authentication remote ' + p.authR] : []), ...(p.authL ? [' authentication local ' + p.authL] : []), ...(p.kr ? [' keyring local ' + p.kr] : []), ...(p.dpd ? [` dpd ${p.dpd.join(' ')}`] : []), '!');
  for (const p of isaOf(r)) o.push('crypto isakmp policy ' + p.n, ` encryption ${p.enc}`, ...(p.hash !== 'sha' ? [' hash ' + p.hash] : []), ...(p.auth !== 'rsa-sig' ? [' authentication ' + p.auth] : []), ...(p.grp !== '1' ? [' group ' + p.grp] : []));
  for (const k of r.isk) o.push(`crypto isakmp key ${k.key} address ${n2ip(k.addr)}${k.mask !== FULL ? ' ' + n2ip(k.mask) : ''}`);
  if (Object.keys(r.isa).length) o.push('!');
  for (const [n, t] of Object.entries(r.tset)) o.push(`crypto ipsec transform-set ${n} ${tsetTxt(t)} `, ' mode ' + t.mode, '!');
  for (const [n, p] of Object.entries(r.ipsp)) o.push('crypto ipsec profile ' + n, ...(p.tset ? [` set transform-set ${p.tset} `] : []), ...(p.pfs ? [' set pfs group' + p.pfs] : []), ...(p.prof ? [' set ikev2-profile ' + p.prof] : []), '!');
  for (const n of Object.keys(r.ifs).sort((a, b) => ifRank(a) - ifRank(b) || ifOrder(a, b))) o.push(...ifText(r, r.ifs[n]), '!');
  for (const p of Object.values(r.ospf)) o.push(`router ospf ${p.pid}${p.vrf ? ' vrf ' + p.vrf : ''}`, ...(p.rid != null ? [' router-id ' + n2ip(p.rid)] : []), ...Object.keys(p.red).map(k => ` redistribute ${k}`), ...(p.passDef ? [' passive-interface default', ...p.act.map(x => ' no passive-interface ' + longIf(x))] : p.pass.map(x => ' passive-interface ' + longIf(x))), ...p.nets.map(n => ` network ${n2ip(n.p)} ${n2ip(n.wc)} area ${n.area}`), ...(p.defO ? [' default-information originate' + (p.defO === 'always' ? ' always' : '')] : []), '!');
  for (const s of r.routes) o.push(`ip route ${s.vrf ? 'vrf ' + s.vrf + ' ' : ''}${n2ip(s.p)} ${n2ip(s.m)}${s.ifn ? ' ' + longIf(s.ifn) : ''}${s.nh != null ? ' ' + n2ip(s.nh) : ''}${s.ad !== 1 ? ' ' + s.ad : ''}${s.glob ? ' global' : ''}${s.name ? ' name ' + s.name : ''}`);
  if (r.routes.length) o.push('!');
  for (const [n, a] of Object.entries(r.acl)) o.push('ip access-list extended ' + n, ...a.e.map(x => ` ${x.seq} ${aclText(x)}`), '!');
  o.push('end'); return o.join('\n');
}
const ifRank = n => isLo(n) ? 0 : isTu(n) ? 1 : 2;
const saved = r => r.startup === runText(r) && r.startup !== r.init;

// ================================================================ API des objectifs : c(L, api)
const api = {
  ip2n, n2ip, pk, R: (L, rn) => L.R[rn], ifc: (L, rn, ifn) => (L.R[rn] || { ifs: {} }).ifs[ifn] || null,
  up: (L, rn, ifn) => lineUp(L, L.R[rn], L.R[rn].ifs[ifn]), tun: (L, rn, ifn) => L.c.tun[rn + '|' + ifn] || null, sa: (L, rn, ifn) => (L.c.tun[rn + '|' + ifn] || {}).sa || null,
  addr: (L, rn, ifn, cidr, vrf) => { const i = L.R[rn].ifs[ifn]; return !!i && i.ip != null && `${n2ip(i.ip)}/${bits(i.mask)}` === cidr && (vrf == null || i.vrf === vrf); },
  full: (L, rn, ifn) => L.c.adj.some(a => a.a === rn && a.ai === ifn && a.st === 'FULL'), adj: (L, rn, ifn) => (L.c.adj.find(a => a.a === rn && a.ai === ifn) || {}).st || null,
  rib: (L, rn, v, pfx) => ribOf(L, rn, v).find(e => pk(e.p, e.m) === pfx) || null, table: (L, rn, v) => ribOf(L, rn, v),
  ping: (L, rn, v, dst, src, x) => ping(L, rn, v, ip2n(dst), src ? ip2n(src) : null, x) === '!',
  host: (L, a, b, x) => hostPing(L, a, b, x), saved: (L, ...rs) => rs.every(r => saved(L.R[r])),
  path: (L, rn, v, src, dst, x = {}) => { const w = walk(L, rn, v, { src: ip2n(src), dst: ip2n(dst), ...x }); return w.ok ? w.hops.map(h => h.r) : []; },
  route: (L, rn, v, dst) => lpm(ribOf(L, rn, v), ip2n(dst)), cnt: (L, rn, ifn) => L.st.cnt[rn + '|' + ifn] || { enc: 0, dec: 0 },
  mtu: (L, rn, ifn) => ipMtu(L.R[rn], L.R[rn].ifs[ifn]), osOn: (L, rn, ifn) => { const r = L.R[rn], i = r.ifs[ifn]; return i ? osIf(r, i) : null; },
  passive: (L, rn, ifn) => { const r = L.R[rn], o = r.ifs[ifn] && osIf(r, r.ifs[ifn]); return !!o && osPass(o.p, ifn); },
  whatIf: (L, f) => { const M = restore(L.spec, snapshot(L)); M.mute = true; f(M); compute(M); return M; },
};
Object.assign(NS, { ip2n, n2ip, bits, validMask, len2mask, netOf, pk, pad, lpad, hash, hms, normIf, longIf, isTu, isLo, isSub, baseOf, ifOrder, ifRank, clone, FULL, mkIf, mkOspf, createLab, snapshot, restore, emit, lineUp, ifUp, peerIf, hostsOn, aclEnt, aclText, lpm, ribOf, nextHop, vrfs, espRoom, tunMtu, ipMtu, walk, tunSrc, tunMate, nego, REKEY, rekeyDue, propsFor, DEFPROP, DHN, osIf, osPass, osCost, osType, osHello, osDead, osRid, compute, ikeKo, isaKo, isaOf, ping, hostPing, srcFor, back, ifText, runText, tsetTxt, srcTxt, saved, api });
})(typeof window !== 'undefined' ? window : globalThis);

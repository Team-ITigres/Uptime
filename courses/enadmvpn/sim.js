/* Uptime — cours ENARSI « DMVPN : mGRE, NHRP et IPsec » : modèle pur (sans DOM) d'un nuage DMVPN de routeurs Cisco IOS XE 17.
   Repris de encvirt : adresses, routes statiques, tunnels point à point, IKEv2/IKEv1, ESP, listes d'accès, acheminement.
   Écrit pour ce cours, et copiable par bloc :
     - mGRE : un tunnel sans destination, dont l'adresse externe vient du cache NHRP (tx, linked) ;
     - NHRP : enregistrement (regOne), résolution (resolve), redirection et raccourci (react), durée de vie (purge) ;
     - associations IPsec par pair et non par tunnel (sess) ;
     - EIGRP, OSPF et BGP simples au-dessus du nuage (eigrp, osAdj, bgp), multicast compris.
   compute(L) recalcule tout jusqu'au point fixe. L'état persistant tient dans L.R et L.st (JSON pur) ; L.c est jetable.
   Simplifications assumées : IPv4 seul ; tant qu'un tunnel direct échoue, le trafic continue par le hub. */
(function (G) {
'use strict';
const NS = G.DMV = G.DMV || {};
const now = () => Date.now();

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
function normIf(t) { const m = /^([a-z]+)\s*(\d+(?:\/\d+)*)$/i.exec(String(t).trim()); if (!m) return null; const k = m[1].toLowerCase(), h = IFT.filter(x => x[0].startsWith(k) || x[1].toLowerCase() === k); return h.length === 1 ? h[0][1] + m[2] : null; }
const longIf = n => { const x = IFT.find(i => String(n).startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const isTu = n => n.startsWith('Tu'), isLo = n => n.startsWith('Lo');
const ifRank = n => isLo(n) ? 0 : isTu(n) ? 1 : 2;
const ifOrder = (a, b) => { const k = x => { const m = /^(\D+)([\d/]+)$/.exec(x); return [m[1] === 'Gi' ? 0 : m[1] === 'Lo' ? 1 : 2, ...m[2].split('/').map(Number)]; }, A = k(a), B = k(b); for (let i = 0; i < Math.max(A.length, B.length); i++) if ((A[i] ?? -1) !== (B[i] ?? -1)) return (A[i] ?? -1) - (B[i] ?? -1); return 0; };
const split = k => { const i = k.search(/[:|]/); return [k.slice(0, i), k.slice(i + 1)]; };

// ================================================================ fabrique de l'état
const mkTun = () => ({ src: null, dst: null, mode: 'gre', key: null, vrf: '', prot: null });
// NHRP d'une interface. short vaut true par défaut : IOS XE 17 active « ip nhrp shortcut » sans l'afficher
// Réglages NHRP d'origine (IOS XE depuis 16.3, « NHRP smart defaults ») : network-id tiré de la clé ou du numéro du tunnel (id = 'auto',
// en mGRE seulement ; null après un « no »), multicast dynamic, holdtime 600 (hold = null), registration no-unique, shortcut.
const mkNh = () => ({ id: 'auto', auth: null, maps: [], mc: ['dynamic'], nhs: [], hold: null, redir: false, short: true, nouniq: true });
const nhDef = i => i.tun.key ?? +i.name.replace(/\D/g, ''), nhId = i => i.nh.id !== 'auto' ? i.nh.id : i.tun.mode === 'mgre' ? nhDef(i) : null;
function mkIf(name) { return { name, ip: null, mask: null, dhcp: false, shut: false, pd: false, desc: '', vrf: '', acg: null, acgOut: null, mtu: null, mss: null, bw: null, dly: null, ifst: false, tun: isTu(name) ? mkTun() : null, nh: isTu(name) ? mkNh() : null, egs: {}, os: { pid: null, area: null, cost: null, net: null, hello: null, dead: null, prio: null, mtuIgn: false } }; }
const mkOspf = (pid, vrf) => ({ pid, vrf, rid: null, nets: [], pass: [], passDef: false, act: [] });
const mkEig = (name, as) => ({ name, as, rid: null, nets: [], pass: [], stub: null, afi: {} });
const mkBgp = as => ({ as, rid: null, nets: [], nb: {}, listen: [], agg: [] });
const mkNb = pg => ({ isPg: !!pg, ras: null, pg: null, nhs: null, rrc: false, desc: '', deforig: false, shut: false, hold: null });
function mkR(name) { return { name, host: name, vrf: {}, ifs: {}, routes: [], ospf: {}, eig: null, bgp: null, acl: {}, prop: {}, pol: {}, kr: {}, prof: {}, tset: {}, ipsp: {}, isa: {}, isk: [], logd: false, log: [], out: [], dbg: {}, startup: null, init: null }; }
const freshSt = () => ({ t: {}, cnt: {}, ifs: {}, adj: {}, eg: {}, bg: {}, sa: {}, why: {}, rec: {}, nh: {}, reg: {}, lease: {}, red: {}, ti: {}, pend: {} });

function createLab(spec) {
  const L = { spec, R: {}, st: freshSt(), quiet: true, mute: false, c: null };
  for (const [rn, rs] of Object.entries({ ...spec.routers, ...spec.infra })) { const r = mkR(rn); for (const ifn of rs.phy || []) r.ifs[ifn] = mkIf(ifn); L.R[rn] = r; }
  for (const [rn, rs] of Object.entries({ ...spec.routers, ...spec.infra })) if (rs.cfg) { const S = NS.session(L, rn); S.mode = 'conf'; for (const line of rs.cfg.split('\n')) { const t = line.trim(); if (t && t !== '!') { const o = NS.exec(S, t).out; if (o && /Invalid input|Incomplete|Ambiguous/.test(o)) throw new Error(`${spec.id} ${rn} : ${t} : ${o}`); } } }
  for (const r of Object.values(L.R)) r.startup = r.init = runText(r);
  L.quiet = false; L.mute = true; compute(L); if (spec.start) { spec.start(L, api); compute(L); } L.mute = false;
  for (const r of Object.values(L.R)) { r.out.length = 0; r.log = r.log.slice(-40); }
  return L;
}
const snapshot = L => JSON.stringify({ v: 1, R: Object.fromEntries(Object.entries(L.R).map(([k, r]) => [k, { ...r, out: [], log: r.log.slice(-60) }])), st: L.st });
function restore(spec, s) {
  const o = typeof s === 'string' ? JSON.parse(s) : s;
  if (!o || o.v !== 1 || !o.R) throw new Error('instantané enadmvpn incompatible');
  const L = { spec, R: o.R, st: Object.assign(freshSt(), o.st), quiet: false, mute: true, c: null };
  for (const r of Object.values(L.R)) r.out = [];
  compute(L); L.mute = false; return L;
}
function emit(L, rn, line) { const r = L.R[rn]; if (L.quiet || !r) return; const s = stamp() + line; r.log.push(s); if (r.log.length > 200) r.log.shift(); if (!L.mute) r.out.push(s); }

// ================================================================ état des interfaces, bail DHCP et voisin de niveau 2
const linkOf = (L, rn, ifn) => { const k = rn + ':' + ifn; for (const [a, b] of L.spec.links || []) { if (a === k) return b; if (b === k) return a; } return null; };
function linkState(L) { // un lien direct coupé d'un côté fait tomber l'interface d'en face ; « ip address dhcp » prend l'adresse du bail en cours
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) {
    if (!isTu(i.name) && !isLo(i.name)) { const o = linkOf(L, r.name, i.name); i.pd = false; if (o) { const [b, j] = split(o), x = L.R[b] && L.R[b].ifs[j]; i.pd = !x || x.shut; } }
    if (i.dhcp) { const p = (L.spec.dhcp || {})[r.name + ':' + i.name]; if (p) { const a = p[(L.st.lease[r.name + ':' + i.name] || 0) % p.length].split('/'); i.ip = ip2n(a[0]); i.mask = len2mask(+a[1]); } }
  }
}
const lineUp = (L, r, i) => !!i && !i.shut && !i.pd && (!i.tun || !!(L.c && L.c.tun[r.name + '|' + i.name] && L.c.tun[r.name + '|' + i.name].up));
const ifUp = (L, r, i) => lineUp(L, r, i) && i.ip != null;
function peerIf(L, rn, ifn) { const o = linkOf(L, rn, ifn); if (!o) return null; const [b, j] = split(o), R = L.R[b]; return R && R.ifs[j] ? { r: R, i: R.ifs[j] } : null; }
const hostsOn = (L, rn, ifn) => (L.spec.hosts || []).filter(h => h.r === rn && h.ifn === ifn);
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
function addStatics(L, r, v, rib, dyn) {
  const cand = [];
  for (let it = 0; it < 3; it++) for (const s of r.routes) {
    if (s.vrf !== v || cand.some(c => c.s === s)) continue; const c = { s, p: s.p, m: s.m, nh: s.nh, via: s.nh, ifn: s.ifn, code: 'S', ad: s.ad, met: 0 };
    if (s.ifn === 'Nu0') { cand.push(c); continue; }
    if (s.ifn) { const i = r.ifs[s.ifn]; if (!ifUp(L, r, i) || (s.nh != null && netOf(s.nh, i.mask) !== netOf(i.ip, i.mask))) continue; }
    else { const e = lpm([...rib, ...cand, ...dyn], s.nh); if (!e || (e.p === s.p && e.m === s.m) || e.ifn === 'Nu0') continue; if (Object.values(r.ifs).some(i => i.ip === s.nh && i.vrf === v)) continue; c.ifn = e.ifn; c.via = e.code === 'C' ? s.nh : e.via ?? e.nh ?? s.nh; c.auto = true; }
    cand.push(c);
  }
  return cand;
}
function mergeRib(base, cand) { const g = new Map(); for (const c of cand) { if (base.some(b => b.p === c.p && b.m === c.m)) continue; const k = c.p + '/' + c.m, o = g.get(k); if (!o || c.ad < o[0].ad || (c.ad === o[0].ad && c.met < o[0].met)) g.set(k, [c]); else if (c.ad === o[0].ad && c.met === o[0].met && !o.some(x => x.nh === c.nh && x.ifn === c.ifn)) o.push(c); } return [...base, ...[...g.values()].flat()].sort((a, b) => a.p - b.p || a.m - b.m); }
// Raccourcis NHRP : une route H si le préfixe est absent de la table, sinon un remplacement du prochain saut (NHO) sur la route existante
function nhrpRoutes(L, r, rib) {
  const out = rib.map(e => ({ ...e }));
  for (const i of Object.values(r.ifs)) if (i.tun && i.vrf === '' && ifUp(L, r, i)) for (const x of Object.values(L.st.nh[r.name + '|' + i.name] || {})) {
    if (!x.rib) continue; const same = out.filter(e => e.p === x.p && e.m === x.m); if (same.length) { same.forEach(e => { if (e.code !== 'C' && e.code !== 'L') e.ovr = { nh: x.via, ifn: i.name, t0: x.t0 }; }); continue; }
    out.push({ p: x.p, m: x.m, nh: x.p === x.via && x.m === FULL ? null : x.via, via: x.via, ifn: i.name, code: 'H', ad: 250, met: 1, t0: x.t0 });
  }
  return out.sort((a, b) => a.p - b.p || a.m - b.m);
}
const ribOf = (L, rn, v) => (L.c.rib[rn] || {})[v || ''] || [];
function nextHop(L, rn, v, dst) { const e = lpm(ribOf(L, rn, v), dst); if (!e || e.ifn === 'Nu0') return null; if (e.ovr) return { e, ifn: e.ovr.ifn, gw: e.ovr.nh }; return { e, ifn: e.ifn, gw: e.code === 'C' || e.via == null ? dst : e.via }; }

// ================================================================ tailles : MTU d'un tunnel selon son encapsulation
// ESP avec un en-tête IP externe de 20 octets : SPI et séquence (8), IV, bourrage, 2 octets de fin, contrôle d'intégrité.
function espRoom(t, mtu = 1500) { const g = /gcm/.test(t.enc), iv = g ? 8 : 16, icv = g ? 16 : /sha512/.test(t.int || '') ? 32 : /sha384/.test(t.int || '') ? 24 : /sha256/.test(t.int || '') ? 16 : 12, blk = g ? 4 : 16; return Math.floor((mtu - 28 - iv - icv) / blk) * blk - 2; }
function tunMtu(r, i) {
  const t = i.tun, k = t.key != null ? 4 : 0, pf = t.prot && r.ipsp[t.prot], ts = pf && r.tset[pf.tset];
  if (!t.prot || !ts) return t.mode === 'ipsec' ? 1438 : 1476 - k;
  return t.mode === 'ipsec' ? espRoom(ts) : espRoom(ts) - (ts.mode === 'transport' ? 4 : 24) - k;
}
const ipMtu = (r, i) => i.mtu ?? (i.tun ? tunMtu(r, i) : 1500);

// ================================================================ acheminement, paquet par paquet
// p : { src, dst, proto, sp, dp, len, df, cnt }. Résultat : { ok, why, hops, end: { r, vrf, host } }
// why : 'U' pas de route, '.' silence, 'A' liste d'accès, 'M' trop gros avec DF. trg reçoit les événements NHRP à déclencher.
function walk(L, rn, v, p, inIf = null, depth = 0, trg = null) {
  p = { proto: 'icmp', len: 100, ...p }; const hops = []; let cur = rn, prev = null; v = v || '';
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
    if (i.tun) {
      if (depth > 2) return bad('.');
      if (trg && inIf === i.name && i.nh.redir && nhId(i) != null && prev) trg.push({ k: 'red', rn: cur, ifn: i.name, to: prev, src: p.src, dst: p.dst });
      nx = tx(L, cur, i, g.gw, p, depth, trg); if (!nx.r) return bad('.');
    } else { nx = peerIf(L, cur, g.ifn); if (!nx || !ifUp(L, nx.r, nx.i) || nx.i.ip !== g.gw) return bad('.'); }
    prev = { rn: cur, ifn: i.name }; cur = nx.r.name; inIf = nx.i.name; v = nx.i.vrf; hops.push({ r: cur, ip: nx.i.ip, vrf: v });
  }
  return { ok: false, why: '.', hops, loop: true };
}
const tunSrc = (r, i) => { const t = i.tun; if (t.src == null) return null; const x = typeof t.src === 'number' ? Object.values(r.ifs).find(z => z.ip === t.src && z.vrf === t.vrf) : r.ifs[t.src]; return x && x.ip != null ? { i: x, ip: x.ip } : null; };
const bump = (L, rn, ifn, nb, k, n) => { if (!n) return; const c = L.st.cnt[`${rn}|${ifn}|${nb}`] ||= { enc: 0, dec: 0 }; c[k] += n; };
const grey = t => t.mode === 'mgre' ? 'gre' : t.mode;

// ================================================================ mGRE : quelle adresse externe pour ce prochain saut ?
const nhsNb = (i, h) => i.tun.mode !== 'mgre' && i.tun.dst != null ? i.tun.dst : h.nbma ?? (i.nh.maps.find(m => m.ip === h.ip) || {}).nbma ?? null;
const cacheOf = (L, k) => L.st.nh[k] ||= {};
// Entrée du cache pour une adresse de tunnel : statique d'abord, puis dynamique
function nhFind(L, rn, i, ip) {
  const s = i.nh.maps.find(m => m.ip === ip); if (s) return { nbma: s.nbma, st: true }; const h = i.nh.nhs.find(x => x.ip === ip && x.nbma != null); if (h) return { nbma: h.nbma, st: true };
  const e = cacheOf(L, rn + '|' + i.name)[ip + '/32']; return e && !e.loc ? e : null;
}
// Le tunnel d'en face qui acceptera nos paquets : source croisée, VRF de transport, famille GRE ou IPsec, protection, clé
function tunMate(L, rn, i, nb, proto, cnt, depth = 0) {
  const r = L.R[rn], s = tunSrc(r, i), t = i.tun, ike = proto === 'udp'; if (!s || nb == null) return { why: 'cfg' };
  const w = walk(L, rn, t.vrf, { src: s.ip, dst: nb, proto, sp: ike ? 500 : null, dp: ike ? 500 : null, len: 124, cnt }, null, depth + 1);
  if (!w.ok || w.end.host) return { why: w.why === 'A' ? 'acl' : 'path', w };
  const b = L.R[w.end.r]; let why = 'none';
  for (const j of Object.values(b.ifs)) { if (!j.tun || j.shut) continue; const z = tunSrc(b, j); if (!z || z.ip !== nb || j.tun.vrf !== w.end.vrf || (j.tun.mode !== 'mgre' && j.tun.dst !== s.ip)) continue; if (grey(j.tun) !== grey(t) || (!ike && !!j.tun.prot !== !!t.prot)) { why = 'mode'; continue; } if (!ike && j.tun.key !== t.key) { why = 'key'; continue; } return { r: b, i: j }; }
  return { why, b };
}
// Deux tunnels peuvent-ils échanger des données, dans les deux sens, association IPsec comprise ? { r, i } ou { why, n }
function linked(L, rn, i, nb, depth = 0) {
  const k = `${rn}|${i.name}|${nb}`, M = L.c.lk; if (M[k]) return M[k]; const pr = i.tun.prot ? 'esp' : 'gre', s = tunSrc(L.R[rn], i); let o;
  if (!s || i.shut) return { why: 'cfg' };
  if (i.tun.prot) { const n = sess(L, rn, i, nb); if (!n.ok) o = { why: 'ike', n }; }
  if (!o) { const m = tunMate(L, rn, i, nb, pr, 0, depth); if (!m.r) o = { why: m.why }; else { const z = tunMate(L, m.r.name, m.i, s.ip, pr, 0, depth); o = z.r ? m : { why: z.why, back: true }; } }
  if (depth === 0) M[k] = o; return o;
}
const regOk = (L, k) => (L.c.reg[k] || []).find(x => x.ok);
function tx(L, rn, i, gw, p, depth, trg) {
  let nb = i.tun.dst; const k = rn + '|' + i.name;
  if (i.tun.mode === 'mgre') { const e = nhFind(L, rn, i, gw); if (e) nb = e.nbma; else { const g = regOk(L, k); if (!g || g.ip === gw) return {}; nb = g.nb; if (trg) trg.push({ k: 'res', rn, ifn: i.name, ip: gw }); } } // inconnu : le paquet part par le NHS, et une résolution commence
  bump(L, rn, i.name, nb, 'enc', p.cnt); const m = linked(L, rn, i, nb, depth); if (!m.r) return {}; const s = tunSrc(L.R[rn], i); if (p.cnt) tunMate(L, rn, i, nb, i.tun.prot ? 'esp' : 'gre', p.cnt, depth); bump(L, m.r.name, m.i.name, s.ip, 'dec', p.cnt); return m;
}

// ================================================================ NHRP : enregistrement auprès du NHS
// Résultat : { ip, nb, ok } ou { ip, nb, why } avec why = cfg, intf, map, path, acl, none, mode, key, ike, hub, auth, nhs, uniq
const HOLD = 600, holdOf = i => i.nh.hold ?? HOLD;
function regOne(L, r, i, h) {
  const nb = nhsNb(i, h), no = (why, x = {}) => ({ ip: h.ip, nb, why, ...x }), s = tunSrc(r, i);
  if (nhId(i) == null) return no('cfg'); if (i.ip == null || !(L.c.base[r.name + '|' + i.name] || {}).up || !s) return no('intf'); if (nb == null) return no('map');
  const l = linked(L, r.name, i, nb); if (!l.r) return no(l.why, { n: l.n }); const to = { hub: l.r.name, hif: l.i.name };
  if (nhId(l.i) == null) return no('hub', to); if ((i.nh.auth || '') !== (l.i.nh.auth || '')) return no('auth', to); if (l.i.ip !== h.ip) return no('nhs', to);
  const e = cacheOf(L, l.r.name + '|' + l.i.name)[i.ip + '/32']; if (e && e.reg && e.nbma !== s.ip && e.uniq && alive(e)) return no('uniq', { ...to, old: e.nbma });
  return { ip: h.ip, nb, ok: true, src: s.ip, ...to };
}
const alive = e => e.hold == null || now() < e.last + e.hold * 1000;
function register(L) {
  const C = L.c; C.reg = {};
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) if (i.tun && !i.shut && i.nh.nhs.length) C.reg[r.name + '|' + i.name] = i.nh.nhs.map(h => {
    const g = regOne(L, r, i, h); if (!g.ok) return g; const c = cacheOf(L, g.hub + '|' + g.hif), k = i.ip + '/32', o = c[k];
    c[k] = { p: i.ip, m: FULL, via: i.ip, nbma: g.src, reg: true, uniq: !i.nh.nouniq, hold: holdOf(i), t0: o && o.reg && o.nbma === g.src ? o.t0 : now(), last: now() }; return g;
  });
}

// ================================================================ NHRP : résolution, redirection et raccourci
const spokeOf = (L, k) => { const [rn, ifn] = split(k); return { r: L.R[rn], i: (L.R[rn] || { ifs: {} }).ifs[ifn] }; };
// A demande au NHS qui porte « ip » : un prochain saut (net = false, phase 2) ou un réseau derrière un site (net = true, phase 3)
function resolve(L, k, ip, net) {
  const { r, i } = spokeOf(L, k), g = regOk(L, k); if (!r || !i || !g || nhId(i) == null || i.tun.mode !== 'mgre') return false; if (net && !i.nh.short) return false;
  const H = L.R[g.hub], hi = H.ifs[g.hif], me = tunSrc(r, i).ip, pk_ = k + '|' + (net ? 'n' : 'h') + ip, fail = (why, x = {}) => { const o = L.st.pend[pk_]; L.st.pend[pk_] = { ip, net, why, t0: o ? o.t0 : now(), hub: g.nb, ...x }; if (!o || o.why !== why) dbgRes(L, r, i, ip, g, null, why); return false; };
  let via = ip; if (net) { const n = nextHop(L, H.name, hi.vrf, ip); if (!n || n.ifn !== hi.name) return false; via = n.gw; } if (via === i.ip) return false;
  const e = cacheOf(L, H.name + '|' + hi.name)[via + '/32']; if (!e || !e.reg) return fail('nohop');
  const b = tunMate(L, H.name, hi, e.nbma, i.tun.prot ? 'esp' : 'gre', 0); if (!b.r) return fail('gone'); if (b.i.tun.mode !== 'mgre') return fail('p2p');
  let P = via, M = FULL; if (net) { const t = lpm(ribOf(L, b.r.name, b.i.vrf), ip); if (!t || (b.r.ifs[t.ifn] || {}).tun || t.ifn === 'Nu0') return false; const q = t.code === 'L' ? ribOf(L, b.r.name, b.i.vrf).find(x => x.code === 'C' && x.ifn === t.ifn) : t; P = q.p; M = q.m; }
  const l = linked(L, r.name, i, e.nbma); if (!l.r) { for (const [x, j, n] of [[r, i, e.nbma], [b.r, b.i, me]]) tunMate(L, x.name, j, n, i.tun.prot ? 'esp' : 'gre', 1); return fail(l.why, { nb: e.nbma, n: l.n }); } // la tentative compte sur les listes d'accès traversées
  delete L.st.pend[pk_]; const A = cacheOf(L, k), B = cacheOf(L, b.r.name + '|' + b.i.name), t0 = now(), put = (c, p, m, o) => { const z = c[p + '/' + bits(m)]; if (z && z.reg) return; c[p + '/' + bits(m)] = { p, m, t0: z ? z.t0 : t0, last: t0, ...o }; };
  put(A, via, FULL, { via, nbma: e.nbma, hold: holdOf(b.i), nhop: true, rib: net }); if (net) put(A, P, M, { via, nbma: e.nbma, hold: holdOf(b.i), rib: true });
  if (!B[i.ip + '/32']) put(B, i.ip, FULL, { via: i.ip, nbma: me, hold: holdOf(i), impl: true, nhop: true }); put(B, P, M, { via, nbma: e.nbma, hold: holdOf(b.i), loc: true });
  dbgRes(L, r, i, ip, g, { P, M, nb: e.nbma, b: b.r.name }, null); return true;
}
// Événements relevés pendant l'acheminement : une résolution de prochain saut, ou une redirection envoyée par le hub
function react(L, trg) {
  let ch = false; const done = new Set();
  for (const t of trg) {
    const id = JSON.stringify(t); if (done.has(id)) continue; done.add(id);
    if (t.k === 'res') { ch = resolve(L, t.rn + '|' + t.ifn, t.ip, false) || ch; continue; }
    const { r, i } = spokeOf(L, t.to.rn + '|' + t.to.ifn), s = r && i && i.tun && tunSrc(r, i); if (!s) continue; const hk = t.rn + '|' + t.ifn; (L.st.red[hk] ||= {})[n2ip(s.ip) + ' ' + n2ip(t.dst)] = { t0: now(), n: ((L.st.red[hk] || {})[n2ip(s.ip) + ' ' + n2ip(t.dst)] || { n: 0 }).n + 1 }; L.st.ti[hk] = (L.st.ti[hk] || 0) + 1;
    dbg(L, t.rn, 'nhrp', `NHRP: Send Traffic Indication via ${longIf(t.ifn)} vrf: global(0x0), packet size: 97`, [` src: ${n2ip(L.R[t.rn].ifs[t.ifn].ip)}, dst: ${n2ip(i.ip)}`]); dbg(L, r.name, 'nhrp', `NHRP: Receive Traffic Indication via ${longIf(i.name)} vrf: global(0x0), packet size: 97`, [` (M) traffic code: redirect(0)`, `     src NBMA: ${n2ip(tunSrc(L.R[t.rn], L.R[t.rn].ifs[t.ifn]).ip)}`, `     src protocol: ${n2ip(L.R[t.rn].ifs[t.ifn].ip)}, dst protocol: ${n2ip(t.src)}`]);
    ch = resolve(L, t.to.rn + '|' + t.to.ifn, t.dst, true) || ch;
  }
  if (ch) compute(L); return ch;
}
// Ce qui ne tient plus : durée écoulée, tunnel fermé, pair injoignable, réseau disparu derrière le site
function purge(L) {
  let ch = false; const own = {};
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) if (i.tun && i.ip != null) own[i.ip] = { r, i };
  for (const [k, c] of Object.entries(L.st.nh)) {
    const { r, i } = spokeOf(L, k); if (!r || !i || !i.tun || i.shut || nhId(i) == null) { if (Object.keys(c).length) ch = true; delete L.st.nh[k]; continue; }
    for (const [x, e] of Object.entries(c)) {
      let ko = !alive(e) || (e.reg && i.tun.mode !== 'mgre'); if (!ko && e.reg) ko = !!i.tun.prot && !sess(L, r.name, i, e.nbma).ok;
      else if (!ko && !e.loc) { const o = own[e.via], s = o && tunSrc(o.r, o.i); ko = i.tun.mode !== 'mgre' || !s || s.ip !== e.nbma || !linked(L, r.name, i, e.nbma).r || (e.rib && (!i.nh.short || !regOk(L, k))) || (e.rib && e.m !== FULL && !ribOf(L, o.r.name, '').some(z => z.p === e.p && z.m === e.m && z.code === 'C')); }
      else if (!ko) ko = e.via !== i.ip; if (ko) { delete c[x]; ch = true; }
    }
  }
  for (const [k, e] of Object.entries(L.st.pend)) { const m = /^(.*?\|.*?)\|([nh])(\d+)$/.exec(k), { r, i } = spokeOf(L, m[1]); if (!r || !i || !i.tun || i.shut || !regOk(L, m[1]) || now() - e.t0 > 180000 || (e.nb && linked(L, r.name, i, e.nb).r)) delete L.st.pend[k]; }
  return ch;
}
const nhDue = L => Object.values(L.st.nh).some(c => Object.values(c).some(e => !alive(e)));

// ================================================================ IKEv2 et IPsec
const AEAD = e => /gcm/.test(e);
const DEFPROP = { name: 'default', enc: ['aes-cbc-256'], int: ['sha512', 'sha384'], prf: ['sha512', 'sha384'], grp: ['19', '14', '21'] };
const DHN = { 1: '768_MODP', 2: '1024_MODP', 5: '1536_MODP', 14: '2048_MODP', 15: '3072_MODP', 16: '4096_MODP', 19: '256_ECP', 20: '384_ECP', 21: '521_ECP', 24: '2048_256_MODP' };
const propOk = p => p && p.enc.length && p.grp.length && (p.enc.some(AEAD) ? p.prf.length : p.int.length);
// Une politique sans « match fvrf » ne vaut que pour la table globale ; faute de politique applicable, IOS retombe sur la politique par défaut
function propsFor(r, fv) { const ps = Object.values(r.pol).filter(p => p.fvrf === '*' || (p.fvrf || '') === fv).flatMap(p => p.props.map(n => r.prop[n]).filter(propOk)); return ps.length ? ps : [DEFPROP]; }
function choose(A, B) { for (const a of A) for (const b of B) { const enc = a.enc.find(e => b.enc.includes(e)), grp = a.grp.find(g => b.grp.includes(g)); if (!enc || !grp) continue; const pa = a.prf.length ? a.prf : a.int, pb = b.prf.length ? b.prf : b.int, prf = pa.find(x => pb.includes(x)); if (!prf) continue; if (AEAD(enc)) return { enc, int: null, prf, grp }; const int = a.int.find(x => b.int.includes(x)); if (int) return { enc, int, prf, grp }; } return null; }
const pskOf = (r, krn, ip) => { const k = r.kr[krn]; if (!k) return null; const p = Object.values(k).sort((x, y) => bits(y.mask) - bits(x.mask)).find(x => x.addr != null && netOf(ip, x.mask) === netOf(x.addr, x.mask) && x.psk); return p ? p.psk : null; };
// Négociation vue du routeur rn : { ok, ch } ou { stage, code, why } (why : phrase en français, code : libellé court)
function nego(L, rn, i, nb) {
  const r = L.R[rn], t = i.tun, s = tunSrc(r, i), E = (stage, code, why, dbg) => ({ ok: false, stage, code, why, dbg });
  const pf = r.ipsp[t.prot]; if (!pf) return E('cfg', 'noprof', `le profil IPsec ${t.prot} n'existe pas`);
  if (!s || nb == null) return E('cfg', 'cfg', 'source ou destination du tunnel absente');
  const m = tunMate(L, rn, i, nb, 'udp', 0); const me = n2ip(s.ip), pe = n2ip(nb);
  if (!m.r) { if (m.why === 'mode') return E('child', 'mode', 'les deux extrémités n\'ont pas le même mode de tunnel', 'Received NOTIFY payload: TS_UNACCEPTABLE'); return E('timeout', m.why === 'acl' ? 'acl' : 'path', m.why === 'acl' ? 'une liste d\'accès bloque UDP 500' : 'le pair ne répond pas sur UDP 500', 'Maximum number of retransmissions reached'); }
  const b = m.r, u = m.i.tun, pb = b.ipsp[u.prot]; if (!pb) return E('timeout', 'peer', 'le pair n\'a pas de profil IPsec', 'Maximum number of retransmissions reached');
  const back = tunMate(L, b.name, m.i, s.ip, 'udp', 0); if (!back.r) return E('timeout', back.why === 'acl' ? 'acl' : 'path', 'les réponses du pair ne reviennent pas', 'Maximum number of retransmissions reached');
  if (!pf.prof && !pb.prof) { const v = negoV1(r, b, t, u, s.ip, nb, E); return v.ok ? childSa(r, b, pf, pb, E) || { ok: true, v1: true, ch: v.ch, peer: b.name, pif: m.i.name, me, pe, fv: t.vrf, ts: r.tset[pf.tset], pfs: pf.pfs, prof: null } : v; }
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
  const e1 = side(r, ka, t.vrf, nb), e2 = side(b, kb, u.vrf, s.ip), e = e1 || e2; if (e) return E('auth', e[0], e[1], e1 ? e[2] : 'Received NOTIFY payload: AUTHENTICATION_FAILED');
  if (pskOf(r, ka.kr, nb) !== pskOf(b, kb.kr, s.ip)) return E('auth', 'psk', 'les clés pré-partagées sont différentes', 'Received NOTIFY payload: AUTHENTICATION_FAILED');
  const ko = childSa(r, b, pf, pb, E); if (ko) return ko;
  // Un écart de PFS n'empêche pas la première association IKEv2 (RFC 7296, 1.2) : ce cours ne simule pas son renouvellement
  return { ok: true, ch, peer: b.name, pif: m.i.name, me, pe, fv: t.vrf, ts: r.tset[pf.tset], pfs: null, prof: pf.prof };
}
// Session avec un pair : la négociation doit aboutir vue des deux côtés. Un tunnel mGRE a une session par adresse externe.
function sess(L, rn, i, nb) {
  const M = L.c.sm, k = `${rn}|${i.name}|${nb}`; if (M[k]) return M[k]; const n = nego(L, rn, i, nb); if (!n.ok) return M[k] = n;
  const b = L.R[n.peer], z = nego(L, n.peer, b.ifs[n.pif], tunSrc(L.R[rn], i).ip); return M[k] = z.ok ? n : z;
}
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
function negoV1(r, b, t, u, me, nb, E) {
  const P = isaOf(b), ch = isaOf(r).find(x => P.some(y => x.enc === y.enc && x.hash === y.hash && x.auth === y.auth && x.grp === y.grp));
  if (!ch) return E('init', 'prop', 'aucune politique ISAKMP commune', 'phase 1 SA policy not acceptable!'); if (ch.auth !== 'pre-share') return E('auth', 'auth', 'la politique ISAKMP commune n\'utilise pas de clé pré-partagée', 'No Cert or pre-shared address key.');
  const ka = iskOf(r, nb, t.vrf), kb = iskOf(b, me, u.vrf); if (ka == null) return E('auth', 'key0', `${r.name} n'a aucune clé ISAKMP pour ${n2ip(nb)}`, `No pre-shared key with ${n2ip(nb)}!`); if (ka !== kb) return E('auth', 'psk', 'les clés ISAKMP sont différentes', 'retransmitting phase 1 MM_KEY_EXCH...');
  return { ok: true, ch };
}

// ================================================================ voisins de routage : qui entend les Hello de qui ?
// Un Hello part en multicast. Sur mGRE, il n'est copié que vers les pairs inscrits par « ip nhrp map multicast ».
function mcTo(L, r, i, nb) { if (i.tun.mode !== 'mgre') return true; const n = i.nh; if (nhId(i) == null) return false; return n.mc.includes(nb) || n.nhs.some(h => h.mc && h.nbma === nb) || (n.mc.includes('dynamic') && Object.values(cacheOf(L, r.name + '|' + i.name)).some(e => e.reg && e.nbma === nb)); }
function hearing(L) { // liste orientée : a peut parler à b ; mc = ses Hello arrivent
  const out = [], T = []; for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) if (i.ip != null && i.vrf === '' && !isLo(i.name) && ifUp(L, r, i)) T.push([r, i]);
  for (const [r, i] of T) if (!i.tun) { const q = peerIf(L, r.name, i.name); if (q && ifUp(L, q.r, q.i)) out.push({ a: r.name, ai: i.name, b: q.r.name, bi: q.i.name, mc: true }); }
    else for (const [b, j] of T) if (j.tun && b !== r && netOf(i.ip, i.mask) === netOf(j.ip, j.mask)) { const s = tunSrc(b, j); if (!s || (i.tun.mode !== 'mgre' && i.tun.dst !== s.ip)) continue; if (!mcTo(L, r, i, s.ip) && i.tun.mode === 'mgre' && !nhFind(L, r.name, i, j.ip)) continue; const l = linked(L, r.name, i, s.ip); if (l.r === b && l.i === j) out.push({ a: r.name, ai: i.name, b: b.name, bi: j.name, mc: mcTo(L, r, i, s.ip) }); }
  return out;
}
const pairIn = (H, h) => H.find(x => x.a === h.b && x.ai === h.bi && x.b === h.a && x.bi === h.ai);

// ================================================================ EIGRP : un processus, mode classic ou named
const BW = i => i.bw ?? (i.tun ? 100 : isLo(i.name) ? 8000000 : 1000000), DLY = i => i.dly ? i.dly * 10 : i.tun ? 50000 : isLo(i.name) ? 5000 : 10;
const egMet = (o, e) => o.name ? Math.floor((65536 * 1e7 / e.bw + 65536 * e.del) / 128) : 256 * (Math.floor(1e7 / e.bw) + Math.floor(e.del / 10));
const egWide = (o, e) => o.name ? Math.round(65536 * 1e7 / e.bw + 65536 * e.del) : egMet(o, e);
// Réglages d'interface : sous l'interface en mode classic, sous af-interface en mode named. Les uns sont ignorés par l'autre mode.
const egI = (r, i) => (r.eig.name ? r.eig.afi[i.name] : i.egs[r.eig.as]) || {};
const egOn = (r, i) => !!r.eig && i.vrf === '' && i.ip != null && r.eig.nets.some(n => wcHit({ ip: n.p, wc: n.wc }, i.ip));
const egPass = (r, i) => r.eig.pass.includes(i.name) || !!egI(r, i).pass;
function eigrp(L, H) {
  const C = L.c, nb = [], Rs = Object.values(L.R).filter(r => r.eig), T = {};
  for (const h of H) { const a = L.R[h.a], b = L.R[h.b], i = a.ifs[h.ai], j = b.ifs[h.bi]; if (!a.eig || !b.eig || a.eig.as !== b.eig.as || !egOn(a, i) || !egOn(b, j) || egPass(a, i) || egPass(b, j)) continue; const y = pairIn(H, h); if (!y || !y.mc) continue; nb.push({ a: h.a, ai: h.ai, b: h.b, bi: h.bi, ip: j.ip, st: h.mc ? 'up' : 'half' }); }
  const own = {}; for (const r of Rs) { own[r.name] = {}; for (const i of Object.values(r.ifs)) if (egOn(r, i) && ifUp(L, r, i)) own[r.name][netOf(i.ip, i.mask) + '/' + bits(i.mask)] = [{ p: netOf(i.ip, i.mask), m: i.mask, nh: null, ifn: i.name, bw: BW(i), del: DLY(i), own: 1 }]; T[r.name] = own[r.name]; }
  const covers = (s, e) => netOf(e.p, s.m) === s.p && bits(e.m) > bits(s.m), best = (o, l) => { const m = Math.min(...l.map(e => egMet(o, e))); return l.filter(e => egMet(o, e) === m); };
  for (let k = 0; k < 14; k++) {
    const N = {}; for (const r of Rs) N[r.name] = Object.fromEntries(Object.entries(own[r.name]).map(([x, l]) => [x, l.slice()]));
    for (const n of nb) if (n.st === 'up') { // n.b annonce à n.a
      const v = L.R[n.b], r = L.R[n.a], vi = v.ifs[n.bi], ri = r.ifs[n.ai], z = egI(v, vi), sums = z.sums || [];
      const send = (e, nh) => { const x = { p: e.p, m: e.m, nh, ifn: ri.name, bw: Math.min(e.bw, BW(ri)), del: e.del + DLY(ri), rd: e, from: n.b }; (N[n.a][e.p + '/' + bits(e.m)] ||= []).push(x); };
      const all = Object.values(T[n.b]).map(l => best(v.eig, l)[0]);
      for (const s of sums) { const c = all.filter(e => covers(s, e)); if (c.length && !(v.eig.stub && !v.eig.stub.includes('summary'))) { const m = c.reduce((a, b) => egMet(v.eig, a) <= egMet(v.eig, b) ? a : b); send({ ...m, p: s.p, m: s.m }, vi.ip); } }
      for (const e of all) { if (sums.some(s => covers(s, e) || (s.p === e.p && s.m === e.m)) || (e.own && e.ifn === vi.name)) continue; if (v.eig.stub && !(e.own && v.eig.stub.includes('connected'))) continue; if (!e.own && e.ifn === vi.name && !z.nosh) continue; send(e, !e.own && e.ifn === vi.name && z.nonhs ? e.nh : vi.ip); }
    }
    for (const r of Rs) for (const [x, l] of Object.entries(N[r.name])) N[r.name][x] = l.filter(e => e.own || !Object.values(r.ifs).some(i => i.ip === e.nh)); // une route dont je suis le prochain saut est ignorée
    const s1 = JSON.stringify(N, (q, v) => q === 'rd' ? undefined : v); T.sig === s1 ? k = 99 : 0; for (const r of Rs) T[r.name] = N[r.name]; T.sig = s1;
  }
  const rt = {}; for (const r of Rs) { rt[r.name] = []; for (const l of Object.values(T[r.name])) { if (!l.length || l.some(e => e.own)) continue; for (const e of best(r.eig, l).slice(0, 4)) rt[r.name].push({ p: e.p, m: e.m, nh: e.nh, via: e.nh, ifn: e.ifn, code: 'D', ad: 90, met: egMet(r.eig, e) }); } for (const i of Object.values(r.ifs)) if (egOn(r, i)) for (const s of egI(r, i).sums || []) { const c = Object.values(T[r.name]).flat().filter(e => covers(s, e)); if (c.length) rt[r.name].push({ p: s.p, m: s.m, nh: null, ifn: 'Nu0', code: 'D', ad: 5, met: Math.min(...c.map(e => egMet(r.eig, e))), sum: 1 }); } }
  delete T.sig; C.eg = { nb, T, rt };
}

// ================================================================ OSPFv2
function osIf(r, i) {
  if (i.ip == null) return null; if (i.os.pid != null) { const p = r.ospf[i.os.pid]; return p && p.vrf === i.vrf ? { p, area: i.os.area } : null; }
  for (const p of Object.values(r.ospf)) if (p.vrf === i.vrf) { const n = p.nets.slice().sort((a, b) => bits(a.wc) - bits(b.wc)).find(x => wcHit({ ip: x.p, wc: x.wc }, i.ip)); if (n) return { p, area: n.area }; }
  return null;
}
const osPass = (p, ifn) => p.passDef ? !p.act.includes(ifn) : p.pass.includes(ifn);
const osCost = i => i.os.cost ?? (isLo(i.name) ? 1 : Math.max(1, Math.floor(100000 / BW(i))));
const OST = { p2p: 'POINT_TO_POINT', p2mp: 'POINT_TO_MULTIPOINT', bcast: 'BROADCAST', nbma: 'NON_BROADCAST' };
const osType = i => isLo(i.name) ? 'LOOPBACK' : OST[i.os.net] || (i.tun ? 'POINT_TO_POINT' : 'BROADCAST');
const osDR = i => /BROADCAST/.test(osType(i)), osPrio = i => i.os.prio ?? 1;
const osHello = i => i.os.hello ?? (/MULTIPOINT|NON_/.test(osType(i)) ? 30 : 10), osDead = i => i.os.dead ?? osHello(i) * 4;
function osRid(L, r, p) { if (p.rid != null) return p.rid; let lo = null, any = null; for (const i of Object.values(r.ifs)) if (i.vrf === p.vrf && i.ip != null && !i.shut) { if (isLo(i.name)) lo = Math.max(lo ?? 0, i.ip); else any = Math.max(any ?? 0, i.ip); } return lo ?? any ?? 0; }
// Voisinages : { a, ai, b, bi, st, use, dr }. Sur le nuage, un site n'entend que le hub : l'élection du DR se joue donc à deux.
function osAdj(L, H) {
  const out = [];
  for (const h of H) {
    const r = L.R[h.a], i = r.ifs[h.ai], R = L.R[h.b], j = R.ifs[h.bi], o = osIf(r, i), u = osIf(R, j), y = pairIn(H, h); if (!o || !u || !y || !y.mc || osPass(o.p, i.name) || osPass(u.p, j.name) || osType(i) === 'NON_BROADCAST') continue;
    if (String(o.area) !== String(u.area) || osHello(i) !== osHello(j) || osDead(i) !== osDead(j) || (osDR(i) && i.mask !== j.mask)) continue; const ra = osRid(L, r, o.p), rb = osRid(L, R, u.p); if (ra === rb) continue;
    const ma = ipMtu(r, i), mb = ipMtu(R, j); let st = !h.mc ? 'INIT' : ma !== mb && !(ma < mb ? i.os.mtuIgn : j.os.mtuIgn) ? (ma < mb ? 'EXSTART' : 'EXCHANGE') : 'FULL'; if (h.mc && osDR(i) && osDR(j) && !osPrio(i) && !osPrio(j)) st = '2WAY';
    out.push({ a: h.a, ai: h.ai, pid: o.p.pid, b: h.b, bi: h.bi, bpid: u.p.pid, area: o.area, rid: rb, ip: j.ip, st, use: st === 'FULL' && osDR(i) === osDR(j), cost: osCost(i), beat: osPrio(j) > osPrio(i) || (osPrio(j) === osPrio(i) && rb > ra) });
  }
  const byIf = {}; for (const x of out) (byIf[x.a + '|' + x.ai] ||= []).push(x);
  // point-to-point sur un hub mGRE : un seul voisin tient, chaque nouveau Hello chasse le précédent
  const cut = new Set(); for (const [k, l] of Object.entries(byIf)) { const { i } = spokeOf(L, k); if (osType(i) === 'POINT_TO_POINT' && l.length > 1) l.slice().sort((a, b) => a.rid - b.rid).slice(0, -1).forEach(x => { x.st = 'flap'; x.use = false; const y = out.find(z => z.a === x.b && z.ai === x.bi && z.b === x.a); if (y) { y.st = 'flap'; y.use = false; } }); }
  // élection : le hub doit gagner contre chaque site, sinon ce site se croit DR, et ses routes ne servent pas
  for (const [k, l] of Object.entries(byIf)) { const { i } = spokeOf(L, k); if (!osDR(i)) continue; const w = l.filter(x => x.st === 'FULL' && x.beat); for (const x of l) x.dr = x.beat ? 'DR' : osPrio(L.R[x.b].ifs[x.bi]) ? 'BDR' : 'DROTHER'; if (l.length > 1) for (const x of w) { x.use = false; const y = out.find(z => z.a === x.b && z.ai === x.bi && z.b === x.a); if (y) y.use = false; } }
  return out.filter(x => !cut.has(x));
}
function osRoutes(L, r, p, adj) {
  const id = (rn, pid) => rn + '|' + pid, D = { [id(r.name, p.pid)]: { d: 0, via: [] } }, done = new Set(), out = [], E = adj.filter(e => e.use).slice();
  // réseau à diffusion : deux sites reliés au même hub se voient à travers le DR, avec leur propre adresse comme prochain saut
  for (const x of adj) if (x.use) for (const y of adj) if (y.use && y.a === x.b && y.ai === x.bi && y.b !== x.a && osDR(L.R[x.a].ifs[x.ai])) E.push({ ...x, b: y.b, bi: y.bi, bpid: y.bpid, ip: y.ip });
  const mine = new Set(Object.values(r.ifs).map(i => osIf(r, i)).filter(o => o && o.p === p).map(o => String(o.area)));
  for (;;) { const k = Object.keys(D).filter(x => !done.has(x)).sort((a, b) => D[a].d - D[b].d)[0]; if (!k) break; done.add(k); const n = D[k]; for (const e of E) if (id(e.a, e.pid) === k) { const t = id(e.b, e.bpid), d = n.d + e.cost, via = n.via.length ? n.via : [{ ifn: e.ai, nh: e.ip }]; if (!D[t] || d < D[t].d) D[t] = { d, via }; else if (d === D[t].d && !done.has(t)) D[t].via = [...D[t].via, ...via]; } }
  for (const [k, n] of Object.entries(D)) { if (!n.via.length) continue; const [rn, pid] = k.split('|'), R = L.R[rn], P = R.ospf[pid]; for (const i of Object.values(R.ifs)) { const o = osIf(R, i); if (!o || o.p !== P || !ifUp(L, R, i)) continue; const mp = osType(i) === 'POINT_TO_MULTIPOINT', m = mp || (isLo(i.name) && i.os.net !== 'p2p') ? FULL : i.mask; for (const v of n.via) out.push({ p: netOf(i.ip, m), m, nh: v.nh, via: v.nh, ifn: v.ifn, code: mine.has(String(o.area)) ? 'O' : 'O IA', ad: 110, met: n.d + (mp ? 0 : osCost(i)) }); } }
  const best = new Map(); for (const e of out) { const k = e.p + '/' + e.m, o = best.get(k); if (!o || e.code.length < o[0].code.length || (e.code === o[0].code && e.met < o[0].met)) best.set(k, [e]); else if (e.met === o[0].met && e.code === o[0].code && !o.some(x => x.nh === e.nh)) o.push(e); }
  return [...best.values()].flat();
}

// ================================================================ BGP : sessions (voisins dynamiques compris) et chemins
const nbCfg = (r, k) => { const n = r.bgp.nb[k]; if (!n) return null; const g = n.pg && r.bgp.nb[n.pg]; return g ? { ...n, ras: g.ras ?? n.ras, nhs: n.nhs || g.nhs, rrc: n.rrc || g.rrc, deforig: n.deforig || g.deforig, shut: n.shut || g.shut, pgn: n.pg } : { ...n }; };
const bgRid = (L, r) => { if (r.bgp.rid != null) return r.bgp.rid; let lo = null, any = 0; for (const i of Object.values(r.ifs)) if (i.vrf === '' && i.ip != null && !i.shut) { if (isLo(i.name)) lo = Math.max(lo ?? 0, i.ip); else any = Math.max(any, i.ip); } return lo ?? any; };
function bgp(L) {
  const C = L.c, S = [], Rs = Object.values(L.R).filter(r => r.bgp), rib = (r, d) => nextHop(L, r.name, '', d);
  for (const a of Rs) for (const k of Object.keys(a.bgp.nb)) {
    const n = nbCfg(a, k), ip = ip2n(k); if (n.isPg || ip == null) continue; const s = { a: a.name, ip, st: 'Idle', cfg: n, rx: 0 }; S.push(s); if (n.shut || n.ras == null) { if (n.shut) s.st = 'Idle (Admin)'; continue; }
    const g = rib(a, ip); if (!g || !ifUp(L, a, a.ifs[g.ifn])) continue; const me = a.ifs[g.ifn].ip; s.ifn = g.ifn; s.me = me; s.st = 'Active'; const w = walk(L, a.name, '', { src: me, dst: ip, proto: 'tcp', dp: 179, len: 60 }); if (!w.ok || w.end.host) continue; const b = L.R[w.end.r]; if (!b.bgp || !walk(L, b.name, '', { src: ip, dst: me, proto: 'tcp', sp: 179, len: 60 }).ok) continue;
    let m = nbCfg(b, n2ip(me)), dyn = false; if (!m) { const l = b.bgp.listen.slice().sort((x, y) => bits(y.m) - bits(x.m)).find(x => netOf(me, x.m) === x.p); if (l && b.bgp.nb[l.pg]) { m = { ...nbCfg(b, l.pg), isPg: false, pgn: l.pg }; dyn = true; } } if (!m || m.shut || m.ras == null) continue;
    if (n.ras !== b.bgp.as || m.ras !== a.bgp.as) { s.st = 'Idle'; s.bad = n.ras !== b.bgp.as ? [n.ras, b.bgp.as] : [m.ras, a.bgp.as]; continue; } s.st = 'Established'; s.b = b.name; if (dyn) S.push({ a: b.name, ip: me, me: ip, st: 'Established', cfg: m, b: a.name, dyn: true, ifn: (rib(b, me) || {}).ifn, rx: 0 });
  }
  const up = S.filter(s => s.st === 'Established' && S.some(z => z.a === s.b && z.ip === s.me && z.st === 'Established')); S.forEach(s => { if (s.st === 'Established' && !up.includes(s)) s.st = 'Active'; });
  const own = {}, T = {}; for (const r of Rs) { const o = own[r.name] = {}, R = ribOf(L, r.name, ''); for (const n of r.bgp.nets) if (R.some(e => e.p === n.p && e.m === n.m && e.code !== 'B' && e.code !== 'H')) o[n.p + '/' + bits(n.m)] = [{ p: n.p, m: n.m, nh: 0, asp: [], own: 1, w: 32768 }]; T[r.name] = o; }
  const best = l => l.slice().sort((x, y) => (y.w || 0) - (x.w || 0) || x.asp.length - y.asp.length || (y.ext ? 1 : 0) - (x.ext ? 1 : 0) || x.rid - y.rid)[0]; let sig = '';
  for (let k = 0; k < 12; k++) {
    const N = {}; for (const r of Rs) { N[r.name] = Object.fromEntries(Object.entries(own[r.name]).map(([x, l]) => [x, l.slice()])); for (const g of r.bgp.agg) if (Object.values(T[r.name]).some(l => l.length && netOf(l[0].p, g.m) === g.p && bits(l[0].m) > bits(g.m))) N[r.name][g.p + '/' + bits(g.m)] = [{ p: g.p, m: g.m, nh: 0, asp: [], own: 1, agg: 1, w: 32768 }]; }
    for (const s of up) { // s.b annonce à s.a
      const v = L.R[s.b], r = L.R[s.a], z = S.find(x => x.a === s.b && x.ip === s.me), ext = v.bgp.as !== r.bgp.as, vi = v.ifs[z.ifn], out = (e, nh) => { const asp = ext ? [v.bgp.as, ...e.asp] : e.asp; if (asp.includes(r.bgp.as)) return; if (!rib(r, nh) || Object.values(r.ifs).some(i => i.ip === nh)) return; (N[r.name][e.p + '/' + bits(e.m)] ||= []).push({ p: e.p, m: e.m, nh, asp, ext, rid: bgRid(L, v), from: s.ip, frc: z && s.cfg.rrc }); };
      if (z.cfg.deforig) out({ p: 0, m: 0, asp: [] }, s.ip);
      for (const l of Object.values(T[s.b])) { if (!l.length) continue; const e = best(l); if (e.from === s.me) continue; if (!e.own && !e.ext && !ext && !(e.frc || z.cfg.rrc)) continue; if (!e.agg && v.bgp.agg.some(g => g.so && netOf(e.p, g.m) === g.p && bits(e.m) > bits(g.m))) continue; const own_ = e.own, keep = !own_ && (ext ? vi && netOf(e.nh, vi.mask) === netOf(s.me, vi.mask) && !z.cfg.nhs : !(z.cfg.nhs === 'all' || (z.cfg.nhs && e.ext))); out(e, keep ? e.nh : s.ip); }
    }
    const s2 = JSON.stringify(N); for (const r of Rs) T[r.name] = N[r.name]; if (s2 === sig) break; sig = s2;
  }
  const rt = {}; for (const r of Rs) { rt[r.name] = []; for (const l of Object.values(T[r.name])) { if (!l.length) continue; const e = best(l); if (e.own) { if (e.agg) rt[r.name].push({ p: e.p, m: e.m, nh: null, ifn: 'Nu0', code: 'B', ad: 200, met: 0 }); continue; } const g = nextHop(L, r.name, '', e.nh); if (g) rt[r.name].push({ p: e.p, m: e.m, nh: e.nh, via: e.nh, ifn: g.ifn, code: 'B', ad: e.ext ? 20 : 200, met: 0, asp: e.asp }); } }
  for (const s of up) s.rx = Object.values(T[s.a]).filter(l => l.some(e => e.from === s.ip)).length; C.bg = { S, T, rt, best };
}

// ================================================================ calcul complet, jusqu'au point fixe
function compute(L) {
  linkState(L); L.c = { rib: {}, tun: {}, base: {}, adj: [], nego: {}, rec: {}, reg: {}, lk: {}, sm: {}, eg: { nb: [], T: {}, rt: {} }, bg: { S: [], T: {}, rt: {} } };
  settle(L); for (let k = 0; k < 4 && purge(L); k++) settle(L); logs(L);
}
function settle(L) {
  const C = L.c, Rs = Object.values(L.R); let sig = '';
  for (let pass = 0; pass < 24; pass++) {
    const nr = {}; for (const r of Rs) { nr[r.name] = {}; for (const v of vrfs(r)) { const b = baseRib(L, r, v), dyn = []; for (const p of Object.values(r.ospf)) if (p.vrf === v) dyn.push(...osRoutes(L, r, p, C.adj)); if (v === '') dyn.push(...(C.eg.rt[r.name] || []), ...(C.bg.rt[r.name] || [])); const m = mergeRib(b, [...addStatics(L, r, v, b, dyn), ...dyn]); nr[r.name][v] = v === '' ? nhrpRoutes(L, r, m) : m; } }
    C.rib = nr; C.lk = {}; C.sm = {}; const nb = {}, nt = {};
    for (const r of Rs) for (const i of Object.values(r.ifs)) if (i.tun) {
      const k = r.name + '|' + i.name, t = i.tun, s = tunSrc(r, i), mg = t.mode === 'mgre', dn = why => { nb[k] = { up: false, why }; };
      if (i.shut) { dn('admin'); continue; } if (t.src == null || (!mg && t.dst == null)) { dn('cfg'); continue; } if (!s || !ifUp(L, r, s.i)) { dn('src'); continue; } if (s.i.vrf !== t.vrf) { dn('vrf'); continue; }
      const to = mg ? i.nh.nhs.map(h => nhsNb(i, h)).filter(x => x != null) : [t.dst], gs = to.map(x => nextHop(L, r.name, t.vrf, x)); if (!mg && !gs[0]) { dn('route'); continue; }
      if (C.rec[k] || gs.some(g => g && g.ifn === i.name)) { C.rec[k] = true; dn('rec'); continue; }
      if (!mg && t.prot) { const n = sess(L, r.name, i, t.dst); if (!n.ok) { dn('sa'); continue; } } if (t.mode === 'ipsec' && !t.prot) { dn('noprot'); continue; } nb[k] = { up: true };
    }
    C.base = nb; C.lk = {}; register(L); for (const [k, b] of Object.entries(nb)) { const { i } = spokeOf(L, k); nt[k] = b.up && i.ifst && i.nh.nhs.length && !regOk(L, k) ? { up: false, why: 'nhrp' } : b; } C.tun = nt;
    const H = hearing(L); eigrp(L, H); C.adj = osAdj(L, H); bgp(L);
    const s2 = JSON.stringify([nt, C.reg, C.adj, C.eg.nb, C.eg.rt, C.bg.S, C.bg.rt, nr], (q, v) => q === 't0' || q === 'last' || q === 's' || q === 'cfg' ? undefined : v); if (s2 === sig) break; sig = s2;
  }
}
// Sessions IPsec utiles à un routeur : { k: 'Tu0|<adresse>', i, nb, n } pour chaque pair connu ou tenté
function peersOf(L, rn) {
  const r = L.R[rn], out = []; for (const i of Object.values(r.ifs)) if (i.tun && !i.shut) { const k = rn + '|' + i.name, s = new Set(); if (i.tun.mode !== 'mgre') { if (i.tun.dst != null) s.add(i.tun.dst); } else { i.nh.maps.forEach(m => s.add(m.nbma)); i.nh.nhs.forEach(h => { const x = nhsNb(i, h); if (x != null) s.add(x); }); Object.values(cacheOf(L, k)).forEach(e => { if (!e.loc) s.add(e.nbma); }); Object.entries(L.st.pend).forEach(([q, e]) => { if (q.startsWith(k + '|') && e.nb) s.add(e.nb); }); } for (const nb of s) out.push({ k: i.name + '|' + nb, i, nb, n: i.tun.prot ? sess(L, rn, i, nb) : null }); } return out;
}

// ================================================================ journaux et debug
const OSD = '%OSPF-5-ADJCHG: Process ';
const dbg = (L, rn, f, head, more = []) => { const d = L.R[rn].dbg; if (!d[f] && !d.pkt) return; emit(L, rn, head); if (d.pkt) more.forEach(x => emit(L, rn, x)); };
const pktHead = (sz, fl, id, a, b, c) => [' (F) afn: AF_IP(1), type: IP(800), hop: 255, ver: 1', '     shtl: 4(NSAP), sstl: 0(NSAP)', `     pktsz: ${sz} extoff: 52`, ` (M) flags: "${fl}", reqid: ${id} `, `     src NBMA: ${a}`, `     src protocol: ${b}, dst protocol: ${c}`];
const authL = i => i.nh.auth ? ['Authentication Extension(7):', `  type:Cleartext(1), data:${i.nh.auth} `] : [];
const RID = k => hash(k) % 60 + 10;
// Une demande d'enregistrement, vue du site et du hub
function dbgReg(L, k, g) {
  const { r, i } = spokeOf(L, k), id = RID(k), me = n2ip(i.ip), src = tunSrc(r, i), nm = longIf(i.name), H = g.hub && L.R[g.hub], hn = g.hif && longIf(g.hif); if (!src || ['cfg', 'intf'].includes(g.why)) return;
  if (g.why === 'map') { dbg(L, r.name, 'nhrp', `NHRP: Unable to send Registration - no NHSes configured with a known NBMA address on ${nm}`); return; }
  dbg(L, r.name, 'nhrp', `NHRP: Send Registration Request via ${nm} vrf: global(0x0), packet size: 105`, [` src: ${me}, dst: ${n2ip(g.ip)}`, ...pktHead(105, i.nh.nouniq ? 'nat ' : 'unique nat ', id, n2ip(src.ip), me, n2ip(g.ip)), ' (C-1) code: no error(0), flags: none', `       prefix: 32, mtu: 9976, hd_time: ${holdOf(i)}`, ...authL(i)]);
  if (!H) { dbg(L, r.name, 'nhrp', `NHRP: Setting retrans delay to 2 for nhs dst ${n2ip(g.ip)}`); return; }
  dbg(L, H.name, 'nhrp', `NHRP: Receive Registration Request via ${hn} vrf: global(0x0), packet size: 105`, [...pktHead(105, i.nh.nouniq ? 'nat ' : 'unique nat ', id, n2ip(src.ip), me, n2ip(g.ip)), ...authL(i)]);
  if (g.why === 'auth') { for (const x of [H.name]) dbgE(L, x, `NHRP: Authentication failure for ${me} on ${hn}`); dbg(L, r.name, 'nhrp', `NHRP: Setting retrans delay to 2 for nhs dst ${n2ip(g.ip)}`); return; }
  if (g.why === 'hub' || g.why === 'nhs') return; const code = g.why === 'uniq' ? 'unique address registered already(14)' : 'no error(0)', rp = [...pktHead(125, i.nh.nouniq ? 'nat ' : 'unique nat ', id, n2ip(src.ip), me, n2ip(g.ip)), ` (C-1) code: ${code}, flags: none`, `       prefix: 32, mtu: 9976, hd_time: ${holdOf(i)}`];
  dbg(L, H.name, 'nhrp', `NHRP: Send Registration Reply via ${hn} vrf: global(0x0), packet size: 125`, rp); dbg(L, r.name, 'nhrp', `NHRP: Receive Registration Reply via ${nm} vrf: global(0x0), packet size: 125`, rp);
}
const dbgE = (L, rn, t) => { const d = L.R[rn].dbg; if (d.nhrp || d.pkt || d.err) emit(L, rn, t); };
function dbgRes(L, r, i, ip, g, ok, why) {
  const nm = longIf(i.name), me = n2ip(i.ip), src = n2ip(tunSrc(r, i).ip), id = RID(r.name + ip), hn = longIf(g.hif), hd = pktHead(85, 'router auth src-stable nat ', id, src, me, n2ip(ip));
  dbg(L, r.name, 'nhrp', `NHRP: Send Resolution Request via ${nm} vrf: global(0x0), packet size: 85`, [` src: ${me}, dst: ${n2ip(ip)}`, ...hd]); dbg(L, g.hub, 'nhrp', `NHRP: Receive Resolution Request via ${hn} vrf: global(0x0), packet size: 85`, hd); if (why === 'nohop') { dbgE(L, r.name, `NHRP: Resolution of ${n2ip(ip)} failed: no entry on the NHS`); return; }
  dbg(L, g.hub, 'nhrp', `NHRP: Forwarding Resolution Request via ${hn} vrf: global(0x0), packet size: 105`); if (!ok) { emitR(L, r, ip, id); return; } dbg(L, ok.b, 'nhrp', `NHRP: Receive Resolution Request via ${nm} vrf: global(0x0), packet size: 105`); dbg(L, ok.b, 'nhrp', `NHRP: Send Resolution Reply via ${nm} vrf: global(0x0), packet size: 133`);
  dbg(L, r.name, 'nhrp', `NHRP: Receive Resolution Reply via ${nm} vrf: global(0x0), packet size: 133`, [` (C-1) code: no error(0), flags: none`, `       prefix: ${bits(ok.M)}, mtu: 9976, hd_time: ${HOLD}`, `       client NBMA: ${n2ip(ok.nb)}`]);
}
const emitR = (L, r, ip, id) => dbg(L, r.name, 'nhrp', `NHRP-RATE: Retransmitting Resolution Request for ${n2ip(ip)}, reqid ${id}, (retrans ivl 4 sec)`);
function logs(L) {
  const C = L.c, st = L.st, ifs = {}, adj = {}, sa = {}, eg = {}, bg = {}, reg = {};
  for (const r of Object.values(L.R)) for (const i of Object.values(r.ifs)) ifs[r.name + '|' + i.name] = i.shut ? 'a' : i.pd ? 'd' : lineUp(L, r, i) ? 'u' : 'l';
  for (const a of C.adj) adj[`${a.a}|${a.ai}|${a.b}`] = { st: a.st, rid: a.rid, pid: a.pid }; for (const n of C.eg.nb) eg[`${n.a}|${n.ai}|${n.b}`] = { st: n.st, ip: n.ip };
  for (const s of C.bg.S) if (s.st === 'Established') bg[`${s.a}|${s.dyn ? '*' : ''}${n2ip(s.ip)}`] = 1; for (const rn of Object.keys(L.R)) for (const p of peersOf(L, rn)) if (p.n && p.n.ok) sa[rn + '|' + p.k] = 1;
  for (const [k, v] of Object.entries(ifs)) {
    const o = st.ifs[k]; if (o === v) continue; const [rn, ifn] = split(k), n = longIf(ifn); st.t['if' + k] = now(); if (o == null && v !== 'u') { if (C.rec[k]) rec(k); continue; }
    if (!isLo(ifn) && !isTu(ifn) && o != null) { if (v === 'a') emit(L, rn, `%LINK-5-CHANGED: Interface ${n}, changed state to administratively down`); else if (o !== 'l') emit(L, rn, `%LINK-3-UPDOWN: Interface ${n}, changed state to ${v === 'd' ? 'down' : 'up'}`); }
    if (C.rec[k] && !st.rec[k]) rec(k); if ((v === 'u') !== (o === 'u')) emit(L, rn, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${n}, changed state to ${v === 'u' ? 'up' : 'down'}`);
  }
  function rec(k) { const [rn, ifn] = split(k); emit(L, rn, `%ADJ-5-PARENT: Midchain parent maintenance for IP midchain out of ${longIf(ifn)} - looped chain attempting to stack`); emit(L, rn, `%TUN-5-RECURDOWN: ${longIf(ifn)} temporarily disabled due to recursive routing`); }
  const pe = k => { const a = k.split('|'); return [a[0], n2ip(+a[2])]; };
  for (const k of Object.keys(sa)) if (!st.sa[k]) { st.t['sa' + k] = now(); const [rn, p] = pe(k); ikeOk(L, k); emit(L, rn, `%CRYPTO-5-SESSION_STATUS: Crypto tunnel is UP  .  Peer ${p}:500       Id: ${p}`); }
  for (const k of Object.keys(st.sa)) if (!sa[k]) { const [rn, p] = pe(k); delete st.cnt[k]; emit(L, rn, `%CRYPTO-5-SESSION_STATUS: Crypto tunnel is DOWN. Peer ${p}:500       Id: ${p}`); }
  // NHRP : un changement d'état du NHS, puis son message si « logging dmvpn » est posé
  for (const [k, l] of Object.entries(C.reg)) l.forEach(g => {
    const q = k + '|' + g.ip, w = g.ok ? 'ok' : g.why, o = st.reg[q]; reg[q] = w; if (o === w) return; st.t['reg' + q] = now(); const { r, i } = spokeOf(L, k), s = tunSrc(r, i); dbgReg(L, k, g);
    if (w === 'uniq') emit(L, r.name, '%NHRP-3-PAKREPLY: Receive Registration Reply packet with error - unique address registered already(14)');
    if (r.logd && s && (g.ok || o === 'ok')) emit(L, r.name, `%DMVPN-5-NHRP_NHS_${g.ok ? 'UP' : 'DOWN'}: ${longIf(i.name)}: Next Hop Server : (Tunnel: ${n2ip(g.ip)} NBMA: ${g.nb == null ? 'UNKNOWN' : n2ip(g.nb)} ) for (Tunnel: ${n2ip(i.ip)} NBMA: ${n2ip(s.ip)}) is ${g.ok ? 'UP' : 'DOWN, Reason: External(NHRP: no error)'}`);
  });
  for (const [k, a] of Object.entries(eg)) { const o = st.eg[k]; if (o && o.st === a.st) continue; st.t['eg' + k] = now(); const [rn, ifn] = k.split('|'), h = `%DUAL-5-NBRCHANGE: EIGRP-IPv4 ${L.R[rn].eig.as}: Neighbor ${n2ip(a.ip)} (${longIf(ifn)}) is `; if (a.st === 'up' || !o) emit(L, rn, h + 'up: new adjacency'); if (a.st === 'half') emit(L, rn, h + 'down: retry limit exceeded'); }
  for (const [k, o] of Object.entries(st.eg)) if (!eg[k]) { const [rn, ifn] = k.split('|'), r = L.R[rn]; if (r && r.eig) emit(L, rn, `%DUAL-5-NBRCHANGE: EIGRP-IPv4 ${r.eig.as}: Neighbor ${n2ip(o.ip)} (${longIf(ifn)}) is down: ${ifUp(L, r, r.ifs[ifn]) ? 'holding time expired' : 'interface down'}`); }
  for (const [k, a] of Object.entries(adj)) { const o = st.adj[k], [rn, ifn] = k.split('|'); if (o && o.st === a.st) continue; st.t['ad' + k] = now(); const h = `${OSD}${a.pid}, Nbr ${n2ip(a.rid)} on ${longIf(ifn)} from `; if (a.st === 'FULL' || a.st === 'flap') emit(L, rn, h + 'LOADING to FULL, Loading Done'); if (a.st === 'flap') emit(L, rn, h + 'FULL to DOWN, Neighbor Down: Adjacency forced to reset'); }
  for (const [k, a] of Object.entries(st.adj)) if (a.st === 'FULL' && (!adj[k] || !['FULL', 'flap'].includes(adj[k].st))) { const [rn, ifn] = k.split('|'), i = L.R[rn] && L.R[rn].ifs[ifn]; emit(L, rn, `${OSD}${a.pid}, Nbr ${n2ip(a.rid)} on ${longIf(ifn)} from FULL to DOWN, Neighbor Down: ${i && ifUp(L, L.R[rn], i) ? 'Dead timer expired' : 'Interface down or detached'}`); }
  for (const k of Object.keys(bg)) if (!st.bg[k]) { st.t['bg' + k] = now(); const [rn, ip] = split(k); emit(L, rn, `%BGP-5-ADJCHANGE: neighbor ${ip} Up `); } for (const k of Object.keys(st.bg)) if (!bg[k]) { const [rn, ip] = split(k); emit(L, rn, `%BGP-5-ADJCHANGE: neighbor ${ip} Down Peer closed the session`); }
  const why = {}; for (const rn of Object.keys(L.R)) for (const p of peersOf(L, rn)) if (p.n && !p.n.ok) { const k = rn + '|' + p.k; why[k] = p.n.stage + p.n.code; if (st.why[k] !== why[k]) { if (L.R[rn].dbg.ike) ikeKo(L, k); if (L.R[rn].dbg.isa) isaKo(L, k); } }
  Object.assign(st, { ifs, adj, sa, eg, bg, reg, why, rec: { ...C.rec } });
}
const SID = '(SESSION ID = 1,SA ID = 1)';
function ikeHead(L, k) { const [rn, ifn, nb] = k.split('|'), r = L.R[rn], i = r.ifs[ifn], s = tunSrc(r, i), a = n2ip(s ? s.ip : 0), b = n2ip(+nb), f = `/VRF i0:f${i.tun.vrf ? 1 : 0}] \n`; return { r, i, a, b, n: sess(L, rn, i, +nb), snd: x => emit(L, rn, `IKEv2:${SID}:Sending Packet [To ${b}:500/From ${a}:500${f}${x}`), rcv: x => emit(L, rn, `IKEv2:${SID}:Received Packet [From ${b}:500/To ${a}:500${f}${x}`), say: x => emit(L, rn, `IKEv2:${SID}:${x}`), err: x => emit(L, rn, `IKEv2-ERROR:${SID}:: ${x}`) }; }
function ikeOk(L, k) { if (!L.R[k.split('|')[0]].dbg.ike) return; const h = ikeHead(L, k); if (h.n.v1) return; h.snd('IKEv2 IKE_SA_INIT Exchange REQUEST'); h.rcv('IKEv2 IKE_SA_INIT Exchange RESPONSE'); h.snd('IKEv2 IKE_AUTH Exchange REQUEST'); h.rcv('IKEv2 IKE_AUTH Exchange RESPONSE'); h.say('Verification of peer\'s authenctication data PASSED'); h.say('Session with IKE ID PAIR (' + h.b + ', ' + h.a + ') is UP'); }
function ikeKo(L, k) {
  const h = ikeHead(L, k), n = h.n; if (n.ok || !(h.r.ipsp[h.i.tun.prot] || {}).prof) return; if (n.stage === 'cfg') { h.err(n.dbg || 'Failed to initiate sa'); return; }
  h.snd('IKEv2 IKE_SA_INIT Exchange REQUEST'); if (n.stage === 'timeout') { h.say('Retransmitting packet'); h.err('Maximum number of retransmissions reached'); return; } h.rcv('IKEv2 IKE_SA_INIT Exchange RESPONSE'); if (n.stage === 'init') { h.err(n.dbg); return; }
  if (!/Failed to locate|not configured/.test(n.dbg)) { h.snd('IKEv2 IKE_AUTH Exchange REQUEST'); h.rcv('IKEv2 IKE_AUTH Exchange RESPONSE'); if (n.stage === 'child') h.say('Verification of peer\'s authenctication data PASSED'); } h.err(n.dbg);
}
function isaKo(L, k) {
  const h = ikeHead(L, k), n = h.n, say = x => emit(L, h.r.name, 'ISAKMP: (0):' + x); if (n.ok || (h.r.ipsp[h.i.tun.prot] || {}).prof) return; say('beginning Main Mode exchange'); say(`sending packet to ${h.b} my_port 500 peer_port 500 (I) MM_NO_STATE`);
  if (n.stage === 'timeout' || n.stage === 'cfg') { say('retransmitting phase 1 MM_NO_STATE...'); return; } if (n.stage === 'init') { say(n.dbg); return; } say(`received packet from ${h.b} dport 500 sport 500 Global (I) MM_NO_STATE`); if (n.stage === 'auth') { say(n.dbg); return; }
  say(`SA has been authenticated with ${h.b}`); say('phase 2 SA policy not acceptable!');
}

// ================================================================ ping et traceroute, aller et retour
// Résultat : '!' succès, 'U' pas de route, 'M' trop gros avec DF, '.' silence. Avec x.cnt, le trafic est réel : il déclenche NHRP.
function srcFor(L, rn, v, dst) { const g = nextHop(L, rn, v, dst); return g ? L.R[rn].ifs[g.ifn].ip : null; }
function back(L, w, p, trg) { const e = w.end; return e.host ? walk(L, e.r, L.R[e.r].ifs[e.ifn].vrf, p, null, 0, trg) : walk(L, e.r, e.vrf, p, null, 0, trg); }
function ping(L, rn, v, dst, src, x = {}, trg = null) {
  if (src == null) { src = srcFor(L, rn, v, dst); if (src == null) return 'U'; }
  const w = walk(L, rn, v, { src, dst, ...x }, null, 0, trg); if (!w.ok) return w.why === 'A' ? (w.at === rn ? '.' : 'U') : w.why === 'U' && w.at === rn ? '.' : w.why;
  const b = back(L, w, { src: dst, dst: src, ...x }, trg); return b.ok ? '!' : '.';
}
// Un vrai flux : le premier paquet, les événements NHRP qu'il provoque, puis les suivants
function flow(L, rn, v, dst, src, n, x = {}) { const trg = [], a = ping(L, rn, v, dst, src, { ...x, cnt: 1 }, trg); if (trg.length) react(L, trg); return n > 1 ? ping(L, rn, v, dst, src, { ...x, cnt: n - 1 }) : a; }
const hostOf = (L, n) => (L.spec.hosts || []).find(z => z.n === n);
function hostPing(L, name, dst, x = {}, trg = null) {
  const h = hostOf(L, name), d = hostOf(L, dst); if (!h) return false; const r = L.R[h.r]; if (!hostOk(L, r, h)) return false;
  const src = ip2n(h.ip), to = d ? ip2n(d.ip) : ip2n(dst), w = walk(L, h.r, r.ifs[h.ifn].vrf, { src, dst: to, ...x }, h.ifn, 0, trg); if (!w.ok || (d && (!w.end.host || w.end.host.n !== d.n))) return false;
  const b = back(L, w, { src: to, dst: src, ...x }, trg); return b.ok && !!b.end.host && b.end.host.n === h.n;
}
// Chemin d'un hôte à l'autre, routeurs traversés. warm : après un premier échange, sur une copie (l'état réel ne bouge pas)
function hostPath(L, a, b, warm) { const M = warm ? whatIf(L, () => {}) : L; if (warm) for (let k = 0; k < 3; k++) { const t = []; hostPing(M, a, b, {}, t); if (!react(M, t)) break; } const h = hostOf(M, a), d = hostOf(M, b), w = walk(M, h.r, M.R[h.r].ifs[h.ifn].vrf, { src: ip2n(h.ip), dst: ip2n(d.ip) }, h.ifn); return w.ok ? [h.r, ...w.hops.filter(x => M.R[x.r]).map(x => x.r)] : []; }
const whatIf = (L, f) => { const M = restore(L.spec, snapshot(L)); M.mute = true; f(M); compute(M); return M; };

// ================================================================ running-config
const adT = x => x.wc === FULL ? 'any' : x.wc === 0 ? 'host ' + n2ip(x.ip) : `${n2ip(x.ip)} ${n2ip(x.wc)}`;
const PN = { 500: 'isakmp', 4500: 'non500-isakmp', 53: 'domain', 123: 'ntp', 80: 'www', 23: 'telnet', 22: '22', 179: 'bgp' };
const aclText = x => `${x.act} ${x.proto} ${adT(x.s)}${x.sp != null ? ' eq ' + (PN[x.sp] || x.sp) : ''} ${adT(x.d)}${x.dp != null ? ' eq ' + (PN[x.dp] || x.dp) : ''}`;
const srcTxt = s => typeof s === 'number' ? n2ip(s) : longIf(s);
const tsetTxt = t => { const m = /^(aes|gcm)-(\d+)$/.exec(t.enc); return m[1] === 'gcm' ? `esp-gcm ${m[2] === '128' ? '' : m[2]}`.trim() : `esp-aes ${m[2] === '128' ? '' : m[2] + ' '}${t.int ? 'esp-' + t.int + '-hmac' : ''}`.trim(); };
const egLines = (z, as) => as == null ? [...(z.hello ? ['   hello-interval ' + z.hello] : []), ...(z.hold ? ['   hold-time ' + z.hold] : []), ...(z.pass ? ['   passive-interface'] : []), ...(z.sums || []).map(s => `   summary-address ${n2ip(s.p)} ${n2ip(s.m)}`), ...(z.nonhs ? ['   no next-hop-self'] : []), ...(z.nosh ? ['   no split-horizon'] : [])]
  : [...(z.hello ? [` ip hello-interval eigrp ${as} ${z.hello}`] : []), ...(z.hold ? [` ip hold-time eigrp ${as} ${z.hold}`] : []), ...(z.nonhs ? [` no ip next-hop-self eigrp ${as}`] : []), ...(z.nosh ? [` no ip split-horizon eigrp ${as}`] : []), ...(z.sums || []).map(s => ` ip summary-address eigrp ${as} ${n2ip(s.p)} ${n2ip(s.m)}`)];
// Une valeur par défaut ne s'écrit qu'avec « all » ; un « no » explicite s'écrit toujours
function ifText(r, i, all) {
  const o = ['interface ' + longIf(i.name)], t = i.tun, n = i.nh, add = (c, x) => { if (c) o.push(' ' + x); }, mg = !!t && t.mode === 'mgre', am = all && mg;
  add(i.desc, 'description ' + i.desc); add(i.bw, 'bandwidth ' + i.bw); add(i.vrf, 'vrf forwarding ' + i.vrf); o.push(i.dhcp ? ' ip address dhcp' : i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address'); add(t, 'no ip redirects');
  add(i.acg, `ip access-group ${i.acg} in`); add(i.acgOut, `ip access-group ${i.acgOut} out`); add(i.mtu, 'ip mtu ' + i.mtu); for (const [as, z] of Object.entries(i.egs)) o.push(...egLines(z, as));
  if (n) { add(n.auth, 'ip nhrp authentication ' + n.auth); n.maps.forEach(m => o.push(` ip nhrp map ${n2ip(m.ip)} ${n2ip(m.nbma)}`)); n.mc.forEach(m => { if (m !== 'dynamic') o.push(' ip nhrp map multicast ' + n2ip(m)); }); if (!n.mc.includes('dynamic')) add(mg, 'no ip nhrp map multicast dynamic'); else add(am, 'ip nhrp map multicast dynamic'); if (n.id == null) add(mg, 'no ip nhrp network-id'); else add(am || (n.id !== 'auto' && !(mg && n.id === nhDef(i))), 'ip nhrp network-id ' + (nhId(i) ?? n.id)); add(am || holdOf(i) !== HOLD, 'ip nhrp holdtime ' + holdOf(i)); n.nhs.forEach(h => o.push(` ip nhrp nhs ${n2ip(h.ip)}${h.nbma != null ? ' nbma ' + n2ip(h.nbma) : ''}${h.mc ? ' multicast' : ''}`)); add(!n.nouniq, 'no ip nhrp registration no-unique'); add(am && n.nouniq, 'ip nhrp registration no-unique'); add(!n.short, 'no ip nhrp shortcut'); add(am && n.short, 'ip nhrp shortcut'); add(n.redir, 'ip nhrp redirect'); }
  add(i.mss, 'ip tcp adjust-mss ' + i.mss); const s = i.os; add(s.net, 'ip ospf network ' + { p2p: 'point-to-point', p2mp: 'point-to-multipoint', bcast: 'broadcast', nbma: 'non-broadcast' }[s.net]); add(s.hello, 'ip ospf hello-interval ' + s.hello); add(s.dead, 'ip ospf dead-interval ' + s.dead); add(s.prio != null, 'ip ospf priority ' + s.prio); add(s.mtuIgn, 'ip ospf mtu-ignore'); add(s.pid != null, `ip ospf ${s.pid} area ${s.area}`); add(s.cost, 'ip ospf cost ' + s.cost);
  add(i.dly, 'delay ' + i.dly); add(i.ifst, 'if-state nhrp'); if (t) { add(t.src != null, 'tunnel source ' + srcTxt(t.src)); add(t.mode === 'mgre', 'tunnel mode gre multipoint'); add(t.mode === 'ipsec', 'tunnel mode ipsec ipv4'); add(t.dst != null && t.mode !== 'mgre', 'tunnel destination ' + n2ip(t.dst || 0)); add(t.key != null, 'tunnel key ' + t.key); add(t.vrf, 'tunnel vrf ' + t.vrf); add(t.prot, 'tunnel protection ipsec profile ' + t.prot); }
  add(i.shut, 'shutdown'); return o;
}
const nbLines = (k, n) => [...(n.isPg ? [`neighbor ${k} peer-group`] : []), ...(n.ras != null ? [`neighbor ${k} remote-as ${n.ras}`] : []), ...(n.pg ? [`neighbor ${k} peer-group ${n.pg}`] : []), ...(n.desc ? [`neighbor ${k} description ${n.desc}`] : []), ...(n.shut ? [`neighbor ${k} shutdown`] : [])];
const nbAf = (k, n) => [...(n.rrc ? [`neighbor ${k} route-reflector-client`] : []), ...(n.nhs ? [`neighbor ${k} next-hop-self${n.nhs === 'all' ? ' all' : ''}`] : []), ...(n.deforig ? [`neighbor ${k} default-originate`] : [])];
function runText(r, all) {
  const o = ['!', 'version 17.12', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', '!', 'hostname ' + r.host, '!'];
  for (const [n, v] of Object.entries(r.vrf)) o.push('vrf definition ' + n, ...(v.rd ? [' rd ' + v.rd] : []), ' !', ...(v.af4 ? [' address-family ipv4', ' exit-address-family'] : []), '!'); if (r.logd) o.push('logging dmvpn', '!');
  for (const p of Object.values(r.prop)) o.push(`crypto ikev2 proposal ${p.name} `, ...['enc encryption', 'int integrity', 'prf prf', 'grp group'].flatMap(x => { const [f, w] = x.split(' '); return p[f].length ? [` ${w} ${p[f].join(' ')}`] : []; }), '!');
  for (const [n, p] of Object.entries(r.pol)) o.push(`crypto ikev2 policy ${n} `, ...(p.fvrf ? [' match fvrf ' + (p.fvrf === '*' ? 'any' : p.fvrf)] : []), ...p.props.map(x => ' proposal ' + x), '!');
  for (const [n, k] of Object.entries(r.kr)) o.push('crypto ikev2 keyring ' + n, ...Object.entries(k).flatMap(([pn, p]) => [' peer ' + pn, ...(p.addr != null ? [`  address ${n2ip(p.addr)}${p.mask !== FULL ? ' ' + n2ip(p.mask) : ''}`] : []), ...(p.psk ? ['  pre-shared-key ' + p.psk] : []), ' !']), '!');
  for (const [n, p] of Object.entries(r.prof)) o.push('crypto ikev2 profile ' + n, ...(p.fvrf ? [' match fvrf ' + (p.fvrf === '*' ? 'any' : p.fvrf)] : []), ...p.match.map(m => ` match identity remote address ${n2ip(m.ip)} ${m.mask ? n2ip(m.mask) + ' ' : ''}`), ...(p.authR ? [' authentication remote ' + p.authR] : []), ...(p.authL ? [' authentication local ' + p.authL] : []), ...(p.kr ? [' keyring local ' + p.kr] : []), ...(p.dpd ? [` dpd ${p.dpd.join(' ')}`] : []), '!');
  for (const p of isaOf(r)) o.push('crypto isakmp policy ' + p.n, ` encryption ${p.enc}`, ...(p.hash !== 'sha' ? [' hash ' + p.hash] : []), ...(p.auth !== 'rsa-sig' ? [' authentication ' + p.auth] : []), ...(p.grp !== '1' ? [' group ' + p.grp] : []));
  for (const k of r.isk) o.push(`crypto isakmp key ${k.key} address ${n2ip(k.addr)}${k.mask !== FULL ? '        ' + (k.mask ? n2ip(k.mask) : '') : ''}`.trimEnd()); if (Object.keys(r.isa).length) o.push('!');
  for (const [n, t] of Object.entries(r.tset)) o.push(`crypto ipsec transform-set ${n} ${tsetTxt(t)} `, ' mode ' + t.mode, '!');
  for (const [n, p] of Object.entries(r.ipsp)) o.push('crypto ipsec profile ' + n, ...(p.tset ? [` set transform-set ${p.tset} `] : []), ...(p.pfs ? [' set pfs group' + p.pfs] : []), ...(p.prof ? [' set ikev2-profile ' + p.prof] : []), '!');
  for (const n of Object.keys(r.ifs).sort((a, b) => ifRank(a) - ifRank(b) || ifOrder(a, b))) o.push(...ifText(r, r.ifs[n], all), '!');
  const e = r.eig; if (e) { const nets = e.nets.map(n => `network ${n2ip(n.p)}${n.cl ? '' : ' ' + n2ip(n.wc)}`), stub = e.stub && 'eigrp stub ' + e.stub.join(' '), rid = e.rid != null && 'eigrp router-id ' + n2ip(e.rid); if (e.name) o.push('router eigrp ' + e.name, ' !', ` address-family ipv4 unicast autonomous-system ${e.as}`, ...Object.entries(e.afi).flatMap(([n, z]) => { const l = egLines(z); return l.length ? ['  !', '  af-interface ' + longIf(n), ...l, '  exit-af-interface'] : []; }), '  !', '  topology base', '  exit-af-topology', ...nets.map(x => '  ' + x), ...(rid ? ['  ' + rid] : []), ...(stub ? ['  ' + stub] : []), ' exit-address-family', '!'); else o.push('router eigrp ' + e.as, ...nets.map(x => ' ' + x), ...e.pass.map(x => ' passive-interface ' + longIf(x)), ...(rid ? [' ' + rid] : []), ...(stub ? [' ' + stub] : []), '!'); }
  for (const p of Object.values(r.ospf)) o.push(`router ospf ${p.pid}${p.vrf ? ' vrf ' + p.vrf : ''}`, ...(p.rid != null ? [' router-id ' + n2ip(p.rid)] : []), ...(p.passDef ? [' passive-interface default', ...p.act.map(x => ' no passive-interface ' + longIf(x))] : p.pass.map(x => ' passive-interface ' + longIf(x))), ...p.nets.map(n => ` network ${n2ip(n.p)} ${n2ip(n.wc)} area ${n.area}`), '!');
  const b = r.bgp; if (b) { const N = Object.entries(b.nb).sort((x, y) => y[1].isPg - x[1].isPg); o.push('router bgp ' + b.as, ...(b.rid != null ? [' bgp router-id ' + n2ip(b.rid)] : []), ' bgp log-neighbor-changes', ...b.listen.map(l => ` bgp listen range ${pk(l.p, l.m)} peer-group ${l.pg}`), ...N.flatMap(([k, n]) => nbLines(k, n)).map(x => ' ' + x), ' !', ' address-family ipv4', ...b.nets.map(n => `  network ${n2ip(n.p)} mask ${n2ip(n.m)}`), ...b.agg.map(g => `  aggregate-address ${n2ip(g.p)} ${n2ip(g.m)}${g.so ? ' summary-only' : ''}`), ...N.flatMap(([k, n]) => [...(n.isPg || n.pg ? [] : [`neighbor ${k} activate`]), ...nbAf(k, n)]).map(x => '  ' + x), ' exit-address-family', '!'); }
  for (const s of r.routes) o.push(`ip route ${s.vrf ? 'vrf ' + s.vrf + ' ' : ''}${n2ip(s.p)} ${n2ip(s.m)}${s.ifn ? ' ' + longIf(s.ifn) : ''}${s.nh != null ? ' ' + n2ip(s.nh) : ''}${s.ad !== 1 ? ' ' + s.ad : ''}`); if (r.routes.length) o.push('!');
  for (const [n, a] of Object.entries(r.acl)) o.push('ip access-list extended ' + n, ...a.e.map(x => ` ${x.seq} ${aclText(x)}`), '!');
  o.push('end'); return o.join('\n');
}
const saved = r => r.startup === runText(r) && r.startup !== r.init;

// ================================================================ API des objectifs : c(L, api)
const api = {
  ip2n, n2ip, pk, whatIf, R: (L, rn) => L.R[rn], ifc: (L, rn, ifn = 'Tu0') => (L.R[rn] || { ifs: {} }).ifs[ifn] || null,
  up: (L, rn, ifn = 'Tu0') => lineUp(L, L.R[rn], L.R[rn].ifs[ifn]), addr: (L, rn, ifn, cidr) => { const i = L.R[rn].ifs[ifn]; return !!i && i.ip != null && `${n2ip(i.ip)}/${bits(i.mask)}` === cidr; },
  mgre: (L, rn, ifn = 'Tu0') => { const i = L.R[rn].ifs[ifn]; return !!i && !!i.tun && i.tun.mode === 'mgre'; },
  reg: (L, rn, ifn = 'Tu0') => !!regOk(L, rn + '|' + ifn), regWhy: (L, rn, ifn = 'Tu0') => (L.c.reg[rn + '|' + ifn] || [{ why: 'nhs' }])[0].why || null,
  cache: (L, rn, ip, ifn = 'Tu0') => (L.st.nh[rn + '|' + ifn] || {})[ip2n(ip.split('/')[0]) + '/' + (ip.split('/')[1] || 32)] || null,
  sa: (L, rn, pub, ifn = 'Tu0') => { const i = L.R[rn].ifs[ifn]; if (!i || !i.tun || !i.tun.prot || !tunSrc(L.R[rn], i)) return null; const n = sess(L, rn, i, ip2n(pub)); return n.ok ? n : null; },
  eg: (L, rn, peer) => L.c.eg.nb.some(n => n.a === rn && n.b === peer && n.st === 'up'), os: (L, rn, peer) => { const a = L.c.adj.find(x => x.a === rn && x.b === peer); return !!a && a.st === 'FULL' && a.use; },
  bg: (L, rn, peer) => L.c.bg.S.find(s => s.a === rn && s.b === peer && s.st === 'Established') || null,
  rib: (L, rn, pfx, v) => ribOf(L, rn, v).find(e => pk(e.p, e.m) === pfx) || null, table: (L, rn, v) => ribOf(L, rn, v), route: (L, rn, dst, v) => lpm(ribOf(L, rn, v), ip2n(dst)),
  ping: (L, rn, dst, src, x) => ping(L, rn, '', ip2n(dst), src ? ip2n(src) : null, x) === '!', host: (L, a, b, x) => hostPing(L, a, b, x), path: (L, a, b) => hostPath(L, a, b, false).join(), direct: (L, a, b) => hostPath(L, a, b, true).join(),
  clean: (L, ...rs) => rs.every(r => L.R[r].startup === runText(L.R[r])), saved: (L, ...rs) => rs.every(r => saved(L.R[r])), mtu: (L, rn, ifn = 'Tu0') => ipMtu(L.R[rn], L.R[rn].ifs[ifn]), statics: (L, rn) => L.R[rn].routes.filter(s => s.m !== 0).length,
};
Object.assign(NS, { ip2n, n2ip, bits, validMask, len2mask, netOf, pk, pad, lpad, hash, hms, normIf, longIf, isTu, isLo, ifOrder, clone, FULL, HOLD, now, mkIf, mkOspf, mkEig, mkBgp, mkNb, createLab, snapshot, restore, emit, lineUp, ifUp, peerIf, hostsOn, aclEnt, aclText, lpm, ribOf, nextHop, vrfs, espRoom, tunMtu, ipMtu, walk, tunSrc, tunMate, linked, sess, nhsNb, nhFind, cacheOf, regOk, holdOf, nhId, alive, resolve, react, peersOf, nhDue, RID, DEFPROP, DHN, BW, DLY, egI, egOn, egPass, egMet, egWide, osIf, osPass, osCost, osType, osDR, osPrio, osHello, osDead, osRid, bgRid, nbCfg, compute, dbgReg, ikeKo, isaKo, isaOf, ping, flow, hostPing, hostPath, srcFor, back, ifText, runText, tsetTxt, srcTxt, saved, api });
})(typeof window !== 'undefined' ? window : globalThis);

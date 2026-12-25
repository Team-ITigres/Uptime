/* Uptime — cours CCIE IGP : modèle du réseau, OSPF et EIGRP réunis dans une seule table de routage, sans DOM.
   OSPF : trois instances du même calcul, OSPFv2 (o2), OSPFv3 IPv4 (a4) et OSPFv3 IPv6 (a6). EIGRP : une instance par famille
   d'adresses d'un processus classic ou named (r.eig). Les deux proposent leurs routes à la même RIB ; la distance décide, et
   EIGRP se tait sur ce que la RIB lui a refusé. Moteurs d'origine : cours enaospf et enaeigrp. Ajouts de ce cours : leak-map,
   graceful shutdown, GTSM, prefix suppression, stub router, throttling chiffré, portée des Query, sonde de continuité.
   La configuration ne garde que des chaînes et des nombres, pour se sérialiser telle quelle. */
(function (G) {
'use strict';
// ---------------------------------------------------------------- outils
const ip2n = s => { if (typeof s !== 'string') return null; const p = s.split('.'); if (p.length !== 4) return null; let n = 0; for (const x of p) { if (!/^\d{1,3}$/.test(x)) return null; const v = +x; if (v > 255) return null; n = n * 256 + v; } return n; };
const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const bits = m => { let c = 0; m = m >>> 0; while (m) { c += m & 1; m >>>= 1; } return c; };
const validMask = m => { const inv = (~m) >>> 0; return ((inv + 1) & inv) === 0; };
const len2mask = l => l <= 0 ? 0 : (0xFFFFFFFF << (32 - l)) >>> 0;
const netOf = (a, m) => (a & m) >>> 0;
const classful = ip => { const a = ip >>> 24; return a < 128 ? 0xFF000000 : a < 192 ? 0xFFFF0000 : 0xFFFFFF00; };
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const now = () => Date.now();
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const stamp = (t = now()) => { const d = new Date(t), z = (n, w) => String(n).padStart(w, '0'); return `*${MON[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${z(d.getHours(), 2)}:${z(d.getMinutes(), 2)}:${z(d.getSeconds(), 2)}.${z(d.getMilliseconds(), 3)}: `; };

const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['tengigabitethernet', 'Te', 'TenGigabitEthernet'], ['fastethernet', 'Fa', 'FastEthernet'], ['serial', 'Se', 'Serial'], ['loopback', 'Lo', 'Loopback'], ['tunnel', 'Tu', 'Tunnel']];
function normIf(t) {
  const m = /^([a-z-]+)\s*(\d+(?:\/\d+)*)$/i.exec(String(t).trim()); if (!m) return null;
  const k = m[1].toLowerCase();
  const hits = IFT.filter(x => x[0].startsWith(k) || x[1].toLowerCase() === k);
  return hits.length === 1 ? hits[0][1] + m[2] : null;
}
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const defBw = n => ({ Gi: 1000000, Te: 10000000, Fa: 100000, Se: 1544, Lo: 8000000, Tu: 100 })[n.slice(0, 2)] || 1000000; // kbit/s
const bwOf = i => i.bw ?? defBw(i.name);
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
// adresse lien-local EUI-64 d'une interface, dérivée d'une MAC simulée stable (00:50:b6 + empreinte)
function llOf(rn, ifn) { const h = hash(rn + '|' + ifn); return (0xfe80n << 112n) | (0x0250b6n << 40n) | (0xfffen << 24n) | BigInt(h & 0xffffff); }

// ---------------------------------------------------------------- familles d'adresses
// p : adresse réseau (Number en IPv4, BigInt en IPv6), l : longueur de préfixe, clé : « réseau/longueur »
const F4 = { v: 4, max: 32, host: 32, net: (p, l) => netOf(p, len2mask(l)), key: (p, l) => n2ip(netOf(p, len2mask(l))) + '/' + l, fmt: n2ip, addr: ip2n,
  parse: s => { const m = /^([\d.]+)\/(\d{1,2})$/.exec(s || ''), a = m && ip2n(m[1]); return a == null || +m[2] > 32 ? null : { p: netOf(a, len2mask(+m[2])), l: +m[2], a }; } };
const F6 = { v: 6, max: 128, host: 128, net: net6, key: k6, fmt: U6, addr: p6,
  parse: s => { const q = pp6(s); return q && { p: net6(q.n, q.l), l: q.l, a: q.n }; } };
const isDef = e => e.l === 0;
const byPfx = (a, b) => a.p < b.p ? -1 : a.p > b.p ? 1 : a.l - b.l;

// ---------------------------------------------------------------- instances du protocole
const INST = {
  o2: { id: 'o2', F: F4, v: 2, name: 'OSPF', tag: 'OSPF' },
  a4: { id: 'a4', F: F4, v: 3, af: 'ipv4', AF: 'IPv4', iid: 64, name: 'OSPFv3 IPv4', tag: 'OSPFv3' },
  a6: { id: 'a6', F: F6, v: 3, af: 'ipv6', AF: 'IPv6', iid: 0, name: 'OSPFv3 IPv6', tag: 'OSPFv3' },
};
const IDS = Object.keys(INST);

// ---------------------------------------------------------------- modèle de configuration
const mkO3if = () => ({ area: null, net: null, cost: null, hello: null, dead: null, prio: null, mtuIgn: false, auth: null, psup: null, shut: null });
function mkIf(name) {
  return { name, ip: null, len: null, shut: false, desc: '', bw: null, dly: null, mtu: 1500, mtu6: 1500, e: {}, e6: [],
    o: { cost: null, hello: null, dead: null, prio: 1, net: null, nbma: false, pid: null, area: null, auth: null, kc: null, akey: null, md: {}, mtuIgn: false, ttl: null, psup: null, shut: null },
    v6: [], ll: null, v6en: false, o3: { pid: null, all: mkO3if(), a4: mkO3if(), a6: mkO3if() } };
}
// Un processus (OSPFv2, ou une famille d'adresses OSPFv3). null = valeur héritée ou par défaut
function mkProc(pid) { return { pid, rid: null, arid: null, nets: [], pasDef: false, pas: new Set(), npas: new Set(), areas: {}, refbw: null, defOrig: null, redist: {}, sums: [], nbrs: [], vlinks: [], maxPaths: null, mm: null, shut: null, ttl: null, psup: null, thr: { spf: null, lsa: null, arr: null }, rfc1583: true, authMode: null, dlIn: null, dist: 110, t0: now() }; }
function mkO3(pid, style) { return { pid, style, all: mkProc(pid), a4: null, a6: style === 'legacy' ? mkProc(pid) : null }; }
function getArea(o, a) { return o.areas[a] || (o.areas[a] = { type: 'normal', noSum: false, nssaDef: false, noRedist: false, ranges: [], auth: null, kc: null, sec: null, defCost: 1, filtIn: null, filtOut: null }); }
function parseArea(s) { if (s == null) return null; if (/^\d+$/.test(s)) { const v = +s; return v <= 4294967295 ? String(v) : null; } const n = ip2n(s); return n == null ? null : String(n); }
const proc = (r, id) => id === 'o2' ? r.ospf : r.o3 && r.v6r ? r.o3[id] : null;
const common = (r, id) => id === 'o2' ? null : r.o3?.all || null;
const refOf = (r, id) => proc(r, id).refbw ?? common(r, id)?.refbw ?? 100;
const pathsOf = (r, id) => proc(r, id).maxPaths ?? common(r, id)?.maxPaths ?? 4;
function isPassive(r, id, ifn) { const o = proc(r, id), c = common(r, id); if (o.npas.has(ifn) || c?.npas.has(ifn)) return false; return o.pasDef || !!c?.pasDef || o.pas.has(ifn) || !!c?.pas.has(ifn); }
// max-metric router-lsa : { stub, ext, sum, boot } ; « on-startup » n'agit qu'après un redémarrage, donc jamais ici
const mmOf = (r, id) => proc(r, id)?.mm || common(r, id)?.mm || null, mmOn = (r, id) => { const m = mmOf(r, id); return m && m.boot == null ? m : null; };
const shutP = (r, id) => !!(proc(r, id)?.shut || common(r, id)?.shut);
// minuteurs : commande explicite, sinon défaut du logiciel ; « no routing-default-optimize » ramène aux vieux défauts
const FAST = { spf: [50, 200, 5000], lsa: [50, 200, 5000], arr: 100 }, SLOW = { spf: [5000, 10000, 10000], lsa: [0, 5000, 5000], arr: 1000 };
const thrOf = (r, id, k) => proc(r, id)?.thr[k] ?? common(r, id)?.thr[k] ?? (r.slow ? SLOW : FAST)[k];
const areaType = (o, a) => a === '0' ? 'normal' : o.areas[a]?.type || 'normal';
const v6on = i => i.v6.length > 0 || i.v6en || !!i.ll;
const llAddr = (rn, i) => i.ll ? p6(i.ll) : llOf(rn, i.name);
const ifIdx = (r, ifn) => { const a = Object.keys(r.ifs).filter(n => !n.startsWith('Lo')).sort(), j = a.indexOf(ifn); return j < 0 ? 14 + +ifn.slice(2) : 5 + j; };

const freshSt = () => ({ dr: { o2: {}, a4: {}, a6: {} }, nb: {}, lsa: {}, errs: {}, rt: {}, flap: [], spf: {}, oev: {}, hist: {}, thr: {}, en: {}, eerr: {}, tr: {}, q: [], w: {}, cuts: [] });
function createLab(spec) {
  const L = { spec, R: {}, segs: [], segOf: {}, st: freshSt(), quiet: true, c: null, ev: [], ui: {}, seen: {} };
  for (const [rn, rs] of Object.entries(spec.routers)) {
    const r = { name: rn, host: rn, ifs: {}, st4: [], st6: [], ospf: null, o3: null, v6r: false, log: [], out: [], dbg: {}, pl: {}, pl6: {}, kc: {}, ep: [], eig: [], rm: {}, acl: {}, slow: false };
    for (const [ifn, v] of Object.entries(rs.ifs || {})) {
      const i = mkIf(ifn);
      if (v.ip) { const [a, l] = v.ip.split('/'); i.ip = ip2n(a); i.len = +l; }
      for (const g of v.v6 ? [].concat(v.v6) : []) i.v6.push(g); if (v.ll) i.ll = v.ll; if (v.v6en) i.v6en = true;
      if (v.shut) i.shut = true; if (v.up) i.forceUp = true; if (v.bw) i.bw = v.bw; if (v.dly) i.dly = v.dly; if (v.desc) i.desc = v.desc;
      r.ifs[ifn] = i;
    }
    L.R[rn] = r;
  }
  wire(L, spec);
  for (const [rn, rs] of Object.entries(spec.routers)) {
    if (!rs.cfg) continue;
    const S = session(L, rn); S.mode = 'conf';
    for (const line of rs.cfg.split('\n')) { const t = line.trim(); if (t && t !== '!') { const o = N.exec(S, t).out; if (/Invalid input|Incomplete|Ambiguous|not enabled|simulateur/.test(o || '')) throw new Error(`${spec.id} ${rn} : configuration initiale refusée : ${t}\n${o}`); } }
  }
  compute(L); L.quiet = false; L.st.run0 = {}; for (const rn of Object.keys(L.R)) L.st.run0[rn] = N.runHash(L, rn); L.ev.length = 0;
  for (const r of Object.values(L.R)) r.out.length = 0;
  return L;
}
// Segments : liens point à point ; LAN ; LAN « hub » (seul le hub parle aux feuilles) ; nomc : le multicast n'y passe pas
function wire(L, spec) {
  const k = x => x.replace(':', '|');
  (spec.links || []).forEach((l, i) => L.segs.push({ id: 'P' + i, kind: 'p2p', ends: [k(l[0]), k(l[1])], lossy: !!(l[4] && l[4].lossy) }));
  (spec.lans || []).forEach(l => L.segs.push({ id: l.id, kind: 'lan', ends: l.ends.map(k), hub: l.hub ? k(l.hub) : null, nomc: !!l.nomc }));
  for (const s of L.segs) for (const e of s.ends) L.segOf[e] = s;
}
const reach = (s, a, b) => !s.hub || a === s.hub || b === s.hub; // deux extrémités du segment peuvent-elles s'échanger une trame ?
function session(L, rn) { return { L, rn, kind: 'ios', mode: 'exec', ifn: null, pending: null, ctx: {} }; }
// Sérialisation : seule la configuration et la mémoire du protocole (DR élus, LSA, voisins) sont gardées, le reste se recalcule
function snapshot(L) { return JSON.stringify({ v: 1, R: L.R, st: L.st, ev: L.ev }, (k, v) => v instanceof Set ? { $set: [...v] } : k === 'out' ? [] : v); }
function restore(spec, snap) {
  const d = JSON.parse(typeof snap === 'string' ? snap : JSON.stringify(snap), (k, v) => v && typeof v === 'object' && Array.isArray(v.$set) ? new Set(v.$set) : v);
  const L = { spec, R: d.R, segs: [], segOf: {}, st: Object.assign(freshSt(), d.st), quiet: true, c: null, ev: d.ev || [], ui: {}, seen: {} };
  wire(L, spec); compute(L); L.quiet = false; return L;
}
const ev = (L, k, o) => { L.ev.push({ k, ...o }); if (L.ev.length > 200) L.ev.shift(); };
function ifUp(L, r, i) {
  if (!i || i.shut) return false; const f = L.spec.flap; if (f && !L.noFlap && f.r === r.name && f.ifn === i.name) return false; // LAN qui bat
  if (i.name.startsWith('Lo')) return true;
  const k = r.name + '|' + i.name, s = L.segOf[k]; if (!s) return !!i.forceUp;
  if (s.kind === 'lan') return true;
  const o = s.ends.find(x => x !== k); if (!o) return false;
  const [orn, oif] = o.split('|'), oi = L.R[orn].ifs[oif];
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
const ridWanted = (L, r, id) => proc(r, id).rid ?? common(r, id)?.rid ?? autoRid(L, r);
// préfixes d'une interface dans une famille
const prefs = (i, F) => F.v === 4 ? (i.ip == null ? [] : [{ p: F4.net(i.ip, i.len), l: i.len, a: i.ip }]) : i.v6.map(F6.parse);
function connectedOf(L, r, F) { const out = []; for (const i of Object.values(r.ifs)) if (ifUp(L, r, i)) for (const g of prefs(i, F)) out.push({ ...g, ifn: i.name }); return out; }
const statics = (r, F) => F.v === 4 ? r.st4 : r.st6;
function staticNh(L, r, F, st) {
  const gw = st.nh ? F.addr(st.nh) : null;
  if (st.ifn) { if (st.ifn === 'Nu0') return { ifn: 'Nu0', gw: null }; const i = r.ifs[st.ifn]; return i && ifUp(L, r, i) ? { ifn: st.ifn, gw } : null; }
  for (const c of connectedOf(L, r, F)) if (F.net(gw, c.l) === c.p && gw !== c.a) return { ifn: c.ifn, gw };
  return null;
}
// liste ordonnée de { seq, act, k: préfixe, ge, le }
function plMatch(r, F, name, p, l) {
  const pl = (F.v === 4 ? r.pl : r.pl6)[name]; if (!pl || !pl.length) return true;
  for (const e of pl.slice().sort((a, b) => a.seq - b.seq)) {
    const q = F.parse(e.k); if (l < q.l || F.net(p, q.l) !== q.p) continue;
    const lo = e.ge ?? q.l, hi = e.le ?? (e.ge != null ? F.max : q.l);
    if (l >= lo && l <= hi) return e.act === 'permit';
  }
  return false;
}

// ================================================================ authentification
// Le « justificatif » d'une interface ou d'un virtual link. t : 0 aucune, 1 mot de passe, 2 cryptographique, 3 IPsec (OSPFv3)
const AC = { null: 0, plain: 1, md5: 2, kc: 2 };
function chainKeys(r, name) { const o = {}; for (const [id, k] of Object.entries(r.kc[name] || {})) if (k.alg && k.str) o[id] = k.alg + '|' + k.str; return o; }
function cred(r, a) { // a : { auth, kc, akey, md, sec }
  if (a.auth === 'plain') return { t: 1, key: a.akey || '' };
  if (a.auth === 'md5') return { t: 2, style: 'md', keys: Object.fromEntries(Object.entries(a.md || {}).map(([k, v]) => [k, 'md5|' + v])) };
  if (a.auth === 'kc') return { t: 2, style: 'kc', kc: a.kc, keys: chainKeys(r, a.kc) };
  if (a.auth === 'ipsec') return { t: 3, sec: a.sec };
  return { t: 0 };
}
const sendId = c => { const k = Object.keys(c.keys || {}).map(Number); return k.length ? Math.max(...k) : 0; };
// a reçoit un paquet de b : null si l'authentification passe, sinon le motif (et le texte du debug d'OSPFv2)
function authFail(a, b) {
  if (a.t !== b.t) return { why: 'type', txt: `Mismatched Authentication type. Input packet specified type ${b.t}, we use type ${a.t}` };
  if (a.t === 1) return a.key === b.key ? null : { why: 'key', txt: 'Mismatched Authentication Key - Clear Text' };
  if (a.t === 3) return a.sec.spi === b.sec.spi && a.sec.alg === b.sec.alg && a.sec.key === b.sec.key ? null : { why: 'ipsec' };
  if (a.t !== 2) return null;
  // message-digest-key : l'émetteur signe avec chaque clé tant qu'un voisin utilise l'ancienne ; key chain : une seule clé d'envoi
  const ids = b.style === 'md' ? Object.keys(b.keys) : sendId(b) ? [String(sendId(b))] : [];
  if (!ids.length && !Object.keys(a.keys).length && a.style === 'md' && b.style === 'md') return null; // clé 0 vide des deux côtés
  if (ids.some(k => a.keys[k] && a.keys[k] === b.keys[k])) return null;
  const id = sendId(b);
  if (!a.keys[id]) return { why: 'id', txt: 'Mismatched Authentication Key - ' + (a.style === 'kc' ? `Invalid cryptographic authentication Key ID ${id} on interface` : `No message digest key ${id} on interface`) };
  return { why: 'key', txt: `Mismatched Authentication Key - Message Digest Key ${id}` };
}

// ================================================================ calcul
function compute(L) {
  const old = L.c, C = L.c = { errs: [], I: {}, rib: { 4: {}, 6: {} } };
  for (const id of IDS) C.I[id] = solve(L, C, id);
  for (const r of Object.values(L.R)) { C.rib[4][r.name] = ribOf(L, C, r, F4, ['o2', 'a4']); C.rib[6][r.name] = ribOf(L, C, r, F6, ['a6']); }
  const flap = L.spec.flap; let before = null;
  if (flap) { L.noFlap = true; before = eigrp(L, C); L.noFlap = false; }
  C.E = eigrp(L, C); C.E.act = {};
  if (flap) stuck(L, before, flap);
  for (const r of Object.values(L.R)) { mergeE(L, r, 4); mergeE(L, r, 6); }
  for (const id of IDS) lsaMeta(L, C.I[id]);
  logChanges(L); logEig(L); if (old && !L.quiet) { queries(L, old.E); fsmTrace(L, old.E); }
  watch(L);
}
// la sonde du NOC : flux témoins (spec.watch) rejoués après chaque commande ; une perte reste écrite, même brève
function watch(L) {
  for (const w of L.spec.watch || []) {
    const F = famOf(w.dst), k = w.from + ' ' + w.dst, dst = F.addr(w.dst), src = w.src ? F.addr(w.src) : srcFor(L, w.from, F, dst), ok = src != null && ping(L, w.from, F, dst, src) === '!', was = L.st.w[k];
    // le chemin utilisé juste avant : si un de ses routeurs ne sait plus livrer, des paquets sont tombés pendant la bascule
    const gets = (rn, d) => { const w = walk(L, rn, F, d); return w.ok || (w.why === 'X' && !owner(L, F, d)) ? w : null; }, out = ok && gets(w.from, dst), far = ok && (owner(L, F, dst)?.name || out.at), legs = out ? [[w.from, dst], [far, src]].map(([rn, d]) => ({ d: String(d), h: [rn, ...(gets(rn, d)?.hops || []).map(h => h.rn)] })) : [];
    const bad = !!was && ok && was.legs.some(g => { const d = F.v === 6 ? BigInt(g.d) : Number(g.d); return g.h.some(rn => !gets(rn, d)); }); L.st.w[k] = { ok, legs };
    if (L.quiet || !was) continue; const nm = `flux ${w.src || w.from} vers ${w.dst}`;
    if (was.ok && !ok) { L.st.cuts.push(k); emit(L, w.from, `%HA_EM-6-LOG: SONDE-NOC: ${nm} PERDU`, true); } else if (!was.ok && ok) emit(L, w.from, `%HA_EM-6-LOG: SONDE-NOC: ${nm} RETABLI`, true);
    else if (bad) { L.st.cuts.push(k); emit(L, w.from, `%HA_EM-6-LOG: SONDE-NOC: ${nm} PERDU pendant la bascule, un routeur du chemin a disparu en plein service`, true); }
  }
}

function gather(L, C, Q) { // interfaces actives dans l'instance
  const { id, F, v } = Q, err = (rn, kind, msg) => C.errs.push({ id, rn, kind, msg });
  for (const r of Object.values(L.R)) {
    Q.byR[r.name] = []; Q.disc[r.name] = []; Q.att[r.name] = []; Q.sd[r.name] = [];
    const o = proc(r, id), cm = common(r, id); if (!o || shutP(r, id)) continue;
    if (o.arid == null) o.arid = ridWanted(L, r, id);
    if (o.arid == null) { if (v === 3) err(r.name, 'sys', `%OSPFv3-4-NORTRID: Process OSPFv3-${o.pid}-${Q.AF} could not pick a router-id, please configure manually`); continue; }
    for (const i of Object.values(r.ifs)) {
      if (!ifUp(L, r, i)) continue; let area = null, via = 'Interface Config', g;
      if (v === 2) {
        if (i.ip == null) continue; g = i.o;
        if (g.area != null && g.pid === o.pid) area = g.area;
        else { let best = null; for (const n of o.nets) if (netOf(i.ip, ~n.wc) === netOf(n.ip, ~n.wc)) { const sp = bits(~n.wc); if (!best || sp > best.sp) best = { sp, n }; } if (best) { area = best.n.area; via = 'Network Statement'; } }
      } else {
        if (!v6on(i) || (F.v === 4 && i.ip == null) || i.o3.pid !== o.pid) continue; // OSPFv3 roule toujours sur IPv6, même pour porter de l'IPv4
        g = Object.fromEntries(Object.entries(i.o3.all).map(([k, z]) => [k, i.o3[id][k] ?? z])); g.mtuIgn = i.o3[id].mtuIgn || i.o3.all.mtuIgn; area = i.o3[id].area;
      }
      if (area == null) continue; if (g.shut) { Q.sd[r.name].push({ n: i.name, area }); continue; } // ip ospf shutdown
      const type = g.net || defNet(i.name), lo = type === 'LOOPBACK', slow = type === 'NON_BROADCAST' || type === 'POINT_TO_MULTIPOINT', hello = g.hello ?? (slow ? 30 : 10), key = r.name + '|' + i.name;
      const ar = o.areas[area], A = g.auth ? (v === 2 ? { auth: g.auth, kc: g.kc, akey: g.akey, md: g.md } : g.auth) : ar && ar.auth ? { auth: ar.auth, kc: ar.kc, sec: ar.sec, akey: g.akey, md: g.md } : { auth: 'null' };
      const x = { id, r, rn: r.name, i, n: i.name, key, area, via, type, lo: i.name.startsWith('Lo'), nbma: type === 'NON_BROADCAST' || (type === 'POINT_TO_MULTIPOINT' && !!g.nbma), hello, dead: g.dead ?? hello * 4, prio: g.prio ?? 1, rid: o.arid,
        cost: g.cost ?? (i.name.startsWith('Lo') ? (v === 3 && lo ? 0 : 1) : Math.max(1, Math.min(65535, Math.floor(refOf(r, id) * 1000 / bwOf(i))))),
        passive: !lo && isPassive(r, id, i.name), ip: i.ip, len: i.len, addr: F.v === 4 ? i.ip : llAddr(r.name, i), ll: v === 3 ? llAddr(r.name, i) : null, gl: prefs(i, F), mtu: F.v === 6 ? i.mtu6 : i.mtu, mtuIgn: !!g.mtuIgn,
        auth: A.auth, A, cred: cred(r, A), authOpen: v === 3 && o.authMode === 'deployment', ttl: v === 2 ? (g.ttl === 'off' ? null : g.ttl ?? o.ttl) : null, atype: areaType(o, area), seg: L.segOf[key], nb: [], dr: null, bdr: null };
      x.psup = g.psup ?? (!!(o.psup || cm?.psup) && !x.lo && !x.passive); // sur l'interface, la commande vaut aussi pour une loopback ou une interface passive
      if (x.auth === 'kc' && !x.passive && !x.lo) {
        const ks = Object.entries(r.kc[x.A.kc] || {}); for (const [k, z] of ks) if (!z.alg) err(r.name, 'sys', `%${Q.tag}-5-NOCRYPTOALG: Key ID ${k} in key chain ${x.A.kc} does not have a valid cryptographic algorithm`);
        if (!sendId(x.cred)) err(r.name, 'sys', `%${Q.tag}-${v === 2 ? 4 : 5}-NOVALIDKEY: No valid authentication send key is available on interface ${longIf(i.name)}`);
      }
      Q.oif[key] = x; Q.byR[r.name].push(x);
    }
    if (Q.byR[r.name].length) Q.areas[r.name] = new Set(Q.byR[r.name].map(x => x.area));
  }
}
const src = (Q, b) => Q.v === 2 ? n2ip(b.ip) : U6(b.ll);
const dbgHead = (Q, x, kind) => Q.v === 2 ? `OSPF-${proc(x.r, 'o2').pid} ${kind.padEnd(5)} ${x.n}: ` : `OSPFv3-${x.r.o3.pid}-${Q.AF} ${kind.padEnd(5)} ${x.n}: `;
function hear(C, Q, a, b) { // a accepte-t-il les Hello de b ?
  const err = (kind, msg) => C.errs.push({ id: Q.id, rn: a.rn, kind, msg }), h = k => dbgHead(Q, a, k), from = src(Q, b);
  // GTSM : sans ttl-security, OSPF émet avec un TTL de 1 ; avec, il émet à 255 et refuse tout ce qui arrive sous 255 - hops
  if (a.ttl != null && (b.ttl != null ? 255 : 1) < 255 - a.ttl) { err('adj', `${h('ADJ')}Drop packet from ${from} with TTL: ${b.ttl != null ? 255 : 1}`); a.ttlDrop = (a.ttlDrop || 0) + 1; return false; }
  if (Q.v === 2 && F4.net(b.ip, a.len) !== F4.net(a.ip, a.len)) return false;
  if (a.area !== b.area) { err('sys', `%${Q.tag}-4-ERRRCV: ${Q.v === 3 ? `OSPFv3-${a.r.o3.pid}-${Q.AF}: ` : ''}Received invalid packet: mismatched area ID${b.area === '0' ? ', from backbone area must be virtual-link but not found' : ''} from ${from}, ${longIf(a.n)}`); return false; }
  const f = Q.v === 3 && b.cred.t === 0 && a.authOpen ? null : Q.v === 3 && a.cred.t === 0 && b.cred.t === 2 ? null : authFail(a.cred, b.cred); // OSPFv3 : un routeur sans trailer ignore celui qu'il reçoit
  if (f) { if (Q.v === 2) err('adj', `${h('ADJ')}Rcv pkt from ${from} : ${f.txt}`); return false; }
  if (a.hello !== b.hello || a.dead !== b.dead || (Q.v === 2 && isDRT(a.type) && a.len !== b.len)) {
    err('hello', `${h('HELLO')}Mismatched hello parameters from ${from}`);
    err('hello', `${h('HELLO')}Dead R ${b.dead} C ${a.dead}, Hello R ${b.hello} C ${a.hello}${Q.v === 2 ? ` Mask R ${n2ip(len2mask(b.len))} C ${n2ip(len2mask(a.len))}` : ''}`); return false;
  }
  if (a.atype !== b.atype) { err('hello', `${h('HELLO')}Hello from ${n2ip(b.rid)} with mismatched Stub/Transit area option bit`); return false; }
  if (a.rid === b.rid) { err('sys', `%${Q.tag}-4-DUP_RTRID_NBR: ${Q.v === 3 ? `OSPFv3-${a.r.o3.pid}-${Q.AF}: ` : ''}OSPF detected duplicate router-id ${n2ip(b.rid)} from ${from} on interface ${longIf(a.n)}`); return false; }
  return true;
}
const listed = (a, b) => (proc(a.r, a.id).nbrs || []).some(n => n.ip === n2ip(b.ip));
function neighbors(L, C, Q) {
  for (const s of L.segs) {
    const xs = s.ends.map(k => Q.oif[k]).filter(x => x && !x.passive && x.type !== 'LOOPBACK');
    for (let i = 0; i < xs.length; i++) for (let j = i + 1; j < xs.length; j++) {
      const a = xs[i], b = xs[j]; if (a.rn === b.rn || !reach(s, a.key, b.key)) continue;
      // sans multicast, il faut un neighbor d'un côté au moins, et des Hello unicast des deux côtés
      if (a.nbma || b.nbma) { if (!(listed(a, b) && a.nbma) && !(listed(b, a) && b.nbma)) continue; if (s.nomc && !(a.nbma && b.nbma)) continue; } else if (s.nomc) continue;
      const h1 = hear(C, Q, a, b), h2 = hear(C, Q, b, a);
      if (h1 && h2) Q.adj.push({ a, b }); else if (h1) a.init = (a.init || []).concat(b); else if (h2) b.init = (b.init || []).concat(a);
    }
    // élection, par groupe de routeurs qui s'entendent
    const ds = s.ends.map(k => Q.oif[k]).filter(x => x && isDRT(x.type)), par = new Map(ds.map(x => [x.key, x.key])), f = k => { while (par.get(k) !== k) k = par.get(k); return k; };
    for (const { a, b } of Q.adj) if (par.has(a.key) && par.has(b.key)) par.set(f(a.key), f(b.key));
    const comps = {}; for (const x of ds) (comps[f(x.key)] ||= []).push(x);
    for (const comp of Object.values(comps)) elect(L.st.dr[Q.id], comp);
  }
  for (const x of Object.values(Q.oif)) if (!x.seg && isDRT(x.type)) { x.dr = x.key; L.st.dr[Q.id][x.key] = { dr: x.key, bdr: null }; }
  for (const { a, b } of Q.adj) {
    const both = isDRT(a.type) && isDRT(b.type), full = !both || [a.key, b.key].some(k => k === a.dr || k === a.bdr); let sa = full ? 'FULL' : '2WAY', sb = sa;
    if (full && a.mtu !== b.mtu) {
      const [lo, hi] = a.mtu < b.mtu ? [a, b] : [b, a];
      if (!lo.mtuIgn) { if (lo === a) { sa = 'EXSTART'; sb = 'EXCHANGE'; } else { sb = 'EXSTART'; sa = 'EXCHANGE'; } C.errs.push({ id: Q.id, rn: lo.rn, kind: 'adj', msg: `${dbgHead(Q, lo, 'ADJ')}Nbr ${n2ip(hi.rid)} has larger interface MTU` }); }
    }
    const role = (v, w) => isDRT(v.type) && !isDRT(w.type) ? (w.rid > v.rid ? 'DR' : 'BDR') : isDRT(v.type) ? (w.key === v.dr ? 'DR' : w.key === v.bdr ? 'BDR' : 'DROTHER') : '-';
    a.nb.push({ x: b, st: sa, role: role(a, b) }); b.nb.push({ x: a, st: sb, role: role(b, a) });
  }
  for (const x of Object.values(Q.oif)) for (const y of x.init || []) x.nb.push({ x: y, st: 'INIT', role: isDRT(x.type) ? 'DROTHER' : '-' });
  // voisins déclarés à la main et muets : ATTEMPT
  if (Q.v === 2) for (const r of Object.values(L.R)) { const o = proc(r, 'o2'); if (!o) continue; for (const n of o.nbrs) { const a = ip2n(n.ip), x = Q.byR[r.name].find(z => z.nbma && !z.passive && F4.net(a, z.len) === F4.net(z.ip, z.len)); if (x && !x.nb.some(z => z.x.ip === a)) Q.att[r.name].push({ x, ip: a }); } }
}
function elect(mem, comp) { // non préemptive : un DR en place le reste
  const elig = comp.filter(x => x.prio > 0), better = (a, b) => a.prio !== b.prio ? a.prio > b.prio : a.rid > b.rid, best = l => l.reduce((m, x) => !m || better(x, m) ? x : m, null), byKey = k => elig.find(x => x.key === k);
  const cl = f => { const s = new Set(); for (const x of comp) { const v = mem[x.key]; if (v && v[f] && byKey(v[f])) s.add(v[f]); } return best([...s].map(byKey)); };
  const p = cl('dr'), q = cl('bdr'); let dr = p ? p.key : null, bdr = q ? q.key : null;
  if (!dr) { if (bdr) { dr = bdr; bdr = null; } else { const b = best(elig); dr = b ? b.key : null; } }
  if (bdr === dr) bdr = null;
  if (!bdr) { const b = best(elig.filter(x => x.key !== dr)); bdr = b ? b.key : null; }
  for (const x of comp) { mem[x.key] = { dr, bdr }; x.dr = dr; x.bdr = bdr; }
}

function solve(L, C, id) {
  const Q = { ...INST[id], oif: {}, byR: {}, adj: [], att: {}, A: {}, areas: {}, sp: {}, rt: {}, vl: [], t5: [], abr: new Set(), asbr: new Set(), disc: {}, sd: {}, sumOut: {}, chg: [] };
  const { F, v, A } = Q, Rs = Object.values(L.R), P = r => proc(r, id), key = F.key, err = (rn, kind, msg) => C.errs.push({ id, rn, kind, msg });
  gather(L, C, Q); neighbors(L, C, Q);
  const AR = a => A[a] || (A[a] = { id: a, r1: {}, r2: {}, r3: [], r4: [], r7: [] });
  // ---- LSA de routeur et de réseau
  for (const r of Rs) {
    const o = P(r), xs = Q.byR[r.name]; if (!xs.length) continue; const mm = mmOn(r, id), mc = c => mm ? 65535 : c;
    for (const a of Q.areas[r.name]) {
      const lsa = { t: 1, id: o.arid, adv: o.arid, links: [], B: false, E: false, V: false, rn: r.name }, stub = (x, l, cost) => { if (x.psup) return; if (mm && mm.stub) cost = 65535; for (const g of x.gl) lsa.links.push({ t: 3, p: l === F.host ? g.a : g.p, l: l ?? g.l, cost, x }); };
      for (const x of xs.filter(x => x.area === a)) {
        if (x.type === 'LOOPBACK') { stub(x, F.host, x.cost); continue; }
        const full = x.nb.filter(n => n.st === 'FULL');
        if (x.type === 'POINT_TO_POINT' || x.type === 'POINT_TO_MULTIPOINT') { for (const n of full) lsa.links.push({ t: 1, id: n.x.rid, data: x.addr, cost: mc(x.cost), x, nx: n.x }); if (x.type === 'POINT_TO_POINT') stub(x, null, x.cost); else stub(x, F.host, 0); }
        else {
          const drx = x.dr ? Q.oif[x.dr] : null, tr = drx && full.length && (x.key === x.dr || full.some(n => n.x.key === x.dr));
          if (tr) { lsa.links.push({ t: 2, id: x.dr, dip: drx.ip, data: x.addr, cost: mc(x.cost), x }); } else stub(x, null, x.cost);
        }
      }
      AR(a).r1[o.arid] = lsa;
    }
  }
  for (const x of Object.values(Q.oif)) {
    if (!isDRT(x.type) || x.key !== x.dr) continue; const full = x.nb.filter(n => n.st === 'FULL'); if (!full.length) continue;
    AR(x.area).r2[x.key] = { t: 2, id: x.ip, key: x.key, gl: x.psup ? [] : x.gl, l: x.psup ? F.host : x.gl[0]?.l, sup: x.psup, adv: x.rid, att: [x.rid, ...full.map(n => n.x.rid)], x };
  }
  // ---- SPF
  const joinNh = (nh, more, max) => { for (const h of more) if (!nh.some(f => f.ifn === h.ifn && f.gw === h.gw) && nh.length < max) nh.push(h); };
  function spf(a, r) {
    const D = A[a], root = P(r).arid, maxP = pathsOf(r, id), dist = {}, nh = {}, done = new Set(), rk = 'R' + root, own = k => k.t !== 4 && k.x.rn === r.name ? k.x.cost : k.cost; // max-metric : le routeur annonce 65535, mais calcule ses propres routes avec ses vrais coûts
    dist[rk] = 0; nh[rk] = [];
    const add = (w, c, h) => { if (done.has(w)) return; if (dist[w] === undefined || c < dist[w]) { dist[w] = c; nh[w] = h.slice(0, maxP); } else if (c === dist[w]) joinNh(nh[w], h, maxP); };
    for (;;) {
      let w = null; for (const k in dist) if (!done.has(k) && (w === null || dist[k] < dist[w])) w = k;
      if (w === null) break; done.add(w); const d = dist[w];
      if (w[0] === 'R') {
        const rid = +w.slice(1), l = D.r1[rid]; if (!l) continue;
        for (const k of l.links) {
          if (k.t === 1 || k.t === 4) { const pl = D.r1[k.id]; if (pl && pl.links.some(z => z.t === k.t && z.id === rid)) add('R' + k.id, d + own(k), rid === root ? (k.t === 4 ? k.vnh : [{ ifn: k.x.n, gw: k.nx.addr }]) : nh[w]); }
          else if (k.t === 2) { const nl = D.r2[k.id]; if (nl && nl.att.includes(rid)) add('N' + k.id, d + own(k), rid === root ? [{ ifn: k.x.n, gw: null }] : nh[w]); }
        }
      } else {
        const nk = w.slice(1), nl = D.r2[nk]; if (!nl) continue;
        for (const ar of nl.att) { const back = D.r1[ar]?.links.find(z => z.t === 2 && z.id === nk); if (back) add('R' + ar, d, nh[w].length && nh[w].every(e => e.gw === null) ? nh[w].map(e => ({ ifn: e.ifn, gw: back.data })) : nh[w]); }
      }
    }
    const intra = {}, put = (p, l, c, h, dir) => { const k = key(p, l), e = intra[k]; if (!e || c < e.cost) intra[k] = { p, l, cost: c, nh: h.slice(), area: a, dir }; else if (c === e.cost) joinNh(e.nh, h, maxP); };
    for (const w in dist) { const d = dist[w]; if (w[0] === 'N') for (const g of D.r2[w.slice(1)].gl) put(g.p, g.l, d, nh[w], nh[w].some(e => e.gw === null)); else for (const k of D.r1[+w.slice(1)]?.links || []) if (k.t === 3) put(F.net(k.p, k.l), k.l, d + k.cost, nh[w], w === rk); }
    return { dist, nh, intra };
  }
  const runSpf = pred => { for (const r of Rs) { const ars = Q.areas[r.name]; if (!ars) continue; Q.sp[r.name] ||= {}; for (const a of ars) if (pred(a) && A[a]) Q.sp[r.name][a] = spf(a, r); } };
  runSpf(a => a !== '0');
  // ---- virtual links : un lien de l'area 0, porté par une area de transit normale, entre deux router-ID
  const vcred = (o, r, vl) => { const z = o.areas['0']; return cred(r, vl.auth ? vl : { ...(z && z.auth ? { auth: z.auth, kc: z.kc, sec: z.sec } : { auth: 'null' }), md: vl.md, akey: vl.akey }); };
  if (id !== 'a4') for (const r of Rs) {
    const o = P(r); if (!o || !Q.areas[r.name]) continue;
    for (const vl of o.vlinks) {
      const pr = Rs.find(z => z.name !== r.name && P(z) && Q.areas[z.name] && P(z).arid === vl.peer), T = vl.area, sp = Q.sp[r.name][T], d = sp?.dist['R' + vl.peer], po = pr && P(pr), back = po && po.vlinks.find(z => z.area === T && z.peer === o.arid);
      const e = { rn: r.name, peer: vl.peer, pr: pr?.name, T, up: false, cost: d, nh: d === undefined ? [] : sp.nh['R' + vl.peer], cred: vcred(o, r, vl), auth: vl.auth || (o.areas['0']?.auth ?? 'null'), why: d === undefined || areaType(o, T) !== 'normal' ? 'reach' : null }; Q.vl.push(e); if (e.why) continue;
      const mine = Q.byR[r.name].find(x => x.area === T && x.n === e.nh[0]?.ifn), his = Q.byR[pr.name].find(x => x.area === T && x.nb.some(z => z.st === 'FULL')) || Q.byR[pr.name].find(x => x.area === T);
      if (!back) { e.why = 'peer'; err(pr.name, 'sys', `%${Q.tag}-4-ERRRCV: ${v === 3 ? `OSPFv3-${po.pid}-IPv6: ` : ''}Received invalid packet: mismatched area ID, from backbone area must be virtual-link but not found from ${v === 2 ? n2ip(mine.ip) : U6(mine.gl[0]?.a ?? mine.ll)}, ${longIf(his.n)}`); continue; }
      const f = authFail(e.cred, vcred(po, pr, back)), g = authFail(vcred(po, pr, back), e.cred);
      if (f || g) { e.why = 'auth'; if (f && v === 2) err(r.name, 'adj', `OSPF-${o.pid} ADJ   OSPF_VL0: Rcv pkt from ${n2ip(his.ip)} : ${f.txt}`); continue; }
      e.up = true; const z = AR('0'), lsa = z.r1[o.arid] || (z.r1[o.arid] = { t: 1, id: o.arid, adv: o.arid, links: [], B: true, E: false, V: true, rn: r.name });
      lsa.links.push({ t: 4, id: vl.peer, data: mine.addr, cost: d, vnh: e.nh }); lsa.V = true; Q.areas[r.name].add('0');
    }
  }
  runSpf(a => a === '0');
  for (const r of Rs) { const s = Q.areas[r.name]; if (!s) continue; if (s.size > 1 && s.has('0')) Q.abr.add(r.name); for (const a of s) if (A[a]?.r1[P(r).arid]) A[a].r1[P(r).arid].B = s.size > 1; }
  // ---- LSA 3 : résumés et filtres
  const summarize = (r, X, routes) => {
    const out = [], cov = new Set(), o = P(r);
    for (const rg of o.areas[X]?.ranges || []) {
      const q = F.parse(rg.k), comps = Object.values(routes).filter(c => c.l >= q.l && F.net(c.p, q.l) === q.p); rg.active = comps.length;
      rg.metric = comps.length ? rg.cost ?? (o.rfc1583 ? Math.min : Math.max)(...comps.map(c => c.cost)) : 0; if (!comps.length) continue; // compatibilité RFC 1583 active : le plus petit coût
      comps.forEach(c => cov.add(key(c.p, c.l))); if (rg.adv) { out.push({ p: q.p, l: q.l, cost: rg.metric }); Q.disc[r.name].push({ p: q.p, l: q.l, ad: 110 }); }
    }
    for (const c of Object.values(routes)) if (!cov.has(key(c.p, c.l))) out.push({ p: c.p, l: c.l, cost: c.cost });
    return out;
  };
  const m3 = (rn, c) => mmOn(L.R[rn], id)?.sum || c, mx = (r, c) => mmOn(r, id)?.ext || c;
  for (const rn of Q.abr) {
    const r = L.R[rn], o = P(r); Q.sumOut[rn] = {};
    for (const X of Q.areas[rn]) {
      if (X === '0' || !Q.sp[rn][X]) continue; let list = summarize(r, X, Q.sp[rn][X].intra); const fo = o.areas[X]?.filtOut, fi = o.areas['0']?.filtIn;
      if (fo) list = list.filter(e => plMatch(r, F, fo, e.p, e.l)); Q.sumOut[rn][X] = list;
      for (const e of list) if (!fi || plMatch(r, F, fi, e.p, e.l)) AR('0').r3.push({ t: 3, p: e.p, l: e.l, adv: o.arid, metric: m3(rn, e.cost), rn });
    }
  }
  for (const rn of Q.abr) {
    const r = L.R[rn], o = P(r), rid = o.arid, bb = Q.sp[rn]['0'], inter0 = {};
    if (bb) for (const l of A['0'].r3) { if (l.adv === rid) continue; const d = bb.dist['R' + l.adv]; if (d === undefined) continue; const k = key(l.p, l.l), c = d + l.metric; if (!inter0[k] || c < inter0[k].cost) inter0[k] = { p: l.p, l: l.l, cost: c }; }
    let bbList = bb ? summarize(r, '0', bb.intra) : []; const fo0 = o.areas['0']?.filtOut; if (fo0) bbList = bbList.filter(e => plMatch(r, F, fo0, e.p, e.l));
    for (const Y of Q.areas[rn]) {
      if (Y === '0' || !A[Y]) continue; const g = o.areas[Y] || { type: 'normal' }, items = {}, addI = e => { const k = key(e.p, e.l); if (!items[k] || e.cost < items[k].cost) items[k] = { p: e.p, l: e.l, cost: e.cost }; }, def = { p: F.v === 4 ? 0 : 0n, l: 0, cost: g.defCost };
      if (g.type !== 'normal' && g.noSum) addI(def);
      else { if (g.type === 'stub') addI(def); bbList.forEach(addI); Object.values(inter0).forEach(addI); for (const Z of Q.areas[rn]) if (Z !== Y && Z !== '0' && Q.sumOut[rn][Z]) Q.sumOut[rn][Z].forEach(addI); }
      const own = Q.sp[rn][Y]?.intra || {};
      for (const [k, e] of Object.entries(items)) if (!own[k] && !(g.filtIn && !isDef(e) && !plMatch(r, F, g.filtIn, e.p, e.l))) AR(Y).r3.push({ t: 3, p: e.p, l: e.l, adv: rid, metric: m3(rn, e.cost), rn });
    }
  }
  // ---- externes : LSA 5 et 7, traduction
  const sumExt = (r, list) => {
    const out = [], cov = new Set();
    for (const sa of P(r).sums) {
      const q = F.parse(sa.k), comps = list.filter(e => !isDef(e) && e.l >= q.l && F.net(e.p, q.l) === q.p); sa.active = comps.length; if (!comps.length) continue; comps.forEach(c => cov.add(c));
      if (!sa.noAdv) { out.push({ p: q.p, l: q.l, metric: Math.min(...comps.map(c => c.metric)), mt: Math.max(...comps.map(c => c.mt)), fa: 0 }); Q.disc[r.name].push({ p: q.p, l: q.l, ad: 254 }); }
    }
    return out.concat(list.filter(e => !cov.has(e)));
  };
  const fwdAddr = (r, X) => { const xs = Q.byR[r.name].filter(x => x.area === X && x.gl.length), lo = xs.filter(x => x.type === 'LOOPBACK'), pool = (lo.length ? lo : xs).map(x => x.gl[0].a); return pool.length ? pool.reduce((m, a) => a > m ? a : m) : 0; };
  for (const r of Rs) {
    const o = P(r); if (!o || !Q.areas[r.name]) continue; let ext = []; const push = (p, l, d) => { if (id === 'o2' && !d.subnets && len2mask(l) !== classful(p)) return; ext.push({ p, l, metric: d.metric ?? 20, mt: d.mt ?? 2 }); };
    if (o.redist.static) for (const st of statics(r, F)) { const q = F.parse(st.k); if (q.l && inRib(L, r, F, st)) push(q.p, q.l, o.redist.static); }
    if (o.redist.connected) for (const c of connectedOf(L, r, F)) if (!Q.oif[r.name + '|' + c.ifn]) push(c.p, c.l, o.redist.connected);
    const hasDef = statics(r, F).some(s => F.parse(s.k).l === 0 && staticNh(L, r, F, s));
    if (o.defOrig && (o.defOrig.always || hasDef)) ext.push({ p: F.v === 4 ? 0 : 0n, l: 0, metric: o.defOrig.metric ?? 1, mt: o.defOrig.mt ?? 2 });
    const ars = [...Q.areas[r.name]], normal = ars.filter(a => areaType(o, a) === 'normal'), nssas = ars.filter(a => areaType(o, a) === 'nssa');
    ext = sumExt(r, ext);
    if (ext.length && normal.length) { ext.forEach(e => Q.t5.push({ t: 5, p: e.p, l: e.l, metric: mx(r, e.metric), mt: e.mt, adv: o.arid, fa: 0, rn: r.name })); Q.asbr.add(r.name); }
    for (const X of nssas) {
      const Pb = !normal.length, fa = Pb ? fwdAddr(r, X) : 0, g = o.areas[X];
      if (!(g.noRedist && normal.length)) for (const e of ext) { if (isDef(e) && !Pb) continue; AR(X).r7.push({ t: 7, p: e.p, l: e.l, metric: mx(r, e.metric), mt: e.mt, adv: o.arid, fa, P: Pb, rn: r.name }); Q.asbr.add(r.name); }
      if (g.nssaDef && (Q.abr.has(r.name) || hasDef) && !AR(X).r7.some(e => isDef(e) && e.adv === o.arid)) AR(X).r7.push({ t: 7, p: F.v === 4 ? 0 : 0n, l: 0, metric: 1, mt: 2, adv: o.arid, fa: 0, P: false, rn: r.name });
    }
  }
  for (const [X, D] of Object.entries(A)) {
    if (X === '0' || !D.r7.length) continue; const abrs = [...Q.abr].filter(rn => Q.areas[rn].has(X) && areaType(P(L.R[rn]), X) === 'nssa' && Q.sp[rn][X]); if (!abrs.length) continue;
    const tr = abrs.map(rn => L.R[rn]).reduce((m, r) => !m || P(r).arid > P(m).arid ? r : m, null), to = P(tr); D.translator = tr.name;
    let list = D.r7.filter(e => e.P && Q.sp[tr.name][X].dist['R' + e.adv] !== undefined).map(e => ({ p: e.p, l: e.l, metric: e.metric, mt: e.mt, fa: e.fa })); list = sumExt(tr, list);
    for (const e of list) if (!Q.t5.some(z => z.p === e.p && z.l === e.l && z.adv === to.arid)) Q.t5.push({ t: 5, p: e.p, l: e.l, metric: e.metric, mt: e.mt, adv: to.arid, fa: to.areas[X]?.supFa ? 0 : e.fa || 0, rn: tr.name, tr: true });
    if (list.length) Q.asbr.add(tr.name);
  }
  // ---- LSA 4
  const isN = (rn, Y) => areaType(P(L.R[rn]), Y) === 'normal';
  for (const rn of Q.abr) { const rid = P(L.R[rn]).arid; for (const Y of Q.areas[rn]) { if (!isN(rn, Y) || !A[Y]) continue; for (const s of Q.asbr) { const sr = P(L.R[s]).arid; if (s === rn || Q.sp[rn][Y]?.dist['R' + sr] !== undefined) continue; let best = null; for (const Z of Q.areas[rn]) { const d = Z === Y || !isN(rn, Z) ? undefined : Q.sp[rn][Z]?.dist['R' + sr]; if (d !== undefined && (best === null || d < best)) best = d; } if (best !== null) A[Y].r4.push({ t: 4, id: sr, adv: rid, metric: best, rn }); } } }
  for (const rn of Q.abr) { const rid = P(L.R[rn]).arid, bb = Q.sp[rn]['0']; if (!bb) continue; const t4 = A['0'].r4.filter(l => l.adv !== rid); for (const Y of Q.areas[rn]) { if (Y === '0' || !isN(rn, Y) || !A[Y]) continue; for (const l of t4) { const d = bb.dist['R' + l.adv]; if (d === undefined || A[Y].r4.some(z => z.id === l.id && z.adv === rid) || Q.sp[rn][Y]?.dist['R' + l.id] !== undefined) continue; A[Y].r4.push({ t: 4, id: l.id, adv: rid, metric: d + l.metric, rn }); } } }
  for (const s of Q.asbr) for (const a of Q.areas[s] || []) if (A[a]?.r1[P(L.R[s]).arid]) A[a].r1[P(L.R[s]).arid].E = true;
  // ---- choix des routes : le type d'abord (O, O IA, E1/N1, E2/N2), le coût ensuite
  for (const r of Rs) {
    const o = P(r), rn = r.name; if (!o || !Q.areas[rn]) { Q.rt[rn] = []; continue; }
    const rid = o.arid, ars = [...Q.areas[rn]], abr = Q.abr.has(rn), maxP = pathsOf(r, id), best = {};
    // à type et coût égaux : coût vers l'ASBR, puis LSA 7 avec bit P, LSA 5, LSA 7 sans bit P (RFC 3101, 2.5)
    const put = e => { const k = key(e.p, e.l), c = best[k]; if (!e.nh || !e.nh.length) return; const rk = x => [x.rank, x.cost, x.fwd ?? 0, x.pref ?? 0], a = rk(e), b = c && rk(c), j = b ? a.findIndex((z, n) => z !== b[n]) : 0; if (!c || (j >= 0 && a[j] < b[j])) best[k] = { ...e, nh: e.nh.slice(0, maxP) }; else if (j < 0) joinNh(c.nh, e.nh, maxP); };
    for (const a of ars) for (const e of Object.values(Q.sp[rn][a]?.intra || {})) if (!e.dir) put({ p: e.p, l: e.l, cost: e.cost, nh: e.nh, code: 'O', rank: 1, area: a });
    for (const a of abr ? ['0'] : ars) { const s = Q.sp[rn][a]; if (s && A[a]) for (const l of A[a].r3) { const d = s.dist['R' + l.adv]; if (l.adv !== rid && d !== undefined) put({ p: l.p, l: l.l, cost: d + l.metric, nh: s.nh['R' + l.adv], code: 'O IA', rank: 2, area: a, via: l.adv }); } }
    const lookIn = (list, ip) => list.filter(e => F.net(ip, e.l) === e.p).sort((x, y) => y.l - x.l)[0], lookup = ip => { const c = connectedOf(L, r, F).find(z => F.net(ip, z.l) === z.p); return c ? { cost: Q.oif[rn + '|' + c.ifn]?.cost ?? 0, nh: [{ ifn: c.ifn, gw: ip }] } : lookIn(Object.values(best).filter(e => e.rank <= 2), ip); };
    const toAsbr = (sr, areas) => {
      let b = null; for (const a of areas) { const s = Q.sp[rn][a], d = s?.dist['R' + sr]; if (d !== undefined && (!b || d < b.c)) b = { c: d, nh: s.nh['R' + sr] }; } if (b) return b;
      for (const a of abr ? areas.filter(x => x === '0') : areas) { const s = Q.sp[rn][a]; if (s && A[a]) for (const l of A[a].r4) { const d = s.dist['R' + l.adv]; if (l.id !== sr || l.adv === rid || d === undefined) continue; if (!b || d + l.metric < b.c) b = { c: d + l.metric, nh: s.nh['R' + l.adv] }; } } return b;
    };
    const extPut = (e, fw, t, pref) => { if (!fw) return; const z = { p: e.p, l: e.l, nh: fw.nh, via: e.adv, pref, ext: t }; if (e.mt === 1) put({ ...z, cost: fw.c + e.metric, code: `O ${t}1`, rank: 3 }); else put({ ...z, cost: e.metric, fwd: fw.c, code: `O ${t}2`, rank: 4 }); };
    const normals = ars.filter(a => areaType(o, a) === 'normal'), viaFa = f => f && { c: f.cost, nh: f.nh };
    if (normals.length) for (const e of Q.t5) if (e.adv !== rid) extPut(e, e.fa ? viaFa(lookup(e.fa)) : toAsbr(e.adv, normals), 'E', 1);
    for (const X of ars.filter(a => areaType(o, a) === 'nssa')) { const s = Q.sp[rn][X]; if (s && A[X]) for (const e of A[X].r7) { if (e.adv === rid || (abr && isDef(e) && !e.P)) continue; const d = s.dist['R' + e.adv]; if (d === undefined) continue; extPut(e, e.fa ? viaFa(lookIn(Object.values(s.intra).filter(z => !z.dir), e.fa) || lookup(e.fa)) : { c: d, nh: s.nh['R' + e.adv] }, 'N', e.P ? 0 : 2); } }
    let list = Object.values(best); const dl = o.dlIn; if (dl) list = list.filter(e => plMatch(r, F, dl, e.p, e.l));
    for (const d of Q.disc[rn]) if (!list.some(e => e.p === d.p && e.l === d.l && e.null0)) list.push({ p: d.p, l: d.l, code: 'O', cost: 0, nh: [], null0: true, ad: d.ad, rank: 0 });
    Q.rt[rn] = list.map(e => ({ ...e, src: id }));
  }
  return Q;
}
// une statique est-elle installée ? (une flottante battue par OSPF n'est pas redistribuée : on se fie au dernier calcul stable)
const inRib = (L, r, F, st) => !!staticNh(L, r, F, st);

function ribOf(L, C, r, F, ids) {
  const rib = [];
  for (const c of connectedOf(L, r, F)) { rib.push({ p: c.p, l: c.l, code: F.v === 6 && c.l === 128 ? 'LC' : 'C', ad: 0, cost: 0, nh: [{ ifn: c.ifn, gw: null }] }); if (c.l !== F.host) rib.push({ p: c.a, l: F.host, code: 'L', ad: 0, cost: 0, nh: [{ ifn: c.ifn, gw: null }] }); }
  const offer = e => { const k = rib.findIndex(z => z.p === e.p && z.l === e.l && z.code !== 'L'); if (k >= 0) { if (rib[k].ad <= e.ad) return; rib.splice(k, 1); } rib.push(e); };
  for (const st of statics(r, F)) { const h = staticNh(L, r, F, st), q = F.parse(st.k); if (h) offer({ p: q.p, l: q.l, code: 'S', ad: st.ad ?? 1, cost: 0, null0: h.ifn === 'Nu0', nh: [h] }); }
  for (const id of ids) for (const e of C.I[id].rt[r.name] || []) offer({ ...e, ad: e.ad ?? proc(r, id).dist });
  rib.sort(byPfx);
  return rib;
}
function lsaMeta(L, Q) { // numéro de séquence et âge, stables tant que le contenu ne change pas
  const { id, A } = Q, S = JSON.stringify, big = a => S(a, (k, v) => typeof v === 'bigint' ? String(v) : v), P = p => String(p);
  const meta = (k, obj) => { k = id + '|' + k; const h = hash(big(obj)), m = L.st.lsa[k]; if (!m) L.st.lsa[k] = { h, seq: 0x80000001, t: now(), k }; else if (m.h !== h) { m.h = h; m.seq++; m.t = now(); } return L.st.lsa[k]; };
  const note = (ty, a, l, id2) => { const m = l.meta, k = m.k + '#' + m.seq; if (m.n !== k) { if (!L.quiet) Q.chg.push({ ty, a, id: id2, adv: l.adv, seq: m.seq }); m.n = k; } };
  for (const [a, D] of Object.entries(A)) {
    for (const l of Object.values(D.r1)) l.meta = meta(`1|${a}|${l.id}`, [l.B, l.E, l.links.map(z => [z.t, z.id, z.p, z.l, z.cost])]);
    for (const l of Object.values(D.r1)) note('R', a, l, n2ip(l.id));
    for (const l of Object.values(D.r2)) l.meta = meta(`2|${a}|${l.key}`, [l.l, l.att]);
    for (const l of Object.values(D.r2)) note('N', a, l, typeof l.id === 'number' ? n2ip(l.id) : '0.0.0.5');
    for (const l of D.r3) l.meta = meta(`3|${a}|${P(l.p)}/${l.l}|${l.adv}`, [l.metric]);
    for (const l of D.r4) l.meta = meta(`4|${a}|${l.id}|${l.adv}`, [l.metric]);
    for (const l of D.r7) l.meta = meta(`7|${a}|${P(l.p)}/${l.l}|${l.adv}`, [l.metric, l.mt, l.fa]);
    for (const l of D.r3) note('SN', a, l, Q.F.fmt(l.p)); for (const l of D.r4) note('SA', a, l, n2ip(l.id)); for (const l of D.r7) note('X', a, l, Q.F.fmt(l.p));
    D.r3.sort((x, y) => byPfx(x, y) || x.adv - y.adv);
    const sig = hash(Object.values(D.r1).concat(Object.values(D.r2)).map(l => l.meta.seq).join());
    for (const rn of Object.keys(Q.areas)) if (Q.areas[rn].has(a)) { const k = id + '|' + rn + '|' + a, s = L.st.spf[k]; if (!s || s.sig !== sig) L.st.spf[k] = { sig, n: (s ? s.n : 0) + 1, t: now() }; }
  }
  for (const l of Q.t5) l.meta = meta(`5|${P(l.p)}/${l.l}|${l.adv}`, [l.metric, l.mt, l.fa]);
  spfLog(L, Q);
}

// ================================================================ throttling : combien de calculs, et quand
// t : instants des changements (ms) ; [start, hold, max]. Une attente double tant que les changements continuent d'arriver, et
// retombe à start après une période calme. now0 : le premier passage est immédiat (génération d'un LSA).
function throttle(t, [start, hold, max], now0) {
  const out = []; let last = -Infinity, wait = 0;
  for (const x of t) {
    if (out.length && x <= last) continue;                       // déjà couvert par un calcul programmé plus tard
    if (x - last >= wait) { last = x + (now0 ? 0 : start); wait = now0 ? Math.max(start, hold) : hold; } else { last += wait; wait = Math.min(2 * wait, max); }
    out.push(last);
  }
  return out;
}
const HOP = 6; // ms par saut : réception, copie dans la LSDB, renvoi
function hopsTo(L, id, a, b) { const Q = L.c.I[id], d = { [a]: 0 }, q = [a]; for (const n of q) for (const x of Q.byR[n] || []) for (const y of x.nb) if (y.st === 'FULL' && d[y.x.rn] === undefined) { d[y.x.rn] = d[n] + 1; q.push(y.x.rn); } return d[b]; }
// un lien de « from » tombe (perte de porteuse) : au bout de combien de ms « rn » a-t-il recalculé ses routes ?
function conv(L, from, rn, id = 'o2') { const h = hopsTo(L, id, from, rn); return h === undefined ? Infinity : h * HOP + thrOf(L.R[rn], id, 'spf')[0] + 4; }
// un lien de « from » bat n fois, toutes les gap ms : LSA émis, LSA acceptés et calculs SPF chez « rn »
function churn(L, rn, c = L.spec.churn, id = 'o2') {
  const h = hopsTo(L, id, c.r, rn); if (h === undefined) return { lsa: 0, got: 0, spf: 0, times: [], end: Infinity }; const ev0 = Array.from({ length: c.n }, (_, i) => i * c.gap), gen = throttle(ev0, thrOf(L.R[c.r], id, 'lsa'), true), arr = thrOf(L.R[rn], id, 'arr'); let last = -Infinity; const got = [];
  for (const t of gen) { const x = t + h * HOP; if (x - last >= arr || !h) { got.push(x); last = x; } else if (t === gen[gen.length - 1]) got.push(x + 5000); } // LSA trop rapproché : refusé, puis retransmis 5 s plus tard
  const spf = throttle(got, thrOf(L.R[rn], id, 'spf')); return { lsa: gen.length, got: got.length, spf: spf.length, times: spf, end: spf[spf.length - 1] - ev0[ev0.length - 1] };
}
// à chaque changement de LSDB : une ligne dans show ip ospf statistics, une séquence dans show ip ospf events
function spfLog(L, Q) {
  if (!Q.chg.length || L.quiet) return; const t0 = now();
  for (const rn of Object.keys(Q.areas)) {
    const r = L.R[rn], me = proc(r, Q.id).arid, mine = Q.chg.filter(c => Q.areas[rn].has(c.a)); if (!mine.length) continue;
    const k = Q.id + '|' + rn, E = L.st.oev[k] ||= [], put = (t, m) => { E.push([t, m]); }, thr = thrOf(r, Q.id, 'spf'), s = L.st.thr[k], TY = { R: 1, N: 2, SN: 3, SA: 4, X: 7 }; let first = null;
    for (const c of mine.slice(0, 8)) { const t = t0 + (c.adv === me ? 0 : HOP), sq = c.seq.toString(16).toUpperCase(); if (first == null || t < first) first = t; put(t, c.adv === me ? `Generate Changed Type-${TY[c.ty]} LSA, LSID ${c.id}, Seq# ${sq}, Age 0, Area ${c.a}` : `Rcv Changed Type-${TY[c.ty]} LSA, LSID ${c.id}, Adv-Rtr ${n2ip(c.adv)}, Seq# ${sq}, Age 2, Area ${c.a}`); }
    const c0 = mine[0], areas = [...new Set(mine.map(c => c.a))], busy = s && first < s.t + s.w, at = busy ? s.t + s.w : first + thr[0], w = busy ? Math.min(2 * s.w, thr[2]) : thr[1]; L.st.thr[k] = { t: at, w };
    put(first, `Schedule SPF, Topo Base, Area ${c0.a}, spf-type Full, Change in LSA Type ${c0.ty}, LSID ${c0.id}, Adv-Rtr ${n2ip(c0.adv)}`); put(at, `Starting SPF, Topo Base, wait-interval ${busy ? s.w : thr[0]}ms`);
    for (const a of areas) put(at, `Starting Intra-Area SPF, Topo Base, Area ${a}, spf_type Full`); put(at + 1, `End of SPF, Topo Base, SPF time 1ms, next wait-interval ${w}ms`); E.splice(0, Math.max(0, E.length - 60));
    for (const a of areas) { const H = L.st.hist[k + '|' + a] ||= []; H.push({ t: at, why: ['R', 'N', 'SN', 'SA', 'X'].filter(y => mine.some(c => c.a === a && c.ty === y)) }); if (H.length > 10) H.shift(); }
  }
}

// ================================================================ EIGRP : adresses en BigInt pour les deux familles
const BITS = { 4: 32, 6: 128 }, Fof = af => af === 6 ? F6 : F4;
const bigOf = n => typeof n === 'bigint' ? n : BigInt(n);
const maskE = (af, l) => l <= 0 ? 0n : ((1n << BigInt(l)) - 1n) << BigInt(BITS[af] - l);
const netE = (af, n, l) => n & maskE(af, l);
const eAddr = (af, s) => { const v = Fof(af).addr(s); return v == null ? null : bigOf(v); };
const eFmt = (af, n) => af === 6 ? U6(n) : n2ip(Number(n));
const pfxE = (af, n, l) => eFmt(af, netE(af, n, l)) + '/' + l;
function parsePfx(s) { const af = String(s).includes(':') ? 6 : 4, q = Fof(af).parse(String(s).toLowerCase()); return q ? { af, n: bigOf(q.p), host: bigOf(q.a), l: q.l, k: pfxE(af, bigOf(q.p), q.l) } : null; }
const defDly = n => ({ Gi: 10, Te: 10, Fa: 100, Se: 20000, Lo: 5000, Tu: 50000 })[n.slice(0, 2)] || 10; // microsecondes
const dlyOf = i => i.dly != null ? i.dly * 10 : defDly(i.name);                                       // « delay » se saisit en dizaines de microsecondes
const psOf = (i, wide) => wide && i.dly == null && defBw(i.name) > 1000000 ? 1e13 / defBw(i.name) : dlyOf(i) * 1e6; // en picosecondes
const eAddrs = (i, af) => prefs(i, Fof(af)).map(g => ({ n: bigOf(g.a), l: g.l }));
// ---------------------------------------------------------------- modèle : une instance = une famille d'adresses d'un processus
const mkSet = () => ({ hello: null, hold: null, sum: [], sh: null, nhs: null, mode: null, pwd: null, chain: null, pas: null, shut: null });
const mkInst = (style, id, as, af) => ({ style, id: String(id), as, af, rid: null, arid: null, nets: [], pasDef: false, pas: new Set(), npas: new Set(), k: [1, 0, 1, 0, 0], variance: 1, maxPaths: 4, adInt: 90, adExt: 170, redist: {}, stub: null, shut: false, rs: 128, afi: {}, act: 3, dl: [], t0: now() });
const wideOf = o => o.style === 'named', instId = (rn, o) => `${rn}|${o.style[0]}|${o.id}|${o.af}`;
function eff(o, i) { // réglages d'interface vus par une instance : commandes d'interface en classic, af-interface en named
  const base = { hello: 5, hold: 15, sum: [], sh: true, nhs: true, mode: null, pwd: null, chain: null, pas: false, shut: false }, put = s => { for (const k in base) if (s && s[k] != null && !(Array.isArray(s[k]) && !s[k].length)) base[k] = s[k]; };
  if (o.style === 'classic') { put(i.e[o.af + '|' + o.as]); base.pas = o.pasDef ? !o.npas.has(i.name) : o.pas.has(i.name); base.shut = false; } else { put(o.afi.default); put(o.afi[i.name]); }
  return base;
}
function sendAuth(r, s) { // ce qu'une interface joint à ses paquets
  const c = s.chain && r.kc[s.chain], ids = c ? Object.keys(c).map(Number).sort((a, b) => a - b).filter(k => c[k].str != null) : [];
  if (s.mode === 'sha') return { mode: 'sha', pwd: s.pwd, id: ids.length ? ids[0] : 0, str: ids.length ? c[ids[0]].str : null };
  if (s.mode !== 'md5' || !c) return null; return ids.length ? { mode: 'md5', id: ids[0], str: c[ids[0]].str } : { mode: 'md5', id: 0, str: null };
}
function judge(ra, sa, p) { // verdict de a sur un paquet de b : null si accepté
  const mine = sendAuth(ra, sa); if (!mine && !p) return null; if (!mine) return { why: 'authentication off or key-chain missing' }; if (!p) return { why: 'missing authentication' };
  if (mine.mode !== p.mode) return { why: 'invalid authentication' }; if (p.mode === 'sha') return mine.pwd === p.pwd && mine.str === p.str ? null : { why: 'invalid authentication' };
  const k = ra.kc[sa.chain][p.id]; if (!k || k.str == null) return { why: 'invalid authentication', key: `EIGRP: pkt key id = ${p.id}, key not defined or not live` };
  return k.str === p.str ? null : { why: 'invalid authentication', key: `EIGRP: pkt key id = ${p.id}, authentication mismatch` };
}
// métrique composite. classic : 256 × (10^7/débit + délai/10 µs) ; wide : 65536 × (10^7/débit + délai en µs)
function eMetric(k, v, wide) {
  const thr = wide ? Math.floor(1e7 * 65536 / v.bw) : 256 * Math.floor(1e7 / v.bw), lat = Math.floor(wide ? v.dly * 65536 / 1e6 : v.dly * 256 / 1e7);
  let m = k[0] * thr + Math.floor(k[1] * thr / 255) + k[2] * lat; if (k[4]) m = Math.floor(m * k[4] / (255 + k[3])); return m;
}
const eRib = (o, m) => wideOf(o) ? Math.floor(m / o.rs) : m;
// ---------------------------------------------------------------- ACL standard et route-map (pour les leak-map)
function aclMatch(r, name, n) { const l = r.acl[name]; if (!l) return true; for (const e of l) if ((Number(n) & ~e.wc) >>> 0 === e.ip) return e.act === 'permit'; return false; }
// null : la route-map n'existe pas ; sinon true ou false. Une liste citée mais absente laisse tout passer, comme sur IOS
function rmEval(r, name, af, n, l) {
  const rm = r.rm[name]; if (!rm) return null; const F = Fof(af), p = af === 6 ? n : Number(n);
  for (const s of rm.slice().sort((a, b) => a.seq - b.seq)) {
    const mine = s.m.filter(m => m.af === af), other = s.m.some(m => m.af !== af); if (other && !mine.length) continue;
    if (mine.every(m => m.names.some(x => m.pl ? plMatch(r, F, x, p, l) : aclMatch(r, x, n)))) return s.act === 'permit';
  }
  return false;
}

// ================================================================ EIGRP : voisins, topologie, routes proposées
function eigrp(L, C0) {
  const C = { oif: {}, by: {}, inst: {}, errs: [], top: {}, rt: {}, dup: [], act: {} }, list = [];
  for (const r of Object.values(L.R)) for (const o of r.eig) {
    const id = instId(r.name, o), X = { id, r, o }; C.inst[id] = X; C.by[id] = []; list.push(X);
    if (o.rid) o.arid = o.rid; else if (!o.arid) { const a = autoRid(L, r); o.arid = a == null ? null : n2ip(a); }
    X.on = !o.shut && !!o.arid && (o.af === 4 || r.v6r); if (!X.on) continue;
    for (const i of Object.values(r.ifs)) {
      if (!ifUp(L, r, i)) continue; if (o.af === 4 ? i.ip == null || !o.nets.some(n => ((i.ip & ~n.wc) >>> 0) === n.ip) : !v6on(i) || (o.style === 'classic' && !i.e6.includes(o.as))) continue;
      const s = eff(o, i); if (s.shut) continue;
      const x = { X, o, r, rn: r.name, i, n: i.name, key: r.name + '|' + i.name, s, ip: o.af === 4 ? BigInt(i.ip) : llAddr(r.name, i), len: o.af === 4 ? i.len : 64, lo: i.name.startsWith('Lo'), passive: !!s.pas, bw: bwOf(i), dly: psOf(i, wideOf(o)), nb: [], flap: [] };
      C.oif[id + '#' + i.name] = x; C.by[id].push(x);
    }
  }
  eNeighbours(L, C); eTopology(L, C, C0, list); return C;
}
function eNeighbours(L, C) {
  const err = (x, kind, msg) => C.errs.push({ rn: x.rn, kind, msg }), onKey = {}; for (const x of Object.values(C.oif)) (onKey[x.key] ||= []).push(x);
  for (const s of L.segs) for (let p = 0; p < s.ends.length; p++) for (let q = p + 1; q < s.ends.length; q++) {
    if (!reach(s, s.ends[p], s.ends[q]) || s.nomc) continue;
    for (const a of onKey[s.ends[p]] || []) for (const b of onKey[s.ends[q]] || []) {
      if (a.passive || b.passive || a.o.af !== b.o.af || a.o.as !== b.o.as) continue; // AS différent : ignoré, sans message
      const both = f => [f(a, b), f(b, a)], tag = `EIGRP-IPv${a.o.af} ${a.o.as}`, who = (u, v) => `Neighbor ${eFmt(a.o.af, v.ip)} (${longIf(u.n)})`;
      if (both((u, v) => { const j = judge(u.r, u.s, sendAuth(v.r, v.s)); if (j) { if (j.key) err(u, 'pkt', j.key); err(u, 'pkt', `EIGRP: ${longIf(u.n)}: ignored packet from ${eFmt(u.o.af, v.ip)}, opcode = 5 (${j.why})`); } return j; }).some(Boolean)) continue;
      if (a.o.af === 4 && both((u, v) => { const bad = netE(4, u.ip, u.len) !== netE(4, v.ip, u.len); if (bad) err(u, 'sys', `%DUAL-6-NBRINFO: ${tag}: ${who(u, v)} is blocked: not on common subnet (${eFmt(4, u.ip)}/${u.len})`); return bad; }).some(Boolean)) continue;
      if (a.o.k.join() !== b.o.k.join()) { both((u, v) => err(u, 'sys', `%DUAL-5-NBRCHANGE: ${tag}: ${who(u, v)} is down: K-value mismatch`)); continue; }
      // hold time annoncé plus court que l'intervalle Hello de son émetteur : le voisin l'oublie entre deux Hello
      if (both((u, v) => { const f = v.s.hold <= v.s.hello; if (f) err(u, 'sys', `%DUAL-5-NBRCHANGE: ${tag}: ${who(u, v)} is down: holding time expired`); return f; }).some(Boolean)) { a.flap.push(b); b.flap.push(a); continue; }
      a.nb.push(b); b.nb.push(a);
    }
  }
}
// table annoncée par l'interface y (celle du voisin qui parle) : stub et sa leak-map, résumés et leur leak-map, filtre, split horizon
function adverts(T, y) {
  const o = y.o, r = y.r, af = o.af, out = {}, sums = y.s.sum.map(s => ({ n: eAddr(af, s.p), l: s.l, leak: s.leak, list: [] }));
  const dls = o.dl.filter(d => d.dir === 'out' && (!d.ifn || d.ifn === y.n)), okDl = (n, l) => dls.every(d => plMatch(r, Fof(af), d.pl, af === 6 ? n : Number(n), l));
  for (const [k, e] of Object.entries(T[y.X.id])) {
    if (e.sum || e.lost) continue; // e.lost : la RIB a préféré une autre source, EIGRP n'annonce pas ce qu'il n'utilise pas
    if (o.stub && !(e.conn ? o.stub.connected : e.red ? o.stub.redistributed || (e.red === 'Static' ? o.stub.static : o.stub.connected) : false) && !(o.stub.leak && rmEval(r, o.stub.leak, af, e.n, e.l) === true)) continue;
    const c = sums.find(s => e.l > s.l && netE(af, e.n, s.l) === s.n); if (c) { c.list.push(e); if (!(c.leak && rmEval(r, c.leak, af, e.n, e.l) === true)) continue; }
    if (!okDl(e.n, e.l) || (y.s.sh && (e.conn ? e.ifn === y.n : e.succ.some(h => h.ifn === y.n)))) continue;
    out[k] = { n: e.n, l: e.l, vec: e.vec, gw: !y.s.nhs && e.succ.length && e.succ[0].ifn === y.n ? e.succ[0].gw : null };
  }
  if (!o.stub || o.stub.summary) for (const s of sums) if (s.list.length && okDl(s.n, s.l)) { const b = s.list.reduce((a, e) => e.fd < a.fd ? e : a); out[pfxE(af, s.n, s.l)] = { n: s.n, l: s.l, vec: { ...b.vec, orig: o.arid, on: y.rn, ext: null }, gw: null }; }
  return out;
}
function eTopology(L, C, C0, list) {
  const own = {}, pre = {}; // pre : distances déjà installées par les autres sources
  for (const X of list) {
    const { r, o, id } = X, t = own[id] = {}, w = wideOf(o), F = Fof(o.af); if (!X.on) continue;
    pre[id] = new Map(C0.rib[o.af][r.name].filter(e => e.code !== 'L').map(e => [pfxE(o.af, bigOf(e.p), e.l), e.ad]));
    for (const x of C.by[id]) for (const a of eAddrs(x.i, o.af)) { const v = { bw: x.bw, dly: x.dly, hops: 0, orig: o.arid, on: r.name, ext: null }; t[pfxE(o.af, a.n, a.l)] ||= { n: netE(o.af, a.n, a.l), l: a.l, conn: longIf(x.n), ifn: x.n, vec: v, fd: eMetric(o.k, v, w), succ: [], cands: [] }; }
    const inj = (n, l, ifn, how) => { const k = pfxE(o.af, n, l), i = r.ifs[ifn]; if (t[k]) return; const v = { bw: i ? bwOf(i) : 10000000, dly: i ? psOf(i, w) : 0, hops: 0, orig: o.arid, on: r.name, ext: how }; t[k] = { n, l, red: how, ifn, vec: v, fd: eMetric(o.k, v, w), succ: [], cands: [] }; };
    if (o.redist.connected) for (const c of connectedOf(L, r, F)) inj(bigOf(c.p), c.l, c.ifn, 'Connected');
    if (o.redist.static) for (const s of statics(r, F)) { const h = staticNh(L, r, F, s), q = F.parse(s.k); if (h) inj(bigOf(q.p), q.l, h.ifn, 'Static'); }
  }
  let T = own;
  for (let it = 0; it < 60; it++) {
    const next = {}; C.dup = [];
    for (const X of list) {
      const { r, o, id } = X, t = next[id] = {}, w = wideOf(o), dls = o.dl.filter(d => d.dir === 'in');
      for (const [k, e] of Object.entries(own[id])) t[k] = { ...e, succ: [], cands: [] };
      for (const x of C.by[id]) for (const y of x.nb) for (const [k, e] of Object.entries(adverts(T, y))) {
        if (e.vec.hops + 1 > 100 || dls.some(d => (!d.ifn || d.ifn === x.n) && !plMatch(r, Fof(o.af), d.pl, o.af === 6 ? e.n : Number(e.n), e.l))) continue;
        if (e.vec.orig === o.arid) { if (e.vec.on !== r.name) C.dup.push({ rn: r.name, k, orig: e.vec.orig, ext: !!e.vec.ext }); continue; }
        const v = { bw: Math.min(e.vec.bw, x.bw), dly: e.vec.dly + x.dly, hops: e.vec.hops + 1, orig: e.vec.orig, on: e.vec.on, ext: e.vec.ext };
        (t[k] ||= { n: e.n, l: e.l, fd: Infinity, succ: [], cands: [] }).cands.push({ ifn: x.n, gw: e.gw != null && e.gw !== x.ip ? e.gw : y.ip, from: y.ip, nbr: y.rn, nid: y.X.id, rd: eMetric(o.k, e.vec, w), metric: eMetric(o.k, v, w), vec: v });
      }
      for (const [k, e] of Object.entries(t)) {
        e.cands.sort((a, b) => a.metric - b.metric || (a.from < b.from ? -1 : 1)); if (e.conn || e.red) continue;
        const int = e.cands.filter(c => !c.vec.ext), pool = int.length ? int : e.cands, b = pool[0]; e.fd = b.metric; e.vec = b.vec; e.succ = pool.filter(c => c.metric === b.metric);
        const ad = pre[id].get(k); e.lost = ad !== undefined && ad < (b.vec.ext ? o.adExt : o.adInt);
      }
    }
    const sig = q => JSON.stringify(Object.entries(q).map(([n, t]) => [n, Object.entries(t).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([k, e]) => [k, e.fd, e.cands.map(c => [String(c.gw), c.rd, c.metric])])]));
    const same = sig(next) === sig(T); T = next; if (same) break;
  }
  C.top = T;
  for (const X of list) {
    const { r, o, id } = X, t = T[id], rt = C.rt[id] = [], w = wideOf(o), num = n => o.af === 6 ? n : Number(n);
    for (const [k, e] of Object.entries(t)) {
      if (e.conn || e.red) continue; const ext = !!e.vec.ext, use = e.cands.filter(c => !!c.vec.ext === ext && (c.metric === e.fd || (c.rd < e.fd && c.metric <= o.variance * e.fd))).slice(0, o.maxPaths), mx = Math.max(...use.map(c => c.metric));
      rt.push({ k, p: num(e.n), l: e.l, code: ext ? 'D EX' : 'D', src: 'e', as: o.as, ad: ext ? o.adExt : o.adInt, cost: eRib(o, e.fd), vec: e.vec, nh: use.map(c => ({ ifn: c.ifn, gw: num(c.gw), metric: eRib(o, c.metric), vec: c.vec, share: Math.floor(mx / c.metric) })) });
    }
    if (!X.on) continue;
    for (const x of C.by[id]) for (const s of x.s.sum) { // résumé : une route Null0 locale, distance 5, dès qu'un composant existe
      const n = eAddr(o.af, s.p), comp = Object.values(t).filter(e => !e.sum && e.l > s.l && netE(o.af, e.n, s.l) === n); if (!comp.length) continue; const b = comp.reduce((a, e) => e.fd < a.fd ? e : a), k = pfxE(o.af, n, s.l), j = rt.findIndex(z => z.k === k); if (j >= 0) { if (rt[j].null0) continue; rt.splice(j, 1); }
      rt.push({ k, p: num(n), l: s.l, code: 'D', src: 'e', as: o.as, ad: 5, cost: eRib(o, b.fd), null0: true, nh: [], vec: b.vec }); t[k] = { ...(t[k] || { n, l: s.l, succ: [], cands: [] }), n, l: s.l, fd: b.fd, vec: b.vec, sum: true, succ: [] };
    }
  }
}
function mergeE(L, r, af) { // les routes EIGRP entrent dans la RIB si leur distance l'emporte ; puis l'âge de chaque route
  const rib = L.c.rib[af][r.name], F = Fof(af);
  for (const o of r.eig) if (o.af === af) for (const e of L.c.E.rt[instId(r.name, o)] || []) { const k = rib.findIndex(z => z.p === e.p && z.l === e.l && z.code !== 'L'); if (k >= 0) { if (rib[k].ad <= e.ad) continue; rib.splice(k, 1); } rib.push(e); }
  rib.sort(byPfx); for (const e of rib) { const k = r.name + '|' + F.key(e.p, e.l), sig = e.code + e.cost + e.nh.map(h => h.ifn + h.gw).join(), o = L.st.rt[k]; if (!o || o.sig !== sig) L.st.rt[k] = { sig, t: now() }; }
}
// ================================================================ calcul diffusant : jusqu'où va une Query ?
// B : état avant la perte, C : voisinages encore debout. Un routeur interrogé répond aussitôt s'il ignore le préfixe (résumé,
// filtre) ou s'il a un autre chemin sûr ; sinon il devient Active et interroge à son tour. Un stub n'est jamais interrogé.
function spread(L, B, C, P, starts) {
  const act = new Set(starts), order = [...starts], asked = new Set(), kids = {}, sent = [], from = {}; for (const id of starts) from[id] = null;
  for (const id of order) {
    kids[id] = [];
    for (const x of B.by[id] || []) for (const y of x.nb) {
      const yid = y.X.id; if (from[id] === yid || y.o.stub || !C.by[id]?.some(z => z.n === x.n && z.nb.some(q => q.X.id === yid))) continue; const seg = L.segOf[x.key], lossy = !!(seg && seg.lossy);
      asked.add(yid); sent.push([id, yid]); if (act.has(yid)) continue; kids[id].push({ id: yid, x, y, lossy }); const e = B.top[yid] && B.top[yid][P]; if (!e || e.conn || e.red || e.sum) continue;
      const best = e.cands.find(c => !act.has(c.nid)); if (best && best.rd < e.fd) continue; act.add(yid); order.push(yid); from[yid] = id;
    }
  }
  return { act: order, asked, kids, sent };
}
function queries(L, B) { // après un changement : quels préfixes sont devenus Active, et qui a été interrogé
  const C = L.c.E, lost = {};
  for (const [id, t] of Object.entries(B.top)) { const now_ = C.top[id]; if (!now_ || !C.inst[id].on) continue; for (const [k, e] of Object.entries(t)) { if (e.sum) continue; const n = now_[k];
    if (e.conn || e.red) { if (!n) (lost[k] ||= []).push(id); continue; } // le réseau directement connecté a disparu ici
    const up = c => (C.by[id] || []).some(x => x.n === c.ifn && x.nb.some(y => y.X.id === c.nid)); const best = e.cands.find(up); if (e.succ.length && !e.succ.some(up) && !(best && best.rd < e.fd)) (lost[k] ||= []).push(id); } }
  for (const [k, ids] of Object.entries(lost)) {
    const s = spread(L, B, C, k, ids), q = { k, from: ids.map(i => C.inst[i].r.name), asked: [...s.asked].map(i => B.inst[i].r.name), act: s.act.map(i => B.inst[i].r.name) }; L.st.q.push(q); if (L.st.q.length > 12) L.st.q.shift();
    const T = id => L.st.tr[id] ||= { qs: 0, qr: 0, rs: 0, rr: 0 }; for (const [a, b] of s.sent) { T(a).qs++; T(b).qr++; T(b).rs++; T(a).rr++; const r = C.inst[b]?.r; if (r && r.dbg.pkt) for (const z of C.by[b]) if (z.nb.some(y => y.X.id === a)) r.out.push(stamp() + `EIGRP: Received QUERY on ${z.n} - paklen 45 nbr ${eFmt(C.inst[b].o.af, z.nb.find(y => y.X.id === a).ip)}`); }
  }
}
function stuck(L, B, f) { // spec.flap : un LAN bat sans cesse derrière un lien à pertes, la route reste Active
  const C = L.c.E, i = L.R[f.r].ifs[f.ifn]; if (!i || i.shut || i.ip == null) return; const P = pfxE(4, BigInt(i.ip), i.len), start = Object.values(B.inst).find(X => X.r.name === f.r && X.o.af === 4 && B.top[X.id][P]); if (!start) return;
  const { kids, asked } = spread(L, B, B, P, [start.id]); C.asked = [...asked].map(id => B.inst[id].r.name);
  const wait = id => { const w = (kids[id] || []).filter(k => { const s = wait(k.id); return s || k.lossy; }); if (w.length) (C.act[id] ||= {})[P] = { p: P, origin: id === start.id, wait: w.map(k => ({ ip: k.y.ip, ifn: k.x.n, lossy: k.lossy })) }; return w.length > 0; };
  C.sia = wait(start.id); if (!C.sia) return;
  for (const [id, m] of Object.entries(C.act)) for (const w of m[P].wait) if (w.lossy) { const X = C.inst[id], t = `EIGRP-IPv4 ${X.o.as}`; C.errs.push({ rn: X.r.name, kind: 'sys', msg: `%DUAL-3-SIA: Route ${P} stuck-in-active state in ${t}.  Cleaning up` }, { rn: X.r.name, kind: 'sys', msg: `%DUAL-5-NBRCHANGE: ${t}: Neighbor ${eFmt(4, w.ip)} (${longIf(w.ifn)}) is down: stuck in active` }); }
}
function fsmTrace(L, old) { // debug eigrp fsm : le raisonnement de DUAL à chaque changement
  const C = L.c.E;
  for (const X of Object.values(C.inst)) {
    if (!X.r.dbg.fsm || !old.top[X.id]) continue; const af = X.o.af, INF = wideOf(X.o) ? '72057594037927935' : '4294967295', A = old.top[X.id], B = C.top[X.id] || {}, say = t => X.r.out.push(stamp() + 'DUAL: ' + t), peers = (C.by[X.id] || []).flatMap(x => x.nb), stubs = peers.filter(y => y.o.stub).length;
    for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
      const a = A[k], b = B[k]; if ((a || b).conn || (a || b).red || a?.sum || b?.sum) continue; const key = e => e ? e.succ.map(c => c.nbr + c.metric).join() : ''; if (key(a) === key(b)) continue; const inst = () => say(`RT installed ${k} via ${eFmt(af, b.succ[0].gw)}`);
      if (!a || (b && b.succ.length && b.fd <= a.fd)) { for (const c of b.succ) say(`rcvupdate: ${k} via ${eFmt(af, c.from)} metric ${c.metric}/${c.rd}`); inst(); continue; }
      const nw = c => b && b.cands.find(z => z.from === c.from), found = b && a.cands.some(c => { const z = nw(c); return z && z.rd < a.fd && z.metric === b.fd; }); say(`Find FS for dest ${k}. FD is ${a.fd}, RD is ${a.fd}`);
      for (const c of a.cands) { const z = nw(c); say(`        ${eFmt(af, c.from)} metric ${z ? z.metric : INF}/${z ? z.rd : INF}`); } if (found) { say(`        found Dmin is ${b.fd}`); inst(); continue; }
      say(`        not found Dmin is ${INF}`); say(`Peer total/stub ${peers.length}/${stubs}`); if (peers.length > stubs) { say(`Dest ${k} entering active state.`); say(`Set reply-status table. Count is ${peers.length - stubs}.`); }
      if (b && b.succ.length) { say(`Going passive on ${k}. New FD is ${b.fd}`); inst(); } else for (const c of a.succ) say(`Removing dest ${k}, nexthop ${eFmt(af, c.gw)}`);
    }
  }
}
function logEig(L) {
  const C = L.c.E, cur = {}; for (const x of Object.values(C.oif)) for (const y of x.nb) { const k = x.X.id + '#' + x.n + '>' + eFmt(x.o.af, y.ip); cur[k] = { rn: x.rn, ifn: x.n, ox: x.X.id + '#' + x.n, oy: y.X.id + '#' + y.n, msg: `EIGRP-IPv${x.o.af} ${x.o.as}: Neighbor ${eFmt(x.o.af, y.ip)} (${longIf(x.n)})`, t: L.st.en[k] ? L.st.en[k].t : L.quiet ? now() - 7340000 : now() }; }
  if (!L.quiet) {
    for (const [k, p] of Object.entries(L.st.en)) if (!cur[k]) { const r = L.R[p.rn], i = r.ifs[p.ifn]; if (!C.oif[p.ox] && i && ifUp(L, r, i)) continue; const y = C.oif[p.oy]; emit(L, p.rn, `%DUAL-5-NBRCHANGE: ${p.msg} is down: ${!i || !ifUp(L, r, i) ? 'interface down' : y && !y.passive ? 'Auth failure' : 'Interface PEER-TERMINATION received'}`, true); }
    for (const [k, c] of Object.entries(cur)) if (!L.st.en[k]) emit(L, c.rn, `%DUAL-5-NBRCHANGE: ${c.msg} is up: new adjacency`, true);
  }
  const ne = {}; for (const e of C.errs) { const k = e.rn + '|' + e.msg; if (ne[k]) continue; ne[k] = 1; if (L.quiet || L.st.eerr[k]) continue; if (e.kind === 'sys') emit(L, e.rn, e.msg, true); else if (L.R[e.rn].dbg.pkt) emit(L, e.rn, e.msg, false); }
  if (!L.st.ebooted) { L.st.ebooted = 1; const n = {}; for (const e of C.errs) if (e.kind === 'sys') { const j = n[e.rn] = (n[e.rn] || 0) + 1; L.R[e.rn].log.push(stamp() + e.msg); if (j > 6) break; } }
  L.st.eerr = ne; L.st.en = cur;
}
const eig = (L, rn, o = {}) => L.R[rn]?.eig.find(e => e.af === (o.af || 4) && (o.as == null || e.as === o.as)) || null;
const insts = (L, rn, o = {}) => Object.values(L.c.E.inst).filter(X => X.r.name === rn && X.o.af === (o.af || 4) && (o.as == null || X.o.as === o.as));
const entry = (L, rn, p, o = {}) => { const q = parsePfx(p); for (const X of insts(L, rn, { ...o, af: q.af })) if (L.c.E.top[X.id][q.k]) return L.c.E.top[X.id][q.k]; return null; };

// ================================================================ journal
function emit(L, rn, line, sys) { if (L.quiet) return; const r = L.R[rn], s = stamp() + line; if (sys) { r.log.push(s); if (r.log.length > 200) r.log.shift(); } r.out.push(s); }
const dbgOn = (r, e) => !!r.dbg[(e.id === 'o2' ? 'o2' : e.id) + '|' + e.kind];
function logChanges(L) {
  const C = L.c, cur = {};
  for (const id of IDS) {
    const Q = C.I[id], pre = r => id === 'o2' ? `%OSPF-5-ADJCHG: Process ${r.ospf.pid}` : `%OSPFv3-5-ADJCHG: Process ${r.o3.pid}${r.o3.style === 'v3' ? ', ' + Q.AF : ''}`;
    for (const x of Object.values(Q.oif)) for (const n of x.nb) if (n.st === 'FULL') cur[id + '|' + x.key + '>' + n.x.rid] = { id, rn: x.rn, ifn: longIf(x.n), key: x.key, nrid: n.x.rid, pk: n.x.key, pre: pre(x.r) };
    for (const v of Q.vl) if (v.up) cur[id + '|' + v.rn + '|VL>' + v.peer] = { id, rn: v.rn, ifn: (id === 'o2' ? 'OSPF' : 'OSPFv3') + '_VL0', key: '', nrid: v.peer, pre: pre(L.R[v.rn]) };
  }
  const isDown = p => { if (!p.key) return false; const [rn, ifn] = p.key.split('|'); return !ifUp(L, L.R[rn], L.R[rn].ifs[ifn]) || !C.I[p.id].oif[p.key]; };
  const flap = c => L.st.flap.some(f => f.id === c.id && (f.rid === c.nrid || f.rn === c.rn));
  // le voisin a quitté OSPF proprement (shutdown du processus ou de l'interface) : ses Hello ne citent plus personne
  const bye = p => { if (!p.pk || isDown(p)) return false; const [rn, ifn] = p.pk.split('|'), r = L.R[rn]; return !!proc(r, p.id) && (shutP(r, p.id) || C.I[p.id].sd[rn].some(z => z.n === ifn)); };
  if (!L.quiet) {
    for (const [k, p] of Object.entries(L.st.nb)) if (!cur[k] || flap(p)) emit(L, p.rn, bye(p) ? `${p.pre}, Nbr ${n2ip(p.nrid)} on ${p.ifn} from FULL to INIT, 1-Way` : `${p.pre}, Nbr ${n2ip(p.nrid)} on ${p.ifn} from FULL to DOWN, Neighbor Down: ${isDown(p) || flap(p) ? 'Interface down or detached' : 'Dead timer expired'}`, true);
    for (const [k, c] of Object.entries(cur)) if (!L.st.nb[k] || flap(c)) emit(L, c.rn, `${c.pre}, Nbr ${n2ip(c.nrid)} on ${c.ifn} from LOADING to FULL, Loading Done`, true);
  }
  const ne = {};
  for (const e of C.errs) { const k = e.rn + '|' + e.msg; if (ne[k]) continue; ne[k] = 1; if (L.quiet || L.st.errs[k]) continue; if (e.kind === 'sys') emit(L, e.rn, e.msg, true); else if (dbgOn(L.R[e.rn], e)) emit(L, e.rn, e.msg, false); }
  // au chargement d'une mission, les anomalies déjà présentes figurent dans show logging
  if (!L.st.booted) { L.st.booted = 1; for (const e of C.errs) if (e.kind === 'sys' && !L.R[e.rn].log.some(l => l.endsWith(e.msg))) L.R[e.rn].log.push(stamp() + e.msg); }
  L.st.errs = ne; L.st.nb = cur; L.st.flap = [];
}

// ================================================================ acheminement
const famOf = s => String(s).includes(':') ? F6 : F4;
function lookup(L, rn, F, ip) { let b = null; for (const e of L.c.rib[F.v][rn] || []) if (F.net(ip, e.l) === e.p && (!b || e.l > b.l || (e.l === b.l && e.ad < b.ad))) b = e; return b; }
const owns = (L, r, F, ip) => Object.values(r.ifs).some(i => ifUp(L, r, i) && prefs(i, F).some(g => g.a === ip));
const owner = (L, F, ip) => Object.values(L.R).find(r => owns(L, r, F, ip)) || null;
function walk(L, from, F, dst) {
  const hops = [], seen = {}; let cur = from;
  for (let ttl = 0; ttl < 30; ttl++) {
    const r = L.R[cur]; if (owns(L, r, F, dst)) return { ok: true, hops };
    const e = lookup(L, cur, F, dst); if (!e || e.null0 || !e.nh.length) return { ok: false, why: 'U', hops, at: cur, none: !e };
    const h = e.nh[0], me = cur + '|' + h.ifn, seg = L.segOf[me], want = h.gw ?? dst; let nx = null;
    if (!seg) return { ok: false, why: r.ifs[h.ifn]?.forceUp ? 'X' : '.', hops, at: cur, out: h.ifn }; // sort de la maquette
    for (const k of seg.ends) { if (k === me || !reach(seg, me, k)) continue; const [on, oi] = k.split('|'), o = L.R[on], i = o.ifs[oi]; if (ifUp(L, o, i) && ((F.v === 6 && v6on(i) && llAddr(on, i) === want) || prefs(i, F).some(g => g.a === want))) nx = { rn: on, ip: prefs(i, F)[0]?.a ?? llAddr(on, i) }; }
    if (!nx) return { ok: false, why: '.', hops, at: cur };
    hops.push(nx); seen[cur] = (seen[cur] || 0) + 1; if (seen[cur] > 3) return { ok: false, why: '.', hops, loop: true }; cur = nx.rn;
  }
  return { ok: false, why: '.', hops };
}
function srcFor(L, rn, F, dst) { const e = lookup(L, rn, F, dst); if (!e || !e.nh.length) return null; const i = L.R[rn].ifs[e.nh[0].ifn], g = i && prefs(i, F)[0]; if (g) return g.a; const o = Object.values(L.R[rn].ifs).map(j => prefs(j, F)[0]).find(Boolean); return o ? o.a : null; }
// « ! » : réponse ; « . » : délai dépassé ; « U » : destination inconnue. ext : destinations hors maquette (spec.world : adresse -> routeur et interface de sortie)
function ping(L, rn, F, dst, src) {
  const a = walk(L, rn, F, dst), s = src ?? srcFor(L, rn, F, dst); if (s == null) return 'U';
  if (!a.ok) { const w = a.why === 'X' && (L.spec.world || []).find(z => { const q = famOf(z.net) === F && F.parse(z.net); return q && F.net(dst, q.l) === q.p && z.via === (a.at + ':' + a.out); }); if (!w) return a.why === 'U' ? 'U' : '.'; return walk(L, a.at, F, s).ok ? '!' : '.'; }
  const o = owner(L, F, dst); return walk(L, o.name, F, s).ok ? '!' : '.';
}

// ================================================================ API des objectifs
function ifState(x) { if (x.type === 'LOOPBACK') return 'LOOP'; if (x.type === 'POINT_TO_POINT') return 'P2P'; if (x.type === 'POINT_TO_MULTIPOINT') return 'P2MP'; if (x.key === x.dr) return 'DR'; if (x.key === x.bdr) return 'BDR'; return x.dr ? 'DROTH' : 'WAIT'; }
const RANK = { FULL: 5, EXCHANGE: 4, EXSTART: 3, '2WAY': 2, INIT: 1 };
const api = {
  R: (L, rn) => L.R[rn], proc, F: famOf,
  ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))),
  I: (L, id = 'o2') => L.c.I[id],
  rid: (L, rn, id = 'o2') => { const o = proc(L.R[rn], id); return o && o.arid != null ? n2ip(o.arid) : null; },
  nbr: (L, a, b, id = 'o2') => { let r = null; for (const x of L.c.I[id].byR[a] || []) for (const n of x.nb) if (n.x.rn === b && (!r || RANK[n.st] > RANK[r])) r = n.st; return r; },
  oif: (L, rn, ifn, id = 'o2') => L.c.I[id].oif[rn + '|' + ifn] || null,
  role: (L, rn, ifn, id = 'o2') => { const x = L.c.I[id].oif[rn + '|' + ifn]; return x ? ifState(x) : null; },
  abr: (L, rn, id = 'o2') => L.c.I[id].abr.has(rn), asbr: (L, rn, id = 'o2') => L.c.I[id].asbr.has(rn),
  areaType: (L, rn, a, id = 'o2') => { const o = proc(L.R[rn], id); return o ? areaType(o, a) : null; },
  areaCfg: (L, rn, a, id = 'o2') => proc(L.R[rn], id)?.areas[a] || null,
  vl: (L, rn, id = 'o2') => L.c.I[id].vl.some(v => v.rn === rn && v.up),
  lsa3: (L, a, pfx, id = 'o2') => { const F = famOf(pfx); return (L.c.I[id].A[a]?.r3 || []).filter(l => F.key(l.p, l.l) === pfx).map(l => l.rn); },
  lsa7: (L, a, pfx, id = 'o2') => { const F = famOf(pfx); return (L.c.I[id].A[a]?.r7 || []).filter(l => F.key(l.p, l.l) === pfx).map(l => l.rn); },
  t5: (L, pfx, id = 'o2') => { const F = famOf(pfx); return L.c.I[id].t5.filter(l => F.key(l.p, l.l) === pfx).map(l => l.rn); },
  route: (L, rn, pfx) => { const F = famOf(pfx), q = F.parse(pfx); return (L.c.rib[F.v][rn] || []).find(e => e.p === q.p && e.l === q.l && e.code !== 'L') || null; },
  routes: (L, rn, v = 4) => L.c.rib[v][rn] || [],
  code: (L, rn, pfx) => api.route(L, rn, pfx)?.code || null,
  via: (L, rn, pfx) => { const e = api.route(L, rn, pfx); return e ? e.nh.map(h => { const s = L.segOf[rn + '|' + h.ifn]; for (const k of s ? s.ends : []) { const [on, oi] = k.split('|'); if (on === rn) continue; const i = L.R[on].ifs[oi]; if (i.ip === h.gw || (typeof h.gw === 'bigint' && v6on(i) && llAddr(on, i) === h.gw)) return on; } return null; }) : []; },
  out: (L, rn, pfx) => (api.route(L, rn, pfx)?.nh || []).map(h => h.ifn),
  ping: (L, rn, dst, src) => { const F = famOf(dst); return ping(L, rn, F, F.addr(dst), src ? F.addr(src) : null) === '!'; },
  path: (L, rn, dst) => { const F = famOf(dst); return walk(L, rn, F, F.addr(dst)).hops.map(h => h.rn); },
  noStatic: (L, list) => (list || Object.keys(L.R)).every(rn => { const n = L.spec.routers[rn].statics || 0; return L.R[rn].st4.length + L.R[rn].st6.length <= n; }),
  n2ip, ip2n, longIf, ifUp,
  shut: (L, rn, id = 'o2') => shutP(L.R[rn], id), mm: (L, rn, id = 'o2') => mmOn(L.R[rn], id), thr: (L, rn, k, id = 'o2') => thrOf(L.R[rn], id, k), churn, conv,
  // et si ? rejoue l'état dans une copie, avec des interfaces coupées ou rétablies : [[routeur, interface, coupée]]
  whatIf: (L, list, f) => { const M = restore(L.spec, snapshot(L)); M.quiet = true; for (const [rn, ifn, off] of list) M.R[rn].ifs[ifn].shut = off; compute(M); return f(M); },
  uncut: L => !L.st.cuts.length, // la sonde n'a jamais vu de coupure depuis le début de la mission
  // ---- EIGRP. opt = { af, as }
  eig, top: entry,
  enbr: (L, a, b, o = {}) => insts(L, a, o).some(X => L.c.E.by[X.id].some(x => (!o.ifn || x.n === o.ifn) && x.nb.some(y => y.rn === b))),
  eif: (L, rn, ifn, o = {}) => { for (const X of insts(L, rn, o)) { const x = L.c.E.oif[X.id + '#' + ifn]; if (x) return x; } return null; },
  eauth: (L, a, b, mode, o = {}) => insts(L, a, o).some(X => L.c.E.by[X.id].some(x => x.nb.some(y => { if (y.rn !== b) return false; const p = sendAuth(x.r, x.s), q = sendAuth(y.r, y.s); return !!p && !!q && p.mode === mode && q.mode === mode; }))),
  isFS: (L, rn, p, nb, o) => { const e = entry(L, rn, p, o); return !!e && e.cands.some(c => c.nbr === nb && c.metric > e.fd && c.rd < e.fd); },
  isSucc: (L, rn, p, nb, o) => { const e = entry(L, rn, p, o); return !!e && e.succ.some(c => c.nbr === nb); },
  // routeurs qui recevraient une Query si « rn » perdait le réseau p, dans l'état actuel
  scope: (L, rn, p) => { const q = parsePfx(p), X = insts(L, rn, { af: q.af })[0]; return X ? [...spread(L, L.c.E, L.c.E, q.k, [X.id]).asked].map(id => L.c.E.inst[id].r.name).filter((v, i, a) => a.indexOf(v) === i) : []; },
  sia: L => !!L.c.E.sia, same: (L, rn) => L.st.run0[rn] === N.runHash(L, rn), // la configuration de ce routeur n'a pas changé
};

// ---------------------------------------------------------------- état des liens pour la topologie
function linkState(L, seg) {
  const has = {}, show = L.spec.show || ['o2'], [a, b] = seg.ends; let st = 'none';
  if (seg.ends.some(k => { const [rn, ifn] = k.split('|'); return !ifUp(L, L.R[rn], L.R[rn].ifs[ifn]); })) return { st: 'down', has, want: [] };
  for (const id of show) { if (id[0] === 'e') { const on = Object.values(L.c.E.oif).filter(z => z.key === a && z.o.af === +id[1]); has[id] = on.some(z => z.nb.some(y => y.key === b)); if (seg.lossy && L.c.E.sia) st = 'stuck'; continue; } const x = L.c.I[id].oif[a], n = x && x.nb.find(z => z.x.key === b); has[id] = !!n && n.st === 'FULL'; if (n && n.st !== 'FULL') st = 'stuck'; }
  if (st !== 'stuck') st = show.some(id => has[id]) ? 'full' : show.some(id => id[0] === 'e' ? Object.values(L.c.E.oif).some(z => z.key === a || z.key === b) : L.c.I[id].oif[a] || L.c.I[id].oif[b]) ? 'idle' : 'none';
  const want = show.filter(id => id[0] === 'e' ? Object.values(L.c.E.oif).some(z => (z.key === a || z.key === b) && z.o.af === +id[1] && !z.passive) : [a, b].some(k => L.c.I[id].oif[k] && !L.c.I[id].oif[k].passive)); if (st === 'full' && want.some(id => !has[id])) st = 'stuck';
  return { st, has, want };
}
function endState(L, key) {
  const [rn, ifn] = key.split('|'); if (!ifUp(L, L.R[rn], L.R[rn].ifs[ifn])) return 'down';
  const id = (L.spec.show || ['o2'])[0]; if (id[0] === 'e') { const z = Object.values(L.c.E.oif).find(z => z.key === key && z.o.af === +id[1]); return !z ? 'none' : z.passive ? 'passive' : z.nb.length ? 'full' : 'idle'; }
  const x = L.c.I[id].oif[key]; if (!x) return 'none'; if (x.passive) return 'passive'; if (!x.nb.length) return 'idle';
  if (x.nb.some(n => /EX|INIT/.test(n.st))) return 'stuck'; return x.nb.some(n => n.st === 'FULL') ? 'full' : 'two';
}

// Espace du cours : tout ce dont les autres fichiers ont besoin (gardé ici, car G.ENGINE et G.LABS disparaissent après le chargement)
const N = G.CIG = {
  ip2n, n2ip, bits, validMask, len2mask, netOf, classful, hash, now, stamp, normIf, longIf, bwOf, defNet, isDRT, p6, f6, U6, net6, pp6, k6, isLL, v6on, llAddr, ifIdx,
  F4, F6, famOf, isDef, INST, IDS, mkIf, mkProc, mkO3, getArea, parseArea, proc, common, refOf, pathsOf, isPassive, areaType, ridWanted, prefs, connectedOf, statics,
  mmOf, mmOn, thrOf, shutP, throttle, conv, churn, BITS, bigOf, eAddr, eFmt, parsePfx, pfxE, netE, mkSet, mkInst, instId, wideOf, eff, sendAuth, eMetric, eRib, dlyOf, eAddrs, spread, aclMatch, rmEval,
  createLab, session, snapshot, restore, compute, ev, emit, ifUp, autoRid, cred, chainKeys, sendId, authFail, lookup, walk, ping, ifState, linkState, endState, api,
};
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime — cours ENARSI OSPF : modèle du réseau et moteur OSPF, sans DOM.
   Un seul calcul, trois instances : OSPFv2 (o2), OSPFv3 famille IPv4 (a4) et OSPFv3 famille IPv6 (a6). Chaque instance a ses
   voisins, ses DR, sa LSDB, ses types d'area, ses virtual links et ses routes. L'arithmétique d'adresses est fournie par la
   famille (F4 en nombres, F6 en BigInt) ; la configuration ne garde que des chaînes, pour se sérialiser telle quelle.
   Base : moteur du cours encigp. L'interpréteur de commandes et les sorties show sont dans engine.js. */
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
const mkO3if = () => ({ area: null, net: null, cost: null, hello: null, dead: null, prio: null, mtuIgn: false, auth: null });
function mkIf(name) {
  return { name, ip: null, len: null, shut: false, desc: '', bw: null, mtu: 1500, mtu6: 1500,
    o: { cost: null, hello: null, dead: null, prio: 1, net: null, nbma: false, pid: null, area: null, auth: null, kc: null, akey: null, md: {}, mtuIgn: false },
    v6: [], ll: null, v6en: false, o3: { pid: null, all: mkO3if(), a4: mkO3if(), a6: mkO3if() } };
}
// Un processus (OSPFv2, ou une famille d'adresses OSPFv3). null = valeur héritée ou par défaut
function mkProc(pid) { return { pid, rid: null, arid: null, nets: [], pasDef: false, pas: new Set(), npas: new Set(), areas: {}, refbw: null, defOrig: null, redist: {}, sums: [], nbrs: [], vlinks: [], maxPaths: null, maxMetric: false, rfc1583: true, authMode: null, dlIn: null, dist: 110, t0: now() }; }
function mkO3(pid, style) { return { pid, style, all: mkProc(pid), a4: null, a6: style === 'legacy' ? mkProc(pid) : null }; }
function getArea(o, a) { return o.areas[a] || (o.areas[a] = { type: 'normal', noSum: false, nssaDef: false, noRedist: false, ranges: [], auth: null, kc: null, sec: null, defCost: 1, filtIn: null, filtOut: null }); }
function parseArea(s) { if (s == null) return null; if (/^\d+$/.test(s)) { const v = +s; return v <= 4294967295 ? String(v) : null; } const n = ip2n(s); return n == null ? null : String(n); }
const proc = (r, id) => id === 'o2' ? r.ospf : r.o3 && r.v6r ? r.o3[id] : null;
const common = (r, id) => id === 'o2' ? null : r.o3.all;
const refOf = (r, id) => proc(r, id).refbw ?? common(r, id)?.refbw ?? 100;
const pathsOf = (r, id) => proc(r, id).maxPaths ?? common(r, id)?.maxPaths ?? 4;
function isPassive(r, id, ifn) { const o = proc(r, id), c = common(r, id); if (o.npas.has(ifn) || c?.npas.has(ifn)) return false; return o.pasDef || !!c?.pasDef || o.pas.has(ifn) || !!c?.pas.has(ifn); }
const areaType = (o, a) => a === '0' ? 'normal' : o.areas[a]?.type || 'normal';
const v6on = i => i.v6.length > 0 || i.v6en || !!i.ll;
const llAddr = (rn, i) => i.ll ? p6(i.ll) : llOf(rn, i.name);
const ifIdx = (r, ifn) => { const a = Object.keys(r.ifs).filter(n => !n.startsWith('Lo')).sort(), j = a.indexOf(ifn); return j < 0 ? 14 + +ifn.slice(2) : 5 + j; };

const freshSt = () => ({ dr: { o2: {}, a4: {}, a6: {} }, nb: {}, lsa: {}, errs: {}, rt: {}, flap: [], spf: {} });
function createLab(spec) {
  const L = { spec, R: {}, segs: [], segOf: {}, st: freshSt(), quiet: true, c: null, ev: [], ui: {}, seen: {} };
  for (const [rn, rs] of Object.entries(spec.routers)) {
    const r = { name: rn, host: rn, ifs: {}, st4: [], st6: [], ospf: null, o3: null, v6r: false, log: [], out: [], dbg: {}, pl: {}, pl6: {}, kc: {} };
    for (const [ifn, v] of Object.entries(rs.ifs || {})) {
      const i = mkIf(ifn);
      if (v.ip) { const [a, l] = v.ip.split('/'); i.ip = ip2n(a); i.len = +l; }
      for (const g of v.v6 ? [].concat(v.v6) : []) i.v6.push(g); if (v.ll) i.ll = v.ll; if (v.v6en) i.v6en = true;
      if (v.shut) i.shut = true; if (v.up) i.forceUp = true; if (v.bw) i.bw = v.bw; if (v.desc) i.desc = v.desc;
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
  compute(L); L.quiet = false;
  for (const r of Object.values(L.R)) r.out.length = 0;
  return L;
}
// Segments : liens point à point ; LAN ; LAN « hub » (seul le hub parle aux feuilles) ; nomc : le multicast n'y passe pas
function wire(L, spec) {
  const k = x => x.replace(':', '|');
  (spec.links || []).forEach((l, i) => L.segs.push({ id: 'P' + i, kind: 'p2p', ends: [k(l[0]), k(l[1])] }));
  (spec.lans || []).forEach(l => L.segs.push({ id: l.id, kind: 'lan', ends: l.ends.map(k), hub: l.hub ? k(l.hub) : null, nomc: !!l.nomc }));
  for (const s of L.segs) for (const e of s.ends) L.segOf[e] = s;
}
const reach = (s, a, b) => !s.hub || a === s.hub || b === s.hub; // deux extrémités du segment peuvent-elles s'échanger une trame ?
function session(L, rn) { return { L, rn, kind: 'ios', mode: 'exec', ifn: null, pending: null }; }
// Sérialisation : seule la configuration et la mémoire du protocole (DR élus, LSA, voisins) sont gardées, le reste se recalcule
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
  const C = L.c = { errs: [], I: {}, rib: { 4: {}, 6: {} } };
  for (const id of IDS) C.I[id] = solve(L, C, id);
  for (const r of Object.values(L.R)) { C.rib[4][r.name] = ribOf(L, C, r, F4, ['o2', 'a4']); C.rib[6][r.name] = ribOf(L, C, r, F6, ['a6']); }
  for (const id of IDS) lsaMeta(L, C.I[id]);
  logChanges(L);
}

function gather(L, C, Q) { // interfaces actives dans l'instance
  const { id, F, v } = Q, err = (rn, kind, msg) => C.errs.push({ id, rn, kind, msg });
  for (const r of Object.values(L.R)) {
    Q.byR[r.name] = []; Q.disc[r.name] = []; Q.att[r.name] = [];
    const o = proc(r, id); if (!o) continue;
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
      if (area == null) continue;
      const type = g.net || defNet(i.name), lo = type === 'LOOPBACK', slow = type === 'NON_BROADCAST' || type === 'POINT_TO_MULTIPOINT', hello = g.hello ?? (slow ? 30 : 10), key = r.name + '|' + i.name;
      const ar = o.areas[area], A = g.auth ? (v === 2 ? { auth: g.auth, kc: g.kc, akey: g.akey, md: g.md } : g.auth) : ar && ar.auth ? { auth: ar.auth, kc: ar.kc, sec: ar.sec, akey: g.akey, md: g.md } : { auth: 'null' };
      const x = { id, r, rn: r.name, i, n: i.name, key, area, via, type, lo: i.name.startsWith('Lo'), nbma: type === 'NON_BROADCAST' || (type === 'POINT_TO_MULTIPOINT' && !!g.nbma), hello, dead: g.dead ?? hello * 4, prio: g.prio ?? 1, rid: o.arid,
        cost: g.cost ?? (i.name.startsWith('Lo') ? (v === 3 && lo ? 0 : 1) : Math.max(1, Math.min(65535, Math.floor(refOf(r, id) * 1000 / bwOf(i))))),
        passive: !lo && isPassive(r, id, i.name), ip: i.ip, len: i.len, addr: F.v === 4 ? i.ip : llAddr(r.name, i), ll: v === 3 ? llAddr(r.name, i) : null, gl: prefs(i, F), mtu: F.v === 6 ? i.mtu6 : i.mtu, mtuIgn: !!g.mtuIgn,
        auth: A.auth, A, cred: cred(r, A), authOpen: v === 3 && o.authMode === 'deployment', atype: areaType(o, area), seg: L.segOf[key], nb: [], dr: null, bdr: null };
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
  const Q = { ...INST[id], oif: {}, byR: {}, adj: [], att: {}, A: {}, areas: {}, sp: {}, rt: {}, vl: [], t5: [], abr: new Set(), asbr: new Set(), disc: {}, sumOut: {} };
  const { F, v, A } = Q, Rs = Object.values(L.R), P = r => proc(r, id), key = F.key, err = (rn, kind, msg) => C.errs.push({ id, rn, kind, msg });
  gather(L, C, Q); neighbors(L, C, Q);
  const AR = a => A[a] || (A[a] = { id: a, r1: {}, r2: {}, r3: [], r4: [], r7: [] });
  // ---- LSA de routeur et de réseau
  for (const r of Rs) {
    const o = P(r), xs = Q.byR[r.name]; if (!xs.length) continue; const mc = c => o.maxMetric ? 65535 : c;
    for (const a of Q.areas[r.name]) {
      const lsa = { t: 1, id: o.arid, adv: o.arid, links: [], B: false, E: false, V: false, rn: r.name }, stub = (x, l, cost) => { for (const g of x.gl) lsa.links.push({ t: 3, p: l === F.host ? g.a : g.p, l: l ?? g.l, cost, x }); };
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
    AR(x.area).r2[x.key] = { t: 2, id: x.ip, key: x.key, gl: x.gl, l: x.gl[0]?.l, adv: x.rid, att: [x.rid, ...full.map(n => n.x.rid)], x };
  }
  // ---- SPF
  const joinNh = (nh, more, max) => { for (const h of more) if (!nh.some(f => f.ifn === h.ifn && f.gw === h.gw) && nh.length < max) nh.push(h); };
  function spf(a, r) {
    const D = A[a], root = P(r).arid, maxP = pathsOf(r, id), dist = {}, nh = {}, done = new Set(), rk = 'R' + root; dist[rk] = 0; nh[rk] = [];
    const add = (w, c, h) => { if (done.has(w)) return; if (dist[w] === undefined || c < dist[w]) { dist[w] = c; nh[w] = h.slice(0, maxP); } else if (c === dist[w]) joinNh(nh[w], h, maxP); };
    for (;;) {
      let w = null; for (const k in dist) if (!done.has(k) && (w === null || dist[k] < dist[w])) w = k;
      if (w === null) break; done.add(w); const d = dist[w];
      if (w[0] === 'R') {
        const rid = +w.slice(1), l = D.r1[rid]; if (!l) continue;
        for (const k of l.links) {
          if (k.t === 1 || k.t === 4) { const pl = D.r1[k.id]; if (pl && pl.links.some(z => z.t === k.t && z.id === rid)) add('R' + k.id, d + k.cost, rid === root ? (k.t === 4 ? k.vnh : [{ ifn: k.x.n, gw: k.nx.addr }]) : nh[w]); }
          else if (k.t === 2) { const nl = D.r2[k.id]; if (nl && nl.att.includes(rid)) add('N' + k.id, d + k.cost, rid === root ? [{ ifn: k.x.n, gw: null }] : nh[w]); }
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
  for (const rn of Q.abr) {
    const r = L.R[rn], o = P(r); Q.sumOut[rn] = {};
    for (const X of Q.areas[rn]) {
      if (X === '0' || !Q.sp[rn][X]) continue; let list = summarize(r, X, Q.sp[rn][X].intra); const fo = o.areas[X]?.filtOut, fi = o.areas['0']?.filtIn;
      if (fo) list = list.filter(e => plMatch(r, F, fo, e.p, e.l)); Q.sumOut[rn][X] = list;
      for (const e of list) if (!fi || plMatch(r, F, fi, e.p, e.l)) AR('0').r3.push({ t: 3, p: e.p, l: e.l, adv: o.arid, metric: e.cost, rn });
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
      for (const [k, e] of Object.entries(items)) if (!own[k] && !(g.filtIn && !isDef(e) && !plMatch(r, F, g.filtIn, e.p, e.l))) AR(Y).r3.push({ t: 3, p: e.p, l: e.l, adv: rid, metric: e.cost, rn });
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
    if (ext.length && normal.length) { ext.forEach(e => Q.t5.push({ t: 5, p: e.p, l: e.l, metric: e.metric, mt: e.mt, adv: o.arid, fa: 0, rn: r.name })); Q.asbr.add(r.name); }
    for (const X of nssas) {
      const Pb = !normal.length, fa = Pb ? fwdAddr(r, X) : 0, g = o.areas[X];
      if (!(g.noRedist && normal.length)) for (const e of ext) { if (isDef(e) && !Pb) continue; AR(X).r7.push({ t: 7, p: e.p, l: e.l, metric: e.metric, mt: e.mt, adv: o.arid, fa, P: Pb, rn: r.name }); Q.asbr.add(r.name); }
      if (g.nssaDef && (Q.abr.has(r.name) || hasDef) && !AR(X).r7.some(e => isDef(e) && e.adv === o.arid)) AR(X).r7.push({ t: 7, p: F.v === 4 ? 0 : 0n, l: 0, metric: 1, mt: 2, adv: o.arid, fa: 0, P: false, rn: r.name });
    }
  }
  for (const [X, D] of Object.entries(A)) {
    if (X === '0' || !D.r7.length) continue; const abrs = [...Q.abr].filter(rn => Q.areas[rn].has(X) && areaType(P(L.R[rn]), X) === 'nssa' && Q.sp[rn][X]); if (!abrs.length) continue;
    const tr = abrs.map(rn => L.R[rn]).reduce((m, r) => !m || P(r).arid > P(m).arid ? r : m, null), to = P(tr); D.translator = tr.name;
    let list = D.r7.filter(e => e.P && Q.sp[tr.name][X].dist['R' + e.adv] !== undefined).map(e => ({ p: e.p, l: e.l, metric: e.metric, mt: e.mt, fa: e.fa })); list = sumExt(tr, list);
    for (const e of list) if (!Q.t5.some(z => z.p === e.p && z.l === e.l && z.adv === to.arid)) Q.t5.push({ t: 5, p: e.p, l: e.l, metric: e.metric, mt: e.mt, adv: to.arid, fa: e.fa || 0, rn: tr.name, tr: true });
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
  for (const e of rib) { const k = r.name + '|' + F.key(e.p, e.l), sig = e.code + e.cost + e.nh.map(h => h.ifn + h.gw).join(); const o = L.st.rt[k]; if (!o || o.sig !== sig) L.st.rt[k] = { sig, t: now() }; }
  return rib;
}
function lsaMeta(L, Q) { // numéro de séquence et âge, stables tant que le contenu ne change pas
  const { id, A } = Q, S = JSON.stringify, big = a => S(a, (k, v) => typeof v === 'bigint' ? String(v) : v), P = p => String(p);
  const meta = (k, obj) => { k = id + '|' + k; const h = hash(big(obj)), m = L.st.lsa[k]; if (!m) L.st.lsa[k] = { h, seq: 0x80000001, t: now(), k }; else if (m.h !== h) { m.h = h; m.seq++; m.t = now(); } return L.st.lsa[k]; };
  for (const [a, D] of Object.entries(A)) {
    for (const l of Object.values(D.r1)) l.meta = meta(`1|${a}|${l.id}`, [l.B, l.E, l.links.map(z => [z.t, z.id, z.p, z.l, z.cost])]);
    for (const l of Object.values(D.r2)) l.meta = meta(`2|${a}|${l.key}`, [l.l, l.att]);
    for (const l of D.r3) l.meta = meta(`3|${a}|${P(l.p)}/${l.l}|${l.adv}`, [l.metric]);
    for (const l of D.r4) l.meta = meta(`4|${a}|${l.id}|${l.adv}`, [l.metric]);
    for (const l of D.r7) l.meta = meta(`7|${a}|${P(l.p)}/${l.l}|${l.adv}`, [l.metric, l.mt, l.fa]);
    D.r3.sort((x, y) => byPfx(x, y) || x.adv - y.adv);
    const sig = hash(Object.values(D.r1).concat(Object.values(D.r2)).map(l => l.meta.seq).join());
    for (const rn of Object.keys(Q.areas)) if (Q.areas[rn].has(a)) { const k = id + '|' + rn + '|' + a, s = L.st.spf[k]; if (!s || s.sig !== sig) L.st.spf[k] = { sig, n: (s ? s.n : 0) + 1, t: now() }; }
  }
  for (const l of Q.t5) l.meta = meta(`5|${P(l.p)}/${l.l}|${l.adv}`, [l.metric, l.mt, l.fa]);
}

// ================================================================ journal
function emit(L, rn, line, sys) { if (L.quiet) return; const r = L.R[rn], s = stamp() + line; if (sys) { r.log.push(s); if (r.log.length > 200) r.log.shift(); } r.out.push(s); }
const dbgOn = (r, e) => !!r.dbg[(e.id === 'o2' ? 'o2' : e.id) + '|' + e.kind];
function logChanges(L) {
  const C = L.c, cur = {};
  for (const id of IDS) {
    const Q = C.I[id], pre = r => id === 'o2' ? `%OSPF-5-ADJCHG: Process ${r.ospf.pid}` : `%OSPFv3-5-ADJCHG: Process ${r.o3.pid}${r.o3.style === 'v3' ? ', ' + Q.AF : ''}`;
    for (const x of Object.values(Q.oif)) for (const n of x.nb) if (n.st === 'FULL') cur[id + '|' + x.key + '>' + n.x.rid] = { id, rn: x.rn, ifn: longIf(x.n), key: x.key, nrid: n.x.rid, pre: pre(x.r) };
    for (const v of Q.vl) if (v.up) cur[id + '|' + v.rn + '|VL>' + v.peer] = { id, rn: v.rn, ifn: (id === 'o2' ? 'OSPF' : 'OSPFv3') + '_VL0', key: '', nrid: v.peer, pre: pre(L.R[v.rn]) };
  }
  const isDown = p => { if (!p.key) return false; const [rn, ifn] = p.key.split('|'); return !ifUp(L, L.R[rn], L.R[rn].ifs[ifn]) || !C.I[p.id].oif[p.key]; };
  const flap = c => L.st.flap.some(f => f.id === c.id && (f.rid === c.nrid || f.rn === c.rn));
  if (!L.quiet) {
    for (const [k, p] of Object.entries(L.st.nb)) if (!cur[k] || flap(p)) emit(L, p.rn, `${p.pre}, Nbr ${n2ip(p.nrid)} on ${p.ifn} from FULL to DOWN, Neighbor Down: ${isDown(p) || flap(p) ? 'Interface down or detached' : 'Dead timer expired'}`, true);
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
};

// ---------------------------------------------------------------- état des liens pour la topologie
function linkState(L, seg) {
  const has = {}, show = L.spec.show || ['o2'], [a, b] = seg.ends; let st = 'none';
  if (seg.ends.some(k => { const [rn, ifn] = k.split('|'); return !ifUp(L, L.R[rn], L.R[rn].ifs[ifn]); })) return { st: 'down', has };
  for (const id of show) { const x = L.c.I[id].oif[a], n = x && x.nb.find(z => z.x.key === b); has[id] = !!n && n.st === 'FULL'; if (n && n.st !== 'FULL') st = 'stuck'; }
  if (st !== 'stuck') st = show.some(id => has[id]) ? 'full' : show.some(id => L.c.I[id].oif[a] || L.c.I[id].oif[b]) ? 'idle' : 'none';
  return { st, has };
}
function endState(L, key) {
  const [rn, ifn] = key.split('|'); if (!ifUp(L, L.R[rn], L.R[rn].ifs[ifn])) return 'down';
  const x = L.c.I[(L.spec.show || ['o2'])[0]].oif[key]; if (!x) return 'none'; if (x.passive) return 'passive'; if (!x.nb.length) return 'idle';
  if (x.nb.some(n => /EX|INIT/.test(n.st))) return 'stuck'; return x.nb.some(n => n.st === 'FULL') ? 'full' : 'two';
}

// Espace du cours : tout ce dont les autres fichiers ont besoin (gardé ici, car G.ENGINE et G.LABS disparaissent après le chargement)
const N = G.OSX = {
  ip2n, n2ip, bits, validMask, len2mask, netOf, classful, hash, now, stamp, normIf, longIf, bwOf, defNet, isDRT, p6, f6, U6, net6, pp6, k6, isLL, v6on, llAddr, ifIdx,
  F4, F6, famOf, isDef, INST, IDS, mkIf, mkProc, mkO3, getArea, parseArea, proc, common, refOf, pathsOf, isPassive, areaType, ridWanted, prefs, connectedOf, statics,
  createLab, session, snapshot, restore, compute, ev, emit, ifUp, autoRid, cred, chainKeys, sendId, authFail, lookup, walk, ping, ifState, linkState, endState, api,
};
})(typeof window !== 'undefined' ? window : globalThis);

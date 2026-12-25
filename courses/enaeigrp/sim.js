/* Uptime — cours EIGRP pour ENARSI : modèle du réseau et protocole, sans DOM.
   EIGRP complet en régime établi : modes classic et named, IPv4 et IPv6, table globale et VRF, authentification par key chain
   (MD5) et HMAC-SHA-256, métriques classiques (32 bits) et étendues (64 bits), stub, split horizon, résumés manuels et
   automatiques, calcul diffusant et stuck in active. L'interpréteur de commandes est dans engine.js.
   Une « instance » (r.eig[]) = une famille d'adresses d'un processus : { style, id, as, af, vrf… }. Les adresses calculées
   sont des BigInt (32 ou 128 bits) ; la configuration, seule sauvegardée, ne contient que des chaînes et des nombres. */
(function (G) {
'use strict';
// ================================================================ adresses
const BITS = { 4: 32, 6: 128 };
const ALL = { 4: (1n << 32n) - 1n, 6: (1n << 128n) - 1n };
function ip4(s) { // « 10.4.1.1 » → nombre, ou null
  if (typeof s !== 'string') return null; const p = s.split('.'); if (p.length !== 4) return null;
  let n = 0; for (const x of p) { if (!/^\d{1,3}$/.test(x) || +x > 255) return null; n = n * 256 + +x; } return n;
}
const f4 = n => { n = Number(n); return [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.'); };
function ip6(s) {
  if (typeof s !== 'string') return null; s = s.trim().toLowerCase(); if (!s || /[^0-9a-f:]/.test(s) || /:::/.test(s) || !s.includes(':')) return null;
  const halves = s.split('::'); if (halves.length > 2) return null;
  const grp = x => x === '' ? [] : x.split(':'), h = grp(halves[0]), t = halves.length === 2 ? grp(halves[1]) : [];
  if ([...h, ...t].some(g => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  const fill = 8 - h.length - t.length; if (halves.length === 2 ? fill < 1 : fill !== 0) return null;
  return [...h, ...Array(fill).fill('0'), ...t].reduce((a, g) => (a << 16n) | BigInt(parseInt(g, 16)), 0n);
}
function f6(n) { // forme abrégée de la RFC 5952, en majuscules comme IOS
  const g = []; for (let i = 7; i >= 0; i--) g.push(Number((n >> BigInt(i * 16)) & 0xffffn));
  let bs = -1, bl = 0;
  for (let i = 0; i < 8;) { if (g[i] === 0) { let j = i; while (j < 8 && g[j] === 0) j++; if (j - i > bl && j - i > 1) { bs = i; bl = j - i; } i = j; } else i++; }
  const hx = a => a.map(x => x.toString(16)).join(':');
  return (bs < 0 ? hx(g) : hx(g.slice(0, bs)) + '::' + hx(g.slice(bs + bl))).toUpperCase();
}
const afOf = s => String(s).includes(':') ? 6 : 4;
const addr = (af, s) => { if (af === 6) return ip6(s); const n = ip4(s); return n == null ? null : BigInt(n); };
const fmt = (af, n) => af === 6 ? f6(n) : f4(n);
const maskN = (af, l) => l <= 0 ? 0n : (ALL[af] << BigInt(BITS[af] - l)) & ALL[af];
const net = (af, n, l) => n & maskN(af, l);
const pfx = (af, n, l) => fmt(af, net(af, n, l)) + '/' + l;
function parsePfx(s) { const m = /^([^/\s]+)\/(\d{1,3})$/.exec(String(s || '').trim()); if (!m) return null; const af = afOf(m[1]), n = addr(af, m[1]), l = +m[2]; return n == null || l > BITS[af] ? null : { af, n: net(af, n, l), host: n, l, k: pfx(af, n, l) }; }
const len2mask = l => l <= 0 ? 0 : (0xFFFFFFFF << (32 - l)) >>> 0;
const bits = m => { let c = 0; m = m >>> 0; while (m) { c += m & 1; m >>>= 1; } return c; };
const validMask = m => { const inv = (~m) >>> 0; return ((inv + 1) & inv) === 0; };
const classLen = n => { const a = Number(n) >>> 24; return a < 128 ? 8 : a < 192 ? 16 : 24; };
const isLL = n => (n >> 118n) === 0x3fan;
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const now = () => Date.now();
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const z2 = (n, w = 2) => String(n).padStart(w, '0');
const stamp = (t = now()) => { const d = new Date(t); return `*${MON[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${z2(d.getHours())}:${z2(d.getMinutes())}:${z2(d.getSeconds())}.${z2(d.getMilliseconds(), 3)}: `; };

// ================================================================ interfaces
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['tengigabitethernet', 'Te', 'TenGigabitEthernet'], ['fastethernet', 'Fa', 'FastEthernet'], ['serial', 'Se', 'Serial'], ['loopback', 'Lo', 'Loopback']];
function normIf(t) {
  const m = /^([a-z-]+)\s*(\d+(?:\/\d+)*(?:\.\d+)?)$/i.exec(String(t).trim()); if (!m) return null;
  const k = m[1].toLowerCase(), hits = IFT.filter(x => x[0].startsWith(k) || x[1].toLowerCase() === k);
  return hits.length === 1 ? hits[0][1] + m[2] : null;
}
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const defBw = n => ({ Gi: 1000000, Te: 10000000, Fa: 100000, Se: 1544, Lo: 8000000 })[n.slice(0, 2)] || 1000000; // kbit/s
const defDly = n => ({ Gi: 10, Te: 10, Fa: 100, Se: 20000, Lo: 5000 })[n.slice(0, 2)] || 10;                    // microsecondes
const bwOf = i => i.bw ?? defBw(i.name);
const dlyOf = i => i.dly != null ? i.dly * 10 : defDly(i.name); // « delay » se saisit en dizaines de microsecondes
// délai vu par EIGRP, en picosecondes : en named mode, une interface à plus de 1 Gb/s vaut 10^16 / débit (en bit/s)
const psOf = (i, wide) => wide && i.dly == null && defBw(i.name) > 1000000 ? 1e13 / defBw(i.name) : dlyOf(i) * 1e6;
const isLo = n => n.startsWith('Lo');
const v6on = i => i.v6.length > 0 || i.v6en || !!i.ll;
function llAddr(rn, i) { if (i.ll) return ip6(i.ll); return (0xfe80n << 112n) | (0x0250b6n << 40n) | (0xfffen << 24n) | BigInt(hash(rn + '|' + i.name) & 0xffffff); }

// ================================================================ modèle
const mkIf = name => ({ name, vrf: '', ip: null, len: null, v6: [], ll: null, v6en: false, shut: false, desc: '', bw: null, dly: null, tag: null, e: {}, e6: [] });
const mkSet = () => ({ hello: null, hold: null, sum: [], sh: null, nhs: null, mode: null, pwd: null, chain: null, pas: null, shut: null });
function mkInst(style, id, as, af, vrf = '') { // id : numéro du processus classic, ou nom du processus named
  return { style, id: String(id), as, af, vrf, rid: null, arid: null, nets: [], pasDef: false, pas: new Set(), npas: new Set(), k: [1, 0, 1, 0, 0], variance: 1, maxPaths: 4, adInt: 90, adExt: 170, redist: {}, stub: null, shut: false, auto: false, rs: 128, afi: {}, nbrs: [], act: 3, hops: 100, share: 'balanced', t0: now() };
}
const freshSt = () => ({ en: {}, errs: {}, rt: {}, booted: 0 });
const mkR = rn => ({ name: rn, host: rn, v6r: false, vrfs: {}, ifs: {}, statics: [], ep: [], eig: [], kc: {}, log: [], out: [], dbg: { pkt: false, nbr: false, fsm: false } });
function createLab(spec) {
  const L = { spec, R: {}, segs: [], segOf: {}, st: freshSt(), quiet: true, c: null, ev: [], ui: {}, seen: {} };
  for (const [rn, rs] of Object.entries(spec.routers)) {
    const r = L.R[rn] = mkR(rn);
    for (const v of rs.vrfs || []) r.vrfs[v] = { rd: null, a4: true, a6: true };
    for (const [ifn, v] of Object.entries(rs.ifs || {})) {
      const i = r.ifs[ifn] = mkIf(ifn);
      if (v.ip) { const [a, l] = v.ip.split('/'); i.ip = a; i.len = +l; }
      if (v.v6) i.v6.push(v.v6); if (v.ll) i.ll = v.ll; if (v.vrf) i.vrf = v.vrf; if (v.tag) i.tag = v.tag;
      if (v.up) i.forceUp = true; if (v.shut) i.shut = true; if (v.bw) i.bw = v.bw; if (v.dly) i.dly = v.dly; if (v.desc) i.desc = v.desc;
    }
  }
  wire(L, spec);
  for (const [rn, rs] of Object.entries(spec.routers)) {
    if (!rs.cfg) continue; const S = session(L, rn); S.mode = 'conf';
    for (const line of rs.cfg.split('\n')) {
      const t = line.replace(/^\s+/, ''); if (!t || t === '!') continue; const o = N.exec(S, t).out;
      if (/Invalid input|Incomplete|Ambiguous|simulateur/.test(o || '')) throw new Error(`${spec.id} ${rn} : configuration initiale refusée : ${t}\n${o}`);
    }
  }
  compute(L); L.quiet = false;
  for (const r of Object.values(L.R)) r.out.length = 0;
  return L;
}
// câblage : lien point à point, LAN commun, ou service opérateur « tree » (les feuilles ne se voient pas entre elles)
function wire(L, spec) {
  const key = x => x.replace(':', '|');
  (spec.links || []).forEach((l, i) => L.segs.push({ id: 'P' + i, kind: 'p2p', ends: [key(l[0]), key(l[1])], lossy: !!(l[3] && l[3].lossy) }));
  (spec.vlinks || []).forEach((l, i) => L.segs.push({ id: 'V' + i, kind: 'p2p', virt: true, ends: [key(l[0]), key(l[1])] })); // sous-interfaces
  (spec.lans || []).forEach(l => L.segs.push({ id: l.id, kind: l.root ? 'tree' : 'lan', root: l.root ? key(l.root) : null, ends: l.ends.map(key) }));
  for (const s of L.segs) for (const k of s.ends) L.segOf[k] = s;
}
const session = (L, rn) => ({ L, rn, kind: 'ios', mode: 'exec', ctx: {}, ifn: null, pending: null });
function snapshot(L) { return JSON.stringify({ v: 1, R: L.R, st: L.st, ev: L.ev }, (k, v) => v instanceof Set ? { $set: [...v] } : k === 'out' ? [] : v); }
function restore(spec, snap) {
  const d = JSON.parse(typeof snap === 'string' ? snap : JSON.stringify(snap), (k, v) => v && typeof v === 'object' && Array.isArray(v.$set) ? new Set(v.$set) : v);
  const L = { spec, R: d.R, segs: [], segOf: {}, st: Object.assign(freshSt(), d.st), quiet: true, c: null, ev: d.ev || [], ui: {}, seen: {} };
  wire(L, spec); compute(L); L.quiet = false; return L;
}
const ev = (L, k, o) => { L.ev.push({ k, ...o }); if (L.ev.length > 200) L.ev.shift(); };

// ================================================================ état des interfaces et routes locales
const parentIf = (r, i) => i.name.includes('.') ? r.ifs[i.name.split('.')[0]] : null;
function ifUp(L, r, i) {
  if (!i || i.shut) return false; if (isLo(i.name)) return true;
  const k = r.name + '|' + i.name, f = L.spec.flap; if (f && !L.noFlap && f.r === r.name && f.ifn === i.name) return false; // LAN qui bat
  const p = parentIf(r, i); if (p && !ifUp(L, r, p)) return false;
  const s = L.segOf[k]; if (!s) return !!i.forceUp || Object.keys(r.ifs).some(n => n.startsWith(i.name + '.') && L.segOf[r.name + '|' + n]);
  if (s.kind !== 'p2p') return true;
  const o = s.ends.find(x => x !== k); if (!o) return false; const [orn, oif] = o.split('|'), oi = L.R[orn].ifs[oif], op = oi && parentIf(L.R[orn], oi);
  return s.virt ? true : !!oi && !oi.shut && !(op && op.shut);
}
// deux interfaces d'un segment peuvent-elles échanger des trames ?
function canTalk(L, s, ka, kb) {
  if (ka === kb) return false; const [ra, ia] = ka.split('|'), [rb, ib] = kb.split('|'), a = L.R[ra].ifs[ia], b = L.R[rb].ifs[ib];
  if (!a || !b || !ifUp(L, L.R[ra], a) || !ifUp(L, L.R[rb], b) || a.tag !== b.tag) return false;
  return s.kind !== 'tree' || ka === s.root || kb === s.root;
}
const addrs = (i, af) => af === 4 ? (i.ip ? [{ n: addr(4, i.ip), l: i.len }] : []) : i.v6.map(parsePfx).map(p => ({ n: p.host, l: p.l }));
function connectedOf(L, r, vrf, af) {
  const out = []; for (const i of Object.values(r.ifs)) if (i.vrf === vrf && ifUp(L, r, i)) for (const a of addrs(i, af)) out.push({ n: net(af, a.n, a.l), l: a.l, ip: a.n, ifn: i.name });
  return out;
}
function staticNh(L, r, s) {
  if (s.ifn === 'Null0') return { ifn: 'Null0', gw: null };
  const nh = s.nh ? addr(s.af, s.nh) : null;
  if (s.ifn) { const i = r.ifs[s.ifn]; return i && i.vrf === s.vrf && ifUp(L, r, i) ? { ifn: s.ifn, gw: nh } : null; }
  for (const c of connectedOf(L, r, s.vrf, s.af)) if (net(s.af, nh, c.l) === c.n && nh !== c.ip) return { ifn: c.ifn, gw: nh };
  return null;
}
function autoRid(L, r, vrf) { // plus haute loopback, sinon plus haute interface active, dans la même table
  let lo = null, any = null;
  for (const i of Object.values(r.ifs)) { if (!i.ip || i.vrf !== vrf || !ifUp(L, r, i)) continue; const n = ip4(i.ip); if (isLo(i.name)) { if (lo == null || n > lo) lo = n; } else if (any == null || n > any) any = n; }
  const v = lo ?? any; return v == null ? null : f4(v);
}

// ================================================================ EIGRP : réglages effectifs, clés, métriques
const wideOf = o => o.style === 'named';
const instId = (rn, o) => `${rn}|${o.style[0]}|${o.id}|${o.af}|${o.vrf}`;
function eff(o, i) { // réglages d'interface vus par une instance : commandes d'interface en classic, af-interface en named
  const base = { hello: 5, hold: 15, sum: [], sh: true, nhs: true, mode: null, pwd: null, chain: null, pas: false, shut: false }, put = s => { for (const k in base) if (s && s[k] != null && !(Array.isArray(s[k]) && !s[k].length)) base[k] = s[k]; };
  if (o.style === 'classic') { put(i.e[o.af + '|' + o.as]); base.pas = o.pasDef ? !o.npas.has(i.name) : o.pas.has(i.name); base.shut = false; } else { put(o.afi.default); put(o.afi[i.name]); }
  return base;
}
const live = (w, t = now()) => !w || (t >= w.from && (w.to == null || t <= w.to));
// ce qu'une interface joint à ses paquets
function sendAuth(r, s) {
  if (s.mode === 'sha') { const c = s.chain && r.kc[s.chain], ids = c ? Object.keys(c).map(Number).sort((a, b) => a - b).filter(k => live(c[k].snd)) : []; return { mode: 'sha', pwd: s.pwd, id: ids.length ? ids[0] : 0, str: ids.length ? c[ids[0]].str : null }; }
  if (s.mode !== 'md5' || !s.chain || !r.kc[s.chain]) return null;
  const c = r.kc[s.chain], ids = Object.keys(c).map(Number).sort((a, b) => a - b).filter(k => c[k].str != null && live(c[k].snd));
  return ids.length ? { mode: 'md5', id: ids[0], str: c[ids[0]].str } : { mode: 'md5', id: 0, str: null };
}
// verdict de a sur un paquet de b : null si accepté, sinon { why, key }
function judge(ra, sa, p) {
  const mine = sendAuth(ra, sa);
  if (!mine && !p) return null; if (!mine) return { why: 'authentication off or key-chain missing' }; if (!p) return { why: 'missing authentication' };
  if (mine.mode !== p.mode) return { why: 'invalid authentication' };
  if (p.mode === 'sha') return mine.pwd === p.pwd && mine.str === p.str ? null : { why: 'invalid authentication' };
  const k = ra.kc[sa.chain][p.id]; if (!k || k.str == null || !live(k.acc)) return { why: 'invalid authentication', key: `EIGRP: pkt key id = ${p.id}, key not defined or not live` };
  return k.str === p.str ? null : { why: 'invalid authentication', key: `EIGRP: pkt key id = ${p.id}, authentication mismatch` };
}
// métrique composite. classic : 256 × (10^7/débit + délai/10 µs) ; wide : 65536 × (10^7/débit + délai en µs)
function eMetric(k, v, wide) {
  const thr = wide ? Math.floor(1e7 * 65536 / v.bw) : 256 * Math.floor(1e7 / v.bw), lat = Math.floor(wide ? v.dly * 65536 / 1e6 : v.dly * 256 / 1e7);
  let m = k[0] * thr + Math.floor(k[1] * thr / 255) + k[2] * lat; if (k[4]) m = Math.floor(m * k[4] / (255 + k[3]));
  return m;
}
const ribOf = (o, m) => wideOf(o) ? Math.floor(m / o.rs) : m;

// ================================================================ compute : du câblage à la table de routage
function compute(L) {
  const flap = L.spec.flap, old = L.c; let before = null;
  if (flap) { L.noFlap = true; before = eigrp(L); L.noFlap = false; }
  const C = L.c = eigrp(L); C.act = {}; C.asked = new Set();
  if (flap) diffuse(L, before, flap);
  buildRib(L); logChanges(L); if (old && !L.quiet) fsmTrace(L, old); return C;
}
function eigrp(L) {
  const C = { oif: {}, by: {}, inst: {}, errs: [], top: {}, rt: {}, rib: {}, dup: [], act: {} };
  const list = []; // toutes les instances du réseau
  for (const r of Object.values(L.R)) for (const o of r.eig) {
    const id = instId(r.name, o), X = { id, r, o }; C.inst[id] = X; C.by[id] = []; list.push(X);
    if (o.rid) o.arid = o.rid; else if (!o.arid || !L.quiet) o.arid = o.arid || autoRid(L, r, o.vrf);
    X.on = o.as != null && !o.shut && !!o.arid && (o.af === 4 || r.v6r) && !(o.vrf && !r.vrfs[o.vrf]); if (!X.on) continue;
    for (const i of Object.values(r.ifs)) {
      if (i.vrf !== o.vrf || !ifUp(L, r, i)) continue;
      if (o.af === 4) { if (!i.ip || !o.nets.some(n => ((ip4(i.ip) & ~n.wc) >>> 0) === n.ip)) continue; } else if (!v6on(i) || (o.style === 'classic' && !i.e6.includes(o.as))) continue;
      const s = eff(o, i); if (s.shut) continue;
      const x = { X, o, r, rn: r.name, i, n: i.name, key: r.name + '|' + i.name, s, ip: o.af === 4 ? addr(4, i.ip) : llAddr(r.name, i), len: o.af === 4 ? i.len : 64, lo: isLo(i.name), passive: !!s.pas, bw: bwOf(i), dly: psOf(i, wideOf(o)), nb: [], flap: [] };
      C.oif[id + '#' + i.name] = x; C.by[id].push(x);
    }
  }
  neighbours(L, C);
  topology(L, C, list);
  return C;
}
function neighbours(L, C) {
  const err = (x, kind, msg) => C.errs.push({ rn: x.rn, kind, msg }), onKey = {};
  for (const x of Object.values(C.oif)) (onKey[x.key] ||= []).push(x);
  for (const s of L.segs) for (let p = 0; p < s.ends.length; p++) for (let q = p + 1; q < s.ends.length; q++) {
    if (!canTalk(L, s, s.ends[p], s.ends[q])) continue;
    for (const a of onKey[s.ends[p]] || []) for (const b of onKey[s.ends[q]] || []) {
      if (a.passive || b.passive || a.o.af !== b.o.af || a.o.as !== b.o.as) continue; // AS différent : ignoré, sans message
      const both = f => [f(a, b), f(b, a)], tag = `EIGRP-IPv${a.o.af} ${a.o.as}`, who = (u, v) => `Neighbor ${fmt(a.o.af, v.ip)} (${longIf(u.n)})`;
      const uni = x => x.o.nbrs.filter(n => n.ifn === x.n), ua = uni(a), ub = uni(b); // voisins statiques : le multicast est coupé sur l'interface
      if (ua.length || ub.length) { const has = (l, y) => l.some(n => addr(y.o.af, n.ip) === y.ip); if (!has(ua, b) || !has(ub, a)) continue; }
      const verdict = both((u, v) => { const pk = sendAuth(v.r, v.s), j = judge(u.r, u.s, pk); if (j) { if (j.key) err(u, 'pkt', j.key); err(u, 'pkt', `EIGRP: ${longIf(u.n)}: ignored packet from ${fmt(u.o.af, v.ip)}, opcode = 5 (${j.why})`); } else if (pk) (C.okAuth ||= []).push({ rn: u.rn, msg: `EIGRP: received packet with ${pk.mode === 'md5' ? 'MD5' : 'HMAC-SHA-256'} authentication${pk.id ? ', key id = ' + pk.id : ''}` }); return j; });
      if (verdict.some(Boolean)) continue;
      if (a.o.af === 4) { const bad = both((u, v) => { const b4 = net(4, u.ip, u.len) !== net(4, v.ip, u.len); if (b4) err(u, 'sys', `%DUAL-6-NBRINFO: ${tag}: ${who(u, v)} is blocked: not on common subnet (${fmt(4, u.ip)}/${u.len})`); return b4; }); if (bad.some(Boolean)) continue; }
      if (a.o.k.join() !== b.o.k.join()) { both((u, v) => err(u, 'sys', `%DUAL-5-NBRCHANGE: ${tag}: ${who(u, v)} is down: K-value mismatch`)); continue; }
      // hold time annoncé plus court que l'intervalle Hello de son émetteur : le voisin l'oublie entre deux Hello
      const late = both((u, v) => { const f = v.s.hold <= v.s.hello; if (f) err(u, 'sys', `%DUAL-5-NBRCHANGE: ${tag}: ${who(u, v)} is down: holding time expired`); return f; });
      if (late.some(Boolean)) { a.flap.push(b); b.flap.push(a); continue; }
      a.nb.push(b); b.nb.push(a);
    }
  }
}
// table annoncée par l'interface y (celle du voisin qui parle) : stub, résumés, résumé automatique, split horizon
function adverts(T, y) {
  const o = y.o, out = {}, af = o.af, mine = T[y.X.id], sums = y.s.sum.map(s => ({ n: addr(af, s.p), l: s.l, list: [] })), autos = {};
  const majors = o.auto && af === 4 ? new Set(y.X.majors) : null, here = majors ? pfx(4, y.ip, classLen(y.ip)) : null;
  for (const [k, e] of Object.entries(mine)) {
    if (e.sum) continue;
    if (o.stub && !(e.conn ? o.stub.connected : e.red ? o.stub.redistributed || (e.red === 'Static' ? o.stub.static : o.stub.connected) : false)) continue;
    const c = sums.find(s => e.l > s.l && net(af, e.n, s.l) === s.n); if (c) { c.list.push(e); continue; }
    if (majors && !(e.vec.ext && !e.conn)) { const cl = classLen(e.n), M = pfx(4, e.n, cl); if (e.l > cl && M !== here && majors.has(M)) { (autos[M] ||= []).push(e); continue; } }
    if (y.s.sh && (e.conn ? e.ifn === y.n : e.succ.some(h => h.ifn === y.n))) continue;
    out[k] = { n: e.n, l: e.l, vec: e.vec, gw: !y.s.nhs && e.succ.length && e.succ[0].ifn === y.n ? e.succ[0].gw : null };
  }
  const summary = (n, l, list) => { const b = list.reduce((a, e) => e.fd < a.fd ? e : a); out[pfx(af, n, l)] = { n, l, vec: { ...b.vec, orig: o.arid, on: y.rn, ext: null }, gw: null }; };
  if (!o.stub || o.stub.summary) { for (const s of sums) if (s.list.length) summary(s.n, s.l, s.list); for (const [M, l] of Object.entries(autos)) { const p = parsePfx(M); summary(p.n, p.l, l); } }
  return out;
}
function topology(L, C, list) {
  const own = {};
  for (const X of list) {
    const { r, o, id } = X, t = own[id] = {}, w = wideOf(o); if (!X.on) continue;
    X.majors = o.af === 4 ? [...new Set(C.by[id].map(x => pfx(4, x.ip, classLen(x.ip))))] : [];
    for (const x of C.by[id]) for (const a of addrs(x.i, o.af)) { const v = { bw: x.bw, dly: x.dly, hops: 0, orig: o.arid, on: r.name, ext: null }; t[pfx(o.af, a.n, a.l)] ||= { n: net(o.af, a.n, a.l), l: a.l, conn: longIf(x.n), ifn: x.n, vec: v, fd: eMetric(o.k, v, w), succ: [], cands: [] }; }
    const inj = (n, l, ifn, how) => { const k = pfx(o.af, n, l), i = r.ifs[ifn]; if (t[k]) return; const v = { bw: i ? bwOf(i) : 10000000, dly: i ? psOf(i, w) : 0, hops: 0, orig: o.arid, on: r.name, ext: how }; t[k] = { n, l, red: how, ifn, vec: v, fd: eMetric(o.k, v, w), succ: [], cands: [] }; };
    if (o.redist.connected) for (const c of connectedOf(L, r, o.vrf, o.af)) inj(c.n, c.l, c.ifn, 'Connected');
    if (o.redist.static) for (const s of r.statics) if (s.af === o.af && s.vrf === o.vrf) { const h = staticNh(L, r, s); if (h) inj(addr(s.af, s.p), s.l, h.ifn, 'Static'); }
  }
  let T = own;
  for (let it = 0; it < 60; it++) {
    const next = {}; C.dup = [];
    for (const X of list) {
      const { r, o, id } = X, t = next[id] = {}, w = wideOf(o);
      for (const [k, e] of Object.entries(own[id])) t[k] = { ...e, succ: [], cands: [] };
      for (const x of C.by[id]) for (const y of x.nb) for (const [k, e] of Object.entries(adverts(T, y))) {
        if (e.vec.hops + 1 > o.hops) continue;
        if (e.vec.orig === o.arid) { if (e.vec.on !== r.name) C.dup.push({ rn: r.name, k, orig: e.vec.orig, ext: !!e.vec.ext, from: fmt(o.af, y.ip) }); continue; }
        const v = { bw: Math.min(e.vec.bw, x.bw), dly: e.vec.dly + x.dly, hops: e.vec.hops + 1, orig: e.vec.orig, on: e.vec.on, ext: e.vec.ext };
        const c = { ifn: x.n, gw: e.gw != null && e.gw !== x.ip ? e.gw : y.ip, from: y.ip, nbr: y.rn, rd: eMetric(o.k, e.vec, w), metric: eMetric(o.k, v, w), vec: v };
        (t[k] ||= { n: e.n, l: e.l, fd: Infinity, succ: [], cands: [] }).cands.push(c);
      }
      for (const e of Object.values(t)) {
        e.cands.sort((a, b) => a.metric - b.metric || (a.from < b.from ? -1 : 1)); if (e.conn || e.red) continue;
        const int = e.cands.filter(c => !c.vec.ext), pool = int.length ? int : e.cands, b = pool[0]; e.fd = b.metric; e.vec = b.vec; e.succ = pool.filter(c => c.metric === b.metric);
      }
    }
    const sig = q => JSON.stringify(Object.entries(q).map(([n, t]) => [n, Object.entries(t).sort((a, b) => a[0] < b[0] ? -1 : 1).map(([k, e]) => [k, e.fd, e.cands.map(c => [String(c.gw), c.rd, c.metric])])]));
    const same = sig(next) === sig(T); T = next; if (same) break;
  }
  C.top = T;
  for (const X of list) {
    const { r, o, id } = X, t = T[id], rt = C.rt[id] = [], w = wideOf(o);
    for (const [k, e] of Object.entries(t)) {
      if (e.conn || e.red) continue; const ext = !!e.vec.ext;
      const use = e.cands.filter(c => !!c.vec.ext === ext && (c.metric === e.fd || (c.rd < e.fd && c.metric <= o.variance * e.fd))).slice(0, o.maxPaths), mx = Math.max(...use.map(c => c.metric));
      rt.push({ k, af: o.af, n: e.n, l: e.l, code: ext ? 'D EX' : 'D', as: o.as, ad: ext ? o.adExt : o.adInt, metric: ribOf(o, e.fd), vec: e.vec, inst: id, nh: use.map(c => ({ ifn: c.ifn, gw: c.gw, metric: ribOf(o, c.metric), vec: c.vec, share: o.share === 'min' && c.metric !== e.fd ? 0 : Math.floor(mx / c.metric) })) });
    }
    if (!X.on) continue; // résumés : une route Null0 locale, distance 5, dès qu'un composant existe
    const disc = (n, l, auto) => { const comp = Object.values(t).filter(e => !e.sum && e.l > l && net(o.af, e.n, l) === n && (!auto || !e.vec.ext)); if (!comp.length) return; const b = comp.reduce((a, e) => e.fd < a.fd ? e : a), k = pfx(o.af, n, l), j = rt.findIndex(z => z.k === k); if (j >= 0) { if (rt[j].null0) return; rt.splice(j, 1); } rt.push({ k, af: o.af, n, l, code: 'D', as: o.as, ad: 5, metric: ribOf(o, b.fd), null0: true, inst: id, nh: [], vec: b.vec }); t[k] = { ...(t[k] || { n, l, succ: [], cands: [] }), n, l, fd: b.fd, vec: b.vec, sum: true, succ: [] }; };
    for (const x of C.by[id]) for (const s of x.s.sum) disc(addr(o.af, s.p), s.l);
    if (o.auto && X.majors.length > 1) for (const M of X.majors) { const p = parsePfx(M); disc(p.n, p.l, true); }
  }
}
// ---------------------------------------------------------------- debug eigrp fsm : le raisonnement de DUAL à chaque changement
function fsmTrace(L, old) {
  const C = L.c;
  for (const X of Object.values(C.inst)) {
    if (!X.r.dbg.fsm) continue; const af = X.o.af, INF = wideOf(X.o) ? '72057594037927935' : '4294967295', A = old.top[X.id] || {}, B = C.top[X.id] || {}, say = t => X.r.out.push(stamp() + 'DUAL: ' + t);
    const peers = (C.by[X.id] || []).flatMap(x => x.nb), stubs = peers.filter(y => y.o.stub).length;
    for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
      const a = A[k], b = B[k]; if ((a || b).conn || (a || b).red || (a && a.sum) || (b && b.sum)) continue;
      const key = e => e ? e.succ.map(c => c.nbr + c.metric).join() : ''; if (key(a) === key(b)) continue;
      if (!a) { for (const c of b.succ) { say(`rcvupdate: ${k} via ${fmt(af, c.from)} metric ${c.metric}/${c.rd}`); say(`RT installed ${k} via ${fmt(af, c.gw)}`); } continue; }
      // une meilleure offre arrive : simple mise à jour, sans calcul diffusant
      if (b && b.succ.length && b.fd <= a.fd) { for (const c of b.succ) say(`rcvupdate: ${k} via ${fmt(af, c.from)} metric ${c.metric}/${c.rd}`); say(`RT installed ${k} via ${fmt(af, b.succ[0].gw)}`); continue; }
      const now_ = c => b && b.cands.find(z => z.from === c.from), found = b && a.cands.some(c => { const z = now_(c); return z && z.rd < a.fd && z.metric === b.fd; });
      say(`Find FS for dest ${k}. FD is ${a.fd}, RD is ${a.fd}`); for (const c of a.cands) { const z = now_(c); say(`        ${fmt(af, c.from)} metric ${z ? z.metric : INF}/${z ? z.rd : INF}`); }
      if (found) { say(`        found Dmin is ${b.fd}`); say(`RT installed ${k} via ${fmt(af, b.succ[0].gw)}`); continue; }
      say(`        not found Dmin is ${INF}`); say(`Peer total/stub ${peers.length}/${stubs}`); if (peers.length > stubs) { say(`Dest ${k} entering active state.`); say(`Set reply-status table. Count is ${peers.length - stubs}.`); }
      if (b && b.succ.length) { say(`Going passive on ${k}. New FD is ${b.fd}`); say(`RT installed ${k} via ${fmt(af, b.succ[0].gw)}`); } else for (const c of a.succ) say(`Removing dest ${k}, nexthop ${fmt(af, c.gw)}`);
    }
  }
}
// ---------------------------------------------------------------- calcul diffusant : qui est interrogé quand un réseau disparaît
function diffuse(L, B, f) {
  const C = L.c, i = L.R[f.r].ifs[f.ifn]; if (!i || i.shut || !i.ip) return; const P = pfx(4, addr(4, i.ip), i.len);
  const start = Object.values(B.inst).find(X => X.r.name === f.r && X.o.af === 4 && X.o.vrf === i.vrf && B.top[X.id][P]); if (!start) return;
  const seen = new Set([start.id]), kids = {}, order = [start.id];
  for (const id of order) { // une Query part vers chaque voisin, sauf les stubs ; un voisin qui ignore le préfixe répond aussitôt
    kids[id] = [];
    for (const x of B.by[id]) for (const y of x.nb) {
      if (y.o.stub) continue; C.asked.add(y.rn); if (seen.has(y.X.id)) continue; const seg = L.segOf[x.key], lossy = !!(seg && seg.lossy), knows = !!B.top[y.X.id][P];
      seen.add(y.X.id); kids[id].push({ id: y.X.id, x, y, lossy }); if (knows) order.push(y.X.id);
    }
  }
  const stuck = id => { const w = (kids[id] || []).filter(k => { const s = stuck(k.id); return s || k.lossy; }); if (w.length) (C.act[id] ||= {})[P] = { p: P, origin: id === start.id, wait: w.map(k => ({ ip: k.y.ip, ifn: k.x.n, rn: k.y.rn, lossy: k.lossy })) }; return w.length > 0; };
  C.sia = stuck(start.id); C.lost = P;
  if (C.sia) for (const [id, m] of Object.entries(C.act)) for (const w of m[P].wait) if (w.lossy) {
    const X = C.inst[id], t = `EIGRP-IPv4 ${X.o.as}`; C.errs.push({ rn: X.r.name, kind: 'sys', msg: `%DUAL-3-SIA: Route ${P} stuck-in-active state in ${t}.  Cleaning up` }, { rn: X.r.name, kind: 'sys', msg: `%DUAL-5-NBRCHANGE: ${t}: Neighbor ${f4(w.ip)} (${longIf(w.ifn)}) is down: stuck in active` });
  }
}
// ---------------------------------------------------------------- table de routage par VRF et par famille
const tabKey = (rn, vrf, af) => `${rn}|${vrf}|${af}`;
function buildRib(L) {
  const C = L.c, rt = {};
  for (const r of Object.values(L.R)) for (const vrf of ['', ...Object.keys(r.vrfs)]) for (const af of [4, 6]) {
    const M = {}, put = e => { const o = M[e.k]; if (!o || e.ad < o.ad) M[e.k] = e; };
    for (const c of connectedOf(L, r, vrf, af)) {
      put({ k: pfx(af, c.n, c.l), af, n: c.n, l: c.l, code: 'C', ad: 0, metric: 0, nh: [{ ifn: c.ifn, gw: null }] });
      if (c.l < BITS[af]) put({ k: pfx(af, c.ip, BITS[af]), af, n: c.ip, l: BITS[af], code: 'L', ad: 0, metric: 0, nh: [{ ifn: c.ifn, gw: null }] });
    }
    for (const s of r.statics) if (s.vrf === vrf && s.af === af) { const h = staticNh(L, r, s); if (h) put({ k: pfx(af, addr(af, s.p), s.l), af, n: addr(af, s.p), l: s.l, code: 'S', ad: s.ad, metric: 0, nh: [h], null0: h.ifn === 'Null0' }); }
    for (const o of r.eig) if (o.vrf === vrf && o.af === af) for (const e of C.rt[instId(r.name, o)] || []) put(e);
    const list = C.rib[tabKey(r.name, vrf, af)] = Object.values(M).sort((a, b) => a.n < b.n ? -1 : a.n > b.n ? 1 : a.l - b.l);
    for (const e of list) if (e.code[0] === 'D') { const q = tabKey(r.name, vrf, af) + '|' + e.k, sg = e.nh.map(h => String(h.gw) + h.ifn).join(); rt[q] = L.st.rt[q] && L.st.rt[q].sg === sg ? L.st.rt[q] : { sg, t: L.st.booted ? now() : now() - 252000 }; }
  }
  L.st.rt = rt;
}

// ================================================================ journal
function emit(L, rn, line, sys, t) {
  const r = L.R[rn]; if (L.quiet) return; const s = stamp(t) + line; if (sys) { r.log.push(s); if (r.log.length > 200) r.log.shift(); } r.out.push(s);
}
function logChanges(L) {
  const C = L.c, cur = {};
  for (const x of Object.values(C.oif)) for (const y of x.nb) { const k = x.X.id + '#' + x.n + '>' + fmt(x.o.af, y.ip); cur[k] = { rn: x.rn, ifn: x.n, ox: x.X.id + '#' + x.n, oy: y.X.id + '#' + y.n, msg: `EIGRP-IPv${x.o.af} ${x.o.as}: Neighbor ${fmt(x.o.af, y.ip)} (${longIf(x.n)})`, t: L.st.en[k] ? L.st.en[k].t : L.st.booted ? now() : now() - 7340000 }; }
  if (!L.quiet) {
    for (const [k, p] of Object.entries(L.st.en)) if (!cur[k]) {
      const r = L.R[p.rn], i = r.ifs[p.ifn]; if (!C.oif[p.ox] && i && ifUp(L, r, i)) continue; // l'instance locale a retiré l'interface : pas de message côté local
      const y = C.oif[p.oy]; emit(L, p.rn, `%DUAL-5-NBRCHANGE: ${p.msg} is down: ${!i || !ifUp(L, r, i) ? 'interface down' : y && !y.passive ? 'Auth failure' : 'Interface PEER-TERMINATION received'}`, true);
    }
    for (const [k, c] of Object.entries(cur)) if (!L.st.en[k]) emit(L, c.rn, `%DUAL-5-NBRCHANGE: ${c.msg} is up: new adjacency`, true);
  }
  const ne = {};
  for (const e of C.errs) { const k = e.rn + '|' + e.msg; if (ne[k]) continue; ne[k] = 1; if (L.quiet || L.st.errs[k]) continue; if (e.kind === 'sys') emit(L, e.rn, e.msg, true); else if (L.R[e.rn].dbg.pkt) emit(L, e.rn, e.msg, false); }
  if (!L.st.booted) { // au chargement, les anomalies en cours sont déjà dans show logging, à heures plausibles
    L.st.booted = 1; const n = {}; for (const [rn, ls] of Object.entries(L.spec.logs || {})) ls.forEach((m, j) => L.R[rn].log.push(stamp(now() - 640000 + j * 61000) + m));
    for (const e of C.errs) if (e.kind === 'sys') { const r = L.R[e.rn], j = n[e.rn] = (n[e.rn] || 0) + 1; r.log.push(stamp(now() - 95000 + j * 2100) + e.msg); if (/stuck in active|holding time expired/.test(e.msg)) r.log.push(stamp(now() - 95000 + j * 2100 + 1400) + e.msg.replace(/is down: .*/, 'is up: new adjacency')); }
  }
  L.st.errs = ne; L.st.en = cur;
}

// ================================================================ acheminement
const ribOfR = (L, rn, vrf, af) => L.c.rib[tabKey(rn, vrf, af)] || [];
function lookup(L, rn, vrf, af, ip) { let b = null; for (const e of ribOfR(L, rn, vrf, af)) if (net(af, ip, e.l) === e.n && (!b || e.l > b.l)) b = e; return b; }
const hasAddr = (L, r, vrf, af, ip) => Object.values(r.ifs).some(i => i.vrf === vrf && ifUp(L, r, i) && addrs(i, af).some(a => a.n === ip));
// un saut : le routeur voisin et sa VRF d'arrivée, ou null si l'adresse visée ne répond pas sur ce segment
function hop(L, rn, h, af, dst) {
  const k = rn + '|' + h.ifn, s = L.segOf[k], want = h.gw ?? dst; if (!s) return null;
  for (const e of s.ends) { if (!canTalk(L, s, k, e)) continue; const [on, oi] = e.split('|'), i = L.R[on].ifs[oi]; if (addrs(i, af).some(a => a.n === want) || (af === 6 && v6on(i) && llAddr(on, i) === want)) return { rn: on, vrf: i.vrf, ip: addrs(i, af).length ? addrs(i, af)[0].n : want, lossy: s.lossy }; }
  return null;
}
function walk(L, rn, vrf, af, dst, src) { // chemin d'un flux : entre plusieurs prochains sauts, CEF choisit selon source et destination
  const hops = []; let cur = { rn, vrf }, lossy = false; const seen = {};
  for (let ttl = 0; ttl < 30; ttl++) {
    const r = L.R[cur.rn]; if (hasAddr(L, r, cur.vrf, af, dst)) return { ok: true, hops, end: cur, lossy };
    const e = lookup(L, cur.rn, cur.vrf, af, dst); if (!e || e.null0 || !e.nh.length) return { ok: false, why: 'U', at: cur.rn, hops, none: !e };
    const pool = e.nh.filter(h => h.share !== 0), nx = hop(L, cur.rn, pool[hash(String(dst) + '|' + String(src ?? 0)) % pool.length], af, dst); if (!nx) return { ok: false, why: '.', at: cur.rn, hops };
    hops.push(nx); lossy = lossy || !!nx.lossy; const q = nx.rn + '|' + nx.vrf; seen[q] = (seen[q] || 0) + 1; if (seen[q] > 8) return { ok: false, why: '.', hops, loop: true }; cur = nx;
  }
  return { ok: false, why: '.', hops, loop: true };
}
function reachAll(L, rn, vrf, af, dst, depth = 0) { // tous les chemins de la table aboutissent-ils ?
  const r = L.R[rn]; if (hasAddr(L, r, vrf, af, dst)) return true; if (depth > 12) return false;
  const e = lookup(L, rn, vrf, af, dst); if (!e || e.null0 || !e.nh.length) return false;
  return e.nh.every(h => { const n = hop(L, rn, h, af, dst); return !!n && reachAll(L, n.rn, n.vrf, af, dst, depth + 1); });
}
function srcFor(L, rn, vrf, af, dst) { const e = lookup(L, rn, vrf, af, dst); if (!e || !e.nh.length) return null; const r = L.R[rn], i = r.ifs[e.nh[0].ifn]; if (!i) return null; const a = addrs(i, af); if (a.length) return a[0].n; for (const j of Object.values(r.ifs)) if (j.vrf === vrf && ifUp(L, r, j) && addrs(j, af).length) return addrs(j, af)[0].n; return null; }
function ping(L, rn, vrf, af, dst, src) {
  const s = src ?? srcFor(L, rn, vrf, af, dst), a = walk(L, rn, vrf, af, dst, s); if (!a.ok) return { r: a.why, none: a.none && a.at === rn }; if (s == null) return { r: '.' };
  const b = walk(L, a.end.rn, a.end.vrf, af, s, dst); return b.ok && b.end.rn === rn ? { r: '!', lossy: a.lossy || b.lossy } : { r: '.' };
}

// ================================================================ API des objectifs. opt = { vrf, af, as }
const find = (L, rn, o = {}) => { const r = L.R[rn]; return r ? r.eig.find(e => e.af === (o.af || 4) && e.vrf === (o.vrf || '') && (o.as == null || e.as === o.as) && (!o.style || e.style === o.style)) || null : null; };
const insts = (L, rn, o = {}) => Object.values(L.c.inst).filter(X => X.r.name === rn && X.o.af === (o.af || 4) && X.o.vrf === (o.vrf || '') && (o.as == null || X.o.as === o.as));
const entry = (L, rn, p, o = {}) => { const q = parsePfx(p); for (const X of insts(L, rn, { ...o, af: q.af })) if (L.c.top[X.id][q.k]) return L.c.top[X.id][q.k]; return null; };
const route = (L, rn, p, o = {}) => { const q = parsePfx(p); return ribOfR(L, rn, o.vrf || '', q.af).find(e => e.k === q.k) || null; };
const api = {
  R: (L, rn) => L.R[rn], ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))), eig: find, top: entry, route,
  routes: (L, rn, o = {}) => ribOfR(L, rn, o.vrf || '', o.af || 4),
  nbr: (L, a, b, o = {}) => insts(L, a, o).some(X => L.c.by[X.id].some(x => (!o.ifn || x.n === o.ifn) && x.nb.some(y => y.rn === b))),
  eif: (L, rn, ifn, o = {}) => { for (const X of insts(L, rn, o)) { const x = L.c.oif[X.id + '#' + ifn]; if (x) return x; } return null; },
  // voisin établi ET paquets authentifiés dans les deux sens, par le mode demandé
  auth: (L, a, b, mode, o = {}) => insts(L, a, o).some(X => L.c.by[X.id].some(x => x.nb.some(y => { if (y.rn !== b) return false; const p = sendAuth(x.r, x.s), q = sendAuth(y.r, y.s); return !!p && !!q && p.mode === mode && q.mode === mode; }))),
  via: (L, rn, p, o = {}) => { const e = route(L, rn, p, o); if (!e) return []; return e.nh.map(h => { const n = hop(L, rn, h, e.af, e.n); return n ? n.rn : null; }); },
  isFS: (L, rn, p, nb, o) => { const e = entry(L, rn, p, o); return !!e && e.cands.some(c => c.nbr === nb && c.metric > e.fd && c.rd < e.fd); },
  isSucc: (L, rn, p, nb, o) => { const e = entry(L, rn, p, o); return !!e && e.succ.some(c => c.nbr === nb); },
  ping: (L, rn, dst, o = {}) => { const af = afOf(dst); return ping(L, rn, o.vrf || '', af, addr(af, dst), o.src ? addr(af, o.src) : null).r === '!'; },
  reach: (L, rn, dst, o = {}) => { const af = afOf(dst); return reachAll(L, rn, o.vrf || '', af, addr(af, dst)); },
  active: (L, rn) => insts(L, rn).some(X => L.c.act[X.id] && Object.keys(L.c.act[X.id]).length > 0), sia: L => !!L.c.sia, asked: L => [...L.c.asked],
  noStatic: (L, list) => (list || Object.keys(L.R)).every(rn => !L.R[rn].statics.length),
  pfx: s => parsePfx(s).k, longIf, ifUp,
};
function linkState(L, seg) { // état d'un lien pour la topologie, toutes instances confondues
  if (seg.ends.some(k => { const [rn, ifn] = k.split('|'), i = L.R[rn].ifs[ifn]; return !ifUp(L, L.R[rn], i); })) return { st: 'down', on: [], want: [] };
  const [a, b] = seg.ends, xs = Object.values(L.c.oif), on = new Set(), want = new Set(); let bad = false;
  for (const x of xs) if (x.key === a || x.key === b) { const t = x.o.vrf || 'IPv' + x.o.af; want.add(t); if (x.nb.some(y => y.key === a || y.key === b)) on.add(t); if (x.flap.length) bad = true; }
  return { st: bad || (seg.lossy && L.c.sia) ? 'stuck' : on.size ? 'full' : want.size ? 'idle' : 'none', on: [...on], want: [...want] };
}

// Espace du cours : tout ce dont engine.js, labs.js et games.js ont besoin
const N = G.NEI = {
  BITS, ip4, f4, ip6, f6, afOf, addr, fmt, net, pfx, parsePfx, len2mask, bits, validMask, classLen, isLL, hash, now, stamp, MON, normIf, longIf, defBw, defDly, bwOf, dlyOf, psOf, isLo, v6on, llAddr, addrs,
  mkIf, mkSet, mkInst, createLab, session, snapshot, restore, compute, ev, emit, ifUp, autoRid, wideOf, instId, eff, live, sendAuth, judge, eMetric, ribOf, tabKey, ribOfR, lookup, walk, ping, linkState, api,
};
})(typeof window !== 'undefined' ? window : globalThis);

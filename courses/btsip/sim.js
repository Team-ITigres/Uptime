/* Uptime — cours btsip : modèle du réseau d'Aurora (aucun DOM).
   1. arithmétique des adresses (IPv4 et IPv6, BigInt)   2. état L.D (JSON pur, donc sérialisable tel quel)
   3. adresses effectives, ARP, conflits, tables de routage, acheminement aller ET retour
   4. routeur : ligne de commande IOS XE (reprise allégée du moteur du cours ospf, sans protocole de routage)
   5. poste Windows 11 : invite de commandes (ipconfig, ping, tracert, arp, route, netsh, nslookup…)
   Les messages des outils sont fidèles ; l'aide pédagogique est ajoutée à part, sur des lignes « [Aide] ». */
(function (G) {
'use strict';
const B = G.BIP = {};

// ================================================================ 1. arithmétique des adresses
const ALL6 = (1n << 128n) - 1n;
function p4(s) {
  if (typeof s !== 'string') return null; const p = s.trim().split('.'); if (p.length !== 4) return null;
  let n = 0n; for (const x of p) { if (!/^\d{1,3}$/.test(x) || +x > 255) return null; n = n * 256n + BigInt(+x); } return n;
}
const f4 = n => [24n, 16n, 8n, 0n].map(k => Number((n >> k) & 255n)).join('.');
function p6(s) {
  if (typeof s !== 'string') return null;
  s = s.trim().toLowerCase().replace(/%[\w.-]+$/, '');
  if (!s || /[^0-9a-f:]/.test(s) || /:::/.test(s) || !s.includes(':')) return null;
  const halves = s.split('::'); if (halves.length > 2) return null;
  const grp = x => x === '' ? [] : x.split(':');
  const h = grp(halves[0]), t = halves.length === 2 ? grp(halves[1]) : [];
  if ([...h, ...t].some(g => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  let all = h;
  if (halves.length === 2) { const fill = 8 - h.length - t.length; if (fill < 1) return null; all = h.concat(Array(fill).fill('0'), t); }
  if (all.length !== 8) return null;
  return all.reduce((a, g) => (a << 16n) | BigInt(parseInt(g, 16)), 0n);
}
const groups6 = n => { const g = []; for (let i = 7; i >= 0; i--) g.push(Number((n >> BigInt(i * 16)) & 0xffffn)); return g; };
// RFC 5952 : minuscules, zéros de tête supprimés, plus longue suite (≥ 2 groupes) de zéros compressée
function f6(n) {
  const g = groups6(n); let bs = -1, bl = 0;
  for (let i = 0; i < 8;) { if (g[i] === 0) { let j = i; while (j < 8 && g[j] === 0) j++; if (j - i > bl && j - i > 1) { bs = i; bl = j - i; } i = j; } else i++; }
  const hx = a => a.map(x => x.toString(16)).join(':');
  return bs < 0 ? hx(g) : hx(g.slice(0, bs)) + '::' + hx(g.slice(bs + bl));
}
const full6 = n => groups6(n).map(x => x.toString(16).padStart(4, '0')).join(':');
const W = f => f === 6 ? 128 : 32;
const mask = (f, l) => l <= 0 ? 0n : ((1n << BigInt(l)) - 1n) << BigInt(W(f) - l);
const net = (f, n, l) => n & mask(f, l);
const inNet = (f, n, p, l) => net(f, n, l) === net(f, p, l);
const pa = s => { const a = p4(s); if (a != null) return { f: 4, n: a }; const b = p6(s); return b != null ? { f: 6, n: b } : null; };
const fa = (f, n) => f === 6 ? f6(n) : f4(n);
const m4 = l => f4(mask(4, l));
function mlen(s) { const n = p4(s); if (n == null) return null; const inv = (~n) & 0xffffffffn; if ((inv & (inv + 1n)) !== 0n) return null; let l = 0; for (let x = n; x & 0xffffffffn; x = (x << 1n) & 0xffffffffn) l++; return l; }
const isLL6 = n => (n >> 118n) === 0x3fan;
const isMC = (f, n) => f === 6 ? (n >> 120n) === 0xffn : (n >> 28n) === 0xen;
// Fiche complète d'un réseau IPv4 : la calculette, les jeux et les contrôles s'en servent
function info(ip, l) {
  const n = typeof ip === 'bigint' ? ip : p4(ip); if (n == null || !(l >= 0 && l <= 32)) return null;
  const N = net(4, n, l), size = 1n << BigInt(32 - l), D = N + size - 1n;
  const hosts = l <= 30 ? Number(size - 2n) : l === 31 ? 2 : 1;
  return { ip: f4(n), l, mask: m4(l), net: f4(N), bcast: f4(D), first: f4(l <= 30 ? N + 1n : N), last: f4(l <= 30 ? D - 1n : D), size: Number(size), hosts,
    role: l > 30 ? 'machine' : n === N ? 'reseau' : n === D ? 'diffusion' : 'machine', kind: kind4(n) };
}
function kind4(n) {
  const T = [['127.0.0.0', 8, 'boucle locale'], ['10.0.0.0', 8, 'privée'], ['172.16.0.0', 12, 'privée'], ['192.168.0.0', 16, 'privée'], ['169.254.0.0', 16, 'automatique (sans DHCP)'], ['192.0.2.0', 24, 'exemple (documentation)'], ['198.51.100.0', 24, 'exemple (documentation)'], ['203.0.113.0', 24, 'exemple (documentation)'], ['224.0.0.0', 4, 'multidiffusion'], ['240.0.0.0', 4, 'réservée'], ['0.0.0.0', 8, 'réservée']];
  for (const [p, l, t] of T) if (inNet(4, n, p4(p), l)) return t; return 'publique';
}
const bin4 = n => [24n, 16n, 8n, 0n].map(k => Number((n >> k) & 255n).toString(2).padStart(8, '0'));
const cidr = s => { const m = /^\s*([0-9a-f.:]+)\s*\/\s*(\d{1,3})\s*$/i.exec(s || ''); if (!m) return null; const a = pa(m[1]); if (!a || +m[2] > W(a.f)) return null; return { f: a.f, n: a.n, l: +m[2], p: net(a.f, a.n, +m[2]) }; };
const overlap = (a, b) => a.f === b.f && inNet(a.f, a.p, b.p, Math.min(a.l, b.l));

const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const macOf = name => { const h = hash('mac|' + name); return [0x3c, 0x52, 0x82, h >>> 16 & 255, h >>> 8 & 255, h & 255].map(x => x.toString(16).padStart(2, '0')).join(''); };
const macWin = m => m.toUpperCase().match(/../g).join('-');
const macIos = m => m.match(/..../g).join('.');
const iid = s => (BigInt(hash(s)) << 32n) | BigInt(hash(s + '#2'));
const LL_PFX = 0xfe80n << 112n;
Object.assign(B, { p4, f4, p6, f6, full6, groups6, mask, net, inNet, pa, fa, m4, mlen, info, kind4, bin4, cidr, overlap, isLL6, hash, macOf, macWin, macIos, pad, lpad });

// ================================================================ 2. état : D = { devs, segs, dns, plan, fiche, demandes }
// routeur : { kind:'rt', host, ifs:{ 'Gi0/0/1': { ip, l, shut, desc, parp, v6:[{a,l}], ll } }, st:[{ f, p, l, nh, ifn, ad }], v6r, startup }
// machine : { kind:'pc', type:'poste'|'serveur'|'imprimante', nic, ip, l, gw, dns:[], dhcp, v6on, t }
const mkIf = () => ({ ip: null, l: null, shut: true, desc: '', parp: true, v6: [], ll: null });
const IFN = ['Gi0/0/0', 'Gi0/0/1', 'Gi0/0/2', 'Gi0/0/3'];
function rt(o = {}) {
  const d = { kind: 'rt', host: 'Router', ifs: {}, st: [], v6r: false, startup: null, hidden: o.hidden || false, label: o.label || '' };
  for (const n of (o.ifs || IFN)) d.ifs[n] = mkIf();
  d.boot = o.cfg || ''; d.saved = !!o.saved; return d;
}
const pc = (ip, l, gw, o = {}) => Object.assign({ kind: 'pc', type: 'poste', nic: 'Ethernet', ip, l, gw: gw || null, dns: ['10.10.20.53'], dhcp: false, rt: [], v6on: true, t: 0 }, o);

function createLab(spec) {
  const src = typeof spec.net === 'function' ? spec.net() : spec.net;
  const D = JSON.parse(JSON.stringify(src));
  D.dns = D.dns || {}; D.plan = D.plan || { nets: [], hosts: [] }; D.fiche = D.fiche || null; D.demandes = D.demandes || []; D.seq = 1; D.calc = D.calc || {};
  const L = { id: spec.id, D, ev: [], ui: {}, R: {}, quiet: true };
  for (const [n, d] of Object.entries(D.devs)) {
    L.R[n] = { out: [] }; d.name = n; d.mac = d.mac || macOf(n);
    if (d.kind !== 'rt') continue;
    d.host = d.hostname || (d.boot ? n : 'Router');
    runCfg(L, n, d.boot); delete d.boot;
    if (d.saved) d.startup = cfgLines(d).join('\n'); delete d.saved;
  }
  L.quiet = false; for (const k in L.R) L.R[k].out.length = 0;
  return L;
}
const snapshot = L => JSON.stringify({ D: L.D, ev: L.ev.slice(-300), ui: L.ui });
function restore(spec, snap) {
  const s = typeof snap === 'string' ? JSON.parse(snap) : snap;
  const L = { id: spec.id, D: s.D, ev: s.ev || [], ui: s.ui || {}, R: {}, quiet: false };
  for (const n in L.D.devs) L.R[n] = { out: [] };
  return L;
}
const log = (L, t, o = {}) => { if (L.quiet) return; L.ev.push(Object.assign({ t }, o)); if (L.ev.length > 400) L.ev.splice(0, L.ev.length - 400); };
const ev = (L, t, f) => L.ev.some(e => e.t === t && (!f || f(e)));
const touch = (L, d) => { d.t = ++L.D.seq; };

// ================================================================ 3. réseau
const dev = (L, n) => L.D.devs[n];
const segOf = (L, n, ifn) => L.D.segs.find(s => s.ends.includes(ifn ? n + '|' + ifn : n)) || null;
const endOf = e => { const [d, i] = e.split('|'); return { d, i: i || null }; };
function ifUp(L, n, ifn) {
  const d = dev(L, n); if (d.kind !== 'rt') return !d.off;
  const i = d.ifs[ifn]; if (!i || i.shut) return false; if (/^Lo/.test(ifn)) return true;
  const s = segOf(L, n, ifn); if (!s) return false;
  if (!s.p2p) return true;
  const o = s.ends.map(endOf).find(e => !(e.d === n && e.i === ifn)); if (!o) return false;
  const od = dev(L, o.d); return od.kind !== 'rt' || !od.ifs[o.i].shut;
}
// Configuration réellement utilisée par une machine : fixe, DHCP, automatique (169.254) ou bloquée par un doublon
function eff(L, n) {
  const d = dev(L, n), s = segOf(L, n);
  const auto = () => { const h = hash(d.mac); return `169.254.${1 + h % 253}.${1 + (h >>> 8) % 253}`; };
  if (d.dhcp) {
    const sc = s && (L.D.dhcp || []).find(x => x.seg === s.id && !d.released);
    if (!sc) return { src: 'auto', ip: d.released ? null : auto(), l: 16, gw: null, dns: [] };
    const ips = L.D.segs.find(x => x.id === s.id).ends.map(endOf).filter(e => dev(L, e.d).dhcp).map(e => e.d);
    return { src: 'dhcp', ip: f4(p4(sc.from) + BigInt(ips.indexOf(n))), l: sc.l, gw: sc.gw, dns: sc.dns || [], server: sc.server };
  }
  if (!d.ip) return { src: 'none', ip: null, l: null, gw: null, dns: d.dns || [] };
  if (s) { // l'adresse reste au premier arrivé (t le plus petit) ; les suivants sont en double
    const same = s.ends.map(endOf).filter(e => { const o = dev(L, e.d); return (o.kind === 'rt' ? (o.ifs[e.i].shut ? null : o.ifs[e.i].ip) : o.dhcp ? null : o.ip) === d.ip; }).map(e => ({ d: e.d, t: dev(L, e.d).kind === 'rt' ? -1 : dev(L, e.d).t || 0 })).sort((x, y) => x.t - y.t || (x.d < y.d ? -1 : 1));
    if (same.length > 1 && same[0].d !== n) return { src: 'double', want: d.ip, ip: auto(), l: 16, gw: null, dns: d.dns || [], wl: d.l, other: same[0].d };
  }
  return { src: 'fixe', ip: d.ip, l: d.l, gw: d.gw, dns: d.dns || [] };
}
// IPv6 d'une machine : adresse de liaison locale, puis autoconfiguration si un routeur du segment annonce un préfixe /64
function eff6(L, n) {
  const d = dev(L, n), out = { ll: f6(LL_PFX | iid('ll|' + d.mac)), addrs: [], gws: [] }; if (!d.v6on) return { ll: null, addrs: [], gws: [] };
  for (const a of d.v6 || []) out.addrs.push({ a: a.a, l: a.l, src: 'fixe' });
  if (d.gw6) out.gws.push(d.gw6);
  const s = segOf(L, n); if (!s) return out;
  for (const e of s.ends.map(endOf)) {
    const r = dev(L, e.d); if (r.kind !== 'rt' || !r.v6r || !ifUp(L, e.d, e.i)) continue;
    const i = r.ifs[e.i]; if (!i.v6.length && !i.ll) continue;
    if (!out.gws.includes(ll6(r, e.i))) out.gws.push(ll6(r, e.i));
    for (const a of i.v6) if (a.l === 64) out.addrs.push({ a: f6(net(6, p6(a.a), 64) | iid('slaac|' + d.mac)), l: 64, src: 'auto' });
  }
  return out;
}
const ll6 = (r, ifn) => { const i = r.ifs[ifn]; return i.ll || (i.v6.length ? f6(LL_PFX | iid('rt|' + r.mac + ifn)) : null); };
// Toutes les adresses actives d'un appareil : [{ ifn, n, l, ll }]
function addrs(L, name, f) {
  const d = dev(L, name), out = [];
  if (d.kind === 'rt') {
    for (const [ifn, i] of Object.entries(d.ifs)) {
      if (!ifUp(L, name, ifn)) continue;
      if (f === 4) { if (i.ip) out.push({ ifn, n: p4(i.ip), l: i.l }); }
      else { for (const a of i.v6) out.push({ ifn, n: p6(a.a), l: a.l }); const k = ll6(d, ifn); if (k) out.push({ ifn, n: p6(k), l: 64, ll: true }); }
    }
  } else if (!d.off) {
    if (f === 4) { const e = eff(L, name); if (e.ip) out.push({ ifn: null, n: p4(e.ip), l: e.l }); }
    else { const e = eff6(L, name); for (const a of e.addrs) out.push({ ifn: null, n: p6(a.a), l: a.l }); if (e.ll) out.push({ ifn: null, n: p6(e.ll), l: 64, ll: true }); }
  }
  return out;
}
const owner = (L, f, n) => { for (const d in L.D.devs) if (addrs(L, d, f).some(a => a.n === n && !(f === 6 && a.ll))) return d; return null; };
// Table de routage d'un routeur
function rib(L, name, f) {
  const d = dev(L, name), out = [], A = addrs(L, name, f).filter(a => !a.ll);
  for (const a of A) {
    if (a.l < W(f)) out.push({ code: 'C', p: net(f, a.n, a.l), l: a.l, ifn: a.ifn, ad: 0 });
    out.push({ code: a.l < W(f) ? 'L' : 'C', p: a.n, l: W(f), ifn: a.ifn, ad: 0 });
  }
  const best = new Map();
  for (const s of d.st) {
    if (s.f !== f) continue; let ifn = null;
    if (s.ifn) { if (!ifUp(L, name, s.ifn)) continue; ifn = s.ifn; }
    else { const nh = pa(s.nh).n; const c = A.find(a => a.l < W(f) && inNet(f, nh, a.n, a.l) && a.n !== nh); if (!c) continue; ifn = c.ifn; }
    const k = s.p + '/' + s.l, e = { code: 'S', p: pa(s.p).n, l: s.l, nh: s.nh, ifn, ad: s.ad || 1, direct: !s.nh };
    if (!best.has(k) || best.get(k).ad > e.ad) best.set(k, e);
  }
  for (const e of best.values()) if (!out.some(o => o.p === e.p && o.l === e.l)) out.push(e);
  return out.sort((a, b) => a.p < b.p ? -1 : a.p > b.p ? 1 : a.l - b.l);
}
// Décision d'un appareil pour une destination : { nh (adresse à trouver sur le segment), ifn, direct } ou null
function decide(L, name, f, dst) {
  const d = dev(L, name);
  if (d.kind === 'rt') {
    let b = null; for (const e of rib(L, name, f)) if (inNet(f, dst, e.p, e.l) && (!b || e.l > b.l)) b = e;
    if (!b) return null; return { nh: b.nh ? pa(b.nh).n : dst, ifn: b.ifn, direct: !b.nh, route: b };
  }
  const A = addrs(L, name, f);
  let b = null; for (const a of A) if ((f === 4 || !a.ll || isLL6(dst)) && inNet(f, dst, a.n, a.l) && (!b || a.l > b.l)) b = { nh: dst, ifn: null, direct: true, l: a.l };
  if (f === 4) for (const r of d.rt || []) if (inNet(4, dst, p4(r.p), r.l) && (!b || r.l > b.l)) b = { nh: p4(r.gw), ifn: null, direct: false, l: r.l };
  if (b) return b;
  const gw = f === 4 ? eff(L, name).gw : eff6(L, name).gws[0]; if (!gw || (f === 6 && !A.some(a => !a.ll))) return null;
  return { nh: pa(gw).n, ifn: null, direct: false, l: 0 };
}
// Qui répond à la demande « qui a l'adresse nh ? » sur le segment
function resolve(L, name, ifn, f, nh) {
  const s = segOf(L, name, dev(L, name).kind === 'rt' ? ifn : null); if (!s) return null;
  const me = addrs(L, name, f).filter(a => a.ifn === ifn);
  for (const e of s.ends.map(endOf)) {
    if (e.d === name) continue;
    const hit = addrs(L, e.d, f).find(a => a.ifn === e.i && a.n === nh); if (!hit) continue;
    if (dev(L, e.d).kind === 'rt' && f === 4 && !me.some(a => inNet(4, a.n, hit.n, hit.l))) continue; // IOS ignore une demande venue d'un autre réseau
    return { d: e.d, i: e.i };
  }
  if (f === 4) for (const e of s.ends.map(endOf)) { // proxy ARP : le routeur répond à la place d'une machine d'un autre réseau
    const r = dev(L, e.d); if (e.d === name || r.kind !== 'rt' || !r.ifs[e.i].parp || !ifUp(L, e.d, e.i)) continue;
    const mine = addrs(L, e.d, 4).find(a => a.ifn === e.i); if (!mine || !me.some(a => inNet(4, a.n, mine.n, mine.l))) continue;
    const k = decide(L, e.d, 4, nh); if (k && k.ifn !== e.i) return { d: e.d, i: e.i, proxy: true };
  }
  return null;
}
// Trajet complet d'un paquet dans un sens
function path(L, src, f, dst) {
  const hops = []; let cur = src, i = null;
  for (let ttl = 0; ttl < 30; ttl++) {
    if (addrs(L, cur, f).some(a => a.n === dst)) return { ok: true, hops, at: cur };
    if (cur !== src && dev(L, cur).kind !== 'rt') return { ok: false, why: 'perdu', hops, at: cur };
    if (cur !== src && f === 6 && !dev(L, cur).v6r) return { ok: false, why: 'perdu', hops, at: cur };
    const k = decide(L, cur, f, dst); if (!k) return { ok: false, why: 'route', hops, at: cur, inIf: i };
    const r = resolve(L, cur, k.ifn, f, k.nh); if (!r) return { ok: false, why: 'arp', hops, at: cur, nh: k.nh, direct: k.direct };
    hops.push({ d: r.d, i: r.i, a: (addrs(L, r.d, f).find(a => a.ifn === r.i && !a.ll) || addrs(L, r.d, f).find(a => a.ifn === r.i) || {}).n });
    cur = r.d; i = r.i;
  }
  return { ok: false, why: 'boucle', hops, at: cur };
}
function srcAddr(L, name, f, dst) {
  const k = decide(L, name, f, dst); if (!k) return null; const A = addrs(L, name, f).filter(a => a.ifn === k.ifn);
  if (f === 6) { const ll = isLL6(dst); return (A.find(a => !!a.ll === ll) || A[0] || {}).n ?? null; }
  return A.length ? A[0].n : null;
}
// Ping : aller, puis retour. r ∈ ok | route | arp | distant | boucle | silence
function ping(L, src, dstS, srcS) {
  const t = pa(dstS); if (!t) return { r: 'nom' }; const f = t.f;
  if ((f === 4 && inNet(4, t.n, p4('127.0.0.0'), 8)) || (f === 6 && t.n === 1n)) return { r: 'ok', f, self: true, hops: [], back: [] };
  const go = path(L, src, f, t.n);
  if (!go.ok) return { r: go.at === src ? go.why : go.why === 'route' ? 'distant' : go.why === 'boucle' ? 'boucle' : 'silence', f, go, by: go.at, nh: go.nh };
  if (go.at === src) return { r: 'ok', f, self: true, hops: [], back: [], go };
  const me = srcS ? pa(srcS).n : srcAddr(L, src, f, t.n); if (me == null) return { r: 'route', f, go };
  const bk = path(L, go.at, f, me);
  return bk.ok && bk.at === src ? { r: 'ok', f, go, hops: go.hops, back: bk.hops } : { r: 'silence', f, go, bk, by: bk.at, retour: true };
}
const reach = (L, a, b) => ping(L, a, b).r === 'ok';
const ipOf = (L, n) => { const d = dev(L, n); return d.kind === 'rt' ? null : eff(L, n).ip; };
const dnsLookup = (L, name) => { const k = String(name).toLowerCase().replace(/\.$/, ''); return L.D.dns[k] || L.D.dns[k + '.aurora.local'] || null; };
Object.assign(B, { mkIf, rt, pc, createLab, snapshot, restore, log, ev, touch, dev, segOf, endOf, ifUp, eff, eff6, ll6, addrs, owner, rib, decide, resolve, path, ping, reach, ipOf, dnsLookup });

// Pose une adresse fixe sur une machine, avec les refus de Windows. Partagé par netsh et par la fenêtre Paramètres.
function checkHost(ip, l) {
  const n = p4(ip); if (n == null) return 'adresse'; if (l == null || !(l >= 1 && l <= 32)) return 'masque';
  if (kind4(n) === 'boucle locale' || kind4(n) === 'multidiffusion' || kind4(n) === 'réservée') return 'interdite';
  if (l <= 30 && net(4, n, l) === n) return 'reseau'; if (l <= 30 && info(n, l).bcast === f4(n)) return 'diffusion'; return null;
}
function setHost(L, name, c) {
  const d = dev(L, name); if (c.dhcp) { d.dhcp = true; d.released = false; d.ip = d.l = d.gw = null; if (c.dns) d.dns = c.dns; }
  else { d.dhcp = false; d.ip = c.ip; d.l = c.l; d.gw = c.gw || null; if (c.dns) d.dns = c.dns; }
  touch(L, d); log(L, 'conf', { d: name, ip: d.ip, l: d.l, gw: d.gw, via: c.via || 'cmd' });
}
Object.assign(B, { checkHost, setHost });

// ================================================================ 4. routeur : ligne de commande IOS XE
const aide = t => '\n[Aide] ' + t;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const z2 = n => String(n).padStart(2, '0');
const stamp = () => { const d = new Date(); return `*${MON[d.getMonth()]} ${lpad(d.getDate(), 2)} ${z2(d.getHours())}:${z2(d.getMinutes())}:${z2(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}: `; };
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['loopback', 'Lo', 'Loopback']];
function normIf(t) {
  const m = /^([a-z]+)\s*(\d+(?:\/\d+)*)$/i.exec(String(t).trim()); if (!m) return null; const k = m[1].toLowerCase();
  const h = IFT.filter(x => x[0].startsWith(k) || x[1].toLowerCase() === k); return h.length === 1 ? h[0][1] + m[2] : null;
}
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const ifArg = a => { if (!a.length) return null; let n = normIf(a[0]); if (n) return { ifn: n, used: 1 }; if (a.length > 1 && /^[a-z]+$/i.test(a[0])) { n = normIf(a[0] + a[1]); if (n) return { ifn: n, used: 2 }; } return null; };
const UP6 = s => String(s).toUpperCase();
const MODES = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#' };
const isCfg = m => m === 'conf' || m === 'if';
const INV = { inv: true }, INC = '% Incomplete command.' + aide('il manque quelque chose à la fin. Retape la commande suivie de « ? » pour voir la suite attendue.');
const RT = S => S.L.D.devs[S.rn], curIf = S => RT(S).ifs[S.ifn];
const HELP = { show: 'Show running system information', configure: 'Enter configuration mode', terminal: 'Configure from the terminal', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands', ping: 'Send echo messages', traceroute: 'Trace route to destination', exit: 'Exit from the current mode', end: 'Exit from configure mode', logout: 'Exit from the EXEC', interface: 'Select an interface to configure', interfaces: 'Interface status and configuration', hostname: "Set system's network name", ip: 'IP information', ipv6: 'IPv6 information', route: 'IP routing table', address: 'Set the IP address of an interface', shutdown: 'Shutdown the selected interface', description: 'Interface specific description', 'running-config': 'Current operating configuration', 'startup-config': 'Contents of startup configuration', brief: 'Brief summary of status and configuration', do: 'To run exec commands in config mode', no: 'Negate a command or set its defaults', copy: 'Copy from one file to another', write: 'Write running configuration to memory', memory: 'Write to NV memory', reload: 'Halt and perform a cold restart', erase: 'Erase a filesystem', protocols: 'Active network routing protocols', version: 'System hardware and software status', arp: 'ARP table', clock: 'Display the system clock', history: 'Display the session command history', 'unicast-routing': 'Enable unicast routing', 'proxy-arp': 'Enable proxy ARP', domain: 'IP DNS Resolver', lookup: 'Enable IP Domain Name System hostname translation' };
const C_ = (w, f, o = {}) => ({ w: w.split(' '), f, rest: !!o.rest, sub: o.sub || null, ph: o.ph || null });
const hw = d => Object.keys(d.ifs).length > 4 ? 'C8300-1N1S-6T' : 'C8200-1N-4T';
const SHOW = [
  C_('show running-config', (S, a) => { const p = a.length && /^int/i.test(a[0]) ? ifArg(a.slice(1)) : null; log(S.L, 'show', { d: S.rn, w: 'run' }); const t = cfgLines(RT(S)).filter(x => x !== ' no shutdown'); if (p) { const i = t.indexOf('interface ' + longIf(p.ifn)); if (i < 0) return INV; const j = t.indexOf('!', i); return ['Building configuration...', '', 'Current configuration : 98 bytes', '!', ...t.slice(i, j), 'end'].join('\n'); } return ['Building configuration...', '', `Current configuration : ${t.join('\n').length + 200} bytes`, '!', 'version 17.12', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', '!', ...t, 'end'].join('\n'); }, { rest: 1, sub: [['interface', 'Show interface configuration']] }),
  C_('show startup-config', S => { const s = RT(S).startup; return s ? `Using ${s.length + 200} out of 33554432 bytes\n!\nversion 17.12\n!\n${s.replace(/\n no shutdown/g, '')}\nend` : 'startup-config is not present' + aide('rien n\'est enregistré : après une coupure de courant, ce routeur redémarrerait vide.'); }),
  C_('show ip interface brief', S => showBrief(S)),
  C_('show ip interface', (S, a) => showIpIf(S, a), { rest: 1, ph: '<interface>' }),
  C_('show interfaces', (S, a) => showIfs(S, a), { rest: 1, ph: '<interface>' }),
  C_('show interfaces description', S => ['Interface                      Status         Protocol Description', ...Object.entries(RT(S).ifs).map(([n, i]) => { const st = ifState(S, n); return pad(n, 31) + pad(st[0] === 'administratively down' ? 'admin down' : st[0], 15) + pad(st[1], 9) + i.desc; })].join('\n')),
  C_('show ip route', (S, a) => showRoute(S, a), { rest: 1, sub: [['connected', 'Connected'], ['static', 'Static routes'], ['A.B.C.D', 'Network to display information about']] }),
  C_('show ip arp', S => showArp(S)), C_('show arp', S => showArp(S)),
  C_('show ipv6 interface brief', S => { log(S.L, 'show', { d: S.rn, w: 'int6' }); return Object.entries(RT(S).ifs).map(([n, i]) => { const st = ifState(S, n), k = ll6(RT(S), n); return pad(longIf(n), 23) + `[${st[0]}/${st[1]}]\n` + (k ? '    ' + UP6(k) + (i.v6.length ? '\n' + i.v6.map(x => '    ' + UP6(x.a)).join('\n') : '') : '    unassigned'); }).join('\n'); }),
  C_('show ipv6 route', S => showRoute6(S)),
  C_('show version', S => { const k = Object.keys(RT(S).ifs).filter(n => /^Gi/.test(n)).length; return `Cisco IOS XE Software, Version 17.12.04\nCisco IOS Software [Dublin], c8000be Software (X86_64_LINUX_IOSD-UNIVERSALK9-M), Version 17.12.4, RELEASE SOFTWARE (fc3)\n\nROM: 17.6(8.1r)\n\n${RT(S).host} uptime is 2 weeks, 3 days, 4 hours, 12 minutes\nSystem returned to ROM by PowerOn\nSystem image file is "bootflash:packages.conf"\n\ncisco ${hw(RT(S))} (1RL) processor with 3747220K/6147K bytes of memory.\n${k} Gigabit Ethernet interfaces\n32768K bytes of non-volatile configuration memory.\n\nConfiguration register is 0x2102`; }),
  C_('show protocols', S => 'Global values:\n  Internet Protocol routing is enabled' + (RT(S).v6r ? '\n  IPv6 Routing is enabled' : '') + '\n' + Object.entries(RT(S).ifs).map(([n, i]) => { const st = ifState(S, n); return `${longIf(n)} is ${st[0]}, line protocol is ${st[1]}` + (i.ip ? `\n  Internet address is ${i.ip}/${i.l}` : '') + i.v6.map(x => `\n  Global unicast address(es): ${UP6(x.a)}/${x.l}`).join(''); }).join('\n')),
  C_('show clock', () => { const d = new Date(); return `*${z2(d.getHours())}:${z2(d.getMinutes())}:${z2(d.getSeconds())}.000 UTC ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()]} ${MON[d.getMonth()]} ${d.getDate()} ${d.getFullYear()}`; }),
  C_('show history', S => S.hist.slice(-10).map(x => '  ' + x).join('\n')),
];
const COMMON = [...SHOW, C_('ping', (S, a) => iosPing(S, a), { rest: 1, ph: 'WORD' }), C_('traceroute', (S, a) => iosTrace(S, a), { rest: 1, ph: 'WORD' }), C_('terminal length', () => '', { rest: 1, ph: '<0-512>' })];
const saveCfg = S => { RT(S).startup = cfgLines(RT(S)).join('\n'); log(S.L, 'save', { d: S.rn }); return 'Building configuration...\n[OK]'; };
const CMD = {
  exec: [...COMMON, C_('enable', S => { S.mode = 'priv'; return ''; }), C_('exit', S => { S.mode = 'exec'; return ''; }), C_('logout', () => '')],
  priv: [...COMMON, C_('enable', () => ''), C_('disable', S => { S.mode = 'exec'; return ''; }), C_('exit', S => { S.mode = 'exec'; return ''; }),
    C_('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
    C_('copy running-config startup-config', S => { S.pending = x => x && !/^startup-config$/i.test(x) ? `%Error opening nvram:${x} (Permission denied)` + aide('appuie simplement sur Entrée : le nom proposé entre crochets est le bon.') : saveCfg(S); return { ask: 'Destination filename [startup-config]? ' }; }),
    C_('write memory', saveCfg), C_('write', saveCfg),
    C_('erase startup-config', S => { S.pending = x => { if (x && !/^y/i.test(x)) return ''; RT(S).startup = null; return `[OK]\nErase of nvram: complete` + aide('la configuration de démarrage est vide. Celle qui tourne n\'a pas bougé : enregistre-la si tu veux la garder.'); }; return { ask: 'Erasing the nvram filesystem will remove all configuration files! Continue? [confirm]' }; }),
    C_('reload', S => { S.pending = x => { if (x && !/^y/i.test(x)) return ''; reload(S); return `\n${stamp()}%SYS-5-RELOAD: Reload requested by console. Reload Reason: Reload Command.` + aide('le routeur a redémarré avec sa configuration enregistrée. Tout ce qui n\'avait pas été sauvegardé est perdu.'); }; return { ask: 'Proceed with reload? [confirm]' }; })],
  conf: [
    C_('hostname', (S, a, n) => { if (n) { RT(S).host = 'Router'; return ''; } if (!a[0]) return INC; if (!/^[a-z][\w-]{0,62}$/i.test(a[0])) return '% Hostname contains one or more illegal characters.' + aide('lettres, chiffres et tirets seulement, en commençant par une lettre.'); RT(S).host = a[0]; return ''; }, { rest: 1, ph: 'WORD' }),
    C_('interface', cfgIf, { rest: 1, ph: '<interface>' }),
    C_('ip route', (S, a, n) => cfgRoute(S, a, n, 4), { rest: 1, ph: 'A.B.C.D' }),
    C_('ipv6 route', (S, a, n) => cfgRoute(S, a, n, 6), { rest: 1, ph: 'X:X:X:X::X/<0-128>' }),
    C_('ipv6 unicast-routing', (S, a, n) => { RT(S).v6r = !n; return ''; }),
    C_('ip domain lookup', () => ''), C_('exit', S => { S.mode = 'priv'; return ''; }), C_('end', S => { S.mode = 'priv'; return ''; })],
  if: [
    C_('ip address', cfgAddr, { rest: 1, ph: 'A.B.C.D' }), C_('ipv6 address', cfgAddr6, { rest: 1, ph: 'X:X:X:X::X/<0-128>' }),
    C_('ip proxy-arp', (S, a, n) => { curIf(S).parp = !n; return ''; }), C_('shutdown', cfgShut),
    C_('description', (S, a, n) => { if (!n && !a.length) return INC; curIf(S).desc = n ? '' : a.join(' '); return ''; }, { rest: 1, ph: 'LINE' }),
    C_('exit', S => { S.mode = 'conf'; S.ifn = null; return ''; }), C_('end', S => { S.mode = 'priv'; S.ifn = null; return ''; })],
};
function iosSession(L, rn) { return { L, rn, kind: 'ios', mode: 'exec', ifn: null, pending: null, hist: [] }; }
function runCfg(L, rn, text) { const S = iosSession(L, rn); S.mode = 'conf'; for (const l of String(text || '').split('\n')) { const t = l.trim(); if (t && t !== '!') iosExec(S, t); } }
function reload(S) {
  const d = RT(S), s = d.startup, was = S.L.quiet; for (const k in d.ifs) { if (/^Lo/.test(k)) delete d.ifs[k]; else d.ifs[k] = mkIf(); }
  d.st = []; d.v6r = false; d.host = 'Router'; S.L.quiet = true; if (s) runCfg(S.L, S.rn, s); S.L.quiet = was; S.mode = 'exec'; S.ifn = null; log(S.L, 'reload', { d: S.rn });
}
function cfgLines(d) {
  const out = ['hostname ' + d.host, '!']; if (d.v6r) out.push('ipv6 unicast-routing', '!');
  for (const n of Object.keys(d.ifs).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))) {
    const i = d.ifs[n]; out.push('interface ' + longIf(n)); if (i.desc) out.push(' description ' + i.desc);
    out.push(i.ip ? ` ip address ${i.ip} ${m4(i.l)}` : ' no ip address'); if (!i.parp) out.push(' no ip proxy-arp');
    if (i.ll) out.push(` ipv6 address ${UP6(i.ll)} link-local`); for (const x of i.v6) out.push(` ipv6 address ${UP6(x.a)}/${x.l}`);
    out.push(i.shut ? ' shutdown' : ' no shutdown', '!');
  }
  for (const s of d.st.filter(x => x.f === 4)) out.push(`ip route ${s.p} ${m4(s.l)}${s.ifn ? ' ' + longIf(s.ifn) : ''}${s.nh ? ' ' + s.nh : ''}${s.ad > 1 ? ' ' + s.ad : ''}`);
  for (const s of d.st.filter(x => x.f === 6)) out.push(`ipv6 route ${UP6(s.p)}/${s.l}${s.ifn ? ' ' + longIf(s.ifn) : ''}${s.nh ? ' ' + UP6(s.nh) : ''}`);
  if (d.st.length) out.push('!'); return out;
}
function cfgIf(S, a, n) {
  const p = ifArg(a); if (!p) return a.length ? INV : INC; const d = RT(S);
  if (n) { if (/^Lo/.test(p.ifn) && d.ifs[p.ifn]) { delete d.ifs[p.ifn]; return ''; } return '% Removal of physical interfaces is not permitted'; }
  let o = '';
  if (!d.ifs[p.ifn]) { if (!/^Lo\d+$/.test(p.ifn)) return Object.assign({ tip: `ce port n'existe pas sur ce routeur. « show ip interface brief » donne la liste.` }, INV); d.ifs[p.ifn] = Object.assign(mkIf(), { shut: false }); o = S.L.quiet ? '' : `${stamp()}%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(p.ifn)}, changed state to up`; }
  S.mode = 'if'; S.ifn = p.ifn; return o;
}
function cfgAddr(S, a, n) {
  const i = curIf(S); if (n) { i.ip = i.l = null; return ''; }
  if (!a.length) return INC; if (/^dhcp$/i.test(a[0])) return '% DHCP client is not available in this lab' + aide('ici, un routeur reçoit toujours une adresse fixe, choisie dans le plan.');
  if (/\//.test(a[0])) return Object.assign({ tip: 'IOS veut le masque en quatre nombres : 255.255.255.0, pas /24.' }, INV);
  const ip = p4(a[0]); if (ip == null) return INV; if (!a[1]) return INC; const l = mlen(a[1]);
  if (l == null || l === 0) return p4(a[1]) == null ? INV : `Bad mask 0x${p4(a[1]).toString(16).toUpperCase()} for address ${f4(ip)}` + aide('un masque est une suite de 1 puis une suite de 0, sans mélange.');
  if (l <= 30 && (net(4, ip, l) === ip || info(ip, l).bcast === f4(ip))) return `Bad mask /${l} for address ${f4(ip)}` + aide(net(4, ip, l) === ip ? 'avec ce masque, c\'est l\'adresse du réseau lui-même. Choisis une adresse de machine.' : 'avec ce masque, c\'est l\'adresse de diffusion. Choisis une adresse de machine.');
  for (const [k, o] of Object.entries(RT(S).ifs)) if (k !== S.ifn && o.ip && inNet(4, ip, p4(o.ip), Math.min(l, o.l))) return `% ${f4(net(4, ip, l))} overlaps with ${longIf(k)}` + aide('un routeur relie des réseaux différents : deux ports ne peuvent pas être dans le même.');
  i.ip = f4(ip); i.l = l; log(S.L, 'ifaddr', { d: S.rn, i: S.ifn }); return '';
}
function cfgAddr6(S, a, n) {
  const i = curIf(S); if (n && !a.length) { i.v6 = []; i.ll = null; return ''; } if (!a.length) return INC;
  if (/^link/i.test(a[1] || '')) { const x = p6(a[0]); if (x == null || !isLL6(x)) return '% Invalid link-local address'; i.ll = n ? null : f6(x); return ''; }
  const c = cidr(a[0]); if (!c || c.f !== 6) return Object.assign({ tip: 'en IPv6, la longueur s\'écrit collée à l\'adresse : 2001:db8:a0:10::1/64.' }, INV);
  if (isLL6(c.n)) return '% ' + UP6(a[0]) + ' should be configured with link-local keyword'; const s = f6(c.n);
  i.v6 = i.v6.filter(x => x.a !== s); if (!n) i.v6.push({ a: s, l: c.l }); return '';
}
function cfgShut(S, a, n) {
  const i = curIf(S), was = i.shut; i.shut = !n; if (was === i.shut || S.L.quiet) return ''; const x = longIf(S.ifn);
  if (i.shut) return `${stamp()}%LINK-5-CHANGED: Interface ${x}, changed state to administratively down\n${stamp()}%LINEPROTO-5-UPDOWN: Line protocol on Interface ${x}, changed state to down`;
  return ifUp(S.L, S.rn, S.ifn) ? `${stamp()}%LINK-3-UPDOWN: Interface ${x}, changed state to up\n${stamp()}%LINEPROTO-5-UPDOWN: Line protocol on Interface ${x}, changed state to up` : `${stamp()}%LINK-3-UPDOWN: Interface ${x}, changed state to down`;
}
function cfgRoute(S, a, n, f) {
  let p, l, r; if (!a.length) return INC;
  if (f === 4) {
    if (/\//.test(a[0])) return Object.assign({ tip: 'écris le réseau puis le masque en quatre nombres : ip route 10.10.30.0 255.255.255.0 …' }, INV);
    p = p4(a[0]); if (p == null) return INV; if (!a[1]) return INC; l = mlen(a[1]); if (l == null) return INV; r = a.slice(2);
    if (net(4, p, l) !== p) return '%Inconsistent address and mask' + aide('la première valeur doit être l\'adresse du réseau : ici, ' + f4(net(4, p, l)) + '.');
  } else { const c = cidr(a[0]); if (!c || c.f !== 6) return INV; if (c.p !== c.n) return '%Inconsistent address and mask'; p = c.p; l = c.l; r = a.slice(1); }
  let nh = null, ifn = null, ad = 1; const q = ifArg(r); if (q) { if (!RT(S).ifs[q.ifn]) return INV; ifn = q.ifn; r = r.slice(q.used); }
  const h = r[0] && !/^\d+$/.test(r[0]) ? pa(r[0]) : null; if (h && h.f === f) { nh = fa(f, h.n); r = r.slice(1); } else if (r[0] && !/^\d+$/.test(r[0])) return INV;
  if (r[0]) { ad = +r[0]; if (!(ad >= 1 && ad <= 255)) return INV; }
  const ps = fa(f, p), d = RT(S);
  if (n) { const k = d.st.length; d.st = d.st.filter(s => !(s.f === f && s.p === ps && s.l === l && (!nh || s.nh === nh) && (!ifn || s.ifn === ifn))); return k === d.st.length ? '%No matching route to delete' : ''; }
  if (!nh && !ifn) return INC;
  if (nh && addrs(S.L, S.rn, f).some(x => x.n === h.n)) return '%Invalid next hop address (it\'s this router)' + aide('le prochain saut est l\'adresse du routeur d\'en face, pas la tienne.');
  if (!d.st.some(s => s.f === f && s.p === ps && s.l === l && s.nh === nh && s.ifn === ifn)) d.st.push({ f, p: ps, l, nh, ifn, ad }); return '';
}
const iosPrompt = S => RT(S).host + MODES[S.mode];
const toksOf = s => s.trim().split(/\s+/).filter(Boolean);
function resolveCmd(list, toks) {
  const lt = toks.map(t => t.toLowerCase()); let best = null;
  for (const c of list) { const w = c.w; let i = 0; for (; i < w.length && i < lt.length; i++) if (!w[i].startsWith(lt[i])) break; if (i === w.length && (!best || w.length > best.w.length)) best = c; }
  if (best) {
    for (let i = 0; i < best.w.length; i++) { if (best.w[i] === lt[i]) continue; const alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i).every((x, j) => x === best.w[j]) && c.w[i].startsWith(lt[i])).map(c => c.w[i])); if (alts.size > 1) return { err: 'amb' }; }
    if (lt.length > best.w.length && !best.rest) return { err: 'inv', pos: best.w.length };
    return { c: best, args: toks.slice(best.w.length) };
  }
  let maxI = 0, partial = false;
  for (const c of list) { let i = 0; for (; i < c.w.length && i < lt.length; i++) if (!c.w[i].startsWith(lt[i])) break; if (i > maxI) maxI = i; if (i === lt.length && i < c.w.length) partial = true; }
  return partial ? { err: 'inc' } : { err: 'inv', pos: maxI };
}
function caret(S, line, pos, tip) {
  const toks = toksOf(line); let idx = 0, from = 0;
  for (let i = 0; i < toks.length; i++) { const j = line.indexOf(toks[i], from); if (i === pos) { idx = j; break; } from = j + toks[i].length; idx = from + 1; }
  const m = S.mode, where = m === 'exec' ? ' Tu es en mode simple (invite « > ») : « enable » ouvre les commandes d\'administration.' : m === 'priv' ? ' Si tu voulais changer un réglage, passe d\'abord par « configure terminal ».' : '';
  return ' '.repeat(iosPrompt(S).length + idx) + '^\n% Invalid input detected at \'^\' marker.' + aide('IOS ne comprend plus à partir du signe ^.' + (tip ? ' ' + tip[0].toUpperCase() + tip.slice(1) : where));
}
function pipes(text, ps) {
  let ls = text.split('\n');
  for (const p of ps) { const t = toksOf(p); if (!t.length) continue; const k = t[0].toLowerCase(), x = t.slice(1).join(' ').toLowerCase(); const has = l => x.split('|').some(y => l.toLowerCase().includes(y));
    if ('include'.startsWith(k)) ls = ls.filter(has); else if ('exclude'.startsWith(k)) ls = ls.filter(l => !has(l)); else if ('begin'.startsWith(k)) { const i = ls.findIndex(has); ls = i < 0 ? [] : ls.slice(i); }
    else if ('section'.startsWith(k)) { let on = false; ls = ls.filter(l => { if (!/^\s/.test(l)) on = has(l); return on; }); } }
  return ls.join('\n');
}
function iosExec(S, line) {
  const L = S.L; if (S.pending) { const f = S.pending; S.pending = null; return { out: f(line.trim()) || '' }; }
  const [cmd, ...ps] = line.split('|'); let toks = toksOf(cmd); if (!toks.length || toks[0][0] === '!') return { out: '' };
  if (!L.quiet) { S.hist.push(line.trim()); log(L, 'cmd', { d: S.rn, c: line.trim().toLowerCase() }); }
  if (isCfg(S.mode) && toks[0].toLowerCase() === 'do' && toks.length > 1) { const m = S.mode, k = S.ifn; S.mode = 'priv'; const r = iosExec(S, line.trim().replace(/^do\s+/i, '')); S.mode = m; S.ifn = k; return r; }
  let neg = false; if (toks[0].toLowerCase() === 'no' && isCfg(S.mode)) { neg = true; toks = toks.slice(1); if (!toks.length) return { out: INC }; }
  let res = resolveCmd(CMD[S.mode], toks);
  if (!res.c && S.mode === 'if') { const r2 = resolveCmd(CMD.conf, toks); if (r2.c) { S.mode = 'conf'; S.ifn = null; res = r2; } }
  if (!res.c) {
    if (res.err === 'amb') return { out: `% Ambiguous command:  "${line.trim()}"` + aide('plusieurs commandes commencent ainsi : écris une ou deux lettres de plus.') };
    if (res.err === 'inc') return { out: INC };
    if (isCfg(S.mode) && resolveCmd(CMD.priv, toks).c) return { out: caret(S, cmd, res.pos, 'cette commande de consultation se tape hors configuration. Ajoute « do » devant, ou sors avec « end ».') };
    if (toks.length === 1 && !isCfg(S.mode) && /^[a-z][\w.-]*$/i.test(toks[0]) && !CMD.conf.concat(CMD.if).some(c => c.w[0].startsWith(toks[0].toLowerCase()))) return { out: `% Bad IP address or host name\n% Unknown command or computer name, or unable to find computer address` + aide('ce mot n\'est pas une commande du mode actuel. Tape « ? » pour voir la liste.') };
    return { out: caret(S, cmd, res.pos + (neg ? 1 : 0)) };
  }
  let o = res.c.f(S, res.args, neg);
  if (o && o.ask) return { out: '', ask: o.ask };
  if (o && o.inv) o = caret(S, cmd, Math.min(toks.length - 1, res.c.w.length + (res.args.findIndex(x => p4(x) == null && p6(x) == null) + 1 || res.args.length) - 1) + (neg ? 1 : 0), o.tip);
  o = o || ''; if (ps.length && o) o = pipes(o, ps); return { out: o };
}
function words(S, line) {
  const ends = /\s$/.test(line) || line === ''; let toks = toksOf(line), list = CMD[S.mode];
  if (isCfg(S.mode) && toks[0] && toks[0].toLowerCase() === 'do' && (toks.length > 1 || ends)) { toks = toks.slice(1); list = CMD.priv; }
  if (isCfg(S.mode) && toks[0] && toks[0].toLowerCase() === 'no' && (toks.length > 1 || ends)) toks = toks.slice(1);
  const prev = ends ? toks : toks.slice(0, -1), part = ends ? '' : (toks[toks.length - 1] || '').toLowerCase(), opts = new Map();
  const exact = prev.map((x, i) => list.some(c => c.w[i] === x.toLowerCase() && c.w.slice(0, i).every((y, j) => y.startsWith(prev[j].toLowerCase()))));
  for (const c of list) {
    const w = c.w, n = Math.min(prev.length, w.length); let ok = true; if (exact.some((x, i) => x && i < w.length && w[i] !== prev[i].toLowerCase())) continue; for (let i = 0; i < n; i++) if (!w[i].startsWith(prev[i].toLowerCase())) { ok = false; break; } if (!ok) continue;
    if (prev.length < w.length) { if (w[prev.length].startsWith(part)) opts.set(w[prev.length], HELP[w[prev.length]] || ''); }
    else if (c.rest && prev.length === w.length) { (c.sub || []).forEach(([s, d]) => { if (s.toLowerCase().startsWith(part)) opts.set(s, d); }); if (c.ph && !part) opts.set(c.ph, ''); }
    else if (c.rest && !part && /route|address/.test(w.join(' ')) && !/show/.test(w[0]) && prev.length === w.length + 1 && w[0] === 'ip') opts.set('A.B.C.D', w[1] === 'route' ? 'Destination prefix mask' : 'IP subnet mask');
    else if (c.rest && !part && w.join(' ') === 'ip route' && prev.length === w.length + 2) { opts.set('A.B.C.D', "Forwarding router's address"); opts.set('GigabitEthernet', 'GigabitEthernet IEEE 802.3z'); }
    if (prev.length === w.length && !part && !(c.ph && w[0] !== 'show')) opts.set('<cr>', '<cr>');
  }
  if (!prev.length && isCfg(S.mode)) for (const k of ['do', 'no']) if (k.startsWith(part)) opts.set(k, HELP[k]);
  return opts;
}
function iosHelp(S, line) {
  const o = words(S, line); if (!o.size) return '% Unrecognized command' + aide('aucune commande ne commence ainsi dans ce mode.');
  const ks = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b)), w = Math.max(...ks.map(k => k.length)) + 2;
  return ks.map(k => '  ' + pad(k, w) + (k === '<cr>' ? '' : o.get(k) || '')).join('\n') + (ks.includes('<cr>') ? aide('<cr> veut dire : tu peux appuyer sur Entrée.') : ks.some(k => /^[A-Z]/.test(k)) ? aide('ce qui est en majuscules est à remplacer : A.B.C.D par une adresse ou un masque, WORD par un mot, LINE par une phrase.') : '');
}
function iosComplete(S, line) {
  if (/\s$/.test(line) || !line.trim()) return null; const o = [...words(S, line).keys()].filter(k => !/^[<A-Z]/.test(k)), t = toksOf(line), last = t[t.length - 1];
  if (o.length === 1) return line.slice(0, line.length - last.length) + o[0] + ' '; const n = normIf(last); if (n && longIf(n) !== last) return line.slice(0, line.length - last.length) + longIf(n) + ' '; return null;
}
// ---------------------------------------------------------------- sorties « show »
const ifState = (S, n) => { const i = RT(S).ifs[n]; return i.shut ? ['administratively down', 'down'] : ifUp(S.L, S.rn, n) ? ['up', 'up'] : ['down', 'down']; };
function showBrief(S) {
  log(S.L, 'show', { d: S.rn, w: 'brief' }); const out = ['Interface              IP-Address      OK? Method Status                Protocol'];
  for (const [n, i] of Object.entries(RT(S).ifs)) { const st = ifState(S, n); out.push(pad(longIf(n), 23) + pad(i.ip || 'unassigned', 16) + 'YES ' + pad(i.ip ? 'manual' : 'unset', 7) + pad(st[0], 22) + st[1]); } return out.join('\n');
}
function showIpIf(S, a) {
  const p = ifArg(a), all = Object.keys(RT(S).ifs); if (a.length && (!p || !RT(S).ifs[p.ifn])) return INV;
  return (p ? [p.ifn] : all).map(n => { const i = RT(S).ifs[n], st = ifState(S, n); return `${longIf(n)} is ${st[0]}, line protocol is ${st[1]}\n` + (i.ip ? `  Internet address is ${i.ip}/${i.l}\n  Broadcast address is 255.255.255.255\n  Address determined by setup command\n  MTU is 1500 bytes\n  Helper address is not set\n  Directed broadcast forwarding is disabled\n  Proxy ARP is ${i.parp ? 'enabled' : 'disabled'}` : '  Internet protocol processing disabled'); }).join('\n');
}
function showIfs(S, a) {
  const p = ifArg(a), all = Object.keys(RT(S).ifs); if (a.length && (!p || !RT(S).ifs[p.ifn])) return INV;
  return (p ? [p.ifn] : all).map(n => { const i = RT(S).ifs[n], st = ifState(S, n), m = macIos(macOf(S.rn + n)); return `${longIf(n)} is ${st[0]}, line protocol is ${st[1]}\n  Hardware is ${/^Lo/.test(n) ? 'Loopback' : `${hw(RT(S))}, address is ${m} (bia ${m})`}\n${i.desc ? '  Description: ' + i.desc + '\n' : ''}${i.ip ? `  Internet address is ${i.ip}/${i.l}\n` : ''}  MTU 1500 bytes, BW 1000000 Kbit/sec, DLY 10 usec,\n     reliability 255/255, txload 1/255, rxload 1/255\n  Encapsulation ARPA, loopback not set\n  Full Duplex, 1000Mbps, link type is auto, media type is RJ45`; }).join('\n');
}
const CODES = `Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP
       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area
       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2
       E1 - OSPF external type 1, E2 - OSPF external type 2, m - OMP
       n - NAT, Ni - NAT inside, No - NAT outside, Nd - NAT DIA
       i - IS-IS, su - IS-IS summary, L1 - IS-IS level-1, L2 - IS-IS level-2
       ia - IS-IS inter area, * - candidate default, U - per-user static route
       + - replicated route, % - next hop override, p - overrides from PfR
`;
const classful = n => { const a = n >> 24n; return a < 128n ? 8 : a < 192n ? 16 : 24; };
function showRoute(S, a) {
  let R = rib(S.L, S.rn, 4); const full = R; const def = R.find(e => e.l === 0); log(S.L, 'show', { d: S.rn, w: 'route' });
  if (a.length) {
    const k = a[0].toLowerCase(), x = p4(a[0]);
    if (x != null) { let b = null; for (const e of R) if (e.l && inNet(4, x, e.p, e.l) && (!b || e.l > b.l)) b = e; if (!b) return '% Network not in table' + (def ? aide('aucune route précise : ce paquet suivrait la route par défaut.') : '');
      return `Routing entry for ${f4(b.p)}/${b.l}\n  Known via "${b.code === 'S' ? 'static' : 'connected'}", distance ${b.ad}, metric 0${b.code === 'S' ? '' : ' (connected, via interface)'}\n  Routing Descriptor Blocks:\n  * ${b.nh ? b.nh : 'directly connected, via ' + longIf(b.ifn)}\n      Route metric is 0, traffic share count is 1`; }
    if ('connected'.startsWith(k)) R = R.filter(e => e.code !== 'S'); else if ('static'.startsWith(k)) R = R.filter(e => e.code === 'S'); else return INV;
  }
  const out = [CODES, def ? `Gateway of last resort is ${def.nh || '0.0.0.0'} to network 0.0.0.0` : 'Gateway of last resort is not set', ''], gs = new Map();
  const tail = e => e.code !== 'S' || !e.nh ? `is directly connected, ${longIf(e.ifn)}` : `[${e.ad}/0] via ${e.nh}`;
  for (const e of R) { if (e.l === 0) { out.push(`S*    0.0.0.0/0 ${tail(e)}`); continue; } const cl = classful(e.p), k = net(4, e.p, cl) + '/' + cl; if (!gs.has(k)) gs.set(k, { p: net(4, e.p, cl), cl, r: [] }); gs.get(k).r.push(e); }
  for (const g of gs.values()) {
    const F = full.filter(e => e.l && net(4, e.p, g.cl) === g.p), ms = new Set(F.map(e => e.l)); if (g.r.length === 1 && g.r[0].l <= g.cl) { const e = g.r[0]; out.push(`${pad(e.code, 6)}${f4(e.p)}/${e.l} ${tail(e)}`); continue; }
    out.push(ms.size > 1 ? `      ${f4(g.p)}/${g.cl} is variably subnetted, ${F.length} subnets, ${ms.size} masks` : `      ${f4(g.p)}/${[...ms][0]} is subnetted, ${F.length} subnets`);
    for (const e of g.r) out.push(`${pad(e.code, 9)}${f4(e.p)}${ms.size > 1 ? '/' + e.l : ''} ${tail(e)}`);
  }
  return out.join('\n');
}
function showRoute6(S) {
  if (!RT(S).v6r) log(S.L, 'show', { d: S.rn, w: 'route6-off' }); const R = rib(S.L, S.rn, 6); log(S.L, 'show', { d: S.rn, w: 'route6' });
  const out = [`IPv6 Routing Table - default - ${R.length + 1} entries`, 'Codes: C - Connected, L - Local, S - Static, U - Per-user Static route', '       B - BGP, R - RIP, H - NHRP, I1 - ISIS L1', '       O - OSPF Intra, OI - OSPF Inter, OE1 - OSPF ext 1, OE2 - OSPF ext 2'];
  for (const e of R) out.push(`${pad(e.code, 4)}${UP6(f6(e.p))}/${e.l} [${e.ad}/0]`, `     via ${e.code === 'S' ? (e.nh ? UP6(e.nh) : longIf(e.ifn) + ', directly connected') : longIf(e.ifn) + (e.code === 'L' ? ', receive' : ', directly connected')}`);
  out.push('L   FF00::/8 [0/0]', '     via Null0, receive'); return out.join('\n');
}
function showArp(S) {
  const out = ['Protocol  Address          Age (min)  Hardware Addr   Type   Interface'];
  for (const [n, i] of Object.entries(RT(S).ifs)) { if (!i.ip || !ifUp(S.L, S.rn, n)) continue; const row = (ip, age, m) => out.push(`Internet  ${pad(ip, 16)} ${lpad(age, 8)}   ${macIos(m)}  ARPA   ${longIf(n)}`); row(i.ip, '-', macOf(S.rn + n));
    const s = segOf(S.L, S.rn, n); if (s) for (const e of s.ends.map(endOf)) { if (e.d === S.rn) continue; const o = dev(S.L, e.d); for (const x of addrs(S.L, e.d, 4)) if (x.ifn === e.i && inNet(4, x.n, p4(i.ip), i.l)) row(f4(x.n), String(hash(f4(x.n)) % 90), o.kind === 'rt' ? macOf(e.d + e.i) : o.mac); } }
  return out.join('\n');
}
const nameOr = (L, s) => pa(s || '') ? s : dnsLookup(L, s || '');
function iosPing(S, a) {
  a = a.filter(x => !/^ipv?6?$/i.test(x)); if (!a.length) return INC; const t = pa(a[0]); if (!t) return '% Unrecognized host or address, or protocol not running.' + aide('écris une adresse IP. Ce routeur n\'utilise pas de serveur DNS.');
  let src = null; const k = a.findIndex(x => /^so/i.test(x)); if (k > 0) { const p = ifArg(a.slice(k + 1)); const x = p ? RT(S).ifs[p.ifn] : null; src = x ? (t.f === 4 ? x.ip : (x.v6[0] || {}).a) : pa(a[k + 1] || '') ? a[k + 1] : null; if (!src) return '% Invalid source'; }
  const r = ping(S.L, S.rn, a[0], src), ok = r.r === 'ok', u = r.r === 'distant'; log(S.L, 'ping', { d: S.rn, dst: fa(t.f, t.n), ok });
  return `Type escape sequence to abort.\nSending 5, 100-byte ICMP Echos to ${t.f === 6 ? UP6(f6(t.n)) : f4(t.n)}, timeout is 2 seconds:${src ? '\nPacket sent with a source address of ' + UP6(src) : ''}\n${ok ? '!!!!!' : u ? 'U.U.U' : '.....'}\nSuccess rate is ${ok ? 100 : 0} percent (${ok ? 5 : 0}/5)${ok ? ', round-trip min/avg/max = 1/1/2 ms' : ''}` + (ok ? '' : aide(why(S.L, S.rn, r)));
}
function iosTrace(S, a) {
  const t = pa(a[0] || ''); if (!t) return a.length ? '% Unrecognized host or address.' : INC; const g = path(S.L, S.rn, t.f, t.n), up = x => t.f === 6 ? UP6(f6(x)) : f4(x);
  const out = ['Type escape sequence to abort.', `Tracing the route to ${up(t.n)}`]; if (t.f === 4) out.push('VRF info: (vrf in name/id, vrf out name/id)'); log(S.L, 'trace', { d: S.rn, dst: fa(t.f, t.n), ok: g.ok });
  g.hops.slice(0, 8).forEach((h, i) => out.push(`  ${i + 1} ${up(h.d === g.at && g.ok ? t.n : h.a)} ${i + 1} msec ${i + 1} msec ${i + 2} msec`)); if (!g.ok) out.push(`  ${g.hops.length + 1}  *  *  *`); return out.join('\n') + (g.ok ? '' : aide(why(S.L, S.rn, ping(S.L, S.rn, fa(t.f, t.n)))));
}
// Explication en français d'un échec de ping, sans donner la réponse : quel appareil a renoncé, et à quelle étape
function why(L, src, r) {
  const at = r.by, me = at === src;
  if (r.r === 'route') return dev(L, src).kind === 'rt' ? 'ce routeur n\'a aucune route vers cette destination. Regarde show ip route.' : 'ce poste ne sait pas par où sortir : la destination est hors de son réseau et il n\'a pas de passerelle utilisable.';
  if (r.r === 'arp') return `personne ne répond à l'adresse ${fa(r.f, r.nh)} sur le réseau local de ${src}. Adresse fausse, appareil éteint, ou masque trompeur ?`;
  if (r.r === 'distant') return `${at} a reçu le paquet mais n'a aucune route vers cette destination.`;
  if (r.r === 'boucle') return 'le paquet tourne en rond entre deux routeurs : leurs routes se renvoient la balle.';
  if (r.retour) return `le paquet est bien arrivé, mais la réponse n'est pas revenue : elle s'est perdue sur ${at}. Vérifie la route du retour.`;
  return `le paquet s'est perdu après ${me ? 'ton appareil' : at}.`;
}
Object.assign(B, { iosSession, iosExec, iosPrompt, iosHelp, iosComplete, cfgLines, longIf, normIf, saveCfg, why, stamp });

// ================================================================ 5. poste Windows 11 : invite de commandes
const PC = S => S.L.D.devs[S.rn];
const dot = (k, v) => '   ' + k + v;
const LBL = { sfx: 'Suffixe DNS propre à la connexion. . . : ', desc: 'Description. . . . . . . . . . . . . . : ', mac: 'Adresse physique . . . . . . . . . . . : ', dhcp: 'DHCP activé. . . . . . . . . . . . . . : ', ac: 'Configuration automatique activée. . . : ', ll: 'Adresse IPv6 de liaison locale. . . . .: ', v6: 'Adresse IPv6. . . . . . . . . . . . . .: ', v4: 'Adresse IPv4. . . . . . . . . . . . . .: ', a4: "Adresse d'autoconfiguration IPv4 . . . : ", m: 'Masque de sous-réseau. . . . . . . . . : ', g: 'Passerelle par défaut. . . . . . . . . : ', ds: 'Serveur DHCP . . . . . . . . . . . . . : ', dns: 'Serveurs DNS. . .  . . . . . . . . . . : ', nb: 'NetBIOS sur Tcpip. . . . . . . . . . . : ' };
const cont = ' '.repeat(LBL.g.length + 3);
function winSession(L, rn) { return { L, rn, kind: 'win', noHelpKey: true, pending: null, hist: [], mode: 'priv' }; }
const winPrompt = () => 'C:\\Windows\\System32>';
function ipconfig(S, all) {
  const d = PC(S), e = eff(S.L, S.rn), e6 = eff6(S.L, S.rn), o = ['', 'Configuration IP de Windows', '']; log(S.L, 'ipconfig', { d: S.rn, all: !!all });
  if (all) o.push(`   Nom de l'hôte . . . . . . . . . . : ${S.rn}`, '   Suffixe DNS principal . . . . . . : aurora.local', '   Type de noeud. . . . . . . . . .  : Hybride', '   Routage IP activé . . . . . . . . : Non', '   Proxy WINS activé . . . . . . . . : Non', '   Liste de recherche du suffixe DNS.: aurora.local', '');
  else o.push(''); o.push(`Carte Ethernet ${d.nic} :`, '', dot(LBL.sfx, e.src === 'dhcp' ? 'aurora.local' : ''));
  if (all) o.push(dot(LBL.desc, 'Intel(R) Ethernet Connection (17) I219-LM'), dot(LBL.mac, macWin(d.mac)), dot(LBL.dhcp, d.dhcp ? 'Oui' : 'Non'), dot(LBL.ac, 'Oui'));
  for (const a of e6.addrs) o.push(dot(LBL.v6, a.a + (all ? '(préféré)' : ''))); if (e6.ll) o.push(dot(LBL.ll, e6.ll + '%12' + (all ? '(préféré)' : '')));
  if (e.src === 'double') { if (all) o.push(dot(LBL.v4, e.want + '(en double)')); o.push(dot(LBL.a4, e.ip + (all ? '(préféré)' : ''))); }
  else if (e.ip) o.push(dot(e.src === 'auto' ? LBL.a4 : LBL.v4, e.ip + (all ? '(préféré)' : ''))); if (e.ip) o.push(dot(LBL.m, m4(e.l)));
  const g = [...e6.gws.map(x => x + '%12'), ...(e.gw ? [e.gw] : [])]; o.push(dot(LBL.g, g[0] || '')); g.slice(1).forEach(x => o.push(cont + x));
  if (all) { if (e.src === 'dhcp') o.push(dot(LBL.ds, e.server || e.gw)); if (e.dns.length) { o.push(dot(LBL.dns, e.dns[0])); e.dns.slice(1).forEach(x => o.push(cont + x)); } o.push(dot(LBL.nb, 'Activé')); }
  const t = e.src === 'double' ? aide(`l'adresse ${e.want} est déjà utilisée par un autre appareil (${e.other}). Windows ne l'utilise pas et se rabat sur une adresse de secours.`) : e.src === 'auto' && e.ip ? aide('une adresse en 169.254 veut dire : aucun serveur DHCP n\'a répondu.') : '';
  return o.join('\n') + '\n' + t;
}
const badHost = h => `La requête Ping n'a pas pu trouver l'hôte ${h}. Vérifiez le nom et essayez à nouveau.`;
function target(S, h) { // nom → adresse, seulement si un serveur DNS répond
  if (pa(h)) return { n: h }; if (/^localhost$/i.test(h)) return { n: '::1' }; const a = dnsLookup(S.L, h); if (!a) return null;
  return eff(S.L, S.rn).dns.some(x => reach(S.L, S.rn, x)) ? { n: a, name: /\./.test(h) ? h : h + '.aurora.local' } : null;
}
function winPing(S, a) {
  let n = 4, h = null; for (let i = 0; i < a.length; i++) { if (/^[-/]n$/i.test(a[i])) { n = Math.max(1, Math.min(10, +a[++i] || 4)); } else if (/^[-/]t$/i.test(a[i])) n = 6; else if (/^[-/](4|6|a)$/i.test(a[i])) continue; else if (/^[-/]/.test(a[i])) return `Option ${a[i]} incorrecte.\n` + PINGH; else h = a[i]; }
  if (!h) return PINGH; const t = target(S, h); if (!t) return badHost(h) + aide(/^[\d.]+$/.test(h) ? 'une adresse IPv4 compte quatre nombres de 0 à 255.' : 'le nom n\'est pas traduit en adresse : essaie avec l\'adresse IP pour savoir si le réseau marche.');
  const L = S.L, r = ping(L, S.rn, t.n), x = pa(t.n), d = fa(x.f, x.n), ok = r.r === 'ok'; log(L, 'ping', { d: S.rn, dst: d, ok, r: r.r, nom: t.name || null });
  const me = x.f === 4 ? eff(L, S.rn).ip : null, dd = ok && !r.self ? r.go.at : null, ttl = r.self ? 128 : dd ? (dev(L, dd).kind === 'rt' ? 255 : 128) - Math.max(0, r.back.length - 1) : 0;
  const o = ['', `Envoi d'une requête 'Ping'  ${t.name ? t.name + ' [' + d + ']' : d} avec 32 octets de données :`]; let got = 0;
  const ms = [1, 0, 1, 0, 1, 0, 0, 1, 0, 1].map(v => r.hops && r.hops.length > 2 ? v + 7 : v);
  for (let i = 0; i < n; i++) {
    if (ok) { got++; o.push(x.f === 6 ? `Réponse de ${d} : ${ms[i] ? 'temps=' + ms[i] : 'temps<1'}${ms[i] ? ' ' : ''}ms` : `Réponse de ${d} : octets=32 temps${ms[i] ? '=' + ms[i] + ' ' : '<1'}ms TTL=${ttl}`); }
    else if (r.r === 'route') o.push('PING : échec de la transmission. Défaillance générale.');
    else if (r.r === 'arp') { got++; o.push(`Réponse de ${me} : Impossible de joindre l'hôte de destination.`); }
    else if (r.r === 'distant') { got++; o.push(`Réponse de ${fa(x.f, r.go.hops[r.go.hops.length - 1].a)} : Impossible de joindre l'hôte de destination.`); }
    else if (r.r === 'boucle') { got++; o.push(`Réponse de ${fa(x.f, r.go.hops[r.go.hops.length - 1].a)} : Durée de vie TTL expirée lors du transit.`); }
    else o.push("Délai d'attente de la demande dépassé.");
  }
  o.push('', `Statistiques Ping pour ${d}:`, `    Paquets : envoyés = ${n}, reçus = ${got}, perdus = ${n - got} (perte ${Math.round(100 * (n - got) / n)}%),`);
  if (ok) { const u = ms.slice(0, n), mn = Math.min(...u), mx = Math.max(...u); o.push('Durée approximative des boucles en millisecondes :', `    Minimum = ${mn}ms, Maximum = ${mx}ms, Moyenne = ${Math.floor(u.reduce((p, q) => p + q, 0) / n)}ms`); }
  return o.join('\n') + (ok ? '' : aide(why(L, S.rn, r)));
}
const PINGH = "\nUtilisation : ping [-t] [-a] [-n échos] [-4] [-6] nom_cible\n\nOptions :\n    -t             Effectue un test ping sur l'hôte spécifié jusqu'à son arrêt.\n    -a             Résout les adresses en noms d'hôtes.\n    -n échos       Nombre de demandes d'écho à envoyer.\n    -4             Force l'utilisation d'IPv4.\n    -6             Force l'utilisation d'IPv6.\n";
function tracert(S, a) {
  const h = a.filter(x => !/^[-/]/.test(x))[0]; if (!h) return '\nUtilisation : tracert [-d] [-h SautsMaxi] NomCible\n'; const t = target(S, h); if (!t) return `Impossible de résoudre le nom du système cible ${h}.`;
  const L = S.L, x = pa(t.n), d = fa(x.f, x.n), g = path(L, S.rn, x.f, x.n), p = ping(L, S.rn, t.n), o = ['', `Détermination de l'itinéraire vers ${t.name ? t.name + ' [' + d + ']' : d} avec un maximum de 30 sauts.`, '']; log(L, 'trace', { d: S.rn, dst: d, ok: p.r === 'ok', n: g.hops.length });
  const c = (i, s) => `${lpad(i, 3)} ${s}`; let i = 0;
  if (p.r === 'route') return o.join('\n') + '\n' + c(1, '    Défaillance générale.') + '\n\nItinéraire déterminé.' + aide(why(L, S.rn, p));
  if (p.r === 'arp') return o.join('\n') + '\n' + c(1, ` ${eff(L, S.rn).ip}  rapports : Impossible de joindre l'hôte de destination.`) + '\n\nItinéraire déterminé.' + aide(why(L, S.rn, p));
  const lost = () => o.push(c(++i, '    *        *        *     Délai d\'attente de la demande dépassé.'));
  for (const q of g.hops.slice(0, 8)) { const back = ping(L, S.rn, fa(x.f, q.a)).r === 'ok', end = g.ok && q === g.hops[g.hops.length - 1]; if (!back) { lost(); continue; } const m = i > 1 ? `${lpad(6 + i, 5)} ms ${lpad(7 + i, 5)} ms ${lpad(6 + i, 5)} ms ` : '   <1 ms    <1 ms    <1 ms '; o.push(c(++i, `${m} ${fa(x.f, end ? x.n : q.a)}`)); }
  if (p.r === 'distant') o.push(c(++i, ` ${fa(x.f, g.hops[g.hops.length - 1].a)}  rapports : Impossible de joindre l'hôte de destination.`)); else if (p.r !== 'ok') { lost(); lost(); o.push('^C'); return o.join('\n') + aide(why(L, S.rn, p) + ' (Le simulateur a coupé après deux lignes perdues ; en vrai, tu ferais Ctrl+C.)'); }
  return o.join('\n') + '\n\nItinéraire déterminé.' + (p.r === 'ok' ? '' : aide(why(L, S.rn, p)));
}
function arpA(S) {
  const e = eff(S.L, S.rn), s = segOf(S.L, S.rn); log(S.L, 'arp', { d: S.rn }); if (!e.ip || !s) return 'Aucune entrée ARP trouvée.';
  const o = ['', `Interface : ${e.ip} --- 0xc`, '  Adresse Internet      Adresse physique      Type'], row = (i, m, t) => o.push(`  ${pad(i, 22)}${pad(m, 22)}${t}`);
  for (const q of s.ends.map(endOf)) if (q.d !== S.rn) for (const x of addrs(S.L, q.d, 4)) if (x.ifn === q.i && inNet(4, x.n, p4(e.ip), e.l)) row(f4(x.n), macWin(q.i ? macOf(q.d + q.i) : dev(S.L, q.d).mac), 'dynamique');
  row(info(e.ip, e.l).bcast, 'ff-ff-ff-ff-ff-ff', 'statique'); row('224.0.0.22', '01-00-5e-00-00-16', 'statique'); return o.join('\n');
}
function routePrint(S, a) {
  const e = eff(S.L, S.rn), e6 = eff6(S.L, S.rn), d = PC(S), bar = '='.repeat(75), only = a.find(x => /^-[46]$/.test(x)); log(S.L, 'route', { d: S.rn });
  const o = [bar, "Liste d'Interfaces", ` 12...${macWin(d.mac).toLowerCase().replace(/-/g, ' ')} ......Intel(R) Ethernet Connection (17) I219-LM`, '  1...........................Software Loopback Interface 1', bar];
  const r = (p, m, g, i, k) => o.push(lpad(p, 17) + lpad(m, 17) + lpad(g, 17) + lpad(i, 16) + lpad(k, 7));
  if (only !== '-6') {
    o.push('', 'IPv4 Table de routage', bar, 'Itinéraires actifs :', 'Destination réseau    Masque réseau  Adr. passerelle   Adr. interface Métrique');
    if (e.gw) r('0.0.0.0', '0.0.0.0', e.gw, e.ip, 281); const RR = [];
    for (const x of d.rt || []) RR.push([x.p, m4(x.l), x.gw, e.ip, 26]); if (e.ip) { const k = info(e.ip, e.l); RR.push([k.net, k.mask, 'On-link', e.ip, 281], [e.ip, m4(32), 'On-link', e.ip, 281], [k.bcast, m4(32), 'On-link', e.ip, 281]); }
    RR.push(['127.0.0.0', '255.0.0.0', 'On-link', '127.0.0.1', 331], ['127.0.0.1', m4(32), 'On-link', '127.0.0.1', 331], ['224.0.0.0', '240.0.0.0', 'On-link', e.ip || '127.0.0.1', 281]); RR.sort((x, y) => p4(x[0]) < p4(y[0]) ? -1 : 1).forEach(x => r(...x));
    const ps = [...(!d.dhcp && d.gw ? [{ p: '0.0.0.0', l: 0, gw: d.gw }] : []), ...(d.rt || []).filter(x => x.keep)]; o.push(bar, 'Itinéraires persistants :'); if (!ps.length) o.push('  Aucun'); else { o.push('  Adresse réseau    Masque réseau  Adresse passerelle Métrique'); ps.forEach(x => o.push(lpad(x.p, 16) + lpad(m4(x.l), 17) + lpad(x.gw, 17) + lpad(x.l ? 1 : 'Par défaut', 11))); } o.push(bar);
  }
  if (only !== '-4') { o.push('', 'IPv6 Table de routage', bar, 'Itinéraires actifs :', ' If Metric Network Destination      Gateway'); const s = (n, m, p, g) => o.push(lpad(n, 3) + lpad(m, 7) + ' ' + pad(p, 25) + g); if (e6.addrs.length) e6.gws.forEach(g => s(12, 281, '::/0', g)); s(1, 331, '::1/128', 'On-link'); e6.addrs.forEach(x => { s(12, 281, f6(net(6, p6(x.a), x.l)) + '/' + x.l, 'On-link'); }); if (e6.ll) s(12, 281, 'fe80::/64', 'On-link'); o.push(bar, 'Itinéraires persistants :', '  Aucun'); }
  return o.join('\n');
}
function routeCmd(S, a) {
  const keep = a.some(x => /^-p$/i.test(x)); a = a.filter(x => !/^-p$/i.test(x)); const k = (a[0] || '').toLowerCase(), d = PC(S);
  if (k === 'print' || /^-[46]$/.test(k)) return routePrint(S, a);
  if (k === 'add') { const m = a.findIndex(x => /^mask$/i.test(x)), l = m > 0 ? mlen(a[m + 1]) : 32, gw = a[m > 0 ? m + 2 : 2]; if (p4(a[1]) == null || l == null || p4(gw) == null) return "L'ajout de l'itinéraire a échoué : Paramètre incorrect."; if (net(4, p4(a[1]), l) !== p4(a[1])) return "L'ajout de l'itinéraire a échoué : Le paramètre de masque spécifié est incorrect. (Destination & Masque) != Destination"; d.rt = (d.rt || []).filter(x => !(x.p === a[1] && x.l === l)); d.rt.push({ p: a[1], l, gw, keep }); return ' OK!'; }
  if (k === 'delete') { const n = (d.rt || []).length; d.rt = (d.rt || []).filter(x => x.p !== a[1]); if (a[1] === '0.0.0.0' && d.gw) { d.gw = null; return ' OK!'; } return n === d.rt.length ? "La suppression de l'itinéraire a échoué : Élément introuvable." : ' OK!'; }
  return '\nManipule les tables de routage du réseau.\n\nROUTE [-f] [-p] [-4|-6] commande [destination] [MASK masque_réseau] [passerelle]\n\n  commande    PRINT     Affiche un itinéraire\n              ADD       Ajoute un itinéraire\n              DELETE    Supprime un itinéraire\n';
}
const splitWin = s => { const o = []; let c = '', q = false, any = false; for (const ch of s) { if (ch === '"') { q = !q; any = true; } else if (/\s/.test(ch) && !q) { if (c || any) o.push(c); c = ''; any = false; } else c += ch; } if (c || any) o.push(c); return o; };
function netsh(S, a) {
  const d = PC(S), w = a.map(x => x.toLowerCase()); const bad = 'La syntaxe du nom de fichier, de répertoire ou de volume est incorrecte.\n';
  if (!w.length) return 'Le mode interactif de netsh n\'est pas simulé : tape la commande complète sur une ligne.';
  if (!/^int/.test(w[0]) || !/^(ip|ipv4|ipv6)$/.test(w[1] || '')) return `La commande suivante est introuvable : ${a.join(' ')}.` + aide('le début attendu est : netsh interface ipv4 …');
  const v = w[1] === 'ipv6' ? 6 : 4, act = w[2] || '', what = w[3] || '', rest = a.slice(4), kv = {}, pos = [];
  for (const x of rest) { const m = /^(name|source|address|addr|mask|gateway|gwmetric|register|validate|index)=(.*)$/i.exec(x); if (m) kv[m[1].toLowerCase()] = m[2]; else pos.push(x); }
  const e = eff(S.L, S.rn);
  if (act === 'show') {
    if (/^int/.test(what)) return `\nIdx     Mét         MTU          État                Nom\n---  ----------  ----------  ------------  ---------------------------\n  1          75  4294967295  connected     Loopback Pseudo-Interface 1\n 12          25        1500  connected     ${d.nic}\n`;
    if (v === 4 && /^(conf|addr)/.test(what)) return `\nConfiguration pour l'interface « ${d.nic} »\n    DHCP activé :                         ${d.dhcp ? 'Oui' : 'Non'}\n` + (e.ip ? `    Adresse IP :                           ${e.ip}\n    Préfixe de sous-réseau :               ${info(e.ip, e.l).net}/${e.l} (masque ${m4(e.l)})\n` : '') + (e.gw ? `    Passerelle par défaut :                ${e.gw}\n    Métrique de passerelle :               256\n` : '') + `    MétriqueInterface :                    25\n` + (/^conf/.test(what) && e.dns.length ? `    Serveurs DNS configurés statiquement : ${e.dns.join('\n' + ' '.repeat(43))}\n` : '');
    if (v === 4 && /^dns/.test(what)) return `\nConfiguration pour l'interface « ${d.nic} »\n    ` + (d.dhcp ? `Serveurs DNS configurés via DHCP :      ${e.dns.join(', ') || 'Aucun'}` : `Serveurs DNS configurés statiquement : ${e.dns.join('\n' + ' '.repeat(43)) || 'Aucun'}`) + '\n    Enregistrer avec le suffixe :          Principale uniquement\n';
    if (v === 4 && /^route/.test(what)) { const q = e.ip ? info(e.ip, e.l) : null, row = (p, l, g) => `Non      Manuel    ${lpad(l ? 256 : 256, 3)}  ${pad(p + '/' + l, 24)} 12  ${g}`; return '\nPublier  Type      Mét  Préfixe                  Idx  Nom passerelle/interface\n-------  --------  ---  ------------------------  ---  ------------------------\n' + [e.gw ? row('0.0.0.0', 0, e.gw) : null, q ? row(q.net, e.l, d.nic) : null, q ? row(e.ip, 32, d.nic) : null, q ? row(q.bcast, 32, d.nic) : null, ...(d.rt || []).map(x => row(x.p, x.l, x.gw))].filter(Boolean).join('\n') + '\n'; }
    if (v === 6 && /^addr/.test(what)) { const q = eff6(S.L, S.rn); return `\nInterface 12 : ${d.nic}\n\nType adr.  État DAD    Vie valide Vie préf.  Adresse\n---------  ----------- ---------- ---------- ------------------------\n` + q.addrs.map(x => `${pad(x.src === 'fixe' ? 'Manuel' : 'Public', 11)}Préféré      infinite   infinite  ${x.a}`).concat(q.ll ? [`Autre      Préféré      infinite   infinite  ${q.ll}%12`] : []).join('\n') + '\n'; }
    return `La commande suivante est introuvable : netsh ${a.join(' ')}.`;
  }
  const nic = kv.name != null ? kv.name : pos.shift(); if (nic == null) return 'La commande n\'est pas complète.' + aide('indique la carte réseau : name="Ethernet".');
  if (nic.toLowerCase() !== d.nic.toLowerCase() && nic !== '12') return bad + aide(`aucune carte ne s'appelle « ${nic} ». Ici, c'est « ${d.nic} » (voir ipconfig).`);
  if (v === 4 && act === 'set' && /^addr/.test(what)) {
    let src = kv.source || pos[0]; if (src && /^(static|dhcp)$/i.test(src)) { if (!kv.source) pos.shift(); } else src = 'static';
    if (/^dhcp$/i.test(src)) { if (d.dhcp && !d.released) return 'DHCP est déjà activé sur cette interface.\n'; setHost(S.L, S.rn, { dhcp: true }); return ''; }
    let ip = kv.address || kv.addr || pos.shift(), mk = kv.mask || pos.shift(), gw = kv.gateway || pos.shift(), l; if (!ip) return 'La commande n\'est pas complète.' + aide('il manque l\'adresse, le masque et la passerelle.');
    const c = /^(.+)\/(\d+)$/.exec(ip); if (c) { ip = c[1]; l = +c[2]; if (mk && !gw && mlen(mk) == null) { gw = mk; mk = null; } } else l = mk ? mlen(mk) : null; if (gw && /^none$/i.test(gw)) gw = null;
    if (l == null && !mk && p4(ip) != null) l = classful(p4(ip));
    const k = checkHost(ip, l);
    if (k) return k === 'masque' ? `Paramètre de masque (${mk}) non valide. Il doit s'agir d'un masque de sous-réseau IPv4 valide.\n` + aide('un masque ne contient que 255, 254, 252, 248, 240, 224, 192, 128 ou 0, et jamais un nombre plus grand après un plus petit.') : `Paramètre d'adresse (${ip}) non valide. Il doit s'agir d'une adresse IPv4 valide.\n` + aide({ adresse: 'quatre nombres de 0 à 255, séparés par des points.', interdite: 'cette plage n\'est pas utilisable pour une machine.', reseau: `avec ce masque, ${ip} est le nom du réseau lui-même : aucune machine ne peut la porter.`, diffusion: `avec ce masque, ${ip} est l'adresse de diffusion (« tout le monde ») : aucune machine ne peut la porter.` }[k]);
    if (gw && p4(gw) == null) return `Paramètre de passerelle (${gw}) non valide. Il doit s'agir d'une adresse IPv4 valide.\n`;
    setHost(S.L, S.rn, { ip: f4(p4(ip)), l, gw: gw ? f4(p4(gw)) : null }); const n = eff(S.L, S.rn);
    return n.src === 'double' ? '\n' + aide(`Windows signale un conflit d'adresses IP : ${n.want} est déjà utilisée sur ce réseau. Vérifie avec ipconfig /all.`) : gw && !inNet(4, p4(gw), p4(ip), l) ? '\n' + aide('Windows accepte, mais la passerelle n\'est pas dans le réseau du poste : il ne pourra pas l\'atteindre.') : '\n';
  }
  if (v === 4 && /^(set|add)$/.test(act) && /^dns/.test(what)) { let src = kv.source || pos[0]; if (src && /^(static|dhcp)$/i.test(src)) { if (!kv.source) pos.shift(); } if (/^dhcp$/i.test(src || '')) { d.dns = []; return '\n'; } const ip = kv.address || pos.shift(); if (p4(ip) == null) return `Paramètre d'adresse (${ip || ''}) non valide. Il doit s'agir d'une adresse IPv4 valide.\n`; d.dns = act === 'add' ? [...d.dns.filter(x => x !== ip), ip] : [ip]; return '\n'; }
  if (v === 6 && /^(set|add)$/.test(act) && /^addr/.test(what)) { const c = cidr(kv.address || pos[0] || '') || (p6(kv.address || pos[0] || '') != null ? { f: 6, n: p6(kv.address || pos[0]), l: 64 } : null); if (!c || c.f !== 6) return "Paramètre d'adresse non valide. Il doit s'agir d'une adresse IPv6 valide.\n"; d.v6 = (d.v6 || []).filter(x => x.a !== f6(c.n)).concat({ a: f6(c.n), l: c.l }); return '\n'; }
  return `La commande suivante est introuvable : netsh ${a.join(' ')}.`;
}
function nslookup(S, a) {
  if (!a[0]) return 'Le mode interactif de nslookup n\'est pas simulé : écris nslookup suivi d\'un nom.'; const e = eff(S.L, S.rn), srv = e.dns.find(x => reach(S.L, S.rn, x)); log(S.L, 'ns', { d: S.rn, q: a[0], ok: !!srv });
  if (!srv) return `DNS request timed out.\n    timeout was 2 seconds.\nServeur :   UnKnown\nAddress:  ${e.dns[0] || '::1'}\n\nDNS request timed out.\n    timeout was 2 seconds.\n*** Le délai de la requête à UnKnown est dépassé.` + aide('le serveur DNS ne répond pas. Teste d\'abord le chemin vers lui avec ping.');
  const n = Object.keys(S.L.D.dns).find(k => S.L.D.dns[k] === srv) || 'UnKnown', r = dnsLookup(S.L, a[0]); const full = /\./.test(a[0]) ? a[0] : a[0] + '.aurora.local';
  return `Serveur :   ${n}\nAddress:  ${srv}\n\n` + (r ? `Nom :    ${full}\nAddress:  ${r}\n` : `*** ${n} ne parvient pas à trouver ${a[0]} : Non-existent domain`);
}
const WCMD = {
  ipconfig: (S, a) => { const k = (a[0] || '').toLowerCase().replace('-', '/'), d = PC(S); if (!k) return ipconfig(S); if (k === '/all') return ipconfig(S, true); if (k === '/flushdns') return '\nConfiguration IP de Windows\n\nCache de résolution DNS vidé.'; if (k === '/release' || k === '/renew') { if (!d.dhcp) return '\nConfiguration IP de Windows\n\nL\'opération a échoué car aucune carte n\'est dans l\'état autorisé pour cette\nopération.' + aide('ce poste a une adresse fixe : il n\'y a pas de bail DHCP à rendre ou à renouveler.'); d.released = k === '/release'; return ipconfig(S); } return `\nErreur : ligne de commande non reconnue ou incomplète.\n\nUTILISATION :\n    ipconfig [/all | /renew | /release | /flushdns]\n`; },
  ping: winPing, tracert, arp: (S, a) => /^[-/]a$/i.test(a[0] || '') ? arpA(S) : /^[-/]d$/i.test(a[0] || '') ? '' : "\nAffiche et modifie les tables de traduction d'adresses IP en adresses physiques\nutilisées par le protocole de résolution d'adresses ARP.\n\nARP -a [adr_inet]\nARP -d adr_inet", route: routeCmd, netsh, nslookup,
  hostname: S => S.rn, whoami: () => 'aurora\\adm-alternance', ver: () => '\nMicrosoft Windows [version 10.0.26200.7462]', cls: () => ({ clear: true }), echo: (S, a) => a.join(' ') || 'Commande ECHO activée.',
  getmac: S => `\nAdresse physique    Nom du transport\n=================== ==========================================================\n${macWin(PC(S).mac)}   \\Device\\Tcpip_{7B1C0E52-3A4D-4F0B-9E57-2D9A1C60F1B4}`,
  exit: () => '[Aide] garde cette fenêtre ouverte : tu en as besoin pour la mission.',
  help: () => 'Pour plus d\'informations sur une commande spécifique, entrez son nom suivi de /?.\n\nARP            Affiche les adresses physiques connues du poste.\nCLS            Efface l\'écran.\nGETMAC         Affiche l\'adresse physique de la carte réseau.\nHOSTNAME       Affiche le nom du poste.\nIPCONFIG       Affiche la configuration IP (/all pour tout voir).\nNETSH          Lit et change la configuration réseau.\nNSLOOKUP       Interroge le serveur DNS.\nPING           Teste si une adresse répond.\nROUTE          Affiche ou change la table de routage (ROUTE PRINT).\nTRACERT        Affiche les routeurs traversés.\n[Aide] cette liste est réduite aux commandes de ce cours.',
};
const WHELP = { netsh: '\nLire :     netsh interface ipv4 show config\nChanger :  netsh interface ipv4 set address name="Ethernet" static ADRESSE MASQUE PASSERELLE\nRevenir :  netsh interface ipv4 set address name="Ethernet" source=dhcp\nDNS :      netsh interface ipv4 set dnsservers name="Ethernet" static ADRESSE\n[Aide] résumé propre au simulateur.', ping: PINGH };
function winExec(S, line) {
  const raw = line.trim(); if (!raw) return { out: '' }; const [c0, ...ps] = raw.split('|'), t = splitWin(c0.trim()), k = t[0].toLowerCase().replace(/\.exe$/, ''), f = WCMD[k]; S.hist.push(raw); log(S.L, 'cmd', { d: S.rn, c: raw.toLowerCase() });
  if (!f) return { out: `'${t[0]}' n'est pas reconnu en tant que commande interne\nou externe, un programme exécutable ou un fichier de commandes.` + aide(/^(show|enable|configure|interface)$/i.test(k) ? 'c\'est une commande de routeur. Ici, tu es sur un poste Windows : change d\'onglet.' : 'vérifie l\'orthographe. La commande help donne la liste utile.') };
  if (t.includes('/?')) return { out: WHELP[k] || (k === 'route' ? routeCmd(S, []) : k === 'ipconfig' ? WCMD.ipconfig(S, ['?']) : WCMD.help()) };
  let o = f(S, t.slice(1)); if (o && o.clear) return o; o = o || '';
  for (const p of ps) { const q = splitWin(p.trim()); if (/^find(str)?$/i.test(q[0] || '')) { const i = /find/i.test(q[0]) && q.some(x => /^\/i$/i.test(x)), x = q.slice(1).filter(y => !/^\//.test(y)).join(' '); o = o.split('\n').filter(l => i ? l.toLowerCase().includes(x.toLowerCase()) : l.includes(x)).join('\n'); } }
  return { out: o };
}
function winComplete(S, line) {
  const t = line.split(/\s+/), last = t[t.length - 1]; if (!last) return null; const first = (t[0] || '').toLowerCase();
  const pool = t.length === 1 ? Object.keys(WCMD) : first === 'netsh' ? [['interface'], ['ipv4', 'ipv6'], ['show', 'set'], ['config', 'address', 'addresses', 'interfaces', 'dnsservers'], ['name="Ethernet"'], ['static', 'source=dhcp']][t.length - 2] || [] : first === 'ipconfig' ? ['/all', '/release', '/renew', '/flushdns'] : first === 'route' ? ['print', 'add', 'delete'] : [];
  const h = pool.filter(x => x.toLowerCase().startsWith(last.toLowerCase())); return h.length === 1 ? line.slice(0, line.length - last.length) + h[0] + ' ' : null;
}
Object.assign(B, { winSession, winExec, winPrompt, winComplete, ipconfig, routePrint });
if (typeof module !== 'undefined') module.exports = B;
})(typeof window !== 'undefined' ? window : globalThis);

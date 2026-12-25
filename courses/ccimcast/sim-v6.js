/* Uptime — cours CCIE Multicast : tout ce qui est propre à IPv6 dans le modèle.
   Adresses (chaînes de 32 chiffres hexadécimaux), OSPFv3 et statiques, voisins PIMv6 et DR, MLD, RP (embedded, BSR, statique), SSM par défaut,
   anycast-RP PIM (RFC 4610), frontière de portée, RPF avec « ipv6 route … multicast », configuration. Les arbres viennent de sim-tree.js. */
(function (G) {
'use strict';
const NS = G.XMC, { up, routers, hostsOf } = NS;

// ---------------------------------------------------------------- adresses
function p6(s) {
  if (typeof s !== 'string') return null; if (/^[0-9a-f]{32}$/.test(s)) return s; const t = s.trim().toLowerCase(); if (!/^[0-9a-f:]+$/.test(t) || /:::/.test(t)) return null;
  const hv = t.split('::'); if (hv.length > 2) return null; const cut = x => x === '' ? [] : x.split(':'), a = cut(hv[0]), b = hv.length === 2 ? cut(hv[1]) : []; if ([...a, ...b].some(g => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  const n = 8 - a.length - b.length; if (hv.length === 2 ? n < 1 : n !== 0) return null; return [...a, ...Array(n).fill('0'), ...b].map(g => g.padStart(4, '0')).join('');
}
function f6(h) { // forme canonique (RFC 5952), en minuscules
  if (h == null) return ''; const g = h.match(/.{4}/g).map(x => parseInt(x, 16).toString(16)); let bi = -1, bl = 1; for (let i = 0; i < 8; i++) { let j = i; while (j < 8 && g[j] === '0') j++; if (j - i > bl) { bi = i; bl = j - i; } }
  return bi < 0 ? g.join(':') : g.slice(0, bi).join(':') + '::' + g.slice(bi + bl).join(':');
}
const U6 = h => f6(h).toUpperCase(), Z = '0'.repeat(32);
const net6 = (h, l) => { const f = l >> 2, r = l & 3; let o = h.slice(0, f); if (r) o += (parseInt(h[f], 16) & (15 << (4 - r)) & 15).toString(16); return o.padEnd(32, '0'); };
const pfx = s => { const m = /^([^/\s]+)\/(\d{1,3})$/.exec(String(s || '')); if (!m) return null; const a = p6(m[1]), l = +m[2]; return a == null || l > 128 ? null : { a, l }; };
const isLL = h => /^fe[89ab]/.test(h || ''), isMc6 = h => typeof h === 'string' && h.startsWith('ff');
const num6 = h => { let n = 0; for (let i = 0; i < 32; i += 8) n ^= parseInt(h.slice(i, i + 8), 16); return n >>> 0; };
// Adresse lien-local : celle de la configuration, sinon EUI-64 d'une adresse MAC stable dérivée du nom
const llOf = (r, i) => { if (i.ll) return p6(i.ll); let h = 7; for (const c of r.name + i.name) h = NS.mix(h * 33 + c.charCodeAt(0)); return p6(`fe80::5054:ff:fe${(h >>> 8 & 255).toString(16).padStart(2, '0')}:${(h >>> 16).toString(16)}`); };
const llHost = h => { const m = h.mac.replace(/[:.]/g, ''); return p6(`fe80::${(parseInt(m.slice(0, 4), 16) ^ 0x200).toString(16)}:${m.slice(4, 6)}ff:fe${m.slice(6, 8)}:${m.slice(8)}`); };
const mac6 = g => '33:33:' + g.slice(24).match(/../g).join(':'); // les 32 derniers bits du groupe
// Lecture d'un groupe : portée (4 bits), SSM (FF3x::/32), RP embarqué (FF7x, RFC 3956)
const SCOPE = { 1: 'interface-local', 2: 'link-local', 3: 'subnet-local', 4: 'admin-local', 5: 'site-local', 8: 'organization-local', e: 'global' };
const scopeOf = g => parseInt(g[3], 16), isSsm6 = g => g.startsWith('ff3') && g.slice(4, 8) === '0000';
function embedded(g) { if (!/^ff[7f]/.test(g) || g[4] !== '0') return null; const id = g[5], l = parseInt(g.slice(6, 8), 16); if (id === '0' || !(l >= 1 && l <= 64)) return null; return net6(g.slice(8, 24).padEnd(32, '0'), l).slice(0, 31) + id; }

// ---------------------------------------------------------------- interfaces et segments
const act6 = (L, r, i) => up(L, r, i) && i.v6.length > 0 && r.six.ur, pims = (L, r, i) => act6(L, r, i) && r.six.mc && i.pim6;
const key6 = i => { const a = i.v6[0] && pfx(i.v6[0]); return a ? f6(net6(a.a, a.l)) + '/' + a.l : null; };
const has6 = (L, r, i, ip) => act6(L, r, i) && i.v6.some(a => pfx(a).a === ip), glob = i => pfx(i.v6[0]).a;
const hSeg = h => h.ip6 == null ? null : f6(net6(h.ip6, 64)) + '/64';
const owner6 = (L, ip) => { for (const r of routers(L)) for (const i of Object.values(r.ifs)) if (has6(L, r, i, ip)) return { r, i }; return null; };

// ---------------------------------------------------------------- routage unicast : connecté, statique, OSPFv3 (aire 0)
function rib6(L, segs) {
  const RS = routers(L), adj = {}, out = {}; for (const r of RS) adj[r.name] = [];
  for (const sg of Object.values(segs)) for (const a of sg.rt) for (const b of sg.rt) if (a.r !== b.r && a.i.o6 && b.i.o6 && !a.r.six.pass.includes(a.i.name) && !b.r.six.pass.includes(b.i.name)) adj[a.r.name].push({ to: b.r.name, h: { ifn: a.i.name, nh: llOf(b.r, b.i), rn: b.r.name }, cost: a.i.c6 ?? 1 });
  for (const r of RS) {
    const rib = []; out[r.name] = rib; if (!r.six.ur) continue; const has = (p, l) => rib.some(e => e.p === p && e.l === l);
    for (const i of Object.values(r.ifs)) if (act6(L, r, i)) for (const a of i.v6) { const x = pfx(a); if (x.l < 128) rib.push({ p: net6(x.a, x.l), l: x.l, code: 'C', ad: 0, met: 0, nhs: [{ ifn: i.name }] }); rib.push({ p: x.a, l: 128, code: x.l < 128 ? 'L' : 'LC', ad: 0, met: 0, nhs: [{ ifn: i.name }] }); }
    for (const s of r.six.routes) if (s.k !== 'multi') { const h = hop(L, r, s, segs); if (h && !has(s.p, s.l)) rib.push({ p: s.p, l: s.l, code: 'S', ad: s.ad, met: 0, nhs: [h] }); }
    const D = { [r.name]: 0 }, F = { [r.name]: [] }, todo = new Set(RS.map(x => x.name));
    while (todo.size) { let u = null; for (const x of todo) if (D[x] != null && (u == null || D[x] < D[u])) u = x; if (u == null) break; todo.delete(u); for (const e of adj[u]) { const d = D[u] + e.cost, fh = u === r.name ? [e.h] : F[u]; if (D[e.to] == null || d < D[e.to]) { D[e.to] = d; F[e.to] = fh.slice(); } else if (d === D[e.to]) for (const f of fh) if (!F[e.to].some(x => x.ifn === f.ifn && x.nh === f.nh)) F[e.to].push(f); } }
    const best = {}; for (const o of RS) if (o !== r && D[o.name] != null) for (const i of Object.values(o.ifs)) if (act6(L, o, i) && i.o6) for (const a of i.v6) {
      const x = pfx(a), lo = i.name.startsWith('Lo'), met = D[o.name] + (lo ? 0 : i.c6 ?? 1), p = net6(x.a, x.l), k = p + '/' + x.l, b = best[k];
      if (!b || met < b.met) best[k] = { p, l: x.l, code: 'O', ad: 110, met, nhs: F[o.name].slice() }; else if (met === b.met) for (const f of F[o.name]) if (!b.nhs.some(z => z.ifn === f.ifn && z.nh === f.nh)) b.nhs.push(f);
    }
    for (const e of Object.values(best)) { const j = rib.findIndex(z => z.p === e.p && z.l === e.l); if (j < 0) rib.push(e); else if (rib[j].ad > 110) rib[j] = e; } rib.sort((a, b) => a.p < b.p ? -1 : a.p > b.p ? 1 : a.l - b.l);
  } return out;
}
// Prochain saut d'une route statique : interface de sortie et routeur visé
function hop(L, r, s, segs) {
  for (const i of Object.values(r.ifs)) {
    if (!act6(L, r, i) || (s.ifn && s.ifn !== i.name)) continue; if (s.nh == null) return { ifn: i.name, nh: null }; if (!isLL(s.nh) && !i.v6.some(a => { const x = pfx(a); return x.l < 128 && net6(s.nh, x.l) === net6(x.a, x.l); })) continue; if (isLL(s.nh) && !s.ifn) return null;
    const t = segs[key6(i)].rt.find(x => x.r !== r && (llOf(x.r, x.i) === s.nh || x.i.v6.some(a => pfx(a).a === s.nh))); return { ifn: i.name, nh: s.nh, rn: t ? t.r.name : null, via: t ? llOf(t.r, t.i) : s.nh };
  } return null;
}
const lpm6 = (rib, ip) => { let b = null; for (const e of rib || []) if (net6(ip, e.l) === e.p && (!b || e.l > b.l)) b = e; return b; };
// Chemin unicast ; g : groupe d'un message Register, arrêté par une frontière de portée
function walk6(L, rn, dst, g) {
  const hops = []; let cur = rn; for (let t = 0; t < 16; t++) {
    const r = L.R[cur]; if (Object.values(r.ifs).some(i => has6(L, r, i, dst))) return { ok: true, at: r, hops }; const e = lpm6(L.c6.rib[cur], dst); if (!e) return { ok: false, why: 'U', at: r, hops }; const h = e.nhs[0], i = r.ifs[h.ifn];
    if (g && !scOk(i, g)) return { ok: false, why: 'A', at: r, hops }; if (h.nh == null) { const x = hostsOf(L).find(z => z.ip6 === dst); return x ? { ok: true, at: x, hops: hops.concat([{ ip: dst }]) } : { ok: false, why: '.', at: r, hops }; }
    if (!h.rn) return { ok: false, why: '.', at: r, hops }; const n = L.c6.segs[key6(i)].rt.find(z => z.r.name === h.rn); if (g && !scOk(n.i, g)) return { ok: false, why: 'A', at: r, hops }; hops.push({ ip: glob(n.i), r: h.rn }); cur = h.rn;
  } return { ok: false, why: '.', at: L.R[cur], hops };
}

// ---------------------------------------------------------------- filtres
// ipv6 multicast boundary scope N : les groupes de portée N ou plus petite ne passent plus, ni Join, ni Register, ni données
const scOk = (i, g) => i.b6 == null || scopeOf(g) > i.b6;
const hit6 = (e, x, a) => !e[x] || net6(a, e[x].l) === net6(e[x].a, e[x].l);
const acl6 = (r, name, g, s = Z) => { const l = r.six.acl[name]; if (!l) return null; const e = l.find(z => hit6(z, 'd', g) && (s === Z || hit6(z, 's', s))); return e && e.act === 'permit' ? { len: e.d ? e.d.l : 8 } : false; };

// ---------------------------------------------------------------- point de rendez-vous
const dyn6 = (L, rn) => (L.c6.bsr[rn] || {}).rps || [];
const hash6 = (g, len, rp) => { const a = BigInt(num6(net6(g, len))), c = BigInt(num6(rp)), A = 1103515245n, B = 12345n; return Number((A * ((A * a + B) ^ c) + B) & 0x7FFFFFFFn); };
function rpFor6(L, r, g) {
  const em = r.six.emb ? embedded(g) : null; if (em) return owns6(L, r, em) && !r.six.rps.some(x => x.rp === em && (!x.acl || acl6(r, x.acl, g))) ? null : { rp: em, how: 'embedded' }; // le RP lui-même doit se déclarer
  let b = null; const bs = L.c6.bsr[r.name];
  for (const x of dyn6(L, r.name)) { const a = x.acl ? acl6(x.own, x.acl, g) : { len: 8 }; if (!a) continue; const c = { ...x, len: a.len, h: hash6(g, bs.hash, x.rp) }; if (!b || c.len > b.len || (c.len === b.len && (c.prio < b.prio || (c.prio === b.prio && (c.h > b.h || (c.h === b.h && c.rp > b.rp)))))) b = c; }
  if (b) return b; for (const x of r.six.rps) { const a = x.acl ? acl6(r, x.acl, g) : { len: 8 }; if (a && (!b || a.len > b.len || (a.len === b.len && x.rp > b.rp))) b = { ...x, how: 'static', len: a.len }; } return b;
}
const owns6 = (L, r, rp) => Object.values(r.ifs).find(i => has6(L, r, i, rp)) || null;
function mode6(L, r, g) { if (scopeOf(g) <= 2) return { k: 'L' }; if (isSsm6(g)) return { k: 'M' }; const rp = rpFor6(L, r, g); return rp ? { k: 'S', rp: rp.rp, m: rp } : { k: '0', rp: null }; }

// ---------------------------------------------------------------- RPF : « ipv6 route … multicast » sert au seul RPF, « … unicast » au seul routage ; multipath actif par défaut
function rpf6(L, r, ip, g) {
  const e = lpm6(L.c6.rib[r.name], ip), N = L.c6.nbr[r.name] || {}, isN = h => (N[h.ifn] || []).some(n => n.ip === (h.via || h.nh)); let m = null;
  if (owns6(L, r, ip)) { const i = owns6(L, r, ip); return { ok: true, self: true, ifn: i.name, p: ip, l: 128, type: 'Unicast', nbr: Z, ad: 0, met: 0 }; }
  for (const x of r.six.routes) if (x.k === 'multi' && net6(ip, x.l) === x.p && (!m || x.l > m.l)) { const h = hop(L, r, x, L.c6.segs); if (h) m = { ...x, h }; }
  let f = null; if (m && (!e || m.ad <= e.ad)) f = { ifn: m.h.ifn, nbr: m.h.via || ip, p: m.p, l: m.l, type: 'Mroute', ad: m.ad, met: 0 };
  else if (e) { const all = e.nhs.map(h => ({ ...h, k: h.nh ? num6(h.via || h.nh) : 0, a: h.via || h.nh })), ok = all.filter(isN), l = ok.length ? ok : all, h = r.six.mp ? NS.ecmp(l, 'nh', num6(ip), g ? num6(g) : 0) : l.reduce((a, b) => (b.a || '') > (a.a || '') ? b : a); f = { ifn: h.ifn, nbr: h.a || ip, direct: h.nh == null, p: e.p, l: e.l, type: 'Unicast', ad: e.ad, met: e.met, ecmp: ok.length > 1 }; }
  if (!f) return { ok: false, why: 'noroute' }; const i = r.ifs[f.ifn]; if (!pims(L, r, i)) return { ...f, ok: false, why: 'nopim' };
  if (!f.direct && !(N[f.ifn] || []).some(n => n.ip === f.nbr)) return { ...f, ok: false, why: 'nonbr', show: true }; if (g != null && !scOk(i, g)) return { ...f, ok: false, why: 'bnd' }; return { ...f, ok: true };
}

// ---------------------------------------------------------------- calcul de la partie IPv6 (appelé par compute de sim.js)
function compute6(L) {
  const segs = {}, C = L.c6 = { segs, rib: null, nbr: {}, dr: {}, qr: {}, bsr: {}, memb: {}, star: {}, sg: {}, rx: {}, mr: {}, tx: [], src: [] }, RS = routers(L);
  for (const r of RS) { C.nbr[r.name] = {}; C.memb[r.name] = {}; for (const i of Object.values(r.ifs)) if (act6(L, r, i)) (segs[key6(i)] ||= { rt: [], hs: [] }).rt.push({ r, i }); } for (const h of hostsOf(L)) if (h.ip6) (segs[hSeg(h)] ||= { rt: [], hs: [] }).hs.push(h);
  C.rib = rib6(L, segs);
  for (const [k, sg] of Object.entries(segs)) {
    const P = sg.rt.filter(x => pims(L, x.r, x.i)); if (!P.length) continue; for (const a of P) C.nbr[a.r.name][a.i.name] = P.filter(b => b !== a).map(b => ({ r: b.r.name, ip: llOf(b.r, b.i), ifn: b.i.name, drp: b.i.drp6 }));
    C.dr[k] = P.reduce((a, b) => b.i.drp6 > a.i.drp6 || (b.i.drp6 === a.i.drp6 && llOf(b.r, b.i) > llOf(a.r, a.i)) ? b : a); C.qr[k] = P.reduce((a, b) => llOf(b.r, b.i) < llOf(a.r, a.i) ? b : a);
  }
  // BSR IPv6 : même élection qu'en IPv4 ; « ipv6 pim bsr border » arrête les messages
  const cand = RS.filter(r => r.six.bsrC && owns6(L, r, r.six.bsrC.a) && r.six.mc).map(r => ({ r, ...r.six.bsrC }));
  for (const r of RS) {
    const seen = new Set([r.name]), q = [r.name]; while (q.length) { const a = q.shift(); for (const [ifn, l] of Object.entries(C.nbr[a])) if (!L.R[a].ifs[ifn].bsrB6) for (const n of l) if (!seen.has(n.r) && !L.R[n.r].ifs[n.ifn].bsrB6) { seen.add(n.r); q.push(n.r); } }
    const here = cand.filter(c => seen.has(c.r.name)); if (!here.length) continue; const b = here.reduce((a, c) => c.prio > a.prio || (c.prio === a.prio && c.a > a.a) ? c : a), rps = [];
    for (const o of RS) for (const c of o.six.rpC) if (seen.has(o.name) && owns6(L, o, c.a)) rps.push({ rp: c.a, acl: c.acl, prio: c.prio, how: 'bsr', own: o, src: b.a }); C.bsr[r.name] = { bsr: b.a, prio: b.prio, hash: b.hash, self: b.r === r, rps };
  }
  // MLD : un hôte MLDv1 ne sait pas choisir sa source
  for (const [k, sg] of Object.entries(segs)) if (C.qr[k]) for (const { r, i } of sg.rt) {
    if (!pims(L, r, i)) continue; const out = C.memb[r.name][i.name] = [], add = (g, s, by, v, kind) => { if (scopeOf(g) <= 2 || (isSsm6(g) && s == null)) return; if (kind === 'host' && i.ag6 && acl6(r, i.ag6, g, s || Z) === false) return; if (!scOk(i, g)) return; if (!out.some(e => e.g === g && e.s === s && e.kind === kind)) out.push({ g, s, by, v, kind }); };
    for (const h of sg.hs) for (const w of h.want) if (NS.isG6(w.g)) add(p6(w.g), w.src && w.v !== 1 ? p6(w.src) : null, llHost(h), w.v || 2, 'host');
    for (const o of sg.rt) for (const j of o.i.j6) add(j.g, j.s, llOf(o.r, o.i), 2, o.r === r ? 'local' : 'host'); for (const j of i.s6) add(j.g, j.s, Z, 2, 'static');
  }
}
// Anycast-RP PIM (RFC 4610) : le RP qui reçoit un Register le recopie à chacun de ses pairs ; un pair ne le recopie pas à son tour
function spread6(L, rn, s, g) {
  const r = L.R[rn], rp = mode6(L, r, g).rp, o = []; for (const a of r.six.anyc) { if (a.rp !== rp) continue; const w = walk6(L, rn, a.peer), B = w.ok && w.at.kind === 'router' ? w.at : null; if (B && B !== r && B.six.mc && owns6(L, B, rp) && mode6(L, B, g).rp === rp) o.push({ at: B.name, how: 'any' }); } return o;
}
const F6 = NS.F6 = { id: 6, tag: r => r.name + '~6', C: L => L.c6, on: r => r.six.mc, ifOn: pims, mode: mode6, owns: owns6, rpf: rpf6, key: key6, hostSeg: hSeg, hostIp: h => h.ip6, txt: U6, p: p6, out: (r, i, g) => scOk(i, g), inn: (r, i, g) => scOk(i, g), spt: r => r.six.spt, cmp: (a, b) => a < b ? -1 : a > b ? 1 : 0, num: x => x, no: Z,
  mine: NS.isG6, wants: (L, h) => h.want, version: (L, h) => true, toRp: (L, rn, rp, g) => { const w = walk6(L, rn, rp, g); return w.ok && w.at.kind === 'router' ? w.at : null; }, rpIf: i => i.pim6, spread: spread6, peers: () => false, badJoin: () => {} };

// Réponses à un ping vers un groupe IPv6
function pingMc6(L, rn, ip, g) {
  L.st.pings = L.st.pings.filter(p => !(p.ip === ip && p.g === g)); L.st.pings.push({ ip, g, until: Date.now() + 180000 }); NS.compute(L); const o = [];
  for (const r of routers(L)) for (const i of Object.values(r.ifs)) if (pims(L, r, i) && i.j6.some(j => j.g === g && (j.s == null || j.s === ip)) && (r.name === rn || L.c6.lan(key6(i), g, ip).length) && walk6(L, r.name, ip).ok) o.push(glob(i)); return o;
}

// ---------------------------------------------------------------- running-config, partie IPv6
const v6used = r => r.six.ur || r.six.mc;
function run6top(r, o) { if (r.six.ur) o.push('ipv6 unicast-routing'); if (r.six.mc) o.push('ipv6 multicast-routing'); if (!r.six.mp) o.push('no ipv6 multicast multipath'); if (v6used(r)) o.push('!'); }
function run6if(r, i, o) {
  if (i.ll) o.push(` ipv6 address ${U6(p6(i.ll))} link-local`); for (const a of i.v6) { const x = pfx(a); o.push(` ipv6 address ${U6(x.a)}/${x.l}`); } if (!i.pim6) o.push(' no ipv6 pim'); if (i.drp6 !== 1) o.push(' ipv6 pim dr-priority ' + i.drp6); if (i.bsrB6) o.push(' ipv6 pim bsr border');
  for (const j of i.j6) o.push(` ipv6 mld join-group ${U6(j.g)}${j.s ? ' include ' + U6(j.s) : ''}`); for (const j of i.s6) o.push(` ipv6 mld static-group ${U6(j.g)}${j.s ? ' include ' + U6(j.s) : ''}`); if (i.ag6) o.push(' ipv6 mld access-group ' + i.ag6); if (i.b6 != null) o.push(' ipv6 multicast boundary scope ' + i.b6);
  if (i.o6) o.push(' ipv6 ospf 1 area 0'); if (i.c6 != null) o.push(' ipv6 ospf cost ' + i.c6);
}
const rtTxt = s => `${U6(s.p)}/${s.l}${s.ifn ? ' ' + NS.longIf(s.ifn) : ''}${s.nh ? ' ' + U6(s.nh) : ''}${s.ad !== 1 ? ' ' + s.ad : ''}${s.k === 'multi' ? ' multicast' : s.k === 'uni' ? ' unicast' : ''}`;
function run6mid(r, o) {
  const s = r.six; if (!v6used(r)) return; if (s.ur) { o.push('ipv6 router ospf 1'); for (const p of s.pass) o.push(' passive-interface ' + NS.longIf(p)); o.push('!'); } if (!s.emb) o.push('no ipv6 pim rp embedded'); if (s.spt) o.push('ipv6 pim spt-threshold infinity');
  if (s.bsrC) o.push(`ipv6 pim bsr candidate bsr ${U6(s.bsrC.a)}${s.bsrC.hash !== 126 ? ' ' + s.bsrC.hash : ''}${s.bsrC.prio ? ' priority ' + s.bsrC.prio : ''}`); for (const c of s.rpC) o.push(`ipv6 pim bsr candidate rp ${U6(c.a)}${c.acl ? ' group-list ' + c.acl : ''}${c.prio !== 192 ? ' priority ' + c.prio : ''}`);
  for (const x of s.rps) o.push(`ipv6 pim rp-address ${U6(x.rp)}${x.acl ? ' ' + x.acl : ''}`); for (const a of s.anyc) o.push(`ipv6 pim anycast-rp ${U6(a.rp)} ${U6(a.peer)}`); for (const x of s.routes) o.push('ipv6 route ' + rtTxt(x)); o.push('!');
}
const p6t = x => x ? x.l === 128 ? 'host ' + U6(x.a) : `${U6(x.a)}/${x.l}` : 'any';
function run6end(r, o) { for (const [n, l] of Object.entries(r.six.acl)) { o.push('ipv6 access-list ' + n); l.forEach((e, k) => o.push(` sequence ${(k + 1) * 10} ${e.act} ipv6 ${p6t(e.s)} ${p6t(e.d)}`)); o.push('!'); } }

Object.assign(NS, { p6, f6, U6, Z6: Z, net6, pfx, isLL, isMc6, llOf, llHost, mac6, SCOPE, scopeOf, isSsm6, embedded, act6, pims, key6, has6, glob, owner6, lpm6, walk6, scOk, acl6, dyn6, rpFor6, owns6, mode6, rpf6, hash6, compute6, pingMc6, run6top, run6if, run6mid, run6end, rtTxt, p6t });
Object.assign(NS.api, { p6, f6 });
})(typeof window !== 'undefined' ? window : globalThis);

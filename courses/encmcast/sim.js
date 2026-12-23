/* Uptime — cours Multicast (ENCOR 3.3.d) : modèle pur (sans DOM) d'un réseau IP multicast de style Cisco IOS XE.
   Routage unicast (connecté, statique, OSPF par SPF), RPF (table unicast et « ip mroute », par distance), voisinage PIM et DR,
   IGMP v2/v3 (querier, membres), points de rendez-vous (statiques, BSR), arbres PIM-SM (partagé, source, bascule SPT),
   SSM, PIM bidirectionnel (élection du DF), MSDP et anycast RP, IGMP snooping d'un commutateur, sérialisation.
   Tout l'état multicast est recalculé à partir de la configuration : rien n'est écrit en dur dans les missions.
   L'interpréteur (IOS XE et hôtes Debian) vit dans engine.js et se branche sur G.ENMC (NS.session / NS.exec). */
(function (G) {
'use strict';
const NS = G.ENMC = G.ENMC || {};

// ---------------------------------------------------------------- outils d'adressage
const ip2n = s => { if (typeof s !== 'string') return null; const p = s.split('.'); if (p.length !== 4) return null; let n = 0; for (const x of p) { if (!/^\d{1,3}$/.test(x) || +x > 255) return null; n = n * 256 + +x; } return n; };
const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const bits = m => { let c = 0; m >>>= 0; while (m) { c += m & 1; m >>>= 1; } return c; };
const validMask = m => { const inv = (~m) >>> 0; return ((inv + 1) & inv) === 0; };
const len2mask = l => l <= 0 ? 0 : (0xFFFFFFFF << (32 - l)) >>> 0;
const netOf = (a, m) => (a & m) >>> 0;
const pk = (p, m) => n2ip(p) + '/' + bits(m);
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const hms = s => { s = Math.max(0, s | 0); return [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(x => String(x).padStart(2, '0')).join(':'); };
const isMc = n => n != null && (n >>> 28) === 14;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = x => String(x).padStart(2, '0');
const stamp = () => { const d = new Date(); return `*${MON[d.getMonth()]} ${String(d.getDate()).padStart(2)} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}: `; };
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['loopback', 'Lo', 'Loopback'], ['vlan', 'Vl', 'Vlan']];
function normIf(t) { const m = /^([a-z-]+)\s*(\d+(?:\/\d+)*)$/i.exec(String(t || '').trim()); if (!m) return null; const k = m[1].toLowerCase(); const h = IFT.filter(x => x[0].startsWith(k)); return h.length === 1 ? h[0][1] + m[2] : null; }
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const clone = o => JSON.parse(JSON.stringify(o));
// Adresse MAC d'un groupe (RFC 1112) : 01:00:5e, un bit à zéro, puis les 23 bits de poids faible de l'adresse IP
const mcMac = g => { const h = (g & 0x7FFFFF).toString(16).padStart(6, '0'); return `01:00:5e:${h.slice(0, 2)}:${h.slice(2, 4)}:${h.slice(4)}`; };

// ---------------------------------------------------------------- équipements
const mkIf = name => ({ name, ip: null, mask: null, shut: false, desc: '', ospf: false, cost: null, pim: null, drp: 1, igv: 2, joins: [], stat: [], qint: 60, acg: null });
const mkR = name => ({ name, host: name, kind: 'router', ifs: {}, routes: [], mroutes: [], acl: {}, ospf: { rid: null, pass: [] }, mc: false, bidir: false, ssm: null, spt: null, rps: [], bsrC: null, rpC: [], arA: [], arD: null, arL: false, msdp: { peers: {}, mesh: {}, orig: null }, dbg: {}, log: [], out: [], startup: null, init: null });
const mkSw = (name, s) => ({ name, host: name, kind: 'switch', vlan: s.vlan, ports: clone(s.ports), ifs: {}, sn: { on: true, vl: {}, q: { on: false, addr: null, ver: 2, int: 60 } }, dbg: {}, log: [], out: [], startup: null, init: null });
const mkH = (name, s) => ({ name, host: s.hostname || name.toLowerCase(), kind: 'host', ip: ip2n(s.ip.split('/')[0]), mask: len2mask(+s.ip.split('/')[1]), gw: s.gw ? ip2n(s.gw) : null, mac: s.mac || 'bc:24:11:0a:00:01', send: clone(s.send || []), want: clone(s.want || []), force: 0, label: s.label || '', log: [], out: [], ifs: {}, files: clone(s.files || {}) });

function createLab(spec) {
  const L = { spec, R: {}, st: { t: {}, nb: {}, dr: {}, ms: {}, bad: {}, pings: [], dbg: {} }, quiet: true, mute: false, c: null };
  for (const [rn, rs] of Object.entries(spec.routers)) {
    if (rs.kind === 'host') { L.R[rn] = mkH(rn, rs); continue; }
    const r = rs.kind === 'switch' ? mkSw(rn, rs) : mkR(rn);
    for (const [ifn, v] of Object.entries(rs.ifs || {})) {
      const i = mkIf(ifn); if (v.ip) { const [a, l] = v.ip.split('/'); i.ip = ip2n(a); i.mask = len2mask(+l); }
      if (r.kind === 'router') i.ospf = v.ospf !== false; i.desc = v.desc || ''; r.ifs[ifn] = i;
    }
    L.R[rn] = r;
  }
  // Récepteurs et émetteurs sans terminal (affichés sur la topologie)
  L.H = {}; for (const h of spec.hosts || []) L.H[h.id] = mkH(h.id, h);
  for (const [rn, rs] of Object.entries(spec.routers)) if (rs.cfg && rs.kind !== 'host') {
    const S = NS.session(L, rn); S.mode = 'conf';
    for (const line of rs.cfg.split('\n')) { const t = line.trim(); if (t && t !== '!') NS.exec(S, t); }
  }
  for (const r of Object.values(L.R)) if (r.kind !== 'host') r.startup = r.init = runText(r);
  compute(L); // les minuteries d'un réseau déjà en service ont de l'ancienneté
  const old = Date.now() - (spec.age || 5400) * 1000; for (const k of Object.keys(L.st.t)) L.st.t[k] = old - (k.length * 977 % 240) * 1000;
  compute(L);
  L.quiet = false; for (const r of Object.values(L.R)) r.out.length = 0;
  return L;
}
function snapshot(L) { return JSON.stringify({ v: 1, R: Object.fromEntries(Object.entries(L.R).map(([k, r]) => [k, { ...r, out: [] }])), H: L.H, st: L.st }); }
function restore(spec, s) {
  const o = typeof s === 'string' ? JSON.parse(s) : s;
  if (!o || o.v !== 1 || !o.R) throw new Error('instantané multicast incompatible');
  const L = { spec, R: o.R, H: o.H || {}, st: o.st, quiet: true, mute: true, c: null };
  for (const r of Object.values(L.R)) r.out = [];
  compute(L); L.quiet = L.mute = false;
  return L;
}

// ---------------------------------------------------------------- interfaces, segments, liens
const routers = L => Object.values(L.R).filter(r => r.kind === 'router');
const hostsOf = L => [...Object.values(L.H), ...Object.values(L.R).filter(r => r.kind === 'host')];
// Une interface est active si elle n'est pas coupée, et si l'autre bout de son lien point à point ne l'est pas non plus
function up(L, r, i) {
  if (!i || i.shut) return false;
  for (const [a, b] of (L.spec.links || [])) { const me = r.name + ':' + i.name; const o = a === me ? b : b === me ? a : null; if (!o) continue; const [on, oi] = o.split(':'); const O = L.R[on]; if (O && O.ifs[oi] && O.ifs[oi].shut) return false; }
  return true;
}
const act = (L, r, i) => up(L, r, i) && i.ip != null;
const segKey = i => pk(netOf(i.ip, i.mask), i.mask);
function segments(L) {
  const s = {};
  for (const r of routers(L)) for (const i of Object.values(r.ifs)) if (act(L, r, i)) (s[segKey(i)] ||= { rt: [], hs: [] }).rt.push({ r, i });
  for (const h of hostsOf(L)) (s[pk(netOf(h.ip, h.mask), h.mask)] ||= { rt: [], hs: [] }).hs.push(h);
  return s;
}
const owner = (L, ip) => { for (const r of routers(L)) for (const i of Object.values(r.ifs)) if (act(L, r, i) && i.ip === ip) return { r, i }; return null; };

// ---------------------------------------------------------------- routage unicast
function ribs(L, segs) {
  const adj = {}, rs = routers(L);
  for (const r of rs) adj[r.name] = [];
  for (const sg of Object.values(segs)) for (const a of sg.rt) for (const b of sg.rt) {
    if (a.r === b.r || a.i.name.startsWith('Lo') || !a.i.ospf || !b.i.ospf || a.r.ospf.pass.includes(a.i.name) || b.r.ospf.pass.includes(b.i.name)) continue;
    adj[a.r.name].push({ to: b.r.name, ifn: a.i.name, nh: b.i.ip, cost: a.i.cost ?? 1 });
  }
  const out = {};
  for (const r of rs) {
    const rib = [];
    for (const i of Object.values(r.ifs)) if (act(L, r, i)) {
      rib.push({ p: netOf(i.ip, i.mask), m: i.mask, code: 'C', ad: 0, met: 0, nhs: [{ ifn: i.name }] });
      if (i.mask !== 0xFFFFFFFF) rib.push({ p: i.ip, m: 0xFFFFFFFF, code: 'L', ad: 0, met: 0, nhs: [{ ifn: i.name }] });
    }
    const has = (p, m) => rib.find(e => e.p === p && e.m === m);
    for (const s of r.routes) { const c = rib.find(e => e.code === 'C' && netOf(s.nh, e.m) === e.p); if (c && !has(s.p, s.m)) rib.push({ p: s.p, m: s.m, code: 'S', ad: s.ad, met: 0, nhs: [{ ifn: c.nhs[0].ifn, nh: s.nh }] }); }
    // SPF (Dijkstra) avec conservation des chemins de coût égal
    const D = { [r.name]: 0 }, F = { [r.name]: [] }, todo = new Set(rs.map(x => x.name));
    while (todo.size) {
      let u = null; for (const x of todo) if (D[x] != null && (u == null || D[x] < D[u])) u = x; if (u == null) break; todo.delete(u);
      for (const e of adj[u]) { const d = D[u] + e.cost, fh = u === r.name ? [{ ifn: e.ifn, nh: e.nh }] : F[u]; if (D[e.to] == null || d < D[e.to]) { D[e.to] = d; F[e.to] = fh.slice(); } else if (d === D[e.to]) for (const f of fh) if (!F[e.to].some(x => x.nh === f.nh)) F[e.to].push(f); }
    }
    const best = {};
    for (const o of rs) if (o !== r && D[o.name] != null) for (const i of Object.values(o.ifs)) if (act(L, o, i) && i.ospf) {
      const met = D[o.name] + (i.name.startsWith('Lo') ? 1 : i.cost ?? 1), k = segKey(i), b = best[k];
      if (!b || met < b.met) best[k] = { p: netOf(i.ip, i.mask), m: i.mask, code: 'O', ad: 110, met, nhs: F[o.name].slice() };
      else if (met === b.met) for (const f of F[o.name]) if (!b.nhs.some(x => x.nh === f.nh)) b.nhs.push(f);
    }
    for (const e of Object.values(best)) if (!has(e.p, e.m)) rib.push(e);
    out[r.name] = rib.sort((a, b) => a.p - b.p || a.m - b.m);
  }
  return out;
}
const lpm = (rib, ip) => { let b = null; for (const e of rib) if (netOf(ip, e.m) === e.p && (!b || e.m > b.m)) b = e; return b; };
// Chemin unicast de proche en proche : dernier routeur atteint, liste des sauts, succès
function walk(L, rn, dst) {
  const hops = []; let cur = rn;
  for (let t = 0; t < 16; t++) {
    const r = L.R[cur]; if (Object.values(r.ifs).some(i => act(L, r, i) && i.ip === dst)) return { ok: true, at: r, hops };
    const e = lpm(L.c.rib[cur], dst); if (!e) return { ok: false, why: 'U', at: r, hops };
    const nh = e.nhs[0].nh; if (nh == null) { const h = hostsOf(L).find(x => x.ip === dst); return h ? { ok: true, at: h, hops: hops.concat([{ ip: dst }]) } : (() => { const o = owner(L, dst); return o ? { ok: true, at: o.r, hops: hops.concat([{ ip: dst }]) } : { ok: false, why: '.', at: r, hops }; })(); }
    const o = owner(L, nh); if (!o) return { ok: false, why: '.', at: r, hops };
    hops.push({ ip: nh, r: o.r.name }); cur = o.r.name;
  }
  return { ok: false, why: '.', at: L.R[cur], hops };
}

// ---------------------------------------------------------------- RPF : quelle interface mène à la source (ou au RP) ?
// La table « ip mroute » est comparée à la table unicast par distance administrative (et non par longueur de préfixe entre tables).
function rpf(L, r, ip) {
  const rib = L.c.rib[r.name], e = lpm(rib, ip); let m = null;
  for (const x of r.mroutes) { const c = rib.find(z => z.code === 'C' && netOf(x.nh, z.m) === z.p); if (c && netOf(ip, x.m) === x.p && (!m || x.m > m.m)) m = { ...x, ifn: c.nhs[0].ifn }; }
  if (e && e.code === 'L') return { ok: true, self: true, ifn: e.nhs[0].ifn, p: e.p, m: e.m, type: 'unicast (connected)', nbr: 0 };
  let f = null;
  if (m && (!e || m.ad <= e.ad)) f = { ifn: m.ifn, nbr: m.nh, p: m.p, m: m.m, type: 'multicast (static)' };
  else if (e) {
    const h = e.nhs.reduce((a, b) => (b.nh || 0) > (a.nh || 0) ? b : a); // plusieurs chemins égaux : voisin PIM d'adresse la plus haute
    if (Object.values(r.ifs).some(i => i.ip === ip)) return { ok: true, self: true, ifn: h.ifn, p: e.p, m: e.m, type: 'unicast (connected)', nbr: 0 };
    f = { ifn: h.ifn, nbr: h.nh ?? ip, direct: h.nh == null, p: e.p, m: e.m, type: e.code === 'C' ? 'unicast (connected)' : e.code === 'S' ? 'unicast (static)' : 'unicast (ospf 1)', ecmp: e.nhs.length > 1 };
  }
  if (!f) return { ok: false, why: 'noroute' };
  if (!r.ifs[f.ifn].pim) return { ...f, ok: false, why: 'nopim' };
  if (!f.direct && !((L.c.nbr[r.name] || {})[f.ifn] || []).some(n => n.ip === f.nbr)) return { ...f, ok: false, why: 'nonbr', show: true };
  return { ...f, ok: true };
}

// ---------------------------------------------------------------- listes d'accès standard (portée d'un RP, plage SSM)
const aclHit = (l, ip) => { for (const e of l || []) if (((ip ^ e.p) & ~e.w) === 0) return e; return null; };
const aclOk = (r, name, ip) => { if (!name) return { len: 4 }; const e = aclHit(r.acl[name], ip); return e && e.act === 'permit' ? { len: 32 - bits(e.w) } : null; };
const isSsm = (r, g) => !!r.ssm && (r.ssm === 'default' ? (g >>> 24) === 232 : !!aclOk(r, r.ssm, g));

// ---------------------------------------------------------------- point de rendez-vous d'un groupe
// Une correspondance apprise (BSR) l'emporte sur une correspondance statique, sauf « override » (comportement IOS XE).
function rpFor(L, r, g) {
  const pick = list => { let b = null; for (const x of list) { const h = aclOk(x.own || r, x.acl, g); if (h && (!b || h.len > b.len || (h.len === b.len && ((x.prio ?? 0) < (b.prio ?? 0) || ((x.prio ?? 0) === (b.prio ?? 0) && x.rp > b.rp))))) b = { ...x, len: h.len }; } return b; };
  const st = pick(r.rps.map(x => ({ ...x, how: 'static' }))), dy = pick(dyn(L, r.name));
  return st && (st.ovr || !dy) ? st : dy || null;
}
// Mode d'un groupe sur un routeur : L (local au lien), M (SSM), B (bidir), X (bidir demandé mais non activé), S (sparse), 0 (sparse sans RP)
function modeOf(L, r, g) {
  if ((g >>> 8) === 0xE00000) return { k: 'L' };
  if (isSsm(r, g)) return { k: 'M' };
  const rp = rpFor(L, r, g); if (!rp) return { k: '0', rp: 0 };
  return rp.bidir ? { k: r.bidir ? 'B' : 'X', rp: rp.rp, m: rp } : { k: 'S', rp: rp.rp, m: rp };
}
const ownsRp = (L, r, rp) => Object.values(r.ifs).find(i => act(L, r, i) && i.ip === rp) || null;

// ---------------------------------------------------------------- calcul complet
function compute(L) {
  const segs = segments(L), C = L.c = { segs, rib: null, nbr: {}, dr: {}, qr: {}, bsr: {}, memb: {}, star: {}, sg: {}, auto: {}, bd: {}, df: {}, msdp: {}, sa: {}, rx: {}, mr: {}, bad: [], snoop: {} };
  C.rib = ribs(L, segs);
  const RS = routers(L);
  // Voisins PIM, DR (priorité puis adresse la plus haute), querier IGMP (adresse la plus basse)
  for (const r of RS) C.nbr[r.name] = {};
  for (const [k, sg] of Object.entries(segs)) {
    const P = sg.rt.filter(x => x.i.pim); if (!P.length) continue;
    for (const a of P) C.nbr[a.r.name][a.i.name] = P.filter(b => b !== a && !a.i.name.startsWith('Lo')).map(b => ({ r: b.r.name, ip: b.i.ip, ifn: b.i.name, drp: b.i.drp, bidir: b.r.bidir }));
    C.dr[k] = P.reduce((a, b) => b.i.drp > a.i.drp || (b.i.drp === a.i.drp && b.i.ip > a.i.ip) ? b : a);
    C.qr[k] = P.reduce((a, b) => b.i.ip < a.i.ip ? b : a);
  }
  bsrFlood(L); autoRp(L); igmp(L); msdpSess(L);
  const now = Date.now(); L.st.pings = L.st.pings.filter(p => p.until > now);
  C.src = [];
  for (const h of hostsOf(L)) for (const s of h.send) C.src.push({ s: h.ip, g: ip2n(s.g), kbps: s.kbps || 4000, size: s.size || 1356, seg: pk(netOf(h.ip, h.mask), h.mask), id: h.name });
  for (const p of L.st.pings) { const o = owner(L, p.ip); const h = o ? null : hostsOf(L).find(x => x.ip === p.ip); if ((o || h) && !C.src.some(x => x.s === p.ip && x.g === p.g)) C.src.push({ s: p.ip, g: p.g, kbps: p.kbps || 1, size: p.kbps ? 1498 : 100, seg: o ? segKey(o.i) : pk(netOf(h.ip, h.mask), h.mask), id: h ? h.name : null, at: o ? o.r.name : null }); }
  const groups = new Set(C.src.map(x => x.g)); for (const m of Object.values(C.memb)) for (const l of Object.values(m)) for (const e of l) groups.add(e.g);
  dfElect(L);
  for (const g of groups) { star(L, g); bdTree(L, g); }
  for (const x of C.src) srcTree(L, x);
  for (const r of RS) for (const l of Object.values(C.memb[r.name])) for (const e of l) if (e.s != null && !C.sg[e.s + '|' + e.g]) srcTree(L, { s: e.s, g: e.g, ghost: true, seg: null });
  snoop(L); deliver(L); entries(L); events(L);
}

// BSR (RFC 5059) : candidat élu (priorité puis adresse la plus haute), puis diffusion des RP candidats de voisin PIM en voisin PIM
function bsrFlood(L) {
  const C = L.c, RS = routers(L), cand = RS.filter(r => r.bsrC && r.ifs[r.bsrC.ifn] && act(L, r, r.ifs[r.bsrC.ifn]) && r.ifs[r.bsrC.ifn].pim).map(r => ({ r, ip: r.ifs[r.bsrC.ifn].ip, prio: r.bsrC.prio }));
  for (const r of RS) {
    const seen = new Set([r.name]), q = [r.name]; while (q.length) for (const l of Object.values(C.nbr[q.shift()])) for (const n of l) if (!seen.has(n.r)) { seen.add(n.r); q.push(n.r); }
    const here = cand.filter(c => seen.has(c.r.name)); if (!here.length) continue;
    const b = here.reduce((a, c) => c.prio > a.prio || (c.prio === a.prio && c.ip > a.ip) ? c : a), rps = [];
    for (const o of RS) for (const c of o.rpC) { const i = o.ifs[c.ifn]; if (i && i.pim && act(L, o, i) && seen.has(o.name) && walk(L, o.name, b.ip).ok) rps.push({ rp: i.ip, acl: c.acl, bidir: c.bidir, prio: c.prio, how: 'bsr', own: o, src: b.ip }); }
    C.bsr[r.name] = { bsr: b.ip, prio: b.prio, self: b.r === r, rps };
  }
}

// Auto-RP (Cisco) : les RP candidats s'annoncent sur 224.0.1.39, un mapping agent diffuse son choix sur 224.0.1.40.
// Ces deux groupes doivent circuler avant même de connaître un RP : il faut « autorp listener » ou des interfaces sparse-dense.
function autoRp(L) {
  const C = L.c, RS = routers(L), live = (r, ifn) => { const i = r.ifs[ifn]; return i && i.pim && act(L, r, i) ? i : null; };
  const carry = (a, ifn) => a.arL || a.ifs[ifn].pim === 'sparse-dense-mode';
  for (const r of RS) {
    const seen = new Set([r.name]), q = [r.name];
    while (q.length) { const a = L.R[q.shift()]; for (const [ifn, l] of Object.entries(C.nbr[a.name])) if (carry(a, ifn)) for (const n of l) if (!seen.has(n.r) && carry(L.R[n.r], n.ifn)) { seen.add(n.r); q.push(n.r); } }
    const ma = RS.filter(x => seen.has(x.name) && x.arD && live(x, x.arD)).map(x => x.ifs[x.arD].ip); if (!ma.length) continue;
    const best = {}; // le mapping agent ne garde, pour une même plage, que le candidat d'adresse la plus haute
    for (const x of RS) if (seen.has(x.name)) for (const c of x.arA) { const i = live(x, c.ifn); if (!i) continue; const k = c.acl ? JSON.stringify(x.acl[c.acl] || []) : '*'; if (!best[k] || i.ip > best[k].rp) best[k] = { rp: i.ip, acl: c.acl, bidir: c.bidir, prio: 0, how: 'auto', own: x, src: Math.max(...ma) }; }
    C.auto[r.name] = { ma: Math.max(...ma), rps: Object.values(best) };
  }
}
const dyn = (L, rn) => [...((L.c.bsr[rn] || {}).rps || []), ...((L.c.auto[rn] || {}).rps || [])];

// IGMP : membres connus de chaque interface. Un hôte v3 redescend en v2 quand le querier du réseau est en v2 : il perd le choix de la source.
function igmp(L) {
  const C = L.c; for (const r of routers(L)) C.memb[r.name] = {};
  for (const [k, sg] of Object.entries(C.segs)) {
    const q = C.qr[k]; if (!q) continue;
    for (const { r, i } of sg.rt) {
      if (!i.pim) continue; const out = C.memb[r.name][i.name] = [];
      const add = (g, s, by, v, kind) => { if (isSsm(r, g) && s == null) return; if (i.acg && kind === 'host' && !aclOk(r, i.acg, g)) return; if (!out.some(e => e.g === g && e.s === s && e.kind === kind)) out.push({ g, s, by, v, kind }); };
      for (const h of sg.hs) for (const w of h.want) {
        const v = Math.min(h.force || 3, q.i.igv, i.igv, w.v || 3); add(ip2n(w.g), w.src && v === 3 ? ip2n(w.src) : null, h.ip, v, 'host');
      }
      for (const o of sg.rt) for (const j of o.i.joins) add(j.g, j.s != null && Math.min(o.i.igv, i.igv) === 3 ? j.s : null, o.i.ip, Math.min(o.i.igv, i.igv), o.r === r ? 'local' : 'host');
      for (const j of i.stat) add(j.g, j.s ?? null, 0, i.igv, 'static');
    }
  }
}

// ---------------------------------------------------------------- arbre partagé (*,G) de PIM sparse mode
function star(L, g) {
  const C = L.c, T = C.star[g] = {}; const q = [];
  const node = (r, m) => T[r.name] ||= { r, rp: m.rp, isRp: !!(m.rp && ownsRp(L, r, m.rp)), rpf: null, oil: {}, loc: false, up: null, map: m.m };
  const enter = n => { if (n.done) return; n.done = true; if (!n.isRp && n.rp) { n.rpf = rpf(L, n.r, n.rp); q.push(n); } };
  for (const r of routers(L)) {
    if (!r.mc) continue; const m = modeOf(L, r, g); if (m.k !== 'S' && m.k !== '0') continue;
    for (const [ifn, l] of Object.entries(C.memb[r.name])) for (const e of l) if (e.g === g && e.s == null && C.dr[segKey(r.ifs[ifn])].r === r) { const n = node(r, m); n.oil[ifn] = e.kind; n.loc = true; if (e.kind === 'local') n.self = true; enter(n); }
  }
  while (q.length) {
    const n = q.shift(); if (!n.rpf || !n.rpf.ok || n.rpf.direct) continue;
    const o = owner(L, n.rpf.nbr); if (!o || !o.r.mc) continue; const m = modeOf(L, o.r, g);
    if (m.k !== 'S' || m.rp !== n.rp) { if (m.k === 'S') C.bad.push({ rn: o.r.name, msg: `%PIM-6-INVALID_RP_JOIN: Received (*, ${n2ip(g)}) Join from ${n2ip(n.r.ifs[n.rpf.ifn].ip)} for invalid RP ${n2ip(n.rp)}` }); continue; }
    const u = node(o.r, m); u.oil[o.i.name] ||= 'pim'; n.up = { rn: o.r.name, ifn: o.i.name }; enter(u);
  }
}
const starRoot = (T, rn) => { for (let t = 0, c = rn; t < 16 && T[c]; t++) { if (T[c].isRp) return c; if (!T[c].up) return null; c = T[c].up.rn; } return null; };

// ---------------------------------------------------------------- arbre source (S,G) : enregistrement, MSDP, jonctions, bascule
function srcTree(L, x) {
  const C = L.c, { s, g } = x, key = s + '|' + g, T = C.star[g] || {}, N = {};
  const X = C.sg[key] = { ...x, N, fhr: null, reg: null, has: {}, stuck: false };
  const node = r => N[r.name] ||= { r, oil: {}, rpf: null, T: false, join: false, f: {} };
  // Remonte vers la source en posant l'état (S,G) à chaque saut ; vrai si l'arbre atteint le réseau de la source
  const join = (r, from, seen = []) => {
    if (seen.includes(r.name) || !r.mc) return false; const n = node(r); if (from) n.oil[from] = 'pim'; n.join = true;
    if (n.res != null) return n.res; n.rpf = rpf(L, r, s);
    if (n.rpf.self || n.rpf.direct) return n.res = n.T = !x.ghost && (n.rpf.self || n.rpf.ok);
    if (!n.rpf.ok) return n.res = false;
    const o = owner(L, n.rpf.nbr); return n.res = n.T = !!o && join(o.r, o.i.name, seen.concat(r.name));
  };
  const seg = x.seg && C.segs[x.seg]; let F = null;
  if (x.at) F = L.R[x.at]; else if (seg) { const d = C.dr[x.seg]; if (d && d.r.mc) F = d.r; }
  if (F && F.mc) {
    X.fhr = F.name; const n = node(F); n.rpf = rpf(L, F, s); n.T = true; n.res = true; n.f.F = true;
    const m = modeOf(L, F, g); X.mode = m.k;
    if (m.k === 'S') {
      const w = walk(L, F.name, m.rp), Rp = w.ok && w.at.kind === 'router' ? w.at : null, i = Rp && ownsRp(L, Rp, m.rp), m2 = Rp && Rp.mc ? modeOf(L, Rp, g) : null;
      if (Rp && i.pim && m2 && m2.k === 'S' && m2.rp === m.rp) { X.reg = Rp.name; X.has[Rp.name] = 'reg'; } else X.stuck = true;
    } else if (m.k === 'M') n.f.F = false; else if (m.k === '0') n.f.F = false;
  }
  if (X.reg) for (const sa of msdpFlood(L, X.reg, s, g)) { X.has[sa.at] = X.has[sa.at] || 'msdp'; (C.sa[sa.at] ||= []).push(sa); }
  // Les RP qui ont des membres rejoignent la source
  for (const [rn, how] of Object.entries(X.has)) {
    const r = L.R[rn], t = T[rn], want = t && Object.keys(t.oil).length;
    if (how === 'msdp' && !want) { delete X.has[rn]; continue; }
    const n = node(r); n.f[how === 'msdp' ? 'M' : 'A'] = how === 'msdp' || Object.keys(r.msdp.peers).length > 0;
    if (want) join(r); else if (!n.rpf) n.rpf = rpf(L, r, s);
    if (how === 'msdp' && !n.T) delete X.has[rn];
  }
  // Membres SSM (ou membres v3 qui ont choisi leur source)
  for (const r of routers(L)) if (r.mc) for (const [ifn, l] of Object.entries(C.memb[r.name])) for (const e of l) if (e.g === g && e.s === s && C.dr[segKey(r.ifs[ifn])].r === r) { join(r); const n = node(r); n.oil[ifn] = e.kind; n.f.I = true; n.loc = true; }
  if (x.ghost) return;
  // Derniers routeurs : trafic reçu par l'arbre partagé, puis bascule vers l'arbre source
  const shared = rn => { const root = starRoot(T, rn); return !!root && !!X.has[root]; };
  for (const t of Object.values(T)) {
    if (!t.loc) continue; t.rx ||= {};
    if (t.r.name === X.fhr) { continue; }
    if (!shared(t.r.name)) continue; t.rx[s] = true;
    if (t.r.spt === 'infinity') continue;
    const had = N[t.r.name] && N[t.r.name].join; join(t.r); if (!had && !t.isRp) N[t.r.name].f.J = true;
  }
  // Élagage de la source sur l'arbre partagé quand les deux arbres n'arrivent pas par le même voisin
  const cut = {};
  for (const t of Object.values(T)) {
    const n = N[t.r.name]; if (!t.loc || !n || !n.T || !t.up || !n.join) continue; if (n.rpf.nbr === t.rpf.nbr) continue;
    let c = t; while (c && c.up) { const u = T[c.up.rn], un = N[c.up.rn]; if (un && un.oil[c.up.ifn] === 'pim' && un.join && !u.isRp) break; (cut[c.up.rn] ||= new Set()).add(c.up.ifn); if (u.isRp || Object.keys(u.oil).some(o => !cut[c.up.rn].has(o))) break; c = u; }
  }
  for (const [rn, set] of Object.entries(cut)) if (!N[rn] && !T[rn].isRp) { const n = node(L.R[rn]); n.f.R = true; n.rpf = T[rn].rpf; n.T = false; }
  // Interfaces de sortie : celles jointes explicitement, plus celles héritées de (*,G), moins l'entrée et les branches élaguées
  for (const n of Object.values(N)) {
    const t = T[n.r.name]; if (t) for (const [o, k] of Object.entries(t.oil)) if (!(cut[n.r.name] && cut[n.r.name].has(o)) && !n.oil[o]) n.oil[o] = k;
    if (n.rpf && !n.rpf.self) delete n.oil[n.rpf.ifn];
    n.f.P = !Object.keys(n.oil).length;
  }
}

// ---------------------------------------------------------------- MSDP (RFC 3618)
function msdpSess(L) {
  const C = L.c;
  const srcIp = (r, ip, p) => { if (p.cs) { const i = r.ifs[p.cs]; return i && act(L, r, i) ? i.ip : null; } const e = lpm(C.rib[r.name], ip); return e ? r.ifs[e.nhs[0].ifn].ip : null; };
  for (const r of routers(L)) {
    const o = C.msdp[r.name] = {};
    for (const [ipS, p] of Object.entries(r.msdp.peers)) {
      const ip = ip2n(ipS), src = srcIp(r, ip, p), e = o[ipS] = { ip, src, st: src != null && src < ip ? 'Connect' : 'Listen', B: null, why: '' };
      if (p.shut) { e.st = 'Shutdown'; e.why = 'ip msdp shutdown'; continue; }
      if (src == null) { e.st = 'Inactive'; e.why = 'pas de source ou pas de route'; continue; }
      const w = owner(L, ip), B = w && w.r; if (!B || !walk(L, r.name, ip).ok) { e.why = `${ipS} injoignable`; continue; }
      const bp = B.msdp.peers[n2ip(src)]; if (!bp || bp.shut) { e.why = `${B.name} n'a pas de pair ${n2ip(src)}`; continue; }
      if (srcIp(B, src, bp) !== ip) { e.why = `${B.name} se connecte depuis une autre adresse que ${ipS}`; continue; }
      if (!walk(L, B.name, src).ok) { e.why = `pas de retour vers ${n2ip(src)}`; continue; }
      if ((p.pw || '') !== (bp.pw || '')) { e.why = 'mot de passe MD5 différent'; continue; }
      e.st = 'Up'; e.B = B.name;
    }
  }
}
const meshOf = (r, ip) => Object.keys(r.msdp.mesh).find(m => r.msdp.mesh[m].includes(ip)) || null;
// Diffusion d'un message Source-Active : adresse du RP d'origine = originator-id s'il est configuré, sinon l'adresse du RP
function msdpFlood(L, from, s, g) {
  const C = L.c, R0 = L.R[from], oi = R0.msdp.orig && R0.ifs[R0.msdp.orig], rp = oi && oi.ip != null ? oi.ip : modeOf(L, R0, g).rp, out = [], seen = new Set([from]), q = [{ rn: from, mesh: null }];
  while (q.length) {
    const c = q.shift(), r = L.R[c.rn];
    for (const [ipS, e] of Object.entries(C.msdp[c.rn])) {
      if (e.st !== 'Up') continue; const mg = meshOf(r, ipS); if (mg && mg === c.mesh) continue;
      if (seen.has(e.B)) continue; const B = L.R[e.B], me = n2ip(e.src);
      if (ownsRp(L, B, rp)) { C.bad.push({ rn: null, key: e.B + '|rpf|' + s + '|' + g, own: e.B }); (C.saBad ||= {})[e.B] = (C.saBad[e.B] || 0) + 1; continue; } // l'origine annoncée est ma propre adresse : rejet
      seen.add(e.B); out.push({ at: e.B, s, g, rp, peer: me }); q.push({ rn: e.B, mesh: meshOf(B, me) });
    }
  }
  return out;
}

// ---------------------------------------------------------------- PIM bidirectionnel (RFC 5015) : un DF par lien et par RP
function dfElect(L) {
  const C = L.c, rps = {};
  for (const r of routers(L)) if (r.bidir) for (const m of [...r.rps, ...dyn(L, r.name)]) if (m.bidir) (rps[m.rp] ||= []).push(r);
  for (const [rpS, RS] of Object.entries(rps)) for (const [k, sg] of Object.entries(C.segs)) {
    const P = sg.rt.filter(x => x.i.pim && RS.includes(x.r)); if (!P.length) continue;
    const met = x => { const e = lpm(C.rib[x.r.name], +rpS); return e ? { ad: e.ad, met: e.met } : { ad: 255, met: 1e9 }; };
    const w = P.reduce((a, b) => { const A = met(a), B = met(b); return B.ad < A.ad || (B.ad === A.ad && (B.met < A.met || (B.met === A.met && b.i.ip > a.i.ip))) ? b : a; });
    C.df[rpS + '|' + k] = { r: w.r, i: w.i, ...met(w) };
  }
}
function bdTree(L, g) {
  const C = L.c, T = C.bd[g] = { N: {}, up: {} }, q = [];
  const node = (r, m) => T.N[r.name] ||= { r, rp: m.rp, isRp: !!ownsRp(L, r, m.rp), oil: {}, rpf: null, up: null, loc: false };
  const enter = n => { if (n.done) return; n.done = true; if (!n.isRp) { n.rpf = rpf(L, n.r, n.rp); q.push(n); } };
  for (const r of routers(L)) {
    if (!r.mc) continue; const m = modeOf(L, r, g); if (m.k !== 'B') continue; T.any = true;
    for (const [ifn, l] of Object.entries(C.memb[r.name])) for (const e of l) { const d = C.df[m.rp + '|' + segKey(r.ifs[ifn])]; if (e.g === g && d && d.r === r) { const n = node(r, m); n.oil[ifn] = e.kind; n.loc = true; if (e.kind === 'local') n.self = true; enter(n); } }
  }
  const next = n => { if (!n.rpf || !n.rpf.ok || n.rpf.direct) return null; const o = owner(L, n.rpf.nbr); if (!o || !o.r.mc) return null; const m = modeOf(L, o.r, g); return m.k === 'B' && m.rp === n.rp ? { o, m } : null; };
  while (q.length) { const n = q.shift(), u = next(n); if (!u) continue; const un = node(u.o.r, u.m); un.oil[u.o.i.name] ||= 'pim'; n.up = { rn: u.o.r.name, ifn: u.o.i.name }; enter(un); }
  // Un émetteur atteint-il le RP en remontant l'arbre par le DF de son réseau ?
  T.reach = seg => { const f = C.segs[seg]; let r = null; for (const x of f ? f.rt : []) { const m = x.r.mc ? modeOf(L, x.r, g) : { k: '' }; if (m.k === 'B' && C.df[m.rp + '|' + seg] && C.df[m.rp + '|' + seg].r === x.r) r = { r: x.r, m }; } for (let t = 0; r && t < 16; t++) { if (ownsRp(L, r.r, r.m.rp)) return true; const u = next({ rpf: rpf(L, r.r, r.m.rp), rp: r.m.rp }); r = u ? { r: u.o.r, m: u.m } : null; } return false; };
}

// ---------------------------------------------------------------- commutateur : IGMP snooping
// Sans requêtes périodiques (ni routeur PIM, ni querier), les abonnements expirent et le flux n'est plus copié vers les récepteurs.
function snoop(L) {
  const C = L.c;
  for (const w of Object.values(L.R)) {
    if (w.kind !== 'switch') continue; const v = w.vlan, vl = w.sn.vl[v] || {}, svi = w.ifs['Vl' + v], o = C.snoop[w.name] = { on: w.sn.on && !vl.off, q: null, mr: [], gr: {}, own: null };
    const hs = p => Object.values(L.H).concat(Object.values(L.R).filter(x => x.kind === 'host')).find(h => h.name === p.to);
    for (const p of w.ports) { const [rn, ifn] = String(p.to || '').split(':'), r = L.R[rn]; if (r && r.kind === 'router' && r.ifs[ifn] && act(L, r, r.ifs[ifn]) && r.ifs[ifn].pim) { o.mr.push({ p: p.p, how: 'dynamic' }); if (!o.q || r.ifs[ifn].ip < o.q.ip) o.q = { ip: r.ifs[ifn].ip, v: r.ifs[ifn].igv, port: p.p }; } }
    for (const p of vl.mr || []) if (!o.mr.some(x => x.p === p)) o.mr.push({ p, how: 'static' });
    const qa = w.sn.q.addr ?? vl.qaddr ?? (svi && !svi.shut ? svi.ip : null);
    if (!o.q && (w.sn.q.on || vl.q) && qa != null) { o.q = { ip: qa, v: w.sn.q.ver, port: 'Switch' }; o.own = true; }
    const seen = o.q || o.mr.length; // un port routeur statique suffit à garder les rapports et le flux
    for (const p of w.ports) { const h = hs(p); if (h && o.q) for (const x of h.want) (o.gr[x.g] ||= { v: Math.min(o.q.v, x.v || 3), ports: [], how: 'igmp' }).ports.push(p.p); }
    for (const [g, ps] of Object.entries(vl.stat || {})) { const e = o.gr[g] ||= { v: 0, ports: [], how: 'user' }; ps.forEach(p => { if (!e.ports.includes(p)) e.ports.push(p); }); }
    // Ports qui reçoivent une copie du flux d'un groupe
    o.fwd = g => !o.on ? w.ports.map(p => p.p) : [...new Set([...((o.gr[g] || {}).ports || []), ...(seen ? o.mr.map(x => x.p) : [])])];
    o.portOf = id => (w.ports.find(p => p.to === id) || {}).p;
  }
}
function swOk(L, h, g) { for (const w of Object.values(L.R)) if (w.kind === 'switch') { const o = L.c.snoop[w.name], p = o.portOf(h.name); if (p) return o.fwd(g).includes(p); } return true; }

// ---------------------------------------------------------------- qui reçoit quoi ?
function deliver(L) {
  const C = L.c;
  const lan = (seg, g, wantS) => { // sources reçues sur un réseau pour un groupe
    const out = []; const d = C.dr[seg];
    for (const x of C.src) {
      if (x.g !== g || (wantS != null && x.s !== wantS)) continue; if (x.seg === seg) { out.push(x.s); continue; }
      const bd = C.bd[g]; if (bd && bd.any) { const n = Object.values(bd.N).find(z => z.loc && Object.keys(z.oil).some(i => z.oil[i] !== 'pim' && segKey(z.r.ifs[i]) === seg)); if (n) { let c = n; for (let t = 0; c && t < 16 && !c.isRp; t++) c = c.up ? bd.N[c.up.rn] : null; if (c && c.isRp && bd.reach(x.seg)) out.push(x.s); continue; } }
      if (!d) continue; const n = C.sg[x.s + '|' + g] && C.sg[x.s + '|' + g].N[d.r.name], t = (C.star[g] || {})[d.r.name];
      if ((t && t.oil[d.i.name] && ((t.rx || {})[x.s] || (n && n.T))) || (n && n.T && n.oil[d.i.name])) out.push(x.s);
    }
    return out;
  };
  C.lan = lan;
  for (const h of hostsOf(L)) for (const w of h.want) {
    const seg = pk(netOf(h.ip, h.mask), h.mask), g = ip2n(w.g), d = C.dr[seg]; let got = lan(seg, g, null).filter(s => s !== h.ip);
    const pure = w.src && d && Math.min(h.force || 3, C.qr[seg].i.igv, d.i.igv) === 3; if (pure) got = got.filter(s => s === ip2n(w.src));
    if (!swOk(L, h, w.g)) got = [];
    C.rx[h.name + '|' + w.g] = [...new Set(got)];
  }
}
// Réponses à un ping vers un groupe : routeurs abonnés par « ip igmp join-group » et hôtes qui répondent
function pingMc(L, rn, ip, g) {
  L.st.pings = L.st.pings.filter(p => !(p.ip === ip && p.g === g)); L.st.pings.push({ ip, g, until: Date.now() + 180000 }); compute(L);
  const C = L.c, out = [];
  for (const r of routers(L)) for (const i of Object.values(r.ifs)) if (i.pim && act(L, r, i) && i.joins.some(j => j.g === g && (j.s == null || j.s === ip)) && (r.name === rn || C.lan(segKey(i), g, ip).length) && walk(L, r.name, ip).ok) out.push(i.ip);
  return out;
}

// ---------------------------------------------------------------- table de routage multicast (show ip mroute)
function entries(L) {
  const C = L.c, now = Date.now(), keep = new Set(), G40 = ip2n('224.0.1.40');
  const t0 = k => { keep.add(k); return L.st.t[k] ||= now; };
  for (const r of routers(L)) {
    const M = C.mr[r.name] = []; if (!r.mc) continue; const isSel = i => i.pim && act(L, r, i);
    const oils = (o, k) => Object.entries(o).map(([ifn, kind]) => ({ ifn, kind, t: t0(k + '|' + ifn) }));
    const gs = new Set([...Object.keys(C.star), ...Object.keys(C.sg).map(k => k.split('|')[1]), ...Object.keys(C.bd)].map(Number));
    for (const g of [...gs].sort((a, b) => a - b)) {
      const m = modeOf(L, r, g), T = (C.star[g] || {})[r.name], SG = Object.values(C.sg).filter(x => x.g === g && x.N[r.name]);
      if (m.k === 'B') { const n = C.bd[g].N[r.name]; if (n) { const k = r.name + '|*|' + g, oil = oils(n.oil, k); if (n.rpf) oil.push({ ifn: n.rpf.ifn, bidir: true, t: t0(k) }); M.push({ s: null, g, rp: n.rp, flags: 'B' + (n.loc ? 'C' : '') + (n.self ? 'L' : ''), bidir: true, iif: n.rpf ? n.rpf.ifn : null, nbr: n.rpf ? n.rpf.nbr : 0, oil, t: t0(k) }); } continue; }
      if (m.k !== 'M' && (T || SG.length)) {
        const k = r.name + '|*|' + g, f = T ? T.rpf : m.rp && !ownsRp(L, r, m.rp) ? rpf(L, r, m.rp) : null, oil = T ? oils(T.oil, k) : [], reg = SG.some(x => x.fhr === r.name && x.mode === 'S');
        const jo = T && T.loc && r.spt !== 'infinity' && !T.isRp;
        M.push({ s: null, g, rp: m.rp || 0, flags: 'S' + (jo ? 'J' : '') + (oil.length ? '' : 'P') + (T && T.loc ? 'C' : '') + (T && T.self ? 'L' : '') + (reg ? 'F' : ''), iif: f && (f.ok || f.show) ? f.ifn : null, nbr: f && (f.ok || f.show) ? f.nbr : 0, oil, t: t0(k), stop: SG.length > 0, src: SG.length });
      }
      for (const x of SG.sort((a, b) => a.s - b.s)) {
        const n = x.N[r.name], k = r.name + '|' + x.s + '|' + g, f = n.rpf || {}, see = f.ok || f.show, oil = oils(n.oil, k), ss = m.k === 'M';
        const fl = (ss ? 's' : '') + (n.f.P ? 'P' : '') + (n.f.R ? 'R' : '') + (n.f.F ? 'F' : '') + (n.f.J ? 'J' : '') + (n.f.M ? 'M' : '') + (n.T ? 'T' : '') + (n.f.I ? 'I' : '') + (n.f.A ? 'A' : '');
        M.push({ s: x.s, g, flags: fl || (n.join ? '' : 'P'), iif: see ? f.ifn : null, nbr: see && !f.direct && !f.self ? f.nbr : 0, reg: x.fhr === r.name && x.stuck, oil, t: t0(k), kbps: x.kbps, size: x.size, flow: n.T || !!x.has[r.name], id: x.id });
      }
    }
    for (const m of [...r.rps, ...dyn(L, r.name)]) if (m.bidir && r.bidir) {
      const f = ownsRp(L, r, m.rp) ? null : rpf(L, r, m.rp), own = m.own || r, e = ((m.acl && own.acl[m.acl]) || [{ act: 'permit', p: 0xE0000000, w: 0x0FFFFFFF }]).find(z => z.act === 'permit'); if (!e) continue;
      const iifs = Object.values(r.ifs).filter(isSel).filter(i => (f && f.ifn === i.name) || (C.df[m.rp + '|' + segKey(i)] || {}).r === r).map(i => i.name);
      M.push({ s: null, g: e.p, len: 32 - bits(e.w), rp: m.rp, flags: 'B', bidir: true, wide: true, iif: f && (f.ok || f.show) ? f.ifn : null, nbr: f && (f.ok || f.show) ? f.nbr : 0, iifs, t: t0(r.name + '|*|' + e.p + '/') });
    }
    // Tout routeur IOS XE rejoint 224.0.1.40 (Auto-RP discovery) sur sa première interface PIM
    const i1 = Object.values(r.ifs).find(isSel);
    if (i1) { const m = modeOf(L, r, G40), f = m.rp && !ownsRp(L, r, m.rp) ? rpf(L, r, m.rp) : null; M.push({ s: null, g: G40, rp: m.rp || 0, flags: m.k === 'B' ? 'BCL' : 'SJCL', iif: f && (f.ok || f.show) ? f.ifn : null, nbr: f && (f.ok || f.show) ? f.nbr : 0, oil: [{ ifn: i1.name, kind: 'local', t: t0(r.name + '|*|40') }], t: t0(r.name + '|*|40') }); }
    for (const [ifn, l] of Object.entries(C.nbr[r.name])) for (const n of l) t0('n|' + r.name + '|' + ifn + '|' + n.ip);
    for (const [ip, e] of Object.entries(C.msdp[r.name])) { t0('m|' + r.name + '|' + ip + '|' + e.st); }
    for (const l of Object.values(C.memb[r.name])) for (const e of l) t0('g|' + r.name + '|' + e.g + '|' + e.s);
    for (const a of C.sa[r.name] || []) t0('a|' + r.name + '|' + a.s + '|' + a.g);
    for (const m of [...r.rps, ...dyn(L, r.name)]) t0('r|' + r.name + '|' + m.rp + '|' + (m.how || 'static'));
  }
  for (const k of Object.keys(L.st.t)) if (!keep.has(k)) delete L.st.t[k];
}

// ---------------------------------------------------------------- journaux (syslog) et debug
function emit(L, rn, line) { const r = L.R[rn]; if (L.quiet || !r) return; const s = stamp() + line; r.log.push(s); if (r.log.length > 200) r.log.shift(); if (!L.mute) r.out.push(s); }
function events(L) {
  const C = L.c, nb = {}, dr = {}, ms = {}, bad = {};
  for (const r of routers(L)) {
    for (const [ifn, l] of Object.entries(C.nbr[r.name])) { for (const n of l) nb[r.name + '|' + ifn + '|' + n2ip(n.ip)] = 1; const d = C.dr[segKey(r.ifs[ifn])]; if (d) dr[r.name + '|' + ifn] = d.i.ip; }
    for (const [ip, e] of Object.entries(C.msdp[r.name])) if (e.st === 'Up') ms[r.name + '|' + ip] = 1;
  }
  for (const b of C.bad) if (b.msg) bad[b.rn + '|' + b.msg] = 1;
  if (!L.quiet) {
    for (const k of Object.keys(nb)) if (!L.st.nb[k]) { const [rn, ifn, ip] = k.split('|'); emit(L, rn, `%PIM-5-NBRCHG: neighbor ${ip} UP on interface ${longIf(ifn)}`); }
    for (const k of Object.keys(L.st.nb)) if (!nb[k]) { const [rn, ifn, ip] = k.split('|'); emit(L, rn, `%PIM-5-NBRCHG: neighbor ${ip} DOWN on interface ${longIf(ifn)} non DR`); }
    for (const k of Object.keys(dr)) if (L.st.dr[k] !== dr[k]) { const [rn, ifn] = k.split('|'); emit(L, rn, `%PIM-5-DRCHG: DR change from neighbor ${n2ip(L.st.dr[k] || 0)} to ${n2ip(dr[k])} on interface ${longIf(ifn)}`); }
    for (const k of Object.keys(ms)) if (!L.st.ms[k]) { const [rn, ip] = k.split('|'); emit(L, rn, `%MSDP-5-PEER_UPDOWN: Session to peer ${ip} going up`); }
    for (const k of Object.keys(L.st.ms)) if (!ms[k]) { const [rn, ip] = k.split('|'); emit(L, rn, `%MSDP-5-PEER_UPDOWN: Session to peer ${ip} going down`); }
    for (const k of Object.keys(bad)) if (!L.st.bad[k]) { const i = k.indexOf('|'); emit(L, k.slice(0, i), k.slice(i + 1)); }
    debugLines(L);
  }
  Object.assign(L.st, { nb, dr, ms, bad }); L.st.dbg = dbgState(L);
}
// debug ip pim / debug ip igmp : ce qui vient de changer depuis le calcul précédent
function dbgState(L) {
  const o = {}; for (const r of routers(L)) { const a = o[r.name] = { g: {}, j: {} }; for (const [ifn, l] of Object.entries(L.c.memb[r.name])) for (const e of l) if (e.kind === 'host') a.g[ifn + '|' + e.g + '|' + (e.s ?? '')] = [e.v, e.by]; for (const m of L.c.mr[r.name]) if (!m.wide && m.iif && m.nbr && !/P/.test(m.flags)) a.j[(m.s ?? '*') + '|' + m.g] = [m.iif, m.nbr, m.rp || 0]; }
  return o;
}
function debugLines(L) {
  const cur = dbgState(L);
  for (const r of routers(L)) {
    const a = cur[r.name], b = (L.st.dbg || {})[r.name] || { g: {}, j: {} };
    if (r.dbg.igmp) { for (const k of Object.keys(a.g)) if (!b.g[k]) { const [ifn, g, s] = k.split('|'), [v, by] = a.g[k]; emit(L, r.name, `IGMP(0): Received v${v} Report on ${longIf(ifn)} from ${n2ip(by)} for ${v === 3 ? '1 group record' : n2ip(+g)}`); if (v === 3) emit(L, r.name, `IGMP(0): Received Group record for group ${n2ip(+g)}, mode ${s ? 1 : 2} from ${n2ip(by)} for ${s ? 1 : 0} sources`); } for (const k of Object.keys(b.g)) if (!a.g[k]) { const [ifn, g] = k.split('|'); emit(L, r.name, `IGMP(0): Deleting ${n2ip(+g)} on ${longIf(ifn)}`); } }
    if (r.dbg.pim) for (const [k, [ifn, nbr, rp]] of Object.entries(a.j)) if (!b.j[k]) { const [s, g] = k.split('|'); emit(L, r.name, `PIM(0): Insert (${s === '*' ? '*' : n2ip(+s)},${n2ip(+g)}) join in nbr ${n2ip(nbr)}'s queue`); emit(L, r.name, `PIM(0): Building Join/Prune packet for nbr ${n2ip(nbr)}`); emit(L, r.name, `PIM(0):  Adding v2 (${s === '*' ? n2ip(rp) + '/32' : n2ip(+s) + '/32'}, ${n2ip(+g)})${s === '*' ? ', WC-bit, RPT-bit' : ''}, S-bit Join`); emit(L, r.name, `PIM(0): Send v2 join/prune to ${n2ip(nbr)} (${longIf(ifn)})`); }
  }
}
// Horloge : les sources créées par un ping disparaissent de la table au bout de trois minutes
function tick(L) { const n = L.st.pings.length; if (!n) return false; const now = Date.now(); if (L.st.pings.every(p => p.until > now)) return false; compute(L); return true; }

// ---------------------------------------------------------------- running-config (texte canonique, sert aussi à write memory)
function aclLines(r, o) {
  for (const [n, l] of Object.entries(r.acl)) { o.push('ip access-list standard ' + n); l.forEach((e, k) => o.push(` ${(k + 1) * 10} ${e.act} ${n2ip(e.p)}${e.w ? ' ' + n2ip(e.w) : ''}`.replace('0.0.0.0 255.255.255.255', 'any'))); o.push('!'); }
}
function runText(r) {
  const o = ['!', 'version 17.12', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', '!', 'hostname ' + r.host, '!'];
  if (r.kind === 'switch') {
    if (!r.sn.on) o.push('no ip igmp snooping');
    for (const [v, x] of Object.entries(r.sn.vl)) { if (x.off) o.push(`no ip igmp snooping vlan ${v}`); if (x.imm) o.push(`ip igmp snooping vlan ${v} immediate-leave`); if (x.q) o.push(`ip igmp snooping vlan ${v} querier`); if (x.qaddr != null) o.push(`ip igmp snooping vlan ${v} querier address ${n2ip(x.qaddr)}`); for (const p of x.mr || []) o.push(`ip igmp snooping vlan ${v} mrouter interface ${longIf(p)}`); for (const [g, ps] of Object.entries(x.stat || {})) ps.forEach(p => o.push(`ip igmp snooping vlan ${v} static ${g} interface ${longIf(p)}`)); }
    const q = r.sn.q; if (q.on) o.push('ip igmp snooping querier'); if (q.addr != null) o.push('ip igmp snooping querier address ' + n2ip(q.addr)); if (q.ver !== 2) o.push('ip igmp snooping querier version ' + q.ver); if (q.int !== 60) o.push('ip igmp snooping querier query-interval ' + q.int);
    o.push('!'); for (const p of r.ports) o.push('interface ' + longIf(p.p), ...(p.desc ? [' description ' + p.desc] : []), ` switchport access vlan ${r.vlan}`, ' switchport mode access', '!');
    for (const i of Object.values(r.ifs)) o.push('interface ' + longIf(i.name), i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address', ...(i.shut ? [' shutdown'] : []), '!');
    o.push('end'); return o.join('\n');
  }
  if (r.mc) o.push('ip multicast-routing distributed', '!');
  for (const i of Object.values(r.ifs)) {
    o.push('interface ' + longIf(i.name)); if (i.desc) o.push(' description ' + i.desc);
    o.push(i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address');
    if (i.pim) o.push(' ip pim ' + i.pim); if (i.drp !== 1) o.push(' ip pim dr-priority ' + i.drp);
    for (const j of i.joins) o.push(` ip igmp join-group ${n2ip(j.g)}${j.s != null ? ' source ' + n2ip(j.s) : ''}`);
    for (const j of i.stat) o.push(` ip igmp static-group ${n2ip(j.g)}${j.s != null ? ' source ' + n2ip(j.s) : ''}`);
    if (i.acg) o.push(' ip igmp access-group ' + i.acg); if (i.igv !== 2) o.push(' ip igmp version ' + i.igv); if (i.qint !== 60) o.push(' ip igmp query-interval ' + i.qint);
    if (i.ospf) o.push(' ip ospf 1 area 0'); if (i.cost != null) o.push(' ip ospf cost ' + i.cost);
    if (i.shut) o.push(' shutdown'); o.push('!');
  }
  o.push('router ospf 1'); if (r.ospf.rid != null) o.push(' router-id ' + n2ip(r.ospf.rid)); for (const p of r.ospf.pass) o.push(' passive-interface ' + longIf(p)); o.push('!');
  if (r.bidir) o.push('ip pim bidir-enable');
  if (r.arL) o.push('ip pim autorp listener');
  for (const c of r.arA) o.push(`ip pim send-rp-announce ${longIf(c.ifn)} scope ${c.scope}${c.acl ? ' group-list ' + c.acl : ''}${c.bidir ? ' bidir' : ''}`);
  if (r.arD) o.push(`ip pim send-rp-discovery ${longIf(r.arD)} scope 16`);
  if (r.bsrC) o.push(`ip pim bsr-candidate ${longIf(r.bsrC.ifn)} 0${r.bsrC.prio ? ' ' + r.bsrC.prio : ''}`);
  for (const c of r.rpC) o.push(`ip pim rp-candidate ${longIf(c.ifn)}${c.acl ? ' group-list ' + c.acl : ''}${c.prio ? ' priority ' + c.prio : ''}${c.bidir ? ' bidir' : ''}`);
  for (const x of r.rps) o.push(`ip pim rp-address ${n2ip(x.rp)}${x.acl ? ' ' + x.acl : ''}${x.ovr ? ' override' : ''}${x.bidir ? ' bidir' : ''}`);
  if (r.ssm) o.push('ip pim ssm ' + (r.ssm === 'default' ? 'default' : 'range ' + r.ssm)); if (r.spt) o.push('ip pim spt-threshold ' + r.spt);
  for (const [ip, p] of Object.entries(r.msdp.peers)) { o.push(`ip msdp peer ${ip}${p.cs ? ' connect-source ' + longIf(p.cs) : ''}`); if (p.desc) o.push(`ip msdp description ${ip} ${p.desc}`); if (p.pw) o.push(`ip msdp password peer ${ip} ${p.pw}`); if (p.shut) o.push(`ip msdp shutdown ${ip}`); }
  for (const [m, l] of Object.entries(r.msdp.mesh)) l.forEach(ip => o.push(`ip msdp mesh-group ${m} ${ip}`));
  if (r.msdp.orig) o.push('ip msdp originator-id ' + longIf(r.msdp.orig));
  for (const s of r.routes) o.push(`ip route ${n2ip(s.p)} ${n2ip(s.m)} ${n2ip(s.nh)}${s.ad !== 1 ? ' ' + s.ad : ''}`);
  for (const s of r.mroutes) o.push(`ip mroute ${n2ip(s.p)} ${n2ip(s.m)} ${n2ip(s.nh)}${s.ad ? ' ' + s.ad : ''}`);
  o.push('!'); aclLines(r, o); o.push('end');
  return o.join('\n');
}
const saved = r => r.startup === runText(r) && r.startup !== r.init;

// ---------------------------------------------------------------- API des objectifs (c(L, api))
const N_ = x => typeof x === 'string' ? ip2n(x) : x;
const api = {
  n2ip, ip2n,
  R: (L, rn) => L.R[rn],
  nbr: (L, a, b) => Object.values(L.c.nbr[a] || {}).some(l => l.some(n => n.r === b)),
  rp: (L, rn, g) => { const m = modeOf(L, L.R[rn], N_(g)); return m.rp ? n2ip(m.rp) : null; },
  mode: (L, rn, g) => modeOf(L, L.R[rn], N_(g)).k,
  // sources reçues par un hôte pour un groupe ; avec src : cette source-là est reçue
  rx: (L, h, g, src) => { const l = L.c.rx[h + '|' + g] || []; return src ? l.includes(N_(src)) : l.length > 0; },
  only: (L, h, g, src) => { const l = L.c.rx[h + '|' + g] || []; return l.length === 1 && l[0] === N_(src); },
  mr: (L, rn, s, g) => (L.c.mr[rn] || []).find(e => e.g === N_(g) && !e.wide && (s === '*' ? e.s == null : e.s === N_(s))) || null,
  flag: (L, rn, s, g, f) => { const e = api.mr(L, rn, s, g); return !!e && [...f].every(x => e.flags.includes(x)); },
  oil: (L, rn, s, g, ifn) => { const e = api.mr(L, rn, s, g); return !!e && (e.oil || []).some(o => o.ifn === ifn); },
  rpf: (L, rn, ip) => rpf(L, L.R[rn], N_(ip)),
  rpfVia: (L, rn, ip, nbr) => { const f = rpf(L, L.R[rn], N_(ip)); return f.ok && f.nbr === N_(nbr); },
  dr: (L, seg) => (L.c.dr[seg] || { r: {} }).r.name || null,
  querier: (L, seg) => (L.c.qr[seg] || { r: {} }).r.name || null,
  df: (L, rp, seg) => (L.c.df[N_(rp) + '|' + seg] || { r: {} }).r.name || null,
  msdp: (L, a, b) => Object.values(L.c.msdp[a] || {}).some(e => e.st === 'Up' && e.B === b),
  sa: (L, rn, s, g) => (L.c.sa[rn] || []).some(a => a.s === N_(s) && a.g === N_(g)),
  memb: (L, rn, ifn, g) => ((L.c.memb[rn] || {})[ifn] || []).filter(e => e.g === N_(g)),
  route: (L, rn, ip) => lpm(L.c.rib[rn], N_(ip)),
  reach: (L, rn, ip) => walk(L, rn, N_(ip)).ok,
  snoop: (L, sw) => L.c.snoop[sw],
  saved: (L, ...rs) => rs.every(rn => saved(L.R[rn])),
};

Object.assign(NS, { ip2n, n2ip, bits, validMask, len2mask, netOf, pk, pad, lpad, hms, isMc, two, MON, stamp, normIf, longIf, clone, mcMac, mkIf, createLab, snapshot, restore, routers, hostsOf, up, act, segKey, owner, lpm, walk, rpf, aclOk, isSsm, rpFor, modeOf, ownsRp, starRoot, meshOf, dyn, compute, pingMc, emit, tick, runText, saved, api });
})(typeof window !== 'undefined' ? window : globalThis);

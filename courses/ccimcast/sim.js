/* Uptime — cours CCIE Multicast (1.6 et part multicast de 1.2.b) : modèle pur (sans DOM) d'un réseau multicast dual-stack de style Cisco IOS XE 17.9.
   Ici : équipements, routage unicast IPv4, RPF (unicast, ip mroute, multipath), correspondances groupe-RP (statique, Auto-RP, BSR), IGMP,
   frontières (ip multicast boundary), filtres des ports de commutateur, MSDP, IGMP et PIM snooping, journaux, configuration, API des objectifs.
   sim-tree.js porte les arbres (communs aux deux familles), sim-v6.js toute la partie IPv6, engine*.js l'interpréteur.
   Espace de noms : G.XMC. Rien n'est propre à une mission : createLab accepte n'importe quelle définition. */
(function (G) {
'use strict';
const NS = G.XMC = G.XMC || {};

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
// bnd : frontières { both, in, out } = { acl, fa } ; champs IPv6 : v6 (adresses), ll (lien local), pim6 (faux si « no ipv6 pim »), b6 (portée de la frontière)
const mkIf = name => ({ name, ip: null, mask: null, shut: false, desc: '', ospf: false, cost: null, pim: null, drp: 1, igv: 2, joins: [], stat: [], qint: 60, acg: null, bnd: {}, bsrB: false,
  v6: [], ll: null, pim6: true, drp6: 1, o6: false, c6: null, j6: [], s6: [], ag6: null, b6: null, bsrB6: false });
const mkR = name => ({ name, host: name, kind: 'router', ifs: {}, routes: [], mroutes: [], acl: {}, ospf: { rid: null, pass: [] }, mc: false, ssm: null, spt: null, rps: [], bsrC: null, rpC: [], arA: [], arD: null, arL: false, rpaf: [], mpath: null, six: { ur: false, mc: false, rps: [], anyc: [], bsrC: null, rpC: [], spt: null, routes: [], acl: {}, mp: true, emb: true, rid: null, pass: [] }, msdp: { peers: {}, mesh: {}, orig: null }, dbg: {}, log: [], out: [], startup: null, init: null });
const mkSw = (name, s) => ({ name, host: name, kind: 'switch', vlan: s.vlan, ports: clone(s.ports).map(p => ({ flt: null, max: null, act: 'deny', ...p })), ifs: {}, sn: { on: true, vl: {}, q: { on: false, addr: null, ver: 2, int: 60 } }, sn6: { on: false, q: false }, ps: { on: false, vl: {}, flood: true }, model: s.model || 'C9300', vname: s.vname || null, prof: {}, dbg: {}, log: [], out: [], startup: null, init: null });
const isG6 = g => String(g).includes(':'), nrm = w => ({ ...w, g: isG6(w.g) ? NS.f6(NS.p6(w.g)) : w.g, ...(w.src && isG6(w.src) ? { src: NS.f6(NS.p6(w.src)) } : {}) });
const mkH = (name, s) => ({ name, host: s.hostname || name.toLowerCase(), kind: 'host', ip: ip2n(s.ip.split('/')[0]), mask: len2mask(+s.ip.split('/')[1]), gw: s.gw ? ip2n(s.gw) : null, ip6: s.ip6 ? NS.p6(s.ip6.split('/')[0]) : null, gw6: s.gw6 || null, mac: s.mac || 'bc:24:11:0a:' + s.ip.split('/')[0].split('.').slice(2).map(x => (+x).toString(16).padStart(2, '0')).join(':'), send: clone(s.send || []).map(nrm), want: clone(s.want || []).map(nrm), force: 0, label: s.label || '', log: [], out: [], ifs: {}, files: clone(s.files || {}) });

function createLab(spec) {
  const L = { spec, R: {}, st: { t: {}, nb: {}, dr: {}, ms: {}, bad: {}, pings: [], dbg: {} }, quiet: true, mute: false, c: null, c6: null };
  for (const [rn, rs] of Object.entries(spec.routers)) {
    if (rs.kind === 'host') { L.R[rn] = mkH(rn, rs); continue; }
    const r = rs.kind === 'switch' ? mkSw(rn, rs) : mkR(rn);
    for (const [ifn, v] of Object.entries(rs.ifs || {})) {
      const i = mkIf(ifn); if (v.ip) { const [a, l] = v.ip.split('/'); i.ip = ip2n(a); i.mask = len2mask(+l); }
      if (r.kind === 'router') i.ospf = v.ospf !== false; if (v.ip6) { i.v6 = [].concat(v.ip6).map(a => { const [x, l] = a.split('/'); return NS.f6(NS.p6(x)) + '/' + l; }); i.o6 = v.ospf6 !== false; } if (v.ll) i.ll = NS.f6(NS.p6(v.ll)); i.desc = v.desc || ''; r.ifs[ifn] = i;
    }
    if (r.kind === 'router' && Object.values(r.ifs).some(i => i.v6.length)) r.six.ur = true;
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
  const L = { spec, R: o.R, H: o.H || {}, st: o.st, quiet: true, mute: true, c: null, c6: null };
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
// Chemins de coût égal : sans multipath, le voisin PIM d'adresse la plus haute ; avec, un hachage choisit (le calcul exact de Cisco n'est pas public :
// seules ses propriétés sont reproduites, dont la polarisation : une même clé donne le même choix sur chaque routeur, sauf en next-hop-based).
const mix = n => { let x = n >>> 0; x ^= x >>> 16; x = Math.imul(x, 0x45d9f3b) >>> 0; x ^= x >>> 16; return x >>> 0; };
const fold = n => ((n >>> 24) ^ (n >>> 16) ^ (n >>> 8) ^ n) & 255;
function ecmp(list, mode, ip, g) { // list : [{ ifn, nh, k }], k = valeur numérique du voisin
  const l = list.slice().sort((a, b) => a.k - b.k); if (l.length < 2) return l[0];
  if (!mode) return l[l.length - 1]; const h = k => mix(mix(ip ^ Math.imul(g || 0, 87)) ^ mix(Math.imul(k, 87) + 87)); if (mode === 'nh') return l.reduce((a, b) => h(b.k) > h(a.k) ? b : a);
  return l[(fold(ip) ^ (mode === 'sg' ? fold(g || 0) : 0)) % l.length];
}
function rpf(L, r, ip, g) {
  const rib = L.c.rib[r.name], e = lpm(rib, ip); let m = null; const N = L.c.nbr[r.name] || {}, isN = (ifn, a) => (N[ifn] || []).some(n => n.ip === a);
  for (const x of r.mroutes) { const c = rib.find(z => z.code === 'C' && netOf(x.nh, z.m) === z.p); if (c && netOf(ip, x.m) === x.p && (!m || x.m > m.m)) m = { ...x, ifn: c.nhs[0].ifn }; }
  if (Object.values(r.ifs).some(i => act(L, r, i) && i.ip === ip)) return { ok: true, self: true, ifn: e.nhs[0].ifn, p: e.p, m: e.m, type: 'unicast (connected)', nbr: 0 };
  let f = null;
  if (m && (!e || m.ad <= e.ad)) f = { ifn: m.ifn, nbr: m.nh, p: m.p, m: m.m, type: 'multicast (static)' };
  else if (e) {
    const all = e.nhs.map(h => ({ ...h, k: h.nh || 0 })), ok = all.filter(h => h.nh != null && isN(h.ifn, h.nh)), h = ecmp(ok.length ? ok : all, r.mpath, ip, g);
    f = { ifn: h.ifn, nbr: h.nh ?? ip, direct: h.nh == null, p: e.p, m: e.m, type: e.code === 'C' ? 'unicast (connected)' : e.code === 'S' ? 'unicast (static)' : 'unicast (ospf 1)', ecmp: ok.length > 1 };
  }
  if (!f) return { ok: false, why: 'noroute' };
  if (!r.ifs[f.ifn].pim) return { ...f, ok: false, why: 'nopim' };
  if (!f.direct && !isN(f.ifn, f.nbr)) return { ...f, ok: false, why: 'nonbr', show: true };
  if (g != null && !bndOk(r, r.ifs[f.ifn], g, 'in', ip)) return { ...f, ok: false, why: 'bnd' };
  return { ...f, ok: true };
}

// ---------------------------------------------------------------- listes d'accès standard (portée d'un RP, plage SSM)
const aclHit = (l, ip) => { for (const e of l || []) if (((ip ^ e.p) & ~e.w) === 0) return e; return null; };
const aclOk = (r, name, ip) => { if (!name) return { len: 4 }; const e = aclHit(r.acl[name], ip); return e && e.act === 'permit' ? { len: 32 - bits(e.w) } : null; };
const isSsm = (r, g) => !!r.ssm && (r.ssm === 'default' ? (g >>> 24) === 232 : !!aclOk(r, r.ssm, g));
// Une ACL désignée mais absente ne filtre rien
const aclPass = (r, name, ip) => { const l = r.acl[name]; if (!l) return true; const e = aclHit(l, ip); return !!e && e.act === 'permit'; };
// ip multicast boundary : both (sans mot-clé) vaut dans les deux sens ; in : trafic qui entre ; out : interface qui entrerait dans la liste de sortie
const bndOk = (r, i, g, dir) => ['both', dir].every(k => !i.bnd[k] || aclPass(r, i.bnd[k].acl, g));
// Une plage annoncée par Auto-RP ne traverse filter-autorp que si TOUTE la plage est permise
function rangeOk(l, p, w) {
  for (const e of l || []) { const inside = ((p ^ e.p) & ~e.w) === 0 && (w & ~e.w) === 0, touch = ((p ^ e.p) & ~(e.w | w)) === 0; if (inside) return e.act === 'permit'; if (touch && e.act === 'deny') return false; }
  return false;
}

// ---------------------------------------------------------------- point de rendez-vous d'un groupe
const ALLG = [{ act: 'permit', p: 0xE0000000, w: 0x0FFFFFFF }];
const ranges = (own, acl) => acl ? (own.acl[acl] || []).filter(e => e.act === 'permit') : ALLG;
// Fonction de hachage du BSR (RFC 7761, section 4.7.2) : un même groupe masqué donne le même RP sur tous les routeurs
const bsrHash = (g, len, rp) => { const m = BigInt(len2mask(len)), A = 1103515245n, B = 12345n; return Number(((A * ((A * (BigInt(g) & m) + B) ^ BigInt(rp)) + B) & 0x7FFFFFFFn)); };
// Statiques qui se chevauchent : l'adresse de RP la plus haute gagne. Correspondance apprise : plage la plus précise, puis priorité, hachage et adresse (BSR).
// Une correspondance apprise l'emporte sur une statique, sauf « override ».
function rpFor(L, r, g) {
  const st = r.rps.filter(x => aclOk(r, x.acl, g)).map(x => ({ ...x, how: 'static' })), top = l => l.length ? l.reduce((a, b) => b.rp > a.rp ? b : a) : null;
  const fs = top(st.filter(x => x.ovr)); if (fs) return fs;
  let b = null; const b0 = L.c.bsr[r.name];
  for (const x of dyn(L, r.name)) {
    const l = ranges(x.own, x.acl).filter(e => ((g ^ e.p) & ~e.w) === 0).map(e => 32 - bits(e.w)); if (!l.length) continue; if (x.acl && !aclOk(x.own, x.acl, g)) continue;
    const c = { ...x, len: Math.max(...l), h: x.how === 'bsr' ? bsrHash(g, b0.hash, x.rp) : 0 };
    if (!b || c.len > b.len || (c.len === b.len && (c.prio < b.prio || (c.prio === b.prio && (c.h > b.h || (c.h === b.h && c.rp > b.rp)))))) b = c;
  }
  return b || top(st);
}
// Mode d'un groupe sur un routeur : L (local au lien), M (SSM), S (sparse), 0 (sparse sans RP)
function modeOf(L, r, g) {
  if ((g >>> 8) === 0xE00000) return { k: 'L' }; if (isSsm(r, g)) return { k: 'M' };
  const rp = rpFor(L, r, g); return rp ? { k: 'S', rp: rp.rp, m: rp } : { k: '0', rp: 0 };
}
const ownsRp = (L, r, rp) => Object.values(r.ifs).find(i => act(L, r, i) && i.ip === rp) || null;

// ---------------------------------------------------------------- calcul complet
function compute(L) {
  const segs = segments(L), C = L.c = { segs, rib: null, nbr: {}, dr: {}, qr: {}, bsr: {}, memb: {}, star: {}, sg: {}, auto: {}, msdp: {}, sa: {}, rx: {}, mr: {}, tx: [], bad: [], snoop: {} };
  C.rib = ribs(L, segs); const RS = routers(L), now = Date.now(); L.st.pings = L.st.pings.filter(p => p.until > now);
  // Voisins PIM, DR (priorité puis adresse la plus haute), querier IGMP (adresse la plus basse)
  for (const r of RS) C.nbr[r.name] = {};
  for (const [k, sg] of Object.entries(segs)) {
    const P = sg.rt.filter(x => x.i.pim); if (!P.length) continue;
    for (const a of P) C.nbr[a.r.name][a.i.name] = P.filter(b => b !== a && !a.i.name.startsWith('Lo')).map(b => ({ r: b.r.name, ip: b.i.ip, ifn: b.i.name, drp: b.i.drp }));
    C.dr[k] = P.reduce((a, b) => b.i.drp > a.i.drp || (b.i.drp === a.i.drp && b.i.ip > a.i.ip) ? b : a); C.qr[k] = P.reduce((a, b) => b.i.ip < a.i.ip ? b : a);
  }
  bsrFlood(L); autoRp(L); igmp(L); msdpSess(L);
  NS.compute6(L); NS.trees(L, F4); NS.trees(L, NS.F6);
  snoop(L); NS.deliver(L, F4); NS.deliver(L, NS.F6); Object.assign(C.rx, L.c6.rx);
  const keep = new Set(); NS.entries(L, F4, keep); NS.entries(L, NS.F6, keep); for (const k of Object.keys(L.st.t)) if (!keep.has(k)) delete L.st.t[k];
  events(L);
}

// BSR (RFC 5059) : candidat élu (priorité puis adresse la plus haute), puis diffusion de voisin PIM en voisin PIM. « ip pim bsr-border » arrête ces messages,
// une frontière multicast non : ils voyagent en 224.0.0.13, de lien en lien.
function bsrFlood(L) {
  const C = L.c, RS = routers(L), cand = RS.filter(r => r.bsrC && r.ifs[r.bsrC.ifn] && act(L, r, r.ifs[r.bsrC.ifn]) && r.ifs[r.bsrC.ifn].pim).map(r => ({ r, ip: r.ifs[r.bsrC.ifn].ip, prio: r.bsrC.prio, hash: r.bsrC.hash || 0 }));
  for (const r of RS) {
    const seen = new Set([r.name]), q = [r.name]; while (q.length) { const a = q.shift(); for (const [ifn, l] of Object.entries(C.nbr[a])) if (!L.R[a].ifs[ifn].bsrB) for (const n of l) if (!seen.has(n.r) && !L.R[n.r].ifs[n.ifn].bsrB) { seen.add(n.r); q.push(n.r); } }
    const here = cand.filter(c => seen.has(c.r.name)); if (!here.length) continue;
    const b = here.reduce((a, c) => c.prio > a.prio || (c.prio === a.prio && c.ip > a.ip) ? c : a), rps = [];
    for (const o of RS) for (const c of o.rpC) { const i = o.ifs[c.ifn]; if (i && i.pim && act(L, o, i) && seen.has(o.name) && walk(L, o.name, b.ip).ok) rps.push({ rp: i.ip, acl: c.acl, prio: c.prio, how: 'bsr', own: o, src: b.ip }); }
    C.bsr[r.name] = { bsr: b.ip, prio: b.prio, hash: b.hash, self: b.r === r, rps };
  }
}

// Auto-RP (Cisco) : les RP candidats s'annoncent sur 224.0.1.39, un mapping agent diffuse son choix sur 224.0.1.40.
// Ces deux groupes doivent circuler avant même de connaître un RP (« autorp listener » ou sparse-dense), et sont eux-mêmes soumis aux frontières.
const A39 = ip2n('224.0.1.39'), A40 = ip2n('224.0.1.40');
function arReach(L, from, grp, rg) { // routeurs atteints par un message Auto-RP ; rg : plage annoncée { p, w } soumise à filter-autorp
  const carry = (a, ifn) => a.arL || a.ifs[ifn].pim === 'sparse-dense-mode', pass = (a, i) => ['both', 'in', 'out'].every(k => !i.bnd[k] || aclPass(a, i.bnd[k].acl, grp)) && (!rg || !i.bnd.both || !i.bnd.both.fa || !a.acl[i.bnd.both.acl] || rangeOk(a.acl[i.bnd.both.acl], rg.p, rg.w));
  const seen = new Set([from]), q = [from];
  while (q.length) { const a = L.R[q.shift()]; for (const [ifn, l] of Object.entries(L.c.nbr[a.name])) if (carry(a, ifn) && pass(a, a.ifs[ifn])) for (const n of l) { const b = L.R[n.r]; if (!seen.has(n.r) && carry(b, n.ifn) && pass(b, b.ifs[n.ifn])) { seen.add(n.r); q.push(n.r); } } }
  return seen;
}
// ip pim rp-announce-filter (sur le mapping agent) : un RP permis par rp-list ne garde que les plages permises par group-list ; un RP refusé par rp-list n'est PAS filtré
function annOk(ma, rp, e) { for (const f of ma.rpaf) { const h = aclHit(ma.acl[f.rl], rp); if (h && h.act === 'permit') return f.gl ? rangeOk(ma.acl[f.gl], e.p, e.w) : false; } return true; }
function autoRp(L) {
  const C = L.c, RS = routers(L), live = (r, ifn) => { const i = r.ifs[ifn]; return i && i.pim && act(L, r, i) ? i : null; }, M = {};
  for (const m of RS) if (m.arD && live(m, m.arD)) {
    const best = {}; C.arF = C.arF || {}; C.arF[m.name] = [];
    for (const x of RS) for (const c of x.arA) { const i = live(x, c.ifn); if (!i) continue; for (const e of ranges(x, c.acl)) { if (!arReach(L, x.name, A39, e).has(m.name)) continue; if (!annOk(m, i.ip, e)) { C.arF[m.name].push({ rp: i.ip, p: e.p, w: e.w }); continue; } const k = e.p + '/' + e.w; if (!best[k] || i.ip > best[k].rp) best[k] = { rp: i.ip, p: e.p, w: e.w }; } } // même plage : l'adresse la plus haute
    M[m.name] = { ip: m.ifs[m.arD].ip, all: arReach(L, m.name, A40), best: Object.values(best) };
  }
  for (const r of RS) {
    const ma = Object.keys(M).filter(k => M[k].all.has(r.name)).sort((a, b) => M[b].ip - M[a].ip)[0]; if (!ma) continue; // plusieurs agents : celui d'adresse la plus haute reste seul à parler
    const rps = M[ma].best.filter(e => arReach(L, ma, A40, e).has(r.name)).map(e => ({ rp: e.rp, prio: 0, how: 'auto', acl: 'a', own: { acl: { a: [{ act: 'permit', p: e.p, w: e.w }] } }, src: M[ma].ip }));
    C.auto[r.name] = { ma: M[ma].ip, rps };
  }
}
const dyn = (L, rn) => [...((L.c.bsr[rn] || {}).rps || []), ...((L.c.auto[rn] || {}).rps || [])];

// ---------------------------------------------------------------- ports de commutateur : profils IGMP et nombre de groupes
const portOf = (L, id) => { for (const w of Object.values(L.R)) if (w.kind === 'switch') { const p = w.ports.find(x => x.to === id); if (p) return { w, p }; } return null; };
const profOk = (pr, g) => { if (!pr) return true; const hit = pr.rg.some(([a, b]) => g >= a && g <= b); return pr.act === 'permit' ? hit : !hit; };
// Demandes IPv4 d'un hôte qui franchissent son port : ip igmp filter, puis ip igmp max-groups (refus du nouveau groupe, ou remplacement d'un ancien)
function wants(L, h) {
  const all = h.want.filter(w => !isG6(w.g)), x = portOf(L, h.name); if (!x) return all; const { w, p } = x;
  let l = p.flt ? all.filter(z => profOk(w.prof[p.flt], ip2n(z.g))) : all; const gs = [...new Set(l.map(z => z.g))];
  if (p.max != null && gs.length > p.max) { const k = p.act === 'replace' ? gs.slice(gs.length - p.max) : gs.slice(0, p.max); l = l.filter(z => k.includes(z.g)); } return l;
}

// IGMP : membres connus de chaque interface. Un hôte v3 redescend en v2 quand le querier du réseau est en v2 : il perd le choix de la source.
function igmp(L) {
  const C = L.c; for (const r of routers(L)) C.memb[r.name] = {};
  for (const [k, sg] of Object.entries(C.segs)) {
    const q = C.qr[k]; if (!q) continue;
    for (const { r, i } of sg.rt) {
      if (!i.pim) continue; const out = C.memb[r.name][i.name] = [];
      const add = (g, s, by, v, kind) => { if (isSsm(r, g) && s == null) return; if (i.acg && kind === 'host' && !aclPass(r, i.acg, g)) return; if (!bndOk(r, i, g, 'out')) return; if (!out.some(e => e.g === g && e.s === s && e.kind === kind)) out.push({ g, s, by, v, kind }); };
      for (const h of sg.hs) for (const w of wants(L, h)) { const v = Math.min(h.force || 3, q.i.igv, i.igv, w.v || 3); add(ip2n(w.g), w.src && v === 3 ? ip2n(w.src) : null, h.ip, v, 'host'); }
      for (const o of sg.rt) for (const j of o.i.joins) add(j.g, j.s != null && Math.min(o.i.igv, i.igv) === 3 ? j.s : null, o.i.ip, Math.min(o.i.igv, i.igv), o.r === r ? 'local' : 'host');
      for (const j of i.stat) add(j.g, j.s ?? null, 0, i.igv, 'static');
    }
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
// ---------------------------------------------------------------- ce que sim-tree.js doit savoir de la famille IPv4
const F4 = { id: 4, tag: r => r.name, C: L => L.c, on: r => r.mc, ifOn: (L, r, i) => !!i.pim && act(L, r, i), mode: modeOf, owns: ownsRp, rpf, key: i => segKey(i), hostSeg: h => h.ip == null ? null : pk(netOf(h.ip, h.mask), h.mask), hostIp: h => h.ip, txt: n2ip, p: ip2n,
  out: (r, i, g) => bndOk(r, i, g, 'out'), inn: (r, i, g) => bndOk(r, i, g, 'in'), spt: r => r.spt, cmp: (a, b) => a - b, num: Number, no: 0, mine: g => !isG6(g), wants, version: (L, h, d) => Math.min(h.force || 3, L.c.qr[F4.hostSeg(h)].i.igv, d.i.igv) === 3,
  toRp: (L, rn, rp) => { const w = walk(L, rn, rp); return w.ok && w.at.kind === 'router' ? w.at : null; }, rpIf: i => !!i.pim, spread: (L, rn, s, g) => { const l = msdpFlood(L, rn, s, g); for (const a of l) (L.c.sa[a.at] ||= []).push(a); return l.map(a => ({ at: a.at, how: 'msdp' })); }, peers: r => Object.keys(r.msdp.peers).length > 0,
  badJoin: (L, r, g, from, rp) => L.c.bad.push({ rn: r.name, msg: `%PIM-6-INVALID_RP_JOIN: Received (*, ${n2ip(g)}) Join from ${n2ip(from.ip)} for invalid RP ${n2ip(rp)}` }) };

// ---------------------------------------------------------------- commutateur : IGMP, MLD et PIM snooping
// Sans requêtes périodiques (ni routeur PIM, ni querier), les abonnements expirent et le flux n'est plus copié vers les récepteurs.
// MLD snooping est coupé par défaut : tout le multicast IPv6 routé inonde alors le VLAN.
function snoop(L) {
  const C = L.c, C6 = L.c6;
  for (const w of Object.values(L.R)) {
    if (w.kind !== 'switch') continue; const v = w.vlan, vl = w.sn.vl[v] || {}, svi = w.ifs['Vl' + v], o = C.snoop[w.name] = { on: w.sn.on && !vl.off, q: null, mr: [], gr: {}, own: null, on6: w.sn6.on, q6: null, mr6: [], gr6: {}, ps: w.ps.on && !!w.ps.vl[v] && w.sn.on && !vl.off };
    const hs = p => hostsOf(L).find(h => h.name === p.to), rt = p => { const [rn, ifn] = String(p.to || '').split(':'), r = L.R[rn]; return r && r.kind === 'router' && r.ifs[ifn] ? { r, i: r.ifs[ifn] } : null; };
    for (const p of w.ports) {
      const x = rt(p); if (!x) continue; const { r, i } = x;
      if (act(L, r, i) && i.pim) { o.mr.push({ p: p.p, how: 'dynamic' }); if (!o.q || i.ip < o.q.ip) o.q = { ip: i.ip, v: i.igv, port: p.p }; }
      if (NS.act6(L, r, i) && r.six.mc && i.pim6) { const ll = NS.llOf(r, i); o.mr6.push({ p: p.p, how: 'dynamic' }); if (!o.q6 || ll < o.q6.ip) o.q6 = { ip: ll, v: 2, port: p.p }; }
    }
    for (const p of vl.mr || []) if (!o.mr.some(x => x.p === p)) o.mr.push({ p, how: 'static' });
    const qa = w.sn.q.addr ?? vl.qaddr ?? (svi && !svi.shut ? svi.ip : null); if (!o.q && (w.sn.q.on || vl.q) && qa != null) { o.q = { ip: qa, v: w.sn.q.ver, port: 'Switch' }; o.own = true; }
    const seen = o.q || o.mr.length; // un port routeur statique suffit à garder les rapports et le flux
    for (const p of w.ports) { const h = hs(p); if (!h) continue; if (o.q) for (const x of wants(L, h)) { const e = o.gr[x.g] ||= { v: Math.min(o.q.v, x.v || 3), ports: [], how: 'igmp' }; if (!e.ports.includes(p.p)) e.ports.push(p.p); } if (o.on6 && o.q6) for (const x of h.want) if (isG6(x.g)) (o.gr6[x.g] ||= { v: x.v || 2, ports: [], how: 'mld' }).ports.push(p.p); }
    for (const [g, ps] of Object.entries(vl.stat || {})) { const e = o.gr[g] ||= { v: 0, ports: [], how: 'user' }; ps.forEach(p => { if (!e.ports.includes(p)) e.ports.push(p); }); }
    // PIM snooping : parmi les ports routeurs, seuls ceux dont le routeur a envoyé un Join pour ce groupe par ce VLAN reçoivent le flux
    const joined = (x, g) => { const n = ip2n(g), T = (C.star[n] || {})[x.r.name], up1 = f => !!f && f.ok && f.ifn === x.i.name; return (T && up1(T.rpf)) || Object.values(C.sg).some(s => s.g === n && s.N[x.r.name] && s.N[x.r.name].join && up1(s.N[x.r.name].rpf)); };
    const rports = g => o.mr.map(m => m.p).filter(p => { if (!o.ps) return true; const x = rt(w.ports.find(z => z.p === p) || {}); return !x || joined(x, g) || (w.ps.flood && (C.dr[segKey(x.i)] || {}).r === x.r); }); // par défaut, le DR du VLAN reçoit toujours tout
    // Ports qui reçoivent une copie du flux d'un groupe
    o.fwd = g => isG6(g) ? (!o.on6 ? w.ports.map(p => p.p) : [...new Set([...((o.gr6[g] || {}).ports || []), ...o.mr6.map(x => x.p)])]) : !o.on ? w.ports.map(p => p.p) : [...new Set([...((o.gr[g] || {}).ports || []), ...(seen ? rports(g) : [])])];
    o.portOf = id => (w.ports.find(p => p.to === id) || {}).p;
  }
}
// Un port de commutateur laisse-t-il passer ce groupe vers l'hôte ou l'interface « R2:Gi1 » ?
function swOk(L, id, g) { const x = portOf(L, id); return !x || L.c.snoop[x.w.name].fwd(g).includes(x.p.p); }
// Réponses à un ping vers un groupe : routeurs abonnés par « ip igmp join-group »
function pingMc(L, rn, ip, g) {
  L.st.pings = L.st.pings.filter(p => !(p.ip === ip && p.g === g)); L.st.pings.push({ ip, g, until: Date.now() + 180000 }); compute(L);
  const C = L.c, out = [];
  for (const r of routers(L)) for (const i of Object.values(r.ifs)) if (i.pim && act(L, r, i) && i.joins.some(j => j.g === g && (j.s == null || j.s === ip)) && (r.name === rn || C.lan(segKey(i), g, ip).length) && walk(L, r.name, ip).ok) out.push(i.ip);
  return out;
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
  const old = L.st.arF || {}, arF = {}; for (const r of routers(L)) for (const f of (L.c.arF || {})[r.name] || []) { const k = r.name + '|' + f.rp + '|' + f.p; arF[k] = 1; if (r.dbg.auto && !old[k]) emit(L, r.name, `Auto-RP(0): Filtered ${n2ip(f.p)}/${32 - bits(f.w)} for RP ${n2ip(f.rp)}`); } L.st.arF = arF;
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
  const o = ['!', 'version 17.9', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', '!', 'hostname ' + r.host, '!'];
  if (r.kind === 'switch') {
    if (!r.sn.on) o.push('no ip igmp snooping');
    for (const [v, x] of Object.entries(r.sn.vl)) { if (x.off) o.push(`no ip igmp snooping vlan ${v}`); if (x.imm) o.push(`ip igmp snooping vlan ${v} immediate-leave`); if (x.q) o.push(`ip igmp snooping vlan ${v} querier`); if (x.qaddr != null) o.push(`ip igmp snooping vlan ${v} querier address ${n2ip(x.qaddr)}`); for (const p of x.mr || []) o.push(`ip igmp snooping vlan ${v} mrouter interface ${longIf(p)}`); for (const [g, ps] of Object.entries(x.stat || {})) ps.forEach(p => o.push(`ip igmp snooping vlan ${v} static ${g} interface ${longIf(p)}`)); }
    const q = r.sn.q; if (q.on) o.push('ip igmp snooping querier'); if (q.addr != null) o.push('ip igmp snooping querier address ' + n2ip(q.addr)); if (q.ver !== 2) o.push('ip igmp snooping querier version ' + q.ver); if (q.int !== 60) o.push('ip igmp snooping querier query-interval ' + q.int);
    if (r.sn6.on) o.push('ipv6 mld snooping'); if (r.sn6.q) o.push('ipv6 mld snooping querier'); if (r.ps.on) o.push('ip pim snooping'); if (!r.ps.flood) o.push('no ip pim snooping dr-flood'); for (const [v, x] of Object.entries(r.ps.vl)) if (x) o.push('ip pim snooping vlan ' + v);
    for (const [n, x] of Object.entries(r.prof)) o.push('ip igmp profile ' + n, ...(x.act === 'permit' ? [' permit'] : []), ...x.rg.map(([a, b]) => ` range ${n2ip(a)}${b !== a ? ' ' + n2ip(b) : ''}`));
    o.push('!'); for (const p of r.ports) o.push('interface ' + longIf(p.p), ...(p.desc ? [' description ' + p.desc] : []), ` switchport access vlan ${r.vlan}`, ' switchport mode access', ...(p.flt ? [' ip igmp filter ' + p.flt] : []), ...(p.max != null ? [' ip igmp max-groups ' + p.max] : []), ...(p.act === 'replace' ? [' ip igmp max-groups action replace'] : []), '!');
    for (const i of Object.values(r.ifs)) o.push('interface ' + longIf(i.name), i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address', ...(i.shut ? [' shutdown'] : []), '!');
    o.push('end'); return o.join('\n');
  }
  if (r.mc) o.push('ip multicast-routing distributed'); if (r.mpath) o.push('ip multicast multipath' + { s: '', sg: ' s-g-hash basic', nh: ' s-g-hash next-hop-based' }[r.mpath]); if (r.mc || r.mpath) o.push('!');
  NS.run6top(r, o);
  for (const i of Object.values(r.ifs)) {
    o.push('interface ' + longIf(i.name)); if (i.desc) o.push(' description ' + i.desc);
    o.push(i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address');
    if (i.pim) o.push(' ip pim ' + i.pim); if (i.drp !== 1) o.push(' ip pim dr-priority ' + i.drp);
    for (const j of i.joins) o.push(` ip igmp join-group ${n2ip(j.g)}${j.s != null ? ' source ' + n2ip(j.s) : ''}`);
    for (const j of i.stat) o.push(` ip igmp static-group ${n2ip(j.g)}${j.s != null ? ' source ' + n2ip(j.s) : ''}`);
    for (const [k, b] of Object.entries(i.bnd)) o.push(` ip multicast boundary ${b.acl}${k !== 'both' ? ' ' + k : b.fa ? ' filter-autorp' : ''}`); if (i.bsrB) o.push(' ip pim bsr-border');
    if (i.acg) o.push(' ip igmp access-group ' + i.acg); if (i.igv !== 2) o.push(' ip igmp version ' + i.igv); if (i.qint !== 60) o.push(' ip igmp query-interval ' + i.qint);
    if (i.ospf) o.push(' ip ospf 1 area 0'); if (i.cost != null) o.push(' ip ospf cost ' + i.cost);
    NS.run6if(r, i, o); if (i.shut) o.push(' shutdown'); o.push('!');
  }
  o.push('router ospf 1'); if (r.ospf.rid != null) o.push(' router-id ' + n2ip(r.ospf.rid)); for (const p of r.ospf.pass) o.push(' passive-interface ' + longIf(p)); o.push('!');
  NS.run6mid(r, o);
  if (r.arL) o.push('ip pim autorp listener');
  for (const c of r.arA) o.push(`ip pim send-rp-announce ${longIf(c.ifn)} scope ${c.scope}${c.acl ? ' group-list ' + c.acl : ''}`);
  for (const f of r.rpaf) o.push(`ip pim rp-announce-filter rp-list ${f.rl}${f.gl ? ' group-list ' + f.gl : ''}`);
  if (r.arD) o.push(`ip pim send-rp-discovery ${longIf(r.arD)} scope 16`);
  if (r.bsrC) o.push(`ip pim bsr-candidate ${longIf(r.bsrC.ifn)} ${r.bsrC.hash || 0}${r.bsrC.prio ? ' ' + r.bsrC.prio : ''}`);
  for (const c of r.rpC) o.push(`ip pim rp-candidate ${longIf(c.ifn)}${c.acl ? ' group-list ' + c.acl : ''}${c.prio ? ' priority ' + c.prio : ''}`);
  for (const x of r.rps) o.push(`ip pim rp-address ${n2ip(x.rp)}${x.acl ? ' ' + x.acl : ''}${x.ovr ? ' override' : ''}`);
  if (r.ssm) o.push('ip pim ssm ' + (r.ssm === 'default' ? 'default' : 'range ' + r.ssm)); if (r.spt) o.push('ip pim spt-threshold ' + r.spt);
  for (const [ip, p] of Object.entries(r.msdp.peers)) { o.push(`ip msdp peer ${ip}${p.cs ? ' connect-source ' + longIf(p.cs) : ''}`); if (p.desc) o.push(`ip msdp description ${ip} ${p.desc}`); if (p.pw) o.push(`ip msdp password peer ${ip} ${p.pw}`); if (p.shut) o.push(`ip msdp shutdown ${ip}`); }
  for (const [m, l] of Object.entries(r.msdp.mesh)) l.forEach(ip => o.push(`ip msdp mesh-group ${m} ${ip}`));
  if (r.msdp.orig) o.push('ip msdp originator-id ' + longIf(r.msdp.orig));
  for (const s of r.routes) o.push(`ip route ${n2ip(s.p)} ${n2ip(s.m)} ${n2ip(s.nh)}${s.ad !== 1 ? ' ' + s.ad : ''}`);
  for (const s of r.mroutes) o.push(`ip mroute ${n2ip(s.p)} ${n2ip(s.m)} ${n2ip(s.nh)}${s.ad ? ' ' + s.ad : ''}`);
  o.push('!'); aclLines(r, o); NS.run6end(r, o); o.push('end');
  return o.join('\n');
}
const saved = r => r.startup === runText(r) && r.startup !== r.init;

// ---------------------------------------------------------------- API des objectifs (c(L, api)) : la famille d'adresses se déduit de l'adresse donnée
const N_ = x => typeof x === 'string' ? isG6(x) ? NS.p6(x) : ip2n(x) : x, fam = x => typeof x === 'string' && (isG6(x) || /^[0-9a-f]{32}$/.test(x)) ? NS.F6 : F4;
const api = {
  n2ip, ip2n,
  R: (L, rn) => L.R[rn],
  nbr: (L, a, b) => Object.values(L.c.nbr[a] || {}).some(l => l.some(n => n.r === b)),
  nbr6: (L, a, b) => Object.values(L.c6.nbr[a] || {}).some(l => l.some(n => n.r === b)),
  rp: (L, rn, g) => { const F = fam(g), m = F.mode(L, L.R[rn], N_(g)); return m.rp ? F.txt(m.rp) : null; },
  how: (L, rn, g) => { const m = fam(g).mode(L, L.R[rn], N_(g)); return m.m ? m.m.how : null; },
  mode: (L, rn, g) => fam(g).mode(L, L.R[rn], N_(g)).k,
  // sources reçues par un hôte pour un groupe ; avec src : cette source-là est reçue
  rx: (L, h, g, src) => { const l = L.c.rx[h + '|' + (isG6(g) ? NS.f6(NS.p6(g)) : g)] || []; return src ? l.includes(N_(src)) : l.length > 0; },
  only: (L, h, g, src) => { const l = L.c.rx[h + '|' + (isG6(g) ? NS.f6(NS.p6(g)) : g)] || []; return l.length === 1 && l[0] === N_(src); },
  mr: (L, rn, s, g) => (fam(g).C(L).mr[rn] || []).find(e => e.g === N_(g) && (s === '*' ? e.s == null : e.s === N_(s))) || null,
  flag: (L, rn, s, g, f) => { const e = api.mr(L, rn, s, g); return !!e && [...f].every(x => e.flags.includes(x)); },
  oil: (L, rn, s, g, ifn) => { const e = api.mr(L, rn, s, g); return !!e && (e.oil || []).some(o => o.ifn === ifn); },
  rpf: (L, rn, ip, g) => fam(ip).rpf(L, L.R[rn], N_(ip), g == null ? null : N_(g)),
  // RPF par tel voisin : adresse IPv4, ou nom du routeur voisin (les deux familles)
  rpfVia: (L, rn, ip, nbr, g) => { const f = api.rpf(L, rn, ip, g); if (!f.ok) return false; if (L.R[nbr]) return (fam(ip).C(L).nbr[rn][f.ifn] || []).some(n => n.ip === f.nbr && n.r === nbr); return f.nbr === N_(nbr); },
  dr: (L, seg) => ((isG6(seg) ? L.c6 : L.c).dr[seg] || { r: {} }).r.name || null,
  querier: (L, seg) => ((isG6(seg) ? L.c6 : L.c).qr[seg] || { r: {} }).r.name || null,
  msdp: (L, a, b) => Object.values(L.c.msdp[a] || {}).some(e => e.st === 'Up' && e.B === b),
  sa: (L, rn, s, g) => (L.c.sa[rn] || []).some(a => a.s === N_(s) && a.g === N_(g)),
  memb: (L, rn, ifn, g) => ((fam(g).C(L).memb[rn] || {})[ifn] || []).filter(e => e.g === N_(g)),
  route: (L, rn, ip) => isG6(ip) ? NS.lpm6(L.c6.rib[rn], NS.p6(ip)) : lpm(L.c.rib[rn], N_(ip)),
  reach: (L, rn, ip) => isG6(ip) ? NS.walk6(L, rn, NS.p6(ip)).ok : walk(L, rn, N_(ip)).ok,
  snoop: (L, sw) => L.c.snoop[sw],
  profOk: (p, g) => profOk(p, ip2n(g)),
  // Flux qui entrent (« in ») ou sortent (« out ») par une interface de routeur, et leur débit en kbit/s
  flows: (L, rn, ifn, dir) => NS.linkFlows(L, rn, ifn, dir),
  kbps: (L, rn, ifn, dir) => NS.linkFlows(L, rn, ifn, dir).reduce((n, f) => n + f.kbps, 0),
  // Copie reçue par un poste, demandée ou non (inondation d'un VLAN)
  copied: (L, h, g) => NS.copied(L, h, g),
  bndDeny: (L, rn, ifn, g) => ['in', 'out'].every(d => !bndOk(L.R[rn], L.R[rn].ifs[ifn], N_(g), d)),
  // Et si… ? Rejoue le réseau dans une copie modifiée (ex. un routeur éteint), sans toucher à l'original
  whatIf: (L, change, test) => { const X = restore(L.spec, snapshot(L)); X.mute = true; X.quiet = true; change(X); compute(X); return !!test(X); },
  off: rn => X => { for (const i of Object.values(X.R[rn].ifs)) i.shut = true; },
  saved: (L, ...rs) => rs.every(rn => saved(L.R[rn])),
  clean: (L, ...rs) => rs.every(rn => runText(L.R[rn]) === L.R[rn].init), // routeur que l'énoncé interdit de toucher
};

Object.assign(NS, { ip2n, n2ip, bits, validMask, len2mask, netOf, pk, pad, lpad, hms, isMc, two, MON, stamp, normIf, longIf, clone, mcMac, isG6, nrm, mix, ecmp, mkIf, createLab, snapshot, restore, routers, hostsOf, up, act, segKey, owner, lpm, walk, rpf, aclHit, aclOk, aclPass, bndOk, ranges, bsrHash, isSsm, rpFor, modeOf, ownsRp, meshOf, dyn, portOf, profOk, wants, swOk, F4, compute, pingMc, emit, tick, runText, saved, api });
})(typeof window !== 'undefined' ? window : globalThis);

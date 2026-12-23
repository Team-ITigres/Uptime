/* Uptime — cours ENCSEC (ENCOR 5.3 et 5.4) : architecture de sécurité, modèle sans DOM.
   L'état persistant vit dans L.D (commutateurs et machines), L.ise (serveur de politique), L.td (pare-feu et postes) et
   L.api (serveurs d'API). compute(L) en dérive L.c : liens (MACsec, SAP, étiquetage), sessions SXP, table IP-SGT.
   Un paquet suit le vrai chemin : étiquette posée à l'entrée, transportée ou perdue sur chaque lien, matrice appliquée à la
   sortie, puis la réponse refait le trajet en sens inverse. Les sorties « show » sont en fin de fichier. */
(function (G) {
'use strict';
const X = G.SCX = {};

// ================================================================ utilitaires
const two = n => String(n).padStart(2, '0');
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ip2n = s => { const p = String(s == null ? '' : s).split('.'); if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || +x > 255)) return null; return p.reduce((a, x) => a * 256 + +x, 0) >>> 0; };
const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const maskOf = l => l <= 0 ? 0 : (0xffffffff << (32 - l)) >>> 0;
const lenOf = m => { let n = 0; for (let i = 31; i >= 0; i--) { if (m >>> i & 1) n++; else break; } return n; };
const isMask = m => m != null && maskOf(lenOf(m)) === m;
const netOf = (a, m) => (a & m) >>> 0;
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
// suite hexadécimale déterministe : identifiants de session, clés affichées, jetons
const hex = (seed, n) => { let o = '', h = hash(seed); while (o.length < n) { h = Math.imul(h ^ (h >>> 15), 2246822519) + 374761393 >>> 0; o += h.toString(16).padStart(8, '0'); } return o.slice(0, n); };
const hms = s => { s = Math.max(0, Math.floor(s)); return [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(two).join(':'); };
const clone = o => JSON.parse(JSON.stringify(o));

// ================================================================ matériel d'Aurora
const HW = {
  'sw-acces01': { model: 'C9300-24UX', mac: '7c21.0e4a.a100', sn: 'FOC2540L0A1', ports: ['Gi1/0/1', 'Gi1/0/2', 'Gi1/0/3', 'Gi1/0/4', 'Gi1/0/5', 'Gi1/0/6', 'Te1/1/1', 'Te1/1/2'], sgi: '10.10.255.21' },
  'sw-coeur01': { model: 'C9500-24Y4C', mac: '7c21.0e4a.c100', sn: 'FOC2540L0C1', ports: ['Te1/0/1', 'Te1/0/2', 'Te1/0/3', 'Te1/0/4', 'Te1/0/5', 'Te1/0/6', 'Te1/0/7', 'Te1/0/8'], sgi: '10.10.255.1' },
  'sw-stade01': { model: 'C9300-24T', mac: '7c21.0e4b.5100', sn: 'FOC2611K0B7', ports: ['Gi1/0/1', 'Gi1/0/2', 'Gi1/0/3', 'Gi1/0/4', 'Te1/1/1', 'Te1/1/2'], sgi: '10.20.255.1' },
};
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['tengigabitethernet', 'Te', 'TenGigabitEthernet'], ['vlan', 'Vl', 'Vlan'], ['loopback', 'Lo', 'Loopback']];
function normIf(t) {
  const m = String(t || '').toLowerCase().replace(/\s+/g, '').match(/^([a-z]+)(\d+(?:\/\d+)*)$/); if (!m) return null;
  const x = IFT.find(i => i[0].startsWith(m[1])); return x ? x[1] + m[2] : null;
}
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const ifKey = s => s.replace(/\d+/g, d => d.padStart(5, '0'));
const ifSort = (a, b) => { const o = x => ['Gi', 'Te', 'Vl', 'Lo'].indexOf(x.slice(0, 2)); return o(a) - o(b) || (ifKey(a) < ifKey(b) ? -1 : 1); };
const mkIf = (o = {}) => Object.assign({ desc: '', shut: false, ip: null, mask: null, mode: 'access', vlan: 1, cts: null, mnl: false, mpol: null, mkc: null }, o);
function mkDev(name) {
  const hw = HW[name], d = { kind: 'sw', name, host: 'Switch', model: hw.model, mac: hw.mac, sn: hw.sn, ports: hw.ports, ifs: {},
    enf: false, enfV: [], maps: [], perms: {}, dperm: null, racl: {}, mon: false,
    rad: {}, grp: {}, nm: false, author: {}, ctsList: null, cid: null, cpw: null, env: null, pol: null,
    sxp: { en: false, pw: null, src: null, peers: [] }, kc: {}, mka: {}, cnt: {}, mst: {}, log: [], saved: true, extra: '' };
  hw.ports.forEach(p => { d.ifs[p] = mkIf(p.startsWith('Te') ? { mode: 'trunk' } : {}); });
  return d;
}

// ================================================================ horloge et journal
const T0 = Date.UTC(2027, 2, 8, 7, 30, 0); // lundi 8 mars 2027, 8 h 30 à Paris
const nowMs = L => T0 + 3600000 + Math.floor((L.t || 0) * 1000);
const hour = (t, ms) => `${two(t.getUTCHours())}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())}${ms ? '.' + String(t.getUTCMilliseconds()).padStart(3, '0') : ''}`;
const longDate = L => { const t = new Date(nowMs(L)); return `${hour(t)} CET ${DAY[t.getUTCDay()]} ${MON[t.getUTCMonth()]} ${t.getUTCDate()} ${t.getUTCFullYear()}`; };
const frDate = (L, dt = 0) => { const t = new Date(nowMs(L) + dt * 1000); return `${two(t.getUTCDate())}/${two(t.getUTCMonth() + 1)}/${t.getUTCFullYear()} ${hour(t)}`; };
function emit(L, dn, line) {
  const d = L.D[dn]; if (!d || !d.log) return; if (L.lt !== L.t) { L.lt = L.t; L.sn = 0; } L.sn++;
  const t = new Date(nowMs(L) + 12 + L.sn * 7), s = `${MON[t.getUTCMonth()]} ${lpad(t.getUTCDate(), 2)} ${hour(t, true)}: ${line}`;
  d.log.push(s); if (d.log.length > 80) d.log.splice(0, d.log.length - 80);
  if (!L.quiet && L.R[dn]) L.R[dn].out.push(s);
}
const ev = (L, k, o) => { L.ev.push(Object.assign({ k, t: L.t }, o)); if (L.ev.length > 240) L.ev.splice(0, L.ev.length - 240); };

// ================================================================ listes role-based : aucune adresse, seulement protocole et ports
const PORTN = { www: 80, http: 80, https: 443, ssh: 22, '22': 22, telnet: 23, domain: 53, smtp: 25, ntp: 123, snmp: 161 };
const PNAME = { 80: 'www', 53: 'domain', 25: 'smtp', 23: 'telnet' };
const portOf = s => /^\d+$/.test(s) && +s < 65536 ? +s : PORTN[s] != null ? PORTN[s] : null;
/* texte → { act, pr, so, do, log } ou { err } ; so et do : ['eq', p] ou ['range', a, b] */
function parseAce(txt) {
  const t = String(txt).trim().toLowerCase().split(/\s+/), e = { act: t[0], pr: t[1], so: null, do: null, log: false }; let i = 2;
  if (!/^(permit|deny)$/.test(e.act)) return { err: 'La ligne commence par permit ou deny.', at: 0 }; if (!/^(ip|tcp|udp|icmp)$/.test(e.pr || '')) return { err: 'Protocole attendu : ip, tcp, udp ou icmp.', at: 1 };
  while (i < t.length) {
    if (t[i] === 'log' && i === t.length - 1) { e.log = true; i++; continue; }
    if ((t[i] === 'src' || t[i] === 'dst') && /^(tcp|udp)$/.test(e.pr)) {
      const k = t[i] === 'src' ? 'so' : 'do';
      if (t[i + 1] === 'eq') { const p = portOf(t[i + 2] || ''); if (p == null) return { err: 'Port attendu après eq.', at: i + 2 }; e[k] = ['eq', p]; i += 3; continue; }
      if (t[i + 1] === 'range') { const a = portOf(t[i + 2] || ''), b = portOf(t[i + 3] || ''); if (a == null || b == null || b < a) return { err: 'Plage attendue après range.', at: i + 2 }; e[k] = ['range', a, b]; i += 4; continue; }
      return { err: 'eq ou range attendu.', at: i + 1 };
    }
    return { err: /^(any|host|\d+\.)/.test(t[i]) ? 'Une SGACL ne contient aucune adresse : l\'origine et la destination viennent des étiquettes.' : 'Mot inattendu : ' + t[i], at: i };
  }
  return e;
}
const pTxt = o => o[0] === 'eq' ? 'eq ' + (PNAME[o[1]] || o[1]) : `range ${o[1]} ${o[2]}`;
const aceTxt = e => `${e.act} ${e.pr}${e.so ? ' src ' + pTxt(e.so) : ''}${e.do ? ' dst ' + pTxt(e.do) : ''}${e.log ? ' log' : ''}`;
const pOk = (o, p) => !o || (o[0] === 'eq' ? p === o[1] : p >= o[1] && p <= o[2]);
const aceHit = (e, k) => (e.pr === 'ip' || e.pr === k.pr) && pOk(e.so, k.sp) && pOk(e.do, k.dp);
const parseAcl = txt => String(txt || '').split('\n').map(s => s.trim()).filter(Boolean).map(parseAce);

// ================================================================ serveur de politique (ISE)
const TAGS = [[0, 'Unknown', 'Aucune étiquette connue'], [2, 'TrustSec_Devices', 'Équipements réseau'], [10, 'Admins', 'Équipe infrastructure'], [20, 'Employes', 'Postes gérés du siège'], [50, 'Serveurs_Billet', 'Application de billetterie'], [60, 'Caisses', 'Terminaux de vente'], [70, 'Serveurs_Fichiers', 'Partages internes'], [80, 'Prestataires', 'Sociétés externes']];
X.TAGS = TAGS;
const polSnap = X.polSnap = I => JSON.stringify({ cells: I.cells, acls: I.acls, groups: I.groups, def: I.def });
function mkIse(o = {}) {
  const acls = o.acls || {}, I = {
    ip: '10.10.20.41', groups: (o.groups || TAGS).map(([tag, n, desc]) => ({ tag, n, desc })),
    acls: Object.entries(Object.assign({ 'Permit IP': 'permit ip', 'Deny IP': 'deny ip' }, acls)).map(([n, text]) => ({ n, text, gen: 0, sys: /^(Permit|Deny) IP$/.test(n) })),
    cells: clone(o.cells || {}), def: o.def || 'Permit IP', devs: clone(o.devs || []), maps: clone(o.maps || []), sxp: clone(o.sxp || []), sxpOn: o.sxpOn !== false,
    authz: clone(o.authz || [{ n: 'Admins infrastructure', cond: 'Admins', tag: 10 }, { n: 'Postes gérés', cond: 'Employes', tag: 20 }, { n: 'Terminaux de caisse', cond: 'Caisses', tag: 60 }, { n: 'Prestataires', cond: 'Prestataires', tag: 80 }]),
    rev: 1, dep: 1, last: 0, ers: true, rep: [], hist: [] };
  I.hist.push({ rev: 1, t: 0, s: polSnap(I) }); return I;
}
const grpName = (gs, tag) => { const g = (gs || []).find(x => x.tag === tag); return g ? g.n : null; };
// un commutateur obtient les données d'environnement si l'identité TrustSec, le secret RADIUS et la liste d'autorisation concordent
function ctsWhy(L, d) {
  const I = L.ise; if (!I) return 'noserver'; if (!d.nm) return 'noaaa'; if (!d.cid) return 'nocred'; const R = Object.values(d.rad).find(r => r.ip === I.ip); if (!R) return 'noserver';
  if (!d.ctsList || !d.author[d.ctsList]) return 'nolist'; const g = d.author[d.ctsList]; if (g !== 'radius' && !(d.grp[g] || []).some(n => d.rad[n] && d.rad[n].ip === I.ip)) return 'nolist'; if (!L.boot && !reach(L, d.name, I.ip)) return 'unreach'; // au départ, la politique a été obtenue avant la panne
 
  const x = I.devs.find(v => v.ip === loIp(d)); if (!x) return 'nad'; if (x.key !== R.key) return 'key'; if (x.cid !== d.cid || x.cpw !== d.cpw) return 'cred'; return null;
}
const loIp = d => { const l = d.ifs.Lo0; return l && l.ip != null ? n2ip(l.ip) : null; };
function pullEnv(L, d) { const w = ctsWhy(L, d); if (w) { d.env = { st: 'WAITING_RESPONSE', why: w, at: L.t }; return false; } d.env = { st: 'COMPLETE', at: L.t, groups: clone(L.ise.groups) }; return true; }
function pullPol(L, d) { if (!d.env || d.env.st !== 'COMPLETE') return false; const I = L.ise; d.pol = { cells: clone(I.cells), acls: clone(I.acls), def: I.def, rev: I.rev, at: L.t }; return true; }
// bouton « Deploy » : ISE prévient chaque équipement (CoA), qui vient chercher sa politique
function deploy(L) {
  const I = L.ise; I.rep = []; for (const x of I.devs) { const d = devsOf(L).find(v => loIp(v) === x.ip); if (!d) { I.rep.push({ n: x.n, ok: false, m: 'Équipement injoignable' }); continue; } const ok = pullEnv(L, d) && pullPol(L, d); I.rep.push({ n: x.n, ok, m: ok ? 'Politique à jour' : 'Données d\'environnement non obtenues' }); if (ok) emit(L, d.name, '%CTS-6-ENV_DATA_COMPLETED: Environment data download completed'); }
  I.dep = I.rev; I.last = L.t; ev(L, 'deploy', { ok: I.rep.every(r => r.ok) }); compute(L); return I.rep;
}

// ================================================================ création, sauvegarde, reprise
/* spec.net = { devs, hosts: { nom: { ip, sw, port, vlan, svc, cls, auth, os, tap } }, links: [{ a, b, wan }], cfg, ise, td, api, bg: [{ s, d, pr, dp, n }] } */
function createLab(spec) {
  const net = typeof spec.net === 'function' ? spec.net() : spec.net || {};
  const L = { D: {}, R: {}, ev: [], t: 0, ui: { route: null }, links: [], ise: net.ise ? mkIse(net.ise) : null, td: net.td && X.mkTd ? X.mkTd(net.td) : null, api: net.api && X.mkApi ? X.mkApi(net.api) : null, bg: clone(net.bg || []), quiet: true, boot: true, c: null, spec: { id: spec.id, view: spec.view || '', consoles: spec.consoles || [] } };
  for (const n of net.devs || []) L.D[n] = mkDev(n);
  for (const [n, h] of Object.entries(net.hosts || {})) L.D[n] = Object.assign({ kind: 'host', name: n, svc: [], vlan: 10, log: null, files: {} }, clone(h), { ip: h.ip });
  L.links = (net.links || []).map(l => ({ a: end(l.a), b: end(l.b), wan: !!l.wan }));
  compute(L);
  for (const [n, cfg] of Object.entries(net.cfg || {})) loadCfg(L, n, cfg);
  if (L.ise) { compute(L); for (const d of devsOf(L)) if (d.cid) { pullEnv(L, d); pullPol(L, d); } L.ise.rep = []; }
  L.boot = false; L.t = 600; compute(L); traffic(L, 40);
  for (const d of devsOf(L)) { d.log = []; d.saved = true; }
  (net.journal || []).forEach(([n, x]) => emit(L, n, x));
  for (const r of Object.values(L.R)) r.out.length = 0;
  L.quiet = false; L.ev = [];
  return L;
}
const end = s => { const [d, i] = s.split(':'); return { d, i }; };
function loadCfg(L, n, cfg) {
  const S = X.iosSession(L, n); S.mode = 'conf';
  for (const line of cfg.split('\n')) { const t = line.trim(); if (!t || t === '!') continue; if (/^cts credentials/.test(t)) { S.mode = 'priv'; X.iosExec(S, t); S.mode = 'conf'; continue; } const r = X.iosExec(S, line); if (r.out && /^%|\^/m.test(r.out)) (L.bootErr = L.bootErr || []).push(n + ' : ' + t + ' => ' + r.out.trim()); }
}
function snapshot(L) { return JSON.stringify({ v: 1, D: L.D, ise: L.ise, td: L.td, api: L.api, ev: L.ev, t: L.t, ui: L.ui }); }
function restore(spec, snap) {
  const L = createLab(spec); let s = snap;
  if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } }
  if (!s || s.v !== 1 || !s.D) return L;
  L.D = s.D; L.ise = s.ise; L.td = s.td; L.api = s.api; L.ev = s.ev || []; L.t = s.t || 0; L.ui = s.ui || L.ui; if (L.ui) L.ui.modal = null;
  L.quiet = true; compute(L); for (const r of Object.values(L.R)) r.out.length = 0; L.quiet = false;
  return L;
}

// ================================================================ liens : couche physique, MACsec, étiquetage
const devsOf = L => Object.values(L.D).filter(d => d.kind === 'sw');
const isDev = d => !!d && d.kind === 'sw';
const linkOf = (L, dn, ifn) => { const i = L.links.findIndex(l => [l.a, l.b].some(e => e.d === dn && e.i === ifn)); return i < 0 ? null : L.c && L.c.link[i]; };
const IFO = (L, e) => L.D[e.d].ifs[e.i];
const PSK = (L, e) => { const d = L.D[e.d], i = IFO(L, e); if (!i.mnl || !i.mkc) return null; const k = d.kc[i.mkc]; if (!k) return null; const id = Object.keys(k).sort().find(x => k[x].str && k[x].alg); return id ? Object.assign({ id }, k[id]) : null; };
const POLDEF = { prio: 0, ciph: ['gcm-aes-128'], co: 0 };
const polOf = (L, e) => { const d = L.D[e.d], i = IFO(L, e); return Object.assign({}, POLDEF, i.mpol && d.mka[i.mpol] || {}); };
const cknOf = id => id.toLowerCase().padEnd(64, '0');
function secure(L, a, b) {
  const A = IFO(L, a), B = IFO(L, b), sa = A.cts && A.cts.sap, sb = B.cts && B.cts.sap;
  if (A.mnl || B.mnl) {
    const ka = PSK(L, a), kb = PSK(L, b); if (!A.mnl || !B.mnl) return { k: 'mka', ok: false, why: 'oneside' }; if (!ka || !kb) return { k: 'mka', ok: false, why: 'nokey' };
    if (cknOf(ka.id) !== cknOf(kb.id)) return { k: 'mka', ok: false, why: 'ckn' }; if (ka.str.toLowerCase() !== kb.str.toLowerCase() || ka.alg !== kb.alg) return { k: 'mka', ok: false, why: 'cak' };
    const pa = polOf(L, a), pb = polOf(L, b), ks = pa.prio < pb.prio || (pa.prio === pb.prio && L.D[a.d].mac < L.D[b.d].mac) ? 'a' : 'b', [K, O] = ks === 'a' ? [pa, pb] : [pb, pa], c = K.ciph[0]; if (!O.ciph.includes(c)) return { k: 'mka', ok: false, why: 'cipher', ks };
    return { k: 'mka', ok: true, cipher: c, ks, co: K.co };
  }
  if (sa || sb) { if (!sa || !sb) return { k: 'sap', ok: false, why: 'oneside' }; if (sa.pmk !== sb.pmk) return { k: 'sap', ok: false, why: 'pmk' }; const m = sa.modes.find(x => sb.modes.includes(x)); return m ? { k: 'sap', ok: true, cipher: m } : { k: 'sap', ok: false, why: 'mode' }; }
  return null;
}
function calcLink(L, l) {
  const A = IFO(L, l.a), B = IFO(L, l.b), phy = !A.shut && !B.shut, sec = secure(L, l.a, l.b), inA = !!A.cts && A.cts.prop, inB = !!B.cts && B.cts.prop, one = inA !== inB && !(A.cts && B.cts), wanTag = l.wan && (inA || inB);
  // un seul côté en « cts manual » : l'autre reçoit des trames avec un en-tête CMD qu'il ne sait pas lire
  return { a: l.a, b: l.b, wan: l.wan, phy, sec, one, tag: inA && inB && !l.wan, fwd: phy && (!sec || sec.ok) && !one && !wanTag, wanTag };
}
function path(L, from, to) {
  if (from === to) return []; const prev = { [from]: null }, q = [from];
  while (q.length) { const n = q.shift(); for (const l of L.c.link) { if (!l.fwd) continue; const o = l.a.d === n ? l.b.d : l.b.d === n ? l.a.d : null; if (!o || o in prev) continue; prev[o] = { n, l }; if (o === to) { const out = []; let c = to; while (prev[c]) { out.unshift({ from: prev[c].n, to: c, l: prev[c].l }); c = prev[c].n; } return out; } q.push(o); } } return null;
}
const ownerOf = (L, ip) => { const d = devsOf(L).find(v => Object.values(v.ifs).some(i => i.ip != null && !i.shut && n2ip(i.ip) === ip)); if (d) return { n: d.name, sw: d.name }; if (L.ise && ip === L.ise.ip) return { n: 'ise01', sw: L.D['sw-coeur01'] ? 'sw-coeur01' : (devsOf(L)[0] || {}).name }; const h = Object.values(L.D).find(v => v.kind === 'host' && v.ip === ip); return h ? { n: h.name, sw: h.sw } : null; };
const reach = (L, from, ip) => { const o = ownerOf(L, ip); return !!o && !!o.sw && path(L, from, o.sw) != null; };

// ================================================================ SXP : qui apprend quoi, de qui
function sxpNodes(L) {
  const N = devsOf(L).map(d => ({ n: d.name, ip: d.sxp.src, en: d.sxp.en, pw: d.sxp.pw, sw: d.name, peers: d.sxp.peers.map(p => ({ ip: p.ip, src: p.src || d.sxp.src, pw: p.pw === 'default' ? d.sxp.pw : null, lm: p.lm, ref: p })) }));
  if (L.ise) N.push({ n: 'ise01', ip: L.ise.ip, en: L.ise.sxpOn, sw: 'sw-coeur01', peers: L.ise.sxp.filter(p => p.on !== false).map(p => ({ ip: p.ip, src: L.ise.ip, pw: p.pw || null, lm: p.role === 'SPEAKER' ? 'listener' : p.role === 'LISTENER' ? 'speaker' : 'both', ref: p })) }); return N;
}
const FIT = { speaker: ['listener', 'both'], listener: ['speaker', 'both'], both: ['speaker', 'listener', 'both'] };
function calcSxp(L) {
  const N = sxpNodes(L), out = []; for (const a of N) for (const p of a.peers) {
    const b = N.find(x => x.peers.some(q => q.src === p.ip) || x.ip === p.ip), q = b && b.peers.find(z => z.ip === p.src && z.src === p.ip); let st = 'On', why = null;
    if (!a.en) { st = 'Off'; why = 'local'; } else if (!b || !reach(L, a.sw, p.ip)) { st = 'Off'; why = 'reach'; } else if (!b.en || !q) { st = 'Off'; why = 'nopeer'; } else if ((p.pw || '') !== (q.pw || '')) { st = 'Off'; why = 'pw'; } else if (!FIT[p.lm].includes(q.lm)) { st = 'Pending_On'; why = 'mode'; }
    out.push({ n: a.n, peer: b ? b.n : null, ip: p.ip, src: p.src, lm: p.lm, st, why, defpw: p.pw != null });
  } return out;
}

// ================================================================ table IP-SGT de chaque commutateur
const RANK = { VLAN: 1, CLI: 2, SXP: 4, LOCAL: 6, INTERNAL: 7 };
function ownBinds(L, d) {
  const o = [], put = (ip, len, sgt, s) => o.push({ ip, len, sgt, s });
  for (const m of d.maps) if (m.k === 'ip') put(m.ip, m.len, m.sgt, 'CLI'); else for (const h of Object.values(L.D)) if (h.kind === 'host' && h.sw === d.name && h.vlan === m.vlan) put(h.ip, 32, m.sgt, 'VLAN');
  if (L.ise && d.env && d.env.st === 'COMPLETE') { for (const h of Object.values(L.D)) if (h.kind === 'host' && h.sw === d.name && h.auth && !h.off) { const r = L.ise.authz.find(x => x.cond === h.cls); if (r && r.tag) put(h.ip, 32, r.tag, 'LOCAL'); } for (const i of Object.values(d.ifs)) if (i.ip != null) put(n2ip(i.ip), 32, 2, 'INTERNAL'); }
  return o;
}
const merge = l => { const m = {}; for (const b of l) { const k = b.ip + '/' + b.len; if (!m[k] || RANK[b.s] > RANK[m[k].s]) m[k] = b; } return Object.values(m).sort((a, b) => ip2n(a.ip) - ip2n(b.ip) || a.len - b.len); };
function calcBind(L, sxp) {
  const own = {}, B = {}; for (const d of devsOf(L)) B[d.name] = own[d.name] = ownBinds(L, d); if (L.ise) B.ise01 = own.ise01 = L.ise.maps.map(m => ({ ip: m.ip, len: 32, sgt: m.tag, s: 'CLI' }));
  for (let k = 0; k < 4; k++) { const nx = {}; for (const n of Object.keys(own)) { nx[n] = own[n].slice(); for (const c of sxp) if (c.n === n && c.st === 'On' && c.lm !== 'speaker') for (const b of B[c.peer] || []) if (b.s !== 'INTERNAL' && b.from !== n) nx[n].push({ ip: b.ip, len: b.len, sgt: b.sgt, s: 'SXP', from: c.peer }); } for (const n of Object.keys(nx)) B[n] = merge(nx[n]); } return B;
}
function sgtOf(L, dn, ip) { let b = null; const n = ip2n(ip); for (const x of L.c.bind[dn] || []) if (netOf(n, maskOf(x.len)) === netOf(ip2n(x.ip), maskOf(x.len)) && (!b || x.len > b.len)) b = x; return b ? b.sgt : 0; }

function compute(L) {
  const old = L.c; L.c = { link: [], sxp: [], bind: {} }; L.c.link = L.links.map(l => calcLink(L, l)); L.c.sxp = calcSxp(L); L.c.bind = calcBind(L, L.c.sxp);
  if (!old || L.boot || L.quiet) { if (old && L.boot) stamp(L, old); return; } stamp(L, old);
  L.c.link.forEach((l, k) => {
    const o = old.link[k]; if (!o) return; for (const e of [l.a, l.b]) {
      if (o.phy !== l.phy && !IFO(L, e).shut) emit(L, e.d, `%LINK-3-UPDOWN: Interface ${longIf(e.i)}, changed state to ${l.phy ? 'up' : 'down'}`);
      const s = l.sec, p = o.sec; if (s && s.k === 'mka' && s.ok && !(p && p.ok)) emit(L, e.d, `%MKA-5-SESSION_SECURED: (${e.i} : 40) MKA Session was secured for RxSCI ${sci(L, e === l.a ? l.b : l.a)}, AuditSessionID , CKN ${cknOf(PSK(L, e).id)}`);
      if (p && p.k === 'mka' && p.ok && !(s && s.ok)) emit(L, e.d, `%MKA-4-SESSION_UNSECURED: (${e.i} : 40) MKA Session was stopped by MKA and not secured for RxSCI ${sci(L, e === l.a ? l.b : l.a)}, AuditSessionID , CKN ${cknOf((PSK(L, e) || { id: '0' }).id)}`);
      if (o.fwd !== l.fwd && l.phy === o.phy) emit(L, e.d, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${longIf(e.i)}, changed state to ${l.fwd ? 'up' : 'down'}`);
    }
  });
  for (const c of L.c.sxp) { const p = old.sxp.find(x => x.n === c.n && x.ip === c.ip); if (!L.D[c.n]) continue; if (p && p.st !== 'On' && c.st === 'On') emit(L, c.n, `%CTS-5-SXP_CONN_STATE_CHG: Connection <${c.ip}, ${c.src}>-1 state changed from ${p.st} to On.`); if (p && p.st === 'On' && c.st !== 'On') emit(L, c.n, `%CTS-5-SXP_CONN_STATE_CHG: Connection <${c.ip}, ${c.src}>-1 state changed from On to ${c.st}.`); }
}
function stamp(L, old) { const S = L.st = L.st || {}; L.c.link.forEach((l, k) => { const o = old.link[k]; if (!o || o.fwd !== l.fwd) S['l' + k] = L.t; }); for (const c of L.c.sxp) { const o = old.sxp.find(x => x.n === c.n && x.ip === c.ip); if (!o || o.st !== c.st) S['s' + c.n + c.ip] = L.t; } }
const since = (L, k) => L.t - ((L.st || {})[k] || 0);
const sci = (L, e) => L.D[e.d].mac + '/' + (e.i.startsWith('Te') ? '0028' : '0008');

// ================================================================ politique : la case de la matrice
const localTags = (L, d) => new Set((L.c.bind[d.name] || []).map(b => b.sgt));
function permOf(L, d, s, g) {
  const P = d.pol, c = P && P.cells[s + '|' + g]; if (c && c.st !== 'Disabled' && localTags(L, d).has(g)) return { src: 'ise', mon: c.st === 'Monitor', acls: c.a.map(n => ({ n, e: parseAcl((P.acls.find(x => x.n === n) || {}).text), gen: (P.acls.find(x => x.n === n) || {}).gen || 0 })), fin: c.fin || null };
  const st = d.perms[s + '|' + g]; return st ? { src: 'static', mon: d.mon, acls: st.map(n => ({ n, e: d.racl[n] || null })), fin: 'Deny IP' } : null;
}
const defOf = d => d.pol ? { n: d.pol.def, act: d.pol.def === 'Deny IP' ? 'deny' : 'permit' } : d.dperm ? { n: d.dperm, acl: d.racl[d.dperm] || [] } : { n: 'Permit IP', act: 'permit' };
function judge(L, d, s, g, k) {
  const c = permOf(L, d, s, g); if (c) { for (const a of c.acls) if (a.e) for (const e of a.e) if (aceHit(e, k)) return { act: e.act, by: a.n, ace: aceTxt(e), cell: true, mon: c.mon }; if (c.acls.some(a => a.e == null)) return { act: 'permit', by: 'liste absente', cell: true }; if (c.fin) return { act: c.fin === 'Deny IP' ? 'deny' : 'permit', by: c.src === 'static' ? 'refus implicite' : c.fin, cell: true, mon: c.mon }; }
  const f = defOf(d); if (f.acl) { const e = f.acl.find(x => aceHit(x, k)); return { act: e ? e.act : 'deny', by: f.n, def: true, mon: d.mon }; } return { act: f.act, by: f.n, def: true };
}
const enforces = (d, vlan) => d.enf && d.enfV.includes(vlan);

/* un paquet, dans un seul sens : { ok, why, at, sgt, dgt, hops } */
function packet(L, k, n = 1) {
  const A = L.D[k.s], B = L.D[k.d], hops = []; if (!A || !B) return { ok: false, why: 'host' }; const P = path(L, A.sw, B.sw); if (P == null) return { ok: false, why: 'link', at: A.sw, hops };
  let tag = sgtOf(L, A.sw, A.ip); hops.push({ d: A.sw, tag, how: 'entrée' });
  for (const h of P) {
    const o = h.l.a.d === h.to ? h.l.b : h.l.a, me = h.l.a.d === h.to ? h.l.a : h.l.b, oi = IFO(L, o), mi = IFO(L, me); let how;
    if (h.l.tag && oi.cts && mi.cts) { if (mi.cts.trust) how = 'étiquette reçue'; else if (mi.cts.sgt) { tag = mi.cts.sgt; how = 'remplacée par policy static'; } else { tag = sgtOf(L, h.to, A.ip); how = 'recalculée'; } if (mi.cts.trust && !tag) { tag = sgtOf(L, h.to, A.ip); if (tag) how = 'table IP-SGT'; } }
    else { tag = sgtOf(L, h.to, A.ip); how = 'table IP-SGT'; } hops.push({ d: h.to, tag, how, l: h.l });
  }
  const E = L.D[B.sw], g = sgtOf(L, B.sw, B.ip); if (!enforces(E, B.vlan)) return { ok: true, sgt: tag, dgt: g, at: B.sw, hops, enf: false };
  const j = judge(L, E, tag, g, k), key = j.cell ? tag + '|' + g : '*|*', c = E.cnt[key] = E.cnt[key] || { d: 0, p: 0, m: 0 }; if (j.mon && j.act === 'deny') c.m += n; else c[j.act === 'deny' ? 'd' : 'p'] += n;
  return { ok: j.act === 'permit' || !!j.mon, why: 'sgacl', at: B.sw, sgt: tag, dgt: g, by: j.by, ace: j.ace, def: !!j.def, mon: !!j.mon, hops, enf: true };
}
/* une connexion : aller puis retour. rep = true si c'est la réponse qui est jetée */
function conn(L, s, d, pr, dp, n = 1) {
  const H = L.D[d]; const f = packet(L, { s, d, pr, sp: 51514, dp }, n); if (!f.ok) return f; if (L.D[s].off || (H && H.off)) return { ok: false, why: 'off', sgt: f.sgt, dgt: f.dgt };
  const r = packet(L, { s: d, d: s, pr, sp: dp, dp: 51514 }, n); if (!r.ok) return Object.assign({}, r, { rep: true }); if (pr !== 'icmp' && !H.svc.includes(pr + '/' + dp)) return { ok: false, why: 'closed', sgt: f.sgt, dgt: f.dgt, at: f.at }; return Object.assign(f, { ret: r });
}
const hostOf = (L, x) => L.D[x] && L.D[x].kind === 'host' ? x : (Object.values(L.D).find(h => h.kind === 'host' && h.ip === x) || {}).name;
function traffic(L, n) { for (const f of L.bg) if (L.D[f.s] && L.D[f.d]) conn(L, f.s, f.d, f.pr || 'tcp', f.dp || 443, (f.n || 1) * n); }
function tick(L, ms) {
  L.t += ms / 1000; let ch = false; if (Math.floor(L.t / 5) !== Math.floor((L.t - ms / 1000) / 5)) { traffic(L, 5); ch = L.bg.length > 0; }
  if (Math.floor(L.t / 60) !== Math.floor((L.t - ms / 1000) / 60)) for (const c of L.c.sxp) if (c.why === 'pw' && L.D[c.n]) { emit(L, c.n, `%TCP-6-BADAUTH: Invalid MD5 digest from ${c.ip}(64999) to ${c.src}(${21000 + hash(c.ip) % 9000}) tableid - 0`); ch = true; } return ch;
}

// ================================================================ sorties « show » : TrustSec
const show = X.show = {}, gn = (d, t) => { const n = d.env && d.env.groups ? grpName(d.env.groups, t) : null; return n ? `${t}:${n}` : String(t); };
show.sgtMap = (L, d) => {
  const B = L.c.bind[d.name], o = ['Active IPv4-SGT Bindings Information', '', 'IP Address              SGT     Source', '============================================'], C = {};
  for (const b of B) { o.push(pad(b.ip + (b.len < 32 ? '/' + b.len : ''), 24) + pad(b.sgt, 8) + b.s); C[b.s] = (C[b.s] || 0) + 1; }
  if (!B.length) return ''; o.push('', 'IP-SGT Active Bindings Summary', '============================================'); for (const s of ['VLAN', 'CLI', 'SXP', 'LOCAL', 'INTERNAL']) if (C[s]) o.push(`Total number of ${pad(s, 8)} bindings = ${C[s]}`); o.push(`Total number of active   bindings = ${B.length}`); return o.join('\n');
};
show.perms = (L, d, a = {}) => {
  const o = [], f = defOf(d), T = localTags(L, d); if (a.from == null && a.to == null || a.def) o.push('IPv4 Role-based permissions default' + (d.dperm && !d.pol ? ' (configured)' : '') + ':', `\t${f.act ? f.n + '-00' : f.n}`);
  const seen = {}; if (d.pol) for (const [k, c] of Object.entries(d.pol.cells)) { const [s, g] = k.split('|').map(Number); if (c.st === 'Disabled' || !T.has(g)) continue; seen[k] = { s, g, l: c.a.map(n => `${n}-${two((d.pol.acls.find(x => x.n === n) || {}).gen || 0)}`).concat(c.fin ? [c.fin + '-00'] : []), m: c.st === 'Monitor' }; }
  for (const [k, l] of Object.entries(d.perms)) if (!seen[k]) { const [s, g] = k.split('|').map(Number); seen[k] = { s, g, l, cf: true, m: d.mon }; }
  for (const x of Object.values(seen).sort((p, q) => p.s - q.s || p.g - q.g)) if ((a.from == null || a.from === x.s) && (a.to == null || a.to === x.g)) o.push(`IPv4 Role-based permissions from group ${gn(d, x.s)} to group ${gn(d, x.g)}${x.cf ? ' (configured)' : ''}${x.m ? ' (monitored)' : ''}:`, ...x.l.map(n => '\t' + n));
  if (a.from != null || a.to != null) return o.join('\n'); return o.concat(`RBACL Monitor All for Dynamic Policies : FALSE`, `RBACL Monitor All for Configured Policies : ${d.mon ? 'TRUE' : 'FALSE'}`).join('\n');
};
show.counters = (L, d) => ['Role-based IPv4 counters', 'From    To      SW-Denied  HW-Denied  SW-Permitt HW-Permitt SW-Monitor HW-Monitor'].concat(Object.entries(d.cnt).sort((a, b) => a[0] === '*|*' ? -1 : b[0] === '*|*' ? 1 : a[0].split('|')[0] - b[0].split('|')[0] || a[0].split('|')[1] - b[0].split('|')[1]).map(([k, c]) => { const [s, g] = k.split('|'); return pad(s, 8) + pad(g, 8) + pad(0, 11) + pad(c.d, 11) + pad(0, 11) + pad(c.p, 11) + pad(0, 11) + c.m; })).join('\n');
show.racl = (d, n) => Object.entries(d.racl).filter(([k]) => !n || k === n).map(([k, l]) => [`Role-based IP access list ${k}`].concat(l.map((e, i) => `    ${(i + 1) * 10} ${aceTxt(e)}`)).join('\n')).concat(d.pol ? d.pol.acls.filter(a => !a.sys && (!n || n === a.n) && Object.values(d.pol.cells).some(c => c.a.includes(a.n))).map(a => [`Role-based IP access list ${a.n}-${two(a.gen)} (downloaded)`].concat(parseAcl(a.text).map((e, i) => `    ${(i + 1) * 10} ${aceTxt(e)}`)).join('\n')) : []).join('\n');
show.envData = (L, d) => {
  const E = d.env, h = ['CTS Environment Data', '===================='], R = Object.values(d.rad)[0]; if (!E) return h.concat('Current state = START', 'Last status = Cleared', 'Environment data is empty', 'State Machine is running', 'Retry_timer (60 secs) is not running').join('\n');
  if (E.st !== 'COMPLETE') return h.concat('Current state = WAITING_RESPONSE', 'Last status = Failed', 'Environment data is empty', 'State Machine is running', 'Retry_timer (60 secs) is running').join('\n');
  const left = 86400 - (L.t - E.at), dd = `0:${hms(left)}`; return h.concat('Current state = COMPLETE', 'Last status = Successful', 'Service Info Table:', 'Local Device SGT:', '  SGT tag = 2-00:TrustSec_Devices', 'Server List Info:', 'Installed list: CTSServerList1-0001, 1 server(s):', ` *Server: ${R ? R.ip : L.ise.ip}, port ${R && R.auth || 1812}, A-ID ${hex('aid', 32).toUpperCase()}`, '          Status = ALIVE', '          auto-test = FALSE, keywrap-enable = FALSE, idle-time = 60 mins, deadtime = 20 secs', 'Security Group Name Table:', ...E.groups.map(g => `    ${g.tag}-00:${g.n}`), 'Environment Data Lifetime = 86400 secs', `Last update time = ${longDate({ t: E.at })}`, `Env-data expires in   ${dd} (dd:hr:mm:sec)`, `Env-data refreshes in ${dd} (dd:hr:mm:sec)`, 'Cache data applied           = NONE', 'State Machine is running').join('\n');
};
show.cred = (L, d) => d.cid ? `CTS password is defined in keystore, device-id = ${d.cid}` : 'No CTS credentials exist.';
show.pacs = (L, d) => { if (!d.env || d.env.st !== 'COMPLETE') return 'No PACs found in the key store.'; const a = hex('aid', 32).toUpperCase(); return [`AID: ${a}`, 'PAC-Info:', '    PAC-type = Cisco Trustsec', `    AID: ${a}`, `    I-ID: ${d.cid}`, '    A-ID-Info: Identity Services Engine', '    Credential Lifetime: 08:31:07 CET Jun 6 2027', `PAC-Opaque: ${hex('pac' + d.name, 64).toUpperCase()}`, 'Refresh timer is set for 12w5d'].join('\n'); };
show.sxp = (L, d, brief) => {
  const s = d.sxp, C = L.c.sxp.filter(c => c.n === d.name), h = [` SXP              : ${s.en ? 'Enabled' : 'Disabled'}`, ' Highest Version Supported: 4', ` Default Password : ${s.pw ? 'Set' : 'Not Set'}`, ' Default Key-Chain: Not Set', ' Default Key-Chain Name: Not Applicable', ` Default Source IP: ${s.src || 'Not Set'}`, 'Connection retry open period: 120 secs', 'Reconcile period: 120 secs', `Retry open timer is ${C.some(c => c.st !== 'On') ? '' : 'not '}running`, 'Peer-Sequence traverse limit for export: Not Set', 'Peer-Sequence traverse limit for import: Not Set'];
  const dur = c => `0:${hms(since(L, 's' + c.n + c.ip))}`; if (!C.length) return h.concat('There are no SXP Connections.').join('\n');
  if (brief) return h.concat('', '-----------------------------------------------------------------------------', pad('Peer_IP', 17) + pad('Source_IP', 17) + pad('Conn Status', 28) + 'Duration', '-----------------------------------------------------------------------------', ...C.map(c => pad(c.ip, 17) + pad(c.src, 17) + pad(c.lm === 'both' ? `${c.st} (Speaker)::${c.st} (Listener)` : c.st, 28) + `${dur(c)} (dd:hr:mm:sec)`), '', `Total num of SXP Connections = ${C.length}`).join('\n');
  return h.concat(C.flatMap((c, i) => ['----------------------------------------------', `Peer IP          : ${c.ip}`, `Source IP        : ${c.src}`, `Conn status      : ${c.st}`, `Conn version     : 4`, ...(c.st === 'On' ? ['Conn capability  : IPv4-IPv6-Subnet', 'Conn hold time   : 120 seconds'] : []), `Local mode       : ${c.lm === 'both' ? 'Both' : 'SXP ' + c.lm[0].toUpperCase() + c.lm.slice(1)}`, `Connection inst# : ${i + 1}`, `TCP conn fd      : ${c.st === 'On' ? i + 1 : -1}`, `TCP conn password: ${c.defpw ? 'default SXP password' : 'none'}`, ...(c.st === 'On' ? [c.lm === 'listener' ? 'Hold timer is running' : 'Keepalive timer is running'] : []), `Duration since last state change: ${dur(c)} (dd:hr:mm:sec)`]), '', '', `Total num of SXP Connections = ${C.length}`).join('\n');
};
show.sxpMap = (L, d) => { const B = L.c.bind[d.name].filter(b => b.s === 'SXP'); if (!B.length) return 'There are no IP-SGT Mappings.'; const id = d.sxp.src || loIp(d) || '0.0.0.0'; return [`SXP Node ID(generated):0x${id.split('.').map(v => (+v).toString(16).padStart(2, '0')).join('').toUpperCase()}(${id})`, 'IP-SGT Mappings as follows:'].concat(B.flatMap(b => { const c = L.c.sxp.find(x => x.n === d.name && x.peer === b.from) || {}; return [`IPv4,SGT: <${b.ip}${b.len < 32 ? '/' + b.len : ''} , ${gn(d, b.sgt)}>`, 'source  : SXP;', `Peer IP : ${c.ip};`, 'Ins Num : 1;', 'Status  : Active;', `Seq Num : ${3 + hash(b.ip) % 40}`, `Peer Seq: ${hex(b.from, 8).toUpperCase()}`]; })).concat('Total number of IP-SGT Mappings: ' + B.length).join('\n'); };
const SAPC = { 'gcm-encrypt': 'gcm-encrypt', gmac: 'gmac', 'no-encap': 'no-encap', null: 'null' };
show.ctsIf = (L, d, n) => {
  const i = d.ifs[n]; if (!i) return null; if (!i.cts) return `Global Dot1x feature is Enabled\nInterface ${longIf(n)}:\n    CTS is disabled.\n\n    L3 IPM:   disabled.`; const l = linkOf(L, d.name, n), s = i.cts.sap, k = l && l.sec && l.sec.k === 'sap' ? l.sec : null, up = l && l.fwd, st = !s ? 'NOT APPLICABLE' : k && k.ok ? 'SUCCEEDED' : 'FAILED';
  return ['Global Dot1x feature is Enabled', `Interface ${longIf(n)}:`, '    CTS is enabled, mode:    MANUAL', `    IFC state:               ${i.shut || !l || !l.phy ? 'INIT' : up ? 'OPEN' : 'SAP_NEGOTIATING'}`, `    Interface Active for ${hms(l ? since(L, 'l' + L.c.link.indexOf(l)) : 0)}.${100 + hash(n) % 800}`, '    Authentication Status:   NOT APPLICABLE', '        Peer identity:       "unknown"', `        Peer's advertised capabilities: "${s ? 'sap' : ''}"`, '    Authorization Status:    ' + (i.cts.sgt ? 'SUCCEEDED' : 'NOT APPLICABLE'), ...(i.cts.sgt ? [`        Peer SGT:            ${gn(d, i.cts.sgt)}`, `        Peer SGT assignment: ${i.cts.trust ? 'Trusted' : 'Untrusted'}`] : []),
    `    SAP Status:              ${st}`, ...(s ? ['        Version:             2', '        Configured pairwise ciphers:', ...s.modes.map(m => '            ' + SAPC[m]), '', '        Replay protection:      enabled', '        Replay protection mode: STRICT', '', `        Selected cipher:        ${k && k.ok ? k.cipher : ''}`, ''] : []), `    Propagate SGT:           ${i.cts.prop ? 'Enabled' : 'Disabled'}`, '    Cache Info:', '        Expiration            : N/A', '        Cache applied to link : NONE', '', '    Statistics:', '        authc success:              0', '        authc reject:               0', '        authc failure:              0', '        authc no response:          0', '        authc logoff:               0', `        sap success:                ${st === 'SUCCEEDED' ? 1 : 0}`, `        sap fail:                   ${st === 'FAILED' ? 3 + (L.t / 30 | 0) : 0}`, '        authz success:              ' + (i.cts.sgt ? 1 : 0), '        authz fail:                 0', '        port auth fail:             0', '', '    L3 IPM:   disabled.'].join('\n');
};
show.cts = (L, d) => {
  const I = Object.keys(d.ifs).filter(n => d.ifs[n].cts), st = n => { const l = linkOf(L, d.name, n); return d.ifs[n].shut || !l || !l.phy ? 'INIT' : l.fwd ? 'OPEN' : 'SAP_NEGOTIATING'; }, tr = I.filter(n => d.ifs[n].cts.trust).length;
  return [`CTS device identity: "${d.cid || ''}"`, 'CTS global sgt-caching: Disabled', 'CTS Ingress sgt-caching: Disabled', 'CTS sg-epg translation status: Disabled', '', `Number of CTS interfaces in MANUAL mode: ${I.length}`, '', 'Number of CTS interfaces in corresponding IFC state', ...['INIT', 'AUTHENTICATING', 'AUTHORIZING', 'SAP_NEGOTIATING', 'OPEN', 'HELD', 'DISCONNECTING', 'INVALID'].map(s => `  ${pad(s, 15)} state:  ${I.filter(n => st(n) === s).length}`), '',
    `CTS Role Based Enforcement: ${d.enf ? 'Enabled' : 'Disabled'}`, `CTS Role Based VLAN Enforcement:${d.enfV.length ? 'Enabled' : 'Disabled'}`, '', '', '='.repeat(33), 'Trusted/Un-Trusted Links', '='.repeat(34), `Number of Trusted interfaces = ${tr}`, `Number of Un-Trusted interfaces = ${I.length - tr}`].join('\n');
};
const rng = l => { const s = l.slice().sort((a, b) => a - b), o = []; for (let i = 0; i < s.length; i++) { let j = i; while (s[j + 1] === s[j] + 1) j++; o.push(j > i + 1 ? `${s[i]}-${s[j]}` : j > i ? `${s[i]},${s[j]}` : s[i]); i = j; } return o.join(','); };

// ================================================================ sorties « show » : MACsec et MKA
const mkaIfs = (L, d) => Object.keys(d.ifs).filter(n => d.ifs[n].mnl).sort(ifSort).map(n => { const l = linkOf(L, d.name, n), me = { d: d.name, i: n }, a = l && l.a.d === d.name, o = l && (a ? l.b : l.a), s = l && l.sec; return { n, l, me, o, s, ok: !!(s && s.ok && l.phy), k: PSK(L, me), p: polOf(L, me), pn: d.ifs[n].mpol || '*DEFAULT POLICY*', ks: s ? (s.ks ? s.ks === (a ? 'a' : 'b') : true) : true }; });
show.mkaSess = (L, d, n) => {
  const S = mkaIfs(L, d).filter(x => x.k && (!n || x.n === n)), ok = S.filter(x => x.ok).length, eq = '='.repeat(100); if (!S.length) return 'Total MKA Sessions....... 0\n      Secured Sessions... 0\n      Pending Sessions... 0';
  return [...(n ? [`Summary of All Currently Active MKA Sessions on Interface ${longIf(n)}...`] : [`Total MKA Sessions....... ${S.length}`, `      Secured Sessions... ${ok}`, `      Pending Sessions... ${S.length - ok}`]), '', eq, 'Interface      Local-TxSCI         Policy-Name      Inherited         Key-Server', 'Port-ID        Peer-RxSCI          MACsec-Peers     Status            CKN', eq, ...S.flatMap(x => [pad(x.n, 15) + pad(sci(L, x.me), 20) + pad(x.pn, 17) + pad('NO', 18) + (x.ks ? 'YES' : 'NO'), pad(40, 15) + pad(x.ok ? sci(L, x.o) : '0000.0000.0000/0000', 20) + pad(x.ok ? 1 : 0, 17) + pad(x.ok ? 'Secured' : 'Init', 18) + cknOf(x.k.id), ''])].join('\n');
};
const CSN = { 'gcm-aes-128': ['0080C20001000001', 'GCM-AES-128'], 'gcm-aes-256': ['0080C20001000002', 'GCM-AES-256'] };
const PEERH = ['  MI                        MN          Rx-SCI (Peer)        KS        RxSA          SSCI', ' '.repeat(61) + 'Priority  Installed', '  ' + '-'.repeat(87)];
show.mkaDet = (L, d, n) => {
  const x = mkaIfs(L, d).find(v => v.n === n); if (!x || !x.k) return 'No MKA Session(s) found.'; const mi = hex('mi' + d.name + n, 24).toUpperCase(), pm = x.o ? hex('mi' + x.o.d + x.o.i, 24).toUpperCase() : '', mn = Math.floor(L.t / 2);
  return ['MKA Detailed Status for MKA Session', '===================================', `Status: ${x.ok ? 'SECURED - Secured MKA Session with MACsec' : 'INITIALIZING - Searching for Peer (Waiting to receive first Peer MKPDU)'}`, '', `Local Tx-SCI............. ${sci(L, x.me)}`, `Interface MAC Address.... ${d.mac}`, 'MKA Port Identifier...... 40', `Interface Name........... ${longIf(n)}`, 'Audit Session ID.........', `CAK Name (CKN)........... ${cknOf(x.k.id)}`, `Member Identifier (MI)... ${mi}`, `Message Number (MN)...... ${mn}`, 'EAP Role................. NA', `Key Server............... ${x.ks ? 'YES' : 'NO'}`, `MKA Cipher Suite......... ${x.k.alg.toUpperCase()}`, '', `Latest SAK Status........ ${x.ok ? 'Rx & Tx' : 'No Rx, No Tx'}`, `Latest SAK AN............ 0`, `Latest SAK KI (KN)....... ${x.ok ? (x.ks ? mi : pm) + '00000001 (1)' : '0000000000000000000000000000000000000000 (0)'}`, 'Old SAK Status........... FIRST-SAK', 'Old SAK AN............... 0', 'Old SAK KI (KN).......... FIRST-SAK (0)', '', 'SAK Transmit Wait Time... 0s (Not waiting for any peers to respond)', 'SAK Retire Time.......... 0s (No Old SAK to retire)', 'SAK Rekey Time........... 0s (SAK Rekey interval not applicable)', '', `MKA Policy Name.......... ${x.pn}`, `Key Server Priority...... ${x.p.prio}`, 'Delay Protection......... NO', 'Delay Protection Timer.......... 0s (Not enabled)', '', `Confidentiality Offset... ${x.p.co}`, 'Algorithm Agility........ 80C201', 'SAK Rekey On Live Peer Loss........ NO', 'Send Secure Announcement.. DISABLED', 'SCI Based SSCI Computation.... NO', `SAK Cipher Suite......... ${CSN[x.ok ? x.s.cipher : x.p.ciph[0]].join(' (')})`, 'MACsec Capability........ 3 (MACsec Integrity, Confidentiality, & Offset)', 'MACsec Desired........... YES', '', `# of MACsec Capable Live Peers............ ${x.ok ? 1 : 0}`, `# of MACsec Capable Live Peers Responded.. ${x.ok && x.ks ? 1 : 0}`, '', 'Live Peers List:', ...PEERH, ...(x.ok ? [`  ${pm}  ${pad(mn + 3, 11)} ${pad(sci(L, x.o), 20)} ${pad(polOf(L, x.o).prio, 9)} YES            0`] : []), '', 'Potential Peers List:', ...PEERH].join('\n');
};
show.mkaPol = (L, d) => {
  const row = (n, p) => p.ciph.map((c, k) => pad(k ? '' : pad(n, 18) + pad(p.prio, 5) + pad('FALSE', 6) + pad(p.co, 3) + pad('FALSE', 6) + 'TRUE', 45) + pad(c.toUpperCase(), 16) + (k ? '' : Object.keys(d.ifs).filter(i => d.ifs[i].mnl && (d.ifs[i].mpol || '*DEFAULT POLICY*') === n).join(' '))).join('\n') + '\n';
  return ['MKA Policy defaults :', '          Send-Secure-Announcements: DISABLED', '', 'MKA Policy Summary...', '', 'Codes : CO - Confidentiality Offset, ICVIND - Include ICV-Indicator,', '        SAKR OLPL - SAK-Rekey On-Live-Peer-Loss,', '        DP - Delay Protect, KS Prio - Key Server Priority', '', 'Policy            KS   DP    CO SAKR  ICVIND Cipher          Interfaces', 'Name              Prio          OLPL         Suite(s)        Applied', '='.repeat(79), row('*DEFAULT POLICY*', POLDEF), ...Object.entries(d.mka).map(([n, p]) => row(n, Object.assign({}, POLDEF, p)))].join('\n').trimEnd();
};
show.mkaKc = (L, d) => { const K = Object.keys(d.kc); return ['MKA PSK Keychain(s) Summary...', '', '='.repeat(100), pad('Keychain', 25) + pad('Latest CKN', 65) + 'Interface(s)', pad('Name', 25) + pad('Latest CAK', 65) + 'Applied', '='.repeat(100), ...K.flatMap(k => { const id = Object.keys(d.kc[k]).sort()[0]; return [pad(k, 25) + pad(id ? cknOf(id) : '<no key>', 65) + Object.keys(d.ifs).filter(i => d.ifs[i].mkc === k).join(' '), ' '.repeat(25) + '<HIDDEN>', '']; })].join('\n'); };
// compteurs MKA : l'échec dit où regarder (clé différente, suite différente)
// `interface` : la session seule, sans erreurs ; sans interface (ou `show mka summary`) : totaux et compteurs d'erreurs
const mkaCnt = (L, x) => { const w = x.s && !x.s.ok ? x.s.why : null, k = x.k && x.l && x.l.phy ? Math.floor(L.t / 2) : 0; return { ok: +x.ok, gen: +(x.ok && x.ks), rcv: +(x.ok && !x.ks), tx: k, rx: x.ok || w === 'cipher' ? k : 0, ciph: w === 'cipher' ? 4 + (L.t / 60 | 0) : 0, icv: w === 'cak' ? k : 0, val: w === 'ckn' ? k : 0 }; };
const mkaBody = (c, z) => { const r = (a, v, n) => '   ' + a.padEnd(n + z, '.') + ' ' + v, q = (a, v) => '      ' + `"Distributed ${a}"`.padEnd(19 + z, '.') + ' ' + v; return ['CA Statistics', r('Pairwise CAKs Derived', 0, 24), r('Pairwise CAK Rekeys', 0, 24), r('Group CAKs Generated', 0, 24), r('Group CAKs Received', 0, 24), '', 'SA Statistics', r('SAKs Generated', c.gen, 24), r('SAKs Rekeyed', 0, 24), r('SAKs Received', c.rcv, 24), r('SAK Responses Received', c.gen, 24), '', 'MKPDU Statistics', r('MKPDUs Validated & Rx', c.rx, 24), q('SAK', c.rcv), q('CAK', 0), r('MKPDUs Transmitted', c.tx, 24), q('SAK', c.gen), q('CAK', 0)]; };
show.mkaStat = (L, d, n) => {
  const x = mkaIfs(L, d).find(v => v.n === n); if (!x) return `% MKA is not configured on ${longIf(n)}`;
  return ['MKA Statistics for Session', '='.repeat(26), 'Reauthentication Attempts.. 0', '', ...mkaBody(mkaCnt(L, x), 0)].join('\n');
};
show.mkaGlob = (L, d) => {
  const c = { ok: 0, gen: 0, rcv: 0, tx: 0, rx: 0, ciph: 0, icv: 0, val: 0 }; for (const x of mkaIfs(L, d)) { const v = mkaCnt(L, x); for (const k in c) c[k] += v[k]; }
  const r = (n, o) => Object.entries(o).map(([a, v]) => '   ' + a.padEnd(n, '.') + ' ' + v);
  return ['MKA Global Statistics', '='.repeat(21), 'MKA Session Totals', ...r(27, { Secured: c.ok, 'Fallback Secured': 0, 'Reauthentication Attempts': 0 }), '', ...r(27, { 'Deleted (Secured)': 0, 'Keepalive Timeouts': 0 }), '', ...mkaBody(c, 3), '', 'MKA Error Counter Totals', '='.repeat(24),
    'Session Failures', ...r(33, { 'Bring-up Failures': 0, 'Reauthentication Failures': 0, 'Duplicate Auth-Mgr Handle': 0 }), '', 'SAK Failures', ...r(33, { 'SAK Generation': 0, 'Hash Key Generation': 0, 'SAK Encryption/Wrap': 0, 'SAK Decryption/Unwrap': 0, 'SAK Cipher Mismatch': c.ciph }), '',
    'CA Failures', ...r(33, { 'Group CAK Generation': 0, 'Group CAK Encryption/Wrap': 0, 'Group CAK Decryption/Unwrap': 0, 'Pairwise CAK Derivation': 0, 'CKN Derivation': 0, 'ICK Derivation': 0, 'KEK Derivation': 0, 'Invalid Peer MACsec Capability': 0 }), '', 'MACsec Failures', ...r(33, { 'Rx SC Creation': 0, 'Tx SC Creation': 0, 'Rx SA Installation': 0, 'Tx SA Installation': 0 }), '',
    'MKPDU Failures', ...r(39, { 'MKPDU Tx': 0, 'MKPDU Rx ICV Verification': c.icv, 'MKPDU Rx Fallback ICV Verification': 0, 'MKPDU Rx Validation': c.val, 'MKPDU Rx Bad Peer MN': 0, 'MKPDU Rx Non-recent Peerlist MN': 0 })].join('\n');
};
show.mkaSum = (L, d) => show.mkaSess(L, d).trimEnd() + '\n\n' + show.mkaGlob(L, d);
show.msSum = (L, d) => ['Interface                     Transmit SC         Receive SC', ...Object.keys(d.ifs).filter(n => { const l = linkOf(L, d.name, n); return l && l.sec && l.phy && l.sec.ok && !/no-encap|null/.test(l.sec.cipher); }).sort(ifSort).map(n => pad(n, 35) + pad(1, 20) + '1')].join('\n');
show.msIf = (L, d, n) => {
  const i = d.ifs[n]; if (!i) return null; const l = linkOf(L, d.name, n), s = l && l.sec; if (!i.mnl && !(i.cts && i.cts.sap)) return 'MACsec is disabled'; const ok = s && s.ok && l.phy, c = !ok ? 'GCM-AES-128' : s.k === 'sap' ? 'GCM-AES-128' : s.cipher.toUpperCase(), enc = !(ok && s.k === 'sap' && s.cipher !== 'gcm-encrypt'), pn = ok ? 2300 + Math.floor(since(L, 'l' + L.c.link.indexOf(l)) * 61) : 0, o = l && (l.a.d === d.name ? l.b : l.a);
  return ['MACsec is enabled', '  Replay protect : enabled', '  Replay window : 0', '  Include SCI : yes', '  Use ES Enable : no', '  Use SCB Enable : no', '  Admin Pt2Pt MAC : forceTrue(1)', '  Pt2Pt MAC Operational : no', `  Cipher : ${c}`, `  Confidentiality Offset : ${ok && s.co || 0}`, '', ' Capabilities', '  ICV length : 16', '  Data length change supported: yes', '  Max. Rx SA : 16', '  Max. Tx SA : 16', '  Max. Rx SC : 8', '  Max. Tx SC : 8', '  Validate Frames : strict', '  PN threshold notification support : Yes', `  Ciphers supported : GCM-AES-128`, '                      GCM-AES-256', '', ...(ok ? [' Transmit Secure Channels', `  SCI : ${sci(L, { d: d.name, i: n }).replace(/[./]/g, '').toUpperCase()}`, '   SC state : inUse(1)', '   Current AN: 0', '   Previous AN: -', `   Next PN: ${pn + 1}`, '   SA State: inUse(1)', `   Confidentiality : ${enc ? 'yes' : 'no'}`, '   SAK Unchanged : no', '   SC Statistics', `    Auth-only Pkts : ${enc ? 0 : pn}`, `    Encrypted Pkts : ${enc ? pn : 0}`, '', ' Receive Secure Channels', `  SCI : ${sci(L, o).replace(/[./]/g, '').toUpperCase()}`, '   SC state : inUse(1)', '   Current AN: 0', `   Next PN: ${pn - 37}`, '   SC Statistics', '    Notvalid pkts 0', '    Invalid pkts 0', `    Valid pkts ${pn - 38}`, '    Late pkts 0'] : [' Transmit Secure Channels', '', ' Receive Secure Channels'])].join('\n');
};

// ================================================================ interfaces, journal, version
const ifSt = (L, d, n) => { const i = d.ifs[n]; if (i.shut) return ['administratively down', 'down']; if (/^(Vl|Lo)/.test(n)) return ['up', 'up']; const l = linkOf(L, d.name, n), h = Object.values(L.D).find(x => x.kind === 'host' && x.sw === d.name && x.port === n); if (l) return l.phy ? ['up', l.fwd ? 'up' : 'down'] : ['down', 'down']; return h && !h.off ? ['up', 'up'] : ['down', 'down']; };
show.ipBrief = (L, d) => ['Interface              IP-Address      OK? Method Status                Protocol'].concat(Object.keys(d.ifs).sort(ifSort).map(n => { const i = d.ifs[n], s = ifSt(L, d, n); return pad(longIf(n), 23) + pad(i.ip != null ? n2ip(i.ip) : 'unassigned', 16) + pad('YES', 4) + pad(i.ip != null ? 'NVRAM' : 'unset', 7) + pad(s[0], 22) + s[1]; })).join('\n');
show.ifStatus = (L, d) => ['', 'Port         Name               Status       Vlan       Duplex  Speed Type'].concat(d.ports.map(n => { const i = d.ifs[n], s = ifSt(L, d, n), te = n.startsWith('Te'); return pad(n, 13) + pad(i.desc.slice(0, 18), 19) + pad(s[0] === 'up' ? 'connected' : i.shut ? 'disabled' : 'notconnect', 13) + pad(i.mode === 'trunk' ? 'trunk' : i.vlan, 11) + lpad(s[0] === 'up' ? (te ? 'full' : 'a-full') : 'auto', 6) + '  ' + lpad(s[0] === 'up' ? (te ? '10G' : 'a-1000') : 'auto', 5) + ' ' + (te ? 'SFP-10GBase-SR' : '10/100/1000BaseTX'); })).join('\n');
show.cdp = (L, d) => ['Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge', '                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone', '', 'Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID', ...L.c.link.filter(l => l.fwd && !l.wan && [l.a.d, l.b.d].includes(d.name)).map(l => { const [m, o] = l.a.d === d.name ? [l.a, l.b] : [l.b, l.a]; return pad(L.D[o.d].host, 17) + pad(m.i.slice(0, 2) === 'Te' ? 'Ten ' + m.i.slice(2) : m.i, 18) + pad(120 + hash(o.d) % 50, 14) + pad('S I', 10) + pad(L.D[o.d].model.slice(0, 9), 10) + 'Ten ' + o.i.slice(2); })].join('\n');
show.log = d => ['Syslog logging: enabled (0 messages dropped, 0 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', '    Console logging: level debugging', `    Buffer logging:  level debugging, ${d.log.length} messages logged`, '', 'Log Buffer (102400 bytes):', ''].concat(d.log).join('\n');
show.version = (L, d) => ['Cisco IOS XE Software, Version 17.12.04', 'Cisco IOS Software [Dublin], Catalyst L3 Switch Software (CAT9K_IOSXE), Version 17.12.4, RELEASE SOFTWARE (fc5)', '', `${d.host} uptime is 9 weeks, 3 days, 2 hours, 41 minutes`, '', `cisco ${d.model} processor with 1331521K/6147K bytes of memory.`, `Processor board ID ${d.sn}`, '', 'Configuration register is 0x102'].join('\n');

// ================================================================ show running-config
X.runIf = (L, d, n) => {
  const i = d.ifs[n], o = ['interface ' + longIf(n)]; if (i.desc) o.push(' description ' + i.desc);
  if (/^(Vl|Lo)/.test(n)) o.push(i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address'); else if (i.mode === 'trunk') o.push(' switchport mode trunk'); else o.push(` switchport access vlan ${i.vlan}`, ' switchport mode access');
  if (i.mnl) o.push(' macsec network-link'); if (i.cts) { o.push(' cts manual'); if (i.cts.sgt) o.push(`  policy static sgt ${i.cts.sgt}${i.cts.trust ? ' trusted' : ''}`); if (!i.cts.prop) o.push('  no propagate sgt'); if (i.cts.sap) o.push(`  sap pmk ${i.cts.sap.pmk} mode-list ${i.cts.sap.modes.join(' ')}`); }
  if (i.mpol) o.push(' mka policy ' + i.mpol); if (i.mkc) o.push(' mka pre-shared-key key-chain ' + i.mkc); if (i.shut) o.push(' shutdown'); return o.join('\n');
};
X.runCfg = (L, dn) => {
  const d = L.D[dn], o = [], b = (...x) => { x = x.filter(y => y != null); if (x.length) o.push(...x, '!'); };
  b('version 17.12', 'service timestamps log datetime msec localtime'); b('hostname ' + d.host);
  if (d.nm) { b('aaa new-model'); for (const [n, s] of Object.entries(d.grp)) b(`aaa group server radius ${n}`, ...s.map(x => ' server name ' + x)); b(...Object.entries(d.author).map(([n, g]) => `aaa authorization network ${n} group ${g}`)); }
  if (d.ctsList) b('cts authorization list ' + d.ctsList);
  b(...Object.entries(d.maps).map(([, m]) => m.k === 'ip' ? `cts role-based sgt-map ${m.ip}${m.len < 32 ? '/' + m.len : ''} sgt ${m.sgt}` : `cts role-based sgt-map vlan-list ${m.vlan} sgt ${m.sgt}`), d.enf ? 'cts role-based enforcement' : null, d.enfV.length ? `cts role-based enforcement vlan-list ${rng(d.enfV)}` : null, d.mon ? 'cts role-based monitor all' : null, d.dperm ? `cts role-based permissions default ${d.dperm}` : null, ...Object.entries(d.perms).map(([k, l]) => `cts role-based permissions from ${k.replace('|', ' to ')} ${l.join(' ')}`));
  if (d.sxp.en || d.sxp.peers.length || d.sxp.pw) b(d.sxp.en ? 'cts sxp enable' : null, d.sxp.src ? 'cts sxp default source-ip ' + d.sxp.src : null, d.sxp.pw ? 'cts sxp default password ' + d.sxp.pw : null, ...d.sxp.peers.map(p => `cts sxp connection peer ${p.ip}${p.src ? ' source ' + p.src : ''} password ${p.pw} mode local ${p.lm}${p.lm === 'both' ? '' : ' hold-time 0 0'}`));
  for (const [n, k] of Object.entries(d.kc)) b(`key chain ${n} macsec`, ...Object.entries(k).flatMap(([id, x]) => [` key ${id}`, ...(x.alg ? ['   cryptographic-algorithm ' + x.alg] : []), ...(x.str ? ['   key-string ' + x.str] : [])]));
  for (const [n, p] of Object.entries(d.mka)) b('mka policy ' + n, p.prio ? ' key-server priority ' + p.prio : null, p.ciph ? ' macsec-cipher-suite ' + p.ciph.join(' ') : null, p.co ? ' confidentiality-offset ' + p.co : null);
  for (const i of Object.keys(d.ifs).sort(ifSort)) b(X.runIf(L, d, i));
  for (const [n, l] of Object.entries(d.racl)) b('ip access-list role-based ' + n, ...l.map((e, k) => ` ${(k + 1) * 10} ${aceTxt(e)}`));
  for (const [n, r] of Object.entries(d.rad)) b('radius server ' + n, r.ip ? ` address ipv4 ${r.ip} auth-port ${r.auth || 1812} acct-port ${r.acct || 1813}` : null, r.key ? ` pac key ${r.key}` : null); o.push('end'); return o.join('\n');
};

// ================================================================ défense contre les menaces : pare-feu de nouvelle génération et postes
const SHA = X.SHA = { fact: hex('facture-pdf-exe', 64), teams: hex('msteams', 64), pos: hex('caisse-v4', 64) }, C2 = X.C2 = '198.51.100.77';
/* règle de pare-feu : { id, n, sz, dz, src, app, port, url, act, ips, file, log } ; « any » partout où rien n'est précisé */
const RD = { sz: 'any', dz: 'any', src: 'any', app: 'any', port: 'any', url: 'any', act: 'Allow', ips: '', file: '', log: true, on: true };
X.mkTd = o => {
  const rules = (o.rules || []).map((r, i) => Object.assign({ id: i + 1 }, RD, r)); return { rules, def: o.def || 'Block All Traffic', live: clone(rules), liveDef: o.def || 'Block All Traffic', liveSi: clone(o.si || []), dirty: false, si: clone(o.si || []), nid: rules.length + 1,
    eps: clone(o.eps || []), groups: clone(o.groups || []), block: clone(o.block || []), intr: clone(o.intr || []), files: clone(o.files || []), conns: clone(o.conns || []), evs: clone(o.evs || []), traj: clone(o.traj || {}), last: null };
};
const inList = (v, x) => v === 'any' || String(v).split(/\s*,\s*/).some(y => y.toLowerCase() === String(x == null ? '' : x).toLowerCase());
/* flux = { sz, dz, src, app, port, url, dip, bad (contenu malveillant), sig (attaque connue) } → { act, rule, by } */
X.fwEval = (T, f, live = true) => {
  if ((live ? T.liveSi : T.si).includes(f.dip)) return { act: 'Block', rule: null, by: 'Security Intelligence' };
  for (const r of live ? T.live : T.rules) {
    if (!r.on || !inList(r.sz, f.sz) || !inList(r.dz, f.dz) || !inList(r.src, f.src) || !inList(r.port, f.port) || !inList(r.app, f.app) || !inList(r.url, f.url)) continue; if (r.act === 'Monitor') continue; if (r.act === 'Trust') return { act: 'Allow', rule: r, by: 'Trust, sans inspection' }; if (/^Block/.test(r.act)) return { act: 'Block', rule: r, by: r.act };
    if (f.sig && r.ips) return { act: 'Block', rule: r, by: 'Intrusion Policy' }; if (f.bad && r.file) return { act: 'Block', rule: r, by: 'File Policy' }; return { act: 'Allow', rule: r, by: 'Allow' + (r.ips || r.file ? ', inspecté' : '') };
  }
  return { act: (live ? T.liveDef : T.def) === 'Block All Traffic' ? 'Block' : 'Allow', rule: null, by: 'Default Action' };
};
X.fwDeploy = L => { const T = L.td; T.live = clone(T.rules); T.liveDef = T.def; T.liveSi = clone(T.si); T.dirty = false; T.last = L.t; ev(L, 'fwdeploy', {}); };
// un exécutable sur un poste : bloqué si la liste le désigne, si la politique du groupe protège et si le verdict est mauvais
X.epRun = (L, name, sha) => { const T = L.td, e = T.eps.find(x => x.n === name), g = T.groups.find(x => x.n === e.g); if (T.block.includes(sha)) return { run: false, by: 'Outbreak Control' }; if (sha === SHA.fact) return g.pol === 'Protect' ? { run: false, by: 'Politique Protect' } : { run: true, by: 'Politique Audit : détecté, non bloqué' }; return { run: true, by: 'Fichier connu, sain' }; };

// ================================================================ API des objectifs
X.api = {
  conn: (L, s, d, pr = 'tcp', dp = 443) => conn(X.fork(L), s, d, pr, dp), packet: (L, k) => packet(X.fork(L), k), ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))), link: (L, dn, ifn) => linkOf(L, dn, ifn), sxp: (L, dn, ip) => L.c.sxp.find(c => c.n === dn && c.ip === ip), sgt: sgtOf, perm: permOf, saved: (L, n) => L.D[n].saved, fw: (L, f) => X.fwEval(L.td, f), run: X.epRun,
  what: (L, f, g) => { const M = X.fork(L); f(M); compute(M); return g(M); }, compute, deploy, fwDeploy: X.fwDeploy, act: (L, k, o) => ev(L, k, o || {}),
};
// copie de travail : un objectif ne doit jamais laisser de trace dans les compteurs ni les journaux de la mission
X.fork = L => { const M = { D: clone(L.D), R: {}, ev: [], t: L.t, links: L.links, ise: clone(L.ise), td: clone(L.td), api: clone(L.api), bg: [], quiet: true, boot: false, c: null, st: {}, spec: L.spec, ui: {} }; compute(M); return M; };
Object.assign(X, { two, pad, lpad, ip2n, n2ip, maskOf, lenOf, isMask, netOf, hash, hex, hms, clone, normIf, longIf, ifSort, mkIf, devsOf, isDev, emit, ev, compute, createLab, snapshot, restore, tick, nowMs, frDate, parseAce, parseAcl, aceTxt, aceHit, grpName, loIp, ctsWhy, pullEnv, pullPol, deploy, path, ownerOf, reach, conn, packet, permOf, defOf, judge, sgtOf, linkOf, hostOf, rng, PORTN, HW, sci, PSK, polOf, mkaIfs, traffic, ifSt, T0 });
})(typeof window !== 'undefined' ? window : globalThis);

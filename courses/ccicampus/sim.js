/* Uptime — cours CCICAMPUS (CCIE Enterprise Infrastructure v1.1, point 1.1) : campus commuté sur Catalyst 9300 (IOS XE 17.9).
   Modèle sans DOM, repris du cours encl2 et étendu : MTU de bout en bout (système, port, IP), liens à sens unique, UDLD, loop guard et
   dispute, VLAN voix (CDP et LLDP-MED), VLAN étendus, EtherChannel de couche 3, pile et agrégat multichâssis, hachage des flux et charge
   des membres, table MAC et inondation, minuteurs STP, adressage IPv4 et IPv6.
   L'état persistant vit dans L.D (configurations) et L.st (mémoire des protocoles) ; compute(L) en dérive L.c. L'interpréteur est dans engine.js. */
(function (G) {
'use strict';

// ================================================================ utilitaires
const two = n => String(n).padStart(2, '0');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const T0 = Date.UTC(2027, 2, 9, 8, 40, 0);
const clk = L => new Date(T0 + Math.floor((L.t || 0) * 1000));
function stamp(L) { L.seq = (L.seq || 0) + 1; const ms = T0 + Math.floor((L.t || 0) * 1000) + L.seq * 137; const d = new Date(ms); return `*${MON[d.getUTCMonth()]} ${two(d.getUTCDate())} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}.${String(ms % 1000).padStart(3, '0')}: `; }
const hms = L => { const d = clk(L); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`; };
const dayOf = L => { const d = clk(L); return `${DOW[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${d.getUTCDate()} ${d.getUTCFullYear()}`; };
const ip2n = s => { const p = String(s).split('.'); if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || +x > 255)) return null; return p.reduce((a, x) => a * 256 + +x, 0) >>> 0; };
const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const lenOf = m => { let n = 0; for (let i = 31; i >= 0; i--) { if (m >>> i & 1) n++; else break; } return n; };
const maskOf = l => l <= 0 ? 0 : (0xffffffff << (32 - l)) >>> 0;
const isMask = m => m != null && maskOf(lenOf(m)) === m;
const sameNet = (a, b, m) => ((a & m) >>> 0) === ((b & m) >>> 0);
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const macHex = m => String(m).toLowerCase().replace(/[^0-9a-f]/g, '');
const macDot = m => { const h = macHex(m).padStart(12, '0'); return h.slice(0, 4) + '.' + h.slice(4, 8) + '.' + h.slice(8, 12); };
const isMac = s => /^[0-9a-f]{4}\.[0-9a-f]{4}\.[0-9a-f]{4}$/i.test(String(s));
const macAdd = (m, k) => { const n = parseInt(macHex(m), 16) + k; return macDot(n.toString(16)); };
// listes de VLAN « 10,20,30-32 »
function parseVlans(s, lo = 1, hi = 4094) {
  if (s == null || !String(s).trim()) return null; const out = new Set();
  for (const part of String(s).split(',')) {
    const m = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/); if (!m) return null;
    const a = +m[1], b = m[2] != null ? +m[2] : a; if (a < lo || b > hi || b < a) return null;
    for (let v = a; v <= b; v++) out.add(v);
  }
  return [...out].sort((x, y) => x - y);
}
function fmtVlans(list) {
  const v = [...new Set(list)].sort((a, b) => a - b), out = [];
  for (let i = 0; i < v.length;) { let j = i; while (j + 1 < v.length && v[j + 1] === v[j] + 1) j++; out.push(j > i ? `${v[i]}-${v[j]}` : String(v[i])); i = j + 1; }
  return out.join(',') || 'none';
}
const ALLV = parseVlans('1-4094');

// ================================================================ matériel du campus de formation d'Aurora
const range = (pre, a, b) => Array.from({ length: b - a + 1 }, (_, k) => pre + (a + k));
const P24 = [...range('Gi1/0/', 1, 24), ...range('Te1/1/', 1, 8)], P48 = [...range('Gi1/0/', 1, 48), ...range('Te1/1/', 1, 8)];
const PILE = [...P24, ...range('Gi2/0/', 1, 24), ...range('Te2/1/', 1, 8)];
const sw = (model, mac, ports, sn, x = {}) => Object.assign({ kind: 'sw', model, l3: true, mac, ports, sn, lic: 'network-advantage' }, x);
const HW = {
  coeur1: sw('C9300-24T', '7c21.0e5a.0a00', P24, 'FOC2701L0C1'),
  dist1: sw('C9300-24T', '7c21.0e5a.c100', P24, 'FOC2701L0D1'),
  dist2: sw('C9300-24T', '7c21.0e5a.d200', P24, 'FOC2701L0D2'),
  pile1: sw('C9300-24T', '7c21.0e5b.1100', PILE, 'FOC2702L0P1', { stack: ['7c21.0e5b.1100', '7c21.0e5b.2200'] }),
  acc1: sw('C9300-48P', '70d3.79e6.1500', P48, 'FOC2703L0A1'),
  acc2: sw('C9300-48P', '70d3.79e6.2600', P48, 'FOC2703L0A2'),
  acc3: sw('C9300-48P', '70d3.79e6.3700', P48, 'FOC2703L0A3'),
  presse1: sw('C9300-24T', '00a3.d1f4.1800', P24, 'FOC2549Y0PR'),
  'mini-sw': { kind: 'dumb', model: 'commutateur de bureau 5 ports non administrable', ports: ['p1', 'p2', 'p3', 'p4', 'p5'] },
};
// plan d'adressage : VLAN V -> 10.80.V.0/24 et 2001:db8:80:V::/64 ; le VLAN 2010 prend le sous-réseau 210
const v3 = v => v < 256 ? v : v === 2010 ? 210 : null;
const H = (v, n, mac, role, x = {}) => Object.assign({ v, n, mac, role }, x);
const HOSTS = {
  'pc-form01': H(10, 21, 'bc24.1180.0c21', 'poste de formation'), 'pc-form02': H(10, 22, 'bc24.1180.0c22', 'poste de formation'), 'pc-form03': H(10, 23, 'bc24.1180.0c23', 'poste de formation'), 'pc-form04': H(10, 24, 'bc24.1180.0c24', 'poste de formation'), 'pc-form05': H(10, 25, 'bc24.1180.0c25', 'poste de formation'), 'pc-form06': H(10, 26, 'bc24.1180.0c26', 'poste de formation'),
  'tel-form01': H(40, 121, '8478.ac11.0121', 'téléphone IP', { phone: true }), 'tel-form02': H(40, 122, '8478.ac11.0122', 'téléphone IP', { phone: true }), 'tel-form03': H(40, 123, '8478.ac11.0123', 'téléphone IP', { phone: true }),
  'srv-voix': H(40, 10, 'bc24.11c0.0010', 'serveur d\'appels', { lldp: true }),
  'cam-hall01': H(50, 21, 'a41a.3a80.0121', 'caméra du hall'), 'cam-hall02': H(50, 22, 'a41a.3a80.0122', 'caméra du stade'), regie01: H(50, 10, 'a41a.3a80.0110', 'enregistreur vidéo', { lldp: true }),
  nas01: H(60, 10, 'bc24.11d0.0010', 'stockage, trames jumbo', { mtu: 9000, lldp: true, linux: true }), sauv01: H(60, 20, 'bc24.11d0.0020', 'sauvegarde, trames jumbo', { mtu: 9000, lldp: true, linux: true }),
  'pc-presse01': H(70, 21, 'bc24.1181.0c31', 'poste de la salle de presse'),
  'srv-dc01': H(200, 10, 'bc24.11e0.0010', 'serveur du siège', { lldp: true }), 'srv-dc02': H(200, 11, 'bc24.11e0.0011', 'serveur du siège', { lldp: true }),
  'invite01': H(2010, 21, '3c22.fb70.0021', 'borne des visiteurs'),
};
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet', 'Gig '], ['tengigabitethernet', 'Te', 'TenGigabitEthernet', 'Ten '], ['port-channel', 'Po', 'Port-channel', 'Por '], ['vlan', 'Vl', 'Vlan', 'Vla '], ['loopback', 'Lo', 'Loopback', 'Loo ']];
function normIf(t) {
  const m = String(t || '').toLowerCase().replace(/\s+/g, '').match(/^([a-z-]+)(\d+(?:\/\d+)*(?:\.\d+)?)$/); if (!m) return null;
  const x = IFT.find(i => i[0].startsWith(m[1])); return x ? x[1] + m[2] : null;
}
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(2) : n; };
const cdpIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[3] + n.slice(2) : n; };
const ifKey = s => s.replace(/\d+/g, d => d.padStart(5, '0'));
const ifSort = (a, b) => { const o = x => ['Gi', 'Te', 'Po', 'Vl', 'Lo'].indexOf(x.slice(0, 2)); return o(a) - o(b) || (ifKey(a) < ifKey(b) ? -1 : ifKey(a) > ifKey(b) ? 1 : 0); };
const isFiber = (d, ifn) => /^Te/.test(ifn);
const portMbps = ifn => /^Te/.test(ifn) ? 10000 : 1000;

// ================================================================ fabrication des équipements
function mkPort() {
  return { desc: '', shut: false, sw: true, mode: 'auto', nonego: false, acc: 1, native: 1, allowed: null, cg: null, proto: null, speed: null, lpp: null, rate: null, silent: true,
    maxb: null, minl: null, standalone: false,
    stp: { pf: null, bg: null, bf: null, guard: null, link: null, cost: {}, prio: {} },
    ip: null, mask: null, ip6: [], v6: false, err: null, errAt: 0,
    voice: null, mtu: null, ipmtu: null, ip6mtu: null, arpT: null, udld: null, cdp: true, lldpT: true, lldpR: true, li: 300 };
}
function mkSw(name) {
  const hw = HW[name];
  const d = { kind: 'sw', name, host: 'Switch', model: hw.model, l3: !!hw.l3, mac: hw.mac, ifs: {},
    vlans: { 1: { name: 'default' }, 1002: { name: 'fddi-default', unsup: true }, 1003: { name: 'token-ring-default', unsup: true }, 1004: { name: 'fddinet-default', unsup: true }, 1005: { name: 'trnet-default', unsup: true } },
    vtp: { mode: 'server', domain: '', ver: 1, rev: 0 },
    stp: { mode: 'rapid-pvst', prio: {}, mst: { name: '', rev: 0, map: {}, prio: {} }, pcm: 'long', tm: {}, mtm: null, pfDef: false, bgDef: false, bfDef: false, lgDef: false, sim: true, hops: 20, off: [] },
    err: { causes: [], interval: 300 }, lb: 'src-mac', lsp: 32768, ecg: true, tagNat: false, routing: false, routes: [], dgw: null, v6r: false, routes6: [],
    mtu: 1500, udld: null, udldT: 15, cdp: true, lldp: false, aging: 300, agingV: {}, macs: [], sw1: [],
    dbg: [], log: [], saved: true };
  hw.ports.forEach(p => { d.ifs[p] = mkPort(); });
  d.ifs.Vl1 = Object.assign(mkPort(), { sw: false, svi: true, shut: true });
  return d;
}
const ifMac = (d, ifn) => { const hw = HW[d.name]; const k = hw.ports.indexOf(ifn); return macAdd(d.mac, k >= 0 ? k + 1 : (ifn.startsWith('Vl') ? 0x40 + (+ifn.slice(2) % 64) : 0x3f)); };

// ================================================================ création, sérialisation
// l'interpréteur (engine.js) s'enregistre ici : createLab lui fait taper les configurations de départ
const CLI = { session: null, exec: null };
const ev = (L, k, o) => { L.ev.push(Object.assign({ k, t: L.t }, o)); if (L.ev.length > 300) L.ev.splice(0, L.ev.length - 300); };
function emit(L, dn, line) {
  const d = L.D[dn]; if (!d || !d.log) return; const s = stamp(L) + line;
  d.log.push(s); if (d.log.length > 200) d.log.splice(0, d.log.length - 200);
  if (!L.quiet && L.R[dn]) L.R[dn].out.push(s);
}
const ST0 = () => ({ prev: {}, since: {}, rl: {}, arp: [], tc: {}, loss: {}, nd: {}, gi: {} });
function createLab(spec) {
  const net = spec.net || {};
  const L = { D: {}, R: {}, ev: [], t: 0, seq: 0, links: [], flows: (net.flows || []).slice(), st: ST0(), quiet: true, boot: true, c: null, spec: { id: spec.id } };
  for (const n of net.devs || []) {
    const hw = HW[n];
    if (hw && hw.kind === 'sw') L.D[n] = mkSw(n);
    else if (hw && hw.kind === 'dumb') L.D[n] = { kind: 'dumb', name: n, model: hw.model };
    else if (HOSTS[n]) L.D[n] = { kind: HOSTS[n].phone ? 'phone' : 'host', name: n };
  }
  L.links = (net.links || []).map(l => ({ a: { d: l[0], p: l[1] }, b: { d: l[2], p: l[3] } })).filter(l => L.D[l.a.d] && L.D[l.b.d]);
  for (const [n, cfg] of Object.entries(net.cfg || {})) {
    if (!L.D[n]) continue;
    const S = CLI.session(L, n); S.mode = 'conf';
    for (const line of cfg.split('\n')) { const t = line.trim(); if (t && t !== '!') { const r = CLI.exec(S, line); if (r && r.out && /^\s*\^|% (Invalid|Incomplete|Ambiguous)/m.test(r.out)) (L.bad ||= []).push(n + ' : ' + t); } }
    L.D[n].saved = true;
  }
  // le journal garde la trace des défauts déjà présents, horodatés un peu plus tôt dans la matinée ;
  // les liens étaient sains avant de perdre un sens : loop guard se souvient des BPDU entendues
  L.t = -4210; if (typeof spec.setup === 'function') spec.setup(L);
  L.boot = false; L.init = true; compute(L);
  if (net.loss && net.loss.length) { for (const [d, p] of net.loss) L.st.loss[PK(d, p)] = 1; compute(L); }
  L.init = false; L.t = 0; L.seq = 0; L.st.cfg0 = {}; for (const d of Object.values(L.D)) if (d.ifs) L.st.cfg0[d.name] = cfgKey(d);
  for (const d of Object.values(L.D)) if (d.ifs) for (const i of Object.values(d.ifs)) if (i.err) i.errAt = 0;
  for (const r of Object.values(L.R)) r.out.length = 0;
  L.quiet = false; L.ev = [];
  return L;
}
// la sauvegarde ne garde, pour chaque port, que ce qui diffère d'un port d'usine
const DEFP = JSON.stringify(mkPort());
function packD(D) {
  const def = JSON.parse(DEFP), out = {};
  for (const [n, d] of Object.entries(D)) { if (!d.ifs) { out[n] = d; continue; } const ifs = {}; for (const [k, i] of Object.entries(d.ifs)) { const x = {}; for (const [f, v] of Object.entries(i)) if (JSON.stringify(v) !== JSON.stringify(def[f])) x[f] = v; ifs[k] = x; } out[n] = Object.assign({}, d, { ifs }); }
  return out;
}
function unpackD(D) { for (const d of Object.values(D)) if (d.ifs) for (const k of Object.keys(d.ifs)) d.ifs[k] = Object.assign(mkPort(), d.ifs[k]); return D; }
function snapshot(L) { return JSON.stringify({ v: 1, D: packD(L.D), ev: L.ev, t: L.t, seq: L.seq, st: L.st }); }
function restore(spec, snap) {
  const L = createLab(spec);
  let s = snap; if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } }
  if (!s || s.v !== 1 || !s.D) return L;
  L.D = unpackD(JSON.parse(JSON.stringify(s.D))); L.ev = s.ev || []; L.t = s.t || 0; L.seq = s.seq || 0; L.st = Object.assign(ST0(), s.st || {});
  L.quiet = true; compute(L); L.quiet = false;
  for (const r of Object.values(L.R)) r.out.length = 0;
  return L;
}
// empreinte de la configuration d'un commutateur, sans ses états passagers : sert à prouver qu'on n'y a pas touché
const cfgKey = d => { const x = JSON.parse(JSON.stringify(packD({ d }).d)); for (const k of ['log', 'dbg', 'saved']) delete x[k]; for (const i of Object.values(x.ifs)) { delete i.err; delete i.errAt; } return hash(JSON.stringify(x, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort((a, b) => a[0] < b[0] ? -1 : 1)) : v)); };
// copie de travail pour les questions « et si… ? » : on y coupe un lien ou un équipement, puis on laisse le temps converger
function fork(L, f) {
  const c = x => JSON.parse(JSON.stringify(x));
  const M = { D: c(L.D), R: {}, ev: [], t: L.t, seq: L.seq, links: L.links, flows: L.flows, st: c(L.st), quiet: true, c: null, spec: L.spec };
  if (f) f(M); compute(M); M.t += 90; compute(M); return M;
}
const lost = (L, d, p) => !!L.st.loss[d + '|' + p];

// ================================================================ état dérivé : couche physique
const devs = (L, k) => Object.values(L.D).filter(d => !k || d.kind === k);
const PK = (d, p) => d + '|' + p;
function linkOf(L, d, p) { for (const l of L.links) { if (l.a.d === d && l.a.p === p) return { me: l.a, peer: l.b, l }; if (l.b.d === d && l.b.p === p) return { me: l.b, peer: l.a, l }; } return null; }
function adminUp(L, d, p) {
  const D = L.D[d]; if (!D) return false;
  if (D.kind !== 'sw') return true;
  const i = D.ifs[p]; return !!i && !i.shut && !i.err;
}
// vitesse d'un lien cuivre : le réglage forcé le plus lent des deux extrémités l'emporte
function linkMbps(L, l) {
  const one = e => { const D = L.D[e.d]; const i = D && D.ifs && D.ifs[e.p]; return Math.min(portMbps(e.p), i && i.speed ? i.speed : portMbps(e.p)); };
  const sp = [l.a, l.b].filter(e => L.D[e.d].kind === 'sw').map(one); return Math.min(...sp);
}
function speedOf(L, dn, ifn) { const P = L.c.P[PK(dn, ifn)]; const i = L.D[dn].ifs[ifn]; return P ? P.mbps : i && i.speed ? i.speed : portMbps(ifn); }
const protoOf = m => m === 'active' || m === 'passive' ? 'LACP' : m === 'desirable' || m === 'auto' ? 'PAgP' : 'on';

// ================================================================ agrégation : LACP, PAgP et mode on
// Drapeaux d'un membre, comme dans « show etherchannel summary » : P agrégé, s suspendu, I indépendant, H réserve, D coupé.
function computePhys(L, c) {
  c.P = {}; c.po = {};
  for (const l of L.links) {
    const up = adminUp(L, l.a.d, l.a.p) && adminUp(L, l.b.d, l.b.p), mbps = linkMbps(L, l);
    for (const [me, peer] of [[l.a, l.b], [l.b, l.a]]) c.P[PK(me.d, me.p)] = { up, peer, link: l, mbps, lacp: null, po: null };
  }
  const M = {}; // état de négociation de chaque membre
  for (const d of devs(L, 'sw')) {
    const groups = {};
    for (const [ifn, i] of Object.entries(d.ifs)) if (i.cg) (groups[i.cg.id] ||= []).push(ifn);
    for (const [gid, mem] of Object.entries(groups)) {
      mem.sort(ifSort); const po = 'Po' + gid, poI = d.ifs[po];
      const st = c.po[PK(d.name, po)] = { mem: {}, up: false, partner: null, reason: {}, mem0: mem };
      // vitesse de référence : la plus rapide parmi les membres actifs ; un membre plus lent est incompatible
      const live = mem.filter(m => (c.P[PK(d.name, m)] || {}).up); const ref = live.slice().sort((a, b) => speedOf(L, d.name, b) - speedOf(L, d.name, a) || ifSort(a, b))[0];
      for (const ifn of mem) {
        const i = d.ifs[ifn], P = c.P[PK(d.name, ifn)], k = PK(d.name, ifn);
        if (i.err || !P || !P.up) { M[k] = 'D'; continue; }
        if (poI && !sameL2(i, poI)) { M[k] = 's'; st.reason[ifn] = [po, diffReason(i, poI)]; continue; }
        if (ref && P.mbps !== speedOf(L, d.name, ref)) { M[k] = 's'; st.reason[ifn] = [ref, `speed of ${ifn} is ${P.mbps}M, ${ref} is ${speedOf(L, d.name, ref)}M`]; continue; }
        const pd = L.D[P.peer.d], pi = pd && pd.kind === 'sw' ? pd.ifs[P.peer.p] : null; const my = i.cg.mode, his = pi && pi.cg ? pi.cg.mode : null;
        if (my === 'on') M[k] = 'P';
        else if (!his || protoOf(my) !== protoOf(his)) M[k] = 'x';
        else if (protoOf(my) === 'LACP') M[k] = (my === 'active' || his === 'active') && !lost(L, d.name, ifn) && !lost(L, P.peer.d, P.peer.p) ? 'P' : 'x';
        else M[k] = my === 'desirable' || his === 'desirable' ? 'P' : 'x';
      }
    }
  }
  // un membre suspendu se tait : son vis-à-vis n'a plus de partenaire (sauf en mode on, qui n'écoute rien)
  for (const k of Object.keys(M)) { const [dn, ifn] = k.split('|'); if (M[k] !== 'P' || L.D[dn].ifs[ifn].cg.mode === 'on') continue; const p = c.P[k].peer; if (M[PK(p.d, p.p)] === 's') M[k] = 'x'; }
  // un agrégat n'a qu'un partenaire : même voisin, même groupe en face
  for (const [k, st] of Object.entries(c.po)) {
    const [dn] = k.split('|'); let ref = null;
    for (const ifn of st.mem0) { if (M[PK(dn, ifn)] !== 'P') continue; const p = c.P[PK(dn, ifn)].peer, pi = L.D[p.d].ifs && L.D[p.d].ifs[p.p]; const id = p.d + '|' + (pi && pi.cg ? pi.cg.id : p.p); if (!ref) { ref = id; st.partner = p.d; } else if (ref !== id && L.D[dn].ifs[ifn].cg.mode !== 'on') { M[PK(dn, ifn)] = 's'; st.reason[ifn] = [st.mem0[0], 'partner of the port is different']; } }
  }
  for (const k of Object.keys(M)) { const [dn, ifn] = k.split('|'); if (M[k] !== 'P' || L.D[dn].ifs[ifn].cg.mode === 'on') continue; const p = c.P[k].peer; if (M[PK(p.d, p.p)] === 's') M[k] = 'x'; }
  // LACP max-bundle : le système de plus petit identifiant choisit les membres actifs, les autres attendent (H)
  for (const [k, st] of Object.entries(c.po)) {
    const [dn, po] = k.split('|'), d = L.D[dn]; const act = st.mem0.filter(m => M[PK(dn, m)] === 'P' && protoOf(d.ifs[m].cg.mode) === 'LACP'); if (!act.length || !st.partner) continue;
    const pd = L.D[st.partner], pPo = 'Po' + pd.ifs[c.P[PK(dn, act[0])].peer.p].cg.id;
    const lim = Math.min(d.ifs[po].maxb || 8, (pd.ifs[pPo] || {}).maxb || 8); st.lim = lim;
    const mine = sysKey(d) < sysKey(pd); st.decider = mine ? dn : st.partner;
    const rank = m => { const p = c.P[PK(dn, m)].peer; const D = mine ? d : pd, x = mine ? m : p.p; return [D.ifs[x].lpp != null ? D.ifs[x].lpp : 32768, portNum(D, x)]; };
    act.sort((a, b) => { const x = rank(a), y = rank(b); return x[0] - y[0] || x[1] - y[1]; }).slice(lim).forEach(m => { M[PK(dn, m)] = 'H'; });
  }
  for (const [k, st] of Object.entries(c.po)) {
    const [dn, po] = k.split('|'), d = L.D[dn], poI = d.ifs[po];
    for (const m of st.mem0) { const x = M[PK(dn, m)]; st.mem[m] = x === 'x' ? (protoOf(d.ifs[m].cg.mode) === 'LACP' && !(poI && poI.standalone) ? 's' : 'I') : x; if (x === 'x') st.reason[m] = null; }
    const n = Object.values(st.mem).filter(x => x === 'P').length; st.min = !!(poI && poI.minl && n < poI.minl && n);
    if (st.min) for (const m of st.mem0) if (st.mem[m] === 'P') st.mem[m] = 'w';
    st.up = Object.values(st.mem).includes('P');
    for (const m of st.mem0) { const P = c.P[PK(dn, m)]; if (P) { P.po = po; P.lacp = st.mem[m]; } }
  }
}
const sysKey = d => String(d.lsp).padStart(5, '0') + macHex(d.mac);
function sameL2(a, b) { return a.mode === b.mode && a.acc === b.acc && a.voice === b.voice && a.native === b.native && JSON.stringify(a.allowed) === JSON.stringify(b.allowed) && a.sw === b.sw; }
function diffReason(a, b) {
  if (a.sw !== b.sw) return 'one is Layer 2 and the other is Layer 3';
  if (a.mode !== b.mode) return 'switchport mode is different';
  if (JSON.stringify(a.allowed) !== JSON.stringify(b.allowed)) return 'vlan mask is different';
  if (a.native !== b.native) return 'native vlan is different';
  return 'access vlan is different';
}
function logical(L, dn, ifn) { const P = L.c.P[PK(dn, ifn)]; return P && P.lacp === 'P' ? P.po : ifn; }
function peerLogical(L, dn, lp) {
  const d = L.D[dn], c = L.c;
  if (lp.startsWith('Po')) {
    const st = c.po[PK(dn, lp)]; if (!st || !st.up) return null;
    const m = Object.keys(st.mem).find(x => st.mem[x] === 'P'); const P = c.P[PK(dn, m)]; if (!P) return null;
    const pd = L.D[P.peer.d]; if (pd.kind !== 'sw') return P.peer;
    return { d: P.peer.d, p: logical(L, P.peer.d, P.peer.p) };
  }
  const P = c.P[PK(dn, lp)]; if (!P) return null; const pd = L.D[P.peer.d];
  return pd && pd.kind === 'sw' ? { d: P.peer.d, p: logical(L, P.peer.d, P.peer.p) } : P.peer;
}
function lpUp(L, dn, lp) {
  const c = L.c, d = L.D[dn];
  if (lp.startsWith('Po')) { const st = c.po[PK(dn, lp)]; return !!st && st.up && !(d.ifs[lp] && d.ifs[lp].shut); }
  const P = c.P[PK(dn, lp)]; if (!P || !P.up) return false; if (P.lacp && P.lacp !== 'I') return false; return true;
}
const cfgOf = (d, lp) => d.ifs[lp] || mkPort();

// ================================================================ DTP : mode opérationnel
// DTP transporte le nom de domaine VTP : deux domaines différents ne négocient pas.
const domMis = (a, b) => !!(a && b && a.kind === 'sw' && b.kind === 'sw' && a.vtp.domain && b.vtp.domain && a.vtp.domain !== b.vtp.domain);
function dtp(a, b, peerKind, mis) {
  if (!a.sw) return 'routed';
  if (a.mode === 'access') return 'access';
  if (a.mode === 'trunk') return 'trunk';
  if (peerKind !== 'sw' || !b || !b.sw || mis) return 'access';
  if (a.mode === 'desirable') return b.mode === 'desirable' || b.mode === 'auto' || (b.mode === 'trunk' && !b.nonego) ? 'trunk' : 'access';
  return b.mode === 'desirable' || (b.mode === 'trunk' && !b.nonego) ? 'trunk' : 'access';
}
const dtpSends = i => i.sw && i.mode !== 'access' && !i.nonego;
function computeOper(L, c) {
  c.O = {}; c.dom = [];
  for (const d of devs(L, 'sw')) {
    const lps = new Set();
    for (const ifn of Object.keys(d.ifs)) { if (ifn.startsWith('Vl')) continue; const P = c.P[PK(d.name, ifn)]; if (!P) continue; lps.add(logical(L, d.name, ifn)); }
    for (const lp of lps) {
      const up = lpUp(L, d.name, lp); if (!up) { c.O[PK(d.name, lp)] = { up: false }; continue; }
      const pr = peerLogical(L, d.name, lp); const pd = pr && L.D[pr.d];
      const a = cfgOf(d, lp), b = pd && pd.kind === 'sw' ? cfgOf(pd, pr.p) : null;
      const mis = domMis(d, pd); const mode = dtp(a, b, pd ? pd.kind : 'host', mis);
      if (mis && b && dtpSends(a) && dtpSends(b)) c.dom.push([d.name, lp]);
      c.O[PK(d.name, lp)] = { up: true, mode, peer: pr, pk: pd ? pd.kind : null };
    }
  }
}

// ================================================================ VTP : la base VLAN qui voyage
function computeVtp(L, c) {
  const sws = devs(L, 'sw'); const adj = {};
  for (const d of sws) adj[d.name] = [];
  for (const [k, o] of Object.entries(c.O)) {
    if (!o.up || o.mode !== 'trunk' || !o.peer || o.pk !== 'sw') continue; const [dn] = k.split('|');
    const po = c.O[PK(o.peer.d, o.peer.p)]; if (!po || po.mode !== 'trunk') continue;
    adj[dn].push(o.peer.d);
  }
  const relay = d => d.vtp.mode !== 'off';
  const seen = new Set();
  for (const d of sws) {
    if (seen.has(d.name) || !relay(d)) continue;
    const comp = []; const st = [d.name]; seen.add(d.name);
    while (st.length) { const x = st.pop(); comp.push(x); for (const y of adj[x]) if (!seen.has(y) && relay(L.D[y])) { seen.add(y); st.push(y); } }
    const byDom = {};
    for (const n of comp) { const x = L.D[n]; if ((x.vtp.mode === 'server' || x.vtp.mode === 'client') && x.vtp.domain) (byDom[x.vtp.domain] ||= []).push(x); }
    for (const grp of Object.values(byDom)) {
      if (grp.length < 2) continue;
      const best = grp.slice().sort((a, b) => b.vtp.rev - a.vtp.rev)[0];
      for (const x of grp) {
        if (x === best || (x.vtp.rev === best.vtp.rev && JSON.stringify(x.vlans) === JSON.stringify(best.vlans))) continue;
        if (x.vtp.rev > best.vtp.rev) continue;
        x.vlans = JSON.parse(JSON.stringify(best.vlans)); x.vtp.rev = best.vtp.rev; x.vtp.by = best.name;
      }
    }
  }
}
const vlanOk = (d, v) => !!d.vlans[v] && !d.vlans[v].unsup && !d.vlans[v].suspended;

// ================================================================ VLAN transportés par port
// vl : VLAN actifs transportés ; untag : VLAN des trames sans étiquette ; inc : incohérences par VLAN
function computeCarry(L, c) {
  c.V = {};
  for (const [k, o] of Object.entries(c.O)) {
    const [dn, lp] = k.split('|'); const d = L.D[dn]; const i = cfgOf(d, lp);
    const x = { vl: [], untag: null, inc: {}, mode: o.mode, up: o.up };
    if (o.up && o.mode === 'access') { if (vlanOk(d, i.acc)) { x.vl = [i.acc]; x.untag = i.acc; } if (typeof i.voice === 'number' && i.voice !== i.acc && vlanOk(d, i.voice)) { x.vl.push(i.voice); x.voice = i.voice; } }
    else if (o.up && o.mode === 'trunk') { const al = i.allowed || ALLV; x.vl = al.filter(v => vlanOk(d, v)); x.untag = x.vl.includes(i.native) && !d.tagNat ? i.native : null; x.native = i.native; }
    c.V[k] = x;
  }
  // incohérences sur les liens entre commutateurs
  c.native = [];
  for (const [k, o] of Object.entries(c.O)) {
    if (!o.up || o.pk !== 'sw' || !o.peer) continue; const [dn, lp] = k.split('|');
    const pk = PK(o.peer.d, o.peer.p); const me = c.V[k], him = c.V[pk]; if (!him) continue;
    const a = cfgOf(L.D[dn], lp), b = cfgOf(L.D[o.peer.d], o.peer.p);
    // seules les BPDU PVST+ portent le numéro de VLAN (TLV PVID) : entre deux ponts MST, le décalage passe inaperçu de STP
    const mst2 = L.D[dn].stp.mode === 'mst' && L.D[o.peer.d].stp.mode === 'mst';
    if (o.mode === 'trunk' && c.O[pk].mode === 'trunk' && a.native !== b.native) {
      if (mst2) { me.leak = [a.native, b.native]; } else { me.inc[a.native] = 'PVID'; me.inc[b.native] = 'PVID'; }
      if (dn < o.peer.d) c.native.push({ a: { d: dn, p: lp, n: a.native }, b: { d: o.peer.d, p: o.peer.p, n: b.native }, mst: mst2 });
    }
    if (!mst2 && o.mode === 'access' && c.O[pk].mode === 'trunk') me.inc[a.acc] = 'TYPE';
  }
}
// le lien entre deux ports logiques transporte-t-il le VLAN v (dans les deux sens) ?
function carries(L, dn, lp, v) {
  const c = L.c, o = c.O[PK(dn, lp)], x = c.V[PK(dn, lp)]; if (!o || !o.up || !x || !x.vl.includes(v) || x.inc[v] || (x.leak && x.leak.includes(v))) return false;
  const pr = o.peer; if (!pr) return false; const pd = L.D[pr.d];
  if (pd.kind === 'sw') { const y = c.V[PK(pr.d, pr.p)], po = c.O[PK(pr.d, pr.p)]; if (!y || !po || !po.up || y.inc[v]) return false; if (po.mode === 'routed') return x.untag === v; if (o.mode !== po.mode) return false; if (o.mode === 'trunk' && v === x.native && L.D[dn].tagNat !== pd.tagNat) return false; return y.vl.includes(v); }
  if (pd.kind === 'phone' && x.voice === v) return phoneVlan(L, pr.d) === v;
  return x.untag === v; // poste, objet, commutateur non administrable : trames sans étiquette
}

// le téléphone apprend son VLAN voix par CDP ou LLDP-MED ; sans annonce, il reste dans le VLAN des données
function phoneVlan(L, h) {
  const lk = linkOf(L, h, 'sw'); if (!lk) return null; const d = L.D[lk.peer.d]; if (d.kind !== 'sw') return null; const i = d.ifs[lk.peer.p], x = L.c.V[PK(d.name, lk.peer.p)]; if (!x || !x.up || x.mode !== 'access') return null;
  const told = (d.cdp && i.cdp) || (d.lldp && i.lldpT); return told && typeof i.voice === 'number' ? (x.vl.includes(i.voice) ? i.voice : null) : x.untag;
}

// ================================================================ spanning tree : paramètres de port
const physOf = (L, dn, lp) => { if (!lp.startsWith('Po')) return [lp]; const st = L.c.po[PK(dn, lp)]; return st ? Object.keys(st.mem).filter(m => st.mem[m] === 'P') : []; };
function bwOf(L, dn, lp) { return physOf(L, dn, lp).reduce((a, m) => a + speedOf(L, dn, m), 0) || (lp.startsWith('Po') ? 1000 : speedOf(L, dn, lp)); }
function defCost(bw, long) {
  if (long) return Math.round(2e7 / bw);
  return bw >= 20000 ? 1 : bw >= 4000 ? 2 : bw >= 2000 ? 3 : bw >= 1000 ? 4 : bw >= 100 ? 19 : 100;
}
function portCost(L, d, lp, key) {
  const i = cfgOf(d, lp), mst = key[0] === 'm';
  if (mst && d.stp.mode === 'mst') { if (i.stp.cost[key] != null) return i.stp.cost[key]; return defCost(bwOf(L, d.name, lp), true); }
  const k = 'v' + key.slice(1);
  if (!mst && i.stp.cost[k] != null) return i.stp.cost[k];
  if (i.stp.cost.all != null) return i.stp.cost.all;
  return defCost(bwOf(L, d.name, lp), d.stp.mode === 'mst' || d.stp.pcm === 'long');
}
function portNum(d, lp) { if (lp.startsWith('Po')) return 2048 + (+lp.slice(2)); const k = HW[d.name].ports.indexOf(lp); return k + 1; }
function portPrio(d, lp, key) { const i = cfgOf(d, lp); const k = key[0] === 'm' ? key : 'v' + key.slice(1); return i.stp.prio[k] != null ? i.stp.prio[k] : i.stp.prio.all != null ? i.stp.prio.all : 128; }
const pidKey = (prio, num) => String(prio).padStart(3, '0') + '.' + String(num).padStart(5, '0');
const bidKey = (prio, mac) => String(prio).padStart(5, '0') + macHex(mac);
const bidPrio = b => +b.slice(0, 5), bidMac = b => macDot(b.slice(5));
const pvstPrio = (d, v) => (d.stp.prio[v] != null ? d.stp.prio[v] : 32768);
const mstPrio = (d, i) => (d.stp.mst.prio[i] != null ? d.stp.mst.prio[i] : 32768);
function mstInst(d, v) { for (const [i, l] of Object.entries(d.stp.mst.map)) if (l.includes(v)) return +i; return 0; }
const regionKey = d => d.stp.mode === 'mst' ? d.stp.mst.name + '|' + d.stp.mst.rev + '|' + JSON.stringify(Object.entries(d.stp.mst.map).filter(([i, l]) => +i && l.length).map(([i, l]) => [+i, l]).sort((a, b) => a[0] - b[0])) : null;
function pfOper(d, lp, mode) {
  const i = cfgOf(d, lp);
  if (i.stp.pf === 'disable') return false;
  if (i.stp.pf === 'trunk') return mode === 'trunk' || mode === 'access';
  if (i.stp.pf === 'edge') return mode === 'access';
  if (i.voice != null && mode === 'access') return true; // PortFast s'active avec le VLAN voix
  return !!d.stp.pfDef && mode === 'access';
}
const lgOper = (d, lp, mode) => { const i = cfgOf(d, lp); return i.stp.guard === 'loop' || (!!d.stp.lgDef && !i.stp.guard && i.stp.link !== 'shared' && !pfOper(d, lp, mode)); };
// une BPDU ne part que par un membre de l'agrégat
const bpduPort = (L, dn, lp) => physOf(L, dn, lp).sort(ifSort)[0] || lp;
function bgOper(d, lp, mode) { const i = cfgOf(d, lp); if (i.stp.bg === 'enable') return true; if (i.stp.bg === 'disable') return false; return !!d.stp.bgDef && pfOper(d, lp, mode); }

// ================================================================ spanning tree : calcul d'un arbre
// Vecteur de priorité : [racine, coût externe, racine régionale, coût interne, pont émetteur, port émetteur, port local].
// Pour un arbre ordinaire (PVST+, instance MST), seule la racine et un coût servent ; pour le CIST, le coût externe
// n'augmente qu'en franchissant une frontière de région, le coût interne qu'à l'intérieur.
const cmpV = (a, b) => { for (let k = 0; k < a.length; k++) { if (a[k] < b[k]) return -1; if (a[k] > b[k]) return 1; } return 0; };
function runSTP(T) {
  const { br, P, segs, cist } = T;
  const heard = P.map((p, pi) => { if (p.filt || p.deaf || p.inc) return []; return segs[p.seg].ports.filter(qi => qi !== pi && !P[qi].filt && !P[qi].inc && !P[qi].txl); });
  const same = (a, b) => !cist || (br[a].reg != null && br[a].reg === br[b].reg);
  const V = {}; for (const b in br) V[b] = { root: br[b].bid, ext: 0, rr: br[b].bid, int: 0, rp: -1 };
  const mine = {}; P.forEach((p, pi) => { (mine[p.dev] ||= []).push(pi); });
  for (let it = 0; it < 60; it++) {
    let ch = false;
    for (const b in br) {
      let best = [br[b].bid, 0, br[b].bid, 0, br[b].bid, '', ''], rp = -1;
      for (const pi of mine[b] || []) {
        const p = P[pi];
        for (const qi of heard[pi]) {
          const q = P[qi]; if (q.dev === b) continue; const w = V[q.dev];
          const cand = !cist ? [w.root, 0, '', w.int + p.cost, br[q.dev].bid, q.pid, p.pid] : same(b, q.dev) ? [w.root, w.ext, w.rr, w.int + p.cost, br[q.dev].bid, q.pid, p.pid] : [w.root, w.ext + p.cost, br[b].bid, 0, br[q.dev].bid, q.pid, p.pid];
          if (cmpV(cand, cist ? best : [best[0], 0, '', best[3], best[4], best[5], best[6]]) < 0) { best = cand; rp = pi; }
        }
      }
      const o = V[b]; if (best[0] !== o.root || best[1] !== o.ext || best[3] !== o.int || (cist && best[2] !== o.rr) || rp !== o.rp) { V[b] = { root: best[0], ext: best[1], rr: best[2] || br[b].bid, int: best[3], rp }; ch = true; }
    }
    if (!ch) break;
  }
  const vec = (b, pid, s) => { const v = V[b]; return s ? [v.root, v.ext, cist ? v.rr : '', v.int, br[b].bid, pid] : [v.root, v.ext, br[b].bid, pid]; };
  const roles = P.map((p, pi) => {
    const b = p.dev; if (V[b].rp === pi) return 'Root';
    let beat = false, back = false;
    for (const qi of heard[pi]) { const q = P[qi], s = same(b, q.dev); if (cmpV(vec(q.dev, q.pid, s), vec(b, p.pid, s)) < 0) { beat = true; if (q.dev === b) back = true; } }
    return beat ? (back ? 'Back' : 'Altn') : 'Desg';
  });
  const sup = P.map((p, pi) => heard[pi].some(qi => { const q = P[qi]; if (q.dev === p.dev) return false; const s = same(p.dev, q.dev); return cmpV(vec(q.dev, q.pid, s), vec(p.dev, p.pid, s)) < 0; }));
  return { V, roles, heard, sup };
}
// construit puis résout un arbre ; root guard : le port qui entend mieux que lui devient sourd (root-inconsistent)
function solveTree(L, c, key, members, portsOf, bidOf, cist) {
  const br = {}, P = [], segIdx = {}, segs = [];
  for (const dn of members) br[dn] = { bid: bidOf(L.D[dn]), reg: cist ? regionKey(L.D[dn]) : null };
  const seg = k => { if (segIdx[k] == null) { segIdx[k] = segs.length; segs.push({ ports: [] }); } return segIdx[k]; };
  for (const dn of members) {
    const d = L.D[dn];
    for (const { lp, inc } of portsOf(d)) {
      const o = c.O[PK(dn, lp)], pr = o.peer, pd = pr && L.D[pr.d]; let sk;
      if (pd && pd.kind === 'sw' && br[pr.d]) sk = [PK(dn, lp), PK(pr.d, pr.p)].sort().join('~');
      else if (pd && pd.kind === 'dumb') sk = 'dumb:' + pr.d;
      else sk = 'solo:' + PK(dn, lp);
      const i = cfgOf(d, lp), pf = pfOper(d, lp, o.mode);
      P.push({ id: PK(dn, lp), dev: dn, lp, cost: portCost(L, d, lp, key), pid: pidKey(portPrio(d, lp, key), portNum(d, lp)), seg: seg(sk), filt: i.stp.bf === 'enable', rg: i.stp.guard === 'root', pf, bg: bgOper(d, lp, o.mode), inc: inc || null, deaf: false, txl: lost(L, dn, bpduPort(L, dn, lp)), lg: lgOper(d, lp, o.mode), sw: !!(pd && pd.kind === 'sw') });
    }
  }
  P.forEach((p, k) => { segs[p.seg].ports.push(k); });
  const T = { br, P, segs, cist: !!cist }; let R;
  for (let it = 0; it < 6; it++) {
    R = runSTP(T); let more = false;
    P.forEach((p, pi) => { if (p.rg && !p.deaf && R.sup[pi]) { p.deaf = true; p.rgInc = true; more = true; } });
    P.forEach((p, pi) => { if (p.lg && !p.inc && !R.heard[pi].length && L.st.nd[p.id + '|' + key]) { p.inc = 'LOOP'; more = true; } });
    if (!more) break;
  }
  const out = {};
  for (const dn of members) { const v = R.V[dn]; out[dn] = { key, bid: br[dn].bid, root: v.root, cost: cist ? v.ext : v.int, int: v.int, rr: v.rr, rp: v.rp >= 0 ? P[v.rp].lp : null, ports: {} }; }
  P.forEach((p, pi) => {
    const inc = p.rgInc ? 'ROOT' : p.inc, heard = R.heard[pi].length || (p.rgInc ? 1 : 0);
    const wire = segs[p.seg].ports.filter(qi => qi !== pi && !P[qi].filt && !P[qi].txl).length;
    // dispute (802.1D-2004) : un port désigné entend un port désigné moins bon que lui, déjà ouvert : son voisin ne l'entend pas, il se bloque
    const rap = n => L.D[n].stp.mode !== 'pvst';
    const disp = !inc && R.roles[pi] === 'Desg' && rap(p.dev) && R.heard[pi].some(qi => P[qi].dev !== p.dev && R.roles[qi] === 'Desg' && !P[qi].rgInc && rap(P[qi].dev));
    const by = R.heard[pi].map(qi => P[qi]).filter(q => q.dev !== p.dev)[0];
    out[p.dev].ports[p.lp] = { role: inc ? 'Desg' : R.roles[pi], inc, cost: p.cost, pid: p.pid, disp, lgOn: p.lg, edge: p.pf && !wire, heard: p.filt ? 0 : Math.max(heard, wire), bg: p.bg, filt: p.filt, from: by ? { bid: br[by.dev].bid, pid: by.pid, cost: cist ? R.V[by.dev].ext : R.V[by.dev].int } : null };
  });
  return out;
}
// mémorise l'instant où un port passe dans un rôle « transmetteur » (temporisations de 802.1D)
function track(L, dn, key, lp, x) {
  const k = dn + '|' + lp + '|' + key, f = !x.inc && !x.disp && (x.role === 'Desg' || x.role === 'Root');
  if (f && L.st.rl[k] !== 1) L.st.since[k] = L.init ? -1e6 : L.t;
  L.st.rl[k] = f ? 1 : 0;
  // mémoire de loop guard : ce port vivait-il des BPDU de son voisin ?
  if (x.inc !== 'LOOP') { if (x.heard > 0 && ['Root', 'Altn', 'Back'].includes(x.role)) L.st.nd[k0(dn, lp, key)] = 1; else delete L.st.nd[k0(dn, lp, key)]; }
}
const k0 = (dn, lp, key) => dn + '|' + lp + '|' + key;
// minuteurs : tout l'arbre suit ceux de la racine
const TM0 = { h: 2, f: 15, m: 20 };
const ownTm = (d, key) => Object.assign({}, TM0, key[0] === 'm' ? d.stp.mtm : d.stp.tm[key.slice(1)]);
function rootTm(L, dn, key) { const t = L.c.stp[dn][key], m = t && bidMac(t.root); const r = Object.values(L.D).find(x => x.mac === m); return r ? ownTm(r, key) : TM0; }
function stateOf(L, dn, key, lp, x) {
  const d = L.D[dn];
  if (x.inc) return 'BKN';
  if (x.disp) return 'BLK';
  if (x.role === 'Altn' || x.role === 'Back') return 'BLK';
  if (d.stp.mode === 'pvst' && !x.edge) {
    const k = dn + '|' + lp + '|' + key, since = L.st.since[k];
    const dt = L.t - (since == null ? -1e6 : since);
    const fd = x.fd || 15; if (dt < fd) return 'LIS'; if (dt < 2 * fd) return 'LRN';
  }
  return 'FWD';
}
function computeStp(L, c) {
  c.stp = {}; c.bnd = {}; c.sim = {};
  const sws = devs(L, 'sw'); sws.forEach(d => { c.stp[d.name] = {}; });
  const isM = d => d.stp.mode === 'mst';
  const lpsOf = d => Object.keys(c.O).filter(k => k.startsWith(d.name + '|') && c.O[k].up && ['access', 'trunk'].includes(c.O[k].mode)).map(k => k.split('|')[1]);
  const allV = new Set(); sws.forEach(d => Object.keys(d.vlans).forEach(v => { if (vlanOk(d, +v)) allV.add(+v); }));
  const store = (res, key, keep) => { for (const [dn, t] of Object.entries(res)) { if (!keep(L.D[dn]) || (key[0] === 'v' && !Object.keys(t.ports).length)) continue; const rd = Object.values(L.D).find(z => z.mac === bidMac(t.root)), fd = rd ? ownTm(rd, key).f : 15;
    for (const [lp, x] of Object.entries(t.ports)) { x.fd = fd; track(L, dn, key, lp, x); x.sts = stateOf(L, dn, key, lp, x); } c.stp[dn][key] = t; } };
  for (const d of sws) if (isM(d)) for (const lp of lpsOf(d)) {
    const o = c.O[PK(d.name, lp)], pd = o.peer && L.D[o.peer.d];
    if (pd && pd.kind === 'sw' && (!isM(pd) || regionKey(pd) !== regionKey(d))) c.bnd[PK(d.name, lp)] = isM(pd) ? 'RSTP' : 'PVST';
  }
  // un arbre par VLAN (PVST+ et Rapid PVST+) ; un pont MST y annonce son identifiant du CIST
  if (sws.some(d => !isM(d))) for (const v of [...allV].sort((a, b) => a - b)) {
    const mem = sws.filter(d => vlanOk(d, v) && (isM(d) || !d.stp.off.includes(v))).map(d => d.name); if (!mem.length) continue;
    store(solveTree(L, c, 'v' + v, mem,
      d => lpsOf(d).filter(lp => c.V[PK(d.name, lp)].vl.includes(v)).map(lp => ({ lp, inc: c.V[PK(d.name, lp)].inc[v] || null })),
      d => isM(d) ? bidKey(mstPrio(d, 0), d.mac) : bidKey(pvstPrio(d, v) + v, d.mac), sws.some(isM)), 'v' + v, d => !isM(d));
  }
  if (!sws.some(isM)) return;
  const typeInc = (d, lp) => c.O[PK(d.name, lp)].mode === 'access' && c.V[PK(d.name, lp)].inc[cfgOf(d, lp).acc] === 'TYPE' ? 'TYPE' : null;
  const cist = () => solveTree(L, c, 'm0', sws.map(d => d.name), d => lpsOf(d).map(lp => ({ lp, inc: c.sim[PK(d.name, lp)] ? 'PVST' : typeInc(d, lp) })), d => isM(d) ? bidKey(mstPrio(d, 0), d.mac) : bidKey(pvstPrio(d, 1) + 1, d.mac), true);
  let res = cist();
  // simulation PVST : à la frontière, les BPDU des VLAN 2 à 4094 doivent confirmer ce que dit celle du VLAN 1
  let hit = false;
  for (const [k, b] of Object.entries(c.bnd)) {
    if (b !== 'PVST') continue; const [dn, lp] = k.split('|'), d = L.D[dn], pr = c.O[k].peer, x = res[dn].ports[lp]; if (!x || x.filt || x.inc) continue;
    if (!d.stp.sim) { c.sim[k] = { why: 'off' }; hit = true; continue; }
    const cr = res[dn].root, desg = x.role === 'Desg';
    for (const [tk, t] of Object.entries(c.stp[pr.d])) {
      const v = +tk.slice(1); if (tk[0] !== 'v' || v === 1 || !t.ports[pr.p] || t.ports[pr.p].inc || t.ports[pr.p].filt || !c.V[k].vl.includes(v)) continue;
      if (desg ? t.root < cr : t.root > cr) { c.sim[k] = { v, why: desg ? 'superior' : 'inferior', role: desg ? 'designated' : 'root', root: bidPrio(t.root) + ':' + bidMac(t.root) }; hit = true; break; }
    }
  }
  if (hit) res = cist();
  store(res, 'm0', isM);
  const regions = {}; for (const d of sws) if (isM(d)) (regions[regionKey(d)] ||= []).push(d.name);
  for (const rm of Object.values(regions)) {
    const insts = Object.entries(L.D[rm[0]].stp.mst.map).filter(([i, l]) => +i && l.length).map(([i]) => +i);
    for (const inst of insts) {
      const r = solveTree(L, c, 'm' + inst, rm, d => lpsOf(d).filter(lp => !c.bnd[PK(d.name, lp)]).map(lp => ({ lp, inc: typeInc(d, lp) })), d => bidKey(mstPrio(d, inst) + inst, d.mac));
      // les ports de frontière suivent le CIST ; celui qui mène à la racine du CIST devient Master
      for (const dn of rm) for (const lp of lpsOf(L.D[dn])) { if (!c.bnd[PK(dn, lp)]) continue; const x = c.stp[dn].m0.ports[lp]; if (x) r[dn].ports[lp] = Object.assign({}, x, { role: x.role === 'Root' ? 'Mstr' : x.role, cost: portCost(L, L.D[dn], lp, 'm' + inst), pid: pidKey(portPrio(L.D[dn], lp, 'm' + inst), portNum(L.D[dn], lp)) }); }
      store(r, 'm' + inst, () => true);
    }
  }
}
// sauts restants dans la région (20 à la racine, un de moins par commutateur traversé)
function remHops(L, dn, key) {
  const max = L.D[dn].stp.hops; let n = 0, x = dn;
  while (n < max) { const t = (L.c.stp[x] || {})[key]; if (!t || !t.rp || L.c.bnd[PK(x, t.rp)]) break; const p = L.c.O[PK(x, t.rp)].peer; if (!p) break; x = p.d; n++; }
  return L.D[x].stp.hops - n;
}
// état STP d'un port logique pour un VLAN donné
function vstate(L, dn, lp, v) {
  const d = L.D[dn], s = L.c.stp[dn] || {};
  if (d.stp.mode === 'mst') { const inst = mstInst(d, v); const t = s['m' + inst] || s.m0; return t ? t.ports[lp] || null : null; }
  if (d.stp.off.includes(v)) return { role: 'Desg', sts: 'FWD', nostp: true };
  const t = s['v' + v]; return t ? t.ports[lp] || null : null;
}
function vfwd(L, dn, lp, v) {
  const x = L.c.V[PK(dn, lp)]; if (!x || !x.up || !x.vl.includes(v) || x.inc[v]) return false;
  const s = vstate(L, dn, lp, v); return !!s && s.sts === 'FWD';
}

// ================================================================ ports mis en err-disable
const ERRC = ['arp-inspection', 'bpduguard', 'channel-misconfig', 'dhcp-rate-limit', 'dtp-flap', 'link-flap', 'loopback', 'pagp-flap', 'psecure-violation', 'security-violation', 'storm-control', 'udld'];
function errdis(L, dn, ifn, cause, pre, on) {
  const d = L.D[dn], i = d.ifs[ifn]; if (!i || i.err) return;
  i.err = cause; i.errAt = L.t;
  for (const m of pre || []) emit(L, dn, m);
  emit(L, dn, `%PM-4-ERR_DISABLE: ${cause}${on ? ' (STP)' : ''} error detected on ${on || ifn}, putting ${ifn} in err-disable state`);
}
// garde EtherChannel : un côté « on » face à un voisin qui ne s'agrège pas ; renvoie vrai si un port vient de tomber
function errPassPhys(L, c) {
  let hit = false;
  for (const d of devs(L, 'sw')) for (const [ifn, i] of Object.entries(d.ifs)) {
    if (!d.ecg || !i.cg || i.cg.mode !== 'on' || i.err) continue; const P = c.P[PK(d.name, ifn)]; if (!P || !P.up) continue;
    const pd = L.D[P.peer.d]; if (!pd || pd.kind !== 'sw') continue; const pi = pd.ifs[P.peer.p];
    const mem = Object.keys(d.ifs).filter(x => d.ifs[x].cg && d.ifs[x].cg.id === i.cg.id && c.P[PK(d.name, x)] && c.P[PK(d.name, x)].up);
    if (mem.length > 1 && (!pi.cg || pi.cg.mode !== 'on')) { const po = 'Po' + i.cg.id; mem.forEach((m, k) => errdis(L, d.name, m, 'channel-misconfig', k ? [] : [`%SPANTREE-2-CHNL_MISCFG: Detected loop due to etherchannel misconfiguration of ${longIf(po)}`], po)); hit = true; }
  }
  if (hit) return true;
  // UDLD : chaque bout vérifie que son voisin le cite ; il travaille lien par lien, donc aussi sur chaque membre d'un agrégat
  c.udld = {};
  for (const l of L.links) {
    const A = L.D[l.a.d], B = L.D[l.b.d]; if (A.kind !== 'sw' || B.kind !== 'sw' || !adminUp(L, l.a.d, l.a.p) || !adminUp(L, l.b.d, l.b.p)) continue;
    const ma = udldMode(A, l.a.p), mb = udldMode(B, l.b.p), bad = lost(L, l.a.d, l.a.p) || lost(L, l.b.d, l.b.p), kill = [];
    for (const [me, mm, other] of [[l.a, ma, mb], [l.b, mb, ma]]) {
      if (!mm) continue; const st = !other ? 'Unknown' : bad ? 'Undetermined' : 'Bidirectional'; c.udld[PK(me.d, me.p)] = { mode: mm, st, nb: !!other && !bad };
      if (other && bad && mm === 'aggressive') kill.push(me);
    }
    for (const me of kill) { errdis(L, me.d, me.p, 'udld', [`%UDLD-4-UDLD_PORT_DISABLED: UDLD disabled interface ${me.p}, aggressive mode failure detected`]); hit = true; }
  }
  return hit;
}
const udldMode = (d, ifn) => { const i = d.ifs[ifn]; if (!i || i.udld === 'disable') return null; if (i.udld) return i.udld; return isFiber(d, ifn) && d.udld ? (d.udld === 'aggressive' ? 'aggressive' : 'normal') : null; };
// BPDU guard : un port qui entend une BPDU passe en err-disable (tous les ports fautifs en même temps)
function bpduGuardPass(L, c) {
  const hits = new Map();
  for (const [dn, trees] of Object.entries(c.stp)) for (const t of Object.values(trees)) for (const [lp, x] of Object.entries(t.ports)) if (x.bg && x.heard > 0) hits.set(PK(dn, lp), [dn, lp]);
  if (!hits.size) return false;
  for (const [dn, lp] of hits.values()) for (const ph of physOf(L, dn, lp).length ? physOf(L, dn, lp) : [lp])
    errdis(L, dn, ph, 'bpduguard', [`%SPANTREE-2-BLOCK_BPDUGUARD: Received BPDU on port ${longIf(ph)} with BPDU Guard enabled. Disabling port.`]);
  return true;
}

// ================================================================ boucles et tempêtes
function computeLoops(L, c) {
  c.storm = {}; c.cyc = {};
  const sws = devs(L, 'sw'); const allV = new Set(); sws.forEach(d => Object.keys(d.vlans).forEach(v => { if (vlanOk(d, +v)) allV.add(+v); }));
  for (const v of allV) {
    const nodes = new Set(), edges = [];
    for (const d of sws) {
      if (!vlanOk(d, v)) continue; nodes.add('S:' + d.name);
      for (const [k, o] of Object.entries(c.O)) {
        if (!k.startsWith(d.name + '|') || !o.up || !o.peer) continue; const lp = k.split('|')[1];
        if (!vfwd(L, d.name, lp, v)) continue; const pd = L.D[o.peer.d];
        if (pd.kind === 'sw') { if (d.name < o.peer.d || (d.name === o.peer.d && lp < o.peer.p)) { if (vfwd(L, o.peer.d, o.peer.p, v) && carries(L, d.name, lp, v)) edges.push({ a: 'S:' + d.name, b: 'S:' + o.peer.d, ports: [[d.name, lp], [o.peer.d, o.peer.p]] }); } }
        else if (pd.kind === 'dumb') { nodes.add('D:' + o.peer.d); edges.push({ a: 'S:' + d.name, b: 'D:' + o.peer.d, ports: [[d.name, lp]] }); }
      }
    }
    const comp = (skip) => { const par = {}; const f = x => par[x] === undefined || par[x] === x ? (par[x] = x) : (par[x] = f(par[x])); edges.forEach((e, k) => { if (k !== skip) par[f(e.a)] = f(e.b); }); return f; };
    const cyc = [];
    edges.forEach((e, k) => { const f = comp(k); if (f(e.a) === f(e.b)) cyc.push(e); });
    if (cyc.length) { c.storm[v] = { ports: cyc.flatMap(e => e.ports), limited: false }; }
  }
}

// ================================================================ adresses IPv4 et IPv6
const P6C = new Map();
function p6(s) {
  s = String(s || '').toLowerCase(); if (P6C.has(s)) return P6C.get(s);
  const f = () => {
    if (!/^[0-9a-f:]+$/.test(s) || !s.includes(':') || /:::/.test(s) || s.split('::').length > 2) return null;
    const cut = x => x ? x.split(':') : []; const [a, b] = s.includes('::') ? s.split('::').map(cut) : [cut(s), null];
    const g = b ? [...a, ...Array(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b] : a; if (g.length !== 8 || g.some(x => !/^[0-9a-f]{1,4}$/.test(x))) return null;
    return g.reduce((n, x) => (n << 16n) + BigInt('0x' + x), 0n);
  };
  const r = f(); if (P6C.size > 500) P6C.clear(); P6C.set(s, r); return r;
}
function f6(n) {
  const g = []; for (let k = 7; k >= 0; k--) g.push(Number(n >> BigInt(k * 16) & 0xffffn).toString(16).toUpperCase());
  let best = [0, 0]; for (let i = 0; i < 8; i++) { let j = i; while (j < 8 && g[j] === '0') j++; if (j - i > best[1]) best = [i, j - i]; }
  return best[1] < 2 ? g.join(':') : g.slice(0, best[0]).join(':') + '::' + g.slice(best[0] + best[1]).join(':');
}
const AD = s => { const a = ip2n(s); if (a != null) return { f: 4, n: BigInt(a) }; const b = p6(s); return b != null ? { f: 6, n: b } : null; };
const adTxt = a => a.f === 4 ? n2ip(Number(a.n)) : f6(a.n);
const BITS = { 4: 32, 6: 128 };
const inNet = (a, x) => a.f === x.f && (a.n >> BigInt(BITS[a.f] - x.l)) === (x.n >> BigInt(BITS[x.f] - x.l));
const ifAddrs = i => [...(i.ip != null ? [{ f: 4, n: BigInt(i.ip), l: lenOf(i.mask) }] : []), ...(i.ip6 || []).map(x => ({ f: 6, n: p6(x.t), l: x.l }))];
const rtP2 = r => ({ f: 6, n: p6(r.net), l: r.l, nh: { f: 6, n: p6(r.nh) } });
const rtP = r => ({ f: 4, n: BigInt(r.net), l: lenOf(r.mask), nh: { f: 4, n: BigInt(r.nh) } });

// ================================================================ couche 3 : SVI, ports routés, segments
// Un nœud est H:poste, V:commutateur:VlanN ou R:commutateur:port (routé). Un segment est un VLAN (nombre) ou un lien routé (« r~… »).
const pad4 = v => String(v).padStart(4, '0');
function computeSvi(L, c) {
  for (const d of devs(L, 'sw')) for (const [ifn, i] of Object.entries(d.ifs)) {
    if (!ifn.startsWith('Vl')) continue; const v = +ifn.slice(2);
    c.svi[PK(d.name, ifn)] = !i.shut && vlanOk(d, v) && Object.keys(c.O).some(k => k.startsWith(d.name + '|') && vfwd(L, d.name, k.split('|')[1], v));
  }
}
function segOf(L, dn, lp) { // segment d'un port routé
  const o = L.c.O[PK(dn, lp)]; if (!o || !o.up || o.mode !== 'routed' || !o.peer) return null; const pd = L.D[o.peer.d]; if (pd.kind !== 'sw') return null;
  const y = L.c.O[PK(o.peer.d, o.peer.p)]; if (y && y.mode === 'routed') return 'r~' + [PK(dn, lp), PK(o.peer.d, o.peer.p)].sort().join('~');
  const u = (L.c.V[PK(o.peer.d, o.peer.p)] || {}).untag; return u != null ? u : null;
}
function vgraph(L, v) {
  const c = L.c; if (c.G[v]) return c.G[v];
  const adj = {}; const add = (a, b, pa, pb) => { (adj[a] ||= []).push({ to: b, out: pa, in: pb }); (adj[b] ||= []).push({ to: a, out: pb, in: pa }); };
  if (typeof v === 'string') { const [, x, y] = v.split('~'); add('R:' + x.replace('|', ':'), 'R:' + y.replace('|', ':'), x.split('|')[1], y.split('|')[1]); return c.G[v] = adj; }
  for (const d of devs(L, 'sw')) {
    if (!vlanOk(d, v)) continue;
    for (const [k, o] of Object.entries(c.O)) {
      if (!k.startsWith(d.name + '|') || !o.up || !o.peer) continue; const lp = k.split('|')[1];
      if (!vfwd(L, d.name, lp, v)) continue; const pd = L.D[o.peer.d], po = c.O[PK(o.peer.d, o.peer.p)];
      if (pd.kind === 'sw' && po && po.mode === 'routed') { if (carries(L, d.name, lp, v)) add('S:' + d.name, 'R:' + o.peer.d + ':' + o.peer.p, lp, o.peer.p); }
      else if (pd.kind === 'sw') { if ((d.name < o.peer.d || (d.name === o.peer.d && lp < o.peer.p)) && vfwd(L, o.peer.d, o.peer.p, v) && carries(L, d.name, lp, v)) add('S:' + d.name, 'S:' + o.peer.d, lp, o.peer.p); }
      else if (pd.kind === 'dumb') add('S:' + d.name, 'D:' + o.peer.d, lp, null);
      else if (pd.kind === 'phone') { if (c.V[PK(d.name, lp)].untag === v) add('S:' + d.name, 'D:' + o.peer.d, lp, null); if (phoneVlan(L, o.peer.d) === v) add('S:' + d.name, 'H:' + o.peer.d, lp, null); }
      else if (carries(L, d.name, lp, v)) add('S:' + d.name, 'H:' + o.peer.d, lp, null);
    }
    if (c.svi[PK(d.name, 'Vl' + v)]) add('S:' + d.name, 'V:' + d.name + ':Vl' + v, null, null);
  }
  for (const l of L.links) for (const [x, y] of [[l.a, l.b], [l.b, l.a]]) if (/dumb|phone/.test(L.D[x.d].kind) && L.D[y.d].kind === 'host' && adj['D:' + x.d]) add('D:' + x.d, 'H:' + y.d, null, null);
  return c.G[v] = adj;
}
// chemin le plus court entre deux nœuds d'un segment : [{ node, in, out }]
function path(L, v, A, B) {
  const adj = vgraph(L, v); if (A === B) return [{ node: A, in: null, out: null }]; if (!adj[A] || !adj[B]) return null;
  const prev = { [A]: null }, q = [A];
  while (q.length) { const x = q.shift(); if (x === B) break; if (x !== A && !/^[SD]/.test(x)) continue; for (const e of adj[x]) if (!(e.to in prev)) { prev[e.to] = { from: x, e }; q.push(e.to); } }
  if (!(B in prev)) return null;
  const steps = []; let x = B;
  while (x !== A) { const p = prev[x]; steps.unshift({ node: x, in: p.e.in, out: null }); x = p.from; }
  steps.unshift({ node: A, in: null, out: null });
  for (let k = 0; k < steps.length - 1; k++) { const nx = steps[k + 1]; const e = adj[steps[k].node].find(z => z.to === nx.node && z.in === nx.in); steps[k].out = e ? e.out : null; }
  return steps;
}
function hostVlan(L, h) {
  if (L.D[h].kind === 'phone') return phoneVlan(L, h);
  const lk = L.links.map(l => l.a.d === h ? { me: l.a, peer: l.b } : l.b.d === h ? { me: l.b, peer: l.a } : null).find(Boolean); if (!lk) return null;
  const pd = L.D[lk.peer.d], untag = e => { const x = L.c.V[PK(e.d, logical(L, e.d, e.p))]; return x && x.up ? x.untag : null; };
  if (pd.kind === 'sw') return untag(lk.peer);
  for (const l of L.links) for (const [m, y] of [[l.a, l.b], [l.b, l.a]]) if (m.d === lk.peer.d && L.D[y.d].kind === 'sw') { const u = untag(y); if (u != null) return u; }
  return null;
}
// adresses d'un poste : fixes, dans le sous-réseau de son VLAN prévu ; un téléphone prend celles du VLAN où il se trouve
function hostNet(L, h) { const X = HOSTS[h], o = v3(X.phone ? (phoneVlan(L, h) || X.v) : X.v); return { v4: `10.80.${o}.${X.n}`, v6: `2001:db8:80:${o}::${X.n}`, g4: `10.80.${o}.1`, g6: `2001:db8:80:${o}::1` }; }
function epInfo(L, node) {
  const [k, a, b] = node.split(':');
  if (k === 'H') { const X = HOSTS[a], h = hostNet(L, a); return { kind: 'H', dev: a, seg: hostVlan(L, a), addrs: [Object.assign(AD(h.v4), { l: 24 }), Object.assign(AD(h.v6), { l: 64 })], gw: { 4: AD(h.g4), 6: AD(h.g6) }, mac: X.mac, mtu: X.mtu || 1500 }; }
  const d = L.D[a], i = d.ifs[b]; if (!i) return null;
  return { kind: k, dev: a, ifn: b, seg: k === 'V' ? +b.slice(2) : segOf(L, a, b), addrs: ifAddrs(i), mac: ifMac(d, b) };
}
function l3ifs(L, dn) {
  const d = L.D[dn], out = []; if (!d || d.kind !== 'sw') return out;
  for (const [ifn, i] of Object.entries(d.ifs)) { const ad = ifAddrs(i); if (!ad.length) continue;
    if (ifn.startsWith('Vl')) { if (L.c.svi[PK(dn, ifn)]) out.push({ ifn, ip: i.ip, mask: i.mask, addrs: ad, v: +ifn.slice(2), node: 'V:' + dn + ':' + ifn }); }
    else if (!i.sw && !i.cg) { const o = L.c.O[PK(dn, ifn)]; if (o && o.up) out.push({ ifn, ip: i.ip, mask: i.mask, addrs: ad, v: segOf(L, dn, ifn), node: 'R:' + dn + ':' + ifn }); } }
  return out;
}
const routing = (d, f) => f === 6 ? !!d.v6r : !!d.routing;
// route choisie par un commutateur : { out: interface, nh: prochain saut }
function lookup(L, dn, dst) {
  const d = L.D[dn], ifs = l3ifs(L, dn); let best = null;
  for (const x of ifs) for (const a of x.addrs) if (inNet(dst, a) && (!best || a.l > best.l)) best = { l: a.l, out: x, nh: dst };
  if (best) return best;
  const via = nh => { const x = ifs.find(z => z.addrs.some(a => inNet(nh, a))); return x ? { out: x, nh } : null; };
  if (routing(d, dst.f)) for (const r of (dst.f === 4 ? d.routes.map(rtP) : d.routes6.map(rtP2)).filter(r => inNet(dst, r)).sort((a, b) => b.l - a.l)) { const v = via(r.nh); if (v) return v; }
  if (dst.f === 4 && !d.routing && d.dgw != null) return via({ f: 4, n: BigInt(d.dgw) });
  return null;
}
// ---------------------------------------------------------------- MTU
const portMtu = (d, p) => { const i = d.ifs[p]; return (i && i.cg && d.ifs['Po' + i.cg.id] ? d.ifs['Po' + i.cg.id].mtu : i && i.mtu) || d.mtu; };
function ipMtu(d, ifn, f) { const i = d.ifs[ifn], base = ifn.startsWith('Vl') ? d.mtu : portMtu(d, ifn); const own = f === 6 ? i.ip6mtu : i.ipmtu; return own ? Math.min(own, base) : base; }
// ---------------------------------------------------------------- hachage d'un agrégat (XOR des derniers octets : le principe, pas l'algorithme de l'ASIC)
const LBK = { 'src-mac': ['sm'], 'dst-mac': ['dm'], 'src-dst-mac': ['sm', 'dm'], 'src-ip': ['si'], 'dst-ip': ['di'], 'src-dst-ip': ['si', 'di'], 'src-port': ['sp'], 'dst-port': ['dp'], 'src-dst-port': ['sp', 'dp'], 'src-mixed-ip-port': ['si', 'sp'], 'dst-mixed-ip-port': ['di', 'dp'], 'src-dst-mixed-ip-port': ['si', 'di', 'sp', 'dp'] };
const last = m => parseInt(macHex(m).slice(-2), 16);
function hashIdx(lb, m, n) { const x = LBK[lb].reduce((a, k) => a ^ (m[k] || 0), 0); return n ? (x ^ x >> 4) % n : 0; }
function pick(L, dn, lp, m) { const p = physOf(L, dn, lp).sort(ifSort); return p.length < 2 ? p[0] || lp : p[hashIdx(L.D[dn].lb, m, p.length)]; }
// ---------------------------------------------------------------- traversée d'un segment, port par port
function walk(L, seg, A, B, m, size) {
  if (L.c.storm[seg]) return { ok: false, why: 'storm' };
  const st = path(L, seg, A, B); if (!st) return { ok: false, why: 'l2' }; const ports = [];
  const chk = (dn, p, dir) => { ports.push([dn, p, dir]); return portMtu(L.D[dn], p) >= size; };
  for (let k = 0; k < st.length - 1; k++) {
    const x = st[k], y = st[k + 1], me = x.node.split(':')[1];
    if (/^[SR]/.test(x.node) && x.out) {
      const p = pick(L, me, x.out, m); if (!chk(me, p, 'out')) return { ok: false, why: 'mtu', at: [me, p], ports };
      if (lost(L, me, p)) return { ok: false, why: 'oneway', at: [me, p], ports };
      const pr = (L.c.P[PK(me, p)] || {}).peer; if (pr && L.D[pr.d].kind === 'sw' && !chk(pr.d, pr.p, 'in')) return { ok: false, why: 'mtu', giant: 1, at: [pr.d, pr.p], ports };
    } else if (/^[HD]/.test(x.node) && y.in && /^S/.test(y.node)) { const sn = y.node.slice(2); const p = pick(L, sn, y.in, m); if (!chk(sn, p, 'in')) return { ok: false, why: 'mtu', giant: 1, at: [sn, p], ports }; }
  }
  return { ok: true, ports, st };
}
const owns = (L, node, dst) => { const e = epInfo(L, node); if (!e) return false; if (e.addrs.some(a => a.f === dst.f && a.n === dst.n)) return true; return e.kind !== 'H' && l3ifs(L, e.dev).some(x => x.addrs.some(a => a.f === dst.f && a.n === dst.n)); };
// suit un paquet de bout en bout ; o : { size, df, sp, dp, si } ; from : nœud H:… ou nom d'un commutateur
function trace(L, from, dst, o = {}) {
  let cur = from, size = o.size || 100, hop = 0; const segs = [];
  const m0 = { si: o.si != null ? o.si : 0, di: Number(dst.n & 255n), sp: o.sp || 0, dp: o.dp || 0 };
  for (; hop < 8; hop++) {
    let out, nh, lim, dev = null;
    if (cur.startsWith('H:')) {
      const e = epInfo(L, cur); if (e.seg == null) return { ok: false, why: 'l2', segs }; out = { node: cur, v: e.seg }; if (!m0.si) m0.si = Number(e.addrs[dst.f === 4 ? 0 : 1].n & 255n);
      nh = e.addrs.some(a => inNet(dst, a)) ? dst : e.gw[dst.f]; lim = e.mtu;
    } else {
      dev = cur; if (hop && !routing(L.D[dev], dst.f)) return { ok: false, why: 'norouting', at: [dev], segs };
      const r = lookup(L, dev, dst); if (!r) return { ok: false, why: 'noroute', at: [dev], hop, segs }; out = r.out; nh = r.nh; lim = ipMtu(L.D[dev], out.ifn, dst.f);
      if (!m0.si) { const a = out.addrs.find(z => z.f === dst.f); if (a) m0.si = Number(a.n & 255n); }
    }
    if (size > lim) { if (o.df || (dst.f === 6 && hop)) return { ok: false, why: hop ? 'frag' : 'local', at: [dev || cur.slice(2)], mtu: lim, segs }; size = lim; }
    if (out.v == null) return { ok: false, why: 'l2', segs };
    const tgt = Object.keys(vgraph(L, out.v)).find(n => /^[HVR]/.test(n) && n !== out.node && epInfo(L, n).addrs.some(a => a.f === nh.f && a.n === nh.n)); if (!tgt) return { ok: false, why: 'arp', at: [dev || cur.slice(2)], segs };
    const te = epInfo(L, tgt), se = epInfo(L, out.node), m = Object.assign({ sm: last(se.mac), dm: last(te.mac) }, m0);
    const w = walk(L, out.v, out.node, tgt, m, size); segs.push({ v: out.v, from: out.node, to: tgt, st: w.st, ports: w.ports || [], m });
    if (!w.ok) return Object.assign(w, { segs });
    if (te.kind === 'H' && te.mtu < size) return { ok: false, why: 'mtu', at: [te.dev, 'eth0'], segs };
    if (owns(L, tgt, dst)) return { ok: true, node: tgt, segs };
    if (te.kind === 'H') return { ok: false, why: 'arp', segs };
    cur = te.dev;
  }
  return { ok: false, why: 'ttl', segs };
}
function ping(L, dn, dst, o = {}) {
  const a = typeof dst === 'string' ? AD(dst) : dst; if (!a) return { ok: false, why: 'bad' };
  const d = L.D[dn]; let srcA = null;
  if (o.src) { const x = l3ifs(L, dn).find(z => z.ifn === o.src); srcA = x && x.addrs.find(z => z.f === a.f); if (!srcA) return { ok: false, why: 'src' }; }
  if (d.kind === 'sw') { if (l3ifs(L, dn).some(x => x.addrs.some(z => z.f === a.f && z.n === a.n))) return { ok: true, self: true }; if (!srcA) { const r = lookup(L, dn, a); srcA = r && r.out.addrs.find(z => z.f === a.f); if (!srcA) return { ok: false, why: 'noroute' }; } }
  else srcA = epInfo(L, 'H:' + dn).addrs.find(z => z.f === a.f);
  const go = trace(L, d.kind === 'sw' ? dn : 'H:' + dn, a, { size: o.size, df: o.df, si: Number(srcA.n & 255n) }); if (!go.ok) return go;
  const tn = go.node.startsWith('H:') ? go.node : go.node.split(':')[1], back = trace(L, tn, srcA, { size: o.size, si: Number(a.n & 255n) });
  return back.ok ? { ok: true, src: srcA } : Object.assign({}, back, { ok: false, back: true });
}
function reach(L, a, b, o = {}) { const n = hostNet(L, b); return (o.f ? [o.f] : [4, 6]).every(f => ping(L, a, f === 4 ? n.v4 : n.v6, o).ok); }

// ================================================================ flux, charge des liens, inondation
// Un commutateur connaît l'adresse MAC d'un hôte s'il voit passer ses trames. Sinon il dépend de l'ARP du routeur : si l'entrée MAC
// vieillit avant le prochain ARP, chaque trame vers cet hôte est inondée dans tout le VLAN.
const agingOf = (d, v) => d.agingV[v] != null ? d.agingV[v] : d.aging;
function computeFlows(L, c) {
  c.load = {}; c.flow = {}; c.flood = []; c.unk = {}; if (!L.flows.length) return;
  const add = (d, p, dir, x) => { const k = PK(d, p); (c.load[k] ||= { out: 0, in: 0 })[dir] += x; }, seen = {}, T = {};
  const node = h => 'H:' + h, addr = (h, f) => AD(hostNet(L, h)[f === 6 ? 'v6' : 'v4']);
  for (const fl of L.flows) {
    if (!L.D[fl.a] || !L.D[fl.b]) continue; const f = fl.f || 4, go = trace(L, node(fl.a), addr(fl.b, f), { size: fl.size || 1500, sp: fl.sp, dp: fl.dp }), back = trace(L, node(fl.b), addr(fl.a, f), { size: 100, sp: fl.dp, dp: fl.sp });
    T[fl.id] = go; c.flow[fl.id] = { ok: go.ok && back.ok, why: go.ok ? back.why : go.why, ports: go.segs.flatMap(s => s.ports) };
    for (const t of [go, back]) for (const s of t.segs) for (const x of s.st || []) if (x.node.startsWith('S:')) seen[x.node.slice(2) + '|' + s.v + '|' + epInfo(L, s.from).mac] = 1;
    for (const s of go.segs) for (const [d, p, dir] of s.ports) add(d, p, dir, fl.mbps);
  }
  for (const fl of L.flows) {
    const t = T[fl.id]; if (!t || !t.ok) continue;
    for (const s of t.segs) {
      if (typeof s.v !== 'number' || !s.to.startsWith('H:') || !/^[VR]/.test(s.from)) continue; const src = epInfo(L, s.from), M = epInfo(L, s.to).mac, arp = L.D[src.dev].ifs[src.ifn].arpT || 14400;
      const known = S => { const d = L.D[S], ag = agingOf(d, s.v); return !!seen[S + '|' + s.v + '|' + M] || ag === 0 || ag >= arp || d.macs.some(x => x.v === s.v && x.mac === M); };
      const sw = s.st.filter(x => x.node.startsWith('S:')).map(x => x.node.slice(2)); for (const S of sw) if (!known(S)) c.unk[S + '|' + s.v + '|' + M] = 1;
      const S0 = sw.findIndex(S => !known(S)); if (S0 < 0) continue;
      const main = new Set(s.ports.filter(x => x[2] === 'out').map(x => x[0] + '|' + x[1])), hit = [], adj = vgraph(L, s.v), q = [[sw[S0], S0 ? s.st.find(x => x.node === 'S:' + sw[S0]).in : null]], done = new Set();
      while (q.length) { const [S, inp] = q.shift(); if (done.has(S)) continue; done.add(S); if (known(S)) continue;
        for (const e of adj['S:' + S] || []) { if (!e.out || e.out === inp) continue; const p = pick(L, S, e.out, s.m); if (!main.has(S + '|' + p)) { add(S, p, 'out', fl.mbps); const pr = c.P[PK(S, p)].peer; if (L.D[pr.d].kind === 'sw') add(pr.d, pr.p, 'in', fl.mbps); hit.push([S, p]); } if (e.to.startsWith('S:')) q.push([e.to.slice(2), e.in]); } }
      c.flood.push({ flow: fl.id, v: s.v, at: sw[S0], mac: M, ports: hit });
    }
  }
}

// ================================================================ table MAC
function computeMac(L, c) {
  c.mac = {}; devs(L, 'sw').forEach(d => { c.mac[d.name] = []; });
  const allV = new Set(); devs(L, 'sw').forEach(d => Object.keys(d.vlans).forEach(v => { if (vlanOk(d, +v)) allV.add(+v); }));
  for (const v of allV) {
    const adj = vgraph(L, v), st = c.storm[v];
    for (const ep of Object.keys(adj).filter(n => /^[HVR]:/.test(n))) {
      const mac = epInfo(L, ep).mac, seen = { [ep]: 1 }, q = [ep];
      while (q.length) {
        const x = q.shift(); if (x !== ep && !/^[SD]/.test(x)) continue;
        for (const ed of adj[x]) {
          if (seen[ed.to]) continue; seen[ed.to] = 1; q.push(ed.to);
          if (!ed.to.startsWith('S:') || !ed.in) continue; const S = ed.to.slice(2);
          let port = ed.in; if (st) { const cand = st.ports.filter(([dn]) => dn === S).map(z => z[1]); if (cand.length > 1) port = cand[(L.seq + hash(mac)) % cand.length]; }
          if (!c.unk[S + '|' + v + '|' + mac] && !L.D[S].macs.some(z => z.v === v && z.mac === mac)) c.mac[S].push({ v, mac, type: 'DYNAMIC', port });
        }
      }
    }
  }
  for (const d of devs(L, 'sw')) { for (const x of d.macs) c.mac[d.name].push({ v: x.v, mac: x.mac, type: 'STATIC', port: x.port }); c.mac[d.name].sort((a, b) => a.v - b.v || (a.mac < b.mac ? -1 : 1)); }
}

// ================================================================ journaux : on compare l'état à celui de la commande précédente
// changement de rôle ou d'état d'un port : topology change (un port non edge qui se met à transmettre) et messages de debug
function roleEvent(L, dn, lp, key, a, b) {
  const [ra, sa] = (a || '|').split('|'), [rb, sb, e] = (b || '|').split('|');
  if (sb === 'FWD' && sa !== 'FWD' && !e) (L.st.tcNew ||= {})[key] = [dn, lp];
  const d = L.D[dn]; if (!d.dbg.includes('stp')) return; const v = +key.slice(1), rapid = d.stp.mode !== 'pvst', tag = d.stp.mode === 'mst' ? `MST[${v}]` : rapid ? `RSTP(${v})` : `STP: VLAN${pad4(v)}`;
  if (!b) { emit(L, dn, `${tag}: ${lp} link down`); return; }
  if (!a) emit(L, dn, `${tag}: initializing port ${lp}`);
  const R = { Root: 'root port', Desg: 'designated', Altn: 'alternate', Back: 'backup', Mstr: 'master' };
  if (ra !== rb) emit(L, dn, `${tag}: ${lp} is now ${R[rb]}`);
  if (rapid && rb === 'Desg' && sb === 'FWD' && sa !== 'FWD' && !e && L.c.O[PK(dn, lp)].pk === 'sw') { emit(L, dn, `${tag}: transmitting a proposal on ${lp}`); emit(L, dn, `${tag}: received an agreement on ${lp}`); }
  if (rapid && rb === 'Root' && ra !== 'Root') emit(L, dn, `${tag}: synced ${lp}`);
  if (sb === 'FWD' && sa !== 'FWD' && !e) emit(L, dn, `STP[${v}]: Generating TC trap for port ${longIf(lp)}`);
}
const treeName = key => key[0] === 'm' ? 'MST' + pad4(key.slice(1)).slice(2) : 'VLAN' + pad4(key.slice(1));
function diffLogs(L, c) {
  const cur = {};
  for (const d of devs(L)) {
    if (d.kind !== 'sw') continue;
    for (const [ifn, i] of Object.entries(d.ifs)) {
      if (/^(Vl|Lo)/.test(ifn)) continue;
      if (ifn.startsWith('Po')) { const st = c.po[PK(d.name, ifn)]; cur['L|' + d.name + '|' + ifn] = i.shut ? 'admin' : st && st.up ? 'up' : 'down'; continue; }
      const P = c.P[PK(d.name, ifn)];
      cur['L|' + d.name + '|' + ifn] = i.shut ? 'admin' : P && P.up ? 'up' : 'down';
      if (P && P.lacp) { const why = c.po[PK(d.name, P.po)].reason[ifn]; cur['B|' + d.name + '|' + ifn] = P.lacp + '|' + P.po + '|' + (why ? why.join('~') : ''); }
    }
  }
  for (const n of c.native) cur['PV|' + n.a.d + '|' + n.a.p + '|' + n.b.d + '|' + n.b.p] = n.a.n + '|' + n.b.n + (n.mst ? '|m' : '');
  for (const [k, x] of Object.entries(c.V)) for (const [v, t] of Object.entries(x.inc)) if (t === 'TYPE') cur['TY|' + k + '|' + v] = 1;
  for (const [dn, trees] of Object.entries(c.stp)) for (const [key, t] of Object.entries(trees)) for (const [lp, x] of Object.entries(t.ports)) if (x.inc === 'ROOT' || x.inc === 'LOOP') cur[(x.inc === 'ROOT' ? 'RG|' : 'LG|') + dn + '|' + lp + '|' + key] = 1;
  for (const v of Object.keys(c.storm)) cur['ST|' + v] = 1;
  for (const [dn, lp] of c.dom) cur['DM|' + dn + '|' + lp] = 1;
  for (const [k, x] of Object.entries(c.sim)) if (x.v) cur['PS|' + k] = [x.role, x.why, x.v, x.root].join('~');
  for (const [dn, trees] of Object.entries(c.stp)) for (const [key, t] of Object.entries(trees)) for (const [lp, x] of Object.entries(t.ports)) cur['R|' + dn + '|' + lp + '|' + key] = x.role + '|' + x.sts + (x.edge ? '|e' : '');
  const prev = L.st.prev || {};
  {
    const ups = (dn, ifn, s, was) => {
      const lif = longIf(ifn);
      if (s === 'admin') emit(L, dn, `%LINK-5-CHANGED: Interface ${lif}, changed state to administratively down`);
      else if (s === 'down' && was === 'up') { emit(L, dn, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${lif}, changed state to down`); emit(L, dn, `%LINK-3-UPDOWN: Interface ${lif}, changed state to down`); }
      else if (s === 'up') { emit(L, dn, `%LINK-3-UPDOWN: Interface ${lif}, changed state to up`); emit(L, dn, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${lif}, changed state to up`); }
    };
    for (const k of new Set([...Object.keys(prev), ...Object.keys(cur)])) {
      const a = prev[k], b = cur[k]; if (a === b) continue; const f = k.split('|'); if (L.init && !['B', 'PV', 'TY', 'RG', 'LG', 'DM', 'PS', 'ST'].includes(f[0])) continue;
      if (f[0] === 'L') { if (b && !(a == null && b !== 'up')) ups(f[1], f[2], b, a); }
      else if (f[0] === 'B') {
        const [fl, po] = (b || '|').split('|'), dn = f[1], ifn = f[2];
        if (fl === 'P') emit(L, dn, `%EC-5-BUNDLE: Interface ${longIf(ifn)} joined port-channel ${longIf(po)}`);
        else if (a && a.startsWith('P|')) emit(L, dn, `%EC-5-UNBUNDLE: Interface ${longIf(ifn)} left the port-channel ${longIf(a.split('|')[1])}`);
        if (fl === 's') {
          const st = c.po[PK(dn, po)], why = st && st.reason[ifn];
          if (why) emit(L, dn, `%EC-5-CANNOT_BUNDLE2: ${ifn} is not compatible with ${why[0]} and will be suspended (${why[1]})`);
          else emit(L, dn, `%EC-5-L3DONTBNDL2: ${ifn} suspended: LACP currently not enabled on the remote port.`);
        }
      }
      else if (f[0] === 'PV') {
        const A = { d: f[1], p: f[2] }, B = { d: f[3], p: f[4] };
        if (b) { const [na, nb, m] = b.split('|');
          for (const [x, y, nx, ny] of [[A, B, na, nb], [B, A, nb, na]]) {
            if (cdpOn(L, x.d, x.p) && cdpOn(L, y.d, y.p)) emit(L, x.d, `%CDP-4-NATIVE_VLAN_MISMATCH: Native VLAN mismatch discovered on ${longIf(x.p)} (${nx}), with ${L.D[y.d].host} ${longIf(y.p)} (${ny}).`); if (m) continue;
            emit(L, x.d, `%SPANTREE-2-RECV_PVID_ERR: Received BPDU with inconsistent peer vlan id ${ny} on ${longIf(x.p)} VLAN${nx}.`);
            emit(L, x.d, `%SPANTREE-2-BLOCK_PVID_PEER: Blocking ${longIf(x.p)} on VLAN${pad4(ny)}. Inconsistent peer vlan.`);
            emit(L, x.d, `%SPANTREE-2-BLOCK_PVID_LOCAL: Blocking ${longIf(x.p)} on VLAN${pad4(nx)}. Inconsistent local vlan.`);
          } }
        else if (a) { const [na, nb, m] = a.split('|'); if (!m) for (const [x, n1, n2] of [[A, na, nb], [B, nb, na]]) for (const n of [n1, n2]) emit(L, x.d, `%SPANTREE-2-UNBLOCK_CONSIST_PORT: Unblocking ${longIf(x.p)} on VLAN${pad4(n)}. Port consistency restored.`); }
      }
      else if (f[0] === 'TY') { if (b) { emit(L, f[1], `%SPANTREE-7-RECV_1Q_NON_TRUNK: Received 802.1Q BPDU on non 802.1Q trunk ${longIf(f[2])} VLAN${f[3]}.`); emit(L, f[1], `%SPANTREE-7-BLOCK_PORT_TYPE: Blocking ${longIf(f[2])} on VLAN${pad4(f[3])}. Inconsistent port type.`); } else emit(L, f[1], `%SPANTREE-2-UNBLOCK_CONSIST_PORT: Unblocking ${longIf(f[2])} on VLAN${pad4(f[3])}. Port consistency restored.`); }
      else if (f[0] === 'RG') emit(L, f[1], `%SPANTREE-2-ROOTGUARD_${b ? 'BLOCK' : 'UNBLOCK'}: Root guard ${b ? 'blocking' : 'unblocking'} port ${longIf(f[2])} on ${treeName(f[3])}.`);
      else if (f[0] === 'LG') emit(L, f[1], `%SPANTREE-2-LOOPGUARD_${b ? 'BLOCK' : 'UNBLOCK'}: Loop guard ${b ? 'blocking' : 'unblocking'} port ${longIf(f[2])} on ${treeName(f[3])}.`);
      else if (f[0] === 'DM') { if (b) emit(L, f[1], `%DTP-5-DOMAINMISMATCH: Unable to perform trunk negotiation on port ${f[2]} because of VTP domain mismatch.`); }
      else if (f[0] === 'PS') {
        if (b) { const [role, why, v, root] = b.split('~'); emit(L, f[1], `%SPANTREE-2-PVSTSIM_FAIL: Blocking ${role} port ${f[2]}: Inconsitent ${why} PVST BPDU received on VLAN ${v}, claiming root ${root}`); }
        else emit(L, f[1], `%SPANTREE-2-PVSTSIM_OK: PVST Simulation inconsistency cleared on port ${longIf(f[2])}.`);
      }
      else if (f[0] === 'R') roleEvent(L, f[1], f[2], f[3], a, b);
      else if (f[0] === 'ST' && b) {
        const v = +f[1], s = c.storm[v], g = Object.keys(vgraph(L, v)), node = g.find(n => n.startsWith('H:')) || g.find(n => /^[VR]:/.test(n));
        const mac = node ? epInfo(L, node).mac : macAdd(L.D[s.ports[0][0]].mac, 0x40 + v % 64); const by = {};
        for (const [dn, lp] of s.ports) (by[dn] ||= []).push(lp);
        for (const [dn, ps] of Object.entries(by)) if (ps.length > 1) for (let r = 0; r < 3; r++) emit(L, dn, `%SW_MATM-4-MACFLAP_NOTIF: Host ${mac} in vlan ${v} is flapping between port ${ps[r % 2]} and port ${ps[(r + 1) % 2]}`);
      }
    }
    if (L.st.tcNew) { for (const [key, from] of Object.entries(L.st.tcNew)) for (const d of devs(L, 'sw')) if (c.stp[d.name][key]) { const x = L.st.tc[d.name + '|' + key] || { n: 0 }; L.st.tc[d.name + '|' + key] = { n: x.n + 1, t: L.t, from: from[0] === d.name ? from[1] : c.stp[d.name][key].rp || Object.keys(c.stp[d.name][key].ports).find(p => c.stp[d.name][key].ports[p].sts === 'FWD') || from[1] }; } L.st.tcNew = null; }
  }
  L.st.prev = cur;
}

// ================================================================ boucle principale de calcul
function compute(L) {
  if (L.boot) return;
  let c;
  for (let pass = 0; pass < 12; pass++) {
    c = L.c = { G: {}, svi: {}, native: [], storm: {}, stp: {}, bnd: {}, sim: {}, dom: [], unk: {}, load: {}, flow: {}, flood: [], udld: {} };
    computePhys(L, c);
    if (errPassPhys(L, c)) continue;
    computeOper(L, c); computeVtp(L, c); computeCarry(L, c); computeStp(L, c);
    if (bpduGuardPass(L, c)) continue;
    break;
  }
  computeLoops(L, c); computeSvi(L, c); c.G = {}; computeFlows(L, c); c.G = {}; computeMac(L, c); diffLogs(L, c);
}
function tick(L, ms) {
  const t0 = L.t; L.t += ms / 1000; let ch = false;
  for (const d of devs(L, 'sw')) for (const [ifn, i] of Object.entries(d.ifs)) {
    if (i.err && d.err.causes.includes(i.err) && L.t - i.errAt >= d.err.interval) { emit(L, d.name, `%PM-4-ERR_RECOVER: Attempting to recover from ${i.err} err-disable state on ${ifn}`); i.err = null; ch = true; }
  }
  const pend = devs(L, 'sw').some(d => d.stp.mode === 'pvst') && Object.values(L.st.since).some(s => s > -1e5 && t0 - s < 62 && Math.floor(L.t) !== Math.floor(t0));
  if (ch || pend) { compute(L); return true; }
  return false;
}

// voisins : CDP entre équipements Cisco (téléphones compris), LLDP pour tout le monde ; un mini-commutateur laisse passer CDP
const cdpOn = (L, d, p) => L.D[d].kind === 'phone' || (L.D[d].kind === 'sw' && L.D[d].cdp && L.D[d].ifs[p].cdp);
function neighbors(L, dn, lldp) {
  const out = [], d = L.D[dn];
  const mine = p => lldp ? d.lldp && d.ifs[p].lldpR : cdpOn(L, dn, p), his = e => { const x = L.D[e.d]; return lldp ? (x.kind === 'sw' ? x.lldp && x.ifs[e.p].lldpT : x.kind === 'phone' || !!(HOSTS[e.d] || {}).lldp) : cdpOn(L, e.d, e.p); };
  for (const l of L.links) for (const [me, peer] of [[l.a, l.b], [l.b, l.a]]) {
    if (me.d !== dn || !adminUp(L, me.d, me.p) || !adminUp(L, peer.d, peer.p) || !mine(me.p)) continue; const pd = L.D[peer.d];
    if (pd.kind === 'dumb') { if (!lldp) for (const l2x of L.links) for (const [x, y] of [[l2x.a, l2x.b], [l2x.b, l2x.a]]) if (x.d === peer.d && L.D[y.d].kind === 'sw' && !(y.d === dn && y.p === me.p) && adminUp(L, y.d, y.p) && his(y)) out.push({ local: me.p, d: y.d, p: y.p }); }
    else if (his(peer) && !lost(L, peer.d, peer.p)) out.push({ local: me.p, d: peer.d, p: peer.p });
  }
  return out;
}
function ifState(L, dn, ifn) {
  // [statut court (show interfaces status), ligne « X is …, line protocol is … (…) »]
  const d = L.D[dn], i = d.ifs[ifn], c = L.c;
  if (ifn.startsWith('Vl')) { if (i.shut) return ['disabled', 'administratively down', 'down']; return c.svi[PK(dn, ifn)] ? ['connected', 'up', 'up'] : ['notconnect', 'up', 'down']; }
  if (ifn.startsWith('Po')) { const st = c.po[PK(dn, ifn)]; if (i.shut) return ['disabled', 'administratively down', 'down']; return st && st.up ? ['connected', 'up', 'up'] : ['notconnect', 'down', 'down']; }
  if (i.shut) return ['disabled', 'administratively down', 'down'];
  if (i.err) return ['err-disabled', 'down', 'down'];
  const P = c.P[PK(dn, ifn)]; if (!P || !P.up) return ['notconnect', 'down', 'down'];
  if (P.lacp === 's' || P.lacp === 'H' || P.lacp === 'w') return ['suspended', 'up', 'down'];
  { const o = c.O[PK(dn, logical(L, dn, ifn))]; if (o && o.mode === 'access' && !vlanOk(d, i.acc)) return ['inactive', 'up', 'up']; }
  return ['connected', 'up', 'up'];
}

// ================================================================ sorties « show » (format IOS XE)
// S = session du terminal ; INV et INC signalent à l'interpréteur une syntaxe refusée ou incomplète.
const R = S => S.L.D[S.rn];
const INV = '__INV__';
const INC = '% Incomplete command.\n';
const SHOWS = [];
function C_(w, f, o = {}) { return { w: w.split(' '), f, rest: !!o.rest, sub: o.sub || null, ph: o.ph || null }; }
const ifArg = a => normIf(a.join(''));
const ordIfs = d => Object.keys(d.ifs).sort(ifSort);
const physIfs = d => ordIfs(d).filter(n => !/^(Vl|Po|Lo)/.test(n) && !n.includes('.'));
const vname = (d, v) => d.vlans[v] ? d.vlans[v].name : null;
const media = (d, ifn, P) => ifn.startsWith('Po') ? 'N/A' : /^Te/.test(ifn) ? (P ? 'SFP-10GBase-SR' : 'Not Present') : isFiber(d, ifn) ? (P ? 'SFP-1000BaseSX' : 'Not Present') : '10/100/1000BaseTX';
function showVersion(S) {
  const d = R(S), L = S.L;
  const lite = /9200/.test(d.model), img = lite ? 'CAT9K_LITE_IOSXE' : 'CAT9K_IOSXE', hw = HW[d.name];
  const nGi = hw.ports.filter(p => p.startsWith('Gi')).length, nTe = hw.ports.filter(p => p.startsWith('Te')).length;
  return ['Cisco IOS XE Software, Version 17.09.04a', `Cisco IOS Software [Cupertino], Catalyst L3 Switch Software (${img}), Version 17.9.4a, RELEASE SOFTWARE (fc3)`, 'Technical Support: http://www.cisco.com/techsupport', 'Copyright (c) 1986-2023 by Cisco Systems, Inc.', 'Compiled Fri 20-Oct-23 10:44 by mcpre', '', '', 'ROM: IOS-XE ROMMON', 'BOOTLDR: System Bootstrap, Version 17.9.2r, RELEASE SOFTWARE (P)', '',
    `${d.host} uptime is 41 weeks, 2 days, 7 hours, 12 minutes`, 'Uptime for this control processor is 41 weeks, 2 days, 7 hours, 14 minutes', 'System returned to ROM by Reload Command', 'System image file is "flash:packages.conf"', 'Last reload reason: Reload Command', '', '',
    'Technology Package License Information: ', '', '------------------------------------------------------------------------------', 'Technology-package                                     Technology-package', 'Current                        Type                       Next reboot  ', '------------------------------------------------------------------------------', `${hw.lic.padEnd(22)}Smart License                  ${hw.lic}`, `${(hw.lic.replace('network', 'dna')).padEnd(22)}Subscription Smart License     ${hw.lic.replace('network', 'dna')}`, '', '',
    `cisco ${d.model} (${lite ? 'ARM64' : 'X86'}) processor with ${lite ? '1048576K/6147K' : '1333273K/6147K'} bytes of memory.`, `Processor board ID ${hw.sn}`, `${nGi} Gigabit Ethernet interfaces`, ...(nTe ? [`${nTe} Ten Gigabit Ethernet interfaces`] : []), '2048K bytes of non-volatile configuration memory.', '', `Base Ethernet MAC Address          : ${macHex(d.mac).match(/../g).join(':')}`, `Model Number                       : ${d.model}`, `System Serial Number               : ${hw.sn}`, '',
    'Switch Ports Model              SW Version        SW Image              Mode   ', '------ ----- -----              ----------        ----------            ----   ', `*    1 ${String(hw.ports.length + 1).padEnd(5)} ${d.model.padEnd(18)} 17.09.04a         ${img.padEnd(21)} INSTALL`, '', 'Configuration register is 0x102'].join('\n');
}
const udldTxt = i => i.udld === 'disable' ? ' udld port disable' : ' udld port' + (i.udld === 'aggressive' ? ' aggressive' : '');
function runPort(d, ifn) {
  const i = d.ifs[ifn], o = [`interface ${longIf(ifn)}`];
  if (i.desc) o.push(' description ' + i.desc);
  if (ifn.startsWith('Vl') || !i.sw) {
    if (!i.sw && !ifn.startsWith('Vl')) o.push(' no switchport');
    if (i.mtu && !i.cg) o.push(' mtu ' + i.mtu); if (i.udld) o.push(udldTxt(i));
    o.push(i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address'); if (i.ipmtu) o.push(' ip mtu ' + i.ipmtu); if (i.arpT) o.push(' arp timeout ' + i.arpT);
    for (const x of i.ip6) o.push(` ipv6 address ${f6(p6(x.t))}/${x.l}`); if (i.v6 && !i.ip6.length) o.push(' ipv6 enable'); if (i.ip6mtu) o.push(' ipv6 mtu ' + i.ip6mtu); if (i.minl) o.push(' port-channel min-links ' + i.minl); if (i.maxb) o.push(' lacp max-bundle ' + i.maxb);
    if (i.lpp != null) o.push(' lacp port-priority ' + i.lpp); if (i.rate) o.push(' lacp rate ' + i.rate); if (i.cg) o.push(` channel-group ${i.cg.id} mode ${i.cg.mode}`);
    if (i.shut) o.push(' shutdown'); return o;
  }
  if (i.acc !== 1) o.push(' switchport access vlan ' + i.acc);
  if (i.native !== 1) o.push(' switchport trunk native vlan ' + i.native);
  if (i.allowed) o.push(' switchport trunk allowed vlan ' + fmtVlans(i.allowed));
  if (i.mode === 'access') o.push(' switchport mode access'); else if (i.mode === 'trunk') o.push(' switchport mode trunk'); else if (i.mode === 'desirable') o.push(' switchport mode dynamic desirable');
  if (i.nonego) o.push(' switchport nonegotiate'); if (i.voice != null) o.push(' switchport voice vlan ' + i.voice);
  if (i.mtu && !i.cg) o.push(' mtu ' + i.mtu); if (i.li !== 300) o.push(' load-interval ' + i.li); if (!i.cdp) o.push(' no cdp enable'); if (!i.lldpT) o.push(' no lldp transmit'); if (!i.lldpR) o.push(' no lldp receive'); if (i.udld) o.push(udldTxt(i));
  if (i.speed) o.push(' speed ' + i.speed);
  if (ifn.startsWith('Po')) { if (i.minl) o.push(' port-channel min-links ' + i.minl); if (i.maxb) o.push(' lacp max-bundle ' + i.maxb); if (i.standalone) o.push(' no port-channel standalone-disable'); }
  if (i.shut) o.push(' shutdown');
  if (i.lpp != null) o.push(' lacp port-priority ' + i.lpp);
  if (i.rate) o.push(' lacp rate ' + i.rate);
  if (i.proto) o.push(' channel-protocol ' + i.proto);
  if (i.cg) o.push(` channel-group ${i.cg.id} mode ${i.cg.mode}`);
  if (i.stp.pf === 'edge') o.push(' spanning-tree portfast'); else if (i.stp.pf === 'trunk') o.push(' spanning-tree portfast trunk'); else if (i.stp.pf === 'disable') o.push(' spanning-tree portfast disable');
  if (i.stp.bf) o.push(' spanning-tree bpdufilter ' + i.stp.bf);
  if (i.stp.bg) o.push(' spanning-tree bpduguard ' + i.stp.bg);
  if (i.stp.link) o.push(' spanning-tree link-type ' + i.stp.link);
  if (i.stp.guard) o.push(' spanning-tree guard ' + i.stp.guard);
  for (const [k, v] of Object.entries(i.stp.cost)) o.push(k === 'all' ? ' spanning-tree cost ' + v : ` spanning-tree ${k[0] === 'm' ? 'mst' : 'vlan'} ${k.slice(1)} cost ${v}`);
  for (const [k, v] of Object.entries(i.stp.prio)) o.push(k === 'all' ? ' spanning-tree port-priority ' + v : ` spanning-tree ${k[0] === 'm' ? 'mst' : 'vlan'} ${k.slice(1)} port-priority ${v}`);
  return o;
}
function groupPrio(tab) { const by = {}; for (const [v, p] of Object.entries(tab)) (by[p] ||= []).push(+v); return Object.entries(by).sort((a, b) => Math.min(...a[1]) - Math.min(...b[1])); }
function showRun(S, a) {
  const d = R(S), L = S.L;
  if (a[0] && /^int/i.test(a[0])) { const ifn = ifArg(a.slice(1)); if (!ifn || !d.ifs[ifn]) return INV; const b = runPort(d, ifn); return ['Building configuration...', '', `Current configuration : ${b.join('\n').length + 6} bytes`, '!', ...b, 'end'].join('\n'); }
  const o = ['!', `! Last configuration change at ${hms(L)} UTC ${dayOf(L)} by quentin`, '!', 'version 17.9', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', 'service password-encryption', 'service call-home', 'platform punt-keepalive disable-kernel-core', '!', 'hostname ' + d.host, '!', 'boot-start-marker', 'boot-end-marker', '!'];
  o.push('vrf definition Mgmt-vrf', ' !', ' address-family ipv4', ' exit-address-family', ' !', ' address-family ipv6', ' exit-address-family', '!');
  o.push('logging buffered 102400', 'enable secret 9 $9$wVnOq8yJ0kEYp.$Zx1cQe3eRrVb4Jp0jH9yD2xg1q5w8mT6aS7uN3vK0lI', '!', 'aaa new-model', '!', 'aaa authentication login default local', 'aaa authorization exec default local', '!', 'aaa session-id common', 'clock timezone UTC 0 0', '!');
  o.push(`switch 1 provision ${d.model.toLowerCase()}`, '!');
  if (d.routing) o.push('ip routing', '!'); if (d.v6r) o.push('ipv6 unicast-routing', '!'); if (d.mtu !== 1500) o.push('system mtu ' + d.mtu, '!');
  o.push('!', 'login on-success log', '!');
  if (d.vtp.mode === 'transparent' || d.vtp.mode === 'off') { if (d.vtp.domain) o.push('vtp domain ' + d.vtp.domain); o.push('vtp mode ' + d.vtp.mode); if (d.vtp.ver !== 1) o.push('vtp version ' + d.vtp.ver); }
  o.push('!', 'license boot level ' + HW[d.name].lic + ' addon ' + HW[d.name].lic.replace('network', 'dna'), '!', 'diagnostic bootup level minimal', '!');
  if (d.udld) o.push('udld ' + d.udld); if (d.udldT !== 15) o.push('udld message time ' + d.udldT); if (!d.cdp) o.push('no cdp run'); if (d.lldp) o.push('lldp run');
  if (d.aging !== 300) o.push('mac address-table aging-time ' + d.aging); for (const [v, x] of Object.entries(d.agingV)) o.push(`mac address-table aging-time ${x} vlan ${v}`); for (const x of d.macs) o.push(`mac address-table static ${x.mac} vlan ${x.v} interface ${longIf(x.port)}`);
  if (d.err.causes.length) { for (const cz of d.err.causes) o.push('errdisable recovery cause ' + cz); }
  if (d.err.interval !== 300) o.push('errdisable recovery interval ' + d.err.interval);
  o.push('!', 'spanning-tree mode ' + d.stp.mode);
  if (d.stp.pfDef) o.push('spanning-tree portfast default'); if (d.stp.bgDef) o.push('spanning-tree portfast bpduguard default'); if (d.stp.bfDef) o.push('spanning-tree portfast bpdufilter default');
  if (d.stp.lgDef) o.push('spanning-tree loopguard default'); if (d.stp.pcm === 'short') o.push('spanning-tree pathcost method short'); // défaut d'IOS XE 17.6+ : long ; l'entrepôt est resté en short
  o.push('spanning-tree extend system-id');
  if (d.stp.mode === 'mst' || d.stp.mst.name || Object.keys(d.stp.mst.map).length) { o.push('!', 'spanning-tree mst configuration'); if (d.stp.mst.name) o.push(' name ' + d.stp.mst.name); if (d.stp.mst.rev) o.push(' revision ' + d.stp.mst.rev); for (const [i, l] of Object.entries(d.stp.mst.map)) if (l.length) o.push(` instance ${i} vlan ${fmtVlans(l)}`); o.push('!'); }
  for (const [p, l] of groupPrio(d.stp.mst.prio)) o.push(`spanning-tree mst ${fmtVlans(l)} priority ${p}`);
  if (d.stp.off.length) o.push('no spanning-tree vlan ' + fmtVlans(d.stp.off));
  for (const [p, l] of groupPrio(d.stp.prio)) o.push(`spanning-tree vlan ${fmtVlans(l)} priority ${p}`);
  for (const [v, t] of Object.entries(d.stp.tm)) for (const [k, n] of [['h', 'hello-time'], ['f', 'forward-time'], ['m', 'max-age']]) if (t[k] && t[k] !== TM0[k]) o.push(`spanning-tree vlan ${v} ${n} ${t[k]}`);
  if (!d.ecg) o.push('no spanning-tree etherchannel guard misconfig');
  if (!d.stp.sim) o.push('no spanning-tree mst simulate pvst global');
  if (d.stp.hops !== 20) o.push('spanning-tree mst max-hops ' + d.stp.hops);
  if (d.lsp !== 32768) o.push('lacp system-priority ' + d.lsp);
  if (d.tagNat) o.push('vlan dot1q tag native');
  if (d.lb !== 'src-mac') o.push('port-channel load-balance ' + d.lb);
  o.push('memory free low-watermark processor 10000', '!', 'redundancy', ' mode sso', '!', 'transceiver type all', ' monitoring', '!');
  if (d.vtp.mode === 'transparent' || d.vtp.mode === 'off') for (const v of Object.keys(d.vlans).map(Number).sort((x, y) => x - y)) { if (v === 1 || (v >= 1002 && v <= 1005)) continue; o.push('vlan ' + v); if (d.vlans[v].name !== 'VLAN' + pad4(v)) o.push(' name ' + d.vlans[v].name); if (d.vlans[v].suspended) o.push(' state suspend'); o.push('!'); }
  o.push('class-map match-any system-cpp-police-ios-routing', '  description L2 control, Topology control, Routing control, Low Latency', '!');
  for (const ifn of ordIfs(d).filter(n => n.startsWith('Po'))) o.push(...runPort(d, ifn), '!');
  o.push('interface GigabitEthernet0/0', ' vrf forwarding Mgmt-vrf', ' no ip address', ' shutdown', ' negotiation auto', '!');
  for (const ifn of ordIfs(d).filter(n => !n.startsWith('Po'))) o.push(...runPort(d, ifn), '!');
  if (d.dgw != null) o.push('ip default-gateway ' + n2ip(d.dgw));
  o.push('ip forward-protocol nd', 'ip http server', 'ip http authentication local', 'ip http secure-server', '!');
  for (const r of d.routes) o.push(`ip route ${n2ip(r.net)} ${n2ip(r.mask)} ${n2ip(r.nh)}`);
  for (const r of d.routes6) o.push(`ipv6 route ${f6(p6(r.net))}/${r.l} ${f6(p6(r.nh))}`);
  o.push('ip ssh version 2', '!');
  o.push('control-plane', ' service-policy input system-cpp-policy', '!', 'line con 0', ' stopbits 1', 'line vty 0 4', ' transport input ssh', 'line vty 5 15', ' transport input ssh', '!', 'end');
  const body = o.join('\n');
  return `Building configuration...\n\nCurrent configuration : ${body.length} bytes\n${body}`;
}
function vlanPorts(L, d, v) {
  const out = [];
  for (const ifn of ordIfs(d)) {
    if (/^(Vl|Lo)/.test(ifn)) continue; const i = d.ifs[ifn]; if (!i.sw) continue;
    if (!ifn.startsWith('Po') && i.cg && L.c.P[PK(d.name, ifn)] && ['P', 'H', 'w'].includes(L.c.P[PK(d.name, ifn)].lacp)) continue;
    if (ifn.startsWith('Po') && !L.c.po[PK(d.name, ifn)]) continue;
    const o = L.c.O[PK(d.name, ifn)]; if (o && o.up && o.mode === 'trunk') continue;
    if (i.acc === v || i.voice === v) out.push(ifn);
  }
  return out;
}
function showVlan(S, a) {
  const d = R(S), L = S.L;
  let ids = Object.keys(d.vlans).map(Number).sort((x, y) => x - y);
  const w = (a[0] || '').toLowerCase();
  if (w && 'id'.startsWith(w)) { const l = parseVlans(a[1]); if (!l) return a[1] ? INV : INC; ids = ids.filter(v => l.includes(v)); if (!ids.length) return `VLAN id ${a[1]} not found in current VLAN database`; }
  else if (w && 'summary'.startsWith(w)) { const n = ids.length; return `Number of existing VLANs                  : ${n}\nNumber of existing VTP VLANs              : ${ids.filter(v => v < 1006).length}\nNumber of existing extended VLANS         : ${ids.filter(v => v >= 1006).length}\n`; }
  const o = ['', 'VLAN Name                             Status    Ports', '---- -------------------------------- --------- -------------------------------'];
  for (const v of ids) {
    const x = d.vlans[v], st = x.unsup ? 'act/unsup' : x.suspended ? 'suspended' : 'active';
    const ps = x.unsup ? [] : vlanPorts(L, d, v); const rows = []; for (let k = 0; k < ps.length; k += 4) rows.push(ps.slice(k, k + 4).join(', '));
    o.push(`${String(v).padEnd(4)} ${x.name.slice(0, 32).padEnd(32)} ${st.padEnd(9)} ${rows[0] || ''}`.trimEnd()); for (const r of rows.slice(1)) o.push(' '.repeat(48) + r);
  }
  if (!w || 'id'.startsWith(w)) {
    o.push('', 'VLAN Type  SAID       MTU   Parent RingNo BridgeNo Stp  BrdgMode Trans1 Trans2', '---- ----- ---------- ----- ------ ------ -------- ---- -------- ------ ------');
    for (const v of ids) { const t = v === 1002 || v === 1004 ? 'fddi ' : v === 1003 ? 'tr   ' : v === 1005 ? 'tbrf ' : 'enet '; o.push(`${String(v).padEnd(4)} ${t} ${String(100000 + v).padEnd(10)} 1500  -      -      -        ${v === 1004 || v === 1005 ? (v === 1004 ? 'ieee' : 'ibm ') : '-   '} -        0      0   `); }
    o.push('', 'Remote SPAN VLANs', '------------------------------------------------------------------------------', '', '', 'Primary Secondary Type              Ports', '------- --------- ----------------- ------------------------------------------');
  }
  return o.join('\n');
}
function showVtp(S) {
  const d = R(S);
  const m = d.vtp.mode[0].toUpperCase() + d.vtp.mode.slice(1);
  const md5 = (hash(JSON.stringify(d.vlans) + d.vtp.rev).toString(16).padStart(8, '0') + hash(d.name).toString(16).padStart(8, '0')).toUpperCase().match(/../g);
  return ['VTP Version capable             : 1 to 3', `VTP version running             : ${d.vtp.ver}`, `VTP Domain Name                 : ${d.vtp.domain}`, 'VTP Pruning Mode                : Disabled', 'VTP Traps Generation            : Disabled', `Device ID                       : ${d.mac}`,
    d.vtp.by ? `Configuration last modified by 10.60.99.${10 + hash(d.vtp.by) % 40} at 1-12-27 08:41:07` : 'Configuration last modified by 0.0.0.0 at 0-0-00 00:00:00', ...(d.vtp.mode === 'server' ? ['Local updater ID is 0.0.0.0 (no valid interface found)'] : []), '',
    'Feature VLAN:', '--------------', `VTP Operating Mode                : ${m}`, 'Maximum VLANs supported locally   : 4096', `Number of existing VLANs          : ${Object.keys(d.vlans).length}`, `Configuration Revision            : ${d.vtp.mode === 'transparent' || d.vtp.mode === 'off' ? 0 : d.vtp.rev}`,
    `MD5 digest                        : 0x${md5.slice(0, 8).join(' 0x')} `, `                                    0x${md5.slice(0, 8).reverse().join(' 0x')} `].join('\n');
}
function showIfStatus(S, a) {
  const d = R(S), L = S.L;
  const errOnly = a[0] && 'err-disabled'.startsWith(a[0].toLowerCase());
  if (errOnly) {
    const o = ['', 'Port         Name               Status       Reason               Err-disabled Vlans'];
    for (const ifn of physIfs(d)) { const i = d.ifs[ifn]; if (i.err) o.push(`${ifn.padEnd(12)} ${i.desc.slice(0, 18).padEnd(18)} err-disabled ${i.err}`); }
    return o.join('\n');
  }
  const o = ['', 'Port         Name               Status       Vlan       Duplex  Speed Type'];
  for (const ifn of ordIfs(d).filter(n => !/^(Vl|Lo)/.test(n))) {
    const i = d.ifs[ifn]; if (ifn.startsWith('Po') && !L.c.po[PK(d.name, ifn)]) continue;
    const [st] = ifState(L, d.name, ifn); const P = L.c.P[PK(d.name, ifn)];
    const o2 = L.c.O[PK(d.name, logical(L, d.name, ifn))]; const vl = !i.sw ? 'routed' : o2 && o2.up && o2.mode === 'trunk' ? 'trunk' : String(i.acc);
    const up = st === 'connected' || st === 'inactive'; const sp = !ifn.startsWith('Te') && !ifn.startsWith('Po') ? String(speedOf(L, d.name, ifn)) : ifn.startsWith('Te') ? '10G' : ifn.startsWith('Po') ? (bwOf(L, d.name, ifn) >= 10000 ? (bwOf(L, d.name, ifn) / 1000) + 'G' : bwOf(L, d.name, ifn) + '') : '1000';
    o.push(`${ifn.padEnd(12)} ${i.desc.slice(0, 18).padEnd(18)} ${st.padEnd(12)} ${vl.padEnd(10)} ${(up ? (isFiber(d, ifn) || ifn.startsWith('Po') ? '  full' : 'a-full') : '  auto').padStart(6)} ${(up ? (isFiber(d, ifn) || i.speed ? sp : 'a-' + sp) : i.speed ? String(i.speed) : 'auto').padStart(6)} ${media(d, ifn, P)}`);
  }
  return o.join('\n');
}
function trunkPorts(L, d) { return ordIfs(d).filter(n => !/^(Vl|Lo)/.test(n)).filter(n => { const o = L.c.O[PK(d.name, n)]; return o && o.up && o.mode === 'trunk'; }); }
function showTrunk(S) {
  const d = R(S), L = S.L;
  const ts = trunkPorts(L, d); if (!ts.length) return '';
  const o = ['', 'Port        Mode             Encapsulation  Status        Native vlan'];
  for (const p of ts) { const i = cfgOf(d, p); o.push(`${p.padEnd(11)} ${(i.mode === 'trunk' ? 'on' : i.mode).padEnd(16)} 802.1q         trunking      ${i.native}`); }
  o.push('', 'Port        Vlans allowed on trunk'); for (const p of ts) o.push(`${p.padEnd(11)} ${cfgOf(d, p).allowed ? fmtVlans(cfgOf(d, p).allowed) : '1-4094'}`);
  o.push('', 'Port        Vlans allowed and active in management domain'); for (const p of ts) o.push(`${p.padEnd(11)} ${L.c.V[PK(d.name, p)].vl.length ? fmtVlans(L.c.V[PK(d.name, p)].vl) : 'none'}`);
  o.push('', 'Port        Vlans in spanning tree forwarding state and not pruned'); for (const p of ts) { const f = L.c.V[PK(d.name, p)].vl.filter(v => vfwd(L, d.name, p, v)); o.push(`${p.padEnd(11)} ${f.length ? fmtVlans(f) : 'none'}`); }
  return o.join('\n');
}
function showSwitchport(S, ifn) {
  const d = R(S), L = S.L, i = d.ifs[ifn]; if (!i || !i.sw || ifn.startsWith('Vl')) return `Name: ${ifn}\nSwitchport: Disabled`;
  const o2 = L.c.O[PK(d.name, logical(L, d.name, ifn))]; const op = !o2 || !o2.up ? 'down' : o2.mode === 'trunk' ? 'trunk' : 'static access';
  const adm = i.mode === 'access' ? 'static access' : i.mode === 'trunk' ? 'trunk' : 'dynamic ' + i.mode;
  const accTxt = `${i.acc} (${vlanOk(d, i.acc) ? vname(d, i.acc) : 'Inactive'})`;
  return [`Name: ${ifn}`, 'Switchport: Enabled', `Administrative Mode: ${adm}`, `Operational Mode: ${op}${o2 && o2.up && !ifn.startsWith('Po') && logical(L, d.name, ifn) !== ifn ? ` (member of bundle ${logical(L, d.name, ifn)})` : ''}`, 'Administrative Trunking Encapsulation: dot1q', `Operational Trunking Encapsulation: ${op === 'trunk' ? 'dot1q' : 'native'}`, `Negotiation of Trunking: ${i.mode === 'access' || i.nonego ? 'Off' : 'On'}`, `Access Mode VLAN: ${accTxt}`, `Trunking Native Mode VLAN: ${i.native} (${vname(d, i.native) || 'Inactive'})`, 'Administrative Native VLAN tagging: enabled', `Voice VLAN: ${i.voice == null ? 'none' : typeof i.voice === 'number' ? `${i.voice} (${vlanOk(d, i.voice) ? vname(d, i.voice) : 'Inactive'})` : i.voice}`,
    'Administrative private-vlan host-association: none ', 'Administrative private-vlan mapping: none ', 'Administrative private-vlan trunk native VLAN: none', 'Administrative private-vlan trunk Native VLAN tagging: enabled', 'Administrative private-vlan trunk encapsulation: dot1q', 'Administrative private-vlan trunk normal VLANs: none', 'Administrative private-vlan trunk associations: none', 'Administrative private-vlan trunk mappings: none', 'Operational private-vlan: none',
    `Trunking VLANs Enabled: ${i.allowed ? fmtVlans(i.allowed) : 'ALL'}`, 'Pruning VLANs Enabled: 2-1001', 'Capture Mode Disabled', 'Capture VLANs Allowed: ALL', '', 'Protected: false', 'Unknown unicast blocked: disabled', 'Unknown multicast blocked: disabled', 'Appliance trust: none'].join('\n');
}
function inStorm(L, dn, ifn) { for (const s of Object.values(L.c.storm)) if (s.ports.some(([x, p]) => x === dn && (p === ifn || physOf(L, x, p).includes(ifn)))) return true; return false; }
function showIfs(S, a) {
  const d = R(S), L = S.L; const w = (a[a.length - 1] || '').toLowerCase();
  if (!a.length) return physIfs(d).filter(n => (ifState(L, d.name, n)[0] === 'connected')).map(n => ifDetail(S, n)).join('\n');
  if (w && 'switchport'.startsWith(w) && a.length > 1) { const ifn = ifArg(a.slice(0, -1)); if (!ifn || !d.ifs[ifn]) return INV; return showSwitchport(S, ifn); }
  if (w && 'trunk'.startsWith(w) && a.length > 1) { const ifn = ifArg(a.slice(0, -1)); if (!ifn || !d.ifs[ifn]) return INV; return showTrunk(S).split('\n').filter(l => !/^\S/.test(l) || l.startsWith(ifn + ' ') || /^Port/.test(l)).join('\n'); }
  if (w && 'etherchannel'.startsWith(w) && w.length > 1 && a.length > 1) { const ifn = ifArg(a.slice(0, -1)); if (!ifn || !d.ifs[ifn]) return INV; return ifEc(S, ifn); }
  if (w === 'mtu') { const ifn = a.length > 1 ? ifArg(a.slice(0, -1)) : null; return a.length > 1 && !ifn ? INV : showIfMtu(S, ifn); }
  if (/^desc/.test(w) && a.length === 1) return showDesc(S);
  if (a.length > 1 && /^err/.test(w) && 'counters'.startsWith(a[a.length - 2].toLowerCase())) return showIfErrors(S);
  if (w && 'counters'.startsWith(w)) return ifCounters(S);
  const ifn = ifArg(a); if (!ifn || !d.ifs[ifn]) return INV;
  return ifDetail(S, ifn);
}
function ifCounters(S) {
  const d = R(S), L = S.L; const o = ['', 'Port              InOctets    InUcastPkts    InMcastPkts    InBcastPkts '];
  for (const ifn of physIfs(d)) { const up = ifState(L, d.name, ifn)[0] === 'connected'; const h = hash(d.name + ifn); const st = inStorm(L, d.name, ifn); o.push(`${ifn.padEnd(14)} ${String(up ? (st ? 98234116720 : 41000000 + h % 9e8) : 0).padStart(12)} ${String(up ? 180000 + h % 9e5 : 0).padStart(14)} ${String(up ? 14000 + h % 9000 : 0).padStart(14)} ${String(up ? (st ? 1532876221 : 2000 + h % 30000) : 0).padStart(14)}`); }
  return o.join('\n');
}
function ifDetail(S, ifn) {
  const d = R(S), L = S.L, i = d.ifs[ifn]; const [st, l1, l2] = ifState(L, d.name, ifn);
  const why = { connected: 'connected', notconnect: 'notconnect', disabled: 'disabled', 'err-disabled': 'err-disabled', suspended: 'suspended', inactive: 'connected' }[st];
  const storm = inStorm(L, d.name, ifn), up = l2 === 'up', h = hash(d.name + ifn);
  const hwTxt = ifn.startsWith('Vl') ? 'Ethernet SVI' : ifn.startsWith('Po') ? 'EtherChannel' : ifn.startsWith('Te') ? 'Ten Gigabit Ethernet' : 'Gigabit Ethernet';
  const bw = ifn.startsWith('Vl') ? 1000000 : bwOf(L, d.name, ifn) * 1000;
  const lo = loadOf(L, d.name, ifn) * 1e6, li = loadOf(L, d.name, ifn, 'in') * 1e6, bg = up ? 18000 + h % 60000 : 0, cap = ifn.startsWith('Vl') ? 1e9 : capOf(L, d.name, ifn) * 1e6, tx = x => Math.max(1, Math.min(255, Math.round(x / cap * 255)));
  const rate = storm ? [812734000, 1587372, 812734000, 1587372] : [li + bg, Math.round(li / 11000) + (up ? 12 : 0), Math.min(cap, lo + bg), Math.round(Math.min(cap, lo) / 11000) + (up ? 18 : 0)], iv = i.li === 300 ? '5 minute' : i.li < 60 ? i.li + ' second' : i.li / 60 + ' minute', dq = drops(L, d.name, ifn);
  const o = [`${longIf(ifn)} is ${l1}, line protocol is ${l2}${!ifn.startsWith('Vl') ? ` (${why})` : ''} `, `  Hardware is ${hwTxt}, address is ${ifMac(d, ifn)} (bia ${ifMac(d, ifn)})`];
  if (i.desc) o.push('  Description: ' + i.desc);
  if (i.ip != null) o.push(`  Internet address is ${n2ip(i.ip)}/${lenOf(i.mask)}`);
  o.push(`  MTU ${ifn.startsWith('Vl') ? d.mtu : portMtu(d, ifn)} bytes, BW ${bw} Kbit/sec, DLY 10 usec, `, `     reliability 255/255, txload ${storm ? 255 : tx(lo)}/255, rxload ${storm ? 255 : tx(li)}/255`);
  o.push('  Encapsulation ARPA, loopback not set');
  { o.push('  Keepalive set (10 sec)'); if (!ifn.startsWith('Vl')) o.push(up ? `  Full-duplex, ${ifn.startsWith('Te') ? '10Gb/s' : speedOf(L, d.name, ifn) + 'Mb/s'}, media type is ${media(d, ifn, true)}` : '  Auto-duplex, Auto-speed, media type is ' + media(d, ifn, L.c.P[PK(d.name, ifn)])); }
  if (ifn.startsWith('Po')) { const stp = L.c.po[PK(d.name, ifn)]; const mem = stp ? Object.keys(stp.mem).filter(m => stp.mem[m] === 'P') : []; o.push(`    Members in this channel: ${mem.join(' ')} `); }
  o.push('  ARP type: ARPA, ARP Timeout 04:00:00', `  Last input ${up ? '00:00:00' : 'never'}, output ${up ? '00:00:00' : 'never'}, output hang never`, '  Last clearing of "show interface" counters never', `  Input queue: ${storm ? '75/2000/1489202/0' : '0/2000/0/0'} (size/max/drops/flushes); Total output drops: ${storm ? 921455870 : dq}`, '  Queueing strategy: fifo', '  Output queue: 0/40 (size/max)',
    `  ${iv} input rate ${rate[0]} bits/sec, ${rate[1]} packets/sec`, `  ${iv} output rate ${rate[2]} bits/sec, ${rate[3]} packets/sec`,
    `     ${up ? 1847422 + h % 9e6 : 0} packets input, ${up ? 512338104 + h % 9e8 : 0} bytes, 0 no buffer`, `     Received ${storm ? 4826253010 : up ? 30212 + h % 9000 : 0} broadcasts (${storm ? 1206563 : up ? 14532 + h % 900 : 0} multicasts)`, `     0 runts, ${giants(L, d.name, ifn)} giants, 0 throttles `, `     ${giants(L, d.name, ifn)} input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored`, `     0 watchdog, ${up ? 14532 + h % 900 : 0} multicast, 0 pause input`, '     0 input packets with dribble condition detected',
    `     ${up ? 3210983 + h % 9e6 : 0} packets output, ${up ? 1938456200 + h % 9e8 : 0} bytes, 0 underruns`, `     Output ${storm ? 4826251996 : up ? 186 + h % 400 : 0} broadcasts (0 multicasts)`, '     0 output errors, 0 collisions, 1 interface resets', '     0 unknown protocol drops', '     0 babbles, 0 late collision, 0 deferred', '     0 lost carrier, 0 no carrier, 0 pause output', '     0 output buffer failures, 0 output buffers swapped out');
  return o.join('\n');
}
function showIpBrief(S) {
  const d = R(S), L = S.L; const o = ['Interface              IP-Address      OK? Method Status                Protocol'];
  const list = [...ordIfs(d).filter(n => n.startsWith('Vl')), 'Gi0/0', ...ordIfs(d).filter(n => !/^(Vl|Lo)/.test(n) && !(n.startsWith('Po') && !L.c.po[PK(d.name, n)]))];
  for (const ifn of list) {
    if (ifn === 'Gi0/0') { o.push('GigabitEthernet0/0     unassigned      YES unset  administratively down down    '); continue; }
    const i = d.ifs[ifn], [, l1, l2] = ifState(L, d.name, ifn);
    o.push(`${longIf(ifn).padEnd(22)} ${(i.ip != null ? n2ip(i.ip) : 'unassigned').padEnd(15)} YES ${(i.ip != null ? 'manual' : 'unset ').padEnd(6)} ${l1.padEnd(21)} ${l2.padEnd(8)}`);
  }
  return o.join('\n');
}
const ROUTE_CODES = 'Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP\n       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area \n       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2\n       E1 - OSPF external type 1, E2 - OSPF external type 2, m - OMP\n       n - NAT, Ni - NAT inside, No - NAT outside, Nd - NAT DIA\n       i - IS-IS, su - IS-IS summary, L1 - IS-IS level-1, L2 - IS-IS level-2\n       ia - IS-IS inter area, * - candidate default, U - per-user static route\n       H - NHRP, G - NHRP registered, g - NHRP registration summary\n       o - ODR, P - periodic downloaded static route, l - LISP\n       a - application route\n       + - replicated route, % - next hop override, p - overrides from PfR\n       & - replicated local route overrides by connected\n';
function showRoute(S, a = []) {
  const d = R(S), L = S.L;
  if (/^sum/i.test(a[0] || '')) { const n = l3ifs(L, d.name).filter(x => x.ip != null).length, s = d.routes.length; return ['IP routing table name is default (0x0)', 'IP routing table maximum-paths is 32', 'Route Source    Networks    Subnets     Replicates  Overhead    Memory (bytes)', `connected       0           ${String(2 * n).padEnd(12)}0           ${String(192 * n).padEnd(12)}${624 * n}`, `static          0           ${String(s).padEnd(12)}0           ${String(96 * s).padEnd(12)}${312 * s}`, `Total           0           ${String(2 * n + s).padEnd(12)}0           ${String(192 * n + 96 * s).padEnd(12)}${624 * n + 312 * s}`].join('\n'); }
  if (!d.routing) return `Default gateway is ${d.dgw != null ? n2ip(d.dgw) : 'not set'}\n\nHost               Gateway           Last Use    Total Uses  Interface\nICMP redirect cache is empty`;
  const ifs = l3ifs(L, d.name); const rows = [];
  for (const x of ifs) { if (x.ip == null) continue; const net = (x.ip & x.mask) >>> 0; rows.push({ n: net, l: lenOf(x.mask), t: `C        ${n2ip(net)}/${lenOf(x.mask)} is directly connected, ${longIf(x.ifn)}` }); rows.push({ n: x.ip, l: 32, t: `L        ${n2ip(x.ip)}/32 is directly connected, ${longIf(x.ifn)}` }); }
  const def = d.routes.find(r => r.mask === 0);
  for (const r of d.routes) { if (!ifs.some(x => sameNet(r.nh, x.ip, x.mask))) continue; rows.push({ n: r.net, l: lenOf(r.mask), t: `S${r.mask === 0 ? '*' : ' '}       ${n2ip(r.net)}/${lenOf(r.mask)} [1/0] via ${n2ip(r.nh)}` }); }
  rows.sort((a, b) => a.n - b.n || a.l - b.l);
  const top = rows.filter(r => r.l === 0).map(r => r.t.replace(/^S\*\s+/, 'S*    ')); const rest = rows.filter(r => r.l > 0);
  const o = [ROUTE_CODES, def && ifs.some(x => sameNet(def.nh, x.ip, x.mask)) ? `Gateway of last resort is ${n2ip(def.nh)} to network 0.0.0.0` : 'Gateway of last resort is not set', '', ...top];
  const byMaj = {}; for (const r of rest) (byMaj[r.n >>> 24] ||= []).push(r);
  for (const [maj, l] of Object.entries(byMaj)) { const masks = new Set(l.map(r => r.l)); o.push(`      ${maj}.0.0.0/8 is variably subnetted, ${l.length} subnets, ${masks.size} masks`); for (const r of l) o.push(r.t); }
  return o.join('\n');
}

// ---------------------------------------------------------------- spanning tree
const PROTO = { 'rapid-pvst': 'rstp', pvst: 'ieee', mst: 'mstp' };
const INCTXT = { ROOT: 'Root Inconsistent', PVID: 'Port VLAN ID Mismatch', TYPE: 'Port Type Inconsistent', LOOP: 'Loop Inconsistent', PVST: 'PVST Sim. Inconsistent' };
const linkType = (d, lp) => { const t = cfgOf(d, lp).stp.link; return t === 'shared' ? 'Shr' : 'P2p'; };
// un pont Rapid PVST+ ou MST signale un voisin resté en 802.1D par Peer(STP) ou Bound(PVST)
function stpType(L, d, lp, x) {
  const o = L.c.O[PK(d.name, lp)], pd = o && o.peer && L.D[o.peer.d], bnd = L.c.bnd[PK(d.name, lp)];
  const old = !bnd && d.stp.mode === 'rapid-pvst' && pd && pd.kind === 'sw' && pd.stp.mode === 'pvst';
  return linkType(d, lp) + (x.edge ? ' Edge' : '') + (x.disp ? ' Dispute' : '') + (old ? ' Peer(STP)' : '') + (bnd ? ` Bound(${bnd})` : '') + (x.inc ? ` *${x.inc}_Inc` : '');
}
function stpLine(L, d, lp, x, w) {
  return `${lp.padEnd(w)} ${x.role} ${x.sts}${x.inc ? '*' : ' '}${String(x.cost).padEnd(9)} ${pidTxt(x.pid).padEnd(8)} ${stpType(L, d, lp, x)} `;
}
const pidTxt = p => { const [a, b] = p.split('.'); return `${+a}.${+b}`; };
function treeVlans(d, key) {
  if (key[0] === 'v') return [+key.slice(1)];
  const i = +key.slice(1); if (i) return d.stp.mst.map[i] || [];
  const used = new Set(); Object.entries(d.stp.mst.map).forEach(([k, l]) => { if (+k) l.forEach(v => used.add(v)); }); return ALLV.filter(v => !used.has(v));
}
function pvstBlock(S, key, title) {
  const d = R(S), L = S.L, t = L.c.stp[d.name][key]; if (!t) return null;
  const mine = bidPrio(t.bid), isRoot = t.root === t.bid;
  const rp = t.rp;
  const o = [title, `  Spanning tree enabled protocol ${PROTO[d.stp.mode]}`, `  Root ID    Priority    ${bidPrio(t.root)}`, `             Address     ${bidMac(t.root)}`];
  if (isRoot) o.push('             This bridge is the root');
  else o.push(`             Cost        ${t.cost}`, `             Port        ${portNum(d, rp)} (${longIf(rp)})`);
  { const r = rootTm(L, d.name, key); o.push(`             Hello Time  ${String(r.h).padStart(2)} sec  Max Age ${r.m} sec  Forward Delay ${r.f} sec`); } const ot = ownTm(d, key); o.push('', `  Bridge ID  Priority    ${mine}  (priority ${mine - mine % 4096} sys-id-ext ${mine % 4096})`, `             Address     ${d.mac}`, `             Hello Time  ${String(ot.h).padStart(2)} sec  Max Age ${ot.m} sec  Forward Delay ${ot.f} sec`, `             Aging Time  ${agingOf(d, +key.slice(1))} sec`, '');
  o.push('Interface           Role Sts Cost      Prio.Nbr Type', '------------------- ---- --- --------- -------- --------------------------------');
  for (const lp of Object.keys(t.ports).sort(ifSort)) o.push(stpLine(L, d, lp, t.ports[lp], 19));
  return o.join('\n');
}
const sysTxt = b => { const p = bidPrio(b); return `priority      ${p} (${p - p % 4096} sysid ${p % 4096})`; };
function mstBlock(S, inst) {
  const d = R(S), L = S.L, t = L.c.stp[d.name]['m' + inst]; if (!t) return null;
  const isRoot = t.root === t.bid;
  const o = ['', `##### MST${inst}    vlans mapped:   ${fmtVlans(treeVlans(d, 'm' + inst))}`, `Bridge        address ${d.mac}  ${sysTxt(t.bid)}`];
  if (isRoot) o.push(`Root          this switch for ${inst ? 'MST' + inst : 'the CIST'}`);
  else if (inst) o.push(`Root          address ${bidMac(t.root)}  ${sysTxt(t.root)}`, `              port    ${(t.rp || '').padEnd(16)}cost          ${String(t.int).padEnd(10)}rem hops ${remHops(L, d.name, 'm' + inst)}`);
  else {
    o.push(`Root          address ${bidMac(t.root)}  ${sysTxt(t.root)}`, `              port    ${(t.rp || '').padEnd(16)}path cost     ${t.cost}`);
    if (t.rr === t.bid) o.push('Regional Root this switch');
    else o.push(`Regional Root address ${bidMac(t.rr)}  ${sysTxt(t.rr)}`, `                                      internal cost ${String(t.int).padEnd(10)}rem hops ${remHops(L, d.name, 'm0')}`);
  }
  if (!inst) o.push('Operational   hello time 2 , forward delay 15, max age 20, txholdcount 6 ', `Configured    hello time 2 , forward delay 15, max age 20, max hops    ${d.stp.hops}`);
  o.push('', 'Interface        Role Sts Cost      Prio.Nbr Type', '---------------- ---- --- --------- -------- --------------------------------');
  for (const lp of Object.keys(t.ports).sort(ifSort)) o.push(stpLine(L, d, lp, t.ports[lp], 16));
  return o.join('\n');
}
// configuration de région ; l'empreinte résume la table VLAN/instance (la table par défaut donne l'empreinte publiée par Cisco)
function mstShow(mst, title, digest) {
  const used = new Set(); Object.entries(mst.map).forEach(([i, l]) => { if (+i) l.forEach(v => used.add(v)); });
  const live = Object.entries(mst.map).filter(([i, l]) => +i && l.length).sort((x, y) => +x[0] - +y[0]);
  const rows = [['0', fmtVlans(ALLV.filter(v => !used.has(v)))], ...live.map(([i, l]) => [i, fmtVlans(l)])];
  const dg = live.length ? [1, 2, 3, 4].map(k => hash(k + JSON.stringify(live)).toString(16).padStart(8, '0')).join('').toUpperCase() : 'AC36177F50283CD4B83821D8AB26DE62';
  return [title, `Name      [${mst.name}]`, `Revision  ${mst.rev}     Instances configured ${rows.length}`, ...(digest ? [`Digest          0x${dg}`, `Pre-std Digest  0x${[5, 6, 7, 8].map(k => hash(k + JSON.stringify(live)).toString(16).padStart(8, '0')).join('').toUpperCase()}`] : ['', 'Instance  Vlans mapped', '--------  ---------------------------------------------------------------------', ...rows.map(([i, l]) => i.padEnd(10) + l), '-------------------------------------------------------------------------------'])].filter(x => x != null).join('\n');
}
const ago = s => { s = Math.max(0, Math.floor(s)); return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map(two).join(':'); };
function stpPortDetail(S, key, lp) {
  const d = R(S), L = S.L, t = L.c.stp[d.name][key], x = t.ports[lp], i = cfgOf(d, lp); const [pp, pn] = pidTxt(x.pid).split('.');
  const role = { Root: 'root', Desg: 'designated', Altn: 'alternate', Back: 'backup', Mstr: 'master' }[x.role], st = { FWD: 'forwarding', BLK: 'blocking', LIS: 'listening', LRN: 'learning', BKN: 'broken' }[x.sts];
  const f = x.from && x.role !== 'Desg' ? x.from : { bid: t.bid, pid: x.pid, cost: t.cost }; const pm = b => { const p = bidPrio(b); return `priority ${p}, address ${bidMac(b)}`; }; const h = hash(d.name + lp);
  const o = [` Port ${pn} (${longIf(lp)}) of ${stpName(key)} is ${role} ${x.inc ? 'broken  (' + INCTXT[x.inc] + ')' : st} `, `   Port path cost ${x.cost}, Port priority ${pp}, Port Identifier ${pp}.${pn}.`, `   Designated root has ${pm(t.root)}`, `   Designated bridge has ${pm(f.bid)}`, `   Designated port id is ${pidTxt(f.pid)}, designated path cost ${f.cost}`, `   Timers: message age ${x.role === 'Desg' ? 0 : 16}, forward delay 0, hold 0`, '   Number of transitions to forwarding state: 1'];
  if (x.edge) o.push('   The port is in the portfast mode'); o.push(`   Link type is ${i.stp.link === 'shared' ? 'shared' : 'point-to-point'}${i.stp.link ? '' : ' by default'}`);
  if (x.bg) o.push(`   Bpdu guard is enabled${i.stp.bg === 'enable' ? '' : ' by default'}`); if (x.filt) o.push('   Bpdu filter is enabled internally'); if (i.stp.guard === 'root') o.push('   Root guard is enabled on the port'); if (x.lgOn) o.push(`   Loop guard is enabled ${i.stp.guard === 'loop' ? 'on the port' : 'by default on the port'}`);
  o.push(`   BPDU: sent ${x.filt ? 0 : x.role === 'Desg' ? 18000 + h % 9000 : 2 + h % 20}, received ${!x.heard ? 0 : x.role === 'Desg' && !x.inc ? 1 + h % 9 : 17000 + h % 9000}`); return o.join('\n');
}
const stpName = k => (k[0] === 'm' ? 'MST' : 'VLAN') + pad4(k.slice(1));
function stpDetail(S, key) {
  const d = R(S), L = S.L, t = L.c.stp[d.name][key], p = bidPrio(t.bid), tc = L.st.tc[d.name + '|' + key], isRoot = t.root === t.bid;
  const o = ['', ` ${stpName(key)} is executing the ${{ 'rapid-pvst': 'rstp', pvst: 'ieee', mst: 'mstp' }[d.stp.mode]} compatible Spanning Tree protocol`, `  Bridge Identifier has priority ${p - p % 4096}, sysid ${p % 4096}, address ${d.mac}`, (ot => `  Configured hello time ${ot.h}, max age ${ot.m}, forward delay ${ot.f}, transmit hold-count 6`)(ownTm(d, key))];
  if (isRoot) o.push('  We are the root of the spanning tree'); else o.push(`  Current root has priority ${bidPrio(t.root)}, address ${bidMac(t.root)}`, `  Root port is ${portNum(d, t.rp)} (${longIf(t.rp)}), cost of root path is ${t.cost}`);
  o.push('  Topology change flag not set, detected flag not set', `  Number of topology changes ${tc ? tc.n : 0} last change occurred ${tc ? ago(L.t - tc.t) : '3d04h'} ago`); if (tc) o.push(`          from ${longIf(tc.from)}`);
  o.push('  Times:  hold 1, topology change 35, notification 2', (r => `          hello ${r.h}, max age ${r.m}, forward delay ${r.f} `)(rootTm(L, d.name, key)), `  Timers: hello 0, topology change 0, notification 0, aging ${agingOf(d, +key.slice(1))}`, '');
  return o.concat(Object.keys(t.ports).sort(ifSort).map(lp => stpPortDetail(S, key, lp) + '\n')).join('\n');
}
function showStp(S, a) {
  const d = R(S), L = S.L;
  const trees = L.c.stp[d.name] || {}; const w = (a[0] || '').toLowerCase(); const mst = d.stp.mode === 'mst';
  const keys = Object.keys(trees).filter(k => mst ? k[0] === 'm' : k[0] === 'v').sort((x, y) => +x.slice(1) - +y.slice(1));
  const tname = stpName, det = a.length > 1 && /^de/i.test(a[a.length - 1]);
  if (w && w.length > 1 && 'detail'.startsWith(w)) return keys.map(k => stpDetail(S, k)).join('\n');
  if (!w) { if (!keys.length) return 'No spanning tree instance exists.'; return keys.map(k => pvstBlock(S, k, '\n' + tname(k))).join('\n'); }
  if ('vlan'.startsWith(w)) {
    const l = parseVlans(a[1]); if (!l) return a[1] ? INV : INC;
    if (mst) { const ks = [...new Set(l.map(v => 'm' + mstInst(d, v)))].filter(k => trees[k]); return ks.length ? ks.map(k => det ? stpDetail(S, k) : pvstBlock(S, k, '\n' + tname(k))).join('\n') : 'No spanning tree instance exists.'; }
    const ks = l.map(v => 'v' + v).filter(k => trees[k]); return ks.length ? ks.map(k => det ? stpDetail(S, k) : pvstBlock(S, k, '\n' + tname(k))).join('\n') : 'No spanning tree instance exists.';
  }
  if ('mst'.startsWith(w) && w.length > 1) {
    if (!mst) return '% Switch is not in mst mode';
    if (a[1] && 'configuration'.startsWith(a[1].toLowerCase())) return mstShow(d.stp.mst, '', /^dig/i.test(a[2] || ''));
    if (a[1] && 'interface'.startsWith(a[1].toLowerCase())) return mstIf(S, ifArg(a.slice(2)));
    const l = a[1] && !det ? parseVlans(a[1], 0, 4094) : a[2] ? parseVlans(a[1], 0, 4094) : keys.map(k => +k.slice(1)); if (!l) return INV;
    return l.map(i => mstBlock(S, i)).filter(Boolean).join('\n') || '% Invalid MST instance';
  }
  if ('summary'.startsWith(w)) {
    const roots = keys.filter(k => trees[k].root === trees[k].bid).map(tname);
    const o = [`Switch is in ${d.stp.mode} mode`, `Root bridge for: ${roots.length ? roots.join(', ') : 'none'}`, 'Extended system ID                      is enabled', `Portfast Default                        is ${d.stp.pfDef ? 'enabled' : 'disabled'}`, `Portfast Edge BPDU Guard Default        is ${d.stp.bgDef ? 'enabled' : 'disabled'}`, `Portfast Edge BPDU Filter Default       is ${d.stp.bfDef ? 'enabled' : 'disabled'}`, `Loopguard Default                       is ${d.stp.lgDef ? 'enabled' : 'disabled'}`, `PVST Simulation Default                 is ${d.stp.sim ? 'enabled' : 'disabled'}${mst ? '' : ' but inactive in ' + d.stp.mode + ' mode'}`, `Bridge Assurance                        is enabled${mst ? '' : ' but inactive in ' + d.stp.mode + ' mode'}`, `EtherChannel misconfig guard            is ${d.ecg ? 'enabled' : 'disabled'}`, `Configured Pathcost method used is ${mst ? 'long' : d.stp.pcm}`, 'UplinkFast                              is disabled', 'BackboneFast                            is disabled', '', 'Name                   Blocking Listening Learning Forwarding STP Active', '---------------------- -------- --------- -------- ---------- ----------'];
    let T = [0, 0, 0, 0, 0];
    for (const k of keys) { const ps = Object.values(trees[k].ports); const b = ps.filter(x => x.sts === 'BLK' || x.sts === 'BKN').length, li = ps.filter(x => x.sts === 'LIS').length, le = ps.filter(x => x.sts === 'LRN').length, f = ps.filter(x => x.sts === 'FWD').length; T = [T[0] + b, T[1] + li, T[2] + le, T[3] + f, T[4] + ps.length]; o.push(`${tname(k).padEnd(22)} ${String(b).padStart(8)} ${String(li).padStart(9)} ${String(le).padStart(8)} ${String(f).padStart(10)} ${String(ps.length).padStart(10)}`); }
    o.push('---------------------- -------- --------- -------- ---------- ----------', `${(keys.length + (mst ? ' msts' : ' vlans')).padEnd(22)} ${String(T[0]).padStart(8)} ${String(T[1]).padStart(9)} ${String(T[2]).padStart(8)} ${String(T[3]).padStart(10)} ${String(T[4]).padStart(10)}`);
    return o.join('\n');
  }
  if ('bridge'.startsWith(w) && w.length > 1) {
    const o = ['', '                                                   Hello  Max  Fwd', `${mst ? 'MST Instance    ' : 'Vlan            '}                 Bridge ID              Time  Age  Dly  Protocol`, '---------------- --------------------------------- -----  ---  ---  --------'];
    for (const k of keys) { const p = bidPrio(trees[k].bid), t = ownTm(d, k); o.push(`${tname(k).padEnd(16)} ${(`${p} (${String(p - p % 4096).padStart(5)},${String(p % 4096).padStart(4)}) ${d.mac}`).padEnd(33)} ${String(t.h).padStart(5)} ${String(t.m).padStart(4)} ${String(t.f).padStart(4)}  ${PROTO[d.stp.mode]}`); }
    return o.join('\n');
  }
  if ('root'.startsWith(w)) {
    const o = ['', '                                        Root    Hello Max Fwd', `${mst ? 'MST Instance    ' : 'Vlan            '}       Root ID          Cost    Time  Age Dly  Root Port`, '---------------- -------------------- --------- ----- --- ---  ------------'];
    for (const k of keys) { const t = trees[k], r = rootTm(L, d.name, k); o.push(`${tname(k).padEnd(16)} ${(bidPrio(t.root) + ' ' + bidMac(t.root)).padEnd(20)} ${String(t.cost).padStart(9)} ${String(r.h).padStart(5)} ${String(r.m).padStart(3)} ${String(r.f).padStart(3)}  ${t.rp ? t.rp.padEnd(16) : ''}`); }
    return o.join('\n');
  }
  if ('blockedports'.startsWith(w) && w.length > 1) {
    const o = ['', 'Name                 Blocked Interfaces List', '-------------------- ------------------------------------']; let n = 0;
    for (const k of keys) { const b = Object.keys(trees[k].ports).filter(lp => ['BLK', 'BKN'].includes(trees[k].ports[lp].sts)).sort(ifSort); if (b.length) { n += b.length; o.push(`${tname(k).padEnd(20)} ${b.join(', ')}`); } }
    o.push('', `Number of blocked ports (segments) in the system : ${n}`); return o.join('\n');
  }
  if ('inconsistentports'.startsWith(w)) {
    const o = ['', 'Name                 Interface                Inconsistency', '-------------------- ------------------------ ------------------']; let n = 0;
    for (const k of keys) for (const lp of Object.keys(trees[k].ports).sort(ifSort)) { const x = trees[k].ports[lp]; if (x.inc) { n++; o.push(`${tname(k).padEnd(20)} ${longIf(lp).padEnd(24)} ${INCTXT[x.inc]}`); } }
    o.push('', `Number of inconsistent ports (segments) in the system : ${n}`); return o.join('\n');
  }
  if ('interface'.startsWith(w)) {
    const ifn = ifArg(a.slice(1).filter(x => !/^det/i.test(x))); if (!ifn || !d.ifs[ifn]) return INV; const lp = logical(L, d.name, ifn);
    const rows = keys.filter(k => trees[k].ports[lp]); if (det && rows.length) return rows.map(k => stpPortDetail(S, k, lp)).join('\n\n'); if (!rows.length) return 'no spanning tree info available for ' + longIf(ifn);
    const o = [`${mst ? 'Mst Instance' : 'Vlan'}`.padEnd(19) + ' Role Sts Cost      Prio.Nbr Type', '------------------- ---- --- --------- -------- --------------------------------'];
    for (const k of rows) o.push(stpLine(L, d, lp, trees[k].ports[lp], 19).replace(/^\S+\s*/, tname(k).padEnd(20)));
    return o.join('\n');
  }
  return INV;
}
function mstIf(S, ifn) {
  const d = R(S), L = S.L; if (!ifn || !d.ifs[ifn]) return INV; const lp = logical(L, d.name, ifn), i = cfgOf(d, lp), trees = L.c.stp[d.name];
  const ks = Object.keys(trees).filter(k => k[0] === 'm' && trees[k].ports[lp]).sort((a, b) => +a.slice(1) - +b.slice(1)); if (!ks.length) return `no spanning tree info available for ${longIf(ifn)}`;
  const x = trees[ks[0]].ports[lp], b = L.c.bnd[PK(d.name, lp)];
  const o = ['', `${longIf(lp)} of MST0 is ${{ Root: 'root', Desg: 'designated', Altn: 'alternate', Back: 'backup' }[x.role]} ${x.inc ? 'broken (' + INCTXT[x.inc] + ')' : x.sts === 'FWD' ? 'forwarding' : 'blocking'} `, `Edge port: ${(x.edge ? 'edge' : 'no').padEnd(13)} (${(i.stp.pf ? 'enable' : 'default')})        port guard : ${(i.stp.guard || 'none').padEnd(11)} (${i.stp.guard ? 'enable' : 'default'})`, `Link type: ${(i.stp.link === 'shared' ? 'shared' : 'point-to-point').padEnd(14)} (${i.stp.link ? 'manual' : 'auto'})           bpdu filter: ${(i.stp.bf || 'disable').padEnd(11)} (${i.stp.bf ? 'enable' : 'default'})`, `Boundary : ${(b ? `boundary (${b})` : 'internal').padEnd(14)}                  bpdu guard : ${(x.bg ? 'enable' : 'disable').padEnd(11)} (${i.stp.bg ? 'enable' : 'default'})`, `Bpdus sent ${100 + hash(lp) % 900}, received ${x.heard ? 90 + hash(lp + 'r') % 900 : 0}`, '', 'Instance Role Sts Cost      Prio.Nbr Vlans mapped', '-------- ---- --- --------- -------- -------------------------------'];
  for (const k of ks) { const p = trees[k].ports[lp]; o.push(`${k.slice(1).padEnd(8)} ${p.role} ${p.sts}${p.inc ? '*' : ' '}${String(p.cost).padEnd(9)} ${pidTxt(p.pid).padEnd(8)} ${fmtVlans(treeVlans(d, k))}`); }
  return o.join('\n');
}
// ---------------------------------------------------------------- DTP
function showDtp(S, a) {
  const d = R(S), L = S.L; const w = (a[0] || '').toLowerCase();
  if (!w) return ['Global DTP information', '        Sending DTP Hello packets every 30 seconds', '        Dynamic Trunk timeout is 300 seconds', `        ${physIfs(d).filter(n => dtpSends(d.ifs[n])).length} interfaces using DTP`].join('\n');
  const ifn = ifArg('interface'.startsWith(w) ? a.slice(1) : a); if (!ifn || !d.ifs[ifn]) return a.length > 1 || !'interface'.startsWith(w) ? INV : INC;
  const i = d.ifs[ifn], o = L.c.O[PK(d.name, logical(L, d.name, ifn))], up = o && o.up, trunk = up && o.mode === 'trunk', P = L.c.P[PK(d.name, ifn)], pd = P && P.up && L.D[P.peer.d], sends = dtpSends(i);
  const nb = pd && pd.kind === 'sw' && dtpSends(pd.ifs[P.peer.p]), mis = nb && domMis(d, pd), h = hash(d.name + ifn);
  const adm = i.mode === 'access' ? 'OFF' : i.mode === 'trunk' ? (i.nonego ? 'NONEGOTIATE' : 'ON') : i.mode.toUpperCase(), op = trunk ? 'TRUNK' : 'ACCESS';
  return [`DTP information for ${longIf(ifn)}:`, `  TOS/TAS/TNS:                              ${op}/${adm}/${op}`, `  TOT/TAT/TNT:                              ${trunk ? '802.1Q/802.1Q/802.1Q' : 'NATIVE/802.1Q/802.1Q'}`, `  Neighbor address 1:                       ${nb && sends ? macHex(ifMac(pd, P.peer.p)).toUpperCase() : '000000000000'}`, '  Neighbor address 2:                       000000000000', `  Hello timer expiration (sec/state):       ${sends && up ? 1 + h % 29 + '/RUNNING' : 'never/STOPPED'}`, `  Access timer expiration (sec/state):      ${trunk && nb && sends && !mis ? 271 + h % 28 + '/RUNNING' : 'never/STOPPED'}`, '  Negotiation timer expiration (sec/state): never/STOPPED', '  Multidrop timer expiration (sec/state):   never/STOPPED', `  FSM state:                                ${!up ? 'S1:OFF' : trunk ? 'S6:TRUNK' : 'S2:ACCESS'}`, '  # times multi & trunk                     0', `  Enabled:                                  ${sends ? 'yes' : 'no'}`, '  In STP:                                   no', '', '  Statistics', '  ----------', `  ${nb && sends ? 40 + h % 60 : 0} packets received (${nb && sends && !mis ? 40 + h % 60 : 0} good)`, `  ${mis && sends ? 40 + h % 60 : 0} packets dropped`, `      0 nonegotiate, 0 bad version, ${mis && sends ? 40 + h % 60 : 0} domain mismatches, `, '      0 bad TLVs, 0 bad TAS, 0 bad TAT, 0 bad TOT, 0 other', `  ${sends && up ? 80 + h % 90 : 0} packets output (${sends && up ? 80 + h % 90 : 0} good)`, '      0 native, 0 software encap isl, 0 isl hardware native', '  0 output errors', '  0 trunk timeouts', `  ${1 + h % 3} link ups, last link up on ${dayOf(L)}, 06:12:41`, `  ${h % 3} link downs, last link down on ${dayOf(L)}, 06:12:38`].join('\n');
}
// ---------------------------------------------------------------- EtherChannel, LACP, PAgP
function ecSummary(S, only) {
  const d = R(S), L = S.L;
  const pos = Object.keys(L.c.po).filter(k => k.startsWith(d.name + '|')).map(k => k.split('|')[1]).filter(p => !only || p === 'Po' + only).sort(ifSort);
  const o = ['Flags:  D - down        P - bundled in port-channel', '        I - stand-alone s - suspended', '        H - Hot-standby (LACP only)', '        R - Layer3      S - Layer2', '        U - in use      f - failed to allocate aggregator', '', '        M - not in use, minimum links not met', '        u - unsuitable for bundling', '        w - waiting to be aggregated', '        d - default port', '', '        A - formed by Auto LAG', '', '', `Number of channel-groups in use: ${pos.length}`, `Number of aggregators:           ${pos.length}`, '', 'Group  Port-channel  Protocol    Ports', '------+-------------+-----------+-----------------------------------------------'];
  for (const po of pos) {
    const st = L.c.po[PK(d.name, po)], i = d.ifs[po]; const anyM = Object.keys(st.mem)[0]; const m = d.ifs[anyM].cg.mode;
    const proto = /active|passive/.test(m) ? 'LACP' : /desirable|auto/.test(m) ? 'PAgP' : '-';
    const fl = (i && !i.sw ? 'R' : 'S') + (st.min ? 'M' : st.up && !(i && i.shut) ? 'U' : 'D');
    const mem = Object.keys(st.mem).sort(ifSort).map(x => `${x}(${d.ifs[x].err ? 'D' : st.mem[x]})`);
    o.push(`${po.slice(2).padEnd(6)} ${(po + '(' + fl + ')').padEnd(13)}   ${proto.padEnd(11)} ${mem.map(x => x.padEnd(15)).join(' ')}`.trimEnd());
  }
  return o.join('\n');
}
const EC_ST = { P: 'Mstr Assoc In-Bndl', H: 'Assoc Hot-stdby', s: 'Assoc Not-in-Bndl', I: 'Mstr Not-in-Bndl', D: 'Down Not-in-Bndl', w: 'Assoc Not-in-Bndl' };
const groupsOf = (d, only) => { const g = {}; for (const n of physIfs(d)) if (d.ifs[n].cg && (!only || d.ifs[n].cg.id === +only)) (g[d.ifs[n].cg.id] ||= []).push(n); return Object.entries(g); };
function ecPo(S, g) {
  const d = R(S), L = S.L, po = 'Po' + g, st = L.c.po[PK(d.name, po)]; if (!st) return ''; const act = Object.keys(st.mem).filter(m => st.mem[m] === 'P').sort(ifSort), hot = Object.keys(st.mem).filter(m => st.mem[m] === 'H').sort(ifSort);
  const pr = protoOf(d.ifs[st.mem0[0]].cg.mode);
  return [`Port-channel: ${po}${pr === 'LACP' ? '    (Primary Aggregator)' : ''}`, '', '------------', '', `Age of the Port-channel   = 0d:01h:${two(10 + hash(d.name + po) % 45)}m:07s`, `Logical slot/port   = 9/${g}          Number of ports = ${act.length}`, ...(pr === 'LACP' ? [`HotStandBy port = ${hot[0] || 'null'} `] : ['GC                  = 0x00000000      HotStandBy port = null']), `Port state          = Port-channel ${st.up ? 'Ag-Inuse' : 'Ag-Not-Inuse'} `, `Protocol            =   ${pr === 'on' ? ' -  ' : pr}`, 'Port security       = Disabled', ...(pr === 'LACP' ? ['Fast-switchover     = disabled', 'Fast-switchover Dampening = disabled'] : []), '', 'Ports in the Port-channel: ', '', 'Index   Load   Port     EC state        No of bits', '------+------+------+------------------+-----------', ...act.map((m, k) => `  ${String(k).padEnd(5)} 00     ${m.padEnd(8)} ${{ active: 'Active', passive: 'Passive', on: 'On', desirable: 'Desirable-Sl', auto: 'Automatic-Sl' }[d.ifs[m].cg.mode].padEnd(18)} 0`), '', `Time since last port bundled:    0d:00h:${two(5 + hash(po) % 40)}m:51s    ${act[act.length - 1] || ''}`, ''].join('\n');
}
function ecPort(S, ifn) {
  const d = R(S), L = S.L, i = d.ifs[ifn], po = 'Po' + i.cg.id, st = L.c.po[PK(d.name, po)], fl = st.mem[ifn], pr = protoOf(i.cg.mode), P = L.c.P[PK(d.name, ifn)];
  const o = [`Port: ${ifn}`, '------------', '', `Port state    = ${P && P.up ? 'Up' : ''} ${EC_ST[fl]} `, `Channel group = ${i.cg.id}           Mode = ${(i.cg.mode[0].toUpperCase() + i.cg.mode.slice(1) + (pr === 'PAgP' && i.silent ? '-Sl' : '')).padEnd(16)} Gcchange = -`, `Port-channel  = ${(fl === 'P' ? po : 'null').padEnd(11)} GC   =   -             Pseudo port-channel = ${po}`, `Port index    = 0           Load = 0x00            Protocol =   ${pr === 'on' ? ' -' : pr}`, ''];
  const why = st.reason[ifn]; if (fl === 's' || fl === 'I') o.push(`Probable reason: ${why ? why[1] : `no ${pr} partner detected on ${ifn}`}`, '');
  return o.join('\n');
}
const ifEc = (S, ifn) => { const d = R(S); if (ifn.startsWith('Po')) return ecPo(S, ifn.slice(2)); return d.ifs[ifn].cg ? ecPort(S, ifn) : ''; };
function showEc(S, a) {
  const d = R(S); let g = null; const t = a.map(x => x.toLowerCase()); if (/^\d+$/.test(t[0] || '')) g = +t.shift(); const w = t[0] || 'brief';
  if ('summary'.startsWith(w)) return ecSummary(S, g);
  if ('load-balance'.startsWith(w)) return showLb(S);
  const k = ['detail', 'port-channel', 'port', 'protocol', 'brief'].find(x => x === w) || ['detail', 'port-channel', 'protocol', 'brief'].find(x => x.startsWith(w)); if (!k) return INV;
  const o = ['                Channel-group listing: ', '                ----------------------', ''];
  for (const [id, mem] of groupsOf(d, g)) {
    const pr = protoOf(d.ifs[mem[0]].cg.mode);
    o.push(`Group: ${id} `, '----------'); if (k === 'protocol' || k === 'detail' || k === 'brief') o.push(`${k === 'protocol' ? '' : `Group state = ${(d.ifs['Po' + id] || {}).sw === false ? 'L3' : 'L2'} \nPorts: ` + mem.length + '   Maxports = ' + (pr === 'LACP' ? 16 : 8) + '\nPort-channels: 1 Max Port-channels = ' + (pr === 'LACP' ? 16 : 1) + '\n'}Protocol:  ${pr === 'on' ? ' -  (Mode ON)' : pr}`, ...(k === 'protocol' ? [''] : [`Minimum Links: ${(d.ifs['Po' + id] || {}).minl || 0}`, '']));
    if (k === 'detail' || k === 'port') { o.push('                Ports in the group:', '                -------------------', ...mem.map(m => ecPort(S, m))); }
    if (k === 'detail' || k === 'port-channel') o.push('                Port-channels in the group: ', '                ---------------------------', '', ecPo(S, id));
  }
  return o.join('\n');
}
const LBTXT = { 'src-mac': ['Source MAC address', 'Source MAC address', 'Source MAC address'], 'dst-mac': ['Destination MAC address', 'Destination MAC address', 'Destination MAC address'], 'src-dst-mac': ['Source XOR Destination MAC address', 'Source XOR Destination MAC address', 'Source XOR Destination MAC address'], 'src-ip': ['Source MAC address', 'Source IP address', 'Source IP address'], 'dst-ip': ['Destination MAC address', 'Destination IP address', 'Destination IP address'], 'src-dst-ip': ['Source XOR Destination MAC address', 'Source XOR Destination IP address', 'Source XOR Destination IP address'] };
function showLb(S) { const d = R(S); const t = LBTXT[d.lb] || ['Source XOR Destination MAC address', 'Source XOR Destination IP address and TCP/UDP (layer-4) port number', 'Source XOR Destination IP address and TCP/UDP (layer-4) port number']; return `EtherChannel Load-Balancing Configuration:\n        ${d.lb}\n\nEtherChannel Load-Balancing Addresses Used Per-Protocol:\nNon-IP: ${t[0]}\n  IPv4: ${t[1]}\n  IPv6: ${t[2]}`; }
const LACP_FL = ['Flags:  S - Device is requesting Slow LACPDUs ', '        F - Device is requesting Fast LACPDUs', '        A - Device is in Active mode       P - Device is in Passive mode     '];
const lacpGroups = (d, a) => groupsOf(d, /^\d+$/.test(a[0] || '') ? a[0] : null).filter(([, m]) => protoOf(d.ifs[m[0]].cg.mode) === 'LACP');
const lacpFl = i => (i.rate === 'fast' ? 'F' : 'S') + (i.cg.mode === 'active' ? 'A' : 'P');
function showLacp(S, a) {
  const d = R(S), L = S.L; const g = /^\d+$/.test(a[0] || '') ? a[0] : null, w = (a[g ? 1 : 0] || '').toLowerCase(); if (!w) return INC;
  if ('sys-id'.startsWith(w)) return `${d.lsp}, ${d.mac}`;
  if ('neighbor'.startsWith(w)) return lacpNb(S, a);
  if ('counters'.startsWith(w)) {
    const o = ['             LACPDUs         Marker      Marker Response    LACPDUs', 'Port       Sent   Recv     Sent   Recv     Sent   Recv      Pkts Err', '---------------------------------------------------------------------'];
    for (const [id, mem] of lacpGroups(d, a)) { o.push(`Channel group: ${id}`); for (const m of mem) { const P = L.c.P[PK(d.name, m)], f = L.c.po[PK(d.name, 'Po' + id)].mem[m], h = hash(d.name + m) % 80, pi = P && P.up && L.D[P.peer.d].ifs ? L.D[P.peer.d].ifs[P.peer.p] : null, talks = pi && pi.cg && protoOf(pi.cg.mode) === 'LACP', both = talks && (pi.cg.mode === 'active' || d.ifs[m].cg.mode === 'active'); o.push(`${m.padEnd(10)} ${String(P && P.up && (d.ifs[m].cg.mode === 'active' || both) ? 120 + h : 0).padEnd(6)} ${String(both && f !== 'D' ? 118 + h : 0).padEnd(8)} 0      0        0      0         0`); } }
    return o.join('\n');
  }
  if (!'internal'.startsWith(w)) return INV;
  const o = LACP_FL.slice(); const ST = { P: 'bndl', H: 'hot-sby', s: 'susp', I: 'indep', D: 'down', w: 'susp' };
  for (const [id, mem] of lacpGroups(d, a)) {
    o.push('', `Channel group ${id}`, '                            LACP port     Admin     Oper    Port        Port', 'Port      Flags   State     Priority      Key       Key     Number      State'); const st = L.c.po[PK(d.name, 'Po' + id)];
    for (const m of mem) { const i = d.ifs[m], f = st.mem[m], act = i.cg.mode === 'active' ? 1 : 0; o.push(`${m.padEnd(9)} ${lacpFl(i).padEnd(7)} ${ST[f].padEnd(9)} ${String(i.lpp != null ? i.lpp : 32768).padEnd(13)} 0x${(+id).toString(16).padEnd(7)} 0x${(+id).toString(16).padEnd(5)} 0x${(0x100 + portNum(d, m)).toString(16).toUpperCase().padEnd(9)} 0x${((f === 'P' ? 0x3C : f === 'H' ? 0x04 : f === 'D' ? 0x44 : 0x44) + act).toString(16).toUpperCase()}  `); }
  }
  return o.join('\n');
}
function lacpNb(S, a) {
  const d = R(S), L = S.L; const o = LACP_FL.slice();
  for (const [g, mem] of lacpGroups(d, a)) {
    o.push('', `Channel group ${g} neighbors`, '', '                  LACP port                        Admin  Oper   Port    Port', 'Port      Flags   Priority  Dev ID          Age    key    Key    Number  State');
    for (const ifn of mem) {
      const P = L.c.P[PK(d.name, ifn)], f = L.c.po[PK(d.name, 'Po' + g)].mem[ifn]; if (!P || !P.up) continue; const pd = L.D[P.peer.d], pi = pd.ifs && pd.ifs[P.peer.p]; if (!pi || !pi.cg || protoOf(pi.cg.mode) !== 'LACP' || (pi.cg.mode === 'passive' && d.ifs[ifn].cg.mode === 'passive')) continue;
      o.push(`${ifn.padEnd(9)} ${lacpFl(pi).padEnd(7)} ${String(pi.lpp != null ? pi.lpp : 32768).padEnd(9)} ${pd.mac}  ${String(3 + hash(ifn) % 25).padStart(3)}s    0x0    0x${pi.cg.id.toString(16).padEnd(4)} 0x${(0x100 + portNum(pd, P.peer.p)).toString(16).toUpperCase()}   0x${((f === 'P' ? 0x3C : f === 'H' ? 0x04 : 0x44) + (pi.cg.mode === 'active' ? 1 : 0)).toString(16).toUpperCase()}  `);
    }
  }
  return o.join('\n');
}
// ---------------------------------------------------------------- table MAC, ARP, err-disable, CDP, journaux
const CPU_MACS = ['0100.0ccc.cccc', '0100.0ccc.cccd', '0180.c200.0000', '0180.c200.0001', '0180.c200.0002', '0180.c200.0003', '0180.c200.000e', 'ffff.ffff.ffff'];
function showMac(S, a) {
  const d = R(S), L = S.L;
  let rows = (L.c.mac[d.name] || []).slice(); const t = a.map(x => x.toLowerCase()); let cpu = true;
  for (let k = 0; k < t.length; k++) {
    if ('dynamic'.startsWith(t[k]) && t[k].length > 1) { rows = rows.filter(r => r.type === 'DYNAMIC'); cpu = false; }
    else if ('static'.startsWith(t[k]) && t[k].length > 1) rows = rows.filter(r => r.type === 'STATIC');
    else if ('vlan'.startsWith(t[k])) { const v = +t[++k]; if (!v) return INC; rows = rows.filter(r => r.v === v); cpu = false; }
    else if ('interface'.startsWith(t[k])) { const ifn = ifArg(a.slice(k + 1, k + 3).filter(x => !/^\d+$/.test(x) || /\//.test(x)).slice(0, 1)) || ifArg(a.slice(k + 1)); if (!ifn) return INC; rows = rows.filter(r => r.port === ifn || physOf(L, d.name, r.port).includes(ifn)); cpu = false; k = t.length; }
    else if ('address'.startsWith(t[k])) { const m = a[++k]; if (!m || !isMac(m)) return m ? INV : INC; rows = rows.filter(r => r.mac === macDot(m)); cpu = false; }
    else if ('count'.startsWith(t[k])) { const by = {}; for (const r of rows) (by[r.v] ||= []).push(r); const o = []; for (const [v, l] of Object.entries(by)) o.push('', `Mac Entries for Vlan ${v}:`, '---------------------------', `Dynamic Address Count  : ${l.filter(r => r.type === 'DYNAMIC').length}`, `Static  Address Count  : ${l.filter(r => r.type === 'STATIC').length}`, `Total Mac Addresses    : ${l.length}`); o.push('', `Total Mac Address Space Available: ${32768 - rows.length - 7}`); return o.join('\n'); }
    else return INV;
  }
  const o = ['          Mac Address Table', '-------------------------------------------', '', 'Vlan    Mac Address       Type        Ports', '----    -----------       --------    -----'];
  if (cpu && !t.some(x => 'static'.startsWith(x) && x.length > 1)) for (const m of CPU_MACS) o.push(` All    ${m}    STATIC      CPU`);
  for (const r of rows) o.push(`${String(r.v).padStart(4)}    ${r.mac}    ${r.type.padEnd(11)} ${r.port}`);
  o.push(`Total Mac Addresses for this criterion: ${rows.length + (cpu ? CPU_MACS.length : 0)}`);
  return o.join('\n');
}
function showErrRec(S) {
  const d = R(S), L = S.L;
  const o = ['ErrDisable Reason            Timer Status', '-----------------            --------------'];
  for (const cz of ERRC) o.push(`${cz.padEnd(29)}${d.err.causes.includes(cz) ? 'Enabled' : 'Disabled'}`);
  o.push('', `Timer interval: ${d.err.interval} seconds`, '', 'Interfaces that will be enabled at the next timeout:', '', 'Interface       Errdisable reason       Time left(sec)', '---------       -----------------       --------------');
  for (const n of physIfs(d)) { const i = d.ifs[n]; if (i.err && d.err.causes.includes(i.err)) o.push(`${n.padEnd(16)}${i.err.padEnd(24)}${String(Math.max(0, Math.ceil(d.err.interval - (L.t - i.errAt)))).padStart(14)}`); }
  return o.join('\n');
}
function showErrDet(S) { return ['ErrDisable Reason            Detection    Mode', '-----------------            ---------    ----', ...ERRC.map(c => `${c.padEnd(29)}Enabled      port`)].join('\n'); }
// ---------------------------------------------------------------- MTU
const mtuPorts = d => ordIfs(d).filter(n => !/^(Vl|Lo)/.test(n));
function showSysMtu(S) { return `Global Ethernet MTU is ${R(S).mtu} bytes.`; }
function showIfMtu(S, ifn) {
  const d = R(S); if (ifn && (!d.ifs[ifn] || /^Vl/.test(ifn))) return INV;
  return ['', 'Port         Name               MTU', ...(ifn ? [ifn] : mtuPorts(d)).map(n => `${n.padEnd(12)} ${d.ifs[n].desc.slice(0, 18).padEnd(18)} ${portMtu(d, n)}`)].join('\n');
}
// ---------------------------------------------------------------- UDLD
function showUdld(S, a) {
  const d = R(S), L = S.L, w = (a[0] || '').toLowerCase(), live = Object.keys(L.c.udld).filter(k => k.startsWith(d.name + '|')).map(k => k.split('|')[1]).sort(ifSort);
  if (w && 'neighbors'.startsWith(w)) {
    const nb = live.filter(n => L.c.udld[PK(d.name, n)].st !== 'Unknown'), bi = nb.filter(n => L.c.udld[PK(d.name, n)].st === 'Bidirectional');
    return ['Port           Device Name     Device ID    Port ID         Neighbor State', '----           -----------     ---------    -------         --------------', ...nb.map(n => { const p = L.c.P[PK(d.name, n)].peer; return `${n.padEnd(14)} ${HW[p.d].sn.padEnd(15)} 1            ${p.p.padEnd(15)} ${L.c.udld[PK(d.name, n)].st}`; }), '', `Total number of bidirectional entries displayed: ${bi.length}`].join('\n');
  }
  const list = w ? [ifArg(a)] : physIfs(d).filter(n => udldMode(d, n)); if (w && (!list[0] || !d.ifs[list[0]])) return INV;
  return list.map(n => {
    const m = udldMode(d, n), i = d.ifs[n], u = L.c.udld[PK(d.name, n)], cut = i.err === 'udld', adm = m ? 'Enabled' + (m === 'aggressive' ? ' / in aggressive mode' : '') : 'Disabled', p = u && u.nb && L.c.P[PK(d.name, n)].peer;
    return ['', `Interface ${n}`, '---', `Port enable administrative configuration setting: ${adm}`, `Port enable operational state: ${cut ? 'Disabled' : adm}`, `Current bidirectional state: ${cut ? 'Unidirectional' : u ? u.st : 'Unknown'}`, ...(m ? [`Current operational state: ${cut ? 'Disabled port' : p ? 'Advertisement - Single neighbor detected' : u ? 'Advertisement' : 'Link down'}`, `Message interval: ${d.udldT * 1000} ms`, 'Time out interval: 5000 ms'] : []),
      ...(p ? ['', '    Entry 1', '    ---', `    Expiration time: ${d.udldT * 2000 + hash(n) % 9000} ms`, '    Device ID: 1', '    Current neighbor state: Bidirectional', `    Device name: ${HW[p.d].sn} `, `    Port ID: ${p.p}  `, `    Neighbor echo 1 device: ${HW[d.name].sn}`, `    Neighbor echo 1 port: ${n}`] : [])].join('\n');
  }).join('\n');
}
// ---------------------------------------------------------------- CDP et LLDP
const sep = h => 'SEP' + macHex(HOSTS[h].mac).toUpperCase(), devId = (L, n) => HOSTS[n] ? (HOSTS[n].phone ? sep(n) : n) : L.D[n].host;
const mgmt = (L, n) => { if (HOSTS[n]) { const h = hostNet(L, n); return [h.v4, h.v6.toUpperCase()]; } const x = l3ifs(L, n).find(z => z.ifn === 'Vl99') || l3ifs(L, n)[0]; return x ? x.addrs.map(adTxt) : []; };
function showCdp(S, a) {
  const d = R(S), L = S.L; if (!d.cdp) return '% CDP is not enabled';
  const only = a.length ? ifArg(a.filter(x => !/^det/i.test(x))) : null, nb = neighbors(L, d.name).filter(n => !only || n.local === only), h = n => 130 + hash(n.d + n.p) % 50;
  if (a.some(x => /^det/i.test(x))) return nb.map(n => {
    const pd = L.D[n.d], ph = pd.kind === 'phone', ip = mgmt(L, n.d), i = d.ifs[n.local];
    return ['-------------------------', `Device ID: ${devId(L, n.d)}`, 'Entry address(es): ', ...ip.map(x => /:/.test(x) ? `  IPv6 address: ${x}  (global unicast)` : `  IP address: ${x}`), `Platform: ${ph ? 'Cisco IP Phone 8845' : 'cisco ' + pd.model},  Capabilities: ${ph ? 'Host Phone Two-port Mac Relay' : 'Router Switch IGMP'} `, `Interface: ${longIf(n.local)},  Port ID (outgoing port): ${ph ? 'Port 1' : longIf(n.p)}`, `Holdtime : ${h(n)} sec`, '', 'Version :', ph ? 'sip8845_65.14-2-1-0101-154' : 'Cisco IOS Software [Cupertino], Catalyst L3 Switch Software (CAT9K_IOSXE), Version 17.9.4a, RELEASE SOFTWARE (fc3)', '', 'advertisement version: 2', ...(ph ? ['Duplex: full', 'Power drawn: 6.900 Watts'] : [`VTP Management Domain: '${pd.vtp.domain}'`, `Native VLAN: ${cfgOf(pd, n.p).mode === 'access' ? cfgOf(pd, n.p).acc : cfgOf(pd, n.p).native}`, 'Duplex: full']), ...(ph && typeof i.voice === 'number' ? [`Voice VLAN: ${i.voice}`] : [])].join('\n');
  }).join('\n\n') + `\n\nTotal cdp entries displayed : ${nb.length}`;
  const o = ['Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge', '                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone, ', '                  D - Remote, C - CVTA, M - Two-port Mac Relay ', '', 'Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID'];
  for (const n of nb) { const pd = L.D[n.d], ph = pd.kind === 'phone'; o.push(`${devId(L, n.d).padEnd(16)} ${cdpIf(n.local).padEnd(17)} ${String(h(n)).padStart(3)}            ${(ph ? 'H P M' : 'R S I').padEnd(9)}  ${(ph ? 'IP Phone' : pd.model.slice(0, 9)).padEnd(9)} ${ph ? 'Port 1' : cdpIf(n.p)}`); }
  o.push('', `Total cdp entries displayed : ${nb.length}`); return o.join('\n');
}
function showCdpIf(S, a) {
  const d = R(S); if (!d.cdp) return '% CDP is not enabled'; const one = a.length ? ifArg(a) : null; if (a.length && (!one || !d.ifs[one])) return INV;
  const l = (one ? [one] : physIfs(d)).filter(n => d.ifs[n].cdp), t = l.map(n => { const s = ifState(S.L, d.name, n); return `${longIf(n)} is ${s[1]}, line protocol is ${s[2]}\n  Encapsulation ARPA\n  Sending CDP packets every 60 seconds\n  Holdtime is 180 seconds`; });
  return t.concat(one ? [] : ['', ` cdp enabled interfaces : ${l.length}`, ` interfaces up          : ${l.filter(n => ifState(S.L, d.name, n)[2] === 'up').length}`, ` interfaces down        : ${l.filter(n => ifState(S.L, d.name, n)[2] !== 'up').length}`]).join('\n');
}
function showLldp(S, a) {
  const d = R(S), L = S.L; if (!d.lldp) return '% LLDP is not enabled';
  const only = a.length ? ifArg(a.filter(x => !/^det/i.test(x))) : null, nb = neighbors(L, d.name, true).filter(n => !only || n.local === only), cap = n => L.D[n.d].kind === 'sw' ? 'B,R' : L.D[n.d].kind === 'phone' ? 'B,T' : 'S', pid = n => L.D[n.d].kind === 'sw' ? n.p : L.D[n.d].kind === 'phone' ? macHex(HOSTS[n.d].mac).toUpperCase() + ':P1' : HOSTS[n.d].mac;
  if (a.some(x => /^det/i.test(x))) return nb.map(n => {
    const pd = L.D[n.d], ph = pd.kind === 'phone', i = d.ifs[n.local], ip = mgmt(L, n.d), v = pd.kind === 'sw' ? (cfgOf(pd, n.p).mode === 'access' ? cfgOf(pd, n.p).acc : cfgOf(pd, n.p).native) : null;
    return ['------------------------------------------------', `Local Intf: ${n.local}`, `Chassis id: ${pd.kind === 'sw' ? pd.mac : ph ? ip[0] : HOSTS[n.d].mac}`, `Port id: ${pid(n)}`, `Port Description: ${ph ? 'SW PORT' : pd.kind === 'sw' ? (pd.ifs[n.p].desc || longIf(n.p)) : 'eth0'}`, `System Name: ${devId(L, n.d)}`, '', 'System Description: ', ph ? 'Cisco IP Phone 8845, sip8845_65.14-2-1-0101-154' : pd.kind === 'sw' ? 'Cisco IOS Software [Cupertino], Catalyst L3 Switch Software (CAT9K_IOSXE), Version 17.9.4a, RELEASE SOFTWARE (fc3)' : 'Debian GNU/Linux 12 (bookworm)', '', `Time remaining: ${90 + hash(n.d) % 30} seconds`, `System Capabilities: ${cap(n)}`, `Enabled Capabilities: ${cap(n)}`, 'Management Addresses:', ...ip.map(x => `    ${/:/.test(x) ? 'IPV6' : 'IP'}: ${x}`), 'Auto Negotiation - supported, enabled', `Vlan ID: ${v != null ? v : '- not advertised'}`,
      ...(ph ? ['', 'MED Information:', '', '    MED Codes:', '          (NP) Network Policy, (LI) Location Identification', '          (PS) Power Source Entity, (PD) Power Device', '          (IN) Inventory', '', '    Manufacturer: Cisco Systems, Inc.', '    Model: CP-8845', '    Capabilities: NP, PD, IN', '    Device type: Endpoint Class III', `    Network Policy(Voice): ${typeof i.voice === 'number' && i.lldpT ? `VLAN ${i.voice}, tagged, Layer-2 priority: 5, DSCP: 46` : 'VLAN dot1p, untagged, Layer-2 priority: 0, DSCP: 0'}`, '    PD device, Power source: PSE, Power Priority: Unknown, Wattage: 6.9', '    Location - not advertised'] : [])].join('\n');
  }).join('\n') + `\n\nTotal entries displayed: ${nb.length}`;
  return ['', 'Capability codes:', '    (R) Router, (B) Bridge, (T) Telephone, (C) DOCSIS Cable Device', '    (W) WLAN Access Point, (P) Repeater, (S) Station, (O) Other', '', 'Device ID           Local Intf     Hold-time  Capability      Port ID', ...nb.map(n => `${devId(L, n.d).slice(0, 20).padEnd(20)}${n.local.padEnd(15)}${'120'.padEnd(11)}${cap(n).padEnd(16)}${pid(n)}`), '', `Total entries displayed: ${nb.length}`].join('\n');
}
// ---------------------------------------------------------------- IPv6
const lla = (d, ifn) => { const h = macHex(ifMac(d, ifn)); return f6(p6(`fe80::${(parseInt(h.slice(0, 2), 16) ^ 2).toString(16)}${h.slice(2, 4)}:${h.slice(4, 6)}ff:fe${h.slice(6, 8)}:${h.slice(8)}`)); };
function showIp6Brief(S) {
  const d = R(S), o = []; for (const n of ordIfs(d)) { if (n.startsWith('Po') && !S.L.c.po[PK(d.name, n)]) continue; const i = d.ifs[n], s = ifState(S.L, d.name, n); o.push(`${longIf(n).padEnd(22)} [${s[1]}/${s[2]}]`); const x = (i.ip6 || []).map(z => '    ' + f6(p6(z.t))); o.push(...(x.length ? ['    ' + lla(d, n), ...x] : ['    unassigned'])); }
  return o.join('\n');
}
function showRoute6(S) {
  const d = R(S), L = S.L, rows = []; if (!d.v6r) return '% IPv6 unicast routing is not enabled';
  for (const x of l3ifs(L, d.name)) for (const a of x.addrs.filter(z => z.f === 6)) { const net = a.n >> BigInt(128 - a.l) << BigInt(128 - a.l); rows.push([net, a.l, `C   ${f6(net)}/${a.l} [0/0]`, `     via ${longIf(x.ifn)}, directly connected`], [a.n, 128, `L   ${f6(a.n)}/128 [0/0]`, `     via ${longIf(x.ifn)}, receive`]); }
  for (const r of d.routes6) { const p = rtP2(r); if (l3ifs(L, d.name).some(x => x.addrs.some(a => inNet(p.nh, a)))) rows.push([p.n, p.l, `S   ${f6(p.n)}/${p.l} [1/0]`, `     via ${f6(p.nh.n)}`]); }
  rows.push([p6('ff00::'), 8, 'L   FF00::/8 [0/0]', '     via Null0, receive']); rows.sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]);
  return [`IPv6 Routing Table - default - ${rows.length} entries`, 'Codes: C - Connected, L - Local, S - Static, U - Per-user Static route', '       B - BGP, R - RIP, H - NHRP, I1 - ISIS L1', '       I2 - ISIS L2, IA - ISIS interarea, IS - ISIS summary, D - EIGRP', '       EX - EIGRP external, ND - ND Default, NDp - ND Prefix, DCE - Destination', '       NDr - Redirect, RL - RPL, O - OSPF Intra, OI - OSPF Inter', '       OE1 - OSPF ext 1, OE2 - OSPF ext 2, ON1 - OSPF NSSA ext 1', '       ON2 - OSPF NSSA ext 2, la - LISP alt, lr - LISP site-registrations', '       ld - LISP dyn-eid, lA - LISP away, le - LISP extranet-policy', '       a - Application, m - OMP', ...rows.flatMap(r => [r[2], r[3]])].join('\n');
}
function arpRows(S, f) { // voisins connus d'un commutateur sur ses interfaces de couche 3
  const d = R(S), L = S.L, out = [];
  for (const x of l3ifs(L, d.name)) { const me = x.addrs.find(a => a.f === f); if (!me || x.v == null) continue; if (f === 4) out.push({ ip: me, mac: ifMac(d, x.ifn), ifn: x.ifn, self: 1 });
    for (const n of Object.keys(vgraph(L, x.v))) { if (!/^[HVR]:/.test(n) || n === x.node) continue; const e = epInfo(L, n); for (const a of e.addrs) if (a.f === f && inNet(a, me) && !L.c.storm[x.v]) out.push({ ip: a, mac: e.mac, ifn: x.ifn, age: 1 + hash(n) % 90 }); } }
  return out;
}
function showArp(S) { const r = arpRows(S, 4); return r.length ? ['Protocol  Address          Age (min)  Hardware Addr   Type   Interface', ...r.map(x => `Internet  ${adTxt(x.ip).padEnd(16)} ${(x.self ? '-' : String(x.age)).padStart(8)}   ${x.mac}  ARPA   ${longIf(x.ifn)}`)].join('\n') : ''; }
function showNd(S) { return ['IPv6 Address                              Age Link-layer Addr State Interface', ...arpRows(S, 6).map(x => `${adTxt(x.ip).padEnd(41)} ${String(x.age % 5).padStart(3)} ${x.mac}  REACH ${x.ifn}`)].join('\n'); }
// ---------------------------------------------------------------- pile, erreurs, vieillissement
function showSwitch(S) {
  const h = HW[R(S).name], st = h.stack || [h.mac];
  return [`Switch/Stack Mac Address : ${h.mac} - Local Mac Address`, 'Mac persistency wait time: Indefinite', '                                             H/W   Current', 'Switch#   Role    Mac Address     Priority Version  State ', '-------------------------------------------------------------------------------------', ...st.map((m, k) => `${k ? ' ' : '*'}${k + 1}       ${(k ? 'Standby' : 'Active').padEnd(8)} ${m}     ${String(k ? 14 : 15).padEnd(6)} V02     Ready                `)].join('\n');
}
function showIfErrors(S) {
  const d = R(S), L = S.L, l = physIfs(d).filter(n => (L.c.P[PK(d.name, n)] || {}).up), z = '0';
  return ['', 'Port           Align-Err     FCS-Err    Xmit-Err     Rcv-Err  UnderSize  OutDiscards ', ...l.map(n => `${n.padEnd(14)} ${z.padStart(9)} ${z.padStart(11)} ${z.padStart(11)} ${String(giants(L, d.name, n)).padStart(11)} ${z.padStart(10)} ${String(drops(L, d.name, n)).padStart(12)} `), '', 'Port         Single-Col  Multi-Col   Late-Col  Excess-Col  Carri-Sen      Runts ', ...l.map(n => `${n.padEnd(12)} ${z.padStart(10)} ${z.padStart(10)} ${z.padStart(10)} ${z.padStart(11)} ${z.padStart(10)} ${z.padStart(10)} `)].join('\n');
}
const giants = (L, d, p) => L.st.gi[d + '|' + p] || 0;
const capOf = (L, d, p) => p.startsWith('Po') ? bwOf(L, d, p) : speedOf(L, d, p);
const loadOf = (L, d, p, dir = 'out') => p.startsWith('Po') ? physOf(L, d, p).reduce((a, m) => a + loadOf(L, d, m, dir), 0) : (L.c.load[PK(d, p)] || { out: 0, in: 0 })[dir];
const drops = (L, d, p) => { const x = loadOf(L, d, p) - capOf(L, d, p); return x > 0 ? Math.round(x * 83 * Math.max(1, Math.min(300, L.t + 60))) : 0; };
function showAging(S, a) {
  const d = R(S); const v = /^v/i.test(a[0] || '') ? +a[1] : null, l = Object.entries(d.agingV).filter(([k]) => v == null || +k === v);
  return [`Global Aging Time: ${String(d.aging).padStart(4)}`, 'Vlan    Aging Time', '----    ----------', ...l.map(([k, x]) => `${String(k).padStart(4)}    ${String(x).padStart(4)}`)].join('\n');
}
function showDesc(S) { const d = R(S); return ['Interface                      Status         Protocol Description', ...ordIfs(d).filter(n => !(n.startsWith('Po') && !S.L.c.po[PK(d.name, n)])).map(n => { const s = ifState(S.L, d.name, n); return `${n.padEnd(30)} ${(s[1] === 'administratively down' ? 'admin down' : s[1]).padEnd(14)} ${s[2].padEnd(8)} ${d.ifs[n].desc}`; })].join('\n'); }
function showLog(S) { const d = R(S); return ['Syslog logging: enabled (0 messages dropped, 3 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', 'No Active Message Discriminator.', '', '', 'No Inactive Message Discriminator.', '', '', '    Console logging: disabled', '    Monitor logging: level debugging, 0 messages logged, xml disabled,', '                     filtering disabled', `    Buffer logging:  level debugging, ${d.log.length + 214} messages logged, xml disabled,`, '                    filtering disabled', '    Exception Logging: size (4096 bytes)', '    Count and timestamp logging messages: disabled', '    File logging: disabled', '    Persistent logging: disabled', '', 'No active filter modules.', '', `    Trap logging: level informational, ${d.log.length + 218} message lines logged`, '        Logging Source-Interface:       VRF Name:', '', 'Log Buffer (102400 bytes):', '', ...d.log].join('\n'); }
function showCpu(S) {
  const d = R(S), L = S.L; const hot = Object.values(L.c.storm).some(s => s.ports.some(([x]) => x === d.name));
  const [a5, b5, m1, m5] = hot ? [99, 87, 97, 91]   : [4, 1, 3, 3];
  return [`CPU utilization for five seconds: ${a5}%/${b5}%; one minute: ${m1}%; five minutes: ${m5}%`, ' PID Runtime(ms)     Invoked      uSecs   5Sec   1Min   5Min TTY Process ', ...(hot ? [' 113    81247562   325168943        249 61.43% 59.88% 55.02%   0 ARP Input        ', ' 267    41126006    98126555        419 19.07% 18.11% 17.36%   0 IOSXE-RP Punt Se ', ' 548     9875520    12775122        773  6.12%  5.20%  4.97%   0 SISF Main Thread '] : [' 267      711232     3801266        187  1.27%  0.98%  0.91%   0 IOSXE-RP Punt Se ', ' 113      412331     2210978        186  0.79%  0.61%  0.58%   0 ARP Input        ']), '  93      301277     1981233        152  0.31%  0.27%  0.25%   0 Spanning Tree    ', ' 401      120044      712244        168  0.15%  0.12%  0.11%   0 CDP Protocol     '].join('\n');
}
function doPing(S, a) {
  const d = R(S), L = S.L; let t = a.slice(); if (/^ipv?6?$/i.test(t[0] || '') && t.length > 1) t = t.slice(1); if (!t[0]) return INC;
  const dst = AD(t[0]); if (!dst) return '% Unrecognized host or address, or protocol not running.\n';
  const o = {}; for (let k = 1; k < t.length; k++) {
    const w = t[k].toLowerCase(); if (w.length > 1 && 'source'.startsWith(w)) { o.src = ifArg([t[++k] || '']); if (!o.src && /^(v|t|g|p)/i.test(t[k] || '')) o.src = ifArg([t[k], t[++k] || '']); if (!o.src || !d.ifs[o.src]) return INV; }
    else if (w.length > 1 && 'size'.startsWith(w)) { o.size = +t[++k]; if (!(o.size >= 36 && o.size <= 18024)) return INV; } else if (dst.f === 4 && 'df-bit'.startsWith(w)) o.df = true;
    else if (w.length > 2 && ('repeat'.startsWith(w) || 'timeout'.startsWith(w))) { if (!(+t[++k] >= 0)) return INC; } else return INV;
  }
  const r = ping(L, d.name, dst, o), n = o.size || 100, key = d.name + '>' + adTxt(dst), first = !L.st.arp.includes(key); if (r.ok && first) L.st.arp.push(key);
  if (r.giant) { const g = PK(r.at[0], r.at[1]); L.st.gi[g] = (L.st.gi[g] || 0) + 5; }
  ev(L, 'ping', { d: d.name, dst: adTxt(dst), ok: !!r.ok, size: n, df: !!o.df });
  const hdr = ['Type escape sequence to abort.', `Sending 5, ${n}-byte ICMP Echos to ${adTxt(dst)}, timeout is 2 seconds:`, ...(o.src && r.src ? [`Packet sent with a source address of ${adTxt(r.src)}${dst.f === 6 ? '' : ' '}`] : []), ...(o.df ? ['Packet sent with the DF bit set'] : [])];
  if (r.ok) { const lose = first && !r.self && dst.f === 4; return [...hdr, lose ? '.!!!!' : '!!!!!', `Success rate is ${lose ? 80 : 100} percent (${lose ? 4 : 5}/5), round-trip min/avg/max = 1/1/${r.self ? 1 : 2} ms`].join('\n'); }
  if (r.why === 'src') return [...hdr.slice(0, 2), '% Invalid source interface - IP not enabled or interface is down'].join('\n');
  return [...hdr, r.why === 'frag' && !r.back ? (dst.f === 6 ? 'BBBBB' : 'M.M.M') : '.....', 'Success rate is 0 percent (0/5)'].join('\n');
}
SHOWS.push(
  C_('show running-config', (S, a) => showRun(S, a), { rest: 1, sub: [['interface', 'Show interface configuration']] }),
  C_('show version', S => showVersion(S)),
  C_('show clock', S => { return `*${hms(S.L)}.${String(S.L.seq * 37 % 1000).padStart(3, '0')} UTC ${dayOf(S.L)}`; }),
  C_('show vlan', (S, a) => showVlan(S, a), { rest: 1, sub: [['brief', 'VTP all VLAN status in brief'], ['id', 'VTP VLAN status by VLAN id'], ['summary', 'VLAN summary information']] }),
  C_('show vtp status', S => showVtp(S)),
  C_('show interfaces status', (S, a) => showIfStatus(S, a), { rest: 1, sub: [['err-disabled', 'Show interfaces in err-disabled state']] }),
  C_('show interfaces trunk', S => showTrunk(S)),
  C_('show interfaces', (S, a) => showIfs(S, a), { rest: 1, ph: '<interface> [etherchannel | mtu | switchport | trunk]', sub: [['counters', 'Show interface counters'], ['description', 'Show interface description'], ['mtu', 'Show interface mtu']] }),
  C_('show ip interface brief', S => showIpBrief(S)),
  C_('show ip route', (S, a) => showRoute(S, a), { rest: 1, sub: [['summary', 'Summary of all routes']] }),
  C_('show ipv6 route', S => showRoute6(S)),
  C_('show ipv6 interface brief', S => showIp6Brief(S)),
  C_('show ipv6 neighbors', S => showNd(S)),
  C_('show system mtu', S => showSysMtu(S)),
  C_('show udld', (S, a) => showUdld(S, a), { rest: 1, ph: '<interface>', sub: [['neighbors', 'UDLD Neighbors Summary']] }),
  C_('show lldp neighbors', (S, a) => showLldp(S, a), { rest: 1, sub: [['detail', 'Show detailed information']] }),
  C_('show cdp interface', (S, a) => showCdpIf(S, a), { rest: 1, ph: '<interface>' }),
  C_('show switch', S => showSwitch(S)),
  C_('show mac address-table aging-time', (S, a) => showAging(S, a), { rest: 1, sub: [['vlan', 'VLAN keyword']] }),
  C_('show ip arp', S => showArp(S)),
  C_('show arp', S => showArp(S)),
  C_('show spanning-tree', (S, a) => showStp(S, a), { rest: 1, sub: [['blockedports', 'Show blocked ports'], ['bridge', 'Status and configuration of this bridge'], ['detail', 'Detailed information'], ['inconsistentports', 'Show inconsistent ports'], ['interface', 'Spanning Tree interface status and configuration'], ['mst', 'Multiple spanning trees'], ['root', 'Status and configuration of the root bridge'], ['summary', 'Summary of port states'], ['vlan', 'VLAN Switch Spanning Trees']] }),
  C_('show dtp', (S, a) => showDtp(S, a), { rest: 1, sub: [['interface', 'Interface information']] }),
  C_('show etherchannel', (S, a) => showEc(S, a), { rest: 1, ph: '<1-128>', sub: [['detail', 'Detail information'], ['load-balance', 'Load-balance/frame-distribution scheme among ports in port-channel'], ['port', 'Port information'], ['port-channel', 'Port-channel information'], ['protocol', 'protocol enabled'], ['summary', 'One-line summary per channel-group']] }),
  C_('show lacp', (S, a) => showLacp(S, a), { rest: 1, ph: '<1-128>', sub: [['counters', 'Traffic information'], ['internal', 'Internal information'], ['neighbor', 'Neighbor information'], ['sys-id', 'LACP System ID']] }),
  C_('show debugging', S => R(S).dbg.length ? 'Spanning Tree:\n  Spanning Tree event debugging is on' : ''),
  C_('show mac address-table', (S, a) => showMac(S, a), { rest: 1, sub: [['address', 'address keyword'], ['count', 'Count keyword'], ['dynamic', 'dynamic entry type'], ['interface', 'interface keyword'], ['static', 'static entry type'], ['vlan', 'VLAN keyword']] }),
  C_('show errdisable recovery', S => showErrRec(S)),
  C_('show errdisable detect', S => showErrDet(S)),
  C_('show cdp neighbors', (S, a) => showCdp(S, a), { rest: 1, sub: [['detail', 'Show detailed information']] }),
  C_('show logging', S => showLog(S)),
  C_('show processes cpu', S => showCpu(S), { rest: 1, sub: [['sorted', 'Sort the output']] }),
);

// ================================================================ API des objectifs (lecture seule)
const api = {
  D: (L, n) => L.D[n],
  vlan: (L, dn, v) => (L.D[dn] && L.D[dn].vlans[v]) || null,
  vtp: (L, dn) => L.D[dn].vtp.mode,
  port: (L, dn, ifn) => L.D[dn].ifs[ifn],
  oper: (L, dn, ifn) => { const lp = logical(L, dn, ifn); const o = L.c.O[PK(dn, lp)]; return o && o.up ? o.mode : null; },
  carried: (L, dn, ifn) => { const lp = logical(L, dn, ifn); return (L.c.V[PK(dn, lp)] || {}).vl || []; },
  fwd: (L, dn, ifn, v) => vfwd(L, dn, logical(L, dn, ifn), v),
  inc: (L, dn, ifn) => { const lp = logical(L, dn, ifn); for (const t of Object.values(L.c.stp[dn] || {})) if (t.ports[lp] && t.ports[lp].inc) return t.ports[lp].inc; return null; },
  native: (L) => L.c.native.length,
  stp: (L, dn, v) => { const d = L.D[dn]; const key = d.stp.mode === 'mst' ? 'm' + mstInst(d, v) : 'v' + v; return (L.c.stp[dn] || {})[key] || null; },
  stpKey: (L, dn, key) => (L.c.stp[dn] || {})[key] || null,
  rootOf: (L, dn, v) => { const t = api.stp(L, dn, v); if (!t) return null; const m = bidMac(t.root); const r = Object.values(L.D).find(x => x.mac === m); return r ? r.name : null; },
  rootKey: (L, dn, key) => { const t = (L.c.stp[dn] || {})[key]; if (!t) return null; const m = bidMac(t.root); const r = Object.values(L.D).find(x => x.mac === m); return r ? r.name : null; },
  role: (L, dn, ifn, v) => { const lp = logical(L, dn, ifn); return vstate(L, dn, lp, v); },
  roleKey: (L, dn, ifn, key) => { const lp = logical(L, dn, ifn); const t = (L.c.stp[dn] || {})[key]; return t ? t.ports[lp] || null : null; },
  storm: (L) => Object.keys(L.c.storm).map(Number),
  po: (L, dn, po) => L.c.po[PK(dn, po)] || null,
  err: (L, dn, ifn) => L.D[dn].ifs[ifn].err,
  ping: (L, dn, ip, o) => !!ping(L, dn, ip, o || {}).ok,
  why: (L, dn, ip, o) => ping(L, dn, ip, o || {}).why || null,
  reach: (L, a, b, o) => reach(L, a, b, o || {}),
  same: (L, dn) => L.st.cfg0[dn] === cfgKey(L.D[dn]), fork, udld: (L, dn, p) => L.c.udld[PK(dn, p)] || null, phone: (L, h) => phoneVlan(L, h),
  load: (L, dn, p) => loadOf(L, dn, p), util: (L, dn, p) => loadOf(L, dn, p) / capOf(L, dn, p), flow: (L, id) => L.c.flow[id] || null, flood: L => L.c.flood,
  mtu: (L, dn, p) => portMtu(L.D[dn], p), ipMtu: (L, dn, ifn, f) => ipMtu(L.D[dn], ifn, f || 4), tm: (L, dn, v) => rootTm(L, dn, 'v' + v), neighbors: (L, dn, lldp) => neighbors(L, dn, lldp),
  trace: (L, from, ip, o) => trace(L, from, AD(ip), o || {}), l3up: (L, dn, ifn) => l3ifs(L, dn).some(x => x.ifn === ifn),
  ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))),
  pinged: (L, dn, ip, sz) => L.ev.some(e => e.k === 'ping' && e.d === dn && e.dst.toUpperCase() === String(ip).toUpperCase() && e.ok && (!sz || e.size >= sz)),
  svi: (L, dn, v) => !!L.c.svi[PK(dn, 'Vl' + v)],
  bnd: (L, dn, ifn) => L.c.bnd[PK(dn, logical(L, dn, ifn))] || null,
  saved: (L, dn) => !!L.D[dn].saved,
  mac: (L, dn) => L.c.mac[dn] || [],
  hostVlan: (L, h) => hostVlan(L, h),
  sim: (L, dn, ifn) => L.c.sim[PK(dn, logical(L, dn, ifn))] || null,
  region: (L, dn) => regionKey(L.D[dn]),
  ip2n, n2ip, macDot, parseVlans, fmtVlans,
};

// ================================================================ exports
G.CCAM = { HW, HOSTS, CLI, createLab, snapshot, restore, tick, compute, api, ev, emit, mkPort, stamp, hms, dayOf, clk, ip2n, n2ip, lenOf, isMask, sameNet, hash, macHex, macDot, isMac, macAdd, parseVlans, fmtVlans, ALLV,
  normIf, longIf, cdpIf, ifSort, isFiber, ifMac, PK, protoOf, sysKey, speedOf, bwOf, physOf, logical, peerLogical, lpUp, cfgOf, dtp, domMis, vlanOk, vstate, vfwd, portNum, bidPrio, bidMac, mstInst, regionKey, remHops, pfOper, ifState, l3ifs, vgraph, epInfo, hostNet, phoneVlan, trace, ping, reach, fork, lost, udldMode, portMtu, ipMtu, hashIdx, LBK, LBS: Object.keys(LBK), agingOf, loadOf, capOf, last, AD, p6, f6, TM0, neighbors, pad4, ERRC, R, INV, INC, C_, SHOWS, ifArg, mstShow, doPing };
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime — cours L2 : commutation avancée sur Catalyst 9000 (IOS-XE 17.12) et routeur C8200.
   Modèle sans DOM. L'état persistant (configurations, ports err-disabled, adresses sticky, base VLAN)
   vit dans L.D ; compute(L) en dérive L.c : DTP, VTP, EtherChannel, arbres Rapid PVST+ / PVST+ / MST
   (élection de la racine, rôles, états, gardes), boucles et tempêtes, table MAC, sécurité de port,
   DHCP snooping, DAI, storm control, UDLD et routage inter-VLAN. Le CLI IOS est plus bas dans ce fichier. */
(function (G) {
'use strict';

// ================================================================ utilitaires
const two = n => String(n).padStart(2, '0');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const T0 = Date.UTC(2026, 11, 16, 9, 12, 0);
const clk = L => new Date(T0 + Math.floor((L.t || 0) * 1000));
function stamp(L) { L.seq = (L.seq || 0) + 1; const ms = T0 + Math.floor((L.t || 0) * 1000) + L.seq * 137; const d = new Date(ms); return `*${MON[d.getUTCMonth()]} ${two(d.getUTCDate())} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}.${String(ms % 1000).padStart(3, '0')}: `; }
const hms = L => { const d = clk(L); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`; };
const ip2n = s => { const p = String(s).split('.'); if (p.length !== 4 || p.some(x => !/^\d{1,3}$/.test(x) || +x > 255)) return null; return p.reduce((a, x) => a * 256 + +x, 0) >>> 0; };
const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const lenOf = m => { let n = 0; for (let i = 31; i >= 0; i--) { if (m >>> i & 1) n++; else break; } return n; };
const maskOf = l => l <= 0 ? 0 : (0xffffffff << (32 - l)) >>> 0;
const isMask = m => m != null && maskOf(lenOf(m)) === m;
const sameNet = (a, b, m) => ((a & m) >>> 0) === ((b & m) >>> 0);
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const macHex = m => String(m).toLowerCase().replace(/[^0-9a-f]/g, '');
const macDot = m => { const h = macHex(m).padStart(12, '0'); return h.slice(0, 4) + '.' + h.slice(4, 8) + '.' + h.slice(8, 12); };
const macCol = m => macHex(m).padStart(12, '0').match(/../g).join(':').toUpperCase();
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

// ================================================================ matériel d'Aurora
const range = (pre, a, b) => Array.from({ length: b - a + 1 }, (_, k) => pre + (a + k));
const C9300 = [...range('Gi1/0/', 1, 24), ...range('Te1/1/', 1, 8)];
const C9200L48 = [...range('Gi1/0/', 1, 48), ...range('Te1/1/', 1, 4)];
const C9200L24 = [...range('Gi1/0/', 1, 24), ...range('Te1/1/', 1, 4)];
const C9200CX = [...range('Gi1/0/', 1, 12), 'Gi1/1/1', 'Gi1/1/2', 'Te1/1/3', 'Te1/1/4'];
const HW = {
  'sw-coeur01': { kind: 'sw', model: 'C9300-24T', l3: true, mac: '7c21.0e4a.c100', ports: C9300, sn: 'FOC2631L0QK', lic: 'network-advantage' },
  'sw-coeur02': { kind: 'sw', model: 'C9300-24T', l3: true, mac: '7c21.0e4a.d200', ports: C9300, sn: 'FOC2631L0RA', lic: 'network-advantage' },
  'sw-acces01': { kind: 'sw', model: 'C9200L-48P-4X', mac: '70d3.79e2.1500', ports: C9200L48, sn: 'JAE25140ZK1', lic: 'network-essentials' },
  'sw-acces02': { kind: 'sw', model: 'C9200L-24P-4X', mac: '70d3.79e2.a000', ports: C9200L24, sn: 'JAE25140ZT9', lic: 'network-essentials' },
  'sw-boutique': { kind: 'sw', model: 'C9200CX-12P-2X2G', mac: '4c71.0d22.6e00', ports: C9200CX, sn: 'FOC2702Y1BW', lic: 'network-essentials' },
  'sw-stade01': { kind: 'sw', model: 'C9300-24T', l3: true, mac: '7c21.0e4b.0700', ports: C9300, sn: 'FOC2633L1AD', lic: 'network-advantage' },
  'sw-tribune-n': { kind: 'sw', model: 'C9200L-24P-4X', mac: '70d3.79e3.1100', ports: C9200L24, sn: 'JAE25221A0N', lic: 'network-essentials' },
  'sw-tribune-s': { kind: 'sw', model: 'C9200L-24P-4X', mac: '70d3.79e3.2200', ports: C9200L24, sn: 'JAE25221A1S', lic: 'network-essentials' },
  'sw-evenement': { kind: 'sw', model: 'C9200CX-12P-2X2G', mac: '00a3.d1f2.0400', ports: C9200CX, sn: 'FOC2549Y0EV', lic: 'network-essentials' },
  'rt-boutique': { kind: 'rt', model: 'C8200-1N-4T', mac: '6c8b.d3f0.a200', ports: ['Gi0/0/0', 'Gi0/0/1', 'Gi0/0/2', 'Gi0/0/3'], sn: 'FGL2547A0BQ' },
  'mini-sw': { kind: 'dumb', model: 'commutateur de bureau 5 ports non administrable', ports: ['p1', 'p2', 'p3', 'p4', 'p5'] },
};
// postes, serveurs et objets réseau (sans terminal) : MAC, adressage, bail attendu du serveur DHCP central
const HOSTS = {
  'adm-ql01': { mac: 'bc24.115e.7a01', ip: 'dhcp', lease: '10.10.10.21', role: 'poste d\'administration de Quentin' },
  'pc-accueil': { mac: 'bc24.1170.0a03', ip: 'dhcp', lease: '10.10.10.23', role: 'PC de l\'accueil', vm: 'bc24.1170.0a99' },
  'pc-thomas': { mac: 'f4a8.0d31.5e07', ip: 'dhcp', lease: '10.10.10.35', role: 'portable de Thomas' },
  'imp-rh01': { mac: '0017.c8a2.3f10', ip: '10.10.10.50/24', gw: '10.10.10.1', role: 'imprimante RH (adresse fixe)' },
  'box-4g': { mac: 'e4c3.2a19.77b0', ip: '192.168.1.1/24', rogue: true, role: 'box 4G personnelle' },
  'ap-hall01': { mac: '4cf5.dc01.2a30', ip: 'dhcp', lease: '10.10.30.5', role: 'borne Wi-Fi invités du hall' },
  'pc-compta01': { mac: 'bc24.1170.0b11', ip: 'dhcp', lease: '10.10.10.41', role: 'PC de la comptabilité' },
  'pc-compta02': { mac: 'bc24.1170.0b12', ip: 'dhcp', lease: '10.10.10.42', role: 'PC de la comptabilité' },
  'pc-salleb': { mac: 'bc24.1170.0b20', ip: 'dhcp', lease: '10.10.10.44', role: 'PC de la salle de réunion B' },
  'ap-etage2': { mac: '4cf5.dc01.2a31', ip: 'dhcp', lease: '10.10.30.6', role: 'borne Wi-Fi invités du 2e étage' },
  'srv-dhcp01': { mac: 'bc24.11a1.0547', ip: '10.10.20.47/24', gw: '10.10.20.1', scopes: ['10.10.10.0/24', '10.10.30.0/24'], role: 'serveur DHCP central (Kea)' },
  'web01': { mac: 'bc24.11a1.0080', ip: '10.10.20.80/24', gw: '10.10.20.1', role: 'serveur web de la billetterie' },
  'caisse01': { mac: '00e0.4c68.0151', ip: 'dhcp', role: 'caisse enregistreuse' },
  'caisse02': { mac: '00e0.4c68.0152', ip: 'dhcp', role: 'caisse enregistreuse' },
  'cam-entree': { mac: 'a41a.3a7c.0020', ip: '10.55.0.20/24', gw: '10.55.0.1', role: 'caméra de l\'entrée (adresse fixe)' },
  'borne-n01': { mac: '0004.f2b1.4001', ip: 'dhcp', role: 'borne de contrôle d\'accès, tribune nord' },
  'borne-s01': { mac: '0004.f2b1.4002', ip: 'dhcp', role: 'borne de contrôle d\'accès, tribune sud' },
  'pc-presse01': { mac: '3c22.fb90.4501', ip: 'dhcp', role: 'poste de la tribune de presse' },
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
const isFiber = (d, ifn) => /^Te/.test(ifn) || (d && d.model && /CX/.test(d.model) && /^Gi1\/1\//.test(ifn));
const speedOf = ifn => /^Te/.test(ifn) ? 10000 : 1000;

// ================================================================ fabrication des équipements
function mkPort() {
  return { desc: '', shut: false, sw: true, mode: 'auto', nonego: false, acc: 1, voice: null, native: 1, allowed: null, cg: null,
    stp: { pf: null, bg: null, bf: null, guard: null, cost: {}, prio: {} },
    ps: { on: false, max: 1, viol: 'shutdown', sticky: false, macs: [], aging: 0 },
    storm: { bc: null, mc: null, uc: null, action: null }, snTrust: false, snRate: null, daiTrust: false, daiRate: null,
    udld: null, ip: null, mask: null, helper: [], relayTrust: false, err: null, errAt: 0, viol: 0, last: null, vseen: [] };
}
function mkSw(name) {
  const hw = HW[name];
  const d = { kind: 'sw', name, host: 'Switch', model: hw.model, l3: !!hw.l3, mac: hw.mac, ifs: {},
    vlans: { 1: { name: 'default' }, 1002: { name: 'fddi-default', unsup: true }, 1003: { name: 'token-ring-default', unsup: true }, 1004: { name: 'fddinet-default', unsup: true }, 1005: { name: 'trnet-default', unsup: true } },
    vtp: { mode: 'server', domain: '', ver: 1, rev: 0 },
    stp: { mode: 'rapid-pvst', prio: {}, mst: { name: '', rev: 0, map: {}, prio: {} }, pcm: 'short', pfDef: false, bgDef: false, bfDef: false, lgDef: false, off: [] },
    err: { causes: [], interval: 300 }, snoop: { on: false, vlans: [], opt82: true }, dai: { vlans: [], filt: {}, validate: [] }, arpAcl: {},
    udld: null, lb: 'src-dst-ip', routing: false, routes: [], dgw: null, pools: {}, excl: [], relayTrustAll: false,
    log: [], saved: true, cdp: true };
  hw.ports.forEach(p => { d.ifs[p] = mkPort(); });
  d.ifs.Vl1 = Object.assign(mkPort(), { sw: false, svi: true, shut: true });
  return d;
}
function mkRt(name) {
  const hw = HW[name];
  const d = { kind: 'rt', name, host: 'Router', model: hw.model, mac: hw.mac, ifs: {}, pools: {}, excl: [], routes: [], relayTrustAll: false, log: [], saved: true, cdp: true };
  hw.ports.forEach(p => { d.ifs[p] = { desc: '', shut: true, ip: null, mask: null, helper: [], encap: null, relayTrust: false }; });
  return d;
}
const ifMac = (d, ifn) => { const hw = HW[d.name]; const k = hw.ports.indexOf(ifn.split('.')[0]); return macAdd(d.mac, k >= 0 ? k + 1 : (ifn.startsWith('Vl') ? 0x40 + (+ifn.slice(2) % 64) : 0x3f)); };

// ================================================================ création, sérialisation
const ev = (L, k, o) => { L.ev.push(Object.assign({ k, t: L.t }, o)); if (L.ev.length > 300) L.ev.splice(0, L.ev.length - 300); };
function emit(L, dn, line) {
  const d = L.D[dn]; if (!d || !d.log) return; const s = stamp(L) + line;
  d.log.push(s); if (d.log.length > 200) d.log.splice(0, d.log.length - 200);
  if (!L.quiet && L.R[dn]) L.R[dn].out.push(s);
}
function createLab(spec) {
  const net = spec.net || {};
  const L = { D: {}, R: {}, ev: [], t: 0, seq: 0, links: [], uni: [], st: { prev: {}, since: {}, rl: {}, arp: [] }, quiet: true, boot: true, c: null, spec: { id: spec.id } };
  for (const n of net.devs || []) {
    const hw = HW[n];
    if (hw && hw.kind === 'sw') L.D[n] = mkSw(n);
    else if (hw && hw.kind === 'rt') L.D[n] = mkRt(n);
    else if (hw && hw.kind === 'dumb') L.D[n] = { kind: 'dumb', name: n, model: hw.model };
    else if (HOSTS[n]) L.D[n] = { kind: 'host', name: n };
  }
  L.links = (net.links || []).map(l => ({ a: { d: l[0], p: l[1] }, b: { d: l[2], p: l[3] } })).filter(l => L.D[l.a.d] && L.D[l.b.d]);
  L.uni = (net.uni || []).map(u => u[0] + '|' + u[1]);
  for (const [n, cfg] of Object.entries(net.cfg || {})) {
    if (!L.D[n]) continue;
    const S = iosSession(L, n); S.mode = 'conf';
    for (const line of cfg.split('\n')) { const t = line.trim(); if (t && t !== '!') iosExec(S, line); }
    L.D[n].saved = true;
  }
  if (typeof spec.setup === 'function') spec.setup(L);
  L.boot = false; L.init = true; compute(L); L.init = false;
  for (const d of Object.values(L.D)) if (d.log) d.log.length = 0;
  for (const r of Object.values(L.R)) r.out.length = 0;
  L.quiet = false; L.ev = [];
  return L;
}
function snapshot(L) { return JSON.stringify({ v: 1, D: L.D, ev: L.ev, t: L.t, seq: L.seq, st: L.st }); }
function restore(spec, snap) {
  const L = createLab(spec);
  let s = snap; if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } }
  if (!s || s.v !== 1 || !s.D) return L;
  L.D = s.D; L.ev = s.ev || []; L.t = s.t || 0; L.seq = s.seq || 0; L.st = Object.assign({ prev: {}, since: {}, rl: {}, arp: [] }, s.st || {});
  L.quiet = true; compute(L); L.quiet = false;
  for (const r of Object.values(L.R)) r.out.length = 0;
  return L;
}

// ================================================================ état dérivé : couche physique et agrégats
const devs = (L, k) => Object.values(L.D).filter(d => !k || d.kind === k);
const PK = (d, p) => d + '|' + p;
function linkOf(L, d, p) { for (const l of L.links) { if (l.a.d === d && l.a.p === p) return { me: l.a, peer: l.b, l }; if (l.b.d === d && l.b.p === p) return { me: l.b, peer: l.a, l }; } return null; }
function adminUp(L, d, p) {
  const D = L.D[d]; if (!D) return false;
  if (D.kind === 'host' || D.kind === 'dumb') return true;
  const i = D.ifs[p]; return !!i && !i.shut && !i.err;
}
// les ports « logiques » d'un commutateur vus par STP : Po (s'il a au moins un membre agrégé) et ports physiques non agrégés
function computePhys(L, c) {
  c.P = {}; c.po = {};
  for (const l of L.links) {
    const up = adminUp(L, l.a.d, l.a.p) && adminUp(L, l.b.d, l.b.p);
    for (const [me, peer] of [[l.a, l.b], [l.b, l.a]]) c.P[PK(me.d, me.p)] = { up, peer, link: l, lacp: null, po: null };
  }
  // agrégation
  for (const d of devs(L, 'sw')) {
    const groups = {};
    for (const [ifn, i] of Object.entries(d.ifs)) if (i.cg && !i.err) (groups[i.cg.id] ||= []).push(ifn);
    for (const [gid, mem] of Object.entries(groups)) {
      const po = 'Po' + gid, poI = d.ifs[po]; const st = { mem: {}, up: false, partner: null, reason: {} };
      c.po[PK(d.name, po)] = st;
      const proto = m => m === 'active' || m === 'passive' ? 'LACP' : m === 'desirable' || m === 'auto' ? 'PAgP' : 'on';
      let partnerDev = null;
      for (const ifn of mem.sort(ifSort)) {
        const i = d.ifs[ifn], P = c.P[PK(d.name, ifn)];
        if (!P || !P.up) { st.mem[ifn] = 'D'; continue; }
        const pd = L.D[P.peer.d]; const pi = pd && pd.kind === 'sw' ? pd.ifs[P.peer.p] : null;
        const my = i.cg.mode, his = pi && pi.cg ? pi.cg.mode : null;
        let f;
        if (my === 'on') f = his === 'on' ? 'P' : 'P';
        else if (!his) f = 'I';
        else if (proto(my) !== proto(his)) f = 'I';
        else if (proto(my) === 'LACP') f = (my === 'active' || his === 'active') ? 'P' : 'I';
        else f = (my === 'desirable' || his === 'desirable') ? 'P' : 'I';
        if (f === 'P' && pd && pd.kind === 'sw') { if (!partnerDev) partnerDev = P.peer.d; else if (partnerDev !== P.peer.d) f = 's'; }
        if (f === 'P' && poI && !sameL2(i, poI)) { f = 's'; st.reason[ifn] = diffReason(i, poI); }
        st.mem[ifn] = f;
      }
      st.partner = partnerDev; st.up = Object.values(st.mem).includes('P');
      for (const [ifn, f] of Object.entries(st.mem)) { const P = c.P[PK(d.name, ifn)]; if (P) { P.po = po; P.lacp = f; } }
    }
  }
}
function sameL2(a, b) { return a.mode === b.mode && a.acc === b.acc && a.native === b.native && JSON.stringify(a.allowed) === JSON.stringify(b.allowed) && a.sw === b.sw; }
function diffReason(a, b) {
  if (a.mode !== b.mode) return 'switchport mode is different';
  if (JSON.stringify(a.allowed) !== JSON.stringify(b.allowed)) return 'vlan mask is different';
  if (a.native !== b.native) return 'native vlan is different';
  return 'access vlan is different';
}
// port logique d'un port physique (Po si agrégé)
function logical(L, dn, ifn) { const P = L.c.P[PK(dn, ifn)]; return P && P.lacp === 'P' ? P.po : ifn; }
// pair logique : pour un Po, le Po du voisin (si ses membres y sont agrégés) ; sinon le port physique du voisin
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
// configuration effective d'un port logique (le Po porte la configuration L2 de l'agrégat)
const cfgOf = (d, lp) => d.ifs[lp] || mkPort();

// ================================================================ DTP : mode opérationnel
function dtp(a, b, peerKind) {
  // a, b : configurations de port ; peerKind : 'sw' | 'rt' | 'host' | 'dumb'
  if (!a.sw) return 'routed';
  if (a.mode === 'access') return 'access';
  if (a.mode === 'trunk') return 'trunk';
  if (peerKind !== 'sw' || !b || !b.sw) return 'access';
  const sends = x => x.mode === 'desirable' || x.mode === 'auto' || (x.mode === 'trunk' && !x.nonego);
  if (a.mode === 'desirable') return (b.mode === 'desirable' || b.mode === 'auto' || (b.mode === 'trunk' && !b.nonego)) ? 'trunk' : 'access';
  if (a.mode === 'auto') return (b.mode === 'desirable' || (b.mode === 'trunk' && !b.nonego)) && sends(b) ? 'trunk' : 'access';
  return 'access';
}
function computeOper(L, c) {
  c.O = {};
  for (const d of devs(L, 'sw')) {
    const lps = new Set();
    for (const ifn of Object.keys(d.ifs)) { if (ifn.startsWith('Vl')) continue; const P = c.P[PK(d.name, ifn)]; if (!P) continue; lps.add(logical(L, d.name, ifn)); }
    for (const lp of lps) {
      const up = lpUp(L, d.name, lp); if (!up) { c.O[PK(d.name, lp)] = { up: false }; continue; }
      const pr = peerLogical(L, d.name, lp); const pd = pr && L.D[pr.d];
      const a = cfgOf(d, lp), b = pd && pd.kind === 'sw' ? cfgOf(pd, pr.p) : null;
      const mode = dtp(a, b, pd ? pd.kind : 'host');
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
    if (o.up && o.mode === 'access') { if (vlanOk(d, i.acc)) { x.vl = [i.acc]; x.untag = i.acc; } }
    else if (o.up && o.mode === 'trunk') { const al = i.allowed || ALLV; x.vl = al.filter(v => vlanOk(d, v)); x.untag = x.vl.includes(i.native) ? i.native : null; x.native = i.native; }
    c.V[k] = x;
  }
  // incohérences sur les liens entre commutateurs
  c.native = [];
  for (const [k, o] of Object.entries(c.O)) {
    if (!o.up || o.pk !== 'sw' || !o.peer) continue; const [dn, lp] = k.split('|');
    const pk = PK(o.peer.d, o.peer.p); const me = c.V[k], him = c.V[pk]; if (!him) continue;
    const a = cfgOf(L.D[dn], lp), b = cfgOf(L.D[o.peer.d], o.peer.p);
    if (o.mode === 'trunk' && c.O[pk].mode === 'trunk' && a.native !== b.native) {
      me.inc[a.native] = 'PVID'; me.inc[b.native] = 'PVID';
      if (dn < o.peer.d) c.native.push({ a: { d: dn, p: lp, n: a.native }, b: { d: o.peer.d, p: o.peer.p, n: b.native } });
    }
    if (o.mode === 'access' && c.O[pk].mode === 'trunk') me.inc[a.acc] = 'TYPE';
  }
}
// le lien entre deux ports logiques transporte-t-il le VLAN v (dans les deux sens) ?
function carries(L, dn, lp, v) {
  const c = L.c, o = c.O[PK(dn, lp)], x = c.V[PK(dn, lp)]; if (!o || !o.up || !x || !x.vl.includes(v) || x.inc[v]) return false;
  const pr = o.peer; if (!pr) return false; const pd = L.D[pr.d];
  if (pd.kind === 'sw') { const y = c.V[PK(pr.d, pr.p)], po = c.O[PK(pr.d, pr.p)]; if (!y || !po || !po.up || y.inc[v]) return false; if (o.mode !== po.mode) return false; return y.vl.includes(v); }
  if (pd.kind === 'rt') return !!rtSubFor(L, pr.d, pr.p, v, x);
  return x.untag === v; // poste, objet, commutateur non administrable : trames sans étiquette
}
// sous-interface du routeur qui reçoit le VLAN v du commutateur (x = transport côté commutateur)
function rtSubFor(L, rn, phys, v, x) {
  const r = L.D[rn]; if (!r || r.ifs[phys].shut) return null;
  const subs = Object.keys(r.ifs).filter(n => n.startsWith(phys + '.') && !r.ifs[n].shut && r.ifs[n].encap);
  if (x.mode === 'access' || v === x.untag) {
    const nat = subs.find(n => r.ifs[n].encap.native); if (nat) return nat;
    if (x.mode === 'access' && !subs.length) return r.ifs[phys].ip != null ? phys : null;
    if (r.ifs[phys].ip != null) return phys;
    return null;
  }
  return subs.find(n => r.ifs[n].encap.v === v && !r.ifs[n].encap.native) || null;
}

// ================================================================ spanning tree : paramètres de port
const physOf = (L, dn, lp) => { if (!lp.startsWith('Po')) return [lp]; const st = L.c.po[PK(dn, lp)]; return st ? Object.keys(st.mem).filter(m => st.mem[m] === 'P') : []; };
function bwOf(L, dn, lp) { return physOf(L, dn, lp).reduce((a, m) => a + speedOf(m), 0) || speedOf(lp); }
function defCost(bw, long) {
  if (long) return Math.round(2e7 / bw);
  return bw >= 20000 ? 1 : bw >= 4000 ? 2 : bw >= 2000 ? 3 : bw >= 1000 ? 4 : 19;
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
const regionKey = d => d.stp.mode === 'mst' ? d.stp.mst.name + '|' + d.stp.mst.rev + '|' + JSON.stringify(Object.keys(d.stp.mst.map).sort().map(k => [k, d.stp.mst.map[k]]).filter(x => x[1].length)) : null;
function pfOper(d, lp, mode) {
  const i = cfgOf(d, lp);
  if (i.stp.pf === 'disable') return false;
  if (i.stp.pf === 'trunk') return mode === 'trunk' || mode === 'access';
  if (i.stp.pf === 'edge') return mode === 'access';
  return !!d.stp.pfDef && mode === 'access';
}
function bgOper(d, lp, mode) { const i = cfgOf(d, lp); if (i.stp.bg === 'enable') return true; if (i.stp.bg === 'disable') return false; return !!d.stp.bgDef && pfOper(d, lp, mode); }
function lgOper(d, lp, mode) { const i = cfgOf(d, lp); if (i.stp.guard === 'loop') return true; if (i.stp.guard) return false; return !!d.stp.lgDef && !pfOper(d, lp, mode); }

// ================================================================ spanning tree : calcul d'un arbre
const cmpV = (a, b) => { for (let k = 0; k < a.length; k++) { if (a[k] < b[k]) return -1; if (a[k] > b[k]) return 1; } return 0; };
function runSTP(T, ignoreUni) {
  const { br, P, segs } = T;
  const heard = P.map((p, pi) => { if (p.filt || p.deaf) return []; const s = segs[p.seg]; return s.ports.filter(qi => qi !== pi && !P[qi].filt && (ignoreUni || !s.uni.has(qi))); });
  const V = {}; for (const b in br) V[b] = { root: br[b].bid, cost: 0, rp: -1 };
  const mine = {}; P.forEach((p, pi) => { (mine[p.dev] ||= []).push(pi); });
  for (let it = 0; it < 60; it++) {
    let ch = false;
    for (const b in br) {
      let best = [br[b].bid, 0, br[b].bid, '', ''], rp = -1;
      for (const pi of mine[b] || []) {
        const p = P[pi];
        for (const qi of heard[pi]) { const q = P[qi]; if (q.dev === b) continue; const w = V[q.dev]; const cand = [w.root, w.cost + p.cost, br[q.dev].bid, q.pid, p.pid]; if (cmpV(cand, best) < 0) { best = cand; rp = pi; } }
      }
      if (best[0] !== V[b].root || best[1] !== V[b].cost || rp !== V[b].rp) { V[b] = { root: best[0], cost: best[1], rp }; ch = true; }
    }
    if (!ch) break;
  }
  const roles = P.map((p, pi) => {
    const b = p.dev, v = V[b];
    if (v.rp === pi) return 'Root';
    const my = [v.root, v.cost, br[b].bid, p.pid]; let hb = null, hs = false;
    for (const qi of heard[pi]) { const q = P[qi], w = V[q.dev]; const hv = [w.root, w.cost, br[q.dev].bid, q.pid]; if (!hb || cmpV(hv, hb) < 0) { hb = hv; hs = q.dev === b; } }
    if (!hb || cmpV(my, hb) < 0) return 'Desg';
    return hs ? 'Back' : 'Altn';
  });
  const sup = P.map((p, pi) => { const v = V[p.dev]; const my = [v.root, v.cost, br[p.dev].bid, p.pid]; return heard[pi].some(qi => { const q = P[qi]; if (q.dev === p.dev) return false; const w = V[q.dev]; return cmpV([w.root, w.cost, br[q.dev].bid, q.pid], my) < 0; }); });
  return { V, roles, heard, sup };
}
// construit puis résout un arbre ; gère root guard (itératif) et loop guard (comparaison avec l'arbre « idéal »)
function solveTree(L, c, key, members, portsOf, bidOf) {
  const br = {}, P = [], segIdx = {}, segs = [];
  for (const dn of members) br[dn] = { bid: bidOf(L.D[dn]) };
  const seg = k => { if (segIdx[k] == null) { segIdx[k] = segs.length; segs.push({ ports: [], uni: new Set() }); } return segIdx[k]; };
  for (const dn of members) {
    const d = L.D[dn];
    for (const { lp, inc } of portsOf(d)) {
      const o = c.O[PK(dn, lp)], pr = o.peer, pd = pr && L.D[pr.d]; let sk;
      if (!inc && pd && pd.kind === 'sw' && br[pr.d]) sk = [PK(dn, lp), PK(pr.d, pr.p)].sort().join('~');
      else if (!inc && pd && pd.kind === 'dumb') sk = 'dumb:' + pr.d;
      else sk = 'solo:' + PK(dn, lp);
      const i = cfgOf(d, lp);
      P.push({ id: PK(dn, lp), dev: dn, lp, cost: portCost(L, d, lp, key), pid: pidKey(portPrio(d, lp, key), portNum(d, lp)), seg: seg(sk), filt: i.stp.bf === 'enable', rg: i.stp.guard === 'root', lg: lgOper(d, lp, o.mode), pf: pfOper(d, lp, o.mode), bg: bgOper(d, lp, o.mode), inc: inc || null, deaf: false });
    }
  }
  P.forEach((p, k) => { segs[p.seg].ports.push(k); if (!p.lp.startsWith('Po') && L.uni.includes(p.id)) segs[p.seg].uni.add(k); });
  const T = { br, P, segs };
  let R;
  for (let it = 0; it < 6; it++) {
    R = runSTP(T, false); let more = false;
    P.forEach((p, pi) => { if (p.rg && !p.deaf && R.sup[pi]) { p.deaf = true; p.rgInc = true; more = true; } });
    if (!more) break;
  }
  const hasUni = segs.some(s => s.uni.size);
  const I = hasUni ? runSTP(T, true) : R;
  const out = {};
  for (const dn of members) {
    const v = R.V[dn]; const rp = v.rp >= 0 ? P[v.rp].lp : null;
    out[dn] = { key, bid: br[dn].bid, root: v.root, cost: v.cost, rp, ports: {} };
  }
  P.forEach((p, pi) => {
    let role = R.roles[pi], inc = p.inc;
    if (p.rgInc) inc = 'ROOT';
    else if (p.lg && R.heard[pi].length === 0 && hasUni && ['Root', 'Altn'].includes(I.roles[pi])) inc = 'LOOP';
    const edge = p.pf && R.heard[pi].length === 0;
    out[p.dev].ports[p.lp] = { role: inc ? 'Desg' : role, inc, cost: p.cost, pid: p.pid, edge, heard: R.heard[pi].length, bg: p.bg, filt: p.filt };
  });
  return out;
}
// mémorise l'instant où un port passe dans un rôle « transmetteur » (temporisations de 802.1D)
function track(L, dn, key, lp, x) {
  const k = dn + '|' + lp + '|' + key, f = !x.inc && (x.role === 'Desg' || x.role === 'Root');
  if (f && L.st.rl[k] !== 1) L.st.since[k] = L.init ? -1e6 : L.t;
  L.st.rl[k] = f ? 1 : 0;
}
function stateOf(L, dn, key, lp, x) {
  const d = L.D[dn];
  if (x.inc) return 'BKN';
  if (x.role === 'Altn' || x.role === 'Back') return 'BLK';
  if (d.stp.mode === 'pvst' && !x.edge) {
    const k = dn + '|' + lp + '|' + key, since = L.st.since[k];
    const dt = L.t - (since == null ? -1e6 : since);
    if (dt < 15) return 'LIS'; if (dt < 30) return 'LRN';
  }
  return 'FWD';
}
function computeStp(L, c) {
  c.stp = {}; c.bnd = {};
  const sws = devs(L, 'sw'); sws.forEach(d => { c.stp[d.name] = {}; });
  const lpsOf = d => Object.keys(c.O).filter(k => k.startsWith(d.name + '|') && c.O[k].up && c.O[k].mode !== 'routed').map(k => k.split('|')[1]);
  const allV = new Set(); sws.forEach(d => Object.keys(d.vlans).forEach(v => { if (vlanOk(d, +v)) allV.add(+v); }));
  const anyPvst = sws.some(d => d.stp.mode !== 'mst'), anyMst = sws.some(d => d.stp.mode === 'mst');
  const store = (res, key) => { for (const [dn, t] of Object.entries(res)) { for (const [lp, x] of Object.entries(t.ports)) { track(L, dn, key, lp, x); x.sts = stateOf(L, dn, key, lp, x); } c.stp[dn][key] = t; } };
  if (anyPvst) for (const v of [...allV].sort((a, b) => a - b)) {
    const mem = sws.filter(d => vlanOk(d, v) && !(d.stp.mode !== 'mst' && d.stp.off.includes(v))).map(d => d.name);
    if (!mem.length) continue;
    const res = solveTree(L, c, 'v' + v, mem,
      d => lpsOf(d).filter(lp => c.V[PK(d.name, lp)] && c.V[PK(d.name, lp)].vl.includes(v)).map(lp => ({ lp, inc: c.V[PK(d.name, lp)].inc[v] || null })),
      d => d.stp.mode === 'mst' ? bidKey(mstPrio(d, 0), d.mac) : bidKey(pvstPrio(d, v) + v, d.mac));
    for (const dn of Object.keys(res)) if (L.D[dn].stp.mode === 'mst') delete res[dn];
    store(res, 'v' + v);
  }
  if (anyMst) {
    const mem = sws.map(d => d.name);
    const res = solveTree(L, c, 'm0', mem, d => lpsOf(d).filter(lp => ['access', 'trunk'].includes(c.O[PK(d.name, lp)].mode)).map(lp => ({ lp, inc: c.O[PK(d.name, lp)].mode === 'access' && c.V[PK(d.name, lp)].inc[cfgOf(d, lp).acc] === 'TYPE' ? 'TYPE' : null })),
      d => d.stp.mode === 'mst' ? bidKey(mstPrio(d, 0), d.mac) : bidKey(pvstPrio(d, 1) + 1, d.mac));
    for (const dn of Object.keys(res)) if (L.D[dn].stp.mode !== 'mst') delete res[dn];
    store(res, 'm0');
    // régions et instances
    const regions = {};
    for (const d of sws) if (d.stp.mode === 'mst') (regions[regionKey(d)] ||= []).push(d.name);
    for (const d of sws) if (d.stp.mode === 'mst') for (const lp of lpsOf(d)) {
      const o = c.O[PK(d.name, lp)]; const pd = o.peer && L.D[o.peer.d];
      if (pd && pd.kind === 'sw' && (pd.stp.mode !== 'mst' || regionKey(pd) !== regionKey(d))) c.bnd[PK(d.name, lp)] = pd.stp.mode !== 'mst' ? 'PVST' : 'RSTP';
    }
    for (const [rk, rm] of Object.entries(regions)) {
      const insts = new Set(); rm.forEach(n => Object.entries(L.D[n].stp.mst.map).forEach(([i, l]) => { if (l.length) insts.add(+i); }));
      for (const inst of insts) {
        const res = solveTree(L, c, 'm' + inst, rm, d => lpsOf(d).filter(lp => !c.bnd[PK(d.name, lp)] && ['access', 'trunk'].includes(c.O[PK(d.name, lp)].mode)).map(lp => ({ lp, inc: null })),
          d => bidKey(mstPrio(d, inst) + inst, d.mac));
        store(res, 'm' + inst);
      }
    }
  }
  // les ports frontière d'une région suivent l'état du CIST dans toutes les instances
}
// état STP d'un port logique pour un VLAN donné
function vstate(L, dn, lp, v) {
  const d = L.D[dn], s = L.c.stp[dn] || {};
  if (d.stp.mode === 'mst') { const inst = mstInst(d, v); const t = inst > 0 && !L.c.bnd[PK(dn, lp)] && s['m' + inst] ? s['m' + inst] : s.m0; return t ? t.ports[lp] || null : null; }
  if (d.stp.off.includes(v)) return { role: 'Desg', sts: 'FWD', nostp: true };
  const t = s['v' + v]; return t ? t.ports[lp] || null : null;
}
function vfwd(L, dn, lp, v) {
  const x = L.c.V[PK(dn, lp)]; if (!x || !x.up || !x.vl.includes(v) || x.inc[v]) return false;
  const s = vstate(L, dn, lp, v); return !!s && s.sts === 'FWD';
}

// ================================================================ ports mis en err-disable
const ERRC = ['arp-inspection', 'bpduguard', 'channel-misconfig', 'dhcp-rate-limit', 'dtp-flap', 'link-flap', 'loopback', 'psecure-violation', 'security-violation', 'storm-control', 'udld'];
function errdis(L, dn, ifn, cause, pre) {
  const d = L.D[dn], i = d.ifs[ifn]; if (!i || i.err) return;
  i.err = cause; i.errAt = L.t;
  for (const m of pre || []) emit(L, dn, m);
  emit(L, dn, `%PM-4-ERR_DISABLE: ${cause} error detected on ${ifn}, putting ${ifn} in err-disable state`);
}
function udldMode(d, ifn) { const i = d.ifs[ifn]; if (!i) return null; if (i.udld === 'disable') return null; if (i.udld) return i.udld; return isFiber(d, ifn) && d.udld ? (d.udld === 'aggressive' ? 'aggressive' : 'normal') : null; }
// passe physique : EtherChannel guard, UDLD, sécurité de port ; renvoie vrai si un port vient de tomber
function errPassPhys(L, c) {
  let hit = false; c.udld = {}; c.ps = {};
  // EtherChannel guard : un côté « on » face à un voisin qui ne s'agrège pas
  for (const d of devs(L, 'sw')) for (const [ifn, i] of Object.entries(d.ifs)) {
    if (!i.cg || i.cg.mode !== 'on' || i.err) continue; const P = c.P[PK(d.name, ifn)]; if (!P || !P.up) continue;
    const pd = L.D[P.peer.d]; if (!pd || pd.kind !== 'sw') continue; const pi = pd.ifs[P.peer.p];
    if (!pi.cg || pi.cg.mode !== 'on') {
      for (const m of Object.keys(d.ifs).filter(x => d.ifs[x].cg && d.ifs[x].cg.id === i.cg.id)) errdis(L, d.name, m, 'channel-misconfig', m === ifn ? [`%SPANTREE-2-CHNL_MISCFG: Detected loop due to etherchannel misconfiguration of Po${i.cg.id} ${ifn}`] : []);
      hit = true;
    }
  }
  if (hit) return true;
  // UDLD sur les liens unidirectionnels
  for (const l of L.links) {
    const A = L.D[l.a.d], B = L.D[l.b.d]; if (A.kind !== 'sw' || B.kind !== 'sw') continue;
    if (!adminUp(L, l.a.d, l.a.p) || !adminUp(L, l.b.d, l.b.p)) continue;
    const ma = udldMode(A, l.a.p), mb = udldMode(B, l.b.p);
    const lossA = L.uni.includes(PK(l.a.d, l.a.p)), lossB = L.uni.includes(PK(l.b.d, l.b.p));
    for (const [me, mm, other, loss] of [[l.a, ma, mb, lossA || lossB], [l.b, mb, ma, lossA || lossB]]) {
      if (!mm) { c.udld[PK(me.d, me.p)] = null; continue; }
      if (!other) { c.udld[PK(me.d, me.p)] = { mode: mm, st: 'Unknown', nb: false }; continue; }
      if (!loss) { c.udld[PK(me.d, me.p)] = { mode: mm, st: 'Bidirectional', nb: true }; continue; }
      if (mm === 'aggressive') { errdis(L, me.d, me.p, 'udld', [`%UDLD-4-UDLD_PORT_DISABLED: UDLD disabled interface ${me.p}, aggressive mode failure detected`]); hit = true; }
      else c.udld[PK(me.d, me.p)] = { mode: mm, st: 'Undetermined', nb: true };
    }
  }
  if (hit) return true;
  // sécurité de port
  for (const d of devs(L, 'sw')) for (const [ifn, i] of Object.entries(d.ifs)) {
    if (!i.ps.on || i.err || !i.sw || !(i.mode === 'access' || i.mode === 'trunk')) continue;
    const P = c.P[PK(d.name, ifn)]; if (!P || !P.up) { c.ps[PK(d.name, ifn)] = { dyn: [], blocked: [] }; continue; }
    const seen = macsBehind(L, P.peer).map(m => ({ mac: m, vlan: i.mode === 'access' ? i.acc : i.native }));
    const dyn = [], blocked = []; let changed = false;
    for (const m of seen) {
      if (i.ps.macs.some(x => x.mac === m.mac) || dyn.includes(m.mac)) continue;
      if (i.ps.macs.length + dyn.length < i.ps.max) {
        if (i.ps.sticky) { i.ps.macs.push({ mac: m.mac, vlan: m.vlan, sticky: true }); d.saved = false; } else dyn.push(m.mac);
        continue;
      }
      blocked.push(m.mac);
      if (!i.vseen.includes(m.mac)) {
        i.vseen.push(m.mac); i.viol++; i.last = m.mac + ':' + m.vlan; changed = true;
        if (i.ps.viol !== 'protect') emit(L, d.name, `%PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address ${m.mac} on port ${longIf(ifn)}.`);
        if (i.ps.viol === 'shutdown') { errdis(L, d.name, ifn, 'psecure-violation'); hit = true; }
      }
    }
    c.ps[PK(d.name, ifn)] = { dyn, blocked, changed };
    if (hit) return true;
  }
  return false;
}
// adresses MAC sources vues derrière un port (poste, VM en pont, postes derrière un mini-commutateur)
function macsBehind(L, peer) {
  const pd = L.D[peer.d]; if (!pd) return [];
  if (pd.kind === 'host') { const h = HOSTS[peer.d]; return [h.mac, ...(h.vm ? [h.vm] : [])]; }
  if (pd.kind === 'dumb') { const out = []; for (const l of L.links) for (const [x, y] of [[l.a, l.b], [l.b, l.a]]) if (x.d === peer.d && L.D[y.d].kind === 'host') out.push(HOSTS[y.d].mac); return out; }
  return [];
}
// BPDU Guard : un port qui entend une BPDU passe en err-disable (tous les ports fautifs en même temps)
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
function stormPass(L, c) {
  let hit = false;
  for (const [v, s] of Object.entries(c.storm)) {
    for (const [dn, lp] of s.ports) {
      const d = L.D[dn]; for (const ph of physOf(L, dn, lp).length ? physOf(L, dn, lp) : [lp]) {
        const i = d.ifs[ph]; if (!i || i.storm.bc == null) continue;
        if (i.storm.action === 'shutdown') { errdis(L, dn, ph, 'storm-control', [`%STORM_CONTROL-3-SHUTDOWN: A packet storm was detected on ${ph}. The interface has been disabled.`]); hit = true; }
        else { s.limited = true; s.filt = (s.filt || []).concat([[dn, ph]]); }
      }
    }
  }
  return hit;
}

// ================================================================ couche 3 : SVI, sous-interfaces, graphes par VLAN
function computeSvi(L, c) {
  for (const d of devs(L, 'sw')) for (const [ifn, i] of Object.entries(d.ifs)) {
    if (!ifn.startsWith('Vl')) continue; const v = +ifn.slice(2);
    const any = !i.shut && vlanOk(d, v) && Object.keys(c.O).some(k => k.startsWith(d.name + '|') && vfwd(L, d.name, k.split('|')[1], v));
    c.svi[PK(d.name, ifn)] = any;
  }
}
const pad4 = v => String(v).padStart(4, '0');
function rtUp(L, rn, ifn) { const r = L.D[rn], i = r.ifs[ifn]; const ph = ifn.split('.')[0]; if (!i || i.shut || r.ifs[ph].shut) return false; const P = L.c.P[PK(rn, ph)]; return !!P && P.up; }
function rtVlan(L, rn, ifn) {
  const ph = ifn.split('.')[0], P = L.c.P[PK(rn, ph)]; if (!P || !P.up) return null; const sd = L.D[P.peer.d]; if (!sd || sd.kind !== 'sw') return null;
  const lp = logical(L, P.peer.d, P.peer.p), x = L.c.V[PK(P.peer.d, lp)]; if (!x) return null;
  for (const v of x.vl) if (rtSubFor(L, rn, ph, v, x) === ifn && vfwd(L, P.peer.d, lp, v)) return v;
  return null;
}
function psAllows(L, dn, lp, mac) {
  const i = L.D[dn].ifs[lp]; if (!i || !i.ps || !i.ps.on) return true;
  return i.ps.macs.some(x => x.mac === mac) || ((L.c.ps[PK(dn, lp)] || {}).dyn || []).includes(mac);
}
const uniLink = (L, dn, lp, pr) => L.uni.includes(PK(dn, lp)) || L.uni.includes(PK(pr.d, pr.p));
function vgraph(L, v) {
  const c = L.c; if (c.G[v]) return c.G[v];
  const adj = {}; const add = (a, b, pa, pb) => { (adj[a] ||= []).push({ to: b, out: pa, in: pb }); (adj[b] ||= []).push({ to: a, out: pb, in: pa }); };
  for (const d of devs(L, 'sw')) {
    if (!vlanOk(d, v)) continue;
    for (const [k, o] of Object.entries(c.O)) {
      if (!k.startsWith(d.name + '|') || !o.up || !o.peer) continue; const lp = k.split('|')[1];
      if (!vfwd(L, d.name, lp, v)) continue; const pd = L.D[o.peer.d];
      if (pd.kind === 'sw') { if ((d.name < o.peer.d || (d.name === o.peer.d && lp < o.peer.p)) && vfwd(L, o.peer.d, o.peer.p, v) && carries(L, d.name, lp, v) && !uniLink(L, d.name, lp, o.peer)) add('S:' + d.name, 'S:' + o.peer.d, lp, o.peer.p); }
      else if (pd.kind === 'dumb') add('S:' + d.name, 'D:' + o.peer.d, lp, null);
      else if (pd.kind === 'host') { if (carries(L, d.name, lp, v) && psAllows(L, d.name, lp, HOSTS[o.peer.d].mac)) add('S:' + d.name, 'H:' + o.peer.d, lp, null); }
      else if (pd.kind === 'rt') { const sub = rtSubFor(L, o.peer.d, o.peer.p, v, c.V[k]); if (sub && rtUp(L, o.peer.d, sub)) add('S:' + d.name, 'R:' + o.peer.d + ':' + sub, lp, null); }
    }
    if (c.svi[PK(d.name, 'Vl' + v)]) add('S:' + d.name, 'V:' + d.name + ':Vl' + v, null, null);
  }
  for (const l of L.links) for (const [x, y] of [[l.a, l.b], [l.b, l.a]]) if (L.D[x.d].kind === 'dumb' && L.D[y.d].kind === 'host' && adj['D:' + x.d]) add('D:' + x.d, 'H:' + y.d, null, null);
  return c.G[v] = adj;
}
// chemin le plus court entre deux nœuds d'un VLAN : [{ node, in, out }]
function path(L, v, A, B) {
  const adj = vgraph(L, v); if (A === B) return [{ node: A, in: null, out: null }]; if (!adj[A] || !adj[B]) return null;
  const prev = { [A]: null }, q = [A];
  while (q.length) { const x = q.shift(); if (x === B) break; for (const e of adj[x]) if (!(e.to in prev)) { prev[e.to] = { from: x, e }; q.push(e.to); } }
  if (!(B in prev)) return null;
  const steps = []; let x = B, inP = null;
  while (x !== A) { const p = prev[x]; steps.unshift({ node: x, in: p.e.in, out: null }); x = p.from; }
  steps.unshift({ node: A, in: null, out: null });
  for (let k = 0; k < steps.length - 1; k++) { const nx = steps[k + 1]; const e = adj[steps[k].node].find(z => z.to === nx.node && z.in === nx.in); steps[k].out = e ? e.out : null; }
  return steps;
}
// informations d'adressage d'un nœud (poste, SVI, sous-interface)
function epInfo(L, node) {
  const [k, a, b] = node.split(':');
  if (k === 'H') { const H = HOSTS[a]; const v = hostVlan(L, a); if (H.ip === 'dhcp') { const l = L.c.lease[a]; return { kind: 'H', dev: a, v, ip: l ? l.ip : null, mask: l ? l.mask : 0, gw: l ? l.gw : null, mac: H.mac }; } const [ip, len] = H.ip.split('/'); return { kind: 'H', dev: a, v, ip: ip2n(ip), mask: maskOf(+len), gw: H.gw ? ip2n(H.gw) : null, mac: H.mac }; }
  if (k === 'V') { const d = L.D[a], i = d.ifs[b]; return { kind: 'V', dev: a, ifn: b, v: +b.slice(2), ip: i.ip, mask: i.mask, mac: ifMac(d, b) }; }
  if (k === 'R') { const d = L.D[a], i = d.ifs[b]; return { kind: 'R', dev: a, ifn: b, v: rtVlan(L, a, b), ip: i.ip, mask: i.mask, mac: ifMac(d, b) }; }
  return null;
}
function hostVlan(L, h) {
  const lk = linkOf(L, h, 'eth0') || L.links.map(l => l.a.d === h ? { me: l.a, peer: l.b } : l.b.d === h ? { me: l.b, peer: l.a } : null).find(Boolean); if (!lk) return null;
  const pd = L.D[lk.peer.d];
  if (pd.kind === 'sw') { const lp = logical(L, lk.peer.d, lk.peer.p); const x = L.c.V[PK(lk.peer.d, lp)]; return x && x.up ? x.untag : null; }
  if (pd.kind === 'dumb') { for (const l of L.links) for (const [m, y] of [[l.a, l.b], [l.b, l.a]]) if (m.d === lk.peer.d && L.D[y.d].kind === 'sw') { const lp = logical(L, y.d, y.p); const x = L.c.V[PK(y.d, lp)]; if (x && x.up && x.untag != null) return x.untag; } }
  return null;
}
// DAI : l'ARP émis par un nœud est-il accepté à l'entrée d'un port non fiable ?
function arpOk(L, S, port, node, v) {
  const d = L.D[S]; if (!d.dai.vlans.includes(v) || !port) return true;
  const i = cfgOf(d, port); if (i.daiTrust) return true;
  const e = epInfo(L, node); if (!e || e.ip == null) return false;
  if ((L.c.bind[S] || []).some(x => x.mac === e.mac && x.ip === e.ip && x.vlan === v && x.port === port)) return true;
  const acl = d.dai.filt[v]; if (acl && (d.arpAcl[acl] || []).some(x => x.ip === e.ip && x.mac === e.mac)) return true;
  if (!L.c.daiDeny.some(x => x.S === S && x.mac === e.mac)) L.c.daiDeny.push({ S, port, v, mac: e.mac, ip: e.ip });
  return false;
}
// joignabilité L2 dans un VLAN, DAI compris
function l2(L, v, A, B) {
  if (L.c.storm[v]) return null;
  const p = path(L, v, A, B); if (!p) return null;
  for (let k = 0; k < p.length; k++) {
    const n = p[k].node; if (!n.startsWith('S:')) continue; const S = n.slice(2);
    if (!arpOk(L, S, p[k].in, A, v) || !arpOk(L, S, p[k].out, B, v)) return null;
  }
  return p;
}
function deliver(L, v, from, ip) {
  if (v == null) return null; const adj = vgraph(L, v);
  for (const n of Object.keys(adj)) {
    if (!/^[HVR]:/.test(n)) continue; const e = epInfo(L, n);
    if (e && e.ip === ip && e.v === v) { if (n === from || l2(L, v, from, n)) return n; }
  }
  return null;
}
function l3ifs(L, dn) {
  const d = L.D[dn], out = []; if (!d) return out;
  if (d.kind === 'sw') for (const [ifn, i] of Object.entries(d.ifs)) if (ifn.startsWith('Vl') && i.ip != null && L.c.svi[PK(dn, ifn)]) out.push({ ifn, ip: i.ip, mask: i.mask, v: +ifn.slice(2), node: 'V:' + dn + ':' + ifn });
  if (d.kind === 'rt') for (const [ifn, i] of Object.entries(d.ifs)) if (i.ip != null && rtUp(L, dn, ifn)) { const v = rtVlan(L, dn, ifn); if (v != null) out.push({ ifn, ip: i.ip, mask: i.mask, v, node: 'R:' + dn + ':' + ifn }); }
  return out;
}
const routing = d => d.kind === 'rt' || !!d.routing;
function routeFrom(L, dn, dst, depth, via) {
  if (depth > 6) return null; const d = L.D[dn]; if (!d || d.kind === 'host') return null;
  const ifs = l3ifs(L, dn);
  const own = ifs.find(x => x.ip === dst); if (own) return own.node;
  if (via && !routing(d)) return null;
  const con = ifs.find(x => sameNet(dst, x.ip, x.mask)); if (con) return deliver(L, con.v, con.node, dst);
  let nh = null;
  if (routing(d)) { const r = (d.routes || []).filter(r => sameNet(dst, r.net, r.mask)).sort((a, b) => lenOf(b.mask) - lenOf(a.mask))[0]; nh = r ? r.nh : null; }
  if (nh == null && d.kind === 'sw' && !d.routing) nh = d.dgw;
  if (nh == null) return null;
  const x = ifs.find(z => sameNet(nh, z.ip, z.mask)); if (!x) return null;
  const nn = deliver(L, x.v, x.node, nh); if (!nn) return null; const e = epInfo(L, nn); if (e.kind === 'H') return null;
  return routeFrom(L, e.dev, dst, depth + 1, nn);
}
function fwdFrom(L, node, dst, depth = 0) {
  const e = epInfo(L, node); if (!e || e.ip == null) return null;
  if (e.ip === dst) return node;
  if (sameNet(dst, e.ip, e.mask)) return deliver(L, e.v, node, dst);
  if (e.kind === 'H') { if (e.gw == null) return null; const g = deliver(L, e.v, node, e.gw); if (!g) return null; const ge = epInfo(L, g); if (ge.kind === 'H') return null; return routeFrom(L, ge.dev, dst, depth + 1, g); }
  return routeFrom(L, e.dev, dst, depth + 1, null);
}
// ping IOS depuis un équipement ; src = nom d'interface facultatif
function ping(L, dn, dst, src) {
  const d = L.D[dn], ifs = l3ifs(L, dn); let sNode = null, target = null;
  if (src) { const x = ifs.find(z => z.ifn === src); if (!x) return { ok: false, why: 'src' }; sNode = x.node; target = fwdFrom(L, sNode, dst); }
  else {
    const own = ifs.find(x => x.ip === dst); if (own) return { ok: true, self: true };
    const con = ifs.find(x => sameNet(dst, x.ip, x.mask));
    if (con) { sNode = con.node; target = deliver(L, con.v, con.node, dst); }
    else {
      let nh = null;
      if (routing(d)) { const r = (d.routes || []).filter(r => sameNet(dst, r.net, r.mask)).sort((a, b) => lenOf(b.mask) - lenOf(a.mask))[0]; nh = r ? r.nh : null; }
      if (nh == null && d.kind === 'sw' && !d.routing) nh = d.dgw;
      if (nh == null) return { ok: false, why: 'noroute' };
      const x = ifs.find(z => sameNet(nh, z.ip, z.mask)); if (!x) return { ok: false, why: 'noroute' };
      sNode = x.node; target = routeFrom(L, dn, dst, 0, null);
    }
  }
  if (!target) return { ok: false, why: 'timeout' };
  const back = fwdFrom(L, target, epInfo(L, sNode).ip);
  return { ok: !!back && back.split(':')[1] === dn, why: back ? null : 'timeout' };
}
function reach(L, a, b) {
  const ea = epInfo(L, 'H:' + a), eb = epInfo(L, 'H:' + b); if (!ea || !eb || ea.ip == null || eb.ip == null) return false;
  return fwdFrom(L, 'H:' + a, eb.ip) === 'H:' + b && fwdFrom(L, 'H:' + b, ea.ip) === 'H:' + a;
}

// ================================================================ DHCP : serveur central, serveur IOS, pirate, snooping
const snoopOn = (d, v) => d.kind === 'sw' && d.snoop.on && d.snoop.vlans.includes(v);
function snoopPath(L, v, steps, from) {
  // requête du client (steps[0]) vers le relais (dernier nœud) ; la réponse refait le chemin inverse
  let opt82 = false; const binds = [];
  for (const s of steps) {
    if (!s.node.startsWith('S:')) continue; const S = s.node.slice(2), d = L.D[S]; if (!snoopOn(d, v)) continue;
    const inT = !s.in || cfgOf(d, s.in).snTrust, outT = !s.out || cfgOf(d, s.out).snTrust;
    if (!inT && opt82 && !d.snoop.allowUntrusted) return { ok: false, opt82 };
    if (!inT) { binds.push([S, s.in]); if (d.snoop.opt82) opt82 = true; }
    if (!outT) { L.c.snDrop.push({ S, mac: from, port: s.out, type: 'DHCPOFFER' }); return { ok: false, opt82 }; }
  }
  return { ok: true, opt82, binds };
}
function computeDhcp(L, c) {
  c.lease = {}; c.bind = {}; c.pool = {};
  const used = {};
  const take = (dn, name, pl, h) => {
    const k = dn + '|' + name; if (!used[k]) { used[k] = new Set(); for (const [a, b] of L.D[dn].excl) for (let n = a; n <= b; n++) used[k].add(n); for (const x of l3ifs(L, dn)) used[k].add(x.ip); }
    const net = pl.net & pl.mask, bc = (net | (~pl.mask >>> 0)) >>> 0;
    for (let n = net + 1; n < bc; n++) if (!used[k].has(n)) { used[k].add(n); (c.pool[k] ||= []).push({ h, ip: n }); return n; }
    return null;
  };
  for (const h of Object.keys(L.D).filter(n => L.D[n].kind === 'host').sort()) {
    const H = HOSTS[h]; if (H.ip !== 'dhcp') continue;
    const v = hostVlan(L, h); if (v == null || c.storm[v]) continue;
    const adj = vgraph(L, v), me = 'H:' + h; if (!adj[me]) continue;
    let lease = null;
    for (const r of Object.keys(adj).filter(n => n.startsWith('H:') && HOSTS[n.slice(2)].rogue)) {
      const p = path(L, v, r, me); if (!p) continue;
      let blocked = false;
      for (const s of p) { if (!s.node.startsWith('S:')) continue; const S = s.node.slice(2), d = L.D[S]; if (snoopOn(d, v) && s.in && !cfgOf(d, s.in).snTrust) { c.snDrop.push({ S, mac: HOSTS[r.slice(2)].mac, port: s.in, type: 'DHCPOFFER' }); blocked = true; break; } }
      if (blocked) continue;
      const [a, len] = HOSTS[r.slice(2)].ip.split('/'); const gw = ip2n(a), m = maskOf(+len);
      lease = { ip: ((gw & m) + 100 + hash(h) % 50) >>> 0, mask: m, gw, srv: r.slice(2), rogue: true }; break;
    }
    if (!lease) for (const n of Object.keys(adj).filter(n => /^[VR]:/.test(n))) {
      const e = epInfo(L, n); if (!e || e.ip == null || e.v !== v) continue;
      const p = path(L, v, me, n); if (!p) continue;
      const sn = snoopPath(L, v, p, e.mac); if (!sn.ok) continue;
      const dd = L.D[e.dev], iface = dd.ifs[e.ifn];
      const poolE = Object.entries(dd.pools || {}).find(([, pl]) => pl.net != null && sameNet(e.ip, pl.net, pl.mask));
      if (!poolE && !(iface.helper.length && routing(dd))) continue;
      if (sn.opt82 && !(dd.relayTrustAll || iface.relayTrust)) { (c.relayDrop ||= []).push({ dev: e.dev, ifn: e.ifn, h }); continue; }
      if (poolE) { const ip = take(e.dev, poolE[0], poolE[1], h); if (ip != null) lease = { ip, mask: poolE[1].mask, gw: poolE[1].dr[0] != null ? poolE[1].dr[0] : null, srv: e.dev, pool: poolE[0], via: e.ifn }; }
      else for (const hp of iface.helper) {
        const srv = Object.keys(HOSTS).find(s => HOSTS[s].scopes && ip2n(HOSTS[s].ip.split('/')[0]) === hp); if (!srv || !L.D[srv]) continue;
        if (!routeFrom(L, e.dev, hp, 0, null) || !fwdFrom(L, 'H:' + srv, e.ip)) continue;
        const ok = HOSTS[srv].scopes.some(s => { const [a, l] = s.split('/'); return sameNet(e.ip, ip2n(a), maskOf(+l)); });
        if (!ok || !H.lease || !sameNet(ip2n(H.lease), e.ip, e.mask)) continue;
        lease = { ip: ip2n(H.lease), mask: e.mask, gw: e.ip, srv, relay: e.dev, via: e.ifn }; break;
      }
      if (lease) { for (const [S, port] of sn.binds) (c.bind[S] ||= []).push({ mac: H.mac, ip: lease.ip, vlan: v, port, lease: 86400 - (hash(h) % 900) }); break; }
    }
    if (lease) c.lease[h] = lease;
  }
}
// chaque poste résout sa passerelle : déclenche les refus DAI éventuels
function computeArp(L, c) {
  for (const h of Object.keys(L.D).filter(n => L.D[n].kind === 'host').sort()) {
    const e = epInfo(L, 'H:' + h); if (!e || e.ip == null || e.v == null) continue;
    if (e.gw != null && !HOSTS[h].rogue) deliver(L, e.v, 'H:' + h, e.gw);
  }
}

// ================================================================ table MAC
function computeMac(L, c) {
  c.mac = {}; devs(L, 'sw').forEach(d => { c.mac[d.name] = []; });
  const allV = new Set(); devs(L, 'sw').forEach(d => Object.keys(d.vlans).forEach(v => { if (vlanOk(d, +v)) allV.add(+v); }));
  for (const v of allV) {
    const adj = vgraph(L, v), st = c.storm[v];
    for (const ep of Object.keys(adj).filter(n => /^[HVR]:/.test(n))) {
      const e = epInfo(L, ep); const macs = [e.mac];
      if (e.kind === 'H' && HOSTS[e.dev].vm) { const lk = adj[ep][0]; if (lk && lk.in && psAllows(L, lk.to.slice(2), lk.in, HOSTS[e.dev].vm)) macs.push(HOSTS[e.dev].vm); }
      const seen = { [ep]: 1 }, q = [ep];
      while (q.length) {
        const x = q.shift();
        for (const ed of adj[x]) {
          if (seen[ed.to]) continue; seen[ed.to] = 1; q.push(ed.to);
          if (!ed.to.startsWith('S:') || !ed.in) continue; const S = ed.to.slice(2);
          let port = ed.in;
          if (st) { const cand = st.ports.filter(([dn]) => dn === S).map(z => z[1]); if (cand.length > 1) port = cand[(L.seq + hash(e.mac)) % cand.length]; }
          for (const m of macs) {
            const i = L.D[S].ifs[port]; const sec = i && i.ps && i.ps.on && (i.ps.macs.some(z => z.mac === m) || ((c.ps[PK(S, port)] || {}).dyn || []).includes(m));
            c.mac[S].push({ v, mac: m, type: sec ? 'STATIC' : 'DYNAMIC', port });
          }
        }
      }
    }
  }
  for (const S of Object.keys(c.mac)) c.mac[S].sort((a, b) => a.v - b.v || (a.mac < b.mac ? -1 : 1));
}

// ================================================================ journaux : on compare l'état à celui de la commande précédente
const treeName = key => key[0] === 'm' ? 'MST' + pad4(key.slice(1)).slice(2) : 'VLAN' + pad4(key.slice(1));
function diffLogs(L, c) {
  const cur = {};
  for (const d of devs(L)) {
    if (d.kind !== 'sw' && d.kind !== 'rt') continue;
    for (const [ifn, i] of Object.entries(d.ifs)) {
      if (/^(Vl|Lo)/.test(ifn) || ifn.includes('.')) continue;
      if (ifn.startsWith('Po')) { const st = c.po[PK(d.name, ifn)]; cur['L|' + d.name + '|' + ifn] = i.shut ? 'admin' : st && st.up ? 'up' : 'down'; continue; }
      const P = c.P[PK(d.name, ifn)];
      cur['L|' + d.name + '|' + ifn] = i.shut ? 'admin' : P && P.up ? 'up' : 'down';
      if (P && P.lacp) cur['B|' + d.name + '|' + ifn] = P.lacp + '|' + P.po;
    }
  }
  for (const n of c.native) cur['PV|' + n.a.d + '|' + n.a.p + '|' + n.b.d + '|' + n.b.p] = n.a.n + '|' + n.b.n;
  for (const [k, x] of Object.entries(c.V)) for (const [v, t] of Object.entries(x.inc)) if (t === 'TYPE') cur['TY|' + k + '|' + v] = 1;
  for (const [dn, trees] of Object.entries(c.stp)) for (const [key, t] of Object.entries(trees)) for (const [lp, x] of Object.entries(t.ports)) if (x.inc === 'ROOT' || x.inc === 'LOOP') cur[(x.inc === 'ROOT' ? 'RG|' : 'LG|') + dn + '|' + lp + '|' + key] = 1;
  for (const v of Object.keys(c.storm)) cur['ST|' + v] = c.storm[v].limited ? 'f' : 1;
  for (const x of c.daiDeny) cur['DAI|' + x.S + '|' + x.mac] = x.port + '|' + x.v + '|' + n2ip(x.ip);
  for (const x of c.snDrop) cur['SN|' + x.S + '|' + x.mac] = x.port;
  const prev = L.st.prev || {};
  if (!L.init) {
    const ups = (dn, ifn, s, was) => {
      const lif = longIf(ifn);
      if (s === 'admin') emit(L, dn, `%LINK-5-CHANGED: Interface ${lif}, changed state to administratively down`);
      else if (s === 'down' && was === 'up') { emit(L, dn, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${lif}, changed state to down`); emit(L, dn, `%LINK-3-UPDOWN: Interface ${lif}, changed state to down`); }
      else if (s === 'up') { emit(L, dn, `%LINK-3-UPDOWN: Interface ${lif}, changed state to up`); emit(L, dn, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${lif}, changed state to up`); }
    };
    for (const k of new Set([...Object.keys(prev), ...Object.keys(cur)])) {
      const a = prev[k], b = cur[k]; if (a === b) continue; const f = k.split('|');
      if (f[0] === 'L') { if (b && !(a == null && b !== 'up')) ups(f[1], f[2], b, a); }
      else if (f[0] === 'B') {
        const [fl, po] = (b || '|').split('|'), dn = f[1], ifn = f[2];
        if (fl === 'P') emit(L, dn, `%EC-5-BUNDLE: Interface ${longIf(ifn)} joined port-channel ${longIf(po)}`);
        else if (a && a.startsWith('P|')) emit(L, dn, `%EC-5-UNBUNDLE: Interface ${longIf(ifn)} left the port-channel ${longIf(a.split('|')[1])}`);
        if (fl === 's') { const st = c.po[PK(dn, po)]; emit(L, dn, `%EC-5-CANNOT_BUNDLE2: ${ifn} is not compatible with ${po} and will be suspended (${(st && st.reason[ifn]) || 'configuration is different'})`); }
        if (fl === 'I') { const i = L.D[dn].ifs[ifn], P = c.P[PK(dn, ifn)], pi = P && L.D[P.peer.d].ifs ? L.D[P.peer.d].ifs[P.peer.p] : null; if (i && i.cg && /active|passive/.test(i.cg.mode) && (!pi || !pi.cg || !/active|passive/.test(pi.cg.mode))) emit(L, dn, `%EC-5-L3DONTBNDL2: ${ifn} suspended: LACP currently not enabled on the remote port.`); }
      }
      else if (f[0] === 'PV') {
        const A = { d: f[1], p: f[2] }, B = { d: f[3], p: f[4] };
        if (b) { const [na, nb] = b.split('|');
          for (const [x, y, nx, ny] of [[A, B, na, nb], [B, A, nb, na]]) {
            emit(L, x.d, `%CDP-4-NATIVE_VLAN_MISMATCH: Native VLAN mismatch discovered on ${longIf(x.p)} (${nx}), with ${L.D[y.d].host} ${longIf(y.p)} (${ny}).`);
            emit(L, x.d, `%SPANTREE-2-RECV_PVID_ERR: Received BPDU with inconsistent peer vlan id ${ny} on ${longIf(x.p)} VLAN${nx}.`);
            emit(L, x.d, `%SPANTREE-2-BLOCK_PVID_PEER: Blocking ${longIf(x.p)} on VLAN${pad4(ny)}. Inconsistent peer vlan.`);
            emit(L, x.d, `%SPANTREE-2-BLOCK_PVID_LOCAL: Blocking ${longIf(x.p)} on VLAN${pad4(nx)}. Inconsistent local vlan.`);
          } }
        else if (a) { const [na, nb] = a.split('|'); for (const [x, n1, n2] of [[A, na, nb], [B, nb, na]]) for (const n of [n1, n2]) emit(L, x.d, `%SPANTREE-2-UNBLOCK_CONSIST_PORT: Unblocking ${longIf(x.p)} on VLAN${pad4(n)}. Port consistency restored.`); }
      }
      else if (f[0] === 'TY') { if (b) { emit(L, f[1], `%SPANTREE-7-RECV_1Q_NON_TRUNK: Received 802.1Q BPDU on non 802.1Q trunk ${longIf(f[2])} VLAN${f[3]}.`); emit(L, f[1], `%SPANTREE-7-BLOCK_PORT_TYPE: Blocking ${longIf(f[2])} on VLAN${pad4(f[3])}. Inconsistent port type.`); } else emit(L, f[1], `%SPANTREE-2-UNBLOCK_CONSIST_PORT: Unblocking ${longIf(f[2])} on VLAN${pad4(f[3])}. Port consistency restored.`); }
      else if (f[0] === 'RG') emit(L, f[1], `%SPANTREE-2-ROOTGUARD_${b ? 'BLOCK' : 'UNBLOCK'}: Root guard ${b ? 'blocking' : 'unblocking'} port ${longIf(f[2])} on ${treeName(f[3])}.`);
      else if (f[0] === 'LG') emit(L, f[1], `%SPANTREE-2-LOOPGUARD_${b ? 'BLOCK' : 'UNBLOCK'}: Loop guard ${b ? 'blocking' : 'unblocking'} port ${longIf(f[2])} on ${treeName(f[3])}.`);
      else if (f[0] === 'ST' && b && a !== b) {
        const v = +f[1], s = c.storm[v]; const g = Object.keys(vgraph(L, v)); const host = g.find(n => n.startsWith('H:')) || g.find(n => /^[VR]:/.test(n));
        const mac = host ? epInfo(L, host).mac : macAdd(L.D[s.ports[0][0]].mac, 0x40 + v % 64);
        const by = {}; for (const [dn, lp] of s.ports) (by[dn] ||= []).push(lp);
        for (const [dn, ps] of Object.entries(by)) if (ps.length > 1 && !s.limited) for (let r = 0; r < 3; r++) emit(L, dn, `%SW_MATM-4-MACFLAP_NOTIF: Host ${mac} in vlan ${v} is flapping between port ${ps[r % 2]} and port ${ps[(r + 1) % 2]}`);
        for (const [dn, ph] of s.filt || []) emit(L, dn, `%STORM_CONTROL-3-FILTERED: A packet storm was detected on ${ph}. A packet filter action has been applied on the interface.`);
      }
      else if (f[0] === 'DAI' && b) { const [port, v, ip] = b.split('|'); const gw = (Object.values(L.D[f[1]].ifs).find(i => i.ip != null && i.mask != null && sameNet(ip2n(ip), i.ip, i.mask)) || {}).ip; emit(L, f[1], `%SW_DAI-4-DHCP_SNOOPING_DENY: 1 Invalid ARPs (Req) on ${port}, vlan ${v}.([${f[2]}/${ip}/0000.0000.0000/${gw != null ? n2ip(gw) : ip.replace(/\.\d+$/, '.1')}/${hms(L)} UTC Wed Dec 16 2026])`); }
      else if (f[0] === 'SN' && b) emit(L, f[1], `%DHCP_SNOOPING-5-DHCP_SNOOPING_UNTRUSTED_PORT: DHCP_SNOOPING drop message on untrusted port, message type: DHCPOFFER, MAC sa: ${f[2]}`);
    }
  }
  L.st.prev = cur;
}

// ================================================================ boucle principale de calcul
function compute(L) {
  if (L.boot) return;
  let c;
  for (let pass = 0; pass < 12; pass++) {
    c = L.c = { G: {}, svi: {}, daiDeny: [], snDrop: [], native: [], storm: {}, stp: {}, bnd: {}, ps: {}, udld: {} };
    computePhys(L, c);
    if (errPassPhys(L, c)) continue;
    computeOper(L, c); computeVtp(L, c); computeCarry(L, c); computeStp(L, c);
    if (bpduGuardPass(L, c)) continue;
    computeLoops(L, c);
    if (stormPass(L, c)) continue;
    break;
  }
  computeSvi(L, c); c.G = {}; computeDhcp(L, c); computeArp(L, c); computeMac(L, c); diffLogs(L, c);
}
function tick(L, ms) {
  const t0 = L.t; L.t += ms / 1000; let ch = false;
  for (const d of devs(L, 'sw')) for (const [ifn, i] of Object.entries(d.ifs)) {
    if (i.err && d.err.causes.includes(i.err) && L.t - i.errAt >= d.err.interval) { emit(L, d.name, `%PM-4-ERR_RECOVER: Attempting to recover from ${i.err} err-disable state on ${ifn}`); i.err = null; i.vseen = []; ch = true; }
  }
  const pend = Object.values(L.st.since).some(s => s > -1e5 && L.t - s < 32 && Math.floor((L.t - s) / 15) !== Math.floor((t0 - s) / 15));
  if (ch || pend) { compute(L); return true; }
  return false;
}

// ================================================================ CLI IOS-XE : modes, aide, résolution des abréviations
const PMODE = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', ifr: '(config-if-range)#', subif: '(config-subif)#', vlan: '(config-vlan)#', mst: '(config-mst)#', pool: '(dhcp-config)#', arpacl: '(config-arp-nacl)#' };
const isCfg = m => m !== 'exec' && m !== 'priv';
const R = S => S.L.D[S.rn];
const INV = '__INV__';
const INC = '% Incomplete command.\n';
function iosSession(L, rn) { L.R[rn] = L.R[rn] || { out: [] }; return { L, rn, kind: 'ios', mode: 'exec', ifs: [], ctx: null, pending: null, pend: null }; }
const HELP = {
  show: 'Show running system information', configure: 'Enter configuration mode', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands',
  ping: 'Send echo messages', clear: 'Reset functions', exit: 'Exit from the EXEC', end: 'Exit from configure mode', copy: 'Copy from one file to another', write: 'Write running configuration to memory, network, or terminal',
  terminal: 'Set terminal line parameters', interface: 'Select an interface to configure', range: 'interface range command', hostname: 'Set system\'s network name',
  vlan: 'Vlan commands', vtp: 'Configure global VTP state', 'spanning-tree': 'Spanning Tree Subsystem', switchport: 'Set switching mode characteristics', 'channel-group': 'Etherchannel/port bundling configuration',
  'port-channel': 'EtherChannel configuration', 'load-balance': 'Load Balancing method', errdisable: 'Error disable', recovery: 'Error disable recovery', cause: 'Enable error disable recovery for application', interval: 'Error disable recovery timer value',
  ip: 'Global IP configuration subcommands', routing: 'Enable IP routing', route: 'Establish static routes', 'default-gateway': 'Specify default gateway (if not routing IP)', dhcp: 'Configure DHCP server and relay parameters',
  snooping: 'DHCP Snooping', arp: 'Configure ARP features', inspection: 'Arp Inspection configuration', 'access-list': 'Configure access lists', udld: 'Configure global UDLD setting',
  shutdown: 'Shutdown the selected interface', description: 'Interface specific description', 'storm-control': 'storm configuration', 'port-security': 'Security related command',
  mode: 'Set trunking mode of the interface', access: 'Set access mode characteristics of the interface', trunk: 'Set trunking characteristics of the interface', nonegotiate: 'Device will not engage in negotiation protocol on this interface',
  native: 'Set trunking native characteristics when interface is in trunking mode', allowed: 'Set allowed VLAN characteristics when interface is in trunking mode', voice: 'Voice appliance attributes', encapsulation: 'Set encapsulation type for an interface',
  portfast: 'Portfast options for the interface', bpduguard: 'Don\'t accept BPDUs on this interface', bpdufilter: 'Don\'t send or receive BPDUs on this interface', guard: 'Change an interface\'s spanning tree guard mode', cost: 'Change an interface\'s spanning tree port path cost',
  'port-priority': 'Change an interface\'s spanning tree port priority', priority: 'Set the bridge priority for the spanning tree', root: 'Configure switch as root', mst: 'Multiple spanning tree configuration', configuration: 'Enter MST configuration submode', pathcost: 'Spanning tree pathcost options',
  loopguard: 'Spanning tree loopguard options', 'running-config': 'Current operating configuration', version: 'System hardware and software status', clock: 'Display the system clock', logging: 'Show the contents of logging buffers',
  interfaces: 'Interface status and configuration', status: 'Show interface line status', etherchannel: 'EtherChannel information', summary: 'One-line summary per channel-group', lacp: 'LACP information', neighbor: 'Neighbor information',
  'mac': 'MAC configuration', 'address-table': 'MAC forwarding table', cdp: 'CDP information', neighbors: 'CDP neighbor entries', processes: 'Active process statistics', brief: 'Brief summary',
  name: 'Ascii name of the VLAN', revision: 'Set configuration revision number', instance: 'Map vlans to an MST instance', pending: 'Display the new MST configuration to be applied', current: 'Display current MST configuration', abort: 'Exit region configuration mode, aborting changes',
  network: 'Network number and mask', 'default-router': 'Default routers', 'dns-server': 'DNS servers', 'domain-name': 'Domain name', lease: 'Address lease time', pool: 'Configure DHCP address pools', 'excluded-address': 'Prevent DHCP from assigning certain addresses',
  'helper-address': 'Specify a destination address for UDP broadcasts', address: 'Set the IP address of an interface', permit: 'Specify packets to forward', deny: 'Specify packets to reject', do: 'To run exec commands in config mode', no: 'Negate a command or set its defaults',
};
function C_(w, f, o = {}) { return { w: w.split(' '), f, rest: !!o.rest, sub: o.sub || null, ph: o.ph || null, sw: o.sw, rt: o.rt }; }
const tokenize = s => s.trim().split(/\s+/).filter(Boolean);
function resolveCmd(list, toks) {
  const lt = toks.map(t => t.toLowerCase());
  const exact = w => w.filter((x, k) => x === lt[k]).length;
  let best = null;
  for (const c of list) { const w = c.w; let i = 0; for (; i < w.length && i < lt.length; i++) if (!w[i].startsWith(lt[i])) break; if (i === w.length && (!best || w.length > best.w.length || (w.length === best.w.length && exact(w) > exact(best.w)))) best = c; }
  if (best) {
    for (let i = 0; i < best.w.length; i++) {
      if (best.w[i] === lt[i]) continue;
      const alts = new Set(list.filter(c => c.w.length > i && c.w.slice(0, i).every((x, j) => x === best.w[j]) && c.w[i].startsWith(lt[i])).map(c => c.w[i]));
      if (alts.size > 1) return { err: 'amb' };
    }
    if (lt.length > best.w.length && !best.rest) return { err: 'inv', pos: best.w.length };
    return { c: best, args: toks.slice(best.w.length) };
  }
  let maxI = 0, partial = false;
  for (const c of list) { let i = 0; for (; i < c.w.length && i < lt.length; i++) if (!c.w[i].startsWith(lt[i])) break; if (i > maxI) maxI = i; if (i === lt.length && i < c.w.length) partial = true; }
  if (partial) return { err: 'inc' };
  return { err: 'inv', pos: maxI };
}
function caret(S, line, pos) {
  const toks = tokenize(line); let idx = 0, from = 0;
  for (let i = 0; i < toks.length; i++) { const j = line.indexOf(toks[i], from); if (i === pos) { idx = j; break; } from = j + toks[i].length; idx = from + 1; }
  return ' '.repeat(iosPrompt(S).length + Math.max(0, idx)) + '^\n% Invalid input detected at \'^\' marker.\n';
}
function applyPipes(text, pipes) {
  let lines = text.split('\n');
  for (const p of pipes) {
    const t = tokenize(p); if (!t.length) continue; const k = t[0].toLowerCase(); let re;
    try { re = new RegExp(t.slice(1).join(' '), 'i'); } catch (e) { re = /$^/; }
    if ('include'.startsWith(k)) lines = lines.filter(l => re.test(l));
    else if ('exclude'.startsWith(k)) lines = lines.filter(l => !re.test(l));
    else if ('begin'.startsWith(k)) { const i = lines.findIndex(l => re.test(l)); lines = i < 0 ? [] : lines.slice(i); }
    else if ('section'.startsWith(k)) { const out = []; let on = false; for (const l of lines) { if (!/^\s/.test(l)) on = re.test(l); if (on) out.push(l); } lines = out; }
    else if ('count'.startsWith(k)) lines = ['Number of lines which match regexp = ' + lines.length];
  }
  return lines.join('\n');
}
function iosPrompt(S) { return R(S).host + PMODE[S.mode]; }

// ---------------------------------------------------------------- arguments
const ifArg = a => normIf(a.join(''));
function eachIf(S, f) { const d = R(S); const out = []; for (const n of S.ifs) if (d.ifs[n]) { const r = f(d.ifs[n], n); if (r) out.push(r); } return out.join('\n'); }
// les commandes L2 tapées sur un Po se propagent à ses membres (comme IOS)
function eachL2(S, f) {
  const d = R(S); const out = [];
  for (const n of S.ifs) { const i = d.ifs[n]; if (!i) continue; const r = f(i, n); if (r) { out.push(r); continue; }
    if (n.startsWith('Po')) for (const [m, mi] of Object.entries(d.ifs)) if (mi.cg && 'Po' + mi.cg.id === n) f(mi, m); }
  return out.join('\n');
}
function parseRange(d, txt) {
  const out = [];
  for (const raw of txt.split(',')) {
    const part = raw.trim().toLowerCase().replace(/\s*-\s*/g, '-').replace(/\s+/g, ''); if (!part) continue;
    const m = part.match(/^([a-z-]+?)(\d+(?:\/\d+)*\/)?(\d+)(?:-(\d+))?$/); if (!m) return null;
    const base = normIf(m[1] + (m[2] || '') + m[3]); if (!base) return null;
    const pre = base.slice(0, base.length - m[3].length), a = +m[3], b = m[4] != null ? +m[4] : a; if (b < a) return null;
    for (let k = a; k <= b; k++) { const n = pre + k; if (!d.ifs[n]) { if (n.startsWith('Vl')) continue; return null; } out.push(n); }
  }
  return out.length ? out : null;
}
const SV = (S, need) => { const d = R(S); return d.kind === 'sw' && (!need || d.l3) ? null : INV; };
const cfgSaved = S => { R(S).saved = false; };
function setVlan(d, v, name) {
  const isNew = !d.vlans[v]; d.vlans[v] = d.vlans[v] || { name: 'VLAN' + pad4(v) }; if (name != null) d.vlans[v].name = name;
  if (d.vtp.mode === 'server') d.vtp.rev++;
  return isNew;
}

// ---------------------------------------------------------------- commandes d'interface (commutateur)
function cfgSwitchport(S, a, n) {
  const d = R(S); if (d.kind !== 'sw') return INV;
  if (n && !a.length) { if (!d.l3) return '% Command rejected: this platform does not support routed ports on these interfaces.'; return eachIf(S, i => { i.sw = false; i.mode = 'auto'; }); }
  if (!a.length) return eachIf(S, i => { i.sw = true; });
  return INV;
}
function cfgMode(S, a, n) {
  if (SV(S)) return INV;
  if (n) return eachL2(S, i => { i.mode = 'auto'; i.nonego = false; });
  const w = (a[0] || '').toLowerCase(); let m = null;
  if (w && 'access'.startsWith(w)) m = 'access'; else if (w && 'trunk'.startsWith(w)) m = 'trunk';
  else if (w && 'dynamic'.startsWith(w)) { const x = (a[1] || '').toLowerCase(); if (!x) return INC; m = 'auto'.startsWith(x) ? 'auto' : 'desirable'.startsWith(x) ? 'desirable' : null; if (!m) return { caret: 1 }; }
  else if (w && ('private-vlan'.startsWith(w) || 'dot1q-tunnel'.startsWith(w))) return '% (simulateur) mode non modélisé dans ce cours';
  if (!m) return w ? { caret: 0 } : INC;
  return eachL2(S, i => { if (!i.sw) return `Command rejected: An interface whose trunk encapsulation is "Auto" can not be configured to "trunk" mode.`; i.mode = m; if (m !== 'access' && m !== 'trunk') i.nonego = false; return ''; });
}
function cfgNonego(S, a, n) { if (SV(S)) return INV; return eachL2(S, i => { if (n) { i.nonego = false; return ''; } if (i.mode !== 'access' && i.mode !== 'trunk') return 'Conflict between \'nonegotiate\' and \'dynamic\' status.'; i.nonego = true; return ''; }); }
function cfgAccVlan(S, a, n) {
  const d = R(S); if (SV(S)) return INV;
  if (n) return eachL2(S, i => { i.acc = 1; });
  const v = +a[0]; if (!a[0]) return INC; if (!(Number.isInteger(v) && v >= 1 && v <= 4094)) return { caret: 0 };
  let msg = '';
  if (!d.vlans[v]) { if (d.vtp.mode === 'client') msg = '% Access VLAN does not exist. Creating vlan ' + v + '\n% VTP VLAN configuration not allowed when device is in CLIENT mode.'; else { setVlan(d, v); msg = '% Access VLAN does not exist. Creating vlan ' + v; } }
  eachL2(S, i => { i.acc = v; });
  return msg;
}
function cfgNative(S, a, n) { if (SV(S)) return INV; if (n) return eachL2(S, i => { i.native = 1; }); const v = +a[0]; if (!a[0]) return INC; if (!(Number.isInteger(v) && v >= 1 && v <= 4094)) return { caret: 0 }; return eachL2(S, i => { i.native = v; }); }
function cfgAllowed(S, a, n) {
  if (SV(S)) return INV;
  if (n) return eachL2(S, i => { i.allowed = null; });
  const w = (a[0] || '').toLowerCase(); if (!w) return INC;
  const op = ['add', 'remove', 'except', 'all', 'none'].find(x => x.startsWith(w) && w.length > 1);
  const list = op && op !== 'all' && op !== 'none' ? parseVlans(a.slice(1).join('')) : (!op ? parseVlans(a.join('')) : []);
  if (op !== 'all' && op !== 'none' && !list) return a.length < 2 && op ? INC : { caret: op ? 1 : 0 };
  return eachL2(S, i => {
    const cur = i.allowed ? i.allowed.slice() : ALLV.slice();
    if (!op) i.allowed = list;
    else if (op === 'all') i.allowed = null;
    else if (op === 'none') i.allowed = [];
    else if (op === 'add') { const s = new Set(cur.concat(list)); i.allowed = s.size >= 4094 ? null : [...s].sort((x, y) => x - y); }
    else if (op === 'remove') i.allowed = cur.filter(v => !list.includes(v));
    else if (op === 'except') i.allowed = ALLV.filter(v => !list.includes(v));
  });
}
function cfgChannel(S, a, n) {
  const d = R(S); if (SV(S)) return INV;
  if (n) return eachIf(S, (i, ifn) => { i.cg = null; });
  const id = +a[0]; if (!a[0]) return INC; if (!(Number.isInteger(id) && id >= 1 && id <= 128)) return { caret: 0 };
  if ((a[1] || '').toLowerCase() !== 'mode' && !'mode'.startsWith((a[1] || '-').toLowerCase())) return a[1] ? { caret: 1 } : INC;
  const m = ['active', 'passive', 'on', 'desirable', 'auto'].find(x => x.startsWith((a[2] || '-').toLowerCase())); if (!m) return a[2] ? { caret: 2 } : INC;
  const po = 'Po' + id; const out = [];
  if (!d.ifs[po]) {
    const first = d.ifs[S.ifs[0]];
    d.ifs[po] = Object.assign(mkPort(), { mode: first.mode, nonego: first.nonego, acc: first.acc, native: first.native, allowed: first.allowed ? first.allowed.slice() : null, sw: first.sw });
    out.push(`Creating a port-channel interface Port-channel ${id}`);
  }
  eachIf(S, i => { i.cg = { id, mode: m }; });
  return out.join('\n');
}
const PF_WARN = '%Warning: portfast should only be enabled on ports connected to a single\n host. Connecting hubs, concentrators, switches, bridges, etc... to this\n interface  when portfast is enabled, can cause temporary bridging loops.\n Use with CAUTION';
function cfgIfStp(S, a, n) {
  const d = R(S); if (SV(S)) return INV;
  const w = (a[0] || '').toLowerCase(); if (!w) return INC;
  const kw = ['portfast', 'bpduguard', 'bpdufilter', 'guard', 'cost', 'port-priority', 'vlan', 'mst', 'link-type'].find(x => x.startsWith(w)); if (!kw) return { caret: 0 };
  const rest = a.slice(1).map(x => x.toLowerCase());
  if (kw === 'portfast') {
    if (n) return eachIf(S, i => { i.stp.pf = null; });
    if (rest[0] && 'disable'.startsWith(rest[0])) return eachIf(S, i => { i.stp.pf = 'disable'; });
    const trunk = rest.includes('trunk') || rest.some(x => x.length > 1 && 'trunk'.startsWith(x));
    eachIf(S, i => { i.stp.pf = trunk ? 'trunk' : 'edge'; });
    const notAcc = S.ifs.filter(x => d.ifs[x] && d.ifs[x].mode !== 'access' && !trunk);
    return PF_WARN + (notAcc.length ? `\n\n%Portfast has been configured on ${longIf(notAcc[0])} but will only\n have effect when the interface is in a non-trunking mode.` : '');
  }
  if (kw === 'bpduguard' || kw === 'bpdufilter') {
    const key = kw === 'bpduguard' ? 'bg' : 'bf';
    if (n) return eachIf(S, i => { i.stp[key] = null; });
    const x = rest[0]; if (!x) return INC; const v = 'enable'.startsWith(x) ? 'enable' : 'disable'.startsWith(x) ? 'disable' : null; if (!v) return { caret: 1 };
    return eachIf(S, i => { i.stp[key] = v; });
  }
  if (kw === 'guard') {
    if (n) return eachIf(S, i => { i.stp.guard = null; });
    const x = rest[0]; if (!x) return INC; const v = ['root', 'loop', 'none'].find(z => z.startsWith(x)); if (!v) return { caret: 1 };
    return eachIf(S, i => { i.stp.guard = v; });
  }
  if (kw === 'link-type') return '';
  if (kw === 'cost' || kw === 'port-priority') {
    const k = kw === 'cost' ? 'cost' : 'prio';
    if (n) return eachIf(S, i => { delete i.stp[k].all; });
    const v = +rest[0]; if (!rest[0]) return INC;
    if (k === 'prio' && (!(v >= 0 && v <= 240) || v % 16)) return '% Port Priority in increments of 16 is required\n% Allowed values are:\n  0  16  32  48  64  80  96  112 128 144 160 176 192 208 224 240';
    if (k === 'cost' && !(Number.isInteger(v) && v >= 1 && v <= 200000000)) return { caret: 1 };
    return eachIf(S, i => { i.stp[k].all = v; });
  }
  // spanning-tree vlan L cost|port-priority N ; spanning-tree mst L cost|port-priority N
  const list = kw === 'mst' ? parseVlans(rest[0], 0, 4094) : parseVlans(rest[0]); if (!rest[0]) return INC; if (!list) return { caret: 1 };
  const sub = ['cost', 'port-priority'].find(z => z.startsWith(rest[1] || '-')); if (!sub) return rest[1] ? { caret: 2 } : INC;
  const k = sub === 'cost' ? 'cost' : 'prio', pre = kw === 'mst' ? 'm' : 'v';
  if (n) return eachIf(S, i => { for (const v of list) delete i.stp[k][pre + v]; });
  const v = +rest[2]; if (!rest[2]) return INC;
  if (k === 'prio' && (!(v >= 0 && v <= 240) || v % 16)) return '% Port Priority in increments of 16 is required\n% Allowed values are:\n  0  16  32  48  64  80  96  112 128 144 160 176 192 208 224 240';
  if (k === 'cost' && !(Number.isInteger(v) && v >= 1 && v <= 200000000)) return { caret: 3 };
  return eachIf(S, i => { for (const x of list) i.stp[k][pre + x] = v; });
}
function cfgPsec(S, a, n) {
  const d = R(S); if (SV(S)) return INV;
  const w = (a[0] || '').toLowerCase();
  if (!w) {
    if (n) return eachIf(S, i => { i.ps.on = false; i.vseen = []; });
    return eachIf(S, (i, ifn) => { if (i.mode !== 'access' && i.mode !== 'trunk') return `Command rejected: ${longIf(ifn)} is a dynamic port.`; i.ps.on = true; return ''; });
  }
  const kw = ['maximum', 'violation', 'mac-address', 'aging'].find(x => x.startsWith(w)); if (!kw) return { caret: 0 };
  if (kw === 'maximum') { if (n) return eachIf(S, i => { i.ps.max = 1; }); const v = +a[1]; if (!a[1]) return INC; if (!(Number.isInteger(v) && v >= 1 && v <= 8192)) return { caret: 1 }; return eachIf(S, i => { i.ps.max = v; }); }
  if (kw === 'violation') { if (n) return eachIf(S, i => { i.ps.viol = 'shutdown'; }); const v = ['protect', 'restrict', 'shutdown'].find(x => x.startsWith((a[1] || '-').toLowerCase())); if (!v) return a[1] ? { caret: 1 } : INC; return eachIf(S, i => { i.ps.viol = v; }); }
  if (kw === 'aging') { const v = +a[2]; if ((a[1] || '').toLowerCase().startsWith('t') && v >= 0) return eachIf(S, i => { i.ps.aging = n ? 0 : v; }); return n ? eachIf(S, i => { i.ps.aging = 0; }) : INC; }
  // mac-address [sticky] [H.H.H] [vlan N]
  const r = a.slice(1); const sticky = r[0] && 'sticky'.startsWith(r[0].toLowerCase()) && r[0].length > 1; const mm = (sticky ? r[1] : r[0]);
  if (sticky && !mm) { if (n) return eachIf(S, i => { i.ps.sticky = false; i.ps.macs = i.ps.macs.filter(x => !x.sticky); }); return eachIf(S, i => { i.ps.sticky = true; }); }
  if (!mm) return INC; if (!isMac(mm)) return { caret: sticky ? 2 : 1 };
  const mac = macDot(mm);
  if (n) return eachIf(S, i => { i.ps.macs = i.ps.macs.filter(x => x.mac !== mac); });
  return eachIf(S, i => { if (i.ps.macs.length >= i.ps.max) return `Total secure mac-addresses on interface ${longIf(S.ifs[0])} has reached maximum limit.`; if (!i.ps.macs.some(x => x.mac === mac)) i.ps.macs.push({ mac, vlan: i.acc, sticky: !!sticky }); return ''; });
}
function cfgStorm(S, a, n) {
  if (SV(S)) return INV;
  const w = (a[0] || '').toLowerCase(); if (!w) return INC;
  const kw = ['broadcast', 'multicast', 'unicast', 'action'].find(x => x.startsWith(w)); if (!kw) return { caret: 0 };
  if (kw === 'action') { if (n) return eachIf(S, i => { i.storm.action = null; }); const v = ['shutdown', 'trap'].find(x => x.startsWith((a[1] || '-').toLowerCase())); if (!v) return a[1] ? { caret: 1 } : INC; return eachIf(S, i => { i.storm.action = v; }); }
  const k = { broadcast: 'bc', multicast: 'mc', unicast: 'uc' }[kw];
  if (n) return eachIf(S, i => { i.storm[k] = null; });
  if (!a[1] || !'level'.startsWith(a[1].toLowerCase())) return a[1] ? { caret: 1 } : INC;
  let lv = a[2]; if (lv && /^(bps|pps)$/i.test(lv)) return '% (simulateur) seuils en pourcentage uniquement : storm-control broadcast level <0.00 - 100.00>';
  const x = parseFloat(lv); if (lv == null) return INC; if (!(x >= 0 && x <= 100)) return { caret: 2 };
  return eachIf(S, i => { i.storm[k] = Math.round(x * 100) / 100; });
}
function cfgUdldIf(S, a, n) {
  const d = R(S); if (SV(S)) return INV;
  if ((a[0] || '').toLowerCase() !== 'port' && !'port'.startsWith((a[0] || '-').toLowerCase())) return a[0] ? { caret: 0 } : INC;
  if (n) return eachIf(S, i => { i.udld = null; });
  const x = (a[1] || '').toLowerCase();
  if (!x) return eachIf(S, i => { i.udld = 'normal'; });
  if ('aggressive'.startsWith(x)) return eachIf(S, i => { i.udld = 'aggressive'; });
  if ('disable'.startsWith(x)) return eachIf(S, i => { i.udld = 'disable'; });
  return { caret: 1 };
}
function cfgIpAddr(S, a, n) {
  const d = R(S);
  if (n) return eachIf(S, i => { i.ip = null; i.mask = null; });
  if (a.length < 2) return a.length && /^dhcp$/i.test(a[0]) ? '% (simulateur) adresse DHCP côté équipement non modélisée' : INC;
  const ip = ip2n(a[0]), m = ip2n(a[1]); if (ip == null) return { caret: 0 }; if (m == null || !isMask(m)) return { caret: 1 };
  for (const ifn of S.ifs) {
    const i = d.ifs[ifn]; if (d.kind === 'sw' && !ifn.startsWith('Vl') && i.sw) return '% IP addresses may not be configured on L2 links.';
    if (d.kind === 'rt' && ifn.includes('.') && !i.encap) return '% Configuring IP routing on a LAN subinterface is only allowed if that\nsubinterface is already configured as part of an IEEE 802.10, IEEE 802.1Q,\nor ISL vLAN.';
    for (const [o, oi] of Object.entries(d.ifs)) if (o !== ifn && oi.ip != null && sameNet(oi.ip, ip, Math.min(oi.mask, m) >>> 0)) return `% ${n2ip((ip & m) >>> 0)} overlaps with ${longIf(o)}`;
    if (((ip & ~m) >>> 0) === 0 || ((ip | m) >>> 0) === 0xffffffff) return 'Bad mask /' + lenOf(m) + ' for address ' + a[0];
  }
  return eachIf(S, i => { i.ip = ip; i.mask = m; });
}
function cfgHelper(S, a, n) { const ip = ip2n(a[0] || ''); if (n) return eachIf(S, i => { i.helper = a[0] ? i.helper.filter(x => x !== ip) : []; }); if (ip == null) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { if (!i.helper.includes(ip)) i.helper.push(ip); }); }
function cfgEncap(S, a, n) {
  const d = R(S); if (d.kind !== 'rt' || !S.ifs[0].includes('.')) return INV;
  if (n) return eachIf(S, i => { i.encap = null; i.ip = null; i.mask = null; });
  if (!a[0] || !'dot1q'.startsWith(a[0].toLowerCase())) return a[0] ? { caret: 0 } : INC;
  const v = +a[1]; if (!a[1]) return INC; if (!(Number.isInteger(v) && v >= 1 && v <= 4094)) return { caret: 1 };
  const nat = a[2] && 'native'.startsWith(a[2].toLowerCase());
  const ph = S.ifs[0].split('.')[0];
  for (const [o, oi] of Object.entries(d.ifs)) if (o !== S.ifs[0] && o.startsWith(ph + '.') && oi.encap && oi.encap.v === v) return `Configuration of multiple subinterfaces of the same main\ninterface with the same VID (${v}) is not permitted.\nThis VID is already configured on ${longIf(o)}.`;
  return eachIf(S, i => { i.encap = { v, native: !!nat }; });
}
function cfgShut(S, a, n) {
  const d = R(S);
  return eachIf(S, (i, ifn) => {
    if (!n) { i.shut = true; i.err = null; i.vseen = []; } else i.shut = false;
    if (ifn.startsWith('Po')) for (const mi of Object.values(d.ifs)) if (mi.cg && 'Po' + mi.cg.id === ifn) { mi.shut = i.shut; if (!n) { mi.err = null; mi.vseen = []; } }
  });
}

// ---------------------------------------------------------------- commandes globales
function cfgInterface(S, a) {
  const d = R(S); const ifn = ifArg(a); if (!ifn) return a.length ? INV : INC;
  if (!d.ifs[ifn]) {
    if (d.kind === 'sw' && ifn.startsWith('Vl')) { const v = +ifn.slice(2); if (!(v >= 1 && v <= 4094)) return INV; d.ifs[ifn] = Object.assign(mkPort(), { sw: false, svi: true }); }
    else if (d.kind === 'sw' && ifn.startsWith('Po')) { const k = +ifn.slice(2); if (!(k >= 1 && k <= 128)) return INV; d.ifs[ifn] = mkPort(); }
    else if (d.kind === 'rt' && /^Gi0\/0\/\d\.\d+$/.test(ifn) && d.ifs[ifn.split('.')[0]]) d.ifs[ifn] = { desc: '', shut: false, ip: null, mask: null, helper: [], encap: null, relayTrust: false };
    else return INV;
  }
  S.ifs = [ifn]; S.mode = ifn.includes('.') ? 'subif' : 'if'; return '';
}
function cfgRange(S, a) { const d = R(S); const l = parseRange(d, a.join(' ')); if (!l) return a.length ? INV : INC; S.ifs = l; S.mode = 'ifr'; return ''; }
function cfgVlan(S, a, n) {
  const d = R(S); if (d.kind !== 'sw') return INV;
  const l = parseVlans(a.join('')); if (!a.length) return INC; if (!l) return { caret: 0 };
  if (d.vtp.mode === 'client') return 'VTP VLAN configuration not allowed when device is in CLIENT mode.';
  if (n) { const out = []; for (const v of l) { if (v === 1 || (v >= 1002 && v <= 1005)) { out.push(`Default VLAN ${v} may not be deleted.`); continue; } if (d.vlans[v]) { delete d.vlans[v]; if (d.vtp.mode === 'server') d.vtp.rev++; } } return out.join('\n'); }
  for (const v of l) if (!d.vlans[v]) setVlan(d, v);
  S.ctx = l; S.mode = 'vlan'; return '';
}
function cfgVtp(S, a, n) {
  const d = R(S); if (d.kind !== 'sw') return INV;
  const w = (a[0] || '').toLowerCase(); if (!w) return INC;
  const kw = ['mode', 'domain', 'version', 'password', 'pruning'].find(x => x.startsWith(w)); if (!kw) return { caret: 0 };
  if (kw === 'mode') {
    const m = n ? 'server' : ['server', 'client', 'transparent', 'off'].find(x => x.startsWith((a[1] || '-').toLowerCase())); if (!m) return a[1] ? { caret: 1 } : INC;
    if (d.vtp.mode === m) return `Device mode already VTP ${m[0].toUpperCase() + m.slice(1)} for VLANS.`;
    if (m === 'transparent' || m === 'off' || d.vtp.mode === 'transparent' || d.vtp.mode === 'off') d.vtp.rev = 0;
    d.vtp.mode = m; return `Setting device to VTP ${m[0].toUpperCase() + m.slice(1)} mode for VLANS.`;
  }
  if (kw === 'domain') { if (n) { d.vtp.domain = ''; return ''; } if (!a[1]) return INC; const old = d.vtp.domain || 'NULL'; if (old === a[1]) return `Domain name already set to ${a[1]}.`; d.vtp.domain = a[1]; d.vtp.rev = 0; return `Changing VTP domain name from ${old} to ${a[1]}`; }
  if (kw === 'version') { const v = +a[1]; if (!(v >= 1 && v <= 3)) return a[1] ? { caret: 1 } : INC; d.vtp.ver = n ? 1 : v; return ''; }
  if (kw === 'password') { d.vtp.pw = n ? null : a[1] || null; return n ? 'Clearing device VTP password.' : `Setting device VTP password to ${a[1] || ''}`; }
  return '';
}
function rootMacro(S, keys, which, mst) {
  const d = R(S), c = S.L.c, out = [];
  for (const v of keys) {
    const key = (mst ? 'm' : 'v') + v; const t = (c.stp[d.name] || {})[key];
    let p;
    if (which === 'secondary') p = 28672;
    else { const rp = t ? bidPrio(t.root) - (mst ? v : v) : 32768; const own = t && t.root === t.bid; p = own || rp > 24576 ? 24576 : Math.floor((rp - 1) / 4096) * 4096; if (p < 0) { out.push(`% Failed to make the bridge root for ${mst ? 'MST' + v : 'vlan ' + v}`); continue; } }
    if (mst) d.stp.mst.prio[v] = p; else d.stp.prio[v] = p;
  }
  return out.join('\n');
}
const PRIO_ERR = '% Bridge Priority must be in increments of 4096.\n% Allowed values are:\n  0     4096  8192  12288 16384 20480 24576 28672\n  32768 36864 40960 45056 49152 53248 57344 61440';
function cfgStpGlobal(S, a, n) {
  const d = R(S); if (d.kind !== 'sw') return INV;
  const w = (a[0] || '').toLowerCase(); if (!w) return INC;
  const kw = ['mode', 'vlan', 'mst', 'portfast', 'loopguard', 'pathcost', 'extend', 'etherchannel', 'backbonefast', 'uplinkfast'].find(x => x.startsWith(w)); if (!kw) return { caret: 0 };
  const r = a.slice(1).map(x => x.toLowerCase());
  if (kw === 'mode') { const m = n ? 'rapid-pvst' : ['pvst', 'rapid-pvst', 'mst'].find(x => x === r[0]) || ['rapid-pvst', 'mst', 'pvst'].find(x => x.startsWith(r[0] || '-')); if (!m) return r[0] ? { caret: 1 } : INC; d.stp.mode = m; return ''; }
  if (kw === 'extend' || kw === 'etherchannel') return '';
  if (kw === 'backbonefast' || kw === 'uplinkfast') return '% (simulateur) UplinkFast et BackboneFast sont obsolètes avec Rapid PVST+ et ne sont pas modélisés';
  if (kw === 'loopguard') { if (!r[0] || !'default'.startsWith(r[0])) return r[0] ? { caret: 1 } : INC; d.stp.lgDef = !n; return ''; }
  if (kw === 'pathcost') { if (!r[0] || !'method'.startsWith(r[0])) return r[0] ? { caret: 1 } : INC; const m = n ? 'short' : ['long', 'short'].find(x => x.startsWith(r[1] || '-')); if (!m) return r[1] ? { caret: 2 } : INC; d.stp.pcm = m; return ''; }
  if (kw === 'portfast') {
    const rr = r.filter(x => x !== 'edge');
    if (!rr[0]) return INC;
    if ('default'.startsWith(rr[0])) { d.stp.pfDef = !n; return n ? '' : '%Warning: this command enables portfast by default on all interfaces. You\n should now disable portfast explicitly on switched ports leading to hubs,\n switches and bridges as they may create temporary bridging loops.'; }
    if ('bpduguard'.startsWith(rr[0]) && rr[1] && 'default'.startsWith(rr[1])) { d.stp.bgDef = !n; return ''; }
    if ('bpdufilter'.startsWith(rr[0]) && rr[1] && 'default'.startsWith(rr[1])) { d.stp.bfDef = !n; return ''; }
    return { caret: 1 };
  }
  const mst = kw === 'mst';
  if (mst && r[0] && 'configuration'.startsWith(r[0]) && r[0].length > 1) { if (n) { d.stp.mst = { name: '', rev: 0, map: {}, prio: d.stp.mst.prio }; return ''; } S.pend = JSON.parse(JSON.stringify({ name: d.stp.mst.name, rev: d.stp.mst.rev, map: d.stp.mst.map })); S.mode = 'mst'; return ''; }
  const list = mst ? parseVlans(r[0], 0, 4094) : parseVlans(r[0]); if (!r[0]) return INC; if (!list) return { caret: 1 };
  if (!r[1]) { if (mst) return INC; if (n) { for (const v of list) if (!d.stp.off.includes(v)) d.stp.off.push(v); } else d.stp.off = d.stp.off.filter(v => !list.includes(v)); return ''; }
  const sub = ['priority', 'root', 'forward-time', 'hello-time', 'max-age'].find(x => x.startsWith(r[1])); if (!sub) return { caret: 2 };
  const tab = mst ? d.stp.mst.prio : d.stp.prio;
  if (sub === 'priority') { if (n) { for (const v of list) delete tab[v]; return ''; } const p = +r[2]; if (!r[2]) return INC; if (!(Number.isInteger(p) && p >= 0 && p <= 61440) || p % 4096) return PRIO_ERR; for (const v of list) tab[v] = p; return ''; }
  if (sub === 'root') { if (n) { for (const v of list) delete tab[v]; return ''; } const x = ['primary', 'secondary'].find(z => z.startsWith(r[2] || '-')); if (!x) return r[2] ? { caret: 3 } : INC; return rootMacro(S, list, x, mst); }
  return '';
}
function cfgErrdis(S, a, n) {
  const d = R(S); if (d.kind !== 'sw') return INV;
  const w = (a[0] || '').toLowerCase();
  if ('detect'.startsWith(w) && w) return '';
  if (!w || !'recovery'.startsWith(w)) return w ? { caret: 0 } : INC;
  const k = (a[1] || '').toLowerCase(); if (!k) return INC;
  if ('interval'.startsWith(k)) { if (n) { d.err.interval = 300; return ''; } const v = +a[2]; if (!a[2]) return INC; if (!(Number.isInteger(v) && v >= 30 && v <= 86400)) return { caret: 2 }; d.err.interval = v; return ''; }
  if (!'cause'.startsWith(k)) return { caret: 1 };
  const x = (a[2] || '').toLowerCase(); if (!x) return INC;
  const cs = x === 'all' ? ERRC : ERRC.filter(z => z === x || (z.startsWith(x) && ERRC.filter(y => y.startsWith(x)).length === 1)); if (!cs.length) return { caret: 2 };
  if (n) d.err.causes = d.err.causes.filter(z => !cs.includes(z)); else for (const z of cs) if (!d.err.causes.includes(z)) d.err.causes.push(z);
  return '';
}
function cfgIpGlobal(S, a, n) {
  const d = R(S); const w = (a[0] || '').toLowerCase(); if (!w) return INC;
  const kw = ['routing', 'route', 'default-gateway', 'dhcp', 'arp', 'domain', 'name-server', 'ssh', 'http'].find(x => x === w) || ['routing', 'route', 'default-gateway', 'dhcp', 'arp'].find(x => x.startsWith(w));
  if (!kw) return { caret: 0 };
  const r = a.slice(1);
  if (kw === 'domain' || kw === 'name-server' || kw === 'ssh' || kw === 'http') return '';
  if (kw === 'routing') { if (d.kind !== 'sw') return ''; d.routing = !n; return ''; }
  if (kw === 'default-gateway') { if (d.kind !== 'sw') return INV; if (n) { d.dgw = null; return ''; } const ip = ip2n(r[0] || ''); if (ip == null) return r[0] ? { caret: 1 } : INC; d.dgw = ip; return ''; }
  if (kw === 'route') {
    const net = ip2n(r[0] || ''), m = ip2n(r[1] || ''), nh = ip2n(r[2] || ''); if (r.length < 3) return n && r.length >= 2 ? (d.routes = d.routes.filter(x => !(x.net === net && x.mask === m)), '') : INC;
    if (net == null) return { caret: 1 }; if (m == null || !isMask(m)) return { caret: 2 }; if (nh == null) return { caret: 3 };
    if (((net & ~m) >>> 0) !== 0) return '%Inconsistent address and mask';
    if (n) { d.routes = d.routes.filter(x => !(x.net === net && x.mask === m && x.nh === nh)); return ''; }
    if (!d.routes.some(x => x.net === net && x.mask === m && x.nh === nh)) d.routes.push({ net, mask: m, nh }); return '';
  }
  if (kw === 'dhcp') {
    const s = (r[0] || '').toLowerCase(); if (!s) return INC;
    if ('snooping'.startsWith(s) && s.length > 1) {
      if (d.kind !== 'sw') return INV;
      const t = (r[1] || '').toLowerCase();
      if (!t) { d.snoop.on = !n; return ''; }
      if ('vlan'.startsWith(t)) { const l = parseVlans(r[2]); if (!r[2]) return INC; if (!l) return { caret: 3 }; if (n) d.snoop.vlans = d.snoop.vlans.filter(v => !l.includes(v)); else d.snoop.vlans = [...new Set(d.snoop.vlans.concat(l))].sort((x, y) => x - y); return ''; }
      if ('information'.startsWith(t)) { const u = (r[2] || '').toLowerCase(); if (!u || !'option'.startsWith(u)) return u ? { caret: 3 } : INC; if (r[3] && 'allow-untrusted'.startsWith(r[3].toLowerCase())) { d.snoop.allowUntrusted = !n; return ''; } d.snoop.opt82 = !n; return ''; }
      if ('database'.startsWith(t) || 'verify'.startsWith(t)) return '';
      return { caret: 2 };
    }
    if ('relay'.startsWith(s)) { const t = (r.slice(1).join(' ') || '').toLowerCase(); if (/^i\w* t\w*-a/.test(t) || /^information trust-all/.test(t)) { d.relayTrustAll = !n; return ''; } return t ? { caret: 2 } : INC; }
    if ('excluded-address'.startsWith(s) && s.length > 1) { const x = ip2n(r[1] || ''), y = r[2] ? ip2n(r[2]) : x; if (x == null) return r[1] ? { caret: 2 } : INC; if (y == null) return { caret: 3 }; if (n) { d.excl = d.excl.filter(e => !(e[0] === x && e[1] === y)); return ''; } d.excl.push([x, y]); return ''; }
    if ('pool'.startsWith(s) && s.length > 1) { if (!r[1]) return INC; if (n) { delete d.pools[r[1]]; return ''; } d.pools[r[1]] ||= { net: null, mask: null, dr: [], dns: [], dom: null, lease: 1 }; S.ctx = r[1]; S.mode = 'pool'; return ''; }
    return { caret: 1 };
  }
  if (kw === 'arp') {
    if (d.kind !== 'sw') return INV;
    const s = (r[0] || '').toLowerCase(); if (!s || !'inspection'.startsWith(s)) return s ? { caret: 1 } : INC;
    const t = (r[1] || '').toLowerCase(); if (!t) return INC;
    if ('vlan'.startsWith(t)) { const l = parseVlans(r[2]); if (!r[2]) return INC; if (!l) return { caret: 3 }; if (n) d.dai.vlans = d.dai.vlans.filter(v => !l.includes(v)); else d.dai.vlans = [...new Set(d.dai.vlans.concat(l))].sort((x, y) => x - y); return ''; }
    if ('filter'.startsWith(t)) { const name = r[2]; if (!name) return INC; if (!r[3] || !'vlan'.startsWith(r[3].toLowerCase())) return r[3] ? { caret: 4 } : INC; const l = parseVlans(r[4]); if (!l) return r[4] ? { caret: 5 } : INC; for (const v of l) { if (n) delete d.dai.filt[v]; else d.dai.filt[v] = name; } return ''; }
    if ('validate'.startsWith(t)) { d.dai.validate = n ? [] : r.slice(2).map(x => x.toLowerCase()); return ''; }
    if ('log-buffer'.startsWith(t)) return '';
    return { caret: 2 };
  }
  return { caret: 0 };
}
function cfgArpAcl(S, a, n) { const d = R(S); if (d.kind !== 'sw') return INV; if (!a[0] || (a[0].toLowerCase() !== 'access-list' && !'access-list'.startsWith(a[0].toLowerCase()))) return a[0] ? { caret: 0 } : INC; if (!a[1]) return INC; if (n) { delete d.arpAcl[a[1]]; return ''; } d.arpAcl[a[1]] ||= []; S.ctx = a[1]; S.mode = 'arpacl'; return ''; }
function cfgArpAce(S, a, n) {
  // permit ip host A mac host H.H.H [log]
  const t = a.map(x => x.toLowerCase());
  if (t[0] !== 'ip') return t[0] ? { caret: 0 } : INC;
  if (t[1] !== 'host') return t[1] ? '% (simulateur) seule la forme « permit ip host A.B.C.D mac host H.H.H » est modélisée' : INC;
  const ip = ip2n(a[2] || ''); if (ip == null) return a[2] ? { caret: 2 } : INC;
  if (t[3] !== 'mac') return t[3] ? { caret: 3 } : INC; if (t[4] !== 'host') return t[4] ? '% (simulateur) seule la forme « mac host H.H.H » est modélisée' : INC;
  if (!isMac(a[5] || '')) return a[5] ? { caret: 5 } : INC;
  const acl = R(S).arpAcl[S.ctx], mac = macDot(a[5]);
  if (n) { R(S).arpAcl[S.ctx] = acl.filter(e => !(e.ip === ip && e.mac === mac)); return ''; }
  if (!acl.some(e => e.ip === ip && e.mac === mac)) acl.push({ ip, mac, log: t.includes('log') }); return '';
}
function cfgUdldGlobal(S, a, n) { const d = R(S); if (d.kind !== 'sw') return INV; const w = (a[0] || '').toLowerCase(); if (!w) return INC; if ('enable'.startsWith(w)) { d.udld = n ? (d.udld === 'aggressive' ? 'aggressive' : null) : (d.udld || 'enable'); return ''; } if ('aggressive'.startsWith(w)) { d.udld = n ? null : 'aggressive'; return ''; } if ('message'.startsWith(w)) return ''; return { caret: 0 }; }
const LBS = ['dst-ip', 'dst-mac', 'dst-mixed-ip-port', 'dst-port', 'src-dst-ip', 'src-dst-mac', 'src-dst-mixed-ip-port', 'src-dst-port', 'src-ip', 'src-mac', 'src-mixed-ip-port', 'src-port'];
function cfgLb(S, a, n) { const d = R(S); if (d.kind !== 'sw') return INV; if (n) { d.lb = 'src-dst-ip'; return ''; } const x = (a[0] || '').toLowerCase(); if (!x) return INC; const m = LBS.find(z => z === x) || (LBS.filter(z => z.startsWith(x)).length === 1 ? LBS.find(z => z.startsWith(x)) : null); if (!m) return { caret: 0 }; d.lb = m; return ''; }
// mode MST : la configuration ne s'applique qu'en sortant
function mstApply(S) { const d = R(S); if (S.pend) { d.stp.mst = Object.assign({}, d.stp.mst, S.pend); } S.pend = null; }
function mstShow(mst, title) {
  const used = new Set(); Object.entries(mst.map).forEach(([i, l]) => { if (+i) l.forEach(v => used.add(v)); });
  const i0 = ALLV.filter(v => !used.has(v));
  const rows = [['0', fmtVlans(i0)], ...Object.entries(mst.map).filter(([i, l]) => +i && l.length).sort((x, y) => +x[0] - +y[0]).map(([i, l]) => [i, fmtVlans(l)])];
  return [title, `Name      [${mst.name}]`, `Revision  ${mst.rev}     Instances configured ${rows.length}`, '', 'Instance  Vlans mapped', '--------  ---------------------------------------------------------------------', ...rows.map(([i, l]) => i.padEnd(10) + l), '-------------------------------------------------------------------------------'].filter(x => x != null).join('\n');
}
function cfgMstInst(S, a, n) {
  const p = S.pend; const i = +a[0]; if (!a[0]) return INC; if (!(Number.isInteger(i) && i >= 1 && i <= 4094)) return { caret: 0 };
  if (n && !a[1]) { delete p.map[i]; return ''; }
  if (!a[1] || !'vlan'.startsWith(a[1].toLowerCase())) return a[1] ? { caret: 1 } : INC;
  const l = parseVlans(a.slice(2).join('')); if (!l) return a[2] ? { caret: 2 } : INC;
  if (n) { p.map[i] = (p.map[i] || []).filter(v => !l.includes(v)); return ''; }
  for (const k of Object.keys(p.map)) if (+k !== i) p.map[k] = p.map[k].filter(v => !l.includes(v));
  p.map[i] = [...new Set((p.map[i] || []).concat(l))].sort((x, y) => x - y); return '';
}
function cfgPoolNet(S, a, n) {
  const p = R(S).pools[S.ctx]; if (n) { p.net = null; p.mask = null; return ''; }
  const ip = ip2n(a[0] || ''); if (ip == null) return a[0] ? { caret: 0 } : INC;
  let m = null; if (a[1] && /^\/\d+$/.test(a[1])) m = maskOf(+a[1].slice(1)); else if (a[1]) m = ip2n(a[1]); else { const o = ip >>> 24; m = o < 128 ? maskOf(8) : o < 192 ? maskOf(16) : maskOf(24); }
  if (m == null || !isMask(m)) return { caret: 1 };
  p.net = (ip & m) >>> 0; p.mask = m; return '';
}

// ---------------------------------------------------------------- tables de commandes
const SHOWS = [];   // rempli plus bas (sorties « show »)
const EXEC_COMMON = () => [
  ...SHOWS,
  C_('ping', (S, a) => doPing(S, a), { rest: 1, ph: 'WORD' }),
  C_('terminal length', () => '', { rest: 1, ph: '<0-511>' }),
  C_('terminal monitor', () => ''),
  C_('exit', S => { S.mode = 'exec'; return ''; }),
];
function clearPsec(S, a, kind) {
  const d = R(S); if (d.kind !== 'sw') return INV;
  let ifs = Object.keys(d.ifs);
  const k = a.findIndex(x => 'interface'.startsWith(x.toLowerCase()) && x.length > 1); if (k >= 0) { const ifn = ifArg(a.slice(k + 1)); if (!ifn || !d.ifs[ifn]) return INV; ifs = [ifn]; }
  for (const n of ifs) { const i = d.ifs[n]; if (!i.ps) continue; if (kind === 'sticky') i.ps.macs = i.ps.macs.filter(x => !x.sticky); else if (kind === 'all') i.ps.macs = []; i.vseen = []; }
  return '';
}
function buildCmds() {
  const IF_SW = [
    C_('switchport', (S, a, n) => cfgSwitchport(S, a, n)),
    C_('switchport mode', (S, a, n) => cfgMode(S, a, n), { rest: 1, sub: [['access', 'Set trunking mode to ACCESS unconditionally'], ['dynamic', 'Set trunking mode to dynamically negotiate access or trunk mode'], ['trunk', 'Set trunking mode to TRUNK unconditionally']] }),
    C_('switchport nonegotiate', (S, a, n) => cfgNonego(S, a, n)),
    C_('switchport access vlan', (S, a, n) => cfgAccVlan(S, a, n), { rest: 1, ph: '<1-4094>' }),
    C_('switchport voice vlan', (S, a, n) => { if (SV(S)) return INV; const v = +a[0]; if (n) return eachIf(S, i => { i.voice = null; }); if (!(v >= 1 && v <= 4094)) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { i.voice = v; }); }, { rest: 1, ph: '<1-4094>' }),
    C_('switchport trunk native vlan', (S, a, n) => cfgNative(S, a, n), { rest: 1, ph: '<1-4094>' }),
    C_('switchport trunk allowed vlan', (S, a, n) => cfgAllowed(S, a, n), { rest: 1, sub: [['WORD', 'VLAN IDs of the allowed VLANs when this port is in trunking mode'], ['add', 'add VLANs to the current list'], ['all', 'all VLANs'], ['except', 'all VLANs except the following'], ['none', 'no VLANs'], ['remove', 'remove VLANs from the current list']] }),
    C_('switchport trunk encapsulation', (S, a) => { if (SV(S)) return INV; return /^dot1q$/i.test(a[0] || '') ? '' : (a[0] ? { caret: 0 } : INC); }, { rest: 1, sub: [['dot1q', 'Interface uses only 802.1q trunking encapsulation when trunking']] }),
    C_('switchport port-security', (S, a, n) => cfgPsec(S, a, n), { rest: 1, sub: [['aging', 'Port-security aging commands'], ['mac-address', 'Secure mac address'], ['maximum', 'Max secure addresses'], ['violation', 'Security violation mode']] }),
    C_('channel-group', (S, a, n) => cfgChannel(S, a, n), { rest: 1, ph: '<1-128> mode {active | passive | on | desirable | auto}' }),
    C_('channel-protocol', () => '', { rest: 1, sub: [['lacp', 'Prepare interface for LACP protocol'], ['pagp', 'Prepare interface for PAgP protocol']] }),
    C_('lacp rate', () => '', { rest: 1, sub: [['fast', 'LACP Fast Rate Option'], ['normal', 'LACP Normal Rate Option']] }),
    C_('lacp port-priority', () => '', { rest: 1, ph: '<0-65535>' }),
    C_('spanning-tree', (S, a, n) => cfgIfStp(S, a, n), { rest: 1, sub: [['bpdufilter', 'Don\'t send or receive BPDUs on this interface'], ['bpduguard', 'Don\'t accept BPDUs on this interface'], ['cost', 'Change an interface\'s spanning tree port path cost'], ['guard', 'Change an interface\'s spanning tree guard mode'], ['link-type', 'Specify a link type for spanning tree protocol use'], ['mst', 'Multiple spanning tree'], ['port-priority', 'Change an interface\'s spanning tree port priority'], ['portfast', 'Portfast options for the interface'], ['vlan', 'VLAN Switch Spanning Tree']] }),
    C_('storm-control', (S, a, n) => cfgStorm(S, a, n), { rest: 1, sub: [['action', 'Action to take for storm-control'], ['broadcast', 'Broadcast address storm control'], ['multicast', 'Multicast address storm control'], ['unicast', 'Unicast address storm control']] }),
    C_('udld', (S, a, n) => cfgUdldIf(S, a, n), { rest: 1, sub: [['port', 'Enable UDLD protocol on this interface']] }),
    C_('ip dhcp snooping trust', (S, a, n) => SV(S) || eachIf(S, i => { i.snTrust = !n; })),
    C_('ip dhcp snooping limit rate', (S, a, n) => { if (SV(S)) return INV; if (n) return eachIf(S, i => { i.snRate = null; }); const v = +a[0]; if (!(v >= 1 && v <= 2048)) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { i.snRate = v; }); }, { rest: 1, ph: '<1-2048>' }),
    C_('ip arp inspection trust', (S, a, n) => SV(S) || eachIf(S, i => { i.daiTrust = !n; })),
    C_('ip arp inspection limit rate', (S, a, n) => { if (SV(S)) return INV; if (n) return eachIf(S, i => { i.daiRate = null; }); const v = +a[0]; if (!(v >= 0 && v <= 2048)) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { i.daiRate = v; }); }, { rest: 1, ph: '<0-2048>' }),
    C_('ip address', (S, a, n) => cfgIpAddr(S, a, n), { rest: 1, ph: 'A.B.C.D A.B.C.D' }),
    C_('ip helper-address', (S, a, n) => cfgHelper(S, a, n), { rest: 1, ph: 'A.B.C.D' }),
    C_('ip dhcp relay information trusted', (S, a, n) => eachIf(S, i => { i.relayTrust = !n; })),
    C_('shutdown', (S, a, n) => cfgShut(S, a, n)),
    C_('description', (S, a, n) => eachIf(S, i => { i.desc = n ? '' : a.join(' '); }), { rest: 1, ph: 'LINE' }),
    C_('speed', () => '', { rest: 1, sub: [['10', 'Force 10 Mbps operation'], ['100', 'Force 100 Mbps operation'], ['1000', 'Force 1000 Mbps operation'], ['auto', 'Enable AUTO speed configuration']] }),
    C_('duplex', () => '', { rest: 1, sub: [['auto', 'Enable AUTO duplex configuration'], ['full', 'Force full duplex operation'], ['half', 'Force half-duplex operation']] }),
    C_('power inline', () => '', { rest: 1 }),
    C_('exit', S => { S.mode = 'conf'; S.ifs = []; return ''; }),
    C_('end', S => endCfg(S)),
  ];
  const IF_RT = [
    C_('ip address', (S, a, n) => cfgIpAddr(S, a, n), { rest: 1, ph: 'A.B.C.D A.B.C.D' }),
    C_('ip helper-address', (S, a, n) => cfgHelper(S, a, n), { rest: 1, ph: 'A.B.C.D' }),
    C_('ip dhcp relay information trusted', (S, a, n) => eachIf(S, i => { i.relayTrust = !n; })),
    C_('encapsulation dot1q', (S, a, n) => cfgEncap(S, ['dot1q', ...a], n), { rest: 1, ph: '<1-4094> [native]' }),
    C_('shutdown', (S, a, n) => cfgShut(S, a, n)),
    C_('description', (S, a, n) => eachIf(S, i => { i.desc = n ? '' : a.join(' '); }), { rest: 1, ph: 'LINE' }),
    C_('negotiation auto', () => ''),
    C_('exit', S => { S.mode = 'conf'; S.ifs = []; return ''; }),
    C_('end', S => endCfg(S)),
  ];
  const CONF_COMMON = [
    C_('hostname', (S, a, n) => { if (n) { R(S).host = R(S).kind === 'rt' ? 'Router' : 'Switch'; return ''; } if (!a[0]) return INC; R(S).host = a[0]; return ''; }, { rest: 1, ph: 'WORD' }),
    C_('interface', (S, a) => cfgInterface(S, a), { rest: 1, ph: '<interface>' }),
    C_('ip', (S, a, n) => cfgIpGlobal(S, a, n), { rest: 1, sub: [['arp', 'IP ARP global configuration'], ['default-gateway', 'Specify default gateway (if not routing IP)'], ['dhcp', 'Configure DHCP server and relay parameters'], ['route', 'Establish static routes'], ['routing', 'Enable IP routing']] }),
    C_('cdp run', () => ''), C_('lldp run', () => ''), C_('service password-encryption', () => ''),
    C_('end', S => endCfg(S)),
    C_('exit', S => endCfg(S)),
  ];
  const CONF_SW = [
    ...CONF_COMMON,
    C_('interface range', (S, a) => cfgRange(S, a), { rest: 1, ph: '<interface> - <n>' }),
    C_('vlan', (S, a, n) => cfgVlan(S, a, n), { rest: 1, ph: 'WORD' }),
    C_('vtp', (S, a, n) => cfgVtp(S, a, n), { rest: 1, sub: [['domain', 'Set the name of the VTP administrative domain.'], ['mode', 'Configure VTP device mode'], ['password', 'Set the password for the VTP administrative domain'], ['pruning', 'Set the administrative domain to permit pruning'], ['version', 'Set the administrative domain VTP version']] }),
    C_('spanning-tree', (S, a, n) => cfgStpGlobal(S, a, n), { rest: 1, sub: [['etherchannel', 'Spanning tree etherchannel specific configuration'], ['extend', 'Spanning Tree 802.1t extensions'], ['loopguard', 'Spanning tree loopguard options'], ['mode', 'Spanning tree operating mode'], ['mst', 'Multiple spanning tree configuration'], ['pathcost', 'Spanning tree pathcost options'], ['portfast', 'Spanning tree portfast options'], ['vlan', 'VLAN Switch Spanning Tree']] }),
    C_('errdisable', (S, a, n) => cfgErrdis(S, a, n), { rest: 1, sub: [['detect', 'Error disable detection'], ['recovery', 'Error disable recovery']] }),
    C_('arp', (S, a, n) => cfgArpAcl(S, a, n), { rest: 1, sub: [['access-list', 'Configure ARP access lists']] }),
    C_('udld', (S, a, n) => cfgUdldGlobal(S, a, n), { rest: 1, sub: [['aggressive', 'Enable UDLD protocol in aggressive mode on fiber ports except where locally configured'], ['enable', 'Enable UDLD protocol on fiber ports except where locally configured'], ['message', 'Set UDLD message parameters']] }),
    C_('port-channel load-balance', (S, a, n) => cfgLb(S, a, n), { rest: 1, sub: LBS.map(x => [x, '']) }),
  ];
  const CMD = {
    exec: [...EXEC_COMMON(), C_('enable', S => { S.mode = 'priv'; return ''; })],
    priv: [...EXEC_COMMON(),
      C_('enable', () => ''), C_('disable', S => { S.mode = 'exec'; return ''; }),
      C_('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
      C_('clear mac address-table dynamic', () => '', { rest: 1, sub: [['address', 'address keyword'], ['interface', 'interface keyword'], ['vlan', 'vlan keyword']] }),
      C_('clear port-security sticky', (S, a) => clearPsec(S, a, 'sticky'), { rest: 1, sub: [['address', 'MAC address'], ['interface', 'Interface']] }),
      C_('clear port-security all', (S, a) => clearPsec(S, a, 'all'), { rest: 1 }),
      C_('clear port-security dynamic', (S, a) => clearPsec(S, a, 'dynamic'), { rest: 1 }),
      C_('clear spanning-tree detected-protocols', () => '', { rest: 1 }),
      C_('clear ip dhcp snooping binding', () => '', { rest: 1 }),
      C_('clear ip dhcp binding', () => '', { rest: 1 }),
      C_('clear logging', S => { S.pending = ans => { if (!ans || /^y/i.test(ans) || ans === '[confirm]') R(S).log = []; return ''; }; return { ask: 'Clear logging buffer [confirm]' }; }),
      C_('copy running-config startup-config', S => { S.pending = () => { R(S).saved = true; return '\nBuilding configuration...\n[OK]'; }; return { ask: 'Destination filename [startup-config]? ' }; }),
      C_('write memory', S => { R(S).saved = true; return 'Building configuration...\n[OK]'; }),
    ],
  };
  const SW = Object.assign({}, CMD, {
    conf: CONF_SW, if: IF_SW, ifr: IF_SW,
    vlan: [
      C_('name', (S, a, n) => { const d = R(S); if (!a[0] && !n) return INC; if (a[0] && a[0].length > 32) return { caret: 0 }; for (const v of S.ctx) { d.vlans[v] = d.vlans[v] || {}; d.vlans[v].name = n ? 'VLAN' + pad4(v) : a[0]; } if (d.vtp.mode === 'server') d.vtp.rev++; return ''; }, { rest: 1, ph: 'WORD' }),
      C_('state', (S, a) => { const d = R(S); const x = ['active', 'suspend'].find(z => z.startsWith((a[0] || '-').toLowerCase())); if (!x) return a[0] ? { caret: 0 } : INC; for (const v of S.ctx) d.vlans[v].suspended = x === 'suspend'; return ''; }, { rest: 1, sub: [['active', 'VLAN Active State'], ['suspend', 'VLAN Suspended State']] }),
      C_('exit', S => { S.mode = 'conf'; S.ctx = null; return ''; }),
      C_('end', S => endCfg(S)),
    ],
    mst: [
      C_('name', (S, a, n) => { S.pend.name = n ? '' : (a[0] || ''); return a[0] || n ? '' : INC; }, { rest: 1, ph: 'WORD' }),
      C_('revision', (S, a, n) => { const v = +a[0]; if (n) { S.pend.rev = 0; return ''; } if (!(Number.isInteger(v) && v >= 0 && v <= 65535)) return a[0] ? { caret: 0 } : INC; S.pend.rev = v; return ''; }, { rest: 1, ph: '<0-65535>' }),
      C_('instance', (S, a, n) => cfgMstInst(S, a, n), { rest: 1, ph: '<1-4094> vlan <1-4094>' }),
      C_('show pending', S => mstShow(S.pend, 'Pending MST configuration')),
      C_('show current', S => mstShow(R(S).stp.mst, 'Current MST configuration')),
      C_('abort', S => { S.pend = null; S.mode = 'conf'; return ''; }),
      C_('exit', S => { mstApply(S); S.mode = 'conf'; return ''; }),
      C_('end', S => { mstApply(S); return endCfg(S); }),
    ],
    pool: POOL_CMDS(), arpacl: [
      C_('permit', (S, a, n) => cfgArpAce(S, a, n), { rest: 1, sub: [['ip', 'Specify IP packet']] }),
      C_('deny', () => '% (simulateur) les entrées deny explicites ne sont pas nécessaires : la fin de la liste refuse tout ce qui n\'est pas autorisé', { rest: 1 }),
      C_('exit', S => { S.mode = 'conf'; return ''; }),
      C_('end', S => endCfg(S)),
    ],
  });
  const RT = Object.assign({}, CMD, { conf: [...CONF_COMMON], if: IF_RT, subif: IF_RT, pool: POOL_CMDS() });
  return { sw: SW, rt: RT };
}
function POOL_CMDS() {
  return [
    C_('network', (S, a, n) => cfgPoolNet(S, a, n), { rest: 1, ph: 'A.B.C.D [A.B.C.D | /nn]' }),
    C_('default-router', (S, a, n) => { const p = R(S).pools[S.ctx]; if (n) { p.dr = []; return ''; } const l = a.map(ip2n); if (!a.length) return INC; if (l.some(x => x == null)) return { caret: l.findIndex(x => x == null) }; p.dr = l; return ''; }, { rest: 1, ph: 'A.B.C.D' }),
    C_('dns-server', (S, a, n) => { const p = R(S).pools[S.ctx]; if (n) { p.dns = []; return ''; } const l = a.map(ip2n); if (!a.length) return INC; if (l.some(x => x == null)) return { caret: l.findIndex(x => x == null) }; p.dns = l; return ''; }, { rest: 1, ph: 'A.B.C.D' }),
    C_('domain-name', (S, a, n) => { const p = R(S).pools[S.ctx]; p.dom = n ? null : a[0] || null; return a[0] || n ? '' : INC; }, { rest: 1, ph: 'WORD' }),
    C_('lease', (S, a, n) => { const p = R(S).pools[S.ctx]; if (n) { p.lease = 1; return ''; } if (/^infinite$/i.test(a[0] || '')) { p.lease = 'infinite'; return ''; } const v = +a[0]; if (!(v >= 0 && v <= 365)) return a[0] ? { caret: 0 } : INC; p.lease = v; return ''; }, { rest: 1, ph: '<0-365> [<0-23> [<0-59>]]' }),
    C_('exit', S => { S.mode = 'conf'; return ''; }),
    C_('end', S => endCfg(S)),
  ];
}
function endCfg(S) { if (S.mode === 'mst') mstApply(S); S.mode = 'priv'; S.ifs = []; S.ctx = null; if (!S.L.boot) emit(S.L, S.rn, `%SYS-5-CONFIG_I: Configured from console by quentin on vty0 (10.10.99.21)`); return ''; }
let CMDS = null;
const cmdList = (S, mode) => { CMDS ||= buildCmds(); return (R(S).kind === 'rt' ? CMDS.rt : CMDS.sw)[mode || S.mode] || []; };

// ---------------------------------------------------------------- exécution d'une ligne
// mots-clés du mode exec d'un vrai IOS-XE, pour signaler les abréviations ambiguës (« c », « w », « co »…)
const EXEC_KW = ['archive', 'cd', 'clear', 'clock', 'configure', 'connect', 'copy', 'debug', 'delete', 'dir', 'disable', 'disconnect', 'enable', 'erase', 'exit', 'logout', 'more', 'ping', 'reload', 'send', 'set', 'setup', 'show', 'ssh', 'systat', 'telnet', 'terminal', 'traceroute', 'undebug', 'verify', 'where', 'write'];
function iosExec(S, line) {
  const L = S.L;
  if (S.pending) { const f = S.pending; S.pending = null; const o = f(line.trim()); if (!L.boot) compute(L); return { out: o || '' }; }
  const [cmd, ...pipes] = line.split('|');
  let toks = tokenize(cmd); if (!toks.length) return { out: '' };
  const mode = S.mode;
  if (isCfg(mode) && toks[0].toLowerCase() === 'do' && toks.length > 1) {
    const save = S.mode, ifs = S.ifs; S.mode = 'priv'; const r = iosExec(S, toks.slice(1).join(' ') + (pipes.length ? '|' + pipes.join('|') : '')); if (S.mode === 'priv') { S.mode = save; S.ifs = ifs; } return r;
  }
  let neg = false;
  if (toks[0].toLowerCase() === 'no' && isCfg(mode)) { neg = true; toks = toks.slice(1); if (!toks.length) return { out: INC.trim() }; }
  if (toks[0].toLowerCase() === 'default' && isCfg(mode) && toks[1] && /^int/i.test(toks[1])) return { out: defaultIf(S, toks.slice(2)) };
  if ((mode === 'exec' || mode === 'priv') && toks.length === 1 && EXEC_KW.filter(k => k.startsWith(toks[0].toLowerCase())).length > 1 && !EXEC_KW.includes(toks[0].toLowerCase())) return { out: `% Ambiguous command:  "${line.trim()}"` };
  let res = resolveCmd(cmdList(S, mode), toks);
  if (!res.c && !['exec', 'priv', 'conf'].includes(mode)) {
    const r2 = resolveCmd(cmdList(S, 'conf'), toks); if (r2.c) { if (mode === 'mst') mstApply(S); S.mode = 'conf'; S.ifs = []; S.ctx = null; res = r2; }
  }
  if (!res.c && mode === 'exec') { const r3 = resolveCmd(cmdList(S, 'priv'), toks); if (r3.c) return { out: caret(S, cmd, 0).replace(/\n$/, '') }; }
  if (!res.c) {
    if (res.err === 'amb') return { out: `% Ambiguous command:  "${line.trim()}"` };
    if (res.err === 'inc') return { out: INC };
    return { out: caret(S, (neg ? 'no ' : '') + cmd, res.pos + (neg ? 1 : 0)).replace(/\n$/, '') };
  }
  let o = res.c.f(S, res.args, neg);
  let ask = null;
  if (o && typeof o === 'object' && !Array.isArray(o)) { if (o.caret != null) o = caret(S, (neg ? 'no ' : '') + cmd, o.caret + res.c.w.length + (neg ? 1 : 0)).replace(/\n$/, ''); else { ask = o.ask; o = ''; } }
  if (o === INV) o = caret(S, (neg ? 'no ' : '') + cmd, Math.max(0, tokenize(cmd).length - 1) + (neg ? 1 : 0)).replace(/\n$/, '');
  o = o || '';
  if (pipes.length && o) o = applyPipes(o, pipes);
  if (isCfg(mode) && !L.boot) { R(S).saved = false; compute(L); }
  else if (!L.boot && /^(clear|copy|write)$/.test(res.c.w[0])) compute(L);
  return { out: o, ask };
}
function defaultIf(S, a) {
  const d = R(S); const l = parseRange(d, a.join(' ')); if (!l) return a.length ? caret(S, 'default interface ' + a.join(' '), 2).trim() : INC;
  for (const n of l) { if (d.kind === 'sw') { const keep = d.ifs[n].err; d.ifs[n] = Object.assign(mkPort(), n.startsWith('Vl') ? { sw: false, svi: true } : {}); d.ifs[n].err = keep; } }
  if (!S.L.boot) { d.saved = false; compute(S.L); }
  return l.map(n => `Interface ${longIf(n)} set to default configuration`).join('\n');
}
function iosWords(S, line) {
  const ends = /\s$/.test(line) || line === '';
  let toks = tokenize(line), list = cmdList(S);
  if (isCfg(S.mode) && toks[0] && toks[0].toLowerCase() === 'do' && (toks.length > 1 || ends)) { toks = toks.slice(1); list = cmdList(S, 'priv'); }
  if (isCfg(S.mode) && toks[0] && toks[0].toLowerCase() === 'no' && (toks.length > 1 || ends)) toks = toks.slice(1);
  const prev = ends ? toks : toks.slice(0, -1), part = ends ? '' : (toks[toks.length - 1] || '').toLowerCase();
  const opts = new Map();
  for (const c of list) {
    const w = c.w, n = Math.min(prev.length, w.length);
    let ok = true; for (let i = 0; i < n; i++) if (!w[i].startsWith(prev[i].toLowerCase())) { ok = false; break; }
    if (!ok) continue;
    if (prev.length < w.length) { if (w[prev.length].startsWith(part)) opts.set(w[prev.length], HELP[w[prev.length]] || ''); }
    else if (c.rest && prev.length === w.length) { (c.sub || []).forEach(([s, dsc]) => { if (s.toLowerCase().startsWith(part)) opts.set(s, dsc); }); if (c.ph && !part) opts.set(c.ph, ''); }
    if (prev.length === w.length && !part && !c.ph && !(c.sub && c.rest)) opts.set('<cr>', '');
  }
  return opts;
}
function iosHelp(S, line) {
  const o = iosWords(S, line); if (!o.size) return '% Unrecognized command';
  const ks = [...o.keys()].sort((a, b) => (a === '<cr>') - (b === '<cr>') || a.localeCompare(b));
  const w = Math.max(...ks.map(k => k.length)) + 2;
  return ks.map(k => '  ' + k.padEnd(w) + (o.get(k) || '')).join('\n');
}
function iosComplete(S, line) {
  if (/\s$/.test(line) || !line.trim()) return null;
  const toks = tokenize(line), last = toks[toks.length - 1];
  const o = [...iosWords(S, line).keys()].filter(k => !/^[<A-Z]/.test(k));
  if (o.length === 1) return line.slice(0, line.length - last.length) + o[0] + ' ';
  const iff = normIf(last); if (iff && /\d/.test(last) && longIf(iff) !== last && R(S).ifs[iff]) return line.slice(0, line.length - last.length) + longIf(iff) + ' ';
  if (o.length > 1) { const common = o.reduce((acc, x) => { let k = 0; while (k < acc.length && acc[k] === x[k]) k++; return acc.slice(0, k); }); if (common.length > last.length) return line.slice(0, line.length - last.length) + common; }
  return null;
}

// ================================================================ sorties « show »
const SWO = S => R(S).kind === 'sw';
const ordIfs = d => Object.keys(d.ifs).sort(ifSort);
const physIfs = d => ordIfs(d).filter(n => !/^(Vl|Po|Lo)/.test(n) && !n.includes('.'));
const vname = (d, v) => d.vlans[v] ? d.vlans[v].name : null;
function ifState(L, dn, ifn) {
  // [statut court (show interfaces status), ligne « X is …, line protocol is … (…) »]
  const d = L.D[dn], i = d.ifs[ifn], c = L.c;
  if (ifn.startsWith('Vl')) { if (i.shut) return ['disabled', 'administratively down', 'down']; return c.svi[PK(dn, ifn)] ? ['connected', 'up', 'up'] : ['notconnect', 'up', 'down']; }
  if (ifn.startsWith('Po')) { const st = c.po[PK(dn, ifn)]; if (i.shut) return ['disabled', 'administratively down', 'down']; return st && st.up ? ['connected', 'up', 'up'] : ['notconnect', 'down', 'down']; }
  if (i.shut) return ['disabled', 'administratively down', 'down'];
  if (ifn.includes('.')) return ifState(L, dn, ifn.split('.')[0]); // une sous-interface suit l'état de son interface physique
  if (i.err) return ['err-disabled', 'down', 'down'];
  const P = c.P[PK(dn, ifn)]; if (!P || !P.up) return ['notconnect', 'down', 'down'];
  if (P.lacp === 's') return ['suspended', 'up', 'down'];
  if (d.kind === 'sw') { const o = c.O[PK(dn, logical(L, dn, ifn))]; if (o && o.mode === 'access' && !vlanOk(d, i.acc)) return ['inactive', 'up', 'up']; }
  return ['connected', 'up', 'up'];
}
const media = (d, ifn, P) => ifn.startsWith('Po') ? 'N/A' : /^Te/.test(ifn) ? (P ? 'SFP-10GBase-SR' : 'Not Present') : isFiber(d, ifn) ? (P ? 'SFP-1000BaseSX' : 'Not Present') : '10/100/1000BaseTX';
function showVersion(S) {
  const d = R(S), L = S.L;
  if (d.kind === 'rt') return ['Cisco IOS XE Software, Version 17.12.04', 'Cisco IOS Software [Dublin], c8000be Software (X86_64_LINUX_IOSD-UNIVERSALK9-M), Version 17.12.4, RELEASE SOFTWARE (fc3)', 'Technical Support: http://www.cisco.com/techsupport', 'Copyright (c) 1986-2024 by Cisco Systems, Inc.', 'Compiled Tue 03-Sep-24 19:31 by mcpre', '', 'ROM: 17.3(8r)', '', `${d.host} uptime is 23 weeks, 4 days, 2 hours, 51 minutes`, 'Uptime for this control processor is 23 weeks, 4 days, 2 hours, 53 minutes', 'System returned to ROM by Reload Command', 'System image file is "bootflash:c8000be-universalk9.17.12.04.SPA.bin"', 'Last reload reason: Reload Command', '', `cisco ${d.model} (1RU) processor with 3758592K/6147K bytes of memory.`, `Processor board ID ${HW[d.name].sn}`, '4 Gigabit Ethernet interfaces', '32768K bytes of non-volatile configuration memory.', '8388608K bytes of physical memory.', '', 'Configuration register is 0x2102'].join('\n');
  const lite = /9200/.test(d.model), img = lite ? 'CAT9K_LITE_IOSXE' : 'CAT9K_IOSXE', hw = HW[d.name];
  const nGi = hw.ports.filter(p => p.startsWith('Gi')).length, nTe = hw.ports.filter(p => p.startsWith('Te')).length;
  return ['Cisco IOS XE Software, Version 17.12.04', `Cisco IOS Software [Dublin], Catalyst L3 Switch Software (${img}), Version 17.12.4, RELEASE SOFTWARE (fc3)`, 'Technical Support: http://www.cisco.com/techsupport', 'Copyright (c) 1986-2024 by Cisco Systems, Inc.', 'Compiled Tue 03-Sep-24 19:31 by mcpre', '', '', 'ROM: IOS-XE ROMMON', 'BOOTLDR: System Bootstrap, Version 17.12.1r, RELEASE SOFTWARE (P)', '',
    `${d.host} uptime is 41 weeks, 2 days, 7 hours, 12 minutes`, 'Uptime for this control processor is 41 weeks, 2 days, 7 hours, 14 minutes', 'System returned to ROM by Reload Command', 'System image file is "flash:packages.conf"', 'Last reload reason: Reload Command', '', '',
    'Technology Package License Information: ', '', '------------------------------------------------------------------------------', 'Technology-package                                     Technology-package', 'Current                        Type                       Next reboot  ', '------------------------------------------------------------------------------', `${hw.lic.padEnd(22)}Smart License                  ${hw.lic}`, `${(hw.lic.replace('network', 'dna')).padEnd(22)}Subscription Smart License     ${hw.lic.replace('network', 'dna')}`, '', '',
    `cisco ${d.model} (${lite ? 'ARM64' : 'X86'}) processor with ${lite ? '1048576K/6147K' : '1333273K/6147K'} bytes of memory.`, `Processor board ID ${hw.sn}`, `${nGi} Gigabit Ethernet interfaces`, ...(nTe ? [`${nTe} Ten Gigabit Ethernet interfaces`] : []), '2048K bytes of non-volatile configuration memory.', '', `Base Ethernet MAC Address          : ${macHex(d.mac).match(/../g).join(':')}`, `Model Number                       : ${d.model}`, `System Serial Number               : ${hw.sn}`, '',
    'Switch Ports Model              SW Version        SW Image              Mode   ', '------ ----- -----              ----------        ----------            ----   ', `*    1 ${String(hw.ports.length + 1).padEnd(5)} ${d.model.padEnd(18)} 17.12.04          ${img.padEnd(21)} INSTALL`, '', 'Configuration register is 0x102'].join('\n');
}
function runPort(d, ifn) {
  const i = d.ifs[ifn], o = [`interface ${longIf(ifn)}`];
  if (d.kind === 'rt') {
    if (i.desc) o.push(' description ' + i.desc);
    if (i.encap) o.push(` encapsulation dot1Q ${i.encap.v}${i.encap.native ? ' native' : ''}`);
    o.push(i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address');
    for (const h of i.helper) o.push(' ip helper-address ' + n2ip(h));
    if (i.relayTrust) o.push(' ip dhcp relay information trusted');
    if (i.shut) o.push(' shutdown');
    if (!ifn.includes('.')) o.push(' negotiation auto');
    return o;
  }
  if (i.desc) o.push(' description ' + i.desc);
  if (ifn.startsWith('Vl') || !i.sw) {
    if (!i.sw && !ifn.startsWith('Vl')) o.push(' no switchport');
    o.push(i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address');
    for (const h of i.helper) o.push(' ip helper-address ' + n2ip(h));
    if (i.relayTrust) o.push(' ip dhcp relay information trusted');
    if (i.shut) o.push(' shutdown'); return o;
  }
  if (i.acc !== 1) o.push(' switchport access vlan ' + i.acc);
  if (i.native !== 1) o.push(' switchport trunk native vlan ' + i.native);
  if (i.allowed) o.push(' switchport trunk allowed vlan ' + fmtVlans(i.allowed));
  if (i.mode === 'access') o.push(' switchport mode access'); else if (i.mode === 'trunk') o.push(' switchport mode trunk'); else if (i.mode === 'desirable') o.push(' switchport mode dynamic desirable');
  if (i.nonego) o.push(' switchport nonegotiate');
  if (i.voice) o.push(' switchport voice vlan ' + i.voice);
  if (i.ps.max !== 1) o.push(' switchport port-security maximum ' + i.ps.max);
  if (i.ps.viol !== 'shutdown') o.push(' switchport port-security violation ' + i.ps.viol);
  if (i.ps.aging) o.push(' switchport port-security aging time ' + i.ps.aging);
  if (i.ps.sticky) o.push(' switchport port-security mac-address sticky');
  for (const m of i.ps.macs) o.push(` switchport port-security mac-address ${m.sticky ? 'sticky ' : ''}${m.mac}`);
  if (i.ps.on) o.push(' switchport port-security');
  if (i.daiTrust) o.push(' ip arp inspection trust'); if (i.daiRate != null) o.push(' ip arp inspection limit rate ' + i.daiRate);
  if (i.storm.bc != null) o.push(' storm-control broadcast level ' + i.storm.bc.toFixed(2));
  if (i.storm.mc != null) o.push(' storm-control multicast level ' + i.storm.mc.toFixed(2));
  if (i.storm.uc != null) o.push(' storm-control unicast level ' + i.storm.uc.toFixed(2));
  if (i.storm.action) o.push(' storm-control action ' + i.storm.action);
  if (i.shut) o.push(' shutdown');
  if (i.cg) o.push(` channel-group ${i.cg.id} mode ${i.cg.mode}`);
  if (i.stp.pf === 'edge') o.push(' spanning-tree portfast'); else if (i.stp.pf === 'trunk') o.push(' spanning-tree portfast trunk'); else if (i.stp.pf === 'disable') o.push(' spanning-tree portfast disable');
  if (i.stp.bf) o.push(' spanning-tree bpdufilter ' + i.stp.bf);
  if (i.stp.bg) o.push(' spanning-tree bpduguard ' + i.stp.bg);
  if (i.stp.guard) o.push(' spanning-tree guard ' + i.stp.guard);
  for (const [k, v] of Object.entries(i.stp.cost)) o.push(k === 'all' ? ' spanning-tree cost ' + v : ` spanning-tree ${k[0] === 'm' ? 'mst' : 'vlan'} ${k.slice(1)} cost ${v}`);
  for (const [k, v] of Object.entries(i.stp.prio)) o.push(k === 'all' ? ' spanning-tree port-priority ' + v : ` spanning-tree ${k[0] === 'm' ? 'mst' : 'vlan'} ${k.slice(1)} port-priority ${v}`);
  if (i.udld === 'aggressive') o.push(' udld port aggressive'); else if (i.udld === 'normal') o.push(' udld port'); else if (i.udld === 'disable') o.push(' udld port disable');
  if (i.snRate != null) o.push(' ip dhcp snooping limit rate ' + i.snRate);
  if (i.snTrust) o.push(' ip dhcp snooping trust');
  return o;
}
function groupPrio(tab) { const by = {}; for (const [v, p] of Object.entries(tab)) (by[p] ||= []).push(+v); return Object.entries(by).sort((a, b) => Math.min(...a[1]) - Math.min(...b[1])); }
function showRun(S, a) {
  const d = R(S), L = S.L;
  if (a[0] && /^int/i.test(a[0])) { const ifn = ifArg(a.slice(1)); if (!ifn || !d.ifs[ifn]) return INV; const b = runPort(d, ifn); return ['Building configuration...', '', `Current configuration : ${b.join('\n').length + 6} bytes`, '!', ...b, 'end'].join('\n'); }
  const o = ['!', `! Last configuration change at ${hms(L)} UTC Wed Dec 16 2026 by quentin`, '!', 'version 17.12', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', 'service password-encryption', ...(d.kind === 'sw' ? ['service call-home', 'platform punt-keepalive disable-kernel-core'] : ['platform qfp utilization monitor load 80', 'platform punt-keepalive disable-kernel-core']), '!', 'hostname ' + d.host, '!', 'boot-start-marker', 'boot-end-marker', '!'];
  if (d.kind === 'sw') o.push('vrf definition Mgmt-vrf', ' !', ' address-family ipv4', ' exit-address-family', ' !', ' address-family ipv6', ' exit-address-family', '!');
  o.push('logging buffered 102400', 'enable secret 9 $9$wVnOq8yJ0kEYp.$Zx1cQe3eRrVb4Jp0jH9yD2xg1q5w8mT6aS7uN3vK0lI', '!', 'aaa new-model', '!', 'aaa authentication login default local', 'aaa authorization exec default local', '!', 'aaa session-id common', 'clock timezone UTC 0 0', '!');
  if (d.kind === 'sw') o.push(`switch 1 provision ${d.model.toLowerCase()}`, '!');
  if (d.kind === 'sw' && d.routing) o.push('ip routing', '!');
  for (const [a1, b1] of d.excl) o.push(`ip dhcp excluded-address ${n2ip(a1)}${b1 !== a1 ? ' ' + n2ip(b1) : ''}`);
  for (const [n, p] of Object.entries(d.pools)) { o.push('!', 'ip dhcp pool ' + n); if (p.net != null) o.push(` network ${n2ip(p.net)} ${n2ip(p.mask)}`); if (p.dr.length) o.push(' default-router ' + p.dr.map(n2ip).join(' ') + ' '); if (p.dns.length) o.push(' dns-server ' + p.dns.map(n2ip).join(' ') + ' '); if (p.dom) o.push(' domain-name ' + p.dom); if (p.lease !== 1) o.push(' lease ' + p.lease); }
  if (d.relayTrustAll) o.push('ip dhcp relay information trust-all');
  if (d.kind === 'sw') {
    if (d.snoop.vlans.length) o.push('ip dhcp snooping vlan ' + fmtVlans(d.snoop.vlans));
    if (!d.snoop.opt82) o.push('no ip dhcp snooping information option');
    if (d.snoop.allowUntrusted) o.push('ip dhcp snooping information option allow-untrusted');
    if (d.snoop.on) o.push('ip dhcp snooping');
    o.push('!', 'login on-success log', '!');
    if (d.vtp.mode === 'transparent' || d.vtp.mode === 'off') { if (d.vtp.domain) o.push('vtp domain ' + d.vtp.domain); o.push('vtp mode ' + d.vtp.mode); if (d.vtp.ver !== 1) o.push('vtp version ' + d.vtp.ver); }
    o.push('!', 'license boot level ' + HW[d.name].lic + ' addon ' + HW[d.name].lic.replace('network', 'dna'), '!', 'diagnostic bootup level minimal', '!');
    if (d.err.causes.length) { for (const cz of d.err.causes) o.push('errdisable recovery cause ' + cz); }
    if (d.err.interval !== 300) o.push('errdisable recovery interval ' + d.err.interval);
    o.push('!', 'spanning-tree mode ' + d.stp.mode);
    if (d.stp.pfDef) o.push('spanning-tree portfast default'); if (d.stp.bgDef) o.push('spanning-tree portfast bpduguard default'); if (d.stp.bfDef) o.push('spanning-tree portfast bpdufilter default');
    if (d.stp.lgDef) o.push('spanning-tree loopguard default'); if (d.stp.pcm === 'long') o.push('spanning-tree pathcost method long');
    o.push('spanning-tree extend system-id');
    if (d.stp.mode === 'mst' || d.stp.mst.name || Object.keys(d.stp.mst.map).length) { o.push('!', 'spanning-tree mst configuration'); if (d.stp.mst.name) o.push(' name ' + d.stp.mst.name); if (d.stp.mst.rev) o.push(' revision ' + d.stp.mst.rev); for (const [i, l] of Object.entries(d.stp.mst.map)) if (l.length) o.push(` instance ${i} vlan ${fmtVlans(l)}`); o.push('!'); }
    for (const [p, l] of groupPrio(d.stp.mst.prio)) o.push(`spanning-tree mst ${fmtVlans(l)} priority ${p}`);
    if (d.stp.off.length) o.push('no spanning-tree vlan ' + fmtVlans(d.stp.off));
    for (const [p, l] of groupPrio(d.stp.prio)) o.push(`spanning-tree vlan ${fmtVlans(l)} priority ${p}`);
    if (d.udld) o.push('udld ' + d.udld);
    if (d.lb !== 'src-dst-ip') o.push('port-channel load-balance ' + d.lb);
    o.push('memory free low-watermark processor 10000', '!', 'redundancy', ' mode sso', '!', 'transceiver type all', ' monitoring', '!');
    if (d.vtp.mode === 'transparent' || d.vtp.mode === 'off') for (const v of Object.keys(d.vlans).map(Number).sort((x, y) => x - y)) { if (v === 1 || (v >= 1002 && v <= 1005)) continue; o.push('vlan ' + v); if (d.vlans[v].name !== 'VLAN' + pad4(v)) o.push(' name ' + d.vlans[v].name); if (d.vlans[v].suspended) o.push(' state suspend'); o.push('!'); }
    o.push('class-map match-any system-cpp-police-ios-routing', '  description L2 control, Topology control, Routing control, Low Latency', '!');
    for (const ifn of ordIfs(d).filter(n => n.startsWith('Po'))) o.push(...runPort(d, ifn), '!');
    o.push('interface GigabitEthernet0/0', ' vrf forwarding Mgmt-vrf', ' no ip address', ' shutdown', ' negotiation auto', '!');
    for (const ifn of ordIfs(d).filter(n => !n.startsWith('Po'))) o.push(...runPort(d, ifn), '!');
    if (d.dgw != null) o.push('ip default-gateway ' + n2ip(d.dgw));
  } else {
    o.push('!', 'license udi pid C8200-1N-4T sn ' + HW[d.name].sn, 'memory free low-watermark processor 68484', '!', 'redundancy', '!');
    for (const ifn of ordIfs(d)) o.push(...runPort(d, ifn), '!');
  }
  o.push('ip forward-protocol nd', 'ip http server', 'ip http authentication local', 'ip http secure-server', '!');
  for (const r of d.routes) o.push(`ip route ${n2ip(r.net)} ${n2ip(r.mask)} ${n2ip(r.nh)}`);
  o.push('ip ssh version 2', '!');
  if (d.kind === 'sw') {
    for (const [v, n] of Object.entries(d.dai.filt)) o.push(`ip arp inspection filter ${n} vlan ${v}`);
    if (d.dai.validate.length) o.push('ip arp inspection validate ' + d.dai.validate.join(' '));
    if (d.dai.vlans.length) o.push('ip arp inspection vlan ' + fmtVlans(d.dai.vlans));
    for (const [n, l] of Object.entries(d.arpAcl)) { o.push('arp access-list ' + n); for (const e of l) o.push(` permit ip host ${n2ip(e.ip)} mac host ${e.mac}${e.log ? ' log' : ''}`); }
    o.push('!');
  }
  o.push('control-plane', ' service-policy input system-cpp-policy', '!', 'line con 0', ' stopbits 1', 'line vty 0 4', ' transport input ssh', 'line vty 5 15', ' transport input ssh', '!', 'end');
  const body = o.join('\n');
  return `Building configuration...\n\nCurrent configuration : ${body.length} bytes\n${body}`;
}
function vlanPorts(L, d, v) {
  const out = [];
  for (const ifn of ordIfs(d)) {
    if (/^(Vl|Lo)/.test(ifn)) continue; const i = d.ifs[ifn]; if (!i.sw) continue;
    if (!ifn.startsWith('Po') && i.cg && L.c.P[PK(d.name, ifn)] && L.c.P[PK(d.name, ifn)].lacp === 'P') continue;
    if (ifn.startsWith('Po') && !L.c.po[PK(d.name, ifn)]) continue;
    const o = L.c.O[PK(d.name, ifn)]; if (o && o.up && o.mode === 'trunk') continue;
    if (i.acc === v) out.push(ifn);
  }
  return out;
}
function showVlan(S, a) {
  const d = R(S), L = S.L; if (d.kind !== 'sw') return INV;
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
  const d = R(S); if (d.kind !== 'sw') return INV;
  const m = d.vtp.mode[0].toUpperCase() + d.vtp.mode.slice(1);
  const md5 = (hash(JSON.stringify(d.vlans) + d.vtp.rev).toString(16).padStart(8, '0') + hash(d.name).toString(16).padStart(8, '0')).toUpperCase().match(/../g);
  return ['VTP Version capable             : 1 to 3', `VTP version running             : ${d.vtp.ver}`, `VTP Domain Name                 : ${d.vtp.domain}`, 'VTP Pruning Mode                : Disabled', 'VTP Traps Generation            : Disabled', `Device ID                       : ${d.mac}`,
    d.vtp.by ? `Configuration last modified by 10.10.99.${10 + hash(d.vtp.by) % 40} at 12-16-26 08:41:07` : 'Configuration last modified by 0.0.0.0 at 0-0-00 00:00:00', ...(d.vtp.mode === 'server' ? ['Local updater ID is 0.0.0.0 (no valid interface found)'] : []), '',
    'Feature VLAN:', '--------------', `VTP Operating Mode                : ${m}`, 'Maximum VLANs supported locally   : 4096', `Number of existing VLANs          : ${Object.keys(d.vlans).length}`, `Configuration Revision            : ${d.vtp.mode === 'transparent' || d.vtp.mode === 'off' ? 0 : d.vtp.rev}`,
    `MD5 digest                        : 0x${md5.slice(0, 8).join(' 0x')} `, `                                    0x${md5.slice(0, 8).reverse().join(' 0x')} `].join('\n');
}
function showIfStatus(S, a) {
  const d = R(S), L = S.L; if (d.kind !== 'sw') return INV;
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
    const up = st === 'connected' || st === 'inactive'; const sp = ifn.startsWith('Te') ? '10G' : ifn.startsWith('Po') ? (bwOf(L, d.name, ifn) >= 10000 ? (bwOf(L, d.name, ifn) / 1000) + 'G' : bwOf(L, d.name, ifn) + '') : '1000';
    o.push(`${ifn.padEnd(12)} ${i.desc.slice(0, 18).padEnd(18)} ${st.padEnd(12)} ${vl.padEnd(10)} ${(up ? (isFiber(d, ifn) || ifn.startsWith('Po') ? '  full' : 'a-full') : '  auto').padStart(6)} ${(up ? (isFiber(d, ifn) ? sp : 'a-' + sp) : 'auto').padStart(6)} ${media(d, ifn, P)}`);
  }
  return o.join('\n');
}
function trunkPorts(L, d) { return ordIfs(d).filter(n => !/^(Vl|Lo)/.test(n)).filter(n => { const o = L.c.O[PK(d.name, n)]; return o && o.up && o.mode === 'trunk'; }); }
function showTrunk(S) {
  const d = R(S), L = S.L; if (d.kind !== 'sw') return INV;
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
  return [`Name: ${ifn}`, 'Switchport: Enabled', `Administrative Mode: ${adm}`, `Operational Mode: ${op}${o2 && o2.up && o2.mode === 'trunk' && ifn.startsWith('Po') ? ' (member of bundle Po' + ifn.slice(2) + ')' : ''}`, 'Administrative Trunking Encapsulation: dot1q', `Operational Trunking Encapsulation: ${op === 'trunk' ? 'dot1q' : 'native'}`, `Negotiation of Trunking: ${i.mode === 'access' || i.nonego ? 'Off' : 'On'}`, `Access Mode VLAN: ${accTxt}`, `Trunking Native Mode VLAN: ${i.native} (${vname(d, i.native) || 'Inactive'})`, 'Administrative Native VLAN tagging: enabled', `Voice VLAN: ${i.voice || 'none'}`,
    'Administrative private-vlan host-association: none ', 'Administrative private-vlan mapping: none ', 'Administrative private-vlan trunk native VLAN: none', 'Administrative private-vlan trunk Native VLAN tagging: enabled', 'Administrative private-vlan trunk encapsulation: dot1q', 'Administrative private-vlan trunk normal VLANs: none', 'Administrative private-vlan trunk associations: none', 'Administrative private-vlan trunk mappings: none', 'Operational private-vlan: none',
    `Trunking VLANs Enabled: ${i.allowed ? fmtVlans(i.allowed) : 'ALL'}`, 'Pruning VLANs Enabled: 2-1001', 'Capture Mode Disabled', 'Capture VLANs Allowed: ALL', '', 'Protected: false', 'Unknown unicast blocked: disabled', 'Unknown multicast blocked: disabled', 'Appliance trust: none'].join('\n');
}
function inStorm(L, dn, ifn) { for (const s of Object.values(L.c.storm)) if (!s.limited && s.ports.some(([x, p]) => x === dn && (p === ifn || physOf(L, x, p).includes(ifn)))) return true; return false; }
function showIfs(S, a) {
  const d = R(S), L = S.L; const w = (a[a.length - 1] || '').toLowerCase();
  if (!a.length) return physIfs(d).filter(n => (ifState(L, d.name, n)[0] === 'connected')).map(n => ifDetail(S, n)).join('\n');
  if (w && 'switchport'.startsWith(w) && a.length > 1) { if (d.kind !== 'sw') return INV; const ifn = ifArg(a.slice(0, -1)); if (!ifn || !d.ifs[ifn]) return INV; return showSwitchport(S, ifn); }
  if (w && 'trunk'.startsWith(w) && a.length > 1) { const ifn = ifArg(a.slice(0, -1)); if (!ifn || !d.ifs[ifn]) return INV; return showTrunk(S).split('\n').filter(l => !/^\S/.test(l) || l.startsWith(ifn + ' ') || /^Port/.test(l)).join('\n'); }
  if (w && 'counters'.startsWith(w)) { if (d.kind !== 'sw') return INV; return ifCounters(S); }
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
  const bw = ifn.startsWith('Vl') ? 1000000 : bwOf(L, d.name, ifn.split('.')[0]) * 1000;
  const rate = storm ? [812734000, 1587372] : up ? [18000 + h % 60000, 12 + h % 40] : [0, 0];
  const o = [`${longIf(ifn)} is ${l1}, line protocol is ${l2}${d.kind === 'sw' && !ifn.startsWith('Vl') ? ` (${why})` : ''} `, `  Hardware is ${hwTxt}, address is ${ifMac(d, ifn)} (bia ${ifMac(d, ifn)})`];
  if (i.desc) o.push('  Description: ' + i.desc);
  if (i.ip != null) o.push(`  Internet address is ${n2ip(i.ip)}/${lenOf(i.mask)}`);
  o.push(`  MTU 1500 bytes, BW ${bw} Kbit/sec, DLY 10 usec, `, `     reliability 255/255, txload ${storm ? 255 : 1}/255, rxload ${storm ? 255 : 1}/255`);
  if (i.encap) o.push(`  Encapsulation 802.1Q Virtual LAN, Vlan ID  ${i.encap.v}.`); else o.push('  Encapsulation ARPA, loopback not set');
  if (!ifn.includes('.')) { o.push('  Keepalive set (10 sec)'); if (!ifn.startsWith('Vl')) o.push(up ? `  Full-duplex, ${ifn.startsWith('Te') ? '10Gb/s' : '1000Mb/s'}, media type is ${media(d, ifn, true)}` : '  Auto-duplex, Auto-speed, media type is ' + media(d, ifn, L.c.P[PK(d.name, ifn)])); }
  if (ifn.startsWith('Po')) { const stp = L.c.po[PK(d.name, ifn)]; const mem = stp ? Object.keys(stp.mem).filter(m => stp.mem[m] === 'P') : []; o.push(`    Members in this channel: ${mem.join(' ')} `); }
  o.push('  ARP type: ARPA, ARP Timeout 04:00:00', `  Last input ${up ? '00:00:00' : 'never'}, output ${up ? '00:00:00' : 'never'}, output hang never`, '  Last clearing of "show interface" counters never', `  Input queue: ${storm ? '75/2000/1489202/0' : '0/2000/0/0'} (size/max/drops/flushes); Total output drops: ${storm ? 921455870 : 0}`, '  Queueing strategy: fifo', '  Output queue: 0/40 (size/max)',
    `  5 minute input rate ${rate[0]} bits/sec, ${rate[1]} packets/sec`, `  5 minute output rate ${storm ? rate[0] : Math.round(rate[0] * 1.7)} bits/sec, ${storm ? rate[1] : Math.round(rate[1] * 1.5)} packets/sec`,
    `     ${up ? 1847422 + h % 9e6 : 0} packets input, ${up ? 512338104 + h % 9e8 : 0} bytes, 0 no buffer`, `     Received ${storm ? 4826253010 : up ? 30212 + h % 9000 : 0} broadcasts (${storm ? 1206563 : up ? 14532 + h % 900 : 0} multicasts)`, '     0 runts, 0 giants, 0 throttles ', '     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored', `     0 watchdog, ${up ? 14532 + h % 900 : 0} multicast, 0 pause input`, '     0 input packets with dribble condition detected',
    `     ${up ? 3210983 + h % 9e6 : 0} packets output, ${up ? 1938456200 + h % 9e8 : 0} bytes, 0 underruns`, `     Output ${storm ? 4826251996 : up ? 186 + h % 400 : 0} broadcasts (0 multicasts)`, '     0 output errors, 0 collisions, 1 interface resets', '     0 unknown protocol drops', '     0 babbles, 0 late collision, 0 deferred', '     0 lost carrier, 0 no carrier, 0 pause output', '     0 output buffer failures, 0 output buffers swapped out');
  return o.join('\n');
}
function showIpBrief(S) {
  const d = R(S), L = S.L; const o = ['Interface              IP-Address      OK? Method Status                Protocol'];
  const list = d.kind === 'sw' ? [...ordIfs(d).filter(n => n.startsWith('Vl')), 'Gi0/0', ...ordIfs(d).filter(n => !/^(Vl|Lo)/.test(n) && !(n.startsWith('Po') && !L.c.po[PK(d.name, n)]))] : ordIfs(d);
  for (const ifn of list) {
    if (ifn === 'Gi0/0') { o.push('GigabitEthernet0/0     unassigned      YES unset  administratively down down    '); continue; }
    const i = d.ifs[ifn]; let l1, l2;
    if (d.kind === 'rt') { const up = rtUp(L, d.name, ifn); l1 = i.shut || d.ifs[ifn.split('.')[0]].shut ? 'administratively down' : up ? 'up' : 'down'; l2 = up ? 'up' : 'down'; }
    else { const s = ifState(L, d.name, ifn); l1 = s[1]; l2 = s[2]; }
    o.push(`${longIf(ifn).padEnd(22)} ${(i.ip != null ? n2ip(i.ip) : 'unassigned').padEnd(15)} YES ${(i.ip != null ? 'manual' : 'unset ').padEnd(6)} ${l1.padEnd(21)} ${l2.padEnd(8)}`);
  }
  return o.join('\n');
}
const ROUTE_CODES = 'Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP\n       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area \n       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2\n       E1 - OSPF external type 1, E2 - OSPF external type 2, m - OMP\n       n - NAT, Ni - NAT inside, No - NAT outside, Nd - NAT DIA\n       i - IS-IS, su - IS-IS summary, L1 - IS-IS level-1, L2 - IS-IS level-2\n       ia - IS-IS inter area, * - candidate default, U - per-user static route\n       H - NHRP, G - NHRP registered, g - NHRP registration summary\n       o - ODR, P - periodic downloaded static route, l - LISP\n       a - application route\n       + - replicated route, % - next hop override, p - overrides from PfR\n       & - replicated local route overrides by connected\n';
function showRoute(S) {
  const d = R(S), L = S.L;
  if (d.kind === 'sw' && !d.routing) return `Default gateway is ${d.dgw != null ? n2ip(d.dgw) : 'not set'}\n\nHost               Gateway           Last Use    Total Uses  Interface\nICMP redirect cache is empty`;
  const ifs = l3ifs(L, d.name); const rows = [];
  for (const x of ifs) { const net = (x.ip & x.mask) >>> 0; rows.push({ n: net, l: lenOf(x.mask), t: `C        ${n2ip(net)}/${lenOf(x.mask)} is directly connected, ${longIf(x.ifn)}` }); rows.push({ n: x.ip, l: 32, t: `L        ${n2ip(x.ip)}/32 is directly connected, ${longIf(x.ifn)}` }); }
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
const INCTXT = { ROOT: 'Root Inconsistent', LOOP: 'Loop Inconsistent', PVID: 'Port VLAN ID Mismatch', TYPE: 'Port Type Inconsistent' };
function stpLine(L, d, lp, x, w) {
  const bnd = L.c.bnd[PK(d.name, lp)];
  const type = 'P2p' + (x.edge ? ' Edge' : '') + (bnd ? ` Bound(${bnd})` : '') + (x.inc ? ` *${x.inc}_Inc` : '');
  return `${lp.padEnd(w)} ${x.role} ${x.sts}${x.inc ? '*' : ' '}${String(x.cost).padEnd(9)} ${x.pid.replace(/^0+(\d)/, '$1').replace(/\.0+(\d)/, '.$1').padEnd(8)} ${type} `;
}
function treeVlans(d, key) {
  if (key[0] === 'v') return [+key.slice(1)];
  const i = +key.slice(1); if (i) return d.stp.mst.map[i] || [];
  const used = new Set(); Object.entries(d.stp.mst.map).forEach(([k, l]) => { if (+k) l.forEach(v => used.add(v)); }); return ALLV.filter(v => !used.has(v));
}
function pvstBlock(S, key, title) {
  const d = R(S), L = S.L, t = L.c.stp[d.name][key]; if (!t) return null;
  const sys = +key.slice(1), mine = bidPrio(t.bid), isRoot = t.root === t.bid;
  const rp = t.rp;
  const o = [title, `  Spanning tree enabled protocol ${PROTO[d.stp.mode]}`, `  Root ID    Priority    ${bidPrio(t.root)}`, `             Address     ${bidMac(t.root)}`];
  if (isRoot) o.push('             This bridge is the root');
  else o.push(`             Cost        ${t.cost}`, `             Port        ${portNum(d, rp)} (${longIf(rp)})`);
  o.push('             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec', '', `  Bridge ID  Priority    ${mine}  (priority ${mine - sys} sys-id-ext ${sys})`, `             Address     ${d.mac}`, '             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec', '             Aging Time  300 sec', '');
  o.push('Interface           Role Sts Cost      Prio.Nbr Type', '------------------- ---- --- --------- -------- --------------------------------');
  for (const lp of Object.keys(t.ports).sort(ifSort)) o.push(stpLine(L, d, lp, t.ports[lp], 19));
  return o.join('\n');
}
function mstBlock(S, inst) {
  const d = R(S), L = S.L, t = L.c.stp[d.name]['m' + inst]; if (!t) return null;
  const mine = bidPrio(t.bid), isRoot = t.root === t.bid;
  const o = ['', `##### MST${inst}    vlans mapped:   ${fmtVlans(treeVlans(d, 'm' + inst))}`, `Bridge        address ${d.mac}  priority      ${mine} (${mine - inst} sysid ${inst})`];
  if (isRoot) o.push(`Root          this switch for ${inst ? 'MST' + inst : 'the CIST'}`);
  else {
    o.push(`Root          address ${bidMac(t.root)}  priority      ${bidPrio(t.root)} (${bidPrio(t.root) - inst} sysid ${inst})`);
    if (inst) o.push(`              port    ${t.rp.padEnd(16)}cost          ${String(t.cost).padEnd(10)}rem hops 19`);
    else o.push(`              port    ${t.rp.padEnd(16)}path cost     0`, `Regional Root address ${bidMac(t.root)}  priority      ${bidPrio(t.root)} (${bidPrio(t.root)} sysid 0)`, `                                      internal cost ${String(t.cost).padEnd(10)}rem hops 19`);
  }
  if (!inst) o.push('Operational   hello time 2 , forward delay 15, max age 20, txholdcount 6', 'Configured    hello time 2 , forward delay 15, max age 20, max hops    20');
  o.push('', 'Interface        Role Sts Cost      Prio.Nbr Type', '---------------- ---- --- --------- -------- --------------------------------');
  for (const lp of Object.keys(t.ports).sort(ifSort)) o.push(stpLine(L, d, lp, t.ports[lp], 16));
  return o.join('\n');
}
function showStp(S, a) {
  const d = R(S), L = S.L; if (d.kind !== 'sw') return INV;
  const trees = L.c.stp[d.name] || {}; const w = (a[0] || '').toLowerCase(); const mst = d.stp.mode === 'mst';
  const keys = Object.keys(trees).filter(k => mst ? k[0] === 'm' : k[0] === 'v').sort((x, y) => +x.slice(1) - +y.slice(1));
  const tname = k => k[0] === 'm' ? 'MST' + pad4(k.slice(1)) : 'VLAN' + pad4(k.slice(1));
  if (!w) { if (!keys.length) return 'No spanning tree instance exists.'; return keys.map(k => pvstBlock(S, k, '\n' + tname(k))).join('\n'); }
  if ('vlan'.startsWith(w)) {
    const l = parseVlans(a[1]); if (!l) return a[1] ? INV : INC;
    if (mst) { const ks = [...new Set(l.map(v => 'm' + mstInst(d, v)))].filter(k => trees[k]); return ks.length ? ks.map(k => pvstBlock(S, k, '\n' + tname(k))).join('\n') : 'No spanning tree instance exists.'; }
    const ks = l.map(v => 'v' + v).filter(k => trees[k]); return ks.length ? ks.map(k => pvstBlock(S, k, '\n' + tname(k))).join('\n') : 'No spanning tree instance exists.';
  }
  if ('mst'.startsWith(w) && w.length > 1) {
    if (!mst) return '% Switch is not in mst mode';
    if (a[1] && 'configuration'.startsWith(a[1].toLowerCase())) return mstShow(d.stp.mst, '');
    const l = a[1] ? parseVlans(a[1], 0, 4094) : keys.map(k => +k.slice(1)); if (!l) return INV;
    return l.map(i => mstBlock(S, i)).filter(Boolean).join('\n') || '% Invalid MST instance';
  }
  if ('summary'.startsWith(w)) {
    const roots = keys.filter(k => trees[k].root === trees[k].bid).map(tname);
    const o = [`Switch is in ${d.stp.mode} mode`, `Root bridge for: ${roots.length ? roots.join(', ') : 'none'}`, 'Extended system ID                      is enabled', `Portfast Default                        is ${d.stp.pfDef ? 'enabled' : 'disabled'}`, `Portfast Edge BPDU Guard Default        is ${d.stp.bgDef ? 'enabled' : 'disabled'}`, `Portfast Edge BPDU Filter Default       is ${d.stp.bfDef ? 'enabled' : 'disabled'}`, `Loopguard Default                       is ${d.stp.lgDef ? 'enabled' : 'disabled'}`, `PVST Simulation Default                 is enabled${mst ? '' : ' but inactive in ' + d.stp.mode + ' mode'}`, `Bridge Assurance                        is enabled${mst ? '' : ' but inactive in ' + d.stp.mode + ' mode'}`, 'EtherChannel misconfig guard            is enabled', `Configured Pathcost method used is ${mst ? 'long' : d.stp.pcm}`, 'UplinkFast                              is disabled', 'BackboneFast                            is disabled', '', 'Name                   Blocking Listening Learning Forwarding STP Active', '---------------------- -------- --------- -------- ---------- ----------'];
    let T = [0, 0, 0, 0, 0];
    for (const k of keys) { const ps = Object.values(trees[k].ports); const b = ps.filter(x => x.sts === 'BLK' || x.sts === 'BKN').length, li = ps.filter(x => x.sts === 'LIS').length, le = ps.filter(x => x.sts === 'LRN').length, f = ps.filter(x => x.sts === 'FWD').length; T = [T[0] + b, T[1] + li, T[2] + le, T[3] + f, T[4] + ps.length]; o.push(`${tname(k).padEnd(22)} ${String(b).padStart(8)} ${String(li).padStart(9)} ${String(le).padStart(8)} ${String(f).padStart(10)} ${String(ps.length).padStart(10)}`); }
    o.push('---------------------- -------- --------- -------- ---------- ----------', `${(keys.length + (mst ? ' msts' : ' vlans')).padEnd(22)} ${String(T[0]).padStart(8)} ${String(T[1]).padStart(9)} ${String(T[2]).padStart(8)} ${String(T[3]).padStart(10)} ${String(T[4]).padStart(10)}`);
    return o.join('\n');
  }
  if ('root'.startsWith(w)) {
    const o = ['', '                                        Root    Hello Max Fwd', `${mst ? 'MST Instance    ' : 'Vlan            '}       Root ID          Cost    Time  Age Dly  Root Port`, '---------------- -------------------- --------- ----- --- ---  ------------'];
    for (const k of keys) { const t = trees[k]; o.push(`${tname(k).padEnd(16)} ${(bidPrio(t.root) + ' ' + bidMac(t.root)).padEnd(20)} ${String(t.cost).padStart(9)} ${'2'.padStart(5)} ${'20'.padStart(3)} ${'15'.padStart(3)}  ${t.rp ? t.rp.padEnd(16) : ''}`); }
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
    const rows = keys.filter(k => trees[k].ports[lp]); if (!rows.length) return 'no spanning tree info available for ' + longIf(ifn);
    const o = [`${mst ? 'Mst Instance' : 'Vlan'}`.padEnd(19) + ' Role Sts Cost      Prio.Nbr Type', '------------------- ---- --- --------- -------- --------------------------------'];
    for (const k of rows) o.push(stpLine(L, d, lp, trees[k].ports[lp], 19).replace(/^\S+\s*/, tname(k).padEnd(20)));
    return o.join('\n');
  }
  return INV;
}
// ---------------------------------------------------------------- EtherChannel / LACP
function showEc(S) {
  const d = R(S), L = S.L; if (d.kind !== 'sw') return INV;
  const pos = Object.keys(L.c.po).filter(k => k.startsWith(d.name + '|')).map(k => k.split('|')[1]).sort(ifSort);
  const o = ['Flags:  D - down        P - bundled in port-channel', '        I - stand-alone s - suspended', '        H - Hot-standby (LACP only)', '        R - Layer3      S - Layer2', '        U - in use      f - failed to allocate aggregator', '', '        M - not in use, minimum links not met', '        u - unsuitable for bundling', '        w - waiting to be aggregated', '        d - default port', '', '        A - formed by Auto LAG', '', '', `Number of channel-groups in use: ${pos.length}`, `Number of aggregators:           ${pos.length}`, '', 'Group  Port-channel  Protocol    Ports', '------+-------------+-----------+-----------------------------------------------'];
  for (const po of pos) {
    const st = L.c.po[PK(d.name, po)], i = d.ifs[po]; const anyM = Object.keys(st.mem)[0]; const m = d.ifs[anyM].cg.mode;
    const proto = /active|passive/.test(m) ? 'LACP' : /desirable|auto/.test(m) ? 'PAgP' : '-';
    const fl = (i && !i.sw ? 'R' : 'S') + (st.up && !(i && i.shut) ? 'U' : 'D');
    const mem = Object.keys(st.mem).sort(ifSort).map(x => `${x}(${d.ifs[x].err ? 'D' : st.mem[x]})`);
    o.push(`${po.slice(2).padEnd(6)} ${(po + '(' + fl + ')').padEnd(13)}   ${proto.padEnd(11)} ${mem.map(x => x.padEnd(15)).join(' ')}`.trimEnd());
  }
  return o.join('\n');
}
const LBTXT = { 'src-mac': ['Source MAC address', 'Source MAC address', 'Source MAC address'], 'dst-mac': ['Destination MAC address', 'Destination MAC address', 'Destination MAC address'], 'src-dst-mac': ['Source XOR Destination MAC address', 'Source XOR Destination MAC address', 'Source XOR Destination MAC address'], 'src-ip': ['Source MAC address', 'Source IP address', 'Source IP address'], 'dst-ip': ['Destination MAC address', 'Destination IP address', 'Destination IP address'], 'src-dst-ip': ['Source XOR Destination MAC address', 'Source XOR Destination IP address', 'Source XOR Destination IP address'] };
function showLb(S) { const d = R(S); if (d.kind !== 'sw') return INV; const t = LBTXT[d.lb] || ['Source XOR Destination MAC address', 'Source XOR Destination IP address and TCP/UDP (layer-4) port number', 'Source XOR Destination IP address and TCP/UDP (layer-4) port number']; return `EtherChannel Load-Balancing Configuration:\n        ${d.lb}\n\nEtherChannel Load-Balancing Addresses Used Per-Protocol:\nNon-IP: ${t[0]}\n  IPv4: ${t[1]}\n  IPv6: ${t[2]}`; }
function showLacpNb(S) {
  const d = R(S), L = S.L; if (d.kind !== 'sw') return INV;
  const o = ['Flags:  S - Device is requesting Slow LACPDUs ', '        F - Device is requesting Fast LACPDUs', '        A - Device is in Active mode       P - Device is in Passive mode     '];
  const groups = {}; for (const [ifn, i] of Object.entries(d.ifs)) if (i.cg && /active|passive/.test(i.cg.mode)) (groups[i.cg.id] ||= []).push(ifn);
  for (const [g, mem] of Object.entries(groups)) {
    o.push('', `Channel group ${g} neighbors`, '', '                  LACP port                        Admin  Oper   Port    Port', 'Port      Flags   Priority  Dev ID          Age    key    Key    Number  State');
    for (const ifn of mem.sort(ifSort)) { const P = L.c.P[PK(d.name, ifn)]; if (!P || !P.up) continue; const pd = L.D[P.peer.d]; const pi = pd.ifs && pd.ifs[P.peer.p]; if (!pi || !pi.cg || !/active|passive/.test(pi.cg.mode)) continue; o.push(`${ifn.padEnd(9)} ${('S' + (pi.cg.mode === 'active' ? 'A' : 'P')).padEnd(7)} 32768     ${pd.mac}  ${String(3 + hash(ifn) % 25).padStart(3)}s    0x0    0x${pi.cg.id.toString(16)}    0x${(0x100 + portNum(pd, P.peer.p)).toString(16).toUpperCase()}   ${pi.cg.mode === 'active' ? '0x3D' : '0x3C'}  `); }
  }
  return o.join('\n');
}
// ---------------------------------------------------------------- table MAC
const CPU_MACS = ['0100.0ccc.cccc', '0100.0ccc.cccd', '0180.c200.0000', '0180.c200.0001', '0180.c200.0002', '0180.c200.0003', '0180.c200.000e', 'ffff.ffff.ffff'];
function showMac(S, a) {
  const d = R(S), L = S.L; if (d.kind !== 'sw') return INV;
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
// ---------------------------------------------------------------- sécurité de port
const VIOL = { shutdown: 'Shutdown', restrict: 'Restrict', protect: 'Protect' };
function psCount(L, d, ifn) { const i = d.ifs[ifn]; return i.ps.macs.length + ((L.c.ps[PK(d.name, ifn)] || {}).dyn || []).length; }
function showPsec(S, a) {
  const d = R(S), L = S.L; if (d.kind !== 'sw') return INV;
  const w = (a[0] || '').toLowerCase(); const foot = ['Total Addresses in System (excluding one mac per port)     : ' + Math.max(0, physIfs(d).filter(n => d.ifs[n].ps.on).reduce((s, n) => s + Math.max(0, psCount(L, d, n) - 1), 0)), 'Max Addresses limit in System (excluding one mac per port) : 4096'];
  if (w && 'interface'.startsWith(w)) {
    const ifn = ifArg(a.slice(1)); if (!ifn || !d.ifs[ifn]) return INV; const i = d.ifs[ifn];
    const P = L.c.P[PK(d.name, ifn)]; const status = !i.ps.on ? 'Secure-down' : i.err === 'psecure-violation' ? 'Secure-shutdown' : P && P.up && !i.shut ? 'Secure-up' : 'Secure-down';
    return [`Port Security              : ${i.ps.on ? 'Enabled' : 'Disabled'}`, `Port Status                : ${status}`, `Violation Mode             : ${VIOL[i.ps.viol]}`, `Aging Time                 : ${i.ps.aging} mins`, 'Aging Type                 : Absolute', 'SecureStatic Address Aging : Disabled', `Maximum MAC Addresses      : ${i.ps.max}`, `Total MAC Addresses        : ${i.ps.on ? psCount(L, d, ifn) : 0}`, `Configured MAC Addresses   : ${i.ps.macs.filter(m => !m.sticky).length}`, `Sticky MAC Addresses       : ${i.ps.macs.filter(m => m.sticky).length}`, `Last Source Address:Vlan   : ${i.last || (i.ps.macs[0] ? i.ps.macs[0].mac + ':' + i.ps.macs[0].vlan : '0000.0000.0000:0')}`, `Security Violation Count   : ${i.viol}`].join('\n');
  }
  if (w && 'address'.startsWith(w)) {
    const o = ['               Secure Mac Address Table', '-----------------------------------------------------------------------------', 'Vlan    Mac Address       Type                          Ports   Remaining Age', '                                                                   (mins)', '----    -----------       ----                          -----   -------------'];
    for (const ifn of physIfs(d)) { const i = d.ifs[ifn]; if (!i.ps.on) continue; for (const m of i.ps.macs) o.push(`${String(m.vlan).padStart(4)}    ${m.mac}    ${(m.sticky ? 'SecureSticky' : 'SecureConfigured').padEnd(29)} ${ifn.padEnd(9)}       -`); for (const m of ((L.c.ps[PK(d.name, ifn)] || {}).dyn || [])) o.push(`${String(i.acc).padStart(4)}    ${m}    ${'SecureDynamic'.padEnd(29)} ${ifn.padEnd(9)}       -`); }
    o.push('-----------------------------------------------------------------------------', ...foot); return o.join('\n');
  }
  if (w) return INV;
  const o = ['Secure Port  MaxSecureAddr  CurrentAddr  SecurityViolation  Security Action', '                (Count)       (Count)          (Count)', '---------------------------------------------------------------------------'];
  for (const ifn of physIfs(d)) { const i = d.ifs[ifn]; if (!i.ps.on) continue; o.push(`${ifn.padStart(11)}${String(i.ps.max).padStart(15)}${String(psCount(L, d, ifn)).padStart(13)}${String(i.viol).padStart(19)}${VIOL[i.ps.viol].padStart(18)}`); }
  o.push('---------------------------------------------------------------------------', ...foot); return o.join('\n');
}
// ---------------------------------------------------------------- DHCP snooping, serveur DHCP, DAI
function showSnoop(S, a) {
  const d = R(S), L = S.L; if (d.kind !== 'sw') return INV;
  if (a[0] && 'binding'.startsWith(a[0].toLowerCase())) {
    const b = L.c.bind[d.name] || []; const o = ['MacAddress          IpAddress        Lease(sec)  Type           VLAN  Interface', '------------------  ---------------  ----------  -------------  ----  --------------------'];
    for (const x of b) o.push(`${macCol(x.mac).padEnd(19)} ${n2ip(x.ip).padEnd(16)} ${String(x.lease).padEnd(11)} ${'dhcp-snooping'.padEnd(14)} ${String(x.vlan).padEnd(5)} ${longIf(x.port)}`);
    o.push(`Total number of bindings: ${b.length}`, ''); return o.join('\n');
  }
  const tr = ordIfs(d).filter(n => d.ifs[n].snTrust || d.ifs[n].snRate != null);
  const op = d.snoop.on ? d.snoop.vlans.filter(v => vlanOk(d, v)) : [];
  return [`Switch DHCP snooping is ${d.snoop.on ? 'enabled' : 'disabled'}`, 'Switch DHCP gleaning is disabled', 'DHCP snooping is configured on following VLANs:', d.snoop.vlans.length ? fmtVlans(d.snoop.vlans) : 'none', 'DHCP snooping is operational on following VLANs:', op.length ? fmtVlans(op) : 'none', 'Proxy bridge is configured on following VLANs:', 'none', 'Proxy bridge is operational on following VLANs:', 'none', 'DHCP snooping is configured on the following L3 Interfaces:', '',
    `Insertion of option 82 is ${d.snoop.opt82 ? 'enabled' : 'disabled'}`, '   circuit-id default format: vlan-mod-port', `   remote-id: ${d.mac} (MAC)`, `Option 82 on untrusted port is ${d.snoop.allowUntrusted ? 'allowed' : 'not allowed'}`, 'Verification of hwaddr field is enabled', 'Verification of giaddr field is enabled', 'DHCP snooping trust/rate is configured on the following Interfaces:', '',
    'Interface                  Trusted    Allow option    Rate limit (pps)', '-----------------------    -------    ------------    ----------------   ',
    ...tr.flatMap(n => [`${longIf(n).padEnd(26)} ${(d.ifs[n].snTrust ? 'yes' : 'no').padEnd(10)} ${(d.ifs[n].snTrust ? 'yes' : 'no').padEnd(15)} ${d.ifs[n].snRate != null ? d.ifs[n].snRate : 'unlimited'}`, '  Custom circuit-ids:'])].join('\n');
}
function showDhcpBind(S) {
  const d = R(S), L = S.L; const o = ['Bindings from all pools not associated with VRF:', 'IP address      Client-ID/              Lease expiration        Type       State      Interface', '                Hardware address/', '                User name'];
  for (const [h, l] of Object.entries(L.c.lease).sort((x, y) => x[1].ip - y[1].ip)) { if (l.srv !== d.name || !l.pool) continue; o.push(`${n2ip(l.ip).padEnd(15)} ${('01' + macHex(HOSTS[h].mac)).match(/.{1,4}/g).join('.').padEnd(23)} Dec 17 2026 09:12 AM    Automatic  Active     ${longIf(l.via)}`); }
  return o.join('\n');
}
function showDhcpPool(S) {
  const d = R(S), L = S.L; const o = [];
  for (const [n, p] of Object.entries(d.pools)) {
    if (p.net == null) { o.push('', `Pool ${n} :`, ' Utilization mark (high/low)    : 100 / 0', ' Subnet size (first/next)       : 0 / 0 ', ' Total addresses                : 0', ' Leased addresses               : 0', ' Pending event                  : none', ' 0 subnet is currently in the pool :'); continue; }
    const tot = (~p.mask >>> 0) - 1, net = p.net; const leased = (L.c.pool[d.name + '|' + n] || []).length;
    const ex = d.excl.reduce((s, [x, y]) => s + Math.max(0, Math.min(y, net + tot) - Math.max(x, net + 1) + 1), 0);
    const nx = (L.c.pool[d.name + '|' + n] || []).reduce((m, z) => Math.max(m, z.ip), net) + 1;
    o.push('', `Pool ${n} :`, ' Utilization mark (high/low)    : 100 / 0', ' Subnet size (first/next)       : 0 / 0 ', ` Total addresses                : ${tot}`, ` Leased addresses               : ${leased}`, ` Excluded addresses             : ${ex}`, ' Pending event                  : none', ' 1 subnet is currently in the pool :', ' Current index        IP address range                    Leased/Excluded/Total', ` ${n2ip(nx).padEnd(20)} ${n2ip(net + 1).padEnd(16)} - ${n2ip(net + tot).padEnd(16)} ${String(leased).padEnd(5)} / ${String(ex).padEnd(5)} / ${tot}`);
  }
  return o.join('\n');
}
function showDai(S, a) {
  const d = R(S), L = S.L; if (d.kind !== 'sw') return INV;
  const w = (a[0] || '').toLowerCase(); let vs = [...new Set([...d.dai.vlans, ...Object.keys(d.dai.filt).map(Number)])].sort((x, y) => x - y);
  if (w && 'vlan'.startsWith(w)) { const l = parseVlans(a[1]); if (!l) return a[1] ? INV : INC; vs = l; }
  else if (w && 'interfaces'.startsWith(w)) { const o = ['', ' Interface        Trust State     Rate (pps)    Burst Interval', ' ---------------  -----------     ----------    --------------']; for (const n of physIfs(d)) { const i = d.ifs[n]; o.push(` ${n.padEnd(16)} ${(i.daiTrust ? 'Trusted' : 'Untrusted').padEnd(15)} ${String(i.daiRate != null ? i.daiRate : i.daiTrust ? 'None' : 15).padStart(10)}    ${String(1).padStart(14)}`); } return o.join('\n'); }
  const deny = L.c.daiDeny.filter(x => x.S === d.name);
  const o = ['', `Source Mac Validation      : ${d.dai.validate.includes('src-mac') ? 'Enabled' : 'Disabled'}`, `Destination Mac Validation : ${d.dai.validate.includes('dst-mac') ? 'Enabled' : 'Disabled'}`, `IP Address Validation      : ${d.dai.validate.includes('ip') ? 'Enabled' : 'Disabled'}`, '', ' Vlan     Configuration    Operation   ACL Match          Static ACL', ' ----     -------------    ---------   ---------          ----------'];
  for (const v of vs) o.push(`${String(v).padStart(5)}     ${(d.dai.vlans.includes(v) ? 'Enabled' : 'Disabled').padEnd(16)} ${(d.dai.vlans.includes(v) && vlanOk(d, v) ? 'Active' : 'Inactive').padEnd(11)} ${(d.dai.filt[v] || '').padEnd(18)} No`);
  o.push('', ' Vlan     ACL Logging      DHCP Logging      Probe Logging', ' ----     -----------      ------------      -------------'); for (const v of vs) o.push(`${String(v).padStart(5)}     Deny             Deny              Off`);
  o.push('', ' Vlan      Forwarded        Dropped     DHCP Drops      ACL Drops', ' ----      ---------        -------     ----------      ---------');
  for (const v of vs) { const n = deny.filter(x => x.v === v).length; const f = d.dai.vlans.includes(v) ? 40 + (L.c.bind[d.name] || []).filter(x => x.vlan === v).length * 23 : 0; o.push(`${String(v).padStart(5)}  ${String(f).padStart(13)} ${String(n * 17).padStart(14)} ${String(n * 17).padStart(14)} ${String(0).padStart(14)}`); }
  return o.join('\n');
}
function showArp(S) {
  const d = R(S), L = S.L; if (d.kind === 'sw' && !l3ifs(L, d.name).length) return '';
  const o = ['Protocol  Address          Age (min)  Hardware Addr   Type   Interface'];
  for (const x of l3ifs(L, d.name)) {
    o.push(`Internet  ${n2ip(x.ip).padEnd(16)}        -   ${ifMac(d, x.ifn)}  ARPA   ${longIf(x.ifn)}`);
    for (const n of Object.keys(vgraph(L, x.v))) { if (!/^[HVR]:/.test(n) || n === x.node) continue; const e = epInfo(L, n); if (!e || e.ip == null || !sameNet(e.ip, x.ip, x.mask)) continue; const ok = !!l2(L, x.v, x.node, n); o.push(`Internet  ${n2ip(e.ip).padEnd(16)} ${ok ? String(1 + hash(n) % 9).padStart(8) : '       0'}   ${ok ? e.mac : 'Incomplete    '}  ARPA   ${ok ? longIf(x.ifn) : ''}`); }
  }
  return o.join('\n');
}
// ---------------------------------------------------------------- storm control, UDLD, err-disable, CDP, journaux
function showStorm(S) {
  const d = R(S), L = S.L; if (d.kind !== 'sw') return INV;
  const o = ['Key: U - Unicast, B - Broadcast, M - Multicast', 'Interface  Filter State   Upper        Lower        Current      Action    Type', '---------  -------------  -----------  -----------  ----------  ----------  ----'];
  for (const n of physIfs(d)) { const i = d.ifs[n]; for (const [k, t] of [['bc', 'B'], ['mc', 'M'], ['uc', 'U']]) { if (i.storm[k] == null) continue; const [st] = ifState(L, d.name, n); const loopy = Object.values(L.c.storm).some(s => s.ports.some(([x, p]) => x === d.name && (p === n || physOf(L, x, p).includes(n)))); const cur = st !== 'connected' ? 0 : loopy && k === 'bc' ? i.storm.bc : 0.02 + (hash(n) % 7) / 100; o.push(`${n.padEnd(10)} ${(st === 'connected' ? (loopy && k === 'bc' ? 'Blocking' : 'Forwarding') : 'Link Down').padEnd(14)} ${(i.storm[k].toFixed(2) + '%').padStart(11)}  ${(i.storm[k].toFixed(2) + '%').padStart(11)}  ${(cur.toFixed(2) + '%').padStart(10)}  ${(i.storm.action === 'shutdown' ? 'Shutdown' : i.storm.action === 'trap' ? 'Trap' : 'None').padEnd(10)}  ${t}`); } }
  return o.join('\n');
}
function showUdld(S, a) {
  const d = R(S), L = S.L; if (d.kind !== 'sw') return INV;
  const w = (a[0] || '').toLowerCase();
  if (w && 'neighbors'.startsWith(w)) {
    const o = ['Port       Device Name   Device ID     Port ID    Neighbor State', '----       -----------   ---------     -------    --------------'];
    for (const [k, u] of Object.entries(L.c.udld)) { if (!u || !k.startsWith(d.name + '|') || !u.nb) continue; const ifn = k.split('|')[1]; const P = L.c.P[k]; o.push(`${ifn.padEnd(10)} ${HW[P.peer.d].sn.padEnd(13)} 1             ${P.peer.p.padEnd(10)} ${u.st}`); }
    return o.join('\n');
  }
  const list = w ? [ifArg(a)] : physIfs(d).filter(n => udldMode(d, n)); if (w && (!list[0] || !d.ifs[list[0]])) return INV;
  return list.map(ifn => { const m = udldMode(d, ifn); const u = L.c.udld[PK(d.name, ifn)]; const i = d.ifs[ifn]; const st = i.err === 'udld' ? 'Unidirectional' : u ? u.st : 'Unknown';
    return ['', `Interface ${ifn}`, '---', `Port enable administrative configuration setting: ${m ? 'Enabled' + (m === 'aggressive' ? ' / in aggressive mode' : '') : 'Disabled'}`, `Port enable operational state: ${m ? 'Enabled' + (m === 'aggressive' ? ' / in aggressive mode' : '') : 'Disabled'}`, `Current bidirectional state: ${st}`, `Current operational state: ${i.err === 'udld' ? 'Disabled port' : u && u.nb ? 'Advertisement - Single neighbor detected' : 'Link down'}`, 'Message interval: 15000 ms', 'Time out interval: 5000 ms', ...(m === 'aggressive' ? ['', '    Port fast-hello configuration setting: Disabled', '    Port fast-hello interval: 0 ms', '    Port fast-hello operational state: Disabled'] : [])].join('\n'); }).join('\n');
}
function showErrRec(S) {
  const d = R(S), L = S.L; if (d.kind !== 'sw') return INV;
  const o = ['ErrDisable Reason            Timer Status', '-----------------            --------------'];
  for (const cz of ERRC) o.push(`${cz.padEnd(29)}${d.err.causes.includes(cz) ? 'Enabled' : 'Disabled'}`);
  o.push('', `Timer interval: ${d.err.interval} seconds`, '', 'Interfaces that will be enabled at the next timeout:', '', 'Interface       Errdisable reason       Time left(sec)', '---------       -----------------       --------------');
  for (const n of physIfs(d)) { const i = d.ifs[n]; if (i.err && d.err.causes.includes(i.err)) o.push(`${n.padEnd(16)}${i.err.padEnd(24)}${String(Math.max(0, Math.ceil(d.err.interval - (L.t - i.errAt)))).padStart(14)}`); }
  return o.join('\n');
}
function showErrDet(S) { if (!SWO(S)) return INV; return ['ErrDisable Reason            Detection    Mode', '-----------------            ---------    ----', ...ERRC.map(c => `${c.padEnd(29)}Enabled      port`)].join('\n'); }
function cdpNeighbors(L, dn) {
  const out = [];
  for (const l of L.links) for (const [me, peer] of [[l.a, l.b], [l.b, l.a]]) {
    if (me.d !== dn || !adminUp(L, me.d, me.p) || !adminUp(L, peer.d, peer.p)) continue; const pd = L.D[peer.d];
    if (pd.kind === 'sw' || pd.kind === 'rt') out.push({ local: me.p, d: peer.d, p: peer.p });
    if (pd.kind === 'dumb') for (const l2x of L.links) for (const [x, y] of [[l2x.a, l2x.b], [l2x.b, l2x.a]]) if (x.d === peer.d && (L.D[y.d].kind === 'sw' || L.D[y.d].kind === 'rt') && !(y.d === dn && y.p === me.p) && adminUp(L, y.d, y.p)) out.push({ local: me.p, d: y.d, p: y.p });
  }
  return out;
}
function showCdp(S, a) {
  const d = R(S), L = S.L; const nb = cdpNeighbors(L, d.name);
  if (a[0] && 'detail'.startsWith(a[0].toLowerCase())) return nb.map(n => { const pd = L.D[n.d]; const ip = l3ifs(L, n.d)[0]; return ['-------------------------', `Device ID: ${pd.host}`, 'Entry address(es): ', ip ? `  IP address: ${n2ip(ip.ip)}` : '', `Platform: cisco ${pd.model},  Capabilities: ${pd.kind === 'rt' ? 'Router Source-Route-Bridge Switch IGMP' : pd.l3 ? 'Router Switch IGMP' : 'Switch IGMP'} `, `Interface: ${longIf(n.local)},  Port ID (outgoing port): ${longIf(n.p)}`, `Holdtime : ${130 + hash(n.d + n.p) % 50} sec`, '', 'Version :', 'Cisco IOS Software [Dublin], Version 17.12.4, RELEASE SOFTWARE (fc3)', '', 'advertisement version: 2', ...(pd.kind === 'sw' ? [`VTP Management Domain: '${pd.vtp.domain}'`, `Native VLAN: ${cfgOf(pd, n.p).native}`] : []), 'Duplex: full', ''].filter(x => x !== '').join('\n'); }).join('\n\n') + `\n\nTotal cdp entries displayed : ${nb.length}`;
  const o = ['Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge', '                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone, ', '                  D - Remote, C - CVTA, M - Two-port Mac Relay ', '', 'Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID'];
  for (const n of nb) { const pd = L.D[n.d]; o.push(`${pd.host.padEnd(16)} ${cdpIf(n.local).padEnd(17)} ${String(130 + hash(n.d + n.p) % 50).padStart(7)}     ${(pd.kind === 'rt' ? 'R B S I' : pd.l3 ? 'R S I' : 'S I').padStart(10)}  ${pd.model.slice(0, 9).padEnd(9)} ${cdpIf(n.p)}`); }
  o.push('', `Total cdp entries displayed : ${nb.length}`); return o.join('\n');
}
function showLog(S) { const d = R(S); return ['Syslog logging: enabled (0 messages dropped, 3 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', 'No Active Message Discriminator.', '', '', 'No Inactive Message Discriminator.', '', '', '    Console logging: disabled', '    Monitor logging: level debugging, 0 messages logged, xml disabled,', '                     filtering disabled', `    Buffer logging:  level debugging, ${d.log.length + 214} messages logged, xml disabled,`, '                    filtering disabled', '    Exception Logging: size (4096 bytes)', '    Count and timestamp logging messages: disabled', '    File logging: disabled', '    Persistent logging: disabled', '', 'No active filter modules.', '', `    Trap logging: level informational, ${d.log.length + 218} message lines logged`, '        Logging Source-Interface:       VRF Name:', '', 'Log Buffer (102400 bytes):', '', ...d.log].join('\n'); }
function showCpu(S) {
  const d = R(S), L = S.L; const hot = Object.values(L.c.storm).some(s => !s.limited && s.ports.some(([x]) => x === d.name));
  const warm = Object.values(L.c.storm).some(s => s.limited && s.ports.some(([x]) => x === d.name));
  const [a5, b5, m1, m5] = hot ? [99, 87, 97, 91] : warm ? [41, 23, 38, 30] : [4, 1, 3, 3];
  return [`CPU utilization for five seconds: ${a5}%/${b5}%; one minute: ${m1}%; five minutes: ${m5}%`, ' PID Runtime(ms)     Invoked      uSecs   5Sec   1Min   5Min TTY Process ', ...(hot ? [' 113    81247562   325168943        249 61.43% 59.88% 55.02%   0 ARP Input        ', ' 267    41126006    98126555        419 19.07% 18.11% 17.36%   0 IOSXE-RP Punt Se ', ' 548     9875520    12775122        773  6.12%  5.20%  4.97%   0 SISF Main Thread '] : [' 267      711232     3801266        187  1.27%  0.98%  0.91%   0 IOSXE-RP Punt Se ', ' 113      412331     2210978        186  0.79%  0.61%  0.58%   0 ARP Input        ']), '  93      301277     1981233        152  0.31%  0.27%  0.25%   0 Spanning Tree    ', ' 401      120044      712244        168  0.15%  0.12%  0.11%   0 CDP Protocol     '].join('\n');
}
function doPing(S, a) {
  const d = R(S), L = S.L; if (!a[0]) return INC;
  const dst = ip2n(a[0]); if (dst == null) return '% Unrecognized host or address, or protocol not running.\n';
  let src = null; const k = a.findIndex(x => 'source'.startsWith(x.toLowerCase()) && x.length > 1); if (k >= 0) { src = ifArg(a.slice(k + 1)); if (!src || !d.ifs[src]) return INV; }
  const r = ping(L, d.name, dst, src); const se = src && d.ifs[src] && d.ifs[src].ip != null ? n2ip(d.ifs[src].ip) : null;
  const first = !L.st.arp.includes(d.name + '>' + dst);
  if (r.ok && first) L.st.arp.push(d.name + '>' + dst);
  ev(L, 'ping', { d: d.name, dst: n2ip(dst), ok: !!r.ok });
  const hdr = ['Type escape sequence to abort.', `Sending 5, 100-byte ICMP Echos to ${n2ip(dst)}, timeout is 2 seconds:`, ...(se ? [`Packet sent with a source address of ${se} `] : [])];
  if (r.ok) return [...hdr, r.self ? '!!!!!' : first ? '.!!!!' : '!!!!!', `Success rate is ${r.self || !first ? 100 : 80} percent (${r.self || !first ? 5 : 4}/5), round-trip min/avg/max = 1/1/${r.self ? 1 : 2} ms`].join('\n');
  return [...hdr, '.....', 'Success rate is 0 percent (0/5)'].join('\n');
}
SHOWS.push(
  C_('show running-config', (S, a) => showRun(S, a), { rest: 1, sub: [['interface', 'Show interface configuration']] }),
  C_('show version', S => showVersion(S)),
  C_('show clock', S => { const t = clk(S.L); return `*${hms(S.L)}.${String(S.L.seq * 37 % 1000).padStart(3, '0')} UTC Wed Dec 16 2026`; }),
  C_('show vlan', (S, a) => showVlan(S, a), { rest: 1, sub: [['brief', 'VTP all VLAN status in brief'], ['id', 'VTP VLAN status by VLAN id'], ['summary', 'VLAN summary information']] }),
  C_('show vtp status', S => showVtp(S)),
  C_('show interfaces status', (S, a) => showIfStatus(S, a), { rest: 1, sub: [['err-disabled', 'Show interfaces in err-disabled state']] }),
  C_('show interfaces trunk', S => showTrunk(S)),
  C_('show interfaces', (S, a) => showIfs(S, a), { rest: 1, ph: '<interface> [switchport | trunk]', sub: [['counters', 'Show interface counters']] }),
  C_('show ip interface brief', S => showIpBrief(S)),
  C_('show ip route', S => showRoute(S), { rest: 1 }),
  C_('show ip arp', S => showArp(S)),
  C_('show arp', S => showArp(S)),
  C_('show ip arp inspection', (S, a) => showDai(S, a), { rest: 1, sub: [['interfaces', 'Dynamic ARP Inspection interface information'], ['vlan', 'Dynamic ARP Inspection VLAN information']] }),
  C_('show ip dhcp snooping', (S, a) => showSnoop(S, a), { rest: 1, sub: [['binding', 'DHCP snooping binding table']] }),
  C_('show ip dhcp binding', S => showDhcpBind(S), { rest: 1 }),
  C_('show ip dhcp pool', S => showDhcpPool(S), { rest: 1 }),
  C_('show spanning-tree', (S, a) => showStp(S, a), { rest: 1, sub: [['blockedports', 'Show blocked ports'], ['inconsistentports', 'Show inconsistent ports'], ['interface', 'Spanning Tree interface status and configuration'], ['mst', 'Multiple spanning trees'], ['root', 'Status and configuration of the root bridge'], ['summary', 'Summary of port states'], ['vlan', 'VLAN Switch Spanning Trees']] }),
  C_('show etherchannel summary', S => showEc(S)),
  C_('show etherchannel load-balance', S => showLb(S)),
  C_('show lacp neighbor', S => showLacpNb(S)),
  C_('show lacp sys-id', S => SWO(S) ? `32768, ${R(S).mac}` : INV),
  C_('show mac address-table', (S, a) => showMac(S, a), { rest: 1, sub: [['address', 'address keyword'], ['count', 'Count keyword'], ['dynamic', 'dynamic entry type'], ['interface', 'interface keyword'], ['static', 'static entry type'], ['vlan', 'VLAN keyword']] }),
  C_('show port-security', (S, a) => showPsec(S, a), { rest: 1, sub: [['address', 'Show secure address'], ['interface', 'Show secure interface']] }),
  C_('show storm-control', S => showStorm(S), { rest: 1 }),
  C_('show udld', (S, a) => showUdld(S, a), { rest: 1, sub: [['neighbors', 'UDLD neighbor information']] }),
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
  lease: (L, h) => { const l = L.c.lease[h]; return l ? { ip: n2ip(l.ip), rogue: !!l.rogue, srv: l.srv } : null; },
  ping: (L, dn, ip, src) => !!ping(L, dn, ip2n(ip), src).ok,
  reach: (L, a, b) => reach(L, a, b),
  ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))),
  pinged: (L, dn, ip) => L.ev.some(e => e.k === 'ping' && e.d === dn && e.dst === ip && e.ok),
  bind: (L, dn) => (L.c.bind[dn] || []).map(b => ({ mac: b.mac, ip: n2ip(b.ip), vlan: b.vlan, port: b.port })),
  daiDeny: (L, dn) => L.c.daiDeny.filter(x => !dn || x.S === dn).map(x => ({ mac: x.mac, ip: n2ip(x.ip) })),
  snDrop: (L, dn) => L.c.snDrop.filter(x => !dn || x.S === dn),
  psec: (L, dn, ifn) => { const i = L.D[dn].ifs[ifn]; return { on: i.ps.on, max: i.ps.max, viol: i.ps.viol, sticky: i.ps.sticky, macs: i.ps.macs.map(m => m.mac), count: i.viol, blocked: ((L.c.ps[PK(dn, ifn)] || {}).blocked || []) }; },
  svi: (L, dn, v) => !!L.c.svi[PK(dn, 'Vl' + v)],
  udld: (L, dn, ifn) => udldMode(L.D[dn], ifn),
  bnd: (L, dn, ifn) => L.c.bnd[PK(dn, logical(L, dn, ifn))] || null,
  saved: (L, dn) => !!L.D[dn].saved,
  mac: (L, dn) => L.c.mac[dn] || [],
  hostVlan: (L, h) => hostVlan(L, h),
  ip2n, n2ip, macDot, parseVlans, fmtVlans,
};

// ================================================================ exports
G.L2SW = { HW, HOSTS, createLab, snapshot, restore, tick, compute, api, iosSession, iosExec, iosPrompt, iosHelp, iosComplete,
  vstate, vfwd, logical, peerLogical, ifState, longIf, normIf, ifSort, fmtVlans, parseVlans, macDot, ip2n, n2ip, bidPrio, bidMac, mstInst, PK, physOf };
})(typeof window !== 'undefined' ? window : globalThis);

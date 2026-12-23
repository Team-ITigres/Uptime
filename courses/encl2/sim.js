/* Uptime — cours ENCL2 (ENCOR 3.1) : commutation de niveau CCNP sur Catalyst 9000 (IOS XE 17.12).
   Modèle sans DOM, dérivé du moteur du cours l2 et étendu : DTP soumis au domaine VTP, négociation LACP et PAgP
   (partenaire, vitesse, hot-standby, min-links), garde EtherChannel, CIST et régions MST (coût externe et interne,
   port Master), simulation PVST aux frontières, root guard et BPDU guard, compteurs de topology change.
   L'état persistant (configurations, ports err-disabled, base VLAN) vit dans L.D ; compute(L) en dérive L.c.
   L'interpréteur IOS se trouve dans engine.js. */
(function (G) {
'use strict';

// ================================================================ utilitaires
const two = n => String(n).padStart(2, '0');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const T0 = Date.UTC(2027, 0, 12, 8, 40, 0);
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

// ================================================================ matériel d'Aurora : siège et entrepôt logistique
const range = (pre, a, b) => Array.from({ length: b - a + 1 }, (_, k) => pre + (a + k));
const C9300 = [...range('Gi1/0/', 1, 24), ...range('Te1/1/', 1, 8)];
const C9200L48 = [...range('Gi1/0/', 1, 48), ...range('Te1/1/', 1, 4)];
const C9200L24 = [...range('Gi1/0/', 1, 24), ...range('Te1/1/', 1, 4)];
const C9200CX = [...range('Gi1/0/', 1, 12), 'Gi1/1/1', 'Gi1/1/2', 'Te1/1/3', 'Te1/1/4'];
const HW = {
  'sw-coeur01': { kind: 'sw', model: 'C9300-24T', l3: true, mac: '7c21.0e4a.c100', ports: C9300, sn: 'FOC2631L0QK', lic: 'network-advantage' },
  'sw-coeur02': { kind: 'sw', model: 'C9300-24T', l3: true, mac: '7c21.0e4a.d200', ports: C9300, sn: 'FOC2631L0RA', lic: 'network-advantage' },
  'sw-acces01': { kind: 'sw', model: 'C9200L-48P-4X', mac: '70d3.79e2.1500', ports: C9200L48, sn: 'JAE25140ZK1', lic: 'network-essentials' },
  'sw-log01': { kind: 'sw', model: 'C9300-24T', l3: true, mac: '7c21.0e4c.1100', ports: C9300, sn: 'FOC2644L0LG', lic: 'network-advantage' },
  'sw-log02': { kind: 'sw', model: 'C9300-24T', l3: true, mac: '7c21.0e4c.2200', ports: C9300, sn: 'FOC2644L0LH', lic: 'network-advantage' },
  'sw-quai-a': { kind: 'sw', model: 'C9200L-24P-4X', mac: '70d3.79e4.3100', ports: C9200L24, sn: 'JAE25330QA1', lic: 'network-essentials' },
  'sw-quai-b': { kind: 'sw', model: 'C9200L-24P-4X', mac: '70d3.79e4.4200', ports: C9200L24, sn: 'JAE25330QB2', lic: 'network-essentials' },
  'sw-prepa': { kind: 'sw', model: 'C9200CX-12P-2X2G', mac: '00a3.d1f2.1800', ports: C9200CX, sn: 'FOC2549Y0PR', lic: 'network-essentials' },
  'mini-sw': { kind: 'dumb', model: 'commutateur de bureau 5 ports non administrable', ports: ['p1', 'p2', 'p3', 'p4', 'p5'] },
};
// postes, serveurs et automates (sans terminal), tous en adresse fixe
const HOSTS = {
  'srv-wms01': { mac: 'bc24.11b2.0010', ip: '10.60.60.10/24', gw: '10.60.60.1', role: 'serveur de gestion d\'entrepôt (WMS)' },
  'term-quai01': { mac: '0015.7090.0021', ip: '10.60.60.21/24', gw: '10.60.60.1', role: 'terminal de préparation, quai A' },
  'term-quai02': { mac: '0015.7090.0022', ip: '10.60.60.22/24', gw: '10.60.60.1', role: 'terminal de préparation, quai B' },
  'api-conv01': { mac: '001b.1b44.0011', ip: '10.60.65.11/24', gw: '10.60.65.1', role: 'automate du convoyeur A' },
  'api-conv02': { mac: '001b.1b44.0012', ip: '10.60.65.12/24', gw: '10.60.65.1', role: 'automate du convoyeur B' },
  'nvr01': { mac: 'a41a.3a7c.0110', ip: '10.60.70.10/24', gw: '10.60.70.1', role: 'enregistreur vidéo' },
  'cam-quai01': { mac: 'a41a.3a7c.0121', ip: '10.60.70.21/24', gw: '10.60.70.1', role: 'caméra du quai A' },
  'cam-quai02': { mac: 'a41a.3a7c.0122', ip: '10.60.70.22/24', gw: '10.60.70.1', role: 'caméra du quai B' },
  'pc-prepa01': { mac: 'bc24.1170.0c31', ip: '10.60.60.31/24', gw: '10.60.60.1', role: 'PC du bureau de préparation' },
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
const portMbps = ifn => /^Te/.test(ifn) ? 10000 : 1000;

// ================================================================ fabrication des équipements
function mkPort() {
  return { desc: '', shut: false, sw: true, mode: 'auto', nonego: false, acc: 1, native: 1, allowed: null, cg: null, proto: null, speed: null, lpp: null, rate: null, silent: true,
    maxb: null, minl: null, standalone: false,
    stp: { pf: null, bg: null, bf: null, guard: null, link: null, cost: {}, prio: {} },
    ip: null, mask: null, err: null, errAt: 0 };
}
function mkSw(name) {
  const hw = HW[name];
  const d = { kind: 'sw', name, host: 'Switch', model: hw.model, l3: !!hw.l3, mac: hw.mac, ifs: {},
    vlans: { 1: { name: 'default' }, 1002: { name: 'fddi-default', unsup: true }, 1003: { name: 'token-ring-default', unsup: true }, 1004: { name: 'fddinet-default', unsup: true }, 1005: { name: 'trnet-default', unsup: true } },
    vtp: { mode: 'server', domain: '', ver: 1, rev: 0 },
    stp: { mode: 'rapid-pvst', prio: {}, mst: { name: '', rev: 0, map: {}, prio: {} }, pcm: 'short', pfDef: false, bgDef: false, bfDef: false, lgDef: false, sim: true, hops: 20, off: [] },
    err: { causes: [], interval: 300 }, lb: 'src-dst-ip', lsp: 32768, ecg: true, tagNat: false, routing: false, routes: [], dgw: null,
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
function createLab(spec) {
  const net = spec.net || {};
  const L = { D: {}, R: {}, ev: [], t: 0, seq: 0, links: [], st: { prev: {}, since: {}, rl: {}, arp: [], tc: {} }, quiet: true, boot: true, c: null, spec: { id: spec.id } };
  for (const n of net.devs || []) {
    const hw = HW[n];
    if (hw && hw.kind === 'sw') L.D[n] = mkSw(n);
    else if (hw && hw.kind === 'dumb') L.D[n] = { kind: 'dumb', name: n, model: hw.model };
    else if (HOSTS[n]) L.D[n] = { kind: 'host', name: n };
  }
  L.links = (net.links || []).map(l => ({ a: { d: l[0], p: l[1] }, b: { d: l[2], p: l[3] } })).filter(l => L.D[l.a.d] && L.D[l.b.d]);
  for (const [n, cfg] of Object.entries(net.cfg || {})) {
    if (!L.D[n]) continue;
    const S = CLI.session(L, n); S.mode = 'conf';
    for (const line of cfg.split('\n')) { const t = line.trim(); if (t && t !== '!') CLI.exec(S, line); }
    L.D[n].saved = true;
  }
  // le journal garde la trace des défauts déjà présents, horodatés un peu plus tôt dans la matinée
  L.t = -4210; if (typeof spec.setup === 'function') spec.setup(L);
  L.boot = false; L.init = true; compute(L); L.init = false; L.t = 0; L.seq = 0;
  for (const d of Object.values(L.D)) if (d.ifs) for (const i of Object.values(d.ifs)) if (i.err) i.errAt = 0;
  for (const r of Object.values(L.R)) r.out.length = 0;
  L.quiet = false; L.ev = [];
  return L;
}
function snapshot(L) { return JSON.stringify({ v: 1, D: L.D, ev: L.ev, t: L.t, seq: L.seq, st: L.st }); }
function restore(spec, snap) {
  const L = createLab(spec);
  let s = snap; if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } }
  if (!s || s.v !== 1 || !s.D) return L;
  L.D = s.D; L.ev = s.ev || []; L.t = s.t || 0; L.seq = s.seq || 0; L.st = Object.assign({ prev: {}, since: {}, rl: {}, arp: [], tc: {} }, s.st || {});
  L.quiet = true; compute(L); L.quiet = false;
  for (const r of Object.values(L.R)) r.out.length = 0;
  return L;
}

// ================================================================ état dérivé : couche physique
const devs = (L, k) => Object.values(L.D).filter(d => !k || d.kind === k);
const PK = (d, p) => d + '|' + p;
function linkOf(L, d, p) { for (const l of L.links) { if (l.a.d === d && l.a.p === p) return { me: l.a, peer: l.b, l }; if (l.b.d === d && l.b.p === p) return { me: l.b, peer: l.a, l }; } return null; }
function adminUp(L, d, p) {
  const D = L.D[d]; if (!D) return false;
  if (D.kind === 'host' || D.kind === 'dumb') return true;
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
        else if (protoOf(my) === 'LACP') M[k] = my === 'active' || his === 'active' ? 'P' : 'x';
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
function sameL2(a, b) { return a.mode === b.mode && a.acc === b.acc && a.native === b.native && JSON.stringify(a.allowed) === JSON.stringify(b.allowed) && a.sw === b.sw; }
function diffReason(a, b) {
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
    if (o.up && o.mode === 'access') { if (vlanOk(d, i.acc)) { x.vl = [i.acc]; x.untag = i.acc; } }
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
  if (pd.kind === 'sw') { const y = c.V[PK(pr.d, pr.p)], po = c.O[PK(pr.d, pr.p)]; if (!y || !po || !po.up || y.inc[v]) return false; if (o.mode !== po.mode) return false; if (o.mode === 'trunk' && v === x.native && L.D[dn].tagNat !== pd.tagNat) return false; return y.vl.includes(v); }
  return x.untag === v; // poste, objet, commutateur non administrable : trames sans étiquette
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
  return !!d.stp.pfDef && mode === 'access';
}
function bgOper(d, lp, mode) { const i = cfgOf(d, lp); if (i.stp.bg === 'enable') return true; if (i.stp.bg === 'disable') return false; return !!d.stp.bgDef && pfOper(d, lp, mode); }

// ================================================================ spanning tree : calcul d'un arbre
// Vecteur de priorité : [racine, coût externe, racine régionale, coût interne, pont émetteur, port émetteur, port local].
// Pour un arbre ordinaire (PVST+, instance MST), seule la racine et un coût servent ; pour le CIST, le coût externe
// n'augmente qu'en franchissant une frontière de région, le coût interne qu'à l'intérieur.
const cmpV = (a, b) => { for (let k = 0; k < a.length; k++) { if (a[k] < b[k]) return -1; if (a[k] > b[k]) return 1; } return 0; };
function runSTP(T) {
  const { br, P, segs, cist } = T;
  const heard = P.map((p, pi) => { if (p.filt || p.deaf || p.inc) return []; return segs[p.seg].ports.filter(qi => qi !== pi && !P[qi].filt && !P[qi].inc); });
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
      P.push({ id: PK(dn, lp), dev: dn, lp, cost: portCost(L, d, lp, key), pid: pidKey(portPrio(d, lp, key), portNum(d, lp)), seg: seg(sk), filt: i.stp.bf === 'enable', rg: i.stp.guard === 'root', pf, bg: bgOper(d, lp, o.mode), inc: inc || null, deaf: false });
    }
  }
  P.forEach((p, k) => { segs[p.seg].ports.push(k); });
  const T = { br, P, segs, cist: !!cist }; let R;
  for (let it = 0; it < 6; it++) {
    R = runSTP(T); let more = false;
    P.forEach((p, pi) => { if (p.rg && !p.deaf && R.sup[pi]) { p.deaf = true; p.rgInc = true; more = true; } });
    if (!more) break;
  }
  const out = {};
  for (const dn of members) { const v = R.V[dn]; out[dn] = { key, bid: br[dn].bid, root: v.root, cost: cist ? v.ext : v.int, int: v.int, rr: v.rr, rp: v.rp >= 0 ? P[v.rp].lp : null, ports: {} }; }
  P.forEach((p, pi) => {
    const inc = p.rgInc ? 'ROOT' : p.inc, heard = R.heard[pi].length || (p.rgInc ? 1 : 0);
    const wire = segs[p.seg].ports.filter(qi => qi !== pi && !P[qi].filt).length;
    const by = R.heard[pi].map(qi => P[qi]).filter(q => q.dev !== p.dev)[0];
    out[p.dev].ports[p.lp] = { role: inc ? 'Desg' : R.roles[pi], inc, cost: p.cost, pid: p.pid, edge: p.pf && !wire, heard: p.filt ? 0 : Math.max(heard, wire), bg: p.bg, filt: p.filt, from: by ? { bid: br[by.dev].bid, pid: by.pid, cost: cist ? R.V[by.dev].ext : R.V[by.dev].int } : null };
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
  c.stp = {}; c.bnd = {}; c.sim = {};
  const sws = devs(L, 'sw'); sws.forEach(d => { c.stp[d.name] = {}; });
  const isM = d => d.stp.mode === 'mst';
  const lpsOf = d => Object.keys(c.O).filter(k => k.startsWith(d.name + '|') && c.O[k].up && ['access', 'trunk'].includes(c.O[k].mode)).map(k => k.split('|')[1]);
  const allV = new Set(); sws.forEach(d => Object.keys(d.vlans).forEach(v => { if (vlanOk(d, +v)) allV.add(+v); }));
  const store = (res, key, keep) => { for (const [dn, t] of Object.entries(res)) { if (!keep(L.D[dn]) || (key[0] === 'v' && !Object.keys(t.ports).length)) continue; for (const [lp, x] of Object.entries(t.ports)) { track(L, dn, key, lp, x); x.sts = stateOf(L, dn, key, lp, x); } c.stp[dn][key] = t; } };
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
  return hit;
}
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

// ================================================================ couche 3 : SVI, graphes par VLAN, joignabilité
function computeSvi(L, c) {
  for (const d of devs(L, 'sw')) for (const [ifn, i] of Object.entries(d.ifs)) {
    if (!ifn.startsWith('Vl')) continue; const v = +ifn.slice(2);
    const any = !i.shut && vlanOk(d, v) && Object.keys(c.O).some(k => k.startsWith(d.name + '|') && vfwd(L, d.name, k.split('|')[1], v));
    c.svi[PK(d.name, ifn)] = any;
  }
}
const pad4 = v => String(v).padStart(4, '0');
function vgraph(L, v) {
  const c = L.c; if (c.G[v]) return c.G[v];
  const adj = {}; const add = (a, b, pa, pb) => { (adj[a] ||= []).push({ to: b, out: pa, in: pb }); (adj[b] ||= []).push({ to: a, out: pb, in: pa }); };
  for (const d of devs(L, 'sw')) {
    if (!vlanOk(d, v)) continue;
    for (const [k, o] of Object.entries(c.O)) {
      if (!k.startsWith(d.name + '|') || !o.up || !o.peer) continue; const lp = k.split('|')[1];
      if (!vfwd(L, d.name, lp, v)) continue; const pd = L.D[o.peer.d];
      if (pd.kind === 'sw') { if ((d.name < o.peer.d || (d.name === o.peer.d && lp < o.peer.p)) && vfwd(L, o.peer.d, o.peer.p, v) && carries(L, d.name, lp, v)) add('S:' + d.name, 'S:' + o.peer.d, lp, o.peer.p); }
      else if (pd.kind === 'dumb') add('S:' + d.name, 'D:' + o.peer.d, lp, null);
      else if (pd.kind === 'host') { if (carries(L, d.name, lp, v)) add('S:' + d.name, 'H:' + o.peer.d, lp, null); }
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
// informations d'adressage d'un nœud (poste ou SVI)
function epInfo(L, node) {
  const [k, a, b] = node.split(':');
  if (k === 'H') { const H = HOSTS[a]; const [ip, len] = H.ip.split('/'); return { kind: 'H', dev: a, v: hostVlan(L, a), ip: ip2n(ip), mask: maskOf(+len), gw: H.gw ? ip2n(H.gw) : null, mac: H.mac }; }
  if (k === 'V') { const d = L.D[a], i = d.ifs[b]; return { kind: 'V', dev: a, ifn: b, v: +b.slice(2), ip: i.ip, mask: i.mask, mac: ifMac(d, b) }; }
  return null;
}
function hostVlan(L, h) {
  const lk = linkOf(L, h, 'eth0') || L.links.map(l => l.a.d === h ? { me: l.a, peer: l.b } : l.b.d === h ? { me: l.b, peer: l.a } : null).find(Boolean); if (!lk) return null;
  const pd = L.D[lk.peer.d];
  if (pd.kind === 'sw') { const lp = logical(L, lk.peer.d, lk.peer.p); const x = L.c.V[PK(lk.peer.d, lp)]; return x && x.up ? x.untag : null; }
  if (pd.kind === 'dumb') { for (const l of L.links) for (const [m, y] of [[l.a, l.b], [l.b, l.a]]) if (m.d === lk.peer.d && L.D[y.d].kind === 'sw') { const lp = logical(L, y.d, y.p); const x = L.c.V[PK(y.d, lp)]; if (x && x.up && x.untag != null) return x.untag; } }
  return null;
}
const l2 = (L, v, A, B) => L.c.storm[v] ? null : path(L, v, A, B);
function deliver(L, v, from, ip) {
  if (v == null) return null; const adj = vgraph(L, v);
  for (const n of Object.keys(adj)) {
    if (!/^[HV]:/.test(n)) continue; const e = epInfo(L, n);
    if (e && e.ip === ip && e.v === v) { if (n === from || l2(L, v, from, n)) return n; }
  }
  return null;
}
function l3ifs(L, dn) {
  const d = L.D[dn], out = []; if (!d) return out;
  if (d.kind === 'sw') for (const [ifn, i] of Object.entries(d.ifs)) if (ifn.startsWith('Vl') && i.ip != null && L.c.svi[PK(dn, ifn)]) out.push({ ifn, ip: i.ip, mask: i.mask, v: +ifn.slice(2), node: 'V:' + dn + ':' + ifn });
  return out;
}
const routing = d => !!d.routing;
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

// ================================================================ table MAC
function computeMac(L, c) {
  c.mac = {}; devs(L, 'sw').forEach(d => { c.mac[d.name] = []; });
  const allV = new Set(); devs(L, 'sw').forEach(d => Object.keys(d.vlans).forEach(v => { if (vlanOk(d, +v)) allV.add(+v); }));
  for (const v of allV) {
    const adj = vgraph(L, v), st = c.storm[v];
    for (const ep of Object.keys(adj).filter(n => /^[HV]:/.test(n))) {
      const e = epInfo(L, ep); const macs = [e.mac];
      const seen = { [ep]: 1 }, q = [ep];
      while (q.length) {
        const x = q.shift();
        for (const ed of adj[x]) {
          if (seen[ed.to]) continue; seen[ed.to] = 1; q.push(ed.to);
          if (!ed.to.startsWith('S:') || !ed.in) continue; const S = ed.to.slice(2);
          let port = ed.in;
          if (st) { const cand = st.ports.filter(([dn]) => dn === S).map(z => z[1]); if (cand.length > 1) port = cand[(L.seq + hash(e.mac)) % cand.length]; }
          for (const m of macs) {
            c.mac[S].push({ v, mac: m, type: 'DYNAMIC', port });
          }
        }
      }
    }
  }
  for (const S of Object.keys(c.mac)) c.mac[S].sort((a, b) => a.v - b.v || (a.mac < b.mac ? -1 : 1));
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
  for (const [dn, trees] of Object.entries(c.stp)) for (const [key, t] of Object.entries(trees)) for (const [lp, x] of Object.entries(t.ports)) if (x.inc === 'ROOT') cur['RG|' + dn + '|' + lp + '|' + key] = 1;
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
      const a = prev[k], b = cur[k]; if (a === b) continue; const f = k.split('|'); if (L.init && !['B', 'PV', 'TY', 'RG', 'DM', 'PS', 'ST'].includes(f[0])) continue;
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
            emit(L, x.d, `%CDP-4-NATIVE_VLAN_MISMATCH: Native VLAN mismatch discovered on ${longIf(x.p)} (${nx}), with ${L.D[y.d].host} ${longIf(y.p)} (${ny}).`); if (m) continue;
            emit(L, x.d, `%SPANTREE-2-RECV_PVID_ERR: Received BPDU with inconsistent peer vlan id ${ny} on ${longIf(x.p)} VLAN${nx}.`);
            emit(L, x.d, `%SPANTREE-2-BLOCK_PVID_PEER: Blocking ${longIf(x.p)} on VLAN${pad4(ny)}. Inconsistent peer vlan.`);
            emit(L, x.d, `%SPANTREE-2-BLOCK_PVID_LOCAL: Blocking ${longIf(x.p)} on VLAN${pad4(nx)}. Inconsistent local vlan.`);
          } }
        else if (a) { const [na, nb, m] = a.split('|'); if (!m) for (const [x, n1, n2] of [[A, na, nb], [B, nb, na]]) for (const n of [n1, n2]) emit(L, x.d, `%SPANTREE-2-UNBLOCK_CONSIST_PORT: Unblocking ${longIf(x.p)} on VLAN${pad4(n)}. Port consistency restored.`); }
      }
      else if (f[0] === 'TY') { if (b) { emit(L, f[1], `%SPANTREE-7-RECV_1Q_NON_TRUNK: Received 802.1Q BPDU on non 802.1Q trunk ${longIf(f[2])} VLAN${f[3]}.`); emit(L, f[1], `%SPANTREE-7-BLOCK_PORT_TYPE: Blocking ${longIf(f[2])} on VLAN${pad4(f[3])}. Inconsistent port type.`); } else emit(L, f[1], `%SPANTREE-2-UNBLOCK_CONSIST_PORT: Unblocking ${longIf(f[2])} on VLAN${pad4(f[3])}. Port consistency restored.`); }
      else if (f[0] === 'RG') emit(L, f[1], `%SPANTREE-2-ROOTGUARD_${b ? 'BLOCK' : 'UNBLOCK'}: Root guard ${b ? 'blocking' : 'unblocking'} port ${longIf(f[2])} on ${treeName(f[3])}.`);
      else if (f[0] === 'DM') { if (b) emit(L, f[1], `%DTP-5-DOMAINMISMATCH: Unable to perform trunk negotiation on port ${f[2]} because of VTP domain mismatch.`); }
      else if (f[0] === 'PS') {
        if (b) { const [role, why, v, root] = b.split('~'); emit(L, f[1], `%SPANTREE-2-PVSTSIM_FAIL: Blocking ${role} port ${f[2]}: Inconsitent ${why} PVST BPDU received on VLAN ${v}, claiming root ${root}`); }
        else emit(L, f[1], `%SPANTREE-2-PVSTSIM_OK: PVST Simulation inconsistency cleared on port ${longIf(f[2])}.`);
      }
      else if (f[0] === 'R') roleEvent(L, f[1], f[2], f[3], a, b);
      else if (f[0] === 'ST' && b) {
        const v = +f[1], s = c.storm[v], g = Object.keys(vgraph(L, v)), node = g.find(n => n.startsWith('H:')) || g.find(n => n.startsWith('V:'));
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
    c = L.c = { G: {}, svi: {}, native: [], storm: {}, stp: {}, bnd: {}, sim: {}, dom: [] };
    computePhys(L, c);
    if (errPassPhys(L, c)) continue;
    computeOper(L, c); computeVtp(L, c); computeCarry(L, c); computeStp(L, c);
    if (bpduGuardPass(L, c)) continue;
    break;
  }
  computeLoops(L, c); computeSvi(L, c); c.G = {}; computeMac(L, c); diffLogs(L, c);
}
function tick(L, ms) {
  const t0 = L.t; L.t += ms / 1000; let ch = false;
  for (const d of devs(L, 'sw')) for (const [ifn, i] of Object.entries(d.ifs)) {
    if (i.err && d.err.causes.includes(i.err) && L.t - i.errAt >= d.err.interval) { emit(L, d.name, `%PM-4-ERR_RECOVER: Attempting to recover from ${i.err} err-disable state on ${ifn}`); i.err = null; ch = true; }
  }
  const pend = Object.values(L.st.since).some(s => s > -1e5 && L.t - s < 32 && Math.floor((L.t - s) / 15) !== Math.floor((t0 - s) / 15));
  if (ch || pend) { compute(L); return true; }
  return false;
}

// voisins CDP (un commutateur non administrable laisse passer CDP)
function cdpNeighbors(L, dn) {
  const out = [];
  for (const l of L.links) for (const [me, peer] of [[l.a, l.b], [l.b, l.a]]) {
    if (me.d !== dn || !adminUp(L, me.d, me.p) || !adminUp(L, peer.d, peer.p)) continue; const pd = L.D[peer.d];
    if (pd.kind === 'sw') out.push({ local: me.p, d: peer.d, p: peer.p });
    if (pd.kind === 'dumb') for (const l2x of L.links) for (const [x, y] of [[l2x.a, l2x.b], [l2x.b, l2x.a]]) if (x.d === peer.d && L.D[y.d].kind === 'sw' && !(y.d === dn && y.p === me.p) && adminUp(L, y.d, y.p)) out.push({ local: me.p, d: y.d, p: y.p });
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
  return ['Cisco IOS XE Software, Version 17.12.04', `Cisco IOS Software [Dublin], Catalyst L3 Switch Software (${img}), Version 17.12.4, RELEASE SOFTWARE (fc3)`, 'Technical Support: http://www.cisco.com/techsupport', 'Copyright (c) 1986-2024 by Cisco Systems, Inc.', 'Compiled Tue 03-Sep-24 19:31 by mcpre', '', '', 'ROM: IOS-XE ROMMON', 'BOOTLDR: System Bootstrap, Version 17.12.1r, RELEASE SOFTWARE (P)', '',
    `${d.host} uptime is 41 weeks, 2 days, 7 hours, 12 minutes`, 'Uptime for this control processor is 41 weeks, 2 days, 7 hours, 14 minutes', 'System returned to ROM by Reload Command', 'System image file is "flash:packages.conf"', 'Last reload reason: Reload Command', '', '',
    'Technology Package License Information: ', '', '------------------------------------------------------------------------------', 'Technology-package                                     Technology-package', 'Current                        Type                       Next reboot  ', '------------------------------------------------------------------------------', `${hw.lic.padEnd(22)}Smart License                  ${hw.lic}`, `${(hw.lic.replace('network', 'dna')).padEnd(22)}Subscription Smart License     ${hw.lic.replace('network', 'dna')}`, '', '',
    `cisco ${d.model} (${lite ? 'ARM64' : 'X86'}) processor with ${lite ? '1048576K/6147K' : '1333273K/6147K'} bytes of memory.`, `Processor board ID ${hw.sn}`, `${nGi} Gigabit Ethernet interfaces`, ...(nTe ? [`${nTe} Ten Gigabit Ethernet interfaces`] : []), '2048K bytes of non-volatile configuration memory.', '', `Base Ethernet MAC Address          : ${macHex(d.mac).match(/../g).join(':')}`, `Model Number                       : ${d.model}`, `System Serial Number               : ${hw.sn}`, '',
    'Switch Ports Model              SW Version        SW Image              Mode   ', '------ ----- -----              ----------        ----------            ----   ', `*    1 ${String(hw.ports.length + 1).padEnd(5)} ${d.model.padEnd(18)} 17.12.04          ${img.padEnd(21)} INSTALL`, '', 'Configuration register is 0x102'].join('\n');
}
function runPort(d, ifn) {
  const i = d.ifs[ifn], o = [`interface ${longIf(ifn)}`];
  if (i.desc) o.push(' description ' + i.desc);
  if (ifn.startsWith('Vl') || !i.sw) {
    if (!i.sw && !ifn.startsWith('Vl')) o.push(' no switchport');
    o.push(i.ip != null ? ` ip address ${n2ip(i.ip)} ${n2ip(i.mask)}` : ' no ip address');
    if (i.shut) o.push(' shutdown'); return o;
  }
  if (i.acc !== 1) o.push(' switchport access vlan ' + i.acc);
  if (i.native !== 1) o.push(' switchport trunk native vlan ' + i.native);
  if (i.allowed) o.push(' switchport trunk allowed vlan ' + fmtVlans(i.allowed));
  if (i.mode === 'access') o.push(' switchport mode access'); else if (i.mode === 'trunk') o.push(' switchport mode trunk'); else if (i.mode === 'desirable') o.push(' switchport mode dynamic desirable');
  if (i.nonego) o.push(' switchport nonegotiate');
  if (i.speed) o.push(' speed ' + i.speed);
  if (ifn.startsWith('Po')) { if (i.minl) o.push(' port-channel min-links ' + i.minl); if (i.maxb) o.push(' lacp max-bundle ' + i.maxb); if (i.standalone) o.push(' no port-channel standalone-disable'); }
  if (i.shut) o.push(' shutdown');
  if (i.lpp != null) o.push(' lacp port-priority ' + i.lpp);
  if (i.rate) o.push(' lacp rate ' + i.rate);
  if (i.proto) o.push(' channel-protocol ' + i.proto);
  if (i.cg) o.push(` channel-group ${i.cg.id} mode ${i.cg.mode}${i.silent ? '' : ' non-silent'}`);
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
  const o = ['!', `! Last configuration change at ${hms(L)} UTC ${dayOf(L)} by quentin`, '!', 'version 17.12', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', 'service password-encryption', 'service call-home', 'platform punt-keepalive disable-kernel-core', '!', 'hostname ' + d.host, '!', 'boot-start-marker', 'boot-end-marker', '!'];
  o.push('vrf definition Mgmt-vrf', ' !', ' address-family ipv4', ' exit-address-family', ' !', ' address-family ipv6', ' exit-address-family', '!');
  o.push('logging buffered 102400', 'enable secret 9 $9$wVnOq8yJ0kEYp.$Zx1cQe3eRrVb4Jp0jH9yD2xg1q5w8mT6aS7uN3vK0lI', '!', 'aaa new-model', '!', 'aaa authentication login default local', 'aaa authorization exec default local', '!', 'aaa session-id common', 'clock timezone UTC 0 0', '!');
  o.push(`switch 1 provision ${d.model.toLowerCase()}`, '!');
  if (d.routing) o.push('ip routing', '!');
  o.push('!', 'login on-success log', '!');
  if (d.vtp.mode === 'transparent' || d.vtp.mode === 'off') { if (d.vtp.domain) o.push('vtp domain ' + d.vtp.domain); o.push('vtp mode ' + d.vtp.mode); if (d.vtp.ver !== 1) o.push('vtp version ' + d.vtp.ver); }
  o.push('!', 'license boot level ' + HW[d.name].lic + ' addon ' + HW[d.name].lic.replace('network', 'dna'), '!', 'diagnostic bootup level minimal', '!');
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
  if (!d.ecg) o.push('no spanning-tree etherchannel guard misconfig');
  if (!d.stp.sim) o.push('no spanning-tree mst simulate pvst global');
  if (d.stp.hops !== 20) o.push('spanning-tree mst max-hops ' + d.stp.hops);
  if (d.lsp !== 32768) o.push('lacp system-priority ' + d.lsp);
  if (d.tagNat) o.push('vlan dot1q tag native');
  if (d.lb !== 'src-dst-ip') o.push('port-channel load-balance ' + d.lb);
  o.push('memory free low-watermark processor 10000', '!', 'redundancy', ' mode sso', '!', 'transceiver type all', ' monitoring', '!');
  if (d.vtp.mode === 'transparent' || d.vtp.mode === 'off') for (const v of Object.keys(d.vlans).map(Number).sort((x, y) => x - y)) { if (v === 1 || (v >= 1002 && v <= 1005)) continue; o.push('vlan ' + v); if (d.vlans[v].name !== 'VLAN' + pad4(v)) o.push(' name ' + d.vlans[v].name); if (d.vlans[v].suspended) o.push(' state suspend'); o.push('!'); }
  o.push('class-map match-any system-cpp-police-ios-routing', '  description L2 control, Topology control, Routing control, Low Latency', '!');
  for (const ifn of ordIfs(d).filter(n => n.startsWith('Po'))) o.push(...runPort(d, ifn), '!');
  o.push('interface GigabitEthernet0/0', ' vrf forwarding Mgmt-vrf', ' no ip address', ' shutdown', ' negotiation auto', '!');
  for (const ifn of ordIfs(d).filter(n => !n.startsWith('Po'))) o.push(...runPort(d, ifn), '!');
  if (d.dgw != null) o.push('ip default-gateway ' + n2ip(d.dgw));
  o.push('ip forward-protocol nd', 'ip http server', 'ip http authentication local', 'ip http secure-server', '!');
  for (const r of d.routes) o.push(`ip route ${n2ip(r.net)} ${n2ip(r.mask)} ${n2ip(r.nh)}`);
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
    if (i.acc === v) out.push(ifn);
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
  return [`Name: ${ifn}`, 'Switchport: Enabled', `Administrative Mode: ${adm}`, `Operational Mode: ${op}${o2 && o2.up && !ifn.startsWith('Po') && logical(L, d.name, ifn) !== ifn ? ` (member of bundle ${logical(L, d.name, ifn)})` : ''}`, 'Administrative Trunking Encapsulation: dot1q', `Operational Trunking Encapsulation: ${op === 'trunk' ? 'dot1q' : 'native'}`, `Negotiation of Trunking: ${i.mode === 'access' || i.nonego ? 'Off' : 'On'}`, `Access Mode VLAN: ${accTxt}`, `Trunking Native Mode VLAN: ${i.native} (${vname(d, i.native) || 'Inactive'})`, 'Administrative Native VLAN tagging: enabled', 'Voice VLAN: none',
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
  if (w && 'counters'.startsWith(w)) { return ifCounters(S); }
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
  const rate = storm ? [812734000, 1587372] : up ? [18000 + h % 60000, 12 + h % 40] : [0, 0];
  const o = [`${longIf(ifn)} is ${l1}, line protocol is ${l2}${!ifn.startsWith('Vl') ? ` (${why})` : ''} `, `  Hardware is ${hwTxt}, address is ${ifMac(d, ifn)} (bia ${ifMac(d, ifn)})`];
  if (i.desc) o.push('  Description: ' + i.desc);
  if (i.ip != null) o.push(`  Internet address is ${n2ip(i.ip)}/${lenOf(i.mask)}`);
  o.push(`  MTU 1500 bytes, BW ${bw} Kbit/sec, DLY 10 usec, `, `     reliability 255/255, txload ${storm ? 255 : 1}/255, rxload ${storm ? 255 : 1}/255`);
  o.push('  Encapsulation ARPA, loopback not set');
  { o.push('  Keepalive set (10 sec)'); if (!ifn.startsWith('Vl')) o.push(up ? `  Full-duplex, ${ifn.startsWith('Te') ? '10Gb/s' : speedOf(L, d.name, ifn) + 'Mb/s'}, media type is ${media(d, ifn, true)}` : '  Auto-duplex, Auto-speed, media type is ' + media(d, ifn, L.c.P[PK(d.name, ifn)])); }
  if (ifn.startsWith('Po')) { const stp = L.c.po[PK(d.name, ifn)]; const mem = stp ? Object.keys(stp.mem).filter(m => stp.mem[m] === 'P') : []; o.push(`    Members in this channel: ${mem.join(' ')} `); }
  o.push('  ARP type: ARPA, ARP Timeout 04:00:00', `  Last input ${up ? '00:00:00' : 'never'}, output ${up ? '00:00:00' : 'never'}, output hang never`, '  Last clearing of "show interface" counters never', `  Input queue: ${storm ? '75/2000/1489202/0' : '0/2000/0/0'} (size/max/drops/flushes); Total output drops: ${storm ? 921455870 : 0}`, '  Queueing strategy: fifo', '  Output queue: 0/40 (size/max)',
    `  5 minute input rate ${rate[0]} bits/sec, ${rate[1]} packets/sec`, `  5 minute output rate ${storm ? rate[0] : Math.round(rate[0] * 1.7)} bits/sec, ${storm ? rate[1] : Math.round(rate[1] * 1.5)} packets/sec`,
    `     ${up ? 1847422 + h % 9e6 : 0} packets input, ${up ? 512338104 + h % 9e8 : 0} bytes, 0 no buffer`, `     Received ${storm ? 4826253010 : up ? 30212 + h % 9000 : 0} broadcasts (${storm ? 1206563 : up ? 14532 + h % 900 : 0} multicasts)`, '     0 runts, 0 giants, 0 throttles ', '     0 input errors, 0 CRC, 0 frame, 0 overrun, 0 ignored', `     0 watchdog, ${up ? 14532 + h % 900 : 0} multicast, 0 pause input`, '     0 input packets with dribble condition detected',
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
function showRoute(S) {
  const d = R(S), L = S.L;
  if (!d.routing) return `Default gateway is ${d.dgw != null ? n2ip(d.dgw) : 'not set'}\n\nHost               Gateway           Last Use    Total Uses  Interface\nICMP redirect cache is empty`;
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
const INCTXT = { ROOT: 'Root Inconsistent', PVID: 'Port VLAN ID Mismatch', TYPE: 'Port Type Inconsistent', PVST: 'PVST Sim. Inconsistent' };
const linkType = (d, lp) => { const t = cfgOf(d, lp).stp.link; return t === 'shared' ? 'Shr' : 'P2p'; };
// un pont Rapid PVST+ ou MST signale un voisin resté en 802.1D par Peer(STP) ou Bound(PVST)
function stpType(L, d, lp, x) {
  const o = L.c.O[PK(d.name, lp)], pd = o && o.peer && L.D[o.peer.d], bnd = L.c.bnd[PK(d.name, lp)];
  const old = !bnd && d.stp.mode === 'rapid-pvst' && pd && pd.kind === 'sw' && pd.stp.mode === 'pvst';
  return linkType(d, lp) + (x.edge ? ' Edge' : '') + (old ? ' Peer(STP)' : '') + (bnd ? ` Bound(${bnd})` : '') + (x.inc ? ` *${x.inc}_Inc` : '');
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
  o.push('             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec', '', `  Bridge ID  Priority    ${mine}  (priority ${mine - mine % 4096} sys-id-ext ${mine % 4096})`, `             Address     ${d.mac}`, '             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec', '             Aging Time  300 sec', '');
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
  if (x.bg) o.push(`   Bpdu guard is enabled${i.stp.bg === 'enable' ? '' : ' by default'}`); if (x.filt) o.push('   Bpdu filter is enabled internally'); if (i.stp.guard === 'root') o.push('   Root guard is enabled on the port');
  o.push(`   BPDU: sent ${x.filt ? 0 : x.role === 'Desg' ? 18000 + h % 9000 : 2 + h % 20}, received ${!x.heard ? 0 : x.role === 'Desg' && !x.inc ? 1 + h % 9 : 17000 + h % 9000}`); return o.join('\n');
}
const stpName = k => (k[0] === 'm' ? 'MST' : 'VLAN') + pad4(k.slice(1));
function stpDetail(S, key) {
  const d = R(S), L = S.L, t = L.c.stp[d.name][key], p = bidPrio(t.bid), tc = L.st.tc[d.name + '|' + key], isRoot = t.root === t.bid;
  const o = ['', ` ${stpName(key)} is executing the ${{ 'rapid-pvst': 'rstp', pvst: 'ieee', mst: 'mstp' }[d.stp.mode]} compatible Spanning Tree protocol`, `  Bridge Identifier has priority ${p - p % 4096}, sysid ${p % 4096}, address ${d.mac}`, '  Configured hello time 2, max age 20, forward delay 15, transmit hold-count 6'];
  if (isRoot) o.push('  We are the root of the spanning tree'); else o.push(`  Current root has priority ${bidPrio(t.root)}, address ${bidMac(t.root)}`, `  Root port is ${portNum(d, t.rp)} (${longIf(t.rp)}), cost of root path is ${t.cost}`);
  o.push('  Topology change flag not set, detected flag not set', `  Number of topology changes ${tc ? tc.n : 0} last change occurred ${tc ? ago(L.t - tc.t) : '3d04h'} ago`); if (tc) o.push(`          from ${longIf(tc.from)}`);
  o.push('  Times:  hold 1, topology change 35, notification 2', '          hello 2, max age 20, forward delay 15 ', '  Timers: hello 0, topology change 0, notification 0, aging 300', '');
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
    for (const k of keys) { const p = bidPrio(trees[k].bid); o.push(`${tname(k).padEnd(16)} ${(`${p} (${String(p - p % 4096).padStart(5)},${String(p % 4096).padStart(4)}) ${d.mac}`).padEnd(33)} ${'2'.padStart(5)} ${'20'.padStart(4)} ${'15'.padStart(4)}  ${PROTO[d.stp.mode]}`); }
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
    o.push(`Group: ${id} `, '----------'); if (k === 'protocol' || k === 'detail' || k === 'brief') o.push(`${k === 'protocol' ? '' : 'Group state = L2 \nPorts: ' + mem.length + '   Maxports = ' + (pr === 'LACP' ? 16 : 8) + '\nPort-channels: 1 Max Port-channels = ' + (pr === 'LACP' ? 16 : 1) + '\n'}Protocol:  ${pr === 'on' ? ' -  (Mode ON)' : pr}`, ...(k === 'protocol' ? [''] : [`Minimum Links: ${(d.ifs['Po' + id] || {}).minl || 0}`, '']));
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
function showPagp(S, a) {
  const d = R(S), L = S.L; const g = /^\d+$/.test(a[0] || '') ? a[0] : null, w = (a[g ? 1 : 0] || '').toLowerCase(); if (!w) return INC; const nb = 'neighbor'.startsWith(w); if (!nb && !'internal'.startsWith(w)) return INV;
  const o = nb ? ['Flags:  S - Device is sending Slow hello.  C - Device is in Consistent state.', '        A - Device is in Auto mode.        P - Device learns on physical port.'] : ['Flags:  S - Device is sending Slow hello.  C - Device is in Consistent state.', '        A - Device is in Auto mode.        d - PAgP is down', 'Timers: H - Hello timer is running.        Q - Quit timer is running.', '        S - Switching timer is running.    I - Interface timer is running.'];
  for (const [id, mem] of groupsOf(d, g)) {
    if (protoOf(d.ifs[mem[0]].cg.mode) !== 'PAgP') continue; const st = L.c.po[PK(d.name, 'Po' + id)];
    if (nb) o.push('', `Channel group ${id} neighbors`, '          Partner              Partner          Partner         Partner Group', 'Port      Name                 Device ID        Port       Age  Flags   Cap.');
    else o.push('', `Channel group ${id}`, '                                Hello    Partner  PAgP     Learning  Group', 'Port      Flags State   Timers  Interval Count   Priority   Method  Ifindex');
    for (const m of mem) {
      const P = L.c.P[PK(d.name, m)], ok = st.mem[m] === 'P', pd = P && L.D[P.peer.d], pi = pd && pd.ifs && pd.ifs[P.peer.p];
      if (nb) { if (P && P.up && pi && pi.cg && protoOf(pi.cg.mode) === 'PAgP' && !(pi.cg.mode === 'auto' && d.ifs[m].cg.mode === 'auto')) o.push(`${m.padEnd(9)} ${pd.host.padEnd(20)} ${pd.mac}   ${P.peer.p.padEnd(10)} ${String(2 + hash(m) % 26).padStart(3)}s ${('S' + (pi.cg.mode === 'auto' ? 'A' : '') + 'C').padEnd(7)} ${(pi.cg.id * 0x10001).toString(16).toUpperCase()} `); }
      else o.push(`${m.padEnd(9)} ${('S' + (d.ifs[m].cg.mode === 'auto' ? 'A' : '') + (ok ? 'C' : '')).padEnd(5)} ${(ok ? 'U6/S7' : P && P.up ? 'U5/S5' : 'U1/S1').padEnd(7)} ${(ok ? 'H' : '').padEnd(7)} 30s      ${ok ? 1 : 0}        128        Any      ${ok ? 48 + +id : 0}`);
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
function showArp(S) {
  const d = R(S), L = S.L; if (!l3ifs(L, d.name).length) return '';
  const o = ['Protocol  Address          Age (min)  Hardware Addr   Type   Interface'];
  for (const x of l3ifs(L, d.name)) {
    o.push(`Internet  ${n2ip(x.ip).padEnd(16)}        -   ${ifMac(d, x.ifn)}  ARPA   ${longIf(x.ifn)}`);
    for (const n of Object.keys(vgraph(L, x.v))) { if (!/^[HV]:/.test(n) || n === x.node) continue; const e = epInfo(L, n); if (!e || e.ip == null || !sameNet(e.ip, x.ip, x.mask)) continue; const ok = !!l2(L, x.v, x.node, n); o.push(`Internet  ${n2ip(e.ip).padEnd(16)} ${ok ? String(1 + hash(n) % 9).padStart(8) : '       0'}   ${ok ? e.mac : 'Incomplete    '}  ARPA   ${ok ? longIf(x.ifn) : ''}`); }
  }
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
function showCdp(S, a) {
  const d = R(S), L = S.L; const nb = cdpNeighbors(L, d.name);
  if (a[0] && 'detail'.startsWith(a[0].toLowerCase())) return nb.map(n => { const pd = L.D[n.d]; const ip = l3ifs(L, n.d)[0]; return ['-------------------------', `Device ID: ${pd.host}`, 'Entry address(es): ', ip ? `  IP address: ${n2ip(ip.ip)}` : '', `Platform: cisco ${pd.model},  Capabilities: ${pd.l3 ? 'Router Switch IGMP' : 'Switch IGMP'} `, `Interface: ${longIf(n.local)},  Port ID (outgoing port): ${longIf(n.p)}`, `Holdtime : ${130 + hash(n.d + n.p) % 50} sec`, '', 'Version :', 'Cisco IOS Software [Dublin], Version 17.12.4, RELEASE SOFTWARE (fc3)', '', 'advertisement version: 2', `VTP Management Domain: '${pd.vtp.domain}'`, `Native VLAN: ${cfgOf(pd, n.p).native}`, 'Duplex: full', ''].filter(x => x !== '').join('\n'); }).join('\n\n') + `\n\nTotal cdp entries displayed : ${nb.length}`;
  const o = ['Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge', '                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone, ', '                  D - Remote, C - CVTA, M - Two-port Mac Relay ', '', 'Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID'];
  for (const n of nb) { const pd = L.D[n.d]; o.push(`${pd.host.padEnd(16)} ${cdpIf(n.local).padEnd(17)} ${String(130 + hash(n.d + n.p) % 50).padStart(7)}     ${(pd.l3 ? 'R S I' : 'S I').padStart(10)}  ${pd.model.slice(0, 9).padEnd(9)} ${cdpIf(n.p)}`); }
  o.push('', `Total cdp entries displayed : ${nb.length}`); return o.join('\n');
}
function showLog(S) { const d = R(S); return ['Syslog logging: enabled (0 messages dropped, 3 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', 'No Active Message Discriminator.', '', '', 'No Inactive Message Discriminator.', '', '', '    Console logging: disabled', '    Monitor logging: level debugging, 0 messages logged, xml disabled,', '                     filtering disabled', `    Buffer logging:  level debugging, ${d.log.length + 214} messages logged, xml disabled,`, '                    filtering disabled', '    Exception Logging: size (4096 bytes)', '    Count and timestamp logging messages: disabled', '    File logging: disabled', '    Persistent logging: disabled', '', 'No active filter modules.', '', `    Trap logging: level informational, ${d.log.length + 218} message lines logged`, '        Logging Source-Interface:       VRF Name:', '', 'Log Buffer (102400 bytes):', '', ...d.log].join('\n'); }
function showCpu(S) {
  const d = R(S), L = S.L; const hot = Object.values(L.c.storm).some(s => s.ports.some(([x]) => x === d.name));
  const [a5, b5, m1, m5] = hot ? [99, 87, 97, 91]   : [4, 1, 3, 3];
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
  C_('show clock', S => { return `*${hms(S.L)}.${String(S.L.seq * 37 % 1000).padStart(3, '0')} UTC ${dayOf(S.L)}`; }),
  C_('show vlan', (S, a) => showVlan(S, a), { rest: 1, sub: [['brief', 'VTP all VLAN status in brief'], ['id', 'VTP VLAN status by VLAN id'], ['summary', 'VLAN summary information']] }),
  C_('show vtp status', S => showVtp(S)),
  C_('show interfaces status', (S, a) => showIfStatus(S, a), { rest: 1, sub: [['err-disabled', 'Show interfaces in err-disabled state']] }),
  C_('show interfaces trunk', S => showTrunk(S)),
  C_('show interfaces', (S, a) => showIfs(S, a), { rest: 1, ph: '<interface> [etherchannel | switchport | trunk]', sub: [['counters', 'Show interface counters']] }),
  C_('show ip interface brief', S => showIpBrief(S)),
  C_('show ip route', S => showRoute(S), { rest: 1 }),
  C_('show ip arp', S => showArp(S)),
  C_('show arp', S => showArp(S)),
  C_('show spanning-tree', (S, a) => showStp(S, a), { rest: 1, sub: [['blockedports', 'Show blocked ports'], ['bridge', 'Status and configuration of this bridge'], ['detail', 'Detailed information'], ['inconsistentports', 'Show inconsistent ports'], ['interface', 'Spanning Tree interface status and configuration'], ['mst', 'Multiple spanning trees'], ['root', 'Status and configuration of the root bridge'], ['summary', 'Summary of port states'], ['vlan', 'VLAN Switch Spanning Trees']] }),
  C_('show dtp', (S, a) => showDtp(S, a), { rest: 1, sub: [['interface', 'Interface information']] }),
  C_('show etherchannel', (S, a) => showEc(S, a), { rest: 1, ph: '<1-128>', sub: [['detail', 'Detail information'], ['load-balance', 'Load-balance/frame-distribution scheme among ports in port-channel'], ['port', 'Port information'], ['port-channel', 'Port-channel information'], ['protocol', 'protocol enabled'], ['summary', 'One-line summary per channel-group']] }),
  C_('show lacp', (S, a) => showLacp(S, a), { rest: 1, ph: '<1-128>', sub: [['counters', 'Traffic information'], ['internal', 'Internal information'], ['neighbor', 'Neighbor information'], ['sys-id', 'LACP System ID']] }),
  C_('show pagp', (S, a) => showPagp(S, a), { rest: 1, ph: '<1-128>', sub: [['internal', 'Internal information'], ['neighbor', 'Neighbor information']] }),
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
  ping: (L, dn, ip, src) => !!ping(L, dn, ip2n(ip), src).ok,
  reach: (L, a, b) => reach(L, a, b),
  ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))),
  pinged: (L, dn, ip) => L.ev.some(e => e.k === 'ping' && e.d === dn && e.dst === ip && e.ok),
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
G.EL2 = { HW, HOSTS, CLI, createLab, snapshot, restore, tick, compute, api, ev, emit, mkPort, stamp, hms, dayOf, clk, ip2n, n2ip, lenOf, isMask, sameNet, hash, macHex, macDot, isMac, macAdd, parseVlans, fmtVlans, ALLV,
  normIf, longIf, cdpIf, ifSort, isFiber, ifMac, PK, protoOf, sysKey, speedOf, bwOf, physOf, logical, peerLogical, lpUp, cfgOf, dtp, domMis, vlanOk, vstate, vfwd, portNum, bidPrio, bidMac, mstInst, regionKey, remHops, pfOper, ifState, l3ifs, vgraph, epInfo, l2, ping, cdpNeighbors, pad4, ERRC, R, INV, INC, C_, SHOWS, ifArg, mstShow, doPing };
})(typeof window !== 'undefined' ? window : globalThis);

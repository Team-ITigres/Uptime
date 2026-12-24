/* Uptime — cours btsvlan : modèle du réseau (sans DOM). Copie allégée du moteur du cours « l2 » pour un débutant :
   commutateurs Catalyst et routeur C8200 sous IOS XE 17.12, postes Windows, câbles que l'on branche et débranche.
   L'état persistant vit dans L.D (équipements), L.links (câbles) et L.M (maquette : recette, plan, copies, réponse).
   compute(L) en déduit L.c : agrégats, mode des ports, arbres du spanning tree, boucles, baux DHCP, tables MAC.
   Le terminal est dans engine.js, la console « Maquette » dans console.js. */
(function (G) {
'use strict';

// ================================================================ utilitaires
const two = n => String(n).padStart(2, '0');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const T0 = Date.UTC(2027, 1, 8, 9, 12, 0);
const JOUR = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const clk = L => new Date(T0 + Math.floor((L.t || 0) * 1000));
function stamp(L) { L.seq = (L.seq || 0) + 1; const ms = T0 + Math.floor((L.t || 0) * 1000) + L.seq * 137; const d = new Date(ms); return `*${MON[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}.${String(ms % 1000).padStart(3, '0')}: `; }
const hms = L => { const d = clk(L); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`; };
const dstr = L => { const d = clk(L); return `${JOUR[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${d.getUTCDate()} ${d.getUTCFullYear()}`; };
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
const macWin = m => macHex(m).padStart(12, '0').match(/../g).join('-').toUpperCase();
const clone = o => JSON.parse(JSON.stringify(o));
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

// ================================================================ matériel
const range = (pre, a, b) => Array.from({ length: b - a + 1 }, (_, k) => pre + (a + k));
const P24 = [...range('Gi1/0/', 1, 24), ...range('Gi1/1/', 1, 4)]; // 24 ports cuivre et 4 emplacements SFP
const HW = {
  'sw-labo1': { kind: 'sw', model: 'C9200L-24T-4G', mac: '70d3.79e3.1100', ports: P24, sn: 'JAE25221A0N', lic: 'network-essentials' },
  'sw-labo2': { kind: 'sw', model: 'C9200L-24T-4G', mac: '70d3.79e3.2200', ports: P24, sn: 'JAE25221A1S', lic: 'network-essentials' },
  'sw-coeur': { kind: 'sw', model: 'C9300-24T', mac: '7c21.0e4a.c100', ports: P24, sn: 'FOC2631L0QK', lic: 'network-advantage' },
  'sw-etage1': { kind: 'sw', model: 'C9200L-24T-4G', mac: '70d3.79e2.a000', ports: P24, sn: 'JAE25140ZT9', lic: 'network-essentials' },
  'sw-etage2': { kind: 'sw', model: 'C9200L-24T-4G', mac: '70d3.79e2.1500', ports: P24, sn: 'JAE24110ZK1', lic: 'network-essentials' },
  'rt-labo': { kind: 'rt', model: 'C8200-1N-4T', mac: '6c8b.d3f0.a200', ports: ['Gi0/0/0', 'Gi0/0/1', 'Gi0/0/2', 'Gi0/0/3'], sn: 'FGL2547A0BQ' },
  'mini-switch': { kind: 'dumb', model: 'petit switch de bureau, sans réglage', ports: ['p1', 'p2', 'p3', 'p4', 'p5'] },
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
const isFiber = (d, ifn) => /^Gi1\/1\//.test(ifn);
const speedOf = () => 1000;

// ================================================================ fabrication des équipements
function mkPort() {
  return { desc: '', shut: false, sw: true, mode: 'auto', nonego: false, acc: 1, native: 1, allowed: null, cg: null,
    stp: { pf: null, bg: null, bf: null, guard: null, cost: {}, prio: {} }, ip: null, mask: null, helper: [], err: null, errAt: 0 };
}
const VDEF = () => ({ 1: { name: 'default' }, 1002: { name: 'fddi-default', unsup: true }, 1003: { name: 'token-ring-default', unsup: true }, 1004: { name: 'fddinet-default', unsup: true }, 1005: { name: 'trnet-default', unsup: true } });
const LINES = () => ({ con: { pw: null, login: null, exec: 10, sync: false }, vty: { pw: null, login: 'line', transport: null, exec: 10, sync: false } });
const mkAdm = () => ({ users: {}, enable: null, dom: null, rsa: null, sshv: null, spe: false, banner: null, lines: LINES() });
function mkSw(name) {
  const hw = HW[name];
  const d = { kind: 'sw', name, host: 'Switch', model: hw.model, l3: true, mac: hw.mac, ifs: {}, vlans: VDEF(), vtp: { mode: 'server', domain: '' },
    stp: { mode: 'rapid-pvst', prio: {}, pcm: 'short', pfDef: false, bgDef: false, bfDef: false, lgDef: false, off: [] },
    err: { causes: [], interval: 300 }, lb: 'src-dst-mac', routing: false, routes: [], dgw: null, log: [], startup: null, ...mkAdm() };
  hw.ports.forEach(p => { d.ifs[p] = mkPort(); });
  d.ifs.Vl1 = Object.assign(mkPort(), { sw: false, svi: true, shut: true });
  return d;
}
function mkRt(name) {
  const hw = HW[name];
  const d = { kind: 'rt', name, host: 'Router', model: hw.model, mac: hw.mac, ifs: {}, routes: [], log: [], startup: null, ...mkAdm() };
  hw.ports.forEach(p => { d.ifs[p] = { desc: '', shut: true, ip: null, mask: null, helper: [], encap: null }; });
  return d;
}
// poste, serveur ou imprimante : une seule carte, « eth0 ». ip = 'dhcp' ou 'adresse/longueur'
function mkHost(name, o) {
  const h = hash('btsvlan' + name).toString(16).padStart(8, '0');
  return { kind: 'host', name, type: o.type || 'pc', pour: o.pour || '', mac: macDot('bc2411' + h.slice(0, 6)), ip: o.ip || 'dhcp', gw: o.gw || null, n: o.n || 100 + hash(name) % 100, scopes: o.scopes || null, dns: o.dns || null, fixe: !!o.fixe, keys: {} };
}
const ifMac = (d, ifn) => { const hw = HW[d.name]; const k = hw.ports.indexOf(ifn.split('.')[0]); return macAdd(d.mac, k >= 0 ? k + 1 : (ifn.startsWith('Vl') ? 0x40 + (+ifn.slice(2) % 64) : 0x3f)); };

// ================================================================ création, sauvegarde, redémarrage
const ev = (L, k, o) => { L.ev.push(Object.assign({ k, t: L.t }, o)); if (L.ev.length > 300) L.ev.splice(0, L.ev.length - 300); };
function emit(L, dn, line) {
  const d = L.D[dn]; if (!d || !d.log) return; const s = stamp(L) + line;
  d.log.push(s); if (d.log.length > 200) d.log.splice(0, d.log.length - 200);
  if (!L.quiet && L.R[dn]) L.R[dn].out.push(s);
}
const MAQ = () => ({ tests: [], concl: '', plan: [], ports: {}, copies: [], rep: null, j: [] });
function createLab(spec) {
  const net = spec.net || {};
  const L = { D: {}, R: {}, ev: [], ui: {}, t: 0, seq: 0, links: [], st: { prev: {}, since: {}, rl: {}, arp: [] }, M: MAQ(), quiet: true, boot: true, c: null, spec: { id: spec.id, besoin: net.besoin || null, pages: net.pages || null } };
  for (const n of net.devs || []) { const k = HW[n].kind; L.D[n] = k === 'sw' ? mkSw(n) : k === 'rt' ? mkRt(n) : { kind: 'dumb', name: n, model: HW[n].model, ports: HW[n].ports }; }
  for (const [n, o] of Object.entries(net.hosts || {})) L.D[n] = mkHost(n, o);
  L.links = (net.links || []).map(l => ({ a: { d: l[0], p: l[1] }, b: { d: l[2], p: l[3] || 'eth0' } }));
  for (const [n, cfg] of Object.entries(net.cfg || {})) {
    const S = X.iosSession(L, n); S.mode = 'conf';
    for (const line of cfg.split('\n')) { const t = line.trim(); if (t && t !== '!') X.iosExec(S, line); }
  }
  if (net.maquette) Object.assign(L.M, clone(net.maquette));
  if (typeof net.prep === 'function') net.prep(L, X);
  L.boot = false; L.init = true; compute(L); L.init = false;
  for (const d of [...devs(L, 'sw'), ...devs(L, 'rt')]) { d.log.length = 0; if ((net.cfg || {})[d.name] && !(net.vide || []).includes(d.name)) saveCfg(L, d.name); }
  for (const r of Object.values(L.R)) r.out.length = 0;
  L.quiet = false; L.ev = [];
  return L;
}
function snapshot(L) { return JSON.stringify({ v: 1, D: L.D, k: L.links, M: L.M, ev: L.ev, t: L.t, seq: L.seq, st: L.st, ui: L.ui }); }
function restore(spec, snap) {
  const L = createLab(spec);
  let s = snap; if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } }
  if (!s || s.v !== 1 || !s.D) return L;
  L.D = s.D; L.links = s.k || L.links; L.M = Object.assign(MAQ(), s.M || {}); L.ui = s.ui || {}; L.ev = s.ev || []; L.t = s.t || 0; L.seq = s.seq || 0; L.st = Object.assign({ prev: {}, since: {}, rl: {}, arp: [] }, s.st || {});
  L.quiet = true; compute(L); L.quiet = false;
  for (const r of Object.values(L.R)) r.out.length = 0;
  return L;
}
// Ce que « write memory » range dans la startup-config. Les VLAN d'un switch en mode VTP serveur n'y sont pas : ils vivent dans vlan.dat.
const PERSIST = ['host', 'ifs', 'stp', 'err', 'lb', 'routing', 'routes', 'dgw', 'vtp', 'users', 'enable', 'dom', 'rsa', 'sshv', 'spe', 'banner', 'lines'];
const runText = (L, dn) => X.runText(L, dn);
function saveCfg(L, dn) {
  const d = L.D[dn], st = {}; for (const k of PERSIST) if (d[k] !== undefined) st[k] = d[k];
  d.startup = { txt: runText(L, dn), st: JSON.stringify(st) }; ev(L, 'save', { d: dn });
}
const isSaved = (L, dn) => { const d = L.D[dn]; return !!d.startup && d.startup.txt === runText(L, dn); };
function reboot(L, dn, how) {
  const o = L.D[dn], sauve = isSaved(L, dn); const d = o.kind === 'sw' ? mkSw(dn) : mkRt(dn);
  if (o.startup) Object.assign(d, JSON.parse(o.startup.st));
  d.startup = o.startup; if (o.kind === 'sw') { if (!o.vlanDel) d.vlans = o.vlans; }
  for (const i of Object.values(d.ifs)) { i.err = null; }
  L.D[dn] = d; L.st.arp = L.st.arp.filter(x => !x.startsWith(dn + '>'));
  ev(L, 'reload', { d: dn, sauve, how: how || 'reload', vide: !o.startup }); L.gen = (L.gen || 0) + 1; compute(L);
}

// ================================================================ câbles
const portsDe = d => d.kind === 'host' ? ['eth0'] : d.kind === 'dumb' ? d.ports : HW[d.name].ports;
function brancher(L, d1, p1, d2, p2) {
  if (!L.D[d1] || !L.D[d2]) return 'Appareil inconnu.';
  if (d1 === d2 && p1 === p2) return 'Un câble a deux bouts : choisis un autre port.';
  for (const [d, p] of [[d1, p1], [d2, p2]]) { if (!portsDe(L.D[d]).includes(p)) return `${d} n'a pas de port ${p}.`; if (linkOf(L, d, p)) return `Le port ${p} de ${d} est déjà occupé. Débranche-le d'abord.`; }
  if (L.D[d1].kind === 'host' && L.D[d2].kind === 'host') return 'Deux postes reliés directement ne passent pas par le switch. Branche-les sur le switch.';
  const f = d => p => L.D[d].kind !== 'host' && isFiber(L.D[d], p) && L.D[d].kind === 'sw'; if (f(d1)(p1) !== f(d2)(p2) && L.D[d1].kind === 'sw' && L.D[d2].kind === 'sw') return 'Un emplacement SFP (fibre) se relie à un autre emplacement SFP, un port cuivre à un port cuivre.';
  if ((f(d1)(p1) && L.D[d2].kind !== 'sw') || (f(d2)(p2) && L.D[d1].kind !== 'sw')) return 'Les emplacements Gi1/1/1 à Gi1/1/4 sont réservés aux liens en fibre entre switchs. Prends un port Gi1/0/x.';
  L.links.push({ a: { d: d1, p: p1 }, b: { d: d2, p: p2 } }); ev(L, 'cable', { on: 1, d1, p1, d2, p2 }); compute(L); return null;
}
function debrancher(L, d, p) { const k = L.links.findIndex(l => (l.a.d === d && l.a.p === p) || (l.b.d === d && l.b.p === p)); if (k < 0) return 'Aucun câble sur ce port.'; const [l] = L.links.splice(k, 1); ev(L, 'cable', { on: 0, d1: l.a.d, p1: l.a.p, d2: l.b.d, p2: l.b.p }); compute(L); return null; }
function reglerPoste(L, h, o) {
  const d = L.D[h]; if (!d || d.kind !== 'host') return 'Poste inconnu.'; if (o.dhcp) { d.ip = 'dhcp'; d.gw = null; compute(L); return null; }
  const ip = ip2n(o.ip), m = ip2n(o.mask); if (ip == null) return 'L\'adresse n\'est pas valable.'; if (m == null || !isMask(m) || m === 0) return 'Le masque n\'est pas valable.';
  const l = lenOf(m); if (((ip & ~m) >>> 0) === 0 || ((ip | m) >>> 0) === 0xffffffff) return 'Cette adresse est réservée (réseau ou diffusion).';
  if (o.gw && ip2n(o.gw) == null) return 'La passerelle n\'est pas valable.'; d.ip = o.ip + '/' + l; d.gw = o.gw || null; ev(L, 'poste', { h }); compute(L); return null;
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

// ================================================================ mode réel de chaque port (négociation DTP)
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

// ================================================================ VLAN transportés par chaque port
const vlanOk = (d, v) => !!d.vlans[v] && !d.vlans[v].unsup && !d.vlans[v].suspended;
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

// ================================================================ spanning tree
const physOf = (L, dn, lp) => { if (!lp.startsWith('Po')) return [lp]; const st = L.c.po[PK(dn, lp)]; return st ? Object.keys(st.mem).filter(m => st.mem[m] === 'P') : []; };
function bwOf(L, dn, lp) { return physOf(L, dn, lp).reduce((a, m) => a + speedOf(m), 0) || speedOf(lp); }
function defCost(bw, long) {
  if (long) return Math.round(2e7 / bw);
  return bw >= 20000 ? 1 : bw >= 4000 ? 2 : bw >= 2000 ? 3 : bw >= 1000 ? 4 : 19;
}
function portNum(d, lp) { if (lp.startsWith('Po')) return 2048 + (+lp.slice(2)); const k = HW[d.name].ports.indexOf(lp); return k + 1; }
const pidKey = (prio, num) => String(prio).padStart(3, '0') + '.' + String(num).padStart(5, '0');
const bidKey = (prio, mac) => String(prio).padStart(5, '0') + macHex(mac);
const bidPrio = b => +b.slice(0, 5), bidMac = b => macDot(b.slice(5));
const pvstPrio = (d, v) => (d.stp.prio[v] != null ? d.stp.prio[v] : 32768);
const portCost = (L, d, lp, v) => { const c = cfgOf(d, lp).stp.cost; return c['v' + v] != null ? c['v' + v] : c.all != null ? c.all : defCost(bwOf(L, d.name, lp), d.stp.pcm === 'long'); };
const portPrio = (d, lp, v) => { const c = cfgOf(d, lp).stp.prio; return c['v' + v] != null ? c['v' + v] : c.all != null ? c.all : 128; };
function pfOper(d, lp, mode) {
  const i = cfgOf(d, lp);
  if (i.stp.pf === 'disable') return false;
  if (i.stp.pf === 'trunk') return mode === 'trunk' || mode === 'access';
  if (i.stp.pf === 'edge') return mode === 'access';
  return !!d.stp.pfDef && mode === 'access';
}
function bgOper(d, lp, mode) { const i = cfgOf(d, lp); if (i.stp.bg === 'enable') return true; if (i.stp.bg === 'disable') return false; return !!d.stp.bgDef && pfOper(d, lp, mode); }
const cmpV = (a, b) => { for (let k = 0; k < a.length; k++) { if (a[k] < b[k]) return -1; if (a[k] > b[k]) return 1; } return 0; };
function runSTP(T) {
  const { br, P, segs } = T;
  const heard = P.map((p, pi) => { if (p.filt || p.deaf) return []; const s = segs[p.seg]; return s.ports.filter(qi => qi !== pi && !P[qi].filt); });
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
// construit puis résout l'arbre d'un VLAN ; root guard rend un port sourd aux annonces meilleures que les siennes
function solveTree(L, c, v, members) {
  const br = {}, P = [], segIdx = {}, segs = [];
  for (const dn of members) br[dn] = { bid: bidKey(pvstPrio(L.D[dn], v) + v, L.D[dn].mac) };
  const seg = k => { if (segIdx[k] == null) { segIdx[k] = segs.length; segs.push({ ports: [] }); } return segIdx[k]; };
  for (const dn of members) {
    const d = L.D[dn];
    for (const lp of lpsOf(c, dn)) {
      const V = c.V[PK(dn, lp)]; if (!V || !V.vl.includes(v)) continue; const inc = V.inc[v] || null;
      const o = c.O[PK(dn, lp)], pr = o.peer, pd = pr && L.D[pr.d]; let sk;
      if (!inc && pd && pd.kind === 'sw' && br[pr.d]) sk = [PK(dn, lp), PK(pr.d, pr.p)].sort().join('~');
      else if (!inc && pd && pd.kind === 'dumb') sk = 'dumb:' + pr.d;
      else sk = 'solo:' + PK(dn, lp);
      const i = cfgOf(d, lp);
      P.push({ dev: dn, lp, cost: portCost(L, d, lp, v), pid: pidKey(portPrio(d, lp, v), portNum(d, lp)), seg: seg(sk), filt: i.stp.bf === 'enable', rg: i.stp.guard === 'root', pf: pfOper(d, lp, o.mode), bg: bgOper(d, lp, o.mode), inc, deaf: false });
    }
  }
  P.forEach((p, k) => segs[p.seg].ports.push(k));
  let R;
  for (let it = 0; it < 6; it++) { R = runSTP({ br, P, segs }); let more = false; P.forEach((p, pi) => { if (p.rg && !p.deaf && R.sup[pi]) { p.deaf = p.rgInc = more = true; } }); if (!more) break; }
  const out = {};
  for (const dn of members) { const x = R.V[dn]; out[dn] = { bid: br[dn].bid, root: x.root, cost: x.cost, rp: x.rp >= 0 ? P[x.rp].lp : null, ports: {} }; }
  P.forEach((p, pi) => { const inc = p.rgInc ? 'ROOT' : p.inc, h = R.heard[pi].length; out[p.dev].ports[p.lp] = { role: inc ? 'Desg' : R.roles[pi], inc, cost: p.cost, pid: p.pid, edge: p.pf && !h, heard: h, bg: p.bg, filt: p.filt }; });
  return out;
}
const lpsOf = (c, dn) => Object.keys(c.O).filter(k => k.startsWith(dn + '|') && c.O[k].up && c.O[k].mode !== 'routed').map(k => k.split('|')[1]);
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
const allVlans = L => { const s = new Set(); devs(L, 'sw').forEach(d => Object.keys(d.vlans).forEach(v => { if (vlanOk(d, +v)) s.add(+v); })); return [...s].sort((a, b) => a - b); };
function computeStp(L, c) {
  c.stp = {}; const sws = devs(L, 'sw'); sws.forEach(d => { c.stp[d.name] = {}; });
  for (const v of allVlans(L)) {
    const mem = sws.filter(d => vlanOk(d, v) && !d.stp.off.includes(v)).map(d => d.name); if (!mem.length) continue;
    const res = solveTree(L, c, v, mem);
    for (const [dn, t] of Object.entries(res)) { for (const [lp, x] of Object.entries(t.ports)) { track(L, dn, 'v' + v, lp, x); x.sts = stateOf(L, dn, 'v' + v, lp, x); } c.stp[dn]['v' + v] = t; }
  }
}
// rôle et état d'un port pour un VLAN ; sans spanning tree, le port transmet toujours
function vstate(L, dn, lp, v) { const d = L.D[dn]; if (d.stp.off.includes(v)) return { role: 'Desg', sts: 'FWD', nostp: true }; const t = L.c.stp[dn]['v' + v]; return t ? t.ports[lp] || null : null; }
function vfwd(L, dn, lp, v) {
  const x = L.c.V[PK(dn, lp)]; if (!x || !x.up || !x.vl.includes(v) || x.inc[v]) return false;
  const s = vstate(L, dn, lp, v); return !!s && s.sts === 'FWD';
}

// ================================================================ ports coupés par le switch (err-disabled)
const ERRC = ['arp-inspection', 'bpduguard', 'channel-misconfig', 'dhcp-rate-limit', 'dtp-flap', 'link-flap', 'loopback', 'psecure-violation', 'security-violation', 'storm-control', 'udld'];
function errdis(L, dn, ifn, cause, pre) {
  const d = L.D[dn], i = d.ifs[ifn]; if (!i || i.err) return;
  i.err = cause; i.errAt = L.t;
  for (const m of pre || []) emit(L, dn, m);
  emit(L, dn, `%PM-4-ERR_DISABLE: ${cause} error detected on ${ifn}, putting ${ifn} in err-disable state`);
}
// agrégat forcé (« on ») face à un voisin qui n'agrège pas : EtherChannel guard coupe le côté forcé
function guardPass(L, c) {
  for (const d of devs(L, 'sw')) for (const [ifn, i] of Object.entries(d.ifs)) {
    if (!i.cg || i.cg.mode !== 'on' || i.err) continue; const P = c.P[PK(d.name, ifn)]; if (!P || !P.up) continue;
    const pd = L.D[P.peer.d]; if (!pd || pd.kind !== 'sw') continue; const pi = pd.ifs[P.peer.p]; if (pi.cg && pi.cg.mode === 'on') continue;
    for (const m of Object.keys(d.ifs).filter(x => d.ifs[x].cg && d.ifs[x].cg.id === i.cg.id)) errdis(L, d.name, m, 'channel-misconfig', m === ifn ? [`%SPANTREE-2-CHNL_MISCFG: Detected loop due to etherchannel misconfiguration of Po${i.cg.id} ${ifn}`] : []);
    return true;
  }
  return false;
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

// ================================================================ boucles
function computeLoops(L, c) {
  c.storm = {};
  const sws = devs(L, 'sw');
  for (const v of allVlans(L)) {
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
    if (cyc.length) { c.storm[v] = { ports: cyc.flatMap(e => e.ports) }; }
  }
}

// ================================================================ couche 3 : interfaces VLAN, sous-interfaces, graphe de chaque VLAN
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
  if (k === 'H') { const H = L.D[a]; const v = hostVlan(L, a); if (H.ip === 'dhcp') { const l = L.c.lease[a]; return { kind: 'H', dev: a, v, ip: l ? l.ip : null, mask: l ? l.mask : 0, gw: l ? l.gw : null, mac: H.mac }; } const [ip, len] = H.ip.split('/'); return { kind: 'H', dev: a, v, ip: ip2n(ip), mask: maskOf(+len), gw: H.gw ? ip2n(H.gw) : null, mac: H.mac }; }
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
const l2 = (L, v, A, B) => L.c.storm[v] ? null : path(L, v, A, B); // une tempête rend le VLAN inutilisable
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

// ================================================================ baux DHCP : serveur du même VLAN, ou relais (ip helper-address)
const scopeDe = (s, ip) => (s.scopes || []).find(x => { const [a, l] = x.net.split('/'); return sameNet(ip, ip2n(a), maskOf(+l)); });
const bail = (sc, n, srv, relais) => { const [a, l] = sc.net.split('/'); return { ip: (ip2n(a) + n) >>> 0, mask: maskOf(+l), gw: sc.gw ? ip2n(sc.gw) : null, srv, relais }; };
function computeDhcp(L, c) {
  c.lease = {};
  const srvs = devs(L, 'host').filter(d => d.scopes);
  for (const d of devs(L, 'host').filter(x => x.ip === 'dhcp')) {
    const v = hostVlan(L, d.name), me = 'H:' + d.name; if (v == null || c.storm[v]) continue; const adj = vgraph(L, v); if (!adj[me]) continue;
    for (const s of srvs) { const n = 'H:' + s.name; if (!adj[n] || !path(L, v, me, n)) continue; const sc = scopeDe(s, epInfo(L, n).ip); if (sc) { c.lease[d.name] = bail(sc, d.n, s.name, null); break; } }
    if (c.lease[d.name]) continue;
    for (const n of Object.keys(adj).filter(x => /^[VR]:/.test(x))) {
      const e = epInfo(L, n), dev = L.D[e.dev]; if (e.ip == null || e.v !== v || !routing(dev) || !path(L, v, me, n)) continue;
      for (const hp of dev.ifs[e.ifn].helper) {
        const s = srvs.find(x => ip2n(x.ip.split('/')[0]) === hp); if (!s) continue; const sc = scopeDe(s, e.ip); if (!sc) continue;
        if (!routeFrom(L, e.dev, hp, 0, null) || !fwdFrom(L, 'H:' + s.name, e.ip)) continue;
        c.lease[d.name] = bail(sc, d.n, s.name, e.dev); break;
      }
      if (c.lease[d.name]) break;
    }
  }
}

// ================================================================ table MAC
function computeMac(L, c) {
  c.mac = {}; devs(L, 'sw').forEach(d => { c.mac[d.name] = []; });
  for (const v of allVlans(L)) {
    const adj = vgraph(L, v), st = c.storm[v];
    for (const ep of Object.keys(adj).filter(n => /^[HVR]:/.test(n))) {
      const e = epInfo(L, ep);
      const seen = { [ep]: 1 }, q = [ep];
      while (q.length) {
        const x = q.shift();
        for (const ed of adj[x]) {
          if (seen[ed.to]) continue; seen[ed.to] = 1; q.push(ed.to);
          if (!ed.to.startsWith('S:') || !ed.in) continue; const S = ed.to.slice(2);
          let port = ed.in;
          if (st) { const cand = st.ports.filter(([dn]) => dn === S).map(z => z[1]); if (cand.length > 1) port = cand[(L.seq + hash(e.mac)) % cand.length]; }
          c.mac[S].push({ v, mac: e.mac, type: 'DYNAMIC', port });
        }
      }
    }
  }
  for (const S of Object.keys(c.mac)) c.mac[S].sort((a, b) => a.v - b.v || (a.mac < b.mac ? -1 : 1));
}

// ================================================================ journaux : l'état est comparé à celui de la commande précédente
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
  for (const [dn, trees] of Object.entries(c.stp)) for (const [key, t] of Object.entries(trees)) for (const [lp, x] of Object.entries(t.ports)) if (x.inc === 'ROOT') cur['RG|' + dn + '|' + lp + '|' + key] = 1;
  for (const v of Object.keys(c.storm)) cur['ST|' + v] = 1;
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
      else if (f[0] === 'RG') emit(L, f[1], `%SPANTREE-2-ROOTGUARD_${b ? 'BLOCK' : 'UNBLOCK'}: Root guard ${b ? 'blocking' : 'unblocking'} port ${longIf(f[2])} on ${'VLAN' + pad4(f[3].slice(1))}.`);
      else if (f[0] === 'ST' && b && a !== b) {
        const v = +f[1], s = c.storm[v]; const g = Object.keys(vgraph(L, v)); const host = g.find(n => n.startsWith('H:')) || g.find(n => /^[VR]:/.test(n));
        const mac = host ? epInfo(L, host).mac : macAdd(L.D[s.ports[0][0]].mac, 0x40 + v % 64);
        const by = {}; for (const [dn, lp] of s.ports) (by[dn] ||= []).push(lp);
        for (const [dn, ps] of Object.entries(by)) if (ps.length > 1) for (let r = 0; r < 3; r++) emit(L, dn, `%SW_MATM-4-MACFLAP_NOTIF: Host ${mac} in vlan ${v} is flapping between port ${ps[r % 2]} and port ${ps[(r + 1) % 2]}`);
      }
    }
  }
  L.st.prev = cur;
}

// ================================================================ boucle principale de calcul
function compute(L) {
  if (L.boot) return;
  let c;
  for (let pass = 0; pass < 12; pass++) {
    c = L.c = { G: {}, svi: {}, native: [], storm: {}, stp: {} };
    computePhys(L, c); if (guardPass(L, c)) continue;
    computeOper(L, c); computeCarry(L, c); computeStp(L, c); if (bpduGuardPass(L, c)) continue;
    computeLoops(L, c); break;
  }
  computeSvi(L, c); c.G = {}; computeDhcp(L, c); computeMac(L, c); diffLogs(L, c);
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

// ================================================================ suivre une trame, étape par étape, et dire où elle s'arrête
const nomNoeud = n => { const [k, a, b] = n.split(':'); return k === 'H' ? a : k === 'S' ? a : k === 'D' ? a : `${a} (${longIf(b)})`; };
// étiquette portée sur le câble qui sort du port lp de dn, pour le VLAN v
const tagDe = (L, dn, lp, v) => { const x = L.c.V[PK(dn, lp)]; return x && x.mode === 'trunk' && x.untag !== v ? v : null; };
const vname = (d, v) => d.vlans[v] ? d.vlans[v].name : null;
// qui porte cette adresse, où que ce soit dans la maquette
function porteurs(L, ip) {
  const r = [];
  for (const d of Object.values(L.D)) {
    if (d.kind === 'host') { const e = epInfo(L, 'H:' + d.name); if (e.ip === ip) r.push({ node: 'H:' + d.name, d, v: e.v }); }
    else if (d.ifs) for (const [n, i] of Object.entries(d.ifs)) if (i.ip === ip) r.push({ node: (d.kind === 'sw' ? 'V:' : 'R:') + d.name + ':' + n, d, ifn: n, v: d.kind === 'sw' ? +n.slice(2) : i.encap ? i.encap.v : null });
  }
  return r;
}
// pourquoi le VLAN v ne va-t-il pas plus loin que les switchs déjà atteints ?
function coupure(L, v, from) {
  const adj = vgraph(L, v), vus = new Set([from]), q = [from]; while (q.length) for (const e of adj[q.shift()] || []) if (!vus.has(e.to)) { vus.add(e.to); q.push(e.to); }
  const at = [...vus].filter(n => n.startsWith('S:')).map(n => n.slice(2)); const out = [];
  for (const s of at) for (const l of L.links) for (const [me, pr] of [[l.a, l.b], [l.b, l.a]]) {
    const pd = L.D[pr.d]; if (me.d !== s || pd.kind !== 'sw' || at.includes(pr.d)) continue; const A = L.D[s].ifs[me.p], B = pd.ifs[pr.p], w = `${s} ${me.p} ↔ ${pr.d} ${pr.p}`;
    const lpA = logical(L, s, me.p), lpB = logical(L, pr.d, pr.p), oa = L.c.O[PK(s, lpA)], ob = L.c.O[PK(pr.d, lpB)], va = L.c.V[PK(s, lpA)], vb = L.c.V[PK(pr.d, lpB)];
    if (A.shut || B.shut) out.push(`le lien ${w} est éteint (shutdown)`);
    else if (!oa || !oa.up || !ob || !ob.up) out.push(`le lien ${w} n'est pas actif`);
    else if (oa.mode !== 'trunk' || ob.mode !== 'trunk') out.push(`le lien ${w} n'est pas un trunk des deux côtés`);
    else if (!vlanOk(L.D[s], v)) out.push(`le VLAN ${v} n'existe pas sur ${s}`);
    else if (!vlanOk(pd, v)) out.push(`le VLAN ${v} n'existe pas sur ${pr.d}`);
    else if (!(cfgOf(L.D[s], lpA).allowed || ALLV).includes(v)) out.push(`${s} n'autorise pas le VLAN ${v} sur ${lpA}`);
    else if (!(cfgOf(pd, lpB).allowed || ALLV).includes(v)) out.push(`${pr.d} n'autorise pas le VLAN ${v} sur ${lpB}`);
    else if (va.inc[v] || vb.inc[v]) out.push(`le VLAN natif diffère entre les deux bouts de ${w}`);
  }
  return out[0] || null;
}
// une étape au même niveau : de « from » jusqu'à l'appareil qui porte l'adresse nh, sans quitter le VLAN
function troncon(L, from, nh, steps) {
  const e = epInfo(L, from), v = e.v;
  if (v == null) { const x = L.D[e.dev]; if (x.kind !== 'host') return { why: `${nomNoeud(from)} n'est reliée à aucun VLAN actif` }; const lk = L.links.find(l => l.a.d === e.dev || l.b.d === e.dev); if (!lk) return { why: `${e.dev} n'est branché nulle part` }; const p = lk.a.d === e.dev ? lk.b : lk.a, i = (L.D[p.d].ifs || {})[p.p]; return { why: i && i.shut ? `le port ${p.p} de ${p.d} est éteint (shutdown)` : i && i.err ? `le port ${p.p} de ${p.d} s'est coupé tout seul (err-disabled)` : i && !vlanOk(L.D[p.d], i.acc) ? `le port ${p.p} de ${p.d} est rangé dans le VLAN ${i.acc}, qui n'existe pas` : `${e.dev} n'a pas de lien actif` }; }
  if (L.c.storm[v]) return { v, why: `le VLAN ${v} est saturé : les trames y tournent en boucle` };
  const to = deliver(L, v, from, nh);
  if (!to) {
    const own = porteurs(L, nh); if (!own.length) return { v, why: `aucun appareil ne porte l'adresse ${n2ip(nh)}` }; const o = own[0];
    if (o.node.startsWith('V:')) { const i = o.d.ifs[o.ifn]; if (i.shut) return { v, why: `l'interface ${longIf(o.ifn)} de ${o.d.name} est éteinte` }; }
    if (o.node.startsWith('R:')) { const i = o.d.ifs[o.ifn]; if (i.shut || o.d.ifs[o.ifn.split('.')[0]].shut) return { v, why: `le port ${o.ifn.split('.')[0]} de ${o.d.name} est éteint` }; if (o.v != null && o.v !== v) return { v, why: `${o.d.name} attend l'étiquette ${o.v} sur ${o.ifn}, alors que les trames portent le VLAN ${v}` }; }
    if (o.v == null) return { v, why: `${o.d.name} n'est dans aucun VLAN actif` };
    if (o.v !== v) return { v, why: `${nomNoeud(o.node)} est dans le VLAN ${o.v}, et la question est restée dans le VLAN ${v}` };
    const k = coupure(L, v, from); return { v, why: k || `le VLAN ${v} ne va pas jusqu'à ${o.d.name}` };
  }
  const p = path(L, v, from, to);
  p.forEach((s, k) => {
    if (!s.node.startsWith('S:')) return; const dn = s.node.slice(2), nx = p[k + 1], inTag = s.in ? tagDe(L, dn, s.in, v) : null, outTag = s.out ? tagDe(L, dn, s.out, v) : null;
    steps.push({ d: dn, in: s.in, out: s.out, v, inTag, outTag, vers: nx ? nomNoeud(nx.node) : '' });
  });
  return { v, to, path: p };
}
// trajet complet (aller seulement) d'un poste vers une adresse
function trajet(L, h, dst) {
  const steps = [], src = 'H:' + h; let e = epInfo(L, src), at = src, saut = 0;
  if (e.ip == null) return { ok: false, steps, why: L.D[h].ip === 'dhcp' ? `${h} n'a pas reçu d'adresse : aucun serveur DHCP ne lui a répondu` : `${h} n'a pas d'adresse`, r: 'route' };
  if (e.ip === dst) return { ok: true, steps, self: true };
  let nh = sameNet(dst, e.ip, e.mask) ? dst : e.gw; steps.push({ k: 'dep', d: h, direct: nh === dst, gw: e.gw });
  if (nh == null) return { ok: false, steps, r: 'route', why: `${n2ip(dst)} est dans un autre réseau, et ${h} n'a pas de passerelle` };
  while (saut++ < 6) {
    const t = troncon(L, at, nh, steps); if (!t.to) return { ok: false, steps, why: t.why, v: t.v, r: saut === 1 ? 'arp' : 'perdu', gw: nh !== dst };
    const f = epInfo(L, t.to); if (f.ip === dst) { steps.push({ k: 'arr', d: f.dev, v: t.v }); return { ok: true, steps, to: t.to }; }
    const d = L.D[f.dev]; if (d.kind === 'host') return { ok: false, steps, r: 'perdu', why: `${f.dev} n'est pas un routeur` };
    if (!routing(d)) return { ok: false, steps, r: 'perdu', why: `${f.dev} ne route pas entre les VLAN : ip routing n'est pas actif` };
    const ifs = l3ifs(L, f.dev), own = ifs.find(x => x.ip === dst); if (own) { steps.push({ k: 'arr', d: f.dev, v: own.v }); return { ok: true, steps, to: own.node }; }
    let x = ifs.find(z => sameNet(dst, z.ip, z.mask)); nh = dst;
    if (!x) { const r = (d.routes || []).filter(z => sameNet(dst, z.net, z.mask)).sort((a, b) => lenOf(b.mask) - lenOf(a.mask))[0]; if (r) { nh = r.nh; x = ifs.find(z => sameNet(nh, z.ip, z.mask)); } }
    if (!x) { steps.push({ k: 'rt', d: f.dev, v: t.v, vers: null }); return { ok: false, steps, r: 'distant', by: f.ip, why: `${f.dev} n'a pas d'interface active ni de route vers ${n2ip(dst)}` }; }
    steps.push({ k: 'rt', d: f.dev, v: t.v, vers: x.v, ifn: x.ifn }); at = x.node;
  }
  return { ok: false, steps, r: 'perdu', why: 'le paquet tourne en rond' };
}
// ping complet depuis un poste : aller, puis retour
function pingPoste(L, h, dst) {
  const a = trajet(L, h, dst); if (!a.ok || a.self) return a; const me = epInfo(L, 'H:' + h), [k, dn] = a.to.split(':');
  if (k !== 'H') { const p = ping(L, dn, me.ip); return p.ok ? a : Object.assign(a, { ok: false, r: 'retour', why: `la réponse de ${dn} ne trouve pas le chemin du retour` }); }
  const b = trajet(L, dn, me.ip); if (b.ok) { a.retour = b; return a; }
  return Object.assign(a, { ok: false, r: 'retour', retour: b, why: `l'aller est bon, mais la réponse se perd : ${b.why}` });
}

// ================================================================ maquette : recette, plan, copies
const cible = (L, t) => { const d = L.D[t]; if (d && d.kind === 'host') return epInfo(L, 'H:' + t).ip; return ip2n(t); };
function lancerTest(L, k) {
  const t = L.M.tests[k]; if (!t) return null; const ip = cible(L, t.vers), r = ip == null ? { ok: false, why: `${t.vers} n'a pas d'adresse` } : pingPoste(L, t.de, ip);
  t.res = r.ok ? 'passe' : 'bloque'; t.why = r.ok ? '' : r.why || ''; t.h = hms(L); t.sig = signature(L); ev(L, 'test', { de: t.de, vers: t.vers, res: t.res }); return t;
}
// empreinte des réglages : un test fait avant un changement n'est plus valable
const signature = L => hash(JSON.stringify(L.links) + Object.values(L.D).map(d => d.ifs ? runText(L, d.name) + JSON.stringify(d.vlans) : d.ip + '|' + d.gw).join('')).toString(36);
const testOk = (L, t) => !!t.res && t.res === t.att && t.sig === signature(L);
const recetteOk = L => L.M.tests.length > 0 && L.M.tests.every(t => testOk(L, t));
function copier(L, dn) { const c = { d: dn, h: hms(L), txt: runText(L, dn) }; L.M.copies = L.M.copies.filter(x => x.d !== dn).concat(c); ev(L, 'copie', { d: dn }); return c; }
const copieOk = (L, dn) => L.M.copies.some(c => c.d === dn && c.txt === runText(L, dn));
// écarts entre le plan de brassage écrit et le switch réel
function ecarts(L) {
  const out = [];
  for (const [k, x] of Object.entries(L.M.ports)) { const [dn, p] = k.split('|'), d = L.D[dn]; if (!d || !d.ifs || !d.ifs[p]) continue; const i = d.ifs[p], lk = linkOf(L, dn, p), reel = i.shut ? 'éteint' : i.mode === 'trunk' ? 'trunk' : String(i.acc), nom = lk ? lk.peer.d : '';
    if (x.v !== reel) out.push({ k, dn, p, quoi: 'vlan', plan: x.v, reel }); else if ((x.app || '') !== nom && x.v !== 'éteint') out.push({ k, dn, p, quoi: 'appareil', plan: x.app || 'rien', reel: nom || 'rien' }); }
  return out;
}

// ================================================================ lecture de l'état pour les objectifs
const api = {
  D: (L, n) => L.D[n], port: (L, dn, ifn) => L.D[dn].ifs[ifn],
  vlan: (L, dn, v) => L.D[dn].vlans[v] || null,
  nomme: (L, dn, v, n) => { const x = L.D[dn].vlans[v]; return !!x && x.name.toUpperCase() === n; },
  acces: (L, dn, ifs, v) => ifs.every(n => { const i = L.D[dn].ifs[n]; return i.mode === 'access' && i.acc === v && !i.shut; }),
  oper: (L, dn, ifn) => { const o = L.c.O[PK(dn, logical(L, dn, ifn))]; return o && o.up ? o.mode : null; },
  trunk: (L, dn, ifn, al, nat) => { const i = L.D[dn].ifs[ifn]; return api.oper(L, dn, ifn) === 'trunk' && i.mode === 'trunk' && (!al || (!!i.allowed && fmtVlans(i.allowed) === al)) && (nat == null || i.native === nat); },
  fwd: (L, dn, ifn, v) => vfwd(L, dn, logical(L, dn, ifn), v),
  natif: L => L.c.native.length, storm: L => Object.keys(L.c.storm).map(Number),
  rootOf: (L, dn, v) => { const t = L.c.stp[dn]['v' + v]; if (!t) return null; const m = bidMac(t.root), r = devs(L, 'sw').find(x => x.mac === m); return r ? r.name : null; },
  role: (L, dn, ifn, v) => vstate(L, dn, logical(L, dn, ifn), v), po: (L, dn, po) => L.c.po[PK(dn, po)] || null, err: (L, dn, ifn) => L.D[dn].ifs[ifn].err,
  lease: (L, h) => { const l = L.c.lease[h]; return l ? { ip: n2ip(l.ip), srv: l.srv, relais: l.relais } : null; },
  ipDe: (L, h) => { const e = epInfo(L, 'H:' + h); return e.ip == null ? null : n2ip(e.ip); },
  ping: (L, dn, ip) => !!ping(L, dn, ip2n(ip)).ok, reach: (L, a, b) => reach(L, a, b), passe: (L, h, ip) => !!pingPoste(L, h, ip2n(ip)).ok,
  ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))), pinged: (L, d, ip) => L.ev.some(e => e.k === 'ping' && e.d === d && e.dst === ip && e.ok),
  bloque: (L, d, ip) => L.ev.some(e => e.k === 'ping' && e.d === d && e.dst === ip && !e.ok),
  svi: (L, dn, v, ip) => { const i = L.D[dn].ifs['Vl' + v]; return !!i && !!L.c.svi[PK(dn, 'Vl' + v)] && (!ip || (i.ip != null && n2ip(i.ip) + '/' + lenOf(i.mask) === ip)); },
  sub: (L, r, ifn, v, ip) => { const i = L.D[r].ifs[ifn]; return !!i && !!i.encap && i.encap.v === v && i.ip != null && n2ip(i.ip) + '/' + lenOf(i.mask) === ip && rtUp(L, r, ifn); },
  saved: (L, ...n) => n.every(x => isSaved(L, x)), hostVlan: (L, h) => hostVlan(L, h),
  ssh: (L, dn) => X.sshPret(L, dn), cable: (L, d, p) => { const k = linkOf(L, d, p); return k ? k.peer : null; }, recette: recetteOk, copie: copieOk, ip2n, n2ip,
};

const X = G.BVL = { HW, two, clk, hms, dstr, stamp, ip2n, n2ip, lenOf, maskOf, isMask, sameNet, hash, macHex, macDot, macWin, isMac, parseVlans, fmtVlans, ALLV, normIf, longIf, cdpIf, ifSort, isFiber, speedOf,
  mkPort, ifMac, ev, emit, createLab, snapshot, restore, saveCfg, isSaved, reboot, brancher, debrancher, reglerPoste, portsDe, devs, PK, linkOf, adminUp, logical, physOf, bwOf, cfgOf, vlanOk, vstate, vfwd, lpsOf, ERRC, portNum, bidPrio, bidMac,
  pad4, rtUp, vgraph, path, epInfo, hostVlan, l2, l3ifs, routing, routeFrom, fwdFrom, ping, reach, compute, tick, trajet, pingPoste, porteurs, nomNoeud, vname, cible, lancerTest, testOk, recetteOk, copier, copieOk, ecarts, signature, api };
})(typeof window !== 'undefined' ? window : globalThis);

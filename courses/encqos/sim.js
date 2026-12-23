/* Uptime — cours ENCQOS : modèle du lien siège ⇄ entrepôt d'Aurora (contrat opérateur à 20 Mbit/s) et CLI IOS XE.
   sim.js est pur (aucun DOM) : deux routeurs ISR 4000, deux Catalyst 9300, des flux applicatifs, NBAR2, et un modèle
   de files (LLQ, CBWFQ, fair-queue, WRED par DSCP, police à deux ou trois couleurs, shape hiérarchique avec Bc et Tc)
   qui calcule débit, rejets, délai, gigue et MOS estimé (modèle E, UIT-T G.107). Moteur dérivé de courses/qos.
   La CLI (modes, « ? », complétion, show policy-map interface…) est en fin de fichier. Namespace : G.EQOS. */
(function (G) {
'use strict';

// ================================================================ DSCP, PHB, codecs
const DSCPN = { default: 0, cs1: 8, af11: 10, af12: 12, af13: 14, cs2: 16, af21: 18, af22: 20, af23: 22, cs3: 24, af31: 26, af32: 28, af33: 30,
  cs4: 32, af41: 34, af42: 36, af43: 38, cs5: 40, ef: 46, cs6: 48, cs7: 56 };
const DSCPV = Object.fromEntries(Object.entries(DSCPN).map(([k, v]) => [v, k]));
const dscpName = n => DSCPV[n] || String(n);
// valeur DSCP depuis un mot IOS (nom ou 0-63) ; null si invalide
function dscpParse(w) {
  if (w == null) return null; const s = String(w).toLowerCase();
  if (Object.prototype.hasOwnProperty.call(DSCPN, s)) return DSCPN[s];
  if (/^\d+$/.test(s) && +s <= 63) return +s;
  return null;
}
// codecs : débit utile, intervalle de paquetisation, facteurs du modèle E (Ie, Bpl avec masquage de pertes)
const CODEC = {
  g711: { label: 'G.711', kbps: 64, ptime: 20, ie: 0, bpl: 25.1, max: 4.34, ip: 80, eth: 87.2 },
  g722: { label: 'G.722', kbps: 64, ptime: 20, ie: 0, bpl: 25.1, max: 4.34, ip: 80, eth: 87.2 },
  g729: { label: 'G.729', kbps: 8, ptime: 20, ie: 11, bpl: 19, max: 4.06, ip: 24, eth: 31.2 },
};
// débit par appel (kbit/s) selon codec, ptime et en-têtes de couche 2 (octets) — utilisé aussi par les mini-jeux
function callBw(codec, ptime = 20, l2 = 18) {
  const c = CODEC[codec] || CODEC.g711; const pay = c.kbps * 1000 / 8 * ptime / 1000; const pps = 1000 / ptime;
  return Math.round((pay + 40 + l2) * 8 * pps / 100) / 10;
}

// ================================================================ matériel et adressage
const prop = 8; // propagation siège ⇄ entrepôt (ms, aller simple)
const RT = {
  'rt-siege': { plat: 'isr', model: 'ISR4331/K9', hw: 'ISR4331-3x1GE', ver: '17.12.04', site: 'siege', mac: '7c21.0e5a.3c1',
    ifs: { 'GigabitEthernet0/0/0': { role: 'wan', ip: '172.16.9.1/30', desc: 'Operateur - contrat 20M vers rt-log' },
      'GigabitEthernet0/0/1': { role: 'lan', ip: '10.10.0.1/24', desc: 'sw-siege Gi1/0/48' },
      'GigabitEthernet0/0/2': { role: 'none', shut: true } } },
  'rt-log': { plat: 'isr', model: 'ISR4321/K9', hw: 'ISR4321-2x1GE', ver: '17.12.04', site: 'log', mac: '7c21.0e77.8a0',
    ifs: { 'GigabitEthernet0/0/0': { role: 'wan', ip: '172.16.9.2/30', desc: 'Operateur - contrat 20M vers rt-siege' },
      'GigabitEthernet0/0/1': { role: 'lan', ip: '10.60.0.1/24', desc: 'sw-log01 Gi1/0/48' },
      'GigabitEthernet0/0/2': { role: 'guest', ip: '10.60.80.1/24', desc: 'Wi-Fi des transporteurs' } } },
};
const SW = {
  'sw-siege': { plat: 'c9300', model: 'C9300-48P', ver: '17.12.04', site: 'siege', up: 48, rt: 'rt-siege',
    ports: { 1: 'phone', 2: 'phone', 3: 'phone', 4: 'phone', 14: 'pc:adm-ql01', 22: 'visio', 40: 'server:srv-ipbx', 41: 'server:srv-erp', 42: 'server:srv-bkp01', 43: 'server:srv-media', 47: 'fw:fw01' } },
  'sw-log01': { plat: 'c9300', model: 'C9300-48P', ver: '17.12.04', site: 'log', up: 48, rt: 'rt-log',
    ports: { 1: 'phone', 2: 'phone', 3: 'phone', 4: 'phone', 10: 'camera', 20: 'server:srv-wms01', 22: 'visio', 31: 'server:srv-bkp03' } },
};

// ================================================================ flux applicatifs
// dir : routeur dont l'interface WAN émet le flux. kbps : débit offert (flux inélastiques, couche 2).
// el : flux TCP élastique (nf connexions, cap = plafond applicatif en kbit/s, null = « prend tout »).
// tgt : débit attendu par le métier (kbit/s), affiché par la topologie ; mx : perte tolérée
const FLOWS = {
  V1: { n: 'Voix', app: 'voix', dir: 'rt-siege', proto: 'udp', src: '10.10.110.21', sp: 16404, dst: '10.60.50.31', dp: 18210, dscp: 46, cos: 5, codec: 'g711', calls: 6, sw: 'sw-siege', ports: [1, 4], kind: 'phone' },
  S1: { n: 'Signalisation', app: 'sig', dir: 'rt-siege', proto: 'tcp', src: '10.10.20.40', sp: 5060, dst: '10.60.50.31', dp: 5060, dscp: 24, cos: 3, kbps: 24, mx: 0.01, sw: 'sw-siege', ports: [40, 40], kind: 'server' },
  VI1: { n: 'Visio', app: 'visio', dir: 'rt-siege', proto: 'udp', src: '10.10.10.60', sp: 50020, dst: '10.60.10.60', dp: 50020, dscp: 34, cos: 4, kbps: 2500, mx: 0.01, sw: 'sw-siege', ports: [22, 22], kind: 'visio' },
  M1: { n: 'ERP', app: 'erp', dir: 'rt-siege', proto: 'tcp', src: '10.10.20.25', sp: 443, dst: '10.60.60.21', dp: 51544, dscp: 0, el: true, cap: 4000, tgt: 3800, nf: 12, sw: 'sw-siege', ports: [41, 41], kind: 'server' },
  K1: { n: 'Catalogue', app: 'cat', dir: 'rt-siege', proto: 'tcp', src: '10.10.20.26', sp: 873, dst: '10.60.60.21', dp: 52200, dscp: 0, el: true, cap: null, tgt: 1000, nf: 8, sw: 'sw-siege', ports: [43, 43], kind: 'server' },
  B1: { n: 'Sauvegarde', app: 'bkp', dir: 'rt-siege', proto: 'tcp', src: '10.10.20.30', sp: 49822, dst: '10.60.60.31', dp: 2500, dscp: 0, el: true, cap: null, tgt: 250, nf: 4, sw: 'sw-siege', ports: [42, 42], kind: 'server' },
  N1: { n: 'Navigation', app: 'nav', dir: 'rt-siege', proto: 'tcp', src: '203.0.113.80', sp: 443, dst: '10.60.60.45', dp: 52114, dscp: 0, el: true, cap: 6000, tgt: 2000, nf: 20, sw: 'sw-siege', ports: [47, 47], kind: 'fw' },
  Y1: { n: 'YouTube', app: 'video', dir: 'rt-siege', proto: 'tcp', src: '203.0.113.90', sp: 443, dst: '10.60.60.46', dp: 52991, dscp: 0, el: true, cap: 12000, tgt: 0, nf: 10, sw: 'sw-siege', ports: [47, 47], kind: 'fw' },
  V2: { n: 'Voix', app: 'voix', dir: 'rt-log', proto: 'udp', src: '10.60.50.31', sp: 18210, dst: '10.10.110.21', dp: 16404, dscp: 46, cos: 5, codec: 'g711', calls: 6, sw: 'sw-log01', ports: [1, 4], kind: 'phone' },
  S2: { n: 'Signalisation', app: 'sig', dir: 'rt-log', proto: 'udp', src: '10.60.50.31', sp: 5060, dst: '10.10.20.40', dp: 5060, dscp: 24, cos: 3, kbps: 24, mx: 0.01, sw: 'sw-log01', ports: [1, 4], kind: 'phone' },
  VI2: { n: 'Visio', app: 'visio', dir: 'rt-log', proto: 'udp', src: '10.60.10.60', sp: 50020, dst: '10.10.10.60', dp: 50020, dscp: 34, cos: 4, kbps: 2500, mx: 0.01, sw: 'sw-log01', ports: [22, 22], kind: 'visio' },
  M2: { n: 'Expéditions', app: 'erp', dir: 'rt-log', proto: 'tcp', src: '10.60.60.21', sp: 51544, dst: '10.10.20.25', dp: 443, dscp: 0, el: true, cap: 1500, tgt: 1400, nf: 12, sw: 'sw-log01', ports: [20, 20], kind: 'server' },
  C2: { n: 'Caméras', app: 'cam', dir: 'rt-log', proto: 'udp', src: '10.60.70.22', sp: 6970, dst: '10.10.20.50', dp: 6970, dscp: 46, cos: 0, kbps: 6000, mx: 0.01, sw: 'sw-log01', ports: [10, 10], kind: 'camera' },
  G2: { n: 'Transporteurs', app: 'guest', dir: 'rt-log', proto: 'tcp', src: '10.60.80.77', sp: 50112, dst: '198.51.100.10', dp: 443, dscp: 0, el: true, cap: null, tgt: 1000, nf: 30, ing: 'GigabitEthernet0/0/2' },
  B2: { n: 'Sauvegarde', app: 'bkp', dir: 'rt-log', proto: 'tcp', src: '10.60.60.31', sp: 2500, dst: '10.10.20.30', dp: 49822, dscp: 0, el: true, cap: null, tgt: 250, nf: 4, sw: 'sw-log01', ports: [31, 31], kind: 'server' },
};
// ce que NBAR2 reconnaît dans chaque flux : protocole le plus précis d'abord, puis deux attributs
const NB = {
  voix: { p: ['rtp-audio', 'rtp', 'rtp audio'], tc: 'voip-telephony', br: 'business-relevant' },
  sig: { p: ['sip'], tc: 'signaling', br: 'business-relevant' },
  visio: { p: ['ms-teams-video', 'ms-teams'], tc: 'multimedia-conferencing', br: 'business-relevant' },
  erp: { p: ['ssl'], tc: 'transactional-data', br: 'default' },
  nav: { p: ['ssl'], tc: 'transactional-data', br: 'default' },
  guest: { p: ['ssl'], tc: 'transactional-data', br: 'default' },
  video: { p: ['youtube'], tc: 'multimedia-streaming', br: 'business-irrelevant' },
  cat: { p: ['rsync'], tc: 'bulk-data', br: 'business-relevant' },
  cam: { p: ['rtsp'], tc: 'broadcast-video', br: 'default' },
  bkp: { p: [], tc: null, br: null }, probe: { p: [], tc: null, br: null },
};
const NBARP = ['rtp', 'rtp-audio', 'rtp-video', 'sip', 'ssl', 'http', 'ms-teams', 'ms-teams-video', 'ms-teams-audio', 'dns', 'ntp', 'snmp', 'ssh', 'citrix', 'bittorrent', 'youtube', 'netflix', 'rtsp', 'rsync', 'webex-meeting', 'ftp', 'icmp'];
const ATTR = {
  'business-relevance': ['business-irrelevant', 'business-relevant', 'default'],
  'traffic-class': ['broadcast-video', 'bulk-data', 'multimedia-conferencing', 'multimedia-streaming', 'network-control', 'ops-admin-mgmt', 'real-time-interactive', 'signaling', 'transactional-data', 'voip-telephony'],
};
const flowKbps = f => f.el ? 0 : f.app === 'voix' ? f.calls * callBw(f.codec) : f.kbps;

// ================================================================ adresses
const ip2n = s => { const m = String(s).match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/); if (!m) return null; const p = m.slice(1).map(Number); if (p.some(x => x > 255)) return null; return ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3]; };
const n2ip = n => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
const len2mask = l => l === 0 ? 0 : (0xffffffff << (32 - l)) >>> 0;
const mask2len = m => { let n = ip2n(m); if (n == null) return null; let l = 0; while (n & 0x80000000) { l++; n = (n << 1) >>> 0; } return l; };

// ================================================================ interfaces (noms longs / courts)
function normIf(t) {
  if (!t) return null; const s = String(t).replace(/\s+/g, '');
  const m = s.match(/^(g|gi|gig|giga|gigabit|gigabitethernet|te|ten|tengigabitethernet|lo|loopback|vlan|vl)(\d+(?:\/\d+){0,2})$/i);
  if (!m) return null; const k = m[1].toLowerCase();
  const base = k.startsWith('te') ? 'TenGigabitEthernet' : k.startsWith('l') ? 'Loopback' : k.startsWith('v') ? 'Vlan' : 'GigabitEthernet';
  return base + m[2];
}
const shortIf = n => String(n).replace('GigabitEthernet', 'Gi').replace('TenGigabitEthernet', 'Te');
const cdpIf = n => String(n).replace('GigabitEthernet', 'Gig ');
const swPort = (sw, p) => `GigabitEthernet1/0/${p}`;

// ================================================================ fabrique des équipements
function mkRouter(name) {
  const hw = RT[name]; const ifs = {};
  for (const [k, v] of Object.entries(hw.ifs)) ifs[k] = { role: v.role, ip: v.ip || null, desc: v.desc || '', shut: !!v.shut, speed: 1000000, bw: null, sp: { in: null, out: null }, load: 30 };
  return { kind: 'ios', plat: hw.plat, name, host: name, model: hw.model, ver: hw.ver, site: hw.site, ifs, cmaps: {}, pmaps: {}, acls: {}, log: [], saved: true, att: {} };
}
const VLAN = { phone: 10, pc: 10, visio: 10, server: 20, fw: 20, camera: 70 };
function mkSwitch(name) {
  const hw = SW[name]; const ifs = {};
  for (let p = 1; p <= 48; p++) {
    const role = p === hw.up ? 'uplink' : (hw.ports[p] || 'empty'); const kind = role.split(':')[0];
    ifs[swPort(name, p)] = { role: kind, who: role.split(':')[1] || null, desc: '', shut: false, speed: 1000000, vlan: hw.site === 'log' && kind === 'server' ? 60 : VLAN[kind] || 1,
      vvlan: kind === 'phone' ? (hw.site === 'siege' ? 110 : 50) : null, mode: role === 'uplink' ? 'trunk' : 'access', tdev: false, sp: { in: null, out: null }, load: 300 };
  }
  return { kind: 'ios', plat: hw.plat, name, host: name, model: hw.model, ver: hw.ver, site: hw.site, ifs, cmaps: {}, pmaps: {}, acls: {}, log: [], saved: true, att: {}, sw: true };
}

// ================================================================ création, sérialisation
// spec.net = { devs: [...], ios: { nom: 'config' }, flows: { V1: {calls: 8}, … }, wan: { cir, buf } }
function createLab(spec) {
  const net = spec.net || {};
  const L = { D: {}, R: {}, ev: [], t: 0, seq: 0, F: {}, wan: Object.assign({ cir: 20000000, buf: 250 }, net.wan || {}), quiet: true, c: null };
  for (const n of net.devs || []) { if (RT[n]) L.D[n] = mkRouter(n); else if (SW[n]) L.D[n] = mkSwitch(n); }
  for (const [id, o] of Object.entries(net.flows || {})) if (FLOWS[id]) L.F[id] = Object.assign({ id }, FLOWS[id], o || {});
  for (const [n, cfg] of Object.entries(net.ios || {})) {
    const d = L.D[n]; if (!d) continue;
    const S = iosSession(L, n); S.mode = 'conf'; L.boot = [];
    for (const line of cfg.split('\n')) { const t = line.trim(); if (!t || t === '!') continue; const r = iosExec(S, line, true); if (r.out && !/^Enter/.test(r.out)) L.boot.push(n + ' : ' + line + ' → ' + r.out); }
    d.saved = true;
  }
  for (const d of Object.values(L.D)) { d.log = []; for (const k of Object.keys(d.att)) d.att[k] = 0; }
  L.quiet = false; L.t = 0;
  compute(L);
  for (const r of Object.values(L.R)) r.out.length = 0;
  L.ev = [];
  return L;
}
function snapshot(L) { return JSON.stringify({ v: 1, D: L.D, ev: L.ev, t: L.t, seq: L.seq, F: L.F, wan: L.wan }); }
function restore(spec, snap) {
  const L = createLab(spec);
  let s = snap; if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } }
  if (!s || s.v !== 1 || !s.D) return L;
  L.D = s.D; L.ev = s.ev || []; L.t = s.t || 0; L.seq = s.seq || 0; L.F = s.F || L.F; L.wan = s.wan || L.wan;
  compute(L);
  for (const r of Object.values(L.R)) r.out.length = 0;
  return L;
}
const ev = (L, k, o) => { L.ev.push(Object.assign({ k, t: L.t }, o)); if (L.ev.length > 300) L.ev.splice(0, L.ev.length - 300); };
function emit(L, dn, line) {
  const d = L.D[dn]; if (!d) return;
  d.log.push(line); if (d.log.length > 200) d.log.splice(0, d.log.length - 200);
  if (!L.quiet && L.R[dn]) L.R[dn].out.push(line);
}
function tick(L, dt) { L.t += Math.max(0, Math.min(dt, 5000)) / 1000; return false; }
const two = n => String(n).padStart(2, '0');
// horloge simulée : mardi 9 mars 2027, 10 h 20, heure de Paris (CET)
function clk(L) { const s = Math.floor(37200 + L.t); return { h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60 }; }
const stamp = L => { const c = clk(L); return `*Mar  9 ${two(c.h)}:${two(c.m)}:${two(c.s)}.${String((L.seq * 137) % 1000).padStart(3, '0')}`; };

// ================================================================ ACL et class-maps : correspondance d'un flux
function aclAddrMatch(a, ip) {
  if (!a || a.any) return true; const n = ip2n(ip); if (n == null) return false;
  const w = a.w >>> 0; return ((n & ~w) >>> 0) === ((a.n & ~w) >>> 0);
}
function aclPortMatch(p, port) {
  if (!p) return true; if (port == null) return false;
  if (p.op === 'eq') return p.v.includes(port); if (p.op === 'neq') return !p.v.includes(port);
  if (p.op === 'gt') return port > p.v[0]; if (p.op === 'lt') return port < p.v[0];
  if (p.op === 'range') return port >= p.v[0] && port <= p.v[1]; return false;
}
function aclEval(acl, f, dscp) {
  if (!acl) return false;
  for (const r of acl.rules) {
    if (r.remark) continue;
    if (r.proto !== 'ip' && r.proto !== f.proto) continue;
    if (!aclAddrMatch(r.src, f.src) || !aclAddrMatch(r.dst, f.dst)) continue;
    if (!aclPortMatch(r.sport, f.sp) || !aclPortMatch(r.dport, f.dp)) continue;
    if (r.dscp != null && r.dscp !== dscp) continue;
    return r.act === 'permit';
  }
  return false;
}
// un critère « match » d'une class-map ; x.qg : qos-group posé en entrée (étiquette interne au routeur)
function matchOne(d, m, f, dscp, x, depth) {
  if (m.t === 'any') return true;
  if (m.t === 'dscp') return m.v.includes(dscp);
  if (m.t === 'prec') return m.v.includes(dscp >> 3);
  if (m.t === 'acl') return aclEval(d.acls[m.v], f, dscp);
  if (m.t === 'proto') return (NB[f.app] || NB.probe).p.includes(m.v);
  if (m.t === 'attr') { const n = NB[f.app] || NB.probe; return (m.k === 'traffic-class' ? n.tc : n.br) === m.v; }
  if (m.t === 'cos') return !!d.sw && m.v.includes(f.cos || 0); // la CoS n'existe que dans une trame étiquetée 802.1Q
  if (m.t === 'qg') return !!x && x.qg === m.v;
  if (m.t === 'cmap') return depth < 4 && cmapMatch(d, m.v, f, dscp, x, depth + 1);
  return false;
}
function cmapMatch(d, name, f, dscp, x, depth = 0) {
  if (name === 'class-default') return true;
  const cm = d.cmaps[name]; if (!cm || !cm.m.length) return false;
  const r = cm.m.map(m => m.neg ? !matchOne(d, m, f, dscp, x, depth) : matchOne(d, m, f, dscp, x, depth));
  return cm.any ? r.some(Boolean) : r.every(Boolean);
}
function polClasses(pm) {
  const l = pm.cls.slice(); if (!l.find(c => c.name === 'class-default')) l.push(mkPolClass('class-default')); return l;
}
function mkPolClass(name) { return { name, prio: null, bw: null, bwr: null, fq: false, wred: null, ql: null, qb: null, police: null, set: null, setK: 'dscp', setCos: null, setQg: null, shape: null, child: null }; }
const isQueuing = c => !!(c.prio || c.bw || c.bwr || c.fq || c.wred || c.ql || c.qb || c.shape || c.child);
function polHasQueuing(d, name) { const pm = d.pmaps[name]; return !!pm && polClasses(pm).some(isQueuing); }
// première classe qui reconnaît le flux, dans l'ordre de la policy-map
const firstClass = (d, pm, f, dscp, x) => polClasses(pm).find(c => cmapMatch(d, c.name, f, dscp, x));
function applySet(cl, it) { if (!cl) return; if (cl.set != null) it.d = cl.set; if (cl.setQg != null) it.qg = cl.setQg; }

// ================================================================ marquage d'un flux sur son port d'accès
// Catalyst 9000 : le DSCP reçu est conservé par défaut ; « trust device cisco-phone » le remet à 0 sans téléphone détecté
function trustAt(L, sw, port, f, dscp) {
  const d = L.D[sw]; if (!d) return dscp;
  const i = d.ifs[swPort(sw, port)]; if (!i) return dscp;
  if (i.tdev && i.role !== 'phone') dscp = 0;
  if (i.sp.in && d.pmaps[i.sp.in]) { const cl = firstClass(d, d.pmaps[i.sp.in], f, dscp); if (cl && cl.set != null) dscp = cl.set; }
  return dscp;
}
function trustFlow(L, f, dscp) {
  if (!f.sw) return dscp;
  let out = dscp;
  for (let p = f.ports[0]; p <= f.ports[1]; p++) { const v = trustAt(L, f.sw, p, f, dscp); if (v !== dscp) out = v; }
  return out;
}

// ================================================================ modèle de files d'attente
const MSS = 1460, PKT = 1500;
const ser = C => PKT * 8 / C * 1000;                       // sérialisation d'un paquet de 1500 octets (ms)
const qlDefault = r => Math.max(64, Math.round(r * 0.05 / (PKT * 8)));  // IOS-XE : 50 ms au débit de la classe
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// taux de perte qui ramène une connexion TCP Reno/CUBIC au débit thr (formule de Mathis) ; rtt en ms
const mathis = (rttMs, thr) => thr <= 0 ? 0.2 : clamp(Math.pow(1.22 * MSS * 8 / ((rttMs / 1000) * thr), 2), 0.00005, 0.1);
// partage pondéré avec demandes (remplissage par niveau)
function waterfill(cls, R) {
  let rem = R; cls.forEach(c => { c.a = Math.min(c.d, c.g || 0); rem -= c.a; });
  if (rem < 0) { const tot = cls.reduce((s, c) => s + c.a, 0) || 1; cls.forEach(c => { c.a = c.a * R / tot; }); return; }
  let act = cls.filter(c => c.a < c.d && c.w > 0);
  for (let k = 0; k < 40 && rem > 1 && act.length; k++) {
    const W = act.reduce((s, c) => s + c.w, 0); let used = 0; const sat = [];
    act.forEach(c => { const give = rem * c.w / W; const need = c.d - c.a; if (need <= give) { c.a = c.d; used += need; sat.push(c); } });
    if (!sat.length) { act.forEach(c => { c.a += rem * c.w / W; }); rem = 0; break; }
    rem -= used; act = act.filter(c => !sat.includes(c));
  }
}
const itemDemand = it => it.el ? (it.ecap == null ? Infinity : it.ecap) : it.kin;
// partage d'un débit entre flux TCP élastiques (poids = nombre de connexions)
function shareElastic(els, avail) {
  const cls = els.map(it => ({ it, d: it.ecap == null ? Infinity : it.ecap, g: 0, w: it.nf || 1 }));
  waterfill(cls, Math.max(0, avail)); cls.forEach(c => { c.it.thrR = c.a; });
}
// file d'une classe (ou FIFO d'interface) : délai, gigue et pertes pour un débit alloué a
function classQueue(items, a, cl, C) {
  const inel = items.filter(it => !it.el), els = items.filter(it => it.el);
  const I = inel.reduce((s, it) => s + it.kin, 0), E = els.reduce((s, it) => s + itemDemand(it), 0), D = I + E;
  const ql = cl && cl.ql || qlDefault(a || C);
  const res = { ql, a, D, depth: 0, backlog: false };
  if (a <= 0) {
    items.forEach(it => { it.lossR = 1; it.qR = 0; it.jR = 0; it.thrR = 0; it.pR = 0.2; });
    res.light = { q: 0, j: 0, loss: 1 }; res.depth = ql; return res;
  }
  if (D <= a * 0.97) {
    const u = D / a, q = ser(C) * (1 + 2 * u * u) + 0.2;
    items.forEach(it => { it.qR = q; it.jR = q * 0.5; it.lossR = it.lossPol || 0; it.pR = 0; if (it.el) it.thrR = it.ecap; });
    res.light = { q, j: q * 0.5, loss: 0 }; return res;
  }
  res.backlog = true;
  if (cl && cl.fq) {
    // fair-queue : partage max-min entre flux, les petits flux sont servis sans attendre derrière les gros
    const sub = [];
    inel.forEach(it => { const n = it.calls || 1; for (let k = 0; k < n; k++) sub.push({ it, d: it.kin / n, g: 0, w: 1 }); });
    els.forEach(it => { const n = it.nf || 1; for (let k = 0; k < n; k++) sub.push({ it, d: it.ecap == null ? Infinity : it.ecap / n, g: 0, w: 1 }); });
    waterfill(sub, a);
    const n = sub.length, qL = Math.min(12, n * PKT * 8 / a * 1000 * 0.25) + ser(C), qE = Math.min(600, ql * 0.6 * PKT * 8 / a * 1000);
    inel.forEach(it => { const got = sub.filter(s => s.it === it).reduce((s, x) => s + x.a, 0); const ls = it.kin > 0 ? clamp(1 - got / it.kin, 0, 1) : 0;
      it.lossR = 1 - (1 - ls) * (1 - (it.lossPol || 0)); it.qR = ls > 0.001 ? qE : qL; it.jR = ls > 0.001 ? qE * 0.4 : qL * 0.6; it.pR = 0; });
    els.forEach(it => { it.thrR = sub.filter(s => s.it === it).reduce((s, x) => s + x.a, 0);
      if (it.ecap != null && it.thrR >= it.ecap * 0.995) { it.qR = qL; it.jR = qL * 0.6; it.pR = 0; it.lossR = 0; return; }
      it.qR = qE; it.jR = qE * 0.4; const pf = it.thrR / (it.nf || 1); it.pR = mathis(2 * prop + qE, pf); it.lossR = it.pR; });
    res.light = { q: qL, j: qL * 0.6, loss: 0 }; res.depth = Math.round(ql * 0.6); return res;
  }
  if (cl && cl.wred) return wredQueue(items, a, cl, ql, res);
  const qpk = ql * 0.9;
  const q = Math.min(2000, qpk * PKT * 8 / a * 1000), j = q * 0.45;
  res.depth = Math.round(qpk);
  if (I >= a) {
    const ls = 1 - a / I;
    inel.forEach(it => { it.lossR = 1 - (1 - ls) * (1 - (it.lossPol || 0)); it.qR = q; it.jR = j; it.pR = 0; });
    els.forEach(it => { it.thrR = 0; it.qR = q; it.jR = j; it.pR = 0.2; it.lossR = 0.2; });
    res.light = { q, j, loss: ls }; return res;
  }
  shareElastic(els, a - I);
  let pmax = 0;
  const unc = els.filter(it => !(it.ecap != null && it.thrR >= it.ecap * 0.995));
  unc.forEach(it => { const pf = it.thrR / (it.nf || 1); it.pR = mathis(2 * prop + q, pf); pmax = Math.max(pmax, it.pR); });
  els.forEach(it => { if (!unc.includes(it)) it.pR = pmax; it.lossR = it.pR; it.qR = q; it.jR = j; });
  const li = els.length ? Math.min(0.08, pmax * 4 + 0.015) : 0;
  inel.forEach(it => { it.lossR = 1 - (1 - li) * (1 - (it.lossPol || 0)); it.qR = q; it.jR = j; it.pR = 0; });
  res.light = { q, j, loss: li }; return res;
}
// ---------------------------------------------------------------- WRED : seuils et point d'équilibre
// Seuils par défaut, en fraction du seuil maximal : échelle d'IOS XE par seizièmes (AF21 28/32, AF22 24/32, AF23 20/32, défaut 16/32).
// Le seuil maximal par défaut est pris à la moitié de la file.
function wredMinRatio(kind, v) {
  if (kind === 'precedence') return 0.5 + v / 16;
  if (v === 46) return 0.9375; if (v && v % 8 === 0) return 0.5 + v / 128;
  const af = v >= 10 && v <= 38 && v % 2 === 0 && v % 8; return af ? 1 - 0.125 * (af / 2) : 0.5;
}
function wredTh(cl, dscp, ql) {
  const k = cl.wred === 'dscp' ? dscp : dscp >> 3; const c = cl.wt && cl.wt[k];
  if (c) return { k, min: c[0], max: c[1], mpd: c[2] || 10 };
  const max = Math.max(2, Math.round(ql / 2)); return { k, min: Math.max(1, Math.round(max * wredMinRatio(cl.wred, k))), max, mpd: 10 };
}
const wredP = (th, q) => q < th.min ? 0 : q >= th.max ? 1 : (q - th.min) / Math.max(1, th.max - th.min) / th.mpd;
// profondeur moyenne q (paquets) où le débit accepté égale le débit a de la classe
function wredQueue(items, a, cl, ql, res) {
  const pit = (it, q) => { const p0 = wredP(wredTh(cl, it.d, ql), q); if (!it.remark) return p0; return p0 * (1 - it.remark.frac) + it.remark.frac * wredP(wredTh(cl, it.remark.to, ql), q); };
  const dly = q => q * PKT * 8 / a * 1000;
  const rate = (it, q) => { const p = pit(it, q); if (p >= 1) return 0; if (!it.el) return it.kin * (1 - p); const cap = itemDemand(it); return p <= 0 ? cap : Math.min(cap, (it.nf || 1) * 1.22 * MSS * 8 / ((2 * prop + dly(q)) / 1000 * Math.sqrt(p))); };
  const sum = q => items.reduce((s, it) => s + rate(it, q), 0);
  let lo = 0, hi = ql;
  if (sum(hi) > a) lo = hi; else for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (sum(m) > a) lo = m; else hi = m; }
  const q = hi, wait = dly(q);
  // flux dont le seuil maximal est atteint juste ici : ils se partagent ce que les autres laissent, le reste est jeté
  const edge = items.filter(it => pit(it, hi) >= 1 && pit(it, Math.max(0, hi - 0.01)) < 1);
  const rest = items.filter(it => !edge.includes(it)); const used = rest.reduce((s, it) => s + rate(it, hi), 0);
  const over = used > a ? a / used : 1; let left = Math.max(0, a - used * over);
  const share = edge.map(it => ({ it, d: itemDemand(it), g: 0, w: it.nf || 1 })); waterfill(share, left);
  for (const it of items) {
    const sh = share.find(s => s.it === it); const r = sh ? sh.a : rate(it, hi) * over;
    it.qR = wait; it.jR = wait * 0.35; it.tail = !!sh || pit(it, hi) >= 1;
    if (it.el) { it.thrR = r; it.pR = r <= 0 ? 0.2 : sh ? mathis(2 * prop + wait, r / (it.nf || 1)) : pit(it, hi); it.lossR = it.pR; }
    else { const ls = it.kin > 0 ? 1 - r / it.kin : 0; it.lossR = 1 - (1 - ls) * (1 - (it.lossPol || 0)); it.pR = 0; }
  }
  res.depth = Math.round(q); res.light = { q: wait, j: wait * 0.35, loss: wredP(wredTh(cl, 0, ql), q) };
  return res;
}
// ---------------------------------------------------------------- police : une ou deux vitesses, deux ou trois couleurs
const bcOf = (p, P) => p.bc || Math.max(1500, Math.round(P / 32));       // octets ; défaut IOS : 250 ms au CIR
const polRates = (p, C) => { const k = C / 100; const cir = Math.round(p.pct != null ? k * p.pct : p.cir), pir = p.ppct != null ? Math.round(k * p.ppct) : p.pir || null; return { cir, pir, bc: bcOf(p, cir), be: pir ? (p.be || Math.max(1500, Math.round(pir / 32))) : (p.be || (p.violate ? bcOf(p, cir) : 0)) }; };
// débit maximal qui franchit le policer (Infinity si rien n'est jeté)
function passRate(p, R) {
  if (p.conform.a === 'drop') return 0; if (p.exceed.a === 'drop') return R.cir;
  if (p.violate && p.violate.a === 'drop') return R.pir || R.cir * 1.02; return Infinity;
}
// répartition d'un débit offert entre les trois couleurs
function colours(p, R, off) {
  const conf = Math.min(off, R.cir), ex0 = Math.max(0, off - R.cir);
  if (!p.violate) return { conf, exc: ex0, vio: 0 };
  const exc = Math.min(ex0, R.pir ? Math.max(0, R.pir - R.cir) : R.cir * 0.02); return { conf, exc, vio: ex0 - exc };
}
function applyPolice(items, pol, C) {
  const R = polRates(pol, C), pass = passRate(pol, R);
  const I = items.filter(it => !it.el).reduce((s, it) => s + it.kin, 0), els = items.filter(it => it.el), E = els.reduce((s, it) => s + itemDemand(it), 0), D = I + E;
  const st = { R, pass };
  if (pass < Infinity && D > pass) {
    if (I >= pass) { const ls = 1 - pass / I; items.forEach(it => { if (it.el) it.ecap = 0; else { it.lossPol = 1 - (1 - (it.lossPol || 0)) * (1 - ls); it.kin *= (1 - ls); } }); }
    else {
      // TCP face à un policer : le débit utile dépend de la taille du seau (Bc en ms de CIR)
      const ms = R.bc * 8 / Math.max(1, R.cir) * 1000, eff = 0.4 + 0.5 * Math.sqrt(Math.min(1, ms / 250));
      const cls = els.map(it => ({ it, d: itemDemand(it), g: 0, w: it.nf || 1 })); waterfill(cls, (pass - I) * eff);
      cls.forEach(c => { c.it.ecap = c.a; c.it.over = 1.05 / eff; });
      if (els.length) items.filter(it => !it.el).forEach(it => { it.lossPol = 1 - (1 - (it.lossPol || 0)) * 0.96; it.kin *= 0.96; });
    }
  }
  const off = Math.min(D, pass), mk = pol.exceed.a === 'set-dscp-transmit' ? pol.exceed : pol.violate && pol.violate.a === 'set-dscp-transmit' ? pol.violate : null;
  if (mk && D > R.cir) { const frac = off < Infinity ? clamp(1 - R.cir / off, 0, 1) : 0.5; items.forEach(it => { it.remark = { to: mk.v, frac }; }); }
  if (pol.conform.a === 'set-dscp-transmit') items.forEach(it => { it.d = pol.conform.v; });
  return st;
}
// une politique (récursive) appliquée à un débit C
function runPol(d, pname, C, items, depth) {
  const pm = d.pmaps[pname]; const node = { name: pname, C, classes: [] };
  if (!pm || depth > 2) { const r = classQueue(items, C, null, C); node.fifo = r; return node; }
  const cls = polClasses(pm).map(cl => ({ name: cl.name, cl, items: [], a: 0, child: null, pst: null }));
  items.forEach(it => { const k = cls.find(c => cmapMatch(d, c.name, it.f, it.d, it)); (k || cls[cls.length - 1]).items.push(it); it.path = (it.path ? it.path + ' > ' : '') + (k || cls[cls.length - 1]).name; });
  for (const c of cls) {
    c.items.forEach(it => applySet(c.cl, it));
    if (c.cl.police) c.pst = applyPolice(c.items, c.cl.police, C);
  }
  const queuing = cls.some(c => isQueuing(c.cl));
  if (!queuing) { node.fifo = classQueue(items, C, null, C); node.classes = cls; return node; }
  // demandes
  cls.forEach(c => { c.D = c.items.reduce((s, it) => s + itemDemand(it), 0); if (c.cl.shape) c.D = Math.min(c.D, shapeRate(c.cl, C)); });
  const tot = cls.reduce((s, c) => s + c.D, 0), cong = tot > C;
  let served = 0;
  for (const c of cls.filter(x => x.cl.prio)) {
    const pr = c.cl.prio; const rate = pr.kbps ? pr.kbps * 1000 : pr.pct ? C * pr.pct / 100 : Infinity;
    const s = Math.min(c.D, cong ? rate : c.D, C - served); c.a = s; served += s; c.prate = rate;
    const ls = c.D > 0 ? clamp(1 - s / c.D, 0, 1) : 0; c.llq = ls;
    // IOS XE accepte et affiche le Bc et le Be d'un shaper, mais ne les applique pas (Cisco Live BRKENT-2731 ; guide QoS 17.x) :
    // un Tc long, calculé par Bc / CIR, ne retarde donc pas la file prioritaire
    const q = ser(C) + 0.4, jq = 0.6;
    c.items.forEach(it => { if (it.el) { it.thrR = it.ecap == null ? s / Math.max(1, c.items.length) : Math.min(it.ecap, s); it.lossR = ls; it.pR = ls > 0 ? 0.05 : 0; } else it.lossR = 1 - (1 - ls) * (1 - (it.lossPol || 0)); it.qR = q; it.jR = jq; });
    c.light = { q, j: jq, loss: ls }; c.q = { ql: 512, depth: 0, D: c.D, a: s };
  }
  const R = Math.max(0, C - served);
  const np = cls.filter(x => !x.cl.prio);
  const pctW = np.some(c => c.cl.bwr && c.cl.bwr.pct != null), ratW = np.some(c => c.cl.bwr && c.cl.bwr.ratio != null);
  const sumPct = np.reduce((s, c) => s + (c.cl.bwr && c.cl.bwr.pct != null ? c.cl.bwr.pct : 0), 0), nUn = np.filter(c => !(c.cl.bwr && c.cl.bwr.pct != null)).length;
  np.forEach(c => {
    c.d = c.D; c.g = c.cl.bw ? (c.cl.bw.kbps ? c.cl.bw.kbps * 1000 : C * c.cl.bw.pct / 100) : 0;
    c.w = pctW ? (c.cl.bwr && c.cl.bwr.pct != null ? c.cl.bwr.pct : Math.max(0.5, (100 - sumPct) / Math.max(1, nUn))) : ratW ? (c.cl.bwr && c.cl.bwr.ratio != null ? c.cl.bwr.ratio : 1) : 1;
  });
  waterfill(np, R);
  for (const c of np) {
    if (c.cl.child) { const sub = runPol(d, c.cl.child, c.cl.shape ? Math.min(shapeRate(c.cl, C), C) : Math.max(c.a, 1), c.items, depth + 1); c.child = sub; continue; }
    let cap = c.cl.shape ? Math.min(shapeRate(c.cl, C), c.a) : c.a;
    if (c.D > 0 && c.a >= c.D * 0.999 && !c.cl.shape) cap = Math.max(c.a, c.D / 0.7);
    const r = classQueue(c.items, cap, c.cl, C); c.q = r; c.light = r.light;
  }
  node.classes = cls; return node;
}
// étage opérateur : CIR du lien EVC, file profonde si on lui envoie plus que le contrat
function providerStage(L, items) {
  const cir = L.wan.cir, buf = L.wan.buf;
  const inel = items.filter(it => !it.el), els = items.filter(it => it.el);
  const I = inel.reduce((s, it) => s + it.kin * (1 - it.lossR), 0);
  const Ed = els.reduce((s, it) => s + (it.thrR == null ? 0 : it.thrR), 0);
  const st = { cir, S: I + Ed, bloat: false, q: 0, j: 0, loss: 0 };
  if (I + Ed <= cir * 0.985) { items.forEach(it => { it.qP = 0.1; it.jP = 0.1; it.lossP = 0; it.thr = it.el ? it.thrR : it.kin * (1 - it.lossR); }); return st; }
  st.bloat = true; st.q = buf; st.j = buf * 0.18;
  if (I >= cir) {
    const ls = 1 - cir / I; st.loss = ls;
    inel.forEach(it => { it.qP = buf; it.jP = st.j; it.lossP = ls; it.thr = it.kin * (1 - it.lossR) * (1 - ls); });
    els.forEach(it => { it.qP = buf; it.jP = st.j; it.lossP = 0.2; it.thr = 0; });
    return st;
  }
  const cl = els.map(it => ({ it, d: it.thrR, g: 0, w: it.nf || 1 })); waterfill(cl, cir - I);
  let pmax = 0;
  cl.forEach(c => { const it = c.it; it.thr = c.a; it.qP = buf; it.jP = st.j; it.lossP = mathis(2 * prop + buf, c.a / (it.nf || 1)); pmax = Math.max(pmax, it.lossP); });
  st.loss = Math.min(0.03, pmax * 2 + 0.005);
  inel.forEach(it => { it.qP = buf; it.jP = st.j; it.lossP = st.loss; it.thr = it.kin * (1 - it.lossR) * (1 - st.loss); });
  return st;
}
// qualité vocale : modèle E simplifié (G.107) + tampon de gigue adaptatif
function voiceScore(codec, qms, jms, loss) {
  const c = CODEC[codec] || CODEC.g711;
  const jb = clamp(2.2 * jms, 20, 160), late = 2.2 * jms > 160 ? clamp((2.2 * jms - 160) / (4 * jms), 0, 0.3) : 0;
  const tot = 1 - (1 - loss) * (1 - late);
  const d = prop + qms + jb + 25 + (codec === 'g729' ? 10 : 0);
  const Ppl = tot * 100, ie = c.ie + (95 - c.ie) * Ppl / (Ppl + c.bpl);
  const Id = 0.024 * d + (d > 177.3 ? 0.11 * (d - 177.3) : 0);
  const R = clamp(93.2 - Id - ie, 0, 100);
  const mos = R <= 0 ? 1 : Math.min(c.max, 1 + 0.035 * R + 7e-6 * R * (R - 60) * (100 - R));
  return { mos: Math.round(mos * 100) / 100, R: Math.round(R * 10) / 10, icpif: Math.max(1, Math.round(Id + ie)), d: Math.round(d), late, jb: Math.round(jb), loss: tot };
}

// ================================================================ calcul complet du réseau
const WAN = 'GigabitEthernet0/0/0', LAN = 'GigabitEthernet0/0/1';
const peerOf = rn => rn === 'rt-siege' ? 'rt-log' : 'rt-siege';
// marquage par une politique sans file (entrée ou sortie LAN) : renvoie la classe retenue et applique set/police
function markPol(d, pname, it) {
  const pm = d.pmaps[pname]; if (!pm) return null;
  const c = firstClass(d, pm, it.f, it.d, it); applySet(c, it); return c;
}
// débit effectif de la sortie WAN : shaper ou policer de premier niveau, sinon la vitesse du port
function effRate(d, pname, C) {
  const pm = d.pmaps[pname]; if (!pm) return C; let r = C;
  for (const c of polClasses(pm)) {
    if (c.name !== 'class-default' && pm.cls.length > 1 && !c.shape) continue;
    if (c.shape) r = Math.min(r, shapeRate(c, C));
    if (c.police && c.name === 'class-default') r = Math.min(r, passRate(c.police, polRates(c.police, C)));
  }
  return r;
}
// si le goulot est chez l'opérateur, TCP s'y cale : les flux « sans plafond » n'offrent au routeur que leur part du CIR
function downstreamCap(L, mine, eff) {
  if (eff <= L.wan.cir * 0.985) return;
  const unc = mine.filter(it => it.el && it.ecap == null); if (!unc.length) return;
  const fixed = mine.reduce((s, it) => s + (it.el ? (it.ecap == null ? 0 : it.ecap) : it.kin), 0);
  const room = Math.max(L.wan.cir * 0.05, L.wan.cir * 1.03 - fixed); const nf = unc.reduce((s, it) => s + (it.nf || 1), 0);
  unc.forEach(it => { it.ecap = room * (it.nf || 1) / nf; it.dsCap = true; });
}
function compute(L) {
  const c = { fl: {}, eg: {}, items: {} };
  const items = [];
  for (const f of Object.values(L.F)) {
    const it = { f, id: f.id, el: !!f.el, nf: f.nf || 1, calls: f.app === 'voix' ? f.calls : 1, kin: flowKbps(f) * 1000, ecap: f.el ? (f.cap == null ? null : f.cap * 1000) : null, lossPol: 0 };
    it.k0 = it.kin; it.d0 = f.dscp;
    it.d = it.dAcc = trustFlow(L, f, it.d0);
    // entrée du routeur (LAN ou invités) : politique d'entrée
    const r = L.D[f.dir];
    if (r) {
      const ing = r.ifs[f.ing || LAN];
      if (ing && ing.sp.in && r.pmaps[ing.sp.in]) {
        const cl = firstClass(r, r.pmaps[ing.sp.in], f, it.d, it); it.inCls = cl.name; applySet(cl, it);
      }
    }
    it.dIn = it.d; items.push(it);
  }
  // polices d'entrée (calculées par classe, toutes les entrées confondues)
  for (const rn of Object.keys(RT)) {
    const r = L.D[rn]; if (!r) continue;
    for (const [ifn, i] of Object.entries(r.ifs)) {
      if (!i.sp.in || !r.pmaps[i.sp.in] || ifn === WAN) continue;
      const mine = items.filter(it => it.f.dir === rn && (it.f.ing || LAN) === ifn);
      const pm = r.pmaps[i.sp.in];
      const st = [];
      for (const cl of polClasses(pm)) {
        const ci = mine.filter(it => it.inCls === cl.name);
        const pst = cl.police ? applyPolice(ci, cl.police, i.speed * 1000) : null;
        // instantané de l'entrée : le débit final sera lu à travers le prototype, les pertes restent celles de l'entrée
        st.push({ name: cl.name, cl, pst, items: ci.map(it => Object.assign(Object.create(it), { k0: it.k0, d: it.d, over: it.over, lossR: it.lossPol || 0, pR: 0, remark: it.remark || null })) });
        ci.forEach(it => { it.lossIn = it.lossPol || 0; it.lossPol = 0; it.over = 0; if (!it.el) it.k0 = it.kin; it.dIn = it.d; });
      }
      c.items[rn + '|' + ifn + '|in'] = { classes: st };
    }
  }
  // sortie WAN de chaque routeur
  for (const rn of Object.keys(RT)) {
    const mine = items.filter(it => it.f.dir === rn); const r = L.D[rn];
    if (!r) continue;
    const w = r.ifs[WAN]; const C = w.speed * 1000;
    let node;
    if (w.shut) { mine.forEach(it => { it.lossR = 1; it.qR = 0; it.jR = 0; it.thrR = 0; }); node = { down: true }; }
    else if (w.sp.out && r.pmaps[w.sp.out]) { downstreamCap(L, mine, effRate(r, w.sp.out, C)); node = runPol(r, w.sp.out, C, mine, 0); }
    else { downstreamCap(L, mine, C); node = { fifo: classQueue(mine, C, null, C), name: null, C, classes: [] }; }
    mine.forEach(it => { it.dWan = it.d; });
    const prov = w.shut ? { cir: L.wan.cir, S: 0, bloat: false, q: 0, j: 0, loss: 1 } : providerStage(L, mine);
    if (w.shut) mine.forEach(it => { it.qP = 0; it.jP = 0; it.lossP = 1; it.thr = 0; });
    c.eg[rn] = { node, prov, C, items: mine };
    // côté distant : entrée WAN, sortie LAN, port montant du commutateur
    const pr = L.D[peerOf(rn)];
    mine.forEach(it => {
      if (pr) {
        const wi = pr.ifs[WAN]; if (wi && wi.sp.in) markPol(pr, wi.sp.in, it);
        const li = pr.ifs[LAN]; if (li && li.sp.out) markPol(pr, li.sp.out, it);
      }
      it.dDel = it.d;
    });
  }
  for (const it of items) {
    const lossR = 1 - (1 - (it.lossR || 0)) * (1 - (it.lossIn || 0)), lossP = it.lossP || 0;
    const q = (it.qR || 0) + (it.qP || 0), j = (it.jR || 0) + (it.jP || 0);
    const loss = 1 - (1 - lossR) * (1 - lossP);
    const o = { id: it.id, n: it.f.n, app: it.f.app, dir: it.f.dir, d0: it.d0, dAcc: it.dAcc, dIn: it.dIn, dWan: it.dWan, dDel: it.dDel, path: it.path || 'fifo',
      kbps: it.el ? null : it.kin / 1000, thr: Math.round((it.thr || 0) / 1000), loss, q: Math.round(q * 10) / 10, j: Math.round(j * 10) / 10, qg: it.qg == null ? null : it.qg, inCls: it.inCls || null, remark: it.remark || null, el: it.el };
    if (it.f.app === 'voix') Object.assign(o, voiceScore(it.f.codec, q, j, loss));
    c.fl[it.id] = o;
  }
  L.c = c; return c;
}
// sonde (ping) : un petit flux de marquage donné, sans perturber le reste
function probe(L, o) {
  if (!L.c) compute(L);
  const rn = o.dir; const r = L.D[rn]; if (!r) return null;
  const f = { id: '_p', app: o.app || 'probe', proto: o.proto || 'udp', src: o.src, dst: o.dst, sp: o.sp || 50000, dp: o.dp || 5201, cos: o.cos || 0, kind: o.kind || 'pc' };
  let d = o.dscp;
  if (o.sw) d = trustAt(L, o.sw, o.port, f, d);
  if (!o.local) { const ing = r.ifs[o.ing || LAN]; if (ing && ing.sp.in) { const pm = r.pmaps[ing.sp.in]; const cl = pm && firstClass(r, pm, f, d); if (cl && cl.set != null) d = cl.set; } }
  const eg = L.c.eg[rn]; if (!eg || eg.node.down) return { loss: 1, q: 0, j: 0, d, path: 'down' };
  let node = eg.node, path = [], light = null, dd = d;
  for (let k = 0; k < 3 && node; k++) {
    if (node.fifo && !node.classes.length) { light = node.fifo.light; path.push('fifo'); break; }
    const pm = r.pmaps[node.name];
    const cl = node.classes.find(x => cmapMatch(r, x.name, f, dd)) || node.classes[node.classes.length - 1];
    path.push(cl.name); if (cl.cl.set != null) dd = cl.cl.set;
    if (node.fifo) { light = node.fifo.light; break; }
    if (cl.child) { node = cl.child; continue; }
    light = cl.light || { q: 1, j: 0.5, loss: 0 }; break;
  }
  light = light || { q: 1, j: 0.5, loss: 0 };
  const pv = eg.prov; const pq = pv.bloat ? pv.q : 0.1, pj = pv.bloat ? pv.j : 0.1, pl = pv.bloat ? pv.loss : 0;
  return { q: light.q + pq, j: light.j + pj, loss: 1 - (1 - light.loss) * (1 - pl), d: dd, dIn: d, path: path.join(' > ') };
}

// ================================================================ CLI IOS / IOS-XE
const PMODE = { exec: '>', priv: '#', conf: '(config)#', if: '(config-if)#', ifr: '(config-if-range)#', cmap: '(config-cmap)#', pmap: '(config-pmap)#',
  pmapc: '(config-pmap-c)#', police: '(config-pmap-c-police)#', acl: '(config-ext-nacl)#' };
const PARENT = { pmapc: 'pmap', police: 'pmapc' };
const isCfg = m => m !== 'exec' && m !== 'priv';
const R = S => S.L.D[S.rn];
const INV = '__INV__';
const INC = '% Incomplete command.';
function iosSession(L, rn) { L.R[rn] = L.R[rn] || { out: [] }; return { L, rn, kind: 'ios', mode: 'exec', ifs: [], ctx: null, cls: null, pending: null }; }
const HELP = {
  show: 'Show running system information', configure: 'Enter configuration mode', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands',
  ping: 'Send echo messages', traceroute: 'Trace route to destination', clear: 'Reset functions', exit: 'Exit from the EXEC', end: 'Exit from configure mode',
  terminal: 'Set terminal line parameters', copy: 'Copy from one file to another', 
  'running-config': 'Current operating configuration', 'startup-config': 'Contents of startup configuration', 'policy-map': 'Configure QoS Policy Map',
  'class-map': 'Configure Class Map', class: 'policy criteria', interface: 'Select an interface to configure', range: 'interface range command',
  access: 'List access lists', 'access-lists': 'List access lists', ip: 'IP information',  
   configuration: 'IP SLAs Configuration',  
  qos: 'Show QoS information',  cdp: 'CDP information', neighbors: 'CDP neighbor entries', interfaces: 'Interface status and configuration',
  brief: 'Brief summary of IP status and configuration', description: 'Show interface description', status: 'Show interface line status', version: 'System hardware and software status',
  clock: 'Display the system clock', logging: 'Show the contents of logging buffers', counters: 'Clear counters on one or all interfaces', memory: 'Write to NV memory',
  hostname: 'Set system\'s network name', 'access-list': 'Named access-list', extended: 'Extended Access List', 
  match: 'classification criteria', dscp: 'Match DSCP in IPv4 and IPv6 packets', 'access-group': 'Access group', protocol: 'Protocol', any: 'Any packets', precedence: 'Match Precedence in IPv4 and IPv6 packets', cos: 'IEEE 802.1Q/ISL class of service/user priority values',
  priority: 'Strict Scheduling Priority for this Class', bandwidth: 'Bandwidth', 'fair-queue': 'Enable Flow-based Fair Queuing in this Class', 'random-detect': 'Enable Random Early Detection as drop policy',
  'queue-limit': 'Queue Max Threshold for Tail Drop', police: 'Police', set: 'Set QoS values', shape: 'Traffic Shaping', 'service-policy': 'Configure Flow Next / Configure QoS Service Policy',
  'conform-action': 'action when rate is less than conform burst', 'exceed-action': 'action when rate is within conform and conform + exceed burst', 'violate-action': 'action when rate is greater than conform + exceed burst',
  shutdown: 'Shutdown the selected interface', 'load-interval': 'Specify interval for load calculation for an interface', trust: 'Configure trust', 
  switchport: 'Set switching mode characteristics', 'spanning-tree': 'Spanning Tree Subsystem', permit: 'Specify packets to forward', deny: 'Specify packets to reject', remark: 'Access list entry comment',
       
  do: 'To run exec commands in config mode', no: 'Negate a command or set its defaults', input: 'Assign policy-map to the input of an interface', output: 'Assign policy-map to the output of an interface',
  remaining: 'Allocate remaining bandwidth to this class', percent: '% of total Bandwidth', cir: 'Committed information rate',
  device: 'trusted device class', 'dscp-based': 'Enable dscp-based WRED as drop policy', 'precedence-based': 'Enable precedence-based WRED as drop policy', 
    vlan: 'Set VLAN when interface is in access mode', mode: 'Set trunking mode of the interface', voice: 'Voice appliance attributes',
  nbar: 'Network-Based Application Recognition', 'protocol-discovery': 'Enable NBAR protocol discovery',  
   
  'match-any': 'Logical-OR all matching statements under this classmap', 'match-all': 'Logical-AND all matching statements under this classmap', address: 'Set the IP address of an interface',
  write: 'Write running configuration to memory', negotiation: 'Select Autonegotiation mode', 'protocol-attribute': 'Show NBAR protocol attribute', 'queue-buffers': 'queue buffer', ratio: 'queue-buffers ratio limit', not: 'Negate this match result', auto: 'Configure Automation', voip: 'Configure AutoQoS for VoIP', average: 'configure token bucket',
};
function C_(w, f, o = {}) { return { w: w.split(' '), f, rest: !!o.rest, sub: o.sub || null, ph: o.ph || null, only: o.only || null }; }
const IFPH = '<interface>';
const avail = (S, c) => !c.only || c.only.includes(R(S).plat);
const tokenize = s => s.trim().split(/\s+/).filter(Boolean);
function resolveCmd(S, list, toks) {
  list = list.filter(c => avail(S, c));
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
function iosPrompt(S) { return R(S).host + PMODE[S.mode]; }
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
// ---------------------------------------------------------------- affichages : outils
const fmtRate = b => { const v = Math.round(b / 1000) * 1000; return v === 0 ? '0000' : String(v); };
const pktSize = it => { const a = it.f.app; return a === 'voix' ? Math.round(callBw(it.f.codec) * 1000 / 8 / 50) : a === 'sig' ? 420 : a === 'visio' ? 1100 : a === 'cam' ? 1316 : 1400; };
const elapsed = (L, d, key) => Math.max(0, L.t - (d.att[key] || 0)) + 30;
function offered(it) { return it.el ? (it.thr || 0) * (1 + (it.pR || 0)) * (it.over || 1) : flowKbps(it.f) * 1000; }
function sent(it) { return it.el ? (it.thr || 0) : flowKbps(it.f) * 1000 * (1 - (it.lossR || 0)); }
const dropped = it => Math.max(0, offered(it) - sent(it));
const sum = (l, f) => l.reduce((s, x) => s + f(x), 0);
const pk = (its, f, el) => sum(its, it => Math.round(f(it) / 8 * el / pktSize(it)));
const by = (its, f, el) => Math.round(sum(its, f) / 8 * el);
function matchText(d, m, ind) {
  const t = m.t === 'dscp' ? (m.ip ? 'ip dscp ' : ' dscp ') + m.v.map(v => `${dscpName(v)} (${v})`).join(' ') : m.t === 'prec' ? (m.ip ? 'ip precedence ' : ' precedence ') + m.v.join(' ')
    : m.t === 'acl' ? 'access-group ' + (/^\d+$/.test(m.v) ? '' : 'name ') + m.v : m.t === 'proto' ? 'protocol ' + m.v : m.t === 'attr' ? `protocol attribute ${m.k} ${m.v}` : m.t === 'cos' ? ' cos  ' + m.v.join('  ') + ' '
      : m.t === 'qg' ? 'qos-group ' + m.v : m.t === 'cmap' ? `class-map ${d.cmaps[m.v] && d.cmaps[m.v].any ? 'match-any' : 'match-all'} ${m.v}` : 'any ';
  const out = [`${ind}Match: ${m.neg ? 'not ' : ''}${t}`];
  if (m.t === 'cmap' && d.cmaps[m.v]) d.cmaps[m.v].m.forEach(x => out.push(...matchText(d, x, ind + '  ')));
  return out;
}
function matchLines(d, name, ind = '') {
  if (name === 'class-default') return [ind + 'Match: any '];
  const cm = d.cmaps[name]; if (!cm) return []; if (!cm.m.length) return [ind + 'Match: none '];
  return cm.m.flatMap(m => matchText(d, m, ind));
}
const thName = (kind, k) => kind === 'dscp' ? dscpName(k) : String(k);
function wredRows(c, el, ind) {
  const cl = c.cl, ql = c.q ? c.q.ql : 64, rows = new Map();
  const add = (v, it, part) => { const th = wredTh(cl, v, ql); const r = rows.get(th.k) || { th, tx: 0, dr: 0, td: 0 }; r.tx += sent(it) * part; const dr = Math.max(0, dropped(it) - (it.over ? offered(it) - offered(it) / it.over : 0)) * part, tl = it.tail ? 0.6 : 0; r.dr += dr * (1 - tl); r.td += dr * tl; rows.set(th.k, r); };
  c.items.forEach(it => { if (it.remark) { add(it.d, it, 1 - it.remark.frac); add(it.remark.to, it, it.remark.frac); } else add(it.d, it, 1); });
  Object.keys(cl.wt || {}).map(Number).forEach(k => { if (!rows.has(k)) rows.set(k, { th: wredTh(cl, cl.wred === 'dscp' ? k : k << 3, ql), tx: 0, dr: 0, td: 0 }); });
  const cell = (b, w) => (Math.round(b / 8 * el / 1400) + '/' + Math.round(b / 8 * el)).padStart(w);
  const out = [`${ind}Exp-weight-constant: 9 (1/512)`, `${ind}Mean queue depth: ${c.q ? c.q.depth : 0} packets`,
    `${ind}${cl.wred === 'dscp' ? 'dscp ' : 'class'}      Transmitted         Random drop      Tail drop          Minimum        Maximum     Mark`, `${ind}           pkts/bytes            pkts/bytes       pkts/bytes          thresh         thresh     prob`, ind];
  [...rows.keys()].sort((a, b) => a - b).forEach(k => { const r = rows.get(k); out.push(`${ind}${thName(cl.wred, k).padEnd(8)}${cell(r.tx, 18)}${cell(r.dr, 18)}${cell(r.td, 17)}${String(r.th.min).padStart(13)}${String(r.th.max).padStart(15)}  1/${r.th.mpd}`); });
  if (cl.ecn) out.push(`${ind}explicit congestion notification`);
  return out;
}
const actTxt = a => a.a === 'set-dscp-transmit' ? 'set-dscp-transmit ' + (a.tb ? 'dscp table ' + a.tb : dscpName(a.v)) : a.a;
function policeLines(c, C, ind, el, sw) {
  const p = c.cl.police, R = polRates(p, C), off = sum(c.items, offered), k = colours(p, R, off), n = b => Math.round(b / 8 * el);
  const sz = c.items.length ? off / Math.max(1, sum(c.items, it => offered(it) / pktSize(it))) : 1400;
  const row = (w, b, a) => [`${ind}  ${w} ${sw ? '' : Math.round(n(b) / Math.max(1, sz)) + ' packets, '}${n(b)} bytes; actions:`, `${ind}    ${actTxt(a)} `];
  return [`${ind}police:`, ...(p.pct != null ? [`${ind}    cir ${p.pct} %`] : []), `${ind}    cir ${R.cir} bps, bc ${R.bc} bytes${!R.pir && R.be ? `, be ${R.be} bytes` : ''}`, ...(R.pir ? [`${ind}    pir ${R.pir} bps, be ${R.be} bytes`] : []),
    ...row('conformed', k.conf, p.conform), ...row('exceeded', k.exc, p.exceed), ...(p.violate ? row('violated', k.vio, p.violate) : []),
    `${ind}  conformed ${fmtRate(k.conf)} bps, exceeded ${fmtRate(k.exc)} bps${p.violate ? `, violated ${fmtRate(k.vio)} bps` : ''}`];
}
const shapeRate = (cl, C) => Math.round(cl.shape.pct != null ? C * cl.shape.pct / 100 : cl.shape.avg);
const shapeBc = (cl, C) => cl.shape.bc || Math.round(shapeRate(cl, C) / 250);        // bits ; IOS XE affiche 4 ms par défaut
const shapeTc = (cl, C) => shapeBc(cl, C) / shapeRate(cl, C) * 1000;                  // Tc = Bc / CIR, en ms (valeur théorique, sans effet sur le trafic)
const shapeLines = (cl, C, ind) => { const r = shapeRate(cl, C), bc = shapeBc(cl, C); return [`${ind}shape (average) cir ${r}, bc ${bc}, be ${cl.shape.be != null ? cl.shape.be : bc}`, `${ind}target shape rate ${r}`]; };
const bwLine = (cl, C, ind) => cl.bw ? [cl.bw.kbps ? `${ind}bandwidth ${cl.bw.kbps} kbps` : `${ind}bandwidth ${cl.bw.pct}% (${Math.round(C * cl.bw.pct / 100 / 1000)} kbps)`] : cl.bwr ? [cl.bwr.pct != null ? `${ind}bandwidth remaining ${cl.bwr.pct}%` : `${ind}bandwidth remaining ratio ${cl.bwr.ratio} `] : [];
const setLines = (cl, i2) => { const o = []; const s = t => { if (!o.length) o.push(`${i2}QoS Set`); o.push(`${i2}  ${t}`, `${i2}    Marker statistics: Disabled`); }; if (cl.set != null) s(cl.setK === 'prec' ? 'precedence ' + (cl.set >> 3) : `${cl.setK} ${dscpName(cl.set)}`); if (cl.setCos != null) s('cos ' + cl.setCos); if (cl.setQg != null) s('qos-group ' + cl.setQg); return o; };
const prioLine = (cl, C) => { const p = cl.prio, k = p.kbps || (p.pct ? Math.round(C * p.pct / 100 / 1000) : null); return k ? `Priority: ${p.pct ? `${p.pct}% (${k} kbps)` : `${k} kbps`}, burst bytes ${p.burst || Math.round(k * 25)}, ` : 'Priority: Strict, '; };
const typOf = (d, n) => n === 'class-default' || (d.cmaps[n] && d.cmaps[n].any) ? 'match-any' : 'match-all';
function classBlock(L, d, key, c, C, ind) {
  const out = [], el = elapsed(L, d, key), cl = c.cl, i2 = ind + '  ', its = c.items, tp = pk(its, offered, el), tb = by(its, offered, el);
  out.push('', `${ind}Class-map: ${c.name} (${typOf(d, c.name)})  `);
  if (d.sw) {
    // Catalyst 9000 : compteurs en paquets par classe, puis octets émis et rejets par file
    out.push(`${ind}  ${tp} packets`, ...matchLines(d, c.name, i2), ...setLines(cl, i2)); if (cl.police) out.push(...policeLines(c, C, i2, el, true));
    if (cl.prio) out.push(i2 + prioLine(cl, C), '', `${i2}Priority Level: ${cl.prio.level || 1} `);
    else if (isQueuing(cl)) { out.push(`${i2}Queueing`, i2, `${i2}(total drops) 0`, `${i2}(bytes output) ${tb}`, ...bwLine(cl, C, i2)); if (cl.shape) out.push(...shapeLines(cl, C, i2)); if (cl.qb) out.push(`${i2}queue-buffers ratio ${cl.qb}`); }
    return out;
  }
  out.push(`${ind}  ${tp} packets, ${tb} bytes`, `${ind}  30 second offered rate ${fmtRate(sum(its, offered))} bps, drop rate ${fmtRate(sum(its, dropped))} bps`, ...matchLines(d, c.name, i2));
  if (cl.prio) { const lq = c.llq || 0; out.push(`${i2}${prioLine(cl, C)}b/w exceed drops: ${Math.round(tp * lq)}`, i2); if (cl.prio.level) out.push(`${i2}Priority Level: ${cl.prio.level} `); }
  else if (isQueuing(cl)) {
    const sr = cl.shape ? shapeRate(cl, C) : null, q = c.q || { ql: qlDefault(sr || C), depth: 0 }, dp = cl.child ? 0 : Math.max(0, tp - pk(its, sent, el) - pk(its.filter(i => i.over), i => offered(i) - offered(i) / i.over, el));
    out.push(`${i2}Queueing`, `${i2}queue limit ${cl.ql || q.ql} packets`, `${i2}(queue depth/total drops/no-buffer drops${cl.fq ? '/flowdrops' : ''}) ${q.backlog ? q.depth : 0}/${dp}/0${cl.fq ? '/' + dp : ''}`, `${i2}(pkts output/bytes output) ${pk(its, sent, el)}/${by(its, sent, el)}`);
    if (cl.shape) out.push(...shapeLines(cl, C, i2)); out.push(...bwLine(cl, C, i2));
    if (cl.fq) out.push(`${i2}Fair-queue: per-flow queue limit ${Math.max(1, Math.floor(q.ql / 4))} packets`);
    if (cl.wred) out.push(...wredRows(c, el, i2));
  }
  out.push(...setLines(cl, i2)); if (cl.police) out.push(...policeLines(c, C, i2, el));
  if (cl.child) { out.push('', `${i2}Service-policy : ${cl.child}`); if (c.child) out.push(...policyBlock(L, d, key, c.child, ind + '    ')); }
  return out;
}
function policyBlock(L, d, key, node, ind) {
  const out = []; const pr = (node.classes || []).filter(c => c.cl.prio);
  if (pr.length) {
    const el = elapsed(L, d, key), its = pr.flatMap(c => c.items);
    out.push('', `${ind}queue stats for all priority classes:`, `${ind}  Queueing`);
    if (d.sw) out.push(`${ind}  priority level 1`, `${ind}  `, `${ind}  (total drops) 0`, `${ind}  (bytes output) ${by(its, sent, el)}`);
    else out.push(`${ind}  queue limit 512 packets`, `${ind}  (queue depth/total drops/no-buffer drops) 0/${Math.max(0, pk(its, offered, el) - pk(its, sent, el))}/0`, `${ind}  (pkts output/bytes output) ${pk(its, sent, el)}/${by(its, sent, el)}`);
  }
  for (const c of node.classes || []) out.push(...classBlock(L, d, key, c, node.C, ind));
  return out;
}
function nodeFor(L, rn, ifn, dir) {
  const d = L.D[rn], i = d.ifs[ifn];
  if (dir === 'out' && ifn === WAN && L.c.eg[rn] && !L.c.eg[rn].node.down) return L.c.eg[rn].node;
  if (dir === 'in' && L.c.items[rn + '|' + ifn + '|in']) return Object.assign({ C: i.speed * 1000 }, L.c.items[rn + '|' + ifn + '|in']);
  // politique attachée ailleurs (sortie LAN, entrée WAN, port de commutateur) : trafic qui passe réellement par là
  const pm = d.pmaps[i.sp[dir]]; if (!pm) return null; const its = [];
  const cp = (f, o) => { const fl = L.c.fl[f.id]; its.push(Object.assign({ f, id: f.id, el: !!f.el, kin: flowKbps(f) * 1000, thr: (fl ? fl.thr : 0) * 1000, lossR: 0, pR: 0 }, o)); };
  for (const f of Object.values(L.F)) {
    const fl = L.c.fl[f.id]; if (!fl) continue;
    if (d.sw) { const p = +ifn.split('/').pop(); if (dir === 'in' ? f.sw === rn && p >= f.ports[0] && p <= f.ports[1] : p === SW[rn].up && f.sw === rn) cp(f, { d: dir === 'in' ? f.dscp : fl.dAcc }); }
    else if (f.dir !== rn && ((dir === 'out' && ifn === LAN) || (dir === 'in' && ifn === WAN))) cp(f, { d: fl.dWan });
  }
  const cls = polClasses(pm).map(cl => ({ name: cl.name, cl, items: [] }));
  its.forEach(it => cls.find(c => cmapMatch(d, c.name, it.f, it.d, it)).items.push(it));
  return { name: i.sp[dir], C: i.speed * 1000, classes: cls };
}
function showPmapIf(S, a) {
  const L = S.L, d = R(S), out = []; let only = null, dir = null, cls = null;
  for (let k = 0; k < a.length; k++) {
    const w = a[k].toLowerCase();
    if ('input'.startsWith(w) && w.length > 1) dir = 'in'; else if ('output'.startsWith(w) && w.length > 1) dir = 'out';
    else if ('class'.startsWith(w) && w.length > 2) { cls = a[++k]; if (!cls) return INC; }
    else { const n = normIf(a[k] + (a[k + 1] && /^\d/.test(a[k + 1]) ? a[++k] : '')); if (!n || !d.ifs[n]) return { caret: k }; only = n; }
  }
  for (const [ifn, i] of Object.entries(d.ifs)) {
    if (only && ifn !== only) continue;
    const dirs = ['in', 'out'].filter(x => i.sp[x] && (!dir || dir === x)); if (!dirs.length) continue;
    out.push(` ${ifn} `);
    for (const x of dirs) {
      const node = nodeFor(L, S.rn, ifn, x); if (!node) continue;
      ev(L, 'pmapif', { d: S.rn, i: ifn, dir: x, p: i.sp[x] });
      out.push('', `  Service-policy ${x === 'in' ? 'input' : 'output'}: ${i.sp[x]}`);
      let blk = policyBlock(L, d, ifn + '|' + x, node, '    ');
      if (cls) { const s = blk.findIndex(l => l.includes(`Class-map: ${cls} (`)); if (s < 0) blk = []; else { let e = s + 1; while (e < blk.length && !/^\s*Class-map: /.test(blk[e])) e++; blk = blk.slice(s - 1, e); } }
      out.push(...blk);
    }
    out.push('');
  }
  return out.join('\n');
}
function fmtPolClass(cl, ind) {
  const o = [];
  const lv = cl.prio && cl.prio.level ? `level ${cl.prio.level} ` : '';
  if (cl.prio) o.push(cl.prio.kbps ? `${ind}priority ${lv}${cl.prio.kbps} (kbps)` + (cl.prio.burst ? ` ${cl.prio.burst} (bytes)` : '') : cl.prio.pct ? `${ind}priority ${lv}${cl.prio.pct} (%)` : `${ind}priority` + (cl.prio.level ? ` level ${cl.prio.level}` : ''));
  if (cl.bw) o.push(cl.bw.kbps ? `${ind}bandwidth ${cl.bw.kbps} (kbps)` : `${ind}bandwidth ${cl.bw.pct} (%)`);
  if (cl.bwr) o.push(cl.bwr.pct != null ? `${ind}bandwidth remaining ${cl.bwr.pct} (%)` : `${ind}bandwidth remaining ratio ${cl.bwr.ratio}`);
  if (cl.shape) o.push(`${ind}Average Rate Traffic Shaping`, cl.shape.pct != null ? `${ind}cir ${cl.shape.pct}%` : `${ind}cir ${cl.shape.avg} (bps)` + (cl.shape.bc ? ` bc ${cl.shape.bc} (bits)` : '') + (cl.shape.be != null ? ` be ${cl.shape.be} (bits)` : ''));
  if (cl.fq) o.push(`${ind}fair-queue`);
  if (cl.wred) {
    o.push(`${ind}packet-based wred, exponential weight 9`);
    const ks = Object.keys(cl.wt || {}).map(Number).sort((a, b) => a - b);
    if (ks.length) o.push(`${ind}`, `${ind}${cl.wred === 'dscp' ? 'dscp ' : 'class'}    min-threshold    max-threshold    mark-probablity`, `${ind}----------------------------------------------------------`, ...ks.map(k => `${ind}${`${thName(cl.wred, k)}${cl.wred === 'dscp' ? ` (${k})` : ''}`.padEnd(12)}${String(cl.wt[k][0]).padEnd(17)}${String(cl.wt[k][1]).padEnd(17)}1/${cl.wt[k][2] || 10}`));
  }
  if (cl.ql) o.push(`${ind}queue-limit ${cl.ql} packets`);
  if (cl.qb) o.push(`${ind}queue-buffers ratio ${cl.qb}`);
  if (cl.police) { const p = cl.police; o.push(`${ind}police ${p.pct != null ? 'cir percent ' + p.pct : 'cir ' + p.cir}${p.bc || p.pct == null ? ' bc ' + bcOf(p, p.cir || 0) : ''}${p.ppct != null ? ' pir percent ' + p.ppct : p.pir ? ' pir ' + p.pir : ''}${p.be ? ' be ' + p.be : ''}`, `${ind}  conform-action ${actTxt(p.conform)} `, `${ind}  exceed-action ${actTxt(p.exceed)} `, ...(p.violate ? [`${ind}  violate-action ${actTxt(p.violate)} `] : [])); }
  o.push(...setCfg(cl).map(x => ind + x));
  if (cl.child) o.push(`${ind}service-policy ${cl.child}`);
  return o;
}
const setCfg = cl => [...(cl.set != null ? [cl.setK === 'prec' ? `set precedence ${cl.set >> 3}` : `set ${cl.setK} ${dscpName(cl.set)}`] : []), ...(cl.setCos != null ? [`set cos ${cl.setCos}`] : []), ...(cl.setQg != null ? [`set qos-group ${cl.setQg}`] : [])];
function showPmap(S, a) {
  const d = R(S), names = a[0] ? [a[0]] : Object.keys(d.pmaps); let only = null;
  if (a[0] && !d.pmaps[a[0]]) return `Policy Map ${a[0]} not found`; ev(S.L, 'pmap', { d: S.rn, p: a[0] || null });
  if (a[1]) { if (!'class'.startsWith(a[1].toLowerCase())) return { caret: 1 }; only = a[2]; if (!only) return INC; }
  return names.map(n => { const pm = d.pmaps[n]; return [`  Policy Map ${n}`, ...(pm.desc ? [`    Description: ${pm.desc}`] : []), ...pm.cls.filter(c => !only || c.name === only).flatMap(c => [`    Class ${c.name}`, ...fmtPolClass(c, '      ')])].join('\n'); }).join('\n\n');
}
function showCmap(S, a) {
  const d = R(S), names = a[0] ? [a[0]] : Object.keys(d.cmaps); if (a[0] && !d.cmaps[a[0]] && a[0] !== 'class-default') return `Class-map ${a[0]} not found`;
  ev(S.L, 'cmap', { d: S.rn }); const out = [];
  names.filter(n => d.cmaps[n]).forEach(n => { const cm = d.cmaps[n]; out.push(` Class Map ${cm.any ? 'match-any' : 'match-all'} ${n} (id ${Object.keys(d.cmaps).indexOf(n) + 1})`); if (cm.desc) out.push(`   Description: ${cm.desc}`); (cm.m.length ? cm.m : [{ t: 'none' }]).forEach(m => out.push(m.t === 'none' ? '   Match none ' : matchText(d, m, '   ')[0].replace('Match: ', 'Match ').replace(/Match {2,}/, 'Match '))); out.push(''); });
  if (!a[0] || a[0] === 'class-default') out.push(' Class Map match-any class-default (id 0)', '   Match any ', '');
  return out.join('\n');
}
// ---------------------------------------------------------------- ACL
const PORTN = { www: 80, http: 80, domain: 53, ntp: 123, bootps: 67, bootpc: 68, snmp: 161, telnet: 23, ftp: 21, smtp: 25, pop3: 110, sip: 5060, isakmp: 500, syslog: 514, tftp: 69 };
const portVal = w => { if (w == null) return null; const s = w.toLowerCase(); if (/^\d+$/.test(s) && +s <= 65535) return +s; return Object.prototype.hasOwnProperty.call(PORTN, s) ? PORTN[s] : null; };
function parseAddr(t, k) {
  const w = (t[k] || '').toLowerCase();
  if (w === 'any') return { a: { any: true }, k: k + 1 };
  if (w === 'host') { const n = ip2n(t[k + 1] || ''); if (n == null) return { err: k + 1 }; return { a: { n, w: 0, txt: 'host ' + t[k + 1] }, k: k + 2 }; }
  const n = ip2n(t[k] || ''), wc = ip2n(t[k + 1] || ''); if (n == null) return { err: k }; if (wc == null) return { err: k + 1 };
  return { a: { n, w: wc, txt: t[k] + ' ' + t[k + 1] }, k: k + 2 };
}
function parsePort(t, k) {
  const w = (t[k] || '').toLowerCase();
  if (['eq', 'neq', 'gt', 'lt'].includes(w)) { const v = []; let j = k + 1; while (t[j] && portVal(t[j]) != null && (w === 'eq' || w === 'neq' || j === k + 1)) { v.push(portVal(t[j])); j++; } if (!v.length) return { err: k + 1 }; return { p: { op: w, v, txt: w + ' ' + t.slice(k + 1, j).join(' ') }, k: j }; }
  if (w === 'range') { const a = portVal(t[k + 1]), b = portVal(t[k + 2]); if (a == null || b == null) return { err: k + 1 }; return { p: { op: 'range', v: [a, b], txt: `range ${t[k + 1]} ${t[k + 2]}` }, k: k + 3 }; }
  return { p: null, k };
}
function parseAce(t) {
  const act = t[0].toLowerCase(); const proto = (t[1] || '').toLowerCase();
  if (!['ip', 'tcp', 'udp', 'icmp'].includes(proto)) return { err: 1 };
  const s = parseAddr(t, 2); if (s.err != null) return { err: s.err };
  let k = s.k, sp = null, dp = null;
  if (proto === 'tcp' || proto === 'udp') { const r = parsePort(t, k); if (r.err != null) return { err: r.err }; sp = r.p; k = r.k; }
  const dd = parseAddr(t, k); if (dd.err != null) return { err: dd.err === t.length ? -1 : dd.err }; k = dd.k;
  if (proto === 'tcp' || proto === 'udp') { const r = parsePort(t, k); if (r.err != null) return { err: r.err }; dp = r.p; k = r.k; }
  let dscp = null;
  if ((t[k] || '').toLowerCase() === 'dscp') { dscp = dscpParse(t[k + 1]); if (dscp == null) return { err: k + 1 }; k += 2; }
  if (k < t.length) return { err: k };
  return { r: { act, proto, src: s.a, dst: dd.a, sport: sp, dport: dp, dscp, txt: t.join(' ').replace(/\s+/g, ' ') } };
}
function aceText(r) {
  if (r.remark) return `remark ${r.remark}`;
  const a = x => x.any ? 'any' : x.txt; const p = x => x ? ' ' + x.txt : '';
  return `${r.act} ${r.proto} ${a(r.src)}${p(r.sport)} ${a(r.dst)}${p(r.dport)}${r.dscp != null ? ' dscp ' + dscpName(r.dscp) : ''}`;
}
function aclHits(L, d, name, r) {
  // correspondances estimées : paquets des flux du site qui touchent l'entrée la première
  const acl = d.acls[name]; let n = 0;
  for (const f of Object.values(L.F)) {
    if (f.dir !== d.name && !(d.sw && f.sw === d.name)) continue;
    const first = acl.rules.find(x => !x.remark && (x.proto === 'ip' || x.proto === f.proto) && aclAddrMatch(x.src, f.src) && aclAddrMatch(x.dst, f.dst) && aclPortMatch(x.sport, f.sp) && aclPortMatch(x.dport, f.dp));
    if (first === r) { const fl = L.c.fl[f.id]; const bps = f.el ? (fl ? fl.thr * 1000 : 0) : flowKbps(f) * 1000; n += Math.round(bps / 8 / 1200 * (L.t + 600)); }
  }
  return n;
}
function showAcl(S, a) {
  const d = R(S); const out = [];
  for (const [n, acl] of Object.entries(d.acls)) {
    if (a[0] && a[0] !== n) continue;
    out.push(`Extended IP access list ${n}`);
    for (const r of acl.rules) { if (r.remark) continue; const h = aclHits(S.L, d, n, r); out.push(`    ${r.seq} ${aceText(r)}${h ? ` (${h} matches)` : ''}`); }
  }
  return out.join('\n');
}
// ---------------------------------------------------------------- NBAR2 : attributs d'un protocole
function showNbarAttr(S, a) {
  const p = (a[0] || '').toLowerCase(); if (!p) return INC; if (!NBARP.includes(p)) return { caret: 0 };
  const e = Object.values(NB).find(x => x.p.includes(p)), AT = { 'rtp-video': ['multimedia-conferencing', 'business-relevant'], http: ['transactional-data', 'default'], netflix: ['multimedia-streaming', 'business-irrelevant'], bittorrent: ['bulk-data', 'business-irrelevant'], dns: ['ops-admin-mgmt', 'business-relevant'], ntp: ['ops-admin-mgmt', 'business-relevant'], snmp: ['ops-admin-mgmt', 'business-relevant'], ssh: ['ops-admin-mgmt', 'business-relevant'], 'webex-meeting': ['multimedia-conferencing', 'business-relevant'] };
  const [tc, br] = e ? [e.tc, e.br] : AT[p] || ['transactional-data', 'default']; ev(S.L, 'nbattr', { d: S.rn, p });
  const l = (k, v) => `${k.padStart(24)} : ${v}`; return ['', l('Protocol Name', p), l('traffic-class', tc), l('business-relevance', br)].join('\n');
}
// ---------------------------------------------------------------- NBAR2 : découverte des protocoles
const NBARNAME = { voix: 'rtp-audio', visio: 'ms-teams-video', sig: 'sip', erp: 'ssl', nav: 'ssl', guest: 'ssl', video: 'youtube', cat: 'rsync', cam: 'rtsp', bkp: 'unknown', probe: 'unknown' };
function showNbar(S, a) {
  const L = S.L, d = R(S); let only = null, top = null;
  for (let k = 0; k < a.length; k++) { const w = a[k].toLowerCase(); if (w === 'interface') { const n = normIf(a[k + 1] || ''); if (!n || !d.ifs[n]) return { caret: k + 1 }; only = n; k++; } else if (w === 'top-n') { top = num(a[k + 1], 1, 1000); if (top == null) return { caret: k + 1 }; k++; } else return { caret: k }; }
  const out = [];
  for (const [ifn, i] of Object.entries(d.ifs)) {
    if (!i.nbar || (only && ifn !== only)) continue;
    const agg = {}; const add = (f, side) => { const fl = L.c.fl[f.id]; const bps = f.el ? (fl ? fl.thr * 1000 : 0) : flowKbps(f) * 1000; const p = NBARNAME[f.app] || 'unknown'; agg[p] = agg[p] || { in: 0, out: 0 }; agg[p][side] += bps; };
    for (const f of Object.values(L.F)) {
      const mine = f.dir === d.name, ing = f.ing || LAN;
      if (ifn === WAN) { if (mine) add(f, 'out'); else add(f, 'in'); }
      else if (ifn === ing) { if (mine) add(f, 'in'); else if (ifn === LAN && !f.ing) add(f, 'out'); }
    }
    const el = L.t + 754; const fmt = v => String(v).padEnd(25);
    let rows = Object.entries(agg).sort((x, y) => (y[1].in + y[1].out) - (x[1].in + x[1].out)); if (top) rows = rows.slice(0, top);
    out.push('', ` ${ifn} `, '', ` Last clearing of "show ip nbar protocol-discovery" counters ${two(Math.floor(el / 3600))}:${two(Math.floor(el / 60) % 60)}:${two(Math.floor(el) % 60)}`, '', '',
      '                              Input                    Output                   ', '                              -----                    ------                   ',
      ' Protocol                     Packet Count             Packet Count             ', '                              Byte Count               Byte Count               ',
      '                              30sec Bit Rate (bps)     30sec Bit Rate (bps)     ', '                              30sec Max Bit Rate (bps) 30sec Max Bit Rate (bps) ',
      ' ------------------------     ------------------------ ------------------------');
    let ti = 0, to = 0;
    for (const [p, r] of rows) {
      ti += r.in; to += r.out;
      out.push(' ' + p.padEnd(29) + fmt(Math.round(r.in / 8 * el / 1100)) + Math.round(r.out / 8 * el / 1100), ' '.repeat(30) + fmt(Math.round(r.in / 8 * el)) + Math.round(r.out / 8 * el),
        ' '.repeat(30) + fmt(Math.round(r.in)) + Math.round(r.out), ' '.repeat(30) + fmt(Math.round(r.in * 1.3)) + Math.round(r.out * 1.3));
    }
    out.push(' Total'.padEnd(30) + fmt(Math.round(ti / 8 * el / 1100)) + Math.round(to / 8 * el / 1100), ' '.repeat(30) + fmt(Math.round(ti / 8 * el)) + Math.round(to / 8 * el), ' '.repeat(30) + fmt(Math.round(ti)) + Math.round(to), ' '.repeat(30) + fmt(Math.round(ti * 1.3)) + Math.round(to * 1.3));
  }
  if (out.length) ev(L, 'nbar', { d: d.name });
  return out.join('\n');
}
// ---------------------------------------------------------------- show interfaces / ip interface brief / cdp / version
function ifRates(L, d, n) {
  let inR = 0, outR = 0;
  if (!d.sw) {
    const eg = L.c.eg[d.name], pe = L.c.eg[peerOf(d.name)];
    const sumOut = e => e ? e.items.reduce((s, it) => s + (it.thr || 0), 0) : 0;
    if (n === WAN) { outR = sumOut(eg); inR = sumOut(pe); } else if (n === LAN) { inR = eg ? eg.items.filter(it => !it.f.ing).reduce((s, it) => s + offered(it), 0) : 0; outR = sumOut(pe); }
    else if (d.ifs[n].role === 'guest') inR = eg ? eg.items.filter(it => it.f.ing === n).reduce((s, it) => s + offered(it), 0) : 0;
  }
  return { inR, outR };
}
function showIfs(S, a) {
  const L = S.L, d = R(S); let names = Object.keys(d.ifs);
  if (a.length) { const n = normIf(a.join('')); if (!n || !d.ifs[n]) return { caret: 0 }; names = [n]; }
  ev(L, 'showif', { d: d.name, i: names.length === 1 ? names[0] : null });
  return names.map((n, k) => {
    const i = d.ifs[n]; const st = i.shut ? 'administratively down' : (d.sw && i.role === 'empty') ? 'down' : 'up'; const lp = st === 'up' ? 'up' : 'down';
    const { inR, outR } = ifRates(L, d, n); const tl = Math.max(1, Math.round(outR / (i.speed * 1000) * 255)), rl = Math.max(1, Math.round(inR / (i.speed * 1000) * 255));
    const pol = i.sp.out && polHasQueuing(d, i.sp.out) ? 'Class-based queueing' : 'fifo';
    const drops = n === WAN && L.c.eg[d.name] ? Math.round(L.c.eg[d.name].items.reduce((s, it) => s + dropped(it), 0) / 8 / 1300 * (L.t + 30)) : 0;
    const mac = d.sw ? `00a3.d1f4.${(0x7a00 + k).toString(16)}` : `${RT[d.name].mac}${k}`;
    return [`${n} is ${st}, line protocol is ${lp} `, `  Hardware is ${d.sw ? 'Gigabit Ethernet' : RT[d.name].hw}, address is ${mac} (bia ${mac})`, ...(i.desc ? [`  Description: ${i.desc}`] : []),
      ...(i.ip ? [`  Internet address is ${i.ip}`] : []), `  MTU 1500 bytes, BW ${i.bw || i.speed} Kbit/sec, DLY 10 usec, `, `     reliability 255/255, txload ${tl}/255, rxload ${rl}/255`,
      '  Encapsulation ARPA, loopback not set', '  Keepalive not supported ', '  Full Duplex, 1000Mbps, link type is auto, media type is RJ45', '  output flow-control is off, input flow-control is off',
      '  ARP type: ARPA, ARP Timeout 04:00:00', '  Last input 00:00:00, output 00:00:00, output hang never', '  Last clearing of "show interface" counters never',
      `  Input queue: 0/375/0/0 (size/max/drops/flushes); Total output drops: ${drops}`, `  Queueing strategy: ${pol}`, '  Output queue: 0/40 (size/max)',
      `  ${i.load || 30} second input rate ${Math.round(inR)} bits/sec, ${Math.round(inR / 8 / 1100)} packets/sec`, `  ${i.load || 30} second output rate ${Math.round(outR)} bits/sec, ${Math.round(outR / 8 / 1100)} packets/sec`].join('\n');
  }).join('\n');
}
function showIpBrief(S) {
  const d = R(S); const out = ['Interface              IP-Address      OK? Method Status                Protocol'];
  for (const [n, i] of Object.entries(d.ifs)) { if (d.sw && i.role === 'empty') continue; const st = i.shut ? 'administratively down' : 'up'; out.push(n.padEnd(23) + (i.ip ? i.ip.split('/')[0] : 'unassigned').padEnd(16) + 'YES ' + (i.ip ? 'NVRAM  ' : 'unset  ') + st.padEnd(22) + (i.shut ? 'down' : 'up')); }
  return out.join('\n');
}
function showIfStatus(S) {
  const d = R(S); const out = ['Port         Name               Status       Vlan       Duplex  Speed Type'];
  for (const [n, i] of Object.entries(d.ifs)) { const con = i.role !== 'empty' && !i.shut; out.push(shortIf(n).padEnd(13) + (i.desc || '').slice(0, 18).padEnd(19) + (i.shut ? 'disabled' : con ? 'connected' : 'notconnect').padEnd(13) + (i.mode === 'trunk' ? 'trunk' : String(i.vlan)).padEnd(11) + (con ? 'a-full' : '  auto').padEnd(8) + (con ? 'a-1000' : '  auto') + ' 10/100/1000BaseTX'); }
  return out.join('\n');
}
function showCdp(S) {
  const d = R(S); const out = ['Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge', '                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone, ', '                  D - Remote, C - CVTA, M - Two-port Mac Relay ', '', 'Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID'];
  if (d.sw) {
    for (const [n, i] of Object.entries(d.ifs)) {
      const p = +n.split('/').pop();
      if (i.role === 'phone') out.push(`SEP00EBD5${(d.site === 'siege' ? 'A1C3' : 'B7E2')}${two(p)}`.padEnd(17) + cdpIf(n).padEnd(18) + '148'.padEnd(11) + 'H P M'.padStart(10) + '  IP Phone  Port 1');
      if (i.role === 'uplink') out.push((d.site === 'siege' ? 'rt-siege' : 'rt-log').padEnd(17) + cdpIf(n).padEnd(18) + '171'.padEnd(11) + 'R B S I'.padStart(10) + `  ${d.site === 'siege' ? 'ISR4331/K' : 'ISR4321/K'} Gig 0/0/1`);
    }
  } else {
    const sw = d.site === 'siege' ? 'sw-siege' : 'sw-log01';
    out.push(sw.padEnd(17) + 'Gig 0/0/1'.padEnd(18) + '133'.padEnd(11) + 'S I'.padStart(10) + `  ${SW[sw].model.slice(0, 10)} Gig 1/0/48`);
  }
  out.push('', `Total cdp entries displayed : ${out.length - 5}`);
  return out.join('\n');
}
function showVersion(S) {
  const d = R(S);
  const isr = d.plat === 'isr';
  return [`Cisco IOS XE Software, Version ${d.ver}`, `Cisco IOS Software [Dublin], ${isr ? 'ISR' : 'Catalyst L3 Switch'} Software (${isr ? 'X86_64_LINUX_IOSD-UNIVERSALK9-M' : 'CAT9K_IOSXE'}), Version 17.12.4, RELEASE SOFTWARE (fc3)`, 'Technical Support: http://www.cisco.com/techsupport', 'Copyright (c) 1986-2024 by Cisco Systems, Inc.', '',
    `${d.host} uptime is 23 weeks, 4 days, 2 hours, 51 minutes`, `System image file is "bootflash:${isr ? 'isr4300-universalk9.17.12.04.SPA.bin' : 'packages.conf'}"`, '', `cisco ${d.model} (${isr ? '1RU' : 'X86'}) processor with 1795999K/6147K bytes of memory.`,
    ...(isr ? ['Technology Package License Information:', '', 'Technology    Type             Technology-package   Technology-package', '                               Current              Next Reboot', '------------------------------------------------------------------', 'Smart License Perpetual        network-advantage    network-advantage', 'Smart License Subscription     dna-advantage        dna-advantage', ''] : []),
    `${Object.keys(d.ifs).length} Gigabit Ethernet interfaces`, 'Configuration register is 0x2102'].join('\n');
}
function showClock(S) { const c = clk(S.L); return `*${two(c.h)}:${two(c.m)}:${two(c.s)}.${String((S.L.seq * 37) % 1000).padStart(3, '0')} CET Tue Mar 9 2027`; }
function showLog(S) {
  const d = R(S);
  return [`Syslog logging: enabled (0 messages dropped, 0 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)`, '', `Log Buffer (8192 bytes):`, '', ...d.log].join('\n');
}
// ---------------------------------------------------------------- show running-config
function classCfg(c) {
  const x = [], p = c.prio, lv = p && p.level ? ` level ${p.level}` : '';
  if (p) x.push(`priority${lv}` + (p.kbps ? ` ${p.kbps}${p.burst ? ' ' + p.burst : ''}` : p.pct ? ` percent ${p.pct}` : ''));
  if (c.bw) x.push(c.bw.kbps ? `bandwidth ${c.bw.kbps}` : `bandwidth percent ${c.bw.pct}`);
  if (c.bwr) x.push(c.bwr.pct != null ? `bandwidth remaining percent ${c.bwr.pct}` : `bandwidth remaining ratio ${c.bwr.ratio}`);
  if (c.shape) x.push(`shape average ${c.shape.pct != null ? 'percent ' + c.shape.pct : c.shape.avg}${c.shape.bc ? ' ' + c.shape.bc : ''}${c.shape.be != null ? ' ' + c.shape.be : ''}`);
  if (c.fq) x.push('fair-queue');
  if (c.wred) { x.push(c.wred === 'dscp' ? 'random-detect dscp-based' : 'random-detect'); Object.keys(c.wt || {}).map(Number).sort((a, b) => a - b).forEach(k => x.push(`random-detect ${c.wred === 'dscp' ? 'dscp ' + dscpName(k) : 'precedence ' + k} ${c.wt[k].join(' ')}`)); if (c.ecn) x.push('random-detect ecn'); }
  if (c.ql) x.push(`queue-limit ${c.ql} packets`); if (c.qb) x.push(`queue-buffers ratio ${c.qb}`); x.push(...setCfg(c));
  if (c.police) { const q = c.police; x.push(`police cir ${q.pct != null ? 'percent ' + q.pct : q.cir}${q.bc ? ' bc ' + q.bc : ''}${q.ppct != null ? ' pir percent ' + q.ppct : q.pir ? ' pir ' + q.pir : ''}${q.be ? ' be ' + q.be : ''}`, ` conform-action ${actTxt(q.conform)} `, ` exceed-action ${actTxt(q.exceed)} `, ...(q.violate ? [` violate-action ${actTxt(q.violate)} `] : [])); }
  if (c.child) x.push(`service-policy ${c.child}`);
  return x;
}
const matchCfg = m => (m.neg ? 'match not ' : 'match ') + (m.t === 'dscp' ? (m.ip ? 'ip ' : '') + 'dscp ' + m.v.map(dscpName).join(' ') + ' ' : m.t === 'prec' ? (m.ip ? 'ip ' : '') + 'precedence ' + m.v.join(' ') + ' ' : m.t === 'acl' ? 'access-group ' + (/^\d+$/.test(m.v) ? '' : 'name ') + m.v : m.t === 'proto' ? 'protocol ' + m.v : m.t === 'attr' ? `protocol attribute ${m.k} ${m.v}` : m.t === 'cos' ? 'cos ' + m.v.join(' ') : m.t === 'qg' ? 'qos-group ' + m.v : m.t === 'cmap' ? 'class-map ' + m.v : 'any ');
function ifBlock(d, n) {
  const i = d.ifs[n], b = [`interface ${n}`]; if (i.desc) b.push(` description ${i.desc}`);
  if (d.sw) {
    if (i.mode === 'trunk') b.push(' switchport mode trunk'); else if (i.role !== 'empty') { b.push(` switchport access vlan ${i.vlan}`, ' switchport mode access'); if (i.vvlan) b.push(` switchport voice vlan ${i.vvlan}`); }
    if (i.tdev) b.push(' trust device cisco-phone'); if (i.aq) b.push(' auto qos voip cisco-phone '); if (i.role !== 'uplink' && i.role !== 'empty') b.push(' spanning-tree portfast');
  } else { b.push(i.ip ? ` ip address ${i.ip.split('/')[0]} ${n2ip(len2mask(+i.ip.split('/')[1]))}` : ' no ip address'); if (i.nbar) b.push(' ip nbar protocol-discovery'); }
  if (i.bw) b.push(` bandwidth ${i.bw}`); if (!d.sw && i.load) b.push(` load-interval ${i.load}`); if (i.shut) b.push(' shutdown'); if (!d.sw) b.push(' negotiation auto');
  if (i.sp.in) b.push(` service-policy input ${i.sp.in}`); if (i.sp.out) b.push(` service-policy output ${i.sp.out}`);
  return b;
}
const cmapCfg = d => Object.entries(d.cmaps).flatMap(([n, cm]) => [`class-map ${cm.any ? 'match-any' : 'match-all'} ${n}`, ...(cm.desc ? [` description ${cm.desc}`] : []), ...cm.m.map(m => ' ' + matchCfg(m))]);
const pmapCfg = d => Object.entries(d.pmaps).flatMap(([n, pm]) => [`policy-map ${n}`, ...(pm.desc ? [` description ${pm.desc}`] : []), ...pm.cls.flatMap(c => [` class ${c.name}`, ...classCfg(c).map(l => '  ' + l)])]);
const aclCfg = d => Object.entries(d.acls).flatMap(([n, a]) => [`ip access-list extended ${n}`, ...a.rules.map(r => r.remark ? ` ${r.seq} remark ${r.remark}` : ` ${r.seq} ${aceText(r)}`)]);
const wrapCfg = b => ['Building configuration...', '', `Current configuration : ${b.join('\n').length + 1} bytes`, ...b].join('\n');
function runCfg(L, d) {
  const c = clk(L), o = ['!', `! Last configuration change at ${two(c.h)}:${two(c.m)}:${two(c.s)} CET Tue Mar 9 2027 by quentin`, '!', 'version 17.12', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', '!', `hostname ${d.host}`, '!', 'boot-start-marker', 'boot-end-marker', '!'];
  for (const b of [cmapCfg(d), pmapCfg(d), ...Object.keys(d.ifs).map(n => ifBlock(d, n)), aclCfg(d)]) if (b.length) o.push(...b, '!');
  o.push('line con 0', ' logging synchronous', ' stopbits 1', 'line vty 0 4', ' login local', ' transport input ssh', '!', 'end'); return wrapCfg(o);
}
// show running-config [interface X | class-map [NOM] | policy-map [NOM]]
function showRun(S, a) {
  const d = R(S), w = (a[0] || '').toLowerCase(); ev(S.L, 'run', { d: S.rn, w });
  if (!w) return runCfg(S.L, d);
  if ('interface'.startsWith(w)) { if (!a[1]) return INC; const n = normIf(a.slice(1).join('')); if (!n || !d.ifs[n]) return { caret: 1 }; return wrapCfg(['!', ...ifBlock(d, n), 'end']); }
  const pick = (l, re) => { if (!a[1]) return l; const s = l.findIndex(x => re.test(x) && x.split(' ').pop() === a[1]); if (s < 0) return []; let e = s + 1; while (e < l.length && /^\s/.test(l[e])) e++; return l.slice(s, e); };
  if (w.length > 1 && 'class-map'.startsWith(w)) return wrapCfg(['!', ...pick(cmapCfg(d), /^class-map/), '!', 'end']);
  if (w.length > 1 && 'policy-map'.startsWith(w)) return wrapCfg(['!', ...pick(pmapCfg(d), /^policy-map/), '!', 'end']);
  return { caret: 0 };
}

// ---------------------------------------------------------------- configuration : interfaces
function eachIf(S, fn) { const d = R(S); for (const n of S.ifs) { const r = fn(d.ifs[n], n); if (typeof r === 'string' && r) return r; } return ''; }
function cfgInterface(S, a) {
  const d = R(S); if (!a.length) return INC;
  const n = normIf(a.join('')); if (!n) return { caret: 0 };
  if (!d.ifs[n]) return d.sw ? { caret: 0 } : '% Invalid input detected: interface ' + n + ' does not exist on this platform';
  S.mode = 'if'; S.ifs = [n]; return '';
}
function cfgRange(S, a) {
  const d = R(S); if (!a.length) return INC; const list = [];
  for (const part of a.join(' ').split(',')) {
    const m = part.trim().match(/^(\S+?)\s*-\s*(\d+)$/) || part.trim().match(/^(\S+)$/); if (!m) return { caret: 0 };
    const first = normIf(m[1].replace(/\s+/g, '')); if (!first || !d.ifs[first]) return { caret: 0 };
    const base = first.replace(/\d+$/, ''), lo = +first.match(/(\d+)$/)[1], hi = m[2] ? +m[2] : lo; if (hi < lo) return { caret: 0 };
    for (let k = lo; k <= hi; k++) { const n = base + k; if (!d.ifs[n]) return { caret: 0 }; list.push(n); }
  }
  S.mode = 'ifr'; S.ifs = list; return '';
}
function admission(d, pname, C, ifn) {
  const pm = d.pmaps[pname]; if (!pm) return '';
  let used = 0;
  for (const c of polClasses(pm)) {
    let req = 0;
    if (c.prio && (c.prio.kbps || c.prio.pct)) req = c.prio.kbps ? c.prio.kbps * 1000 : C * c.prio.pct / 100;
    if (c.bw) req = c.bw.kbps ? c.bw.kbps * 1000 : C * c.bw.pct / 100;
    if (req && used + req > C + 1) return `% I/f ${ifn} class ${c.name} requested bandwidth ${Math.round(req / 1000)} (kbps), available only ${Math.max(0, Math.round((C - used) / 1000))} (kbps)`;
    used += req;
    if (c.child) { const sub = admission(d, c.child, c.shape ? shapeRate(c, C) : C, ifn); if (sub) return sub; }
  }
  return '';
}
function cfgServicePolicy(S, a, neg) {
  const d = R(S); const w = (a[0] || '').toLowerCase();
  const dir = w.length > 1 && 'input'.startsWith(w) ? 'in' : w.length > 1 && 'output'.startsWith(w) ? 'out' : null;
  if (!dir) return a.length ? { caret: 0 } : INC;
  const name = a[1]; if (!name) return INC;
  if (neg) return eachIf(S, (i, n) => { if (i.sp[dir] !== name) return `% Policy map ${name} is not attached to ${n} in the ${dir === 'in' ? 'input' : 'output'} direction`; i.sp[dir] = null; d.att[n + '|' + dir] = S.L.t; });
  if (!d.pmaps[name]) return `% policy map ${name} not configured`;
  if (dir === 'in' && polHasQueuing(d, name)) return `% Queueing actions are not supported in the input direction (policy-map ${name})`;
  return eachIf(S, (i, n) => {
    if (i.sp[dir] && i.sp[dir] !== name) return `% Policy map ${i.sp[dir]} is already attached`;
    if (dir === 'out') { const adm = admission(d, name, i.speed * 1000, n); if (adm) return adm; }
    i.sp[dir] = name; d.att[n + '|' + dir] = S.L.t;
  });
}
function polUsed(d, name) {
  for (const [n, i] of Object.entries(d.ifs)) if (i.sp.in === name || i.sp.out === name) return n;
  for (const pm of Object.values(d.pmaps)) if (pm.cls.some(c => c.child === name)) return 'parent';
  return null;
}
// ---------------------------------------------------------------- configuration : class-map / policy-map
function cfgClassMap(S, a, neg) {
  const d = R(S); let any = false, k = 0;
  if (a[0] && /^match-(any|all)$/i.test(a[0])) { any = /any/i.test(a[0]); k = 1; }
  if (a[0] && /^type$/i.test(a[0])) return { caret: 0 };
  const name = a[k]; if (!name) return INC; if (a[k + 1]) return { caret: k + 1 };
  if (name === 'class-default') return '% class-default is a well-known class and is not configurable under class-map';
  if (neg) { if (Object.values(d.pmaps).some(pm => pm.cls.some(c => c.name === name)) || Object.values(d.cmaps).some(c => c.m.some(m => m.t === 'cmap' && m.v === name))) return `% Class-map ${name} is being used`; delete d.cmaps[name]; return ''; }
  if (d.cmaps[name] && k) d.cmaps[name].any = any;
  d.cmaps[name] = d.cmaps[name] || { any, m: [], desc: '' };
  S.ctx = name; S.mode = 'cmap'; return '';
}
// match [not] … : le critère est lu ici, la négation « no » le retire
function cfgMatch(S, a, neg, isNot) {
  const d = R(S), cm = d.cmaps[S.ctx]; if (!cm) return ''; const w = (a[0] || '').toLowerCase(), pre = s => w.length > 1 && s.startsWith(w);
  const put = m => { if (isNot) m.neg = true; const same = x => JSON.stringify(x) === JSON.stringify(m), k = cm.m.findIndex(same); if (neg) { if (k < 0) return '% Match criterion not found'; cm.m.splice(k, 1); return ''; } if (k < 0) cm.m.push(m); return ''; };
  if (!w) return INC;
  let k = 1, ip = false, key = w; if (w === 'ip') { ip = true; k = 2; key = (a[1] || '').toLowerCase(); if (!key) return INC; }
  const val = (fn, max) => { if (!a[k]) return INC; const v = []; for (let j = k; j < a.length; j++) { const x = fn(a[j]); if (x == null || v.length >= max) return { caret: j }; v.push(x); } return v; };
  if (key.length > 1 && 'dscp'.startsWith(key)) { const v = val(dscpParse, 8); return Array.isArray(v) ? put({ t: 'dscp', v, ...(ip ? { ip } : {}) }) : v; }
  if (key.length > 2 && 'precedence'.startsWith(key)) { const v = val(x => PRECV(x), 4); return Array.isArray(v) ? put({ t: 'prec', v, ...(ip ? { ip } : {}) }) : v; }
  if (ip) return { caret: 1 };
  if (w === 'any') return put({ t: 'any' });
  if (pre('cos')) { const v = val(x => num(x, 0, 7), 4); return Array.isArray(v) ? put({ t: 'cos', v }) : v; }
  if (pre('qos-group')) { const v = num(a[1], 0, 99); return v == null ? (a[1] ? { caret: 1 } : INC) : put({ t: 'qg', v }); }
  if (pre('class-map')) { if (!a[1]) return INC; if (!d.cmaps[a[1]] || a[1] === S.ctx) return `% Class-map ${a[1]} not configured`; return put({ t: 'cmap', v: a[1] }); }
  if (pre('access-group')) { if (!a[1]) return INC; if (/^name$/i.test(a[1])) return a[2] ? put({ t: 'acl', v: a[2] }) : INC; const id = num(a[1], 1, 2799); return id == null ? { caret: 1 } : put({ t: 'acl', v: String(id) }); }
  if (pre('protocol')) {
    if (d.sw) return { caret: 1 }; const p = (a[1] || '').toLowerCase(); if (!p) return INC;
    if (p === 'attribute') { const at = Object.keys(ATTR).find(x => a[2] && x.startsWith(a[2].toLowerCase())); if (!at) return a[2] ? { caret: 2 } : INC; const v = (a[3] || '').toLowerCase(); if (!ATTR[at].includes(v)) return a[3] ? { caret: 3 } : INC; return put({ t: 'attr', k: at, v }); }
    if (!NBARP.includes(p)) return { caret: 1 }; const s = (a[2] || '').toLowerCase(); if (s && !(p === 'rtp' && /^(audio|video)$/.test(s))) return { caret: 2 }; return put({ t: 'proto', v: s ? p + ' ' + s : p });
  }
  return { caret: 0 };
}
const PRECN = ['routine', 'priority', 'immediate', 'flash', 'flash-override', 'critical', 'internet', 'network'];
const PRECV = w => { const s = String(w).toLowerCase(), k = PRECN.indexOf(s); return k >= 0 ? k : /^[0-7]$/.test(s) ? +s : null; };
function cfgPolicyMap(S, a, neg) {
  const d = R(S); const name = a[0]; if (!name) return INC; if (/^type$/i.test(name)) return { caret: 0 };
  if (neg) { if (polUsed(d, name)) return `% Policy-map ${name} is being used`; delete d.pmaps[name]; return ''; }
  d.pmaps[name] = d.pmaps[name] || { cls: [], desc: '' }; S.ctx = name; S.mode = 'pmap'; return '';
}
function cfgPolClass(S, a, neg) {
  const d = R(S); const pm = d.pmaps[S.ctx]; const name = a[0]; if (!name) return INC; if (a[1]) return { caret: 1 };
  if (neg) { const k = pm.cls.findIndex(c => c.name === name); if (k < 0) return `% Class ${name} not found in policy-map ${S.ctx}`; pm.cls.splice(k, 1); return ''; }
  if (name !== 'class-default' && !d.cmaps[name]) return `% class map ${name} not configured`;
  let c = pm.cls.find(x => x.name === name);
  // une nouvelle classe se place à la fin, mais toujours avant class-default
  if (!c) { c = mkPolClass(name); const def = pm.cls.findIndex(x => x.name === 'class-default'); if (def >= 0 && name !== 'class-default') pm.cls.splice(def, 0, c); else pm.cls.push(c); }
  S.cls = name; S.mode = 'pmapc'; return '';
}
const PC = S => { const pm = R(S).pmaps[S.ctx]; return pm && pm.cls.find(c => c.name === S.cls); };
function num(w, lo, hi) { if (w == null || !/^\d+$/.test(w)) return null; const v = +w; return v >= lo && v <= hi ? v : null; }
const pfx = (w, s, n = 2) => !!w && w.length >= n && s.startsWith(w.toLowerCase());
function cfgPriority(S, a, neg) {
  const c = PC(S); if (!c) return '';
  if (neg) { c.prio = null; return ''; }
  if (c.bw || c.bwr) return '% bandwidth and priority are mutually exclusive in a class';
  if (c.name === 'class-default') return '% priority is not supported in class-default';
  let k = 0, level = null;
  if (pfx(a[0], 'level')) { level = num(a[1], 1, 2); if (level == null) return a[1] ? { caret: 1 } : INC; k = 2; }
  if (!a[k]) { c.prio = { level }; return ''; }
  if (pfx(a[k], 'percent')) { const p = num(a[k + 1], 1, 100); if (p == null) return a[k + 1] ? { caret: k + 1 } : INC; c.prio = { pct: p, level }; return ''; }
  const kb = num(a[k], 8, 10000000); if (kb == null) return { caret: k };
  const burst = a[k + 1] ? num(a[k + 1], 32, 2000000) : null; if (a[k + 1] && burst == null) return { caret: k + 1 };
  c.prio = { kbps: kb, burst, level }; return '';
}
function cfgBandwidth(S, a, neg) {
  const c = PC(S); if (!c) return ''; const w = (a[0] || '').toLowerCase();
  if (neg) { if (pfx(w, 'remaining')) c.bwr = null; else c.bw = null; return ''; }
  if (c.prio) return '% bandwidth and priority are mutually exclusive in a class';
  if (!w) return INC;
  if (pfx(w, 'remaining')) {
    if (pfx(a[1], 'percent')) { const p = num(a[2], 1, 100); if (p == null) return a[2] ? { caret: 2 } : INC; c.bwr = { pct: p }; c.bw = null; return ''; }
    if (pfx(a[1], 'ratio')) { const r = num(a[2], 1, 1000); if (r == null) return a[2] ? { caret: 2 } : INC; c.bwr = { ratio: r }; c.bw = null; return ''; }
    return a[1] ? { caret: 1 } : INC;
  }
  if (pfx(w, 'percent')) { const p = num(a[1], 1, 100); if (p == null) return a[1] ? { caret: 1 } : INC; c.bw = { pct: p }; c.bwr = null; return ''; }
  const kb = num(a[0], 8, 10000000); if (kb == null) return { caret: 0 }; c.bw = { kbps: kb }; c.bwr = null; return '';
}
// random-detect [dscp-based | precedence-based | dscp X min max [mpd] | precedence N min max [mpd] | ecn]
function cfgWred(S, a, neg) {
  const c = PC(S); if (!c) return ''; const w = (a[0] || '').toLowerCase();
  if (neg) { if (w === 'dscp' || w === 'precedence') { const v = w === 'dscp' ? dscpParse(a[1]) : PRECV(a[1]); if (v == null) return a[1] ? { caret: 1 } : INC; if (c.wt) delete c.wt[v]; return ''; } if (w === 'ecn') { c.ecn = false; return ''; } c.wred = null; c.wt = {}; c.ecn = false; return ''; }
  if (c.prio) return '% random-detect is not supported in a priority class';
  if (!(c.bw || c.bwr || c.shape || c.fq || c.name === 'class-default')) return '% random-detect requires bandwidth, shape or fair-queue in this class';
  const mode = m => { if (c.wred !== m) { c.wred = m; c.wt = {}; } c.wt = c.wt || {}; };
  if (!w || (w.length > 4 && 'precedence-based'.startsWith(w) && w !== 'precedence')) { mode('precedence'); return ''; }
  if (w !== 'dscp' && w.length > 4 && 'dscp-based'.startsWith(w)) { mode('dscp'); return ''; }
  if (w === 'ecn') { if (!c.wred) mode('precedence'); c.ecn = true; return ''; }
  if (w === 'dscp' || w === 'precedence') {
    const v = w === 'dscp' ? dscpParse(a[1]) : PRECV(a[1]); if (v == null) return a[1] ? { caret: 1 } : INC;
    const mn = num(a[2], 1, 32768), mx = num(a[3], 1, 32768), mp = a[4] ? num(a[4], 1, 65535) : 10;
    if (mn == null) return a[2] ? { caret: 2 } : INC; if (mx == null) return a[3] ? { caret: 3 } : INC; if (mp == null) return { caret: 4 };
    if (mn >= mx) return '% Minimum threshold must be less than maximum threshold';
    const kind = w === 'dscp' ? 'dscp' : 'precedence'; if (c.wred && c.wred !== kind) return `% random-detect is ${c.wred}-based in this class`;
    mode(kind); c.wt[v] = [mn, mx, mp]; return '';
  }
  return { caret: 0 };
}
function parseAct(a, k) {
  const w = (a[k] || '').toLowerCase();
  if (pfx(w, 'transmit')) return { act: { a: 'transmit' }, k: k + 1 };
  if (pfx(w, 'drop')) return { act: { a: 'drop' }, k: k + 1 };
  if (w === 'set-dscp-transmit' && pfx(a[k + 1], 'dscp') && pfx(a[k + 2], 'table')) return a[k + 3] ? { act: { a: 'set-dscp-transmit', v: 8, tb: a[k + 3] }, k: k + 4 } : { err: k + 3 }; // table-map : ici, tout devient CS1
  if (w === 'set-dscp-transmit') { const v = dscpParse(a[k + 1]); if (v == null) return { err: k + 1 }; return { act: { a: 'set-dscp-transmit', v }, k: k + 2 }; }
  return { err: k };
}
const POLW = ['conform-action', 'exceed-action', 'violate-action'];
function cfgPolice(S, a, neg) {
  const c = PC(S); if (!c) return '';
  if (neg) { c.police = null; return ''; }
  if (!a.length) return INC;
  const p = { cir: null, pct: null, pir: null, ppct: null, bc: null, be: null, conform: { a: 'transmit' }, exceed: { a: 'drop' }, violate: null };
  let k = 0, pos = 0, inline = false;
  const rate = (key, pk) => { if (pfx(a[k + 1], 'percent')) { const v = num(a[k + 2], 1, 100); if (v == null) return a[k + 2] ? { caret: k + 2 } : INC; p[pk] = v; k += 3; return null; } const v = num(a[k + 1], 8000, 10000000000); if (v == null) return a[k + 1] ? { caret: k + 1 } : INC; p[key] = v; k += 2; return null; };
  while (k < a.length) {
    const w = a[k].toLowerCase(); let e;
    if (w === 'cir') { if ((e = rate('cir', 'pct'))) return e; continue; }
    if (w === 'pir') { if ((e = rate('pir', 'ppct'))) return e; continue; }
    if (w === 'bc' || w === 'be') { const v = num(a[k + 1], 1000, 512000000); if (v == null) return a[k + 1] ? { caret: k + 1 } : INC; p[w] = v; k += 2; continue; }
    const act = w.length > 1 && POLW.find(x => x.startsWith(w));
    if (act) { const r = parseAct(a, k + 1); if (r.err != null) return a[r.err] ? { caret: r.err } : INC; p[act.split('-')[0]] = r.act; k = r.k; inline = true; continue; }
    if (/^\d+$/.test(w) && pos < 3) { const v = +w; if (pos === 0) { if (v < 8000) return { caret: k }; p.cir = v; } else p[pos === 1 ? 'bc' : 'be'] = v; pos++; k++; continue; }
    return { caret: k };
  }
  if (p.cir == null && p.pct == null) return INC;
  if (p.pir != null && p.pir < p.cir) return '% PIR must be greater than or equal to CIR';
  // deux vitesses : la troisième couleur existe d'office, et elle est jetée par défaut
  if ((p.pir || p.ppct) && !p.violate) p.violate = { a: 'drop' };
  c.police = p; if (!inline) S.mode = 'police';
  return '';
}
function cfgPolAct(S, a, neg, which) {
  const c = PC(S); if (!c || !c.police) return '';
  if (neg) { c.police[which] = which === 'conform' ? { a: 'transmit' } : which === 'exceed' || c.police.pir ? { a: 'drop' } : null; return ''; }
  const r = parseAct(a, 0); if (r.err != null) return a[r.err] ? { caret: r.err } : INC; if (r.k < a.length) return { caret: r.k };
  c.police[which] = r.act; return '';
}
function cfgShape(S, a, neg) {
  const c = PC(S); if (!c) return '';
  if (neg) { c.shape = null; return ''; }
  if (!pfx(a[0], 'average')) return a[0] ? { caret: 0 } : INC;
  if (pfx(a[1], 'percent')) { const p = num(a[2], 1, 100); if (p == null) return a[2] ? { caret: 2 } : INC; c.shape = { pct: p }; return ''; }
  const v = num(a[1], 8000, 10000000000); if (v == null) return a[1] ? { caret: 1 } : INC;
  const bc = a[2] ? num(a[2], 256, 800000000) : null, be = a[3] ? num(a[3], 0, 800000000) : null; if (a[2] && bc == null) return { caret: 2 }; if (a[3] && be == null) return { caret: 3 };
  c.shape = { avg: v, bc, be }; return '';
}
function cfgSet(S, a, neg) {
  const c = PC(S); if (!c) return ''; let k = 0; if (/^ip$/i.test(a[0] || '')) k = 1; const w = (a[k] || '').toLowerCase(); if (!w) return INC;
  if (pfx(w, 'dscp') || pfx(w, 'precedence', 3)) { const pr = !pfx(w, 'dscp'); if (neg) { c.set = null; return ''; } const v = pr ? PRECV(a[k + 1]) : dscpParse(a[k + 1]); if (v == null) return a[k + 1] ? { caret: k + 1 } : INC; c.set = pr ? v << 3 : v; c.setK = pr ? 'prec' : k ? 'ip dscp' : 'dscp'; return ''; }
  if (k) return { caret: 1 };
  if (pfx(w, 'cos')) { if (neg) { c.setCos = null; return ''; } const v = num(a[1], 0, 7); if (v == null) return a[1] ? { caret: 1 } : INC; c.setCos = v; return ''; }
  if (pfx(w, 'qos-group')) { if (neg) { c.setQg = null; return ''; } const v = num(a[1], 0, 99); if (v == null) return a[1] ? { caret: 1 } : INC; c.setQg = v; return ''; }
  return { caret: k };
}
function cfgChild(S, a, neg) {
  const d = R(S), c = PC(S); if (!c) return '';
  if (neg) { c.child = null; return ''; }
  const n = a[0]; if (!n) return INC; if (/^(input|output)$/i.test(n)) return { caret: 0 };
  if (!d.pmaps[n]) return `% policy map ${n} not configured`;
  if (n === S.ctx) return '% A policy-map cannot be its own child';
  c.child = n; return '';
}
// ---------------------------------------------------------------- AutoQoS sur Catalyst 9000 : une commande, une politique complète
const AQ = 'AutoQos-4.0-';
const AQC = [['Voip-Data-CiscoPhone-Class', ['cos 5']], ['Voip-Signal-CiscoPhone-Class', ['cos 3']], ['Default-Class', ['access-group name AutoQos-4.0-Acl-Default']],
  ['Output-Priority-Queue', ['dscp cs4 cs5 ef', 'cos 5']], ['Output-Control-Mgmt-Queue', ['dscp cs2 cs3 cs6 cs7', 'cos 3']], ['Output-Multimedia-Conf-Queue', ['dscp af41 af42 af43', 'cos 4']], ['Output-Trans-Data-Queue', ['dscp af21 af22 af23', 'cos 2']], ['Output-Bulk-Data-Queue', ['dscp af11 af12 af13', 'cos 1']], ['Output-Scavenger-Queue', ['dscp cs1']], ['Output-Multimedia-Strm-Queue', ['dscp af31 af32 af33']]];
const TBL = 'exceed-action set-dscp-transmit dscp table policed-dscp';
const AQIN = { 'Voip-Data-CiscoPhone-Class': ['set dscp ef', `police cir 128000 bc 8000 conform-action transmit ${TBL}`], 'Voip-Signal-CiscoPhone-Class': ['set dscp cs3', `police cir 32000 bc 8000 conform-action transmit ${TBL}`], 'Default-Class': ['set dscp default', `police cir 10000000 bc 8000 conform-action transmit ${TBL}`] };
const AQOUT = [['Output-Priority-Queue', ['priority level 1 percent 30']], ...[['Control-Mgmt', 10], ['Multimedia-Conf', 10], ['Trans-Data', 10], ['Bulk-Data', 4], ['Scavenger', 1], ['Multimedia-Strm', 10]].map(([n, p]) => [`Output-${n}-Queue`, [`bandwidth remaining percent ${p}`, 'queue-buffers ratio 10']])];
// la configuration est écrite par la CLI elle-même : elle s'affiche, se compte et se modifie comme une politique saisie à la main
function autoQos(S, a, neg) {
  const d = R(S), w = (a[0] || '').toLowerCase();
  if (neg) return eachIf(S, i => { if (i.aq) { i.aq = false; i.tdev = false; i.sp.in = i.sp.out = null; } });
  if (!w) return INC; if (!'cisco-phone'.startsWith(w)) return { caret: 0 };
  const X = iosSession(S.L, S.rn); X.mode = 'conf'; const q = S.L.quiet; S.L.quiet = true; const run = l => iosExec(X, l, true);
  if (!d.pmaps[AQ + 'Output-Policy']) {
    run('ip access-list extended AutoQos-4.0-Acl-Default'); run('permit ip any any');
    AQC.forEach(([n, m]) => { run(`class-map match-any ${AQ}${n}`); m.forEach(x => run('match ' + x)); });
    run(`policy-map ${AQ}CiscoPhone-Input-Policy`); Object.entries(AQIN).forEach(([n, l]) => { run(`class ${AQ}${n}`); l.forEach(run); });
    run(`policy-map ${AQ}Output-Policy`); AQOUT.forEach(([n, l]) => { run(`class ${AQ}${n}`); l.forEach(run); }); ['class class-default', 'bandwidth remaining percent 25', 'queue-buffers ratio 25'].forEach(run);
  }
  S.L.quiet = q; return eachIf(S, (i, n) => { i.aq = true; i.tdev = true; i.sp.in = AQ + 'CiscoPhone-Input-Policy'; i.sp.out = AQ + 'Output-Policy'; d.att[n + '|in'] = d.att[n + '|out'] = S.L.t; });
}
function showAuto(S, a) {
  const d = R(S); let n = Object.keys(d.ifs); if (a.length) { if (!pfx(a[0], 'interface', 3)) return { caret: 0 }; if (a[1]) { const x = normIf(a.slice(1).join('')); if (!x || !d.ifs[x]) return { caret: 1 }; n = [x]; } }
  return n.filter(x => d.ifs[x].aq).map(x => `${x}\nauto qos voip cisco-phone`).join('\n\n') || 'AutoQoS not enabled on any interface';
}

// ---------------------------------------------------------------- configuration : ACL
function cfgAclName(S, a, neg) {
  const d = R(S); const t = (a[0] || '').toLowerCase();
  if (!t) return INC; if (t !== 'extended') return t === 'standard' ? '% Standard access-lists are not used in this lab: use ip access-list extended' : { caret: 0 };
  const n = a[1]; if (!n) return INC;
  if (neg) { delete d.acls[n]; return ''; }
  d.acls[n] = d.acls[n] || { rules: [] }; S.ctx = n; S.mode = 'acl'; return '';
}
function aclAdd(S, name, toks, seq) {
  const d = R(S); const acl = d.acls[name]; if (!acl) return '';
  if (/^remark$/i.test(toks[0])) { const s = seq || (acl.rules.length ? acl.rules[acl.rules.length - 1].seq + 10 : 10); acl.rules.push({ seq: s, remark: toks.slice(1).join(' ') }); acl.rules.sort((x, y) => x.seq - y.seq); return ''; }
  const r = parseAce(toks); if (r.err != null) return r.err < 0 ? INC : { caret: r.err };
  const s = seq || (acl.rules.length ? acl.rules[acl.rules.length - 1].seq + 10 : 10);
  if (acl.rules.some(x => x.seq === s)) return '% Duplicate sequence number';
  if (acl.rules.some(x => !x.remark && aceText(x) === aceText(r.r))) return '% Duplicate entry';
  r.r.seq = s; acl.rules.push(r.r); acl.rules.sort((x, y) => x.seq - y.seq); return '';
}
// ---------------------------------------------------------------- ping / traceroute (routeur)
function reachable(L, d, ip) {
  if (Object.values(d.ifs).some(i => i.ip && i.ip.split('/')[0] === ip)) return 'self';
  const n = ip2n(ip); if (n == null) return null;
  const mine = d.site === 'siege' ? '10.10.' : '10.60.', other = d.site === 'siege' ? '10.60.' : '10.10.';
  if (ip.startsWith(mine)) return 'lan';
  if (ip === '172.16.9.1' || ip === '172.16.9.2' || ip.startsWith(other)) return d.ifs[WAN].shut ? null : 'wan';
  return null;
}
function pingRun(S, o) {
  const L = S.L, d = R(S); const n = o.rep || 5, size = o.size || 100;
  const head = `Type escape sequence to abort.\nSending ${n}, ${size}-byte ICMP Echos to ${o.ip}, timeout is ${o.to || 2} seconds:`;
  const rch = reachable(L, d, o.ip);
  if (!rch) return `${head}\n${'.'.repeat(n)}\nSuccess rate is 0 percent (0/${n})`;
  let rtt = 1, loss = 0, jit = 0.3;
  if (rch === 'wan') {
    const src = d.ifs[WAN].ip.split('/')[0];
    const a = probe(L, { dir: d.name, dscp: (o.tos || 0) >> 2, src, dst: o.ip, proto: 'icmp', local: true });
    const b = probe(L, { dir: peerOf(d.name), dscp: (o.tos || 0) >> 2, src: o.ip, dst: src, proto: 'icmp', local: true });
    rtt = 2 * prop + a.q + b.q; jit = a.j + b.j; loss = 1 - (1 - a.loss) * (1 - b.loss);
  }
  const ok = Math.max(0, n - Math.round(n * loss)); let marks = ''; for (let k = 0; k < n; k++) marks += k < n - (n - ok) ? '!' : '.';
  ev(L, 'ping', { d: d.name, ip: o.ip, tos: o.tos || 0, ok, n, rtt });
  const mn = Math.max(1, Math.round(rtt - jit)), mx = Math.round(rtt + jit * 2 + 1);
  return `${head}\n${marks}\nSuccess rate is ${Math.round(ok / n * 100)} percent (${ok}/${n})${ok ? `, round-trip min/avg/max = ${mn}/${Math.round(rtt)}/${mx} ms` : ''}`;
}
function doPing(S, a) {
  if (!a.length) {
    const st = { ip: null, rep: 5, size: 100, to: 2, tos: 0 };
    const q = [
      ['Protocol [ip]: ', v => (!v || /^ip$/i.test(v)) ? null : '% Unknown protocol - "' + v + '", type "ping ?" for help'],
      ['Target IP address: ', v => { if (ip2n(v) == null) return '% Bad IP address'; st.ip = v; return null; }],
      ['Repeat count [5]: ', v => { if (v) { const x = num(v, 1, 2147483647); if (x == null) return '% A decimal number between 1 and 2147483647.'; st.rep = x; } return null; }],
      ['Datagram size [100]: ', v => { if (v) { const x = num(v, 36, 18024); if (x == null) return '% A decimal number between 36 and 18024.'; st.size = x; } return null; }],
      ['Timeout in seconds [2]: ', v => { if (v) { const x = num(v, 0, 3600); if (x == null) return '% A decimal number between 0 and 3600.'; st.to = x; } return null; }],
      ['Extended commands [n]: ', v => /^y/i.test(v) ? null : 'DONE'],
      ['Source address or interface: ', () => null],
      ['Type of service [0]: ', v => { if (v) { const x = num(v, 0, 255); if (x == null) return '% A decimal number between 0 and 255.'; st.tos = x; } return null; }],
      ['Set DF bit in IP header? [no]: ', () => null], ['Validate reply data? [no]: ', () => null], ['Data pattern [0x0000ABCD]: ', () => null],
      ['Loose, Strict, Record, Timestamp, Verbose[none]: ', () => null], ['Sweep range of sizes [n]: ', () => 'DONE'],
    ];
    let k = 0;
    const next = () => { if (k >= q.length) return pingRun(S, st); const [p, f] = q[k]; S.pending = v => { const r = f(v); if (r === 'DONE') return pingRun(S, st); if (r) return r; k++; const nx = next(); return nx; }; return { ask: p }; };
    return next();
  }
  const o = { ip: a[0], rep: 5, size: 100 }; if (ip2n(a[0]) == null) return '% Unrecognized host or address, or protocol not running.';
  for (let k = 1; k < a.length; k++) {
    const w = a[k].toLowerCase();
    if (w === 'repeat') { const v = num(a[k + 1], 1, 2147483647); if (v == null) return a[k + 1] ? { caret: k + 1 } : INC; o.rep = v; k++; }
    else if (w === 'size') { const v = num(a[k + 1], 36, 18024); if (v == null) return a[k + 1] ? { caret: k + 1 } : INC; o.size = v; k++; }
    else if (w === 'source') { if (!a[k + 1]) return INC; k++; }
    else if (w === 'timeout') { const v = num(a[k + 1], 0, 3600); if (v == null) return { caret: k + 1 }; o.to = v; k++; }
    else if (w === 'df-bit') { /* rien */ }
    else return { caret: k };
  }
  return pingRun(S, o);
}
function doTrace(S, a) {
  const L = S.L, d = R(S); const ip = a[0]; if (!ip) return INC; if (ip2n(ip) == null) return '% Unrecognized host or address, or protocol not running.';
  const rch = reachable(L, d, ip); const head = `Type escape sequence to abort.\nTracing the route to ${ip}\nVRF info: (vrf in name/id, vrf out name/id)`;
  if (!rch) return `${head}\n  1  *  *  * \n  2  *  *  * \n  3  *  *  * `;
  if (rch !== 'wan') return `${head}\n  1 ${ip} 1 msec 1 msec 1 msec`;
  const p = probe(L, { dir: d.name, dscp: 0, src: d.ifs[WAN].ip.split('/')[0], dst: ip, proto: 'udp', local: true });
  const r = Math.round(2 * prop + p.q);
  const gw = d.site === 'siege' ? '172.16.9.2' : '172.16.9.1';
  return `${head}\n  1 ${gw} ${r} msec ${r + 1} msec ${r} msec` + (ip !== gw ? `\n  2 ${ip} ${r + 1} msec ${r + 2} msec ${r + 1} msec` : '');
}

// ---------------------------------------------------------------- tables de commandes par mode
const ISR = ['isr'], C93 = ['c9300'];
const DIRS = [['input', 'Assign policy-map to the input of an interface'], ['output', 'Assign policy-map to the output of an interface']];
const POLSUB = [['transmit', 'transmit packet'], ['drop', 'drop packet'], ['set-dscp-transmit', 'set dscp and send it']];
const MSUB = [['access-group', 'Access group'], ['any', 'Any packets'], ['class-map', 'Class map'], ['cos', 'IEEE 802.1Q/ISL class of service/user priority values'], ['dscp', 'Match DSCP in IPv4 and IPv6 packets'], ['ip', 'IP specific values'], ['not', 'Negate this match result'], ['precedence', 'Match Precedence in IPv4 and IPv6 packets'], ['protocol', 'Protocol'], ['qos-group', 'Qos-group']];
const SHOW = [
  C_('show running-config', (S, a) => showRun(S, a), { rest: 1, sub: [['interface', 'Show interface configuration'], ['class-map', 'Show class-map configuration'], ['policy-map', 'Show policy-map configuration']] }),
  C_('show startup-config', S => R(S).saved ? runCfg(S.L, R(S)).replace(/^Building.*\n\nCurrent configuration/, 'Using') : 'startup-config is older than running-config (use write memory)'),
  C_('show version', S => showVersion(S)), C_('show clock', S => showClock(S)), C_('show logging', S => showLog(S)),
  C_('show policy-map', (S, a) => showPmap(S, a), { rest: 1, ph: 'WORD' }),
  C_('show policy-map interface', (S, a) => showPmapIf(S, a), { rest: 1, ph: IFPH, sub: [['input', 'Input policy'], ['output', 'Output policy'], ['class', 'Show statistics for individual class']] }),
  C_('show class-map', (S, a) => showCmap(S, a), { rest: 1, ph: 'WORD' }),
  C_('show ip access-lists', (S, a) => showAcl(S, a), { rest: 1, ph: 'WORD' }), C_('show access-lists', (S, a) => showAcl(S, a), { rest: 1, ph: 'WORD' }),
  C_('show interfaces', (S, a) => showIfs(S, a), { rest: 1, ph: IFPH }), C_('show auto qos', (S, a) => showAuto(S, a), { rest: 1, sub: [['interface', 'Interface name']], only: C93 }),
  C_('show interfaces status', S => showIfStatus(S), { only: C93 }),
  C_('show ip interface brief', S => showIpBrief(S)), C_('show cdp neighbors', S => showCdp(S), { rest: 1 }),
  C_('show ip nbar protocol-discovery', (S, a) => showNbar(S, a), { rest: 1, sub: [['interface', 'Specify an interface'], ['top-n', 'Show top N protocols']], only: ISR }),
  C_('show ip nbar protocol-attribute', (S, a) => showNbarAttr(S, a), { rest: 1, ph: 'WORD', only: ISR }),
];
const EXEC_COMMON = [...SHOW, C_('ping', (S, a) => doPing(S, a), { rest: 1, ph: 'WORD', only: ISR }), C_('traceroute', (S, a) => doTrace(S, a), { rest: 1, ph: 'WORD', only: ISR }), C_('terminal length', () => '', { rest: 1, ph: '<0-512>' })];
const kwIf = (S, a, w) => !a[0] ? INC : w.startsWith(a[0].toLowerCase()) ? null : { caret: 0 };
const IFCMD = [
  C_('description', (S, a, n) => eachIf(S, i => { i.desc = n ? '' : a.join(' '); }), { rest: 1, ph: 'LINE' }),
  C_('shutdown', (S, a, n) => eachIf(S, (i, nm) => { if (i.shut === !n) return; i.shut = !n; emit(S.L, S.rn, `${stamp(S.L)}: %LINK-5-CHANGED: Interface ${nm}, changed state to ${n ? 'up' : 'administratively down'}`); emit(S.L, S.rn, `${stamp(S.L)}: %LINEPROTO-5-UPDOWN: Line protocol on Interface ${nm}, changed state to ${n ? 'up' : 'down'}`); })),
  C_('service-policy', (S, a, n) => cfgServicePolicy(S, a, n), { rest: 1, sub: DIRS }),
  C_('bandwidth', (S, a, n) => { if (n) return eachIf(S, i => { i.bw = null; }); const v = num(a[0], 1, 100000000); if (v == null) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { i.bw = v; }); }, { rest: 1, ph: '<1-100000000>' }),
  C_('load-interval', (S, a, n) => { if (n) return eachIf(S, i => { i.load = 300; }); const v = num(a[0], 30, 600); if (v == null || v % 30) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { i.load = v; }); }, { rest: 1, ph: '<30-600>' }),
  C_('ip address', (S, a, n) => { if (n) return eachIf(S, i => { i.ip = null; }); const ip = ip2n(a[0] || ''), l = mask2len(a[1] || ''); if (ip == null || l == null) return a.length < 2 ? INC : { caret: ip == null ? 0 : 1 }; return eachIf(S, i => { i.ip = `${a[0]}/${l}`; }); }, { rest: 1, ph: 'A.B.C.D A.B.C.D', only: ISR }),
  C_('negotiation auto', () => '', { only: ISR }),
  C_('ip nbar protocol-discovery', (S, a, n) => eachIf(S, i => { i.nbar = !n; }), { only: ISR }),
  C_('trust device', (S, a, n) => { if (n) return eachIf(S, i => { i.tdev = false; }); return kwIf(S, a, 'cisco-phone') || eachIf(S, i => { i.tdev = true; }); }, { rest: 1, sub: [['cisco-phone', 'Cisco IP Phone']], only: C93 }),
  C_('auto qos voip', (S, a, n) => autoQos(S, a, n), { rest: 1, sub: [['cisco-phone', 'Trust the QoS marking of Cisco IP Phone']], only: C93 }),
  C_('switchport mode', (S, a) => { const w = (a[0] || '').toLowerCase(); if (!w) return INC; if (!['access', 'trunk'].some(x => x.startsWith(w))) return { caret: 0 }; return eachIf(S, i => { i.mode = 'access'.startsWith(w) ? 'access' : 'trunk'; }); }, { rest: 1, sub: [['access', 'Set trunking mode to ACCESS unconditionally'], ['trunk', 'Set trunking mode to TRUNK unconditionally']], only: C93 }),
  C_('switchport access vlan', (S, a) => { const v = num(a[0], 1, 4094); if (v == null) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { i.vlan = v; }); }, { rest: 1, ph: '<1-4094>', only: C93 }),
  C_('switchport voice vlan', (S, a, n) => { if (n) return eachIf(S, i => { i.vvlan = null; }); const v = num(a[0], 1, 4094); if (v == null) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { i.vvlan = v; }); }, { rest: 1, ph: '<1-4094>', only: C93 }),
  C_('spanning-tree portfast', () => '', { rest: 1, only: C93 }),
  C_('exit', S => { S.mode = 'conf'; S.ifs = []; return ''; }),
];
const wrote = S => { R(S).saved = true; ev(S.L, 'save', { d: S.rn }); };
const cfgLog = S => { emit(S.L, S.rn, `${stamp(S.L)}: %SYS-5-CONFIG_I: Configured from console by console`); return ''; };
const PLAT = ['isr', 'c9300'];
const CMD = {
  exec: [...EXEC_COMMON, C_('enable', S => { S.mode = 'priv'; return ''; }), C_('exit', () => '')],
  priv: [...EXEC_COMMON,
    C_('enable', () => ''), C_('disable', S => { S.mode = 'exec'; return ''; }), C_('exit', S => { S.mode = 'exec'; return ''; }),
    C_('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
    C_('clear counters', S => { S.pending = v => { if (v && !/^y/i.test(v)) return ''; const d = R(S); for (const k of Object.keys(d.ifs)) { d.att[k + '|in'] = S.L.t; d.att[k + '|out'] = S.L.t; } emit(S.L, S.rn, `${stamp(S.L)}: %CLEAR-5-COUNTERS: Clear counter on all interfaces by console`); ev(S.L, 'clear', { d: S.rn }); return ''; }; return { ask: 'Clear "show interface" counters on all interfaces [confirm]' }; }, { rest: 1, ph: IFPH }),
    C_('copy running-config startup-config', S => { S.pending = () => { wrote(S); return '\nBuilding configuration...\n[OK]'; }; return { ask: 'Destination filename [startup-config]? ' }; }),
    C_('write memory', S => { wrote(S); return 'Building configuration...\n[OK]'; }), C_('write', S => { wrote(S); return 'Building configuration...\n[OK]'; }),
  ],
  conf: [
    C_('hostname', (S, a, n) => { if (n) { R(S).host = 'Router'; return ''; } if (!a[0]) return INC; R(S).host = a[0]; return ''; }, { rest: 1, ph: 'WORD' }),
    C_('interface', (S, a) => cfgInterface(S, a), { rest: 1, ph: IFPH }), C_('interface range', (S, a) => cfgRange(S, a), { rest: 1, ph: '<interface> - <n>' }),
    C_('class-map', (S, a, n) => cfgClassMap(S, a, n), { rest: 1, ph: 'WORD', sub: [['match-any', 'Logical-OR all matching statements under this classmap'], ['match-all', 'Logical-AND all matching statements under this classmap']] }),
    C_('policy-map', (S, a, n) => cfgPolicyMap(S, a, n), { rest: 1, ph: 'WORD' }),
    C_('ip access-list', (S, a, n) => cfgAclName(S, a, n), { rest: 1, sub: [['extended', 'Extended Access List']] }),
    C_('access-list', (S, a, n) => { const d = R(S), id = num(a[0], 100, 199); if (id == null) return a[0] ? { caret: 0 } : INC; if (n) { delete d.acls[id]; return ''; } d.acls[id] = d.acls[id] || { rules: [] }; const r = aclAdd(S, String(id), a.slice(1)); return r && r.caret != null ? { caret: r.caret + 1 } : r; }, { rest: 1, ph: '<100-199>' }),
    C_('end', S => { S.mode = 'priv'; S.ifs = []; return cfgLog(S); }), C_('exit', S => { S.mode = 'priv'; return cfgLog(S); }),
  ],
  if: IFCMD, ifr: IFCMD,
  cmap: [
    C_('match', (S, a, n) => cfgMatch(S, a, n, false), { rest: 1, sub: MSUB }), C_('match not', (S, a, n) => cfgMatch(S, a, n, true), { rest: 1, sub: MSUB.filter(x => x[0] !== 'not') }),
    C_('description', (S, a, n) => { R(S).cmaps[S.ctx].desc = n ? '' : a.join(' '); return ''; }, { rest: 1, ph: 'LINE' }), C_('exit', S => { S.mode = 'conf'; return ''; }),
  ],
  pmap: [
    C_('class', (S, a, n) => cfgPolClass(S, a, n), { rest: 1, ph: 'WORD', sub: [['class-default', 'System default class matching otherwise unclassified packets']] }),
    C_('description', (S, a, n) => { R(S).pmaps[S.ctx].desc = n ? '' : a.join(' '); return ''; }, { rest: 1, ph: 'LINE' }), C_('exit', S => { S.mode = 'conf'; return ''; }),
  ],
  pmapc: [
    C_('priority', (S, a, n) => cfgPriority(S, a, n), { rest: 1, ph: '<8-10000000>', sub: [['percent', '% of total bandwidth'], ['level', 'Multi-Level Priority Queue']] }),
    C_('bandwidth', (S, a, n) => cfgBandwidth(S, a, n), { rest: 1, ph: '<8-10000000>', sub: [['percent', '% of total Bandwidth'], ['remaining', 'percent/ratio of the remaining bandwidth']] }),
    C_('fair-queue', (S, a, n) => { const c = PC(S); if (!c) return ''; if (!n && c.prio) return '% fair-queue is not supported in a priority class'; c.fq = !n; return ''; }, { only: ISR }),
    C_('random-detect', (S, a, n) => cfgWred(S, a, n), { rest: 1, sub: [['dscp', 'parameters for each dscp value'], ['dscp-based', 'Enable dscp-based WRED as drop policy'], ['ecn', 'explicit congestion notification'], ['precedence', 'parameters for each precedence value'], ['precedence-based', 'Enable precedence-based WRED as drop policy']], only: ISR }),
    C_('queue-limit', (S, a, n) => { const c = PC(S); if (!c) return ''; if (n) { c.ql = null; return ''; } const v = num(a[0], 1, 32768); if (v == null) return a[0] ? { caret: 0 } : INC; if (a[1] && !pfx(a[1], 'packets', 1)) return { caret: 1 }; c.ql = v; return ''; }, { rest: 1, ph: '<1-32768>', only: ISR }),
    C_('queue-buffers ratio', (S, a, n) => { const c = PC(S); if (n) { c.qb = null; return ''; } const v = num(a[0], 0, 100); if (v == null) return a[0] ? { caret: 0 } : INC; c.qb = v; return ''; }, { rest: 1, ph: '<0-100>', only: C93 }),
    C_('police', (S, a, n) => cfgPolice(S, a, n), { rest: 1, ph: '<8000-10000000000>', sub: [['cir', 'Committed information rate']] }),
    C_('set', (S, a, n) => cfgSet(S, a, n), { rest: 1, sub: [['cos', 'Set IEEE 802.1Q/ISL class of service/user priority'], ['dscp', 'Set DSCP in IP(v4) and IPv6 packets'], ['ip', 'Set IP specific values'], ['precedence', 'Set precedence in IP(v4) and IPv6 packets'], ['qos-group', 'Set QoS Group']] }),
    C_('shape', (S, a, n) => cfgShape(S, a, n), { rest: 1, sub: [['average', 'configure token bucket: CIR (bps) [Bc (bits) [Be (bits)]]']] }),
    C_('service-policy', (S, a, n) => cfgChild(S, a, n), { rest: 1, ph: 'WORD' }), C_('exit', S => { S.mode = 'pmap'; return ''; }),
  ],
  police: [...POLW.map(w => C_(w, (S, a, n) => cfgPolAct(S, a, n, w.split('-')[0]), { rest: 1, sub: POLSUB })), C_('exit', S => { S.mode = 'pmapc'; return ''; })],
  acl: [
    ...['permit', 'deny'].map(w => C_(w, (S, a) => aclAdd2(S, w, a), { rest: 1, sub: [['ip', 'Any Internet Protocol'], ['tcp', 'Transmission Control Protocol'], ['udp', 'User Datagram Protocol'], ['icmp', 'Internet Control Message Protocol']] })),
    C_('remark', (S, a) => aclAdd2(S, 'remark', a), { rest: 1, ph: 'LINE' }), C_('exit', S => { S.mode = 'conf'; return ''; }),
  ],
};
// aclAdd compte les mots depuis permit/deny ; l'accent circonflexe, lui, se compte après la commande
function aclAdd2(S, w, a) { const r = aclAdd(S, S.ctx, [w, ...a]); return r && r.caret != null ? { caret: r.caret - 1 } : r; }
// ---------------------------------------------------------------- exécution
function iosExec(S, line, boot) {
  const L = S.L; L.seq++; if (!boot) L.t += 2;
  if (S.pending) { const f = S.pending; S.pending = null; const o = f(line.trim()); if (!boot) compute(L); if (o && typeof o === 'object') return { out: o.out || '', ask: o.ask }; return { out: o || '' }; }
  const pi = line.indexOf('|'); const cmd = pi < 0 ? line : line.slice(0, pi); const pipes = pi < 0 ? [] : [line.slice(pi + 1)];
  let toks = tokenize(cmd); if (!toks.length) return { out: '' };
  if (toks[0] === '!') return { out: '' };
  const mode = S.mode;
  if (isCfg(mode) && toks[0].toLowerCase() === 'do' && toks.length > 1) {
    const save = S.mode, sv = S.ifs; S.mode = 'priv'; const r = iosExec(S, toks.slice(1).join(' ') + (pipes.length ? '|' + pipes.join('|') : ''), boot); if (S.mode === 'priv' || S.mode === 'exec') { S.mode = save; S.ifs = sv; } return r;
  }
  let neg = false;
  if (toks[0].toLowerCase() === 'no' && isCfg(mode)) { neg = true; toks = toks.slice(1); if (!toks.length) return { out: INC }; }
  // listes d'accès : numéro de séquence en tête
  if (mode === 'acl' && /^\d+$/.test(toks[0])) {
    const seq = +toks[0]; const acl = R(S).acls[S.ctx];
    if (neg) { const k = acl.rules.findIndex(r => r.seq === seq); if (k >= 0) acl.rules.splice(k, 1); compute(L); return { out: '' }; }
    if (!toks[1]) return { out: INC };
    let o = aclAdd(S, S.ctx, toks.slice(1), seq); if (o && o.caret != null) o = caret(S, cmd, o.caret + 1).replace(/\n$/, ''); compute(L); R(S).saved = false; return { out: o || '' };
  }
  if (mode === 'acl' && neg && /^(permit|deny)$/i.test(toks[0])) { const acl = R(S).acls[S.ctx]; const r = parseAce(toks); if (r.r) { const k = acl.rules.findIndex(x => !x.remark && aceText(x) === aceText(r.r)); if (k >= 0) acl.rules.splice(k, 1); } compute(L); return { out: '' }; }
  let res = resolveCmd(S, CMD[mode], toks), from = mode;
  // une commande d'un mode parent fait sortir du sous-mode (comportement IOS)
  if (!res.c && isCfg(mode) && mode !== 'conf') {
    let m = PARENT[mode];
    while (m && !res.c) { const r2 = resolveCmd(S, CMD[m], toks); if (r2.c) { res = r2; S.mode = m; from = m; } m = PARENT[m]; }
    if (!res.c) { const r2 = resolveCmd(S, CMD.conf, toks); if (r2.c) { res = r2; S.mode = 'conf'; S.ifs = []; from = 'conf'; } }
  }
  if (!res.c && mode === 'exec') { const r3 = resolveCmd(S, CMD.priv, toks); if (r3.c) return { out: caret(S, cmd, 0).replace(/\n$/, '') }; }
  if (!res.c) {
    if (res.err === 'amb') return { out: `% Ambiguous command:  "${line.trim()}"` };
    if (res.err === 'inc') return { out: INC };
    return { out: caret(S, (neg ? 'no ' : '') + cmd, res.pos + (neg ? 1 : 0)).replace(/\n$/, '') };
  }
  let o = res.c.f(S, res.args, neg), ask = null;
  if (o && typeof o === 'object' && !Array.isArray(o)) {
    if (o.caret != null) o = caret(S, (neg ? 'no ' : '') + cmd, o.caret + res.c.w.length + (neg ? 1 : 0)).replace(/\n$/, '');
    else { ask = o.ask || null; o = o.out || ''; }
  }
  if (o === INV) o = caret(S, (neg ? 'no ' : '') + cmd, tokenize(cmd).length - 1 + (neg ? 1 : 0)).replace(/\n$/, '');
  o = o || '';
  if (pipes.length && o) o = applyPipes(o, pipes);
  if (isCfg(from) || /^(clear|copy|write)/.test(res.c.w[0])) { if (isCfg(from)) R(S).saved = false; compute(L); }
  return { out: o, ask, ok: !/(^|\n)% |\^\n%/.test(o) };
}
// mots possibles après une commande à arguments : a = arguments déjà tapés
function ctxWords(d, key, a) {
  const l = a.map(x => x.toLowerCase()), last = l[l.length - 1], at = (w, n = 2) => l[0].length >= n && w.startsWith(l[0]);
  const names = o => Object.keys(o).map(k => [k]), DS = [...names(DSCPN), ['<0-63>', 'Differentiated services codepoint value']], CR = [['<cr>']];
  if (key === 'match' || key === 'match not') {
    if (at('protocol')) return l.length === 1 ? [['attribute', 'NBAR protocol attribute'], ...NBARP.map(x => [x])] : 'attribute'.startsWith(l[1]) ? (l.length === 2 ? names(ATTR) : l.length === 3 ? (ATTR[Object.keys(ATTR).find(x => x.startsWith(l[2]))] || []).map(x => [x]) : CR) : CR;
    if (at('dscp') || (l[0] === 'ip' && l[1] === 'dscp')) return DS; if (l[0] === 'ip' && l.length === 1) return [['dscp', 'Match IP DSCP'], ['precedence', 'Match IP precedence']];
    if (at('precedence')) return [...PRECN.map((x, k) => [x, `Match packets with ${x} precedence (${k})`]), ['<0-7>', 'Precedence value']]; if (at('class-map')) return l.length === 1 ? names(d.cmaps) : CR;
    if (at('access-group')) return l.length === 1 ? [['name', 'Named Access List'], ['<1-2799>', 'Access list index']] : l[1] === 'name' && l.length === 2 ? names(d.acls) : CR; if (at('cos')) return [['<0-7>', 'Enter up to 4 class-of-service values']]; if (at('qos-group')) return [['<0-99>', 'Qos Group value']]; return CR;
  }
  if (key === 'bandwidth') return at('remaining') ? (l.length === 1 ? [['percent', '% of the remaining bandwidth'], ['ratio', 'ratio for sharing excess bandwidth']] : l.length === 2 ? [[last.startsWith('p') ? '<1-100>' : '<1-1000>']] : CR) : at('percent') && l.length === 1 ? [['<1-100>', 'Percentage']] : CR;
  if (key === 'priority') return (last === 'percent' ? [['<1-100>', 'Percentage']] : last === 'level' ? [['<1-2>', 'Multi-Level Priority Queue level']] : CR);
  if (key === 'random-detect') return l[0] === 'dscp' ? [DS, [['<1-32768>', 'minimum threshold (packets)']], [['<1-32768>', 'maximum threshold (packets)']], [['<1-65535>', 'mark probability denominator'], ...CR]][l.length - 1] || CR : l[0] === 'precedence' && l.length === 1 ? [['<0-7>', 'IP precedence']] : CR;
  if (key === 'set') return at('dscp') || last === 'dscp' ? (dscpParse(last) == null ? DS : CR) : l[0] === 'ip' && l.length === 1 ? [['dscp'], ['precedence']] : at('cos') && l.length === 1 ? [['<0-7>']] : at('precedence') && l.length === 1 ? [['<0-7>']] : at('qos-group') && l.length === 1 ? [['<0-99>']] : CR;
  if (key === 'shape') return [[['<8000-10000000000>', 'Target Bit Rate (bits per second)'], ['percent', '% of interface bandwidth for Committed information rate']], [['<256-800000000>', 'bits per interval, sustained (Bc)'], ...CR], [['<0-800000000>', 'bits per interval, excess (Be)'], ...CR]][l.length - 1] || CR;
  if (key === 'police' || /-action$/.test(key)) { if (last === 'set-dscp-transmit') return DS; if (/-action$/.test(last)) return POLSUB; if (last === 'cir' || last === 'pir') return [['<8000-10000000000>', 'Bits per second'], ['percent', '% of interface bandwidth']]; if (last === 'bc' || last === 'be') return [['<1000-512000000>', 'Burst bytes']]; if (/-action$/.test(key)) return CR; return [['bc', 'Conform burst'], ['be', 'Excess burst'], ['pir', 'PIR'], ...POLW.map(x => [x, HELP[x]]), ...CR]; }
  if (key === 'show running-config') return l.length > 1 ? CR : at('class-map') ? names(d.cmaps) : at('policy-map') ? names(d.pmaps) : [];
  if (key === 'show policy-map interface') return last === 'class' ? names(d.cmaps) : [['input', 'Input policy'], ['output', 'Output policy'], ['class', 'Show statistics for individual class'], ...CR];
  if (key === 'show policy-map') return l.length === 1 ? [['class', 'class name'], ...CR] : last === 'class' ? names(d.cmaps) : CR;
  if (key === 'class-map') return /^match-a/.test(last) ? names(d.cmaps) : CR;
  return [];
}
function iosWords(S, line) {
  const ends = /\s$/.test(line) || line === '';
  let toks = tokenize(line), list = CMD[S.mode].filter(c => avail(S, c));
  if (isCfg(S.mode) && toks[0] && toks[0].toLowerCase() === 'do' && (toks.length > 1 || ends)) { toks = toks.slice(1); list = CMD.priv.filter(c => avail(S, c)); }
  if (isCfg(S.mode) && toks[0] && toks[0].toLowerCase() === 'no' && (toks.length > 1 || ends)) toks = toks.slice(1);
  const prev = ends ? toks : toks.slice(0, -1), part = ends ? '' : (toks[toks.length - 1] || '').toLowerCase();
  const opts = new Map();
  for (const c of list) {
    const w = c.w, n = Math.min(prev.length, w.length);
    let ok = true; for (let i = 0; i < n; i++) if (!w[i].startsWith(prev[i].toLowerCase())) { ok = false; break; }
    if (!ok) continue;
    if (prev.length < w.length) { if (w[prev.length].startsWith(part)) opts.set(w[prev.length], (prev[0] && /^sh/i.test(prev[0]) && w[prev.length] === 'interface' ? 'Show QoS or NBAR statistics of an interface' : HELP[w[prev.length]]) || ''); }
    else if (c.rest && prev.length === w.length) {
      (c.sub || []).forEach(([s, dsc]) => { if (s.toLowerCase().startsWith(part)) opts.set(s, dsc); });
      // noms existants (class-map, policy-map, ACL) proposés en contexte
      const d = R(S); const key = w.join(' ');
      const names = /^(class|show class-map|class-map)$/.test(key) ? Object.keys(d.cmaps) : /^(policy-map|service-policy|show policy-map)$/.test(key) ? Object.keys(d.pmaps) : /^(show ip access-lists|show access-lists)$/.test(key) ? Object.keys(d.acls) : [];
      names.forEach(nm => { if (nm.toLowerCase().startsWith(part)) opts.set(nm, ''); });
      if (c.ph && !part) opts.set(c.ph, '');
    } else if (c.rest && prev.length > w.length) {
      const d = R(S); const key = w.join(' ');
      ctxWords(R(S), key, prev.slice(w.length)).forEach(([nm, ds]) => { if (nm.startsWith('<') ? !part : nm.toLowerCase().startsWith(part)) opts.set(nm, ds || ''); });
      if ((key === 'service-policy' && prev.length === w.length + 1)) {
        const pool = Object.keys(d.pmaps);
        pool.forEach(nm => { if (nm.toLowerCase().startsWith(part)) opts.set(nm, ''); });
      }
    }
    if (prev.length === w.length && !part && !c.rest) opts.set('<cr>', '');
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
  const o = [...iosWords(S, line).keys()].filter(k => !/^(<|WORD|LINE|A\.B)/.test(k));
  if (o.length === 1) return line.slice(0, line.length - last.length) + o[0] + ' ';
  const iff = normIf(last); if (iff && /\d/.test(last) && R(S).ifs[iff] && iff !== last) return line.slice(0, line.length - last.length) + iff + ' ';
  return null;
}

// ================================================================ API des objectifs
const api = {
  fl: (L, id) => (L.c || compute(L)).fl[id] || null,
  mos: (L, id) => { const f = api.fl(L, id); return f && f.mos != null ? f.mos : 0; },
  D: (L, n) => L.D[n],
  pm: (L, rn, name) => L.D[rn] && L.D[rn].pmaps[name] || null,
  cm: (L, rn, name) => L.D[rn] && L.D[rn].cmaps[name] || null,
  pol: (L, rn, ifn, dir) => { const d = L.D[rn]; const i = d && d.ifs[normIf(ifn) || ifn]; return i ? i.sp[dir] : null; },
  wanTree: (L, rn) => { const eg = (L.c || compute(L)).eg[rn]; return eg ? eg.node : null; },
  shape: (L, rn) => { const d = L.D[rn]; const p = d && d.pmaps[d.ifs[WAN].sp.out]; if (!p) return null; const c = polClasses(p).find(x => x.shape); return c ? shapeRate(c, d.ifs[WAN].speed * 1000) : null; },
  prov: (L, rn) => { const eg = (L.c || compute(L)).eg[rn]; return eg ? eg.prov : null; },
  path: (L, id) => { const f = api.fl(L, id); return f ? f.path : ''; },
  inClass: (L, id, cls) => { const f = api.fl(L, id); return !!f && f.path.split(' > ').includes(cls); },
  ev: (L, k, fn) => L.ev.some(e => e.k === k && (!fn || fn(e))),
  sw: (L, sw, p) => { const d = L.D[sw]; return d && d.ifs[swPort(sw, p)]; },
  matches: (L, rn, cls, id) => { const d = L.D[rn], f = L.F[id]; if (!d || !f) return false; const fl = api.fl(L, id); const ds = fl ? fl.dIn : f.dscp; return cmapMatch(d, cls, f, ds, fl); },
  matchesAt: (L, rn, cls, id, dscp) => { const d = L.D[rn], f = L.F[id]; return !!(d && f) && cmapMatch(d, cls, f, dscp); },
  probe: (L, o) => probe(L, o),
  sent, offered,
  saved: (L, rn) => !!(L.D[rn] && L.D[rn].saved),
  cls: (L, rn, pname, cname) => { const p = api.pm(L, rn, pname); return p ? p.cls.find(c => c.name === cname) || null : null; },
  // classe (dans l'arbre de sortie WAN) qui contient le flux
  leaf: (L, id) => { const f = api.fl(L, id); if (!f) return null; const rn = L.F[id].dir; const d = L.D[rn]; const names = f.path.split(' > '); let node = (L.c || compute(L)).eg[rn].node, cl = null;
    for (const nm of names) { if (!node || !node.classes) break; cl = node.classes.find(c => c.name === nm); if (!cl) break; node = cl.child; } return cl ? cl.cl : null; },
};

G.EQOS = {
  createLab, snapshot, restore, compute, tick, api, ev, emit, probe, clk, stamp, two, iosSession, iosExec, iosPrompt, iosHelp, iosComplete, isCfg,
  DSCPN, DSCPV, dscpName, dscpParse, CODEC, callBw, FLOWS, NB, RT, SW, flowKbps, ip2n, normIf, swPort, WAN, LAN, peerOf, cmapMatch, firstClass, polClasses, mkPolClass, shapeRate, shapeBc, shapeTc, polRates, bcOf, wredTh, wredP, colours,
};
if (typeof module !== 'undefined') module.exports = G.EQOS;
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime — cours QoS : modèle du réseau d'Aurora (siège ⇄ stade sur un lien opérateur EVC à 20 Mbit/s).
   sim.js est pur (aucun DOM) : équipements Cisco (ISR 4000 en IOS-XE, Catalyst 9300 et 2960-X), postes Debian,
   flux applicatifs réels, et un modèle de files d'attente (LLQ, CBWFQ, WRED, fair-queue, police, shape hiérarchique)
   qui calcule débit, rejets, délai, gigue et MOS estimé (modèle E de l'UIT-T G.107) pour chaque flux.
   La CLI IOS (modes, aide « ? », complétion, show policy-map interface…) est en fin de fichier. Namespace : G.QOS. */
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
const prop = 8; // propagation siège ⇄ stade (ms, aller simple)
const RT = {
  'rt-siege': { plat: 'isr', model: 'ISR4331/K9', hw: 'ISR4331-3x1GE', ver: '17.09.04a', site: 'siege', mac: '7c21.0e5a.3c1',
    ifs: { 'GigabitEthernet0/0/0': { role: 'wan', ip: '172.16.0.1/30', desc: 'EVC operateur vers rt-stade - CIR 20M' },
      'GigabitEthernet0/0/1': { role: 'lan', ip: '10.10.0.1/24', desc: 'Coeur siege - sw-siege Gi1/0/48' },
      'GigabitEthernet0/0/2': { role: 'none', shut: true } } },
  'rt-stade': { plat: 'isr', model: 'ISR4321/K9', hw: 'ISR4321-2x1GE', ver: '17.09.04a', site: 'stade', mac: '7c21.0e77.8a0',
    ifs: { 'GigabitEthernet0/0/0': { role: 'wan', ip: '172.16.0.2/30', desc: 'EVC operateur vers rt-siege - CIR 20M' },
      'GigabitEthernet0/0/1': { role: 'lan', ip: '10.20.0.1/24', desc: 'sw-stade Gi1/0/48' },
      'GigabitEthernet0/0/2': { role: 'guest', ip: '10.20.30.1/24', desc: 'Wi-Fi invites VLAN 30' } } },
};
const SW = {
  'sw-siege': { plat: 'c9300', model: 'C9300-48P', ver: '17.09.04a', site: 'siege', up: 48, upTo: 'rt-siege GigabitEthernet0/0/1',
    ports: { 1: 'phone', 2: 'phone', 3: 'phone', 4: 'phone', 5: 'phone', 6: 'phone', 7: 'phone', 8: 'phone', 9: 'phone', 10: 'phone', 11: 'phone', 12: 'phone',
      14: 'pc:adm-ql01', 22: 'visio', 40: 'server:srv-ipbx', 41: 'server:srv-app', 42: 'server:srv-bkp01', 47: 'fw:fw01' } },
  'sw-stade': { plat: 'c2960', model: 'WS-C2960X-48FPD-L', ver: '15.2(7)E8', site: 'stade', up: 48, upTo: 'rt-stade GigabitEthernet0/0/1',
    ports: { 1: 'phone', 2: 'phone', 3: 'phone', 4: 'phone', 5: 'phone', 6: 'phone', 7: 'phone', 8: 'phone', 9: 'phone', 10: 'phone', 11: 'phone', 12: 'phone',
      20: 'pc:enc-ecran', 22: 'visio', 30: 'server:sonde-stade', 31: 'server:srv-bkp02' } },
};
const HOSTS = {
  'adm-ql01': { ip: '10.10.10.21', site: 'siege', sw: 'sw-siege', port: 14, desc: 'poste d\'administration de Quentin (Debian 13)' },
  'srv-bkp01': { ip: '10.10.20.30', site: 'siege', sw: 'sw-siege', port: 42, desc: 'dépôt de sauvegarde Veeam (Debian 13, dépôt renforcé)' },
  'sonde-stade': { ip: '10.20.20.50', site: 'stade', sw: 'sw-stade', port: 30, desc: 'sonde de mesure du stade (Debian 13, iperf3 -s)' },
};

// ================================================================ flux applicatifs
// dir : routeur dont l'interface WAN émet le flux. kbps : débit offert (flux inélastiques, couche 2).
// el : flux TCP élastique (nf connexions, cap = plafond applicatif en kbit/s, null = « prend tout »).
const FLOWS = {
  V1: { n: 'Voix siège → stade', app: 'voix', dir: 'rt-siege', proto: 'udp', src: '10.10.110.21', sp: 16404, dst: '10.20.120.31', dp: 18210, dscp: 46, cos: 5, codec: 'g711', calls: 6, sw: 'sw-siege', ports: [1, 12], kind: 'phone' },
  S1: { n: 'Signalisation SIP (IPBX)', app: 'sig', dir: 'rt-siege', proto: 'tcp', src: '10.10.20.40', sp: 5060, dst: '10.20.120.31', dp: 5060, dscp: 24, cos: 3, kbps: 24, sw: 'sw-siege', ports: [40, 40], kind: 'server' },
  VI1: { n: 'Visio régie (codec de salle)', app: 'visio', dir: 'rt-siege', proto: 'udp', src: '10.10.10.60', sp: 50020, dst: '10.20.10.60', dp: 50020, dscp: 34, cos: 4, kbps: 2500, sw: 'sw-siege', ports: [22, 22], kind: 'visio' },
  M1: { n: 'Billetterie / ERP (HTTPS)', app: 'metier', dir: 'rt-siege', proto: 'tcp', src: '10.10.20.25', sp: 443, dst: '10.20.10.45', dp: 51544, dscp: 0, el: true, cap: 3000, nf: 12, sw: 'sw-siege', ports: [41, 41], kind: 'server' },
  B1: { n: 'Copie de sauvegarde Veeam', app: 'bkp', dir: 'rt-siege', proto: 'tcp', src: '10.10.20.30', sp: 49822, dst: '10.20.20.31', dp: 2500, dscp: 0, el: true, cap: null, nf: 4, host: 'srv-bkp01', sw: 'sw-siege', ports: [42, 42], kind: 'server' },
  N1: { n: 'Navigation Internet du stade', app: 'nav', dir: 'rt-siege', proto: 'tcp', src: '203.0.113.80', sp: 443, dst: '10.20.10.45', dp: 52114, dscp: 0, el: true, cap: 9000, nf: 30, sw: 'sw-siege', ports: [47, 47], kind: 'fw' },
  V2: { n: 'Voix stade → siège', app: 'voix', dir: 'rt-stade', proto: 'udp', src: '10.20.120.31', sp: 18210, dst: '10.10.110.21', dp: 16404, dscp: 46, cos: 5, codec: 'g711', calls: 6, sw: 'sw-stade', ports: [1, 12], kind: 'phone' },
  S2: { n: 'Signalisation SIP (postes du stade)', app: 'sig', dir: 'rt-stade', proto: 'udp', src: '10.20.120.31', sp: 5060, dst: '10.10.20.40', dp: 5060, dscp: 24, cos: 3, kbps: 24, sw: 'sw-stade', ports: [1, 12], kind: 'phone' },
  VI2: { n: 'Visio régie du stade', app: 'visio', dir: 'rt-stade', proto: 'udp', src: '10.20.10.60', sp: 50020, dst: '10.10.10.60', dp: 50020, dscp: 34, cos: 4, kbps: 2500, sw: 'sw-stade', ports: [22, 22], kind: 'visio' },
  M2: { n: 'Requêtes billetterie (HTTPS)', app: 'metier', dir: 'rt-stade', proto: 'tcp', src: '10.20.10.45', sp: 51544, dst: '10.10.20.25', dp: 443, dscp: 0, el: true, cap: 900, nf: 12, sw: 'sw-stade', ports: [20, 20], kind: 'pc' },
  E2: { n: 'Encodeur écran géant (SRT, marqué EF)', app: 'enc', dir: 'rt-stade', proto: 'udp', src: '10.20.10.77', sp: 9000, dst: '10.10.20.77', dp: 9000, dscp: 46, cos: 0, kbps: 6000, sw: 'sw-stade', ports: [20, 20], kind: 'pc' },
  G2: { n: 'Wi-Fi invités (envois)', app: 'guest', dir: 'rt-stade', proto: 'tcp', src: '10.20.30.77', sp: 50112, dst: '198.51.100.10', dp: 443, dscp: 0, el: true, cap: null, nf: 40, ing: 'GigabitEthernet0/0/2' },
  B2: { n: 'Rapatriement de sauvegarde', app: 'bkp', dir: 'rt-stade', proto: 'tcp', src: '10.20.20.31', sp: 2500, dst: '10.10.20.30', dp: 49822, dscp: 0, el: true, cap: null, nf: 2, sw: 'sw-stade', ports: [31, 31], kind: 'server' },
};
const NBAR = { voix: ['rtp', 'rtp audio'], visio: ['rtp', 'rtp video', 'ms-teams'], sig: ['sip'], metier: ['ssl'], nav: ['ssl', 'http'], guest: ['ssl'], bkp: [], enc: [] };
const NBARP = ['rtp', 'sip', 'ssl', 'http', 'ms-teams', 'dns', 'ntp', 'snmp', 'ssh', 'citrix', 'bittorrent', 'youtube', 'netflix', 'skype', 'rtcp', 'h323'];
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
  return { kind: 'ios', plat: hw.plat, name, host: name, model: hw.model, ver: hw.ver, site: hw.site, ifs, cmaps: {}, pmaps: {}, acls: {}, sla: {}, sched: {}, responder: false,
    mls: false, cosmap: [0, 8, 16, 24, 32, 40, 48, 56], log: [], saved: true, att: {}, banner: null };
}
function mkSwitch(name) {
  const hw = SW[name]; const ifs = {};
  for (let p = 1; p <= 48; p++) {
    const role = p === hw.up ? 'uplink' : (hw.ports[p] || 'empty');
    const kind = role.split(':')[0];
    ifs[swPort(name, p)] = { role: kind, who: role.split(':')[1] || null, desc: '', shut: false, speed: 1000000,
      vlan: kind === 'phone' || kind === 'pc' ? 10 : kind === 'server' ? 20 : kind === 'visio' ? 10 : kind === 'fw' ? 20 : 1,
      vvlan: kind === 'phone' ? (hw.site === 'siege' ? 110 : 120) : null, mode: role === 'uplink' ? 'trunk' : 'access',
      trust: null, tdev: false, pq: false, sp: { in: null, out: null }, load: 300 };
  }
  return { kind: 'ios', plat: hw.plat, name, host: name, model: hw.model, ver: hw.ver, site: hw.site, ifs, cmaps: {}, pmaps: {}, acls: {}, sla: {}, sched: {}, responder: false,
    mls: false, cosmap: [0, 8, 16, 24, 32, 40, 48, 56], log: [], saved: true, att: {}, sw: true };
}
function mkHost(name) {
  const h = HOSTS[name];
  return { kind: 'linux', name, host: name, ip: h.ip, site: h.site, desc: h.desc, nft: { tables: {} }, tc: null, iperfSrv: name === 'sonde-stade', hist: [] };
}

// ================================================================ création, sérialisation
// spec.net = { devs: [...], ios: { nom: 'config' }, flows: { V1: {calls: 8}, … }, wan: { cir, buf }, linux: { nom: fn(d) } }
function createLab(spec) {
  const net = spec.net || {};
  const L = { D: {}, R: {}, ev: [], t: 0, seq: 0, F: {}, wan: Object.assign({ cir: 20000000, buf: 250 }, net.wan || {}), quiet: true, c: null };
  for (const n of net.devs || []) {
    if (RT[n]) L.D[n] = mkRouter(n); else if (SW[n]) L.D[n] = mkSwitch(n); else if (HOSTS[n]) L.D[n] = mkHost(n);
  }
  for (const [id, o] of Object.entries(net.flows || {})) if (FLOWS[id]) L.F[id] = Object.assign({ id }, FLOWS[id], o || {});
  for (const [n, cfg] of Object.entries(net.ios || {})) {
    const d = L.D[n]; if (!d || d.kind !== 'ios') continue;
    const S = iosSession(L, n); S.mode = 'conf';
    for (const line of cfg.split('\n')) { const t = line.trim(); if (t && t !== '!') iosExec(S, line, true); }
    d.saved = true;
  }
  for (const [n, f] of Object.entries(net.linux || {})) if (L.D[n]) f(L.D[n]);
  for (const d of Object.values(L.D)) if (d.kind === 'ios') { d.log = []; for (const k of Object.keys(d.att)) d.att[k] = 0; }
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
  if (d.kind === 'ios') { d.log.push(line); if (d.log.length > 200) d.log.splice(0, d.log.length - 200); }
  if (!L.quiet && L.R[dn]) L.R[dn].out.push(line);
}
function tick(L, dt) { L.t += Math.max(0, Math.min(dt, 5000)) / 1000; return false; }
const two = n => String(n).padStart(2, '0');
// horloge simulée : mercredi 16 décembre 2026, 18 h 40 (veille de match), heure de Paris (CET)
function clk(L) { const s = Math.floor(66000 + L.t); return { h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60 }; }
const stamp = L => { const c = clk(L); return `*Dec 16 ${two(c.h)}:${two(c.m)}:${two(c.s)}.${String((L.seq * 137) % 1000).padStart(3, '0')}`; };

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
// un critère « match » d'une class-map
function matchOne(d, m, f, dscp) {
  if (m.t === 'any') return true;
  if (m.t === 'dscp') return m.v.includes(dscp);
  if (m.t === 'prec') return m.v.includes(dscp >> 3);
  if (m.t === 'acl') return aclEval(d.acls[m.v], f, dscp);
  if (m.t === 'proto') { const p = NBAR[f.app] || []; return p.includes(m.v); }
  if (m.t === 'cos') return m.v.includes(f.cos || 0);
  return false;
}
function cmapMatch(d, name, f, dscp) {
  if (name === 'class-default') return true;
  const cm = d.cmaps[name]; if (!cm) return false;
  if (!cm.m.length) return !cm.any; // match-all sans critère : tout correspond (comportement IOS)
  const r = cm.m.map(m => m.neg ? !matchOne(d, m, f, dscp) : matchOne(d, m, f, dscp));
  return cm.any ? r.some(Boolean) : r.every(Boolean);
}
function polClasses(pm) {
  const l = pm.cls.slice(); if (!l.find(c => c.name === 'class-default')) l.push(mkPolClass('class-default')); return l;
}
function mkPolClass(name) { return { name, prio: null, bw: null, bwr: null, fq: false, wred: null, ql: null, police: null, set: null, shape: null, child: null }; }
const isQueuing = c => !!(c.prio || c.bw || c.bwr || c.fq || c.wred || c.ql || c.shape || c.child);
function polHasQueuing(d, name, depth = 0) {
  const pm = d.pmaps[name]; if (!pm || depth > 3) return false;
  return polClasses(pm).some(c => isQueuing(c) && (c.prio || c.bw || c.bwr || c.fq || c.wred || c.ql || c.shape || (c.child && polHasQueuing(d, c.child, depth + 1)) || c.child));
}

// ================================================================ marquage d'un flux le long du chemin
// accès : état de confiance du port du commutateur d'accès
function trustAt(L, sw, port, f, dscp) {
  const d = L.D[sw]; if (!d) return dscp;
  const i = d.ifs[swPort(sw, port)]; if (!i) return dscp;
  if (d.plat === 'c2960') {
    if (!d.mls) return dscp; // QoS globalement désactivée : le 2960 laisse passer le DSCP tel quel
    let tr = i.trust;
    if (i.tdev && i.role !== 'phone') tr = null; // trust device cisco-phone : pas de téléphone détecté par CDP
    if (tr === 'dscp') return dscp;
    if (tr === 'cos') return d.cosmap[(f.kind === 'phone' ? f.cos : 0) || 0];
    return 0;
  }
  // Catalyst 9300 (IOS-XE) : confiance DSCP par défaut ; trust device cisco-phone ; politique d'entrée MQC
  if (i.tdev && i.role !== 'phone') dscp = 0;
  if (i.sp.in && d.pmaps[i.sp.in]) {
    const cl = polClasses(d.pmaps[i.sp.in]).find(c => cmapMatch(d, c.name, f, dscp));
    if (cl && cl.set != null) dscp = cl.set;
  }
  return dscp;
}
function trustFlow(L, f, dscp) {
  if (!f.sw) return dscp;
  let out = dscp;
  for (let p = f.ports[0]; p <= f.ports[1]; p++) { const v = trustAt(L, f.sw, p, f, dscp); if (v !== dscp) out = v; }
  return out;
}
// marquage à la source par nftables sur un hôte Debian (ip dscp set …)
function nftMark(L, f, dscp) {
  const h = f.host && L.D[f.host]; if (!h || h.kind !== 'linux') return dscp;
  for (const t of Object.values(h.nft.tables)) for (const ch of Object.values(t.chains)) {
    if (ch.hook !== 'output' && ch.hook !== 'postrouting') continue;
    for (const r of ch.rules) {
      if (r.l4 && r.l4 !== f.proto) continue;
      if (r.dport && !(f.dp >= r.dport[0] && f.dp <= r.dport[1])) continue;
      if (r.daddr && !aclAddrMatch(r.daddr, f.dst)) continue;
      if (r.set != null) dscp = r.set;
    }
  }
  return dscp;
}
// classe HTB d'un flux : filtre u32 sur l'octet ToS (après marquage nftables), sinon classe par défaut ;
// sans classe par défaut existante, HTB envoie le trafic non classé directement, sans limite
function tcClassId(L, f) {
  const h = f.host && L.D[f.host]; const q = h && h.tc; if (!q || q.kind !== 'htb') return null;
  const tos = nftMark(L, f, f.dscp) << 2; const m = (q.filters || []).find(x => (tos & x.mask) === (x.tos & x.mask));
  if (m) return m.cls; const c = (q.classes || []).find(x => x.n === q.def); return c ? c.id : null;
}
// plafond imposé par tc sur l'hôte source (tbf, cake bandwidth, htb ceil)
function tcCap(L, f) {
  const h = f.host && L.D[f.host]; if (!h || h.kind !== 'linux' || !h.tc) return null;
  const q = h.tc;
  if (q.kind === 'tbf') return q.rate;
  if (q.kind === 'cake' && q.bw) return q.bw;
  if (q.kind === 'htb') { const id = tcClassId(L, f); const c = (q.classes || []).find(x => x.id === id); return c ? (c.ceil || c.rate) : null; }
  return null;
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
  const qpk = cl && cl.wred ? ql * 0.5 : ql * 0.9;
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
  const li = els.length ? (cl && cl.wred ? pmax * 1.5 : Math.min(0.08, pmax * 4 + 0.015)) : 0;
  inel.forEach(it => { it.lossR = 1 - (1 - li) * (1 - (it.lossPol || 0)); it.qR = q; it.jR = j; it.pR = 0; });
  res.light = { q, j, loss: li }; return res;
}
// police (seau à jetons) : conform → transmit, exceed → drop ou remarquage
function applyPolice(items, pol, C) {
  const P = pol.pct != null ? C * pol.pct / 100 : pol.cir;
  const I = items.filter(it => !it.el).reduce((s, it) => s + it.kin, 0);
  const els = items.filter(it => it.el), E = els.reduce((s, it) => s + itemDemand(it), 0), D = I + E;
  const st = { P, off: D, conf: Math.min(D, P), exc: Math.max(0, D - P), act: pol.exceed };
  if (D <= P) return st;
  if (pol.exceed.a === 'drop') {
    if (I >= P) { const ls = 1 - P / I; items.forEach(it => { if (it.el) it.ecap = 0; else { it.lossPol = 1 - (1 - (it.lossPol || 0)) * (1 - ls); it.kin *= (1 - ls); } }); }
    else {
      // TCP face à un policer : rafales coupées net, le débit utile plafonne vers 75 % du reste
      const share = (P - I) * 0.75; const cls = els.map(it => ({ it, d: it.ecap == null ? Infinity : it.ecap, g: 0, w: it.nf || 1 })); waterfill(cls, share);
      cls.forEach(c => { c.it.ecap = c.a; c.it.polDrop = true; });
      items.filter(it => !it.el).forEach(it => { if (els.length) { it.lossPol = 1 - (1 - (it.lossPol || 0)) * 0.96; it.kin *= 0.96; } });
    }
    st.exc = Math.max(0, D - P);
  } else if (pol.exceed.a === 'set-dscp-transmit') {
    const frac = 1 - P / D; items.forEach(it => { it.remark = { to: pol.exceed.v, frac }; });
  }
  return st;
}
// une politique (récursive) appliquée à un débit C
function runPol(d, pname, C, items, depth) {
  const pm = d.pmaps[pname]; const node = { name: pname, C, classes: [] };
  if (!pm || depth > 2) { const r = classQueue(items, C, null, C); node.fifo = r; return node; }
  const cls = polClasses(pm).map(cl => ({ name: cl.name, cl, items: [], a: 0, child: null, pst: null }));
  items.forEach(it => { const k = cls.find(c => cmapMatch(d, c.name, it.f, it.d)); (k || cls[cls.length - 1]).items.push(it); it.path = (it.path ? it.path + ' > ' : '') + (k || cls[cls.length - 1]).name; });
  for (const c of cls) {
    if (c.cl.set != null) c.items.forEach(it => { it.d = c.cl.set; });
    if (c.cl.police) c.pst = applyPolice(c.items, c.cl.police, C);
  }
  const queuing = cls.some(c => isQueuing(c.cl));
  if (!queuing) { node.fifo = classQueue(items, C, null, C); node.classes = cls; return node; }
  // demandes
  cls.forEach(c => { c.D = c.items.reduce((s, it) => s + itemDemand(it), 0); if (c.cl.shape) c.D = Math.min(c.D, c.cl.shape.pct != null ? C * c.cl.shape.pct / 100 : c.cl.shape.avg); });
  const tot = cls.reduce((s, c) => s + c.D, 0), cong = tot > C;
  let served = 0;
  for (const c of cls.filter(x => x.cl.prio)) {
    const pr = c.cl.prio; const rate = pr.kbps ? pr.kbps * 1000 : pr.pct ? C * pr.pct / 100 : Infinity;
    const s = Math.min(c.D, cong ? rate : c.D, C - served); c.a = s; served += s; c.prate = rate;
    const ls = c.D > 0 ? clamp(1 - s / c.D, 0, 1) : 0; const q = ser(C) + 0.4;
    c.items.forEach(it => { if (it.el) { it.thrR = it.ecap == null ? s / Math.max(1, c.items.length) : Math.min(it.ecap, s); it.lossR = ls; it.pR = ls > 0 ? 0.05 : 0; } else it.lossR = 1 - (1 - ls) * (1 - (it.lossPol || 0)); it.qR = q; it.jR = 0.6; });
    c.light = { q, j: 0.6, loss: ls }; c.q = { ql: 512, depth: 0, D: c.D, a: s };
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
    if (c.cl.child) { const sub = runPol(d, c.cl.child, c.cl.shape ? Math.min(c.cl.shape.pct != null ? C * c.cl.shape.pct / 100 : c.cl.shape.avg, C) : Math.max(c.a, 1), c.items, depth + 1); c.child = sub; continue; }
    let cap = c.cl.shape ? Math.min(c.cl.shape.pct != null ? C * c.cl.shape.pct / 100 : c.cl.shape.avg, c.a) : c.a;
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
const peerOf = rn => rn === 'rt-siege' ? 'rt-stade' : 'rt-siege';
// marquage par une politique sans file (entrée ou sortie LAN) : renvoie la classe retenue et applique set/police
function markPol(d, pname, it) {
  const pm = d.pmaps[pname]; if (!pm) return null;
  const c = polClasses(pm).find(x => cmapMatch(d, x.name, it.f, it.d));
  if (c && c.set != null) it.d = c.set;
  return c;
}
// débit effectif de la sortie WAN : shaper ou policer de premier niveau, sinon la vitesse du port
function effRate(d, pname, C) {
  const pm = d.pmaps[pname]; if (!pm) return C; let r = C;
  for (const c of polClasses(pm)) {
    if (c.name !== 'class-default' && pm.cls.length > 1 && !c.shape) continue;
    if (c.shape) r = Math.min(r, c.shape.pct != null ? C * c.shape.pct / 100 : c.shape.avg);
    if (c.police && c.name === 'class-default') r = Math.min(r, c.police.pct != null ? C * c.police.pct / 100 : c.police.cir);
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
    it.d0 = nftMark(L, f, f.dscp);
    const tcap = tcCap(L, f); if (tcap != null && it.el) it.ecap = it.ecap == null ? tcap : Math.min(it.ecap, tcap);
    it.d = it.dAcc = trustFlow(L, f, it.d0);
    // entrée du routeur (LAN ou invités) : politique d'entrée
    const r = L.D[f.dir];
    if (r) {
      const ing = r.ifs[f.ing || LAN];
      if (ing && ing.sp.in && r.pmaps[ing.sp.in]) {
        const pm = r.pmaps[ing.sp.in]; const cl = polClasses(pm).find(x => cmapMatch(r, x.name, f, it.d));
        if (cl) { it.inCls = cl.name; if (cl.set != null) it.d = cl.set; }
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
        st.push({ name: cl.name, cl, items: ci, pst });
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
        const sw = Object.values(L.D).find(x => x.sw && x.site === pr.site);
        if (sw && sw.plat === 'c2960' && sw.mls) { const up = sw.ifs[swPort(sw.name, 48)]; if (up.trust !== 'dscp') it.d = up.trust === 'cos' ? sw.cosmap[Math.min(7, it.d >> 3)] : 0; }
      }
      it.dDel = it.d;
    });
  }
  for (const it of items) {
    const lossR = it.lossR || 0, lossP = it.lossP || 0;
    const q = (it.qR || 0) + (it.qP || 0), j = (it.jR || 0) + (it.jP || 0);
    const loss = 1 - (1 - lossR) * (1 - lossP);
    const o = { id: it.id, n: it.f.n, app: it.f.app, dir: it.f.dir, d0: it.d0, dAcc: it.dAcc, dIn: it.dIn, dWan: it.dWan, dDel: it.dDel, path: it.path || 'fifo',
      kbps: it.el ? null : it.kin / 1000, thr: Math.round((it.thr || 0) / 1000), loss, q: Math.round(q * 10) / 10, j: Math.round(j * 10) / 10, remark: it.remark || null, el: it.el };
    if (it.f.app === 'voix') Object.assign(o, voiceScore(it.f.codec, q, j, loss));
    c.fl[it.id] = o;
  }
  L.c = c; return c;
}
// sonde (IP SLA, ping, iperf3) : un petit flux de marquage donné, sans perturber le reste
function probe(L, o) {
  if (!L.c) compute(L);
  const rn = o.dir; const r = L.D[rn]; if (!r) return null;
  const f = { id: '_p', app: o.app || 'probe', proto: o.proto || 'udp', src: o.src, dst: o.dst, sp: o.sp || 50000, dp: o.dp || 5201, cos: o.cos || 0, kind: o.kind || 'pc' };
  let d = o.dscp;
  if (o.sw) d = trustAt(L, o.sw, o.port, f, d);
  if (!o.local) { const ing = r.ifs[o.ing || LAN]; if (ing && ing.sp.in) { const pm = r.pmaps[ing.sp.in]; const cl = pm && polClasses(pm).find(x => cmapMatch(r, x.name, f, d)); if (cl && cl.set != null) d = cl.set; } }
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
  pmapc: '(config-pmap-c)#', police: '(config-pmap-c-police)#', acl: '(config-ext-nacl)#', sla: '(config-ip-sla)#', slaj: '(config-ip-sla-jitter)#', slae: '(config-ip-sla-echo)#' };
const PARENT = { pmapc: 'pmap', police: 'pmapc', slaj: 'sla', slae: 'sla' };
const isCfg = m => m !== 'exec' && m !== 'priv';
const R = S => S.L.D[S.rn];
const INV = '__INV__';
const INC = '% Incomplete command.';
function iosSession(L, rn) { L.R[rn] = L.R[rn] || { out: [] }; return { L, rn, kind: 'ios', mode: 'exec', ifs: [], ctx: null, cls: null, pending: null }; }
const HELP = {
  show: 'Show running system information', configure: 'Enter configuration mode', enable: 'Turn on privileged commands', disable: 'Turn off privileged commands',
  ping: 'Send echo messages', traceroute: 'Trace route to destination', clear: 'Reset functions', exit: 'Exit from the EXEC', end: 'Exit from configure mode',
  terminal: 'Set terminal line parameters', copy: 'Copy from one file to another', write: 'Write running configuration to memory, network, or terminal',
  'running-config': 'Current operating configuration', 'startup-config': 'Contents of startup configuration', 'policy-map': 'Configure QoS Policy Map',
  'class-map': 'Configure Class Map', class: 'policy criteria', interface: 'Select an interface to configure', range: 'interface range command',
  access: 'List access lists', 'access-lists': 'List access lists', ip: 'IP information', sla: 'IP Service Level Agreement', statistics: 'IP SLAs Statistics',
  summary: 'IP SLAs Summary', configuration: 'IP SLAs Configuration', responder: 'IP SLAs Responder', mls: 'Show MultiLayer Switching information',
  qos: 'Show QoS information', maps: 'Show QoS mapping information', cdp: 'CDP information', neighbors: 'CDP neighbor entries', interfaces: 'Interface status and configuration',
  brief: 'Brief summary of IP status and configuration', description: 'Show interface description', status: 'Show interface line status', version: 'System hardware and software status',
  clock: 'Display the system clock', logging: 'Show the contents of logging buffers', counters: 'Clear counters on one or all interfaces', memory: 'Write to NV memory',
  hostname: 'Set system\'s network name', 'access-list': 'Named access-list', extended: 'Extended Access List', schedule: 'Schedule IP SLA operation',
  match: 'classification criteria', dscp: 'Match DSCP in IPv4 and IPv6 packets', 'access-group': 'Access group', protocol: 'Protocol', any: 'Any packets', precedence: 'Match Precedence in IPv4 and IPv6 packets', cos: 'IEEE 802.1Q/ISL class of service/user priority values',
  priority: 'Strict Scheduling Priority for this Class', bandwidth: 'Bandwidth', 'fair-queue': 'Enable Flow-based Fair Queuing in this Class', 'random-detect': 'Enable Random Early Detection as drop policy',
  'queue-limit': 'Queue Max Threshold for Tail Drop', police: 'Police', set: 'Set QoS values', shape: 'Traffic Shaping', 'service-policy': 'Configure Flow Next / Configure QoS Service Policy',
  'conform-action': 'action when rate is less than conform burst', 'exceed-action': 'action when rate is within conform and conform + exceed burst', 'violate-action': 'action when rate is greater than conform + exceed burst',
  shutdown: 'Shutdown the selected interface', 'load-interval': 'Specify interval for load calculation for an interface', trust: 'Configure trust', 'priority-queue': 'Priority queue configuration',
  switchport: 'Set switching mode characteristics', 'spanning-tree': 'Spanning Tree Subsystem', permit: 'Specify packets to forward', deny: 'Specify packets to reject', remark: 'Access list entry comment',
  'udp-jitter': 'UDP Jitter Operation', 'icmp-echo': 'ICMP Echo Operation', tos: 'Type Of Service', frequency: 'Frequency of an operation', threshold: 'Operation threshold in milliseconds', timeout: 'Timeout of an operation',
  do: 'To run exec commands in config mode', no: 'Negate a command or set its defaults', input: 'Assign policy-map to the input of an interface', output: 'Assign policy-map to the output of an interface',
  average: 'configure token bucket: CIR (bps) and Bc (bits) for Traffic Shaping', remaining: 'Allocate remaining bandwidth to this class', percent: '% of total Bandwidth', cir: 'Committed information rate',
  device: 'trusted device class', 'dscp-based': 'Enable dscp-based WRED as drop policy', 'precedence-based': 'Enable precedence-based WRED as drop policy', out: 'egress priority queue',
  'ip-address': 'IP address', 'cos-dscp': 'Modify cos-dscp map', vlan: 'Set VLAN when interface is in access mode', mode: 'Set trunking mode of the interface', voice: 'Voice appliance attributes',
  nbar: 'Network-Based Application Recognition', 'protocol-discovery': 'Enable NBAR protocol discovery', auto: 'Configure Automation', voip: 'Configure AutoQoS for VoIP',
  'reaction-configuration': 'IP SLAs Reaction Configuration', react: 'Element to react upon',
  'match-any': 'Logical-OR all matching statements under this classmap', 'match-all': 'Logical-AND all matching statements under this classmap', address: 'Set the IP address of an interface',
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
const pktSize = it => it.f.app === 'voix' ? Math.round(callBw(it.f.codec) * 1000 / 8 / 50) : it.f.app === 'sig' ? 420 : it.f.app === 'visio' ? 1100 : it.f.app === 'enc' ? 1316 : 1400;
function cnt(L, d, key, bps, it) { const el = Math.max(0, L.t - (d.att[key] || 0)) + 30; const by = Math.round(bps / 8 * el); const ps = it ? pktSize(it) : 1200; return { p: Math.round(by / ps), b: by }; }
function offered(it) { return it.el ? (it.thr || 0) * (1 + (it.pR || 0)) : it.f && !it.f.el ? flowKbps(it.f) * 1000 : it.kin; }
function dropped(it) { return it.el ? (it.thr || 0) * (it.pR || 0) : flowKbps(it.f) * 1000 * (it.lossR || 0); }
function matchLines(d, name) {
  if (name === 'class-default') return ['Match: any '];
  const cm = d.cmaps[name]; if (!cm) return [];
  return cm.m.map(m => (m.neg ? 'Match: not ' : 'Match: ') + (m.t === 'dscp' ? ' dscp ' + m.v.map(v => `${dscpName(v)} (${v})`).join(' ') : m.t === 'prec' ? ' precedence ' + m.v.join(' ') :
    m.t === 'acl' ? 'access-group name ' + m.v : m.t === 'proto' ? 'protocol ' + m.v : m.t === 'cos' ? ' cos  ' + m.v.join(' ') + ' ' : 'any '));
}
function wredRows(c, el, ind) {
  const ql = c.q ? c.q.ql : 64; const mn = Math.round(ql * 0.5), mx = ql; const by = {};
  c.items.forEach(it => { by[it.d] = by[it.d] || []; by[it.d].push(it); });
  const rows = Object.keys(by).map(Number).sort((a, b) => a - b).map(v => {
    const its = by[v]; const tx = its.reduce((s, it) => s + (it.thr || 0), 0), dr = its.reduce((s, it) => s + dropped(it), 0);
    const pT = Math.round(tx / 8 * el / 1400), bT = Math.round(tx / 8 * el), pD = Math.round(dr / 8 * el / 1400), bD = Math.round(dr / 8 * el);
    const lo = v === 46 ? Math.round(ql * 0.8) : (v & 6) === 6 ? Math.round(ql * 0.35) : (v & 6) === 4 ? Math.round(ql * 0.42) : mn;
    return `${ind}${dscpName(v).padEnd(10)}${(pT + '/' + bT).padStart(17)}${(pD + '/' + bD).padStart(17)}${'0/0'.padStart(12)}${String(lo).padStart(18)}${String(mx).padStart(14)}  1/10`;
  });
  return [`${ind}Exp-weight-constant: 9 (1/512)`, `${ind}Mean queue depth: ${c.q ? c.q.depth : 0} packets`,
    `${ind}dscp       Transmitted         Random drop      Tail drop          Minimum        Maximum     Mark`,
    `${ind}        pkts/bytes            pkts/bytes       pkts/bytes          thresh         thresh     prob`, ind, ...rows];
}
function policeLines(L, d, key, c, ind, el) {
  const p = c.cl.police, st = c.pst || { P: p.cir || 0, conf: 0, exc: 0 };
  const cir = Math.round(st.P), bc = p.bc || Math.round(cir / 32);
  const cf = Math.round(st.conf / 8 * el), ex = Math.round(st.exc / 8 * el);
  const act = a => a.a === 'set-dscp-transmit' ? `set-dscp-transmit ${dscpName(a.v)}` : a.a;
  return [`${ind}police:`, `${ind}    cir ${cir} bps, bc ${bc} bytes`, `${ind}  conformed ${Math.round(cf / 1200)} packets, ${cf} bytes; actions:`, `${ind}    ${act(p.conform)} `,
    `${ind}  exceeded ${Math.round(ex / 1200)} packets, ${ex} bytes; actions:`, `${ind}    ${act(p.exceed)} `, `${ind}  conformed ${fmtRate(st.conf)} bps, exceeded ${fmtRate(st.exc)} bps`];
}
function classBlock(L, d, key, c, C, ind) {
  const out = []; const el = Math.max(0, L.t - (d.att[key] || 0)) + 30;
  const off = c.items.reduce((s, it) => s + offered(it), 0), dr = c.items.reduce((s, it) => s + dropped(it), 0);
  const tb = Math.round(off / 8 * el), tp = c.items.reduce((s, it) => s + Math.round(offered(it) / 8 * el / pktSize(it)), 0);
  const cm = d.cmaps[c.name]; const typ = c.name === 'class-default' ? 'match-any' : cm && cm.any ? 'match-any' : 'match-all';
  out.push('', `${ind}Class-map: ${c.name} (${typ})  `, `${ind}  ${tp} packets, ${tb} bytes`, `${ind}  30 second offered rate ${fmtRate(off)} bps, drop rate ${fmtRate(dr)} bps`);
  matchLines(d, c.name).forEach(m => out.push(`${ind}  ${m}`));
  const cl = c.cl; const i2 = ind + '  ';
  if (cl.set != null) out.push(`${i2}QoS Set`, `${i2}  dscp ${dscpName(cl.set)}`, `${i2}    Marker statistics: Disabled`);
  if (cl.police) out.push(...policeLines(L, d, key, c, i2, el));
  if (cl.prio) {
    const rate = cl.prio.kbps ? cl.prio.kbps : cl.prio.pct ? Math.round(C * cl.prio.pct / 100 / 1000) : null;
    const bd = Math.round(dr / 8 * el / Math.max(1, pktSize(c.items[0] || { f: { app: 'voix', codec: 'g711' } })));
    if (rate) out.push(`${i2}Priority: ${cl.prio.pct ? cl.prio.pct + '% (' + rate + ' kbps)' : rate + ' kbps'}, burst bytes ${Math.round(rate * 1000 * 0.2 / 8)}, b/w exceed drops: ${bd}`, '');
    else out.push(`${i2}Priority: Strict, b/w exceed drops: 0`, '');
    if (cl.prio.level) out.push(`${i2}Priority Level: ${cl.prio.level} `);
  } else if (isQueuing(cl) && !cl.child) {
    const q = c.q || { ql: 64, depth: 0 }; const tdp = c.items.reduce((s, it) => s + Math.round(dropped(it) / 8 * el / pktSize(it)), 0);
    const ob = c.items.reduce((s, it) => s + (it.el ? (it.thr || 0) : flowKbps(it.f) * 1000 * (1 - (it.lossR || 0))), 0);
    out.push(`${i2}Queueing`, `${i2}queue limit ${q.ql} packets`, (cl.fq ? `${i2}(queue depth/total drops/no-buffer drops/flowdrops) ${q.backlog ? q.depth : 0}/${tdp}/0/${tdp}` : `${i2}(queue depth/total drops/no-buffer drops) ${q.backlog ? q.depth : 0}/${tdp}/0`), `${i2}(pkts output/bytes output) ${Math.max(0, tp - tdp)}/${Math.round(ob / 8 * el)}`);
    if (cl.shape && !cl.child) out.push(`${i2}shape (average) cir ${shapeRate(cl, C)}, bc ${Math.round(shapeRate(cl, C) / 250)}, be ${Math.round(shapeRate(cl, C) / 250)}`, `${i2}target shape rate ${shapeRate(cl, C)}`);
    if (cl.bw) out.push(cl.bw.kbps ? `${i2}bandwidth ${cl.bw.kbps} (kbps)` : `${i2}bandwidth ${cl.bw.pct}% (${Math.round(C * cl.bw.pct / 100 / 1000)} kbps)`);
    if (cl.bwr) out.push(cl.bwr.pct != null ? `${i2}bandwidth remaining ${cl.bwr.pct}%` : `${i2}bandwidth remaining ratio ${cl.bwr.ratio} `);
    if (cl.fq) out.push(`${i2}Fair-queue: per-flow queue limit ${Math.max(1, Math.floor(q.ql / 4))} packets`);
    if (cl.wred) out.push(...wredRows(c, el, i2));
  }
  if (cl.child) {
    const sr = cl.shape ? shapeRate(cl, C) : null;
    const tdp = 0;
    out.push(`${i2}Queueing`, `${i2}queue limit ${qlDefault(sr || C)} packets`, `${i2}(queue depth/total drops/no-buffer drops) 0/${tdp}/0`, `${i2}(pkts output/bytes output) ${tp}/${tb}`);
    if (sr) out.push(`${i2}shape (average) cir ${sr}, bc ${Math.round(sr / 250)}, be ${Math.round(sr / 250)}`, `${i2}target shape rate ${sr}`);
    out.push('', `${i2}Service-policy : ${cl.child}`);
    if (c.child) out.push(...policyBlock(L, d, key, c.child, ind + '    '));
  }
  return out;
}
const shapeRate = (cl, C) => Math.round(cl.shape.pct != null ? C * cl.shape.pct / 100 : cl.shape.avg);
function policyBlock(L, d, key, node, ind) {
  const out = [];
  const pr = (node.classes || []).filter(c => c.cl.prio);
  if (pr.length) {
    const el = Math.max(0, L.t - (d.att[key] || 0)) + 30;
    const ob = pr.reduce((s, c) => s + c.items.reduce((t, it) => t + (it.el ? (it.thr || 0) : flowKbps(it.f) * 1000 * (1 - (it.lossR || 0))), 0), 0);
    const pk = pr.reduce((s, c) => s + c.items.reduce((t, it) => t + Math.round((it.el ? (it.thr || 0) : flowKbps(it.f) * 1000 * (1 - (it.lossR || 0))) / 8 * el / pktSize(it)), 0), 0);
    out.push('', `${ind}queue stats for all priority classes:`, `${ind}  Queueing`, `${ind}  queue limit 512 packets`, `${ind}  (queue depth/total drops/no-buffer drops) 0/0/0`, `${ind}  (pkts output/bytes output) ${pk}/${Math.round(ob / 8 * el)}`);
  }
  for (const c of node.classes || []) out.push(...classBlock(L, d, key, c, node.C, ind));
  return out;
}
function nodeFor(L, rn, ifn, dir) {
  const d = L.D[rn]; const i = d.ifs[ifn];
  if (dir === 'out' && ifn === WAN && L.c.eg[rn]) return L.c.eg[rn].node;
  if (dir === 'in' && L.c.items[rn + '|' + ifn + '|in']) return Object.assign({ C: i.speed * 1000 }, L.c.items[rn + '|' + ifn + '|in']);
  // politique attachée ailleurs (LAN en sortie, WAN en entrée, port de commutateur) : classes sans trafic de transit modélisé, ou trafic du sens opposé
  const pm = d.pmaps[i.sp[dir]]; if (!pm) return null;
  const its = [];
  if (!d.sw && ((dir === 'out' && ifn === LAN) || (dir === 'in' && ifn === WAN))) {
    // trafic venant de l'autre site
    const eg = L.c.eg[peerOf(rn)]; if (eg) eg.items.forEach(it => its.push(Object.assign({}, it, { d: it.dWan, lossR: 0, pR: 0 })));
  }
  if (d.sw && dir === 'in') {
    for (const f of Object.values(L.F)) if (f.sw === rn) { const p = +ifn.split('/').pop(); if (p >= f.ports[0] && p <= f.ports[1]) its.push({ f, el: !!f.el, d: nftMark(L, f, f.dscp), kin: flowKbps(f) * 1000, thr: (L.c.fl[f.id] || {}).thr * 1000 || 0, lossR: 0, pR: 0 }); }
  }
  const cls = polClasses(pm).map(cl => ({ name: cl.name, cl, items: [] }));
  its.forEach(it => { const k = cls.find(c => cmapMatch(d, c.name, it.f, it.d)) || cls[cls.length - 1]; k.items.push(it); });
  return { name: i.sp[dir], C: i.speed * 1000, classes: cls };
}
function showPmapIf(S, a) {
  const L = S.L, d = R(S); const out = []; let only = null, dir = null, cls = null;
  for (let k = 0; k < a.length; k++) {
    const w = a[k].toLowerCase();
    if ('input'.startsWith(w) && w.length > 1) dir = 'in'; else if ('output'.startsWith(w) && w.length > 1) dir = 'out';
    else if ('class'.startsWith(w) && w.length > 2) { cls = a[++k]; if (!cls) return INC; }
    else { const n = normIf(a[k] + (a[k + 1] && /^\d/.test(a[k + 1]) ? a[++k] : '')); if (!n || !d.ifs[n]) return { caret: k }; only = n; }
  }
  ev(L, 'pmapif', { d: S.rn, i: only, dir });
  for (const [ifn, i] of Object.entries(d.ifs)) {
    if (only && ifn !== only) continue;
    const dirs = ['in', 'out'].filter(x => i.sp[x] && (!dir || dir === x)); if (!dirs.length) continue;
    out.push(` ${ifn} `);
    for (const x of dirs) {
      const node = nodeFor(L, S.rn, ifn, x); if (!node) continue;
      out.push('', `  Service-policy ${x === 'in' ? 'input' : 'output'}: ${i.sp[x]}`);
      const key = ifn + '|' + x;
      let blk = policyBlock(L, d, key, node, '    ');
      if (cls) { const s = blk.findIndex(l => l.includes(`Class-map: ${cls} (`)); if (s < 0) blk = []; else { let e = s + 1; while (e < blk.length && !/Class-map: /.test(blk[e])) e++; blk = blk.slice(s - 1, e); } }
      out.push(...blk);
    }
    out.push('');
  }
  return out.join('\n');
}
function fmtPolClass(cl, ind) {
  const o = [];
  if (cl.prio) o.push(cl.prio.kbps ? `${ind}priority ${cl.prio.kbps} (kbps)` + (cl.prio.burst ? ` ${cl.prio.burst} (bytes)` : '') : cl.prio.pct ? `${ind}priority ${cl.prio.pct} (%)` : `${ind}priority` + (cl.prio.level ? ` level ${cl.prio.level}` : ''));
  if (cl.bw) o.push(cl.bw.kbps ? `${ind}bandwidth ${cl.bw.kbps} (kbps)` : `${ind}bandwidth ${cl.bw.pct} (%)`);
  if (cl.bwr) o.push(cl.bwr.pct != null ? `${ind}bandwidth remaining ${cl.bwr.pct} (%)` : `${ind}bandwidth remaining ratio ${cl.bwr.ratio}`);
  if (cl.shape) o.push(`${ind}Average Rate Traffic Shaping`, cl.shape.pct != null ? `${ind}cir ${cl.shape.pct}%` : `${ind}cir ${cl.shape.avg} (bps)`);
  if (cl.fq) o.push(`${ind}fair-queue`);
  if (cl.wred) o.push(`${ind}random-detect ${cl.wred}-based`);
  if (cl.ql) o.push(`${ind}queue-limit ${cl.ql} packets`);
  if (cl.police) { const p = cl.police; o.push(`${ind}police ${p.pct != null ? 'cir percent ' + p.pct : 'cir ' + p.cir + ' bc ' + (p.bc || Math.round(p.cir / 32))}`, `${ind}  conform-action ${actTxt(p.conform)} `, `${ind}  exceed-action ${actTxt(p.exceed)} `); }
  if (cl.set != null) o.push(`${ind}set dscp ${dscpName(cl.set)}`);
  if (cl.child) o.push(`${ind}service-policy ${cl.child}`);
  return o;
}
const actTxt = a => a.a === 'set-dscp-transmit' ? 'set-dscp-transmit ' + dscpName(a.v) : a.a;
function showPmap(S, a) {
  const d = R(S); const names = a[0] ? [a[0]] : Object.keys(d.pmaps);
  if (a[0] && !d.pmaps[a[0]]) return `Policy Map ${a[0]} not found`;
  return names.map(n => { const pm = d.pmaps[n]; return [`  Policy Map ${n}`, ...pm.cls.flatMap(c => [`    Class ${c.name}`, ...fmtPolClass(c, '      ')])].join('\n'); }).join('\n\n');
}
function showCmap(S, a) {
  const d = R(S); const names = (a[0] ? [a[0]] : Object.keys(d.cmaps)); if (a[0] && !d.cmaps[a[0]] && a[0] !== 'class-default') return `Class-map ${a[0]} not found`;
  const out = [];
  names.forEach((n, k) => { const cm = d.cmaps[n]; out.push(` Class Map ${cm.any ? 'match-any' : 'match-all'} ${n} (id ${k + 1})`); if (cm.desc) out.push(`   Description: ${cm.desc}`); cm.m.forEach(m => out.push('   ' + matchLines(d, n)[cm.m.indexOf(m)].replace(/^Match:/, 'Match ').replace('Match  ', 'Match '))); out.push(''); });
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

// ---------------------------------------------------------------- IP SLA
const CODECP = { g711alaw: { sz: 172, iv: 20 }, g711ulaw: { sz: 172, iv: 20 }, g729a: { sz: 32, iv: 20 } };
function slaRun(L, d, n) {
  const s = d.sla[n]; if (!s) return null;
  const peer = Object.values(L.D).find(x => x.kind === 'ios' && !x.sw && x.name !== d.name);
  const reach = peer && Object.values(peer.ifs).some(i => i.ip && i.ip.split('/')[0] === s.dst) || /^10\.(10|20)\./.test(s.dst);
  if (d.ifs[WAN].shut || !reach) return { code: 'Timeout' };
  if (s.type === 'udp-jitter' && !(peer && peer.responder)) return { code: 'No connection' };
  const src = d.ifs[WAN].ip.split('/')[0];
  const o = probe(L, { dir: d.name, dscp: s.tos >> 2, src, dst: s.dst, proto: s.type === 'udp-jitter' ? 'udp' : 'icmp', sp: 50505, dp: s.port || 0, local: true });
  const b = probe(L, { dir: peer.name, dscp: s.tos >> 2, src: s.dst, dst: src, proto: s.type === 'udp-jitter' ? 'udp' : 'icmp', sp: s.port || 0, dp: 50505, local: true });
  const sd = prop + o.q, ds = prop + b.q;
  const np = s.np || 1000; const lsd = Math.round(np * o.loss), lds = Math.round((np - lsd) * b.loss);
  const vs = voiceScore(/729/.test(s.codec || '') ? 'g729' : 'g711', (o.q + b.q) / 2, Math.max(o.j, b.j), (lsd + lds) / np);
  return { code: 'OK', sd, ds, rtt: sd + ds, jsd: o.j, jds: b.j, lsd, lds, np, mos: vs.mos, icpif: vs.icpif, cls: o.path, dscp: o.d };
}
function showSlaStats(S, a) {
  const L = S.L, d = R(S); const ids = a[0] ? [a[0]] : Object.keys(d.sla);
  if (a[0] && !d.sla[a[0]]) return '%No IPSLAs operation found with id ' + a[0];
  const out = ['IPSLAs Latest Operation Statistics', ''];
  for (const n of ids) {
    const s = d.sla[n]; const sc = d.sched[n];
    out.push(`IPSLA operation id: ${n}`);
    if (!sc) { out.push(`Type of operation: ${s.type}`, '        Latest RTT: NoConnection/Busy/Timeout', 'Latest operation start time: Unknown', 'Latest operation return code: Unknown', 'Number of successes: 0', 'Number of failures: 0', 'Operation time to live: 0', ''); continue; }
    const r = slaRun(L, d, n); const c = clk(L); const st = `${two(c.h)}:${two(c.m)}:${two(c.s)} CET Wed Dec 16 2026`;
    const runs = Math.floor(Math.max(0, L.t - sc.start) / (s.freq || 60)) + 1;
    if (r.code !== 'OK') { out.push(`Type of operation: ${s.type}`, '        Latest RTT: NoConnection/Busy/Timeout', `Latest operation start time: ${st}`, `Latest operation return code: ${r.code}`, 'Number of successes: 0', `Number of failures: ${runs}`, 'Operation time to live: Forever', ''); continue; }
    ev(L, 'sla', { d: d.name, n: +n, mos: r.mos, tos: s.tos, cls: r.cls, type: s.type });
    const rc = (d.react || {})[n];
    if (rc && rc.el === 'mos' && rc.type !== 'never') { const below = r.mos * 100 < rc.lo; if (below !== !!rc.down) { rc.down = below; emit(L, d.name, `${stamp(L)}: %RTT-3-IPSLATHRESHOLD: IP SLAs(${n}): Threshold ${below ? 'Occurred' : 'Cleared'} for MOS`); } }
    const mn = x => Math.max(1, Math.round(x * 0.85)), mx = x => Math.round(x * 1.6 + 2);
    if (s.type === 'icmp-echo') { out.push('Type of operation: icmp-echo', `        Latest RTT: ${Math.round(r.rtt)} milliseconds`, `Latest operation start time: ${st}`, 'Latest operation return code: OK', `Number of successes: ${runs}`, 'Number of failures: 0', 'Operation time to live: Forever', ''); continue; }
    out.push('Type of operation: udp-jitter', `        Latest RTT: ${Math.round(r.rtt)} milliseconds`, `Latest operation start time: ${st}`, 'Latest operation return code: OK', 'RTT Values:',
      `        Number Of RTT: ${r.np - r.lsd - r.lds}             RTT Min/Avg/Max: ${mn(r.rtt)}/${Math.round(r.rtt)}/${mx(r.rtt)} milliseconds`, 'Latency one-way time:',
      `        Number of Latency one-way Samples: ${r.np - r.lsd - r.lds}`,
      `        Source to Destination Latency one way Min/Avg/Max: ${mn(r.sd)}/${Math.round(r.sd)}/${mx(r.sd)} milliseconds`,
      `        Destination to Source Latency one way Min/Avg/Max: ${mn(r.ds)}/${Math.round(r.ds)}/${mx(r.ds)} milliseconds`, 'Jitter Time:',
      `        Number of SD Jitter Samples: ${r.np - r.lsd - 1}`, `        Number of DS Jitter Samples: ${r.np - r.lsd - r.lds - 1}`,
      `        Source to Destination Jitter Min/Avg/Max: 0/${Math.round(r.jsd)}/${Math.round(r.jsd * 3 + 1)} milliseconds`,
      `        Destination to Source Jitter Min/Avg/Max: 0/${Math.round(r.jds)}/${Math.round(r.jds * 3 + 1)} milliseconds`, 'Over Threshold:',
      `        Number Of RTT Over Threshold: 0 (0%)`, 'Packet Loss Values:', `        Loss Source to Destination: ${r.lsd}`,
      `        Source to Destination Loss Periods Number: ${r.lsd ? Math.max(1, Math.round(r.lsd / 3)) : 0}`, `        Source to Destination Loss Period Length Min/Max: ${r.lsd ? 1 : 0}/${r.lsd ? Math.min(r.lsd, 6) : 0}`,
      `        Source to Destination Inter Loss Period Length Min/Max: ${r.lsd ? 2 : 0}/${r.lsd ? Math.round(r.np / Math.max(1, r.lsd)) * 2 : 0}`, `        Loss Destination to Source: ${r.lds}`,
      `        Destination to Source Loss Periods Number: ${r.lds ? Math.max(1, Math.round(r.lds / 3)) : 0}`, `        Destination to Source Loss Period Length Min/Max: ${r.lds ? 1 : 0}/${r.lds ? Math.min(r.lds, 6) : 0}`,
      `        Destination to Source Inter Loss Period Length Min/Max: ${r.lds ? 2 : 0}/${r.lds ? Math.round(r.np / Math.max(1, r.lds)) * 2 : 0}`,
      `        Out Of Sequence: 0      Tail Drop: 0`, `        Packet Late Arrival: 0  Packet Skipped: 0`, 'Voice Score Values:',
      `        Calculated Planning Impairment Factor (ICPIF): ${r.icpif}`, `        MOS score: ${r.mos.toFixed(2)}`, `Number of successes: ${runs}`, 'Number of failures: 0', 'Operation time to live: Forever', '');
  }
  return out.join('\n');
}
function showSlaSum(S) {
  const L = S.L, d = R(S); const out = ['IPSLAs Latest Operation Summary', 'Codes: * active, ^ inactive, ~ pending', 'All Stats are in milliseconds. Stats with u are in microseconds', '',
    'ID           Type        Destination       Stats       Return      Last', '                                                       Code        Run', '-----------------------------------------------------------------------'];
  for (const n of Object.keys(d.sla)) {
    const s = d.sla[n], sc = d.sched[n]; const r = sc ? slaRun(L, d, n) : null;
    out.push(`${(sc ? '*' : '^') + n}`.padEnd(13) + s.type.padEnd(12) + s.dst.padEnd(18) + (r && r.code === 'OK' ? 'RTT=' + Math.round(r.rtt) : '-').padEnd(12) + (r ? r.code : '-').padEnd(12) + (sc ? `${Math.round((L.t - sc.start) % (s.freq || 60))} seconds ago` : 'never'));
  }
  return out.join('\n');
}
function showSlaCfg(S, a) {
  const d = R(S); const ids = a[0] ? [a[0]] : Object.keys(d.sla); const out = ['IP SLAs Infrastructure Engine-III'];
  for (const n of ids) {
    const s = d.sla[n]; if (!s) return '%No IPSLAs operation found with id ' + n; const sc = d.sched[n]; const cp = CODECP[s.codec] || CODECP.g711alaw;
    out.push(`Entry number: ${n}`, 'Owner: ', 'Tag: ', `Operation timeout (milliseconds): ${s.to}`, `Type of operation to perform: ${s.type}`, `Target address/Source address: ${s.dst}/0.0.0.0`);
    if (s.type === 'udp-jitter') out.push(`Target port/Source port: ${s.port}/0`, `Type Of Service parameter: 0x${s.tos.toString(16).toUpperCase()}`, `Codec Type: ${s.codec || 'none'}`, `Codec Number Of Packets: ${s.np}`, `Codec Packet Size: ${cp.sz}`, `Codec Interval (milliseconds): ${cp.iv}`, 'Advantage Factor: 0', 'Verify data: No', 'Vrf Name: ', 'Control Packets: enabled');
    else out.push(`Type Of Service parameter: 0x${s.tos.toString(16).toUpperCase()}`, 'Request size (ARR data portion): 28', 'Verify data: No', 'Vrf Name: ');
    out.push('Schedule:', `   Operation frequency (seconds): ${s.freq}  (not considered if randomly scheduled)`, `   Next Scheduled Start Time: ${sc ? 'Start Time already passed' : 'Pending trigger'}`, '   Group Scheduled : FALSE', '   Randomly Scheduled : FALSE', `   Life (seconds): ${sc ? (sc.life === 'forever' ? 'Forever' : sc.life) : 3600}`, `Threshold (milliseconds): ${s.thr}`, '');
  }
  return out.join('\n');
}
// ---------------------------------------------------------------- NBAR2 : découverte des protocoles
const NBARNAME = { voix: 'rtp', visio: 'rtp', sig: 'sip', metier: 'ssl', nav: 'ssl', guest: 'ssl', bkp: 'unknown', enc: 'unknown', probe: 'unknown' };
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
  ev(L, 'nbar', { d: d.name });
  return out.join('\n');
}
// ---------------------------------------------------------------- AutoQoS (Catalyst 2960-X)
function showAutoQos(S, a) {
  const d = R(S); let names = Object.keys(d.ifs);
  if (a.length) { if (!/^int/i.test(a[0])) return { caret: 0 }; if (a[1]) { const n = normIf(a.slice(1).join('')); if (!n || !d.ifs[n]) return { caret: 1 }; names = [n]; } }
  const out = []; names.forEach(n => { const i = d.ifs[n]; if (i.aq) out.push(n, `auto qos ${i.aq} `, ''); });
  return out.length ? out.join('\n') : 'AutoQoS not enabled on any interface';
}
// ---------------------------------------------------------------- mls qos (Catalyst 2960-X)
function showMls(S) { const d = R(S); return d.mls ? 'QoS is enabled\nQoS ip packet dscp rewrite is enabled' : 'QoS is disabled\nQoS ip packet dscp rewrite is enabled'; }
function showMlsIf(S, a) {
  const d = R(S); let q = false; const parts = a.slice();
  if (parts.length && 'queueing'.startsWith(parts[parts.length - 1].toLowerCase()) && parts[parts.length - 1].length > 1) { q = true; parts.pop(); }
  let st = false; if (!q && parts.length && 'statistics'.startsWith(parts[parts.length - 1].toLowerCase()) && parts[parts.length - 1].length > 1) { st = true; parts.pop(); }
  let names = Object.keys(d.ifs);
  if (parts.length) { const n = normIf(parts.join('')); if (!n || !d.ifs[n]) return { caret: 0 }; names = [n]; }
  ev(S.L, 'mlsif', { d: d.name, i: names.length === 1 ? names[0] : null, q });
  return names.map(n => {
    const i = d.ifs[n];
    if (st) return mlsStats(S.L, n, i);
    if (q) return [n, `Egress Priority Queue : ${i.pq ? 'enabled' : 'disabled'}`, `Shaped queue weights (absolute) :  25 0 0 0`, `Shared queue weights  :  25 25 25 25`, `The port bandwidth limit : 100  (Operational Bandwidth:100.0)`, `The port is mapped to qset : 1`].join('\n');
    const phoneOk = i.tdev ? i.role === 'phone' : true;
    const mode = i.trust ? 'trust ' + i.trust : 'not trusted';
    const state = !d.mls ? 'not trusted' : i.trust && phoneOk ? 'trust ' + i.trust : 'not trusted';
    return [n, `trust state: ${state}`, `trust mode: ${mode}`, 'trust enabled flag: ena', 'COS override: dis', 'default COS: 0', 'DSCP Mutation Map: Default DSCP Mutation Map', `Trust device: ${i.tdev ? 'cisco-phone' : 'none'}`, 'qos mode: port-based'].join('\n');
  }).join('\n\n');
}
// compteurs par DSCP/CoS du 2960 : « incoming » = marquage reçu sur le port, avant la décision de confiance.
// Un téléphone qui envoie EF (46) et CS3 (24) apparaît donc ici même si le port n'est pas de confiance :
// c'est trust state, pas ce tableau, qui dit si le marquage survit.
function mlsStats(L, n, i) {
  const t = Math.max(60, Math.floor(L.t || 0)), inc = Array(64).fill(0), out = Array(64).fill(0);
  if (!i.shut && i.role !== 'empty') { inc[0] = 37 * t; out[0] = 41 * t; }
  if (i.role === 'phone') { inc[46] = 50 * t; inc[24] = Math.floor(t / 3); out[46] = 50 * t; out[24] = Math.floor(t / 3); }
  const tab = (v, w) => { const r = []; for (let k = 0; k < 64; k += 5) r.push(`  ${String(k).padStart(2)} - ${String(Math.min(k + 4, 63)).padStart(2)} :` + v.slice(k, k + 5).map(x => String(x).padStart(12)).join(' ')); return ['', `  dscp: ${w}`, '-------------------------------', '', ...r]; };
  const cos = v => ['  0 -  4 :' + [v[0], 0, 0, v[24] ? v[24] : 0, 0].map(x => String(x).padStart(12)).join(' '), '  5 -  7 :' + [v[46], 0, 0].map(x => String(x).padStart(12)).join(' ')];
  return [`${n} (All statistics are in packets)`, ...tab(inc, 'incoming'), ...tab(out, 'outgoing'), '', '  cos: incoming', '-------------------------------', '', ...cos(inc), '', '  cos: outgoing', '-------------------------------', '', ...cos(out),
    '  Policer: Inprofile:            0 OutofProfile:            0'].join('\n');
}
function showMlsMaps(S, a) {
  const d = R(S); const w = (a[0] || '').toLowerCase();
  const cd = ['   Cos-dscp map:', '        cos:   0  1  2  3  4  5  6  7', '     --------------------------------', '       dscp: ' + d.cosmap.map(v => String(v).padStart(3)).join('')];
  const dq = ['   Dscp-outputq-threshold map:', '     d1 :d2    0     1     2     3     4     5     6     7     8     9', '     ------------------------------------------------------------',
    '      0 :    02-01 02-01 02-01 02-01 02-01 02-01 02-01 02-01 02-01 02-01', '      1 :    02-01 02-01 02-01 02-01 02-01 02-01 03-01 03-01 03-01 03-01',
    '      2 :    03-01 03-01 03-01 03-01 03-01 03-01 03-01 03-01 03-01 03-01', '      3 :    03-01 03-01 04-01 04-01 04-01 04-01 04-01 04-01 04-01 04-01',
    '      4 :    01-01 01-01 01-01 01-01 01-01 01-01 01-01 01-01 04-01 04-01', '      5 :    04-01 04-01 04-01 04-01 04-01 04-01 04-01 04-01 04-01 04-01', '      6 :    04-01 04-01 04-01 04-01'];
  if (!w || 'cos-dscp'.startsWith(w)) return cd.join('\n') + (w ? '' : '\n\n' + dq.join('\n'));
  if ('dscp-output-q'.startsWith(w)) return dq.join('\n');
  return { caret: 0 };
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
      if (i.role === 'uplink') out.push((d.site === 'siege' ? 'rt-siege' : 'rt-stade').padEnd(17) + cdpIf(n).padEnd(18) + '171'.padEnd(11) + 'R B S I'.padStart(10) + `  ${d.site === 'siege' ? 'ISR4331/K' : 'ISR4321/K'} Gig 0/0/1`);
    }
  } else {
    const sw = d.site === 'siege' ? 'sw-siege' : 'sw-stade';
    out.push(sw.padEnd(17) + 'Gig 0/0/1'.padEnd(18) + '133'.padEnd(11) + 'S I'.padStart(10) + `  ${SW[sw].model.slice(0, 10)} Gig 1/0/48`);
  }
  out.push('', `Total cdp entries displayed : ${out.length - 5}`);
  return out.join('\n');
}
function showVersion(S) {
  const d = R(S);
  if (d.plat === 'c2960') return [`Cisco IOS Software, C2960X Software (C2960X-UNIVERSALK9-M), Version ${d.ver}, RELEASE SOFTWARE (fc1)`, 'Technical Support: http://www.cisco.com/techsupport', 'Copyright (c) 1986-2023 by Cisco Systems, Inc.', '', `${d.host} uptime is 41 weeks, 2 days, 7 hours, 12 minutes`, 'System image file is "flash:c2960x-universalk9-mz.152-7.E8.bin"', '', `cisco ${d.model} (APM86XXX) processor with 524288K bytes of memory.`, '48 Gigabit Ethernet interfaces', '4 Small Form-factor Pluggable ports', '', 'Configuration register is 0xF'].join('\n');
  const isr = d.plat === 'isr';
  return [`Cisco IOS XE Software, Version ${d.ver}`, `Cisco IOS Software [Cupertino], ${isr ? 'ISR' : 'Catalyst L3 Switch'} Software (${isr ? 'X86_64_LINUX_IOSD-UNIVERSALK9-M' : 'CAT9K_IOSXE'}), Version 17.9.4a, RELEASE SOFTWARE (fc3)`, 'Technical Support: http://www.cisco.com/techsupport', 'Copyright (c) 1986-2023 by Cisco Systems, Inc.', '',
    `${d.host} uptime is 23 weeks, 4 days, 2 hours, 51 minutes`, `System image file is "bootflash:${isr ? 'isr4300-universalk9.17.09.04a.SPA.bin' : 'packages.conf'}"`, '', `cisco ${d.model} (${isr ? '1RU' : 'X86'}) processor with 1795999K/6147K bytes of memory.`,
    ...(isr ? ['Technology Package License Information:', '', 'Technology    Type             Technology-package   Technology-package', '                               Current              Next Reboot', '------------------------------------------------------------------', 'Smart License Perpetual        network-advantage    network-advantage', 'Smart License Subscription     dna-advantage        dna-advantage', ''] : []),
    `${Object.keys(d.ifs).length} Gigabit Ethernet interfaces`, 'Configuration register is 0x2102'].join('\n');
}
function showClock(S) { const c = clk(S.L); return `*${two(c.h)}:${two(c.m)}:${two(c.s)}.${String((S.L.seq * 37) % 1000).padStart(3, '0')} CET Wed Dec 16 2026`; }
function showLog(S) {
  const d = R(S);
  return [`Syslog logging: enabled (0 messages dropped, 0 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)`, '', `Log Buffer (8192 bytes):`, '', ...d.log].join('\n');
}
// ---------------------------------------------------------------- show running-config
function runCfg(L, d, onlyIf) {
  const o = [];
  const ifBlock = (n, i) => {
    const b = [`interface ${n}`];
    if (i.desc) b.push(` description ${i.desc}`);
    if (d.sw) {
      if (i.mode === 'trunk') b.push(' switchport mode trunk'); else if (i.role !== 'empty') { b.push(` switchport access vlan ${i.vlan}`, ' switchport mode access'); if (i.vvlan) b.push(` switchport voice vlan ${i.vvlan}`); }
      if (i.trust) b.push(d.plat === 'c2960' ? ` mls qos trust ${i.trust}` : '');
      if (i.tdev) b.push(d.plat === 'c2960' ? ' mls qos trust device cisco-phone' : ' trust device cisco-phone');
      if (i.aq) b.push(` auto qos ${i.aq} `);
      if (i.pq) b.push(' priority-queue out ');
      if (i.role !== 'uplink' && i.role !== 'empty') b.push(' spanning-tree portfast');
    } else { b.push(i.ip ? ` ip address ${i.ip.split('/')[0]} ${n2ip(len2mask(+i.ip.split('/')[1]))}` : ' no ip address'); if (i.nbar) b.push(' ip nbar protocol-discovery'); }
    if (i.bw) b.push(` bandwidth ${i.bw}`);
    if (i.load && i.load !== 30 && !d.sw) b.push(` load-interval ${i.load}`);
    if (i.shut) b.push(' shutdown');
    if (!d.sw) b.push(' negotiation auto');
    if (i.sp.in) b.push(` service-policy input ${i.sp.in}`);
    if (i.sp.out) b.push(` service-policy output ${i.sp.out}`);
    return b.filter(Boolean);
  };
  if (onlyIf) { const b = ifBlock(onlyIf, d.ifs[onlyIf]); return ['Building configuration...', '', `Current configuration : ${b.join('\n').length + 1} bytes`, '!', ...b, 'end'].join('\n'); }
  o.push('!', `! Last configuration change at ${two(clk(L).h)}:${two(clk(L).m)}:${two(clk(L).s)} CET Wed Dec 16 2026 by quentin`, '!', d.plat === 'c2960' ? 'version 15.2' : 'version 17.9',
    'service timestamps debug datetime msec', 'service timestamps log datetime msec', ...(d.plat === 'isr' ? ['platform qfp utilization monitor load 80', 'no platform punt-keepalive disable-kernel-core'] : []), '!', `hostname ${d.host}`, '!', 'boot-start-marker', 'boot-end-marker', '!');
  if (d.mls) o.push('mls qos', ...(d.cosmap.join() !== '0,8,16,24,32,40,48,56' ? [`mls qos map cos-dscp ${d.cosmap.join(' ')}`] : []), '!');
  for (const [n, cm] of Object.entries(d.cmaps)) { o.push(`class-map ${cm.any ? 'match-any' : 'match-all'} ${n}`); if (cm.desc) o.push(` description ${cm.desc}`); cm.m.forEach(m => o.push(' ' + (m.neg ? 'match not ' : 'match ') + (m.t === 'dscp' ? 'dscp ' + m.v.map(dscpName).join(' ') + ' ' : m.t === 'prec' ? 'precedence ' + m.v.join(' ') : m.t === 'acl' ? 'access-group name ' + m.v : m.t === 'proto' ? 'protocol ' + m.v : m.t === 'cos' ? 'cos ' + m.v.join(' ') : 'any'))); }
  if (Object.keys(d.cmaps).length) o.push('!');
  for (const [n, pm] of Object.entries(d.pmaps)) {
    o.push(`policy-map ${n}`); if (pm.desc) o.push(` description ${pm.desc}`);
    for (const c of pm.cls) {
      o.push(` class ${c.name}`); const x = [];
      if (c.prio) x.push(c.prio.kbps ? `priority ${c.prio.level ? 'level ' + c.prio.level + ' ' : ''}${c.prio.kbps}${c.prio.burst ? ' ' + c.prio.burst : ''}` : c.prio.pct ? `priority ${c.prio.level ? 'level ' + c.prio.level + ' ' : ''}percent ${c.prio.pct}` : `priority${c.prio.level ? ' level ' + c.prio.level : ''}`);
      if (c.bw) x.push(c.bw.kbps ? `bandwidth ${c.bw.kbps}` : `bandwidth percent ${c.bw.pct}`);
      if (c.bwr) x.push(c.bwr.pct != null ? `bandwidth remaining percent ${c.bwr.pct}` : `bandwidth remaining ratio ${c.bwr.ratio}`);
      if (c.shape) x.push(c.shape.pct != null ? `shape average percent ${c.shape.pct}` : `shape average ${c.shape.avg}`);
      if (c.fq) x.push('fair-queue');
      if (c.wred) x.push(c.wred === 'dscp' ? 'random-detect dscp-based' : 'random-detect');
      if (c.ql) x.push(`queue-limit ${c.ql} packets`);
      if (c.set != null) x.push(`set dscp ${dscpName(c.set)}`);
      if (c.police) { const p = c.police; x.push(p.pct != null ? `police cir percent ${p.pct}` : `police cir ${p.cir}${p.bc ? ' bc ' + p.bc : ''}`, ` conform-action ${actTxt(p.conform)} `, ` exceed-action ${actTxt(p.exceed)} `); }
      if (c.child) x.push(`service-policy ${c.child}`);
      x.forEach(l => o.push('  ' + l));
    }
  }
  if (Object.keys(d.pmaps).length) o.push('!');
  for (const [n, i] of Object.entries(d.ifs)) { o.push(...ifBlock(n, i), '!'); }
  for (const [n, a] of Object.entries(d.acls)) { o.push(`ip access-list extended ${n}`); a.rules.forEach(r => o.push(r.remark ? ` ${r.seq} remark ${r.remark}` : ` ${r.seq} ${aceText(r)}`)); o.push('!'); }
  if (d.responder) o.push('ip sla responder');
  for (const [n, s] of Object.entries(d.sla)) {
    o.push(`ip sla ${n}`, s.type === 'udp-jitter' ? ` udp-jitter ${s.dst} ${s.port}${s.codec ? ' codec ' + s.codec : ''}` : ` icmp-echo ${s.dst}`);
    if (s.tos) o.push(`  tos ${s.tos}`); if (s.freq !== 60) o.push(`  frequency ${s.freq}`);
  }
  for (const [n, sc] of Object.entries(d.sched)) o.push(`ip sla schedule ${n} life ${sc.life} start-time now`);
  for (const [n, r] of Object.entries(d.react || {})) o.push(`ip sla reaction-configuration ${n} react ${r.el} threshold-value ${r.hi} ${r.lo} threshold-type ${r.type} action-type ${r.act}`);
  o.push('!', 'line con 0', ' logging synchronous', ' stopbits 1', 'line vty 0 4', ' login local', ' transport input ssh', '!', 'end');
  const txt = o.join('\n');
  return ['Building configuration...', '', `Current configuration : ${txt.length} bytes`, txt].join('\n');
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
    if (req && used + req > C + 1) return `I/f ${ifn} class ${c.name} requested bandwidth ${Math.round(req / 1000)} (kbps), available only ${Math.max(0, Math.round((C - used) / 1000))} (kbps)`;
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
  if (neg) return eachIf(S, (i, n) => { if (i.sp[dir] !== name) return `Policy map ${name} is not attached to ${n} in the ${dir === 'in' ? 'input' : 'output'} direction`; i.sp[dir] = null; d.att[n + '|' + dir] = S.L.t; });
  if (!d.pmaps[name]) return `policy map ${name} not configured`;
  if (d.plat === 'c2960' && dir === 'out') return '%QoS: output service-policy is not supported on this platform (use priority-queue out and srr-queue)';
  if (dir === 'in' && polHasQueuing(d, name)) return `%QoS: queueing actions in policy-map ${name} are not supported in the input direction`;
  return eachIf(S, (i, n) => {
    if (i.sp[dir] && i.sp[dir] !== name) return `Policy map ${i.sp[dir]} is already attached`;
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
  const name = a[k]; if (!name) return INC;
  if (name === 'class-default') return '% class-default is a reserved class name';
  if (neg) { if (Object.values(d.pmaps).some(pm => pm.cls.some(c => c.name === name))) return `Class-map ${name} is being used`; delete d.cmaps[name]; return ''; }
  if (d.cmaps[name] && d.cmaps[name].any !== any && a[0] && /^match-/i.test(a[0])) d.cmaps[name].any = any;
  d.cmaps[name] = d.cmaps[name] || { any, m: [], desc: '' };
  S.ctx = name; S.mode = 'cmap'; return '';
}
function cmapCrit(S, neg, m) {
  const cm = R(S).cmaps[S.ctx]; if (!cm) return '';
  const same = x => x.t === m.t && JSON.stringify(x.v) === JSON.stringify(m.v);
  if (neg) { const k = cm.m.findIndex(same); if (k < 0) return '% Match criterion not found'; cm.m.splice(k, 1); return ''; }
  if (!cm.m.some(same)) cm.m.push(m); return '';
}
function matchDscp(S, a, neg, prec) {
  if (!a.length) return INC; if (a.length > 8) return { caret: 8 };
  const v = []; for (let k = 0; k < a.length; k++) { const x = prec ? (/^[0-7]$/.test(a[k]) ? +a[k] : null) : dscpParse(a[k]); if (x == null) return { caret: k }; v.push(x); }
  return cmapCrit(S, neg, { t: prec ? 'prec' : 'dscp', v });
}
function cfgPolicyMap(S, a, neg) {
  const d = R(S); const name = a[0]; if (!name) return INC; if (/^type$/i.test(name)) return { caret: 0 };
  if (neg) { const u = polUsed(d, name); if (u) return `Policy map ${name} is being used`; delete d.pmaps[name]; return ''; }
  d.pmaps[name] = d.pmaps[name] || { cls: [], desc: '' }; S.ctx = name; S.mode = 'pmap'; return '';
}
function cfgPolClass(S, a, neg) {
  const d = R(S); const pm = d.pmaps[S.ctx]; const name = a[0]; if (!name) return INC;
  if (neg) { const k = pm.cls.findIndex(c => c.name === name); if (k < 0) return `% Class ${name} not found in policy-map ${S.ctx}`; pm.cls.splice(k, 1); return ''; }
  if (name !== 'class-default' && !d.cmaps[name]) return `class map ${name} not configured`;
  let c = pm.cls.find(x => x.name === name);
  if (!c) { c = mkPolClass(name); const def = pm.cls.findIndex(x => x.name === 'class-default'); if (def >= 0 && name !== 'class-default') pm.cls.splice(def, 0, c); else pm.cls.push(c); }
  S.cls = name; S.mode = 'pmapc'; return '';
}
const PC = S => { const pm = R(S).pmaps[S.ctx]; return pm && pm.cls.find(c => c.name === S.cls); };
function num(w, lo, hi) { if (w == null || !/^\d+$/.test(w)) return null; const v = +w; return v >= lo && v <= hi ? v : null; }
function cfgPriority(S, a, neg) {
  const c = PC(S); if (!c) return '';
  if (neg) { c.prio = null; return ''; }
  if (c.bw || c.bwr) return '% Bandwidth and priority are mutually exclusive in a class: remove bandwidth first';
  if (c.name === 'class-default') return '% priority is not supported in class-default';
  let k = 0, level = null;
  if (/^level$/i.test(a[0] || '')) { level = num(a[1], 1, 2); if (level == null) return a[1] ? { caret: 1 } : INC; k = 2; }
  if (!a[k]) { c.prio = { level }; return ''; }
  if (/^percent$/i.test(a[k])) { const p = num(a[k + 1], 1, 100); if (p == null) return a[k + 1] ? { caret: k + 1 } : INC; c.prio = { pct: p, level }; return ''; }
  const kb = num(a[k], 8, 10000000); if (kb == null) return { caret: k };
  const burst = a[k + 1] ? num(a[k + 1], 32, 2000000) : null; if (a[k + 1] && burst == null) return { caret: k + 1 };
  c.prio = { kbps: kb, burst, level }; return '';
}
function cfgBandwidth(S, a, neg) {
  const c = PC(S); if (!c) return '';
  const w = (a[0] || '').toLowerCase();
  if (neg) { if (w && 'remaining'.startsWith(w)) c.bwr = null; else c.bw = null; return ''; }
  if (c.prio) return '% Bandwidth and priority are mutually exclusive in a class: remove priority first';
  if (!w) return INC;
  if ('remaining'.startsWith(w) && w.length > 1) {
    const t = (a[1] || '').toLowerCase();
    if (t && 'percent'.startsWith(t)) { const p = num(a[2], 1, 100); if (p == null) return a[2] ? { caret: 2 } : INC; c.bwr = { pct: p }; return ''; }
    if (t && 'ratio'.startsWith(t)) { const r = num(a[2], 1, 1000); if (r == null) return a[2] ? { caret: 2 } : INC; c.bwr = { ratio: r }; return ''; }
    return t ? { caret: 1 } : INC;
  }
  if ('percent'.startsWith(w) && w.length > 1) { const p = num(a[1], 1, 100); if (p == null) return a[1] ? { caret: 1 } : INC; c.bw = { pct: p }; return ''; }
  const kb = num(a[0], 8, 10000000); if (kb == null) return { caret: 0 }; c.bw = { kbps: kb }; return '';
}
function parseAct(a, k) {
  const w = (a[k] || '').toLowerCase();
  if (w === 'transmit') return { act: { a: 'transmit' }, k: k + 1 };
  if (w === 'drop') return { act: { a: 'drop' }, k: k + 1 };
  if (w === 'set-dscp-transmit') { const v = dscpParse(a[k + 1]); if (v == null) return { err: k + 1 }; return { act: { a: 'set-dscp-transmit', v }, k: k + 2 }; }
  if (w === 'set-prec-transmit') { const v = num(a[k + 1], 0, 7); if (v == null) return { err: k + 1 }; return { act: { a: 'set-dscp-transmit', v: v << 3 }, k: k + 2 }; }
  return { err: k };
}
function cfgPolice(S, a, neg) {
  const c = PC(S); if (!c) return '';
  if (neg) { c.police = null; return ''; }
  if (!a.length) return INC;
  const p = { cir: null, pct: null, bc: null, conform: { a: 'transmit' }, exceed: { a: 'drop' }, violate: null };
  let k = 0, pos = 0, inline = false;
  while (k < a.length) {
    const w = a[k].toLowerCase();
    if (w === 'cir') { if (/^percent$/i.test(a[k + 1] || '')) { const v = num(a[k + 2], 1, 100); if (v == null) return a[k + 2] ? { caret: k + 2 } : INC; p.pct = v; k += 3; continue; } const v = num(a[k + 1], 8000, 10000000000); if (v == null) return a[k + 1] ? { caret: k + 1 } : INC; p.cir = v; k += 2; continue; }
    if (w === 'rate') { const v = num(a[k + 1], 8000, 10000000000); if (v == null) return { caret: k + 1 }; p.cir = v; k += 2; continue; }
    if (w === 'bc' || w === 'be' || w === 'pir') { const v = num(a[k + 1], 1, 10000000000); if (v == null) return a[k + 1] ? { caret: k + 1 } : INC; if (w === 'bc') p.bc = v; k += 2; continue; }
    if (/^(conform|exceed|violate)-action$/.test(w)) { const r = parseAct(a, k + 1); if (r.err != null) return a[r.err] ? { caret: r.err } : INC; p[w.split('-')[0]] = r.act; k = r.k; inline = true; continue; }
    if (/^\d+$/.test(w) && pos < 3) { const v = +w; if (pos === 0) { if (v < 8000) return { caret: k }; p.cir = v; } else if (pos === 1) p.bc = v; pos++; k++; continue; }
    return { caret: k };
  }
  if (p.cir == null && p.pct == null) return INC;
  c.police = p;
  if (!inline) { S.mode = 'police'; }
  return '';
}
function cfgPolAct(S, a, neg, which) {
  const c = PC(S); if (!c || !c.police) return '';
  if (neg) { c.police[which] = which === 'conform' ? { a: 'transmit' } : which === 'exceed' ? { a: 'drop' } : null; return ''; }
  const r = parseAct(a, 0); if (r.err != null) return a[r.err] ? { caret: r.err } : INC; if (r.k < a.length) return { caret: r.k };
  c.police[which] = r.act; return '';
}
function cfgShape(S, a, neg) {
  const c = PC(S); if (!c) return '';
  if (neg) { c.shape = null; return ''; }
  if (!/^average$/i.test(a[0] || '')) return a[0] ? { caret: 0 } : INC;
  if (/^percent$/i.test(a[1] || '')) { const p = num(a[2], 1, 100); if (p == null) return a[2] ? { caret: 2 } : INC; c.shape = { pct: p }; return ''; }
  const v = num(a[1], 8000, 10000000000); if (v == null) return a[1] ? { caret: 1 } : INC;
  c.shape = { avg: v }; return '';
}
function cfgSet(S, a, neg) {
  const c = PC(S); if (!c) return '';
  let k = 0; if (/^ip$/i.test(a[0] || '')) k = 1;
  if (!/^dscp$/i.test(a[k] || '')) return a[k] ? { caret: k } : INC;
  if (neg) { c.set = null; return ''; }
  const v = dscpParse(a[k + 1]); if (v == null) return a[k + 1] ? { caret: k + 1 } : INC; c.set = v; return '';
}
function cfgChild(S, a, neg) {
  const d = R(S), c = PC(S); if (!c) return '';
  if (neg) { c.child = null; return ''; }
  const n = a[0]; if (!n) return INC; if (/^(input|output)$/i.test(n)) return { caret: 0 };
  if (!d.pmaps[n]) return `policy map ${n} not configured`;
  if (n === S.ctx) return '% A policy-map cannot be its own child';
  c.child = n; return '';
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
// ---------------------------------------------------------------- configuration : IP SLA
const SLA_RUN = n => `%Entry already running and cannot be modified (only can delete (no) and start over)\n%(check to see if the probe has finished exiting)`;
function cfgSla(S, a, neg) {
  const d = R(S); const n = num(a[0], 1, 2147483647); if (n == null) return a[0] ? { caret: 0 } : INC;
  if (neg) { delete d.sla[n]; delete d.sched[n]; return ''; }
  if (d.sched[n]) return SLA_RUN(n);
  S.ctx = String(n); S.mode = 'sla'; return '';
}
function cfgSlaOp(S, a, neg, type) {
  const d = R(S); const n = S.ctx;
  if (neg) { delete d.sla[n]; return ''; }
  const ip = a[0]; if (!ip) return INC; if (ip2n(ip) == null) return { caret: 0 };
  if (d.sla[n] && d.sla[n].type !== type) return `%Cannot change the type of an existing operation (${d.sla[n].type})`;
  const s = d.sla[n] || { type, dst: ip, port: 0, codec: null, np: 1000, tos: 0, freq: 60, thr: 5000, to: 5000 };
  s.dst = ip;
  if (type === 'udp-jitter') {
    const p = num(a[1], 1, 65535); if (p == null) return a[1] ? { caret: 1 } : INC; s.port = p;
    for (let k = 2; k < a.length; k++) {
      const w = a[k].toLowerCase();
      if (w === 'codec') { const c = (a[k + 1] || '').toLowerCase(); if (!CODECP[c]) return a[k + 1] ? { caret: k + 1 } : INC; s.codec = c; s.np = 1000; k++; }
      else if (w === 'num-packets' || w === 'codec-numpackets') { const v = num(a[k + 1], 1, 60000); if (v == null) return { caret: k + 1 }; s.np = v; k++; }
      else if (w === 'source-ip') { if (ip2n(a[k + 1] || '') == null) return { caret: k + 1 }; k++; }
      else return { caret: k };
    }
    S.mode = 'slaj';
  } else S.mode = 'slae';
  d.sla[n] = s; return '';
}
function cfgSlaSet(S, a, neg, key, lo, hi, def) {
  const s = R(S).sla[S.ctx]; if (!s) return '';
  if (neg) { s[key] = def; return ''; }
  const v = num(a[0], lo, hi); if (v == null) return a[0] ? { caret: 0 } : INC; s[key] = v; return '';
}
function cfgSlaSched(S, a, neg) {
  const d = R(S); const n = num(a[0], 1, 2147483647); if (n == null) return a[0] ? { caret: 0 } : INC;
  if (neg) { delete d.sched[n]; return ''; }
  if (!d.sla[n]) return `%Error: IP SLAs entry ${n} does not exist`;
  if (d.sched[n]) return SLA_RUN(n);
  let life = 3600, k = 1;
  while (k < a.length) {
    const w = a[k].toLowerCase();
    if (w === 'life') { const x = (a[k + 1] || '').toLowerCase(); if (x === 'forever') life = 'forever'; else if (num(x, 0, 2147483647) != null) life = +x; else return a[k + 1] ? { caret: k + 1 } : INC; k += 2; }
    else if (w === 'start-time') { const x = (a[k + 1] || '').toLowerCase(); if (!x) return INC; if (x === 'now' || x === 'pending') k += 2; else if (x === 'after') k += 3; else return { caret: k + 1 }; if (x === 'pending') return (d.sched[n] = null, delete d.sched[n], ''); }
    else if (w === 'recurring' || w === 'ageout') k += w === 'ageout' ? 2 : 1;
    else return { caret: k };
  }
  d.sched[n] = { life, start: S.L.t }; return '';
}
// ip sla reaction-configuration N react mos threshold-value <haut> <bas> threshold-type immediate action-type trapOnly
function cfgSlaReact(S, a, neg) {
  const d = R(S); const n = num(a[0], 1, 2147483647); if (n == null) return a[0] ? { caret: 0 } : INC;
  d.react = d.react || {};
  if (neg) { delete d.react[n]; return ''; }
  if (!d.sla[n]) return `%Error: IP SLAs entry ${n} does not exist`;
  const r = { el: 'rtt', hi: 5000, lo: 3000, type: 'never', act: 'none' };
  let k = 1;
  while (k < a.length) {
    const w = a[k].toLowerCase();
    if (w === 'react') { const x = (a[k + 1] || '').toLowerCase(); if (!/^(mos|icpif|rtt|jitteravg|packetlossds|packetlosssd|timeout)$/.test(x)) return a[k + 1] ? { caret: k + 1 } : INC; r.el = x; k += 2; }
    else if (w === 'threshold-value') { const hi = num(a[k + 1], 0, 2147483647), lo = num(a[k + 2], 0, 2147483647); if (hi == null || lo == null) return { caret: hi == null ? k + 1 : k + 2 }; r.hi = hi; r.lo = lo; k += 3; }
    else if (w === 'threshold-type') { const x = (a[k + 1] || '').toLowerCase(); if (!/^(immediate|consecutive|never|average|xofy)$/.test(x)) return a[k + 1] ? { caret: k + 1 } : INC; r.type = x; k += 2; if (x === 'consecutive' && /^\d+$/.test(a[k] || '')) k++; }
    else if (w === 'action-type') { const x = (a[k + 1] || '').toLowerCase(); if (!/^(none|traponly|triggeronly|trapandtrigger)$/.test(x)) return a[k + 1] ? { caret: k + 1 } : INC; r.act = a[k + 1]; k += 2; }
    else return { caret: k };
  }
  if (r.el === 'mos' && (r.hi > 500 || r.lo > 500)) return '%Error: MOS threshold values must be between 100 and 500 (MOS x 100)';
  d.react[n] = r; return '';
}
// ---------------------------------------------------------------- ping / traceroute (routeur)
function reachable(L, d, ip) {
  if (Object.values(d.ifs).some(i => i.ip && i.ip.split('/')[0] === ip)) return 'self';
  const n = ip2n(ip); if (n == null) return null;
  const mine = d.site === 'siege' ? '10.10.' : '10.20.', other = d.site === 'siege' ? '10.20.' : '10.10.';
  if (ip.startsWith(mine)) return 'lan';
  if (ip === '172.16.0.1' || ip === '172.16.0.2' || ip.startsWith(other)) return d.ifs[WAN].shut ? null : 'wan';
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
  const gw = d.site === 'siege' ? '172.16.0.2' : '172.16.0.1';
  return `${head}\n  1 ${gw} ${r} msec ${r + 1} msec ${r} msec` + (ip !== gw ? `\n  2 ${ip} ${r + 1} msec ${r + 2} msec ${r + 1} msec` : '');
}

// ---------------------------------------------------------------- tables de commandes par mode
const ISR = ['isr'], SWX = ['c9300', 'c2960'], C29 = ['c2960'], C93 = ['c9300'], MQC = ['isr', 'c9300', 'c2960'];
const SHOW = [
  C_('show running-config', (S, a) => { if (a.length && /^int/i.test(a[0])) { const n = normIf(a.slice(1).join('')); if (!n || !R(S).ifs[n]) return { caret: 1 }; return runCfg(S.L, R(S), n); } if (a.length) return { caret: 0 }; return runCfg(S.L, R(S)); }, { rest: 1, sub: [['interface', 'Show interface configuration']] }),
  C_('show startup-config', S => R(S).saved ? runCfg(S.L, R(S)).replace('Current configuration', 'Using 4096 out of 33554432 bytes\n!\n! Startup configuration') : runCfg(S.L, R(S)).replace('Current configuration', '! NVRAM config last updated before latest changes\n! Startup configuration')),
  C_('show version', S => showVersion(S)),
  C_('show clock', S => showClock(S)),
  C_('show logging', S => showLog(S)),
  C_('show policy-map', (S, a) => showPmap(S, a), { rest: 1, ph: 'WORD' }),
  C_('show policy-map interface', (S, a) => showPmapIf(S, a), { rest: 1, ph: IFPH, sub: [['input', 'Input policy'], ['output', 'Output policy'], ['class', 'Show statistics for individual class']], only: ['isr', 'c9300'] }),
  C_('show class-map', (S, a) => showCmap(S, a), { rest: 1, ph: 'WORD' }),
  C_('show ip access-lists', (S, a) => showAcl(S, a), { rest: 1, ph: 'WORD' }),
  C_('show access-lists', (S, a) => showAcl(S, a), { rest: 1, ph: 'WORD' }),
  C_('show interfaces', (S, a) => showIfs(S, a), { rest: 1, ph: IFPH }),
  C_('show interfaces status', S => showIfStatus(S), { only: SWX }),
  C_('show ip interface brief', S => showIpBrief(S)),
  C_('show ip sla statistics', (S, a) => showSlaStats(S, a), { rest: 1, ph: '<1-2147483647>', only: ISR }),
  C_('show ip sla summary', S => showSlaSum(S), { only: ISR }),
  C_('show ip sla configuration', (S, a) => showSlaCfg(S, a), { rest: 1, ph: '<1-2147483647>', only: ISR }),
  C_('show ip sla reaction-configuration', (S, a) => { const d = R(S); const ids = a[0] ? [a[0]] : Object.keys(d.react || {}); if (!ids.length) return ''; return ids.map(n => { const r = (d.react || {})[n]; if (!r) return `Entry number: ${n}\nReaction Configuration not configured`; return [`Entry number: ${n}`, '', `Index: 1`, `         Reaction: ${r.el}`, `   Threshold Type: ${r.type === 'immediate' ? 'Immediate' : r.type}`, `  Rising (milliseconds): ${r.hi}`, `  Falling (milliseconds): ${r.lo}`, `   Threshold Count: 5`, `   Threshold Count2: 5`, `      Action Type: ${r.act === 'trapOnly' || /^traponly$/i.test(r.act) ? 'Trap only' : r.act}`].join('\n'); }).join('\n\n'); }, { rest: 1, ph: '<1-2147483647>', only: ISR }),
  C_('show ip sla responder', S => R(S).responder ? 'General IP SLA Responder on Control port 1967\nGeneral IP SLA Responder on Control V2 port 1167\nIP SLA Responder is: Enabled\nNumber of control message received: 214 Number of errors: 0\nRecent sources:\n\t172.16.0.1 [18:41:02.118 CET Wed Dec 16 2026]\nRecent error sources:' : 'IP SLA Responder is: Disabled', { only: ISR }),
  C_('show mls qos', S => showMls(S), { only: C29 }),
  C_('show mls qos interface', (S, a) => showMlsIf(S, a), { rest: 1, ph: IFPH, sub: [['queueing', 'queueing information'], ['statistics', 'statistics information']], only: C29 }),
  C_('show mls qos maps', (S, a) => showMlsMaps(S, a), { rest: 1, sub: [['cos-dscp', 'cos-dscp map keyword'], ['dscp-output-q', 'dscp-output-q map keyword']], only: C29 }),
  C_('show cdp neighbors', S => showCdp(S), { rest: 1 }),
  C_('show ip nbar protocol-discovery', (S, a) => showNbar(S, a), { rest: 1, sub: [['interface', 'Specify an interface'], ['top-n', 'Show top N protocols']], only: ISR }),
  C_('show auto qos', (S, a) => showAutoQos(S, a), { rest: 1, sub: [['interface', 'Interface name']], only: C29 }),
];
const EXEC_COMMON = [
  ...SHOW,
  C_('ping', (S, a) => doPing(S, a), { rest: 1, ph: 'WORD', only: ISR }),
  C_('traceroute', (S, a) => doTrace(S, a), { rest: 1, ph: 'WORD', only: ISR }),
  C_('terminal length', () => '', { rest: 1, ph: '<0-512>' }),
];
const IFCMD = [
  C_('description', (S, a, n) => eachIf(S, i => { i.desc = n ? '' : a.join(' '); }), { rest: 1, ph: 'LINE' }),
  C_('shutdown', (S, a, n) => eachIf(S, (i, nm) => { if (i.shut === !n) return; i.shut = !n; emit(S.L, S.rn, `${stamp(S.L)}: %LINK-5-CHANGED: Interface ${nm}, changed state to ${n ? 'up' : 'administratively down'}`); emit(S.L, S.rn, `${stamp(S.L)}: %LINEPROTO-5-UPDOWN: Line protocol on Interface ${nm}, changed state to ${n ? 'up' : 'down'}`); })),
  C_('service-policy', (S, a, n) => cfgServicePolicy(S, a, n), { rest: 1, sub: [['input', 'Assign policy-map to the input of an interface'], ['output', 'Assign policy-map to the output of an interface']] }),
  C_('bandwidth', (S, a, n) => { if (n) return eachIf(S, i => { i.bw = null; }); const v = num(a[0], 1, 100000000); if (v == null) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { i.bw = v; }); }, { rest: 1, ph: '<1-100000000>' }),
  C_('load-interval', (S, a, n) => { if (n) return eachIf(S, i => { i.load = 30; }); const v = num(a[0], 30, 600); if (v == null || v % 30) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { i.load = v; }); }, { rest: 1, ph: '<30-600>' }),
  C_('ip address', (S, a, n) => { if (n) return eachIf(S, i => { i.ip = null; }); const ip = ip2n(a[0] || ''), l = mask2len(a[1] || ''); if (ip == null || l == null) return a.length < 2 ? INC : { caret: ip == null ? 0 : 1 }; return eachIf(S, i => { i.ip = `${a[0]}/${l}`; }); }, { rest: 1, ph: 'A.B.C.D A.B.C.D', only: ISR }),
  C_('negotiation auto', () => '', { only: ISR }),
  C_('ip nbar protocol-discovery', (S, a, n) => eachIf(S, i => { i.nbar = !n; }), { rest: 1, only: ISR }),
  C_('auto qos voip', (S, a, n) => {
    const d = R(S); const w = (a[0] || '').toLowerCase();
    if (n) return eachIf(S, i => { if (i.aq) { i.aq = null; i.trust = null; i.tdev = false; i.pq = false; } });
    if (!w) return INC;
    const mode = 'cisco-phone'.startsWith(w) ? 'cisco-phone' : 'trust'.startsWith(w) ? 'trust' : null; if (!mode) return { caret: 0 };
    d.mls = true; d.cosmap = [0, 8, 16, 24, 32, 46, 48, 56];
    return eachIf(S, i => { i.aq = 'voip ' + mode; i.trust = mode === 'trust' && i.mode !== 'trunk' ? 'dscp' : 'cos'; i.tdev = mode === 'cisco-phone'; i.pq = true; });
  }, { rest: 1, sub: [['cisco-phone', 'Trust the QoS marking of Cisco IP Phone'], ['trust', 'Trust the DSCP/CoS marking']], only: C29 }),
  C_('mls qos trust', (S, a, n) => {
    const w = (a[0] || '').toLowerCase();
    if (n) { if (w && 'device'.startsWith(w)) return eachIf(S, i => { i.tdev = false; }); return eachIf(S, i => { i.trust = null; }); }
    if (!w) return INC;
    if ('dscp'.startsWith(w)) return eachIf(S, i => { i.trust = 'dscp'; });
    if ('cos'.startsWith(w)) return eachIf(S, i => { i.trust = 'cos'; });
    if ('device'.startsWith(w)) { const x = (a[1] || '').toLowerCase(); if (!x) return INC; if (!'cisco-phone'.startsWith(x)) return { caret: 1 }; return eachIf(S, i => { i.tdev = true; }); }
    if ('ip-precedence'.startsWith(w)) return eachIf(S, i => { i.trust = 'ip-precedence'; });
    return { caret: 0 };
  }, { rest: 1, sub: [['cos', 'cos keyword'], ['dscp', 'dscp keyword'], ['device', 'trusted device class'], ['ip-precedence', 'ip-precedence keyword']], only: C29 }),
  C_('priority-queue out', (S, a, n) => eachIf(S, i => { i.pq = !n; }), { only: C29 }),
  C_('trust device', (S, a, n) => { if (n) return eachIf(S, i => { i.tdev = false; }); if (!a[0]) return INC; if (!'cisco-phone'.startsWith(a[0].toLowerCase())) return { caret: 0 }; return eachIf(S, i => { i.tdev = true; }); }, { rest: 1, sub: [['cisco-phone', 'Cisco IP Phone']], only: C93 }),
  C_('switchport mode', (S, a) => { const w = (a[0] || '').toLowerCase(); if (!w) return INC; if (!['access', 'trunk'].some(x => x.startsWith(w))) return { caret: 0 }; return eachIf(S, i => { i.mode = 'access'.startsWith(w) ? 'access' : 'trunk'; }); }, { rest: 1, sub: [['access', 'Set trunking mode to ACCESS unconditionally'], ['trunk', 'Set trunking mode to TRUNK unconditionally']], only: SWX }),
  C_('switchport access vlan', (S, a) => { const v = num(a[0], 1, 4094); if (v == null) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { i.vlan = v; }); }, { rest: 1, ph: '<1-4094>', only: SWX }),
  C_('switchport voice vlan', (S, a, n) => { if (n) return eachIf(S, i => { i.vvlan = null; }); const v = num(a[0], 1, 4094); if (v == null) return a[0] ? { caret: 0 } : INC; return eachIf(S, i => { i.vvlan = v; }); }, { rest: 1, ph: '<1-4094>', only: SWX }),
  C_('spanning-tree portfast', () => '', { rest: 1, only: SWX }),
  C_('exit', S => { S.mode = 'conf'; S.ifs = []; return ''; }),
];
const CMD = {
  exec: [...EXEC_COMMON, C_('enable', S => { S.mode = 'priv'; return ''; }), C_('exit', () => '')],
  priv: [...EXEC_COMMON,
    C_('enable', () => ''),
    C_('disable', S => { S.mode = 'exec'; return ''; }),
    C_('exit', S => { S.mode = 'exec'; return ''; }),
    C_('configure terminal', S => { S.mode = 'conf'; return 'Enter configuration commands, one per line.  End with CNTL/Z.'; }),
    C_('clear counters', (S, a) => { S.pending = v => { if (v && !/^y/i.test(v) && v !== '') return ''; const d = R(S); for (const k of Object.keys(d.ifs)) { d.att[k + '|in'] = S.L.t; d.att[k + '|out'] = S.L.t; } emit(S.L, S.rn, `${stamp(S.L)}: %CLEAR-5-COUNTERS: Clear counter on all interfaces by console`); ev(S.L, 'clear', { d: S.rn }); return ''; }; return { ask: 'Clear "show interface" counters on all interfaces [confirm]' }; }, { rest: 1, ph: IFPH }),
    C_('copy running-config startup-config', S => { S.pending = () => { R(S).saved = true; ev(S.L, 'save', { d: S.rn }); return '\nBuilding configuration...\n[OK]'; }; return { ask: 'Destination filename [startup-config]? ' }; }),
    C_('write memory', S => { R(S).saved = true; ev(S.L, 'save', { d: S.rn }); return 'Building configuration...\n[OK]'; }),
  ],
  conf: [
    C_('hostname', (S, a, n) => { if (n) { R(S).host = 'Router'; return ''; } if (!a[0]) return INC; R(S).host = a[0]; return ''; }, { rest: 1, ph: 'WORD' }),
    C_('interface', (S, a) => cfgInterface(S, a), { rest: 1, ph: IFPH }),
    C_('interface range', (S, a) => cfgRange(S, a), { rest: 1, ph: '<interface> - <n>' }),
    C_('class-map', (S, a, n) => cfgClassMap(S, a, n), { rest: 1, ph: 'WORD', sub: [['match-any', 'Logical-OR all matching statements under this classmap'], ['match-all', 'Logical-AND all matching statements under this classmap']], only: MQC }),
    C_('policy-map', (S, a, n) => cfgPolicyMap(S, a, n), { rest: 1, ph: 'WORD', only: MQC }),
    C_('ip access-list', (S, a, n) => cfgAclName(S, a, n), { rest: 1, sub: [['extended', 'Extended Access List']] }),
    C_('access-list', (S, a, n) => { const d = R(S); const id = num(a[0], 100, 199); if (id == null) return a[0] ? { caret: 0 } : INC; if (n) { delete d.acls[String(id)]; return ''; } d.acls[String(id)] = d.acls[String(id)] || { rules: [] }; return aclAdd(S, String(id), a.slice(1)); }, { rest: 1, ph: '<100-199>' }),
    C_('ip sla', (S, a, n) => cfgSla(S, a, n), { rest: 1, ph: '<1-2147483647>', only: ISR }),
    C_('ip sla schedule', (S, a, n) => cfgSlaSched(S, a, n), { rest: 1, ph: '<1-2147483647>', only: ISR }),
    C_('ip sla responder', (S, a, n) => { R(S).responder = !n; return ''; }, { only: ISR }),
    C_('ip sla reaction-configuration', (S, a, n) => cfgSlaReact(S, a, n), { rest: 1, ph: '<1-2147483647> react mos threshold-value <100-500> <100-500> threshold-type immediate action-type trapOnly', only: ISR }),
    C_('mls qos', (S, a, n) => { R(S).mls = !n; return ''; }, { only: C29 }),
    C_('mls qos map cos-dscp', (S, a, n) => { const d = R(S); if (n) { d.cosmap = [0, 8, 16, 24, 32, 40, 48, 56]; return ''; } if (a.length < 8) return INC; const v = []; for (let k = 0; k < 8; k++) { const x = num(a[k], 0, 63); if (x == null) return { caret: k }; v.push(x); } if (a.length > 8) return { caret: 8 }; d.cosmap = v; return ''; }, { rest: 1, ph: '<0-63>', only: C29 }),
    C_('end', S => { S.mode = 'priv'; S.ifs = []; emit(S.L, S.rn, `${stamp(S.L)}: %SYS-5-CONFIG_I: Configured from console by console`); return ''; }),
    C_('exit', S => { S.mode = 'priv'; emit(S.L, S.rn, `${stamp(S.L)}: %SYS-5-CONFIG_I: Configured from console by console`); return ''; }),
  ],
  if: IFCMD,
  ifr: IFCMD,
  cmap: [
    C_('match dscp', (S, a, n) => matchDscp(S, a, n), { rest: 1, ph: '<0-63>' }),
    C_('match ip dscp', (S, a, n) => matchDscp(S, a, n), { rest: 1, ph: '<0-63>' }),
    C_('match precedence', (S, a, n) => matchDscp(S, a, n, true), { rest: 1, ph: '<0-7>' }),
    C_('match access-group', (S, a, n) => { if (/^name$/i.test(a[0] || '')) { if (!a[1]) return INC; return cmapCrit(S, n, { t: 'acl', v: a[1] }); } const id = num(a[0], 1, 2799); if (id == null) return a[0] ? { caret: 0 } : INC; return cmapCrit(S, n, { t: 'acl', v: String(id) }); }, { rest: 1, sub: [['name', 'Named Access List']], ph: '<1-2799>' }),
    C_('match protocol', (S, a, n) => { const p = (a[0] || '').toLowerCase(); if (!p) return INC; if (!NBARP.includes(p)) return { caret: 0 }; const sub = (a[1] || '').toLowerCase(); if (p === 'rtp' && sub) { if (!['audio', 'video'].includes(sub)) return { caret: 1 }; return cmapCrit(S, n, { t: 'proto', v: 'rtp ' + sub }); } return cmapCrit(S, n, { t: 'proto', v: p }); }, { rest: 1, ph: 'WORD', only: ISR }),
    C_('match cos', (S, a, n) => { if (!a.length) return INC; const v = []; for (let k = 0; k < a.length; k++) { const x = num(a[k], 0, 7); if (x == null) return { caret: k }; v.push(x); } return cmapCrit(S, n, { t: 'cos', v }); }, { rest: 1, ph: '<0-7>', only: SWX }),
    C_('match any', (S, a, n) => cmapCrit(S, n, { t: 'any', v: [] })),
    C_('description', (S, a, n) => { R(S).cmaps[S.ctx].desc = n ? '' : a.join(' '); return ''; }, { rest: 1, ph: 'LINE' }),
    C_('exit', S => { S.mode = 'conf'; return ''; }),
  ],
  pmap: [
    C_('class', (S, a, n) => cfgPolClass(S, a, n), { rest: 1, ph: 'WORD', sub: [['class-default', 'System default class matching otherwise unclassified packets']] }),
    C_('description', (S, a, n) => { R(S).pmaps[S.ctx].desc = n ? '' : a.join(' '); return ''; }, { rest: 1, ph: 'LINE' }),
    C_('exit', S => { S.mode = 'conf'; return ''; }),
  ],
  pmapc: [
    C_('priority', (S, a, n) => cfgPriority(S, a, n), { rest: 1, ph: '<8-10000000>', sub: [['percent', '% of total bandwidth'], ['level', 'Multi-Level Priority Queue']], only: ['isr', 'c9300'] }),
    C_('bandwidth', (S, a, n) => cfgBandwidth(S, a, n), { rest: 1, ph: '<8-10000000>', sub: [['percent', '% of total Bandwidth'], ['remaining', 'percent/ratio of the remaining bandwidth']], only: ['isr', 'c9300'] }),
    C_('fair-queue', (S, a, n) => { const c = PC(S); if (c) c.fq = !n; return ''; }, { only: ISR }),
    C_('random-detect', (S, a, n) => { const c = PC(S); if (!c) return ''; if (n) { c.wred = null; return ''; } const w = (a[0] || '').toLowerCase(); if (!w || 'precedence-based'.startsWith(w)) { c.wred = 'precedence'; return ''; } if ('dscp-based'.startsWith(w)) { c.wred = 'dscp'; return ''; } if (w === 'dscp' && a.length >= 4) return ''; return { caret: 0 }; }, { rest: 1, sub: [['dscp-based', 'Enable dscp-based WRED as drop policy'], ['precedence-based', 'Enable precedence-based WRED as drop policy']], only: ISR }),
    C_('queue-limit', (S, a, n) => { const c = PC(S); if (!c) return ''; if (n) { c.ql = null; return ''; } const v = num(a[0], 1, 32768); if (v == null) return a[0] ? { caret: 0 } : INC; if (a[1] && !/^packets$/i.test(a[1])) return { caret: 1 }; c.ql = v; return ''; }, { rest: 1, ph: '<1-32768>', only: ['isr', 'c9300'] }),
    C_('police', (S, a, n) => cfgPolice(S, a, n), { rest: 1, ph: '<8000-10000000000>', sub: [['cir', 'Committed information rate'], ['rate', 'Specify police rate']] }),
    C_('set', (S, a, n) => cfgSet(S, a, n), { rest: 1, sub: [['dscp', 'Set DSCP in IP(v4) and IPv6 packets'], ['ip', 'Set IP specific values']] }),
    C_('shape', (S, a, n) => cfgShape(S, a, n), { rest: 1, sub: [['average', 'configure token bucket: CIR (bps) and Bc (bits) for Traffic Shaping']], only: ['isr', 'c9300'] }),
    C_('service-policy', (S, a, n) => cfgChild(S, a, n), { rest: 1, ph: 'WORD' }),
    C_('exit', S => { S.mode = 'pmap'; return ''; }),
  ],
  police: [
    C_('conform-action', (S, a, n) => cfgPolAct(S, a, n, 'conform'), { rest: 1, sub: [['transmit', 'transmit packet'], ['drop', 'drop packet'], ['set-dscp-transmit', 'set dscp and send it']] }),
    C_('exceed-action', (S, a, n) => cfgPolAct(S, a, n, 'exceed'), { rest: 1, sub: [['transmit', 'transmit packet'], ['drop', 'drop packet'], ['set-dscp-transmit', 'set dscp and send it']] }),
    C_('violate-action', (S, a, n) => cfgPolAct(S, a, n, 'violate'), { rest: 1, sub: [['transmit', 'transmit packet'], ['drop', 'drop packet'], ['set-dscp-transmit', 'set dscp and send it']] }),
    C_('exit', S => { S.mode = 'pmapc'; return ''; }),
  ],
  acl: [
    C_('permit', (S, a) => aclAdd(S, S.ctx, ['permit', ...a]), { rest: 1, sub: [['ip', 'Any Internet Protocol'], ['tcp', 'Transmission Control Protocol'], ['udp', 'User Datagram Protocol'], ['icmp', 'Internet Control Message Protocol']] }),
    C_('deny', (S, a) => aclAdd(S, S.ctx, ['deny', ...a]), { rest: 1, sub: [['ip', 'Any Internet Protocol'], ['tcp', 'Transmission Control Protocol'], ['udp', 'User Datagram Protocol'], ['icmp', 'Internet Control Message Protocol']] }),
    C_('remark', (S, a) => aclAdd(S, S.ctx, ['remark', ...a]), { rest: 1, ph: 'LINE' }),
    C_('exit', S => { S.mode = 'conf'; return ''; }),
  ],
  sla: [
    C_('udp-jitter', (S, a, n) => cfgSlaOp(S, a, n, 'udp-jitter'), { rest: 1, ph: 'A.B.C.D <1-65535> [codec g711alaw|g711ulaw|g729a]' }),
    C_('icmp-echo', (S, a, n) => cfgSlaOp(S, a, n, 'icmp-echo'), { rest: 1, ph: 'A.B.C.D' }),
    C_('exit', S => { S.mode = 'conf'; return ''; }),
  ],
  slaj: [
    C_('tos', (S, a, n) => cfgSlaSet(S, a, n, 'tos', 0, 255, 0), { rest: 1, ph: '<0-255>' }),
    C_('frequency', (S, a, n) => cfgSlaSet(S, a, n, 'freq', 1, 604800, 60), { rest: 1, ph: '<1-604800>' }),
    C_('threshold', (S, a, n) => cfgSlaSet(S, a, n, 'thr', 0, 2147483647, 5000), { rest: 1, ph: '<0-2147483647>' }),
    C_('timeout', (S, a, n) => cfgSlaSet(S, a, n, 'to', 0, 604800000, 5000), { rest: 1, ph: '<0-604800000>' }),
    C_('exit', S => { S.mode = 'conf'; return ''; }),
  ],
};
CMD.slae = CMD.slaj;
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
  return { out: o, ask };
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
    if (prev.length < w.length) { if (w[prev.length].startsWith(part)) opts.set(w[prev.length], HELP[w[prev.length]] || ''); }
    else if (c.rest && prev.length === w.length) {
      (c.sub || []).forEach(([s, dsc]) => { if (s.toLowerCase().startsWith(part)) opts.set(s, dsc); });
      // noms existants (class-map, policy-map, ACL) proposés en contexte
      const d = R(S); const key = w.join(' ');
      const names = /^(class|show class-map)$/.test(key) ? Object.keys(d.cmaps).concat(key === 'class' ? [] : []) : /^(policy-map|service-policy|show policy-map)$/.test(key) ? Object.keys(d.pmaps) : /^(show ip access-lists|show access-lists)$/.test(key) ? Object.keys(d.acls) : [];
      names.forEach(nm => { if (nm.toLowerCase().startsWith(part)) opts.set(nm, ''); });
      if (c.ph && !part) opts.set(c.ph, '');
    } else if (c.rest && prev.length > w.length) {
      const d = R(S); const key = w.join(' ');
      if ((key === 'service-policy' && prev.length === w.length + 1) || key === 'match access-group') {
        const pool = key === 'service-policy' ? Object.keys(d.pmaps) : Object.keys(d.acls);
        pool.forEach(nm => { if (nm.toLowerCase().startsWith(part)) opts.set(nm, ''); });
      }
    }
    if (prev.length === w.length && !part && !c.ph) opts.set('<cr>', '');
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
  // politique de sortie WAN effective : classes (aplaties) de l'enfant si hiérarchique
  wanTree: (L, rn) => { const eg = (L.c || compute(L)).eg[rn]; return eg ? eg.node : null; },
  shape: (L, rn) => { const d = L.D[rn]; const p = d && d.pmaps[d.ifs[WAN].sp.out]; if (!p) return null; const c = polClasses(p).find(x => x.shape); return c ? shapeRate(c, d.ifs[WAN].speed * 1000) : null; },
  prov: (L, rn) => { const eg = (L.c || compute(L)).eg[rn]; return eg ? eg.prov : null; },
  path: (L, id) => { const f = api.fl(L, id); return f ? f.path : ''; },
  inClass: (L, id, cls) => { const f = api.fl(L, id); return !!f && f.path.split(' > ').includes(cls); },
  ev: (L, k, fn) => L.ev.some(e => e.k === k && (!fn || fn(e))),
  sw: (L, sw, p) => { const d = L.D[sw]; return d && d.ifs[swPort(sw, p)]; },
  matches: (L, rn, cls, id) => { const d = L.D[rn], f = L.F[id]; if (!d || !f) return false; const fl = api.fl(L, id); const ds = fl ? fl.dIn : f.dscp; return cmapMatch(d, cls, f, ds); },
  matchesAt: (L, rn, cls, id, dscp) => { const d = L.D[rn], f = L.F[id]; return !!(d && f) && cmapMatch(d, cls, f, dscp); },
  probe: (L, o) => probe(L, o),
  sla: (L, rn, n) => { const d = L.D[rn]; return d && d.sched[n] ? slaRun(L, d, n) : null; },
  host: (L, n) => L.D[n],
  tcCap: (L, id) => tcCap(L, L.F[id]),
  tcClassOf: (L, id) => L.F[id] ? tcClassId(L, L.F[id]) : null,
  nftMark: (L, id) => { const f = L.F[id]; return f ? nftMark(L, f, f.dscp) : null; },
  saved: (L, rn) => !!(L.D[rn] && L.D[rn].saved),
  cls: (L, rn, pname, cname) => { const p = api.pm(L, rn, pname); return p ? p.cls.find(c => c.name === cname) || null : null; },
  // classe (dans l'arbre de sortie WAN) qui contient le flux
  leaf: (L, id) => { const f = api.fl(L, id); if (!f) return null; const rn = L.F[id].dir; const d = L.D[rn]; const names = f.path.split(' > '); let node = (L.c || compute(L)).eg[rn].node, cl = null;
    for (const nm of names) { if (!node || !node.classes) break; cl = node.classes.find(c => c.name === nm); if (!cl) break; node = cl.child; } return cl ? cl.cl : null; },
};

G.QOS = {
  createLab, snapshot, restore, compute, tick, api, ev, emit, probe, clk, stamp, two,
  iosSession, iosExec, iosPrompt, iosHelp, iosComplete,
  DSCPN, DSCPV, dscpName, dscpParse, CODEC, callBw, voiceScore, FLOWS, HOSTS, RT, SW, flowKbps, ip2n, n2ip, aclAddrMatch, normIf, swPort, prop, WAN, LAN, peerOf, mathis, waterfill, qlDefault,
};
if (typeof module !== 'undefined') module.exports = G.QOS;
})(typeof window !== 'undefined' ? window : globalThis);

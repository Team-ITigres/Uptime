/* Uptime — cours CCIQOS : modèle du réseau d'Aurora (siège, Lyon, Nantes) et de sa qualité de service, en IPv4 et en IPv6.
   sim.js est pur (aucun DOM). Moteur dérivé de courses/encqos : mêmes files (LLQ, CBWFQ, fair-queue, WRED, police, shape),
   mais chaque flux traverse maintenant plusieurs équipements : port d'accès, entrée du routeur, tunnel, sortie physique,
   opérateur ou cœur MPLS, puis décapsulation. À chaque étape, le modèle dit quel en-tête le routeur peut lire,
   quelle étiquette est recopiée, et garde les compteurs que « show policy-map interface » affichera.
   La CLI IOS XE est dans engine.js. Namespace : G.CQOS. */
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
// ================================================================ sites, matériel et adressage
const prop = 8; // propagation entre deux sites (ms, aller simple)
const WAN = 'GigabitEthernet1', LAN = 'GigabitEthernet2', MPL = 'GigabitEthernet3', GUEST = 'GigabitEthernet4';
const SITE = {
  siege: { n: 'Siège', rt: 'rt-siege', sw: 'sw-siege', v4: '10.10.', v6: '2001:db8:10:', wan: '203.0.113.2', pe: 'pe-paris' },
  lyon: { n: 'Lyon', rt: 'rt-lyon', sw: 'sw-lyon', v4: '10.69.', v6: '2001:db8:69:', wan: '198.51.100.2', pe: 'pe-lyon' },
  nantes: { n: 'Nantes', rt: 'rt-nantes', sw: null, v4: '10.44.', v6: '2001:db8:44:', wan: '198.51.100.6', pe: null },
};
const siteOfIp = ip => Object.keys(SITE).find(k => SITE[k].wan === ip) || null;
const RT = {
  'rt-siege': { site: 'siege', mac: '5254.0010.a1', ifs: {
    GigabitEthernet1: { role: 'wan', ip: '203.0.113.2/30', ip6: '2001:db8:ffff:1::2/64', desc: 'Operateur - contrat 100M' },
    GigabitEthernet2: { role: 'lan', ip: '10.10.0.1/24', ip6: '2001:db8:10::1/64', desc: 'sw-siege Gi1/0/48' },
    GigabitEthernet3: { role: 'mpls', ip: '172.16.10.1/30', ip6: '2001:db8:ffff:10::1/64', desc: 'pe-paris Gi2' } } },
  'rt-lyon': { site: 'lyon', mac: '5254.0069.b2', ifs: {
    GigabitEthernet1: { role: 'wan', ip: '198.51.100.2/30', ip6: '2001:db8:ffff:2::2/64', desc: 'Operateur - contrat 20M' },
    GigabitEthernet2: { role: 'lan', ip: '10.69.0.1/24', ip6: '2001:db8:69::1/64', desc: 'sw-lyon Gi1/0/48' },
    GigabitEthernet3: { role: 'mpls', ip: '172.16.69.1/30', ip6: '2001:db8:ffff:69::1/64', desc: 'pe-lyon Gi2' },
    GigabitEthernet4: { role: 'guest', ip: '10.69.80.1/24', ip6: '2001:db8:69:80::1/64', desc: 'Wi-Fi des visiteurs' } } },
  'rt-nantes': { site: 'nantes', mac: '5254.0044.c3', ifs: {
    GigabitEthernet1: { role: 'wan', ip: '198.51.100.6/30', ip6: '2001:db8:ffff:3::2/64', desc: 'Operateur - contrat 10M' },
    GigabitEthernet2: { role: 'lan', ip: '10.44.0.1/24', ip6: '2001:db8:44::1/64', desc: 'Boutique de Nantes' } } },
  'pe-paris': { site: null, pe: true, mac: '5254.00ff.d4', ifs: {
    GigabitEthernet1: { role: 'core', ip: '10.255.0.1/30', desc: 'Coeur - pe-lyon Gi1', mpls: true },
    GigabitEthernet2: { role: 'ce', ip: '172.16.10.2/30', ip6: '2001:db8:ffff:10::2/64', desc: 'rt-siege Gi3', vrf: 'AURORA' } } },
  'pe-lyon': { site: null, pe: true, mac: '5254.00ff.e5', ifs: {
    GigabitEthernet1: { role: 'core', ip: '10.255.0.2/30', desc: 'Coeur - pe-paris Gi1', mpls: true },
    GigabitEthernet2: { role: 'ce', ip: '172.16.69.2/30', ip6: '2001:db8:ffff:69::2/64', desc: 'rt-lyon Gi3', vrf: 'AURORA' } } },
};
const SW = {
  'sw-siege': { site: 'siege', up: 48, rt: 'rt-siege',
    ports: { 1: 'phone', 2: 'phone', 3: 'phone', 4: 'phone', 14: 'pc:pc-lea', 22: 'visio', 40: 'server:srv-ipbx', 41: 'server:srv-erp', 42: 'server:srv-bkp01', 43: 'server:srv-media', 47: 'fw:fw01' } },
  'sw-lyon': { site: 'lyon', up: 48, rt: 'rt-lyon',
    ports: { 1: 'phone', 2: 'phone', 3: 'phone', 4: 'phone', 5: 'pc:pc-hugo', 10: 'camera', 20: 'server:srv-atelier', 22: 'visio', 31: 'server:srv-bkp-lyon' } },
};
const PLAT = { rt: { plat: 'c8kv', model: 'C8000V', ver: '17.09.04a' }, sw: { plat: 'c9300', model: 'C9300-48P', ver: '17.09.04a' }, sdw: { plat: 'cedge', model: 'C8000V', ver: '17.09.04a' } };

// ================================================================ flux applicatifs
// from, to : sites. fam : 4 ou 6. kbps : débit offert (flux inélastiques, couche 2, sans tunnel).
// el : flux TCP élastique (nf connexions, cap = plafond applicatif en kbit/s, null = « prend tout »).
// tgt : débit attendu par le métier (kbit/s) ; mx : perte tolérée ; sni : nom vu par NBAR2 dans l'échange TLS
const S4 = '10.10.', S6 = '2001:db8:10:', L4 = '10.69.', L6 = '2001:db8:69:', N4 = '10.44.', N6 = '2001:db8:44:';
const voix = (o) => Object.assign({ n: 'Voix', app: 'voix', proto: 'udp', dscp: 46, cos: 5, codec: 'g711', kind: 'phone' }, o);
const tcp = (o) => Object.assign({ proto: 'tcp', dscp: 0, el: true, cap: null, tgt: 0, nf: 4, kind: 'server' }, o);
const FLOWS = {
  // siège vers Lyon
  VL4: voix({ from: 'siege', to: 'lyon', fam: 4, calls: 6, src: S4 + '110.21', sp: 16404, dst: L4 + '110.31', dp: 18210, sw: 'sw-siege', ports: [1, 2] }),
  VL6: voix({ from: 'siege', to: 'lyon', fam: 6, calls: 4, src: S6 + '110::21', sp: 16410, dst: L6 + '110::31', dp: 18220, sw: 'sw-siege', ports: [3, 4] }),
  SL: { n: 'Signalisation', app: 'sig', from: 'siege', to: 'lyon', fam: 4, proto: 'tcp', src: S4 + '20.40', sp: 5060, dst: L4 + '110.31', dp: 5060, dscp: 24, cos: 3, kbps: 24, mx: 0.01, sw: 'sw-siege', ports: [40, 40], kind: 'server' },
  CL: { n: 'Visio', app: 'visio', from: 'siege', to: 'lyon', fam: 6, proto: 'udp', src: S6 + '10::60', sp: 50020, dst: L6 + '10::60', dp: 50020, dscp: 34, cos: 4, kbps: 2500, mx: 0.01, sw: 'sw-siege', ports: [22, 22], kind: 'visio' },
  EL4: tcp({ n: 'ERP', app: 'erp', from: 'siege', to: 'lyon', fam: 4, src: S4 + '20.25', sp: 443, dst: L4 + '60.21', dp: 51544, cap: 2500, tgt: 2300, nf: 8, sni: 'erp.aurora-sport.fr', sw: 'sw-siege', ports: [41, 41] }),
  EL6: tcp({ n: 'ERP', app: 'erp', from: 'siege', to: 'lyon', fam: 6, src: S6 + '20::25', sp: 443, dst: L6 + '60::21', dp: 51612, cap: 2000, tgt: 1800, nf: 6, sni: 'erp.aurora-sport.fr', sw: 'sw-siege', ports: [41, 41] }),
  KL: tcp({ n: 'Catalogue', app: 'cat', from: 'siege', to: 'lyon', fam: 4, src: S4 + '20.26', sp: 873, dst: L4 + '60.21', dp: 52200, tgt: 1000, nf: 8, sw: 'sw-siege', ports: [43, 43] }),
  BL: tcp({ n: 'Sauvegarde', app: 'bkp', from: 'siege', to: 'lyon', fam: 6, src: S6 + '20::30', sp: 49822, dst: L6 + '60::31', dp: 2500, tgt: 250, nf: 4, sw: 'sw-siege', ports: [42, 42] }),
  NL: tcp({ n: 'Navigation', app: 'nav', from: 'siege', to: 'lyon', fam: 4, src: '192.0.2.80', sp: 443, dst: L4 + '60.45', dp: 52114, cap: 6000, tgt: 1500, nf: 20, sni: 'www.meteo.example', sw: 'sw-siege', ports: [47, 47], kind: 'fw' }),
  YL: tcp({ n: 'YouTube', app: 'video', from: 'siege', to: 'lyon', fam: 6, src: '2001:db8:f00d::90', sp: 443, dst: L6 + '60::46', dp: 52991, cap: 12000, nf: 10, sni: 'r4.googlevideo.example', sw: 'sw-siege', ports: [47, 47], kind: 'fw' }),
  // siège vers Nantes
  VN: voix({ from: 'siege', to: 'nantes', fam: 4, calls: 4, src: S4 + '110.22', sp: 16420, dst: N4 + '110.31', dp: 18230, sw: 'sw-siege', ports: [1, 2] }),
  EN: tcp({ n: 'ERP', app: 'erp', from: 'siege', to: 'nantes', fam: 6, src: S6 + '20::25', sp: 443, dst: N6 + '60::21', dp: 51700, cap: 1500, tgt: 1400, nf: 6, sni: 'erp.aurora-sport.fr', sw: 'sw-siege', ports: [41, 41] }),
  BN: tcp({ n: 'Sauvegarde', app: 'bkp', from: 'siege', to: 'nantes', fam: 4, src: S4 + '20.30', sp: 49830, dst: N4 + '60.31', dp: 2500, tgt: 100, nf: 4, sw: 'sw-siege', ports: [42, 42] }),
  NN: tcp({ n: 'Navigation', app: 'nav', from: 'siege', to: 'nantes', fam: 4, src: '192.0.2.80', sp: 443, dst: N4 + '60.45', dp: 52140, cap: 5000, tgt: 800, nf: 16, sni: 'www.meteo.example', sw: 'sw-siege', ports: [47, 47], kind: 'fw' }),
  // Lyon vers siège
  VR4: voix({ from: 'lyon', to: 'siege', fam: 4, calls: 6, src: L4 + '110.31', sp: 18210, dst: S4 + '110.21', dp: 16404, sw: 'sw-lyon', ports: [1, 2] }),
  VR6: voix({ from: 'lyon', to: 'siege', fam: 6, calls: 4, src: L6 + '110::31', sp: 18220, dst: S6 + '110::21', dp: 16410, sw: 'sw-lyon', ports: [3, 4] }),
  SR: { n: 'Signalisation', app: 'sig', from: 'lyon', to: 'siege', fam: 4, proto: 'udp', src: L4 + '110.31', sp: 5060, dst: S4 + '20.40', dp: 5060, dscp: 24, cos: 3, kbps: 24, mx: 0.01, sw: 'sw-lyon', ports: [1, 2], kind: 'phone' },
  CR: { n: 'Visio', app: 'visio', from: 'lyon', to: 'siege', fam: 6, proto: 'udp', src: L6 + '10::60', sp: 50020, dst: S6 + '10::60', dp: 50020, dscp: 34, cos: 4, kbps: 2500, mx: 0.01, sw: 'sw-lyon', ports: [22, 22], kind: 'visio' },
  ER4: tcp({ n: 'Atelier', app: 'erp', from: 'lyon', to: 'siege', fam: 4, src: L4 + '60.21', sp: 51544, dst: S4 + '20.25', dp: 443, cap: 1200, tgt: 1100, nf: 8, sni: 'erp.aurora-sport.fr', sw: 'sw-lyon', ports: [20, 20] }),
  ER6: tcp({ n: 'Atelier', app: 'erp', from: 'lyon', to: 'siege', fam: 6, src: L6 + '60::21', sp: 51612, dst: S6 + '20::25', dp: 443, cap: 1000, tgt: 900, nf: 6, sni: 'erp.aurora-sport.fr', sw: 'sw-lyon', ports: [20, 20] }),
  KR: { n: 'Caméras', app: 'cam', from: 'lyon', to: 'siege', fam: 4, proto: 'udp', src: L4 + '70.22', sp: 6970, dst: S4 + '20.50', dp: 6970, dscp: 46, cos: 0, kbps: 4000, mx: 0.01, sw: 'sw-lyon', ports: [10, 10], kind: 'camera' },
  HR: tcp({ n: 'Poste de Hugo', app: 'nav', from: 'lyon', to: 'siege', fam: 6, src: L6 + '10::55', sp: 50555, dst: S6 + '30::12', dp: 443, dscp: 46, cap: 5000, nf: 6, sni: 'transfert.example', sw: 'sw-lyon', ports: [5, 5], kind: 'pc' }),
  BR: tcp({ n: 'Sauvegarde', app: 'bkp', from: 'lyon', to: 'siege', fam: 6, src: L6 + '60::31', sp: 2500, dst: S6 + '20::30', dp: 49822, tgt: 250, nf: 4, sw: 'sw-lyon', ports: [31, 31] }),
  GR: tcp({ n: 'Visiteurs', app: 'guest', from: 'lyon', to: 'siege', fam: 4, src: L4 + '80.77', sp: 50112, dst: '192.0.2.10', dp: 443, tgt: 1000, nf: 30, sni: 'photos.example', ing: GUEST, kind: 'pc' }),
  // Nantes vers siège
  VS: voix({ from: 'nantes', to: 'siege', fam: 4, calls: 4, src: N4 + '110.31', sp: 18230, dst: S4 + '110.22', dp: 16420 }),
  ES: tcp({ n: 'Boutique', app: 'erp', from: 'nantes', to: 'siege', fam: 6, src: N6 + '60::21', sp: 51700, dst: S6 + '20::25', dp: 443, dscp: 18, cap: 1200, tgt: 1100, nf: 6, sni: 'erp.aurora-sport.fr' }),
  BS: tcp({ n: 'Sauvegarde', app: 'bkp', from: 'nantes', to: 'siege', fam: 4, src: N4 + '60.31', sp: 2500, dst: S4 + '20.30', dp: 49830, dscp: 8, tgt: 100, nf: 4 }),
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
const NBARP = ['ip', 'ipv6', 'gre', 'ipsec', 'rtp', 'rtp-audio', 'rtp-video', 'sip', 'ssl', 'http', 'ms-teams', 'ms-teams-video', 'ms-teams-audio', 'dns', 'ntp', 'snmp', 'ssh', 'citrix', 'bittorrent', 'youtube', 'netflix', 'rtsp', 'rsync', 'webex-meeting', 'ftp', 'icmp', 'icmpv6'];
const ATTR = {
  'business-relevance': ['business-irrelevant', 'business-relevant', 'default'],
  'traffic-class': ['broadcast-video', 'bulk-data', 'multimedia-conferencing', 'multimedia-streaming', 'network-control', 'ops-admin-mgmt', 'real-time-interactive', 'signaling', 'transactional-data', 'voip-telephony'],
};
// application personnalisée (ip nbar custom … ssl unique-name) : elle l'emporte sur le nom générique ssl
const wild = (pat, s) => !!s && new RegExp('^' + pat.split('*').map(x => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 'i').test(s);
const customOf = (d, f) => { if (!f || !f.sni) return null; const e = Object.entries(d.nbarc || {}).find(([, c]) => wild(c.name, f.sni)); return e ? e[0] : null; };
const nbarNames = (d, f) => { const c = customOf(d, f); return c ? [c] : (NB[f.app] || NB.probe).p; };

// ================================================================ tailles de paquets : en-têtes et encapsulations
// taille IP moyenne d'un paquet du flux (sans tunnel) ; la voix G.711 fait 200 octets en IPv4 et 220 en IPv6
const ipLen = f => f.app === 'voix' ? (f.codec === 'g729' ? 60 : 200) + (f.fam === 6 ? 20 : 0) : f.app === 'sig' ? 400 : f.app === 'visio' ? 1080 : f.app === 'cam' ? 1300 : f.app === 'probe' ? 100 : 1380;
const L2 = 18;
// octets ajoutés : GRE = IP 20 + GRE 4 ; IPsec en mode transport, AES-GCM : ESP 8 + IV 8 + bourrage + 2 + ICV 16
function overhead(enc, n) {
  if (enc === 'gre') return 24;
  if (enc === 'gre-ipsec') return 20 + 16 + Math.ceil((n + 4 + 2) / 4) * 4 + 16 - n;
  if (enc === 'sdwan') return 20 + 8 + 16 + Math.ceil((n + 4 + 2) / 4) * 4 + 16 - n;
  if (enc === 'mpls') return 4;
  return 0;
}
// débit d'un appel (kbit/s) selon la famille et l'encapsulation
const callKbps = (codec, fam, enc) => { const n = ipLen({ app: 'voix', codec, fam }); return Math.round((n + L2 + overhead(enc, n)) * 8 * 50 / 100) / 10; };
const flowKbps = f => f.el ? 0 : f.app === 'voix' ? f.calls * callKbps(f.codec, f.fam, null) : f.kbps;

// ================================================================ adresses
const ip2n = s => { const m = String(s).match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/); if (!m) return null; const p = m.slice(1).map(Number); if (p.some(x => x > 255)) return null; return ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3]; };
const n2ip = n => [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
const len2mask = l => l === 0 ? 0 : (0xffffffff << (32 - l)) >>> 0;
const mask2len = m => { let n = ip2n(m); if (n == null) return null; let l = 0; while (n & 0x80000000) { l++; n = (n << 1) >>> 0; } return l; };
// IPv6 : forme complète de 32 chiffres hexadécimaux, ou null
function ip6hex(s) {
  s = String(s).toLowerCase(); if (!/^[0-9a-f:]+$/.test(s) || !s.includes(':') || /:::/.test(s)) return null;
  const h = s.split('::'); if (h.length > 2) return null;
  const a = h[0] ? h[0].split(':') : [], b = h.length === 2 && h[1] ? h[1].split(':') : [];
  if ([...a, ...b].some(x => !/^[0-9a-f]{1,4}$/.test(x))) return null;
  const n = a.length + b.length; if (h.length === 1 ? n !== 8 : n > 7) return null;
  return [...a, ...Array(8 - n).fill('0'), ...b].map(x => x.padStart(4, '0')).join('');
}
function ip6txt(hex) {
  const g = hex.match(/.{4}/g).map(x => parseInt(x, 16).toString(16).toUpperCase()); let best = [0, 0], i = 0;
  while (i < 8) { if (g[i] !== '0') { i++; continue; } let j = i; while (j < 8 && g[j] === '0') j++; if (j - i > best[1]) best = [i, j - i]; i = j; }
  if (best[1] < 2) return g.join(':'); return g.slice(0, best[0]).join(':') + '::' + g.slice(best[0] + best[1]).join(':');
}
const bits6 = hex => hex.split('').map(c => parseInt(c, 16).toString(2).padStart(4, '0')).join('');
const in6 = (hex, net, len) => bits6(hex).slice(0, len) === bits6(net).slice(0, len);

// ================================================================ interfaces (noms longs / courts)
function normIf(t) {
  if (!t) return null; const s = String(t).replace(/\s+/g, '');
  const m = s.match(/^(g|gi|gig|giga|gigabit|gigabitethernet|tu|tun|tunn|tunne|tunnel|lo|loopback|vl|vlan)(\d+(?:\/\d+){0,2})$/i);
  if (!m) return null; const k = m[1].toLowerCase();
  return (k.startsWith('tu') ? 'Tunnel' : k.startsWith('l') ? 'Loopback' : k.startsWith('v') ? 'Vlan' : 'GigabitEthernet') + m[2];
}
const shortIf = n => String(n).replace('GigabitEthernet', 'Gi').replace('Tunnel', 'Tu');
const cdpIf = n => String(n).replace('GigabitEthernet', 'Gig ');
const swPort = (sw, p) => `GigabitEthernet1/0/${p}`;

// ================================================================ fabrique des équipements
const blank = (name, k) => ({ kind: 'ios', name, host: name, plat: PLAT[k].plat, model: PLAT[k].model, ver: PLAT[k].ver, cmaps: {}, pmaps: {}, acls: {}, nbarc: {}, log: [], saved: true, att: {}, replay: 64 });
function mkRouter(name, sdw) {
  const hw = RT[name], ifs = {};
  for (const [k, v] of Object.entries(hw.ifs)) ifs[k] = { role: v.role, ip: v.ip || null, ip6: v.ip6 || null, desc: v.desc || '', shut: !!v.shut, speed: 1000000, bw: null, sp: { in: null, out: null }, load: 30, vrf: v.vrf || null, mpls: !!v.mpls };
  return Object.assign(blank(name, sdw ? 'sdw' : 'rt'), { site: hw.site, pe: !!hw.pe, ifs });
}
const mkTunnel = () => ({ role: 'tun', ip: null, ip6: null, desc: '', shut: false, speed: 100, bw: null, sp: { in: null, out: null }, load: 30, src: null, dst: null, prot: null, tos: null, pre: false, mode: 'gre ip' });
const VLAN = { phone: 10, pc: 10, visio: 10, server: 60, fw: 20, camera: 70 };
function mkSwitch(name) {
  const hw = SW[name], ifs = {};
  for (let p = 1; p <= 48; p++) {
    const role = p === hw.up ? 'uplink' : (hw.ports[p] || 'empty'), kind = role.split(':')[0];
    ifs[swPort(name, p)] = { role: kind, who: role.split(':')[1] || null, desc: '', shut: false, speed: 1000000, vlan: hw.site === 'siege' && kind === 'server' ? 20 : VLAN[kind] || 1,
      vvlan: kind === 'phone' ? 110 : null, mode: role === 'uplink' ? 'trunk' : 'access', tdev: false, sp: { in: null, out: null }, load: 300 };
  }
  return Object.assign(blank(name, 'sw'), { site: hw.site, ifs, sw: true });
}

// ================================================================ création, sérialisation
// spec.net = { devs: [...], ios: { nom: 'config' }, flows: { VL4: { calls: 8 }, … }, via: 'wan' | 'mpls',
//              wan: { siege, lyon, nantes (bit/s), buf (ms), wipe (l'opérateur remet le DSCP à 0) }, core: kbit/s, sdwan: [noms], sdacl: {…} }
function createLab(spec) {
  const net = spec.net || {};
  const L = { D: {}, R: {}, ev: [], t: 0, seq: 0, F: {}, via: net.via || 'wan', wan: Object.assign({ siege: 100e6, lyon: 20e6, nantes: 10e6, buf: 220, wipe: false }, net.wan || {}), core: net.core || 100000, quiet: true, c: null };
  for (const n of net.devs || []) { if (RT[n]) L.D[n] = mkRouter(n, (net.sdwan || []).includes(n)); else if (SW[n]) L.D[n] = mkSwitch(n); }
  for (const n of ['pe-paris', 'pe-lyon']) if (L.D[n]) L.D[n].ifs[WAN].speed = L.core;
  for (const [n, a] of Object.entries(net.sdacl || {})) if (L.D[n]) L.D[n].sdacl = JSON.parse(JSON.stringify(a));
  for (const [id, o] of Object.entries(net.flows || {})) if (FLOWS[id]) L.F[id] = Object.assign({ id }, FLOWS[id], o || {});
  L.boot = [];
  for (const [n, cfg] of Object.entries(net.ios || {})) if (L.D[n]) L.boot.push(...Q.boot(L, n, cfg));
  for (const d of Object.values(L.D)) { d.log = []; d.saved = true; for (const k of Object.keys(d.att)) d.att[k] = 0; }
  L.quiet = false; L.t = 0;
  compute(L);
  for (const r of Object.values(L.R)) r.out.length = 0;
  L.ev = [];
  return L;
}
function snapshot(L) { return JSON.stringify({ v: 1, D: L.D, ev: L.ev, t: L.t, seq: L.seq, F: L.F, wan: L.wan, via: L.via, core: L.core }); }
function restore(spec, snap) {
  const L = createLab(spec);
  let s = snap; if (typeof s === 'string') { try { s = JSON.parse(s); } catch (e) { return L; } }
  if (!s || s.v !== 1 || !s.D) return L;
  s = JSON.parse(JSON.stringify(s));
  L.D = s.D; L.ev = s.ev || []; L.t = s.t || 0; L.seq = s.seq || 0; L.F = s.F || L.F; L.wan = s.wan || L.wan; L.via = s.via || L.via; L.core = s.core || L.core;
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
// horloge simulée : mardi 12 octobre 2027, 10 h 20, heure de Paris (CEST)
function clk(L) { const s = Math.floor(37200 + L.t); return { h: Math.floor(s / 3600) % 24, m: Math.floor(s / 60) % 60, s: s % 60 }; }
const stamp = L => { const c = clk(L); return `*Oct 12 ${two(c.h)}:${two(c.m)}:${two(c.s)}.${String((L.seq * 137) % 1000).padStart(3, '0')}`; };

// ================================================================ quel en-tête le routeur lit-il ?
// Un paquet encapsulé présente son en-tête extérieur : adresses du tunnel, protocole GRE ou ESP, DSCP recopié.
// « qos pre-classify » garde une copie de l'en-tête intérieur pour la politique de sortie physique ; le contenu, lui,
// n'est pas relu : NBAR ne voit rien à travers un tunnel. Un paquet étiqueté MPLS ne montre que son champ EXP.
function view(it, stage) {
  const f = it.f, base = { fam: f.fam, proto: f.proto, src: f.src, sp: f.sp, dst: f.dst, dp: f.dp, cos: f.cos || 0, qg: it.qg, dscp: it.d, f };
  if (stage === 'core' && it.mpls) return { mpls: true, exp: it.exp, qg: it.qg, fam: 0 };
  if (!it.enc || (stage !== 'phy' && stage !== 'phyin')) return base;
  if (stage === 'phy' && it.pre) return Object.assign(base, { f: null });
  return { fam: 4, proto: it.enc === 'gre' ? 'gre' : it.enc === 'sdwan' ? 'udp' : 'esp', src: it.ts, dst: it.td, sp: null, dp: null, cos: 0, qg: stage === 'phy' ? it.qg : null, dscp: it.od, f: null };
}
function aclAddrMatch(a, ip) {
  if (!a || a.any) return true;
  if (a.p6 != null) { const h = ip6hex(ip); return !!h && in6(h, a.p6, a.l6); }
  const n = ip2n(ip); if (n == null) return false; const w = a.w >>> 0; return ((n & ~w) >>> 0) === ((a.n & ~w) >>> 0);
}
function aclPortMatch(p, port) {
  if (!p) return true; if (port == null) return false;
  if (p.op === 'eq') return p.v.includes(port); if (p.op === 'neq') return !p.v.includes(port);
  if (p.op === 'gt') return port > p.v[0]; if (p.op === 'lt') return port < p.v[0];
  if (p.op === 'range') return port >= p.v[0] && port <= p.v[1]; return false;
}
const aceMatch = (r, h) => !(r.proto !== 'ip' && r.proto !== 'ipv6' && r.proto !== h.proto) && aclAddrMatch(r.src, h.src) && aclAddrMatch(r.dst, h.dst) && aclPortMatch(r.sport, h.sp) && aclPortMatch(r.dport, h.dp) && (r.dscp == null || r.dscp === h.dscp);
function aclEval(acl, h) {
  if (!acl || h.mpls || !!acl.v6 !== (h.fam === 6)) return false;
  const r = acl.rules.find(x => !x.remark && aceMatch(x, h)); return !!r && r.act === 'permit';
}
// un critère « match » d'une class-map, évalué sur l'en-tête visible h
function matchOne(d, m, h, depth) {
  if (m.t === 'any') return true;
  if (m.t === 'exp') return !!h.mpls && m.v.includes(h.exp);
  if (m.t === 'qg') return h.qg === m.v;
  if (m.t === 'cmap') return depth < 4 && cmapMatch(d, m.v, h, depth + 1);
  if (h.mpls) return false;
  if (m.t === 'dscp') return !(m.ip && h.fam === 6) && m.v.includes(h.dscp);
  if (m.t === 'prec') return !(m.ip && h.fam === 6) && m.v.includes(h.dscp >> 3);
  if (m.t === 'acl') return aclEval(d.acls[m.v], h);
  if (m.t === 'proto') { if (m.v === 'ip') return h.fam === 4; if (m.v === 'ipv6') return h.fam === 6; if (m.v === 'gre') return h.proto === 'gre'; if (m.v === 'ipsec') return h.proto === 'esp'; return !!h.f && nbarNames(d, h.f).includes(m.v); }
  if (m.t === 'attr') { if (!h.f) return false; const c = customOf(d, h.f), n = c ? { tc: 'other', br: 'default' } : NB[h.f.app] || NB.probe; return (m.k === 'traffic-class' ? n.tc : n.br) === m.v; }
  if (m.t === 'cos') return !!d.sw && m.v.includes(h.cos || 0); // la CoS n'existe que dans une trame étiquetée 802.1Q
  return false;
}
function cmapMatch(d, name, h, depth = 0) {
  if (name === 'class-default') return true;
  const cm = d.cmaps[name]; if (!cm || !cm.m.length) return false;
  const r = cm.m.map(m => m.neg ? !matchOne(d, m, h, depth) : matchOne(d, m, h, depth));
  return cm.any ? r.some(Boolean) : r.every(Boolean);
}
function polClasses(pm) { const l = pm.cls.slice(); if (!l.find(c => c.name === 'class-default')) l.push(mkPolClass('class-default')); return l; }
function mkPolClass(name) { return { name, prio: null, bw: null, bwr: null, fq: false, fqp: false, wred: null, ql: null, qb: null, police: null, set: null, setK: 'dscp', setT: null, setCos: null, setQg: null, setImp: null, setTop: null, shape: null, child: null }; }
const isQueuing = c => !!(c.prio || c.bw || c.bwr || c.fq || c.wred || c.ql || c.qb || c.shape || c.child);
function polHasQueuing(d, name) { const pm = d.pmaps[name]; return !!pm && polClasses(pm).some(isQueuing); }
// première classe qui reconnaît le paquet, dans l'ordre de la policy-map
const firstClass = (d, pm, h) => polClasses(pm).find(c => cmapMatch(d, c.name, h));
// écrit l'étiquette là où l'équipement a la main : en-tête intérieur avant le tunnel, extérieur après
function writeDscp(it, stage, v, only4) {
  if (it.mpls && stage === 'core') return; // l'en-tête IP est derrière l'étiquette
  if (it.enc && (stage === 'phy' || stage === 'phyin')) { it.od = v; return; }
  if (only4 && it.f.fam === 6) return; it.d = v;
}
function applySet(cl, it, stage) {
  if (!cl) return;
  if (cl.set != null) writeDscp(it, stage, cl.set, /^ip/.test(cl.setK));
  if (cl.setT != null) it.tset = cl.setT;
  if (cl.setQg != null) it.qg = cl.setQg;
  if (cl.setImp != null && stage === 'pein') it.imp = cl.setImp;
  if (cl.setTop != null && it.mpls) it.exp = cl.setTop;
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
  const pit = (it, q) => { const p0 = wredP(wredTh(cl, it.vd, ql), q); if (!it.remark) return p0; return p0 * (1 - it.remark.frac) + it.remark.frac * wredP(wredTh(cl, it.remark.to == null ? it.vd : it.remark.to, ql), q); };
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
const IMPT = 'set-mpls-exp-imposition-transmit', marks = a => a.a === 'set-dscp-transmit' || a.a === IMPT;
function applyPolice(items, pol, C, stage) {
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
  const off = Math.min(D, pass), mk = marks(pol.exceed) ? pol.exceed : pol.violate && marks(pol.violate) ? pol.violate : null;
  if (mk && D > R.cir) { const frac = off < Infinity ? clamp(1 - R.cir / off, 0, 1) : 0.5; items.forEach(it => { it.remark = mk.a === IMPT ? { exp: mk.v, frac } : { to: mk.v, frac }; }); }
  if (pol.conform.a === 'set-dscp-transmit') items.forEach(it => writeDscp(it, stage, pol.conform.v, false));
  if (pol.conform.a === IMPT) items.forEach(it => { it.imp = pol.conform.v; });
  return st;
}
const shapeRate = (cl, C) => Math.round(cl.shape.pct != null ? C * cl.shape.pct / 100 : cl.shape.avg);
const shapeBc = (cl, C) => cl.shape.bc || Math.round(shapeRate(cl, C) / 250);        // bits ; IOS XE affiche 4 ms par défaut
const shapeTc = (cl, C) => shapeBc(cl, C) / shapeRate(cl, C) * 1000;                  // Tc = Bc / CIR, en ms (valeur théorique, sans effet sur le trafic)
// une politique (récursive, trois niveaux au plus) appliquée à un débit C
function runPol(d, pname, C, items, depth, stage) {
  const pm = d.pmaps[pname], node = { name: pname, C, classes: [] };
  if (!pm || depth > 2) { node.fifo = classQueue(items, C, null, C); return node; }
  const cls = polClasses(pm).map(cl => ({ name: cl.name, cl, items: [], a: 0, child: null, pst: null }));
  items.forEach(it => { const h = view(it, stage), k = cls.find(c => cmapMatch(d, c.name, h)) || cls[cls.length - 1]; k.items.push(it); it.path = (it.path ? it.path + ' > ' : '') + k.name; });
  for (const c of cls) { c.items.forEach(it => { applySet(c.cl, it, stage); it.vd = vdOf(it, stage); }); if (c.cl.police) c.pst = applyPolice(c.items, c.cl.police, C, stage); }
  node.classes = cls;
  if (!cls.some(c => isQueuing(c.cl))) { node.fifo = classQueue(items, C, null, C); return node; }
  cls.forEach(c => { c.D = c.items.reduce((s, it) => s + itemDemand(it), 0); if (c.cl.shape) c.D = Math.min(c.D, shapeRate(c.cl, C)); });
  const tot = cls.reduce((s, c) => s + c.D, 0), cong = tot > C;
  let served = 0;
  for (const c of cls.filter(x => x.cl.prio).sort((x, y) => (x.cl.prio.level || 1) - (y.cl.prio.level || 1))) {
    const pr = c.cl.prio, rate = pr.kbps ? pr.kbps * 1000 : pr.pct ? C * pr.pct / 100 : Infinity;
    const s = Math.max(0, Math.min(c.D, cong ? rate : c.D, C - served)); c.a = s; served += s; c.prate = rate;
    const ls = c.D > 0 ? clamp(1 - s / c.D, 0, 1) : 0; c.llq = ls;
    // IOS XE accepte et affiche le Bc et le Be d'un shaper sans les appliquer : ils ne retardent pas la file prioritaire
    const q = ser(C) + 0.4 + (pr.level === 2 ? ser(C) : 0), jq = 0.6;
    const el = c.items.filter(it => it.el), room = Math.max(0, s - c.items.filter(it => !it.el).reduce((x, it) => x + it.kin * (1 - ls), 0)); shareElastic(el, room);
    c.items.forEach(it => { if (it.el) { it.lossR = ls; it.pR = ls > 0 ? 0.05 : 0; } else it.lossR = 1 - (1 - ls) * (1 - (it.lossPol || 0)); it.qR = q; it.jR = jq; });
    c.q = { ql: 512, depth: 0, D: c.D, a: s };
  }
  const R = Math.max(0, C - served), np = cls.filter(x => !x.cl.prio);
  const pctW = np.some(c => c.cl.bwr && c.cl.bwr.pct != null), ratW = np.some(c => c.cl.bwr && c.cl.bwr.ratio != null);
  const sumPct = np.reduce((s, c) => s + (c.cl.bwr && c.cl.bwr.pct != null ? c.cl.bwr.pct : 0), 0), nUn = np.filter(c => !(c.cl.bwr && c.cl.bwr.pct != null)).length;
  np.forEach(c => {
    c.d = c.D; c.g = c.cl.bw ? (c.cl.bw.kbps ? c.cl.bw.kbps * 1000 : C * c.cl.bw.pct / 100) : 0;
    c.w = pctW ? (c.cl.bwr && c.cl.bwr.pct != null ? c.cl.bwr.pct : Math.max(0.5, (100 - sumPct) / Math.max(1, nUn))) : ratW ? (c.cl.bwr && c.cl.bwr.ratio != null ? c.cl.bwr.ratio : 1) : 1;
  });
  waterfill(np, R);
  for (const c of np) {
    if (c.cl.child) {
      // l'enfant partage le débit du parent : son shaper, ou moins si l'étage du dessus est lui-même saturé
      const sr = c.cl.shape ? Math.min(shapeRate(c.cl, C), C) : C; c.child = runPol(d, c.cl.child, cong && c.a < c.D * 0.999 ? Math.max(c.a, 1) : c.cl.shape ? sr : Math.max(c.a, R), c.items, depth + 1, stage); continue;
    }
    let cap = c.cl.shape ? Math.min(shapeRate(c.cl, C), Math.max(c.a, 1)) : c.a;
    if (c.cl.shape && c.a >= c.D * 0.999) cap = shapeRate(c.cl, C);
    if (c.D > 0 && c.a >= c.D * 0.999 && !c.cl.shape) cap = Math.max(c.a, c.D / 0.7);
    if (!c.items.length) cap = Math.max(cap, 1);
    // après un tunnel, tous les paquets ont les mêmes adresses et le même protocole : fair-queue n'y voit qu'un seul flux,
    // sauf si « qos pre-classify » (tunnel) en a gardé une copie et si « fair-queue pre-classify » (classe) la lit (IOS XE 16.4 et suivants)
    const one = c.cl.fq && stage === 'phy' && c.items.some(it => it.enc && !(it.pre && c.cl.fqp));
    c.q = classQueue(c.items, cap, one ? Object.assign({}, c.cl, { fq: false }) : c.cl, C);
  }
  return node;
}
// étage opérateur : débit du contrat, une seule file profonde, aucune lecture des classes
function providerStage(items, cir, buf) {
  const inel = items.filter(it => !it.el), els = items.filter(it => it.el);
  const I = inel.reduce((s, it) => s + it.kin, 0), E = els.reduce((s, it) => s + itemDemand(it), 0), st = { cir, S: I + E, bloat: false, loss: 0 };
  items.forEach(it => { it.lossPol = 0; });
  if (I + E <= cir * 0.985) { items.forEach(it => { it.qR = 0.1; it.jR = 0.1; it.lossR = 0; it.pR = 0; if (it.el) it.thrR = it.ecap; }); return st; }
  st.bloat = true;
  if (I >= cir) {
    const ls = 1 - cir / I; st.loss = ls;
    inel.forEach(it => { it.qR = buf; it.jR = buf * 0.18; it.lossR = ls; }); els.forEach(it => { it.qR = buf; it.jR = buf * 0.18; it.lossR = 0.2; it.pR = 0.2; it.thrR = 0; }); return st;
  }
  shareElastic(els, cir - I); let pmax = 0;
  els.forEach(it => { it.pR = it.ecap != null && it.thrR >= it.ecap * 0.995 ? 0 : mathis(2 * prop + buf, it.thrR / (it.nf || 1)); it.lossR = it.pR; it.qR = buf; it.jR = buf * 0.18; pmax = Math.max(pmax, it.pR); });
  st.loss = Math.min(0.03, pmax * 2 + 0.005);
  inel.forEach(it => { it.qR = buf; it.jR = buf * 0.18; it.lossR = st.loss; });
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
// ================================================================ calcul complet du réseau, étape par étape
// Étapes : 0 entrée, 1 tunnel, 2 sortie physique, 3 contrat du site émetteur ou cœur MPLS, 4 contrat du site destinataire, 5 anti-rejeu, 6 arrivée.
// Un flux TCP s'adapte au goulot le plus loin : on calcule plusieurs passes, et chaque étape située avant le goulot
// ne voit passer que le débit réellement obtenu (plus quelques réémissions).
const PASS = 5;
const snap = it => ({ id: it.id, f: it.f, el: it.el, nf: it.nf, off: it.off, snt: it.snt, sz: ipLen(it.f) + L2 + (it.ovh || 0), d: it.vd, remark: it.remark || null, over: it.over || 0, tail: !!it.tail });
function freeze(n) {
  if (!n) return null;
  return { name: n.name, C: n.C, fifo: n.fifo ? { ql: n.fifo.ql, depth: n.fifo.backlog ? n.fifo.depth : 0 } : null,
    classes: (n.classes || []).map(c => ({ name: c.name, cl: c.cl, llq: c.llq || 0, q: c.q ? { ql: c.q.ql, depth: c.q.depth, backlog: !!c.q.backlog } : null, items: c.items.map(snap), child: freeze(c.child) })) };
}
// tunnel actif du routeur vers un site : destination correspondant à l'adresse WAN de ce site
const tunTo = (d, site) => { const e = Object.entries(d.ifs).find(([, i]) => i.role === 'tun' && !i.shut && i.src && i.dst && siteOfIp(i.dst) === site); return e ? e[0] : null; };
const vdOf = (it, stage) => { const h = view(it, stage); return h.mpls ? h.exp << 3 : h.dscp; };

function solve(L, F, prev) {
  const c = { fl: {}, obs: {}, prov: {}, replay: {}, up: {} }, items = [];
  for (const f of Object.values(F)) {
    const kin = flowKbps(f) * 1000;
    items.push({ f, id: f.id, el: !!f.el, nf: f.nf || 1, calls: f.app === 'voix' ? f.calls : 1, k: kin, cur: f.el ? (f.cap == null ? null : f.cap * 1000) : null, d: f.dscp, cum: 0, q: 0, j: 0, bn: -1, up: null, ovh: 0, alive: true, lossAt: {} });
  }
  // prépare une étape : débit présenté, remise à zéro des champs de travail
  const begin = (its, k, stage) => its.forEach(it => {
    const p = prev && prev[it.id]; it.path = ''; it.kin = it.k; it.kb = it.k; it.lossPol = 0; it.lossR = 0; it.qR = 0; it.jR = 0; it.pR = 0; it.over = 0; it.remark = null; it.tail = false; it.thrR = null; it.vd = vdOf(it, stage);
    it.ecap = !it.el ? null : p && k < p.bn ? Math.min(it.cur == null ? Infinity : it.cur, p.fin * 1.01 + 1) : p && k === p.bn ? p.up : it.cur; it.dem = it.ecap;
  });
  const end = (its, k, where) => its.forEach(it => {
    if (it.el) {
      const t = it.thrR == null ? it.ecap : Math.min(it.thrR, it.ecap == null ? Infinity : it.ecap);
      if (t != null && (it.dem == null || t < it.dem * 0.985)) { it.bn = k; it.up = it.dem; }
      it.snt = t || 0; it.off = it.snt * (1 + (it.pR || 0)) * (it.over || 1); it.cur = t;
    } else { it.off = it.kb; it.snt = it.kb * (1 - (it.lossR || 0)); it.k = it.snt; }
    const ls = it.el ? Math.max(it.lossR || 0, it.over ? 1 - 1 / it.over : 0) : it.lossR || 0; if (ls > 0.0005) it.lossAt[where] = ls;
    it.cum = 1 - (1 - it.cum) * (1 - ls); it.q += it.qR || 0; it.j += it.jR || 0;
  });
  // politique sans file (entrée, arrivée) : classer, écrire, juger
  const light = (dn, ifn, dir, its, k, stage) => {
    const d = L.D[dn], i = d && d.ifs[ifn]; if (!i || !its.length || !i.sp[dir] || !d.pmaps[i.sp[dir]]) return;
    begin(its, k, stage);
    const pm = d.pmaps[i.sp[dir]], C = i.speed * 1000, cls = polClasses(pm).map(cl => ({ name: cl.name, cl, items: [] }));
    its.forEach(it => { const h = view(it, stage), x = cls.find(y => cmapMatch(d, y.name, h)); x.items.push(it); if (dir === 'in' && stage !== 'phyin') it[stage === 'pein' ? 'peCls' : stage === 'tunin' ? 'tinCls' : 'inCls'] = x.name; });
    cls.forEach(x => { x.items.forEach(it => applySet(x.cl, it, stage)); if (x.cl.police) applyPolice(x.items, x.cl.police, C, stage); x.items.forEach(it => { it.lossR = it.lossPol || 0; }); });
    end(its, k, dn + ' ' + shortIf(ifn) + ' ' + dir); its.forEach(it => { if (it.remark) remarkItem(it, stage); });
    c.obs[dn + '|' + ifn + '|' + dir] = freeze({ name: i.sp[dir], C, classes: cls });
  };
  // l'excédent remarqué forme une part du flux : au-delà de la moitié, c'est elle qui décide de la classe suivante
  const remarkItem = (it, stage) => { if (it.remark && it.remark.frac > 0.5) { if (it.remark.exp != null) it.imp = it.remark.exp; else writeDscp(it, stage, it.remark.to, false); } };
  const queue = (dn, ifn, its, k, stage) => {
    const d = L.D[dn], i = d.ifs[ifn], C = (i.role === 'tun' ? 1000000 : i.speed) * 1000; begin(its, k, stage);
    const node = i.sp.out && d.pmaps[i.sp.out] ? runPol(d, i.sp.out, C, its, 0, stage) : { name: null, C, classes: [], fifo: classQueue(its, C, null, C) };
    if (i.shut) its.forEach(it => { it.lossR = 1; it.thrR = 0; });
    end(its, k, dn + ' ' + shortIf(ifn)); its.forEach(it => remarkItem(it, stage)); c.obs[dn + '|' + ifn + '|out'] = freeze(node); return node;
  };

  // --- port d'accès du commutateur
  for (const sn of Object.keys(SW)) {
    const d = L.D[sn]; if (!d) continue;
    for (const p of Object.keys(SW[sn].ports).map(Number)) {
      const ifn = swPort(sn, p), i = d.ifs[ifn], its = items.filter(it => it.f.sw === sn && p >= it.f.ports[0] && p <= it.f.ports[1]); if (!its.length) continue;
      // Catalyst 9000 : le DSCP reçu est conservé ; « trust device cisco-phone » le remet à 0 si aucun téléphone n'est détecté
      if (i.tdev && i.role !== 'phone') its.forEach(it => { it.d = 0; });
      light(sn, ifn, 'in', its, 0, 'acc');
    }
    const up = swPort(sn, SW[sn].up); light(sn, up, 'out', items.filter(it => it.f.sw === sn), 0, 'acc');
  }
  items.forEach(it => { it.dAcc = it.d; });
  // --- entrée du routeur d'origine, puis choix du chemin et du tunnel
  for (const s of Object.keys(SITE)) {
    const rn = SITE[s].rt, d = L.D[rn], mine = items.filter(it => it.f.from === s); if (!d) { mine.forEach(it => { it.alive = false; }); continue; }
    for (const ing of [LAN, GUEST]) light(rn, ing, 'in', mine.filter(it => (it.f.ing || LAN) === ing), 0, 'in');
    if (d.sdacl) mine.forEach(it => { const r = d.sdacl.seq.find(x => x.dscp.includes(it.d)); it.qg = r ? r.queue : d.sdacl.def; it.sdc = r ? r.cls : null; });
    mine.forEach(it => { it.dIn = it.d; it.mv = (it.f.via || L.via) === 'mpls' && !!d.ifs[MPL] && !!SITE[it.f.to].pe && !!L.D[SITE[s].pe] && !!L.D[SITE[it.f.to].pe]; it.oif = it.mv ? MPL : WAN; it.tun = it.mv ? null : tunTo(d, it.f.to); });
    // tunnel : politique de l'interface Tunnel (en-tête intérieur), puis encapsulation et recopie du DSCP
    for (const tn of new Set(mine.map(it => it.tun).filter(Boolean))) {
      const t = d.ifs[tn], its = mine.filter(it => it.tun === tn);
      if (t.sp.out && d.pmaps[t.sp.out]) { const node = queue(rn, tn, its, 1, 'tun'); its.forEach(it => { it.tpath = it.path; }); c.up[rn + '|' + tn] = node; }
    }
    mine.forEach(it => {
      const t = it.tun && d.ifs[it.tun], n = ipLen(it.f);
      if (t || (d.sdacl && !it.mv)) {
        it.enc = t ? (t.prot ? 'gre-ipsec' : 'gre') : 'sdwan'; it.ts = SITE[s].wan; it.td = SITE[it.f.to].wan; it.pre = !!(t && t.pre);
        it.od = it.tset != null ? it.tset : t && t.tos != null ? t.tos >> 2 : it.d; // recopie par défaut, sauf « tunnel tos » ou « set ip dscp tunnel »
        const o = overhead(it.enc, n); if (!it.el) it.k *= (n + L2 + o) / (n + L2); it.ovh = o;
      }
    });
    for (const oif of [WAN, MPL]) {
      if (!d.ifs[oif]) continue; const its = mine.filter(it => it.oif === oif); queue(rn, oif, its, 2, 'phy'); its.forEach(it => { it.ppath = it.path; });
    }
    mine.forEach(it => { it.dWan = it.enc ? it.od : it.d; });
  }
  // --- opérateur : contrat du site émetteur, puis contrat du site destinataire
  const wan = items.filter(it => it.alive && !it.mv);
  for (const [k, key] of [[3, 'from'], [4, 'to']]) for (const s of Object.keys(SITE)) {
    const its = wan.filter(it => it.f[key] === s); if (!its.length || !L.wan[s]) continue;
    begin(its, k, 'phy'); const st = providerStage(its, L.wan[s], L.wan.buf); end(its, k, 'opérateur'); c.prov[key + ':' + s] = st;
  }
  if (L.wan.wipe) wan.forEach(it => { if (it.enc) it.od = 0; else it.d = 0; });
  // --- cœur MPLS : imposition sur le PE d'entrée, file de sortie du PE, retrait de l'étiquette
  for (const [pe, s] of [['pe-paris', 'siege'], ['pe-lyon', 'lyon']]) {
    const d = L.D[pe], its = items.filter(it => it.alive && it.mv && it.f.from === s); if (!d || !its.length) continue;
    light(pe, LAN, 'in', its, 3, 'pein');
    its.forEach(it => { it.mpls = true; it.exp = it.imp != null ? it.imp : it.d >> 3; it.expIn = it.exp; const n = ipLen(it.f); if (!it.el) it.k *= (n + L2 + 4) / (n + L2); it.ovh = 4; });
    queue(pe, WAN, its, 4, 'core'); its.forEach(it => { it.cpath = it.path; it.expOut = it.exp; });
    const far = pe === 'pe-paris' ? 'pe-lyon' : 'pe-paris'; if (L.D[far]) light(far, WAN, 'in', its, 6, 'core');
    its.forEach(it => { it.mpls = false; it.exp = null; it.ovh = 0; it.dWan = it.d; }); // retour à l'en-tête IP : le DSCP n'a pas bougé
    if (L.D[far]) light(far, LAN, 'out', its, 6, 'peout');
  }
  // --- anti-rejeu IPsec : les paquets retardés par une file sortent de la fenêtre du récepteur
  for (const [key, node] of [...Object.entries(c.obs)]) {
    const m = key.match(/^(rt-\w+)\|GigabitEthernet1\|out$/); if (!m) continue;
    const from = RT[m[1]].site; for (const to of Object.keys(SITE)) {
      const its = wan.filter(it => it.f.from === from && it.f.to === to && it.enc === 'gre-ipsec'), rx = L.D[SITE[to].rt]; if (!its.length || !rx || !node) continue;
      begin(its, 5, 'phyin'); let n = 0;
      its.forEach(it => {
        // paquets du même tunnel qui ont doublé celui-ci pendant son attente dans la file de l'émetteur
        const w = it.f.from === from ? it.q : 0, ov = its.reduce((s, o) => s + (o.q < w ? (o.el ? o.snt || 0 : o.k) / 8 / (ipLen(o.f) + o.ovh) * (w - o.q) / 1000 : 0), 0);
        const ls = rx.replay == null || rx.replay >= 1024 || ov <= rx.replay ? 0 : clamp(0.03 * (1 - rx.replay / ov), 0, 0.03);
        it.lossR = ls; it.pR = ls; if (it.el) { it.thrR = ls ? (it.ecap || 0) * (1 - Math.min(0.6, ls * 14)) : it.ecap; } n += ls * (it.el ? it.ecap || 0 : it.k) / 8 / (ipLen(it.f) + it.ovh);
      });
      end(its, 5, 'anti-rejeu'); c.replay[SITE[to].rt + '|' + from] = n;
    }
  }
  // --- arrivée : entrée WAN (en-tête extérieur), tunnel puis LAN (en-tête intérieur)
  for (const s of Object.keys(SITE)) {
    const rn = SITE[s].rt, d = L.D[rn], its = items.filter(it => it.alive && it.f.to === s); if (!d || !its.length) continue;
    for (const ifn of [WAN, MPL]) if (d.ifs[ifn]) light(rn, ifn, 'in', its.filter(it => it.oif === ifn), 6, 'phyin');
    its.forEach(it => { it.enc0 = it.enc; it.enc = null; it.ovh = 0; it.qg = null; });
    for (const f of Object.keys(SITE)) { const tn = tunTo(d, f); if (tn) light(rn, tn, 'in', its.filter(it => it.tun && it.f.from === f), 6, 'tunin'); }
    light(rn, LAN, 'out', its, 6, 'lanout');
  }
  for (const it of items) {
    if (!it.alive) { it.cum = 1; it.cur = 0; }
    const o = { id: it.id, n: it.f.n, app: it.f.app, fam: it.f.fam, from: it.f.from, to: it.f.to, d0: it.f.dscp, dAcc: it.dAcc, dIn: it.dIn, dWan: it.dWan, dDel: it.d, enc: it.enc0 || null, tun: it.tun || null, mpls: !!it.mv, exp: it.expOut == null ? null : it.expOut, expIn: it.expIn == null ? null : it.expIn,
      path: it.ppath || 'fifo', tpath: it.tpath || null, cpath: it.cpath || null, inCls: it.inCls || null, peCls: it.peCls || null, sdc: it.sdc || null, thr: Math.round((it.el ? it.cur || 0 : it.k) / 1000), loss: it.cum, lossAt: it.lossAt, q: Math.round(it.q * 10) / 10, j: Math.round(it.j * 10) / 10, el: it.el, bn: it.bn };
    if (it.f.app === 'voix') Object.assign(o, voiceScore(it.f.codec, it.q, it.j, it.cum));
    c.fl[it.id] = o;
  }
  c.next = Object.fromEntries(items.filter(it => it.el).map(it => [it.id, { bn: it.bn, up: it.up, fin: it.cur || 0 }]));
  return c;
}
function compute(L, extra) {
  const F = extra ? Object.assign({}, L.F, extra) : L.F; let c = null;
  for (let k = 0; k < PASS; k++) c = solve(L, F, c && c.next);
  delete c.next; if (!extra) L.c = c; return c;
}
// sonde (ping) : un flux minuscule de marquage donné, ajouté le temps d'un calcul
function probe(L, o) {
  const from = RT[o.dir].site, f = Object.assign({ id: '_p', n: 'Sonde', app: 'probe', proto: 'icmp', fam: 4, kbps: 0.01, sp: null, dp: null, cos: 0, ing: 'local' }, o, { from }); if (!from || !SITE[f.to]) return null;
  return compute(L, { _p: f }).fl._p;
}

// ================================================================ API des objectifs
const api = {
  fl: (L, id) => (L.c || compute(L)).fl[id] || null,
  mos: (L, id) => { const f = api.fl(L, id); return f && f.mos != null ? f.mos : 0; },
  D: (L, n) => L.D[n],
  pm: (L, rn, name) => L.D[rn] && L.D[rn].pmaps[name] || null,
  cm: (L, rn, name) => L.D[rn] && L.D[rn].cmaps[name] || null,
  cls: (L, rn, pname, cname) => { const p = api.pm(L, rn, pname); return p ? p.cls.find(c => c.name === cname) || null : null; },
  pol: (L, rn, ifn, dir) => { const d = L.D[rn], i = d && d.ifs[normIf(ifn) || ifn]; return i ? i.sp[dir] : null; },
  // compteurs figés d'une interface : { name, C, classes: [{ name, cl, items, child }] }
  obs: (L, rn, ifn, dir) => (L.c || compute(L)).obs[rn + '|' + (normIf(ifn) || ifn) + '|' + dir] || null,
  prov: (L, key) => (L.c || compute(L)).prov[key] || { bloat: false, loss: 0 },
  bloat: (L, from, to) => api.prov(L, 'from:' + from).bloat || api.prov(L, 'to:' + to).bloat,
  inClass: (L, id, cls, where = 'path') => { const f = api.fl(L, id); return !!f && String(f[where] || '').split(' > ').includes(cls); },
  // dernière classe (la file réelle) qui sert un flux, avec le débit C de son étage ; where : path (physique), tpath (tunnel), cpath (cœur)
  leaf: (L, id, where = 'path') => {
    const f = api.fl(L, id), F = L.F[id]; if (!f || !F) return null; const s = SITE[F.from];
    const key = where === 'cpath' ? s.pe + '|' + WAN : s.rt + '|' + (where === 'tpath' ? f.tun : f.mpls ? MPL : WAN); let node = (L.c || compute(L)).obs[key + '|out'], r = null;
    for (const nm of String(f[where] || '').split(' > ')) { if (!node) break; const c = node.classes.find(x => x.name === nm); if (!c) break; r = { cl: c.cl, C: node.C, name: c.name }; node = c.child; }
    return r;
  },
  // débit réservé (kbit/s) à la file prioritaire qui sert un flux ; 0 si le flux n'est pas prioritaire
  prio: (L, id, where) => { const x = api.leaf(L, id, where), p = x && x.cl.prio; return !p ? 0 : p.kbps || (p.pct ? x.C * p.pct / 100000 : Infinity); },
  ev: (L, k, fn) => L.ev.some(e => e.k === k && (!fn || fn(e))),
  seen: (L, dn, ifn, dir) => L.ev.some(e => e.k === 'pmapif' && e.d === dn && e.i === (normIf(ifn) || ifn) && e.dir === dir),
  port: (L, sw, p) => { const d = L.D[sw]; return d && d.ifs[swPort(sw, p)]; },
  probe, saved: (L, ...n) => n.every(x => L.D[x] && L.D[x].saved),
};

const Q = {
  createLab, snapshot, restore, compute, tick, api, ev, emit, probe, clk, stamp, two, boot: () => [],
  DSCPN, DSCPV, dscpName, dscpParse, CODEC, FLOWS, NB, NBARP, ATTR, RT, SW, SITE, PLAT, WAN, LAN, MPL, GUEST, prop, flowKbps, callKbps, overhead, ipLen, customOf, nbarNames,
  ip2n, n2ip, len2mask, mask2len, ip6hex, ip6txt, in6, normIf, shortIf, cdpIf, swPort, siteOfIp, tunTo, view, aceMatch, aclEval, cmapMatch, firstClass, polClasses, mkPolClass, mkTunnel, isQueuing, polHasQueuing,
  shapeRate, shapeBc, shapeTc, polRates, bcOf, qlDefault, wredTh, wredP, colours, clamp,
};
G.CQOS = Q;
if (typeof module !== 'undefined') module.exports = Q;
})(typeof window !== 'undefined' ? window : globalThis);

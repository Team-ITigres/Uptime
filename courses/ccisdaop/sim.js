/* Uptime — cours SD-Access, niveau CCIE (2.1.d, 2.1.e, 2.1.f) : modèle pur (sans DOM) d'une fabric en exploitation.
   Espace de noms : G.CSO. Rien ici ne dépend d'une mission précise : createLab(spec) accepte n'importe quelle définition.

   Plan du fichier
     1. outils (adresses IPv4 et IPv6, texte, temps)            5. calcul de l'état : compute() remplit L.c
     2. le plan d'Aurora : sites, équipements, liens, réseaux    6. trajets : flow(), flood(), politique SGT, pare-feu
     3. constructeurs de configuration (B.underlay, B.edge…)     7. texte de configuration : runText()
     4. createLab, snapshot, restore                             8. contrôleur : ports, passerelles, handoffs, remplacement, gestes « act »

   Un équipement ne garde que sa CONFIGURATION (L.R[nom]). Sessions 802.1X, sessions LISP et BGP, registre et trajets sont toujours recalculés.
   L'interpréteur IOS XE vit dans engine.js, la console de type contrôleur dans console.js. */
(function (G) {
'use strict';
const NS = G.CSO = G.CSO || {};

// ================================================================ 1. outils
const ip2n = s => {
  if (typeof s !== 'string') return null;
  const p = s.split('.'); if (p.length !== 4) return null;
  let n = 0; for (const x of p) { if (!/^\d{1,3}$/.test(x) || +x > 255) return null; n = n * 256 + +x; }
  return n;
};
const n2ip = n => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const len2mask = l => l <= 0 ? 0 : (0xFFFFFFFF << (32 - l)) >>> 0;
const bits = m => { let c = 0; m >>>= 0; while (m) { c += m & 1; m >>>= 1; } return c; };
const netOf = (ip, l) => (ip2n(ip) & len2mask(l)) >>> 0;
const netStr = (ip, l) => n2ip(netOf(ip, l)) + '/' + l;
// IPv6 : huit groupes, sans gérer les écritures mixtes ; suffisant pour des préfixes en /64 et des hôtes en /128
const exp6 = s => {
  if (typeof s !== 'string' || !/^[0-9a-f:]+$/i.test(s) || !s.includes(':')) return null;
  const h = s.toLowerCase().split('::'); if (h.length > 2) return null;
  const a = h[0] ? h[0].split(':') : [], b = h[1] ? h[1].split(':') : [];
  if (h.length === 1 ? a.length !== 8 : a.length + b.length > 7) return null;
  const g = h.length === 1 ? a : [...a, ...Array(8 - a.length - b.length).fill('0'), ...b];
  return g.every(x => /^[0-9a-f]{1,4}$/.test(x)) ? g.map(x => parseInt(x, 16)) : null;
};
const is6 = s => String(s).includes(':');
const norm6 = s => { // écriture compressée canonique, en majuscules comme IOS XE
  const g = exp6(s); if (!g) return null;
  let best = [-1, 0]; for (let i = 0; i < 8; i++) { let j = i; while (j < 8 && !g[j]) j++; if (j - i > best[1] && j - i > 1) best = [i, j - i]; }
  const t = g.map(x => x.toString(16).toUpperCase());
  return best[0] < 0 ? t.join(':') : t.slice(0, best[0]).join(':') + '::' + t.slice(best[0] + best[1]).join(':');
};
const net6 = (ip, l) => { const g = exp6(ip).map((x, i) => { const k = l - i * 16; return k >= 16 ? x : k <= 0 ? 0 : x & (0xFFFF << (16 - k)) & 0xFFFF; }); return norm6(g.map(x => x.toString(16)).join(':')) + '/' + l; };
const inNet = (ip, pfx) => {
  const [a, l] = pfx.split('/');
  if (is6(ip) !== is6(a)) return false;
  return is6(ip) ? !!exp6(ip) && net6(ip, +l) === net6(a, +l) : ip2n(ip) != null && netOf(ip, +l) === netOf(a, +l);
};
const two = x => String(x).padStart(2, '0'), pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const clone = o => JSON.parse(JSON.stringify(o));
const hash = s => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const stamp = () => { const d = new Date(); return `*${MON[d.getMonth()]} ${lpad(d.getDate(), 2)} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}.${String(d.getMilliseconds()).padStart(3, '0')}: `; };
const age = t => { const s = Math.max(0, (Date.now() - t) / 1000 | 0), d = s / 86400 | 0; return d >= 7 ? `${d / 7 | 0}w${d % 7}d` : d ? `${d}d${two((s % 86400) / 3600 | 0)}h` : [s / 3600 | 0, (s / 60 | 0) % 60, s % 60].map(two).join(':'); };
const IFT = [['gigabitethernet', 'Gi', 'GigabitEthernet'], ['tengigabitethernet', 'Te', 'TenGigabitEthernet'], ['loopback', 'Lo', 'Loopback'], ['vlan', 'Vl', 'Vlan'], ['port-channel', 'Po', 'Port-channel'], ['lisp', 'LI', 'LISP']];
function normIf(t) { const m = /^([a-z-]+)\s*(\d+(?:[/.]\d+)*)$/i.exec(String(t || '').trim()); if (!m) return null; const k = m[1].toLowerCase(), h = IFT.filter(x => x[0].startsWith(k)); return h.length === 1 ? h[0][1] + m[2] : null; }
const longIf = n => { const x = IFT.find(i => n.startsWith(i[1])); return x ? x[2] + n.slice(x[1].length) : n; };
// ================================================================ 2. le plan d'Aurora
const FAS = 65020, WAS = 65030, TKEY = 'uci-Transit-26', TC_LO = '10.255.9.1', ISE = '10.60.10.40', RKEY = 'Radius-Fabric-26';
const SITES = {
  siege: { id: 'siege', name: 'Siège', key: 'uci-Siege-26', as: 65010, locset: 'rloc_siege', rp: '10.255.1.250', bum: '239.0.17.1', cp: 'CP-01' },
  stade: { id: 'stade', name: 'Stade', key: 'uci-Stade-26', as: 65011, locset: 'rloc_stade', rp: '10.255.2.250', bum: '239.0.17.1', cp: 'BN-S1' },
  entrepot: { id: 'entrepot', name: 'Entrepôt', key: 'uci-Entrepot-26', as: 65013, locset: 'rloc_entrepot', rp: '10.255.4.250', bum: '239.0.17.1', cp: 'BN-E1' },
};
const VNS = { CORP_VN: { iid: 4099, vrf: 'CORP_VN', k: 1, vpn: '10' }, IOT_VN: { iid: 4100, vrf: 'IOT_VN', k: 2, vpn: '20' }, GUEST_VN: { iid: 4101, vrf: 'GUEST_VN', k: 3, vpn: '30' } };
// Un réseau hôte : « vname » est le nom du VLAN, le même dans tous les sites, car c'est lui que renvoie ISE ; « lazy » : pas déployé au départ
const mkPool = (vlan, name, vname, site, vn, n, l2, mac, lazy) => ({ vlan, name, vname, site, vn, gw: `10.${n}.1`, len: 24, gw6: `2001:DB8:${n.replace('.', ':')}::1`, l2, mac: '0000.0c9f.' + mac, dyn: `10_${n.replace('.', '_')}_0-${vn}`, lazy: !!lazy });
const POOLS = Object.fromEntries([
  mkPool(1021, 'Siege-Collaborateurs', 'Collaborateurs', 'siege', 'CORP_VN', '40.21', 8188, 'f45d'), mkPool(1022, 'Siege-Objets', 'Objets', 'siege', 'IOT_VN', '40.22', 8189, 'f45e'),
  mkPool(1024, 'Siege-Billetterie', 'Billetterie', 'siege', 'CORP_VN', '40.24', 8194, 'f460', true), mkPool(1031, 'Invites', 'Invites', 'siege', 'GUEST_VN', '40.31', 8195, 'f461', true), mkPool(2047, 'Siege-Secours', 'CRITICAL_VLAN', 'siege', 'CORP_VN', '40.47', 8196, 'f462', true),
  mkPool(2021, 'Stade-Collaborateurs', 'Collaborateurs', 'stade', 'CORP_VN', '42.21', 8191, 'f463'), mkPool(2022, 'Stade-Objets', 'Objets', 'stade', 'IOT_VN', '42.22', 8192, 'f464'),
  mkPool(4021, 'Entrepot-Collaborateurs', 'Collaborateurs', 'entrepot', 'CORP_VN', '44.21', 8197, 'f465'), mkPool(4022, 'Entrepot-Objets', 'Objets', 'entrepot', 'IOT_VN', '44.22', 8198, 'f466'),
].map(p => [p.vlan, p]));
const poolsOf = (L, site) => (L.site[site] || { pools: [] }).pools.map(v => POOLS[v]);
const pfxOf = p => netStr(p.gw, p.len), pfx6 = p => net6(p.gw6, 64);
const SGT = { 0: 'Unknown', 2: 'TrustSec_Devices', 10: 'Collaborateurs', 20: 'Billetterie', 30: 'Capteurs', 40: 'Gestion_IoT', 50: 'Invites', 60: 'Imprimantes', 90: 'Serveurs', 3999: 'Secours' };
const DEVS = { // site, rôles, RLOC (Loopback0), matériel ; n : rang du border node dans le plan des handoffs
  'CP-01': { site: 'siege', roles: ['cp'], lo: '10.255.1.1', pid: 'C9500-24Y4C' },
  'BN-01': { site: 'siege', roles: ['border'], lo: '10.255.1.11', pid: 'C9500-24Y4C', n: 1, rp: true }, 'BN-02': { site: 'siege', roles: ['border'], lo: '10.255.1.12', pid: 'C9500-24Y4C', n: 2, rp: true },
  'BN-03': { site: 'siege', roles: ['l2b'], lo: '10.255.1.13', pid: 'C9300-48UXM' }, 'IN-01': { site: 'siege', roles: ['inter'], lo: '10.255.1.31', pid: 'C9500-24Y4C' },
  'EN-01': { site: 'siege', roles: ['edge'], lo: '10.255.1.21', pid: 'C9300-48UXM' }, 'EN-02': { site: 'siege', roles: ['edge'], lo: '10.255.1.22', pid: 'C9300-48UXM' },
  'EN-03': { site: 'siege', roles: ['edge'], lo: '10.255.1.23', pid: 'C9300-48UXM' }, 'EN-04': { site: 'siege', roles: ['edge'], lo: '10.255.1.24', pid: 'C9300-48UXM' },
  'BN-S1': { site: 'stade', roles: ['cp', 'border'], lo: '10.255.2.1', pid: 'C9500-24Y4C', n: 3, rp: true },
  'EN-S1': { site: 'stade', roles: ['edge'], lo: '10.255.2.21', pid: 'C9300-48UXM' }, 'EN-S2': { site: 'stade', roles: ['edge'], lo: '10.255.2.22', pid: 'C9300-48UXM' },
  'BN-E1': { site: 'entrepot', roles: ['cp', 'border'], lo: '10.255.4.1', pid: 'C9500-24Y4C', n: 4, rp: true }, 'EN-E1': { site: 'entrepot', roles: ['edge'], lo: '10.255.4.21', pid: 'C9300-48UXM' },
  'TC-01': { site: 'transit', roles: ['tc'], lo: TC_LO, pid: 'C9500-24Y4C' }, 'MET-01': { site: 'transit', roles: ['metro'], lo: '10.255.9.9', pid: 'C9500-24Y4C' },
  'FUS-01': { site: 'dc', roles: ['fusion'], lo: '10.255.250.1', pid: 'C9500-24Y4C' }, 'SW-ANC': { site: 'ancien', roles: ['legacy'], pid: 'C3850-48P', mgmt: '10.10.0.21' },
  'WE-01': { site: 'dc', roles: ['wan'], lo: '10.200.0.1', pid: 'C8300-1N1S-6T', of: 'BN-01' }, 'WE-02': { site: 'entrepot', roles: ['wan'], lo: '10.200.0.2', pid: 'C8300-1N1S-6T', of: 'BN-E1' },
};
const ROLE = { cp: 'Control plane node', border: 'Border node', l2b: 'Layer 2 border node', edge: 'Edge node', inter: 'Intermediate node', tc: 'Transit control plane node', metro: 'Routeur métropolitain', fusion: 'Routeur de fusion', legacy: 'Commutateur de l\'ancien campus', wan: 'WAN Edge (SD-WAN)' };
// Liens de l'underlay : [A, interface, B, interface] ; le lien n° i utilise 10.255.10.(2i)/31, adresse paire du côté A
const LINKS = [
  ['IN-01', 'Te1/0/1', 'BN-01', 'Te1/1/1'], ['IN-01', 'Te1/0/2', 'BN-02', 'Te1/1/1'], ['IN-01', 'Te1/0/3', 'CP-01', 'Te1/1/1'],
  ['IN-01', 'Te1/0/4', 'EN-01', 'Te1/1/1'], ['IN-01', 'Te1/0/5', 'EN-02', 'Te1/1/1'], ['IN-01', 'Te1/0/6', 'EN-03', 'Te1/1/1'], ['IN-01', 'Te1/0/7', 'EN-04', 'Te1/1/1'], ['IN-01', 'Te1/0/8', 'BN-03', 'Te1/1/1'],
  ['BN-S1', 'Te1/0/1', 'EN-S1', 'Te1/1/1'], ['BN-S1', 'Te1/0/2', 'EN-S2', 'Te1/1/1'],
  ['MET-01', 'Te1/0/1', 'BN-01', 'Te1/1/8'], ['MET-01', 'Te1/0/2', 'BN-02', 'Te1/1/8'], ['MET-01', 'Te1/0/3', 'BN-S1', 'Te1/1/8'], ['MET-01', 'Te1/0/5', 'TC-01', 'Te1/1/1'], ['BN-E1', 'Te1/0/1', 'EN-E1', 'Te1/1/1'],
].map((l, i) => ({ a: l[0], ai: l[1], b: l[2], bi: l[3], aip: n2ip(ip2n('10.255.10.0') + 2 * i), bip: n2ip(ip2n('10.255.10.0') + 2 * i + 1) }));
// Handoff de couche 2 : le trunk entre le Layer 2 border node et l'ancien campus. Handoff SD-WAN : border node vers WAN Edge.
const L2LINK = { b: 'BN-03', bi: 'Te1/0/10', s: 'SW-ANC', si: 'Te1/0/1' };
const WLINKS = [{ b: 'BN-01', bi: 'Te1/0/12', w: 'WE-01', wi: 'Gi0/0/1', n: 8 }, { b: 'BN-E1', bi: 'Te1/0/12', w: 'WE-02', wi: 'Gi0/0/1', n: 4 }];
const wVlan = (l, k) => 3000 + l.n * 10 + k;
/* Équipements terminaux. user : compte 802.1X (sinon MAB par adresse MAC) ; supp : supplicant 'ok', 'bad' (certificat refusé) ou null ;
   pat : secondes avant que son client DHCP abandonne ; v : nom du VLAN qu'ISE renvoie ; leg : branché sur l'ancien campus, adresse fixe */
const host = (n, vlan, mac, at, port, sgt, user, label, more = {}) => ({ n, home: vlan, mac, at, port, sgt, user, supp: user ? 'ok' : null, pat: 60, label, ...more });
const HOSTS = {
  'PC-LEA': host(51, 1021, '3c52.821a.0051', 'EN-01', 'Gi1/0/5', 10, 'lea', 'Poste de Léa'),
  'PC-THOMAS': host(62, 1021, '3c52.821a.0062', 'EN-02', 'Gi1/0/7', 10, 'thomas', 'Poste de Thomas'),
  'PC-HUGO': host(73, 1021, '3c52.821a.0073', 'EN-03', 'Gi1/0/9', 10, 'hugo', 'Poste de Hugo'),
  'PC-NEUF': host(84, 1021, '3c52.821a.0084', 'EN-04', 'Gi1/0/5', 10, 'accueil', 'Poste de l\'accueil, nouveau hall'),
  'PC-BILLET': host(41, 1024, '3c52.821a.0141', 'EN-04', 'Gi1/0/6', 20, 'billetterie', 'Poste du guichet de vente'),
  'IMP-02': host(120, 1021, '0017.c8a1.0120', 'EN-02', 'Gi1/0/20', 60, null, 'Imprimante de l\'étage 2'),
  'IMP-04': host(124, 1021, '0017.c8a1.0124', 'EN-04', 'Gi1/0/20', 60, null, 'Imprimante du nouveau hall'),
  'SCAN-04': host(134, 1024, '00a0.fb14.0134', 'EN-04', 'Gi1/0/21', 20, null, 'Lecteur de billets : son client DHCP abandonne après 12 secondes', { pat: 12 }),
  'CAM-07': host(71, 1022, 'accc.8e07.0071', 'EN-03', 'Gi1/0/12', 30, null, 'Caméra du hall'),
  'CAM-04': host(74, 1022, 'accc.8e07.0074', 'EN-04', 'Gi1/0/12', 30, null, 'Caméra du nouveau hall'),
  'NVR-01': host(20, 1022, '0011.32c4.0020', 'EN-01', 'Gi1/0/30', 40, null, 'Enregistreur vidéo'),
  'GTB-01': host(25, 1022, '0011.32c4.0025', 'EN-02', 'Gi1/0/30', 40, null, 'Serveur de gestion technique du bâtiment'),
  'INV-01': host(11, 1031, '7a2f.10c0.0011', 'EN-01', 'Gi1/0/8', 50, null, 'Portable d\'un visiteur, au siège'),
  'PC-ARCH': host(150, 1021, '0024.e8b1.0150', 'BN-03', 'Gi1/0/5', 10, null, 'Poste des archives, encore sur l\'ancien campus', { leg: true, vlan: 210 }),
  'SRV-ARCH': host(160, 1021, '0024.e8b1.0160', 'BN-03', 'Gi1/0/6', 10, null, 'Serveur des archives, adresse impossible à changer', { leg: true, vlan: 210 }),
  'PC-STADE': host(51, 2021, '3c52.821b.0051', 'EN-S1', 'Gi1/0/5', 10, 'sofiane', 'Poste de Sofiane, au stade'),
  'PC-GUICHET': host(62, 2021, '3c52.821b.0062', 'EN-S2', 'Gi1/0/5', 10, 'guichet', 'Poste du guichet nord'),
  'CAM-S1': host(71, 2022, 'accc.8e08.0071', 'EN-S1', 'Gi1/0/12', 30, null, 'Caméra de la tribune'),
  'INV-S1': host(12, 1031, '7a2f.10c0.0012', 'EN-S1', 'Gi1/0/8', 50, null, 'Portable d\'un visiteur, au stade'),
  'PC-ENT': host(51, 4021, '3c52.821d.0051', 'EN-E1', 'Gi1/0/5', 10, 'expedition', 'Poste d\'expédition, à l\'entrepôt'),
  'CAM-E1': host(71, 4022, 'accc.8e0a.0071', 'EN-E1', 'Gi1/0/12', 30, null, 'Caméra du quai'),
};
const EXT = { 'SRV-AD01': '10.60.10.20', 'SRV-WEB01': '10.60.10.30', INTERNET: '203.0.113.80' }, EXT6 = { 'SRV-WEB01': '2001:DB8:60:10::30' };
const isSrv = ip => is6(ip) ? inNet(ip, '2001:DB8:60:10::/64') : inNet(ip, '10.60.10.0/24');
const CRED = { user: 'svc-campus', secret: 'Reseau-Fabric-26', snmp: 'AuroraRO-26', domain: 'aurora.local' };
const HAND = site => ['CORP_VN', 'IOT_VN', ...(site === 'siege' ? ['GUEST_VN'] : [])]; // réseaux virtuels remis au routeur de fusion par les border nodes d'un site
// Contrats : lignes { a, p, d (port de destination), s (port source) } ; refus implicite à la fin
const CONTRACTS = {
  'Permit IP': { txt: 'Tout le trafic IP est accepté.', l: [{ a: 'permit' }] }, 'Deny IP': { txt: 'Tout le trafic IP est refusé.', l: [{ a: 'deny' }] },
  Permit_Capteurs: { txt: 'ICMP, vidéo (TCP 554) et BACnet (UDP 47808) seulement.', l: [{ a: 'permit', p: 'icmp' }, { a: 'permit', p: 'tcp', d: 554 }, { a: 'permit', p: 'tcp', s: 554 }, { a: 'permit', p: 'udp', d: 47808 }] },
  Permit_Impression: { txt: 'Impression IPP et brute (TCP 631 et 9100), rien d\'autre.', l: [{ a: 'permit', p: 'tcp', d: 631 }, { a: 'permit', p: 'tcp', d: 9100 }] },
};
const allow = (c, app) => { for (const e of (CONTRACTS[c] || CONTRACTS['Permit IP']).l) if ((!e.p || e.p === app.p) && (!e.d || e.d === app.d) && (!e.s || e.s === app.s)) return e.a === 'permit'; return false; };
// Pare-feu fw01, entre le routeur de fusion et les serveurs : règles par groupe, d'après les sessions qu'ISE lui transmet
const FW = [{ n: 'Serveurs-Internes', s: [10, 20, 40], d: 'Serveurs', a: 'allow' }, { n: 'Impression-Scan', s: [60], d: 'Serveurs', a: 'allow' }, { n: 'Sortie-Web', s: [10, 20, 50], d: 'Internet', a: 'allow' }, { n: 'Refus-Final', s: null, d: null, a: 'deny' }];

// ================================================================ 3. constructeurs de configuration
const mkIf = (name, o = {}) => ({ name, ip: null, len: null, ip6: null, len6: null, shut: false, desc: '', vrf: null, isis: false, p2p: false, pim: null, mode: null, vlan: 1, allowed: null, mac: null, helper: null, mob: [], auth: null, sgt: null, inline: null, acl: null, tx: 7, mr: 3, q: null, ...o });
const has = (r, x) => r.roles.includes(x), loOf = r => r.ifs.Lo0 && !r.ifs.Lo0.shut ? r.ifs.Lo0.ip : null;
const mkLisp = () => ({ ms: [], mr: [], iid: {}, site: null, sgt: true, proxy: false, pri: 10, dpri: 10 });
const mkTpl = (o = {}) => ({ closed: false, mab: true, dot1x: true, order: '1X_MAB', multi: true, ...o });
const TPL = { 'Closed Authentication': 'DefaultWiredDot1xClosedAuth', 'Open Authentication': 'DefaultWiredDot1xOpenAuth', 'Low Impact': 'DefaultWiredDot1xLowImpactAuth' };
const addIid = (r, vn) => { const v = VNS[vn]; if (!r.vrfs.includes(vn)) r.vrfs.push(vn); return r.lisp.iid[v.iid] ||= { svc: 'l3', table: vn, v4: true, v6: true, dyn: {}, db: [], det: false }; };
const GUEST = 1031;
const B = {
  blank(name) { // équipement nu, tel qu'il sort du carton : aucun fichier de démarrage, tout dans le VLAN 1
    const d = DEVS[name];
    return { name, host: 'Switch', site: d.site, roles: [], pid: d.pid, sn: 'FOC27' + (hash(name) % 90000 + 10000), mtu: 1500, ifs: {}, vrfs: [], vlans: {}, isis: null, mc: { on: false, rp: null, ssm: false, src: null }, msdp: {}, lisp: null, bgp: null, rmaps: {}, rt: {}, cts: { on: false, vl: [], map: {}, old: null }, tpl: {}, rad: null, wan: null, mgmt: {}, dhcp: null, pnp: true, dead: false, out: [], log: [], startup: null };
  },
  mgmt(r) { r.mgmt = { domain: CRED.domain, user: CRED.user, secret: CRED.secret, key: true, ssh: true, vty: true, snmp: CRED.snmp, netconf: true }; },
  underlay(L, r, mc = true) {
    const d = DEVS[r.name]; r.pnp = false; r.host = r.name; r.mtu = 9100; r.isis = netId(d.lo);
    r.ifs.Lo0 = mkIf('Lo0', { ip: d.lo, len: 32, isis: true, desc: 'Fabric Node Router ID' });
    for (const l of LINKS) for (const [me, i, ip, peer] of [[l.a, l.ai, l.aip, l.b], [l.b, l.bi, l.bip, l.a]])
      if (me === r.name && L.R[peer] && !L.R[peer].pnp) r.ifs[i] = mkIf(i, { ip, len: 31, isis: true, p2p: true, desc: 'Fabric Physical Link' });
    if (!mc) return; const s = SITES[r.site]; r.mc = { on: true, rp: s ? s.rp : null, ssm: true, src: 'Lo0' }; // multicast de l'underlay : seul le Layer 2 flooding s'en sert ici
    for (const i of Object.values(r.ifs)) if (i.isis) i.pim = 'sparse';
    if (d.rp) r.ifs.Lo60000 = mkIf('Lo60000', { ip: s.rp, len: 32, isis: true, pim: 'sparse', desc: 'Anycast RP' });
    if (d.rp && d.site === 'siege') r.msdp = { [DEVS[r.name === 'BN-01' ? 'BN-02' : 'BN-01'].lo]: 'Lo0' };
  },
  aaa(r) { r.rad = { ip: ISE, key: RKEY, coa: RKEY, src: 'Lo0' }; },
  xtr(r) { r.lisp ||= mkLisp(); const s = SITES[r.site], ip = DEVS[s.cp].lo; r.cts.on = true; if (!r.lisp.ms.length) { r.lisp.ms = [{ ip, key: s.key }]; r.lisp.mr = [ip]; } },
  cp(L, r) {
    r.lisp ||= mkLisp(); const s = SITES[r.site]; if (!has(r, 'cp')) r.roles.unshift('cp');
    r.lisp.site = { name: 'site_uci', key: s.key, recs: ['0.0.0.0/0', '::/0'].flatMap(pfx => HAND(r.site).map(v => ({ iid: VNS[v].iid, pfx }))) };
    for (const p of poolsOf(L, r.site)) B.rec(r, p);
  },
  rec(r, p) { for (const x of [{ iid: VNS[p.vn].iid, pfx: pfxOf(p) }, { iid: VNS[p.vn].iid, pfx: pfx6(p) }, { iid: p.l2, pfx: 'any-mac' }]) if (!r.lisp.site.recs.some(y => y.iid === x.iid && y.pfx === x.pfx)) r.lisp.site.recs.push(x); },
  border(L, r) {
    const d = DEVS[r.name], s = SITES[r.site]; if (!has(r, 'border')) r.roles.push('border'); B.xtr(r); B.aaa(r); r.lisp.proxy = true; r.bgp = { as: s.as, af: {} }; B.agg(L, r);
    for (const vn of HAND(r.site)) {
      const k = VNS[vn].k, vl = 3000 + d.n * 10 + k, base = ip2n(`10.50.${d.n}.0`) + (k - 1) * 4; addIid(r, vn).det = d.site !== 'entrepot'; if (d.site === 'entrepot') { r.bgp.af[vn] = { nbr: {} }; continue; }
      r.vlans[vl] = String(vl); r.ifs['Vl' + vl] = mkIf('Vl' + vl, { ip: n2ip(base + 1), len: 30, vrf: vn, desc: 'vrf interface to External router' });
      r.bgp.af[vn] = { nbr: { [n2ip(base + 2)]: { as: FAS, act: true, shut: false } } };
    }
    if (d.site !== 'entrepot') r.ifs['Te1/0/10'] = mkIf('Te1/0/10', { mode: 'trunk', allowed: HAND(r.site).map(v => 3000 + d.n * 10 + VNS[v].k), desc: 'Vers FUS-01' });
  },
  agg(L, r) { r.agg = {}; for (const p of poolsOf(L, r.site)) (r.agg[p.vn] ||= []).push(pfxOf(p)); }, // le border node résume chaque réseau : aucune route d'hôte ne sort
  // SD-WAN : le border node remet chaque VRF au WAN Edge, une session BGP par réseau virtuel ; le SGT ne suit que si le trunk est étiqueté
  toWan(r, tag) {
    const l = WLINKS.find(x => x.b === r.name); r.ifs[l.bi] = mkIf(l.bi, { mode: 'trunk', allowed: [1, 2].map(k => wVlan(l, k)), desc: 'Vers ' + l.w, inline: tag ? { sgt: 2, trusted: true } : null });
    for (const vn of ['CORP_VN', 'IOT_VN']) { const k = VNS[vn].k, vl = wVlan(l, k), b = ip2n(`10.50.${l.n}.0`) + (k - 1) * 4; r.vlans[vl] = String(vl); r.ifs['Vl' + vl] = mkIf('Vl' + vl, { ip: n2ip(b + 1), len: 30, vrf: vn, desc: 'vrf interface to WAN Edge' }); r.bgp.af[vn].nbr[n2ip(b + 2)] = { as: WAS, act: true, shut: false }; }
  },
  wan(L, r) {
    const l = WLINKS.find(x => x.w === r.name), s = SITES[DEVS[l.b].site]; r.roles = ['wan']; r.host = r.name; r.pnp = false; r.vrfs = ['10', '20']; r.wan = { prop: true, color: 'biz-internet', sys: DEVS[r.name].lo, site: l.n * 100 }; r.bgp = { as: WAS, af: { 10: { nbr: {} }, 20: { nbr: {} } } };
    r.ifs.Lo0 = mkIf('Lo0', { ip: DEVS[r.name].lo, len: 32 }); r.ifs['Gi0/0/0'] = mkIf('Gi0/0/0', { ip: `198.51.100.${l.n}`, len: 24, desc: 'Transport Internet, MTU 1500' }); r.ifs[l.wi] = mkIf(l.wi, { desc: 'Vers ' + l.b, inline: { sgt: 2, trusted: true } });
    for (const vn of ['CORP_VN', 'IOT_VN']) { const k = VNS[vn].k, v = VNS[vn].vpn, b = ip2n(`10.50.${l.n}.0`) + (k - 1) * 4, i = `${l.wi}.${wVlan(l, k)}`; r.ifs[i] = mkIf(i, { ip: n2ip(b + 2), len: 30, vrf: v, q: wVlan(l, k), desc: vn }); r.bgp.af[v].nbr[n2ip(b + 1)] = { as: s.as, act: true, shut: false }; }
  },
  edge(L, r) {
    if (!has(r, 'edge')) r.roles.push('edge'); B.xtr(r); B.aaa(r); r.dflt = L.site[r.site].auth;
    for (const [k, t] of Object.entries(L.site[r.site].tpl)) r.tpl[k] = mkTpl({ closed: k === 'Closed Authentication', ...t });
    for (const p of [5, 6, 7, 8, 9, 12, 14, 20, 21, 30]) B.port(r, 'Gi1/0/' + p, { vlan: 1, auth: L.site[r.site].auth });
    for (const p of poolsOf(L, r.site)) B.pool(r, p);
  },
  port(r, n, o) { r.ifs[n] = mkIf(n, { mode: 'access', vlan: o.vlan, auth: o.auth, sgt: o.sgt || null, acl: o.auth === 'Low Impact' ? 'IPV4_PRE_AUTH_ACL' : null, desc: o.desc || '' }); },
  // Un réseau hôte sur un xTR : VLAN, passerelle anycast, EID dynamiques (IPv4 et IPv6), instance de couche 2 ; « vl » : autre numéro de VLAN (Layer 2 handoff)
  pool(r, p, vl = p.vlan) {
    const x = addIid(r, p.vn); r.vlans[vl] = p.vname; if (!r.cts.vl.includes(vl)) r.cts.vl.push(vl);
    r.ifs['Vl' + vl] = mkIf('Vl' + vl, { ip: p.gw, len: p.len, ip6: p.gw6, len6: 64, vrf: p.vn, mac: p.mac, helper: EXT['SRV-AD01'], mob: [p.dyn + '-IPV4', p.dyn + '-IPV6'], desc: 'Configured from Cisco DNA-Center' });
    x.dyn[p.dyn + '-IPV4'] = pfxOf(p); x.dyn[p.dyn + '-IPV6'] = pfx6(p); r.lisp.iid[p.l2] = { svc: 'l2', table: vl, mac: true, bum: null, arp: false, uu: false };
  },
  flood(r, p) { Object.assign(r.lisp.iid[p.l2], { bum: SITES[r.site].bum, arp: true, uu: true }); },
  // Layer 2 border handoff : le VLAN de l'ancien campus porte la passerelle anycast et l'instance de couche 2 du réseau de la fabric
  l2b(L, r) { r.roles = ['l2b']; B.xtr(r); B.aaa(r); },
  l2h(L, r, p, ext, ifn) { B.pool(r, p, ext); r.cts.map[ext] = 10; r.ifs[ifn] = mkIf(ifn, { mode: 'trunk', desc: 'Vers SW-ANC' }); B.flood(r, p); for (const e of Object.values(L.R)) if (e.site === p.site && has(e, 'edge') && e.lisp && e.lisp.iid[p.l2]) B.flood(e, p); },
  legacy(r) {
    r.roles = ['legacy']; r.host = r.name; r.pnp = false; r.vlans = { 210: 'ARCHIVES' }; r.ifs.Vl210 = mkIf('Vl210', { ip: '10.40.21.1', len: 24, desc: 'Passerelle historique' }); r.ifs[L2LINK.si] = mkIf(L2LINK.si, { mode: 'trunk', desc: 'Vers BN-03' });
    for (const p of ['Gi1/0/5', 'Gi1/0/6']) r.ifs[p] = mkIf(p, { mode: 'access', vlan: 210 });
  },
  // Réseau virtuel ancré : l'edge node d'un autre site s'enregistre auprès du control plane node du site d'ancrage, pour cette instance seulement
  anchor(L, r, p) { B.pool(r, p); const s = SITES[p.site], ms = { ip: DEVS[s.cp].lo, key: s.key }; r.lisp.iid[VNS[p.vn].iid].ms = ms; r.lisp.iid[p.l2].ms = { ...ms }; },
  // SD-Access transit : le border node déclare les réseaux de son site au transit control plane node
  transit(L, r) {
    if (!r.lisp.ms.some(m => m.ip === TC_LO)) { r.lisp.ms.push({ ip: TC_LO, key: TKEY }); r.lisp.mr.push(TC_LO); }
    for (const p of poolsOf(L, r.site)) if (p.vn !== 'GUEST_VN') { const x = r.lisp.iid[VNS[p.vn].iid]; if (x) for (const q of [pfxOf(p), pfx6(p)]) if (!x.db.includes(q)) x.db.push(q); }
  },
  tc(r) { r.roles = ['tc']; r.lisp = mkLisp(); r.lisp.site = { name: 'site_transit', key: TKEY, recs: Object.values(POOLS).filter(p => p.vn !== 'GUEST_VN').flatMap(p => [{ iid: VNS[p.vn].iid, pfx: pfxOf(p) }, { iid: VNS[p.vn].iid, pfx: pfx6(p) }]) }; },
  // Routeur de fusion : une VRF par réseau virtuel, les services partagés dans SHARED, et des route-targets qui décident qui voit quoi
  fusion(L, r) {
    r.roles = ['fusion']; r.host = r.name; r.pnp = false; r.mtu = 9100; const vn = Object.keys(VNS); r.vrfs = [...vn, 'SHARED']; r.bgp = { as: FAS, af: { SHARED: { nbr: {} } } };
    for (const v of vn) { r.bgp.af[v] = { nbr: {} }; r.rt[v] = { ex: [rdOf(v)], im: [rdOf(v), ...(v === 'GUEST_VN' ? [] : [rdOf('SHARED')])] }; } r.rt.SHARED = { ex: [rdOf('SHARED')], im: [rdOf('SHARED'), rdOf('CORP_VN'), rdOf('IOT_VN')] };
    r.ifs.Lo0 = mkIf('Lo0', { ip: DEVS['FUS-01'].lo, len: 32 }); r.ifs['Te1/0/20'] = mkIf('Te1/0/20', { ip: '10.60.10.1', len: 24, ip6: '2001:DB8:60:10::1', len6: 64, vrf: 'SHARED', desc: 'Services partages, par fw01' });
    // Sortie Internet : chaque VRF a son propre lien vers fw01 et sa route par défaut ; elle ne passe donc pas par SHARED
    r.ifs['Te1/0/21'] = mkIf('Te1/0/21', { desc: 'Vers fw01, sortie Internet' }); r.dgw = {};
    for (const v of vn) { const k = VNS[v].k, b = ip2n('10.50.90.0') + (k - 1) * 4, i = 'Te1/0/21.' + (90 + k); r.ifs[i] = mkIf(i, { ip: n2ip(b + 1), len: 30, vrf: v, q: 90 + k, desc: v }); r.dgw[v] = n2ip(b + 2); }
    for (const [name, d] of Object.entries(DEVS)) {
      if (!d.n || d.site === 'entrepot' || !L.R[name]) continue; r.ifs['Te1/0/' + d.n] = mkIf('Te1/0/' + d.n, { mode: 'trunk', allowed: HAND(d.site).map(v => 3000 + d.n * 10 + VNS[v].k), desc: 'Vers ' + name });
      for (const v of HAND(d.site)) { const k = VNS[v].k, vl = 3000 + d.n * 10 + k, base = ip2n(`10.50.${d.n}.0`) + (k - 1) * 4; r.vlans[vl] = String(vl); r.ifs['Vl' + vl] = mkIf('Vl' + vl, { ip: n2ip(base + 2), len: 30, vrf: v }); r.bgp.af[v].nbr[n2ip(base + 1)] = { as: SITES[d.site].as, act: true, shut: false, dflt: true }; }
    }
  },
};
const rdOf = v => '1:' + (VNS[v] ? VNS[v].iid : v === 'SHARED' ? 60 : v);
const netId = lo => { const n = lo.split('.').map(x => x.padStart(3, '0')).join(''); return `49.0000.${n.slice(0, 4)}.${n.slice(4, 8)}.${n.slice(8)}.00`; };

// ================================================================ 4. création d'un laboratoire
/* spec : { id, routers: { nom: {} | { kind: 'host' } }, extra?: [noms], hosts: [ids], hostOpt?: { id: {…, raw: true} }, blank?: [noms], pools?: [vlans en plus],
            auth?: { site: modèle }, transit?: ['siege', 'stade'], wan?: { tag }, l2h?: true, anchor?: ['stade'], traf?: [{ src, dst, up, down }],
            spares?: [{ sn, pid, used? }], lost?: { nom: { port: { … } } }, fault?(L, api) } — « raw » : le port de l'équipement reste vierge */
const POL = { '30>30': 'Deny IP', '30>40': 'Permit_Capteurs', '40>30': 'Permit IP', '10>60': 'Permit_Impression', '20>60': 'Permit_Impression', '50>10': 'Deny IP', '50>50': 'Deny IP' };
function createLab(spec) {
  const L = { spec, R: {}, H: {}, ev: [], ui: {}, st: { t: {}, was: {}, mc: {}, cnt: {}, fw: [] }, pol: clone(POL), mon: {}, polDraft: null, polDef: 'Permit IP', ise: { up: true, ids: {} }, tasks: [], inv: {}, site: {}, la: null, spares: clone(spec.spares || []), rma: {}, traf: clone(spec.traf || []), quiet: true, c: null };
  const names = Object.keys(spec.routers || {}).filter(n => spec.routers[n].kind !== 'host').concat(spec.extra || []), blank = spec.blank || [];
  for (const id of Object.keys(SITES)) L.site[id] = { auth: (spec.auth || {})[id] || 'Closed Authentication', tpl: { 'Closed Authentication': {}, 'Open Authentication': {}, 'Low Impact': {} }, timeout: 21, pools: Object.values(POOLS).filter(p => p.site === id && (!p.lazy || (spec.pools || []).includes(p.vlan))).map(p => p.vlan), flood: [], anch: [] };
  for (const n of names) L.R[n] = B.blank(n);
  for (const n of names) if (!blank.includes(n)) { L.R[n].pnp = false; L.R[n].host = n; }
  for (const n of names) {
    const r = L.R[n], d = DEVS[n], k = d.roles[0]; if (blank.includes(n)) continue; B.mgmt(r); L.inv[n] = 'Managed';
    if (k === 'fusion') { B.fusion(L, r); continue; } if (k === 'legacy') { B.legacy(r); delete L.inv[n]; continue; } if (k === 'wan') { B.wan(L, r); delete L.inv[n]; continue; }
    B.underlay(L, r, d.site !== 'transit'); r.roles = d.roles.filter(x => ['inter', 'metro'].includes(x));
    if (d.roles.includes('tc')) B.tc(r); if (d.roles.includes('cp')) B.cp(L, r); if (d.roles.includes('border')) B.border(L, r); if (d.roles.includes('edge')) B.edge(L, r); if (k === 'l2b') B.l2b(L, r);
  }
  for (const s of spec.transit || []) for (const r of Object.values(L.R)) if (r.site === s && has(r, 'border')) B.transit(L, r);
  if (spec.wan) for (const l of WLINKS) if (L.R[l.b] && L.R[l.w]) B.toWan(L.R[l.b], spec.wan.tag !== false);
  if (spec.l2h && L.R['BN-03']) { B.l2h(L, L.R['BN-03'], POOLS[1021], 210, L2LINK.bi); if (L.R['SW-ANC']) delete L.R['SW-ANC'].ifs.Vl210; L.site.siege.flood = [1021]; }
  for (const s of spec.anchor || []) { L.site[s].anch.push('GUEST_VN'); for (const r of Object.values(L.R)) if (r.site === s && has(r, 'edge')) B.anchor(L, r, POOLS[GUEST]); }
  for (const id of spec.hosts || []) {
    const o = (spec.hostOpt || {})[id] || {}, h = L.H[id] = { id, ...clone(HOSTS[id]), ...clone(o) }, r = L.R[h.at]; h.ip = null; h.ip6 = null; const p = POOLS[h.home];
    if (!h.leg) L.ise.ids[id] = { sgt: h.sgt, vlan: p.vname, dacl: true };
    if (r && !r.pnp && r.ifs[h.port] && !h.raw && !h.leg) B.port(r, h.port, { vlan: h.home, auth: h.auth || L.site[r.site].auth, desc: h.user ? '' : id });
    if (h.leg) { h.ip = p.gw.replace(/\d+$/, h.n); h.ip6 = p.gw6.replace('::1', '::' + h.n); }
    if ((spec.routers || {})[id]) L.R[id] = { name: id, host: id.toLowerCase(), kind: 'host', roles: ['host'], site: r ? r.site : 'siege', h: id, ifs: {}, out: [], log: [] };
  }
  if (spec.fault) spec.fault(L, api);
  for (const r of Object.values(L.R)) if (r.kind !== 'host' && !r.pnp) r.startup = r.startup || runText(r);
  compute(L); const old = Date.now() - (spec.age || 1296000) * 1000; for (const k of Object.keys(L.st.t)) L.st.t[k] = old + (hash(k) % 86400) * 1000;
  L.quiet = false; for (const r of Object.values(L.R)) { r.out.length = 0; r.log.length = 0; } L.ev = []; L.st.fw = []; L.st.cnt = {};
  return L;
}
const members = (L, p) => Object.values(L.R).filter(r => r.lisp && r.lisp.iid[p.l2]);
// La configuration de démarrage n'est gardée que si elle diffère de la configuration active : une sauvegarde pèse deux fois moins
const packR = R => Object.fromEntries(Object.entries(R).map(([n, r]) => [n, { ...r, out: [], startup: r.startup && r.startup === runText(r) ? '=' : r.startup }]));
const KEEP = ['H', 'ui', 'st', 'pol', 'mon', 'polDraft', 'polDef', 'ise', 'tasks', 'inv', 'site', 'la', 'spares', 'rma', 'traf'];
const snapshot = L => JSON.stringify({ R: packR(L.R), ev: L.ev.slice(-160), ...Object.fromEntries(KEEP.map(k => [k, L[k]])) });
function restore(spec, s) { const o = typeof s === 'string' ? JSON.parse(s) : clone(s), L = { spec, quiet: true, c: null, ...o }; for (const r of Object.values(L.R)) { r.out = []; if (r.startup === '=') r.startup = runText(r); } compute(L); L.quiet = false; return L; }
// Bac à sable : la même situation, sans effet sur L (aperçus de la console, objectifs « que se passe-t-il si… »)
function copy(L) { const C = restore(L.spec, snapshot(L)); C.quiet = true; return C; }
function whatIf(L, fn) { const C = copy(L); fn(C); compute(C); return C; }

// ================================================================ 5. calcul de l'état
const dev = (L, role) => Object.values(L.R).filter(r => r.kind !== 'host' && !r.dead && has(r, role));
const byLo = (L, ip) => Object.values(L.R).find(r => !r.dead && r.ifs.Lo0 && r.ifs.Lo0.ip === ip);
const owns = (L, ip) => Object.values(L.R).filter(r => !r.dead && Object.values(r.ifs).some(i => i.ip === ip && !i.shut && !i.vrf));
const mark = (L, k, on) => { if (on) L.st.t[k] ||= Date.now(); else delete L.st.t[k]; return on; };
function say(L, r, msg) { if (L.quiet) return; const t = stamp() + msg; r.out.push(t); r.log.push(t); if (r.log.length > 60) r.log.shift(); }
function turn(L, r, k, on, up, down) { const w = L.st.was[k]; if (w !== undefined && w !== on) say(L, r, on ? up : down); L.st.was[k] = on; return mark(L, k, on); } // message seulement au changement

const linkOf = (n, ifn) => LINKS.find(l => (l.a === n && l.ai === ifn) || (l.b === n && l.bi === ifn));
const carries = (r, vl) => Object.values(r.ifs).some(i => i.mode === 'trunk' && !i.shut && (!i.allowed || i.allowed.includes(+vl)));
const peerIf = (L, n, ifn) => { // l'autre bout d'un lien de handoff
  const w = WLINKS.find(l => (l.b === n && l.bi === ifn) || (l.w === n && l.wi === ifn)); if (w) { const o = w.b === n ? [w.w, w.wi] : [w.b, w.bi], r = L.R[o[0]]; return r && !r.dead ? r.ifs[o[1]] || null : null; }
  if ((n === L2LINK.b && ifn === L2LINK.bi) || (n === L2LINK.s && ifn === L2LINK.si)) { const o = n === L2LINK.b ? [L2LINK.s, L2LINK.si] : [L2LINK.b, L2LINK.bi], r = L.R[o[0]]; return r ? r.ifs[o[1]] || null : null; }
  return undefined;
};
function upIf(L, r, i) {
  if (!i || i.shut || r.dead) return false; const v = /^Vl(\d+)$/.exec(i.name), sub = /^(.+)\.\d+$/.exec(i.name);
  if (sub) return upIf(L, r, r.ifs[sub[1]]);
  if (v) return !!r.vlans[v[1]] && (has(r, 'edge') || carries(r, v[1])) || (v[1] === '1' && !!r.dhcp);
  const l = linkOf(r.name, i.name); if (l) { const p = L.R[l.a === r.name ? l.b : l.a], q = p && !p.dead && (p.pnp ? { shut: false } : p.ifs[l.a === r.name ? l.bi : l.ai]); return !!q && !q.shut; }
  const o = peerIf(L, r.name, i.name); if (o !== undefined) return !!o && !o.shut;
  if (i.mode === 'access') return Object.values(L.H).some(h => !h.off && h.port === i.name && (h.leg ? has(r, 'legacy') : h.at === r.name));
  return true;
}
// ---------------------------------------------------------------- underlay : IS-IS, chemins, MTU
function underlay(L, C) {
  C.adj = {}; for (const n of Object.keys(L.R)) C.adj[n] = [];
  for (const l of LINKS) {
    const A = L.R[l.a], Z = L.R[l.b]; if (!A || !Z || A.pnp || Z.pnp) continue; const a = A.ifs[l.ai], z = Z.ifs[l.bi];
    // Un écart de MTU n'empêche pas l'adjacence : la configuration de référence porte « no isis hello padding »
    const ok = !!(a && z && A.isis && Z.isis && a.isis && z.isis && a.p2p === z.p2p && upIf(L, A, a) && upIf(L, Z, z) && a.ip && z.ip && a.ip !== z.ip && a.len === z.len && netOf(a.ip, a.len) === netOf(z.ip, z.len) && A.isis !== Z.isis);
    for (const [X, Y, i] of [[A, Z, l.ai], [Z, A, l.bi]]) if (!X.dead) turn(L, X, `isis|${X.name}|${Y.name}`, ok, `%CLNS-5-ADJCHANGE: ISIS: Adjacency to ${Y.host} (${longIf(i)}) Up, new adjacency`, `%CLNS-5-ADJCHANGE: ISIS: Adjacency to ${Y.host} (${longIf(i)}) Down, hold time expired`);
    if (ok) { C.adj[l.a].push({ r: l.b, ifn: l.ai, ip: z.ip }); C.adj[l.b].push({ r: l.a, ifn: l.bi, ip: a.ip }); }
  }
}
function path(L, a, b) { // plus court chemin IS-IS (tous les liens ont le même coût) : liste des équipements traversés
  if (a === b) return [a]; const seen = { [a]: null }, q = [a];
  while (q.length) { const n = q.shift(); for (const x of L.c.adj[n] || []) if (!(x.r in seen)) { seen[x.r] = n; if (x.r === b) { const p = [b]; let k = b; while ((k = seen[k])) p.unshift(k); return p; } q.push(x.r); } }
  return null;
}
const hop = (L, a, b) => L.c.adj[a].find(x => x.r === b);
// Joignabilité d'un RLOC : un chemin, et les deux loopbacks annoncées (sans l'une d'elles, pas de retour)
function reach(L, a, b) {
  if (a === b) return { ok: true, mtu: 9100, path: [a] }; const A = L.R[a], Z = L.R[b], ann = r => r.ifs.Lo0 && !r.ifs.Lo0.shut && r.ifs.Lo0.isis; if (!A || !Z) return { ok: false, why: 'absent' };
  const p = path(L, a, b); if (!p) return { ok: false, why: 'adj' }; if (!ann(A) || !ann(Z)) return { ok: false, why: 'lo', who: ann(A) ? b : a };
  const mtu = Math.min(...p.map(n => L.R[n].mtu)); return { ok: true, mtu, who: p.find(n => L.R[n].mtu === mtu), path: p };
}
// ---------------------------------------------------------------- multicast de l'underlay
const pimOn = (L, n, ifn) => { const r = L.R[n], i = r.ifs[ifn]; return r.mc.on && !!i && !i.shut && i.pim === 'sparse'; };
const pimAdj = (L, a, b) => { const x = hop(L, a, b), y = hop(L, b, a); return !!x && !!y && pimOn(L, a, x.ifn) && pimOn(L, b, y.ifn); };
const badHop = (L, p) => { for (let i = 0; i + 1 < p.length; i++) if (!pimAdj(L, p[i], p[i + 1])) { const x = hop(L, p[i], p[i + 1]); return pimOn(L, p[i], x.ifn) ? p[i + 1] : p[i]; } return null; };
const rpNodes = (L, rp) => owns(L, rp).filter(r => Object.values(r.ifs).some(i => i.ip === rp && !i.shut && i.isis));
function nearRp(L, n) { // rendezvous point le plus proche : en anycast, c'est l'IGP qui choisit
  const rp = L.R[n].mc.rp; if (!rp) return null; let best = null;
  for (const r of rpNodes(L, rp)) { const p = path(L, n, r.name); if (p && (!best || p.length < best.length)) best = p; } return best;
}
const msdpUp = (L, a, b) => { const A = L.R[a], Z = L.R[b]; return !!(A.msdp[loOf(Z)] === 'Lo0' && Z.msdp[loOf(A)] === 'Lo0' && reach(L, a, b).ok); };
// Arbre partagé (ASM) de src vers dst : utilisé par le flooding de couche 2
function asm(L, src, dst) {
  if (src === dst) return { ok: true }; const S = L.R[src], D = L.R[dst], ko = (why, who) => ({ ok: false, why, who });
  for (const r of [S, D]) { if (!r.mc.on) return ko('mcoff', r.name); if (!r.ifs.Lo0 || r.ifs.Lo0.pim !== 'sparse') return ko('lopim', r.name); if (!r.mc.rp) return ko('norp', r.name); }
  const ps = nearRp(L, src), pd = nearRp(L, dst); if (!ps) return ko('rpun', src); if (!pd) return ko('rpun', dst);
  for (const p of [ps, pd]) { for (const n of p) if (!L.R[n].mc.on) return ko('mcoff', n); const b = badHop(L, p); if (b) return ko('nopim', b); for (const n of p) if (L.R[n].mc.rp !== S.mc.rp) return ko('rpmis', n); }
  const a = ps[ps.length - 1], b = pd[pd.length - 1]; for (const n of [a, b]) if (!Object.values(L.R[n].ifs).some(i => i.ip === S.mc.rp && i.pim === 'sparse')) return ko('rppim', n);
  if (a !== b && !msdpUp(L, a, b)) return ko('msdp', a);
  const spt = path(L, src, dst), w = spt && badHop(L, spt); return !spt ? ko('adj', dst) : w ? ko('nopim', w) : { ok: true, path: spt, rp: a };
}
// ---------------------------------------------------------------- BGP des border nodes : une session par réseau virtuel
function bgpOf(L, r, af, ip) {
  const n = r.bgp.af[af].nbr[ip]; if (n.shut) return { st: 'Idle (Admin)' }; if (!n.act) return { st: 'NoNeg' };
  const mine = Object.values(r.ifs).find(i => i.ip && i.len < 32 && (i.vrf || 'default') === af && inNet(ip, netStr(i.ip, i.len))); if (!mine || !upIf(L, r, mine)) return { st: 'Idle' };
  for (const p of Object.values(L.R)) {
    if (p === r || !p.bgp || p.dead) continue; const theirs = Object.values(p.ifs).find(i => i.ip === ip); if (!theirs) continue; if (!upIf(L, p, theirs)) return { st: 'Active' };
    if (theirs.vrf && !p.vrfs.includes(theirs.vrf)) return { st: 'Active' };
    const back = (p.bgp.af[theirs.vrf || 'default'] || { nbr: {} }).nbr[mine.ip]; if (!back || back.shut || !back.act) return { st: 'Active' }; if (n.as !== p.bgp.as || back.as !== r.bgp.as) return { st: 'Idle' };
    const w = WLINKS.find(l => [l.b, l.w].includes(r.name) && [l.b, l.w].includes(p.name)); if (w && !!(L.R[w.b].ifs[w.bi] || {}).inline !== !!(L.R[w.w].ifs[w.wi] || {}).inline) return { st: 'Active', why: 'cmd' };
    return { up: true, st: '1', peer: p.name, vrf: theirs.vrf, dflt: !!back.dflt };
  }
  return { st: 'Active' };
}
// Route par défaut d'un border node dans une VRF, apprise du routeur de fusion
function dflt(L, n, vrf) { const e = ((L.c.bgp[n] || {})[vrf] || []).find(x => x.up && x.dflt); return e ? { via: e.ip, kind: 'eBGP', peer: e.peer } : null; }
// Longueur du chemin d'AS vu par le routeur de fusion : 1, plus les répétitions ajoutées en sortie par le border node
const prepOf = (r, vrf, ip) => { const n = ((r.bgp || { af: {} }).af[vrf] || { nbr: {} }).nbr[ip], m = n && n.out && r.rmaps[n.out]; return m ? m.prep || 0 : 0; };
// Border node que FUS-01 choisit pour revenir vers un site : chemin d'AS le plus court, puis identifiant le plus bas
function backVia(L, vrf, site) {
  const l = dev(L, 'border').filter(b => b.site === site && knows(L, b)).map(b => ({ b, e: ((L.c.bgp[b.name] || {})[vrf] || []).find(x => x.up && x.peer === 'FUS-01') })).filter(x => x.e).map(x => ({ n: x.b.name, len: 1 + prepOf(x.b, vrf, x.e.ip), id: ip2n(loOf(x.b) || '255.255.255.255') }));
  l.sort((a, b) => a.len - b.len || a.id - b.id); return l[0] || null;
}
// ---------------------------------------------------------------- 802.1X : la session d'un port
const radOk = (L, r) => !!(L.ise.up && r.rad && r.rad.ip === ISE && r.rad.key === RKEY && r.rad.src === 'Lo0'), coaOk = (L, r) => radOk(L, r) && r.rad.coa === RKEY;
const vlanNamed = (r, name) => { const e = Object.entries(r.vlans).find(([, n]) => n === name); return e ? +e[0] : null; };
/* Rend { tpl, st: 'Authorized' | 'Unauthorized' | null, meth, d1, mb, vlan, sgt, acc: 'full' | 'open' | 'pre' | 'none', why, delay, crit } */
function sessionOf(L, h, r, i) {
  const o = { tpl: i.auth, st: null, meth: null, d1: null, mb: null, vlan: i.vlan, sgt: i.sgt || r.cts.map[i.vlan] || 0, acc: 'full', why: '', delay: 0, crit: false }, tp = r.tpl[i.auth]; if (!i.auth || i.auth === 'No Authentication' || !tp) return o;
  const id = L.ise.ids[h.id], low = i.auth === 'Low Impact', acl = i.acl === 'IPV4_PRE_AUTH_ACL', fail = why => { o.st = 'Unauthorized'; o.sgt = 0; o.why = why; o.acc = tp.closed ? 'none' : acl ? 'pre' : 'open'; return o; };
  if (!radOk(L, r)) { // RADIUS muet : accès de secours, selon le modèle
    o.crit = true; o.meth = 'critique'; o.d1 = h.supp ? 'Authc Failed' : 'Stopped'; o.mb = 'Authc Failed'; if (low || !tp.closed) { o.st = 'Authorized'; o.sgt = 0; return o; }
    const v = vlanNamed(r, 'CRITICAL_VLAN'); if (!v) return fail('aaadown'); o.st = 'Authorized'; o.vlan = v; o.sgt = 3999; return o;
  }
  const wait = i.tx * i.mr, mabFirst = tp.order === 'MAB_1X'; let ok = false;
  if (tp.dot1x && h.supp === 'ok' && id) { ok = true; o.meth = 'dot1x'; o.d1 = 'Authc Success'; o.mb = mabFirst ? 'Authc Failed' : 'Not run'; o.delay = 2; }
  else {
    o.d1 = h.supp === 'bad' ? 'Authc Failed' : 'Stopped'; const known = id && !h.user; o.delay = (mabFirst || !tp.dot1x ? 0 : h.supp === 'bad' ? 3 : wait) + 1;
    if (!tp.mab) { o.mb = 'Not run'; return fail('nomab'); } if (known) { ok = true; o.meth = 'mab'; o.mb = 'Authc Success'; } else { o.mb = 'Authc Failed'; return fail(h.supp === 'bad' ? 'cert' : 'unknown'); }
  }
  if (id.vlan) { const v = vlanNamed(r, id.vlan); if (!v) { o.vname = id.vlan; return fail('novlan'); } o.vlan = v; }
  o.st = 'Authorized'; o.sgt = id.sgt; if (acl && !id.dacl) { o.acc = 'pre'; o.why = 'nodacl'; return o; }
  if (tp.closed && o.delay > h.pat) { o.why = 'dhcp'; o.acc = 'none'; return o; } // le port s'ouvre trop tard : plus personne ne demande d'adresse
  if (!tp.closed && o.meth === 'mab' && o.vlan !== i.vlan && o.delay > 5) { o.why = 'stale'; o.acc = 'none'; } // adresse prise avant la décision, dans l'autre VLAN
  return o;
}
// ---------------------------------------------------------------- raccordement d'un équipement terminal
function attach(L, h) {
  let r = L.R[h.at]; const o = { h, r, vlan: h.home, ok: false, why: '', port: h.port, sgt: 0, ses: null }, no = (why, who) => { h.ip = h.leg ? h.ip : null; h.ip6 = h.leg ? h.ip6 : null; return { ...o, why, who }; };
  if (h.off) return no('off'); if (!r || r.dead) return no('dead', h.at);
  if (h.leg) {
    const S = L.R['SW-ANC']; if (!S || r.pnp || !r.lisp) return no('nol2h', 'BN-03'); const p = S.ifs[h.port]; if (!p || p.shut) return no('port', 'SW-ANC'); const v = o.vlan = p.vlan; if (!S.vlans[v]) return no('vlan', 'SW-ANC');
    const t = (x, n) => { const i = x.ifs[n]; return !!i && i.mode === 'trunk' && upIf(L, x, i) && (!i.allowed || i.allowed.includes(v)); }; if (!t(S, L2LINK.si)) return no('trunk', 'SW-ANC'); if (!t(r, L2LINK.bi)) return no('trunk', 'BN-03');
    if (!r.vlans[v]) return no('nol2h', 'BN-03'); o.port = L2LINK.bi; o.sgt = r.cts.map[v] || 0; o.link = true; const g = o.svi = r.ifs['Vl' + v], sg = S.ifs['Vl' + v]; if (!g || g.shut || !g.ip || !inNet(h.ip, netStr(g.ip, g.len))) return { ...o, why: 'gw' }; if (sg && !sg.shut && sg.ip === g.ip) return { ...o, why: 'dupgw', who: 'SW-ANC' };
  } else {
    if (r.pnp || !r.lisp || !has(r, 'edge')) return no('noedge', h.at); const p = r.ifs[h.port]; if (!p || p.shut) return no('port', h.at); if (p.mode !== 'access') return no('port', h.at);
    const s = o.ses = sessionOf(L, h, r, p); o.vlan = s.vlan; o.sgt = s.sgt; if (s.acc === 'none') return no(s.why === 'dhcp' || s.why === 'stale' ? s.why : 'auth', h.at); if (!r.vlans[o.vlan]) return no('vlan', h.at);
    o.link = true; o.pre = s.acc === 'pre'; const g = o.svi = r.ifs['Vl' + o.vlan]; const pool = g && !g.shut && g.ip ? Object.values(POOLS).find(x => x.gw === g.ip) : null; if (!pool) return no('gw', h.at);
    h.ip = pool.gw.replace(/\d+$/, h.n); h.ip6 = g.ip6 ? pool.gw6.replace('::1', '::' + h.n) : null;
  }
  const g = o.svi; o.vrf = g.vrf; o.ok = true; const I = Object.entries(r.lisp.iid), l3 = I.find(([, x]) => x.svc === 'l3' && x.table === o.vrf), l2 = I.find(([, x]) => x.svc === 'l2' && +x.table === +o.vlan && x.mac);
  o.iid = l3 ? +l3[0] : null; o.l2 = l2 ? +l2[0] : null; const dyn = ip => l3 && g.mob.find(m => l3[1].dyn[m] && inNet(ip, l3[1].dyn[m]));
  o.dyn = l3 && l3[1].v4 ? dyn(h.ip) || null : null; o.ok6 = !!(h.ip6 && g.ip6 && inNet(h.ip6, net6(g.ip6, g.len6))); o.dyn6 = o.ok6 && l3 && l3[1].v6 ? dyn(h.ip6) || null : null; return o;
}
const sgtOf = (L, h) => (L.c.at[h.id] || { sgt: 0 }).sgt;
// Ce qu'ISE sait d'une adresse : ce qu'une session 802.1X ou MAB lui a appris, plus les adresses de l'ancien campus, saisies à la main (le pare-feu s'en sert)
const iseGroup = (L, id) => { if (L.H[id].leg) return 10; const s = (L.c.at[id] || {}).ses; return s && s.st === 'Authorized' && !s.crit ? s.sgt : 0; };

function compute(L) {
  const C = L.c = { bgp: {}, sess: {}, db: {}, reg: [], rej: {}, det: {}, treg: [], at: {}, loop: null }; underlay(L, C);
  const R = Object.values(L.R).filter(r => r.kind !== 'host' && !r.dead);
  for (const r of R) if (r.bgp) { C.bgp[r.name] = {}; for (const [af, A] of Object.entries(r.bgp.af)) C.bgp[r.name][af] = Object.keys(A.nbr).map(ip => { const s = bgpOf(L, r, af, ip); turn(L, r, `bgp|${r.name}|${af}|${ip}`, !!s.up, `%BGP-5-ADJCHANGE: neighbor ${ip} vpn vrf ${af} Up `, `%BGP-5-ADJCHANGE: neighbor ${ip} vpn vrf ${af} Down Peer closed the session`); return { ip, ...s }; }); }
  // Sessions LISP : TCP 4342 vers chaque map-server ; la clé protège les enregistrements. « anch » : map-server propre à un réseau virtuel ancré
  for (const r of R) if (r.lisp) {
    const l = r.lisp.ms.map(m => ({ ...m })); for (const x of Object.values(r.lisp.iid)) if (x.ms && !l.some(m => m.ip === x.ms.ip)) l.push({ ...x.ms, anch: true }); if (!l.length) continue; C.sess[r.name] = {};
    for (const m of l) { const t = byLo(L, m.ip); let why = ''; if (!t || !t.lisp || !t.lisp.site) why = 'notcp'; else { const q = reach(L, r.name, t.name); if (!q.ok) why = q.why; else if (m.key !== t.lisp.site.key) why = 'key'; } C.sess[r.name][m.ip] = { up: !why, why, to: t ? t.name : null, tc: !!t && has(t, 'tc'), anch: !!m.anch }; mark(L, `sess|${r.name}|${m.ip}`, !why); }
  }
  for (const r of R) if (r.lisp) { C.db[r.name] = []; C.rej[r.name] = []; }
  const accept = (cp, e) => cp.lisp.site.recs.some(x => x.iid === e.iid && (x.pfx === 'any-mac' ? e.mac : !e.mac && is6(e.eid) === is6(x.pfx) && !/\/0$/.test(x.pfx) && (e.eid === x.pfx || inNet(e.eid.split('/')[0], x.pfx))));
  const add = (r, e) => {
    C.db[r.name].push(e); mark(L, `db|${r.name}|${e.iid}|${e.eid}`, true); const s = cpFor(L, r, e.iid); if (!s) return; const cp = L.R[s.to]; if (!accept(cp, e)) { C.rej[r.name].push(e); return; }
    C.reg.push({ ...e, by: r.name, rloc: loOf(r), cp: s.to }); mark(L, `reg|${r.name}|${e.iid}|${e.eid}`, true);
  };
  for (const h of Object.values(L.H)) {
    const a = C.at[h.id] = attach(L, h); if (!a.link) continue;
    if (a.l2) add(a.r, { iid: a.l2, eid: h.mac + '/48', mac: true, h: h.id, vlan: a.vlan, dyn: 'Auto-L2-group-' + a.l2, ar: a.ok ? h.ip : null });
    if (a.ok && a.dyn) add(a.r, { iid: a.iid, eid: h.ip + '/32', h: h.id, vlan: a.vlan, dyn: a.dyn }); if (a.ok && a.dyn6) add(a.r, { iid: a.iid, eid: norm6(h.ip6) + '/128', h: h.id, vlan: a.vlan, dyn: a.dyn6 });
  }
  // Border nodes : sortie par défaut dynamique (Pub/Sub), avec sa priorité, et réseaux du site déclarés au transit control plane node
  for (const r of dev(L, 'border')) {
    for (const [iid, x] of Object.entries(r.lisp.iid)) if (x.det) { const ok = !!dflt(L, r.name, x.table), pri = ok ? r.lisp.dpri : 255; C.db[r.name].push({ iid: +iid, eid: '0.0.0.0/0', det: true, pri }); if (upCp(L, r)) (C.det[r.site + iid] ||= []).push({ by: r.name, rloc: loOf(r), pri }); mark(L, `det|${r.name}|${iid}`, ok); }
    const t = upTc(L, r); if (t) for (const [iid, x] of Object.entries(r.lisp.iid)) for (const pfx of x.db || []) if (accept(L.R[t.to], { iid: +iid, eid: pfx })) { C.treg.push({ iid: +iid, pfx, by: r.name, rloc: loOf(r), site: r.site }); mark(L, `treg|${r.name}|${iid}|${pfx}`, true); }
  }
  C.load = load(L); return L;
}
const upCp = (L, r) => Object.values(L.c.sess[r.name] || {}).find(s => s.up && !s.tc && !s.anch) || null;
const upTc = (L, r) => Object.values(L.c.sess[r.name] || {}).find(s => s.up && s.tc) || null;
const cpFor = (L, r, iid) => { const x = r.lisp.iid[iid]; if (!x || !x.ms) return upCp(L, r); const s = (L.c.sess[r.name] || {})[x.ms.ip]; return s && s.up ? s : null; };
const homeOf = (L, r, iid) => { const x = r.lisp.iid[iid], t = x && x.ms && byLo(L, x.ms.ip); return t ? t.site : r.site; }; // site qui tient le registre de ce réseau virtuel pour cet équipement
const knows = (L, r) => !!upCp(L, r);
const find = (L, site, iid, ip) => L.c.reg.find(x => x.iid === iid && !x.mac && L.R[x.cp].site === site && x.eid === (is6(ip) ? norm6(ip) + '/128' : ip + '/32'));
// Sorties par défaut qu'un xTR utilise : la meilleure priorité seulement ; à égalité, les flux se répartissent
const exits = (L, R, iid) => { const l = (L.c.det[homeOf(L, R, iid) + iid] || []).filter(x => x.pri < 255), m = Math.min(...l.map(x => x.pri)); return l.filter(x => x.pri === m).map(x => x.by); };

// ================================================================ 6. trajets
const contract = (L, s, d) => L.pol[s + '>' + d] || L.polDef;
const polAt = (L, r, s, d) => { const k = s + '>' + d; return (r.cts.old && k in r.cts.old ? r.cts.old[k] : L.pol[k]) || L.polDef; }; // un nœud peut appliquer une matrice périmée
const FAIL = {
  off: 'Équipement éteint ou débranché.', dead: 'Le commutateur est hors service.', noedge: 'L\'équipement est branché sur un commutateur qui n\'est pas un edge node.', port: 'Le port d\'accès est coupé.', vlan: 'Le VLAN du port n\'existe pas sur le commutateur.', gw: 'Aucune passerelle anycast utilisable dans ce VLAN.',
  auth: 'Le port est fermé : aucune authentification n\'a réussi.', dhcp: 'Le port s\'est ouvert après l\'abandon du client DHCP : l\'équipement n\'a pas d\'adresse.', stale: 'L\'équipement a pris une adresse avant la décision d\'ISE, puis a changé de VLAN : son adresse ne vaut plus rien.', preacl: 'Le filtre d\'avant l\'authentification s\'applique encore : DHCP et DNS seulement.',
  nol2h: 'Le VLAN de l\'ancien campus n\'est pas remis à la fabric.', trunk: 'Le trunk entre l\'ancien campus et le Layer 2 border node ne transporte pas ce VLAN.', dupgw: 'Deux passerelles répondent à la même adresse : l\'ancienne interface VLAN est restée active.',
  noreg: 'Le control plane node ne connaît pas la destination.', back: 'Le retour échoue : la source n\'est pas enregistrée.', rloc: 'Le RLOC de l\'autre extrémité n\'est pas joignable dans l\'underlay.', mtu: 'Paquet trop grand pour l\'underlay une fois encapsulé (50 octets de plus, sans fragmentation).', sess: 'Aucune session LISP avec le control plane node.',
  det: 'Aucun border node ne propose de sortie par défaut dans ce réseau virtuel.', hole: 'Le border node choisi n\'a plus de route par défaut.', ret: 'Aucun border node n\'annonce ce réseau au routeur de fusion : pas de retour.', leak: 'Le routeur de fusion ne connaît pas les services partagés dans la VRF de la source.', leakb: 'Les services partagés n\'ont pas de route de retour vers la VRF de la source.', fw: 'Le pare-feu refuse ce flux.',
  sgt: 'La politique de groupe refuse ce trafic.', sgtb: 'La politique de groupe refuse la réponse.', vn: 'Deux réseaux virtuels différents : le routeur de fusion ne les relie pas.', inter: 'Aucun transit ne relie les deux sites pour ce réseau virtuel.', vpn: 'Les deux WAN Edge ne rangent pas ce réseau virtuel dans le même VPN.', v6: 'Aucune passerelle IPv6 dans ce VLAN.', v6t: '(simulateur) L\'IPv6 n\'est pas simulé à travers un IP transit ou un SD-WAN transit.', unk: 'Destination inconnue.',
  mcoff: 'Le routage multicast est inactif sur un nœud.', lopim: 'PIM est absent de la Loopback0, source des copies.', norp: 'Aucun rendezvous point n\'est configuré.', rpun: 'Le rendezvous point n\'est pas joignable.', nopim: 'Un lien du chemin n\'a pas PIM des deux côtés.', rpmis: 'Les nœuds ne désignent pas tous le même rendezvous point.', rppim: 'L\'interface du rendezvous point n\'a pas PIM.', msdp: 'Les deux rendezvous points anycast ne partagent pas leurs sources (MSDP).', bum: 'Le groupe d\'underlay diffère entre les deux nœuds, ou manque.', arp: 'Le nœud d\'entrée n\'inonde pas les requêtes ARP.', adj: 'Pas de chemin dans l\'underlay.',
};
const WHY = { nomab: 'aucune méthode de repli : MAB absent du modèle', unknown: 'adresse MAC inconnue d\'ISE', cert: 'certificat refusé, puis adresse MAC inconnue', novlan: 'ISE renvoie un VLAN que le commutateur n\'a pas', aaadown: 'RADIUS muet, et pas de VLAN de secours', nodacl: 'autorisé, mais sans filtre de remplacement (dACL)', dhcp: 'autorisé trop tard pour DHCP', stale: 'adresse de l\'ancien VLAN' };
// Flooding de couche 2 : la trame de diffusion d'un xTR atteint-elle un autre xTR ?
function flood(L, src, dst, l2) {
  const a = (L.R[src].lisp || { iid: {} }).iid[l2], b = (L.R[dst].lisp || { iid: {} }).iid[l2], ko = (why, who) => ({ ok: false, why, who, msg: FAIL[why] }); if (src === dst) return { ok: true };
  if (!a || !b || !a.bum || a.bum !== b.bum) return ko('bum', a && a.bum ? dst : src); if (!a.arp) return ko('arp', src); const t = asm(L, src, dst); return t.ok ? { ...t, group: a.bum } : ko(t.why, t.who);
}
const fwEval = (g, dst) => FW.find(x => (!x.s || x.s.includes(g)) && (!x.d || x.d === (isSrv(dst) ? 'Serveurs' : 'Internet')));
const wanUp = (L, a, b) => { const x = L.R[a], y = L.R[b]; return !!(x && y && !x.dead && !y.dead && upIf(L, x, x.ifs['Gi0/0/0']) && upIf(L, y, y.ifs['Gi0/0/0'])); };
/* Trajet aller-retour d'un paquet IP de « size » octets entre un hôte et une adresse (IPv4 ou IPv6).
   o : { size, app: { p, d } (icmp par défaut), live (un vrai essai : compteurs et journaux), pick (sortie imposée) }.
   Rend { ok, why, who, msg, steps, sgt, by (border de sortie), ret (border de retour), transit } */
function flow(L, src, dst, o = {}) {
  const h = L.H[src], size = o.size || 84, app = o.app || { p: 'icmp' }, rapp = app.d ? { p: app.p, s: app.d } : app, steps = [], ko = (why, who, more) => ({ ok: false, why, who, msg: FAIL[why], steps, ...more }); if (!h) return ko('unk');
  let ip = L.H[dst] ? L.H[dst].ip : EXT[dst] || dst; const a = L.c.at[src]; if (!a.ok) return ko(a.why, a.who || h.at, { ses: a.ses && a.ses.why }); if (L.H[dst] && !ip) { const z = L.c.at[dst]; return ko(z.why || 'noreg', z.who || L.H[dst].at, { far: true, ses: z.ses && z.ses.why }); }
  const v6 = is6(ip); if (v6 ? !exp6(ip) : ip2n(ip) == null) return ko('unk'); if (v6) ip = norm6(ip); if (v6 && !a.ok6) return ko('v6', h.at);
  const t = Object.values(L.H).find(x => v6 ? x.ip6 && norm6(x.ip6) === ip : x.ip === ip), R = a.r, tagged = a.sgt, my = v6 ? h.ip6 : h.ip, sameNet = v6 ? inNet(ip, net6(a.svi.ip6, 64)) : inNet(ip, netStr(a.svi.ip, a.svi.len)), site = a.iid ? homeOf(L, R, a.iid) : R.site, big = size + 50;
  steps.push({ r: R.name, t: `Entrée par ${a.port}, VLAN ${a.vlan}, VRF ${a.vrf}, SGT ${tagged}` }); if (ip === (v6 ? norm6(a.svi.ip6) : a.svi.ip)) return { ok: true, steps, local: true, sgt: tagged }; if (a.pre) return ko('preacl', h.at, { ses: a.ses.why });
  const xfer = (from, to, vni, s) => { if (from === to) return null; const q = reach(L, from, to); if (!q.ok) return ko('rloc', to); if (big > q.mtu) return ko('mtu', q.who, { mtu: q.mtu }); steps.push({ r: from, t: `VXLAN : ${loOf(L.R[from])} vers ${loOf(L.R[to])}, VNI ${vni}, SGT ${s}`, vx: q.path }); return null; };
  // Contrôle SGACL à la sortie : le nœud qui remet le paquet juge, avec la matrice qu'il a téléchargée
  const judge = (b, s, d, ap, why) => { const Z = b.r; if (!Z.cts.on || !Z.cts.vl.includes(b.vlan)) return null; const c = polAt(L, Z, s, d), bad = !allow(c, ap), k = s + '|' + d, soft = bad && L.mon[s + '>' + d]; if (o.live) { const n = (L.st.cnt[Z.name] ||= {})[k] ||= { d: 0, p: 0, m: 0 }; n[bad ? soft ? 'm' : 'd' : 'p'] += 4; } return bad && !soft ? ko(why, Z.name, { sgt: s, dgt: d, con: c }) : null; };
  const last = (b, s, d, back = R.lisp.sgt || b.r === R ? d : 0) => { const e = judge(b, s, d, app, 'sgt'); if (e) return e; steps.push({ r: b.r.name, t: `Sortie par ${b.port}, contrôle SGT ${s} vers ${d} : ${polAt(L, b.r, s, d)}` }); return judge(a, back, tagged, rapp, 'sgtb'); };
  const ssgt = R.lisp.sgt ? tagged : 0; // sans « sgt » sous router lisp, l'étiquette ne monte pas dans VXLAN
  if (t) {
    const b = L.c.at[t.id], dsgt = b.sgt; if (!b.ok) return ko(b.why === 'dupgw' ? 'dupgw' : 'noreg', b.who || t.at, { deep: b.why }); if (b.pre) return ko('preacl', b.r.name);
    if (a.vrf !== b.vrf) return cross(b, dsgt);
    if (b.r === R) return last(b, tagged, dsgt) || { ok: true, steps, local: true, sgt: tagged }; if (!cpFor(L, R, a.iid)) return ko('sess', R.name);
    const sb = homeOf(L, b.r, b.iid), g = find(L, sb, a.iid, ip), s2 = find(L, site, a.iid, my); if (!g) return ko('noreg', b.r.name); if (!s2) return ko('back', R.name); learn(L, R.name, a.iid, ip, o);
    if (sb === site) { // même registre : un seul tunnel, de nœud à nœud
      if (sameNet && !v6 && !L.c.reg.some(x => x.h === t.id && x.mac && x.iid === a.l2)) return ko('noreg', b.r.name); if (sameNet && !v6 && !L.c.reg.some(x => x.h === h.id && x.mac && x.iid === b.l2)) return ko('back', R.name);
      steps.push({ r: g.cp, t: `Map-Request pour ${ip} : réponse ${g.rloc}` }); return xfer(R.name, b.r.name, sameNet && !v6 ? a.l2 : a.iid, ssgt) || last(b, ssgt, dsgt) || { ok: true, steps, vx: true, sgt: ssgt };
    }
    return inter(site, sb, b, dsgt);
  }
  const ext = [...Object.values(EXT), ...Object.values(EXT6)].includes(ip) || /^(8|1|198|203)\./.test(ip); if (!ext) return ko(sameNet ? 'noreg' : 'unk', R.name); const out = leave(); if (out.why) return out;
  if (isSrv(ip)) { const f = L.R['FUS-01'], im = v => (f.rt[v] || { im: [] }).im, ex = v => (f.rt[v] || { ex: [] }).ex; if (!ex('SHARED').some(x => im(a.vrf).includes(x))) return ko('leak', 'FUS-01'); if (!ex(a.vrf).some(x => im('SHARED').includes(x))) return ko('leakb', 'FUS-01'); steps.push({ r: 'FUS-01', t: `VRF ${a.vrf} : route importée de SHARED, et route de retour présente` }); }
  const gi = iseGroup(L, h.id), rule = fwEval(gi, ip); if (o.live) { L.st.fw.unshift({ s: my, g: gi, d: ip, p: app.d || 0, pr: app.p, r: rule.n, a: rule.a, at: Date.now() }); L.st.fw.length = Math.min(L.st.fw.length, 40); } if (rule.a !== 'allow') return ko('fw', 'fw01', { rule: rule.n, grp: gi });
  steps.push({ r: 'fw01', t: `Règle ${rule.n}, groupe ${SGT[gi]} reçu d'ISE : allow` });
  const bk = backVia(L, a.vrf, site); if (!bk) return ko('ret', out.x); const e3 = xfer(bk.n, R.name, a.iid, 0); if (e3) return e3; return { ok: true, steps, vx: true, ext: true, by: out.x, ret: bk.n, sgt: ssgt };

  function leave() { // de l'edge node au routeur de fusion
    if (!cpFor(L, R, a.iid)) return ko('sess', R.name); if (!find(L, site, a.iid, my)) return ko('back', R.name); const outs = exits(L, R, a.iid); if (!outs.length) return ko('det', SITES[site].cp); learn(L, R.name, a.iid, ip, o);
    const x = outs[(o.pick != null ? o.pick : hash(src + ip)) % outs.length], e = xfer(R.name, x, a.iid, ssgt); if (e) return e; const d = dflt(L, x, a.vrf); if (!d) return ko('hole', x); steps.push({ r: x, t: `Route par défaut vers ${d.via}, VRF ${a.vrf}, sans VXLAN ni SGT` }); return { x };
  }
  function cross(b, dsgt) { // deux réseaux virtuels : seul le routeur de fusion peut les relier, et l'étiquette ne survit pas au passage
    const f = L.R['FUS-01'], rt = v => (f && f.rt[v]) || { im: [], ex: [] }; if (!f || !rt(b.vrf).ex.some(x => rt(a.vrf).im.includes(x)) || !rt(a.vrf).ex.some(x => rt(b.vrf).im.includes(x)) || v6) return ko('vn', 'FUS-01');
    const out = leave(); if (out.why) return out; const sb = homeOf(L, b.r, b.iid), q = backVia(L, b.vrf, sb); if (!q || !find(L, sb, b.iid, ip)) return ko('ret', q ? b.r.name : 'FUS-01'); steps.push({ r: 'FUS-01', t: `De la VRF ${a.vrf} à la VRF ${b.vrf}, par route-target ; SGT perdu` });
    return xfer(q.n, b.r.name, b.iid, 0) || last(b, 0, dsgt, 0) || { ok: true, steps, vx: true, cross: true, sgt: 0 };
  }
  function inter(sa, sb, b, dsgt) { // d'un site à l'autre : SD-Access transit, sinon SD-WAN transit, sinon IP transit par FUS-01
    const at = s => dev(L, 'border').filter(r => r.site === s), via = (s, other) => at(s).filter(r => upTc(L, r) && L.c.treg.some(q => q.site === other && q.iid === a.iid && inNet(other === sb ? ip : my, q.pfx)) && L.c.treg.some(q => q.by === r.name && q.iid === a.iid && inNet(other === sb ? my : ip, q.pfx)));
    const A = via(sa, sb), Z = via(sb, sa);
    if (A.length && Z.length) { const p = A[hash(src) % A.length], q = Z[hash(dst) % Z.length]; steps.push({ r: 'TC-01', t: `Le réseau de ${ip} est derrière ${loOf(q)} (${SITES[sb].name})` }); return xfer(R.name, p.name, a.iid, ssgt) || xfer(p.name, q.name, a.iid, ssgt) || xfer(q.name, b.r.name, a.iid, ssgt) || last(b, ssgt, dsgt) || { ok: true, steps, vx: true, transit: 'sda', sgt: ssgt }; }
    const W = s => at(s).map(r => ({ r, l: WLINKS.find(x => x.b === r.name), n: ((L.c.bgp[r.name] || {})[a.vrf] || []).find(x => x.up && has(L.R[x.peer], 'wan')) })).find(x => x.n), wa = W(sa), wz = W(sb);
    if (wa && wz && wanUp(L, wa.l.w, wz.l.w)) {
      if (v6) return ko('v6t', wa.r.name); if (wa.n.vrf !== wz.n.vrf) return ko('vpn', wz.l.w, { vpn: [wa.n.vrf, wz.n.vrf] }); const tag = x => !!((x.r.ifs[x.l.bi] || {}).inline || {}).trusted && !!((L.R[x.l.w].ifs[x.l.wi] || {}).inline || {}).trusted && L.R[x.l.w].wan.prop, keep = tag(wa) && tag(wz), s = keep ? ssgt : 0; const e = xfer(R.name, wa.r.name, a.iid, ssgt); if (e) return e;
      steps.push({ r: wa.r.name, t: `VLAN ${wVlan(wa.l, VNS[a.vrf].k)} vers ${wa.l.w}${(wa.r.ifs[wa.l.bi] || {}).inline ? `, SGT ${ssgt} dans l'en-tête CMD` : ', sans étiquette'}` }, { r: wa.l.w, t: `SD-WAN : IPsec, VPN ${wa.n.vrf}, SGT ${s}` }); return xfer(wz.r.name, b.r.name, a.iid, s) || last(b, s, dsgt, keep ? dsgt : 0) || { ok: true, steps, vx: true, transit: 'sdwan', sgt: s };
    }
    const ipt = s => at(s).filter(r => dflt(L, r.name, a.vrf) && knows(L, r)), P = ipt(sa), Q = ipt(sb); if (!L.R['FUS-01'] || !P.length || !Q.length) return ko('inter', at(sa).length && !at(sa).some(r => upTc(L, r)) ? at(sa)[0].name : (at(sb)[0] || { name: '?' }).name); if (v6) return ko('v6t', P[0].name);
    const e2 = xfer(R.name, P[0].name, a.iid, ssgt); if (e2) return e2; steps.push({ r: 'FUS-01', t: `IP transit : VRF ${a.vrf}, paquet ordinaire, SGT perdu` }); return xfer(Q[0].name, b.r.name, a.iid, 0) || last(b, 0, dsgt, 0) || { ok: true, steps, vx: true, transit: 'ip', sgt: 0 };
  }
}
const learn = (L, rn, iid, ip, o) => { if (!o.live) return; const m = L.st.mc[rn] ||= []; if (!m.some(x => x.iid === iid && x.q === ip)) { m.push({ iid, q: ip, t: Date.now() }); if (m.length > 24) m.shift(); } };
// Débit sortant par interface (bit/s) d'après les échanges décrits par le scénario (L.traf, Mb/s) : aller par les sorties choisies, retour par le border node que préfère FUS-01
function load(L) {
  const o = {}, put = (n, i, v) => { o[n + '|' + i] = (o[n + '|' + i] || 0) + v * 1e6; };
  for (const t of L.traf) { const a = L.c.at[t.src]; if (!a || !a.ok || !a.iid) continue; const ex = exits(L, a.r, a.iid).filter(x => dflt(L, x, a.vrf) && reach(L, a.r.name, x).ok), b = backVia(L, a.vrf, homeOf(L, a.r, a.iid)); if (!ex.length || !b) continue; for (const x of ex) put(x, 'Te1/0/10', t.up / ex.length); put('FUS-01', 'Te1/0/' + DEVS[b.n].n, t.down); put(b.n, 'Te1/1/1', t.down); }
  return o;
}

// ================================================================ 7. texte de configuration
const PMAP = k => [`policy-map type control subscriber PMAP_${k}`, ' event session-started match-all', '  10 class always do-until-failure', `   10 authenticate using ${/MAB_1X$/.test(k) ? 'mab priority 20' : 'dot1x retries 2 retry-time 0 priority 10'}`, ' event authentication-failure match-first', '  5 class DOT1X_FAILED do-until-failure', '   10 terminate dot1x', '   20 authenticate using mab priority 20', '  10 class AAA_SVR_DOWN_UNAUTHD_HOST do-until-failure', ...(/Closed/.test(k) ? ['   10 activate service-template DefaultCriticalAuthVlan_SRV_TEMPLATE'] : /LowImpact/.test(k) ? ['   10 activate service-template DefaultCriticalAccess_SRV_TEMPLATE'] : []), '   30 authorize', '   40 pause reauthentication', '  30 class DOT1X_NO_RESP do-until-failure', '   10 terminate dot1x', '   20 authenticate using mab priority 20', '  40 class MAB_FAILED do-until-failure', '   10 terminate mab', '   20 authentication-restart 60', ' event agent-found match-all', '  10 class always do-until-failure', '   10 terminate mab', '   20 authenticate using dot1x retries 2 retry-time 0 priority 10'];
function runText(r) {
  if (r.kind === 'host') return ''; const o = [], add = (...l) => o.push(...l), sep = () => o.push('!'), g = r.mgmt || {};
  add('version 17.9', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', '!', `hostname ${r.host}`, '!');
  for (const v of r.vrfs) { add(`vrf definition ${v}`, ` rd ${rdOf(v)}`, ' !'); for (const f of ['ipv4', 'ipv6']) add(` address-family ${f}`, ...(r.rt[v] ? [...r.rt[v].ex.map(x => `  route-target export ${x}`), ...r.rt[v].im.map(x => `  route-target import ${x}`)] : []), ' exit-address-family', ...(f === 'ipv4' ? [' !'] : [])); sep(); }
  if (r.rad) { add('aaa new-model', '!', 'aaa group server radius dnac-client-radius-group', ` server name dnac-radius_${r.rad.ip}`, ...(r.rad.src ? [` ip radius source-interface ${longIf(r.rad.src)}`] : []), '!', 'aaa authentication dot1x default group dnac-client-radius-group', 'aaa authorization network default group dnac-client-radius-group', 'aaa accounting identity default start-stop group dnac-client-radius-group', '!'); if (r.rad.coa) add('aaa server radius dynamic-author', ` client ${r.rad.ip} server-key ${r.rad.coa}`, '!'); }
  if (r.mtu !== 1500) { add(`system mtu ${r.mtu}`); sep(); } if (g.domain) add(`ip domain name ${g.domain}`);
  if (r.dhcp) add('ip dhcp pool nw_orchestration_pool', ` network ${r.dhcp.net} ${n2ip(len2mask(r.dhcp.len))}`, ' option 43 ascii 5A1D;B2;K4;I10.60.10.50;J80;', ` default-router ${r.dhcp.gw}`, '!');
  if (r.mc.on) { add('ip multicast-routing'); sep(); } if (g.user) add(`username ${g.user} privilege 15 secret 9 $9$${hash(g.secret || '').toString(36)}`, '!');
  if (r.cts.on) { add('cts role-based enforcement'); if (r.cts.vl.length) add('cts role-based enforcement vlan-list ' + r.cts.vl.join(',')); } for (const [v, s] of Object.entries(r.cts.map)) add(`cts role-based sgt-map vlan-list ${v} sgt ${s}`); if (r.cts.on || Object.keys(r.cts.map).length) sep();
  if (Object.keys(r.tpl).length) add('dot1x system-auth-control', '!');
  for (const [k, t] of Object.entries(r.tpl)) add(`template ${TPL[k]}`, ...(t.dot1x ? [' dot1x pae authenticator', ' dot1x timeout supp-timeout 7', ' dot1x max-req 3'] : []), ' switchport mode access', ...(t.closed ? [' switchport access vlan 2047', ' switchport voice vlan 2046'] : []), ...(t.mab ? [' mab'] : []), ...(t.closed ? [' access-session closed'] : []), ' access-session port-control auto', ' authentication periodic', ' authentication timer reauthenticate server', ` service-policy type control subscriber PMAP_${TPL[k]}_${t.order}`, '!');
  if (r.tpl['Closed Authentication']) add('service-template DefaultCriticalAuthVlan_SRV_TEMPLATE', ' sgt 3999', ' vlan 2047', '!', 'service-template DefaultCriticalAccess_SRV_TEMPLATE', ' access-group IPV4_CRITICAL_AUTH_ACL', '!');
  for (const [v, n] of Object.entries(r.vlans)) { add(`vlan ${v}`, ` name ${n}`); sep(); }
  for (const i of sortIfs(r)) { add(`interface ${longIf(i.name)}`, ...ifText(r, i).map(x => ' ' + x)); sep(); }
  if (r.lisp) lispText(r, add); if (r.isis) { add('router isis', ` net ${r.isis}`, ' metric-style wide', ' log-adjacency-changes', ' nsf ietf'); sep(); } if (r.bgp) bgpText(r, add);
  if (g.ssh) add('ip ssh version 2'); const m = r.mc; if (m.rp) add(`ip pim rp-address ${m.rp}`); if (m.src) add(`ip pim register-source ${longIf(m.src)}`); if (m.ssm) add('ip pim ssm default');
  for (const [v, ip] of Object.entries(r.dgw || {})) add(`ip route vrf ${v} 0.0.0.0 0.0.0.0 ${ip}`);
  for (const [ip, s] of Object.entries(r.msdp)) add(`ip msdp peer ${ip} connect-source ${longIf(s)}`); if (Object.keys(r.msdp).length) add('ip msdp originator-id Loopback0'); sep();
  if (Object.keys(r.tpl).length) add('ip access-list extended IPV4_PRE_AUTH_ACL', ' 10 permit udp any any eq bootpc', ' 20 permit udp any any eq domain', ' 30 deny ip any any', 'ip access-list extended IPV4_CRITICAL_AUTH_ACL', ' 10 permit ip any any', '!');
  for (const [n, x] of Object.entries(r.rmaps)) add(`route-map ${n} permit 10`, ...(x.prep ? [` set as-path prepend ${Array(x.prep).fill(r.bgp.as).join(' ')}`] : []), '!');
  if (r.rad) add(`radius server dnac-radius_${r.rad.ip}`, ` address ipv4 ${r.rad.ip} auth-port 1812 acct-port 1813`, ` pac key ${r.rad.key}`, '!');
  if (g.snmp) add(`snmp-server community ${g.snmp} RO`, '!'); add('line vty 0 15', ...(g.vty ? [' login local', ' transport input ssh'] : [' login']), '!');
  if (r.wan) add('sdwan', ' interface GigabitEthernet0/0/0', '  tunnel-interface', '   encapsulation ipsec', `   color ${r.wan.color}`, '  exit', '!'); if (g.netconf) add('netconf-yang'); add('end');
  return `Building configuration...\n\nCurrent configuration : ${o.join('\n').length} bytes\n!\n` + o.join('\n');
}
const RK = { Lo: 0, LI: 1, Po: 2, Te: 3, Gi: 4, Vl: 5 }, nums = n => n.replace(/\D+/g, ' ').trim().split(' ').map(Number);
const sortIfs = r => Object.values(r.ifs).sort((a, b) => RK[a.name.slice(0, 2)] - RK[b.name.slice(0, 2)] || nums(a.name).reduce((x, v, k) => x || v - (nums(b.name)[k] || 0), 0) || a.name.length - b.name.length);
function ifText(r, i) {
  const o = [], p = s => o.push(s), phy = /^(Te|Gi)/.test(i.name), au = i.auth && i.auth !== 'No Authentication'; if (i.desc) p('description ' + i.desc); if (i.q) p('encapsulation dot1Q ' + i.q);
  if (i.mode === 'access') {
    if (i.vlan !== 1) p(`switchport access vlan ${i.vlan}`); p('switchport mode access'); if (au || i.vlan !== 1) p('device-tracking attach-policy IPDT_POLICY'); if (i.acl) p(`ip access-group ${i.acl} in`);
    if (i.sgt) { p('cts manual'); p(` policy static sgt ${i.sgt}`); p(' no propagate sgt'); }
    if (au) { p(`dot1x timeout tx-period ${i.tx}`); p(`dot1x max-reauth-req ${i.mr}`); p(`source template ${TPL[i.auth]}`); p('spanning-tree portfast'); p('spanning-tree bpduguard enable'); }
  }
  if (i.mode === 'trunk') { if (i.allowed) p('switchport trunk allowed vlan ' + (i.allowed.join(',') || 'none')); p('switchport mode trunk'); }
  if (i.inline) { p('cts manual'); p(` policy static sgt ${i.inline.sgt}${i.inline.trusted ? ' trusted' : ''}`); }
  if (!i.mode && phy && !i.q && !r.wan) p('no switchport'); if (i.mac) p('mac-address ' + i.mac); if (i.vrf) p('vrf forwarding ' + i.vrf); if (i.ip) p(`ip address ${i.ip} ${n2ip(len2mask(i.len))}`); else if (!i.mode && !/^LI|^Po/.test(i.name)) p('no ip address');
  if (i.helper) { p('ip helper-address ' + i.helper); p('no ip redirects'); } if (i.pim) p('ip pim sparse-mode'); if (i.ip6) { p(`ipv6 address ${i.ip6}/${i.len6}`); p('ipv6 enable'); } for (const m of i.mob) p('lisp mobility ' + m);
  if (i.isis) { p('ip router isis'); if (!/^Lo/.test(i.name)) { if (i.p2p) p('isis network point-to-point'); p('no isis hello padding'); } } if (i.shut) p('shutdown'); return o;
}
function lispText(r, add) {
  const l = r.lisp, xtr = l.ms.length > 0, ls = (SITES[r.site] || { locset: 'rloc_transit' }).locset, bn = has(r, 'border'); add('router lisp');
  if (xtr) add(' locator-table default', ...(bn ? [' locator-set DEFAULT_ETR_LOCATOR', `  IPv4-interface Loopback0 priority ${l.dpri} weight 10`, '  exit-locator-set', ' !'] : []), ` locator-set ${ls}`, `  IPv4-interface Loopback0 priority ${l.pri} weight 10`, '  exit-locator-set', ' !', ` locator default-set ${ls}`);
  const msl = (m, s) => [`${s}etr map-server ${m.ip} key ${m.key}`, `${s}etr map-server ${m.ip} proxy-reply`];
  for (const f of ['ipv4', 'ipv6', 'ethernet']) { add(` service ${f}`); if (f !== 'ethernet') add('  encapsulation vxlan'); if (xtr) add(...l.mr.filter(m => f !== 'ethernet' || m !== TC_LO).map(m => `  itr map-resolver ${m}`), ...l.ms.flatMap(m => m.ip === TC_LO && f === 'ethernet' ? [] : msl(m, '  ')), '  etr', ...(l.sgt ? ['  sgt'] : []), ...(l.proxy && f !== 'ethernet' ? ['  proxy-etr'] : []), ...(f === 'ipv4' ? [`  proxy-itr ${loOf(r)}`] : [])); if (l.site) add('  map-server', '  map-resolver'); add(`  exit-service-${f}`, ' !'); }
  for (const [n, x] of Object.entries(l.iid)) {
    const own = x.ms ? [`   itr map-resolver ${x.ms.ip}`, ...msl(x.ms, '   ')] : [];
    add(` instance-id ${n}`, '  remote-rloc-probe on-route-change'); for (const [d, p] of Object.entries(x.dyn || {})) add(`  dynamic-eid ${d}`, ...(p ? [`   database-mapping ${p} locator-set ${ls}`] : []), '   exit-dynamic-eid', '  !');
    if (x.svc === 'l3') for (const [f, on, six] of [['ipv4', x.v4, false], ['ipv6', x.v6, true]]) if (on) add(`  service ${f}`, `   eid-table vrf ${x.table}`, ...own, ...(x.det && !six ? ['   database-mapping 0.0.0.0/0 locator-set DEFAULT_ETR_LOCATOR default-etr local'] : []), ...(x.db || []).filter(p => is6(p) === six).map(p => `   database-mapping ${p} locator-set ${ls} proxy`), `   exit-service-${f}`, '  !');
    if (x.svc === 'l2') add('  service ethernet', ...(x.table ? [`   eid-table vlan ${x.table}`] : []), ...own, ...(x.bum ? [`   broadcast-underlay ${x.bum}`] : []), ...(x.arp ? ['   flood arp-nd'] : []), ...(x.uu ? ['   flood unknown-unicast'] : []), ...(x.mac ? [`   database-mapping mac locator-set ${ls}`] : []), '   exit-service-ethernet', '  !'); add('  exit-instance-id', ' !');
  }
  if (l.site) add(` site ${l.site.name}`, '  description map-server configured from Cisco DNA-Center', `  authentication-key ${l.site.key}`, ...l.site.recs.map(x => `  eid-record instance-id ${x.iid} ${x.pfx}${x.pfx === 'any-mac' ? '' : ' accept-more-specifics'}`), '  exit-site', ' !');
  add(' ipv4 source-locator Loopback0', ' exit-router-lisp', '!');
}
function bgpText(r, add) {
  const b = r.bgp; add(`router bgp ${b.as}`, ' bgp router-id interface Loopback0', ' bgp log-neighbor-changes');
  for (const [v, A] of Object.entries(b.af)) { add(' !', ` address-family ipv4 vrf ${v}`); if (has(r, 'border')) add('  redistribute lisp metric 10', ...poolAgg(r, v)); if (v === 'SHARED') add('  redistribute connected'); if (r.wan) add('  redistribute omp'); for (const [ip, x] of Object.entries(A.nbr)) { add(`  neighbor ${ip} remote-as ${x.as}`); if (x.shut) add(`  neighbor ${ip} shutdown`); if (x.act) add(`  neighbor ${ip} activate`); if (x.dflt) add(`  neighbor ${ip} default-originate`); if (x.out) add(`  neighbor ${ip} route-map ${x.out} out`); } add(' exit-address-family'); } add('!');
}
const poolAgg = (r, v) => ((r.agg || {})[v] || []).map(p => { const [n, l] = p.split('/'); return `  aggregate-address ${n} ${n2ip(len2mask(+l))} summary-only`; });
const saved = r => !r.pnp && !r.dead && r.startup === runText(r);

// ================================================================ 8. contrôleur : découverte, LAN Automation, gestes de la console
// Ce que la découverte vérifie, dans l'ordre : joignable, SNMP, CLI (SSH), NETCONF
function probe(L, n) {
  const r = L.R[n], g = r.mgmt || {}, d = DEVS[n], gate = dev(L, 'border').find(b => b.site === d.site) || L.R['BN-01']; if (r.dead) return { icmp: false, snmp: false, cli: false, netconf: false, st: 'Unreachable' };
  const icmp = r.pnp ? false : !r.isis || !gate || gate === r ? true : reach(L, gate.name, n).ok, cli = icmp && g.user === CRED.user && g.secret === CRED.secret && !!g.key && !!g.vty && !!g.ssh, snmp = icmp && g.snmp === CRED.snmp, netconf = cli && !!g.netconf;
  return { icmp, snmp, cli, netconf, st: !icmp ? 'Unreachable' : cli && snmp ? netconf ? 'Managed' : 'Managed (NETCONF)' : 'Partial Collection Failure' };
}
/* LAN Automation. L.la = { st: 'run'|'stop', seed, ifs, pool, len, mc, depth, t (ms), found: [{ n, st, by, hop }] } */
const freeIf = i => !i || (!i.ip && !!i.mode && i.mode !== 'trunk');
const laIssues = (L, seed, ifs, len) => { const r = L.R[seed], o = []; if (!r || r.pnp) return ['seed']; if (r.mtu < 9100) o.push('mtu'); if (ifs.some(i => !freeIf(r.ifs[i]))) o.push('l3'); if (!ifs.length) o.push('noif'); if (len > 25) o.push('pool'); return o; };
function laFind(L) {
  const la = L.la, out = [], seen = new Set([la.seed]), seed = L.R[la.seed]; let front = [[la.seed, la.ifs]];
  for (let k = 1; k <= la.depth; k++) { const next = []; for (const [n, ifs] of front) for (const l of LINKS) { const me = l.a === n ? 'a' : l.b === n ? 'b' : null; if (!me) continue; const o = me === 'a' ? l.b : l.a, mine = me === 'a' ? l.ai : l.bi, R = L.R[o]; if (!R || R.dead || seen.has(o) || (ifs && !ifs.includes(mine))) continue; const p = L.R[n].ifs[mine]; if (n === la.seed && (!freeIf(p) || (p && p.shut))) continue; if (!R.pnp) continue; seen.add(o); out.push({ n: o, by: n, hop: k, st: seed.mtu < 9100 ? 'Error' : 'Discovered' }); if (seed.mtu >= 9100) next.push([o, null]); } front = next; }
  return out;
}
const task = (L, t, d) => { L.tasks.unshift({ t, d, at: Date.now() }); if (L.tasks.length > 40) L.tasks.pop(); };
const save = (L, ...n) => n.forEach(x => { if (L.R[x] && !L.R[x].dead) L.R[x].startup = runText(L.R[x]); }), sync = L => { compute(L); };
const edges = (L, site) => dev(L, 'edge').filter(r => r.site === site && r.lisp);
const act = {
  discover(L, names) { for (const n of names) { L.inv[n] = probe(L, n).st; if (L.inv[n] === 'Unreachable') delete L.inv[n]; } task(L, 'Discovery', names.join(', ')); sync(L); },
  laStart(L, o) { L.la = { st: 'run', t: 0, found: [], prefix: 'EN-S', mc: true, depth: 2, len: 24, pool: '10.255.2.0', ...o }; const r = L.R[L.la.seed], base = ip2n(L.la.pool); r.vlans[1] ||= 'default'; r.dhcp = { net: n2ip(base + 64), len: 26, gw: n2ip(base + 65) }; r.ifs.Vl1 = mkIf('Vl1', { ip: r.dhcp.gw, len: 26, isis: true, desc: 'LAN Automation' }); task(L, 'LAN Automation : Start', 'Seed ' + L.la.seed); sync(L); },
  laStep(L, ms) { const la = L.la; if (!la || la.st !== 'run') return false; la.t += ms; const f = laFind(L), all = JSON.stringify(la.found); la.found = f.filter(x => la.t >= x.hop * 4000).map(x => ({ ...x, st: x.st === 'Error' ? 'Error' : la.t >= x.hop * 4000 + 5000 ? 'Completed' : 'In Progress' })); return JSON.stringify(la.found) !== all; },
  laStop(L) {
    const la = L.la, seed = L.R[la.seed], got = la.found.filter(x => x.st === 'Completed').map(x => x.n); la.st = 'stop'; seed.dhcp = null; delete seed.ifs.Vl1; delete seed.vlans[1]; for (const n of got) L.R[n].pnp = false;
    for (const n of got) { const r = L.R[n]; B.underlay(L, r, la.mc); B.mgmt(r); r.roles = []; L.inv[n] = 'Managed'; }
    for (const l of LINKS) for (const [me, i, ip, o] of [[l.a, l.ai, l.aip, l.b], [l.b, l.bi, l.bip, l.a]]) if (me === la.seed && got.includes(o)) seed.ifs[i] = mkIf(i, { ip, len: 31, isis: true, p2p: true, pim: la.mc ? 'sparse' : null, desc: 'Fabric Physical Link' });
    sync(L); save(L, la.seed, ...got); task(L, 'LAN Automation : Stop', got.length ? got.join(', ') + ' ajoutés à l\'inventaire' : 'Aucun équipement'); sync(L);
  },
  roles(L, n, roles) { const r = L.R[n]; r.mtu = 9100; if (roles.includes('cp')) B.cp(L, r); if (roles.includes('border')) B.border(L, r); if (roles.includes('edge')) { B.edge(L, r); for (const v of L.site[r.site].flood) B.flood(r, POOLS[v]); if (L.site[r.site].anch.length) B.anchor(L, r, POOLS[GUEST]); } save(L, n); task(L, `Ajouter ${n} à la fabric « ${SITES[r.site].name} »`, 'Rôles : ' + roles.map(x => ROLE[x]).join(', ')); sync(L); },
  port(L, n, p, o) { const i = L.R[n].ifs[p] ||= mkIf(p), t = L.site[L.R[n].site].timeout; Object.assign(i, { mode: 'access', vlan: o.vlan, auth: o.auth, sgt: o.sgt || null, acl: o.auth === 'Low Impact' ? 'IPV4_PRE_AUTH_ACL' : null, shut: false, tx: Math.max(1, Math.round(t / 3)), mr: 3 }); save(L, n); task(L, `Port Assignment : ${n} ${p}`, `VLAN ${o.vlan}, ${o.auth}${o.sgt ? ', SGT ' + o.sgt : ''}`); sync(L); },
  // Modèle d'authentification du site : méthode essayée d'abord, délai avant MAB ; écrit sur tous les edge nodes ; un port déjà affecté garde son propre modèle
  template(L, site, k, o) { const s = L.site[site]; if (o.auth) { s.auth = o.auth; for (const r of edges(L, site)) for (const i of Object.values(r.ifs)) if (i.mode === 'access' && i.vlan === 1) { i.auth = o.auth; i.acl = o.auth === 'Low Impact' ? 'IPV4_PRE_AUTH_ACL' : null; } } if (o.order && s.tpl[k]) s.tpl[k].order = o.order; if (o.timeout) s.timeout = +o.timeout; for (const r of edges(L, site)) { if (r.tpl[k] && o.order) r.tpl[k].order = o.order; if (o.timeout) for (const i of Object.values(r.ifs)) if (i.mode === 'access') { i.tx = Math.max(1, Math.round(+o.timeout / 3)); i.mr = 3; } save(L, r.name); } task(L, `Authentication Template : ${k}`, SITES[site].name); sync(L); },
  gateway(L, vlan) { const p = POOLS[vlan], s = L.site[p.site]; if (!s.pools.includes(vlan)) s.pools.push(vlan); for (const r of edges(L, p.site)) { B.pool(r, p); save(L, r.name); } const cp = L.R[SITES[p.site].cp]; if (cp && cp.lisp) { B.rec(cp, p); save(L, cp.name); } for (const b of dev(L, 'border')) if (b.site === p.site) { B.agg(L, b); save(L, b.name); } task(L, `Anycast Gateway : ${p.vname}`, `${pfxOf(p)}, VLAN ${p.vlan}, ${p.vn}`); sync(L); },
  priority(L, n, v) { const l = L.R[n].lisp; l.pri = l.dpri = v; save(L, n); task(L, `Border Priority : ${n}`, String(v)); sync(L); },
  prepend(L, n, k) { const r = L.R[n]; if (k) r.rmaps.PREPEND = { prep: k }; else delete r.rmaps.PREPEND; for (const A of Object.values(r.bgp.af)) for (const x of Object.values(A.nbr)) if (x.as === FAS) x.out = k ? 'PREPEND' : null; save(L, n); task(L, `Prepend AS : ${n}`, String(k)); sync(L); },
  l2h(L, o) { B.l2h(L, L.R['BN-03'], POOLS[o.pool], o.vlan, o.ifn); L.site.siege.flood = [...new Set([...L.site.siege.flood, o.pool])]; save(L, 'BN-03', ...edges(L, 'siege').map(r => r.name)); task(L, 'Layer 2 Handoff : BN-03', `${POOLS[o.pool].vname}, External VLAN ${o.vlan}`); sync(L); },
  transit(L, n) { B.transit(L, L.R[n]); save(L, n); task(L, 'SD-Access transit', n + ' relié à TC-01'); sync(L); },
  wan(L, n, tag) { B.toWan(L.R[n], tag); save(L, n); task(L, 'IP-Based transit : SD-WAN', n + ' relié à ' + WLINKS.find(l => l.b === n).w); sync(L); },
  anchor(L, sites) { const p = POOLS[GUEST]; if (!L.site.siege.pools.includes(GUEST)) act.gateway(L, GUEST); for (const s of sites) { if (!L.site[s].anch.includes('GUEST_VN')) L.site[s].anch.push('GUEST_VN'); for (const r of edges(L, s)) { B.anchor(L, r, p); save(L, r.name); } } task(L, 'Anchored Virtual Network : GUEST_VN', 'Ancré au siège, présent à : ' + sites.map(s => SITES[s].name).join(', ')); sync(L); },
  // Remplacement à l'identique : même modèle, équipement vierge ; la dernière configuration archivée revient, pas les retouches faites depuis
  rmaMark(L, n) { L.rma[n] = { st: 'marked' }; task(L, 'Mark for Replacement', n); },
  rmaCheck(L, n, sn) { const r = L.R[n], s = L.spares.find(x => x.sn === sn); return !L.rma[n] ? 'mark' : !s ? 'none' : s.pid !== r.pid ? 'pid' : s.used ? 'used' : ''; },
  rma(L, n, sn) {
    const e = act.rmaCheck(L, n, sn); if (e) return e; const r = L.R[n]; r.dead = false; r.sn = sn; r.cts.old = null; const lost = ((L.spec.lost || {})[n]) || {}; for (const [p, o] of Object.entries(lost)) B.port(r, p, { vlan: 1, auth: L.site[r.site].auth, ...o });
    L.spares = L.spares.filter(x => x.sn !== sn); L.rma[n] = { st: 'done', sn }; for (const k of Object.keys(L.st.t)) if (k.includes('|' + n + '|')) delete L.st.t[k]; save(L, n); task(L, `Replace Device : ${n}`, 'Nouveau numéro de série ' + sn); sync(L); return '';
  },
  draft(L, s, d, c) { const p = L.polDraft ||= clone(L.pol); if (c === 'Default') delete p[s + '>' + d]; else p[s + '>' + d] = c; },
  // Déployer la matrice : ISE prévient chaque nœud par CoA ; celui qui ne l'écoute pas garde l'ancienne case
  deployPolicy(L) {
    if (L.polDraft) { const old = L.pol, ch = [...new Set([...Object.keys(old), ...Object.keys(L.polDraft)])].filter(k => old[k] !== L.polDraft[k]); L.pol = L.polDraft; L.polDraft = null; for (const r of Object.values(L.R)) if (r.cts && r.cts.on && !r.dead) { if (coaOk(L, r)) r.cts.old = null; else { r.cts.old ||= {}; for (const k of ch) if (!(k in r.cts.old)) r.cts.old[k] = old[k] || null; } } }
    task(L, 'Déployer la politique de groupe', 'Matrice transmise à ISE, puis aux nœuds'); sync(L);
  },
  monitor(L, k, on) { if (on) L.mon[k] = true; else delete L.mon[k]; task(L, `Monitor Mode ${on ? 'ON' : 'OFF'}`, k.replace('>', ' vers ')); sync(L); },
};
const tick = (L, ms) => { const n = act.laStep(L, ms); if (n) compute(L); return n; };
// ---------------------------------------------------------------- santé de la fabric (console et diagnostic)
function health(L) {
  const C = L.c, iss = [], nodes = [], add = (id, p, r, t, d) => iss.push({ id, p, r, t, d });
  for (const r of Object.values(L.R)) {
    if (r.kind === 'host' || r.pnp || has(r, 'fusion') || has(r, 'legacy') || has(r, 'wan')) continue; let s = 10; const low = v => { s = Math.min(s, v); }; if (r.dead) { nodes.push({ r: r.name, s: 1 }); add('dead-' + r.name, 1, r.name, `${r.name} est injoignable`, 'Plus aucune réponse, et tous ses voisins l\'ont perdu.'); continue; }
    if (r.isis) for (const l of LINKS) if (l.a === r.name || l.b === r.name) { const o = l.a === r.name ? l.b : l.a; if (L.R[o] && !L.R[o].pnp && !hop(L, r.name, o)) { low(C.adj[r.name].length ? 5 : 1); if (l.b === r.name && !L.R[l.a].dead) add(`isis-${l.a}-${l.b}`, 1, r.name, `Adjacence IS-IS absente entre ${l.a} et ${l.b}`, 'Le voisinage de l\'underlay est tombé sur ce lien.'); } }
    if (r.isis && r.mtu < 9100) { low(5); add('mtu-' + r.name, 2, r.name, `MTU système de ${r.name} inférieur à la valeur de la fabric`, `MTU relevé : ${r.mtu} octets, valeur attendue : 9100.`); }
    if (has(r, 'edge') && !radOk(L, r)) { low(3); add('aaa-' + r.name, 1, r.name, `Serveur AAA sans réponse, vu de ${r.name}`, 'Les ports appliquent leur accès de secours.'); }
    for (const [ip, x] of Object.entries(C.sess[r.name] || {})) if (!x.up) { low(x.tc ? 4 : 1); add(`lisp-${r.name}-${ip}`, 1, r.name, `Session LISP de ${r.name} vers ${ip} inactive`, x.tc ? 'Ce border node ne participe plus au transit SD-Access.' : x.anch ? 'Le réseau virtuel ancré ne fonctionne plus sur ce nœud.' : 'Le nœud ne peut ni enregistrer ses équipements, ni résoudre une destination.'); }
    if (has(r, 'border')) for (const [af, l] of Object.entries(C.bgp[r.name] || {})) for (const n of l) if (!n.up) { low(4); add(`bgp-${r.name}-${af}-${n.ip}`, 1, r.name, `Session BGP de ${r.name} vers ${n.ip} inactive`, `Réseau virtuel ${af}.`); }
    if ((C.rej[r.name] || []).length) { low(5); add('rej-' + r.name, 2, r.name, `Enregistrements LISP refusés pour ${r.name}`, `Instances concernées : ${[...new Set(C.rej[r.name].map(e => e.iid))].join(', ')}.`); }
    if (r.roles.length) nodes.push({ r: r.name, s });
  }
  for (const h of Object.values(L.H)) { const s = (C.at[h.id] || {}).ses; if (s && s.st === 'Unauthorized') add('auth-' + h.id, 3, h.at, `Client ${h.id} non authentifié sur ${h.at} ${h.port}`, WHY[s.why] || ''); }
  return { nodes, iss: iss.sort((a, b) => a.p - b.p) };
}
// ---------------------------------------------------------------- assistants des objectifs
const api = {
  R: (L, n) => L.R[n], adj: (L, a, b) => !!hop(L, a, b), reach, sess: (L, n) => !!upCp(L, L.R[n]), tsess: (L, n) => !!upTc(L, L.R[n]), saved: (L, ...n) => n.every(x => saved(L.R[x])), probe,
  reg: (L, h, by) => { const x = L.H[h], e = x.ip + '/32'; return !!x.ip && L.c.reg.some(z => z.h === h && z.eid === e && (!by || z.by === by)); }, reg6: (L, h) => L.c.reg.some(z => z.h === h && is6(z.eid)),
  ses: (L, h) => (L.c.at[h] || {}).ses || {}, at: (L, h) => L.c.at[h], ok: (L, a, b, size) => flow(L, a, b, { size }).ok, ok6: (L, a, b, size) => { const d = L.H[b] ? L.H[b].ip6 : EXT6[b] || b; return !!d && flow(L, a, d, { size }).ok; },
  tcp: (L, a, b, d, p = 'tcp') => flow(L, a, b, { app: { p, d } }).ok, why: (L, a, b, o) => flow(L, a, b, typeof o === 'number' ? { size: o } : o || {}).why || null, flow,
  okAll: (L, a, b) => { const x = L.c.at[a]; if (!x.ok) return false; const n = exits(L, x.r, x.iid).length; return n > 0 && [...Array(n).keys()].every(k => flow(L, a, b, { pick: k }).ok); }, // toutes les sorties, pas seulement celle du hasard
  exits: (L, h) => { const x = L.c.at[h]; return x.ok ? exits(L, x.r, x.iid) : []; }, back: (L, vrf, site) => (backVia(L, vrf, site) || {}).n || null, bgp: (L, n, vrf) => { const l = (L.c.bgp[n] || {})[vrf] || []; return l.length > 0 && l.every(x => x.up); }, dflt,
  flood, asm, rate: (L, n, ifn) => L.c.load[n + '|' + ifn] || 0, sgtOf: (L, h) => sgtOf(L, L.H[h]), pol: (L, r, s, d) => polAt(L, L.R[r], s, d), radOk: (L, n) => radOk(L, L.R[n]), whatIf,
  saw: (L, re, r) => L.ev.some(e => (!r || e.r === r) && re.test(e.cmd || '')), ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))), act, compute, clone,
};
Object.assign(NS, { ip2n, n2ip, len2mask, bits, netOf, netStr, inNet, exp6, norm6, net6, is6, two, pad, lpad, clone, stamp, age, hash, normIf, longIf, mkIf, mkTpl, FAS, WAS, TKEY, TC_LO, ISE, RKEY, SITES, VNS, POOLS, poolsOf, pfxOf, pfx6, SGT, DEVS, ROLE, LINKS, L2LINK, WLINKS, wVlan, HOSTS, EXT, EXT6, HAND, CRED, CONTRACTS, FW, POL, TPL, PMAP, GUEST, allow, B, rdOf, has, loOf, dev, byLo, owns, createLab, snapshot, restore, copy, whatIf, compute, upIf, path, hop, reach, pimAdj, nearRp, rpNodes, msdpUp, asm, radOk, coaOk, sessionOf, attach, sgtOf, iseGroup, dflt, backVia, prepOf, upCp, upTc, cpFor, homeOf, knows, find, exits, contract, polAt, FAIL, WHY, flood, fwEval, wanUp, flow, runText, sortIfs, saved, probe, laIssues, laFind, freeIf, act, tick, task, save, edges, health, say, members, netId, api });
})(typeof window !== 'undefined' ? window : globalThis);

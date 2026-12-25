/* Uptime — cours SD-Access, niveau CCIE (2.1.a, 2.1.b, 2.1.c) : modèle pur (sans DOM) d'une fabric à plusieurs sites.
   Espace de noms : G.CSD. Rien ici ne dépend d'une mission précise : createLab(spec) accepte n'importe quelle définition.

   Plan du fichier
     1. outils (adresses IPv4 et IPv6, texte, temps)            5. calcul de l'état : compute() remplit L.c
     2. le plan d'Aurora : sites, équipements, liens, réseaux    6. trajets : flow() (unicast), mflow() (multicast), flood() (couche 2)
     3. constructeurs de configuration (B.underlay, B.edge…)     7. texte de configuration : runText()
     4. createLab, snapshot, restore                             8. contrôleur : découverte, LAN Automation, gestes « act »

   Un équipement ne garde que sa CONFIGURATION (L.R[nom]). Adjacences, sessions, registre, arbres et débits sont toujours recalculés.
   L'interpréteur IOS XE vit dans engine.js, la console de type contrôleur dans console.js. */
(function (G) {
'use strict';
const NS = G.CSD = G.CSD || {};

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
const FAS = 65020, TKEY = 'uci-Transit-26', TC_LO = '10.255.9.1', GRP = { corp: '239.10.7.1', ssm: '232.10.7.1' };
const SITES = {
  siege: { id: 'siege', name: 'Siège', key: 'uci-Siege-26', as: 65010, locset: 'rloc_siege', rp: '10.255.1.250', bum: '239.0.17.1', cp: 'CP-01', mrp: '10.40.255.1' },
  stade: { id: 'stade', name: 'Stade', key: 'uci-Stade-26', as: 65011, locset: 'rloc_stade', rp: '10.255.2.250', bum: '239.0.17.1', cp: 'BN-S1', mrp: '10.42.255.1' },
  boutique: { id: 'boutique', name: 'Boutique', key: 'uci-Boutique-26', as: 65012, locset: 'rloc_boutique', rp: '10.255.3.250', bum: '239.0.17.1', cp: 'FB-01', mrp: '10.43.255.1' },
};
const VNS = { INFRA_VN: { iid: 4097, vrf: null }, CORP_VN: { iid: 4099, vrf: 'CORP_VN' }, IOT_VN: { iid: 4100, vrf: 'IOT_VN' } };
const mkPool = (vlan, name, site, vn, n, l2, mac, sgt) => ({ vlan, name, site, vn, gw: `10.${n}.1`, len: 24, gw6: vn === 'INFRA_VN' ? null : `2001:DB8:${n.replace('.', ':')}::1`, l2, mac: '0000.0c9f.' + mac, sgt, dyn: `10_${n.replace('.', '_')}_0-${vn}` });
const POOLS = Object.fromEntries([
  mkPool(1021, 'Collaborateurs', 'siege', 'CORP_VN', '40.21', 8188, 'f45d', 10), mkPool(1022, 'Objets', 'siege', 'IOT_VN', '40.22', 8189, 'f45e', 30), mkPool(1023, 'Infrastructure', 'siege', 'INFRA_VN', '40.23', 8190, 'f45f', 2),
  mkPool(2021, 'Stade-Collaborateurs', 'stade', 'CORP_VN', '42.21', 8191, 'f460', 10), mkPool(2022, 'Stade-Objets', 'stade', 'IOT_VN', '42.22', 8192, 'f461', 30), mkPool(2023, 'Stade-Infrastructure', 'stade', 'INFRA_VN', '42.23', 8193, 'f462', 2),
  mkPool(3021, 'Boutique-Vente', 'boutique', 'CORP_VN', '43.21', 8194, 'f463', 10), mkPool(3022, 'Boutique-Objets', 'boutique', 'IOT_VN', '43.22', 8195, 'f464', 30),
].map(p => [p.vlan, p]));
const poolsOf = site => Object.values(POOLS).filter(p => p.site === site);
const SGT = { 0: 'Unknown', 2: 'TrustSec_Devices', 10: 'Collaborateurs', 30: 'Capteurs', 40: 'Gestion_IoT', 8000: 'Extended_Node_Uplink' };
const DEVS = { // site, rôles, RLOC (Loopback0), matériel ; n : rang du border node dans le plan des handoffs ; x : nœud étendu
  'CP-01': { site: 'siege', roles: ['cp'], lo: '10.255.1.1', pid: 'C9500-24Y4C' },
  'BN-01': { site: 'siege', roles: ['border'], lo: '10.255.1.11', pid: 'C9500-24Y4C', n: 1, rp: true }, 'BN-02': { site: 'siege', roles: ['border'], lo: '10.255.1.12', pid: 'C9500-24Y4C', n: 2, rp: true },
  'IN-01': { site: 'siege', roles: ['inter'], lo: '10.255.1.31', pid: 'C9500-24Y4C' },
  'EN-01': { site: 'siege', roles: ['edge'], lo: '10.255.1.21', pid: 'C9300-48UXM' }, 'EN-02': { site: 'siege', roles: ['edge'], lo: '10.255.1.22', pid: 'C9300-48UXM' },
  'EN-03': { site: 'siege', roles: ['edge'], lo: '10.255.1.23', pid: 'C9300-48UXM' }, 'EN-04': { site: 'siege', roles: ['edge'], lo: '10.255.1.24', pid: 'C9300-48UXM' },
  'XN-01': { site: 'siege', roles: ['ext'], mgmt: '10.40.23.51', pid: 'IE-3300-8T2S', x: 'classic' }, 'PN-01': { site: 'siege', roles: ['ext'], mgmt: '10.40.23.52', pid: 'IE-3400-8T2S', x: 'policy' },
  'BN-S1': { site: 'stade', roles: ['cp', 'border'], lo: '10.255.2.1', pid: 'C9500-24Y4C', n: 3, rp: true },
  'EN-S1': { site: 'stade', roles: ['edge'], lo: '10.255.2.21', pid: 'C9300-48UXM' }, 'EN-S2': { site: 'stade', roles: ['edge'], lo: '10.255.2.22', pid: 'C9300-48UXM' }, 'EN-S3': { site: 'stade', roles: ['edge'], lo: '10.255.2.23', pid: 'C9300-24UX' },
  'FB-01': { site: 'boutique', roles: ['cp', 'border', 'edge'], lo: '10.255.3.1', pid: 'C9300-48UXM', n: 4, rp: true },
  'TC-01': { site: 'transit', roles: ['tc'], lo: TC_LO, pid: 'C9500-24Y4C' }, 'MET-01': { site: 'transit', roles: ['metro'], lo: '10.255.9.9', pid: 'C9500-24Y4C' },
  'FUS-01': { site: 'dc', roles: ['fusion'], lo: '10.255.250.1', pid: 'C9500-24Y4C' },
};
const ROLE = { cp: 'Control plane node', border: 'Border node', edge: 'Edge node', inter: 'Intermediate node', ext: 'Extended node', tc: 'Transit control plane node', metro: 'Routeur métropolitain', fusion: 'Routeur de fusion' };
// Liens de l'underlay : [A, interface, B, interface] ; le lien n° i utilise 10.255.10.(2i)/31, adresse paire du côté A
const LINKS = [
  ['IN-01', 'Te1/0/1', 'BN-01', 'Te1/1/1'], ['IN-01', 'Te1/0/2', 'BN-02', 'Te1/1/1'], ['IN-01', 'Te1/0/3', 'CP-01', 'Te1/1/1'],
  ['IN-01', 'Te1/0/4', 'EN-01', 'Te1/1/1'], ['IN-01', 'Te1/0/5', 'EN-02', 'Te1/1/1'], ['IN-01', 'Te1/0/6', 'EN-03', 'Te1/1/1'], ['IN-01', 'Te1/0/7', 'EN-04', 'Te1/1/1'],
  ['BN-S1', 'Te1/0/1', 'EN-S1', 'Te1/1/1'], ['BN-S1', 'Te1/0/2', 'EN-S2', 'Te1/1/1'], ['EN-S2', 'Te1/1/2', 'EN-S3', 'Te1/1/1'],
  ['MET-01', 'Te1/0/1', 'BN-01', 'Te1/1/8'], ['MET-01', 'Te1/0/2', 'BN-02', 'Te1/1/8'], ['MET-01', 'Te1/0/3', 'BN-S1', 'Te1/1/8'], ['MET-01', 'Te1/0/4', 'FB-01', 'Te1/1/8'], ['MET-01', 'Te1/0/5', 'TC-01', 'Te1/1/1'],
].map((l, i) => ({ a: l[0], ai: l[1], b: l[2], bi: l[3], aip: n2ip(ip2n('10.255.10.0') + 2 * i), bip: n2ip(ip2n('10.255.10.0') + 2 * i + 1) }));
// Liens entre un edge node et un nœud étendu (toujours dans un port-channel, même à un seul lien)
const XLINKS = [{ x: 'XN-01', xi: 'Gi1/1', e: 'EN-03', ei: 'Gi1/0/21', po: 1 }, { x: 'PN-01', xi: 'Gi1/1', e: 'EN-02', ei: 'Gi1/0/22', po: 2 }];
const host = (ip, mac, at, port, vlan, sgt, user, label, more = {}) => ({ ip, ip6: vlan % 1000 === 23 ? null : `2001:DB8:${ip.split('.')[1]}:${ip.split('.')[2]}::${ip.split('.')[3]}`, mac, at, port, vlan, sgt, user, label, ...more });
const HOSTS = {
  'PC-LEA': host('10.40.21.51', '3c52.821a.0051', 'EN-01', 'Gi1/0/5', 1021, 10, 'lea', 'Poste de Léa'),
  'PC-THOMAS': host('10.40.21.62', '3c52.821a.0062', 'EN-02', 'Gi1/0/7', 1021, 10, 'thomas', 'Poste de Thomas'),
  'PC-HUGO': host('10.40.21.73', '3c52.821a.0073', 'EN-03', 'Gi1/0/9', 1021, 10, 'hugo', 'Poste de Hugo'),
  'PC-NEUF': host('10.40.21.84', '3c52.821a.0084', 'EN-04', 'Gi1/0/5', 1021, 10, 'accueil', 'Poste de l\'accueil, nouveau hall'),
  'NVR-01': host('10.40.22.20', '0011.32c4.0020', 'EN-01', 'Gi1/0/30', 1022, 40, 'nvr', 'Enregistreur vidéo'),
  'GTB-01': host('10.40.22.25', '0011.32c4.0025', 'EN-02', 'Gi1/0/30', 1022, 40, 'gtb', 'Serveur de gestion technique du bâtiment'),
  'PORTIQUE': host('10.40.22.90', '00a0.fb11.0090', 'EN-03', 'Gi1/0/14', 1022, 30, 'portique', 'Contrôleur du portique, muet tant qu\'on ne lui parle pas', { silent: true }),
  'CAM-07': host('10.40.22.71', 'accc.8e07.0071', 'EN-03', 'Gi1/0/12', 1022, 30, 'cam', 'Caméra du hall'),
  'MUR-01': host('10.40.22.101', '00e0.4c68.0101', 'EN-01', 'Gi1/0/31', 1022, 40, 'ecran', 'Mur d\'écrans du hall'),
  'MUR-02': host('10.40.22.102', '00e0.4c68.0102', 'EN-02', 'Gi1/0/31', 1022, 40, 'ecran', 'Mur d\'écrans de l\'étage 2'),
  'MUR-04': host('10.40.22.104', '00e0.4c68.0104', 'EN-04', 'Gi1/0/31', 1022, 40, 'ecran', 'Mur d\'écrans du nouveau hall'),
  'CAM-P1': host('10.40.22.111', 'accc.8e07.0111', 'EN-03', 'Gi1/3', 1022, 30, 'cam', 'Caméra du parking, entrée', { ext: 'XN-01' }),
  'CAM-P2': host('10.40.22.112', 'accc.8e07.0112', 'EN-03', 'Gi1/4', 1022, 30, 'cam', 'Caméra du parking, sortie', { ext: 'XN-01' }),
  'BADGE-1': host('10.40.22.121', '00a0.fb11.0121', 'EN-02', 'Gi1/3', 1022, 30, 'badge', 'Lecteur de badges, atelier', { ext: 'PN-01' }),
  'BADGE-2': host('10.40.22.122', '00a0.fb11.0122', 'EN-02', 'Gi1/4', 1022, 30, 'badge', 'Lecteur de badges, réserve', { ext: 'PN-01' }),
  'PC-STADE': host('10.42.21.51', '3c52.821b.0051', 'EN-S1', 'Gi1/0/5', 2021, 10, 'sofiane', 'Poste de Sofiane, au stade'),
  'PC-GUICHET': host('10.42.21.62', '3c52.821b.0062', 'EN-S2', 'Gi1/0/5', 2021, 10, 'guichet', 'Poste du guichet nord'),
  'CAM-S1': host('10.42.22.71', 'accc.8e08.0071', 'EN-S1', 'Gi1/0/12', 2022, 30, 'cam', 'Caméra de la tribune'),
  'PC-VENTE': host('10.43.21.51', '3c52.821c.0051', 'FB-01', 'Gi1/0/5', 3021, 10, 'vente', 'Poste de vente de la boutique'),
  'CAM-B1': host('10.43.22.71', 'accc.8e09.0071', 'FB-01', 'Gi1/0/12', 3022, 30, 'cam', 'Caméra de la boutique'),
};
const EXT = { 'SRV-AD01': '10.60.10.20', 'SRV-WEB01': '10.60.10.30' }, EXT6 = { 'SRV-WEB01': '2001:DB8:60:10::30' };
const HANDOFF = ['CORP_VN', 'IOT_VN', 'INFRA_VN']; // un VLAN et une session eBGP par réseau virtuel, entre border node et routeur de fusion
const CRED = { user: 'svc-campus', secret: 'Reseau-Fabric-26', snmp: 'AuroraRO-26', domain: 'aurora.local' };

// ================================================================ 3. constructeurs de configuration
const mkIf = (name, o = {}) => ({ name, ip: null, len: null, ip6: null, len6: null, shut: false, desc: '', vrf: null, isis: false, p2p: false, pim: null, igmp: null, mode: null, vlan: 1, allowed: null, mac: null, helper: null, mob: [], chan: null, auth: null, sgt: null, inline: null, transport: false, core: null, ...o });
const has = (r, x) => r.roles.includes(x), loOf = r => r.ifs.Lo0 && !r.ifs.Lo0.shut ? r.ifs.Lo0.ip : null;
const mkLisp = () => ({ ms: [], mr: [], petr: [], iid: {}, site: null, sgt: true, proxy: false });
const mkMc = () => ({ on: false, rp: null, ssm: false, src: null });
const addIid = (r, vn) => { const v = VNS[vn]; if (v.vrf && !r.vrfs.includes(v.vrf)) r.vrfs.push(v.vrf); return r.lisp.iid[v.iid] ||= { svc: 'l3', table: v.vrf || 'default', v4: true, v6: !!v.vrf, dyn: {}, db: [], det: false }; };
const B = {
  // Équipement nu, tel qu'il sort du carton : aucun fichier de démarrage, tout dans le VLAN 1
  blank(name) {
    const d = DEVS[name];
    return { name, host: 'Switch', site: d.site, roles: [], pid: d.pid, mtu: 1500, ifs: {}, vrfs: [], vlans: {}, isis: null, mc: mkMc(), mvrf: {}, msdp: {}, lisp: null, bgp: null, cts: { on: false, vl: [], map: {} }, mgmt: {}, dhcp: null, pnp: true, out: [], log: [], startup: null };
  },
  mgmt(r) { r.mgmt = { domain: CRED.domain, user: CRED.user, secret: CRED.secret, key: true, ssh: true, vty: true, snmp: CRED.snmp, netconf: true }; },
  // Underlay : loopback, liens routés en /31, IS-IS, MTU, et multicast si « mc »
  underlay(L, r, mc = true) {
    const d = DEVS[r.name]; r.pnp = false; r.host = r.name; r.mtu = 9100; r.isis = netId(d.lo);
    r.ifs.Lo0 = mkIf('Lo0', { ip: d.lo, len: 32, isis: true, desc: 'Fabric Node Router ID' });
    for (const l of LINKS) for (const [me, i, ip, peer] of [[l.a, l.ai, l.aip, l.b], [l.b, l.bi, l.bip, l.a]])
      if (me === r.name && L.R[peer] && !L.R[peer].pnp) r.ifs[i] = mkIf(i, { ip, len: 31, isis: true, p2p: true, desc: 'Fabric Physical Link' });
    if (mc) B.umc(r);
  },
  // Multicast de l'underlay : ASM pour le flooding (rendezvous point anycast sur les border nodes) et SSM pour le multicast natif
  umc(r) {
    const s = SITES[r.site], d = DEVS[r.name]; r.mc = { on: true, rp: s ? s.rp : null, ssm: true, src: 'Lo0' };
    for (const i of Object.values(r.ifs)) if (i.isis) i.pim = 'sparse';
    if (d.rp) r.ifs.Lo60000 = mkIf('Lo60000', { ip: s.rp, len: 32, isis: true, pim: 'sparse', desc: 'Anycast RP' });
    if (d.rp && d.site === 'siege') r.msdp = { [DEVS[r.name === 'BN-01' ? 'BN-02' : 'BN-01'].lo]: 'Lo0' };
  },
  xtr(r) { r.lisp ||= mkLisp(); const s = SITES[r.site], ip = DEVS[s.cp].lo; r.cts.on = true; if (!r.lisp.ms.length) { r.lisp.ms = [{ ip, key: s.key }]; r.lisp.mr = [ip]; } },
  cp(r) {
    r.lisp ||= mkLisp(); const s = SITES[r.site]; if (!has(r, 'cp')) r.roles.unshift('cp');
    r.lisp.site = { name: 'site_uci', key: s.key, recs: [...HANDOFF.filter(v => VNS[v].vrf).map(v => ({ iid: VNS[v].iid, pfx: '0.0.0.0/0' })), ...HANDOFF.filter(v => VNS[v].vrf).map(v => ({ iid: VNS[v].iid, pfx: '::/0' }))] };
    for (const p of poolsOf(r.site)) B.rec(r, p);
  },
  rec(r, p) { // ce que le registre accepte pour un réseau hôte
    for (const x of [{ iid: VNS[p.vn].iid, pfx: netStr(p.gw, p.len) }, ...(p.gw6 ? [{ iid: VNS[p.vn].iid, pfx: net6(p.gw6, 64) }] : []), { iid: p.l2, pfx: 'any-mac' }])
      if (!r.lisp.site.recs.some(y => y.iid === x.iid && y.pfx === x.pfx)) r.lisp.site.recs.push(x);
  },
  border(L, r) {
    const d = DEVS[r.name], s = SITES[r.site]; if (!has(r, 'border')) r.roles.push('border'); B.xtr(r); r.lisp.proxy = true;
    r.bgp = { as: s.as, af: {}, vpn: {} };
    HANDOFF.forEach((vn, k) => {
      const v = VNS[vn], vl = 3000 + d.n * 10 + k + 1, base = ip2n(`10.50.${d.n}.0`) + k * 4; addIid(r, vn).det = !!v.vrf;
      r.vlans[vl] = String(vl); r.ifs['Vl' + vl] = mkIf('Vl' + vl, { ip: n2ip(base + 1), len: 30, vrf: v.vrf, desc: 'vrf interface to External router' });
      r.bgp.af[v.vrf || 'default'] = { nbr: { [n2ip(base + 2)]: { as: FAS, act: true, shut: false, nhs: false } } };
    });
    r.ifs['Te1/0/10'] = mkIf('Te1/0/10', { mode: 'trunk', allowed: [1, 2, 3].map(k => 3000 + d.n * 10 + k), desc: 'Vers FUS-01' });
    if (r.name === 'BN-01' || r.name === 'BN-02') r.ifs['Te1/0/11'] = mkIf('Te1/0/11', { mode: 'trunk', allowed: [3090, 3091], desc: `Vers ${r.name === 'BN-01' ? 'BN-02' : 'BN-01'}` });
  },
  edge(r) {
    if (!has(r, 'edge')) r.roles.push('edge'); B.xtr(r);
    for (const p of ['Gi1/0/5', 'Gi1/0/7', 'Gi1/0/9', 'Gi1/0/12', 'Gi1/0/14', 'Gi1/0/21', 'Gi1/0/22', 'Gi1/0/30', 'Gi1/0/31']) r.ifs[p] ||= mkIf(p, { mode: 'access' });
    for (const p of poolsOf(r.site)) B.pool(r, p);
  },
  // Un réseau hôte sur un edge : VLAN, passerelle anycast, EID dynamiques (IPv4 et IPv6), instance de couche 2
  pool(r, p) {
    const vn = VNS[p.vn], x = addIid(r, p.vn); r.vlans[p.vlan] = p.name; if (!r.cts.vl.includes(p.vlan) && vn.vrf) r.cts.vl.push(p.vlan);
    r.ifs['Vl' + p.vlan] = mkIf('Vl' + p.vlan, { ip: p.gw, len: p.len, ip6: p.gw6, len6: p.gw6 ? 64 : null, vrf: vn.vrf, mac: p.mac, helper: EXT['SRV-AD01'], mob: [p.dyn + '-IPV4', ...(p.gw6 ? [p.dyn + '-IPV6'] : [])], desc: 'Configured from Cisco DNA-Center' });
    x.dyn[p.dyn + '-IPV4'] = netStr(p.gw, p.len); if (p.gw6) x.dyn[p.dyn + '-IPV6'] = net6(p.gw6, 64);
    r.lisp.iid[p.l2] = { svc: 'l2', table: p.vlan, mac: true, bum: null, arp: false, uu: false };
  },
  flood(r, p) { Object.assign(r.lisp.iid[p.l2], { bum: SITES[p.site].bum, arp: true, uu: true }); },
  // Multicast de l'overlay pour un réseau virtuel : mode 'headend' (copies unicast) ou 'native' (SSM dans l'underlay)
  mcast(L, r, vn, mode) {
    const v = VNS[vn], s = SITES[r.site], li = 'LI0.' + v.iid, lo = 'Lo' + v.iid, k = has(r, 'border') ? null : +DEVS[r.name].lo.split('.')[3];
    r.mvrf[vn] = { on: true, rp: s.mrp, ssm: true, src: lo };
    r.ifs[lo] = mkIf(lo, { ip: k ? s.mrp.replace(/\d+$/, k + 10) : s.mrp, len: 32, vrf: vn, pim: 'sparse', desc: k ? 'Source des Register PIM' : 'Anycast RP du reseau virtuel' });
    r.ifs[li] = mkIf(li, { vrf: vn }); B.replication(r, vn, mode);
    for (const p of poolsOf(r.site)) if (p.vn === vn && r.ifs['Vl' + p.vlan]) Object.assign(r.ifs['Vl' + p.vlan], { pim: 'passive', igmp: 3 });
  },
  replication(r, vn, mode) { Object.assign(r.ifs['LI0.' + VNS[vn].iid], mode === 'native' ? { pim: null, transport: true, core: ['232.0.0.1', 1000] } : { pim: 'sparse', transport: false, core: null }); },
  // SD-Access transit : le border node déclare les réseaux de son site au transit control plane node
  transit(r) {
    if (!r.lisp.ms.some(m => m.ip === TC_LO)) { r.lisp.ms.push({ ip: TC_LO, key: TKEY }); r.lisp.mr.push(TC_LO); }
    for (const p of poolsOf(r.site)) { const x = r.lisp.iid[VNS[p.vn].iid]; if (x && VNS[p.vn].vrf) for (const q of [netStr(p.gw, p.len), net6(p.gw6, 64)]) if (!x.db.includes(q)) x.db.push(q); }
  },
  // Plan de contrôle LISP/BGP : sorties statiques sur les edge nodes, iBGP VPNv4 entre control plane node et border nodes
  lispBgp(L, site) {
    const cp = L.R[SITES[site].cp], bns = Object.values(L.R).filter(r => r.site === site && has(r, 'border'));
    for (const r of Object.values(L.R)) if (r.site === site && has(r, 'edge') && r.lisp) r.lisp.petr = bns.map(loOf);
    if (cp && !has(cp, 'border')) { cp.bgp = { as: SITES[site].as, af: {}, vpn: {} }; for (const b of bns) { b.bgp.vpn[loOf(cp)] = { act: true }; cp.bgp.vpn[loOf(b)] = { act: true }; } }
    for (const b of bns) for (const x of Object.values(b.lisp.iid)) x.det = false;
  },
  tc(r) { r.roles = ['tc']; r.lisp = mkLisp(); r.lisp.site = { name: 'site_transit', key: TKEY, recs: Object.values(POOLS).filter(p => VNS[p.vn].vrf).flatMap(p => [{ iid: VNS[p.vn].iid, pfx: netStr(p.gw, p.len) }, { iid: VNS[p.vn].iid, pfx: net6(p.gw6, 64) }]) }; },
  fusion(L, r) {
    r.roles = ['fusion']; r.host = r.name; r.pnp = false; r.mtu = 9100; r.vrfs = ['CORP_VN', 'IOT_VN']; r.bgp = { as: FAS, af: { default: { nbr: {} }, CORP_VN: { nbr: {} }, IOT_VN: { nbr: {} } }, vpn: {} };
    r.ifs.Lo0 = mkIf('Lo0', { ip: DEVS['FUS-01'].lo, len: 32 }); r.ifs['Te1/0/20'] = mkIf('Te1/0/20', { ip: '10.60.10.1', len: 24, ip6: '2001:DB8:60:10::1', len6: 64, desc: 'Services partages' });
    for (const [name, d] of Object.entries(DEVS)) {
      if (!d.n) continue; const on = !!L.R[name];
      r.ifs['Te1/0/' + d.n] = mkIf('Te1/0/' + d.n, { mode: 'trunk', allowed: [1, 2, 3].map(k => 3000 + d.n * 10 + k), desc: 'Vers ' + name, shut: !on });
      if (on) HANDOFF.forEach((vn, k) => { const vl = 3000 + d.n * 10 + k + 1, base = ip2n(`10.50.${d.n}.0`) + k * 4, v = VNS[vn].vrf; r.vlans[vl] = String(vl); r.ifs['Vl' + vl] = mkIf('Vl' + vl, { ip: n2ip(base + 2), len: 30, vrf: v }); r.bgp.af[v || 'default'].nbr[n2ip(base + 1)] = { as: SITES[d.site].as, act: true, shut: false, dflt: true }; });
    }
  },
  // Nœud étendu : commutateur de couche 2 derrière un edge node ; « policy » sait poser et appliquer des SGT
  ext(L, name) {
    const r = L.R[name], l = XLINKS.find(x => x.x === name), e = L.R[l.e], pol = DEVS[name].x === 'policy'; r.roles = ['ext']; r.host = name; r.pnp = false; r.mtu = 1500;
    r.vlans = { 1022: 'Objets', 1023: 'Infrastructure' }; r.ifs.Vl1023 = mkIf('Vl1023', { ip: DEVS[name].mgmt, len: 24, desc: 'Administration (INFRA_VN)' });
    r.ifs[l.xi] = mkIf(l.xi, { mode: 'trunk', chan: { n: 1, mode: 'desirable' }, desc: 'Vers ' + l.e }); r.ifs.Po1 = mkIf('Po1', { mode: 'trunk', inline: pol ? { sgt: 8000, trusted: true } : null });
    for (const p of ['Gi1/3', 'Gi1/4']) r.ifs[p] = mkIf(p, { mode: 'access', vlan: 1022 });
    if (pol) r.cts = { on: true, vl: [1022], map: {} };
    if (!e) return; e.ifs[l.ei] = mkIf(l.ei, { mode: 'trunk', chan: { n: l.po, mode: 'desirable' }, desc: 'Vers ' + name }); e.ifs['Po' + l.po] = mkIf('Po' + l.po, { mode: 'trunk', inline: pol ? { sgt: 8000, trusted: true } : null, desc: pol ? 'Policy extended node' : 'Extended node' });
    if (!pol) e.cts.map[1022] = 30;
  },
};
const netId = lo => { const n = lo.split('.').map(x => x.padStart(3, '0')).join(''); return `49.0000.${n.slice(0, 4)}.${n.slice(4, 8)}.${n.slice(8)}.00`; };

// ================================================================ 4. création d'un laboratoire
/* spec : { id, routers: { nom: {} | { kind: 'host' } }, hosts: [ids], hostOpt?, blank?: [noms], fiabOff?: true, umc?: false,
            cpMode?: { siege: 'bgp' }, flood?: [vlans], mcast?: { vn, mode }, transit?: true, streams?: [{ src, group, mbps, rcv: [ids] }], fault?(L, api) } */
function createLab(spec) {
  const L = { spec, R: {}, H: {}, ev: [], ui: {}, st: { t: {}, was: {}, mc: {}, awake: {} }, pol: { '30>10': 'Deny IP', '10>30': 'Deny IP', '30>30': 'Deny IP', '30>40': 'Permit_Capteurs' }, polDraft: null, polDef: 'Permit IP', tasks: [], inv: {}, site: {}, la: null, streams: clone(spec.streams || []), quiet: true, c: null };
  const names = Object.keys(spec.routers || {}).filter(n => spec.routers[n].kind !== 'host').concat(spec.extra || []), blank = spec.blank || [];
  for (const [id, s] of Object.entries(SITES)) L.site[id] = { cp: (spec.cpMode || {})[id] || 'pubsub', flood: (spec.flood || []).filter(v => POOLS[v].site === s.id), mcast: null, transit: !!spec.transit, added: true };
  for (const n of names) L.R[n] = B.blank(n);
  for (const n of names) if (!blank.includes(n)) { L.R[n].pnp = false; L.R[n].host = n; }
  for (const n of names) {
    const r = L.R[n], d = DEVS[n]; if (blank.includes(n)) continue;
    if (d.roles[0] === 'fusion') { B.fusion(L, r); B.mgmt(r); L.inv[n] = 'Managed'; continue; } if (d.roles[0] === 'ext') { B.mgmt(r); L.inv[n] = 'Managed'; continue; }
    B.underlay(L, r, spec.umc !== false && !(d.site === 'transit')); B.mgmt(r); L.inv[n] = 'Managed';
    if (n === 'FB-01' && spec.fiabOff) continue; r.roles = d.roles.filter(x => ['inter', 'metro'].includes(x));
    if (d.roles.includes('tc')) B.tc(r); if (d.roles.includes('cp')) B.cp(r); if (d.roles.includes('border')) B.border(L, r); if (d.roles.includes('edge')) B.edge(r);
  }
  if (spec.fiabOff) L.site.boutique.added = false;
  for (const n of names) if (DEVS[n].roles[0] === 'ext' && !blank.includes(n)) B.ext(L, n);
  for (const [id, s] of Object.entries(L.site)) if (s.cp === 'bgp') B.lispBgp(L, id);
  for (const v of spec.flood || []) for (const r of members(L, POOLS[v])) B.flood(r, POOLS[v]);
  if (spec.mcast) for (const r of Object.values(L.R)) if (SITES[r.site] && r.lisp && (has(r, 'border') || has(r, 'edge'))) { B.mcast(L, r, spec.mcast.vn, spec.mcast.mode); L.site[r.site].mcast = { vn: spec.mcast.vn, mode: spec.mcast.mode }; }
  if (spec.transit) for (const r of Object.values(L.R)) if (has(r, 'border')) B.transit(r);
  for (const id of spec.hosts || []) {
    const h = L.H[id] = { id, ...clone(HOSTS[id]), ...clone((spec.hostOpt || {})[id] || {}) }, r = L.R[h.ext || h.at];
    if (r && !r.pnp && r.ifs[h.port]) Object.assign(r.ifs[h.port], { vlan: h.vlan, auth: h.vlan % 1000 === 21 && !h.ext ? 'Closed Authentication' : 'No Authentication', desc: h.vlan % 1000 === 21 ? '' : id });
    if ((spec.routers || {})[id]) L.R[id] = { name: id, host: id.toLowerCase(), kind: 'host', roles: ['host'], site: h.vlan < 2000 ? 'siege' : 'stade', h: id, ifs: {}, out: [], log: [] };
  }
  if (spec.fault) spec.fault(L, api);
  for (const r of Object.values(L.R)) if (r.kind !== 'host' && !r.pnp) r.startup = r.startup || runText(r);
  compute(L); const old = Date.now() - (spec.age || 1296000) * 1000; for (const k of Object.keys(L.st.t)) L.st.t[k] = old + (hash(k) % 86400) * 1000;
  L.quiet = false; for (const r of Object.values(L.R)) { r.out.length = 0; r.log.length = 0; } L.ev = [];
  return L;
}
const members = (L, p) => Object.values(L.R).filter(r => r.lisp && r.site === p.site && r.lisp.iid[p.l2]);
// La configuration de démarrage n'est gardée que si elle diffère de la configuration active : une sauvegarde pèse deux fois moins
const packR = R => Object.fromEntries(Object.entries(R).map(([n, r]) => [n, { ...r, out: [], startup: r.startup && r.startup === runText(r) ? '=' : r.startup }]));
const snapshot = L => JSON.stringify({ R: packR(L.R), H: L.H, ev: L.ev.slice(-160), ui: L.ui, st: L.st, pol: L.pol, polDraft: L.polDraft, polDef: L.polDef, tasks: L.tasks, inv: L.inv, site: L.site, la: L.la, streams: L.streams });
function restore(spec, s) { const o = typeof s === 'string' ? JSON.parse(s) : clone(s), L = { spec, quiet: true, c: null, ...o }; for (const r of Object.values(L.R)) { r.out = []; if (r.startup === '=') r.startup = runText(r); } compute(L); L.quiet = false; return L; }
// Bac à sable : la même situation, sans effet sur L (aperçus de la console, objectifs « que se passe-t-il si… »)
function copy(L) { const C = restore(L.spec, snapshot(L)); C.quiet = true; return C; }
function whatIf(L, fn) { const C = copy(L); fn(C); compute(C); return C; }

// ================================================================ 5. calcul de l'état
const dev = (L, role) => Object.values(L.R).filter(r => r.kind !== 'host' && has(r, role));
const byLo = (L, ip) => Object.values(L.R).find(r => r.ifs.Lo0 && r.ifs.Lo0.ip === ip);
const owns = (L, ip, vrf = null) => Object.values(L.R).filter(r => Object.values(r.ifs).some(i => i.ip === ip && !i.shut && (i.vrf || null) === vrf));
const mark = (L, k, on) => { if (on) L.st.t[k] ||= Date.now(); else delete L.st.t[k]; return on; };
function say(L, r, msg) { if (L.quiet) return; const t = stamp() + msg; r.out.push(t); r.log.push(t); if (r.log.length > 60) r.log.shift(); }
function turn(L, r, k, on, up, down) { const w = L.st.was[k]; if (w !== undefined && w !== on) say(L, r, on ? up : down); L.st.was[k] = on; return mark(L, k, on); } // message seulement au changement

const linkOf = (n, ifn) => LINKS.find(l => (l.a === n && l.ai === ifn) || (l.b === n && l.bi === ifn));
const carries = (r, vl) => Object.values(r.ifs).some(i => i.mode === 'trunk' && !i.shut && (!i.allowed || i.allowed.includes(+vl)));
function upIf(L, r, i) {
  if (!i || i.shut) return false; const v = /^Vl(\d+)$/.exec(i.name);
  if (v) return !!r.vlans[v[1]] && (has(r, 'edge') || has(r, 'ext') || carries(r, v[1])) || (v[1] === '1' && !!r.dhcp);
  const l = linkOf(r.name, i.name); if (l) { const p = L.R[l.a === r.name ? l.b : l.a], q = p && (p.pnp ? { shut: false } : p.ifs[l.a === r.name ? l.bi : l.ai]); return !!q && !q.shut; }
  if (/^Po/.test(i.name)) { const x = XLINKS.find(z => (z.x === r.name && i.name === 'Po1') || (z.e === r.name && i.name === 'Po' + z.po)); return !!x && chan(L, x).ok; }
  const x = XLINKS.find(z => (z.x === r.name && z.xi === i.name) || (z.e === r.name && z.ei === i.name));
  if (x && L.R[x.x]) { const p = z => z && !z.shut; return p((L.R[x.x].ifs || {})[x.xi]) && p((L.R[x.e] || { ifs: {} }).ifs[x.ei]); }
  if (i.mode === 'access') return Object.values(L.H).some(h => (h.ext || h.at) === r.name && h.port === i.name);
  return true;
}
// Port-channel vers un nœud étendu : protocole compatible des deux côtés, sinon les ports sont suspendus ou isolés
const PROTO = { desirable: 'PAgP', auto: 'PAgP', active: 'LACP', passive: 'LACP', on: '-' };
function chan(L, x) {
  const X = L.R[x.x], E = L.R[x.e]; if (!X || !E || X.pnp) return { ok: false, why: 'absent' };
  const a = X.ifs[x.xi], b = E.ifs[x.ei], pa = X.ifs.Po1, pb = E.ifs['Po' + x.po];
  if (!a || !b || a.shut || b.shut) return { ok: false, why: 'down' }; if (!a.chan || !b.chan || !pa || !pb || b.chan.n !== x.po) return { ok: false, why: 'nochan' };
  if (PROTO[a.chan.mode] !== PROTO[b.chan.mode]) return { ok: false, why: 'proto' };
  if (!['on', 'desirable', 'active'].some(m => [a.chan.mode, b.chan.mode].includes(m))) return { ok: false, why: 'passive' };
  if (pa.shut || pb.shut) return { ok: false, why: 'down' }; return { ok: true };
}
// ---------------------------------------------------------------- underlay : IS-IS, chemins, MTU
function underlay(L, C) {
  C.adj = {}; for (const n of Object.keys(L.R)) C.adj[n] = [];
  for (const l of LINKS) {
    const A = L.R[l.a], Z = L.R[l.b]; if (!A || !Z || A.pnp || Z.pnp) continue; const a = A.ifs[l.ai], z = Z.ifs[l.bi];
    // Un écart de MTU n'empêche pas l'adjacence : la configuration de référence porte « no isis hello padding »
    const ok = !!(a && z && A.isis && Z.isis && a.isis && z.isis && a.p2p === z.p2p && upIf(L, A, a) && upIf(L, Z, z) && a.ip && z.ip && a.ip !== z.ip && a.len === z.len && netOf(a.ip, a.len) === netOf(z.ip, z.len) && A.isis !== Z.isis);
    turn(L, A, `isis|${l.a}|${l.b}`, ok, `%CLNS-5-ADJCHANGE: ISIS: Adjacency to ${Z.host} (${longIf(l.ai)}) Up, new adjacency`, `%CLNS-5-ADJCHANGE: ISIS: Adjacency to ${Z.host} (${longIf(l.ai)}) Down, hold time expired`);
    turn(L, Z, `isis|${l.b}|${l.a}`, ok, `%CLNS-5-ADJCHANGE: ISIS: Adjacency to ${A.host} (${longIf(l.bi)}) Up, new adjacency`, `%CLNS-5-ADJCHANGE: ISIS: Adjacency to ${A.host} (${longIf(l.bi)}) Down, hold time expired`);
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
// Arbre source (SSM) : pas de rendezvous point, mais « ssm » connu de chaque routeur du chemin
function ssm(L, src, dst) {
  if (src === dst) return { ok: true, path: [src] }; const ko = (why, who) => ({ ok: false, why, who }), p = path(L, src, dst); if (!p) return ko('adj', dst);
  for (const n of p) { if (!L.R[n].mc.on) return ko('mcoff', n); if (!L.R[n].mc.ssm) return ko('nossm', n); } if (L.R[src].ifs.Lo0.pim !== 'sparse') return ko('lopim', src); const w = badHop(L, p); return w ? ko('nopim', w) : { ok: true, path: p };
}
// ---------------------------------------------------------------- BGP des border nodes : une session par réseau virtuel
function bgpOf(L, r, af, ip) {
  const n = r.bgp.af[af].nbr[ip]; if (n.shut) return { st: 'Idle (Admin)' }; if (!n.act) return { st: 'NoNeg' };
  const mine = Object.values(r.ifs).find(i => i.ip && i.len < 32 && (i.vrf || 'default') === af && inNet(ip, netStr(i.ip, i.len))); if (!mine || !upIf(L, r, mine)) return { st: 'Idle' };
  for (const p of Object.values(L.R)) {
    if (p === r || !p.bgp) continue; const theirs = Object.values(p.ifs).find(i => i.ip === ip); if (!theirs) continue; if (!upIf(L, p, theirs)) return { st: 'Active' };
    const back = Object.values(p.bgp.af).map(x => x.nbr[mine.ip]).find(Boolean); if (!back || back.shut || !back.act) return { st: 'Active' }; if (n.as !== p.bgp.as || back.as !== r.bgp.as) return { st: 'Idle' };
    return { up: true, st: '1', peer: p.name, dflt: !!back.dflt, ibgp: p.bgp.as === r.bgp.as, nhs: !!back.nhs };
  }
  return { st: 'Active' };
}
// Route par défaut d'un border node dans une VRF : apprise du routeur de fusion, ou d'un autre border node en iBGP (next-hop-self exigé)
function dflt(L, n, vrf) {
  const l = (L.c.bgp[n] || {})[vrf] || [], e = l.find(x => x.up && x.dflt && !x.ibgp); if (e) return { via: e.ip, kind: 'eBGP' };
  const i = l.find(x => x.up && x.ibgp && x.nhs && ((L.c.bgp[x.peer] || {})[vrf] || []).some(y => y.up && y.dflt && !y.ibgp)); return i ? { via: i.ip, kind: 'iBGP', peer: i.peer } : null;
}
// ---------------------------------------------------------------- raccordement d'un équipement terminal
function attach(L, h) {
  const r = L.R[h.at], o = { h, r, vlan: h.vlan, ok: false, why: '', port: h.port }; if (!r || r.pnp || !r.lisp || !has(r, 'edge')) return { ...o, why: 'noedge' };
  let acc = r; if (h.ext) { const x = XLINKS.find(z => z.x === h.ext), X = L.R[h.ext]; if (!X || X.pnp) return { ...o, why: 'absent' }; const c = chan(L, x); if (!c.ok) return { ...o, why: 'chan', deep: c.why, who: h.ext }; acc = X; o.port = 'Po' + x.po; o.x = x; }
  const p = acc.ifs[h.port]; if (!p || p.shut) return { ...o, why: 'port' }; o.vlan = p.vlan;
  if (h.ext) { const all = i => !i.allowed || i.allowed.includes(o.vlan); if (!acc.vlans[o.vlan]) return { ...o, why: 'vlan', who: h.ext }; if (!all(acc.ifs.Po1) || !all(r.ifs[o.port])) return { ...o, why: 'trunk', who: all(r.ifs[o.port]) ? h.ext : r.name }; }
  if (!r.vlans[o.vlan]) return { ...o, why: 'vlan', who: r.name };
  if (h.silent && !L.st.awake[h.id]) return { ...o, why: 'silent', svi: r.ifs['Vl' + o.vlan] };
  o.link = true; o.svi = r.ifs['Vl' + o.vlan]; const g = o.svi; if (!g || g.shut || !g.ip || !inNet(h.ip, netStr(g.ip, g.len))) return { ...o, why: 'gw' };
  o.vrf = g.vrf; o.ok = true; const I = Object.entries(r.lisp.iid), l3 = I.find(([, x]) => x.svc === 'l3' && x.table === (o.vrf || 'default')), l2 = I.find(([, x]) => x.svc === 'l2' && +x.table === +o.vlan && x.mac);
  o.iid = l3 ? +l3[0] : null; o.l2 = l2 ? +l2[0] : null;
  const dyn = ip => l3 && g.mob.find(m => l3[1].dyn[m] && inNet(ip, l3[1].dyn[m])); o.dyn = l3 && l3[1].v4 ? dyn(h.ip) || null : null;
  o.ok6 = !!(h.ip6 && g.ip6 && inNet(h.ip6, net6(g.ip6, g.len6))); o.dyn6 = o.ok6 && l3 && l3[1].v6 ? dyn(h.ip6) || null : null; return o;
}
// Étiquette réellement portée par le trafic d'un équipement, vue de son edge node
function sgtOf(L, h) {
  if (!h.ext) return h.sgt; const X = L.R[h.ext], x = XLINKS.find(z => z.x === h.ext), E = L.R[h.at]; if (!X || !E) return 0;
  const a = (X.ifs.Po1 || {}).inline, b = (E.ifs['Po' + x.po] || {}).inline; if (DEVS[h.ext].x === 'policy' && a && b && b.trusted) return h.sgt; if (b && !b.trusted) return b.sgt;
  return E.cts.map[h.vlan] || 0;
}
function compute(L) {
  const C = L.c = { bgp: {}, vpn: {}, sess: {}, db: {}, reg: [], rej: {}, det: {}, treg: [], at: {} }; underlay(L, C);
  const R = Object.values(L.R).filter(r => r.kind !== 'host');
  for (const r of R) if (r.bgp) {
    C.bgp[r.name] = {}; for (const [af, A] of Object.entries(r.bgp.af)) C.bgp[r.name][af] = Object.keys(A.nbr).map(ip => { const s = bgpOf(L, r, af, ip), vt = af === 'default' ? '' : `vpn vrf ${af} `; turn(L, r, `bgp|${r.name}|${af}|${ip}`, !!s.up, `%BGP-5-ADJCHANGE: neighbor ${ip} ${vt}Up `, `%BGP-5-ADJCHANGE: neighbor ${ip} ${vt}Down Peer closed the session`); return { ip, ...s }; });
    C.vpn[r.name] = Object.entries(r.bgp.vpn).map(([ip, x]) => { const p = byLo(L, ip), b = p && p.bgp && p.bgp.vpn[loOf(r)]; return { ip, up: !!mark(L, `vpn|${r.name}|${ip}`, !!(x.act && b && b.act && reach(L, r.name, p.name).ok)) }; });
  }
  // Sessions LISP : TCP 4342 vers chaque map-server ; la clé protège les enregistrements
  for (const r of R) if (r.lisp && r.lisp.ms.length) {
    C.sess[r.name] = {}; for (const m of r.lisp.ms) { const t = byLo(L, m.ip); let why = ''; if (!t || !t.lisp || !t.lisp.site) why = 'notcp'; else { const q = reach(L, r.name, t.name); if (!q.ok) why = q.why; else if (m.key !== t.lisp.site.key) why = 'key'; } C.sess[r.name][m.ip] = { up: !why, why, to: t ? t.name : null, tc: !!t && has(t, 'tc') }; mark(L, `sess|${r.name}|${m.ip}`, !why); }
  }
  for (const r of R) if (r.lisp) { C.db[r.name] = []; C.rej[r.name] = []; }
  const accept = (cp, e) => cp.lisp.site.recs.some(x => x.iid === e.iid && (x.pfx === 'any-mac' ? e.mac : !e.mac && is6(e.eid) === is6(x.pfx) && !/\/0$/.test(x.pfx) && (e.eid === x.pfx || inNet(e.eid.split('/')[0], x.pfx))));
  const add = (r, e) => {
    C.db[r.name].push(e); mark(L, `db|${r.name}|${e.iid}|${e.eid}`, true);
    for (const [ip, s] of Object.entries(C.sess[r.name] || {})) { if (!s.up || s.tc) continue; const cp = L.R[s.to]; if (!accept(cp, e)) { C.rej[r.name].push(e); continue; } C.reg.push({ ...e, by: r.name, rloc: loOf(r), cp: s.to }); mark(L, `reg|${r.name}|${e.iid}|${e.eid}`, true); }
  };
  for (const h of Object.values(L.H)) {
    const a = C.at[h.id] = attach(L, h); if (!a.link) continue;
    if (a.l2) add(a.r, { iid: a.l2, eid: h.mac + '/48', mac: true, h: h.id, vlan: a.vlan, dyn: 'Auto-L2-group-' + a.l2, ar: a.ok ? h.ip : null });
    if (a.ok && a.dyn) add(a.r, { iid: a.iid, eid: h.ip + '/32', h: h.id, vlan: a.vlan, dyn: a.dyn }); if (a.ok && a.dyn6) add(a.r, { iid: a.iid, eid: norm6(h.ip6) + '/128', h: h.id, vlan: a.vlan, dyn: a.dyn6 });
  }
  // Border nodes : sortie par défaut dynamique (Pub/Sub), et réseaux du site déclarés au transit control plane node
  for (const r of dev(L, 'border')) {
    for (const [iid, x] of Object.entries(r.lisp.iid)) if (x.det) { const ok = !!dflt(L, r.name, x.table); C.db[r.name].push({ iid: +iid, eid: '0.0.0.0/0', det: true, pri: ok ? 10 : 255 }); if (upCp(L, r)) (C.det[r.site + iid] ||= []).push({ by: r.name, rloc: loOf(r), pri: ok ? 10 : 255 }); mark(L, `det|${r.name}|${iid}`, ok); }
    const t = Object.values(C.sess[r.name] || {}).find(s => s.tc && s.up); if (t) for (const [iid, x] of Object.entries(r.lisp.iid)) for (const pfx of x.db || []) if (accept(L.R[t.to], { iid: +iid, eid: pfx })) { C.treg.push({ iid: +iid, pfx, by: r.name, rloc: loOf(r), site: r.site }); mark(L, `treg|${r.name}|${iid}|${pfx}`, true); }
  }
  C.load = load(L); return L;
}
const upCp = (L, r) => Object.values(L.c.sess[r.name] || {}).find(s => s.up && !s.tc) || null;
const upTc = (L, r) => Object.values(L.c.sess[r.name] || {}).find(s => s.up && s.tc) || null;
// Un border node connaît-il les équipements du site ? Pub/Sub : par la publication ; LISP/BGP : par la session VPNv4 vers le control plane node
const knows = (L, r) => L.site[r.site].cp === 'bgp' && !has(r, 'cp') ? L.c.vpn[r.name].some(v => v.up) : !!upCp(L, r);
const find = (L, site, iid, ip) => L.c.reg.find(x => x.iid === iid && !x.mac && L.R[x.cp].site === site && x.eid === (is6(ip) ? norm6(ip) + '/128' : ip + '/32'));

// ================================================================ 6. trajets
const contract = (L, s, d) => L.pol[s + '>' + d] || L.polDef;
const deny = (L, s, d) => contract(L, s, d) === 'Deny IP';
const FAIL = {
  noedge: 'L\'équipement est branché sur un commutateur qui n\'est pas encore un edge node.', absent: 'Équipement absent.', port: 'Le port d\'accès est coupé.', vlan: 'Le VLAN du port n\'existe pas sur le commutateur.', gw: 'Aucune passerelle anycast utilisable dans ce VLAN.', chan: 'Le port-channel vers le nœud étendu n\'est pas formé.', trunk: 'Le trunk vers le nœud étendu ne transporte pas ce VLAN.',
  silent: 'La destination n\'a jamais parlé : le control plane node ne la connaît pas.', noreg: 'Le control plane node ne connaît pas la destination.', back: 'Le retour échoue : la source n\'est pas enregistrée.', rloc: 'Le RLOC de l\'autre extrémité n\'est pas joignable dans l\'underlay.', mtu: 'Paquet trop grand pour l\'underlay une fois encapsulé (50 octets de plus, sans fragmentation).', sess: 'Aucune session LISP avec le control plane node.',
  det: 'Aucun border node ne propose de sortie par défaut dans ce réseau virtuel.', hole: 'Le border node choisi n\'a plus de route par défaut : il jette le trafic, et l\'edge node ne le sait pas.', ret: 'Le border node n\'annonce pas ce réseau à l\'extérieur : pas de retour.', sgt: 'La politique de groupe refuse ce trafic.', vn: 'Deux réseaux virtuels différents : rien ne les relie dans la fabric.', inter: 'Aucun transit ne relie les deux sites pour ce réseau virtuel.', v6: 'Aucune passerelle IPv6 dans ce VLAN.', unk: 'Destination inconnue.',
  mcoff: 'Le routage multicast est inactif sur un nœud.', lopim: 'PIM est absent de la Loopback0, source des copies.', norp: 'Aucun rendezvous point n\'est configuré.', rpun: 'Le rendezvous point n\'est pas joignable.', nopim: 'Un lien du chemin n\'a pas PIM des deux côtés.', rpmis: 'Les nœuds ne désignent pas tous le même rendezvous point.', rppim: 'L\'interface du rendezvous point n\'a pas PIM.', msdp: 'Les deux rendezvous points anycast ne partagent pas leurs sources (MSDP).', nossm: 'Un nœud du chemin ne traite pas la plage SSM.', bum: 'Le groupe d\'underlay diffère entre les deux edge nodes, ou manque.', arp: 'L\'edge node d\'entrée n\'inonde pas les requêtes ARP.', adj: 'Pas de chemin dans l\'underlay.',
  ovl: 'Le multicast n\'est pas actif dans la VRF de l\'un des nœuds.', ovrp: 'Le rendezvous point du réseau virtuel manque, ou diffère entre les nœuds.', igmp: 'L\'abonné n\'est pas entendu : IGMP ou PIM manque sur l\'interface VLAN.', igmpv: 'Un groupe SSM demande IGMP version 3 sur l\'interface VLAN.', mode: 'Un nœud réplique en unicast, l\'autre en multicast natif : ils ne se comprennent pas.', core: 'Les plages de groupes d\'underlay diffèrent entre les nœuds.', lisp0: 'L\'interface LISP du réseau virtuel n\'a pas PIM.',
};
// Flooding de couche 2 : la trame de diffusion d'un edge atteint-elle un autre edge ?
function flood(L, src, dst, l2) {
  const a = L.R[src].lisp.iid[l2], b = L.R[dst].lisp.iid[l2], ko = (why, who) => ({ ok: false, why, who, msg: FAIL[why] }); if (src === dst) return { ok: true };
  if (!a || !b || !a.bum || a.bum !== b.bum) return ko('bum', a && a.bum && (!b || b.bum !== SITES[L.R[dst].site].bum) ? dst : src); if (!a.arp) return ko('arp', src);
  const t = asm(L, src, dst); return t.ok ? { ...t, group: a.bum } : ko(t.why, t.who);
}
/* Trajet aller-retour d'un paquet IP de « size » octets entre un hôte et une adresse (IPv4 ou IPv6).
   o : { size, live (un vrai ping, qui peut réveiller un hôte silencieux), pick (sortie imposée) }. Rend { ok, why, who, msg, steps, sgt } */
function flow(L, src, dst, o = {}) {
  const h = L.H[src], size = o.size || 84, steps = [], ko = (why, who, more) => ({ ok: false, why, who, msg: FAIL[why], steps, ...more }); if (!h) return ko('unk');
  let ip = L.H[dst] ? L.H[dst].ip : EXT[dst] || dst; const v6 = is6(ip); if (v6 ? !exp6(ip) : ip2n(ip) == null) return ko('unk'); if (v6) ip = norm6(ip);
  const t = Object.values(L.H).find(x => v6 ? x.ip6 && norm6(x.ip6) === ip : x.ip === ip), a = L.c.at[src]; if (!a.ok) return ko(a.why, a.who || h.at, { deep: a.deep }); if (v6 && !a.ok6) return ko('v6', h.at);
  const R = a.r, tagged = sgtOf(L, h), my = v6 ? h.ip6 : h.ip, sameNet = v6 ? inNet(ip, net6(a.svi.ip6, 64)) : inNet(ip, netStr(a.svi.ip, a.svi.len)), site = R.site, big = size + 50;
  steps.push({ r: R.name, t: `Entrée par ${a.port}, VLAN ${a.vlan}${a.vrf ? ', VRF ' + a.vrf : ''}, SGT ${tagged}` }); if (ip === (v6 ? norm6(a.svi.ip6) : a.svi.ip)) return { ok: true, steps, local: true, sgt: tagged };
  const far = !t || L.c.at[t.id].r !== R, ssgt = far && !R.lisp.sgt ? 0 : tagged; // sans « sgt » sous router lisp, l'étiquette ne monte pas dans VXLAN
  const xfer = (from, to, vni, s) => { if (from === to) return null; const q = reach(L, from, to); if (!q.ok) return ko('rloc', to); if (big > q.mtu) return ko('mtu', q.who, { mtu: q.mtu }); steps.push({ r: from, t: `VXLAN : ${loOf(L.R[from])} vers ${loOf(L.R[to])}, VNI ${vni}, SGT ${s}`, vx: q.path }); return null; };
  const last = (b, s, d) => { const Z = b.r; if (Z.cts.on && Z.cts.vl.includes(b.vlan) && deny(L, s, d)) return ko('sgt', Z.name, { sgt: s, dgt: d }); steps.push({ r: Z.name, t: `Sortie par ${b.port}, contrôle SGT ${s} vers ${d}` }); return null; };
  if (t) {
    let b = L.c.at[t.id]; const dsgt = sgtOf(L, t);
    if (h.ext && h.ext === t.ext && a.vlan === b.vlan) { const X = L.R[h.ext], pol = DEVS[h.ext].x === 'policy'; if (pol && X.cts.on && X.cts.vl.includes(a.vlan) && deny(L, h.sgt, t.sgt)) return ko('sgt', X.name, { sgt: h.sgt, dgt: t.sgt }); steps.push({ r: X.name, t: `Commuté sur place par le nœud étendu, ${pol ? 'après contrôle des SGT' : 'sans aucun contrôle de SGT'}` }); return { ok: true, steps, local: true, sgt: pol ? h.sgt : 0, unpoliced: !pol }; }
    if (b.why === 'silent') { // hôte silencieux : seul un ARP inondé peut le réveiller
      const f = sameNet && a.l2 ? flood(L, R.name, b.r.name, a.l2) : { ok: false, why: 'silent' }; if (!f.ok) return ko('silent', b.r.name, { deep: f.why, deepWho: f.who });
      steps.push({ r: R.name, t: `ARP inondé dans le groupe ${f.group || 'local'} de l'underlay : ${t.id} répond et se fait enregistrer` }); if (!o.live) { const C = whatIf(L, X => { X.st.awake[t.id] = true; }); return flow(C, src, dst, { ...o }); } L.st.awake[t.id] = true; compute(L); return flow(L, src, dst, { ...o, live: false });
    }
    if (!b.link) return ko('noreg', t.at, { deep: b.why });
    if (b.ok && a.vrf === b.vrf) {
      if (b.r === R) { const e = last(b, ssgt, dsgt); return e || { ok: true, steps, local: true, sgt: ssgt }; } if (!upCp(L, R)) return ko('sess', R.name);
      const g = find(L, b.r.site, a.iid, ip), s2 = find(L, site, a.iid, my); if (!g) return ko('noreg', b.r.name); if (!s2) return ko('back', R.name); learn(L, R.name, a.iid, ip, o);
      if (b.r.site === site) { // même site : un seul tunnel, d'edge à edge
        if (sameNet && !v6 && !L.c.reg.some(x => x.h === t.id && x.mac && x.iid === a.l2)) return ko('noreg', b.r.name); if (sameNet && !v6 && !L.c.reg.some(x => x.h === h.id && x.mac && x.iid === b.l2)) return ko('back', R.name);
        steps.push({ r: g.cp, t: `Map-Request pour ${ip} : réponse ${g.rloc}` }); return xfer(R.name, b.r.name, sameNet && !v6 ? a.l2 : a.iid, ssgt) || last(b, ssgt, dsgt) || { ok: true, steps, vx: true, sgt: ssgt };
      }
      return inter(site, b.r.site, b, dsgt);
    }
    return ko(b.ok ? 'vn' : 'noreg', b.ok ? 'FUS-01' : t.at, { deep: b.why });
  }
  const ext = [...Object.values(EXT), ...Object.values(EXT6)].includes(ip) || /^(8|1|198|203)\./.test(ip); if (!ext) return ko(sameNet ? 'noreg' : 'unk', R.name); if (!upCp(L, R)) return ko('sess', R.name); if (!find(L, site, a.iid, my)) return ko('back', R.name);
  const outs = exits(L, R, a.iid); if (!outs.length) return ko('det', SITES[site].cp); learn(L, R.name, a.iid, ip, o); const x = outs[(o.pick != null ? o.pick : hash(src + ip)) % outs.length], e = xfer(R.name, x, a.iid, ssgt); if (e) return e;
  const d = dflt(L, x, a.vrf); if (!d) return ko('hole', x); if (!knows(L, L.R[x])) return ko('ret', x);
  steps.push({ r: x, t: d.kind === 'iBGP' ? `Route par défaut apprise de ${d.peer} en iBGP` : `Route par défaut vers ${d.via}, VRF ${a.vrf}, sans VXLAN ni SGT` }); return { ok: true, steps, vx: true, ext: true, by: x, sgt: ssgt };

  function inter(sa, sb, b, dsgt) { // d'un site à l'autre : transit SD-Access si les deux border nodes y sont, sinon IP transit par FUS-01
    const at = s => dev(L, 'border').filter(r => r.site === s), via = (s, other) => at(s).filter(r => upTc(L, r) && L.c.treg.some(q => q.site === other && q.iid === a.iid && inNet(other === sb ? ip : my, q.pfx)) && L.c.treg.some(q => q.by === r.name && q.iid === a.iid && inNet(other === sb ? my : ip, q.pfx)));
    const A = via(sa, sb), Z = via(sb, sa);
    if (A.length && Z.length) { const p = A[hash(src) % A.length], q = Z[hash(dst) % Z.length]; steps.push({ r: 'TC-01', t: `Le réseau de ${ip} est derrière ${loOf(q)} (${SITES[sb].name})` }); return xfer(R.name, p.name, a.iid, ssgt) || xfer(p.name, q.name, a.iid, ssgt) || xfer(q.name, b.r.name, a.iid, ssgt) || last(b, ssgt, dsgt) || { ok: true, steps, vx: true, transit: 'sda', sgt: ssgt }; }
    const ipt = s => at(s).filter(r => dflt(L, r.name, a.vrf) && knows(L, r)), P = ipt(sa), Q = ipt(sb); if (!L.R['FUS-01'] || !P.length || !Q.length || v6) return ko('inter', at(sa).length && !at(sa).some(r => upTc(L, r)) ? at(sa)[0].name : (at(sb)[0] || { name: '?' }).name);
    const e2 = xfer(R.name, P[0].name, a.iid, ssgt); if (e2) return e2; steps.push({ r: 'FUS-01', t: `IP transit : VRF ${a.vrf}, paquet ordinaire, SGT perdu` }); return xfer(Q[0].name, b.r.name, a.iid, 0) || last(b, 0, dsgt) || { ok: true, steps, vx: true, transit: 'ip', sgt: 0 };
  }
}
const learn = (L, rn, iid, ip, o) => { if (!o.live) return; const m = L.st.mc[rn] ||= []; if (!m.some(x => x.iid === iid && x.q === ip)) { m.push({ iid, q: ip, t: Date.now() }); if (m.length > 24) m.shift(); } };
// Sorties par défaut qu'un edge node utilise : annoncées par le registre (Pub/Sub) ou écrites en dur (use-petr, LISP/BGP)
const exits = (L, R, iid) => L.site[R.site].cp === 'bgp' ? R.lisp.petr.map(ip => (byLo(L, ip) || {}).name).filter(n => n && reach(L, R.name, n).ok) : (L.c.det[R.site + iid] || []).filter(x => x.pri < 255).map(x => x.by);
// ---------------------------------------------------------------- multicast de l'overlay
const isSsm = g => /^232\./.test(g);
const coreGrp = (r, li, g) => { const c = r.ifs[li].core || ['232.0.0.1', 1000]; return n2ip(ip2n(c[0]) + hash(g) % c[1]); };
function mflow(L, st, rcv) {
  const s = L.H[st.src], h = L.H[rcv], ko = (why, who, deep) => ({ ok: false, why, who, deep, msg: FAIL[why] }); if (!s || !h) return ko('unk'); const a = L.c.at[s.id], b = L.c.at[h.id]; if (!a.ok) return ko(a.why, s.at); if (!b.ok) return ko(b.why, h.at); if (a.vrf !== b.vrf) return ko('vn', h.at);
  const A = a.r, Z = b.r, vn = a.vrf, li = 'LI0.' + a.iid, asmG = !isSsm(st.group); for (const r of [A, Z]) if (!r.mvrf[vn] || !r.mvrf[vn].on) return ko('ovl', r.name);
  if (!b.svi.pim || !b.svi.igmp) return ko('igmp', Z.name); if (!a.svi.pim) return ko('igmp', A.name); if (!asmG && b.svi.igmp < 3) return ko('igmpv', Z.name); if (A === Z) return { ok: true, mode: 'local', path: [A.name] };
  if (asmG) { const rp = A.mvrf[vn].rp, n = rp && owns(L, rp, vn).filter(r => r.mvrf[vn] && r.mvrf[vn].on); if (!rp || Z.mvrf[vn].rp !== rp) return ko('ovrp', !rp ? A.name : Z.name); if (!n.length) return ko('ovrp', A.name); }
  for (const r of [A, Z]) { const i = r.ifs[li]; if (!i || i.shut || !(i.pim === 'sparse' || i.transport)) return ko('lisp0', r.name); } const nat = r => !!r.ifs[li].transport; if (nat(A) !== nat(Z)) return ko('mode', nat(Z) ? A.name : Z.name);
  if (!nat(A)) { const q = reach(L, A.name, Z.name); return q.ok ? { ok: true, mode: 'headend', path: q.path } : ko('rloc', Z.name); }
  if (JSON.stringify(A.ifs[li].core) !== JSON.stringify(Z.ifs[li].core)) return ko('core', Z.name); const t = ssm(L, A.name, Z.name); return t.ok ? { ok: true, mode: 'native', path: t.path, group: coreGrp(A, li, st.group) } : ko(t.why, t.who, 'underlay');
}
// Débit sortant par interface (bit/s) : une copie par abonné en head-end, une copie par lien en natif
function load(L) {
  const o = {}, put = (a, b, v) => { const x = hop(L, a, b); if (x) o[a + '|' + x.ifn] = (o[a + '|' + x.ifn] || 0) + v; };
  for (const st of L.streams) { const eds = new Map(), seen = new Set(); for (const id of st.rcv) { const f = mflow(L, st, id); if (f.ok && f.path.length > 1) eds.set(f.path[f.path.length - 1], f); } for (const f of eds.values()) for (let i = 0; i + 1 < f.path.length; i++) { const k = f.path[i] + '>' + f.path[i + 1]; if (f.mode === 'native' && seen.has(k)) continue; seen.add(k); put(f.path[i], f.path[i + 1], st.mbps * 1e6); } }
  return o;
}

// ================================================================ 7. texte de configuration
function runText(r) {
  if (r.kind === 'host') return ''; const o = [], add = (...l) => o.push(...l), sep = () => o.push('!'), g = r.mgmt || {};
  add('version 17.9', 'service timestamps debug datetime msec', 'service timestamps log datetime msec', '!', `hostname ${r.host}`, '!');
  for (const v of r.vrfs) { add(`vrf definition ${v}`, ` rd 1:${VNS[v].iid}`, ' !', ' address-family ipv4', ' exit-address-family', ' !', ' address-family ipv6', ' exit-address-family'); sep(); }
  if (r.mtu !== 1500) { add(`system mtu ${r.mtu}`); sep(); } if (g.domain) add(`ip domain name ${g.domain}`);
  if (r.dhcp) add('ip dhcp pool nw_orchestration_pool', ` network ${r.dhcp.net} ${n2ip(len2mask(r.dhcp.len))}`, ' option 43 ascii 5A1D;B2;K4;I10.60.10.50;J80;', ` default-router ${r.dhcp.gw}`, ' class ciscopnp', '!');
  if (r.mc.on || Object.values(r.mvrf).some(m => m.on)) { if (r.mc.on) add('ip multicast-routing'); for (const [v, m] of Object.entries(r.mvrf)) if (m.on) add(`ip multicast-routing vrf ${v}`); sep(); }
  if (g.user) add(`username ${g.user} privilege 15 secret 9 $9$${hash(g.secret || '').toString(36)}`, '!');
  if (r.cts.on) { add('cts role-based enforcement'); if (r.cts.vl.length) add('cts role-based enforcement vlan-list ' + r.cts.vl.join(',')); } for (const [v, s] of Object.entries(r.cts.map)) add(`cts role-based sgt-map vlan-list ${v} sgt ${s}`); if (r.cts.on || Object.keys(r.cts.map).length) sep();
  for (const [v, n] of Object.entries(r.vlans)) { add(`vlan ${v}`, ` name ${n}`); sep(); }
  for (const i of sortIfs(r)) { add(`interface ${longIf(i.name)}`, ...ifText(r, i).map(x => ' ' + x)); sep(); }
  if (r.lisp) lispText(r, add); if (r.isis) { add('router isis', ` net ${r.isis}`, ' metric-style wide', ' log-adjacency-changes', ' nsf ietf'); sep(); } if (r.bgp) bgpText(r, add);
  if (g.ssh) add('ip ssh version 2'); const m = r.mc; if (m.rp) add(`ip pim rp-address ${m.rp}`); if (m.src) add(`ip pim register-source ${longIf(m.src)}`); if (m.ssm) add('ip pim ssm default');
  for (const [v, x] of Object.entries(r.mvrf)) { if (x.rp) add(`ip pim vrf ${v} rp-address ${x.rp}`); if (x.src) add(`ip pim vrf ${v} register-source ${longIf(x.src)}`); if (x.ssm) add(`ip pim vrf ${v} ssm default`); }
  for (const [ip, s] of Object.entries(r.msdp)) add(`ip msdp peer ${ip} connect-source ${longIf(s)}`); if (Object.keys(r.msdp).length) add('ip msdp originator-id Loopback0'); sep();
  if (g.snmp) add(`snmp-server community ${g.snmp} RO`, '!'); add('line vty 0 15', ...(g.vty ? [' login local', ' transport input ssh'] : [' login']), '!'); if (g.netconf) add('netconf-yang'); add('end');
  return `Building configuration...\n\nCurrent configuration : ${o.join('\n').length} bytes\n!\n` + o.join('\n');
}
const RK = { Lo: 0, LI: 1, Po: 2, Te: 3, Gi: 4, Vl: 5 }, nums = n => n.replace(/\D+/g, ' ').trim().split(' ').map(Number);
const sortIfs = r => Object.values(r.ifs).sort((a, b) => RK[a.name.slice(0, 2)] - RK[b.name.slice(0, 2)] || nums(a.name).reduce((x, v, k) => x || v - (nums(b.name)[k] || 0), 0));
function ifText(r, i) {
  const o = [], p = s => o.push(s), phy = /^(Te|Gi)/.test(i.name); if (i.desc) p('description ' + i.desc);
  if (i.mode === 'access') { if (i.vlan !== 1) p(`switchport access vlan ${i.vlan}`); p('switchport mode access'); if (i.auth && i.auth !== 'No Authentication') { p('device-tracking attach-policy IPDT_POLICY'); p(`source template DefaultWiredDot1x${i.auth.split(' ')[0]}Auth`); p('spanning-tree portfast'); p('spanning-tree bpduguard enable'); } else if (i.vlan !== 1) p('device-tracking attach-policy IPDT_POLICY'); }
  if (i.mode === 'trunk') { if (i.allowed) p('switchport trunk allowed vlan ' + (i.allowed.join(',') || 'none')); p('switchport mode trunk'); }
  if (i.inline) { p('cts manual'); p(` policy static sgt ${i.inline.sgt}${i.inline.trusted ? ' trusted' : ''}`); } if (i.sgt) { p('cts manual'); p(` policy static sgt ${i.sgt}`); } if (i.chan) p(`channel-group ${i.chan.n} mode ${i.chan.mode}`);
  if (!i.mode && phy) p('no switchport'); if (i.mac) p('mac-address ' + i.mac); if (i.vrf) p('vrf forwarding ' + i.vrf); if (i.ip) p(`ip address ${i.ip} ${n2ip(len2mask(i.len))}`); else if (!i.mode && !/^LI|^Po/.test(i.name)) p('no ip address');
  if (i.helper) { p('ip helper-address ' + i.helper); p('no ip redirects'); } if (i.pim) p(i.pim === 'passive' ? 'ip pim passive' : 'ip pim sparse-mode'); if (i.transport) p('ip pim lisp transport multicast'); if (i.core) p(`ip pim lisp core-group-range ${i.core.join(' ')}`); if (i.igmp) p('ip igmp version ' + i.igmp);
  if (i.ip6) { p(`ipv6 address ${i.ip6}/${i.len6}`); p('ipv6 enable'); } for (const m of i.mob) p('lisp mobility ' + m);
  if (i.isis) { p('ip router isis'); if (!/^Lo/.test(i.name)) { if (i.p2p) p('isis network point-to-point'); p('no isis hello padding'); } } if (i.shut) p('shutdown'); return o;
}
function lispText(r, add) {
  const l = r.lisp, xtr = l.ms.length > 0, ls = (SITES[r.site] || { locset: 'rloc_transit' }).locset; add('router lisp');
  if (xtr) add(' locator-table default', ` locator-set ${ls}`, '  IPv4-interface Loopback0 priority 10 weight 10', '  exit-locator-set', ' !', ` locator default-set ${ls}`);
  const srv = f => { add(` service ${f}`); if (f !== 'ethernet') add('  encapsulation vxlan'); if (xtr) add(...l.mr.map(m => `  itr map-resolver ${m}${m === TC_LO ? ' prefix-list TRANSIT_SDA' : ''}`), ...l.ms.flatMap(m => m.ip === TC_LO && f === 'ethernet' ? [] : [`  etr map-server ${m.ip} key ${m.key}`, `  etr map-server ${m.ip} proxy-reply`]), '  etr', ...(l.sgt ? ['  sgt'] : []), ...(f === 'ipv4' ? l.petr.map(p => `  use-petr ${p}`) : []), ...(l.proxy && f !== 'ethernet' ? ['  proxy-etr'] : []), ...(f === 'ipv4' ? [`  proxy-itr ${loOf(r)}`] : [])); if (l.site) add('  map-server', '  map-resolver'); add(`  exit-service-${f}`, ' !'); };
  ['ipv4', 'ipv6', 'ethernet'].forEach(srv);
  for (const [n, x] of Object.entries(l.iid)) {
    add(` instance-id ${n}`, '  remote-rloc-probe on-route-change'); for (const [d, p] of Object.entries(x.dyn || {})) add(`  dynamic-eid ${d}`, ...(p ? [`   database-mapping ${p} locator-set ${ls}`] : []), '   exit-dynamic-eid', '  !');
    if (x.svc === 'l3') for (const [f, on, six] of [['ipv4', x.v4, false], ['ipv6', x.v6, true]]) { if (on) add(`  service ${f}`, `   eid-table ${x.table === 'default' ? 'default' : 'vrf ' + x.table}`, ...(x.det && !six ? ['   database-mapping 0.0.0.0/0 locator-set DEFAULT_ETR_LOCATOR default-etr local'] : []), ...(x.db || []).filter(p => is6(p) === six).map(p => `   database-mapping ${p} locator-set ${ls} proxy`), `   exit-service-${f}`, '  !'); }
    if (x.svc === 'l2') add('  service ethernet', ...(x.table ? [`   eid-table vlan ${x.table}`] : []), ...(x.bum ? [`   broadcast-underlay ${x.bum}`] : []), ...(x.arp ? ['   flood arp-nd'] : []), ...(x.uu ? ['   flood unknown-unicast'] : []), ...(x.mac ? [`   database-mapping mac locator-set ${ls}`] : []), '   exit-service-ethernet', '  !'); add('  exit-instance-id', ' !');
  }
  if (l.site) add(` site ${l.site.name}`, '  description map-server configured from Cisco DNA-Center', `  authentication-key ${l.site.key}`, ...l.site.recs.map(x => `  eid-record instance-id ${x.iid} ${x.pfx}${x.pfx === 'any-mac' ? '' : ' accept-more-specifics'}`), '  exit-site', ' !');
  add(' ipv4 source-locator Loopback0', ' exit-router-lisp', '!');
}
function bgpText(r, add) {
  const b = r.bgp; add(`router bgp ${b.as}`, ' bgp router-id interface Loopback0', ' bgp log-neighbor-changes'); for (const ip of Object.keys(b.vpn)) add(` neighbor ${ip} remote-as ${b.as}`, ` neighbor ${ip} update-source Loopback0`);
  const nb = (ip, x, s, v) => { add(`${s}neighbor ${ip} remote-as ${x.as}`); if (x.shut) add(`${s}neighbor ${ip} shutdown`); if (v && x.act) add(`${s}neighbor ${ip} activate`); if (x.nhs) add(`${s}neighbor ${ip} next-hop-self`); if (x.dflt) add(`${s}neighbor ${ip} default-originate`); };
  if (b.af.default) for (const [ip, x] of Object.entries(b.af.default.nbr)) nb(ip, x, ' '); if (Object.keys(b.vpn).length) add(' !', ' address-family vpnv4', ...Object.entries(b.vpn).flatMap(([ip, x]) => x.act ? [`  neighbor ${ip} activate`, `  neighbor ${ip} send-community both`] : []), ' exit-address-family');
  for (const [v, A] of Object.entries(b.af)) if (v !== 'default') { add(' !', ` address-family ipv4 vrf ${v}`); if (has(r, 'border')) add('  redistribute lisp metric 10'); for (const [ip, x] of Object.entries(A.nbr)) nb(ip, x, '  ', true); add(' exit-address-family'); } add('!');
}
const saved = r => !r.pnp && r.startup === runText(r);

// ================================================================ 8. contrôleur : découverte, LAN Automation, gestes de la console
// Ce que la découverte vérifie, dans l'ordre : joignable, SNMP, CLI (SSH), NETCONF
function probe(L, n) {
  const r = L.R[n], g = r.mgmt || {}, d = DEVS[n], home = SITES[d.site] && dev(L, 'border').find(b => b.site === d.site), gate = home || L.R['BN-01'];
  const icmp = r.pnp ? false : has(r, 'ext') ? chan(L, XLINKS.find(x => x.x === n)).ok : has(r, 'fusion') || !gate || gate === r ? true : reach(L, gate.name, n).ok;
  const cli = icmp && g.user === CRED.user && g.secret === CRED.secret && !!g.key && !!g.vty && !!g.ssh, snmp = icmp && g.snmp === CRED.snmp, netconf = cli && !!g.netconf;
  return { icmp, snmp, cli, netconf, st: !icmp ? 'Unreachable' : cli && snmp ? netconf ? 'Managed' : 'Managed (NETCONF)' : 'Partial Collection Failure' };
}
/* LAN Automation. L.la = { st: 'run'|'stop', seed, peer, ifs, pool, len, prefix, mc, depth, t (ms), found: [{ n, st, by, hop, ip }] }
   Un voisin est trouvé s'il sort du carton, à « depth » sauts au plus, derrière un port de couche 2 du seed. */
const freeIf = i => !i || (!i.ip && !!i.mode && i.mode !== 'trunk' && !i.chan);
const laIssues = (L, seed, ifs, len) => { const r = L.R[seed], o = []; if (!r || r.pnp) return ['seed']; if (r.mtu < 9100) o.push('mtu'); if (ifs.some(i => !freeIf(r.ifs[i]))) o.push('l3'); if (!ifs.length) o.push('noif'); if (len > 25) o.push('pool'); return o; };
function laFind(L) {
  const la = L.la, out = [], seen = new Set([la.seed]), seed = L.R[la.seed]; let front = [[la.seed, la.ifs]];
  for (let k = 1; k <= la.depth; k++) {
    const next = []; for (const [n, ifs] of front) for (const l of LINKS) { const me = l.a === n ? 'a' : l.b === n ? 'b' : null; if (!me) continue; const o = me === 'a' ? l.b : l.a, mine = me === 'a' ? l.ai : l.bi, R = L.R[o]; if (!R || seen.has(o) || (ifs && !ifs.includes(mine))) continue; const p = L.R[n].ifs[mine]; if (n === la.seed && (!freeIf(p) || (p && p.shut))) continue; if (!R.pnp) continue; seen.add(o); out.push({ n: o, by: n, hop: k, st: seed.mtu < 9100 ? 'Error' : 'Discovered' }); if (seed.mtu >= 9100) next.push([o, null]); }
    front = next;
  }
  return out;
}
const task = (L, t, d) => { L.tasks.unshift({ t, d, at: Date.now() }); if (L.tasks.length > 40) L.tasks.pop(); };
const save = (L, ...n) => n.forEach(x => { L.R[x].startup = runText(L.R[x]); });
const act = {
  discover(L, names) { for (const n of names) { L.inv[n] = probe(L, n).st; if (L.inv[n] === 'Unreachable') delete L.inv[n]; } task(L, 'Discovery', names.join(', ')); compute(L); },
  laStart(L, o) {
    L.la = { st: 'run', t: 0, found: [], peer: null, prefix: 'EN-S', mc: true, depth: 2, len: 24, pool: '10.255.2.0', ...o }; const r = L.R[L.la.seed], base = ip2n(L.la.pool);
    r.vlans[1] ||= 'default'; r.dhcp = { net: n2ip(base + 64), len: 26, gw: n2ip(base + 65) }; r.ifs.Vl1 = mkIf('Vl1', { ip: r.dhcp.gw, len: 26, isis: true, desc: 'LAN Automation' }); task(L, 'LAN Automation : Start', 'Seed ' + L.la.seed); compute(L);
  },
  laStep(L, ms) { const la = L.la; if (!la || la.st !== 'run') return false; la.t += ms; const f = laFind(L), all = JSON.stringify(la.found); la.found = f.filter(x => la.t >= x.hop * 4000).map(x => ({ ...x, st: x.st === 'Error' ? 'Error' : la.t >= x.hop * 4000 + 5000 ? 'Completed' : 'In Progress' })); return JSON.stringify(la.found) !== all; },
  laStop(L) {
    const la = L.la, seed = L.R[la.seed], got = la.found.filter(x => x.st === 'Completed').map(x => x.n); la.st = 'stop'; seed.dhcp = null; delete seed.ifs.Vl1; delete seed.vlans[1];
    for (const n of got) { L.R[n].pnp = false; } // les liens de découverte deviennent des liens routés, des deux côtés
    for (const n of got) { const r = L.R[n]; B.underlay(L, r, la.mc); B.mgmt(r); r.roles = []; L.inv[n] = 'Managed'; }
    for (const l of LINKS) for (const [me, i, ip, o] of [[l.a, l.ai, l.aip, l.b], [l.b, l.bi, l.bip, l.a]]) if (me === la.seed && got.includes(o)) seed.ifs[i] = mkIf(i, { ip, len: 31, isis: true, p2p: true, pim: la.mc ? 'sparse' : null, desc: 'Fabric Physical Link' });
    if (la.mc && !seed.mc.on) B.umc(seed); compute(L); save(L, la.seed, ...got); task(L, 'LAN Automation : Stop', got.length ? got.join(', ') + ' ajoutés à l\'inventaire' : 'Aucun équipement'); compute(L);
  },
  roles(L, n, roles) { // rôles de fabric ; les trois sur un seul équipement donnent une fabric in a box
    const r = L.R[n]; r.mtu = 9100; if (roles.includes('cp')) B.cp(r); if (roles.includes('border')) B.border(L, r); if (roles.includes('edge')) B.edge(r); L.site[r.site].added = true;
    if (roles.includes('edge')) for (const v of L.site[r.site].flood) B.flood(r, POOLS[v]); const m = L.site[r.site].mcast; if (m && (roles.includes('edge') || roles.includes('border'))) B.mcast(L, r, m.vn, m.mode); if (L.site[r.site].cp === 'bgp') B.lispBgp(L, r.site);
    save(L, n); task(L, `Ajouter ${n} à la fabric « ${SITES[r.site].name} »`, 'Rôles : ' + roles.map(x => ROLE[x]).join(', ')); compute(L);
  },
  flood(L, vlan, on) { const p = POOLS[vlan], s = L.site[p.site]; s.flood = on ? [...new Set([...s.flood, vlan])] : s.flood.filter(v => v !== vlan); for (const r of members(L, p)) { if (on) B.flood(r, p); else Object.assign(r.lisp.iid[p.l2], { bum: null, arp: false, uu: false }); save(L, r.name); } task(L, `Layer 2 Flooding : ${on ? 'Enabled' : 'Disabled'}`, `${p.name}, instance ${p.l2}`); compute(L); },
  mcast(L, site, vn, mode) { for (const r of Object.values(L.R)) if (r.site === site && r.lisp && r.ifs.Lo0 && (has(r, 'border') || has(r, 'edge'))) { B.mcast(L, r, vn, mode); save(L, r.name); } L.site[site].mcast = { vn, mode }; task(L, `Multicast ${mode === 'native' ? 'natif' : 'head-end'} dans ${vn}`, SITES[site].name); compute(L); },
  transit(L, n) { B.transit(L.R[n]); L.site[L.R[n].site].transit = true; save(L, n); task(L, 'SD-Access transit', n + ' relié à TC-01'); compute(L); },
  port(L, n, p, o) { const i = L.R[n].ifs[p]; Object.assign(i, { mode: 'access', vlan: o.vlan, auth: o.auth, sgt: o.sgt || null, shut: false }); save(L, n); task(L, `Affecter le port ${p} de ${n}`, `VLAN ${o.vlan}, ${o.auth}`); compute(L); },
  ext(L, name) { const r = L.R[name]; r.pnp = false; B.mgmt(r); B.ext(L, name); L.inv[name] = 'Managed'; save(L, name, XLINKS.find(x => x.x === name).e); task(L, `Nœud étendu ${name}`, DEVS[name].x === 'policy' ? 'Policy extended node' : 'Extended node'); compute(L); },
  draft(L, s, d, c) { const p = L.polDraft ||= clone(L.pol); if (c === 'Default') delete p[s + '>' + d]; else p[s + '>' + d] = c; },
  deployPolicy(L) { if (L.polDraft) { L.pol = L.polDraft; L.polDraft = null; } task(L, 'Déployer la politique de groupe', 'Matrice transmise à ISE, puis aux nœuds'); compute(L); },
};
const tick = (L, ms) => { const n = act.laStep(L, ms); if (n) compute(L); return n; };
// ---------------------------------------------------------------- santé de la fabric (console et diagnostic)
function health(L) {
  const C = L.c, iss = [], nodes = [], add = (id, p, r, t, d) => iss.push({ id, p, r, t, d });
  for (const r of Object.values(L.R)) {
    if (r.kind === 'host' || r.pnp || has(r, 'fusion')) continue; let s = 10; const low = v => { s = Math.min(s, v); };
    if (r.isis) for (const l of LINKS) if ((l.a === r.name || l.b === r.name)) { const o = l.a === r.name ? l.b : l.a; if (L.R[o] && !L.R[o].pnp && !hop(L, r.name, o)) { low(C.adj[r.name].length ? 5 : 1); if (l.b === r.name) add(`isis-${l.a}-${l.b}`, 1, r.name, `Adjacence IS-IS absente entre ${l.a} et ${l.b}`, 'Le voisinage de l\'underlay est tombé sur ce lien.'); } }
    if (r.isis && r.mtu < 9100) { low(5); add('mtu-' + r.name, 2, r.name, `MTU système de ${r.name} inférieur à la valeur de la fabric`, `MTU relevé : ${r.mtu} octets, valeur attendue : 9100.`); }
    for (const [ip, x] of Object.entries(C.sess[r.name] || {})) if (!x.up) { low(x.tc ? 4 : 1); add(`lisp-${r.name}-${ip}`, 1, r.name, `Session LISP de ${r.name} vers ${ip} inactive`, x.tc ? 'Ce border node ne participe plus au transit SD-Access.' : 'Le nœud ne peut ni enregistrer ses équipements, ni résoudre une destination.'); }
    if (has(r, 'border')) for (const [af, l] of Object.entries(C.bgp[r.name] || {})) for (const n of l) if (!n.up) { low(4); add(`bgp-${r.name}-${af}-${n.ip}`, 1, r.name, `Session BGP de ${r.name} vers ${n.ip} inactive`, `Réseau virtuel ${af === 'default' ? 'INFRA_VN' : af}.`); }
    if (has(r, 'ext')) { const c = chan(L, XLINKS.find(x => x.x === r.name)); if (!c.ok) { low(1); add('ext-' + r.name, 1, r.name, `Nœud étendu ${r.name} injoignable`, 'Son port-channel vers l\'edge node n\'est pas formé.'); } }
    if ((C.rej[r.name] || []).length) { low(5); add('rej-' + r.name, 2, r.name, `Enregistrements LISP refusés pour ${r.name}`, `Instances concernées : ${[...new Set(C.rej[r.name].map(e => e.iid))].join(', ')}.`); }
    if (r.roles.length) nodes.push({ r: r.name, s });
  }
  return { nodes, iss: iss.sort((a, b) => a.p - b.p) };
}
// ---------------------------------------------------------------- assistants des objectifs
const api = {
  R: (L, n) => L.R[n], adj: (L, a, b) => !!hop(L, a, b), reach, sess: (L, n) => !!upCp(L, L.R[n]), tsess: (L, n) => !!upTc(L, L.R[n]), saved: (L, ...n) => n.every(x => saved(L.R[x])), probe,
  reg: (L, h, by) => { const x = L.H[h], e = x.ip + '/32'; return L.c.reg.some(z => z.h === h && z.eid === e && (!by || z.by === by)); }, reg6: (L, h) => L.c.reg.some(z => z.h === h && is6(z.eid)), regMac: (L, h) => L.c.reg.some(z => z.h === h && z.mac),
  ok: (L, a, b, size) => flow(L, a, b, { size }).ok, ok6: (L, a, b, size) => flow(L, a, L.H[b] ? L.H[b].ip6 : EXT6[b] || b, { size }).ok, why: (L, a, b, size) => flow(L, a, b, { size }).why || null, flow,
  okAll: (L, a, b) => { const x = L.c.at[a]; if (!x.ok) return false; const n = exits(L, x.r, x.iid).length; return n > 0 && [...Array(n).keys()].every(k => flow(L, a, b, { pick: k }).ok); }, // toutes les sorties, pas seulement celle du hasard
  exits: (L, h) => { const x = L.c.at[h]; return x.ok ? exits(L, x.r, x.iid) : []; }, bgp: (L, n, vrf) => { const l = (L.c.bgp[n] || {})[vrf] || []; return l.length > 0 && l.every(x => x.up); }, dflt,
  flood, asm, ssm, mflow, stream: L => L.streams.every(s => s.rcv.every(h => mflow(L, s, h).ok)), mode: (L, s, h) => mflow(L, s, h).mode || null, rate: (L, n, ifn) => L.c.load[n + '|' + ifn] || 0, sgtOf, whatIf, chan: (L, x) => chan(L, XLINKS.find(z => z.x === x)), pimAdj,
  saw: (L, re, r) => L.ev.some(e => (!r || e.r === r) && re.test(e.cmd || '')), ev: (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e))), act, compute, clone,
};
Object.assign(NS, { ip2n, n2ip, len2mask, bits, netOf, netStr, inNet, exp6, norm6, net6, is6, two, pad, lpad, clone, stamp, age, hash, normIf, longIf, mkIf, FAS, TKEY, TC_LO, GRP, SITES, VNS, POOLS, poolsOf, SGT, DEVS, ROLE, LINKS, XLINKS, HOSTS, EXT, EXT6, HANDOFF, CRED, B, has, loOf, dev, byLo, owns, createLab, snapshot, restore, copy, whatIf, compute, upIf, chan, PROTO, path, hop, reach, pimAdj, nearRp, rpNodes, msdpUp, asm, ssm, attach, sgtOf, dflt, upCp, upTc, knows, find, exits, contract, FAIL, flood, flow, isSsm, coreGrp, mflow, runText, sortIfs, saved, probe, laIssues, laFind, freeIf, act, tick, task, save, health, say, members, netId, api });
})(typeof window !== 'undefined' ? window : globalThis);

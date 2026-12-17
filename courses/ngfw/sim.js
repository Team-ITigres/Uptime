/* Uptime · Pare-feu nouvelle génération — simulateur de fw01 (PA-3410, PAN-OS 12.1, simulé). Sans DOM.
   - Configuration candidate / active : L.run (active) + L.pend (modifications en attente, chacune signée par un administrateur).
     La candidate est rejouée à la demande (L.cand()). Le commit valide, applique tout ou partie (commit partiel par admin).
   - Moteur de décision : zones (interface d'entrée, route de sortie après NAT), NAT (premier match, pré-NAT), politique de sécurité
     (premier match, pré-NAT IP / post-NAT zone, App-ID, application-default, User-ID, catégorie d'URL), règles par défaut,
     profils de sécurité (journaux Threat / URL), déchiffrement (Forward Proxy, exclusions).
   - Générateur de trafic d'Aurora (graine déterministe par minute) → journaux Traffic, Threat, URL, Decryption, System, Configuration.
   Tout est exposé dans window.FW. */
(function (G) {
'use strict';
const FW = G.FW = {};
const MIN = 60000, H = 60 * MIN, D = 24 * H;
const T0 = Date.UTC(2026, 11, 8, 10, 0, 0); // mardi 8 décembre 2026, 10:00 (heure locale du pare-feu)
const pad = n => String(n).padStart(2, '0');
const dt = t => { const d = new Date(t); return `${d.getUTCFullYear()}/${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`; };
const clone = o => JSON.parse(JSON.stringify(o));
const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = seed => { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const uuid = s => { const h = [hash(s), hash(s + 'x'), hash(s + 'y'), hash(s + 'z')].map(x => x.toString(16).padStart(8, '0')).join(''); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`; };
FW.util = { MIN, H, D, T0, pad, dt, clone, hash, rng, uuid };
FW.ME = 'quentin';
FW.VERSION = { model: 'PA-3410', sw: '12.1.8', gp: '6.3.3-h11', app: '9071-9894', threat: '9071-9894', av: '5390-5911', wildfire: '1014752-1019127', url: '20261208.20114', serial: '024101009876', mgt: '10.99.0.254' };

// ===================================================================== adresses IP
const ip2n = s => { const p = String(s).split('.').map(Number); if (p.length !== 4 || p.some(x => !(x >= 0 && x <= 255) || isNaN(x))) return null; return ((p[0] << 24) >>> 0) + (p[1] << 16) + (p[2] << 8) + p[3]; };
const n2ip = n => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255].join('.');
const isIP = s => /^\d{1,3}(\.\d{1,3}){3}$/.test(s) && ip2n(s) != null;
const isCIDR = s => { const m = /^(\d{1,3}(?:\.\d{1,3}){3})\/(\d{1,2})$/.exec(s); return !!m && ip2n(m[1]) != null && +m[2] <= 32; };
const isRange = s => { const m = /^(\d{1,3}(?:\.\d{1,3}){3})-(\d{1,3}(?:\.\d{1,3}){3})$/.exec(s); return !!m && ip2n(m[1]) != null && ip2n(m[2]) != null; };
// intervalle [a, b] couvert par une valeur littérale (IP, CIDR, plage)
const span = s => {
  s = String(s).trim();
  if (isIP(s)) { const n = ip2n(s); return [n, n]; }
  if (isCIDR(s)) { const [a, l] = s.split('/'); const len = +l; const mask = len === 0 ? 0 : (0xFFFFFFFF << (32 - len)) >>> 0; const base = (ip2n(a) & mask) >>> 0; return [base, (base + (len === 0 ? 0xFFFFFFFF : (2 ** (32 - len) - 1))) >>> 0]; }
  if (isRange(s)) { const [a, b] = s.split('-'); return [ip2n(a), ip2n(b)]; }
  return null;
};
const inSpan = (ip, sp) => { const n = typeof ip === 'number' ? ip : ip2n(ip); return n != null && sp && n >= sp[0] && n <= sp[1]; };
const ipOf = cidr => String(cidr || '').split('/')[0];
const netOf = cidr => { const sp = span(cidr); if (!sp) return ''; return `${n2ip(sp[0])}/${cidr.split('/')[1]}`; };
FW.ip = { ip2n, n2ip, isIP, isCIDR, isRange, span, inSpan, ipOf, netOf };

// ===================================================================== catalogues App-ID, catégories d'URL
// [catégorie, sous-catégorie, technologie, risque, ports par défaut, dépend de / utilise implicitement]
const APPS = {
  'ssl': ['networking', 'encrypted-tunnel', 'browser-based', 4, ['tcp/443'], []],
  'web-browsing': ['general-internet', 'internet-utility', 'browser-based', 4, ['tcp/80'], []],
  'dns': ['networking', 'infrastructure', 'network-protocol', 3, ['tcp/53', 'udp/53'], []],
  'ntp': ['networking', 'infrastructure', 'network-protocol', 2, ['udp/123'], []],
  'ping': ['networking', 'ip-protocol', 'network-protocol', 2, ['icmp'], []],
  'traceroute': ['networking', 'ip-protocol', 'network-protocol', 3, ['udp/33434-33534'], []],
  'ssh': ['networking', 'remote-access', 'client-server', 4, ['tcp/22'], []],
  'ms-rdp': ['networking', 'remote-access', 'client-server', 4, ['tcp/3389'], []],
  'snmp': ['networking', 'infrastructure', 'network-protocol', 2, ['udp/161', 'udp/162'], []],
  'syslog': ['networking', 'infrastructure', 'network-protocol', 1, ['udp/514'], []],
  'ldap': ['networking', 'infrastructure', 'network-protocol', 2, ['tcp/389', 'udp/389'], []],
  'kerberos': ['networking', 'infrastructure', 'network-protocol', 1, ['tcp/88', 'udp/88'], []],
  'msrpc-base': ['networking', 'infrastructure', 'client-server', 3, ['tcp/135'], []],
  'ms-ds-smb': ['business-systems', 'storage-backup', 'client-server', 3, ['tcp/445', 'tcp/139'], []],
  'mssql-db': ['business-systems', 'database', 'client-server', 3, ['tcp/1433'], []],
  'radius': ['networking', 'infrastructure', 'network-protocol', 1, ['udp/1812', 'udp/1813'], []],
  'dhcp': ['networking', 'infrastructure', 'network-protocol', 2, ['udp/67', 'udp/68'], []],
  'ms-update': ['business-systems', 'software-update', 'client-server', 1, ['tcp/80', 'tcp/443'], ['ssl', 'web-browsing']],
  'paloalto-updates': ['business-systems', 'software-update', 'client-server', 1, ['tcp/443'], ['ssl']],
  'panos-web-interface': ['networking', 'infrastructure', 'browser-based', 2, ['tcp/443', 'tcp/80'], ['ssl', 'web-browsing']],
  'panos-global-protect': ['networking', 'encrypted-tunnel', 'client-server', 2, ['tcp/443'], ['ssl']],
  'ms-office365-base': ['collaboration', 'office-programs', 'browser-based', 2, ['tcp/443'], ['ssl', 'web-browsing']],
  'ms-teams': ['collaboration', 'voip-video', 'client-server', 2, ['tcp/443', 'udp/3478-3481'], ['ssl', 'web-browsing']],
  'zoom': ['collaboration', 'voip-video', 'client-server', 3, ['tcp/443', 'tcp/8801', 'udp/8801'], ['ssl']],
  'google-base': ['general-internet', 'internet-utility', 'browser-based', 4, ['tcp/80', 'tcp/443'], ['ssl', 'web-browsing']],
  'youtube-base': ['media', 'photo-video', 'browser-based', 4, ['tcp/80', 'tcp/443'], ['ssl', 'web-browsing']],
  'facebook-base': ['collaboration', 'social-networking', 'browser-based', 4, ['tcp/80', 'tcp/443'], ['ssl', 'web-browsing']],
  'facebook-chat': ['collaboration', 'instant-messaging', 'browser-based', 3, ['tcp/80', 'tcp/443'], ['facebook-base']],
  'linkedin-base': ['collaboration', 'social-networking', 'browser-based', 3, ['tcp/443'], ['ssl', 'web-browsing']],
  'openai-chatgpt': ['general-internet', 'internet-utility', 'browser-based', 3, ['tcp/443'], ['ssl']],
  'dropbox-base': ['general-internet', 'file-sharing', 'browser-based', 4, ['tcp/443'], ['ssl', 'web-browsing']],
  'dropbox-uploading': ['general-internet', 'file-sharing', 'browser-based', 4, ['tcp/443'], ['dropbox-base']],
  'github-base': ['business-systems', 'software-development', 'browser-based', 2, ['tcp/443'], ['ssl', 'web-browsing']],
  'bittorrent': ['general-internet', 'file-sharing', 'peer-to-peer', 5, ['tcp/6881-6889', 'udp/6881-6889'], []],
  'tor': ['networking', 'encrypted-tunnel', 'peer-to-peer', 5, ['tcp/9001', 'tcp/443'], []],
  'ftp': ['general-internet', 'file-sharing', 'client-server', 5, ['tcp/21'], []],
  'smtp-base': ['collaboration', 'email', 'client-server', 5, ['tcp/25', 'tcp/587'], []],
  'quic': ['networking', 'encrypted-tunnel', 'browser-based', 4, ['udp/443'], []],
  'ipsec-esp-udp': ['networking', 'encrypted-tunnel', 'network-protocol', 2, ['udp/4501'], []],
};
// sépare « dépend de » (avertissement au commit si absent) et « utilise implicitement » (autorisé d'office : ssl, web-browsing)
for (const d of Object.values(APPS)) { const all = d[5]; d[5] = all.filter(x => x !== 'ssl' && x !== 'web-browsing'); d[6] = all.filter(x => x === 'ssl' || x === 'web-browsing'); }
FW.APPS = APPS;
// pseudo-applications des journaux (jamais utilisables dans une règle, sauf unknown-*)
FW.PSEUDO = { 'incomplete': 'Handshake TCP non terminé, ou pas assez de données après le handshake.', 'insufficient-data': 'Pas assez de données pour identifier l\'application (peu de paquets, souvent des sondes).', 'not-applicable': 'Session bloquée par une règle avant que l\'application ne soit identifiée (règle sur ports ou zones).', 'unknown-tcp': 'Trafic TCP qu\'aucune signature ne reconnaît.', 'unknown-udp': 'Trafic UDP qu\'aucune signature ne reconnaît.' };
FW.APPDESC = {
  'ssl': 'TLS/SSL générique : chiffré, App-ID voit le SNI et le certificat.', 'web-browsing': 'Navigation HTTP en clair.', 'ms-ds-smb': 'Partages de fichiers Windows (SMB).', 'ms-rdp': 'Bureau à distance Microsoft.',
  'bittorrent': 'Pair-à-pair : contourne les ports, risque 5.', 'tor': 'Réseau d\'anonymisation Tor.', 'ms-teams': 'Microsoft Teams (messagerie, appels, réunions).', 'openai-chatgpt': 'ChatGPT (IA générative).',
  'panos-web-interface': 'Interface web d\'administration PAN-OS.', 'facebook-chat': 'Messagerie de Facebook : n\'est identifiée qu\'après facebook-base, et seulement si le trafic est déchiffré.',
};
const CATS = ['abortion', 'abused-drugs', 'adult', 'alcohol-and-tobacco', 'artificial-intelligence', 'auctions', 'business-and-economy', 'command-and-control', 'computer-and-internet-info', 'content-delivery-networks', 'copyright-infringement', 'cryptocurrency', 'dating', 'dynamic-dns', 'educational-institutions', 'encrypted-dns', 'entertainment-and-arts', 'extremism', 'financial-services', 'gambling', 'games', 'government', 'grayware', 'hacking', 'health-and-medicine', 'high-risk', 'home-and-garden', 'hunting-and-fishing', 'insufficient-content', 'internet-communications-and-telephony', 'internet-portals', 'job-search', 'legal', 'low-risk', 'malware', 'medium-risk', 'military', 'motor-vehicles', 'music', 'newly-registered-domain', 'news', 'not-resolved', 'nudity', 'online-storage-and-backup', 'parked', 'peer-to-peer', 'personal-sites-and-blogs', 'philosophy-and-political-advocacy', 'phishing', 'private-ip-addresses', 'proxy-avoidance-and-anonymizers', 'questionable', 'ransomware', 'real-estate', 'real-time-detection', 'recreation-and-hobbies', 'reference-and-research', 'religion', 'scanning-activity', 'search-engines', 'sex-education', 'shareware-and-freeware', 'shopping', 'social-networking', 'society', 'sports', 'stock-advice-and-tools', 'streaming-media', 'swimsuits-and-intimate-apparel', 'training-and-tools', 'translation', 'travel', 'unknown', 'weapons', 'web-advertisements', 'web-based-email', 'web-hosting'];
FW.CATS = CATS;
FW.RISKY = ['command-and-control', 'grayware', 'malware', 'phishing', 'ransomware'];
// profils prédéfinis (lecture seule)
FW.PREDEF = {
  virus: { default: { desc: 'Action par défaut des signatures ; décodeurs http, http2, ftp, smb : reset-both ; smtp, imap, pop3 : alert.' } },
  spyware: { default: { desc: 'Critique, élevé, moyen : action par défaut de la signature ; faible et informatif : désactivé. DNS Security : sinkhole des domaines C2.' }, strict: { desc: 'Critique, élevé, moyen : reset-both ; faible : action par défaut. DNS Security : sinkhole. Recommandé.' } },
  vuln: { default: { desc: 'Critique, élevé, moyen : action par défaut ; faible et informatif : désactivé.' }, strict: { desc: 'Critique, élevé, moyen : reset-both ; faible, informatif : action par défaut. Recommandé.' } },
  url: { default: { desc: 'Bloque abused-drugs, adult, command-and-control, gambling, grayware, hacking, malware, phishing, ransomware, questionable, weapons ; alerte sur le reste.' } },
  file: { 'basic file blocking': { desc: 'Alerte sur tous les types, bloque les types dangereux courants (bat, chm, hta, msi, pif, scr…).' }, 'strict file blocking': { desc: 'Bloque en plus les exécutables (exe, dll), cpl, encrypted-rar, encrypted-zip, ps1, vbe…' } },
  wildfire: { default: { desc: 'Envoie tous les types de fichiers inconnus au cloud WildFire public, dans les deux sens.' } },
  decryption: { default: { desc: 'Profil vide : aucune vérification de certificat. À ne pas utiliser tel quel.' } },
};
FW.PREDEF.url.default.block = ['abused-drugs', 'adult', 'command-and-control', 'gambling', 'grayware', 'hacking', 'malware', 'phishing', 'ransomware', 'questionable', 'weapons'];

// ===================================================================== annuaire, hôtes, sites
FW.DOMAIN = 'aurora';
const USERS = {
  'aurora\\quentin': { name: 'Quentin (admin réseau)', groups: ['grp-admins-reseau', 'grp-it', 'grp-utilisateurs'] },
  'aurora\\marion.l': { name: 'Marion Lefèvre (admin systèmes)', groups: ['grp-admins-systemes', 'grp-it', 'grp-utilisateurs'] },
  'aurora\\julien.r': { name: 'Julien Roche (support)', groups: ['grp-support', 'grp-it', 'grp-utilisateurs'] },
  'aurora\\claire.dubois': { name: 'Claire Dubois (comptabilité)', groups: ['grp-compta', 'grp-utilisateurs'] },
  'aurora\\thomas.girard': { name: 'Thomas Girard (commercial)', groups: ['grp-commercial', 'grp-utilisateurs'] },
  'aurora\\sophie.bernard': { name: 'Sophie Bernard (RH)', groups: ['grp-rh', 'grp-utilisateurs'] },
  'aurora\\lea.marchand': { name: 'Léa Marchand (marketing)', groups: ['grp-marketing', 'grp-utilisateurs'] },
  'aurora\\karim.haddad': { name: 'Karim Haddad (commercial, itinérant)', groups: ['grp-commercial', 'grp-utilisateurs'] },
};
FW.USERS = USERS;
FW.GROUPS = ['grp-admins-reseau', 'grp-admins-systemes', 'grp-it', 'grp-support', 'grp-compta', 'grp-commercial', 'grp-rh', 'grp-marketing', 'grp-utilisateurs'];
FW.groupDN = g => `cn=${g},ou=groupes,dc=aurora,dc=local`;
// mappages IP → utilisateur (agent sans agent / surveillance des DC, et GlobalProtect)
FW.IDMAP = [
  ['10.10.2.15', 'aurora\\quentin', 'AD'], ['10.10.2.16', 'aurora\\marion.l', 'AD'], ['10.10.2.31', 'aurora\\julien.r', 'AD'], ['10.10.1.87', 'aurora\\claire.dubois', 'AD'],
  ['10.10.1.42', 'aurora\\thomas.girard', 'AD'], ['10.10.1.55', 'aurora\\sophie.bernard', 'AD'], ['10.10.1.120', 'aurora\\lea.marchand', 'AD'],
  ['10.50.0.12', 'aurora\\quentin', 'GP'], ['10.50.0.27', 'aurora\\karim.haddad', 'GP'],
];
FW.HOSTS = {
  '10.20.0.10': 'SRV-AD01', '10.20.0.11': 'SRV-AD02', '10.20.0.20': 'SRV-FICHIERS01', '10.20.0.30': 'SRV-ERP01', '10.20.0.40': 'SRV-NETBOX01', '10.20.0.45': 'SRV-CENTREON01', '10.20.0.50': 'SRV-BACKUP01',
  '10.99.0.2': 'SW-CORE01', '10.99.0.3': 'SW-ACCES-01', '10.99.0.5': 'WLC-01', '10.99.0.21': 'HV-NODE01', '10.99.0.254': 'fw01 (MGT)', '172.16.10.10': 'WEB-BILLETTERIE', '10.40.0.20': 'IMP-RDC-01',
  '10.10.2.15': 'PC-QUENTIN', '10.10.2.16': 'PC-MARION', '10.10.2.31': 'PC-SUPPORT-02', '10.10.1.87': 'PC-COMPTA-07', '10.10.1.42': 'PC-COM-12', '10.10.1.55': 'PC-RH-03', '10.10.1.120': 'PC-MKT-05',
};
// sites Internet : [fqdn, ip, catégorie]
FW.SITES = {
  bank: ['www.credit-aurora-banque.fr', '198.51.100.31', 'financial-services'], doctolib: ['www.doctolib.fr', '198.51.100.33', 'health-and-medicine'], ameli: ['www.ameli.fr', '198.51.100.34', 'health-and-medicine'],
  lequipe: ['www.lequipe.fr', '192.0.2.40', 'sports'], news: ['www.lemonde.fr', '192.0.2.41', 'news'], m365: ['login.microsoftonline.com', '20.190.159.4', 'computer-and-internet-info'],
  outlook: ['outlook.office.com', '52.97.146.18', 'web-based-email'], teams: ['teams.microsoft.com', '52.113.194.132', 'internet-communications-and-telephony'], sharepoint: ['aurorasport.sharepoint.com', '13.107.136.10', 'online-storage-and-backup'],
  youtube: ['www.youtube.com', '142.250.75.238', 'streaming-media'], facebook: ['www.facebook.com', '157.240.202.35', 'social-networking'], linkedin: ['www.linkedin.com', '13.107.42.14', 'social-networking'],
  google: ['www.google.fr', '142.250.179.99', 'search-engines'], chatgpt: ['chatgpt.com', '104.18.32.47', 'artificial-intelligence'], github: ['github.com', '140.82.121.4', 'computer-and-internet-info'],
  shop: ['www.leboncoin.fr', '192.0.2.60', 'shopping'], poker: ['www.poker-royal-casino.example', '192.0.2.66', 'gambling'], dropbox: ['www.dropbox.com', '162.125.64.18', 'online-storage-and-backup'],
  c2: ['update-sync-cdn.com', '192.0.2.200', 'command-and-control'], phish: ['urssaf-regularisation-paiement.com', '192.0.2.201', 'phishing'], winupd: ['download.windowsupdate.com', '13.107.4.50', 'computer-and-internet-info'],
  offsite: ['sauvegarde.externe-cloud.example', '198.51.100.50', 'online-storage-and-backup'], psp: ['api.paiement-psp.example', '198.51.100.80', 'financial-services'], fournisseur: ['portail.fournisseur-textile.example', '192.0.2.77', 'business-and-economy'],
  quad9: ['dns.quad9.net', '9.9.9.9', 'computer-and-internet-info'], pan: ['updates.paloaltonetworks.com', '35.186.202.45', 'computer-and-internet-info'],
};
FW.siteByIP = ip => Object.values(FW.SITES).find(s => s[1] === ip);
FW.PUBLIC = { fw: '203.0.113.2', gw: '203.0.113.1', billetterie: '203.0.113.3' };

// ===================================================================== configuration de départ
const rule = (name, o) => Object.assign({ name, uuid: uuid('sec-' + name), tags: [], type: 'universal', desc: '', from: ['any'], to: ['any'], src: ['any'], srcNeg: false, user: ['any'], srcDev: ['any'], dst: ['any'], dstNeg: false, dstDev: ['any'], app: ['any'], svc: ['application-default'], url: ['any'], action: 'allow', icmpUnreach: false, profType: 'none', group: '', prof: {}, logStart: false, logEnd: true, logFwd: '', disabled: false, schedule: '' }, o);
const natRule = (name, o) => Object.assign({ name, uuid: uuid('nat-' + name), tags: [], desc: '', from: ['any'], to: 'any', toIf: 'any', svc: 'any', src: ['any'], dst: ['any'], snat: { type: 'none' }, dnat: { type: 'none' }, disabled: false, bidir: false }, o);
const decRule = (name, o) => Object.assign({ name, uuid: uuid('dec-' + name), tags: [], desc: '', from: ['any'], to: ['any'], src: ['any'], user: ['any'], dst: ['any'], svc: 'any', url: ['any'], action: 'decrypt', type: 'ssl-forward-proxy', profile: 'default', logOk: false, logFail: true, disabled: false }, o);
FW.mk = { rule, natRule, decRule };
function baseConfig() {
  return {
    ifaces: [
      { name: 'ethernet1/1', type: 'layer3', ip: ['203.0.113.2/29'], mgmt: '', comment: 'Lien fibre FAI (Internet)', speed: '1000/full/up' },
      { name: 'ethernet1/2', type: 'layer3', ip: [], mgmt: '', comment: 'Trunk 802.1Q vers SW-CORE01', speed: '10000/full/up' },
      { name: 'ethernet1/2.10', type: 'layer3', parent: 'ethernet1/2', tag: 10, ip: ['10.10.0.1/22'], mgmt: 'Ping-Only', comment: 'VLAN 10 Utilisateurs' },
      { name: 'ethernet1/2.20', type: 'layer3', parent: 'ethernet1/2', tag: 20, ip: ['10.20.0.1/24'], mgmt: 'Ping-Only', comment: 'VLAN 20 Serveurs' },
      { name: 'ethernet1/2.30', type: 'layer3', parent: 'ethernet1/2', tag: 30, ip: ['10.30.0.1/24'], mgmt: '', comment: 'VLAN 30 Wi-Fi invités' },
      { name: 'ethernet1/2.99', type: 'layer3', parent: 'ethernet1/2', tag: 99, ip: ['10.99.0.1/24'], mgmt: 'Ping-Only', comment: 'VLAN 99 Administration' },
      { name: 'ethernet1/3', type: 'layer3', ip: ['172.16.10.1/24'], mgmt: '', comment: 'DMZ', speed: '1000/full/up' },
      { name: 'ethernet1/4', type: 'none', ip: [], mgmt: '', comment: '', speed: 'ukn/ukn/down' },
      { name: 'tunnel.1', type: 'tunnel', ip: [], mgmt: '', comment: 'GlobalProtect (pool 10.50.0.0/22)' },
    ],
    zones: [
      { name: 'untrust', type: 'layer3', ifaces: ['ethernet1/1'], userId: false, zpp: 'ZP-Internet', logSetting: '' },
      { name: 'trust', type: 'layer3', ifaces: ['ethernet1/2.10'], userId: true, zpp: '', logSetting: '' },
      { name: 'servers', type: 'layer3', ifaces: ['ethernet1/2.20'], userId: false, zpp: '', logSetting: '' },
      { name: 'guests', type: 'layer3', ifaces: ['ethernet1/2.30'], userId: false, zpp: '', logSetting: '' },
      { name: 'mgmt', type: 'layer3', ifaces: ['ethernet1/2.99'], userId: false, zpp: '', logSetting: '' },
      { name: 'dmz', type: 'layer3', ifaces: ['ethernet1/3'], userId: false, zpp: '', logSetting: '' },
      { name: 'vpn', type: 'layer3', ifaces: ['tunnel.1'], userId: false, zpp: '', logSetting: '' },
    ],
    vr: { name: 'default', ifaces: ['ethernet1/1', 'ethernet1/2.10', 'ethernet1/2.20', 'ethernet1/2.30', 'ethernet1/2.99', 'ethernet1/3', 'tunnel.1'], routes: [{ name: 'Default-Internet', dest: '0.0.0.0/0', nh: '203.0.113.1', iface: 'ethernet1/1', metric: 10 }] },
    mgmtProfiles: [{ name: 'Ping-Only', svc: ['ping'] }],
    addr: [
      ['H-SRV-AD01', '10.20.0.10', 'Contrôleur de domaine'], ['H-SRV-AD02', '10.20.0.11', 'Contrôleur de domaine'], ['H-SRV-FICHIERS01', '10.20.0.20', 'Serveur de fichiers'], ['H-SRV-ERP01', '10.20.0.30', 'ERP (web + SQL)'],
      ['H-SRV-NETBOX01', '10.20.0.40', 'NetBox'], ['H-SRV-CENTREON01', '10.20.0.45', 'Supervision Centreon'], ['H-SRV-BACKUP01', '10.20.0.50', 'Sauvegardes'], ['H-SW-CORE01', '10.99.0.2', 'Switch cœur'],
      ['H-WEB-BILLETTERIE', '172.16.10.10', 'Site de billetterie (DMZ)'], ['NET-SERVERS', '10.20.0.0/24', 'VLAN 20'], ['NET-MGMT', '10.99.0.0/24', 'VLAN 99'], ['NET-GUESTS', '10.30.0.0/24', 'VLAN 30 invités'], ['NET-VPN-POOL', '10.50.0.0/22', 'Pool GlobalProtect'],
    ].map(([name, v, desc]) => ({ name, type: 'ip-netmask', value: v, desc, tags: [] })),
    addrGroups: [{ name: 'AG-DC', members: ['H-SRV-AD01', 'H-SRV-AD02'], desc: 'Contrôleurs de domaine', tags: [] }],
    svc: [{ name: 'tcp-8443', proto: 'tcp', port: '8443', desc: '' }],
    svcGroups: [],
    tags: [{ name: 'Internet', color: 'blue' }, { name: 'Interne', color: 'green' }, { name: 'Invités', color: 'orange' }, { name: 'Admin', color: 'red' }, { name: 'Legacy', color: 'gray' }],
    appGroups: [], appFilters: [],
    urlProfiles: [], virusProfiles: [], spywareProfiles: [], vulnProfiles: [], fileProfiles: [], wfProfiles: [], decProfiles: [], profileGroups: [],
    security: [
      rule('Users-Internet-Old', { tags: ['Internet', 'Legacy'], desc: 'Accès Internet provisoire posé à l\'installation (2023). À remplacer.', from: ['trust'], to: ['untrust'], svc: ['any'] }),
      rule('Users-Servers-All', { tags: ['Interne'], desc: 'Accès des postes aux serveurs (tout).', from: ['trust'], to: ['servers'], svc: ['any'] }),
      rule('Deny-RDP-Servers', { tags: ['Interne'], desc: 'Pas de Bureau à distance des postes vers les serveurs (passer par le bastion).', from: ['trust'], to: ['servers'], app: ['ms-rdp'], action: 'deny' }),
      rule('Users-Mgmt', { tags: ['Admin'], desc: 'Accès au VLAN d\'administration.', from: ['trust'], to: ['mgmt'], svc: ['any'] }),
      rule('VPN-Servers', { tags: ['Interne'], desc: 'Nomades GlobalProtect vers les serveurs.', from: ['vpn'], to: ['servers'], app: ['dns', 'kerberos', 'ldap', 'ms-ds-smb', 'msrpc-base', 'ssl', 'web-browsing'] }),
      rule('VPN-Internet', { tags: ['Internet'], desc: 'Tunnel complet : Internet des nomades.', from: ['vpn'], to: ['untrust'], app: ['ms-office365-base', 'ms-teams', 'ssl', 'web-browsing'] }),
      rule('Servers-Updates', { tags: ['Internet'], desc: 'Mises à jour, DNS et NTP des serveurs.', from: ['servers'], to: ['untrust'], app: ['dns', 'ms-update', 'ntp', 'paloalto-updates'] }),
      rule('Centreon-Supervision', { tags: ['Admin'], desc: 'Supervision des équipements réseau par Centreon.', from: ['servers'], to: ['mgmt'], src: ['H-SRV-CENTREON01'], app: ['ping', 'snmp', 'ssh'] }),
      rule('Guests-Any', { tags: ['Invités'], desc: 'Wi-Fi invités.', from: ['guests'], to: ['any'], svc: ['any'], logEnd: false }),
    ],
    nat: [natRule('NAT-Internet', { desc: 'Sortie Internet (PAT sur l\'adresse de ethernet1/1).', from: ['trust', 'servers', 'dmz', 'vpn'], to: 'untrust', snat: { type: 'dynamic-ip-and-port', mode: 'interface', iface: 'ethernet1/1', ip: '203.0.113.2/29' } })],
    decrypt: [],
    defaults: { 'intrazone-default': { action: 'allow', logEnd: false, logStart: false, group: '' }, 'interzone-default': { action: 'deny', logEnd: false, logStart: false, group: '' } },
    certs: [
      { name: 'Aurora-Root-CA', cn: 'Aurora Root CA', issuer: 'Aurora-Root-CA', ca: true, key: true, alg: 'RSA 4096', expires: '2035/03/14', fwdTrust: false, fwdUntrust: false, trustedRoot: true, usage: 'Autorité racine d\'Aurora (certificats GlobalProtect, Wi-Fi 802.1X)' },
      { name: 'GP-Portal-Cert', cn: 'vpn.aurora-sport.fr', issuer: 'Aurora-Root-CA', ca: false, key: true, alg: 'RSA 2048', expires: '2027/06/02', fwdTrust: false, fwdUntrust: false, trustedRoot: false, usage: 'Portail et passerelle GlobalProtect' },
      { name: 'Radius-WiFi', cn: 'nps.aurora.local', issuer: 'Aurora-Root-CA', ca: false, key: false, alg: 'RSA 2048', expires: '2027/01/20', fwdTrust: false, fwdUntrust: false, trustedRoot: false, usage: 'Importé (sans clé privée)' },
    ],
    decExcl: [],
    userId: { cie: true, cieTenant: 'aurora-sport.fr (Entra ID)', servers: ['SRV-AD01 (10.20.0.10)', 'SRV-AD02 (10.20.0.11)'] },
  };
}
FW.baseConfig = baseConfig;
// historique d'utilisation des règles de départ (90 jours)
const BASEUSE = { 'Users-Internet-Old': [1824311, 0, 2], 'Users-Servers-All': [902118, 0, 2], 'Deny-RDP-Servers': [0, null, 2], 'Users-Mgmt': [10422, 0, 2], 'VPN-Servers': [55210, 0, 2], 'VPN-Internet': [81002, 0, 2], 'Servers-Updates': [210334, 0, 2], 'Centreon-Supervision': [388012, 0, 2], 'Guests-Any': [140211, 0, 2], 'NAT-Internet': [2410020, 0, 2] };

// ===================================================================== opérations sur la configuration (rejouables)
const KINDS = { addr: 'addr', addrGroup: 'addrGroups', svc: 'svc', svcGroup: 'svcGroups', tag: 'tags', appGroup: 'appGroups', appFilter: 'appFilters', urlProfile: 'urlProfiles', virusProfile: 'virusProfiles', spywareProfile: 'spywareProfiles', vulnProfile: 'vulnProfiles', fileProfile: 'fileProfiles', wfProfile: 'wfProfiles', decProfile: 'decProfiles', profileGroup: 'profileGroups', zone: 'zones', iface: 'ifaces', cert: 'certs', route: 'vr.routes', decExcl: 'decExcl', mgmtProfile: 'mgmtProfiles' };
FW.KINDS = KINDS;
const listOf = (cfg, kind) => { const p = KINDS[kind]; if (!p) throw new Error('kind ' + kind); return p === 'vr.routes' ? cfg.vr.routes : cfg[p]; };
FW.listOf = listOf;
const RB = { security: 'security', nat: 'nat', decrypt: 'decrypt' };
const mkRule = (rb, name, o) => rb === 'nat' ? natRule(name, o) : rb === 'decrypt' ? decRule(name, o) : rule(name, o);
function applyOp(cfg, op) {
  const a = op.a || {};
  switch (op.op) {
    case 'rule.set': { const L = cfg[RB[a.rb]]; const i = L.findIndex(r => r.name === (a.orig || a.rule.name)); const r = mkRule(a.rb, a.rule.name, clone(a.rule)); if (i >= 0) { r.uuid = L[i].uuid; L[i] = r; } else { if (a.at === 'top') L.unshift(r); else L.push(r); } return; }
    case 'rule.patch': { const L = cfg[RB[a.rb]]; let r = L.find(x => x.name === a.name); if (!r) { r = mkRule(a.rb, a.name, {}); if (a.rb === 'security') { r.from = []; r.to = []; r.src = []; r.dst = []; r.app = []; r.svc = []; r.user = ['any']; r.action = ''; r.logEnd = true; } L.push(r); } Object.assign(r, clone(a.patch)); return; }
    case 'rule.del': { const k = RB[a.rb]; cfg[k] = cfg[k].filter(r => !a.names.includes(r.name)); return; }
    case 'rule.rename': { const r = cfg[RB[a.rb]].find(x => x.name === a.name); if (r) r.name = a.to; return; }
    case 'rule.move': {
      const L = cfg[RB[a.rb]]; const i = L.findIndex(r => r.name === a.name); if (i < 0) return; const [r] = L.splice(i, 1);
      let j = a.where === 'top' ? 0 : a.where === 'bottom' ? L.length : a.where === 'up' ? Math.max(0, i - 1) : a.where === 'down' ? Math.min(L.length, i + 1) : (() => { const k = L.findIndex(x => x.name === a.ref); return k < 0 ? i : a.where === 'before' ? k : k + 1; })();
      L.splice(j, 0, r); return;
    }
    case 'rule.enable': { for (const r of cfg[RB[a.rb]]) if (a.names.includes(r.name)) r.disabled = !!a.disabled; return; }
    case 'default.set': { Object.assign(cfg.defaults[a.name], clone(a.patch)); return; }
    case 'default.revert': { cfg.defaults[a.name] = a.name === 'intrazone-default' ? { action: 'allow', logEnd: false, logStart: false, group: '' } : { action: 'deny', logEnd: false, logStart: false, group: '' }; return; }
    case 'obj.set': {
      const L = listOf(cfg, a.kind); const i = L.findIndex(o => o.name === (a.orig || a.obj.name)); const o = clone(a.obj);
      if (i >= 0) { L[i] = Object.assign({}, a.merge ? L[i] : {}, o); } else L.push(o);
      if (a.orig && a.orig !== o.name) renameRefs(cfg, a.kind, a.orig, o.name);
      return;
    }
    case 'obj.del': { const p = KINDS[a.kind]; if (p === 'vr.routes') cfg.vr.routes = cfg.vr.routes.filter(o => !a.names.includes(o.name)); else cfg[p] = cfg[p].filter(o => !a.names.includes(o.name)); if (a.kind === 'iface') { for (const z of cfg.zones) z.ifaces = z.ifaces.filter(x => !a.names.includes(x)); cfg.vr.ifaces = cfg.vr.ifaces.filter(x => !a.names.includes(x)); } return; }
    case 'zone.iface': { // place une interface dans une zone (et la retire des autres)
      for (const z of cfg.zones) z.ifaces = z.ifaces.filter(x => x !== a.iface);
      if (a.zone) { const z = cfg.zones.find(x => x.name === a.zone); if (z) z.ifaces.push(a.iface); }
      return;
    }
    case 'vr.iface': { cfg.vr.ifaces = cfg.vr.ifaces.filter(x => x !== a.iface); if (a.on) cfg.vr.ifaces.push(a.iface); return; }
    case 'cert.flag': { for (const c of cfg.certs) { if (a.flag === 'fwdTrust' && a.on) c.fwdTrust = false; if (a.flag === 'fwdUntrust' && a.on) c.fwdUntrust = false; } const c = cfg.certs.find(x => x.name === a.name); if (c) c[a.flag] = !!a.on; return; }
    default: return;
  }
}
FW.applyOp = applyOp;
function renameRefs(cfg, kind, from, to) {
  const sw = arr => arr.map(x => x === from ? to : x);
  for (const r of cfg.security) { if (kind === 'addr' || kind === 'addrGroup') { r.src = sw(r.src); r.dst = sw(r.dst); } if (kind === 'svc' || kind === 'svcGroup') r.svc = sw(r.svc); if (kind === 'appGroup' || kind === 'appFilter') r.app = sw(r.app); if (kind === 'zone') { r.from = sw(r.from); r.to = sw(r.to); } if (kind === 'profileGroup' && r.group === from) r.group = to; if (kind === 'tag') r.tags = sw(r.tags); }
  for (const g of cfg.addrGroups) if (kind === 'addr' || kind === 'addrGroup') g.members = sw(g.members);
  for (const r of cfg.nat) { if (kind === 'addr' || kind === 'addrGroup') { r.src = sw(r.src); r.dst = sw(r.dst); } if (kind === 'zone') { r.from = sw(r.from); if (r.to === from) r.to = to; } }
}
// références (pour empêcher la suppression d'un objet utilisé, comme l'interface web)
FW.refsTo = (cfg, kind, name) => {
  const out = [];
  if (kind === 'addr' || kind === 'addrGroup') { for (const r of cfg.security) if (r.src.includes(name) || r.dst.includes(name)) out.push(`Security Policy Rule « ${r.name} »`); for (const r of cfg.nat) if (r.src.includes(name) || r.dst.includes(name) || (r.dnat && r.dnat.addr === name)) out.push(`NAT Rule « ${r.name} »`); for (const r of cfg.decrypt) if (r.src.includes(name) || r.dst.includes(name)) out.push(`Decryption Rule « ${r.name} »`); for (const g of cfg.addrGroups) if (g.members.includes(name)) out.push(`Address Group « ${g.name} »`); }
  if (kind === 'svc' || kind === 'svcGroup') { for (const r of cfg.security) if (r.svc.includes(name)) out.push(`Security Policy Rule « ${r.name} »`); for (const r of cfg.nat) if (r.svc === name) out.push(`NAT Rule « ${r.name} »`); }
  if (kind === 'appGroup' || kind === 'appFilter') for (const r of cfg.security) if (r.app.includes(name)) out.push(`Security Policy Rule « ${r.name} »`);
  if (kind === 'profileGroup') { for (const r of cfg.security) if (r.profType === 'group' && r.group === name) out.push(`Security Policy Rule « ${r.name} »`); }
  if (/Profile$/.test(kind) && kind !== 'decProfile' && kind !== 'mgmtProfile') { const f = { urlProfile: 'url', virusProfile: 'virus', spywareProfile: 'spyware', vulnProfile: 'vuln', fileProfile: 'file', wfProfile: 'wildfire' }[kind]; for (const g of cfg.profileGroups) if (g[f] === name) out.push(`Security Profile Group « ${g.name} »`); for (const r of cfg.security) if (r.profType === 'profiles' && r.prof[f] === name) out.push(`Security Policy Rule « ${r.name} »`); }
  if (kind === 'decProfile') for (const r of cfg.decrypt) if (r.profile === name) out.push(`Decryption Rule « ${r.name} »`);
  if (kind === 'zone') { for (const r of cfg.security) if (r.from.includes(name) || r.to.includes(name)) out.push(`Security Policy Rule « ${r.name} »`); for (const r of cfg.nat) if (r.from.includes(name) || r.to === name) out.push(`NAT Rule « ${r.name} »`); }
  if (kind === 'cert') { const c = cfg.certs.find(x => x.name === name); if (c && c.fwdTrust) out.push('SSL Decryption (Forward Trust Certificate)'); if (c && c.fwdUntrust) out.push('SSL Decryption (Forward Untrust Certificate)'); if (name === 'GP-Portal-Cert') out.push('SSL/TLS Service Profile « GP-Portal-Profile »'); if (cfg.certs.some(x => x.issuer === name && x.name !== name)) out.push('Certificats signés par cette autorité'); }
  return out;
};

// ===================================================================== laboratoire
function createLab(spec) {
  spec = spec || {};
  const L = {
    spec, run: baseConfig(), pend: [], jobs: [], jobN: 1428, now: T0, t0: T0, usage: {}, tests: [], seen: {}, filters: [], cli: { hist: [], ran: [] }, ver: 1, ui: {}, logs: { traffic: [], threat: [], url: [], decryption: [] }, sysEvents: [], cfgEvents: [], flags: {},
  };
  for (const [n, [h, d, f]] of Object.entries(BASEUSE)) L.usage[n] = { hits: h, last: d == null ? null : T0 - (d === 0 ? 3 * MIN : d * D), first: T0 - 420 * D, apps: [] };
  const labs = FW.LABS || G.LABS || [];
  if (spec.n) for (const lab of labs) if (lab.n < spec.n && typeof lab.solve === 'function') { try { lab.solve(L, FW.api); } catch (e) { console.warn('[ngfw] solve ' + lab.id, e); } }
  if (spec.setup) spec.setup(L, FW);
  // l'historique de la dernière heure est généré avec la configuration de départ
  L.jobs.forEach((j, i) => { j.t = T0 - (L.jobs.length - i) * 3 * H - 17 * MIN; });
  L.now = T0; L.cfgEvents = []; L.sysEvents = []; L.tests = []; L.seen = {}; L.filters = []; L.cli.ran = [];
  regen(L);
  return L;
}
FW.createLab = createLab;
FW.cand = L => { if (L._cv !== L.ver) { const c = clone(L.run); for (const op of L.pend) { try { applyOp(c, op); } catch (e) { /* opération ignorée */ } } L._cand = c; L._cv = L.ver; } return L._cand; };
FW.cfg = (L, which) => which === 'cand' ? FW.cand(L) : L.run;
// toute modification de la candidate passe par act (journalisée, signée)
FW.act = (L, op, a, who) => { L.pend.push({ op, a: clone(a || {}), who: who || FW.ME, t: L.now }); L.ver++; return true; };
FW.pendingBy = L => { const m = {}; for (const p of L.pend) m[p.who] = (m[p.who] || 0) + 1; return m; };
FW.touch = L => { L.ver++; };

// ===================================================================== résolution d'objets
FW.addrValue = (cfg, name, seen = {}) => {
  if (name === 'any') return [[0, 0xFFFFFFFF]];
  const sp = span(name); if (sp) return [sp];
  if (seen[name]) return []; seen[name] = 1;
  const a = cfg.addr.find(x => x.name === name); if (a) { if (a.type === 'fqdn') { const s = Object.values(FW.SITES).find(x => x[0] === a.value); return s ? [span(s[1])] : []; } const v = span(a.value); return v ? [v] : []; }
  const g = cfg.addrGroups.find(x => x.name === name); if (g) return g.members.flatMap(m => FW.addrValue(cfg, m, seen));
  return [];
};
const addrMatch = (cfg, list, ip, neg) => { if (list.includes('any')) return !neg; const hit = list.some(n => FW.addrValue(cfg, n).some(sp => inSpan(ip, sp))); return neg ? !hit : hit; };
FW.appList = (cfg, names, seen = {}) => {
  const out = new Set();
  for (const n of names) {
    if (n === 'any') { Object.keys(APPS).forEach(x => out.add(x)); continue; }
    if (APPS[n] || n === 'unknown-tcp' || n === 'unknown-udp') { out.add(n); continue; }
    if (seen[n]) continue; seen[n] = 1;
    const g = cfg.appGroups.find(x => x.name === n); if (g) { FW.appList(cfg, g.members, seen).forEach(x => out.add(x)); continue; }
    const f = cfg.appFilters.find(x => x.name === n); if (f) for (const [a, d] of Object.entries(APPS)) if (filterHit(f, d)) out.add(a);
  }
  return out;
};
const filterHit = (f, d) => (!f.category || !f.category.length || f.category.includes(d[0])) && (!f.subcategory || !f.subcategory.length || f.subcategory.includes(d[1])) && (!f.technology || !f.technology.length || f.technology.includes(d[2])) && (!f.risk || !f.risk.length || f.risk.map(Number).includes(d[3]));
FW.filterHit = filterHit;
const portIn = (spec, proto, port) => { // 'tcp/443', 'udp/3478-3481', 'icmp'
  if (spec === 'icmp') return proto === 'icmp';
  const [p, r] = spec.split('/'); if (p !== proto) return false; const [a, b] = r.split('-').map(Number); return port >= a && port <= (b || a);
};
FW.svcPorts = (cfg, name, seen = {}) => {
  if (name === 'service-http') return ['tcp/80', 'tcp/8080']; if (name === 'service-https') return ['tcp/443'];
  if (seen[name]) return []; seen[name] = 1;
  const s = cfg.svc.find(x => x.name === name); if (s) return String(s.port).split(',').map(p => `${s.proto}/${p.trim()}`);
  const g = cfg.svcGroups.find(x => x.name === name); if (g) return g.members.flatMap(m => FW.svcPorts(cfg, m, seen));
  return [];
};
const svcMatch = (cfg, r, f, app) => {
  if (r.svc.includes('any')) return true;
  if (r.svc.includes('application-default')) { const d = APPS[app]; if (d && d[4].some(p => portIn(p, f.proto, f.dport))) return true; if (!d && /^unknown|^incomplete|^insufficient/.test(app)) return false; }
  return r.svc.filter(s => s !== 'application-default').some(s => FW.svcPorts(cfg, s).some(p => portIn(p, f.proto, f.dport)));
};
const userMatch = (r, f) => {
  if (r.user.includes('any')) return true;
  if (r.user.includes('known-user') && f.user) return true;
  if (r.user.includes('unknown') && !f.user) return true;
  if (!f.user) return false;
  const gs = (USERS[f.user] || {}).groups || [];
  return r.user.some(u => { const x = String(u).toLowerCase(); return x === f.user.toLowerCase() || gs.some(g => x === g || x === `aurora\\${g}` || x === FW.groupDN(g)); });
};
const zoneMatch = (list, z) => list.includes('any') || list.includes(z);

// ===================================================================== routage et zones
FW.ifaceZone = (cfg, ifn) => { const z = cfg.zones.find(x => x.ifaces.includes(ifn)); return z ? z.name : null; };
FW.ifaceUp = (cfg, i) => i.type === 'layer3' || i.type === 'tunnel';
FW.routes = cfg => {
  const out = [];
  for (const ifn of cfg.vr.ifaces) { const i = cfg.ifaces.find(x => x.name === ifn); if (!i || !FW.ifaceUp(cfg, i)) continue; for (const ip of i.ip || []) { if (!isCIDR(ip)) continue; out.push({ dest: netOf(ip), nh: ipOf(ip), iface: ifn, metric: 0, flags: 'A C', type: 'connected' }); out.push({ dest: ipOf(ip) + '/32', nh: '0.0.0.0', iface: '', metric: 0, flags: 'A H', type: 'host' }); } }
  for (const r of cfg.vr.routes) { const i = cfg.ifaces.find(x => x.name === r.iface); const okIf = !r.iface || (i && cfg.vr.ifaces.includes(r.iface)); out.push({ dest: r.dest, nh: r.nh || '0.0.0.0', iface: r.iface || '', metric: r.metric || 10, flags: okIf ? 'A S' : '  S', type: 'static', name: r.name }); }
  return out;
};
// interface de sortie (plus long préfixe) ; le pool GlobalProtect est routé par tunnel.1 (routes installées par la passerelle)
FW.lookup = (cfg, ip) => {
  if (inSpan(ip, span('10.50.0.0/22')) && cfg.vr.ifaces.includes('tunnel.1')) return { iface: 'tunnel.1', nh: '0.0.0.0', dest: '10.50.0.0/22' };
  let best = null, bl = -1;
  for (const r of FW.routes(cfg)) { if (r.type === 'host' || !r.flags.startsWith('A')) continue; const sp = span(r.dest); const len = +r.dest.split('/')[1]; if (inSpan(ip, sp) && len > bl) { best = r; bl = len; } }
  return best;
};
// zone d'entrée d'un paquet selon sa source
FW.srcZone = (cfg, ip) => { const r = FW.lookup(cfg, ip); if (!r) return null; return FW.ifaceZone(cfg, r.iface); };

// ===================================================================== décision : NAT puis sécurité
FW.natLookup = (cfg, f, fromZone, toZone) => {
  for (let i = 0; i < cfg.nat.length; i++) {
    const r = cfg.nat[i]; if (r.disabled) continue;
    if (!zoneMatch(r.from, fromZone)) continue; if (r.to !== 'any' && r.to !== toZone) continue;
    if (!addrMatch(cfg, r.src, f.src)) continue; if (!addrMatch(cfg, r.dst, f.dst)) continue;
    if (r.svc !== 'any' && !FW.svcPorts(cfg, r.svc).some(p => portIn(p, f.proto, f.dport))) continue;
    return { rule: r, idx: i + 1 };
  }
  return null;
};
// recherche de règle de sécurité (premier match). q.from / q.to null = n'importe quelle zone (outil de test sans zones).
// q.all : continue jusqu'à la première règle « allow » (option « show all potential match rules »).
FW.secMatch = (cfg, q) => {
  const out = []; const ff = { src: q.src, dst: q.dst, proto: q.proto, dport: q.dport, user: q.user || null, cat: q.cat };
  for (let i = 0; i < cfg.security.length; i++) {
    const r = cfg.security[i]; if (r.disabled) continue;
    if (q.from && q.to) { const intra = q.from === q.to; if (r.type === 'intrazone' && !intra) continue; if (r.type === 'interzone' && intra) continue; }
    if (q.from && !zoneMatch(r.from, q.from)) continue; if (q.to && !zoneMatch(r.to, q.to)) continue;
    if (!addrMatch(cfg, r.src, q.src, r.srcNeg) || !addrMatch(cfg, r.dst, q.dst, r.dstNeg)) continue;
    if (!userMatch(r, ff)) continue;
    if (!r.url.includes('any') && !(q.cat && r.url.includes(q.cat))) continue;
    if (q.incomplete || !q.app) { // décision sur les ports seuls (premier paquet, ou test sans application)
      const apps = r.app.includes('any') ? null : [...FW.appList(cfg, r.app)];
      const okSvc = r.svc.includes('any') || (apps ? apps.some(a => svcMatch(cfg, r, ff, a)) : (r.svc.includes('application-default') || r.svc.filter(s => s !== 'application-default').some(s => FW.svcPorts(cfg, s).some(p => portIn(p, q.proto, q.dport)))));
      if (!okSvc) continue;
    } else {
      if (!r.app.includes('any') && !FW.appList(cfg, r.app).has(q.app)) continue;
      if (!svcMatch(cfg, r, ff, q.app)) continue;
    }
    out.push({ r, idx: i + 1 }); if (!q.all || r.action === 'allow') break;
  }
  return out;
};
// f = { src, dst, proto: 'tcp'|'udp'|'icmp', dport, app, user?, cat?, fromZone?, incomplete? }
FW.evaluate = (cfg, f, o = {}) => {
  const res = { f, steps: [] };
  const fromZone = f.fromZone || FW.srcZone(cfg, f.src);
  res.fromZone = fromZone;
  if (!fromZone) { res.action = 'drop'; res.reason = 'no-ingress'; res.steps.push(`Aucune interface d'entrée configurée pour ${f.src} : le paquet est jeté.`); return res; }
  const pre = FW.lookup(cfg, f.dst);
  const preZone = pre ? FW.ifaceZone(cfg, pre.iface) : null;
  res.preZone = preZone;
  if (!pre || !preZone) { res.action = 'drop'; res.reason = 'no-route'; res.steps.push(`Pas de route (ou interface sans zone) vers ${f.dst}.`); return res; }
  res.steps.push(`Zone source : ${fromZone}. Route vers ${f.dst} : ${pre.iface} (zone ${preZone}).`);
  // NAT (évalué sur le paquet d'origine)
  const nat = FW.natLookup(cfg, f, fromZone, preZone);
  let postDst = f.dst, postPort = f.dport;
  if (nat) {
    const r = nat.rule; res.nat = { rule: r.name, idx: nat.idx };
    if (r.dnat && r.dnat.type !== 'none' && r.dnat.addr) { const v = FW.addrValue(cfg, r.dnat.addr)[0]; postDst = v ? n2ip(v[0]) : r.dnat.addr; if (r.dnat.port) postPort = +r.dnat.port; res.nat.dnat = postDst + (r.dnat.port ? ':' + r.dnat.port : ''); }
    if (r.snat && r.snat.type !== 'none') { const ip = r.snat.mode === 'interface' ? ipOf(r.snat.ip || ((cfg.ifaces.find(x => x.name === r.snat.iface) || {}).ip || [])[0] || '') : ipOf(String((r.snat.addrs || [])[0] || '')); res.nat.snat = ip; }
    res.steps.push(`NAT : règle « ${r.name} »${res.nat.dnat ? `, destination traduite en ${res.nat.dnat}` : ''}${res.nat.snat ? `, source traduite en ${res.nat.snat}` : ''}.`);
  } else res.steps.push('NAT : aucune règle ne correspond (pas de traduction).');
  const post = FW.lookup(cfg, postDst); const toZone = post ? FW.ifaceZone(cfg, post.iface) : null;
  res.toZone = toZone; res.postDst = postDst; res.postPort = postPort;
  if (!toZone) { res.action = 'drop'; res.reason = 'no-route'; res.steps.push(`Pas de route vers ${postDst} après NAT.`); return res; }
  if (postDst !== f.dst) res.steps.push(`Après NAT, la route vers ${postDst} sort par ${post.iface} : zone de destination ${toZone} (post-NAT).`);
  // User-ID (seulement si la zone source a l'identification des utilisateurs activée)
  const zs = cfg.zones.find(z => z.name === fromZone);
  const user = f.user && zs && zs.userId ? f.user : null; res.user = user;
  if (f.user && !user) res.steps.push(`User-ID n'est pas activé sur la zone ${fromZone} : l'utilisateur est « unknown ».`);
  // sécurité : premier match ; adresses pré-NAT, zones post-NAT
  const ff = { src: f.src, dst: f.dst, proto: f.proto, dport: f.dport, user, cat: f.cat };
  const app = f.app;
  const hit = FW.secMatch(cfg, { from: fromZone, to: toZone, src: f.src, dst: f.dst, proto: f.proto, dport: f.dport, user, cat: f.cat, app, incomplete: f.incomplete })[0] || null;
  const intra = fromZone === toZone;
  if (hit) { res.rule = hit.r.name; res.idx = hit.idx; res.action = hit.r.action; res.r = hit.r; res.default = false; }
  else { const n = intra ? 'intrazone-default' : 'interzone-default'; const d = cfg.defaults[n]; res.rule = n; res.idx = cfg.security.length + (intra ? 1 : 2); res.action = d.action; res.r = Object.assign({ name: n, app: ['any'], svc: ['any'], from: ['any'], to: ['any'], src: ['any'], dst: ['any'], user: ['any'], url: ['any'], profType: d.group ? 'group' : 'none', prof: {}, type: n.startsWith('intra') ? 'intrazone' : 'interzone' }, d); res.default = true; }
  res.logged = !!(res.r.logEnd || res.r.logStart);
  if (res.action === 'allow' && inSpan(postDst, span('203.0.113.0/29'))) { res.reason = 'no-host'; res.steps.push(`Aucune machine ne porte ${postDst} derrière ethernet1/1 : sans NAT de destination, la session n'aboutit pas.`); }
  res.app = f.incomplete ? 'incomplete' : (res.action !== 'allow' && res.r.app.includes('any') ? 'not-applicable' : app);
  res.steps.push(`Sécurité : ${res.default ? `aucune règle ne correspond, règle par défaut « ${res.rule} »` : `règle n° ${res.idx} « ${res.rule} »`} → ${res.action}${res.logged ? '' : ' (non journalisé)'}.`);
  // profils (seulement pour les sessions autorisées)
  res.prof = res.action === 'allow' ? FW.profilesOf(cfg, res.r) : {};
  if (res.action === 'allow' && f.cat) {
    const up = res.prof.url ? FW.urlAction(cfg, res.prof.url, f.cat) : null;
    res.urlAction = up;
    if (up === 'block' || up === 'override' || up === 'continue') { res.blocked = 'url'; res.steps.push(`Filtrage d'URL (« ${res.prof.url} ») : catégorie ${f.cat} → ${up}.`); }
    else if (up) res.steps.push(`Filtrage d'URL : catégorie ${f.cat} → ${up}.`);
  }
  if (res.action === 'allow' && f.threat) {
    const t = f.threat; const pk = t.type === 'spyware' ? 'spyware' : t.type === 'vulnerability' ? 'vuln' : t.type === 'virus' ? 'virus' : t.type === 'file' ? 'file' : null;
    const p = pk && res.prof[pk];
    if (p) { const act = FW.threatAction(pk, p, t, cfg); res.threat = { name: t.name, id: t.id, sev: t.sev, type: t.type, action: act }; if (act !== 'alert' && act !== 'allow') res.blocked = res.blocked || 'threat'; res.steps.push(`Profil ${pk} « ${p} » : ${t.name} → ${act}.`); }
    else res.steps.push('Aucun profil de sécurité ne s\'applique : la menace passe sans être vue.');
  }
  // déchiffrement
  if (res.action === 'allow' && f.proto === 'tcp' && (f.dport === 443 || f.dport === 8443) && !o.nodec) res.dec = FW.decLookup(cfg, Object.assign({}, f, { fromZone, toZone, user }));
  return res;
};
FW.allowed = r => r.action === 'allow' && !r.blocked && r.reason == null;
FW.profilesOf = (cfg, r) => {
  if (r.profType === 'group') { const g = cfg.profileGroups.find(x => x.name === r.group); return g ? { virus: g.virus, spyware: g.spyware, vuln: g.vuln, url: g.url, file: g.file, wildfire: g.wildfire, group: g.name } : {}; }
  if (r.profType === 'profiles') return Object.assign({}, r.prof);
  return {};
};
FW.urlAction = (cfg, prof, cat) => {
  if (prof === 'default') return FW.PREDEF.url.default.block.includes(cat) ? 'block' : 'alert';
  const p = cfg.urlProfiles.find(x => x.name === prof); if (!p) return null;
  return (p.cats || {})[cat] || 'allow';
};
FW.threatAction = (kind, prof, t) => {
  if (kind === 'file') return /strict/.test(prof) ? 'block' : 'alert';
  const strict = /strict/.test(prof);
  if (t.sev === 'low' || t.sev === 'informational') return strict ? 'alert' : 'allow';
  if (kind === 'spyware' && t.dns) return 'sinkhole';
  return strict ? 'reset-both' : (t.def || 'reset-both');
};
FW.decLookup = (cfg, f) => {
  for (let i = 0; i < cfg.decrypt.length; i++) {
    const r = cfg.decrypt[i]; if (r.disabled) continue;
    if (!zoneMatch(r.from, f.fromZone) || !zoneMatch(r.to, f.toZone)) continue;
    if (!addrMatch(cfg, r.src, f.src) || !addrMatch(cfg, r.dst, f.dst)) continue;
    if (!userMatch(r, f)) continue;
    if (!r.url.includes('any') && !(f.cat && r.url.includes(f.cat))) continue;
    if (r.svc !== 'any' && r.svc !== 'service-https' && !FW.svcPorts(cfg, r.svc).some(p => portIn(p, f.proto, f.dport))) continue;
    if (r.svc === 'service-https' && f.dport !== 443) continue;
    return { rule: r.name, idx: i + 1, action: r.action, type: r.type, profile: r.profile, r };
  }
  return { rule: null, action: 'no-decrypt' };
};
// flux nommés (objectifs, outil de test, CLI)
FW.flow = (L, f, which) => FW.evaluate(FW.cfg(L, which || 'run'), FW.normFlow(L, f));
FW.normFlow = (L, f) => { const g = Object.assign({ proto: 'tcp' }, f); if (g.user === undefined) { const m = FW.IDMAP.find(x => x[0] === g.src); g.user = m ? m[1] : null; } if (g.cat === undefined) { const s = FW.siteByIP(g.dst); if (s) g.cat = s[2]; else if (g.host) { const t = Object.values(FW.SITES).find(x => x[0] === g.host); if (t) g.cat = t[2]; } } if (g.dport == null) g.dport = g.proto === 'icmp' ? 0 : 443; return g; };

// ===================================================================== commit : validation, ombres, dépendances
const ref = (path, v) => ` ${path} '${v}' is not a valid reference`;
FW.validate = cfg => {
  const errs = [], warns = [], deps = [];
  const zn = new Set(cfg.zones.map(z => z.name));
  const addrOk = v => v === 'any' || !!span(v) || cfg.addr.some(a => a.name === v) || cfg.addrGroups.some(a => a.name === v);
  const appOk = v => v === 'any' || !!APPS[v] || v === 'unknown-tcp' || v === 'unknown-udp' || cfg.appGroups.some(a => a.name === v) || cfg.appFilters.some(a => a.name === v);
  const svcOk = v => ['any', 'application-default', 'service-http', 'service-https'].includes(v) || cfg.svc.some(a => a.name === v) || cfg.svcGroups.some(a => a.name === v);
  const catOk = v => v === 'any' || CATS.includes(v);
  const seen = {};
  cfg.security.forEach(r => {
    const P = `rulebase -> security -> rules -> ${r.name}`; let bad = false;
    if (seen[r.name]) { errs.push(` ${P} : nom de règle en double`); bad = true; } seen[r.name] = 1;
    if (!r.from.length) { errs.push(` ${P} -> from is missing`); bad = true; } if (!r.to.length) { errs.push(` ${P} -> to is missing`); bad = true; }
    if (!r.src.length) { errs.push(` ${P} -> source is missing`); bad = true; } if (!r.dst.length) { errs.push(` ${P} -> destination is missing`); bad = true; }
    if (!r.app.length) { errs.push(` ${P} -> application is missing`); bad = true; } if (!r.svc.length) { errs.push(` ${P} -> service is missing`); bad = true; }
    if (!r.action) { errs.push(` ${P} -> action is missing`); bad = true; }
    r.from.forEach(z => { if (z !== 'any' && !zn.has(z)) { errs.push(ref(P + ' -> from', z)); bad = true; } });
    r.to.forEach(z => { if (z !== 'any' && !zn.has(z)) { errs.push(ref(P + ' -> to', z)); bad = true; } });
    r.src.forEach(v => { if (!addrOk(v)) { errs.push(ref(P + ' -> source', v)); bad = true; } }); r.dst.forEach(v => { if (!addrOk(v)) { errs.push(ref(P + ' -> destination', v)); bad = true; } });
    r.app.forEach(v => { if (!appOk(v)) { errs.push(ref(P + ' -> application', v)); bad = true; } }); r.svc.forEach(v => { if (!svcOk(v)) { errs.push(ref(P + ' -> service', v)); bad = true; } });
    r.url.forEach(v => { if (!catOk(v)) { errs.push(ref(P + ' -> category', v)); bad = true; } });
    if (r.profType === 'group' && r.group && !cfg.profileGroups.some(g => g.name === r.group)) { errs.push(ref(P + ' -> profile-setting -> group', r.group)); bad = true; }
    if (r.profType === 'profiles') for (const [k, v] of Object.entries(r.prof || {})) { if (!v) continue; const pool = { url: 'urlProfiles', virus: 'virusProfiles', spyware: 'spywareProfiles', vuln: 'vulnProfiles', file: 'fileProfiles', wildfire: 'wfProfiles' }[k]; const pre = (FW.PREDEF[k] || {})[v]; if (!pre && pool && !cfg[pool].some(p => p.name === v)) { errs.push(ref(`${P} -> profile-setting -> profiles -> ${k === 'vuln' ? 'vulnerability' : k === 'url' ? 'url-filtering' : k === 'file' ? 'file-blocking' : k === 'wildfire' ? 'wildfire-analysis' : k}`, v)); bad = true; } }
    if (bad) errs.push(` rulebase -> security -> rules is invalid`);
    // dépendances d'applications
    if (r.action === 'allow' && !r.disabled && !r.app.includes('any')) { const have = FW.appList(cfg, r.app); const miss = new Set(); for (const a of have) for (const d of (APPS[a] || [])[5] || []) if (!have.has(d)) miss.add(d); if (miss.size) deps.push({ rule: r.name, apps: [...have].filter(a => (APPS[a] || [])[5].some(d => miss.has(d))), need: [...miss] }); }
  });
  cfg.nat.forEach(r => {
    const P = `rulebase -> nat -> rules -> ${r.name}`; let bad = false;
    r.from.forEach(z => { if (z !== 'any' && !zn.has(z)) { errs.push(ref(P + ' -> from', z)); bad = true; } });
    if (r.to !== 'any' && !zn.has(r.to)) { errs.push(ref(P + ' -> to', r.to)); bad = true; }
    r.src.concat(r.dst).forEach(v => { if (!addrOk(v)) { errs.push(ref(P + ' -> ' + (r.src.includes(v) ? 'source' : 'destination'), v)); bad = true; } });
    if (r.svc !== 'any' && !svcOk(r.svc)) { errs.push(ref(P + ' -> service', r.svc)); bad = true; }
    if (r.dnat && r.dnat.type !== 'none' && !(r.dnat.addr && addrOk(r.dnat.addr) && r.dnat.addr !== 'any')) { errs.push(` ${P} -> destination-translation -> translated-address is missing`); bad = true; }
    if (r.dnat && r.dnat.type !== 'none' && r.to === 'any') { errs.push(` ${P} -> to : une règle de NAT de destination doit avoir une zone de destination unique`); bad = true; }
    if (r.snat && r.snat.type !== 'none' && r.snat.mode === 'interface' && !cfg.ifaces.some(i => i.name === r.snat.iface)) { errs.push(ref(P + ' -> source-translation -> dynamic-ip-and-port -> interface-address -> interface', r.snat.iface)); bad = true; }
    if (bad) errs.push(' rulebase -> nat -> rules is invalid');
  });
  cfg.decrypt.forEach(r => {
    const P = `rulebase -> decryption -> rules -> ${r.name}`;
    r.from.concat(r.to).forEach(z => { if (z !== 'any' && !zn.has(z)) errs.push(ref(P + (r.from.includes(z) ? ' -> from' : ' -> to'), z)); });
    r.src.concat(r.dst).forEach(v => { if (!addrOk(v)) errs.push(ref(P, v)); });
    r.url.forEach(v => { if (!catOk(v)) errs.push(ref(P + ' -> category', v)); });
    if (r.profile && r.profile !== 'default' && !cfg.decProfiles.some(p => p.name === r.profile)) errs.push(ref(P + ' -> profile', r.profile));
  });
  if (cfg.decrypt.some(r => !r.disabled && r.action === 'decrypt' && r.type === 'ssl-forward-proxy')) {
    if (!cfg.certs.some(c => c.fwdTrust)) errs.push(' SSL Forward Proxy : aucun certificat n\'est désigné « Forward Trust Certificate »');
    if (!cfg.certs.some(c => c.fwdUntrust)) errs.push(' SSL Forward Proxy : aucun certificat n\'est désigné « Forward Untrust Certificate »');
  }
  cfg.profileGroups.forEach(g => { for (const [k, pool] of [['virus', 'virusProfiles'], ['spyware', 'spywareProfiles'], ['vuln', 'vulnProfiles'], ['url', 'urlProfiles'], ['file', 'fileProfiles'], ['wildfire', 'wfProfiles']]) { const v = g[k]; if (v && !(FW.PREDEF[k] || {})[v] && !cfg[pool].some(p => p.name === v)) errs.push(ref(`profile-group -> ${g.name} -> ${k}`, v)); } });
  cfg.addrGroups.forEach(g => g.members.forEach(m => { if (!addrOk(m) || m === 'any') errs.push(ref(`address-group -> ${g.name} -> static`, m)); }));
  const used = {};
  cfg.zones.forEach(z => z.ifaces.forEach(i => { if (!cfg.ifaces.some(x => x.name === i)) errs.push(ref(`zone -> ${z.name} -> network -> layer3`, i)); if (used[i]) errs.push(` zone -> ${z.name} -> network -> layer3 '${i}' is already in use (zone ${used[i]})`); used[i] = z.name; }));
  cfg.ifaces.forEach(i => { if (i.parent && !i.tag) errs.push(` network -> interface -> ethernet -> ${i.parent} -> layer3 -> units -> ${i.name} -> tag is missing`); });
  const tagSeen = {}; cfg.ifaces.forEach(i => { if (!i.parent) return; const k = i.parent + ':' + i.tag; if (tagSeen[k]) errs.push(` network -> interface -> ${i.name} : le tag VLAN ${i.tag} est déjà utilisé par ${tagSeen[k]}`); tagSeen[k] = i.name; });
  cfg.vr.routes.forEach(r => { if (!isCIDR(r.dest)) errs.push(` network -> virtual-router -> ${cfg.vr.name} -> routing-table -> ip -> static-route -> ${r.name} -> destination '${r.dest}' is invalid`); });
  // avertissements : ombres
  for (const s of FW.shadows(cfg)) warns.push(`Rule '${s.by}' shadows '${s.rule}'`);
  return { errs, warns, deps };
};
// ombres : une règle plus haute couvre entièrement une règle plus basse
const coverZones = (a, b) => a.includes('any') || (!b.includes('any') && b.every(x => a.includes(x)));
const coverAddr = (cfg, a, b) => { if (a.includes('any')) return true; if (b.includes('any')) return false; const A = a.flatMap(n => FW.addrValue(cfg, n)); const B = b.flatMap(n => FW.addrValue(cfg, n)); return B.length > 0 && B.every(sp => A.some(x => x[0] <= sp[0] && x[1] >= sp[1])); };
const coverUser = (a, b) => a.includes('any') || (!b.includes('any') && b.every(x => a.includes(x)));
const coverApp = (cfg, a, b) => { if (a.includes('any')) return true; if (b.includes('any')) return false; const A = FW.appList(cfg, a), B = FW.appList(cfg, b); return [...B].every(x => A.has(x)); };
const coverSvc = (cfg, a, b) => a.includes('any') || (JSON.stringify([...a].sort()) === JSON.stringify([...b].sort()));
FW.shadows = cfg => {
  const out = []; const R = cfg.security;
  for (let j = 0; j < R.length; j++) { const b = R[j]; if (b.disabled) continue;
    for (let i = 0; i < j; i++) { const a = R[i]; if (a.disabled) continue;
      if (a.type !== b.type && a.type !== 'universal') continue;
      if (coverZones(a.from, b.from) && coverZones(a.to, b.to) && !a.srcNeg && !a.dstNeg && !b.srcNeg && !b.dstNeg && coverAddr(cfg, a.src, b.src) && coverAddr(cfg, a.dst, b.dst) && coverUser(a.user, b.user) && coverApp(cfg, a.app, b.app) && coverSvc(cfg, a.svc, b.svc) && (a.url.includes('any') || (!b.url.includes('any') && b.url.every(x => a.url.includes(x))))) { out.push({ rule: b.name, by: a.name }); break; }
    }
  }
  return out;
};
// commit : scope 'all' ou nom d'un administrateur (commit partiel)
FW.commit = (L, o = {}) => {
  const scope = o.scope || 'all';
  const mine = scope === 'all' ? L.pend : L.pend.filter(p => p.who === scope);
  const rest = scope === 'all' ? [] : L.pend.filter(p => p.who !== scope);
  const next = clone(L.run); for (const op of mine) { try { applyOp(next, op); } catch (e) { /* ignorée */ } }
  const v = FW.validate(next);
  const id = ++L.jobN; const t = L.now;
  const job = { id, type: o.validate ? 'Validate' : 'Commit', t, admin: FW.ME, scope, desc: o.desc || '', ok: !v.errs.length, errs: v.errs, warns: v.warns, deps: v.deps, n: mine.length };
  L.jobs.push(job); if (L.jobs.length > 30) L.jobs.shift();
  if (o.validate) { L.ver++; return job; }
  if (job.ok) {
    for (const op of mine) L.cfgEvents.push({ t, admin: op.who, cmd: op.op.split('.')[1] || 'set', path: opPath(op), result: 'Succeeded' });
    L.run = next; L.pend = rest; L.ver++;
    L.sysEvents.push({ t, type: 'general', sev: 'informational', ev: 'commit', desc: `Commit job ${id} succeeded${scope !== 'all' ? ` (partial, admin ${scope})` : ''}` });
    FW.advance(L, MIN);
  } else { L.sysEvents.push({ t, type: 'general', sev: 'high', ev: 'commit', desc: `Commit job ${id} failed: validation error` }); L.ver++; }
  return job;
};
FW.revert = (L, who) => { L.pend = who ? L.pend.filter(p => p.who !== who) : []; L.ver++; };
const opPath = op => { const a = op.a || {}; if (/^rule|default/.test(op.op)) return `vsys  vsys1  rulebase ${a.rb || 'security'} rules ${a.name || (a.rule && a.rule.name) || (a.names || []).join(' ')}`; if (/^obj/.test(op.op)) return `vsys  vsys1  ${a.kind} ${a.obj ? a.obj.name : (a.names || []).join(' ')}`; if (op.op === 'zone.iface') return `vsys  vsys1  zone ${a.zone}`; if (op.op === 'vr.iface') return 'network virtual-router default interface'; if (op.op === 'cert.flag') return `shared certificate ${a.name}`; return op.op; };
FW.opPath = opPath;
// résumé lisible des modifications en attente (Change Summary)
FW.changeSummary = L => {
  const before = L.run, after = FW.cand(L); const rows = [];
  const cmp = (kind, label, A, B, key = 'name') => { const a = new Map(A.map(x => [x[key], x])), b = new Map(B.map(x => [x[key], x])); for (const [k, v] of b) { if (!a.has(k)) rows.push({ name: k, type: label, op: 'add', owner: ownerOf(L, k) }); else if (JSON.stringify(a.get(k)) !== JSON.stringify(v)) rows.push({ name: k, type: label, op: 'edit', owner: ownerOf(L, k) }); } for (const k of a.keys()) if (!b.has(k)) rows.push({ name: k, type: label, op: 'delete', owner: ownerOf(L, k) }); };
  cmp('security', 'security-rule', before.security, after.security); cmp('nat', 'nat-rule', before.nat, after.nat); cmp('decrypt', 'decryption-rule', before.decrypt, after.decrypt);
  for (const [k, label] of [['addr', 'address'], ['addrGroups', 'address-group'], ['svc', 'service'], ['appGroups', 'application-group'], ['appFilters', 'application-filter'], ['urlProfiles', 'url-filtering'], ['profileGroups', 'profile-group'], ['decProfiles', 'decryption-profile'], ['zones', 'zone'], ['ifaces', 'interface'], ['certs', 'certificate']]) cmp(k, label, before[k], after[k]);
  cmp('routes', 'static-route', before.vr.routes, after.vr.routes);
  if (JSON.stringify(before.vr.ifaces) !== JSON.stringify(after.vr.ifaces)) rows.push({ name: 'default', type: 'virtual-router', op: 'edit', owner: FW.ME });
  for (const n of ['intrazone-default', 'interzone-default']) if (JSON.stringify(before.defaults[n]) !== JSON.stringify(after.defaults[n])) rows.push({ name: n, type: 'default-security-rule', op: 'edit', owner: ownerOf(L, n) });
  const order = (x, y) => JSON.stringify(x.security.map(r => r.name).filter(n => y.security.some(z => z.name === n))) !== JSON.stringify(y.security.map(r => r.name).filter(n => x.security.some(z => z.name === n)));
  if (order(before, after) && !rows.some(r => r.type === 'security-rule')) rows.push({ name: 'security', type: 'rulebase (ordre)', op: 'edit', owner: FW.ME });
  return rows;
};
const ownerOf = (L, name) => { const ws = new Set(L.pend.filter(p => JSON.stringify(p.a).includes(`"${name}"`)).map(p => p.who)); return [...ws].join(', ') || FW.ME; };

// ===================================================================== générateur de trafic d'Aurora
const pick = (r, a) => a[Math.floor(r() * a.length)];
const LANUSERS = ['10.10.2.15', '10.10.2.16', '10.10.2.31', '10.10.1.87', '10.10.1.42', '10.10.1.55', '10.10.1.120', '10.10.1.64', '10.10.3.12', '10.10.0.240'];
const GUESTS = ['10.30.0.21', '10.30.0.37', '10.30.0.58', '10.30.0.102'];
const S = FW.SITES;
const web = (src, s, app, extra) => Object.assign({ src, dst: s[1], host: s[0], cat: s[2], proto: 'tcp', dport: 443, app }, extra || {});
// chaque modèle : [probabilité par minute, générateur(r) → flux ou liste]
const TEMPLATES = [
  [1, r => web(pick(r, LANUSERS), pick(r, [S.m365, S.sharepoint, S.outlook, S.google, S.news, S.lequipe, S.github]), 'ssl', { bytes: 40000 + r() * 900000 })],
  [1, r => web(pick(r, LANUSERS), S.teams, 'ms-teams', { bytes: 300000 + r() * 4e6 })],
  [0.8, r => web(pick(r, LANUSERS), S.m365, 'ms-office365-base', { bytes: 80000 + r() * 400000 })],
  [0.5, r => web(pick(r, LANUSERS), S.news, 'web-browsing', { dport: 80, bytes: 20000 + r() * 200000 })],
  [0.45, r => web(pick(r, ['10.10.1.42', '10.10.1.120', '10.10.1.64']), S.youtube, 'youtube-base', { bytes: 2e6 + r() * 3e7 })],
  [0.4, r => web(pick(r, ['10.10.1.120', '10.10.1.55', '10.10.3.12']), S.facebook, 'facebook-base', { app2: 'facebook-chat', bytes: 50000 + r() * 500000 })],
  [0.35, r => web(pick(r, LANUSERS), S.chatgpt, 'openai-chatgpt', { bytes: 30000 + r() * 300000 })],
  [0.35, r => web(pick(r, ['10.10.1.87', '10.10.1.55', '10.10.3.12']), S.bank, 'ssl', { bytes: 30000 + r() * 200000 })],
  [0.25, r => web(pick(r, ['10.10.1.55', '10.10.1.42']), S.doctolib, 'ssl', { bytes: 30000 + r() * 150000 })],
  [0.2, r => web('10.10.1.42', S.poker, 'ssl', { bytes: 20000 + r() * 90000 })],
  [0.15, r => web('10.10.1.120', S.dropbox, 'dropbox-base', { app2: 'dropbox-uploading', bytes: 2e5 + r() * 9e6 })],
  [0.25, r => web(pick(r, ['10.10.1.42', '10.10.1.64']), S.fournisseur, 'ssl', { dport: 8443, bytes: 20000 + r() * 90000 })],
  [0.15, r => ({ src: '10.10.3.12', dst: '192.0.2.150', proto: 'tcp', dport: 6881, app: 'bittorrent', cat: 'peer-to-peer', bytes: 1e6 + r() * 2e7 })],
  [1, r => web('10.10.1.87', S.c2, 'ssl', { bytes: 3000 + r() * 4000, threat: { type: 'spyware', name: 'Generic Command and Control Traffic Detection(86413)', id: 86413, sev: 'critical' } })],
  [0.2, r => web(pick(r, ['10.10.1.87', '10.10.1.42']), S.phish, 'web-browsing', { dport: 80, bytes: 8000, threat: null })],
  [0.15, r => web('10.10.1.64', S.news, 'web-browsing', { dport: 80, bytes: 340000, threat: { type: 'virus', name: 'Virus/Win32.WGeneric.ecxkpo', id: 412883114, sev: 'medium', file: 'facture-2026-11.zip' } })],
  // interne : postes → serveurs
  [1, r => ({ src: pick(r, LANUSERS), dst: pick(r, ['10.20.0.10', '10.20.0.11']), proto: 'udp', dport: 53, app: 'dns', bytes: 300 })],
  [0.8, r => ({ src: pick(r, LANUSERS), dst: pick(r, ['10.20.0.10', '10.20.0.11']), proto: 'tcp', dport: 88, app: 'kerberos', bytes: 4000 })],
  [0.6, r => ({ src: pick(r, LANUSERS), dst: '10.20.0.10', proto: 'tcp', dport: 389, app: 'ldap', bytes: 9000 })],
  [1, r => ({ src: pick(r, LANUSERS), dst: '10.20.0.20', proto: 'tcp', dport: 445, app: 'ms-ds-smb', bytes: 1e5 + r() * 5e6 })],
  [0.8, r => ({ src: pick(r, LANUSERS), dst: '10.20.0.30', proto: 'tcp', dport: 443, app: 'ssl', bytes: 50000 + r() * 400000 })],
  [0.3, r => ({ src: '10.10.2.15', dst: '10.20.0.40', proto: 'tcp', dport: 443, app: 'ssl', bytes: 60000 })],
  [0.25, r => ({ src: '10.10.2.31', dst: '10.20.0.20', proto: 'tcp', dport: 3389, app: 'ms-rdp', bytes: 2e5 })],
  [0.2, r => ({ src: '10.10.1.64', dst: '10.20.0.30', proto: 'tcp', dport: 1433, app: 'mssql-db', bytes: 40000 })],
  // administration
  [0.35, r => ({ src: '10.10.2.15', dst: '10.99.0.2', proto: 'tcp', dport: 22, app: 'ssh', bytes: 30000 })],
  [0.2, r => ({ src: '10.10.2.15', dst: '10.99.0.254', proto: 'tcp', dport: 443, app: 'panos-web-interface', bytes: 90000 })],
  [0.12, r => ({ src: '10.10.2.31', dst: '10.99.0.2', proto: 'tcp', dport: 22, app: 'ssh', bytes: 6000 })],
  [0.12, r => ({ src: '10.10.1.42', dst: '10.99.0.21', proto: 'tcp', dport: 443, app: 'ssl', bytes: 9000 })],
  [1, r => ({ src: '10.20.0.45', dst: pick(r, ['10.99.0.2', '10.99.0.3', '10.99.0.5']), proto: 'udp', dport: 161, app: 'snmp', bytes: 1200 })],
  [0.5, r => ({ src: '10.20.0.45', dst: pick(r, ['10.99.0.2', '10.99.0.3']), proto: 'icmp', dport: 0, app: 'ping', bytes: 196 })],
  // serveurs, DMZ
  [0.8, r => ({ src: pick(r, ['10.20.0.10', '10.20.0.11']), dst: '9.9.9.9', host: 'dns.quad9.net', proto: 'udp', dport: 53, app: 'dns', bytes: 400 })],
  [0.3, r => ({ src: pick(r, ['10.20.0.10', '10.20.0.20', '10.20.0.30']), dst: S.winupd[1], host: S.winupd[0], cat: S.winupd[2], proto: 'tcp', dport: 443, app: 'ms-update', bytes: 1e6 + r() * 3e7 })],
  [0.3, r => ({ src: '10.20.0.10', dst: '192.0.2.123', proto: 'udp', dport: 123, app: 'ntp', bytes: 180 })],
  [0.35, r => web('10.20.0.50', S.offsite, 'ssl', { bytes: 2e8 + r() * 8e8, tag: 'backup' })],
  [0.4, r => web('172.16.10.10', S.psp, 'ssl', { bytes: 9000 + r() * 30000, tag: 'psp' })],
  [0.3, r => ({ src: '172.16.10.10', dst: '10.20.0.30', proto: 'tcp', dport: 1433, app: 'mssql-db', bytes: 30000 })],
  // invités
  [1, r => web(pick(r, GUESTS), pick(r, [S.google, S.youtube, S.facebook, S.news, S.lequipe]), 'ssl', { bytes: 1e5 + r() * 5e6 })],
  [0.5, r => ({ src: pick(r, GUESTS), dst: '9.9.9.9', host: 'dns.quad9.net', proto: 'udp', dport: 53, app: 'dns', bytes: 300 })],
  [0.2, r => ({ src: '10.30.0.58', dst: '10.20.0.20', proto: 'tcp', dport: 445, app: 'ms-ds-smb', bytes: 600 })],
  [0.1, r => ({ src: '10.30.0.58', dst: '10.99.0.2', proto: 'tcp', dport: 22, app: 'ssh', bytes: 300 })],
  [0.12, r => web('10.30.0.37', S.news, 'web-browsing', { dport: 80, bytes: 2e6, threat: { type: 'file', name: 'Windows Executable (EXE)', id: 52020, sev: 'low', file: 'setup-free-vpn.exe' } })],
  // GlobalProtect
  [0.6, r => ({ src: '10.50.0.27', dst: '10.20.0.30', proto: 'tcp', dport: 443, app: 'ssl', bytes: 60000 })],
  [0.4, r => ({ src: '10.50.0.27', dst: '10.20.0.20', proto: 'tcp', dport: 445, app: 'ms-ds-smb', bytes: 5e5 })],
  [0.3, r => ({ src: '10.50.0.12', dst: '10.99.0.2', proto: 'tcp', dport: 22, app: 'ssh', bytes: 20000 })],
  [0.5, r => web('10.50.0.27', S.m365, 'ms-office365-base', { bytes: 90000 })],
  // Internet → billetterie publiée
  [0.9, r => ({ src: pick(r, ['198.51.100.140', '192.0.2.33', '203.0.113.200', '198.51.100.7']), dst: '203.0.113.3', proto: 'tcp', dport: 443, app: 'ssl', bytes: 30000 + r() * 2e5 })],
  [0.3, r => ({ src: '192.0.2.250', dst: '203.0.113.3', proto: 'tcp', dport: 80, app: 'web-browsing', bytes: 2100, threat: { type: 'vulnerability', name: 'Apache Log4j Remote Code Execution Vulnerability', id: 91991, sev: 'critical' } })],
  [0.25, r => ({ src: '198.51.100.222', dst: '203.0.113.3', proto: 'tcp', dport: 3389, app: 'ms-rdp', incomplete: true, bytes: 74 })],
];
FW.TEMPLATES = TEMPLATES;
FW.genFlows = minute => { const r = rng(hash('aurora-' + minute)); const out = []; TEMPLATES.forEach((tp, k) => { if (r() < tp[0]) { const f = tp[1](r); f.t = minute * MIN + Math.floor(r() * 59000); f.k = k; out.push(f); } }); return out.sort((a, b) => a.t - b.t); };
let SID = 0;
FW.logFlow = (L, f, cfg) => {
  const g = FW.normFlow(L, f); const res = FW.evaluate(cfg, g);
  const lg = L.logs; const sid = 40000 + (hash(f.t + '-' + f.k) % 900000);
  // statistiques d'utilisation des règles
  if (res.rule && !res.reason) { const u = L.usage[res.rule] = L.usage[res.rule] || { hits: 0, last: null, first: f.t, apps: [] }; u.hits++; u.last = f.t; if (u.first == null) u.first = f.t; if (res.r && res.r.app && res.r.app.includes('any') && res.app && !u.apps.includes(res.app) && res.action === 'allow') u.apps.push(res.app); }
  if (res.nat && L.usage[res.nat.rule]) { L.usage[res.nat.rule].hits++; L.usage[res.nat.rule].last = f.t; } else if (res.nat) L.usage[res.nat.rule] = { hits: 1, last: f.t, first: f.t, apps: [] };
  if (res.reason) return res;
  const dec = res.dec && res.dec.action === 'decrypt';
  const app = res.action === 'allow' && dec && g.app2 ? g.app2 : res.app;
  const base = { t: f.t, sid, from: res.fromZone, to: res.toZone, src: g.src, dst: g.dst, natsrc: res.nat && res.nat.snat || '', natdst: res.nat && res.nat.dnat ? res.nat.dnat.split(':')[0] : '', user: res.user || '', dport: g.dport, proto: g.proto, app, rule: res.rule, host: g.host || '', cat: g.cat || '' };
  if (res.logged) {
    const blocked = res.blocked; const isDeny = res.action !== 'allow';
    lg.traffic.push(Object.assign({}, base, { type: isDeny ? (res.action === 'drop' ? 'drop' : 'deny') : 'end', action: res.action, end: isDeny ? 'policy-deny' : blocked ? 'threat' : g.incomplete ? 'aged-out' : 'tcp-fin', bytes: isDeny ? 0 : Math.round(blocked ? Math.min(g.bytes || 0, 2400) : (g.bytes || 1000)), pkts: isDeny ? 1 : Math.max(2, Math.round((g.bytes || 1000) / 900)), dec: dec ? 'yes' : 'no' }));
  }
  if (res.urlAction && res.urlAction !== 'allow') lg.url.push(Object.assign({}, base, { url: (g.host || g.dst) + '/', action: res.urlAction === 'block' ? 'block-url' : res.urlAction === 'continue' ? 'block-continue' : res.urlAction === 'override' ? 'block-override' : 'alert' }));
  if (res.threat) lg.threat.push(Object.assign({}, base, { ttype: res.threat.type, name: res.threat.name, tid: res.threat.id, sev: res.threat.sev, action: res.threat.action, file: (g.threat && g.threat.file) || '', dir: g.src.startsWith('10.') || g.src.startsWith('172.') ? 'client-to-server' : 'client-to-server' }));
  if (dec && res.dec.r && (res.dec.r.logOk)) lg.decryption.push(Object.assign({}, base, { decRule: res.dec.rule, policy: 'decrypt', tls: 'TLS1.3', err: '', sni: g.host || '', issuer: 'Aurora-FwdTrust' }));
  if (dec && g.app2 === 'dropbox-uploading' && res.dec.r && res.dec.r.logFail !== false) lg.decryption.push(Object.assign({}, base, { decRule: res.dec.rule, policy: 'decrypt', tls: 'TLS1.3', err: 'Received fatal alert CertificateUnknown from client', sni: g.host || '', issuer: '' }));
  return res;
};
FW.advance = (L, ms) => {
  const from = Math.floor(L.now / MIN), to = Math.floor((L.now + ms) / MIN);
  L.now += ms;
  for (let m = from + 1; m <= to; m++) for (const f of FW.genFlows(m)) FW.logFlow(L, f, L.run);
  for (const k of Object.keys(L.logs)) { const arr = L.logs[k]; if (arr.length > 900) arr.splice(0, arr.length - 900); }
  L.ver++;
};
function regen(L) {
  L.logs = { traffic: [], threat: [], url: [], decryption: [] };
  const end = Math.floor(L.now / MIN);
  for (let m = end - 60; m <= end; m++) for (const f of FW.genFlows(m)) if (f.t <= L.now) FW.logFlow(L, f, L.run);
}
FW.regen = regen;
// journaux système et configuration (vue)
FW.systemLog = L => {
  const base = [
    { t: T0 - 50 * MIN, type: 'globalprotect', sev: 'informational', ev: 'globalprotectgateway-config-succ', desc: 'GlobalProtect gateway client configuration generated. User name: aurora\\karim.haddad, Private IP: 10.50.0.27, Client region: FR' },
    { t: T0 - 41 * MIN, type: 'userid', sev: 'informational', ev: 'connect-server-monitor', desc: 'User-ID server monitor SRV-AD01 (10.20.0.10) connected (WinRM-HTTPS)' },
    { t: T0 - 33 * MIN, type: 'general', sev: 'informational', ev: 'general', desc: 'Cloud Identity Engine: group sync completed (tenant aurora-sport.fr, 9 groups, 402 users)' },
    { t: T0 - 22 * MIN, type: 'globalprotect', sev: 'informational', ev: 'globalprotectgateway-config-succ', desc: 'GlobalProtect gateway client configuration generated. User name: aurora\\quentin, Private IP: 10.50.0.12, Client region: FR' },
    { t: T0 - 14 * MIN, type: 'general', sev: 'informational', ev: 'general', desc: `Installed contents package: panupv3-all-contents-${FW.VERSION.app}` },
    { t: T0 - 6 * MIN, type: 'auth', sev: 'informational', ev: 'auth-success', desc: 'authenticated for user \'quentin\'. From: 10.10.2.15.' },
  ];
  return base.concat(L.sysEvents).filter(e => e.t <= L.now).sort((a, b) => b.t - a.t);
};

// ===================================================================== instantané / restauration
FW.snapshot = L => JSON.stringify({ v: 1, run: L.run, pend: L.pend, jobs: L.jobs.map(j => Object.assign({}, j, { deps: j.deps && j.deps.slice(0, 20) })), jobN: L.jobN, now: L.now, usage: L.usage, tests: L.tests.slice(-30), seen: L.seen, filters: L.filters.slice(-30), cli: { hist: L.cli.hist.slice(-80), ran: L.cli.ran.slice(-60) }, ui: L.ui, flags: L.flags, sys: L.sysEvents.slice(-40), cfgev: L.cfgEvents.slice(-80) });
FW.restore = (spec, json) => {
  const s = typeof json === 'string' ? JSON.parse(json) : json;
  const L = { spec, run: s.run, pend: s.pend || [], jobs: s.jobs || [], jobN: s.jobN || 1428, now: s.now || T0, t0: T0, usage: s.usage || {}, tests: s.tests || [], seen: s.seen || {}, filters: s.filters || [], cli: s.cli || { hist: [], ran: [] }, ver: 1, ui: s.ui || {}, flags: s.flags || {}, sysEvents: s.sys || [], cfgEvents: s.cfgev || [] };
  regen(L);
  return L;
};

// ===================================================================== aides pour les objectifs (api)
FW.api = {
  flow: (L, f, which) => FW.flow(L, f, which),
  allowed: (L, f) => { const r = FW.flow(L, f); return FW.allowed(r) && !(r.toZone === 'untrust' && r.fromZone !== 'untrust' && !r.nat) ? true : false; },
  permitted: (L, f) => FW.allowed(FW.flow(L, f)), // verdict de la politique seule (sans exiger de NAT)
  rule: (L, name, rb = 'security', which = 'run') => FW.cfg(L, which)[rb].find(r => r.name === name),
  committed: L => !L.pend.some(p => p.who === FW.ME),
  seen: (L, re) => Object.keys(L.seen || {}).some(k => re.test(k)),
  ran: (L, re) => (L.cli.ran || []).some(c => re.test(c)),
  tested: (L, pred) => (L.tests || []).some(pred),
  filtered: (L, re) => (L.filters || []).some(f => re.test(f)),
  shadows: (L, which = 'run') => FW.shadows(FW.cfg(L, which)),
};
if (typeof module !== 'undefined') module.exports = FW;
})(typeof window !== 'undefined' ? window : globalThis);

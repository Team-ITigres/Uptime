/* Missions VPN : topologies, objectifs, indices, solutions */
(function (G) {
'use strict';
const PSK = 'Aur0ra!VPN';
const base = (wan, lan, gw) => `interface Gi0/0\n ip address ${wan}\ninterface Gi0/1\n ip address ${lan}\nip route 0.0.0.0 0.0.0.0 ${gw}`;
const ike = (peerName, peerIp, o = {}) => `crypto ikev2 proposal PROP-AURORA
 encryption ${o.enc || 'aes-cbc-256'}
 integrity ${o.int || 'sha256'}
 group ${o.grp || '14'}
crypto ikev2 policy POL-AURORA
 proposal PROP-AURORA
crypto ikev2 keyring KR-AURORA
 peer ${peerName}
  address ${o.kaddr || peerIp}
  pre-shared-key ${o.psk || PSK}
crypto ikev2 profile PROF-${peerName}
 match identity remote address ${peerIp} 255.255.255.255
 authentication remote pre-share
 authentication local pre-share
 keyring local KR-AURORA
crypto ipsec transform-set TS-AES esp-aes 256 esp-sha256-hmac
 mode tunnel`;
const vti = (n, tip, peerIp, prof, remoteLan) => `crypto ipsec profile IPSEC-${prof}
 set transform-set TS-AES
 set ikev2-profile PROF-${prof}
interface Tunnel${n}
 ip address ${tip} 255.255.255.252
 tunnel source Gi0/0
 tunnel mode ipsec ipv4
 tunnel destination ${peerIp}
 tunnel protection ipsec profile IPSEC-${prof}` + (remoteLan ? `\nip route ${remoteLan} 255.255.255.0 Tunnel${n}` : '');
const cmap = (peerName, peerIp, acl) => `ip access-list extended VPN-TRAFIC
 permit ip ${acl}
crypto map CMAP-AURORA 10 ipsec-isakmp
 set peer ${peerIp}
 set transform-set TS-AES
 set ikev2-profile PROF-${peerName}
 match address VPN-TRAFIC
interface Gi0/0
 crypto map CMAP-AURORA`;
const P_IP = '203.0.113.1', L_IP = '198.51.100.2', N_IP = '192.0.2.3';
const R2 = { PARIS: { ifs: { 'Gi0/0': { ip: P_IP + '/24', desc: 'Internet' }, 'Gi0/1': { ip: '10.1.0.1/24', desc: 'LAN Paris' } } }, LYON: { ifs: { 'Gi0/0': { ip: L_IP + '/24', desc: 'Internet' }, 'Gi0/1': { ip: '10.2.0.1/24', desc: 'LAN Lyon' } } } };
const clone = o => JSON.parse(JSON.stringify(o));
const hosts2 = [{ name: 'PC-PARIS', ip: '10.1.0.10', r: 'PARIS' }, { name: 'SRV-LYON', ip: '10.2.0.10', r: 'LYON' }];
const pos2 = { PARIS: [235, 128], LYON: [525, 128], INET: [380, 248], 'PC-PARIS': [85, 128], 'SRV-LYON': [675, 128] };
const lan2 = { PARIS: '10.1.0.0/24', LYON: '10.2.0.0/24' };
const withCfg = (r, cfgs) => { const o = clone(r); for (const [k, v] of Object.entries(cfgs)) o[k].cfg = v; return o; };

const LABS = [
{ id: 'vpn-1', n: 1, title: 'Premier tunnel', level: 'Fondation', mins: 15,
  brief: `<p>Paris (le siège) est prêt : son tunnel IPsec vers Lyon est entièrement configuré. <b>À toi de configurer Lyon en miroir</b>, en route-based (interface Tunnel0, IKEv2, clé pré-partagée <code>${PSK}</code>).</p><p>Astuce : <code>show run</code> sur PARIS te montre le modèle. Tout ce qui pointe vers Lyon doit pointer vers Paris (${P_IP}).</p>`,
  routers: withCfg(R2, { PARIS: base(P_IP + ' 255.255.255.0', '10.1.0.1 255.255.255.0', '203.0.113.254') + '\n' + ike('LYON', L_IP) + '\n' + vti(0, '172.16.0.1', L_IP, 'LYON', '10.2.0.0'), LYON: base(L_IP + ' 255.255.255.0', '10.2.0.1 255.255.255.0', '198.51.100.254') }),
  wan: { PARIS: 'Gi0/0', LYON: 'Gi0/0' }, hosts: hosts2, pos: pos2, lanOf: lan2,
  objectives: [
    { t: 'IKE SA établie entre PARIS et LYON', c: (L, A) => !!A.sa(L, 'PARIS', 'LYON') },
    { t: 'Interface Tunnel0 de LYON : up/up', c: (L, A) => A.tunUp(L, 'LYON', 'Tu0') },
    { t: 'LYON route 10.1.0.0/24 vers Tunnel0', c: (L, A) => A.route(L, 'LYON', '10.1.0.10')?.ifn === 'Tu0' },
    { t: 'SRV-LYON (10.2.0.10) joint PC-PARIS (10.1.0.10) à travers le tunnel', c: (L, A) => A.ping(L, 'LYON', '10.1.0.10', '10.2.0.10') },
  ],
  hints: ['Ordre conseillé : proposal → policy → keyring → profile → transform-set → ipsec profile → interface Tunnel0 → route.', 'Dans le keyring de LYON, le pair s\'appelle PARIS et a l\'adresse 203.0.113.1. Le profil doit faire « match identity remote address 203.0.113.1 ».', 'Tunnel0 : adresse 172.16.0.2 255.255.255.252, tunnel source Gi0/0, tunnel destination 203.0.113.1, puis la route 10.1.0.0/24 via Tunnel0. Teste avec « ping 10.1.0.10 source gi0/1 ».'],
  solution: { LYON: 'enable\nconf t\n' + ike('PARIS', P_IP) + '\n' + vti(0, '172.16.0.2', P_IP, 'PARIS', '10.1.0.0') + '\nend' },
},
{ id: 'vpn-2', n: 2, title: 'La crypto map', level: 'Fondation', mins: 15,
  brief: `<p>Ici, pas d'interface tunnel : Paris utilise une <b>crypto map</b> (policy-based). Le trafic à chiffrer est décrit par l'ACL <code>VPN-TRAFIC</code> : <code>permit ip 10.1.0.0 0.0.0.255 10.2.0.0 0.0.0.255</code>.</p><p>Lyon a déjà sa partie IKEv2 et son transform-set. Il lui manque <b>l'ACL miroir</b> et <b>la crypto map</b>, appliquée sur Gi0/0.</p>`,
  routers: withCfg(R2, { PARIS: base(P_IP + ' 255.255.255.0', '10.1.0.1 255.255.255.0', '203.0.113.254') + '\n' + ike('LYON', L_IP) + '\n' + cmap('LYON', L_IP, '10.1.0.0 0.0.0.255 10.2.0.0 0.0.0.255'), LYON: base(L_IP + ' 255.255.255.0', '10.2.0.1 255.255.255.0', '198.51.100.254') + '\n' + ike('PARIS', P_IP) }),
  wan: { PARIS: 'Gi0/0', LYON: 'Gi0/0' }, hosts: hosts2, pos: pos2, lanOf: lan2,
  objectives: [
    { t: 'LYON a une ACL qui décrit le trafic 10.2.0.0/24 → 10.1.0.0/24', c: (L, A) => Object.values(A.R(L, 'LYON').acl).some(a => a.some(e => e.act === 'permit' && A.n2ip(e.s) === '10.2.0.0' && A.n2ip(e.d) === '10.1.0.0')) },
    { t: 'Crypto map appliquée sur Gi0/0 de LYON', c: (L, A) => !!A.R(L, 'LYON').ifs['Gi0/0'].cmap },
    { t: 'IKE SA et IPsec SA établies', c: (L, A) => !!A.sa(L, 'PARIS', 'LYON') },
    { t: 'PC-PARIS joint SRV-LYON', c: (L, A) => A.ping(L, 'PARIS', '10.2.0.10', '10.1.0.10') },
  ],
  hints: ['L\'ACL de Lyon est le <b>miroir</b> de celle de Paris : source et destination inversées.', 'crypto map CMAP-AURORA 10 ipsec-isakmp → set peer 203.0.113.1, set transform-set TS-AES, set ikev2-profile PROF-PARIS, match address …', 'N\'oublie pas « interface Gi0/0 » puis « crypto map CMAP-AURORA ». Aucune route n\'est nécessaire : la route par défaut envoie déjà vers Gi0/0.'],
  solution: { LYON: 'enable\nconf t\n' + cmap('PARIS', P_IP, '10.2.0.0 0.0.0.255 10.1.0.0 0.0.0.255') + '\nend' },
},
{ id: 'vpn-3', n: 3, title: 'La NAT qui avale le tunnel', level: 'Intermédiaire', mins: 20,
  brief: `<p>Lyon a changé de fournisseur : son routeur est désormais derrière un <b>CGNAT</b> (adresse privée 192.168.1.2, vue sur Internet comme 198.51.100.2). Depuis, le tunnel ne monte plus. Et même quand il montera, Paris enverra le trafic… en clair vers Internet.</p><p><b>Deux erreurs sur PARIS</b>. Contrainte : les PC de Paris doivent continuer à sortir sur Internet via la NAT.</p>`,
  routers: withCfg({ PARIS: R2.PARIS, LYON: { ifs: { 'Gi0/0': { ip: '192.168.1.2/24', desc: 'Box / CGNAT' }, 'Gi0/1': { ip: '10.2.0.1/24' } } } }, {
    PARIS: base(P_IP + ' 255.255.255.0', '10.1.0.1 255.255.255.0', '203.0.113.254') + '\n' + ike('LYON', L_IP) + '\n' + cmap('LYON', L_IP, '10.1.0.0 0.0.0.255 10.2.0.0 0.0.0.255') + `\nip access-list extended OUTSIDE-IN\n permit udp any host ${P_IP} eq 500\n permit esp any host ${P_IP}\n permit icmp any any\n deny ip any any log\ninterface Gi0/0\n ip access-group OUTSIDE-IN in\n ip nat outside\ninterface Gi0/1\n ip nat inside\nip access-list extended NAT-INET\n permit ip 10.1.0.0 0.0.0.255 any\nip nat inside source list NAT-INET interface Gi0/0 overload`,
    LYON: base('192.168.1.2 255.255.255.0', '10.2.0.1 255.255.255.0', '192.168.1.1') + '\n' + ike('PARIS', P_IP) + '\n' + cmap('PARIS', P_IP, '10.2.0.0 0.0.0.255 10.1.0.0 0.0.0.255') + `\ninterface Gi0/0\n ip nat outside\ninterface Gi0/1\n ip nat inside\nip access-list extended NAT-INET\n deny ip 10.2.0.0 0.0.0.255 10.1.0.0 0.0.0.255\n permit ip 10.2.0.0 0.0.0.255 any\nip nat inside source list NAT-INET interface Gi0/0 overload` }),
  wan: { PARIS: 'Gi0/0', LYON: 'Gi0/0' }, cgnat: { r: 'LYON', pub: L_IP }, hosts: hosts2, pos: { ...pos2, INET: [330, 250], CGNAT: [585, 250] }, lanOf: lan2,
  objectives: [
    { t: 'Le tunnel monte (en NAT-T, UDP 4500)', c: (L, A) => !!A.sa(L, 'PARIS', 'LYON')?.nt },
    { t: 'PC-PARIS joint SRV-LYON à travers le tunnel', c: (L, A) => A.ping(L, 'PARIS', '10.2.0.10', '10.1.0.10') },
    { t: 'Paris garde sa NAT Internet (permit 10.1.0.0/24 any)', c: (L, A) => (A.R(L, 'PARIS').acl['NAT-INET'] || []).some(e => e.act === 'permit' && A.n2ip(e.s) === '10.1.0.0' && e.dw === 0xFFFFFFFF) && A.R(L, 'PARIS').nat.length > 0 },
    { t: 'L\'ACL d\'entrée de Paris reste active', c: (L, A) => A.R(L, 'PARIS').ifs['Gi0/0'].aclIn === 'OUTSIDE-IN' },
  ],
  hints: ['Lance « debug crypto ikev2 » sur LYON et regarde « show logging » sur PARIS : un message %SEC-6-IPACCESSLOGP te dit quel port est refusé.', 'Derrière une NAT, IKEv2 bascule sur UDP 4500 et y encapsule l\'ESP (NAT-T). Ajoute-le dans OUTSIDE-IN, avant la ligne « deny ip any any log » (un numéro de séquence entre 10 et 40).', 'La NAT s\'applique AVANT la crypto map : le trafic vers Lyon est traduit en 203.0.113.1 et ne correspond plus à VPN-TRAFIC. Ajoute une ligne deny 10.1.0.0 → 10.2.0.0 au début de NAT-INET (regarde comment LYON l\'a fait).'],
  solution: { PARIS: `enable\nconf t\nip access-list extended OUTSIDE-IN\n 15 permit udp any host ${P_IP} eq 4500\nip access-list extended NAT-INET\n 5 deny ip 10.1.0.0 0.0.0.255 10.2.0.0 0.0.0.255\nend` },
},
{ id: 'vpn-4', n: 4, title: 'Le détective', level: 'Intermédiaire', mins: 20,
  brief: `<p>Un prestataire a configuré le tunnel route-based entre Paris et Lyon. Il « marche sur le papier ». En réalité, <b>trois erreurs</b> se cachent côté LYON, une par étape : IKE_SA_INIT, IKE_AUTH, puis acheminement.</p><p>Applique la méthode : <code>show crypto ikev2 sa</code>, <code>debug crypto ikev2</code>, <code>show crypto ipsec sa</code>, puis le routage.</p>`,
  routers: withCfg(R2, { PARIS: base(P_IP + ' 255.255.255.0', '10.1.0.1 255.255.255.0', '203.0.113.254') + '\n' + ike('LYON', L_IP) + '\n' + vti(0, '172.16.0.1', L_IP, 'LYON', '10.2.0.0'), LYON: base(L_IP + ' 255.255.255.0', '10.2.0.1 255.255.255.0', '198.51.100.254') + '\n' + ike('PARIS', P_IP, { grp: '19', psk: 'Aur0ra!Vpn' }) + '\n' + vti(0, '172.16.0.2', P_IP, 'PARIS', null) + '\nip route 10.1.0.0 255.255.255.0 198.51.100.254' }),
  wan: { PARIS: 'Gi0/0', LYON: 'Gi0/0' }, hosts: hosts2, pos: pos2, lanOf: lan2,
  objectives: [
    { t: 'IKE_SA_INIT réussit (propositions compatibles)', c: (L, A) => { const r = A.R(L, 'LYON'); return Object.values(r.prop).some(p => p.grp.includes('14')); } },
    { t: 'Le tunnel est UP', c: (L, A) => !!A.sa(L, 'PARIS', 'LYON') },
    { t: 'SRV-LYON joint PC-PARIS', c: (L, A) => A.ping(L, 'LYON', '10.1.0.10', '10.2.0.10') },
    { t: 'Le trafic passe bien chiffré (route via Tunnel0)', c: (L, A) => A.route(L, 'LYON', '10.1.0.10')?.ifn === 'Tu0' },
  ],
  hints: ['NO_PROPOSAL_CHOSEN = les propositions IKE ne se recoupent pas. Compare « show crypto ikev2 proposal » des deux côtés.', 'AUTHENTICATION_FAILED = clé pré-partagée différente (attention aux majuscules) ou identité non reconnue.', 'Tunnel UP mais ping KO ? Regarde « show ip route » : par où LYON envoie-t-il 10.1.0.0/24 ?'],
  solution: { LYON: `enable\nconf t\ncrypto ikev2 proposal PROP-AURORA\n no group 19\n group 14\ncrypto ikev2 keyring KR-AURORA\n peer PARIS\n  pre-shared-key ${PSK}\nno ip route 10.1.0.0 255.255.255.0\nip route 10.1.0.0 255.255.255.0 Tunnel0\nend` },
},
{ id: 'vpn-5', n: 5, title: 'Le hub et ses rayons', level: 'Avancé', mins: 20,
  brief: `<p>Une troisième agence ouvre à <b>Nantes</b> (Internet ${N_IP}, LAN 10.3.0.0/24). Le siège (hub) est déjà prêt avec Tunnel1 vers Nantes (172.16.0.5/30). Configure <b>NANTES en rayon</b> (Tunnel0, 172.16.0.6/30), puis fais en sorte que <b>Nantes et Lyon se joignent en passant par Paris</b>.</p>`,
  routers: (() => { const o = clone(R2); o.NANTES = { ifs: { 'Gi0/0': { ip: N_IP + '/24', desc: 'Internet' }, 'Gi0/1': { ip: '10.3.0.1/24', desc: 'LAN Nantes' } } };
    o.PARIS.cfg = base(P_IP + ' 255.255.255.0', '10.1.0.1 255.255.255.0', '203.0.113.254') + '\n' + ike('LYON', L_IP) + `\ncrypto ikev2 keyring KR-AURORA\n peer NANTES\n  address ${N_IP}\n  pre-shared-key ${PSK}\ncrypto ikev2 profile PROF-NANTES\n match identity remote address ${N_IP} 255.255.255.255\n authentication remote pre-share\n authentication local pre-share\n keyring local KR-AURORA\n` + vti(0, '172.16.0.1', L_IP, 'LYON', '10.2.0.0') + '\n' + vti(1, '172.16.0.5', N_IP, 'NANTES', '10.3.0.0');
    o.LYON.cfg = base(L_IP + ' 255.255.255.0', '10.2.0.1 255.255.255.0', '198.51.100.254') + '\n' + ike('PARIS', P_IP) + '\n' + vti(0, '172.16.0.2', P_IP, 'PARIS', '10.1.0.0');
    o.NANTES.cfg = base(N_IP + ' 255.255.255.0', '10.3.0.1 255.255.255.0', '192.0.2.254'); return o; })(),
  wan: { PARIS: 'Gi0/0', LYON: 'Gi0/0', NANTES: 'Gi0/0' }, hosts: [...hosts2, { name: 'PC-NANTES', ip: '10.3.0.10', r: 'NANTES' }],
  pos: { PARIS: [380, 92], LYON: [595, 186], NANTES: [165, 186], INET: [380, 250], 'PC-PARIS': [505, 38], 'SRV-LYON': [705, 110], 'PC-NANTES': [55, 110] }, lanOf: { ...lan2, NANTES: '10.3.0.0/24' }, bend: 42,
  objectives: [
    { t: 'Tunnel PARIS ↔ NANTES UP', c: (L, A) => !!A.sa(L, 'PARIS', 'NANTES') },
    { t: 'PC-NANTES joint PC-PARIS', c: (L, A) => A.ping(L, 'NANTES', '10.1.0.10', '10.3.0.10') },
    { t: 'PC-NANTES joint SRV-LYON (via le hub)', c: (L, A) => A.ping(L, 'NANTES', '10.2.0.10', '10.3.0.10') },
    { t: 'Aucun tunnel direct Nantes ↔ Lyon', c: (L, A) => !A.sa(L, 'NANTES', 'LYON') },
  ],
  hints: ['NANTES se configure exactement comme LYON au lab 1, avec ses propres adresses (Tunnel0 172.16.0.6/30, pair 203.0.113.1).', 'Dans un hub-and-spoke, un rayon envoie TOUT le trafic inter-sites vers le hub : sur NANTES, routes 10.1.0.0/24 et 10.2.0.0/24 via Tunnel0.', 'Le retour aussi doit exister : LYON doit savoir joindre 10.3.0.0/24… par son propre tunnel vers Paris.'],
  solution: { NANTES: 'enable\nconf t\n' + ike('PARIS', P_IP) + '\n' + vti(0, '172.16.0.6', P_IP, 'PARIS', '10.1.0.0') + '\nip route 10.2.0.0 255.255.255.0 Tunnel0\nend', LYON: 'enable\nconf t\nip route 10.3.0.0 255.255.255.0 Tunnel0\nend' },
},
{ id: 'vpn-6', n: 6, title: 'La nuit du tunnel', level: 'Avancé', mins: 25,
  brief: `<p>02 h 47. Après une « petite modif » de la veille, le VPN policy-based Paris–Lyon est tombé. Le directeur de Lyon doit présenter des chiffres à 8 h.</p><p><b>Trois erreurs</b>, réparties sur les deux routeurs. Les deux sites doivent garder leur NAT Internet.</p>`,
  routers: withCfg(R2, {
    PARIS: base(P_IP + ' 255.255.255.0', '10.1.0.1 255.255.255.0', '203.0.113.254') + '\n' + ike('LYON', L_IP, { kaddr: '198.51.100.20' }) + '\n' + cmap('LYON', L_IP, '10.1.0.0 0.0.0.255 10.2.0.0 0.0.0.255') + `\ninterface Gi0/0\n ip nat outside\ninterface Gi0/1\n ip nat inside\nip access-list extended NAT-INET\n deny ip 10.1.0.0 0.0.0.255 10.2.0.0 0.0.0.255\n permit ip 10.1.0.0 0.0.0.255 any\nip nat inside source list NAT-INET interface Gi0/0 overload`,
    LYON: base(L_IP + ' 255.255.255.0', '10.2.0.1 255.255.255.0', '198.51.100.254') + '\n' + ike('PARIS', P_IP) + '\n' + cmap('PARIS', P_IP, '10.2.0.0 0.0.0.255 10.1.0.0 0.0.1.255') + `\ninterface Gi0/0\n ip nat outside\ninterface Gi0/1\n ip nat inside\nip access-list extended NAT-INET\n permit ip 10.2.0.0 0.0.0.255 any\nip nat inside source list NAT-INET interface Gi0/0 overload` }),
  wan: { PARIS: 'Gi0/0', LYON: 'Gi0/0' }, hosts: hosts2, pos: pos2, lanOf: lan2,
  objectives: [
    { t: 'IKE_AUTH réussit (identités et clés)', c: (L, A) => Object.values(A.R(L, 'PARIS').kr).some(k => Object.values(k.peers).some(p => p.addr != null && A.n2ip(p.addr) === '198.51.100.2')) },
    { t: 'Le tunnel est UP (proxy-IDs en miroir)', c: (L, A) => !!A.sa(L, 'PARIS', 'LYON') },
    { t: 'SRV-LYON joint PC-PARIS, et l\'inverse', c: (L, A) => A.ping(L, 'LYON', '10.1.0.10', '10.2.0.10') && A.ping(L, 'PARIS', '10.2.0.10', '10.1.0.10') },
    { t: 'Les deux sites gardent leur NAT Internet', c: (L, A) => ['PARIS', 'LYON'].every(r => (A.R(L, r).acl['NAT-INET'] || []).some(e => e.act === 'permit' && e.dw === 0xFFFFFFFF)) },
  ],
  hints: ['Commence par le haut : « debug crypto ikev2 » sur les deux routeurs. Le premier message d\'erreur te dit à quelle étape ça casse.', '« Failed to locate an item in the database » côté PARIS : regarde le keyring de près. Ensuite, TS_UNACCEPTABLE : compare les deux ACL VPN-TRAFIC caractère par caractère.', 'Tunnel UP mais SRV-LYON ne joint rien ? Compare la NAT-INET de LYON à celle de PARIS.'],
  solution: { PARIS: `enable\nconf t\ncrypto ikev2 keyring KR-AURORA\n peer LYON\n  address ${L_IP}\nend`, LYON: 'enable\nconf t\nip access-list extended VPN-TRAFIC\n no permit ip 10.2.0.0 0.0.0.255 10.1.0.0 0.0.1.255\n permit ip 10.2.0.0 0.0.0.255 10.1.0.0 0.0.0.255\nip access-list extended NAT-INET\n 5 deny ip 10.2.0.0 0.0.0.255 10.1.0.0 0.0.0.255\nend' },
},
];
G.LABS = LABS;
if (typeof module !== 'undefined') module.exports = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

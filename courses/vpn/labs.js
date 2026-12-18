/* Uptime — cours VPN IPsec : les 8 missions. Chacune se résout entièrement au terminal IOS XE (la solution est
   rejouée ligne à ligne) ; les objectifs lisent l'état du réseau simulé (SA négociées, routes installées, ACL,
   certificats, horloge, compteurs ESP), jamais la frappe. Les configurations de départ des missions 1 à 6 sont
   celles de la première version du cours : les journaux de commandes des apprenants s'y rejouent à l'identique. */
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

// ---------------------------------------------------------------- missions 7 et 8 : PKI d'Aurora, suite ANSSI, secours 4G
const PKI_IP = '203.0.113.10', NDES = '5F2A9C41D07B3E88', G4_PUB = '192.0.2.140';
const PKI_SRV = { name: 'SRV-PKI', ip: PKI_IP, svc: ['ntp', 'scep', 'crl'] };
// NTP, domaine, clé RSA 3072 et trustpoint vers le NDES d'Aurora (le certificat est posé par « enrolled »)
const PKI_BASE = (site, key, ntp) => `ntp server ${ntp || PKI_IP}
ip domain name aurora-sport.fr
crypto key generate rsa general-keys label ${key} modulus 3072
crypto pki trustpoint AURORA-CA
 enrollment url http://${PKI_IP}:80/certsrv/mscep/mscep.dll
 subject-name CN=${site}.vpn.aurora-sport.fr,O=Aurora Sport,C=FR
 subject-alt-name ${site}.vpn.aurora-sport.fr
 revocation-check crl
 rsakeypair ${key}
 serial-number none
 ip-address none`;
// IKEv2 et ESP selon le guide IPsec de l'ANSSI : AES-GCM, SHA-384, courbe P-384 (groupe 20), certificats, PFS
const ANSSI = (PEER, peer, dpd) => `crypto ikev2 proposal PROP-ANSSI
 encryption aes-gcm-256
 prf sha384
 group 20
crypto ikev2 policy POL-AURORA
 proposal PROP-ANSSI
crypto ikev2 profile PROF-${PEER}
 match identity remote fqdn ${peer}.vpn.aurora-sport.fr
 identity local fqdn ${peer === 'lyon' ? 'paris' : 'lyon'}.vpn.aurora-sport.fr
 authentication remote rsa-sig
 authentication local rsa-sig
 pki trustpoint AURORA-CA${dpd ? '\n ' + dpd : ''}
crypto ipsec transform-set TS-GCM esp-gcm 256
 mode tunnel
crypto ipsec profile IPSEC-${PEER}
 set transform-set TS-GCM
 set pfs group20
 set ikev2-profile PROF-${PEER}`;
const vtiG = (n, tip, peerIp, PEER, src, desc, fvrf) => `interface Tunnel${n}${desc ? '\n description ' + desc : ''}
 ip address ${tip} 255.255.255.252
 tunnel source ${src}
 tunnel mode ipsec ipv4
 tunnel destination ${peerIp}${fvrf ? '\n tunnel vrf ' + fvrf : ''}
 tunnel protection ipsec profile IPSEC-${PEER}`;

const LABS = [
// ======================================================================== mission 1
{ id: 'vpn-1', n: 1, title: 'Premier tunnel', level: 'Fondation', mins: 15,
  brief: `<p>Paris (le siège) est prêt : son tunnel IPsec vers Lyon est entièrement configuré. <b>À toi de configurer Lyon en miroir</b>, en route-based (interface Tunnel0, IKEv2, clé pré-partagée <code>${PSK}</code>).</p><p>Astuce : <code>show run</code> sur PARIS te montre le modèle. Tout ce qui pointe vers Lyon doit pointer vers Paris (${P_IP}).</p>`,
  routers: withCfg(R2, { PARIS: base(P_IP + ' 255.255.255.0', '10.1.0.1 255.255.255.0', '203.0.113.254') + '\n' + ike('LYON', L_IP) + '\n' + vti(0, '172.16.0.1', L_IP, 'LYON', '10.2.0.0'), LYON: base(L_IP + ' 255.255.255.0', '10.2.0.1 255.255.255.0', '198.51.100.254') }),
  wan: { PARIS: 'Gi0/0', LYON: 'Gi0/0' }, hosts: hosts2, pos: pos2, lanOf: lan2,
  objectives: [
    { t: 'IKE SA établie entre PARIS et LYON', c: (L, A) => !!A.sa(L, 'PARIS', 'LYON') },
    { t: 'Interface Tunnel0 de LYON : up/up', c: (L, A) => A.tunUp(L, 'LYON', 'Tu0') },
    { t: 'LYON route 10.1.0.0/24 vers Tunnel0', c: (L, A) => A.route(L, 'LYON', '10.1.0.10')?.ifn === 'Tu0' },
    { t: 'SRV-LYON (10.2.0.10) joint PC-PARIS (10.1.0.10) à travers le tunnel', c: (L, A) => A.ping(L, 'LYON', '10.1.0.10', '10.2.0.10') },
    { t: 'Configuration de LYON sauvegardée (write memory) après le dernier changement', c: (L, A) => A.saved(L, 'LYON') },
  ],
  hints: ['Ordre conseillé : proposal → policy → keyring → profile → transform-set → ipsec profile → interface Tunnel0 → route.', 'Dans le keyring de LYON, le pair s\'appelle PARIS et a l\'adresse 203.0.113.1. Le profil doit faire « match identity remote address 203.0.113.1 ».', 'Tunnel0 : adresse 172.16.0.2 255.255.255.252, tunnel source Gi0/0, tunnel destination 203.0.113.1, puis la route 10.1.0.0/24 via Tunnel0. Teste avec « ping 10.1.0.10 source gi0/1 ».', 'Quand tout est vert, « show crypto ikev2 sa » doit afficher READY et « show crypto ipsec sa » des compteurs encaps/decaps qui montent. Termine par « write memory » : un routeur qui redémarre perd tout ce qui n\'a pas été sauvegardé.'],
  solution: { LYON: 'enable\nconf t\n' + ike('PARIS', P_IP) + '\n' + vti(0, '172.16.0.2', P_IP, 'PARIS', '10.1.0.0') + '\nend\nshow crypto ikev2 sa\nping 10.1.0.10 source Gi0/1\nwrite memory' },
},
// ======================================================================== mission 2
{ id: 'vpn-2', n: 2, title: 'La crypto map', level: 'Fondation', mins: 15,
  brief: `<p>Ici, pas d'interface tunnel : Paris utilise une <b>crypto map</b> (policy-based). Le trafic à chiffrer est décrit par l'ACL <code>VPN-TRAFIC</code> : <code>permit ip 10.1.0.0 0.0.0.255 10.2.0.0 0.0.0.255</code>.</p><p>Lyon a déjà sa partie IKEv2 et son transform-set. Il lui manque <b>l'ACL miroir</b> et <b>la crypto map</b>, appliquée sur Gi0/0.</p>`,
  routers: withCfg(R2, { PARIS: base(P_IP + ' 255.255.255.0', '10.1.0.1 255.255.255.0', '203.0.113.254') + '\n' + ike('LYON', L_IP) + '\n' + cmap('LYON', L_IP, '10.1.0.0 0.0.0.255 10.2.0.0 0.0.0.255'), LYON: base(L_IP + ' 255.255.255.0', '10.2.0.1 255.255.255.0', '198.51.100.254') + '\n' + ike('PARIS', P_IP) }),
  wan: { PARIS: 'Gi0/0', LYON: 'Gi0/0' }, hosts: hosts2, pos: pos2, lanOf: lan2,
  objectives: [
    { t: 'LYON a une ACL qui décrit le trafic 10.2.0.0/24 → 10.1.0.0/24', c: (L, A) => Object.values(A.R(L, 'LYON').acl).some(a => a.some(e => e.act === 'permit' && A.n2ip(e.s) === '10.2.0.0' && A.n2ip(e.d) === '10.1.0.0')) },
    { t: 'Crypto map appliquée sur Gi0/0 de LYON', c: (L, A) => !!A.R(L, 'LYON').ifs['Gi0/0'].cmap },
    { t: 'IKE SA et IPsec SA établies', c: (L, A) => !!A.sa(L, 'PARIS', 'LYON') },
    { t: 'PC-PARIS joint SRV-LYON', c: (L, A) => A.ping(L, 'PARIS', '10.2.0.10', '10.1.0.10') },
    { t: 'Du trafic a réellement traversé la SA : compteurs encaps et decaps de LYON supérieurs à zéro', c: (L, A) => { const s = A.sa(L, 'PARIS', 'LYON'); const c = s && (L.st.cnt[s.key] || {}).LYON; return !!(c && c.enc > 0 && c.dec > 0); } },
  ],
  hints: ['L\'ACL de Lyon est le <b>miroir</b> de celle de Paris : source et destination inversées.', 'crypto map CMAP-AURORA 10 ipsec-isakmp → set peer 203.0.113.1, set transform-set TS-AES, set ikev2-profile PROF-PARIS, match address …', 'N\'oublie pas « interface Gi0/0 » puis « crypto map CMAP-AURORA ». Aucune route n\'est nécessaire : la route par défaut envoie déjà vers Gi0/0.', 'Les compteurs ne bougent que si du vrai trafic passe : « ping 10.1.0.10 source Gi0/1 » depuis LYON, puis « show crypto ipsec sa » (lignes #pkts encaps et #pkts decaps).'],
  solution: { LYON: 'enable\nconf t\n' + cmap('PARIS', P_IP, '10.2.0.0 0.0.0.255 10.1.0.0 0.0.0.255') + '\nend\nping 10.1.0.10 source Gi0/1\nshow crypto ipsec sa\nshow crypto map' },
},
// ======================================================================== mission 3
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
    { t: 'Trafic chiffré constaté sur PARIS : paquets encapsulés en NAT-T et réponses déchiffrées', c: (L, A) => { const s = A.sa(L, 'PARIS', 'LYON'); const c = s && s.nt && (L.st.cnt[s.key] || {}).PARIS; return !!(c && c.enc > 0 && c.dec > 0); } },
  ],
  hints: ['Lance « debug crypto ikev2 » sur LYON et regarde « show logging » sur PARIS : un message %SEC-6-IPACCESSLOGP te dit quel port est refusé.', 'Derrière une NAT, IKEv2 bascule sur UDP 4500 et y encapsule l\'ESP (NAT-T). Ajoute-le dans OUTSIDE-IN, avant la ligne « deny ip any any log » (un numéro de séquence entre 10 et 40).', 'La NAT s\'applique AVANT la crypto map : le trafic vers Lyon est traduit en 203.0.113.1 et ne correspond plus à VPN-TRAFIC. Ajoute une ligne deny 10.1.0.0 → 10.2.0.0 au début de NAT-INET (regarde comment LYON l\'a fait).', 'Vérifie le résultat depuis PARIS : « ping 10.2.0.10 source Gi0/1 », puis « show crypto ipsec sa » doit indiquer « port 4500 » et « in use settings ={Tunnel UDP-Encaps, } ». « show ip nat translations » ne doit plus montrer le trafic vers 10.2.0.10.'],
  solution: { PARIS: `enable\nshow logging | include IPACCESSLOGP\nconf t\nip access-list extended OUTSIDE-IN\n 15 permit udp any host ${P_IP} eq 4500\nip access-list extended NAT-INET\n 5 deny ip 10.1.0.0 0.0.0.255 10.2.0.0 0.0.0.255\nend\nping 10.2.0.10 source Gi0/1\nshow crypto ipsec sa\nshow ip nat translations` },
},
// ======================================================================== mission 4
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
  hints: ['NO_PROPOSAL_CHOSEN = les propositions IKE ne se recoupent pas. Compare « show crypto ikev2 proposal » des deux côtés.', 'AUTHENTICATION_FAILED = clé pré-partagée différente (attention aux majuscules) ou identité non reconnue.', 'Tunnel UP mais ping KO ? Regarde « show ip route » : par où LYON envoie-t-il 10.1.0.0/24 ?', 'Dans l\'ordre : « no group 19 » puis « group 14 » dans la proposition, la bonne clé (Aur0ra!VPN, sensible à la casse) dans le keyring, puis remplace la route statique qui part vers l\'opérateur par une route via Tunnel0.'],
  solution: { LYON: `enable\nshow crypto ikev2 sa\ndebug crypto ikev2\nshow crypto ikev2 proposal\nconf t\ncrypto ikev2 proposal PROP-AURORA\n no group 19\n group 14\ncrypto ikev2 keyring KR-AURORA\n peer PARIS\n  pre-shared-key ${PSK}\nno ip route 10.1.0.0 255.255.255.0\nip route 10.1.0.0 255.255.255.0 Tunnel0\nend\nundebug all\nshow ip route 10.1.0.10` },
},
// ======================================================================== mission 5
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
    { t: 'Configurations de NANTES et de LYON sauvegardées', c: (L, A) => A.saved(L, 'NANTES') && A.saved(L, 'LYON') },
  ],
  hints: ['NANTES se configure exactement comme LYON au lab 1, avec ses propres adresses (Tunnel0 172.16.0.6/30, pair 203.0.113.1).', 'Dans un hub-and-spoke, un rayon envoie TOUT le trafic inter-sites vers le hub : sur NANTES, routes 10.1.0.0/24 et 10.2.0.0/24 via Tunnel0.', 'Le retour aussi doit exister : LYON doit savoir joindre 10.3.0.0/24… par son propre tunnel vers Paris.', 'Teste depuis NANTES : « ping 10.2.0.10 source Gi0/1 ». Si ça échoue, « show ip route » sur les trois routeurs : chaque saut doit connaître le réseau de destination ET le chemin retour. N\'oublie pas « write memory » sur NANTES et sur LYON.'],
  solution: { NANTES: 'enable\nconf t\n' + ike('PARIS', P_IP) + '\n' + vti(0, '172.16.0.6', P_IP, 'PARIS', '10.1.0.0') + '\nip route 10.2.0.0 255.255.255.0 Tunnel0\nend\nwrite memory', LYON: 'enable\nconf t\nip route 10.3.0.0 255.255.255.0 Tunnel0\nend\nwrite memory' },
},
// ======================================================================== mission 6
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
    { t: 'Corrections sauvegardées sur PARIS et sur LYON avant 8 h', c: (L, A) => A.saved(L, 'PARIS') && A.saved(L, 'LYON') },
  ],
  hints: ['Commence par le haut : « debug crypto ikev2 » sur les deux routeurs. Le premier message d\'erreur te dit à quelle étape ça casse.', '« Failed to locate an item in the database » côté PARIS : regarde le keyring de près. Ensuite, TS_UNACCEPTABLE : compare les deux ACL VPN-TRAFIC caractère par caractère.', 'Tunnel UP mais SRV-LYON ne joint rien ? Compare la NAT-INET de LYON à celle de PARIS.', 'Les trois corrections : l\'adresse du pair LYON dans le keyring de PARIS (198.51.100.2), la wildcard de VPN-TRAFIC sur LYON (0.0.0.255, pas 0.0.1.255), et la ligne « 5 deny ip 10.2.0.0 0.0.0.255 10.1.0.0 0.0.0.255 » en tête de NAT-INET sur LYON. Puis « write memory » des deux côtés.'],
  solution: { PARIS: `enable\ndebug crypto ikev2\nconf t\ncrypto ikev2 keyring KR-AURORA\n peer LYON\n  address ${L_IP}\nend\nundebug all\nwrite memory`, LYON: 'enable\nshow access-lists VPN-TRAFIC\nconf t\nip access-list extended VPN-TRAFIC\n no permit ip 10.2.0.0 0.0.0.255 10.1.0.0 0.0.1.255\n permit ip 10.2.0.0 0.0.0.255 10.1.0.0 0.0.0.255\nip access-list extended NAT-INET\n 5 deny ip 10.2.0.0 0.0.0.255 10.1.0.0 0.0.0.255\nend\nwrite memory' },
},
// ======================================================================== mission 7 : certificats et suite ANSSI
{ id: 'vpn-7', n: 7, title: 'Le tunnel de nouvelle génération', level: 'Avancé', mins: 35,
  brief: `<p>Mardi, 9 h. <b>Karim</b> a tranché après l'audit de l'ANSSI chez un club voisin : plus de clé pré-partagée entre les sites d'Aurora, plus d'algorithmes d'avant 2015. Cette nuit, <b>Quentin</b> a migré PARIS : authentification par <b>certificats</b> délivrés par l'autorité émettrice d'Aurora (<i>Aurora Issuing CA 01</i>), IKEv2 en <b>AES-GCM-256 / PRF SHA-384 / groupe 20</b>, ESP en <b>AES-GCM 256</b> avec PFS groupe 20, DPD. Depuis, le tunnel vers Lyon est tombé : <b>à toi de migrer LYON</b>.</p>
<ul><li>Serveur NTP et NDES (SCEP) d'Aurora, dans la DMZ du siège : <code>${PKI_IP}</code>. URL SCEP : <code>http://${PKI_IP}:80/certsrv/mscep/mscep.dll</code>.</li>
<li>Mot de passe de défi NDES, à usage unique, fourni par Sofiane : <code>${NDES}</code>.</li>
<li>Identité IKE de Lyon : <code>lyon.vpn.aurora-sport.fr</code> ; celle de Paris : <code>paris.vpn.aurora-sport.fr</code>.</li>
<li>Clé RSA dédiée <code>LYON-VPN</code>, 3072 bits (référentiel de l'ANSSI au-delà de 2030). Vérification de révocation par CRL conservée.</li></ul>
<p>Le tunnel Tunnel0, son adresse et sa route sont déjà en place : on change <b>comment</b> il s'authentifie et chiffre, pas <b>où</b> il passe. <code>show running-config</code> sur PARIS te donne le modèle.</p>`,
  routers: {
    PARIS: { ifs: R2.PARIS.ifs, cfg: base(P_IP + ' 255.255.255.0', '10.1.0.1 255.255.255.0', '203.0.113.254') + '\n' + PKI_BASE('paris', 'PARIS-VPN') + '\n' + ANSSI('LYON', 'lyon', 'dpd 10 3 periodic') + '\n' + vtiG(0, '172.16.0.1', L_IP, 'LYON', 'Gi0/0') + '\nip route 10.2.0.0 255.255.255.0 Tunnel0', enrolled: [{ tp: 'AURORA-CA' }] },
    LYON: { ifs: R2.LYON.ifs, cfg: base(L_IP + ' 255.255.255.0', '10.2.0.1 255.255.255.0', '198.51.100.254') + '\n' + ike('PARIS', P_IP) + '\n' + vti(0, '172.16.0.2', P_IP, 'PARIS', '10.1.0.0') },
  },
  wan: { PARIS: 'Gi0/0', LYON: 'Gi0/0' }, hosts: hosts2, inet: [PKI_SRV], ndesPassword: NDES,
  pos: { ...pos2, PARIS: [235, 120], LYON: [525, 120], 'PC-PARIS': [85, 120], 'SRV-LYON': [675, 120], INET: [380, 238], 'SRV-PKI': [600, 252] }, lanOf: lan2,
  objectives: [
    { t: 'LYON synchronise son horloge sur le serveur NTP d\'Aurora (203.0.113.10)', c: (L, A) => A.synced(L, 'LYON') },
    { t: 'Paire de clés RSA d\'au moins 3072 bits rattachée au trustpoint AURORA-CA de LYON', c: (L, A) => { const r = A.R(L, 'LYON'), tp = r.tp['AURORA-CA']; const k = tp && tp.kp && r.keys[tp.kp]; return !!(k && k.mod >= 3072); } },
    { t: 'AC d\'Aurora authentifiée et certificat de LYON délivré, valide à l\'heure du routeur, CRL vérifiable', c: (L, A) => { const tp = A.R(L, 'LYON').tp['AURORA-CA']; return !!(tp && tp.rev === 'crl' && tp.cert && /lyon\.vpn\.aurora-sport\.fr/i.test(tp.cert.subj + ' ' + (tp.cert.san || ''))) && A.certOk(L, 'LYON', 'AURORA-CA'); } },
    { t: 'Suite conforme sur LYON : IKE en AES-GCM-256, PRF SHA-384, groupe 20 ; ESP en AES-GCM 256 avec PFS groupe 20 ; aucun algorithme obsolète', c: (L, A) => { const ps = A.props(L, 'LYON'); const r = A.R(L, 'LYON'), pp = r.ipsp[r.ifs.Tu0 && r.ifs.Tu0.tun.prot], ts = pp && r.tset[pp.tset]; return ps.length > 0 && ps.every(p => !A.weak(p)) && ps.some(p => p.enc.includes('aes-gcm-256') && p.prf.includes('sha384') && p.grp.includes('20')) && !!ts && ts.enc === 'esp-gcm 256' && pp.pfs === 'group20'; } },
    { t: 'Tunnel PARIS ↔ LYON UP, authentifié par certificats dans les deux sens (Auth sign et verify : RSA)', c: (L, A) => { const s = A.sa(L, 'PARIS', 'LYON'); return !!(s && s.auth.PARIS === 'RSA' && s.auth.LYON === 'RSA'); } },
    { t: 'SRV-LYON joint PC-PARIS à travers le tunnel', c: (L, A) => A.ping(L, 'LYON', '10.1.0.10', '10.2.0.10') && A.route(L, 'LYON', '10.1.0.10')?.ifn === 'Tu0' },
    { t: 'Plus aucune clé pré-partagée sur LYON : keyring supprimé, PSK refusée par le profil', c: (L, A) => { const r = A.R(L, 'LYON'); return !Object.keys(r.kr).length && Object.values(r.prof).every(p => !p.authR.includes('pre-share') && p.authL !== 'pre-share'); } },
  ],
  hints: [
    'Commence par l\'heure : un certificat n\'est valide qu\'entre deux dates, et un routeur sans NTP se croit en 1993 après un redémarrage. « show clock » puis « ntp server 203.0.113.10 » et « show ntp associations » (astérisque devant le serveur = synchronisé).',
    'Puis la PKI, dans cet ordre : « crypto key generate rsa general-keys label LYON-VPN modulus 3072 », « crypto pki trustpoint AURORA-CA » (enrollment url, subject-name CN=lyon.vpn.aurora-sport.fr,O=Aurora Sport,C=FR, subject-alt-name, revocation-check crl, rsakeypair LYON-VPN, serial-number none, ip-address none), « crypto pki authenticate AURORA-CA » (réponds yes) et « crypto pki enroll AURORA-CA » (mot de passe NDES deux fois, puis yes).',
    'Ensuite IKEv2 : une proposition PROP-ANSSI (encryption aes-gcm-256, prf sha384, group 20 ; pas d\'« integrity » avec GCM) mise dans la policy à la place de PROP-AURORA. Dans PROF-PARIS : « match identity remote fqdn paris.vpn.aurora-sport.fr », « identity local fqdn lyon.vpn.aurora-sport.fr », « authentication local rsa-sig », « authentication remote rsa-sig », « no authentication remote pre-share », « pki trustpoint AURORA-CA », « no keyring local ».',
    'ESP : « crypto ipsec transform-set TS-GCM esp-gcm 256 » (sans HMAC : GCM authentifie déjà), puis dans IPSEC-PARIS « set transform-set TS-GCM » et « set pfs group20 ». Supprime enfin « crypto ikev2 keyring KR-AURORA ». Vérifie avec « show crypto ikev2 sa detailed » : Auth sign: RSA, Auth verify: RSA, Remote id: paris.vpn.aurora-sport.fr.',
  ],
  solution: { LYON: `enable
show clock
show crypto ikev2 sa
conf t
ntp server ${PKI_IP}
ip domain name aurora-sport.fr
do show ntp associations
crypto key generate rsa general-keys label LYON-VPN modulus 3072
crypto pki trustpoint AURORA-CA
 enrollment url http://${PKI_IP}:80/certsrv/mscep/mscep.dll
 subject-name CN=lyon.vpn.aurora-sport.fr,O=Aurora Sport,C=FR
 subject-alt-name lyon.vpn.aurora-sport.fr
 revocation-check crl
 rsakeypair LYON-VPN
 serial-number none
 ip-address none
 exit
crypto pki authenticate AURORA-CA
yes
crypto pki enroll AURORA-CA
${NDES}
${NDES}
yes
crypto ikev2 proposal PROP-ANSSI
 encryption aes-gcm-256
 prf sha384
 group 20
crypto ikev2 policy POL-AURORA
 proposal PROP-ANSSI
 no proposal PROP-AURORA
no crypto ikev2 proposal PROP-AURORA
crypto ikev2 profile PROF-PARIS
 no match identity remote address ${P_IP} 255.255.255.255
 match identity remote fqdn paris.vpn.aurora-sport.fr
 identity local fqdn lyon.vpn.aurora-sport.fr
 authentication local rsa-sig
 authentication remote rsa-sig
 no authentication remote pre-share
 pki trustpoint AURORA-CA
 no keyring local
 dpd 10 3 periodic
crypto ipsec transform-set TS-GCM esp-gcm 256
 mode tunnel
crypto ipsec profile IPSEC-PARIS
 set transform-set TS-GCM
 set pfs group20
no crypto ikev2 keyring KR-AURORA
no crypto ipsec transform-set TS-AES
end
show crypto pki certificates
show crypto ikev2 sa detailed
ping 10.1.0.10 source Gi0/1
write memory` },
},
// ======================================================================== mission 8 : boss
{ id: 'vpn-8', n: 8, title: 'Le jour du derby', level: 'Avancé', mins: 45,
  brief: `<p>Samedi, 6 h 10. Derby à 21 h : la billetterie de l'agence de Lyon tourne sur l'ERP du siège. Pour ce jour-là, <b>Ondalis</b> a ajouté à Lyon une <b>box 4G de secours</b> (derrière le CGNAT de l'opérateur mobile, adresse publique ${G4_PUB}) : un second tunnel, <b>Tunnel1</b>, isolé dans la VRF de transport <code>INET-4G</code>, doit prendre le relais si la fibre tombe. Puis une coupure de courant a redémarré le routeur de Lyon dans la nuit. Résultat : <b>plus aucun tunnel</b>.</p>
<p><b>Quatre erreurs</b>, réparties sur PARIS et LYON. Contraintes de Karim : certificats et suite ANSSI conservés, l'ACL d'entrée de Paris reste appliquée et ne s'ouvre qu'au strict nécessaire, <b>Tunnel0 (fibre) doit rester le chemin normal</b>, Tunnel1 seulement en secours. Le simulateur vérifie la bascule sur une copie de l'état : fibre coupée <i>chez l'opérateur</i>, interface toujours « up ».</p>`,
  routers: {
    PARIS: { ifs: R2.PARIS.ifs, enrolled: [{ tp: 'AURORA-CA' }], cfg: base(P_IP + ' 255.255.255.0', '10.1.0.1 255.255.255.0', '203.0.113.254') + '\n' + PKI_BASE('paris', 'PARIS-VPN') + '\n' + ANSSI('LYON', 'lyon', 'dpd 10 3 periodic') + '\n' + vtiG(0, '172.16.0.1', L_IP, 'LYON', 'Gi0/0', 'Lien principal fibre Lyon') + '\n' + vtiG(1, '172.16.1.1', G4_PUB, 'LYON', 'Gi0/0', 'Secours 4G Lyon') + `\nip route 10.2.0.0 255.255.255.0 Tunnel0\nip route 10.2.0.0 255.255.255.0 Tunnel1 250\nip access-list extended OUTSIDE-IN\n 10 permit udp any host ${P_IP} eq 500\n 20 permit esp any host ${P_IP}\n 30 permit icmp any any\n 40 deny ip any any log\ninterface Gi0/0\n ip access-group OUTSIDE-IN in` },
    LYON: { ifs: { ...R2.LYON.ifs, 'Gi0/2': { ip: '192.168.8.2/24', desc: 'Box 4G de secours (CGNAT)' } }, enrolled: [{ tp: 'AURORA-CA', ageDays: 20 }], cfg: `vrf definition INET-4G\n address-family ipv4\n exit-address-family\n` + base(L_IP + ' 255.255.255.0', '10.2.0.1 255.255.255.0', '198.51.100.254') + `\ninterface Gi0/2\n vrf forwarding INET-4G\n ip address 192.168.8.2 255.255.255.0\nip route vrf INET-4G 0.0.0.0 0.0.0.0 192.168.8.1\n` + PKI_BASE('lyon', 'LYON-VPN', '203.0.113.100') + '\n' + ANSSI('PARIS', 'paris', null) + '\n' + vtiG(0, '172.16.0.2', P_IP, 'PARIS', 'Gi0/0', 'Principal fibre') + '\n' + vtiG(1, '172.16.1.2', P_IP, 'PARIS', 'Gi0/2', 'Secours 4G', 'INET-4G') + '\nip route 10.1.0.0 255.255.255.0 Tunnel0\nip route 10.1.0.0 255.255.255.0 Tunnel1' },
  },
  wan: { PARIS: 'Gi0/0', LYON: ['Gi0/0', 'Gi0/2'] }, cgnat: { r: 'LYON', ifn: 'Gi0/2', pub: G4_PUB }, hosts: hosts2, inet: [PKI_SRV], ndesPassword: NDES,
  pos: { PARIS: [215, 112], LYON: [545, 112], INET: [360, 248], CGNAT: [612, 236], 'PC-PARIS': [70, 112], 'SRV-LYON': [690, 112], 'SRV-PKI': [120, 252] }, lanOf: lan2, bend: 70,
  objectives: [
    { t: 'Horloge de LYON synchronisée par NTP : ses certificats et ceux de Paris redeviennent valides', c: (L, A) => A.synced(L, 'LYON') && A.certOk(L, 'LYON', 'AURORA-CA') },
    { t: 'Tunnel principal (Tunnel0, fibre) UP et authentifié par certificats', c: (L, A) => { const s = A.saOn(L, 'LYON', 'Tu0'); return !!(s && s.auth.LYON === 'RSA' && s.auth.PARIS === 'RSA'); } },
    { t: 'Tunnel de secours (Tunnel1, 4G derrière CGNAT) UP en NAT-T, dans la VRF INET-4G', c: (L, A) => { const s = A.saOn(L, 'LYON', 'Tu1'); return !!(s && s.nt && A.R(L, 'LYON').ifs.Tu1.tun.vrf === 'INET-4G'); } },
    { t: 'En temps normal, SRV-LYON ↔ PC-PARIS passe uniquement par Tunnel0, dans les deux sens', c: (L, A) => A.ping(L, 'LYON', '10.1.0.10', '10.2.0.10') && A.paths(L, 'LYON', '10.1.0.10').join() === 'Tu0' && A.paths(L, 'PARIS', '10.2.0.10').join() === 'Tu0' },
    { t: 'Fibre de Lyon coupée chez l\'opérateur : le trafic bascule seul sur Tunnel1 et passe encore', c: (L, A) => A.whatIf(L, A.cut('LYON', 'Gi0/0'), L2 => A.ping(L2, 'LYON', '10.1.0.10', '10.2.0.10') && A.paths(L2, 'LYON', '10.1.0.10').join() === 'Tu1' && A.paths(L2, 'PARIS', '10.2.0.10').join() === 'Tu1') },
    { t: 'OUTSIDE-IN reste appliquée sur PARIS et n\'ouvre que IKE (UDP 500), NAT-T (UDP 4500), ESP et ICMP', c: (L, A) => { const r = A.R(L, 'PARIS'), acl = r.acl['OUTSIDE-IN'] || []; return r.ifs['Gi0/0'].aclIn === 'OUTSIDE-IN' && acl.some(e => e.act === 'permit' && e.proto === 'udp' && e.port === 4500) && acl.filter(e => e.act === 'permit').every(e => (e.proto === 'udp' && [500, 4500].includes(e.port)) || e.proto === 'esp' || e.proto === 'icmp'); } },
  ],
  hints: [
    'Méthode : un routeur qui vient de redémarrer, des certificats… « show clock » sur LYON. Une étoile et une date de 1993 : l\'horloge n\'est pas synchronisée. « show ntp associations » montre à quel serveur il parle, et « show logging » les messages %PKI-3-CERTIFICATE_INVALID_NOT_YET_VALID.',
    'Une fois l\'heure juste, Tunnel0 monte mais pas Tunnel1. Tunnel1 sort par la 4G, derrière un CGNAT : IKEv2 bascule sur UDP 4500 (NAT-T). Regarde « show logging | include IPACCESSLOGP » sur PARIS.',
    'Tout monte ? « show ip route 10.1.0.0 » sur LYON : deux chemins de même distance (ECMP), donc la 4G porte du trafic en temps normal. Une route de secours « flottante » se déclare avec une distance administrative plus grande que celle du principal (Paris utilise 250).',
    'Dernière erreur, invisible tant que la fibre marche : si la fibre est coupée chez l\'opérateur, l\'interface Gi0/0 reste up et, sans DPD, LYON garde sa SA périmée et sa route via Tunnel0. Compare « show crypto ikev2 profile » sur les deux routeurs : il manque « dpd 10 3 periodic » côté LYON.',
    'Variante tout aussi valable pour la bascule : une sonde IP SLA vers 203.0.113.1 par Gi0/0, un « track 10 ip sla 10 reachability » et « ip route 10.1.0.0 255.255.255.0 Tunnel0 track 10 ». Le simulateur vérifie le résultat, pas la méthode ; la DPD reste recommandée pour nettoyer les SA mortes.',
  ],
  solution: { LYON: `enable
show clock detail
show ntp associations
show logging | include PKI
conf t
no ntp server 203.0.113.100
ntp server ${PKI_IP}
crypto ikev2 profile PROF-PARIS
 dpd 10 3 periodic
no ip route 10.1.0.0 255.255.255.0 Tunnel1
ip route 10.1.0.0 255.255.255.0 Tunnel1 250
end
show ntp status
show crypto pki trustpoints status
show ip route vrf INET-4G
ping vrf INET-4G ${P_IP}
write memory`, PARIS: `enable
show logging | include IPACCESSLOGP
conf t
ip access-list extended OUTSIDE-IN
 15 permit udp any host ${P_IP} eq 4500
end
show crypto session detail
show crypto ikev2 sa
show ip route 10.2.0.0
write memory` },
  solOrder: ['LYON', 'PARIS'],
},
];

// ---------------------------------------------------------------- mémo de fin de brief : comment prouver le résultat
// Les objectifs sont vérifiés sur l'état du réseau simulé ; ce mémo donne les commandes qui montrent ce même état.
const MEMO = {
  'vpn-1': [['show crypto ikev2 sa', 'IKE SA en état READY, « Auth sign: PSK »'], ['show interfaces Tunnel0', '« line protocol is up » et « Tunnel protection via IPSec »'], ['show ip route 10.1.0.10', 'la route part par Tunnel0'], ['ping 10.1.0.10 source Gi0/1', 'cinq « ! » : le ping part du LAN de Lyon, donc traverse le tunnel'], ['write memory', 'la configuration survit au prochain redémarrage']],
  'vpn-2': [['show crypto map', 'pair, transform-set, ACL et interface : tout ce que la crypto map applique'], ['show access-lists VPN-TRAFIC', 'l\'ACL miroir de celle de Paris'], ['ping 10.1.0.10 source Gi0/1', 'du trafic intéressant : c\'est lui qui déclenche la négociation'], ['show crypto ipsec sa', 'compteurs #pkts encaps et #pkts decaps supérieurs à zéro']],
  'vpn-3': [['show logging | include IPACCESSLOGP', 'les paquets refusés par OUTSIDE-IN, avec leur port'], ['show access-lists', 'l\'ordre des lignes : la première qui correspond gagne'], ['show crypto ipsec sa', '« port 4500 » et « Tunnel UDP-Encaps » une fois le tunnel monté'], ['show ip nat translations', 'le trafic vers Lyon ne doit plus y apparaître']],
  'vpn-4': [['show crypto ikev2 sa', 'pas de SA : la négociation échoue'], ['debug crypto ikev2', 'l\'étape qui casse, puis « undebug all »'], ['show crypto ikev2 proposal', 'les algorithmes des deux côtés'], ['show ip route 10.1.0.10', 'une fois le tunnel UP, par où part le trafic']],
  'vpn-5': [['show crypto session', 'un tunnel UP-ACTIVE vers le hub'], ['show ip route', 'sur chaque rayon : les LAN distants via Tunnel0'], ['ping 10.2.0.10 source Gi0/1', 'depuis NANTES, à travers le hub'], ['write memory', 'sur NANTES et sur LYON']],
  'vpn-6': [['debug crypto ikev2', 'sur les deux routeurs, un à la fois'], ['show crypto ikev2 sa', 'IKE_SA_INIT et IKE_AUTH réussis = READY'], ['show access-lists', 'VPN-TRAFIC et NAT-INET, caractère par caractère'], ['ping 10.1.0.10 source Gi0/1', 'dans les deux sens, depuis chaque LAN']],
  'vpn-7': [['show clock', 'pas d\'étoile devant l\'heure : l\'horloge est synchronisée'], ['show crypto pki trustpoints status', 'AC authentifiée, certificat du routeur présent'], ['show crypto pki certificates', 'sujet, dates de validité, point de distribution de la CRL'], ['show crypto ikev2 sa detailed', '« Auth sign: RSA, Auth verify: RSA », identités FQDN'], ['show crypto ipsec sa', '« transform: esp-gcm 256 » et « PFS (Y/N): Y, DH group: group20 »']],
  'vpn-8': [['show clock', 'l\'étoile signale une horloge non synchronisée'], ['show logging | include PKI|IPACCESSLOGP', 'les deux familles de messages qui comptent ici'], ['show ip route 10.1.0.0', 'une seule entrée en temps normal, via Tunnel0'], ['show crypto ikev2 profile', 'la ligne « DPD » des deux côtés'], ['show crypto session brief', 'les deux tunnels UA, dont le secours en port 4500']],
};
// ---------------------------------------------------------------- solution expliquée : le pourquoi de chaque bloc, affiché au-dessus du script
const STEPS = {
  'vpn-1': [
    'Sur LYON, <b>proposition et policy IKEv2</b> identiques à celles de Paris (AES-CBC-256, SHA-256, groupe 14) : sans algorithme commun, IKE_SA_INIT échoue en NO_PROPOSAL_CHOSEN.',
    '<b>Keyring</b> : le pair PARIS, son adresse publique 203.0.113.1 et la même clé pré-partagée, au caractère près.',
    '<b>Profil IKEv2</b> : il reconnaît Paris par son identité (son adresse) et dit comment s\'authentifier dans les deux sens (pre-share) avec quel keyring.',
    '<b>Transform-set et profil IPsec</b> : les algorithmes ESP et le lien entre ESP et le profil IKEv2.',
    '<b>Tunnel0</b> : source Gi0/0, destination Paris, mode IPsec, protection par le profil IPsec. Puis la <b>route</b> vers 10.1.0.0/24 via Tunnel0 : c\'est elle qui fait entrer le trafic dans le tunnel.',
    'Vérification par un ping depuis le LAN (source Gi0/1), puis <b>write memory</b>.',
  ],
  'vpn-2': [
    'L\'<b>ACL VPN-TRAFIC</b> de Lyon est le miroir de celle de Paris : source 10.2.0.0/24, destination 10.1.0.0/24, mêmes wildcards.',
    'L\'<b>entrée de crypto map</b> réunit le pair, le transform-set, le profil IKEv2 et l\'ACL. Tant qu\'il manque le pair ou l\'ACL, IOS la laisse désactivée.',
    'La crypto map s\'<b>applique sur l\'interface de sortie</b> Gi0/0 : c\'est là que le routeur compare chaque paquet sortant à l\'ACL.',
    'Aucune route à ajouter : la route par défaut envoie déjà 10.1.0.0/24 vers Gi0/0, où la crypto map l\'intercepte.',
    'Un <b>ping depuis le LAN</b> déclenche la négociation et fait monter les compteurs encaps/decaps.',
  ],
  'vpn-3': [
    '<b>show logging</b> sur PARIS montre des paquets UDP 4500 refusés par OUTSIDE-IN : Lyon est derrière un CGNAT, IKEv2 a basculé en NAT-T.',
    'Ligne <b>15 permit udp any host 203.0.113.1 eq 4500</b> : insérée avant le « deny ip any any log » de la ligne 40, sinon elle ne servirait jamais.',
    'Une fois le tunnel UP, le trafic vers Lyon part encore en clair : la <b>NAT</b> s\'applique avant la crypto map et remplace la source 10.1.0.x par 203.0.113.1, qui ne correspond plus à VPN-TRAFIC.',
    'Ligne <b>5 deny ip 10.1.0.0 0.0.0.255 10.2.0.0 0.0.0.255</b> en tête de NAT-INET : c\'est l\'exemption de NAT. La ligne permit qui suit garde la NAT Internet des postes de Paris.',
    'Ping depuis le LAN de Paris : « Tunnel UDP-Encaps » et port 4500 dans show crypto ipsec sa, plus aucune traduction vers 10.2.0.10.',
  ],
  'vpn-4': [
    '<b>debug crypto ikev2</b> sur LYON : « Failed to find a matching policy ». Les propositions diffèrent sur le groupe DH : 19 à Lyon, 14 à Paris. On retire 19 et on met 14.',
    'L\'étape suivante échoue en AUTHENTICATION_FAILED : la clé de Lyon est « Aur0ra!Vpn » au lieu de « Aur0ra!VPN ». Une PSK est sensible à la casse.',
    'Tunnel UP, mais le ping échoue : la route vers 10.1.0.0/24 pointe vers la passerelle de l\'opérateur, donc le trafic part en clair sur Internet. On la remplace par une route via <b>Tunnel0</b>.',
    'show ip route 10.1.0.10 confirme la sortie par Tunnel0 ; undebug all avant de partir.',
  ],
  'vpn-5': [
    'NANTES se configure en rayon exactement comme Lyon au premier jour : IKEv2, keyring vers Paris, profil, transform-set, profil IPsec, <b>Tunnel0</b> en 172.16.0.6/30.',
    'Sur NANTES, deux routes via Tunnel0 : <b>10.1.0.0/24</b> (le siège) et <b>10.2.0.0/24</b> (Lyon, joint en passant par le hub).',
    'Le hub sait déjà joindre Nantes (route via Tunnel1) et Lyon (via Tunnel0) : il relaie.',
    'Sur LYON, il manque le <b>chemin retour</b> : la route 10.3.0.0/24 via son Tunnel0 vers Paris. Sans elle, la réponse de SRV-LYON partirait vers Internet.',
    'Aucun tunnel direct Nantes ↔ Lyon : tout passe par le hub, c\'est le principe du hub-and-spoke. write memory sur les deux routeurs modifiés.',
  ],
  'vpn-6': [
    'debug sur PARIS : « Failed to locate an item in the database » à l\'authentification. Le keyring de Paris attend Lyon en 198.51.100.20 au lieu de 198.51.100.2 : on corrige l\'<b>adresse du pair</b>.',
    'Le tunnel avance jusqu\'à la Child SA et échoue en TS_UNACCEPTABLE : l\'ACL VPN-TRAFIC de Lyon a une wildcard 0.0.1.255 (un /23) au lieu de 0.0.0.255. On remplace la ligne par le <b>miroir exact</b> de celle de Paris.',
    'Tunnel UP mais SRV-LYON ne joint rien : la NAT-INET de Lyon traduit aussi le trafic vers Paris. On ajoute l\'<b>exemption de NAT</b> en tête (ligne 5 deny), comme sur Paris.',
    'Test dans les deux sens, puis write memory sur PARIS et sur LYON.',
  ],
  'vpn-7': [
    '<b>NTP</b> d\'abord : sans heure juste, aucun certificat n\'est valide. Le domaine sert au nom complet du routeur.',
    '<b>Clé RSA 3072 bits</b> dédiée (LYON-VPN) : c\'est la taille visée par l\'ANSSI au-delà de 2030.',
    '<b>Trustpoint AURORA-CA</b> : URL SCEP du NDES (chemin /certsrv/mscep/mscep.dll), sujet et SAN au nom lyon.vpn.aurora-sport.fr, révocation par CRL, clé LYON-VPN, et ni numéro de série ni adresse IP dans le sujet.',
    '<b>authenticate</b> récupère et fait accepter le certificat de l\'AC ; <b>enroll</b> envoie la demande signée avec le mot de passe de défi NDES, et le routeur reçoit son certificat.',
    'IKEv2 : proposition <b>PROP-ANSSI</b> (AES-GCM-256, PRF SHA-384, groupe 20) mise à la place de l\'ancienne dans la policy.',
    'Profil <b>PROF-PARIS</b> : identités FQDN des deux côtés, authentification rsa-sig locale et distante, retrait de pre-share, trustpoint, plus de keyring, DPD.',
    'ESP : transform-set <b>esp-gcm 256</b> (sans HMAC) et <b>PFS groupe 20</b> dans le profil IPsec existant de Tunnel0.',
    'Nettoyage : suppression du keyring et de l\'ancien transform-set, puis vérification (Auth sign/verify: RSA), ping et write memory.',
  ],
  'vpn-8': [
    '<b>LYON, l\'horloge</b> : show clock affiche 1993 avec une étoile. Le serveur NTP configuré (203.0.113.100) n\'existe pas ; le bon est 203.0.113.10. Dès la synchronisation, les certificats redeviennent valides et Tunnel0 monte.',
    '<b>LYON, la DPD</b> : le profil n\'en a pas. Sans elle, une panne en amont laisse la SA de Tunnel0 et sa route en place : le trafic part dans le vide au lieu de basculer.',
    '<b>LYON, la route de secours</b> : les deux routes vers 10.1.0.0/24 ont la même distance, donc le trafic se répartit sur la 4G. On la remplace par une route flottante à 250.',
    '<b>PARIS, le pare-feu</b> : Tunnel1 passe par un CGNAT, donc en NAT-T sur UDP 4500, que OUTSIDE-IN refuse. On ajoute la ligne 15 avant le deny final, sans rien ouvrir d\'autre.',
    'Vérifications : show ip route 10.2.0.0 sur PARIS (une seule entrée via Tunnel0), sessions UA des deux tunnels, ping dans la VRF INET-4G, puis write memory des deux côtés.',
  ],
};
for (const l of LABS) if (STEPS[l.id]) l.solutionSteps = STEPS[l.id];
for (const l of LABS) if (MEMO[l.id]) l.brief += `<div class="tip"><b>Pour prouver ton travail</b><ul>${MEMO[l.id].map(([c, w]) => `<li><code>${c}</code> : ${w}</li>`).join('')}</ul></div>`;
G.LABS = LABS;
if (typeof module !== 'undefined') module.exports = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

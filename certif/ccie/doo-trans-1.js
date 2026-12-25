/* Uptime — lab blanc CCIE, module Deploy, Operate and Optimize, section 3.0 n° 1 : le backbone MPLS d'Aurora, dual-stack.
   Six tâches, 15 points, 25 minutes. Moteur : cours ccimpls (G.CMPL). Format : tools/certif/LAB.md.
   Pannes au départ : loopback de PE2 en /24, filtre de P2 sans TCP 646 (tâche 1) ; as-override absent et prefix-list IPv6 sans le /64 des caisses sur PE2
   (tâche 2) ; lien P2-PE3 à 1500 octets et « mpls mtu 1504 » sur PE1 (tâche 5). Le schéma est en mode blind : il ne montre que les liens. */
(function (G) {
'use strict';
const L = G.UPTIME_LAB = G.UPTIME_LAB || {}; L.ccie = L.ccie || {};
const J = (...a) => a.flat(9).filter(Boolean).join('\n');
const M30 = '255.255.255.252', M24 = '255.255.255.0', M32 = '255.255.255.255', AS = 64600, CAS = 65010, F2 = [4, 6];

// ------------------------------------------------------------ le backbone : loopback 10.255.0.N, tranche de labels, liens
const NODE = { PE1: [1, 100], PE2: [2, 200], PE3: [3, 300], P1: [11, 1100], P2: [12, 1200], RR1: [21, 2100] }, CORE = Object.keys(NODE);
const WIRE = [['PE1:Gi0/0/0', 'P1:Gi0/0/0', '10.0.11'], ['PE1:Gi0/0/1', 'P2:Gi0/0/0', '10.0.12'], ['PE2:Gi0/0/0', 'P1:Gi0/0/1', '10.0.21'], ['PE2:Gi0/0/1', 'P2:Gi0/0/1', '10.0.22'],
  ['PE3:Gi0/0/0', 'P1:Gi0/0/2', '10.0.31'], ['PE3:Gi0/0/1', 'P2:Gi0/0/2', '10.0.32'], ['P1:Gi0/0/3', 'P2:Gi0/0/3', '10.0.1'], ['P1:Gi0/0/4', 'RR1:Gi0/0/0', '10.0.9']];
const lo = n => `10.255.0.${NODE[n][0]}`, PHY = n => Array.from({ length: n }, (_, k) => 'Gi0/0/' + k);
const ports = n => WIRE.flatMap(([a, b, net]) => [[a, 1, b], [b, 2, a]].filter(x => x[0].startsWith(n + ':')).map(([x, k, o]) => ({ ifn: x.split(':')[1], ip: `${net}.${k}`, to: o.split(':')[0] })));
// o.lom : masque de la loopback ; o.mtu : { interface: taille }
const core = (n, o = {}) => J(`mpls label range ${NODE[n][1]} ${NODE[n][1] + 99}`, 'interface lo0', ` ip address ${lo(n)} ${o.lom || M32}`,
  ports(n).map(p => [`interface ${p.ifn}`, ` description Vers ${p.to}`, ` mtu ${(o.mtu || {})[p.ifn] || 9000}`, ` ip address ${p.ip} ${M30}`, ' ip ospf network point-to-point', ' mpls ip']),
  'router ospf 1', ` router-id ${lo(n)}`, ' network 10.0.0.0 0.0.255.255 area 0', ` network ${lo(n)} 0.0.0.0 area 0`, 'mpls ldp router-id lo0 force');
// Sessions MP-BGP : peers = { voisin: familles }, rr = vrai sur le route reflector
const mp = (n, peers, rr) => J(`router bgp ${AS}`, ` bgp router-id ${lo(n)}`, ' no bgp default ipv4-unicast', Object.keys(peers).map(p => [` neighbor ${lo(p)} remote-as ${AS}`, ` neighbor ${lo(p)} description ${p}`, ` neighbor ${lo(p)} update-source lo0`]),
  F2.map(f => [` address-family vpnv${f}`, Object.keys(peers).filter(p => peers[p].includes(f)).map(p => [`  neighbor ${lo(p)} activate`, `  neighbor ${lo(p)} send-community extended`, rr && `  neighbor ${lo(p)} route-reflector-client`]), ' exit-address-family']));
// Filtre des ports qui mènent au local technique du stade ; ldp : lignes de la session LDP
const filtre = (ifn, ldp) => J('ip access-list extended LOCAL-STADE', ' permit tcp any any eq bgp', ' permit tcp any eq bgp any', ldp && [' permit tcp any any eq 646', ' permit tcp any eq 646 any'], ' deny tcp any any', ' permit ip any any', `interface ${ifn}`, ' ip access-group LOCAL-STADE in');

// ------------------------------------------------------------ les VPN. Réseau du service k au site s : 10.s.k.0/24 et 2001:db8:s:k::/64
// Services : 10 caisses, 20 logistique (IPv4 seulement), 30 Wi-Fi public, 90 essais. Sites : 1 siège, 2 premier stade, 3 Lyon, 4 entrepôt.
const vrf = (n, rd, imp, exp, v6 = true) => J(`vrf definition ${n}`, ` rd ${AS}:${rd}`, ` route-target export ${AS}:${exp}`, ` route-target import ${AS}:${imp}`, ' address-family ipv4', ' exit-address-family', v6 && [' address-family ipv6', ' exit-address-family']);
const N4 = (s, k) => `10.${s}.${k}.0/24`, N6 = (s, k) => `2001:DB8:${s}:${k}::/64`;
const lan = (ifn, v, s, k, d, v6 = true) => J(`interface ${ifn}`, ` description ${d}`, v && ` vrf forwarding ${v}`, ` ip address 10.${s}.${k}.1 ${M24}`, v6 && ` ipv6 address 2001:db8:${s}:${k}::1/64`);
const p4 = x => `172.16.${x}.1`, p6 = x => `2001:db8:a:${x}::1`, c4 = x => `172.16.${x}.2`, c6 = x => `2001:db8:a:${x}::2`;
const toCe = (ifn, x, d) => J(`interface ${ifn}`, ` description ${d}`, ' vrf forwarding CAISSES', ` ip address ${p4(x)} ${M30}`, ` ipv6 address ${p6(x)}/64`);
const ebgp = (x, pol4, pol6) => J(`router bgp ${AS}`, [[4, c4(x), pol4], [6, c6(x), pol6]].map(([f, ip, pol]) => [` address-family ipv${f} vrf CAISSES`, `  neighbor ${ip} remote-as ${CAS}`, `  neighbor ${ip} activate`, pol.map(p => `  neighbor ${ip} ${p}`), ' exit-address-family']));
const conn = (v, fs = F2) => J(`router bgp ${AS}`, fs.map(f => [` address-family ipv${f} vrf ${v}`, '  redistribute connected', ' exit-address-family']));
const ce = (s, more) => ({ phy: PHY(2), cfg: J('ipv6 unicast-routing', 'interface gi0/0/0', ' description Vers le backbone', ` ip address ${c4(s)} ${M30}`, ` ipv6 address ${c6(s)}/64`, lan('gi0/0/1', '', s, 10, 'Caisses'),
  more && ['interface lo90', ' description Reseau d essai', ` ip address 10.${s}.90.1 ${M24}`, ` ipv6 address 2001:db8:${s}:90::1/64`],
  `router bgp ${CAS}`, ` bgp router-id 10.${s}.10.1`, ` neighbor ${p4(s)} remote-as ${AS}`, ` neighbor ${p6(s)} remote-as ${AS}`,
  ' address-family ipv4', `  no neighbor ${p6(s)} activate`, `  network 10.${s}.10.0 mask ${M24}`, more && `  network 10.${s}.90.0 mask ${M24}`, ' exit-address-family',
  ' address-family ipv6', `  neighbor ${p6(s)} activate`, `  network 2001:db8:${s}:10::/64`, more && `  network 2001:db8:${s}:90::/64`, ' exit-address-family') });
const host = (n, r, ifn, s, k, v6 = true) => ({ n, r, ifn, ip: `10.${s}.${k}.10`, gw: `10.${s}.${k}.1`, ...(v6 ? { ip6: `2001:db8:${s}:${k}::10`, gw6: `2001:db8:${s}:${k}::1` } : {}) });

// ------------------------------------------------------------ ce que mesurent les objectifs (S : état, A : api du moteur)
const vpn = (S, A, n, v, ...ps) => !!v && ps.every(p => (A.rib(S, n, v, p) || {}).vpn);
const byBgp = (S, A, n, ...ps) => ps.every(p => (A.rib(S, n, '', p) || {}).code === 'B');
const never = (S, A, a, b, fs = F2) => fs.every(f => !A.host(S, a, b, { f }) && !A.host(S, b, a, { f }));
const cut = (S, A, n, dst) => { const w = G.CMPL.walk(S, n, '', { src: A.ip2n(lo(n)), dst: A.ip2n(dst), proto: 'tcp', sp: 40000, dp: 23 }); return !w.ok && w.why === 'A'; };
const noPeer = S => !S.c.ses.some(s => /^PE/.test(s.a) && s.v === '' && s.ip !== lo('RR1'));
const igpOnly = (S, A) => CORE.every(n => !!A.R(S, n).ospf[1] && A.R(S, n).routes.every(x => x.vrf) && ports(n).every(p => { const i = A.ifc(S, n, p.ifn); return i.os.cost == null && i.bw == null && !i.shut && !i.ip6.length; }));
const sameVrf = (S, n, v) => { const V = S.R[n].vrf[v]; return !!V && S.R[n].init.includes('\n' + G.CMPL.vrfText(v, V).join('\n') + '\n'); };

L.ccie['doo-trans-1'] = {
  title: 'Six semaines avant Lyon',
  engine: 'ccimpls',
  build: () => ({
    blind: true,
    brief: '<p>Aurora exploite son propre <b>backbone MPLS</b>, AS <b>64600</b> : <b>PE1</b> au siège, <b>PE2</b> au premier stade, <b>PE3</b> à Lyon, où il dessert déjà l\'entrepôt. <b>P1</b> et <b>P2</b> portent le trafic, <b>RR1</b> réfléchit les routes de VPN. Le second stade ouvre à Lyon dans six semaines.</p>'
      + '<p>Karim : « Cette nuit, un prestataire a remplacé PE2 et posé des filtres sur P1 et P2. Ce matin, les caisses du premier stade ne joignent plus la billetterie, ni en IPv4 ni en IPv6. Répare, puis raccorde Lyon. Et l\'entrepôt se plaint que ses gros fichiers ne passent pas. »</p>'
      + '<table><tr><th>VRF</th><th>Usage</th><th>Règle</th></tr><tr><td>CAISSES</td><td>Billetterie, eBGP avec les CE, tous dans l\'AS 65010</td><td>tous les sites se joignent</td></tr><tr><td>WIFI</td><td>Wi-Fi public, réseaux connectés aux PE</td><td>un stade joint le portail du siège, jamais un autre stade</td></tr><tr><td>LOGIS</td><td>Entrepôt, IPv4 seulement</td><td>en service, à ne pas perturber</td></tr></table>'
      + '<p><b>À raccorder sur PE3</b></p><ul><li>Gi0/0/2, CE-LYON (caisses) : <code>172.16.3.1/30</code> et <code>2001:db8:a:3::1/64</code> ; le CE est en <code>.2</code> et <code>::2</code>, déjà configuré.</li><li>Gi0/0/4, bornes Wi-Fi : <code>10.3.30.1/24</code> et <code>2001:db8:3:30::1/64</code>.</li></ul>'
      + '<p><b>Règles du backbone</b></p><ul><li>Chaque loopback est annoncée en <b>/32</b>. Tous les liens du cœur sont à <code>mtu 9000</code>.</li><li>Les VRF existantes gardent leurs route targets. Lyon suit le même plan.</li><li>Aucune route statique, aucun coût OSPF modifié, aucun lien coupé, aucune adresse IPv6 dans le cœur, aucune session BGP entre PE.</li><li>Les CE ne se modifient pas. Chaque routeur modifié est sauvegardé.</li></ul>',
    routers: {
      PE1: { phy: PHY(5), cfg: J(core('PE1'), 'interface gi0/0/0', ' mpls mtu 1504', 'ipv6 unicast-routing', vrf('CAISSES', 101, 10, 10), vrf('LOGIS', 201, 20, 20, false), vrf('WIFI', 301, 32, 31),
        toCe('gi0/0/2', 1, 'CE-SIEGE'), lan('gi0/0/3', 'LOGIS', 1, 20, 'Serveur logistique', false), lan('gi0/0/4', 'WIFI', 1, 30, 'Portail du Wi-Fi public'),
        mp('PE1', { RR1: F2 }), ebgp(1, ['as-override'], ['as-override']), conn('LOGIS', [4]), conn('WIFI')) },
      PE2: { phy: PHY(4), cfg: J(core('PE2', { lom: M24 }), 'ipv6 unicast-routing', vrf('CAISSES', 102, 10, 10), vrf('WIFI', 302, 31, 32), toCe('gi0/0/2', 2, 'CE-STADE'), lan('gi0/0/3', 'WIFI', 2, 30, 'Bornes Wi-Fi'),
        'ip prefix-list CAISSES-V4 permit 10.2.10.0/24', 'ipv6 prefix-list CAISSES-V6 permit 2001:db8:2::/48', 'route-map DU-STADE-V4 permit 10', ' match ip address prefix-list CAISSES-V4', 'route-map DU-STADE-V6 permit 10', ' match ipv6 address prefix-list CAISSES-V6',
        mp('PE2', { RR1: F2 }), ebgp(2, ['route-map DU-STADE-V4 in'], ['as-override', 'route-map DU-STADE-V6 in']), conn('WIFI')) },
      PE3: { phy: PHY(5), cfg: J(core('PE3', { mtu: { 'Gi0/0/1': 1500 } }), vrf('LOGIS', 203, 20, 20, false), lan('gi0/0/3', 'LOGIS', 4, 20, 'Entrepot', false), 'interface gi0/0/2', ' description CE-LYON', 'interface gi0/0/4', ' description Bornes Wi-Fi Lyon', mp('PE3', { RR1: [4] }), conn('LOGIS', [4])) },
      P1: { phy: PHY(5), cfg: J(core('P1'), filtre('gi0/0/1', true)) },
      P2: { phy: PHY(4), cfg: J(core('P2', { mtu: { 'Gi0/0/2': 1500 } }), filtre('gi0/0/1', false)) },
      RR1: { phy: PHY(1), cfg: J(core('RR1'), mp('RR1', { PE1: F2, PE2: F2, PE3: [4] }, true)) },
      'CE-SIEGE': ce(1), 'CE-STADE': ce(2, true), 'CE-LYON': ce(3),
    },
    links: [...WIRE.map(([a, b]) => [a, b, { lab: ' ' }]), ...[['PE1', 'CE-SIEGE'], ['PE2', 'CE-STADE'], ['PE3', 'CE-LYON']].map(([p, c]) => [p + ':Gi0/0/2', c + ':Gi0/0/0', { lab: ' ' }])],
    hosts: [host('SRV-BIL', 'CE-SIEGE', 'Gi0/0/1', 1, 10), host('CAISSE-ST', 'CE-STADE', 'Gi0/0/1', 2, 10), host('CAISSE-LY', 'CE-LYON', 'Gi0/0/1', 3, 10), host('SRV-LOG', 'PE1', 'Gi0/0/3', 1, 20, false), host('SCAN', 'PE3', 'Gi0/0/3', 4, 20, false),
      host('PORTAIL', 'PE1', 'Gi0/0/4', 1, 30), host('BORNE-ST', 'PE2', 'Gi0/0/3', 2, 30), host('BORNE-LY', 'PE3', 'Gi0/0/4', 3, 30)],
    pos: { PE1: [225, 120], P1: [385, 45], P2: [385, 160], PE2: [530, 45], PE3: [530, 160], RR1: [270, 30], 'CE-SIEGE': [65, 60], 'CE-STADE': [700, 25], 'CE-LYON': [700, 150] },
    hpos: { 'SRV-LOG': [100, 235], PORTAIL: [205, 250], 'BORNE-ST': [625, 100], SCAN: [415, 252], 'BORNE-LY': [640, 252] },
    tag: { ...Object.fromEntries(CORE.map(n => [n, lo(n)])), 'CE-SIEGE': ['SRV-BIL 10.1.10.10', '2001:db8:1:10::10'], 'CE-STADE': ['CAISSE-ST 10.2.10.10', '2001:db8:2:10::10'], 'CE-LYON': ['CAISSE-LY 10.3.10.10', '2001:db8:3:10::10'] },
    vc: { CAISSES: 0, WIFI: 1, LOGIS: 3 },
    objectives: [
      { t: 'Rétablis le transport vers le premier stade : un LSP complet entre PE1 et PE2, dans chaque sens, par P1 et aussi par P2. Les filtres posés cette nuit restent en service : depuis PE2, une connexion Telnet vers P1 ou P2 est toujours refusée.', pts: 3, pt: '3.2.a', see: 'ccimpls',
        why: 'La loopback de PE2 était en /24 : OSPF l\'annonce en /32, LDP n\'étiquette que le /24, et le LSP s\'arrête un saut trop tôt. Corrigée en /32, il restait le filtre de P2, sans `permit tcp any eq 646 any` : les hellos LDP passent, la session TCP jamais.',
        c: (S, A) => [['PE1', 'PE2'], ['PE2', 'PE1']].every(([a, b]) => A.lspN(S, a, lo(b) + '/32') === 2) && ['P1', 'P2'].every(p => A.ldp(S, 'PE2', p) && cut(S, A, 'PE2', lo(p))) && igpOnly(S, A) },
      { t: 'Rends la billetterie au premier stade : CAISSE-ST et SRV-BIL se joignent en IPv4 et en IPv6. PE2 refuse toujours les réseaux d\'essai que CE-STADE annonce par erreur, 10.2.90.0/24 et 2001:db8:2:90::/64 : ils n\'entrent pas dans le VPN.', pts: 3, pt: '3.2.b', see: 'ccimpls',
        why: 'Une faute par famille sur PE2. En IPv4, `as-override` manquait : CE-STADE lisait son propre AS et refusait les routes du siège. En IPv6, la prefix-list autorisait `2001:db8:2::/48` et rien d\'autre : il fallait le /64 des caisses, exactement, car `le 64` laisserait entrer le réseau d\'essai.',
        c: (S, A) => A.both(S, 'CAISSE-ST', 'SRV-BIL') && vpn(S, A, 'PE1', 'CAISSES', N4(2, 10), N6(2, 10)) && byBgp(S, A, 'CE-STADE', N4(1, 10), N6(1, 10))
          && ['PE1', 'PE2'].every(n => [N4(2, 90), N6(2, 90)].every(p => !A.rib(S, n, 'CAISSES', p))) && A.intact(S, 'CE-SIEGE', 'CE-STADE') },
      { t: 'Raccorde les caisses de Lyon au VPN de la billetterie : CE-LYON échange ses routes en BGP avec PE3, CAISSE-LY et SRV-BIL se joignent en IPv4 et en IPv6. RR1 reste le seul voisin MP-BGP de PE3.', pts: 4, pt: '3.2.b', see: 'ccimpls',
        why: 'PE3 ne parlait que VPNv4 : la famille `vpnv6` s\'active sur PE3 et sur RR1. La VRF reprend le route target 64600:10, avec `ipv6 unicast-routing`, une session eBGP par famille et `as-override`, puisque tous les CE sont dans l\'AS 65010.',
        c: (S, A) => { const v = A.ifc(S, 'PE3', 'Gi0/0/2').vrf; return !!v && A.both(S, 'CAISSE-LY', 'SRV-BIL') && !!A.bgp(S, 'PE3', c4(3), v) && !!A.bgp(S, 'PE3', c6(3), v) && A.est(S, 'PE3', 'RR1', 'vpn4') && A.est(S, 'PE3', 'RR1', 'vpn6') && noPeer(S)
          && vpn(S, A, 'PE3', v, N4(1, 10), N6(1, 10)) && vpn(S, A, 'PE1', 'CAISSES', N4(3, 10), N6(3, 10)) && byBgp(S, A, 'CE-LYON', N4(1, 10), N6(1, 10)) && ['PE1', 'PE2'].every(n => sameVrf(S, n, 'CAISSES')) && A.intact(S, 'CE-LYON', 'CE-SIEGE'); } },
      { t: 'Ouvre le Wi-Fi public de Lyon : BORNE-LY et PORTAIL se joignent en IPv4 et en IPv6. Les bornes des deux stades ne doivent avoir aucune route les unes vers les autres, et le Wi-Fi ne touche jamais aux caisses.', pts: 2, pt: '3.2.b', see: 'ccimpls',
        why: 'Le plan est asymétrique : le siège exporte 64600:31, les stades exportent 64600:32 et n\'importent que 64600:31. Recopier la VRF de PE1, ou importer les deux route targets, relierait les stades entre eux ou couperait le portail.',
        c: (S, A) => { const v = A.ifc(S, 'PE3', 'Gi0/0/4').vrf; return !!v && A.both(S, 'BORNE-LY', 'PORTAIL') && vpn(S, A, 'PE3', v, N4(1, 30), N6(1, 30)) && [N4(2, 30), N6(2, 30)].every(p => !A.rib(S, 'PE3', v, p)) && [N4(3, 30), N6(3, 30)].every(p => !A.rib(S, 'PE2', 'WIFI', p))
          && never(S, A, 'BORNE-LY', 'BORNE-ST') && never(S, A, 'BORNE-LY', 'SRV-BIL') && never(S, A, 'BORNE-LY', 'CAISSE-LY') && ['PE1', 'PE2'].every(n => sameVrf(S, n, 'WIFI')); } },
      { t: 'Règle le problème de l\'entrepôt : un paquet IP de 1500 octets, bit DF posé, passe entre SCAN et SRV-LOG dans les deux sens. Quel que soit le chemin, chaque lien du cœur doit accepter ce paquet avec ses deux labels, et tous les voisins OSPF restent FULL.', pts: 2, pt: '3.2.a', see: 'ccimpls',
        why: 'Deux labels ajoutent 8 octets : il faut 1508 partout. Le lien P2-PE3 était à 1500 des deux côtés, donc OSPF ne disait rien, et PE1 portait `mpls mtu 1504` vers P1, assez pour un seul label.',
        c: (S, A) => [['SCAN', 'SRV-LOG'], ['SRV-LOG', 'SCAN']].every(([a, b]) => A.host(S, a, b, { f: 4, len: 1500, df: true })) && CORE.every(n => ports(n).every(p => { const i = A.ifc(S, n, p.ifn); return i.mtu === 9000 && G.CMPL.mplsMtu(i) >= 1508 && G.CMPL.ipMtu(i) >= 1500 && A.full(S, n, p.ifn); })) },
      { t: 'Ne casse rien : SCAN joint toujours SRV-LOG, LOGIS reste isolée des autres VPN, les CE sont intacts, les règles du backbone sont respectées et chaque configuration est sauvegardée.', pts: 1, pt: '3.2.b', see: 'ccimpls', keep: 1,
        why: 'LOGIS marchait déjà et ne demandait que le réglage des MTU. Reste à relire les règles une par une et à taper `write memory` sur chaque routeur modifié.',
        c: (S, A) => A.host(S, 'SCAN', 'SRV-LOG', { f: 4 }) && A.host(S, 'SRV-LOG', 'SCAN', { f: 4 }) && ['SRV-BIL', 'PORTAIL', 'CAISSE-LY', 'BORNE-LY'].every(h => never(S, A, h, 'SRV-LOG', [4]) && never(S, A, h, 'SCAN', [4])) && ['PE1', 'PE3'].every(n => sameVrf(S, n, 'LOGIS'))
          && A.intact(S, 'CE-SIEGE', 'CE-STADE', 'CE-LYON') && igpOnly(S, A) && A.noStatic(S, ...Object.keys(S.R)) && noPeer(S) && A.saved(S, ...Object.keys(S.R)) },
    ],
    solutionSteps: [
      'Tâche 1, première faute : <code>show mpls forwarding-table</code> sur P1 donne « No Label » pour 10.255.0.2/32. LDP, sur PE2, n\'étiquette que 10.255.0.0/24 : la loopback a un mauvais masque.',
      'Tâche 1, seconde faute : <code>traceroute mpls multipath</code> depuis PE1 montre le chemin par P2 toujours rompu. P2 reçoit les hellos de PE2, sans session. Son filtre, comparé à celui de P1, n\'a pas les deux lignes TCP 646. On les insère avant le <code>deny</code>, sans retirer le filtre.',
      'Tâche 2 : le LSP est complet, il reste une faute par famille sur PE2. IPv4 : <code>as-override</code>. IPv6 : la prefix-list, à limiter au /64 des caisses. Sur un vrai routeur, un filtre d\'entrée modifié ne s\'applique qu\'après un <i>route refresh</i> (<code>soft in</code>).',
      'Tâche 5, tant qu\'on est dans le cœur : <code>mtu 9000</code> aux deux bouts du lien P2-PE3, et <code>no mpls mtu</code> sur PE1.',
      'Tâches 3 et 4 : lire <code>show vrf detail</code> sur PE1 et PE2 avant d\'écrire les deux VRF de PE3. Le Wi-Fi copie le stade, pas le siège. La famille VPNv6 s\'active sur PE3 et sur RR1.',
      'Tâche 6 : <code>write memory</code> sur chaque routeur modifié.',
    ],
    solOrder: ['PE1', 'PE2', 'P1', 'P2', 'RR1', 'PE3', 'CE-LYON'],
    solution: {
      PE1: J('enable', 'show ip route 10.255.0.2', 'traceroute mpls multipath ipv4 10.255.0.2/32', 'show vrf detail WIFI', 'show mpls interfaces detail | include Interface|MTU', 'configure terminal', 'interface gi0/0/0', ' no mpls mtu', 'end', 'write memory'),
      PE2: J('enable', 'show mpls ldp bindings', 'show ip interface brief', 'configure terminal', 'interface lo0', ` ip address ${lo('PE2')} ${M32}`, 'ipv6 prefix-list CAISSES-V6 permit 2001:db8:2:10::/64', 'no ipv6 prefix-list CAISSES-V6 permit 2001:db8:2::/48', `router bgp ${AS}`, ' address-family ipv4 vrf CAISSES', `  neighbor ${c4(2)} as-override`, 'end', 'show bgp vpnv6 unicast vrf CAISSES', 'show vrf detail WIFI', 'write memory'),
      P1: J('enable', 'show mpls forwarding-table', 'show ip access-lists'),
      P2: J('enable', 'show mpls ldp discovery', 'show mpls ldp neighbor', 'show ip access-lists', 'configure terminal', 'ip access-list extended LOCAL-STADE', ' 22 permit tcp any any eq 646', ' 24 permit tcp any eq 646 any', ' exit', 'interface gi0/0/2', ' mtu 9000', 'end', 'show mpls ldp neighbor', 'write memory'),
      RR1: J('enable', 'configure terminal', `router bgp ${AS}`, ' address-family vpnv6', `  neighbor ${lo('PE3')} activate`, `  neighbor ${lo('PE3')} send-community extended`, `  neighbor ${lo('PE3')} route-reflector-client`, 'end', 'write memory'),
      PE3: J('enable', 'configure terminal', 'ipv6 unicast-routing', 'interface gi0/0/1', ' mtu 9000', vrf('CAISSES', 103, 10, 10), vrf('WIFI', 303, 31, 32), toCe('gi0/0/2', 3, 'CE-LYON'), lan('gi0/0/4', 'WIFI', 3, 30, 'Bornes Wi-Fi Lyon'),
        `router bgp ${AS}`, ' address-family vpnv6', `  neighbor ${lo('RR1')} activate`, `  neighbor ${lo('RR1')} send-community extended`, ' exit-address-family', ebgp(3, ['as-override'], ['as-override']), conn('WIFI'),
        'end', 'show bgp all summary', 'show ip route vrf CAISSES', 'show ipv6 route vrf WIFI', 'show ip ospf neighbor', 'write memory'),
      'CE-LYON': J('enable', 'show ip route bgp', 'ping 10.1.10.10 source gi0/0/1', 'ping 2001:db8:1:10::10 source gi0/0/1'),
    },
  }),
};
})(typeof window !== 'undefined' ? window : globalThis);

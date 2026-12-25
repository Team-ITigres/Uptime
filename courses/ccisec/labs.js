/* Uptime — cours CCIE « Sécuriser le port, le routeur et le plan de contrôle » : les 8 missions (G.LABS) et les briques de réseau (G.CSC.LAB).
   Trois constructions (1, 2, 3), trois pannes (4, 5, 7), une optimisation mesurée (6), une section de lab blanc (8). Les objectifs essaient le réseau
   calculé par le modèle : un poste demande une adresse, un intrus se branche, un paquet part avec une fausse source. Ils ne lisent jamais la
   frappe ; toute solution qui respecte le cahier des charges est acceptée, les raccourcis interdits par l'énoncé sont refusés. */
(function (G) {
'use strict';
const X = G.CSC, P = '2001:db8:a0:', M24 = '255.255.255.0', M30 = '255.255.255.252', TZ = 'clock timezone CET 1 0\nclock summer-time CEST recurring last Sun Mar 2:00 last Sun Oct 3:00\n';
// interface de routeur : adresse IPv4 et masque, puis adresse IPv6, puis lignes en plus
const itf = (n, desc, v4, v6, more = '') => `interface ${n}\n${desc ? ` description ${desc}\n` : ''}${v4 ? ` ip address ${v4}\n` : ''}${v6 ? ` ipv6 address fe80::${v6[1] || 1} link-local\n ipv6 address ${v6[0]}\n` : ''}${more} no shutdown\n`;
const head = (n, lo) => `hostname ${n}\n${TZ}ipv6 unicast-routing\n${lo ? `interface Loopback0\n ip address ${lo} 255.255.255.255\n` : ''}`;
const acc = (p, desc, vlan, more = '') => `interface GigabitEthernet1/0/${p}\n description ${desc}\n switchport access vlan ${vlan}\n switchport mode access\n${more}`;
const trk = (p, desc, more = '') => `interface ${p}\n description ${desc}\n switchport mode trunk\n${more}`;
const WEB = o => Object.assign({ ip: '10.10.80.34/24', gw: '10.10.80.1', v6: P + '80::34/64', gw6: 'fe80::1', svc: ['tcp/443', 'tcp/22'] }, o);
const NAMES = { 'billetterie.aurora-sport.fr': ['10.10.80.34', P + '80::34'] };
X.LAB = { P, M24, M30, TZ, itf, head, acc, trk, WEB, NAMES };
const both = (A, L, h, a4, a6, pr, dp) => A.ok(L, h, a4, pr, dp) && A.ok(L, h, a6, pr, dp), none = (A, L, h, a4, a6, pr, dp) => !A.ok(L, h, a4, pr, dp) && !A.ok(L, h, a6, pr, dp);
const kill = n => M => { M.D[n].down = true; };
const W4 = '10.10.80.34', W6 = P + '80::34', GW = '10.10.10.1';

const LABS = [
// ==================================================================== 1. construction : AAA, CoPP, interfaces de gestion
{ id: 'ccisec-1', n: 1, title: 'Trois portes pour un routeur', level: 'Intermédiaire', mins: 35, view: 'cp nb',
  brief: '<p>L\'auditrice a rendu sa page sur <b>rt-siege01</b> : « Mot de passe partagé. Aucune trace. Et n\'importe qui, depuis Internet, peut occuper le processeur. » Karim veut la correction ce matin, <b>sans perdre un seul voisin</b>.</p><p><b>Cahier des charges</b></p><ul><li><b>Accès SSH</b> : TACACS+ sur <b>srv-tac01</b>, joint <b>en IPv6</b> (<code>2001:db8:a0:99::49</code>, clé <code>Tac-Aurora-27</code>). S\'il ne répond pas, et seulement dans ce cas, le compte local <code>secours</code> prend le relais.</li><li><b>Console</b> : compte local uniquement. Elle ne dépend jamais du serveur.</li><li>Le niveau vient de l\'autorisation d\'exec. Chaque commande de niveau 15 est <b>autorisée</b> par le serveur, avec le même repli, et <b>tracée</b> (accounting).</li><li><b>CoPP</b> : OSPF, OSPFv3 et BGP ne perdent rien, même si leur trafic décuple. L\'ICMP est limité à 100 paquets par seconde. Le reste est limité, <b>pas jeté en bloc</b>. Processeur sous 20 %.</li><li><b>Gestion</b> : en IPv4, SSH et SNMP ne sont reçus que par <code>Gi0/0/2</code>. En IPv6, que ce contrôle ne voit pas, SSH n\'est ouvert qu\'au réseau d\'administration, <code>2001:db8:a0:99::/64</code>.</li><li>Sauvegarde.</li></ul><p>Le compte <code>secours</code> (mot de passe <code>Coffre-Fort-27</code>, le même que pour <code>enable</code>) existe déjà. Quentin se connecte avec <code>quentin</code> / <code>Velo-2027</code> ; Léa, de l\'assistance, avec <code>lea</code> / <code>Tribune-27</code>, et le serveur ne lui permet que les <code>show</code>.</p>',
  routers: { 'rt-siege01': {}, 'adm-ql01': {}, 'srv-tac01': {} }, pos: { 'rt-siege01': [380, 95], 'rt-oper01': [110, 95], 'rt-siege02': [650, 95], ADM: [380, 200], 'adm-ql01': [210, 280], 'srv-tac01': [380, 280], mon01: [550, 280], 'client-ext': [110, 240] }, seg: { ADM: 'VLAN 99, administration' },
  net: { at: '08:40', devs: ['rt-siege01', 'rt-siege02', 'rt-oper01'],
    hosts: { 'adm-ql01': { ip: '10.10.99.10/24', gw: '10.10.99.1', v6: P + '99::10/64', gw6: 'fe80::1' }, 'srv-tac01': { ip: '10.10.99.49/24', gw: '10.10.99.1', v6: P + '99::49/64', gw6: 'fe80::1', svc: ['tcp/49', 'tcp/22'], tac: { clients: { '2001:DB8:A0:99::1': 'Tac-Aurora-27', '10.10.99.1': 'Tac-Aurora-27' }, users: { quentin: { pw: 'Velo-2027', priv: 15 }, lea: { pw: 'Tribune-27', priv: 15, permit: ['show', 'terminal', 'enable'] } } } }, mon01: { ip: '10.10.99.60/24', gw: '10.10.99.1', v6: P + '99::60/64', gw6: 'fe80::1' }, 'client-ext': { ip: '198.51.100.77/24', gw: '198.51.100.1', v6: '2001:db8:c77::77/64', gw6: 'fe80::1' } },
    segs: [{ id: 'W1', ends: ['rt-siege01:Gi0/0/0', 'rt-oper01:Gi0/0/0'] }, { id: 'CORE', ends: ['rt-siege01:Gi0/0/1', 'rt-siege02:Gi0/0/1'] }, { id: 'ADM', kind: 'lan', ends: ['rt-siege01:Gi0/0/2', 'adm-ql01', 'srv-tac01', 'mon01'] }, { id: 'CL', ends: ['client-ext', 'rt-oper01:Gi0/0/1'] }],
    adj: [{ pr: 'bgp', a: 'rt-siege01:Gi0/0/0', b: 'rt-oper01:Gi0/0/0', as: [64512, 64700], pps: 40, sz: 400 }, { pr: 'ospf', a: 'rt-siege01:Gi0/0/1', b: 'rt-siege02:Gi0/0/1', pps: 6 }, { pr: 'ospfv3', a: 'rt-siege01:Gi0/0/1', b: 'rt-siege02:Gi0/0/1', pps: 6 }], routes: { 'rt-siege01': [['198.51.100.0/24', '203.0.113.1', 'Gi0/0/0', 'B']] },
    traffic: [{ n: 'Balayage SSH', d: 'rt-siege01', i: 'Gi0/0/0', pr: 'tcp', s: '198.51.100.77', dst: '203.0.113.2', sp: 40022, dp: 22, pps: 5200, sz: 64 }, { n: 'Ping en masse', d: 'rt-siege01', i: 'Gi0/0/0', pr: 'icmp', s: '198.51.100.77', dst: '203.0.113.2', pps: 6100, sz: 100 }, { n: 'Ping IPv6 en masse', d: 'rt-siege01', i: 'Gi0/0/0', pr: 'icmp', ty: 128, s: '2001:db8:c77::77', dst: '2001:db8:f1::2', pps: 1900, sz: 100 }, { n: 'SSH de Quentin', d: 'rt-siege01', i: 'Gi0/0/2', pr: 'tcp', s: '10.10.99.10', dst: '10.10.99.1', sp: 51000, dp: 22, pps: 8, sz: 120, good: true }, { n: 'TACACS+', d: 'rt-siege01', i: 'Gi0/0/2', pr: 'tcp', s: P + '99::49', dst: P + '99::1', sp: 49, dp: 41200, ack: true, pps: 4, sz: 120, good: true }, { n: 'SNMP', d: 'rt-siege01', i: 'Gi0/0/2', pr: 'udp', s: '10.10.99.60', dst: '10.10.99.1', sp: 40161, dp: 161, pps: 12, sz: 90, good: true }, { n: 'ARP', d: 'rt-siege01', i: 'Gi0/0/2', pr: 'arp', s: '10.10.99.10', dst: '10.10.99.1', pps: 3, sz: 64, good: true }, { n: 'ND', d: 'rt-siege01', i: 'Gi0/0/1', pr: 'icmp', ty: 135, s: 'fe80::2', dst: 'fe80::1', pps: 3, sz: 80, good: true }],
    cfg: { 'rt-siege01': `${head('rt-siege01', '10.10.255.11')}ip domain name aurora.local\ncrypto key generate rsa modulus 2048\nservice password-encryption\nenable secret Coffre-Fort-27\nusername secours privilege 15 secret Coffre-Fort-27\nsnmp-server community Supervision27 ro\nno ip http server\n${itf('Gi0/0/0', 'Operateur 1', '203.0.113.2 ' + M30, ['2001:db8:f1::2/64', 2])}${itf('Gi0/0/1', 'rt-siege02', '10.10.0.1 ' + M30, [P + 'c::1/64', 1])}${itf('Gi0/0/2', 'Administration', '10.10.99.1 ' + M24, [P + '99::1/64', 1])}ipv6 route ::/0 2001:db8:f1::1\nline vty 0 4\n password Aurora2019\n login\n transport input ssh telnet`,
      'rt-siege02': `${head('rt-siege02', '10.10.255.12')}${itf('Gi0/0/1', '', '10.10.0.2 ' + M30, [P + 'c::2/64', 2])}`, 'rt-oper01': `hostname rt-oper01\nipv6 unicast-routing\n${itf('Gi0/0/0', '', '203.0.113.1 ' + M30, ['2001:db8:f1::1/64', 1])}${itf('Gi0/0/1', '', '198.51.100.1 ' + M24, ['2001:db8:c77::1/64', 1])}ip route 10.10.0.0 255.255.0.0 203.0.113.2\nipv6 route ${P}:/48 2001:db8:f1::2` } },
  objectives: [
    { t: 'Quentin se connecte en SSH avec son compte TACACS+, niveau 15, le serveur étant joint en IPv6', c: (L, A) => { const x = A.ssh(L, 'adm-ql01', '10.10.99.1', 'quentin', 'Velo-2027'), y = A.ssh(L, 'adm-ql01', P + '99::1', 'quentin', 'Velo-2027'), s = Object.values(L.D['rt-siege01'].tac); return x.ok && x.priv === 15 && x.by && x.by.m === 'group' && y.ok && s.length > 0 && s.every(z => X.isV6(z.ip)); } },
    { t: 'Serveur muet : « secours » entre en SSH, niveau 15, et peut configurer ; serveur présent : ce compte est refusé en SSH', c: (L, A) => { const f = M => { const x = A.ssh(M, 'adm-ql01', '10.10.99.1', 'secours', 'Coffre-Fort-27'); return x.ok && x.priv === 15 && x.cmd('configure terminal'); }; return A.what(L, kill('srv-tac01'), f) && !A.ssh(L, 'adm-ql01', '10.10.99.1', 'secours', 'Coffre-Fort-27').ok; } },
    { t: 'La console demande le compte local, que le serveur réponde ou non', c: (L, A) => { const g = M => { const x = A.con(M, 'rt-siege01', 'secours', 'Coffre-Fort-27'), y = A.con(M, 'rt-siege01', 'quentin', 'Velo-2027'); return x.ok && x.by && x.by.m === 'local' && !y.ok; }; return g(L) && A.what(L, kill('srv-tac01'), g); } },
    { t: 'Léa entre, lit, mais ne configure pas ; les commandes de niveau 15 laissent une trace sur le serveur', c: (L, A) => { const x = A.ssh(L, 'adm-ql01', '10.10.99.1', 'lea', 'Tribune-27'), a = L.D['rt-siege01'].aaa.acct['commands 15']; return x.ok && x.cmd('show running-config') && !x.cmd('configure terminal') && !!a && a.ms.some(m => m.m === 'group'); } },
    { t: 'CoPP : les trois voisinages ne perdent rien, même si leur trafic décuple', c: (L, A) => !!L.D['rt-siege01'].cp && A.nb(L, 'rt-siege01') === 3 && A.what(L, M => M.adj.forEach(g => { g.pps *= 10; }), M => { const ok = M.c.cp['rt-siege01'].fl.filter(f => f.adj).every(f => !f.loss); return ok; }) },
    { t: 'ICMP limité à 100 paquets par seconde, le reste limité sans être jeté en bloc, processeur sous 20 %, aucun service utile perdu (SSH, TACACS+, SNMP, ARP, ND)', c: (L, A) => { const T = A.cp(L, 'rt-siege01'), scan = T.fl.find(f => f.n === 'Balayage SSH').loss, ping = T.fl.filter(f => /^Ping/.test(f.n)).reduce((a, f) => a + f.pps * (1 - f.loss), 0); return ping <= 105 && ping > 0 && scan > 0.5 && scan < 1 && T.cpu < 20 && T.fl.filter(f => f.good).every(f => f.loss < 0.05); } },
    { t: 'SSH et SNMP sont refusés depuis Internet en IPv4, SSH l\'est aussi en IPv6, même quand l\'attaque se calme ; Quentin et la supervision gardent leur accès', c: (L, A) => A.what(L, M => { M.traffic.forEach(f => { if (!f.good) f.pps = 1; }); }, M => !A.ok(M, 'client-ext', '203.0.113.2', 'tcp', 22) && !A.ok(M, 'client-ext', '2001:db8:f1::2', 'tcp', 22) && !A.ok(M, 'client-ext', '203.0.113.2', 'udp', 161)) && A.ok(L, 'mon01', '10.10.99.1', 'udp', 161) && A.ok(L, 'adm-ql01', P + '99::1', 'tcp', 22) },
    { t: 'Rien n\'a cassé : le client extérieur joint toujours l\'adresse publique en ICMP, et la configuration est sauvegardée', c: (L, A) => A.ok(L, 'adm-ql01', '198.51.100.77') && L.D['rt-siege01'].aaa.nm && A.saved(L, 'rt-siege01') },
  ],
  hints: ['Commence par ce qui peut t\'enfermer dehors : déclare le serveur, éprouve-le avec <code>test aaa group</code>, et n\'attache les listes aux lignes qu\'ensuite.', 'Deux listes d\'authentification : une pour la console, une pour les VTY. Une fois le CoPP en place, le trafic <b>du serveur vers le routeur</b> passe aussi par une classe : regarde de quel port il vient.', 'Pour le CoPP, compte les langues : OSPF s\'écrit avec le protocole 89 en IPv6, BGP a deux sens (<code>eq bgp</code> à la source, puis à la destination), et la découverte de voisins est de l\'ICMPv6. Une même classe peut citer une liste IPv4 et une liste IPv6 en <code>match-any</code>.', 'Ossature : <code>aaa authentication login VTY group TACACS local</code>, <code>login CONSOLE local</code>, <code>authorization exec</code> et <code>commands 15</code> avec le même repli, <code>aaa accounting commands 15 default start-stop group TACACS</code>. CoPP : classe ROUTAGE en <code>conform-action transmit exceed-action transmit</code>, GESTION, VOISINS (ARP, ND), PING à 100 pps, puis <code>class-default</code> limitée. Enfin <code>control-plane host</code> et <code>management-interface Gi0/0/2 allow ssh snmp</code> pour l\'IPv4, et <code>ipv6 access-class</code> sous <code>line vty 0 15</code> pour l\'IPv6.'],
  solution: { 'rt-siege01': `enable
Coffre-Fort-27
show ipv6 neighbors
show policy-map control-plane
show processes cpu sorted
configure terminal
aaa new-model
tacacs server TAC01
address ipv6 2001:db8:a0:99::49
key Tac-Aurora-27
exit
aaa group server tacacs+ TACACS
server name TAC01
exit
do test aaa group TACACS quentin Velo-2027 legacy
aaa authentication login CONSOLE local
aaa authentication login VTY group TACACS local
aaa authorization exec VTY group TACACS local
aaa authorization commands 15 VTY group TACACS local
aaa accounting exec default start-stop group TACACS
aaa accounting commands 15 default start-stop group TACACS
line console 0
login authentication CONSOLE
exit
ipv6 access-list ADMIN6
permit ipv6 2001:db8:a0:99::/64 any
exit
line vty 0 15
ipv6 access-class ADMIN6 in
login authentication VTY
authorization exec VTY
authorization commands 15 VTY
transport input ssh
exit
ip access-list extended COPP-ROUTAGE
permit ospf any any
permit tcp any any eq bgp
permit tcp any eq bgp any
exit
ipv6 access-list COPP-ROUTAGE6
permit 89 any any
permit tcp any any eq bgp
permit tcp any eq bgp any
exit
ip access-list extended COPP-GESTION
permit tcp 10.10.99.0 0.0.0.255 any eq 22
permit udp 10.10.99.0 0.0.0.255 any eq snmp
exit
ipv6 access-list COPP-GESTION6
permit tcp 2001:db8:a0:99::/64 any eq 22
permit tcp host 2001:db8:a0:99::49 eq tacacs any
exit
ipv6 access-list COPP-ND6
permit icmp any any nd-ns
permit icmp any any nd-na
permit icmp any any router-solicitation
permit icmp any any router-advertisement
exit
ip access-list extended COPP-PING
permit icmp any any
exit
ipv6 access-list COPP-PING6
permit icmp any any
exit
class-map match-any ROUTAGE
match access-group name COPP-ROUTAGE
match access-group name COPP-ROUTAGE6
class-map match-any GESTION
match access-group name COPP-GESTION
match access-group name COPP-GESTION6
class-map match-any VOISINS
match protocol arp
match access-group name COPP-ND6
class-map match-any PING
match access-group name COPP-PING
match access-group name COPP-PING6
policy-map COPP
class ROUTAGE
police cir 8000000 conform-action transmit exceed-action transmit
class GESTION
police rate 500 pps conform-action transmit exceed-action drop
class VOISINS
police rate 300 pps conform-action transmit exceed-action drop
class PING
police rate 100 pps conform-action transmit exceed-action drop
class class-default
police rate 200 pps conform-action transmit exceed-action drop
exit
exit
control-plane
service-policy input COPP
exit
control-plane host
management-interface GigabitEthernet0/0/2 allow ssh snmp
end
show policy-map control-plane input class PING
show management-interface
show ip ospf neighbor
show ip bgp summary
write memory`, 'adm-ql01': `ssh quentin@10.10.99.1
Velo-2027
show privilege
exit` }, solOrder: ['rt-siege01', 'adm-ql01'] },

// ==================================================================== 2. construction : ports d'accès
{ id: 'ccisec-2', n: 2, title: 'Un port, une promesse', level: 'Intermédiaire', mins: 30, view: 'l2',
  brief: '<p>Sofiane a câblé <b>sw-acces01</b> vendredi. Tout est dans le VLAN 10, sans aucune protection, et les téléphones n\'ont pas encore leur VLAN. L\'auditrice repasse à 11 h.</p><p><b>Cahier des charges</b>, sur sw-acces01 seulement</p><ul><li><b>Gi1/0/5</b> (Léa) et <b>Gi1/0/6</b> (Hugo) : un poste derrière un téléphone. Données en VLAN 10, voix en <b>VLAN 110</b>. Une machine de trop est refusée et signalée, mais <b>la voix ne tombe jamais</b>, même pendant une tempête de diffusion.</li><li><b>Gi1/0/7</b> (imprimante du hall) : cette imprimante, et rien d\'autre. À la moindre autre adresse MAC, le port se coupe.</li><li><b>Gi1/0/14</b> (salle de réunion) : une seule machine à la fois. Une tempête y coupe le port.</li><li>Diffusion plafonnée à <b>1 %</b> sur ces quatre ports.</li><li>Un port coupé par port security ou par storm control se rétablit <b>seul, après 5 minutes</b>.</li><li>Les adresses apprises sur les ports 5, 6 et 7 survivent à un redémarrage.</li><li>Les ports <b>15 à 24</b>, inutilisés, sont fermés et rangés dans le VLAN 999.</li></ul>',
  routers: { 'sw-acces01': {}, 'pc-lea': {} }, pos: { 'sw-acces01': [380, 150], 'rt-siege01': [380, 45], 'pc-lea': [70, 130], 'tel-lea': [130, 240], 'pc-hugo': [250, 285], 'tel-hugo': [390, 285], 'imp-hall': [540, 270], 'pc-stage': [670, 200] },
  net: { at: '09:05', devs: ['sw-acces01', 'rt-siege01'], names: NAMES,
    hosts: { 'pc-lea': { ip: '10.10.10.35/24', gw: GW, v6: 'slaac' }, 'pc-hugo': { ip: '10.10.10.42/24', gw: GW, v6: 'slaac' }, 'imp-hall': { ip: '10.10.10.200/24', gw: GW, svc: ['tcp/9100'] }, 'pc-stage': { ip: '10.10.10.60/24', gw: GW }, 'tel-lea': { ip: '10.10.110.35/24', gw: '10.10.110.1' }, 'tel-hugo': { ip: '10.10.110.42/24', gw: '10.10.110.1' }, web01: WEB() },
    segs: [{ id: 'V10', kind: 'lan', sw: 'sw-acces01', vlan: 10, port: { 'pc-lea': 'Gi1/0/5', 'pc-hugo': 'Gi1/0/6', 'imp-hall': 'Gi1/0/7', 'pc-stage': 'Gi1/0/14', 'rt-siege01': 'Gi1/0/1' }, ends: ['rt-siege01:Gi0/0/1', 'pc-lea', 'pc-hugo', 'imp-hall', 'pc-stage'] }, { id: 'V110', kind: 'lan', sw: 'sw-acces01', vlan: 110, port: { 'tel-lea': 'Gi1/0/5', 'tel-hugo': 'Gi1/0/6', 'rt-siege01': 'Gi1/0/2' }, ends: ['rt-siege01:Gi0/0/2', 'tel-lea', 'tel-hugo'] }, { id: 'DMZ', ends: ['rt-siege01:Gi0/0/0', 'web01'] }],
    tel: [{ h: 'pc-lea', f: [W4, 'tcp', 443], off: 'Léa : « Plus de réseau sur mon poste ! »', on: 'Léa : « C\'est revenu sur le poste, merci. »' }, { h: 'tel-hugo', f: ['10.10.110.1'], off: 'Hugo (depuis son portable) : « Mon téléphone fixe est mort. »', on: 'Hugo : « Le fixe remarche. »' }, { h: 'tel-lea', f: ['10.10.110.1'], off: 'Léa (depuis son portable) : « Mon téléphone fixe est mort. »', on: 'Léa : « Le fixe remarche. »' }, { h: 'imp-hall', f: [GW], off: 'L\'accueil : « L\'imprimante du hall ne répond plus. »', on: 'L\'accueil : « L\'imprimante, c\'est bon. »' }],
    cfg: { 'sw-acces01': `hostname sw-acces01\n${TZ}${acc(1, 'Vers rt-siege01, donnees', 10)}${acc(2, 'Vers rt-siege01, voix', 110)}${acc(5, 'Lea', 10)}${acc(6, 'Hugo', 10)}${acc(7, 'Imprimante du hall', 10)}${acc(14, 'Salle de reunion', 10)}`, 'rt-siege01': `${head('rt-siege01', '10.10.255.11')}${itf('Gi0/0/1', 'Bureaux', GW + ' ' + M24, [P + '10::1/64'])}${itf('Gi0/0/2', 'Voix', '10.10.110.1 ' + M24)}${itf('Gi0/0/0', 'DMZ', '10.10.80.1 ' + M24, [P + '80::1/64'])}` } },
  objectives: [
    { t: 'Les deux téléphones joignent leur passerelle dans le VLAN 110, et les deux postes gardent la billetterie en IPv4 et en IPv6', c: (L, A) => ['tel-lea', 'tel-hugo'].every(h => A.ok(L, h, '10.10.110.1')) && ['pc-lea', 'pc-hugo'].every(h => both(A, L, h, W4, W6, 'tcp', 443)) },
    { t: 'Une machine de trop sur les ports 5 et 6 est refusée et signalée ; le poste et le téléphone continuent', c: (L, A) => [['Gi1/0/5', 'lea'], ['Gi1/0/6', 'hugo']].every(([p, h]) => A.plug(L, 'V10', 'intrus', { ip: '10.10.10.99/24', gw: GW }, p, M => { const i = M.D['sw-acces01'].ifs[p]; return !X.flow(M, 'intrus', W4, { pr: 'tcp', dp: 443, n: 0 }).ok && !i.err && i.ps.viol === 'restrict' && X.flow(M, 'tel-' + h, '10.10.110.1', { n: 0 }).ok && X.flow(M, 'pc-' + h, W4, { pr: 'tcp', dp: 443, n: 0 }).ok; })) },
    { t: 'Port de l\'imprimante : toute autre machine le coupe, même si l\'imprimante est débranchée', c: (L, A) => A.ok(L, 'imp-hall', GW) && A.plug(L, 'V10', 'intrus', { ip: '10.10.10.99/24', gw: GW }, 'Gi1/0/7', M => M.D['sw-acces01'].ifs['Gi1/0/7'].err === 'psecure-violation') && A.what(L, M => { M.D['imp-hall'].down = true; X.compute(M); }, M => A.plug(M, 'V10', 'intrus', { ip: '10.10.10.99/24', gw: GW }, 'Gi1/0/7', N => N.D['sw-acces01'].ifs['Gi1/0/7'].err === 'psecure-violation')) },
    { t: 'Salle de réunion : une seule machine à la fois, mais jamais toujours la même', c: (L, A) => A.ok(L, 'pc-stage', GW) && A.plug(L, 'V10', 'intrus', { ip: '10.10.10.99/24', gw: GW }, 'Gi1/0/14', M => !X.flow(M, 'intrus', W4, { pr: 'tcp', dp: 443, n: 0 }).ok) && !L.D['sw-acces01'].ifs['Gi1/0/14'].ps.macs.length },
    { t: 'Tempête de diffusion à 30 % : filtrée au port 5 sans couper la voix, port coupé en salle de réunion', c: (L, A) => A.what(L, M => { M.D['pc-lea'].bcast = 30; M.D['pc-hugo'].bcast = 30; }, M => { const w = M.D['sw-acces01']; return !w.ifs['Gi1/0/5'].err && !w.ifs['Gi1/0/6'].err && X.flow(M, 'tel-lea', '10.10.110.1', { n: 0 }).ok && X.flow(M, 'tel-hugo', '10.10.110.1', { n: 0 }).ok && X.flow(M, 'imp-hall', GW, { n: 0 }).ok; }) && A.what(L, M => { M.D['pc-stage'].bcast = 30; }, M => M.D['sw-acces01'].ifs['Gi1/0/14'].err === 'storm-control') && ['5', '6', '7', '14'].every(p => { const q = L.D['sw-acces01'].ifs['Gi1/0/' + p].storm.bc; return q && Math.abs(X.pct(q, q.u) - 1) < 0.02; }) },
    { t: 'Rétablissement automatique après 5 minutes pour les deux causes', c: L => { const e = L.D['sw-acces01'].erc; return e.t === 300 && e.c.includes('psecure-violation') && e.c.includes('storm-control'); } },
    { t: 'Les adresses des ports 5, 6 et 7 sont dans la configuration sauvegardée', c: (L, A) => ['5', '6', '7'].every((p, k) => L.D['sw-acces01'].ifs['Gi1/0/' + p].ps.macs.length === (k < 2 ? 2 : 1)) && A.saved(L, 'sw-acces01') && /mac-address (sticky )?[0-9a-f.]{14}/.test(L.D['sw-acces01'].start) },
    { t: 'Ports 15 à 24 fermés, dans le VLAN 999 ; le lien vers le routeur n\'a pas bougé', c: (L, A) => { const w = L.D['sw-acces01'].ifs; return Array.from({ length: 10 }, (_, k) => w['Gi1/0/' + (15 + k)]).every(i => i.shut && i.vlan === 999) && !w['Gi1/0/1'].ps.on && L.c.up['sw-acces01|Gi1/0/1'] && ['5', '6', '7', '14'].every(p => !w['Gi1/0/' + p].err && !w['Gi1/0/' + p].shut); } },
  ],
  hints: ['Trie les quatre ports selon une seule question : que doit-il arriver quand la règle est violée ? Couper, ou refuser sans couper ?', 'Un poste et un téléphone, cela fait deux adresses. Compte aussi celle du téléphone avant de choisir le plafond. Et l\'ordre compte : le mode de violation d\'abord, l\'activation à la fin.', 'Ce que le port apprend tout seul disparaît au redémarrage, sauf si l\'apprentissage est <code>sticky</code> <b>et</b> que la configuration est sauvegardée. En salle de réunion, c\'est l\'inverse qu\'il faut.', 'Ports 5 et 6 : <code>switchport voice vlan 110</code>, <code>port-security maximum 2</code>, <code>violation restrict</code>, <code>mac-address sticky</code>, puis <code>switchport port-security</code> ; <code>storm-control broadcast level 1</code> sans action. Port 7 : sticky, violation par défaut. Port 14 : pas de sticky, <code>storm-control action shutdown</code>. <code>errdisable recovery cause</code> pour les deux causes ; l\'intervalle par défaut est déjà de 300 s.'],
  solution: { 'sw-acces01': `enable
show interfaces status
show mac address-table
configure terminal
interface range gi1/0/5 - 6
switchport voice vlan 110
switchport port-security maximum 2
switchport port-security violation restrict
switchport port-security mac-address sticky
switchport port-security
storm-control broadcast level 1.00
storm-control action trap
interface gi1/0/7
switchport port-security mac-address sticky
switchport port-security
storm-control broadcast level 1.00
interface gi1/0/14
switchport port-security
storm-control broadcast level 1.00
storm-control action shutdown
interface range gi1/0/15 - 24
switchport access vlan 999
switchport mode access
shutdown
exit
errdisable recovery cause psecure-violation
errdisable recovery cause storm-control
end
show port-security
show port-security address
show storm-control
show errdisable recovery
write memory` } },

// ==================================================================== 3. construction : PACL, VACL, RACL
{ id: 'ccisec-3', n: 3, title: 'Les caisses ne se parlent pas', level: 'Intermédiaire', mins: 40, view: 'l2 v6',
  brief: '<p>Une caisse infectée, et c\'est toute la billetterie qui tombe. Karim a obtenu le budget pour <b>une matinée</b>, pas pour un nouveau pare-feu : tout se fait sur <b>sw-acces01</b>, qui commute et qui route.</p><p><b>Cahier des charges, en IPv4 et en IPv6</b></p><ul><li>Dans le <b>VLAN 30</b>, deux caisses n\'échangent rien entre elles, <b>adresses de lien comprises</b>. Trente autres arrivent en juin : <b>rien ne doit être à refaire sur leurs ports</b>.</li><li>Les caisses gardent leur passerelle, le serveur des caisses (HTTPS) et le DNS.</li><li><b>pc-ondalis</b>, le portable du prestataire, est branché sur <code>Gi1/0/18</code>, dans le <b>même VLAN que les serveurs</b>. Il a droit à SSH vers <b>srv-caisse</b>, et à rien d\'autre.</li><li>Les listes routées <code>CAISSES-IN</code> et <code>CAISSES6-IN</code> sont signées par la sécurité : <b>ne les modifie pas</b>, et elles doivent continuer à s\'appliquer aux caisses.</li><li>Sauvegarde.</li></ul>',
  routers: { 'sw-acces01': {}, caisse1: {}, 'pc-ondalis': {} }, pos: { 'sw-acces01': [380, 150], caisse1: [90, 90], caisse2: [90, 230], 'srv-caisse': [670, 70], 'srv-dns01': [670, 180], 'pc-ondalis': [560, 285], 'pc-lea': [280, 285] },
  net: { at: '10:10', devs: ['sw-acces01'], names: { 'caisse.aurora.local': ['10.10.20.90', P + '20::90'] },
    hosts: { caisse1: { ip: '10.10.30.21/24', gw: '10.10.30.1', v6: P + '30::21/64', gw6: 'fe80::1', svc: ['tcp/445', 'tcp/22'] }, caisse2: { ip: '10.10.30.22/24', gw: '10.10.30.1', v6: P + '30::22/64', gw6: 'fe80::1', svc: ['tcp/445', 'tcp/22'] }, 'srv-caisse': { ip: '10.10.20.90/24', gw: '10.10.20.1', v6: P + '20::90/64', gw6: 'fe80::1', svc: ['tcp/443', 'tcp/22', 'tcp/1433'] }, 'srv-dns01': { ip: '10.10.20.53/24', gw: '10.10.20.1', v6: P + '20::53/64', gw6: 'fe80::1', svc: ['udp/53', 'tcp/22'] }, 'pc-ondalis': { ip: '10.10.20.180/24', gw: '10.10.20.1', v6: P + '20::180/64', gw6: 'fe80::1' }, 'pc-lea': { ip: '10.10.10.35/24', gw: GW, v6: P + '10::35/64', gw6: 'fe80::1' } },
    segs: [{ id: 'V30', kind: 'lan', sw: 'sw-acces01', vlan: 30, port: { caisse1: 'Gi1/0/3', caisse2: 'Gi1/0/4' }, ends: ['sw-acces01:Vl30', 'caisse1', 'caisse2'] }, { id: 'V20', kind: 'lan', sw: 'sw-acces01', vlan: 20, port: { 'srv-caisse': 'Gi1/0/10', 'srv-dns01': 'Gi1/0/11', 'pc-ondalis': 'Gi1/0/18' }, ends: ['sw-acces01:Vl20', 'srv-caisse', 'srv-dns01', 'pc-ondalis'] }, { id: 'V10', kind: 'lan', sw: 'sw-acces01', vlan: 10, port: { 'pc-lea': 'Gi1/0/5' }, ends: ['sw-acces01:Vl10', 'pc-lea'] }],
    tel: [{ h: 'caisse1', f: ['10.10.20.90', 'tcp', 443], off: 'Le guichet : « La caisse 1 a perdu le serveur ! »', on: 'Le guichet : « La caisse 1, c\'est bon. »' }, { h: 'caisse2', f: [P + '20::90', 'tcp', 443], off: 'Le guichet : « La caisse 2 rame, plus d\'IPv6. »', on: 'Le guichet : « La caisse 2 est revenue. »' }],
    cfg: { 'sw-acces01': `hostname sw-acces01\n${TZ}ipv6 unicast-routing\nip access-list extended CAISSES-IN\n 10 permit tcp 10.10.30.0 0.0.0.255 host 10.10.20.90 eq 443\n 20 permit udp 10.10.30.0 0.0.0.255 host 10.10.20.53 eq domain\n 30 permit icmp 10.10.30.0 0.0.0.255 host 10.10.30.1\n 40 permit udp any any eq bootps\n 50 deny ip any any\nipv6 access-list CAISSES6-IN\n sequence 10 permit tcp ${P}30::/64 host ${P}20::90 eq 443\n sequence 20 permit udp ${P}30::/64 host ${P}20::53 eq domain\n sequence 30 permit icmp any host ${P}30::1\n sequence 40 permit icmp any any nd-ns\n sequence 50 permit icmp any any nd-na\n sequence 60 deny ipv6 any any\n${acc(3, 'Caisse 1', 30)}${acc(4, 'Caisse 2', 30)}${acc(5, 'Lea', 10)}${acc(10, 'srv-caisse', 20)}${acc(11, 'srv-dns01', 20)}${acc(18, 'Prestataire Ondalis', 20)}${itf('Vlan10', 'Bureaux', GW + ' ' + M24, [P + '10::1/64'])}${itf('Vlan20', 'Serveurs', '10.10.20.1 ' + M24, [P + '20::1/64'])}${itf('Vlan30', 'Caisses', '10.10.30.1 ' + M24, [P + '30::1/64'], ' ip access-group CAISSES-IN in\n ipv6 traffic-filter CAISSES6-IN in\n')}` } },
  objectives: [
    { t: 'IPv4 : les caisses ne se joignent plus, ni en ping, ni en SMB, ni en SSH', c: (L, A) => [['caisse1', '10.10.30.22'], ['caisse2', '10.10.30.21']].every(([h, a]) => !A.ok(L, h, a) && !A.ok(L, h, a, 'tcp', 445) && !A.ok(L, h, a, 'tcp', 22)) },
    { t: 'IPv6 : même silence, par les adresses globales et par les adresses de lien', c: (L, A) => [['caisse1', P + '30::22', 'caisse2'], ['caisse2', P + '30::21', 'caisse1']].every(([h, a, o]) => !A.ok(L, h, a) && !A.ok(L, h, a, 'tcp', 445) && !A.ok(L, h, X.txt(L.c.h6[o].ll), 'tcp', 445)) },
    { t: 'Les caisses gardent leur passerelle, HTTPS vers srv-caisse et le DNS, dans les deux familles, une fois isolées', c: (L, A) => !A.ok(L, 'caisse1', '10.10.30.22') && ['caisse1', 'caisse2'].every(h => both(A, L, h, '10.10.30.1', P + '30::1') && both(A, L, h, '10.10.20.90', P + '20::90', 'tcp', 443) && both(A, L, h, '10.10.20.53', P + '20::53', 'udp', 53)) },
    { t: 'Une caisse ajoutée demain sur Gi1/0/9 est isolée des autres sans rien configurer d\'autre que son VLAN', c: (L, A) => A.what(L, M => { Object.assign(M.D['sw-acces01'].ifs['Gi1/0/9'], { vlan: 30, acc: true, shut: false }); }, M => A.plug(M, 'V30', 'caisse3', { ip: '10.10.30.23/24', gw: '10.10.30.1' }, 'Gi1/0/9', N => !X.flow(N, 'caisse3', '10.10.30.21', { pr: 'tcp', dp: 445, n: 0 }).ok && X.flow(N, 'caisse3', '10.10.20.90', { pr: 'tcp', dp: 443, n: 0 }).ok)) },
    { t: 'pc-ondalis ouvre SSH sur srv-caisse en IPv4 et en IPv6, et sa base de données lui est fermée', c: (L, A) => both(A, L, 'pc-ondalis', '10.10.20.90', P + '20::90', 'tcp', 22) && none(A, L, 'pc-ondalis', '10.10.20.90', P + '20::90', 'tcp', 1433) },
    { t: 'pc-ondalis ne joint rien d\'autre : ni les autres ports du serveur, ni le DNS, ni les bureaux', c: (L, A) => none(A, L, 'pc-ondalis', '10.10.20.90', P + '20::90', 'tcp', 443) && none(A, L, 'pc-ondalis', '10.10.20.90', P + '20::90', 'tcp', 1433) && none(A, L, 'pc-ondalis', '10.10.20.53', P + '20::53', 'udp', 53) && none(A, L, 'pc-ondalis', '10.10.10.35', P + '10::35') },
    { t: 'Les listes routées sont intactes et filtrent toujours les caisses ; Léa joint toujours les serveurs ; configuration sauvegardée', c: (L, A) => { const d = L.D['sw-acces01']; return d.acl['CAISSES-IN'] && d.acl['CAISSES-IN'].ent.length === 5 && d.acl6['CAISSES6-IN'].ent.length === 6 && d.ifs.Vl30.in4 === 'CAISSES-IN' && d.ifs.Vl30.in6 === 'CAISSES6-IN' && ['caisse1', 'caisse2'].every(h => none(A, L, h, '10.10.20.90', P + '20::90', 'tcp', 22) && none(A, L, h, '10.10.10.35', P + '10::35')) && both(A, L, 'pc-lea', '10.10.20.90', P + '20::90', 'tcp', 443) && A.saved(L, 'sw-acces01'); } },
  ],
  hints: ['Deux caisses du même VLAN ne passent jamais par <code>interface Vlan30</code>. Quelle liste voit leur trafic ? Et quelle liste voit un seul port ?', 'Une liste posée sur les ports des caisses ferait disparaître deux choses : la promesse « rien à refaire en juin », et l\'effet de la liste routée signée par la sécurité.', 'Dans une carte de VLAN, la liste désigne, et <code>action</code> décide. Laisse d\'abord passer ce qui parle à la passerelle, et la découverte de voisins, puis jette ce qui va d\'une caisse à une autre, puis laisse passer tout le reste.', 'Séquence 10 <code>forward</code> : listes PASSERELLE (vers et depuis 10.10.30.1) et PASSERELLE6 (nd-ns, nd-na, router-solicitation, vers et depuis 2001:db8:a0:30::1 et fe80::1). Séquence 20 <code>drop</code> : 10.10.30.0/24 vers lui-même, 2001:db8:a0:30::/64 vers lui-même, fe80::/10 vers fe80::/10. Séquence 30 <code>forward</code>, sans match. Puis <code>vlan filter … vlan-list 30</code>. Sur Gi1/0/18 : <code>ip access-group</code> et <code>ipv6 traffic-filter</code>, en entrée.'],
  solution: { 'sw-acces01': `enable
show ip access-lists
show vlan access-map
configure terminal
ip access-list extended PASSERELLE
permit ip any host 10.10.30.1
permit ip host 10.10.30.1 any
exit
ip access-list extended ENTRE-CAISSES
permit ip 10.10.30.0 0.0.0.255 10.10.30.0 0.0.0.255
exit
ipv6 access-list PASSERELLE6
permit icmp any any nd-ns
permit icmp any any nd-na
permit icmp any any router-solicitation
permit ipv6 any host 2001:db8:a0:30::1
permit ipv6 host 2001:db8:a0:30::1 any
permit ipv6 any host fe80::1
permit ipv6 host fe80::1 any
exit
ipv6 access-list ENTRE-CAISSES6
permit ipv6 2001:db8:a0:30::/64 2001:db8:a0:30::/64
permit ipv6 fe80::/10 fe80::/10
exit
vlan access-map ISOLER 10
match ip address PASSERELLE
match ipv6 address PASSERELLE6
action forward
vlan access-map ISOLER 20
match ip address ENTRE-CAISSES
match ipv6 address ENTRE-CAISSES6
action drop
vlan access-map ISOLER 30
action forward
exit
vlan filter ISOLER vlan-list 30
ip access-list extended ONDALIS-IN
permit tcp host 10.10.20.180 host 10.10.20.90 eq 22
exit
ipv6 access-list ONDALIS6-IN
permit tcp host 2001:db8:a0:20::180 host 2001:db8:a0:20::90 eq 22
exit
interface gi1/0/18
ip access-group ONDALIS-IN in
ipv6 traffic-filter ONDALIS6-IN in
end
show vlan access-map
show vlan filter
write memory`, caisse1: `nc -zv 10.10.30.22 445
curl https://10.10.20.90/` }, solOrder: ['sw-acces01', 'caisse1'] },

// ==================================================================== 4. panne : la chaîne DHCP
{ id: 'ccisec-4', n: 4, title: 'Lundi sans adresse', level: 'Avancé', mins: 30, view: 'l2',
  brief: '<p>8 h 10. Hugo, à l\'assistance : « Le deuxième étage n\'a <b>pas d\'adresse</b>. Enfin, pas tout à fait : Léa ouvre la billetterie, mais pas l\'intranet. » Dimanche, <b>sw-dist01</b> a été intercalé entre <b>sw-acces01</b> et <b>rt-siege01</b>. « On a remis la même configuration partout », assure Sofiane.</p><p><b>Règles à respecter</b></p><ul><li>DHCP snooping reste actif sur les deux commutateurs : le portable d\'un stagiaire distribue des adresses depuis la salle de réunion.</li><li>Le serveur DHCP se sert de l\'<b>option 82</b> pour savoir de quel port vient chaque demande : elle doit lui parvenir.</li><li>sw-dist01 doit <b>continuer de contrôler</b> ce qui monte de l\'étage : sa liaison descendante ne devient pas un port de confiance.</li><li>Aucune adresse fixe sur les postes. Sauvegarde sur les trois équipements.</li></ul>',
  routers: { 'sw-acces01': {}, 'sw-dist01': {}, 'rt-siege01': {}, 'pc-lea': {} }, pos: { 'sw-acces01': [240, 150], 'sw-dist01': [450, 150], 'rt-siege01': [640, 90], 'srv-dhcp01': [700, 250], 'pc-lea': [60, 80], 'pc-hugo': [70, 190], 'pc-sofiane': [170, 285], 'pc-stage': [330, 285], web01: [560, 270] },
  net: { at: '08:10', devs: ['sw-acces01', 'sw-dist01', 'rt-siege01'], names: NAMES,
    hosts: { 'pc-lea': { ip: 'dhcp', v6: 'slaac' }, 'pc-hugo': { ip: 'dhcp', v6: 'slaac' }, 'pc-sofiane': { ip: 'dhcp', v6: 'slaac' }, 'pc-stage': { ip: '192.168.43.1/24', dhcp4: { ip: '192.168.43.77', gw: '192.168.43.1' } }, 'srv-dhcp01': { ip: '10.10.20.67/24', gw: '10.10.20.1', svc: ['udp/67', 'tcp/22'], pool4: { 'pc-lea': '10.10.10.35', 'pc-hugo': '10.10.10.42', 'pc-sofiane': '10.10.10.51' } }, web01: WEB() },
    segs: [{ id: 'V10', kind: 'lan', sw: 'sw-acces01', vlan: 10, port: { 'pc-lea': 'Gi1/0/5', 'pc-hugo': 'Gi1/0/6', 'pc-sofiane': 'Gi1/0/8', 'pc-stage': 'Gi1/0/14' }, up: { sw: 'sw-dist01', a: 'Te1/1/1', b: 'Te1/1/1' }, far: { 'rt-siege01': 'Gi1/0/1' }, ends: ['rt-siege01:Gi0/0/1', 'pc-lea', 'pc-hugo', 'pc-sofiane', 'pc-stage'] }, { id: 'SRV', ends: ['rt-siege01:Gi0/0/2', 'srv-dhcp01'] }, { id: 'DMZ', ends: ['rt-siege01:Gi0/0/0', 'web01'] }],
    tel: [{ h: 'pc-lea', f: [W4, 'tcp', 443], off: 'Léa : « Plus rien. »', on: 'Léa : « J\'ai retrouvé l\'intranet, merci ! »' }],
    cfg: { 'sw-acces01': `hostname sw-acces01\n${TZ}ip dhcp snooping vlan 10\nip dhcp snooping\n${acc(5, 'Lea', 10, ' ip dhcp snooping limit rate 15\n')}${acc(6, 'Hugo', 10, ' ip dhcp snooping limit rate 15\n')}${acc(8, 'Sofiane', 10, ' ip dhcp snooping limit rate 15\n')}${acc(14, 'Salle de reunion', 10, ' ip dhcp snooping limit rate 15\n')}${trk('Te1/1/1', 'Vers sw-dist01')}${trk('Te1/1/2', 'Ancien lien vers rt-siege01', ' ip dhcp snooping trust\n')}`, 'sw-dist01': `hostname sw-dist01\n${TZ}ip dhcp snooping vlan 10\nip dhcp snooping\n${acc(1, 'Vers rt-siege01', 10, ' ip dhcp snooping trust\n')}${trk('Te1/1/1', 'Vers sw-acces01')}`, 'rt-siege01': `${head('rt-siege01', '10.10.255.11')}${itf('Gi0/0/1', 'Bureaux', GW + ' ' + M24, [P + '10::1/64'], ' ip helper-address 10.10.20.67\n')}${itf('Gi0/0/2', 'Serveurs', '10.10.20.1 ' + M24, [P + '20::1/64'])}${itf('Gi0/0/0', 'DMZ', '10.10.80.1 ' + M24, [P + '80::1/64'])}` } },
  objectives: [
    { t: 'Léa, Hugo et Sofiane reçoivent leur adresse de srv-dhcp01', c: (L, A) => ['pc-lea', 'pc-hugo', 'pc-sofiane'].every(h => { const l = A.lease(L, h); return l && l.from === 'srv-dhcp01'; }) },
    { t: 'Les trois postes ouvrent la billetterie en IPv4', c: (L, A) => ['pc-lea', 'pc-hugo', 'pc-sofiane'].every(h => A.ok(L, h, W4, 'tcp', 443)) },
    { t: 'sw-acces01 connaît les trois liaisons, chacune sur son port', c: L => [['pc-lea', 'Gi1/0/5'], ['pc-hugo', 'Gi1/0/6'], ['pc-sofiane', 'Gi1/0/8']].every(([h, p]) => { const b = L.D['sw-acces01'].sb.find(x => x.h === h); return b && b.ifn === p && b.ip === L.D[h].ip; }) },
    { t: 'sw-dist01 contrôle toujours l\'étage : il apprend les mêmes liaisons sur Te1/1/1', c: L => ['pc-lea', 'pc-hugo', 'pc-sofiane'].every(h => { const b = L.D['sw-dist01'].sb.find(x => x.h === h); return b && b.ifn === 'Te1/1/1'; }) && !L.D['sw-dist01'].ifs['Te1/1/1'].snT },
    { t: 'L\'option 82 de sw-acces01 arrive au serveur', c: (L, A) => A.try(L, M => { const r = X.dhcp4(M, M.D['pc-lea']); return r.ok && r.o82 === 'sw-acces01'; }) },
    { t: 'Rien d\'autre n\'a bougé : snooping actif partout, aucun port de poste de confiance, le faux serveur reste muet, IPv6 fonctionne, tout est sauvegardé', c: (L, A) => ['sw-acces01', 'sw-dist01'].every(w => X.snOn(L.D[w], 10)) && Object.entries(L.D['sw-acces01'].ifs).every(([n, i]) => !i.snT || n.startsWith('Te')) && L.c.up['sw-acces01|Gi1/0/14'] && ['pc-lea', 'pc-hugo'].every(h => A.ok(L, h, W6, 'tcp', 443)) && ['pc-lea', 'pc-hugo', 'pc-sofiane'].every(h => L.D[h].ip != null) && A.saved(L, 'sw-acces01', 'sw-dist01', 'rt-siege01') },
  ],
  hints: ['Léa ouvre un site et pas l\'autre : quelle famille d\'adresses fonctionne ? Ensuite, suis la demande DHCP dans l\'ordre où elle voyage, et cherche le premier équipement qui ne la voit pas passer.', 'Trois équipements, trois raisons différentes. Sur chaque commutateur, <code>show ip dhcp snooping</code> et <code>show ip dhcp snooping statistics detail</code> disent si le message n\'est pas parti, ou s\'il est mal arrivé.', 'Le câble a changé de port, la confiance non. Puis sw-dist01 reçoit une demande qui porte déjà une option 82, sur un port qui n\'est pas de confiance. Et le relais a exactement la même méfiance.', 'sw-acces01 : <code>ip dhcp snooping trust</code> sur Te1/1/1 (et plus sur Te1/1/2). sw-dist01 : <code>ip dhcp snooping information option allow-untrusted</code>. rt-siege01, sous Gi0/0/1 : <code>ip dhcp relay information trusted</code>. Les postes redemandent leur adresse tout seuls.'],
  solution: { 'pc-lea': `ip address
curl -4 https://billetterie.aurora-sport.fr/
curl -6 https://billetterie.aurora-sport.fr/`, 'sw-acces01': `enable
show ip dhcp snooping
show ip dhcp snooping statistics detail
configure terminal
interface te1/1/2
no ip dhcp snooping trust
interface te1/1/1
ip dhcp snooping trust
end
write memory`, 'sw-dist01': `enable
show ip dhcp snooping statistics detail
show logging | include DHCP_SNOOPING
configure terminal
ip dhcp snooping information option allow-untrusted
end
write memory`, 'rt-siege01': `enable
show ip dhcp relay information trusted-sources
configure terminal
interface gi0/0/1
ip dhcp relay information trusted
end
write memory` }, solOrder: ['pc-lea', 'sw-acces01', 'sw-dist01', 'rt-siege01'] },

// ==================================================================== 5. panne : ARP inspection et source guard
{ id: 'ccisec-5', n: 5, title: 'Protégés, donc coupés', level: 'Avancé', mins: 35, view: 'l2 bad',
  brief: '<p>Vendredi à 18 h, un collègue pressé a activé <b>ARP inspection</b> et <b>source guard</b> sur tout le deuxième étage. Samedi, trois appels :</p><ul><li>Léa : « Plus rien ne marche. Hugo, à côté, n\'a <b>aucun</b> problème. »</li><li>L\'accueil : « L\'imprimante du hall est allumée, connectée, et <b>muette</b>. »</li><li>La supervision, elle, n\'appelle pas : <b>mon01</b> a disparu de ses propres écrans.</li></ul><p>Et un quatrième indice : quelqu\'un, en <code>Gi1/0/17</code>, essaie de se faire passer pour la passerelle. <b>Les protections font donc leur travail</b>.</p><p><b>Règles à respecter</b> : ARP inspection et source guard restent actifs sur tous les ports de postes ; aucun de ces ports ne devient un port de confiance ; Léa garde le DHCP, l\'imprimante (10.10.10.200) et mon01 (10.10.10.60) gardent leur adresse fixe ; mon01 balaie le réseau à une quarantaine de requêtes ARP par seconde, c\'est normal, et son port doit garder un plafond. Sauvegarde.</p>',
  routers: { 'sw-acces01': {}, 'pc-lea': {}, 'pc-inconnu': {} }, pos: { 'sw-acces01': [380, 150], 'rt-siege01': [380, 45], 'pc-lea': [80, 90], 'pc-hugo': [80, 210], 'imp-hall': [230, 285], mon01: [400, 285], 'pc-inconnu': [570, 270], 'srv-dhcp01': [660, 45], web01: [670, 160] },
  net: { at: '09:20', devs: ['sw-acces01', 'rt-siege01'], names: NAMES,
    hosts: { 'pc-lea': { ip: 'dhcp', v6: 'slaac', mac: '0050.56a4.3f21' }, 'pc-hugo': { ip: 'dhcp', v6: 'slaac' }, 'imp-hall': { ip: '10.10.10.200/24', gw: GW, mac: '0080.77d4.1be0', svc: ['tcp/9100'] }, mon01: { ip: '10.10.10.60/24', gw: GW, mac: '0050.56b7.60aa', arp: 40, svc: ['tcp/443'] }, 'pc-inconnu': { ip: '10.10.10.99/24', gw: GW, steal4: GW }, 'srv-dhcp01': { ip: '10.10.20.67/24', gw: '10.10.20.1', svc: ['udp/67'], pool4: { 'pc-lea': '10.10.10.35', 'pc-hugo': '10.10.10.42' } }, web01: WEB() },
    segs: [{ id: 'V10', kind: 'lan', sw: 'sw-acces01', vlan: 10, port: { 'rt-siege01': 'Gi1/0/1', 'pc-lea': 'Gi1/0/5', 'pc-hugo': 'Gi1/0/6', 'imp-hall': 'Gi1/0/7', mon01: 'Gi1/0/12', 'pc-inconnu': 'Gi1/0/17' }, ends: ['rt-siege01:Gi0/0/1', 'pc-lea', 'pc-hugo', 'imp-hall', 'mon01', 'pc-inconnu'] }, { id: 'SRV', ends: ['rt-siege01:Gi0/0/2', 'srv-dhcp01'] }, { id: 'DMZ', ends: ['rt-siege01:Gi0/0/0', 'web01'] }], old: ['pc-lea'],
    tel: [{ h: 'pc-lea', f: [W4, 'tcp', 443], off: 'Léa : « Encore coupée ! »', on: 'Léa : « C\'est revenu, merci ! »' }, { h: 'pc-hugo', f: [W4, 'tcp', 443], off: 'Hugo : « Et maintenant, c\'est moi qui n\'ai plus rien. »', on: 'Hugo : « C\'est bon pour moi. »' }, { h: 'imp-hall', f: [GW], off: 'L\'accueil : « L\'imprimante est de nouveau muette. »', on: 'L\'accueil : « L\'imprimante remarche. »' }, { h: 'mon01', f: [W4, 'tcp', 443], off: 'mon01 ne remonte plus rien.', on: 'mon01 est revenu à l\'écran.' }],
    journal: [['sw-acces01', '%SW_DAI-4-PACKET_RATE_EXCEEDED: 16 packets received in 375 milliseconds on Gi1/0/12.', 390], ['sw-acces01', '%PM-4-ERR_DISABLE: arp-inspection error detected on Gi1/0/12, putting Gi1/0/12 in err-disable state', 390], ['sw-acces01', '%SW_DAI-4-DHCP_SNOOPING_DENY: 1 Invalid ARPs (Res) on Gi1/0/17, vlan 10.([0050.5611.9c3e/10.10.10.1/0000.0000.0000/10.10.10.1/09:12:40 CEST Mon May 10 2027])', 60]],
    cfg: { 'sw-acces01': `hostname sw-acces01\n${TZ}ip dhcp snooping vlan 10\nip dhcp snooping\narp access-list FIXES\n permit ip host 10.10.10.200 mac host 0080.77d4.1be0\n permit ip host 10.10.10.60 mac host 0050.56b7.6oaa\nip arp inspection filter FIXES vlan 20\nip arp inspection vlan 10\nip source binding 0080.77d4.1be0 vlan 10 10.10.10.200 interface Gi1/0/8\n`.replace(' permit ip host 10.10.10.60 mac host 0050.56b7.6oaa\n', ' permit ip host 10.10.10.60 mac host 0050.56b7.06aa\n') + `${acc(1, 'Vers rt-siege01', 10, ' ip arp inspection trust\n ip dhcp snooping trust\n')}${[[5, 'Lea'], [6, 'Hugo'], [7, 'Imprimante du hall'], [12, 'mon01'], [17, 'Couloir']].map(([p, d]) => acc(p, d, 10, ' ip verify source\n ip dhcp snooping limit rate 15\n')).join('')}`, 'rt-siege01': `${head('rt-siege01', '10.10.255.11')}${itf('Gi0/0/1', 'Bureaux', GW + ' ' + M24, [P + '10::1/64'], ' ip helper-address 10.10.20.67\n ip dhcp relay information trusted\n')}${itf('Gi0/0/2', 'Serveurs', '10.10.20.1 ' + M24)}${itf('Gi0/0/0', 'DMZ', '10.10.80.1 ' + M24, [P + '80::1/64'])}` } },
  objectives: [
    { t: 'Léa ouvre la billetterie en IPv4, avec une liaison sur son port, et garde le DHCP', c: (L, A) => A.ok(L, 'pc-lea', W4, 'tcp', 443) && L.D['pc-lea'].dh4 && !!X.sbFind(L.D['sw-acces01'], 10, L.D['pc-lea'].ip, L.D['pc-lea'].mac, 'Gi1/0/5') },
    { t: 'L\'imprimante du hall répond, avec son adresse fixe', c: (L, A) => A.ok(L, 'imp-hall', GW) && A.ok(L, 'pc-hugo', '10.10.10.200', 'tcp', 9100) },
    { t: 'mon01 est de retour, son port accepte 40 requêtes ARP par seconde et garde un plafond (100 au plus)', c: (L, A) => { const i = L.D['sw-acces01'].ifs['Gi1/0/12']; return A.ok(L, 'mon01', W4, 'tcp', 443) && !i.err && !i.daiT && i.daiR != null && i.daiR > 40 && i.daiR <= 100; } },
    { t: 'L\'inconnu du port 17 ne devient ni la passerelle, ni une autre machine, et ne sort pas', c: (L, A) => { const d = L.D['sw-acces01']; return L.c.up['sw-acces01|Gi1/0/12'] && !Object.values(L.c.steal4).length && !A.ok(L, 'pc-inconnu', W4, 'tcp', 443) && ['10.10.10.42', '10.10.10.200'].every(a => !A.spoof(L, 'pc-inconnu', a, W4).ok) && !d.ifs['Gi1/0/17'].daiT; } },
    { t: 'Une liaison n\'ouvre que son propre port : l\'adresse de l\'imprimante et celle de mon01 ne servent nulle part ailleurs', c: (L, A) => { const d = L.D['sw-acces01'], b = a => d.sbs.concat(d.sb).filter(x => x.ip === X.addr(a)); return b('10.10.10.200').length === 1 && b('10.10.10.200')[0].ifn === 'Gi1/0/7' && b('10.10.10.60').length === 1 && b('10.10.10.60')[0].ifn === 'Gi1/0/12'; } },
    { t: 'Rien n\'est désarmé : ARP inspection sur le VLAN 10, source guard sur les cinq ports, confiance vers le routeur seulement ; Hugo travaille ; tout est sauvegardé', c: (L, A) => { const d = L.D['sw-acces01']; return d.dai.vl.includes(10) && d.sn.on && d.sn.vl.includes(10) && ['5', '6', '7', '12', '17'].every(p => { const i = d.ifs['Gi1/0/' + p]; return i.vs && !i.daiT && !i.snT; }) && A.ok(L, 'pc-hugo', W4, 'tcp', 443) && !!L.D['pc-lea'].ip && A.ok(L, 'pc-lea', W4, 'tcp', 443) && A.saved(L, 'sw-acces01'); } },
  ],
  hints: ['Trois plaintes, trois machines, trois causes. Commence par ce qui les sépare de Hugo : qui a une ligne dans <code>show ip source binding</code>, et sur quel port ?', 'Léa avait déjà son adresse quand la surveillance a commencé. L\'imprimante et mon01 n\'en demanderont jamais. Et un port err-disabled ne dit rien de plus tant qu\'il est coupé : corrige sa cause avant de le relever.', 'Deux contrôles se suivent : ARP inspection accepte une liste ARP, source guard ne la lit pas et réclame une liaison IP. Compare lettre à lettre les adresses MAC, les VLAN et les ports déjà écrits.', 'Léa : <code>sudo networkctl renew eth0</code> sur son poste. <code>ip arp inspection filter FIXES vlan 10</code>. Dans FIXES, la MAC de mon01 est <code>0050.56b7.60aa</code>. Deux <code>ip source binding</code> : l\'imprimante sur Gi1/0/7 (pas Gi1/0/8), mon01 sur Gi1/0/12. Port 12 : <code>ip arp inspection limit rate 60</code>, puis <code>shutdown</code> et <code>no shutdown</code>.'],
  solution: { 'sw-acces01': `enable
show ip source binding
show ip verify source
show ip arp inspection vlan 10
show interfaces status err-disabled
show arp access-list
show mac address-table
configure terminal
arp access-list FIXES
no permit ip host 10.10.10.60 mac host 0050.56b7.06aa
permit ip host 10.10.10.60 mac host 0050.56b7.60aa
exit
no ip arp inspection filter FIXES vlan 20
ip arp inspection filter FIXES vlan 10
no ip source binding 0080.77d4.1be0 vlan 10 10.10.10.200 interface gi1/0/8
ip source binding 0080.77d4.1be0 vlan 10 10.10.10.200 interface gi1/0/7
ip source binding 0050.56b7.60aa vlan 10 10.10.10.60 interface gi1/0/12
interface gi1/0/12
ip arp inspection limit rate 60
shutdown
no shutdown
end
show ip arp inspection statistics vlan 10
write memory`, 'pc-lea': `sudo networkctl renew eth0
curl -4 https://billetterie.aurora-sport.fr/` }, solOrder: ['sw-acces01', 'pc-lea'] },

// ==================================================================== 6. optimisation : ACL et uRPF en dual-stack
{ id: 'ccisec-6', n: 6, title: 'Moins de lignes, plus de murs', level: 'Avancé', mins: 35, view: 'rpf acl',
  brief: '<p>Tout fonctionne sur <b>rt-siege01</b>. Mais la liste anti-usurpation du bureau a <b>douze lignes</b>, écrites en 2019, que personne n\'ose toucher. En IPv6, il n\'y a <b>rien</b>. Quentin veut plus court, plus sûr, et des chiffres.</p><p><b>Cahier des charges</b></p><ul><li><b>Bureaux</b> (<code>Gi0/0/3</code>) : une source qui n\'est pas de ce réseau est jetée <b>par le contrôle de source</b>, en IPv4 et en IPv6, sans dépendre d\'une liste d\'adresses à tenir à jour.</li><li>La liste <code>BUREAUX-IN</code> ne garde que la <b>politique</b> : les bureaux n\'entrent pas dans le réseau d\'administration (10.10.99.0/24). <b>Trois lignes au plus</b>. La même politique en IPv6, vers <code>2001:db8:a0:99::/64</code>.</li><li><b>Opérateurs</b> (<code>Gi0/0/0</code> et <code>Gi0/0/1</code>) : une source dont le routeur n\'a <b>aucune route précise</b> est jetée, dans les deux familles. Les clients des deux opérateurs continuent d\'être servis : le trafic revient souvent par <b>l\'autre</b> lien.</li><li><b>Preuve</b> : après tes essais, les compteurs de rejet de <code>Gi0/0/3</code> sont supérieurs à zéro en IPv4 <b>et</b> en IPv6.</li><li>Sauvegarde.</li></ul>',
  routers: { 'rt-siege01': {}, 'pc-lea': {}, 'client-ext': {} }, pos: { 'rt-siege01': [380, 165], 'pc-lea': [110, 250], 'adm-ql01': [110, 90], 'rt-oper01': [540, 80], 'rt-oper02': [540, 240], 'client-ext': [710, 80], 'client-ext2': [710, 240], web01: [380, 290] },
  net: { at: '14:00', devs: ['rt-siege01', 'rt-oper01', 'rt-oper02'], names: NAMES,
    hosts: { 'pc-lea': { ip: '10.10.10.35/24', gw: GW, v6: 'slaac' }, 'adm-ql01': { ip: '10.10.99.10/24', gw: '10.10.99.1', v6: P + '99::10/64', gw6: 'fe80::1', svc: ['tcp/22'] }, web01: WEB(), 'client-ext': { ip: '198.51.100.77/24', gw: '198.51.100.1', v6: '2001:db8:c1::77/64', gw6: 'fe80::1' }, 'client-ext2': { ip: '192.0.2.66/24', gw: '192.0.2.1', v6: '2001:db8:c2::66/64', gw6: 'fe80::1' } },
    segs: [{ id: 'V10', kind: 'p2p', ends: ['rt-siege01:Gi0/0/3', 'pc-lea'] }, { id: 'ADM', ends: ['rt-siege01:Te0/0/4', 'adm-ql01'] }, { id: 'DMZ', ends: ['rt-siege01:Gi0/0/2', 'web01'] }, { id: 'W1', ends: ['rt-siege01:Gi0/0/0', 'rt-oper01:Gi0/0/0'] }, { id: 'W2', ends: ['rt-siege01:Gi0/0/1', 'rt-oper02:Gi0/0/0'] }, { id: 'O12', ends: ['rt-oper01:Gi0/0/2', 'rt-oper02:Gi0/0/2'] }, { id: 'C1', ends: ['rt-oper01:Gi0/0/1', 'client-ext'] }, { id: 'C2', ends: ['rt-oper02:Gi0/0/1', 'client-ext2'] }],
    cfg: { 'rt-siege01': `${head('rt-siege01', '10.10.255.11')}ip access-list extended BUREAUX-IN\n 10 deny ip 127.0.0.0 0.255.255.255 any\n 20 deny ip 169.254.0.0 0.0.255.255 any\n 30 deny ip 172.16.0.0 0.15.255.255 any\n 40 deny ip 192.168.0.0 0.0.255.255 any\n 50 deny ip 224.0.0.0 31.255.255.255 any\n 60 deny ip 203.0.113.0 0.0.0.255 any\n 70 deny ip 10.10.20.0 0.0.0.255 any\n 80 deny ip 10.10.30.0 0.0.0.255 any\n 90 deny ip 10.10.80.0 0.0.0.255 any\n 100 deny ip 10.10.99.0 0.0.0.255 any\n 110 deny ip any 10.10.99.0 0.0.0.255\n 120 permit ip any any\n${itf('Gi0/0/3', 'Bureaux', GW + ' ' + M24, [P + '10::1/64'], ' ip access-group BUREAUX-IN in\n')}${itf('Te0/0/4', 'Administration', '10.10.99.1 ' + M24, [P + '99::1/64'])}${itf('Gi0/0/2', 'DMZ', '10.10.80.1 ' + M24, [P + '80::1/64'])}${itf('Gi0/0/0', 'Operateur 1', '203.0.113.2 ' + M30, ['2001:db8:f1::2/64', 2])}${itf('Gi0/0/1', 'Operateur 2', '203.0.113.18 ' + M30, ['2001:db8:f2::2/64', 2])}ip route 0.0.0.0 0.0.0.0 203.0.113.1\nip route 198.51.100.0 ${M24} 203.0.113.17\nip route 192.0.2.0 ${M24} 203.0.113.1\nipv6 route ::/0 2001:db8:f1::1\nipv6 route 2001:db8:c1::/64 2001:db8:f2::1\nipv6 route 2001:db8:c2::/64 2001:db8:f1::1`,
      'rt-oper01': `hostname rt-oper01\nipv6 unicast-routing\n${itf('Gi0/0/0', '', '203.0.113.1 ' + M30, ['2001:db8:f1::1/64'])}${itf('Gi0/0/1', '', '198.51.100.1 ' + M24, ['2001:db8:c1::1/64'])}${itf('Gi0/0/2', '', '192.168.12.1 ' + M30, ['2001:db8:12::1/64'])}ip route 10.10.0.0 255.255.0.0 203.0.113.2\nip route 192.0.2.0 ${M24} 192.168.12.2\nipv6 route ${P}:/48 2001:db8:f1::2\nipv6 route 2001:db8:c2::/64 2001:db8:12::2`, 'rt-oper02': `hostname rt-oper02\nipv6 unicast-routing\n${itf('Gi0/0/0', '', '203.0.113.17 ' + M30, ['2001:db8:f2::1/64'])}${itf('Gi0/0/1', '', '192.0.2.1 ' + M24, ['2001:db8:c2::1/64'])}${itf('Gi0/0/2', '', '192.168.12.2 ' + M30, ['2001:db8:12::2/64', 2])}ip route 10.10.0.0 255.255.0.0 203.0.113.18\nip route 198.51.100.0 ${M24} 192.168.12.1\nipv6 route ${P}:/48 2001:db8:f2::2\nipv6 route 2001:db8:c1::/64 2001:db8:12::1` } },
  objectives: (() => { const bad = (A, L, h, s, d) => { const r = A.spoof(L, h, s, d); return !r.ok && r.why === 'urpf' && r.at === 'rt-siege01'; }; return [
    { t: 'Bureaux, IPv4 : une source volée ou inventée est jetée par le contrôle de source', c: (L, A) => ['10.10.30.9', '10.10.55.5', '8.8.8.8'].every(s => bad(A, L, 'pc-lea', s, W4)) },
    { t: 'Bureaux, IPv6 : même refus', c: (L, A) => [P + '30::9', '2001:db8:dead::1', '2001:db8:c1::9'].every(s => bad(A, L, 'pc-lea', s, W6)) },
    { t: 'BUREAUX-IN tient en trois lignes au plus, et l\'administration reste fermée aux bureaux dans les deux familles', c: (L, A) => { const d = L.D['rt-siege01'], i = d.ifs['Gi0/0/3']; return i.in4 && d.acl[i.in4] && d.acl[i.in4].ent.filter(e => e.rem == null).length <= 3 && none(A, L, 'pc-lea', '10.10.99.10', P + '99::10', 'tcp', 22) && none(A, L, 'pc-lea', '10.10.99.10', P + '99::10') && both(A, L, 'pc-lea', W4, W6, 'tcp', 443); } },
    { t: 'Opérateurs : une source sans route précise est jetée sur les deux liens, en IPv4 et en IPv6', c: (L, A) => [['client-ext', '172.31.9.9', '2001:db8:dead::1'], ['client-ext2', '100.64.7.7', '2001:db8:beef::1']].every(([h, s, s6]) => bad(A, L, h, s, W4) && bad(A, L, h, s6, W6)) },
    { t: 'Les clients des deux opérateurs ouvrent toujours la billetterie, en IPv4 et en IPv6, malgré l\'asymétrie', c: (L, A) => { const d = L.D['rt-siege01'].ifs; return ['Gi0/0/0', 'Gi0/0/1'].every(n => d[n].rpf4 && d[n].rpf6) && ['client-ext', 'client-ext2'].every(h => both(A, L, h, W4, W6, 'tcp', 443)); } },
    { t: 'La preuve : des rejets comptés sur Gi0/0/3, en IPv4 et en IPv6', c: L => { const i = L.D['rt-siege01'].ifs['Gi0/0/3']; return i.rc4[0] > 0 && i.rc6[0] > 0; } },
    { t: 'Rien n\'a cassé : Quentin joint les bureaux depuis l\'administration, et la configuration est sauvegardée', c: (L, A) => both(A, L, 'adm-ql01', W4, W6, 'tcp', 443) && L.D['rt-siege01'].ifs['Gi0/0/3'].rpf4 != null && A.saved(L, 'rt-siege01') },
  ]; })(),
  hints: ['Avant d\'enlever une ligne, demande-toi ce qu\'elle regarde : l\'adresse <b>source</b> ou l\'adresse <b>destination</b> ? Un seul des deux groupes est une politique.', 'Sur les bureaux, il n\'existe qu\'un chemin de retour. Chez les opérateurs, il en existe deux, et <code>show ip route</code> montre que le retour préféré n\'est pas toujours celui de l\'aller.', 'Une route par défaut « connaît » toutes les adresses. Pour rejeter ce qui n\'a pas de route précise, le mode <code>any</code> doit être laissé sans l\'option qui accepte cette route.', 'Gi0/0/3 : <code>ip verify unicast source reachable-via rx</code> et son jumeau <code>ipv6</code>. Gi0/0/0 et Gi0/0/1 : <code>reachable-via any</code>, sans <code>allow-default</code>, dans les deux familles. Mesure depuis pc-lea : <code>sudo nping --tcp -p 443 --source-ip 10.10.30.9 10.10.80.34</code>, puis avec une source IPv6.'],
  solution: { 'rt-siege01': `enable
show ip access-lists BUREAUX-IN
show ip route
show ipv6 route
configure terminal
interface gi0/0/3
ip verify unicast source reachable-via rx
ipv6 verify unicast source reachable-via rx
interface range gi0/0/0 - 1
ip verify unicast source reachable-via any
ipv6 verify unicast source reachable-via any
exit
ip access-list extended BUREAUX-IN
no 10
no 20
no 30
no 40
no 50
no 60
no 70
no 80
no 90
no 100
exit
ip access-list resequence BUREAUX-IN 10 10
ipv6 access-list BUREAUX6-IN
deny ipv6 any 2001:db8:a0:99::/64
permit ipv6 any any
exit
interface gi0/0/3
ipv6 traffic-filter BUREAUX6-IN in
end
write memory`, 'pc-lea': `sudo nping --tcp -p 443 --source-ip 10.10.30.9 10.10.80.34
sudo nping --tcp -p 443 --source-ip 2001:db8:a0:30::9 2001:db8:a0:80::34
curl -6 https://billetterie.aurora-sport.fr/`, 'client-ext': `curl -4 https://billetterie.aurora-sport.fr/
curl -6 https://billetterie.aurora-sport.fr/` }, solOrder: ['rt-siege01', 'pc-lea', 'client-ext'] },

// ==================================================================== 7. panne : premier saut IPv6
{ id: 'ccisec-7', n: 7, title: 'L\'IPv6 qui passe par la salle de réunion', level: 'Avancé', mins: 35, view: 'v6 l2 bad',
  brief: '<p>« La billetterie est <b>lente</b> », dit Léa. « Pour moi, elle marche, dit Hugo, mais j\'ai une alerte IPv6 toute rouge. » Personne ne se plaint en IPv4, évidemment. La sécurité de premier saut IPv6 a pourtant été déployée jeudi sur <b>sw-acces01</b>, « politique posée sur tout le VLAN 10, plus quelques ports ».</p><p>En <code>Gi1/0/14</code>, salle de réunion, un téléphone partage sa connexion. En <code>Gi1/0/17</code>, une machine inconnue voudrait l\'adresse IPv6 de Hugo.</p><p><b>Règles à respecter</b></p><ul><li>RA guard, DHCPv6 guard et device-tracking restent actifs pour tous les ports de postes ; source guard reste sur les ports 5 et 6.</li><li>Léa garde SLAAC, Hugo garde DHCPv6 (srv-dhcp01, par le relais de rt-siege01).</li><li>Aucun port de poste n\'a le droit de se dire routeur ou serveur. Seul <code>Te1/1/1</code> mène au routeur.</li><li>Sauvegarde.</li></ul>',
  routers: { 'sw-acces01': {}, 'pc-lea': {}, 'pc-hugo': {} }, pos: { 'sw-acces01': [330, 160], 'sw-dist01': [500, 90], 'rt-siege01': [660, 90], 'srv-dhcp01': [700, 230], web01: [580, 250], 'pc-lea': [70, 90], 'pc-hugo': [70, 220], 'pc-stage': [240, 290], 'pc-inconnu': [420, 290] },
  net: { at: '10:40', devs: ['sw-acces01', 'sw-dist01', 'rt-siege01'], names: NAMES,
    hosts: { 'pc-lea': { ip: '10.10.10.35/24', gw: GW, v6: 'slaac' }, 'pc-hugo': { ip: '10.10.10.42/24', gw: GW, v6: 'dhcp' }, 'pc-stage': { v6: 'slaac', ra: { pfx: 'fd42:bad:cafe:1::', pref: 'high' } }, 'pc-inconnu': { v6: 'slaac', steal: P + '10::d042' }, 'srv-dhcp01': { ip: '10.10.20.67/24', gw: '10.10.20.1', v6: P + '20::547/64', gw6: 'fe80::1', svc: ['udp/547'], pool: { 'pc-hugo': P + '10::d042' } }, web01: WEB() },
    segs: [{ id: 'V10', kind: 'lan', sw: 'sw-acces01', vlan: 10, port: { 'pc-lea': 'Gi1/0/5', 'pc-hugo': 'Gi1/0/6', 'pc-stage': 'Gi1/0/14', 'pc-inconnu': 'Gi1/0/17' }, up: { sw: 'sw-dist01', a: 'Te1/1/1', b: 'Te1/1/1' }, far: { 'rt-siege01': 'Gi1/0/1' }, ends: ['rt-siege01:Gi0/0/1', 'pc-lea', 'pc-hugo', 'pc-stage', 'pc-inconnu'] }, { id: 'SRV', ends: ['rt-siege01:Gi0/0/2', 'srv-dhcp01'] }, { id: 'DMZ', ends: ['rt-siege01:Gi0/0/0', 'web01'] }],
    tel: [{ h: 'pc-lea', f: [W6, 'tcp', 443], off: 'Léa : « C\'est encore plus lent. »', on: 'Léa : « Ah ! La billetterie est revenue, et vite. »' }, { h: 'pc-hugo', f: [W6, 'tcp', 443], off: 'Hugo : « L\'alerte IPv6 est repassée au rouge. »', on: 'Hugo : « L\'alerte IPv6 a disparu, c\'est bon. »' }],
    cfg: { 'sw-acces01': `hostname sw-acces01\n${TZ}device-tracking logging packet drop\ndevice-tracking logging theft\ndevice-tracking policy SUIVI\nipv6 nd raguard policy HOTES\n device-role host\nipv6 nd raguard policy ROUTEUR\n device-role router\nipv6 dhcp guard policy CLIENTS\n device-role client\nipv6 source-guard policy SOURCES\n permit link-local\n deny global-autoconf\nvlan configuration 10\n device-tracking attach-policy SUIVI\n ipv6 nd raguard attach-policy HOTES\n ipv6 dhcp guard attach-policy CLIENTS\n${acc(5, 'Lea', 10, ' ipv6 source-guard attach-policy SOURCES\n')}${acc(6, 'Hugo', 10, ' ipv6 source-guard attach-policy SOURCES\n')}${acc(14, 'Salle de reunion', 10, ' ipv6 nd raguard attach-policy ROUTEUR\n')}${acc(17, 'Couloir', 10)}${trk('Te1/1/1', 'Vers sw-dist01')}`, 'sw-dist01': `hostname sw-dist01\n${TZ}${acc(1, 'Vers rt-siege01', 10)}${trk('Te1/1/1', 'Vers sw-acces01')}`, 'rt-siege01': `${head('rt-siege01', '10.10.255.11')}${itf('Gi0/0/1', 'Bureaux', GW + ' ' + M24, [P + '10::1/64'], ` ipv6 dhcp relay destination ${P}20::547\n`)}${itf('Gi0/0/2', 'Serveurs', '10.10.20.1 ' + M24, [P + '20::1/64'])}${itf('Gi0/0/0', 'DMZ', '10.10.80.1 ' + M24, [P + '80::1/64'])}` } },
  objectives: [
    { t: 'Léa n\'a qu\'une passerelle IPv6, rt-siege01, et une adresse du préfixe d\'Aurora', c: (L, A) => { const z = A.h6(L, 'pc-lea'); return z.gw.length === 1 && z.gw[0].from === 'rt-siege01' && z.a.length === 1 && z.a[0].startsWith(X.p6(P + '10::').slice(0, 16)); } },
    { t: 'Léa ouvre la billetterie en IPv6, avec son adresse SLAAC et source guard sur son port', c: (L, A) => A.ok(L, 'pc-lea', W6, 'tcp', 443) && !!L.D['sw-acces01'].ifs['Gi1/0/5'].sg },
    { t: 'Hugo a l\'adresse que lui réserve srv-dhcp01, et ouvre la billetterie en IPv6', c: (L, A) => { const z = A.h6(L, 'pc-hugo'); return !!z.dh && z.dh.from === 'srv-dhcp01' && A.ok(L, 'pc-hugo', W6, 'tcp', 443) && !!L.D['sw-acces01'].ifs['Gi1/0/6'].sg; } },
    { t: 'L\'annonce de la salle de réunion n\'atteint personne, sans couper le port', c: (L, A) => ['pc-lea', 'pc-inconnu'].every(h => A.h6(L, h).gw.every(g => g.from !== 'pc-stage')) && A.h6(L, 'pc-lea').gw.length > 0 && L.c.up['sw-acces01|Gi1/0/14'] },
    { t: 'L\'adresse de Hugo reste à Hugo, dans la table de liaisons comme sur le réseau', c: (L, A) => { const b = A.bind(L, 'sw-acces01', P + '10::d042'); return !!b && b.ifn === 'Gi1/0/6' && !L.c.steal[X.addr(P + '10::d042')]; } },
    { t: 'Aucun port de poste n\'est routeur, serveur ou de confiance ; une source inventée sur les ports 5 et 6 est jetée', c: (L, A) => { const s = L.segs[0], w = L.D['sw-acces01']; return ['pc-lea', 'pc-hugo', 'pc-stage', 'pc-inconnu'].every(h => { const r = X.polOf(L, s, h, 'rag'), g = X.polOf(L, s, h, 'dhg'), t = X.polOf(L, s, h, 'dt'); return r && r.role === 'host' && !r.trust && g && g.role === 'client' && !g.trust && t && t.lvl === 'guard' && !t.trust; }) && ['pc-lea', 'pc-hugo'].every(h => !A.spoof(L, h, P + '10::bad', W6).ok) && !!w; } },
    { t: 'IPv4 n\'a pas bougé, et sw-acces01 est sauvegardé', c: (L, A) => ['pc-lea', 'pc-hugo'].every(h => A.ok(L, h, W4, 'tcp', 443)) && A.ok(L, 'pc-lea', W6, 'tcp', 443) && A.saved(L, 'sw-acces01') },
  ],
  hints: ['La lenteur n\'est pas une lenteur : c\'est un essai IPv6 qui échoue avant un repli en IPv4. Demande au poste de Léa qui est sa passerelle IPv6, et combien il en a.', 'Une politique de VLAN s\'applique à <b>tous</b> les ports du VLAN, y compris celui qui mène au routeur. Une politique de port l\'emporte sur celle du VLAN, y compris quand elle est mauvaise.', 'Le bon trafic est refusé sur Te1/1/1 (deux contrôles), le mauvais accepté sur Gi1/0/14. Quand Léa aura enfin une bonne adresse, regarde <b>d\'où</b> elle vient, et ce que la politique SOURCES en pense.', 'Te1/1/1 : <code>ipv6 nd raguard attach-policy ROUTEUR</code>, une politique DHCPv6 guard <code>device-role server</code>, et une politique device-tracking <code>trusted-port</code>. Gi1/0/14 : <code>no ipv6 nd raguard attach-policy ROUTEUR</code>, celle du VLAN reprend la main. Politique SOURCES : <code>no deny global-autoconf</code>, car Léa est en SLAAC.'],
  solution: { 'pc-lea': `ip -6 route
curl -6 https://billetterie.aurora-sport.fr/`, 'sw-acces01': `enable
show device-tracking policies
show ipv6 nd raguard policy ROUTEUR
show device-tracking counters interface te1/1/1
show device-tracking database
configure terminal
ipv6 dhcp guard policy SERVEURS
device-role server
exit
device-tracking policy MONTANT
trusted-port
exit
interface te1/1/1
device-tracking attach-policy MONTANT
ipv6 nd raguard attach-policy ROUTEUR
ipv6 dhcp guard attach-policy SERVEURS
interface gi1/0/14
no ipv6 nd raguard attach-policy ROUTEUR
exit
ipv6 source-guard policy SOURCES
no deny global-autoconf
end
show device-tracking database interface gi1/0/6
show ipv6 source-guard policy SOURCES
write memory`, 'pc-hugo': `ip -6 address
curl -6 https://billetterie.aurora-sport.fr/` }, solOrder: ['pc-lea', 'sw-acces01', 'pc-hugo'] },
];

// ==================================================================== 8. section de lab blanc
LABS.push({ id: 'ccisec-8', n: 8, title: 'Section 4, 45 minutes', level: 'Avancé', mins: 45, view: 'cp rpf l2 bad',
  brief: '<p><b>Section Sécurité. 45 minutes. IPv4 et IPv6 pour chaque tâche, sauf mention contraire.</b></p><p>VLAN 10 : bureaux. VLAN 30 : caisses. L\'accès est sur <b>sw-acces01</b>, relié à <b>sw-dist01</b>, puis à <b>rt-siege01</b>. Les serveurs sont dans 10.10.20.0/24.</p><ol><li><b>Panne.</b> Les postes de Léa et Hugo n\'obtiennent aucune adresse IPv4. Rétablis-les. Aucun port descendant ou de poste ne devient de confiance.</li><li><b>Panne.</b> Quentin ne peut plus s\'authentifier par TACACS+ sur rt-siege01, alors que le serveur fonctionne. La politique COPP reste en place, et son <code>class-default</code> continue de <b>jeter</b>.</li><li><b>Construction.</b> Sur <code>Gi1/0/5</code> et <code>Gi1/0/6</code> : une seule adresse MAC, un excès est refusé sans couper le port ; une source IPv4 ou IPv6 inventée est jetée ; un faux ARP est jeté.</li><li><b>Construction.</b> Aucune annonce de routeur ne vient d\'un port de poste du VLAN 10. Un nouveau port de ce VLAN est protégé sans configuration.</li><li><b>Construction.</b> Dans le VLAN 30, les caisses n\'échangent plus rien entre elles. N\'utilise aucune liste posée sur un port de commutateur. Elles gardent le serveur des caisses.</li><li><b>Optimisation.</b> Sur <code>Gi0/0/3</code> de rt-siege01, la liste <code>CAISSES-IN</code> ne sert qu\'à l\'anti-usurpation, et seulement en IPv4. Remplace-la par un contrôle automatique, et prouve par ses compteurs qu\'il jette, dans les deux familles.</li></ol><p><b>Contraintes générales</b> : aucune route ajoutée, aucun filtrage retiré autre que <code>CAISSES-IN</code>, aucun port coupé. Sauvegarde sur les trois équipements.</p>',
  routers: { 'sw-acces01': {}, 'sw-dist01': {}, 'rt-siege01': {}, 'pc-lea': {}, caisse1: {}, 'adm-ql01': {} }, pos: { 'sw-acces01': [270, 150], 'sw-dist01': [440, 150], 'rt-siege01': [600, 100], SRV: [600, 215], 'pc-lea': [60, 60], 'pc-hugo': [60, 160], 'pc-stage': [80, 270], caisse1: [220, 290], caisse2: [350, 290], 'srv-dhcp01': [470, 290], 'srv-caisse': [590, 290], 'srv-tac01': [700, 290], 'adm-ql01': [710, 170] }, seg: { SRV: '10.10.20.0/24' },
  net: { at: '13:30', devs: ['sw-acces01', 'sw-dist01', 'rt-siege01'], names: { 'caisse.aurora.local': ['10.10.20.90', P + '20::90'] },
    hosts: { 'pc-lea': { ip: 'dhcp', v6: 'slaac' }, 'pc-hugo': { ip: 'dhcp', v6: 'slaac' }, 'pc-stage': { ip: '192.168.43.1/24', v6: 'slaac', dhcp4: { ip: '192.168.43.77', gw: '192.168.43.1' }, ra: { pfx: 'fd42:bad:cafe:1::', pref: 'high' } }, caisse1: { ip: '10.10.30.21/24', gw: '10.10.30.1', v6: P + '30::21/64', gw6: 'fe80::1', svc: ['tcp/445'] }, caisse2: { ip: '10.10.30.22/24', gw: '10.10.30.1', v6: P + '30::22/64', gw6: 'fe80::1', svc: ['tcp/445'] }, 'srv-dhcp01': { ip: '10.10.20.67/24', gw: '10.10.20.1', svc: ['udp/67'], pool4: { 'pc-lea': '10.10.10.35', 'pc-hugo': '10.10.10.42' } }, 'srv-caisse': { ip: '10.10.20.90/24', gw: '10.10.20.1', v6: P + '20::90/64', gw6: 'fe80::1', svc: ['tcp/443'] }, 'srv-tac01': { ip: '10.10.20.49/24', gw: '10.10.20.1', svc: ['tcp/49', 'tcp/22'], tac: { clients: { '10.10.20.1': 'Tac-Aurora-27' }, users: { quentin: { pw: 'Velo-2027', priv: 15 } } } }, 'adm-ql01': { ip: '10.10.20.10/24', gw: '10.10.20.1', v6: P + '20::10/64', gw6: 'fe80::1' } },
    segs: [{ id: 'V10', kind: 'lan', sw: 'sw-acces01', vlan: 10, port: { 'pc-lea': 'Gi1/0/5', 'pc-hugo': 'Gi1/0/6', 'pc-stage': 'Gi1/0/14' }, up: { sw: 'sw-dist01', a: 'Te1/1/1', b: 'Te1/1/1' }, far: { 'rt-siege01': 'Gi1/0/1' }, ends: ['rt-siege01:Gi0/0/1', 'pc-lea', 'pc-hugo', 'pc-stage'] }, { id: 'V30', kind: 'lan', sw: 'sw-acces01', vlan: 30, port: { caisse1: 'Gi1/0/3', caisse2: 'Gi1/0/4' }, up: { sw: 'sw-dist01', a: 'Te1/1/1', b: 'Te1/1/1' }, far: { 'rt-siege01': 'Gi1/0/2' }, ends: ['rt-siege01:Gi0/0/3', 'caisse1', 'caisse2'] }, { id: 'SRV', kind: 'lan', ends: ['rt-siege01:Gi0/0/2', 'srv-dhcp01', 'srv-caisse', 'srv-tac01', 'adm-ql01'] }],
    traffic: [{ n: 'TACACS+', d: 'rt-siege01', i: 'Gi0/0/2', pr: 'tcp', s: '10.10.20.49', dst: '10.10.20.1', sp: 49, dp: 41200, ack: true, pps: 4, sz: 120, good: true }, { n: 'SSH de Quentin', d: 'rt-siege01', i: 'Gi0/0/2', pr: 'tcp', s: '10.10.20.10', dst: '10.10.20.1', sp: 51000, dp: 22, pps: 6, sz: 120, good: true }, { n: 'Balayage', d: 'rt-siege01', i: 'Gi0/0/1', pr: 'udp', s: '10.10.10.35', dst: '10.10.10.1', sp: 4444, dp: 1900, pps: 900, sz: 90 }, { n: 'ARP', d: 'rt-siege01', i: 'Gi0/0/1', pr: 'arp', s: '10.10.10.35', dst: '10.10.10.1', pps: 5, sz: 64, good: true }],
    tel: [{ h: 'pc-lea', f: ['10.10.20.90', 'tcp', 443], off: 'Léa : « Plus de réseau. »', on: 'Léa : « C\'est revenu, merci. »' }, { h: 'caisse1', f: ['10.10.20.90', 'tcp', 443], off: 'Le guichet : « La caisse 1 est tombée ! »', on: 'Le guichet : « La caisse 1, c\'est bon. »' }],
    cfg: { 'sw-acces01': `hostname sw-acces01\n${TZ}ip dhcp snooping vlan 10\nno ip dhcp snooping information option\nip dhcp snooping\n${acc(3, 'Caisse 1', 30)}${acc(4, 'Caisse 2', 30)}${acc(5, 'Lea', 10)}${acc(6, 'Hugo', 10)}${acc(14, 'Salle de reunion', 10)}${trk('Te1/1/1', 'Vers sw-dist01')}`, 'sw-dist01': `hostname sw-dist01\n${TZ}ip dhcp snooping vlan 10\nip dhcp snooping\n${acc(1, 'Vers rt-siege01, bureaux', 10)}${acc(2, 'Vers rt-siege01, caisses', 30)}${trk('Te1/1/1', 'Vers sw-acces01')}`,
      'rt-siege01': `${head('rt-siege01')}ip domain name aurora.local\ncrypto key generate rsa modulus 2048\nusername secours privilege 15 secret Coffre-Fort-27\naaa new-model\ntacacs server TAC01\n address ipv4 10.10.20.49\n key Tac-Aurora-27\naaa group server tacacs+ TACACS\n server name TAC01\naaa authentication login default local\naaa authentication login VTY group TACACS local\naaa authorization exec VTY group TACACS local\nip access-list extended COPP-GESTION\n permit tcp 10.10.20.0 0.0.0.255 any eq 22\n permit tcp any any eq tacacs\n permit udp any any eq bootps\n permit icmp any any\nipv6 access-list COPP-ND6\n permit icmp any any\nip access-list extended CAISSES-IN\n 10 permit ip 10.10.30.0 0.0.0.255 any\n 20 deny ip any any\nclass-map match-any GESTION\n match access-group name COPP-GESTION\n match access-group name COPP-ND6\n match protocol arp\npolicy-map COPP\n class GESTION\n  police rate 400 pps conform-action transmit exceed-action drop\n class class-default\n  police rate 100 pps conform-action drop exceed-action drop\ncontrol-plane\n service-policy input COPP\n${itf('Gi0/0/1', 'Bureaux', GW + ' ' + M24, [P + '10::1/64'], ' ip helper-address 10.10.20.67\n')}${itf('Gi0/0/3', 'Caisses', '10.10.30.1 ' + M24, [P + '30::1/64'], ' ip access-group CAISSES-IN in\n')}${itf('Gi0/0/2', 'Serveurs', '10.10.20.1 ' + M24, [P + '20::1/64'])}line vty 0 15\n login authentication VTY\n authorization exec VTY\n transport input ssh` } },
  objectives: [
    { t: 'Tâche 1 : Léa et Hugo reçoivent leur adresse de srv-dhcp01 et ouvrent le serveur des caisses ; aucun port descendant n\'est de confiance', c: (L, A) => ['pc-lea', 'pc-hugo'].every(h => { const l = A.lease(L, h); return l && l.from === 'srv-dhcp01' && A.ok(L, h, '10.10.20.90', 'tcp', 443); }) && !L.D['sw-dist01'].ifs['Te1/1/1'].snT && Object.entries(L.D['sw-acces01'].ifs).every(([n, i]) => !i.snT || n === 'Te1/1/1') && ['sw-acces01', 'sw-dist01'].every(w => X.snOn(L.D[w], 10)) },
    { t: 'Tâche 2 : Quentin entre en SSH par TACACS+, et class-default jette toujours', c: (L, A) => { const x = A.ssh(L, 'adm-ql01', '10.10.20.1', 'quentin', 'Velo-2027'), d = L.D['rt-siege01'], c = d.cp && d.pm[d.cp] && d.pm[d.cp].cl.find(z => z.n === 'class-default'); return x.ok && x.by && x.by.m === 'group' && !!c && !!c.act && (c.act.k === 'drop' || c.act.ca === 'drop') && A.loss(L, 'rt-siege01', 'Balayage') === 1; } },
    { t: 'Tâche 3 : sur les ports 5 et 6, une seconde machine est refusée sans couper le port', c: (L, A) => [['Gi1/0/5', 'pc-lea'], ['Gi1/0/6', 'pc-hugo']].every(([p, h]) => A.plug(L, 'V10', 'intrus', { ip: 'dhcp', v6: 'slaac' }, p, M => !M.D['sw-acces01'].ifs[p].err && M.D.intrus.ip == null && !M.c.h6.intrus.a.length && X.flow(M, h, '10.10.20.90', { pr: 'tcp', dp: 443, n: 0 }).ok)) },
    { t: 'Tâche 3, suite : fausse source IPv4 ou IPv6 et faux ARP y sont jetés, dès le commutateur', c: (L, A) => ['pc-lea', 'pc-hugo'].every(h => { const a = A.spoof(L, h, '10.10.10.250', '10.10.20.90'), b = A.spoof(L, h, P + '10::bad', P + '20::90'); return !a.ok && ['ipsg', 'dai'].includes(a.why) && !b.ok && b.why === 'sg' && A.ok(L, h, P + '20::90', 'tcp', 443); }) && ['pc-lea', 'pc-hugo'].every(h => A.what(L, M => { M.D[h].steal4 = X.ip2n(GW); }, M => !Object.values(M.c.steal4).length)) },
    { t: 'Tâche 4 : la seule passerelle IPv6 des bureaux est rt-siege01, et un port ajouté demain ne peut pas annoncer de routeur', c: (L, A) => ['pc-lea', 'pc-hugo'].every(h => { const g = A.h6(L, h).gw; return g.length === 1 && g[0].from === 'rt-siege01'; }) && A.what(L, M => { Object.assign(M.D['sw-acces01'].ifs['Gi1/0/9'], { vlan: 10, acc: true, shut: false }); }, M => A.plug(M, 'V10', 'intrus', { v6: 'slaac', ra: { pfx: 'fd66::', pref: 'high' } }, 'Gi1/0/9', N => N.c.h6['pc-lea'].gw.every(g => g.from !== 'intrus'))) },
    { t: 'Tâche 5 : les caisses ne se joignent plus, en IPv4 et en IPv6, gardent leur serveur, et aucune liste n\'est posée sur un port', c: (L, A) => [['caisse1', '10.10.30.22', P + '30::22', 'caisse2'], ['caisse2', '10.10.30.21', P + '30::21', 'caisse1']].every(([h, a, b, o]) => none(A, L, h, a, b, 'tcp', 445) && none(A, L, h, a, b) && !A.ok(L, h, X.txt(L.c.h6[o].ll), 'tcp', 445) && both(A, L, h, '10.10.20.90', P + '20::90', 'tcp', 443)) && ['sw-acces01', 'sw-dist01'].every(w => Object.values(L.D[w].ifs).every(i => !i.l2 || !(i.in4 || i.out4 || i.in6 || i.out6))) },
    { t: 'Tâche 6 : CAISSES-IN n\'est plus sur Gi0/0/3, le contrôle de source la remplace, et ses compteurs ont bougé dans les deux familles', c: (L, A) => { const i = L.D['rt-siege01'].ifs['Gi0/0/3']; return !i.in4 && !!i.rpf4 && !!i.rpf6 && [['10.10.55.5', '10.10.20.90'], [P + '55::5', P + '20::90']].every(([x, d]) => A.spoof(L, 'caisse1', x, d).why === 'urpf') && i.rc4[0] > 0 && i.rc6[0] > 0; } },
    { t: 'Contraintes générales : aucun port coupé, aucune route ajoutée, IPv6 des bureaux intact, tout est sauvegardé', c: (L, A) => ['sw-acces01', 'sw-dist01'].every(w => Object.values(L.D[w].ifs).every(i => !i.err && !i.shut)) && !L.D['rt-siege01'].routes.length && !!L.D['rt-siege01'].cp && A.ok(L, 'pc-lea', P + '20::90', 'tcp', 443) && A.saved(L, 'sw-acces01', 'sw-dist01', 'rt-siege01') },
  ],
  hints: ['Lis les six tâches avant de taper. L\'une alimente deux autres : sans liaison DHCP, source guard et ARP inspection couperaient les postes que tu viens de rétablir. Et deux tâches demandent la même chose dans les deux familles : ne ferme pas la moitié IPv6 par oubli.', 'Tâche 1 : suis la demande équipement par équipement ; sur chaque commutateur, quel port mène au serveur ? Tâche 2 : le serveur répond <b>depuis</b> quel port ? <code>show policy-map control-plane</code> montre où tombe sa réponse.', 'Tâche 4 : une politique de VLAN protège les ports à venir, mais elle s\'applique aussi au port montant. Tâche 5 : le trafic entre deux caisses reste dans le commutateur. Tâche 6 : un seul chemin de retour vers les caisses, donc le mode le plus sévère ; puis essaie depuis une caisse, avec une fausse source.', 'Trust sur Te1/1/1 (accès) et Gi1/0/1 (distribution), sans oublier que sw-dist01 ajoute son option 82 : <code>ip dhcp relay information trusted</code> sur le relais. <code>permit tcp any eq tacacs any</code> dans COPP-GESTION. Ports 5 et 6 : port-security en restrict, <code>ip verify source</code>, <code>ipv6 source-guard</code> ; ARP inspection sur le VLAN 10, trust vers le haut sur sw-acces01. RA guard et device-tracking sous <code>vlan configuration 10</code>, exceptions sur Te1/1/1. VACL sur sw-acces01. uRPF <code>rx</code> en IPv4 et IPv6.'],
  solution: { 'rt-siege01': `enable
show ip dhcp relay information trusted-sources
show policy-map control-plane
show ip access-lists
configure terminal
ip access-list extended COPP-GESTION
permit tcp host 10.10.20.49 eq tacacs any
exit
interface gi0/0/1
ip dhcp relay information trusted
interface gi0/0/3
no ip access-group CAISSES-IN in
ip verify unicast source reachable-via rx
ipv6 verify unicast source reachable-via rx
exit
no ip access-list extended CAISSES-IN
end
test aaa group TACACS quentin Velo-2027 legacy
write memory`, 'sw-dist01': `enable
show ip dhcp snooping
configure terminal
interface gi1/0/1
ip dhcp snooping trust
end
write memory`, 'sw-acces01': `enable
show ip dhcp snooping
configure terminal
interface te1/1/1
ip dhcp snooping trust
do show ip dhcp snooping binding
ip arp inspection trust
exit
ip arp inspection vlan 10
ipv6 nd raguard policy HOTES
device-role host
ipv6 nd raguard policy ROUTEUR
device-role router
device-tracking policy SUIVI
security-level guard
device-tracking policy MONTANT
trusted-port
ipv6 source-guard policy SOURCES
permit link-local
exit
interface te1/1/1
ipv6 nd raguard attach-policy ROUTEUR
device-tracking attach-policy MONTANT
vlan configuration 10
ipv6 nd raguard attach-policy HOTES
device-tracking attach-policy SUIVI
exit
interface range gi1/0/5 - 6
switchport port-security violation restrict
switchport port-security
ip verify source
ipv6 source-guard attach-policy SOURCES
exit
ip access-list extended PASSERELLE
permit ip any host 10.10.30.1
permit ip host 10.10.30.1 any
exit
ip access-list extended ENTRE-CAISSES
permit ip 10.10.30.0 0.0.0.255 10.10.30.0 0.0.0.255
exit
ipv6 access-list ND6
permit icmp any any nd-ns
permit icmp any any nd-na
exit
ipv6 access-list ENTRE-CAISSES6
deny ipv6 any host 2001:db8:a0:30::1
deny ipv6 host 2001:db8:a0:30::1 any
deny ipv6 any host fe80::1
deny ipv6 host fe80::1 any
permit ipv6 2001:db8:a0:30::/64 2001:db8:a0:30::/64
permit ipv6 fe80::/10 fe80::/10
exit
vlan access-map ISOLER 10
match ip address PASSERELLE
match ipv6 address ND6
vlan access-map ISOLER 20
match ip address ENTRE-CAISSES
match ipv6 address ENTRE-CAISSES6
action drop
vlan access-map ISOLER 30
action forward
exit
vlan filter ISOLER vlan-list 30
end
show ip verify source
show device-tracking database
show vlan access-map
write memory`, caisse1: `sudo nping --tcp -p 443 --source-ip 10.10.55.5 10.10.20.90
sudo nping --tcp -p 443 --source-ip 2001:db8:a0:55::5 2001:db8:a0:20::90
nc -zv 10.10.30.22 445`, 'adm-ql01': `ssh quentin@10.10.20.1
Velo-2027
show ip interface gi0/0/3 | include drops
exit` }, solOrder: ['rt-siege01', 'sw-dist01', 'sw-acces01', 'caisse1', 'adm-ql01'] });

G.LABS = LABS; X.LABS = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

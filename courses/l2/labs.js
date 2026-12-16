/* Uptime — cours L2 : les 8 missions. Toutes se résolvent entièrement au terminal IOS-XE (commutateurs
   Catalyst 9000 et routeur C8200). Les objectifs lisent l'état calculé par le simulateur : arbres recouvrants,
   ports bloqués ou err-disabled, agrégats LACP, baux DHCP, liaisons de snooping, joignabilité réelle.
   Les événements L.ev ne servent qu'aux preuves d'observation (ping). */
(function (G) {
'use strict';
const X = G.L2SW;
const A = X.api;
const safe = f => (L, a) => { try { return !!f(L, a); } catch (e) { return false; } };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const P = (L, d, i) => A.port(L, d, i);

// ================================================================ morceaux de configuration
const VL = list => list.map(([v, n]) => `vlan ${v}\n name ${n}`).join('\n');
const SIEGE_VL = VL([[10, 'UTILISATEURS'], [20, 'SERVEURS'], [30, 'INVITES'], [99, 'GESTION'], [999, 'NATIF']]);
const STADE_VL = VL([[40, 'BILLETTERIE'], [45, 'PRESSE'], [98, 'GESTION'], [999, 'NATIF']]);
const TRUNK = (ifs, desc, allowed = '10,20,30,99') => `interface ${ifs}\n description ${desc}\n switchport trunk native vlan 999\n switchport trunk allowed vlan ${allowed}\n switchport mode trunk\n switchport nonegotiate`;
const ACC = (ifn, v, desc) => `interface ${ifn}\n description ${desc}\n switchport access vlan ${v}\n switchport mode access\n spanning-tree portfast`;
const STP_PVST = (mode, c1, c2) => `spanning-tree mode ${mode}${c1 ? `\nspanning-tree vlan 10,30 priority ${c1}\nspanning-tree vlan 20,99 priority ${c2}` : ''}`;
// cœur 01 : passerelle de tous les VLAN du siège, relais DHCP vers srv-dhcp01
const COEUR01 = (stp, extra = '') => `hostname sw-coeur01
vtp domain AURORA
vtp mode transparent
${SIEGE_VL}
ip routing
${stp}
interface Vlan10
 description Passerelle UTILISATEURS
 ip address 10.10.10.1 255.255.255.0
 ip helper-address 10.10.20.47
 no shutdown
interface Vlan20
 description Passerelle SERVEURS
 ip address 10.10.20.1 255.255.255.0
 no shutdown
interface Vlan30
 description Passerelle INVITES
 ip address 10.10.30.1 255.255.255.0
 ip helper-address 10.10.20.47
 no shutdown
interface Vlan99
 description Gestion des equipements
 ip address 10.10.99.1 255.255.255.0
 no shutdown
${ACC('Gi1/0/20', 20, 'srv-dhcp01')}
${ACC('Gi1/0/21', 20, 'web01')}
${extra}`;
const COEUR02 = (stp, extra = '') => `hostname sw-coeur02
vtp domain AURORA
vtp mode transparent
${SIEGE_VL}
${stp}
interface Vlan99
 ip address 10.10.99.2 255.255.255.0
 no shutdown
ip default-gateway 10.10.99.1
${extra}`;
const ACCES = (n, ip, stp, extra = '') => `hostname sw-acces0${n}
vtp domain AURORA
vtp mode transparent
${SIEGE_VL}
${stp}
interface Vlan99
 ip address 10.10.99.1${n} 255.255.255.0
 no shutdown
ip default-gateway 10.10.99.1
${extra}`;
const CORE_LINK = (pre, desc) => TRUNK(pre, desc);
const UP1 = 'Te1/1/1', UP2 = 'Te1/1/2';
const SIEGE_LINKS = [['sw-acces01', 'Te1/1/1', 'sw-coeur01', 'Te1/1/1'], ['sw-acces01', 'Te1/1/2', 'sw-coeur02', 'Te1/1/1'], ['sw-acces02', 'Te1/1/1', 'sw-coeur01', 'Te1/1/2'], ['sw-acces02', 'Te1/1/2', 'sw-coeur02', 'Te1/1/2']];
const trunkOk = (L, d, i, allowed) => { const p = P(L, d, i); return !!p && p.mode === 'trunk' && p.nonego && p.native === 999 && eq(p.allowed, allowed) && A.oper(L, d, i) === 'trunk'; };
const leaseOk = (L, h) => { const l = A.lease(L, h); return !!l && !l.rogue; };
const isRoot = (L, dn, v) => A.rootOf(L, dn, v) === dn;
const edge = (L, dn, ifn, v) => { const s = A.role(L, dn, ifn, v); return !!s && s.edge && s.sts === 'FWD'; };
const range = (pre, a, b) => Array.from({ length: b - a + 1 }, (_, k) => pre + (a + k));

G.LABS = [
// =================================================================== 1
{
  id: 'l2-1', n: 1, title: 'Premiers VLAN au premier étage', level: 'Fondation', mins: 25,
  brief: `<p>Le nouveau commutateur d'accès <b>sw-acces01</b> (Catalyst 9200L, 48 ports) vient d'être posé au premier étage. Il sort du carton : un seul VLAN, VTP en mode serveur, ports en <code>dynamic auto</code>. Le cœur <b>sw-coeur01</b>, lui, est prêt : passerelles des VLAN, relais DHCP vers <code>srv-dhcp01</code> et trunk <code>Te1/1/1</code> déjà configuré.</p>
<p>Ton travail sur <b>sw-acces01</b> :</p>
<ul><li>VTP en <b>transparent</b> dans le domaine <code>AURORA</code> (aucune base VLAN ne doit pouvoir l'écraser) ;</li>
<li>les VLAN du plan d'Aurora : <code>10 UTILISATEURS</code>, <code>20 SERVEURS</code>, <code>30 INVITES</code>, <code>99 GESTION</code>, <code>999 NATIF</code> ;</li>
<li><code>Gi1/0/2</code> (adm-ql01) et <code>Gi1/0/3</code> (pc-accueil) en accès VLAN 10, <code>Gi1/0/12</code> (borne Wi-Fi invités) en accès VLAN 30 ;</li>
<li>le trunk montant <code>Te1/1/1</code> aligné sur le cœur : 802.1Q forcé, sans DTP, VLAN natif 999, seulement les VLAN 10, 20, 30 et 99 ;</li>
<li>l'administration : SVI <code>Vlan99</code> en <code>10.10.99.11/24</code>, passerelle <code>10.10.99.1</code>.</li></ul>
<p>Prouve le résultat depuis le cœur (ping vers le poste de Quentin et vers le commutateur), puis enregistre la configuration.</p>`,
  routers: { 'sw-acces01': {}, 'sw-coeur01': {} }, firstWindow: 't:sw-acces01', vlan: 10,
  net: {
    devs: ['sw-acces01', 'sw-coeur01', 'adm-ql01', 'pc-accueil', 'ap-hall01', 'srv-dhcp01'],
    links: [['sw-acces01', 'Te1/1/1', 'sw-coeur01', 'Te1/1/1'], ['sw-acces01', 'Gi1/0/2', 'adm-ql01', 'eth0'], ['sw-acces01', 'Gi1/0/3', 'pc-accueil', 'eth0'], ['sw-acces01', 'Gi1/0/12', 'ap-hall01', 'eth0'], ['sw-coeur01', 'Gi1/0/20', 'srv-dhcp01', 'eth0']],
    cfg: { 'sw-coeur01': COEUR01(STP_PVST('rapid-pvst'), TRUNK('Te1/1/1', 'sw-acces01 Te1/1/1')), 'sw-acces01': 'hostname sw-acces01' },
  },
  pos: { 'sw-coeur01': [380, 70], 'sw-acces01': [380, 190], 'srv-dhcp01': [630, 70], 'adm-ql01': [150, 268], 'pc-accueil': [380, 268], 'ap-hall01': [610, 268] },
  objectives: [
    { t: 'sw-acces01 est en VTP transparent dans le domaine AURORA', c: safe(L => A.D(L, 'sw-acces01').vtp.mode === 'transparent' && A.D(L, 'sw-acces01').vtp.domain === 'AURORA') },
    { t: 'Les VLAN 10 UTILISATEURS, 20 SERVEURS, 30 INVITES, 99 GESTION et 999 NATIF existent sur sw-acces01', c: safe(L => [[10, 'UTILISATEURS'], [20, 'SERVEURS'], [30, 'INVITES'], [99, 'GESTION'], [999, 'NATIF']].every(([v, n]) => (A.vlan(L, 'sw-acces01', v) || {}).name === n)) },
    { t: 'Gi1/0/2 et Gi1/0/3 en accès statique VLAN 10, Gi1/0/12 en accès statique VLAN 30', c: safe(L => ['Gi1/0/2', 'Gi1/0/3'].every(i => P(L, 'sw-acces01', i).mode === 'access' && P(L, 'sw-acces01', i).acc === 10) && P(L, 'sw-acces01', 'Gi1/0/12').mode === 'access' && P(L, 'sw-acces01', 'Gi1/0/12').acc === 30) },
    { t: 'Te1/1/1 : trunk 802.1Q forcé sans DTP, natif 999, VLAN 10, 20, 30 et 99 uniquement', c: safe(L => trunkOk(L, 'sw-acces01', 'Te1/1/1', [10, 20, 30, 99]) && !A.inc(L, 'sw-acces01', 'Te1/1/1')) },
    { t: 'adm-ql01 et ap-hall01 obtiennent un bail de srv-dhcp01, et sw-coeur01 joint adm-ql01 (ping)', c: safe(L => leaseOk(L, 'adm-ql01') && leaseOk(L, 'ap-hall01') && A.lease(L, 'adm-ql01').ip === '10.10.10.21' && A.pinged(L, 'sw-coeur01', '10.10.10.21') && A.ping(L, 'sw-coeur01', '10.10.10.21')) },
    { t: 'sw-acces01 est administrable : Vlan99 10.10.99.11/24, passerelle 10.10.99.1, joint depuis sw-coeur01 (ping)', c: safe(L => A.svi(L, 'sw-acces01', 99) && A.D(L, 'sw-acces01').dgw === A.ip2n('10.10.99.1') && A.pinged(L, 'sw-coeur01', '10.10.99.11') && A.ping(L, 'sw-coeur01', '10.10.99.11')) },
    { t: 'La configuration de sw-acces01 est enregistrée (startup-config)', c: safe(L => A.saved(L, 'sw-acces01') && A.D(L, 'sw-acces01').vtp.mode === 'transparent') },
  ],
  hints: [
    'Commence par <code>enable</code> puis <code>configure terminal</code>. <code>vtp mode transparent</code> d\'abord : en mode serveur, chaque VLAN créé incrémente la révision et pourrait un jour écraser les voisins.',
    'Un VLAN se crée avec <code>vlan 10</code> puis <code>name UTILISATEURS</code>. Un port d\'accès : <code>interface g1/0/2</code>, <code>switchport mode access</code>, <code>switchport access vlan 10</code>. <code>interface range g1/0/2 - 3</code> évite de répéter.',
    'Sur <code>te1/1/1</code> : <code>switchport mode trunk</code>, <code>switchport nonegotiate</code>, <code>switchport trunk native vlan 999</code>, <code>switchport trunk allowed vlan 10,20,30,99</code>. Compare avec <code>show interfaces trunk</code> des deux côtés.',
    'Gestion : <code>interface vlan 99</code>, <code>ip address 10.10.99.11 255.255.255.0</code>, <code>no shutdown</code>, puis <code>ip default-gateway 10.10.99.1</code>. Sur sw-coeur01 : <code>ping 10.10.10.21</code> et <code>ping 10.10.99.11</code>. Termine par <code>write memory</code>.',
  ],
  solution: {
    'sw-acces01': `enable
configure terminal
vtp domain AURORA
vtp mode transparent
vlan 10
 name UTILISATEURS
vlan 20
 name SERVEURS
vlan 30
 name INVITES
vlan 99
 name GESTION
vlan 999
 name NATIF
exit
interface range g1/0/2 - 3
 description Postes accueil et admin
 switchport mode access
 switchport access vlan 10
interface g1/0/12
 description Borne Wi-Fi invites
 switchport mode access
 switchport access vlan 30
interface te1/1/1
 description Uplink sw-coeur01 Te1/1/1
 switchport mode trunk
 switchport nonegotiate
 switchport trunk native vlan 999
 switchport trunk allowed vlan 10,20,30,99
interface vlan 99
 ip address 10.10.99.11 255.255.255.0
 no shutdown
exit
ip default-gateway 10.10.99.1
end
show vlan brief
show interfaces trunk
write memory`,
    'sw-coeur01': 'enable\nshow interfaces trunk\nshow cdp neighbors\nping 10.10.10.21\nping 10.10.99.11',
  },
  solOrder: ['sw-acces01', 'sw-coeur01'],
},
// =================================================================== 2
{
  id: 'l2-2', n: 2, title: 'Le trunk du deuxième étage', level: 'Fondation', mins: 25,
  brief: `<p>Ticket de Léa : « Au deuxième étage, la compta n'a plus de réseau depuis le remplacement du commutateur, et la borne Wi-Fi invités clignote orange. » Le remplaçant <b>sw-acces02</b> a été préconfiguré par Ondalis… à moitié.</p>
<p>Le lien <code>Te1/1/1</code> (sw-acces02) ↔ <code>Te1/1/2</code> (sw-coeur01) doit devenir un trunk propre, identique à celui du premier étage : 802.1Q <b>forcé des deux côtés</b>, <b>sans DTP</b>, VLAN natif <code>999</code>, et seulement les VLAN <code>10, 20, 30, 99</code>. La borne <code>ap-etage2</code> est sur <code>Gi1/0/12</code>, dans le VLAN 30.</p>
<p>Diagnostique d'abord (<code>show interfaces trunk</code>, <code>show interfaces te1/1/1 switchport</code>, <code>show vlan brief</code>, <code>show logging</code>), corrige ensuite. Enregistre les deux configurations.</p>`,
  routers: { 'sw-acces02': {}, 'sw-coeur01': {} }, firstWindow: 't:sw-acces02', vlan: 10,
  net: {
    devs: ['sw-acces02', 'sw-coeur01', 'pc-compta01', 'ap-etage2', 'srv-dhcp01'],
    links: [['sw-acces02', 'Te1/1/1', 'sw-coeur01', 'Te1/1/2'], ['sw-acces02', 'Gi1/0/2', 'pc-compta01', 'eth0'], ['sw-acces02', 'Gi1/0/12', 'ap-etage2', 'eth0'], ['sw-coeur01', 'Gi1/0/20', 'srv-dhcp01', 'eth0']],
    cfg: {
      'sw-coeur01': COEUR01(STP_PVST('rapid-pvst'), `interface Te1/1/2\n description sw-acces02 Te1/1/1\n switchport trunk native vlan 999\n switchport trunk allowed vlan 10\n switchport mode dynamic auto`),
      'sw-acces02': `hostname sw-acces02\nvtp domain AURORA\nvtp mode transparent\n${VL([[10, 'UTILISATEURS'], [20, 'SERVEURS'], [30, 'INVITES'], [99, 'GESTION'], [999, 'NATIF']])}\n${ACC('Gi1/0/2', 10, 'pc-compta01')}\n${ACC('Gi1/0/12', 30, 'ap-etage2')}\nno vlan 30\ninterface Te1/1/1\n description Uplink sw-coeur01`,
    },
  },
  pos: { 'sw-coeur01': [380, 70], 'sw-acces02': [380, 190], 'srv-dhcp01': [630, 70], 'pc-compta01': [210, 268], 'ap-etage2': [560, 268] },
  objectives: [
    { t: 'Te1/1/1 ↔ Te1/1/2 : trunk opérationnel, forcé des deux côtés, sans DTP', c: safe(L => A.oper(L, 'sw-acces02', 'Te1/1/1') === 'trunk' && ['sw-acces02|Te1/1/1', 'sw-coeur01|Te1/1/2'].every(k => { const [d, i] = k.split('|'); return P(L, d, i).mode === 'trunk' && P(L, d, i).nonego; })) },
    { t: 'VLAN natif 999 des deux côtés : plus aucune incohérence de VLAN natif', c: safe(L => P(L, 'sw-acces02', 'Te1/1/1').native === 999 && P(L, 'sw-coeur01', 'Te1/1/2').native === 999 && A.native(L) === 0) },
    { t: 'Seuls les VLAN 10, 20, 30 et 99 sont autorisés, et ils traversent le trunk dans les deux sens', c: safe(L => eq(P(L, 'sw-acces02', 'Te1/1/1').allowed, [10, 20, 30, 99]) && eq(P(L, 'sw-coeur01', 'Te1/1/2').allowed, [10, 20, 30, 99]) && [10, 20, 30, 99].every(v => A.fwd(L, 'sw-acces02', 'Te1/1/1', v) && A.fwd(L, 'sw-coeur01', 'Te1/1/2', v))) },
    { t: 'Le VLAN 30 INVITES existe à nouveau sur sw-acces02 et Gi1/0/12 y est active', c: safe(L => (A.vlan(L, 'sw-acces02', 30) || {}).name === 'INVITES' && X.ifState(L, 'sw-acces02', 'Gi1/0/12')[0] === 'connected' && P(L, 'sw-acces02', 'Gi1/0/12').acc === 30) },
    { t: 'pc-compta01 et ap-etage2 ont leur bail, et sw-coeur01 les joint (ping)', c: safe(L => leaseOk(L, 'pc-compta01') && leaseOk(L, 'ap-etage2') && A.pinged(L, 'sw-coeur01', '10.10.10.41') && A.pinged(L, 'sw-coeur01', '10.10.30.6') && A.ping(L, 'sw-coeur01', '10.10.30.6')) },
    { t: 'Configurations enregistrées sur sw-acces02 et sw-coeur01', c: safe(L => A.saved(L, 'sw-acces02') && A.saved(L, 'sw-coeur01') && P(L, 'sw-coeur01', 'Te1/1/2').mode === 'trunk') },
  ],
  hints: [
    '<code>show interfaces te1/1/1 switchport</code> : « Administrative Mode: dynamic auto » des deux côtés. Deux ports <code>auto</code> attendent chacun que l\'autre propose : le lien reste en accès.',
    'Force le trunk des deux côtés (<code>switchport mode trunk</code> puis <code>switchport nonegotiate</code>). Dès qu\'il monte, <code>show logging</code> montre <code>%CDP-4-NATIVE_VLAN_MISMATCH</code> : aligne <code>switchport trunk native vlan 999</code>.',
    'Sur sw-coeur01, la liste <code>allowed</code> ne contient que 10 : quelqu\'un a tapé <code>allowed vlan 20</code> sans <code>add</code>. Utilise <code>switchport trunk allowed vlan add 20,30,99</code> (ou la liste complète).',
    '<code>show vlan brief</code> sur sw-acces02 : le VLAN 30 a disparu, Gi1/0/12 est « inactive ». Recrée-le (<code>vlan 30</code>, <code>name INVITES</code>). Vérifie avec <code>ping 10.10.10.41</code> et <code>ping 10.10.30.6</code> depuis le cœur, puis <code>write memory</code> partout.',
  ],
  solution: {
    'sw-acces02': `enable
show interfaces te1/1/1 switchport
show vlan brief
configure terminal
interface te1/1/1
 switchport mode trunk
 switchport nonegotiate
 switchport trunk native vlan 999
 switchport trunk allowed vlan 10,20,30,99
exit
vlan 30
 name INVITES
end
show interfaces trunk
write memory`,
    'sw-coeur01': `enable
show interfaces trunk
configure terminal
interface te1/1/2
 switchport mode trunk
 switchport nonegotiate
 switchport trunk allowed vlan add 20,30,99
end
show interfaces te1/1/2 trunk
ping 10.10.10.41
ping 10.10.30.6
copy running-config startup-config
startup-config`,
  },
  solOrder: ['sw-acces02', 'sw-coeur01'],
},
// =================================================================== 3
{
  id: 'l2-3', n: 3, title: 'Router entre les VLAN de la boutique', level: 'Intermédiaire', mins: 30,
  brief: `<p>La boutique du stade rouvre samedi. Le petit commutateur <b>sw-boutique</b> (Catalyst 9200CX) porte trois VLAN : <code>50 CAISSES</code>, <code>55 VIDEO</code> (caméras) et <code>98 GESTION</code>. Il n'y a pas de commutateur de niveau 3 ici : c'est le routeur <b>rt-boutique</b> (C8200) qui route entre les VLAN, en <b>router-on-a-stick</b> sur <code>Gi0/0/1</code>.</p>
<ul><li>Côté commutateur : <code>Gi1/1/1</code> vers le routeur en trunk forcé, natif 999, VLAN 50, 55 et 98 seulement ;</li>
<li>côté routeur : une sous-interface par VLAN, passerelles <code>10.50.0.1/24</code>, <code>10.55.0.1/24</code>, <code>10.98.0.1/24</code> (Ondalis en a commencé une… avec une faute de frappe) ;</li>
<li>les caisses sont en DHCP : pool <code>CAISSES</code> sur le routeur, les dix premières adresses réservées, DNS <code>10.10.20.53</code>, domaine <code>aurora.local</code> ;</li>
<li>sw-boutique s'administre en <code>10.98.0.2/24</code>.</li></ul>
<p>Prouve que les caisses voient la caméra de l'entrée (adresse fixe <code>10.55.0.20</code>) à travers le routeur.</p>`,
  routers: { 'rt-boutique': {}, 'sw-boutique': {} }, firstWindow: 't:rt-boutique', vlan: 50,
  net: {
    devs: ['rt-boutique', 'sw-boutique', 'caisse01', 'caisse02', 'cam-entree'],
    links: [['rt-boutique', 'Gi0/0/1', 'sw-boutique', 'Gi1/1/1'], ['sw-boutique', 'Gi1/0/1', 'caisse01', 'eth0'], ['sw-boutique', 'Gi1/0/2', 'caisse02', 'eth0'], ['sw-boutique', 'Gi1/0/8', 'cam-entree', 'eth0']],
    cfg: {
      'sw-boutique': `hostname sw-boutique\nvtp domain AURORA\nvtp mode transparent\n${VL([[50, 'CAISSES'], [55, 'VIDEO'], [98, 'GESTION'], [999, 'NATIF']])}\n${ACC('Gi1/0/1', 50, 'caisse01')}\n${ACC('Gi1/0/2', 50, 'caisse02')}\n${ACC('Gi1/0/8', 55, 'cam-entree')}\ninterface Gi1/1/1\n description rt-boutique Gi0/0/1`,
      'rt-boutique': 'hostname rt-boutique\ninterface Gi0/0/0\n description Lien operateur\n ip address 192.0.2.34 255.255.255.252\n no shutdown\ninterface Gi0/0/1\n description sw-boutique Gi1/1/1\n no shutdown\ninterface Gi0/0/1.50\n description CAISSES\n encapsulation dot1Q 5\n ip address 10.50.0.1 255.255.255.0\nip route 0.0.0.0 0.0.0.0 192.0.2.33',
    },
  },
  pos: { 'rt-boutique': [380, 60], 'sw-boutique': [380, 175], 'caisse01': [170, 268], 'caisse02': [380, 268], 'cam-entree': [600, 268] },
  objectives: [
    { t: 'Gi1/1/1 de sw-boutique : trunk forcé vers le routeur, natif 999, VLAN 50, 55 et 98 seulement', c: safe(L => { const p = P(L, 'sw-boutique', 'Gi1/1/1'); return p.mode === 'trunk' && p.native === 999 && eq(p.allowed, [50, 55, 98]) && A.oper(L, 'sw-boutique', 'Gi1/1/1') === 'trunk'; }) },
    { t: 'Sous-interfaces Gi0/0/1.50, .55 et .98 actives, bonne étiquette 802.1Q et passerelles .1', c: safe(L => [[50, '10.50.0.1'], [55, '10.55.0.1'], [98, '10.98.0.1']].every(([v, ip]) => { const i = A.D(L, 'rt-boutique').ifs['Gi0/0/1.' + v]; return !!i && i.encap && i.encap.v === v && !i.encap.native && i.ip === A.ip2n(ip) && !i.shut && A.carried(L, 'sw-boutique', 'Gi1/1/1').includes(v); })) },
    { t: 'Pool DHCP CAISSES (10.50.0.0/24, passerelle 10.50.0.1, .1 à .10 exclues) : caisse01 et caisse02 ont un bail', c: safe(L => { const r = A.D(L, 'rt-boutique'); const p = r.pools.CAISSES; const ex = r.excl.some(([a, b]) => a <= A.ip2n('10.50.0.1') && b >= A.ip2n('10.50.0.10')); return !!p && p.net === A.ip2n('10.50.0.0') && p.dr[0] === A.ip2n('10.50.0.1') && ex && ['caisse01', 'caisse02'].every(h => { const l = A.lease(L, h); return l && l.srv === 'rt-boutique' && A.ip2n(l.ip) > A.ip2n('10.50.0.10'); }); }) },
    { t: 'Routage inter-VLAN : caisse01 et la caméra cam-entree se joignent dans les deux sens', c: safe(L => A.reach(L, 'caisse01', 'cam-entree') && A.reach(L, 'caisse02', 'cam-entree')) },
    { t: 'sw-boutique administrable en 10.98.0.2/24 (passerelle 10.98.0.1), joint depuis rt-boutique (ping)', c: safe(L => A.svi(L, 'sw-boutique', 98) && A.D(L, 'sw-boutique').dgw === A.ip2n('10.98.0.1') && A.pinged(L, 'rt-boutique', '10.98.0.2') && A.ping(L, 'rt-boutique', '10.98.0.2')) },
    { t: 'Configurations enregistrées sur rt-boutique et sw-boutique', c: safe(L => A.saved(L, 'rt-boutique') && A.saved(L, 'sw-boutique') && !!A.D(L, 'rt-boutique').pools.CAISSES) },
  ],
  hints: [
    'Un routeur ne parle pas DTP : côté commutateur, seul <code>switchport mode trunk</code> fonctionne (<code>dynamic auto</code> resterait en accès). <code>show interfaces trunk</code> doit lister <code>Gi1/1/1</code>.',
    '<code>show running-config interface g0/0/1.50</code> : l\'étiquette est 5, pas 50. Sous la sous-interface : <code>encapsulation dot1Q 50</code>, puis vérifie que l\'adresse <code>10.50.0.1</code> est toujours là.',
    'Crée <code>interface g0/0/1.55</code> et <code>interface g0/0/1.98</code> sur le même modèle. Côté DHCP : <code>ip dhcp excluded-address 10.50.0.1 10.50.0.10</code>, puis <code>ip dhcp pool CAISSES</code> avec <code>network</code>, <code>default-router</code>, <code>dns-server</code>, <code>domain-name</code>.',
    'Sur sw-boutique : <code>interface vlan 98</code>, <code>ip address 10.98.0.2 255.255.255.0</code>, <code>no shutdown</code>, <code>ip default-gateway 10.98.0.1</code>. Vérifie <code>show ip dhcp binding</code> et <code>ping 10.98.0.2</code> sur le routeur.',
  ],
  solution: {
    'sw-boutique': `enable
configure terminal
interface g1/1/1
 switchport mode trunk
 switchport nonegotiate
 switchport trunk native vlan 999
 switchport trunk allowed vlan 50,55,98
interface vlan 98
 ip address 10.98.0.2 255.255.255.0
 no shutdown
exit
ip default-gateway 10.98.0.1
end
write memory`,
    'rt-boutique': `enable
show running-config interface g0/0/1.50
configure terminal
interface g0/0/1.50
 encapsulation dot1Q 50
 ip address 10.50.0.1 255.255.255.0
interface g0/0/1.55
 description VIDEO
 encapsulation dot1Q 55
 ip address 10.55.0.1 255.255.255.0
interface g0/0/1.98
 description GESTION
 encapsulation dot1Q 98
 ip address 10.98.0.1 255.255.255.0
exit
ip dhcp excluded-address 10.50.0.1 10.50.0.10
ip dhcp pool CAISSES
 network 10.50.0.0 255.255.255.0
 default-router 10.50.0.1
 dns-server 10.10.20.53
 domain-name aurora.local
end
show ip interface brief
show ip dhcp binding
ping 10.98.0.2
ping 10.55.0.20
write memory`,
  },
  solOrder: ['sw-boutique', 'rt-boutique'],
},
// =================================================================== 4
{
  id: 'l2-4', n: 4, title: 'Qui est la racine ?', level: 'Intermédiaire', mins: 35,
  brief: `<p>Quentin a remarqué que le trafic entre les deux cœurs passe… par un commutateur d'accès. <code>show spanning-tree</code> le confirme : les quatre commutateurs du siège tournent encore en <b>PVST+ 802.1D</b> avec les priorités d'usine, et c'est <b>sw-acces01</b>, le plus vieux (plus petite adresse MAC), qui a gagné l'élection de la racine dans tous les VLAN.</p>
<p>Le design validé par Karim :</p>
<ul><li><b>Rapid PVST+</b> partout (convergence en moins d'une seconde au lieu de 30 à 50) ;</li>
<li><b>sw-coeur01</b> racine des VLAN 10 et 30, <b>sw-coeur02</b> racine des VLAN 20 et 99, chacun racine de secours des VLAN de l'autre (partage de charge sur les deux liens montants) ;</li>
<li>sur les deux commutateurs d'accès, <b>PortFast et BPDU Guard par défaut</b> : les ports des postes passent en transmission immédiatement, et refusent toute BPDU.</li></ul>
<p>Vérifie le résultat port par port sur sw-acces01 : pour le VLAN 10, le lien vers sw-coeur01 doit être le port racine ; pour le VLAN 20, l'inverse.</p>`,
  routers: { 'sw-coeur01': {}, 'sw-coeur02': {}, 'sw-acces01': {}, 'sw-acces02': {} }, firstWindow: 't:sw-acces01', vlan: 10,
  net: {
    devs: ['sw-coeur01', 'sw-coeur02', 'sw-acces01', 'sw-acces02', 'adm-ql01', 'pc-compta01', 'srv-dhcp01', 'web01'],
    links: [...SIEGE_LINKS, ['sw-coeur01', 'Te1/1/7', 'sw-coeur02', 'Te1/1/7'], ['sw-acces01', 'Gi1/0/2', 'adm-ql01', 'eth0'], ['sw-acces02', 'Gi1/0/2', 'pc-compta01', 'eth0'], ['sw-coeur01', 'Gi1/0/20', 'srv-dhcp01', 'eth0'], ['sw-coeur01', 'Gi1/0/21', 'web01', 'eth0']],
    cfg: {
      'sw-coeur01': COEUR01(STP_PVST('pvst'), [TRUNK('Te1/1/1', 'sw-acces01'), TRUNK('Te1/1/2', 'sw-acces02'), TRUNK('Te1/1/7', 'sw-coeur02')].join('\n')),
      'sw-coeur02': COEUR02(STP_PVST('pvst'), [TRUNK('Te1/1/1', 'sw-acces01'), TRUNK('Te1/1/2', 'sw-acces02'), TRUNK('Te1/1/7', 'sw-coeur01')].join('\n')),
      'sw-acces01': ACCES(1, '', STP_PVST('pvst'), [TRUNK('Te1/1/1', 'sw-coeur01'), TRUNK('Te1/1/2', 'sw-coeur02'), 'interface Gi1/0/2\n description adm-ql01\n switchport access vlan 10\n switchport mode access'].join('\n')),
      'sw-acces02': ACCES(2, '', STP_PVST('pvst'), [TRUNK('Te1/1/1', 'sw-coeur01'), TRUNK('Te1/1/2', 'sw-coeur02'), 'interface Gi1/0/2\n description pc-compta01\n switchport access vlan 10\n switchport mode access'].join('\n')),
    },
  },
  pos: { 'sw-coeur01': [230, 70], 'sw-coeur02': [530, 70], 'sw-acces01': [230, 205], 'sw-acces02': [530, 205], 'srv-dhcp01': [60, 40], 'web01': [60, 120], 'adm-ql01': [100, 270], 'pc-compta01': [680, 270] },
  objectives: [
    { t: 'Les quatre commutateurs tournent en Rapid PVST+', c: safe(L => ['sw-coeur01', 'sw-coeur02', 'sw-acces01', 'sw-acces02'].every(d => A.D(L, d).stp.mode === 'rapid-pvst')) },
    { t: 'sw-coeur01 est la racine des VLAN 10 et 30, sw-coeur02 celle des VLAN 20 et 99', c: safe(L => [10, 30].every(v => isRoot(L, 'sw-coeur01', v) && A.rootOf(L, 'sw-acces02', v) === 'sw-coeur01') && [20, 99].every(v => isRoot(L, 'sw-coeur02', v) && A.rootOf(L, 'sw-acces01', v) === 'sw-coeur02')) },
    { t: 'Racines de secours croisées : priorité 28672 sur l\'autre cœur, 24576 sur le cœur principal', c: safe(L => { const p1 = A.D(L, 'sw-coeur01').stp.prio, p2 = A.D(L, 'sw-coeur02').stp.prio; return p1[10] === 24576 && p1[30] === 24576 && p1[20] === 28672 && p1[99] === 28672 && p2[20] === 24576 && p2[99] === 24576 && p2[10] === 28672 && p2[30] === 28672; }) },
    { t: 'sw-acces01 : VLAN 10 par Te1/1/1 (Root) avec Te1/1/2 en Altn BLK, VLAN 20 l\'inverse', c: safe(L => { const r = (i, v) => A.role(L, 'sw-acces01', i, v) || {}; return r('Te1/1/1', 10).role === 'Root' && r('Te1/1/2', 10).role === 'Altn' && r('Te1/1/2', 10).sts === 'BLK' && r('Te1/1/2', 20).role === 'Root' && r('Te1/1/1', 20).role === 'Altn'; }) },
    { t: 'PortFast et BPDU Guard par défaut sur sw-acces01 et sw-acces02 : les ports des postes sont Edge', c: safe(L => ['sw-acces01', 'sw-acces02'].every(d => A.D(L, d).stp.pfDef && A.D(L, d).stp.bgDef) && edge(L, 'sw-acces01', 'Gi1/0/2', 10) && edge(L, 'sw-acces02', 'Gi1/0/2', 10)) },
    { t: 'adm-ql01 et pc-compta01 joignent toujours web01', c: safe(L => A.reach(L, 'adm-ql01', 'web01') && A.reach(L, 'pc-compta01', 'web01')) },
  ],
  hints: [
    '<code>show spanning-tree root</code> sur n\'importe quel commutateur : la racine a l\'adresse <code>70d3.79e2.1500</code>, c\'est sw-acces01. À priorité égale (32768 + VLAN), la plus petite MAC gagne.',
    'Passe d\'abord chaque commutateur en <code>spanning-tree mode rapid-pvst</code>, sinon chaque changement de racine coûte 30 secondes de LIS/LRN en 802.1D.',
    'Sur sw-coeur01 : <code>spanning-tree vlan 10,30 root primary</code> et <code>spanning-tree vlan 20,99 root secondary</code>. Sur sw-coeur02 : l\'inverse. La macro écrit une priorité fixe (24576 ou 28672) dans la configuration.',
    'Sur les accès : <code>spanning-tree portfast default</code> puis <code>spanning-tree portfast bpduguard default</code>. Vérifie avec <code>show spanning-tree vlan 10</code> et <code>show spanning-tree vlan 20</code> sur sw-acces01.',
  ],
  solution: {
    'sw-coeur01': 'enable\nconfigure terminal\nspanning-tree mode rapid-pvst\nspanning-tree vlan 10,30 root primary\nspanning-tree vlan 20,99 root secondary\nend\nshow spanning-tree summary\nwrite memory',
    'sw-coeur02': 'enable\nconfigure terminal\nspanning-tree mode rapid-pvst\nspanning-tree vlan 20,99 root primary\nspanning-tree vlan 10,30 root secondary\nend\nshow spanning-tree root\nwrite memory',
    'sw-acces01': 'enable\nshow spanning-tree root\nconfigure terminal\nspanning-tree mode rapid-pvst\nspanning-tree portfast default\nspanning-tree portfast bpduguard default\nend\nshow spanning-tree vlan 10\nshow spanning-tree vlan 20\nwrite memory',
    'sw-acces02': 'enable\nconfigure terminal\nspanning-tree mode rapid-pvst\nspanning-tree portfast default\nspanning-tree portfast bpduguard default\nend\nshow spanning-tree blockedports\nwrite memory',
  },
  solOrder: ['sw-coeur01', 'sw-coeur02', 'sw-acces01', 'sw-acces02'],
},
// =================================================================== 5
{
  id: 'l2-5', n: 5, title: 'Tempête au deuxième étage', level: 'Intermédiaire', mins: 30,
  brief: `<p>Mardi, 10 h 05. Hugo appelle du Service Desk : « Tout le deuxième étage est figé, même le téléphone de la compta. » La supervision montre le processeur de <b>sw-acces02</b> à 99 % et des millions de trames de diffusion par seconde dans le VLAN 10.</p>
<p>Dans la salle de réunion B, quelqu'un a branché un petit commutateur de bureau non administrable… avec <b>deux câbles</b> vers les prises murales <code>Gi1/0/20</code> et <code>Gi1/0/21</code>. D'habitude, le spanning tree aurait bloqué l'un des deux. Sauf qu'Ondalis avait posé <code>spanning-tree bpdufilter enable</code> sur les ports <code>Gi1/0/13</code> à <code>Gi1/0/24</code> « pour faire taire des logs ».</p>
<p>Arrête la tempête et rends ce genre d'incident impossible :</p>
<ul><li>plus aucun <b>BPDU Filter</b> sur les ports d'accès, <b>BPDU Guard</b> sur tous les ports PortFast ;</li>
<li><b>storm control</b> broadcast à 1 % (action trap) sur les ports d'accès <code>Gi1/0/1</code> à <code>Gi1/0/24</code> ;</li>
<li>le port en trop (<code>Gi1/0/21</code>) éteint en attendant que Hugo retire le câble, <code>Gi1/0/20</code> remis en service pour le PC de la salle ;</li>
<li>réactivation automatique des ports coupés par BPDU Guard après 10 minutes.</li></ul>`,
  routers: { 'sw-acces02': {}, 'sw-coeur01': {} }, firstWindow: 't:sw-acces02', vlan: 10,
  net: {
    devs: ['sw-acces02', 'sw-coeur01', 'sw-coeur02', 'mini-sw', 'pc-compta01', 'pc-salleb', 'srv-dhcp01'],
    links: [['sw-acces02', 'Te1/1/1', 'sw-coeur01', 'Te1/1/2'], ['sw-acces02', 'Te1/1/2', 'sw-coeur02', 'Te1/1/2'], ['sw-coeur01', 'Te1/1/7', 'sw-coeur02', 'Te1/1/7'], ['sw-acces02', 'Gi1/0/2', 'pc-compta01', 'eth0'], ['sw-acces02', 'Gi1/0/20', 'mini-sw', 'p1'], ['sw-acces02', 'Gi1/0/21', 'mini-sw', 'p2'], ['mini-sw', 'p3', 'pc-salleb', 'eth0'], ['sw-coeur01', 'Gi1/0/20', 'srv-dhcp01', 'eth0']],
    cfg: {
      'sw-coeur01': COEUR01(STP_PVST('rapid-pvst', 24576, 28672), [TRUNK('Te1/1/2', 'sw-acces02'), TRUNK('Te1/1/7', 'sw-coeur02')].join('\n')),
      'sw-coeur02': COEUR02(STP_PVST('rapid-pvst', 28672, 24576), [TRUNK('Te1/1/2', 'sw-acces02'), TRUNK('Te1/1/7', 'sw-coeur01')].join('\n')),
      'sw-acces02': ACCES(2, '', 'spanning-tree mode rapid-pvst', [TRUNK('Te1/1/1', 'sw-coeur01'), TRUNK('Te1/1/2', 'sw-coeur02'), ACC('Gi1/0/2', 10, 'pc-compta01'), 'interface range Gi1/0/13 - 24\n description Salles de reunion\n switchport access vlan 10\n switchport mode access\n spanning-tree portfast\n spanning-tree bpdufilter enable'].join('\n')),
    },
  },
  pos: { 'sw-coeur01': [230, 60], 'sw-coeur02': [530, 60], 'sw-acces02': [380, 165], 'mini-sw': [600, 232], 'pc-salleb': [690, 285], 'pc-compta01': [170, 262], 'srv-dhcp01': [60, 60] },
  objectives: [
    { t: 'La boucle est rompue : plus aucune tempête de diffusion', c: safe(L => A.storm(L).length === 0) },
    { t: 'Plus aucun BPDU Filter sur les ports Gi1/0/13 à Gi1/0/24 de sw-acces02', c: safe(L => range('Gi1/0/', 13, 24).every(i => P(L, 'sw-acces02', i).stp.bf !== 'enable') && !A.D(L, 'sw-acces02').stp.bfDef) },
    { t: 'BPDU Guard actif sur tous les ports d\'accès PortFast Gi1/0/1 à Gi1/0/24', c: safe(L => { const d = A.D(L, 'sw-acces02'); return range('Gi1/0/', 1, 24).every(i => { const p = d.ifs[i]; const pf = p.stp.pf === 'edge' || (d.stp.pfDef && p.stp.pf !== 'disable'); return p.stp.bg === 'enable' || (d.stp.bgDef && pf && p.stp.bg !== 'disable'); }); }) },
    { t: 'Storm control broadcast ≤ 5 % avec une action (trap ou shutdown) sur Gi1/0/1 à Gi1/0/24', c: safe(L => range('Gi1/0/', 1, 24).every(i => { const s = P(L, 'sw-acces02', i).storm; return s.bc != null && s.bc <= 5 && !!s.action; })) },
    { t: 'Gi1/0/21 éteint administrativement, Gi1/0/20 en service : pc-salleb a un bail et répond au ping de sw-coeur01', c: safe(L => P(L, 'sw-acces02', 'Gi1/0/21').shut && !P(L, 'sw-acces02', 'Gi1/0/20').shut && !A.err(L, 'sw-acces02', 'Gi1/0/20') && leaseOk(L, 'pc-salleb') && A.pinged(L, 'sw-coeur01', '10.10.10.44') && A.ping(L, 'sw-coeur01', '10.10.10.44')) },
    { t: 'pc-compta01 a retrouvé son bail et répond au ping de sw-coeur01', c: safe(L => leaseOk(L, 'pc-compta01') && A.pinged(L, 'sw-coeur01', '10.10.10.41') && A.ping(L, 'sw-coeur01', '10.10.10.41')) },
    { t: 'Réactivation automatique des ports coupés par BPDU Guard, après 600 s', c: safe(L => { const e = A.D(L, 'sw-acces02').err; return e.causes.includes('bpduguard') && e.interval === 600; }) },
  ],
  hints: [
    'Observe avant d\'agir : <code>show logging</code> (messages <code>%SW_MATM-4-MACFLAP_NOTIF</code>), <code>show processes cpu sorted</code>, <code>show mac address-table vlan 10</code> lancé deux fois de suite, <code>show cdp neighbors</code>… sw-acces02 se voit lui-même !',
    'Le filtre se retire en masse : <code>interface range g1/0/13 - 24</code> puis <code>no spanning-tree bpdufilter enable</code>. Active ensuite <code>spanning-tree portfast bpduguard default</code> en global (avec <code>spanning-tree portfast default</code>).',
    'Dès que les BPDU circulent à nouveau, BPDU Guard coupe Gi1/0/20 et Gi1/0/21 (<code>show interfaces status err-disabled</code>). Éteins Gi1/0/21 (<code>shutdown</code>) et relance Gi1/0/20 par <code>shutdown</code> puis <code>no shutdown</code>.',
    'Storm control : <code>interface range g1/0/1 - 24</code>, <code>storm-control broadcast level 1.00</code>, <code>storm-control action trap</code>. Récupération : <code>errdisable recovery cause bpduguard</code> et <code>errdisable recovery interval 600</code>. Vérifie depuis sw-coeur01 avec <code>ping 10.10.10.44</code>.',
  ],
  solution: {
    'sw-acces02': `enable
show processes cpu sorted
show mac address-table vlan 10
show cdp neighbors
configure terminal
interface range g1/0/13 - 24
 no spanning-tree bpdufilter enable
exit
spanning-tree portfast default
spanning-tree portfast bpduguard default
do show interfaces status err-disabled
interface g1/0/21
 shutdown
interface g1/0/20
 shutdown
 no shutdown
interface range g1/0/1 - 24
 storm-control broadcast level 1.00
 storm-control action trap
exit
errdisable recovery cause bpduguard
errdisable recovery interval 600
end
show storm-control
write memory`,
    'sw-coeur01': 'enable\nping 10.10.10.44\nping 10.10.10.41\nshow spanning-tree vlan 10',
  },
  solOrder: ['sw-acces02', 'sw-coeur01'],
},
// =================================================================== 6
{
  id: 'l2-6', n: 6, title: 'Deux liens, une seule région', level: 'Avancé', mins: 45,
  brief: `<p>Les deux cœurs sont reliés par deux fibres <code>Te1/1/7</code> et <code>Te1/1/8</code>. Ondalis devait en faire un <b>EtherChannel LACP</b> (<code>Po1</code>, 20 Gbit/s) ; aujourd'hui, une fibre sur deux est bloquée par le spanning tree et <code>show etherchannel summary</code> affiche des <code>(I)</code>.</p>
<p>Profites-en pour la deuxième étape du plan de Karim : passer le siège en <b>MST</b> (802.1s). Deux instances suffisent à porter le partage de charge du chapitre précédent, au lieu d'un arbre par VLAN.</p>
<ul><li><code>Po1</code> en LACP <b>actif</b> des deux côtés, membres identiques (trunk natif 999, VLAN 10, 20, 30, 99), hachage <code>src-dst-ip</code> ;</li>
<li>région MST <code>AURORA</code>, révision <code>1</code> : instance 1 = VLAN 10 et 30, instance 2 = VLAN 20 et 99, identique sur les <b>quatre</b> commutateurs ;</li>
<li>sw-coeur01 racine du CIST (MST0) et de MST1 (24576), secours de MST2 (28672) ; sw-coeur02 l'inverse.</li></ul>
<p>Attention : une seule différence dans le nom, la révision ou la table des instances, et le commutateur forme une région à lui seul.</p>`,
  routers: { 'sw-coeur01': {}, 'sw-coeur02': {}, 'sw-acces01': {}, 'sw-acces02': {} }, firstWindow: 't:sw-coeur01', vlan: 20,
  net: {
    devs: ['sw-coeur01', 'sw-coeur02', 'sw-acces01', 'sw-acces02', 'adm-ql01', 'pc-compta01', 'srv-dhcp01', 'web01'],
    links: [...SIEGE_LINKS, ['sw-coeur01', 'Te1/1/7', 'sw-coeur02', 'Te1/1/7'], ['sw-coeur01', 'Te1/1/8', 'sw-coeur02', 'Te1/1/8'], ['sw-acces01', 'Gi1/0/2', 'adm-ql01', 'eth0'], ['sw-acces02', 'Gi1/0/2', 'pc-compta01', 'eth0'], ['sw-coeur01', 'Gi1/0/20', 'srv-dhcp01', 'eth0'], ['sw-coeur01', 'Gi1/0/21', 'web01', 'eth0']],
    cfg: {
      'sw-coeur01': COEUR01(STP_PVST('rapid-pvst', 24576, 28672), [TRUNK('Te1/1/1', 'sw-acces01'), TRUNK('Te1/1/2', 'sw-acces02'), TRUNK('range Te1/1/7 - 8', 'sw-coeur02'), 'interface range Te1/1/7 - 8\n channel-group 1 mode passive', 'port-channel load-balance src-mac'].join('\n')),
      'sw-coeur02': COEUR02(STP_PVST('rapid-pvst', 28672, 24576), [TRUNK('Te1/1/1', 'sw-acces01'), TRUNK('Te1/1/2', 'sw-acces02'), TRUNK('range Te1/1/7 - 8', 'sw-coeur01'), 'interface range Te1/1/7 - 8\n channel-group 1 mode passive', 'interface Te1/1/8\n switchport trunk allowed vlan 10,20'].join('\n')),
      'sw-acces01': ACCES(1, '', 'spanning-tree mode rapid-pvst\nspanning-tree portfast default\nspanning-tree portfast bpduguard default', [TRUNK('Te1/1/1', 'sw-coeur01'), TRUNK('Te1/1/2', 'sw-coeur02'), 'interface Gi1/0/2\n description adm-ql01\n switchport access vlan 10\n switchport mode access'].join('\n')),
      'sw-acces02': ACCES(2, '', 'spanning-tree mode rapid-pvst\nspanning-tree portfast default\nspanning-tree portfast bpduguard default', [TRUNK('Te1/1/1', 'sw-coeur01'), TRUNK('Te1/1/2', 'sw-coeur02'), 'interface Gi1/0/2\n description pc-compta01\n switchport access vlan 10\n switchport mode access'].join('\n')),
    },
  },
  pos: { 'sw-coeur01': [230, 75], 'sw-coeur02': [530, 75], 'sw-acces01': [230, 210], 'sw-acces02': [530, 210], 'srv-dhcp01': [60, 40], 'web01': [60, 120], 'adm-ql01': [100, 272], 'pc-compta01': [680, 272] },
  objectives: [
    { t: 'Po1 agrège Te1/1/7 et Te1/1/8 des deux côtés (P), en LACP actif', c: safe(L => ['sw-coeur01', 'sw-coeur02'].every(d => { const po = A.po(L, d, 'Po1'); return po && po.up && po.mem['Te1/1/7'] === 'P' && po.mem['Te1/1/8'] === 'P' && ['Te1/1/7', 'Te1/1/8'].every(i => P(L, d, i).cg.mode === 'active'); })) },
    { t: 'Po1 et ses membres cohérents : trunk natif 999, VLAN 10, 20, 30 et 99', c: safe(L => ['sw-coeur01', 'sw-coeur02'].every(d => ['Po1', 'Te1/1/7', 'Te1/1/8'].every(i => { const p = P(L, d, i); return p.mode === 'trunk' && p.native === 999 && eq(p.allowed, [10, 20, 30, 99]); }))) },
    { t: 'Répartition de charge src-dst-ip sur les deux cœurs', c: safe(L => A.D(L, 'sw-coeur01').lb === 'src-dst-ip' && A.D(L, 'sw-coeur02').lb === 'src-dst-ip' && !!A.po(L, 'sw-coeur01', 'Po1')) },
    { t: 'Les quatre commutateurs en MST, région AURORA révision 1 (MST1 : 10,30 ; MST2 : 20,99), aucun port de frontière', c: safe(L => ['sw-coeur01', 'sw-coeur02', 'sw-acces01', 'sw-acces02'].every(d => { const s = A.D(L, d).stp; return s.mode === 'mst' && s.mst.name === 'AURORA' && s.mst.rev === 1 && eq(s.mst.map[1], [10, 30]) && eq(s.mst.map[2], [20, 99]) && ['Te1/1/1', 'Te1/1/2'].every(i => !A.bnd(L, d, i)); })) },
    { t: 'sw-coeur01 racine du CIST et de MST1, sw-coeur02 racine de MST2', c: safe(L => ['sw-acces01', 'sw-acces02', 'sw-coeur02'].every(d => A.rootKey(L, d, 'm0') === 'sw-coeur01') && A.rootKey(L, 'sw-acces01', 'm1') === 'sw-coeur01' && A.rootKey(L, 'sw-acces01', 'm2') === 'sw-coeur02' && A.D(L, 'sw-coeur01').stp.mst.prio[2] === 28672 && A.D(L, 'sw-coeur02').stp.mst.prio[1] === 28672) },
    { t: 'Le spanning tree voit Po1 comme un seul lien qui transmet dans toutes les instances', c: safe(L => ['m0', 'm1', 'm2'].every(k => { const t = A.stpKey(L, 'sw-coeur02', k); return t && t.ports.Po1 && t.ports.Po1.sts === 'FWD' && !t.ports['Te1/1/7'] && !t.ports['Te1/1/8']; })) },
    { t: 'adm-ql01 et pc-compta01 joignent web01', c: safe(L => A.reach(L, 'adm-ql01', 'web01') && A.reach(L, 'pc-compta01', 'web01')) },
  ],
  hints: [
    '<code>show etherchannel summary</code> : <code>(I)</code> partout. Deux côtés en <code>passive</code> attendent chacun que l\'autre parle : il faut au moins un <code>active</code> (Karim veut les deux). Sur sw-coeur02, <code>show running-config interface te1/1/8</code> révèle une liste de VLAN différente.',
    'Corrige la liste de Te1/1/8 sur sw-coeur02, puis <code>interface range te1/1/7 - 8</code> et <code>channel-group 1 mode active</code> des deux côtés. <code>port-channel load-balance src-dst-ip</code> en global sur sw-coeur01.',
    'Sur chaque commutateur : <code>spanning-tree mst configuration</code>, <code>name AURORA</code>, <code>revision 1</code>, <code>instance 1 vlan 10,30</code>, <code>instance 2 vlan 20,99</code>, <code>show pending</code>, <code>exit</code> (c\'est la sortie qui applique), puis <code>spanning-tree mode mst</code>.',
    'Priorités : sur sw-coeur01, <code>spanning-tree mst 0-1 priority 24576</code> et <code>spanning-tree mst 2 priority 28672</code> ; l\'inverse sur sw-coeur02. Vérifie <code>show spanning-tree mst</code> : aucun <code>Bound(PVST)</code> ni <code>Bound(RSTP)</code>.',
  ],
  solution: {
    'sw-coeur01': `enable
show etherchannel summary
configure terminal
interface range te1/1/7 - 8
 channel-group 1 mode active
exit
port-channel load-balance src-dst-ip
spanning-tree mst configuration
 name AURORA
 revision 1
 instance 1 vlan 10,30
 instance 2 vlan 20,99
 show pending
 exit
spanning-tree mode mst
spanning-tree mst 0-1 priority 24576
spanning-tree mst 2 priority 28672
end
write memory`,
    'sw-coeur02': `enable
show running-config interface te1/1/8
configure terminal
interface te1/1/8
 switchport trunk allowed vlan 10,20,30,99
interface range te1/1/7 - 8
 channel-group 1 mode active
exit
spanning-tree mst configuration
 name AURORA
 revision 1
 instance 1 vlan 10,30
 instance 2 vlan 20,99
 exit
spanning-tree mode mst
spanning-tree mst 2 priority 24576
spanning-tree mst 0-1 priority 28672
end
show etherchannel summary
show etherchannel load-balance
write memory`,
    'sw-acces01': `enable
configure terminal
spanning-tree mst configuration
 name AURORA
 revision 1
 instance 1 vlan 10,30
 instance 2 vlan 20,99
 exit
spanning-tree mode mst
end
show spanning-tree mst
write memory`,
    'sw-acces02': `enable
configure terminal
spanning-tree mst configuration
 name AURORA
 revision 1
 instance 1 vlan 10,30
 instance 2 vlan 20,99
 exit
spanning-tree mode mst
end
show spanning-tree mst configuration
write memory`,
  },
  solOrder: ['sw-coeur01', 'sw-coeur02', 'sw-acces01', 'sw-acces02'],
},
// =================================================================== 7
{
  id: 'l2-7', n: 7, title: 'Le port d\'accès n\'est pas une prise libre', level: 'Avancé', mins: 45,
  brief: `<p>Lundi, 8 h 40. Les postes du premier étage reçoivent des adresses en <code>192.168.1.x</code> et n'ont plus accès à rien. En salle de réunion, Thomas a branché sa <b>box 4G</b> personnelle sur la prise <code>Gi1/0/14</code> « pour avoir un meilleur débit » : son serveur DHCP répond plus vite que le vrai.</p>
<p>Karim veut que cela ne puisse plus arriver, sans casser l'existant. Sur <b>sw-acces01</b> :</p>
<ul><li><b>DHCP snooping</b> sur les VLAN 10 et 30, liens montants <code>Te1/1/1</code> et <code>Te1/1/2</code> de confiance, limite de 15 paquets DHCP par seconde sur chaque port d'accès <code>Gi1/0/1</code> à <code>Gi1/0/48</code> ;</li>
<li><b>Dynamic ARP Inspection</b> sur le VLAN 10, sans oublier l'imprimante RH <code>imp-rh01</code> (adresse fixe <code>10.10.10.50</code>, MAC <code>0017.c8a2.3f10</code>) ;</li>
<li><b>sécurité de port</b> sur les postes <code>Gi1/0/2</code> à <code>Gi1/0/5</code> : une adresse, apprise en sticky, violation en <code>restrict</code> (on refuse l'intrus sans couper l'utilisateur).</li></ul>
<p>Le relais DHCP est sw-coeur01 : regarde bien ce qui arrive aux baux dès que le snooping s'active.</p>`,
  routers: { 'sw-acces01': {}, 'sw-coeur01': {} }, firstWindow: 't:sw-acces01', vlan: 10,
  net: {
    devs: ['sw-acces01', 'sw-coeur01', 'sw-coeur02', 'adm-ql01', 'pc-accueil', 'pc-thomas', 'imp-rh01', 'box-4g', 'srv-dhcp01'],
    links: [['sw-acces01', 'Te1/1/1', 'sw-coeur01', 'Te1/1/1'], ['sw-acces01', 'Te1/1/2', 'sw-coeur02', 'Te1/1/1'], ['sw-coeur01', 'Te1/1/7', 'sw-coeur02', 'Te1/1/7'], ['sw-coeur01', 'Te1/1/8', 'sw-coeur02', 'Te1/1/8'], ['sw-acces01', 'Gi1/0/2', 'adm-ql01', 'eth0'], ['sw-acces01', 'Gi1/0/3', 'pc-accueil', 'eth0'], ['sw-acces01', 'Gi1/0/5', 'pc-thomas', 'eth0'], ['sw-acces01', 'Gi1/0/10', 'imp-rh01', 'eth0'], ['sw-acces01', 'Gi1/0/14', 'box-4g', 'eth0'], ['sw-coeur01', 'Gi1/0/20', 'srv-dhcp01', 'eth0']],
    cfg: (() => {
      const MST = (p0, p2) => `spanning-tree mst configuration\n name AURORA\n revision 1\n instance 1 vlan 10,30\n instance 2 vlan 20,99\n exit\nspanning-tree mode mst${p0 ? `\nspanning-tree mst 0-1 priority ${p0}\nspanning-tree mst 2 priority ${p2}` : ''}`;
      const PO = peer => `${TRUNK('range Te1/1/7 - 8', peer)}\ninterface range Te1/1/7 - 8\n channel-group 1 mode active\n${TRUNK('Port-channel1', peer)}`;
      return {
        'sw-coeur01': COEUR01(MST(24576, 28672), [TRUNK('Te1/1/1', 'sw-acces01'), PO('sw-coeur02')].join('\n')),
        'sw-coeur02': COEUR02(MST(28672, 24576), [TRUNK('Te1/1/1', 'sw-acces01'), PO('sw-coeur01')].join('\n')),
        'sw-acces01': ACCES(1, '', MST() + '\nspanning-tree portfast default\nspanning-tree portfast bpduguard default', [TRUNK('Te1/1/1', 'sw-coeur01'), TRUNK('Te1/1/2', 'sw-coeur02'), 'interface range Gi1/0/1 - 48\n switchport access vlan 10\n switchport mode access', 'interface Gi1/0/2\n description adm-ql01', 'interface Gi1/0/3\n description pc-accueil', 'interface Gi1/0/5\n description pc-thomas', 'interface Gi1/0/10\n description imp-rh01', 'interface Gi1/0/14\n description Salle de reunion A'].join('\n')),
      };
    })(),
  },
  pos: { 'sw-coeur01': [230, 55], 'sw-coeur02': [530, 55], 'sw-acces01': [380, 160], 'srv-dhcp01': [60, 55], 'adm-ql01': [90, 258], 'pc-accueil': [230, 280], 'pc-thomas': [380, 285], 'imp-rh01': [530, 280], 'box-4g': [680, 245] },
  objectives: [
    { t: 'DHCP snooping actif sur les VLAN 10 et 30 de sw-acces01, Te1/1/1 et Te1/1/2 de confiance', c: safe(L => { const d = A.D(L, 'sw-acces01'); return d.snoop.on && [10, 30].every(v => d.snoop.vlans.includes(v)) && d.ifs['Te1/1/1'].snTrust && d.ifs['Te1/1/2'].snTrust; }) },
    { t: 'Plus aucun bail pirate : adm-ql01, pc-accueil et pc-thomas sont servis par srv-dhcp01 et inscrits dans la table de liaisons', c: safe(L => ['adm-ql01', 'pc-accueil', 'pc-thomas'].every(h => { const l = A.lease(L, h); return l && !l.rogue && l.srv === 'srv-dhcp01' && A.bind(L, 'sw-acces01').some(b => b.mac === X.HOSTS[h].mac); })) },
    { t: 'Limite DHCP snooping de 15 paquets/s au plus sur chaque port Gi1/0/1 à Gi1/0/48', c: safe(L => range('Gi1/0/', 1, 48).every(i => { const r = P(L, 'sw-acces01', i).snRate; return r != null && r <= 15; })) },
    { t: 'Sécurité de port sur Gi1/0/2 à Gi1/0/5 : 1 adresse, sticky, violation restrict', c: safe(L => range('Gi1/0/', 2, 5).every(i => { const s = A.psec(L, 'sw-acces01', i); return s.on && s.max === 1 && s.sticky && s.viol === 'restrict'; })) },
    { t: 'La VM en pont de pc-accueil est refusée, le PC reste en service', c: safe(L => { const s = A.psec(L, 'sw-acces01', 'Gi1/0/3'); return s.count > 0 && s.macs.includes(X.HOSTS['pc-accueil'].mac) && !A.err(L, 'sw-acces01', 'Gi1/0/3') && A.ping(L, 'sw-coeur01', '10.10.10.23'); }) },
    { t: 'DAI actif sur le VLAN 10 (liens montants de confiance) et imp-rh01 toujours joignable depuis sw-coeur01 (ping)', c: safe(L => { const d = A.D(L, 'sw-acces01'); return d.dai.vlans.includes(10) && d.ifs['Te1/1/1'].daiTrust && d.ifs['Te1/1/2'].daiTrust && A.pinged(L, 'sw-coeur01', '10.10.10.50') && A.ping(L, 'sw-coeur01', '10.10.10.50') && A.ping(L, 'sw-coeur01', '10.10.10.21'); }) },
    { t: 'Configuration de sw-acces01 enregistrée', c: safe(L => A.saved(L, 'sw-acces01') && A.D(L, 'sw-acces01').snoop.on) },
  ],
  hints: [
    'Constate d\'abord : <code>show mac address-table interface g1/0/14</code>, <code>show cdp neighbors</code> (la box n\'est pas un équipement Cisco). Le snooping se pose en trois lignes globales : <code>ip dhcp snooping vlan 10,30</code>, <code>ip dhcp snooping</code>, et les ports de confiance sous les interfaces montantes (<code>ip dhcp snooping trust</code>).',
    'Les baux ne reviennent pas ? Par défaut, le commutateur insère l\'option 82 avec un giaddr à 0 ; le relais IOS de sw-coeur01 jette ces requêtes. Sur sw-acces01 : <code>no ip dhcp snooping information option</code>. Vérifie <code>show ip dhcp snooping binding</code>.',
    'Sécurité de port : <code>interface range g1/0/2 - 5</code>, <code>switchport port-security maximum 1</code>, <code>switchport port-security mac-address sticky</code>, <code>switchport port-security violation restrict</code>, puis <code>switchport port-security</code>. Limite DHCP : <code>interface range g1/0/1 - 48</code>, <code>ip dhcp snooping limit rate 15</code>.',
    'DAI : <code>arp access-list IMPRIMANTES</code>, <code>permit ip host 10.10.10.50 mac host 0017.c8a2.3f10</code>, <code>ip arp inspection filter IMPRIMANTES vlan 10</code>, <code>ip arp inspection trust</code> sur Te1/1/1-2, puis <code>ip arp inspection vlan 10</code>. Teste depuis sw-coeur01 : <code>ping 10.10.10.50</code>.',
  ],
  solution: {
    'sw-acces01': `enable
show mac address-table interface g1/0/14
configure terminal
interface range te1/1/1 - 2
 ip dhcp snooping trust
 ip arp inspection trust
interface range g1/0/1 - 48
 ip dhcp snooping limit rate 15
exit
ip dhcp snooping vlan 10,30
ip dhcp snooping
no ip dhcp snooping information option
do show ip dhcp snooping binding
interface range g1/0/2 - 5
 switchport port-security maximum 1
 switchport port-security mac-address sticky
 switchport port-security violation restrict
 switchport port-security
exit
arp access-list IMPRIMANTES
 permit ip host 10.10.10.50 mac host 0017.c8a2.3f10
exit
ip arp inspection filter IMPRIMANTES vlan 10
ip arp inspection vlan 10
end
show port-security
show port-security interface g1/0/3
show ip arp inspection vlan 10
write memory`,
    'sw-coeur01': 'enable\nping 10.10.10.21\nping 10.10.10.23\nping 10.10.10.50\nshow ip arp',
  },
  solOrder: ['sw-acces01', 'sw-coeur01'],
},
// =================================================================== 8
{
  id: 'l2-8', n: 8, title: 'Boss : soir de derby au stade', level: 'Avancé', mins: 50,
  brief: `<p>Samedi, 18 h 20. Coup d'envoi à 21 h, ouverture des portes à 19 h. Les bornes de contrôle d'accès de la <b>tribune sud</b> sont mortes, celles du nord répondent par intermittence, et la tribune de presse n'a pas de réseau.</p>
<p>Ce qui a changé depuis hier : Ondalis a raccordé sur <code>Gi1/0/24</code> de <b>sw-tribune-n</b> le commutateur prêté pour la presse, <b>sw-evenement</b>… configuré à partir d'une vieille sauvegarde d'un commutateur du stade. Et la supervision signale depuis mardi des erreurs sur la fibre <code>Te1/1/3</code> entre les deux tribunes.</p>
<p>Objectifs, dans l'ordre qui te paraît le plus sûr :</p>
<ul><li>plus aucune base VLAN écrasable : <b>VTP transparent</b> sur les quatre commutateurs, VLAN <code>40 BILLETTERIE</code> et <code>98 GESTION</code> rétablis sur sw-tribune-s ;</li>
<li><b>sw-stade01</b> racine des VLAN 40, 45 et 98 ; sw-evenement ramené à la priorité par défaut, le port qui le dessert limité au VLAN 45 et protégé par <b>root guard</b> ;</li>
<li>la fibre défaillante neutralisée par <b>UDLD agressif</b> aux deux bouts, et <b>loop guard</b> par défaut sur les tribunes ;</li>
<li>bornes et poste de presse servis par le DHCP de sw-stade01, joignables depuis le cœur du stade.</li></ul>`,
  routers: { 'sw-stade01': {}, 'sw-tribune-n': {}, 'sw-tribune-s': {}, 'sw-evenement': {} }, firstWindow: 't:sw-stade01', vlan: 40,
  net: {
    devs: ['sw-stade01', 'sw-tribune-n', 'sw-tribune-s', 'sw-evenement', 'borne-n01', 'borne-s01', 'pc-presse01'],
    links: [['sw-stade01', 'Te1/1/1', 'sw-tribune-n', 'Te1/1/1'], ['sw-stade01', 'Te1/1/2', 'sw-tribune-s', 'Te1/1/1'], ['sw-tribune-n', 'Te1/1/3', 'sw-tribune-s', 'Te1/1/3'], ['sw-tribune-n', 'Gi1/0/24', 'sw-evenement', 'Gi1/1/1'], ['sw-tribune-n', 'Gi1/0/2', 'borne-n01', 'eth0'], ['sw-tribune-s', 'Gi1/0/2', 'borne-s01', 'eth0'], ['sw-evenement', 'Gi1/0/2', 'pc-presse01', 'eth0']],
    uni: [['sw-tribune-n', 'Te1/1/3']],
    cfg: {
      'sw-stade01': `hostname sw-stade01\nvtp domain STADE\nvtp mode transparent\n${STADE_VL}\nip routing\nspanning-tree mode rapid-pvst\nspanning-tree vlan 40,45,98 priority 24576\nip dhcp excluded-address 10.40.0.1 10.40.0.20\nip dhcp excluded-address 10.45.0.1 10.45.0.20\nip dhcp pool BILLETTERIE\n network 10.40.0.0 255.255.255.0\n default-router 10.40.0.1\n dns-server 10.10.20.53\nip dhcp pool PRESSE\n network 10.45.0.0 255.255.255.0\n default-router 10.45.0.1\n dns-server 10.10.20.53\ninterface Vlan40\n ip address 10.40.0.1 255.255.255.0\n no shutdown\ninterface Vlan45\n ip address 10.45.0.1 255.255.255.0\n no shutdown\ninterface Vlan98\n ip address 10.40.98.1 255.255.255.0\n no shutdown\n${TRUNK('Te1/1/1', 'sw-tribune-n', '40,45,98')}\n${TRUNK('Te1/1/2', 'sw-tribune-s', '40,45,98')}`,
      'sw-tribune-n': `hostname sw-tribune-n\nvtp domain STADE\nvtp mode transparent\n${STADE_VL}\nspanning-tree mode rapid-pvst\nspanning-tree portfast default\n${TRUNK('Te1/1/1', 'sw-stade01', '40,45,98')}\n${TRUNK('Te1/1/3', 'sw-tribune-s', '40,45,98')}\n${ACC('Gi1/0/2', 40, 'borne-n01')}\ninterface Gi1/0/24\n description Presse - pret Ondalis\n switchport trunk native vlan 999\n switchport mode trunk\n spanning-tree portfast disable\ninterface Vlan98\n ip address 10.40.98.11 255.255.255.0\n no shutdown\nip default-gateway 10.40.98.1`,
      'sw-tribune-s': `hostname sw-tribune-s\nvtp domain STADE\n${STADE_VL}\nspanning-tree mode rapid-pvst\nspanning-tree portfast default\n${TRUNK('Te1/1/1', 'sw-stade01', '40,45,98')}\n${TRUNK('Te1/1/3', 'sw-tribune-n', '40,45,98')}\n${ACC('Gi1/0/2', 40, 'borne-s01')}\ninterface Vlan98\n ip address 10.40.98.12 255.255.255.0\n no shutdown\nip default-gateway 10.40.98.1`,
      'sw-evenement': `hostname sw-evenement\nvtp domain STADE\n${VL([[45, 'PRESSE'], [999, 'NATIF']])}\nspanning-tree mode rapid-pvst\nspanning-tree vlan 1-4094 priority 4096\n${ACC('Gi1/0/2', 45, 'pc-presse01')}\ninterface Gi1/1/1\n description Uplink stade\n switchport trunk native vlan 999\n switchport mode trunk`,
    },
  },
  setup: L => { const ev = L.D['sw-evenement']; if (ev) ev.vtp.rev = 31; },
  pos: { 'sw-stade01': [380, 55], 'sw-tribune-n': [200, 170], 'sw-tribune-s': [560, 170], 'sw-evenement': [70, 75], 'borne-n01': [200, 278], 'borne-s01': [560, 278], 'pc-presse01': [60, 230] },
  objectives: [
    { t: 'VTP transparent sur les quatre commutateurs du stade', c: safe(L => ['sw-stade01', 'sw-tribune-n', 'sw-tribune-s', 'sw-evenement'].every(d => ['transparent', 'off'].includes(A.vtp(L, d)))) },
    { t: 'VLAN 40 BILLETTERIE et 98 GESTION rétablis sur sw-tribune-s, borne-s01 active dans le VLAN 40', c: safe(L => (A.vlan(L, 'sw-tribune-s', 40) || {}).name === 'BILLETTERIE' && (A.vlan(L, 'sw-tribune-s', 98) || {}).name === 'GESTION' && A.hostVlan(L, 'borne-s01') === 40) },
    { t: 'sw-stade01 racine des VLAN 40, 45 et 98 ; sw-evenement sans priorité forcée', c: safe(L => [40, 45, 98].every(v => ['sw-tribune-n', 'sw-tribune-s'].every(d => A.rootOf(L, d, v) === 'sw-stade01')) && A.rootOf(L, 'sw-evenement', 45) === 'sw-stade01' && !Object.keys(A.D(L, 'sw-evenement').stp.prio).length) },
    { t: 'Gi1/0/24 de sw-tribune-n : VLAN 45 seul autorisé, root guard actif, aucun port incohérent', c: safe(L => P(L, 'sw-tribune-n', 'Gi1/0/24').stp.guard === 'root' && eq(P(L, 'sw-tribune-n', 'Gi1/0/24').allowed, [45]) && !A.inc(L, 'sw-tribune-n', 'Gi1/0/24') && A.fwd(L, 'sw-tribune-n', 'Gi1/0/24', 45)) },
    { t: 'Plus aucune boucle : la fibre Te1/1/3 défaillante est neutralisée', c: safe(L => A.storm(L).length === 0 && (A.err(L, 'sw-tribune-s', 'Te1/1/3') === 'udld' || A.inc(L, 'sw-tribune-s', 'Te1/1/3') === 'LOOP' || A.err(L, 'sw-tribune-n', 'Te1/1/3') === 'udld')) },
    { t: 'UDLD agressif aux deux bouts de Te1/1/3, loop guard par défaut sur les deux tribunes', c: safe(L => A.udld(L, 'sw-tribune-n', 'Te1/1/3') === 'aggressive' && A.udld(L, 'sw-tribune-s', 'Te1/1/3') === 'aggressive' && A.D(L, 'sw-tribune-n').stp.lgDef && A.D(L, 'sw-tribune-s').stp.lgDef) },
    { t: 'borne-n01, borne-s01 et pc-presse01 ont leur bail et répondent au ping de sw-stade01', c: safe(L => ['borne-n01', 'borne-s01', 'pc-presse01'].every(h => { const l = A.lease(L, h); return l && l.srv === 'sw-stade01' && A.pinged(L, 'sw-stade01', l.ip) && A.ping(L, 'sw-stade01', l.ip); })) },
  ],
  hints: [
    'Commence par figer les bases VLAN : <code>show vtp status</code> sur chaque commutateur. sw-tribune-s est encore serveur VTP du domaine STADE, et sw-evenement arrive avec une révision 31 : il a remplacé la base de la tribune sud. <code>vtp mode transparent</code> sur les deux, puis recrée <code>vlan 40</code> et <code>vlan 98</code> avec leur nom.',
    'Dès que le VLAN 40 revient au sud, une boucle apparaît : <code>show spanning-tree vlan 40</code> sur sw-tribune-s montre Te1/1/3 en <code>Desg FWD</code> alors qu\'elle devrait être bloquée. Elle n\'entend plus les BPDU du nord : lien unidirectionnel. <code>udld port aggressive</code> sur Te1/1/3 aux deux bouts.',
    '<code>show spanning-tree root</code> : la racine du VLAN 45 est sw-evenement (priorité 4096). Sur sw-evenement : <code>no spanning-tree vlan 1-4094 priority</code>. Sur sw-tribune-n, <code>interface g1/0/24</code>, <code>switchport trunk allowed vlan 45</code> (le prêté n\'a besoin que de la presse) puis <code>spanning-tree guard root</code> : sinon root guard bloque les VLAN 1 et 999 dont sw-evenement reste racine.',
    '<code>spanning-tree loopguard default</code> sur les deux tribunes. Vérifie <code>show ip dhcp binding</code> sur sw-stade01, puis <code>ping</code> chaque adresse de borne et du poste de presse.',
  ],
  solution: {
    'sw-tribune-s': `enable
show vtp status
show vlan brief
configure terminal
vtp mode transparent
vlan 40
 name BILLETTERIE
vlan 98
 name GESTION
exit
interface te1/1/3
 udld port aggressive
exit
spanning-tree loopguard default
end
show udld te1/1/3
write memory`,
    'sw-evenement': `enable
show spanning-tree root
configure terminal
vtp mode transparent
no spanning-tree vlan 1-4094 priority
end
write memory`,
    'sw-tribune-n': `enable
show spanning-tree vlan 40
configure terminal
interface te1/1/3
 udld port aggressive
interface g1/0/24
 switchport trunk allowed vlan 45
 spanning-tree guard root
exit
spanning-tree loopguard default
end
show interfaces status err-disabled
show spanning-tree inconsistentports
write memory`,
    'sw-stade01': `enable
show spanning-tree root
show ip dhcp binding
ping 10.40.0.21
ping 10.40.0.22
ping 10.45.0.21
write memory`,
  },
  solOrder: ['sw-tribune-s', 'sw-evenement', 'sw-tribune-n', 'sw-stade01'],
},
];
})(typeof window !== 'undefined' ? window : globalThis);

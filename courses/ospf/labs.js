/* Labs du cours OSPF — topologies, objectifs vérifiés en direct, indices, solutions */
(function (G) {
'use strict';
const lo = (n) => ({ ip: `${n}.${n}.${n}.${n}/32` });
const base = (pid, rid, nets) => `router ospf ${pid}\n router-id ${rid}\n` + nets.map(n => ' network ' + n).join('\n');
const LABS = [
// ------------------------------------------------------------------ 1
{
  id: 'lab-1', n: 1, title: 'Première adjacence', module: 'm2', level: 'Fondation', mins: 10,
  brief: `<p>Deux routeurs fraîchement câblés, adresses déjà posées. Ton travail : monter OSPF dans l'area 0, fixer les router-ID et faire apprendre à chacun la loopback de l'autre.</p>
<p>Configure <b>R1 avec des <code>network</code></b> et <b>R2 directement sur les interfaces</b> (<code>ip ospf 1 area 0</code>) : les deux méthodes doivent te devenir naturelles.</p>`,
  routers: {
    R1: { ifs: { Lo0: lo(1), 'Gi0/0': { ip: '10.0.12.1/24' } } },
    R2: { ifs: { Lo0: lo(2), 'Gi0/0': { ip: '10.0.12.2/24' } } },
  },
  links: [['R1:Gi0/0', 'R2:Gi0/0']],
  pos: { R1: [200, 150], R2: [560, 150] },
  areas: [{ label: 'Area 0', x: 110, y: 60, w: 540, h: 190 }],
  objectives: [
    { t: 'R1 a le router-ID 1.1.1.1', c: (L, A) => A.rid(L, 'R1') === '1.1.1.1' },
    { t: 'R2 a le router-ID 2.2.2.2', c: (L, A) => A.rid(L, 'R2') === '2.2.2.2' },
    { t: 'R2 est activé par la méthode interface (ip ospf 1 area 0 sur Gi0/0)', c: (L, A) => A.oif(L, 'R2', 'Gi0/0')?.via === 'Interface Config' },
    { t: 'Adjacence R1 ↔ R2 en FULL', c: (L, A) => A.nbr(L, 'R1', 'R2') === 'FULL' },
    { t: 'R1 apprend 2.2.2.2/32 en OSPF (code O)', c: (L, A) => A.route(L, 'R1', '2.2.2.2/32')?.code === 'O' },
    { t: 'R1 joint 2.2.2.2 depuis sa loopback (vérifie avec ping)', c: (L, A) => A.ping(L, 'R1', '2.2.2.2', '1.1.1.1') },
  ],
  hints: [
    'Commence par <code>enable</code> puis <code>configure terminal</code>. Le processus OSPF se crée avec <code>router ospf 1</code>.',
    'Wildcard = inverse du masque : /24 → <code>0.0.0.255</code>, /32 → <code>0.0.0.0</code>.',
    'Sur R2 : <code>interface g0/0</code> puis <code>ip ospf 1 area 0</code> ; idem sous <code>interface lo0</code>. Vérifie avec <code>show ip ospf neighbor</code> puis <code>ping 2.2.2.2 source lo0</code>.',
  ],
  solution: {
    R1: 'enable\nconf t\nrouter ospf 1\n router-id 1.1.1.1\n network 10.0.12.0 0.0.0.255 area 0\n network 1.1.1.1 0.0.0.0 area 0\nend',
    R2: 'enable\nconf t\ninterface g0/0\n ip ospf 1 area 0\ninterface lo0\n ip ospf 1 area 0\nrouter ospf 1\n router-id 2.2.2.2\nend',
  },
},
// ------------------------------------------------------------------ 2
{
  id: 'lab-2', n: 2, title: 'Élection DR/BDR et non-préemption', module: 'm3', level: 'Fondation', mins: 15,
  brief: `<p>Quatre routeurs partagent un segment Ethernet. Ils sont déjà en OSPF et l'élection a eu lieu : <b>R4 est DR, R3 est BDR</b> (plus hauts router-ID).</p>
<p>La direction veut <b>R1 en DR et R2 en BDR</b>, <b>sans toucher à la priorité de R3 et R4</b>. Observe bien ce qui se passe quand tu montes les priorités… et ce qui ne se passe pas.</p>`,
  routers: {
    R1: { ifs: { Lo0: lo(1), 'Gi0/0': { ip: '10.0.0.1/24' } }, cfg: base(1, '1.1.1.1', ['10.0.0.0 0.0.0.255 area 0', '1.1.1.1 0.0.0.0 area 0']) },
    R2: { ifs: { Lo0: lo(2), 'Gi0/0': { ip: '10.0.0.2/24' } }, cfg: base(1, '2.2.2.2', ['10.0.0.0 0.0.0.255 area 0', '2.2.2.2 0.0.0.0 area 0']) },
    R3: { ifs: { Lo0: lo(3), 'Gi0/0': { ip: '10.0.0.3/24' } }, cfg: base(1, '3.3.3.3', ['10.0.0.0 0.0.0.255 area 0', '3.3.3.3 0.0.0.0 area 0']) },
    R4: { ifs: { Lo0: lo(4), 'Gi0/0': { ip: '10.0.0.4/24' } }, cfg: base(1, '4.4.4.4', ['10.0.0.0 0.0.0.255 area 0', '4.4.4.4 0.0.0.0 area 0']) },
  },
  lans: [{ id: 'SW1', ends: ['R1:Gi0/0', 'R2:Gi0/0', 'R3:Gi0/0', 'R4:Gi0/0'] }],
  pos: { R1: [130, 70], R2: [630, 70], R3: [130, 240], R4: [630, 240], SW1: [380, 155] },
  areas: [{ label: 'Area 0 — segment 10.0.0.0/24', x: 40, y: 20, w: 680, h: 270 }],
  objectives: [
    { t: 'R1 est DR sur le segment', c: (L, A) => A.role(L, 'R1', 'Gi0/0') === 'DR' },
    { t: 'R2 est BDR sur le segment', c: (L, A) => A.role(L, 'R2', 'Gi0/0') === 'BDR' },
    { t: 'R3 et R4 gardent la priorité par défaut (1)', c: (L, A) => A.oif(L, 'R3', 'Gi0/0')?.prio === 1 && A.oif(L, 'R4', 'Gi0/0')?.prio === 1 },
    { t: 'R3 et R4 sont DROTHER et en 2WAY entre eux', c: (L, A) => A.role(L, 'R3', 'Gi0/0') === 'DROTH' && A.nbr(L, 'R3', 'R4') === '2WAY' },
  ],
  hints: [
    '<code>ip ospf priority</code> se configure sous l\'interface. Plus haut = meilleur. 0 = jamais DR/BDR.',
    'Après avoir monté les priorités, regarde <code>show ip ospf neighbor</code> : rien ne bouge. L\'élection OSPF n\'est <b>pas préemptive</b>.',
    'Il faut faire « perdre » leur rôle aux élus actuels : <code>clear ip ospf process</code> sur R4 (le DR) puis sur R3. Observe à chaque fois qui monte d\'un cran.',
  ],
  solution: {
    R1: 'enable\nconf t\ninterface g0/0\n ip ospf priority 200\nend',
    R2: 'enable\nconf t\ninterface g0/0\n ip ospf priority 100\nend',
    R4: 'enable\nclear ip ospf process\nyes',
    R3: 'enable\nclear ip ospf process\nyes',
  },
  solOrder: ['R1', 'R2', 'R4', 'R3'],
},
// ------------------------------------------------------------------ 3
{
  id: 'lab-3', n: 3, title: 'Dépannage : pourquoi rien ne monte ?', module: 'm11', level: 'Intermédiaire', mins: 20,
  brief: `<p>Un collègue a « tout configuré » mais le NOC voit des voisins manquants. <b>Quatre pannes</b> se cachent dans ce réseau — toutes classiques en examen ENARSI.</p>
<p>Outils : <code>show ip ospf interface</code>, <code>show ip ospf neighbor</code>, <code>show logging</code>, <code>debug ip ospf hello</code> / <code>debug ip ospf adj</code>, <code>show run | section ospf</code>.</p>`,
  routers: {
    R1: { ifs: { Lo0: lo(1), 'Gi0/0': { ip: '10.0.12.1/24' } }, cfg: base(1, '1.1.1.1', ['10.0.12.0 0.0.0.255 area 0', '1.1.1.1 0.0.0.0 area 0']) + '\ninterface g0/0\n ip ospf hello-interval 5' },
    R2: { ifs: { Lo0: lo(2), 'Gi0/0': { ip: '10.0.12.2/24' }, 'Gi0/1': { ip: '10.0.23.2/24' }, 'Gi0/2': { ip: '10.0.24.2/24' } }, cfg: base(1, '2.2.2.2', ['10.0.0.0 0.255.255.255 area 0', '2.2.2.2 0.0.0.0 area 0']) },
    R3: { ifs: { Lo0: lo(3), 'Gi0/0': { ip: '10.0.23.3/24' } }, cfg: base(1, '3.3.3.3', ['10.0.23.0 0.0.0.255 area 1', '3.3.3.3 0.0.0.0 area 0']) },
    R4: { ifs: { Lo0: lo(4), 'Gi0/0': { ip: '10.0.24.4/24' } }, cfg: base(1, '4.4.4.4', ['10.0.24.0 0.0.0.255 area 0', '4.4.4.0 0.0.0.0 area 0']) + '\ninterface g0/0\n ip mtu 1400' },
  },
  links: [['R1:Gi0/0', 'R2:Gi0/0'], ['R2:Gi0/1', 'R3:Gi0/0'], ['R2:Gi0/2', 'R4:Gi0/0']],
  pos: { R1: [110, 150], R2: [380, 150], R3: [650, 70], R4: [650, 235] },
  areas: [{ label: 'Area 0 (prévue partout)', x: 30, y: 15, w: 710, h: 275 }],
  objectives: [
    { t: 'R1 ↔ R2 en FULL', c: (L, A) => A.nbr(L, 'R1', 'R2') === 'FULL' },
    { t: 'R2 ↔ R3 en FULL', c: (L, A) => A.nbr(L, 'R2', 'R3') === 'FULL' },
    { t: 'R2 ↔ R4 en FULL', c: (L, A) => A.nbr(L, 'R2', 'R4') === 'FULL' && A.nbr(L, 'R4', 'R2') === 'FULL' },
    { t: 'R1 joint 3.3.3.3 et 4.4.4.4 (ping depuis Lo0)', c: (L, A) => A.ping(L, 'R1', '3.3.3.3', '1.1.1.1') && A.ping(L, 'R1', '4.4.4.4', '1.1.1.1') },
  ],
  hints: [
    'Lance <code>debug ip ospf hello</code> sur R2 : les messages « Mismatched hello parameters » te donnent les valeurs reçues (R) et configurées (C).',
    'Le lien R2–R3 produit un <code>%OSPF-4-ERRRCV ... mismatched area ID</code> dans <code>show logging</code>. Compare les <code>network</code> des deux côtés.',
    'R4 ↔ R2 bloqué en EXSTART/EXCHANGE = problème de MTU. Et regarde attentivement la commande <code>network</code> qui doit annoncer la loopback de R4.',
  ],
  solution: {
    R1: 'enable\nconf t\ninterface g0/0\n no ip ospf hello-interval\nend',
    R3: 'enable\nconf t\nrouter ospf 1\n no network 10.0.23.0 0.0.0.255 area 1\n network 10.0.23.0 0.0.0.255 area 0\nend',
    R4: 'enable\nconf t\ninterface g0/0\n no ip mtu\nrouter ospf 1\n no network 4.4.4.0 0.0.0.0 area 0\n network 4.4.4.4 0.0.0.0 area 0\nend',
  },
},
// ------------------------------------------------------------------ 4
{
  id: 'lab-4', n: 4, title: 'Multi-area : construire les ABR', module: 'm5', level: 'Intermédiaire', mins: 15,
  brief: `<p>Le réseau grandit : trois areas. R1 (area 1), R3 (backbone) et R5 (area 2) sont prêts. <b>À toi de configurer les deux ABR, R2 et R4.</b></p>
<p>Leurs loopbacks vont dans l'area 0. Une fois fait, explore <code>show ip ospf database</code> sur R1 : repère les LSA de type 3 et qui les génère.</p>`,
  routers: {
    R1: { ifs: { Lo0: lo(1), 'Gi0/0': { ip: '10.0.12.1/24' } }, cfg: base(1, '1.1.1.1', ['10.0.12.0 0.0.0.255 area 1', '1.1.1.1 0.0.0.0 area 1']) },
    R2: { ifs: { Lo0: lo(2), 'Gi0/0': { ip: '10.0.12.2/24' }, 'Gi0/1': { ip: '10.0.23.2/24' } } },
    R3: { ifs: { Lo0: lo(3), 'Gi0/0': { ip: '10.0.23.3/24' }, 'Gi0/1': { ip: '10.0.34.3/24' } }, cfg: base(1, '3.3.3.3', ['10.0.23.0 0.0.0.255 area 0', '10.0.34.0 0.0.0.255 area 0', '3.3.3.3 0.0.0.0 area 0']) },
    R4: { ifs: { Lo0: lo(4), 'Gi0/0': { ip: '10.0.34.4/24' }, 'Gi0/1': { ip: '10.0.45.4/24' } } },
    R5: { ifs: { Lo0: lo(5), 'Gi0/0': { ip: '10.0.45.5/24' } }, cfg: base(1, '5.5.5.5', ['10.0.45.0 0.0.0.255 area 2', '5.5.5.5 0.0.0.0 area 2']) },
  },
  links: [['R1:Gi0/0', 'R2:Gi0/0'], ['R2:Gi0/1', 'R3:Gi0/0'], ['R3:Gi0/1', 'R4:Gi0/0'], ['R4:Gi0/1', 'R5:Gi0/0']],
  pos: { R1: [70, 150], R2: [225, 150], R3: [380, 150], R4: [535, 150], R5: [690, 150] },
  areas: [{ label: 'Area 1', x: 20, y: 60, w: 240, h: 180, a: '1' }, { label: 'Area 0', x: 200, y: 40, w: 360, h: 220, a: '0' }, { label: 'Area 2', x: 500, y: 60, w: 240, h: 180, a: '2' }],
  objectives: [
    { t: 'R2 est ABR (areas 0 et 1)', c: (L, A) => A.abr(L, 'R2') },
    { t: 'R4 est ABR (areas 0 et 2)', c: (L, A) => A.abr(L, 'R4') },
    { t: 'R1 apprend 5.5.5.5/32 en inter-area (O IA)', c: (L, A) => A.route(L, 'R1', '5.5.5.5/32')?.code === 'O IA' },
    { t: 'R5 apprend 1.1.1.1/32 en O IA', c: (L, A) => A.route(L, 'R5', '1.1.1.1/32')?.code === 'O IA' },
    { t: 'L\'area 1 contient un LSA 3 pour 10.0.45.0/24 généré par R2', c: (L, A) => (A.area(L, '1')?.r3 || []).some(l => A.n2ip(l.id) === '10.0.45.0' && A.n2ip(l.adv) === '2.2.2.2') },
    { t: 'R1 joint 5.5.5.5 depuis Lo0 (vérifie avec ping)', c: (L, A) => A.ping(L, 'R1', '5.5.5.5', '1.1.1.1') },
  ],
  hints: [
    'Un ABR est simplement un routeur dont les interfaces sont dans plusieurs areas, dont l\'area 0.',
    'Sur R2 : Gi0/0 → area 1, Gi0/1 et Lo0 → area 0. Sur R4 : Gi0/0 et Lo0 → area 0, Gi0/1 → area 2.',
    'Vérifie avec <code>show ip ospf</code> (« It is an area border router ») et <code>show ip ospf database summary</code>.',
  ],
  solution: {
    R2: 'enable\nconf t\nrouter ospf 1\n router-id 2.2.2.2\n network 10.0.12.0 0.0.0.255 area 1\n network 10.0.23.0 0.0.0.255 area 0\n network 2.2.2.2 0.0.0.0 area 0\nend',
    R4: 'enable\nconf t\nrouter ospf 1\n router-id 4.4.4.4\n network 10.0.34.0 0.0.0.255 area 0\n network 10.0.45.0 0.0.0.255 area 2\n network 4.4.4.4 0.0.0.0 area 0\nend',
  },
},
// ------------------------------------------------------------------ 5
{
  id: 'lab-5', n: 5, title: 'Stub et totally stubby', module: 'm5', level: 'Intermédiaire', mins: 15,
  brief: `<p>R1 est un petit routeur d'agence dans l'area 1. Sa table est polluée par les routes inter-area et externes (R3 redistribue des statiques).</p>
<p>Objectif : faire de l'area 1 une <b>totally stubby area</b> — R1 ne doit plus connaître que ses routes intra-area et <b>une route par défaut</b>. Fais-le en deux temps (stub, puis totally stubby) et observe la table de R1 à chaque étape. Attention à l'ordre : que se passe-t-il si un seul côté est stub ?</p>`,
  routers: {
    R1: { ifs: { Lo0: lo(1), 'Gi0/0': { ip: '10.0.12.1/24' } }, cfg: base(1, '1.1.1.1', ['10.0.12.0 0.0.0.255 area 1', '1.1.1.1 0.0.0.0 area 1']) },
    R2: { ifs: { Lo0: lo(2), 'Gi0/0': { ip: '10.0.12.2/24' }, 'Gi0/1': { ip: '10.0.23.2/24' } }, cfg: base(1, '2.2.2.2', ['10.0.12.0 0.0.0.255 area 1', '10.0.23.0 0.0.0.255 area 0', '2.2.2.2 0.0.0.0 area 0']) },
    R3: { ifs: { Lo0: lo(3), 'Gi0/0': { ip: '10.0.23.3/24' }, 'Gi0/1': { ip: '192.0.2.1/24', up: true, desc: 'vers partenaire' } }, cfg: base(1, '3.3.3.3', ['10.0.23.0 0.0.0.255 area 0', '3.3.3.3 0.0.0.0 area 0']) + '\n redistribute static subnets\nip route 172.16.1.0 255.255.255.0 192.0.2.254\nip route 172.16.2.0 255.255.255.0 192.0.2.254\nip route 172.16.3.0 255.255.255.0 192.0.2.254' },
  },
  links: [['R1:Gi0/0', 'R2:Gi0/0'], ['R2:Gi0/1', 'R3:Gi0/0']],
  stubs: [{ r: 'R3', ifn: 'Gi0/1', label: 'Partenaire 192.0.2.0/24' }],
  pos: { R1: [110, 150], R2: [370, 150], R3: [610, 150] },
  areas: [{ label: 'Area 1', x: 30, y: 50, w: 380, h: 200, a: '1' }, { label: 'Area 0', x: 330, y: 30, w: 400, h: 240, a: '0' }],
  objectives: [
    { t: 'Adjacence R1 ↔ R2 toujours FULL', c: (L, A) => A.nbr(L, 'R1', 'R2') === 'FULL' },
    { t: 'R1 n\'a plus aucune route O E2', c: (L, A) => !A.routes(L, 'R1').some(e => e.code === 'O E2') },
    { t: 'R1 a une route par défaut O*IA', c: (L, A) => A.route(L, 'R1', '0.0.0.0/0')?.code === 'O IA' },
    { t: 'R1 n\'a aucune autre route inter-area que la défaut', c: (L, A) => !A.routes(L, 'R1').some(e => e.code === 'O IA' && e.m !== 0) },
    { t: 'R1 joint toujours 3.3.3.3 (via la défaut)', c: (L, A) => A.ping(L, 'R1', '3.3.3.3', '1.1.1.1') },
  ],
  hints: [
    '<code>area 1 stub</code> doit être configuré sur <b>tous</b> les routeurs de l\'area : le flag E du Hello doit correspondre.',
    'Une stub area bloque les LSA 5 et 4 ; l\'ABR injecte une défaut en LSA 3. Les LSA 3 « normaux » passent encore.',
    'Pour totally stubby, ajoute <code>no-summary</code> <b>sur l\'ABR uniquement</b> : <code>area 1 stub no-summary</code>.',
  ],
  solution: {
    R1: 'enable\nconf t\nrouter ospf 1\n area 1 stub\nend',
    R2: 'enable\nconf t\nrouter ospf 1\n area 1 stub no-summary\nend',
  },
},
// ------------------------------------------------------------------ 6
{
  id: 'lab-6', n: 6, title: 'NSSA : importer sans tout accepter', module: 'm5', level: 'Avancé', mins: 20,
  brief: `<p>L'area 2 héberge R1, qui redistribue les réseaux d'un site partenaire (192.168.10.0/24 et 192.168.20.0/24). Le backbone (R3) redistribue de son côté 172.20.0.0/16.</p>
<p>On veut que <b>l'area 2 bloque les externes du reste du domaine</b> mais <b>puisse toujours exporter ses propres externes</b> : c'est une <b>NSSA</b>. R1 doit en plus recevoir une route par défaut de l'ABR.</p>`,
  routers: {
    R1: { ifs: { Lo0: lo(1), 'Gi0/0': { ip: '10.0.12.1/24' }, 'Gi0/1': { ip: '198.51.100.1/24', up: true } }, cfg: base(1, '1.1.1.1', ['10.0.12.0 0.0.0.255 area 2', '1.1.1.1 0.0.0.0 area 2']) + '\n redistribute static subnets\nip route 192.168.10.0 255.255.255.0 198.51.100.254\nip route 192.168.20.0 255.255.255.0 198.51.100.254' },
    R2: { ifs: { Lo0: lo(2), 'Gi0/0': { ip: '10.0.12.2/24' }, 'Gi0/1': { ip: '10.0.23.2/24' } }, cfg: base(1, '2.2.2.2', ['10.0.12.0 0.0.0.255 area 2', '10.0.23.0 0.0.0.255 area 0', '2.2.2.2 0.0.0.0 area 0']) },
    R3: { ifs: { Lo0: lo(3), 'Gi0/0': { ip: '10.0.23.3/24' }, 'Gi0/1': { ip: '203.0.113.1/24', up: true } }, cfg: base(1, '3.3.3.3', ['10.0.23.0 0.0.0.255 area 0', '3.3.3.3 0.0.0.0 area 0']) + '\n redistribute static subnets\nip route 172.20.0.0 255.255.0.0 203.0.113.254' },
  },
  links: [['R1:Gi0/0', 'R2:Gi0/0'], ['R2:Gi0/1', 'R3:Gi0/0']],
  stubs: [{ r: 'R1', ifn: 'Gi0/1', label: 'Partenaire (192.168.x)' }, { r: 'R3', ifn: 'Gi0/1', label: 'Externe 172.20.0.0/16' }],
  pos: { R1: [130, 150], R2: [380, 150], R3: [620, 150] },
  areas: [{ label: 'Area 2', x: 30, y: 50, w: 390, h: 200, a: '2' }, { label: 'Area 0', x: 340, y: 30, w: 390, h: 240, a: '0' }],
  objectives: [
    { t: 'R1 ↔ R2 en FULL (area 2 NSSA des deux côtés)', c: (L, A) => A.nbr(L, 'R1', 'R2') === 'FULL' && A.oif(L, 'R1', 'Gi0/0')?.atype === 'nssa' },
    { t: 'R1 ne connaît plus 172.20.0.0/16', c: (L, A) => !A.route(L, 'R1', '172.20.0.0/16') },
    { t: 'R2 voit 192.168.10.0/24 en O N2 (LSA 7)', c: (L, A) => A.route(L, 'R2', '192.168.10.0/24')?.code === 'O N2' },
    { t: 'R3 voit 192.168.10.0/24 en O E2 (traduit 7→5 par R2)', c: (L, A) => A.route(L, 'R3', '192.168.10.0/24')?.code === 'O E2' },
    { t: 'R1 reçoit une défaut O*N2 de l\'ABR', c: (L, A) => A.route(L, 'R1', '0.0.0.0/0')?.code === 'O N2' },
  ],
  hints: [
    '<code>area 2 nssa</code> sur R1 <b>et</b> R2 (le N-bit du Hello doit correspondre).',
    'Une NSSA n\'injecte pas de défaut automatiquement (contrairement à une stub). Sur l\'ABR : <code>area 2 nssa default-information-originate</code>.',
    'Compare <code>show ip ospf database nssa-external</code> sur R2 et <code>show ip ospf database external</code> sur R3 : regarde le Forward Address.',
  ],
  solution: {
    R1: 'enable\nconf t\nrouter ospf 1\n area 2 nssa\nend',
    R2: 'enable\nconf t\nrouter ospf 1\n area 2 nssa default-information-originate\nend',
  },
},
// ------------------------------------------------------------------ 7
{
  id: 'lab-7', n: 7, title: 'Résumé de routes : area range et summary-address', module: 'm7', level: 'Avancé', mins: 15,
  brief: `<p>L'area 1 contient quatre /24 contigus (10.1.0.0 à 10.1.3.0) portés par des loopbacks de R1. R3 redistribue quatre /24 externes (172.16.0.0 à 172.16.3.0).</p>
<p><b>Résume chaque bloc en un seul /22</b> : les routes internes sur l'ABR, les externes sur l'ASBR. Retiens <i>qui</i> peut résumer <i>quoi</i>.</p>`,
  routers: {
    R1: { ifs: { Lo0: lo(1), Lo1: { ip: '10.1.0.1/24' }, Lo2: { ip: '10.1.1.1/24' }, Lo3: { ip: '10.1.2.1/24' }, Lo4: { ip: '10.1.3.1/24' }, 'Gi0/0': { ip: '10.0.12.1/24' } },
      cfg: base(1, '1.1.1.1', ['10.0.12.0 0.0.0.255 area 1', '10.1.0.0 0.0.3.255 area 1', '1.1.1.1 0.0.0.0 area 1']) + ['Lo1', 'Lo2', 'Lo3', 'Lo4'].map(i => `\ninterface ${i}\n ip ospf network point-to-point`).join('') },
    R2: { ifs: { Lo0: lo(2), 'Gi0/0': { ip: '10.0.12.2/24' }, 'Gi0/1': { ip: '10.0.23.2/24' } }, cfg: base(1, '2.2.2.2', ['10.0.12.0 0.0.0.255 area 1', '10.0.23.0 0.0.0.255 area 0', '2.2.2.2 0.0.0.0 area 0']) },
    R3: { ifs: { Lo0: lo(3), 'Gi0/0': { ip: '10.0.23.3/24' }, 'Gi0/1': { ip: '192.0.2.1/24', up: true } }, cfg: base(1, '3.3.3.3', ['10.0.23.0 0.0.0.255 area 0', '3.3.3.3 0.0.0.0 area 0']) + '\n redistribute static subnets\n' + [0, 1, 2, 3].map(n => `ip route 172.16.${n}.0 255.255.255.0 192.0.2.254`).join('\n') },
  },
  links: [['R1:Gi0/0', 'R2:Gi0/0'], ['R2:Gi0/1', 'R3:Gi0/0']],
  stubs: [{ r: 'R3', ifn: 'Gi0/1', label: 'Externes 172.16.0–3.0/24' }],
  pos: { R1: [120, 150], R2: [380, 150], R3: [620, 150] },
  areas: [{ label: 'Area 1 — 10.1.0.0–10.1.3.0/24', x: 25, y: 50, w: 400, h: 200, a: '1' }, { label: 'Area 0', x: 340, y: 30, w: 390, h: 240, a: '0' }],
  objectives: [
    { t: 'R3 apprend 10.1.0.0/22 en O IA', c: (L, A) => A.route(L, 'R3', '10.1.0.0/22')?.code === 'O IA' },
    { t: 'R3 n\'a plus les /24 de 10.1.x.0', c: (L, A) => !['10.1.0.0/24', '10.1.1.0/24', '10.1.2.0/24', '10.1.3.0/24'].some(p => A.route(L, 'R3', p)) },
    { t: 'R2 installe la route de discard 10.1.0.0/22 → Null0', c: (L, A) => !!A.route(L, 'R2', '10.1.0.0/22')?.null0 },
    { t: 'R1 apprend 172.16.0.0/22 en O E2 et plus aucun /24 172.16.x', c: (L, A) => A.route(L, 'R1', '172.16.0.0/22')?.code === 'O E2' && !A.routes(L, 'R1').some(e => A.pk(e.p, e.m).startsWith('172.16.') && e.m === 0xFFFFFF00) },
  ],
  hints: [
    'Les LSA 1/2 ne peuvent pas être résumés à l\'intérieur d\'une area. On résume à la <b>frontière</b> : sur l\'ABR pour l\'inter-area.',
    '<code>area 1 range 10.1.0.0 255.255.252.0</code> sous <code>router ospf</code> de R2.',
    'Les externes se résument sur l\'ASBR (ou l\'ABR NSSA qui traduit) : <code>summary-address 172.16.0.0 255.255.252.0</code> sur R3.',
  ],
  solution: {
    R2: 'enable\nconf t\nrouter ospf 1\n area 1 range 10.1.0.0 255.255.252.0\nend',
    R3: 'enable\nconf t\nrouter ospf 1\n summary-address 172.16.0.0 255.255.252.0\nend',
  },
},
// ------------------------------------------------------------------ 8
{
  id: 'lab-8', n: 8, title: 'Authentification MD5', module: 'm8', level: 'Intermédiaire', mins: 12,
  brief: `<p>La sécurité exige l'authentification cryptographique sur tout le backbone. Active <b>MD5 au niveau de l'area 0</b> sur les trois routeurs, avec la clé <b>1</b> et le mot de passe <b>C1sc0Lab</b> sur chaque interface de transit.</p>
<p>Fais-le routeur par routeur et regarde les adjacences tomber puis remonter : c'est exactement ce qui se passe en production si tu ne planifies pas.</p>`,
  routers: {
    R1: { ifs: { Lo0: lo(1), 'Gi0/0': { ip: '10.0.12.1/24' } }, cfg: base(1, '1.1.1.1', ['10.0.12.0 0.0.0.255 area 0', '1.1.1.1 0.0.0.0 area 0']) },
    R2: { ifs: { Lo0: lo(2), 'Gi0/0': { ip: '10.0.12.2/24' }, 'Gi0/1': { ip: '10.0.23.2/24' } }, cfg: base(1, '2.2.2.2', ['10.0.12.0 0.0.0.255 area 0', '10.0.23.0 0.0.0.255 area 0', '2.2.2.2 0.0.0.0 area 0']) },
    R3: { ifs: { Lo0: lo(3), 'Gi0/0': { ip: '10.0.23.3/24' } }, cfg: base(1, '3.3.3.3', ['10.0.23.0 0.0.0.255 area 0', '3.3.3.3 0.0.0.0 area 0']) },
  },
  links: [['R1:Gi0/0', 'R2:Gi0/0'], ['R2:Gi0/1', 'R3:Gi0/0']],
  pos: { R1: [120, 150], R2: [380, 150], R3: [640, 150] },
  areas: [{ label: 'Area 0 — MD5 obligatoire', x: 40, y: 50, w: 680, h: 200, a: '0' }],
  objectives: [
    { t: 'Toutes les interfaces de transit utilisent MD5', c: (L, A) => [['R1', 'Gi0/0'], ['R2', 'Gi0/0'], ['R2', 'Gi0/1'], ['R3', 'Gi0/0']].every(([r, i]) => A.oif(L, r, i)?.auth === 'md5') },
    { t: 'MD5 est activé au niveau de l\'area 0 sur les 3 routeurs', c: (L, A) => ['R1', 'R2', 'R3'].every(r => A.R(L, r).ospf?.areas['0']?.auth === 'md5') },
    { t: 'R1 ↔ R2 et R2 ↔ R3 en FULL', c: (L, A) => A.nbr(L, 'R1', 'R2') === 'FULL' && A.nbr(L, 'R2', 'R3') === 'FULL' },
    { t: 'R1 joint 3.3.3.3', c: (L, A) => A.ping(L, 'R1', '3.3.3.3', '1.1.1.1') },
  ],
  hints: [
    'Sous <code>router ospf 1</code> : <code>area 0 authentication message-digest</code>.',
    'Sous chaque interface : <code>ip ospf message-digest-key 1 md5 C1sc0Lab</code>.',
    'Pour comprendre une adjacence qui tombe : <code>debug ip ospf adj</code> → « Mismatched Authentication type/Key ».',
  ],
  solution: {
    R1: 'enable\nconf t\nrouter ospf 1\n area 0 authentication message-digest\ninterface g0/0\n ip ospf message-digest-key 1 md5 C1sc0Lab\nend',
    R2: 'enable\nconf t\nrouter ospf 1\n area 0 authentication message-digest\ninterface g0/0\n ip ospf message-digest-key 1 md5 C1sc0Lab\ninterface g0/1\n ip ospf message-digest-key 1 md5 C1sc0Lab\nend',
    R3: 'enable\nconf t\nrouter ospf 1\n area 0 authentication message-digest\ninterface g0/0\n ip ospf message-digest-key 1 md5 C1sc0Lab\nend',
  },
},
// ------------------------------------------------------------------ 9
{
  id: 'lab-9', n: 9, title: 'Coût, bande passante de référence et chemins', module: 'm6', level: 'Intermédiaire', mins: 12,
  brief: `<p>Deux chemins entre R1 et R4 : un par R2 en <b>FastEthernet (100 Mb/s)</b>, un par R3 en <b>GigabitEthernet (1 Gb/s)</b>. Pourtant OSPF fait de l'ECMP sur les deux… Pourquoi ?</p>
<p>Corrige la conception pour que le trafic R1 → 4.4.4.4 passe <b>uniquement par R3</b>, de façon cohérente sur tout le domaine (prévois les liens 10 Gb/s à venir).</p>`,
  routers: {
    R1: { ifs: { Lo0: lo(1), 'Fa0/0': { ip: '10.0.12.1/24' }, 'Gi0/1': { ip: '10.0.13.1/24' } }, cfg: base(1, '1.1.1.1', ['10.0.0.0 0.0.255.255 area 0', '1.1.1.1 0.0.0.0 area 0']) },
    R2: { ifs: { Lo0: lo(2), 'Fa0/0': { ip: '10.0.12.2/24' }, 'Fa0/1': { ip: '10.0.24.2/24' } }, cfg: base(1, '2.2.2.2', ['10.0.0.0 0.0.255.255 area 0', '2.2.2.2 0.0.0.0 area 0']) },
    R3: { ifs: { Lo0: lo(3), 'Gi0/0': { ip: '10.0.13.3/24' }, 'Gi0/1': { ip: '10.0.34.3/24' } }, cfg: base(1, '3.3.3.3', ['10.0.0.0 0.0.255.255 area 0', '3.3.3.3 0.0.0.0 area 0']) },
    R4: { ifs: { Lo0: lo(4), 'Fa0/0': { ip: '10.0.24.4/24' }, 'Gi0/1': { ip: '10.0.34.4/24' } }, cfg: base(1, '4.4.4.4', ['10.0.0.0 0.0.255.255 area 0', '4.4.4.4 0.0.0.0 area 0']) },
  },
  links: [['R1:Fa0/0', 'R2:Fa0/0'], ['R2:Fa0/1', 'R4:Fa0/0'], ['R1:Gi0/1', 'R3:Gi0/0'], ['R3:Gi0/1', 'R4:Gi0/1']],
  pos: { R1: [110, 150], R2: [380, 55], R3: [380, 245], R4: [650, 150] },
  areas: [{ label: 'Area 0', x: 30, y: 10, w: 700, h: 285, a: '0' }],
  objectives: [
    { t: 'Bande passante de référence 10000 Mb/s sur les 4 routeurs', c: (L, A) => ['R1', 'R2', 'R3', 'R4'].every(r => A.R(L, r).ospf?.refbw === 10000) },
    { t: 'R1 → 4.4.4.4/32 : un seul next-hop, via R3 (10.0.13.3)', c: (L, A) => { const e = A.route(L, 'R1', '4.4.4.4/32'); return e && e.nh.length === 1 && A.n2ip(e.nh[0].gw) === '10.0.13.3'; } },
    { t: 'Coût de 4.4.4.4/32 sur R1 = 21', c: (L, A) => A.route(L, 'R1', '4.4.4.4/32')?.cost === 21 },
    { t: 'R4 → 1.1.1.1 passe aussi par R3', c: (L, A) => { const e = A.route(L, 'R4', '1.1.1.1/32'); return e && e.nh.length === 1 && A.n2ip(e.nh[0].gw) === '10.0.34.3'; } },
  ],
  hints: [
    'Coût = bande passante de référence / bande passante de l\'interface. Avec la référence par défaut (100 Mb/s), FastEthernet et GigabitEthernet valent tous les deux… 1.',
    '<code>auto-cost reference-bandwidth 10000</code> sous <code>router ospf</code> — sur <b>tous</b> les routeurs, sinon les coûts deviennent incohérents.',
    'Avec 10 000 : Gi = 10, Fa = 100, loopback = 1. Vérifie avec <code>show ip ospf interface brief</code> et <code>show ip route 4.4.4.4</code>.',
  ],
  solution: Object.fromEntries(['R1', 'R2', 'R3', 'R4'].map(r => [r, 'enable\nconf t\nrouter ospf 1\n auto-cost reference-bandwidth 10000\nend'])),
},
// ------------------------------------------------------------------ 10
{
  id: 'lab-10', n: 10, title: 'Virtual link : rattacher une area isolée', module: 'm5', level: 'Avancé', mins: 15,
  brief: `<p>Suite à une fusion, l'area 2 a été raccordée derrière l'area 1 : elle <b>ne touche pas le backbone</b>. Résultat : R3 n'échange pas de résumés et R4 est isolé.</p>
<p>Crée un <b>virtual link</b> à travers l'area 1 entre R2 et R3 (solution temporaire en attendant un vrai lien backbone).</p>`,
  routers: {
    R1: { ifs: { Lo0: lo(1), 'Gi0/0': { ip: '10.0.12.1/24' } }, cfg: base(1, '1.1.1.1', ['10.0.12.0 0.0.0.255 area 0', '1.1.1.1 0.0.0.0 area 0']) },
    R2: { ifs: { Lo0: lo(2), 'Gi0/0': { ip: '10.0.12.2/24' }, 'Gi0/1': { ip: '10.0.23.2/24' } }, cfg: base(1, '2.2.2.2', ['10.0.12.0 0.0.0.255 area 0', '10.0.23.0 0.0.0.255 area 1', '2.2.2.2 0.0.0.0 area 0']) },
    R3: { ifs: { Lo0: lo(3), 'Gi0/0': { ip: '10.0.23.3/24' }, 'Gi0/1': { ip: '10.0.34.3/24' } }, cfg: base(1, '3.3.3.3', ['10.0.23.0 0.0.0.255 area 1', '10.0.34.0 0.0.0.255 area 2', '3.3.3.3 0.0.0.0 area 1']) },
    R4: { ifs: { Lo0: lo(4), 'Gi0/0': { ip: '10.0.34.4/24' } }, cfg: base(1, '4.4.4.4', ['10.0.34.0 0.0.0.255 area 2', '4.4.4.4 0.0.0.0 area 2']) },
  },
  links: [['R1:Gi0/0', 'R2:Gi0/0'], ['R2:Gi0/1', 'R3:Gi0/0'], ['R3:Gi0/1', 'R4:Gi0/0']],
  pos: { R1: [90, 150], R2: [290, 150], R3: [480, 150], R4: [680, 150] },
  areas: [{ label: 'Area 0', x: 25, y: 55, w: 300, h: 190, a: '0' }, { label: 'Area 1 (transit)', x: 250, y: 35, w: 270, h: 230, a: '1' }, { label: 'Area 2', x: 445, y: 55, w: 300, h: 190, a: '2' }],
  objectives: [
    { t: 'Virtual link R2 ↔ R3 UP', c: (L, A) => A.vl(L, 'R2').some(v => v.up) && A.vl(L, 'R3').some(v => v.up) },
    { t: 'R3 devient ABR (backbone via OSPF_VL0)', c: (L, A) => A.abr(L, 'R3') },
    { t: 'R1 apprend 4.4.4.4/32 en O IA', c: (L, A) => A.route(L, 'R1', '4.4.4.4/32')?.code === 'O IA' },
    { t: 'R4 joint 1.1.1.1', c: (L, A) => A.ping(L, 'R4', '1.1.1.1', '4.4.4.4') },
  ],
  hints: [
    'Toute area non-backbone doit toucher l\'area 0. Un virtual link est un lien logique de l\'area 0 tunnelisé dans une area de transit (jamais stub).',
    'La commande référence le <b>router-ID</b> du pair, pas son adresse IP : <code>area 1 virtual-link 3.3.3.3</code> sur R2.',
    'Symétrique sur R3 : <code>area 1 virtual-link 2.2.2.2</code>. Puis <code>show ip ospf virtual-links</code> et <code>show ip ospf neighbor</code> (interface OSPF_VL0).',
  ],
  solution: {
    R2: 'enable\nconf t\nrouter ospf 1\n area 1 virtual-link 3.3.3.3\nend',
    R3: 'enable\nconf t\nrouter ospf 1\n area 1 virtual-link 2.2.2.2\nend',
  },
},
// ------------------------------------------------------------------ 11
{
  id: 'lab-11', n: 11, title: 'Route par défaut et E1 vs E2', module: 'm6', level: 'Intermédiaire', mins: 10,
  brief: `<p>R1 est le routeur de bordure Internet : il a une statique par défaut vers le FAI. R2 et R3 n'ont aucune défaut.</p>
<p>Fais annoncer la défaut dans OSPF par R1, en <b>type E1</b> pour que le coût interne vers la sortie soit pris en compte (utile le jour où il y aura deux sorties).</p>`,
  routers: {
    R1: { ifs: { Lo0: lo(1), 'Gi0/0': { ip: '10.0.12.1/24' }, 'Gi0/1': { ip: '203.0.113.2/30', up: true, desc: 'FAI' } }, cfg: base(1, '1.1.1.1', ['10.0.12.0 0.0.0.255 area 0', '1.1.1.1 0.0.0.0 area 0']) + '\nip route 0.0.0.0 0.0.0.0 203.0.113.1' },
    R2: { ifs: { Lo0: lo(2), 'Gi0/0': { ip: '10.0.12.2/24' }, 'Gi0/1': { ip: '10.0.23.2/24' } }, cfg: base(1, '2.2.2.2', ['10.0.12.0 0.0.0.255 area 0', '10.0.23.0 0.0.0.255 area 0', '2.2.2.2 0.0.0.0 area 0']) },
    R3: { ifs: { Lo0: lo(3), 'Gi0/0': { ip: '10.0.23.3/24' } }, cfg: base(1, '3.3.3.3', ['10.0.23.0 0.0.0.255 area 0', '3.3.3.3 0.0.0.0 area 0']) },
  },
  links: [['R1:Gi0/0', 'R2:Gi0/0'], ['R2:Gi0/1', 'R3:Gi0/0']],
  stubs: [{ r: 'R1', ifn: 'Gi0/1', label: 'FAI 203.0.113.1' }],
  pos: { R1: [150, 150], R2: [400, 150], R3: [640, 150] },
  areas: [{ label: 'Area 0', x: 40, y: 50, w: 690, h: 200, a: '0' }],
  objectives: [
    { t: 'R1 est ASBR', c: (L, A) => A.asbr(L, 'R1') },
    { t: 'R2 et R3 ont une défaut OSPF', c: (L, A) => !!A.route(L, 'R2', '0.0.0.0/0') && !!A.route(L, 'R3', '0.0.0.0/0') },
    { t: 'La défaut est de type E1 sur R3', c: (L, A) => A.route(L, 'R3', '0.0.0.0/0')?.code === 'O E1' },
    { t: 'Métrique sur R3 > métrique sur R2 (coût interne cumulé)', c: (L, A) => (A.route(L, 'R3', '0.0.0.0/0')?.cost || 0) > (A.route(L, 'R2', '0.0.0.0/0')?.cost || 99) },
  ],
  hints: [
    '<code>redistribute static</code> n\'annonce <b>jamais</b> la défaut. Il faut <code>default-information originate</code>.',
    'Sans <code>always</code>, la défaut n\'est annoncée que si elle existe dans la table de R1 (c\'est le cas ici).',
    'Ajoute <code>metric-type 1</code> : <code>default-information originate metric-type 1</code>.',
  ],
  solution: { R1: 'enable\nconf t\nrouter ospf 1\n default-information originate metric-type 1\nend' },
},
// ------------------------------------------------------------------ 12
{
  id: 'lab-12', n: 12, title: 'Filtrage : LSA 3 vs RIB', module: 'm7', level: 'Avancé', mins: 15,
  brief: `<p>R3 annonce deux réseaux de serveurs : 172.30.1.0/24 (public) et 172.30.2.0/24 (confidentiel). L'agence en area 1 ne doit <b>jamais apprendre 172.30.2.0/24</b>.</p>
<p>Partie 2 : sur R1 seulement, retire 3.3.3.3/32 de la <b>table de routage</b> sans toucher à la LSDB. Compare les deux mécanismes : l'un filtre des LSA, l'autre n'agit que localement sur la RIB.</p>`,
  routers: {
    R1: { ifs: { Lo0: lo(1), 'Gi0/0': { ip: '10.0.12.1/24' } }, cfg: base(1, '1.1.1.1', ['10.0.12.0 0.0.0.255 area 1', '1.1.1.1 0.0.0.0 area 1']) },
    R2: { ifs: { Lo0: lo(2), 'Gi0/0': { ip: '10.0.12.2/24' }, 'Gi0/1': { ip: '10.0.23.2/24' } }, cfg: base(1, '2.2.2.2', ['10.0.12.0 0.0.0.255 area 1', '10.0.23.0 0.0.0.255 area 0', '2.2.2.2 0.0.0.0 area 0']) },
    R3: { ifs: { Lo0: lo(3), Lo1: { ip: '172.30.1.1/24' }, Lo2: { ip: '172.30.2.1/24' }, 'Gi0/0': { ip: '10.0.23.3/24' } }, cfg: base(1, '3.3.3.3', ['10.0.23.0 0.0.0.255 area 0', '3.3.3.3 0.0.0.0 area 0', '172.30.0.0 0.0.255.255 area 0']) + '\ninterface lo1\n ip ospf network point-to-point\ninterface lo2\n ip ospf network point-to-point' },
  },
  links: [['R1:Gi0/0', 'R2:Gi0/0'], ['R2:Gi0/1', 'R3:Gi0/0']],
  pos: { R1: [120, 150], R2: [380, 150], R3: [630, 150] },
  areas: [{ label: 'Area 1 (agence)', x: 30, y: 50, w: 390, h: 200, a: '1' }, { label: 'Area 0', x: 340, y: 30, w: 390, h: 240, a: '0' }],
  objectives: [
    { t: 'La LSDB de l\'area 1 ne contient plus de LSA 3 pour 172.30.2.0/24', c: (L, A) => !(A.area(L, '1')?.r3 || []).some(l => A.pk(l.id, l.mask) === '172.30.2.0/24') },
    { t: 'R1 apprend toujours 172.30.1.0/24', c: (L, A) => A.route(L, 'R1', '172.30.1.0/24')?.code === 'O IA' },
    { t: 'R2 (ABR) garde 172.30.2.0/24 dans sa table', c: (L, A) => !!A.route(L, 'R2', '172.30.2.0/24') },
    { t: 'Partie 2 : 3.3.3.3/32 absent de la RIB de R1…', c: (L, A) => !A.route(L, 'R1', '3.3.3.3/32') },
    { t: '… mais toujours présent dans la LSDB de l\'area 1', c: (L, A) => (A.area(L, '1')?.r3 || []).some(l => A.pk(l.id, l.mask) === '3.3.3.3/32') },
  ],
  hints: [
    'Le filtrage de LSA 3 se fait sur l\'ABR : <code>area 1 filter-list prefix NOM in</code> (« in » = entrant dans l\'area 1).',
    'Prefix-list : <code>ip prefix-list NO-CONF seq 5 deny 172.30.2.0/24</code> puis <code>ip prefix-list NO-CONF seq 10 permit 0.0.0.0/0 le 32</code> (sinon deny implicite !).',
    'Partie 2 sur R1 : une prefix-list qui refuse 3.3.3.3/32 et permet le reste, puis <code>distribute-list prefix NOM in</code> sous <code>router ospf</code>. Vérifie <code>show ip ospf database summary 3.3.3.3</code>.',
  ],
  solution: {
    R2: 'enable\nconf t\nip prefix-list NO-CONF seq 5 deny 172.30.2.0/24\nip prefix-list NO-CONF seq 10 permit 0.0.0.0/0 le 32\nrouter ospf 1\n area 1 filter-list prefix NO-CONF in\nend',
    R1: 'enable\nconf t\nip prefix-list NO-R3 seq 5 deny 3.3.3.3/32\nip prefix-list NO-R3 seq 10 permit 0.0.0.0/0 le 32\nrouter ospf 1\n distribute-list prefix NO-R3 in\nend',
  },
},
// ------------------------------------------------------------------ 13
{
  id: 'lab-13', n: 13, title: 'Le grand incident', module: 'c11', level: 'Avancé', mins: 25,
  brief: `<p>03 h 12. Les agences de l'area 1 et de l'area 2 sont coupées du siège. Le changement de la veille devait : passer l'area 1 en <b>totally stubby</b>, sécuriser le backbone en <b>MD5</b> (clé 1 : <b>C1sc0</b>) et durcir R5 avec <b>passive-interface default</b>.</p>
<p><b>Trois erreurs</b> se sont glissées. Applique la méthode : voisinage, LSDB, table, acheminement.</p>`,
  routers: {
    R1: { ifs: { Lo0: lo(1), 'Gi0/0': { ip: '10.0.12.1/24' } }, cfg: base(1, '1.1.1.1', ['10.0.12.0 0.0.0.255 area 1', '1.1.1.1 0.0.0.0 area 1']) + '\n area 1 stub' },
    R2: { ifs: { Lo0: lo(2), 'Gi0/0': { ip: '10.0.12.2/24' }, 'Gi0/1': { ip: '10.0.23.2/24' } }, cfg: base(1, '2.2.2.2', ['10.0.12.0 0.0.0.255 area 1', '10.0.23.0 0.0.0.255 area 0', '2.2.2.2 0.0.0.0 area 0']) + '\n area 0 authentication message-digest\ninterface g0/1\n ip ospf message-digest-key 1 md5 C1sc0' },
    R3: { ifs: { Lo0: lo(3), 'Gi0/0': { ip: '10.0.23.3/24' }, 'Gi0/1': { ip: '10.0.34.3/24' } }, cfg: base(1, '3.3.3.3', ['10.0.23.0 0.0.0.255 area 0', '10.0.34.0 0.0.0.255 area 0', '3.3.3.3 0.0.0.0 area 0']) + '\n area 0 authentication message-digest\ninterface g0/0\n ip ospf message-digest-key 1 md5 C1sc0\ninterface g0/1\n ip ospf message-digest-key 1 md5 C1sc0' },
    R4: { ifs: { Lo0: lo(4), 'Gi0/0': { ip: '10.0.34.4/24' }, 'Gi0/1': { ip: '10.0.45.4/24' } }, cfg: base(1, '4.4.4.4', ['10.0.34.0 0.0.0.255 area 0', '10.0.45.0 0.0.0.255 area 2', '4.4.4.4 0.0.0.0 area 0']) + '\n area 0 authentication message-digest\ninterface g0/0\n ip ospf message-digest-key 1 md5 Cisc0' },
    R5: { ifs: { Lo0: lo(5), 'Gi0/0': { ip: '10.0.45.5/24' } }, cfg: base(1, '5.5.5.5', ['10.0.45.0 0.0.0.255 area 2', '5.5.5.5 0.0.0.0 area 2']) + '\n passive-interface default' },
  },
  links: [['R1:Gi0/0', 'R2:Gi0/0'], ['R2:Gi0/1', 'R3:Gi0/0'], ['R3:Gi0/1', 'R4:Gi0/0'], ['R4:Gi0/1', 'R5:Gi0/0']],
  pos: { R1: [70, 150], R2: [225, 150], R3: [380, 150], R4: [535, 150], R5: [690, 150] },
  areas: [{ label: 'Area 1', x: 20, y: 60, w: 240, h: 180, a: '1' }, { label: 'Area 0 · MD5', x: 200, y: 40, w: 360, h: 220, a: '0' }, { label: 'Area 2', x: 500, y: 60, w: 240, h: 180, a: '2' }],
  objectives: [
    { t: 'R1 ↔ R2 en FULL', c: (L, A) => A.nbr(L, 'R1', 'R2') === 'FULL' },
    { t: 'R3 ↔ R4 en FULL (MD5 conservé)', c: (L, A) => A.nbr(L, 'R3', 'R4') === 'FULL' && A.oif(L, 'R4', 'Gi0/0')?.auth === 'md5' },
    { t: 'R4 ↔ R5 en FULL, R5 garde passive-interface default', c: (L, A) => A.nbr(L, 'R4', 'R5') === 'FULL' && A.R(L, 'R5').ospf?.pasDef },
    { t: 'L\'area 1 est totally stubby : R1 n\'a qu\'une défaut en O IA', c: (L, A) => A.route(L, 'R1', '0.0.0.0/0')?.code === 'O IA' && !A.routes(L, 'R1').some(e => e.code === 'O IA' && e.m !== 0) },
    { t: 'R1 joint 5.5.5.5 depuis sa loopback', c: (L, A) => A.ping(L, 'R1', '5.5.5.5', '1.1.1.1') },
  ],
  hints: [
    'Commence par <code>show ip ospf neighbor</code> sur R2, R3 et R4 : qui manque ? Puis <code>debug ip ospf hello</code> et <code>debug ip ospf adj</code>.',
    'R1 ↔ R2 : « mismatched Stub/Transit area option bit ». Et la consigne demande du <i>totally</i> stubby…',
    'R3 ↔ R4 : regarde les clés MD5 de près (<code>show run | section interface</code>). R5 : passive-interface default rend <i>toutes</i> les interfaces muettes.',
  ],
  solution: {
    R2: 'enable\nconf t\nrouter ospf 1\n area 1 stub no-summary\nend',
    R4: 'enable\nconf t\ninterface g0/0\n ip ospf message-digest-key 1 md5 C1sc0\nend',
    R5: 'enable\nconf t\nrouter ospf 1\n no passive-interface g0/0\nend',
  },
},
];
G.LABS = LABS;
if (typeof module !== 'undefined') module.exports = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

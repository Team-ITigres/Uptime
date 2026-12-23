/* Uptime — cours ENCL2 : les 8 missions, toutes au terminal IOS XE des commutateurs Catalyst de l'entrepôt.
   Les objectifs lisent l'état calculé par le simulateur : mode opérationnel des trunks, membres des agrégats,
   rôles et états du spanning tree, régions MST, ports protégés, joignabilité réelle.
   Les événements L.ev ne servent qu'aux preuves d'observation (ping). */
(function (G) {
'use strict';
const X = G.EL2, A = X.api;
const safe = f => (L, a) => { try { return !!f(L, a); } catch (e) { return false; } };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const P = (L, d, i) => A.port(L, d, i);

// ================================================================ morceaux de configuration
const LOG = [60, 65, 70, 99];
const VL = 'vlan 60\n name LOGISTIQUE\nvlan 65\n name CONVOYEURS\nvlan 70\n name VIDEO\nvlan 99\n name GESTION\nvlan 999\n name NATIF';
const TRUNK = (ifs, desc, o = {}) => `interface ${ifs}\n description ${desc}\n switchport trunk native vlan ${o.native || 999}\n switchport trunk allowed vlan ${o.allowed || '60,65,70,99'}\n switchport mode trunk\n switchport nonegotiate`;
const ACC = (ifn, v, desc, x = '\n spanning-tree portfast') => `interface ${ifn}\n description ${desc}\n switchport access vlan ${v}\n switchport mode access${x}`;
const HEAD = (n, dom = 'AURORA', mode = 'transparent') => `hostname ${n}\nvtp domain ${dom}\nvtp mode ${mode}\n${VL}`;
// distribution 01 : passerelle de tous les VLAN de l'entrepôt ; 02 : une adresse par VLAN, sans rôle de passerelle ici
const SVI = k => [60, 65, 70, 99].map(v => `interface Vlan${v}\n ip address 10.60.${v}.${k} 255.255.255.0\n no shutdown`).join('\n');
const DIST = (k, extra) => `${HEAD('sw-log0' + k)}\nip routing\n${SVI(k)}\n${extra}`;
const QUAI = (l, k, extra, head) => `${head || HEAD('sw-quai-' + l)}\ninterface Vlan99\n ip address 10.60.99.${k} 255.255.255.0\n no shutdown\nip default-gateway 10.60.99.1\n${extra}`;
const REGION = (name, rev, i1 = '60,99', i2 = '65,70') => `spanning-tree mode mst\nspanning-tree mst configuration\n name ${name}\n revision ${rev}\n instance 1 vlan ${i1}\n instance 2 vlan ${i2}\n exit`;
// quatre liens montants : chaque commutateur de quai est relié aux deux distributions
const SQ = [['sw-log01', 'Te1/1/1', 'sw-quai-a', 'Te1/1/1'], ['sw-log01', 'Te1/1/2', 'sw-quai-b', 'Te1/1/1'], ['sw-log02', 'Te1/1/1', 'sw-quai-a', 'Te1/1/2'], ['sw-log02', 'Te1/1/2', 'sw-quai-b', 'Te1/1/2']];
const SQP = { 'sw-log01': [230, 70], 'sw-log02': [530, 70], 'sw-quai-a': [230, 205], 'sw-quai-b': [530, 205] };
const FOUR = ['sw-log01', 'sw-log02', 'sw-quai-a', 'sw-quai-b'];

const forced = (L, d, i) => { const p = P(L, d, i); return p.mode === 'trunk' && p.nonego && A.oper(L, d, i) === 'trunk'; };
const clean = (L, d, i) => { const p = P(L, d, i); return p.mode === 'trunk' && p.native === 999 && eq(p.allowed, LOG); };
const seen = (L, d, ip) => A.pinged(L, d, ip) && A.ping(L, d, ip);
const bundled = (L, d, po, mem) => { const s = A.po(L, d, po); return !!s && s.up && Object.keys(s.mem).length === mem.length && mem.every(m => s.mem[m] === 'P'); };
const lacp = (L, d, mem) => mem.every(m => P(L, d, m).cg && P(L, d, m).cg.mode === 'active');
const rootV = (L, v, dn, all) => all.every(d => A.rootOf(L, d, v) === dn);
const isPortRole = (L, d, i, v, role) => { const x = A.role(L, d, i, v); return !!x && x.role === role && !x.inc; };
const sameRegion = (L, ds, name, rev) => ds.every(d => { const s = A.D(L, d).stp, m = s.mst; return s.mode === 'mst' && m.name === name && m.rev === rev && eq(m.map[1], [60, 99]) && eq(m.map[2], [65, 70]) && A.region(L, d) === A.region(L, ds[0]); });
const savedAll = (L, ds) => ds.every(d => A.saved(L, d));

G.LABS = [
// =================================================================== 1
{
  id: 'encl2-1', n: 1, title: 'Le trunk qui ne négocie plus', level: 'Fondation', mins: 25,
  brief: `<p>Premier matin à l'entrepôt. Depuis la reprise du site, les terminaux de préparation des deux quais ne joignent plus le serveur <code>srv-wms01</code>. L'ancien prestataire comptait sur la négociation automatique des trunks.</p>
<ul><li>Lien <b>A</b> : <code>sw-log01 Te1/1/1</code> vers <code>sw-quai-a Te1/1/1</code> ;</li>
<li>Lien <b>B</b> : <code>sw-log01 Te1/1/2</code> vers <code>sw-quai-b Te1/1/1</code>.</li></ul>
<p>Trouve <b>pourquoi</b> chacun ne monte pas en trunk (les deux causes sont différentes), puis applique la règle d'Aurora : trunk <b>statique</b>, DTP <b>coupé</b>, aux deux extrémités. Range aussi <code>sw-quai-a</code> dans le domaine VTP <code>AURORA</code>, en mode <b>transparent</b>. Le VLAN natif et la liste des VLAN autorisés seront l'affaire de la mission suivante : n'y touche pas.</p>
<p>Preuve attendue : depuis <code>sw-log01</code>, un ping vers <code>10.60.60.21</code> (quai A) et <code>10.60.60.22</code> (quai B). Enregistre les trois configurations.</p>`,
  routers: { 'sw-log01': {}, 'sw-quai-a': {}, 'sw-quai-b': {} }, firstWindow: 'topo', vlan: 60,
  net: {
    devs: ['sw-log01', 'sw-quai-a', 'sw-quai-b', 'srv-wms01', 'term-quai01', 'term-quai02'],
    links: [['sw-log01', 'Te1/1/1', 'sw-quai-a', 'Te1/1/1'], ['sw-log01', 'Te1/1/2', 'sw-quai-b', 'Te1/1/1'], ['sw-log01', 'Gi1/0/20', 'srv-wms01', 'eth0'], ['sw-quai-a', 'Gi1/0/1', 'term-quai01', 'eth0'], ['sw-quai-b', 'Gi1/0/1', 'term-quai02', 'eth0']],
    cfg: {
      'sw-log01': DIST(1, `${ACC('Gi1/0/20', 60, 'srv-wms01')}\ninterface Te1/1/1\n description sw-quai-a Te1/1/1\n switchport mode dynamic desirable\ninterface Te1/1/2\n description sw-quai-b Te1/1/1\n switchport mode trunk\n switchport nonegotiate`),
      'sw-quai-a': QUAI('a', 11, `${ACC('Gi1/0/1', 60, 'term-quai01')}\ninterface Te1/1/1\n description sw-log01 Te1/1/1`, HEAD('sw-quai-a', 'ENTREPOT-OLD', 'server')),
      'sw-quai-b': QUAI('b', 12, `${ACC('Gi1/0/1', 60, 'term-quai02')}\ninterface Te1/1/1\n description sw-log01 Te1/1/2`),
    },
  },
  pos: { 'sw-log01': [380, 65], 'srv-wms01': [640, 65], 'sw-quai-a': [210, 180], 'sw-quai-b': [550, 180], 'term-quai01': [210, 268], 'term-quai02': [550, 268] },
  objectives: [
    { t: 'Lien A : trunk opérationnel aux deux extrémités', c: safe(L => A.oper(L, 'sw-log01', 'Te1/1/1') === 'trunk' && A.oper(L, 'sw-quai-a', 'Te1/1/1') === 'trunk') },
    { t: 'Lien B : trunk opérationnel aux deux extrémités, sans incohérence de type', c: safe(L => A.oper(L, 'sw-log01', 'Te1/1/2') === 'trunk' && A.oper(L, 'sw-quai-b', 'Te1/1/1') === 'trunk' && !A.inc(L, 'sw-quai-b', 'Te1/1/1')) },
    { t: 'Les quatre ports sont en trunk statique, DTP coupé', c: safe(L => [['sw-log01', 'Te1/1/1'], ['sw-log01', 'Te1/1/2'], ['sw-quai-a', 'Te1/1/1'], ['sw-quai-b', 'Te1/1/1']].every(([d, i]) => forced(L, d, i))) },
    { t: 'sw-quai-a : domaine VTP AURORA, mode transparent, VLAN de l\'entrepôt intacts', c: safe(L => { const d = A.D(L, 'sw-quai-a'); return d.vtp.domain === 'AURORA' && d.vtp.mode === 'transparent' && LOG.every(v => d.vlans[v]); }) },
    { t: 'sw-log01 joint les deux terminaux de quai (ping 10.60.60.21 et 10.60.60.22)', c: safe(L => seen(L, 'sw-log01', '10.60.60.21') && seen(L, 'sw-log01', '10.60.60.22')) },
    { t: 'Les trois configurations sont enregistrées, trunks forcés compris', c: safe(L => savedAll(L, ['sw-log01', 'sw-quai-a', 'sw-quai-b']) && forced(L, 'sw-quai-a', 'Te1/1/1') && forced(L, 'sw-quai-b', 'Te1/1/1')) },
  ],
  hints: [
    'Compare les deux extrémités avant de corriger : <code>show interfaces te1/1/1 switchport</code> donne le mode administratif et le mode opérationnel. <code>show dtp interface te1/1/1</code> dit si des trames DTP arrivent, et combien sont rejetées.',
    'Lien A : le compteur <code>domain mismatches</code> monte. <code>show vtp status</code> des deux côtés : les noms de domaine diffèrent, or DTP transporte ce nom. Lien B : un côté est forcé et muet (<code>nonegotiate</code>), l\'autre attend une proposition qui ne viendra jamais.',
    'Sur chaque port de trunk : <code>switchport mode trunk</code>, puis <code>switchport nonegotiate</code> (dans cet ordre : <code>nonegotiate</code> est refusé sur un port encore dynamique).',
    'Sur sw-quai-a : <code>vtp mode transparent</code> d\'abord, puis <code>vtp domain AURORA</code>. Depuis sw-log01 : <code>ping 10.60.60.21</code> et <code>ping 10.60.60.22</code>. Termine par <code>write memory</code> sur les trois commutateurs.',
  ],
  solution: {
    'sw-quai-a': `enable
show vtp status
show interfaces te1/1/1 switchport
show dtp interface te1/1/1
configure terminal
vtp mode transparent
vtp domain AURORA
interface te1/1/1
 switchport mode trunk
 switchport nonegotiate
end
write memory`,
    'sw-quai-b': `enable
show interfaces te1/1/1 switchport
show spanning-tree inconsistentports
configure terminal
interface te1/1/1
 switchport mode trunk
 switchport nonegotiate
end
write memory`,
    'sw-log01': `enable
show interfaces trunk
configure terminal
interface te1/1/1
 switchport mode trunk
 switchport nonegotiate
end
show interfaces trunk
ping 10.60.60.21
ping 10.60.60.22
write memory`,
  },
  solOrder: ['sw-quai-a', 'sw-quai-b', 'sw-log01'],
},
// =================================================================== 2
{
  id: 'encl2-2', n: 2, title: 'Quatre listes pour un VLAN perdu', level: 'Fondation', mins: 30,
  brief: `<p>Tous les trunks sont statiques, et pourtant trois tickets restent ouverts :</p>
<ul><li>l'automate <code>api-conv01</code> (VLAN 65, quai A) ne répond plus : le convoyeur est à l'arrêt ;</li>
<li><code>cam-quai02</code> (VLAN 70, quai B) n'enregistre plus sur <code>nvr01</code> ;</li>
<li><code>sw-quai-b</code> n'est plus administrable en <code>10.60.99.12</code>.</li></ul>
<p>La règle d'Aurora pour les trunks de l'entrepôt : natif <code>999</code>, VLAN autorisés <code>60, 65, 70, 99</code> et rien d'autre, <b>identiques des deux côtés</b>. Lis les quatre listes de <code>show interfaces trunk</code> dans l'ordre : le VLAN disparaît toujours à une étape précise, et cette étape te donne la cause.</p>
<p>Prouve le résultat depuis <code>sw-log01</code> par trois pings : <code>10.60.65.11</code>, <code>10.60.70.22</code> et <code>10.60.99.12</code>. Enregistre ce que tu modifies.</p>`,
  routers: { 'sw-log01': {}, 'sw-log02': {}, 'sw-quai-a': {}, 'sw-quai-b': {} }, firstWindow: 'topo', vlan: 70,
  net: {
    devs: ['sw-log01', 'sw-log02', 'sw-quai-a', 'sw-quai-b', 'nvr01', 'api-conv01', 'cam-quai02', 'term-quai01'],
    links: [['sw-log01', 'Te1/1/8', 'sw-log02', 'Te1/1/8'], ['sw-log01', 'Te1/1/1', 'sw-quai-a', 'Te1/1/1'], ['sw-log01', 'Te1/1/2', 'sw-quai-b', 'Te1/1/1'], ['sw-log02', 'Gi1/0/20', 'nvr01', 'eth0'], ['sw-quai-a', 'Gi1/0/2', 'api-conv01', 'eth0'], ['sw-quai-a', 'Gi1/0/1', 'term-quai01', 'eth0'], ['sw-quai-b', 'Gi1/0/3', 'cam-quai02', 'eth0']],
    cfg: {
      'sw-log01': DIST(1, [TRUNK('Te1/1/1', 'sw-quai-a', { allowed: '60,70,99' }), TRUNK('Te1/1/2', 'sw-quai-b'), TRUNK('Te1/1/8', 'sw-log02')].join('\n')),
      'sw-log02': DIST(2, [TRUNK('Te1/1/8', 'sw-log01', { allowed: '60,65,99' }), ACC('Gi1/0/20', 70, 'nvr01')].join('\n')),
      'sw-quai-a': QUAI('a', 11, [TRUNK('Te1/1/1', 'sw-log01'), ACC('Gi1/0/1', 60, 'term-quai01'), ACC('Gi1/0/2', 65, 'api-conv01')].join('\n')),
      'sw-quai-b': QUAI('b', 12, [TRUNK('Te1/1/1', 'sw-log01', { native: 99 }), ACC('Gi1/0/3', 70, 'cam-quai02'), 'vlan 70\n state suspend'].join('\n')),
    },
  },
  pos: { 'sw-log01': [260, 70], 'sw-log02': [540, 70], 'nvr01': [700, 70], 'sw-quai-a': [150, 180], 'sw-quai-b': [440, 180], 'term-quai01': [70, 268], 'api-conv01': [230, 268], 'cam-quai02': [440, 268] },
  objectives: [
    { t: 'VLAN natif 999 aux deux extrémités de chaque trunk : plus aucun port incohérent', c: safe(L => A.native(L) === 0 && [['sw-log01', 'Te1/1/2'], ['sw-quai-b', 'Te1/1/1'], ['sw-log01', 'Te1/1/1'], ['sw-quai-a', 'Te1/1/1'], ['sw-log01', 'Te1/1/8'], ['sw-log02', 'Te1/1/8']].every(([d, i]) => P(L, d, i).native === 999 && !A.inc(L, d, i))) },
    { t: 'Trunk sw-log01 ↔ sw-quai-a : 60, 65, 70, 99 autorisés des deux côtés, pas un de plus', c: safe(L => clean(L, 'sw-log01', 'Te1/1/1') && clean(L, 'sw-quai-a', 'Te1/1/1')) },
    { t: 'Trunk sw-log01 ↔ sw-log02 : 60, 65, 70, 99 autorisés des deux côtés, pas un de plus', c: safe(L => clean(L, 'sw-log01', 'Te1/1/8') && clean(L, 'sw-log02', 'Te1/1/8')) },
    { t: 'Le VLAN 70 est actif sur sw-quai-b et transmis vers sw-log01', c: safe(L => { const v = A.vlan(L, 'sw-quai-b', 70); return !!v && !v.suspended && A.fwd(L, 'sw-quai-b', 'Te1/1/1', 70) && A.fwd(L, 'sw-log01', 'Te1/1/2', 70); }) },
    { t: 'cam-quai02 et nvr01 se joignent à travers les deux trunks', c: safe(L => A.reach(L, 'cam-quai02', 'nvr01')) },
    { t: 'sw-log01 joint api-conv01, cam-quai02 et sw-quai-b (trois pings)', c: safe(L => ['10.60.65.11', '10.60.70.22', '10.60.99.12'].every(ip => seen(L, 'sw-log01', ip))) },
    { t: 'Configurations corrigées enregistrées (sw-log01, sw-log02, sw-quai-b)', c: safe(L => savedAll(L, ['sw-log01', 'sw-log02', 'sw-quai-b']) && clean(L, 'sw-log02', 'Te1/1/8') && P(L, 'sw-quai-b', 'Te1/1/1').native === 999) },
  ],
  hints: [
    'Un ticket à la fois. Pour le VLAN 65 : <code>show interfaces trunk</code> sur sw-log01, deuxième liste (« Vlans allowed on trunk »), ligne Te1/1/1. Compare avec la même ligne sur sw-quai-a.',
    'Pour l\'administration de sw-quai-b : <code>show logging</code> et <code>show spanning-tree inconsistentports</code>. Deux VLAN natifs différents bloquent les <b>deux</b> VLAN concernés, 99 et 999, et rien d\'autre.',
    'Pour la vidéo, il y a deux causes empilées. Sur sw-quai-b, le VLAN 70 est autorisé mais absent de la troisième liste : <code>show vlan brief</code> l\'affiche <code>suspended</code> (<code>vlan 70</code>, <code>state active</code>). Sur sw-log02, il manque dans la deuxième.',
    'Ajoute sans écraser : <code>switchport trunk allowed vlan add 65</code> (sw-log01, te1/1/1) et <code>add 70</code> (sw-log02, te1/1/8). Natif : <code>switchport trunk native vlan 999</code> sur te1/1/1 de sw-quai-b. Puis les trois pings et <code>write memory</code>.',
  ],
  solution: {
    'sw-quai-b': `enable
show interfaces trunk
show vlan brief
show spanning-tree inconsistentports
configure terminal
interface te1/1/1
 switchport trunk native vlan 999
vlan 70
 state active
end
write memory`,
    'sw-log02': `enable
show interfaces te1/1/8 trunk
configure terminal
interface te1/1/8
 switchport trunk allowed vlan add 70
end
write memory`,
    'sw-log01': `enable
show interfaces trunk
show logging
configure terminal
interface te1/1/1
 switchport trunk allowed vlan add 65
end
show interfaces trunk
show spanning-tree inconsistentports
ping 10.60.65.11
ping 10.60.70.22
ping 10.60.99.12
write memory`,
  },
  solOrder: ['sw-quai-b', 'sw-log02', 'sw-log01'],
},
// =================================================================== 3
{
  id: 'encl2-3', n: 3, title: 'Quatre liens, un agrégat', level: 'Intermédiaire', mins: 35,
  brief: `<p>Entre les deux distributions, quatre câbles cuivre <code>Gi1/0/21</code> à <code>Gi1/0/24</code> (même numéro des deux côtés). Ils devraient former <b>un seul</b> agrégat LACP <code>Po1</code> de 4 Gbit/s. <code>show etherchannel summary</code> ne montre pas un seul <code>(P)</code>, et le stock ne se synchronise plus.</p>
<ul><li>Objectif : <code>Po1</code> avec quatre membres <code>(P)</code>, LACP <b>actif</b> des deux côtés ;</li>
<li>configuration de couche 2 identique sur <code>Po1</code> et ses membres : trunk statique, natif 999, VLAN 60, 65, 70, 99 ;</li>
<li>vitesse en négociation automatique partout ;</li>
<li>l'interface <code>Port-channel2</code>, vestige d'un essai, doit disparaître.</li></ul>
<p>Il y a quatre défauts indépendants. Corrige-les un par un en relisant le drapeau de chaque membre : il change à chaque étape. Vérifie avec un ping de <code>sw-log01</code> vers <code>10.60.99.2</code>, puis enregistre.</p>`,
  routers: { 'sw-log01': {}, 'sw-log02': {} }, firstWindow: 'topo', vlan: 60,
  net: {
    devs: ['sw-log01', 'sw-log02', 'srv-wms01', 'nvr01'],
    links: [21, 22, 23, 24].map(k => ['sw-log01', 'Gi1/0/' + k, 'sw-log02', 'Gi1/0/' + k]).concat([['sw-log01', 'Gi1/0/20', 'srv-wms01', 'eth0'], ['sw-log02', 'Gi1/0/20', 'nvr01', 'eth0']]),
    cfg: {
      'sw-log01': DIST(1, [ACC('Gi1/0/20', 60, 'srv-wms01'), TRUNK('range Gi1/0/21 - 24', 'agregat sw-log02'), 'interface range Gi1/0/21 - 23\n channel-group 1 mode passive', 'interface Gi1/0/24\n channel-group 2 mode passive'].join('\n')),
      'sw-log02': DIST(2, [ACC('Gi1/0/20', 70, 'nvr01'), TRUNK('range Gi1/0/21 - 24', 'agregat sw-log01'), 'interface range Gi1/0/21 - 24\n channel-group 1 mode passive', 'interface Gi1/0/22\n speed 100', 'interface Gi1/0/23\n switchport trunk allowed vlan 60,99'].join('\n')),
    },
  },
  pos: { 'sw-log01': [220, 140], 'sw-log02': [540, 140], 'srv-wms01': [70, 240], 'nvr01': [690, 240] },
  objectives: [
    { t: 'Les huit ports négocient en LACP actif', c: safe(L => ['sw-log01', 'sw-log02'].every(d => lacp(L, d, [21, 22, 23, 24].map(k => 'Gi1/0/' + k)))) },
    { t: 'Po1 porte quatre membres (P) sur sw-log01', c: safe(L => bundled(L, 'sw-log01', 'Po1', [21, 22, 23, 24].map(k => 'Gi1/0/' + k))) },
    { t: 'Po1 porte quatre membres (P) sur sw-log02', c: safe(L => bundled(L, 'sw-log02', 'Po1', [21, 22, 23, 24].map(k => 'Gi1/0/' + k))) },
    { t: 'Aucune vitesse forcée, trunk identique sur Po1 et tous ses membres', c: safe(L => ['sw-log01', 'sw-log02'].every(d => ['Po1', 'Gi1/0/21', 'Gi1/0/22', 'Gi1/0/23', 'Gi1/0/24'].every(i => clean(L, d, i) && !P(L, d, i).speed) && A.po(L, d, 'Po1').up)) },
    { t: 'Port-channel2 supprimé de sw-log01, sans port abandonné ni coupé', c: safe(L => !P(L, 'sw-log01', 'Po2') && P(L, 'sw-log01', 'Gi1/0/24').cg.id === 1 && !P(L, 'sw-log01', 'Gi1/0/24').shut) },
    { t: 'Le spanning tree ne voit plus qu\'un lien entre les distributions, et il transmet', c: safe(L => ['sw-log01', 'sw-log02'].every(d => { const t = A.stp(L, d, 60); return t.ports.Po1 && t.ports.Po1.sts === 'FWD' && !Object.keys(t.ports).some(p => /^Gi1\/0\/2[1-4]$/.test(p)); })) },
    { t: 'sw-log01 joint 10.60.99.2, les deux configurations sont enregistrées', c: safe(L => seen(L, 'sw-log01', '10.60.99.2') && savedAll(L, ['sw-log01', 'sw-log02'])) },
  ],
  hints: [
    '<code>show etherchannel summary</code> puis <code>show lacp neighbor</code> des deux côtés : la table des voisins est vide. Deux côtés <code>passive</code> attendent chacun que l\'autre parle : passe les membres en <code>channel-group 1 mode active</code>.',
    'Une fois LACP bavard, <code>show logging</code> nomme les défauts restants : <code>%EC-5-CANNOT_BUNDLE2</code> donne le membre et la raison entre parenthèses (vitesse, « vlan mask »).',
    'Sur sw-log02 : <code>speed auto</code> sur g1/0/22, puis la liste <code>60,65,70,99</code> sur g1/0/23. Sur sw-log01, g1/0/24 est dans le groupe 2 alors que son vis-à-vis est dans le groupe 1.',
    'Déplace d\'abord g1/0/24 (<code>channel-group 1 mode active</code>), <b>puis</b> supprime <code>no interface port-channel 2</code> : dans l\'autre ordre, le port membre se retrouve hors groupe et coupé.',
  ],
  solution: {
    'sw-log02': `enable
show etherchannel summary
show lacp neighbor
show interfaces status
configure terminal
interface range g1/0/21 - 24
 channel-group 1 mode active
interface g1/0/22
 speed auto
interface g1/0/23
 switchport trunk allowed vlan 60,65,70,99
end
write memory`,
    'sw-log01': `enable
show etherchannel summary
show logging
configure terminal
interface range g1/0/21 - 24
 channel-group 1 mode active
exit
no interface port-channel 2
end
show etherchannel summary
show lacp internal
show spanning-tree vlan 60
ping 10.60.99.2
write memory`,
  },
  solOrder: ['sw-log02', 'sw-log01'],
},
// =================================================================== 4
{
  id: 'encl2-4', n: 4, title: 'Trois protocoles pour un entrepôt', level: 'Intermédiaire', mins: 40,
  brief: `<p>L'ancien prestataire a monté chaque agrégat à sa façon. Karim veut <b>un seul</b> protocole, le standard : LACP actif partout.</p>
<ul><li><code>Po1</code>, <code>sw-log01</code> ↔ <code>sw-quai-a</code> (Te1/1/1 et Te1/1/2 des deux côtés) : le quai A est coupé, et <code>sw-log01</code> affiche des ports <code>err-disabled</code> ;</li>
<li><code>Po2</code>, <code>sw-log02</code> ↔ <code>sw-quai-b</code> (Te1/1/1 et Te1/1/2) : PAgP d'un côté, LACP de l'autre ;</li>
<li><code>Po10</code>, <code>sw-log01</code> ↔ <code>sw-log02</code> (Te1/1/6, 7 et 8) : il fonctionne, mais doit garder un lien en réserve.</li></ul>
<p>Pour <code>Po10</code> : <b>deux</b> membres actifs au plus des deux côtés, l'agrégat doit tomber s'il en reste <b>moins de deux</b> (<code>min-links 2</code>, des deux côtés aussi), <code>sw-log01</code> décide (priorité système LACP <code>4096</code>), et la réserve doit être <code>Te1/1/6</code>, la fibre la plus ancienne. Donne donc la priorité de port <code>100</code> à Te1/1/7 et Te1/1/8 sur le commutateur qui décide.</p>
<p>Preuve depuis <code>sw-log01</code> : ping de <code>10.60.60.21</code> (quai A) et <code>10.60.60.22</code> (quai B). Enregistre les quatre configurations.</p>`,
  routers: { 'sw-log01': {}, 'sw-log02': {}, 'sw-quai-a': {}, 'sw-quai-b': {} }, firstWindow: 'topo', vlan: 60,
  net: {
    devs: ['sw-log01', 'sw-log02', 'sw-quai-a', 'sw-quai-b', 'term-quai01', 'term-quai02', 'srv-wms01'],
    links: [['sw-log01', 'Te1/1/1', 'sw-quai-a', 'Te1/1/1'], ['sw-log01', 'Te1/1/2', 'sw-quai-a', 'Te1/1/2'], ['sw-log02', 'Te1/1/1', 'sw-quai-b', 'Te1/1/1'], ['sw-log02', 'Te1/1/2', 'sw-quai-b', 'Te1/1/2'], ...[6, 7, 8].map(k => ['sw-log01', 'Te1/1/' + k, 'sw-log02', 'Te1/1/' + k]), ['sw-log01', 'Gi1/0/20', 'srv-wms01', 'eth0'], ['sw-quai-a', 'Gi1/0/1', 'term-quai01', 'eth0'], ['sw-quai-b', 'Gi1/0/1', 'term-quai02', 'eth0']],
    cfg: {
      'sw-log01': DIST(1, [ACC('Gi1/0/20', 60, 'srv-wms01'), TRUNK('range Te1/1/1 - 2', 'Po1 sw-quai-a'), 'interface range Te1/1/1 - 2\n channel-group 1 mode on', TRUNK('range Te1/1/6 - 8', 'Po10 sw-log02'), 'interface range Te1/1/6 - 8\n channel-group 10 mode active'].join('\n')),
      'sw-log02': DIST(2, [TRUNK('range Te1/1/1 - 2', 'Po2 sw-quai-b'), 'interface range Te1/1/1 - 2\n channel-group 2 mode desirable', TRUNK('range Te1/1/6 - 8', 'Po10 sw-log01'), 'interface range Te1/1/6 - 8\n channel-group 10 mode active'].join('\n')),
      'sw-quai-a': QUAI('a', 11, [ACC('Gi1/0/1', 60, 'term-quai01'), TRUNK('range Te1/1/1 - 2', 'Po1 sw-log01'), 'interface range Te1/1/1 - 2\n channel-group 1 mode active'].join('\n')),
      'sw-quai-b': QUAI('b', 12, [ACC('Gi1/0/1', 60, 'term-quai02'), TRUNK('range Te1/1/1 - 2', 'Po2 sw-log02'), 'interface range Te1/1/1 - 2\n channel-group 2 mode active'].join('\n')),
    },
  },
  pos: { 'sw-log01': [220, 70], 'sw-log02': [540, 70], 'sw-quai-a': [220, 195], 'sw-quai-b': [540, 195], 'srv-wms01': [60, 70], 'term-quai01': [70, 262], 'term-quai02': [690, 262] },
  objectives: [
    { t: 'sw-log01 : plus aucun port err-disabled', c: safe(L => !A.err(L, 'sw-log01', 'Te1/1/1') && !A.err(L, 'sw-log01', 'Te1/1/2') && !P(L, 'sw-log01', 'Te1/1/1').shut) },
    { t: 'Po1 (quai A) : LACP actif des deux côtés, deux membres (P)', c: safe(L => ['sw-log01', 'sw-quai-a'].every(d => lacp(L, d, ['Te1/1/1', 'Te1/1/2']) && bundled(L, d, 'Po1', ['Te1/1/1', 'Te1/1/2']))) },
    { t: 'Po2 (quai B) : LACP actif des deux côtés, deux membres (P)', c: safe(L => ['sw-log02', 'sw-quai-b'].every(d => lacp(L, d, ['Te1/1/1', 'Te1/1/2']) && bundled(L, d, 'Po2', ['Te1/1/1', 'Te1/1/2']))) },
    { t: 'Po10 : deux membres actifs au plus et deux au moins, des deux côtés', c: safe(L => ['sw-log01', 'sw-log02'].every(d => P(L, d, 'Po10').maxb === 2 && P(L, d, 'Po10').minl === 2 && A.po(L, d, 'Po10').up)) },
    { t: 'sw-log01 décide (priorité système 4096) et Te1/1/6 est en réserve (H)', c: safe(L => A.D(L, 'sw-log01').lsp === 4096 && A.po(L, 'sw-log01', 'Po10').decider === 'sw-log01' && A.po(L, 'sw-log01', 'Po10').mem['Te1/1/6'] === 'H' && A.po(L, 'sw-log01', 'Po10').mem['Te1/1/7'] === 'P' && A.po(L, 'sw-log01', 'Po10').mem['Te1/1/8'] === 'P') },
    { t: 'sw-log01 joint les terminaux des deux quais (deux pings)', c: safe(L => seen(L, 'sw-log01', '10.60.60.21') && seen(L, 'sw-log01', '10.60.60.22')) },
    { t: 'Les quatre configurations sont enregistrées, LACP partout', c: safe(L => savedAll(L, FOUR) && lacp(L, 'sw-log01', ['Te1/1/1', 'Te1/1/2']) && lacp(L, 'sw-log02', ['Te1/1/1', 'Te1/1/2'])) },
  ],
  hints: [
    '<code>show interfaces status err-disabled</code> sur sw-log01 : <code>channel-misconfig</code>. Le mode <code>on</code> agrège sans demander, le voisin LACP n\'agrège pas : la garde EtherChannel a coupé. Aligne les modes <b>avant</b> de relancer les ports.',
    'Un groupe ne mélange pas les protocoles : retire les membres (<code>interface range te1/1/1 - 2</code>, <code>no channel-group</code>), puis remets-les avec <code>channel-group 1 mode active</code>. Relance enfin par <code>shutdown</code> / <code>no shutdown</code>.',
    'Même méthode sur sw-log02 pour <code>Po2</code> (<code>desirable</code> est du PAgP). Vérifie avec <code>show etherchannel summary</code> : la colonne Protocol doit afficher LACP partout.',
    'Po10 : sous <code>interface port-channel 10</code>, <code>lacp max-bundle 2</code> et <code>port-channel min-links 2</code> sur <b>les deux</b> distributions. Sur sw-log01 : <code>lacp system-priority 4096</code> en global, puis <code>lacp port-priority 100</code> sur te1/1/7 et te1/1/8. Plus petit = préféré.',
  ],
  solution: {
    'sw-log01': `enable
show interfaces status err-disabled
show etherchannel summary
configure terminal
interface range te1/1/1 - 2
 no channel-group
 channel-group 1 mode active
 shutdown
 no shutdown
exit
lacp system-priority 4096
interface port-channel 10
 lacp max-bundle 2
 port-channel min-links 2
interface range te1/1/7 - 8
 lacp port-priority 100
end
show etherchannel summary
ping 10.60.60.21
ping 10.60.60.22
write memory`,
    'sw-log02': `enable
show etherchannel summary
show pagp neighbor
configure terminal
interface range te1/1/1 - 2
 no channel-group
 channel-group 2 mode active
interface port-channel 10
 lacp max-bundle 2
 port-channel min-links 2
end
show lacp sys-id
write memory`,
    'sw-quai-a': 'enable\nshow etherchannel summary\nwrite memory',
    'sw-quai-b': 'enable\nshow etherchannel summary\nwrite memory',
  },
  solOrder: ['sw-log02', 'sw-quai-a', 'sw-quai-b', 'sw-log01'],
},
// =================================================================== 5
{
  id: 'encl2-5', n: 5, title: 'Placer la racine, choisir les chemins', level: 'Intermédiaire', mins: 40,
  brief: `<p>Le réseau de l'entrepôt fonctionne, mais personne n'a jamais choisi la racine du spanning tree : elle est tombée sur un commutateur de quai, et <code>sw-quai-a</code> tourne encore en <b>PVST+</b> 802.1D.</p>
<ul><li>les quatre commutateurs en <code>rapid-pvst</code> ;</li>
<li><code>sw-log01</code> racine des VLAN <code>60, 99</code>, <code>sw-log02</code> racine des VLAN <code>65, 70</code> ; chacun est le secours de l'autre. Priorités exactes : <code>24576</code> et <code>28672</code> ;</li>
<li>la fibre directe <code>sw-quai-b Te1/1/1</code> traverse une zone de travaux : pour les VLAN <code>60, 99</code>, sw-quai-b doit passer par <code>sw-log02</code> (Te1/1/2) et garder Te1/1/1 en secours. Règle-le par le <b>coût</b> (l'entrepôt compte en méthode <i>short</i> : 2 par lien à 10 Gbit/s) ;</li>
<li>les distributions sont reliées par deux fibres <b>non agrégées</b> (Te1/1/7 et Te1/1/8). Pour les VLAN <code>65, 70</code>, <code>sw-log01</code> doit joindre la racine par <code>Te1/1/8</code>. Règle-le par la <b>priorité de port</b>… sur le bon commutateur ;</li>
<li>les ports des terminaux (<code>Gi1/0/1</code> des deux quais) en PortFast.</li></ul>
<p>Preuve : depuis <code>sw-log01</code>, ping de <code>10.60.60.21</code> et <code>10.60.60.22</code>. Enregistre partout.</p>`,
  routers: { 'sw-log01': {}, 'sw-log02': {}, 'sw-quai-a': {}, 'sw-quai-b': {} }, firstWindow: 'topo', vlan: 60,
  net: {
    devs: [...FOUR, 'term-quai01', 'term-quai02'],
    links: [...SQ, ['sw-log01', 'Te1/1/7', 'sw-log02', 'Te1/1/7'], ['sw-log01', 'Te1/1/8', 'sw-log02', 'Te1/1/8'], ['sw-quai-a', 'Gi1/0/1', 'term-quai01', 'eth0'], ['sw-quai-b', 'Gi1/0/1', 'term-quai02', 'eth0']],
    cfg: {
      'sw-log01': DIST(1, [TRUNK('range Te1/1/1 - 2', 'quais'), TRUNK('range Te1/1/7 - 8', 'sw-log02')].join('\n')),
      'sw-log02': DIST(2, [TRUNK('range Te1/1/1 - 2', 'quais'), TRUNK('range Te1/1/7 - 8', 'sw-log01')].join('\n')),
      'sw-quai-a': QUAI('a', 11, [TRUNK('range Te1/1/1 - 2', 'distributions'), ACC('Gi1/0/1', 60, 'term-quai01', ''), 'spanning-tree mode pvst'].join('\n')),
      'sw-quai-b': QUAI('b', 12, [TRUNK('range Te1/1/1 - 2', 'distributions'), ACC('Gi1/0/1', 60, 'term-quai02', '')].join('\n')),
    },
  },
  pos: { ...SQP, 'term-quai01': [80, 268], 'term-quai02': [680, 268] },
  objectives: [
    { t: 'Les quatre commutateurs en Rapid PVST+', c: safe(L => FOUR.every(d => A.D(L, d).stp.mode === 'rapid-pvst')) },
    { t: 'sw-log01 racine des VLAN 60 et 99 (24576), sw-log02 en secours (28672)', c: safe(L => [60, 99].every(v => rootV(L, v, 'sw-log01', FOUR) && A.D(L, 'sw-log01').stp.prio[v] === 24576 && A.D(L, 'sw-log02').stp.prio[v] === 28672)) },
    { t: 'sw-log02 racine des VLAN 65 et 70 (24576), sw-log01 en secours (28672)', c: safe(L => [65, 70].every(v => rootV(L, v, 'sw-log02', FOUR) && A.D(L, 'sw-log02').stp.prio[v] === 24576 && A.D(L, 'sw-log01').stp.prio[v] === 28672)) },
    { t: 'sw-quai-b, VLAN 60 et 99 : port racine Te1/1/2, Te1/1/1 en Altn', c: safe(L => [60, 99].every(v => isPortRole(L, 'sw-quai-b', 'Te1/1/2', v, 'Root') && isPortRole(L, 'sw-quai-b', 'Te1/1/1', v, 'Altn'))) },
    { t: 'sw-log01, VLAN 65 et 70 : port racine Te1/1/8, sans toucher aux coûts de sw-log01', c: safe(L => [65, 70].every(v => isPortRole(L, 'sw-log01', 'Te1/1/8', v, 'Root')) && ['Te1/1/7', 'Te1/1/8'].every(i => !Object.keys(P(L, 'sw-log01', i).stp.cost).length)) },
    { t: 'Gi1/0/1 des deux quais : port edge qui transmet', c: safe(L => ['sw-quai-a', 'sw-quai-b'].every(d => { const x = A.role(L, d, 'Gi1/0/1', 60); return x.edge && x.sts === 'FWD'; })) },
    { t: 'sw-log01 joint les deux terminaux, les quatre configurations sont enregistrées', c: safe(L => seen(L, 'sw-log01', '10.60.60.21') && seen(L, 'sw-log01', '10.60.60.22') && savedAll(L, FOUR) && A.D(L, 'sw-quai-a').stp.mode === 'rapid-pvst') },
  ],
  hints: [
    '<code>show spanning-tree root</code> sur chaque commutateur : la même adresse MAC partout. <code>show spanning-tree vlan 60</code> sur sw-log01 signale le voisin resté en 802.1D par <code>Peer(STP)</code>. Commence par <code>spanning-tree mode rapid-pvst</code> sur sw-quai-a.',
    'Priorités : <code>spanning-tree vlan 60,99 priority 24576</code> et <code>spanning-tree vlan 65,70 priority 28672</code> sur sw-log01, l\'inverse sur sw-log02. La macro <code>root primary</code> donnerait un résultat voisin, mais ici les valeurs sont imposées.',
    'Le coût s\'ajoute à <b>l\'entrée</b> du port racine : il se règle sur sw-quai-b lui-même. Par sw-log02, le chemin vaut 2 + 2 = 4 : <code>spanning-tree vlan 60,99 cost 10</code> sous te1/1/1 rend le lien direct moins bon.',
    'La priorité de port se compare dans la BPDU <b>reçue</b> : c\'est donc l\'émetteur, sw-log02 (racine de 65 et 70), qui la porte. Sous te1/1/8 : <code>spanning-tree vlan 65,70 port-priority 64</code>. Puis PortFast, les pings et <code>write memory</code>.',
  ],
  solution: {
    'sw-quai-a': `enable
show spanning-tree summary
configure terminal
spanning-tree mode rapid-pvst
interface g1/0/1
 spanning-tree portfast
end
write memory`,
    'sw-log02': `enable
show spanning-tree root
configure terminal
spanning-tree vlan 65,70 priority 24576
spanning-tree vlan 60,99 priority 28672
interface te1/1/8
 spanning-tree vlan 65,70 port-priority 64
end
show spanning-tree bridge
write memory`,
    'sw-quai-b': `enable
show spanning-tree vlan 60
configure terminal
interface te1/1/1
 spanning-tree vlan 60,99 cost 10
interface g1/0/1
 spanning-tree portfast
end
show spanning-tree vlan 60
show spanning-tree blockedports
write memory`,
    'sw-log01': `enable
configure terminal
spanning-tree vlan 60,99 priority 24576
spanning-tree vlan 65,70 priority 28672
end
show spanning-tree root
show spanning-tree vlan 65
ping 10.60.60.21
ping 10.60.60.22
write memory`,
  },
  solOrder: ['sw-quai-a', 'sw-log02', 'sw-quai-b', 'sw-log01'],
},
// =================================================================== 6
{
  id: 'encl2-6', n: 6, title: 'Une seule région pour l\'entrepôt', level: 'Avancé', mins: 45,
  brief: `<p>Karim veut deux arbres au lieu d'un par VLAN. La migration vers <b>MST</b> a commencé hier soir et s'est arrêtée au milieu. Le plan :</p>
<ul><li>région <code>ENTREPOT</code>, révision <code>3</code>, <b>identique</b> sur les quatre commutateurs ;</li>
<li>instance 1 : VLAN 60 et 99 ; instance 2 : VLAN 65 et 70 ;</li>
<li><code>sw-log01</code> racine du CIST (MST0) et de MST1, secours de MST2 ; <code>sw-log02</code> racine de MST2, secours de MST0 et MST1. Priorités <code>24576</code> et <code>28672</code>.</li></ul>
<p>Les deux distributions ont déjà la bonne région, mais aucune priorité. <code>sw-quai-a</code> est en MST… dans une région à lui tout seul. <code>sw-quai-b</code> est encore en Rapid PVST+ : à toi de le configurer de zéro.</p>
<p>Attention à la fin : quand la région sera enfin unifiée, un VLAN tombera. Ce ne sera pas un hasard : MST choisit le chemin d'une <b>instance</b>, sans regarder la liste des VLAN autorisés sur le trunk. Règle d'Aurora : 60, 65, 70 et 99 sur tous les trunks.</p>
<p>Preuve depuis <code>sw-log01</code> : <code>10.60.60.22</code>, <code>10.60.65.11</code> et <code>10.60.65.12</code> répondent. Enregistre partout.</p>`,
  routers: { 'sw-log01': {}, 'sw-log02': {}, 'sw-quai-a': {}, 'sw-quai-b': {} }, firstWindow: 'topo', vlan: 65,
  net: {
    devs: [...FOUR, 'term-quai02', 'api-conv01', 'api-conv02'],
    links: [...SQ, ['sw-log01', 'Te1/1/7', 'sw-log02', 'Te1/1/7'], ['sw-log01', 'Te1/1/8', 'sw-log02', 'Te1/1/8'], ['sw-quai-a', 'Gi1/0/2', 'api-conv01', 'eth0'], ['sw-quai-b', 'Gi1/0/2', 'api-conv02', 'eth0'], ['sw-quai-b', 'Gi1/0/1', 'term-quai02', 'eth0']],
    cfg: {
      'sw-log01': DIST(1, [TRUNK('range Te1/1/1 - 2', 'quais'), TRUNK('range Te1/1/7 - 8', 'Po1 sw-log02'), 'interface range Te1/1/7 - 8\n channel-group 1 mode active', REGION('ENTREPOT', 3)].join('\n')),
      'sw-log02': DIST(2, [TRUNK('range Te1/1/1 - 2', 'quais'), TRUNK('range Te1/1/7 - 8', 'Po1 sw-log01'), 'interface range Te1/1/7 - 8\n channel-group 1 mode active', REGION('ENTREPOT', 3)].join('\n')),
      'sw-quai-a': QUAI('a', 11, [TRUNK('Te1/1/1', 'sw-log01'), TRUNK('Te1/1/2', 'sw-log02', { allowed: '60,99' }), ACC('Gi1/0/2', 65, 'api-conv01'), REGION('Entrepot', 3, '60,99', '65')].join('\n')),
      'sw-quai-b': QUAI('b', 12, [TRUNK('range Te1/1/1 - 2', 'distributions'), ACC('Gi1/0/1', 60, 'term-quai02'), ACC('Gi1/0/2', 65, 'api-conv02')].join('\n')),
    },
  },
  pos: { ...SQP, 'api-conv01': [80, 268], 'api-conv02': [420, 278], 'term-quai02': [695, 262] },
  objectives: [
    { t: 'Les quatre commutateurs en mode MST, région ENTREPOT révision 3, même table d\'instances', c: safe(L => sameRegion(L, FOUR, 'ENTREPOT', 3)) },
    { t: 'Plus aucun port de frontière dans l\'entrepôt', c: safe(L => FOUR.every(d => A.D(L, d).stp.mode === 'mst' && ['Te1/1/1', 'Te1/1/2'].every(i => !A.bnd(L, d, i)))) },
    { t: 'sw-log01 racine du CIST et de MST1 (24576), sw-log02 en secours (28672)', c: safe(L => ['m0', 'm1'].every(k => FOUR.every(d => A.rootKey(L, d, k) === 'sw-log01')) && [0, 1].every(i => A.D(L, 'sw-log01').stp.mst.prio[i] === 24576 && A.D(L, 'sw-log02').stp.mst.prio[i] === 28672)) },
    { t: 'sw-log02 racine de MST2 (24576), sw-log01 en secours (28672)', c: safe(L => FOUR.every(d => A.rootKey(L, d, 'm2') === 'sw-log02') && A.D(L, 'sw-log02').stp.mst.prio[2] === 24576 && A.D(L, 'sw-log01').stp.mst.prio[2] === 28672) },
    { t: 'Trunks alignés : 60, 65, 70 et 99 sur les deux liens montants de sw-quai-a', c: safe(L => clean(L, 'sw-quai-a', 'Te1/1/1') && clean(L, 'sw-quai-a', 'Te1/1/2')) },
    { t: 'sw-log01 joint term-quai02 et les deux automates (trois pings)', c: safe(L => sameRegion(L, FOUR, 'ENTREPOT', 3) && ['10.60.60.22', '10.60.65.11', '10.60.65.12'].every(ip => seen(L, 'sw-log01', ip))) },
    { t: 'Les quatre configurations sont enregistrées', c: safe(L => savedAll(L, FOUR) && A.D(L, 'sw-quai-b').stp.mode === 'mst' && A.D(L, 'sw-log01').stp.mst.prio[0] === 24576) },
  ],
  hints: [
    '<code>show spanning-tree mst configuration</code> sur sw-log01 et sur sw-quai-a, lettre par lettre : la casse du nom compte, et la table des instances aussi. L\'option <code>digest</code> compare la table d\'un coup d\'œil.',
    'Dans <code>spanning-tree mst configuration</code>, rien ne s\'applique avant <code>exit</code>. <code>show pending</code> montre ce qui va partir. Sur sw-quai-b, écris la région d\'abord, puis seulement <code>spanning-tree mode mst</code>.',
    'Sur sw-log01 : <code>spanning-tree mst 0-1 priority 24576</code> et <code>spanning-tree mst 2 priority 28672</code> ; l\'inverse sur sw-log02. Les frontières <code>Bound(RSTP)</code> et <code>Bound(PVST)</code> doivent avoir disparu de <code>show spanning-tree mst</code>.',
    'api-conv01 ne répond plus ? <code>show spanning-tree mst 2</code> sur sw-quai-a : le port racine est Te1/1/2. <code>show interfaces trunk</code> : ce trunk n\'autorise pas le VLAN 65. <code>switchport trunk allowed vlan add 65,70</code>.',
  ],
  solution: {
    'sw-log02': `enable
show spanning-tree mst configuration
configure terminal
spanning-tree mst 2 priority 24576
spanning-tree mst 0-1 priority 28672
end
write memory`,
    'sw-quai-a': `enable
show spanning-tree mst configuration
show spanning-tree mst configuration digest
configure terminal
spanning-tree mst configuration
 name ENTREPOT
 instance 2 vlan 65,70
 show pending
 exit
interface te1/1/2
 switchport trunk allowed vlan add 65,70
end
show spanning-tree mst
write memory`,
    'sw-quai-b': `enable
configure terminal
spanning-tree mst configuration
 name ENTREPOT
 revision 3
 instance 1 vlan 60,99
 instance 2 vlan 65,70
 exit
spanning-tree mode mst
end
show spanning-tree mst configuration digest
write memory`,
    'sw-log01': `enable
configure terminal
spanning-tree mst 0-1 priority 24576
spanning-tree mst 2 priority 28672
end
show spanning-tree mst
ping 10.60.60.22
ping 10.60.65.11
ping 10.60.65.12
write memory`,
  },
  solOrder: ['sw-log02', 'sw-quai-a', 'sw-quai-b', 'sw-log01'],
},
// =================================================================== 7
{
  id: 'encl2-7', n: 7, title: 'La frontière avec Ondalis', level: 'Avancé', mins: 45,
  brief: `<p>Ondalis loue une partie du bâtiment. Son commutateur <code>sw-prepa</code>, en Rapid PVST+, est raccordé à <b>tes deux</b> distributions (port <code>Gi1/0/10</code> de chacune). Le même jour, deux incidents :</p>
<ul><li>les deux ports <code>Gi1/0/10</code> vers sw-prepa sont bloqués dans toutes les instances ;</li>
<li>au quai A, une <b>tempête</b> noie le VLAN 60. Un mini-commutateur de bureau est branché sur <b>deux</b> prises, <code>Gi1/0/5</code> et <code>Gi1/0/6</code>, et quelqu'un y avait coupé les BPDU « pour que ça marche ».</li></ul>
<p>Ce qui est attendu :</p>
<ul><li>sur <code>sw-quai-a</code> : plus aucun BPDU filter ; <code>Gi1/0/1</code>, <code>5</code> et <code>6</code> en PortFast avec BPDU guard ; <code>Gi1/0/6</code> coupé volontairement, <code>Gi1/0/5</code> en service (le PC <code>pc-prepa01</code>, <code>10.60.60.31</code>, doit répondre) ; relance automatique de la cause <code>bpduguard</code> toutes les <code>600</code> secondes ;</li>
<li>sur <code>sw-prepa</code> (Ondalis t'a ouvert l'accès) : retirer la priorité qui fait échouer la simulation PVST ;</li>
<li>sur les deux distributions : <b>root guard</b> sur <code>Gi1/0/10</code>, pour que sw-prepa ne devienne jamais racine.</li></ul>
<p>Preuve depuis <code>sw-log01</code> : ping de <code>10.60.60.31</code> et de <code>10.60.60.21</code>. Enregistre partout.</p>`,
  routers: { 'sw-quai-a': {}, 'sw-log01': {}, 'sw-log02': {}, 'sw-prepa': {} }, firstWindow: 'topo', vlan: 60,
  net: {
    devs: ['sw-log01', 'sw-log02', 'sw-quai-a', 'sw-prepa', 'mini-sw', 'pc-prepa01', 'term-quai01'],
    links: [['sw-log01', 'Te1/1/1', 'sw-quai-a', 'Te1/1/1'], ['sw-log02', 'Te1/1/1', 'sw-quai-a', 'Te1/1/2'], ['sw-log01', 'Te1/1/7', 'sw-log02', 'Te1/1/7'], ['sw-log01', 'Te1/1/8', 'sw-log02', 'Te1/1/8'], ['sw-log01', 'Gi1/0/10', 'sw-prepa', 'Gi1/0/11'], ['sw-log02', 'Gi1/0/10', 'sw-prepa', 'Gi1/0/12'], ['sw-quai-a', 'Gi1/0/5', 'mini-sw', 'p1'], ['sw-quai-a', 'Gi1/0/6', 'mini-sw', 'p2'], ['mini-sw', 'p3', 'pc-prepa01', 'eth0'], ['sw-quai-a', 'Gi1/0/1', 'term-quai01', 'eth0']],
    cfg: {
      'sw-log01': DIST(1, [TRUNK('Te1/1/1', 'sw-quai-a'), TRUNK('range Te1/1/7 - 8', 'Po1 sw-log02'), 'interface range Te1/1/7 - 8\n channel-group 1 mode active', TRUNK('Gi1/0/10', 'sw-prepa (Ondalis)', { allowed: '1,60,99' }), REGION('ENTREPOT', 3), 'spanning-tree mst 0-1 priority 24576\nspanning-tree mst 2 priority 28672'].join('\n')),
      'sw-log02': DIST(2, [TRUNK('Te1/1/1', 'sw-quai-a'), TRUNK('range Te1/1/7 - 8', 'Po1 sw-log01'), 'interface range Te1/1/7 - 8\n channel-group 1 mode active', TRUNK('Gi1/0/10', 'sw-prepa (Ondalis)', { allowed: '1,60,99' }), REGION('ENTREPOT', 3), 'spanning-tree mst 2 priority 24576\nspanning-tree mst 0-1 priority 28672'].join('\n')),
      'sw-quai-a': QUAI('a', 11, [TRUNK('range Te1/1/1 - 2', 'distributions'), ACC('Gi1/0/1', 60, 'term-quai01', ''), ACC('range Gi1/0/5 - 6', 60, 'bureau de preparation', '\n spanning-tree portfast\n spanning-tree bpdufilter enable'), REGION('ENTREPOT', 3)].join('\n')),
      'sw-prepa': `${HEAD('sw-prepa')}\n${TRUNK('range Gi1/0/11 - 12', 'Aurora', { allowed: '1,60,99' })}\nspanning-tree mode rapid-pvst\nspanning-tree vlan 60 priority 4096`,
    },
  },
  pos: { 'sw-log01': [150, 115], 'sw-log02': [610, 115], 'sw-prepa': [380, 38], 'sw-quai-a': [380, 205], 'mini-sw': [150, 225], 'pc-prepa01': [50, 280], 'term-quai01': [620, 270] },
  objectives: [
    { t: 'Plus de tempête, plus aucun BPDU filter sur sw-quai-a', c: safe(L => !A.storm(L).length && Object.values(A.D(L, 'sw-quai-a').ifs).every(i => i.stp.bf !== 'enable')) },
    { t: 'sw-quai-a : Gi1/0/1, 5 et 6 en PortFast avec BPDU guard actif', c: safe(L => { const d = A.D(L, 'sw-quai-a'); return ['Gi1/0/1', 'Gi1/0/5', 'Gi1/0/6'].every(i => { const s = d.ifs[i].stp; const pf = s.pf === 'edge' || (d.stp.pfDef && s.pf !== 'disable'); return pf && (s.bg === 'enable' || (d.stp.bgDef && s.bg !== 'disable')); }); }) },
    { t: 'Gi1/0/6 coupé volontairement, Gi1/0/5 en service', c: safe(L => { const a = P(L, 'sw-quai-a', 'Gi1/0/5'), b = P(L, 'sw-quai-a', 'Gi1/0/6'); return b.shut && !b.err && !a.shut && !a.err; }) },
    { t: 'Relance automatique de bpduguard toutes les 600 secondes', c: safe(L => { const e = A.D(L, 'sw-quai-a').err; return e.causes.includes('bpduguard') && e.interval === 600; }) },
    { t: 'Plus de simulation PVST en échec : Gi1/0/10 des distributions n\'est plus incohérent', c: safe(L => ['sw-log01', 'sw-log02'].every(d => A.bnd(L, d, 'Gi1/0/10') === 'PVST' && !A.sim(L, d, 'Gi1/0/10') && !A.inc(L, d, 'Gi1/0/10'))) },
    { t: 'Root guard sur Gi1/0/10 des deux distributions, sw-log01 toujours racine du CIST', c: safe(L => ['sw-log01', 'sw-log02'].every(d => P(L, d, 'Gi1/0/10').stp.guard === 'root') && A.rootKey(L, 'sw-log02', 'm0') === 'sw-log01' && A.rootOf(L, 'sw-prepa', 60) === 'sw-log01') },
    { t: 'sw-log01 joint pc-prepa01 et term-quai01, les quatre configurations sont enregistrées', c: safe(L => seen(L, 'sw-log01', '10.60.60.31') && seen(L, 'sw-log01', '10.60.60.21') && savedAll(L, ['sw-log01', 'sw-log02', 'sw-quai-a', 'sw-prepa'])) },
  ],
  hints: [
    'La tempête d\'abord. <code>show running-config interface g1/0/5</code> : <code>bpdufilter enable</code>, le port n\'envoie ni n\'écoute de BPDU, donc STP ne voit pas la boucle. Mets BPDU guard <b>avant</b> de retirer le filtre : les deux ports tomberont en err-disabled, et c\'est ce que tu veux.',
    'Coupe <code>g1/0/6</code> (<code>shutdown</code>), puis relance <code>g1/0/5</code> (<code>shutdown</code>, <code>no shutdown</code>) : avec un seul câble, le mini-commutateur ne renvoie plus tes BPDU. Relance automatique : <code>errdisable recovery cause bpduguard</code> et <code>errdisable recovery interval 600</code>.',
    'Sur sw-log01, <code>show logging | include PVST</code> : la BPDU du VLAN 60 annonce une racine meilleure que celle du CIST. Sur sw-prepa : <code>show spanning-tree vlan 60</code>, puis <code>no spanning-tree vlan 60 priority</code>.',
    'Root guard, sur les deux distributions : <code>interface g1/0/10</code>, <code>spanning-tree guard root</code>. Contrôle avec <code>show spanning-tree inconsistentports</code> (zéro port) et <code>show spanning-tree mst 0</code>, puis les pings et <code>write memory</code>.',
  ],
  solution: {
    'sw-quai-a': `enable
show logging
show running-config interface g1/0/5
configure terminal
interface g1/0/1
 spanning-tree portfast
interface range g1/0/5 - 6
 spanning-tree bpduguard enable
 no spanning-tree bpdufilter
exit
spanning-tree portfast bpduguard default
errdisable recovery cause bpduguard
errdisable recovery interval 600
interface g1/0/6
 shutdown
interface g1/0/5
 shutdown
 no shutdown
end
show errdisable recovery
show spanning-tree interface g1/0/5 detail
write memory`,
    'sw-prepa': `enable
show spanning-tree vlan 60
configure terminal
no spanning-tree vlan 60 priority
end
write memory`,
    'sw-log02': `enable
show spanning-tree inconsistentports
configure terminal
interface g1/0/10
 spanning-tree guard root
end
write memory`,
    'sw-log01': `enable
show logging | include PVST
configure terminal
interface g1/0/10
 spanning-tree guard root
end
show spanning-tree mst 0
show spanning-tree inconsistentports
ping 10.60.60.31
ping 10.60.60.21
write memory`,
  },
  solOrder: ['sw-quai-a', 'sw-prepa', 'sw-log02', 'sw-log01'],
},
// =================================================================== 8
{
  id: 'encl2-8', n: 8, title: 'Boss : la nuit de l\'inventaire', level: 'Avancé', mins: 50,
  brief: `<p>22 h. L'inventaire annuel commence à 23 h et une « petite intervention » de l'après-midi a laissé l'entrepôt en vrac. Aucun plan de reprise, seulement l'état cible :</p>
<ul><li><code>Po1</code> entre les distributions (Te1/1/7 et Te1/1/8) : LACP actif, deux membres <code>(P)</code> ;</li>
<li>tous les trunks entre les quatre commutateurs d'Aurora : <b>statiques, sans DTP</b>, natif 999, VLAN 60, 65, 70, 99 ;</li>
<li>MST, région <code>ENTREPOT</code> révision <code>3</code> partout (instance 1 : 60, 99 ; instance 2 : 65, 70), <code>sw-log01</code> racine du CIST et de MST1, <code>sw-log02</code> racine de MST2 ;</li>
<li><code>sw-prepa</code> (Ondalis, port <code>Gi1/0/24</code> de sw-quai-b) s'annonce racine de tout, et tu n'y as <b>pas</b> accès ce soir. Il doit être tenu à distance par le mécanisme qui lui interdit la racine <b>sans couper le port</b> ;</li>
<li>le terminal <code>term-quai01</code> (sw-quai-a, Gi1/0/1) est à remettre en service, avec PortFast et BPDU guard.</li></ul>
<p>Six défauts, trois niveaux : liens et agrégats, trunks, puis spanning tree. Remonte dans cet ordre. Preuve finale depuis <code>sw-log01</code> : <code>10.60.60.21</code>, <code>10.60.65.12</code> et <code>10.60.99.12</code>.</p>`,
  routers: { 'sw-log01': {}, 'sw-log02': {}, 'sw-quai-a': {}, 'sw-quai-b': {} }, firstWindow: 'topo', vlan: 60,
  net: {
    devs: [...FOUR, 'sw-prepa', 'term-quai01', 'api-conv02', 'srv-wms01'],
    links: [...SQ, ['sw-log01', 'Te1/1/7', 'sw-log02', 'Te1/1/7'], ['sw-log01', 'Te1/1/8', 'sw-log02', 'Te1/1/8'], ['sw-quai-b', 'Gi1/0/24', 'sw-prepa', 'Gi1/0/11'], ['sw-quai-a', 'Gi1/0/1', 'term-quai01', 'eth0'], ['sw-quai-b', 'Gi1/0/2', 'api-conv02', 'eth0'], ['sw-log01', 'Gi1/0/20', 'srv-wms01', 'eth0']],
    cfg: {
      'sw-log01': DIST(1, [ACC('Gi1/0/20', 60, 'srv-wms01'), TRUNK('range Te1/1/1 - 2', 'quais'), TRUNK('range Te1/1/7 - 8', 'Po1 sw-log02'), 'interface range Te1/1/7 - 8\n channel-group 1 mode active', 'interface Te1/1/1\n switchport mode dynamic auto', REGION('ENTREPOT', 3), 'spanning-tree mst 0-1 priority 24576\nspanning-tree mst 2 priority 28672'].join('\n')),
      'sw-log02': DIST(2, [TRUNK('range Te1/1/1 - 2', 'quais'), TRUNK('range Te1/1/7 - 8', 'Po1 sw-log01'), 'interface Te1/1/7\n channel-group 1 mode desirable', 'interface Te1/1/2\n switchport trunk native vlan 99', REGION('ENTREPOT', 3), 'spanning-tree mst 2 priority 24576\nspanning-tree mst 0-1 priority 28672'].join('\n')),
      'sw-quai-a': QUAI('a', 11, [TRUNK('range Te1/1/1 - 2', 'distributions'), 'interface Te1/1/1\n switchport mode dynamic auto', ACC('Gi1/0/1', 60, 'term-quai01', '\n spanning-tree portfast\n spanning-tree bpduguard enable'), REGION('ENTREPOT', 3)].join('\n')),
      'sw-quai-b': QUAI('b', 12, [TRUNK('range Te1/1/1 - 2', 'distributions'), TRUNK('Gi1/0/24', 'sw-prepa (Ondalis)', { allowed: '1,60,99' }), ACC('Gi1/0/2', 65, 'api-conv02'), REGION('ENTREPOT', 2)].join('\n')),
      'sw-prepa': `${HEAD('sw-prepa')}\n${TRUNK('Gi1/0/11', 'Aurora', { allowed: '1,60,99' })}\nspanning-tree mode mst\nspanning-tree mst 0 priority 0`,
    },
  },
  setup: L => { const i = L.D['sw-quai-a'].ifs['Gi1/0/1']; i.err = 'bpduguard'; X.emit(L, 'sw-quai-a', '%SPANTREE-2-BLOCK_BPDUGUARD: Received BPDU on port GigabitEthernet1/0/1 with BPDU Guard enabled. Disabling port.'); X.emit(L, 'sw-quai-a', '%PM-4-ERR_DISABLE: bpduguard error detected on Gi1/0/1, putting Gi1/0/1 in err-disable state'); },
  pos: { ...SQP, 'srv-wms01': [60, 70], 'term-quai01': [75, 268], 'api-conv02': [420, 278], 'sw-prepa': [682, 95] },
  objectives: [
    { t: 'Po1 : LACP actif et deux membres (P) sur les deux distributions', c: safe(L => ['sw-log01', 'sw-log02'].every(d => lacp(L, d, ['Te1/1/7', 'Te1/1/8']) && bundled(L, d, 'Po1', ['Te1/1/7', 'Te1/1/8']))) },
    { t: 'Les huit extrémités des liens vers les quais : trunk statique sans DTP, natif 999, 60, 65, 70, 99', c: safe(L => FOUR.every(d => ['Te1/1/1', 'Te1/1/2'].every(i => forced(L, d, i) && clean(L, d, i)))) },
    { t: 'Une seule région ENTREPOT révision 3 sur les quatre commutateurs', c: safe(L => sameRegion(L, FOUR, 'ENTREPOT', 3)) },
    { t: 'sw-log01 racine du CIST et de MST1, sw-log02 racine de MST2, pour tous', c: safe(L => FOUR.every(d => A.rootKey(L, d, 'm0') === 'sw-log01' && A.rootKey(L, d, 'm1') === 'sw-log01' && A.rootKey(L, d, 'm2') === 'sw-log02')) },
    { t: 'sw-prepa tenu à distance : Gi1/0/24 de sw-quai-b en root-inconsistent, ni coupé ni err-disabled', c: safe(L => { const p = P(L, 'sw-quai-b', 'Gi1/0/24'); return p.stp.guard === 'root' && !p.shut && !p.err && A.inc(L, 'sw-quai-b', 'Gi1/0/24') === 'ROOT'; }) },
    { t: 'Gi1/0/1 de sw-quai-a en service, PortFast et BPDU guard toujours actifs', c: safe(L => { const x = A.role(L, 'sw-quai-a', 'Gi1/0/1', 60); return !!x && x.edge && x.bg && x.sts === 'FWD'; }) },
    { t: 'sw-log01 joint 10.60.60.21, 10.60.65.12 et 10.60.99.12 ; les quatre configurations sont enregistrées', c: safe(L => ['10.60.60.21', '10.60.65.12', '10.60.99.12'].every(ip => seen(L, 'sw-log01', ip)) && savedAll(L, FOUR)) },
  ],
  hints: [
    'Étage 1, les liens : <code>show etherchannel summary</code> sur les deux distributions. sw-log02 n\'a qu\'un membre, et en PAgP. <code>no channel-group</code> sur te1/1/7, puis les deux ports en <code>channel-group 1 mode active</code>.',
    'Étage 2, les trunks : <code>show interfaces trunk</code> sur chaque commutateur. Un lien manque à l\'appel (deux côtés <code>auto</code>), un autre a deux VLAN natifs différents. Les BPDU de MST ne portent pas de numéro de VLAN : aucun port incohérent ne le trahira, seul CDP le crie dans <code>show logging</code>.',
    'Étage 3, le spanning tree : <code>show spanning-tree mst configuration</code> partout (une révision traîne), puis <code>show spanning-tree mst 0</code> : la racine du CIST a une priorité 0. Quel mécanisme bloque un port tant qu\'il reçoit une BPDU supérieure, et le rouvre seul ensuite ?',
    '<code>spanning-tree guard root</code> sur g1/0/24 de sw-quai-b (BPDU guard couperait le port). Sur sw-quai-a, g1/0/1 est err-disabled : la cause a été débranchée, <code>shutdown</code> puis <code>no shutdown</code> suffisent. Finis par les trois pings.',
  ],
  solution: {
    'sw-log02': `enable
show etherchannel summary
show interfaces trunk
configure terminal
interface te1/1/7
 no channel-group
interface range te1/1/7 - 8
 channel-group 1 mode active
interface te1/1/2
 switchport trunk native vlan 999
end
show etherchannel summary
write memory`,
    'sw-quai-a': `enable
show interfaces status err-disabled
show interfaces te1/1/1 switchport
configure terminal
interface te1/1/1
 switchport mode trunk
 switchport nonegotiate
interface g1/0/1
 shutdown
 no shutdown
end
write memory`,
    'sw-quai-b': `enable
show spanning-tree mst configuration
show spanning-tree mst 0
configure terminal
spanning-tree mst configuration
 revision 3
 exit
interface g1/0/24
 spanning-tree guard root
end
show spanning-tree inconsistentports
write memory`,
    'sw-log01': `enable
show interfaces trunk
configure terminal
interface te1/1/1
 switchport mode trunk
 switchport nonegotiate
end
show spanning-tree mst
ping 10.60.60.21
ping 10.60.65.12
ping 10.60.99.12
write memory`,
  },
  solOrder: ['sw-log02', 'sw-quai-a', 'sw-quai-b', 'sw-log01'],
},
];
})(typeof window !== 'undefined' ? window : globalThis);

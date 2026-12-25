/* Uptime — cours EIGRP pour ENARSI : les 8 missions, toutes des pannes au terminal. Chaque objectif interroge l'état calculé
   par sim.js (voisinages, table de topologie, tables de routage, acheminement), jamais la frappe : toute correction valable
   est acceptée, les contournements (route statique, authentification retirée) ne le sont pas. */
(function (G) {
'use strict';
const X = G.NEI;
const lo = n => ({ ip: `10.255.40.${n}/32` });
const all = (list, f) => list.every(f);
const classic = (rid, nets, more = '') => `router eigrp 100\n eigrp router-id ${rid}\n${nets.map(n => ' network ' + n).join('\n')}\n${more}`;
const NETS = ['10.40.0.0 0.1.255.255', '10.255.40.0 0.0.0.255']; // 10.40.0.0 à 10.41.255.255, et les loopbacks
const D = (L, A, rn, list, o) => all(list, p => (A.route(L, rn, p, o) || {}).code === 'D');
const RUN = (L, A, rn, dsts, o) => all(dsts, d => A.reach(L, rn, d, o) && A.ping(L, rn, d, o));

const LABS = [
// ================================================================== 1
{
  id: 'enaeigrp-1', n: 1, title: 'Trois salles, zéro voisin', level: 'Fondation', mins: 25,
  brief: `<p>Lundi, 7 h 50. Une coupure électrique a redémarré les routeurs du Vallon pendant la nuit. Depuis, l'<b>arena</b>, la <b>piscine</b> et la <b>patinoire</b> n'ouvrent plus leurs caisses : le serveur <code>10.41.10.1</code>, derrière <b>va-core</b>, ne répond plus.</p>
<p>Inès, qui gérait ce réseau avant le rachat, t'assure : « va-core n'a pas bougé, il marche depuis des années. Tout est en EIGRP classic, <b>AS 100</b>, réglages d'usine. »</p>
<ul><li>Trouve pourquoi va-core n'a plus aucun voisin. Rien ne dit que la cause soit la même partout.</li>
<li>Rétablis les trois voisinages en corrigeant <b>les salles</b>, pas va-core.</li>
<li>Aucune route statique : le jour où un lien change, elle mentirait.</li></ul>`,
  routers: {
    'va-core': { ifs: { Lo0: lo(1), 'Gi0/0/0': { ip: '10.40.11.1/30', desc: 'vers va-arena' }, 'Gi0/0/1': { ip: '10.40.12.1/30', desc: 'vers va-piscine' }, 'Gi0/0/2': { ip: '10.40.13.1/30', desc: 'vers va-patin' }, 'Gi0/0/3': { ip: '10.41.10.1/24', up: true, desc: 'serveurs' } }, cfg: classic('10.255.40.1', NETS, ' passive-interface Gi0/0/3\n passive-interface Lo0') },
    'va-arena': { ifs: { Lo0: lo(2), 'Gi0/0/0': { ip: '10.40.11.2/30', desc: 'vers va-core' }, 'Gi0/0/1': { ip: '10.41.20.1/24', up: true, desc: 'caisses arena' } }, cfg: classic('10.255.40.2', NETS, ' passive-interface Gi0/0/1\n passive-interface Lo0').replace('eigrp 100', 'eigrp 10') },
    'va-piscine': { ifs: { Lo0: lo(3), 'Gi0/0/0': { ip: '10.40.12.2/30', desc: 'vers va-core' }, 'Gi0/0/1': { ip: '10.41.30.1/24', up: true, desc: 'caisses piscine' } }, cfg: classic('10.255.40.3', NETS, ' metric weights 0 1 1 1 0 0\n passive-interface Gi0/0/1\n passive-interface Lo0') },
    'va-patin': { ifs: { Lo0: lo(4), 'Gi0/0/0': { ip: '10.40.13.6/30', desc: 'vers va-core' }, 'Gi0/0/1': { ip: '10.41.40.1/24', up: true, desc: 'caisses patinoire' } }, cfg: classic('10.255.40.4', NETS, ' passive-interface Gi0/0/1\n passive-interface Lo0') },
  },
  links: [['va-core:Gi0/0/0', 'va-arena:Gi0/0/0', '10.40.11.0/30'], ['va-core:Gi0/0/1', 'va-piscine:Gi0/0/0', '10.40.12.0/30'], ['va-core:Gi0/0/2', 'va-patin:Gi0/0/0', '10.40.13.0/30']],
  stubs: [{ r: 'va-core', label: '10.41.10.0/24 · serveurs' }],
  pos: { 'va-core': [120, 135], 'va-arena': [640, 36], 'va-piscine': [640, 135], 'va-patin': [640, 234] },
  objectives: [
    { t: 'va-arena est voisin de va-core', c: (L, A) => A.nbr(L, 'va-core', 'va-arena', { as: 100 }) },
    { t: 'va-piscine est voisin de va-core', c: (L, A) => A.nbr(L, 'va-core', 'va-piscine', { as: 100 }) },
    { t: 'va-patin est voisin de va-core', c: (L, A) => A.nbr(L, 'va-core', 'va-patin', { as: 100 }) },
    { t: 'va-core apprend les trois réseaux de caisses en EIGRP (10.41.20.0, 10.41.30.0 et 10.41.40.0 /24)', c: (L, A) => D(L, A, 'va-core', ['10.41.20.0/24', '10.41.30.0/24', '10.41.40.0/24']) },
    { t: 'Chaque salle joint le serveur 10.41.10.1 depuis ses caisses, et aucun Hello ne sort vers elles', c: (L, A) => all([['va-arena', '10.41.20.1'], ['va-piscine', '10.41.30.1'], ['va-patin', '10.41.40.1']], ([r, s]) => { const x = A.eif(L, r, 'Gi0/0/1', { as: 100 }); return !!x && x.passive && A.ping(L, r, '10.41.10.1', { src: s }); }) },
    { t: 'va-core est resté tel quel (AS 100, valeurs K d\'usine), sans route statique nulle part', c: (L, A) => { const e = A.eig(L, 'va-core', { as: 100 }); return !!e && e.k.join() === '1,0,1,0,0' && A.R(L, 'va-core').ifs['Gi0/0/2'].ip === '10.40.13.1' && A.noStatic(L) && L.c.rib['va-core||4'].some(r => r.code === 'D'); } },
  ],
  hints: [
    'Commence par va-core : <code>show ip eigrp neighbors</code> est vide, mais <code>show logging</code> ne l\'est pas. Deux salles sur trois se dénoncent dans le journal. La troisième se tait, et ce silence est un indice.',
    'Relis les deux messages mot à mot. L\'un parle de <i>K-value</i>, l\'autre de <i>common subnet</i>. Sur la salle muette, compare <code>show ip protocols</code> avec celui de va-core, ligne par ligne.',
    'La patinoire a une adresse hors du /30 de va-core : il attend <code>10.40.13.2</code>. La piscine a des poids de métrique modifiés. L\'arena n\'utilise pas le même numéro après <i>eigrp</i>.',
    'va-patin : <code>interface g0/0/0</code>, <code>ip address 10.40.13.2 255.255.255.252</code>. va-piscine : <code>router eigrp 100</code>, <code>no metric weights</code>. va-arena : <code>no router eigrp 10</code>, puis recrée <code>router eigrp 100</code> avec ses <code>network</code> et son interface passive.',
  ],
  solution: {
    'va-core': 'enable\nshow ip eigrp neighbors\nshow logging\nshow ip protocols',
    'va-arena': 'enable\nshow ip protocols\nconfigure terminal\nno router eigrp 10\nrouter eigrp 100\n eigrp router-id 10.255.40.2\n network 10.40.0.0 0.1.255.255\n network 10.255.40.0 0.0.0.255\n passive-interface g0/0/1\nend',
    'va-piscine': 'enable\nconfigure terminal\nrouter eigrp 100\n no metric weights\nend\nping 10.41.10.1 source g0/0/1',
    'va-patin': 'enable\nshow ip interface brief\nconfigure terminal\ninterface g0/0/0\n ip address 10.40.13.2 255.255.255.252\nend\nshow ip eigrp neighbors',
  },
  solOrder: ['va-core', 'va-arena', 'va-piscine', 'va-patin'],
},
// ================================================================== 2
{
  id: 'enaeigrp-2', n: 2, title: 'La migration de deux heures du matin', level: 'Intermédiaire', mins: 30,
  brief: `<p>Cette nuit, Ondalis a converti <b>va-nord</b> au <b>named mode</b>. Le compte rendu dit : « migration terminée, configuration propre ». Ce matin, trois appels :</p>
<ul><li>« Au tennis, plus rien ne marche. »</li><li>« À l'arena, ça coupe et ça revient, tout le temps. » Les flux de l'arena vers les serveurs traversent va-nord.</li><li>« L'atelier, au nord (<code>10.41.50.0/24</code>), n'existe plus pour personne. »</li></ul>
<p>Répare <b>va-nord</b> en restant en named mode : pas de retour en arrière. Le LAN de l'atelier doit rester passif. Puis termine le travail : <b>va-tennis</b>, encore en classic, passe lui aussi en named mode sous le nom <code>VALLON</code>, AS 100, sans perdre ni voisin ni réseau.</p>`,
  routers: {
    'va-core': { ifs: { Lo0: lo(1), 'Gi0/0/0': { ip: '10.40.15.1/30', desc: 'vers va-nord' }, 'Gi0/0/3': { ip: '10.41.10.1/24', up: true, desc: 'serveurs' } }, cfg: classic('10.255.40.1', NETS, ' passive-interface Gi0/0/3') },
    'va-nord': { ifs: { Lo0: lo(5), 'Gi0/0/0': { ip: '10.40.15.2/30', desc: 'vers va-core' }, 'Gi0/0/1': { ip: '10.40.52.1/30', desc: 'vers va-arena' }, 'Gi0/0/2': { ip: '10.40.56.1/30', desc: 'vers va-tennis' }, 'Gi0/0/3': { ip: '10.41.50.1/24', up: true, desc: 'atelier' } },
      cfg: 'router eigrp VALLON\n address-family ipv4 unicast autonomous-system 100\n af-interface default\n passive-interface\n exit-af-interface\n af-interface Gi0/0/0\n no passive-interface\n exit-af-interface\n af-interface Gi0/0/1\n no passive-interface\n hello-interval 20\n exit-af-interface\n network 10.40.0.0 0.0.255.255\n network 10.255.40.5 0.0.0.0\n eigrp router-id 10.255.40.5' },
    'va-arena': { ifs: { Lo0: lo(2), 'Gi0/0/0': { ip: '10.40.52.2/30', desc: 'vers va-nord' }, 'Gi0/0/1': { ip: '10.41.20.1/24', up: true, desc: 'caisses arena' } }, cfg: classic('10.255.40.2', NETS, ' passive-interface Gi0/0/1') },
    'va-tennis': { ifs: { Lo0: lo(6), 'Gi0/0/0': { ip: '10.40.56.2/30', desc: 'vers va-nord' }, 'Gi0/0/1': { ip: '10.41.60.1/24', up: true, desc: 'club-house' } }, cfg: classic('10.255.40.6', NETS, ' passive-interface Gi0/0/1') },
  },
  links: [['va-core:Gi0/0/0', 'va-nord:Gi0/0/0', '10.40.15.0/30'], ['va-nord:Gi0/0/1', 'va-arena:Gi0/0/0', '10.40.52.0/30'], ['va-nord:Gi0/0/2', 'va-tennis:Gi0/0/0', '10.40.56.0/30']],
  stubs: [{ r: 'va-core', label: '10.41.10.0/24' }, { r: 'va-nord', label: '10.41.50.0/24 · atelier' }],
  pos: { 'va-core': [100, 140], 'va-nord': [370, 140], 'va-arena': [650, 60], 'va-tennis': [650, 220] },
  objectives: [
    { t: 'va-nord est voisin de va-tennis', c: (L, A) => A.nbr(L, 'va-nord', 'va-tennis', { as: 100 }) },
    { t: 'Le voisinage va-nord – va-arena tient : le hold time annoncé dépasse le Hello, des deux côtés', c: (L, A) => A.nbr(L, 'va-nord', 'va-arena') && all([['va-nord', 'Gi0/0/1'], ['va-arena', 'Gi0/0/0']], ([r, i]) => { const x = A.eif(L, r, i); return !!x && x.s.hold > x.s.hello; }) },
    { t: 'L\'atelier 10.41.50.0/24 est annoncé, sans Hello vers ses postes', c: (L, A) => { const x = A.eif(L, 'va-nord', 'Gi0/0/3'); return !!x && x.passive && D(L, A, 'va-core', ['10.41.50.0/24']); } },
    { t: 'va-tennis est en named mode (VALLON, AS 100), LAN toujours passif', c: (L, A) => { const r = A.R(L, 'va-tennis'), o = r.eig.find(e => e.style === 'named' && e.id === 'VALLON' && e.as === 100 && e.af === 4), x = A.eif(L, 'va-tennis', 'Gi0/0/1'); return !!o && !r.eig.some(e => e.style === 'classic') && !!x && x.passive; } },
    { t: 'Depuis le serveur 10.41.10.1, l\'arena, le club-house et l\'atelier répondent, par EIGRP seul', c: (L, A) => A.noStatic(L) && RUN(L, A, 'va-core', ['10.41.20.1', '10.41.60.1', '10.41.50.1'], { src: '10.41.10.1' }) },
    { t: 'va-nord est toujours en named mode', c: (L, A) => A.R(L, 'va-nord').eig.every(e => e.style === 'named') && A.nbr(L, 'va-nord', 'va-tennis') },
  ],
  hints: [
    'Trois symptômes, trois endroits à lire sur va-nord : <code>show ip eigrp interfaces</code> (qui parle ?), <code>show ip eigrp interfaces detail</code> (avec quels timers ?), <code>show ip protocols</code> (quels réseaux ?).',
    'En named mode, presque tout ce qui touche une interface est dans <code>af-interface</code>. Une interface absente de <code>show ip eigrp interfaces</code> est passive ou éteinte. Et un voisin dont l\'uptime ne dépasse jamais quelques secondes te parle de ses timers.',
    'Le Hello de Gi0/0/1 vaut 20 s, mais le hold time annoncé est resté à 15 : va-arena oublie va-nord entre deux Hello. Gi0/0/2 a hérité du <code>passive-interface</code> de <code>af-interface default</code>. Et <code>network 10.40.0.0 0.0.255.255</code> ne couvre pas 10.41.50.0.',
    'va-nord, dans <code>address-family ipv4 unicast autonomous-system 100</code> : <code>af-interface g0/0/1</code>, <code>no hello-interval</code> ; <code>af-interface g0/0/2</code>, <code>no passive-interface</code> ; <code>network 10.41.50.0 0.0.0.255</code>. va-tennis : sous <code>router eigrp 100</code>, <code>eigrp upgrade-cli VALLON</code>, puis <code>yes</code>.',
  ],
  solution: {
    'va-nord': 'enable\nshow ip eigrp neighbors\nshow ip eigrp interfaces\nshow ip eigrp interfaces detail g0/0/1\nshow running-config | section router eigrp\nconfigure terminal\nrouter eigrp VALLON\n address-family ipv4 unicast autonomous-system 100\n  af-interface g0/0/1\n   no hello-interval\n  exit-af-interface\n  af-interface g0/0/2\n   no passive-interface\n  exit-af-interface\n  network 10.41.50.0 0.0.0.255\nend\nshow ip eigrp neighbors',
    'va-tennis': 'enable\nconfigure terminal\nrouter eigrp 100\n eigrp upgrade-cli VALLON\nyes\nend\nshow running-config | section router eigrp\nshow ip eigrp neighbors',
  },
  solOrder: ['va-nord', 'va-tennis'],
},
// ================================================================== 3
{
  id: 'enaeigrp-3', n: 3, title: 'La nuit où les clés ont tourné', level: 'Intermédiaire', mins: 35,
  brief: `<p>L'audit d'Aurora impose l'authentification EIGRP partout. Inès l'a préparée à l'automne, Ondalis a « fini » en décembre, une salle après l'autre. Depuis, les trois salles vivent sur leur secours 4G : <b>aucune</b> n'est plus voisine de va-core, et le journal ne donne aucune raison.</p>
<ul><li><b>va-arena</b> et <b>va-piscine</b> : MD5 avec key chain.</li><li><b>va-patin</b> : HMAC-SHA-256.</li><li><b>va-core</b> porte la référence : ses clés et ses mots de passe sont ceux du coffre. Ne le modifie pas.</li></ul>
<p>Rétablis les voisinages <b>sans jamais retirer l'authentification</b>. Un debug sera ton meilleur témoin ; arrête-le en partant.</p>`,
  routers: {
    'va-core': { ifs: { Lo0: lo(1), 'Gi0/0/0': { ip: '10.40.11.1/30', desc: 'vers va-arena' }, 'Gi0/0/1': { ip: '10.40.12.1/30', desc: 'vers va-piscine' }, 'Gi0/0/2': { ip: '10.40.13.1/30', desc: 'vers va-patin' }, 'Gi0/0/3': { ip: '10.41.10.1/24', up: true, desc: 'serveurs' } },
      cfg: 'key chain CLES-ARENA\n key 1\n key-string Gradins-2025\n accept-lifetime 00:00:00 Jan 1 2025 23:59:59 Nov 30 2026\n send-lifetime 00:00:00 Jan 1 2025 23:59:59 Nov 30 2026\n key 2\n key-string Gradins-2027\n accept-lifetime 00:00:00 Nov 1 2026 infinite\n send-lifetime 00:00:00 Nov 15 2026 infinite\nkey chain CLES-PISCINE\n key 1\n key-string Bassin-50m\nrouter eigrp VALLON\n address-family ipv4 unicast autonomous-system 100\n af-interface default\n passive-interface\n exit-af-interface\n af-interface Gi0/0/0\n authentication mode md5\n authentication key-chain CLES-ARENA\n no passive-interface\n exit-af-interface\n af-interface Gi0/0/1\n authentication mode md5\n authentication key-chain CLES-PISCINE\n no passive-interface\n exit-af-interface\n af-interface Gi0/0/2\n authentication mode hmac-sha-256 Glace-Olympique-26\n no passive-interface\n exit-af-interface\n network 10.0.0.0\n eigrp router-id 10.255.40.1' },
    'va-arena': { ifs: { Lo0: lo(2), 'Gi0/0/0': { ip: '10.40.11.2/30', desc: 'vers va-core' }, 'Gi0/0/1': { ip: '10.41.20.1/24', up: true, desc: 'caisses arena' } }, cfg: 'key chain CLES-ARENA\n key 1\n key-string Gradins-2025\ninterface Gi0/0/0\n ip authentication mode eigrp 100 md5\n ip authentication key-chain eigrp 100 CLES-ARENA\n' + classic('10.255.40.2', NETS, ' passive-interface Gi0/0/1') },
    'va-piscine': { ifs: { Lo0: lo(3), 'Gi0/0/0': { ip: '10.40.12.2/30', desc: 'vers va-core' }, 'Gi0/0/1': { ip: '10.41.30.1/24', up: true, desc: 'caisses piscine' } }, cfg: 'key chain EIGRP-KEYS\n key 1\n key-string Bassin-50m \ninterface Gi0/0/0\n ip authentication mode eigrp 100 md5\n ip authentication key-chain eigrp 100 EIGRP-KEYS\n' + classic('10.255.40.3', NETS, ' passive-interface Gi0/0/1') },
    'va-patin': { ifs: { Lo0: lo(4), 'Gi0/0/0': { ip: '10.40.13.2/30', desc: 'vers va-core' }, 'Gi0/0/1': { ip: '10.41.40.1/24', up: true, desc: 'caisses patinoire' } }, cfg: 'key chain CLES-PATIN\n key 1\n key-string Glace-Olympique-26\nrouter eigrp VALLON\n address-family ipv4 unicast autonomous-system 100\n af-interface Gi0/0/0\n authentication mode md5\n authentication key-chain CLES-PATIN\n exit-af-interface\n af-interface Gi0/0/1\n passive-interface\n exit-af-interface\n network 10.0.0.0\n eigrp router-id 10.255.40.4' },
  },
  links: [['va-core:Gi0/0/0', 'va-arena:Gi0/0/0', 'MD5'], ['va-core:Gi0/0/1', 'va-piscine:Gi0/0/0', 'MD5'], ['va-core:Gi0/0/2', 'va-patin:Gi0/0/0', 'HMAC-SHA-256']],
  stubs: [{ r: 'va-core', label: '10.41.10.0/24 · serveurs' }],
  pos: { 'va-core': [120, 135], 'va-arena': [640, 36], 'va-piscine': [640, 135], 'va-patin': [640, 234] },
  objectives: [
    { t: 'va-core et va-arena sont voisins, authentifiés en MD5', c: (L, A) => A.auth(L, 'va-core', 'va-arena', 'md5') },
    { t: 'va-core et va-piscine sont voisins, authentifiés en MD5', c: (L, A) => A.auth(L, 'va-core', 'va-piscine', 'md5') },
    { t: 'va-core et va-patin sont voisins, authentifiés en HMAC-SHA-256', c: (L, A) => A.auth(L, 'va-core', 'va-patin', 'sha') },
    { t: 'Les trois salles joignent le serveur 10.41.10.1 depuis leurs caisses', c: (L, A) => A.noStatic(L) && all([['va-arena', '10.41.20.1'], ['va-piscine', '10.41.30.1'], ['va-patin', '10.41.40.1']], ([r, s]) => A.ping(L, r, '10.41.10.1', { src: s })) },
    { t: 'Tu as observé les refus avec un debug, et aucun debug ne tourne plus', c: (L, A) => A.ev(L, 'debug') && all(Object.values(L.R), r => !r.dbg.pkt) },
  ],
  hints: [
    '<code>debug eigrp packets</code> sur va-core : chaque salle a sa propre raison d\'être ignorée. Note l\'interface, la <i>key id</i> et les mots entre parenthèses, puis <code>undebug all</code>.',
    '<code>show key chain</code> des deux côtés. Pour l\'arena, regarde les <b>durées de vie</b> et le mot <i>[valid now]</i>. Pour la piscine, compare les textes entre guillemets, <b>guillemets compris</b>.',
    'L\'arena n\'a que la clé 1, périmée pour va-core depuis le 30 novembre. La clé de la piscine se termine par une espace. La patinoire calcule du MD5 alors que va-core attend du HMAC-SHA-256 : <code>show ip eigrp interfaces detail g0/0/0</code>.',
    'va-arena : <code>key chain CLES-ARENA</code>, <code>key 2</code>, <code>key-string Gradins-2027</code>, puis dans la chaîne <code>no key 1</code>. va-piscine : <code>key-string Bassin-50m</code>, sans espace. va-patin, sous <code>af-interface g0/0/0</code> : <code>no authentication key-chain</code>, puis <code>authentication mode hmac-sha-256 Glace-Olympique-26</code>.',
  ],
  solution: {
    'va-core': 'enable\ndebug eigrp packets\nundebug all\nshow key chain\nshow ip eigrp interfaces detail',
    'va-arena': 'enable\nshow key chain\nconfigure terminal\nkey chain CLES-ARENA\n key 2\n  key-string Gradins-2027\n exit\n no key 1\nend',
    'va-piscine': 'enable\nshow key chain\nconfigure terminal\nkey chain EIGRP-KEYS\n key 1\n  key-string Bassin-50m\nend',
    'va-patin': 'enable\nshow ip eigrp interfaces detail g0/0/0\nconfigure terminal\nrouter eigrp VALLON\n address-family ipv4 unicast autonomous-system 100\n  af-interface g0/0/0\n   no authentication key-chain\n   authentication mode hmac-sha-256 Glace-Olympique-26\nend\nshow ip eigrp neighbors',
  },
  solOrder: ['va-core', 'va-arena', 'va-piscine', 'va-patin'],
},
// ================================================================== 4
{
  id: 'enaeigrp-4', n: 4, title: 'Deux mondes de plus', level: 'Intermédiaire', mins: 40,
  brief: `<p>Mercredi. Deux projets ont été « livrés » par Ondalis sur les mêmes fibres, et aucun ne marche :</p>
<ul><li>le <b>Wi-Fi public en IPv6</b> : EIGRP, AS 100, dans la table globale, sur les sous-interfaces <code>.10</code> ;</li><li>la <b>billetterie</b>, isolée dans la VRF <code>BILLET</code> : EIGRP IPv4, <b>AS 200</b>, sur les sous-interfaces <code>.20</code>.</li></ul>
<p>L'IPv4 de la table globale fonctionne, ne le casse pas. va-core est conforme au dossier : corrige <b>va-arena</b> et <b>va-piscine</b>. Les deux salles doivent se joindre dans chacun de ces deux mondes, et la billetterie rester invisible depuis la table globale.</p>`,
  routers: {
    'va-core': { vrfs: ['BILLET'], ifs: { Lo0: lo(1), 'Gi0/0/0': { up: true, desc: 'fibre va-arena' }, 'Gi0/0/0.10': { ip: '10.40.11.1/30', v6: '2001:db8:40:11::1/64', ll: 'fe80::1', tag: 10 }, 'Gi0/0/0.20': { vrf: 'BILLET', ip: '10.90.11.1/30', tag: 20 }, 'Gi0/0/1': { up: true, desc: 'fibre va-piscine' }, 'Gi0/0/1.10': { ip: '10.40.12.1/30', v6: '2001:db8:40:12::1/64', ll: 'fe80::1', tag: 10 }, 'Gi0/0/1.20': { vrf: 'BILLET', ip: '10.90.12.1/30', tag: 20 } },
      cfg: 'ipv6 unicast-routing\nrouter eigrp VALLON\n address-family ipv4 unicast autonomous-system 100\n network 10.40.0.0 0.1.255.255\n network 10.255.40.0 0.0.0.255\n exit-address-family\n address-family ipv6 unicast autonomous-system 100\n exit-address-family\n address-family ipv4 unicast vrf BILLET autonomous-system 200\n network 10.90.0.0 0.0.255.255\n eigrp router-id 10.90.255.1' },
    'va-arena': { vrfs: ['BILLET'], ifs: { Lo0: lo(2), 'Gi0/0/0': { up: true, desc: 'fibre va-core' }, 'Gi0/0/0.10': { ip: '10.40.11.2/30', v6: '2001:db8:40:11::2/64', ll: 'fe80::2', tag: 10 }, 'Gi0/0/0.20': { vrf: 'BILLET', ip: '10.90.11.2/30', tag: 20 }, 'Gi0/0/1': { ip: '10.41.20.1/24', v6: '2001:db8:40:20::1/64', up: true, desc: 'public arena' }, 'Gi0/0/2': { vrf: 'BILLET', ip: '10.90.20.1/24', up: true, desc: 'billetterie arena' } },
      cfg: 'router eigrp VALLON\n address-family ipv4 unicast autonomous-system 100\n network 10.40.0.0 0.1.255.255\n network 10.255.40.0 0.0.0.255\n exit-address-family\n address-family ipv6 unicast autonomous-system 100\n exit-address-family\n address-family ipv4 unicast vrf BILLET autonomous-system 20\n network 10.90.0.0 0.0.255.255' },
    'va-piscine': { vrfs: ['BILLET'], ifs: { Lo0: lo(3), 'Gi0/0/0': { up: true, desc: 'fibre va-core' }, 'Gi0/0/0.10': { ip: '10.40.12.2/30', v6: '2001:db8:40:12::2/64', ll: 'fe80::3', tag: 10 }, 'Gi0/0/0.20': { vrf: 'BILLET', ip: '10.90.12.2/30', tag: 20 }, 'Gi0/0/1': { ip: '10.41.30.1/24', v6: '2001:db8:40:30::1/64', up: true, desc: 'public piscine' }, 'Gi0/0/2': { vrf: 'BILLET', ip: '10.90.30.1/24', up: true, desc: 'billetterie piscine' } },
      cfg: 'ipv6 unicast-routing\n' + classic('10.255.40.3', NETS, ' address-family ipv4 vrf BILLET\n network 10.90.0.0 0.0.255.255\n exit-address-family') + '\nipv6 router eigrp 100\n eigrp router-id 10.255.40.3\ninterface Gi0/0/1\n ipv6 eigrp 100' },
  },
  links: [['va-core:Gi0/0/0', 'va-arena:Gi0/0/0'], ['va-core:Gi0/0/1', 'va-piscine:Gi0/0/0']],
  vlinks: [['va-core:Gi0/0/0.10', 'va-arena:Gi0/0/0.10'], ['va-core:Gi0/0/0.20', 'va-arena:Gi0/0/0.20'], ['va-core:Gi0/0/1.10', 'va-piscine:Gi0/0/0.10'], ['va-core:Gi0/0/1.20', 'va-piscine:Gi0/0/0.20']],
  stubs: [{ r: 'va-arena', label: '…:20::/64 · BILLET 10.90.20.0' }, { r: 'va-piscine', label: '…:30::/64 · BILLET 10.90.30.0' }],
  pos: { 'va-arena': [120, 120], 'va-core': [380, 120], 'va-piscine': [640, 120] },
  objectives: [
    { t: 'IPv6, AS 100 : va-core est voisin de va-arena', c: (L, A) => A.nbr(L, 'va-core', 'va-arena', { af: 6, as: 100 }) },
    { t: 'IPv6, AS 100 : va-core est voisin de va-piscine', c: (L, A) => A.nbr(L, 'va-core', 'va-piscine', { af: 6, as: 100 }) },
    { t: 'VRF BILLET, AS 200 : va-core est voisin des deux salles', c: (L, A) => all(['va-arena', 'va-piscine'], r => A.nbr(L, 'va-core', r, { vrf: 'BILLET', as: 200 })) },
    { t: 'L\'arena joint la piscine en IPv6 (2001:db8:40:30::1)', c: (L, A) => A.noStatic(L) && A.ping(L, 'va-arena', '2001:db8:40:30::1', { src: '2001:db8:40:20::1' }) },
    { t: 'Dans la VRF BILLET, l\'arena joint la billetterie de la piscine (10.90.30.1)', c: (L, A) => A.noStatic(L) && A.ping(L, 'va-arena', '10.90.30.1', { vrf: 'BILLET', src: '10.90.20.1' }) },
    { t: 'L\'IPv4 global marche toujours, la billetterie n\'y apparaît nulle part', c: (L, A) => A.ping(L, 'va-arena', '10.41.30.1') && all(Object.keys(L.R), r => !A.routes(L, r).some(e => /^10\.90\./.test(e.k))) && A.nbr(L, 'va-core', 'va-arena', { af: 6 }) },
  ],
  hints: [
    'Deux familles, deux tours de voisins sur va-core : <code>show ipv6 eigrp neighbors</code>, puis <code>show ip eigrp vrf BILLET neighbors</code>. Refais ensuite la même chose sur chaque salle avec <code>show ipv6 protocols</code> et <code>show ip protocols vrf BILLET</code>.',
    'Une sortie <b>vide</b> n\'est pas une erreur : elle dit que le processus n\'existe pas ou n\'a pas démarré. Que faut-il au routeur, avant tout protocole, pour router l\'IPv6 ? Et à une famille VRF en classic, pour démarrer ?',
    'va-arena : pas de <code>ipv6 unicast-routing</code>, et la famille BILLET porte l\'AS 20. va-piscine : <code>ipv6 eigrp 100</code> n\'est posé que sur Gi0/0/1, et la famille BILLET n\'a aucun <code>autonomous-system</code>.',
    'va-arena : <code>ipv6 unicast-routing</code> ; sous <code>router eigrp VALLON</code>, <code>no address-family ipv4 unicast vrf BILLET autonomous-system 20</code>, puis la même famille en 200 avec <code>network 10.90.0.0 0.0.255.255</code>. va-piscine : <code>interface g0/0/0.10</code>, <code>ipv6 eigrp 100</code> ; <code>router eigrp 100</code>, <code>address-family ipv4 vrf BILLET</code>, <code>autonomous-system 200</code>.',
  ],
  solution: {
    'va-core': 'enable\nshow ipv6 eigrp neighbors\nshow ip eigrp vrf BILLET neighbors\nshow vrf',
    'va-arena': 'enable\nshow ipv6 protocols\nshow ip protocols vrf BILLET\nconfigure terminal\nipv6 unicast-routing\nrouter eigrp VALLON\n no address-family ipv4 unicast vrf BILLET autonomous-system 20\n address-family ipv4 unicast vrf BILLET autonomous-system 200\n  network 10.90.0.0 0.0.255.255\nend',
    'va-piscine': 'enable\nshow ipv6 protocols\nconfigure terminal\ninterface g0/0/0.10\n ipv6 eigrp 100\nrouter eigrp 100\n address-family ipv4 vrf BILLET\n  autonomous-system 200\nend\nshow ipv6 route eigrp\nping vrf BILLET 10.90.20.1 source g0/0/2\nping 2001:db8:40:20::1 source g0/0/1',
  },
  solOrder: ['va-core', 'va-arena', 'va-piscine'],
},
// ================================================================== 5
{
  id: 'enaeigrp-5', n: 5, title: 'La facture des trois chemins', level: 'Avancé', mins: 35,
  brief: `<p>Thomas prépare une finale retransmise depuis l'arena. « La vidéo saccade, alors qu'on paie trois liens ! » De <b>va-core</b> à l'arena (<code>10.41.20.0/24</code>), il y a en effet :</p>
<ul><li>la fibre <b>va-nord</b>, 1 Gb/s de bout en bout : elle doit porter l'essentiel ;</li><li>la fibre louée <b>va-sud</b>, 400 Mb/s entre va-core et va-sud, 1 Gb/s ensuite : elle doit <b>partager</b> la charge ;</li><li>le pont radio <b>va-radio</b>, 100 Mb/s : secours, <b>rien</b> en temps normal.</li></ul>
<p>Aujourd'hui, un seul de ces liens travaille, et c'est le mauvais. Tout le Vallon est en named mode. Les valeurs <code>bandwidth</code> doivent dire la vérité : la QoS les lit. Règle la répartition avec la <b>plus petite variance</b> qui convienne.</p>`,
  routers: {
    'va-core': { ifs: { Lo0: lo(1), 'Gi0/0/0': { ip: '10.40.15.1/30', desc: 'fibre va-nord 1G' }, 'Gi0/0/1': { ip: '10.40.17.1/30', bw: 400000, desc: 'fibre louee va-sud 400M' }, 'Gi0/0/2': { ip: '10.40.18.1/30', bw: 100000, desc: 'pont radio 100M' }, 'Gi0/0/3': { ip: '10.41.10.1/24', up: true, desc: 'serveurs' } } },
    'va-nord': { ifs: { Lo0: lo(5), 'Gi0/0/0': { ip: '10.40.15.2/30', desc: 'fibre va-core 1G' }, 'Gi0/0/1': { ip: '10.40.52.1/30', dly: 2000, desc: 'fibre va-arena 1G' } } },
    'va-sud': { ifs: { Lo0: lo(7), 'Gi0/0/0': { ip: '10.40.17.2/30', bw: 400000, desc: 'fibre louee va-core 400M' }, 'Gi0/0/1': { ip: '10.40.72.1/30', bw: 50000, desc: 'fibre va-arena 1G' } } },
    'va-radio': { ifs: { Lo0: lo(8), 'Gi0/0/0': { ip: '10.40.18.2/30', bw: 100000, desc: 'pont radio 100M' }, 'Gi0/0/1': { ip: '10.40.82.1/30', desc: 'vers va-arena 1G' } } },
    'va-arena': { ifs: { Lo0: lo(2), 'Gi0/0/0': { ip: '10.40.52.2/30', desc: 'fibre va-nord 1G' }, 'Gi0/0/1': { ip: '10.40.72.2/30', desc: 'fibre va-sud 1G' }, 'Gi0/0/2': { ip: '10.40.82.2/30', desc: 'vers va-radio 1G' }, 'Gi0/0/3': { ip: '10.41.20.1/24', up: true, desc: 'regie video' } } },
  },
  links: [['va-core:Gi0/0/0', 'va-nord:Gi0/0/0', '1 Gb/s'], ['va-core:Gi0/0/1', 'va-sud:Gi0/0/0', '400 Mb/s'], ['va-core:Gi0/0/2', 'va-radio:Gi0/0/0', 'radio 100 Mb/s'], ['va-nord:Gi0/0/1', 'va-arena:Gi0/0/0', '1 Gb/s'], ['va-sud:Gi0/0/1', 'va-arena:Gi0/0/1', '1 Gb/s'], ['va-radio:Gi0/0/1', 'va-arena:Gi0/0/2', '1 Gb/s']],
  pos: { 'va-core': [80, 140], 'va-nord': [380, 34], 'va-sud': [380, 134], 'va-radio': [380, 236], 'va-arena': [680, 140] },
  objectives: [
    { t: 'va-nord est le successor de va-core vers 10.41.20.0/24', c: (L, A) => A.isSucc(L, 'va-core', '10.41.20.0/24', 'va-nord') },
    { t: 'va-sud est feasible successor', c: (L, A) => A.isFS(L, 'va-core', '10.41.20.0/24', 'va-sud') },
    { t: 'La table de routage installe va-nord et va-sud, et eux seuls', c: (L, A) => A.via(L, 'va-core', '10.41.20.0/24').sort().join() === 'va-nord,va-sud' },
    { t: 'La variance est la plus petite qui convienne', c: (L, A) => { const o = A.eig(L, 'va-core'), e = A.top(L, 'va-core', '10.41.20.0/24'), c = e && e.cands.find(z => z.nbr === 'va-sud'); return !!c && c.rd < e.fd && o.variance * e.fd >= c.metric && (o.variance - 1) * e.fd < c.metric; } },
    { t: 'bandwidth dit la vérité partout : 400 Mb/s et 100 Mb/s là où c\'est écrit, 1 Gb/s ailleurs', c: (L, A) => { const b = (r, i) => X.bwOf(A.R(L, r).ifs[i]); return b('va-core', 'Gi0/0/1') === 400000 && b('va-sud', 'Gi0/0/0') === 400000 && b('va-core', 'Gi0/0/2') === 100000 && b('va-radio', 'Gi0/0/0') === 100000 && all([['va-core', 'Gi0/0/0'], ['va-nord', 'Gi0/0/1'], ['va-sud', 'Gi0/0/1'], ['va-radio', 'Gi0/0/1']], ([r, i]) => b(r, i) === 1000000); } },
    { t: 'La régie répond par tous les chemins installés, et le pont radio reste voisin, prêt à servir', c: (L, A) => A.reach(L, 'va-core', '10.41.20.1') && A.nbr(L, 'va-core', 'va-radio') && A.via(L, 'va-core', '10.41.20.0/24').length === 2 && A.noStatic(L) },
  ],
  hints: [
    'Sur va-core : <code>show ip route 10.41.20.0</code> dit qui travaille, <code>show ip eigrp topology all-links</code> montre tous les candidats, avec (métrique/RD). Deux d\'entre eux ont un nombre qui ne ressemble pas à une fibre à 1 Gb/s.',
    '<code>show ip eigrp topology 10.41.20.0/24</code> détaille le vecteur de chaque chemin : <i>Minimum bandwidth</i> et <i>Total delay</i> (en picosecondes). Le défaut est déjà dans ce qu\'annonce le voisin : va voir <b>chez lui</b>, avec <code>show interfaces g0/0/1</code>.',
    'va-nord a gardé un <code>delay</code> de test vers l\'arena, va-sud un <code>bandwidth</code> d\'un ancien lien. Une fois les deux corrigés, va-nord est seul dans la table : lis <i>Maximum path</i> dans <code>show ip protocols</code>, puis compare les métriques de va-nord et va-sud.',
    'va-nord : <code>no delay</code> sur g0/0/1. va-sud : <code>no bandwidth</code> sur g0/0/1. va-core, sous <code>topology base</code> : <code>no maximum-paths</code> et <code>variance 2</code> (3604480 ÷ 2621440 = 1,4).',
  ],
  solution: {
    'va-core': 'enable\nshow ip eigrp topology all-links\nshow ip eigrp topology 10.41.20.0/24\nshow ip protocols\nconfigure terminal\nrouter eigrp VALLON\n address-family ipv4 unicast autonomous-system 100\n  topology base\n   no maximum-paths\n   variance 2\nend\nshow ip route 10.41.20.0',
    'va-nord': 'enable\nshow interfaces g0/0/1\nconfigure terminal\ninterface g0/0/1\n no delay\nend',
    'va-sud': 'enable\nshow interfaces g0/0/1\nconfigure terminal\ninterface g0/0/1\n no bandwidth\nend',
  },
  solOrder: ['va-nord', 'va-sud', 'va-core'],
},
// ================================================================== 6
{
  id: 'enaeigrp-6', n: 6, title: 'L\'étoile qui ne se parlait pas', level: 'Avancé', mins: 40,
  brief: `<p>L'opérateur a livré un service Ethernet « en étoile » (<b>E-Tree</b>) : <b>va-core</b> voit les trois salles, les salles ne se voient <b>jamais</b> directement. Toutes partagent <code>10.40.100.0/24</code>. Les tickets de la semaine :</p>
<ul><li>« La patinoire ne joint pas la piscine, alors que va-core joint les deux. »</li><li>« Le <b>dojo</b> (<code>10.41.90.0/24</code>), relié derrière la patinoire, est coupé du monde. »</li><li>« Les bornes d'accès de la piscine (<code>172.20.30.0/24</code>) et du tennis (<code>172.20.60.0/24</code>) : on tombe tantôt sur l'une, tantôt sur rien. »</li></ul>
<p>Tout est en classic. La piscine et le tennis sont en bout de réseau : ils restent <b>stub</b>. Aucune route statique, aucune route par défaut.</p>`,
  routers: {
    'va-core': { ifs: { Lo0: lo(1), 'Gi0/0/0': { ip: '10.40.100.1/24', desc: 'E-Tree operateur, racine' }, 'Gi0/0/3': { ip: '10.41.10.1/24', up: true, desc: 'serveurs' } }, cfg: classic('10.255.40.1', ['10.0.0.0'], ' passive-interface Gi0/0/3') },
    'va-piscine': { ifs: { Lo0: lo(3), 'Gi0/0/0': { ip: '10.40.100.3/24', desc: 'E-Tree operateur' }, 'Gi0/0/1': { ip: '10.41.30.1/24', up: true, desc: 'caisses' }, 'Gi0/0/2': { ip: '172.20.30.1/24', up: true, desc: 'bornes d acces' } }, cfg: classic('10.255.40.3', ['10.0.0.0', '172.20.0.0'], ' auto-summary\n eigrp stub connected summary\n passive-interface Gi0/0/1\n passive-interface Gi0/0/2') },
    'va-patin': { ifs: { Lo0: lo(4), 'Gi0/0/0': { ip: '10.40.100.4/24', desc: 'E-Tree operateur' }, 'Gi0/0/1': { ip: '10.41.40.1/24', up: true, desc: 'caisses' }, 'Gi0/0/2': { ip: '10.40.49.1/30', desc: 'vers va-dojo' } }, cfg: classic('10.255.40.4', ['10.0.0.0'], ' eigrp stub connected summary\n passive-interface Gi0/0/1') },
    'va-tennis': { ifs: { Lo0: lo(6), 'Gi0/0/0': { ip: '10.40.100.6/24', desc: 'E-Tree operateur' }, 'Gi0/0/1': { ip: '10.41.60.1/24', up: true, desc: 'club-house' }, 'Gi0/0/2': { ip: '172.20.60.1/24', up: true, desc: 'bornes d acces' } }, cfg: classic('10.255.40.6', ['10.0.0.0', '172.20.0.0'], ' auto-summary\n eigrp stub connected summary\n passive-interface Gi0/0/1\n passive-interface Gi0/0/2') },
    'va-dojo': { ifs: { Lo0: lo(9), 'Gi0/0/0': { ip: '10.40.49.2/30', desc: 'vers va-patin' }, 'Gi0/0/1': { ip: '10.41.90.1/24', up: true, desc: 'tatamis' } }, cfg: classic('10.255.40.9', ['10.0.0.0'], ' passive-interface Gi0/0/1') },
  },
  links: [['va-patin:Gi0/0/2', 'va-dojo:Gi0/0/0', '10.40.49.0/30']],
  lans: [{ id: 'etree', label: 'E-Tree 10.40.100.0/24', w: 170, root: 'va-core:Gi0/0/0', ends: ['va-core:Gi0/0/0', 'va-piscine:Gi0/0/0', 'va-patin:Gi0/0/0', 'va-tennis:Gi0/0/0'] }],
  pos: { etree: [290, 105], 'va-core': [80, 95], 'va-piscine': [160, 225], 'va-tennis': [390, 225], 'va-patin': [490, 95], 'va-dojo': [690, 95] },
  objectives: [
    { t: 'La patinoire apprend 10.41.30.0/24 (piscine) en EIGRP, par va-core', c: (L, A) => A.via(L, 'va-patin', '10.41.30.0/24').join() === 'va-core' && (A.route(L, 'va-patin', '10.41.30.0/24') || {}).code === 'D' },
    { t: 'La patinoire et la piscine se joignent', c: (L, A) => A.ping(L, 'va-patin', '10.41.30.1', { src: '10.41.40.1' }) },
    { t: 'Le dojo est connu de va-core et de la piscine, et joint le serveur 10.41.10.1', c: (L, A) => D(L, A, 'va-core', ['10.41.90.0/24']) && D(L, A, 'va-piscine', ['10.41.90.0/24']) && A.ping(L, 'va-dojo', '10.41.10.1', { src: '10.41.90.1' }) },
    { t: 'va-core connaît les deux réseaux de bornes en /24, et plus aucun 172.20.0.0/16', c: (L, A) => D(L, A, 'va-core', ['172.20.30.0/24', '172.20.60.0/24']) && !A.route(L, 'va-core', '172.20.0.0/16') },
    { t: 'La piscine joint les bornes du tennis (172.20.60.1), et va-core joint les deux', c: (L, A) => A.ping(L, 'va-piscine', '172.20.60.1', { src: '172.20.30.1' }) && RUN(L, A, 'va-core', ['172.20.30.1', '172.20.60.1']) },
    { t: 'La piscine et le tennis sont toujours stub, et toujours voisins de va-core ; ni statique ni défaut', c: (L, A) => all(['va-piscine', 'va-tennis'], r => { const o = A.eig(L, r); return !!o && !!o.stub && A.nbr(L, 'va-core', r); }) && A.noStatic(L) && all(Object.keys(L.R), r => !A.route(L, r, '0.0.0.0/0')) && D(L, A, 'va-core', ['172.20.60.0/24']) },
  ],
  hints: [
    'Prends les tickets un par un, et demande-toi à chaque fois : « qui devrait annoncer ce réseau, à qui, et par quelle interface ? » <code>show ip route eigrp</code> sur va-core, puis sur la patinoire : la différence est ton premier indice.',
    'va-core apprend et devrait ré-annoncer par la <b>même</b> interface : quel mécanisme l\'en empêche ? <code>show ip eigrp interfaces detail g0/0/0</code>. Pour le dojo, <code>show ip eigrp neighbors detail</code> sur va-core dit ce que chaque voisin a le droit d\'annoncer.',
    'Sur va-core, <code>172.20.0.0/16</code> a deux prochains sauts : deux salles prétendent posséder tout le bloc. Sur l\'une d\'elles, <code>show ip protocols</code> : <i>Automatic Summarization</i>. Sa propre table contient une route Null0 qui avale les bornes de l\'autre.',
    'va-core, interface g0/0/0 : <code>no ip split-horizon eigrp 100</code>. va-patin : <code>no eigrp stub</code>, car un routeur de transit n\'est pas un stub. va-piscine et va-tennis : <code>no auto-summary</code>.',
  ],
  solution: {
    'va-core': 'enable\nshow ip route eigrp\nshow ip eigrp neighbors detail\nshow ip eigrp interfaces detail g0/0/0\nconfigure terminal\ninterface g0/0/0\n no ip split-horizon eigrp 100\nend',
    'va-patin': 'enable\nconfigure terminal\nrouter eigrp 100\n no eigrp stub\nend\nping 10.41.30.1 source g0/0/1',
    'va-piscine': 'enable\nshow ip protocols\nshow ip route 172.20.60.1\nconfigure terminal\nrouter eigrp 100\n no auto-summary\nend',
    'va-tennis': 'enable\nconfigure terminal\nrouter eigrp 100\n no auto-summary\nend\ntraceroute 172.20.30.1',
  },
  solOrder: ['va-core', 'va-patin', 'va-piscine', 'va-tennis'],
},
// ================================================================== 7
{
  id: 'enaeigrp-7', n: 7, title: 'La question restée sans réponse', level: 'Avancé', mins: 40,
  brief: `<p>Toutes les trois minutes, le <b>gîte</b> et le <b>refuge</b> perdent le réseau quelques secondes. Le lien radio du refuge est mauvais, tout le monde le sait : le technicien monte vendredi. Mais les coupures ont commencé hier, le jour où un transformateur s'est mis à faire <b>clignoter le LAN de la régie</b> de l'arena (<code>10.41.25.0/24</code>), à l'autre bout du réseau.</p>
<ul><li>Suis la question depuis va-arena jusqu'au routeur qui ne répond pas. Sur chaque routeur, demande quelles routes sont en cours d'interrogation.</li>
<li>Tu ne peux réparer ni la radio ni la régie. Rends le réseau <b>insensible</b> à ces deux défauts : le refuge et le gîte, en bout de réseau, ne doivent plus jamais être interrogés, et l'ouest (<code>10.42.0.0/16</code>) n'a besoin que d'<b>une seule route</b> pour tout <code>10.41.0.0/16</code>.</li>
<li>Au passage, le LAN du gîte (<code>10.42.80.0/24</code>) est invisible depuis toujours.</li>
<li>Interdit de rallonger le minuteur : cacher la panne n'est pas la réparer.</li></ul>`,
  flap: { r: 'va-arena', ifn: 'Gi0/0/2' },
  logs: { 'va-arena': ['%LINEPROTO-5-UPDOWN: Line protocol on Interface GigabitEthernet0/0/2, changed state to down', '%LINEPROTO-5-UPDOWN: Line protocol on Interface GigabitEthernet0/0/2, changed state to up', '%LINEPROTO-5-UPDOWN: Line protocol on Interface GigabitEthernet0/0/2, changed state to down', '%LINEPROTO-5-UPDOWN: Line protocol on Interface GigabitEthernet0/0/2, changed state to up', '%LINEPROTO-5-UPDOWN: Line protocol on Interface GigabitEthernet0/0/2, changed state to down'] },
  routers: {
    'va-arena': { ifs: { Lo0: lo(2), 'Gi0/0/0': { ip: '10.40.11.2/30', desc: 'vers va-core' }, 'Gi0/0/1': { ip: '10.41.20.1/24', up: true, desc: 'caisses arena' }, 'Gi0/0/2': { ip: '10.41.25.1/24', up: true, desc: 'regie video' } }, cfg: classic('10.255.40.2', ['10.0.0.0'], ' passive-interface Gi0/0/1\n passive-interface Gi0/0/2') },
    'va-core': { ifs: { Lo0: lo(1), 'Gi0/0/0': { ip: '10.40.11.1/30', desc: 'vers va-arena' }, 'Gi0/0/1': { ip: '10.40.19.1/30', desc: 'vers va-ouest' }, 'Gi0/0/3': { ip: '10.41.10.1/24', up: true, desc: 'serveurs' } }, cfg: classic('10.255.40.1', ['10.0.0.0'], ' passive-interface Gi0/0/3') },
    'va-ouest': { ifs: { Lo0: lo(10), 'Gi0/0/0': { ip: '10.40.19.2/30', desc: 'vers va-core' }, 'Gi0/0/1': { ip: '10.42.1.1/30', desc: 'radio va-refuge' }, 'Gi0/0/2': { ip: '10.42.1.5/30', desc: 'vers va-gite' } }, cfg: 'router eigrp VALLON\n address-family ipv4 unicast autonomous-system 100\n network 10.0.0.0\n eigrp router-id 10.255.40.10' },
    'va-refuge': { ifs: { Lo0: lo(11), 'Gi0/0/0': { ip: '10.42.1.2/30', desc: 'radio va-ouest' }, 'Gi0/0/1': { ip: '10.42.70.1/24', up: true, desc: 'refuge' } }, cfg: classic('10.255.40.11', ['10.0.0.0'], ' passive-interface Gi0/0/1') },
    'va-gite': { ifs: { Lo0: lo(12), 'Gi0/0/0': { ip: '10.42.1.6/30', desc: 'vers va-ouest' }, 'Gi0/0/1': { ip: '10.42.80.1/24', up: true, desc: 'gite' } }, cfg: classic('10.255.40.12', ['10.0.0.0'], ' eigrp stub receive-only\n passive-interface Gi0/0/1') },
  },
  links: [['va-arena:Gi0/0/0', 'va-core:Gi0/0/0'], ['va-core:Gi0/0/1', 'va-ouest:Gi0/0/0'], ['va-ouest:Gi0/0/1', 'va-refuge:Gi0/0/0', 'radio dégradée', { lossy: true }], ['va-ouest:Gi0/0/2', 'va-gite:Gi0/0/0']],
  stubs: [{ r: 'va-arena', label: 'régie 10.41.25.0/24' }, { r: 'va-core', label: '10.41.10.0/24' }],
  pos: { 'va-arena': [90, 140], 'va-core': [280, 140], 'va-ouest': [470, 140], 'va-refuge': [675, 60], 'va-gite': [675, 220] },
  objectives: [
    { t: 'Tu as lu les routes actives sur va-ouest, là où la réponse manque', c: (L, A) => A.ev(L, 'topact', e => e.rn === 'va-ouest') || A.ev(L, 'topo', e => e.rn === 'va-ouest') },
    { t: 'Plus aucune route n\'est active, nulle part, malgré la régie qui clignote', c: (L, A) => !A.sia(L) && all(Object.keys(L.R), r => !A.active(L, r)) && A.nbr(L, 'va-core', 'va-ouest') && A.nbr(L, 'va-core', 'va-arena') && A.nbr(L, 'va-ouest', 'va-refuge') },
    { t: 'va-refuge et va-gite sont stub, donc jamais interrogés, et annoncent leur LAN', c: (L, A) => all([['va-refuge', '10.42.70.0/24'], ['va-gite', '10.42.80.0/24']], ([r, p]) => { const o = A.eig(L, r); return !!o && !!o.stub && !A.asked(L).includes(r) && D(L, A, 'va-core', [p]); }) },
    { t: 'va-ouest ne connaît de 10.41.0.0/16 que le résumé, annoncé par va-core', c: (L, A) => A.via(L, 'va-ouest', '10.41.0.0/16').join() === 'va-core' && !A.routes(L, 'va-ouest').some(e => /^10\.41\./.test(e.k) && e.l > 16) },
    { t: 'Le refuge et le gîte joignent le serveur 10.41.10.1 et l\'arena (10.41.20.1)', c: (L, A) => A.noStatic(L) && all([['va-refuge', '10.42.70.1'], ['va-gite', '10.42.80.1']], ([r, s]) => all(['10.41.10.1', '10.41.20.1'], d => A.ping(L, r, d, { src: s }))) },
    { t: 'Le minuteur Active vaut toujours 3 minutes, et la régie est toujours annoncée quand elle est là', c: (L, A) => all(Object.values(L.R), r => r.eig.length > 0 && all(r.eig, o => o.act === 3)) && !L.R['va-arena'].ifs['Gi0/0/2'].shut && X.eff(A.eig(L, 'va-arena'), L.R['va-arena'].ifs['Gi0/0/2']).shut === false && !A.active(L, 'va-core') },
  ],
  hints: [
    'Sur va-arena : <code>show ip eigrp topology active</code>. Lis la ligne sous <i>Remaining replies</i> : ce voisin n\'a pas répondu. Va chez lui, et recommence.',
    'La chaîne s\'arrête à va-ouest, qui attend 10.42.1.2 : c\'est le refuge. <code>show logging</code> et <code>show ip eigrp neighbors</code> (colonnes RTO et Q Cnt) confirment. Le refuge n\'avait aucune raison d\'être interrogé : il n\'a qu\'un seul chemin.',
    'Deux barrières : un routeur <b>stub</b> n\'est jamais interrogé ; un routeur qui ne connaît que le <b>résumé</b> répond aussitôt « je ne connais pas ce préfixe ». Pour le gîte, relis le mot qui suit <code>eigrp stub</code> : un <i>receive-only</i> n\'annonce rien.',
    'va-refuge et va-gite, sous <code>router eigrp 100</code> : <code>eigrp stub connected</code>. va-core, interface g0/0/1 : <code>ip summary-address eigrp 100 10.41.0.0 255.255.0.0</code>. Puis reprends la tournée des <code>topology active</code>.',
  ],
  solution: {
    'va-arena': 'enable\nshow ip eigrp topology active',
    'va-ouest': 'enable\nshow ip eigrp topology active\nshow logging\nshow ip eigrp neighbors\nshow interfaces g0/0/1',
    'va-refuge': 'enable\nconfigure terminal\nrouter eigrp 100\n eigrp stub connected\nend',
    'va-gite': 'enable\nconfigure terminal\nrouter eigrp 100\n eigrp stub connected\nend',
    'va-core': 'enable\nconfigure terminal\ninterface g0/0/1\n ip summary-address eigrp 100 10.41.0.0 255.255.0.0\nend\nshow ip route eigrp\nshow ip eigrp topology active',
  },
  solOrder: ['va-arena', 'va-ouest', 'va-refuge', 'va-gite', 'va-core'],
},
// ================================================================== 8
{
  id: 'enaeigrp-8', n: 8, title: 'Le gala du Vallon', level: 'Avancé', mins: 45,
  brief: `<p>Samedi, 16 h. Le gala ouvre à 19 h. Quelqu'un a « tout remis au propre » pendant midi. Karim lit la liste des tickets à voix haute :</p>
<ul><li>« Le trafic entre les serveurs et l'arena passe par la piscine et son pont radio. Il devrait prendre la fibre, par le nord. »</li><li>« La piscine n'a plus de lien direct avec va-core. Et elle ne voit pas les caisses de l'arena, pourtant sa voisine. »</li><li>« La billetterie de l'arena (VRF <code>BILLET</code>, AS 200) est morte. »</li><li>« L'IPv6 du public s'arrête à va-nord. »</li></ul>
<p>Le dossier : IPv4 et IPv6 globaux en <b>AS 100</b>, MD5 obligatoire entre va-core et va-piscine (va-core fait foi), router-ID égal à la loopback. Le pont radio reste un secours. Plusieurs causes, de plusieurs natures. Tu as la méthode.</p>`,
  routers: {
    'va-core': { vrfs: ['BILLET'], ifs: { Lo0: lo(1), 'Gi0/0/0': { up: true, desc: 'fibre va-nord' }, 'Gi0/0/0.10': { ip: '10.40.15.1/30', v6: '2001:db8:40:15::1/64', ll: 'fe80::1', tag: 10 }, 'Gi0/0/0.20': { vrf: 'BILLET', ip: '10.90.15.1/30', tag: 20 }, 'Gi0/0/1': { ip: '10.40.12.1/30', desc: 'vers va-piscine' }, 'Gi0/0/2': { vrf: 'BILLET', ip: '10.90.10.1/24', up: true, desc: 'serveurs billetterie' }, 'Gi0/0/3': { ip: '10.41.10.1/24', v6: '2001:db8:40:10::1/64', up: true, desc: 'serveurs' } },
      cfg: 'ipv6 unicast-routing\nkey chain VALLON-KEYS\n key 1\n key-string Gala-du-Vallon\nrouter eigrp VALLON\n address-family ipv4 unicast autonomous-system 100\n af-interface Gi0/0/1\n authentication mode md5\n authentication key-chain VALLON-KEYS\n exit-af-interface\n af-interface Gi0/0/3\n passive-interface\n exit-af-interface\n network 10.40.0.0 0.1.255.255\n network 10.255.40.0 0.0.0.255\n eigrp router-id 10.255.40.1\n exit-address-family\n address-family ipv6 unicast autonomous-system 100\n eigrp router-id 10.255.40.1\n exit-address-family\n address-family ipv4 unicast vrf BILLET autonomous-system 200\n network 10.90.0.0 0.0.255.255\n eigrp router-id 10.90.255.1' },
    'va-nord': { vrfs: ['BILLET'], ifs: { Lo0: lo(5), 'Gi0/0/0': { up: true, desc: 'fibre va-core' }, 'Gi0/0/0.10': { ip: '10.40.15.2/30', v6: '2001:db8:40:15::2/64', ll: 'fe80::5', tag: 10 }, 'Gi0/0/0.20': { vrf: 'BILLET', ip: '10.90.15.2/30', tag: 20 }, 'Gi0/0/1': { up: true, desc: 'fibre va-arena' }, 'Gi0/0/1.10': { ip: '10.40.52.1/30', v6: '2001:db8:40:52::1/64', ll: 'fe80::5', tag: 10 }, 'Gi0/0/1.20': { vrf: 'BILLET', ip: '10.90.52.1/30', tag: 20 } },
      cfg: 'ipv6 unicast-routing\nrouter eigrp VALLON\n address-family ipv4 unicast autonomous-system 100\n network 10.40.0.0 0.1.255.255\n network 10.255.40.0 0.0.0.255\n eigrp router-id 10.255.40.5\n eigrp stub connected summary\n exit-address-family\n address-family ipv6 unicast autonomous-system 100\n af-interface Gi0/0/1.10\n shutdown\n exit-af-interface\n eigrp router-id 10.255.40.5\n exit-address-family\n address-family ipv4 unicast vrf BILLET autonomous-system 200\n network 10.90.0.0 0.0.255.255\n eigrp router-id 10.90.255.5' },
    'va-arena': { vrfs: ['BILLET'], ifs: { Lo0: lo(2), 'Gi0/0/0': { up: true, desc: 'fibre va-nord' }, 'Gi0/0/0.10': { ip: '10.40.52.2/30', v6: '2001:db8:40:52::2/64', ll: 'fe80::2', tag: 10 }, 'Gi0/0/0.20': { vrf: 'BILLET', ip: '10.90.52.2/30', tag: 20 }, 'Gi0/0/1': { ip: '10.40.32.2/30', bw: 100000, desc: 'pont radio va-piscine' }, 'Gi0/0/2': { vrf: 'BILLET', ip: '10.90.20.1/24', up: true, desc: 'billetterie arena' }, 'Gi0/0/3': { ip: '10.41.20.1/24', v6: '2001:db8:40:20::1/64', up: true, desc: 'caisses et public' } },
      cfg: 'ipv6 unicast-routing\n' + classic('10.255.40.2', NETS, ' passive-interface Gi0/0/3\n address-family ipv4 vrf BILLET\n network 10.90.0.0 0.0.255.255\n eigrp router-id 10.90.255.2\n exit-address-family') + '\nipv6 router eigrp 100\n eigrp router-id 10.255.40.2\ninterface Gi0/0/0.10\n ipv6 eigrp 100\ninterface Gi0/0/3\n ipv6 eigrp 100' },
    'va-piscine': { ifs: { Lo0: lo(3), 'Gi0/0/0': { ip: '10.40.12.2/30', desc: 'vers va-core' }, 'Gi0/0/1': { ip: '10.40.32.1/30', bw: 100000, desc: 'pont radio va-arena' }, 'Gi0/0/3': { ip: '10.41.30.1/24', up: true, desc: 'caisses piscine' } },
      cfg: 'key chain VALLON-KEYS\n key 2\n key-string Gala-du-Vallon\ninterface Gi0/0/0\n ip authentication mode eigrp 100 md5\n ip authentication key-chain eigrp 100 VALLON-KEYS\n' + classic('10.255.40.2', NETS, ' passive-interface Gi0/0/3') },
  },
  links: [['va-core:Gi0/0/0', 'va-nord:Gi0/0/0'], ['va-nord:Gi0/0/1', 'va-arena:Gi0/0/0'], ['va-core:Gi0/0/1', 'va-piscine:Gi0/0/0', 'MD5'], ['va-piscine:Gi0/0/1', 'va-arena:Gi0/0/1', 'pont radio']],
  vlinks: [['va-core:Gi0/0/0.10', 'va-nord:Gi0/0/0.10'], ['va-core:Gi0/0/0.20', 'va-nord:Gi0/0/0.20'], ['va-nord:Gi0/0/1.10', 'va-arena:Gi0/0/0.10'], ['va-nord:Gi0/0/1.20', 'va-arena:Gi0/0/0.20']],
  pos: { 'va-core': [75, 50], 'va-nord': [380, 50], 'va-arena': [685, 50], 'va-piscine': [380, 235] },
  objectives: [
    { t: 'va-core et va-piscine sont voisins, authentifiés en MD5', c: (L, A) => A.auth(L, 'va-core', 'va-piscine', 'md5') },
    { t: 'De va-core, les caisses de l\'arena (10.41.20.0/24) passent par va-nord et lui seul', c: (L, A) => A.via(L, 'va-core', '10.41.20.0/24').join() === 'va-nord' },
    { t: 'La piscine connaît les caisses de l\'arena, et toutes les caisses joignent 10.41.10.1', c: (L, A) => D(L, A, 'va-piscine', ['10.41.20.0/24']) && A.ping(L, 'va-piscine', '10.41.20.1', { src: '10.41.30.1' }) && A.ping(L, 'va-piscine', '10.41.10.1', { src: '10.41.30.1' }) && A.ping(L, 'va-arena', '10.41.10.1', { src: '10.41.20.1' }) },
    { t: 'Chaque routeur a un router-ID EIGRP unique, égal à sa loopback', c: (L, A) => all([['va-core', 1], ['va-nord', 5], ['va-arena', 2], ['va-piscine', 3]], ([r, n]) => { const o = A.eig(L, r, { as: 100 }); return !!o && o.arid === '10.255.40.' + n; }) },
    { t: 'VRF BILLET : la billetterie de l\'arena joint ses serveurs (10.90.10.1), sans apparaître dans la table globale', c: (L, A) => A.nbr(L, 'va-nord', 'va-arena', { vrf: 'BILLET', as: 200 }) && A.ping(L, 'va-arena', '10.90.10.1', { vrf: 'BILLET', src: '10.90.20.1' }) && !A.routes(L, 'va-arena').some(e => /^10\.90\./.test(e.k)) },
    { t: 'IPv6 : le public de l\'arena joint les serveurs (2001:db8:40:10::1)', c: (L, A) => A.nbr(L, 'va-nord', 'va-arena', { af: 6 }) && A.ping(L, 'va-arena', '2001:db8:40:10::1', { src: '2001:db8:40:20::1' }) },
    { t: 'Le pont radio reste un secours : va-piscine et va-arena sont voisins, aucune route statique', c: (L, A) => A.nbr(L, 'va-piscine', 'va-arena') && A.noStatic(L) && A.nbr(L, 'va-core', 'va-piscine') },
  ],
  hints: [
    'Fais d\'abord le périmètre, sans rien corriger : pour chaque monde (IPv4, IPv6, VRF BILLET), la liste des voisins sur chaque routeur. Les voisins manquants sont une famille de pannes ; les routes manquantes malgré un voisin présent en sont une autre.',
    'va-nord a ses voisins, mais n\'annonce pas l\'arena : <code>show ip eigrp neighbors detail</code> sur va-core. La piscine reçoit l\'annonce de l\'arena mais l\'ignore : <code>show ip eigrp events</code> sur va-piscine.',
    'Cinq causes : <i>stub</i> sur un routeur de transit ; numéro de <b>clé</b> différent à texte égal ; router-ID en double ; famille VRF sans <code>autonomous-system</code> ; <code>shutdown</code> dans un <code>af-interface</code> IPv6.',
    'va-nord : <code>no eigrp stub</code> en IPv4 ; en IPv6, <code>af-interface g0/0/1.10</code>, <code>no shutdown</code>. va-arena : <code>address-family ipv4 vrf BILLET</code>, <code>autonomous-system 200</code>. va-piscine : dans la chaîne, <code>key 1</code> avec <code>Gala-du-Vallon</code> et <code>no key 2</code> ; <code>eigrp router-id 10.255.40.3</code>.',
  ],
  solution: {
    'va-core': 'enable\nshow ip eigrp neighbors detail\nshow ipv6 eigrp neighbors\nshow ip eigrp vrf BILLET neighbors\ndebug eigrp packets\nundebug all\nshow key chain',
    'va-nord': 'enable\nshow running-config | section router eigrp\nconfigure terminal\nrouter eigrp VALLON\n address-family ipv4 unicast autonomous-system 100\n  no eigrp stub\n exit-address-family\n address-family ipv6 unicast autonomous-system 100\n  af-interface g0/0/1.10\n   no shutdown\nend',
    'va-arena': 'enable\nshow ip protocols vrf BILLET\nconfigure terminal\nrouter eigrp 100\n address-family ipv4 vrf BILLET\n  autonomous-system 200\nend\nping vrf BILLET 10.90.10.1 source g0/0/2\nping 2001:db8:40:10::1 source g0/0/3',
    'va-piscine': 'enable\nshow ip eigrp events\nconfigure terminal\nkey chain VALLON-KEYS\n key 1\n  key-string Gala-du-Vallon\n exit\n no key 2\nrouter eigrp 100\n eigrp router-id 10.255.40.3\nend\nshow ip route eigrp\ntraceroute 10.41.20.1',
  },
  solOrder: ['va-core', 'va-nord', 'va-arena', 'va-piscine'],
},
];
// mission 5 : cinq routeurs en named mode, mêmes lignes partout, sauf va-core qui garde un vieux maximum-paths 1
for (const [rn, r] of Object.entries(LABS[4].routers)) r.cfg = `router eigrp VALLON\n address-family ipv4 unicast autonomous-system 100\n${r.ifs['Gi0/0/3'] ? ' af-interface Gi0/0/3\n passive-interface\n exit-af-interface\n' : ''}${rn === 'va-core' ? ' topology base\n maximum-paths 1\n exit-af-topology\n' : ''} network 10.40.0.0 0.1.255.255\n network 10.255.40.0 0.0.0.255\n eigrp router-id ${r.ifs.Lo0.ip.split('/')[0]}`;
X.LABS = LABS; // référence gardée dans l'espace du cours : G.LABS disparaît après le chargement
G.LABS = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

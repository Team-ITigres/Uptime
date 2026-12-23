/* Uptime — cours EIGRP et OSPF avancé : les 8 missions. Chaque objectif interroge l'état calculé par sim.js (voisinages,
   table de topologie, LSDB, table de routage), jamais la frappe. Toutes les solutions se rejouent au terminal. */
(function (G) {
'use strict';
const X = G.IGP;
const ospf = (rid, nets, more = '') => `router ospf 1\n router-id ${rid}\n${nets.map(n => ' network ' + n).join('\n')}\n${more}`;
const eigrp = (rid, more = '') => `router eigrp 65\n eigrp router-id ${rid}\n network 10.0.0.0\n${more}`;
const p2p = (...ifs) => ifs.map(i => `interface ${i}\n ip ospf network point-to-point`).join('\n');
const lo = n => ({ ip: `10.255.0.${n}/32` }), lc = n => ({ ip: `10.255.4.${n}/32` });
const all = (list, f) => list.every(f);
const isP2P = (L, A, rn, ifn) => A.oif(L, rn, ifn)?.type === 'POINT_TO_POINT';
const lanOff = (L, A, rn, ifn) => { const x = A.oif(L, rn, ifn); return !!x && x.passive; };

const LABS = [
// ================================================================== 1
{
  id: 'encigp-1', n: 1, title: 'Le gymnase entre dans l\'AS 65', level: 'Fondation', mins: 20, show: ['d'],
  brief: `<p>Le centre d'entraînement tourne en <b>EIGRP, AS 65</b>, depuis qu'Ondalis l'a câblé. Un troisième routeur, <b>ce-gym</b>, vient d'être posé au gymnase : il est adressé, mais ne parle encore aucun protocole.</p>
<ul><li>Fais entrer <b>ce-gym</b> dans l'AS 65, avec le router-ID <code>10.255.4.3</code>.</li>
<li>Il doit devenir voisin de <b>ce-nord</b> <i>et</i> de <b>ce-sud</b>. Ondalis assure que ce-sud « est prêt » : vérifie.</li>
<li>Le réseau du gymnase, <code>10.4.30.0/24</code> (Gi0/0/2), doit être annoncé, mais aucun Hello ne doit y sortir.</li></ul>`,
  routers: {
    'ce-gym': { ifs: { Lo0: lc(3), 'Gi0/0/0': { ip: '10.4.13.2/30', desc: 'vers ce-nord' }, 'Gi0/0/1': { ip: '10.4.23.2/30', desc: 'vers ce-sud' }, 'Gi0/0/2': { ip: '10.4.30.1/24', up: true, desc: 'LAN gymnase' } } },
    'ce-nord': { ifs: { Lo0: lc(1), 'Gi0/0/0': { ip: '10.4.12.1/30', desc: 'vers ce-sud' }, 'Gi0/0/1': { ip: '10.4.13.1/30', desc: 'vers ce-gym' }, 'Gi0/0/2': { ip: '10.4.10.1/24', up: true, desc: 'LAN bureaux' } }, cfg: eigrp('10.255.4.1', ' passive-interface Lo0\n passive-interface Gi0/0/2') },
    'ce-sud': { ifs: { Lo0: lc(2), 'Gi0/0/0': { ip: '10.4.12.2/30', desc: 'vers ce-nord' }, 'Gi0/0/1': { ip: '10.4.23.1/30', desc: 'vers ce-gym' }, 'Gi0/0/2': { ip: '10.4.20.1/24', up: true, desc: 'LAN vestiaires' } }, cfg: eigrp('10.255.4.2', ' passive-interface default\n no passive-interface Gi0/0/0') },
  },
  links: [['ce-nord:Gi0/0/0', 'ce-sud:Gi0/0/0'], ['ce-nord:Gi0/0/1', 'ce-gym:Gi0/0/0', '10.4.13.0'], ['ce-sud:Gi0/0/1', 'ce-gym:Gi0/0/1', '10.4.23.0']],
  stubs: [{ r: 'ce-nord', label: '10.4.10.0/24', up: true }, { r: 'ce-sud', label: '10.4.20.0/24', up: true }, { r: 'ce-gym', label: '10.4.30.0/24 · gymnase' }],
  pos: { 'ce-nord': [110, 95], 'ce-sud': [650, 95], 'ce-gym': [380, 195] },
  areas: [{ label: 'Centre d\'entraînement · EIGRP AS 65', x: 14, y: 4, w: 732, h: 292, mid: true }],
  objectives: [
    { t: 'ce-gym exécute EIGRP dans l\'AS 65, router-ID 10.255.4.3', c: (L, A) => { const e = A.eig(L, 'ce-gym'); return !!e && e.as === 65 && e.arid === A.ip2n('10.255.4.3') && e.rid != null; } },
    { t: 'Voisinage établi entre ce-gym et ce-nord', c: (L, A) => A.enbr(L, 'ce-gym', 'ce-nord') },
    { t: 'Voisinage établi entre ce-gym et ce-sud', c: (L, A) => A.enbr(L, 'ce-gym', 'ce-sud') },
    { t: '10.4.30.0/24 est annoncé sans aucun Hello sur Gi0/0/2 (interface passive)', c: (L, A) => !!A.eif(L, 'ce-gym', 'Gi0/0/2')?.passive },
    { t: 'ce-nord atteint 10.4.30.0/24 par une route D dont le prochain saut est ce-gym', c: (L, A) => A.route(L, 'ce-nord', '10.4.30.0/24')?.code === 'D' && A.via(L, 'ce-nord', '10.4.30.0/24').join() === 'ce-gym' },
    { t: 'Le gymnase joint les bureaux et les vestiaires (depuis 10.4.30.1)', c: (L, A) => all(['10.4.10.1', '10.4.20.1'], d => A.ping(L, 'ce-gym', d, '10.4.30.1')) },
  ],
  hints: [
    'Comme pour OSPF, tout commence en configuration globale : <code>router eigrp 65</code>. Cette fois, le numéro n\'est pas local : c\'est l\'AS, identique sur tous les voisins.',
    '<code>network 10.4.0.0 0.0.255.255</code> active les trois interfaces d\'un coup, <code>network 10.255.4.3 0.0.0.0</code> la loopback. Le router-ID se pose avec <code>eigrp router-id</code>.',
    'ce-sud reste muet ? Sur ce-sud, <code>show ip protocols</code> liste les interfaces passives. Un <code>passive-interface default</code> oublie toujours quelqu\'un.',
    'Sur ce-sud : <code>router eigrp 65</code> puis <code>no passive-interface g0/0/1</code>. Sur ce-gym : <code>passive-interface g0/0/2</code>. Vérifie avec <code>show ip eigrp neighbors</code>.',
  ],
  solution: {
    'ce-gym': 'enable\nconfigure terminal\nrouter eigrp 65\n eigrp router-id 10.255.4.3\n network 10.4.0.0 0.0.255.255\n network 10.255.4.3 0.0.0.0\n passive-interface g0/0/2\n passive-interface lo0\nend\nshow ip eigrp neighbors',
    'ce-sud': 'enable\nshow ip protocols\nconfigure terminal\nrouter eigrp 65\n no passive-interface g0/0/1\nend',
  },
  solOrder: ['ce-gym', 'ce-sud'],
},
// ================================================================== 2
{
  id: 'encigp-2', n: 2, title: 'Le pont radio qui ne sert à rien', level: 'Intermédiaire', mins: 25, show: ['d'],
  brief: `<p>De <b>ce-nord</b> au gymnase (<code>10.4.30.0/24</code>), deux chemins : la fibre par <b>ce-sud</b>, et un pont radio à 200 Mb/s par <b>ce-pont</b>. Karim le paie, et il ne transporte rien : EIGRP ne l'utilise pas.</p>
<ul><li>Trouve pourquoi ce-pont n'est même pas <b>feasible successor</b> sur ce-nord, et corrige la cause <b>là où elle se trouve</b>.</li>
<li>Répartis ensuite le trafic de ce-nord sur les deux chemins, avec la <b>plus petite variance</b> qui suffit.</li>
<li>Interdit de tricher sur <code>bandwidth</code> : 200 000 kb/s est le vrai débit de la radio, et la QoS s'en sert.</li></ul>`,
  routers: {
    'ce-nord': { ifs: { Lo0: lc(1), 'Gi0/0/0': { ip: '10.4.12.1/30', desc: 'fibre vers ce-sud' }, 'Gi0/0/1': { ip: '10.4.14.1/30', bw: 200000, desc: 'radio vers ce-pont' }, 'Gi0/0/2': { ip: '10.4.10.1/24', up: true, desc: 'LAN bureaux' } }, cfg: eigrp('10.255.4.1', ' passive-interface Gi0/0/2\n passive-interface Lo0') },
    'ce-sud': { ifs: { Lo0: lc(2), 'Gi0/0/0': { ip: '10.4.12.2/30' }, 'Gi0/0/1': { ip: '10.4.23.1/30', desc: 'fibre vers ce-gym' } }, cfg: eigrp('10.255.4.2', ' passive-interface Lo0') },
    'ce-pont': { ifs: { Lo0: lc(4), 'Gi0/0/0': { ip: '10.4.14.2/30', bw: 200000, desc: 'radio vers ce-nord' }, 'Gi0/0/1': { ip: '10.4.34.1/30', dly: 20, desc: 'TEST ondalis - a remettre' } }, cfg: eigrp('10.255.4.4', ' passive-interface Lo0') },
    'ce-gym': { ifs: { Lo0: lc(3), 'Gi0/0/0': { ip: '10.4.23.2/30' }, 'Gi0/0/1': { ip: '10.4.34.2/30' }, 'Gi0/0/2': { ip: '10.4.30.1/24', up: true, desc: 'LAN gymnase' } }, cfg: eigrp('10.255.4.3', ' passive-interface Gi0/0/2\n passive-interface Lo0') },
  },
  links: [['ce-nord:Gi0/0/0', 'ce-sud:Gi0/0/0'], ['ce-nord:Gi0/0/1', 'ce-pont:Gi0/0/0', 'radio 200 Mb/s'], ['ce-sud:Gi0/0/1', 'ce-gym:Gi0/0/0'], ['ce-pont:Gi0/0/1', 'ce-gym:Gi0/0/1']],
  stubs: [{ r: 'ce-nord', label: '10.4.10.0/24' }, { r: 'ce-gym', label: '10.4.30.0/24' }],
  pos: { 'ce-nord': [110, 140], 'ce-sud': [380, 65], 'ce-pont': [380, 225], 'ce-gym': [650, 140] },
  areas: [{ label: 'EIGRP AS 65', x: 14, y: 4, w: 732, h: 292 }],
  objectives: [
    { t: 'Tu as consulté tous les chemins connus de ce-nord, même ceux qui échouent à la condition de faisabilité', c: (L, A) => A.ev(L, 'eigrp-all', e => e.rn === 'ce-nord') },
    { t: 'ce-pont est feasible successor de ce-nord vers 10.4.30.0/24', c: (L, A) => A.isFS(L, 'ce-nord', '10.4.30.0/24', 'ce-pont') },
    { t: 'La table de routage de ce-nord installe les deux prochains sauts', c: (L, A) => A.via(L, 'ce-nord', '10.4.30.0/24').sort().join() === 'ce-pont,ce-sud' },
    { t: 'La variance de ce-nord est la plus petite qui convienne', c: (L, A) => { const e = A.top(L, 'ce-nord', '10.4.30.0/24'), v = A.eig(L, 'ce-nord').variance; const c = e && e.cands.find(z => z.nbr === 'ce-pont'); return !!c && v > 1 && v * e.fd >= c.metric && (v - 1) * e.fd < c.metric; } },
    { t: 'Rien de faussé : bandwidth de la radio intact, ce-sud reste le successor (FD 3328), et le gymnase répond par les deux chemins', c: (L, A) => A.R(L, 'ce-nord').ifs['Gi0/0/1'].bw === 200000 && A.R(L, 'ce-pont').ifs['Gi0/0/0'].bw === 200000 && A.isSucc(L, 'ce-nord', '10.4.30.0/24', 'ce-sud') && A.top(L, 'ce-nord', '10.4.30.0/24').fd === 3328 && A.via(L, 'ce-nord', '10.4.30.0/24').length === 2 && A.ping(L, 'ce-nord', '10.4.30.1', '10.4.10.1') },
  ],
  hints: [
    'Sur ce-nord, <code>show ip eigrp topology</code> ne montre que ce-sud. Ajoute <code>all-links</code> : les chemins refusés apparaissent, avec (métrique/reported distance).',
    'Compare la reported distance de ce-pont (7936) à la FD de ce-nord (3328). Elle devrait être de 3072, comme celle de ce-sud. Quelque chose gonfle la métrique <i>chez ce-pont</i>.',
    'Sur ce-pont, <code>show interfaces g0/0/1</code> : DLY 200 usec au lieu de 10. Le <code>delay</code> d\'un vieux test est resté. <code>no delay</code> sous l\'interface.',
    'Par ce-pont, la métrique devient 13568. 13568 ÷ 3328 = 4,08 : la variance est un entier, donc 5. <code>router eigrp 65</code>, <code>variance 5</code>, puis <code>show ip route 10.4.30.0</code> pour lire le partage.',
  ],
  solution: {
    'ce-nord': 'enable\nshow ip eigrp topology\nshow ip eigrp topology all-links\nconfigure terminal\nrouter eigrp 65\n variance 5\nend\nshow ip route 10.4.30.0',
    'ce-pont': 'enable\nshow interfaces g0/0/1\nconfigure terminal\ninterface g0/0/1\n no delay\nend',
  },
  solOrder: ['ce-pont', 'ce-nord'],
},
// ================================================================== 3
{
  id: 'encigp-3', n: 3, title: 'La bascule d\'EIGRP vers OSPF', level: 'Intermédiaire', mins: 35, show: ['d', 'o'],
  brief: `<p>Karim a tranché : le centre rejoint l'OSPF d'Aurora. La règle d'or d'une migration : <b>le nouveau protocole est monté et vérifié à côté de l'ancien, puis on coupe l'ancien</b>. Pas l'inverse.</p>
<ul><li>Active <b>OSPF 1, area 0</b> sur les trois routeurs (toutes les interfaces, loopbacks comprises). Router-ID : l'adresse de la loopback.</li>
<li>Les LAN (Gi0/0/2) restent annoncés, mais passifs.</li>
<li>Le centre a des liens à 10 Gb/s : bande passante de référence <b>100000</b> partout, comme au siège.</li>
<li>Quand tout est FULL et que la LSDB est complète, retire EIGRP des trois routeurs.</li></ul>
<p>Pendant la cohabitation, observe <code>show ip route</code> : OSPF travaille, mais où sont ses routes ?</p>`,
  routers: {
    'ce-nord': { ifs: { Lo0: lc(1), 'Te0/0/4': { ip: '10.4.12.1/30', desc: '10G vers ce-sud' }, 'Gi0/0/1': { ip: '10.4.13.1/30', desc: '1G vers ce-gym' }, 'Gi0/0/2': { ip: '10.4.10.1/24', up: true, desc: 'LAN bureaux' } }, cfg: eigrp('10.255.4.1', ' passive-interface Gi0/0/2\n passive-interface Lo0') },
    'ce-sud': { ifs: { Lo0: lc(2), 'Te0/0/4': { ip: '10.4.12.2/30', desc: '10G vers ce-nord' }, 'Te0/0/5': { ip: '10.4.23.1/30', desc: '10G vers ce-gym' }, 'Gi0/0/2': { ip: '10.4.20.1/24', up: true, desc: 'LAN vestiaires' } }, cfg: eigrp('10.255.4.2', ' passive-interface Gi0/0/2\n passive-interface Lo0') },
    'ce-gym': { ifs: { Lo0: lc(3), 'Gi0/0/1': { ip: '10.4.13.2/30', desc: '1G vers ce-nord' }, 'Te0/0/5': { ip: '10.4.23.2/30', desc: '10G vers ce-sud' }, 'Gi0/0/2': { ip: '10.4.30.1/24', up: true, desc: 'LAN gymnase' } }, cfg: eigrp('10.255.4.3', ' passive-interface Gi0/0/2\n passive-interface Lo0') },
  },
  links: [['ce-nord:Te0/0/4', 'ce-sud:Te0/0/4', '10 Gb/s'], ['ce-nord:Gi0/0/1', 'ce-gym:Gi0/0/1', '1 Gb/s'], ['ce-sud:Te0/0/5', 'ce-gym:Te0/0/5', '10 Gb/s']],
  stubs: [{ r: 'ce-nord', label: '10.4.10.0/24', up: true }, { r: 'ce-sud', label: '10.4.20.0/24', up: true }, { r: 'ce-gym', label: '10.4.30.0/24' }],
  pos: { 'ce-nord': [150, 95], 'ce-sud': [610, 95], 'ce-gym': [380, 195] },
  areas: [{ label: 'EIGRP 65, puis OSPF area 0', x: 14, y: 4, w: 732, h: 292, mid: true }],
  objectives: [
    { t: 'Les trois adjacences OSPF du triangle sont FULL', c: (L, A) => A.nbr(L, 'ce-nord', 'ce-sud') === 'FULL' && A.nbr(L, 'ce-nord', 'ce-gym') === 'FULL' && A.nbr(L, 'ce-sud', 'ce-gym') === 'FULL' },
    { t: 'Router-ID : 10.255.4.1, 10.255.4.2 et 10.255.4.3, configurés explicitement', c: (L, A) => ['ce-nord', 'ce-sud', 'ce-gym'].every((r, i) => A.rid(L, r) === '10.255.4.' + (i + 1) && A.R(L, r).ospf.rid != null) },
    { t: 'Référence 100000 sur les trois routeurs', c: (L, A) => all(['ce-nord', 'ce-sud', 'ce-gym'], r => A.R(L, r).ospf?.refbw === 100000) },
    { t: 'Les trois LAN sont dans OSPF et passifs', c: (L, A) => all(['ce-nord', 'ce-sud', 'ce-gym'], r => lanOff(L, A, r, 'Gi0/0/2')) },
    { t: 'Plus aucun processus EIGRP, et ce-nord voit les LAN distants en O', c: (L, A) => all(['ce-nord', 'ce-sud', 'ce-gym'], r => !A.eig(L, r)) && all(['10.4.20.0/24', '10.4.30.0/24'], p => A.route(L, 'ce-nord', p)?.code === 'O') },
    { t: 'ce-nord joint le gymnase par les liens à 10 Gb/s, via ce-sud, coût 120', c: (L, A) => A.route(L, 'ce-nord', '10.4.30.0/24')?.cost === 120 && A.via(L, 'ce-nord', '10.4.30.0/24').join() === 'ce-sud' },
    { t: 'Bureaux, vestiaires et gymnase se joignent après la coupure d\'EIGRP', c: (L, A) => all(['ce-nord', 'ce-sud', 'ce-gym'], r => !A.eig(L, r)) && A.ping(L, 'ce-nord', '10.4.30.1', '10.4.10.1') && A.ping(L, 'ce-sud', '10.4.30.1', '10.4.20.1') },
  ],
  hints: [
    'Un seul <code>network 10.0.0.0 0.255.255.255 area 0</code> suffit par routeur : toutes les interfaces du centre sont dans 10/8, chacune sera annoncée avec son propre masque.',
    'OSPF FULL et pourtant aucune route <code>O</code> ? C\'est attendu : EIGRP interne (90) passe avant OSPF (110). Vérifie la LSDB (<code>show ip ospf database router</code>), pas la table.',
    '<code>auto-cost reference-bandwidth 100000</code> : 10 Gb/s coûte 10, 1 Gb/s coûte 100. Un seul routeur oublié et les coûts ne se comparent plus.',
    'Ordre de la bascule : OSPF sur les trois, contrôle des voisins, puis <code>no router eigrp 65</code> sur chacun. Contrôle avec <code>show ip route ospf</code>.',
  ],
  solution: Object.fromEntries(['ce-nord', 'ce-sud', 'ce-gym'].map((r, i) => [r, `enable\nconfigure terminal\nrouter ospf 1\n router-id 10.255.4.${i + 1}\n auto-cost reference-bandwidth 100000\n network 10.0.0.0 0.255.255.255 area 0\n passive-interface g0/0/2\n exit\n do show ip ospf neighbor\n no router eigrp 65\nend\nshow ip route ospf`])),
},
// ================================================================== 4
{
  id: 'encigp-4', n: 4, title: 'Quatre sites, quatre silences', level: 'Avancé', mins: 35, show: ['o'],
  brief: `<p>Lundi, 7 h 40. Dans la nuit, Ondalis a « harmonisé » la configuration OSPF des quatre sites. Ce matin, <b>aucun</b> n'est joignable depuis <b>rt-siege</b>. Tout devrait être en area 0.</p>
<ul><li>Rétablis les quatre sites : un symptôme différent pour chacun, et l'un d'eux cache deux pannes.</li>
<li>Standard d'Aurora : liens de transit en <b>point-to-point des deux côtés</b>, timers et MTU <b>par défaut</b> (pas de <code>mtu-ignore</code>).</li>
<li>Le <code>passive-interface default</code> de rt-billet est voulu : il doit rester.</li></ul>
<p>LAN des sites : stade <code>10.2.10.0/24</code>, boutique <code>10.3.10.0/24</code>, billetterie <code>10.5.10.0/24</code>, dépôt <code>10.6.10.0/24</code>.</p>`,
  routers: {
    'rt-siege': { ifs: { Lo0: lo(1), 'Gi0/0/0': { ip: '10.0.12.1/30', desc: 'vers rt-stade' }, 'Gi0/0/1': { ip: '10.0.13.1/30', desc: 'vers rt-boutique' }, 'Gi0/0/2': { ip: '10.0.14.1/30', desc: 'vers rt-billet' }, 'Gi0/0/3': { ip: '10.0.15.1/30', desc: 'vers rt-depot' } }, cfg: ospf('10.255.0.1', ['10.0.0.0 0.255.255.255 area 0'], p2p('Gi0/0/1', 'Gi0/0/2', 'Gi0/0/3')) },
    'rt-stade': { ifs: { Lo0: lo(2), 'Gi0/0/0': { ip: '10.0.12.2/30' }, 'Gi0/0/2': { ip: '10.2.10.1/24', up: true, desc: 'LAN stade' } }, cfg: ospf('10.255.0.2', ['10.0.0.0 0.255.255.255 area 0'], ' passive-interface Gi0/0/2\n' + p2p('Gi0/0/0')) },
    'rt-boutique': { ifs: { Lo0: lo(3), 'Gi0/0/0': { ip: '10.0.13.2/30' }, 'Gi0/0/2': { ip: '10.3.10.1/24', up: true, desc: 'LAN boutique' } }, cfg: ospf('10.255.0.3', ['10.0.0.0 0.255.255.255 area 0'], ' passive-interface Gi0/0/2\n' + p2p('Gi0/0/0') + '\n ip mtu 1400') },
    'rt-billet': { ifs: { Lo0: lo(4), 'Gi0/0/0': { ip: '10.0.14.2/30' }, 'Gi0/0/2': { ip: '10.5.10.1/24', up: true, desc: 'LAN billetterie' } }, cfg: ospf('10.255.0.4', ['10.0.0.0 0.255.255.255 area 0'], ' passive-interface default\n' + p2p('Gi0/0/0')) },
    'rt-depot': { ifs: { Lo0: lo(5), 'Gi0/0/0': { ip: '10.0.15.2/30' }, 'Gi0/0/2': { ip: '10.6.10.1/24', up: true, desc: 'LAN depot' } }, cfg: ospf('10.255.0.5', ['10.0.15.0 0.0.0.3 area 1', '10.6.10.0 0.0.0.255 area 0', '10.255.0.5 0.0.0.0 area 0'], ' passive-interface Gi0/0/2\n' + p2p('Gi0/0/0') + '\n ip ospf hello-interval 5') },
  },
  links: [['rt-siege:Gi0/0/0', 'rt-stade:Gi0/0/0'], ['rt-siege:Gi0/0/1', 'rt-boutique:Gi0/0/0'], ['rt-siege:Gi0/0/2', 'rt-billet:Gi0/0/0'], ['rt-siege:Gi0/0/3', 'rt-depot:Gi0/0/0']],
  pos: { 'rt-siege': [380, 140], 'rt-stade': [110, 60], 'rt-boutique': [650, 60], 'rt-billet': [110, 232], 'rt-depot': [650, 232] },
  areas: [{ label: 'Area 0 (prévue partout)', x: 14, y: 4, w: 732, h: 292, a: '0' }],
  objectives: [
    { t: 'rt-stade : FULL, et le siège apprend 10.2.10.0/24', c: (L, A) => A.nbr(L, 'rt-siege', 'rt-stade') === 'FULL' && A.route(L, 'rt-siege', '10.2.10.0/24')?.code === 'O' },
    { t: 'rt-boutique : FULL avec une MTU de 1500 des deux côtés, sans mtu-ignore', c: (L, A) => A.nbr(L, 'rt-siege', 'rt-boutique') === 'FULL' && all([['rt-siege', 'Gi0/0/1'], ['rt-boutique', 'Gi0/0/0']], ([r, i]) => { const x = A.R(L, r).ifs[i]; return x.mtu === 1500 && !x.o.mtuIgn; }) },
    { t: 'rt-billet : FULL, et passive-interface default toujours en place', c: (L, A) => A.nbr(L, 'rt-siege', 'rt-billet') === 'FULL' && !!A.R(L, 'rt-billet').ospf?.pasDef && lanOff(L, A, 'rt-billet', 'Gi0/0/2') },
    { t: 'rt-depot : FULL en area 0, timers 10/40', c: (L, A) => { const x = A.oif(L, 'rt-depot', 'Gi0/0/0'); return A.nbr(L, 'rt-siege', 'rt-depot') === 'FULL' && x.area === '0' && x.hello === 10 && x.dead === 40; } },
    { t: 'Les huit extrémités de transit sont en point-to-point', c: (L, A) => all([['rt-siege', 'Gi0/0/0'], ['rt-siege', 'Gi0/0/1'], ['rt-siege', 'Gi0/0/2'], ['rt-siege', 'Gi0/0/3'], ['rt-stade', 'Gi0/0/0'], ['rt-boutique', 'Gi0/0/0'], ['rt-billet', 'Gi0/0/0'], ['rt-depot', 'Gi0/0/0']], ([r, i]) => isP2P(L, A, r, i)) },
    { t: 'Le siège joint les quatre LAN', c: (L, A) => all(['10.2.10.1', '10.3.10.1', '10.5.10.1', '10.6.10.1'], d => A.ping(L, 'rt-siege', d, '10.255.0.1')) },
  ],
  hints: [
    'Commence par <code>show ip ospf neighbor</code> sur rt-siege : un voisin FULL, un bloqué en EXSTART ou EXCHANGE, deux absents. Trois familles de pannes différentes.',
    'rt-stade est FULL mais n\'apporte aucune route : compare la ligne <code>Network Type</code> de <code>show ip ospf interface g0/0/0</code> des deux côtés. OSPF ne négocie pas ce type et ne se plaint pas.',
    'Les absents : <code>show logging</code> sur rt-siege dénonce une area, et <code>show ip ospf interface g0/0/0</code> sur rt-billet affiche « No Hellos (Passive interface) ». Une fois l\'area de rt-depot corrigée, <code>debug ip ospf hello</code> révèle sa deuxième panne.',
    'Remèdes : point-to-point sur Gi0/0/0 de rt-siege ; <code>no ip mtu</code> sur rt-boutique ; <code>no passive-interface g0/0/0</code> sur rt-billet ; sur rt-depot, <code>no network 10.0.15.0 0.0.0.3 area 1</code>, la même ligne en area 0, puis <code>no ip ospf hello-interval</code>.',
  ],
  solution: {
    'rt-siege': 'enable\nshow ip ospf neighbor\nshow logging\nconfigure terminal\ninterface g0/0/0\n ip ospf network point-to-point\nend',
    'rt-boutique': 'enable\nconfigure terminal\ninterface g0/0/0\n no ip mtu\nend',
    'rt-billet': 'enable\nshow ip ospf interface g0/0/0\nconfigure terminal\nrouter ospf 1\n no passive-interface g0/0/0\nend',
    'rt-depot': 'enable\nconfigure terminal\nrouter ospf 1\n no network 10.0.15.0 0.0.0.3 area 1\n network 10.0.15.0 0.0.0.3 area 0\n exit\ninterface g0/0/0\n no ip ospf hello-interval\nend\nshow ip ospf neighbor',
  },
  solOrder: ['rt-siege', 'rt-boutique', 'rt-billet', 'rt-depot'],
},
// ================================================================== 5
{
  id: 'encigp-5', n: 5, title: 'Trois areas pour Aurora', level: 'Intermédiaire', mins: 40, show: ['o'],
  brief: `<p>Une seule area pour toute l'entreprise, c'est fini. Le siège devient le backbone, chaque grand site son area. <b>rt-siege</b> (priorité 0) et <b>rt-boutique</b> sont prêts. À toi de configurer <b>core1</b>, <b>core2</b> et <b>rt-stade</b>.</p>
<ul><li>Router-ID = loopback. Loopbacks de core1 et core2 dans l'area 0.</li>
<li><b>Area 0</b> : le segment du siège <code>10.0.0.0/24</code>, qui reste en <b>broadcast</b>. core1 doit être <b>DR</b>, core2 <b>BDR</b>, grâce à la priorité (200 et 100).</li>
<li><b>Area 1</b> : core1 – rt-stade et tout le stade. <b>Area 2</b> : core2 – rt-boutique. Les deux liens de transit sont en <b>point-to-point</b>.</li>
<li>Sur rt-stade : <code>passive-interface default</code>, seul le lien vers core1 parle.</li></ul>`,
  routers: {
    core1: { ifs: { Lo0: lo(11), 'Gi0/0/0': { ip: '10.0.0.11/24', desc: 'segment du siege' }, 'Gi0/0/1': { ip: '10.0.112.1/30', desc: 'vers rt-stade' } } },
    core2: { ifs: { Lo0: lo(12), 'Gi0/0/0': { ip: '10.0.0.12/24', desc: 'segment du siege' }, 'Gi0/0/1': { ip: '10.0.123.1/30', desc: 'vers rt-boutique' } } },
    'rt-stade': { ifs: { Lo0: lo(2), 'Gi0/0/0': { ip: '10.0.112.2/30', desc: 'vers core1' }, 'Gi0/0/2': { ip: '10.2.10.1/24', up: true, desc: 'LAN stade' } } },
    'rt-siege': { ifs: { Lo0: lo(1), 'Gi0/0/0': { ip: '10.0.0.1/24', desc: 'segment du siege' }, 'Gi0/0/2': { ip: '10.1.20.1/24', up: true, desc: 'serveurs' } }, cfg: ospf('10.255.0.1', ['10.0.0.0 0.255.255.255 area 0'], ' passive-interface Gi0/0/2\ninterface Gi0/0/0\n ip ospf priority 0') },
    'rt-boutique': { ifs: { Lo0: lo(3), 'Gi0/0/0': { ip: '10.0.123.2/30', desc: 'vers core2' }, 'Gi0/0/2': { ip: '10.3.10.1/24', up: true, desc: 'LAN boutique' } }, cfg: ospf('10.255.0.3', ['10.0.0.0 0.255.255.255 area 2'], ' passive-interface default\n no passive-interface Gi0/0/0\n' + p2p('Gi0/0/0')) },
  },
  links: [['core1:Gi0/0/1', 'rt-stade:Gi0/0/0'], ['core2:Gi0/0/1', 'rt-boutique:Gi0/0/0']],
  lans: [{ id: 'sw-siege', ends: ['core1:Gi0/0/0', 'core2:Gi0/0/0', 'rt-siege:Gi0/0/0'], label: '10.0.0.0/24' }],
  pos: { 'rt-stade': [85, 205], core1: [265, 205], core2: [495, 205], 'rt-boutique': [675, 205], 'rt-siege': [380, 58], 'sw-siege': [380, 140] },
  areas: [{ label: 'Area 1', x: 12, y: 150, w: 290, h: 128, a: '1' }, { label: 'Area 0', x: 222, y: 4, w: 316, h: 286, a: '0' }, { label: 'Area 2', x: 458, y: 150, w: 290, h: 128, a: '2', end: true }],
  objectives: [
    { t: 'Router-ID : 10.255.0.11 (core1), 10.255.0.12 (core2), 10.255.0.2 (rt-stade)', c: (L, A) => A.rid(L, 'core1') === '10.255.0.11' && A.rid(L, 'core2') === '10.255.0.12' && A.rid(L, 'rt-stade') === '10.255.0.2' },
    { t: 'core1 est ABR entre les areas 0 et 1, core2 entre les areas 0 et 2', c: (L, A) => A.abr(L, 'core1') && L.c.areas.core1.has('1') && A.abr(L, 'core2') && L.c.areas.core2.has('2') },
    { t: 'Sur le segment du siège : core1 DR, core2 BDR, rt-siege DROTHER', c: (L, A) => A.role(L, 'core1', 'Gi0/0/0') === 'DR' && A.role(L, 'core2', 'Gi0/0/0') === 'BDR' && A.role(L, 'rt-siege', 'Gi0/0/0') === 'DROTH' },
    { t: 'Priorités 200 et 100, segment toujours en broadcast', c: (L, A) => A.oif(L, 'core1', 'Gi0/0/0')?.prio === 200 && A.oif(L, 'core2', 'Gi0/0/0')?.prio === 100 && all(['core1', 'core2', 'rt-siege'], r => A.oif(L, r, 'Gi0/0/0')?.type === 'BROADCAST') },
    { t: 'core1 – rt-stade et core2 – rt-boutique : FULL, en point-to-point des deux côtés', c: (L, A) => A.nbr(L, 'core1', 'rt-stade') === 'FULL' && A.nbr(L, 'core2', 'rt-boutique') === 'FULL' && all([['core1', 'Gi0/0/1'], ['rt-stade', 'Gi0/0/0'], ['core2', 'Gi0/0/1'], ['rt-boutique', 'Gi0/0/0']], ([r, i]) => isP2P(L, A, r, i)) },
    { t: 'rt-stade : passif par défaut, seul Gi0/0/0 envoie des Hello, le LAN est annoncé', c: (L, A) => { const o = A.R(L, 'rt-stade').ospf; return !!o && o.pasDef && [...o.npas].join() === 'Gi0/0/0' && A.route(L, 'core1', '10.2.10.0/24')?.code === 'O'; } },
    { t: 'Le stade et la boutique s\'apprennent en O IA et se joignent', c: (L, A) => A.route(L, 'rt-stade', '10.3.10.0/24')?.code === 'O IA' && A.route(L, 'rt-boutique', '10.2.10.0/24')?.code === 'O IA' && A.ping(L, 'rt-stade', '10.3.10.1', '10.2.10.1') },
  ],
  hints: [
    'Un ABR n\'a aucune commande spéciale : il lui suffit d\'une interface dans l\'area 0 et d\'une autre ailleurs. Une ligne <code>network</code> précise par interface évite les surprises.',
    'Sur core1 : <code>10.0.0.0 0.0.0.255 area 0</code>, <code>10.255.0.11 0.0.0.0 area 0</code>, <code>10.0.112.0 0.0.0.3 area 1</code>. Même schéma sur core2, avec l\'area 2.',
    'L\'élection n\'est pas préemptive. Pose les priorités <b>avant</b> d\'activer OSPF, et core1 avant core2. Trop tard ? <code>clear ip ospf process</code> sur l\'usurpateur.',
    'Sur rt-stade : <code>router ospf 1</code>, <code>router-id</code>, <code>passive-interface default</code>, <code>no passive-interface g0/0/0</code>, <code>network 10.0.0.0 0.255.255.255 area 1</code>, puis le type point-to-point sous Gi0/0/0.',
  ],
  solution: {
    core1: 'enable\nconfigure terminal\ninterface g0/0/0\n ip ospf priority 200\ninterface g0/0/1\n ip ospf network point-to-point\nrouter ospf 1\n router-id 10.255.0.11\n network 10.0.0.0 0.0.0.255 area 0\n network 10.255.0.11 0.0.0.0 area 0\n network 10.0.112.0 0.0.0.3 area 1\nend',
    core2: 'enable\nconfigure terminal\ninterface g0/0/0\n ip ospf priority 100\ninterface g0/0/1\n ip ospf network point-to-point\nrouter ospf 1\n router-id 10.255.0.12\n network 10.0.0.0 0.0.0.255 area 0\n network 10.255.0.12 0.0.0.0 area 0\n network 10.0.123.0 0.0.0.3 area 2\nend\nshow ip ospf interface brief',
    'rt-stade': 'enable\nconfigure terminal\ninterface g0/0/0\n ip ospf network point-to-point\nrouter ospf 1\n router-id 10.255.0.2\n passive-interface default\n no passive-interface g0/0/0\n network 10.0.0.0 0.255.255.255 area 1\nend\nshow ip route ospf',
  },
  solOrder: ['core1', 'core2', 'rt-stade'],
},
// ================================================================== 6
{
  id: 'encigp-6', n: 6, title: 'Une seule ligne, et des secrets', level: 'Avancé', mins: 40, show: ['o'],
  brief: `<p>Les tables d'Aurora débordent, et l'auditrice a posé deux questions gênantes. Quatre demandes, trois routeurs :</p>
<ol><li>Les réseaux du stade <code>10.2.16.0/24</code> à <code>10.2.19.0/24</code> ne doivent plus sortir de l'area 1 que sous la forme d'<b>un seul résumé</b>, le plus précis possible.</li>
<li>Le réseau d'essais <code>10.2.48.0/24</code> ne doit <b>jamais quitter l'area 1</b>.</li>
<li>Les quatre réseaux du partenaire (<code>172.16.0.0/24</code> à <code>172.16.3.0/24</code>), redistribués par <b>rt-siege</b>, deviennent <b>un seul LSA 5</b>.</li>
<li>Le réseau des terminaux de paiement <code>10.2.32.0/24</code> ne doit <b>pas entrer dans l'area 2</b>, mais le backbone doit continuer de le connaître.</li></ol>
<p>À chaque étape, regarde la LSDB <i>et</i> la table de routage : les deux n'ont pas toujours le même avis.</p>`,
  routers: {
    core1: { ifs: { Lo0: lo(11), 'Gi0/0/0': { ip: '10.0.0.11/24' }, 'Gi0/0/1': { ip: '10.0.112.1/30' } }, cfg: ospf('10.255.0.11', ['10.0.0.0 0.0.0.255 area 0', '10.255.0.11 0.0.0.0 area 0', '10.0.112.0 0.0.0.3 area 1'], p2p('Gi0/0/1') + '\ninterface Gi0/0/0\n ip ospf priority 200') },
    core2: { ifs: { Lo0: lo(12), 'Gi0/0/0': { ip: '10.0.0.12/24' }, 'Gi0/0/1': { ip: '10.0.123.1/30' } }, cfg: ospf('10.255.0.12', ['10.0.0.0 0.0.0.255 area 0', '10.255.0.12 0.0.0.0 area 0', '10.0.123.0 0.0.0.3 area 2'], p2p('Gi0/0/1') + '\ninterface Gi0/0/0\n ip ospf priority 100') },
    'rt-siege': { ifs: { Lo0: lo(1), 'Gi0/0/0': { ip: '10.0.0.1/24' }, 'Gi0/0/3': { ip: '192.0.2.2/30', up: true, desc: 'partenaire' } }, cfg: ospf('10.255.0.1', ['10.0.0.0 0.255.255.255 area 0'], ' redistribute static subnets\ninterface Gi0/0/0\n ip ospf priority 0\n' + [0, 1, 2, 3].map(n => `ip route 172.16.${n}.0 255.255.255.0 192.0.2.1`).join('\n')) },
    'rt-stade': { ifs: { Lo0: lo(2), 'Gi0/0/0': { ip: '10.0.112.2/30' }, Lo16: { ip: '10.2.16.1/24', desc: 'tribunes' }, Lo17: { ip: '10.2.17.1/24', desc: 'loges' }, Lo18: { ip: '10.2.18.1/24', desc: 'presse' }, Lo19: { ip: '10.2.19.1/24', desc: 'affichage' }, Lo32: { ip: '10.2.32.1/24', desc: 'terminaux de paiement' }, Lo48: { ip: '10.2.48.1/24', desc: 'essais' } }, cfg: ospf('10.255.0.2', ['10.0.0.0 0.255.255.255 area 1'], p2p('Gi0/0/0', 'Lo16', 'Lo17', 'Lo18', 'Lo19', 'Lo32', 'Lo48')) },
    'rt-boutique': { ifs: { Lo0: lo(3), 'Gi0/0/0': { ip: '10.0.123.2/30' }, 'Gi0/0/2': { ip: '10.3.10.1/24', up: true } }, cfg: ospf('10.255.0.3', ['10.0.0.0 0.255.255.255 area 2'], ' passive-interface Gi0/0/2\n' + p2p('Gi0/0/0')) },
  },
  links: [['core1:Gi0/0/1', 'rt-stade:Gi0/0/0'], ['core2:Gi0/0/1', 'rt-boutique:Gi0/0/0']],
  lans: [{ id: 'sw-siege', ends: ['core1:Gi0/0/0', 'core2:Gi0/0/0', 'rt-siege:Gi0/0/0'], label: '10.0.0.0/24' }],
  pos: { 'rt-stade': [85, 205], core1: [265, 205], core2: [495, 205], 'rt-boutique': [675, 205], 'rt-siege': [380, 58], 'sw-siege': [380, 140] },
  areas: [{ label: 'Area 1', x: 12, y: 150, w: 290, h: 128, a: '1' }, { label: 'Area 0', x: 222, y: 4, w: 316, h: 286, a: '0' }, { label: 'Area 2', x: 458, y: 150, w: 290, h: 128, a: '2', end: true }],
  objectives: [
    { t: 'Dans l\'area 0, les réseaux 10.2.16.0 à 10.2.19.0 tiennent en un seul LSA 3 : 10.2.16.0/22, émis par core1', c: (L, A) => A.lsa3(L, '0', '10.2.16.0/22').join() === 'core1' && all([16, 17, 18, 19], n => !A.lsa3(L, '0', `10.2.${n}.0/24`).length) },
    { t: 'core1 protège le résumé par une route vers Null0', c: (L, A) => !!A.route(L, 'core1', '10.2.16.0/22')?.null0 },
    { t: '10.2.48.0/24 n\'est plus dans l\'area 0, mais core1 le joint toujours', c: (L, A) => !A.lsa3(L, '0', '10.2.48.0/24').length && !A.route(L, 'rt-boutique', '10.2.48.0/24') && A.route(L, 'core1', '10.2.48.0/24')?.code === 'O' && A.R(L, 'core1').ifs['Gi0/0/1'].o.net === 'POINT_TO_POINT' },
    { t: 'Un seul LSA 5 pour le partenaire : 172.16.0.0/22', c: (L, A) => A.t5(L).map(l => A.pk(l.id, l.mask)).join() === '172.16.0.0/22' },
    { t: '10.2.32.0/24 n\'entre pas dans l\'area 2, et core2 le connaît encore', c: (L, A) => !A.lsa3(L, '2', '10.2.32.0/24').length && A.route(L, 'core2', '10.2.32.0/24')?.code === 'O IA' },
    { t: 'rt-boutique garde le résumé du stade et celui du partenaire, et joint les loges (10.2.17.1)', c: (L, A) => A.route(L, 'rt-boutique', '10.2.16.0/22')?.code === 'O IA' && A.route(L, 'rt-boutique', '172.16.0.0/22')?.code === 'O E2' && A.ping(L, 'rt-boutique', '10.2.17.1', '10.3.10.1') },
  ],
  hints: [
    'OSPF ne résume qu\'à une frontière. Routes d\'une area : sur l\'<b>ABR</b>, <code>area &lt;area d\'origine&gt; range</code>. Routes redistribuées : sur l\'<b>ASBR</b>, <code>summary-address</code>.',
    'Quatre /24 alignés sur un multiple de 4 : /22, soit <code>255.255.252.0</code>. Et <code>area 1 range … not-advertise</code> retient un réseau chez lui, sans prefix-list.',
    'Pour le paiement : une prefix-list qui refuse <code>10.2.32.0/24</code> <b>et permet le reste</b> (<code>permit 0.0.0.0/0 le 32</code>), appliquée par <code>area 2 filter-list prefix NOM in</code> sur l\'ABR de l\'area 2.',
    'Contrôle : <code>show ip ospf database summary</code> sur core2, <code>show ip ospf database external</code> sur rt-siege, <code>show ip route ospf</code> sur rt-boutique.',
  ],
  solution: {
    core1: 'enable\nconfigure terminal\nrouter ospf 1\n area 1 range 10.2.16.0 255.255.252.0\n area 1 range 10.2.48.0 255.255.255.0 not-advertise\nend\nshow ip route ospf',
    'rt-siege': 'enable\nconfigure terminal\nrouter ospf 1\n summary-address 172.16.0.0 255.255.252.0\nend\nshow ip ospf database external',
    core2: 'enable\nconfigure terminal\nip prefix-list SANS-PAIEMENT seq 5 deny 10.2.32.0/24\nip prefix-list SANS-PAIEMENT seq 10 permit 0.0.0.0/0 le 32\nrouter ospf 1\n area 2 filter-list prefix SANS-PAIEMENT in\nend\nshow ip ospf database summary',
  },
  solOrder: ['core1', 'rt-siege', 'core2'],
},
// ================================================================== 7
{
  id: 'encigp-7', n: 7, title: 'OSPFv3 jusqu\'au stade', level: 'Avancé', mins: 35, show: ['o3'],
  brief: `<p>Le stade passe en IPv6 seul. <b>core2</b> (area 0) tourne déjà, à l'ancienne syntaxe (<code>ipv6 router ospf</code>). Tu configures <b>core1</b> et <b>rt-stade</b> avec la syntaxe moderne <code>router ospfv3 1</code>.</p>
<ul><li>Router-ID : <code>10.255.0.11</code> pour core1, <code>10.255.0.2</code> pour rt-stade. rt-stade n'a <b>aucune adresse IPv4</b>.</li>
<li>core1 – core2 en <b>area 0</b>, tel quel (broadcast). core1 – rt-stade en <b>area 1</b>, en <b>point-to-point</b>.</li>
<li>Tous les réseaux du stade sont dans l'area 1. Ses LAN (Gi0/0/1, Gi0/0/2, Gi0/0/3) sont passifs.</li>
<li>Le stade a reçu le bloc <code>2001:db8:a0:4000::/56</code> : c'est le seul préfixe du stade que l'area 0 doit voir.</li></ul>`,
  routers: {
    core1: { ifs: { 'Gi0/0/0': { v6: '2001:db8:a0:ff01::1/64', ll: 'fe80::11', desc: 'vers core2' }, 'Gi0/0/1': { v6: '2001:db8:a0:ff02::1/64', ll: 'fe80::11', desc: 'vers rt-stade' } }, cfg: 'ipv6 unicast-routing' },
    core2: { ifs: { 'Gi0/0/0': { v6: '2001:db8:a0:ff01::2/64', ll: 'fe80::12', desc: 'vers core1' }, 'Gi0/0/2': { v6: '2001:db8:a0:20::1/64', ll: 'fe80::12', up: true, desc: 'VLAN 20 serveurs' } }, cfg: 'ipv6 unicast-routing\nipv6 router ospf 1\n router-id 10.255.0.12\n passive-interface Gi0/0/2\ninterface Gi0/0/0\n ipv6 ospf 1 area 0\ninterface Gi0/0/2\n ipv6 ospf 1 area 0' },
    'rt-stade': { ifs: { 'Gi0/0/0': { v6: '2001:db8:a0:ff02::2/64', ll: 'fe80::2', desc: 'vers core1' }, 'Gi0/0/1': { v6: '2001:db8:a0:4000::1/64', up: true, desc: 'tribunes' }, 'Gi0/0/2': { v6: '2001:db8:a0:4001::1/64', up: true, desc: 'loges' }, 'Gi0/0/3': { v6: '2001:db8:a0:4002::1/64', up: true, desc: 'presse' } }, cfg: 'ipv6 unicast-routing' },
  },
  links: [['core2:Gi0/0/0', 'core1:Gi0/0/0', '…:ff01::/64'], ['core1:Gi0/0/1', 'rt-stade:Gi0/0/0', '…:ff02::/64']],
  stubs: [{ r: 'core2', label: '…:20::/64 · serveurs' }, { r: 'rt-stade', label: '…:4000:: à …:4002::' }],
  pos: { core2: [130, 140], core1: [380, 140], 'rt-stade': [630, 140] },
  areas: [{ label: 'Area 0', x: 14, y: 50, w: 416, h: 215, a: '0' }, { label: 'Area 1', x: 336, y: 24, w: 410, h: 250, a: '1' }],
  objectives: [
    { t: 'Router-ID OSPFv3 : 10.255.0.11 (core1) et 10.255.0.2 (rt-stade)', c: (L, A) => A.R(L, 'core1').o3?.arid === A.ip2n('10.255.0.11') && A.R(L, 'rt-stade').o3?.arid === A.ip2n('10.255.0.2') },
    { t: 'core1 et rt-stade utilisent router ospfv3 et la famille d\'adresses IPv6', c: (L, A) => all(['core1', 'rt-stade'], r => { const o = A.R(L, r).o3; return !!o && o.style === 'v3' && o.af; }) },
    { t: 'core1 – core2 : FULL en area 0', c: (L, A) => A.nbr3(L, 'core1', 'core2') === 'FULL' && A.oif3(L, 'core1', 'Gi0/0/0')?.area === '0' },
    { t: 'core1 – rt-stade : FULL en area 1, point-to-point des deux côtés', c: (L, A) => A.nbr3(L, 'core1', 'rt-stade') === 'FULL' && all([['core1', 'Gi0/0/1'], ['rt-stade', 'Gi0/0/0']], ([r, i]) => { const x = A.oif3(L, r, i); return x?.area === '1' && x.type === 'POINT_TO_POINT'; }) },
    { t: 'Les trois LAN du stade sont dans l\'area 1 et passifs', c: (L, A) => all(['Gi0/0/1', 'Gi0/0/2', 'Gi0/0/3'], i => { const x = A.oif3(L, 'rt-stade', i); return x?.area === '1' && x.passive; }) },
    { t: 'L\'area 0 ne voit du stade que 2001:db8:a0:4000::/56', c: (L, A) => A.lsa3v6(L, '0', '2001:db8:a0:4000::/56').join() === 'core1' && !L.c.o3.r3['0'].some(l => /^2001:db8:a0:400\d::\/64$/.test(l.k)) && A.route6(L, 'core2', '2001:db8:a0:4000::/56')?.code === 'OI' },
    { t: 'Les tribunes et les serveurs se joignent en IPv6', c: (L, A) => A.route6(L, 'rt-stade', '2001:db8:a0:20::/64')?.code === 'OI' && A.ping6(L, 'rt-stade', '2001:db8:a0:20::1', '2001:db8:a0:4000::1') },
  ],
  hints: [
    'Un routeur sans IPv4 ne peut pas choisir de router-ID : OSPFv3 le journalise et ne démarre pas. <code>router ospfv3 1</code>, puis <code>router-id</code>, avant tout le reste.',
    'OSPFv3 s\'active sur l\'interface, jamais avec <code>network</code> : <code>ospfv3 1 ipv6 area 1</code>. Le type : <code>ospfv3 network point-to-point</code>.',
    '<code>passive-interface</code> et <code>area 1 range</code> se tapent dans <code>address-family ipv6 unicast</code>. Le résumé se fait sur l\'ABR : core1.',
    'Contrôle : <code>show ospfv3 neighbor</code>, <code>show ospfv3 interface brief</code> sur rt-stade ; <code>show ipv6 route ospf</code> sur core2, où l\'ancienne syntaxe cohabite sans problème avec la nouvelle.',
  ],
  solution: {
    core1: 'enable\nconfigure terminal\nrouter ospfv3 1\n router-id 10.255.0.11\n address-family ipv6 unicast\n  area 1 range 2001:db8:a0:4000::/56\n exit-address-family\ninterface g0/0/0\n ospfv3 1 ipv6 area 0\ninterface g0/0/1\n ospfv3 1 ipv6 area 1\n ospfv3 network point-to-point\nend',
    'rt-stade': 'enable\nconfigure terminal\nrouter ospfv3 1\n router-id 10.255.0.2\n address-family ipv6 unicast\n  passive-interface g0/0/1\n  passive-interface g0/0/2\n  passive-interface g0/0/3\n exit-address-family\ninterface g0/0/0\n ospfv3 1 ipv6 area 1\n ospfv3 network point-to-point\ninterface g0/0/1\n ospfv3 1 ipv6 area 1\ninterface g0/0/2\n ospfv3 1 ipv6 area 1\ninterface g0/0/3\n ospfv3 1 ipv6 area 1\nend\nshow ospfv3 neighbor\nshow ipv6 route ospf',
  },
  solOrder: ['core1', 'rt-stade'],
},
// ================================================================== 8
{
  id: 'encigp-8', n: 8, title: 'La nuit de la bascule', level: 'Avancé', mins: 45, show: ['d', 'o', 'o3'],
  brief: `<p>Samedi, 23 h 10. Le match de demain se joue sur ce réseau. Ondalis a appliqué « le plan » puis est parti. Le stade et la boutique ne se parlent plus que par le vieux <b>pont radio</b>, en EIGRP. Il te reste la nuit.</p>
<ul><li>IPv4 : <b>OSPF seul</b>, areas 0, 1 et 2, tout FULL, timers par défaut. Les liens de transit entre routeurs OSPF sont en point-to-point.</li>
<li>Le trafic entre le stade et la boutique passe par les cœurs. Plus aucun <b>EIGRP</b> : le pont radio reste câblé, sans protocole.</li>
<li>L'area 1 est résumée en <code>10.2.0.0/16</code>, l'area 2 en <code>10.3.0.0/16</code>, chacune par son ABR.</li>
<li>IPv6 : même plan d'areas en <b>OSPFv3</b>, tout FULL, les tribunes (<code>2001:db8:a0:4000::1</code>) joignent la boutique (<code>2001:db8:a0:50::1</code>).</li></ul>
<p>Méthode : voisins, puis LSDB, puis table, puis acheminement. Les pannes sont indépendantes, et certaines ne laissent aucun message.</p>`,
  routers: {
    core1: { ifs: { Lo0: lo(11), 'Gi0/0/0': { ip: '10.0.1.1/30', v6: '2001:db8:a0:ff01::1/64', ll: 'fe80::11', desc: 'vers core2' }, 'Gi0/0/1': { ip: '10.0.112.1/30', v6: '2001:db8:a0:ff02::1/64', ll: 'fe80::11', desc: 'vers rt-stade' } }, cfg: ospf('10.255.0.11', ['10.0.1.0 0.0.0.3 area 0', '10.255.0.11 0.0.0.0 area 0', '10.0.112.0 0.0.0.3 area 1'], p2p('Gi0/0/0', 'Gi0/0/1')) + '\nipv6 unicast-routing\nrouter ospfv3 1\n router-id 10.255.0.11\n address-family ipv6 unicast\n exit-address-family\ninterface Gi0/0/0\n ospfv3 1 ipv6 area 0\n ospfv3 network point-to-point\ninterface Gi0/0/1\n ospfv3 1 ipv6 area 0\n ospfv3 network point-to-point' },
    core2: { ifs: { Lo0: lo(12), 'Gi0/0/0': { ip: '10.0.1.2/30', v6: '2001:db8:a0:ff01::2/64', ll: 'fe80::12', desc: 'vers core1' }, 'Gi0/0/1': { ip: '10.0.123.1/30', v6: '2001:db8:a0:ff03::1/64', ll: 'fe80::12', desc: 'vers rt-boutique' } }, cfg: ospf('10.255.0.12', ['10.0.1.0 0.0.0.3 area 0', '10.255.0.12 0.0.0.0 area 0', '10.0.123.0 0.0.0.3 area 2'], ' area 2 range 10.3.0.0 255.255.0.0 not-advertise\n' + p2p('Gi0/0/1')) + '\nipv6 unicast-routing\nrouter ospfv3 1\n router-id 10.255.0.12\n address-family ipv6 unicast\n exit-address-family\ninterface Gi0/0/0\n ospfv3 1 ipv6 area 0\n ospfv3 network point-to-point\ninterface Gi0/0/1\n ospfv3 1 ipv6 area 2\n ospfv3 network point-to-point' },
    'rt-stade': { ifs: { Lo0: lo(2), 'Gi0/0/0': { ip: '10.0.112.2/30', v6: '2001:db8:a0:ff02::2/64', ll: 'fe80::2', desc: 'vers core1' }, 'Gi0/0/1': { ip: '10.9.9.1/30', bw: 50000, desc: 'pont radio' }, 'Gi0/0/2': { ip: '10.2.10.1/24', v6: '2001:db8:a0:4000::1/64', up: true, desc: 'tribunes' }, 'Gi0/0/3': { ip: '10.2.20.1/24', up: true, desc: 'loges' } }, cfg: ospf('10.255.0.2', ['10.0.112.0 0.0.0.3 area 1', '10.2.0.0 0.0.255.255 area 1', '10.255.0.2 0.0.0.0 area 1'], ' passive-interface default\n no passive-interface Gi0/0/0\n' + p2p('Gi0/0/0') + '\n ip ospf hello-interval 20') + '\nrouter eigrp 65\n network 10.9.9.0 0.0.0.3\n network 10.2.0.0 0.0.255.255\n passive-interface default\n no passive-interface Gi0/0/1\nipv6 unicast-routing\nrouter ospfv3 1\n router-id 10.255.0.2\n address-family ipv6 unicast\n  passive-interface Gi0/0/2\n exit-address-family\ninterface Gi0/0/0\n ospfv3 1 ipv6 area 1\n ospfv3 network point-to-point\ninterface Gi0/0/2\n ospfv3 1 ipv6 area 1' },
    'rt-boutique': { ifs: { Lo0: lo(3), 'Gi0/0/0': { ip: '10.0.123.2/30', v6: '2001:db8:a0:ff03::2/64', ll: 'fe80::3', desc: 'vers core2' }, 'Gi0/0/1': { ip: '10.9.9.2/30', bw: 50000, desc: 'pont radio' }, 'Gi0/0/2': { ip: '10.3.10.1/24', v6: '2001:db8:a0:50::1/64', up: true, desc: 'boutique' } }, cfg: ospf('10.255.0.3', ['10.0.123.0 0.0.0.3 area 2', '10.3.0.0 0.0.255.255 area 2', '10.255.0.3 0.0.0.0 area 2'], ' passive-interface Gi0/0/2\n' + p2p('Gi0/0/0')) + '\nrouter eigrp 65\n network 10.9.9.0 0.0.0.3\n network 10.3.0.0 0.0.255.255\n passive-interface default\n no passive-interface Gi0/0/1\nipv6 unicast-routing\nrouter ospfv3 1\n router-id 10.255.0.3\n address-family ipv6 unicast\n  passive-interface default\n exit-address-family\ninterface Gi0/0/0\n ospfv3 1 ipv6 area 2\n ospfv3 network point-to-point\ninterface Gi0/0/2\n ospfv3 1 ipv6 area 2' },
  },
  links: [['core1:Gi0/0/0', 'core2:Gi0/0/0'], ['core1:Gi0/0/1', 'rt-stade:Gi0/0/0'], ['core2:Gi0/0/1', 'rt-boutique:Gi0/0/0'], ['rt-stade:Gi0/0/1', 'rt-boutique:Gi0/0/1', 'pont radio 50 Mb/s']],
  pos: { core1: [235, 75], core2: [525, 75], 'rt-stade': [100, 230], 'rt-boutique': [660, 230] },
  areas: [{ label: 'Area 1', x: 12, y: 24, w: 268, h: 272, a: '1' }, { label: 'Area 0', x: 180, y: 4, w: 400, h: 138, a: '0' }, { label: 'Area 2', x: 480, y: 24, w: 268, h: 272, a: '2', end: true }],
  objectives: [
    { t: 'IPv4 : core1 – core2, core1 – rt-stade et core2 – rt-boutique sont FULL, timers 10/40', c: (L, A) => A.nbr(L, 'core1', 'core2') === 'FULL' && A.nbr(L, 'core1', 'rt-stade') === 'FULL' && A.nbr(L, 'core2', 'rt-boutique') === 'FULL' && all([['core1', 'Gi0/0/1'], ['rt-stade', 'Gi0/0/0']], ([r, i]) => { const x = A.oif(L, r, i); return x.hello === 10 && x.dead === 40; }) },
    { t: 'Le lien core1 – core2 est en point-to-point des deux côtés : les routes du backbone circulent', c: (L, A) => isP2P(L, A, 'core1', 'Gi0/0/0') && isP2P(L, A, 'core2', 'Gi0/0/0') && A.route(L, 'core1', '10.255.0.12/32')?.code === 'O' },
    { t: 'L\'area 0 reçoit 10.2.0.0/16 de core1 et 10.3.0.0/16 de core2, sans aucun détail', c: (L, A) => A.lsa3(L, '0', '10.2.0.0/16').join() === 'core1' && A.lsa3(L, '0', '10.3.0.0/16').join() === 'core2' && all(['10.2.10.0/24', '10.2.20.0/24', '10.3.10.0/24'], p => !A.lsa3(L, '0', p).length) },
    { t: 'Plus aucun EIGRP sur rt-stade ni sur rt-boutique', c: (L, A) => !A.eig(L, 'rt-stade') && !A.eig(L, 'rt-boutique') },
    { t: 'Le stade joint la boutique par core1, en O IA (et réciproquement par core2)', c: (L, A) => A.route(L, 'rt-stade', '10.3.0.0/16')?.code === 'O IA' && A.via(L, 'rt-stade', '10.3.0.0/16').join() === 'core1' && A.via(L, 'rt-boutique', '10.2.0.0/16').join() === 'core2' && !A.route(L, 'rt-stade', '10.3.10.0/24') && A.ping(L, 'rt-stade', '10.3.10.1', '10.2.10.1') },
    { t: 'OSPFv3 : les trois adjacences sont FULL, rt-stade en area 1 et rt-boutique en area 2', c: (L, A) => A.nbr3(L, 'core1', 'core2') === 'FULL' && A.nbr3(L, 'core1', 'rt-stade') === 'FULL' && A.nbr3(L, 'core2', 'rt-boutique') === 'FULL' && A.oif3(L, 'core1', 'Gi0/0/1').area === '1' && A.oif3(L, 'core2', 'Gi0/0/1').area === '2' },
    { t: 'Aucun Hello OSPFv3 vers les postes de la boutique (Gi0/0/2 reste passif)', c: (L, A) => !!A.oif3(L, 'rt-boutique', 'Gi0/0/2')?.passive && A.nbr3(L, 'core2', 'rt-boutique') === 'FULL' },
    { t: 'Les tribunes joignent la boutique en IPv6', c: (L, A) => A.ping6(L, 'rt-stade', '2001:db8:a0:50::1', '2001:db8:a0:4000::1') },
  ],
  hints: [
    'Fais le tour des voisins d\'abord : <code>show ip ospf neighbor</code> et <code>show ospfv3 neighbor</code> sur les deux cœurs. Note ce qui manque, et méfie-toi de ce qui est FULL sans rien apporter.',
    'IPv4 : un Hello à 20 s sur rt-stade ; un type de réseau différent entre core1 et core2 (<code>show ip ospf interface g0/0/0</code>) ; et sur core2, relis la ligne <code>area 2 range</code> jusqu\'au dernier mot.',
    'IPv6 : <code>show logging</code> sur core1 dénonce une area (Gi0/0/1 est en area 0 au lieu de 1) ; sur rt-boutique, OSPFv3 est passif par défaut, sans exception.',
    'La fin : <code>area 1 range 10.2.0.0 255.255.0.0</code> sur core1, <code>no area 2 range … not-advertise</code> puis la même sans le mot de trop sur core2. Et seulement quand OSPF est complet, <code>no router eigrp 65</code> des deux côtés du pont radio.',
  ],
  solution: {
    core1: 'enable\nshow ip ospf neighbor\nshow ospfv3 neighbor\nconfigure terminal\nrouter ospf 1\n area 1 range 10.2.0.0 255.255.0.0\ninterface g0/0/1\n ospfv3 1 ipv6 area 1\nend',
    core2: 'enable\nconfigure terminal\ninterface g0/0/0\n ip ospf network point-to-point\nrouter ospf 1\n no area 2 range 10.3.0.0 255.255.0.0\n area 2 range 10.3.0.0 255.255.0.0\nend\nshow ip ospf database summary',
    'rt-boutique': 'enable\nconfigure terminal\nrouter ospfv3 1\n address-family ipv6 unicast\n  no passive-interface g0/0/0\n exit-address-family\nno router eigrp 65\nend\nshow ospfv3 neighbor',
    'rt-stade': 'enable\nconfigure terminal\ninterface g0/0/0\n no ip ospf hello-interval\n exit\nno router eigrp 65\nend\nshow ip route ospf\nping 10.3.10.1 source g0/0/2\nping 2001:db8:a0:50::1 source g0/0/2',
  },
  solOrder: ['core1', 'core2', 'rt-boutique', 'rt-stade'],
},
];
X.LABS = LABS; // référence gardée dans l'espace du cours : G.LABS disparaît après le chargement
G.LABS = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

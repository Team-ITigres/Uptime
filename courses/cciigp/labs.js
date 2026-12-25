/* Uptime — cours CCIE IGP : les 8 missions. Trois pannes (1, 3, 6), trois constructions (2, 4, 7), une optimisation (5) et une
   section de lab blanc (8). Chaque objectif interroge l'état calculé par sim.js : voisins, routes, portée des Query, délais,
   sonde de continuité. Jamais la frappe. Les contournements interdits par l'énoncé (route statique, routeur à ne pas toucher)
   sont refusés. Les solutions se rejouent au terminal ; la
   mission 7 demande deux passages par routeur, sa solution est donnée par étapes. */
(function (G) {
'use strict';
const X = G.CIG;
// ---------------------------------------------------------------- écriture des configurations de départ
const ospf = (rid, nets, more = '') => `router ospf 1\n router-id ${rid}\n${nets.map(n => ' network ' + n).join('\n')}\n${more}\n`;
const on = (ifs, ...l) => [].concat(ifs).map(i => `interface ${i}\n${l.map(z => ' ' + z).join('\n')}\n`).join('');
const v3 = (rid, af = '') => `ipv6 unicast-routing\nrouter ospfv3 1\n router-id ${rid}\n address-family ipv6 unicast\n${af}\n exit-address-family\n`;
const p2p = (...ifs) => on(ifs, 'ip ospf network point-to-point'), p6 = (area, ...ifs) => on(ifs, 'ospfv3 network point-to-point', `ospfv3 1 ipv6 area ${area}`), l6 = (area, ...ifs) => on(ifs, `ospfv3 1 ipv6 area ${area}`);
const eg = (rid, nets, a4 = '', a6 = null) => `${a6 != null ? 'ipv6 unicast-routing\n' : ''}router eigrp VALLON\n address-family ipv4 unicast autonomous-system 41\n eigrp router-id ${rid}\n${nets.map(n => ' network ' + n).join('\n')}\n${a4}\n exit-address-family\n${a6 != null ? ` address-family ipv6 unicast autonomous-system 41\n eigrp router-id ${rid}\n${a6}\n exit-address-family\n` : ''}exit\n`;
const afi = (i, ...l) => `af-interface ${i}\n${l.join('\n')}\nexit-af-interface\n`, topo = (...l) => `topology base\n${l.join('\n')}\nexit-af-topology\n`;
const lo = ip => ({ ip: ip + '/32' });
// ---------------------------------------------------------------- lectures partagées par les objectifs
const all = (l, f) => l.every(f), any = (l, f) => l.some(f);
const isO = (L, A, rn, p, c) => { const k = A.code(L, rn, p); return c ? k === c : /^O/.test(k || ''); }, isD = (L, A, rn, p) => /^D/.test(A.code(L, rn, p) || '');
const full = (L, A, a, b, id = 'o2') => A.nbr(L, a, b, id) === 'FULL', noDR = (L, A, l, id = 'o2') => all(l, ([r, i]) => A.role(L, r, i, id) === 'P2P');
const same = (L, A, l) => all(l, r => A.same(L, r)), inside = (l, ok) => l.every(x => ok.includes(x));
// préfixes connus d'un routeur et contenus dans un bloc, le bloc lui-même exclu
const within = (L, A, rn, blk) => { const F = A.F(blk), q = F.parse(blk); return A.routes(L, rn, F.v).filter(e => !/^L?[LC]$/.test(e.code) && e.l > q.l && F.net(e.p, q.l) === q.p).map(e => F.key(e.p, e.l)); };
const strict = (L, A, r, i) => { const x = A.oif(L, r, i); return !!x && x.ttl != null && x.ttl <= 1; };

// mission 7 : tout OSPF d'abord, le retrait d'EIGRP ensuite. Deux passages par routeur, donc une solution par étapes
const osp7 = (rid, transit, extra = '', nets = ' network 10.0.0.0 0.255.255.255 area 41') => { const lan = extra ? 'gi3' : 'gi4'; return `enable\nconfigure terminal\nrouter ospf 1\n router-id ${rid}\n area 41 stub${extra}\n passive-interface ${lan}\n${nets}\nrouter ospfv3 1\n router-id ${rid}\n address-family ipv6 unicast\n  area 41 stub${extra}\n  passive-interface ${lan}\n${transit.map(i => `interface ${i}\n ip ospf network point-to-point\n ospfv3 network point-to-point\n ospfv3 1 ipv6 area 41\n`).join('')}${extra ? '' : 'interface gi4\n ospfv3 1 ipv6 area 41\n'}end`; };
const plan7 = [['core1', osp7('10.255.0.11', ['gi1'], ' no-summary', ' network 10.40.7.0 0.0.0.3 area 41')], ['va-est', osp7('10.255.41.5', ['gi1', 'gi2'])], ['va-ouest', osp7('10.255.41.4', ['gi1', 'gi2'])], ['va-core', osp7('10.255.41.1', ['gi1', 'gi2', 'gi3'])], ...['va-est', 'va-ouest', 'va-core', 'core1'].map(r => [r, 'enable\nconfigure terminal\nno router eigrp VALLON\nend'])];

const LABS = [
// ================================================================== 1
{
  id: 'cciigp-1', n: 1, title: 'Deux protocoles, un seul silence', level: 'Fondation', mins: 25, show: ['o2', 'a6', 'e4'],
  brief: `<p>Lundi 3 janvier, 7 h 10. Pendant le week-end, <b>core1</b> a été relié aux deux mondes : OSPF vers <b>core2</b> et le siège, EIGRP vers les salles du <b>Vallon</b>. Léa résume les appels :</p>
<ul><li>« Du siège, on ne joint plus les serveurs (<code>10.1.20.1</code>). Pourtant, sur core1, le voisin OSPF est <b>FULL</b>. »</li>
<li>« En IPv6, les serveurs (<code>2001:db8:a0:20::1</code>) ne répondent pas non plus. »</li>
<li>« Le Vallon est coupé de tout. L'arena ne voit même pas <b>va-core</b>. »</li></ul>
<p>Le plan : OSPF en area 0, EIGRP nommé <code>VALLON</code>, AS 41, valeurs K par défaut. Les LAN restent passifs. Aucune route statique.</p>`,
  routers: {
    core2: { ifs: { Lo0: lo('10.255.0.12'), Gi1: { ip: '10.0.12.2/30', v6: '2001:db8:a0:ff12::2/64', ll: 'fe80::12', desc: 'dorsale vers core1' }, Gi3: { ip: '10.1.20.1/24', v6: '2001:db8:a0:20::1/64', up: true, desc: 'serveurs' } }, cfg: ospf('10.255.0.12', ['10.0.0.0 0.255.255.255 area 0'], ' passive-interface Gi3') + p2p('Gi1') + v3('10.255.0.12', ' passive-interface Gi3') + p6(1, 'Gi1') + l6(0, 'Gi3') },
    core1: { ifs: { Lo0: lo('10.255.0.11'), Gi1: { ip: '10.0.12.1/30', v6: '2001:db8:a0:ff12::1/64', ll: 'fe80::11', desc: 'dorsale vers core2' }, Gi2: { ip: '10.40.0.1/30', v6: '2001:db8:40::1/64', ll: 'fe80::11', desc: 'vers va-core (Vallon)' }, Gi3: { ip: '10.1.10.1/24', v6: '2001:db8:a0:10::1/64', up: true, desc: 'LAN siege' } }, cfg: ospf('10.255.0.11', ['10.0.12.0 0.0.0.3 area 0', '10.1.10.0 0.0.0.255 area 0', '10.255.0.11 0.0.0.0 area 0'], ' passive-interface Gi3') + v3('10.255.0.11', ' passive-interface Gi3') + p6(0, 'Gi1') + l6(0, 'Gi3') + eg('10.255.0.11', ['10.40.0.0 0.0.0.3', '10.1.10.0 0.0.0.255'], afi('default', 'passive-interface'), afi('Gi1', 'shutdown') + afi('Gi3', 'passive-interface')) },
    'va-core': { ifs: { Lo0: lo('10.255.41.1'), Gi1: { ip: '10.40.0.2/30', v6: '2001:db8:40::2/64', ll: 'fe80::41', desc: 'vers core1 (Aurora)' }, Gi2: { ip: '10.40.0.5/30', v6: '2001:db8:40:4::1/64', ll: 'fe80::41', desc: 'vers va-arena' }, Gi3: { ip: '10.41.10.1/24', v6: '2001:db8:41:10::1/64', up: true, desc: 'LAN accueil' } }, cfg: eg('10.255.41.1', ['10.0.0.0'], 'metric weights 0 1 1 1 0 0\n' + afi('Gi3', 'passive-interface'), afi('Gi3', 'passive-interface')) },
    'va-arena': { ifs: { Lo0: lo('10.255.41.3'), Gi1: { ip: '10.40.0.6/30', v6: '2001:db8:40:4::2/64', ll: 'fe80::43', desc: 'vers va-core' }, Gi3: { ip: '10.41.30.1/24', v6: '2001:db8:41:30::1/64', up: true, desc: 'LAN arena' } }, cfg: eg('10.255.41.3', ['10.0.0.0'], afi('Gi3', 'passive-interface'), afi('Gi3', 'passive-interface')) },
  },
  links: [['core2:Gi1', 'core1:Gi1', '10.0.12.0/30'], ['core1:Gi2', 'va-core:Gi1', '10.40.0.0/30'], ['va-core:Gi2', 'va-arena:Gi1', '10.40.0.4/30']],
  stubs: [{ r: 'core2', label: 'serveurs 10.1.20.0/24' }, { r: 'core1', label: 'siège 10.1.10.0/24' }, { r: 'va-core', label: '10.41.10.0/24' }, { r: 'va-arena', label: '10.41.30.0/24' }],
  pos: { core2: [90, 135], core1: [285, 135], 'va-core': [480, 135], 'va-arena': [675, 135] },
  areas: [{ label: 'OSPF · area 0', x: 8, y: 14, w: 360, h: 272, a: '0' }, { label: 'EIGRP VALLON · AS 41', x: 392, y: 14, w: 360, h: 272, a: '1', end: true }],
  objectives: [
    { t: 'core1 apprend 10.1.20.0/24 par OSPF et joint 10.1.20.1 depuis le LAN du siège', c: (L, A) => isO(L, A, 'core1', '10.1.20.0/24', 'O') && A.ping(L, 'core1', '10.1.20.1', '10.1.10.1') },
    { t: 'IPv6 : core1 et core2 FULL en area 0, serveurs joignables depuis le LAN du siège', c: (L, A) => full(L, A, 'core1', 'core2', 'a6') && A.oif(L, 'core2', 'Gi1', 'a6').area === '0' && A.ping(L, 'core1', '2001:db8:a0:20::1', '2001:db8:a0:10::1') },
    { t: 'core1 et va-core voisins EIGRP en IPv4 ; sur core1, le LAN du siège reste passif', c: (L, A) => A.enbr(L, 'core1', 'va-core') && !!A.eif(L, 'core1', 'Gi3')?.passive },
    { t: 'va-core et va-arena voisins en IPv4, valeurs K par défaut sur les trois routeurs EIGRP', c: (L, A) => A.enbr(L, 'va-core', 'va-arena') && all(['core1', 'va-core', 'va-arena'], r => A.eig(L, r).k.join() === '1,0,1,0,0') },
    { t: 'Le siège joint l\'arena (10.41.30.1), aller et retour', c: (L, A) => A.ping(L, 'core1', '10.41.30.1', '10.1.10.1') },
    { t: 'Rien d\'autre n\'a cassé : EIGRP IPv6 toujours établi jusqu\'à l\'arena, aucune route statique', c: (L, A) => A.enbr(L, 'core1', 'va-core', { af: 6 }) && A.enbr(L, 'va-core', 'va-arena', { af: 6 }) && A.noStatic(L) },
  ],
  hints: [
    'Sépare les protocoles, puis les familles. Un voisin FULL sans route : compare la <b>description du lien</b> des deux côtés avec <code>show ip ospf interface gi1</code>. Pour le Vallon, note que l\'IPv6 fonctionne : le câble est innocent.',
    'OSPFv3 : le journal de core1 (<code>show logging</code>) nomme la faute. EIGRP : <code>show logging</code> sur va-arena parle, core1 se tait. Sur core1, quelles interfaces apparaissent dans <code>show ip eigrp interfaces</code> ?',
    'Un protocole parle de type de réseau, l\'autre d\'area, le troisième de valeurs K. Et core1 n\'envoie aucun Hello EIGRP en IPv4 : lis ce que dit <code>af-interface default</code>.',
    'core1 : <code>ip ospf network point-to-point</code> sur Gi1 ; <code>af-interface Gi2</code> puis <code>no passive-interface</code> en IPv4. core2 : <code>ospfv3 1 ipv6 area 0</code> sur Gi1. va-core : <code>no metric weights</code>.',
  ],
  solution: {
    core1: 'enable\nshow ip ospf neighbor\nshow ip ospf interface gi1\nshow logging\nshow ip eigrp interfaces\nconfigure terminal\ninterface gi1\n ip ospf network point-to-point\nrouter eigrp VALLON\n address-family ipv4 unicast autonomous-system 41\n  af-interface gi2\n   no passive-interface\nend',
    core2: 'enable\nshow ospfv3 interface brief\nconfigure terminal\ninterface gi1\n ospfv3 1 ipv6 area 0\nend\nshow ospfv3 neighbor',
    'va-core': 'enable\nshow ip protocols | include K1\nconfigure terminal\nrouter eigrp VALLON\n address-family ipv4 unicast autonomous-system 41\n  no metric weights\nend\nshow ip eigrp neighbors\nping 10.1.10.1 source gi3',
  },
  solOrder: ['core1', 'core2', 'va-core'],
},
// ================================================================== 2
{
  id: 'cciigp-2', n: 2, title: 'Borner la question, laisser passer une caméra', level: 'Intermédiaire', mins: 35, show: ['e4', 'e6'],
  brief: `<p>Chaque fois qu'une prise bouge à l'ouest du Vallon, <b>tous</b> les routeurs EIGRP sont interrogés. Karim veut un ouest qui se fasse oublier, sauf pour une chose : les <b>caméras</b>.</p>
<ul><li>Vu de <b>va-est</b>, l'ouest tient en une route IPv4, <code>10.41.0.0/20</code>, et une route IPv6, <code>2001:db8:41::/56</code>.</li>
<li>Exception IPv4 : les caméras <code>10.41.2.0/24</code> restent visibles et passent par <b>va-core2</b>, dont le lien est réservé à la vidéo. Si va-core2 tombe, elles suivent le résumé.</li>
<li>Une coupure à l'ouest ne doit interroger que les deux cœurs, jamais va-est. Une coupure à l'est ne doit jamais interroger <b>va-ouest</b>.</li></ul>
<p>Contraintes : tu ne touches qu'à <b>va-ouest</b>. Pas de route statique, pas de liste de filtrage dans EIGRP.</p>`,
  routers: {
    'va-ouest': { ifs: { Lo0: lo('10.255.41.4'), Gi1: { ip: '10.40.0.1/30', v6: '2001:db8:40::1/64', ll: 'fe80::44', desc: 'vers va-core1' }, Gi2: { ip: '10.40.0.5/30', v6: '2001:db8:40:4::1/64', ll: 'fe80::44', desc: 'vers va-core2 (video)' }, Gi3: { ip: '10.41.1.1/24', v6: '2001:db8:41:1::1/64', up: true, desc: 'billetterie ouest' }, Gi4: { ip: '10.41.2.1/24', v6: '2001:db8:41:2::1/64', up: true, desc: 'cameras' }, Lo3: { ip: '10.41.3.1/24', desc: 'vestiaires' }, Lo4: { ip: '10.41.4.1/24', desc: 'bar' } }, cfg: eg('10.255.41.4', ['10.0.0.0'], '', '') },
    'va-core1': { ifs: { Lo0: lo('10.255.41.1'), Gi1: { ip: '10.40.0.2/30', v6: '2001:db8:40::2/64', ll: 'fe80::41', desc: 'vers va-ouest' }, Gi2: { ip: '10.40.0.9/30', v6: '2001:db8:40:8::1/64', ll: 'fe80::41', desc: 'vers va-core2' }, Gi3: { ip: '10.40.0.13/30', v6: '2001:db8:40:c::1/64', ll: 'fe80::41', desc: 'vers va-est' } }, cfg: eg('10.255.41.1', ['10.0.0.0'], '', '') },
    'va-core2': { ifs: { Lo0: lo('10.255.41.2'), Gi1: { ip: '10.40.0.6/30', v6: '2001:db8:40:4::2/64', ll: 'fe80::42', desc: 'vers va-ouest (video)' }, Gi2: { ip: '10.40.0.10/30', v6: '2001:db8:40:8::2/64', ll: 'fe80::42', desc: 'vers va-core1' }, Gi3: { ip: '10.40.0.17/30', v6: '2001:db8:40:10::1/64', ll: 'fe80::42', desc: 'vers va-est' } }, cfg: eg('10.255.41.2', ['10.0.0.0'], '', '') },
    'va-est': { ifs: { Lo0: lo('10.255.41.5'), Gi1: { ip: '10.40.0.14/30', v6: '2001:db8:40:c::2/64', ll: 'fe80::45', desc: 'vers va-core1' }, Gi2: { ip: '10.40.0.18/30', v6: '2001:db8:40:10::2/64', ll: 'fe80::45', desc: 'vers va-core2' }, Gi3: { ip: '10.41.64.1/24', v6: '2001:db8:41:640::1/64', up: true, desc: 'LAN est, PC securite' } }, cfg: eg('10.255.41.5', ['10.0.0.0'], '', '') },
  },
  links: [['va-ouest:Gi1', 'va-core1:Gi1', '10.40.0.0/30'], ['va-ouest:Gi2', 'va-core2:Gi1', '10.40.0.4/30'], ['va-core1:Gi2', 'va-core2:Gi2', '10.40.0.8/30'], ['va-core1:Gi3', 'va-est:Gi1', '10.40.0.12/30'], ['va-core2:Gi3', 'va-est:Gi2', '10.40.0.16/30']],
  stubs: [{ r: 'va-ouest', label: '10.41.1 à .4.0/24' }, { r: 'va-est', label: '10.41.64.0/24' }],
  pos: { 'va-ouest': [90, 120], 'va-core1': [380, 50], 'va-core2': [380, 215], 'va-est': [670, 120] },
  areas: [{ label: 'EIGRP VALLON · AS 41', x: 8, y: 4, w: 744, h: 292, a: '1' }],
  objectives: [
    { t: 'va-est voit l\'ouest en 10.41.0.0/20, plus 10.41.2.0/24, et aucun autre détail', c: (L, A) => isD(L, A, 'va-est', '10.41.0.0/20') && within(L, A, 'va-est', '10.41.0.0/20').join() === '10.41.2.0/24' },
    { t: 'Les caméras passent par va-core2 ; va-core1 garde le résumé en direct de va-ouest', c: (L, A) => A.via(L, 'va-est', '10.41.2.0/24').join() === 'va-core2' && A.via(L, 'va-core1', '10.41.0.0/20').includes('va-ouest') && A.via(L, 'va-core2', '10.41.2.0/24').join() === 'va-ouest' },
    { t: 'En IPv6, va-est ne voit de l\'ouest que 2001:db8:41::/56', c: (L, A) => isD(L, A, 'va-est', '2001:db8:41::/56') && !within(L, A, 'va-est', '2001:db8:41::/56').length },
    { t: 'La perte de 10.41.1.0/24 à l\'ouest n\'interroge plus va-est, en IPv4 comme en IPv6', c: (L, A) => inside(A.scope(L, 'va-ouest', '10.41.1.0/24'), ['va-core1', 'va-core2']) && inside(A.scope(L, 'va-ouest', '2001:db8:41:1::/64'), ['va-core1', 'va-core2']) },
    { t: 'La perte du LAN de l\'est n\'interroge plus va-ouest, en IPv4 comme en IPv6', c: (L, A) => !A.scope(L, 'va-est', '10.41.64.0/24').includes('va-ouest') && !A.scope(L, 'va-est', '2001:db8:41:640::/64').includes('va-ouest') && A.enbr(L, 'va-core1', 'va-ouest') && A.enbr(L, 'va-core2', 'va-ouest', { af: 6 }) },
    { t: 'Rien n\'a cassé : l\'est joint billetterie et caméras (IPv4, IPv6), même sans va-core2 ; cœurs et va-est intacts', c: (L, A) => { const ok = M => all(['10.41.1.1', '10.41.2.1', '10.41.4.1'], d => A.ping(M, 'va-est', d, '10.41.64.1')) && A.ping(M, 'va-est', '2001:db8:41:2::1', '2001:db8:41:640::1'); return ok(L) && A.whatIf(L, [['va-core2', 'Gi1', true], ['va-core2', 'Gi3', true]], ok) && same(L, A, ['va-core1', 'va-core2', 'va-est']) && A.noStatic(L) && !A.eig(L, 'va-ouest').dl.length; } },
  ],
  hints: [
    'Trois besoins, trois outils : réduire ce qu\'on annonce, laisser fuir un détail, ne plus être interrogé. Mesure d\'abord : coupe Lo3 sur va-ouest, puis lis la ligne Queries de <code>show ip eigrp traffic</code> sur va-est.',
    'Le résumé se pose par interface et par famille. L\'exception ne concerne qu\'<b>une</b> des deux interfaces : c\'est elle qui décide du chemin des caméras, car le préfixe le plus long gagne.',
    'Le résumé borne les Query qui viennent de l\'ouest. Pour celles qui viennent de l\'est, il faut que va-ouest se déclare stub. Attention aux mots-clés : que devient un résumé si le stub ne l\'autorise pas ?',
    '<code>ip prefix-list CAMERAS permit 10.41.2.0/24</code>, <code>route-map FUITE</code>, puis sous <code>af-interface gi2</code> : <code>summary-address 10.41.0.0 255.255.240.0 leak-map FUITE</code> ; sous gi1, le même résumé sans leak-map. <code>eigrp stub connected summary</code> dans les deux familles.',
  ],
  solution: {
    'va-ouest': `enable
show ip eigrp topology
configure terminal
ip prefix-list CAMERAS seq 5 permit 10.41.2.0/24
route-map FUITE permit 10
 match ip address prefix-list CAMERAS
exit
router eigrp VALLON
 address-family ipv4 unicast autonomous-system 41
  af-interface gi1
   summary-address 10.41.0.0 255.255.240.0
  exit-af-interface
  af-interface gi2
   summary-address 10.41.0.0 255.255.240.0 leak-map FUITE
  exit-af-interface
  eigrp stub connected summary
 exit-address-family
 address-family ipv6 unicast autonomous-system 41
  af-interface gi1
   summary-address 2001:db8:41::/56
  exit-af-interface
  af-interface gi2
   summary-address 2001:db8:41::/56
  exit-af-interface
  eigrp stub connected summary
end
show ip protocols | section eigrp
show route-map`,
    'va-core1': 'enable\nshow ip eigrp neighbors detail\nshow ip route eigrp',
    'va-est': 'enable\nshow ip route 10.41.2.0\nshow ipv6 route eigrp\nping 10.41.2.1 source gi3\nshow ip eigrp traffic | include Queries',
  },
  solOrder: ['va-ouest', 'va-core1', 'va-est'],
},
// ================================================================== 3
{
  id: 'cciigp-3', n: 3, title: 'L\'arena au bout d\'un seul fil', level: 'Intermédiaire', mins: 35, show: ['e4', 'e6'],
  brief: `<p>17 h 40. Une pelleteuse a coupé la fibre entre <b>va-core</b> et <b>va-arena1</b>. L'opérateur répare demain. L'arena a pourtant deux routeurs, reliés entre eux, chacun avec sa fibre. Hugo ne comprend pas : « Derrière va-arena1, plus rien. IPv4, IPv6, tout. Le second routeur marche très bien. »</p>
<ul><li>Le LAN de va-arena1 (<code>10.41.31.0/24</code>, <code>2001:db8:41:31::/64</code>) doit joindre l'accueil (<code>10.41.10.1</code>, <code>2001:db8:41:10::1</code>) par va-arena2.</li>
<li>Le secours doit marcher dans <b>les deux sens</b> : si demain c'est va-arena2 qui perd sa fibre, va-arena1 prend le relais.</li>
<li>Les deux routeurs restent <b>stub</b> : l'arena ne doit jamais retarder une Query. Et elle ne doit faire fuir que le nécessaire : le résumé du Vallon et ses propres LAN.</li></ul>
<p>Contraintes : <b>va-core</b> ne se touche pas. Le lien entre les deux routeurs reste signé en HMAC-SHA-256. Pas de route statique.</p>`,
  routers: {
    'va-core': { ifs: { Lo0: lo('10.255.41.1'), Gi1: { ip: '10.40.1.1/30', v6: '2001:db8:40:10::1/64', ll: 'fe80::41', shut: true, desc: 'fibre va-arena1, COUPEE' }, Gi2: { ip: '10.40.1.5/30', v6: '2001:db8:40:14::1/64', ll: 'fe80::41', desc: 'fibre va-arena2' }, Gi3: { ip: '10.41.10.1/24', v6: '2001:db8:41:10::1/64', up: true, desc: 'accueil' } }, cfg: eg('10.255.41.1', ['10.0.0.0'], ['Gi1', 'Gi2'].map(i => afi(i, 'summary-address 10.41.0.0 255.255.0.0')).join('') + afi('Gi3', 'passive-interface'), ['Gi1', 'Gi2'].map(i => afi(i, 'summary-address 2001:db8:41::/48')).join('') + afi('Gi3', 'passive-interface')) },
    'va-arena1': { ifs: { Lo0: lo('10.255.41.31'), Gi1: { ip: '10.40.1.2/30', v6: '2001:db8:40:10::2/64', ll: 'fe80::31', desc: 'fibre vers va-core' }, Gi2: { ip: '10.40.1.9/30', v6: '2001:db8:40:18::1/64', ll: 'fe80::31', desc: 'vers va-arena2' }, Gi3: { ip: '10.41.31.1/24', v6: '2001:db8:41:31::1/64', up: true, desc: 'LAN tribune A' } }, cfg: eg('10.255.41.31', ['10.0.0.0'], afi('Gi2', 'authentication mode hmac-sha-256 Arena-2027') + afi('Gi3', 'passive-interface') + 'eigrp stub connected summary\n', afi('Gi3', 'passive-interface') + 'eigrp stub connected summary\n') },
    'va-arena2': { ifs: { Lo0: lo('10.255.41.32'), Gi1: { ip: '10.40.1.6/30', v6: '2001:db8:40:14::2/64', ll: 'fe80::32', desc: 'fibre vers va-core' }, Gi2: { ip: '10.40.1.10/30', v6: '2001:db8:40:18::2/64', ll: 'fe80::32', desc: 'vers va-arena1' }, Gi3: { ip: '10.41.32.1/24', v6: '2001:db8:41:32::1/64', up: true, desc: 'LAN tribune B' } }, cfg: 'ip prefix-list SECOURS seq 5 permit 10.41.0.0/16\nipv6 prefix-list SECOURS6 seq 5 permit 2001:db8:41::/48\nipv6 prefix-list SECOURS6 seq 10 permit 2001:db8:41:31::/64\nroute-map FUITES permit 10\n match ip address prefix-list SECOURS\nroute-map FUITES permit 20\n match ipv6 address prefix-list SECOURS6\nexit\n' + eg('10.255.41.32', ['10.0.0.0'], afi('Gi2', 'authentication mode hmac-sha-256 arena-2027') + afi('Gi3', 'passive-interface') + 'eigrp stub connected summary leak-map FUITE\n', afi('Gi3', 'passive-interface') + 'eigrp stub connected summary leak-map FUITE\n') },
  },
  links: [['va-core:Gi1', 'va-arena1:Gi1', '10.40.1.0/30'], ['va-core:Gi2', 'va-arena2:Gi1', '10.40.1.4/30'], ['va-arena1:Gi2', 'va-arena2:Gi2', '10.40.1.8/30', 0, { at: .4 }]],
  stubs: [{ r: 'va-core', label: 'accueil 10.41.10.0/24' }, { r: 'va-arena1', label: 'tribune A 10.41.31.0/24', up: true }, { r: 'va-arena2', label: 'tribune B 10.41.32.0/24' }],
  pos: { 'va-core': [110, 176], 'va-arena1': [430, 92], 'va-arena2': [660, 196] },
  areas: [{ label: 'EIGRP VALLON · AS 41', x: 8, y: 4, w: 744, h: 292, a: '1' }],
  objectives: [
    { t: 'va-arena1 et va-arena2 voisins en IPv4 et IPv6, IPv4 signé en HMAC-SHA-256', c: (L, A) => A.eauth(L, 'va-arena1', 'va-arena2', 'sha') && A.enbr(L, 'va-arena1', 'va-arena2', { af: 6 }) },
    { t: 'IPv4 : la tribune A joint l\'accueil par va-arena2', c: (L, A) => A.ping(L, 'va-arena1', '10.41.10.1', '10.41.31.1') && A.path(L, 'va-arena1', '10.41.10.1')[0] === 'va-arena2' },
    { t: 'IPv6 : la tribune A joint l\'accueil par va-arena2', c: (L, A) => A.ping(L, 'va-arena1', '2001:db8:41:10::1', '2001:db8:41:31::1') },
    { t: 'L\'inverse aussi : fibre 1 rétablie et fibre 2 coupée, la tribune B joint l\'accueil (IPv4, IPv6)', c: (L, A) => A.whatIf(L, [['va-core', 'Gi1', false], ['va-core', 'Gi2', true]], M => A.ping(M, 'va-arena2', '10.41.10.1', '10.41.32.1') && A.ping(M, 'va-arena2', '2001:db8:41:10::1', '2001:db8:41:32::1')) },
    { t: 'Aucune fuite de trop : quand tout marche, chaque routeur de l\'arena ne laisse fuir que le résumé et les LAN de l\'arena', c: (L, A) => A.eauth(L, 'va-arena1', 'va-arena2', 'sha') && A.whatIf(L, [['va-core', 'Gi1', false]], M => all([['va-core', 'va-arena1'], ['va-core', 'va-arena2'], ['va-arena1', 'va-arena2'], ['va-arena2', 'va-arena1']], ([r, n]) => all([4, 6], af => { const T = M.c.E.top[Object.values(M.c.E.inst).find(z => z.r.name === r && z.o.af === af).id]; return Object.entries(T).every(([k, e]) => !e.cands.some(c => c.nbr === n && c.vec.on !== n) || (af === 4 ? ['10.41.0.0/16', '10.41.31.0/24', '10.41.32.0/24'] : ['2001:DB8:41::/48', '2001:DB8:41:31::/64', '2001:DB8:41:32::/64']).includes(k)); }))) && A.ping(L, 'va-arena1', '10.41.10.1', '10.41.31.1') },
    { t: 'Rien d\'autre n\'a changé : les deux routeurs sont stub dans les deux familles, va-core est intact, aucune statique', c: (L, A) => all(['va-arena1', 'va-arena2'], r => all([4, 6], af => { const s = A.eig(L, r, { af })?.stub; return !!s && !s['receive-only']; })) && same(L, A, ['va-core']) && A.noStatic(L) },
  ],
  hints: [
    'Commence par le lien entre les deux routeurs. L\'IPv6 est voisin, l\'IPv4 non : ce n\'est donc ni le câble, ni l\'AS. <code>debug eigrp packets hello</code> te donne la raison.',
    'Une fois voisins, <code>show ip eigrp topology</code> sur va-arena1 : que lui annonce va-arena2 ? Seulement ses réseaux connectés. C\'est la règle du stub. Une exception est prévue sur va-arena2 : vérifie qu\'elle pointe vers quelque chose qui existe.',
    '<code>show ip protocols | include leak-map</code> et <code>show route-map</code> : compare les noms, lettre par lettre. Puis pense au retour : va-core doit apprendre la tribune A, et c\'est va-arena2 qui la lui annonce. Et va-arena1 ? Il n\'a aucune exception.',
    'Mot de passe : <code>Arena-2027</code> des deux côtés. va-arena2 : <code>eigrp stub connected summary leak-map FUITES</code> dans les deux familles, et <code>ip prefix-list SECOURS permit 10.41.31.0/24</code>. va-arena1 : la même construction, avec 10.41.32.0/24 et 2001:db8:41:32::/64.',
  ],
  solution: {
    'va-arena1': `enable
debug eigrp packets hello
undebug all
show ip eigrp topology
configure terminal
ip prefix-list SECOURS seq 5 permit 10.41.0.0/16
ip prefix-list SECOURS seq 10 permit 10.41.32.0/24
ipv6 prefix-list SECOURS6 seq 5 permit 2001:db8:41::/48
ipv6 prefix-list SECOURS6 seq 10 permit 2001:db8:41:32::/64
route-map FUITES permit 10
 match ip address prefix-list SECOURS
route-map FUITES permit 20
 match ipv6 address prefix-list SECOURS6
exit
router eigrp VALLON
 address-family ipv4 unicast autonomous-system 41
  eigrp stub connected summary leak-map FUITES
 exit-address-family
 address-family ipv6 unicast autonomous-system 41
  eigrp stub connected summary leak-map FUITES
end`,
    'va-arena2': `enable
show ip protocols | include leak-map
show route-map
configure terminal
ip prefix-list SECOURS seq 10 permit 10.41.31.0/24
router eigrp VALLON
 address-family ipv4 unicast autonomous-system 41
  af-interface gi2
   authentication mode hmac-sha-256 Arena-2027
  exit-af-interface
  eigrp stub connected summary leak-map FUITES
 exit-address-family
 address-family ipv6 unicast autonomous-system 41
  eigrp stub connected summary leak-map FUITES
end
show ip eigrp neighbors`,
    'va-core': 'enable\nshow ip eigrp neighbors detail\nshow ip route 10.41.31.0\nping 10.41.31.1 source gi3',
  },
  solOrder: ['va-arena1', 'va-arena2', 'va-core'],
},
// ================================================================== 4
{
  id: 'cciigp-4', n: 4, title: 'Sortir core2 sans que personne ne le sache', level: 'Avancé', mins: 35, show: ['o2', 'a6', 'e4'],
  brief: `<p>Mardi, 14 h. <b>core2</b> doit changer de logiciel ce soir, et Karim refuse d'attendre la nuit : « Si tu fais ça bien, tu peux le faire maintenant. » core2 est le chemin préféré de <b>tout</b> : OSPF (IPv4 et IPv6) entre le stade et le datacenter, EIGRP entre les salles du Vallon, et la sortie Internet principale.</p>
<ol class="must"><li><b>Vider</b> core2 : plus aucun flux ne le traverse, Internet compris.</li><li><b>L'arrêter proprement</b> : OSPFv2, OSPFv3 et EIGRP préviennent leurs voisins et s'arrêtent, sans perdre une ligne de leur configuration.</li></ol>
<p>La <b>sonde du NOC</b> rejoue cinq flux après chacune de tes commandes. Si un routeur disparaît alors qu'il transporte un flux, elle l'écrit, même si le réseau s'en remet aussitôt. Si elle a vu une perte, réinitialise la mission et recommence.</p>
<p>Contraintes : tu ne touches qu'à core2. Aucune interface éteinte : les techniciens les surveillent.</p>`,
  routers: {
    'rt-stade': { ifs: { Lo0: lo('10.255.0.2'), Gi1: { ip: '10.0.1.2/30', v6: '2001:db8:a0:f1::2/64', ll: 'fe80::2', desc: 'vers core1' }, Gi2: { ip: '10.0.2.2/30', v6: '2001:db8:a0:f2::2/64', ll: 'fe80::2', desc: 'vers core2' }, Gi3: { ip: '10.2.10.1/24', v6: '2001:db8:a0:210::1/64', up: true, desc: 'LAN stade' } }, cfg: ospf('10.255.0.2', ['10.0.0.0 0.255.255.255 area 0'], ' passive-interface Gi3') + p2p('Gi1', 'Gi2') + on('Gi1', 'ip ospf cost 10') + v3('10.255.0.2', ' passive-interface Gi3') + p6(0, 'Gi1', 'Gi2') + l6(0, 'Gi3') + on('Gi1', 'ospfv3 cost 10') },
    'rt-dc': { ifs: { Lo0: lo('10.255.0.6'), Gi1: { ip: '10.0.1.6/30', v6: '2001:db8:a0:f5::2/64', ll: 'fe80::6', desc: 'vers core1' }, Gi2: { ip: '10.0.2.6/30', v6: '2001:db8:a0:f6::2/64', ll: 'fe80::6', desc: 'vers core2' }, Gi3: { ip: '10.1.20.1/24', v6: '2001:db8:a0:20::1/64', up: true, desc: 'serveurs' } }, cfg: ospf('10.255.0.6', ['10.0.0.0 0.255.255.255 area 0'], ' passive-interface Gi3') + p2p('Gi1', 'Gi2') + on('Gi1', 'ip ospf cost 10') + v3('10.255.0.6', ' passive-interface Gi3') + p6(0, 'Gi1', 'Gi2') + l6(0, 'Gi3') + on('Gi1', 'ospfv3 cost 10') },
    core1: { statics: 1, ifs: { Lo0: lo('10.255.0.11'), Gi1: { ip: '10.0.1.1/30', v6: '2001:db8:a0:f1::1/64', ll: 'fe80::11', desc: 'vers rt-stade' }, Gi2: { ip: '10.0.1.5/30', v6: '2001:db8:a0:f5::1/64', ll: 'fe80::11', desc: 'vers rt-dc' }, Gi3: { ip: '10.40.1.1/30', dly: 10, desc: 'vers va-core' }, Gi4: { ip: '10.40.1.5/30', dly: 10, desc: 'vers va-est' }, Gi5: { ip: '198.51.100.2/30', up: true, desc: 'Internet secours' } }, cfg: 'ip route 0.0.0.0 0.0.0.0 198.51.100.1\n' + ospf('10.255.0.11', ['10.0.1.0 0.0.0.7 area 0', '10.255.0.11 0.0.0.0 area 0'], ' default-information originate metric 20') + p2p('Gi1', 'Gi2') + on(['Gi1', 'Gi2'], 'ip ospf cost 10', 'ospfv3 cost 10') + v3('10.255.0.11') + p6(0, 'Gi1', 'Gi2') + eg('10.255.0.11', ['10.40.1.0 0.0.0.7']) },
    core2: { statics: 1, ifs: { Lo0: lo('10.255.0.12'), Gi1: { ip: '10.0.2.1/30', v6: '2001:db8:a0:f2::1/64', ll: 'fe80::12', desc: 'vers rt-stade' }, Gi2: { ip: '10.0.2.5/30', v6: '2001:db8:a0:f6::1/64', ll: 'fe80::12', desc: 'vers rt-dc' }, Gi3: { ip: '10.40.2.1/30', desc: 'vers va-core' }, Gi4: { ip: '10.40.2.5/30', desc: 'vers va-est' }, Gi5: { ip: '192.0.2.2/30', up: true, desc: 'Internet principal' } }, cfg: 'ip route 0.0.0.0 0.0.0.0 192.0.2.1\n' + ospf('10.255.0.12', ['10.0.2.0 0.0.0.7 area 0', '10.255.0.12 0.0.0.0 area 0'], ' default-information originate') + p2p('Gi1', 'Gi2') + v3('10.255.0.12') + p6(0, 'Gi1', 'Gi2') + eg('10.255.0.12', ['10.40.2.0 0.0.0.7']) },
    'va-core': { ifs: { Lo0: lo('10.255.41.1'), Gi1: { ip: '10.40.1.2/30', dly: 10, desc: 'vers core1' }, Gi2: { ip: '10.40.2.2/30', desc: 'vers core2' }, Gi3: { ip: '10.41.10.1/24', up: true, desc: 'accueil' } }, cfg: eg('10.255.41.1', ['10.0.0.0'], afi('Gi3', 'passive-interface')) },
    'va-est': { ifs: { Lo0: lo('10.255.41.5'), Gi1: { ip: '10.40.1.6/30', dly: 10, desc: 'vers core1' }, Gi2: { ip: '10.40.2.6/30', desc: 'vers core2' }, Gi3: { ip: '10.41.64.1/24', up: true, desc: 'LAN est' } }, cfg: eg('10.255.41.5', ['10.0.0.0'], afi('Gi3', 'passive-interface')) },
  },
  world: [{ net: '203.0.113.0/24', via: 'core1:Gi5' }, { net: '203.0.113.0/24', via: 'core2:Gi5' }],
  watch: [{ from: 'rt-stade', dst: '10.1.20.1', src: '10.2.10.1' }, { from: 'rt-stade', dst: '2001:db8:a0:20::1', src: '2001:db8:a0:210::1' }, { from: 'rt-stade', dst: '203.0.113.80', src: '10.2.10.1' }, { from: 'rt-dc', dst: '203.0.113.80', src: '10.1.20.1' }, { from: 'va-core', dst: '10.41.64.1', src: '10.41.10.1' }],
  links: [['rt-stade:Gi1', 'core1:Gi1', '10.0.1.0/30'], ['rt-stade:Gi2', 'core2:Gi1', '10.0.2.0/30', 0, { at: .3 }], ['rt-dc:Gi1', 'core1:Gi2', '10.0.1.4/30', 0, { at: .3 }], ['rt-dc:Gi2', 'core2:Gi2', '10.0.2.4/30'], ['va-core:Gi1', 'core1:Gi3', '10.40.1.0/30'], ['va-core:Gi2', 'core2:Gi3', '10.40.2.0/30', 0, { at: .3 }], ['va-est:Gi1', 'core1:Gi4', '10.40.1.4/30', 0, { at: .3 }], ['va-est:Gi2', 'core2:Gi4', '10.40.2.4/30']],
  pos: { 'rt-stade': [75, 60], 'rt-dc': [75, 215], core1: [380, 50], core2: [380, 215], 'va-core': [685, 60], 'va-est': [685, 215] },
  areas: [{ label: 'OSPF · area 0', x: 8, y: 4, w: 420, h: 292, a: '0' }, { label: 'EIGRP · AS 41', x: 332, y: 4, w: 420, h: 292, a: '1', end: true }],
  objectives: [
    { t: 'OSPFv2 est arrêté proprement sur core2 : processus en shutdown, configuration intacte, interfaces allumées', c: (L, A) => { const r = A.R(L, 'core2'); return !!r.ospf && A.shut(L, 'core2') && r.ospf.nets.length === 2 && !!r.ospf.defOrig && all(['Gi1', 'Gi2', 'Gi3', 'Gi4', 'Gi5'], i => !r.ifs[i].shut); } },
    { t: 'OSPFv3 est arrêté proprement sur core2, interfaces toujours rattachées à l\'area 0', c: (L, A) => { const r = A.R(L, 'core2'); return !!r.o3?.a6 && A.shut(L, 'core2', 'a6') && r.ifs.Gi1.o3.a6.area === '0' && r.ifs.Gi2.o3.a6.area === '0'; } },
    { t: 'EIGRP est arrêté proprement sur core2, avec ses réseaux', c: (L, A) => { const o = A.eig(L, 'core2'); return !!o && o.shut && o.nets.length > 0; } },
    { t: 'Stade et datacenter se joignent par core1, en IPv4 et en IPv6 ; les deux sortent sur Internet par core1', c: (L, A) => A.path(L, 'rt-stade', '10.1.20.1').join() === 'core1,rt-dc' && A.path(L, 'rt-dc', '2001:db8:a0:210::1').join() === 'core1,rt-stade' && all([['rt-stade', '10.2.10.1'], ['rt-dc', '10.1.20.1']], ([r, s]) => A.path(L, r, '203.0.113.80').join() === 'core1' && A.ping(L, r, '203.0.113.80', s)) },
    { t: 'Les salles du Vallon se joignent par core1', c: (L, A) => A.path(L, 'va-core', '10.41.64.1').join() === 'core1,va-est' && A.path(L, 'va-est', '10.41.10.1').join() === 'core1,va-core' },
    { t: 'Rien n\'a cassé : la sonde n\'a vu aucune perte, et seul core2 a été modifié', c: (L, A) => A.uncut(L) && same(L, A, ['rt-stade', 'rt-dc', 'core1', 'va-core', 'va-est']) && A.noStatic(L) },
  ],
  hints: [
    'Deux temps, dans cet ordre : rendre core2 <b>peu désirable</b>, vérifier que les flux ont bougé (<code>traceroute</code> depuis rt-stade et va-core), puis seulement l\'arrêter.',
    'OSPF a une commande faite pour cela. Regarde ensuite <code>show ip route</code> sur rt-stade : tout a-t-il bougé ? La route par défaut est une externe de type 2, et son coût ne se compte pas comme les autres.',
    'EIGRP n\'a pas d\'équivalent : on alourdit la métrique que core2 annonce. Le délai de ses interfaces suffit, et il ne touche pas OSPF. Pour l\'arrêt, cherche le même mot dans les trois configurations.',
    '<code>max-metric router-lsa external-lsa</code> dans router ospf 1, <code>max-metric router-lsa</code> dans l\'address-family OSPFv3, <code>delay 100000</code> sur Gi3 et Gi4. Vérifie, puis <code>shutdown</code> dans router ospf, dans router ospfv3 et dans l\'address-family EIGRP.',
  ],
  solution: {
    core2: `enable
show ip ospf neighbor
show ip eigrp neighbors
configure terminal
router ospf 1
 max-metric router-lsa external-lsa
router ospfv3 1
 address-family ipv6 unicast
  max-metric router-lsa
 exit-address-family
interface gi3
 delay 100000
interface gi4
 delay 100000
do show ip ospf | include maximum|Condition
do show ip eigrp topology 10.41.64.0/24
router ospf 1
 shutdown
router ospfv3 1
 shutdown
router eigrp VALLON
 address-family ipv4 unicast autonomous-system 41
  shutdown
end
show run | section router`,
    'rt-stade': 'enable\nshow ip route ospf\ntraceroute 10.1.20.1\ntraceroute 2001:db8:a0:20::1\ntraceroute 203.0.113.80',
    'va-core': 'enable\ntraceroute 10.41.64.1',
  },
  solOrder: ['core2', 'rt-stade', 'va-core'],
},
// ================================================================== 5
{
  id: 'cciigp-5', n: 5, title: 'Vite, mais pas affolé', level: 'Avancé', mins: 35, show: ['o2', 'a6'],
  churn: { r: 'rt-stade', n: 40, gap: 500, area: '0' },
  brief: `<p>Le réseau marche. Il marche même trop bien par endroits et trop lentement à d'autres. Hier soir, un émetteur défectueux du stade a fait battre une interface <b>40 fois en 20 secondes</b>. Sur <b>core1</b>, le processeur est monté à 90 %. Sur <b>core2</b>, le trafic a mis cinq secondes à changer de chemin.</p>
<p>Règle l'area 0 pour que ces deux phrases deviennent fausses. Cahier des charges, en IPv4 et en IPv6 :</p>
<ul><li>une <b>coupure isolée</b> au stade est contournée en <b>100 ms au plus</b> par core1, core2 et rt-dc, une fois détectée ;</li>
<li>pour la <b>rafale</b> de 40 coupures : 10 LSA au plus émis par rt-stade, 8 calculs SPF au plus sur chacun des trois autres routeurs ;</li>
<li>aucun LSA n'est refusé pour être arrivé trop tôt, et la dernière coupure est prise en compte en moins de 10 secondes.</li></ul>
<p>Mesure avec <code>show ip ospf statistics</code> : le simulateur rejoue la rafale avec tes minuteurs et en affiche le bilan. Ne touche ni aux timers Hello, ni aux coûts.</p>`,
  routers: {
    'rt-stade': { ifs: { Lo0: lo('10.255.0.2'), Gi1: { ip: '10.0.1.2/30', v6: '2001:db8:a0:f1::2/64', ll: 'fe80::2', desc: 'vers core1' }, Gi2: { ip: '10.0.2.2/30', v6: '2001:db8:a0:f2::2/64', ll: 'fe80::2', desc: 'vers core2' }, Gi3: { ip: '10.2.10.1/24', v6: '2001:db8:a0:210::1/64', up: true, desc: 'LAN stade' } }, cfg: ospf('10.255.0.2', ['10.0.0.0 0.255.255.255 area 0'], ' passive-interface Gi3') + p2p('Gi1', 'Gi2') + v3('10.255.0.2', ' passive-interface Gi3') + p6(0, 'Gi1', 'Gi2') + l6(0, 'Gi3') },
    core1: { ifs: { Lo0: lo('10.255.0.11'), Gi1: { ip: '10.0.1.1/30', v6: '2001:db8:a0:f1::1/64', ll: 'fe80::11', desc: 'vers rt-stade' }, Gi2: { ip: '10.0.1.5/30', v6: '2001:db8:a0:f5::1/64', ll: 'fe80::11', desc: 'vers rt-dc' } }, cfg: ospf('10.255.0.11', ['10.0.0.0 0.255.255.255 area 0'], ' timers throttle spf 10 10 10') + p2p('Gi1', 'Gi2') + v3('10.255.0.11') + p6(0, 'Gi1', 'Gi2') },
    core2: { ifs: { Lo0: lo('10.255.0.12'), Gi1: { ip: '10.0.2.1/30', v6: '2001:db8:a0:f2::1/64', ll: 'fe80::12', desc: 'vers rt-stade' }, Gi2: { ip: '10.0.2.5/30', v6: '2001:db8:a0:f6::1/64', ll: 'fe80::12', desc: 'vers rt-dc' } }, cfg: 'no routing-default-optimize\n' + ospf('10.255.0.12', ['10.0.0.0 0.255.255.255 area 0']) + p2p('Gi1', 'Gi2') + v3('10.255.0.12') + p6(0, 'Gi1', 'Gi2') },
    'rt-dc': { ifs: { Lo0: lo('10.255.0.6'), Gi1: { ip: '10.0.1.6/30', v6: '2001:db8:a0:f5::2/64', ll: 'fe80::6', desc: 'vers core1' }, Gi2: { ip: '10.0.2.6/30', v6: '2001:db8:a0:f6::2/64', ll: 'fe80::6', desc: 'vers core2' }, Gi3: { ip: '10.1.20.1/24', v6: '2001:db8:a0:20::1/64', up: true, desc: 'serveurs' } }, cfg: ospf('10.255.0.6', ['10.0.0.0 0.255.255.255 area 0'], ' passive-interface Gi3\n timers lsa arrival 2000') + p2p('Gi1', 'Gi2') + v3('10.255.0.6', ' passive-interface Gi3') + p6(0, 'Gi1', 'Gi2') + l6(0, 'Gi3') },
  },
  links: [['rt-stade:Gi1', 'core1:Gi1', '10.0.1.0/30'], ['rt-stade:Gi2', 'core2:Gi1', '10.0.2.0/30'], ['core1:Gi2', 'rt-dc:Gi1', '10.0.1.4/30'], ['core2:Gi2', 'rt-dc:Gi2', '10.0.2.4/30']],
  stubs: [{ r: 'rt-stade', label: 'LAN du stade' }, { r: 'rt-dc', label: 'serveurs' }],
  pos: { 'rt-stade': [120, 125], core1: [380, 50], core2: [380, 215], 'rt-dc': [640, 125] },
  areas: [{ label: 'OSPF · area 0', x: 8, y: 4, w: 744, h: 292, a: '0' }],
  objectives: [
    { t: 'OSPFv2 : une coupure isolée est contournée en 100 ms au plus par core1, core2 et rt-dc', c: (L, A) => all(['core1', 'core2', 'rt-dc'], r => A.conv(L, 'rt-stade', r) <= 100) },
    { t: 'OSPFv3 : même exigence, même mesure', c: (L, A) => all(['core1', 'core2', 'rt-dc'], r => A.conv(L, 'rt-stade', r, 'a6') <= 100) },
    { t: 'Rafale : rt-stade émet 10 LSA au plus', c: (L, A) => A.churn(L, 'core1').lsa <= 10 },
    { t: 'Rafale : 8 calculs SPF au plus sur core1, core2 et rt-dc', c: (L, A) => all(['core1', 'core2', 'rt-dc'], r => { const c = A.churn(L, r); return c.spf > 0 && c.spf <= 8; }) },
    { t: 'Rafale : aucun LSA refusé, dernière coupure prise en compte en moins de 10 s partout', c: (L, A) => all(['core1', 'core2', 'rt-dc'], r => { const c = A.churn(L, r); return c.lsa > 0 && c.got === c.lsa && c.lsa <= 40 && c.end < 10000 && c.spf <= 8; }) },
    { t: 'Rien n\'a cassé : toutes les adjacences FULL avec Hello 10 et Dead 40, stade et serveurs joignables', c: (L, A) => all(['o2', 'a6'], id => all([['rt-stade', 'core1'], ['rt-stade', 'core2'], ['core1', 'rt-dc'], ['core2', 'rt-dc']], ([a, b]) => full(L, A, a, b, id)) && all([['rt-stade', 'Gi1'], ['rt-stade', 'Gi2'], ['rt-dc', 'Gi1'], ['rt-dc', 'Gi2']], ([r, i]) => { const x = A.oif(L, r, i, id); return x.hello === 10 && x.dead === 40; })) && A.ping(L, 'rt-stade', '10.1.20.1', '10.2.10.1') && A.ping(L, 'rt-stade', '2001:db8:a0:20::1', '2001:db8:a0:210::1') && A.noStatic(L) },
  ],
  hints: [
    'Mesure avant de régler. <code>show ip ospf statistics</code> et <code>show ip ospf | include delay|hold|wait|arrival</code> sur les quatre routeurs : chacun a une histoire différente.',
    'Le premier nombre décide de la vitesse d\'une coupure isolée. Les deux autres décident de ce qui se passe quand les coupures s\'enchaînent. Les défauts modernes, 50 200 5000, sont-ils assez patients pour des coupures espacées de 500 ms ?',
    'Le compteur d\'attente ne double que si un changement arrive <b>pendant</b> l\'attente. Il faut donc une attente plus longue que 500 ms, sur les SPF comme sur les LSA. Et un récepteur ne doit pas refuser ce que l\'émetteur a le droit d\'envoyer.',
    'Partout : <code>timers throttle spf 50 1000 5000</code>, <code>timers throttle lsa 0 1000 5000</code>, <code>timers lsa arrival 500</code>. Dans l\'address-family OSPFv3 : <code>timers throttle spf 50 1000 5000</code>. Sur core2, sache d\'où viennent les vieux défauts : <code>no routing-default-optimize</code>.',
  ],
  solution: Object.fromEntries(['core1', 'core2', 'rt-dc', 'rt-stade'].map(r => [r, `enable
show ip ospf statistics
show ip ospf | include delay|hold|wait|arrival
configure terminal
${r === 'core2' ? 'routing-default-optimize\n' : ''}router ospf 1
 timers throttle spf 50 1000 5000
 timers throttle lsa 0 1000 5000
 timers lsa arrival 500
router ospfv3 1
 address-family ipv6 unicast
  timers throttle spf 50 1000 5000
end
show ip ospf statistics`])),
  solOrder: ['core1', 'core2', 'rt-dc', 'rt-stade'],
},
// ================================================================== 6
{
  id: 'cciigp-6', n: 6, title: 'Durci jusqu\'au silence', level: 'Avancé', mins: 35, show: ['o2', 'a6'],
  brief: `<p>L'auditrice a demandé deux choses : <b>GTSM</b> strict sur le lien du stade, et des réseaux de transit <b>invisibles</b>. Ondalis a tout appliqué hier, « d'un seul copier-coller ». Ce matin :</p>
<ul><li><b>Stade</b> : « Coupés du monde, IPv4 et IPv6. »</li>
<li><b>Contrôle d'accès</b> : « Le prestataire <code>172.20.8.0/24</code>, branché au stade, est introuvable depuis le dépôt. »</li>
<li><b>Dépôt</b> : « L'IPv6 est mort depuis la maintenance de vendredi. »</li>
<li><b>Hugo</b> : « Et core2 ne répond plus quand je pingue son adresse de lien, <code>10.0.12.2</code>, depuis le dépôt ! »</li></ul>
<p>Le plan ne change pas : area 1 en <b>NSSA</b> dans les deux versions, GTSM strict entre core1 et rt-stade, aucun réseau de transit dans les tables distantes. Aucune route statique ajoutée.</p>`,
  routers: {
    'rt-stade': { statics: 1, ifs: { Gi1: { ip: '10.0.112.2/30', v6: '2001:db8:a0:f112::2/64', ll: 'fe80::2', desc: 'vers core1' }, Gi3: { ip: '10.2.10.1/24', v6: '2001:db8:a0:210::1/64', up: true, desc: 'LAN stade' }, Gi4: { ip: '198.51.100.2/30', up: true, desc: 'prestataire controle d\'acces' } }, cfg: 'ip route 172.20.8.0 255.255.255.0 198.51.100.1\n' + ospf('10.255.0.2', ['10.0.112.0 0.0.0.3 area 1', '10.2.10.0 0.0.0.255 area 1'], ' passive-interface Gi3\n area 1 nssa\n prefix-suppression\n redistribute static subnets') + p2p('Gi1') + on('Gi3', 'ip ospf prefix-suppression') + v3('10.255.0.2', ' passive-interface Gi3\n prefix-suppression') + p6(1, 'Gi1') + l6(1, 'Gi3') },
    core1: { ifs: { Lo0: lo('10.255.0.11'), Gi1: { ip: '10.0.112.1/30', v6: '2001:db8:a0:f112::1/64', ll: 'fe80::11', desc: 'vers rt-stade' }, Gi2: { ip: '10.0.12.1/30', v6: '2001:db8:a0:f12::1/64', ll: 'fe80::11', desc: 'dorsale vers core2' } }, cfg: ospf('10.255.0.11', ['10.0.112.0 0.0.0.3 area 1', '10.0.12.0 0.0.0.3 area 0', '10.255.0.11 0.0.0.0 area 0'], ' area 1 nssa\n prefix-suppression') + p2p('Gi1', 'Gi2') + on('Gi1', 'ip ospf ttl-security') + v3('10.255.0.11', ' area 1 nssa\n prefix-suppression') + p6(1, 'Gi1') + p6(0, 'Gi2') },
    core2: { ifs: { Lo0: lo('10.255.0.12'), Gi1: { ip: '10.0.12.2/30', v6: '2001:db8:a0:f12::2/64', ll: 'fe80::12', desc: 'dorsale vers core1' }, Gi2: { ip: '10.0.23.1/30', v6: '2001:db8:a0:f23::1/64', ll: 'fe80::12', desc: 'vers rt-depot' } }, cfg: ospf('10.255.0.12', ['10.0.0.0 0.255.255.255 area 0'], ' prefix-suppression') + p2p('Gi1', 'Gi2') + v3('10.255.0.12', ' prefix-suppression') + p6(0, 'Gi1', 'Gi2') },
    'rt-depot': { ifs: { Lo0: lo('10.255.0.5'), Gi1: { ip: '10.0.23.2/30', v6: '2001:db8:a0:f23::2/64', ll: 'fe80::5', desc: 'vers core2' }, Gi3: { ip: '10.6.10.1/24', v6: '2001:db8:a0:610::1/64', up: true, desc: 'LAN depot' } }, cfg: ospf('10.255.0.5', ['10.0.0.0 0.255.255.255 area 0'], ' passive-interface Gi3\n prefix-suppression') + p2p('Gi1') + v3('10.255.0.5', ' passive-interface Gi3\n prefix-suppression') + p6(0, 'Gi1') + l6(0, 'Gi3') + on('Gi1', 'ospfv3 shutdown') },
  },
  world: [{ net: '172.20.8.0/24', via: 'rt-stade:Gi4' }],
  links: [['rt-stade:Gi1', 'core1:Gi1', '10.0.112.0/30'], ['core1:Gi2', 'core2:Gi1', '10.0.12.0/30'], ['core2:Gi2', 'rt-depot:Gi1', '10.0.23.0/30']],
  stubs: [{ r: 'rt-stade', label: 'LAN stade · prestataire' }, { r: 'rt-depot', label: 'LAN dépôt 10.6.10.0/24' }],
  pos: { 'rt-stade': [95, 135], core1: [285, 135], core2: [475, 135], 'rt-depot': [665, 135] },
  areas: [{ label: 'Area 1 · NSSA', x: 8, y: 24, w: 280, h: 262, a: '1' }, { label: 'Area 0', x: 240, y: 12, w: 512, h: 262, a: '0', end: true }],
  objectives: [
    { t: 'rt-stade et core1 FULL en OSPFv2, GTSM strict des deux côtés', c: (L, A) => full(L, A, 'core1', 'rt-stade') && strict(L, A, 'core1', 'Gi1') && strict(L, A, 'rt-stade', 'Gi1') },
    { t: 'Le LAN du stade est revenu en O IA dans core2 et dans rt-depot', c: (L, A) => all(['core2', 'rt-depot'], r => isO(L, A, r, '10.2.10.0/24', 'O IA')) },
    { t: 'rt-depot connaît 172.20.8.0/24 en O E2 et joint 172.20.8.10 depuis son LAN', c: (L, A) => isO(L, A, 'rt-depot', '172.20.8.0/24', 'O E2') && A.ping(L, 'rt-depot', '172.20.8.10', '10.6.10.1') },
    { t: 'OSPFv3 : rt-stade et core1 FULL, area 1 en NSSA des deux côtés', c: (L, A) => full(L, A, 'core1', 'rt-stade', 'a6') && all(['core1', 'rt-stade'], r => A.areaType(L, r, '1', 'a6') === 'nssa') },
    { t: 'OSPFv3 : rt-depot et core2 FULL ; dépôt et stade se joignent en IPv6, de LAN à LAN', c: (L, A) => full(L, A, 'core2', 'rt-depot', 'a6') && A.ping(L, 'rt-depot', '2001:db8:a0:210::1', '2001:db8:a0:610::1') },
    { t: 'Rien n\'a été affaibli : transits toujours invisibles (IPv4, IPv6), core1 et core2 intacts, aucune statique ajoutée', c: (L, A) => all([['rt-depot', '10.0.12.0/30'], ['rt-depot', '10.0.112.0/30'], ['core2', '10.0.112.0/30'], ['rt-depot', '2001:db8:a0:f12::/64'], ['rt-stade', '10.0.12.0/30']], ([r, p]) => !A.route(L, r, p)) && same(L, A, ['core1', 'core2']) && A.noStatic(L) },
  ],
  hints: [
    'Quatre plaintes, mais pas quatre pannes. L\'une d\'elles est le fonctionnement <b>normal</b> de ce que l\'audit a demandé : laquelle ? Pour les autres, regarde l\'état des voisins des deux côtés du lien du stade : il n\'est pas le même.',
    '<code>show ip ospf traffic | include TTL</code> sur core1. Puis, une fois le voisinage revenu, demande-toi pourquoi une route externe présente dans la LSDB (<code>show ip ospf database external</code>) manque dans la table : lis sa <b>Forward Address</b>.',
    'Une commande posée sur l\'interface l\'emporte sur le processus, et elle ne connaît pas d\'exception pour les interfaces passives. En OSPFv3, compare l\'area 1 des deux routeurs, puis cherche au dépôt ce qu\'une maintenance a pu laisser.',
    'rt-stade : <code>ip ospf ttl-security</code> sur Gi1, <code>no ip ospf prefix-suppression</code> sur Gi3, <code>area 1 nssa</code> dans l\'address-family OSPFv3. rt-depot : <code>no ospfv3 shutdown</code> sur Gi1.',
  ],
  solution: {
    core1: 'enable\nshow ip ospf neighbor\nshow ip ospf traffic | include TTL\nshow ip ospf interface gi1 | include TTL',
    'rt-stade': 'enable\nshow ip ospf neighbor\nshow run interface gi3\nconfigure terminal\ninterface gi1\n ip ospf ttl-security\ninterface gi3\n no ip ospf prefix-suppression\nrouter ospfv3 1\n address-family ipv6 unicast\n  area 1 nssa\nend',
    'rt-depot': 'enable\nshow ip ospf database external\nshow run interface gi1\nconfigure terminal\ninterface gi1\n no ospfv3 shutdown\nend\nshow ip route ospf\nshow ipv6 route ospf\nping 172.20.8.10 source gi3\nping 2001:db8:a0:210::1 source 2001:db8:a0:610::1',
  },
  solOrder: ['core1', 'rt-stade', 'rt-depot'],
},
// ================================================================== 7
{
  id: 'cciigp-7', n: 7, title: 'Changer de moteur en plein vol', level: 'Avancé', mins: 45, show: ['e4', 'o2', 'a6'],
  brief: `<p>Karim a tranché : un seul protocole pour tout le groupe. Les quatre routeurs que tu vois parlent EIGRP nommé, en IPv4 et en IPv6. Ce soir, ils parleront <b>OSPF</b>, et personne ne doit s'en rendre compte.</p>
<ul><li><b>OSPFv2</b> processus 1 pour IPv4, <b>OSPFv3</b> processus 1 (address-family) pour IPv6.</li>
<li>core1 est l'ABR : son LAN et sa loopback sont en area 0, déjà configurés. Tout le Vallon va en <b>area 41</b>, avec les quatre liens de transit, les LAN et les loopbacks.</li>
<li>Dans l'area 41, les routeurs ne reçoivent <b>qu'une route par défaut</b> venue de l'extérieur, dans les deux versions.</li>
<li>Aucune élection de DR. Aucun Hello OSPF vers les LAN.</li>
<li>À la fin : <b>plus une ligne d'EIGRP</b>, distances administratives d'origine, aucune route statique.</li></ul>
<p>La sonde du NOC surveille quatre flux après chacune de tes commandes. Une seule perte, et la migration est ratée : réinitialise et recommence.</p>`,
  routers: {
    core1: { ifs: { Lo0: lo('10.255.0.11'), Gi1: { ip: '10.40.7.1/30', v6: '2001:db8:40:71::1/64', ll: 'fe80::11', desc: 'vers va-core' }, Gi3: { ip: '10.1.10.1/24', v6: '2001:db8:a0:10::1/64', up: true, desc: 'LAN siege' } }, cfg: ospf('10.255.0.11', ['10.1.10.0 0.0.0.255 area 0', '10.255.0.11 0.0.0.0 area 0'], ' passive-interface Gi3') + v3('10.255.0.11', ' passive-interface Gi3') + l6(0, 'Gi3') + eg('10.255.0.11', ['10.0.0.0'], afi('Gi3', 'passive-interface'), afi('Gi3', 'passive-interface')) },
    'va-core': { ifs: { Lo0: lo('10.255.41.1'), Gi1: { ip: '10.40.7.2/30', v6: '2001:db8:40:71::2/64', ll: 'fe80::41', desc: 'vers core1' }, Gi2: { ip: '10.40.7.5/30', v6: '2001:db8:40:75::1/64', ll: 'fe80::41', desc: 'vers va-est' }, Gi3: { ip: '10.40.7.9/30', v6: '2001:db8:40:79::1/64', ll: 'fe80::41', desc: 'vers va-ouest' }, Gi4: { ip: '10.41.10.1/24', v6: '2001:db8:41:10::1/64', up: true, desc: 'LAN accueil' } }, cfg: eg('10.255.41.1', ['10.0.0.0'], afi('Gi4', 'passive-interface'), afi('Gi4', 'passive-interface')) },
    'va-est': { ifs: { Lo0: lo('10.255.41.5'), Gi1: { ip: '10.40.7.6/30', v6: '2001:db8:40:75::2/64', ll: 'fe80::45', desc: 'vers va-core' }, Gi2: { ip: '10.40.7.13/30', v6: '2001:db8:40:7d::1/64', ll: 'fe80::45', desc: 'vers va-ouest' }, Gi4: { ip: '10.41.20.1/24', v6: '2001:db8:41:20::1/64', up: true, desc: 'LAN est' } }, cfg: eg('10.255.41.5', ['10.0.0.0'], afi('Gi4', 'passive-interface'), afi('Gi4', 'passive-interface')) },
    'va-ouest': { ifs: { Lo0: lo('10.255.41.4'), Gi1: { ip: '10.40.7.10/30', v6: '2001:db8:40:79::2/64', ll: 'fe80::44', desc: 'vers va-core' }, Gi2: { ip: '10.40.7.14/30', v6: '2001:db8:40:7d::2/64', ll: 'fe80::44', desc: 'vers va-est' }, Gi4: { ip: '10.41.30.1/24', v6: '2001:db8:41:30::1/64', up: true, desc: 'LAN ouest' } }, cfg: eg('10.255.41.4', ['10.0.0.0'], afi('Gi4', 'passive-interface'), afi('Gi4', 'passive-interface')) },
  },
  watch: [{ from: 'va-est', dst: '10.1.10.1', src: '10.41.20.1' }, { from: 'va-ouest', dst: '10.41.10.1', src: '10.41.30.1' }, { from: 'va-est', dst: '10.41.30.1', src: '10.41.20.1' }, { from: 'va-ouest', dst: '2001:db8:a0:10::1', src: '2001:db8:41:30::1' }],
  links: [['core1:Gi1', 'va-core:Gi1', '10.40.7.0/30'], ['va-core:Gi2', 'va-est:Gi1', '10.40.7.4/30'], ['va-core:Gi3', 'va-ouest:Gi1', '10.40.7.8/30'], ['va-est:Gi2', 'va-ouest:Gi2', '10.40.7.12/30']],
  stubs: [{ r: 'core1', label: 'siège 10.1.10.0/24' }, { r: 'va-core', label: '10.41.10.0/24' }],
  pos: { core1: [90, 130], 'va-core': [340, 130], 'va-est': [570, 55], 'va-ouest': [680, 215] },
  areas: [{ label: 'Area 0', x: 8, y: 14, w: 160, h: 272, a: '0' }, { label: 'Le Vallon : area 41', x: 230, y: 4, w: 522, h: 292, a: '1', end: true }],
  objectives: [
    { t: 'OSPFv2 : quatre adjacences FULL en area 41, sans aucun DR', c: (L, A) => all([['core1', 'va-core'], ['va-core', 'va-est'], ['va-core', 'va-ouest'], ['va-est', 'va-ouest']], ([a, b]) => full(L, A, a, b)) && all([['core1', 'Gi1'], ['va-core', 'Gi1'], ['va-core', 'Gi2'], ['va-core', 'Gi3'], ['va-est', 'Gi2']], ([r, i]) => A.oif(L, r, i)?.area === '41' && A.role(L, r, i) === 'P2P') },
    { t: 'OSPFv3 : les mêmes adjacences FULL en area 41, sans aucun DR', c: (L, A) => all([['core1', 'va-core'], ['va-core', 'va-est'], ['va-core', 'va-ouest'], ['va-est', 'va-ouest']], ([a, b]) => full(L, A, a, b, 'a6')) && all([['core1', 'Gi1'], ['va-core', 'Gi2'], ['va-core', 'Gi3'], ['va-est', 'Gi2']], ([r, i]) => A.oif(L, r, i, 'a6')?.area === '41' && A.role(L, r, i, 'a6') === 'P2P') },
    { t: 'Dans le Vallon, une seule route inter-area : la route par défaut, en IPv4 et en IPv6', c: (L, A) => all(['va-core', 'va-est', 'va-ouest'], r => all([['0.0.0.0/0', 4], ['::/0', 6]], ([d, v]) => isO(L, A, r, d, 'O IA') && A.routes(L, r, v).filter(e => e.code === 'O IA').length === 1)) },
    { t: 'core1 connaît les trois LAN du Vallon par OSPF, dans les deux versions ; LAN passifs partout', c: (L, A) => all(['10.41.10.0/24', '10.41.20.0/24', '10.41.30.0/24', '2001:db8:41:10::/64', '2001:db8:41:20::/64', '2001:db8:41:30::/64'], p => isO(L, A, 'core1', p, 'O')) && all(['va-core', 'va-est', 'va-ouest'], r => A.oif(L, r, 'Gi4')?.passive && A.oif(L, r, 'Gi4', 'a6')?.passive) },
    { t: 'Plus aucun processus EIGRP, distances OSPF d\'origine', c: (L, A) => all(['core1', 'va-core', 'va-est', 'va-ouest'], r => { const R = A.R(L, r); return !R.eig.length && !R.ep.length && R.ospf?.dist === 110 && R.o3?.a6?.dist === 110; }) },
    { t: 'Rien n\'a cassé : la sonde n\'a vu aucune perte, aucune route statique', c: (L, A) => A.uncut(L) && A.noStatic(L) },
  ],
  hints: [
    'Les deux protocoles peuvent cohabiter. Avec les distances d\'origine, qui gagne ? Tu peux donc construire tout OSPF en silence, le vérifier, puis retirer EIGRP. Prépare un bloc de configuration dans un éditeur : il se ressemble d\'un routeur à l\'autre.',
    'Vérifie OSPF <b>sans</b> regarder la table de routage, puisqu\'il n\'y est pas encore : <code>show ip ospf neighbor</code>, <code>show ospfv3 neighbor</code>, <code>show ip ospf database</code>. Un LAN qui manque dans la LSDB manquera ce soir.',
    'Une route par défaut et rien d\'autre : quel type d\'area ? Le mot-clé <code>stub</code> va sur tous les routeurs de l\'area, <code>no-summary</code> sur l\'ABR seulement. À faire dans les deux versions.',
    'Par routeur du Vallon : <code>router ospf 1</code>, router-id, <code>area 41 stub</code>, passive-interface Gi4, <code>network 10.0.0.0 0.255.255.255 area 41</code>, <code>ip ospf network point-to-point</code> ; puis OSPFv3. Quand les huit adjacences sont FULL : <code>no router eigrp VALLON</code>, un routeur après l\'autre.',
  ],
  solutionSteps: [
    `<b>Construire OSPF en silence</b>, un routeur après l'autre. Exemple pour va-est, à adapter (router-id, liens de transit) :<pre class="cfgx">${plan7[1][1].split('\n').slice(1, -1).join('\n')}</pre>`,
    'Sur <b>core1</b>, le même bloc avec trois différences : <code>area 41 stub no-summary</code> dans les deux versions, <code>network 10.40.7.0 0.0.0.3 area 41</code> seulement, et passive-interface sur Gi3, déjà posé.',
    '<b>Vérifier sans la table de routage</b> : <code>show ip ospf neighbor</code> et <code>show ospfv3 neighbor</code> sont FULL partout, <code>show ip ospf database</code> contient les trois LAN. EIGRP gagne encore (90 contre 110) : rien n\'a bougé pour les utilisateurs.',
    '<b>Retirer EIGRP</b>, routeur par routeur : <code>no router eigrp VALLON</code>. Les routes OSPF attendaient juste derrière. Contrôle à chaque pas avec <code>show ip route</code>.',
    '<b>Prouver</b> : <code>show ip route summary</code>, <code>show logging | include SONDE</code>, puis les pings de LAN à LAN dans les deux versions.',
  ],
  solve: L => { for (const [r, txt] of plan7) { const S = X.session(L, r); txt.split('\n').forEach(l => X.exec(S, l)); } },
},
// ================================================================== 8
{
  id: 'cciigp-8', n: 8, title: 'Section de lab : les deux mondes d\'Aurora', level: 'Avancé', mins: 45, show: ['o2', 'a6', 'e4'],
  churn: { r: 'rt-stade', n: 40, gap: 500, area: '1' },
  brief: `<p><b>Section rédigée comme un lab blanc.</b> Lis les sept tâches avant la première commande. Elles sont indépendantes en apparence seulement.</p>
<ol class="must"><li><b>Dorsale IPv4.</b> core1 et core2 échangent leurs routes OSPFv2. Le lien est protégé par GTSM sur les deux routeurs, sans aucun saut toléré, et n'élit pas de DR.</li>
<li><b>Dorsale IPv6.</b> Le LAN du stade <code>2001:db8:a0:210::/64</code> est dans la table de core1.</li>
<li><b>Area 1.</b> Le lien core2 – rt-stade disparaît de la table de core1, en IPv4 et en IPv6. Le LAN et la loopback du stade restent visibles.</li>
<li><b>Convergence.</b> Une coupure isolée au stade est contournée en 100 ms au plus par core2 et core1 (OSPFv2). Pour la rafale mesurée par <code>show ip ospf statistics</code>, 8 calculs au plus sur core2.</li>
<li><b>Frontière du Vallon.</b> core1 ne reçoit de va-core que deux routes du bloc <code>10.41.0.0/16</code> : le bloc lui-même et <code>10.41.99.0/24</code>.</li>
<li><b>Arena.</b> va-arena n'est jamais interrogée par une Query. Son LAN <code>10.41.30.0/24</code> est joignable depuis l'accueil.</li>
<li><b>Ne rien casser.</b> Le flux siège – accueil ne doit jamais tomber. Aucune route statique, aucune redistribution. L'authentification entre core1 et va-core reste en place.</li></ol>`,
  routers: {
    core1: { ifs: { Lo0: lo('10.255.0.11'), Gi1: { ip: '10.0.12.1/30', v6: '2001:db8:a0:f12::1/64', ll: 'fe80::11', desc: 'dorsale vers core2' }, Gi2: { ip: '10.40.0.1/30', desc: 'vers va-core' }, Gi3: { ip: '10.1.10.1/24', v6: '2001:db8:a0:10::1/64', up: true, desc: 'LAN siege' } }, cfg: ospf('10.255.0.11', ['10.0.12.0 0.0.0.3 area 0', '10.1.10.0 0.0.0.255 area 0', '10.255.0.11 0.0.0.0 area 0'], ' passive-interface Gi3\n ttl-security all-interfaces') + v3('10.255.0.11', ' passive-interface Gi3') + p6(0, 'Gi1') + l6(0, 'Gi3') + eg('10.255.0.11', ['10.40.0.0 0.0.0.3', '10.1.10.0 0.0.0.255'], afi('Gi2', 'authentication mode hmac-sha-256 Vallon-41') + afi('Gi3', 'passive-interface')) },
    core2: { ifs: { Lo0: lo('10.255.0.12'), Gi1: { ip: '10.0.12.2/30', v6: '2001:db8:a0:f12::2/64', ll: 'fe80::12', desc: 'dorsale vers core1' }, Gi2: { ip: '10.0.112.1/30', v6: '2001:db8:a0:f112::1/64', ll: 'fe80::12', desc: 'vers rt-stade' } }, cfg: 'no routing-default-optimize\n' + ospf('10.255.0.12', ['10.0.12.0 0.0.0.3 area 0', '10.255.0.12 0.0.0.0 area 0', '10.0.112.0 0.0.0.3 area 1']) + p2p('Gi1', 'Gi2') + v3('10.255.0.12', ' shutdown') + p6(0, 'Gi1') + p6(1, 'Gi2') },
    'rt-stade': { ifs: { Lo0: { ip: '10.255.0.2/32', v6: '2001:db8:a0:ff::2/128' }, Gi1: { ip: '10.0.112.2/30', v6: '2001:db8:a0:f112::2/64', ll: 'fe80::2', desc: 'vers core2' }, Gi3: { ip: '10.2.10.1/24', v6: '2001:db8:a0:210::1/64', up: true, desc: 'LAN stade' } }, cfg: ospf('10.255.0.2', ['10.0.0.0 0.255.255.255 area 1'], ' passive-interface Gi3') + p2p('Gi1') + v3('10.255.0.2', ' passive-interface Gi3') + p6(1, 'Gi1') + l6(1, 'Gi3', 'Lo0') },
    'va-core': { ifs: { Lo0: lo('10.255.41.1'), Gi1: { ip: '10.40.0.2/30', desc: 'vers core1' }, Gi2: { ip: '10.40.0.5/30', desc: 'vers va-arena' }, Gi3: { ip: '10.41.10.1/24', up: true, desc: 'accueil' }, Gi4: { ip: '10.41.99.1/24', up: true, desc: 'cameras partagees' } }, cfg: eg('10.255.41.1', ['10.0.0.0'], afi('Gi1', 'authentication mode hmac-sha-256 Vallon-41') + afi('Gi3', 'passive-interface') + afi('Gi4', 'passive-interface')) },
    'va-arena': { ifs: { Lo0: lo('10.255.41.3'), Gi1: { ip: '10.40.0.6/30', desc: 'vers va-core' }, Gi3: { ip: '10.41.30.1/24', up: true, desc: 'LAN arena' } }, cfg: eg('10.255.41.3', ['10.0.0.0'], afi('Gi3', 'passive-interface') + 'eigrp stub receive-only\n') },
  },
  watch: [{ from: 'core1', dst: '10.41.10.1', src: '10.1.10.1' }],
  links: [['rt-stade:Gi1', 'core2:Gi2', '10.0.112.0/30'], ['core2:Gi1', 'core1:Gi1', '10.0.12.0/30'], ['core1:Gi2', 'va-core:Gi1', '10.40.0.0/30'], ['va-core:Gi2', 'va-arena:Gi1', '10.40.0.4/30']],
  stubs: [{ r: 'rt-stade', label: '10.2.10.0/24' }, { r: 'core1', label: '10.1.10.0/24' }, { r: 'va-core', label: 'accueil · caméras' }, { r: 'va-arena', label: '10.41.30.0/24' }],
  pos: { 'rt-stade': [70, 140], core2: [225, 140], core1: [380, 140], 'va-core': [535, 140], 'va-arena': [690, 140] },
  areas: [{ label: 'Area 1', x: 6, y: 30, w: 222, h: 252, a: '1' }, { label: 'Area 0', x: 184, y: 14, w: 232, h: 262, a: '0', mid: true }, { label: 'EIGRP · AS 41', x: 432, y: 30, w: 322, h: 252, a: '2', end: true }],
  objectives: [
    { t: 'Tâche 1. Dorsale IPv4 : routes échangées, GTSM strict sur les deux routeurs, pas de DR', c: (L, A) => full(L, A, 'core1', 'core2') && strict(L, A, 'core1', 'Gi1') && strict(L, A, 'core2', 'Gi1') && noDR(L, A, [['core1', 'Gi1'], ['core2', 'Gi1']]) && isO(L, A, 'core1', '10.2.10.0/24', 'O IA') },
    { t: 'Tâche 2. Dorsale IPv6 : core1 connaît et joint le LAN du stade', c: (L, A) => isO(L, A, 'core1', '2001:db8:a0:210::/64', 'O IA') && A.ping(L, 'core1', '2001:db8:a0:210::1', '2001:db8:a0:10::1') },
    { t: 'Tâche 3. Transit de l\'area 1 invisible depuis core1, LAN et loopback du stade visibles (IPv4, IPv6)', c: (L, A) => !A.route(L, 'core1', '10.0.112.0/30') && !A.route(L, 'core1', '2001:db8:a0:f112::/64') && all(['10.2.10.0/24', '10.255.0.2/32', '2001:db8:a0:210::/64', '2001:db8:a0:ff::2/128'], p => isO(L, A, 'core1', p)) },
    { t: 'Tâche 4. Coupure isolée contournée en 100 ms au plus par core2 et core1 ; rafale : 8 SPF au plus sur core2', c: (L, A) => { const c = A.churn(L, 'core2'); return A.conv(L, 'rt-stade', 'core2') <= 100 && A.conv(L, 'rt-stade', 'core1') <= 100 && c.spf > 0 && c.spf <= 8; } },
    { t: 'Tâche 5. core1 ne voit du Vallon que 10.41.0.0/16 et 10.41.99.0/24', c: (L, A) => isD(L, A, 'core1', '10.41.0.0/16') && within(L, A, 'core1', '10.41.0.0/16').join() === '10.41.99.0/24' },
    { t: 'Tâche 6. va-arena jamais interrogée, LAN de l\'arena joignable depuis l\'accueil et depuis le siège', c: (L, A) => A.enbr(L, 'va-core', 'va-arena') && !A.scope(L, 'va-core', '10.41.10.0/24').includes('va-arena') && A.ping(L, 'va-core', '10.41.30.1', '10.41.10.1') && A.ping(L, 'core1', '10.41.30.1', '10.1.10.1') },
    { t: 'Tâche 7. Aucune perte sur le flux siège – accueil, authentification en place, ni statique ni redistribution', c: (L, A) => A.uncut(L) && A.eauth(L, 'core1', 'va-core', 'sha') && A.noStatic(L) && all(Object.values(L.R), r => (!r.ospf || !Object.keys(r.ospf.redist).length) && r.eig.every(o => !Object.keys(o.redist).length)) },
  ],
  hints: [
    'Ordre utile : 1 et 2 d\'abord, car 3 et 4 se vérifient depuis core1. 5 et 6 sont à part, et rapides. Avant de taper, <code>show ip ospf neighbor</code> des deux côtés de la dorsale : l\'un voit INIT, l\'autre rien.',
    'Dorsale IPv4 : deux fautes se cachent l\'une derrière l\'autre. Après la première, tu auras un voisin FULL et aucune route. Dorsale IPv6 : <code>show run | section ospfv3</code> sur core2, un seul mot suffit.',
    'Tâche 3 : la suppression doit être faite aux <b>deux</b> bouts du lien, dans les deux versions. Tâche 4 : core2 garde de vieux défauts, et les nouveaux ne suffisent pas pour la rafale ; mais c\'est aussi core2 qui relaie vers core1. Tâche 6 : <code>receive-only</code> ne dit rien du LAN.',
    'core2 : <code>ttl-security all-interfaces</code> avec <code>ip ospf ttl-security disable</code> sur Gi2 (ou la commande sur Gi1), <code>no shutdown</code> dans l\'AF, prefix-suppression, <code>timers throttle spf 50 1000 5000</code>. core1 : type point-to-point. rt-stade : prefix-suppression. va-core : résumé avec leak-map. va-arena : <code>eigrp stub connected summary</code>.',
  ],
  solution: {
    core2: `enable
show ip ospf neighbor
show ip ospf | include delay|hold|wait
configure terminal
routing-default-optimize
router ospf 1
 prefix-suppression
 timers throttle spf 50 1000 5000
 timers throttle lsa 0 1000 5000
interface gi1
 ip ospf ttl-security
router ospfv3 1
 address-family ipv6 unicast
  no shutdown
  prefix-suppression
end`,
    core1: 'enable\nshow ip ospf interface gi1\nconfigure terminal\ninterface gi1\n ip ospf network point-to-point\nend\nshow ip route\nshow ipv6 route ospf\nshow ip ospf events | include SPF\nping 10.41.30.1 source gi3\nshow logging | include SONDE',
    'rt-stade': 'enable\nconfigure terminal\nrouter ospf 1\n prefix-suppression\n timers throttle lsa 0 1000 5000\nrouter ospfv3 1\n address-family ipv6 unicast\n  prefix-suppression\nend',
    'va-core': `enable
configure terminal
ip prefix-list PARTAGE permit 10.41.99.0/24
route-map FUITE permit 10
 match ip address prefix-list PARTAGE
router eigrp VALLON
 address-family ipv4 unicast autonomous-system 41
  af-interface gi1
   summary-address 10.41.0.0 255.255.0.0 leak-map FUITE
end`,
    'va-arena': 'enable\nconfigure terminal\nrouter eigrp VALLON\n address-family ipv4 unicast autonomous-system 41\n  eigrp stub connected summary\nend',
  },
  solOrder: ['core2', 'rt-stade', 'va-core', 'va-arena', 'core1'],
},
];
// ---------------------------------------------------------------- maquettes des leçons (cgTerm), hors missions
X.BENCH = [
{ // un LAN bat à l'ouest, un refuge pend au bout d'un lien radio à pertes : la route reste Active
  id: 'cciigp-radio', title: 'Maquette : le refuge au bout de la radio', show: ['e4'], flap: { r: 'va-ouest', ifn: 'Gi3' },
  routers: {
    'va-ouest': { ifs: { Lo0: lo('10.255.41.4'), Gi1: { ip: '10.40.3.1/30', desc: 'vers va-core' }, Gi3: { ip: '10.41.4.1/24', up: true, desc: 'LAN bar, prise defectueuse' } }, cfg: eg('10.255.41.4', ['10.0.0.0']) },
    'va-core': { ifs: { Lo0: lo('10.255.41.1'), Gi1: { ip: '10.40.3.2/30', desc: 'vers va-ouest' }, Gi2: { ip: '10.40.3.5/30', desc: 'radio vers va-refuge' }, Gi3: { ip: '10.41.10.1/24', up: true, desc: 'accueil' } }, cfg: eg('10.255.41.1', ['10.0.0.0']) },
    'va-refuge': { ifs: { Lo0: lo('10.255.41.9'), Gi1: { ip: '10.40.3.6/30', desc: 'radio vers va-core' }, Gi3: { ip: '10.41.90.1/24', up: true, desc: 'LAN refuge' } }, cfg: eg('10.255.41.9', ['10.0.0.0']) },
  },
  links: [['va-ouest:Gi1', 'va-core:Gi1', '10.40.3.0/30'], ['va-core:Gi2', 'va-refuge:Gi1', '10.40.3.4/30', 0, { lossy: true }]], pos: { 'va-ouest': [120, 140], 'va-core': [380, 140], 'va-refuge': [640, 140] }, objectives: [],
}];
X.LABS = LABS; // référence gardée dans l'espace du cours : G.LABS disparaît après le chargement
G.LABS = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime — cours ENARSI OSPF : les 8 missions. Toutes sont des pannes : le réseau est déjà configuré, avec une à cinq fautes.
   Chaque objectif interroge l'état calculé par sim.js (voisinages, LSDB, routes, acheminement), jamais la frappe, et refuse
   les contournements (route statique, authentification retirée, area déplacée). Toutes les solutions se rejouent au terminal. */
(function (G) {
'use strict';
const X = G.OSX;
const ospf = (rid, nets, more = '') => `router ospf 1\n router-id ${rid}\n${nets.map(n => ' network ' + n).join('\n')}\n${more}\n`;
const on = (ifs, ...l) => [].concat(ifs).map(i => `interface ${i}\n${l.map(z => ' ' + z).join('\n')}\n`).join('');
const p2p = (...ifs) => on(ifs, 'ip ospf network point-to-point');
const chain = (nm, id, str, alg) => `key chain ${nm}\n key ${id}\n key-string ${str}\n${alg ? ` cryptographic-algorithm ${alg}\n` : ''}`;
const v3 = (rid, a4, a6) => `ipv6 unicast-routing\nrouter ospfv3 1\n router-id ${rid}\n${a4 != null ? ` address-family ipv4 unicast\n${a4}\n exit-address-family\n` : ''}${a6 != null ? ` address-family ipv6 unicast\n${a6}\n exit-address-family\n` : ''}`;
const lo = n => ({ ip: `10.255.0.${n}/32` });
const all = (list, f) => list.every(f);
const sha = (L, A, rn, ifn) => { const x = A.oif(L, rn, ifn), k = x && x.auth === 'kc' && A.R(L, rn).kc[x.A.kc]?.[X.sendId(x.cred)]; return !!k && k.alg === 'hmac-sha-256'; };
const isO = (L, A, rn, p, c) => { const k = A.code(L, rn, p); return c ? k === c : /^O/.test(k || ''); };

const LABS = [
// ================================================================== 1
{
  id: 'enaospf-1', n: 1, title: 'L\'audit a coupé trois sites', level: 'Fondation', mins: 25,
  brief: `<p>Samedi, 7 h 05. Hier soir, Quentin a remplacé l'authentification <b>MD5</b> d'OSPF par <b>HMAC-SHA-256</b>, comme l'auditrice le demandait. Léa t'appelle : « Le <b>stade</b>, la <b>boutique</b> et la <b>billetterie</b> ne répondent plus. Le siège va bien. »</p>
<ul><li>Rétablis les trois sites. Une cause différente pour chacun.</li>
<li><b>core1</b> est la référence : key chain <code>OSPF-2026</code>, clé <b>10</b>, algorithme <b>hmac-sha-256</b>. On ne touche pas à sa configuration.</li>
<li>Retirer l'authentification n'est pas une réparation : l'auditrice repasse à 9 h.</li></ul>
<p>LAN des sites : stade <code>10.2.10.0/24</code>, boutique <code>10.3.10.0/24</code>, billetterie <code>10.5.10.0/24</code>.</p>`,
  routers: {
    core1: { ifs: { Lo0: lo(11), 'Gi0/0/0': { ip: '10.0.112.1/30', desc: 'vers rt-stade' }, 'Gi0/0/1': { ip: '10.0.113.1/30', desc: 'vers rt-boutique' }, 'Gi0/0/2': { ip: '10.0.114.1/30', desc: 'vers rt-billet' }, 'Gi0/0/3': { ip: '10.1.20.1/24', up: true, desc: 'serveurs' } }, cfg: chain('OSPF-2026', 10, 'Derby!Aurora26', 'hmac-sha-256') + ospf('10.255.0.11', ['10.0.0.0 0.255.255.255 area 0'], ' passive-interface Gi0/0/3') + on(['Gi0/0/0', 'Gi0/0/1', 'Gi0/0/2'], 'ip ospf network point-to-point', 'ip ospf authentication key-chain OSPF-2026') },
    'rt-stade': { ifs: { Lo0: lo(2), 'Gi0/0/0': { ip: '10.0.112.2/30', desc: 'vers core1' }, 'Gi0/0/2': { ip: '10.2.10.1/24', up: true, desc: 'LAN stade' } }, cfg: chain('OSPF-2026', 1, 'Derby!Aurora26', 'hmac-sha-256') + ospf('10.255.0.2', ['10.0.0.0 0.255.255.255 area 0'], ' passive-interface Gi0/0/2') + on('Gi0/0/0', 'ip ospf network point-to-point', 'ip ospf authentication key-chain OSPF-2026') },
    'rt-boutique': { ifs: { Lo0: lo(3), 'Gi0/0/0': { ip: '10.0.113.2/30', desc: 'vers core1' }, 'Gi0/0/2': { ip: '10.3.10.1/24', up: true, desc: 'LAN boutique' } }, cfg: chain('OSPF-2026', 10, 'Derby!Aurora26', '') + ospf('10.255.0.3', ['10.0.0.0 0.255.255.255 area 0'], ' passive-interface Gi0/0/2') + on('Gi0/0/0', 'ip ospf network point-to-point', 'ip ospf authentication key-chain OSPF-2026') },
    'rt-billet': { ifs: { Lo0: lo(4), 'Gi0/0/0': { ip: '10.0.114.2/30', desc: 'vers core1' }, 'Gi0/0/2': { ip: '10.5.10.1/24', up: true, desc: 'LAN billetterie' } }, cfg: chain('OSPF-2026', 10, 'Derby!Aurora26', 'hmac-sha-256') + ospf('10.255.0.4', ['10.0.0.0 0.255.255.255 area 0'], ' passive-interface Gi0/0/2') + on('Gi0/0/0', 'ip ospf network point-to-point') + on('Gi0/0/2', 'ip ospf authentication key-chain OSPF-2026') },
  },
  links: [['core1:Gi0/0/0', 'rt-stade:Gi0/0/0'], ['core1:Gi0/0/1', 'rt-boutique:Gi0/0/0'], ['core1:Gi0/0/2', 'rt-billet:Gi0/0/0']],
  stubs: [{ r: 'core1', label: '10.1.20.0/24', up: true }],
  pos: { core1: [360, 135], 'rt-stade': [100, 135], 'rt-boutique': [650, 60], 'rt-billet': [650, 215] },
  areas: [{ label: 'Area 0', x: 14, y: 4, w: 732, h: 292, a: '0' }],
  objectives: [
    { t: 'rt-stade : FULL avec core1, signé en HMAC-SHA-256 des deux côtés', c: (L, A) => A.nbr(L, 'core1', 'rt-stade') === 'FULL' && sha(L, A, 'core1', 'Gi0/0/0') && sha(L, A, 'rt-stade', 'Gi0/0/0') },
    { t: 'rt-boutique : FULL avec core1, signé en HMAC-SHA-256 des deux côtés', c: (L, A) => A.nbr(L, 'core1', 'rt-boutique') === 'FULL' && sha(L, A, 'core1', 'Gi0/0/1') && sha(L, A, 'rt-boutique', 'Gi0/0/0') },
    { t: 'rt-billet : FULL avec core1, signé en HMAC-SHA-256 des deux côtés', c: (L, A) => A.nbr(L, 'core1', 'rt-billet') === 'FULL' && sha(L, A, 'core1', 'Gi0/0/2') && sha(L, A, 'rt-billet', 'Gi0/0/0') },
    { t: 'Les trois LAN sont revenus dans la table de core1, dont la clé 10 est intacte', c: (L, A) => all(['10.2.10.0/24', '10.3.10.0/24', '10.5.10.0/24'], p => isO(L, A, 'core1', p, 'O')) && Object.keys(A.R(L, 'core1').kc['OSPF-2026'] || {}).join() === '10' && A.R(L, 'core1').kc['OSPF-2026'][10].str === 'Derby!Aurora26' },
    { t: 'Chaque site joint les serveurs (10.1.20.1) depuis son LAN, sans route statique', c: (L, A) => A.noStatic(L) && all([['rt-stade', '10.2.10.1'], ['rt-boutique', '10.3.10.1'], ['rt-billet', '10.5.10.1']], ([r, s]) => A.ping(L, r, '10.1.20.1', s)) },
  ],
  hints: [
    'Aucun voisin sur core1 : <code>show ip ospf neighbor</code> est vide. Le câble va bien (<code>ping 10.0.112.2</code>) : la panne est dans OSPF. Active <code>debug ip ospf adj</code> sur core1 : chaque site y laisse un message différent, reconnaissable à son interface.',
    'Compare les lignes d\'authentification de <code>show ip ospf interface g0/0/0</code> sur chaque site avec celles de core1 : type, numéro de clé, algorithme. Sur rt-boutique, lis aussi <code>show logging</code>.',
    '<code>show key chain</code> et <code>show run | section key chain</code> montrent ce que chaque site possède vraiment. <code>show run interface g0/0/0</code> montre si l\'interface s\'en sert.',
    'rt-stade a la clé <b>1</b> au lieu de la 10. rt-boutique a la bonne clé, sans <code>cryptographic-algorithm</code>. Sur rt-billet, la commande <code>ip ospf authentication key-chain OSPF-2026</code> est sur Gi0/0/2, pas sur Gi0/0/0.',
  ],
  solution: {
    core1: 'enable\nshow ip ospf neighbor\ndebug ip ospf adj\nundebug all\nshow ip ospf interface g0/0/0 | include auth|SA',
    'rt-stade': 'enable\nshow key chain\nconfigure terminal\nkey chain OSPF-2026\n no key 1\n key 10\n  key-string Derby!Aurora26\n  cryptographic-algorithm hmac-sha-256\nend',
    'rt-boutique': 'enable\nshow logging\nconfigure terminal\nkey chain OSPF-2026\n key 10\n  cryptographic-algorithm hmac-sha-256\nend',
    'rt-billet': 'enable\nshow ip ospf interface g0/0/0\nconfigure terminal\ninterface g0/0/2\n no ip ospf authentication\ninterface g0/0/0\n ip ospf authentication key-chain OSPF-2026\nend\nshow ip ospf neighbor',
  },
  solOrder: ['core1', 'rt-stade', 'rt-boutique', 'rt-billet'],
},
// ================================================================== 2
{
  id: 'enaospf-2', n: 2, title: 'Le nuage où l\'on ne s\'entend plus', level: 'Intermédiaire', mins: 35,
  brief: `<p>Depuis mercredi, l'opérateur livre les sites sur un service <b>E-Tree</b> : un seul sous-réseau, <code>10.0.50.0/24</code>, mais le <b>siège</b> parle à tous, tandis que les sites ne se parlent pas entre eux. Le <b>multicast</b> n'y passe pas. Ondalis a configuré le tout, puis rendu les clés.</p>
<p>Ce matin, Hugo liste les tickets :</p>
<ul><li>« Le <b>dépôt</b> a disparu : le siège ne voit plus ses stocks. »</li>
<li>« Le <b>stade</b> est voisin du siège, et pourtant les serveurs ne le joignent pas. »</li>
<li>« La <b>boutique</b> joint le siège, mais pas le stock du dépôt. »</li></ul>
<p>Tous les sites doivent se joindre, <b>via le siège</b>. Pas de route statique : le prochain site sera livré le mois prochain.</p>`,
  routers: {
    'rt-siege': { ifs: { Lo0: lo(1), 'Gi0/0/0': { ip: '10.0.50.1/24', desc: 'E-Tree operateur (racine)' }, 'Gi0/0/2': { ip: '10.1.20.1/24', up: true, desc: 'serveurs' } }, cfg: ospf('10.255.0.1', ['10.0.0.0 0.255.255.255 area 0'], ' passive-interface Gi0/0/2\n neighbor 10.0.50.2\n neighbor 10.0.50.3') + on('Gi0/0/0', 'ip ospf network non-broadcast') },
    'rt-stade': { ifs: { Lo0: lo(2), 'Gi0/0/0': { ip: '10.0.50.2/24', desc: 'E-Tree operateur (feuille)' }, 'Gi0/0/2': { ip: '10.2.10.1/24', up: true, desc: 'LAN stade' } }, cfg: ospf('10.255.0.2', ['10.0.0.0 0.255.255.255 area 0'], ' passive-interface Gi0/0/2') + on('Gi0/0/0', 'ip ospf network non-broadcast') },
    'rt-boutique': { ifs: { Lo0: lo(3), 'Gi0/0/0': { ip: '10.0.50.3/24', desc: 'E-Tree operateur (feuille)' }, 'Gi0/0/2': { ip: '10.3.10.1/24', up: true, desc: 'LAN boutique' } }, cfg: ospf('10.255.0.3', ['10.0.0.0 0.255.255.255 area 0'], ' passive-interface Gi0/0/2') + on('Gi0/0/0', 'ip ospf network non-broadcast') },
    'rt-depot': { ifs: { Lo0: lo(5), 'Gi0/0/0': { ip: '10.0.50.5/24', desc: 'E-Tree operateur (feuille)' }, 'Gi0/0/2': { ip: '10.6.10.1/24', up: true, desc: 'LAN depot' } }, cfg: ospf('10.255.0.5', ['10.0.0.0 0.255.255.255 area 0'], ' passive-interface Gi0/0/2') + on('Gi0/0/0', 'ip ospf network non-broadcast') },
  },
  lans: [{ id: 'etree', hub: 'rt-siege:Gi0/0/0', nomc: true, ends: ['rt-siege:Gi0/0/0', 'rt-stade:Gi0/0/0', 'rt-boutique:Gi0/0/0', 'rt-depot:Gi0/0/0'], label: '10.0.50.0/24' }],
  pos: { 'rt-siege': [380, 32], etree: [380, 138], 'rt-stade': [120, 225], 'rt-boutique': [380, 235], 'rt-depot': [640, 225] },
  areas: [{ label: 'Area 0', x: 14, y: 4, w: 732, h: 292, a: '0' }],
  objectives: [
    { t: 'rt-depot est voisin FULL du siège', c: (L, A) => A.nbr(L, 'rt-siege', 'rt-depot') === 'FULL' },
    { t: 'Le siège apprend les LAN du stade, de la boutique et du dépôt par OSPF', c: (L, A) => all(['10.2.10.0/24', '10.3.10.0/24', '10.6.10.0/24'], p => isO(L, A, 'rt-siege', p, 'O')) },
    { t: 'La boutique joint le stock du dépôt, en passant par le siège', c: (L, A) => A.ping(L, 'rt-boutique', '10.6.10.1', '10.3.10.1') && A.path(L, 'rt-boutique', '10.6.10.1')[0] === 'rt-siege' },
    { t: 'Le stade et la boutique se joignent aussi, dans les deux sens', c: (L, A) => A.ping(L, 'rt-stade', '10.3.10.1', '10.2.10.1') && A.ping(L, 'rt-boutique', '10.2.10.1', '10.3.10.1') },
    { t: 'Plus aucune feuille n\'est DR ou BDR du nuage, et aucune route statique n\'a été ajoutée', c: (L, A) => A.noStatic(L) && all(['rt-stade', 'rt-boutique', 'rt-depot'], r => A.nbr(L, r, 'rt-siege') === 'FULL' && !/DR$/.test(A.role(L, r, 'Gi0/0/0') || 'DR')) },
  ],
  hints: [
    'Commence sur rt-siege : <code>show ip ospf neighbor</code>. Qui manque ? Et qui est DR ? Sur ce nuage, seul le siège entend tout le monde.',
    'Sans multicast, un voisin n\'existe que s\'il est déclaré : regarde les lignes <code>neighbor</code> de <code>show run | section router ospf</code>.',
    'Fais un <code>show ip route 10.6.10.0</code> sur rt-boutique après avoir réparé le dépôt : le prochain saut est un autre site, que l\'opérateur rend injoignable. Changer de DR n\'y fera rien : c\'est le <b>type de réseau</b> qui décrit mal ce nuage.',
    'Sur les quatre routeurs, sous Gi0/0/0 : <code>ip ospf network point-to-multipoint non-broadcast</code>. Sur rt-siege, garde les <code>neighbor</code> et ajoute <code>neighbor 10.0.50.5</code>.',
  ],
  solution: {
    'rt-siege': 'enable\nshow ip ospf neighbor\nshow ip ospf interface g0/0/0\nconfigure terminal\nrouter ospf 1\n neighbor 10.0.50.5\ninterface g0/0/0\n ip ospf network point-to-multipoint non-broadcast\nend',
    'rt-stade': 'enable\nconfigure terminal\ninterface g0/0/0\n ip ospf network point-to-multipoint non-broadcast\nend',
    'rt-boutique': 'enable\nshow ip route 10.6.10.0\nconfigure terminal\ninterface g0/0/0\n ip ospf network point-to-multipoint non-broadcast\nend',
    'rt-depot': 'enable\nconfigure terminal\ninterface g0/0/0\n ip ospf network point-to-multipoint non-broadcast\nend\nshow ip route ospf\nping 10.3.10.1 source g0/0/2',
  },
  solOrder: ['rt-siege', 'rt-stade', 'rt-boutique', 'rt-depot'],
},
// ================================================================== 3
{
  id: 'enaospf-3', n: 3, title: 'Trois frontières, trois plaintes', level: 'Intermédiaire', mins: 35,
  brief: `<p>Lundi, 8 h 20. La « simplification des areas » a été appliquée dimanche. Trois appels en dix minutes :</p>
<ul><li>Thomas, à la <b>boutique</b> : « Plus rien. Ni le siège, ni Internet. »</li>
<li>Sofiane, au <b>stade</b> : « Le siège répond, mais plus <b>Internet</b> (<code>203.0.113.80</code>). »</li>
<li>Léa, au siège : « Les serveurs du <b>partenaire</b> branché au stade (<code>172.20.8.10</code>) ne répondent plus. Depuis le stade, ils marchent. »</li></ul>
<p>Le plan est validé, il ne change pas : area 1 en <b>NSSA</b> (le stade importe les routes du partenaire), area 2 en <b>totally stubby</b>. Ce sont les configurations qui sont fausses.</p>`,
  routers: {
    'rt-siege': { statics: 1, ifs: { Lo0: lo(1), 'Gi0/0/0': { ip: '10.0.11.2/30', desc: 'vers core1' }, 'Gi0/0/1': { ip: '10.0.12.2/30', desc: 'vers core2' }, 'Gi0/0/2': { ip: '10.1.20.1/24', up: true, desc: 'serveurs' }, 'Gi0/0/3': { ip: '192.0.2.2/30', up: true, desc: 'Internet' } }, cfg: 'ip route 0.0.0.0 0.0.0.0 192.0.2.1\n' + ospf('10.255.0.1', ['10.0.0.0 0.255.255.255 area 0'], ' passive-interface Gi0/0/2\n default-information originate') + p2p('Gi0/0/0', 'Gi0/0/1') },
    core1: { ifs: { Lo0: lo(11), 'Gi0/0/0': { ip: '10.0.11.1/30', desc: 'vers rt-siege' }, 'Gi0/0/1': { ip: '10.0.112.1/30', desc: 'vers rt-stade' } }, cfg: ospf('10.255.0.11', ['10.0.11.0 0.0.0.3 area 0', '10.255.0.11 0.0.0.0 area 0', '10.0.112.0 0.0.0.3 area 1'], ' area 1 nssa\n summary-address 172.20.0.0 255.255.0.0 not-advertise') + p2p('Gi0/0/0', 'Gi0/0/1') },
    core2: { ifs: { Lo0: lo(12), 'Gi0/0/0': { ip: '10.0.12.1/30', desc: 'vers rt-siege' }, 'Gi0/0/1': { ip: '10.0.123.1/30', desc: 'vers rt-boutique' } }, cfg: ospf('10.255.0.12', ['10.0.12.0 0.0.0.3 area 0', '10.255.0.12 0.0.0.0 area 0', '10.0.123.0 0.0.0.3 area 2'], ' area 2 stub no-summary') + p2p('Gi0/0/0', 'Gi0/0/1') },
    'rt-stade': { statics: 2, ifs: { Lo0: lo(2), 'Gi0/0/0': { ip: '10.0.112.2/30', desc: 'vers core1' }, 'Gi0/0/2': { ip: '10.2.10.1/24', up: true, desc: 'LAN stade' }, 'Gi0/0/3': { ip: '198.51.100.2/30', up: true, desc: 'partenaire' } }, cfg: 'ip route 172.20.8.0 255.255.255.0 198.51.100.1\nip route 172.20.9.0 255.255.255.0 198.51.100.1\n' + ospf('10.255.0.2', ['10.0.0.0 0.255.255.255 area 1'], ' passive-interface Gi0/0/2\n area 1 nssa\n redistribute static subnets') + p2p('Gi0/0/0') },
    'rt-boutique': { ifs: { Lo0: lo(3), 'Gi0/0/0': { ip: '10.0.123.2/30', desc: 'vers core2' }, 'Gi0/0/2': { ip: '10.3.10.1/24', up: true, desc: 'LAN boutique' } }, cfg: ospf('10.255.0.3', ['10.0.0.0 0.255.255.255 area 2'], ' passive-interface Gi0/0/2') + p2p('Gi0/0/0') },
  },
  world: [{ net: '203.0.113.0/24', via: 'rt-siege:Gi0/0/3' }, { net: '172.20.0.0/16', via: 'rt-stade:Gi0/0/3' }],
  links: [['rt-siege:Gi0/0/0', 'core1:Gi0/0/0'], ['rt-siege:Gi0/0/1', 'core2:Gi0/0/0'], ['core1:Gi0/0/1', 'rt-stade:Gi0/0/0'], ['core2:Gi0/0/1', 'rt-boutique:Gi0/0/0']],
  stubs: [{ r: 'rt-stade', label: 'partenaire', up: true }],
  pos: { 'rt-siege': [380, 50], core1: [235, 205], core2: [525, 205], 'rt-stade': [85, 205], 'rt-boutique': [675, 205] },
  areas: [{ label: 'Area 1 · NSSA', x: 12, y: 118, w: 268, h: 172, a: '1', bot: true }, { label: 'Area 0', x: 208, y: 4, w: 344, h: 286, a: '0' }, { label: 'Area 2 · totally stubby', x: 480, y: 118, w: 268, h: 172, a: '2', end: true, bot: true }],
  objectives: [
    { t: 'rt-boutique : FULL avec core2, l\'area 2 toujours totally stubby', c: (L, A) => A.nbr(L, 'core2', 'rt-boutique') === 'FULL' && A.areaType(L, 'core2', '2') === 'stub' && A.areaType(L, 'rt-boutique', '2') === 'stub' && !!A.areaCfg(L, 'core2', '2').noSum && isO(L, A, 'rt-boutique', '0.0.0.0/0', 'O IA') },
    { t: 'La boutique joint les serveurs et Internet depuis son LAN', c: (L, A) => A.ping(L, 'rt-boutique', '10.1.20.1', '10.3.10.1') && A.ping(L, 'rt-boutique', '203.0.113.80', '10.3.10.1') },
    { t: 'Le stade joint Internet grâce à une route par défaut apprise par OSPF', c: (L, A) => isO(L, A, 'rt-stade', '0.0.0.0/0') && A.ping(L, 'rt-stade', '203.0.113.80', '10.2.10.1') },
    { t: 'Le siège connaît les deux réseaux du partenaire en O E2, traduits par core1', c: (L, A) => A.areaType(L, 'core1', '1') === 'nssa' && all(['172.20.8.0/24', '172.20.9.0/24'], p => (isO(L, A, 'rt-siege', p, 'O E2') && A.t5(L, p).includes('core1')) || (isO(L, A, 'rt-siege', '172.20.8.0/23', 'O E2'))) },
    { t: 'Les serveurs du siège et la boutique joignent 172.20.8.10, sans route statique ajoutée', c: (L, A) => A.noStatic(L) && A.ping(L, 'rt-siege', '172.20.8.10', '10.1.20.1') && A.ping(L, 'rt-boutique', '172.20.8.10', '10.3.10.1') },
  ],
  hints: [
    'Prends les plaintes une par une. La boutique n\'a <b>aucun voisin</b> ; le stade en a un, mais il lui manque une route ; le siège ne connaît pas un réseau que le stade a. Trois étages différents.',
    'Boutique : <code>debug ip ospf hello</code> sur rt-boutique parle d\'un « area option bit ». Stade : <code>show ip route ospf</code>, cherche <code>0.0.0.0/0</code>, et rappelle-toi ce qu\'une NSSA simple n\'injecte pas toute seule.',
    'Partenaire : sur core1, <code>show ip ospf database nssa-external</code> montre bien les LSA 7, avec leur bit P (« Type 7/5 translation »). Mais <code>show ip ospf database external</code> ne montre aucune traduction. Qu\'est-ce qui, sur core1, agit sur les routes externes ?',
    '<code>area 2 stub</code> sur rt-boutique ; <code>area 1 nssa default-information-originate</code> sur core1 ; toujours sur core1, <code>no summary-address 172.20.0.0 255.255.0.0</code>.',
  ],
  solution: {
    'rt-boutique': 'enable\nshow ip ospf neighbor\ndebug ip ospf hello\nundebug all\nconfigure terminal\nrouter ospf 1\n area 2 stub\nend\nshow ip route ospf',
    core1: 'enable\nshow ip ospf database nssa-external\nshow ip ospf database external\nshow ip ospf summary-address\nconfigure terminal\nrouter ospf 1\n area 1 nssa default-information-originate\n no summary-address 172.20.0.0 255.255.0.0\nend',
    'rt-stade': 'enable\nshow ip route ospf\nping 203.0.113.80 source 10.2.10.1',
  },
  solOrder: ['rt-boutique', 'core1', 'rt-stade'],
},
// ================================================================== 4
{
  id: 'enaospf-4', n: 4, title: 'Le dépôt au bout du pont', level: 'Avancé', mins: 35,
  brief: `<p>Le <b>dépôt</b> (area 3) n'a pas de fibre vers le siège : il est raccordé derrière la <b>boutique</b> (area 2), et un <b>virtual link</b> le relie au backbone à travers elle. Cela tenait depuis deux ans.</p>
<p>Jeudi soir, trois changements ont été faits « sans rapport entre eux » : l'authentification MD5 de l'area 0, le renumérotage des loopbacks de la boutique, et un nettoyage des annonces. Depuis, le dépôt est coupé du monde.</p>
<ul><li>Rétablis le dépôt : le siège doit connaître <code>10.6.10.0/24</code> et le joindre.</li>
<li>L'area 0 reste <b>authentifiée en MD5</b>, virtual link compris : clé <b>1</b>, <code>Aurora-Dorsale</code>.</li>
<li>Le dépôt reste en <b>area 3</b>. Son router-ID et celui de la boutique n'ont pas à changer.</li></ul>`,
  routers: {
    core1: { ifs: { Lo0: lo(11), 'Gi0/0/0': { ip: '10.0.1.1/30', desc: 'vers core2' }, 'Gi0/0/3': { ip: '10.1.20.1/24', up: true, desc: 'serveurs' } }, cfg: ospf('10.255.0.11', ['10.0.0.0 0.255.255.255 area 0'], ' passive-interface Gi0/0/3\n area 0 authentication message-digest') + on('Gi0/0/0', 'ip ospf network point-to-point', 'ip ospf message-digest-key 1 md5 Aurora-Dorsale') },
    core2: { ifs: { Lo0: lo(12), 'Gi0/0/0': { ip: '10.0.1.2/30', desc: 'vers core1' }, 'Gi0/0/1': { ip: '10.0.123.1/30', desc: 'vers rt-boutique' } }, cfg: ospf('10.255.0.12', ['10.0.1.0 0.0.0.3 area 0', '10.255.0.12 0.0.0.0 area 0', '10.0.123.0 0.0.0.3 area 2'], ' area 0 authentication message-digest\n area 2 virtual-link 10.255.0.3') + on('Gi0/0/0', 'ip ospf network point-to-point', 'ip ospf message-digest-key 1 md5 Aurora-Dorsale') + p2p('Gi0/0/1') },
    'rt-boutique': { ifs: { Lo0: lo(33), 'Gi0/0/0': { ip: '10.0.123.2/30', desc: 'vers core2' }, 'Gi0/0/1': { ip: '10.0.135.1/30', desc: 'vers rt-depot' }, 'Gi0/0/2': { ip: '10.3.10.1/24', up: true, desc: 'LAN boutique' } }, cfg: ospf('10.255.0.33', ['10.0.123.0 0.0.0.3 area 2', '10.3.10.0 0.0.0.255 area 2', '10.255.0.33 0.0.0.0 area 2', '10.0.135.0 0.0.0.3 area 3'], ' passive-interface Gi0/0/2\n area 2 virtual-link 10.255.0.12\n area 3 range 10.6.0.0 255.255.0.0 not-advertise') + p2p('Gi0/0/0', 'Gi0/0/1') },
    'rt-depot': { ifs: { Lo0: lo(5), 'Gi0/0/0': { ip: '10.0.135.2/30', desc: 'vers rt-boutique' }, 'Gi0/0/2': { ip: '10.6.10.1/24', up: true, desc: 'LAN depot' } }, cfg: ospf('10.255.0.5', ['10.0.0.0 0.255.255.255 area 3'], ' passive-interface Gi0/0/2') + p2p('Gi0/0/0') },
  },
  links: [['core1:Gi0/0/0', 'core2:Gi0/0/0'], ['core2:Gi0/0/1', 'rt-boutique:Gi0/0/0'], ['rt-boutique:Gi0/0/1', 'rt-depot:Gi0/0/0']],
  vlinks: [['core2', 'rt-boutique', -58]],
  stubs: [{ r: 'core1', label: 'serveurs' }, { r: 'rt-depot', label: '10.6.10.0/24' }],
  pos: { core1: [85, 150], core2: [280, 150], 'rt-boutique': [480, 150], 'rt-depot': [675, 150] },
  areas: [{ label: 'Area 0', x: 12, y: 30, w: 306, h: 240, a: '0' }, { label: 'Area 2', x: 244, y: 46, w: 274, h: 208, a: '2', mid: true, bot: true }, { label: 'Area 3', x: 446, y: 30, w: 302, h: 240, a: '3', end: true }],
  objectives: [
    { t: 'Le virtual link est actif des deux côtés', c: (L, A) => A.vl(L, 'core2') && A.vl(L, 'rt-boutique') },
    { t: 'Il est authentifié en MD5 avec la clé 1, comme le reste de l\'area 0', c: (L, A) => A.vl(L, 'core2') && L.c.I.o2.vl.filter(v => v.up).every(v => v.cred.keys?.[1] === 'md5|Aurora-Dorsale') && all(['core1', 'core2'], r => A.oif(L, r, 'Gi0/0/0')?.auth === 'md5') && A.nbr(L, 'core1', 'core2') === 'FULL' },
    { t: 'rt-depot, toujours en area 3, apprend les serveurs en O IA', c: (L, A) => A.oif(L, 'rt-depot', 'Gi0/0/0')?.area === '3' && isO(L, A, 'rt-depot', '10.1.20.0/24', 'O IA') },
    { t: 'core1 connaît le réseau du dépôt en O IA', c: (L, A) => isO(L, A, 'core1', '10.6.10.0/24', 'O IA') || isO(L, A, 'core1', '10.6.0.0/16', 'O IA') },
    { t: 'Les serveurs et le dépôt se joignent, sans route statique ; les router-ID n\'ont pas changé', c: (L, A) => A.noStatic(L) && A.ping(L, 'core1', '10.6.10.1', '10.1.20.1') && A.rid(L, 'rt-boutique') === '10.255.0.33' && A.rid(L, 'rt-depot') === '10.255.0.5' },
  ],
  hints: [
    'Le dépôt a bien un voisin : la boutique. Mais <code>show ip route ospf</code> y est presque vide. Remonte d\'un cran : <code>show ip ospf virtual-links</code> sur core2 et sur rt-boutique.',
    'Un virtual link se tend entre deux <b>router-ID</b>. Compare celui que vise core2 à celui qu\'affiche <code>show ip ospf</code> sur rt-boutique. Le journal de core2 en parle aussi.',
    'Les deux bouts se visent, et il reste coupé ? Un virtual link appartient à l\'<b>area 0</b> : il hérite de son authentification. <code>debug ip ospf adj</code> sur rt-boutique le dit, sur l\'interface OSPF_VL0. Et une fois le pont monté, si core1 ignore encore le dépôt, regarde les <code>range</code> de rt-boutique.',
    'core2 : <code>no area 2 virtual-link 10.255.0.3</code>, puis <code>area 2 virtual-link 10.255.0.33 message-digest-key 1 md5 Aurora-Dorsale</code>. rt-boutique : <code>area 0 authentication message-digest</code>, la même clé sur <code>area 2 virtual-link 10.255.0.12</code>, et <code>no area 3 range 10.6.0.0 255.255.0.0</code>.',
  ],
  solution: {
    core2: 'enable\nshow ip ospf virtual-links\nshow ip ospf neighbor\nconfigure terminal\nrouter ospf 1\n no area 2 virtual-link 10.255.0.3\n area 2 virtual-link 10.255.0.33 message-digest-key 1 md5 Aurora-Dorsale\nend',
    'rt-boutique': 'enable\ndebug ip ospf adj\nundebug all\nconfigure terminal\nrouter ospf 1\n area 0 authentication message-digest\n area 2 virtual-link 10.255.0.12 message-digest-key 1 md5 Aurora-Dorsale\n no area 3 range 10.6.0.0 255.255.0.0\nend\nshow ip ospf virtual-links',
    core1: 'enable\nshow ip route ospf\nping 10.6.10.1 source 10.1.20.1',
  },
  solOrder: ['core2', 'rt-boutique', 'core1'],
},
// ================================================================== 5
{
  id: 'enaospf-5', n: 5, title: 'Le bon réseau, le mauvais chemin', level: 'Avancé', mins: 35,
  brief: `<p>Tout répond, et pourtant deux factures et une lenteur disent que quelque chose cloche.</p>
<ul><li>Les vidéos envoyées des <b>serveurs</b> (derrière core2) vers le <b>stade</b> rament : 50 Mb/s, le débit du <b>pont radio</b> de secours. Le chemin par core1 est en 10 Gb/s puis 1 Gb/s. Dans l'autre sens, tout va bien.</li>
<li>Le <b>partenaire</b> (<code>172.16.50.0/24</code>) facture la <b>ligne de secours</b> de rt-siege à la minute. Elle est utilisée en permanence, alors que la ligne principale de core2 est en service.</li></ul>
<p>Contraintes : le pont radio et la ligne de secours restent <b>prêts à servir</b>. On ne touche pas aux <code>bandwidth</code> ni aux coûts : ils sont justes.</p>`,
  routers: {
    core1: { ifs: { Lo0: lo(11), 'Te0/0/0': { ip: '10.0.1.1/30', desc: 'vers core2, lien A' }, 'Te0/0/1': { ip: '10.0.2.1/30', desc: 'vers core2, lien B' }, 'Gi0/0/2': { ip: '10.0.112.1/30', desc: 'fibre vers rt-stade' }, 'Te0/0/3': { ip: '10.0.11.1/30', desc: 'vers rt-siege' } }, cfg: ospf('10.255.0.11', ['10.255.0.11 0.0.0.0 area 0'], ' auto-cost reference-bandwidth 100000') + on(['Te0/0/0', 'Te0/0/1', 'Te0/0/3'], 'ip ospf network point-to-point', 'ip ospf 1 area 0') + on('Gi0/0/2', 'ip ospf network point-to-point', 'ip ospf 1 area 1') },
    core2: { statics: 1, ifs: { Lo0: lo(12), 'Te0/0/0': { ip: '10.0.1.2/30', desc: 'vers core1, lien A' }, 'Te0/0/1': { ip: '10.0.2.2/30', desc: 'vers core1, lien B' }, 'Gi0/0/2': { ip: '10.0.122.1/30', bw: 50000, desc: 'pont radio vers rt-stade' }, 'Gi0/0/3': { ip: '10.1.20.1/24', up: true, desc: 'serveurs' }, 'Gi0/0/4': { ip: '192.0.2.6/30', up: true, desc: 'partenaire, ligne principale' } }, cfg: 'ip route 172.16.50.0 255.255.255.0 192.0.2.5\n' + ospf('10.255.0.12', ['10.255.0.12 0.0.0.0 area 0', '10.1.20.0 0.0.0.255 area 0'], ' auto-cost reference-bandwidth 100000\n passive-interface Gi0/0/3\n redistribute static subnets metric 10') + on(['Te0/0/0', 'Te0/0/1'], 'ip ospf network point-to-point', 'ip ospf 1 area 0') + on('Gi0/0/2', 'ip ospf network point-to-point', 'ip ospf 1 area 1') },
    'rt-stade': { ifs: { Lo0: lo(2), 'Gi0/0/0': { ip: '10.0.112.2/30', desc: 'fibre vers core1' }, 'Gi0/0/1': { ip: '10.0.122.2/30', bw: 50000, desc: 'pont radio vers core2' }, 'Gi0/0/2': { ip: '10.2.10.1/24', up: true, desc: 'LAN stade' } }, cfg: ospf('10.255.0.2', ['10.0.0.0 0.255.255.255 area 1'], ' auto-cost reference-bandwidth 100000\n passive-interface Gi0/0/2') + p2p('Gi0/0/0', 'Gi0/0/1') },
    'rt-siege': { statics: 1, ifs: { Lo0: lo(1), 'Te0/0/0': { ip: '10.0.11.2/30', desc: 'vers core1' }, 'Gi0/0/4': { ip: '198.51.100.6/30', up: true, desc: 'partenaire, ligne de secours' } }, cfg: 'ip route 172.16.50.0 255.255.255.0 198.51.100.5\n' + ospf('10.255.0.1', ['10.0.0.0 0.255.255.255 area 0'], ' auto-cost reference-bandwidth 100000\n redistribute static subnets metric 500 metric-type 1') + p2p('Te0/0/0') },
  },
  world: [{ net: '172.16.50.0/24', via: 'core2:Gi0/0/4' }, { net: '172.16.50.0/24', via: 'rt-siege:Gi0/0/4' }],
  links: [['core1:Te0/0/0', 'core2:Te0/0/0', 'lien A · 10 Gb/s', -12], ['core1:Te0/0/1', 'core2:Te0/0/1', 'lien B · 10 Gb/s', 12], ['core1:Gi0/0/2', 'rt-stade:Gi0/0/0', 'fibre 1 Gb/s'], ['core2:Gi0/0/2', 'rt-stade:Gi0/0/1', 'radio 50 Mb/s'], ['rt-siege:Te0/0/0', 'core1:Te0/0/3', '10 Gb/s']],
  stubs: [{ r: 'core2', label: 'serveurs', up: true }],
  pos: { 'rt-siege': [75, 82], core1: [250, 82], core2: [640, 82], 'rt-stade': [445, 232] },
  areas: [{ label: 'Area 0', x: 12, y: 4, w: 736, h: 152, a: '0' }, { label: 'Area 1', x: 212, y: 58, w: 470, h: 236, a: '1', bot: true }],
  objectives: [
    { t: 'core2 atteint le LAN du stade par core1, et non plus par le pont radio', c: (L, A) => isO(L, A, 'core2', '10.2.10.0/24') && A.via(L, 'core2', '10.2.10.0/24').join() === 'core1' },
    { t: 'Le pont radio reste prêt : voisins FULL en area 1, débit déclaré et coût inchangés', c: (L, A) => A.via(L, 'core2', '10.2.10.0/24').join() === 'core1' && all([['core2', 'Gi0/0/2'], ['rt-stade', 'Gi0/0/1']], ([r, i]) => { const x = A.oif(L, r, i); return !!x && x.area === '1' && x.cost === 2000 && x.nb.some(n => n.st === 'FULL'); }) },
    { t: 'Le stade et core1 envoient le trafic du partenaire vers la sortie de core2', c: (L, A) => all(['rt-stade', 'core1'], r => { const e = A.route(L, r, '172.16.50.0/24'); return !!e && /^O E/.test(e.code) && e.via === A.ip2n('10.255.0.12'); }) },
    { t: 'La ligne de secours est toujours annoncée par rt-siege, sans être choisie', c: (L, A) => A.t5(L, '172.16.50.0/24').sort().join() === 'core2,rt-siege' && A.route(L, 'core1', '172.16.50.0/24')?.via === A.ip2n('10.255.0.12') },
    { t: 'Aller et retour entre serveurs et stade passent par core1, sans route statique ajoutée', c: (L, A) => A.noStatic(L) && A.path(L, 'core2', '10.2.10.1').join() === 'core1,rt-stade' && A.path(L, 'rt-stade', '10.1.20.1').join() === 'core1,core2' && A.nbr(L, 'core1', 'core2') === 'FULL' },
  ],
  hints: [
    'Lis le type des routes, pas seulement leur coût. Sur core2 : <code>show ip route 10.2.10.0</code>. Sur core1 et rt-stade : <code>show ip route 172.16.50.0</code>.',
    'core2 a un pied dans l\'area 1 par la radio : pour lui, le stade est <b>intra-area</b>, à 2100. Le chemin par core1 passe par l\'area 0, donc <b>inter-area</b>. Le coût n\'est même pas comparé. Il manque à core2 un bon chemin <i>dans l\'area 1</i>.',
    'Deux liens identiques relient les cœurs. Rien n\'oblige à les laisser tous les deux dans l\'area 0. Pour le partenaire : <code>show ip ospf database external</code> montre deux LSA 5, de deux <b>types</b> différents.',
    'Sur core1 et core2, <code>interface te0/0/1</code>, <code>ip ospf 1 area 1</code>. Sur rt-siege : <code>redistribute static subnets metric 500 metric-type 2</code>, ou à l\'inverse passe core2 en type 1.',
  ],
  solution: {
    core2: 'enable\nshow ip route 10.2.10.0\nconfigure terminal\ninterface te0/0/1\n ip ospf 1 area 1\nend',
    core1: 'enable\nshow ip route 172.16.50.0\nshow ip ospf database external\nconfigure terminal\ninterface te0/0/1\n ip ospf 1 area 1\nend',
    'rt-siege': 'enable\nconfigure terminal\nrouter ospf 1\n redistribute static subnets metric 500 metric-type 2\nend',
    'rt-stade': 'enable\nshow ip route 172.16.50.0\ntraceroute 10.1.20.1',
  },
  solOrder: ['core2', 'core1', 'rt-siege', 'rt-stade'],
},
// ================================================================== 6
{
  id: 'enaospf-6', n: 6, title: 'IPv6 passe, IPv4 non', level: 'Avancé', mins: 35, show: ['a4', 'a6'],
  brief: `<p>Karim veut un seul protocole pour les deux versions d'IP. Ce week-end, <b>OSPFv2 a disparu</b> des quatre routeurs : <b>OSPFv3</b> transporte maintenant IPv4 et IPv6, chacun dans sa famille d'adresses.</p>
<p>Dimanche soir, Quentin constate : « <b>IPv6 marche partout où il existe</b>. En IPv4, je ne joins plus aucun site depuis les serveurs. »</p>
<ul><li>Plan d'areas, identique dans les deux familles : billetterie en <b>area 0</b>, stade en <b>area 1</b>, boutique en <b>area 2</b>.</li>
<li>La <b>billetterie</b> n'a pas encore de plan d'adressage IPv6 : elle n'est raccordée qu'en IPv4. C'est voulu.</li>
<li>Pas de retour à <code>router ospf</code>. Les LAN des sites restent annoncés mais <b>passifs</b>.</li></ul>
<p>LAN IPv4 : stade <code>10.2.10.0/24</code>, boutique <code>10.3.10.0/24</code>, billetterie <code>10.5.10.0/24</code>.</p>`,
  routers: {
    core1: { ifs: { Lo0: lo(11), 'Gi0/0/0': { ip: '10.0.114.1/30', v6en: true, desc: 'vers rt-billet' }, 'Gi0/0/1': { ip: '10.0.112.1/30', v6: '2001:db8:a0:ff02::1/64', ll: 'fe80::11', desc: 'vers rt-stade' }, 'Gi0/0/2': { ip: '10.0.113.1/30', v6: '2001:db8:a0:ff03::1/64', ll: 'fe80::11', desc: 'vers rt-boutique' }, 'Gi0/0/3': { ip: '10.1.20.1/24', v6: '2001:db8:a0:20::1/64', up: true, desc: 'serveurs' } }, cfg: v3('10.255.0.11', '  passive-interface Gi0/0/3', '  passive-interface Gi0/0/3') + on('Gi0/0/0', 'ospfv3 network point-to-point', 'ospfv3 1 ipv4 area 0') + on('Gi0/0/1', 'ospfv3 network point-to-point', 'ospfv3 1 ipv4 area 1', 'ospfv3 1 ipv6 area 1') + on('Gi0/0/2', 'ospfv3 network point-to-point', 'ospfv3 1 ipv4 area 2', 'ospfv3 1 ipv6 area 2') + on('Gi0/0/3', 'ospfv3 1 ipv4 area 0', 'ospfv3 1 ipv6 area 0') },
    'rt-stade': { ifs: { Lo0: lo(2), 'Gi0/0/0': { ip: '10.0.112.2/30', v6: '2001:db8:a0:ff02::2/64', ll: 'fe80::2', desc: 'vers core1' }, 'Gi0/0/2': { ip: '10.2.10.1/24', v6: '2001:db8:a0:4000::1/64', up: true, desc: 'LAN stade' } }, cfg: v3('10.255.0.2', '  passive-interface Gi0/0/2', '  passive-interface Gi0/0/2') + on('Gi0/0/0', 'ospfv3 network point-to-point', 'ospfv3 1 ipv4 area 0', 'ospfv3 1 ipv6 area 1') + on('Gi0/0/2', 'ospfv3 1 ipv4 area 1', 'ospfv3 1 ipv6 area 1') },
    'rt-boutique': { ifs: { Lo0: lo(3), 'Gi0/0/0': { ip: '10.0.113.2/30', v6: '2001:db8:a0:ff03::2/64', ll: 'fe80::3', desc: 'vers core1' }, 'Gi0/0/2': { ip: '10.3.10.1/24', v6: '2001:db8:a0:5000::1/64', up: true, desc: 'LAN boutique' } }, cfg: v3('10.255.0.3', '  passive-interface default', '  passive-interface default\n  no passive-interface Gi0/0/0') + on('Gi0/0/0', 'ospfv3 network point-to-point', 'ospfv3 1 ipv4 area 2', 'ospfv3 1 ipv6 area 2') + on('Gi0/0/2', 'ospfv3 1 ipv4 area 2', 'ospfv3 1 ipv6 area 2') },
    'rt-billet': { ifs: { Lo0: lo(4), 'Gi0/0/0': { ip: '10.0.114.2/30', desc: 'vers core1' }, 'Gi0/0/2': { ip: '10.5.10.1/24', v6en: true, up: true, desc: 'LAN billetterie' } }, cfg: v3('10.255.0.4', '  passive-interface Gi0/0/2', null) + on('Gi0/0/0', 'ospfv3 network point-to-point') + on('Gi0/0/2', 'ospfv3 1 ipv4 area 0') },
  },
  links: [['core1:Gi0/0/1', 'rt-stade:Gi0/0/0'], ['core1:Gi0/0/2', 'rt-boutique:Gi0/0/0'], ['core1:Gi0/0/0', 'rt-billet:Gi0/0/0']],
  stubs: [{ r: 'core1', label: 'serveurs', up: true }],
  pos: { core1: [370, 145], 'rt-stade': [95, 145], 'rt-billet': [650, 220], 'rt-boutique': [650, 58] },
  areas: [{ label: 'Area 1', x: 12, y: 60, w: 400, h: 176, a: '1', bot: true }, { label: 'Area 0', x: 322, y: 124, w: 426, h: 172, a: '0', bot: true, mid: true }, { label: 'Area 2', x: 322, y: 4, w: 426, h: 162, a: '2', end: true }],
  objectives: [
    { t: 'rt-billet : voisin FULL de core1 dans la famille IPv4, area 0', c: (L, A) => A.nbr(L, 'core1', 'rt-billet', 'a4') === 'FULL' && A.oif(L, 'rt-billet', 'Gi0/0/0', 'a4')?.area === '0' },
    { t: 'rt-stade : FULL dans les deux familles, area 1 partout', c: (L, A) => all(['a4', 'a6'], id => A.nbr(L, 'core1', 'rt-stade', id) === 'FULL' && A.oif(L, 'rt-stade', 'Gi0/0/0', id)?.area === '1') },
    { t: 'rt-boutique : FULL dans les deux familles, son LAN toujours passif', c: (L, A) => all(['a4', 'a6'], id => A.nbr(L, 'core1', 'rt-boutique', id) === 'FULL' && !!A.oif(L, 'rt-boutique', 'Gi0/0/2', id)?.passive) },
    { t: 'core1 apprend les trois LAN IPv4 par OSPFv3', c: (L, A) => all(['10.2.10.0/24', '10.3.10.0/24', '10.5.10.0/24'], p => A.route(L, 'core1', p)?.src === 'a4') },
    { t: 'Les trois sites joignent les serveurs en IPv4 ; le stade et la boutique se joignent aussi en IPv6', c: (L, A) => all([['rt-stade', '10.2.10.1'], ['rt-boutique', '10.3.10.1'], ['rt-billet', '10.5.10.1']], ([r, s]) => A.ping(L, r, '10.1.20.1', s)) && A.ping(L, 'rt-stade', '2001:db8:a0:5000::1', '2001:db8:a0:4000::1') },
    { t: 'Aucun processus OSPFv2, aucune route statique', c: (L, A) => A.nbr(L, 'core1', 'rt-billet', 'a4') === 'FULL' && A.noStatic(L) && all(Object.keys(L.R), r => !A.R(L, r).ospf) },
  ],
  hints: [
    '<code>show ospfv3 neighbor</code> sur core1 affiche un tableau par famille. Compare les deux : ce sont deux protocoles séparés, avec leurs propres voisins, areas et interfaces passives.',
    'Le journal de core1 (<code>show logging</code>) dénonce une area, avec la famille dans le message. Pour la boutique, <code>show ospfv3 ipv4 interface g0/0/0</code> sur le site dit pourquoi il se tait.',
    'Billetterie : <code>show ospfv3 interface brief</code> ne liste pas Gi0/0/0. Essaie d\'y activer la famille IPv4 et lis bien la réponse : sur quoi roulent les paquets d\'OSPFv3, même quand ils portent de l\'IPv4 ?',
    'rt-billet, sous Gi0/0/0 : <code>ipv6 enable</code>, puis <code>ospfv3 1 ipv4 area 0</code>. rt-stade, sous Gi0/0/0 : <code>ospfv3 1 ipv4 area 1</code>. rt-boutique : <code>router ospfv3 1</code>, <code>address-family ipv4 unicast</code>, <code>no passive-interface g0/0/0</code>.',
  ],
  solution: {
    core1: 'enable\nshow ospfv3 neighbor\nshow logging\nshow ospfv3 interface brief',
    'rt-billet': 'enable\nshow ospfv3 interface brief\nconfigure terminal\ninterface g0/0/0\n ipv6 enable\n ospfv3 1 ipv4 area 0\nend',
    'rt-stade': 'enable\nconfigure terminal\ninterface g0/0/0\n ospfv3 1 ipv4 area 1\nend\nshow ospfv3 ipv4 neighbor',
    'rt-boutique': 'enable\nshow ospfv3 ipv4 interface g0/0/0\nconfigure terminal\nrouter ospfv3 1\n address-family ipv4 unicast\n  no passive-interface g0/0/0\nend\nshow ip route ospfv3',
  },
  solOrder: ['core1', 'rt-billet', 'rt-stade', 'rt-boutique'],
},
// ================================================================== 7
{
  id: 'enaospf-7', n: 7, title: 'Le silence en 128 bits', level: 'Avancé', mins: 35, show: ['a6'],
  brief: `<p>Le nouveau service de contrôle d'accès du stade est en <b>IPv6 seul</b>. Répétition générale mardi, 18 h, et la recette échoue :</p>
<ul><li>Depuis les <b>tribunes</b> du stade (<code>2001:db8:a0:4000::1</code>) : rien, même pas les serveurs.</li>
<li>Depuis la <b>boutique</b> (<code>2001:db8:a0:5000::1</code>) : les serveurs (<code>2001:db8:a0:20::1</code>) ne répondent pas.</li></ul>
<p>Le plan : la dorsale core1 – core2 est <b>authentifiée</b> (key chain <code>DORSALE6</code>, clé <b>5</b>, <b>hmac-sha-256</b>) ; l'area 1 est <b>stub</b> ; la boutique est annoncée au reste d'Aurora par <b>un seul préfixe</b>, <code>2001:db8:a0:5000::/52</code>.</p>
<p>Plusieurs pannes en série : une réparation peut n'avoir aucun effet visible tant que la suivante n'est pas faite.</p>`,
  routers: {
    core1: { ifs: { Lo0: lo(11), 'Gi0/0/0': { v6: '2001:db8:a0:ff01::1/64', ll: 'fe80::11', desc: 'dorsale vers core2' }, 'Gi0/0/1': { v6: '2001:db8:a0:ff02::1/64', ll: 'fe80::11', desc: 'vers rt-stade' }, 'Gi0/0/3': { v6: '2001:db8:a0:20::1/64', up: true, desc: 'serveurs' } }, cfg: chain('DORSALE6', 5, 'Tribune-Nord-26', 'hmac-sha-256') + v3('10.255.0.11', null, '  passive-interface Gi0/0/3\n  area 1 stub') + on('Gi0/0/0', 'ospfv3 network point-to-point', 'ospfv3 1 ipv6 area 0', 'ospfv3 authentication key-chain DORSALE6') + on('Gi0/0/1', 'ospfv3 network point-to-point', 'ospfv3 1 ipv6 area 1') + on('Gi0/0/3', 'ospfv3 1 ipv6 area 0') },
    core2: { ifs: { Lo0: lo(12), 'Gi0/0/0': { v6: '2001:db8:a0:ff01::2/64', ll: 'fe80::12', desc: 'dorsale vers core1' }, 'Gi0/0/1': { v6: '2001:db8:a0:ff03::1/64', ll: 'fe80::12', desc: 'vers rt-boutique' } }, cfg: chain('DORSALE6', 5, 'Tribune-Nord-26', '') + v3('10.255.0.12', null, '  area 2 range 2001:db8:a0:5000::/52 not-advertise') + on('Gi0/0/0', 'ospfv3 network point-to-point', 'ospfv3 1 ipv6 area 0', 'ospfv3 authentication key-chain DORSALE6') + on('Gi0/0/1', 'ospfv3 network point-to-point', 'ospfv3 1 ipv6 area 2') },
    'rt-stade': { ifs: { Lo0: lo(2), 'Gi0/0/0': { v6: '2001:db8:a0:ff02::2/64', ll: 'fe80::2', desc: 'vers core1' }, 'Gi0/0/2': { v6: '2001:db8:a0:4000::1/64', up: true, desc: 'tribunes' } }, cfg: v3('10.255.0.2', '  area 1 stub', '  passive-interface Gi0/0/2') + on('Gi0/0/0', 'ospfv3 network point-to-point', 'ospfv3 1 ipv6 area 1') + on('Gi0/0/2', 'ospfv3 1 ipv6 area 1') },
    'rt-boutique': { ifs: { Lo0: lo(3), 'Gi0/0/0': { v6: '2001:db8:a0:ff03::2/64', ll: 'fe80::3', desc: 'vers core2' }, 'Gi0/0/2': { v6: '2001:db8:a0:5000::1/64', up: true, desc: 'caisses' }, 'Gi0/0/3': { v6: '2001:db8:a0:5001::1/64', up: true, desc: 'stock' } }, cfg: v3('10.255.0.3', null, '  passive-interface Gi0/0/2\n  passive-interface Gi0/0/3') + on('Gi0/0/0', 'ospfv3 network point-to-point', 'ospfv3 1 ipv6 area 2') + on(['Gi0/0/2', 'Gi0/0/3'], 'ospfv3 1 ipv6 area 2') },
  },
  links: [['core1:Gi0/0/0', 'core2:Gi0/0/0', '…:ff01::/64'], ['core1:Gi0/0/1', 'rt-stade:Gi0/0/0', '…:ff02::/64'], ['core2:Gi0/0/1', 'rt-boutique:Gi0/0/0', '…:ff03::/64']],
  stubs: [{ r: 'core1', label: 'serveurs …:20::/64', up: true }, { r: 'rt-stade', label: '…:4000::/64' }, { r: 'rt-boutique', label: '…:5000::/52' }],
  pos: { 'rt-stade': [90, 150], core1: [285, 150], core2: [475, 150], 'rt-boutique': [670, 150] },
  areas: [{ label: 'Area 1 · stub', x: 12, y: 40, w: 306, h: 222, a: '1' }, { label: 'Area 0', x: 236, y: 56, w: 288, h: 190, a: '0', mid: true, bot: true }, { label: 'Area 2', x: 442, y: 40, w: 306, h: 222, a: '2', end: true }],
  objectives: [
    { t: 'Dorsale : core1 et core2 FULL, authentifiés en HMAC-SHA-256 avec la clé 5', c: (L, A) => A.nbr(L, 'core1', 'core2', 'a6') === 'FULL' && all(['core1', 'core2'], r => { const x = A.oif(L, r, 'Gi0/0/0', 'a6'); return x?.auth === 'kc' && x.cred.keys[5] === 'hmac-sha-256|Tribune-Nord-26'; }) },
    { t: 'rt-stade : FULL avec core1, area 1 toujours stub des deux côtés', c: (L, A) => A.nbr(L, 'core1', 'rt-stade', 'a6') === 'FULL' && all(['core1', 'rt-stade'], r => A.areaType(L, r, '1', 'a6') === 'stub') },
    { t: 'rt-stade reçoit une route par défaut IPv6 de core1', c: (L, A) => isO(L, A, 'rt-stade', '::/0', 'O IA') && A.via(L, 'rt-stade', '::/0').join() === 'core1' },
    { t: 'L\'area 0 ne voit la boutique qu\'à travers 2001:db8:a0:5000::/52, annoncé par core2', c: (L, A) => A.lsa3(L, '0', '2001:db8:a0:5000::/52', 'a6').join() === 'core2' && !A.lsa3(L, '0', '2001:db8:a0:5000::/64', 'a6').length && isO(L, A, 'core1', '2001:db8:a0:5000::/52', 'O IA') },
    { t: 'Les tribunes joignent les serveurs et les caisses, sans route statique', c: (L, A) => A.noStatic(L) && A.ping(L, 'rt-stade', '2001:db8:a0:20::1', '2001:db8:a0:4000::1') && A.ping(L, 'rt-stade', '2001:db8:a0:5000::1', '2001:db8:a0:4000::1') },
  ],
  hints: [
    'Trois liens, trois contrôles : <code>show ospfv3 neighbor</code> sur core1 et core2. Deux voisinages manquent. Lis d\'abord <code>show logging</code> sur core2.',
    'Pour rt-stade : <code>debug ospfv3 hello</code> donne le motif du refus. Puis <code>show run | section router ospfv3</code> : la bonne commande est-elle dans la bonne famille d\'adresses ?',
    'Voisinages revenus, et core1 ignore toujours la boutique ? Compare <code>show ospfv3 database inter-area</code> et <code>show ospfv3</code> sur core2, à la ligne « Area ranges ».',
    'core2 : dans la clé 5 de <code>DORSALE6</code>, <code>cryptographic-algorithm hmac-sha-256</code> ; dans <code>address-family ipv6 unicast</code>, <code>area 2 range 2001:db8:a0:5000::/52</code> sans <code>not-advertise</code>. rt-stade : <code>area 1 stub</code> dans <code>address-family ipv6 unicast</code>.',
  ],
  solution: {
    core2: 'enable\nshow ospfv3 neighbor\nshow logging\nconfigure terminal\nkey chain DORSALE6\n key 5\n  cryptographic-algorithm hmac-sha-256\n  exit\n exit\nrouter ospfv3 1\n address-family ipv6 unicast\n  area 2 range 2001:db8:a0:5000::/52\nend\nshow ospfv3 database inter-area',
    'rt-stade': 'enable\ndebug ospfv3 hello\nundebug all\nshow run | section router ospfv3\nconfigure terminal\nrouter ospfv3 1\n address-family ipv6 unicast\n  area 1 stub\nend\nshow ipv6 route ospf',
    core1: 'enable\nshow ospfv3 interface g0/0/0\nshow ipv6 route ospf',
  },
  solOrder: ['core2', 'rt-stade', 'core1'],
},
// ================================================================== 8
{
  id: 'enaospf-8', n: 8, title: 'Coup d\'envoi à 21 heures', level: 'Avancé', mins: 45, show: ['o2', 'a6'],
  brief: `<p>Soir de finale. À 19 h 10, un rollback automatique a remis une vieille configuration sur une partie des routeurs. Cinq équipes t'écrivent en même temps :</p>
<ul><li><b>Serveurs</b> (core1) : « On ne voit plus core2, ni rien de ce qu'il y a derrière. »</li>
<li><b>Stade</b> : « Pas d'Internet (<code>203.0.113.80</code>) pour la presse. »</li>
<li><b>Billetterie en ligne</b> : « Le réseau du prestataire de contrôle d'accès, <code>172.20.8.0/24</code>, branché au stade, a disparu. »</li>
<li><b>Dépôt</b> (area 3) : « Coupés, comme la boutique… sauf qu'elle, c'est revenu au bout d'un moment la dernière fois. »</li>
<li><b>Contrôle d'accès</b> : « Les portiques des tribunes sont en IPv6 (<code>2001:db8:a0:4000::1</code>). Les serveurs <code>2001:db8:a0:20::1</code> ne répondent pas. »</li></ul>
<p>Le plan reste celui du cours : area 1 en <b>NSSA</b>, area 3 rattachée par un <b>virtual link</b> à travers l'area 2, dorsale signée en <b>HMAC-SHA-256</b> (key chain <code>DORSALE</code>, clé 7, celle de core1 fait foi). IPv4 en OSPFv2, IPv6 en OSPFv3. Aucune route statique ajoutée.</p>`,
  routers: {
    core1: { statics: 1, ifs: { Lo0: lo(11), 'Gi0/0/0': { ip: '10.0.1.1/30', desc: 'dorsale vers core2' }, 'Gi0/0/1': { ip: '10.0.112.1/30', v6: '2001:db8:a0:ff02::1/64', ll: 'fe80::11', desc: 'vers rt-stade' }, 'Gi0/0/3': { ip: '10.1.20.1/24', v6: '2001:db8:a0:20::1/64', up: true, desc: 'serveurs' }, 'Gi0/0/4': { ip: '192.0.2.2/30', up: true, desc: 'Internet' } }, cfg: chain('DORSALE', 7, 'Finale-21h', 'hmac-sha-256') + 'ip route 0.0.0.0 0.0.0.0 192.0.2.1\n' + ospf('10.255.0.11', ['10.0.1.0 0.0.0.3 area 0', '10.1.20.0 0.0.0.255 area 0', '10.255.0.11 0.0.0.0 area 0', '10.0.112.0 0.0.0.3 area 1'], ' passive-interface Gi0/0/3\n area 1 nssa\n default-information originate') + on('Gi0/0/0', 'ip ospf network point-to-point', 'ip ospf authentication key-chain DORSALE') + p2p('Gi0/0/1') + v3('10.255.0.11', null, '  passive-interface Gi0/0/3') + on('Gi0/0/1', 'ospfv3 network point-to-point', 'ospfv3 1 ipv6 area 1') + on('Gi0/0/3', 'ospfv3 1 ipv6 area 0') },
    core2: { ifs: { Lo0: lo(12), 'Gi0/0/0': { ip: '10.0.1.2/30', desc: 'dorsale vers core1' }, 'Gi0/0/1': { ip: '10.0.123.1/30', desc: 'vers rt-boutique' } }, cfg: chain('DORSALE', 7, 'Finale-21h', 'hmac-sha-1') + ospf('10.255.0.12', ['10.0.1.0 0.0.0.3 area 0', '10.255.0.12 0.0.0.0 area 0', '10.0.123.0 0.0.0.3 area 2'], ' area 2 virtual-link 10.255.0.3') + on('Gi0/0/0', 'ip ospf network point-to-point', 'ip ospf authentication key-chain DORSALE') + p2p('Gi0/0/1') },
    'rt-stade': { statics: 1, ifs: { Lo0: lo(2), 'Gi0/0/0': { ip: '10.0.112.2/30', v6: '2001:db8:a0:ff02::2/64', ll: 'fe80::2', desc: 'vers core1' }, 'Gi0/0/2': { ip: '10.2.10.1/24', v6: '2001:db8:a0:4000::1/64', up: true, desc: 'tribunes et presse' }, 'Gi0/0/4': { ip: '198.51.100.2/30', up: true, desc: 'prestataire controle d\'acces' } }, cfg: 'ip route 172.20.8.0 255.255.255.0 198.51.100.1\n' + ospf('10.255.0.2', ['10.0.0.0 0.255.255.255 area 1'], ' passive-interface Gi0/0/2\n area 1 nssa\n redistribute static') + p2p('Gi0/0/0') + v3('10.255.0.2', null, '  passive-interface Gi0/0/2') + on('Gi0/0/0', 'ospfv3 network point-to-point', 'ospfv3 1 ipv6 area 1', 'ospfv3 1 ipv6 hello-interval 5') + on('Gi0/0/2', 'ospfv3 1 ipv6 area 1') },
    'rt-boutique': { ifs: { Lo0: lo(3), 'Gi0/0/0': { ip: '10.0.123.2/30', desc: 'vers core2' }, 'Gi0/0/1': { ip: '10.0.135.1/30', desc: 'vers rt-depot' }, 'Gi0/0/2': { ip: '10.3.10.1/24', up: true, desc: 'LAN boutique' } }, cfg: ospf('10.255.0.3', ['10.0.123.0 0.0.0.3 area 2', '10.3.10.0 0.0.0.255 area 2', '10.255.0.3 0.0.0.0 area 2', '10.0.135.0 0.0.0.3 area 3'], ' passive-interface Gi0/0/2\n area 2 virtual-link 10.0.123.1') + p2p('Gi0/0/0', 'Gi0/0/1') },
    'rt-depot': { ifs: { Lo0: lo(5), 'Gi0/0/0': { ip: '10.0.135.2/30', desc: 'vers rt-boutique' }, 'Gi0/0/2': { ip: '10.6.10.1/24', up: true, desc: 'LAN depot' } }, cfg: ospf('10.255.0.5', ['10.0.0.0 0.255.255.255 area 3'], ' passive-interface Gi0/0/2') + p2p('Gi0/0/0') },
  },
  world: [{ net: '203.0.113.0/24', via: 'core1:Gi0/0/4' }, { net: '172.20.8.0/24', via: 'rt-stade:Gi0/0/4' }],
  links: [['core1:Gi0/0/0', 'core2:Gi0/0/0', '10.0.1.0/30'], ['core1:Gi0/0/1', 'rt-stade:Gi0/0/0', '10.0.112.0/30'], ['core2:Gi0/0/1', 'rt-boutique:Gi0/0/0', '10.0.123.0/30'], ['rt-boutique:Gi0/0/1', 'rt-depot:Gi0/0/0', '10.0.135.0/30']],
  vlinks: [['core2', 'rt-boutique', -52]],
  stubs: [{ r: 'core1', label: 'serveurs · Internet' }, { r: 'rt-stade', label: 'prestataire' }],
  pos: { 'rt-stade': [70, 150], core1: [225, 150], core2: [380, 150], 'rt-boutique': [535, 150], 'rt-depot': [690, 150] },
  areas: [{ label: 'Area 1 · NSSA', x: 8, y: 40, w: 252, h: 222, a: '1' }, { label: 'Area 0', x: 184, y: 56, w: 232, h: 190, a: '0', mid: true }, { label: 'Area 2', x: 346, y: 40, w: 224, h: 222, a: '2', mid: true, bot: true }, { label: 'Area 3', x: 500, y: 56, w: 252, h: 190, a: '3', end: true, bot: true }],
  objectives: [
    { t: 'Dorsale : core1 et core2 FULL, signés en HMAC-SHA-256', c: (L, A) => A.nbr(L, 'core1', 'core2') === 'FULL' && sha(L, A, 'core1', 'Gi0/0/0') && sha(L, A, 'core2', 'Gi0/0/0') },
    { t: 'La presse, au stade, joint Internet ; l\'area 1 est toujours une NSSA', c: (L, A) => A.areaType(L, 'core1', '1') === 'nssa' && A.areaType(L, 'rt-stade', '1') === 'nssa' && isO(L, A, 'rt-stade', '0.0.0.0/0') && A.ping(L, 'rt-stade', '203.0.113.80', '10.2.10.1') },
    { t: 'core2 connaît 172.20.8.0/24 en route externe, et la boutique joint 172.20.8.10', c: (L, A) => isO(L, A, 'core2', '172.20.8.0/24', 'O E2') && A.ping(L, 'rt-boutique', '172.20.8.10', '10.3.10.1') },
    { t: 'Le virtual link est actif, et le dépôt est en area 3', c: (L, A) => A.vl(L, 'core2') && A.vl(L, 'rt-boutique') && A.oif(L, 'rt-depot', 'Gi0/0/0')?.area === '3' },
    { t: 'Le dépôt et les serveurs se joignent', c: (L, A) => A.ping(L, 'rt-depot', '10.1.20.1', '10.6.10.1') && A.ping(L, 'core1', '10.6.10.1', '10.1.20.1') },
    { t: 'IPv6 : rt-stade FULL en OSPFv3, timers par défaut des deux côtés', c: (L, A) => A.nbr(L, 'core1', 'rt-stade', 'a6') === 'FULL' && all([['core1', 'Gi0/0/1'], ['rt-stade', 'Gi0/0/0']], ([r, i]) => { const x = A.oif(L, r, i, 'a6'); return x.hello === 10 && x.dead === 40; }) },
    { t: 'Les portiques joignent les serveurs en IPv6, et aucune route statique n\'a été ajoutée', c: (L, A) => A.noStatic(L) && A.ping(L, 'rt-stade', '2001:db8:a0:20::1', '2001:db8:a0:4000::1') },
  ],
  hints: [
    'Ne saute pas d\'une plainte à l\'autre : voisinages d\'abord. <code>show ip ospf neighbor</code> sur core1 et core2, <code>show ospfv3 neighbor</code> sur core1, <code>show ip ospf virtual-links</code> sur core2. Trois adjacences manquent.',
    'Dorsale : même clé, même texte, et pourtant <code>debug ip ospf adj</code> refuse. <code>show ip ospf interface g0/0/0</code> de chaque côté : lis la ligne « Sending SA » jusqu\'au bout. IPv6 : <code>debug ospfv3 hello</code>, compare R et C.',
    'Virtual link : le journal de core2 et <code>show ip ospf virtual-links</code> sur rt-boutique. Qui vise-t-il ? Est-ce un router-ID ? Au stade, deux routes manquent : la défaut d\'une NSSA se demande, et <code>redistribute static</code> seul affiche un avertissement qu\'on ne lit jamais.',
    'core2 : clé 7 en <code>hmac-sha-256</code>. core1 : <code>area 1 nssa default-information-originate</code>. rt-stade : <code>redistribute static subnets</code> et <code>no ospfv3 1 ipv6 hello-interval</code>. rt-boutique : retire <code>area 2 virtual-link 10.0.123.1</code>, pose <code>area 2 virtual-link 10.255.0.12</code>.',
  ],
  solution: {
    core2: 'enable\nshow ip ospf neighbor\ndebug ip ospf adj\nundebug all\nshow ip ospf interface g0/0/0\nconfigure terminal\nkey chain DORSALE\n key 7\n  cryptographic-algorithm hmac-sha-256\nend\nshow ip ospf virtual-links',
    'rt-boutique': 'enable\nshow ip ospf virtual-links\nconfigure terminal\nrouter ospf 1\n no area 2 virtual-link 10.0.123.1\n area 2 virtual-link 10.255.0.12\nend',
    'rt-stade': 'enable\ndebug ospfv3 hello\nundebug all\nshow ip route ospf\nconfigure terminal\nrouter ospf 1\n redistribute static subnets\ninterface g0/0/0\n no ospfv3 1 ipv6 hello-interval\nend',
    core1: 'enable\nconfigure terminal\nrouter ospf 1\n area 1 nssa default-information-originate\nend\nshow ospfv3 neighbor\nshow ip route ospf\nping 172.20.8.10\nping 10.6.10.1 source 10.1.20.1',
  },
  solOrder: ['core2', 'rt-boutique', 'rt-stade', 'core1'],
},
];
X.LABS = LABS; // référence gardée dans l'espace du cours : G.LABS disparaît après le chargement
G.LABS = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

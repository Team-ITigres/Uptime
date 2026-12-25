/* Uptime — cours CCIE « BGP expert : politiques, multihoming et échelle » : les 8 missions (G.LABS) et les bancs des leçons (G.CBGP.DEMO).
   Réseaux IPv4 et IPv6. Trois pannes (2, 5, 7), trois constructions (1, 3, 4), une optimisation mesurée (6), une section de lab blanc (8).
   Les objectifs lisent l'état calculé par le modèle : sessions, tables, annonces, chemin réel des paquets, comportement si un routeur tombe.
   Toute solution qui respecte le cahier des charges est acceptée ; les contournements interdits par l'énoncé sont refusés. */
(function (G) {
'use strict';
const NS = G.CBGP;
const DC = '203.0.113.0/24', DC6 = '2001:DB8:1::/48';
const off = (...rs) => M => { for (const r of rs) for (const i of Object.values(M.R[r].ifs)) i.shut = true; }; // éteint des routeurs (dans une copie)
const by = (A, L, r, dst, last, src) => { const p = A.path(L, r, dst, src); return p[p.length - 1] === last && A.ping(L, r, dst, src); }; // les paquets arrivent, bien par ce dernier routeur
const sent = (A, L, r, ip, f) => A.adv(L, r, ip, f).map(x => x.p); // préfixes annoncés à un voisin
const same = (l, ok) => l.length === ok.length && ok.every(p => l.includes(p));
const got = (A, L, r, ip, p) => A.paths(L, r, p).some(x => x.from === ip); // route reçue de ce voisin et gardée
const own = (L, r, ip) => (L.R[r].bgp.nb || {})[ip] || {}; // ce qui est écrit sur le voisin lui-même, sans l'héritage
const box = (label, x, y, w, h, cls, o = {}) => ({ label, x, y, w, h, cls, ...o });
const comm = (a, b) => a * 65536 + b;
// Adressage commun : le lien n porte 10.0.n.0/30 et 2001:db8:1:n::/64 ; les loopbacks, 10.255.0.n et 2001:db8:1:ff::n
const lk = (n, h, desc, o = {}) => ({ ip: `10.0.${n}.${h}/30`, ip6: `2001:db8:1:${n}::${h}/64`, ...(desc ? { desc } : {}), ...o });
const lo = n => ({ ip: `10.255.0.${n}/32`, ip6: `2001:db8:1:ff::${n}/128` });
const I1 = h => ({ ip: `192.0.2.${h}/30`, ip6: `2001:db8:f1::${h}/64` }), I2 = h => ({ ip: `198.51.100.${h}/30`, ip6: `2001:db8:f2::${h}/64` });
const DCI = { ip: '203.0.113.1/24', ip6: '2001:db8:1:d::1/64', desc: 'Datacenter' };
const net = (n, x) => ({ ip: `198.18.${n}.1/24`, ip6: `2001:db8:a${x || n}::1/48` });
const igp = (...ifs) => 'router ospf 1\n network 10.0.0.0 0.255.255.255 area 0\n' + ifs.map(i => `interface ${i}\n ospfv3 1 ipv6 area 0\n`).join('');
const bgp = (as, rid, o = '') => `router bgp ${as}\n bgp router-id ${rid}\n no bgp default ipv4-unicast\n${o}`;
const nb = (ip, as, ...o) => ` neighbor ${ip} remote-as ${as}\n` + o.map(x => ` neighbor ${ip} ${x}\n`).join('');
const ses = ns => ns.map(n => nb(`10.255.0.${n}`, 65001, 'update-source lo0') + nb(`2001:db8:1:ff::${n}`, 65001, 'update-source lo0')).join('');
const fam = (f, nets, peers) => ` address-family ipv${f}\n` + nets.map(x => `  network ${x}\n`).join('') + peers.map(([ip, ...o]) => ['activate', ...o].map(x => `  neighbor ${ip} ${x}\n`).join('')).join('') + ' exit-address-family\n';
const L4 = n => `10.255.0.${n}`, L6 = n => `2001:db8:1:ff::${n}`, U6 = n => `2001:DB8:1:FF::${n}`;
const N4 = l => l.map(n => `198.18.${n}.0`), N6 = l => l.map(n => `2001:db8:a${n}::/48`);

const LABS = [
// ==================================================================== 1. construction : templates
{ id: 'ccibgp-1', n: 1, title: 'Des clubs à la chaîne', level: 'Intermédiaire', mins: 30,
  brief: '<p>La Ligue confie à Aurora l\'interconnexion de ses clubs. Le premier, <b>C1</b>, a été branché à la main sur <b>HUB</b> par Sofiane. C2 et C3 attendent, dix-sept autres suivent. « Je veux ajouter un club en <b>quatre lignes</b> », dit Karim.</p><p><b>Cahier des charges</b>, sur HUB seulement (les clubs sont déjà configurés, en lecture seule) :</p><ul><li>C2 (10.0.2.2, 2001:db8:1:2::2, AS 4200000102) et C3 (10.0.3.2, 2001:db8:1:3::2, AS 4200000103) en IPv4 <b>et</b> en IPv6 ; une session par famille, comme pour C1.</li><li>Réglages de session : timers 10 et 30 secondes, mot de passe <code>L1gue2027</code>.</li><li>Politique : on envoie une route par défaut et les communities ; on n\'accepte que les /24 de <b>172.16.0.0/16</b> et les /48 de <b>2001:db8:100::/40</b> ; pas plus de <b>2</b> préfixes par club et par famille. Exception : C3 a trois réseaux IPv4, son plafond IPv4 est de 10.</li><li>Tout ce qui est commun vient de <b>peer templates</b>, C1 compris. Rien de commun n\'est recopié sur un voisin. Aucun <i>peer group</i>.</li><li>Sauvegarde.</li></ul>',
  routers: {
    HUB: { ifs: { 'Gi0/0/0': lk(1, 1, 'Club 1'), 'Gi0/0/1': lk(2, 1, 'Club 2'), 'Gi0/0/2': lk(3, 1, 'Club 3'), Lo0: lo(1), Lo10: DCI }, cfg: 'ip prefix-list CLUBS seq 5 permit 172.16.0.0/16 ge 24 le 24\n' + bgp(65001, '10.255.0.1') + nb('10.0.1.2', 4200000101, 'password L1gue2027', 'timers 10 30') + nb('2001:db8:1:1::2', 4200000101, 'password L1gue2027', 'timers 10 30') + fam(4, [], [['10.0.1.2', 'default-originate', 'send-community', 'prefix-list CLUBS in', 'maximum-prefix 2']]) + fam(6, [], [['2001:db8:1:1::2', 'default-originate', 'send-community']]) },
    ...Object.fromEntries([1, 2, 3].map(n => ['C' + n, { ro: true, ifs: { 'Gi0/0/0': lk(n, 2), Lo1: { ip: `172.16.${n}.1/24`, ip6: `2001:db8:10${n}::1/48` }, ...(n === 3 ? { Lo2: { ip: '172.16.33.1/24' }, Lo3: { ip: '172.16.34.1/24' } } : {}), Lo9: { ip: `10.200.${n}.1/24`, ip6: `2001:db8:bad:${n}::1/64`, desc: 'Interne au club' } }, cfg: bgp(4200000100 + n, `172.16.${n}.1`) + nb(`10.0.${n}.1`, 65001, 'password L1gue2027', 'timers 10 30') + nb(`2001:db8:1:${n}::1`, 65001, 'password L1gue2027', 'timers 10 30') + fam(4, [`172.16.${n}.0 mask 255.255.255.0`, `10.200.${n}.0 mask 255.255.255.0`, ...(n === 3 ? ['172.16.33.0 mask 255.255.255.0', '172.16.34.0 mask 255.255.255.0'] : [])], [[`10.0.${n}.1`]]) + fam(6, [`2001:db8:10${n}::/48`, `2001:db8:bad:${n}::/64`], [[`2001:db8:1:${n}::1`]]) }])),
  },
  links: [['HUB:Gi0/0/0', 'C1:Gi0/0/0'], ['HUB:Gi0/0/1', 'C2:Gi0/0/0'], ['HUB:Gi0/0/2', 'C3:Gi0/0/0']], pos: { HUB: [190, 150], C1: [560, 55], C2: [560, 150], C3: [560, 245] }, side: { HUB: 'l', C1: 'r', C2: 'r', C3: 'r' },
  ases: [box('AS 65001 · Aurora', 40, 50, 230, 200, 'a0'), box('Clubs de la Ligue', 480, 6, 270, 288, 'a1')], tag: { HUB: '.113.0/24', C1: '4200000101', C2: '4200000102', C3: '4200000103' },
  objectives: (() => { const V4 = [1, 2, 3].map(n => `10.0.${n}.2`), V6 = [1, 2, 3].map(n => `2001:DB8:1:${n}::2`), ALL = [...V4, ...V6]; return [
    { t: 'C2 et C3 : quatre sessions Established, une par famille, avec un hold time de 30 secondes', c: (L, A) => [2, 3].every(n => [V4, V6].every(v => { const s = A.sess(L, 'HUB', v[n - 1]); return s && s.st === 'Established' && s.hold === 30; })) },
    { t: 'HUB garde les réseaux des trois clubs : 172.16.1.0, .2.0, .3.0, .33.0, .34.0 et les trois /48', c: (L, A) => [1, 2, 3, 33, 34].every(n => A.best(L, 'HUB', `172.16.${n}.0/24`)) && [1, 2, 3].every(n => A.best(L, 'HUB', `2001:DB8:10${n}::/48`)) },
    { t: 'Les réseaux internes des clubs (10.200.x.0/24, 2001:db8:bad:x::/64) n\'entrent dans aucune table de HUB', c: (L, A) => [1, 2, 3].every(n => !A.paths(L, 'HUB', `10.200.${n}.0/24`).length && !A.paths(L, 'HUB', `2001:DB8:BAD:${n}::/64`).length) },
    { t: 'C2 et C3 joignent le datacenter (203.0.113.1 et 2001:db8:1:d::1)', c: (L, A) => [2, 3].every(n => A.ping(L, 'C' + n, '203.0.113.1', `172.16.${n}.1`) && A.ping(L, 'C' + n, '2001:db8:1:d::1', `2001:DB8:10${n}::1`)) },
    { t: 'Plafond de 2 préfixes pour tous, 10 pour C3 en IPv4 ; communities envoyées aux trois clubs', c: (L, A) => ALL.every(ip => { const f = NS.fam(ip), a = A.af(L, 'HUB', ip, f); return a.mx && a.mx.n === (ip === V4[2] ? 10 : 2) && a.sc && a.sc !== 'extended'; }) },
    { t: 'Timers, mot de passe et politique viennent de templates pour les six voisins : rien de recopié, aucun peer group', c: (L, A) => { const b = L.R.HUB.bgp; return ALL.every(ip => { const n = own(L, 'HUB', ip), f = NS.fam(ip), a = (b.af[f].a || {})[ip] || {}; return n.ts && a.tp && !n.pg && n.ka == null && !n.pwd && !a.sc && !a.defOrig && !a.plIn && !a.rmIn && (ip === V4[2] || !a.mx) && A.nb(L, 'HUB', ip).pwd === 'L1gue2027'; }); } },
    { t: 'C1 fonctionne toujours, et la configuration de HUB est sauvegardée', c: (L, A) => A.est(L, 'HUB', 'C1', '4') && A.est(L, 'HUB', 'C1', '6') && A.ping(L, 'C1', '203.0.113.1', '172.16.1.1') && A.saved(L, 'HUB') },
  ]; })(),
  hints: ['Trie d\'abord l\'énoncé : ce qui est un réglage de <b>session</b> (timers, mot de passe) et ce qui est de la <b>politique</b> (route par défaut, communities, filtre, plafond). Ensuite, ce qui est commun aux deux familles et ce qui ne l\'est pas.', 'Une politique commune aux deux familles, deux politiques qui en héritent : chaque famille a sa prefix-list. En IPv6, la liste n\'existe pas encore : <code>ipv6 prefix-list … ge 48 le 48</code>.', 'Sur le voisin, il ne reste que <code>remote-as</code>, <code>inherit peer-session</code>, et dans chaque famille <code>activate</code> et <code>inherit peer-policy</code>. Pour C1, retire les lignes d\'origine une fois l\'héritage en place.', 'Modèle : <code>template peer-policy COMMUN</code> (default-originate, send-community, maximum-prefix 2), puis <code>template peer-policy CLUB4</code> avec <code>prefix-list CLUBS in</code> et <code>inherit peer-policy COMMUN 10</code>. L\'exception de C3 s\'écrit sur le voisin : <code>neighbor 10.0.3.2 maximum-prefix 10</code>. Vérifie avec <code>show ip bgp template peer-policy</code>.'],
  solutionSteps: ['Deux sortes de templates : <code>peer-session</code> pour les timers et le mot de passe, <code>peer-policy</code> pour les routes. L\'AS change d\'un club à l\'autre, il reste donc sur le voisin.', 'COMMUN porte ce qui vaut pour les deux familles ; CLUB4 et CLUB6 en héritent et ajoutent leur prefix-list. Une correction dans COMMUN profite à tous.', 'L\'exception de C3 est écrite sur le voisin : ce qui est direct l\'emporte toujours sur ce qui est hérité.', 'C1 : on ajoute l\'héritage, puis on retire les anciennes lignes. Les valeurs étant identiques, la session ne tombe pas.', 'En IPv6, C1 n\'avait aucun filtre : son réseau interne entrait. L\'héritage le corrige au premier <code>clear … soft in</code>.'],
  solution: { HUB: `enable
show running-config | section bgp
show bgp all summary
configure terminal
ipv6 prefix-list CLUBS6 seq 5 permit 2001:db8:100::/40 ge 48 le 48
router bgp 65001
template peer-session CLUB
timers 10 30
password L1gue2027
exit-peer-session
template peer-policy COMMUN
default-originate
send-community
maximum-prefix 2
exit-peer-policy
template peer-policy CLUB4
prefix-list CLUBS in
inherit peer-policy COMMUN 10
exit-peer-policy
template peer-policy CLUB6
prefix-list CLUBS6 in
inherit peer-policy COMMUN 10
exit-peer-policy
neighbor 10.0.1.2 inherit peer-session CLUB
no neighbor 10.0.1.2 timers
no neighbor 10.0.1.2 password
neighbor 2001:db8:1:1::2 inherit peer-session CLUB
no neighbor 2001:db8:1:1::2 timers
no neighbor 2001:db8:1:1::2 password
neighbor 10.0.2.2 remote-as 4200000102
neighbor 10.0.2.2 inherit peer-session CLUB
neighbor 2001:db8:1:2::2 remote-as 4200000102
neighbor 2001:db8:1:2::2 inherit peer-session CLUB
neighbor 10.0.3.2 remote-as 4200000103
neighbor 10.0.3.2 inherit peer-session CLUB
neighbor 2001:db8:1:3::2 remote-as 4200000103
neighbor 2001:db8:1:3::2 inherit peer-session CLUB
address-family ipv4
neighbor 10.0.1.2 inherit peer-policy CLUB4
no neighbor 10.0.1.2 default-originate
no neighbor 10.0.1.2 send-community
no neighbor 10.0.1.2 prefix-list CLUBS in
no neighbor 10.0.1.2 maximum-prefix
neighbor 10.0.2.2 inherit peer-policy CLUB4
neighbor 10.0.2.2 activate
neighbor 10.0.3.2 inherit peer-policy CLUB4
neighbor 10.0.3.2 maximum-prefix 10
neighbor 10.0.3.2 activate
exit-address-family
address-family ipv6
neighbor 2001:db8:1:1::2 inherit peer-policy CLUB6
no neighbor 2001:db8:1:1::2 default-originate
no neighbor 2001:db8:1:1::2 send-community
neighbor 2001:db8:1:2::2 inherit peer-policy CLUB6
neighbor 2001:db8:1:2::2 activate
neighbor 2001:db8:1:3::2 inherit peer-policy CLUB6
neighbor 2001:db8:1:3::2 activate
end
clear ip bgp * soft
clear bgp ipv6 unicast * soft
show ip bgp template peer-policy
show bgp all summary
show ip bgp neighbors 10.0.3.2 policy
write memory` },
},
// ==================================================================== 2. panne : sessions
{ id: 'ccibgp-2', n: 2, title: 'Le standard qui ne rappelle pas', level: 'Intermédiaire', mins: 30,
  brief: '<p>Hugo, à l\'assistance : « Depuis la maintenance de cette nuit, <b>aucun club</b> n\'atteint la billetterie. Le club 1 dit que sa session avec nous est pourtant verte. Le club 2 n\'a jamais marché. Et le club 1 insiste : <b>même en IPv6</b> ça ne passe pas. »</p><p>La billetterie (203.0.113.0/24 et 2001:db8:1:d::/64) est derrière <b>R2</b>. Les clubs arrivent sur <b>R1</b>, par un commutateur ; en IPv4, R1 les accueille par une plage d\'écoute.</p><p><b>Règles à respecter</b></p><ul><li><b>R2 n\'appelle jamais</b> : un pare-feu, devant lui, jette toute connexion BGP qu\'il ouvrirait. Il attend les appels.</li><li>Entre R1 et R2, le <i>hold time</i> ne descend <b>jamais sous 60 secondes</b> : décision de l\'équipe après une panne de l\'an dernier. Ce plancher reste en place sur R1.</li><li>R1 n\'accepte par la plage que des clubs <b>connus</b> : AS 65101 et 65102, dix voisins au plus.</li><li>Les clubs sont en lecture seule. Pas de route statique. Sauvegarde.</li></ul>',
  routers: {
    R1: { ifs: { 'Gi0/0/0': lk(12, 1, 'Vers R2'), 'Gi0/0/1': { ip: '10.50.0.1/24', ip6: '2001:db8:50::1/64', desc: 'Clubs' }, Lo0: lo(1) }, cfg: 'router ospf 1\n network 10.0.0.0 0.0.255.255 area 0\n network 10.255.0.0 0.0.255.255 area 0\ninterface gi0/0/0\n ospfv3 1 ipv6 area 0\ninterface lo0\n ospfv3 1 ipv6 area 0\n' + bgp(65001, L4(1), ' template peer-policy INTERNE\n  next-hop-self\n  send-community both\n exit-peer-policy\n template peer-session INTERNE\n  remote-as 65001\n  update-source lo0\n  timers 20 60 60\n  transport connection-mode passive\n exit-peer-session\n neighbor CLUBS peer-group\n neighbor CLUBS remote-as 65101\n bgp listen range 10.50.0.0/24 peer-group CLUBS\n bgp listen limit 1\n') + nb('2001:db8:50::11', 65101) + ` neighbor ${L4(2)} inherit peer-session INTERNE\n neighbor ${L6(2)} inherit peer-session INTERNE\n` + fam(4, [], [['CLUBS'], [L4(2), 'inherit peer-policy INTERNE']]) + fam(6, [], [['2001:db8:50::11'], [L6(2), 'send-community both']]) },
    R2: { ifs: { 'Gi0/0/0': lk(12, 2, 'Vers R1'), Lo0: lo(2), Lo10: { ...DCI, desc: 'Billetterie' } }, cfg: igp('gi0/0/0', 'lo0') + bgp(65001, L4(2), ' template peer-policy INTERNE\n  next-hop-self\n  send-community both\n exit-peer-policy\n template peer-session RAPIDE\n  timers 10 30\n exit-peer-session\n template peer-session INTERNE\n  remote-as 65001\n  update-source lo0\n  transport connection-mode passive\n  inherit peer-session RAPIDE\n exit-peer-session\n') + ` neighbor ${L4(1)} inherit peer-session INTERNE\n neighbor ${L6(1)} inherit peer-session INTERNE\n` + fam(4, ['203.0.113.0'], [[L4(1), 'inherit peer-policy INTERNE']]) + fam(6, ['2001:db8:1:d::/64'], [[L6(1), 'inherit peer-policy INTERNE']]) },
    C1: { ro: true, ifs: { 'Gi0/0/0': { ip: '10.50.0.11/24', ip6: '2001:db8:50::11/64' }, Lo1: { ip: '172.16.1.1/24', ip6: '2001:db8:101::1/48' } }, cfg: bgp(65101, '172.16.1.1') + nb('10.50.0.1', 65001) + nb('2001:db8:50::1', 65001) + fam(4, ['172.16.1.0 mask 255.255.255.0'], [['10.50.0.1']]) + fam(6, ['2001:db8:101::/48'], [['2001:db8:50::1']]) },
    C2: { ro: true, ifs: { 'Gi0/0/0': { ip: '10.50.0.12/24' }, Lo1: { ip: '172.16.2.1/24' } }, cfg: bgp(65102, '172.16.2.1') + nb('10.50.0.1', 65001) + fam(4, ['172.16.2.0 mask 255.255.255.0'], [['10.50.0.1']]) },
  },
  links: [['R1:Gi0/0/0', 'R2:Gi0/0/0'], ['R1:Gi0/0/1', 'C1:Gi0/0/0', 'sw'], ['R1:Gi0/0/1', 'C2:Gi0/0/0', 'sw']], lbl: { 'R1:Gi0/0/1': '' }, pos: { R2: [130, 150], R1: [350, 150], C1: [610, 70], C2: [610, 230] }, side: { C1: 'r', C2: 'r' },
  ases: [box('AS 65001 · Aurora', 40, 60, 400, 180, 'a0'), box('AS 65101', 530, 14, 220, 118, 'a1'), box('AS 65102', 530, 170, 220, 118, 'a2')], tag: { R2: 'billetterie', R1: 'plage 10.50.0.0/24', C1: '172.16.1.0/24', C2: '172.16.2.0/24' },
  objectives: [
    { t: 'R1 et R2 : les deux sessions, IPv4 et IPv6, sont Established', c: (L, A) => A.est(L, 'R1', 'R2', '4') && A.est(L, 'R1', 'R2', '6') },
    { t: 'Leur hold time négocié est d\'au moins 60 secondes, et le plancher de R1 est toujours là', c: (L, A) => [[L4(2)], [U6(2)]].every(([ip]) => { const s = A.sess(L, 'R1', ip); return s && s.st === 'Established' && s.hold >= 60 && (A.nb(L, 'R1', ip).minh || 0) >= 60; }) },
    { t: 'Le club 1 joint la billetterie en IPv4 et en IPv6', c: (L, A) => A.ping(L, 'C1', '203.0.113.1', '172.16.1.1') && A.ping(L, 'C1', '2001:db8:1:d::1', '2001:DB8:101::1') },
    { t: 'Le club 2 joint la billetterie, accueilli par la plage d\'écoute', c: (L, A) => A.ping(L, 'C2', '203.0.113.1', '172.16.2.1') && A.dyn(L, 'R1').includes('10.50.0.12') },
    { t: 'La plage n\'accepte que les AS 65101 et 65102, avec un plafond de 2 à 10 voisins', c: (L, A) => { const b = L.R.R1.bgp, g = b.listen.length === 1 && b.pg[b.listen[0].pg]; return !!g && b.listen[0].p === '10.50.0.0/24' && [g.ras, ...(g.alt || [])].sort().join() === '65101,65102' && b.limit >= 2 && b.limit <= 10; } },
    { t: 'R2 n\'appelle toujours jamais, aucune route statique, R1 et R2 sauvegardés', c: (L, A) => [L4(1), U6(1)].every(ip => A.nb(L, 'R2', ip).passive === true) && A.noStatic(L, 'R1', 'R2') && A.saved(L, 'R1', 'R2') },
  ],
  hints: ['Commence par la vue d\'ensemble, sur les deux routeurs : <code>show bgp all summary</code>. Une session <b>Active</b> des deux côtés, un port 179 joignable (<code>ping 10.255.0.2 source lo0</code>), et aucun message d\'erreur : qu\'est-ce que cela élimine ?', 'Pour savoir ce qu\'un voisin a vraiment comme réglages, lis l\'héritage : <code>show ip bgp template peer-session</code>. Compare les deux routeurs, ligne par ligne. Puis relis l\'énoncé : lequel des deux a le droit de changer ?', 'Une fois l\'appel lancé, le journal parle : 2/6. R1 a raison, l\'équipe l\'a décidé. D\'où R2 tient-il son hold time ? Côté clubs : <code>show ip bgp summary</code> sur R1, tout en bas, compte les voisins dynamiques. Et IPv6 : <code>show bgp ipv6 unicast</code> sur R2, le chemin est-il utilisable ?', 'R1 : dans <code>template peer-session INTERNE</code>, <code>transport connection-mode active</code>. R2 : retire <code>inherit peer-session RAPIDE</code>. R1 : <code>bgp listen limit 10</code>, <code>neighbor CLUBS remote-as 65101 alternate-as 65102</code>, et en IPv6 <code>neighbor 2001:db8:1:ff::2 inherit peer-policy INTERNE</code>.'],
  solutionSteps: ['Les deux templates disent « passive » : chacun attend l\'appel de l\'autre. L\'énoncé tranche, R2 doit rester passif, donc R1 devient <b>active</b>.', 'L\'appel part et tombe sur 2/6, <i>unacceptable hold time</i>. R2 propose 30 secondes, héritées de RAPIDE. On coupe cet héritage, on ne touche pas au plancher.', 'La plage d\'écoute n\'admet qu\'un voisin et qu\'un AS. Relever le plafond ne suffit pas : l\'AS 65102 serait encore refusé (2/2). Il faut <code>alternate-as</code>.', 'En IPv6, la session est montée et la route du club 1 est « inaccessible » chez R2 : la famille IPv6 n\'hérite pas de la politique, donc pas de next-hop-self.', 'Chaque correction révélait la suivante. Contrôle final depuis les clubs, dans les deux familles, puis sauvegarde.'],
  solution: {
    R1: `enable
show bgp all summary
ping 10.255.0.2 source lo0
show ip bgp template peer-session
configure terminal
router bgp 65001
template peer-session INTERNE
transport connection-mode active
exit-peer-session
bgp listen limit 10
neighbor CLUBS remote-as 65101 alternate-as 65102
address-family ipv6
neighbor 2001:db8:1:ff::2 inherit peer-policy INTERNE
end
show logging | include NOTIFICATION
write memory`,
    R2: `enable
show ip bgp template peer-session
configure terminal
router bgp 65001
template peer-session INTERNE
no inherit peer-session RAPIDE
end
show bgp ipv6 unicast 2001:db8:101::/48
show bgp all summary
write memory`,
    C1: 'ping 203.0.113.1 source lo1\nping 2001:db8:1:d::1 source lo1', C2: 'ping 203.0.113.1 source lo1',
  }, solOrder: ['R1', 'R2', 'C1', 'C2'],
},
// ==================================================================== 3. construction : partage de charge
{ id: 'ccibgp-3', n: 3, title: 'Cinq pour un', level: 'Intermédiaire', mins: 32,
  brief: '<p>Aurora a deux liens vers le <b>même</b> opérateur (AS 64500) : 1 Gbit/s sur R1, et sur R2 un port Gigabit <b>bridé à 200 Mbit/s</b> par contrat. Aujourd\'hui, tout sort par R1. « On paie les deux, dit Karim. Je veux qu\'ils servent tous les deux, <b>chacun selon sa taille</b>. »</p><p><b>Cahier des charges</b>, vu de <b>CORE</b> :</p><ul><li>IPv4, vers 198.18.1.0/24 et 198.18.3.0/24 : les deux chemins ensemble, au prorata du débit, <b>5 pour 1</b>. Le débit réel des liens doit être connu des routeurs, pas inventé par une route-map.</li><li>IPv6, vers 2001:db8:a1::/48 et 2001:db8:a3::/48 : les deux chemins ensemble, à parts égales (<code>dmzlink-bw</code> ne sert qu\'en IPv4).</li><li>La <b>banque</b>, 198.18.2.0/24, continue de sortir par R2 seulement : contrat de latence, politique déjà en place.</li><li>Si l\'un des liens tombe, l\'autre prend tout.</li><li>Pas de route statique. ISPA et ISPB sont en lecture seule. Sauvegarde R1, R2 et CORE.</li></ul>',
  routers: {
    ...Object.fromEntries([1, 2].map(n => ['R' + n, { ifs: { 'Gi0/0/0': lk(n === 1 ? 13 : 23, 1, 'Vers CORE'), 'Gi0/0/1': lk(12, n, 'Vers R' + (3 - n)), 'Gi0/0/2': { ...(n === 1 ? I1(2) : I2(2)), desc: n === 1 ? 'Operateur, 1 Gbit/s' : 'Operateur, bride a 200 Mbit/s' }, Lo0: lo(n) }, cfg: igp('gi0/0/0', 'gi0/0/1', 'lo0') + (n === 2 ? 'ip prefix-list BANQUE seq 5 permit 198.18.2.0/24\nroute-map IN-ISP permit 10\n match ip address prefix-list BANQUE\n set local-preference 300\nroute-map IN-ISP permit 20\n' : '') + bgp(65001, L4(n)) + ses([3 - n, 3]) + (([a, b]) => nb(a, 64500) + nb(b, 64500) + fam(4, [], [[L4(3 - n), 'next-hop-self', 'send-community'], [L4(3), 'next-hop-self', 'send-community'], n === 2 ? [a, 'route-map IN-ISP in'] : [a]]) + fam(6, [], [[L6(3 - n), 'next-hop-self'], [L6(3), 'next-hop-self'], [b]]))(n === 1 ? ['192.0.2.1', '2001:db8:f1::1'] : ['198.51.100.1', '2001:db8:f2::1']) }])),
    CORE: { ifs: { 'Gi0/0/0': lk(13, 2, 'Vers R1'), 'Gi0/0/1': lk(23, 2, 'Vers R2'), Lo0: lo(3), Lo10: DCI }, cfg: igp('gi0/0/0', 'gi0/0/1', 'lo0') + 'interface gi0/0/1\n ip ospf cost 10\n ospfv3 cost 10\nipv6 route 2001:db8:1::/48 null0\n' + bgp(65001, L4(3)) + ses([1, 2]) + fam(4, ['203.0.113.0'], [[L4(1)], [L4(2)]]) + fam(6, ['2001:db8:1::/48'], [[L6(1)], [L6(2)]]) },
    ...Object.fromEntries([1, 2].map(n => ['ISP' + 'AB'[n - 1], { ro: true, ifs: { 'Gi0/0/0': n === 1 ? I1(1) : I2(1), Lo1: net(1), Lo2: net(2), Lo3: net(3) }, cfg: `route-map MED permit 10\n set metric ${n === 1 ? 10 : 50}\n` + bgp(64500, `9.9.9.${n}`) + nb(n === 1 ? '192.0.2.2' : '198.51.100.2', 65001) + nb(`2001:db8:f${n}::2`, 65001) + fam(4, N4([1, 2, 3]), [[n === 1 ? '192.0.2.2' : '198.51.100.2', 'route-map MED out']]) + fam(6, N6([1, 2, 3]), [[`2001:db8:f${n}::2`, 'route-map MED out']]) }])),
  },
  links: [['R1:Gi0/0/0', 'CORE:Gi0/0/0', 'nolbl'], ['R1:Gi0/0/1', 'R2:Gi0/0/1', 'nolbl'], ['R2:Gi0/0/0', 'CORE:Gi0/0/1', 'nolbl'], ['R1:Gi0/0/2', 'ISPA:Gi0/0/0'], ['R2:Gi0/0/2', 'ISPB:Gi0/0/0']], lbl: { 'R1:Gi0/0/2': '1 Gbit/s', 'R2:Gi0/0/2': '200 Mbit/s' }, pos: { ISPA: [100, 80], ISPB: [100, 220], R1: [340, 80], R2: [340, 220], CORE: [575, 150] }, side: { ISPA: 'a', ISPB: 'a', R1: 'a', CORE: 'r' },
  ases: [box('AS 64500 · opérateur', 20, 10, 170, 280, 'a1', { low: true }), box('AS 65001 · Aurora', 240, 6, 500, 284, 'a0', { low: true, mid: true })], tag: { CORE: 'datacenter', ISPB: 'banque' },
  objectives: (() => { const R = (L, A, p) => A.shares(L, 'CORE', p); return [
    { t: 'CORE utilise les deux chemins IPv4 vers 198.18.1.0/24 et 198.18.3.0/24', c: (L, A) => [1, 3].every(n => Object.keys(R(L, A, `198.18.${n}.0/24`)).length === 2) },
    { t: 'Le partage IPv4 est de 5 pour R1 et de 1 pour R2', c: (L, A) => [1, 3].every(n => { const s = R(L, A, `198.18.${n}.0/24`); return s[L4(1)] === 5 * s[L4(2)]; }) },
    { t: 'CORE utilise les deux chemins IPv6 vers 2001:db8:a1::/48 et 2001:db8:a3::/48', c: (L, A) => [1, 3].every(n => Object.keys(R(L, A, `2001:DB8:A${n}::/48`)).length === 2) },
    { t: 'R2 connaît le débit réel de son lien : 200 Mbit/s', c: L => NS.ifBw(L.R.R2.ifs['Gi0/0/2']) === 200000 && NS.ifBw(L.R.R1.ifs['Gi0/0/2']) === 1000000 },
    { t: 'Un lien coupé, d\'un côté comme de l\'autre : le datacenter joint toujours 198.18.1.1 et 2001:db8:a3::1, et le partage fonctionne avant la coupure', c: (L, A) => Object.keys(R(L, A, '198.18.1.0/24')).length === 2 && [['ISPA', 'ISPB'], ['ISPB', 'ISPA']].every(([x, y]) => { const M = A.whatIf(L, off(x)); return by(A, M, 'CORE', '198.18.1.1', y, '203.0.113.1') && by(A, M, 'CORE', '2001:db8:a3::1', y, '2001:DB8:1:D::1'); }) },
    { t: 'La banque sort toujours par R2 seulement', c: (L, A) => by(A, L, 'CORE', '198.18.2.1', 'ISPB', '203.0.113.1') && Object.keys(R(L, A, '198.18.2.0/24')).join() === L4(2) },
    { t: 'Aucune route statique ajoutée, configurations de R1, R2 et CORE sauvegardées', c: (L, A) => A.noStatic(L, 'R1', 'R2', 'CORE') && A.saved(L, 'R1', 'R2', 'CORE') },
  ]; })(),
  hints: ['Deux chemins ne sont partagés que s\'ils sont <b>à égalité</b> jusqu\'au coût IGP compris. Demande à CORE ce qui les sépare : <code>show ip bgp 198.18.1.0 best-path-reason</code>. Corrige, puis redemande : il y a plus d\'un écart.', 'Le MED vient de l\'opérateur, tu le neutralises à l\'entrée. Le coût IGP vient de CORE, et OSPF n\'est pas OSPFv3 : chaque famille a le sien. Ensuite seulement, <code>maximum-paths ibgp 2</code>.', 'Pour le prorata, suis le débit : R1 et R2 le lisent sur l\'interface, l\'attachent à la route, et l\'envoient à CORE. Trois maillons : <code>bandwidth</code>, <code>neighbor … dmzlink-bw</code>, et une community <b>étendue</b> qui doit franchir l\'iBGP.', 'R1 et R2 : route-map d\'entrée avec <code>set metric 0</code>, en IPv4 et en IPv6 (garde la séquence BANQUE sur R2) ; <code>bgp dmzlink-bw</code>, <code>neighbor &lt;opérateur&gt; dmzlink-bw</code>, <code>neighbor 10.255.0.3 send-community both</code>. CORE : <code>ip ospf cost</code> et <code>ospfv3 cost</code> remis à 1 sur Gi0/0/1, <code>bgp dmzlink-bw</code>, <code>maximum-paths ibgp 2</code> dans les deux familles.'],
  solutionSteps: ['Premier écart, le MED : 10 contre 50. Même AS voisin, il est donc comparé. Une route-map d\'entrée le remet à 0 des deux côtés, dans les deux familles.', 'Second écart, le coût IGP : 10 d\'un côté, 1 de l\'autre. Le partage iBGP exige l\'égalité ; on aligne OSPF <b>et</b> OSPFv3.', '<code>maximum-paths ibgp 2</code> dans chaque famille : les deux chemins servent, à parts égales.', 'Le prorata IPv4 : <code>bandwidth 200000</code> dit la vérité sur le lien de R2, <code>dmzlink-bw</code> l\'attache aux routes de l\'opérateur, <code>send-community both</code> la porte jusqu\'à CORE, et <code>bgp dmzlink-bw</code> lui demande d\'en tenir compte.', 'La banque garde sa local-preference de 300 : elle n\'a pas d\'égal, donc pas de partage.'],
  solution: {
    CORE: `enable
show ip bgp 198.18.1.0 best-path-reason
configure terminal
interface gi0/0/1
no ip ospf cost
no ospfv3 cost
router bgp 65001
address-family ipv4
bgp dmzlink-bw
maximum-paths ibgp 2
address-family ipv6
maximum-paths ibgp 2
end
show ip bgp 198.18.1.0
show ip route 198.18.1.0
show bgp ipv6 unicast 2001:db8:a1::/48
traceroute 198.18.2.1 source lo10
write memory`,
    R1: `enable
configure terminal
route-map IN-ISP permit 20
set metric 0
router bgp 65001
address-family ipv4
bgp dmzlink-bw
neighbor 192.0.2.1 route-map IN-ISP in
neighbor 192.0.2.1 dmzlink-bw
neighbor 10.255.0.3 send-community both
address-family ipv6
neighbor 2001:db8:f1::1 route-map IN-ISP in
end
clear ip bgp * soft in
clear bgp ipv6 unicast * soft in
show ip bgp 198.18.1.0
write memory`,
    R2: `enable
show interfaces gi0/0/2 | include BW
configure terminal
interface gi0/0/2
bandwidth 200000
route-map IN-ISP permit 20
set metric 0
router bgp 65001
address-family ipv4
bgp dmzlink-bw
neighbor 198.51.100.1 dmzlink-bw
neighbor 10.255.0.3 send-community both
address-family ipv6
neighbor 2001:db8:f2::1 route-map IN-ISP in
end
clear ip bgp * soft in
clear bgp ipv6 unicast * soft in
write memory`,
  }, solOrder: ['R1', 'R2', 'CORE'],
},
// ==================================================================== 4. construction : multihoming
{ id: 'ccibgp-4', n: 4, title: 'Deux portes, pas de couloir', level: 'Avancé', mins: 40,
  brief: '<p>Les sessions vers les deux opérateurs viennent de monter, <b>sans aucune politique</b>. Quentin a pâli : « On est en train de devenir un opérateur. » Tu as l\'écran, il lit la liste.</p><p><b>Cahier des charges</b>, en IPv4 <b>et</b> en IPv6, en ne touchant qu\'à <b>R1</b> et <b>R2</b> :</p><ol><li>Chaque opérateur reçoit d\'Aurora <b>203.0.113.0/24</b> et <b>2001:db8:1::/48</b>. Rien d\'autre, même si un réseau nouveau apparaît demain.</li><li><b>Sortie</b> : tout par l\'Opérateur 1 (R1), sauf les réseaux <b>nés chez l\'Opérateur 2</b> (AS 64510), qui sortent par R2.</li><li><b>Entrée</b> : Internet arrive par l\'Opérateur 1, y compris depuis l\'Opérateur 2. Ce dernier accepte la community <b>64510:80</b> : « ne servez-vous de ce lien qu\'en secours ».</li><li>Aucun prepend : la Ligue surveille la longueur de nos chemins.</li><li>Un morceau de notre bloc annoncé de l\'extérieur (203.0.113.0/24 ou 2001:db8:1::/48, et tout ce qu\'ils contiennent) n\'entre jamais.</li><li>Un opérateur tombe : l\'autre prend tout, dans les deux sens.</li></ol><p>ISP1, ISP2 et NET sont en lecture seule. Pas de route statique. Sauvegarde.</p>',
  routers: {
    ...Object.fromEntries([1, 2].map(n => ['R' + n, { ifs: { 'Gi0/0/0': lk(n === 1 ? 13 : 23, 1, 'Vers CORE'), 'Gi0/0/1': lk(12, n, 'Vers R' + (3 - n)), 'Gi0/0/2': { ...(n === 1 ? I1(2) : I2(2)), desc: 'Operateur ' + n }, Lo0: lo(n) }, cfg: igp('gi0/0/0', 'gi0/0/1', 'lo0') + 'ip bgp-community new-format\n' + bgp(65001, L4(n)) + ses([3 - n, 3]) + (([a, b, as]) => nb(a, as) + nb(b, as) + fam(4, [], [[L4(3 - n), 'next-hop-self', 'send-community'], [L4(3), 'next-hop-self', 'send-community'], [a]]) + fam(6, [], [[L6(3 - n), 'next-hop-self', 'send-community'], [L6(3), 'next-hop-self', 'send-community'], [b]]))(n === 1 ? ['192.0.2.1', '2001:db8:f1::1', 64500] : ['198.51.100.1', '2001:db8:f2::1', 64510]) }])),
    CORE: { ifs: { 'Gi0/0/0': lk(13, 2, 'Vers R1'), 'Gi0/0/1': lk(23, 2, 'Vers R2'), Lo0: lo(3), Lo10: DCI }, cfg: igp('gi0/0/0', 'gi0/0/1', 'lo0') + 'ipv6 route 2001:db8:1::/48 null0\n' + bgp(65001, L4(3)) + ses([1, 2]) + fam(4, ['203.0.113.0'], [[L4(1)], [L4(2)]]) + fam(6, ['2001:db8:1::/48'], [[L6(1)], [L6(2)]]) },
    ISP1: { ro: true, ifs: { 'Gi0/0/0': I1(1), 'Gi0/0/1': { ip: '192.0.2.129/30', ip6: '2001:db8:f3::1/64' }, 'Gi0/0/2': { ip: '192.0.2.133/30', ip6: '2001:db8:f4::1/64' }, Lo1: net(1) }, cfg: bgp(64500, '9.9.9.1') + nb('192.0.2.2', 65001) + nb('2001:db8:f1::2', 65001) + nb('192.0.2.130', 64510) + nb('2001:db8:f3::2', 64510) + nb('192.0.2.134', 64700) + nb('2001:db8:f4::2', 64700) + fam(4, N4([1]), [['192.0.2.2'], ['192.0.2.130'], ['192.0.2.134']]) + fam(6, N6([1]), [['2001:db8:f1::2'], ['2001:db8:f3::2'], ['2001:db8:f4::2']]) },
    ISP2: { ro: true, ifs: { 'Gi0/0/0': I2(1), 'Gi0/0/1': { ip: '192.0.2.130/30', ip6: '2001:db8:f3::2/64' }, 'Gi0/0/2': { ip: '192.0.2.137/30', ip6: '2001:db8:f5::1/64' }, Lo1: net(2) }, cfg: 'ip bgp-community new-format\nip community-list standard SECOURS permit 64510:80\nroute-map CLIENTS permit 10\n match community SECOURS\n set local-preference 80\nroute-map CLIENTS permit 20\n set local-preference 120\n' + bgp(64510, '9.9.9.2') + nb('198.51.100.2', 65001) + nb('2001:db8:f2::2', 65001) + nb('192.0.2.129', 64500) + nb('2001:db8:f3::1', 64500) + nb('192.0.2.138', 64700) + nb('2001:db8:f5::2', 64700) + fam(4, N4([2]), [['198.51.100.2', 'route-map CLIENTS in'], ['192.0.2.129'], ['192.0.2.138']]) + fam(6, N6([2]), [['2001:db8:f2::2', 'route-map CLIENTS in'], ['2001:db8:f3::1'], ['2001:db8:f5::2']]) },
    NET: { ro: true, ifs: { 'Gi0/0/0': { ip: '192.0.2.134/30', ip6: '2001:db8:f4::2/64' }, 'Gi0/0/1': { ip: '192.0.2.138/30', ip6: '2001:db8:f5::2/64' }, Lo1: net(3), Lo9: { ip: '203.0.113.129/25', ip6: '2001:db8:1:8000::1/49', desc: 'Annonce fautive' } }, cfg: bgp(64700, '9.9.9.3') + nb('192.0.2.133', 64500) + nb('2001:db8:f4::1', 64500) + nb('192.0.2.137', 64510) + nb('2001:db8:f5::1', 64510) + fam(4, [...N4([3]), '203.0.113.128 mask 255.255.255.128'], [['192.0.2.133'], ['192.0.2.137']]) + fam(6, [...N6([3]), '2001:db8:1:8000::/49'], [['2001:db8:f4::1'], ['2001:db8:f5::1']]) },
  },
  links: [['R1:Gi0/0/0', 'CORE:Gi0/0/0', 'nolbl'], ['R1:Gi0/0/1', 'R2:Gi0/0/1', 'nolbl'], ['R2:Gi0/0/0', 'CORE:Gi0/0/1', 'nolbl'], ['R1:Gi0/0/2', 'ISP1:Gi0/0/0', 'nolbl'], ['R2:Gi0/0/2', 'ISP2:Gi0/0/0', 'nolbl'], ['ISP1:Gi0/0/1', 'ISP2:Gi0/0/1', 'nolbl'], ['ISP1:Gi0/0/2', 'NET:Gi0/0/0', 'nolbl'], ['ISP2:Gi0/0/2', 'NET:Gi0/0/1', 'nolbl']],
  pos: { NET: [60, 150], ISP1: [220, 75], ISP2: [220, 225], R1: [420, 75], R2: [420, 225], CORE: [610, 150] }, side: { NET: 'a', ISP1: 'a', R1: 'a', CORE: 'r' },
  ases: [box('AS 64700', 6, 90, 112, 125, 'a2', { low: true }), box('', 150, 6, 145, 122, 'a1'), box('', 150, 172, 145, 124, 'a1'), box('AS 65001 · Aurora', 340, 6, 412, 288, 'a0', { low: true, mid: true })], tag: { NET: '198.18.3.0', ISP1: 'AS 64500', ISP2: 'AS 64510', CORE: 'datacenter' },
  objectives: (() => { const S4 = '203.0.113.1', S6 = '2001:db8:1:d::1', D4 = n => `198.18.${n}.1`, D6 = n => `2001:db8:a${n}::1`, both = (A, L, n, isp) => by(A, L, 'CORE', D4(n), isp === 1 ? 'ISP1' : 'ISP2', S4) && by(A, L, 'CORE', D6(n), isp === 1 ? 'ISP1' : 'ISP2', S6), first = (A, L, r, n, x) => [[D4(n), S4], [D6(n), S6]].every(([d, s]) => A.path(L, r, d, s).includes(x) && A.ping(L, r, d, s)); return [
    { t: 'Chaque opérateur reçoit d\'Aurora les deux préfixes prévus, et rien d\'autre', c: (L, A) => [['R1', '192.0.2.1', '2001:DB8:F1::1'], ['R2', '198.51.100.1', '2001:DB8:F2::1']].every(([r, a, b]) => same(sent(A, L, r, a, '4'), [DC]) && same(sent(A, L, r, b, '6'), [DC6])) },
    { t: 'CORE sort par l\'Opérateur 1 vers 198.18.1.1 et 198.18.3.1, par l\'Opérateur 2 vers 198.18.2.1 ; pareil en IPv6', c: (L, A) => first(A, L, 'CORE', 1, 'ISP1') && first(A, L, 'CORE', 3, 'ISP1') && both(A, L, 2, 2) && ['198.18.1.1', '198.18.3.1'].every(d => A.path(L, 'R2', d, '10.255.0.2')[0] === 'R1') },
    { t: 'Depuis l\'Opérateur 2 et depuis NET, le datacenter se joint par R1, en IPv4 et en IPv6', c: (L, A) => ['ISP2', 'NET'].every((r, i) => [[S4, D4(2 + i)], [S6, D6(2 + i)]].every(([d, s]) => { const p = A.path(L, r, d, s); return p.includes('R1') && !p.includes('R2') && A.ping(L, r, d, s); })) && sent(A, L, 'R2', '198.51.100.1', '4').includes(DC) },
    { t: 'La community 64510:80 accompagne nos annonces chez l\'Opérateur 2, sans aucun prepend', c: (L, A) => [[DC, '198.51.100.2'], [DC6, '2001:DB8:F2::2']].every(([p, f]) => A.paths(L, 'ISP2', p).some(x => x.from === f && x.cm.includes(comm(64510, 80)) && x.as.length === 1)) && A.paths(L, 'ISP1', DC).some(x => x.from === '192.0.2.2' && x.as.length === 1) },
    { t: 'L\'annonce fautive de NET (203.0.113.128/25, 2001:db8:1:8000::/49) n\'entre plus chez Aurora', c: (L, A) => ['R1', 'R2', 'CORE'].every(r => !A.paths(L, r, '203.0.113.128/25').length && !A.paths(L, r, '2001:DB8:1:8000::/49').length) },
    { t: 'Opérateur 1 coupé, puis Opérateur 2 coupé : le datacenter et NET se joignent toujours, dans les deux familles, sans transit', c: (L, A) => same(sent(A, L, 'R1', '192.0.2.1', '4'), [DC]) && ['ISP1', 'ISP2'].every(x => { const M = A.whatIf(L, off(x)); return A.ping(M, 'CORE', D4(3), S4) && A.ping(M, 'CORE', D6(3), S6) && A.ping(M, 'NET', S4, D4(3)); }) },
    { t: 'CORE n\'a pas changé, aucune route statique, R1 et R2 sauvegardés', c: (L, A) => A.run(L, 'CORE') === L.R.CORE.init && A.noStatic(L, 'R1', 'R2') && A.saved(L, 'R1', 'R2') },
  ]; })(),
  hints: ['Prépare deux politiques par opérateur, une par sens, dans l\'éditeur de ton choix avant de taper. Entrée : refuser notre bloc, puis préférer. Sortie : une liste blanche, plus l\'étiquette pour l\'Opérateur 2. Ensuite, compte : combien de fois faut-il les appliquer ?', '« Né chez l\'Opérateur 2 » se lit dans l\'AS_PATH : essaie <code>show ip bgp regexp</code> sur R2 avant d\'écrire la liste. Attention, 198.18.3.0/24 passe par lui mais n\'est pas né chez lui.', 'Pour que R2 choisisse R1 comme sortie, la préférence doit être <b>partagée</b> par tout l\'AS. Pour les réseaux de l\'AS 64510, il faut qu\'elle soit plus haute que celle de R1. En IPv6, un <code>match ip address</code> ne reconnaît rien : c\'est <code>match ipv6 address prefix-list</code>.', 'R1 : route-map d\'entrée, deny notre bloc (<code>le 32</code>, <code>le 128</code>), puis <code>set local-preference 200</code>. R2 : même deny, puis <code>match as-path</code> <code>^64510$</code> avec 300, puis un permit vide. Sorties : une prefix-list par famille ; vers l\'Opérateur 2, <code>set community 64510:80</code> et <code>send-community</code>. Puis <code>clear … soft</code> dans les deux familles.'],
  solutionSteps: ['La sortie d\'abord, car le transit est une urgence : une <b>liste blanche</b> de deux préfixes. Un réseau nouveau sera refusé d\'office.', 'Entrée : une séquence deny pour notre bloc et ses morceaux. Sans elle, le /25 de NET, plus précis, détournerait la moitié du datacenter.', 'Sortie d\'Aurora : local-preference 200 sur R1, 300 sur R2 pour <code>^64510$</code> seulement. Elle circule en iBGP, les trois routeurs font donc le même choix.', 'Entrée d\'Internet : la community 64510:80 fait descendre notre route à 80 chez l\'Opérateur 2 ; il préfère alors passer par l\'Opérateur 1. Aucun prepend.', 'Une route-map peut contenir les deux familles, dans des séquences distinctes : une séquence IPv4 ne reconnaît aucune route IPv6, et inversement.', 'Contrôle : advertised-routes, traceroute depuis CORE, chemins chez ISP2 et NET.'],
  solution: {
    R1: `enable
show ip bgp neighbors 192.0.2.1 advertised-routes
configure terminal
ip prefix-list NOUS seq 5 permit 203.0.113.0/24 le 32
ipv6 prefix-list NOUS6 seq 5 permit 2001:db8:1::/48 le 128
ip prefix-list PUBLIC seq 5 permit 203.0.113.0/24
ipv6 prefix-list PUBLIC6 seq 5 permit 2001:db8:1::/48
route-map IN-ISP1 deny 10
match ip address prefix-list NOUS
route-map IN-ISP1 deny 20
match ipv6 address prefix-list NOUS6
route-map IN-ISP1 permit 100
set local-preference 200
router bgp 65001
address-family ipv4
neighbor 192.0.2.1 route-map IN-ISP1 in
neighbor 192.0.2.1 prefix-list PUBLIC out
address-family ipv6
neighbor 2001:db8:f1::1 route-map IN-ISP1 in
neighbor 2001:db8:f1::1 prefix-list PUBLIC6 out
end
clear ip bgp 192.0.2.1 soft
clear bgp ipv6 unicast 2001:db8:f1::1 soft
show ip bgp neighbors 192.0.2.1 advertised-routes
write memory`,
    R2: `enable
show ip bgp regexp ^64510$
configure terminal
ip prefix-list NOUS seq 5 permit 203.0.113.0/24 le 32
ipv6 prefix-list NOUS6 seq 5 permit 2001:db8:1::/48 le 128
ip prefix-list PUBLIC seq 5 permit 203.0.113.0/24
ipv6 prefix-list PUBLIC6 seq 5 permit 2001:db8:1::/48
ip as-path access-list 10 permit ^64510$
route-map IN-ISP2 deny 10
match ip address prefix-list NOUS
route-map IN-ISP2 deny 20
match ipv6 address prefix-list NOUS6
route-map IN-ISP2 permit 30
match as-path 10
set local-preference 300
route-map IN-ISP2 permit 100
route-map OUT-ISP2 permit 10
match ip address prefix-list PUBLIC
set community 64510:80
route-map OUT-ISP2 permit 20
match ipv6 address prefix-list PUBLIC6
set community 64510:80
router bgp 65001
address-family ipv4
neighbor 198.51.100.1 route-map IN-ISP2 in
neighbor 198.51.100.1 route-map OUT-ISP2 out
neighbor 198.51.100.1 send-community
address-family ipv6
neighbor 2001:db8:f2::1 route-map IN-ISP2 in
neighbor 2001:db8:f2::1 route-map OUT-ISP2 out
neighbor 2001:db8:f2::1 send-community
end
clear ip bgp 198.51.100.1 soft
clear bgp ipv6 unicast 2001:db8:f2::1 soft
show bgp ipv6 unicast neighbors 2001:db8:f2::1 advertised-routes
write memory`,
    CORE: 'enable\ntraceroute 198.18.3.1 source lo10\ntraceroute 198.18.2.1 source lo10',
    NET: 'show ip bgp 203.0.113.0\ntraceroute 203.0.113.1 source lo1',
  }, solOrder: ['R1', 'R2', 'CORE', 'NET'],
},
// ==================================================================== 5. panne : annonce conditionnelle
{ id: 'ccibgp-5', n: 5, title: 'Le secours qui a dormi', level: 'Avancé', mins: 32,
  brief: '<p>Mardi, l\'Opérateur 1 est tombé douze minutes. Aurora a <b>disparu d\'Internet</b> en IPv4. L\'IPv6, lui, a basculé comme prévu.</p><p>« L\'annonce de secours est <b>conditionnelle</b>, dit Quentin. L\'Opérateur 2 facture au volume : il ne doit voir notre préfixe <b>que si l\'Opérateur 1 est coupé</b>. Je l\'ai écrite en mars. Je l\'ai testée… en IPv6. »</p><p><b>Ce qui est voulu, sur R2</b></p><ul><li>198.18.0.0/24 et 2001:db8:a0::/48 sont des <b>sentinelles</b> : des réseaux du cœur de l\'Opérateur 1.</li><li>Tant que R2 connaît la sentinelle <b>par l\'Opérateur 1</b>, il n\'annonce pas 203.0.113.0/24 à l\'Opérateur 2. Il l\'annonce dès qu\'elle disparaît par ce chemin, même si l\'Opérateur 2 la connaît encore par ailleurs.</li><li>L\'IPv6 fonctionne : <b>n\'y touche pas</b>.</li><li>L\'annonce reste conditionnelle. ISP1 et ISP2 sont en lecture seule. Pas de route statique. Sauvegarde ce que tu modifies.</li></ul>',
  routers: {
    R1: { ifs: { 'Gi0/0/0': lk(13, 1, 'Vers CORE'), 'Gi0/0/1': lk(12, 1, 'Vers R2'), 'Gi0/0/2': { ...I1(2), desc: 'Operateur 1' }, Lo0: lo(1) }, cfg: igp('gi0/0/0', 'gi0/0/1', 'lo0') + 'ip bgp-community new-format\nip prefix-list SENTINELLE seq 5 permit 198.18.0.0/24\nip prefix-list NOTRE seq 5 permit 203.0.113.0/24\nipv6 prefix-list NOTRE6 seq 5 permit 2001:db8:1::/48\nroute-map IN-ISP1 permit 10\n match ip address prefix-list SENTINELLE\n set local-preference 200\n set community no-advertise\nroute-map IN-ISP1 permit 20\n set local-preference 200\n' + bgp(65001, L4(1)) + ses([2, 3]) + nb('192.0.2.1', 64500) + nb('2001:db8:f1::1', 64500) + fam(4, [], [[L4(2), 'next-hop-self'], [L4(3), 'next-hop-self'], ['192.0.2.1', 'route-map IN-ISP1 in', 'prefix-list NOTRE out']]) + fam(6, [], [[L6(2), 'next-hop-self'], [L6(3), 'next-hop-self'], ['2001:db8:f1::1', 'route-map IN-ISP1 in', 'prefix-list NOTRE6 out']]) },
    R2: { ifs: { 'Gi0/0/0': lk(23, 1, 'Vers CORE'), 'Gi0/0/1': lk(12, 2, 'Vers R1'), 'Gi0/0/2': { ...I2(2), desc: 'Operateur 2, au volume' }, Lo0: lo(2) }, cfg: igp('gi0/0/0', 'gi0/0/1', 'lo0') + 'ip prefix-list NOTRE seq 5 permit 203.0.113.0/24\nipv6 prefix-list NOTRE6 seq 5 permit 2001:db8:1::/48\nip prefix-list SENTINELLE seq 5 permit 198.18.0.0/16\nipv6 prefix-list SENTINELLE6 seq 5 permit 2001:db8:a0::/48\nip as-path access-list 20 permit ^64500_\nroute-map ANNONCE permit 10\n match ip address prefix-list NOTRE\nroute-map ANNONCE6 permit 10\n match ipv6 address prefix-list NOTRE6\nroute-map TEMOIN permit 10\n match ip address prefix-list SENTINELLE\nroute-map TEMOIN6 permit 10\n match ipv6 address prefix-list SENTINELLE6\n match as-path 20\n' + bgp(65001, L4(2)) + ses([1, 3]) + nb('198.51.100.1', 64510) + nb('2001:db8:f2::1', 64510) + fam(4, [], [[L4(1), 'next-hop-self'], [L4(3), 'next-hop-self'], ['198.51.100.1', 'prefix-list NOTRE out', 'advertise-map ANNONCE exist-map TEMOIN']]) + fam(6, [], [[L6(1), 'next-hop-self'], [L6(3), 'next-hop-self'], ['2001:db8:f2::1', 'prefix-list NOTRE6 out', 'advertise-map ANNONCE6 non-exist-map TEMOIN6']]) },
    CORE: { ifs: { 'Gi0/0/0': lk(13, 2, 'Vers R1'), 'Gi0/0/1': lk(23, 2, 'Vers R2'), Lo0: lo(3), Lo10: DCI }, cfg: igp('gi0/0/0', 'gi0/0/1', 'lo0') + 'ipv6 route 2001:db8:1::/48 null0\n' + bgp(65001, L4(3)) + ses([1, 2]) + fam(4, ['203.0.113.0'], [[L4(1)], [L4(2)]]) + fam(6, ['2001:db8:1::/48'], [[L6(1)], [L6(2)]]) },
    ISP1: { ro: true, ifs: { 'Gi0/0/0': I1(1), 'Gi0/0/1': { ip: '192.0.2.129/30', ip6: '2001:db8:f3::1/64' }, Lo0: net(0), Lo1: net(1) }, cfg: bgp(64500, '9.9.9.1') + nb('192.0.2.2', 65001) + nb('2001:db8:f1::2', 65001) + nb('192.0.2.130', 64510) + nb('2001:db8:f3::2', 64510) + fam(4, N4([0, 1]), [['192.0.2.2'], ['192.0.2.130']]) + fam(6, N6([0, 1]), [['2001:db8:f1::2'], ['2001:db8:f3::2']]) },
    ISP2: { ro: true, ifs: { 'Gi0/0/0': I2(1), 'Gi0/0/1': { ip: '192.0.2.130/30', ip6: '2001:db8:f3::2/64' }, Lo2: net(2) }, cfg: bgp(64510, '9.9.9.2') + nb('198.51.100.2', 65001) + nb('2001:db8:f2::2', 65001) + nb('192.0.2.129', 64500) + nb('2001:db8:f3::1', 64500) + fam(4, N4([2]), [['198.51.100.2'], ['192.0.2.129']]) + fam(6, N6([2]), [['2001:db8:f2::2'], ['2001:db8:f3::1']]) },
  },
  links: [['R1:Gi0/0/0', 'CORE:Gi0/0/0', 'nolbl'], ['R1:Gi0/0/1', 'R2:Gi0/0/1', 'nolbl'], ['R2:Gi0/0/0', 'CORE:Gi0/0/1', 'nolbl'], ['R1:Gi0/0/2', 'ISP1:Gi0/0/0'], ['R2:Gi0/0/2', 'ISP2:Gi0/0/0'], ['ISP1:Gi0/0/1', 'ISP2:Gi0/0/1', 'nolbl']],
  pos: { ISP1: [120, 75], ISP2: [120, 225], R1: [360, 75], R2: [360, 225], CORE: [580, 150] }, side: { ISP1: 'a', R1: 'a', CORE: 'r' },
  ases: [box('AS 64500', 40, 6, 160, 120, 'a1', { low: true }), box('AS 64510', 40, 172, 160, 124, 'a1'), box('AS 65001 · Aurora', 270, 6, 480, 288, 'a0', { low: true, mid: true })], tag: { ISP1: '198.18.0 et .1', ISP2: 'au volume', R2: 'annonce si…', CORE: '203.0.113.0/24' },
  objectives: (() => { const cut = M => { M.R.R1.ifs['Gi0/0/2'].shut = true; }, S = ['203.0.113.1', '2001:DB8:1:D::1'], out = (A, L, f) => sent(A, L, 'R2', f === '4' ? '198.51.100.1' : '2001:DB8:F2::1', f); return [
    { t: 'R2 voit la sentinelle 198.18.0.0/24 par l\'Opérateur 1, annoncée par R1', c: (L, A) => got(A, L, 'R2', L4(1), '198.18.0.0/24') },
    { t: 'En temps normal, l\'annonce IPv4 vers l\'Opérateur 2 est retenue par une condition vraie', c: (L, A) => A.cond(L, 'R2', '198.51.100.1') === 'Withdraw' && got(A, L, 'R2', L4(1), '198.18.0.0/24') && !out(A, L, '4').includes(DC) && !!(A.af(L, 'R2', '198.51.100.1').cam || []).some(c => c.non) },
    { t: 'Lien vers l\'Opérateur 1 coupé : R2 annonce 203.0.113.0/24, même si l\'Opérateur 2 connaît encore la sentinelle', c: (L, A) => { const M = A.whatIf(L, cut); return same(out(A, M, '4'), [DC]) && A.ping(M, 'ISP2', S[0], '198.18.2.1') && A.ping(M, 'ISP1', S[0], '198.18.1.1'); } },
    { t: 'Opérateur 1 entièrement éteint : le datacenter reste joignable depuis l\'Opérateur 2, et le trafic normal passe bien par l\'Opérateur 1', c: (L, A) => A.ping(A.whatIf(L, off('ISP1')), 'ISP2', S[0], '198.18.2.1') && A.path(L, 'ISP2', S[0], '198.18.2.1')[0] === 'ISP1' && !out(A, L, '4').includes(DC) },
    { t: 'L\'IPv6 se comporte toujours comme voulu, R1 et R2 sont sauvegardés, sans route statique', c: (L, A) => { const M = A.whatIf(L, cut); return !out(A, L, '6').length && same(out(A, M, '6'), [DC6]) && A.ping(M, 'ISP2', S[1], '2001:DB8:A2::1') && A.noStatic(L, 'R1', 'R2') && A.saved(L, 'R1', 'R2'); } },
  ]; })(),
  hints: ['Tu as un modèle qui marche, l\'IPv6, sur le même routeur. Mets les deux côte à côte : <code>show ip bgp neighbors 198.51.100.1 | include Condition</code>, puis la même chose en IPv6. Les deux mots qui comptent ne sont pas les mêmes.', 'Une condition se lit dans la <b>table BGP de R2</b>. La sentinelle IPv4 y est-elle ? Vient-elle de R1 ou de l\'Opérateur 2 ? <code>show ip bgp 198.18.0.0</code> sur R2, puis sur R1 : lis bien la <b>deuxième ligne</b>.', 'Trois choses restent à vérifier sur R2 : le mot-clé de l\'annonce, la longueur exacte dans la prefix-list SENTINELLE, et ce qui se passera quand la sentinelle ne viendra plus <b>que</b> de l\'Opérateur 2. La route-map TEMOIN6 a une ligne que TEMOIN n\'a pas.', 'R1 : <code>no set community</code> dans <code>route-map IN-ISP1 permit 10</code>, puis <code>clear ip bgp 192.0.2.1 soft in</code>. R2 : prefix-list SENTINELLE seq 5 en <code>198.18.0.0/24</code>, <code>match as-path 20</code> dans TEMOIN, et <code>neighbor 198.51.100.1 advertise-map ANNONCE non-exist-map TEMOIN</code>. Teste en coupant Gi0/0/2 sur R1.'],
  solutionSteps: ['L\'annonce IPv4 dit <code>exist-map</code> : « annonce <b>si</b> la sentinelle existe ». L\'IPv6 dit <code>non-exist-map</code>. Le sens est inversé.', 'Corriger cela seul aurait été pire : la sentinelle est absente chez R2, l\'annonce serait partie en permanence. Trois fautes se cachent derrière la première.', 'R1 colle <code>no-advertise</code> sur la sentinelle, en entrée : elle ne quitte plus R1. La deuxième ligne de <code>show ip bgp</code> le dit.', 'La prefix-list SENTINELLE veut un /16 exact ; la route est un /24.', 'Enfin, lien coupé, la sentinelle revient par l\'Opérateur 2 (chemin « 64510 64500 »). Sans <code>match as-path 20</code>, la condition croirait l\'Opérateur 1 vivant.', 'On éprouve pour de vrai : <code>shutdown</code> sur Gi0/0/2 de R1, contrôle sur R2, puis <code>no shutdown</code>. Sur un vrai routeur, compte jusqu\'à une minute : c\'est le rythme du <i>BGP scanner</i>.'],
  solution: {
    R1: `enable
show ip bgp 198.18.0.0
show route-map IN-ISP1
configure terminal
route-map IN-ISP1 permit 10
no set community
end
clear ip bgp 192.0.2.1 soft in
write memory`,
    R2: `enable
show ip bgp neighbors 198.51.100.1 | include Condition
show bgp ipv6 unicast neighbors 2001:db8:f2::1 | include Condition
show ip bgp 198.18.0.0
show ip prefix-list SENTINELLE
configure terminal
ip prefix-list SENTINELLE seq 5 permit 198.18.0.0/24
route-map TEMOIN permit 10
match as-path 20
router bgp 65001
address-family ipv4
no neighbor 198.51.100.1 advertise-map ANNONCE exist-map TEMOIN
neighbor 198.51.100.1 advertise-map ANNONCE non-exist-map TEMOIN
end
show ip bgp neighbors 198.51.100.1 | include Condition
show ip bgp neighbors 198.51.100.1 advertised-routes
write memory`,
    ISP2: 'show ip bgp 203.0.113.0\ntraceroute 203.0.113.1 source lo2',
  }, solOrder: ['R1', 'R2', 'ISP2'],
},
// ==================================================================== 6. optimisation : ORF, update groups, route refresh
{ id: 'ccibgp-6', n: 6, title: 'Le petit routeur du stade', level: 'Avancé', mins: 32,
  brief: '<p>Tout marche. C\'est Léa qui insiste : « STADE est un <b>petit</b> routeur. À chaque changement, HUB lui envoie toute sa table, il jette presque tout, et il garde en plus une copie de ce qu\'il jette. Un soir de match, il met trois minutes à se remettre. »</p><p><b>Objectif : la même politique, avec moins de travail</b>, et la preuve par les compteurs.</p><ul><li><b>STADE</b> ne doit plus recevoir, ni en IPv4 ni en IPv6, une seule route qu\'il va jeter. Le filtre reste <b>le sien</b> (listes UTILE et UTILE6, en entrée) : HUB ne doit contenir <b>aucun</b> filtre écrit pour le stade.</li><li>STADE a besoin d\'un réseau de plus : <b>198.18.24.0/24</b>.</li><li><b>CLUBA</b>, <b>CLUBB</b> et <b>VIEUX</b> reçoivent aujourd\'hui la même chose, préparée trois fois par HUB. Une seule préparation suffit : pas plus de <b>deux</b> update groups IPv4 sur HUB, stade compris. Ils continuent de recevoir tout, avec un MED de 10.</li><li>Sur HUB et STADE, les copies de <code>soft-reconfiguration inbound</code> disparaissent partout où le voisin sait refaire son envoi (<i>route refresh</i>). VIEUX est un IOS 12.2 qui ne sait pas : garde celle-là.</li><li>Seuls HUB et STADE se configurent. Sauvegarde.</li></ul>',
  routers: {
    HUB: { ifs: { 'Gi0/0/0': lk(1, 1, 'Stade'), 'Gi0/0/1': lk(2, 1, 'Club A'), 'Gi0/0/2': lk(3, 1, 'Club B'), 'Gi0/0/3': lk(4, 1, 'Ancien site'), Lo0: lo(1), Lo10: DCI }, cfg: Array.from({ length: 24 }, (_, i) => `ip route 198.18.${i + 1}.0 255.255.255.0 null0\n`).join('') + Array.from({ length: 6 }, (_, i) => `ipv6 route 2001:db8:a${i + 1}::/48 null0\n`).join('') + ['CLUBA', 'CLUBB', 'VIEUX'].map(x => `route-map OUT-${x} permit 10\n set metric 10\n`).join('') + bgp(65001, L4(1)) + nb('10.0.1.2', 65010) + nb('2001:db8:1:1::2', 65010) + nb('10.0.2.2', 65101) + nb('10.0.3.2', 65102) + nb('10.0.4.2', 65103) + ' address-family ipv4\n  redistribute static\n  network 203.0.113.0\n exit-address-family\n address-family ipv6\n  redistribute static\n exit-address-family\n' + fam(4, [], [['10.0.1.2', 'soft-reconfiguration inbound'], ['10.0.2.2', 'soft-reconfiguration inbound', 'route-map OUT-CLUBA out'], ['10.0.3.2', 'soft-reconfiguration inbound', 'route-map OUT-CLUBB out'], ['10.0.4.2', 'soft-reconfiguration inbound', 'route-map OUT-VIEUX out']]) + fam(6, [], [['2001:db8:1:1::2', 'soft-reconfiguration inbound']]) },
    STADE: { ifs: { 'Gi0/0/0': lk(1, 2, 'Vers HUB'), Lo1: { ip: '172.16.10.1/24', ip6: '2001:db8:110::1/48', desc: 'Stade' } }, cfg: 'ip prefix-list UTILE seq 5 permit 203.0.113.0/24\nip prefix-list UTILE seq 10 permit 198.18.7.0/24\nip prefix-list UTILE seq 15 permit 198.18.12.0/24\nipv6 prefix-list UTILE6 seq 5 permit 2001:db8:a2::/48\n' + bgp(65010, '172.16.10.1') + nb('10.0.1.1', 65001) + nb('2001:db8:1:1::1', 65001) + fam(4, ['172.16.10.0 mask 255.255.255.0'], [['10.0.1.1', 'soft-reconfiguration inbound', 'prefix-list UTILE in']]) + fam(6, ['2001:db8:110::/48'], [['2001:db8:1:1::1', 'soft-reconfiguration inbound', 'prefix-list UTILE6 in']]) },
    ...Object.fromEntries([['CLUBA', 2, 65101], ['CLUBB', 3, 65102], ['VIEUX', 4, 65103]].map(([x, n, as]) => [x, { ro: true, old: x === 'VIEUX', ifs: { 'Gi0/0/0': lk(n, 2), Lo1: { ip: `172.16.${n}.1/24` } }, cfg: bgp(as, `172.16.${n}.1`) + nb(`10.0.${n}.1`, 65001) + fam(4, [`172.16.${n}.0 mask 255.255.255.0`], [[`10.0.${n}.1`]]) }])),
  },
  links: [['HUB:Gi0/0/0', 'STADE:Gi0/0/0', 'nolbl'], ['HUB:Gi0/0/1', 'CLUBA:Gi0/0/0', 'nolbl'], ['HUB:Gi0/0/2', 'CLUBB:Gi0/0/0', 'nolbl'], ['HUB:Gi0/0/3', 'VIEUX:Gi0/0/0', 'nolbl']], pos: { STADE: [110, 150], HUB: [350, 150], CLUBA: [620, 50], CLUBB: [620, 150], VIEUX: [620, 250] }, side: { CLUBA: 'r', CLUBB: 'r', VIEUX: 'r' },
  ases: [box('AS 65010', 30, 80, 160, 150, 'a2'), box('AS 65001 · Aurora', 260, 80, 190, 150, 'a0')], tag: { STADE: 'garde peu', HUB: 'toute la table', CLUBA: 'AS 65101', CLUBB: 'AS 65102', VIEUX: 'IOS 12.2' },
  objectives: [
    { t: 'STADE ne reçoit plus aucune route inutile en IPv4, et en garde exactement quatre, 198.18.24.0/24 comprise', c: (L, A) => A.denied(L, 'STADE', '10.0.1.1') === 0 && same(L.c.tbl['STADE/4'] ? Object.entries(L.c.tbl['STADE/4']).filter(([, e]) => e.list.some(x => x.from === '10.0.1.1')).map(e => e[0]) : [], [DC, '198.18.7.0/24', '198.18.12.0/24', '198.18.24.0/24']) },
    { t: 'En IPv6 non plus : seule 2001:db8:a2::/48 arrive', c: (L, A) => A.denied(L, 'STADE', '2001:DB8:1:1::1', '6') === 0 && same(sent(A, L, 'HUB', '2001:DB8:1:1::2', '6'), ['2001:DB8:A2::/48']) },
    { t: 'Le filtre du stade est toujours chez lui, à jour chez HUB, et HUB n\'a aucun filtre écrit pour lui', c: (L, A) => [['10.0.1.1', '10.0.1.2', '4'], ['2001:DB8:1:1::1', '2001:DB8:1:1::2', '6']].every(([s, h, f]) => { const x = A.af(L, 'STADE', s, f), y = A.af(L, 'HUB', h, f); return !!x.plIn && !!L.R.STADE.pl[x.plIn] && A.orf(L, 'STADE', s, f) && !y.plOut && !y.rmOut && !y.flOut && !y.dlOut; }) },
    { t: 'HUB n\'a plus que deux update groups IPv4 au maximum, pour quatre voisins', c: (L, A) => { const g = A.groups(L, 'HUB'); return g.length <= 2 && g.flat().length === 4; } },
    { t: 'Plus de copie d\'entrée là où route refresh existe ; celle de VIEUX est gardée', c: (L, A) => !A.af(L, 'STADE', '10.0.1.1').sri && !A.af(L, 'STADE', '2001:DB8:1:1::1', '6').sri && ['10.0.1.2', '10.0.2.2', '10.0.3.2'].every(ip => !A.af(L, 'HUB', ip).sri) && !A.af(L, 'HUB', '2001:DB8:1:1::2', '6').sri && !!A.af(L, 'HUB', '10.0.4.2').sri },
    { t: 'CLUBA, CLUBB et VIEUX reçoivent toujours les 25 réseaux d\'Aurora, MED 10 ; HUB et STADE sont sauvegardés', c: (L, A) => [['CLUBA', 2], ['CLUBB', 3], ['VIEUX', 4]].every(([r, n]) => { const l = Object.values(L.c.tbl[r + '/4'] || {}).flatMap(e => e.list).filter(x => x.from === `10.0.${n}.1` && x.as.length === 1); return l.length === 25 && l.every(x => x.med === 10); }) && A.saved(L, 'HUB', 'STADE') },
  ],
  hints: ['Mesure avant de changer. Sur STADE : <code>show ip bgp neighbors 10.0.1.1 | include prefix-list|Total|Current</code>. Sur HUB : <code>show ip bgp update-group</code>. Note les chiffres.', 'Le filtre doit rester chez STADE, et le tri se faire chez HUB : c\'est la définition d\'<b>ORF</b>. Qui envoie sa liste ? Qui accepte de la recevoir ? Une fois par famille.', 'Après avoir ajouté 198.18.24.0/24 à UTILE, <code>clear … soft in</code> ne suffit pas : HUB filtre toujours avec l\'ancienne liste. Il faut la lui <b>repousser</b>. Pour les update groups : ce qui compte est la politique de sortie, nom de route-map compris.', 'STADE : <code>neighbor 10.0.1.1 capability orf prefix-list send</code> ; HUB : <code>neighbor 10.0.1.2 capability orf prefix-list receive</code>. Puis <code>clear ip bgp 10.0.1.1 in prefix-filter</code>. Une seule route-map OUT-CLUBS sur les trois autres voisins. Et <code>no neighbor … soft-reconfiguration inbound</code>, sauf pour 10.0.4.2.'],
  solutionSteps: ['Mesure de départ : 25 routes IPv4 et 5 routes IPv6 reçues pour rien par STADE ; quatre update groups sur HUB.', 'ORF : STADE envoie (send) sa prefix-list d\'entrée, HUB l\'accepte (receive) et l\'applique à ses envois. Changer cette capacité relance la session : on le fait hors match.', 'UTILE gagne 198.18.24.0/24, puis <code>clear ip bgp 10.0.1.1 in prefix-filter</code> repousse la liste à HUB.', 'Trois route-maps identiques aux noms différents font trois groupes. Une seule, partagée, en fait un : HUB prépare une fois et réplique.', 'La copie de soft-reconfiguration ne sert plus : tous les voisins récents savent refaire leur envoi. VIEUX ne sait pas, il garde la sienne.', 'Mesure d\'arrivée : 0 refusée, deux groupes.'],
  solution: {
    STADE: `enable
show ip bgp neighbors 10.0.1.1 | include prefix-list|Current
configure terminal
ip prefix-list UTILE seq 20 permit 198.18.24.0/24
router bgp 65010
address-family ipv4
no neighbor 10.0.1.1 soft-reconfiguration inbound
neighbor 10.0.1.1 capability orf prefix-list send
address-family ipv6
no neighbor 2001:db8:1:1::1 soft-reconfiguration inbound
neighbor 2001:db8:1:1::1 capability orf prefix-list send
end
clear ip bgp 10.0.1.1 in prefix-filter
write memory`,
    HUB: `enable
show ip bgp update-group
configure terminal
route-map OUT-CLUBS permit 10
set metric 10
router bgp 65001
address-family ipv4
neighbor 10.0.1.2 capability orf prefix-list receive
no neighbor 10.0.1.2 soft-reconfiguration inbound
neighbor 10.0.2.2 route-map OUT-CLUBS out
no neighbor 10.0.2.2 soft-reconfiguration inbound
neighbor 10.0.3.2 route-map OUT-CLUBS out
no neighbor 10.0.3.2 soft-reconfiguration inbound
neighbor 10.0.4.2 route-map OUT-CLUBS out
address-family ipv6
neighbor 2001:db8:1:1::2 capability orf prefix-list receive
no neighbor 2001:db8:1:1::2 soft-reconfiguration inbound
exit
exit
no route-map OUT-CLUBA
no route-map OUT-CLUBB
no route-map OUT-VIEUX
end
clear ip bgp * soft out
show ip bgp neighbors 10.0.1.2 received prefix-filter
show ip bgp update-group
write memory`,
  }, solOrder: ['STADE', 'HUB'],
},
// ==================================================================== 7. panne : fusion, reflectors, agrégat
{ id: 'ccibgp-7', n: 7, title: 'La fusion', level: 'Avancé', mins: 38,
  brief: '<p>Aurora a absorbé le club <b>Boréal</b>. Cette nuit, Sofiane a fait passer son routeur <b>B1</b> de l\'AS 65020 à l\'AS <b>65001</b>, et l\'a relié aux route reflectors RR1 et RR2. Ce matin, Thomas : « Le client de Boréal, <b>CLI</b>, ne joint plus notre datacenter en IPv4. Et Internet ne le voit plus du tout, ni en IPv4 ni en IPv6. »</p><p>Karim ajoute : « Et je veux pouvoir <b>éteindre un reflector</b>, n\'importe lequel, sans que personne le remarque. »</p><ul><li>CLI (AS 65100) ne changera rien : pour lui, son voisin reste l\'<b>AS 65020</b>. Lecture seule, comme ISP.</li><li>L\'opérateur n\'accepte que les chemins <code>65001</code> et <code>65001 65100</code>.</li><li>CLI ne reçoit d\'Aurora que le <b>résumé</b> 203.0.112.0/22 et Internet : ce filtre ne change pas.</li><li>RR1 et RR2 gardent le même cluster-id. Pas de session directe entre B1 et R3. Pas de route statique.</li><li>RR2 utilise des peer templates : sers-t\'en. Sauvegarde ce que tu modifies.</li></ul>',
  routers: {
    RR1: { ifs: { 'Gi0/0/0': lk(14, 1, 'Vers B1'), 'Gi0/0/1': lk(13, 1, 'Vers R3'), 'Gi0/0/2': lk(12, 1, 'Vers RR2'), Lo0: lo(1) }, cfg: igp('gi0/0/0', 'gi0/0/1', 'gi0/0/2', 'lo0') + bgp(65001, L4(1), ' bgp cluster-id 10.255.0.100\n') + ses([2, 3, 4]) + fam(4, [], [[L4(2)], [L4(3)], [L4(4)]]) + fam(6, [], [[L6(2)], [L6(3), 'route-reflector-client'], [L6(4), 'route-reflector-client']]) },
    RR2: { ifs: { 'Gi0/0/0': lk(24, 1, 'Vers B1'), 'Gi0/0/1': lk(23, 1, 'Vers R3'), 'Gi0/0/2': lk(12, 2, 'Vers RR1'), Lo0: lo(2) }, cfg: igp('gi0/0/0', 'gi0/0/1', 'gi0/0/2', 'lo0') + bgp(65001, L4(2), ' bgp cluster-id 10.255.0.100\n template peer-policy CLIENT\n  route-reflector-client\n  send-community both\n exit-peer-policy\n template peer-session INTERNE\n  remote-as 65001\n  update-source lo0\n exit-peer-session\n') + [L4(1), L6(1), L4(3), L6(3)].map(x => ` neighbor ${x} inherit peer-session INTERNE\n`).join('') + fam(4, [], [[L4(1)], [L4(3), 'inherit peer-policy CLIENT']]) + fam(6, [], [[L6(1)], [L6(3), 'inherit peer-policy CLIENT']]) },
    R3: { ifs: { 'Gi0/0/0': lk(13, 2, 'Vers RR1'), 'Gi0/0/1': lk(23, 2, 'Vers RR2'), 'Gi0/0/2': { ...I1(2), desc: 'Operateur' }, Lo0: lo(3), Lo10: DCI }, cfg: igp('gi0/0/0', 'gi0/0/1', 'lo0') + 'ipv6 route 2001:db8:1::/48 null0\n' + bgp(65001, L4(3)) + ses([1, 2]) + nb('192.0.2.1', 64500) + nb('2001:db8:f1::1', 64500) + fam(4, ['203.0.113.0'], [[L4(1), 'next-hop-self'], [L4(2), 'next-hop-self'], ['192.0.2.1']]) + fam(6, ['2001:db8:1::/48'], [[L6(1), 'next-hop-self'], [L6(2), 'next-hop-self'], ['2001:db8:f1::1']]) },
    B1: { ifs: { 'Gi0/0/0': lk(14, 2, 'Vers RR1'), 'Gi0/0/1': lk(24, 2, 'Vers RR2'), 'Gi0/0/2': { ip: '10.0.50.1/30', ip6: '2001:db8:1:50::1/64', desc: 'Client CLI' }, Lo0: lo(4) }, cfg: igp('gi0/0/0', 'gi0/0/1', 'lo0') + 'ip prefix-list VERS-CLI seq 5 permit 203.0.112.0/22\nip prefix-list VERS-CLI seq 10 permit 198.18.0.0/15 le 24\n' + bgp(65001, L4(4)) + ses([1]) + nb('10.0.50.2', 65100, 'local-as 65020') + nb('2001:db8:1:50::2', 65100, 'local-as 65020') + ' address-family ipv4\n  aggregate-address 203.0.112.0 255.255.252.0 as-set\n exit-address-family\n' + fam(4, [], [[L4(1), 'next-hop-self'], ['10.0.50.2', 'prefix-list VERS-CLI out']]) + fam(6, [], [[L6(1), 'next-hop-self'], ['2001:db8:1:50::2']]) },
    CLI: { ro: true, ifs: { 'Gi0/0/0': { ip: '10.0.50.2/30', ip6: '2001:db8:1:50::2/64' }, Lo1: { ip: '203.0.115.1/24', ip6: '2001:db8:5100::1/48' } }, cfg: bgp(65100, '203.0.115.1') + nb('10.0.50.1', 65020) + nb('2001:db8:1:50::1', 65020) + fam(4, ['203.0.115.0'], [['10.0.50.1']]) + fam(6, ['2001:db8:5100::/48'], [['2001:db8:1:50::1']]) },
    ISP: { ro: true, ifs: { 'Gi0/0/0': I1(1), Lo1: net(1) }, cfg: 'ip as-path access-list 1 permit ^65001$\nip as-path access-list 1 permit ^65001_65100$\n' + bgp(64500, '9.9.9.1') + nb('192.0.2.2', 65001) + nb('2001:db8:f1::2', 65001) + fam(4, N4([1]), [['192.0.2.2', 'filter-list 1 in']]) + fam(6, N6([1]), [['2001:db8:f1::2', 'filter-list 1 in']]) },
  },
  links: [['RR1:Gi0/0/0', 'B1:Gi0/0/0', 'nolbl'], ['RR1:Gi0/0/1', 'R3:Gi0/0/0', 'nolbl'], ['RR1:Gi0/0/2', 'RR2:Gi0/0/2', 'nolbl'], ['RR2:Gi0/0/0', 'B1:Gi0/0/1', 'nolbl'], ['RR2:Gi0/0/1', 'R3:Gi0/0/1', 'nolbl'], ['B1:Gi0/0/2', 'CLI:Gi0/0/0', 'nolbl'], ['R3:Gi0/0/2', 'ISP:Gi0/0/0', 'nolbl']],
  pos: { CLI: [70, 150], B1: [225, 150], RR1: [380, 75], RR2: [380, 225], R3: [535, 150], ISP: [690, 150] }, side: { RR1: 'a' },
  ases: [box('AS 65100', 10, 80, 120, 150, 'a2'), box('AS 65001 · Aurora', 155, 4, 450, 292, 'a0', { low: true }), box('AS 64500', 630, 80, 122, 150, 'a1')], tag: { CLI: '.115.0/24', B1: 'ex-65020', RR1: '10.255.0.1', RR2: '10.255.0.2', R3: '.113.0/24', ISP: '198.18.1.0' },
  objectives: (() => { const S4 = '203.0.115.1', S6 = '2001:DB8:5100::1', all = (A, L) => A.ping(L, 'CLI', '203.0.113.1', S4) && A.ping(L, 'CLI', '2001:db8:1:d::1', S6) && A.ping(L, 'CLI', '198.18.1.1', S4) && A.ping(L, 'CLI', '2001:db8:a1::1', S6), pth = (A, L, p) => (A.best(L, 'ISP', p) || { as: [] }).as.join(' '); return [
    { t: 'CLI joint le datacenter (203.0.113.1), par le résumé qu\'Aurora lui annonce', c: (L, A) => A.ping(L, 'CLI', '203.0.113.1', S4) && !!A.best(L, 'CLI', '203.0.112.0/22') },
    { t: 'L\'opérateur accepte 203.0.115.0/24 et 2001:db8:5100::/48, avec le chemin « 65001 65100 »', c: (L, A) => pth(A, L, '203.0.115.0/24') === '65001 65100' && pth(A, L, '2001:DB8:5100::/48') === '65001 65100' },
    { t: 'CLI et Internet se joignent dans les deux sens, en IPv4 et en IPv6', c: (L, A) => all(A, L) && A.ping(L, 'ISP', S4, '198.18.1.1') },
    { t: 'RR1 éteint : rien ne change pour CLI', c: (L, A) => all(A, A.whatIf(L, off('RR1'))) },
    { t: 'RR2 éteint : rien ne change pour CLI', c: (L, A) => all(A, A.whatIf(L, off('RR2'))) },
    { t: 'B1 est client des deux reflectors, avec le même cluster-id, sans session directe avec R3', c: (L, A) => ['RR1', 'RR2'].every(r => A.est(L, r, 'B1', '4') && A.est(L, r, 'B1', '6') && A.af(L, r, L4(4)).rrc && A.af(L, r, U6(4), '6').rrc && NS.clusterId(L.R[r]) === '10.255.0.100') && !A.est(L, 'B1', 'R3') },
    { t: 'CLI voit toujours l\'AS 65020 et ne reçoit que le résumé et Internet ; configurations sauvegardées', c: (L, A) => { const s = A.sess(L, 'CLI', '10.0.50.1'), l = sent(A, L, 'B1', '10.0.50.2', '4'); return !!s && s.st === 'Established' && !!A.af(L, 'B1', '10.0.50.2').plOut && l.length > 0 && l.every(p => p === '203.0.112.0/22' || /^198\.18\./.test(p)) && A.noStatic(L, 'RR1', 'RR2', 'R3', 'B1') && A.saved(L, 'RR1', 'RR2', 'B1'); } },
  ]; })(),
  hints: ['Deux plaintes, deux sens. Pour chacune, suis une route : 203.0.113.0/24 de R3 vers CLI, et 203.0.115.0/24 de CLI vers l\'opérateur. À quel routeur s\'arrête-t-elle ? Et pourquoi l\'IPv6 va-t-il plus loin que l\'IPv4 ?', 'RR1 réfléchit en IPv6 et pas en IPv4 : compare ses deux familles. Quand cela sera réparé, regarde le résumé chez B1 (<code>show ip bgp 203.0.112.0 255.255.252.0</code>) : que lira CLI entre les accolades ?', 'Chez R3, lis le chemin de 203.0.115.0/24 : il contient un AS de trop. <code>local-as</code> en ajoute un à l\'entrée, sauf si on lui dit de ne pas le faire. Pour la redondance, compte les sessions de B1.', 'RR1, IPv4 : <code>route-reflector-client</code> pour R3 et B1. B1 : <code>local-as 65020 no-prepend</code> dans les deux familles, l\'agrégat sans <code>as-set</code>, et deux sessions vers RR2. RR2 : B1 avec <code>inherit peer-session INTERNE</code> et <code>inherit peer-policy CLIENT</code>, dans les deux familles.'],
  solutionSteps: ['RR1 n\'a de clients qu\'en IPv6. En IPv4, une route iBGP reçue de R3 n\'est pas relayée à B1 : c\'est la règle de base de l\'iBGP.', 'Une fois 203.0.113.0/24 chez B1, le résumé naît avec <code>as-set</code> : « {65100} ». CLI y lit son propre AS et le jette. Sans <code>as-set</code>, il l\'accepte.', '<code>local-as 65020</code> ajoute 65020 aux routes <b>reçues</b> de CLI. L\'opérateur refuse « 65001 65020 65100 ». <code>no-prepend</code> suffit : CLI continue de parler à l\'AS 65020.', 'Un reflector n\'est redondant que si chaque client a <b>deux</b> sessions. On ajoute RR2 et B1, dans les deux familles, avec les templates existants.', 'Le cluster-id commun impose cette règle : RR1 et RR2 refusent les routes réfléchies par l\'autre.', 'On éprouve : couper RR1, tester depuis CLI, le rallumer, puis RR2.'],
  solution: {
    RR1: `enable
show bgp all summary
show running-config | include reflector|address-family
configure terminal
router bgp 65001
address-family ipv4
neighbor 10.255.0.3 route-reflector-client
neighbor 10.255.0.4 route-reflector-client
end
write memory`,
    RR2: `enable
show ip bgp template peer-policy
configure terminal
router bgp 65001
neighbor 10.255.0.4 inherit peer-session INTERNE
neighbor 2001:db8:1:ff::4 inherit peer-session INTERNE
address-family ipv4
neighbor 10.255.0.4 activate
neighbor 10.255.0.4 inherit peer-policy CLIENT
address-family ipv6
neighbor 2001:db8:1:ff::4 activate
neighbor 2001:db8:1:ff::4 inherit peer-policy CLIENT
end
write memory`,
    B1: `enable
show ip bgp 203.0.112.0 255.255.252.0
show ip bgp 203.0.115.0
configure terminal
router bgp 65001
neighbor 10.0.50.2 local-as 65020 no-prepend
neighbor 2001:db8:1:50::2 local-as 65020 no-prepend
neighbor 10.255.0.2 remote-as 65001
neighbor 10.255.0.2 update-source lo0
neighbor 2001:db8:1:ff::2 remote-as 65001
neighbor 2001:db8:1:ff::2 update-source lo0
address-family ipv4
no aggregate-address 203.0.112.0 255.255.252.0
aggregate-address 203.0.112.0 255.255.252.0
neighbor 10.255.0.2 activate
neighbor 10.255.0.2 next-hop-self
address-family ipv6
neighbor 2001:db8:1:ff::2 activate
neighbor 2001:db8:1:ff::2 next-hop-self
end
show ip bgp neighbors 10.0.50.2 advertised-routes
write memory`,
    ISP: 'show ip bgp\nshow bgp ipv6 unicast 2001:db8:5100::/48', CLI: 'ping 203.0.113.1 source lo1\nping 2001:db8:a1::1 source lo1',
  }, solOrder: ['RR1', 'RR2', 'B1', 'ISP', 'CLI'],
},
// ==================================================================== 8. lab blanc
{ id: 'ccibgp-8', n: 8, title: 'Section 1.5, 45 minutes', level: 'Avancé', mins: 45,
  brief: '<p><b>Lab blanc, section BGP.</b> Lis tout avant de taper. Les tâches se font dans l\'ordre que tu veux ; certaines en débloquent d\'autres. ISP1 et ISP2 ne se configurent pas.</p><ol><li><b>Incident.</b> R2 ne parle plus à RR, ni en IPv4 ni en IPv6. Le mot de passe officiel est celui de RR. Rétablis les sessions, et rends utilisables, partout dans l\'AS 65001, les routes que R2 apporte.</li><li><b>Intégration.</b> N1 porte le nouveau datacenter. Adresses et IGP sont prêts, BGP non. N1 annonce 203.0.113.0/24 et 2001:db8:1::/48, et devient client de RR dans les deux familles. Côté RR, uniquement par les <b>templates existants</b>.</li><li><b>Filiales.</b> FIL1 et FIL2 portent le même AS (65030). Leurs réseaux 203.0.114.0/24 et 203.0.115.0/24 doivent se joindre. Leur numéro d\'AS ne change pas.</li><li><b>Annonces.</b> Chaque opérateur reçoit exactement <b>203.0.112.0/22</b> et <b>2001:db8:1::/48</b>, avec le seul AS 65001 dans le chemin.</li><li><b>Chemins.</b> Entrée et sortie par ISP1 ; ISP2 en secours dans les deux sens. ISP2 honore la community 64510:80. Aucun prepend.</li><li><b>Optimisation.</b> R1 jette presque tout ce qu\'ISP1 lui envoie en IPv4. ISP1 accepte de filtrer pour toi (ORF, <i>receive</i>). R1 ne doit plus rien jeter, et sa liste d\'entrée reste en place.</li></ol><p>Contraintes : aucune route statique ajoutée, aucun <i>peer group</i>, aucune session eBGP coupée à la fin. Sauvegarde chaque routeur modifié.</p>',
  routers: {
    RR: { ifs: { 'Gi0/0/0': lk(13, 2, 'Vers R1'), 'Gi0/0/1': lk(23, 2, 'Vers R2'), 'Gi0/0/2': lk(34, 1, 'Vers N1'), Lo0: lo(3) }, cfg: igp('gi0/0/0', 'gi0/0/1', 'gi0/0/2', 'lo0') + bgp(65001, L4(3), ' template peer-policy CLIENT\n  route-reflector-client\n  send-community both\n exit-peer-policy\n template peer-session INTERNE\n  remote-as 65001\n  update-source lo0\n  password R3flet\n exit-peer-session\n') + [1, 2].flatMap(n => [L4(n), L6(n)]).map(x => ` neighbor ${x} inherit peer-session INTERNE\n`).join('') + fam(4, [], [1, 2].map(n => [L4(n), 'inherit peer-policy CLIENT'])) + fam(6, [], [1, 2].map(n => [L6(n), 'inherit peer-policy CLIENT'])) },
    R1: { ifs: { 'Gi0/0/0': lk(13, 1, 'Vers RR'), 'Gi0/0/1': { ...I1(2), desc: 'ISP1' }, 'Gi0/0/2': { ip: '10.0.61.1/30', desc: 'Filiale 1' }, Lo0: lo(1) }, cfg: igp('gi0/0/0', 'lo0') + 'ip bgp-community new-format\nip prefix-list UTILE seq 5 permit 0.0.0.0/0\nip prefix-list UTILE seq 10 permit 198.18.1.0/24\nip prefix-list FILIALE seq 5 permit 203.0.112.0/22 ge 24 le 24\n' + bgp(65001, L4(1)) + nb(L4(3), 65001, 'update-source lo0', 'password R3flet') + nb(L6(3), 65001, 'update-source lo0', 'password R3flet') + nb('192.0.2.1', 64500) + nb('2001:db8:f1::1', 64500) + nb('10.0.61.2', 65030) + fam(4, [], [[L4(3), 'next-hop-self', 'send-community'], ['192.0.2.1', 'prefix-list UTILE in'], ['10.0.61.2', 'prefix-list FILIALE out']]) + fam(6, [], [[L6(3), 'next-hop-self', 'send-community'], ['2001:db8:f1::1']]) },
    R2: { ifs: { 'Gi0/0/0': lk(23, 1, 'Vers RR'), 'Gi0/0/1': { ...I2(2), desc: 'ISP2' }, 'Gi0/0/2': { ip: '10.0.62.1/30', desc: 'Filiale 2' }, Lo0: lo(2) }, cfg: 'router ospf 1\n network 10.0.23.0 0.0.0.3 area 0\n network 10.255.0.0 0.0.255.255 area 0\ninterface gi0/0/0\n ospfv3 1 ipv6 area 0\ninterface lo0\n ospfv3 1 ipv6 area 0\n' + 'ip bgp-community new-format\nip prefix-list FILIALE seq 5 permit 203.0.112.0/22 ge 24 le 24\n' + bgp(65001, L4(2)) + nb(L4(3), 65001, 'update-source lo0', 'password Reflet') + nb(L6(3), 65001, 'update-source lo0', 'password Reflet') + nb('198.51.100.1', 64510) + nb('2001:db8:f2::1', 64510) + nb('10.0.62.2', 65030) + fam(4, [], [[L4(3), 'send-community'], ['198.51.100.1'], ['10.0.62.2', 'prefix-list FILIALE out']]) + fam(6, [], [[L6(3), 'send-community'], ['2001:db8:f2::1']]) },
    N1: { ifs: { 'Gi0/0/0': lk(34, 2, 'Vers RR'), Lo0: lo(4), Lo10: DCI }, cfg: igp('gi0/0/0', 'lo0') + 'ipv6 route 2001:db8:1::/48 null0' },
    ...Object.fromEntries([1, 2].map(n => ['FIL' + n, { ifs: { 'Gi0/0/0': { ip: `10.0.6${n}.2/30`, desc: 'Aurora' }, Lo1: { ip: `203.0.11${3 + n}.1/24`, desc: 'Filiale ' + n } }, cfg: bgp(65030, `203.0.11${3 + n}.1`) + nb(`10.0.6${n}.1`, 65001) + fam(4, [`203.0.11${3 + n}.0`], [[`10.0.6${n}.1`]]) }])),
    ISP1: { ro: true, ifs: { 'Gi0/0/0': I1(1), 'Gi0/0/1': { ip: '192.0.2.129/30', ip6: '2001:db8:f3::1/64' }, Lo1: net(1) }, cfg: Array.from({ length: 20 }, (_, i) => `ip route 198.18.${i + 2}.0 255.255.255.0 null0\n`).join('') + bgp(64500, '9.9.9.1') + nb('192.0.2.2', 65001) + nb('2001:db8:f1::2', 65001) + nb('192.0.2.130', 64510) + nb('2001:db8:f3::2', 64510) + ' address-family ipv4\n  redistribute static\n exit-address-family\n' + fam(4, N4([1]), [['192.0.2.2', 'default-originate', 'capability orf prefix-list receive'], ['192.0.2.130']]) + fam(6, N6([1]), [['2001:db8:f1::2'], ['2001:db8:f3::2']]) },
    ISP2: { ro: true, ifs: { 'Gi0/0/0': I2(1), 'Gi0/0/1': { ip: '192.0.2.130/30', ip6: '2001:db8:f3::2/64' }, Lo1: net(30, 'b0') }, cfg: 'ip bgp-community new-format\nip community-list standard SECOURS permit 64510:80\nip prefix-list COURT seq 5 permit 0.0.0.0/0\nip prefix-list COURT seq 10 permit 198.18.30.0/24\nip prefix-list COURT seq 15 permit 198.18.1.0/24\nroute-map CLIENTS permit 10\n match community SECOURS\n set local-preference 80\nroute-map CLIENTS permit 20\n set local-preference 120\n' + bgp(64510, '9.9.9.2') + nb('198.51.100.2', 65001) + nb('2001:db8:f2::2', 65001) + nb('192.0.2.129', 64500) + nb('2001:db8:f3::1', 64500) + fam(4, ['198.18.30.0'], [['198.51.100.2', 'default-originate', 'route-map CLIENTS in', 'prefix-list COURT out'], ['192.0.2.129']]) + fam(6, ['2001:db8:ab0::/48'], [['2001:db8:f2::2', 'route-map CLIENTS in'], ['2001:db8:f3::1']]) },
  },
  links: [['R1:Gi0/0/0', 'RR:Gi0/0/0', 'nolbl'], ['R2:Gi0/0/0', 'RR:Gi0/0/1', 'nolbl'], ['RR:Gi0/0/2', 'N1:Gi0/0/0', 'nolbl'], ['R1:Gi0/0/1', 'ISP1:Gi0/0/0', 'nolbl'], ['R2:Gi0/0/1', 'ISP2:Gi0/0/0', 'nolbl'], ['R1:Gi0/0/2', 'FIL1:Gi0/0/0', 'nolbl'], ['R2:Gi0/0/2', 'FIL2:Gi0/0/0', 'nolbl'], ['ISP1:Gi0/0/1', 'ISP2:Gi0/0/1', 'nolbl']],
  pos: { ISP1: [96, 80], ISP2: [96, 220], R1: [270, 80], R2: [270, 220], RR: [420, 150], N1: [560, 150], FIL1: [690, 45], FIL2: [690, 245] }, side: { ISP1: 'a', R1: 'a', FIL1: 'r', FIL2: 'r' },
  ases: [box('AS 64500', 10, 6, 140, 126, 'a1', { low: true }), box('AS 64510', 10, 170, 140, 126, 'a1'), box('AS 65001', 210, 20, 400, 262, 'a0', { low: true, mid: true })], tag: { ISP1: '198.18.1.0', ISP2: '198.18.30.0', RR: 'reflector', N1: '.113.0/24', FIL1: '.114', FIL2: '.115' },
  objectives: (() => { const S = '203.0.113.1', S6 = '2001:db8:1:d::1', BL = '203.0.112.0/22'; return [
    { t: 'Tâche 1 : R2 et RR ont leurs deux sessions, et RR élit un chemin utilisable vers 198.18.30.0/24 et 2001:db8:ab0::/48', c: (L, A) => A.est(L, 'RR', 'R2', '4') && A.est(L, 'RR', 'R2', '6') && ['198.18.30.0/24', '2001:DB8:AB0::/48'].every(p => (A.best(L, 'RR', p) || {}).from) && A.nb(L, 'RR', L4(2)).pwd === 'R3flet' },
    { t: 'Tâche 2 : N1 est client de RR dans les deux familles, par les templates, et ses deux réseaux sont chez R1 et R2', c: (L, A) => A.est(L, 'RR', 'N1', '4') && A.est(L, 'RR', 'N1', '6') && [[L4(4), '4'], [U6(4), '6']].every(([ip, f]) => { const n = own(L, 'RR', ip); return n.ts === 'INTERNE' && !n.pg && n.ras == null && (L.R.RR.bgp.af[f].a[ip] || {}).tp === 'CLIENT' && A.af(L, 'RR', ip, f).rrc; }) && ['R1', 'R2'].every(r => A.best(L, r, DC) && A.best(L, r, DC6)) },
    { t: 'Tâche 3 : FIL1 et FIL2 se joignent, chacune apprenant le /24 de l\'autre, toujours dans l\'AS 65030', c: (L, A) => A.ping(L, 'FIL1', '203.0.115.1', '203.0.114.1') && !!A.best(L, 'FIL1', '203.0.115.0/24') && !!A.best(L, 'FIL2', '203.0.114.0/24') && ['FIL1', 'FIL2'].every(r => L.R[r].bgp.asn === 65030) },
    { t: 'Tâche 4 : chaque opérateur reçoit exactement 203.0.112.0/22 et 2001:db8:1::/48, chemin « 65001 »', c: (L, A) => [['R1', '192.0.2.1', '2001:DB8:F1::1'], ['R2', '198.51.100.1', '2001:DB8:F2::1']].every(([r, a, b]) => same(sent(A, L, r, a, '4'), [BL]) && same(sent(A, L, r, b, '6'), [DC6]) && [...A.adv(L, r, a), ...A.adv(L, r, b, '6')].every(x => x.as.flat().join() === '65001')) },
    { t: 'Tâche 5 : N1 sort par ISP1 et ISP2 entre par ISP1, en IPv4 et en IPv6 ; ISP2 reçoit pourtant nos annonces, avec 64510:80', c: (L, A) => A.path(L, 'N1', '198.18.1.1', S).join().endsWith('R1,ISP1') && (A.best(L, 'N1', '0.0.0.0/0') || {}).nh === L4(1) && A.path(L, 'N1', '2001:db8:a1::1', S6).join().endsWith('R1,ISP1') && [[S, '198.18.30.1'], [S6, '2001:DB8:AB0::1']].every(([d, s]) => A.path(L, 'ISP2', d, s)[0] === 'ISP1' && A.ping(L, 'ISP2', d, s)) && [[BL, '198.51.100.2'], [DC6, '2001:DB8:F2::2']].every(([p, f]) => A.paths(L, 'ISP2', p).some(x => x.from === f && x.cm.includes(comm(64510, 80)) && x.as.length === 1)) },
    { t: 'Tâche 5, secours : ISP1 éteint, N1 et la filiale 1 communiquent toujours avec ISP2, et N1 le joint aussi en IPv6', c: (L, A) => { const M = A.whatIf(L, off('ISP1')); return A.ping(M, 'N1', '198.18.30.1', S) && (A.best(M, 'N1', '0.0.0.0/0') || {}).nh === L4(2) && A.ping(M, 'N1', '2001:db8:ab0::1', S6) && A.ping(M, 'ISP2', '203.0.113.1', '198.18.30.1'); } },
    { t: 'Tâche 6 : R1 ne jette plus aucune route d\'ISP1, sa liste d\'entrée est en place et confiée à ISP1', c: (L, A) => A.denied(L, 'R1', '192.0.2.1') === 0 && !!A.af(L, 'R1', '192.0.2.1').plIn && A.orf(L, 'R1', '192.0.2.1') && got(A, L, 'R1', '192.0.2.1', '198.18.1.0/24') },
    { t: 'Rien n\'est cassé : cinq sessions eBGP IPv4 et IPv6 montées, aucun peer group, aucune statique, tout est sauvegardé', c: (L, A) => A.est(L, 'R1', 'ISP1', '4') && A.est(L, 'R1', 'ISP1', '6') && A.est(L, 'R2', 'ISP2', '4') && A.est(L, 'R2', 'ISP2', '6') && A.est(L, 'R1', 'FIL1', '4') && A.est(L, 'R2', 'FIL2', '4') && ['R1', 'R2', 'RR', 'N1'].every(r => !Object.keys((L.R[r].bgp || {}).pg || {}).length) && A.noStatic(L, 'R1', 'R2', 'RR', 'N1', 'FIL1', 'FIL2') && A.saved(L, 'R1', 'R2', 'RR', 'N1', 'FIL1', 'FIL2') },
  ]; })(),
  hints: ['Lis les six tâches et cherche les dépendances. La 1 et la 2 débloquent la 3, la 4 et la 5. La 6 est indépendante, courte, et coupe une session quelques secondes : fais-la quand tu veux, mais pas en dernier.', 'Tâche 1 : pas de NOTIFICATION, deux sessions Active, un message au journal. Une fois montées, demande à RR si le next-hop de 198.18.30.0/24 est utilisable. Tâche 3 : <code>debug ip bgp updates</code> sur FIL1, ou compte les refus dans <code>show ip bgp neighbors</code>.', 'Tâche 4 : un résumé naît là où il existe un morceau plus précis, donc sur R1 et sur R2. <code>as-set</code> ferait apparaître 65030. Tâche 5 : la local-preference se pose sur R1, dans les deux familles ; la community, sur R2, dans les deux familles aussi.', 'R2 : <code>password R3flet</code> et <code>next-hop-self</code> vers RR (IPv4 et IPv6). FIL1, FIL2 : <code>allowas-in 1</code>. R1, R2 : <code>aggregate-address 203.0.112.0 255.255.252.0</code> et une prefix-list de sortie par famille. R1 : <code>set local-preference 200</code> en entrée, <code>capability orf prefix-list send</code>. R2 : <code>set community 64510:80</code> en sortie et <code>send-community</code>.'],
  solutionSteps: ['Lecture : la 6 est isolée ; la 1 et la 2 fournissent les routes que les tâches 3 à 5 transportent.', 'Tâche 1 : « Invalid MD5 digest » au journal, puis des next-hops inaccessibles : R2 ne se met pas en next-hop vers RR.', 'Tâche 2 : sur N1, BGP complet ; sur RR, <code>inherit peer-session</code> et <code>inherit peer-policy</code>, plus <code>activate</code>. Six lignes.', 'Tâche 3 : chaque filiale lit son propre AS dans le chemin et refuse la route. <code>allowas-in 1</code> l\'autorise une fois.', 'Tâche 4 : agrégat sans <code>as-set</code> sur R1 et R2, et une prefix-list de sortie par famille. Le /22 reste local aux opérateurs : les filiales ne reçoivent que des /24.', 'Tâche 5 : local-preference 200 à l\'entrée de R1 ; 64510:80 à la sortie de R2.', 'Tâche 6 : ORF en <i>send</i> sur R1. La mesure : zéro préfixe refusé.'],
  solution: {
    R2: `enable
show bgp all summary
show logging | include MD5
configure terminal
ip prefix-list PUBLIC seq 5 permit 203.0.112.0/22
ipv6 prefix-list PUBLIC6 seq 5 permit 2001:db8:1::/48
route-map OUT-ISP2 permit 10
match ip address prefix-list PUBLIC
set community 64510:80
route-map OUT-ISP2 permit 20
match ipv6 address prefix-list PUBLIC6
set community 64510:80
router bgp 65001
neighbor 10.255.0.3 password R3flet
neighbor 2001:db8:1:ff::3 password R3flet
address-family ipv4
aggregate-address 203.0.112.0 255.255.252.0
neighbor 10.255.0.3 next-hop-self
neighbor 198.51.100.1 route-map OUT-ISP2 out
neighbor 198.51.100.1 send-community
address-family ipv6
neighbor 2001:db8:1:ff::3 next-hop-self
neighbor 2001:db8:f2::1 route-map OUT-ISP2 out
neighbor 2001:db8:f2::1 send-community
end
clear ip bgp * soft
clear bgp ipv6 unicast * soft
write memory`,
    RR: `enable
show ip bgp 198.18.30.0
configure terminal
router bgp 65001
neighbor 10.255.0.4 inherit peer-session INTERNE
neighbor 2001:db8:1:ff::4 inherit peer-session INTERNE
address-family ipv4
neighbor 10.255.0.4 activate
neighbor 10.255.0.4 inherit peer-policy CLIENT
address-family ipv6
neighbor 2001:db8:1:ff::4 activate
neighbor 2001:db8:1:ff::4 inherit peer-policy CLIENT
end
write memory`,
    N1: `enable
configure terminal
router bgp 65001
bgp router-id 10.255.0.4
no bgp default ipv4-unicast
neighbor 10.255.0.3 remote-as 65001
neighbor 10.255.0.3 update-source lo0
neighbor 10.255.0.3 password R3flet
neighbor 2001:db8:1:ff::3 remote-as 65001
neighbor 2001:db8:1:ff::3 update-source lo0
neighbor 2001:db8:1:ff::3 password R3flet
address-family ipv4
network 203.0.113.0
neighbor 10.255.0.3 activate
address-family ipv6
network 2001:db8:1::/48
neighbor 2001:db8:1:ff::3 activate
end
show bgp all summary
write memory`,
    R1: `enable
show ip bgp neighbors 192.0.2.1 | include prefix-list
configure terminal
ip prefix-list PUBLIC seq 5 permit 203.0.112.0/22
ipv6 prefix-list PUBLIC6 seq 5 permit 2001:db8:1::/48
route-map IN-ISP1 permit 10
set local-preference 200
router bgp 65001
address-family ipv4
aggregate-address 203.0.112.0 255.255.252.0
neighbor 192.0.2.1 route-map IN-ISP1 in
neighbor 192.0.2.1 prefix-list PUBLIC out
neighbor 192.0.2.1 capability orf prefix-list send
address-family ipv6
neighbor 2001:db8:f1::1 route-map IN-ISP1 in
neighbor 2001:db8:f1::1 prefix-list PUBLIC6 out
end
clear ip bgp * soft
clear bgp ipv6 unicast * soft
show ip bgp neighbors 192.0.2.1 advertised-routes
write memory`,
    FIL1: 'enable\nconfigure terminal\nrouter bgp 65030\naddress-family ipv4\nneighbor 10.0.61.1 allowas-in 1\nend\nclear ip bgp 10.0.61.1 soft in\nwrite memory\nping 203.0.115.1 source lo1',
    FIL2: 'enable\nconfigure terminal\nrouter bgp 65030\naddress-family ipv4\nneighbor 10.0.62.1 allowas-in 1\nend\nclear ip bgp 10.0.62.1 soft in\nwrite memory\nping 203.0.114.1 source lo1',
    ISP2: 'show ip bgp 203.0.112.0\ntraceroute 203.0.113.1 source lo1',
  }, solOrder: ['R2', 'RR', 'N1', 'R1', 'FIL1', 'FIL2', 'ISP2'],
},
];
G.LABS = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime — lab blanc CCIE, module Deploy, Operate and Optimize, section 1.0 n° 1 : raccorder la billetterie du stade de Lyon.
   Moteur : cours cciroute (G.CRT). Format : tools/certif/LAB.md.
   Deux VRF, deux bordures entre OSPF et EIGRP, eBGP vers la banque, une fuite d'un seul réseau. Tout est double pile. */
(function (G) {
'use strict';
const L = G.UPTIME_LAB = G.UPTIME_LAB || {}; L.ccie = L.ccie || {};
const J = (...a) => a.flat(Infinity).filter(Boolean).join('\n');
const M30 = '255.255.255.252', M24 = '255.255.255.0', V6 = 'ipv6 unicast-routing', N_ = { BILLET: 10, DIFFUS: 30 }, F = [4, 6];
const PHY = n => Array.from({ length: n }, (_, k) => 'Gi0/0/' + k);
const vrf = n => [`vrf definition ${n}`, ` rd 65000:${N_[n]}`, ' address-family ipv4', ' exit-address-family', ' address-family ipv6', ' exit-address-family'];
const inV = v => v && ` vrf forwarding ${v}`;
const lk = (v, k, end) => [` ip address 172.16.${N_[v]}.${4 * k + end} ${M30}`, ` ipv6 address 2001:db8:${N_[v]}:ff0${k}::${end}/64`]; // lien n° k, bout 1 ou 2
const lan = (v, s) => [` ip address 10.${N_[v]}.${s}.1 ${M24}`, ` ipv6 address 2001:db8:${N_[v]}:${s}::1/64`];
const itf = (n, desc, ...body) => [`interface ${n}`, ` description ${desc}`, body];
const sub = (n, desc, v, ...body) => [`interface ${n}.${N_[v]}`, ` description ${desc}`, ` encapsulation dot1q ${N_[v]}`, inV(v), body];
const lo = (n, ip, v) => [`interface loopback${n}`, inV(v), ` ip address ${ip} 255.255.255.255`];
const host = (n, r, ifn, v, s) => ({ n, r, ifn, ip: `10.${N_[v]}.${s}.10`, gw: `10.${N_[v]}.${s}.1`, ip6: `2001:db8:${N_[v]}:${s}::10`, gw6: `2001:db8:${N_[v]}:${s}::1` });
const net = (v, s) => [`10.${N_[v]}.${s}.0/24`, `2001:db8:${N_[v]}:${s}::/64`];
const SRV = net('BILLET', 1), CAISSES = net('BILLET', 2), JAUGE = net('BILLET', 5), PORTIQUES = net('BILLET', 9), API = ['198.51.100.0/24', '2001:db8:a:1::/64'];

// Bordure de Lyon : OSPF 10 vers SIEGE, EIGRP 10 vers STADE, aucune redistribution
const bordure = (wan, k, rid, os, o3) => [
  itf('gi0/0/1', 'Vers STADE', inV('BILLET'), lk('BILLET', 2 + k, 1)),
  'router ospf 10 vrf BILLET', ` router-id ${rid}`, ` network 172.16.10.${4 * (k - 1)} 0.0.0.3 area 0`, os,
  'router ospfv3 10', ' address-family ipv6 unicast vrf BILLET', `  router-id ${o3 || rid}`,
  'router eigrp AURORA', ' address-family ipv4 unicast vrf BILLET autonomous-system 10', `  network 172.16.10.${4 * (2 + k)} 0.0.0.3`,
  ' address-family ipv6 unicast vrf BILLET autonomous-system 10', `  af-interface ${wan}`, '   shutdown',
];

// ------------------------------------------------------------ lecture de l'état
const same = (S, rn) => S.R[rn].init === G.CRT.runText(S.R[rn]);          // routeur auquel on n'a pas le droit de toucher
const clean = (S, rn) => S.R[rn].startup === G.CRT.runText(S.R[rn]);      // rien de modifié sans sauvegarde
const keys = (S, A, rn, v, f, bgp) => A.table(S, rn, v, f).filter(e => e.code !== 'L' && (!bgp || e.code === 'B')).map(e => e.k);
const norm = (A, l) => l.map(p => A.pk(p).k);
const isNet = (A, v) => { const P = [`10.${N_[v]}.0.0/16`, `2001:db8:${N_[v]}::/48`, `172.16.${N_[v]}.0/24`].map(A.pk); return k => { const x = A.pk(k); return P.some(p => p.f === x.f && x.len >= p.len && G.CRT.netA(x.a, p.len) === p.a); }; };
const shut = (S, A, rn, ifn, on = true) => A.whatIf(S, M => { M.R[rn].ifs[ifn].shut = on; });
const flap = (S, A, rn, ifn) => shut(shut(S, A, rn, ifn), A, rn, ifn, false);
// Aller et retour par une seule bordure, dans les deux familles
const only = (S, A, a, b, yes, no) => F.every(f => { const x = A.flow(S, a, b, { f }); return x.ok && [x.path, x.ret].every(p => p.includes(yes) && !p.includes(no)); });
// Un seul chemin installé, et non un partage de charge dont le hachage tomberait du bon côté
const solo = (S, A) => API.every(p => A.via(S, 'STADE', '', p).join() === 'LYON1') && CAISSES.every(p => A.via(S, 'SIEGE', 'BILLET', p).join() === 'LYON1');
const direct = (S, A) => ['LYON1', 'LYON2'].every(r => PORTIQUES.every(p => A.src(S, r, 'BILLET', p) === 'eigrp 10'));
const back = (S, A, rn) => [...API, ...SRV].some(p => A.inj(S, rn, 'ospf 10', 'BILLET', p)); // une route d'OSPF rendue à OSPF
const plain = S => Object.values(S.R).every(r => !r.routes.length && !r.lpol && !r.lpol6 && Object.values(r.ifs).every(i => !i.pol && !i.pol6));

L.ccie['doo-net-1'] = {
  title: 'Lyon, la billetterie d\'abord',
  engine: 'cciroute',
  build: () => ({
    brief: '<p>Le stade de Lyon ouvre dans six semaines. Ses bâtiments ont déjà un cœur de réseau, <b>STADE</b>, qui parle EIGRP. Aurora y a posé deux routeurs de bordure : <b>LYON1</b>, relié au siège par la fibre de l\'opérateur <b>METRO</b>, et <b>LYON2</b>, relié par une radio.</p>'
      + '<p>Sofiane, qui a préparé LYON1 : « Je suis parti d\'une copie de la configuration de SIEGE. La fibre est allumée et la régie vidéo marche. Mais la billetterie, elle, n\'échange rien par la fibre. »</p>'
      + '<ul><li>VRF <b>BILLET</b> : OSPFv2 et OSPFv3, processus <b>10</b>, area 0, entre SIEGE et les bordures ; EIGRP <b>10</b> (nom AURORA) entre les bordures et STADE ; eBGP entre SIEGE (<b>AS 65000</b>) et <b>BANQUE</b> (AS 65030).</li>'
      + '<li>VRF <b>DIFFUS</b> : EIGRP <b>30</b> entre SIEGE et LYON1.</li></ul>'
      + '<p><b>Contraintes, valables pour toute la section</b></p><ul><li>STADE, BANQUE et METRO appartiennent à d\'autres équipes : consultation seulement.</li><li>Ni route statique, ni policy-based routing.</li><li>L\'opérateur prévient : la fibre a des micro-coupures normales de <b>150 ms</b>. Elles ne doivent rien faire tomber.</li><li>SIEGE, LYON1 et LYON2 sont sauvegardés à la fin.</li></ul>'
      + '<p><b>Liens</b></p><ul>'
      + '<li>SIEGE (.1) – LYON1 (.2), fibre, Gi0/0/0.10 :<br><code>172.16.10.0/30</code><br><code>2001:db8:10:ff00::/64</code></li>'
      + '<li>SIEGE (.5) – LYON2 (.6), radio, coût 100 :<br><code>172.16.10.4/30</code><br><code>2001:db8:10:ff01::/64</code></li>'
      + '<li>SIEGE (.9) – BANQUE (.10) :<br><code>172.16.10.8/30</code><br><code>2001:db8:10:ff02::/64</code></li>'
      + '<li>LYON1 (.13) – STADE (.14) :<br><code>172.16.10.12/30</code><br><code>2001:db8:10:ff03::/64</code></li>'
      + '<li>LYON2 (.17) – STADE (.18) :<br><code>172.16.10.16/30</code><br><code>2001:db8:10:ff04::/64</code></li>'
      + '<li>SIEGE (.1) – LYON1 (.2), DIFFUS, Gi0/0/0.30 :<br><code>172.16.30.0/30</code><br><code>2001:db8:30:ff00::/64</code></li></ul>'
      + '<p><b>Postes</b> (adresses en .10 et ::10)</p><ul>'
      + '<li>SRV-BIL, siège, BILLET :<br><code>10.10.1.0/24</code><br><code>2001:db8:10:1::/64</code></li>'
      + '<li>JAUGE, siège, BILLET :<br><code>10.10.5.0/24</code><br><code>2001:db8:10:5::/64</code></li>'
      + '<li>CAISSE, Lyon, BILLET :<br><code>10.10.2.0/24</code><br><code>2001:db8:10:2::/64</code></li>'
      + '<li>PORTIQUE, Lyon, BILLET :<br><code>10.10.9.0/24</code><br><code>2001:db8:10:9::/64</code></li>'
      + '<li>API, chez BANQUE, BILLET :<br><code>198.51.100.0/24</code><br><code>2001:db8:a:1::/64</code></li>'
      + '<li>NVR, siège, DIFFUS :<br><code>10.30.1.0/24</code><br><code>2001:db8:30:1::/64</code></li>'
      + '<li>REGIE, Lyon, DIFFUS :<br><code>10.30.2.0/24</code><br><code>2001:db8:30:2::/64</code></li></ul>',
    routers: {
      SIEGE: { phy: PHY(6), cfg: J(vrf('BILLET'), vrf('DIFFUS'), V6, lo(10, '10.255.10.1', 'BILLET'), lo(30, '10.255.30.1', 'DIFFUS'),
        sub('gi0/0/0', 'Fibre vers LYON1', 'BILLET', lk('BILLET', 0, 1), ' ip ospf network point-to-point', ' ospfv3 10 ipv6 area 0'), sub('gi0/0/0', 'Fibre vers LYON1', 'DIFFUS', lk('DIFFUS', 0, 1)),
        itf('gi0/0/1', 'Radio vers LYON2', inV('BILLET'), lk('BILLET', 1, 1), ' ip ospf cost 100', ' ospfv3 10 ipv6 area 0', ' ospfv3 cost 100'), itf('gi0/0/2', 'Vers BANQUE', inV('BILLET'), lk('BILLET', 2, 1)),
        itf('gi0/0/3', 'Serveurs de billetterie', inV('BILLET'), lan('BILLET', 1), ' ospfv3 10 ipv6 area 0'), itf('gi0/0/4', 'Comptage des spectateurs', inV('BILLET'), lan('BILLET', 5)), itf('gi0/0/5', 'Enregistreurs video', inV('DIFFUS'), lan('DIFFUS', 1)),
        'router ospf 10 vrf BILLET', ' router-id 10.255.10.1', ' passive-interface gi0/0/3', ' network 172.16.10.0 0.0.0.7 area 0', ' network 10.10.1.0 0.0.0.255 area 0', ' redistribute bgp 65000',
        'router ospfv3 10', ' address-family ipv6 unicast vrf BILLET', '  router-id 10.255.10.1', '  passive-interface gi0/0/3', '  redistribute bgp 65000',
        'router eigrp AURORA', ' address-family ipv4 unicast vrf DIFFUS autonomous-system 30', '  network 172.16.30.0 0.0.0.3', '  network 10.30.1.0 0.0.0.255', '  af-interface gi0/0/5', '   passive-interface', ' address-family ipv6 unicast vrf DIFFUS autonomous-system 30', '  af-interface gi0/0/5', '   passive-interface',
        'router bgp 65000', ' address-family ipv4 vrf BILLET', '  neighbor 172.16.10.10 remote-as 65030', '  neighbor 172.16.10.10 activate', '  redistribute ospf 10',
        ' address-family ipv6 vrf BILLET', '  neighbor 2001:db8:10:ff02::2 remote-as 65030', '  neighbor 2001:db8:10:ff02::2 activate', '  redistribute ospf 10 include-connected') },
      LYON1: { phy: PHY(3), cfg: J(vrf('BILLET'), vrf('DIFFUS'), V6, lo(10, '10.255.10.2', 'BILLET'), lo(30, '10.255.30.2', 'DIFFUS'),
        sub('gi0/0/0', 'Fibre vers SIEGE', 'BILLET', lk('BILLET', 0, 2), ' ip ospf hello-interval 5', ' ospfv3 10 ipv6 area 0'), sub('gi0/0/0', 'Fibre vers SIEGE', 'DIFFUS', lk('DIFFUS', 0, 2)), itf('gi0/0/2', 'Regie video', inV('DIFFUS'), lan('DIFFUS', 2)),
        bordure('gi0/0/0.10', 1, '10.255.10.2', [], '10.255.10.1'),
        ' address-family ipv4 unicast vrf DIFFUS autonomous-system 30', '  network 172.16.30.0 0.0.0.3', '  network 10.30.2.0 0.0.0.255', '  af-interface gi0/0/2', '   passive-interface', ' address-family ipv6 unicast vrf DIFFUS autonomous-system 30', '  af-interface gi0/0/2', '   passive-interface') },
      LYON2: { phy: PHY(2), cfg: J(vrf('BILLET'), V6, lo(10, '10.255.10.3', 'BILLET'), itf('gi0/0/0', 'Radio vers SIEGE', inV('BILLET'), lk('BILLET', 1, 2), ' ip ospf cost 100', ' ospfv3 10 ipv6 area 0', ' ospfv3 cost 100'), bordure('gi0/0/0', 2, '10.255.10.3', [])) },
      STADE: { phy: PHY(4), cfg: J(V6, lo(0, '10.255.10.4'), itf('gi0/0/0', 'Vers LYON1', lk('BILLET', 3, 2)), itf('gi0/0/1', 'Vers LYON2', lk('BILLET', 4, 2)), itf('gi0/0/2', 'Caisses', lan('BILLET', 2)), itf('gi0/0/3', 'Portiques', lan('BILLET', 9)),
        'route-map PORTIQUES permit 10', ' match interface gi0/0/3',
        'router eigrp STADE', ' address-family ipv4 unicast autonomous-system 10', '  network 172.16.10.12 0.0.0.3', '  network 172.16.10.16 0.0.0.3', '  network 10.10.2.0 0.0.0.255', '  af-interface gi0/0/2', '   passive-interface', '  topology base', '   redistribute connected route-map PORTIQUES',
        ' address-family ipv6 unicast autonomous-system 10', '  af-interface gi0/0/2', '   passive-interface', '  af-interface gi0/0/3', '   shutdown', '  topology base', '   redistribute connected route-map PORTIQUES') },
      BANQUE: { phy: PHY(2), cfg: J(V6, lo(0, '203.0.113.30'), itf('gi0/0/0', 'Vers Aurora', lk('BILLET', 2, 2)), itf('gi0/0/1', 'Services', ` ip address 198.51.100.1 ${M24}`, ' ipv6 address 2001:db8:a:1::1/64'),
        'router bgp 65030', ' neighbor 172.16.10.9 remote-as 65000', ' neighbor 2001:db8:10:ff02::1 remote-as 65000', ' address-family ipv4', '  network 198.51.100.0', ' address-family ipv6', '  neighbor 2001:db8:10:ff02::1 activate', '  network 2001:db8:a:1::/64') },
      METRO: { sw: true, phy: ['Gi1/0/1', 'Gi1/0/2', 'Te1/1/1'], cfg: J('hostname METRO', 'interface gi1/0/1', ' description Aurora siege', 'interface gi1/0/2', ' description Aurora Lyon', 'interface te1/1/1', ' description Coeur operateur') },
    },
    links: [['SIEGE:Gi0/0/0', 'LYON1:Gi0/0/0', { via: 'METRO', a: 'Gi1/0/1', b: 'Gi1/0/2', t: 'Te1/1/1', gap: 150, lab: '' }], ['SIEGE:Gi0/0/1', 'LYON2:Gi0/0/0', { lab: 'radio' }], ['SIEGE:Gi0/0/2', 'BANQUE:Gi0/0/0', { lab: '' }], ['LYON1:Gi0/0/1', 'STADE:Gi0/0/0', { lab: '' }], ['LYON2:Gi0/0/1', 'STADE:Gi0/0/1', { lab: '' }]],
    vc: { BILLET: 1, DIFFUS: 2 }, tag: { SIEGE: 'AS 65000', BANQUE: 'AS 65030' },
    hosts: [{ n: 'API', r: 'BANQUE', ifn: 'Gi0/0/1', ip: '198.51.100.10', gw: '198.51.100.1', ip6: '2001:db8:a:1::10', gw6: '2001:db8:a:1::1' }, host('SRV-BIL', 'SIEGE', 'Gi0/0/3', 'BILLET', 1), host('JAUGE', 'SIEGE', 'Gi0/0/4', 'BILLET', 5), host('NVR', 'SIEGE', 'Gi0/0/5', 'DIFFUS', 1),
      host('REGIE', 'LYON1', 'Gi0/0/2', 'DIFFUS', 2), host('CAISSE', 'STADE', 'Gi0/0/2', 'BILLET', 2), host('PORTIQUE', 'STADE', 'Gi0/0/3', 'BILLET', 9)],
    pos: { BANQUE: [120, 70], SIEGE: [255, 150], METRO: [385, 75], LYON1: [505, 75], LYON2: [505, 225], STADE: [625, 150] },
    hpos: { API: [40, 25], 'SRV-BIL': [70, 150], JAUGE: [110, 235], NVR: [255, 260], REGIE: [625, 30], CAISSE: [715, 85], PORTIQUE: [710, 230] },
    firstWindow: 'topo',
    objectives: [
      { t: 'Panne. Rétablis la billetterie sur la fibre : LYON1 apprend le réseau de SRV-BIL par la fibre, en OSPFv2 et en OSPFv3. Les temporisateurs d\'OSPF y restent ceux par défaut (10 et 40 secondes).', pts: 6, pt: '1.4.a', see: 'cciigp',
        why: 'Trois fautes. En IPv4, `hello-interval 5` sur LYON1 empêchait le voisinage et cachait la suivante : `ip ospf network point-to-point` d\'un seul côté, qui donne un voisin FULL mais aucune route. En IPv6, LYON1 portait le router-id de SIEGE, recopié avec la configuration.',
        c: (S, A) => ['ospf', 'o3'].every(p => A.adj(S, 'LYON1', 'Gi0/0/0.10', p)?.st === 'FULL') && SRV.every(p => { const e = A.rib(S, 'LYON1', 'BILLET', p); return !!e && e.src === 'ospf 10' && e.ifn === 'Gi0/0/0.10'; })
          && ['SIEGE', 'LYON1'].every(r => { const i = S.R[r].ifs['Gi0/0/0.10']; return [i.os, i.o3].every(o => G.CRT.osHello(i, o) === 10 && G.CRT.osDead(i, o) === 40); }) },
      { t: 'Construction. CAISSE joint API et SRV-BIL, PORTIQUE joint SRV-BIL, en IPv4 et en IPv6. EIGRP reste le seul protocole de STADE, OSPF le seul entre SIEGE et Lyon.', pts: 6, pt: '1.2.h', see: 'cciroute',
        why: 'Les bordures redistribuent OSPF 10 et EIGRP 10 l\'un dans l\'autre, avec une métrique à cinq valeurs vers EIGRP. Il fallait aussi `capability vrf-lite` sur les bordures, sinon elles ignorent les routes venues de BGP, et `match internal external` dans BGP sur SIEGE, car Lyon y arrive en externe.',
        c: (S, A) => plain(S) && A.both(S, 'CAISSE', 'API') && A.both(S, 'CAISSE', 'SRV-BIL') && A.both(S, 'PORTIQUE', 'SRV-BIL') && F.every(f => keys(S, A, 'STADE', '', f).length && A.table(S, 'STADE', '', f).every(e => 'CL'.includes(e.code) || e.src === 'eigrp 10'))
          && !S.c.adj.some(j => [j.a, j.b].includes('SIEGE') && [j.a, j.b].some(x => /^LYON/.test(x)) && j.vrf === 'BILLET' && !['ospf', 'o3'].includes(j.pr)) },
      { t: 'Les deux bordures sont actives, mais la radio n\'est qu\'un secours : entre CAISSE et API, l\'aller et le retour passent par LYON1. Si le port fibre de SIEGE tombe, tout passe par LYON2. Dans les deux familles.', pts: 3, pt: '1.3.b', see: 'cciigp',
        why: 'Au retour, SIEGE choisit la fibre grâce au coût OSPF. À l\'aller, STADE compare les métriques données à la redistribution : celle de LYON2 doit être moins bonne, par exemple avec un délai plus grand.',
        c: (S, A) => solo(S, A) && only(S, A, 'CAISSE', 'API', 'LYON1', 'LYON2') && only(shut(S, A, 'SIEGE', 'Gi0/0/0'), A, 'CAISSE', 'API', 'LYON2', 'LYON1') },
      { t: 'Chaque bordure annonce les portiques à SIEGE et les joint par STADE en EIGRP, jamais en passant par le siège. Aucune route venue d\'OSPF n\'est rendue à OSPF. Tout cela reste vrai pendant une coupure de la fibre et après le retour de n\'importe quel lien.', pts: 4, pt: '1.2.g', see: 'cciroute',
        why: 'Les portiques sont des routes EIGRP externes (170) : une bordure préfère leur copie OSPF (110) annoncée par l\'autre. Chaque redistribution pose un tag, la redistribution inverse le refuse, et un `distribute-list route-map … in` écarte de la table les copies OSPF marquées.',
        c: (S, A) => { const ok = M => direct(M, A) && ['LYON1', 'LYON2'].every(r => PORTIQUES.every(p => A.inj(M, r, 'ospf 10', 'BILLET', p)) && !back(M, A, r)), cut = shut(S, A, 'SIEGE', 'Gi0/0/0');
          return ok(S) && ok(cut) && ok(shut(cut, A, 'SIEGE', 'Gi0/0/0', false)) && [['SIEGE', 'Gi0/0/1'], ['STADE', 'Gi0/0/0'], ['STADE', 'Gi0/0/1']].every(([r, i]) => ok(flap(S, A, r, i))); } },
      { t: 'BANQUE n\'apprend d\'Aurora que deux réseaux par famille : celui de SRV-BIL et, une fois Lyon raccordé, celui de CAISSE. Rien d\'autre.', pts: 2, pt: '1.5.c', see: 'ccibgp',
        why: 'Une prefix-list en sortie par famille, sur chaque voisin eBGP de SIEGE. Sans elle, BANQUE reçoit les liens d\'interconnexion, puis les portiques et tout ce que les autres tâches ajoutent à BGP.',
        c: (S, A) => F.every(f => { const k = keys(S, A, 'BANQUE', '', f, true), i = f === 4 ? 0 : 1; return k.includes(A.pk(SRV[i]).k) && k.every(x => norm(A, [SRV[i], CAISSES[i]]).includes(x)); }) },
      { t: 'La fibre meurt en silence chez l\'opérateur, sans qu\'aucun port tombe : 900 ms plus tard, CAISSE joint encore API dans les deux familles. La fibre doit aussi suffire seule, radio coupée.', pts: 3, pt: '1.2.j', see: 'cciroute',
        why: 'BFD sur la sous-interface de BILLET des deux côtés, avec OSPFv2 et OSPFv3 comme clients. L\'intervalle multiplié par trois doit dépasser les micro-coupures de 150 ms et rester sous 900 ms.',
        c: (S, A) => plain(S) && A.up(S, 'METRO', 'Te1/1/1') && A.both(shut(S, A, 'SIEGE', 'Gi0/0/1'), 'CAISSE', 'API')
          && ['SIEGE', 'LYON1'].every(r => ['ospf', 'o3'].every(p => Object.values(S.c.bfd).some(b => b.rn === r && b.ifn === 'Gi0/0/0.10' && b.st === 'Up' && b.cl.includes(p) && b.det.ms < 900)))
          && A.both(A.cut(S, 'METRO', 'Te1/1/1', 900), 'CAISSE', 'API') },
      { t: 'REGIE affiche le nombre de spectateurs : elle joint JAUGE en IPv4 et en IPv6. JAUGE reste dans BILLET. DIFFUS ne reçoit aucun autre réseau de BILLET, et aucun réseau de DIFFUS n\'apparaît dans les tables de LYON2, de STADE ni dans la VRF BILLET de LYON1.', pts: 4, pt: '1.2.f', see: 'cciroute',
        why: 'Sur SIEGE, une export map ne marque que le réseau de JAUGE, que DIFFUS importe ; BILLET importe le réseau de la régie pour le retour. EIGRP 30 et BGP se redistribuent l\'un dans l\'autre. Il restait à filtrer `redistribute bgp` dans OSPF 10, qui emportait la régie jusqu\'à Lyon.',
        c: (S, A) => { const bil = isNet(A, 'BILLET'), dif = isNet(A, 'DIFFUS'), J_ = norm(A, JAUGE);
          return plain(S) && S.R.SIEGE.ifs['Gi0/0/4'].vrf === 'BILLET' && A.both(S, 'REGIE', 'JAUGE') && ['SIEGE', 'LYON1'].every(r => F.every(f => keys(S, A, r, 'DIFFUS', f).every(k => (!bil(k) || J_.includes(k)) && !norm(A, API).includes(k) && !/\/0$/.test(k))))
            && [['LYON1', 'BILLET'], ['LYON2', 'BILLET'], ['STADE', '']].every(([r, v]) => F.every(f => !keys(S, A, r, v, f).some(dif))); } },
      { t: 'Ne casse rien : REGIE joint NVR, SRV-BIL joint API, REGIE et NVR n\'échangent rien avec SRV-BIL, CAISSE ni API. STADE, BANQUE et METRO intacts, ni route statique ni policy-based routing, aucune modification laissée sans sauvegarde.', pts: 2, pt: '1.2.d', see: 'cciroute', keep: 1,
        why: 'Les deux VRF partagent la fibre et SIEGE, mais pas leurs routes. Une modification sans `write memory` disparaît au premier redémarrage.',
        c: (S, A) => A.both(S, 'REGIE', 'NVR') && A.both(S, 'SRV-BIL', 'API') && ['REGIE', 'NVR'].every(a => ['SRV-BIL', 'CAISSE', 'API'].every(b => A.none(S, a, b) && A.none(S, b, a)))
          && ['STADE', 'BANQUE', 'METRO'].every(r => same(S, r)) && plain(S) && ['SIEGE', 'LYON1', 'LYON2'].every(r => clean(S, r)) },
    ],
    solution: (() => {
      // Tag 110 : né dans OSPF. Tag 90 : né dans EIGRP. Une seule route-map sert aux deux familles.
      const tags = ['route-map OSPF-VERS-EIGRP deny 10', ' match tag 90', 'route-map OSPF-VERS-EIGRP permit 20', ' set tag 110', 'route-map EIGRP-VERS-OSPF deny 10', ' match tag 110', 'route-map EIGRP-VERS-OSPF permit 20', ' set tag 90', 'route-map SANS-COPIE deny 10', ' match tag 90', 'route-map SANS-COPIE permit 20'];
      const os = d => [`${d}capability vrf-lite`, `${d}redistribute eigrp 10 route-map EIGRP-VERS-OSPF`, `${d}distribute-list route-map SANS-COPIE in`];
      const eig = dly => F.flatMap(f => [` address-family ipv${f} unicast vrf BILLET autonomous-system 10`, '  topology base', `   redistribute ospf 10 metric 1000000 ${dly} 255 1 1500 route-map OSPF-VERS-EIGRP`]);
      const BFD = ' bfd interval 200 min_rx 200 multiplier 3', o3 = ['router ospfv3 10', ' address-family ipv6 unicast vrf BILLET'];
      return {
        LYON1: J('enable', 'show ip ospf neighbor', 'show ip ospf interface gi0/0/0.10', 'show logging | include OSPF', 'configure terminal', 'interface gi0/0/0.10', ' no ip ospf hello-interval', BFD, tags,
          'router ospf 10', os(' '), ' bfd all-interfaces', o3, '  router-id 10.255.10.2', os('  '), '  bfd all-interfaces', 'router eigrp AURORA', eig(10), 'end', 'write memory'),
        LYON2: J('enable', 'configure terminal', tags, 'router ospf 10', os(' '), o3, os('  '), 'router eigrp AURORA', eig(1000), 'end', 'write memory'),
        SIEGE: J('enable', 'configure terminal', 'interface gi0/0/0.10', ' no ip ospf network', BFD,
          'ip prefix-list BANQUE permit 10.10.1.0/24', 'ip prefix-list BANQUE permit 10.10.2.0/24', 'ipv6 prefix-list BANQUE6 permit 2001:db8:10:1::/64', 'ipv6 prefix-list BANQUE6 permit 2001:db8:10:2::/64',
          'ip prefix-list JAUGE permit 10.10.5.0/24', 'ipv6 prefix-list JAUGE6 permit 2001:db8:10:5::/64', 'ip prefix-list API permit 198.51.100.0/24', 'ipv6 prefix-list API6 permit 2001:db8:a:1::/64',
          'route-map EXPORT-JAUGE permit 10', ' match ip address prefix-list JAUGE', ' set extcommunity rt 65000:105', 'route-map EXPORT-JAUGE permit 20', ' match ipv6 address prefix-list JAUGE6', ' set extcommunity rt 65000:105',
          'route-map API-SEULE permit 10', ' match ip address prefix-list API', 'route-map API-SEULE permit 20', ' match ipv6 address prefix-list API6',
          'vrf definition BILLET', ' route-target import 65000:30', ' address-family ipv4', '  export map EXPORT-JAUGE', ' address-family ipv6', '  export map EXPORT-JAUGE', 'vrf definition DIFFUS', ' route-target export 65000:30', ' route-target import 65000:105',
          'router bgp 65000', ' address-family ipv4 vrf BILLET', '  neighbor 172.16.10.10 prefix-list BANQUE out', '  redistribute ospf 10 match internal external 1 external 2', '  network 10.10.5.0 mask 255.255.255.0',
          ' address-family ipv6 vrf BILLET', '  neighbor 2001:db8:10:ff02::2 prefix-list BANQUE6 out', '  redistribute ospf 10 match internal external 1 external 2 include-connected', '  network 2001:db8:10:5::/64',
          ' address-family ipv4 vrf DIFFUS', '  redistribute eigrp 30', ' address-family ipv6 vrf DIFFUS', '  redistribute eigrp 30',
          'router ospf 10', ' redistribute bgp 65000 route-map API-SEULE', ' bfd all-interfaces', o3, '  redistribute bgp 65000 route-map API-SEULE', '  bfd all-interfaces',
          'router eigrp AURORA', F.flatMap(f => [` address-family ipv${f} unicast vrf DIFFUS autonomous-system 30`, '  topology base', '   redistribute bgp 65000 metric 1000000 10 255 1 1500']),
          'end', 'show ip ospf neighbor', 'show bfd neighbors', 'show ip route vrf BILLET', 'show ipv6 route vrf DIFFUS', 'write memory'),
        STADE: J('enable', 'show ip route eigrp', 'show ipv6 route eigrp'), BANQUE: J('enable', 'show ip route bgp', 'show ipv6 route bgp'),
      };
    })(),
    solOrder: ['LYON1', 'LYON2', 'SIEGE', 'STADE', 'BANQUE'],
  }),
};
})(typeof window !== 'undefined' ? window : globalThis);

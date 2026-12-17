/* Missions BGP */
(function (G) {
'use strict';
const lines = (...a) => a.filter(Boolean).join('\n');
const ifc = (n, ip, m) => `interface ${n}\n ip address ${ip} ${m}`;
// ---------------- topologie simple R1 — ISP1
const simple = (r1bgp, isp1extra = '', r1extra = '') => ({
  R1: { ifs: { 'Gi0/0': { ip: '192.0.2.2/30' }, Lo0: { ip: '1.1.1.1/32' }, Lo1: { ip: '203.0.113.1/24' } }, cfg: lines(r1extra, r1bgp) },
  ISP1: { ifs: { 'Gi0/0': { ip: '192.0.2.1/30' }, Lo0: { ip: '9.9.9.1/32' }, Lo1: { ip: '198.18.0.1/24' } }, cfg: lines('router bgp 64500', ' bgp router-id 9.9.9.1', ' neighbor 192.0.2.2 remote-as 65001', ' network 198.18.0.0 mask 255.255.255.0', isp1extra) },
});
// ---------------- topologie multi-opérateurs
const multi = (o = {}) => ({
  R1: { ifs: { 'Gi0/0': { ip: '192.0.2.2/30' }, 'Gi0/1': { ip: '10.0.12.1/30' }, Lo0: { ip: '1.1.1.1/32' }, Lo1: { ip: '203.0.113.1/25' } }, cfg: lines('ip route 203.0.113.0 255.255.255.0 Null0', 'ip route 203.0.113.128 255.255.255.128 10.0.12.2', o.r1pre, 'router bgp 65001', ' bgp router-id 1.1.1.1', ` neighbor 192.0.2.1 remote-as 64500`, o.r1pwd ? ` neighbor 192.0.2.1 password ${o.r1pwd}` : '', ' neighbor 10.0.12.2 remote-as 65001', o.r1nhs === false ? '' : ' neighbor 10.0.12.2 next-hop-self', ' network 203.0.113.0 mask 255.255.255.0', o.r1bgp) },
  R2: { ifs: { 'Gi0/0': { ip: '198.51.100.2/30' }, 'Gi0/1': { ip: '10.0.12.2/30' }, Lo0: { ip: '2.2.2.2/32' }, Lo1: { ip: '203.0.113.129/25' } }, cfg: lines('ip route 203.0.113.0 255.255.255.0 Null0', 'ip route 203.0.113.0 255.255.255.128 10.0.12.1', o.r2pre, 'router bgp 65001', ' bgp router-id 2.2.2.2', ' neighbor 198.51.100.1 remote-as 64510', ' neighbor 10.0.12.1 remote-as 65001', ' neighbor 10.0.12.1 next-hop-self', ' network 203.0.113.0 mask 255.255.255.0', o.r2bgp) },
  ISP1: { ifs: { 'Gi0/0': { ip: '192.0.2.1/30' }, 'Gi0/1': { ip: '172.31.1.1/30' }, Lo1: { ip: '100.65.0.1/24' } }, cfg: lines('router bgp 64500', ' bgp router-id 9.9.9.1', ' neighbor 192.0.2.2 remote-as 65001', o.isp1pwd ? ` neighbor 192.0.2.2 password ${o.isp1pwd}` : '', ' neighbor 172.31.1.2 remote-as 64999', ' network 100.65.0.0 mask 255.255.255.0') },
  INET: { ifs: { 'Gi0/0': { ip: '172.31.1.2/30' }, 'Gi0/1': { ip: '172.31.2.2/30' }, Lo1: { ip: '198.18.0.1/24' } }, cfg: lines('router bgp 64999', ' bgp router-id 9.9.9.9', ' neighbor 172.31.1.1 remote-as 64500', ' neighbor 172.31.2.1 remote-as 64510', ' network 198.18.0.0 mask 255.255.255.0') },
  ISP2: { ifs: { 'Gi0/0': { ip: '198.51.100.1/30' }, 'Gi0/1': { ip: '172.31.2.1/30' }, Lo1: { ip: '100.66.0.1/24' } }, cfg: lines('router bgp 64510', ' bgp router-id 9.9.9.0', ' neighbor 198.51.100.2 remote-as 65001', ' neighbor 172.31.2.2 remote-as 64999', ' network 100.66.0.0 mask 255.255.255.0') },
});
const mLinks = [['R1:Gi0/0', 'ISP1:Gi0/0'], ['ISP1:Gi0/1', 'INET:Gi0/0'], ['INET:Gi0/1', 'ISP2:Gi0/1'], ['ISP2:Gi0/0', 'R2:Gi0/0'], ['R1:Gi0/1', 'R2:Gi0/1']];
const mPos = { R1: [210, 240], R2: [550, 240], ISP1: [210, 78], ISP2: [550, 78], INET: [380, 70] };
const mSide = { R1: 'l', ISP1: 'l', R2: 'r', ISP2: 'r' };
const mAses = [{ label: 'AS 65001 · Aurora', x: 40, y: 180, w: 680, h: 112, cls: 'a0', mid: true }, { label: 'AS 64500 · Opérateur 1', x: 40, y: 8, w: 222, h: 124, cls: 'a1' }, { label: 'AS 64510 · Opérateur 2', x: 498, y: 8, w: 222, h: 124, cls: 'a1' }, { label: 'AS 64999 · Internet', x: 284, y: 8, w: 192, h: 124, cls: 'a2', mid: true }];
const mTag = { R1: '203.0.113.0/24', R2: '203.0.113.0/24', ISP1: '100.65.0.0/24', ISP2: '100.66.0.0/24', INET: '198.18.0.0/24' };
const LP200 = 'route-map FROM-ISP1 permit 10\n set local-preference 200\nrouter bgp 65001\n neighbor 192.0.2.1 route-map FROM-ISP1 in';
const sPos = { R1: [220, 160], ISP1: [560, 160] };
const sAses = [{ label: 'AS 65001 · Aurora', x: 110, y: 70, w: 230, h: 170, cls: 'a0' }, { label: 'AS 64500 · Opérateur', x: 440, y: 70, w: 230, h: 170, cls: 'a1' }];

const LABS = [
{ id: 'bgp-1', n: 1, title: 'Première session eBGP', level: 'Fondation', mins: 12,
  brief: '<p>Aurora vient d\'obtenir son numéro d\'AS (<b>65001</b>) et son bloc public <b>203.0.113.0/24</b> (sur Lo1 de R1). L\'opérateur (AS 64500, adresse 192.0.2.1) est prêt.</p><p>Monte la session eBGP sur <b>R1</b>, annonce ton bloc, et récupère la route vers « Internet » (198.18.0.0/24).</p>',
  routers: simple(''), links: [['R1:Gi0/0', 'ISP1:Gi0/0']], pos: sPos, ases: sAses, tag: { R1: '203.0.113.0/24', ISP1: '198.18.0.0/24' },
  objectives: [
    { t: 'Session R1 ↔ ISP1 Established', c: (L, A) => A.est(L, 'R1', 'ISP1') },
    { t: 'L\'opérateur apprend 203.0.113.0/24', c: (L, A) => !!A.best(L, 'ISP1', '203.0.113.0/24') },
    { t: 'R1 installe 198.18.0.0/24 en BGP (code B)', c: (L, A) => A.rib(L, 'R1', '198.18.0.0/24')?.code === 'B' },
    { t: 'R1 joint 198.18.0.1 depuis Lo1 (vérifie avec ping)', c: (L, A) => A.ping(L, 'R1', '198.18.0.1', '203.0.113.1') },
  ],
  hints: ['<code>router bgp 65001</code>, puis <code>neighbor 192.0.2.1 remote-as 64500</code>.', 'Annonce avec <code>network 203.0.113.0 mask 255.255.255.0</code> : le préfixe doit exister à l\'identique dans la table de routage (ici, c\'est le réseau de Lo1).', 'Vérifie avec <code>show ip bgp summary</code> puis <code>show ip bgp</code>, et teste <code>ping 198.18.0.1 source lo1</code>.'],
  solution: { R1: 'enable\nconf t\nrouter bgp 65001\n bgp router-id 1.1.1.1\n neighbor 192.0.2.1 remote-as 64500\n network 203.0.113.0 mask 255.255.255.0\nend' },
},
{ id: 'bgp-2', n: 2, title: 'Pourquoi personne ne me voit ?', level: 'Fondation', mins: 15,
  brief: '<p>Aurora a obtenu un bloc plus grand : <b>203.0.112.0/23</b> (Lo1 = 203.0.112.0/24, Lo2 = 203.0.113.0/24). L\'opérateur n\'accepte <b>que le /23</b> (filtre côté opérateur).</p><p>Un stagiaire a configuré R1. La session ne monte pas, et rien n\'est annoncé. <b>Deux erreurs.</b></p>',
  routers: { R1: { ifs: { 'Gi0/0': { ip: '192.0.2.2/30' }, Lo0: { ip: '1.1.1.1/32' }, Lo1: { ip: '203.0.112.1/24' }, Lo2: { ip: '203.0.113.1/24' } }, cfg: 'router bgp 65001\n bgp router-id 1.1.1.1\n neighbor 192.0.2.1 remote-as 64501\n network 203.0.112.0 mask 255.255.254.0' },
    ISP1: { ifs: { 'Gi0/0': { ip: '192.0.2.1/30' }, Lo1: { ip: '198.18.0.1/24' } }, cfg: 'ip prefix-list AURORA-IN seq 5 permit 203.0.112.0/23\nrouter bgp 64500\n bgp router-id 9.9.9.1\n neighbor 192.0.2.2 remote-as 65001\n neighbor 192.0.2.2 prefix-list AURORA-IN in\n network 198.18.0.0 mask 255.255.255.0' } },
  links: [['R1:Gi0/0', 'ISP1:Gi0/0']], pos: sPos, ases: sAses, tag: { R1: '203.0.112.0/23', ISP1: '198.18.0.0/24' },
  objectives: [
    { t: 'Session Established', c: (L, A) => A.est(L, 'R1', 'ISP1') },
    { t: 'L\'opérateur apprend 203.0.112.0/23', c: (L, A) => !!A.best(L, 'ISP1', '203.0.112.0/23') },
    { t: 'Internet joint 203.0.113.1 (Lo2 de R1)', c: (L, A) => A.ping(L, 'ISP1', '203.0.113.1', '198.18.0.1') },
  ],
  hints: ['<code>show logging</code> : un message %BGP-3-NOTIFICATION parle de « peer in wrong AS ». Quel AS a l\'opérateur ?', '<code>network … mask …</code> n\'annonce un préfixe que s\'il existe <b>exactement</b> dans la table de routage. Le /23 n\'y est pas : seuls les deux /24 y sont.', 'Le grand classique : une route statique vers Null0 pour le bloc agrégé. <code>ip route 203.0.112.0 255.255.254.0 Null0</code>.'],
  solution: { R1: 'enable\nconf t\nrouter bgp 65001\n no neighbor 192.0.2.1 remote-as 64501\n neighbor 192.0.2.1 remote-as 64500\nip route 203.0.112.0 255.255.254.0 Null0\nend' },
},
{ id: 'bgp-3', n: 3, title: 'iBGP et le next-hop perdu', level: 'Intermédiaire', mins: 18,
  brief: '<p>Aurora ajoute un routeur de cœur, <b>R2</b> (AS 65001 aussi), qui porte 203.0.113.128/25. Les loopbacks se joignent par routes statiques. La session iBGP se fait entre loopbacks (1.1.1.1 ↔ 2.2.2.2).</p><p>Problème : R2 n\'a pas Internet. <b>Deux erreurs</b>, une par routeur.</p>',
  routers: { R1: { ifs: { 'Gi0/0': { ip: '192.0.2.2/30' }, 'Gi0/1': { ip: '10.0.12.1/30' }, Lo0: { ip: '1.1.1.1/32' }, Lo1: { ip: '203.0.113.1/25' } }, cfg: 'ip route 2.2.2.2 255.255.255.255 10.0.12.2\nip route 203.0.113.128 255.255.255.128 10.0.12.2\nip route 203.0.113.0 255.255.255.0 Null0\nrouter bgp 65001\n bgp router-id 1.1.1.1\n neighbor 192.0.2.1 remote-as 64500\n neighbor 2.2.2.2 remote-as 65001\n neighbor 2.2.2.2 update-source Lo0\n network 203.0.113.0 mask 255.255.255.0' },
    R2: { ifs: { 'Gi0/0': { ip: '10.0.12.2/30' }, Lo0: { ip: '2.2.2.2/32' }, Lo1: { ip: '203.0.113.129/25' } }, cfg: 'ip route 1.1.1.1 255.255.255.255 10.0.12.1\nrouter bgp 65001\n bgp router-id 2.2.2.2\n neighbor 1.1.1.1 remote-as 65001' },
    ISP1: { ifs: { 'Gi0/0': { ip: '192.0.2.1/30' }, Lo1: { ip: '198.18.0.1/24' } }, cfg: 'router bgp 64500\n bgp router-id 9.9.9.1\n neighbor 192.0.2.2 remote-as 65001\n network 198.18.0.0 mask 255.255.255.0' } },
  links: [['R1:Gi0/0', 'ISP1:Gi0/0'], ['R1:Gi0/1', 'R2:Gi0/0']], pos: { R2: [110, 160], R1: [370, 160], ISP1: [640, 160] }, ases: [{ label: 'AS 65001 · Aurora', x: 30, y: 60, w: 430, h: 180, cls: 'a0' }, { label: 'AS 64500 · Opérateur', x: 540, y: 60, w: 200, h: 180, cls: 'a1' }], tag: { R1: 'Lo0 1.1.1.1', R2: 'Lo0 2.2.2.2', ISP1: '198.18.0.0/24' },
  objectives: [
    { t: 'Session iBGP R1 ↔ R2 Established', c: (L, A) => A.est(L, 'R2', 'R1') },
    { t: 'Sur R2, 198.18.0.0/24 est valide et meilleur (*>)', c: (L, A) => !!A.best(L, 'R2', '198.18.0.0/24') },
    { t: 'R2 l\'installe dans sa table (B, distance 200)', c: (L, A) => A.rib(L, 'R2', '198.18.0.0/24')?.ad === 200 },
    { t: 'R2 joint 198.18.0.1 depuis Lo1 (vérifie avec ping)', c: (L, A) => A.ping(L, 'R2', '198.18.0.1', '203.0.113.129') },
  ],
  hints: ['R2 est en <b>Active</b>. Depuis quelle adresse R2 contacte-t-il 1.1.1.1 ? Et quelle adresse R1 attend-il ?', 'Côté R2 : <code>neighbor 1.1.1.1 update-source Lo0</code>.', 'Session montée mais route « inaccessible » sur R2 (<code>show ip bgp 198.18.0.0</code>) : en iBGP, le next-hop eBGP (192.0.2.1) est conservé. Côté R1 : <code>neighbor 2.2.2.2 next-hop-self</code>.'],
  solution: { R2: 'enable\nconf t\nrouter bgp 65001\n neighbor 1.1.1.1 update-source Lo0\nend', R1: 'enable\nconf t\nrouter bgp 65001\n neighbor 2.2.2.2 next-hop-self\nend' },
},
{ id: 'bgp-4', n: 4, title: 'Choisir sa sortie', level: 'Intermédiaire', mins: 15,
  brief: '<p>Aurora est maintenant raccordée à <b>deux opérateurs</b> : R1 à l\'Opérateur 1 (lien 10 Gb/s), R2 à l\'Opérateur 2 (lien 1 Gb/s de secours). Aujourd\'hui, R2 sort par l\'Opérateur 2.</p><p>La direction veut que <b>tout le trafic sortant</b> passe par l\'Opérateur 1, tant qu\'il est disponible. Utilise la <b>LOCAL_PREF</b>.</p>',
  routers: multi(), links: mLinks, pos: mPos, side: mSide, ases: mAses, tag: mTag,
  objectives: [
    { t: 'R1 reçoit les routes de l\'Opérateur 1 avec une LOCAL_PREF de 200', c: (L, A) => A.best(L, 'R1', '198.18.0.0/24')?.lp === 200 },
    { t: 'R2 choisit le chemin via R1 pour 198.18.0.0/24', c: (L, A) => A.best(L, 'R2', '198.18.0.0/24')?.from === '10.0.12.1' },
    { t: 'R2 joint Internet en passant par R1', c: (L, A) => A.ping(L, 'R2', '198.18.0.1', '203.0.113.129') && A.rib(L, 'R2', '198.18.0.0/24')?.nh === A.ip2n('10.0.12.1') },
  ],
  hints: ['La LOCAL_PREF est propagée à tous les routeurs iBGP de l\'AS ; la plus haute gagne (défaut 100).', '<code>route-map FROM-ISP1 permit 10</code> → <code>set local-preference 200</code>, puis sous BGP : <code>neighbor 192.0.2.1 route-map FROM-ISP1 in</code>.', 'Une politique ne s\'applique qu\'aux nouvelles mises à jour : <code>clear ip bgp * soft</code> sur R1.'],
  solution: { R1: 'enable\nconf t\n' + LP200 + '\nend\nclear ip bgp * soft' },
},
{ id: 'bgp-5', n: 5, title: 'Choisir son entrée', level: 'Intermédiaire', mins: 15,
  brief: '<p>La sortie passe désormais par l\'Opérateur 1. Mais <b>le trafic entrant</b> arrive encore par l\'Opérateur 2 : « Internet » (AS 64999) le préfère.</p><p>Tu ne contrôles pas les routeurs des autres AS. Rends le chemin via l\'Opérateur 2 <b>moins attractif</b> : <b>AS-path prepending</b> sur R2.</p>',
  routers: multi({ r1pre: LP200.split('\nrouter bgp')[0], r1bgp: ' neighbor 192.0.2.1 route-map FROM-ISP1 in' }), links: mLinks, pos: mPos, side: mSide, ases: mAses, tag: mTag,
  objectives: [
    { t: 'Internet (AS 64999) choisit le chemin via l\'Opérateur 1 pour 203.0.113.0/24', c: (L, A) => A.best(L, 'INET', '203.0.113.0/24')?.as[0] === 64500 },
    { t: 'L\'Opérateur 2 reçoit toujours la route d\'Aurora (secours), avec un AS_PATH allongé', c: (L, A) => A.paths(L, 'ISP2', '203.0.113.0/24').some(p => p.as[0] === 65001 && p.as.length >= 3) },
    { t: 'Internet joint 203.0.113.129 (derrière R2)', c: (L, A) => A.ping(L, 'INET', '203.0.113.129', '198.18.0.1') },
  ],
  hints: ['Regarde sur INET : <code>show ip bgp 203.0.113.0</code>. Les deux chemins ont la même longueur d\'AS_PATH ; le départage se fait plus bas dans l\'algorithme.', 'Sur R2 : <code>route-map TO-ISP2 permit 10</code> → <code>set as-path prepend 65001 65001 65001</code>.', '<code>neighbor 198.51.100.1 route-map TO-ISP2 out</code>, puis <code>clear ip bgp * soft</code>.'],
  solution: { R2: 'enable\nconf t\nroute-map TO-ISP2 permit 10\n set as-path prepend 65001 65001 65001\nrouter bgp 65001\n neighbor 198.51.100.1 route-map TO-ISP2 out\nend\nclear ip bgp * soft' },
},
{ id: 'bgp-6', n: 6, title: 'Ne deviens pas un transit', level: 'Avancé', mins: 18,
  brief: '<p>Alerte de l\'Opérateur 1 : il voit <b>100.66.0.0/24</b> (un client de l\'Opérateur 2)… via Aurora. Tes routeurs réannoncent aux opérateurs ce qu\'ils ont appris de l\'autre : Aurora est en train de devenir un <b>AS de transit</b> gratuit.</p><p>Fais en sorte qu\'Aurora n\'annonce <b>que ses propres préfixes</b>, sur ses deux sorties.</p>',
  routers: multi(), links: mLinks, pos: mPos, side: mSide, ases: mAses, tag: mTag,
  objectives: [
    { t: 'L\'Opérateur 1 ne reçoit plus aucune route d\'un autre AS via Aurora', c: (L, A) => !A.paths(L, 'ISP1', '100.66.0.0/24').some(p => p.as.includes(65001)) && !A.paths(L, 'ISP1', '198.18.0.0/24').some(p => p.as.includes(65001)) },
    { t: 'L\'Opérateur 2 non plus', c: (L, A) => !A.paths(L, 'ISP2', '100.65.0.0/24').some(p => p.as.includes(65001)) && !A.paths(L, 'ISP2', '198.18.0.0/24').some(p => p.as.includes(65001)) },
    { t: 'Les deux opérateurs reçoivent toujours 203.0.113.0/24 d\'Aurora', c: (L, A) => A.paths(L, 'ISP1', '203.0.113.0/24').some(p => p.as[0] === 65001) && A.paths(L, 'ISP2', '203.0.113.0/24').some(p => p.as[0] === 65001) },
  ],
  hints: ['<code>show ip bgp neighbors 192.0.2.1 advertised-routes</code> sur R1 : regarde ce que tu envoies.', 'Une route « à soi » a un AS_PATH vide. L\'expression régulière <code>^$</code> la reconnaît : <code>ip as-path access-list 1 permit ^$</code>.', 'Sur R1 et R2 : <code>neighbor &lt;opérateur&gt; filter-list 1 out</code>, puis <code>clear ip bgp * soft</code>.'],
  solution: { R1: 'enable\nconf t\nip as-path access-list 1 permit ^$\nrouter bgp 65001\n neighbor 192.0.2.1 filter-list 1 out\nend\nclear ip bgp * soft', R2: 'enable\nconf t\nip as-path access-list 1 permit ^$\nrouter bgp 65001\n neighbor 198.51.100.1 filter-list 1 out\nend\nclear ip bgp * soft' },
},
{ id: 'bgp-7', n: 7, title: 'La nuit BGP', level: 'Avancé', mins: 25,
  brief: '<p>04 h 10. Après la maintenance de la nuit (changement de mot de passe BGP avec l\'Opérateur 1, nouveau filtre de sortie vers l\'Opérateur 2), plus rien ne va.</p><p><b>Trois erreurs</b> chez Aurora (R1 et R2). Objectif : retrouver le comportement prévu — sortie par l\'Opérateur 1 (LOCAL_PREF 200), annonce de 203.0.113.0/24 aux deux opérateurs. Le mot de passe convenu avec l\'Opérateur 1 est <b>Aur0ra-BGP</b>.</p>',
  routers: multi({ r1pre: LP200.split('\nrouter bgp')[0], r1bgp: ' neighbor 192.0.2.1 route-map FROM-ISP1 in', r1pwd: 'Aurora-BGP', isp1pwd: 'Aur0ra-BGP', r1nhs: false, r2pre: 'ip prefix-list OUT-ISP2 seq 5 permit 203.0.113.0/25', r2bgp: ' neighbor 198.51.100.1 prefix-list OUT-ISP2 out' }),
  links: mLinks, pos: mPos, side: mSide, ases: mAses, tag: mTag,
  objectives: [
    { t: 'Session R1 ↔ Opérateur 1 Established', c: (L, A) => A.est(L, 'R1', 'ISP1') },
    { t: 'R2 sort par R1 (LOCAL_PREF 200 valide chez R2)', c: (L, A) => A.best(L, 'R2', '198.18.0.0/24')?.lp === 200 },
    { t: 'L\'Opérateur 2 reçoit 203.0.113.0/24 d\'Aurora', c: (L, A) => A.paths(L, 'ISP2', '203.0.113.0/24').some(p => p.as[0] === 65001) },
    { t: 'R1 et R2 joignent Internet', c: (L, A) => A.ping(L, 'R1', '198.18.0.1', '203.0.113.1') && A.ping(L, 'R2', '198.18.0.1', '203.0.113.129') },
  ],
  hints: ['<code>show ip bgp summary</code> sur R1, puis <code>show logging</code> : un message %TCP-6-BADAUTH parle de MD5.', 'Sur R2, <code>show ip bgp 198.18.0.0</code> : le chemin appris de R1 est-il « inaccessible » ? Regarde son next-hop.', 'Sur R2, <code>show ip prefix-list</code> : la longueur annoncée correspond-elle vraiment au réseau d\'Aurora ?'],
  solution: { R1: 'enable\nconf t\nrouter bgp 65001\n neighbor 192.0.2.1 password Aur0ra-BGP\n neighbor 10.0.12.2 next-hop-self\nend\nclear ip bgp * soft', R2: 'enable\nconf t\nno ip prefix-list OUT-ISP2\nip prefix-list OUT-ISP2 seq 5 permit 203.0.113.0/24\nend\nclear ip bgp * soft' },
},
];
G.LABS = LABS;
if (typeof module !== 'undefined') module.exports = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

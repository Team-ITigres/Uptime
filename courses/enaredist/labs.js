/* Uptime — cours ENARSI redistribution : les 8 missions, toutes des pannes au terminal. Chaque objectif interroge l'état calculé
   par sim.js (tables de routage, routes réellement injectées, acheminement), jamais la frappe : toute correction valable est
   acceptée ; les contournements (route statique, redistribution supprimée, filtre de sécurité retiré) ne le sont pas. */
(function (G) {
'use strict';
const X = G.NRD;
const lo = a => ({ ip: a + '/32' }), all = (l, f) => l.every(f);
const lan = (ip, desc) => ({ ip, desc, up: true });
const EIG = (nets, more = '') => `router eigrp 100\n${nets.map(n => ' network ' + n).join('\n')}\n${more}`;
const OSP = (rid, nets, more = '') => `router ospf 1\n router-id ${rid}\n${nets.map(n => ` network ${n} area 0`).join('\n')}\n${more}`;
const SI = ['10.0.0.0 0.3.255.255', '10.255.1.0 0.0.0.255'], VA = ['10.40.0.0 0.1.255.255', '10.255.40.0 0.0.0.255']; // siège : 10.0 à 10.3 ; Vallon : 10.40 et 10.41
const K5 = '1000000 1 255 1 1500';
const only = (L, A, rn, p, nb) => { const v = A.via(L, rn, p); return v.length > 0 && v.every(x => x === nb); };
const floating = (L, A, rn, p, lo_, hi = 254) => A.R(L, rn).statics.some(s => A.key(s.p, s.l) === p && s.ad > lo_ && s.ad <= hi);
// routes d'un côté réinjectées dans leur propre protocole par une jonction : la signature d'une boucle de redistribution
const echo = (L, A, rn, to, re) => A.inj(L, rn, to).some(k => re.test(k));
const NATO = /^10\.(4[01]|50)\.|^10\.255\.40\./, NATS = /^10\.([0-3]|70)\.|^10\.255\.1\./;
const clean = (L, A, l = ['bo-est', 'bo-ouest']) => all(l, r => !echo(L, A, r, 'eigrp 100', NATO) && !echo(L, A, r, 'ospf 1', NATS));
const twoWay = (L, A, l = ['bo-est', 'bo-ouest']) => all(l, r => !!A.inj(L, r, 'ospf 1', '10.41.10.0/24') && !!A.inj(L, r, 'eigrp 100', '10.1.10.0/24'));
// route-maps à étiquettes : 90 = né en EIGRP, 110 = né en OSPF
const tags = (e2o = 110, o2e = 90, t = 110) => `route-map VERS-OSPF deny 10\n match tag ${e2o}\nroute-map VERS-OSPF permit 20\n set tag 90\nroute-map VERS-EIGRP deny 10\n match tag ${o2e}\nroute-map VERS-EIGRP permit 20\n set tag ${t}\n`;

const LABS = [
// ================================================================== 1
{
  id: 'enaredist-1', n: 1, title: 'Le remplaçant qui se croit titulaire', level: 'Fondation', mins: 25,
  brief: `<p>Mardi 5 janvier 2027, 8 h 10. Pendant les fêtes, Ondalis a posé des liens de <b>secours</b> entre le siège, le stade et le Vallon. Depuis :</p>
<ul><li>Léa : « Les sauvegardes du <b>stade</b> échouent toutes. » Elles vont de <code>10.3.10.0/24</code> au serveur <code>10.1.10.1</code>, derrière <b>si-dc</b>.</li>
<li>Sofiane : « Les deux ponts <b>radio</b> sont saturés. Ils devraient être vides : les fibres marchent ! »</li></ul>
<p>Ce qui doit être vrai : du siège au Vallon (<code>10.41.10.0/24</code>), on passe par la fibre <b>si-core – va-core</b>. Du stade au serveur, par <b>si-core</b>. Les secours <b>restent configurés</b>, prêts à servir : le stade garde sa route de secours vers le serveur, et continue d'annoncer au siège son accès radio au Vallon.</p>`,
  routers: {
    'si-core': { ifs: { Lo0: lo('10.255.1.1'), 'Gi0/0/0': { ip: '10.0.1.1/30', desc: 'fibre si-dc' }, 'Gi0/0/1': { ip: '10.0.2.1/30', desc: 'fibre si-stade' }, 'Gi0/0/2': { ip: '10.40.1.1/30', desc: 'fibre va-core' } }, cfg: OSP('10.255.1.1', SI, ' redistribute eigrp 100') + '\n' + EIG(['10.40.0.0 0.0.255.255'], ` redistribute ospf 1 metric ${K5}\n distance eigrp 130 170`) },
    'si-dc': { ifs: { Lo0: lo('10.255.1.2'), 'Gi0/0/0': { ip: '10.0.1.2/30', desc: 'fibre si-core' }, 'Gi0/0/1': { ip: '10.0.3.1/30', desc: 'radio si-stade' }, 'Gi0/0/2': lan('10.1.10.1/24', 'serveurs') }, cfg: 'access-list 30 permit 10.3.0.0 0.0.255.255\n' + OSP('10.255.1.2', ['10.0.1.0 0.0.0.3', '10.1.0.0 0.0.255.255', '10.255.1.2 0.0.0.0'], ' passive-interface Gi0/0/2\n distance 255 10.255.1.3 0.0.0.0 30') },
    'si-stade': { statics: 2, ifs: { Lo0: lo('10.255.1.3'), 'Gi0/0/0': { ip: '10.0.2.2/30', desc: 'fibre si-core' }, 'Gi0/0/1': { ip: '10.0.3.2/30', desc: 'radio si-dc' }, 'Gi0/0/2': { ip: '10.40.2.1/30', desc: 'radio va-core' }, 'Gi0/0/3': lan('10.3.10.1/24', 'postes du stade') }, cfg: 'ip route 10.1.10.0 255.255.255.0 10.0.3.1 90 name SECOURS-SERVEUR\nip route 10.41.10.0 255.255.255.0 10.40.2.2 name RADIO-VALLON\n' + OSP('10.255.1.3', ['10.0.2.0 0.0.0.3', '10.3.0.0 0.0.255.255', '10.255.1.3 0.0.0.0'], ' passive-interface Gi0/0/3\n redistribute static metric 10') },
    'va-core': { ifs: { Lo0: lo('10.255.40.1'), 'Gi0/0/0': { ip: '10.40.1.2/30', desc: 'fibre si-core' }, 'Gi0/0/1': { ip: '10.40.2.2/30', desc: 'radio si-stade' }, 'Gi0/0/2': lan('10.41.10.1/24', 'caisses du Vallon') }, cfg: EIG(VA, ' passive-interface Gi0/0/1\n passive-interface Gi0/0/2') },
  },
  links: [['si-core:Gi0/0/0', 'si-dc:Gi0/0/0', 'fibre'], ['si-core:Gi0/0/1', 'si-stade:Gi0/0/0', 'fibre'], ['si-dc:Gi0/0/1', 'si-stade:Gi0/0/1', 'radio'], ['si-core:Gi0/0/2', 'va-core:Gi0/0/0', 'fibre'], ['si-stade:Gi0/0/2', 'va-core:Gi0/0/1', 'radio']],
  stubs: [{ r: 'si-dc', label: '10.1.10.0/24 · serveurs', side: 'u', dx: 40 }, { r: 'si-stade', label: '10.3.10.0/24 · stade', side: 'd', dx: -120 }, { r: 'va-core', label: '10.41.10.0/24 · Vallon', side: 'u' }],
  pos: { 'si-dc': [110, 85], 'si-core': [380, 85], 'va-core': [650, 85], 'si-stade': [380, 206] },
  objectives: [
    { t: 'Le stade joint le réseau des serveurs (10.1.10.0/24) en OSPF, par si-core', c: (L, A) => (A.code(L, 'si-stade', '10.1.10.0/24') || '')[0] === 'O' && only(L, A, 'si-stade', '10.1.10.0/24', 'si-core') },
    { t: 'Sa route statique de secours vers 10.1.10.0/24 est toujours configurée, mais ne sert que si OSPF disparaît', c: (L, A) => floating(L, A, 'si-stade', '10.1.10.0/24', 110) },
    { t: 'si-dc a une route vers le stade (10.3.10.0/24), et les sauvegardes passent dans les deux sens', c: (L, A) => !!A.route(L, 'si-dc', '10.3.10.0/24') && A.ping(L, 'si-stade', '10.1.10.1', '10.3.10.1') },
    { t: 'si-core joint le Vallon (10.41.10.0/24) en EIGRP, par sa fibre vers va-core', c: (L, A) => A.code(L, 'si-core', '10.41.10.0/24') === 'D' && only(L, A, 'si-core', '10.41.10.0/24', 'va-core') },
    { t: 'Des serveurs au Vallon, le trafic évite le stade, qui annonce toujours son accès radio à OSPF ; aucune route statique ajoutée', c: (L, A) => A.ping(L, 'si-dc', '10.41.10.1', '10.1.10.1') && !A.path(L, 'si-dc', '10.41.10.1').includes('si-stade') && A.t5(L, '10.41.10.0/24').includes('si-stade') && A.noStatic(L) },
  ],
  hints: [
    'Trois symptômes, trois routeurs. Sur chacun, une question : <code>show ip route 10.x.x.0</code>, quelle <b>source</b> a gagné, avec quelle <b>distance</b> ? Commence par si-stade et 10.1.10.0.',
    'Le premier nombre entre crochets est la distance. Compare avec les valeurs d\'usine : OSPF 110, EIGRP interne 90. Un secours plus petit que 110 bat OSPF. Et une route OSPF présente dans <code>show ip ospf database</code> mais absente de la table a été écartée par quelqu\'un.',
    '<code>show ip protocols</code>, dernières lignes de chaque protocole : sur si-core, « Distance: internal <b>130</b> » ; sur si-dc, une distance de <b>255</b> pour tout ce qu\'annonce 10.255.1.3. Une distance de 255 veut dire « ne jamais croire ».',
    'si-stade : <code>no ip route 10.1.10.0 255.255.255.0 10.0.3.1</code>, puis la même avec <code>200</code> au lieu de 90. si-core : <code>router eigrp 100</code>, <code>no distance eigrp</code>. si-dc : <code>router ospf 1</code>, <code>no distance 255 10.255.1.3 0.0.0.0 30</code>.',
  ],
  solution: {
    'si-stade': 'enable\nshow ip route 10.1.10.0\nshow running-config | include ip route\nconfigure terminal\nno ip route 10.1.10.0 255.255.255.0 10.0.3.1\nip route 10.1.10.0 255.255.255.0 10.0.3.1 200 name SECOURS-SERVEUR\nend\nshow ip route 10.1.10.0',
    'si-dc': 'enable\nshow ip route ospf\nshow ip ospf database\nshow ip protocols\nshow access-lists\nconfigure terminal\nrouter ospf 1\n no distance 255 10.255.1.3 0.0.0.0 30\nend\nping 10.3.10.1 source g0/0/2',
    'si-core': 'enable\nshow ip route 10.41.10.0\nshow ip protocols\nconfigure terminal\nrouter eigrp 100\n no distance eigrp\nend\nshow ip route 10.41.10.0\ntraceroute 10.41.10.1',
  },
  solOrder: ['si-stade', 'si-dc', 'si-core'],
},
// ================================================================== 2
{
  id: 'enaredist-2', n: 2, title: 'La jonction muette', level: 'Intermédiaire', mins: 35,
  brief: `<p>Jeudi. Trois réseaux doivent se parler autour du siège, et le compte rendu d'Ondalis dit : « redistribution configurée partout ». Pourtant :</p>
<ul><li>« Du <b>Vallon</b> (<code>10.41.10.0/24</code>), le serveur du siège <code>10.1.10.1</code> ne répond pas. »</li>
<li>« Le <b>club</b> partenaire (<code>10.60.10.0/24</code>, EIGRP 200) n'existe pour personne. »</li>
<li>« <b>Ondalis</b>, qui supervise les deux depuis <code>198.51.100.0/24</code>, ne voit ni l'un ni l'autre. »</li></ul>
<p>Tous les voisinages sont montés. Remets les trois jonctions d'aplomb : les protocoles doivent transporter les vrais réseaux. Ni route statique, ni route par défaut. Un détail du classeur : <b>bo-club</b> est un vieux routeur de 2009, jamais mis à jour.</p>`,
  routers: {
    'va-core': { ifs: { Lo0: lo('10.255.40.1'), 'Gi0/0/0': { ip: '10.40.11.1/30', desc: 'vers bo-est' }, 'Gi0/0/1': lan('10.41.10.1/24', 'caisses du Vallon') }, cfg: EIG(VA, ' passive-interface Gi0/0/1') },
    'bo-est': { ifs: { Lo0: lo('10.255.1.11'), 'Gi0/0/0': { ip: '10.0.11.2/30', desc: 'vers si-core' }, 'Gi0/0/1': { ip: '10.40.11.2/30', desc: 'vers va-core' } }, cfg: OSP('10.255.1.11', SI, ' redistribute eigrp 100') + '\n' + EIG(['10.40.0.0 0.0.255.255'], ' redistribute ospf 1') },
    'si-core': { ifs: { Lo0: lo('10.255.1.1'), 'Gi0/0/0': { ip: '10.0.11.1/30', desc: 'vers bo-est' }, 'Gi0/0/1': { ip: '10.0.13.1/30', desc: 'vers bo-club' }, 'Gi0/0/2': { ip: '192.0.2.1/30', desc: 'vers Ondalis' }, 'Gi0/0/3': lan('10.1.10.1/24', 'serveurs') }, cfg: OSP('10.255.1.1', SI, ' passive-interface Gi0/0/3\n redistribute bgp 65001') + '\nrouter bgp 65001\n bgp router-id 10.255.1.1\n neighbor 192.0.2.2 remote-as 64510\n redistribute ospf 1' },
    'bo-club': { old: true, ifs: { Lo0: lo('10.255.1.13'), 'Gi0/0': { ip: '10.0.13.2/30', desc: 'vers si-core' }, 'Gi0/1': { ip: '10.60.0.1/30', desc: 'vers club' } }, cfg: OSP('10.255.1.13', SI, ' redistribute eigrp 200') + '\nrouter eigrp 200\n network 10.60.0.0 0.0.255.255\n redistribute ospf 1 metric 100000 10 255 1 1500' },
    club: { ifs: { Lo0: lo('10.255.60.1'), 'Gi0/0/0': { ip: '10.60.0.2/30', desc: 'vers bo-club' }, 'Gi0/0/1': lan('10.60.10.1/24', 'vestiaires et caisse') }, cfg: 'router eigrp 200\n network 10.60.0.0 0.0.255.255\n passive-interface Gi0/0/1' },
    ondalis: { ifs: { 'Gi0/0/0': { ip: '192.0.2.2/30', desc: 'vers Aurora' }, 'Gi0/0/1': lan('198.51.100.1/24', 'supervision') }, cfg: 'router bgp 64510\n bgp router-id 198.51.100.1\n network 198.51.100.0\n neighbor 192.0.2.1 remote-as 65001' },
  },
  links: [['va-core:Gi0/0/0', 'bo-est:Gi0/0/1'], ['bo-est:Gi0/0/0', 'si-core:Gi0/0/0'], ['si-core:Gi0/0/1', 'bo-club:Gi0/0'], ['bo-club:Gi0/1', 'club:Gi0/0/0'], ['si-core:Gi0/0/2', 'ondalis:Gi0/0/0']],
  stubs: [{ r: 'va-core', label: '10.41.10.0/24', side: 'u' }, { r: 'si-core', label: '10.1.10.0/24 · serveurs', side: 'u' }, { r: 'club', label: '10.60.10.0/24', side: 'u' }, { r: 'ondalis', label: '198.51.100.0/24', side: 'r' }],
  pos: { 'va-core': [66, 90], 'bo-est': [222, 90], 'si-core': [380, 90], 'bo-club': [538, 90], club: [694, 90], ondalis: [380, 238] },
  objectives: [
    { t: 'va-core apprend le réseau des serveurs 10.1.10.0/24 par EIGRP', c: (L, A) => A.code(L, 'va-core', '10.1.10.0/24') === 'D EX' },
    { t: 'si-core apprend 10.60.10.0/24, annoncé dans OSPF par bo-club', c: (L, A) => A.t5(L, '10.60.10.0/24').includes('bo-club') && only(L, A, 'si-core', '10.60.10.0/24', 'bo-club') },
    { t: 'Ondalis reçoit en BGP les réseaux du Vallon et du club', c: (L, A) => all(['10.41.10.0/24', '10.60.10.0/24'], p => A.code(L, 'ondalis', p) === 'B') },
    { t: 'Le Vallon et le club joignent le serveur 10.1.10.1 depuis leurs postes', c: (L, A) => A.ping(L, 'va-core', '10.1.10.1', '10.41.10.1') && A.ping(L, 'club', '10.1.10.1', '10.60.10.1') },
    { t: 'La supervision d\'Ondalis (198.51.100.1) joint 10.41.10.1 et 10.60.10.1', c: (L, A) => all(['10.41.10.1', '10.60.10.1'], d => A.ping(L, 'ondalis', d, '198.51.100.1')) },
    { t: 'Le Vallon joint le club, sans route statique ni route par défaut nulle part', c: (L, A) => A.ping(L, 'va-core', '10.60.10.1', '10.41.10.1') && A.noStatic(L) && all(Object.keys(L.R), r => !A.route(L, r, '0.0.0.0/0')) },
  ],
  hints: [
    'Suis une route à la fois, de sa naissance à son absence. Pour 10.1.10.0 : si-core l\'a, bo-est l\'a, va-core non. C\'est donc <b>sur bo-est</b>, à l\'entrée d\'EIGRP, qu\'elle se perd. Fais de même pour 10.60.10.0, puis pour ce que reçoit Ondalis.',
    'Sur chaque jonction, lis <code>show running-config | section router</code> et demande-toi ce que le protocole d\'<b>arrivée</b> exige : une métrique ? un mot-clé pour les sous-réseaux ? un type de route ?',
    'EIGRP sans métrique de départ n\'accepte rien d\'OSPF. bo-club (<code>show version</code>) est en IOS 12.4 : sans <code>subnets</code>, OSPF n\'y prend que les réseaux classful. Et BGP ne prend dans OSPF que les routes <i>internal</i>, tant qu\'on ne lui en dit pas plus.',
    'bo-est : <code>router eigrp 100</code>, <code>default-metric 1000000 1 255 1 1500</code>. bo-club : <code>router ospf 1</code>, <code>redistribute eigrp 200 subnets</code>. si-core : <code>router bgp 65001</code>, <code>redistribute ospf 1 match internal external</code>.',
  ],
  solution: {
    'bo-est': 'enable\nshow ip route 10.1.10.0\nshow ip eigrp topology\nshow running-config | section router\nconfigure terminal\nrouter eigrp 100\n default-metric 1000000 1 255 1 1500\nend\nshow ip eigrp topology 10.1.10.0/24',
    'bo-club': 'enable\nshow version\nshow ip ospf\nconfigure terminal\nrouter ospf 1\n redistribute eigrp 200 subnets\nend\nshow ip ospf database external 10.60.10.0',
    'si-core': 'enable\nshow ip route ospf\nshow ip bgp\nshow ip protocols\nconfigure terminal\nrouter bgp 65001\n redistribute ospf 1 match internal external\nend\nshow ip bgp neighbors 192.0.2.2 advertised-routes',
    'va-core': 'enable\nshow ip route eigrp\nping 10.60.10.1 source g0/0/1',
  },
  solOrder: ['bo-est', 'bo-club', 'si-core', 'va-core'],
},
// ================================================================== 3
{
  id: 'enaredist-3', n: 3, title: 'Le tri à l\'envers', level: 'Intermédiaire', mins: 35,
  brief: `<p>Vendredi. L'auditrice de l'automne est de retour, avec une question gênante : « Du Vallon, votre siège ne voit <b>qu'un seul</b> réseau. Pourquoi est-ce justement le labo, le seul qui soit interdit ? » Et côté Vallon : « On n'a <b>rien</b> du siège. »</p>
<p>Toute la politique est dans les route-maps de <b>bo-est</b>. Voici le contrat signé :</p>
<ul><li><b>Vallon vers siège.</b> Le labo <code>10.41.99.0/24</code> ne passe jamais. Le serveur <code>10.41.10.0/24</code> passe en <b>E1, métrique 50</b>. Tout le reste passe en <b>E2, métrique 200</b>.</li>
<li><b>Siège vers Vallon.</b> Tous les sous-réseaux de <code>10.1.0.0/16</code> passent. L'administration <code>10.2.99.0/24</code> et le reste ne passent pas.</li></ul>
<p>Garde les deux route-maps : corrige-les, ne les contourne pas.</p>`,
  routers: {
    'si-core': { ifs: { Lo0: lo('10.255.1.1'), 'Gi0/0/0': { ip: '10.0.11.1/30', desc: 'vers bo-est' }, 'Gi0/0/1': lan('10.1.10.1/24', 'serveurs'), 'Gi0/0/2': lan('10.1.20.1/24', 'bureaux'), 'Gi0/0/3': lan('10.2.99.1/24', 'administration') }, cfg: OSP('10.255.1.1', SI) },
    'bo-est': { ifs: { Lo0: lo('10.255.1.11'), 'Gi0/0/0': { ip: '10.0.11.2/30', desc: 'vers si-core' }, 'Gi0/0/1': { ip: '10.40.11.2/30', desc: 'vers va-core' } },
      cfg: `ip access-list standard LABO\n deny 10.41.99.0 0.0.0.255\n permit any\nip prefix-list SERVEUR seq 5 permit 10.41.0.0/16 le 24\nip prefix-list SIEGE seq 5 permit 10.1.0.0/16\nroute-map VALLON-OSPF deny 10\n match ip address LABO\nroute-map VALLON-OSPF permit 20\n match ip address prefix-list SERVEUR\n set metric 50\n set metric-type type-1\nroute-map SIEGE-EIGRP permit 10\n match ip address prefix-list SIEGE\n set metric ${K5}\n` + OSP('10.255.1.11', SI, ' redistribute eigrp 100 route-map VALLON-OSPF') + '\n' + EIG(['10.40.0.0 0.0.255.255'], ' redistribute ospf 1 route-map SIEGE-EIGRP') },
    'va-core': { ifs: { Lo0: lo('10.255.40.1'), 'Gi0/0/0': { ip: '10.40.11.1/30', desc: 'vers bo-est' }, 'Gi0/0/1': { ip: '10.40.12.1/30', desc: 'vers va-nord' }, 'Gi0/0/2': lan('10.41.10.1/24', 'serveur du Vallon') }, cfg: EIG(VA, ' passive-interface Gi0/0/2') },
    'va-nord': { ifs: { Lo0: lo('10.255.40.5'), 'Gi0/0/0': { ip: '10.40.12.2/30', desc: 'vers va-core' }, 'Gi0/0/1': lan('10.41.20.1/24', 'caisses arena'), 'Gi0/0/2': lan('10.41.30.1/24', 'caisses piscine'), 'Gi0/0/3': lan('10.41.99.1/24', 'labo') }, cfg: EIG(VA) },
  },
  links: [['si-core:Gi0/0/0', 'bo-est:Gi0/0/0'], ['bo-est:Gi0/0/1', 'va-core:Gi0/0/0'], ['va-core:Gi0/0/1', 'va-nord:Gi0/0/0']],
  stubs: [{ r: 'si-core', label: '10.1.10.0 · 10.1.20.0', side: 'u', dx: 30 }, { r: 'si-core', label: '10.2.99.0 · administration', side: 'd', dx: 40 }, { r: 'va-core', label: '10.41.10.0 · serveur', side: 'u' }, { r: 'va-nord', label: '10.41.20.0 · 10.41.30.0', side: 'u', dx: -10 }, { r: 'va-nord', label: '10.41.99.0 · labo interdit', side: 'd', dx: -20 }],
  zones: [{ x: 14, y: 40, w: 300, h: 220, label: 'OSPF 1', c: 'a0', low: 1 }, { x: 330, y: 40, w: 416, h: 220, label: 'EIGRP 100', c: 'a1', low: 1 }],
  pos: { 'si-core': [90, 140], 'bo-est': [320, 140], 'va-core': [485, 140], 'va-nord': [665, 140] },
  objectives: [
    { t: 'Le labo 10.41.99.0/24 n\'est plus annoncé au siège', c: (L, A) => !A.t5(L, '10.41.99.0/24').length && !A.route(L, 'si-core', '10.41.99.0/24') },
    { t: 'Le serveur 10.41.10.0/24 arrive au siège en E1, avec une métrique de départ de 50', c: (L, A) => { const e = A.lsa5(L, '10.41.10.0/24'); return !!e && e.mt === 1 && e.metric === 50 && A.code(L, 'si-core', '10.41.10.0/24') === 'O E1'; } },
    { t: 'Les caisses 10.41.20.0/24 et 10.41.30.0/24 arrivent en E2, métrique 200', c: (L, A) => all(['10.41.20.0/24', '10.41.30.0/24'], p => { const e = A.lsa5(L, p); return !!e && e.mt === 2 && e.metric === 200; }) },
    { t: 'Le Vallon apprend 10.1.10.0/24 et 10.1.20.0/24, et rien de l\'administration', c: (L, A) => all(['10.1.10.0/24', '10.1.20.0/24'], p => A.code(L, 'va-nord', p) === 'D EX') && !A.routes(L, 'va-core').some(e => /^10\.2\./.test(e.k)) },
    { t: 'Les caisses de l\'arena joignent le serveur 10.1.10.1, et le siège joint 10.41.10.1', c: (L, A) => A.noStatic(L) && A.ping(L, 'va-nord', '10.1.10.1', '10.41.20.1') && A.ping(L, 'si-core', '10.41.10.1', '10.1.10.1') },
    { t: 'Les deux redistributions de bo-est passent toujours par une route-map', c: (L, A) => { const o = A.ospf(L, 'bo-est'), e = A.eig(L, 'bo-est'), a = o && o.redist['eigrp 100'], b = e && e.redist['ospf 1']; return !!a && !!b && !!A.R(L, 'bo-est').rm[a.rm] && !!A.R(L, 'bo-est').rm[b.rm] && A.inj(L, 'bo-est', 'ospf 1').length > 2; } },
  ],
  hints: [
    'Prends un réseau et fais-lui traverser la route-map à la main : <code>show route-map VALLON-OSPF</code>, puis <code>show access-lists LABO</code>. Que répond la séquence 10 pour 10.41.10.0 ? Et pour 10.41.99.0 ?',
    'Dans une ACL utilisée par <code>match</code>, <i>permit</i> veut dire « ça correspond » et <i>deny</i> « ça ne correspond pas ». C\'est la <b>route-map</b> qui décide ensuite de laisser passer ou non. Ici, la séquence <code>deny 10</code> attrape tout… sauf le labo.',
    'Trois autres défauts. <code>SERVEUR</code> autorise tout 10.41.0.0/16 au lieu du seul /24. Rien ne laisse passer « tout le reste » : fin de route-map, deny implicite. Et <code>SIEGE</code>, sans <code>le</code>, ne reconnaît que le /16 exact.',
    'ACL : <code>no ip access-list standard LABO</code>, puis recrée-la avec <code>permit 10.41.99.0 0.0.0.255</code> seul. <code>no ip prefix-list SERVEUR</code>, puis <code>permit 10.41.10.0/24</code>. <code>route-map VALLON-OSPF permit 30</code> : <code>set metric 200</code>, <code>set metric-type type-2</code>. <code>no ip prefix-list SIEGE</code>, puis <code>permit 10.1.0.0/16 le 32</code>.',
  ],
  solution: {
    'si-core': 'enable\nshow ip route ospf',
    'bo-est': 'enable\nshow route-map\nshow access-lists\nshow ip prefix-list\nconfigure terminal\nno ip access-list standard LABO\nip access-list standard LABO\n permit 10.41.99.0 0.0.0.255\nno ip prefix-list SERVEUR\nip prefix-list SERVEUR seq 5 permit 10.41.10.0/24\nno ip prefix-list SIEGE\nip prefix-list SIEGE seq 5 permit 10.1.0.0/16 le 32\nroute-map VALLON-OSPF permit 30\n set metric 200\n set metric-type type-2\nend\nshow ip ospf database external\nshow ip eigrp topology',
    'va-nord': 'enable\nshow ip route eigrp\nping 10.1.10.1 source g0/0/1',
  },
  solOrder: ['si-core', 'bo-est', 'va-nord'],
},
// ================================================================== 4
{
  id: 'enaredist-4', n: 4, title: 'Des filtres qui mordent ailleurs', level: 'Intermédiaire', mins: 35,
  brief: `<p>Lundi. Quentin a « nettoyé les tables » vendredi soir, avec les meilleures intentions. Trois retours ce matin :</p>
<ul><li>L'<b>annexe</b> (<code>10.1.30.0/24</code>) ne joint plus la <b>patinoire</b> (<code>10.41.40.0/24</code>). « Le pire, dit Léa, c'est que la route <b>est</b> dans la table de l'annexe ! »</li>
<li>Les <b>caisses</b> de l'arena (<code>10.41.20.0/24</code>), elles, n'existent plus pour personne.</li>
<li>Sofiane prévient : « Quand ça remarchera, vérifie le chemin. La fibre, c'est <b>va-nord</b>. <b>va-sud</b> est un pont radio : secours seulement. »</li></ul>
<p>Le labo de l'arena (<code>10.41.99.0/24</code>) doit rester invisible hors de l'arena : ce filtre-là est voulu.</p>`,
  routers: {
    'si-annexe': { ifs: { Lo0: lo('10.255.1.4'), 'Gi0/0/0': { ip: '10.0.4.2/30', desc: 'vers si-dist' }, 'Gi0/0/1': lan('10.1.30.1/24', 'annexe') }, cfg: OSP('10.255.1.4', SI, ' passive-interface Gi0/0/1') },
    'si-dist': { ifs: { Lo0: lo('10.255.1.5'), 'Gi0/0/0': { ip: '10.0.4.1/30', desc: 'vers si-annexe' }, 'Gi0/0/1': { ip: '10.0.11.1/30', desc: 'vers bo-est' }, 'Gi0/0/2': lan('10.1.10.1/24', 'serveurs') }, cfg: 'ip prefix-list ALLEGE seq 5 deny 10.41.0.0/16 le 32\nip prefix-list ALLEGE seq 10 permit 0.0.0.0/0 le 32\n' + OSP('10.255.1.5', SI, ' passive-interface Gi0/0/2\n distribute-list prefix ALLEGE in') },
    'bo-est': { ifs: { Lo0: lo('10.255.1.11'), 'Gi0/0/0': { ip: '10.0.11.2/30', desc: 'vers si-dist' }, 'Gi0/0/1': { ip: '10.40.21.1/30', desc: 'fibre va-nord' }, 'Gi0/0/2': { ip: '10.40.22.1/30', desc: 'radio va-sud' } }, cfg: OSP('10.255.1.11', SI, ' redistribute eigrp 100') + '\n' + EIG(['10.40.0.0 0.0.255.255'], ` redistribute ospf 1 metric ${K5}\n offset-list 0 in 500000 Gi0/0/1`) },
    'va-nord': { ifs: { Lo0: lo('10.255.40.5'), 'Gi0/0/0': { ip: '10.40.21.2/30', desc: 'fibre bo-est' }, 'Gi0/0/1': { ip: '10.40.31.1/30', desc: 'fibre va-arena' }, 'Gi0/0/2': lan('10.41.40.1/24', 'patinoire') }, cfg: EIG(VA) },
    'va-sud': { ifs: { Lo0: lo('10.255.40.7'), 'Gi0/0/0': { ip: '10.40.22.2/30', desc: 'radio bo-est' }, 'Gi0/0/1': { ip: '10.40.32.1/30', desc: 'radio va-arena' } }, cfg: EIG(VA) },
    'va-arena': { ifs: { Lo0: lo('10.255.40.2'), 'Gi0/0/0': { ip: '10.40.31.2/30', desc: 'fibre va-nord' }, 'Gi0/0/1': { ip: '10.40.32.2/30', desc: 'radio va-sud' }, 'Gi0/0/2': lan('10.41.20.1/24', 'caisses arena'), 'Gi0/0/3': lan('10.41.99.1/24', 'labo') }, cfg: 'access-list 20 deny 10.41.99.0 0.0.0.255\n' + EIG(VA, ' passive-interface Gi0/0/2\n passive-interface Gi0/0/3\n offset-list 0 in 500000 Gi0/0/1\n distribute-list 20 out') },
  },
  links: [['si-annexe:Gi0/0/0', 'si-dist:Gi0/0/0'], ['si-dist:Gi0/0/1', 'bo-est:Gi0/0/0'], ['bo-est:Gi0/0/1', 'va-nord:Gi0/0/0', 'fibre'], ['bo-est:Gi0/0/2', 'va-sud:Gi0/0/0', 'radio'], ['va-nord:Gi0/0/1', 'va-arena:Gi0/0/0', 'fibre'], ['va-sud:Gi0/0/1', 'va-arena:Gi0/0/1', 'radio']],
  stubs: [{ r: 'si-annexe', label: '10.1.30.0/24', side: 'u' }, { r: 'si-dist', label: '10.1.10.0/24', side: 'u' }, { r: 'va-nord', label: '10.41.40.0 · patinoire', side: 'l' }, { r: 'va-arena', label: '10.41.20.0/24', side: 'u', dx: 14 }, { r: 'va-arena', label: '10.41.99.0 · labo', side: 'd', dx: -6 }],
  pos: { 'si-annexe': [62, 140], 'si-dist': [212, 140], 'bo-est': [360, 140], 'va-nord': [520, 52], 'va-sud': [520, 226], 'va-arena': [680, 140] },
  objectives: [
    { t: 'bo-est joint les caisses 10.41.20.0/24 en EIGRP, par va-nord seulement', c: (L, A) => A.code(L, 'bo-est', '10.41.20.0/24') === 'D' && only(L, A, 'bo-est', '10.41.20.0/24', 'va-nord') },
    { t: 'va-sud reste un secours connu de bo-est, plus cher que va-nord', c: (L, A) => { const e = A.top(L, 'bo-est', '10.41.20.0/24'); if (!e) return false; const m = n => (e.cands.find(c => c.nbr === n) || {}).metric; return m('va-sud') > m('va-nord'); } },
    { t: 'Le labo 10.41.99.0/24 reste inconnu hors de l\'arena, alors que les caisses, elles, sont annoncées', c: (L, A) => all(['va-nord', 'va-sud', 'bo-est', 'si-dist'], r => !A.route(L, r, '10.41.99.0/24')) && !!A.route(L, 'va-nord', '10.41.20.0/24') },
    { t: 'si-dist a de nouveau les caisses et la patinoire dans sa table ; l\'annexe joint la patinoire', c: (L, A) => !!A.route(L, 'si-dist', '10.41.20.0/24') && !!A.route(L, 'si-dist', '10.41.40.0/24') && A.ping(L, 'si-annexe', '10.41.40.1', '10.1.30.1') },
    { t: 'L\'annexe joint 10.41.20.1 depuis ses postes, et l\'aller comme le retour passent par la fibre', c: (L, A) => A.noStatic(L) && A.ping(L, 'si-annexe', '10.41.20.1', '10.1.30.1') && A.path(L, 'si-annexe', '10.41.20.1').includes('va-nord') && A.path(L, 'va-arena', '10.1.30.1').includes('va-nord') },
  ],
  hints: [
    'La route des caisses naît sur va-arena. Est-elle chez va-nord ? Chez bo-est ? Chez si-dist ? Chez si-annexe ? À chaque endroit où elle disparaît, <code>show ip protocols</code> : cherche les lignes « <i>update filter list</i> ».',
    'va-arena filtre en <b>sortie</b> avec l\'ACL 20 : <code>show access-lists 20</code>. Une ACL se termine par un <i>deny any</i> que personne n\'écrit. si-dist, lui, filtre en <b>entrée</b> dans OSPF : cela retire la route de <b>sa</b> table, pas des LSA que l\'annexe reçoit à travers lui.',
    'Le chemin : sur bo-est, <code>show ip protocols</code> parle de « 500000 added to metric » sur GigabitEthernet0/0/1. Est-ce bien l\'interface du pont radio ?',
    'va-arena : <code>access-list 20 permit any</code>. si-dist : <code>router ospf 1</code>, <code>no distribute-list prefix ALLEGE in</code>. bo-est : <code>router eigrp 100</code>, <code>no offset-list 0 in 500000 g0/0/1</code>, puis <code>offset-list 0 in 500000 g0/0/2</code>.',
  ],
  solution: {
    'va-arena': 'enable\nshow ip protocols\nshow access-lists 20\nconfigure terminal\naccess-list 20 permit any\nend',
    'si-annexe': 'enable\nshow ip route 10.41.40.0\ntraceroute 10.41.40.1',
    'si-dist': 'enable\nshow ip route 10.41.40.0\nshow ip ospf database external 10.41.40.0\nshow ip protocols\nconfigure terminal\nrouter ospf 1\n no distribute-list prefix ALLEGE in\nend',
    'bo-est': 'enable\nshow ip eigrp topology 10.41.20.0/24\nconfigure terminal\nrouter eigrp 100\n no offset-list 0 in 500000 g0/0/1\n offset-list 0 in 500000 g0/0/2\nend\nshow ip route 10.41.20.0',
  },
  solOrder: ['va-arena', 'si-annexe', 'si-dist', 'bo-est'],
},
// ================================================================== 5
{
  id: 'enaredist-5', n: 5, title: 'La route qui tourne en rond', level: 'Avancé', mins: 40,
  brief: `<p>Mercredi, 11 h. Karim voulait une jonction redondante entre le siège et le Vallon. Hier soir, <b>bo-ouest</b> a rejoint bo-est, avec la même configuration. Ce matin :</p>
<ul><li>le <b>club</b> (<code>10.50.10.0/24</code>, raccordé au Vallon) est injoignable, de partout ;</li>
<li>les quatre liens entre le siège et le Vallon chauffent, sans que personne n'envoie grand-chose ;</li>
<li>et Inès s'étrangle : « Le <b>gymnase</b>, <code>10.50.20.0/24</code>, a été démonté hier à 23 h. Son switch est dans mon coffre ! Pourquoi vos routeurs ont-ils <b>encore sa route</b> ? »</li></ul>
<p>Rends le club joignable et fais disparaître le fantôme. Les deux jonctions doivent rester actives, <b>dans les deux sens</b> : c'est tout l'intérêt. Ne touche ni à va-core, ni à va-club.</p>`,
  routers: {
    'si-core': { ifs: { Lo0: lo('10.255.1.1'), 'Gi0/0/0': { ip: '10.0.11.1/30', desc: 'vers bo-est' }, 'Gi0/0/1': { ip: '10.0.12.1/30', desc: 'vers bo-ouest' }, 'Gi0/0/2': lan('10.1.10.1/24', 'serveurs') }, cfg: OSP('10.255.1.1', SI, ' passive-interface Gi0/0/2') },
    'bo-est': { ifs: { Lo0: lo('10.255.1.11'), 'Gi0/0/0': { ip: '10.0.11.2/30', desc: 'vers si-core' }, 'Gi0/0/1': { ip: '10.40.11.2/30', desc: 'vers va-core' } }, cfg: OSP('10.255.1.11', SI, ' redistribute eigrp 100') + '\n' + EIG(['10.40.0.0 0.0.255.255'], ` redistribute ospf 1 metric ${K5}`) },
    'bo-ouest': { ifs: { Lo0: lo('10.255.1.12'), 'Gi0/0/0': { ip: '10.0.12.2/30', desc: 'vers si-core' }, 'Gi0/0/1': { ip: '10.40.12.2/30', desc: 'vers va-core' } }, cfg: OSP('10.255.1.12', SI, ' redistribute eigrp 100') + '\n' + EIG(['10.40.0.0 0.0.255.255'], ` redistribute ospf 1 metric ${K5}`) },
    'va-core': { ifs: { Lo0: lo('10.255.40.1'), 'Gi0/0/0': { ip: '10.40.11.1/30', desc: 'vers bo-est' }, 'Gi0/0/1': { ip: '10.40.12.1/30', desc: 'vers bo-ouest' }, 'Gi0/0/2': { ip: '10.40.50.1/30', bw: 100000, desc: 'vers va-club, 100M' }, 'Gi0/0/3': lan('10.41.10.1/24', 'caisses du Vallon') }, cfg: EIG(VA, ' passive-interface Gi0/0/3') },
    'va-club': { ifs: { Lo0: lo('10.255.50.1'), 'Gi0/0/0': { ip: '10.40.50.2/30', bw: 100000, desc: 'vers va-core, 100M' }, 'Gi0/0/1': lan('10.50.10.1/24', 'club'), 'Gi0/0/2': lan('10.50.20.1/24', 'gymnase') }, cfg: EIG(['10.40.0.0 0.0.255.255'], ' redistribute connected') },
  },
  after: L => { L.R['va-club'].ifs['Gi0/0/2'].shut = true; },
  links: [['si-core:Gi0/0/0', 'bo-est:Gi0/0/0'], ['si-core:Gi0/0/1', 'bo-ouest:Gi0/0/0'], ['bo-est:Gi0/0/1', 'va-core:Gi0/0/0'], ['bo-ouest:Gi0/0/1', 'va-core:Gi0/0/1'], ['va-core:Gi0/0/2', 'va-club:Gi0/0/0', '100 Mb/s']],
  stubs: [{ r: 'si-core', label: '10.1.10.0/24', side: 'u' }, { r: 'va-core', label: '10.41.10.0/24', side: 'u' }, { r: 'va-club', label: '10.50.10.0/24 · club', side: 'u', dx: -22 }],
  zones: [{ x: 14, y: 14, w: 290, h: 272, label: 'OSPF 1', c: 'a0', low: 1 }, { x: 320, y: 14, w: 426, h: 272, label: 'EIGRP 100', c: 'a1', low: 1, end: 1 }],
  pos: { 'si-core': [84, 140], 'bo-est': [308, 56], 'bo-ouest': [308, 220], 'va-core': [500, 140], 'va-club': [684, 140] },
  objectives: [
    { t: 'Le siège joint le club (10.50.10.1) depuis ses serveurs, sans tourner en rond', c: (L, A) => A.ping(L, 'si-core', '10.50.10.1', '10.1.10.1') && !A.loop(L, 'si-core', '10.50.10.1') },
    { t: 'va-core envoie le trafic du club à va-club, et à lui seul', c: (L, A) => only(L, A, 'va-core', '10.50.10.0/24', 'va-club') },
    { t: 'Le gymnase démonté (10.50.20.0/24) a disparu de toutes les tables', c: (L, A) => all(Object.keys(L.R), r => !A.route(L, r, '10.50.20.0/24')) && L.R['va-club'].ifs['Gi0/0/2'].shut },
    { t: 'Chaque jonction redistribue toujours dans les deux sens (10.41.10.0/24 vers OSPF, 10.1.10.0/24 vers EIGRP) et rien ne revient chez lui', c: (L, A) => twoWay(L, A) && clean(L, A) },
    { t: 'Les caisses du Vallon joignent les serveurs, sans route statique, va-core et va-club inchangés', c: (L, A) => A.ping(L, 'va-core', '10.1.10.1', '10.41.10.1') && A.noStatic(L) && !Object.keys(L.R['va-core'].rm).length && !L.R['va-core'].eig[0].dl.length && clean(L, A, ['bo-ouest']) },
  ],
  hints: [
    '<code>traceroute 10.50.10.1</code> depuis si-core : les mêmes adresses reviennent. Note le tour, puis demande à chaque routeur du tour <b>qui</b> lui a donné la route : <code>show ip route 10.50.10.0</code>.',
    'Sur va-core, <code>show ip eigrp topology 10.50.10.0/24</code> : deux annonces. L\'une vient de va-club. L\'autre a pour « Originating router » une jonction, et pour « External protocol » OSPF. Cette route est née en EIGRP, elle est passée par OSPF, et elle <b>revient</b>.',
    'Il faut reconnaître une route qui rentre chez elle. Étiquette-la à la sortie, refuse-la au retour : <code>set tag</code> d\'un côté, <code>match tag</code> de l\'autre, dans les deux sens et sur les <b>deux</b> jonctions. Le fantôme, lui, ne vit que de ce va-et-vient.',
    'Sur bo-est et bo-ouest : <code>route-map VERS-OSPF deny 10</code>, <code>match tag 110</code> ; <code>route-map VERS-OSPF permit 20</code>, <code>set tag 90</code> ; <code>route-map VERS-EIGRP deny 10</code>, <code>match tag 90</code> ; <code>route-map VERS-EIGRP permit 20</code>, <code>set tag 110</code>. Puis <code>redistribute eigrp 100 route-map VERS-OSPF</code> sous OSPF et <code>redistribute ospf 1 route-map VERS-EIGRP</code> sous EIGRP.',
  ],
  solution: {
    'si-core': 'enable\ntraceroute 10.50.10.1',
    'va-core': 'enable\nshow ip route 10.50.20.0\nshow ip eigrp topology 10.50.10.0/24',
    'bo-ouest': 'enable\nshow ip route 10.50.10.0\nconfigure terminal\n' + tags() + 'router ospf 1\n redistribute eigrp 100 route-map VERS-OSPF\nrouter eigrp 100\n redistribute ospf 1 route-map VERS-EIGRP\nend\nshow route-map\nshow ip route 10.50.10.0',
    'bo-est': 'enable\nconfigure terminal\n' + tags() + 'router ospf 1\n redistribute eigrp 100 route-map VERS-OSPF\nrouter eigrp 100\n redistribute ospf 1 route-map VERS-EIGRP\nend\nshow ip ospf database\nping 10.50.10.1',
  },
  solOrder: ['si-core', 'va-core', 'bo-ouest', 'bo-est'],
},
// ================================================================== 6
{
  id: 'enaredist-6', n: 6, title: 'Le grand détour', level: 'Avancé', mins: 35,
  brief: `<p>Les étiquettes tiennent, plus rien ne tourne en rond. Mais Sofiane a posé des chronomètres, et deux trajets l'agacent :</p>
<ul><li>« De <b>bo-ouest</b> au <b>club</b> (<code>10.50.10.0/24</code>), le paquet remonte au siège et redescend par bo-est. Le Vallon est pourtant <b>à un saut</b> ! »</li>
<li>« De <b>bo-est</b> à la <b>billetterie nationale</b> (<code>10.70.10.0/24</code>, derrière si-part), c'est l'inverse : il traverse tout le Vallon pour revenir au siège. »</li></ul>
<p>Quentin avoue : « J'ai essayé une commande sur bo-est, ça avait réparé le club… » Chaque jonction doit aller <b>droit au but</b> dans les deux cas, et annoncer elle-même ces deux réseaux de l'autre côté. Garde les étiquettes.</p>`,
  routers: {
    'si-core': { ifs: { Lo0: lo('10.255.1.1'), 'Gi0/0/0': { ip: '10.0.11.1/30', desc: 'vers bo-est' }, 'Gi0/0/1': { ip: '10.0.12.1/30', desc: 'vers bo-ouest' }, 'Gi0/0/2': { ip: '10.0.7.1/30', desc: 'vers si-part' }, 'Gi0/0/3': lan('10.1.10.1/24', 'serveurs') }, cfg: OSP('10.255.1.1', SI, ' passive-interface Gi0/0/3') },
    'si-part': { ifs: { Lo0: lo('10.255.1.7'), 'Gi0/0/0': { ip: '10.0.7.2/30', desc: 'vers si-core' }, 'Gi0/0/1': lan('10.70.10.1/24', 'billetterie nationale') }, cfg: OSP('10.255.1.7', SI, ' redistribute connected') },
    'bo-est': { ifs: { Lo0: lo('10.255.1.11'), 'Gi0/0/0': { ip: '10.0.11.2/30', desc: 'vers si-core' }, 'Gi0/0/1': { ip: '10.40.11.2/30', desc: 'vers va-core' } }, cfg: tags() + OSP('10.255.1.11', SI, ' redistribute eigrp 100 route-map VERS-OSPF\n distance ospf external 180') + '\n' + EIG(['10.40.0.0 0.0.255.255'], ` redistribute ospf 1 metric ${K5} route-map VERS-EIGRP`) },
    'bo-ouest': { ifs: { Lo0: lo('10.255.1.12'), 'Gi0/0/0': { ip: '10.0.12.2/30', desc: 'vers si-core' }, 'Gi0/0/1': { ip: '10.40.12.2/30', desc: 'vers va-core' } }, cfg: tags() + OSP('10.255.1.12', SI, ' redistribute eigrp 100 route-map VERS-OSPF') + '\n' + EIG(['10.40.0.0 0.0.255.255'], ` redistribute ospf 1 metric ${K5} route-map VERS-EIGRP`) },
    'va-core': { ifs: { Lo0: lo('10.255.40.1'), 'Gi0/0/0': { ip: '10.40.11.1/30', desc: 'vers bo-est' }, 'Gi0/0/1': { ip: '10.40.12.1/30', desc: 'vers bo-ouest' }, 'Gi0/0/2': { ip: '10.40.50.1/30', desc: 'vers va-club' }, 'Gi0/0/3': lan('10.41.10.1/24', 'caisses du Vallon') }, cfg: EIG(VA, ' passive-interface Gi0/0/3') },
    'va-club': { ifs: { Lo0: lo('10.255.50.1'), 'Gi0/0/0': { ip: '10.40.50.2/30', desc: 'vers va-core' }, 'Gi0/0/1': lan('10.50.10.1/24', 'club') }, cfg: EIG(['10.40.0.0 0.0.255.255'], ' redistribute connected') },
  },
  order: ['si-core', 'si-part', 'va-core', 'va-club', 'bo-ouest', 'bo-est'], // bo-est a redémarré le dernier
  links: [['si-core:Gi0/0/0', 'bo-est:Gi0/0/0'], ['si-core:Gi0/0/1', 'bo-ouest:Gi0/0/0'], ['si-core:Gi0/0/2', 'si-part:Gi0/0/0'], ['bo-est:Gi0/0/1', 'va-core:Gi0/0/0'], ['bo-ouest:Gi0/0/1', 'va-core:Gi0/0/1'], ['va-core:Gi0/0/2', 'va-club:Gi0/0/0']],
  stubs: [{ r: 'si-part', label: '10.70.10.0/24', side: 'u' }, { r: 'si-core', label: '10.1.10.0/24', side: 'u' }, { r: 'va-core', label: '10.41.10.0/24', side: 'u' }, { r: 'va-club', label: '10.50.10.0 · club', side: 'u', dx: -4 }],
  zones: [{ x: 8, y: 14, w: 362, h: 272, label: 'OSPF 1', c: 'a0', low: 1 }, { x: 386, y: 14, w: 366, h: 272, label: 'EIGRP 100', c: 'a1', low: 1, end: 1 }],
  pos: { 'si-part': [62, 140], 'si-core': [214, 140], 'bo-est': [378, 56], 'bo-ouest': [378, 220], 'va-core': [544, 140], 'va-club': [694, 140] },
  objectives: [
    { t: 'Les deux jonctions joignent le club directement par va-core', c: (L, A) => all(['bo-est', 'bo-ouest'], r => only(L, A, r, '10.50.10.0/24', 'va-core')) },
    { t: 'Les deux jonctions joignent la billetterie nationale directement par si-core', c: (L, A) => all(['bo-est', 'bo-ouest'], r => only(L, A, r, '10.70.10.0/24', 'si-core')) },
    { t: 'Le club est annoncé au siège par les deux jonctions à la fois', c: (L, A) => all(['bo-est', 'bo-ouest'], r => A.t5(L, '10.50.10.0/24').includes(r)) },
    { t: 'La billetterie nationale est annoncée au Vallon par les deux jonctions à la fois', c: (L, A) => all(['bo-est', 'bo-ouest'], r => !!A.inj(L, r, 'eigrp 100', '10.70.10.0/24')) },
    { t: 'Rien ne revient dans son protocole d\'origine, sans route statique, et le club joint la billetterie', c: (L, A) => clean(L, A) && twoWay(L, A) && A.noStatic(L) && A.ping(L, 'va-club', '10.70.10.1', '10.50.10.1') && A.path(L, 'bo-ouest', '10.50.10.1').length === 2 && A.path(L, 'bo-est', '10.70.10.1').length === 2 },
  ],
  hints: [
    'Sur bo-ouest, <code>show ip route 10.50.10.0</code> : deux candidates, une O E2 à 110 et une D EX à 170. Laquelle gagne, et qui a annoncé la gagnante ? Regarde l\'adresse après « <i>from</i> ».',
    'La commande de Quentin est dans <code>show ip protocols</code> de bo-est : <i>external 180</i>. Elle dégrade <b>toutes</b> les externes d\'OSPF, y compris celles qui sont vraiment nées au siège, comme 10.70.10.0.',
    'Il faut viser. Une route qui vient de l\'<b>autre jonction</b> doit perdre contre une D EX (170). Une externe annoncée par si-part doit garder 110. La commande <code>distance</code> accepte une source : pour OSPF, le <b>router-ID</b> de l\'annonceur.',
    'bo-est : <code>router ospf 1</code>, <code>no distance ospf</code>, <code>distance 180 10.255.1.12 0.0.0.0</code>. bo-ouest, en miroir : <code>distance 180 10.255.1.11 0.0.0.0</code>.',
  ],
  solution: {
    'bo-ouest': 'enable\nshow ip route 10.50.10.0\ntraceroute 10.50.10.1\nshow ip eigrp topology 10.50.10.0/24\nconfigure terminal\nrouter ospf 1\n distance 180 10.255.1.11 0.0.0.0\nend\nshow ip route 10.50.10.0',
    'bo-est': 'enable\nshow ip route 10.70.10.0\nshow ip protocols\nconfigure terminal\nrouter ospf 1\n no distance ospf\n distance 180 10.255.1.12 0.0.0.0\nend\ntraceroute 10.70.10.1\ntraceroute 10.50.10.1',
    'si-core': 'enable\nshow ip route 10.50.10.0',
  },
  solOrder: ['bo-ouest', 'bo-est', 'si-core'],
},
// ================================================================== 7
{
  id: 'enaredist-7', n: 7, title: 'Des résumés qui avalent', level: 'Avancé', mins: 40,
  brief: `<p>Karim a demandé « des tables plus courtes ». Ondalis a posé des <b>résumés</b> partout pendant le week-end. Lundi, 9 h :</p>
<ul><li>« Du siège, les refuges du <b>Nord</b> (<code>172.16.20.0/24</code>) et du <b>Parc</b> (<code>172.16.30.0/24</code>) n'existent plus. »</li>
<li>« Depuis va-core, le Nord répond, le Parc <b>jamais</b>. Pourtant la route 172.16.0.0 est là. »</li>
<li>Sofiane : « Un scanner interroge des adresses inutilisées du Vallon, comme <code>10.41.77.1</code>. Chaque paquet compte pour <b>trente</b> sur le lien si-core – bo-est. »</li></ul>
<p>Ce que Karim veut garder : le siège reçoit <b>un seul</b> <code>10.41.0.0/16</code> et <b>un seul</b> <code>172.16.0.0/16</code>, sans aucun détail. La route par défaut du Vallon doit rester : c'est son accès à Internet.</p>`,
  routers: {
    'si-core': { statics: 1, ifs: { Lo0: lo('10.255.1.1'), 'Gi0/0/0': { ip: '10.0.11.1/30', desc: 'vers bo-est' }, 'Gi0/0/1': lan('10.1.10.1/24', 'serveurs'), 'Gi0/0/2': { ip: '192.0.2.2/30', up: true, desc: 'Internet' } }, cfg: 'ip route 0.0.0.0 0.0.0.0 192.0.2.1\n' + OSP('10.255.1.1', SI, ' passive-interface Gi0/0/1\n default-information originate') },
    'bo-est': { ifs: { Lo0: lo('10.255.1.11'), 'Gi0/0/0': { ip: '10.0.11.2/30', desc: 'vers si-core' }, 'Gi0/0/1': { ip: '10.40.11.2/30', desc: 'vers va-core' } }, cfg: OSP('10.255.1.11', SI, ' redistribute eigrp 100\n summary-address 10.41.0.0 255.255.0.0\n summary-address 172.16.0.0 255.255.0.0 not-advertise\n no discard-route') + '\n' + EIG(['10.40.0.0 0.0.255.255'], ` redistribute ospf 1 metric ${K5}`) },
    'va-core': { ifs: { Lo0: lo('10.255.40.1'), 'Gi0/0/0': { ip: '10.40.11.1/30', desc: 'vers bo-est' }, 'Gi0/0/1': { ip: '10.40.21.1/30', desc: 'vers va-nord' }, 'Gi0/0/2': { ip: '10.40.22.1/30', bw: 100000, desc: 'vers va-parc, 100M' }, 'Gi0/0/3': lan('10.41.10.1/24', 'caisses du Vallon') }, cfg: EIG(VA, ' passive-interface Gi0/0/3') },
    'va-nord': { ifs: { Lo0: lo('10.255.40.5'), 'Gi0/0/0': { ip: '10.40.21.2/30', desc: 'vers va-core' }, 'Gi0/0/1': lan('10.41.20.1/24', 'caisses arena'), 'Gi0/0/2': lan('172.16.20.1/24', 'refuge du Nord') }, cfg: EIG([...VA, '172.16.0.0'], ' auto-summary') },
    'va-parc': { ifs: { Lo0: lo('10.255.40.6'), 'Gi0/0/0': { ip: '10.40.22.2/30', bw: 100000, desc: 'vers va-core, 100M' }, 'Gi0/0/1': lan('10.41.30.1/24', 'caisses piscine'), 'Gi0/0/2': lan('172.16.30.1/24', 'refuge du Parc') }, cfg: EIG([...VA, '172.16.0.0'], ' auto-summary') },
  },
  links: [['si-core:Gi0/0/0', 'bo-est:Gi0/0/0'], ['bo-est:Gi0/0/1', 'va-core:Gi0/0/0'], ['va-core:Gi0/0/1', 'va-nord:Gi0/0/0'], ['va-core:Gi0/0/2', 'va-parc:Gi0/0/0']],
  stubs: [{ r: 'si-core', label: 'Internet', side: 'u' }, { r: 'si-core', label: '10.1.10.0/24', side: 'd' }, { r: 'va-core', label: '10.41.10.0/24', side: 'u' }, { r: 'va-nord', label: '172.16.20.0/24', side: 'u' }, { r: 'va-parc', label: '172.16.30.0/24', side: 'u', dx: 14 }],
  pos: { 'si-core': [80, 140], 'bo-est': [262, 140], 'va-core': [450, 140], 'va-nord': [676, 74], 'va-parc': [676, 236] },
  objectives: [
    { t: 'va-core joint 172.16.20.0/24 par va-nord et 172.16.30.0/24 par va-parc', c: (L, A) => only(L, A, 'va-core', '172.16.20.0/24', 'va-nord') && only(L, A, 'va-core', '172.16.30.0/24', 'va-parc') },
    { t: 'Depuis les serveurs du siège, les deux refuges répondent', c: (L, A) => all(['172.16.20.1', '172.16.30.1'], d => A.ping(L, 'si-core', d, '10.1.10.1')) },
    { t: 'Le siège n\'a qu\'une ligne pour 172.16.0.0/16, sans détail', c: (L, A) => { const l = A.routes(L, 'si-core').filter(e => /^172\.16\./.test(e.k)); return l.length === 1 && l[0].k === '172.16.0.0/16' && l[0].src === 'ospf 1'; } },
    { t: 'Un paquet du siège vers 10.41.77.1, inutilisée, est jeté au lieu de tourner ; le Vallon garde sa route par défaut', c: (L, A) => !A.loop(L, 'si-core', '10.41.77.1') && !A.loop(L, 'va-core', '10.41.77.1') && !A.loop(L, 'si-core', '172.16.99.1') && (A.code(L, 'va-core', '0.0.0.0/0') || '')[0] === 'D' },
    { t: 'Le siège n\'a qu\'une ligne pour 10.41.0.0/16 ; les caisses et le refuge du Nord répondent', c: (L, A) => { const l = A.routes(L, 'si-core').filter(e => /^10\.41\./.test(e.k)); return l.length === 1 && l[0].k === '10.41.0.0/16' && l[0].src === 'ospf 1' && A.ping(L, 'si-core', '10.41.20.1', '10.1.10.1') && A.ping(L, 'si-core', '172.16.20.1', '10.1.10.1') && A.R(L, 'si-core').statics.length === 1; } },
  ],
  hints: [
    'Quatre résumés, deux fabricants. <code>show ip protocols</code> sur va-nord et va-parc (« Automatic Summarization »), <code>show ip ospf summary-address</code> et <code>show running-config | section router ospf</code> sur bo-est.',
    'Les deux refuges sont dans le même 172.16.0.0/16, séparés par du 10.0.0.0/8 : un résumé automatique les confond. Sur bo-est, lis le dernier mot du résumé OSPF. Et <code>show ip route 10.41.0.0 255.255.0.0</code> sur ce même routeur : où est la route Null0 qui accompagne d\'habitude un résumé ?',
    'Sans Null0, bo-est suit sa route par défaut pour 10.41.77.1 : vers si-core, qui suit le /16 : vers bo-est. Trente fois. C\'est <code>no discard-route</code>, sous OSPF, qui a supprimé les routes Null0 des résumés.',
    'va-nord et va-parc : <code>router eigrp 100</code>, <code>no auto-summary</code>. bo-est : <code>no summary-address 172.16.0.0 255.255.0.0 not-advertise</code>, puis <code>summary-address 172.16.0.0 255.255.0.0</code>, et <code>discard-route</code>.',
  ],
  solution: {
    'si-core': 'enable\ntraceroute 10.41.77.1\nshow ip route ospf',
    'va-core': 'enable\nshow ip route 172.16.0.0\nshow ip eigrp topology\ntraceroute 172.16.30.1',
    'va-nord': 'enable\nshow ip protocols\nconfigure terminal\nrouter eigrp 100\n no auto-summary\nend',
    'va-parc': 'enable\nconfigure terminal\nrouter eigrp 100\n no auto-summary\nend',
    'bo-est': 'enable\nshow ip ospf summary-address\nshow ip route 10.41.0.0 255.255.0.0\nshow running-config | section router ospf\nconfigure terminal\nrouter ospf 1\n no summary-address 172.16.0.0 255.255.0.0 not-advertise\n summary-address 172.16.0.0 255.255.0.0\n discard-route\nend\nshow ip route 172.16.0.0 255.255.0.0 longer-prefixes',
  },
  solOrder: ['si-core', 'va-core', 'va-nord', 'va-parc', 'bo-est'],
},
// ================================================================== 8
{
  id: 'enaredist-8', n: 8, title: 'La soirée des deux réseaux', level: 'Avancé', mins: 60,
  brief: `<p>Samedi 30 janvier 2027, 18 h 20. À 20 h, le premier match <b>commun</b> : billets vendus au Vallon et au club, contrôlés au siège, payés chez Ondalis. Une « mise au propre » de 17 h 30 a tout dégradé :</p>
<ul><li>Le <b>serveur de billets</b> (<code>10.1.10.1</code>, derrière si-dc) ne joint plus ni le Vallon (<code>10.41.10.0/24</code>), ni le club (<code>10.50.10.0/24</code>).</li>
<li>Le club est injoignable, et les liens des jonctions chauffent.</li>
<li>Du siège, le trafic du Vallon part vers <b>Ondalis</b>, sur le lien de secours facturé au volume.</li>
<li>Les paiements des caisses du Vallon échouent : Ondalis (<code>198.51.100.0/24</code>) ne sait pas leur répondre.</li>
<li>La supervision signale que <b>bo-est</b> n'annonce plus rien au Vallon.</li></ul>
<p>Convention de la maison : tag <b>90</b> = né en EIGRP, tag <b>110</b> = né en OSPF. Les deux jonctions travaillent dans les deux sens. Le secours par Ondalis reste configuré, mais dort. Et nos adresses de loopback ne sortent pas chez Ondalis. Une heure et demie.</p>`,
  routers: {
    'si-dc': { ifs: { Lo0: lo('10.255.1.2'), 'Gi0/0/0': { ip: '10.0.1.2/30', desc: 'vers si-core' }, 'Gi0/0/1': lan('10.1.10.1/24', 'billets') }, cfg: 'route-map ANTI-BOUCLE deny 10\n match tag 90\nroute-map ANTI-BOUCLE permit 20\n' + OSP('10.255.1.2', SI, ' passive-interface Gi0/0/1\n distribute-list route-map ANTI-BOUCLE in') },
    'si-core': { statics: 1, ifs: { Lo0: lo('10.255.1.1'), 'Gi0/0/0': { ip: '10.0.11.1/30', desc: 'vers bo-est' }, 'Gi0/0/1': { ip: '10.0.12.1/30', desc: 'vers bo-ouest' }, 'Gi0/0/2': { ip: '10.0.1.1/30', desc: 'vers si-dc' }, 'Gi0/0/3': { ip: '192.0.2.1/30', desc: 'vers Ondalis' } }, cfg: 'ip route 10.41.10.0 255.255.255.0 192.0.2.2 name SECOURS-VALLON\nip prefix-list VERS-ONDALIS seq 5 permit 10.0.0.0/14 le 24\n' + OSP('10.255.1.1', SI, ' redistribute bgp 65001') + '\nrouter bgp 65001\n bgp router-id 10.255.1.1\n neighbor 192.0.2.2 remote-as 64510\n neighbor 192.0.2.2 prefix-list VERS-ONDALIS out\n redistribute ospf 1 match internal external' },
    'bo-est': { ifs: { Lo0: lo('10.255.1.11'), 'Gi0/0/0': { ip: '10.0.11.2/30', desc: 'vers si-core' }, 'Gi0/0/1': { ip: '10.40.11.2/30', desc: 'vers va-core' } }, cfg: tags() + OSP('10.255.1.11', SI, ' redistribute eigrp 100 route-map VERS-OSPF\n distance 180 10.255.1.12 0.0.0.0') + '\n' + EIG(['10.40.0.0 0.0.255.255'], ' redistribute ospf 1 route-map VERS-EIGRP') },
    'bo-ouest': { ifs: { Lo0: lo('10.255.1.12'), 'Gi0/0/0': { ip: '10.0.12.2/30', desc: 'vers si-core' }, 'Gi0/0/1': { ip: '10.40.12.2/30', desc: 'vers va-core' } }, cfg: tags(110, 900, 1100) + OSP('10.255.1.12', SI, ' redistribute eigrp 100 route-map VERS-OSPF') + '\n' + EIG(['10.40.0.0 0.0.255.255'], ` redistribute ospf 1 metric ${K5} route-map VERS-EIGRP`) },
    'va-core': { ifs: { Lo0: lo('10.255.40.1'), 'Gi0/0/0': { ip: '10.40.11.1/30', desc: 'vers bo-est' }, 'Gi0/0/1': { ip: '10.40.12.1/30', desc: 'vers bo-ouest' }, 'Gi0/0/2': { ip: '10.40.50.1/30', bw: 100000, desc: 'vers va-club, 100M' }, 'Gi0/0/3': lan('10.41.10.1/24', 'caisses du Vallon') }, cfg: EIG(VA, ' passive-interface Gi0/0/3') },
    'va-club': { ifs: { Lo0: lo('10.255.50.1'), 'Gi0/0/0': { ip: '10.40.50.2/30', bw: 100000, desc: 'vers va-core, 100M' }, 'Gi0/0/1': lan('10.50.10.1/24', 'club') }, cfg: EIG(['10.40.0.0 0.0.255.255'], ' redistribute connected') },
    ondalis: { ifs: { 'Gi0/0/0': { ip: '192.0.2.2/30', desc: 'vers Aurora' }, 'Gi0/0/1': lan('198.51.100.1/24', 'paiements') }, cfg: 'router bgp 64510\n bgp router-id 198.51.100.1\n network 198.51.100.0\n neighbor 192.0.2.1 remote-as 65001' },
  },
  links: [['si-core:Gi0/0/0', 'bo-est:Gi0/0/0'], ['si-core:Gi0/0/1', 'bo-ouest:Gi0/0/0'], ['si-core:Gi0/0/2', 'si-dc:Gi0/0/0'], ['si-core:Gi0/0/3', 'ondalis:Gi0/0/0'], ['bo-est:Gi0/0/1', 'va-core:Gi0/0/0'], ['bo-ouest:Gi0/0/1', 'va-core:Gi0/0/1'], ['va-core:Gi0/0/2', 'va-club:Gi0/0/0']],
  stubs: [{ r: 'si-dc', label: '10.1.10.0 · billets', side: 'u', dx: 14 }, { r: 'ondalis', label: '198.51.100.0', side: 'l' }, { r: 'va-core', label: '10.41.10.0/24', side: 'u' }, { r: 'va-club', label: '10.50.10.0 · club', side: 'u', dx: -4 }],
  pos: { 'si-dc': [70, 96], 'si-core': [232, 96], ondalis: [232, 238], 'bo-est': [392, 46], 'bo-ouest': [392, 200], 'va-core': [548, 122], 'va-club': [694, 122] },
  objectives: [
    { t: 'Le serveur de billets joint les caisses du Vallon et du club', c: (L, A) => all(['10.41.10.1', '10.50.10.1'], d => A.ping(L, 'si-dc', d, '10.1.10.1')) },
    { t: 'Plus aucune boucle vers le club : va-core l\'atteint par va-club, si-core ne tourne pas', c: (L, A) => only(L, A, 'va-core', '10.50.10.0/24', 'va-club') && !A.loop(L, 'si-core', '10.50.10.1') },
    { t: 'bo-est et bo-ouest redistribuent tous deux dans les deux sens', c: (L, A) => twoWay(L, A) },
    { t: 'Aucune route ne revient dans son protocole d\'origine, sur aucune jonction', c: (L, A) => clean(L, A) },
    { t: 'si-core joint le Vallon par les jonctions ; la statique de secours reste configurée, avec une distance supérieure à 110', c: (L, A) => (A.code(L, 'si-core', '10.41.10.0/24') || '').startsWith('O') && floating(L, A, 'si-core', '10.41.10.0/24', 110) },
    { t: 'Ondalis connaît 10.41.10.0/24 et 10.50.10.0/24 en BGP, mais aucune de nos loopbacks', c: (L, A) => all(['10.41.10.0/24', '10.50.10.0/24'], p => A.code(L, 'ondalis', p) === 'B') && !A.routes(L, 'ondalis').some(e => /^10\.255\./.test(e.k)) },
    { t: 'Les caisses du Vallon et du club joignent le paiement (198.51.100.1), sans route statique ajoutée', c: (L, A) => A.ping(L, 'va-core', '198.51.100.1', '10.41.10.1') && A.ping(L, 'va-club', '198.51.100.1', '10.50.10.1') && A.noStatic(L) },
  ],
  hints: [
    'Fais le tour avant de corriger. Pour chaque destination, suis la route de sa naissance à son absence : <code>show ip route</code> sur si-dc, si-core, bo-est, bo-ouest, va-core, ondalis. Tu dois trouver cinq causes, sur quatre routeurs.',
    'si-dc : la LSA est là (<code>show ip ospf database</code>), la route non : un filtre d\'entrée. si-core : <code>show ip route 10.41.10.0</code> dit « static, distance 1 ». bo-est : <code>show ip eigrp topology</code> ne dit « via Redistributed » que pour ses réseaux connectés, pour rien de ce qu\'il apprend d\'OSPF.',
    'bo-ouest : compare sa route-map <code>VERS-EIGRP</code> à celle de bo-est, chiffre par chiffre, à la lumière de la convention. si-core : <code>10.0.0.0/14</code> couvre 10.0 à 10.3 ; où sont 10.41 et 10.50 ? bo-est : une redistribution d\'OSPF vers EIGRP a besoin d\'une métrique.',
    'si-dc : <code>no distribute-list route-map ANTI-BOUCLE in</code>. si-core : statique avec <code>250</code> ; <code>ip prefix-list VERS-ONDALIS seq 10 permit 10.41.0.0/16 le 24</code> et <code>seq 15 permit 10.50.0.0/16 le 24</code>. bo-est : <code>default-metric 1000000 1 255 1 1500</code>. bo-ouest : <code>route-map VERS-EIGRP deny 10</code>, <code>no match tag 900</code>, <code>match tag 90</code>, et <code>set tag 110</code> dans la séquence 20.',
  ],
  solution: {
    'si-dc': 'enable\nshow ip route ospf\nshow ip ospf database\nshow ip protocols\nshow route-map\nconfigure terminal\nrouter ospf 1\n no distribute-list route-map ANTI-BOUCLE in\nend',
    'bo-ouest': 'enable\nshow route-map VERS-EIGRP\nconfigure terminal\nroute-map VERS-EIGRP deny 10\n no match tag 900\n match tag 90\nroute-map VERS-EIGRP permit 20\n set tag 110\nrouter ospf 1\n distance 180 10.255.1.11 0.0.0.0\nend\nshow ip route 10.50.10.0',
    'bo-est': 'enable\nshow ip eigrp topology\nshow running-config | section router eigrp\nconfigure terminal\nrouter eigrp 100\n default-metric 1000000 1 255 1 1500\nend\nshow ip eigrp topology 10.1.10.0/24',
    'si-core': 'enable\nshow ip route 10.41.10.0\nshow ip bgp\nshow ip bgp neighbors 192.0.2.2 advertised-routes\nconfigure terminal\nno ip route 10.41.10.0 255.255.255.0 192.0.2.2\nip route 10.41.10.0 255.255.255.0 192.0.2.2 250 name SECOURS-VALLON\nip prefix-list VERS-ONDALIS seq 10 permit 10.41.0.0/16 le 24\nip prefix-list VERS-ONDALIS seq 15 permit 10.50.0.0/16 le 24\nend\nclear ip bgp *\nshow ip route 10.41.10.0\nwrite memory',
    'va-core': 'enable\nshow ip route eigrp\nping 198.51.100.1 source g0/0/3\ntraceroute 10.50.10.1',
  },
  solOrder: ['si-dc', 'bo-ouest', 'bo-est', 'si-core', 'va-core'],
},
];
G.LABS = X.LABS = LABS; // gardé dans l'espace du cours : G.LABS disparaît après le chargement
})(typeof window !== 'undefined' ? window : globalThis);

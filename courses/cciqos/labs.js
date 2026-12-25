/* Uptime — cours CCIQOS : les 8 missions, toutes au terminal (Catalyst 8000V et Catalyst 9300, IOS XE 17.9).
   Les objectifs lisent l'état du réseau simulé : étiquette de chaque flux à chaque étape, classe obtenue, débit, pertes,
   MOS, file chez l'opérateur, paquets refusés par IPsec. Aucun ne lit la frappe ni le nom choisi pour une politique. */
(function (G) {
'use strict';
const Q = G.CQOS, A = Q.api, { WAN, LAN, MPL, GUEST } = Q;

// ================================================================ configurations de référence
const MARQ_SIEGE = `ip nbar custom ERP-AURORA ssl unique-name erp.aurora-sport.fr id 10
ip access-list extended ACL-SAUVEGARDE
 permit tcp host 10.10.20.30 any eq 2500
ipv6 access-list ACL6-SAUVEGARDE
 permit tcp host 2001:db8:10:20::30 any eq 2500
class-map match-any M-ERP
 match protocol ERP-AURORA
class-map match-any M-CATALOGUE
 match protocol rsync
class-map match-any M-FOND
 match access-group name ACL-SAUVEGARDE
 match access-group name ACL6-SAUVEGARDE
 match protocol attribute business-relevance business-irrelevant
policy-map MARQUAGE-LAN
 class M-ERP
  set dscp af21
 class M-CATALOGUE
  set dscp af23
 class M-FOND
  set dscp cs1
interface GigabitEthernet2
 service-policy input MARQUAGE-LAN`;
const CLASSES = `class-map match-any VOIX
 match dscp ef
class-map match-any SIGNALISATION
 match dscp cs3
class-map match-any VISIO
 match dscp af41
class-map match-any DONNEES
 match dscp af21 af23
class-map match-any FOND
 match dscp cs1`;
const ENFANT = (n, prio, o = {}) => `policy-map ${n}
 class VOIX
  priority ${prio}
 class SIGNALISATION
  bandwidth remaining percent 5
 class VISIO
  bandwidth remaining percent 25
 class DONNEES
  bandwidth remaining percent ${o.d || 40}${o.wred || ''}
 class FOND
  bandwidth remaining percent 5${o.fond || ''}
 class class-default
  bandwidth remaining percent ${o.def || 25}${o.nofq ? '' : '\n  fair-queue'}`;
const WRED = '\n  random-detect dscp-based\n  random-detect dscp af21 40 60 10\n  random-detect dscp af23 15 30 5';
const SITES_ACL = `ip access-list extended VERS-LYON
 permit ip any 10.69.0.0 0.0.255.255
ipv6 access-list VERS-LYON-V6
 permit ipv6 any 2001:db8:69::/48
ip access-list extended VERS-NANTES
 permit ip any 10.44.0.0 0.0.255.255
ipv6 access-list VERS-NANTES-V6
 permit ipv6 any 2001:db8:44::/48
class-map match-any SITE-LYON
 match access-group name VERS-LYON
 match access-group name VERS-LYON-V6
class-map match-any SITE-NANTES
 match access-group name VERS-NANTES
 match access-group name VERS-NANTES-V6`;
const PARENT_SITES = (a, b) => `policy-map WAN-SITES
 class SITE-LYON
  shape average 19000000
  service-policy ${a}
 class SITE-NANTES
  shape average 9500000
  service-policy ${b || a}
interface GigabitEthernet1
 service-policy output WAN-SITES`;
const TUN = (n, ip, dst, x = '') => `interface Tunnel${n}
 ip address 10.255.${n}.${ip} 255.255.255.252
 ipv6 address 2001:db8:ffff:${n}00::${ip}/64
 tunnel source GigabitEthernet1
 tunnel destination ${dst}
 tunnel protection ipsec profile AURORA${x}`;
const LYON = '198.51.100.2', NANTES = '198.51.100.6', SIEGE = '203.0.113.2';
const TUNS_SIEGE = (x = '', y = '') => TUN(10, 1, LYON, x) + '\n' + TUN(20, 1, NANTES, y);
const MARQ_LYON = `ip nbar custom ERP-AURORA ssl unique-name erp.aurora-sport.fr id 10
ipv6 access-list ACL6-SAUVEGARDE
 permit tcp host 2001:db8:69:60::31 eq 2500 any
class-map match-any M-ERP
 match protocol ERP-AURORA
class-map match-any M-FOND
 match access-group name ACL6-SAUVEGARDE
policy-map MARQUAGE-LAN
 class M-ERP
  set dscp af21
 class M-FOND
  set dscp cs1
interface GigabitEthernet2
 service-policy input MARQUAGE-LAN`;
const CLASSES_LYON = CLASSES.replace(' af21 af23', ' af21') + `
class-map match-any CAMERAS
 match dscp cs5`;
const ENFANT_LYON = prio => `policy-map WAN-ENFANT
 class VOIX
  priority ${prio}
 class SIGNALISATION
  bandwidth remaining percent 5
 class VISIO
  bandwidth remaining percent 20
 class CAMERAS
  bandwidth remaining percent 30
 class DONNEES
  bandwidth remaining percent 20
 class FOND
  bandwidth remaining percent 5
 class class-default
  bandwidth remaining percent 20
  fair-queue`;
const PARENT = `policy-map WAN-PARENT
 class class-default
  shape average 19000000
  service-policy WAN-ENFANT
interface GigabitEthernet1
 service-policy output WAN-PARENT`;
const PORT_CAMERA = `class-map match-any TOUT
 match any
policy-map PORT-CAMERA
 class TOUT
  set dscp cs5
interface GigabitEthernet1/0/10
 service-policy input PORT-CAMERA`;
const PHONES = `interface range GigabitEthernet1/0/1 - 4
 trust device cisco-phone`;
const S_L = o => Object.assign({ VL4: {}, VL6: {}, SL: {}, CL: {}, EL4: {}, EL6: {}, KL: {}, BL: {}, NL: {}, YL: {} }, o);
const S_N = o => Object.assign({ VN: {}, EN: {}, BN: {}, NN: {} }, o);
const L_S = o => Object.assign({ VR4: {}, VR6: {}, SR: {}, CR: {}, ER4: {}, ER6: {}, KR: {}, BR: {} }, o);

// ================================================================ assistants des objectifs
const fl = (L, id) => A.fl(L, id) || {};
const mos = (L, ...ids) => ids.every(id => A.mos(L, id) >= 4.2);
const loss0 = (L, ...ids) => ids.every(id => (fl(L, id).loss == null ? 1 : fl(L, id).loss) < 0.005);
const thr = (L, o) => Object.entries(o).every(([id, k]) => fl(L, id).thr >= k);
const noBloat = (L, ...p) => p.every(x => { const [a, b] = x.split('>'); return !A.bloat(L, a, b); });
const din = (L, v, ...ids) => ids.every(id => fl(L, id).dIn === v);
const ddel = (L, v, ...ids) => ids.every(id => fl(L, id).dDel === v);
const sumThr = (L, ...ids) => ids.reduce((s, id) => s + (fl(L, id).thr || 0), 0);
const replay = (L, k) => (L.c || Q.compute(L)).replay[k] || 0;
const seen = (L, d, i, x) => A.seen(L, d, i, x);
const noPrio = (L, ...ids) => ids.every(id => !A.prio(L, id) && !A.prio(L, id, 'tpath'));
const prio = (L, id) => A.prio(L, id) || (fl(L, id).tun ? A.prio(L, id, 'tpath') : 0);
const aclTxt = (L, rn, n) => { const a = L.D[rn].acls[n]; return a ? a.rules.map(r => [r.act, r.proto, (r.src || {}).txt || 'any', (r.dst || {}).txt || 'any'].join(' ')).join('|') : ''; };
const tunPol = (L, rn) => Object.values(L.D[rn].ifs).some(i => i.role === 'tun' && (i.sp.in || i.sp.out));
const S = (...l) => l.join('\n');

const PLAN = `<div class="idgrid"><div><b>Voix</b><span>EF (46), IPv4 et IPv6</span></div><div><b>Caméras</b><span>CS5 (40), jamais prioritaires</span></div><div><b>Visio</b><span>AF41 (34)</span></div><div><b>Signalisation</b><span>CS3 (24)</span></div><div><b>ERP</b><span>AF21 (18), IPv4 et IPv6</span></div><div><b>Catalogue</b><span>AF23 (22)</span></div><div><b>Sauvegarde, loisirs, visiteurs</b><span>CS1 (8)</span></div><div><b>Le reste</b><span>0</span></div></div>`;
const CALLS = `<div class="idgrid"><div><b>Un appel G.711 en IPv4</b><span>87,2 kbit/s nu, 111,2 dans GRE et IPsec</span></div><div><b>Un appel G.711 en IPv6</b><span>95,2 kbit/s nu, 119,2 dans GRE et IPsec</span></div></div>`;

const LABS = [
// ------------------------------------------------------------------ 1
{
  id: 'cciqos-1', n: 1, title: 'Une frontière, deux familles', level: 'Fondation', mins: 30, kind: 'construction',
  brief: `<p><b>Construction.</b> À Lyon, rien n'est configuré. Chaque équipement marque comme il veut, et le réseau croit tout le monde. Pose la frontière de confiance : ce qui entre dans <code>rt-lyon</code> doit porter l'étiquette du plan, <b>en IPv4 comme en IPv6</b>.</p>${PLAN}
<ul><li><code>sw-lyon</code>, ports 1 à 4 : des téléphones Cisco. On les croit, <b>à condition</b> que ce soient des téléphones ;</li><li>port 5 : le poste de Hugo, dont un logiciel de transfert marque EF. Il repart à 0 ;</li><li>port 10 : la caméra, en EF d'usine. Elle passe à CS5 ;</li><li>port 22 : le codec de visio marque juste. N'y touche pas ;</li><li><code>rt-lyon</code>, <code>Gi2</code> : ERP (<code>erp.aurora-sport.fr</code>, HTTPS) et sauvegarde (<code>2001:db8:69:60::31</code>, port source TCP 2500) ;</li><li><code>rt-lyon</code>, <code>Gi4</code> : tout le Wi-Fi des visiteurs.</li></ul>
<p>Contrainte : les adresses de l'ERP vont changer. <b>Reconnais-le par son nom</b>, sans aucune liste d'accès. La sortie vers l'opérateur viendra plus tard.</p>`,
  routers: { 'sw-lyon': {}, 'rt-lyon': {} },
  net: { devs: ['rt-siege', 'rt-lyon', 'sw-siege', 'sw-lyon'], flows: L_S({ HR: {}, GR: {} }), ios: {} },
  objectives: [
    { t: 'Ports 1 à 4 : confiance réservée à un téléphone Cisco, et la voix reste EF en IPv4 et en IPv6', c: L => [1, 2, 3, 4].every(p => A.port(L, 'sw-lyon', p).tdev) && fl(L, 'VR4').dAcc === 46 && fl(L, 'VR6').dAcc === 46 && fl(L, 'SR').dAcc === 24 },
    { t: 'Le poste de Hugo sort de sw-lyon avec un DSCP à 0', c: L => fl(L, 'HR').dAcc === 0 },
    { t: 'La caméra sort de sw-lyon en CS5', c: L => fl(L, 'KR').dAcc === 40 },
    { t: 'L\'ERP entre dans rt-lyon en AF21 dans les deux familles, reconnu par son nom', c: L => { const a = fl(L, 'ER4'), b = fl(L, 'ER6'), cm = A.cm(L, 'rt-lyon', a.inCls || ''); return a.dIn === 18 && b.dIn === 18 && !!cm && !cm.m.some(m => m.t === 'acl') && Q.customOf(L.D['rt-lyon'], L.F.ER6) != null && fl(L, 'HR').dIn !== 18; } },
    { t: 'La sauvegarde IPv6 entre en CS1', c: L => din(L, 8, 'BR') },
    { t: 'Les visiteurs entrent en CS1, marqués sur Gi4', c: L => din(L, 8, 'GR') && !!A.pol(L, 'rt-lyon', GUEST, 'in') },
    { t: 'Rien n\'est cassé : la visio reste AF41, la signalisation CS3', c: L => din(L, 34, 'CR') && din(L, 24, 'SR') },
    { t: 'Compteurs d\'entrée de Gi2 relus, les deux équipements enregistrés', c: L => seen(L, 'rt-lyon', LAN, 'in') && A.saved(L, 'rt-lyon', 'sw-lyon') && din(L, 18, 'ER4', 'ER6') && fl(L, 'KR').dAcc === 40 },
  ],
  hints: [
    'Un Catalyst 9000 conserve le DSCP reçu. Il faut donc écrire une politique d\'entrée là où tu ne veux pas croire, et une condition là où tu veux croire un type d\'appareil.',
    'Une classe <code>match any</code> suffit sur un port qui ne porte qu\'un appareil. Le poste de Hugo peut être ramené à 0 par une politique, ou par une confiance qui n\'est jamais accordée.',
    'Sur <code>rt-lyon</code>, NBAR voit <code>ssl</code> pour l\'ERP, pour les visiteurs et pour Hugo. Crée une application : <code>ip nbar custom ERP-AURORA ssl unique-name erp.aurora-sport.fr id 10</code>, puis <code>match protocol ERP-AURORA</code>. Elle vaut pour les deux familles.',
    'La sauvegarde : <code>ipv6 access-list ACL6-SAUVEGARDE</code>, <code>permit tcp host 2001:db8:69:60::31 eq 2500 any</code>. Le port 2500 est du côté de la <b>source</b>. Dans la class-map, <code>match access-group name</code> accepte une liste IPv6.',
  ],
  solution: {
    'sw-lyon': S('enable', 'show policy-map interface', 'configure terminal', 'class-map match-any TOUT', ' match any', 'policy-map PORT-CAMERA', ' class TOUT', '  set dscp cs5', 'policy-map PORT-POSTE', ' class TOUT', '  set dscp default', 'interface range gi1/0/1 - 4', ' trust device cisco-phone', 'interface gi1/0/5', ' service-policy input PORT-POSTE', 'interface gi1/0/10', ' service-policy input PORT-CAMERA', 'end', 'show policy-map interface gi1/0/10 input', 'write memory'),
    'rt-lyon': S('enable', 'configure terminal', 'ip nbar custom ERP-AURORA ssl unique-name erp.aurora-sport.fr id 10', 'ipv6 access-list ACL6-SAUVEGARDE', ' permit tcp host 2001:db8:69:60::31 eq 2500 any', 'class-map match-any M-ERP', ' match protocol ERP-AURORA', 'class-map match-any M-FOND', ' match access-group name ACL6-SAUVEGARDE', 'policy-map MARQUAGE-LAN', ' class M-ERP', '  set dscp af21', ' class M-FOND', '  set dscp cs1', 'policy-map VISITEURS', ' class class-default', '  set dscp cs1', 'interface gi2', ' service-policy input MARQUAGE-LAN', 'interface gi4', ' service-policy input VISITEURS', 'end', 'show policy-map interface gi2 input', 'show policy-map interface gi4 input', 'write memory'),
  },
  solOrder: ['sw-lyon', 'rt-lyon'],
},
// ------------------------------------------------------------------ 2
{
  id: 'cciqos-2', n: 2, title: 'Un port, deux contrats', level: 'Intermédiaire', mins: 40, kind: 'construction',
  brief: `<p><b>Construction.</b> <code>rt-siege</code> sort à 1 Gbit/s, avec un contrat de 100 Mbit/s. Mais <b>Lyon n'a que 20 Mbit/s</b> et <b>Nantes que 10</b>. L'opérateur jette donc à l'arrivée, loin de tes classes. Pour l'instant, aucun tunnel.</p>
<p>Écris toute la sortie de <code>Gi1</code>. Le marquage d'entrée est fait et juste.</p>${PLAN}
<ul><li>une seule politique sur <code>Gi1</code>, avec un étage par site : Lyon entre 18 et 19 Mbit/s, Nantes entre 9 et 9,5 ;</li><li>16 appels vers Lyon (8 en IPv4, 8 en IPv6) et 6 vers Nantes : file prioritaire suffisante, <b>3 000 kbit/s au plus</b> par site ;</li><li>du reste : signalisation 5 %, visio 25 %, ERP et catalogue 40 %, fond 5 %, tout le reste 25 % avec partage équitable ;</li><li>les deux familles d'adresses de chaque site doivent entrer dans le bon étage : <code>10.69.0.0/16</code> et <code>2001:db8:69::/48</code> pour Lyon, <code>10.44.0.0/16</code> et <code>2001:db8:44::/48</code> pour Nantes.</li></ul>`,
  routers: { 'rt-siege': {} },
  net: { devs: ['rt-siege', 'rt-lyon', 'rt-nantes', 'sw-siege', 'sw-lyon'], flows: Object.assign(S_L({ VL4: { calls: 8 }, VL6: { calls: 8 } }), S_N({ VN: { calls: 6 } })), ios: { 'rt-siege': MARQ_SIEGE } },
  objectives: [
    { t: 'Plus aucune file pleine chez l\'opérateur, ni vers Lyon, ni vers Nantes', c: L => noBloat(L, 'siege>lyon', 'siege>nantes') },
    { t: 'Le débit de chaque site est bien utilisé : 17,5 Mbit/s au moins vers Lyon, 8,5 vers Nantes', c: L => noBloat(L, 'siege>lyon', 'siege>nantes') && sumThr(L, 'VL4', 'VL6', 'SL', 'CL', 'EL4', 'EL6', 'KL', 'BL', 'NL', 'YL') >= 17500 && sumThr(L, 'VN', 'EN', 'BN', 'NN') >= 8500 },
    { t: 'Voix : MOS de 4,2 au moins vers les deux sites, en IPv4 et en IPv6', c: L => mos(L, 'VL4', 'VL6', 'VN') },
    { t: 'File prioritaire réservée à la voix, 3 000 kbit/s au plus par site', c: L => ['VL4', 'VL6', 'VN'].every(id => prio(L, id) > 0 && prio(L, id) <= 3000) && noPrio(L, 'CL', 'SL', 'EL4', 'EL6', 'NL') },
    { t: 'Visio et signalisation sans perte', c: L => loss0(L, 'CL', 'SL') },
    { t: 'ERP servi dans les deux familles : 1,6 Mbit/s au moins vers Lyon par famille, 1,4 vers Nantes', c: L => thr(L, { EL4: 1600, EL6: 1600, EN: 1400 }) },
    { t: 'Fond contenu à 1,5 Mbit/s vers Lyon, sans être coupé (100 kbit/s au moins)', c: L => { const s = sumThr(L, 'BL', 'YL'); return s <= 1500 && fl(L, 'BL').thr >= 100 && fl(L, 'BN').thr >= 100 && noBloat(L, 'siege>lyon'); } },
    { t: 'Le marquage d\'entrée n\'a pas bougé : ERP en AF21, fond en CS1', c: L => din(L, 18, 'EL4', 'EL6', 'EN') && din(L, 8, 'BL', 'BN', 'YL') },
    { t: 'Résultat relu sur Gi1, configuration enregistrée', c: L => seen(L, 'rt-siege', WAN, 'out') && A.saved(L, 'rt-siege') && noBloat(L, 'siege>lyon', 'siege>nantes') },
  ],
  hints: [
    'Dessine d\'abord l\'arbre : un étage « quel site ? » qui met en forme, un étage « quelle application ? » qui partage. Le premier se reconnaît par l\'adresse de destination, le second par le DSCP.',
    'Fais le calcul de la voix par famille : 8 × 87,2 + 8 × 95,2 = 1 459 kbit/s vers Lyon. La même politique enfant peut servir aux deux sites : chaque parent lui donne son propre débit.',
    'Une ACL IPv4 ne reconnaît jamais un paquet IPv6. Dans une class-map <code>match-any</code>, mets deux lignes : la liste IPv4 et la liste IPv6 du site.',
    'Ordre de frappe : ACL, class-maps de site, class-maps d\'application, <code>WAN-ENFANT</code>, puis <code>WAN-SITES</code> avec <code>shape average 19000000</code> et <code>service-policy WAN-ENFANT</code> sous chaque site, puis <code>service-policy output WAN-SITES</code> sur <code>gi1</code>.',
  ],
  solution: { 'rt-siege': S('enable', 'show policy-map interface gi2 input | include Class-map|packets', 'configure terminal', 'ip access-list extended VERS-LYON', ' permit ip any 10.69.0.0 0.0.255.255', 'ipv6 access-list VERS-LYON-V6', ' permit ipv6 any 2001:db8:69::/48', 'ip access-list extended VERS-NANTES', ' permit ip any 10.44.0.0 0.0.255.255', 'ipv6 access-list VERS-NANTES-V6', ' permit ipv6 any 2001:db8:44::/48', 'class-map match-any SITE-LYON', ' match access-group name VERS-LYON', ' match access-group name VERS-LYON-V6', 'class-map match-any SITE-NANTES', ' match access-group name VERS-NANTES', ' match access-group name VERS-NANTES-V6', CLASSES, 'policy-map WAN-ENFANT', ' class VOIX', '  priority 1700', ' class SIGNALISATION', '  bandwidth remaining percent 5', ' class VISIO', '  bandwidth remaining percent 25', ' class DONNEES', '  bandwidth remaining percent 40', ' class FOND', '  bandwidth remaining percent 5', ' class class-default', '  bandwidth remaining percent 25', '  fair-queue', 'policy-map WAN-SITES', ' class SITE-LYON', '  shape average 19000000', '  service-policy WAN-ENFANT', ' class SITE-NANTES', '  shape average 9500000', '  service-policy WAN-ENFANT', 'interface gi1', ' service-policy output WAN-SITES', 'end', 'show policy-map interface gi1 output', 'write memory') },
},
// ------------------------------------------------------------------ 3
{
  id: 'cciqos-3', n: 3, title: 'Tout marche, sauf en IPv6', level: 'Intermédiaire', mins: 30, kind: 'panne',
  brief: `<p><b>Panne.</b> Hugo, du Service Desk à Lyon : « Depuis que la moitié des postes est passée en IPv6, <b>tout</b> le monde se plaint. La voix hache, même chez ceux qui sont restés en IPv4. L'ERP rame, mais pas pour tous. Et vous me dites que la politique n'a pas changé ? »</p>
<p>Elle n'a pas changé, justement : <code>rt-siege</code> porte la politique d'Ondalis, écrite du temps de l'IPv4. Quatre fautes, et la première cache les autres.</p>${PLAN}${CALLS}
<ul><li>12 appels vers Lyon : 6 en IPv4, 6 en IPv6 ;</li><li>garde l'architecture : une mise en forme pour Lyon, une politique enfant, 2 000 kbit/s de priorité au plus ;</li><li>n'élargis aucun débit de mise en forme.</li></ul>`,
  routers: { 'rt-siege': {} },
  net: { devs: ['rt-siege', 'rt-lyon', 'sw-siege', 'sw-lyon'], flows: S_L({ VL6: { calls: 6 } }), ios: { 'rt-siege': `${MARQ_SIEGE.replace('set dscp af21', 'set ip dscp af21')}
${CLASSES.replace('match dscp ef', 'match ip dscp ef')}
${ENFANT('WAN-ENFANT', 600)}
ip access-list extended VERS-LYON
 permit ip any 10.69.0.0 0.0.255.255
class-map match-any SITE-LYON
 match access-group name VERS-LYON
policy-map WAN-SITES
 class SITE-LYON
  shape average 19000000
  service-policy WAN-ENFANT
interface GigabitEthernet1
 service-policy output WAN-SITES` } },
  objectives: [
    { t: 'Plus de file pleine chez l\'opérateur vers Lyon, sans élargir la mise en forme', c: L => noBloat(L, 'siege>lyon') && Object.values(L.D['rt-siege'].pmaps).every(p => p.cls.every(c => !c.shape || c.shape.pct != null || c.shape.avg <= 19000000)) },
    { t: 'La voix IPv6 est servie par la même file prioritaire que la voix IPv4', c: L => prio(L, 'VL6') > 0 && fl(L, 'VL4').path === fl(L, 'VL6').path },
    { t: 'MOS de 4,2 au moins dans les deux familles, priorité de 2 000 kbit/s au plus', c: L => mos(L, 'VL4', 'VL6') && prio(L, 'VL4') <= 2000 && prio(L, 'VL6') <= 2000 },
    { t: 'L\'ERP arrive à Lyon en AF21 dans les deux familles', c: L => ddel(L, 18, 'EL4', 'EL6') },
    { t: 'ERP : 1,6 Mbit/s au moins par famille', c: L => thr(L, { EL4: 1600, EL6: 1600 }) && noBloat(L, 'siege>lyon') },
    { t: 'Rien n\'est cassé : signalisation CS3, visio AF41, fond en CS1 dans les deux familles', c: L => ddel(L, 24, 'SL') && ddel(L, 34, 'CL') && ddel(L, 8, 'BL', 'YL') },
    { t: 'Compteurs relus sur Gi1, configuration enregistrée', c: L => seen(L, 'rt-siege', WAN, 'out') && A.saved(L, 'rt-siege') && mos(L, 'VL4', 'VL6') },
  ],
  hints: [
    'Lis les compteurs de l\'étage du haut, pas ceux de la voix : <code>show policy-map interface gi1 output</code>. Combien de trafic passe à côté de l\'étage de Lyon, dans la <code>class-default</code> du parent ? Rien ne le met en forme.',
    'Trois mots font la différence entre « IP » et « IPv4 » : une ACL <code>ip</code>, un <code>match ip dscp</code>, un <code>set ip dscp</code>. Cherche-les : <code>show running-config | include ip dscp</code>.',
    'Corrige dans l\'ordre du trajet, et relis après chaque correction. Une fois les deux familles au bon endroit, recompte les appels : 6 × 87,2 + 6 × 95,2.',
    'Site : une liste <code>ipv6 access-list</code> pour <code>2001:db8:69::/48</code>, ajoutée à <code>SITE-LYON</code>. Voix : <code>no match ip dscp ef</code>, puis <code>match dscp ef</code>. ERP : <code>set dscp af21</code>. Priorité : <code>priority 1200</code>.',
  ],
  solution: { 'rt-siege': S('enable', 'show policy-map interface gi1 output', 'show running-config | include ip dscp', 'show class-map SITE-LYON', 'configure terminal', 'ipv6 access-list VERS-LYON-V6', ' permit ipv6 any 2001:db8:69::/48', 'class-map match-any SITE-LYON', ' match access-group name VERS-LYON-V6', 'class-map match-any VOIX', ' no match ip dscp ef', ' match dscp ef', 'policy-map MARQUAGE-LAN', ' class M-ERP', '  set dscp af21', 'policy-map WAN-ENFANT', ' class VOIX', '  priority 1200', 'end', 'show policy-map interface gi1 output', 'write memory') },
},
// ------------------------------------------------------------------ 4
{
  id: 'cciqos-4', n: 4, title: 'Les mêmes files, à travers IPsec', level: 'Avancé', mins: 40, kind: 'construction',
  brief: `<p><b>Construction.</b> L'assureur a gagné : tout ce qui sort d'Aurora est désormais chiffré. <code>Tunnel10</code> (Lyon) et <code>Tunnel20</code> (Nantes) sont montés, GRE protégé par IPsec. Personne n'a pensé à la QoS : <code>Gi1</code> n'a plus de politique.</p>
<p>Écris l'étage des sites et adapte l'enfant. Les class-maps <code>SITE-LYON</code> et <code>SITE-NANTES</code> existent, l'enfant <code>WAN-ENFANT</code> aussi.</p>${CALLS}
<ul><li><b>aucune politique sur les interfaces Tunnel</b> : l'équipe d'exploitation ne surveille que <code>Gi1</code> ;</li><li><b>aucune liste d'accès modifiée</b> : l'auditeur les a visées, avec leurs adresses internes ;</li><li>Lyon entre 18 et 19 Mbit/s, Nantes entre 9 et 9,5 ;</li><li>20 appels vers Lyon (12 en IPv4, 8 en IPv6), 6 vers Nantes ; priorité de 2 500 kbit/s au plus par site ;</li><li>à l'arrivée, <b>aucun paquet refusé par l'anti-rejeu</b> d'IPsec, qui doit rester actif.</li></ul>`,
  routers: { 'rt-siege': {}, 'rt-lyon': {}, 'rt-nantes': {} },
  net: { devs: ['rt-siege', 'rt-lyon', 'rt-nantes', 'sw-siege', 'sw-lyon'], flows: Object.assign(S_L({ VL4: { calls: 12 }, VL6: { calls: 8 } }), S_N({ VN: { calls: 6 } })), ios: {
    'rt-siege': `${MARQ_SIEGE}\n${CLASSES}\n${ENFANT('WAN-ENFANT', 1700)}\n${SITES_ACL}\n${TUNS_SIEGE()}`,
    'rt-lyon': TUN(10, 2, SIEGE), 'rt-nantes': TUN(20, 2, SIEGE) } },
  objectives: [
    { t: 'Plus de file pleine chez l\'opérateur vers les deux sites, et leur débit est utilisé (17 et 8,3 Mbit/s)', c: L => noBloat(L, 'siege>lyon', 'siege>nantes') && sumThr(L, 'VL4', 'VL6', 'SL', 'CL', 'EL4', 'EL6', 'KL', 'BL', 'NL', 'YL') >= 17000 && sumThr(L, 'VN', 'EN', 'BN', 'NN') >= 8300 },
    { t: 'Voix prioritaire : MOS de 4,2 au moins vers les deux sites, dans les deux familles', c: L => mos(L, 'VL4', 'VL6', 'VN') && prio(L, 'VL4') > 0 },
    { t: 'Priorité de 2 500 kbit/s au plus par site, réservée à la voix', c: L => ['VL4', 'VL6', 'VN'].every(id => prio(L, id) > 0 && prio(L, id) <= 2500) && noPrio(L, 'CL', 'EL4', 'NL') },
    { t: 'Aucune politique sur les tunnels, les deux restent protégés par IPsec', c: L => !tunPol(L, 'rt-siege') && ['VL4', 'VN', 'EL6'].every(id => fl(L, id).enc === 'gre-ipsec') && !!A.pol(L, 'rt-siege', WAN, 'out') },
    { t: 'Listes d\'accès des sites intactes, et l\'étage de chaque site compte bien son trafic', c: L => aclTxt(L, 'rt-siege', 'VERS-LYON') === 'permit ip any 10.69.0.0 0.0.255.255' && aclTxt(L, 'rt-siege', 'VERS-NANTES') === 'permit ip any 10.44.0.0 0.0.255.255' && /SITE-LYON/.test(fl(L, 'EL6').path) && /SITE-NANTES/.test(fl(L, 'EN').path) },
    { t: 'Anti-rejeu actif et aucun paquet refusé, à Lyon comme à Nantes', c: L => ['rt-lyon', 'rt-nantes'].every(r => L.D[r].replay != null && replay(L, r + '|siege') === 0) && noBloat(L, 'siege>lyon', 'siege>nantes') && !!A.pol(L, 'rt-siege', WAN, 'out') },
    { t: 'ERP : 1,5 Mbit/s au moins par famille vers Lyon, 1,3 vers Nantes', c: L => thr(L, { EL4: 1500, EL6: 1500, EN: 1300 }) && noBloat(L, 'siege>lyon', 'siege>nantes') },
    { t: 'Rien n\'est cassé : les étiquettes arrivent intactes (EF, AF41, AF21)', c: L => ddel(L, 46, 'VL4', 'VL6', 'VN') && ddel(L, 34, 'CL') && ddel(L, 18, 'EL4', 'EL6', 'EN') },
    { t: 'Compteurs de Gi1 relus, les trois routeurs enregistrés', c: L => seen(L, 'rt-siege', WAN, 'out') && A.saved(L, 'rt-siege', 'rt-lyon', 'rt-nantes') && noBloat(L, 'siege>lyon') },
  ],
  hints: [
    'Écris l\'étage des sites, attache-le, puis regarde : <code>show policy-map interface gi1 output</code>. Tout tombe dans la <code>class-default</code> du parent. Quelles adresses porte un paquet quand il arrive à <code>Gi1</code> ?',
    'Deux façons de reconnaître un site après chiffrement : l\'adresse extérieure du tunnel, ou une copie de l\'en-tête intérieur. L\'auditeur t\'interdit de toucher aux listes : il reste la seconde.',
    'Recalcule la voix avec ce qui sort vraiment : 12 × 111,2 + 8 × 119,2 = 2 288 kbit/s. Puis regarde l\'arrivée : <code>show crypto ipsec sa</code> sur <code>rt-lyon</code>, ligne <code>replay failed</code>.',
    '<code>interface Tunnel10</code> puis <code>qos pre-classify</code>, et de même sur <code>Tunnel20</code>. <code>priority 2400</code>. Sur <code>rt-lyon</code> et <code>rt-nantes</code> : <code>crypto ipsec security-association replay window-size 1024</code>.',
  ],
  solution: {
    'rt-siege': S('enable', 'show interfaces Tunnel10', 'configure terminal', 'policy-map WAN-ENFANT', ' class VOIX', '  priority 2400', 'policy-map WAN-SITES', ' class SITE-LYON', '  shape average 19000000', '  service-policy WAN-ENFANT', ' class SITE-NANTES', '  shape average 9500000', '  service-policy WAN-ENFANT', 'interface Tunnel10', ' qos pre-classify', 'interface Tunnel20', ' qos pre-classify', 'interface gi1', ' service-policy output WAN-SITES', 'end', 'show policy-map interface gi1 output', 'write memory'),
    'rt-lyon': S('enable', 'show crypto ipsec sa', 'configure terminal', 'crypto ipsec security-association replay window-size 1024', 'end', 'clear crypto sa', 'show crypto ipsec sa', 'write memory'),
    'rt-nantes': S('enable', 'configure terminal', 'crypto ipsec security-association replay window-size 1024', 'end', 'clear crypto sa', 'show crypto ipsec sa', 'write memory'),
  },
  solOrder: ['rt-siege', 'rt-lyon', 'rt-nantes'],
},
// ------------------------------------------------------------------ 5
{
  id: 'cciqos-5', n: 5, title: 'Le cœur ne lit pas le DSCP', level: 'Avancé', mins: 35, kind: 'panne',
  brief: `<p><b>Panne.</b> Aurora teste un cœur MPLS privé à 40 Mbit/s entre Paris et Lyon. Sofiane a posé les politiques des deux PE. Son compte rendu : « Les politiques sont attachées, aucun message d'erreur. »</p>
<p>Celui de Hugo : « La voix hache <b>dans les deux sens</b>. La visio saute. Et à Lyon, plus aucun paquet n'arrive marqué : le Wi-Fi traite tout pareil. »</p>
<ul><li>quatre fautes, sur <code>pe-paris</code> et <code>pe-lyon</code> ;</li><li>plan du cœur : la voix en <b>EXP 5</b> prioritaire, la visio en <b>EXP 4</b>, l'ERP en <b>EXP 2</b> ;</li><li>aucun accès aux routeurs clients : ils marquent juste ;</li><li>priorité de <b>10 % du lien au plus</b>, dans chaque sens.</li></ul>`,
  routers: { 'pe-paris': {}, 'pe-lyon': {} },
  net: { devs: ['rt-siege', 'rt-lyon', 'pe-paris', 'pe-lyon', 'sw-siege', 'sw-lyon'], via: 'mpls', core: 40000, flows: { VL4: {}, VL6: {}, CL: {}, EL4: {}, EL6: {}, BL: {}, NL: {}, VR4: {}, VR6: {}, CR: {}, ER4: {}, ER6: {}, BR: {} }, ios: {
    'rt-siege': MARQ_SIEGE, 'rt-lyon': MARQ_LYON,
    'pe-paris': `class-map match-any CE-VOIX
 match ip dscp ef
class-map match-any COEUR-VOIX
 match dscp ef
class-map match-any COEUR-VISIO
 match mpls experimental topmost 4
class-map match-any COEUR-ERP
 match mpls experimental topmost 2
policy-map ENTREE-CLIENT
 class CE-VOIX
  set mpls experimental imposition 5
 class class-default
  set mpls experimental imposition 0
policy-map COEUR
 class COEUR-VOIX
  priority percent 10
 class COEUR-VISIO
  bandwidth remaining percent 30
 class COEUR-ERP
  bandwidth remaining percent 40
 class class-default
  bandwidth remaining percent 30
interface GigabitEthernet2
 service-policy input ENTREE-CLIENT
interface GigabitEthernet1
 service-policy output COEUR`,
    'pe-lyon': `class-map match-any COEUR-VOIX
 match mpls experimental topmost 5
class-map match-any COEUR-VISIO
 match mpls experimental topmost 4
class-map match-any COEUR-ERP
 match mpls experimental topmost 2
policy-map COEUR
 class COEUR-VOIX
  priority percent 1
 class COEUR-VISIO
  bandwidth remaining percent 30
 class COEUR-ERP
  bandwidth remaining percent 40
 class class-default
  bandwidth remaining percent 30
policy-map SORTIE-CLIENT
 class class-default
  set dscp default
interface GigabitEthernet1
 service-policy output COEUR
interface GigabitEthernet2
 service-policy output SORTIE-CLIENT` } },
  objectives: [
    { t: 'Paris vers Lyon : la voix des deux familles porte EXP 5 et prend la file prioritaire du cœur', c: L => ['VL4', 'VL6'].every(id => fl(L, id).exp === 5 && A.prio(L, id, 'cpath') > 0) },
    { t: 'Voix : MOS de 4,2 au moins dans les deux sens et dans les deux familles', c: L => mos(L, 'VL4', 'VL6', 'VR4', 'VR6') },
    { t: 'Priorité de 10 % du cœur au plus, réservée à la voix', c: L => ['VL4', 'VL6', 'VR4', 'VR6'].every(id => { const p = A.prio(L, id, 'cpath'); return p > 0 && p <= 4000; }) && ['CL', 'EL4', 'BL', 'CR', 'BR'].every(id => !A.prio(L, id, 'cpath')) },
    { t: 'Visio en EXP 4, ERP en EXP 2 depuis Paris, chacun dans une file garantie, sans perte pour la visio', c: L => fl(L, 'CL').exp === 4 && fl(L, 'EL4').exp === 2 && fl(L, 'EL6').exp === 2 && ['CL', 'EL4', 'EL6'].every(id => { const x = A.leaf(L, id, 'cpath'); return !!x && (!!x.cl.bwr || !!x.cl.bw) && x.name !== 'class-default'; }) && loss0(L, 'CL') },
    { t: 'À Lyon, les étiquettes d\'origine arrivent : EF, AF41, AF21, en IPv4 et en IPv6', c: L => ddel(L, 46, 'VL4', 'VL6') && ddel(L, 34, 'CL') && ddel(L, 18, 'EL4', 'EL6') },
    { t: 'Rien n\'est cassé : Lyon vers Paris, étiquettes intactes et visio sans perte', c: L => ddel(L, 46, 'VR4', 'VR6') && ddel(L, 34, 'CR') && loss0(L, 'CR') },
    { t: 'Compteurs du cœur relus sur les deux PE, configurations enregistrées', c: L => seen(L, 'pe-paris', WAN, 'out') && seen(L, 'pe-lyon', WAN, 'out') && A.saved(L, 'pe-paris', 'pe-lyon') && mos(L, 'VL6', 'VR4') },
  ],
  hints: [
    'Dans le cœur, un paquet commence par une étiquette MPLS. Sur <code>pe-paris</code>, <code>show policy-map interface gi1 output</code> : quelle classe reste à 0 paquet, et sur quel critère ?',
    'Remonte d\'une étape : <code>show policy-map interface gi2 input</code> sur <code>pe-paris</code>. Combien de paquets de voix y sont reconnus, alors que la moitié des appels est en IPv6 ? Et que devient tout ce qui n\'est pas de la voix ?',
    'Sans aucune politique, l\'imposition recopie déjà les trois premiers bits du DSCP dans EXP : 46 donne 5, 34 donne 4, 18 donne 2. Une politique d\'entrée n\'est utile que si l\'on veut autre chose.',
    '<code>pe-paris</code> : dans <code>COEUR-VOIX</code>, <code>no match dscp ef</code> puis <code>match mpls experimental topmost 5</code> ; sur <code>gi2</code>, <code>no service-policy input ENTREE-CLIENT</code>. <code>pe-lyon</code> : <code>priority percent 10</code>, et <code>no service-policy output SORTIE-CLIENT</code> sur <code>gi2</code>.',
  ],
  solution: {
    'pe-paris': S('enable', 'show policy-map interface gi1 output', 'show policy-map interface gi2 input', 'configure terminal', 'class-map match-any COEUR-VOIX', ' no match dscp ef', ' match mpls experimental topmost 5', 'interface gi2', ' no service-policy input ENTREE-CLIENT', 'end', 'show policy-map interface gi1 output', 'write memory'),
    'pe-lyon': S('enable', 'show policy-map interface gi1 output class COEUR-VOIX', 'show policy-map interface gi2 output', 'configure terminal', 'policy-map COEUR', ' class COEUR-VOIX', '  priority percent 10', 'interface gi2', ' no service-policy output SORTIE-CLIENT', 'end', 'show policy-map interface gi1 output', 'write memory'),
  },
  solOrder: ['pe-paris', 'pe-lyon'],
},
// ------------------------------------------------------------------ 6
{
  id: 'cciqos-6', n: 6, title: 'Ça marche. Fais mieux.', level: 'Avancé', mins: 35, kind: 'optimisation',
  brief: `<p><b>Optimisation.</b> Vers Lyon, à travers le tunnel, personne n'a appelé. La voix est parfaite. Mais Karim regarde les courbes : « L'ERP n'obtient pas son débit quand le catalogue se synchronise. La navigation est poussive. Et <code>rt-lyon</code> remplit son journal d'erreurs IPsec. Je ne veux <b>ni bit de plus, ni risque pour la voix</b>. »</p>
<p>Le catalogue ouvre 40 connexions, l'ERP 14. Ils partagent la même file.</p>
<ul><li>interdit : changer un <code>shape</code>, une part <code>bandwidth remaining</code>, la classe <code>VOIX</code>, ou désactiver l'anti-rejeu ;</li><li>ERP : <b>2,3 Mbit/s</b> en IPv4 et <b>1,8</b> en IPv6, sans rejet ; c'est le catalogue qui recule, sans tomber sous 1 Mbit/s ;</li><li>navigation : moins de <b>60 ms</b> d'attente pour un petit échange, donc un partage équitable entre flux dans <code>class-default</code> ;</li><li>fond : l'attente de la file doit passer sous <b>700 ms</b> ;</li><li>anti-rejeu : <b>zéro</b> paquet refusé.</li></ul><p>Mesure avant, mesure après.</p>`,
  routers: { 'rt-siege': {}, 'rt-lyon': {} },
  net: { devs: ['rt-siege', 'rt-lyon', 'sw-siege', 'sw-lyon'], flows: S_L({ KL: { nf: 40 } }), ios: {
    'rt-siege': `${MARQ_SIEGE}\n${CLASSES}\n${ENFANT('WAN-ENFANT', 1500, { fond: '\n  queue-limit 1000 packets', nofq: true, wred: '\n  random-detect' })}\n${PARENT}\n${TUN(10, 1, LYON)}`,
    'rt-lyon': TUN(10, 2, SIEGE) } },
  objectives: [
    { t: 'ERP : 2,3 Mbit/s en IPv4 et 1,8 en IPv6, sans rejet', c: L => thr(L, { EL4: 2300, EL6: 1800 }) && loss0(L, 'EL4', 'EL6') },
    { t: 'Le catalogue absorbe la congestion et garde 1 Mbit/s au moins', c: L => fl(L, 'KL').thr >= 1000 && fl(L, 'KL').loss > 0.001 && fl(L, 'KL').loss > fl(L, 'EL4').loss + 0.001 && loss0(L, 'EL4') },
    { t: 'Partage équitable entre les flux de class-default : un petit échange y attend moins de 60 ms', c: L => { const x = A.leaf(L, 'NL'), p = A.probe(L, { dir: 'rt-siege', to: 'lyon', dscp: 0, src: '10.10.0.1', dst: '10.69.0.1' }); return !!x && x.cl.fq && x.name === 'class-default' && !!p && p.q < 60; } },
    { t: 'File du fond : moins de 700 ms d\'attente, sans être coupé', c: L => fl(L, 'BL').q < 700 && fl(L, 'BL').thr >= 80 },
    { t: 'Zéro paquet refusé par l\'anti-rejeu de rt-lyon, toujours actif', c: L => L.D['rt-lyon'].replay != null && replay(L, 'rt-lyon|siege') === 0 },
    { t: 'Rien n\'a bougé par ailleurs : 19 Mbit/s, parts 5, 25, 40, 5 et 25, priorité 1 500, MOS intact', c: L => { const p = Object.values(L.D['rt-siege'].pmaps), sh = p.flatMap(x => x.cls.map(c => c.shape).filter(Boolean)), pct = id => { const x = A.leaf(L, id); return x && x.cl.bwr ? x.cl.bwr.pct : null; }; return sh.length === 1 && sh[0].avg === 19000000 && ['SL', 'CL', 'EL4', 'BL', 'NL'].map(pct).join() === '5,25,40,5,25' && prio(L, 'VL4') === 1500 && mos(L, 'VL4', 'VL6'); } },
    { t: 'Mesures relues après correction, les deux routeurs enregistrés', c: L => seen(L, 'rt-siege', WAN, 'out') && A.ev(L, 'sa', e => e.d === 'rt-lyon' && e.rp === 0) && A.saved(L, 'rt-siege', 'rt-lyon') && thr(L, { EL4: 2300 }) },
  ],
  hints: [
    'Prends une photo : <code>show policy-map interface gi1 output class DONNEES</code>, <code>class FOND</code> et <code>class class-default</code>, puis <code>show crypto ipsec sa</code> sur <code>rt-lyon</code>. Chaque plainte a son compteur.',
    'La table WRED de <code>DONNEES</code> n\'a qu\'une ligne : elle lit la precedence, et AF21 et AF23 ont la même. Pour désigner un perdant, il faut lire les six bits. Le DSCP extérieur est une copie : il suffit.',
    'Une file de 1 000 paquets au débit du fond, c\'est une dizaine de secondes d\'attente. Et <code>class-default</code> n\'a qu\'une file commune : le petit échange patiente derrière le gros. <code>ping 10.69.0.1</code> le mesure. Attention : après chiffrement, tous les flux d\'un tunnel se ressemblent.',
    '<code>no random-detect</code>, <code>random-detect dscp-based</code>, <code>random-detect dscp af21 40 60 10</code>, <code>random-detect dscp af23 15 30 5</code>. <code>no queue-limit</code> dans <code>FOND</code>, <code>fair-queue</code> dans <code>class-default</code>, avec <code>qos pre-classify</code> sur <code>Tunnel10</code> pour qu\'il distingue les flux (un vrai routeur demande en plus <code>fair-queue pre-classify</code>, que ce simulateur ne connaît pas). Sur <code>rt-lyon</code> : <code>crypto ipsec security-association replay window-size 1024</code>.',
  ],
  solution: {
    'rt-siege': S('enable', 'show policy-map interface gi1 output class DONNEES', 'show policy-map interface gi1 output class FOND', 'ping 10.69.0.1', 'configure terminal', 'policy-map WAN-ENFANT', ' class DONNEES', '  no random-detect', '  random-detect dscp-based', '  random-detect dscp af21 40 60 10', '  random-detect dscp af23 15 30 5', ' class FOND', '  no queue-limit', ' class class-default', '  fair-queue', 'interface Tunnel10', ' qos pre-classify', 'end', 'ping 10.69.0.1', 'show policy-map interface gi1 output', 'write memory'),
    'rt-lyon': S('enable', 'show logging', 'show crypto ipsec sa', 'configure terminal', 'crypto ipsec security-association replay window-size 1024', 'end', 'clear crypto sa', 'show crypto ipsec sa | include replay', 'write memory'),
  },
  solOrder: ['rt-siege', 'rt-lyon'],
},
// ------------------------------------------------------------------ 7
{
  id: 'cciqos-7', n: 7, title: 'De bout en bout, étiquette par étiquette', level: 'Avancé', mins: 40, kind: 'panne',
  brief: `<p><b>Panne.</b> Cette fois, c'est Lyon qui parle et le siège qui écoute. Karim : « Depuis la reprise par Ondalis, la voix de Lyon grésille, la visio se fige, et le Wi-Fi du siège ne donne la priorité à personne. Ondalis jure que <code>show policy-map</code> est impeccable. »</p>
<p>Quatre fautes, sur <b>trois équipements</b> : <code>sw-lyon</code>, <code>rt-lyon</code> et <code>rt-siege</code>. Corriger la première en révèle une autre.</p>${PLAN}
<ul><li>tunnel GRE et IPsec entre Lyon et le siège, contrat de Lyon à 20 Mbit/s ;</li><li>10 appels, 5 par famille ; <b>la priorité reste à 1 500 kbit/s</b> ;</li><li>la politique de fichiers interdit les listes d'accès de poste sur le routeur : un équipement qui triche se corrige <b>sur son port</b>.</li></ul>`,
  routers: { 'sw-lyon': {}, 'rt-lyon': {}, 'rt-siege': {} },
  net: { devs: ['rt-siege', 'rt-lyon', 'sw-siege', 'sw-lyon'], flows: L_S({ VR4: { calls: 5 }, VR6: { calls: 5 }, HR: {} }), ios: {
    'sw-lyon': `${PORT_CAMERA}\n${PHONES}\ninterface GigabitEthernet1/0/5\n description Poste de Hugo\ninterface GigabitEthernet1/0/22\n description Codec de visio\n trust device cisco-phone`,
    'rt-lyon': `${MARQ_LYON}\n${CLASSES_LYON}\n${ENFANT_LYON(1500)}\n${PARENT}\n${TUN(10, 2, SIEGE, '\n tunnel tos 0')}`,
    'rt-siege': `${TUN(10, 1, LYON)}\npolicy-map NETTOYAGE\n class class-default\n  set dscp default\ninterface Tunnel10\n service-policy input NETTOYAGE` } },
  objectives: [
    { t: 'L\'opérateur reçoit les vraies étiquettes : EF sur la voix, AF21 sur l\'atelier, CS1 sur la sauvegarde', c: L => fl(L, 'VR4').dWan === 46 && fl(L, 'VR6').dWan === 46 && fl(L, 'ER6').dWan === 18 && fl(L, 'BR').dWan === 8 },
    { t: 'Voix de Lyon : MOS de 4,2 au moins dans les deux familles, priorité inchangée à 1 500 kbit/s', c: L => mos(L, 'VR4', 'VR6') && prio(L, 'VR4') === 1500 && prio(L, 'VR6') === 1500 },
    { t: 'Le poste de Hugo est ramené à 0 sur son port et ne prend plus la file de la voix', c: L => fl(L, 'HR').dAcc === 0 && !prio(L, 'HR') },
    { t: 'La visio garde AF41 depuis son codec, sans perte', c: L => fl(L, 'CR').dAcc === 34 && loss0(L, 'CR') },
    { t: 'Au siège, tout arrive avec son étiquette : EF, AF41, CS5, AF21', c: L => ddel(L, 46, 'VR4', 'VR6') && ddel(L, 34, 'CR') && ddel(L, 40, 'KR') && ddel(L, 18, 'ER4', 'ER6') },
    { t: 'Rien n\'est cassé : téléphones toujours sous condition, caméra CS5, tunnel protégé, contrat respecté', c: L => [1, 2, 3, 4].every(p => A.port(L, 'sw-lyon', p).tdev) && fl(L, 'KR').dAcc === 40 && fl(L, 'VR4').enc === 'gre-ipsec' && noBloat(L, 'lyon>siege') },
    { t: 'Preuve à chaque étape : compteurs lus sur sw-lyon (port 5 ou 10), sur Gi1 de rt-lyon ; les trois équipements enregistrés', c: L => (seen(L, 'sw-lyon', 'GigabitEthernet1/0/5', 'in') || seen(L, 'sw-lyon', 'GigabitEthernet1/0/10', 'in')) && seen(L, 'rt-lyon', WAN, 'out') && A.saved(L, 'sw-lyon', 'rt-lyon', 'rt-siege') && ddel(L, 46, 'VR4') && fl(L, 'CR').dAcc === 34 },
  ],
  hints: [
    'Pars du milieu : <code>show policy-map interface gi1 output</code> sur <code>rt-lyon</code>. Toutes les classes de l\'enfant sont à 0, sauf une. L\'entrée du LAN, elle, compte juste. Que se passe-t-il entre les deux ?',
    'Un tunnel recopie le DSCP intérieur, <b>sauf</b> si on lui dit autre chose : <code>show running-config interface Tunnel10</code>. Une fois ce point corrigé, relis la classe <code>VOIX</code> : <code>offered rate</code> correspond-il à 10 appels ?',
    'Un port de commutateur Catalyst 9000 croit ce qu\'il reçoit, sauf condition. Le poste de Hugo devrait être jugé, le codec devrait être cru : c\'est exactement l\'inverse qui est configuré.',
    '<code>rt-lyon</code> : <code>no tunnel tos</code> sur <code>Tunnel10</code>. <code>sw-lyon</code> : politique <code>set dscp default</code> en entrée du port 5, <code>no trust device</code> sur le port 22. <code>rt-siege</code> : <code>no service-policy input NETTOYAGE</code> sur <code>Tunnel10</code>.',
  ],
  solution: {
    'rt-lyon': S('enable', 'show policy-map interface gi1 output', 'show running-config interface Tunnel10', 'configure terminal', 'interface Tunnel10', ' no tunnel tos', 'end', 'show policy-map interface gi1 output class VOIX', 'write memory'),
    'sw-lyon': S('enable', 'show running-config interface gi1/0/5', 'show running-config interface gi1/0/22', 'configure terminal', 'policy-map PORT-POSTE', ' class TOUT', '  set dscp default', 'interface gi1/0/5', ' service-policy input PORT-POSTE', 'interface gi1/0/22', ' no trust device', 'end', 'show policy-map interface gi1/0/5 input', 'write memory'),
    'rt-siege': S('enable', 'show policy-map interface Tunnel10 input', 'configure terminal', 'interface Tunnel10', ' no service-policy input NETTOYAGE', 'end', 'write memory'),
  },
  solOrder: ['rt-lyon', 'sw-lyon', 'rt-siege'],
},
// ------------------------------------------------------------------ 8
{
  id: 'cciqos-8', n: 8, title: 'Section QoS : quarante-cinq minutes', level: 'Avancé', mins: 45, kind: 'mélange',
  brief: `<p><b>Section de lab blanc.</b> Siège, Lyon et Nantes, tunnels GRE protégés par IPsec, IPv4 et IPv6. Lis <b>tout</b> avant de taper. Chaque tâche est tout ou rien.</p>${PLAN}${CALLS}
<ol class="must"><li><b>Panne, 4 points.</b> Siège vers Lyon : la voix (8 appels par famille) doit retrouver un MOS de 4,2, sans file pleine chez l'opérateur. Les listes d'accès ne se modifient pas.</li><li><b>Panne, 3 points.</b> L'ERP doit arriver à Lyon <b>et</b> à Nantes en AF21, dans la famille où il voyage, avec 1,8 Mbit/s au moins par famille à Lyon.</li><li><b>Optimisation, 3 points.</b> Vers Lyon, le catalogue recule avant l'ERP, qui ne perd rien. Aucune part de débit ne change.</li><li><b>Construction, 5 points.</b> <code>rt-lyon</code> n'a aucune politique de sortie. Contrat : 20 Mbit/s. Priorité de 2 000 kbit/s au plus pour 16 appels ; caméras et visio sans perte ; atelier à 0,9 Mbit/s au moins par famille ; la sauvegarde ne prend que ce que les autres laissent, 1 Mbit/s au moins, et n'est donc pas plafonnée.</li><li><b>Construction, 3 points.</b> Sur <code>sw-lyon</code>, la caméra passe à CS5 et n'entre jamais dans la file de la voix.</li><li><b>Construction, 3 points.</b> Visiteurs, à l'entrée de <code>Gi4</code> : remarqués CS1, plafonnés à 3 Mbit/s.</li><li><b>Optimisation, 2 points.</b> Anti-rejeu actif, zéro refus, aux deux bouts du tunnel de Lyon.</li><li><b>Interdiction, 2 points.</b> Nantes fonctionne : sa voix et son ERP ne doivent pas souffrir, et <code>rt-nantes</code> ne se touche pas.</li></ol>
<p>Les class-maps de sortie existent sur <code>rt-lyon</code>. Enregistre partout.</p>`,
  routers: { 'rt-siege': {}, 'rt-lyon': {}, 'sw-lyon': {} },
  net: { devs: ['rt-siege', 'rt-lyon', 'rt-nantes', 'sw-siege', 'sw-lyon'], flows: Object.assign({ VL4: { calls: 8 }, VL6: { calls: 8 }, CL: {}, EL4: {}, EL6: {}, KL: { nf: 40 }, BL: {}, NL: {} }, { VN: {}, EN: {}, NN: {} }, L_S({ VR4: { calls: 8 }, VR6: { calls: 8 }, GR: {} })), ios: {
    'rt-siege': `${MARQ_SIEGE.replace('set dscp af21', 'set ip dscp af21')}\n${CLASSES}\n${ENFANT('ENFANT-LYON', 1300)}\n${ENFANT('ENFANT-NANTES', 1000)}\n${SITES_ACL}\n${PARENT_SITES('ENFANT-LYON', 'ENFANT-NANTES')}\n${TUNS_SIEGE('', '\n qos pre-classify')}`,
    'rt-lyon': `${MARQ_LYON}\n${CLASSES_LYON}\n${TUN(10, 2, SIEGE)}`,
    'rt-nantes': `${TUN(20, 2, SIEGE)}\ncrypto ipsec security-association replay window-size 1024`,
    'sw-lyon': PHONES } },
  objectives: [
    { t: 'Tâche 1 : siège vers Lyon, MOS de 4,2 dans les deux familles, plus de file pleine, listes intactes', c: L => mos(L, 'VL4', 'VL6') && noBloat(L, 'siege>lyon') && aclTxt(L, 'rt-siege', 'VERS-LYON') === 'permit ip any 10.69.0.0 0.0.255.255', pts: 4 },
    { t: 'Tâche 2 : ERP en AF21 à Lyon et à Nantes, 1,8 Mbit/s au moins par famille à Lyon', c: L => ddel(L, 18, 'EL4', 'EL6', 'EN') && thr(L, { EL4: 1800, EL6: 1800 }) && noBloat(L, 'siege>lyon'), pts: 3 },
    { t: 'Tâche 3 : le catalogue recule avant l\'ERP, sans perte pour l\'ERP, parts inchangées', c: L => { const x = A.leaf(L, 'EL4'); return !!x && !!x.cl.bwr && x.cl.bwr.pct === 40 && loss0(L, 'EL4', 'EL6') && fl(L, 'KL').loss > 0.001 && fl(L, 'KL').thr >= 1000 && noBloat(L, 'siege>lyon'); }, pts: 3 },
    { t: 'Tâche 4 : sortie de rt-lyon écrite et dimensionnée, contrat respecté', c: L => noBloat(L, 'lyon>siege') && mos(L, 'VR4', 'VR6') && prio(L, 'VR4') > 0 && prio(L, 'VR4') <= 2000 && loss0(L, 'KR', 'CR') && thr(L, { ER4: 900, ER6: 900, BR: 1000 }), pts: 5 },
    { t: 'Tâche 5 : caméra en CS5 dès sw-lyon, jamais prioritaire', c: L => fl(L, 'KR').dAcc === 40 && !prio(L, 'KR'), pts: 3 },
    { t: 'Tâche 6 : visiteurs en CS1, 3 Mbit/s au plus, dès l\'entrée de Gi4', c: L => { const o = A.obs(L, 'rt-lyon', GUEST, 'in'), t = o ? o.classes.reduce((s, c) => s + c.items.reduce((x, it) => x + it.snt, 0), 0) : Infinity; return !!o && din(L, 8, 'GR') && o.classes.some(c => c.cl.police) && t <= 3050000 && fl(L, 'GR').thr > 0; }, pts: 3 },
    { t: 'Tâche 7 : anti-rejeu actif et zéro refus sur rt-lyon et rt-siege', c: L => ['rt-lyon', 'rt-siege'].every(r => L.D[r].replay != null) && replay(L, 'rt-lyon|siege') === 0 && replay(L, 'rt-siege|lyon') === 0 && noBloat(L, 'siege>lyon', 'lyon>siege'), pts: 2 },
    { t: 'Tâche 8 : Nantes n\'a rien senti : MOS de 4,2, ERP à 1,3 Mbit/s, tout enregistré', c: L => mos(L, 'VN') && fl(L, 'EN').thr >= 1300 && noBloat(L, 'siege>nantes') && A.saved(L, 'rt-siege', 'rt-lyon', 'sw-lyon', 'rt-nantes'), pts: 2 },
  ],
  hints: [
    'Dix minutes de lecture : classe les tâches par équipement, pas par numéro. Une tâche qui te bloque plus de huit minutes se note, et on passe à la suivante.',
    'Tâche 1 : compare les deux tunnels de <code>rt-siege</code>, ligne à ligne. L\'un a une ligne de plus que l\'autre. Puis recalcule la voix, chiffrée : 8 × 111,2 + 8 × 119,2 = 1 843 kbit/s.',
    'Tâche 2 : à Nantes, l\'ERP ne voyage qu\'en IPv6, et la ligne de marquage ne concerne que l\'IPv4. Tâche 6 : <code>police cir 3000000</code> avec <code>conform-action set-dscp-transmit cs1</code> marque et plafonne en une ligne.',
    'Tâche 4 : l\'enfant d\'abord, avec <code>priority 1900</code>, puis un parent à <code>shape average 19000000</code> dans <code>class-default</code>. Ici, un seul site distant : aucune classe ne lit une adresse, donc <code>qos pre-classify</code> n\'est pas nécessaire pour classer. Tâche 7 : la fenêtre se règle chez celui qui <b>reçoit</b>.',
  ],
  solution: {
    'rt-siege': S('enable', 'show policy-map interface gi1 output', 'show running-config interface Tunnel10', 'show running-config interface Tunnel20', 'configure terminal', 'interface Tunnel10', ' qos pre-classify', 'policy-map MARQUAGE-LAN', ' class M-ERP', '  set dscp af21', 'policy-map ENFANT-LYON', ' class VOIX', '  priority 1900', ' class DONNEES', '  random-detect dscp-based', '  random-detect dscp af21 40 60 10', '  random-detect dscp af23 15 30 5', 'crypto ipsec security-association replay window-size 1024', 'end', 'show policy-map interface gi1 output class SITE-LYON', 'write memory'),
    'sw-lyon': S('enable', 'configure terminal', 'class-map match-any TOUT', ' match any', 'policy-map PORT-CAMERA', ' class TOUT', '  set dscp cs5', 'interface gi1/0/10', ' service-policy input PORT-CAMERA', 'end', 'write memory'),
    'rt-lyon': S('enable', 'show class-map', 'configure terminal', ENFANT_LYON(1900), 'policy-map WAN-PARENT', ' class class-default', '  shape average 19000000', '  service-policy WAN-ENFANT', 'policy-map VISITEURS', ' class class-default', '  police cir 3000000 conform-action set-dscp-transmit cs1 exceed-action drop', 'interface gi4', ' service-policy input VISITEURS', 'interface gi1', ' service-policy output WAN-PARENT', 'crypto ipsec security-association replay window-size 1024', 'end', 'show policy-map interface gi1 output', 'show policy-map interface gi4 input', 'write memory'),
  },
  solOrder: ['rt-siege', 'sw-lyon', 'rt-lyon'],
},
];
// blocs réutilisés par les terminaux guidés de games.js
Q.CFG = { MARQ_SIEGE, MARQ_LYON, CLASSES, CLASSES_LYON, ENFANT, ENFANT_LYON, PARENT, PARENT_SITES, SITES_ACL, TUN, TUNS_SIEGE, WRED, LYON, NANTES, SIEGE, S_L, S_N, L_S, PORT_CAMERA, PHONES };
G.LABS = LABS;
if (typeof module !== 'undefined') module.exports = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime — cours ENCQOS : les 8 missions, toutes au terminal (ISR 4000 et Catalyst 9300, IOS XE).
   L'apprenant part d'une configuration écrite par quelqu'un d'autre : il la lit, trouve ce qu'elle fait vraiment,
   puis la corrige ou la complète. Les objectifs lisent l'état du réseau simulé (classe obtenue par chaque flux,
   DSCP, débit, pertes, MOS, politique attachée), pas la frappe. */
(function (G) {
'use strict';
const Q = G.EQOS, A = Q.api;
const WAN = 'GigabitEthernet0/0/0', LAN = 'GigabitEthernet0/0/1', GUEST = 'GigabitEthernet0/0/2';
const ALL = ['rt-siege', 'rt-log', 'sw-siege', 'sw-log01'];

// ================================================================ configurations de référence
const ACLS = `ip access-list extended ACL-ERP
 permit tcp host 10.10.20.25 eq 443 10.60.0.0 0.0.255.255
ip access-list extended ACL-CATALOGUE
 permit tcp host 10.10.20.26 eq 873 10.60.0.0 0.0.255.255
ip access-list extended ACL-SAUVEGARDE
 permit tcp host 10.10.20.30 host 10.60.60.31 range 2500 3300`;
const MARQ_SIEGE = `${ACLS}
class-map match-any M-ERP
 match access-group name ACL-ERP
class-map match-any M-CATALOGUE
 match access-group name ACL-CATALOGUE
class-map match-any M-FOND
 match access-group name ACL-SAUVEGARDE
 match protocol attribute business-relevance business-irrelevant
policy-map MARQUAGE-LAN
 class M-ERP
  set dscp af21
 class M-CATALOGUE
  set dscp af23
 class M-FOND
  set dscp cs1
interface GigabitEthernet0/0/1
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
const PARENT = (bc = ' 190000 0') => `policy-map WAN-PARENT
 class class-default
  shape average 19000000${bc}
  service-policy WAN-ENFANT
interface GigabitEthernet0/0/0
 service-policy output WAN-PARENT`;
const ENFANT = (o = {}) => `policy-map WAN-ENFANT
 class VOIX
  priority ${o.v || 1000}
 class SIGNALISATION
  bandwidth remaining percent 5
 class VISIO
  bandwidth remaining percent 25
 class DONNEES
  bandwidth remaining percent ${o.d || 40}${o.wred || ''}
 class FOND
  bandwidth remaining percent 5${o.fond || ''}
 class class-default
  bandwidth remaining percent 25
  fair-queue`;
const CLASSES_LOG = `${CLASSES.replace(' af21 af23', ' af21')}
class-map match-any CAMERAS
 match dscp cs5`;
const ENFANT_LOG = (o = {}) => `policy-map WAN-ENFANT
 class VOIX
  priority ${o.v || '1000'}${o.vx || ''}
 class SIGNALISATION
  bandwidth remaining percent 5
 class VISIO
  bandwidth remaining percent 20
 class CAMERAS
  bandwidth remaining percent 40${o.cam || ''}
 class DONNEES
  bandwidth remaining percent 15
 class FOND
  bandwidth remaining percent 5
 class class-default
  bandwidth remaining percent 15
  fair-queue`;
const MARQ_LOG = `ip access-list extended ACL-EXPEDITIONS
 permit tcp host 10.60.60.21 host 10.10.20.25 eq 443
ip access-list extended ACL-RAPATRIEMENT
 permit tcp host 10.60.60.31 range 2500 3300 host 10.10.20.30
class-map match-any M-EXPEDITIONS
 match access-group name ACL-EXPEDITIONS
class-map match-any M-FOND
 match access-group name ACL-RAPATRIEMENT
class-map match-any M-CAMERAS
 match protocol rtsp
policy-map MARQUAGE-LAN
 class M-EXPEDITIONS
  set dscp af21
 class M-FOND
  set dscp cs1
 class M-CAMERAS
  set dscp cs5
interface GigabitEthernet0/0/1
 service-policy input MARQUAGE-LAN`;
const SIEGE = { V1: {}, S1: {}, VI1: {}, M1: {}, K1: {}, B1: {}, N1: {}, Y1: {} };
const LOG = { V2: {}, S2: {}, VI2: {}, M2: {}, C2: {}, B2: {} };
const PLAN_SIEGE = `<div class="idgrid"><div><b>Voix, signalisation, visio</b><span>marquées à la source : EF, CS3, AF41</span></div><div><b>ERP</b><span>srv-erp 10.10.20.25, HTTPS (443), vers 10.60.0.0/16 : AF21</span></div><div><b>Catalogue</b><span>srv-media 10.10.20.26, rsync (873) : AF23</span></div><div><b>Sauvegarde</b><span>srv-bkp01 10.10.20.30 vers 10.60.60.31, TCP 2500 à 3300 : CS1</span></div><div><b>YouTube</b><span>salle de pause, HTTPS depuis Internet : CS1</span></div><div><b>Navigation</b><span>HTTPS depuis Internet : reste à 0</span></div></div>`;
const PLAN_LOG = `<div class="idgrid"><div><b>Voix, signalisation, visio</b><span>EF, CS3, AF41 à la source</span></div><div><b>Caméras</b><span>10.60.70.22, RTSP, 6 Mbit/s constants, CS5 attendu</span></div><div><b>Expéditions</b><span>WMS vers l'ERP : AF21</span></div><div><b>Sauvegarde</b><span>srv-bkp03 vers le siège : CS1</span></div></div>`;

// ================================================================ assistants des objectifs
const fl = (L, id) => A.fl(L, id) || {};
const inC = (L, id, c) => A.inClass(L, id, c);
const only = (L, c, ids) => { const rn = L.F[ids[0]].dir; return Object.keys(L.F).filter(id => L.F[id].dir === rn).every(id => inC(L, id, c) === ids.includes(id)); };
const loss0 = (L, ...ids) => ids.every(id => (fl(L, id).loss || 0) < 0.005);
const leaf = (L, id) => A.leaf(L, id) || {};
const out = (L, rn) => A.pol(L, rn, WAN, 'out');
const seen = (L, d, i, dir) => A.ev(L, 'pmapif', e => e.d === d && e.i === i && e.dir === dir);
// classe parente qui met en forme, sur la politique de sortie WAN
const parent = (L, rn) => { const p = A.pm(L, rn, out(L, rn)); return p ? p.cls.find(c => c.name === 'class-default' && c.shape) || null : null; };
const shapeOk = (L, rn) => { const c = parent(L, rn); return !!c && c.shape.avg === 19000000; };
const tcOk = (L, rn) => { const c = parent(L, rn); return !!c && Q.shapeTc(c, 1e9) <= 10.01; };
const prioK = (L, id) => { const p = leaf(L, id).prio; if (!p) return 0; return p.kbps || (p.pct ? 19000 * p.pct / 100 : Infinity); };
const pctOf = (L, id) => { const c = leaf(L, id); return c.bwr && c.bwr.pct != null ? c.bwr.pct : null; };
const sumPct = (L, id) => { const rn = L.F[id].dir; const top = A.pm(L, rn, out(L, rn)); const ch = top && top.cls.find(c => c.child); const p = ch ? A.pm(L, rn, ch.child) : top; return p ? p.cls.reduce((s, c) => s + (c.bwr && c.bwr.pct || 0), 0) : 0; };
const wt = (L, id, v) => { const c = leaf(L, id); return c.wred === 'dscp' && c.wt ? c.wt[v] || null : null; };
const S = (...l) => l.join('\n');

const LABS = [
// ------------------------------------------------------------------ 1
{
  id: 'encqos-1', n: 1, title: 'Qui est dans quelle classe ?', level: 'Fondation', mins: 25,
  brief: `<p>Ondalis a livré une politique de sortie sur <code>rt-siege</code>. Le marquage en entrée est juste : le tableau ci-dessous donne le DSCP de chaque flux. Pourtant, à la sortie vers l'entrepôt, <b>presque personne n'est dans la bonne file</b>.</p>
<p>Lis les <code>class-map</code> et la <code>policy-map</code> comme le routeur les lit, puis corrige. Résultat attendu :</p>
<ul><li><code>VOIX</code> : la voix ; <code>SIGNALISATION</code> : la signalisation ; <code>VISIO</code> : la visio ;</li><li><code>DONNEES</code> : l'ERP <b>et</b> le catalogue ;</li><li><code>FOND</code> : la sauvegarde et YouTube, <b>rien d'autre</b> ;</li><li><code>class-default</code> : la navigation.</li></ul>
<p>Ne touche ni aux débits des files, ni à la politique d'entrée. Il y a quatre défauts.</p>${PLAN_SIEGE}`,
  routers: { 'rt-siege': {} },
  net: { devs: ALL, flows: SIEGE, ios: { 'rt-siege': `${MARQ_SIEGE}
ip access-list extended ACL-FOND
 remark Tout ce qui n'est pas urgent
 permit tcp any 10.60.0.0 0.0.255.255
class-map match-any INTERACTIF
 match dscp ef cs3 af41
class-map match-any VOIX
 match dscp ef
class-map match-any SIGNALISATION
 match dscp 3
class-map match-any VISIO
 match dscp af41
class-map match-all DONNEES
 match dscp af21
 match dscp af23
class-map match-any FOND
 match dscp cs1
 match access-group name ACL-FOND
policy-map WAN-ENFANT
 class INTERACTIF
  bandwidth remaining percent 10
 class VOIX
  priority 1000
 class SIGNALISATION
  bandwidth remaining percent 5
 class VISIO
  bandwidth remaining percent 20
 class DONNEES
  bandwidth remaining percent 35
 class FOND
  bandwidth remaining percent 5
 class class-default
  bandwidth remaining percent 25
  fair-queue
${PARENT()}` } },
  objectives: [
    { t: 'La voix est servie par la classe VOIX', c: L => inC(L, 'V1', 'VOIX') },
    { t: 'La signalisation (CS3) est servie par la classe SIGNALISATION', c: L => inC(L, 'S1', 'SIGNALISATION') },
    { t: 'La visio (AF41) est servie par la classe VISIO', c: L => inC(L, 'VI1', 'VISIO') },
    { t: 'L\'ERP et le catalogue sont tous deux dans DONNEES, et eux seuls', c: L => only(L, 'DONNEES', ['M1', 'K1']) },
    { t: 'FOND ne contient que la sauvegarde et YouTube ; la navigation est dans class-default', c: L => only(L, 'FOND', ['B1', 'Y1']) && fl(L, 'N1').path === 'class-default > class-default' },
    { t: 'La politique WAN-PARENT est toujours attachée en sortie, avec ses compteurs relus (show policy-map interface)', c: L => out(L, 'rt-siege') === 'WAN-PARENT' && seen(L, 'rt-siege', WAN, 'out') },
    { t: 'La configuration corrigée est enregistrée', c: L => A.saved(L, 'rt-siege') && inC(L, 'V1', 'VOIX') },
  ],
  hints: [
    'Commence par les compteurs : <code>show policy-map interface gi0/0/0</code>. Une classe à « 0 packets » est une classe que personne n\'atteint : soit son critère est impossible, soit une classe placée <b>avant</b> a déjà pris le trafic.',
    'Le premier arrivé gagne : <code>INTERACTIF</code> est en tête et reconnaît EF, CS3 et AF41. Et <code>match-all</code> exige que toutes les lignes soient vraies à la fois : un paquet peut-il être AF21 <b>et</b> AF23 ?',
    'CS3 vaut 24, pas 3 : le 3 est une valeur de CoS ou de precedence. Quant à <code>ACL-FOND</code>, elle reconnaît tout le TCP qui va vers l\'entrepôt.',
    'Corrections : <code>policy-map WAN-ENFANT</code> puis <code>no class INTERACTIF</code> ; <code>class-map match-any DONNEES</code> (retaper le nom avec l\'autre mot-clé change le mode) ; dans <code>SIGNALISATION</code>, <code>no match dscp 3</code> puis <code>match dscp cs3</code> ; dans <code>FOND</code>, <code>no match access-group name ACL-FOND</code>.',
  ],
  solution: { 'rt-siege': S('enable', 'show policy-map interface gi0/0/0', 'show class-map', 'show ip access-lists', 'configure terminal', 'policy-map WAN-ENFANT', ' no class INTERACTIF', 'class-map match-any SIGNALISATION', ' no match dscp 3', ' match dscp cs3', 'class-map match-any DONNEES', 'class-map match-any FOND', ' no match access-group name ACL-FOND', 'end', 'show policy-map interface gi0/0/0 output', 'write memory') },
},
// ------------------------------------------------------------------ 2
{
  id: 'encqos-2', n: 2, title: 'Marquer au bon endroit, pour de bon', level: 'Fondation', mins: 30,
  brief: `<p>Deuxième lecture : la politique <code>MARQUAGE-LAN</code> de <code>rt-siege</code>. Ondalis l'a écrite avec NBAR2 (<i>Network-Based Application Recognition</i>). À la sortie, la visio et la signalisation ont perdu leur marquage, la navigation passe pour de l'ERP, et la sauvegarde n'est reconnue par personne.</p>
<p>Fais en sorte que chaque flux <b>entre dans le routeur</b> (interface <code>Gi0/0/1</code>) avec le DSCP du tableau :</p>
<ul><li>l'ERP se reconnaît à son serveur : NBAR voit <code>ssl</code> pour l'ERP <b>et</b> pour la navigation, il faut une <b>ACL</b> (nomme-la <code>ACL-ERP</code>) ;</li><li>YouTube : crée une classe <code>M-LOISIRS</code> fondée sur l'<b>attribut</b> NBAR <code>business-relevance business-irrelevant</code>, marquée CS1 ;</li><li>active la découverte des protocoles sur <code>Gi0/0/1</code> et lis le relevé.</li></ul>${PLAN_SIEGE}`,
  routers: { 'rt-siege': {} },
  net: { devs: ALL, flows: SIEGE, ios: { 'rt-siege': `ip access-list extended ACL-SAUVEGARDE
 permit tcp host 10.60.60.31 host 10.10.20.30 range 2500 3300
class-map match-any M-VOIX
 match protocol rtp-audio
class-map match-any M-ERP
 match protocol ssl
class-map match-any M-CATALOGUE
 match protocol rsync
class-map match-any M-SAUVEGARDE
 match access-group name ACL-SAUVEGARDE
policy-map MARQUAGE-LAN
 class M-VOIX
  set dscp ef
 class M-ERP
  set dscp af21
 class M-CATALOGUE
  set dscp af23
 class M-SAUVEGARDE
  set dscp cs1
 class class-default
  set dscp default
interface GigabitEthernet0/0/1
 service-policy output MARQUAGE-LAN
${CLASSES}
${ENFANT()}
${PARENT()}` } },
  objectives: [
    { t: 'MARQUAGE-LAN est appliquée en entrée de Gi0/0/1, et plus en sortie', c: L => A.pol(L, 'rt-siege', LAN, 'in') === 'MARQUAGE-LAN' && !A.pol(L, 'rt-siege', LAN, 'out') },
    { t: 'L\'ERP entre en AF21 et la navigation reste à 0', c: L => fl(L, 'M1').dIn === 18 && fl(L, 'N1').dIn === 0 },
    { t: 'Le catalogue entre en AF23 et la sauvegarde en CS1', c: L => fl(L, 'K1').dIn === 22 && fl(L, 'B1').dIn === 8 },
    { t: 'YouTube entre en CS1 par la classe M-LOISIRS, fondée sur l\'attribut business-relevance', c: L => { const cm = A.cm(L, 'rt-siege', 'M-LOISIRS'); return fl(L, 'Y1').dIn === 8 && fl(L, 'Y1').inCls === 'M-LOISIRS' && !!cm && cm.m.some(m => m.t === 'attr' && m.v === 'business-irrelevant'); } },
    { t: 'Voix, signalisation et visio gardent EF, CS3 et AF41, politique d\'entrée active', c: L => !!A.pol(L, 'rt-siege', LAN, 'in') && fl(L, 'V1').dIn === 46 && fl(L, 'S1').dIn === 24 && fl(L, 'VI1').dIn === 34 },
    { t: 'Découverte NBAR active sur Gi0/0/1, relevé consulté', c: L => !!A.D(L, 'rt-siege').ifs[LAN].nbar && A.ev(L, 'nbar', e => e.d === 'rt-siege') },
    { t: 'Configuration enregistrée une fois l\'ERP en AF21', c: L => A.saved(L, 'rt-siege') && fl(L, 'M1').dIn === 18 },
  ],
  hints: [
    'Le sens d\'abord : <code>show running-config interface gi0/0/1</code>. En <b>sortie</b> du LAN, une politique voit le trafic qui arrive de l\'entrepôt, pas celui qui y va.',
    'La ligne qui efface la visio et la signalisation est dans <code>class-default</code> : <code>set dscp default</code> remet à 0 tout ce qui n\'a pas été reconnu avant.',
    'Une ACL se lit dans le sens du paquet : source, puis destination. La sauvegarde part de 10.10.20.30 vers 10.60.60.31, port 2500 à 3300. Celle d\'Ondalis est à l\'envers.',
    'ERP : <code>ip access-list extended ACL-ERP</code>, <code>permit tcp host 10.10.20.25 eq 443 10.60.0.0 0.0.255.255</code>, puis dans <code>class-map match-any M-ERP</code> : <code>no match protocol ssl</code> et <code>match access-group name ACL-ERP</code>. YouTube : <code>match protocol attribute business-relevance business-irrelevant</code>.',
  ],
  solution: { 'rt-siege': S('enable', 'show running-config interface gi0/0/1', 'show policy-map MARQUAGE-LAN', 'show ip nbar protocol-attribute youtube', 'configure terminal', 'ip access-list extended ACL-ERP', ' permit tcp host 10.10.20.25 eq 443 10.60.0.0 0.0.255.255', 'no ip access-list extended ACL-SAUVEGARDE', 'ip access-list extended ACL-SAUVEGARDE', ' permit tcp host 10.10.20.30 host 10.60.60.31 range 2500 3300', 'class-map match-any M-ERP', ' no match protocol ssl', ' match access-group name ACL-ERP', 'class-map match-any M-LOISIRS', ' match protocol attribute business-relevance business-irrelevant', 'policy-map MARQUAGE-LAN', ' class M-LOISIRS', '  set dscp cs1', ' class class-default', '  no set dscp default', 'interface gi0/0/1', ' no service-policy output MARQUAGE-LAN', ' service-policy input MARQUAGE-LAN', ' ip nbar protocol-discovery', 'end', 'show ip nbar protocol-discovery interface gi0/0/1', 'show policy-map interface gi0/0/1 input', 'write memory') },
},
// ------------------------------------------------------------------ 3
{
  id: 'encqos-3', n: 3, title: 'Les parts du lien', level: 'Intermédiaire', mins: 30,
  brief: `<p>Classes et marquage sont justes. Mais la saison bat son plein : <b>14 appels</b> simultanés au lieu de 6. La voix grésille, l'ERP rame, et la sauvegarde se porte à merveille. La politique enfant <code>WAN-ENFANT</code> date d'une autre époque.</p>
<p>Lis-la, calcule ce que chaque classe reçoit vraiment, puis mets-la en accord avec le cahier des charges :</p>
<ul><li><b>VOIX</b> : prioritaire, assez pour 14 appels G.711 (87,2 kbit/s chacun), <b>sans dépasser 3 000 kbit/s</b> ;</li><li><b>VISIO</b> : <b>hors</b> de la file prioritaire, 25 % du reste ;</li><li><b>SIGNALISATION</b> : 5 % du reste ; <b>DONNEES</b> : 40 % ; <b>FOND</b> : 5 % ; <b>class-default</b> : 25 %, avec partage équitable entre les flux.</li></ul>
<p>Le parent met déjà en forme à 19 Mbit/s : n'y touche pas.</p>`,
  routers: { 'rt-siege': {} },
  net: { devs: ALL, flows: Object.assign({}, SIEGE, { V1: { calls: 14 } }), ios: { 'rt-siege': `${MARQ_SIEGE}
${CLASSES}
policy-map WAN-ENFANT
 class VOIX
  priority 512
 class SIGNALISATION
 class VISIO
  priority percent 40
 class DONNEES
  bandwidth remaining percent 5
 class FOND
  bandwidth remaining percent 60
 class class-default
  bandwidth remaining percent 35
${PARENT()}` } },
  objectives: [
    { t: 'VOIX : file prioritaire entre 1 221 et 3 000 kbit/s, MOS d\'au moins 4,2 avec 14 appels', c: L => prioK(L, 'V1') >= 1220 && prioK(L, 'V1') <= 3000 && A.mos(L, 'V1') >= 4.2 },
    { t: 'VISIO n\'est plus prioritaire : 25 % du reste, sans perte', c: L => !leaf(L, 'VI1').prio && pctOf(L, 'VI1') === 25 && loss0(L, 'VI1') },
    { t: 'SIGNALISATION a sa part : 5 % du reste', c: L => pctOf(L, 'S1') === 5 && loss0(L, 'S1') },
    { t: 'DONNEES : 40 % du reste, et l\'ERP atteint ses 3,8 Mbit/s', c: L => pctOf(L, 'M1') === 40 && fl(L, 'M1').thr >= 3800 },
    { t: 'FOND est ramené à 5 % du reste, sans être coupé', c: L => pctOf(L, 'B1') === 5 && fl(L, 'B1').thr >= 100 },
    { t: 'class-default : 25 % du reste et fair-queue ; le total des parts vaut 100 %', c: L => { const c = leaf(L, 'N1'); return c.name === 'class-default' && c.bwr && c.bwr.pct === 25 && c.fq && sumPct(L, 'N1') === 100; } },
    { t: 'Configuration enregistrée', c: L => A.saved(L, 'rt-siege') && prioK(L, 'V1') >= 1220 },
  ],
  hints: [
    '<code>show policy-map interface gi0/0/0 output class VOIX</code> : la ligne <code>Priority: 512 kbps … b/w exceed drops</code> compte les paquets de voix jetés par le plafond de la file prioritaire. 14 × 87,2 = 1 221 kbit/s.',
    'Dans une même classe, <code>priority</code> et <code>bandwidth</code> s\'excluent. Pour VISIO : <code>no priority</code>, puis <code>bandwidth remaining percent 25</code>.',
    'Retaper une commande remplace la valeur : <code>priority 1500</code> suffit. Les parts <code>bandwidth remaining</code> se calculent sur ce qui reste <b>après</b> la file prioritaire.',
    'Dans <code>policy-map WAN-ENFANT</code>, passe d\'une classe à l\'autre avec <code>class NOM</code>. N\'oublie pas <code>fair-queue</code> dans <code>class class-default</code>, puis <code>write memory</code>.',
  ],
  solution: { 'rt-siege': S('enable', 'show policy-map WAN-ENFANT', 'show policy-map interface gi0/0/0 output class VOIX', 'configure terminal', 'policy-map WAN-ENFANT', ' class VOIX', '  priority 1500', ' class SIGNALISATION', '  bandwidth remaining percent 5', ' class VISIO', '  no priority', '  bandwidth remaining percent 25', ' class DONNEES', '  bandwidth remaining percent 40', ' class FOND', '  bandwidth remaining percent 5', ' class class-default', '  bandwidth remaining percent 25', '  fair-queue', 'end', 'show policy-map interface gi0/0/0 output', 'write memory') },
},
// ------------------------------------------------------------------ 4
{
  id: 'encqos-4', n: 4, title: 'Une politique qui ne décidait de rien', level: 'Intermédiaire', mins: 30,
  brief: `<p>Changement de site : <code>rt-log</code>, à l'entrepôt. La politique enfant est irréprochable, relue deux fois. Et pourtant la voix qui <b>part de l'entrepôt</b> hache dès que la sauvegarde démarre. Les compteurs du routeur, eux, n'affichent <b>aucun rejet</b>.</p>
<p>Le contrat de l'opérateur vaut 20 Mbit/s sur un port à 1 Gbit/s. Termine le travail d'Ondalis :</p>
<ul><li>politique <b>hiérarchique</b> <code>WAN-PARENT</code> : mise en forme à <b>19 000 000 bit/s</b> (95 % du contrat) ;</li><li>Bc écrit pour un <b>Tc de 10 ms au plus</b> : c'est la règle du modèle commun à tous les routeurs. Un IOS classique en a besoin pour la voix ; ce routeur IOS XE affichera la valeur sans l'appliquer ;</li><li><code>WAN-ENFANT</code> à l'intérieur du parent ;</li><li>le parent, et lui seul, en sortie de <code>Gi0/0/0</code>.</li></ul>${PLAN_LOG}`,
  routers: { 'rt-log': {} },
  net: { devs: ALL, flows: LOG, ios: { 'rt-log': `${MARQ_LOG}
${CLASSES_LOG}
${ENFANT_LOG()}
policy-map WAN-PARENT
 class class-default
  shape average 25000000 2500000
interface GigabitEthernet0/0/0
 service-policy output WAN-ENFANT` } },
  objectives: [
    { t: 'La sortie WAN porte WAN-PARENT', c: L => out(L, 'rt-log') === 'WAN-PARENT' },
    { t: 'Le parent met en forme à 19 000 000 bit/s', c: L => shapeOk(L, 'rt-log') },
    { t: 'Tc vaut 10 ms au plus (Bc / CIR)', c: L => shapeOk(L, 'rt-log') && tcOk(L, 'rt-log') },
    { t: 'WAN-ENFANT est imbriquée dans class-default du parent', c: L => { const c = parent(L, 'rt-log'); return !!c && c.child === 'WAN-ENFANT'; } },
    { t: 'Plus aucune file pleine chez l\'opérateur', c: L => !A.prov(L, 'rt-log').bloat },
    { t: 'Voix de l\'entrepôt : MOS d\'au moins 4,2 ; visio et caméras sans perte', c: L => A.mos(L, 'V2') >= 4.2 && loss0(L, 'VI2', 'C2') },
    { t: 'Résultat relu sur l\'interface, puis enregistré', c: L => shapeOk(L, 'rt-log') && seen(L, 'rt-log', WAN, 'out') && A.saved(L, 'rt-log') },
  ],
  hints: [
    'Une file ne se forme que là où ça coince. Le port sort à 1 Gbit/s : tout y passe sans attendre, et c\'est l\'équipement de l\'opérateur qui jette, sans lire tes classes. Regarde <code>show policy-map interface gi0/0/0</code> : aucune file occupée.',
    'Tc = Bc / CIR. Ici 2 500 000 bits / 25 000 000 bit/s = 100 ms. Pour 10 ms à 19 Mbit/s : Bc = 190 000 bits. Ce n\'est pas ce Bc qui hache la voix : IOS XE l\'ignore. La cause est la file chez l\'opérateur.',
    'Une seule politique par sens et par interface : retire l\'ancienne avec <code>no service-policy output WAN-ENFANT</code> avant de poser <code>WAN-PARENT</code>.',
    '<code>policy-map WAN-PARENT</code>, <code>class class-default</code>, <code>shape average 19000000 190000 0</code>, <code>service-policy WAN-ENFANT</code> (sans <code>input</code> ni <code>output</code> : c\'est une imbrication).',
  ],
  solution: { 'rt-log': S('enable', 'show policy-map WAN-PARENT', 'show policy-map interface gi0/0/0', 'configure terminal', 'policy-map WAN-PARENT', ' class class-default', '  shape average 19000000 190000 0', '  service-policy WAN-ENFANT', 'interface gi0/0/0', ' no service-policy output WAN-ENFANT', ' service-policy output WAN-PARENT', 'end', 'show policy-map interface gi0/0/0 output', 'show interfaces gi0/0/0', 'write memory') },
},
// ------------------------------------------------------------------ 5
{
  id: 'encqos-5', n: 5, title: 'Trois couleurs pour les transporteurs', level: 'Intermédiaire', mins: 30,
  brief: `<p>Les chauffeurs attendent leur quai avec le Wi-Fi des transporteurs (<code>Gi0/0/2</code> de <code>rt-log</code>). Samira, la responsable de l'entrepôt, signale trois choses : leur Wi-Fi est « inutilisable », les images des caméras sautent, et la voix aussi. Il y a un <code>police</code> dans chacune de ces histoires.</p>
<ul><li><b>Transporteurs</b>, politique <code>TRANSPORTEURS</code> en entrée de <code>Gi0/0/2</code> : police à <b>deux vitesses</b>, CIR <b>2 Mbit/s</b>, PIR <b>4 Mbit/s</b> ; conforme : transmis ; au-dessus du CIR : transmis mais <b>remarqué CS1</b> ; au-dessus du PIR : jeté. Laisse IOS calculer les rafales.</li><li><b>Caméras</b> : elles émettent 6 Mbit/s en continu. Le garde-fou de la classe <code>CAMERAS</code> doit passer à <b>8 Mbit/s</b>.</li><li><b>Voix</b> : aucun policer dans la classe <code>VOIX</code>. La file prioritaire a déjà son propre plafond.</li></ul>${PLAN_LOG}`,
  routers: { 'rt-log': {} },
  net: { devs: ALL, flows: Object.assign({ G2: {} }, LOG), ios: { 'rt-log': `${MARQ_LOG}
${CLASSES_LOG}
${ENFANT_LOG({ vx: '\n  police cir 384000 conform-action transmit exceed-action drop', cam: '\n  police cir 5000000 conform-action transmit exceed-action drop' })}
${PARENT()}
policy-map TRANSPORTEURS
 class class-default
  police cir 2000000 bc 1500 conform-action transmit exceed-action drop
interface GigabitEthernet0/0/2
 service-policy input TRANSPORTEURS` } },
  objectives: [
    { t: 'Transporteurs : CIR 2 000 000 et PIR 4 000 000 bit/s, en entrée de Gi0/0/2', c: L => { const c = A.cls(L, 'rt-log', 'TRANSPORTEURS', 'class-default'); return !!c && !!c.police && c.police.cir === 2000000 && c.police.pir === 4000000 && A.pol(L, 'rt-log', GUEST, 'in') === 'TRANSPORTEURS'; } },
    { t: 'Trois actions : transmit, set-dscp-transmit cs1, drop', c: L => { const c = A.cls(L, 'rt-log', 'TRANSPORTEURS', 'class-default'), p = c && c.police; return !!p && p.conform.a === 'transmit' && p.exceed.a === 'set-dscp-transmit' && p.exceed.v === 8 && !!p.violate && p.violate.a === 'drop'; } },
    { t: 'Les transporteurs obtiennent plus de 2 Mbit/s sans dépasser 4', c: L => fl(L, 'G2').thr > 2000 && fl(L, 'G2').thr <= 4000 },
    { t: 'CAMERAS : garde-fou à 8 Mbit/s, images sans perte', c: L => { const p = leaf(L, 'C2').police; return inC(L, 'C2', 'CAMERAS') && !!p && p.cir === 8000000 && loss0(L, 'C2'); } },
    { t: 'VOIX : plus de policer, toujours prioritaire, MOS d\'au moins 4,2', c: L => !leaf(L, 'V2').police && !!leaf(L, 'V2').prio && A.mos(L, 'V2') >= 4.2 },
    { t: 'Compteurs des trois couleurs lus sur Gi0/0/2, configuration enregistrée', c: L => { const c = A.cls(L, 'rt-log', 'TRANSPORTEURS', 'class-default'); return !!c && !!c.police && c.police.pir === 4000000 && seen(L, 'rt-log', GUEST, 'in') && A.saved(L, 'rt-log'); } },
  ],
  hints: [
    '<code>show policy-map interface gi0/0/2</code> : bc vaut 1 500 octets, soit <b>un seul paquet</b>. TCP émet par rafales : presque tout dépasse. Sans <code>bc</code>, IOS prend 250 ms de trafic au CIR.',
    'Retaper <code>police …</code> remplace l\'ancien policer. Deux vitesses : <code>police cir 2000000 pir 4000000</code>. Tu entres alors dans le sous-mode <code>(config-pmap-c-police)#</code>, où se tapent les trois actions.',
    'Actions : <code>conform-action transmit</code>, <code>exceed-action set-dscp-transmit cs1</code>, <code>violate-action drop</code>.',
    'Dans <code>policy-map WAN-ENFANT</code> : <code>class VOIX</code> / <code>no police</code>, puis <code>class CAMERAS</code> / <code>police cir 8000000 conform-action transmit exceed-action drop</code>.',
  ],
  solution: { 'rt-log': S('enable', 'show policy-map interface gi0/0/2 input', 'show policy-map WAN-ENFANT', 'configure terminal', 'policy-map TRANSPORTEURS', ' class class-default', '  police cir 2000000 pir 4000000', '   conform-action transmit', '   exceed-action set-dscp-transmit cs1', '   violate-action drop', '  exit', ' exit', 'policy-map WAN-ENFANT', ' class VOIX', '  no police', ' class CAMERAS', '  police cir 8000000 conform-action transmit exceed-action drop', 'end', 'show policy-map interface gi0/0/2 input', 'show policy-map interface gi0/0/0 output class CAMERAS', 'write memory') },
},
// ------------------------------------------------------------------ 6
{
  id: 'encqos-6', n: 6, title: 'Choisir qui perd', level: 'Avancé', mins: 30,
  brief: `<p>L'ERP (AF21) et la synchronisation du catalogue (AF23) partagent la classe <code>DONNEES</code> de <code>rt-siege</code>. Quand la classe sature, le catalogue doit reculer <b>le premier</b>. Ondalis a activé <code>random-detect</code>, et l'ERP recule autant que le catalogue. Au passage, quelqu'un a donné à <code>FOND</code> une file de 4 000 paquets « pour ne rien perdre ».</p>
<ul><li><b>DONNEES</b> : WRED (<i>weighted random early detection</i>) fondé sur le <b>DSCP</b> ; AF21 entre <b>40 et 60</b> paquets, AF23 entre <b>15 et 30</b> ; probabilité maximale <b>1/10</b> pour AF21 et <b>1/5</b> pour AF23 ;</li><li>active la notification explicite de congestion (<b>ECN</b>) dans cette classe ;</li><li><b>FOND</b> : retour à la longueur de file par défaut ;</li><li>ne change aucune part de débit.</li></ul>`,
  routers: { 'rt-siege': {} },
  net: { devs: ALL, flows: Object.assign({}, SIEGE, { K1: { nf: 40 } }), ios: { 'rt-siege': `${MARQ_SIEGE}
${CLASSES}
${ENFANT({ d: 40, wred: '\n  random-detect\n  random-detect precedence 2 20 40 10', fond: '\n  queue-limit 4000 packets' })}
${PARENT()}` } },
  objectives: [
    { t: 'DONNEES : WRED fondé sur le DSCP', c: L => leaf(L, 'M1').wred === 'dscp' && inC(L, 'M1', 'DONNEES') && inC(L, 'K1', 'DONNEES') },
    { t: 'AF21 : seuils 40 et 60, probabilité 1/10', c: L => { const t = wt(L, 'M1', 18); return !!t && t[0] === 40 && t[1] === 60 && t[2] === 10; } },
    { t: 'AF23 : seuils 15 et 30, probabilité 1/5', c: L => { const t = wt(L, 'M1', 22); return !!t && t[0] === 15 && t[1] === 30 && t[2] === 5; } },
    { t: 'ECN actif dans DONNEES', c: L => !!leaf(L, 'M1').ecn && leaf(L, 'M1').wred === 'dscp' },
    { t: 'L\'ERP atteint 3,8 Mbit/s sans rejet, le catalogue absorbe la congestion', c: L => fl(L, 'M1').thr >= 3800 && fl(L, 'M1').loss < 0.001 && fl(L, 'K1').loss > 0.001 && fl(L, 'K1').thr > 1000 },
    { t: 'FOND a retrouvé sa file par défaut, avec 5 % du reste', c: L => leaf(L, 'B1').name === 'FOND' && !leaf(L, 'B1').ql && pctOf(L, 'B1') === 5 },
    { t: 'Table WRED relue sur l\'interface, configuration enregistrée', c: L => leaf(L, 'M1').wred === 'dscp' && seen(L, 'rt-siege', WAN, 'out') && A.saved(L, 'rt-siege') },
  ],
  hints: [
    '<code>show policy-map interface gi0/0/0 output class DONNEES</code> : la table WRED n\'a qu\'une ligne, « 2 ». AF21 vaut 18, AF23 vaut 22 : leurs trois premiers bits sont identiques, donc <b>même precedence</b>. WRED par precedence ne peut pas les distinguer.',
    'Retire d\'abord l\'ancien réglage : <code>no random-detect</code>. Puis <code>random-detect dscp-based</code>.',
    'La syntaxe des seuils : <code>random-detect dscp af21 40 60 10</code>, soit minimum, maximum, dénominateur de la probabilité.',
    'ECN : <code>random-detect ecn</code>. Et dans <code>class FOND</code> : <code>no queue-limit</code>. À 5 % du reste, 4 000 paquets font plusieurs dizaines de secondes d\'attente.',
  ],
  solution: { 'rt-siege': S('enable', 'show policy-map interface gi0/0/0 output class DONNEES', 'show policy-map interface gi0/0/0 output class FOND', 'configure terminal', 'policy-map WAN-ENFANT', ' class DONNEES', '  no random-detect', '  random-detect dscp-based', '  random-detect dscp af21 40 60 10', '  random-detect dscp af23 15 30 5', '  random-detect ecn', ' class FOND', '  no queue-limit', 'end', 'show policy-map WAN-ENFANT class DONNEES', 'show policy-map interface gi0/0/0 output class DONNEES', 'write memory') },
},
// ------------------------------------------------------------------ 7
{
  id: 'encqos-7', n: 7, title: 'L\'audit : cinq défauts, trois équipements', level: 'Avancé', mins: 40,
  brief: `<p>Karim, le DSI, veut un audit complet avant de payer la dernière facture d'Ondalis. Trois équipements, un symptôme par ligne, et une consigne : <b>corriger le défaut, pas le symptôme</b>.</p>
<ul><li>La visio de l'entrepôt arrive au siège avec un DSCP à 0.</li><li>Les caméras voyagent dans la file de la voix.</li><li>La voix de l'entrepôt perd des paquets, même la nuit.</li><li>Tout ce qui part du siège attend 250 ms.</li><li>L'ERP est traité comme de la navigation.</li></ul>
<p>Cibles : visio AF41, caméras <b>CS5</b> marquées <b>par le port</b> de <code>sw-log01</code> (politique <code>MARQUE-CAMERAS</code>), <code>priority 1000</code> pour la voix de l'entrepôt.</p>${PLAN_LOG}`,
  routers: { 'rt-siege': {}, 'rt-log': {}, 'sw-log01': {} },
  net: { devs: ALL, flows: Object.assign({}, SIEGE, LOG), ios: {
    'rt-siege': `${MARQ_SIEGE}
${CLASSES.replace('class-map match-any DONNEES\n match dscp af21 af23', 'class-map match-any DONNEES\n match precedence 3')}
${ENFANT()}
${PARENT().split('\ninterface')[0]}`,
    'rt-log': `${MARQ_LOG.replace(/class-map match-any M-CAMERAS\n.*\n/, '').replace(' class M-CAMERAS\n  set dscp cs5\n', '')}
${CLASSES_LOG}
${ENFANT_LOG({ v: 'percent 1' })}
${PARENT()}`,
    'sw-log01': `class-map match-any TOUT-CAMERA
 match any
policy-map MARQUE-CAMERAS
 class TOUT-CAMERA
  set dscp ef
interface range GigabitEthernet1/0/1 - 4
 trust device cisco-phone
interface GigabitEthernet1/0/10
 description Camera quai A
 service-policy input MARQUE-CAMERAS
interface GigabitEthernet1/0/22
 description Codec de visio de l'entrepot
 trust device cisco-phone` } },
  objectives: [
    { t: 'La visio de l\'entrepôt garde AF41 jusqu\'au siège', c: L => fl(L, 'VI2').dWan === 34 && inC(L, 'VI2', 'VISIO') },
    { t: 'sw-log01 : confiance conditionnelle toujours active sur les ports des postes IP (1 à 4), retirée du port du codec', c: L => [1, 2, 3, 4].every(p => A.sw(L, 'sw-log01', p).tdev) && !A.sw(L, 'sw-log01', 22).tdev },
    { t: 'Les caméras sont marquées CS5 par MARQUE-CAMERAS et servies par CAMERAS', c: L => { const c = A.cls(L, 'sw-log01', 'MARQUE-CAMERAS', 'TOUT-CAMERA'); return !!c && c.set === 40 && fl(L, 'C2').dAcc === 40 && inC(L, 'C2', 'CAMERAS') && loss0(L, 'C2'); } },
    { t: 'Voix de l\'entrepôt : priority 1000, MOS d\'au moins 4,2', c: L => prioK(L, 'V2') === 1000 && A.mos(L, 'V2') >= 4.2 },
    { t: 'rt-siege : WAN-PARENT active en sortie, plus de file pleine chez l\'opérateur', c: L => out(L, 'rt-siege') === 'WAN-PARENT' && !A.prov(L, 'rt-siege').bloat && A.mos(L, 'V1') >= 4.2 },
    { t: 'L\'ERP et le catalogue sont dans DONNEES, l\'ERP à 3,8 Mbit/s', c: L => only(L, 'DONNEES', ['M1', 'K1']) && fl(L, 'M1').thr >= 3800 },
    { t: 'Les trois équipements sont enregistrés, une fois corrigés', c: L => ['rt-siege', 'rt-log', 'sw-log01'].every(d => A.saved(L, d)) && fl(L, 'VI2').dWan === 34 && out(L, 'rt-siege') === 'WAN-PARENT' && prioK(L, 'V2') === 1000 },
  ],
  hints: [
    'Suis le paquet : port du commutateur, entrée du routeur, sortie du routeur. Sur <code>sw-log01</code> : <code>show running-config interface gi1/0/22</code>. <code>trust device cisco-phone</code> remet le DSCP à 0 tant qu\'aucun téléphone n\'est détecté.',
    'Caméras : <code>show policy-map MARQUE-CAMERAS</code>. La politique est au bon endroit et marque… EF. C\'est le commutateur qui les envoie dans la file de la voix.',
    '<code>priority percent 1</code> dans un parent à 19 Mbit/s : 190 kbit/s, soit deux appels. Sur <code>rt-siege</code>, <code>show policy-map interface</code> gi0/0/0 ne répond rien : aucune politique n\'est attachée.',
    'AF21 vaut 18, soit la precedence <b>2</b> (18 / 8), pas 3. Le plus net : <code>no match precedence 3</code>, puis <code>match dscp af21 af23</code>.',
  ],
  solution: {
    'sw-log01': S('enable', 'show running-config interface gi1/0/22', 'show policy-map interface gi1/0/10 input', 'configure terminal', 'interface gi1/0/22', ' no trust device', 'policy-map MARQUE-CAMERAS', ' class TOUT-CAMERA', '  set dscp cs5', 'end', 'write memory'),
    'rt-log': S('enable', 'show policy-map interface gi0/0/0 output class VOIX', 'configure terminal', 'policy-map WAN-ENFANT', ' class VOIX', '  priority 1000', 'end', 'write memory'),
    'rt-siege': S('enable', 'show policy-map interface gi0/0/0', 'show class-map DONNEES', 'configure terminal', 'class-map match-any DONNEES', ' no match precedence 3', ' match dscp af21 af23', 'interface gi0/0/0', ' service-policy output WAN-PARENT', 'end', 'show policy-map interface gi0/0/0 output', 'write memory'),
  },
  solOrder: ['sw-log01', 'rt-log', 'rt-siege'],
},
// ------------------------------------------------------------------ 8
{
  id: 'encqos-8', n: 8, title: 'Boss : le cahier des charges du 1er avril', level: 'Avancé', mins: 45,
  brief: `<p>Le nouvel entrepôt ouvre le 1<sup>er</sup> avril. Vingt appels par sens, le catalogue complet à recopier, des transporteurs partout. Karim te remet une page : le cahier des charges. Le marquage d'entrée est fait et juste des deux côtés. <b>Le reste est à toi.</b></p>
<p><b>rt-siege</b> : les classes existent, aucune politique de sortie. Écris <code>WAN-ENFANT</code> et <code>WAN-PARENT</code> :</p>
<ul><li>parent : 19 Mbit/s, Bc écrit pour un Tc de 10 ms au plus (règle du modèle commun, même si IOS XE n'applique pas ce Bc) ;</li><li>VOIX : <code>priority</code> suffisante pour 20 appels G.711, 3 000 kbit/s au plus ;</li><li>du reste : SIGNALISATION 5 %, VISIO 25 %, DONNEES 40 %, FOND 5 %, class-default 25 % avec <code>fair-queue</code> ;</li><li>DONNEES : WRED par DSCP, AF23 rejeté avant AF21 (à toi de choisir les seuils).</li></ul>
<p><b>rt-log</b> : une politique existe, avec <b>trois défauts</b>. Trouve-les. Cibles : mêmes règles pour le parent et la voix, caméras sans perte, transporteurs limités (CIR 2 Mbit/s, PIR 4 Mbit/s, l'excédent remarqué CS1, au-delà jeté).</p>${PLAN_SIEGE}${PLAN_LOG}`,
  routers: { 'rt-siege': {}, 'rt-log': {} },
  net: { devs: ALL, flows: Object.assign({}, SIEGE, LOG, { G2: {}, V1: { calls: 20 }, V2: { calls: 20 } }), ios: {
    'rt-siege': `${MARQ_SIEGE}
${CLASSES}`,
    'rt-log': `${MARQ_LOG}
${CLASSES_LOG.replace('class-map match-any CAMERAS\n match dscp cs5', 'class-map match-all CAMERAS\n match dscp cs5\n match dscp cs4')}
${ENFANT_LOG({ v: '1000' })}
${PARENT(' 1900000 0')}
policy-map TRANSPORTEURS
 class class-default
  police cir 20000000 conform-action transmit exceed-action drop
interface GigabitEthernet0/0/2
 service-policy input TRANSPORTEURS` } },
  objectives: [
    { t: 'rt-siege : parent à 19 Mbit/s, Tc de 10 ms au plus, attaché en sortie avec sa politique enfant', c: L => shapeOk(L, 'rt-siege') && tcOk(L, 'rt-siege') && !!parent(L, 'rt-siege').child },
    { t: 'rt-siege : 20 appels à MOS 4,2 au moins, file prioritaire de 3 000 kbit/s au plus', c: L => A.mos(L, 'V1') >= 4.2 && prioK(L, 'V1') >= 1744 && prioK(L, 'V1') <= 3000 },
    { t: 'rt-siege : parts du reste conformes (5, 25, 40, 5, 25) et fair-queue dans class-default', c: L => pctOf(L, 'S1') === 5 && pctOf(L, 'VI1') === 25 && pctOf(L, 'M1') === 40 && pctOf(L, 'B1') === 5 && pctOf(L, 'N1') === 25 && !!leaf(L, 'N1').fq },
    { t: 'rt-siege : WRED par DSCP dans DONNEES, le catalogue recule avant l\'ERP', c: L => { const c = leaf(L, 'M1'); if (c.wred !== 'dscp') return false; const a = Q.wredTh(c, 18, 64), b = Q.wredTh(c, 22, 64); return b.min < a.min && b.max <= a.max && fl(L, 'M1').thr >= 3800 && fl(L, 'M1').loss < fl(L, 'K1').loss; } },
    { t: 'rt-log : Tc ramené à 10 ms au plus, 20 appels à MOS 4,2 au moins', c: L => shapeOk(L, 'rt-log') && tcOk(L, 'rt-log') && A.mos(L, 'V2') >= 4.2 && prioK(L, 'V2') <= 3000 },
    { t: 'rt-log : les caméras sont servies par CAMERAS, sans perte', c: L => inC(L, 'C2', 'CAMERAS') && loss0(L, 'C2', 'VI2') },
    { t: 'rt-log : transporteurs à deux vitesses, excédent remarqué CS1', c: L => { const c = A.cls(L, 'rt-log', 'TRANSPORTEURS', 'class-default'), p = c && c.police; return !!p && p.cir === 2000000 && p.pir === 4000000 && p.exceed.a === 'set-dscp-transmit' && p.exceed.v === 8 && p.violate.a === 'drop' && A.pol(L, 'rt-log', GUEST, 'in') === 'TRANSPORTEURS'; } },
    { t: 'Les deux politiques relues sur leur interface WAN, configurations enregistrées', c: L => ['rt-siege', 'rt-log'].every(d => seen(L, d, WAN, 'out') && A.saved(L, d) && tcOk(L, d)) },
  ],
  hints: [
    'Fais le calcul avant de taper : 20 × 87,2 = 1 744 kbit/s, donc <code>priority 2000</code>. Tc = Bc / CIR : à 19 Mbit/s, 10 ms font Bc = 190 000 bits.',
    'Sur <code>rt-siege</code>, écris l\'enfant d\'abord : le parent ne peut imbriquer qu\'une politique qui existe déjà. Puis <code>service-policy output WAN-PARENT</code> sur <code>Gi0/0/0</code>.',
    'Sur <code>rt-log</code>, cherche : une class-map <code>match-all</code> impossible, un Bc de 1 900 000 bits (contraire au modèle, même sans effet sur IOS XE), un policer dix fois trop large. Et <code>priority 1000</code> ne couvre pas 20 appels : c\'est le cahier des charges qui a changé.',
    'WRED : <code>random-detect dscp-based</code>, puis par exemple <code>random-detect dscp af21 40 60 10</code> et <code>random-detect dscp af23 15 30 5</code>. Transporteurs : <code>police cir 2000000 pir 4000000 conform-action transmit exceed-action set-dscp-transmit cs1 violate-action drop</code>.',
  ],
  solution: {
    'rt-siege': S('enable', 'show class-map', 'show running-config interface gi0/0/0', 'configure terminal', 'policy-map WAN-ENFANT', ' class VOIX', '  priority 2000', ' class SIGNALISATION', '  bandwidth remaining percent 5', ' class VISIO', '  bandwidth remaining percent 25', ' class DONNEES', '  bandwidth remaining percent 40', '  random-detect dscp-based', '  random-detect dscp af21 40 60 10', '  random-detect dscp af23 15 30 5', ' class FOND', '  bandwidth remaining percent 5', ' class class-default', '  bandwidth remaining percent 25', '  fair-queue', 'policy-map WAN-PARENT', ' class class-default', '  shape average 19000000 190000 0', '  service-policy WAN-ENFANT', 'interface gi0/0/0', ' service-policy output WAN-PARENT', 'end', 'show policy-map interface gi0/0/0 output', 'write memory'),
    'rt-log': S('enable', 'show policy-map interface gi0/0/0 output', 'show class-map CAMERAS', 'show policy-map TRANSPORTEURS', 'configure terminal', 'class-map match-any CAMERAS', ' no match dscp cs4', 'policy-map WAN-ENFANT', ' class VOIX', '  priority 2000', 'policy-map WAN-PARENT', ' class class-default', '  shape average 19000000 190000 0', 'policy-map TRANSPORTEURS', ' class class-default', '  police cir 2000000 pir 4000000 conform-action transmit exceed-action set-dscp-transmit cs1 violate-action drop', 'end', 'show policy-map interface gi0/0/0 output', 'show policy-map interface gi0/0/2 input', 'write memory'),
  },
},
];
// blocs réutilisés par les terminaux guidés de games.js
Q.CFG = { ACLS, MARQ_SIEGE, CLASSES, PARENT, ENFANT, CLASSES_LOG, ENFANT_LOG, MARQ_LOG, SIEGE, LOG };
G.LABS = LABS;
if (typeof module !== 'undefined') module.exports = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

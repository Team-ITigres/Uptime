/* Uptime — cours QoS : les 8 missions. Toutes se résolvent entièrement au terminal (routeurs ISR 4000 en IOS-XE,
   Catalyst 9300 et 2960-X, postes Debian 13). Les objectifs lisent l'état du réseau simulé : configuration réellement
   appliquée, marquage DSCP de chaque flux à chaque étape, classe de sortie, débit écoulé, pertes, délai, gigue et MOS
   calculés par le modèle de files d'attente de sim.js. Les événements L.ev ne servent qu'aux actions d'observation
   (show policy-map interface, show ip sla statistics, iperf3, ping). */
(function (G) {
'use strict';
const Q = G.QOS;
const WAN = 'GigabitEthernet0/0/0', LAN = 'GigabitEthernet0/0/1', GUEST = 'GigabitEthernet0/0/2';
const ALL = ['rt-siege', 'rt-stade', 'sw-siege', 'sw-stade', 'adm-ql01', 'srv-bkp01', 'sonde-stade'];

// ================================================================ configurations de départ
// rt-siege tel qu'il est après la mission 2 : classification et marquage à l'entrée du LAN
const SIEGE_MARQ = `ip access-list extended ACL-SAUVEGARDE
 remark Copies Veeam de srv-bkp01 vers le depot du stade
 permit tcp host 10.10.20.30 10.20.20.0 0.0.0.255 range 2500 3300
ip access-list extended ACL-METIER
 remark Reponses de la billetterie et de l'ERP (srv-app)
 permit tcp host 10.10.20.25 eq 443 10.20.0.0 0.0.255.255
class-map match-any VOIX
 match dscp ef
class-map match-any SIGNALISATION
 match dscp cs3
class-map match-any VISIO
 match dscp af41
class-map match-any METIER
 match dscp af21
class-map match-any SAUVEGARDE
 match dscp cs1
class-map match-any M-METIER
 match access-group name ACL-METIER
class-map match-any M-SAUVEGARDE
 match access-group name ACL-SAUVEGARDE
policy-map MARQUAGE-LAN
 class M-METIER
  set dscp af21
 class M-SAUVEGARDE
  set dscp cs1
interface GigabitEthernet0/0/1
 service-policy input MARQUAGE-LAN`;
const STADE_CLASSES = `class-map match-any VOIX
 match dscp ef
class-map match-any SIGNALISATION
 match dscp cs3
class-map match-any VISIO
 match dscp af41`;
const STADE_LLQ = `${STADE_CLASSES}
policy-map WAN-ENFANT-STADE
 class VOIX
  priority 1000
 class SIGNALISATION
  bandwidth remaining percent 5
 class VISIO
  bandwidth remaining percent 30
 class class-default
  bandwidth remaining percent 65
policy-map WAN-PARENT-STADE
 class class-default
  shape average 19000000
  service-policy WAN-ENFANT-STADE
interface GigabitEthernet0/0/0
 service-policy output WAN-PARENT-STADE`;
const LIMITE = `policy-map LIMITE-WAN
 class class-default
  police cir 20000000 conform-action transmit exceed-action drop
interface GigabitEthernet0/0/0
 service-policy output LIMITE-WAN`;
const SIEGE_FLOWS = { V1: {}, S1: {}, VI1: {}, M1: {}, B1: {}, N1: {} };
// aide-mémoire affiché dans les briefs : adresses, ports et marquages réels des flux simulés
const PLAN_SIEGE = `<div class="idgrid"><div><b>Postes IP du siège</b><span>VLAN 110, 10.10.110.0/24, ports Gi1/0/1-12 de sw-siege ; RTP UDP 16384-32767, EF</span></div><div><b>IPBX (srv-ipbx)</b><span>10.10.20.40, SIP 5060, CS3</span></div><div><b>Codec de visio (salle du siège)</b><span>10.10.10.60, UDP 50020, AF41, 2,5 Mbit/s</span></div><div><b>Billetterie / ERP (srv-app)</b><span>10.10.20.25, HTTPS 443, non marqué</span></div><div><b>Dépôt Veeam (srv-bkp01)</b><span>10.10.20.30 vers 10.20.20.31 (srv-bkp02), TCP 2500-3300, non marqué</span></div><div><b>WAN</b><span>rt-siege 172.16.0.1/30 ⇄ rt-stade 172.16.0.2/30, CIR 20 Mbit/s</span></div></div>`;
const PLAN_STADE = `<div class="idgrid"><div><b>Postes IP du stade</b><span>VLAN 120, 10.20.120.0/24, ports Gi1/0/1-12 de sw-stade, EF + CoS 5 sur le VLAN voix</span></div><div><b>Codec de visio de la régie</b><span>10.20.10.60, port Gi1/0/22, AF41</span></div><div><b>Encodeur de l'écran géant</b><span>10.20.10.77, port Gi1/0/20, SRT UDP 9000, marque EF, 6 Mbit/s</span></div><div><b>Wi-Fi invités</b><span>VLAN 30, 10.20.30.0/24, entre par Gi0/0/2 de rt-stade</span></div><div><b>Sonde de mesure</b><span>sonde-stade 10.20.20.50, iperf3 en service (port 5201)</span></div><div><b>Lien montant</b><span>sw-stade Gi1/0/48 ⇄ rt-stade Gi0/0/1</span></div></div>`;
const STADE_LIGHT = { V2: {}, S2: {}, VI2: {}, M2: {} };

// ================================================================ assistants des objectifs
const A = Q.api;
const fl = (L, id) => A.fl(L, id) || {};
const leaf = (L, id) => A.leaf(L, id);
const shaped = (L, rn) => { const s = A.shape(L, rn); return s != null && s >= 18000000 && s <= 20000000; };
const wanPol = (L, rn) => A.pol(L, rn, WAN, 'out');
// débit prioritaire configuré pour la classe qui porte le flux (kbit/s), rapporté au débit du shaper
function prioKbps(L, id) {
  const c = leaf(L, id); if (!c || !c.prio) return 0; const s = A.shape(L, L.F[id].dir) || 1e9;
  return c.prio.kbps ? c.prio.kbps : c.prio.pct ? s * c.prio.pct / 100 / 1000 : 1e6;
}
// part garantie (kbit/s) d'une classe non prioritaire sous le shaper : bandwidth, ou pourcentage du reste après la priorité
function guarKbps(L, id) {
  const c = leaf(L, id); if (!c) return 0; const rn = L.F[id].dir; const s = A.shape(L, rn) || 1e9;
  if (c.bw) return c.bw.kbps ? c.bw.kbps : s * c.bw.pct / 100 / 1000;
  if (c.bwr && c.bwr.pct != null) { const voix = Object.keys(L.F).find(k => L.F[k].app === 'voix' && L.F[k].dir === rn); const p = voix ? prioKbps(L, voix) : 0; return (s / 1000 - p) * c.bwr.pct / 100; }
  return 0;
}
const mosOk = (L, id) => A.mos(L, id) >= 4.2;
const lossBelow = (L, id, x) => (fl(L, id).loss || 0) < x;
const portsAll = (L, sw, a, b, fn) => { for (let p = a; p <= b; p++) { const i = A.sw(L, sw, p); if (!i || !fn(i)) return false; } return true; };

const LABS = [
// ------------------------------------------------------------------ 1
{
  id: 'qos-1', n: 1, title: 'Mesurer avant de toucher', level: 'Fondation', mins: 20,
  brief: `<p>Samedi dernier, pendant le match, les téléphones du stade ont « grésillé » dès 21 h, au moment où la copie de sauvegarde Veeam démarrait vers le dépôt du stade. Karim veut des chiffres, pas des impressions.</p>
<p>Avant de changer quoi que ce soit, <b>installe une mesure permanente de la qualité vocale</b> entre les deux routeurs, puis confirme la congestion de bout en bout depuis le poste <code>adm-ql01</code>.</p>
<ul><li>Sonde Cisco IP SLA <b>udp-jitter n° 10</b> sur <code>rt-siege</code>, codec <b>G.711 loi A</b>, vers <code>172.16.0.2</code> port <code>16384</code>, marquée comme la voix (ToS <b>184</b> = DSCP EF).</li>
<li>Le répondeur IP SLA sur <code>rt-stade</code>, sinon la sonde n'a personne à qui parler.</li>
<li>Un test <code>iperf3</code> UDP marqué EF depuis <code>adm-ql01</code> vers la sonde <code>sonde-stade</code> (10.20.20.50).</li>
<li>Regarde où sont les pertes : sur le routeur, ou ailleurs ?</li></ul>${PLAN_SIEGE}`,
  routers: { 'rt-siege': {}, 'rt-stade': {}, 'adm-ql01': {} },
  net: { devs: ALL, flows: Object.assign({}, SIEGE_FLOWS, STADE_LIGHT) },
  objectives: [
    { t: 'Le répondeur IP SLA est actif sur rt-stade', c: L => !!A.D(L, 'rt-stade').responder },
    { t: 'rt-siege : IP SLA 10 en udp-jitter vers 172.16.0.2 port 16384, codec g711alaw', c: L => { const s = A.D(L, 'rt-siege').sla[10]; return !!s && s.type === 'udp-jitter' && s.dst === '172.16.0.2' && s.port === 16384 && s.codec === 'g711alaw'; } },
    { t: 'La sonde 10 est marquée comme la voix (tos 184, soit DSCP EF)', c: L => { const s = A.D(L, 'rt-siege').sla[10]; return !!s && s.tos === 184; } },
    { t: 'La sonde 10 est planifiée en permanence (life forever, start-time now)', c: L => { const sc = A.D(L, 'rt-siege').sched[10]; return !!sc && sc.life === 'forever'; } },
    { t: 'Relevé de show ip sla statistics : MOS de la sonde EF sous 3,6', c: L => A.ev(L, 'sla', e => e.d === 'rt-siege' && e.tos === 184 && e.mos < 3.6) },
    { t: 'Test iperf3 UDP marqué EF lancé depuis adm-ql01 vers sonde-stade', c: L => A.ev(L, 'iperf', e => e.h === 'adm-ql01' && e.udp && e.tos === 184) },
    { t: 'Interface WAN de rt-siege inspectée (show interfaces Gi0/0/0) : aucune perte locale, la file pleine est chez l\'opérateur', c: L => A.ev(L, 'showif', e => e.d === 'rt-siege' && e.i === WAN) && A.prov(L, 'rt-siege').bloat },
  ],
  hints: [
    'Commence par le répondeur : sur <code>rt-stade</code>, en configuration globale, <code>ip sla responder</code>.',
    'Sur <code>rt-siege</code> : <code>ip sla 10</code>, puis <code>udp-jitter 172.16.0.2 16384 codec g711alaw</code>. Tu passes en mode <code>(config-ip-sla-jitter)#</code> où se règle le <code>tos</code>.',
    'EF = DSCP 46. L\'octet ToS vaut DSCP × 4 = 184 (0xB8). Planifie avec <code>ip sla schedule 10 life forever start-time now</code>, puis <code>show ip sla statistics 10</code>.',
    'Sur <code>adm-ql01</code> : <code>iperf3 -c 10.20.20.50 -u -b 200K -l 172 --dscp EF</code>. Puis sur <code>rt-siege</code> : <code>show interfaces gi0/0/0</code> et compare « Total output drops » avec ce que mesure la sonde.',
  ],
  solution: {
    'rt-stade': 'enable\nconfigure terminal\nip sla responder\nend\nshow ip sla responder',
    'rt-siege': 'enable\nconfigure terminal\nip sla 10\n udp-jitter 172.16.0.2 16384 codec g711alaw\n tos 184\n frequency 30\nexit\nip sla schedule 10 life forever start-time now\nend\nshow ip sla configuration 10\nshow ip sla statistics 10\nshow interfaces gi0/0/0',
    'adm-ql01': 'ping -c 5 -Q 0xb8 sonde-stade\niperf3 -c 10.20.20.50 -u -b 200K -l 172 --dscp EF -t 10',
  },
  solOrder: ['rt-stade', 'rt-siege', 'adm-ql01'],
},
// ------------------------------------------------------------------ 2
{
  id: 'qos-2', n: 2, title: 'Classifier et marquer à l\'entrée', level: 'Fondation', mins: 25,
  brief: `<p>Les téléphones et le codec de visio marquent déjà leurs paquets (EF, CS3, AF41). Les serveurs, eux, n'ont rien marqué : la billetterie et la copie Veeam arrivent en DSCP 0, indiscernables de la navigation.</p>
<p>Sur <code>rt-siege</code>, construis la classification <b>MQC</b> et un marquage à l'entrée du LAN :</p>
<ul><li>deux ACL étendues : <code>ACL-SAUVEGARDE</code> (srv-bkp01 10.10.20.30 vers 10.20.20.0/24, TCP 2500 à 3300, ports de transfert Veeam) et <code>ACL-METIER</code> (réponses HTTPS de srv-app 10.10.20.25 vers les réseaux du stade 10.20.0.0/16) ;</li>
<li>les class-maps de sortie <code>VOIX</code> (EF), <code>SIGNALISATION</code> (CS3), <code>VISIO</code> (AF41), <code>METIER</code> (AF21), <code>SAUVEGARDE</code> (CS1) ;</li>
<li>une policy-map <code>MARQUAGE-LAN</code> qui marque la billetterie en <b>AF21</b> et la sauvegarde en <b>CS1</b>, appliquée <b>en entrée</b> de Gi0/0/1, <b>sans toucher</b> au marquage des téléphones.</li></ul>${PLAN_SIEGE}`,
  routers: { 'rt-siege': {} },
  net: { devs: ALL, flows: Object.assign({}, SIEGE_FLOWS) },
  objectives: [
    { t: 'La copie Veeam (srv-bkp01) sort du LAN marquée CS1', c: L => fl(L, 'B1').dIn === 8 },
    { t: 'La billetterie (srv-app, HTTPS) sort du LAN marquée AF21', c: L => fl(L, 'M1').dIn === 18 },
    { t: 'La voix reste EF et la visio AF41 après MARQUAGE-LAN (rien n\'est écrasé)', c: L => fl(L, 'V1').dIn === 46 && fl(L, 'VI1').dIn === 34 && fl(L, 'S1').dIn === 24 },
    { t: 'La navigation Internet reste en best effort (DSCP 0)', c: L => fl(L, 'N1').dIn === 0 && !!A.pol(L, 'rt-siege', LAN, 'in') },
    { t: 'class-map VOIX : reconnaît la voix et rien d\'autre', c: L => !!A.cm(L, 'rt-siege', 'VOIX') && Object.keys(L.F).every(id => A.matches(L, 'rt-siege', 'VOIX', id) === (id === 'V1')) },
    { t: 'class-maps SIGNALISATION et VISIO : chacune reconnaît exactement son flux', c: L => !!A.cm(L, 'rt-siege', 'SIGNALISATION') && !!A.cm(L, 'rt-siege', 'VISIO') && Object.keys(L.F).every(id => A.matches(L, 'rt-siege', 'SIGNALISATION', id) === (id === 'S1') && A.matches(L, 'rt-siege', 'VISIO', id) === (id === 'VI1')) },
    { t: 'class-maps METIER et SAUVEGARDE : reconnaissent la billetterie et la sauvegarde une fois marquées', c: L => !!A.cm(L, 'rt-siege', 'METIER') && !!A.cm(L, 'rt-siege', 'SAUVEGARDE') && Object.keys(L.F).every(id => A.matches(L, 'rt-siege', 'METIER', id) === (id === 'M1') && A.matches(L, 'rt-siege', 'SAUVEGARDE', id) === (id === 'B1')) },
  ],
  hints: [
    'Une ACL étendue nommée : <code>ip access-list extended ACL-SAUVEGARDE</code>, puis <code>permit tcp host 10.10.20.30 10.20.20.0 0.0.0.255 range 2500 3300</code>. Le joker est l\'inverse du masque.',
    'Attention : <code>class-map NOM</code> sans mot-clé crée une class-map <b>match-all</b>. Écris <code>class-map match-any VOIX</code> puis <code>match dscp ef</code>.',
    'Pour marquer, il faut des class-maps qui reconnaissent les flux <b>avant</b> marquage : <code>class-map match-any M-SAUVEGARDE</code> / <code>match access-group name ACL-SAUVEGARDE</code>. Dans <code>policy-map MARQUAGE-LAN</code>, <code>class M-SAUVEGARDE</code> puis <code>set dscp cs1</code>.',
    'Ne mets surtout pas de <code>set dscp default</code> dans class-default : tu effacerais EF. Applique avec <code>interface gi0/0/1</code> puis <code>service-policy input MARQUAGE-LAN</code>, et vérifie avec <code>show policy-map interface gi0/0/1 input</code>.',
  ],
  solution: {
    'rt-siege': `enable
configure terminal
ip access-list extended ACL-SAUVEGARDE
 remark Copies Veeam de srv-bkp01 vers le depot du stade
 permit tcp host 10.10.20.30 10.20.20.0 0.0.0.255 range 2500 3300
ip access-list extended ACL-METIER
 permit tcp host 10.10.20.25 eq 443 10.20.0.0 0.0.255.255
class-map match-any VOIX
 match dscp ef
class-map match-any SIGNALISATION
 match dscp cs3
class-map match-any VISIO
 match dscp af41
class-map match-any METIER
 match dscp af21
class-map match-any SAUVEGARDE
 match dscp cs1
class-map match-any M-METIER
 match access-group name ACL-METIER
class-map match-any M-SAUVEGARDE
 match access-group name ACL-SAUVEGARDE
policy-map MARQUAGE-LAN
 class M-METIER
  set dscp af21
 class M-SAUVEGARDE
  set dscp cs1
interface gi0/0/1
 service-policy input MARQUAGE-LAN
end
show class-map
show ip access-lists
show policy-map interface gi0/0/1 input`,
  },
},
// ------------------------------------------------------------------ 3
{
  id: 'qos-3', n: 3, title: 'La voix d\'abord : LLQ sous un shaper', level: 'Intermédiaire', mins: 30,
  brief: `<p>La classification est en place. Reste à <b>reprendre la main sur la file d'attente</b> : tant que <code>rt-siege</code> envoie à 1 Gbit/s sur un lien loué à 20 Mbit/s, c'est la file profonde de l'opérateur qui décide, et elle ne connaît pas EF.</p>
<p>Construis une politique <b>hiérarchique</b> sur la sortie WAN Gi0/0/0 de <code>rt-siege</code> :</p>
<ul><li><code>WAN-PARENT</code> : class-default mise en forme <b>juste sous le CIR</b> (entre 18 et 20 Mbit/s) avec la politique enfant ;</li>
<li><code>WAN-ENFANT</code> : file prioritaire (LLQ) pour <code>VOIX</code>, dimensionnée pour <b>8 appels G.711</b> sans dépasser un tiers du lien ; une part du reste pour <code>SIGNALISATION</code>, <code>VISIO</code> (au moins 2,5 Mbit/s garantis), <code>METIER</code> ; 5 % au plus pour <code>SAUVEGARDE</code> ; et <code>fair-queue</code> dans class-default.</li></ul><p>Huit appels G.711 sur Ethernet : 8 × 87,2 = 698 kbit/s. Le lien opérateur est garanti à 20 Mbit/s.</p>`,
  routers: { 'rt-siege': {} },
  net: { devs: ALL, flows: Object.assign({}, SIEGE_FLOWS), ios: { 'rt-siege': SIEGE_MARQ } },
  objectives: [
    { t: 'Sortie Gi0/0/0 : politique hiérarchique avec shaper entre 18 et 20 Mbit/s', c: L => shaped(L, 'rt-siege') && !!A.D(L, 'rt-siege').pmaps[wanPol(L, 'rt-siege')].cls.find(c => c.child) },
    { t: 'La voix est en file prioritaire, dimensionnée pour 8 appels G.711 (≥ 700 kbit/s) et ≤ 33 % du shaper', c: L => { const k = prioKbps(L, 'V1'); return k >= 700 && k <= (A.shape(L, 'rt-siege') || 0) * 0.33 / 1000; } },
    { t: 'MOS estimé siège → stade ≥ 4,2', c: L => mosOk(L, 'V1') },
    { t: 'Visio : au moins 2,5 Mbit/s garantis et moins de 0,5 % de pertes', c: L => guarKbps(L, 'VI1') >= 2500 && lossBelow(L, 'VI1', 0.005) },
    { t: 'Sauvegarde dans SAUVEGARDE avec 5 % au plus du reste, mais jamais affamée (≥ 1 Mbit/s écoulé)', c: L => { const c = leaf(L, 'B1'); return A.inClass(L, 'B1', 'SAUVEGARDE') && !!c && !!c.bwr && c.bwr.pct != null && c.bwr.pct <= 5 && fl(L, 'B1').thr >= 1000; } },
    { t: 'class-default en fair-queue et billetterie servie (≥ 2,9 Mbit/s)', c: L => { const c = leaf(L, 'N1'); return !!c && c.fq && fl(L, 'M1').thr >= 2900; } },
    { t: 'Plus de file pleine chez l\'opérateur, vérifié avec show policy-map interface', c: L => !A.prov(L, 'rt-siege').bloat && A.ev(L, 'pmapif', e => e.d === 'rt-siege') },
  ],
  hints: [
    'Une politique enfant d\'abord : <code>policy-map WAN-ENFANT</code>, <code>class VOIX</code>, <code>priority 1000</code> (kbit/s). Huit appels G.711 sur Ethernet : 8 × 87,2 = 698 kbit/s.',
    'Pour les autres classes, reste homogène : <code>bandwidth remaining percent</code> partout (5, 30, 25, 5, 35 par exemple). Dans class-default : <code>fair-queue</code>.',
    'Le parent : <code>policy-map WAN-PARENT</code>, <code>class class-default</code>, <code>shape average 19000000</code> puis <code>service-policy WAN-ENFANT</code>. Le shaper crée la congestion là où tu la contrôles.',
    'Applique : <code>interface gi0/0/0</code>, <code>service-policy output WAN-PARENT</code>. Vérifie avec <code>show policy-map interface gi0/0/0</code> : la voix doit afficher 0 en « b/w exceed drops ».',
  ],
  solution: {
    'rt-siege': `enable
configure terminal
policy-map WAN-ENFANT
 class VOIX
  priority 1000
 class SIGNALISATION
  bandwidth remaining percent 5
 class VISIO
  bandwidth remaining percent 30
 class METIER
  bandwidth remaining percent 25
 class SAUVEGARDE
  bandwidth remaining percent 5
 class class-default
  bandwidth remaining percent 35
  fair-queue
policy-map WAN-PARENT
 class class-default
  shape average 19000000
  service-policy WAN-ENFANT
interface gi0/0/0
 service-policy output WAN-PARENT
end
show policy-map WAN-PARENT
show policy-map interface gi0/0/0`,
  },
},
// ------------------------------------------------------------------ 4
{
  id: 'qos-4', n: 4, title: 'La frontière de confiance', level: 'Intermédiaire', mins: 30,
  brief: `<p>Au stade, <code>rt-stade</code> a reçu la même politique LLQ que le siège. Pourtant, la voix stade → siège reste médiocre. Hugo, du Service Desk, a aussi remarqué que <b>l'encodeur vidéo de l'écran géant</b> (port Gi1/0/20) marque tout son flux SRT en <b>EF</b> « parce que c'est de la vidéo en direct ».</p>
<p>Sur le Catalyst 2960-X <code>sw-stade</code>, quelqu'un a activé <code>mls qos</code> la semaine dernière. Pose une <b>frontière de confiance</b> propre :</p>
<ul><li>postes IP (Gi1/0/1 à 12) : confiance accordée <b>seulement si un téléphone Cisco est détecté</b>, en conservant EF ;</li>
<li>codec de visio (Gi1/0/22) et lien montant vers le routeur (Gi1/0/48) : confiance DSCP ;</li>
<li>l'encodeur (Gi1/0/20) reste <b>non fiable</b> : son EF ne doit pas entrer dans la file prioritaire ;</li>
<li>file de sortie prioritaire activée sur le lien montant.</li></ul>${PLAN_STADE}`,
  routers: { 'sw-stade': {}, 'rt-stade': {} },
  net: { devs: ALL, flows: { V2: {}, S2: {}, VI2: {}, M2: {}, E2: {}, B2: {}, V1: {} }, ios: { 'rt-stade': STADE_LLQ, 'sw-stade': 'mls qos' } },
  objectives: [
    { t: 'La voix du stade arrive au routeur marquée EF', c: L => fl(L, 'V2').dAcc === 46 },
    { t: 'Signalisation (CS3) et visio (AF41) conservent leur marquage', c: L => fl(L, 'S2').dAcc === 24 && fl(L, 'VI2').dAcc === 34 },
    { t: 'L\'encodeur de l\'écran géant est ramené en DSCP 0 : il n\'entre pas dans la LLQ', c: L => fl(L, 'E2').dAcc === 0 && !A.inClass(L, 'E2', 'VOIX') },
    { t: 'Ports des postes IP (Gi1/0/1-12) : trust device cisco-phone', c: L => portsAll(L, 'sw-stade', 1, 12, i => i.tdev) },
    { t: 'Lien montant Gi1/0/48 : confiance DSCP et file prioritaire de sortie', c: L => { const i = A.sw(L, 'sw-stade', 48); return !!i && i.trust === 'dscp' && i.pq && fl(L, 'V1').dDel === 46; } },
    { t: 'MOS estimé stade → siège ≥ 4,2', c: L => mosOk(L, 'V2') },
    { t: 'État de confiance vérifié avec show mls qos interface', c: L => A.ev(L, 'mlsif', e => e.d === 'sw-stade') },
  ],
  hints: [
    'Dès que <code>mls qos</code> est actif sur un 2960, tout port sans confiance <b>réécrit le DSCP à 0</b>. Vérifie : <code>show mls qos interface gi1/0/3</code>. Puis <code>show mls qos interface gi1/0/3 statistics</code> : la colonne 46 de « dscp: incoming » prouve que le téléphone marque bien EF ; c\'est le commutateur qui l\'efface.',
    '<code>mls qos trust device cisco-phone</code> seul ne suffit pas : il conditionne une confiance qu\'il faut aussi déclarer (<code>mls qos trust dscp</code>). Utilise <code>interface range gi1/0/1 - 12</code>.',
    'Pourquoi pas <code>mls qos trust cos</code> ? La table cos-dscp par défaut transforme CoS 5 en DSCP 40 (CS5), pas 46 : regarde <code>show mls qos maps cos-dscp</code>.',
    'Ne touche pas Gi1/0/20 : sans confiance, l\'EF de l\'encodeur devient 0. Sur Gi1/0/48 : <code>mls qos trust dscp</code> et <code>priority-queue out</code>. Contrôle ensuite <code>show policy-map interface gi0/0/0</code> sur rt-stade.',
  ],
  solution: {
    'sw-stade': `enable
show mls qos
show mls qos interface gi1/0/3
show mls qos interface gi1/0/3 statistics
show mls qos maps cos-dscp
configure terminal
interface range gi1/0/1 - 12
 mls qos trust device cisco-phone
 mls qos trust dscp
 priority-queue out
interface gi1/0/22
 mls qos trust dscp
interface gi1/0/48
 mls qos trust dscp
 priority-queue out
end
show mls qos interface gi1/0/3
show mls qos interface gi1/0/20
show mls qos interface gi1/0/48 queueing
copy running-config startup-config
`,
    'rt-stade': 'enable\nshow policy-map interface gi0/0/0 output class VOIX',
  },
  solOrder: ['sw-stade', 'rt-stade'],
},
// ------------------------------------------------------------------ 5
{
  id: 'qos-5', n: 5, title: 'Police n\'est pas mise en forme', level: 'Intermédiaire', mins: 30,
  brief: `<p>Ondalis a « respecté le contrat opérateur » sur <code>rt-stade</code> à sa façon : une policy-map <code>LIMITE-WAN</code> qui <b>police</b> toute la sortie à 20 Mbit/s. Résultat un soir de match : le Wi-Fi invités envoie ses vidéos, le policer coupe dans le tas, voix comprise.</p>
<ul><li>Remplace le policer de sortie par une politique hiérarchique <b>shape + LLQ</b> (<code>WAN-PARENT-STADE</code> / <code>WAN-ENFANT-STADE</code>, classes déjà prêtes à créer) ;</li>
<li>limite le Wi-Fi invités <b>à l'entrée</b> de Gi0/0/2 à 5 Mbit/s et marque-le en <b>CS1</b> (scavenger) ;</li>
<li>la régie envoie désormais deux flux de visio (3,5 Mbit/s) : au-delà de 3 Mbit/s, <b>remarque</b> l'excédent en AF42 au lieu de le jeter.</li></ul>${PLAN_STADE}`,
  routers: { 'rt-stade': {} },
  net: { devs: ALL, flows: { V2: {}, S2: {}, VI2: { kbps: 3500 }, M2: {}, G2: {} }, ios: { 'rt-stade': `${STADE_CLASSES}\n${LIMITE}` } },
  objectives: [
    { t: 'Plus aucun policer en sortie WAN : LIMITE-WAN est retirée, la sortie est mise en forme entre 18 et 20 Mbit/s', c: L => wanPol(L, 'rt-stade') !== 'LIMITE-WAN' && shaped(L, 'rt-stade') },
    { t: 'Voix stade → siège en file prioritaire, MOS estimé ≥ 4,2', c: L => !!(leaf(L, 'V2') || {}).prio && mosOk(L, 'V2') },
    { t: 'Wi-Fi invités policé à l\'entrée de Gi0/0/2 : 5 Mbit/s au plus', c: L => { const p = A.pol(L, 'rt-stade', GUEST, 'in'); return !!p && fl(L, 'G2').thr <= 5000 && fl(L, 'G2').thr > 0; } },
    { t: 'Wi-Fi invités marqué CS1 dès l\'entrée', c: L => fl(L, 'G2').dIn === 8 },
    { t: 'Excédent de visio au-delà de 3 Mbit/s remarqué en AF42 (et non jeté)', c: L => { const f = fl(L, 'VI2'); return !!f.remark && f.remark.to === 36 && lossBelow(L, 'VI2', 0.005); } },
    { t: 'Billetterie (requêtes HTTPS) servie à 850 kbit/s ou plus', c: L => fl(L, 'M2').thr >= 850 },
  ],
  hints: [
    'Lis d\'abord <code>show policy-map interface gi0/0/0</code> : le policer « exceeded » coupe sans file d\'attente, TCP s\'effondre en dents de scie et la voix perd des paquets.',
    'Un seul service-policy par sens : <code>no service-policy output LIMITE-WAN</code> sous Gi0/0/0 avant d\'attacher <code>WAN-PARENT-STADE</code> (shape average 19000000 + enfant LLQ).',
    'Pour la visio : sous <code>class VISIO</code> de l\'enfant, <code>police cir 3000000 conform-action transmit exceed-action set-dscp-transmit af42</code>, en plus de sa part de bande passante.',
    'Invités : <code>policy-map INVITES-IN</code>, <code>class class-default</code>, <code>set dscp cs1</code> et <code>police cir 5000000 conform-action transmit exceed-action drop</code>, puis <code>service-policy input INVITES-IN</code> sous Gi0/0/2.',
  ],
  solution: {
    'rt-stade': `enable
show policy-map interface gi0/0/0
configure terminal
policy-map WAN-ENFANT-STADE
 class VOIX
  priority 1000
 class SIGNALISATION
  bandwidth remaining percent 5
 class VISIO
  bandwidth remaining percent 30
  police cir 3000000 conform-action transmit exceed-action set-dscp-transmit af42
 class class-default
  bandwidth remaining percent 65
  fair-queue
policy-map WAN-PARENT-STADE
 class class-default
  shape average 19000000
  service-policy WAN-ENFANT-STADE
policy-map INVITES-IN
 class class-default
  set dscp cs1
  police cir 5000000 conform-action transmit exceed-action drop
interface gi0/0/0
 no service-policy output LIMITE-WAN
 service-policy output WAN-PARENT-STADE
interface gi0/0/2
 service-policy input INVITES-IN
end
show policy-map interface gi0/0/2 input
show policy-map interface gi0/0/0 output class VISIO`,
  },
},
// ------------------------------------------------------------------ 6
{
  id: 'qos-6', n: 6, title: 'Congestion et TCP : la sauvegarde qui écrase tout', level: 'Avancé', mins: 35,
  brief: `<p>La voix va bien depuis la LLQ. Mais la billetterie rame : pendant la copie Veeam, ses réponses partagent la file de class-default avec <b>huit flux TCP de sauvegarde</b> qui la remplissent en permanence. Pertes, retransmissions, pages lentes.</p>
<p>Traite le problème <b>à la source et sur le routeur</b> :</p>
<ul><li>sur <code>srv-bkp01</code> (Debian 13) : marque toi-même les copies Veeam (TCP 2500-3300) en <b>CS1</b> avec nftables, et plafonne la sortie à 10 Mbit/s au plus avec <code>tc</code> ;</li>
<li>sur <code>rt-siege</code> : la sauvegarde dans une classe <code>SAUVEGARDE</code> à 5 % du reste, la billetterie dans <code>METIER</code> avec <b>WRED</b> par DSCP, et <code>fair-queue</code> dans class-default ;</li>
<li>vérifie avec <code>iperf3</code> depuis <code>adm-ql01</code>.</li></ul>${PLAN_SIEGE}`,
  routers: { 'srv-bkp01': {}, 'rt-siege': {}, 'adm-ql01': {} },
  net: { devs: ALL, flows: Object.assign({}, SIEGE_FLOWS, { B1: { nf: 8 } }), ios: { 'rt-siege': `${SIEGE_MARQ.replace(/ class M-SAUVEGARDE\n  set dscp cs1\n/, '')}
policy-map WAN-ENFANT
 class VOIX
  priority 1000
 class SIGNALISATION
  bandwidth remaining percent 5
 class VISIO
  bandwidth remaining percent 30
 class class-default
  bandwidth remaining percent 65
policy-map WAN-PARENT
 class class-default
  shape average 19000000
  service-policy WAN-ENFANT
interface GigabitEthernet0/0/0
 service-policy output WAN-PARENT` } },
  objectives: [
    { t: 'srv-bkp01 marque lui-même les copies Veeam en CS1 (nftables)', c: L => A.nftMark(L, 'B1') === 8 },
    { t: 'srv-bkp01 plafonne sa sortie à 10 Mbit/s au plus avec tc', c: L => { const c = A.tcCap(L, 'B1'); return c != null && c <= 10000000 && c >= 1000000; } },
    { t: 'La sauvegarde est classée SAUVEGARDE, avec 5 % au plus du reste', c: L => { const c = leaf(L, 'B1'); return A.inClass(L, 'B1', 'SAUVEGARDE') && !!c && !!c.bwr && c.bwr.pct <= 5; } },
    { t: 'Billetterie dans METIER avec WRED par DSCP, pertes < 0,5 % et 2,9 Mbit/s servis', c: L => { const c = leaf(L, 'M1'); return A.inClass(L, 'M1', 'METIER') && !!c && c.wred === 'dscp' && lossBelow(L, 'M1', 0.005) && fl(L, 'M1').thr >= 2900; } },
    { t: 'class-default en fair-queue : la navigation attend moins de 15 ms dans la file', c: L => { const c = leaf(L, 'N1'); return !!c && c.fq && fl(L, 'N1').q < 15; } },
    { t: 'La voix reste à MOS ≥ 4,2', c: L => mosOk(L, 'V1') },
    { t: 'Débit vérifié après coup avec iperf3 (TCP) depuis adm-ql01', c: L => A.ev(L, 'iperf', e => e.h === 'adm-ql01' && !e.udp) && A.inClass(L, 'B1', 'SAUVEGARDE') },
  ],
  hints: [
    'Sur srv-bkp01 : <code>sudo nft add table inet qos</code>, puis une chaîne accrochée en sortie : <code>sudo nft add chain inet qos sortie \'{ type filter hook output priority 0 ; }\'</code>.',
    'La règle : <code>sudo nft add rule inet qos sortie tcp dport 2500-3300 ip dscp set cs1</code>. Pour le débit : <code>sudo tc qdisc replace dev ens18 root cake bandwidth 8mbit diffserv4</code> (attention, en tc « mbps » veut dire mégaoctets par seconde).',
    'Sur rt-siege, ajoute <code>class METIER</code> (<code>bandwidth remaining percent 25</code> + <code>random-detect dscp-based</code>) et <code>class SAUVEGARDE</code> (<code>bandwidth remaining percent 5</code>) dans WAN-ENFANT, et réduis class-default.',
    'Les pourcentages « remaining » ne doivent pas dépasser 100 au total : 5 + 30 + 25 + 5 + 35. Termine par <code>fair-queue</code> dans class-default, puis <code>iperf3 -c 10.20.20.50 -t 10</code> sur adm-ql01.',
  ],
  solution: {
    'srv-bkp01': `tc -s qdisc show dev ens18
sudo nft add table inet qos
sudo nft add chain inet qos sortie '{ type filter hook output priority 0 ; }'
sudo nft add rule inet qos sortie tcp dport 2500-3300 ip dscp set cs1
sudo nft list ruleset
sudo tc qdisc replace dev ens18 root cake bandwidth 8mbit diffserv4
sudo tc -s qdisc show dev ens18`,
    'rt-siege': `enable
show policy-map interface gi0/0/0 output class class-default
configure terminal
policy-map WAN-ENFANT
 class METIER
  bandwidth remaining percent 25
  random-detect dscp-based
 class SAUVEGARDE
  bandwidth remaining percent 5
 class class-default
  bandwidth remaining percent 35
  fair-queue
end
show policy-map WAN-ENFANT
show policy-map interface gi0/0/0 output class METIER`,
    'adm-ql01': 'iperf3 -c 10.20.20.50 -t 10\niperf3 -c 10.20.20.50 -u -b 200K -l 172 --dscp EF -t 5',
  },
  solOrder: ['srv-bkp01', 'rt-siege', 'adm-ql01'],
},
// ------------------------------------------------------------------ 7
{
  id: 'qos-7', n: 7, title: 'Dépannage : quatre pannes, une seule plainte', level: 'Avancé', mins: 40,
  brief: `<p>Lundi matin, ticket de Léa : « les appels vers le stade coupent, et la visio de la régie pixellise ». Rien n'a changé, jure Ondalis, à part « un petit nettoyage » de la configuration QoS du siège vendredi soir.</p>
<p><b>Quatre pannes</b> se cachent entre le Catalyst 9300 <code>sw-siege</code> et <code>rt-siege</code>. Toutes sont des erreurs réelles et fréquentes :</p>
<ul><li>une politique appliquée au mauvais endroit, ou dans le mauvais sens ;</li><li>une file prioritaire trop petite pour les appels en cours ;</li><li>une class-map qui ne peut rien reconnaître ;</li><li>un marquage effacé avant même d'atteindre le routeur.</li></ul>
<p>Outils : <code>show policy-map interface</code>, <code>show class-map</code>, <code>show running-config</code>, <code>show ip sla statistics</code> (la sonde 10 tourne déjà).</p>${PLAN_SIEGE}`,
  routers: { 'sw-siege': {}, 'rt-siege': {} },
  net: { devs: ALL, flows: Object.assign({}, SIEGE_FLOWS, STADE_LIGHT), ios: {
    'rt-stade': 'ip sla responder',
    'sw-siege': `policy-map POSTES
 class class-default
  set dscp default
interface range GigabitEthernet1/0/1 - 12
 service-policy input POSTES`,
    'rt-siege': `${SIEGE_MARQ.replace('class-map match-any VISIO\n match dscp af41', 'class-map match-all VISIO\n match dscp af41\n match dscp cs4')}
policy-map WAN-ENFANT
 class VOIX
  priority 256
 class SIGNALISATION
  bandwidth remaining percent 5
 class VISIO
  bandwidth remaining percent 30
 class METIER
  bandwidth remaining percent 25
 class SAUVEGARDE
  bandwidth remaining percent 5
 class class-default
  bandwidth remaining percent 35
  fair-queue
policy-map WAN-PARENT
 class class-default
  shape average 19000000
  service-policy WAN-ENFANT
interface GigabitEthernet0/0/1
 service-policy output WAN-PARENT
ip sla 10
 udp-jitter 172.16.0.2 16384 codec g711alaw
 tos 184
ip sla schedule 10 life forever start-time now` } },
  objectives: [
    { t: 'WAN-PARENT est appliquée en sortie de Gi0/0/0 (et plus sur l\'interface LAN)', c: L => wanPol(L, 'rt-siege') === 'WAN-PARENT' && A.pol(L, 'rt-siege', LAN, 'out') !== 'WAN-PARENT' },
    { t: 'Les postes IP du siège arrivent à nouveau marqués EF sur sw-siege', c: L => fl(L, 'V1').dAcc === 46 && fl(L, 'S1').dIn === 24 },
    { t: 'File prioritaire suffisante pour les appels (≥ 600 kbit/s) : aucune perte de voix', c: L => prioKbps(L, 'V1') >= 600 && lossBelow(L, 'V1', 0.002) },
    { t: 'La visio retombe bien dans la classe VISIO', c: L => A.inClass(L, 'VI1', 'VISIO') && lossBelow(L, 'VI1', 0.005) },
    { t: 'MOS estimé siège → stade ≥ 4,2, confirmé par la sonde IP SLA 10', c: L => mosOk(L, 'V1') && A.ev(L, 'sla', e => e.d === 'rt-siege' && e.mos >= 4.2) },
    { t: 'Configurations corrigées enregistrées sur sw-siege et rt-siege', c: L => A.saved(L, 'sw-siege') && A.saved(L, 'rt-siege') && wanPol(L, 'rt-siege') === 'WAN-PARENT' },
  ],
  hints: [
    'Commence large : <code>show policy-map interface</code> sur rt-siege. Sur quelle interface, dans quel sens, la politique WAN est-elle accrochée ? Les compteurs de VOIX montrent-ils des « b/w exceed drops » ?',
    'Six appels G.711 font 523 kbit/s sur Ethernet. Une LLQ à 256 kbit/s est policée dès qu\'il y a congestion : remplace par <code>priority 1000</code>.',
    '<code>show class-map VISIO</code> : une class-map <b>match-all</b> avec deux valeurs DSCP différentes ne peut jamais correspondre. Passe-la en <code>match-any</code> ou retire <code>match dscp cs4</code>.',
    'Côté commutateur : <code>show running-config | section POSTES</code> sur sw-siege. Retire <code>service-policy input POSTES</code> des ports Gi1/0/1-12 (<code>interface range</code>), puis <code>write memory</code> partout.',
  ],
  solution: {
    'sw-siege': `enable
show running-config | section POSTES
show policy-map interface gi1/0/5
configure terminal
interface range gi1/0/1 - 12
 no service-policy input POSTES
 trust device cisco-phone
end
write memory`,
    'rt-siege': `enable
show policy-map interface
show class-map VISIO
configure terminal
interface gi0/0/1
 no service-policy output WAN-PARENT
interface gi0/0/0
 service-policy output WAN-PARENT
class-map match-any VISIO
 no match dscp cs4
policy-map WAN-ENFANT
 class VOIX
  priority 1000
end
show policy-map interface gi0/0/0 output class VOIX
show ip sla statistics 10
write memory`,
  },
  solOrder: ['sw-siege', 'rt-siege'],
},
// ------------------------------------------------------------------ 8
{
  id: 'qos-8', n: 8, title: 'Soir de derby : la QoS de bout en bout', level: 'Avancé', mins: 45,
  brief: `<p>Samedi, derby à guichets fermés. La billetterie tourne à plein, la régie diffuse en visio, dix agents d'accueil passent leurs appels entre le siège et le stade, la copie Veeam doit finir avant minuit et quarante mille invités sur le Wi-Fi. Karim te donne la soirée : <b>tout doit tenir sur 20 Mbit/s</b>.</p>
<ul><li><b>Les deux sorties WAN</b> mises en forme sous le CIR, avec une LLQ dimensionnée pour <b>10 appels G.711</b> dans chaque sens ;</li>
<li>la frontière de confiance du stade remise en état (postes IP de confiance, encodeur hors LLQ) ;</li>
<li>la sauvegarde en scavenger, la visio protégée dans les deux sens, le Wi-Fi invités contenu ;</li>
<li>la preuve par la mesure : sonde IP SLA EF de rt-siege à MOS ≥ 4,2 ; et tout est <b>enregistré</b>.</li></ul>${PLAN_SIEGE}${PLAN_STADE}`,
  routers: { 'rt-siege': {}, 'rt-stade': {}, 'sw-stade': {} },
  net: { devs: ALL, flows: { V1: { calls: 10 }, S1: {}, VI1: {}, M1: {}, B1: {}, N1: {}, V2: { calls: 10 }, S2: {}, VI2: {}, M2: {}, E2: {}, G2: {} },
    ios: { 'rt-siege': SIEGE_MARQ, 'rt-stade': `${STADE_CLASSES}\n${LIMITE}`, 'sw-stade': 'mls qos' } },
  objectives: [
    { t: 'Deux sorties WAN mises en forme entre 18 et 20 Mbit/s', c: L => shaped(L, 'rt-siege') && shaped(L, 'rt-stade') },
    { t: 'LLQ ≥ 900 kbit/s dans les deux sens (10 appels × 87,2 kbit/s)', c: L => prioKbps(L, 'V1') >= 900 && prioKbps(L, 'V2') >= 900 },
    { t: 'Frontière de confiance du stade : postes IP en EF, encodeur ramené à 0', c: L => fl(L, 'V2').dAcc === 46 && fl(L, 'E2').dAcc === 0 && portsAll(L, 'sw-stade', 1, 12, i => i.tdev) },
    { t: 'Sauvegarde en scavenger (5 % au plus du reste) et Wi-Fi invités contenu (≤ 5 Mbit/s)', c: L => { const c = leaf(L, 'B1'); return !!c && !!c.bwr && c.bwr.pct <= 5 && fl(L, 'G2').thr <= 5000; } },
    { t: 'Visio protégée dans les deux sens (pertes < 0,5 %)', c: L => A.inClass(L, 'VI1', 'VISIO') && A.inClass(L, 'VI2', 'VISIO') && lossBelow(L, 'VI1', 0.005) && lossBelow(L, 'VI2', 0.005) },
    { t: 'MOS ≥ 4,2 dans les deux sens, prouvé par la sonde IP SLA EF de rt-siege', c: L => mosOk(L, 'V1') && mosOk(L, 'V2') && A.ev(L, 'sla', e => e.d === 'rt-siege' && e.tos === 184 && e.mos >= 4.2) },
    { t: 'Configurations enregistrées sur rt-siege, rt-stade et sw-stade', c: L => A.saved(L, 'rt-siege') && A.saved(L, 'rt-stade') && A.saved(L, 'sw-stade') && shaped(L, 'rt-stade') },
  ],
  hints: [
    'Fais l\'inventaire : <code>show policy-map interface</code> sur les deux routeurs, <code>show mls qos interface gi1/0/3</code> sur sw-stade. Trois chantiers : siège (pas de politique WAN), stade (policer), commutateur (mls qos sans confiance).',
    'Siège : les class-maps et le marquage existent. Il manque WAN-ENFANT (priority 1000, remaining 5/30/25/5/35, fair-queue) et WAN-PARENT (shape average 19000000), en sortie de Gi0/0/0.',
    'Stade : <code>no service-policy output LIMITE-WAN</code>, puis la même architecture shape + LLQ ; invités en <code>police cir 5000000</code> à l\'entrée de Gi0/0/2. Sur sw-stade : <code>trust device cisco-phone</code> + <code>trust dscp</code> sur Gi1/0/1-12, Gi1/0/22 et Gi1/0/48.',
    'La preuve : <code>ip sla responder</code> sur rt-stade, sonde 10 udp-jitter <code>tos 184</code> sur rt-siege, <code>show ip sla statistics 10</code>. Enfin <code>write memory</code> sur les trois équipements.',
  ],
  solution: {
    'sw-stade': `enable
configure terminal
interface range gi1/0/1 - 12
 mls qos trust device cisco-phone
 mls qos trust dscp
interface gi1/0/22
 mls qos trust dscp
interface gi1/0/48
 mls qos trust dscp
 priority-queue out
end
write memory`,
    'rt-stade': `enable
configure terminal
ip sla responder
policy-map WAN-ENFANT-STADE
 class VOIX
  priority 1000
 class SIGNALISATION
  bandwidth remaining percent 5
 class VISIO
  bandwidth remaining percent 30
 class class-default
  bandwidth remaining percent 65
  fair-queue
policy-map WAN-PARENT-STADE
 class class-default
  shape average 19000000
  service-policy WAN-ENFANT-STADE
policy-map INVITES-IN
 class class-default
  set dscp cs1
  police cir 5000000 conform-action transmit exceed-action drop
interface gi0/0/0
 no service-policy output LIMITE-WAN
 service-policy output WAN-PARENT-STADE
interface gi0/0/2
 service-policy input INVITES-IN
end
write memory`,
    'rt-siege': `enable
configure terminal
policy-map WAN-ENFANT
 class VOIX
  priority 1000
 class SIGNALISATION
  bandwidth remaining percent 5
 class VISIO
  bandwidth remaining percent 30
 class METIER
  bandwidth remaining percent 25
 class SAUVEGARDE
  bandwidth remaining percent 5
 class class-default
  bandwidth remaining percent 35
  fair-queue
policy-map WAN-PARENT
 class class-default
  shape average 19000000
  service-policy WAN-ENFANT
interface gi0/0/0
 service-policy output WAN-PARENT
ip sla 10
 udp-jitter 172.16.0.2 16384 codec g711alaw
 tos 184
ip sla schedule 10 life forever start-time now
end
show ip sla statistics 10
write memory`,
  },
  solOrder: ['sw-stade', 'rt-stade', 'rt-siege'],
},
];

G.LABS = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

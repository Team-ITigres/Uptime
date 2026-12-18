/* Uptime · Datacenter physique — récit, chapitres, quiz et cartes de révision (G.COURSE, G.CHAPTERS).
   Règle d'or : une notion n'est jamais évaluée avant d'avoir été montrée ; les paris d'intuition portent try: true. */
(function (G) {
'use strict';
const say = (t, b) => ({ k: 'say', t, b });
const quiz = (q, o, a, e, intuition) => Object.assign({ k: 'quiz', q, o, a, e }, intuition ? { try: true } : {});
const game = (g, t, b, opts) => ({ k: 'game', g, t, b, opts: opts || {} });
const LABS = G.LABS || [];
const mission = (n, b) => ({ k: 'mission', lab: 'dc-' + n, t: (LABS[n - 1] || {}).title || 'Mission ' + n, b });
const explore = (n, t, b, goal, c) => ({ k: 'explore', lab: 'dc-' + n, console: 'netbox', t, b, goal: { t: goal, c } });
const recap = (...pts) => ({ k: 'recap', pts });
const ch = (n, title, mins, pitch, learn, scenes, cards) => ({ id: 'c' + n, name: n === 0 ? 'Prologue' : n === 11 ? 'Finale' : 'Chapitre ' + n, title, mins, pitch, learn, scenes, cards });
const cfg = s => '<pre class="cfgx">' + s + '</pre>';

const AWARDS = [
  ['releve', 'Tour de salle', 'Relever les onduleurs, régler les seuils des PDU et lire l\'onduleur du stade (mission 1).'],
  ['phases', 'Trois phases, deux voies', 'Rééquilibrer R03 et rendre la redondance réelle, ATS compris (mission 2).'],
  ['baie', 'Au bon U', 'Documenter et câbler pve04 dans la DCIM sans rien laisser au hasard (mission 3).'],
  ['bmc', 'Porte de service fermée', 'Configurer et durcir un BMC depuis le système, puis le joindre à distance (mission 4).'],
  ['canicule', 'Canicule', 'Faire tomber un point chaud sans toucher à la production (mission 5).'],
  ['redfish', 'Jeton en main', 'Diagnostiquer une redondance perdue par Redfish, proprement, de la session à la déconnexion (mission 6).'],
  ['coloc', 'Locataire exemplaire', 'Déployer le site de secours dans les kilowatts engagés (mission 7).'],
  ['groupe', 'Dix secondes', 'Réussir l\'essai de bascule sur groupe électrogène sans éteindre un seul équipement (mission 8).'],
];
G.COURSE = {
  termBanner: 'Datacenter physique · réseau hors bande VLAN 98 · « help » liste les outils',
  ach: AWARDS.map(([k, t, d]) => ['dc-' + k, t, d]),
  missionAch: Object.fromEntries(AWARDS.map(([k], i) => ['dc-' + (i + 1), 'dc-' + k])),
};

G.CHAPTERS = [
/* ====================================================================== Prologue */
ch(0, 'La salle derrière la porte grise', 9,
  'Tout ce qu\'Aurora fait tourner — Proxmox, Hyper-V, SQL, stockage — tient dans six baies et dépend de câbles que personne ne regarde.',
  ['Situer la salle S1, la cage de Saint-Denis et le local du stade dans l\'architecture d\'Aurora', 'Nommer les quatre ressources physiques d\'une salle : énergie, froid, espace, connectique', 'Comprendre le rôle d\'une DCIM et du réseau hors bande'], [
  say('Lundi, 8 h 30', `<p>Lundi 4 janvier 2027. Karim te tend un badge rouge : « À partir d'aujourd'hui, la salle S1, c'est toi. » Derrière la porte grise du bâtiment B, rez-de-chaussée, il y a vingt mètres carrés, six baies, deux climatiseurs qui soufflent, et le bourdonnement de 7 kW de serveurs.</p>
<p>Tu connais déjà les machines par leur nom : <code>pve01</code> à <code>pve03</code> pour le cluster Proxmox, <code>hv01</code> et <code>hv02</code> pour Hyper-V, <code>sql-bil01</code> pour la base de billetterie, <code>nas01</code> et <code>stor01</code> pour le stockage, <code>fw01</code> au cœur du réseau. Tu ne les as jamais vues <b>physiquement</b>.</p>
<p>Ce cours, c'est l'étage en dessous : le courant qui les alimente, l'air qui les refroidit, les U qu'elles occupent et les câbles qui les relient. Quand ça lâche, aucune haute disponibilité logicielle ne rattrape une baie sans courant.</p>`),
  quiz('Intuition : dans une petite salle comme S1, quelle cause d\'arrêt est la plus fréquente selon les enquêtes annuelles sur les pannes de centres de données ?',
    ['Les problèmes d\'alimentation (onduleurs, transferts, distribution)', 'Les pannes de disques durs, plus nombreuses que toute autre défaillance en salle', 'Les intrusions et actes de malveillance physiques dans la salle'],
    0, 'Depuis des années, les enquêtes de l\'Uptime Institute placent l\'<b>alimentation électrique</b> en tête des causes de pannes sur site ayant un impact significatif, devant le réseau et le refroidissement. Les disques tombent souvent, mais RAID et réplication les absorbent sans arrêt de service. Les intrusions physiques restent rares : le contrôle d\'accès compte, mais ce n\'est pas lui qui éteint les salles le plus souvent.', true),
  say('Trois lieux, un même métier', `<div class="idgrid"><div><b>Salle S1 (siège)</b><span>Six baies 42U en deux rangées, allée froide confinée, deux climatiseurs in-row, deux onduleurs Galaxy VS 40 kW (voies A et B), groupe électrogène 250 kVA partagé avec le bâtiment.</span></div><div><b>Cage C12 (Saint-Denis)</b><span>Le site de secours, en colocation chez Ondalis : deux baies, 3 kW engagés chacune, énergie et froid fournis par l'hébergeur.</span></div><div><b>Local LT-1 (stade)</b><span>Une baie réseau sous la tribune nord, protégée par un Smart-UPS SRT 3000 surveillé par apcupsd.</span></div><div><b>adm-ql01</b><span>Ton poste d'administration, seul à joindre le réseau hors bande VLAN 98 : BMC, PDU, onduleurs.</span></div></div>
<p>Dans tous ces lieux, tu gères quatre ressources finies : <b>l'énergie</b> (kW par voie), <b>le froid</b> (kW thermiques évacués), <b>l'espace</b> (U, poids, profondeur) et <b>la connectique</b> (ports, fibres, prises). Le plan de capacité, c'est savoir laquelle s'épuisera la première.</p>`),
  game('match', 'Qui fait quoi dans la salle ?', 'Associe chaque élément à son rôle.', { pairs: [
    ['Onduleur (UPS)', 'Fournit un courant propre et continu, même pendant une coupure brève'],
    ['Groupe électrogène', 'Produit l\'électricité quand le réseau public manque durablement'],
    ['PDU de baie', 'Distribue le courant aux équipements, prise par prise, et le mesure'],
    ['Climatiseur in-row', 'Reprend l\'air chaud de l\'allée chaude et souffle de l\'air froid'],
    ['BMC (iDRAC, iLO)', 'Permet d\'administrer un serveur même éteint ou planté'],
    ['DCIM', 'Fait foi pour l\'inventaire, l\'emplacement, l\'énergie et le câblage'],
  ] }),
  say('La DCIM et le réseau hors bande', `<p>Deux outils accompagnent tout le cours :</p>
<ul><li><b>La DCIM</b> (<i>Data Center Infrastructure Management</i>) <code>dcim.aurora.local</code> : un inventaire structuré comme celui des outils du marché (sites, baies, équipements, câbles, panneaux et arrivées d'alimentation), complété d'un module « Énergie et froid ». Une DCIM n'a de valeur que si elle est <b>vraie</b> : tout ce qui est monté, branché ou débranché y est reporté le jour même.</li>
<li><b>Le réseau hors bande</b> (VLAN 98, 10.98.0.0/24) : les cartes de gestion des serveurs, des PDU et des onduleurs y sont branchées, séparées du réseau de production. C'est par lui qu'on rallume un serveur à 3 h du matin sans se déplacer.</li></ul>
<div class="tip">Règle de la maison : aucune intervention physique sans mise à jour de la DCIM, aucune modification à distance sans trace (journal, ticket).</div>`),
  quiz('Pourquoi isoler les BMC, PDU et onduleurs sur un réseau hors bande plutôt que sur le LAN de production ?',
    ['Parce que leurs interrogations SNMP et IPMI fréquentes saturent les liens et perturbent le trafic des serveurs de production', 'Parce que leurs protocoles sont puissants et parfois faibles, et qu\'ils doivent rester joignables quand la production tombe', 'Parce que les normes électriques interdisent de mélanger courant fort et réseau de données utilisateurs dans un même VLAN'],
    1, 'Un BMC permet d\'éteindre, de réinstaller ou de flasher un serveur ; un PDU commuté coupe des prises ; un onduleur peut couper sa charge. Ces interfaces doivent être <b>isolées</b> (surface d\'attaque réduite, comptes dédiés) et <b>indépendantes</b> de la production pour rester accessibles pendant une panne. Leur trafic est minuscule : la bande passante n\'est pas le sujet. Et la séparation courant fort / courant faible concerne le cheminement physique des câbles, pas les VLAN.'),
  recap('S1 = six baies, deux voies d\'énergie (A et B), deux climatiseurs, un groupe ; C12 = colocation Ondalis ; LT-1 = local du stade.', 'Quatre ressources finies : énergie, froid, espace, connectique.', 'La DCIM fait foi ; le réseau hors bande VLAN 98 porte BMC, PDU et onduleurs.'),
], [
  ['Quelles sont les quatre ressources d\'une salle à planifier ?', 'L\'énergie (kW par voie), le froid (kW évacués), l\'espace (U, poids, profondeur) et la connectique (ports, fibres, prises).'],
  ['Qu\'est-ce qu\'une DCIM ?', 'Data Center Infrastructure Management : l\'inventaire de référence des sites, baies, équipements, câbles et circuits électriques, utilisé pour exploiter et planifier.'],
  ['Pourquoi un réseau hors bande ?', 'Pour isoler les interfaces d\'administration puissantes (BMC, PDU, onduleurs) et les garder joignables quand la production est en panne.'],
  ['Quelle est la première cause de pannes graves sur site selon les enquêtes du secteur ?', 'L\'alimentation électrique (onduleurs, transferts, distribution), devant le réseau et le refroidissement.'],
  ['Qu\'est-ce qu\'un BMC ?', 'Le contrôleur de gestion d\'un serveur (iDRAC chez Dell, iLO chez HPE) : il reste alimenté en veille et permet de surveiller, allumer, éteindre et prendre la console à distance.'],
]),

/* ====================================================================== Chapitre 1 */
ch(1, 'Du compteur à la prise', 34,
  'Un électron qui arrive à pve01 a traversé un transformateur, un tableau général, un inverseur, un onduleur, un tableau divisionnaire et un PDU.',
  ['Décrire la chaîne électrique d\'une salle, du réseau public à la prise', 'Distinguer inverseur de sources (ATS), commutateur statique (STS) et by-pass', 'Calculer une puissance en W et en VA, et une intensité par phase', 'Expliquer le facteur de puissance et la règle des 80 %'], [
  say('La chaîne, maillon par maillon', `<p>Suis le courant depuis la rue jusqu'à <code>pve01</code> :</p>
<ol class="must"><li><b>Arrivée Enedis</b> : le siège est en <i>tarif jaune</i> (basse tension, 36 à 250 kVA), 400 V triphasé.</li>
<li><b>TGBT</b> (tableau général basse tension) : protège et répartit vers les étages, l'éclairage, la climatisation… et la salle.</li>
<li><b>Inverseur de sources (ATS)</b> : bascule l'alimentation « secourue » du TGBT vers le <b>groupe électrogène</b> quand le réseau disparaît, puis revient.</li>
<li><b>Onduleurs A et B</b> : un par voie, ils lissent et maintiennent la tension pendant les secondes où le groupe démarre.</li>
<li><b>Tableaux divisionnaires TD-OND-A et TD-OND-B</b> : un disjoncteur par baie et par voie.</li>
<li><b>Arrivées de baie</b> (<i>power feeds</i>) R01-A … R06-B, puis les <b>PDU</b> de baie, puis les cordons jusqu'aux alimentations des serveurs.</li></ol>
<p>Chaque maillon peut tomber. Le travail du responsable d'infrastructure est de savoir, pour chacun, ce qui se passe quand il tombe.</p>`),
  say('Groupe, ATS, STS, by-pass : ne pas confondre', `<div class="idgrid"><div><b>Groupe électrogène</b><span>Moteur diesel (ou HVO) + alternateur. Il démarre en 8 à 15 secondes, se stabilise, puis prend la charge. Il faut le tester <em>en charge</em> régulièrement : un groupe qui démarre à vide ne prouve pas qu'il tient la salle.</span></div><div><b>ATS (inverseur automatique)</b><span>Commute entre deux sources avec une coupure (relais mécanique) : quelques dixièmes de seconde à quelques secondes. En amont, les onduleurs masquent cette coupure. En baie, un <i>rack ATS</i> fait la même chose pour un équipement à alimentation unique, assez vite pour qu'il ne s'en aperçoive pas.</span></div><div><b>STS (commutateur statique)</b><span>Commute électroniquement (thyristors) en quelques millisecondes entre deux sources déjà synchronisées. Réservé aux grands sites.</span></div><div><b>By-pass d'onduleur</b><span>Chemin qui contourne l'électronique de l'onduleur : automatique (surcharge, défaut) ou manuel (maintenance). En by-pass, la charge prend le réseau <em>tel quel</em> : plus aucune protection.</span></div></div>`),
  quiz('Pendant une coupure Enedis, combien de temps les onduleurs doivent-ils au minimum tenir la salle ?',
    ['Le temps que le groupe démarre et que l\'inverseur bascule, plus une marge pour un second démarrage', 'La durée de la plus longue coupure Enedis constatée sur le site au cours des cinq dernières années', 'Toute la durée de la coupure, le groupe ne prenant la charge qu\'une fois les batteries épuisées'],
    0, 'Le rôle de la batterie est de <b>faire le pont</b> jusqu\'au groupe (≈ 10 à 15 s) avec une marge si le premier démarrage échoue ; quelques minutes suffisent techniquement, on vise souvent 10 minutes pour laisser le temps d\'agir. Dimensionner sur la plus longue coupure passée est un piège : la suivante peut durer davantage, et c\'est le groupe qui couvre la durée. Et le groupe prend la charge dès qu\'il est stable : attendre que les batteries soient vides ne laisserait aucune marge s\'il cale.'),
  game('order', 'Remets la chaîne dans l\'ordre', 'Du réseau public jusqu\'au serveur.', { items: ['Arrivée Enedis 400 V', 'TGBT et inverseur de sources (groupe en secours)', 'Onduleur de la voie A', 'Tableau divisionnaire TD-OND-A', 'Arrivée de baie R02-A (disjoncteur 16 A tri)', 'PDU pdu-r02-a', 'Alimentation PSU1 de pve01'] }),
  say('Watts, volt-ampères et facteur de puissance', `<p>Un serveur consomme une <b>puissance active</b> en watts (W) : c'est elle qui chauffe et qui se facture. Mais le réseau doit transporter une <b>puissance apparente</b> en volt-ampères (VA), qui dimensionne câbles, disjoncteurs et onduleurs :</p>
${cfg('P (W)  = S (VA) × facteur de puissance (FP)\nS (VA) = U (V) × I (A)                  <span class="cm">en monophasé, U = 230 V</span>\nS (VA) = √3 × U (V) × I (A)             <span class="cm">en triphasé, U = 400 V entre phases</span>\n\nExemple : pve01 consomme 610 W, FP 0,95  →  S = 642 VA  →  I = 642 / 230 = 2,8 A')}
<p>Les alimentations modernes (80 PLUS Platinum, Titanium) ont un FP proche de 0,95–0,99. Les onduleurs récents sont « à facteur de puissance unitaire » : un Galaxy VS 40 kW délivre 40 kW <b>et</b> 40 kVA. Les plus anciens annonçaient 40 kVA pour 32 kW (FP 0,8) : lis toujours les deux chiffres.</p>`),
  say('La règle des 80 % et le triphasé', `<p>Un disjoncteur de 16 A peut déclencher au-delà de son calibre, et une charge permanente qui le frôle l'échauffe. D'où la pratique héritée du NEC américain et reprise partout : <b>une charge permanente ne dépasse pas 80 % du calibre</b>. La DCIM l'applique dans le calcul de la puissance disponible d'une arrivée :</p>
${cfg('Arrivée R02-A : triphasé 400 V, 16 A, utilisation maximale 80 %\nPuissance disponible = 400 × 16 × √3 × 0,80 = <span class="ok">8 868 W</span>\nPar phase (L1, L2, L3)   = 8 868 / 3      = <span class="ok">2 956 W</span>   <span class="cm">soit 12,8 A sur 230 V</span>\n\nArrivée C12-01-A (Saint-Denis) : monophasé 230 V, 16 A, 80 %\nPuissance disponible = 230 × 16 × 0,80 = <span class="ok">2 944 W</span>')}
<p>En triphasé, chaque prise du PDU est raccordée entre <b>une</b> phase et le neutre (230 V). Les 24 prises de nos PDU sont réparties par groupes de huit : 1–8 sur L1, 9–16 sur L2, 17–24 sur L3. Brancher tous les serveurs sur les premières prises, c'est charger une seule phase.</p>`),
  quiz('Un PDU triphasé 400 V 16 A porte 2 500 W sur L1, 300 W sur L2 et rien sur L3. Quel est le problème ?',
    ['Aucun : la puissance totale (2,8 kW) reste très loin des 8,9 kW disponibles sur le PDU', 'La phase L1 approche sa limite de 80 % pendant que L2 et L3 restent presque vides', 'Le neutre est surchargé par la phase L3 à vide et le disjoncteur différentiel va déclencher'],
    1, 'La limite s\'applique <b>phase par phase</b> : 2 500 W sur L1, c\'est environ 10,8 A pour un plafond de 12,8 A. La marge totale du PDU est trompeuse. Le déséquilibre se répercute aussi en amont (phases de l\'onduleur, courant de neutre). Une phase à vide ne surcharge pas le neutre et ne fait déclencher aucun différentiel : c\'est la répartition des cordons qu\'il faut corriger.'),
  game('dcLoad', 'Calculs de charge', 'Convertis watts, volt-ampères et ampères comme le ferait un exploitant.', {}),
  recap('Chaîne : Enedis → TGBT/ATS (groupe) → onduleur → TD → arrivée de baie → PDU → alimentation.', 'P = S × FP ; S = U × I en mono, √3 × U × I en tri ; un serveur à 610 W et FP 0,95 tire 2,8 A.', 'Règle des 80 % : 16 A tri = 8 868 W disponibles, 2 956 W par phase ; la limite s\'applique phase par phase.', 'By-pass = plus de protection ; ATS = commutation avec micro-coupure ; STS = commutation électronique en millisecondes.'),
], [
  ['Que contient le TGBT ?', 'Le tableau général basse tension : protections et départs vers les usages du bâtiment, dont l\'alimentation secourue de la salle.'],
  ['Différence entre ATS et STS ?', 'L\'ATS commute mécaniquement avec une micro-coupure ; le STS commute électroniquement en quelques millisecondes entre deux sources synchronisées.'],
  ['Formule de la puissance apparente en triphasé ?', 'S = √3 × U × I, avec U la tension entre phases (400 V).'],
  ['Puissance disponible d\'une arrivée triphasée 400 V 16 A à 80 % ?', '400 × 16 × √3 × 0,8 = 8 868 W, soit 2 956 W par phase.'],
  ['Qu\'est-ce que le facteur de puissance ?', 'Le rapport entre puissance active (W) et puissance apparente (VA) ; environ 0,95 à 0,99 pour une alimentation serveur moderne.'],
  ['Que signifie un onduleur en by-pass ?', 'La charge est alimentée directement par le réseau, sans conversion ni batterie : aucune protection contre une coupure.'],
]),

/* ====================================================================== Chapitre 2 */
ch(2, 'Onduleurs et batteries', 36,
  'Un onduleur ne sert à rien le jour où sa batterie est morte. Et c\'est toujours ce jour-là qu\'on le découvre.',
  ['Expliquer le fonctionnement d\'un onduleur en ligne double conversion', 'Estimer une autonomie et savoir pourquoi elle chute avec l\'âge des batteries', 'Superviser un onduleur avec NUT, SNMP (UPS-MIB, PowerNet) et apcupsd'], [
  say('Trois technologies d\'onduleurs', `<div class="idgrid"><div><b>Off-line (veille)</b><span>La charge est sur le secteur ; l'onduleur bascule sur batterie si le secteur disparaît (quelques ms). Bon marché, réservé aux postes de travail.</span></div><div><b>Line-interactive</b><span>Un autotransformateur corrige les variations de tension sans passer sur batterie. Courant dans les baies réseau (gamme Smart-UPS SMT, par exemple). L'onduleur du stade, un Smart-UPS SRT, est lui en double conversion.</span></div><div><b>En ligne double conversion</b><span>Le courant est redressé en continu, charge les batteries, puis est ondulé de nouveau : la charge ne voit <em>jamais</em> le secteur. Zéro temps de transfert, tension et fréquence régénérées. C'est le standard des salles serveurs (Galaxy VS, Eaton 93PM…).</span></div><div><b>Mode éco</b><span>Un double conversion peut passer la charge sur son by-pass tant que le secteur est propre (rendement 99 % au lieu de 96–97 %) et rebasculer en quelques ms. Gain énergétique réel, au prix d'un risque à évaluer.</span></div></div>`),
  quiz('Intuition : une batterie au plomb (VRLA) annoncée « durée de vie 10 ans » dans un onduleur de salle. Quand faut-il prévoir son remplacement ?',
    ['Au bout de dix ans, comme indiqué sur la fiche technique du fabricant', 'Seulement quand l\'onduleur affiche une alarme de batterie défectueuse', 'Plutôt entre quatre et six ans, et plus tôt si la salle est chaude'],
    2, 'La « durée de vie de conception » est mesurée à 20–25 °C dans des conditions idéales. En pratique, les batteries VRLA d\'onduleur perdent une part importante de leur capacité entre <b>4 et 6 ans</b>, et chaque 10 °C au-dessus de 25 °C divise environ leur vie par deux. Attendre l\'alarme, c\'est découvrir le problème pendant une coupure. Les batteries lithium-ion tiennent couramment 10 à 15 ans, plus légères et plus chères.', true),
  say('L\'autonomie n\'est pas une constante', `<p>L'autonomie dépend de trois choses : la <b>charge</b> (une batterie qui débite deux fois plus tient bien moins que deux fois moins longtemps : loi de Peukert), la <b>santé</b> des batteries, et leur <b>température</b>.</p>
${cfg('Galaxy VS 40 kW, batteries pour 10 min à pleine charge\n  à 40 kW (100 %)   → 10 min\n  à 20 kW (50 %)    → ≈ 22 min\n  à 3,5 kW (9 %)    → ≈ 1 h 40     <span class="cm">notre cas : la salle est petite pour l\'onduleur</span>\n  même charge, batteries usées (≈ 50 % de capacité) → ≈ 50 min')}
<p>Deux réglages en découlent : le seuil de <b>batterie faible</b> (<code>battery.runtime.low</code> dans NUT, <code>upsConfigLowBattTime</code> en SNMP), qui déclenche l'arrêt ordonné des serveurs, et le <b>test batterie</b> périodique, qui seul révèle une capacité effondrée.</p>`),
  say('Lire un onduleur : NUT, SNMP, apcupsd', `<p>Trois outils libres, trois angles :</p>
${cfg('upsc ups-b                         <span class="cm"># NUT : toutes les variables normalisées</span>\nups.status: OL RB                  <span class="cm"># OL en ligne, OB sur batterie, LB batterie faible, RB à remplacer, BYPASS</span>\nbattery.runtime: 3060              <span class="cm"># secondes</span>\nupscmd -u upsadmin -p … ups-b test.battery.start.quick\nupsrw -s battery.runtime.low=600 -u upsadmin -p … ups-b\n\nsnmpget ups-b upsOutputSource.0    <span class="cm"># UPS-MIB (RFC 1628) : normal(3), bypass(4), battery(5)</span>\nsnmpget ups-b upsAdvBatteryReplaceIndicator.0   <span class="cm"># PowerNet-MIB (APC/Schneider)</span>\n\napcaccess status srv-lt01          <span class="cm"># apcupsd (onduleur USB du stade, port NIS 3551)</span>')}
<p>La <b>RFC 1628</b> (UPS-MIB) est la MIB standard que tout onduleur expose ; les constructeurs ajoutent leurs MIB propriétaires (PowerNet pour APC/Schneider, XUPS pour Eaton) avec les détails utiles : date de remplacement, résultat de test. NUT normalise tout cela et pilote l'arrêt des serveurs via <code>upsmon</code>.</p>`),
  game('dcRunt', 'Assez de minutes ?', 'Pour chaque cas, décide si l\'autonomie couvre le besoin.', {}),
  say('SNMPv3 et identifiants', `<p>Les PDU et onduleurs d'Aurora n'acceptent plus SNMPv1/v2c : la communauté circule en clair et donne souvent l'écriture. En <b>SNMPv3</b>, chaque requête est authentifiée (SHA-256) et chiffrée (AES), au nom d'un utilisateur. Sur <code>adm-ql01</code>, le fichier <code>~/.snmp/snmp.conf</code> porte les valeurs par défaut (<code>defVersion 3</code>, <code>defSecurityName</code>, phrases secrètes) et charge les MIB PowerNet et UPS :</p>
${cfg('snmpwalk pdu-r02-a rPDU2PhaseStatusCurrent\nPowerNet-MIB::rPDU2PhaseStatusCurrent.1 = INTEGER: 28   <span class="cm"># dixièmes d\'ampère : 2,8 A</span>\nsnmpwalk -v2c -c public pdu-r02-a rPDU2PhaseStatusCurrent\nTimeout: No Response from pdu-r02-a.                <span class="ko"># v2c désactivé : l\'agent ne répond pas</span>')}
<div class="tip">Les unités SNMP sont un piège classique : <code>rPDU2PhaseStatusCurrent</code> est en dixièmes d'ampère, <code>rPDU2DeviceStatusPower</code> en centièmes de kW, les seuils <code>rPDU2PhaseConfig…Threshold</code> en ampères entiers.</div>`),
  quiz('Dans la salle S1, chaque voie (A, B) alimente en temps normal environ la moitié de la charge. Quel seuil de préalarme a du sens sur une phase de PDU triphasé 16 A ?',
    ['13 A, valeur d\'usine, car c\'est à peu près 80 % du calibre du disjoncteur de l\'arrivée', 'Environ 7 A : si l\'autre voie tombe, la phase doublera et devra rester sous 12,8 A', '16 A, pour éviter les fausses alarmes pendant les pics de courant au démarrage des serveurs'],
    1, 'En 2N (deux voies dont chacune peut tout porter, chapitre suivant), chaque voie doit pouvoir porter <b>seule</b> toute la charge. Si une phase dépasse ~6,4 A (40 % de 16 A) en temps normal, elle dépassera 12,8 A (80 %) le jour où l\'autre voie tombe. Une préalarme vers 7 A prévient <b>avant</b> que la redondance soit illusoire. 13 A est le bon seuil de surcharge pour une voie seule, pas pour une voie qui partage. 16 A, c\'est l\'alarme au moment où le disjoncteur déclenche : trop tard.', true),
  mission(1, 'À toi de faire le tour de la chaîne électrique depuis ton poste : NUT, SNMP, apcupsd, et des seuils PDU qui ont du sens en 2N.'),
  recap('Double conversion : la charge ne voit jamais le secteur ; mode éco = by-pass tant que le secteur est propre.', 'Autonomie : dépend de la charge, de la santé et de la température ; VRLA à remplacer vers 4–6 ans.', 'NUT (upsc, upscmd, upsrw), SNMP (UPS-MIB RFC 1628, PowerNet) et apcupsd (apcaccess) se complètent.', 'En 2N, préalarme vers 40 % du calibre par phase, surcharge vers 80 %.'),
], [
  ['Qu\'est-ce qu\'un onduleur en ligne double conversion ?', 'Un onduleur qui redresse puis ondule en permanence : la charge ne voit jamais le secteur et ne subit aucun temps de transfert.'],
  ['Que signifie ups.status « OL RB » dans NUT ?', 'L\'onduleur est en ligne (OL) mais signale que sa batterie est à remplacer (RB).'],
  ['Quelle MIB standard décrit les onduleurs ?', 'La UPS-MIB, RFC 1628 (upsOutputSource, upsEstimatedMinutesRemaining, upsConfigLowBattTime…).'],
  ['À quoi sert battery.runtime.low ?', 'C\'est l\'autonomie restante à laquelle l\'onduleur passe en « batterie faible » (LB), ce qui déclenche l\'arrêt ordonné des serveurs par upsmon.'],
  ['Durée de vie réelle d\'une batterie VRLA d\'onduleur ?', 'Environ 4 à 6 ans en salle à 20–25 °C, beaucoup moins si la salle est chaude ; 10 à 15 ans pour le lithium-ion.'],
  ['Pourquoi SNMPv3 plutôt que v2c sur un PDU ?', 'v3 authentifie et chiffre chaque requête par utilisateur ; v2c envoie la communauté en clair et peut donner l\'écriture (coupure de prises).'],
]),

/* ====================================================================== Chapitre 3 */
ch(3, 'Phases, voies et redondance', 36,
  'N, N+1, 2N : trois lettres qui disent ce qui se passe quand quelque chose casse.',
  ['Distinguer N, N+1, 2N et 2(N+1)', 'Rendre une redondance A/B réelle jusqu\'à l\'équipement, ATS compris', 'Lire l\'utilisation électrique par phase dans une DCIM et corriger un déséquilibre'], [
  say('Compter les redondances', `<p><b>N</b> est la capacité nécessaire pour porter la charge. Tout le reste est une marge contre la panne :</p>
<div class="idgrid"><div><b>N</b><span>Juste ce qu'il faut. La perte d'un élément arrête tout.</span></div><div><b>N+1</b><span>Un élément de plus que nécessaire : on survit à une panne, ou à une maintenance, pas aux deux. Typique pour la climatisation : 2 unités de 8 kW pour 7 kW de chaleur.</span></div><div><b>2N</b><span>Deux chaînes complètes et indépendantes, chacune capable de tout porter : les voies A et B, de l'onduleur à l'alimentation du serveur. On peut perdre une voie entière.</span></div><div><b>2(N+1)</b><span>Deux chaînes, chacune elle-même redondante. Le niveau des grands sites Tier IV.</span></div></div>
<p>Attention au vocabulaire commercial : deux onduleurs dont chacun ne peut porter que la moitié de la charge, c'est du <b>N</b> avec deux machines, pas du 2N.</p>`),
  say('La redondance s\'arrête au premier maillon simple', `<p>À S1, tout est doublé en amont. Mais regarde l'aval :</p>
<ul><li>un serveur à deux alimentations dont les <b>deux</b> cordons partent sur le PDU A : la voie B ne sert à rien ;</li>
<li>un équipement à <b>une seule</b> alimentation (<code>backup01</code>, <code>sw-oob01</code>) : il tombe avec sa voie. Solution : un <b>rack ATS</b> (deux entrées, une sur chaque voie) en amont ;</li>
<li>deux voies qui partagent un même tableau, un même chemin de câbles ou un même disjoncteur amont : une seule panne emporte les deux.</li></ul>
<p>Le test est simple : « Si je coupe la voie A, qu'est-ce qui s'éteint ? » La DCIM d'Aurora le calcule dans <b>Énergie et froid › Simulation de panne</b>.</p>`),
  quiz('Deux onduleurs de 40 kW alimentent les voies A et B d\'une salle qui consomme 50 kW au total. De quelle redondance s\'agit-il ?',
    ['De 2N, puisqu\'il y a deux onduleurs indépendants, chacun sur sa propre voie', 'De N : si un onduleur tombe, l\'autre doit porter 50 kW avec 40 kW', 'De N+1, puisqu\'il y a un onduleur de plus que le strict minimum nécessaire'],
    1, 'La redondance se juge sur la capacité <b>après</b> la panne. 50 kW ne tiennent pas dans un seul onduleur de 40 kW : la perte de l\'un fait basculer l\'autre en surcharge, puis en by-pass ou en arrêt. C\'est du N déguisé. Pour du 2N, chaque onduleur doit porter la totalité (et idéalement rester sous 80 %). Le N+1 exigerait aussi que les machines restantes couvrent 50 kW.'),
  game('dcPhase', 'Équilibrer un PDU', 'Répartis les cordons sur L1, L2 et L3 pour que chaque phase reste sous 100 % et que l\'écart soit faible.', {}),
  say('Ce que la DCIM additionne', `<p>Une DCIM ne mesure pas : elle <b>additionne des budgets</b>. Chaque port d'alimentation a une « puissance allouée » (ex. 900 W pour un R760) et la DCIM somme, par phase, les ports raccordés à chaque PDU. Puisqu'en 2N chaque alimentation doit pouvoir porter seule le serveur, on alloue la puissance <b>complète</b> sur chacun des deux ports.</p>
${cfg('Arrivée R03-A  (2 956 W disponibles par phase)\nPhase  Alloué          Utilisation   Mesuré\nL1     3 260 / 2 956 W  <span class="ko">110 %</span>          5,1 A\nL2         0 / 2 956 W    0 %          0,0 A\nL3         0 / 2 956 W    0 %          0,0 A')}
<p>Le « mesuré » vient du PDU (SNMP) : il dit ce qui se passe aujourd'hui. L'« alloué » dit ce qui se passera le jour où la voie B tombe et où tous les serveurs tirent leur pic. C'est lui qui fonde les décisions.</p>`),
  say('Le rack ATS', `<p>Un commutateur de transfert de baie a deux entrées (C20), une préférée (A) et une de secours (B), et 8 prises de sortie. Si la voie préférée disparaît, il bascule en 8 à 16 ms, trop vite pour qu'une alimentation de serveur ou de commutateur s'en aperçoive.</p>
<ul><li>Il rend « double voie » un équipement qui n'a qu'une alimentation.</li><li>Il reste lui-même un point unique : un ATS en panne éteint tout ce qu'il porte. On n'y met donc que des équipements <b>à alimentation unique</b>, jamais un serveur qui a deux alimentations.</li><li>On ne cascade pas deux ATS.</li></ul>`),
  explore(2, 'Lire une arrivée surchargée', 'R03 sert de débarras électrique depuis des années. Va voir ce que la DCIM en dit.', 'Ouvre l\'arrivée d\'alimentation R03-A et lis son tableau par phase.', L => L.ui.route === 'dcim/power-feeds/R03-A'),
  quiz('Le serveur de sauvegarde backup01 n\'a qu\'une alimentation. Quelle solution rend sa disponibilité indépendante de la perte d\'une voie ?',
    ['Le brancher sur un rack ATS, une entrée sur la voie A, l\'autre sur la voie B', 'Le brancher alternativement sur le PDU A puis sur le PDU B à chaque maintenance', 'Le brancher sur une multiprise alimentée par les deux PDU grâce à un cordon en Y'],
    0, 'L\'ATS commute automatiquement d\'une voie à l\'autre en quelques millisecondes : c\'est fait pour ça. Changer de PDU à la main ne protège de rien pendant une panne imprévue. Et un cordon en Y qui relierait deux voies les mettrait en parallèle : c\'est dangereux (deux sources non synchronisées), interdit, et cela supprime l\'indépendance des voies.'),
  mission(2, 'Dans la DCIM, rends à R03 une vraie redondance : deux voies par serveur, trois phases chargées, et un ATS pour l\'équipement à alimentation unique.'),
  recap('N : juste assez ; N+1 : une marge ; 2N : deux chaînes complètes ; la redondance se juge après la panne.', 'Un serveur aux deux cordons sur la même voie, ou à alimentation unique, casse le 2N.', 'Rack ATS : pour les équipements à alimentation unique seulement ; il est lui-même un point unique.', 'La DCIM additionne la puissance allouée par phase ; le PDU mesure.'),
], [
  ['Différence entre N+1 et 2N ?', 'N+1 ajoute un élément de réserve dans un même système ; 2N double toute la chaîne, chaque moitié pouvant porter seule la charge.'],
  ['Comment vérifier qu\'une redondance A/B est réelle ?', 'En se demandant (ou en simulant) ce qui s\'éteint si une voie entière est coupée : aucun équipement ne doit tomber, aucune phase ne doit dépasser 80 %.'],
  ['À quoi sert un rack ATS ?', 'À alimenter un équipement à alimentation unique depuis deux voies, avec une bascule automatique de quelques millisecondes.'],
  ['Pourquoi ne pas mettre un serveur à deux alimentations derrière un ATS ?', 'Parce que l\'ATS devient un point unique de panne pour un équipement qui était déjà redondant.'],
  ['Que signifie la puissance allouée dans une DCIM ?', 'Le budget de puissance d\'un port, utilisé pour le plan de capacité : en 2N, la consommation de pointe complète de l\'équipement sur chacun de ses ports.'],
  ['Comment sont réparties les prises d\'un PDU triphasé d\'Aurora ?', 'Prises 1 à 8 sur L1, 9 à 16 sur L2, 17 à 24 sur L3.'],
]),

/* ====================================================================== Chapitre 4 */
ch(4, 'Baies, U et élévations', 34,
  'Une baie, c\'est 42 étages, une charge au sol, une profondeur et un sens d\'écoulement de l\'air.',
  ['Lire une élévation de baie et choisir une position', 'Vérifier profondeur, poids, charge au sol et contiguïté', 'Documenter un équipement complet dans une DCIM : type, rôle, position, série, câbles'], [
  say('L\'anatomie d\'une baie', `<p>Une baie 19 pouces se mesure en <b>U</b> (1U = 44,45 mm). Celles de S1 font 42U, 600 mm de large, 1 200 mm de profondeur. Le reste compte autant :</p>
<div class="idgrid"><div><b>Profondeur utile</b><span>Un R760 fait 772 mm, plus les poignées, les cordons et leur rayon de courbure : il faut au moins 150 mm derrière. Une baie de 1 000 mm devient vite trop courte.</span></div><div><b>Rails</b><span>Coulissants (le serveur sort pour la maintenance, il faut que les bras de câbles le permettent) ou fixes. Toujours ceux du constructeur, réglés à la profondeur des montants.</span></div><div><b>Charge</b><span>Charge statique admise par le châssis (1 500 kg ici), mais surtout charge du plancher : 1 000 kg/m² à S1, soit environ 720 kg sur l'empreinte d'une baie (0,72 m²).</span></div><div><b>0U</b><span>Les PDU verticaux se montent à l'arrière, sur les côtés, sans consommer d'U.</span></div></div>`),
  say('Où mettre un serveur ?', `<p>Quelques règles de pose qui évitent des ennuis durables :</p>
<ol class="must"><li><b>Le lourd en bas</b> : stockage et onduleurs de baie au plus bas, pour la stabilité au basculement et la sécurité des manipulations.</li>
<li><b>Le chaud au milieu</b> : en haut de baie, l'air d'entrée est souvent plus chaud (recirculation par-dessus). On évite d'y mettre les machines les plus denses.</li>
<li><b>Contiguïté</b> : un cluster regroupé simplifie câblage et repérage, mais une baie perdue l'emporte en entier. À l'échelle d'une salle, on répartit les membres d'un même cluster entre baies quand on le peut.</li>
<li><b>Face avant</b> : l'air entre par la face côté allée froide. Un équipement monté à l'envers souffle son air chaud dans l'allée froide.</li>
<li><b>Obturateurs</b> sur chaque U vide (chapitre 6).</li></ol>`),
  game('dcRack', 'Monter une baie', 'Place les équipements dans l\'élévation en respectant les règles de pose.', {}),
  say('Ce qu\'on documente', `<p>Dans la DCIM, un équipement n'est pas un nom : c'est un <b>type</b> (fabricant, modèle, hauteur, profondeur, poids, ports, alimentations), un <b>rôle</b>, une <b>position</b> (site, baie, U le plus bas, face), un <b>statut</b> (planifié, actif, inventaire, mise hors service), un <b>numéro de série</b> et un <b>numéro d'inventaire</b>, puis ses <b>câbles</b> : alimentation (port → PDU › prise), données (interface → interface, avec étiquette).</p>
<p>Le numéro de série (le <i>service tag</i> Dell de sept caractères) relie la DCIM au support constructeur ; le numéro d'inventaire relie la DCIM à la comptabilité (immobilisation). Les deux doivent être exacts au caractère près.</p>`),
  quiz('Tu veux monter un serveur de 2U en position « U26 » dans la DCIM. Quels U occupe-t-il ?',
    ['U25 et U26, la position indiquant l\'U le plus haut occupé', 'U26 seulement, l\'autre U étant compté comme espace de ventilation', 'U26 et U27, la position désignant l\'U le plus bas occupé'],
    2, 'Dans une DCIM comme dans la plupart des conventions, la <b>position</b> est l\'U le plus bas : un 2U en U26 occupe U26 et U27. La confusion inverse produit des chevauchements que la DCIM refuse. Il n\'existe pas d\'« U de ventilation » implicite : un serveur 2U occupe 2U, et les obturateurs se posent explicitement sur les U restés vides.'),
  explore(3, 'L\'élévation de R02', 'pve04 doit rejoindre le cluster Proxmox. Avant de le documenter, regarde où il peut aller.', 'Ouvre la fiche de la baie R02 et repère les U libres sur l\'élévation avant.', L => L.ui.route === 'dcim/racks/R02'),
  say('Étiqueter : la convention avant tout', `<p>Un câble sans étiquette est un câble qu'on n'ose pas débrancher. Aurora étiquette <b>aux deux extrémités</b>, avec un texte unique qui dit d'où il vient : <code>R02-U26-BMC</code> = baie R02, équipement posé en U26, port de gestion. La couleur dit à quoi il sert : bleu pour le hors bande, jaune pour la production, vert pour le stockage, rouge pour la sécurité.</p>
<p>La norme <b>ANSI/TIA-606-D</b> (administration des infrastructures de télécommunications) formalise ces identifiants ; l'important est d'avoir <b>une</b> convention, écrite, appliquée partout et reportée dans la DCIM.</p>`),
  game('sort', 'Bonne ou mauvaise pratique ?', 'Classe chaque geste.', { cats: ['Bonne pratique', 'À proscrire'], items: [
    ['Monter la baie de stockage la plus lourde en bas de baie', 0, 'Stabilité et sécurité des manipulations.'],
    ['Laisser un serveur dépasser de 3 cm à l\'arrière parce que la porte ferme quand même', 1, 'Le rayon de courbure des cordons n\'est pas respecté et les cordons se débranchent à la fermeture.'],
    ['Reporter dans la DCIM le numéro de série lu sur l\'étiquette du châssis', 0, 'Il sert au support constructeur et à l\'inventaire.'],
    ['Monter un commutateur à l\'envers pour que ses ports soient côté allée froide', 1, 'Son flux d\'air s\'inverse : il souffle de l\'air chaud dans l\'allée froide. On commande la variante à flux inversé.'],
    ['Étiqueter un câble aux deux extrémités avec le même identifiant', 0, 'On le retrouve des deux côtés sans le suivre.'],
    ['Empiler deux serveurs sans rails sur la tablette d\'un troisième', 1, 'Charge hors spécification, maintenance impossible, risque de chute.'],
  ] }),
  mission(3, 'Documente et câble pve04 dans la DCIM : bonne baie, bonne phase, bonne étiquette, bons identifiants.'),
  recap('1U = 44,45 mm ; la position DCIM est l\'U le plus bas ; un 2U en U26 occupe U26–U27.', 'Profondeur, rails, poids, charge au plancher (720 kg pour une baie à 1 000 kg/m²) avant les U.', 'Lourd en bas, dense hors du haut de baie, face avant côté allée froide.', 'Série, inventaire, câbles et étiquettes : la DCIM est vraie ou elle est inutile.'),
], [
  ['Combien mesure un U ?', '1,75 pouce, soit 44,45 mm.'],
  ['Que désigne la position d\'un équipement dans une DCIM ?', 'L\'U le plus bas qu\'il occupe, avec la face (avant ou arrière).'],
  ['Comment calcule-t-on la charge admissible d\'une baie sur plancher ?', 'Charge du plancher (kg/m²) × empreinte de la baie (m²) : 1 000 kg/m² × 0,72 m² ≈ 720 kg, à comparer à la limite du châssis.'],
  ['Pourquoi éviter le haut de baie pour les serveurs denses ?', 'L\'air d\'entrée y est souvent plus chaud à cause de la recirculation par-dessus la baie.'],
  ['Que dit une étiquette R02-U26-BMC ?', 'Baie R02, équipement dont la position est U26, port de gestion (BMC) ; elle est posée aux deux extrémités du câble.'],
]),

/* ====================================================================== Chapitre 5 */
ch(5, 'La gestion hors bande', 33,
  'Le BMC est une porte de service vers le serveur. Mal fermée, c\'est aussi une porte d\'entrée.',
  ['Expliquer le rôle d\'un BMC, d\'IPMI 2.0 et de la console série (SOL)', 'Configurer un BMC par l\'interface locale avec ipmitool', 'Durcir un BMC : comptes, suite de chiffrement 0, réseau dédié, politique de reprise'], [
  say('Un ordinateur dans l\'ordinateur', `<p>Le <b>BMC</b> (<i>Baseboard Management Controller</i>) est un petit système à part, alimenté dès que le serveur est sous tension (même éteint). Il lit les sondes (températures, ventilateurs, tensions, consommation), tient le journal matériel <b>SEL</b> (<i>System Event Log</i>), commande l'alimentation et offre une console à distance. Dell l'appelle <b>iDRAC</b>, HPE <b>iLO</b>, Lenovo XClarity Controller, Supermicro simplement BMC.</p>
<p>On lui parle par trois portes : l'interface web, <b>IPMI 2.0</b> (UDP 623, outil <code>ipmitool</code>) et <b>Redfish</b> (API REST en HTTPS, chapitre 7). Depuis le système hôte, l'interface locale <b>KCS</b> passe par <code>/dev/ipmi0</code>, créé par les pilotes <code>ipmi_si</code> et <code>ipmi_devintf</code>.</p>`),
  say('ipmitool en local et à distance', `${cfg('<span class="cm"># sur le serveur lui-même (root), par l\'interface KCS</span>\nmodprobe ipmi_devintf\nipmitool lan print 1                      <span class="cm"># réseau du BMC, canal 1</span>\nipmitool lan set 1 ipsrc static\nipmitool lan set 1 ipaddr 10.98.0.24\nipmitool user list 1\n\n<span class="cm"># depuis adm-ql01, en IPMI v2 (RMCP+), mot de passe dans $IPMI_PASSWORD</span>\nipmitool -I lanplus -H pve04-bmc -U quentin -E chassis status\nipmitool -I lanplus -H hv02-bmc -U quentin -E sdr type Temperature\nipmitool -I lanplus -H esx01-bmc -U quentin -E chassis power soft')}
<p>Le BMC a sa propre configuration IP : adresse, masque et <b>passerelle</b> (<code>lan set 1 defgw ipaddr …</code>), sans laquelle il ne répond qu'à son propre sous-réseau. <code>-I lanplus</code> est indispensable : sans lui, ipmitool tente IPMI 1.5, que les BMC récents refusent. <code>-E</code> lit le mot de passe dans l'environnement, ce qui évite qu'il apparaisse dans la liste des processus ou l'historique. <code>power soft</code> demande un arrêt propre par ACPI ; <code>power off</code> coupe net.</p>`),
  quiz('Depuis adm-ql01 (10.10.10.42), ipmitool vers un BMC configuré en 10.98.0.24/24 répond « Unable to establish IPMI v2 / RMCP+ session ». Le BMC répond pourtant en local et ses comptes sont bons. Quelle est la cause la plus probable ?',
    ['Le BMC n\'a pas de passerelle par défaut et ne peut pas répondre hors de son sous-réseau', 'Le pare-feu du poste bloque le port TCP 443 sur lequel ipmitool ouvre sa session lanplus', 'Le BMC doit être redémarré (mc reset cold) pour que le nouveau mot de passe soit pris en compte'],
    0, 'Ton poste est dans un autre sous-réseau : la requête arrive (routée), mais sans <code>defgw ipaddr 10.98.0.1</code> le BMC ne peut pas renvoyer la réponse. IPMI utilise UDP 623, pas TCP 443 (c\'est Redfish et l\'interface web). Un changement de mot de passe IPMI est immédiat : un <code>mc reset cold</code> n\'y changerait rien.'),
  say('Durcir : ce que l\'ANSSI et les constructeurs recommandent', `<p>IPMI 2.0 a des faiblesses connues et documentées depuis 2013. On ne les corrige pas, on les <b>encadre</b> :</p>
<ol class="must"><li><b>Réseau dédié</b>, filtré, jamais exposé à Internet ni au LAN utilisateurs.</li>
<li><b>Suite de chiffrement 0 interdite</b> : elle ouvre une session sans authentification réelle, avec n'importe quel mot de passe. La chaîne <code>cipher_privs</code> de <code>lan print</code> doit avoir un <code>X</code> en première position.</li>
<li><b>Comptes nominatifs</b>, compte d'usine désactivé (les mots de passe par défaut ou imprimés sur une étiquette finissent toujours dans un fichier).</li>
<li>Le protocole RAKP d'IPMI 2.0 laisse un attaquant obtenir l'<b>empreinte</b> du mot de passe d'un compte existant : mots de passe longs et uniques, et IPMI sur le LAN désactivé là où Redfish suffit.</li>
<li><b>Micrologiciels à jour</b> : les BMC ont leurs propres vulnérabilités.</li></ol>`),
  game('pick', 'Lire une sortie ipmitool', 'Pour chaque extrait, choisis le diagnostic.', { rounds: [
    { p: '<code>Cipher Suite Priv Max   : aaaaXXaaaXXaaXX</code>', o: ['Configuration sûre : seule la suite 3 est autorisée', 'La suite 0 est autorisée en ADMIN : n\'importe qui peut ouvrir une session', 'Le BMC ne gère aucune suite de chiffrement'], a: 1, w: 'La première lettre correspond à la suite 0 ; <code>a</code> signifie ADMIN. Il faut un X à cette position.' },
    { p: '<code>Could not open device at /dev/ipmi0 or /dev/ipmi/0 or /dev/ipmidev/0: No such file or directory</code>', o: ['Le pilote ipmi_devintf n\'est pas chargé (ou le serveur n\'a pas de BMC)', 'Le mot de passe du BMC est incorrect', 'Le BMC n\'a pas d\'adresse IP'], a: 0, w: 'L\'interface locale ne dépend ni du réseau ni des comptes : il manque le périphérique créé par <code>modprobe ipmi_devintf</code>.' },
    { p: '<code>Power Restore Policy : always-off</code> sur un hyperviseur de production', o: ['Correct : on veut décider soi-même de rallumer après une coupure', 'À revoir : après une coupure totale, le serveur restera éteint même quand le courant revient', 'Sans importance tant que le serveur a deux alimentations'], a: 1, w: 'Pour une salle qui doit repartir seule, <code>previous</code> (état d\'avant la coupure) est le choix courant ; <code>always-off</code> impose une intervention par serveur.' },
  ] }),
  say('La console série (SOL) et le SEL', `<p>Quand un serveur ne répond plus au réseau, deux outils restent :</p>
${cfg('ipmitool -I lanplus -H pve02-bmc -U quentin -E sol activate\n[SOL Session operational.  Use ~? for help]\npve02 login:                              <span class="cm"># la console série du système (ttyS0)</span>\n~.                                        <span class="cm"># tilde point : quitter la session</span>\n\nipmitool -I lanplus -H sql-bil01-bmc -U quentin -E sel elist\n   2 | 03/07/2027 | 02:55:00 | Power Supply 2 | Power Supply AC lost | Asserted')}
<p>Le SEL est petit (quelques centaines d'entrées) : on le <b>sauvegarde</b> (<code>sel save</code>) avant de l'effacer (<code>sel clear</code>), sinon on perd l'historique de la panne.</p>`),
  quiz('Pourquoi préférer « chassis power soft » à « chassis power off » pour arrêter un hyperviseur par son BMC ?',
    ['Parce que « power off » est réservé aux comptes OEM et renvoie toujours une erreur de privilège', 'Parce que « soft » coupe aussi les prises du PDU, ce qui évite la consommation résiduelle en veille', 'Parce que « soft » envoie un signal ACPI : le système arrête proprement ses VM et ses disques'],
    2, '<code>power soft</code> simule un appui bref sur le bouton : le système d\'exploitation reçoit l\'événement ACPI et s\'arrête proprement. <code>power off</code> coupe l\'alimentation comme un arrachement de cordon : risque de corruption pour les VM et les systèmes de fichiers. Il est accessible à un opérateur, pas réservé à l\'OEM, et aucune commande BMC ne touche aux prises d\'un PDU.'),
  mission(4, 'pve04 sort d\'usine. Configure son BMC depuis le système, ferme les portes laissées ouvertes, puis prouve que tu le joins depuis ton poste.'),
  recap('BMC = iDRAC, iLO… : sondes, SEL, alimentation, console ; IPMI 2.0 (UDP 623) et Redfish (HTTPS).', 'Local : modprobe ipmi_devintf puis ipmitool sans -H ; distant : -I lanplus -H … -U … -E.', 'Durcir : réseau dédié, suite 0 interdite, comptes nominatifs, compte d\'usine désactivé, micrologiciel à jour.', 'power soft (ACPI) plutôt que power off ; sel save avant sel clear ; politique de reprise « previous ».'),
], [
  ['Quel port utilise IPMI sur le réseau ?', 'UDP 623 (RMCP / RMCP+).'],
  ['Pourquoi interdire la suite de chiffrement 0 ?', 'Elle permet d\'ouvrir une session IPMI sans authentification réelle, avec n\'importe quel mot de passe.'],
  ['Que fait « modprobe ipmi_devintf » ?', 'Il charge le pilote qui crée /dev/ipmi0, nécessaire à ipmitool pour parler au BMC par l\'interface locale.'],
  ['À quoi sert l\'option -E d\'ipmitool ?', 'À lire le mot de passe dans la variable IPMI_PASSWORD, au lieu de le passer en clair sur la ligne de commande.'],
  ['Qu\'est-ce que le SOL ?', 'Serial over LAN : la console série du serveur transportée par le BMC ; on la quitte avec ~.'],
  ['Que règle « chassis policy previous » ?', 'Après une coupure totale, le serveur reprend l\'état qu\'il avait avant (allumé s\'il l\'était).'],
]),

/* ====================================================================== Chapitre 6 */
ch(6, 'Le froid', 38,
  'Chaque watt consommé par un serveur devient un watt de chaleur qu\'il faut sortir de la salle.',
  ['Raisonner en kW thermiques et en delta T', 'Organiser allées froides, allées chaudes, confinement et obturateurs', 'Appliquer les plages ASHRAE et réagir à une perte de climatisation'], [
  say('Un watt électrique = un watt de chaleur', `<p>Un serveur ne stocke pas d'énergie : <b>toute</b> la puissance qu'il consomme ressort en chaleur. 7 kW d'IT, ce sont 7 kW de chaleur à évacuer en continu, plus les pertes des onduleurs et l'éclairage.</p>
<p>Le serveur aspire l'air à l'avant, le réchauffe de 10 à 15 °C (le <b>delta T</b>) et le rejette à l'arrière. Le débit d'air nécessaire en découle :</p>
${cfg('Débit (m³/h) ≈ 3 000 × P (kW) / ΔT (K)        <span class="cm">air à pression normale</span>\npve01 : 0,61 kW, ΔT 14 K  →  ≈ 130 m³/h\nsalle S1 : 7 kW, ΔT 12 K  →  ≈ 1 750 m³/h à fournir par les climatiseurs')}
<p>Si les climatiseurs soufflent moins d'air que les serveurs n'en aspirent, ceux-ci aspirent ce qu'ils trouvent : de l'air chaud qui fait le tour.</p>`),
  quiz('Intuition : la sonde d\'entrée d\'air d\'un serveur affiche 25 °C. Faut-il baisser la consigne de soufflage à 18 °C pour « être tranquille » ?',
    ['Oui : plus l\'air est froid, plus les composants durent, et la surconsommation reste négligeable', 'Non : 25 °C est dans la plage recommandée, descendre coûte de l\'énergie sans gain mesurable', 'Oui : les recommandations imposent une entrée d\'air sous 20 °C dans une salle informatique'],
    1, 'L\'ASHRAE recommande une entrée d\'air entre <b>18 et 27 °C</b> pour les équipements de classe A1 à A4. Refroidir davantage augmente la consommation des compresseurs, réduit les heures de free cooling et peut faire condenser l\'humidité, sans gain de fiabilité démontré dans la plage recommandée. Aucune norme n\'impose 20 °C : c\'est une habitude des années 2000.', true),
  say('Allées, confinement, obturateurs', `<p>À S1, les deux rangées se font face par leur avant : entre elles, l'<b>allée froide</b>, fermée par des portes et un toit (<b>confinement</b>). L'arrière des baies donne sur les <b>allées chaudes</b>, où les climatiseurs in-row reprennent l'air.</p>
<ul><li>Le confinement empêche l'air froid de se mélanger à l'air chaud : on peut remonter la consigne et gagner en rendement.</li>
<li>Tout trou dans le front de l'allée froide est une fuite : un U vide sans <b>obturateur</b> laisse l'air chaud de l'arrière revenir vers l'avant et être réaspiré par les serveurs voisins. C'est la première cause de points chauds dans les petites salles.</li>
<li>Les passages de câbles au sol, les portes laissées ouvertes et les baies sans porte arrière font le même effet.</li></ul>`),
  say('Les plages ASHRAE (TC 9.9)', `<div class="idgrid"><div><b>Recommandé (A1–A4)</b><span>18 à 27 °C en entrée d'air ; point de rosée de −9 °C à 15 °C ; humidité relative ≤ 60 % (jusqu'à 70 % si l'air est peu pollué en gaz corrosifs).</span></div><div><b>Admissible classe A1</b><span>15 à 32 °C : on peut y passer temporairement sans dommage, au prix d'une fiabilité un peu moindre et de ventilateurs plus rapides.</span></div><div><b>Classes A2 à A4</b><span>Jusqu'à 35, 40 puis 45 °C admissibles, pour du matériel conçu pour ça.</span></div><div><b>H1</b><span>Classe ajoutée en 2021 pour les équipements très denses (GPU) : plage recommandée réduite, 18 à 22 °C.</span></div></div>
<p>À Aurora, l'alerte « Inlet Temp » des BMC est alignée sur la limite recommandée (27 °C) : au-delà, on agit avant d'atteindre l'admissible.</p>`),
  game('dcAisle', 'Chasser le point chaud', 'Choisis les actions qui ramènent les entrées d\'air sous 27 °C.', {}),
  say('Free cooling et N+1', `<p>Quand l'air extérieur est assez frais, on peut refroidir sans compresseur : c'est le <b>free cooling</b> (direct, avec l'air extérieur filtré, ou indirect, par un échangeur ou une boucle d'eau glycolée). En Île-de-France, il est possible une grande partie de l'année avec une consigne à 24–27 °C, beaucoup moins à 18 °C.</p>
<p>Le froid aussi se dimensionne en <b>N+1</b> : à S1, deux unités de 8 kW pour 7 kW de chaleur. Perdre une unité, c'est garder 8 kW… sauf en canicule, où une unité à condensation à air perd de sa puissance quand il fait 37 °C dehors. La marge N+1 se calcule <b>aux conditions extrêmes</b>, pas sur la plaque signalétique.</p>`),
  explore(5, 'Le plan de salle en alarme', 'CLIM-2 est en défaut, il fait 37 °C dehors. Regarde la salle telle que la DCIM la dessine.', 'Ouvre le plan de salle du module Énergie et froid.', L => L.ui.route === 'plugins/energie/plan'),
  quiz('CLIM-2 est en panne, CLIM-1 ne fournit plus que 6,6 kW et la salle dégage 7,3 kW. Quelle action est la plus efficace en attendant le technicien ?',
    ['Ouvrir la porte de la salle et celles de l\'allée froide pour faire entrer l\'air du couloir', 'Baisser la consigne de CLIM-1 à 16 °C pour qu\'il souffle plus froid et compense la panne', 'Arrêter des équipements non critiques pour ramener la chaleur produite sous 6,6 kW'],
    2, 'Le problème est un bilan : 7,3 kW produits pour 6,6 kW évacués. Réduire la production (arrêter ce qui ne sert pas) rétablit l\'équilibre. Baisser la consigne n\'augmente pas la puissance d\'une machine déjà à fond. Ouvrir les portes casse le confinement, mélange air chaud et froid et fait entrer un air de couloir qui n\'est pas fait pour ça : on aggrave souvent les points chauds.'),
  say('Mesurer avant d\'agir', `<p>En crise thermique, on mesure là où ça compte : <b>à l'entrée d'air des serveurs</b>, pas sur la sonde de reprise du climatiseur. Les BMC donnent cette mesure pour chaque machine :</p>
${cfg('curl -sk -u quentin:$IPMI_PASSWORD https://hv02-bmc/redfish/v1/Chassis/System.Embedded.1/Thermal \\\n  | jq \'.Temperatures[] | {Name, ReadingCelsius}\'\nipmitool -I lanplus -H hv02-bmc -U quentin -E sdr type Temperature\nInlet Temp       | 04h | ok  |   7.1 | 29 degrees C')}
<p>Puis on agit sur ce qui produit de la chaleur sans servir : ici les trois anciens hôtes VMware, vides depuis la migration. Arrêt propre par le BMC, puis coupure de leurs prises au PDU (consignation : personne ne les rallume par erreur).</p>`),
  game('pick', 'Diagnostics thermiques', 'Choisis l\'explication la plus probable.', { rounds: [
    { p: 'Seuls les serveurs du haut de R05 sont à 28 °C ; ceux du bas sont à 24 °C. Les climatiseurs vont bien.', o: ['Recirculation d\'air chaud par des U vides sans obturateur', 'Panne de la sonde de soufflage du climatiseur', 'Surcharge électrique de la phase L1 de R05'], a: 0, w: 'Un gradient vertical dans une seule baie, climatisation saine : l\'air chaud revient par les trous du front de baie.' },
    { p: 'Toute la salle monte de 3 °C en une heure, toutes baies confondues.', o: ['Un obturateur manquant dans R02', 'Une perte de capacité frigorifique ou une hausse de charge globale', 'Une sonde BMC mal étalonnée'], a: 1, w: 'Un phénomène uniforme a une cause globale : bilan thermique dégradé (unité en défaut, canicule, charge ajoutée).' },
    { p: 'L\'entrée d\'air d\'un commutateur est à 35 °C alors que ses voisins sont à 23 °C.', o: ['Le commutateur consomme trop', 'Il est monté à l\'envers ou en flux d\'air inversé : il aspire dans l\'allée chaude', 'L\'allée froide est trop froide'], a: 1, w: 'Les commutateurs ont souvent un flux avant→arrière ou arrière→avant au choix : monté du mauvais côté, il aspire l\'air chaud.' },
  ] }),
  mission(5, 'Canicule, un climatiseur en panne : fais redescendre R05 sous 27 °C sans toucher à la production.'),
  recap('1 W électrique = 1 W de chaleur ; débit ≈ 3 000 × kW / ΔT.', 'Allée froide confinée, obturateurs sur chaque U vide : la recirculation est la première cause de point chaud.', 'ASHRAE : 18–27 °C recommandé, 15–32 °C admissible en A1 ; on mesure à l\'entrée d\'air des serveurs.', 'Perte de froid : réduire la chaleur produite, pas ouvrir les portes ; N+1 se calcule aux conditions extrêmes.'),
], [
  ['Plage de température d\'entrée d\'air recommandée par l\'ASHRAE ?', '18 à 27 °C pour les classes A1 à A4 (TC 9.9).'],
  ['Plage admissible de la classe A1 ?', '15 à 32 °C.'],
  ['Qu\'est-ce que le delta T d\'un serveur ?', 'L\'écart de température entre l\'air qu\'il rejette et l\'air qu\'il aspire, typiquement 10 à 15 °C.'],
  ['Pourquoi poser des obturateurs ?', 'Pour empêcher l\'air chaud de revenir de l\'arrière vers l\'avant par les U vides et d\'être réaspiré.'],
  ['Qu\'est-ce que le free cooling ?', 'Refroidir avec l\'air ou l\'eau extérieurs, sans compresseur, quand la température extérieure le permet.'],
  ['Où mesure-t-on la température qui compte ?', 'À l\'entrée d\'air des serveurs (sondes « Inlet » des BMC), pas à la reprise du climatiseur.'],
]),

/* ====================================================================== Chapitre 7 */
ch(7, 'Redfish : le BMC en API', 33,
  'IPMI parle octets ; Redfish parle JSON sur HTTPS. C\'est lui qu\'on automatise en 2027.',
  ['Naviguer dans l\'arborescence Redfish (ServiceRoot, Systems, Chassis, Managers)', 'Utiliser une session à jeton, des PATCH et des actions', 'Exploiter les réponses avec jq et distinguer ressources anciennes et nouvelles'], [
  say('Un schéma, des constructeurs', `<p><b>Redfish</b> est le standard de la DMTF qui remplace IPMI pour l'administration des serveurs : une API REST en HTTPS, des documents JSON décrits par des schémas versionnés (<code>#ComputerSystem.v1_20_0.ComputerSystem</code>), une découverte par liens (<code>@odata.id</code>).</p>
${cfg('/redfish/v1/                               <span class="cm">ServiceRoot : point d\'entrée</span>\n├── Systems/System.Embedded.1              <span class="cm">la machine vue par l\'OS : état, BIOS, CPU, mémoire, AssetTag</span>\n├── Chassis/System.Embedded.1              <span class="cm">le châssis physique</span>\n│   ├── Power, Thermal                     <span class="cm">ressources historiques (dépréciées, toujours présentes)</span>\n│   ├── PowerSubsystem/PowerSupplies       <span class="cm">remplaçants depuis 2020</span>\n│   ├── ThermalSubsystem/ThermalMetrics\n│   └── EnvironmentMetrics\n├── Managers/iDRAC.Embedded.1              <span class="cm">le BMC lui-même, ses journaux</span>\n└── SessionService/Sessions                <span class="cm">sessions à jeton</span>')}
<p>Les identifiants changent selon le constructeur : <code>System.Embedded.1</code> chez Dell, <code>1</code> chez HPE. Un script robuste ne les devine pas : il suit les liens <code>Members[]."@odata.id"</code>.</p>`),
  say('Authentification : Basic ou session', `<p>Deux façons de s'authentifier :</p>
<ul><li><b>Basic</b> (<code>curl -u user:mdp</code>) : simple, mais le mot de passe repart à chaque requête et chaque requête coûte une vérification au BMC.</li>
<li><b>Session</b> : un <code>POST</code> sur <code>/redfish/v1/SessionService/Sessions</code> renvoie <code>201 Created</code>, un en-tête <code>X-Auth-Token</code> et un en-tête <code>Location</code> (l'URI de la session). On envoie ensuite le jeton, et on <b>supprime la session</b> en partant : les BMC limitent le nombre de sessions simultanées.</li></ul>
${cfg('export TOKEN=$(curl -sk -i -X POST -H \'Content-Type: application/json\' \\\n  -d \'{"UserName":"quentin","Password":"…"}\' https://sql-bil01-bmc/redfish/v1/SessionService/Sessions \\\n  | grep -i \'^X-Auth-Token\' | cut -d\' \' -f2)\ncurl -sk -H "X-Auth-Token: $TOKEN" https://sql-bil01-bmc/redfish/v1/Systems/1 | jq .PowerState')}
<div class="tip"><code>-k</code> désactive la vérification du certificat. Sur le réseau hors bande d'Aurora, on peut faire mieux : les BMC portent des certificats de la CA interne, vérifiables avec <code>--cacert /usr/local/share/ca-certificates/aurora-oob-ca.crt</code> et le nom DNS du BMC.</div>`),
  quiz('Tu obtiens « 401 » avec le message Base.1.18.NoValidSession en interrogeant /redfish/v1/Systems/1 avec ton jeton. Que s\'est-il passé le plus probablement ?',
    ['La ressource /Systems/1 n\'existe pas sur ce BMC et il aurait fallu /Systems/System.Embedded.1', 'Le BMC est surchargé et refuse temporairement les requêtes en lecture', 'La session a expiré ou a été supprimée : le jeton n\'est plus valable'],
    2, '<code>401 Unauthorized</code> et <code>NoValidSession</code> concernent l\'authentification : le jeton ne correspond plus à une session ouverte (délai d\'inactivité, suppression, redémarrage du BMC). Une ressource absente renverrait <code>404</code> avec <code>ResourceMissingAtURI</code>. Une surcharge se traduirait plutôt par <code>503</code>.'),
  say('Lire, modifier, agir', `${cfg('<span class="cm"># lire et filtrer</span>\ncurl … /redfish/v1/Chassis/1/Power | jq \'.PowerSupplies[] | {MemberId, LineInputVoltage, Status}\'\n{ "MemberId": "1", "LineInputVoltage": 0, "Status": { "Health": "Critical", "State": "UnavailableOffline" } }\n\n<span class="cm"># modifier une propriété : PATCH</span>\ncurl … -X PATCH -H \'Content-Type: application/json\' -d \'{"AssetTag":"AUR-SRV-0117"}\' …/Systems/1\n\n<span class="cm"># agir : POST sur une action</span>\ncurl … -X POST -H \'Content-Type: application/json\' -d \'{"ResetType":"GracefulShutdown"}\' \\\n  …/Systems/System.Embedded.1/Actions/ComputerSystem.Reset          <span class="cm">→ 204 No Content</span>')}
<p>Une alimentation « <i>UnavailableOffline</i> » avec <code>LineInputVoltage: 0</code> n'est pas cassée : elle ne reçoit pas de courant. Le diagnostic continue donc côté PDU, pas chez le constructeur.</p>`),
  game('match', 'Quelle ressource Redfish ?', 'Associe chaque besoin à la bonne URI.', { pairs: [
    ['Savoir si le serveur est allumé', '/redfish/v1/Systems/{id} → PowerState'],
    ['Lire l\'état des deux alimentations', '/redfish/v1/Chassis/{id}/Power → PowerSupplies'],
    ['Températures d\'entrée et de sortie d\'air', '/redfish/v1/Chassis/{id}/Thermal ou ThermalSubsystem/ThermalMetrics'],
    ['Arrêter proprement le serveur', 'POST …/Actions/ComputerSystem.Reset avec ResetType GracefulShutdown'],
    ['Ouvrir une session à jeton', 'POST /redfish/v1/SessionService/Sessions'],
    ['Version du micrologiciel du BMC', '/redfish/v1/Managers/{id} → FirmwareVersion'],
  ] }),
  say('jq, l\'outil qui va avec', `<p>Les BMC renvoient un JSON compact sur une seule ligne. <code>jq</code> le met en forme et l'interroge :</p>
${cfg('jq .                                   <span class="cm"># tout, indenté</span>\njq -r .PowerState                      <span class="cm"># une valeur brute, sans guillemets</span>\njq \'.Members[]."@odata.id"\'             <span class="cm"># itérer sur un tableau, clé avec caractères spéciaux</span>\njq \'.Temperatures[] | select(.ReadingCelsius > 27) | .Name\'\njq -c \'{AssetTag, Status}\'              <span class="cm"># construire un objet, sortie compacte</span>')}
<p>Combiné à <code>$( … )</code>, il capture une valeur dans une variable : <code>SID=$(curl … /Sessions | jq -r '.Members[0]."@odata.id"')</code>, puis <code>curl -X DELETE …$SID</code> ferme proprement la session.</p>`),
  quiz('Pourquoi un script d\'inventaire Redfish devrait-il lire les URI dans Members[]."@odata.id" plutôt que de construire /Systems/System.Embedded.1 lui-même ?',
    ['Parce que les identifiants changent selon le constructeur, alors que les liens sont garantis', 'Parce que les BMC Dell refusent les URI qui n\'ont pas été obtenues par un lien précédent', 'Parce que seules les URI découvertes par navigation sont couvertes par le jeton de session'],
    0, 'Le standard impose la navigation par liens : <code>System.Embedded.1</code> chez Dell, <code>1</code> chez HPE, d\'autres ailleurs. Suivre <code>@odata.id</code> rend le script portable. Aucun BMC ne vérifie d\'où vient une URI, et le jeton de session vaut pour toute ressource que le compte a le droit de lire.'),
  mission(6, 'sql-bil01 tourne sur une seule alimentation depuis deux jours. Diagnostique par Redfish, corrige la vraie cause, nettoie derrière toi.'),
  recap('Redfish (DMTF) : JSON sur HTTPS, schémas versionnés, navigation par @odata.id.', 'Session : POST /SessionService/Sessions → X-Auth-Token + Location ; DELETE en partant.', 'GET pour lire, PATCH pour une propriété (AssetTag), POST sur une action (ComputerSystem.Reset).', 'Power/Thermal sont dépréciés au profit de PowerSubsystem/ThermalSubsystem/EnvironmentMetrics, mais encore présents.'),
], [
  ['Qu\'est-ce que Redfish ?', 'Le standard de la DMTF pour administrer serveurs et infrastructures par une API REST JSON sur HTTPS.'],
  ['Comment ouvre-t-on une session Redfish ?', 'Par un POST de UserName et Password sur /redfish/v1/SessionService/Sessions ; la réponse 201 porte X-Auth-Token et Location.'],
  ['Comment modifie-t-on le numéro d\'inventaire d\'un serveur par Redfish ?', 'Par un PATCH de {"AssetTag":"…"} sur la ressource ComputerSystem (/redfish/v1/Systems/{id}).'],
  ['Que signifie State « UnavailableOffline » et LineInputVoltage 0 sur une alimentation ?', 'Elle est présente mais ne reçoit pas de courant : vérifier le cordon, la prise et le PDU.'],
  ['Quelles ressources remplacent Power et Thermal ?', 'PowerSubsystem, ThermalSubsystem (ThermalMetrics) et EnvironmentMetrics.'],
]),

/* ====================================================================== Chapitre 8 */
ch(8, 'Le câblage', 32,
  'Les câbles durent plus longtemps que les serveurs. Les erreurs de câblage aussi.',
  ['Choisir entre cuivre Cat 6A, fibre OM4/OS2, MPO, DAC et AOC', 'Organiser le brassage et l\'étiquetage selon une convention', 'Situer les normes TIA-942 et EN 50600 pour le câblage'], [
  say('Cuivre ou fibre', `<div class="idgrid"><div><b>Cuivre Cat 6A</b><span>500 MHz, 10GBASE-T jusqu'à 100 m. Idéal pour le hors bande, l'accès et les postes. Blindé (U/FTP, S/FTP) en salle. Gros diamètre : attention au remplissage des chemins de câbles.</span></div><div><b>Fibre multimode OM4</b><span>Cœur 50 µm, sources VCSEL 850 nm, connecteur LC : 10GBASE-SR jusqu'à 400 m, 100GBASE-SR4 jusqu'à 100 m. Le standard intra-salle. OM5 ajoute le multiplexage en longueur d'onde (SWDM).</span></div><div><b>Fibre monomode OS2</b><span>Cœur 9 µm, 1 310/1 550 nm : des kilomètres (LR : 10 km). Entre bâtiments, vers l'opérateur, et de plus en plus en salle pour le 400G (DR4).</span></div><div><b>MPO / MTP</b><span>Un connecteur à 12 ou 16 fibres : les liaisons parallèles 40/100/400G SR4/SR8 et les troncs pré-connectorisés entre baies.</span></div></div>`),
  say('DAC, AOC et transceivers', `<p>Entre deux équipements proches, pas besoin de fibre et de deux optiques :</p>
<ul><li><b>DAC</b> (<i>Direct Attach Copper</i>, twinax) : câble cuivre avec les connecteurs SFP28/QSFP28 sertis aux deux bouts. Passif jusqu'à 3–5 m, quasi gratuit en énergie et en latence. Parfait dans la baie (serveur ↔ commutateur de haut de baie).</li>
<li><b>AOC</b> (<i>Active Optical Cable</i>) : la même idée avec une fibre et des optiques intégrées, jusqu'à quelques dizaines de mètres, plus fin et léger.</li>
<li><b>Transceiver + jarretière</b> : la solution modulaire pour les distances plus longues ou quand on veut changer de technologie sans retirer le câble.</li></ul>
<p>Piège classique : certains équipements refusent les optiques non agréées par le constructeur, et la compatibilité DAC dépend des deux extrémités. On teste avant de commander en volume.</p>`),
  quiz('Il faut relier les deux commutateurs de cœur de R01 au pare-feu fw01, deux U plus haut, en 10 Gbit/s. Quelle solution est la plus adaptée ?',
    ['Des jarretières OS2 avec des optiques LR 10 km à chaque extrémité', 'Des câbles DAC passifs SFP+ de 1 m', 'Du Cat 6A en 10GBASE-T, plus économique que tout câble optique'],
    1, 'Sur un mètre, dans la même baie, le DAC est le choix naturel : pas d\'optique à acheter, consommation et latence minimales. Des optiques LR (10 km) seraient un gâchis coûteux. Le 10GBASE-T fonctionne mais consomme plus par port, chauffe davantage et n\'est pas proposé sur les ports SFP+ des équipements de cœur sans module cuivre spécifique.'),
  game('sort', 'Quel support pour quelle liaison ?', 'Classe chaque liaison.', { cats: ['Cat 6A', 'DAC ou AOC', 'Fibre OM4', 'Fibre OS2'], items: [
    ['iDRAC de pve04 vers sw-oob01, deux baies plus loin', 0, 'Hors bande, 1 Gbit/s, RJ45 : le cuivre suffit.'],
    ['pve01 vers le commutateur de haut de baie, 2 m', 1, 'Courte distance dans la baie : DAC.'],
    ['Cœur de R01 vers un commutateur de R06, 15 m', 2, 'Intra-salle, quelques dizaines de mètres : multimode.'],
    ['Salle S1 vers le local du stade, 2,8 km', 3, 'Au-delà de quelques centaines de mètres : monomode.'],
    ['Cross-connect Ondalis de la cage C12 vers la cage Telvia', 3, 'Les interconnexions opérateurs sont en monomode LC.'],
    ['Liaison 100G SR4 entre deux baies voisines', 2, 'SR4 = multimode parallèle sur MPO.'],
  ] }),
  say('Brassage et étiquetage', `<p>On ne relie pas directement les équipements d'une baie à l'autre. On passe par des <b>panneaux de brassage</b> (cuivre) et des <b>tiroirs optiques</b> (fibre), reliés par des câbles fixes (<i>câblage structuré</i>). Les changements se font ensuite avec des jarretières courtes, en face avant.</p>
<ul><li>Longueur juste : les boucles de 3 m en trop bouchent les flux d'air et cachent les erreurs.</li><li>Rayons de courbure : environ 4 fois le diamètre pour le Cat 6A, 10 fois pour la fibre sous tension.</li><li>Séparation courant fort / courant faible : chemins distincts, croisements à angle droit.</li><li>Étiquette unique aux deux extrémités, reportée dans la DCIM avec le type et la couleur.</li></ul>`),
  say('TIA-942 et EN 50600', `<p>Deux familles de normes encadrent la conception d'un centre de données :</p>
<ul><li><b>ANSI/TIA-942</b> (révision C publiée en 2024) : conception des centres de données, avec une architecture de câblage en zones (salle d'entrée des opérateurs, zone de distribution principale MDA, zones de distribution horizontales HDA, zones d'équipements EDA) et des niveaux de classement <b>Rated-1 à Rated-4</b>.</li>
<li><b>EN 50600</b> (reprise à l'international comme <b>ISO/IEC 22237</b>) : la norme européenne, en plusieurs parties (construction, énergie, environnement, câblage, sécurité, management, indicateurs d'efficacité). Elle définit des <b>classes de disponibilité 1 à 4</b> et des classes de protection.</li></ul>
<p>Pour le câblage, EN 50600-2-4 renvoie à l'EN 50173-5 ; la TIA-942 à la TIA-568. Une petite salle n'a pas besoin d'une certification, mais suivre leur découpage évite de réinventer les mêmes erreurs.</p>`),
  quiz('Quelle norme européenne décrit la conception des centres de données, avec des classes de disponibilité de 1 à 4 ?',
    ['La TIA-942, publiée par l\'Uptime Institute avec ses quatre niveaux Tier', 'L\'ISO/IEC 27001, dont l\'annexe A traite aussi la sécurité physique des salles', 'L\'EN 50600, reprise à l\'international sous la référence ISO/IEC 22237'],
    2, 'L\'<b>EN 50600</b> est la série européenne dédiée aux installations et infrastructures de centres de données, reprise comme ISO/IEC 22237. La TIA-942 est une norme américaine de la Telecommunications Industry Association, distincte des Tiers de l\'Uptime Institute. L\'ISO/IEC 27001 contient bien des mesures de sécurité physique, mais c\'est une norme de management de la sécurité de l\'information, pas de conception d\'une salle.'),
  game('match', 'Portées typiques', 'Associe chaque liaison à sa portée nominale.', { pairs: [
    ['10GBASE-T sur Cat 6A', '100 m'],
    ['10GBASE-SR sur OM4', '400 m'],
    ['100GBASE-SR4 sur OM4', '100 m'],
    ['10GBASE-LR sur OS2', '10 km'],
    ['DAC passif 25G', 'environ 3 à 5 m'],
  ] }),
  say('Ce qui reste dans la DCIM', `<p>Pour chaque câble de données, la DCIM d'Aurora garde : les deux extrémités (équipement et port), le type (Cat 6A, DAC, OM4, OS2, MPO), l'étiquette, la couleur et le statut. Pour chaque cordon d'alimentation : le port de l'équipement, le PDU et le numéro de prise. Pour les liaisons opérateurs : le <b>circuit</b>, avec la référence du fournisseur (CID), sa terminaison sur un panneau de brassage et l'extrémité distante.</p>
<p>Le jour où un technicien d'Ondalis te demande « quel port ? » au téléphone, la réponse doit venir de la DCIM en dix secondes.</p>`),
  recap('Cat 6A 100 m (hors bande, accès) ; OM4 intra-salle ; OS2 au-delà ; MPO pour le parallèle ; DAC/AOC pour le très court.', 'Câblage structuré : panneaux et tiroirs, jarretières courtes, rayons de courbure, séparation fort/faible.', 'TIA-942 (Rated-1 à 4) et EN 50600 / ISO/IEC 22237 (classes 1 à 4) structurent la conception.', 'Chaque câble et chaque circuit dans la DCIM, avec son étiquette et son CID.'),
], [
  ['Portée de 10GBASE-T sur Cat 6A ?', '100 mètres.'],
  ['Différence entre OM4 et OS2 ?', 'OM4 est une fibre multimode (cœur 50 µm, 850 nm, centaines de mètres) ; OS2 est monomode (cœur 9 µm, 1 310/1 550 nm, kilomètres).'],
  ['Qu\'est-ce qu\'un DAC ?', 'Un câble cuivre twinax avec connecteurs SFP/QSFP intégrés, pour les liaisons de quelques mètres.'],
  ['À quoi sert un connecteur MPO ?', 'À regrouper 12 ou 16 fibres pour les liaisons parallèles (SR4, SR8) et les troncs pré-connectorisés.'],
  ['Quelle norme européenne encadre la conception des centres de données ?', 'L\'EN 50600, reprise à l\'international comme ISO/IEC 22237.'],
  ['Qu\'est-ce qu\'un CID ?', 'L\'identifiant de circuit attribué par le fournisseur, à citer pour toute demande de support.'],
]),

/* ====================================================================== Chapitre 9 */
ch(9, 'Disponibilité, efficacité, sécurité', 40,
  'Tier III, PUE 1,4, extinction par gaz : des chiffres et des sigles qu\'un responsable doit savoir lire sans se faire vendre n\'importe quoi.',
  ['Distinguer les Tiers I à IV de l\'Uptime Institute', 'Calculer et interpréter un PUE, connaître les obligations françaises et européennes', 'Décrire la protection physique et incendie d\'une salle'], [
  say('Les Tiers de l\'Uptime Institute', `<div class="idgrid"><div><b>Tier I — Basique</b><span>Une seule chaîne, sans redondance. Toute maintenance arrête la salle.</span></div><div><b>Tier II — Composants redondants</b><span>Onduleurs, groupes, climatiseurs en N+1, mais une seule chaîne de distribution.</span></div><div><b>Tier III — Maintenable en fonctionnement</b><span>Chaque composant et chaque chemin peut être arrêté pour maintenance <em>sans</em> arrêter l'IT : deux chemins de distribution, dont un actif suffit.</span></div><div><b>Tier IV — Tolérant aux pannes</b><span>Une panne unique quelconque, à n'importe quel endroit, n'affecte pas l'IT : chemins actifs simultanés, compartimentage, 2N ou 2(N+1).</span></div></div>
<p>Un Tier se <b>certifie</b> (conception, construction, exploitation) par l'Uptime Institute. Les pourcentages souvent cités (99,671 %, 99,982 %…) ne figurent pas dans la norme actuelle des Tiers : ce sont des repères anciens repris par le marketing. Méfie-toi du « Tier III ready » non certifié.</p>`),
  say('Où se situe S1 ?', `<p>S1 a deux voies A/B indépendantes jusqu'aux serveurs, deux onduleurs dont chacun porte toute la salle, un groupe : la <b>distribution</b> ressemble à du Tier III. Mais un seul groupe électrogène, un seul TGBT, un bâtiment de bureaux : la salle ne serait certifiable à aucun Tier élevé, et ce n'est pas un problème. Le site de secours de Saint-Denis, lui, est chez un hébergeur qui affiche une conception de type Tier III.</p>
<p>Le bon raisonnement n'est pas « quel Tier ? » mais « quel arrêt est acceptable, pour quel service, à quel coût ? » — exactement la logique du plan de continuité (cours PCA/PRA).</p>`),
  quiz('Un hébergeur affirme être « Tier III » parce qu\'il dispose de deux onduleurs et d\'un groupe électrogène. Qu\'est-ce qui caractérise réellement le Tier III ?',
    ['La présence d\'au moins deux onduleurs et d\'un groupe, quelle que soit leur capacité', 'Pouvoir maintenir tout composant ou chemin sans arrêter l\'IT, et le faire certifier', 'Une disponibilité garantie de 99,982 % par an, inscrite dans le contrat client'],
    1, 'Le Tier III se définit par la <b>maintenabilité en fonctionnement</b> (<i>concurrently maintainable</i>) de toute l\'infrastructure, et il se certifie. Deux onduleurs ne prouvent rien s\'ils partagent un chemin ou ne portent pas seuls la charge. Le pourcentage, enfin, n\'est pas un critère de la norme : c\'est un chiffre commercial, et une disponibilité contractuelle relève du SLA, pas du Tier.'),
  game('sort', 'Quel Tier ?', 'Classe chaque description.', { cats: ['Tier I', 'Tier II', 'Tier III', 'Tier IV'], items: [
    ['Un onduleur, une distribution, pas de groupe redondant', 0, 'Aucune redondance : Tier I.'],
    ['Climatiseurs et onduleurs en N+1 sur une distribution unique', 1, 'Composants redondants, chemin unique : Tier II.'],
    ['Deux chemins de distribution, on peut arrêter chacun pour maintenance sans couper l\'IT', 2, 'Maintenable en fonctionnement : Tier III.'],
    ['Deux chemins actifs, compartimentés, une panne unique quelconque reste sans effet', 3, 'Tolérant aux pannes : Tier IV.'],
  ] }),
  say('Le PUE', `<p>Le <b>PUE</b> (<i>Power Usage Effectiveness</i>, ISO/IEC 30134-2) rapporte l'énergie totale du site à l'énergie consommée par l'IT, <b>sur une année</b> :</p>
${cfg('PUE = énergie totale de l\'installation / énergie des équipements IT\n\nS1, instantané : (7,1 IT + 2,9 froid + 0,3 pertes onduleurs + 0,45 divers) / 7,1 ≈ 1,5\nUne petite salle climatisée : 1,5 à 2 ; un centre de données récent : 1,2 à 1,4 ; les meilleurs : < 1,15')}
<p>Le PUE ne dit rien de l'efficacité des serveurs eux-mêmes : remplacer trois vieux hôtes par un neuf fait <b>monter</b> le PUE (moins d'IT pour les mêmes auxiliaires) tout en réduisant la facture. On le complète par d'autres indicateurs de la même famille : WUE (eau), REF (part d'énergie renouvelable), ERF (énergie réutilisée), CUE (carbone).</p>`),
  say('Obligations en France et en Europe (fin 2026)', `<ul><li><b>Directive (UE) 2023/1791 sur l'efficacité énergétique, article 12</b> : les centres de données dont la puissance IT installée atteint <b>500 kW</b> publient chaque année leurs indicateurs (énergie, PUE, eau, chaleur réutilisée, renouvelables…) dans la base de données européenne, selon le règlement délégué (UE) 2024/1364. La Commission prépare en 2026 un <b>schéma commun de notation</b> des centres de données ; son adoption est à suivre.</li>
<li><b>Article 26</b> de la même directive : au-delà de 1 MW, valoriser la chaleur fatale, sauf impossibilité technique ou économique démontrée.</li>
<li><b>Dispositif éco-énergie tertiaire</b> (« décret tertiaire ») : les bâtiments tertiaires de 1 000 m² et plus réduisent leur consommation (−40 % en 2030, −50 % en 2040, −60 % en 2050 par rapport à une année de référence) et déclarent leurs consommations sur <b>OPERAT</b> chaque année avant le 30 septembre. La salle S1 est dans le bâtiment du siège : sa consommation compte dans la déclaration.</li></ul>
<p>Aurora, avec ses 7 kW, est loin du seuil européen. Ondalis, lui, y est soumis pour SDN2 : ses indicateurs publiés aident à comparer les hébergeurs.</p>`),
  quiz('Le PUE de la salle S1 passe de 1,52 à 1,61 après le retrait des trois anciens hôtes VMware, sans autre changement. Que faut-il en conclure ?',
    ['Que la salle consomme plus qu\'avant et que le retrait des serveurs a été contre-productif', 'Que les compteurs IT sont mal placés et mesurent une partie de la climatisation', 'Que la consommation a baissé, mais que froid et pertes pèsent plus face à un IT réduit'],
    2, 'Retirer de l\'IT diminue le dénominateur plus vite que le numérateur : la facture baisse, le ratio monte. C\'est la limite connue du PUE : il mesure l\'efficacité de l\'infrastructure autour de l\'IT, pas l\'utilité de l\'IT elle-même. Les compteurs n\'y sont pour rien. Pour faire baisser le PUE, il faudrait ajuster le froid (consigne, free cooling) à la nouvelle charge.'),
  say('Sécurité physique', `<p>La salle se protège en couches : périmètre du bâtiment, accès à la salle, accès aux baies.</p>
<ul><li><b>Contrôle d'accès nominatif</b> (badge, et biométrie ou code pour les zones sensibles), journalisé, revu périodiquement. Un prestataire est accompagné ou dispose d'un accès temporaire.</li>
<li><b>Vidéoprotection</b> des accès et des allées, conservation limitée (un mois au plus en règle générale en France).</li>
<li><b>Baies fermées à clé</b>, surtout en colocation ; détecteurs d'ouverture de porte remontés à la supervision.</li>
<li><b>Sas anti-retour</b> (<i>mantrap</i>) dans les grands sites.</li></ul>`),
  game('pick', 'Détection et extinction', 'Choisis la bonne réponse.', { rounds: [
    { p: 'Quel système détecte un départ de feu le plus tôt dans une salle informatique ?', o: ['Un détecteur ponctuel de fumée au plafond', 'Une détection de fumée par aspiration (DFA), qui prélève l\'air en continu', 'Un sprinkleur à déclenchement thermique'], a: 1, w: 'La DFA analyse l\'air aspiré avec une grande sensibilité : elle repère une surchauffe de câble ou d\'alimentation bien avant les flammes.' },
    { p: 'Pourquoi éteindre par gaz plutôt que par eau dans une salle serveurs ?', o: ['Parce que le gaz est moins cher à installer qu\'un réseau de sprinkleurs', 'Parce qu\'un gaz inerte ou un agent propre éteint sans endommager les équipements et sans résidu', 'Parce que la réglementation interdit toute eau dans un local technique'], a: 1, w: 'Gaz inertes (IG-541, IG-55) ou agents chimiques (FK-5-1-12, HFC-227ea) éteignent sans mouiller. Les sprinkleurs restent souvent exigés par l\'assureur ou le bâtiment, en complément.' },
    { p: 'Que faut-il vérifier pour qu\'une extinction par gaz fonctionne ?', o: ['L\'étanchéité de la salle (test d\'infiltrométrie) pour maintenir la concentration, et l\'évacuation des personnes avant décharge', 'La présence d\'un extincteur à eau pulvérisée près de chaque baie', 'Que la climatisation continue de souffler pendant la décharge'], a: 0, w: 'Le gaz doit rester à concentration suffisante plusieurs minutes : une salle qui fuit perd son agent. La décharge est précédée d\'une alarme et d\'une temporisation pour évacuer ; la ventilation est arrêtée. Les règles APSAD R7 (détection) et R13 (extinction automatique à gaz) encadrent ces installations.' },
  ] }),
  say('Les gaz d\'extinction en 2027', `<p>Le paysage change : les <b>HFC</b> (HFC-227ea) sont progressivement restreints par le règlement européen sur les gaz fluorés (UE 2024/573), et le <b>FK-5-1-12</b>, longtemps vendu sous une marque bien connue, a vu son principal fabricant arrêter la production de PFAS fin 2025, alors que l'Union européenne prépare une restriction large des PFAS. Les <b>gaz inertes</b> (azote, argon, mélanges IG-541 et IG-55) reviennent au premier plan : aucun impact climatique, mais des réserves plus volumineuses et une surpression à gérer.</p>
<p>Pour Aurora : avant de remplacer ou d'étendre une installation d'extinction, faire valider l'agent par l'installateur certifié et par l'assureur, et vérifier sa disponibilité pour les recharges futures.</p>`),
  quiz('Au moment d\'une alarme de détection précoce (préalarme DFA) dans la salle S1, que fait l\'exploitant en priorité ?',
    ['Il va lever le doute sur place, trouve la source et isole l\'équipement en cause si besoin', 'Il déclenche manuellement l\'extinction par gaz pour ne prendre aucun risque sur la salle', 'Il coupe l\'arrivée générale de la salle depuis le TGBT pour supprimer la source de chaleur'],
    0, 'La préalarme d\'une détection par aspiration arrive très en amont : c\'est le moment de <b>lever le doute</b> et d\'agir sur l\'équipement en surchauffe (arrêt, débranchement). Décharger le gaz pour une préalarme vide les réserves et impose l\'évacuation pour rien. Couper toute la salle éteint la production entière alors qu\'un seul équipement est peut-être en cause : c\'est la dernière extrémité, pas le premier réflexe.'),
  recap('Tiers : I basique, II composants redondants, III maintenable en fonctionnement, IV tolérant aux pannes ; ils se certifient.', 'PUE = total / IT sur un an ; il ne mesure pas l\'efficacité de l\'IT elle-même.', 'UE : reporting annuel des centres ≥ 500 kW (directive 2023/1791, art. 12) ; France : décret tertiaire et déclaration OPERAT.', 'Sécurité : accès nominatif journalisé, baies fermées, DFA, extinction par gaz inerte ou agent propre (APSAD R7, R13).'),
], [
  ['Que garantit un Tier III ?', 'Que tout composant ou chemin de l\'infrastructure peut être arrêté pour maintenance sans arrêter l\'IT (maintenabilité en fonctionnement).'],
  ['Différence entre Tier III et Tier IV ?', 'Le Tier IV ajoute la tolérance aux pannes : une panne unique quelconque n\'affecte pas l\'IT.'],
  ['Formule du PUE ?', 'Énergie totale de l\'installation divisée par l\'énergie des équipements IT, sur une année (ISO/IEC 30134-2).'],
  ['Quel seuil déclenche le reporting européen des centres de données ?', '500 kW de puissance IT installée (directive 2023/1791, article 12 ; règlement délégué 2024/1364).'],
  ['Qu\'impose le décret tertiaire ?', 'Une baisse des consommations des bâtiments tertiaires de 1 000 m² et plus (−40 % en 2030) et une déclaration annuelle sur OPERAT.'],
  ['Qu\'est-ce qu\'une DFA ?', 'Une détection de fumée par aspiration, qui analyse en continu l\'air prélevé et alerte très tôt.'],
  ['Quels gaz inertes servent à l\'extinction ?', 'IG-541 (azote, argon, CO₂) et IG-55 (azote, argon), sans impact climatique.'],
]),

/* ====================================================================== Chapitre 10 */
ch(10, 'Colocation et plan de capacité', 36,
  'En colocation, on loue des kilowatts, pas des mètres carrés. Et on paie ceux qu\'on n\'a pas su compter.',
  ['Lire un contrat de colocation : kW engagés, voies, cross-connects, remote hands', 'Construire un plan de capacité énergie, froid, espace et ports', 'Préparer une intervention à distance chez un hébergeur'], [
  say('Ce qu\'on achète chez un hébergeur', `<div class="idgrid"><div><b>Espace</b><span>Une baie, une demi-baie, une cage grillagée. Les baies d'Ondalis sont fournies, les nôtres doivent être agréées.</span></div><div><b>Puissance engagée</b><span>En kW par baie, souvent avec deux arrivées A et B. C'est elle qui structure le prix : le froid et la redondance sont dimensionnés dessus. Un dépassement est facturé, voire refusé.</span></div><div><b>Cross-connects</b><span>Une interconnexion physique (fibre le plus souvent) posée par l'hébergeur entre ta cage et celle d'un opérateur ou d'un partenaire, en salle de rencontre (MMR). Facturée à l'unité, au mois.</span></div><div><b>Remote hands</b><span>Des techniciens de l'hébergeur qui agissent à ta demande : redémarrer, remplacer un disque, brasser, monter un serveur. Au ticket, avec des délais contractuels.</span></div></div>`),
  say('Lire les kW engagés', `<p>Le contrat de la cage C12 dit : <b>deux arrivées monophasées 16 A par baie (A et B), 3 kW engagés par baie</b>. Plusieurs limites se superposent :</p>
${cfg('Limite électrique d\'une arrivée : 230 V × 16 A × 80 % = 2 944 W\nEn 2N, une arrivée doit porter seule toute la baie → la baie ≤ 2 944 W alloués\nLimite contractuelle : 3 000 W engagés par baie\n→ limite opérationnelle : <span class="ok">2,94 kW alloués</span> par baie, la plus basse des deux')}
<p>Les hébergeurs facturent parfois l'énergie consommée en plus de l'engagement, ou au forfait : lis aussi la clause de <b>dépassement</b> (au-delà de l'engagement mesuré sur la moyenne du mois, ou sur un pic) et la clause de <b>revue</b> (passage à 5 kW, délais, coût).</p>`),
  quiz('La baie C12-01 a déjà 2,04 kW alloués. Tu dois y ajouter deux serveurs de 900 W alloués chacun. Que fais-tu ?',
    ['Tu ajoutes les deux : 3,84 kW reste proche des 3 kW engagés, le dépassement sera marginal', 'Un seul dans C12-01 (2,94 kW), l\'autre dans C12-02, ce qui sépare aussi les nœuds', 'Tu demandes à Ondalis de passer les arrivées de C12-01 en 32 A, sans changer le contrat'],
    1, '2,04 + 0,9 = 2,94 kW : un seul serveur tient sous les deux limites (2 944 W par arrivée, 3 kW au contrat). Le second va en C12-02, ce qui a l\'avantage de ne pas mettre les deux nœuds d\'un même cluster dans la même baie. Un dépassement de 28 % n\'est pas « marginal » : il est facturé, et en 2N une arrivée seule ne le porterait pas. Changer l\'arrivée est un avenant au contrat, pas une demande informelle.'),
  explore(7, 'Le plan de capacité', 'Avant de répondre à Ondalis, regarde ce qu\'il reste dans chaque baie.', 'Ouvre le plan de capacité du module Énergie et froid.', L => L.ui.route === 'plugins/energie/capacite'),
  say('Le plan de capacité', `<p>Un plan de capacité suit les quatre ressources et repère <b>la première qui s'épuise</b> :</p>
<ol class="must"><li><b>Énergie</b> : par voie, en puissance allouée (budget), avec la règle des 80 % et la contrainte 2N ; au niveau des onduleurs, la salle entière sur un seul onduleur à 80 %.</li>
<li><b>Froid</b> : chaleur produite contre capacité en N+1, aux conditions extrêmes (été).</li>
<li><b>Espace</b> : U libres, mais surtout le plus grand bloc contigu, le poids et la profondeur.</li>
<li><b>Connectique</b> : ports hors bande libres, fibres disponibles dans les tiroirs, prises libres sur chaque phase.</li></ol>
<p>À S1, ajouter pve04 a consommé presque toute la marge N+1 du froid : la prochaine machine imposera une troisième unité de climatisation ou un retrait. C'est ce genre de constat qui doit arriver <b>avant</b> la commande.</p>`),
  game('diff', 'Relire une demande remote hands', 'Repère la ligne fausse dans chaque demande envoyée à l\'hébergeur.', { heads: ['Champ', 'Demande rédigée', 'Ce que dit la DCIM'], rounds: [
    { p: 'Montage de pve-dr01', f: [['Baie', 'C12-01', 'C12-01'], ['Position', 'U26 (2U, face avant)', 'U26 (2U, face avant)'], ['PSU1', 'pdu-c12-01-a prise 10', 'pdu-c12-01-a prise 10'], ['PSU2', 'pdu-c12-01-a prise 11', 'pdu-c12-01-b prise 10']], a: 3, w: 'Les deux alimentations sur le même PDU : la voie B ne servirait à rien. Le technicien suivra la demande à la lettre.' },
    { p: 'Brassage du cross-connect', f: [['CID', 'OND-XC-55821', 'OND-XC-55821'], ['Tiroir', 'pp-c12-01', 'pp-c12-01'], ['Port', 'FP2', 'FP1'], ['Jarretière', 'LC/LC OS2 2 m', 'LC/LC OS2 2 m']], a: 2, w: 'Un port faux, et l\'opérateur ne voit jamais la lumière. La demande doit reprendre exactement la DCIM.' },
  ] }),
  say('Préparer une intervention à distance', `<p>Une bonne demande de <i>remote hands</i> se suffit à elle-même :</p>
<ul><li>l'objet exact (baie, U, face, nom, numéro de série) et l'action attendue ;</li><li>les cordons : quel port sur quel PDU et quelle prise, des deux côtés ;</li><li>les étiquettes à poser ;</li><li>un contact joignable et un créneau ;</li><li>la référence du ticket, reportée dans le <b>journal</b> de l'équipement dans la DCIM.</li></ul>
<p>Pour aider le technicien à trouver la machine, allume son voyant d'identification à distance : <code>ipmitool … chassis identify 300</code> ou Redfish <code>LocationIndicatorActive: true</code>.</p>`),
  quiz('Quel est l\'intérêt de réserver dès maintenant 4 U dans la baie C12-02 pour une extension prévue dans huit mois ?',
    ['Bloquer ces U dans la DCIM pour qu\'aucun autre projet ne les prenne, et les compter au plan', 'Obtenir d\'Ondalis une remise sur l\'énergie, l\'espace réservé mais vide n\'étant pas facturé', 'Exclure ces U du calcul de puissance allouée, pour libérer des kW sur l\'engagement'],
    0, 'La réservation de baie est un objet de la DCIM : elle signale que ces U sont promis et les retire de l\'espace disponible dans les calculs. Elle n\'a aucun effet contractuel chez l\'hébergeur (l\'énergie se paie sur l\'engagement), et elle ne libère aucun kilowatt : elle porte sur des U, pas sur la puissance allouée aux équipements.'),
  mission(7, 'Déploie le site de secours dans la cage C12 sans sortir des kilowatts engagés, et prépare l\'intervention d\'Ondalis.'),
  recap('Colocation : espace, kW engagés (A+B), cross-connects, remote hands.', 'Limite opérationnelle = la plus basse entre arrivée seule à 80 % et engagement contractuel.', 'Plan de capacité : énergie, froid, espace, connectique ; repérer la première ressource épuisée.', 'Demande remote hands autosuffisante, voyant d\'identification, référence dans le journal DCIM.'),
], [
  ['Qu\'est-ce qu\'un cross-connect ?', 'Une interconnexion physique posée par l\'hébergeur entre ta cage et celle d\'un opérateur ou partenaire, souvent en salle de rencontre (MMR).'],
  ['Que sont les remote hands ?', 'Les interventions physiques réalisées par les techniciens de l\'hébergeur à la demande du client, au ticket.'],
  ['Limite d\'une baie avec deux arrivées 16 A mono et 3 kW engagés ?', 'La plus basse entre 230 × 16 × 0,8 = 2 944 W (une arrivée seule en 2N) et 3 000 W : environ 2,94 kW alloués.'],
  ['Quelles ressources suit un plan de capacité ?', 'Énergie (par voie), froid (N+1 en conditions extrêmes), espace (U, bloc contigu, poids) et connectique (ports, fibres, prises).'],
  ['À quoi sert une réservation de baie dans la DCIM ?', 'À bloquer des U pour un projet futur et à les retirer de l\'espace disponible dans les calculs.'],
  ['Comment aider un technicien à trouver un serveur en salle ?', 'En allumant son voyant d\'identification à distance (ipmitool chassis identify ou Redfish LocationIndicatorActive).'],
]),

/* ====================================================================== Finale */
ch(11, 'La nuit de l\'essai groupe', 45,
  'Dix secondes sur batteries, trente minutes sur groupe. Tout ce que tu as fait dans ce cours se joue là.',
  ['Préparer un essai de bascule sur groupe électrogène', 'Prouver la tenue de la salle par simulation avant l\'essai réel', 'Conduire l\'essai et en consigner le compte rendu'], [
  say('Pourquoi tester en charge', `<p>Un groupe électrogène qui démarre tous les mois à vide prouve que le moteur tourne. Il ne prouve ni que l'inverseur bascule, ni que les onduleurs tiennent les secondes de transfert, ni que les climatiseurs repartent, ni que le groupe accepte l'appel de charge. Seul l'<b>essai en charge réelle</b> le prouve, et c'est pour cela qu'on le redoute.</p>
<p>La méthode d'Aurora tient en quatre temps : <b>vérifier</b> (onduleurs en ligne, redondance réelle, obturateurs, réservoir), <b>simuler</b> (perte de chaque voie dans la DCIM), <b>essayer</b> (avec un plan de retour arrière et quelqu'un en salle), <b>consigner</b> (journal du site, écarts constatés, actions).</p>`),
  say('Ce qui fait échouer un essai', `<ul><li>Un onduleur resté en <b>by-pass</b> après une maintenance : pendant la coupure, sa voie tombe instantanément.</li>
<li>Un équipement qui ne vit que sur cette voie : un cordon débranché pendant une intervention, jamais remis.</li>
<li>Des climatiseurs non secourus par les onduleurs, qui redémarrent avec une temporisation de plusieurs minutes : la salle chauffe, et les baies mal obturées dépassent les seuils.</li>
<li>Un groupe qui refuse la charge (réservoir, filtre, préchauffage, batterie de démarrage).</li></ul>
<div class="tip">Le jour de l'essai, quelqu'un est en salle, un autre sur la console : ni l'un ni l'autre ne découvre la procédure ce jour-là.</div>`),
  quiz('À 7 h 20, upsc ups-b affiche « ups.status: OL BYPASS ». L\'essai commence à 7 h 30. Que fais-tu ?',
    ['Tu sors ups-b du by-pass (bypass.stop), tu vérifies OL, puis ce qui ne vit que sur B', 'Tu lances l\'essai : le by-pass reste alimenté par le réseau, la voie B ne risque donc rien', 'Tu mets aussi ups-a en by-pass pour que les deux voies réagissent de la même façon à l\'essai'],
    0, 'En by-pass, l\'onduleur ne protège plus : à l\'ouverture de l\'arrivée, la voie B s\'éteint pendant les secondes du transfert. Tout ce qui ne vit que sur B tombe. Il faut donc remettre ups-b en double conversion <b>et</b> vérifier les équipements à une seule voie. Mettre ups-a en by-pass ferait tomber les deux voies : c\'est la panne totale garantie.'),
  explore(8, 'Simuler avant d\'essayer', 'Avant de toucher à quoi que ce soit, demande à la DCIM ce que donnerait la perte de la voie B ce matin.', 'Lance la simulation « Perte de la voie B » dans le module Énergie et froid.', L => (L.ev || []).some(e => e.k === 'whatif' && e.key === 'voie-b')),
  say('Le compte rendu', `<p>Un essai sans trace n'a pas eu lieu. Le compte rendu, dans le journal du site, dit : la date et l'heure, les conditions (charge, température extérieure), le déroulé (coupure, démarrage du groupe, transfert, redémarrage des climatiseurs, retour), les écarts (équipement éteint, alarme, pic de température) et les actions décidées avec un responsable et une date.</p>
<p>C'est aussi ce document que demandera l'assureur, l'auditeur ou le client qui s'interroge sur ta capacité à tenir une coupure.</p>`),
  mission(8, 'Samedi 7 h 20 : trois doutes, dix minutes, un essai qui ne doit rien éteindre. Toute la chaîne entre tes mains.'),
  recap('Tester en charge réelle : seul moyen de prouver groupe, inverseur, onduleurs et froid ensemble.', 'Avant : onduleurs en ligne, double voie partout, obturateurs, réservoir ; simuler la perte de chaque voie.', 'Pendant : quelqu\'un en salle, quelqu\'un à la console, un plan de retour.', 'Après : compte rendu dans le journal du site, écarts et actions datées.'),
], [
  ['Pourquoi tester un groupe électrogène en charge ?', 'Parce que seul un essai réel prouve ensemble le démarrage, le transfert de l\'inverseur, la tenue des onduleurs et le redémarrage du froid.'],
  ['Quel est le risque d\'un onduleur en by-pass pendant un essai ?', 'Sa voie n\'est plus protégée : elle s\'éteint pendant les secondes du transfert sur groupe.'],
  ['Pourquoi la température monte-t-elle pendant un essai groupe ?', 'Les climatiseurs ne sont pas secourus par les onduleurs et redémarrent après une temporisation de plusieurs minutes.'],
  ['Que contient le compte rendu d\'un essai ?', 'Date, conditions, déroulé, écarts constatés et actions décidées avec responsable et échéance.'],
  ['Quelle commande NUT sort un onduleur du by-pass ?', 'upscmd -u <utilisateur> -p <mot de passe> <ups> bypass.stop'],
]),
];
})(typeof window !== 'undefined' ? window : globalThis);

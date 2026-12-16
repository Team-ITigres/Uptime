/* Uptime · Continuité d'activité — récit, chapitres, quiz et cartes de révision. */
(function (G) {
'use strict';
const say = (t, b) => ({ k: 'say', t, b });
const quiz = (q, o, a, e, intuition) => Object.assign({ k: 'quiz', q, o, a, e }, intuition ? { try: true } : {});
const game = (g, t, b, opts = {}) => ({ k: 'game', g, t, b, opts });
const explore = (n, t, b, goal, c) => ({ k: 'explore', lab: 'bcp-' + n, console: 'bcm', t, b, goal: { t: goal, c } });
const mission = (n, b) => ({ k: 'mission', lab: 'bcp-' + n, t: G.LABS[n - 1].title, b });
const recap = (...pts) => ({ k: 'recap', pts });
const ch = (n, title, mins, pitch, learn, scenes, cards) => ({ id: 'c' + n, name: n === 0 ? 'Prologue' : n === 11 ? 'Finale' : 'Chapitre ' + n, title, mins, pitch, learn, scenes, cards });
const cfg = s => `<pre class="cfgx">${s}</pre>`;

const AWARDS = [
  ['bia', 'Le coût du silence', 'Faire valider une analyse d’impact cohérente par les métiers.'],
  ['budget', 'Juste assez', 'Faire approuver des stratégies qui tiennent les objectifs dans l’enveloppe.'],
  ['replica', 'Réplique vivante', 'Reconstruire la réplique PostgreSQL avec un slot borné.'],
  ['vrrp', 'Un seul maître', 'Remettre d’aplomb la VIP keepalived et éprouver sa bascule.'],
  ['plan', 'Lisible à 3 heures', 'Publier un PCA complet, approuvé et disponible hors ligne.'],
  ['ttl', 'Préavis de 24 heures', 'Abaisser les TTL et chronométrer une restauration.'],
  ['switch', 'Zéro vente perdue', 'Réussir une bascule réelle planifiée et réintégrer l’ancien primaire.'],
  ['crisis', 'Samedi tenu', 'Conduire la crise de la perte du siège, du premier appel à la fin de crise.'],
];
G.COURSE = {
  termBanner: 'Continuité d’activité · infrastructure de reprise d’Aurora (siège et site de secours Ondalis)',
  ach: AWARDS.map(([k, t, d]) => ['bcp-' + k, t, d]),
  missionAch: Object.fromEntries(AWARDS.map(([k], i) => ['bcp-' + (i + 1), 'bcp-' + k])),
};

G.CHAPTERS = [
/* ====================================================================== Prologue */
ch(0, 'Le samedi qui n’a pas eu lieu', 9,
  'Un samedi de mars, trois heures sans siège ont suffi à retarder l’ouverture du stade. Karim veut que cela ne se reproduise pas.',
  ['Distinguer PCA, PRA et gestion de crise', 'Situer la continuité d’activité dans la gouvernance d’Aurora', 'Repérer les grandes étapes du parcours, de l’analyse d’impact à l’exercice'], [
  say('Mardi, 8 h 40', `<p>Karim pose sur ton bureau un classeur gris intitulé « PCA 2023 ». La couverture est propre ; l’intérieur l’est beaucoup moins. Des numéros de téléphone barrés, un schéma réseau qui montre encore l’ancien pare-feu, une liste de serveurs dont la moitié n’existe plus.</p>
<p>« Tu te souviens du 14 mars ? » Tout le monde s’en souvient. Une coupure d’électricité de trois heures au siège, un samedi de match. La billetterie en ligne est tombée. Les lecteurs du stade n’ont plus reçu la liste des billets vendus le matin même. Sofiane a ouvert les portes avec quarante minutes de retard, sous l’œil de la préfecture. Le soir, Thomas a recompté : près de 60 000 € de ventes envolées.</p>
<p>« Je ne veux plus d’un classeur. Je veux savoir ce qu’on fait, qui le fait, en combien de temps, et je veux l’avoir vu marcher. » Ce cours, c’est cette demande.</p>`),
  quiz('Le siège est inaccessible depuis vingt minutes un jour de match. Quelle question doit-on se poser en premier ?',
    ['Quels processus doivent reprendre, dans quel délai, et qui décide d’activer le plan ?', 'Quelle est la date de la dernière sauvegarde réussie de chaque serveur du siège ?', 'Peut-on redémarrer à distance les serveurs du siège pour voir s’ils reviennent ?'],
    0, 'La continuité commence par le métier : ce qui doit reprendre, à quel rythme, et une décision explicite. La date de la sauvegarde compte, mais elle répond à « avec quoi repartir », pas à « quoi faire d’abord ». Redémarrer à l’aveugle un site sinistré peut aggraver les dégâts, et ne remplace pas une décision.', true),
  say('Trois mots qu’on confond', `<p>Dans les réunions, on entend « le PRA » pour tout. Fixons le vocabulaire, celui de l’ISO 22301 et du guide du SGDSN.</p>
<div class="idgrid"><div><b>PCA</b><span>Plan de continuité d’activité : comment l’entreprise continue de rendre ses services essentiels pendant une perturbation. Organisation, modes dégradés, communication, retour à la normale.</span></div><div><b>PRA</b><span>Plan de reprise d’activité (informatique) : comment les systèmes reviennent. Bascule, restauration, retour. C’est un chapitre technique du PCA.</span></div><div><b>Gestion de crise</b><span>La structure qui décide quand les plans ne suffisent plus : cellule, main courante, porte-parole. Elle active le PCA et arbitre.</span></div><div><b>SMCA</b><span>Système de management de la continuité d’activité : le cycle qui fait vivre le tout (analyse, stratégie, plans, exercices, revue, amélioration).</span></div></div>
<div class="tip">Un PRA sans PCA rallume des serveurs dont personne ne sait s’ils servent encore à quelque chose. Un PCA sans PRA promet des délais que personne ne sait tenir.</div>`),
  game('sort', 'Ranger les actions', 'Chaque action relève-t-elle du PCA (métier et organisation), du PRA (technique) ou de la gestion de crise ?', {
    cats: ['PCA (métier)', 'PRA (technique)', 'Gestion de crise'],
    items: [
      ['Ouvrir la vente au guichet avec des terminaux de paiement autonomes', 0, 'Mode dégradé métier : il rend le service sans l’informatique habituelle.'],
      ['Promouvoir la réplique PostgreSQL du site de secours', 1, 'Action technique de reprise : c’est le cœur du PRA.'],
      ['Décider d’activer le plan et en informer la direction', 2, 'Décision : elle appartient à la cellule de crise, sur un critère écrit.'],
      ['Basculer l’adresse DNS de la billetterie', 1, 'Opération technique décrite dans l’annexe du PRA.'],
      ['Désigner le seul porte-parole autorisé à parler à la presse', 2, 'Organisation de crise : une seule voix vers l’extérieur.'],
      ['Charger la liste blanche des billets dans les lecteurs autonomes du stade', 0, 'Procédure métier de continuité du contrôle d’accès.'],
    ] }),
  say('Le chemin', `<p>Le cours suit l’ordre dans lequel on construit réellement un dispositif, et dans lequel l’ISO 22301 l’exige (§ 8.2 à 8.6) :</p>
<ol class="must"><li><b>Analyse d’impact</b> (BIA) : ce que l’entreprise ne peut pas perdre, et en combien de temps.</li><li><b>Stratégies</b> : comment tenir ces délais, à quel prix.</li><li><b>Technique</b> : la réplication, l’adresse virtuelle, le DNS, la restauration, joués pour de vrai au terminal.</li><li><b>Plans</b> : PCA, PRA, fiches réflexes, cellule, communication.</li><li><b>Exercices</b> : la preuve, et ce qu’on en apprend.</li><li><b>Maintien</b> : revue de direction, audit, amélioration.</li></ol>
<p>L’outil de continuité d’Aurora, <i>Continuité</i>, est ouvert dans le navigateur du laboratoire. Les serveurs du siège et du site de secours d’Ondalis, à Saint-Denis, sont accessibles au terminal.</p>`),
  explore(1, 'Lire la politique', 'La politique de continuité fixe les règles que la console applique : seuil d’inacceptabilité, lien entre DMIA et RTO, budget. Va la lire.', 'Ouvre Pilotage › Politique de continuité.', L => L.ui.route === 'policy'),
  say('Ce que Karim attend', `<p>Pas un document de plus. Des <b>décisions</b> traçables (qui a validé quel délai, quel budget), des <b>plans lisibles</b> par quelqu’un qui n’a pas dormi, et des <b>mesures</b> : un RTO chronométré, un RPO compté en ventes perdues.</p><p>Et une phrase qu’il répète souvent : « Un plan qui n’a jamais été exercé est une hypothèse. »</p>`),
  recap('Le PCA protège les activités ; le PRA ramène les systèmes ; la gestion de crise décide.', 'On construit dans l’ordre : impact, stratégie, plans, exercices, maintien.', 'La politique de continuité fixe les règles de décision : seuils, délais, budget.'),
], [
  ['Que couvre un PCA ?', 'La continuité des activités essentielles pendant une perturbation : organisation, modes dégradés, communication, retour à la normale. Le PRA informatique en est un chapitre.'],
  ['Que couvre un PRA ?', 'Le retour des systèmes d’information : bascule vers le secours, restauration, vérification, retour au site nominal.'],
  ['Qu’est-ce qu’un SMCA ?', 'Un système de management de la continuité d’activité (ISO 22301) : analyse, stratégie, plans, exercices, revue et amélioration en cycle continu.'],
  ['Qui active un PCA ?', 'Le décideur désigné (à Aurora, la directrice générale ou sa suppléante), sur un critère d’activation écrit dans une fiche réflexe.'],
  ['Pourquoi exercer un plan ?', 'Parce qu’un plan jamais exercé est une hypothèse : l’exercice mesure les délais réels et révèle les écarts.'],
]),
/* ====================================================================== Chapitre 1 */
ch(1, 'Ce que l’entreprise ne peut pas perdre', 32,
  'L’analyse d’impact transforme « tout est critique » en une liste ordonnée, chiffrée et signée.',
  ['Raisonner en processus métier plutôt qu’en serveurs', 'Construire une grille d’impact dans le temps', 'Déduire la DMIA et la criticité d’un processus', 'Conduire un entretien de BIA utile'], [
  say('Des processus, pas des serveurs', `<p>La première tentation est de lister les serveurs et de demander « lequel est critique ? ». Mauvaise question : un serveur n’a pas d’impact, une <b>activité interrompue</b> en a. L’analyse d’impact sur l’activité (BIA, ISO 22301 § 8.2.2, détaillée par l’ISO/TS 22317) part donc des <b>processus métier</b> : vendre des billets, contrôler l’accès au stade, encaisser en boutique, payer les salaires, régler les fournisseurs, communiquer.</p>
<p>Les applications, les sites et les fournisseurs viennent ensuite, comme <b>dépendances</b> de ces processus. C’est ce renversement qui permet de découvrir, par exemple, que le contrôle d’accès du stade dépend de la billetterie du siège.</p>`),
  say('L’impact se mesure dans le temps', `<p>Un arrêt d’une heure n’a pas le même effet qu’un arrêt d’une semaine. La grille d’impact croise des <b>critères</b> et des <b>horizons</b> :</p>
<div class="duo"><div><h4>Critères</h4><p>Financier, image et clients, juridique et contractuel, opérationnel et sécurité des personnes.</p></div><div><h4>Horizons</h4><p>1 h, 4 h, 24 h, 72 h, 1 semaine. Assez fins là où tout se joue, plus larges ensuite.</p></div></div>
<p>Chaque case reçoit un niveau de 0 (négligeable) à 4 (critique). La politique d’Aurora fixe le <b>seuil d’inacceptabilité à 3, « Grave »</b>. Un impact ne <b>diminue jamais</b> avec la durée : une grille qui redescend trahit une erreur de saisie ou un entretien mal compris.</p>`),
  quiz('Dans la grille de la billetterie, le critère financier passe de 2 à 3 entre 1 h et 4 h, et aucun autre critère n’atteint 3 avant. Quelle est la DMIA ?',
    ['1 h : c’est le premier horizon où un impact est mesurable', '24 h : c’est l’horizon où plusieurs critères atteignent 3', '4 h : premier horizon où un critère atteint le seuil'],
    2, 'La DMIA est le premier horizon où <b>un seul</b> critère atteint le seuil d’inacceptabilité : 4 h. « Mesurable » ne suffit pas (niveau 2 à 1 h, c’est rattrapable). Attendre que plusieurs critères soient graves reviendrait à tolérer un dommage déjà inacceptable.'),
  game('bcImpact', 'Lire quatre grilles', 'Pour chaque processus, désigne l’horizon qui fixe la DMIA.'),
  say('DMIA, MTPD, RTO, MBCO', `<p>Quatre notions qui se ressemblent et ne se confondent pas.</p>
<div class="idgrid"><div><b>DMIA</b><span>Durée maximale d’interruption admissible, déclarée par le métier : au-delà, le dommage est inacceptable. C’est la <i>MTPD</i> (maximum tolerable period of disruption) de l’ISO 22301.</span></div><div><b>RTO</b><span>Recovery Time Objective : le délai de reprise que l’on s’engage à tenir. Forcément plus court que la DMIA. À Aurora : au plus la moitié, l’autre moitié couvre la détection, la qualification et la décision.</span></div><div><b>MBCO</b><span>Minimum Business Continuity Objective : le niveau de service minimal acceptable en mode dégradé (ex. 60 % du débit des portes du stade).</span></div><div><b>Criticité</b><span>Classe déduite de la DMIA : C1 ≤ 4 h, C2 ≤ 24 h, C3 ≤ 72 h, C4 au-delà.</span></div></div>
<div class="tip">En France, on lit souvent « DMIA » pour désigner le RTO. Le cours garde la distinction de l’ISO : le métier fixe la limite, l’informatique s’engage en deçà.</div>`),
  quiz('La DMIA du contrôle d’accès est d’1 h. Quel RTO la politique d’Aurora autorise-t-elle au maximum ?',
    ['1 h, puisque c’est la limite déclarée par le métier', '30 min, soit la moitié de la DMIA fixée par la politique', '15 min, pour garder une marge de sécurité confortable'],
    1, 'La politique fixe le RTO à <b>au plus la moitié</b> de la DMIA : 30 min. Prendre la DMIA elle-même ne laisse aucun temps pour détecter et décider : le dommage serait atteint au moment de la reprise. 15 min n’est pas interdit, mais ce n’est pas le maximum autorisé, et chaque minute gagnée se paie.'),
  explore(1, 'Écouter Thomas', 'La grille de la billetterie est vide. Tout part de l’entretien avec son responsable.', 'Ouvre l’onglet Entretien de la fiche « Vente de billets en ligne ».', L => L.ui.route === 'process/billet/interview'),
  say('Mener un entretien de BIA', `<p>Un bon entretien ne demande pas « c’est critique ? » (la réponse est toujours oui). Il fait raconter des <b>scénarios datés</b> et cherche des <b>chiffres</b> :</p>
<ol class="must"><li>« Un samedi de match, si la vente s’arrête à 10 h, que se passe-t-il à 11 h ? à 14 h ? le lendemain ? »</li><li>« Combien vendez-vous entre 10 h et le coup d’envoi ? Que rattrapez-vous ensuite ? »</li><li>« Quelles obligations avez-vous envers les clients, la préfecture, les salariés ? »</li><li>« Combien de minutes de ventes pouvez-vous reconstituer sans risque ? » (c’est la <b>PDMA</b>)</li><li>« De quoi avez-vous besoin pour travailler en mode dégradé : qui, où, avec quoi ? »</li></ol>
<p>Le compte rendu est relu et <b>signé</b> par le responsable : c’est sa BIA, pas celle de la DSI.</p>`),
  recap('La BIA part des processus métier ; les applications et fournisseurs sont des dépendances.', 'La DMIA est le premier horizon où un critère atteint le seuil « Grave ».', 'Le RTO s’engage sous la DMIA ; à Aurora, au plus la moitié.', 'Le responsable du processus valide sa BIA.'),
], [
  ['Qu’est-ce que la BIA ?', 'L’analyse d’impact sur l’activité (ISO 22301 § 8.2.2) : impacts d’une interruption dans le temps, délais de reprise, dépendances et ressources nécessaires.'],
  ['Comment se lit la DMIA dans une grille d’impact ?', 'C’est le premier horizon de temps où au moins un critère atteint le seuil d’inacceptabilité (niveau 3 à Aurora).'],
  ['DMIA et RTO : lequel est le plus court ?', 'Le RTO. La DMIA est la limite tolérée par le métier ; le RTO est l’engagement de reprise, pris en deçà.'],
  ['Que désigne la MBCO ?', 'Le niveau minimal de service acceptable pendant la perturbation, par exemple 60 % du débit des portes du stade.'],
  ['Pourquoi un impact ne peut-il pas baisser avec la durée ?', 'Parce que les dommages s’accumulent : une grille qui redescend signale une erreur de saisie ou d’entretien.'],
  ['Qui valide la BIA d’un processus ?', 'Son responsable métier, après relecture du compte rendu d’entretien.'],
]),
/* ====================================================================== Chapitre 2 */
ch(2, 'RTO, RPO et dépendances', 38,
  'Un délai de reprise n’est vrai que si toute la chaîne de dépendances le tient. Il est temps de remettre la BIA d’aplomb.',
  ['Fixer un RPO à partir de la PDMA', 'Chaîner les délais de reprise des dépendances', 'Repérer les fournisseurs critiques et les points de défaillance uniques', 'Classer les processus par criticité'], [
  say('Le temps et les données', `<p>Le <b>RTO</b> dit <i>quand</i> le service revient. Le <b>RPO</b> (Recovery Point Objective) dit <i>quel état</i> des données il retrouve : la quantité maximale de données que l’on accepte de perdre, exprimée en temps. Un RPO de 15 min signifie : après la reprise, il peut manquer au plus les quinze dernières minutes d’écritures.</p>
<p>Le RPO découle de la <b>PDMA</b> (perte de données maximale admissible) déclarée par le métier. Pour la billetterie, Thomas l’a dit : le prestataire de paiement garde les transactions, on peut ressaisir quinze minutes de ventes ; au-delà, on risque de revendre des sièges déjà payés.</p>
<div class="duo"><div><h4>Ce qui fixe le RTO</h4><p>La DMIA, la vitesse de décision, la stratégie de secours, la qualité du runbook.</p></div><div><h4>Ce qui fixe le RPO</h4><p>La PDMA, la technique de protection : sauvegarde nocturne (24 h), réplication asynchrone (secondes), synchrone (zéro).</p></div></div>`),
  quiz('La billetterie doit reprendre en 2 h. La base est répliquée au secours en 20 min, l’application démarre en 30 min, mais le nom billetterie.aurora-sport.fr a un TTL DNS de 24 h. Combien de temps certains clients risquent-ils de ne pas voir le service ?',
    ['Environ 30 min, le temps de l’étape technique la plus longue', 'Jusqu’à 24 h, tant que leur résolveur garde l’ancienne adresse', 'Exactement 2 h, puisque c’est l’objectif fixé dans la BIA'],
    1, 'Un résolveur qui a mis l’ancienne adresse en cache la garde pendant tout le TTL : jusqu’à 24 h. Le délai réel est celui de la dépendance la plus lente, et le DNS en est une. L’objectif écrit ne change rien à la physique des caches.', true),
  say('La chaîne de dépendances', `<p>Un processus ne reprend jamais avant ce dont il dépend. Son RTO réel est au moins celui de sa <b>dépendance la plus lente</b> parmi celles qui reprennent en parallèle, et la <b>somme</b> des étapes qui s’enchaînent.</p>
<p>Trois familles de dépendances à déclarer dans chaque fiche :</p>
<ol class="must"><li><b>Applications et infrastructures</b> : la base BIL, le DNS public, les liens inter-sites.</li><li><b>Fournisseurs</b> : le prestataire de paiement (PSP), Ondalis qui héberge le secours, l’éditeur de la paie. L’ISO/TS 22318 traite spécifiquement cette chaîne d’approvisionnement.</li><li><b>Autres processus</b> : le contrôle d’accès du stade dépend de la billetterie.</li></ol>
<p>Une dépendance oubliée est un <b>point de défaillance unique</b> que personne n’a testé.</p>`),
  game('bcChain', 'Le maillon le plus lent', 'Quatre situations réelles d’Aurora : quel est le délai qui compte ?'),
  say('Classer et faire signer', `<p>La criticité se <b>déduit</b> de la DMIA ; elle ne se négocie pas. Elle sert à prioriser : en cas de sinistre, les processus C1 reprennent d’abord, les C4 attendent.</p>
<p>La console d’Aurora refuse la validation d’une BIA tant qu’un contrôle est rouge : grille incomplète ou incohérente, RTO au-delà de la moitié de la DMIA, RPO au-delà de la PDMA, criticité incohérente, dépendance manquante. Ce n’est pas de la bureaucratie : chaque règle a été écrite après un incident.</p>
<div class="tip">Attention à la saisonnalité : la paie n’a une DMIA de 72 h que pendant la fenêtre du 20 au 27. Une BIA sérieuse note les pics (jours de match, fin de mois) et retient le cas le plus exigeant.</div>`),
  quiz('Le contrôle d’accès (DMIA 1 h) dépend de la billetterie, dont le meilleur RTO atteignable est de 2 h. Que conclure ?',
    ['Abaisser la DMIA du contrôle d’accès pour l’aligner sur 2 h', 'Faire passer la billetterie en site chaud, seule solution possible', 'Prévoir un mode dégradé indépendant de la billetterie'],
    2, 'La dépendance est plus lente que la cible : il faut que le stade puisse fonctionner <b>sans</b> la billetterie pendant la reprise (lecteurs autonomes, liste blanche exportée). Une DMIA ne s’abaisse pas par décret : elle découle des impacts. Le site chaud tiendrait le délai, mais à un coût que le chapitre suivant va chiffrer.'),
  game('match', 'Le bon mot', 'Associe chaque notion à sa définition.', { pairs: [['RTO', 'Délai de reprise que l’on s’engage à tenir'], ['RPO', 'Perte de données maximale, exprimée en temps'], ['DMIA', 'Limite au-delà de laquelle l’arrêt devient inacceptable'], ['PDMA', 'Perte de données tolérée, déclarée par le métier'], ['MBCO', 'Niveau minimal de service en mode dégradé']] }),
  mission(1, 'Complète la BIA de la billetterie depuis l’entretien de Thomas, corrige les objectifs incohérents du classeur 2023 et fais valider par les responsables.'),
  recap('Le RPO découle de la PDMA déclarée par le métier.', 'Le délai réel d’un processus est celui de sa dépendance la plus lente.', 'La criticité se déduit de la DMIA et ordonne la reprise.', 'Une dépendance plus lente que la cible impose un mode dégradé.'),
], [
  ['Que mesure le RPO ?', 'La quantité maximale de données qu’on accepte de perdre, exprimée en temps (ex. 15 min de ventes).'],
  ['D’où vient le RPO ?', 'De la PDMA, la perte de données maximale admissible déclarée par le responsable du processus.'],
  ['Comment se combine le délai de dépendances parallèles ?', 'On retient la plus lente ; on n’additionne que les étapes qui s’enchaînent.'],
  ['Pourquoi le TTL DNS fait-il partie du RTO ?', 'Parce que les résolveurs gardent l’ancienne adresse pendant tout le TTL : les clients ne voient le secours qu’après expiration.'],
  ['Quelle norme traite la continuité des fournisseurs ?', 'L’ISO/TS 22318, pour la chaîne d’approvisionnement.'],
  ['Quelles sont les classes de criticité d’Aurora ?', 'C1 : DMIA ≤ 4 h ; C2 : ≤ 24 h ; C3 : ≤ 72 h ; C4 : au-delà.'],
]),
/* ====================================================================== Chapitre 3 */
ch(3, 'Choisir une stratégie, et la payer', 36,
  'Site chaud, tiède, froid, cloud, mode dégradé, fournisseur : chaque option a un délai, une perte et un prix. Le comité tranche.',
  ['Comparer les options de secours sur le RTO, le RPO et le coût', 'Définir un mode dégradé avec une capacité minimale chiffrée', 'Exiger des preuves des fournisseurs critiques', 'Présenter un arbitrage au comité de pilotage'], [
  say('Chaud, tiède, froid', `<p>Les sites de secours se décrivent par ce qui est <b>déjà prêt</b> au moment du sinistre :</p>
<div class="idgrid"><div><b>Chaud</b><span>Infrastructure complète, active, données synchrones, bascule automatisée. Minutes. Le coût d’une seconde production permanente.</span></div><div><b>Tiède</b><span>Serveurs installés, données répliquées en continu, applications arrêtées. On démarre et on vérifie : une à quelques heures.</span></div><div><b>Froid</b><span>Une salle équipée (énergie, réseau) sans serveurs dédiés. On livre, on installe, on restaure : plusieurs jours.</span></div><div><b>Cloud à la demande</b><span>Copies répliquées vers une région cloud, instances créées au sinistre. Rapide à provisionner, lent à configurer si rien n’est automatisé.</span></div></div>
<p>Aurora loue à Ondalis, à Saint-Denis, un site <b>tiède</b> : <code>sql-bil02</code> reçoit en continu le journal de la base, deux frontaux attendent derrière une adresse virtuelle.</p>`),
  say('Le mode dégradé, une vraie stratégie', `<p>Le moins cher des secours n’est pas informatique : c’est une <b>procédure manuelle préparée</b>. Lecteurs du stade autonomes avec une liste blanche exportée toutes les 15 minutes, terminaux de paiement autonomes en boutique, liste SMS et pont audio de l’opérateur quand la messagerie tombe.</p>
<p>Il n’est recevable qu’à trois conditions : il est <b>écrit</b>, il est <b>équipé</b> (les lecteurs ont la fonction, les TPE sont chargés), il est <b>entraîné</b>. Et il a une <b>capacité minimale</b> chiffrée, la MBCO, acceptée par le métier : Sofiane exige 60 % du débit nominal des portes pour faire entrer 18 000 personnes avant le coup d’envoi ; le mode dégradé en offre 70 %.</p>`),
  quiz('Karim propose un site chaud pour la billetterie (RTO 15 min, 140 k€ par an). La BIA demande un RTO de 2 h et l’enveloppe annuelle est de 120 k€. Quelle est la bonne réponse ?',
    ['Le site tiède : il tient 2 h et laisse de quoi financer les autres processus', 'Le site chaud : on ne transige pas avec un processus de criticité 1', 'Le cloud à la demande : c’est l’option la moins chère qui existe'],
    0, 'Le site tiède tient exactement la cible (2 h, RPO 5 min) pour 46 k€. Le site chaud consomme à lui seul plus que l’enveloppe : surdimensionner un processus, c’est découvrir les autres. Le cloud à la demande est moins cher mais son RTO de 8 h ne tient pas la cible : ce n’est pas une économie, c’est un risque non dit.'),
  game('bcBudget', 'Devant le comité', 'Compose un arbitrage qui tient toutes les cibles dans l’enveloppe.'),
  say('Les fournisseurs : un contrat ne suffit pas', `<p>La paie est en SaaS. « L’éditeur s’en occupe » n’est pas une stratégie : il faut une <b>clause</b> (reprise sous 24 h, perte maximale 24 h), une <b>preuve</b> que l’éditeur exerce son propre plan (attestation de test de moins de 12 mois), et un <b>plan B</b> si le fournisseur tombe.</p>
<p>Microsoft, pour la messagerie, s’engage sur une disponibilité mensuelle de 99,9 %, mais sur <b>aucun délai de reprise</b> en cas d’incident majeur. La console refuse donc « confiance au fournisseur » pour la messagerie : il faut un mode dégradé (mobiles, liste SMS, pont audio).</p>
<div class="tip">Les clauses à rechercher : plan de continuité testé, RTO et RPO écrits, notification des incidents, droit d’audit ou rapport d’exercice, réversibilité.</div>`),
  quiz('L’éditeur de paie a fourni une attestation de test de son plan datée de novembre 2024. Nous sommes en décembre 2026. Que fais-tu ?',
    ['Je l’archive : elle prouve que l’éditeur dispose d’un plan de continuité', 'Je remplace la stratégie fournisseur par un mode dégradé, faute de preuve', 'Je demande une attestation récente avant de faire approuver la stratégie'],
    2, 'Une preuve de plus de 12 mois ne dit rien de l’état actuel du plan du fournisseur : on la renouvelle, c’est l’usage contractuel normal. L’archiver comme preuve valide trompe le comité. Abandonner la stratégie est disproportionné : le contrat prévoit précisément cette attestation.'),
  explore(2, 'Arbitrer la billetterie', 'Dans l’arbitrage, la billetterie est sur le site chaud proposé par Karim. Compare les colonnes « atteignable » et « coût ».', 'Retiens le site tiède pour la billetterie.', L => L.strat.billet === 'tiede'),
  mission(2, 'Compose l’arbitrage des six processus, fais chiffrer les modes dégradés, récupère l’attestation de l’éditeur de paie et fais approuver par Karim.'),
  recap('Le niveau de préparation du secours (chaud, tiède, froid) fixe son délai et son coût.', 'Un mode dégradé est une stratégie s’il est écrit, équipé, entraîné et chiffré (MBCO).', 'Un fournisseur critique se prouve : clause, attestation récente, plan B.', 'Le comité approuve dans une enveloppe : toute modification annule l’approbation.'),
], [
  ['Qu’est-ce qu’un site de secours tiède ?', 'Des serveurs installés et des données répliquées en continu, mais des applications arrêtées, démarrées au moment du sinistre.'],
  ['À quelles conditions un mode dégradé est-il une stratégie ?', 'Il est écrit, équipé, entraîné, et sa capacité minimale (MBCO) est chiffrée et acceptée par le métier.'],
  ['Pourquoi la confiance en Microsoft 365 ne suffit-elle pas pour la messagerie ?', 'L’engagement porte sur la disponibilité mensuelle, pas sur un délai de reprise en cas d’incident majeur.'],
  ['Quelle durée de validité donner à une attestation de test fournisseur ?', 'Douze mois : au-delà, on demande une attestation récente.'],
  ['Pourquoi ne pas surdimensionner un processus critique ?', 'Parce que l’enveloppe est finie : ce qu’on dépense en trop sur un processus manque pour couvrir les autres.'],
]),
/* ====================================================================== Chapitre 4 */
ch(4, 'La réplication qu’on croyait avoir', 42,
  'La réplique de secours était figée depuis trois jours, et personne ne le savait. On la reconstruit, et on la rend surveillable.',
  ['Expliquer la réplication physique en flux de PostgreSQL', 'Utiliser un slot de réplication sans menacer le primaire', 'Reconstruire une réplique avec pg_basebackup', 'Mesurer le retard de réplication de plusieurs manières'], [
  say('Le journal qui voyage', `<p>PostgreSQL écrit chaque modification dans son journal de transactions, le <b>WAL</b> (write-ahead log), découpé en segments de 16 Mo. Une position dans ce journal est un <b>LSN</b>, affiché en hexadécimal sous la forme <code>2A/5BF3C1D0</code>.</p>
<p>En <b>réplication physique en flux</b>, la réplique (<i>standby</i>) se connecte au primaire, reçoit le WAL au fil de l’eau par un processus <code>walreceiver</code> et le rejoue. Côté primaire, un <code>walsender</code> par réplique. Le fichier <code>standby.signal</code> et le paramètre <code>primary_conninfo</code> indiquent à la réplique qu’elle doit suivre un primaire.</p>
${cfg('primaire  sql-bil01  ── WAL ──▶  sql-bil02  réplique (lecture seule)\n<span class="cm">pg_current_wal_lsn()</span>              <span class="cm">pg_last_wal_receive_lsn() / pg_last_wal_replay_lsn()</span>')}`),
  say('Pourquoi la réplique s’est figée', `<p>Le primaire ne garde pas son WAL éternellement : après un checkpoint, il recycle les segments dont il n’a plus besoin. Si la réplique se déconnecte trop longtemps, le segment qu’elle attend n’existe plus :</p>
${cfg('<span class="ko">FATAL:  could not receive data from WAL stream: ERROR:  requested WAL segment 00000001000000290000007E has already been removed</span>')}
<p>Elle ne rattrapera jamais seule. Deux protections :</p>
<ol class="must"><li>Un <b>slot de réplication physique</b> : le primaire retient le WAL tant que la réplique abonnée ne l’a pas consommé.</li><li>Une borne <code>max_slot_wal_keep_size</code> (PostgreSQL 13 et plus) : au-delà, le slot est invalidé plutôt que de remplir le disque du primaire. Sans borne (<code>-1</code>), une réplique morte peut <b>arrêter la production</b> par saturation du disque.</li></ol>`),
  quiz('Tu crées un slot pour sql-bil02 sans fixer max_slot_wal_keep_size. La réplique tombe un vendredi soir et personne ne regarde avant lundi. Que risque-t-on ?',
    ['Rien : le slot garantit que la réplique rattrapera son retard lundi matin', 'Que le WAL retenu remplisse le disque du primaire et arrête la production', 'Que le slot soit supprimé automatiquement au bout de 24 heures'],
    1, 'Un slot sans borne retient tout le WAL depuis la dernière position consommée : tout le week-end d’écritures. Le disque du primaire peut saturer et PostgreSQL s’arrêter. Le slot garantit bien le rattrapage, mais au prix de la production. Aucun slot n’expire seul : il faut une borne, ou une supervision qui alerte.'),
  game('bcLsn', 'Lire les positions', 'Trois relevés réels : que disent-ils de la perte de données ?'),
  say('Synchrone ou asynchrone : le RPO se choisit', `<p>Par défaut la réplication est <b>asynchrone</b> : le primaire valide la transaction sans attendre la réplique. RPO de quelques secondes ou moins en temps normal, mais tout ce qui n’a pas été envoyé au moment du sinistre est perdu.</p>
<p>Avec <code>synchronous_standby_names</code> et <code>synchronous_commit</code>, on choisit ce que le primaire attend avant de confirmer :</p>
<div class="idgrid"><div><b>remote_write</b><span>La réplique a reçu et écrit le WAL (pas encore sur disque) : survit à un arrêt de PostgreSQL côté réplique, pas à un crash de son système.</span></div><div><b>on</b><span>La réplique a écrit le WAL sur disque : RPO nul si le primaire disparaît.</span></div><div><b>remote_apply</b><span>La réplique a rejoué la transaction : une lecture sur la réplique voit déjà la donnée.</span></div></div>
<p>Le prix : chaque validation attend un aller-retour réseau entre Paris et Saint-Denis, et si la réplique synchrone tombe, le primaire <b>bloque</b> les validations. Beaucoup d’équipes réservent le synchrone aux périodes critiques.</p>`),
  quiz('Aurora réplique la billetterie en asynchrone. Le siège disparaît d’un coup. Qu’est-ce qui est perdu ?',
    ['Uniquement les transactions validées que le primaire n’avait pas encore envoyées', 'Rien du tout : la réplique en flux reçoit chaque transaction avant sa validation', 'Tout le WAL depuis le dernier checkpoint du primaire, soit plusieurs minutes'],
    0, 'En asynchrone, le primaire confirme au client avant l’envoi : ce qui était validé mais pas encore transmis est perdu, typiquement quelques secondes. « Avant sa validation », c’est le synchrone. Le checkpoint concerne la récupération locale après crash, pas ce que la réplique a reçu.'),
  say('Debian et les binaires cachés', `<p>Sur Debian 13, PostgreSQL 17 s’administre avec les outils du paquet <code>postgresql-common</code> :</p>
${cfg('pg_lsclusters                                  <span class="cm"># état des clusters : online, online,recovery, down</span>\nsudo systemctl stop postgresql@17-main          <span class="cm"># service par cluster</span>\nsudo -u postgres psql                           <span class="cm"># authentification « peer » locale</span>\n/usr/lib/postgresql/17/bin/pg_ctl               <span class="cm"># binaires serveur, hors du PATH</span>')}
<p>Reconstruire une réplique :</p>
${cfg('sudo -u postgres pg_basebackup -d "host=10.20.10.21 user=replicator application_name=sql_bil02" \\\n    -D /var/lib/postgresql/17/main -X stream -C -S secours_bil02 -R -c fast -P -v')}
<p><code>-X stream</code> embarque le WAL produit pendant la copie, <code>-C -S</code> crée le slot, <code>-R</code> écrit <code>standby.signal</code> et <code>primary_conninfo</code>, <code>-c fast</code> force un checkpoint immédiat. Lancé en root, il produit des fichiers que PostgreSQL refusera : « data directory has wrong ownership ».</p>`),
  game('order', 'Reconstruire une réplique', 'Remets les étapes dans l’ordre.', { items: ['Constater la cause dans le journal de la réplique', 'Arrêter le service postgresql@17-main de la réplique', 'Supprimer le répertoire de données, en tant que postgres', 'Lancer pg_basebackup avec -X stream -C -S -R', 'Démarrer le service et vérifier pg_lsclusters', 'Sur le primaire, contrôler pg_stat_replication et le slot', 'Borner max_slot_wal_keep_size et recharger'] }),
  mission(3, 'Diagnostique la réplique figée, reconstruis-la avec un slot et un nom explicite, borne la rétention sur le primaire et mesure le retard.'),
  recap('La réplique en flux reçoit et rejoue le WAL du primaire ; une position s’appelle un LSN.', 'Un slot retient le WAL pour la réplique ; max_slot_wal_keep_size protège le primaire.', 'L’asynchrone perd ce qui n’était pas envoyé ; le synchrone attend la réplique et peut bloquer.', 'Sur Debian : pg_lsclusters, postgresql@17-main, binaires serveur hors du PATH.'),
], [
  ['Qu’est-ce qu’un LSN ?', 'Log Sequence Number : une position en octets dans le WAL, affichée comme 2A/5BF3C1D0.'],
  ['Que signifie « requested WAL segment … has already been removed » ?', 'Le primaire a recyclé un segment dont la réplique avait besoin : elle ne peut plus rattraper, il faut la reconstruire.'],
  ['À quoi sert un slot de réplication physique ?', 'À faire retenir par le primaire le WAL que la réplique n’a pas encore consommé.'],
  ['Pourquoi borner max_slot_wal_keep_size ?', 'Pour qu’une réplique morte n’accumule pas du WAL jusqu’à saturer le disque du primaire.'],
  ['Que fait pg_basebackup -R ?', 'Il écrit standby.signal et primary_conninfo pour que la copie démarre en réplique.'],
  ['Que coûte la réplication synchrone ?', 'Un aller-retour réseau à chaque validation, et le blocage des validations si la réplique synchrone tombe.'],
  ['Comment mesurer le retard en octets sur le primaire ?', 'pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn) sur pg_stat_replication.'],
]),
/* ====================================================================== Chapitre 5 */
ch(5, 'Une adresse qui se déplace', 34,
  'Deux frontaux, une adresse virtuelle, et ce matin la VIP sur les deux machines à la fois.',
  ['Expliquer le fonctionnement de VRRP', 'Configurer une instance keepalived avec suivi de service', 'Diagnostiquer un double maître', 'Éprouver une bascule de VIP'], [
  quiz('Deux serveurs annoncent la même adresse 10.60.20.10 sur le même réseau. Que se passe-t-il pour les clients ?',
    ['Le trafic est réparti équitablement entre les deux serveurs', 'Le commutateur bloque automatiquement le second serveur', 'Les clients tombent au hasard sur l’un ou l’autre, selon le dernier ARP reçu'],
    2, 'Chaque nœud répond aux requêtes ARP : les tables des voisins basculent au gré des annonces et les sessions se coupent au hasard. Ce n’est ni une répartition de charge, ni un mécanisme que le commutateur corrige seul.', true),
  say('VRRP en deux minutes', `<p>VRRP (Virtual Router Redundancy Protocol, RFC 5798 pour la version 3) fait porter une <b>adresse virtuelle</b> par un seul nœud d’un groupe, le <b>maître</b>. Les nœuds d’un même groupe partagent un <b>VRID</b> (1 à 255) ; le maître envoie des annonces en multicast vers <code>224.0.0.18</code> (protocole IP 112), par défaut chaque seconde.</p>
<p>Si les annonces s’arrêtent pendant environ trois intervalles (plus un petit décalage dépendant de la priorité), le nœud de secours le plus prioritaire devient maître et envoie un ARP gratuit pour réorienter le trafic. La MAC virtuelle <code>00:00:5e:00:01:XX</code> encode le VRID.</p>
<div class="tip">keepalived parle VRRP version 2 par défaut. Les deux versions élisent de la même façon : priorité la plus haute (1 à 254), puis adresse IP principale la plus haute.</div>`),
  game('bcVrrp', 'Qui porte la VIP ?', 'Cinq configurations, une question.'),
  say('La configuration keepalived', `${cfg('vrrp_script chk_nginx {\n    script "/usr/bin/pgrep -x nginx"\n    interval 2\n    fall 2\n    rise 2\n}\nvrrp_instance VI_BIL {\n    state BACKUP\n    interface ens18\n    <span class="ch">virtual_router_id 51</span>\n    <span class="ch">priority 150</span>\n    advert_int 1\n    virtual_ipaddress {\n        10.60.20.10/24 dev ens18\n    }\n    track_script {\n        chk_nginx\n    }\n}')}
<p>Le <code>track_script</code> lie la VIP à la santé du service : si nginx ne tourne plus, l’instance passe en <b>FAULT</b> et rend l’adresse. Avec un <code>weight</code>, l’échec baisserait seulement la priorité. <code>enable_script_security</code> et <code>script_user</code> font exécuter les scripts sans privilèges root.</p>
<p>Toujours valider avant de redémarrer : <code>sudo keepalived -t</code>.</p>`),
  say('Double maître et préemption', `<p>Le <b>double maître</b> (split brain) a deux causes classiques : les nœuds ne s’entendent pas (multicast filtré par un pare-feu, mauvaise interface), ou ils ne parlent pas du même routeur virtuel (VRID différents). Dans les deux cas, chacun se croit seul et prend la VIP.</p>
<p>La <b>préemption</b> est active par défaut : quand le nœud prioritaire revient, il reprend la VIP, ce qui provoque une seconde coupure. <code>nopreempt</code> (avec <code>state BACKUP</code>) garde le maître en place. Pour une VIP de base de données, on préfère éviter les allers-retours.</p>
<div class="tip">keepalived déplace une adresse ; il ne promeut pas une base PostgreSQL. Lui confier la promotion automatique sans clôture (<i>fencing</i>) de l’ancien primaire, c’est fabriquer deux primaires au premier incident réseau.</div>`),
  quiz('web-sec01 et web-sec02 ont le même VRID et la même priorité. Le pare-feu d’Ondalis bloque désormais le protocole 112 entre eux. Résultat ?',
    ['web-sec02 reste maître, puisqu’il a l’adresse IP la plus haute', 'Les deux deviennent maîtres : chacun ne reçoit plus les annonces de l’autre', 'Aucun n’est maître : la VIP disparaît tant que le flux est bloqué'],
    1, 'Sans annonces reçues, chaque nœud conclut que le maître est tombé et se proclame maître : double maître. Le départage par adresse IP suppose que les annonces circulent. Rien ne fait disparaître la VIP : c’est l’inverse qui se produit.'),
  game('diff', 'Trouver la ligne fautive', 'Compare les configurations chargées des deux nœuds.', { heads: ['web-sec01', 'web-sec02'], rounds: [
    { p: 'La VIP est sur les deux nœuds.', f: [['interface', 'ens18', 'ens18'], ['virtual_router_id', '51', '52'], ['priority', '150', '100'], ['advert_int', '1', '1']], a: 1, w: 'VRID différents : deux routeurs virtuels distincts. Chacun est seul dans son groupe, donc maître.' },
    { p: 'nginx arrêté sur web-sec01, mais il garde la VIP.', f: [['virtual_router_id', '51', '51'], ['priority', '150', '100'], ['track_script', '(absent)', 'chk_nginx'], ['state', 'BACKUP', 'BACKUP']], a: 2, w: 'Sans track_script, keepalived ne surveille pas nginx : le nœud reste maître et sert des erreurs.' },
    { p: 'Après chaque redémarrage de web-sec01, une seconde coupure.', f: [['virtual_router_id', '51', '51'], ['priority', '150', '100'], ['nopreempt', '(absent)', '(absent)'], ['advert_int', '1', '1']], a: 2, w: 'La préemption est active par défaut : le nœud prioritaire reprend la VIP à son retour. nopreempt évite ce second basculement.' },
  ] }),
  mission(4, 'Trouve pourquoi la VIP est sur les deux frontaux, corrige les configurations, valide-les, puis éprouve la bascule en arrêtant nginx.'),
  recap('VRRP fait porter une adresse virtuelle par un seul maître par VRID.', 'Le double maître vient d’annonces perdues ou de VRID différents.', 'track_script lie la VIP à la santé du service ; nopreempt évite un second basculement.', 'keepalived -t avant tout redémarrage ; une bascule s’éprouve.'),
], [
  ['Quel est le rôle du VRID en VRRP ?', 'Identifier le routeur virtuel : seuls les nœuds de même VRID s’élisent entre eux.'],
  ['Comment VRRP départage-t-il deux nœuds ?', 'Par la priorité la plus haute, puis par l’adresse IP principale la plus haute.'],
  ['Que fait track_script sans poids ?', 'En cas d’échec du script, l’instance passe en FAULT et libère la VIP.'],
  ['Quelles sont les causes d’un double maître ?', 'Des annonces qui ne passent pas (multicast ou protocole 112 filtré) ou des VRID différents.'],
  ['À quoi sert nopreempt ?', 'À laisser le maître en place quand un nœud plus prioritaire revient, pour éviter une seconde coupure.'],
  ['Comment valider une configuration keepalived ?', 'Avec keepalived -t (--config-test) avant de redémarrer le service.'],
]),
/* ====================================================================== Chapitre 6 */
ch(6, 'Écrire le plan qu’on lira à 3 heures du matin', 44,
  'PRA, fiches réflexes, annuaire, cellule, communication : tout ce qui doit marcher quand rien ne marche.',
  ['Ordonner un PRA en respectant ses dépendances', 'Rédiger une fiche réflexe à critère mesurable', 'Organiser une cellule de crise à deux niveaux', 'Préparer une communication de crise hors du SI'], [
  say('La structure du PCA', `<p>Le PCA d’Aurora tient en neuf chapitres : politique et périmètre, BIA, stratégies, organisation de crise, annuaire, fiches réflexes, PRA, communication, programme d’exercices. L’ISO 22301 (§ 8.4) en attend une <b>structure de réponse</b> (qui décide, qui exécute), des procédures d’<b>alerte et de communication</b>, des <b>plans de continuité</b> et de <b>reprise</b>.</p>
<p>Il sera lu dans les pires conditions : pas de SI, pas de sommeil, pas le titulaire habituel. D’où trois règles d’écriture : des <b>verbes d’action</b>, des <b>critères observables</b>, et des <b>copies hors ligne</b>.</p>`),
  say('Le PRA, une séquence', `<p>Le PRA de la billetterie est une suite d’étapes dont l’<b>ordre</b> compte autant que le contenu. Quelques contraintes non négociables :</p>
<ol class="must"><li>La <b>décision</b> précède tout geste : pas de bascule « pour voir ».</li><li>On <b>gèle</b> les écritures et on <b>isole</b> l’ancien primaire avant de promouvoir la réplique : sinon, deux bases acceptent des ventes.</li><li>On <b>rouvre</b> la base, puis on <b>teste</b> (achat témoin) avant d’ouvrir au public.</li></ol>
<p>Et des pièges qui reviennent dans chaque audit : restaurer la sauvegarde de la nuit alors que la réplique est plus récente, vouloir resynchroniser l’ancien primaire avant de promouvoir, basculer le DNS dès la première alerte.</p>`),
  game('order', 'Le PRA billetterie', 'Remets les étapes du PRA dans l’ordre.', { items: ['Décision d’activation par la cellule de crise', 'Gel des ventes sur le primaire', 'Mesure du retard de réplication', 'Isolement de l’ancien primaire', 'Promotion de sql-bil02', 'Réouverture des connexions à la base', 'Démarrage de l’application derrière la VIP', 'Bascule DNS de billetterie et api', 'Achat témoin et notification du PSP', 'Réouverture au public et message aux clients'] }),
  quiz('La supervision signale le siège injoignable. Un technicien propose de basculer tout de suite le DNS vers le secours « pour gagner du temps ». Pourquoi refuser ?',
    ['Parce que la réplique n’est pas encore promue : les clients tomberaient sur une base en lecture seule', 'Parce qu’une mise à jour DNS n’est possible qu’en heures ouvrées chez l’hébergeur du domaine', 'Parce que le DNS doit toujours être la toute dernière étape, après l’achat témoin'],
    0, 'Tant que la réplique n’est pas promue, l’application de secours ne peut pas écrire : les clients verraient des erreurs, et si le siège revient, on a deux sites qui répondent. La contrainte horaire n’existe pas. Et l’achat témoin peut se faire avant la bascule DNS, via l’adresse de secours forcée : le DNS n’est pas forcément la toute dernière étape.'),
  say('La fiche réflexe', `<p>Une fiche réflexe tient sur une page et se lit debout. Elle répond à trois questions :</p>
<div class="idgrid"><div><b>Quand ?</b><span>Un critère <b>observable</b> : « siège inaccessible ou billetterie indisponible plus de 30 min un jour de vente ». Pas « toute alerte », pas « sur décision », sans critère.</span></div><div><b>Qui ?</b><span>Un rôle (le coordinateur de crise), pas une personne : le suppléant lit la même fiche.</span></div><div><b>Quoi d’abord ?</b><span>Trois à cinq gestes : convoquer, appeler Ondalis, ouvrir la main courante, prévenir le stade. Et ce qu’il ne faut pas faire.</span></div></div>
<p>La fiche <b>cyberattaque</b> a une particularité : la réplication copie aussi ce que l’attaquant a chiffré ou modifié. <b>Pas de bascule avant levée de doute</b> sur la réplique.</p>`),
  say('Annuaire et cellule', `<p>La cellule de crise d’Aurora a deux niveaux :</p>
<div class="duo"><div><h4>Décisionnelle</h4><p>La directrice générale (décideuse), le DSI (coordinateur), la responsable communication (porte-parole unique), un représentant des métiers. Elle active, arbitre, communique.</p></div><div><h4>Opérationnelle</h4><p>Le pilote de la reprise technique, le responsable du stade, l’astreinte Ondalis, et la personne qui tient la <b>main courante</b> horodatée.</p></div></div>
<p>Chaque rôle a un <b>suppléant différent</b> du titulaire et un numéro joignable <b>hors du SI</b>. Le lieu de repli est <b>hors du siège</b> (la salle du stade) et le moyen de conférence ne dépend pas de la messagerie (pont audio de l’opérateur). L’annuaire s’imprime : trois copies, et chaque modification rend l’export périmé.</p>`),
  quiz('Dans l’annuaire, Karim est inscrit comme coordinateur de crise et aussi comme son propre suppléant. Pourquoi est-ce un défaut ?',
    ['Parce qu’un DSI ne peut pas siéger dans la cellule décisionnelle', 'Parce que l’annuaire doit compter autant de personnes que de rôles', 'Parce que si Karim est injoignable, le rôle n’est plus tenu par personne'],
    2, 'Un suppléant sert précisément quand le titulaire manque : le même nom aux deux places, c’est un rôle sans secours. Le DSI siège normalement dans la cellule décisionnelle. Et une même personne peut tenir plusieurs rôles ou suppléances, tant que chaque rôle a deux personnes distinctes.'),
  game('sort', 'Deux cellules', 'Range chaque rôle dans la bonne cellule.', { cats: ['Cellule décisionnelle', 'Cellule opérationnelle'], items: [['Décideuse (activation, fin de crise)', 0, 'La décision engage l’entreprise : niveau direction.'], ['Porte-parole', 0, 'Une seule voix vers l’extérieur, adossée aux décisions.'], ['Pilote de la reprise technique', 1, 'Il exécute le PRA et rend compte.'], ['Tenue de la main courante', 1, 'Trace horodatée des faits et décisions, tenue au plus près de l’action.'], ['Coordinateur de crise', 0, 'Il prépare les décisions et fait le lien entre les deux niveaux.'], ['Astreinte de l’hébergeur', 1, 'Elle agit sur le site de secours à la demande du pilote.']] }),
  say('Communiquer sans le SI', `<p>Les modèles de messages se préparent <b>à froid</b>. Le jour J, on adapte trois lignes. Chaque public a son canal, choisi pour <b>ne pas dépendre du système touché</b> :</p>
<ol class="must"><li><b>Clients</b> : une page de statut hébergée hors d’Aurora et les réseaux sociaux, pas un bandeau sur un site qui ne répond plus.</li><li><b>Personnel</b> : SMS par un service d’alerte externe, pas un courriel interne.</li><li><b>Presse</b> : le porte-parole, et lui seul.</li></ol>
<p>Un message de crise est factuel, daté, sans hypothèse technique, et annonce l’heure du prochain point. Il est validé par le porte-parole désigné.</p>`),
  explore(5, 'La fiche cyberattaque', 'La fiche cyberattaque ne dit rien de la bascule vers le secours. Corrige ce point dans Plans › Fiches réflexes.', 'Interdis la bascule avant levée de doute dans la fiche « cyberattaque ».', L => L.reflex.cyber.noFailover === true),
  mission(5, 'Ordonne le PRA, rédige les fiches réflexes, complète l’annuaire et la cellule, prépare les messages, programme les exercices 2027 et fais publier le PCA par la DG.'),
  recap('Le PRA est une séquence : décider, geler, isoler, promouvoir, rouvrir, tester, ouvrir.', 'Une fiche réflexe : un critère observable, un rôle responsable, quelques gestes.', 'Chaque rôle de crise a un suppléant distinct et un moyen hors SI ; l’annuaire s’imprime.', 'Les messages se préparent à froid, sur des canaux indépendants du système touché.'),
], [
  ['Quelles étapes précèdent toujours la promotion de la réplique ?', 'La décision d’activation, le gel des écritures, la mesure du retard et l’isolement de l’ancien primaire.'],
  ['Qu’est-ce qu’un bon critère d’activation ?', 'Un seuil observable et daté, par exemple « billetterie indisponible plus de 30 min un jour de vente ».'],
  ['Pourquoi ne pas basculer vers le secours dès une cyberattaque ?', 'Parce que la réplication recopie aussi les données chiffrées ou modifiées : on lève d’abord le doute sur la réplique.'],
  ['Quels sont les deux niveaux d’une cellule de crise ?', 'Décisionnel (décide, arbitre, communique) et opérationnel (exécute les plans, tient la main courante).'],
  ['Quel canal pour informer les clients si le site est tombé ?', 'Une page de statut hébergée hors de l’infrastructure touchée, et les réseaux sociaux.'],
  ['Qui valide un message public en crise ?', 'Le porte-parole désigné, seule voix vers l’extérieur.'],
]),
/* ====================================================================== Chapitre 7 */
ch(7, 'Préparer le DNS, prouver la restauration', 36,
  'La veille d’une bascule se prépare : TTL abaissés un jour avant, restauration chronométrée pour savoir ce que vaut la sauvegarde seule.',
  ['Expliquer le rôle du TTL et des caches DNS dans le RTO', 'Mettre à jour une zone par nsupdate signé TSIG', 'Vérifier la propagation par le numéro de série SOA', 'Mesurer une restauration et en déduire le RPO de la sauvegarde'], [
  say('Le TTL, un préavis', `<p>Un résolveur qui obtient <code>billetterie.aurora-sport.fr. 86400 IN A 203.0.113.10</code> garde cette réponse <b>86 400 secondes</b>. Changer l’adresse ne change rien pour lui pendant ce temps.</p>
<p>Conséquence pratique : le TTL se baisse <b>au moins un ancien TTL avant</b> la bascule. Pour une bascule mercredi à 22 h avec un TTL de 24 h, on passe à 300 s au plus tard mardi à 22 h. Le jour J, au pire, un client attend cinq minutes.</p>
<div class="tip">Certains résolveurs imposent un TTL minimal ou servent une réponse périmée si l’autorité ne répond plus (RFC 8767, « serve stale »). On ne compte pas sur la précision à la seconde ; on vérifie de bout en bout, par le nom, depuis un résolveur réel.</div>`),
  game('bcTtl', 'Quand les clients verront-ils le secours ?', 'Quatre situations de bascule DNS.'),
  say('Mise à jour dynamique signée', `<p>La zone <code>aurora-sport.fr</code> a un <b>primaire caché</b> chez Ondalis (10.60.0.53) : il n’est pas annoncé publiquement, il alimente <code>ns1</code> et <code>ns2</code> par transfert de zone. Le placer au site de secours n’est pas un hasard : si le siège brûle, on peut encore modifier la zone.</p>
<p>Les modifications passent par <code>nsupdate</code> (RFC 2136), authentifiées par une clé <b>TSIG</b> (RFC 8945) :</p>
${cfg("nsupdate -k /etc/nsupdate/ddns-aurora.key &lt;&lt;'EOF'\nserver 10.60.0.53\nzone aurora-sport.fr\n<span class=\"ch\">update delete billetterie.aurora-sport.fr A</span>\n<span class=\"ch\">update add billetterie.aurora-sport.fr 300 A 203.0.113.10</span>\nsend\nEOF")}
<p>Attention : <code>update add</code> <b>ajoute</b> à l’ensemble d’enregistrements existant ; pour remplacer une adresse, on supprime d’abord. Le primaire incrémente le <b>numéro de série</b> du SOA et notifie les secondaires. <code>dig +short SOA aurora-sport.fr @ns1.aurora-sport.fr</code> puis <code>@ns2</code> : même série que le primaire, la zone est propagée.</p>`),
  quiz('Tu veux remplacer l’adresse de billetterie par 198.51.100.10 et tu n’envoies que « update add billetterie.aurora-sport.fr 300 A 198.51.100.10 ». Que contient la zone ?',
    ['Uniquement 198.51.100.10 : un add remplace l’enregistrement de même nom', 'Rien de nouveau : la mise à jour est refusée car le nom existe déjà', 'Les deux adresses : l’ajout complète l’ensemble d’enregistrements existant'],
    2, 'En mise à jour dynamique, <code>update add</code> ajoute un enregistrement à l’ensemble (RRset). Les clients recevraient les deux adresses et tomberaient une fois sur deux sur le site sinistré. On supprime d’abord (<code>update delete … A</code>). La mise à jour n’est pas refusée : c’est bien le piège.'),
  say('Prouver la restauration', `<p>Une sauvegarde ne vaut que restaurée. Le test d’Aurora suit quatre gestes, sur un serveur de <b>recette</b>, jamais sur la production :</p>
<ol class="must"><li>Lire le <b>manifeste</b> : date de la sauvegarde, nombre de lignes attendu, empreinte.</li><li>Restaurer <b>en chronométrant</b> : <code>time pg_restore -j 4 …</code>. La durée mesurée est une brique du RTO d’une stratégie froide.</li><li><b>Compter</b> et comparer au manifeste : une restauration qui « réussit » sans les données n’a rien prouvé.</li><li>Relever la <b>date de la dernière vente</b> : c’est le RPO réel qu’offrirait la sauvegarde seule. Ici, la nuit précédente : près de 30 heures de ventes. Très loin des 15 minutes de la PDMA.</li></ol>`),
  quiz('La restauration de la base de la nuit dure 11 min 42 s et le comptage est conforme. Que peut-on en conclure pour la billetterie ?',
    ['La sauvegarde tient le RPO de 15 min puisque la restauration est rapide', 'La sauvegarde est exploitable, mais son RPO réel est celui de son heure de prise', 'Le site tiède devient inutile : la restauration seule tient le RTO de 2 h'],
    1, 'La durée mesure le temps de reprise, pas la fraîcheur des données : une sauvegarde de 2 h 37 perd tout ce qui a été vendu ensuite. Elle reste indispensable (contre la corruption ou le chiffrement que la réplication propage), mais elle ne remplace pas la réplication pour tenir 15 min de RPO.'),
  game('pick', 'Préparer la bascule', 'Choisis le bon geste.', { rounds: [
    { p: 'Bascule prévue mercredi 22 h, TTL actuel 86 400 s. Quand baisser le TTL ?', o: ['Mercredi à 21 h 30', 'Mardi au plus tard à 22 h', 'Juste après la bascule'], a: 1, w: 'Un ancien TTL avant : les caches remplis avant le changement ont tous expiré au moment de la bascule.' },
    { p: 'ns1 montre la série 2026121402, ns2 encore 2026121401.', o: ['Le transfert vers ns2 n’est pas fait', 'ns2 est en avance', 'C’est normal, ns2 est le primaire'], a: 0, w: 'Les secondaires reprennent la série du primaire après transfert : ns2 n’a pas encore la nouvelle version de la zone.' },
    { p: 'Où restaurer la sauvegarde de test ?', o: ['Sur sql-bil02, pour gagner du temps', 'Sur sql-rec01, le serveur de recette', 'Sur sql-bil01, la nuit'], a: 1, w: 'Jamais sur la production ni sur la réplique de secours : un test ne doit pas pouvoir abîmer ce qu’il prétend protéger.' },
  ] }),
  mission(6, 'Abaisse les TTL de billetterie et api sans changer l’adresse, vérifie la propagation, puis restaure et chronomètre la sauvegarde de la nuit sur la recette.'),
  recap('Le TTL se baisse au moins un ancien TTL avant la bascule.', 'nsupdate signé TSIG : delete puis add, send ; la série SOA prouve la propagation.', 'Une restauration se chronomètre, se compte et se date.', 'La sauvegarde ne tient pas un RPO de minutes : la réplication si.'),
], [
  ['Quand baisser le TTL avant une bascule ?', 'Au moins un ancien TTL avant : avec 86 400 s, la veille au plus tard.'],
  ['Pourquoi placer le primaire DNS caché au site de secours ?', 'Pour pouvoir encore modifier la zone si le siège est perdu.'],
  ['Que fait update add sur un nom qui a déjà une adresse ?', 'Il ajoute une adresse à l’ensemble : il faut d’abord update delete … A.'],
  ['Comment vérifier la propagation d’une zone ?', 'Comparer le numéro de série du SOA sur le primaire et sur chaque secondaire avec dig +short SOA.'],
  ['Quelles mesures tirer d’un test de restauration ?', 'Sa durée, le comptage comparé au manifeste, et l’âge de la dernière donnée restaurée.'],
  ['Qu’est-ce que TSIG ?', 'Une signature à clé partagée des messages DNS (RFC 8945), utilisée pour authentifier les mises à jour dynamiques.'],
]),
/* ====================================================================== Chapitre 8 */
ch(8, 'Mercredi, 22 h : la bascule réelle', 46,
  'La seule preuve complète : passer la production au secours, en mesurer chaque minute, puis faire revenir l’ancien primaire.',
  ['Distinguer bascule planifiée et bascule sur sinistre', 'Geler, isoler et promouvoir sans perte de données', 'Rouvrir le service et vérifier de bout en bout', 'Réintégrer l’ancien primaire avec pg_rewind'], [
  say('Switchover et failover', `<div class="duo"><div><h4>Bascule planifiée (switchover)</h4><p>Les deux sites fonctionnent. On choisit l’heure, on gèle, on vérifie que la réplique a <b>tout</b> reçu, on arrête proprement : <b>RPO nul</b>. C’est l’exercice de mercredi.</p></div><div><h4>Bascule sur sinistre (failover)</h4><p>Le primaire a disparu. On promeut ce qu’on a. La perte se mesure après coup, côté métier. C’est samedi.</p></div></div>
<p>Exercer le switchover n’est pas un luxe : c’est la seule façon de chronométrer chaque étape, de découvrir les pièges de configuration et de rendre le geste familier avant qu’il ne soit vital.</p>`),
  say('Geler, puis isoler', `<p><b>Geler</b>, c’est empêcher toute nouvelle vente sur le primaire :</p>
${cfg('ALTER DATABASE billetterie ALLOW_CONNECTIONS false;      <span class="cm">-- depuis la base postgres</span>\nSELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE usename = \'bil_app\';')}
<p>On compare ensuite <code>pg_current_wal_lsn()</code> au <code>replay_lsn</code> de <code>pg_stat_replication</code>. Puis on <b>arrête proprement</b> le primaire : à l’arrêt, PostgreSQL attend que les walsenders aient transmis tout le WAL, checkpoint d’arrêt compris. La réplique a alors exactement le même état.</p>
<p><b>Isoler</b> (fencing) garantit que l’ancien primaire ne reviendra pas accepter des écritures. En bascule planifiée, l’arrêt suffit. En sinistre, on obtient une confirmation <b>externe</b> : coupure du lien, alimentation, accès retiré.</p>`),
  quiz('Tu promeus sql-bil02 alors que sql-bil01 tourne encore et que l’application du siège continue d’y écrire. Que se passe-t-il ?',
    ['sql-bil01 devient automatiquement réplique du nouveau primaire', 'Les deux bases acceptent des ventes qui divergent : certaines seront perdues', 'PostgreSQL refuse la promotion tant que le primaire répond'],
    1, 'Rien ne relie plus les deux bases après la promotion : chacune avance sur sa timeline. Les ventes faites sur l’ancien primaire après le point de divergence n’existent pas sur le nouveau, et inversement. PostgreSQL ne refuse pas la promotion et ne rétrograde personne : le gel et l’isolement sont de ta responsabilité.'),
  say('Promotion et timeline', `<p>La promotion fait quitter la récupération à la réplique, après avoir rejoué tout le WAL reçu :</p>
${cfg('sudo -u postgres /usr/lib/postgresql/17/bin/pg_ctl promote -D /var/lib/postgresql/17/main\n<span class="ok">waiting for server to promote.... done\nserver promoted</span>')}
<p>(Équivalents : <code>SELECT pg_promote();</code> ou <code>pg_ctlcluster 17 main promote</code>.) La base choisit une nouvelle <b>timeline</b> (1 → 2) et écrit un fichier <code>00000002.history</code> qui note le point de bifurcation. Cette histoire servira à faire revenir l’ancien primaire.</p>
<div class="tip">Le gel de la base a été <b>répliqué</b> : <code>datallowconn</code> vaut <code>f</code> sur le nouveau primaire aussi. Tant qu’on ne rouvre pas avec <code>ALTER DATABASE billetterie ALLOW_CONNECTIONS true</code>, l’application reçoit « database "billetterie" is not currently accepting connections ».</div>`),
  game('exchange', 'Ce qui circule pendant un arrêt propre', 'Suis les échanges entre le primaire et la réplique.', { names: ['sql-bil01 (primaire)', 'sql-bil02 (réplique)'], steps: [
    { from: 0, label: 'Gel', detail: 'ALTER DATABASE … ALLOW_CONNECTIONS false', text: 'La modification du catalogue part dans le WAL, comme toute écriture.' },
    { from: 1, label: 'Accusé', detail: 'write / flush / replay', text: 'La réplique confirme les positions écrites et rejouées ; pg_stat_replication les affiche.' },
    { from: 0, label: 'Arrêt demandé', detail: 'systemctl stop postgresql@17-main', text: 'Le primaire écrit un checkpoint d’arrêt et attend que les walsenders l’aient envoyé.' },
    { from: 1, label: 'Dernier WAL reçu', detail: 'même LSN que le primaire', text: 'La réplique a tout : le RPO de la bascule est nul.' },
    { from: 1, label: 'Promotion', detail: 'pg_ctl promote → timeline 2', text: 'La réplique devient primaire ; l’ancien primaire, arrêté proprement, pourra la suivre.' },
  ] }),
  say('Pièges de la réouverture', `<p>Trois oublis classiques après la promotion, tous rencontrés en exercice :</p>
<ol class="must"><li><b>La base fermée</b> : le gel répliqué, à rouvrir.</li><li><b>L’application arrêtée</b> : au site tiède, <code>billetterie.service</code> attend qu’on la démarre, sur le nœud qui porte la VIP.</li><li><b>Le retour impossible</b> : le <code>pg_hba.conf</code> du nouveau primaire n’autorise pas la réplication depuis l’ancien (10.20.10.21). Les fichiers de configuration du primaire et de la réplique doivent être <b>symétriques</b>.</li></ol>
<p>Puis le DNS, l’attente du TTL, et la vérification <b>par le nom public</b>, depuis un résolveur : c’est elle qui arrête le chronomètre.</p>
<p>Pour faire revenir l’ancien primaire, <code>pg_rewind</code> compare son histoire à celle du nouveau primaire. S’il a écrit <b>après</b> le point de bifurcation, il recopie les blocs modifiés depuis le dernier checkpoint commun (il faut alors les <i>data checksums</i> ou <code>wal_log_hints = on</code>). S’il s’est arrêté <b>avant</b>, il n’y a rien à rembobiner. Avec <code>-R</code>, il écrit <code>standby.signal</code> et <code>primary_conninfo</code> : au démarrage, l’ancien primaire suit la nouvelle timeline.</p>`),
  quiz('L’ancien primaire a été arrêté proprement avant la promotion. Pour qu’il devienne réplique du nouveau, que dit pg_rewind ?',
    ['« no rewind required » : il suit la nouvelle timeline sans rien réécrire', '« rewinding from last common checkpoint » : il recopie les blocs divergents', 'Il refuse : un ancien primaire doit toujours être reconstruit par pg_basebackup'],
    0, 'L’ancien primaire s’est arrêté exactement au point de bifurcation : rien à rembobiner. Avec <code>-R</code>, pg_rewind écrit tout de même <code>standby.signal</code> et <code>primary_conninfo</code>. Le rembobinage n’intervient que si l’ancien primaire a écrit après la bifurcation. pg_basebackup reste possible, mais recopier 40 Go n’est pas nécessaire.'),
  game('order', 'Faire revenir l’ancien primaire', 'Remets les étapes du retour dans l’ordre.', { items: ['Autoriser 10.20.10.21 en réplication dans le pg_hba.conf du nouveau primaire', 'Recharger la configuration du nouveau primaire', 'Vérifier que l’ancien primaire est arrêté', 'Lancer pg_rewind avec -R vers le nouveau primaire', 'Démarrer postgresql@17-main sur l’ancien primaire', 'Vérifier pg_stat_wal_receiver puis pg_stat_replication'] }),
  mission(7, 'Conduis la bascule planifiée : gel, arrêt propre, promotion, réouverture, application, DNS, vérification par le nom, puis réintégration de sql-bil01 avec pg_rewind.'),
  recap('Bascule planifiée : geler, vérifier les LSN, arrêter proprement, promouvoir : RPO nul.', 'La promotion crée une nouvelle timeline ; le gel répliqué doit être levé.', 'Le chronomètre s’arrête à la vérification par le nom public, après le TTL.', 'pg_rewind -R réintègre l’ancien primaire ; pg_hba.conf doit être symétrique.'),
], [
  ['Qu’est-ce qui garantit un RPO nul lors d’une bascule planifiée ?', 'Le gel des écritures puis l’arrêt propre du primaire, qui attend l’envoi de tout le WAL à la réplique.'],
  ['Qu’est-ce que le fencing ?', 'L’isolement de l’ancien primaire, pour qu’il ne puisse plus accepter d’écritures après la promotion.'],
  ['Que se passe-t-il pour datallowconn après la promotion ?', 'Le gel a été répliqué : la base reste fermée sur le nouveau primaire tant qu’on ne la rouvre pas.'],
  ['Que crée une promotion PostgreSQL ?', 'Une nouvelle timeline et un fichier .history qui note le point de bifurcation.'],
  ['Quand pg_rewind répond-il « no rewind required » ?', 'Quand l’ancien primaire n’a rien écrit après le point de bifurcation, par exemple après un arrêt propre avant promotion.'],
  ['Qu’est-ce qui arrête le chronomètre du RTO ?', 'La vérification de bout en bout par le nom public, depuis un résolveur, pas la promotion de la base.'],
]),
/* ====================================================================== Chapitre 9 */
ch(9, 'Exercer pour apprendre', 30,
  'Exercice sur table, simulation, test technique, bascule réelle : chacun prouve autre chose. Et chacun doit produire des actions.',
  ['Choisir le type d’exercice selon l’objectif', 'Préparer un exercice : scénario, chronogramme, animation, observation', 'Rédiger un RETEX et un plan d’amélioration utiles'], [
  say('Pourquoi exercer', `<p>L’ISO 22301 (§ 8.5) exige un <b>programme d’exercices</b> qui couvre, dans le temps, l’ensemble des plans, avec des objectifs, des comptes rendus et des actions. Le § 8.6 demande d’évaluer la documentation et les capacités après chaque exercice, incident ou changement.</p>
<p>L’objectif n’est pas de réussir, mais d’<b>apprendre</b>. Un exercice sans écart est un exercice trop facile, ou mal observé.</p>`),
  say('Quatre types d’exercice', `<div class="idgrid"><div><b>Sur table</b><span>La cellule déroule un scénario en salle, sans toucher aux systèmes. Elle éprouve les décisions, les rôles, la communication. Peu coûteux, très révélateur.</span></div><div><b>Simulation de crise</b><span>La cellule joue en temps réel face à des stimuli injectés par l’animation selon un chronogramme : appels, messages, journalistes.</span></div><div><b>Test technique</b><span>Un composant isolé : une restauration chronométrée, la bascule d’une VIP, la reconstruction d’une réplique.</span></div><div><b>Bascule réelle</b><span>La production passe au secours puis revient. La seule preuve complète du PRA.</span></div></div>
<p>Le guide de l’ANSSI « Organiser un exercice de gestion de crise cyber » et l’ISO 22398 détaillent la méthode.</p>`),
  quiz('La direction veut vérifier que la cellule sait décider sans attendre le DSI. Quel exercice programmer ?',
    ['Une bascule réelle de la billetterie un mercredi soir', 'Un test technique de restauration de la base billetterie', 'Un exercice sur table avec le DSI déclaré injoignable'],
    2, 'L’objectif porte sur la décision et la suppléance : un exercice sur table, avec une contrainte (DSI absent), le mesure directement. La bascule réelle et la restauration éprouvent la technique, pas la capacité de la cellule à décider sans son coordinateur.'),
  game('sort', 'Le bon exercice', 'Associe chaque objectif au type d’exercice qui le mesure.', { cats: ['Sur table', 'Test technique', 'Bascule réelle'], items: [
    ['Vérifier que le critère d’activation est connu et appliqué', 0, 'C’est une question de décision : la table suffit.'],
    ['Mesurer la durée de restauration de la base billetterie', 1, 'Un composant, une mesure : test technique.'],
    ['Prouver que la billetterie tourne depuis le secours en moins de 2 h', 2, 'Seule la bascule réelle prouve la chaîne complète.'],
    ['Éprouver la bascule de la VIP keepalived', 1, 'Composant isolé : test technique.'],
    ['Vérifier que le porte-parole est le seul à parler', 0, 'Organisation et communication : exercice sur table ou simulation.'],
    ['Réintégrer l’ancien primaire après une bascule', 2, 'Cela suppose d’avoir réellement basculé.'],
  ] }),
  say('Préparer un exercice', `<p>Un exercice se prépare comme un projet :</p>
<ol class="must"><li>Des <b>objectifs mesurables</b> : « décision en moins de 30 min », pas « sensibiliser ».</li><li>Un <b>scénario</b> vraisemblable et un <b>chronogramme</b> de stimuli datés (T+5, T+20…).</li><li>Une <b>animation</b> qui conduit et injecte, sans jouer ni souffler.</li><li>Des <b>observateurs</b> munis d’une grille, qui notent sans intervenir.</li><li>Des <b>règles de sécurité</b> : mot d’arrêt, périmètre, ce qui ne doit pas être touché en production.</li></ol>`),
  explore(5, 'Programmer un exercice sur table', 'Dans Exercices › Programme, programme un exercice sur table pour 2027 avec un objectif mesurable.', 'Programme un exercice sur table assorti d’un objectif mesurable.', L => L.exercises.some(e => e.type === 'table' && e.goal !== 'vague' && e.status !== 'Annulé')),
  say('Le RETEX et le plan d’amélioration', `<p>Le <b>RETEX à chaud</b>, dans l’heure : ce qui a marché, ce qui a manqué, sans chercher de coupable. Le <b>RETEX à froid</b>, sous quinze jours : un compte rendu écrit, avec les <b>mesures</b> (RTO, RPO réels), les <b>écarts</b> au plan et un <b>plan d’amélioration</b>.</p>
<p>Une action d’amélioration a un <b>responsable</b>, une <b>échéance</b> et un <b>critère de clôture</b>. « Mieux communiquer » n’est pas une action ; « préparer et faire valider un modèle de message pour le PSP d’ici le 20 mars, responsable Thomas » en est une.</p>`),
  quiz('À l’issue d’un exercice, quelle action d’amélioration est correctement formulée ?',
    ['Améliorer la réactivité de la cellule de crise lors des prochains exercices', 'Automatiser la confirmation d’isolement avec Ondalis, responsable Karim, avant le 1er mars', 'Rappeler à chacun l’importance du PCA lors de la prochaine réunion de service'],
    1, 'Elle dit quoi faire, qui le porte et pour quand : on pourra vérifier qu’elle est faite. Les deux autres sont des intentions sans responsable ni échéance : elles ne survivront pas à la revue suivante.'),
  game('pick', 'Écart, point d’attention ou bonne pratique ?', 'Classe les constats des observateurs.', { rounds: [
    { p: 'La DG a activé le PCA sans que le critère écrit soit cité.', o: ['Écart au plan', 'Point d’attention', 'Bonne pratique'], a: 0, w: 'La fiche exige un critère : décider sans lui est un écart, même si la décision était juste.' },
    { p: 'Le suppléant du porte-parole a pris le relais en 4 minutes.', o: ['Écart au plan', 'Point d’attention', 'Bonne pratique'], a: 2, w: 'La suppléance a fonctionné comme prévu : à noter et à conserver.' },
    { p: 'Le pont audio a mis 6 minutes à réunir tout le monde, faute de code PIN imprimé.', o: ['Écart au plan', 'Point d’attention', 'Bonne pratique'], a: 1, w: 'Le moyen était prévu mais mal outillé : point d’attention, avec une action (imprimer le code dans l’annuaire).' },
  ] }),
  recap('Chaque type d’exercice prouve autre chose : choisis-le selon l’objectif.', 'Objectifs mesurables, chronogramme, animation, observateurs, règles de sécurité.', 'RETEX à chaud puis à froid ; des actions avec responsable, échéance, critère de clôture.'),
], [
  ['Que prouve un exercice sur table ?', 'La capacité de la cellule à décider, tenir ses rôles et communiquer, sans toucher aux systèmes.'],
  ['Qu’est-ce qu’un chronogramme d’exercice ?', 'La liste datée des stimuli que l’animation injecte pendant l’exercice.'],
  ['Quel est le rôle d’un observateur ?', 'Noter les écarts au plan sur une grille, sans intervenir dans le jeu.'],
  ['Quelle différence entre RETEX à chaud et à froid ?', 'À chaud : retour oral dans l’heure. À froid : compte rendu écrit sous quinze jours, avec mesures et plan d’amélioration.'],
  ['Qu’est-ce qu’une action d’amélioration bien formulée ?', 'Une action concrète avec un responsable, une échéance et un critère de clôture.'],
]),
/* ====================================================================== Chapitre 10 */
ch(10, 'Faire vivre le système', 30,
  'Un plan se périme en silence. L’ISO 22301 organise la vigilance : indicateurs, audits, revues, amélioration.',
  ['Situer les exigences de l’ISO 22301 dans le cycle PDCA', 'Planifier le maintien en condition du PCA', 'Préparer les entrées d’une revue de direction', 'Relier continuité, NIS2 et assurance'], [
  say('La structure de l’ISO 22301', `<p>L’ISO 22301:2019 suit la structure commune des normes de management (amendée en 2024 pour la prise en compte du changement climatique) :</p>
<div class="idgrid"><div><b>4 à 7</b><span>Contexte, leadership, planification, support : périmètre, politique, rôles, compétences, documentation.</span></div><div><b>8</b><span>Le cœur opérationnel : BIA et appréciation des risques (8.2), stratégies (8.3), plans (8.4), exercices (8.5), évaluation (8.6).</span></div><div><b>9</b><span>Évaluation des performances : indicateurs (9.1), audit interne (9.2), revue de direction (9.3).</span></div><div><b>10</b><span>Amélioration : non-conformités, actions correctives, amélioration continue.</span></div></div>
<p>C’est le cycle PDCA : planifier (4 à 6), faire (7 et 8), vérifier (9), agir (10).</p>`),
  say('Ce que l’auditeur demandera', `<p>Un auditeur ne lit pas le PCA pour le plaisir. Il cherche des <b>preuves</b> que le système vit :</p>
<ol class="must"><li>Les BIA validées et datées, et leur dernière revue.</li><li>Les décisions de stratégie et leur approbation.</li><li>Les comptes rendus d’exercices avec mesures et actions, et le suivi de ces actions.</li><li>Le programme d’audit interne, mené par des auditeurs indépendants du périmètre audité.</li><li>Les comptes rendus de revue de direction, au moins annuelle.</li></ol>`),
  quiz('Qui peut mener l’audit interne du SMCA d’Aurora ?',
    ['Karim, puisqu’il pilote le dispositif et le connaît mieux que personne', 'Uniquement un organisme de certification accrédité', 'Une personne compétente qui n’audite pas son propre travail'],
    2, 'L’ISO 22301 (§ 9.2) exige objectivité et impartialité : on n’audite pas son propre travail. Karim pilote, il ne peut donc pas s’auditer. L’audit interne n’exige pas d’organisme accrédité : c’est l’audit de certification qui le demande.'),
  game('match', 'Les articles de la norme', 'Associe chaque exigence à son article.', { pairs: [['8.2', 'Analyse d’impact et appréciation des risques'], ['8.3', 'Stratégies et solutions de continuité'], ['8.5', 'Programme d’exercices'], ['9.2', 'Audit interne'], ['9.3', 'Revue de direction'], ['10', 'Amélioration et actions correctives']] }),
  say('Le maintien en condition', `<p>Le maintien en condition opérationnelle (MCO) du plan combine un <b>calendrier</b> et des <b>déclencheurs</b> :</p>
<div class="duo"><div><h4>Calendrier</h4><p>BIA chaque année, annuaire chaque trimestre (avec un appel de test), fiches réflexes chaque semestre, attestations fournisseurs chaque année.</p></div><div><h4>Déclencheurs</h4><p>Nouveau serveur ou nouvelle adresse sur un processus C1 ou C2, nouveau fournisseur critique, départ d’un titulaire de la cellule, et après chaque exercice ou activation.</p></div></div>
<p>L’annexe technique du PRA suit le cycle des <b>changements</b> de l’infrastructure : une demande de changement sur <code>sql-bil01</code> doit avoir une case « impact PRA ».</p>`),
  explore(5, 'L’échéancier', 'La BIA n’a pas été revue depuis 2023 : la console la signale en retard dans Conformité › Maintien en condition.', 'Marque la revue de la BIA comme faite dans l’échéancier.', L => L.mco.bia !== '2023-10-12'),
  say('Continuité, NIS2 et assurance', `<p>La certification ISO 22301 n’est pas obligatoire. Mais la continuité, elle, l’est de plus en plus :</p>
<ol class="must"><li>La directive <b>NIS2</b> (article 21) impose aux entités qu’elle vise des mesures de « continuité des activités, par exemple la gestion des sauvegardes et la reprise des activités, et la gestion des crises ».</li><li>Les <b>assureurs</b> demandent la preuve d’un plan exercé avant de couvrir les pertes d’exploitation.</li><li>Les <b>clients professionnels</b> (le club partenaire, la ligue) demandent des attestations, exactement comme Aurora en demande à ses fournisseurs.</li></ol>`),
  quiz('Lors de la revue de direction, qu’est-ce qui constitue une entrée attendue par l’ISO 22301 ?',
    ['Les RTO et RPO mesurés lors des exercices et des activations réelles', 'Le nombre de pages du PCA et la date de sa dernière impression', 'La liste nominative des personnes absentes lors du dernier exercice'],
    0, 'La revue de direction examine la performance du système : résultats mesurés, écarts, actions, changements, ressources. La taille du document ne prouve rien. Les absences peuvent alimenter une action de suppléance, mais une liste nominative n’est pas une entrée de revue.'),
  game('sort', 'Calendrier ou déclencheur ?', 'Range chaque revue selon ce qui la provoque.', { cats: ['Revue calendaire', 'Revue déclenchée'], items: [['Revue annuelle de la BIA', 0, 'Planifiée chaque année.'], ['Mise à jour du PRA après le remplacement de sql-bil01', 1, 'Un changement d’infrastructure sur un processus C1.'], ['Appel de test trimestriel de l’annuaire', 0, 'Planifié chaque trimestre.'], ['Révision des fiches après la crise du 19 décembre', 1, 'Après toute activation réelle (§ 8.6).'], ['Nouvelle attestation de l’éditeur de paie', 0, 'Annuelle, prévue au contrat.'], ['Mise à jour de l’annuaire après le départ d’Inès', 1, 'Changement d’un titulaire de la cellule.']] }),
  recap('ISO 22301 : contexte et leadership, opérations (8.2 à 8.6), évaluation (9), amélioration (10).', 'Le maintien combine calendrier et déclencheurs liés aux changements.', 'L’audit interne est impartial ; la revue de direction examine des mesures.', 'NIS2, assureurs et clients rendent la continuité exigible.'),
], [
  ['Quels articles de l’ISO 22301 forment le cœur opérationnel ?', 'L’article 8 : BIA et risques (8.2), stratégies (8.3), plans (8.4), exercices (8.5), évaluation (8.6).'],
  ['Que demande l’ISO 22301 pour l’audit interne ?', 'Un programme d’audit mené avec objectivité et impartialité : on n’audite pas son propre travail.'],
  ['Quelles sont des entrées de la revue de direction ?', 'Résultats d’exercices et d’activations, mesures, actions en cours, changements, audits, ressources.'],
  ['Quels événements déclenchent une revue hors calendrier ?', 'Un changement d’infrastructure critique, un nouveau fournisseur critique, un départ dans la cellule, un exercice ou une activation.'],
  ['Que dit NIS2 de la continuité ?', 'L’article 21 impose la continuité des activités, la gestion des sauvegardes, la reprise après sinistre et la gestion de crise.'],
]),
/* ====================================================================== Finale */
ch(11, 'Samedi, 14 h 10', 50,
  'Le local technique du siège brûle trois heures avant le coup d’envoi. Tout ce que tu as préparé va servir en même temps.',
  ['Conduire une activation complète, de l’alerte à la fin de crise', 'Basculer sur sinistre sans créer deux primaires', 'Mesurer et consigner le RTO et le RPO réels', 'Décider le retour à la normale sur critères'], [
  say('14 h 10', `<p>Samedi 19 décembre. Le stade se remplit à partir de 15 h 30, coup d’envoi à 18 h. À 14 h 10, la supervision d’Ondalis perd d’un coup <code>sql-bil01</code>, <code>web01</code> et l’IPBX. Hugo appelle le siège : le standard ne répond pas. Une minute plus tard, un message de l’agent d’accueil : « fumée au sous-sol, les pompiers évacuent ».</p>
<p>La billetterie affiche des erreurs. Thomas t’écrit sur ton mobile. Sofiane demande s’il charge la liste blanche dans les lecteurs. Et la réplique de <code>sql-bil02</code> a cessé de recevoir le flux, avec la dernière vente répliquée à 14 h 09 min 57 s.</p>`),
  quiz('Le siège ne répond plus, mais personne ne sait encore si sql-bil01 est réellement éteint. Que faut-il obtenir avant de promouvoir sql-bil02 ?',
    ['L’accord de Thomas, responsable du processus de vente', 'La confirmation de l’isolement du siège par une source extérieure', 'Un retour de ping de sql-bil01 pour s’assurer qu’il est vivant'],
    1, 'Sans isolement confirmé (alimentation coupée, lien inter-sites coupé par Ondalis), l’ancien primaire pourrait revenir et accepter des ventes : deux primaires. Thomas est consulté sur l’impact métier, mais la condition technique de la promotion est le fencing. Un ping ne prouve rien dans un sens ni dans l’autre.'),
  say('L’ordre de bataille', `<p>Ce que la cellule va faire, dans cet ordre, en gardant un œil sur deux échéances : <b>15 h 30</b> (portes) et <b>16 h 10</b> (RTO de 2 h).</p>
<ol class="must"><li>Déclarer, qualifier sur le critère de la fiche, faire activer par la décideuse, convoquer.</li><li>Obtenir d’Ondalis la confirmation d’isolement.</li><li>Promouvoir <code>sql-bil02</code>, démarrer l’application, basculer le DNS, vérifier par le nom.</li><li>Passer le stade en mode dégradé avant 15 h 30.</li><li>Informer clients et personnel par les canaux hors SI.</li><li>Rapprocher avec le PSP, consigner les mesures, décider le retour, clore.</li></ol>`),
  game('pick', 'Sous pression', 'Trois décisions de la cellule.', { rounds: [
    { p: '14 h 25. Un journaliste local appelle le standard de la boutique.', o: ['Le vendeur explique ce qu’il sait', 'Renvoi vers le porte-parole', 'Pas de réponse avant la fin de crise'], a: 1, w: 'Une seule voix : le porte-parole, avec les faits validés. Le silence total laisse la place aux rumeurs.' },
    { p: '14 h 40. Le pompier annonce un accès au bâtiment possible vers 19 h.', o: ['Attendre 19 h pour redémarrer le siège', 'Poursuivre le PRA au secours', 'Suspendre la bascule DNS'], a: 1, w: 'Le siège devra être requalifié (énergie, matériel, base resynchronisée) : son retour n’est pas une option avant le match.' },
    { p: '15 h 05. Le PSP signale trois paiements sans billet.', o: ['Rembourser immédiatement', 'Rapprocher, réémettre les billets', 'Ignorer, montant trop faible'], a: 1, w: 'Ce sont les ventes perdues par la réplication asynchrone : on les retrouve côté PSP et on réémet les billets. C’est le RPO, mesuré.' },
  ] }),
  quiz('Le tableau de reprise affiche un RTO mesuré de 19 min et un RPO de 2 s. Que consigner dans le compte rendu ?',
    ['Ces deux valeurs, telles que mesurées, avec les écarts aux objectifs', 'L’objectif de 2 h et de 15 min, puisqu’ils ont été tenus', 'Des valeurs arrondies à l’heure, plus lisibles pour la direction'],
    0, 'Le compte rendu consigne les <b>mesures</b> : elles alimentent les indicateurs et la revue de direction, et montrent la marge réelle. Recopier les objectifs efface l’information ; arrondir à l’heure rend la mesure inutilisable pour comparer deux exercices.'),
  mission(8, 'Conduis la crise : activation, isolement, bascule technique, stade, communication, rapprochement, compte rendu mesuré, retour à la normale et fin de crise.'),
  say('Lundi', `<p>Lundi matin, le RETEX à chaud a déjà eu lieu. Karim relit le compte rendu : dix-neuf minutes de service perdu au lieu de trois heures en mars, trois paiements rapprochés, des portes ouvertes à l’heure. Et trois actions, avec un nom et une date chacune.</p>
<p>« La prochaine fois, ce sera un rançongiciel, un mardi, pendant les vacances de Quentin. » Il sourit à moitié. Le programme 2027 est déjà prêt pour ça.</p>`),
  recap('Isolement confirmé avant toute promotion : jamais deux primaires.', 'La décision précède le geste ; les échéances métier pilotent l’ordre.', 'On consigne des mesures, pas des objectifs.', 'Le retour à la normale se décide sur critères, après rapprochement.'),
], [
  ['Quelle condition précède la promotion de la réplique lors d’un sinistre ?', 'La confirmation externe de l’isolement de l’ancien primaire (fencing).'],
  ['Comment mesurer le RPO réel après une bascule sur sinistre ?', 'En comparant la dernière transaction répliquée aux transactions connues ailleurs, par exemple le relevé du PSP.'],
  ['Pourquoi ne pas revenir au siège dès qu’il est accessible ?', 'Il faut d’abord le requalifier : énergie, matériel, base resynchronisée en réplique, puis une bascule planifiée.'],
  ['Qui prononce la fin de crise ?', 'La décideuse désignée, quand le service est stable, le rapprochement fait et le compte rendu consigné.'],
  ['Que consigne-t-on dans le compte rendu d’une activation ?', 'Les mesures réelles (RTO, RPO), les écarts aux objectifs et les actions d’amélioration datées.'],
]),
];
})(typeof window !== 'undefined' ? window : globalThis);

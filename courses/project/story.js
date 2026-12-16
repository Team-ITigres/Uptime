/* Uptime · Mener un projet d'infra — le cours. Règle d'or : aucune notion évaluée avant d'avoir été montrée ; try:true = pari sans pénalité.
   Les explorations montent la console « Projets IT Aurora » (id 'pj') et vérifient l'état réel ; les missions 3, 4, 6, 7 et 8 se jouent au terminal du bastion. */
(function (G) {
'use strict';
const PJ = G.PJ;
G.COURSE = {
  termBanner: 'bastion — projet BIL-DC : transfert de la billetterie vers le datacenter Ondalis',
  ach: [
    ['project-cadrage', 'Cadré', 'Faire valider une note de cadrage mesurable, un périmètre net et un RACI sans ambiguïté'],
    ['project-critique', 'Sur le chemin critique', 'Rendre un planning calculable, honnête et à l\'heure, et traiter les risques qui comptent'],
    ['project-terrain', 'Terrain préparé', 'Abaisser le TTL, pré-synchroniser les médias et ouvrir la base cible, tout au terminal'],
    ['project-repetition', 'Chronométré', 'Répéter la migration de la base et l\'aller-retour DNS, mesures à l\'appui'],
    ['project-gonogo', 'Décision éclairée', 'Faire décider un GO sur un runbook minuté, un retour arrière testé et des critères démontrés'],
    ['project-nuit', 'Nuit blanche', 'Geler, copier, restaurer et basculer la billetterie sans perdre une commande'],
    ['project-retour', 'Demi-tour maîtrisé', 'Revenir en arrière proprement, preuves conservées, bien avant le point de non-retour'],
    ['project-boss', 'Projet livré', 'Réussir la seconde nuit, faire signer le PV et publier un bilan sans blâme'],
  ],
  missionAch: { 'project-1': 'project-cadrage', 'project-2': 'project-critique', 'project-3': 'project-terrain', 'project-4': 'project-repetition', 'project-5': 'project-gonogo', 'project-6': 'project-nuit', 'project-7': 'project-retour', 'project-8': 'project-boss' },
};
const say = (t, b) => ({ k: 'say', t, b });
const quiz = (q, o, a, e, x = {}) => ({ k: 'quiz', q, o, a, e, ...x });
const game = (g, t, b, opts = {}) => ({ k: 'game', g, t, b, opts });
const mission = (lab, t, b) => ({ k: 'mission', lab, t, b });
const recap = pts => ({ k: 'recap', pts });
const explore = (lab, t, b, goal, c) => ({ k: 'explore', lab, console: 'pj', t, b, goal: { t: goal, c } });
const route = L => (L.ui && L.ui.route) || '';

G.CHAPTERS = [
// =================================================================== 0
{ id: 'c0', name: 'Prologue', title: 'La salle du stade', mins: 10,
  pitch: 'La salle technique du stade sera mise hors tension le 1er février. La billetterie y tourne encore. C\'est ton projet.',
  learn: ['Ce qui distingue un projet de l\'exploitation courante', 'Le triangle délai, coût, périmètre', 'Le fil rouge du cours : le projet BIL-DC', 'Se repérer dans l\'outil Projets IT'],
  scenes: [
  say('Mardi 1er décembre 2026, 8 h 40', `<p>Karim t'attend devant la machine à café, un plan du stade à la main. « Les tribunes Nord et Est sont rénovées à partir de février. Le chantier coupe l'électricité de la salle technique le <b>1<sup>er</sup> février</b>. Tout ce qui tourne là-dedans doit être parti avant. »</p><p>Dans cette salle : deux VM sur un Proxmox vieillissant, <code>bil-app01</code> et <code>bil-db01</code>. La billetterie en ligne. 61 000 commandes, 59 Go de billets PDF, des ventes toutes les minutes, des pics avant chaque match.</p><p>« Ondalis héberge déjà le site vitrine, on a de la place dans leur datacenter. Tu prends le projet. Tu es chef de projet <i>et</i> responsable technique. Premier comité le 9. »</p>`),
  quiz(`À ton avis, qu'est-ce qui fait le plus souvent échouer une migration de ce type ?`,
    [`Une version du système d'exploitation de la cible différente de celle de la source`, `Une bande passante insuffisante entre les deux sites le soir de la bascule`, `Une dépendance oubliée ou un retour arrière jamais préparé, découverts pendant la nuit`],
    2,
    `Les retours d'expérience convergent : ce qui casse une migration, c'est rarement la technique pure, que l'on teste. C'est <b>ce que l'on n'a pas inventorié</b> (un flux vers un partenaire, une tâche planifiée, un certificat) et <b>l'absence de plan B</b> quand le problème surgit à 2 h du matin. Une version d'OS différente se voit dès l'installation ; un débit trop faible se mesure en répétition. Ce cours est construit autour de ces deux angles morts.`,
    { try: true }),
  say('Un projet, pas une intervention', `<p>Changer un disque est une intervention. Transférer une billetterie de site est un <b>projet</b> : un objectif unique, une date de fin, un budget, plusieurs équipes, des risques, et une organisation temporaire qui disparaît une fois le résultat livré.</p><div class="idgrid"><div><b>Délai</b><span>Une date butoir imposée de l'extérieur : le chantier du stade.</span></div><div><b>Coût</b><span>Un budget voté, une provision pour les aléas, des jours d'ingénieur facturés.</span></div><div><b>Périmètre</b><span>Ce qui est livré, et surtout ce qui ne l'est pas.</span></div></div><p>Ces trois contraintes sont liées : réduire le délai coûte de l'argent ou du périmètre. Le travail du chef de projet consiste à rendre ces arbitrages visibles, et à les faire trancher par la bonne personne.</p>`),
  game('sort', 'Projet ou exploitation ?', 'Range chaque activité dans la bonne colonne.', { cats: ['Projet', 'Exploitation courante'], items: [
    ['Transférer la billetterie vers un autre datacenter avant le 1er février', 0, 'Objectif unique, date de fin, équipe temporaire : c\'est un projet.'],
    ['Appliquer les correctifs de sécurité mensuels sur bil-app01', 1, 'Récurrent, procédure connue : c\'est du maintien en condition opérationnelle.'],
    ['Remplacer le cœur de réseau du siège par une nouvelle génération', 0, 'Investissement ponctuel, plusieurs lots, une bascule : un projet.'],
    ['Traiter les tickets du Service Desk', 1, 'Flux continu, sans date de fin : exploitation.'],
    ['Renouveler le certificat TLS de la billetterie', 1, 'Geste périodique, automatisable : exploitation.'],
    ['Déployer Intune sur les 400 postes', 0, 'Un résultat, un calendrier, un budget : projet.'],
  ] }),
  say('Le projet BIL-DC', `<p>Le projet porte un code : <b>BIL-DC</b>. Tout au long du cours, tu le mènes de la note de cadrage au bilan.</p><div class="duo"><div><h4>Source (stade)</h4><p><code>bil-app01</code> 10.10.20.11 (public 203.0.113.20) et <code>bil-db01</code> 10.10.20.12, VM 121 et 122 sur <code>pve-stade</code>. PostgreSQL 16, nginx, application Python.</p></div><div><h4>Cible (Ondalis)</h4><p><code>bil-app11</code> 10.30.20.11 (public 198.51.100.20, sortie 198.51.100.21) et <code>bil-db11</code> 10.30.20.12, VM 221 et 222 sur <code>pve-dc1</code>.</p></div></div><p>Deux outils. L'outil de gestion de projet <b>Projets IT</b>, organisé par phase : <i>Cadrer, Planifier, Décider, Basculer, Clore</i>. Et le <b>terminal du bastion</b>, d'où tu touches les vrais serveurs : DNS, rsync, PostgreSQL, systemd, Proxmox. Les deux lisent le même monde : une étape du runbook se coche toute seule quand l'infrastructure la constate.</p>`),
  explore('project-1', 'Première visite', 'L\'outil s\'ouvre sur la note de cadrage du projet. Fais le tour du menu : chaque phase a ses écrans.', 'Ouvre l\'inventaire des flux (phase « Cadrer »)', L => route(L) === 'flux'),
  quiz(`Karim te demande de « tenir le 1<sup>er</sup> février coûte que coûte ». Dans le triangle délai, coût, périmètre, que fixe-t-il réellement ?`,
    [`Le délai, ce qui rend le coût et le périmètre les variables d'ajustement à négocier`, `Le périmètre, puisque toute la billetterie devra avoir déménagé à cette date`, `Le coût, car un report de date entraînerait mécaniquement un surcoût`],
    0,
    `La date est imposée par le chantier : c'est le sommet fixe du triangle. Les deux autres deviennent les leviers : mettre plus de moyens (coût) ou retirer du contenu (périmètre). Le périmètre n'est pas fixé par cette phrase : on pourrait très bien décider de laisser l'outil de statistiques pour plus tard. Et un report coûterait de l'argent, mais ce n'est pas ce que Karim a figé : il a figé la date.`),
  recap(['Un projet a un objectif unique, une date de fin et une organisation temporaire', 'Délai, coût et périmètre se tiennent : en fixer un fait bouger les autres', 'BIL-DC : bil-app01/bil-db01 (stade) vers bil-app11/bil-db11 (Ondalis) avant le 1er février', 'L\'outil Projets IT et le terminal du bastion lisent le même état']),
  ],
  cards: [
    ['Qu\'est-ce qui distingue un projet de l\'exploitation courante ?', 'Un objectif unique, une date de fin, un budget dédié et une organisation temporaire qui disparaît une fois le résultat livré.'],
    ['Quels sont les trois sommets du triangle d\'un projet ?', 'Délai, coût, périmètre (on y ajoute souvent la qualité) : agir sur l\'un fait bouger les autres.'],
    ['Pourquoi BIL-DC a-t-il une date butoir non négociable ?', 'La salle technique du stade est mise hors tension le 1er février 2027 pour les travaux des tribunes.'],
    ['Quelles sont les causes d\'échec les plus fréquentes d\'une migration ?', 'Une dépendance non inventoriée et l\'absence de retour arrière préparé, découvertes pendant la nuit de bascule.'],
    ['Quelles machines constituent la cible de BIL-DC ?', 'bil-app11 (10.30.20.11, public 198.51.100.20) et bil-db11 (10.30.20.12), VM 221 et 222 sur pve-dc1 chez Ondalis.'],
  ] },

// =================================================================== 1
{ id: 'c1', name: 'Chapitre 1', title: 'Cadrer avant d\'agir', mins: 30,
  pitch: 'Une note de cadrage répond à cinq questions. Si l\'une reste floue, elle reviendra la nuit de la bascule.',
  learn: ['Les cinq questions d\'une note de cadrage', 'Écrire des objectifs mesurables (SMART)', 'Tracer un périmètre et, surtout, un hors périmètre', 'Distinguer contraintes et hypothèses'],
  scenes: [
  say('Cinq questions', `<p>La note de cadrage est le premier livrable d'un projet. Deux pages suffisent, à condition de répondre à cinq questions :</p><ol class="must"><li><b>Pourquoi ?</b> Le contexte et l'enjeu : la salle ferme, la billetterie est le canal de vente principal.</li><li><b>Quoi ?</b> Les objectifs, mesurables.</li><li><b>Jusqu'où ?</b> Le périmètre, et le hors périmètre écrit noir sur blanc.</li><li><b>Avec quoi ?</b> Les contraintes : date, budget, fenêtre d'interruption acceptable.</li><li><b>Qui ?</b> Les parties prenantes et qui décide de quoi.</li></ol><p>Elle est <b>validée par le sponsor</b> avant d'engager la moindre dépense. C'est elle qu'on ressort quand quelqu'un demande, en janvier, « et on ne pourrait pas en profiter pour… ».</p>`),
  quiz(`Parmi ces formulations, laquelle ferait un objectif de projet exploitable ?`,
    [`Garantir une billetterie performante, sécurisée et pérenne après le déménagement`, `Interrompre la vente en ligne au plus 4 heures, de nuit, hors veille de match`, `Mener le déménagement de la billetterie dans les meilleures conditions possibles`],
    1,
    `Seule la deuxième se vérifie : une durée maximale, un moment, une exclusion. Le lendemain de la bascule, on peut dire « atteint » ou « pas atteint » sans débat. « Performante, sécurisée et pérenne » sonne bien mais n'a ni seuil ni mesure. « Dans les meilleures conditions » ne contraint rien : personne ne visera les pires.`,
    { try: true }),
  say('Objectifs SMART', `<p>Un objectif utile est <b>S</b>pécifique, <b>M</b>esurable, <b>A</b>tteignable, <b>R</b>éaliste et <b>T</b>emporellement défini. Le test pratique : à une date donnée, peut-on dire « atteint » sans débat ?</p><pre class="cfgx"><span class="ok">O1</span> Transférer application, base et médias chez Ondalis avant le 31/01/2027
<span class="ok">O2</span> Interruption de la vente ≤ 4 h, de nuit, hors veille de match
<span class="ok">O3</span> Zéro commande perdue : comptages identiques source/cible avant réouverture
<span class="ko">O4</span> Moderniser l'infrastructure                      <span class="cm"># aucun seuil</span>
<span class="ko">O6</span> Passer à PostgreSQL 17 et refondre le site en même temps   <span class="cm"># 2 projets de plus</span></pre><p>Le piège le plus coûteux est O6 : « tant qu'on y est ». Changer de datacenter, de version de base et de site <b>la même nuit</b>, c'est s'interdire de savoir lequel des trois a provoqué l'incident.</p>`),
  game('sort', 'Objectif ou vœu pieux ?', 'Classe chaque proposition entendue en réunion.', { cats: ['Objectif mesurable', 'Vœu pieux ou hors sujet'], items: [
    ['Comptages des 7 tables identiques entre source et cible avant la réouverture', 0, 'Une mesure précise, un moment précis : vérifiable.'],
    ['Rendre la billetterie plus moderne', 1, 'Moderne par rapport à quoi ? Aucun critère.'],
    ['Billetterie servie par le datacenter Ondalis au plus tard le 31 janvier 2027', 0, 'Résultat observable et échéance.'],
    ['Profiter de la migration pour changer de moteur de paiement', 1, 'Un second projet greffé sur le premier : hors sujet.'],
    ['Réouverture des ventes avant 3 h la nuit de bascule', 0, 'Une heure limite, constatable.'],
    ['Faire en sorte que tout le monde soit content', 1, 'Ni mesurable ni décidable.'],
  ] }),
  say('Le périmètre, et ce qui n\'en est pas', `<p>Le périmètre liste ce que le projet livre. Le <b>hors périmètre</b> liste ce qu'il ne livre pas, explicitement : c'est lui qui protège le projet des ajouts silencieux.</p><div class="duo"><div><h4>Dans le périmètre</h4><p>Application et base, médias, flux d'export vers le contrôle d'accès, déclaration de la nouvelle adresse au prestataire de paiement, repointage de l'outil de statistiques.</p></div><div><h4>Hors périmètre</h4><p>Refonte graphique, montée de version majeure de PostgreSQL, messagerie, démontage physique de la salle (projet travaux).</p></div></div><div class="tip">Les dépendances sont dans le périmètre : si on oublie le flux vers les tourniquets, les billets vendus après la bascule ne passeront pas le contrôle d'accès. Une migration qui « marche » mais casse un voisin n'est pas réussie.</div>`),
  quiz(`Thomas, propriétaire métier de la billetterie, demande d'ajouter « la refonte du tunnel de paiement » au projet BIL-DC. Que fais-tu ?`,
    [`L'ajouter au périmètre, puisque le métier en a besoin et que l'équipe sera déjà mobilisée`, `Refuser sans discussion : la note de cadrage est validée et ne peut plus bouger`, `L'inscrire hors périmètre, et proposer un projet distinct après la bascule, arbitré par le sponsor`],
    2,
    `Le besoin est légitime, mais le greffer sur une migration double le risque de la nuit de bascule : deux changements, deux sources d'incident. On l'inscrit <b>hors périmètre</b> et on le renvoie vers une décision du sponsor, sous forme de projet à part. L'ajouter sans arbitrage est le scénario classique de la dérive de périmètre. Le refuser sèchement est une erreur inverse : une note de cadrage peut évoluer, mais par une décision tracée, pas par un « non » de principe.`),
  explore('project-1', 'Les objectifs du brouillon', 'Le brouillon de la note a été rempli à la hâte. Ouvre « Note de cadrage » et fais le tri.', 'Retiens les trois objectifs mesurables, et eux seuls', L => PJ.OBJ.every(([id, , ok]) => !!L.pj.cad.obj[id] === ok)),
  say('Contraintes et hypothèses', `<p>Une <b>contrainte</b> est imposée : on ne la discute pas, on la respecte. Une <b>hypothèse</b> est un fait que l'on tient pour vrai sans l'avoir vérifié : elle doit être écrite, parce qu'elle peut se révéler fausse.</p><div class="idgrid"><div><b>Contrainte</b><span>Mise hors tension le 1<sup>er</sup> février. 4 heures d'interruption au plus. 38 000 € HT.</span></div><div><b>Hypothèse</b><span>Ondalis livre les VM le 4 janvier. Le prestataire de paiement accepte une nouvelle adresse sous 48 h.</span></div></div><p>Chaque hypothèse importante devient un <b>risque</b> au registre : « et si Ondalis livrait en retard ? ». Tu verras au chapitre 9 ce que coûte une hypothèse non vérifiée sur un partenaire.</p>`),
  quiz(`« Le prestataire de paiement autorisera la nouvelle adresse IP sous 48 heures. » Dans la note de cadrage, c'est :`,
    [`Une hypothèse, à vérifier auprès du prestataire et à suivre comme un risque`, `Une contrainte, puisqu'elle s'impose au projet et qu'on ne peut pas la négocier`, `Un objectif, puisque le projet doit obtenir cette autorisation pour réussir`],
    0,
    `C'est un fait supposé, pas vérifié : une <b>hypothèse</b>. Elle se confirme par écrit auprès du prestataire et entre au registre des risques. Une contrainte, elle, est connue et certaine (la date de mise hors tension). Ce n'est pas non plus un objectif : obtenir l'autorisation est un moyen, pas le résultat attendu par le sponsor.`),
  recap(['La note de cadrage répond à : pourquoi, quoi, jusqu\'où, avec quoi, qui', 'Un objectif se vérifie sans débat : seuil, mesure, échéance', 'Le hors périmètre écrit protège des ajouts silencieux', 'Une hypothèse non vérifiée devient un risque au registre']),
  ],
  cards: [
    ['Quelles sont les cinq questions d\'une note de cadrage ?', 'Pourquoi (contexte), quoi (objectifs), jusqu\'où (périmètre et hors périmètre), avec quoi (contraintes), qui (parties prenantes et gouvernance).'],
    ['Que signifie SMART ?', 'Spécifique, mesurable, atteignable, réaliste, temporellement défini.'],
    ['Pourquoi écrire un hors périmètre explicite ?', 'Pour protéger le projet des ajouts silencieux (« tant qu\'on y est ») qui multiplient les risques.'],
    ['Pourquoi ne pas changer de version de PostgreSQL pendant la migration ?', 'Deux changements la même nuit empêchent d\'attribuer un incident à sa cause, et doublent le risque.'],
    ['Quelle différence entre contrainte et hypothèse ?', 'La contrainte est imposée et certaine ; l\'hypothèse est supposée vraie sans vérification et doit être suivie comme un risque.'],
    ['Qui valide la note de cadrage ?', 'Le sponsor, avant tout engagement de dépense.'],
  ] },

// =================================================================== 2
{ id: 'c2', name: 'Chapitre 2', title: 'Qui décide quoi', mins: 35,
  pitch: 'Un projet échoue rarement faute de compétences. Il échoue quand personne ne sait qui tranche.',
  learn: ['Recenser les parties prenantes et les placer sur la grille influence/intérêt', 'Construire une matrice RACI exploitable', 'Comprendre la gouvernance : sponsor, comité de pilotage, chef de projet', 'Faire valider un cadrage complet'],
  scenes: [
  say('Les parties prenantes', `<p>Une partie prenante est toute personne ou organisation qui peut influencer le projet, ou qui en subira les effets. On les recense, puis on les place sur deux axes : leur <b>influence</b> (peuvent-elles bloquer ?) et leur <b>intérêt</b> (sont-elles concernées ?).</p><div class="idgrid"><div><b>Gérer étroitement</b><span>Influence forte, intérêt fort : Karim, Thomas, Ondalis, le prestataire du contrôle d'accès.</span></div><div><b>Satisfaire</b><span>Influence forte, intérêt faible : la DAF, le prestataire de paiement.</span></div><div><b>Informer</b><span>Influence faible, intérêt fort : les clients, le Service Desk.</span></div><div><b>Surveiller</b><span>Influence et intérêt faibles : on garde un œil, sans plus.</span></div></div><p>Cette grille (dite de Mendelow) dit où mettre son temps. On ne « gère étroitement » pas tout le monde ; on n'oublie personne qui peut bloquer.</p>`),
  game('match', 'Chacun sa stratégie', 'Associe chaque partie prenante à la stratégie qui lui convient.', { pairs: [
    ['Monetis, prestataire de paiement : peut bloquer, se soucie peu du projet', 'Satisfaire'],
    ['Clients et abonnés : subissent la coupure, ne la décident pas', 'Informer'],
    ['Thomas, propriétaire métier de la billetterie', 'Gérer étroitement'],
    ['Agence événementielle du club, sans lien avec la billetterie en ligne', 'Surveiller'],
  ] }),
  say('La matrice RACI', `<p>Pour chaque activité, la matrice RACI dit qui fait quoi :</p><div class="idgrid"><div><b>R — réalise</b><span>Fait le travail. Il peut y en avoir plusieurs.</span></div><div><b>A — rend des comptes</b><span>Tranche et assume. <b>Une seule personne</b> par activité.</span></div><div><b>C — consulté</b><span>Donne son avis avant la décision.</span></div><div><b>I — informé</b><span>Est prévenu après.</span></div></div><p>Deux règles évitent l'essentiel des drames. <b>Une seule « A »</b> : deux personnes qui « décident » ensemble, c'est une décision qui ne sera pas prise à 2 h du matin. Et <b>l'autorité ne se délègue pas à un prestataire</b> : Ondalis réalise l'installation, mais c'est Aurora qui en rend compte.</p>`),
  quiz(`Dans le brouillon du RACI, la ligne « Décider du GO/NO-GO » porte « A » pour Karim et « A » pour toi. Quel est le risque concret ?`,
    [`Aucun : deux validations successives renforcent la sécurité d'une décision aussi importante`, `Qu'au moment de décider, chacun attende l'autre, ou que vous tranchiez différemment`, `Que la matrice soit jugée incomplète faute de personne marquée « R » sur cette ligne`],
    1,
    `Deux « A » sur une ligne, c'est l'ambiguïté garantie : chacun peut attendre l'autre, ou les deux peuvent trancher en sens contraire. Le GO/NO-GO engage l'entreprise : il revient au sponsor, Karim, et toi tu es consulté (C). Les « validations successives » se modélisent autrement (C puis A), pas par deux A. Quant au « R », Karim peut être A/R sur une décision : ce n'est pas le problème de cette ligne.`),
  game('pjRaci', 'Corriger le RACI', 'Rends chaque ligne exploitable : une seule A, et au moins un R.', { people: [['karim', 'Karim'], ['moi', 'Toi'], ['sofiane', 'Sofiane'], ['lea', 'Léa'], ['thomas', 'Thomas'], ['ondalis', 'Ondalis']], rows: [
    { t: 'Installer l\'infrastructure cible', a: 'moi', w: 'l\'autorité reste chez Aurora : toi en A, Ondalis en R.' },
    { t: 'Migrer la base de données', a: 'moi', w: 'tu en rends compte, Sofiane réalise.' },
    { t: 'Prononcer la recette fonctionnelle', a: 'thomas', w: 'la recette est prononcée par le métier : Thomas en A, Léa en R.' },
    { t: 'Décider du GO/NO-GO', a: 'karim', selfR: true, w: 'le sponsor tranche : Karim en A.' },
  ] }),
  say('La gouvernance du projet', `<p>Trois instances suffisent pour un projet de cette taille :</p><ol class="must"><li><b>Le sponsor</b> (Karim) : porte le projet devant la direction, arbitre délai, coût et périmètre, décide du GO/NO-GO.</li><li><b>Le comité de pilotage</b> : sponsor, métier (Thomas), DAF (Claire) si le budget bouge, chef de projet. Il se réunit aux jalons et tranche sur des chiffres.</li><li><b>Le comité de projet</b> : l'équipe (toi, Quentin, Sofiane, Léa, Ondalis), chaque semaine, pour l'avancement et les problèmes.</li></ol><p>Le chef de projet prépare les décisions ; il ne les prend pas à la place du sponsor. Son talent, c'est de les rendre faciles à prendre : options chiffrées, recommandation, conséquences.</p>`),
  quiz(`L'estimation de coût dépasse le budget voté. Qui doit trancher entre mobiliser la provision, réduire le périmètre ou demander une rallonge ?`,
    [`Le chef de projet seul, puisqu'il connaît mieux que quiconque le détail des chiffres du projet`, `Le prestataire Ondalis, puisque l'essentiel du dépassement vient de ses jours d'ingénieur`, `Le comité de pilotage, sur proposition chiffrée du chef de projet`],
    2,
    `Un arbitrage entre coût, périmètre et délai engage l'entreprise : il revient au <b>comité de pilotage</b> (et donc au sponsor), sur une proposition chiffrée que tu prépares. Le chef de projet qui tranche seul sort de son rôle, même avec les meilleurs chiffres. Le prestataire est une partie prenante à consulter sur son devis, pas un décideur du projet.`),
  mission('project-1', 'Mission 1 : une note de cadrage qui tient debout', 'Objectifs, périmètre, contraintes, parties prenantes, RACI : fais valider le cadrage par Karim.'),
  recap(['La grille influence/intérêt donne une stratégie par partie prenante', 'RACI : une seule A par activité, au moins un R, autorité gardée chez Aurora', 'Le sponsor tranche, le comité de pilotage arbitre, le chef de projet prépare', 'La note de cadrage n\'est validée qu\'avec un RACI cohérent']),
  ],
  cards: [
    ['Que signifient les lettres R, A, C, I ?', 'R réalise, A rend des comptes et tranche, C est consulté avant, I est informé après.'],
    ['Combien de « A » par activité dans un RACI ?', 'Une seule : deux personnes « A », c\'est une décision ambiguë.'],
    ['Quelle stratégie pour une partie prenante à forte influence et faible intérêt ?', 'Satisfaire : la tenir informée de ce qui la concerne, sans la noyer.'],
    ['Qui prononce la recette fonctionnelle ?', 'Le métier, propriétaire du service (ici Thomas), sur la base des tests réalisés.'],
    ['Quel est le rôle du comité de pilotage ?', 'Arbitrer délai, coût et périmètre aux jalons, sur des données préparées par le chef de projet.'],
    ['Pourquoi ne pas mettre un prestataire en « A » ?', 'L\'autorité et la responsabilité vis-à-vis de l\'entreprise ne se délèguent pas : le prestataire réalise (R), Aurora rend des comptes (A).'],
  ] },

// =================================================================== 3
{ id: 'c3', name: 'Chapitre 3', title: 'Découper et ordonner', mins: 35,
  pitch: 'Un planning n\'est pas une liste de dates : c\'est un réseau de dépendances dont un seul chemin décide de la date de fin.',
  learn: ['Découper un projet en lots et en tâches', 'Poser des dépendances et des jalons', 'Calculer le chemin critique et les marges', 'Gagner du temps sans tricher sur les durées'],
  scenes: [
  say('Lots, tâches, jalons', `<p>On découpe le projet en <b>lots</b> (pilotage, infrastructure cible, migration, bascule), puis chaque lot en <b>tâches</b> qui produisent un livrable. Une tâche a une durée estimée par ceux qui la feront, jamais imposée par le planning.</p><p>Les <b>jalons</b> sont des tâches de durée nulle qui marquent un point de passage : cadrage validé, comité GO/NO-GO, nuit de bascule. Ce sont eux que le sponsor regarde.</p><div class="tip">Une durée qu'on « réduit » au planning sans rien changer au travail n'a pas raccourci le projet : elle a seulement rendu le planning faux.</div>`),
  game('order', 'Dans quel ordre ?', 'Remets les grandes étapes du projet BIL-DC dans l\'ordre logique.', { items: ['Valider la note de cadrage', 'Commander les VM chez Ondalis', 'Installer le socle et ouvrir les flux', 'Pré-synchroniser les médias', 'Répéter la migration, chronomètre en main', 'Tenir le comité GO/NO-GO', 'Mener la nuit de bascule', 'Hypercare, puis bilan et clôture'] }),
  quiz(`La pré-synchronisation des médias dure 1 jour et ne peut commencer qu'après l'ouverture des flux. Les flux prennent 4 jours. Si l'ouverture des flux prend 2 jours de retard, que se passe-t-il pour la date de fin du projet ?`,
    [`Ça dépend : si ces tâches sont sur le chemin critique, la fin recule de 2 jours, sinon leur marge peut l'absorber`, `Elle recule forcément de 2 jours, puisque la pré-synchronisation attend l'ouverture des flux`, `Rien, puisque la pré-synchronisation ne dure qu'une seule journée de travail`],
    0,
    `Tout dépend de la <b>marge</b> de ces tâches. Si elles sont sur le chemin critique (marge nulle), chaque jour de retard se reporte sur la date de fin. Si elles ont de la marge, le retard est absorbé jusqu'à épuisement de celle-ci. C'est précisément ce que la méthode du chemin critique permet de calculer, et ce que la suite du chapitre explique.`,
    { try: true }),
  say('Le chemin critique', `<p>La méthode du chemin critique calcule, pour chaque tâche :</p><ol class="must"><li>Les dates <b>au plus tôt</b>, en avançant depuis le début : une tâche commence quand tous ses prédécesseurs sont finis.</li><li>Les dates <b>au plus tard</b>, en reculant depuis la fin : jusqu'à quand peut-on la commencer sans retarder le projet ?</li><li>La <b>marge totale</b> = début au plus tard − début au plus tôt.</li></ol><p>Les tâches à marge nulle forment le <b>chemin critique</b> : tout retard s'y reporte sur la date de fin. Pour gagner du temps, c'est là qu'il faut agir, et nulle part ailleurs.</p><pre class="cfgx">T3 Commande des VM (15 j) → T4 Socle (3 j) → T5 Flux (4 j) → T6 Pré-synchro (1 j) → T7 Répétition (1 j) → T10 GO/NO-GO
<span class="cm"># 24 jours ouvrés : GO/NO-GO le 11 janvier, deux jours trop tard</span></pre>`),
  game('pjCpm', 'Trouve le chemin critique', 'Sélectionne les tâches à marge nulle, puis donne la durée totale.', { tasks: [
    ['A', 'Commande VM', 5, []], ['B', 'Inventaire', 3, []], ['C', 'Socle', 3, ['A']], ['D', 'Flux réseau', 4, ['A']], ['E', 'Pré-synchro', 1, ['C', 'D']], ['F', 'Runbook', 2, ['B']], ['G', 'Répétition', 1, ['E']], ['H', 'GO/NO-GO', 0, ['F', 'G']],
  ] }),
  say('Gagner du temps honnêtement', `<p>Le comité GO/NO-GO doit se tenir le 7 janvier au plus tard. Le planning dit 11 janvier. Trois leviers légitimes :</p><div class="idgrid"><div><b>Supprimer un lien artificiel</b><span>Les flux réseau dépendent des VM livrées, pas du socle logiciel installé : T5 peut démarrer en même temps que T4. C'est le <i>chevauchement</i> (fast-tracking).</span></div><div><b>Ajouter des moyens</b><span>Payer Ondalis pour une livraison accélérée : le coût monte (compression).</span></div><div><b>Réduire le contenu</b><span>Sortir un élément du périmètre de la première nuit : décision du sponsor.</span></div></div><p>Le levier interdit : raccourcir une durée sur le papier. Le délai de livraison d'Ondalis est contractuel ; l'écrire à 10 jours au lieu de 15 ne livrera pas les VM plus tôt.</p>`),
  explore('project-2', 'Le chemin critique du projet', 'Le planning importé du tableur contient une dépendance circulaire. Commence par afficher le chemin critique pour comprendre où se joue la date.', 'Affiche le chemin critique dans le planning', L => !!L.pj.ui.crit),
  quiz(`Une tâche a une marge totale de 3 jours. Ondalis te propose de l'accélérer de 2 jours moyennant 1 500 €. Est-ce utile pour avancer le comité GO/NO-GO ?`,
    [`Oui, car chaque jour gagné sur une tâche du projet rapproche mécaniquement la date du comité`, `Non : elle n'est pas sur le chemin critique, la gagner ne change pas la date du comité`, `Oui, à condition de l'accélérer de trois jours pleins pour consommer exactement toute sa marge`],
    1,
    `Avec 3 jours de marge, cette tâche n'est pas critique : la raccourcir ne déplace pas la date du jalon, qui dépend uniquement du chemin à marge nulle. Les 1 500 € seraient dépensés pour rien. Les autres réponses supposent que toutes les tâches pèsent sur la fin, ce qui est exactement l'erreur que la méthode du chemin critique évite.`),
  recap(['Lots, tâches avec livrables, jalons de durée nulle', 'Le chemin critique (marge nulle) fixe la date de fin', 'Pour gagner du temps : supprimer un lien artificiel, ajouter des moyens, réduire le contenu', 'Raccourcir une durée sur le papier rend le planning faux, pas le projet plus court']),
  ],
  cards: [
    ['Qu\'est-ce que le chemin critique ?', 'La suite de tâches à marge totale nulle : tout retard sur l\'une d\'elles retarde la fin du projet.'],
    ['Comment calcule-t-on la marge totale d\'une tâche ?', 'Date de début au plus tard moins date de début au plus tôt.'],
    ['Qu\'est-ce qu\'un jalon ?', 'Une tâche de durée nulle qui marque un point de passage contrôlé (cadrage validé, GO/NO-GO, bascule).'],
    ['Qu\'est-ce que le chevauchement (fast-tracking) ?', 'Faire en parallèle des tâches qu\'on enchaînait inutilement, en supprimant une dépendance qui n\'était pas réelle.'],
    ['Pourquoi accélérer une tâche non critique ne sert-il à rien ?', 'Sa marge absorbe déjà la différence : la date de fin dépend uniquement du chemin critique.'],
  ] },

// =================================================================== 4
{ id: 'c4', name: 'Chapitre 4', title: 'Risques, budget et charge', mins: 40,
  pitch: 'Le registre des risques est l\'endroit où l\'on écrit à l\'avance ce qui va mal se passer. Le budget dit ce que cela coûtera.',
  learn: ['Coter un risque par probabilité et impact', 'Choisir une stratégie : éviter, réduire, transférer, accepter', 'Calculer l\'estimation à terminaison à partir du reste à faire', 'Arbitrer un dépassement avec la provision pour risques'],
  scenes: [
  say('Le registre des risques', `<p>Un risque est un événement incertain qui, s'il survient, affecte un objectif. On le décrit en trois temps : <b>cause</b> → <b>événement</b> → <b>conséquence</b>. « TTL de 3 600 s » (cause) → « les résolveurs servent l'ancienne adresse après la bascule » (événement) → « des clients restent sur la page de maintenance » (conséquence).</p><p>On le cote : <b>probabilité</b> et <b>impact</b> de 1 à 5, criticité = produit des deux. À partir de 12, il exige une parade, un propriétaire nommé et une stratégie :</p><div class="idgrid"><div><b>Éviter</b><span>Supprimer la cause : ne pas basculer la veille d'un match.</span></div><div><b>Réduire</b><span>Baisser la probabilité ou l'impact : répéter, tester, abaisser le TTL.</span></div><div><b>Transférer</b><span>Le faire porter par un tiers : pénalités au contrat, assurance.</span></div><div><b>Accepter</b><span>Seulement pour un risque faible, en connaissance de cause.</span></div></div>`),
  game('pjHeat', 'Coter comme en comité', 'Pour chaque risque, choisis probabilité, impact, puis stratégie.', { rounds: [
    { t: 'Restauration de la base plus longue que la fenêtre', d: 'La restauration de 11 Go n\'a jamais été chronométrée ; une seule tentative possible par nuit.', p: [3, 4], i: [5, 5], s: 'Réduire', w: 'Impact maximal (fenêtre dépassée, ventes perdues) ; on le réduit en répétant chronomètre en main et en restaurant en parallèle.' },
    { t: 'Bascule la veille d\'un match à domicile', d: 'Le calendrier de janvier est chargé ; un samedi sur deux précède un match.', p: [3, 4], i: [5, 5], s: 'Éviter', w: 'On supprime la cause : les nuits de bascule sont choisies hors veille de match.' },
    { t: 'Dommages causés par une erreur d\'exploitation de l\'hébergeur', d: 'Une fausse manœuvre d\'Ondalis sur le stockage pourrait endommager les VM ; l\'événement est rare, ses conséquences financières lourdes.', p: [1, 2], i: [4, 5], s: 'Transférer', w: 'On fait porter l\'impact financier par le contrat : clause de responsabilité de l\'hébergeur, assurance. La sauvegarde reste la parade technique.' },
    { t: 'Coupure d\'électricité du datacenter Ondalis pendant la nuit', d: 'Site certifié, double alimentation, groupe électrogène testé chaque mois.', p: [1, 1], i: [4, 5], s: 'Accepter', w: 'Probabilité très faible, déjà traitée par l\'hébergeur : on l\'accepte en le sachant.' },
  ] }),
  quiz(`Le risque « flux tiers non testés (paiement, contrôle d'accès) » est coté probabilité 2, impact 4, et la parade prévue est « tester les flux sortants depuis la cible avant la bascule ». Qu'est-ce qui rendrait cette parade inefficace ?`,
    [`Que le test soit réalisé trop tôt, plusieurs jours avant la nuit de bascule`, `Que la probabilité réelle soit plus élevée que le 2 retenu par le comité`, `Que le test se contente d'un point de santé public au lieu d'un appel authentifié réel`],
    2,
    `Une parade vaut ce que vaut le test. Un point de santé public (<code>/health</code>) répond à tout le monde : il prouve que le réseau passe, pas que le partenaire accepte vos appels. Seul un appel authentifié, depuis la cible, avec le vrai jeton, contrôle la liste blanche d'adresses. Tester quelques jours avant est au contraire une bonne pratique (le temps de corriger). Une probabilité sous-cotée est un défaut de cotation, pas de parade.`),
  say('Budget et estimation à terminaison', `<p>Le budget est voté par lot. À chaque comité, on refait le point :</p><pre class="cfgx">EAC (estimation à terminaison) = consommé + reste à faire réestimé
Écart = EAC − budget</pre><p>Le <b>reste à faire</b> vient des équipes et des fournisseurs : Ondalis déclare 6 jours d'ingénieur restants à 780 €, soit 4 680 €. Il ne se calcule <b>jamais</b> par soustraction (« il reste 2 600 € au budget du lot, donc le reste à faire est de 2 600 € ») : ce serait supposer que le projet finira pile dans son budget.</p><div class="tip">Un budget réestimé honnêtement qui dépasse, c'est une information pour le comité. Un budget faussement à l'équilibre, c'est une mauvaise surprise reportée.</div>`),
  quiz(`Lot « Migration » : budget 11 500 €, consommé 8 900 €, Ondalis déclare 6 jours restants à 780 €. Quelle est l'estimation à terminaison du lot ?`,
    [`13 580 €, soit 8 900 € consommés plus 4 680 € de reste à faire déclaré`, `11 500 €, puisque le lot ne peut pas dépasser le budget qu'on lui a voté`, `16 180 €, en ajoutant les 4 680 € au budget initial plutôt qu'au consommé`],
    0,
    `EAC = consommé + reste à faire = 8 900 + 6 × 780 = 8 900 + 4 680 = <b>13 580 €</b>, soit 2 080 € de dépassement sur ce lot. Garder 11 500 € revient à ignorer la déclaration du fournisseur. Ajouter le reste à faire au budget (et non au consommé) compte deux fois ce qui a déjà été dépensé.`),
  say('Charge, provision et arbitrage', `<p>La <b>charge</b> s'exprime en jours-hommes ; multipliée par un taux journalier (450 € en interne, 780 € pour Ondalis), elle donne le coût. Quand l'EAC dépasse le budget, trois options s'offrent au comité :</p><ol class="must"><li><b>Mobiliser la provision pour risques</b>, votée avec le projet précisément pour cela (ici 3 800 €).</li><li><b>Réduire le périmètre</b> ou le service : moins d'hypercare, une répétition en moins. Souvent une fausse économie.</li><li><b>Demander un budget complémentaire</b>, si la provision ne suffit pas.</li></ol><p>La météo du comité suit les chiffres : <b>vert</b> dans le budget, <b>orange</b> pour un dépassement couvert par la provision, <b>rouge</b> quand il faut une décision nouvelle.</p>`),
  explore('project-2', 'Une parade qui marche', 'Le risque R7 (caches DNS) est élevé mais n\'a ni parade ni propriétaire. Ouvre le registre des risques.', 'Donne au risque R7 une parade efficace', L => { const r = L.pj.risks.find(x => x.id === 'R7'); return !!r && r.parade === 'TTL abaissé à 300 s au moins une journée avant la bascule'; }),
  mission('project-2', 'Mission 2 : un planning qui arrive à l\'heure', 'Rends le planning calculable et honnête, tiens le 7 janvier, réserve une nuit de repli et traite les risques élevés.'),
  recap(['Risque = cause, événement, conséquence ; criticité = probabilité × impact', 'Au-delà de 12 : stratégie active, parade efficace, propriétaire nommé', 'EAC = consommé + reste à faire réestimé, jamais par soustraction', 'Un dépassement se présente chiffré, avec une option, et la météo suit les chiffres']),
  ],
  cards: [
    ['Comment décrit-on un risque ?', 'En trois temps : cause, événement redouté, conséquence sur un objectif.'],
    ['Quelles sont les quatre stratégies face à un risque ?', 'Éviter, réduire, transférer, accepter.'],
    ['Que vaut l\'estimation à terminaison (EAC) ?', 'Le consommé plus le reste à faire réestimé par les équipes et les fournisseurs.'],
    ['À quoi sert la provision pour risques ?', 'À absorber les aléas identifiés, sur décision tracée du comité, sans redemander de budget.'],
    ['Quelle météo pour un dépassement couvert par la provision ?', 'Orange : écart maîtrisé, à expliquer au comité.'],
    ['Pourquoi un test de point de santé ne suffit-il pas pour un flux partenaire ?', 'Il ne passe ni l\'authentification ni la liste blanche : il prouve que le réseau passe, pas que le partenaire vous accepte.'],
  ] },

// =================================================================== 5
{ id: 'c5', name: 'Chapitre 5', title: 'Préparer le terrain', mins: 45,
  pitch: 'Tout ce qui peut se faire avant la nuit doit être fait avant la nuit : TTL, pré-synchronisation, base cible, flux.',
  learn: ['Inventorier les dépendances techniques d\'une application', 'Abaisser un TTL avec nsupdate et vérifier sur les serveurs faisant autorité', 'Pré-synchroniser des données avec rsync sans piège', 'Préparer la base cible : rôle, base, pg_hba.conf'],
  scenes: [
  say('L\'inventaire technique', `<p>Avant de déplacer une application, on liste tout ce qui lui parle et tout ce à quoi elle parle. Sur la source :</p><pre class="cfgx">ss -tnp                     <span class="cm"># connexions établies (qui parle à qui)</span>
ss -tlnp                    <span class="cm"># ports en écoute</span>
systemctl list-timers       <span class="cm"># tâches planifiées (export vers les tourniquets)</span>
sudo cat /etc/billetterie/app.env   <span class="cm"># hôtes, URL de partenaires, fichiers de jetons</span></pre><p>Résultat pour la billetterie : la base, le prestataire de paiement (avec liste blanche d'adresses), l'export SFTP vers le contrôle d'accès, le relais de courriel, l'outil de statistiques. Chaque flux reçoit un <b>test</b> qui le prouve depuis la cible.</p>`),
  quiz(`L'inventaire révèle que le prestataire de paiement filtre les appels par adresse IP source. Que faut-il prévoir avant la bascule ?`,
    [`Rien de particulier : l'adresse IP publique de la billetterie restera inchangée pour les clients`, `Déclarer la nouvelle adresse de sortie de la cible et le vérifier par un appel authentifié`, `Ouvrir le port 443 en entrée sur la cible pour que le prestataire puisse la joindre`],
    1,
    `La cible sort sur Internet par une autre adresse (198.51.100.21). Si le prestataire filtre par adresse source, il faut la lui <b>déclarer</b> à l'avance et vérifier l'autorisation par un vrai appel authentifié. L'adresse vue par les clients n'a rien à voir avec celle des appels sortants. L'ouverture du 443 entrant concerne les notifications de paiement, pas le filtrage des appels sortants.`),
  say('DNS : le TTL décide de la vitesse de bascule', `<p>Les clients atteignent la billetterie par son nom. Basculer, c'est changer l'enregistrement A de <code>billetterie.aurora-sport.fr</code>. Mais chaque résolveur garde la réponse en cache pendant le <b>TTL</b> : 3 600 s aujourd'hui.</p><p>Si tu changes l'adresse la nuit même, un résolveur qui a interrogé la zone juste avant garde l'ancienne réponse <b>une heure</b>. Il faut donc abaisser le TTL (à 300 s) <b>au moins une durée de l'ancien TTL avant</b> la bascule, idéalement quelques jours, pour que tous les caches aient pris la nouvelle valeur. On le remonte après stabilisation.</p><div class="tip">Quelques résolveurs imposent un TTL minimal ou gardent des réponses expirées en cas de panne : on vise 300 s, pas 0, et on surveille encore les accès à l'ancienne adresse les jours suivants.</div>`),
  game('pjTtl', 'Le bon TTL, au bon moment', 'Règle le nouveau TTL et le moment où tu l\'abaisses.', { oldTtl: 3600, goal: 300 }),
  say('nsupdate et les serveurs faisant autorité', `<p>La zone <code>aurora-sport.fr</code> est servie par <code>ns1</code> (primaire) et <code>ns2</code> (secondaire). Elle accepte les mises à jour dynamiques signées par une clé TSIG. Un changement de TTL est un <b>remplacement</b> de l'enregistrement :</p><pre class="cfgx">nsupdate -k /etc/nsupdate/maj-aurora.key
&gt; server ns1.aurora-sport.fr
&gt; zone aurora-sport.fr
&gt; update delete billetterie.aurora-sport.fr. A
&gt; update add billetterie.aurora-sport.fr. 300 A 203.0.113.20
&gt; send
&gt; quit
dig +noall +answer billetterie.aurora-sport.fr @ns2.aurora-sport.fr</pre><p>BIND incrémente le numéro de série et notifie le secondaire. On vérifie <b>sur les deux serveurs faisant autorité</b> (drapeau <code>aa</code>) : le résolveur interne, lui, montre encore l'ancienne réponse jusqu'à expiration de son cache.</p>`),
  quiz(`Tu tapes seulement <code>update add billetterie.aurora-sport.fr. 300 A 203.0.113.20</code> puis <code>send</code>, sans <code>update delete</code>. Que contient la zone ?`,
    [`Deux enregistrements A distincts, l'un à 3 600 s et l'autre à 300 s, servis en alternance`, `Une erreur à l'envoi : BIND refuse d'ajouter une adresse déjà présente dans la zone`, `Le même enregistrement, dont le TTL de l'ensemble passe à 300 s`],
    2,
    `Ajouter une donnée déjà présente ne crée pas de doublon : l'ensemble (RRset) garde une seule adresse, et un ensemble n'a qu'un TTL, aligné sur le dernier ajout. Ici, le résultat est donc correct par chance. Mais si l'adresse ajoutée avait été <b>différente</b>, l'ensemble aurait contenu deux adresses servies en alternance : la moitié des clients sur chaque site. D'où l'habitude du couple <code>update delete</code> puis <code>update add</code>.`),
  say('Pré-synchroniser les médias', `<p>59 Go de billets PDF : les copier la nuit même prendrait 35 minutes. On en fait une première copie <b>à l'avance</b> ; la nuit, rsync ne transférera que les différences.</p><pre class="cfgx">sudo rsync -aHAX --stats --rsync-path="sudo rsync" \\
     /srv/billetterie/media/  bil-app11:/srv/billetterie/media/</pre><div class="idgrid"><div><b>-aHAX</b><span>Archive (droits, propriétaires, dates, liens), liens physiques, ACL, attributs étendus.</span></div><div><b>Barre oblique finale</b><span><code>media/</code> copie le contenu ; <code>media</code> sans barre crée <code>media/media</code> sur la cible.</span></div><div><b>--rsync-path</b><span>Côté distant, rsync tourne avec sudo : sans lui, impossible de poser les propriétaires.</span></div><div><b>--delete</b><span>Propage les suppressions. Indispensable pour la synchronisation finale.</span></div></div>`),
  game('pick', 'Les pièges de rsync', 'Pour chaque commande, que se passe-t-il ?', { rounds: [
    { p: '<code>sudo rsync -aHAX /srv/billetterie/media bil-app11:/srv/billetterie/media/</code>', o: ['Copie correcte du contenu', 'Création de /srv/billetterie/media/media sur la cible', 'Erreur de syntaxe'], a: 1, w: 'Sans barre oblique finale, rsync copie le dossier lui-même dans la destination : media/media.' },
    { p: '<code>rsync -aHAX /srv/billetterie/media/ bil-app11:/srv/billetterie/media/</code> lancé par quentin sans sudo', o: ['Permission refusée à la lecture des médias', 'Copie sans les propriétaires', 'Copie parfaite'], a: 0, w: 'Les médias appartiennent à billetterie en 750 : quentin ne peut même pas les lire.' },
    { p: 'Synchronisation finale sans <code>--delete</code>, après la purge de 37 visuels obsolètes sur la source', o: ['Les 37 fichiers sont supprimés aussi sur la cible', 'Les 37 fichiers restent sur la cible', 'rsync refuse de s\'exécuter'], a: 1, w: 'Sans --delete, rsync n\'efface rien côté destination : la cible n\'est plus identique à la source.' },
  ] }),
  say('Préparer la base cible', `<p>Sur <code>bil-db11</code>, PostgreSQL 16 est installé, même version majeure que la source. Il reste à créer ce que l'export n'apporte pas :</p><pre class="cfgx">sudo -u postgres createuser --pwprompt billetterie        <span class="cm"># le rôle : pg_dump n'exporte pas les rôles</span>
sudo -u postgres createdb -O billetterie billetterie       <span class="cm"># la base, qui lui appartient</span>
echo "hostssl billetterie billetterie 10.30.20.11/32 scram-sha-256" \\
   | sudo tee -a /etc/postgresql/16/main/pg_hba.conf
sudo systemctl reload postgresql                           <span class="cm"># relit pg_hba.conf</span></pre><p>Le mot de passe se saisit au clavier (<code>--pwprompt</code>) : jamais dans une ligne de commande, qui finit dans l'historique. Puis on teste depuis <code>bil-app11</code>, avec le vrai rôle : <code>psql -h bil-db11 -U billetterie -d billetterie</code>.</p>`),
  quiz(`Tu as ajouté la ligne dans <code>pg_hba.conf</code>, mais la connexion depuis bil-app11 échoue toujours avec « no pg_hba.conf entry for host ». Quelle est la cause la plus probable ?`,
    [`La configuration n'a pas été rechargée : PostgreSQL lit pg_hba.conf au démarrage et au rechargement`, `Le rôle billetterie n'a pas de mot de passe, PostgreSQL masque l'erreur derrière ce message`, `La base billetterie est vide, et PostgreSQL refuse donc toute connexion distante`],
    0,
    `PostgreSQL ne relit <code>pg_hba.conf</code> qu'au démarrage ou sur rechargement (<code>systemctl reload postgresql</code> ou <code>SELECT pg_reload_conf()</code>). Tant que ce n'est pas fait, la nouvelle ligne n'existe pas pour lui. Un mot de passe absent produit « password authentication failed », un message différent. Une base vide accepte parfaitement les connexions.`),
  mission('project-3', 'Mission 3 : préparer le terrain', 'TTL abaissé, médias pré-synchronisés, base cible ouverte, flux testés : tout au terminal, quatre jours avant la nuit.'),
  recap(['L\'inventaire liste chaque flux, et chaque flux reçoit un test depuis la cible', 'Abaisser le TTL au moins une durée de l\'ancien TTL avant la bascule ; vérifier sur ns1 et ns2', 'rsync -aHAX, barre oblique finale, --rsync-path="sudo rsync", --delete pour la finale', 'Rôle, base et pg_hba.conf se préparent à l\'avance ; un reload rend la règle active']),
  ],
  cards: [
    ['Quand faut-il abaisser le TTL avant une bascule DNS ?', 'Au moins une durée de l\'ancien TTL avant (idéalement quelques jours), pour que tous les caches aient pris la nouvelle valeur.'],
    ['Pourquoi vérifier un changement DNS avec dig @ns1 et @ns2 ?', 'Ce sont les serveurs faisant autorité (drapeau aa) : le résolveur interne peut encore servir sa réponse en cache.'],
    ['Que change la barre oblique finale de la source dans rsync ?', 'media/ copie le contenu du dossier ; media sans barre copie le dossier lui-même (media/media sur la cible).'],
    ['À quoi sert --rsync-path="sudo rsync" ?', 'À exécuter rsync avec sudo côté distant, pour pouvoir écrire et poser les propriétaires.'],
    ['Pourquoi créer le rôle PostgreSQL avant la restauration ?', 'pg_dump n\'exporte pas les rôles ; sans eux, les ALTER ... OWNER échouent et les objets appartiennent à postgres.'],
    ['Que faut-il faire après avoir modifié pg_hba.conf ?', 'Recharger la configuration : systemctl reload postgresql ou SELECT pg_reload_conf().'],
  ] },

// =================================================================== 6
{ id: 'c6', name: 'Chapitre 6', title: 'La répétition générale', mins: 40,
  pitch: 'On ne découvre pas la durée d\'une restauration à 23 h 40 la nuit de bascule. On la mesure, avant.',
  learn: ['Pourquoi et comment répéter une migration', 'Exporter une base PostgreSQL au bon format', 'Restaurer en parallèle et recalculer les statistiques', 'Tester le mécanisme de retour arrière'],
  scenes: [
  say('Répéter, chronomètre en main', `<p>La répétition générale rejoue les étapes longues de la nuit, sur la vraie volumétrie, sans toucher à la production. Elle produit trois choses :</p><ol class="must"><li>Des <b>durées mesurées</b>, qui remplacent les estimations du runbook.</li><li>Les <b>erreurs</b> qu'on aurait découvertes la nuit : rôle manquant, droit oublié, espace disque.</li><li>La preuve que le <b>retour arrière</b> fonctionne.</li></ol><p>La source reste en production pendant la répétition : on exporte une base vivante, sans la figer. Ce n'est pas grave ici : on mesure, on ne migre pas.</p>`),
  quiz(`Pourquoi la répétition générale exporte-t-elle la base sans la passer en lecture seule, contrairement à la nuit de bascule ?`,
    [`Parce que pg_dump refuse de fonctionner sur une base passée en lecture seule`, `Parce que la lecture seule rendrait la mesure de durée de l'export moins fiable`, `Parce que la répétition mesure des durées sans migrer : on ne coupe pas la vente pour un essai`],
    2,
    `La répétition sert à <b>mesurer</b> et à <b>débusquer les erreurs</b> ; ses données ne serviront pas en production. Couper la vente pour un essai n'aurait aucun sens. pg_dump fonctionne très bien sur une base en lecture seule (il ne fait que lire). Et la lecture seule ne fausserait pas la mesure : c'est l'activité concurrente qui la fait varier un peu, d'où quelques minutes d'écart entre la répétition de jour et la nuit.`),
  say('Exporter avec pg_dump', `<p><code>pg_dump</code> prend un instantané cohérent de la base (une transaction en lecture répétable) : même si des écritures continuent, l'export reflète un seul instant. Les écritures postérieures, en revanche, n'y sont pas : d'où le gel la nuit de bascule.</p><div class="idgrid"><div><b>-Fp</b><span>SQL en clair : lisible, restauré par psql, pas de parallélisme.</span></div><div><b>-Fc</b><span>Format personnalisé, compressé : restauration sélective et parallèle avec pg_restore.</span></div><div><b>-Fd</b><span>Répertoire : seul format qui permet aussi un export parallèle (pg_dump -j).</span></div></div><pre class="cfgx">time sudo -u postgres pg_dump -Fc -f /srv/migration/repetition.dump billetterie
sha256sum /srv/migration/repetition.dump</pre><p>Les rôles ne sont pas dans l'export (ils sont globaux à l'instance) : d'où leur création préalable sur la cible.</p>`),
  game('pick', 'Le bon geste PostgreSQL', 'Choisis la commande adaptée à chaque situation.', { rounds: [
    { p: 'Tu veux pouvoir restaurer en parallèle sur 4 cœurs.', o: ['pg_dump -Fp > export.sql', 'pg_dump -Fc -f export.dump', 'pg_dumpall > tout.sql'], a: 1, w: 'Le format personnalisé (-Fc) permet pg_restore -j 4. Le SQL en clair se rejoue par psql, en série.' },
    { p: 'La base de répétition occupe déjà bil-db11 et tu restaures l\'export final.', o: ['pg_restore -d billetterie -j 4 export.dump', 'pg_restore -d billetterie --clean --if-exists -j 4 export.dump', 'pg_restore -l export.dump'], a: 1, w: 'Sans --clean, les tables existent déjà : erreurs « already exists » et clés dupliquées, données non chargées. -l ne fait que lister le contenu.' },
    { p: 'Après restauration, les premières requêtes de l\'application sont lentes.', o: ['sudo -u postgres vacuumdb --analyze-in-stages -d billetterie', 'sudo systemctl restart postgresql', 'pg_restore -j 8 export.dump'], a: 0, w: 'Avec PostgreSQL 16, pg_restore ne recharge pas les statistiques de l\'optimiseur : on les recalcule, par étapes pour retrouver vite des plans corrects.' },
  ] }),
  say('Restaurer en parallèle, puis vérifier', `<pre class="cfgx">time sudo -u postgres pg_restore -d billetterie -j 4 /srv/migration/repetition.dump
sudo -u postgres vacuumdb --analyze-in-stages -d billetterie
sudo -u postgres psql -d billetterie -Atc "SELECT count(*) FROM commande"</pre><p>Avec <code>-j 4</code>, quatre tables et leurs index sont chargés en même temps : <b>24 minutes en série, 9 en parallèle</b> sur cette base. C'est le genre de chiffre qui fait tenir une nuit dans sa fenêtre.</p><p>On vérifie ensuite que l'empreinte SHA-256 du fichier est la même des deux côtés (le transfert n'a rien abîmé) et que les comptages correspondent à l'export.</p>`),
  quiz(`La répétition mesure <code>real 13m23s</code> pour pg_dump et <code>9m17s</code> pour pg_restore -j 4. Le runbook prévoyait 5 minutes pour chacune. Que fais-tu ?`,
    [`Garder 5 minutes : la nuit, la base est moins sollicitée et les commandes iront plus vite`, `Reporter au runbook au moins 14 et 10 minutes, et recalculer les heures des étapes suivantes`, `Retirer l'export du runbook et copier les fichiers de la base directement à la place`],
    1,
    `Les mesures remplacent les estimations : on reporte au moins les durées mesurées (arrondies au-dessus), et tout le reste du runbook se décale. La nuit est un peu plus rapide (moins de charge), mais parier dessus revient à prévoir un runbook qui déborde. Copier les fichiers de données à chaud donnerait une base incohérente ; ce n'est pas une alternative à l'export.`),
  say('Tester le retour arrière', `<p>Un plan de retour arrière qui n'a jamais été joué est une hypothèse. Le mécanisme central de la bascule, et donc du retour, est le DNS. On le répète sur un <b>enregistrement témoin</b>, <code>bascule-test.aurora-sport.fr</code>, qui ne sert à aucun client : aller vers 198.51.100.20, vérification, retour vers 203.0.113.20, vérification.</p><pre class="cfgx">nsupdate -k /etc/nsupdate/maj-aurora.key        <span class="cm"># aller</span>
&gt; update delete bascule-test.aurora-sport.fr. A
&gt; update add bascule-test.aurora-sport.fr. 300 A 198.51.100.20
&gt; send
dig +short bascule-test.aurora-sport.fr @ns2.aurora-sport.fr
<span class="cm"># … puis le retour, et la même vérification</span></pre><p>On sait alors que la clé TSIG fonctionne, que le secondaire suit, et combien de temps prend le geste.</p>`),
  mission('project-4', 'Mission 4 : la répétition générale', 'Export, transfert contrôlé, restauration parallèle, comptages, statistiques, et aller-retour DNS sur l\'enregistrement témoin.'),
  recap(['La répétition mesure les durées, débusque les erreurs et prouve le retour arrière', 'pg_dump -Fc : cohérent, compressé, restauration parallèle ; les rôles ne sont pas exportés', 'pg_restore -j 4, puis vacuumdb --analyze-in-stages ; empreintes et comptages', 'Le retour arrière DNS se teste sur un enregistrement témoin']),
  ],
  cards: [
    ['Que produit une répétition générale ?', 'Des durées mesurées pour le runbook, les erreurs découvertes à l\'avance et la preuve que le retour arrière fonctionne.'],
    ['Quel format de pg_dump permet une restauration parallèle ?', 'Le format personnalisé (-Fc) ou répertoire (-Fd), restaurés avec pg_restore -j.'],
    ['pg_dump inclut-il les rôles ?', 'Non : les rôles sont globaux à l\'instance (pg_dumpall --roles-only) ; il faut les créer sur la cible.'],
    ['Pourquoi lancer vacuumdb --analyze-in-stages après une restauration ?', 'Avec PostgreSQL 16, les statistiques de l\'optimiseur ne sont pas restaurées ; on les recalcule pour retrouver des plans d\'exécution corrects.'],
    ['Pourquoi comparer les empreintes SHA-256 de l\'export ?', 'Pour prouver que le fichier transféré est identique à celui produit sur la source.'],
    ['Comment tester un retour arrière DNS sans gêner les clients ?', 'Sur un enregistrement témoin (bascule-test) : aller, vérification, retour, vérification.'],
  ] },

// =================================================================== 7
{ id: 'c7', name: 'Chapitre 7', title: 'Runbook, retour arrière et GO/NO-GO', mins: 45,
  pitch: 'La nuit se décide de jour : déroulé minuté, point de non-retour, déclencheurs du retour arrière, critères du GO.',
  learn: ['Écrire un runbook minuté avec des critères vérifiables', 'Placer le point de non-retour et en déduire l\'heure limite de décision', 'Préparer un plan de retour arrière déclenché par des critères', 'Faire décider un GO/NO-GO sur des preuves, et communiquer'],
  scenes: [
  say('Le runbook', `<p>Le runbook est le déroulé minuté de la nuit. Pour chaque étape :</p><div class="idgrid"><div><b>Heure et durée</b><span>Mesurée en répétition, pas espérée.</span></div><div><b>Responsable</b><span>Une personne nommée, avec un suppléant.</span></div><div><b>Critère de succès</b><span>Un fait constatable : « systemctl is-active renvoie inactive pour les 3 unités », pas « services arrêtés ».</span></div><div><b>Si ça échoue</b><span>Ce qu'on fait : réessayer, contourner, ou déclencher le retour arrière.</span></div></div><p>Il contient les commandes exactes, copiées de la répétition : à 2 h du matin, on n'improvise pas une option de pg_restore.</p>`),
  game('pjRunbook', 'La nuit dans l\'ordre', 'Remets les étapes dans l\'ordre et désigne le point de non-retour.', { steps: [
    'Comité GO/NO-GO n°1', 'Page de maintenance sur la source', 'Arrêt de l\'application, du worker et de l\'export', 'Base source en lecture seule, contrôle des sessions', 'Synchronisation finale des médias', 'Export, transfert et restauration de la base', 'Démarrage de la cible et tests techniques', 'Bascule DNS', 'Recette fonctionnelle', 'Comité GO/NO-GO n°2', 'Réouverture des ventes sur la cible',
  ], pnr: 10 }),
  say('Le point de non-retour', `<p>Le <b>point de non-retour</b> (PNR) est le premier instant où revenir en arrière ferait perdre des données, ou exigerait de les rapatrier. Tant que la cible n'a reçu aucune écriture du public, revenir ne coûte que du temps : la source, figée, est intacte.</p><p>Ici, le PNR est donc la <b>réouverture des ventes sur la cible</b> (levée de la maintenance), prévue au plus tard à 3 h. Ni la bascule DNS ni la restauration ne le sont : la maintenance est encore active côté public.</p><pre class="cfgx">Heure limite de décision = PNR − durée du retour arrière
                         = 03:00 − 40 min = <span class="ok">02:20</span></pre><p>Passé 2 h 20, le retour arrière ne tient plus dans la fenêtre : la décision doit être prise avant.</p>`),
  quiz(`Le retour arrière dure 40 minutes, mesurées. Le point de non-retour est à 3 h 00. À 2 h 35, la recette n'est pas terminée. Quelle est la situation ?`,
    [`L'heure limite de décision (2 h 20) est dépassée : c'est en soi un déclencheur du retour arrière`, `Il reste 25 minutes avant le point de non-retour, on peut attendre la fin de la recette`, `Le point de non-retour est dépassé : il ne reste plus qu'à corriger en avant, sans revenir`],
    0,
    `03:00 − 40 min = 02:20. À 2 h 35, revenir prendrait jusqu'à 3 h 15 : au-delà de la fenêtre promise. Le dépassement de l'heure limite est lui-même un <b>déclencheur</b> écrit à l'avance. Raisonner sur « 25 minutes avant le PNR » oublie la durée du retour. Et le PNR n'est pas franchi : la cible n'a encore reçu aucune écriture du public, revenir reste possible.`),
  say('Le plan de retour arrière', `<p>Il se décide à froid, avant la nuit. Deux parties :</p><ol class="must"><li><b>Les déclencheurs</b> : écart de comptage, recette KO sur un parcours critique, heure limite atteinte. Pas « un avertissement isolé » ni « quelqu'un préfère attendre ».</li><li><b>Les étapes, dans un ordre sûr</b> : arrêter d'abord la cible (plus aucun écrivain de ce côté), remettre le DNS, rouvrir la base source en écriture <b>avant</b> ses services (sinon leurs sessions naissent en lecture seule), relancer les services, lever la maintenance, vérifier comme un client.</li></ol><p>Il est <b>testé</b> : l'aller-retour DNS de la répétition en est la preuve.</p>`),
  quiz(`Pendant le retour arrière, pourquoi arrêter la cible avant de rouvrir la source ?`,
    [`Pour libérer de la bande passante entre les deux sites avant le redémarrage de la source`, `Parce que systemd interdit d'avoir le même service actif sur deux machines à la fois`, `Pour qu'il n'existe jamais deux sites acceptant des écritures, donc deux bases à réconcilier`],
    2,
    `Si la cible accepte encore des écritures (une commande, une relance du worker) pendant que la source rouvre, on se retrouve avec <b>deux bases divergentes</b> à réconcilier à la main. Arrêter la cible d'abord garantit un seul écrivain à tout instant. systemd ne connaît pas les autres machines, et la bande passante n'a rien à voir avec l'ordre des étapes.`),
  say('Le GO/NO-GO', `<p>Le GO/NO-GO est une <b>décision formelle</b>, prise par la personne « A » du RACI (Karim), sur des <b>critères définis à l'avance</b> et <b>démontrés</b> :</p><div class="idgrid"><div><b>C1</b><span>Répétition réussie, durées reportées au runbook.</span></div><div><b>C2</b><span>Retour arrière écrit et testé.</span></div><div><b>C3</b><span>Flux sortants testés depuis la cible.</span></div><div><b>C4</b><span>Équipe de nuit confirmée, suppléants nommés.</span></div><div><b>C5</b><span>Communication planifiée.</span></div><div><b>C6</b><span>Aucun match dans les 48 heures.</span></div></div><p>Un critère « satisfait » se montre : une mesure, une trace, un document. Si un critère manque, la réponse est NO-GO, ou un critère retravaillé, jamais un GO « en croisant les doigts ». Il y a souvent deux GO/NO-GO : le départ (22 h 30) et l'ouverture (avant le PNR).</p>`),
  game('pjGo', 'GO ou NO-GO ?', 'Tu es Karim. Décide à partir des faits présentés.', { rounds: [
    { at: '22:30', facts: [['Répétition et runbook', 'mesurés, à jour', true], ['Retour arrière', 'testé le 6 janvier', true], ['Équipe', 'Sofiane malade, pas de suppléant', false], ['Communication', 'envoyée', true]], a: 'NO-GO', w: 'Sans le responsable de la base et sans suppléant, l\'étape la plus longue n\'a personne pour la mener : on reporte à la nuit de repli.' },
    { at: '22:30', facts: [['Répétition et runbook', 'mesurés, à jour', true], ['Retour arrière', 'testé', true], ['Flux sortants', 'testés depuis la cible', true], ['Équipe et communication', 'confirmées', true]], a: 'GO', w: 'Tous les critères sont démontrés : GO, consigné avec l\'heure limite de décision.' },
    { at: '02:05', facts: [['Comptages source / cible', 'identiques', true], ['Achat de recette', 'refusé par le prestataire de paiement', false], ['Heure limite de décision', '02:20', true]], a: 'NO-GO', w: 'Un parcours critique est KO et ne se corrige pas d\'ici 2 h 20 : NO-GO d\'ouverture, retour arrière.' },
  ] }),
  say('Communiquer', `<p>Un client prévenu tolère une coupure ; un client surpris appelle le Service Desk. Le plan de communication fixe, pour chaque message, le <b>public</b>, le <b>canal</b> et le <b>moment</b> :</p><div class="idgrid"><div><b>J-7</b><span>Clients : bandeau du site et e-mail. Le temps de s'organiser.</span></div><div><b>J-5</b><span>Partenaires (paiement, contrôle d'accès) : e-mail et ticket, nouvelle adresse de sortie.</span></div><div><b>J-1</b><span>Service Desk : briefing et fiche réflexe.</span></div><div><b>La nuit</b><span>Comité : point d'étape toutes les heures, pont téléphonique.</span></div><div><b>À la réouverture</b><span>Clients : annonce, seulement quand elle est vraie.</span></div></div>`),
  explore('project-5', 'Le point de non-retour', 'Le runbook est ouvert. Aucun point de non-retour n\'y figure encore.', 'Place le point de non-retour sur la réouverture des ventes (S15)', L => { const s = L.pj.rb.find(x => x.pnr); return !!s && s.id === 'S15'; }),
  quiz(`Pourquoi prévient-on les partenaires (prestataire de paiement, contrôle d'accès) à J-5, et pas la veille ?`,
    [`Parce qu'ils doivent signer le procès-verbal de recette avant la nuit de bascule`, `Parce qu'ils ont des délais de traitement : une déclaration d'adresse prend parfois 48 h ouvrées`, `Parce que la loi impose un préavis de cinq jours pour tout changement d'hébergement`],
    1,
    `Les partenaires ont leurs propres files d'attente : ajouter une adresse à une liste blanche, préparer un test conjoint, demande du temps. Les prévenir la veille, c'est découvrir leur délai la nuit même. Ils ne signent pas le PV (c'est le métier d'Aurora). Et aucune obligation légale générale n'impose un préavis de cinq jours.`),
  mission('project-5', 'Mission 5 : le comité GO/NO-GO', 'Runbook minuté, point de non-retour, retour arrière testé, communication, budget à jour : fais décider le GO.'),
  recap(['Runbook : durée mesurée, responsable, critère constatable, conduite en cas d\'échec', 'PNR = première écriture du public sur la cible ; heure limite = PNR − durée du retour arrière', 'Retour arrière : déclencheurs écrits, cible arrêtée d\'abord, base rouverte avant ses services', 'GO/NO-GO par le sponsor, sur critères démontrés ; communication au bon public, au bon moment']),
  ],
  cards: [
    ['Que contient chaque étape d\'un runbook ?', 'Heure, durée mesurée, responsable, critère de succès constatable, conduite à tenir en cas d\'échec, commandes exactes.'],
    ['Qu\'est-ce que le point de non-retour d\'une migration ?', 'Le premier instant où revenir ferait perdre des données ou exigerait de les rapatrier : en général l\'ouverture de la cible aux écritures.'],
    ['Comment calcule-t-on l\'heure limite de décision ?', 'Point de non-retour moins la durée mesurée du retour arrière.'],
    ['Pourquoi rouvrir la base source en écriture avant de relancer ses services ?', 'Le réglage default_transaction_read_only s\'applique aux nouvelles sessions : des services relancés avant naîtraient en lecture seule.'],
    ['Qui décide du GO/NO-GO, et sur quoi ?', 'La personne « A » du RACI (le sponsor), sur des critères définis à l\'avance et démontrés.'],
    ['Quand prévenir les clients d\'une coupure planifiée ?', 'Environ une semaine avant (J-7), par le site et par e-mail, puis annoncer la réouverture quand elle est effective.'],
  ] },

// =================================================================== 8
{ id: 'c8', name: 'Chapitre 8', title: 'La nuit de bascule', mins: 50,
  pitch: 'Samedi 9 janvier, 22 h 30 : GO. Geler sans rien oublier, copier, vérifier, démarrer, tester, basculer.',
  learn: ['Geler une application : maintenance, services, base en lecture seule, sessions', 'Prendre des instantanés au bon moment', 'Synchroniser, exporter, transférer et restaurer sous contrôle', 'Tester la cible avant de basculer le DNS'],
  scenes: [
  say('22 h 30 : GO', `<p>Karim a dit GO à 22 h 30, consigné dans l'outil. Le pont téléphonique est ouvert. Léa est prête pour la recette, Sofiane pour la base, Quentin pour les serveurs. Toi, tu tiens le runbook et l'horloge.</p><p>Dans le terminal, chaque commande prend son vrai temps : un <code>pg_dump</code> de 11 minutes dure 11 minutes, et pendant ce temps la billetterie vend, si tu ne l'as pas gelée. La console « Projets IT » affiche l'état réel de chaque étape : elle coche ce que l'infrastructure constate, pas ce que tu déclares.</p>`),
  say('Le gel', `<p>Geler, c'est garantir que plus rien n'écrit dans la base source. Dans cet ordre :</p><pre class="cfgx">sudo touch /srv/billetterie/maintenance.on       <span class="cm"># nginx sert la page de maintenance au public</span>
sudo systemctl stop billetterie billetterie-worker billetterie-export.timer
sudo -u postgres psql -c "ALTER DATABASE billetterie SET default_transaction_read_only = on"
sudo -u postgres psql -c "SELECT pid, application_name, client_addr, state FROM pg_stat_activity WHERE datname = 'billetterie'"</pre><div class="tip">Le réglage <code>default_transaction_read_only</code> ne s'applique qu'aux <b>nouvelles</b> sessions. Une session ouverte avant (un worker oublié) continue d'écrire. D'où le contrôle de <code>pg_stat_activity</code>, et au besoin <code>pg_terminate_backend</code>. Ce réglage est un garde-fou, pas une barrière : une session peut le contourner ; c'est l'arrêt des services qui fait le vrai gel.</div>`),
  quiz(`Tu passes la base en lecture seule, puis tu arrêtes billetterie et l'export, mais pas le worker. Dans <code>pg_stat_activity</code>, une session « worker » reste visible. Que se passe-t-il ?`,
    [`Le worker continue d'écrire : sa session a été ouverte avant le réglage, l'export final sera incomplet`, `Le worker est bloqué : toute session de la base passe aussitôt en lecture seule`, `Rien de grave : le worker se contente de lire des données pour envoyer ses courriels`],
    0,
    `<code>ALTER DATABASE … SET</code> fixe la valeur par défaut des <b>nouvelles</b> sessions. Celle du worker, plus ancienne, reste en lecture-écriture : il continue à mettre à jour ses relances. L'export pris ensuite ne contiendra pas ses écritures suivantes, et les comptages divergeront. Le worker n'est pas qu'un lecteur : il marque les relances envoyées. Il faut l'arrêter (ou terminer sa session).`),
  game('order', 'Le gel, pas à pas', 'Remets le gel de la source dans l\'ordre sûr.', { items: ['Activer la page de maintenance', 'Arrêter billetterie, worker et timer d\'export', 'Passer la base en lecture seule', 'Vérifier qu\'aucune session applicative n\'écrit', 'Prendre les instantanés des VM 121 et 122', 'Lancer la synchronisation finale des médias'] }),
  say('Instantanés, synchronisation, export', `<p>Base figée, on prend les <b>instantanés</b> des VM source sur Proxmox : un point de restauration rapide si la source était abîmée par une fausse manœuvre. Pris après le gel, ils capturent un état cohérent.</p><pre class="cfgx">sudo qm snapshot 122 avant_bascule --description "Gel avant bascule"   <span class="cm"># sur pve-stade, sans tiret dans le nom</span>
sudo rsync -aHAX --delete --stats --rsync-path="sudo rsync" /srv/billetterie/media/ bil-app11:/srv/billetterie/media/
sudo -u postgres pg_dump -Fc -f /srv/migration/billetterie-final.dump billetterie
sha256sum /srv/migration/billetterie-final.dump</pre><p>Un instantané n'est pas une sauvegarde : il vit sur le même stockage que la VM. Il protège d'une erreur de manipulation, pas d'une panne du stockage.</p>`),
  quiz(`Pourquoi prendre les instantanés Proxmox <b>après</b> le gel plutôt qu'en début de soirée ?`,
    [`Parce que Proxmox refuse de prendre un instantané d'une VM dont les services tournent encore`, `Parce qu'un instantané pris plus tôt serait plus volumineux et ralentirait la synchronisation`, `Pour capturer un état cohérent et définitif de la source, sans écriture en cours`],
    2,
    `Après le gel, la base ne bouge plus : l'instantané représente exactement l'état de départ de la migration, celui auquel on voudrait revenir. Pris plus tôt, il manquerait toutes les commandes de la soirée. Proxmox prend très bien des instantanés de VM en marche ; la taille de l'instantané ne joue pas sur rsync.`),
  say('Démarrer la cible, tester, basculer', `<p>Base restaurée et comptages identiques, on démarre la cible et on la teste <b>avant</b> de toucher au DNS, en forçant l'adresse :</p><pre class="cfgx">sudo systemctl enable --now billetterie billetterie-worker billetterie-export.timer
curl -sS --resolve billetterie.aurora-sport.fr:443:198.51.100.20 https://billetterie.aurora-sport.fr/healthz</pre><p><code>--resolve</code> envoie la requête à la cible avec le vrai nom (certificat, en-tête Host) sans passer par le DNS public. Si c'est vert, on bascule le DNS, on attend l'expiration du TTL (<code>sleep 300</code>), puis la recette fonctionnelle passe par le <b>nom public</b>, comme un client. La maintenance reste active pour le public : seul le réseau d'administration la contourne.</p>`),
  game('pick', 'Lire les signaux', 'Que conclure de chaque observation ?', { rounds: [
    { p: '<code>curl --resolve …:198.51.100.20 …/healthz</code> renvoie <code>{"status":"degraded","db":"error: no pg_hba.conf entry…"}</code>', o: ['Basculer le DNS, la base se connectera ensuite', 'Corriger pg_hba.conf sur bil-db11 avant toute bascule', 'Relancer nginx sur la cible'], a: 1, w: 'L\'application ne joint pas sa base : on corrige l\'accès (et on recharge) avant d\'exposer quoi que ce soit.' },
    { p: 'Après <code>nsupdate</code>, <code>dig @ns2</code> renvoie 198.51.100.20 mais <code>dig</code> sans serveur renvoie encore 203.0.113.20, TTL 212.', o: ['La mise à jour a échoué sur le primaire', 'Normal : le résolveur garde sa réponse 212 secondes encore', 'Il faut redémarrer le résolveur'], a: 1, w: 'Les serveurs faisant autorité sont à jour ; le résolveur sert son cache jusqu\'à expiration. C\'est l\'intérêt d\'un TTL court.' },
    { p: 'Comptage <code>commande</code> : 66 262 sur bil-db01, 66 259 sur bil-db11.', o: ['Écart négligeable, on continue', 'Déclencheur : des écritures ont eu lieu après l\'export, le gel était incomplet', 'Relancer vacuumdb pour mettre à jour les comptages'], a: 1, w: 'Trois commandes de différence : l\'export n\'a pas tout. Le gel a fui (session encore active ?) : on refait l\'export après avoir vraiment tout arrêté.' },
  ] }),
  mission('project-6', 'Mission 6 : la nuit du 9 au 10 janvier', 'Gel, instantanés, médias, export, restauration, démarrage, test, bascule DNS et achat de recette : à toi.'),
  recap(['Gel : maintenance, arrêt de tous les écrivains, base en lecture seule, contrôle des sessions', 'Instantanés après le gel ; un instantané n\'est pas une sauvegarde', 'Synchronisation finale avec --delete, export, empreinte, restauration, comptages', 'Tester la cible par curl --resolve avant le DNS ; recette par le nom public']),
  ],
  cards: [
    ['Que fait ALTER DATABASE … SET default_transaction_read_only = on ?', 'Il met en lecture seule par défaut les nouvelles sessions de la base ; les sessions déjà ouvertes ne sont pas concernées.'],
    ['Comment vérifier qu\'aucune session n\'écrit encore dans la base source ?', 'En consultant pg_stat_activity (application, adresse cliente, état), et en terminant au besoin les sessions avec pg_terminate_backend.'],
    ['Un instantané Proxmox est-il une sauvegarde ?', 'Non : il vit sur le même stockage que la VM ; il protège d\'une erreur de manipulation, pas d\'une panne du stockage.'],
    ['À quoi sert curl --resolve pendant une bascule ?', 'À tester la cible avec le vrai nom (certificat, en-tête Host) en forçant l\'adresse, avant de modifier le DNS public.'],
    ['Pourquoi la recette passe-t-elle par le nom public après la bascule DNS ?', 'Pour tester le chemin réel d\'un client, y compris la résolution, le certificat et les rappels du prestataire de paiement.'],
  ] },

// =================================================================== 9
{ id: 'c9', name: 'Chapitre 9', title: 'Quand ça casse', mins: 40,
  pitch: '1 h 35, achat de recette refusé. Le plan prévoyait ce moment : décider à l\'heure, revenir proprement, garder les preuves.',
  learn: ['Diagnostiquer vite à partir des journaux', 'Décider un retour arrière sur critères et avant l\'heure limite', 'Exécuter le retour arrière dans un ordre sûr', 'Vérifier le retour comme un client'],
  scenes: [
  say('Dimanche 10 janvier, 1 h 35', `<p>La bascule s'est déroulée comme répétée : gel, médias, base, comptages identiques, <code>/healthz</code> au vert, DNS basculé. Léa lance l'achat de recette. La réponse tombe :</p><pre class="cfgx"><span class="ko">{"error":"psp_rejected","detail":"HTTP 403 Forbidden from api.monetis.eu (source_ip_not_allowed: 198.51.100.21)"}</span></pre><p>Le prestataire de paiement refuse la nouvelle adresse de sortie. Le ticket envoyé à J-5 a bien été reçu, mais l'ajout n'a jamais été fait ; leur support ne traite rien avant lundi. Le test de mardi appelait <code>/v2/health</code>, public, sans authentification : il ne contrôlait pas la liste blanche.</p>`),
  quiz(`Il est 1 h 40. L'heure limite de décision est 2 h 20. Quentin propose : « On rouvre quand même, et on paie par virement en attendant lundi. » Ton intuition ?`,
    [`Rouvrir : la billetterie fonctionne, seul le paiement par carte est touché pour l'instant`, `Ne pas rouvrir : un parcours critique est KO et ne se corrigera pas avant l'heure limite`, `Attendre 3 h et décider à ce moment, en fonction d'une éventuelle réponse de Monetis`],
    1,
    `Le paiement par carte est un parcours <b>critique</b> de la recette : c'est un déclencheur écrit du retour arrière. Il ne se corrigera pas de notre côté (seul Monetis peut autoriser l'adresse), donc attendre ne sert à rien, sauf à dépasser l'heure limite de 2 h 20 et à faire déborder le retour hors de la fenêtre. « Rouvrir quand même » improvise un mode dégradé jamais testé, avec des clients qui ne pourront pas payer.`,
    { try: true }),
  say('Décider : NO-GO d\'ouverture', `<p>Karim, au téléphone, écoute trois phrases : le constat (paiement refusé par le prestataire), la cause (adresse non autorisée, correction impossible avant lundi), le critère (recette KO sur un parcours critique, avant l'heure limite). Il dit <b>NO-GO</b>. Retour arrière.</p><p>Ce n'est pas un échec du projet : c'est le plan qui fonctionne. Le PNR n'est pas franchi, la source est intacte, figée, avec ses instantanés. Revenir prend 40 minutes, mesurées. Le second créneau, le 16 janvier, est déjà réservé.</p><div class="tip">Corriger en avant (« fix forward ») est parfois le bon choix, quand la correction est simple, sous notre contrôle et testable avant l'heure limite. Ici, elle dépend d'un tiers injoignable : le retour arrière est la seule option sûre.</div>`),
  say('Revenir, proprement', `<pre class="cfgx">sudo journalctl -u billetterie --since "2027-01-09 23:00" --no-pager &gt; /srv/migration/incident-nuit1.log  <span class="cm"># la preuve, d'abord</span>
sudo systemctl disable --now billetterie billetterie-worker billetterie-export.timer               <span class="cm"># cible : plus d'écrivain</span>
nsupdate … update add billetterie.aurora-sport.fr. 300 A 203.0.113.20                              <span class="cm"># DNS</span>
sudo -u postgres psql -c "ALTER DATABASE billetterie SET default_transaction_read_only = off"     <span class="cm"># base source</span>
sudo systemctl start billetterie billetterie-worker billetterie-export.timer                       <span class="cm"># services source</span>
sudo rm /srv/billetterie/maintenance.on                                                           <span class="cm"># ouverture</span></pre><p>Puis on vérifie <b>comme un client</b> : <code>sleep 300</code> pour que le résolveur oublie la cible, <code>curl -sSI</code> par le nom public (en-tête <code>x-served-by</code>), et un achat de recette qui doit répondre 201.</p>`),
  game('pjGo', 'Avancer ou revenir ?', 'À chaque situation, choisis la bonne conduite.', { rounds: [
    { at: '01:50', facts: [['Recette', 'paiement refusé (liste blanche du prestataire)', false], ['Correction', 'dépend du prestataire, lundi', false], ['Heure limite', '02:20', true]], a: 'RETOUR', opts: ['CORRIGER EN AVANT', 'RETOUR'], w: 'Correction hors de notre portée avant l\'heure limite : retour arrière.' },
    { at: '01:20', facts: [['Recette', 'courriel de confirmation non envoyé', false], ['Cause', 'worker non démarré sur la cible', true], ['Heure limite', '02:20', true]], a: 'CORRIGER EN AVANT', opts: ['CORRIGER EN AVANT', 'RETOUR'], w: 'Cause identifiée, correction triviale et sous notre contrôle (démarrer le worker), testable avant l\'heure limite : on corrige et on rejoue le cas.' },
    { at: '02:30', facts: [['Recette', 'en cours, 2 cas sur 7 joués', false], ['Heure limite', '02:20 (dépassée)', false]], a: 'RETOUR', opts: ['CORRIGER EN AVANT', 'RETOUR'], w: 'L\'heure limite est un déclencheur à elle seule : au-delà, le retour ne tient plus dans la fenêtre si on attend encore.' },
  ] }),
  quiz(`Pendant le retour arrière, pourquoi exporter le journal de bil-app11 <b>avant</b> d'arrêter et de désactiver les services ?`,
    [`Pour garder la preuve horodatée de la cause, nécessaire au diagnostic et au bilan`, `Parce que journalctl ne peut plus lire le journal d'un service une fois qu'il est arrêté`, `Parce que l'export du journal est la première étape du runbook signé par Karim`],
    0,
    `La preuve est ce qui permettra d'obtenir la correction du prestataire (ticket avec l'horodatage et l'adresse refusée) et d'écrire un bilan factuel. On la met à l'abri d'abord, avant que les redémarrages et la rotation des journaux ne la noient. journalctl lit très bien les journaux d'un service arrêté ; et l'ordre ne vient pas d'une signature, mais du bon sens.`),
  mission('project-7', 'Mission 7 : revenir en arrière, proprement', 'Preuve conservée, cible arrêtée, DNS, base et services de la source rouverts, vérification client : avant 3 h.'),
  recap(['Un déclencheur écrit + une correction hors de portée avant l\'heure limite = retour arrière', 'La preuve d\'abord, puis la cible arrêtée, puis DNS, base, services, maintenance', 'Vérifier comme un client : résolution, x-served-by, achat de recette', 'Un retour arrière préparé n\'est pas un échec : c\'est le plan qui fonctionne']),
  ],
  cards: [
    ['Quand préférer le retour arrière à la correction en avant ?', 'Quand la correction n\'est pas sous notre contrôle ou pas testable avant l\'heure limite de décision.'],
    ['Pourquoi conserver les journaux avant tout redémarrage ?', 'Pour garder la preuve horodatée de la cause, utile au prestataire, au diagnostic et au bilan.'],
    ['Pourquoi attendre l\'expiration du TTL avant de vérifier par le nom public ?', 'Le résolveur sert encore la réponse en cache ; vérifier trop tôt teste l\'ancienne cible, pas le retour.'],
    ['Que révélait le test de flux de la mission 3 ?', 'Seulement que le réseau passait : /v2/health est public et ne contrôle ni l\'authentification ni la liste blanche d\'adresses.'],
    ['Quel en-tête HTTP montre quel serveur a répondu ?', 'x-served-by, ajouté par nginx (add_header X-Served-By $hostname).'],
  ] },

// =================================================================== 10
{ id: 'c10', name: 'Chapitre 10', title: 'Recette, hypercare et bilan', mins: 35,
  pitch: 'Basculer ne suffit pas : il faut faire prononcer la recette, surveiller, démonter le filet au bon moment, et apprendre.',
  learn: ['Mener une recette fonctionnelle et faire signer un PV avec réserves', 'Organiser l\'hypercare et la sortie de l\'ancien site', 'Conduire un retour d\'expérience sans blâme', 'Transformer les enseignements en actions'],
  scenes: [
  say('Recette et procès-verbal', `<p>La <b>recette fonctionnelle</b> vérifie les parcours métier sur la cible : accueil, achat avec paiement, courriel de confirmation, billet reconnu au tourniquet, espace abonné, remboursement, statistiques. Chaque cas a une gravité (critique, majeur, mineur) et un résultat constaté.</p><p>Le <b>procès-verbal</b> la prononce. Trois issues : sans réserve ; <b>avec réserves</b>, quand des écarts mineurs sont acceptés, chacun avec un responsable et une échéance ; ou refus, si un cas critique est KO. C'est le métier qui signe (Thomas, « A » de la recette) : c'est son service qu'on lui rend.</p>`),
  quiz(`Après la seconde bascule, les statistiques Metabase lisent encore l'ancienne base (figée). Tous les autres cas sont OK. Comment rédiger le PV ?`,
    [`Refuser la recette tant que Metabase n'est pas repointé sur la nouvelle base`, `Prononcer la recette sans réserve, puisque Metabase n'est qu'un outil interne`, `Prononcer la recette avec une réserve sur Metabase, un responsable et une échéance`],
    2,
    `Le cas est <b>mineur</b> : la vente fonctionne, seules les statistiques sont figées au soir de la bascule. On prononce la recette <b>avec réserve</b>, portée par Sofiane avec une date. Refuser bloquerait la clôture pour un détail. L'omettre (« sans réserve ») laisserait un écart connu sans suivi : il serait oublié.`),
  game('sort', 'Quel résultat inscrire ?', 'Classe chaque constat de la recette.', { cats: ['OK', 'Réserve', 'KO'], items: [
    ['Achat par carte : commande créée, paiement autorisé, réponse 201', 0, 'Parcours critique conforme.'],
    ['Statistiques de ventes figées au soir de la bascule (Metabase sur l\'ancienne base)', 1, 'Écart mineur, contournable, à corriger avec un responsable et une date.'],
    ['Billet acheté refusé au tourniquet : l\'export vers le contrôle d\'accès ne part pas', 2, 'Parcours critique KO : on ne prononce pas la recette.'],
    ['Courriel de confirmation reçu avec le billet PDF', 0, 'Conforme.'],
    ['Libellé du bouton « Rembourser » tronqué dans le back-office', 1, 'Défaut cosmétique d\'un cas mineur : réserve.'],
  ] }),
  explore('project-8', 'Le cahier de recette', 'Nuit du 16 au 17 janvier. Ouvre « Recette et PV » : la colonne « Constat » lit l\'état réel de la cible.', 'Classe le cas RC7 (Metabase) en réserve', L => L.pj.rec.res.RC7 === 'Réserve'),
  say('Hypercare et sortie de l\'ancien site', `<p>L'<b>hypercare</b> est la période de surveillance renforcée qui suit la mise en production : astreinte doublée, seuils d'alerte abaissés, point quotidien avec le Service Desk, comparaison des ventes avec la même période. Deux semaines ici.</p><p>Pendant ce temps, on garde le filet : VM source éteintes mais intactes, instantanés conservés, export final archivé. On remonte le TTL à 3 600 s après 48 heures de stabilité. Le démontage (suppression des instantanés, restitution de la salle) n'intervient qu'<b>après</b> l'hypercare, au comité de clôture.</p>`),
  quiz(`Trois jours après la bascule, Quentin propose de supprimer les instantanés <code>avant_bascule</code> pour libérer de l'espace sur pve-stade. Que réponds-tu ?`,
    [`Oui, puisque la bascule a réussi et que la cible tourne correctement depuis trois jours`, `Non : on les garde jusqu'à la fin de l'hypercare, ils sont le dernier recours en cas de défaut de données`, `Oui, à condition de garder l'export final : il remplace parfaitement les instantanés`],
    1,
    `L'hypercare existe parce que certains défauts n'apparaissent qu'après quelques jours (un traitement mensuel, un cas de remboursement rare). Tant qu'elle dure, l'état de départ complet doit rester disponible. L'export final contient la base, mais pas les VM (configuration, application, médias) : il ne remplace pas les instantanés. L'espace sur un Proxmox qui sera éteint en février n'est pas un enjeu.`),
  say('Le retour d\'expérience', `<p>Le bilan à chaud se fait dans la semaine, le bilan de clôture après l'hypercare. Sa règle d'or : <b>sans blâme</b>. On cherche des causes dans le système (le processus, les tests, les outils), jamais un coupable. Une équipe qui craint le bilan cache ses erreurs ; la suivante les répète.</p><div class="duo"><div><h4>Utile</h4><p>« Tester les flux tiers par un appel authentifié de bout en bout, pas par un point de santé. » → action : ajouter le critère C7 au GO/NO-GO, porté par Quentin.</p></div><div><h4>Inutile</h4><p>« Sofiane aurait dû penser à la liste blanche. » Personne n'apprend rien, et la prochaine fois, personne ne le dira.</p></div></div><p>Chaque enseignement retenu devient une <b>action</b> avec un responsable. Sinon, c'est une anecdote.</p>`),
  game('match', 'De l\'enseignement à l\'action', 'Associe chaque enseignement à l\'action qui en découle.', { pairs: [
    ['Le flux de paiement avait été « testé » par un point de santé public', 'Critère GO/NO-GO : appel authentifié depuis la cible'],
    ['Le risque « flux tiers » était identifié mais sous-coté', 'Réévaluer le registre des risques à chaque jalon'],
    ['Le retour DNS a pris 5 minutes grâce au TTL abaissé à l\'avance', 'Inscrire l\'abaissement du TTL au modèle de runbook'],
    ['La répétition a révélé une restauration de 24 minutes en série', 'Rendre la répétition chronométrée obligatoire'],
  ] }),
  recap(['Recette : parcours métier sur la cible ; PV signé par le métier, avec réserves suivies', 'Hypercare : surveillance renforcée, filet de sécurité conservé jusqu\'au bout', 'Retour d\'expérience sans blâme : des causes, pas des coupables', 'Chaque enseignement devient une action avec un responsable']),
  ],
  cards: [
    ['Quelles sont les trois issues d\'un PV de recette ?', 'Recette prononcée sans réserve, prononcée avec réserves (suivies), ou refusée (cas critique KO).'],
    ['Que doit porter une réserve de recette ?', 'Une description de l\'écart, un responsable et une échéance.'],
    ['Qu\'est-ce que l\'hypercare ?', 'La période de surveillance renforcée qui suit une mise en production, avant le démontage de l\'ancien environnement.'],
    ['Quand supprimer les instantanés pris avant la bascule ?', 'Après la fin de l\'hypercare, au comité de clôture : ils sont le dernier recours en cas de défaut de données.'],
    ['Quelle est la règle d\'or d\'un retour d\'expérience ?', 'Sans blâme : chercher des causes dans le système et produire des actions, jamais désigner un coupable.'],
  ] },

// =================================================================== 11
{ id: 'c11', name: 'Finale', title: 'La seconde nuit', mins: 50,
  pitch: 'Samedi 16 janvier, 22 h 40. Monetis a autorisé l\'adresse. Une semaine de ventes à rattraper, et le projet à refermer.',
  learn: ['Intégrer un retour d\'expérience dans les critères de décision', 'Mener une bascule complète de bout en bout', 'Refermer le projet : recette, communication, bilan, hypercare'],
  scenes: [
  say('Samedi 16 janvier, 22 h 40', `<p>Monetis a confirmé jeudi l'ajout de 198.51.100.21 (ticket MON-48213). Mais tu ne crois plus un ticket sur parole : le GO/NO-GO de ce soir comporte un <b>septième critère</b>, issu de la nuit 1. Il se démontre depuis la cible, avec le vrai jeton :</p><pre class="cfgx">ssh bil-app11
curl -sS -H "Authorization: Bearer $(sudo cat /etc/billetterie/psp.token)" https://api.monetis.eu/v2/merchants/AUR001/ping
<span class="ok">{"merchant":"AUR001","source_ip":"198.51.100.21","allowlisted":true,"mode":"live"}</span></pre><p>Une semaine a passé : la source a pris des commandes, des visuels ont été purgés, la cible contient encore la base de la nuit 1. Rien de la première nuit ne se réutilise tel quel, sauf la méthode.</p>`),
  quiz(`La base restaurée sur bil-db11 lors de la nuit 1 est encore là. Que faire de l'export <code>billetterie-final.dump</code> du 9 janvier ?`,
    [`Ne pas le réutiliser : refaire un export de la base figée ce soir, puis restaurer avec --clean`, `Le restaurer à nouveau, puis rattraper la semaine en rejouant les commandes à la main`, `Le garder tel quel : la cible contient déjà ces données, il suffit de basculer le DNS`],
    0,
    `L'export du 9 janvier ne contient pas la semaine de ventes qui a suivi le retour arrière : le réutiliser perdrait des milliers de commandes. On refait le gel, un export frais, et on restaure en remplaçant l'ancienne base (<code>--clean --if-exists</code>). Rejouer des commandes à la main est infaisable et dangereux ; basculer sur la base du 9 janvier, c'est exactement la perte de données que le projet devait empêcher.`),
  say('Ce qui change ce soir', `<div class="idgrid"><div><b>Critère C7</b><span>Appel authentifié au prestataire depuis bil-app11, démontré avant le GO.</span></div><div><b>Données fraîches</b><span>Médias avec <code>--delete</code> (12 visuels purgés), export et restauration de ce soir.</span></div><div><b>Instantanés</b><span><code>avant_bascule2</code> : ceux du 9 janvier ne représentent plus l'état de départ.</span></div><div><b>Clôture</b><span>Réouverture avant 3 h, PV signé par Thomas, annonce aux clients, bilan à chaud, hypercare.</span></div></div><p>Et la source, cette fois, reste figée et <b>désactivée</b> après la réouverture : un redémarrage intempestif de bil-app01 ne doit pas relancer un second écrivain.</p>`),
  game('order', 'La nuit complète', 'Remets la seconde nuit dans l\'ordre, de la décision à la clôture.', { items: ['Démontrer l\'appel authentifié au prestataire depuis la cible', 'GO consigné par Karim, critère C7 compris', 'Gel complet de la source et instantanés avant_bascule2', 'Médias, export frais, transfert, restauration avec --clean', 'Démarrage de la cible et test par curl --resolve', 'Bascule DNS, attente du TTL, achat de recette à 201', 'Réouverture sur la cible, source désactivée', 'PV signé, annonce de réouverture, bilan à chaud'] }),
  say('À toi', `<p>Tu as tout : la note de cadrage validée, le planning tenu, les risques traités, le runbook minuté, le retour arrière testé et déjà joué une fois, la communication prête. Le terminal du bastion et la console sont ouverts.</p><p>Karim a juste une demande, au téléphone : « Cette fois, je veux le PV et le bilan avant d'aller me coucher. »</p>`),
  mission('project-8', 'Mission 8 : la seconde nuit', 'Du GO/NO-GO au bilan : basculer, rouvrir avant 3 h, faire prononcer la recette, refermer le projet.'),
  recap(['Un enseignement devient un critère de décision : C7 se démontre depuis la cible', 'Rien de la nuit précédente ne se réutilise tel quel, sauf la méthode', 'Réouverture après un achat de recette réussi, source figée et désactivée', 'Le projet se referme : PV, communication, bilan sans blâme, hypercare']),
  ],
  cards: [
    ['Pourquoi refaire un export lors de la seconde nuit ?', 'L\'ancien ne contient pas les ventes de la semaine écoulée : le réutiliser perdrait des commandes.'],
    ['Comment démontrer qu\'un prestataire de paiement accepte la cible ?', 'Par un appel authentifié depuis la cible, avec le vrai jeton, qui confirme que l\'adresse de sortie est autorisée.'],
    ['Pourquoi désactiver les services de la source après la réouverture ?', 'Pour qu\'un redémarrage de l\'ancienne VM ne relance pas un second écrivain sur une base divergente.'],
    ['Quand rouvrir la cible au public ?', 'Après un achat de recette réussi par le nom public, et avant le point de non-retour prévu (3 h).'],
    ['Que contient la clôture d\'un projet de bascule ?', 'Le PV de recette, la communication de fin, le bilan sans blâme et le passage en hypercare jusqu\'au démontage.'],
  ] },
];
})(typeof window !== 'undefined' ? window : globalThis);

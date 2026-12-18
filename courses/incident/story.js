(function (G) {
'use strict';
const say = (t, b) => ({k: 'say', t, b});
const quiz = (q, o, a, e, intuition = false) => ({k: 'quiz', q, o, a, e, ...(intuition ? {try: true} : {})});
const game = (g, t, b, opts = {}) => ({k: 'game', g, t, b, opts});
const mission = (n, t, b) => ({k: 'mission', lab: 'incident-' + n, t, b});
const explore = (n, t, b, goal, c) => ({k: 'explore', lab: 'incident-' + n, console: 'cell', t, b, goal: {t: goal, c}});
const recap = (...pts) => ({k: 'recap', pts});
const chapter = (n, title, mins, pitch, learn, scenes, cards) => ({
 id: 'c' + n, name: n === 0 ? 'Prologue' : n === 11 ? 'Finale' : 'Chapitre ' + n,
 title, mins, pitch, learn, scenes, cards
});
const source = (url, label) => '<p><a href="' + url + '" target="_blank" rel="noopener noreferrer">' + label + '</a></p>';
const achievements = [
 ['garde', 'Garde vérifiée', 'Éprouver le canal de repli, le mandat et l’escalade de l’astreinte.'],
 ['qualification', 'Signal corroboré', 'Recouper les journaux et établir le périmètre initial de T42.'],
 ['priorite', 'Cellule mobilisée', 'Qualifier l’impact, l’urgence et les responsabilités de la cellule.'],
 ['scelles', 'Garde transférée', 'Remettre au coffre deux pièces vérifiées et travailler sur leurs copies.'],
 ['confinement', 'Flux maîtrisés', 'Interrompre l’export tout en préservant les entrées et l’agent.'],
 ['avis', 'Horloges tenues', 'Déposer les transmissions et distinguer leurs faits générateurs.'],
 ['reprise', 'Recette franchie', 'Reconstruire et prouver le fonctionnement avant la remise en service pilote.'],
 ['relance', 'Relève bouclée', 'Traiter une récidive, déposer le rapport et rendre le RETEX exécutable.']
];
G.COURSE = {
 termBanner: 'Bastion de collecte Aurora · help pour le module ir · horaire UTC dans le dossier',
 ach: achievements.map(([id, ...labels]) => ['incident-' + id, ...labels]),
 missionAch: Object.fromEntries(achievements.map(([id], i) => ['incident-' + (i + 1), 'incident-' + id]))
};
G.CHAPTERS = [
chapter(0, 'Le premier appel', 9, 'Un lot inattendu sort de la billetterie. Tu dois transformer un signal confus en travail coordonné.',
 ['Reconnaître le signal qui exige un triage', 'Distinguer les hypothèses, les faits et les arbitrages', 'Utiliser les vues de la cellule Aurora'],
 [
 say('08 h 10 UTC au stade', `<p>Mardi 8 décembre 2026. Léa ouvre la permanence du Service Desk quand Thomas l’appelle depuis le siège. Le portail a terminé un lot de billetterie pendant le gel. L’affichage est vert et les agents du stade scannent les premiers billets de test. L’anomalie est dans la destination du traitement et dans son absence de mandat. Un deuxième appel arrive, cette fois au sujet d’un pic de charge sur <code>mon01</code>.</p>
 <p>Tu es Quentin, au poste <code>adm-ql01</code>. Karim te demande un premier point dans quinze minutes. Tu peux examiner les capteurs, chercher la première transaction confirmée et faire valider des mesures qui laissent les guichets ouverts. Léa consigne les informations au fur et à mesure. Chaque décision relève d’une personne, s’appuie sur une source et doit pouvoir être revue par la prochaine garde.</p>
 <p>Le cours <em>Anatomie d’un rançongiciel</em> traite les traces de l’attaque. Ici, ton rôle consiste à commander la réponse. Le cas Aurora combine un écart de confidentialité, un besoin de continuité et une seconde file découverte à la relève.</p>`),
 quiz('Quel serait ton premier pari quand la billetterie répond encore ?', ['Ouvrir un ticket au prestataire et attendre son diagnostic avant d’agir', 'Chercher ce qui arrive au lot et déterminer si des données sortent encore', 'Éteindre le portail avant de demander qui s’en sert'], 1,
  'Un service joignable peut perdre des données. Observer la transaction, l’autorisation et l’activité résiduelle donne de quoi décider. Attendre le diagnostic d’un tiers laisse la perte se poursuivre sans décision interne. Un arrêt général change l’état technique et peut interrompre les entrées.', true),
 say('Donner un objet à la cellule', `<p>Le premier point tient en quatre questions : quel service est touché, quel dommage se poursuit, qui décide et quand revient-on sur la décision ? Un incident de sécurité peut toucher l’intégrité d’un compte, la confidentialité d’un fichier ou la disponibilité d’un service. La crise apparaît quand les conséquences, l’incertitude ou les arbitrages dépassent le fonctionnement courant. Le plan local fixe qui convoque la cellule et qui prend la relève si cette personne est indisponible.</p>
 <p>Une hypothèse guide l’enquête, un fait cite sa source, une décision désigne un mandat. « Le proxy a vu T42 à 08 h 07 UTC » décrit un fait. « La file locale a rejoué le lot » reste une hypothèse tant qu’aucune preuve unique ou corroboration ne l’établit. « Karim suspend l’export jusqu’au point de 08 h 30 » engage une mesure, un signataire et un horizon. Ces catégories permettent à Hugo de reprendre le dossier sans interroger toute l’équipe.</p>
 <div class="tip">Un ticket de disponibilité peut rester vert alors que le volet de confidentialité exige une mobilisation immédiate.</div>`),
 say('Deux instruments, un dossier', `<p>Dans <b>IRIS</b>, la plateforme de gestion des incidents de la cellule (onglet <b>Cellule de crise</b>), la Synthèse montre les arbitrages du mandat, la Main courante suit l’ordre des écritures et la Chronologie rapproche les heures où les faits se sont produits. Une téléphonie de secours peut permettre de réunir l’équipe si l’identité principale est en panne. Les répertoires techniques distribués à l’équipe servent, eux, à reproduire les constats.</p>
 <p>Le bastion de l’exercice affiche les mêmes actifs et pièces. <code>ir hosts</code> liste les systèmes du périmètre, <code>ir events web01</code> relève les observations du frontal, <code>ir log</code> suit les écritures. En vue scindée, une décision de confinement apparaît dans <code>ir status</code> après sa validation côté console. La console et le terminal sont locaux à la simulation ; les destinataires et accusés sont représentés par des états du dossier.</p>
 <p>Utilise un lot vide et un billet synthétique pour les tests. Ils distinguent un chemin bloqué et un service maintenu avec des résultats indépendants du trafic des clients.</p>`),
 explore(2, 'Faire un premier relevé', 'Dans Actifs, ouvre web01 et examine le journal du capteur.', 'Cliquer sur Relever dans le journal de web01.', L => L.seen['web01/events'] != null),
 game('sort', 'Trois natures d’information', 'Classe les phrases selon leur nature opérationnelle.', {cats:['Fait','Hypothèse','Décision'], items:[
  ['T42 apparaît dans le journal du proxy à 08 h 07 UTC.',0,'L’heure et la source sont vérifiables.'],
  ['La file locale a peut-être rejoué le lot.',1,'Il faut une trace de la file ou une corroboration.'],
  ['Karim suspend l’export jusqu’à la revue de 08 h 30.',2,'La mesure est attribuée et bornée dans le temps.'],
  ['Selon le collecteur, le billet synthétique a laissé un reçu.',0,'Une source observable atteste le résultat du test.']
 ]}),
 say('La cellule de crise', `<p>Quand Karim convoque la <b>cellule de crise</b>, il réunit un petit groupe pour la durée de l’incident, chacun dans un rôle unique. Image utile : une équipe de pompiers. Un chef d’agrès décide, un équipier tient la lance, un autre note les heures et parle à la radio. Personne ne fait tout.</p>
 <p>Chez Aurora, Karim est le <b>pilote</b> : il arbitre. Léa est la <b>secrétaire</b> : elle tient la main courante. Toi, Quentin, tu es l’<b>opérateur</b> : tu exécutes et tu vérifies. D’autres rôles rejoignent la cellule selon le cas.</p>`),
 game('match', 'Qui fait quoi dans la cellule ?', 'Associe chaque rôle à sa responsabilité pendant la crise.', {pairs:[
  ['Pilote (Karim)','Arbitre, dans son mandat, et fixe l’heure de la prochaine revue'],
  ['Secrétaire (Léa)','Consigne faits, hypothèses et décisions avec leur heure'],
  ['Opérateur (Quentin)','Exécute la mesure décidée et rapporte le résultat vérifié'],
  ['Référent métier (Sofiane)','Décrit l’effet d’une mesure sur les guichets et les ventes'],
  ['DPO, délégué à la protection des données','Évalue le risque pour les personnes dont les données sortent'],
  ['Porte-parole','Seule voix autorisée face à la presse, à partir de faits validés']
 ]}),
 say('La boucle de la première heure', `<p>Avant le point de situation, construis une base commune : ce que l’on sait, ce que l’on ignore, les dommages possibles si rien ne change et les options immédiatement à portée. Dans cette boucle, le pilote choisit le périmètre d’action, l’opérateur confirme ce qui a effectivement changé et la secrétaire relève les heures. Si un autre indicateur réapparaît, reprends la qualification au niveau approprié.</p>
 <p>Il reste parfois un arbitrage difficile : prélever une trace volatile prend du temps et modifie un état qui peut évoluer, alors qu’un transfert encore ouvert menace des personnes. Le responsable mandaté choisit le séquencement selon le dommage observé et la capacité d’isoler sans éteindre. Une action justifiée et horodatée donne de quoi reprendre la décision quand les nouvelles données arrivent.</p>
 <p>À la relève, la preuve la plus utile peut être la différence entre un soupçon et un constat. Une liste d’indicateurs sans état de validation ni fenêtre de visibilité ne dit pas où examiner le prochain risque.</p>`),
 recap('Observe le service, le dommage et l’activité résiduelle.', 'Distingue fait sourcé, hypothèse et décision mandatée.', 'Le bastion et la console suivent le même dossier.')
 ],
 [
 ['Quelle propriété peut être atteinte alors que le portail répond ?', 'La confidentialité ou l’intégrité, indépendamment de la disponibilité du portail.'],
 ['Quel est le rôle d’une hypothèse dans la main courante ?', 'Guider une vérification concrète et révisable.'],
 ['Qu’est-ce qu’une décision de cellule doit désigner ?', 'La mesure, son responsable, son périmètre et le moment ou critère de réexamen.'],
 ['Quelle vue ordonne les faits par heure de survenue ?', 'La Chronologie. La Main courante peut suivre l’ordre de saisie.'],
 ['À quoi sert un billet synthétique ?', 'À exercer un parcours de validation reproductible sans sélectionner un billet réel.'],
 ['Quels sont les trois rôles de base d’une cellule de crise ?', 'Le pilote arbitre, la secrétaire tient la main courante, l’opérateur exécute et vérifie.']
 ]),
chapter(1, 'Inscrire la réponse dans le CSF 2.0', 13, 'Karim demande de relier les gestes de garde aux résultats attendus par l’organisation.',
 ['Nommer les six fonctions du CSF 2.0', 'Lire le modèle de réponse de la SP 800-61r3', 'Associer les arbitrages à des résultats et à des preuves'],
 [
 say('La révision parue en avril 2025', `<p>La <b>NIST SP 800-61 Rev. 3</b>, publiée en avril 2025, porte le titre <i>Incident Response Recommendations and Considerations for Cybersecurity Risk Management: A CSF 2.0 Community Profile</i>. Le NIST (<i>National Institute of Standards and Technology</i>) est l’organisme de normalisation américain dont les guides servent de référence partout. Elle remplace la révision 2 et organise la réponse à incident dans la gestion continue des risques. Le <b>CSF 2.0</b> (<i>Cybersecurity Framework</i>, le cadre de cybersécurité du NIST) désigne six fonctions : <b>Govern</b>, <b>Identify</b>, <b>Protect</b>, <b>Detect</b>, <b>Respond</b> et <b>Recover</b>.</p>
 <p>Dans le modèle de la révision 3, Govern, Identify et Protect soutiennent la préparation ; Detect, Respond et Recover structurent le traitement de l’incident. L’amélioration redonne des éléments aux différentes fonctions, y compris pendant une réponse. Une mesure de confinement peut montrer qu’un accès est trop large, puis déclencher immédiatement une évolution du parc ou du mandat.</p>
 <p>Tu entendras parfois « préparation, détection et analyse, confinement, éradication, rétablissement, retour d’expérience ». Cette lecture correspond au modèle de la révision précédente et reste un vocabulaire pratique. Le profil de la révision 3 relie ces activités à des résultats du CSF et favorise la rétroaction continue.</p>` +
 source('https://csrc.nist.gov/pubs/sp/800/61/r3/final','NIST SP 800-61 Rev. 3 · publication officielle')),
 game('order', 'Les six phases, version Aurora', 'Remets les phases classiques de la réponse dans l’ordre, chacune avec son geste chez Aurora. Le bon sens suffit : on ne répare pas avant d’avoir arrêté la fuite.', {items:[
  'Préparation · tester la garde sans le SSO',
  'Détection et analyse · recouper T42 sur le proxy et l’application',
  'Confinement · bloquer la sortie du lot, garder les guichets',
  'Éradication · réduire le rôle du compte et changer son secret',
  'Rétablissement · rouvrir un guichet pilote après la recette',
  'Retour d’expérience · transformer le défaut en action datée'
 ]}),
 say('Six phases, une boucle', `<p>Ces six étapes restent le vocabulaire courant des équipes. Retiens ce qu’elles produisent. La <b>préparation</b> donne des rôles et des moyens testés. La <b>détection et analyse</b> fait d’un signal un incident qualifié. Le <b>confinement</b> arrête le dommage. L’<b>éradication</b> retire la cause. Le <b>rétablissement</b> rend le service sous contrôle. Le <b>retour d’expérience</b> (RETEX) nourrit la préparation suivante.</p><p>Dans la vraie vie, on fait souvent des allers-retours : un nouvel indice ramène de l’éradication à l’analyse. C’est ce que le profil du CSF 2.0 met en avant.</p>`),
 quiz('Karim modifie les délégations de garde et valide un accès indépendant. Quelle lecture correspond au profil ?', ['Recover contient toute préparation, même hors incident', 'Seul Detect concerne la capacité de répondre', 'Govern et Protect contribuent à la préparation de futures réponses'], 2,
  'Les décisions, responsabilités et politiques relèvent de la gouvernance ; la mise en place d’un canal indépendant soutient la protection. Detect ouvre le traitement quand les événements adverses sont observés et analysés. Recover restaure les capacités affectées.'),
 say('Lier les capacités aux résultats', `<div class="idgrid">
 <div><b>Govern</b><span>Définir l’autorité de Karim et l’escalade du suppléant. Résultat vérifiable : une délégation signée avec périmètre et horaire de revue.</span></div>
 <div><b>Identify</b><span>Cartographier la billetterie, ses dépendances et la responsabilité du lot. Résultat vérifiable : une vue qui distingue validation, export et canal d’administration.</span></div>
 <div><b>Protect</b><span>Préparer le bastion, la rétention des journaux, les copies éprouvées et les moyens de repli. Résultat vérifiable : un accès de secours utilisé lors d’un exercice.</span></div>
 <div><b>Detect</b><span>Observer et analyser des événements adverses. Résultat vérifiable : une transaction corrélée avec une fenêtre et un niveau de confiance.</span></div>
 <div><b>Respond</b><span>Gérer, analyser, communiquer et atténuer. Résultat vérifiable : mesure ciblée, reçu et résultat du test de rejet.</span></div>
 <div><b>Recover</b><span>Exécuter et communiquer la reprise. Résultat vérifiable : validation métier puis retrait décidé si un contrôle échoue.</span></div>
 </div><p>Une même situation teste plusieurs fonctions, car les preuves techniques circulent de l’analyse vers les décideurs puis reviennent aux responsables de service.</p>`),
 say('Un profil cible se teste', `<p>Karim compare les capacités observées et un objectif local. Aujourd’hui, la garde peut se réunir quand tout fonctionne, mais le salon disparaît dès que l’identité principale tombe. À l’état cible, le suppléant rejoint le canal indépendant en moins de dix minutes après le déclenchement et accuse nominativement réception. Pour évaluer l’écart, Léa chronomètre la même injection avec un titulaire différent et vérifie que les entrées au stade restent pilotables.</p>
 <p>Un résultat peut être atteint par des moyens différents selon le contexte. Dans une petite garde, une fiche de rappel tenue hors ligne peut suffire à démarrer, alors qu’une équipe distribuée a besoin d’un service de coordination éprouvé. Le cadre commun aide à parler de la même capacité pendant l’audit, le suivi des risques et l’exercice.</p>
 <p>Un propriétaire et une preuve servent à fermer chaque écart. « Document relu » indique une activité. « Suppléant identifié, authentifié et capable de déclarer l’incident lors de la panne simulée » mesure un résultat.</p>`),
 game('match', 'Cartographier les fonctions', 'Associe chaque capacité dominante à sa fonction du CSF 2.0.', {pairs:[
  ['Govern','Signer le mandat et l’escalade'], ['Identify','Cartographier les dépendances du guichet'],
  ['Protect','Éprouver le canal d’identité indépendant'], ['Detect','Qualifier les événements du proxy'],
  ['Respond','Segmenter la sortie et contrôler l’effet'], ['Recover','Valider le service avant réouverture']
 ]}),
 say('Transformer un incident en capacité', `<p>Une fois l’export contenu, le dossier n’attend pas la réunion de fin pour transmettre une amélioration urgente. Si l’équipe découvre un angle mort de télémétrie sur les terminaux de prêt, elle ouvre une tâche d’inventaire et assigne un propriétaire avant la relève. L’expérience du traitement actualise Identify. Les politiques d’accès et de rétention actualisent Protect et Govern. Le futur exercice rejoue le défaut pour mesurer la nouvelle capacité de réponse.</p>
 <p>Une métrique de disponibilité et un délai d’alerte mesurent des choses différentes. Pour interpréter un délai de confinement, fixe son point de départ, son point d’arrêt et la preuve du résultat. Prends pour exemple l’heure du signal confirmé et l’heure du refus de la sonde, avec la marge due à la fréquence de collecte. Un tableau sans ces définitions mélange des situations et peut rendre un changement de méthode invisible.</p>
 <p>Dans les missions, une décision apparaît comme acquise quand l’état du modèle traduit un résultat. Le même principe guide un exercice sur table : observe la manière dont la capacité fonctionne au moment utile.</p>`),
 recap('Le profil NIST SP 800-61r3 s’appuie sur les six fonctions du CSF 2.0.', 'Govern, Identify et Protect soutiennent la préparation.', 'Detect, Respond et Recover traitent l’incident et alimentent l’amélioration.')
 ],
 [
 ['Quelle publication NIST de 2025 relie gestion des incidents et CSF 2.0 ?', 'La SP 800-61 Rev. 3, publiée en avril 2025.'],
 ['Quelles sont les six fonctions du CSF 2.0 ?', 'Govern, Identify, Protect, Detect, Respond et Recover.'],
 ['Quelles fonctions soutiennent la préparation dans le modèle r3 ?', 'Govern, Identify et Protect.'],
 ['Quelles fonctions structurent le traitement de l’incident dans le modèle r3 ?', 'Detect, Respond et Recover.'],
 ['Quel exemple permet de mesurer le délai de confinement ?', 'L’intervalle entre le signal confirmé et le refus vérifié par une sonde, avec les deux sources horodatées.'],
 ['Quelles sont les six phases classiques de la réponse à incident ?', 'Préparation, détection et analyse, confinement, éradication, rétablissement, retour d’expérience.']
 ]),
chapter(2, 'Préparer les rôles et les moyens', 17, 'L’équipe teste la garde avec le SSO indisponible et le titulaire déjà mobilisé.',
 ['Écrire un playbook avec des seuils observables', 'Désigner un titulaire et une bascule d’astreinte', 'Préparer les contacts institutionnels et les engagements d’assurance'],
 [
 quiz('Le document de garde est complet et accessible dans le tenant principal. Quel essai pourrait te surprendre ?', ['Le relire en réunion avec toute la garde', 'Simuler la perte du tenant en pleine garde', 'Faire accuser lecture du document par chaque titulaire'], 1,
  'La perte de l’identité retire souvent les moyens de coordination et d’accès au playbook. Une injection réaliste vérifie le canal de repli et le suppléant. Une relecture ou un accusé de lecture se déroulent dans le tenant qui fonctionne et ne testent pas cette dépendance.', true),
 say('Du seuil au retour arrière', `<p>Un <b>playbook</b> donne un déclencheur, une qualification initiale, des rôles et un chemin vers une action vérifiable. À Aurora, la confirmation d’un lot actif hors mandat autorise un isolement ciblé après accord du pilote. Le playbook précise le périmètre du filtre, le risque sur le contrôle aux portes, le moyen de préserver la collecte, la référence à consigner et l’heure de révision. Une variante décrit ce qui change si le flux a cessé ou si un seul capteur reste joignable.</p>
 <p>La fiche d’astreinte ajoute le titulaire, le suppléant, un délai de bascule et un numéro de secours. Un accusé nominatif permet de démontrer que l’appel a été repris. Un moyen de réunion indépendant de la production doit également donner un contrôle sur les invitations, une manière de retirer les anciens accès et un espace où les décisions sensibles restent protégées.</p>
 <p>Quand Hugo bascule sur Léa après dix minutes, elle sait qui peut décider si Karim est indisponible. Le mandat écrit doit couvrir l’acte réel attendu, par exemple la suspension du seul export pendant quinze minutes avec revue explicite.</p>`),
 say('Contacts hors production', `<p>L’équipe prépare hors crise une fiche de contact institutionnelle vérifiée. Le CERT-FR, rattaché à l’ANSSI, traite techniquement des incidents pour ses publics de compétence. Le bon canal dépend de l’organisation, du cadre juridique et du type d’assistance. À Aurora, le juridique fixe le destinataire du scénario, Léa vérifie le domaine officiel depuis le poste sain et l’équipe convient d’une voie de transmission avant de remettre des traces sensibles.</p>
 <p>La fiche de contact comporte un responsable de la vérification, une date et le lien officiel. Elle garde un moyen de rappel indépendant en cas de panne ou de doute. Demander de l’assistance technique, notifier une autorité en vertu d’un texte (par exemple la CNIL, Commission nationale de l’informatique et des libertés, pour une fuite de données personnelles) et ouvrir un sinistre auprès de l’assureur sont des actions distinctes qui produisent chacune une trace. Le chapitre 8 détaille ces dépôts et leurs délais.</p>
 <p>Un premier contact apporte des faits concis, la criticité, les moyens de rappel et les informations que l’équipe peut partager sur ce canal. Le volume de traces transmises répond au besoin et au niveau de protection convenu.</p>` +
 source('https://cert.cyber.gouv.fr/contact/','CERT-FR · contacts et déclaration d’incident')),
 game('order', 'Tester le rappel', 'Place les actions de préparation puis la bascule simulée dans l’ordre.', {items:[
  'Vérifier le numéro de secours et le mandat du suppléant',
  'Injecter la perte du canal ordinaire',
  'Déclencher la garde et mesurer l’absence d’accusé',
  'Basculer après le délai prévu et obtenir un accusé nominatif',
  'Tracer le résultat et reprogrammer l’essai sur les écarts'
 ]}),
 say('Assurance, contrats et consentement aux frais', `<p>La cyber-assurance se prépare en lisant la police et ses annexes avec le courtier ou le juridique. Les délais de déclaration, les exclusions, les prestations éligibles, les obligations de coopération et les prestataires approuvés varient selon le contrat. Celui d’Aurora exige l’accord préalable pour certaines dépenses de réponse. Dans une situation réelle, conserve le numéro du dossier, le gestionnaire qui autorise la dépense et la portée écrite de son accord.</p>
 <p>Le contrat d’Ondalis précise séparément le délai de mobilisation, les droits de collecte et la remise des éléments à Aurora. Dans un exercice, vérifie que le prestataire joignable a réellement l’accès de secours prévu, et qu’il peut remettre des copies contrôlées. L’entreprise de réponse, l’assureur et le contact institutionnel peuvent avoir des obligations de confidentialité et des canaux différents.</p>
 <p>Le référentiel de garde rassemble les références utiles avec un accès hors production et une revue périodique. Les premières minutes doivent permettre de choisir une voie connue, y compris si un fournisseur est lui-même affecté.</p>`),
 quiz('Le contrat d’Aurora exige l’accord préalable sur l’intervention d’un prestataire agréé. Que doit conserver Léa ?', ['Le devis signé du prestataire, transmis à l’assureur après paiement', 'Le reçu CNIL, qui atteste que l’incident est déclaré', 'Le numéro de sinistre, le nom du gestionnaire et l’autorisation motivée'], 2,
  'L’accord écrit et le périmètre relient la dépense à la police applicable. Un devis transmis après paiement arrive après la dépense que l’accord devait précéder. Le reçu CNIL prouve une transmission réglementaire distincte.'),
 say('Préparer un test de garde', `<p>Un exercice sur table confronte les rôles, les décisions et la circulation de l’information. L’animation bâtit une suite d’injections et l’observation recueille des critères définis à l’avance. Ici, la perte du SSO oblige Léa à basculer le canal ; un appel de la direction demande un arbitrage sur les guichets ; le défaut d’accès d’Ondalis vérifie les contacts et les mandats. Chaque inject décide du travail à observer et d’une limite explicite pour les participants.</p>
 <p>Prends un délai mesurable : vingt-sept minutes entre le signal et le premier point fiable lors de l’essai précédent. Décris « point fiable » comme une situation corroborée, reconnue par le pilote, avec un prochain rendez-vous. Après adaptation, rejoue l’injection. Si le premier message part vite mais sans accord sur le périmètre, le résultat de coordination reste incomplet.</p>` +
 source('https://messervices.cyber.gouv.fr/guides/organiser-un-exercice-de-gestion-de-crise-cyber','ANSSI · organiser un exercice de gestion de crise cyber')),
 explore(1, 'Mettre la garde en place', 'Dans Procédures, ouvre la fiche Astreinte puis son arbitrage. Le cas prévoit un rappel et un suppléant vérifiés.', 'Valider l’arbitrage Astreinte.', L => L.readiness?.roster?.backup === 'Léa'),
 mission(1, 'Préparer la relève', 'Valide les six capacités de préparation et le jalon du prochain exercice.'),
 recap('Le playbook précise un déclencheur et une décision vérifiable.', 'La garde se teste avec un moyen d’accès indépendant et une bascule nominative.', 'Les voies CERT-FR, contractuelle et assurantielle sont préparées par leurs responsables.')
 ],
 [
 ['Que contient une délégation de crise exploitable ?', 'Le signataire, le périmètre de décision, le titulaire ou suppléant et le moment ou critère de réexamen.'],
 ['Quel état prouve une bascule d’astreinte ?', 'Un accusé nominatif du suppléant via un canal testé dans le délai prévu.'],
 ['Comment valider la destination d’un signalement CERT-FR ?', 'Consulter la référence institutionnelle officielle et convenir du canal avant d’envoyer des éléments sensibles.'],
 ['Où vérifier la couverture d’un prestataire et l’accord préalable ?', 'Dans le contrat de cyber-assurance applicable, avec le courtier ou le juridique.'],
 ['Qu’est-ce qu’une injection dans un exercice ?', 'Un événement scénarisé qui provoque une réaction observable au cours de l’exercice.']
 ]),
chapter(3, 'Détecter, recouper, qualifier', 18, 'Trois capteurs décrivent une fenêtre commune et le propriétaire du service confirme l’écart.',
 ['Normaliser les heures sans perdre les valeurs brutes', 'Corréler une transaction sur deux sources distinctes', 'Contextualiser un indicateur et déclarer l’incident'],
 [
 quiz('Deux événements Windows sont proches de T42. Quelle vérification ferait de leur rapprochement une piste de travail ?', ['Constater que les deux événements tombent dans la même minute', 'Retrouver l’identité, l’heure et le processus associés dans des sources distinctes', 'Retenir le premier événement 4625 comme preuve d’accès'], 1,
  'Le rapprochement de l’identité, du processus et de l’heure donne une piste vérifiable. La proximité temporelle seule ne relie aucun événement au lot. Un 4625 signale un échec d’ouverture de session.', true),
 say('De l’événement au constat corroboré', `<p>Une alerte désigne un signal fourni par un capteur ou une personne. La qualification vérifie sa fiabilité, son périmètre et les conséquences probables. Regarde aussi la santé du capteur : dernière collecte, dérive d’horloge, champs manquants et journaux déposés avec retard. Une absence de résultat a des implications différentes selon que le capteur couvre la période et remonte une trace complète.</p>
 <p>Sur la billetterie, le proxy fournit une réponse et un pair réseau ; le journal de l’application indique le statut métier et le nombre de lignes. La demande T42 apparaît sur <code>poste01</code> et le traitement abouti sur <code>web01</code>. La combinaison d’un identifiant, d’un ordre causal, d’une fenêtre et d’un statut est plus solide qu’un rapprochement basé uniquement sur la même minute.</p>
 <p>Demande au propriétaire si le lot figurait dans un changement approuvé. Si une autorisation apparaît ensuite, une correction de qualification doit citer la nouvelle pièce et l’heure du réexamen. Les écrans Sécurité, Réseau et Métier peuvent chacun avoir une partie différente du contexte.</p>`),
 say('Des chronologies comparables', `<p>Le portail affiche 09 h 07 CET le 8 décembre, le collecteur a enregistré 08:07:00Z. Ces heures coïncident si la conversion est associée à la zone et si les horloges sont correctement synchronisées. Ajoute l’heure normalisée dans une colonne distincte et garde l’heure brute, la source et le niveau de précision. Si une source est décalée de deux minutes lors d’un essai parallèle, documente la méthode et la marge retenue plutôt que de déplacer silencieusement les événements bruts.</p>
 <p>Il existe au moins trois horloges utiles : la survenue, l’ingestion dans le collecteur et la saisie par la cellule. Un capteur hors ligne peut remonter un lot d’événements plus tard. Cette livraison retardée enrichit l’ordre des faits sans déplacer les décisions réellement prises par la garde. Le calcul du délai réglementaire suit encore un autre événement, la prise de connaissance au sens du régime applicable.</p>
 <pre class="cfgx"><span class="cm"># Lecture d’une trace filtrée sur l’identifiant métier</span>
 ir events web01
 grep -n T42 /capteurs/web01.log
 ir events poste01</pre>`),
 quiz('Quel ensemble permet de documenter le succès de T42 ?', ['Le seul code du proxy', 'Le statut métier, la trace proxy, le pivot T42 et la fenêtre documentée', 'Un pic de charge de mon01 près de la même heure'], 1,
  'Le statut applicatif décrit le traitement et le proxy en confirme le passage. T42 et la fenêtre relient les sources. Un code isolé ou une charge CPU sans relation peut correspondre à un autre événement.'),
 say('Le contexte fait l’indicateur', `<p>Le dossier associe <code>192.0.2.44</code> au proxy de <code>web01</code>, à T42 et à la période 08 h 07–08 h 08 UTC. Le scénario utilise une adresse réservée à la documentation. Dans un dossier réel, une IP mutualisée peut changer de rôle ou être partagée par des services légitimes. Pour évaluer une demande de blocage, indique l’actif, la direction, le protocole ou parcours, la fenêtre et la durée de l’action.</p>
 <p>Une indication peut passer de « À vérifier » à « Contextualisé » si une source et une transaction concordent. Un signal explicable reçoit sa propre justification : mon01 a tourné dans une fenêtre de métrologie déjà approuvée. Garde sa trace et la référence du ticket. Cela permet de reprendre le signal si d’autres événements viennent modifier la qualification.</p>
 <p>Le périmètre « poste01 et web01 sur T42 » est une borne observée. Le collecteur peut avoir des angles morts ; indique les actifs et périodes qui restent à examiner.</p>`),
 game('diff', 'Qualifier un indice', 'Identifie le champ qui dégrade la qualité du dossier.', {heads:['Attendu','Dossier reçu'], rounds:[
  {p:'Le proxy a enregistré un export, mais le filtre lui attribue une plage trop large.', f:[['Actif','web01','web01'],['Fenêtre','08 h 07–08 h 08 UTC','Toute la semaine'],['Pivot','T42','T42']], a:1, w:'La portée de l’indicateur dépend de la fenêtre corroborée et reste révisable.'},
  {p:'L’équipe a aligné deux heures, mais a perdu la possibilité de reproduire la conversion.', f:[['Heure UTC','08:07Z','08:07Z'],['Origine brute','09:07 CET','Écrasée'],['Source','Portail','Portail']], a:1, w:'Conserver l’origine rend la conversion et une éventuelle dérive réexaminables.'}
 ]}),
 say('La déclaration change l’organisation', `<p>La déclaration fixe une qualification et déclenche les règles du mandat local. Elle conserve qui a décidé, à quelle heure, à partir de quel constat et quand l’équipe revoit le périmètre. « Export abouti hors mandat, confirmé par le propriétaire ; rapprochement T42 sur poste01 et web01 » donne un objet de travail à la garde. Ajoute les inconnues, par exemple la part de la file antérieure à la fenêtre et les destinataires secondaires.</p>
 <p>Un brouillon de notification peut commencer pendant que l’équipe confirme les volumes et la cause. Les fonctions juridique et protection des données ont besoin de l’heure de connaissance et des éléments disponibles à cet instant. Garde la date de première alerte, la date de première corroboration et la date de qualification séparément. Cela prépare aussi l’explication d’un écart d’information au rapport final.</p>
 <p>Quand des nouveaux éléments apparaissent, écris une correction qui cite la décision initiale. La prochaine garde saura ce qui a changé et quelles protections doivent rester actives.</p>`),
 say('La trousse du premier relevé', `<p>Dans la mission, trois terminaux t’attendent. Sur <code>poste01</code> (Windows), tu lis sans rien modifier. Sur <code>web01</code> et <code>mon01</code> (Linux), tu lis les journaux en UTC pour les comparer sans conversion.</p>
 <pre class="cfgx"><span class="cm"># poste01 · PowerShell, lecture seule</span>
Get-CimInstance Win32_Process
Get-NetTCPConnection -State Established
Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4624,4625} | Format-List
Get-ScheduledTask
<span class="cm"># web01 · horloge du système puis journaux en UTC</span>
date -u
journalctl -u nginx.service --utc --no-pager -n 10
journalctl -u billetterie.service --utc --no-pager -n 10</pre>
 <p>Sur le bastion <code>adm-ql01</code>, <code>help</code> liste les commandes <code>ir</code> et <code>ir decide</code> reprend en ligne de commande les arbitrages de la console. La console seule suffit pour réussir.</p>`),
 game('match', 'Quelle commande pour quelle question ?', 'Associe chaque commande à la question qu’elle t’aide à trancher.', {pairs:[
  ['Get-NetTCPConnection -State Established','Avec quelles adresses le poste parle-t-il en ce moment ?'],
  ['Get-CimInstance Win32_Process','Quels programmes tournent, avec quelle ligne de commande ?'],
  ['Get-WinEvent -FilterHashtable …','Quelles ouvertures de session réussies ou ratées ?'],
  ['Get-ScheduledTask','Une tâche planifiée relance-t-elle quelque chose ?'],
  ['date -u','Quelle heure UTC le serveur affiche-t-il ?'],
  ['journalctl -u billetterie.service --utc','Qu’a fait l’application, horodaté en UTC ?']
 ]}),
 mission(2, 'Deux signaux à recouper', 'Recoupe les journaux Windows et Linux autour de T42, puis consigne l’indicateur contextualisé et le bruit de mon01.'),
 recap('Recoupe au moins le statut métier et l’observation indépendante.', 'Conserve l’heure brute, la zone et l’heure normalisée.', 'Déclare sur des faits connus et tiens les limites ouvertes.')
 ],
 [
 ['Que signifie une absence de trace sans garantie de couverture ?', 'La source n’a pas montré d’événement. Il faut vérifier la visibilité avant de conclure à son absence.'],
 ['Pourquoi conserver l’heure brute d’une trace ?', 'Pour reproduire la normalisation, vérifier le fuseau et documenter une éventuelle dérive.'],
 ['Quel pivot relie le proxy et l’application chez Aurora ?', 'L’identifiant métier T42 dans une fenêtre cohérente.'],
 ['Que faut-il associer à une IP observée ?', 'Une source, un actif, une direction ou un parcours et une fenêtre de visibilité.'],
 ['Pourquoi tracer un signal expliqué par la métrologie ?', 'Pour rendre le classement vérifiable et réouvrable si le dossier change.']
 ]),
chapter(4, 'Trier et conduire le premier point', 17, 'Les ventes approchent. Sépare la gravité de l’impact, l’urgence à agir et le mandat de la cellule.',
 ['Évaluer impact et urgence séparément', 'Distribuer les décisions entre la cellule et les opérateurs', 'Rendre le repli et les actions vérifiables'],
 [
 say('Impact, urgence et risque résiduel', `<p>L’impact décrit les conséquences réelles ou plausibles pour les personnes, les processus et l’organisation. L’urgence correspond au coût d’un délai d’action. La priorité combine ces dimensions suivant une matrice locale. Un export hors mandat de coordonnées clients constitue un impact de confidentialité. Si le compteur du lot continue d’avancer, l’urgence augmente. Le maintien de la disponibilité du portail influence le coût d’une coupure.</p><p>Karim compare le préjudice qui peut encore se produire, le nombre de personnes touchées et la durée nécessaire pour agir. Le classement P1 d’Aurora mobilise le pilote et déclenche la cadence de revue. Les seuils de déclaration externe dépendent de critères juridiques distincts. Une priorité peut changer quand le lot s’arrête, que le périmètre s’élargit ou qu’un incident de plus forte gravité entre dans la file.</p>`),
 say('La matrice de priorité d’Aurora', `<p>Pour ne pas débattre à chaque fois, Aurora croise les deux axes dans une grille affichée en salle de crise. Chaque ligne est un niveau d’impact, chaque colonne un niveau d’urgence.</p>
 <pre class="cfgx"><span class="cm">        différable rapide immédiate</span>
faible      P4       P4      P3
modéré      P3       P3      P2
fort        P2       P2      <span class="ko">P1</span></pre>
 <p>P1 mobilise la cellule de crise avec une revue toutes les quinze minutes ; P4 reste un ticket courant. La <b>gravité</b> se lit sur l’axe de l’impact : elle dit combien c’est grave, pas combien c’est pressé.</p>`),
 game('pick', 'Lire la grille', 'Classe chaque situation avec la matrice d’Aurora.', {rounds:[
  {p:'Le lot T42 emporte des coordonnées de clients et le compteur avance encore.', o:['P3','P1','P2'], a:1, w:'Impact fort, car des données de clients sortent, et urgence immédiate, car chaque minute en ajoute : P1.'},
  {p:'Le flux est arrêté depuis une heure. Il reste à vérifier une ancienne file sur un poste isolé du réseau.', o:['P2','P1','P4'], a:0, w:'L’impact reste fort, mais rien ne sort plus : l’urgence devient rapide, et la grille donne P2.'},
  {p:'Une imprimante du siège affiche une alerte de certificat expiré, sans donnée ni service touché.', o:['P1','P2','P4'], a:2, w:'Impact faible et action différable : P4, un ticket courant traité par le Service Desk.'}
 ]}),
 say('Deux plans pendant le même point', `<p>Le pilote tient l’ordre du jour et tranche dans son mandat. Léa consigne décisions et hypothèses, Quentin exécute et vérifie. Sofiane représente le parcours de validation. Le DPO caractérise la violation et les risques pour les personnes avec le métier et le juridique. La direction prend les décisions qui excèdent la délégation et fixe les ressources disponibles pour le repli.</p><p>Le premier point distingue le plan de sécurité et le plan de continuité. Côté sécurité, stopper les flux et garder les capteurs. Côté continuité, conserver une liste signée, rapprocher les passages et surveiller les files. Une solution de lecture seule peut enlever des fonctions de gestion aux guichets. La cellule note le mode temporaire, son coût et l’action qui permet de le quitter.</p>`),
 quiz('La disponibilité reste à 100 % et le lot emporte encore des coordonnées. Quelle qualification guide la priorité ?', ['Faible impact, car le portail répond', 'Confidentialité fortement affectée et urgence immédiate à cause du flux actif', 'Priorité égale au délai CNIL'], 1,
  'Le dommage de confidentialité est déjà observable et peut s’étendre à chaque traitement. La disponibilité reste une autre dimension. La priorité locale règle la mobilisation, tandis que le RGPD possède son propre fait générateur.'),
 say('L’ordre de parole réduit l’incertitude', `<p>Ouvre par les faits nouveaux et leur niveau de confiance. Fais ensuite expliciter le choix demandé et les deux résultats qui permettront de vérifier l’effet. Karim demande à Quentin de revenir avec les flux refusés et à Sofiane de décrire l’heure d’arrivée et le volume de la file. Léa crée un engagement nominatif, avec une date et le lien vers le point de situation. À quinze minutes, l’équipe décide de maintenir, élargir ou retirer la mesure.</p><p>Le tableau des actions fonctionne aussi entre deux points : ouvert signifie qu’un titulaire et une échéance existent ; soldé signifie qu’un résultat a été apporté avec une référence. « C’est fait » donne peu d’informations au prochain opérateur. « Lot témoin refusé, aucun passage en double sur le guichet de recette, traces Q4 et J016 vérifiées » peut être repris.</p>`),
 game('pick', 'Arbitrer une revue', 'Compare les engagements proposés à la cadence de la cellule.', {rounds:[
  {p:'Le filtre d’export vient d’être validé pour quinze minutes. Quel engagement permet de le réexaminer ?', o:['Karim · dans 15 min · comparer flux refusés et file du stade','Tout le monde · au prochain mois · revoir les logs','Quentin · immédiatement · annoncer un rétablissement complet'], a:0, w:'Le titulaire et l’heure sont explicites, et les deux résultats séparent protection et continuité.'},
  {p:'Sofiane remonte un défaut de validation après la mise en repli.', o:['Augmenter tout de suite la rétention des journaux','Consigner le résultat, faire trancher le pilote et vérifier la voie de repli','Clore la tâche et attendre la fin d’incident'], a:1, w:'Le défaut atteint un service utile et exige une décision suivie de vérification.'}
 ]}),
 say('Critères de sortie du triage', `<p>Le premier triage se termine quand la cellule dispose d’une priorité, d’un périmètre provisoire, d’un responsable et d’une prochaine décision attendue. Il peut aussi conclure à un traitement courant si les preuves le permettent. À Aurora, la nécessité d’un repli au stade et l’exposition active justifient un pilotage renforcé. La garde écrit ce qu’elle sait du trafic, du compte et de la file, puis publie le premier point à l’équipe autorisée.</p><p>Prépare deux possibilités pour l’heure suivante. Si le flux continue, élargir l’observation des sessions applicatives dans le mandat. Si le flux s’arrête, préserver les éléments volatils et vérifier le parcours de validation. La date de revue évite qu’un filtre, un rôle temporaire ou une décision de continuité persiste par oubli.</p>`),
 mission(3, 'Les ventes ouvrent dans une heure', 'Établis la priorité P1 puis organise la continuité et la vérification à quinze minutes.'),
 recap('Évalue impact et urgence selon des observations distinctes.', 'Sépare pilotage, tenue du registre et opérations.', 'Vérifie le résultat avant de solder une action.')
 ],
 [
 ['Quelle distinction sépare impact et urgence ?', 'L’impact décrit les conséquences. L’urgence décrit le coût de retarder la réponse.'],
 ['Qui consigne les arbitrages et leurs heures chez Aurora ?', 'Léa tient le journal de cellule, avec le signataire de chaque décision.'],
 ['Pourquoi la revue d’un filtre mesure aussi la file du stade ?', 'Pour arbitrer la protection et l’impact métier à partir de résultats observés.'],
 ['Quel élément transforme une action ouverte en action soldée ?', 'Le résultat du contrôle avec une référence et une clôture horodatée.'],
 ['Qu’est-ce qu’un périmètre provisoire de triage ?', 'La liste des actifs et chemins concernés selon les observations actuelles, révisable à la prochaine preuve.']
 ]),
chapter(5, 'Préserver les preuves exploitables', 21, 'Chaque modification de garde doit reconstruire le trajet d’une pièce et son intégrité.',
 ['Arbitrer l’ordre de collecte selon le mandat et la volatilité', 'Vérifier l’intégrité avec SHA-256 et une provenance documentée', 'Remettre un original et délivrer une copie de travail'],
 [
 say('Le mandat précède l’acquisition', `<p>Avant d’accéder aux artefacts, documente l’autorisation, la finalité, le responsable, le support, la fenêtre et la durée de conservation. Une acquisition trop large peut contenir des informations personnelles, des secrets ou des données de tiers. L’accès au coffre, les copies de travail et les remises passent par des rôles et des canaux contrôlés. L’initiative est coordonnée avec les responsables mandatés et le juridique quand le contexte l’exige.</p>
 <p>Pour web01, l’export a déjà été suspendu en amont et le canal de gestion reste actif. Le mandat couvre l’état volatil du frontal et ses traces dans la fenêtre T42. Léa note l’heure UTC, le système, le collecteur, sa version, sa portée et l’état réseau. Elle mentionne les limites ou les erreurs de l’outil pour permettre à quelqu’un d’autre d’interpréter un résultat vide.</p>`),
 say('Observer l’ordre de volatilité', `<p>Les registres et caches, l’état des processus, les connexions et la mémoire changent rapidement et peuvent disparaître à la mise hors tension. Les systèmes de fichiers et journaux locaux persistent en général plus longtemps, avec un risque de rotation, de purge ou de réécriture. Les copies centralisées ou archives peuvent survivre à la perte de la machine, selon la rétention, l’intégrité du transport et les droits de modification.</p><p>L’ordre est une décision située. Un dommage critique encore actif peut imposer d’isoler avant de collecter. Une source centralisée proche de sa rétention peut devoir être figée en parallèle. Documente tout écart, l’état initial, les changements apportés par l’outil et le résultat. Une capture volatile sur système vivant change elle-même un peu la mémoire et l’ordonnancement.</p><p>Au bastion simulé, le relevé <code>volatile</code> représente un échantillon de processus, connexions et contexte. La pièce <code>logs</code> conserve un export avec la fenêtre et le fuseau.</p>` +
 source('https://www.rfc-editor.org/rfc/rfc3227','RFC 3227 · principes de collecte et d’archivage des preuves')),
 game('order', 'Du plus fragile au plus durable', 'Classe ces sources de preuve de la plus volatile à la plus persistante, comme le recommande la RFC 3227.', {items:[
  'Registres et cache du processeur',
  'Mémoire vive : processus, connexions, clés en mémoire',
  'Fichiers temporaires et état réseau du système',
  'Disque local et journaux du serveur',
  'Journaux centralisés au collecteur',
  'Sauvegardes et archives hors ligne'
 ]}),
 say('L’image mémoire', `<p>Une <b>image mémoire</b> copie toute la mémoire vive d’une machine allumée dans un fichier. On y retrouve les processus, les connexions, parfois des clés ou des commandes qui n’ont jamais touché le disque. Des outils comme WinPmem sous Windows ou AVML sous Linux l’écrivent sur un support externe, puis on en calcule l’empreinte.</p>
 <p>Elle pèse autant que la RAM et l’outil modifie un peu ce qu’il lit. Pour web01, le mandat prévoit un <b>relevé volatil</b> plus léger : la liste des processus, des connexions et des sessions.</p>`),
 quiz('Le lot de web01 est déjà contenu et une acquisition à distance est autorisée. Quel ordre correspond au mandat ?', ['Journaux bruts d’abord, car ils couvrent toute la fenêtre, puis relevé volatil', 'Image disque complète, puis relevé volatil sur la copie montée', 'Relevé volatil puis journaux bruts avec leurs métadonnées'], 2,
  'Le relevé volatil exige un système encore vivant et s’efface le premier. Les journaux persistent et suivent avec leurs métadonnées. Une copie montée du disque ne contient ni les processus ni les connexions en cours.'),
 quiz('Le support a reçu une archive. Quelle paire d’empreintes permet de vérifier le transfert ?', ['Celle de la source avant copie et celle du fichier sur le support après copie', 'Deux lectures de la seule source', 'L’empreinte d’un journal texte extrait de l’archive et celle de toute l’archive'], 0,
  'Les deux lectures portent sur les fichiers aux deux extrémités du transfert. Deux lectures de la source ne vérifient pas le support. Le journal extrait et l’archive complète contiennent des octets différents.', true),
 say('Chaîne de garde et portée de l’empreinte', `<p>La <b>chaîne de garde</b>, aussi appelée chaîne de possession (<i>chain of custody</i>), relie une pièce à son acquisition puis à chaque mouvement et usage déclaré. Elle indique la provenance, l’identifiant, le détenteur sortant, le destinataire, l’heure, le motif et le contrôle d’intégrité. Le reçu matérialise la remise. Un coffre à accès restreint et des écritures de remise consultables réduisent les risques de modification ou de confusion entre copies.</p><p>SHA-256 produit une empreinte sur les octets. Une concordance entre la copie et un manifeste de référence permet de vérifier leur égalité à partir du point de calcul. Ce résultat ne certifie pas la véracité d’un journal ou l’identité de son collecteur. Le manifeste doit être protégé, associé à l’outil, à son horodatage et aux droits de collecte. En cas d’écart, suspends la remise, garde les versions et ouvre une trace de l’incident d’intégrité.</p>`),
 game('icSeal', 'Chaîne de garde', 'Construis l’ordre du relevé à la copie d’analyse.'),
 say('Vérifier dans les deux fenêtres', `<p>Commence dans Scellés par lire la pièce et le dernier détenteur. Après duplication, le bastion publie une copie en lecture seule sous <code>/copies</code>. Compare le résultat de <code>sha256sum</code> à la colonne d’empreinte. Une conversion de fin de ligne ou un réencodage change les octets et donc le condensat. L’analyse peut produire un dérivé normalisé, relié au chemin et au hash de sa source.</p>
 <pre class="cfgx"><span class="cm"># Lecture du manifeste, puis calcul sur la copie</span>
 ir pieces
 ir chain P1
 sha256sum /copies/P1.json</pre>
 <p>L’automatisation du contrôle est utile si ses entrées sont explicites. Une chaîne qui référence « dernière copie envoyée » est fragile à la relève. Une pièce P1, un logiciel identifié, un résultat de lecture, un transfert de Quentin vers Coffre RSSI et une copie attribuée rendent la reprise traçable.</p>`),
 say('La trousse de collecte de web01', `<p>Voici, dans l’ordre, ce que la mission te fera taper sur <code>web01</code>. Le volatil d’abord, les journaux ensuite, l’empreinte avant et après la copie.</p>
 <pre class="cfgx"><span class="cm"># 1. Volatil : processus, connexions, sessions, réunis en une archive</span>
ps auxf &gt; /ir/processes.txt
ss -tpn &gt; /ir/sockets.txt
last -F &gt; /ir/sessions.txt
tar -cf /ir/volatile.tar /ir/processes.txt /ir/sockets.txt /ir/sessions.txt
<span class="cm"># 2. Journaux de la fenêtre T42, au format d’export natif</span>
journalctl -u nginx.service --since '2026-12-08 08:05:00 UTC' --until '2026-12-08 08:10:00 UTC' -o export --no-pager &gt; /ir/proxy.journal-export
<span class="cm"># (même commande pour billetterie.service, vers /ir/app.journal-export)</span>
tar -cf /ir/logs.tar /ir/app.journal-export /ir/proxy.journal-export
<span class="cm"># 3. Empreinte, copie sur le support de preuve, nouvelle empreinte</span>
sha256sum /ir/volatile.tar /ir/logs.tar
cp /ir/volatile.tar /evidence/volatile.tar
sha256sum /evidence/volatile.tar</pre>
 <p>Le brief donne enfin la commande <code>curl</code> qui dépose chaque archive dans le dossier IRIS en la marquant comme preuve. <code>tar -tf</code> liste le contenu d’une archive pour vérifier ce qu’elle contient.</p>`),
 game('match', 'Une commande, une trace', 'Associe chaque commande à ce qu’elle capture ou vérifie.', {pairs:[
  ['ps auxf','Les processus en arbre, avec leur parent'],
  ['ss -tpn','Les connexions TCP ouvertes et le processus qui les tient'],
  ['last -F','Les sessions de connexion, avec dates complètes'],
  ['journalctl … -o export','Les journaux d’une fenêtre, au format natif réimportable'],
  ['tar -cf','Réunir plusieurs fichiers dans une seule archive'],
  ['sha256sum','Calculer l’empreinte à comparer avant et après la copie']
 ]}),
 mission(4, 'Le cahier des scellés', 'Collecte le volatil et les journaux de web01, compare les SHA-256 de part et d’autre de la copie, puis remets les pièces au coffre.'),
 recap('La volatilité guide l’ordre selon le risque et le mandat.', 'Une empreinte vérifie des octets par rapport à une référence protégée.', 'La chaîne de garde trace l’acquisition, les remises et les copies.')
 ],
 [
 ['Pourquoi relever les connexions avant un arrêt du système ?', 'L’état des connexions est volatil et peut disparaître à l’arrêt.'],
 ['Que prouve un SHA-256 concordant avec le manifeste ?', 'Que les octets contrôlés concordent avec la référence attendue, sous réserve de l’intégrité du manifeste.'],
 ['Quelles informations joindre à un transfert de garde ?', 'Référence de pièce, détenteurs, heure, motif et vérification d’intégrité ou reçu.'],
 ['Que faire si une empreinte diverge ?', 'Suspendre la remise, préserver les versions et tracer puis investiguer l’écart.'],
 ['Pourquoi travailler sur une copie d’analyse ?', 'Pour permettre les traitements et annotations tout en gardant l’original protégé et contrôlable.']
 ]),
chapter(6, 'Contenir et vérifier le service maintenu', 19, 'Arrête les voies actives avec la plus petite coupure justifiée et mesure les deux résultats.',
 ['Distinguer les chemins de gestion, d’export et de validation', 'Coordonner suspension du compte et révocation des sessions', 'Conduire un test négatif et un test positif'],
 [
 say('Mesurer les chemins avant la coupure', `<p>La carte du service montre trois voies. <code>poste01</code> a un accès utilisateur vers le réseau applicatif et un canal de gestion EDR. <code>web01</code> traite le contrôle des billets et le lot d’export. Le pare-feu <code>fw01</code> permet de distinguer les flux de sortie du lot. Sélectionne une coupure selon le préjudice en cours et les capacités que tu dois garder. Maintenir le canal d’administration peut permettre de confirmer l’isolement, réunir les preuves et conserver la possibilité de retrait ciblé.</p><p>L’extinction ou la reconstruction efface des éléments volatils et peut agrandir l’arrêt de service. Si le dommage impose une coupure immédiate, documente les raisons, les éléments perdus et les observatoires restants. Vérifie également la capacité de revenir en arrière si le filtre touche un chemin utile. Une première barrière peut seulement couper le flux constaté tandis que l’analyse continue sur d’autres actifs.</p>`),
 say('Confinement court, confinement long', `<p>Pense à une canalisation qui fuit. D’abord tu fermes la vanne : c’est le <b>confinement à court terme</b>, rapide, ciblé, parfois brutal. Ensuite tu poses un manchon provisoire pour rouvrir l’eau pendant que le plombier prépare la vraie réparation : c’est le <b>confinement à long terme</b>.</p>
 <p>Chez Aurora, bloquer la sortie de T42 relève du court terme. Faire tourner les guichets en lecture seule sous surveillance renforcée, le temps de reconstruire web01, relève du long terme. La réparation elle-même, c’est l’éradication.</p>`),
 game('sort', 'Vanne ou manchon ?', 'Range chaque mesure : arrêt immédiat du dommage, ou dispositif provisoire qui tient jusqu’à la réparation.', {cats:['Court terme','Long terme'], items:[
  ['Bloquer l’adresse de destination du lot sur web01',0,'Une règle ciblée arrête le flux en quelques minutes.'],
  ['Mettre poste01 en quarantaine EDR',0,'L’isolement coupe tout de suite les voies réseau du poste.'],
  ['Suspendre le compte svc-export et révoquer ses sessions',0,'Le compte ne peut plus servir dès maintenant.'],
  ['Faire tourner les guichets en lecture seule pendant la reconstruction',1,'Un mode dégradé tient plusieurs jours, le temps de réparer.'],
  ['Placer web01 derrière un filtre de sortie provisoire et une surveillance renforcée',1,'Le service reste utile sous contrôle jusqu’à sa nouvelle génération.']
 ]}),
 say('Les sessions vivent après l’authentification', `<p>Suspendre un compte empêche ou limite de nouvelles authentifications selon l’implémentation. Une application peut conserver un jeton d’accès valable jusqu’à son expiration, une session locale ou une file déjà ouverte. Le fournisseur d’identité et l’application savent des choses différentes. Pour <code>svc-export</code>, Aurora suspend les nouveaux accès, invalide les sessions côté fournisseur et côté application puis vérifie la voie résiduelle.</p><p>Établis un inventaire des usages légitimes du compte avant la coupure, dans la mesure permise par l’urgence. Décide avec le métier de la conséquence sur les lots et sur la reprise. Enregistre le numéro du filtre, le compte ciblé, l’heure efficace et les résultats des sondes. Le contrôle résiduel porte sur un parcours précis. Il ne garantit pas que toute session ouverte sur un autre système a disparu.</p>`),
 quiz('Le fournisseur refuse un nouveau login mais web01 accepte un jeton ancien. Quelle mesure correspond au cas ?', ['Relancer la suspension du compte jusqu’à voir un changement', 'Réinitialiser le mot de passe et considérer les jetons émis comme invalidés', 'Vérifier et révoquer les sessions pertinentes côté fournisseur et côté application'], 2,
  'Le refus du login confirme une mesure sur les nouveaux accès. La session ancienne reste à traiter sur les systèmes qui la reconnaissent. Un jeton déjà émis par l’application survit au changement de mot de passe tant que sa session n’est pas révoquée.'),
 say('Appliquer le filtre depuis le bon système', `<p>Sur le poste Windows, <code>New-NetFirewallRule</code> bloque les flux vers et depuis le sous-réseau applicatif. Le bastion EDR utilise un autre sous-réseau. Sur web01, <code>iptables -I OUTPUT</code> insère le blocage de l’adresse et du port d’export avant les règles existantes. <code>iptables -S OUTPUT</code> confirme l’ordre actif. Ces règles réalisent un confinement ciblé du scénario.</p><p><code>Disable-ADAccount</code> suspend le compte AD. <code>usermod -L</code> verrouille le mot de passe du compte Linux local et laisse subsister les autres modes d’accès. <code>Revoke-MgUserSignInSession</code> révoque les jetons d’actualisation et sessions de connexion Entra, avec un délai possible. L’application de recette possède une API d’administration des sessions distincte. La sonde de refus contrôle le résultat de bout en bout.</p>`),
 quiz('Quel résultat montre que la règle Linux laisse le guichet disponible ?', ['Le lot de recette échoue et le billet de recette reste accepté et journalisé', 'Le lot échoue et le client EDR répond', 'La règle figure en tête de la chaîne OUTPUT'], 0,
  'La paire de sondes montre le refus d’export et la disponibilité métier. L’EDR confirme le canal de gestion. L’ordre de la chaîne établit la configuration et doit être complété par la recette.'),
 game('icPaths', 'Confinement par flux', 'Préserve la gestion et le guichet tout en arrêtant l’export et l’accès utilisateur à risque.'),
 say('Deux sondes, deux propriétés', `<p>La sonde négative demande un lot vide depuis un environnement de recette. Le lot doit être refusé sur la destination attendue ; le collecteur vérifie la ligne correspondante. Le test positif présente un billet synthétique : l’entrée doit rester validée et journalisée. Dans la cellule, « aucun flux résiduel » est interprétable avec le périmètre, la période et le capteur. Un contrôle a besoin d’un témoin et d’une condition qui le ferait échouer.</p><p>En console, ouvre Continuité après la segmentation. Côté bastion, <code>ir status</code> donne les états et <code>ir events fw01</code> affiche l’échantillon du pare-feu. Un défaut de recette positif réouvre l’arbitrage. Le pilote élargit ou retire le filtre selon l’impact et selon le chemin de secours réellement disponible.</p>`),
 say('Passer du confinement à la cause', `<p>Le confinement stabilise le dommage et crée une fenêtre d’analyse. Lance l’éradication après avoir identifié les causes et les dispositifs à garder. Dans ce cas, un rôle de lot trop large, une version de secret exposée et une file locale oubliée nécessitent des traitements différents. L’équipe conserve les scellés et la carte des dépendances ; le service valide les règles d’accès corrigées et le retour arrière.</p><p>Lorsqu’un autre indicateur apparaît après la coupure, compare sa source, sa période et son chemin au mandat. Une connexion du canal de gestion attendu peut être légitime. Une deuxième file hors inventaire déclenche une réévaluation. La cellule annonce ce qui est contenu et ce qu’elle continue à chercher.</p>`),
 say('La trousse de confinement', `<p>La mission répartit les gestes sur trois machines. Les commandes de lecture servent de contrôle juste après chaque blocage.</p>
 <pre class="cfgx"><span class="cm"># poste01 · bloquer le sous-réseau applicatif, puis vérifier</span>
New-NetFirewallRule -DisplayName IR-T42-Sortie -Direction Outbound -Action Block -RemoteAddress 10.20.30.0/24
Get-NetFirewallRule -DisplayName IR-T42-Sortie,IR-T42-Entree
<span class="cm"># adm-id01 · compte AD suspendu, sessions Entra révoquées</span>
Disable-ADAccount -Identity svc-export
Connect-MgGraph -Scopes User.RevokeSessions.All -NoWelcome
Revoke-MgUserSignInSession -UserId svc-export@aurora-sport.fr
<span class="cm"># web01 · filtre de sortie, compte local, sessions applicatives, sondes</span>
iptables -I OUTPUT -d 192.0.2.44/32 -p tcp --dport 443 -j DROP
iptables -S OUTPUT
usermod -L svc-export ; passwd -S svc-export
curl -i -X DELETE https://billetterie.test/admin/sessions/svc-export
curl -i -X POST https://billetterie.test/recette/exports/T42-TEST
curl -i -X POST https://billetterie.test/recette/billets/B17-TEST</pre>
 <p>La règle entrante <code>IR-T42-Entree</code> s’écrit comme la sortante avec <code>-Direction Inbound</code>. <code>passwd -S</code> affiche l’état du mot de passe : un <code>L</code> signale le verrou. <code>curl -i</code> montre le code HTTP de la réponse : un refus pour le lot, un succès pour le billet.</p>`),
 game('match', 'Le bon geste au bon endroit', 'Associe chaque commande à son effet dans le confinement.', {pairs:[
  ['iptables -I OUTPUT … -j DROP','Insérer en tête le blocage de la sortie d’export sur web01'],
  ['iptables -S OUTPUT','Relire les règles actives et leur ordre'],
  ['Revoke-MgUserSignInSession','Révoquer les sessions Entra déjà ouvertes du compte'],
  ['Disable-ADAccount','Empêcher toute nouvelle ouverture de session AD'],
  ['curl -i -X DELETE …/admin/sessions/svc-export','Fermer les sessions côté application de billetterie'],
  ['curl -i -X POST …/recette/exports/T42-TEST','Jouer la sonde négative : le lot vide doit être refusé']
 ]}),
 mission(5, 'Interrompre le transfert', 'Filtre les flux depuis Windows et Linux, révoque les sessions, puis joue les sondes d’export et de validation.'),
 recap('Sépare le flux à couper, le service utile et la gestion.', 'Vérifie le cycle des sessions sur chaque système concerné.', 'La recette combine un refus attendu et un accès légitime maintenu.')
 ],
 [
 ['Quel est le but immédiat du confinement ?', 'Limiter le dommage encore actif avec des actions dont le périmètre et les effets sont vérifiés.'],
 ['Pourquoi une quarantaine EDR peut-elle être utile à l’investigation ?', 'Elle peut préserver un canal de gestion et l’alimentation pour les contrôles et la collecte autorisée.'],
 ['Que couvre un test de login après suspension ?', 'Le refus de nouveaux accès sur ce parcours. Les sessions existantes ont des vérifications propres.'],
 ['Pourquoi utiliser un lot vide de recette ?', 'Pour vérifier le refus de l’export sans engager une nouvelle exposition de données clients.'],
 ['Que doit prouver le test positif du guichet ?', 'Le fonctionnement utile du parcours de validation et la présence de sa trace attendue.']
 ]),
chapter(7, 'Tenir la main courante et informer', 17, 'Léa reprend la garde pendant que Karim prépare trois prises de parole adaptées.',
 ['Tracer survenue, saisie, source et responsabilité', 'Rédiger un rectificatif en conservant la référence initiale', 'Adapter la communication à la direction, aux clients et à la presse'],
 [
 say('La main courante permet la relève', `<p>Une ligne de registre a un identifiant, une heure de survenue, une heure de saisie, une nature, un auteur et un contenu. Un appel de 08 h 07 peut être saisi à 08 h 22. Conserver les deux heures évite d’attribuer rétrospectivement à la garde une connaissance qu’elle n’avait pas. Une preuve peut avoir sa propre date d’acquisition et son propre reçu de garde. Référence les pièces dans les notes avec les identifiants, plutôt que de recopier des éléments sensibles dans le texte.</p><p>Si J004 utilisait l’heure CET sans indication de fuseau, ajoute un rectificatif citant J004, la valeur normalisée et le fichier de référence. L’écriture initiale reste visible. Une décision ultérieure sait ainsi quel état d’information a motivé la première. La chronologie exportable doit préserver les sources, les intervalles non observés et la précision d’origine.</p>`),
 say('Le point de direction appelle un choix', `<p>Karim veut une décision sur la pause des lots. Prépare une synthèse avec les faits confirmés, le service touché, le mode de continuité, les inconnues, le coût des options et la prochaine heure de revue. « Contrôle aux portes disponible ; export hors mandat abouti ; lots suspendus ; arbitrage demandé sur le maintien de la pause malgré le retard ; point à 08 h 55 UTC » permet de trancher.</p><p>Une file d’actions tient la décision suivante. Elle indique un titulaire, une échéance et un critère. Lorsque la direction élargit la mesure, conserve le signataire et le motif. Le tableau de situation à partager peut résumer les mêmes faits avec un autre niveau de détail. Les scellés, identifiants personnels et connaissances d’investigation restent sur les circuits autorisés.</p>`),
 game('icHandover', 'Relève lisible', 'Reconstitue les rubriques du dossier pour la prochaine garde.'),
 say('Informer les personnes et répondre à la presse', `<p>Les clients concernés veulent connaître les données qui peuvent être exposées, ce que l’organisation a fait, ce qu’ils peuvent faire et comment contacter une personne identifiable sur un canal sûr. Donne des gestes concrets contre les faux remboursements. Sépare l’information de service destinée à tous les usagers de la communication de violation destinée aux personnes concernées lorsque les critères s’appliquent.</p><p>La presse demande si les cartes bancaires sont compromises. Le porte-parole désigné peut dire que certains traitements ont été suspendus, que le contrôle aux portes reste disponible, que les personnes concernées reçoivent des informations et que le périmètre est en cours de vérification. Il annonce un prochain point et un canal officiel. La revue juridique et de communication utilise le dernier état validé pour adapter le message au public.</p>` +
 source('https://messervices.cyber.gouv.fr/guides/anticiper-et-gerer-sa-communication-de-crise-cyber','ANSSI · anticiper et gérer sa communication de crise cyber')),
 quiz('Une rédaction demande un chiffre encore en cours de vérification. Que doit faire le porte-parole ?', ['Donner un chiffre définitif en extrapolant le premier lot', 'Refuser tout commentaire jusqu’à la clôture de l’enquête', 'Présenter les faits validés, borner l’incertitude et annoncer le prochain point'], 2,
  'L’annonce d’un état validé et d’une mise à jour permet de gérer l’incertitude. Une extrapolation peut devenir un engagement erroné. Un silence prolongé laisse d’autres sources fixer le récit et prive les personnes concernées des consignes utiles.'),
 explore(3, 'Consigner un fait de cellule', 'Ouvre Main courante et saisis un fait daté dans le scénario de triage, avec une source et un signataire.', 'Ajouter une écriture de nature Fait.', L => L.ev.some(e => e.type === 'Fait')),
 say('Contrôle des versions et diffusion', `<p>Chaque diffusion doit pouvoir être rapprochée d’une version relue, d’un destinataire, d’un canal et d’un horaire. Une modification ultérieure ajoute un complément. La direction peut recevoir à chaque point un suivi du coût de la pause. La presse reçoit une formulation publiable. Les clients concernés reçoivent un texte individuel avec un point de contact et des mesures utiles. La cellule conserve les versions avec accès restreint.</p><p>Le canal peut lui-même faire partie du périmètre compromis. Passe par le moyen de secours convenu, vérifie les destinataires et évite les liens qui imiteraient un faux message de crise. Un opérateur peut pousser un état technique au tableau interne ; la cellule garde une validation explicite avant toute diffusion externe.</p>`),
 recap('Consigne les deux heures et conserve les versions.', 'La direction a besoin d’une décision et d’un prochain point.', 'Adapte le message, le canal et le niveau de preuve à chaque audience.')
 ],
 [
 ['Quelles heures conserver dans une écriture ?', 'L’heure de survenue du fait et l’heure de saisie.'],
 ['Comment corriger une ligne de la main courante ?', 'Ajouter un rectificatif qui cite la référence et précise la nouvelle valeur avec sa source.'],
 ['Quelle structure rend un point de direction exploitable ?', 'Faits, impact, mesure et coûts, arbitrage demandé, inconnues et prochaine revue.'],
 ['Quels éléments aideront les personnes exposées à de faux remboursements ?', 'Une description simple du risque, des gestes précis et un contact sur un canal digne de confiance.'],
 ['Qui répond à la presse dans le scénario ?', 'Le porte-parole désigné, à partir de faits et éléments de langage validés.']
 ]),
chapter(8, 'Déposer les notifications à temps', 21, 'Le dossier ouvre des délais juridiques distincts. Chaque dépôt laisse sa propre preuve.',
 ['Distinguer les faits générateurs NIS2 et RGPD', 'Déposer une alerte, une notification et le rapport dans le bon ordre', 'Déterminer les communications destinées aux personnes concernées'],
 [
 say('Hypothèses du dossier', `<p><b>NIS 2</b> (<i>Network and Information Security</i>) est la directive européenne de 2022 sur la cybersécurité des entités essentielles et importantes ; chaque État la transpose dans son droit. Elle impose de signaler les incidents importants à un <b>CSIRT</b> (<i>Computer Security Incident Response Team</i>, équipe de réponse désignée ; en France, le CERT-FR de l’ANSSI) ou à l’autorité compétente.</p><p>Le scénario pose qu’Aurora est assujettie au régime de l’article 23 de NIS2 pour cet incident important, hors dérogation liée aux services de confiance. Il pose aussi qu’Aurora est responsable du traitement et que la CNIL est compétente. Dans la réalité, l’équipe juridique confirme le droit national applicable, l’autorité compétente, le périmètre de l’entité et les règles sectorielles. Une priorité P1 locale n’établit pas à elle seule une obligation légale.</p><p>L’article 23 qualifie notamment un incident d’important s’il a causé ou peut causer une perturbation opérationnelle grave des services ou une perte financière pour l’entité, ou des dommages matériels ou immatériels considérables à d’autres personnes. Les règles applicables précisent les critères selon le secteur. Le RGPD traite une atteinte à des données à caractère personnel et le risque pour les droits et libertés. Les deux analyses peuvent se recouper et conduire à deux dépôts distincts.</p>`),
 say('Le calendrier NIS2 du scénario', `<ol class="must">
 <li><b>Alerte précoce</b> sans retard injustifié, dans les 24 h au plus après connaissance de l’incident important. Précise si pertinent le soupçon d’acte illicite ou malveillant et le possible effet transfrontière.</li>
 <li><b>Notification d’incident</b> sans retard injustifié, dans les 72 h au plus à partir de la même connaissance. Actualise l’alerte et apporte une première évaluation de gravité et d’impact, avec les indicateurs disponibles.</li>
 <li><b>Rapport final</b> au plus tard un mois après la notification d’incident. Présente la gravité et l’impact, le type de menace ou la cause probable, les mesures d’atténuation et les effets transfrontières s’ils sont connus.</li>
 </ol><p>Le CSIRT ou l’autorité compétente peut demander un rapport intermédiaire. Si l’incident est toujours en cours au moment prévu pour le rapport final, transmets un rapport d’avancement à ce stade, puis le rapport final dans le mois suivant le traitement de l’incident. Le scénario de clôture traite un incident terminé avant la date du rapport. Pour certains incidents affectant les services d’un prestataire de services de confiance, le délai de la notification d’incident est de 24 h.</p>` +
 source('https://eur-lex.europa.eu/eli/dir/2022/2555/oj','Directive (UE) 2022/2555 · article 23') +
 source('https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX%3A52023XC0918%2801%29','Commission européenne · lignes directrices sur la directive NIS2')),
 quiz('La notification détaillée est déposée le 8 décembre à 09 h 30 UTC. L’incident est traité avant le rapport final. Quelle échéance retient la cellule ?', ['Le 8 janvier à 09 h 30 UTC', 'Le 11 décembre à 08 h 15 UTC', 'Vingt-quatre heures après l’alerte précoce'], 0,
  'Le délai du rapport final part du dépôt de la notification détaillée et utilise un mois. Les 72 h de la notification détaillée partent de la connaissance de l’incident important. Les 24 h s’appliquent à l’alerte précoce dans le cas général du scénario.'),
 say('Le calendrier CNIL et les personnes', `<p>Le responsable du traitement documente toute violation de données personnelles. Il notifie l’autorité de contrôle compétente dans les meilleurs délais et si possible dans les 72 h après en avoir pris connaissance, sauf si l’incident est peu susceptible d’engendrer un risque pour les droits et libertés. Si le dépôt dépasse 72 h, il donne les motifs du retard. Un sous-traitant informe le responsable du traitement sans retard indu lorsqu’il a connaissance de la violation. Les procédures opérationnelles doivent donc avoir des canaux et responsabilités connus des deux parties.</p><p>L’article 33 prévoit notamment la nature de la violation, les catégories de données et de personnes, des volumes approximatifs si possible, les conséquences probables, les mesures et un contact. Si certains éléments manquent, un complément peut les apporter sans retard indu. L’article 34 prévoit en cas de risque élevé une communication directe sans retard indu aux personnes concernées, sous réserve des exceptions prévues. Le DPO apprécie les risques et les conditions du cas, notamment les protections techniques efficaces ou la disparition du risque élevé.</p>` +
 source('https://www.cnil.fr/fr/violations-de-donnees-personnelles-les-regles-suivre','CNIL · règles de notification et d’information des personnes')),
 game('icClocks', 'Les horloges de dépôt', 'Assemble les faits générateurs et les délais de chaque dépôt.'),
 say('Une horloge pour chaque fait générateur', `<p>À 08 h 15 UTC le 8 décembre, le juridique et Karim établissent la connaissance de l’incident important. Les plafonds du cas NIS2 sont le 9 décembre à 08 h 15 pour l’alerte et le 11 décembre à 08 h 15 pour la notification détaillée. Le 8 décembre à 08 h 40, la violation de données est connue dans le scénario : le repère des 72 h tombe le 11 décembre à 08 h 40. Une fois la notification détaillée déposée, son reçu ouvre la date du rapport final. Tous les exemples utilisent l’UTC.</p><p>Un brouillon peut commencer aussitôt. La cellule consigne le rédacteur, le validateur et la date de départ documentée, puis conserve l’accusé. « 320 personnes environ », « effets hors de France en cours de vérification » et « autres catégories inconnues à ce stade » communiquent le niveau d’information disponible. Pour les personnes à risque élevé, le message a sa propre urgence et ses propres conseils.</p>`),
 say('Deux autres dépôts : l’assureur et la plainte', `<p>L’assureur se prévient selon la police, avec son numéro de sinistre (chapitre 2). La <b>plainte</b> ouvre une enquête pénale : un accès frauduleux à un système d’information est un délit (articles 323-1 et suivants du Code pénal). Elle se dépose au commissariat, à la gendarmerie ou par écrit au procureur de la République.</p>
 <p>Attention à l’horloge : depuis la loi LOPMI de 2023, l’assurance ne verse l’indemnité d’une cyberattaque que si la plainte est déposée <b>au plus tard 72 h</b> après la connaissance de l’atteinte (article L. 12-10-1 du Code des assurances). Garde le récépissé au dossier.</p>`),
 game('match', 'Chaque dépôt a son destinataire', 'Associe chaque transmission au destinataire qui la reçoit.', {pairs:[
  ['Alerte précoce et notification d’incident important','Le CSIRT compétent, au titre de NIS 2'],
  ['Violation de données personnelles','La CNIL, au titre de l’article 33 du RGPD'],
  ['Information sur un risque élevé et gestes de protection','Les clients concernés, directement'],
  ['Déclaration de sinistre et accord sur les frais','L’assureur, selon la police'],
  ['Plainte pour accès frauduleux','La police, la gendarmerie ou le procureur de la République']
 ]}),
 explore(6, 'Lire le reçu de l’alerte', 'Dans Notifications, ouvre Alerte NIS2 puis prépare la transmission au CSIRT compétent. Relis le message avant de le confirmer.', 'Enregistrer la transmission et obtenir le reçu de l’alerte NIS2.', L => !!L.sent.early?.ref),
 mission(6, 'Trois horloges et une voix', 'Pilote les dépôts, l’information individuelle et les points direction et presse du scénario.'),
 recap('NIS2 articule alerte à 24 h, notification à 72 h et rapport dans le mois du dépôt détaillé.', 'Le RGPD suit la connaissance de la violation et son risque.', 'Conserve les reçus, explique les retards et complète les estimations dès que possible.')
 ],
 [
 ['Quel fait déclenche les 24 h et 72 h de l’article 23 NIS2 dans le cas général ?', 'La prise de connaissance de l’incident important.'],
 ['D’où part le mois du rapport final NIS2 en régime ordinaire ?', 'Du dépôt de la notification d’incident détaillée.'],
 ['Quelle transmission si l’incident NIS2 reste en cours à l’heure du rapport final ?', 'Un rapport d’avancement à cette date, puis le rapport final dans le mois qui suit le traitement de l’incident.'],
 ['Quand le responsable du traitement notifie-t-il la CNIL dans le scénario ?', 'Dans les meilleurs délais et si possible sous 72 h après connaissance de la violation, au vu du risque applicable et de la compétence de la CNIL.'],
 ['Quel délai s’applique à l’information des personnes si le risque est élevé ?', 'Sans retard indu, sous réserve des exceptions de l’article 34 du RGPD.']
 ]),
chapter(9, 'Éradiquer et reconstruire', 21, 'Une reprise pilote commence lorsque l’équipe sait reproduire la correction et mesurer son effet.',
 ['Relier l’éradication aux causes et à la persistance observées', 'Restaurer depuis une origine de confiance et réconcilier le repli', 'Définir des critères de réouverture et de retrait'],
 [
 say('Identifier la cause et les conditions qui l’ont rendue possible', `<p>Le lot peut sortir parce qu’un rôle couvre trop de commandes et que le contrôle côté application est insuffisant. La version d’un secret doit être traitée parce qu’elle a été exposée. La seconde file appartient à un actif oublié dans la carte de dépendances. Une analyse causale utile identifie les conditions qui ont permis au dommage d’apparaître ou de durer, ainsi que le niveau de preuve de chaque proposition.</p><p>L’éradication traite les autorisations, sessions, composants et tâches associés au périmètre. Vérifie les copies de configuration, les interfaces de remplacement, les files et les autres actifs dépendants. Les preuves restent protégées avant d’effacer ou de remplacer un système. Un contrôle par lot doit refuser un objet hors mandat dans la recette et rester compatible avec les contrôles d’accès attendus pour les demandes légitimes.</p>`),
 say('Retrouver une base de confiance', `<p>Les opérations d’administration passent par un poste sain, une source d’image contrôlée et un coffre séparé. Compare la signature de l’image à une clé ou référence de confiance approuvée. La confiance dépend aussi de la chaîne de livraison et de la configuration appliquée au démarrage. La discussion avec le métier fixe les données à récupérer, le point de sauvegarde et les transactions de repli qui doivent rejoindre l’état final.</p><p>La rotation d’un secret crée une nouvelle version, met à jour les consommateurs attendus et vérifie que l’ancienne version cesse d’ouvrir les accès. Prépare l’ordre selon les dépendances et un mode de secours. Désactive les sessions exposées, vérifie les échecs de l’ancienne voie sur le parcours autorisé, puis compare le résultat du service normal avec la version nouvelle.</p>`),
 say('Réconcilier la reprise', `<p>Le <b>RPO</b> (<i>Recovery Point Objective</i>) fixe la perte de données admissible selon le point de récupération. Le <b>RTO</b> (<i>Recovery Time Objective</i>) fixe un objectif de délai de rétablissement du service. Dans le cas Aurora, le point de copie précède l’arrêt de douze minutes et entre dans le RPO de quinze minutes. La recette vérifie aussi les billets validés entre cette copie et le dernier passage pris en compte dans le mode de repli.</p><p>Réintègre le journal de repli avec un identifiant unique pour chaque passage et contrôle les doublons. Compare des volumes et des échantillons, en gardant la méthode et les écarts. La remise en service pilote utilise un seul guichet et des capteurs validés. Observe un premier passage, un doublon refusé et une trace réellement ingérée par un collecteur indépendant.</p>`),
 quiz('La sauvegarde a douze minutes de retard et le RPO est de quinze minutes. Quel contrôle reste nécessaire ?', ['Aucun, puisque le retard reste inférieur au RPO', 'Publier une reprise complète dès que les services de la VM répondent', 'Réconcilier les passages de repli, puis contrôler l’unicité et la trace centrale'], 2,
  'Le RPO exprime une tolérance sur le point des données, pas une dispense de contrôle. Le repli peut produire des transactions absentes de la copie ou déjà présentes. Le rapprochement et les tests métier vérifient l’état utile.'),
 game('order', 'Préparer un retour sur un guichet', 'Place la reprise après la restauration et la recette.', {items:[
  'Vérifier la cause, corriger la portée et mener la rotation maîtrisée',
  'Reconstruire en zone isolée depuis une image de référence',
  'Restaurer la copie contrôlée et rapprocher le journal du repli',
  'Vérifier la validation, le refus du doublon et la trace centrale',
  'Ouvrir un guichet pilote avec seuil de retrait connu'
 ]}),
 say('Maintenir une décision réversible', `<p>Le pilote fixe à l’avance les conditions d’entrée, de sortie et de retrait. Un double passage ou la perte du journal indépendant ramène la cellule au repli. La fenêtre de surveillance renforcée garde des référents capables d’identifier une anomalie et un accès pour retirer le pilote. Les indicateurs incluent le temps de validation, les refus anormaux, la file et le taux de rapprochement, chacun avec une source.</p><p>Le bilan de reprise indique le service rendu, les fonctions encore suspendues, l’heure de la décision et le responsable du suivi. Le retour en production débloque certains travaux, y compris les files différées qui peuvent rejouer un lot. Inventorie ces files et le mécanisme de rattrapage avant d’élargir : la mission finale montre le coût d’une file mobile oubliée.</p>`),
 say('Vérifier la rotation depuis le poste sain', `<p>Sur adm-id01, <code>Get-ADUser -Properties PasswordLastSet</code> permet de relever le point de départ. Le coffre de recette fournit le nouveau secret en tant que <code>SecureString</code>. Passe-le à <code>Set-ADAccountPassword -Reset</code>, puis relis la date sur le même contrôleur. Vérifie aussi l’état des sessions précédentes et la configuration du service qui utilisera le secret.</p>
 <pre class="cfgx"><span class="cm"># adm-id01 · avant, rotation, après</span>
Get-ADUser -Identity svc-export -Properties PasswordLastSet
Set-ADAccountPassword -Identity svc-export -Reset -NewPassword (Get-Secret -Name IR-SvcExportNext)
Get-ADUser -Identity svc-export -Properties PasswordLastSet
<span class="cm"># web01 · le même billet témoin deux fois, puis la trace</span>
curl -i -X POST https://billetterie.test/recette/billets/B17-TEST   <span class="ok"># 1er passage : accepté</span>
curl -i -X POST https://billetterie.test/recette/billets/B17-TEST   <span class="ko"># 2e passage : 409, refusé</span>
journalctl -u billetterie.service --utc --no-pager -n 3</pre>
 <p>Un refus du second passage est le résultat attendu : il prouve l’unicité après la restauration.</p>`),
 quiz('PasswordLastSet a changé. Quelle vérification couvre les sessions anciennes ?', ['Contrôler leur invalidation côté fournisseur et côté application', 'Relire PasswordLastSet sur le même contrôleur', 'Vérifier que le compte existe avec Get-ADUser'], 0,
  'Le fournisseur et l’application détiennent l’état des sessions. Une seconde lecture de PasswordLastSet confirme la rotation. La présence du compte confirme son existence dans AD.'),
 mission(7, 'Réouvrir par paliers', 'Réduis les droits, vérifie la rotation dans AD, puis reconstruis et valide un guichet pilote.'),
 recap('L’éradication cible les causes observées et leurs dépendances.', 'La sauvegarde, le journal de repli et la recette composent la reprise.', 'L’ouverture progressive exige un seuil de retrait testé.')
 ],
 [
 ['Que vérifie le RPO ?', 'Le point de reprise des données par rapport à la perte admissible.'],
 ['Que mesure le RTO ?', 'Le délai de rétablissement visé pour un service ou une capacité.'],
 ['Pourquoi tester l’ancienne version lors d’une rotation ?', 'Pour vérifier l’invalidation sur les parcours qui reconnaissaient le secret ou ses sessions.'],
 ['Quel contrôle métier détecte un recul d’état de la billetterie ?', 'Le refus d’un second passage du même billet après réconciliation.'],
 ['Quel résultat impose le retrait du pilote dans ce scénario ?', 'Un double passage constaté sur le guichet pilote.']
 ]),
chapter(10, 'Clore, apprendre et rejouer', 16, 'La clôture technique produit des engagements mesurables pour la prochaine garde.',
 ['Séparer la fin de traitement de la fermeture des actions', 'Mener un RETEX factuel sans concentrer l’analyse sur les personnes', 'Définir un critère d’essai et une preuve pour chaque amélioration'],
 [
 say('Trois états de fin', `<p>Un service peut être rétabli, un incident techniquement traité et le suivi encore ouvert. L’équipe des guichets signe la recette. Karim décide du retour au régime normal. Les obligations de rapport, la période de surveillance, la conservation des pièces, les mises à jour aux personnes et les engagements d’amélioration continuent avec des responsables et des échéances propres.</p><p>La passation comprend les décisions et les limites, le service disponible, les voies bloquées, les fonctions qui restent en repli, les reçus et les preuves. Une décision temporaire appelle une date de contrôle. Les seuils de réouverture incluent une sortie résiduelle confirmée, une file oubliée, une nouvelle donnée de périmètre ou un échec métier. Le mécanisme de réouverture doit être utilisable par le suppléant.</p>`),
 say('Le RETEX part des conditions observées', `<p>Un retour d’expérience <b>sans blâme</b> (<i>blameless</i>) cherche ce qui a rendu l’erreur possible, pas qui punir. Si l’opérateur craint la sanction, il tait le détail qui aurait permis de corriger. Un RETEX restitue les conditions techniques et d’organisation qui ont produit un résultat. Reconstruis une chronologie légère avec les sources, les actions jouées et les effets réels. Note les adaptations qui ont protégé le service ou les preuves. Lorsqu’une erreur est trouvée, demande comment les outils, la formation, le mandat et l’information disponible ont rendu le geste raisonnable au moment de la décision.</p><p>Le cas des terminaux de prêt illustre une condition manquante. Les actifs standards figurent dans la carte, mais personne n’a documenté ce que les files anciennes font au retour du réseau. L’équipe peut inventorier les files, créer un test de double passage, vérifier la télémétrie et mesurer un délai de remontée. Chaque amélioration a un propriétaire, une échéance, une preuve et un rendez-vous de contrôle.</p>`),
 game('sort', 'Coupable ou conditions ?', 'Lors du RETEX, Karim entend ces questions. Range celles qui cherchent un coupable et celles qui éclairent les conditions.', {cats:['Cherche un coupable','Éclaire les conditions'], items:[
  ['Qui a oublié la file du terminal de prêt ?',0,'La question désigne une personne : la réponse probable sera le silence ou la défense.'],
  ['Qu’est-ce qui rendait la file invisible dans la carte des dépendances ?',1,'Elle vise l’inventaire et l’outil, que l’équipe peut corriger.'],
  ['Pourquoi Hugo n’a-t-il pas vu la file plus tôt ?',0,'Le « pourquoi lui » cherche une faute individuelle.'],
  ['Quelle information manquait à la relève pour repérer la file ?',1,'Elle interroge le dossier de passation et la télémétrie disponibles.'],
  ['Quel contrôle aurait signalé le double passage dès le premier essai ?',1,'Elle fait naître une action vérifiable.']
 ]}),
 quiz('Quelle formulation permet de clore une amélioration liée aux terminaux de prêt ?', ['Revoir la procédure des terminaux de prêt lors de la prochaine revue annuelle', 'Sofiane inventorie les files à J+7 et Léa rejoue à J+14 le double passage avec trace au collecteur', 'Rappeler aux opérateurs de guichet de signaler toute file inhabituelle'], 1,
  'L’inventaire et le rejeu sont attribués, datés et observables. Une revue sans titulaire ni critère, ou une consigne de vigilance, ne démontre ni l’étendue de l’inventaire ni la présence du contrôle.'),
 game('sort', 'Évaluer des suites de RETEX', 'Classe les formulations selon leur capacité à être vérifiées.', {cats:['Action vérifiable','Intention ouverte'], items:[
  ['Sofiane inventorie à J+7 les files et apporte la liste des postes testés.',0,'Le titulaire, la date et la référence sont identifiables.'],
  ['L’équipe améliorera ses contacts.',1,'Il manque le périmètre, le test et un responsable.'],
  ['Léa rejoue à J+14 la validation doublée et confronte les reçus au collecteur.',0,'Le résultat utile et le capteur indépendant sont précisés.']
 ]}),
 say('Mesurer des délais comparables', `<p>Un tableau de RETEX peut suivre le temps de qualification, la durée de sortie active, le délai de sauvegarde d’un artefact et le temps de reprise métier. Chacun a un départ et un arrêt documentés. Pour un signal signalé par un employé, la survenue peut rester inconnue. Consigne l’heure de remontée et de qualification, puis montre l’intervalle estimé à partir des traces.</p><p>Une moyenne mélange souvent des incidents de périmètres et de criticités différents. Regarde les trajectoires analogues et les cas extrêmes. Compare, par exemple, les délais de première situation fiable entre exercices à perte de SSO, en enregistrant la disponibilité réelle du suppléant. Une mesure qui s’améliore sans résultat métier peut dissimuler un raccourci de qualification.</p>`),
 say('Rendre le dossier auditable à la relève', `<p>Prépare un ensemble d’identifiants que la prochaine garde peut retrouver rapidement. Les engagements pointent vers les écritures J, les pièces P et les accusés AR. Le rapport final conserve les effets connus, la cause probable avec son niveau de confiance et les atténuations mises en œuvre. Un nouveau dommage après dépôt peut déclencher une mise à jour ou une nouvelle qualification selon le cadre applicable.</p><p>Les preuves, les registres et les messages sont conservés selon les finalités et les durées applicables. Un partage de RETEX plus large utilise des données minimisées et retire les détails personnels ou opérationnels sans intérêt pour l’amélioration. Quand l’engagement est soldé, ajoute la date et la référence de sa preuve au registre. L’évaluation suivante pourra vérifier l’effet sur le profil CSF cible.</p>`),
 recap('La reprise métier, le traitement technique et le suivi ont des critères de fin distincts.', 'Le RETEX transforme une condition observée en action vérifiable.', 'La relève doit savoir où trouver les références et quand réouvrir.')
 ],
 [
 ['Qu’entend-on par RETEX ?', 'Un retour d’expérience qui relie événements, décisions et résultats à des améliorations vérifiables.'],
 ['Que doit contenir un engagement de RETEX ?', 'Un titulaire, un horizon, une action observable et une preuve de réussite.'],
 ['Qu’est-ce qui rend deux délais de qualification comparables ?', 'Une définition du départ, de l’arrêt et de la source, avec des incidents ou exercices de portée comparable.'],
 ['Pourquoi conserver un seuil de réouverture après reprise ?', 'Pour déclencher rapidement une nouvelle qualification lorsqu’un indicateur ou un contrôle convenu se dégrade.'],
 ['Que transmettre à la prochaine garde sur les pièces ?', 'Les références, détenteurs et limites de consultation ou de transfert.']
 ]),
chapter(11, 'La relève du soir', 44, 'Une file secondaire remet le dossier en mouvement. Il faut contenir, prouver, reprendre et transmettre.',
 ['Réouvrir une crise sur un signal corroboré', 'Enchaîner confinement, scellés et recette d’un prêt', 'Déposer le rapport final et donner deux suites mesurables au RETEX'],
 [
 say('Une seconde file au guichet', `<p>Jeudi 10 décembre, pendant la relève, Hugo observe le même identifiant fonctionnel dans une file locale sur <code>poste01</code>. Le premier pilote était stable sur web01. Une voie de remplacement indépendante est prête pour les entrées, mais poste01 doit être conservé pour la collecte. Le précédent CSIRT a déjà reçu l’alerte et la notification détaillée, et la CNIL a son propre reçu.</p><p>Commence par le cahier de relève : compare le service courant, les décisions ouvertes et les pièces encore à acquérir. Prépare une décision de réouverture P1 avec le fait générateur fonctionnel, le pilote et le retour en repli. La conservation commence après l’isolement ciblé, sur le canal de gestion confirmé. Maintiens l’alimentation tant que le mandat et la sécurité de l’opération le permettent.</p>`),
 say('Vérifier le chemin avant de clore', `<p>Collecte l’état volatil puis les journaux de poste01 dans le mandat. Vérifie l’empreinte au moment de la remise et contrôle que chaque pièce a le coffre RSSI pour détenteur. Neutralise la seconde file dans le parcours approuvé, puis vérifie que le terminal de prêt laisse un seul passage sur le billet synthétique. Le point de situation indique le mode « prêt », les traitements encore suspendus et la condition de retrait.</p><p>Les transmissions précédentes ont chacune une finalité. Ouvre le reçu détaillé de 09 h 30 UTC et calcule à partir de ce dépôt le mois du rapport final. Le rapport décrit les faits confirmés puis la cause probable avec le niveau de confiance disponible. Il comporte aussi les conséquences et mesures observées et les effets transfrontières connus. Le rapport et le RETEX alimentent deux ensembles d’actions distincts.</p>`),
 quiz('Le journal du prêt confirme un seul passage. Quelle information guide encore l’émission du rapport final ?', ['La date de la notification détaillée au CSIRT et l’état du traitement', 'Le début de la garde de Hugo', 'La date du dépôt à la CNIL'], 0,
  'Le mois du rapport final repose sur le dépôt de la notification détaillée. L’état du traitement détermine si un rapport d’avancement est requis à cette date. La relève et le dépôt RGPD suivent des repères distincts.'),
 game('exchange', 'Passer la main sur T42', 'Suis les confirmations entre la cellule et le guichet de prêt.', {names:['Cellule','Guichet'], steps:[
  {from:0,label:'Ordre de repli',detail:'Karim remet le périmètre de prêt et le seuil de retrait.',text:'La cellule indique la file neutralisée et l’identifiant du billet synthétique.'},
  {from:1,label:'Résultat du premier passage',detail:'Le guichet remonte le résultat et l’identifiant de trace.',text:'La vérification centrale recoupe le passage et son heure.'},
  {from:1,label:'Résultat du doublon',detail:'Le guichet confirme le refus sur le même identifiant.',text:'L’unicité autorise à garder le guichet dans le périmètre pilote.'},
  {from:0,label:'Relève et RETEX',detail:'Le dossier garde les reçus, les scellés et deux engagements.',text:'La prochaine garde sait où reprendre et quand rejouer le contrôle.'}
 ]}),
 say('Collecter les canaux Windows sur le support de preuve', `<p><code>Get-CimInstance Win32_Process</code> fournit le PID et la ligne de commande. <code>Get-NetTCPConnection</code> fournit le PID propriétaire du socket. Exporte ces deux relevés en CSV avant les journaux. Dans Security, 4624 signale un succès de connexion, 4625 un échec et 4688 la création d’un processus. Dans System, 7045 signale l’installation d’un service. <code>Get-WinEvent -FilterHashtable</code> cible la lecture, puis <code>wevtutil epl</code> exporte les canaux dans leur format natif, des fichiers <code>.evtx</code>. Vérifie au préalable que le mandat couvre les deux canaux du poste dédié. Sur le support de preuve, compare les SHA-256 aux valeurs relevées avant <code>Copy-Item</code>, puis consigne la remise.</p>`),
 quiz('Quelle source conserver pour qu’un collègue puisse appliquer un autre filtre d’événements ?', ['Les EVTX autorisés, exportés et scellés', 'Une capture du tableau affichant seulement les 4688', 'Le condensat de Security sans son fichier'], 0,
  'L’EVTX préserve les enregistrements et les champs à interroger. Une capture fige les lignes et colonnes affichées. Le condensat sert à vérifier les octets du fichier et ne permet pas de les reconstituer.'),
 say('Préparer la transmission finale', `<p>Dans Relève, relis l’état du service, les références des pièces et les engagements du RETEX. Sofiane doit inventorier les files et terminaux de prêt à J+7. Léa doit rejouer le double passage et vérifier la collecte à J+14. Associe à ces engagements les lieux de dépôt des résultats et la personne qui peut accepter la clôture.</p><p>Avant le rapport, compare les dispositions réellement prises aux dispositions restantes. Le traitement technique peut être fini alors qu’un point de surveillance ou la réconciliation d’un journal reste suivi. Prépare pour la direction une synthèse courte avec service, protection et échéance. Le journal de crise doit permettre de justifier la décision, quand les plannings changent et quand une personne qui n’a assisté à aucun point ouvre le dossier.</p>`),
 say('La trousse Windows du poste de prêt', `<p>Sur <code>poste01</code>, tu reprends le blocage du chapitre 6, puis tu collectes. Les seules nouveautés sont l’empaquetage et l’empreinte côté Windows.</p>
 <pre class="cfgx"><span class="cm"># Volatil : deux relevés en CSV, réunis par tar.exe (livré avec Windows)</span>
Get-CimInstance Win32_Process | Export-Csv C:\\IR\\processes.csv -NoTypeInformation
Get-NetTCPConnection | Export-Csv C:\\IR\\sockets.csv -NoTypeInformation
tar.exe -cf C:\\IR\\volatile.tar C:\\IR\\processes.csv C:\\IR\\sockets.csv
<span class="cm"># Journaux : export natif .evtx des canaux autorisés</span>
wevtutil epl Security C:\\IR\\Security.evtx
wevtutil epl System C:\\IR\\System.evtx
<span class="cm"># Empreinte, copie sur le support, nouvelle empreinte</span>
Get-FileHash -Path C:\\IR\\volatile.tar -Algorithm SHA256
Copy-Item -Path C:\\IR\\volatile.tar -Destination E:\\Evidence\\volatile.tar
Get-FileHash -Path E:\\Evidence\\volatile.tar -Algorithm SHA256</pre>
 <p><code>Get-FileHash</code> joue le rôle de <code>sha256sum</code>. Le dépôt dans IRIS utilise <code>curl.exe</code> avec les mêmes options que sur Linux.</p>`),
 game('match', 'L’équivalent Windows', 'Associe chaque commande Linux de la mission 4 à son équivalent sur poste01.', {pairs:[
  ['sha256sum','Get-FileHash -Algorithm SHA256'],
  ['cp','Copy-Item'],
  ['tar -cf','tar.exe -cf'],
  ['journalctl … -o export','wevtutil epl Security C:\\IR\\Security.evtx'],
  ['ss -tpn','Get-NetTCPConnection']
 ]}),
 mission(8, 'Boss · La relève du soir', 'Isole le poste, scelle les captures et les EVTX, puis organise la reprise, le rapport final et le RETEX.'),
 recap('Un nouveau fait peut réouvrir le pilotage pendant la reprise.', 'La recette métier et les preuves de garde vérifient des résultats différents.', 'Le rapport final et les engagements de RETEX ferment la boucle de la réponse.')
 ],
 [
 ['Pourquoi réouvrir la cellule lorsque la seconde file est découverte ?', 'Le périmètre du dommage et des mesures peut changer. Une décision mandatée rétablit le suivi P1.'],
 ['Quel état doit rester disponible pour collecter après quarantaine ?', 'Le canal de gestion autorisé, ainsi que l’alimentation nécessaire aux éléments volatils.'],
 ['Que valide le billet témoin du terminal de prêt ?', 'Le maintien du service de validation et l’unicité du passage journalisé.'],
 ['Que contient le rapport final NIS2 du cas ?', 'Gravité, impact, cause probable ou menace, atténuations et effet transfrontière le cas échéant.'],
 ['Quelles actions permettent de rejouer le défaut de la seconde file ?', 'L’inventaire des files et terminaux de prêt, puis un essai d’unicité avec collecte vérifiée.']
 ])
];
})(typeof window !== 'undefined' ? window : globalThis);

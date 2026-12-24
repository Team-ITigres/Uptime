/* E5 : trois portfolios FICTIFS commentés, dans l'univers Aurora (club et stade inventés, Ondalis est leur prestataire).
   rows : [intitulé, période, productions, compétences] ; ensemble, elles couvrent tout le bloc 1.
   fiche : une réalisation complète, [rubrique de guide.js, texte, commentaire]. */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e5 = B.e5 || {};
B.e5.exemples = [
  {
    id: 'alternance', kind: "Alternance", name: "Soraya, au service informatique d'Aurora",
    sum: "Deux ans dans la même organisation. Beaucoup de matière, donc un vrai travail de tri.",
    who: [["Situation", "Apprentissage de deux ans au club Aurora, environ 400 personnes, un stade et une billetterie"], ["Équipe", "Léa et Hugo au centre de services, Karim à la direction des systèmes d'information"], ["Justificatif", "Certificat de travail et attestation de l'employeur, signés"], ["Difficulté du dossier", "Choisir : une trentaine de travaux possibles, sept retenus"]],
    pages: [["Accueil", "Une photo neutre, trois phrases, un bouton vers les réalisations"], ["Mon parcours", "Une frise de deux ans, avec ce qui change à chaque étape"], ["Mes réalisations", "Sept pages, toutes construites de la même façon"], ["Ma veille", "Le sujet suivi, les sources et cinq notes datées"], ["Mon projet", "Le métier visé et ce qu'il reste à apprendre"], ["Tableau de synthèse", "Le fichier officiel, à télécharger"]],
    rows: [
      ["Fiabiliser l'inventaire du parc", "octobre à décembre 2025", "Inventaire avant et après, règle de nommage, rapport des écarts de licences", ["B1.1.a", "B1.1.b", "B1.1.f"]],
      ["Tenir la file de tickets des jours de match", "saison 2025-2026", "Dix comptes rendus anonymisés, six fiches de la base de connaissances", ["B1.2.a", "B1.2.b", "B1.2.c"]],
      ["Remettre en ordre les droits du partage billetterie", "janvier 2026", "Matrice des accès, tests d'accès permis et refusés", ["B1.1.c"]],
      ["Tester la restauration des sauvegardes", "février et mars 2026", "Fiche de test signée, procédure de reprise", ["B1.1.d", "B1.1.e"]],
      ["Créer la page « Groupes » du site", "avril et mai 2026", "Page en ligne, relevé d'audience, contrôle des mentions légales", ["B1.3.a", "B1.3.b", "B1.3.c"]],
      ["Remplacer les postes des guichets", "juin à septembre 2026", "Note de cadrage, planning, cahier de tests, fiche utilisateur", ["B1.4.a", "B1.4.b", "B1.4.c", "B1.5.a", "B1.5.b", "B1.5.c"]],
      ["Organiser mon apprentissage et ma veille", "depuis octobre 2025", "Page de veille, profil professionnel, plan de progression", ["B1.6.a", "B1.6.b", "B1.6.c", "B1.6.d"]],
    ],
    ficheTitle: "Remplacer les postes des guichets",
    fiche: [
      ["contexte", "Le club Aurora vend ses billets sur 12 postes. Ils avaient sept ans. J'étais en apprentissage au service informatique. J'ai travaillé avec Hugo, sous la responsabilité de Karim, de juin à septembre 2026.", "Qui, où, quand, avec qui : tout est là en quatre phrases. Aucun nom de serveur, aucun montant."],
      ["besoin", "Les postes mettaient quatre minutes à démarrer et se bloquaient en pleine vente. Le responsable de la billetterie voulait des guichets prêts pour le premier match de la saison, sans fermer plus d'un guichet à la fois.", "Le besoin vient d'une personne. Il est vérifiable : une date et une contrainte."],
      ["fait", "J'ai rencontré deux guichetières et rédigé la note de cadrage. J'ai découpé le travail en onze tâches. Hugo a réglé le serveur de déploiement ; j'ai préparé l'image des postes et la liste des logiciels. J'ai choisi de commencer par un seul guichet pendant une semaine. J'ai écrit douze tests. J'ai installé 8 postes sur 12. J'ai formé les guichetières par groupes de quatre et laissé une fiche d'une page.", "La part de chacun est visible. Le « j'ai choisi » annonce une décision : le jury posera la question, la réponse doit être prête."],
      ["preuves", "Note de cadrage (page 1 de la réalisation). Planning prévu et planning réel. Cahier de tests signé. Photo d'un guichet vide. Fiche utilisateur.", "Des preuves variées, et la photo ne montre personne. Il manque le lien direct vers chaque document."],
      ["difficultes", "Le lecteur de badge ne marchait pas sur le poste pilote. J'ai comparé avec un ancien poste et trouvé un pilote logiciel absent de mon image. Je l'ai ajouté, puis j'ai repassé tous les tests. J'ai appris à faire la liste des périphériques avant de préparer une image.", "Une vraie difficulté, une méthode, une leçon. C'est souvent la partie la plus convaincante."],
      ["resultat", "Les 12 guichets ont ouvert à la date prévue. Le démarrage prend 40 secondes. J'ai compté neuf questions le premier jour, une seule la semaine suivante. Il reste à remplacer les imprimantes de billets.", "Des chiffres simples et mesurés. Ce qui reste à faire montre de l'honnêteté."],
    ],
    oral: [["0 à 1 min", "Qui je suis, le club en une phrase, le plan"], ["1 à 3 min", "Deux ans en trois étapes : j'applique, j'améliore, je propose"], ["3 à 5 min", "Le tableau de synthèse, une réalisation par compétence"], ["5 à 8 min", "Les guichets, avec le cahier de tests à l'écran"], ["8 à 10 min", "Mes scripts encore lents, ma veille, le poste que je vise"]],
    good: ["Sept réalisations expliquées valent mieux que trente citées.", "La même structure partout : le jury trouve vite ce qu'il cherche.", "La réalisation « droits » est petite, mais très bien prouvée."],
    better: ["Une réalisation porte à elle seule six compétences. Si le jury n'est pas convaincu par elle, tout le bloc projet et mise en service en souffre. Une deuxième preuve ailleurs serait plus sûre.", "Presque tout vient d'une seule organisation. Il faut s'attendre à la question : « Feriez-vous pareil dans une structure de cinq personnes ? »"],
  },
  {
    id: 'stage', kind: "Stages", name: "Noé, deux stages et des ateliers",
    sum: "Deux périodes de cinq semaines, dans deux organisations : il faut relier des expériences courtes.",
    who: [["Situation", "Voie scolaire : 5 semaines de stage chez Ondalis en première année, 5 semaines au club Aurora en deuxième année"], ["Encadrement", "Un technicien d'Ondalis, puis Léa au centre de services d'Aurora"], ["Justificatif", "Deux attestations de stage signées, aux dates exactes"], ["Difficulté du dossier", "Compléter ce que les stages n'ont pas permis de faire"]],
    pages: [["Accueil", "Une présentation courte et le plan du site"], ["Mes deux stages", "Une page par organisation : activité, équipe, ma place"], ["Réalisations en stage", "Quatre pages"], ["Réalisations en atelier", "Deux pages, clairement séparées des stages"], ["Veille et projet", "Sources, notes, métier visé"], ["Documents", "Tableau de synthèse et liste des preuves"]],
    rows: [
      ["Traiter les demandes de premier niveau", "mai et juin 2026, stage Ondalis", "Huit comptes rendus, une procédure de réinitialisation", ["B1.2.a", "B1.2.b", "B1.2.c"]],
      ["Recenser le matériel d'un client", "juin 2026, stage Ondalis", "Fichier d'inventaire anonymisé, contrôle des licences", ["B1.1.a", "B1.1.b", "B1.1.f"]],
      ["Ouvrir un espace partagé à la communication", "novembre 2026, stage Aurora", "Matrice des droits, tests, fiche utilisateur", ["B1.1.c", "B1.5.a", "B1.5.b", "B1.5.c"]],
      ["Vérifier les sauvegardes de la salle de presse", "décembre 2026, stage Aurora", "Fiche de restauration, note sur les manques", ["B1.1.d", "B1.1.e"]],
      ["Refaire le site d'une association, en atelier", "octobre 2026 à février 2027", "Site en ligne, note de cadrage, planning, relevé d'audience", ["B1.3.a", "B1.3.b", "B1.3.c", "B1.4.a", "B1.4.b", "B1.4.c"]],
      ["Construire mon environnement d'apprentissage", "depuis septembre 2025", "Schéma du labo, notes de veille, profil professionnel", ["B1.6.a", "B1.6.b", "B1.6.c", "B1.6.d"]],
    ],
    ficheTitle: "Vérifier les sauvegardes de la salle de presse",
    fiche: [
      ["contexte", "Au stade Aurora, la salle de presse garde les photos et les accréditations sur un petit serveur de fichiers. J'étais en stage au centre de services, avec Léa, en décembre 2026.", "Le contexte tient en deux phrases. L'organisation est décrite sans détail sensible."],
      ["besoin", "Léa recevait chaque matin un message « sauvegarde réussie ». Personne n'avait jamais essayé de récupérer un fichier. Elle voulait savoir si la copie était utilisable, et en combien de temps.", "Une très bonne question de départ, facile à comprendre, même pour un jury qui n'est pas du métier."],
      ["fait", "J'ai demandé le délai acceptable à la responsable presse : une demi-journée, sauf les jours de match. J'ai restauré un dossier de 12 Go dans un emplacement à part. J'ai comparé le nombre de fichiers et ouvert dix documents au hasard. J'ai constaté que le dossier des accréditations n'était pas copié. Je l'ai signalé le jour même ; Léa a corrigé la tâche de sauvegarde. J'ai refait le test deux jours plus tard.", "On sait que Léa a corrigé le réglage, et c'est très bien ainsi. Dire ce que tu n'as pas fait rend le reste crédible."],
      ["preuves", "Fiche de test avec les heures. Capture du message, nom du serveur masqué par un rectangle plein. Note d'une page sur le dossier oublié.", "Le nom du serveur est masqué pour de bon. La note montre une communication écrite."],
      ["difficultes", "J'avais d'abord restauré par-dessus un dossier existant, sur mon labo. J'ai perdu mon fichier d'essai. J'ai compris pourquoi la procédure impose un emplacement à part, et je l'ai écrit en premier dans la fiche.", "Une erreur faite au labo, sans conséquence, et une règle comprise. À raconter sans gêne."],
      ["resultat", "La restauration prend 9 minutes. Le dossier oublié est maintenant copié. Léa a prévu le même test chaque trimestre. Je n'ai pas pu mesurer la reprise du serveur complet : mon stage se terminait.", "La limite est dite clairement. Le jury peut demander comment la suite se ferait : prépare la réponse."],
    ],
    oral: [["0 à 1 min", "Mon parcours et mes deux terrains de stage"], ["1 à 3 min", "Chez le prestataire, puis chez le client : deux points de vue"], ["3 à 5 min", "Le tableau de synthèse, avec stages et ateliers séparés"], ["5 à 8 min", "Les sauvegardes, avec la fiche de test à l'écran"], ["8 à 10 min", "Ce que les stages n'ont pas couvert, et mon projet"]],
    good: ["Stages et ateliers sont séparés : l'origine de chaque travail est claire.", "Le prestataire puis le client : deux points de vue sur le même métier, un vrai fil conducteur.", "Une petite réalisation, mais une découverte utile."],
    better: ["La gestion de projet repose sur un travail d'atelier. Il faut pouvoir montrer un vrai demandeur, ici l'association, et ses retours.", "Les périodes sont courtes. Il faut expliquer ce qui a changé entre le premier stage et le second."],
  },
  {
    id: 'reconversion', kind: "Reconversion, candidat individuel", name: "Sacha, de la restauration au support",
    sum: "Aucune école derrière soi : tout le dossier est à organiser et à justifier seul.",
    who: [["Situation", "Neuf ans en cuisine, puis un emploi de technicien de support chez Ondalis. Candidature individuelle, cours à distance"], ["Terrains", "L'emploi, une association de quartier et un labo personnel"], ["Justificatif", "Certificat de travail d'Ondalis. Règles pour un candidat individuel confirmées par écrit par le rectorat"], ["Difficulté du dossier", "Montrer que l'ancien métier sert, et prouver le travail fait hors de l'emploi"]],
    pages: [["Accueil", "Le changement de métier assumé en trois phrases"], ["Mon parcours", "Ce que la cuisine a apporté : priorités, hygiène, travail sous pression"], ["Réalisations", "Six pages, avec le lieu indiqué : emploi, association ou labo"], ["Mon labo", "Le schéma et la liste des machines réelles"], ["Veille", "Un sujet suivi depuis dix mois"], ["Documents", "Tableau de synthèse, preuves, contact professionnel"]],
    rows: [
      ["Prendre en charge les tickets de trois clients", "depuis janvier 2026, emploi", "Tableau de suivi anonymisé, neuf comptes rendus", ["B1.2.a", "B1.2.b", "B1.2.c"]],
      ["Équiper une association en postes et en comptes", "mars à juin 2026, association", "Inventaire, matrice des droits, planning, compte rendu final", ["B1.1.a", "B1.1.c", "B1.4.a", "B1.4.b", "B1.4.c"]],
      ["Mettre un outil de tickets à disposition", "juillet à septembre 2026, association", "Cahier de tests, fiche utilisateur, avis de six bénévoles", ["B1.5.a", "B1.5.b", "B1.5.c", "B1.1.b"]],
      ["Sauvegarder et restaurer les données de l'association", "octobre 2026, association", "Plan de sauvegarde, fiche de test, consignes en cas de panne", ["B1.1.d", "B1.1.e", "B1.1.f"]],
      ["Remettre en règle le site de l'association", "novembre et décembre 2026, association", "Page des activités, mentions légales, mesure d'audience", ["B1.3.a", "B1.3.b", "B1.3.c"]],
      ["Réussir ma reconversion", "depuis septembre 2025", "Journal d'apprentissage, veille, profil professionnel, plan", ["B1.6.a", "B1.6.b", "B1.6.c", "B1.6.d"]],
    ],
    ficheTitle: "Mettre un outil de tickets à disposition",
    fiche: [
      ["contexte", "Une association de quartier prête des salles et du matériel. Elle compte trois salariés et vingt bénévoles. J'y interviens bénévolement un samedi sur deux, avec l'accord écrit de la présidente. J'étais seul sur ce travail, de juillet à septembre 2026.", "« J'étais seul » : le jury sait tout de suite à quoi s'en tenir. L'accord écrit sera utile."],
      ["besoin", "Les pannes étaient signalées par SMS, à trois personnes différentes. Des demandes se perdaient. La présidente voulait un seul endroit, utilisable depuis un téléphone, sans abonnement.", "Trois exigences claires. Chacune pourra devenir un test."],
      ["fait", "J'ai comparé deux outils et retenu GLPI, un logiciel libre de gestion de parc et de tickets. J'ai installé un serveur Debian sur un PC récupéré, dans une machine virtuelle. J'ai écrit neuf tests avant de commencer. J'ai réduit le formulaire à trois champs, parce que les bénévoles l'abandonnaient. J'ai ouvert l'outil à trois personnes pendant deux semaines, puis à tout le monde. J'ai montré son usage pendant le café du samedi.", "Un vrai serveur, sur une vraie machine. Et une décision née de l'observation : le formulaire réduit."],
      ["preuves", "Tableau de comparaison. Cahier de tests. Capture du formulaire avant et après. Fiche d'une page. Résultats du questionnaire, sans les noms.", "Avant et après : la preuve la plus simple à comprendre."],
      ["difficultes", "Au bout d'une semaine, le service ne redémarrait plus après une coupure de courant. J'ai lu le journal du système et compris que le disque était plein. J'ai agrandi le disque virtuel et ajouté une alerte à 80 %. J'ai appris à surveiller un service dès le premier jour.", "Le jury risque de creuser : quel journal, quelle commande ? Prépare la démonstration."],
      ["resultat", "En un mois, 31 demandes sont passées par l'outil, contre 4 par SMS. Cinq bénévoles sur six le trouvent simple. Il reste à former une personne qui prendra ma suite.", "L'après-projet est pensé : que se passe-t-il quand tu pars ?"],
    ],
    oral: [["0 à 1 min", "De la cuisine à l'informatique, en trois phrases"], ["1 à 3 min", "Un an et demi d'apprentissage : cours, emploi, association, labo"], ["3 à 5 min", "Le tableau de synthèse et le lieu de chaque réalisation"], ["5 à 8 min", "L'outil de tickets, avec le formulaire avant et après"], ["8 à 10 min", "Ce qui reste fragile, la veille, le métier visé"]],
    good: ["L'ancien métier devient une force : gérer les priorités et rester calme.", "Le lieu de chaque réalisation est indiqué, rien n'est caché.", "Les règles pour un candidat individuel ont été demandées tôt, par écrit."],
    better: ["Quatre réalisations sur six viennent de la même association. Une réalisation issue de l'emploi de plus équilibrerait le dossier.", "Un travail bénévole doit être accepté comme réalisation : ce point est à vérifier auprès du rectorat avant de construire tout le dossier dessus."],
  },
];
})(typeof window !== 'undefined' ? window : globalThis);

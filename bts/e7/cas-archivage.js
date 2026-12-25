/* Uptime — module E7, cas court « conservation et archivage ». Organisation, personnes et adresses inventées.
   Textes officiels cités : CNIL et Service Public Entreprendre, relevés le 24/12/2026. */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e7 = B.e7 || {};
B.e7['cas-archivage'] = {
  id: 'cas-archivage', org: 'Conserverie Ker Avel', title: 'Conservation et archivage', minutes: 35,
  contexte: [
    'La conserverie Ker Avel emploie 62 personnes. En déménageant ses bureaux, elle a retrouvé trois cartons de disques, un vieux serveur et beaucoup de questions.',
    'Tu travailles chez **Estuaire Numérique**, son prestataire. La responsable administrative, Solange Kerdoncuff, te demande le 1er décembre 2027 ce qu\'il faut garder, ce qu\'il faut effacer, et sur quoi.',
  ],
  lexique: [['Base active', 'Données utilisées tous les jours par les services'], ['Archivage intermédiaire', 'Données dont on ne se sert plus au quotidien, gardées à part pour une obligation légale ou un litige. Peu de personnes y accèdent'], ['Exercice', 'Période de douze mois d\'une comptabilité. Sa clôture est son dernier jour']],
  docs: [
    { id: 'durees', title: 'Durées de conservation utiles', src: ['Service Public Entreprendre, durées de conservation des documents', 'https://entreprendre.service-public.gouv.fr/vosdroits/F10029'], body: [
      { t: ['Document', 'Durée', 'Point de départ', 'Référence'], r: [['Factures et pièces comptables', '10 ans', 'Clôture de l\'exercice', 'Code de commerce, article L. 123-22'], ['Double du bulletin de paie, gardé par l\'employeur', '5 ans', 'Remise au salarié', 'Code du travail, article L. 3243-4'], ['Dossier d\'un candidat non retenu', '2 ans au plus', 'Dernier contact', 'CNIL'], ['Journaux de connexion', '6 mois à 1 an', 'Enregistrement', 'CNIL']] },
      'Une durée légale est un minimum pour les deux premières lignes. Les deux dernières limitent la conservation : des données personnelles ne se gardent pas sans raison.',
      { h: 'Ce que dit la CNIL de l\'archivage intermédiaire' },
      { loi: ['Les données peuvent alors être consultées de manière ponctuelle et motivée par des personnes spécifiquement habilitées. Si l\'archivage intermédiaire est nécessaire et justifié, une séparation avec la base active doit être opérée.'] },
      'Extrait de la page [Les durées de conservation des données](https://www.cnil.fr/fr/passer-laction/les-durees-de-conservation-des-donnees).',
    ] },
    { id: 'lots', title: 'Lots retrouvés', body: [
      { t: ['Lot', 'Contenu', 'Situation'], r: [['1', 'Factures de l\'exercice clos le 31 décembre 2019', 'Dossier partagé du serveur, modifiable par 14 personnes'], ['2', 'Bulletins de paie remis le 31 mars 2024', 'Même dossier partagé'], ['3', 'Dossiers de candidats non retenus, dernier contact le 10 juin 2025', 'Messagerie de la responsable'], ['4', 'Factures de l\'exercice en cours', 'Logiciel de comptabilité, utilisé chaque jour']] },
      'Aucun litige n\'est en cours avec un candidat, et l\'entreprise n\'a pas prévu d\'archiver leurs dossiers pour ce motif.',
      { loi: ['Solange Kerdoncuff : « Les factures de 2019 encombrent le serveur. Je peux tout effacer, non ? Et pour la suite, j\'ai acheté un gros disque externe. On met tout dessus, on le range dans l\'armoire, et on est tranquilles dix ans. »'] },
    ] },
    { id: 'support', title: 'État des anciens supports', body: [
      { ul: ['**DVD gravés en 2014** : 3 disques sur 20 sont illisibles. Personne ne les avait relus.', '**Fichiers de l\'ancien logiciel de comptabilité** : lisibles, mais ce logiciel n\'existe plus. Aucun programme actuel ne les ouvre.', '**Disque externe de 2018** : pas de liste du contenu, pas de mot de passe, pas de seconde copie.'] },
    ] },
    { id: 'empreintes', title: 'Contrôle des archives annuelles', body: [
      'Depuis 2021, une empreinte SHA-256 est notée dans un registre papier signé, le jour de l\'archivage. Une empreinte change dès que le fichier est modifié. Seul le début est reproduit ici.',
      { t: ['Archive', 'Empreinte du registre', 'Empreinte recalculée le 1er décembre 2027'], r: [['2021', '`27a053d92fdd5314…`', '`27a053d92fdd5314…`'], ['2022', '`9be8e65084ab6987…`', '`bdc9e033dbe17884…`'], ['2023', '`77255b22d5475bc0…`', '`77255b22d5475bc0…`']] },
      'Les archives sont dans un dossier où les 14 personnes du service peuvent écrire.',
    ] },
  ],
  dossiers: [{ id: 'A', title: 'Politique d\'archivage de la conserverie', missions: [{ title: 'Durées, supports et intégrité', docs: ['durees', 'lots', 'support', 'empreintes'], intro: 'Tu prépares une réponse écrite, avec des dates, pour que rien ne soit effacé trop tôt ni gardé trop longtemps.', qs: [
    { id: 'A.1.1', comp: 'B3.4.c', q: 'Calculer la date de fin de conservation des lots 1, 2 et 3.',
      champs: [{ id: 'l1', label: 'Lot 1, factures', type: 'date', ok: ['31/12/2029'], pts: 1, ex: 'jj/mm/aaaa' }, { id: 'l2', label: 'Lot 2, bulletins de paie', type: 'date', ok: ['31/03/2029'], pts: 1, ex: 'jj/mm/aaaa' }, { id: 'l3', label: 'Lot 3, candidats', type: 'date', ok: ['10/06/2027'], pts: 1, ex: 'jj/mm/aaaa' }],
      rep: [{ t: ['Lot', 'Calcul', 'Fin'], r: [['1', 'Clôture le 31/12/2019, plus 10 ans', '31/12/2029'], ['2', 'Remise le 31/03/2024, plus 5 ans', '31/03/2029'], ['3', 'Dernier contact le 10/06/2025, plus 2 ans', '10/06/2027, date déjà passée']] }],
      err: ['Partir de la date de chaque facture : le délai part de la clôture de l\'exercice.', 'Appliquer 10 ans à tout : chaque document a sa durée.'], voir: ['btsrisque', 'btsrgpd'] },
    { id: 'A.1.2', comp: 'B3.4.c', q: 'Déterminer la place qui convient, au 1er décembre 2027, aux lots 1, 3 et 4.',
      champs: [['l1', 'Lot 1, factures de 2019', 'Archivage intermédiaire'], ['l3', 'Lot 3, candidats', 'Effacement'], ['l4', 'Lot 4, factures en cours', 'Base active']].map(([id, label, ok]) => ({ id, label, type: 'choix', options: ['Base active', 'Archivage intermédiaire', 'Effacement'], ok: [ok], pts: 1 })),
      rep: ['**Lot 1 : archivage intermédiaire.** Personne ne s\'en sert, mais la loi demande de les garder encore deux ans. On les sort du dossier partagé.', '**Lot 3 : effacement.** Le délai est dépassé depuis juin, et rien ne justifie de les garder. Il faut aussi vider la corbeille et les copies de la messagerie.', '**Lot 4 : base active.** Le service s\'en sert chaque jour.'],
      err: ['Effacer le lot 1 pour gagner de la place : l\'entreprise ne pourrait plus justifier ses comptes.', 'Archiver le lot 3 « par sécurité » : garder sans raison est contraire au RGPD.'], voir: ['btsrgpd', 'btsrisque'] },
    { id: 'A.1.3', comp: 'B3.4.a', lignes: 7, q: 'Expliquer à Solange Kerdoncuff trois raisons pour lesquelles son disque externe ne suffira pas, en t\'appuyant sur l\'état des anciens supports.',
      grille: [[1, 'Le support vieillit et tombe en panne : DVD illisibles ; il faut plusieurs copies, relues régulièrement.'], [1, 'Le format disparaît : fichiers intacts mais inutilisables ; il faut un format ouvert et répandu, comme le PDF/A.'], [1, 'L\'accès et le contenu ne sont pas maîtrisés : ni liste, ni protection, ni copie ailleurs en cas de vol ou d\'incendie.']],
      rep: [{ ul: ['**Un support vieillit en silence.** Trois DVD sur vingt sont perdus, et personne ne le savait. Il faut deux copies au moins, dans deux lieux, relues chaque année.', '**Un format disparaît.** Vos anciens fichiers sont intacts, mais plus rien ne les ouvre. On archive dans un format ouvert, comme le PDF/A, et on le convertit avant qu\'il ne soit abandonné.', '**Un disque dans une armoire se vole et se mélange.** Il faut une liste du contenu avec les dates de fin, un chiffrement, et une clé conservée à part.'] }],
      err: ['Conseiller seulement un disque de meilleure marque.', 'Oublier le format : une copie parfaite d\'un fichier illisible ne sert à rien.'], voir: ['btssauve', 'btsrisque'] },
    { id: 'A.1.4', comp: 'B3.4.e', lignes: 5, q: 'Identifier l\'archive dont l\'intégrité n\'est plus garantie, puis proposer deux mesures pour que cela ne se reproduise pas.',
      champs: [{ id: 'a', label: 'Archive', type: 'choix', options: ['2021', '2022', '2023', 'Aucune'], ok: ['2022'], pts: 1 }], grille: [[1, 'Accès : écriture retirée aux 14 personnes, espace où un fichier déposé ne peut plus être modifié avant sa date de fin.'], [1, 'Contrôle : empreintes vérifiées à intervalle régulier, alerte et copie saine à restaurer.']],
      rep: ['**2022** : les deux empreintes diffèrent. Le fichier a changé depuis l\'archivage. On ne sait ni qui, ni pourquoi : une erreur est possible. Il faut chercher une copie dont l\'empreinte est celle du registre.', { ul: ['**Verrouiller** : un espace d\'archives où l\'on dépose sans pouvoir modifier ni effacer avant la date de fin. Deux personnes habilitées consultent, et chaque accès est noté.', '**Contrôler** : recalculer les empreintes chaque trimestre, et garder une seconde copie ailleurs pour remplacer un fichier abîmé.'] }],
      err: ['Noter la nouvelle empreinte dans le registre pour que « tout corresponde » : cela détruit la preuve.', 'Croire que l\'empreinte protège le fichier : elle révèle un changement, elle ne l\'empêche pas.'], voir: ['btsidentite', 'btssauve'] },
  ] }] }],
};
})(typeof window !== 'undefined' ? window : globalThis);

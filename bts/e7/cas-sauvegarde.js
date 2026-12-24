/* Uptime — module E7, cas court « plan de sauvegarde ». Organisation, personnes et adresses inventées. */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e7 = B.e7 || {};
B.e7['cas-sauvegarde'] = {
  id: 'cas-sauvegarde', org: 'Cabinet Trame et Volume', title: 'Plan de sauvegarde', minutes: 35,
  contexte: [
    'Trame et Volume est un cabinet de 18 architectes. Ses plans occupent un serveur de fichiers de 400 Go. Une journée perdue coûte cher : un permis de construire a une date de dépôt.',
    'Tu travailles chez **Solenza Infogérance**, qui gère ce serveur. Une associée, Hélène Bastide, demande une vérification du plan de sauvegarde après l\'incendie d\'un cabinet voisin.',
  ],
  lexique: [['Sauvegarde complète', 'Copie de toutes les données'], ['Sauvegarde incrémentale', 'Copie de ce qui a changé depuis la sauvegarde précédente, complète ou incrémentale'], ['Archivage', 'Conservation d\'un document pour une durée fixée, à des fins de preuve ou parce que la loi l\'exige']],
  docs: [
    { id: 'plan', title: 'Plan de sauvegarde actuel', body: [
      { t: ['Élément', 'Description'], r: [['Dimanche, 22:00', 'Sauvegarde complète : 400 Go'], ['Lundi à samedi, 22:00', 'Sauvegarde incrémentale : 20 Go par jour en moyenne'], ['Conservation', 'Quatre semaines complètes, puis effacement'], ['Support', 'Un boîtier de stockage réseau, dans le même local que le serveur'], ['Accès', 'Boîtier ouvert en écriture au compte `administrateur` du serveur, allumé en permanence'], ['Dernier essai de restauration', 'Aucune trace']] },
    ] },
    { id: 'cnil', title: 'Recommandations de la CNIL', src: ['CNIL, Sécurité : sauvegarder', 'https://www.cnil.fr/fr/securite-sauvegarder'], body: [
      { loi: ['Stocker au moins une sauvegarde sur un site géographiquement distinct du site d\'exploitation.', 'Isoler au moins une sauvegarde hors ligne, déconnectée du réseau de l\'entreprise.', 'Tester régulièrement l\'intégrité des sauvegardes et la capacité de les restaurer.'] },
      'La CNIL conseille aussi la règle « 3 – 2 – 1 » : trois copies des données, sur deux supports différents, dont une hors ligne.',
    ] },
    { id: 'factures', title: 'Question d\'Hélène Bastide sur les factures', body: [
      { loi: ['« Nos factures sont dans le dossier partagé. Il est sauvegardé tous les soirs pendant quatre semaines. Nous sommes donc en règle pour leur conservation ? »'] },
      'Les livres comptables et les pièces justificatives, dont les factures, se conservent dix ans à compter de la clôture de l\'exercice (code de commerce, article L. 123-22, rappelé par [Service Public Entreprendre](https://entreprendre.service-public.gouv.fr/vosdroits/F10029)). Aujourd\'hui, chaque salarié peut modifier ou supprimer un fichier du dossier partagé.',
    ] },
  ],
  dossiers: [{ id: 'A', title: 'Vérification du plan de sauvegarde', missions: [{ title: 'Contrôle et amélioration', docs: ['plan', 'cnil', 'factures'], intro: 'Tu vérifies que le plan tient ses promesses, puis tu proposes une évolution.', qs: [
    { id: 'A.1.1', comp: 'B3.4.e', q: 'Calculer l\'espace occupé par une semaine de sauvegardes, puis par les quatre semaines conservées.',
      champs: [{ id: 's', label: 'Une semaine, en Go', type: 'num', ok: ['520'], pts: 1 }, { id: 'q', label: 'Quatre semaines, en Go', type: 'num', ok: ['2080'], pts: 1 }],
      rep: ['Une semaine : 400 + 6 × 20 = **520 Go**. Quatre semaines : 4 × 520 = **2 080 Go**, soit environ 2,1 To.'],
      err: ['Compter sept incrémentales : le dimanche est une complète.', 'Multiplier la sauvegarde complète par sept.'], voir: ['btssauve'] },
    { id: 'A.1.2', comp: 'B3.4.e', q: 'Relever, dans l\'ordre, les sauvegardes nécessaires pour restaurer les fichiers dans leur état du mercredi soir.',
      champs: [{ id: 'j', label: 'Jours des sauvegardes', type: 'liste', ok: ['dimanche, lundi, mardi, mercredi'], pts: 2, ex: 'jours en toutes lettres, séparés par une virgule' }],
      rep: ['**Dimanche** (complète), puis **lundi, mardi, mercredi** (incrémentales). Chaque incrémentale ne contient que les changements depuis la précédente : s\'il en manque une, la chaîne est rompue.'],
      err: ['Donner seulement dimanche et mercredi : ce serait vrai d\'une sauvegarde différentielle, pas d\'une incrémentale.'], voir: ['btssauve'] },
    { id: 'A.1.3', comp: 'B3.4.a', lignes: 6, q: 'Expliquer ce que deviendraient les données du cabinet dans trois situations : un incendie du local, un rançongiciel, une sauvegarde illisible.',
      grille: [[1, 'Incendie : serveur et boîtier sont dans le même local, tout est perdu.'], [1, 'Rançongiciel : le boîtier est allumé et accessible en écriture, il est chiffré ou effacé aussi.'], [1, 'Sauvegarde illisible : personne ne le saurait avant le jour où l\'on en a besoin, faute d\'essai.']],
      rep: [{ t: ['Situation', 'Conséquence'], r: [['Incendie', 'Le serveur et son unique sauvegarde brûlent ensemble'], ['Rançongiciel', 'Le compte `administrateur` écrit sur le boîtier : les sauvegardes sont chiffrées ou effacées'], ['Sauvegarde illisible', 'Aucun essai n\'est fait : le défaut est découvert au pire moment']] }],
      err: ['Répondre « on restaure » sans vérifier où se trouve la copie.'], voir: ['btssauve', 'btsrisque'] },
    { id: 'A.1.4', comp: 'B3.4.e', lignes: 6, q: 'Proposer trois évolutions du plan de sauvegarde qui répondent aux recommandations de la CNIL.',
      grille: [[1, 'Une copie sur un autre site, chiffrée.'], [1, 'Une copie hors ligne, ou non modifiable, avec un compte dédié.'], [1, 'Un essai de restauration régulier, chronométré et noté.']],
      rep: [{ ul: ['Envoyer chaque nuit une copie **chiffrée** vers un autre lieu, chez un hébergeur ou dans une autre agence.', 'Écrire chaque semaine une copie sur un support **débranché** ensuite, et réserver le boîtier à un compte propre à la sauvegarde.', 'Restaurer chaque trimestre un dossier tiré au sort, mesurer le temps et **noter** le résultat.'] }],
      err: ['Ajouter un second boîtier dans le même local.', 'Allonger la conservation sans rien changer au lieu ni à l\'accès.'], voir: ['btssauve'] },
    { id: 'A.1.5', comp: 'B3.4.c', lignes: 5, q: 'Répondre à Hélène Bastide en distinguant la sauvegarde de l\'archivage.',
      grille: [[1, 'La réponse est non : les sauvegardes sont effacées après quatre semaines, la loi demande dix ans.'], [1, 'Une solution d\'archivage est proposée : espace séparé, protégé contre la modification, avec une date de fin.']],
      rep: ['Non. La **sauvegarde** sert à retrouver un fichier perdu, sur quatre semaines. L\'**archivage** garde un document intact pendant une durée fixée : ici, dix ans après la clôture de l\'exercice. Une facture effacée par erreur en mars n\'existe plus nulle part en mai.', 'Il faut un espace d\'archives séparé, en lecture seule, avec une date de fin pour chaque année. Il est lui aussi sauvegardé.'],
      err: ['Proposer de garder toutes les sauvegardes dix ans : c\'est coûteux, et cela conserve aussi des données personnelles sans raison.'], voir: ['btsrisque', 'btssauve'] },
  ] }] }],
};
})(typeof window !== 'undefined' ? window : globalThis);

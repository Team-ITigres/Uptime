/* Uptime — module E7, cas court « habilitations sur un serveur de fichiers ». Organisation, personnes et adresses inventées.
   Source relevée le 24/12/2026 : CNIL, gérer les habilitations. */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e7 = B.e7 || {};
B.e7['cas-droits'] = {
  id: 'cas-droits', org: 'Théâtre du Quai Brumeux', title: 'Habilitations sur un serveur de fichiers', minutes: 35,
  contexte: [
    'Le théâtre du Quai Brumeux emploie 26 permanents et beaucoup d\'intermittents. Ses dossiers sont sur un serveur de fichiers, administré par **Filigrane Informatique**, ton employeur.',
    'Le 4 octobre 2027, une régisseuse ouvre par hasard la feuille de paie d\'un comédien. L\'administratrice du théâtre, Honorine Vasquez, te demande de vérifier qui peut voir quoi.',
  ],
  lexique: [['Habilitation', 'Droit accordé à une personne pour accéder à une ressource'], ['Matrice des droits', 'Tableau qui dit, pour chaque service, à quoi il a accès'], ['Régie', 'Service qui prépare la scène, la lumière et le son'], ['Intermittent', 'Personne engagée pour la durée d\'un spectacle']],
  docs: [
    { id: 'matrice', title: 'Matrice validée par la direction', src: ['CNIL, sécurité : gérer les habilitations', 'https://www.cnil.fr/fr/securite-gerer-les-habilitations'], body: [
      { t: ['Dossier', 'Administration', 'Régie', 'Billetterie'], r: [['Paie', 'Modification', 'Aucun accès', 'Aucun accès'], ['Plannings', 'Modification', 'Lecture', 'Lecture'], ['Technique', 'Aucun accès', 'Modification', 'Aucun accès'], ['Ventes', 'Lecture', 'Aucun accès', 'Modification']] },
      { h: 'Précautions rappelées par la CNIL (extraits)' },
      { loi: ['Faire valider toute demande d\'habilitation par un responsable (ex. : supérieur hiérarchique, chef de projet).', 'Supprimer les permissions d\'accès des utilisateurs dès qu\'ils ne sont plus habilités à accéder à un local ou à une ressource informatique (ex : changement de mission ou de poste), ainsi qu\'à la fin de leur contrat.', 'Réaliser une revue régulière, a minima annuelle, des habilitations […].'] },
    ] },
    { id: 'calcul', title: 'Comment le serveur calcule un accès', body: [
      { ol: ['Une personne reçoit les droits de tous ses groupes. Ils s\'additionnent : lecture et modification donnent modification.', 'Un refus explicite l\'emporte sur toutes les autorisations.', 'Un dossier a deux barrières : le **partage** (l\'entrée par le réseau) et les **permissions du dossier**. Par le réseau, c\'est le droit le plus faible des deux qui s\'applique.', 'Sans aucune autorisation, l\'accès est refusé.'] },
      'Le groupe « Tout le personnel » contient tous les comptes, intermittents compris.',
    ] },
    { id: 'releve', title: 'Relevé du serveur, 4 octobre 2027', body: [
      { t: ['Dossier', 'Partage', 'Permissions du dossier'], r: [['Paie', 'Tout le personnel : modification', 'Administration : modification ; Tout le personnel : lecture'], ['Plannings', 'Tout le personnel : lecture', 'Administration : modification ; Régie : lecture ; Billetterie : lecture'], ['Technique', 'Tout le personnel : modification', 'Régie : modification ; Intermittents : refus'], ['Ventes', 'Tout le personnel : modification', 'Administration : lecture ; Billetterie : modification']] },
      { t: ['Compte', 'Personne', 'Groupes'], r: [['`h.vasquez`', 'Honorine Vasquez, administratrice', 'Administration'], ['`z.kermor`', 'Zélie Kermor, régisseuse, avant à la billetterie jusqu\'en juin 2027', 'Régie, Billetterie'], ['`t.oubina`', 'Tiago Oubina, intermittent engagé à la lumière jusqu\'au 31 décembre', 'Régie, Intermittents'], ['`r.saulnier`', 'Rosalie Saulnier, guichetière', 'Billetterie']] },
    ] },
    { id: 'projet', title: 'Demande pour le festival d\'hiver', body: [
      { loi: ['« Pour le festival, du 1er au 20 décembre, trois personnes de la régie et deux de la billetterie préparent ensemble le dossier Festival. Deux bénévoles doivent seulement le lire. Le plus simple serait d\'ouvrir le dossier à tout le monde, non ? Honorine Vasquez »'] },
    ] },
  ],
  dossiers: [{ id: 'A', title: 'Contrôle des accès aux dossiers du théâtre', missions: [{ title: 'Calcul des droits, correction et organisation', docs: ['matrice', 'calcul', 'releve', 'projet'], intro: 'Tu calcules les accès réels, tu les compares à la matrice, puis tu réponds à la demande du festival.', qs: [
    { id: 'A.1.1', comp: 'B3.3.c', q: 'Déterminer l\'accès réel, par le réseau, de trois personnes à trois dossiers.',
      champs: [['z', 'Zélie Kermor sur Ventes', 'Modification'], ['h', 'Honorine Vasquez sur Plannings', 'Lecture'], ['t', 'Tiago Oubina sur Technique', 'Aucun accès']].map(([id, label, ok]) => ({ id, label, type: 'choix', options: ['Aucun accès', 'Lecture', 'Modification'], ok: [ok], pts: 1 })),
      rep: [{ t: ['Cas', 'Calcul', 'Accès réel'], r: [['Zélie Kermor, Ventes', 'Billetterie donne modification, le partage aussi', 'Modification'], ['Honorine Vasquez, Plannings', 'Le dossier donne modification, mais le partage s\'arrête à lecture', 'Lecture'], ['Tiago Oubina, Technique', 'Régie autorise, mais Intermittents refuse, et le refus l\'emporte', 'Aucun accès']] }],
      err: ['Oublier le partage : Honorine Vasquez semble alors pouvoir modifier les plannings.', 'Additionner un refus et une autorisation : le refus gagne toujours.'], voir: ['btsdroits', 'btssrvwin'] },
    { id: 'A.1.2', comp: 'B3.3.c', lignes: 8, q: 'Présenter les quatre écarts entre l\'accès réel et l\'accès nécessaire, avec la correction de chacun.',
      grille: [[1, 'Paie : « Tout le personnel » peut lire ; retirer cette autorisation du dossier et réserver le partage à l\'administration.'], [1, 'Zélie Kermor : ancien groupe Billetterie conservé, donc accès aux ventes ; la retirer du groupe.'], [1, 'Plannings : le partage empêche l\'administration de modifier ; passer son droit de partage à modification.'], [1, 'Tiago Oubina : le refus l\'empêche de travailler ; retirer le refus, et poser une date de fin sur son compte.']],
      rep: [{ t: ['Écart', 'Correction'], r: [['**Paie** lisible par tout le personnel : c\'est la cause de l\'incident', 'Supprimer « Tout le personnel » des permissions, et limiter le partage au groupe Administration'], ['**Zélie Kermor** modifie encore les ventes, quatre mois après son changement de poste', 'La retirer du groupe Billetterie'], ['**Plannings** : l\'administration ne peut pas les modifier', 'Donner modification au groupe Administration dans le partage. Les permissions du dossier limitent déjà les autres à la lecture'], ['**Tiago Oubina** ne peut pas ouvrir Technique, alors qu\'il y travaille', 'Supprimer le refus : sans autorisation, un groupe n\'a déjà aucun accès. Son compte expire le 31 décembre']] }],
      err: ['Ajouter un refus à la régie sur Paie : retirer l\'autorisation en trop suffit, et un refus crée des surprises comme celle de Technique.', 'Donner un droit directement au compte de Tiago Oubina : l\'exception sera oubliée.'], voir: ['btsdroits', 'btssrvwin'] },
    { id: 'A.1.3', comp: 'B3.3.c', lignes: 5, q: 'Répondre à la demande du festival par une organisation qui respecte le moindre privilège.',
      grille: [[1, 'Deux groupes dédiés : cinq personnes en modification, deux bénévoles en lecture ; aucun accès pour les autres.'], [1, 'Une fin est prévue : retrait des groupes ou expiration le 20 décembre, et un responsable valide la liste.']],
      rep: ['« Ouvrir à tout le monde recréerait le problème de la paie. Je propose deux groupes : **Festival modification**, avec vos cinq collègues, et **Festival lecture**, avec les deux bénévoles. Chacun garde ses autres droits. Vous validez la liste des noms. Le 20 décembre, les deux groupes sont vidés, et le dossier passe en archive. »'],
      err: ['Ajouter les bénévoles au groupe Régie : ils pourraient modifier tout le dossier Technique.', 'Oublier la date de fin : un accès temporaire non retiré devient permanent.'], voir: ['btsdroits'] },
    { id: 'A.1.4', comp: 'B3.3.d', lignes: 7, q: 'Rédiger une procédure de trois contrôles qui garantira que les droits restent conformes à la matrice.',
      grille: [[1, 'À chaque arrivée, départ ou changement de poste : signalement, retrait des anciens droits, délai et responsable.'], [1, 'Revue périodique, au moins annuelle, des membres des groupes par chaque responsable de service.'], [1, 'Vérification technique : test avec un compte par service, recherche de « Tout le personnel » et des droits donnés directement à une personne.']],
      rep: [{ ol: ['**À chaque mouvement** : l\'administration prévient Filigrane avant la date. Les anciens groupes sont retirés le jour même, puis les nouveaux ajoutés.', '**Deux fois par an**, en septembre et en janvier : chaque responsable reçoit la liste des membres de ses groupes, la corrige et la signe. La CNIL demande une revue au moins annuelle. Les intermittents changent souvent, d\'où ce rythme.', '**Chaque trimestre** : un compte d\'essai par service tente d\'ouvrir les quatre dossiers. Le résultat est comparé à la matrice, et tout écart devient une demande à traiter.'] }],
      err: ['Écrire « vérifier régulièrement les droits » : qui, quand, comment ?', 'Confier la revue au seul prestataire : il ignore qui a changé de mission.'], voir: ['btsdroits', 'btsdurcir'] },
  ] }] }],
};
})(typeof window !== 'undefined' ? window : globalThis);

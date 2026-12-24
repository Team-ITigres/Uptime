/* Uptime — module E7, cas court « registre des traitements ». Organisation, personnes et adresses inventées. */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e7 = B.e7 || {};
B.e7['cas-registre'] = {
  id: 'cas-registre', org: 'Auto-école Le Bon Cap', title: 'Registre des traitements', minutes: 35,
  contexte: [
    'L\'auto-école Le Bon Cap forme 260 élèves par an dans deux agences. Elle emploie neuf personnes. Son directeur, Yanis Roca, n\'a jamais tenu de registre des traitements.',
    'Il a fait appel à **Clairmont Conseil**, l\'ESN où tu travailles, pour recenser ses traitements et répondre à une demande reçue ce mois-ci.',
  ],
  lexique: [['Finalité', 'But précis pour lequel on utilise des données'], ['Base juridique', 'Raison, prévue par le RGPD, qui autorise le traitement'], ['Responsable du traitement', 'Organisme qui décide pourquoi et comment les données sont utilisées']],
  docs: [
    { id: 'entretien', title: 'Entretien avec le directeur', body: [
      { loi: ['« Pour chaque élève, on garde une fiche : nom, adresse, date de naissance, copie de la pièce d\'identité, heures de conduite, notes des moniteurs. C\'est pour organiser les leçons et le présenter à l\'examen. Les moniteurs et le secrétariat la voient. Elle est aussi chez **Volant Logiciel**, qui héberge l\'application.', 'Pour les salaires, j\'envoie chaque mois les heures, l\'adresse et le numéro de sécurité sociale des salariés à mon cabinet comptable.', 'Et j\'ai mis une caméra dans la salle de code, pour les vols de tablettes. Elle filme les élèves assis et le bureau de la secrétaire, toute la journée. J\'ai de la place sur le disque, alors je garde six mois. Je regarde de temps en temps sur mon téléphone. Il n\'y a pas de panneau. »'] },
    ] },
    { id: 'textes', title: 'Extraits du RGPD', src: ['Règlement (UE) 2016/679, EUR-Lex', 'https://eur-lex.europa.eu/legal-content/FR/TXT/?uri=CELEX:32016R0679'], body: [
      { h: 'Article 6, paragraphe 1 (résumé)' },
      'Un traitement est licite s\'il repose sur au moins une base : le consentement ; l\'exécution d\'un contrat avec la personne ; une obligation légale ; la sauvegarde des intérêts vitaux ; une mission d\'intérêt public ; l\'intérêt légitime de l\'organisme.',
      { h: 'Article 12, paragraphe 3 (résumé)' },
      'Le responsable répond à une demande de la personne dans les meilleurs délais, et au plus tard un mois après l\'avoir reçue. Ce délai peut être prolongé de deux mois si la demande est complexe, à condition d\'en informer la personne pendant le premier mois.',
      { h: 'Article 15, paragraphe 1 (résumé)' },
      'La personne a le droit de savoir si ses données sont traitées, d\'y accéder et de connaître notamment les finalités, les catégories de données, les destinataires et la durée de conservation.',
    ] },
    { id: 'camera', title: 'Vidéosurveillance au travail : ce que dit la CNIL', src: ['CNIL, la vidéosurveillance – vidéoprotection au travail', 'https://www.cnil.fr/fr/la-videosurveillance-videoprotection-au-travail'], body: [
      { ul: ['Les caméras peuvent filmer les entrées et sorties, les voies de circulation et les zones où des biens de valeur sont entreposés.', 'Elles ne doivent pas filmer les employés sur leur poste de travail, sauf circonstances particulières.', 'La conservation n\'excède pas un mois, en principe. Elle ne se règle pas sur la capacité du disque.', 'Les personnes filmées sont informées par des panneaux visibles.', 'Seules les personnes habilitées regardent les images, et l\'accès à distance est sécurisé.', 'Si le lieu filmé est ouvert au public, le préfet du département doit autoriser le dispositif.'] },
    ] },
    { id: 'demande', title: 'Courriel d\'un ancien élève', body: [
      { loi: ['Reçu le lundi 3 mai 2027 à 09:15', 'Bonjour, j\'ai passé mon permis chez vous en 2025. Je souhaite recevoir une copie de toutes les données que vous avez sur moi. Merci. Lucas Ferrero'] },
      'L\'adresse d\'envoi est celle qui figure dans la fiche de l\'élève. Les notes des moniteurs contiennent aussi le nom d\'un autre élève, avec qui il partageait ses leçons.',
    ] },
  ],
  dossiers: [{ id: 'A', title: 'Mise en conformité de l\'auto-école', missions: [{ title: 'Recensement et réponse à une demande', docs: ['entretien', 'textes', 'camera', 'demande'], intro: 'Tu prépares les premières fiches du registre et les réponses attendues par le directeur.', qs: [
    { id: 'A.1.1', comp: 'B3.1.a', lignes: 6, q: 'Recenser les trois traitements évoqués par le directeur, en indiquant pour chacun la finalité et les personnes concernées.',
      grille: [[1, 'Suivi des élèves : organiser les leçons, présenter à l\'examen ; élèves.'], [1, 'Paie : calculer et verser les salaires ; salariés.'], [1, 'Vidéosurveillance : prévenir les vols ; élèves, salariés et visiteurs.']],
      rep: [{ t: ['Traitement', 'Finalité', 'Personnes'], r: [['Suivi des élèves', 'Organiser la formation et présenter à l\'examen', 'Élèves'], ['Paie', 'Calculer et verser les salaires', 'Salariés'], ['Vidéosurveillance', 'Prévenir le vol de matériel', 'Élèves, salariés, visiteurs']] }],
      err: ['Compter un traitement par logiciel ou par fichier : on compte une fiche par finalité.', 'Oublier la secrétaire parmi les personnes filmées.'], voir: ['btsrgpd'] },
    { id: 'A.1.2', comp: 'B3.1.a', q: 'Compléter la fiche du suivi des élèves en précisant la base juridique principale, le rôle de Volant Logiciel et celui de l\'auto-école.',
      champs: [{ id: 'b', label: 'Base juridique de la formation', type: 'choix', options: ['Consentement', 'Exécution d\'un contrat', 'Intérêts vitaux', 'Mission d\'intérêt public'], ok: ['Exécution d\'un contrat'], pts: 1 }, { id: 'v', label: 'Volant Logiciel', type: 'choix', options: ['Responsable du traitement', 'Sous-traitant', 'Personne concernée'], ok: ['Sous-traitant'], pts: 1 }, { id: 'a', label: 'Auto-école Le Bon Cap', type: 'choix', options: ['Responsable du traitement', 'Sous-traitant', 'Personne concernée'], ok: ['Responsable du traitement'], pts: 1 }],
      rep: ['L\'élève achète une formation : la base est **l\'exécution d\'un contrat**. Volant Logiciel héberge les données pour le compte de l\'auto-école : c\'est un **sous-traitant**. L\'auto-école décide du but et des moyens : elle est **responsable du traitement**.'],
      err: ['Choisir le consentement par habitude : sans ces données, la formation demandée est impossible.', 'Croire que l\'hébergeur devient responsable parce qu\'il détient les fichiers.'], voir: ['btsrgpd'] },
    { id: 'A.1.3', comp: 'B3.1.c', lignes: 6, q: 'Proposer trois corrections pour rendre la vidéosurveillance conforme aux règles rappelées par la CNIL.',
      grille: [[1, 'Déplacer la caméra : viser l\'armoire à tablettes ou l\'entrée, pas le bureau ni les élèves assis.'], [1, 'Réduire la durée : quelques jours, un mois au plus.'], [1, 'Informer par un panneau, ou encadrer l\'accès aux images et les formalités.']],
      rep: [{ ul: ['**Orienter** la caméra vers l\'armoire des tablettes ou l\'entrée. Filmer la secrétaire toute la journée est une surveillance permanente.', '**Effacer** automatiquement après quelques jours, un mois au maximum.', '**Informer** par un panneau à l\'entrée, et limiter les images aux personnes habilitées, avec un accès protégé.'] }, 'Si la salle est ouverte au public, il faut aussi vérifier l\'autorisation du préfet. Autre solution, plus simple : une armoire fermée à clé.'],
      err: ['Demander l\'accord écrit de la secrétaire et laisser la caméra en place : le problème reste entier.', 'Justifier les six mois par la place disponible.'], voir: ['btsrgpd'] },
    { id: 'A.1.4', comp: 'B3.1.c', lignes: 4, q: 'Déterminer la date limite de réponse à l\'ancien élève et préciser deux précautions à prendre avant l\'envoi.',
      champs: [{ id: 'd', label: 'Date limite', type: 'date', ok: ['03/06/2027'], pts: 1, ex: 'jj/mm/aaaa' }],
      grille: [[1, 'Masquer les informations sur l\'autre élève.'], [1, 'S\'assurer de l\'identité de façon proportionnée, ou envoyer la copie par un moyen protégé.']],
      rep: ['Un mois après la réception : **3 juin 2027**.', { ul: ['**Masquer le nom de l\'autre élève** : le droit de Lucas Ferrero porte sur ses propres données.', '**Vérifier l\'identité sans excès** : l\'adresse d\'envoi est celle du dossier, un appel suffit en cas de doute. Transmettre la copie par un moyen protégé.'] }],
      err: ['Refuser parce que la formation est terminée : le droit existe tant que des données sont conservées.', 'Exiger une copie de la pièce d\'identité sans raison : ce serait une nouvelle collecte.', 'Compter 72 heures : ce délai concerne les violations de données.'], voir: ['btsrgpd'] },
  ] }] }],
};
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime — module E7, cas court « réponse à une violation de données ». Organisation, personnes et adresses inventées. */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e7 = B.e7 || {};
B.e7['cas-violation'] = {
  id: 'cas-violation', org: 'Agence Clairlogis', title: 'Réponse à une violation de données', minutes: 35,
  contexte: [
    'L\'agence immobilière Clairlogis gère 900 locations. Pour chaque candidat, elle demande un dossier : pièce d\'identité, bulletins de salaire, avis d\'imposition.',
    'Son informatique est confiée à **Pixelane Services**, ton employeur. Le vendredi 4 juin 2027, sa directrice, Agathe Morel, t\'appelle : un candidat a trouvé les dossiers d\'autres personnes sur internet.',
  ],
  lexique: [['Violation de données', 'Incident qui touche la confidentialité, l\'intégrité ou la disponibilité de données personnelles'], ['Registre des violations', 'Document interne où l\'organisme note chaque violation, notifiée ou non']],
  docs: [
    { id: 'faits', title: 'Faits établis', body: [
      { t: ['Date et heure', 'Fait'], r: [['Lundi 31 mai, 17:40', 'Une salariée crée un lien de partage pour un propriétaire. Elle partage tout le dossier « Candidats 2027 » au lieu d\'un seul fichier. Le lien ne demande aucun mot de passe.'], ['Mardi 1er juin, 09:00', 'Le propriétaire recopie le lien dans une annonce publique.'], ['Vendredi 4 juin, 11:20', 'Un candidat prévient l\'agence. La directrice ouvre le lien et constate que les dossiers sont lisibles par tous.'], ['Vendredi 4 juin, 11:35', 'Tu désactives le lien.'], ['Vendredi 4 juin, 15:00', 'Le journal montre 57 téléchargements, depuis 23 adresses différentes.']] },
      'Le dossier contient les pièces de **212 candidats** : identité, adresse, téléphone, courriel, salaires, avis d\'imposition, IBAN pour 140 d\'entre eux. Rien n\'est chiffré.',
    ] },
    { id: 'regles', title: 'Que faire selon le risque ?', src: ['CNIL, violations de données personnelles : les règles à suivre', 'https://www.cnil.fr/fr/violations-de-donnees-personnelles-les-regles-suivre'], body: [
      { t: ['', 'Aucun risque', 'Risque', 'Risque élevé'], cap: 'D\'après la CNIL et les articles 33 et 34 du RGPD', r: [['Noter dans le registre interne', 'Oui', 'Oui', 'Oui'], ['Notifier la CNIL, 72 heures au plus tard après en avoir pris connaissance', 'Non', 'Oui', 'Oui'], ['Informer les personnes, dans les meilleurs délais', 'Non', 'Non', 'Oui']] },
      'L\'information donnée aux personnes est écrite « en des termes clairs et simples ». Elle indique au moins la nature de la violation, un contact, les conséquences probables et les mesures prises ou proposées (article 34, paragraphe 2).',
      'Le registre consigne les faits, leurs effets et les mesures prises pour y remédier (article 33, paragraphe 5).',
    ] },
    { id: 'partage', title: 'Réglages de l\'outil de partage', body: [
      { t: ['Réglage', 'Valeur actuelle', 'Autres valeurs possibles'], r: [['Qui peut ouvrir un lien', 'Toute personne qui a le lien', 'Personnes désignées, après connexion'], ['Durée de vie d\'un lien', 'Illimitée', 'De 1 à 90 jours'], ['Partage d\'un dossier entier vers l\'extérieur', 'Autorisé à tous', 'Réservé à certains, ou interdit'], ['Alerte sur des téléchargements nombreux', 'Désactivée', 'Activée']] },
      'L\'agence n\'a jamais expliqué à ses salariés comment partager un document. Les dossiers des candidats non retenus depuis janvier sont toujours présents.',
    ] },
  ],
  dossiers: [{ id: 'A', title: 'Réaction à une fuite de dossiers', missions: [{ title: 'Évaluation, information et correction', docs: ['faits', 'regles', 'partage'], intro: 'Tu aides la directrice à respecter ses obligations, puis à éviter une nouvelle fuite.', qs: [
    { id: 'A.1.1', comp: 'B3.4.e', q: 'Déterminer la date et l\'heure limites de notification à la CNIL.',
      champs: [{ id: 'd', label: 'Date', type: 'date', ok: ['07/06/2027'], pts: 1, ex: 'jj/mm/aaaa' }, { id: 'h', label: 'Heure', type: 'heure', ok: ['11:20'], pts: 1, ex: 'hh:mm' }],
      rep: ['L\'agence prend connaissance de la violation le vendredi 4 juin à 11:20. La limite est le **lundi 7 juin 2027 à 11:20**. Le week-end compte : il faut préparer la notification dès vendredi.'],
      err: ['Partir du 31 mai, jour de l\'erreur : l\'agence ne le savait pas encore.', 'Repousser à mercredi en sautant le week-end.'], voir: ['btsrisque', 'btsrgpd'] },
    { id: 'A.1.2', comp: 'B3.4.b', lignes: 5, q: 'Évaluer le niveau de risque pour les candidats et en déduire les démarches obligatoires.',
      grille: [[1, 'Le risque est élevé, avec une justification par les données : identité, revenus, IBAN, non chiffrés.'], [1, 'Les téléchargements sont pris en compte : 57, depuis 23 adresses ; les fichiers sont dans la nature.'], [1, 'Les trois démarches sont citées : registre, CNIL, information des candidats.']],
      rep: ['**Risque élevé.** Une pièce d\'identité avec un avis d\'imposition et un IBAN suffit pour demander un crédit au nom d\'un candidat. Rien n\'est chiffré, et 57 téléchargements ont eu lieu.', 'L\'agence doit donc noter la violation dans son registre, notifier la CNIL **et** informer les 212 candidats.'],
      err: ['Baisser le risque parce que le lien est désactivé : les copies téléchargées existent toujours.', 'N\'informer que les 140 personnes dont l\'IBAN figure au dossier : les pièces d\'identité des autres ont aussi fui.'], voir: ['btsrgpd', 'btsrisque'] },
    { id: 'A.1.3', comp: 'B3.1.d', lignes: 9, q: 'Rédiger le message que l\'agence enverra aux candidats concernés.',
      grille: [[1, 'Les faits sont clairs : quelles données, quand, et ce qui s\'est passé.'], [1, 'Les conséquences possibles sont dites simplement.'], [1, 'Des conseils utiles : surveiller son compte, se méfier des messages, réagir en cas d\'usurpation.'], [1, 'Les mesures prises et un contact sont indiqués, sans minimiser ni lien à cliquer.']],
      rep: [{ loi: ['Objet : vos documents ont été accessibles sur internet', 'Bonjour,', 'Du 31 mai au 4 juin 2027, une erreur de notre part a rendu votre dossier de location visible sur internet. Il contient votre pièce d\'identité, vos justificatifs de revenus et, si vous l\'aviez fourni, votre IBAN. Des téléchargements ont eu lieu.', 'Une personne malveillante pourrait se faire passer pour vous ou vous écrire en citant ces informations.', 'Nous vous conseillons de surveiller votre compte bancaire, de prévenir votre banque si votre IBAN figurait au dossier, et de ne jamais donner un code ou un mot de passe à quelqu\'un qui vous appelle. Si votre identité est utilisée, déposez plainte.', 'L\'accès a été coupé le 4 juin à 11 h 35 et la CNIL est informée. Pour toute question : Agathe Morel, au numéro habituel de l\'agence.', 'Nous vous présentons nos excuses.'] }],
      err: ['Écrire « un incident technique a pu affecter certaines données » : le lecteur ne sait pas quoi faire.', 'Désigner la salariée responsable de l\'erreur.', 'Ajouter un lien ou une pièce jointe : le message ressemblerait à une fraude.'], voir: ['btsrgpd', 'btsreponse'] },
    { id: 'A.1.4', comp: 'B3.1.c', lignes: 6, q: 'Proposer trois mesures, dont au moins une organisationnelle, pour éviter une nouvelle fuite.',
      grille: [[1, 'Un réglage de l\'outil : personnes désignées, durée limitée ou partage de dossier interdit.'], [1, 'Une mesure organisationnelle : consigne ou formation, espace séparé, contrôle avant envoi.'], [1, 'La réduction des données : effacer les dossiers des candidats non retenus, ou une alerte sur les téléchargements.']],
      rep: [{ ul: ['**Régler l\'outil** : liens réservés à des personnes désignées, valables sept jours, et partage d\'un dossier entier interdit vers l\'extérieur.', '**Former** : une démonstration de dix minutes et une consigne d\'une page. L\'erreur vient d\'un geste que personne n\'a expliqué.', '**Garder moins** : effacer les dossiers des candidats non retenus. Une donnée effacée ne fuit plus.'] }],
      err: ['Sanctionner la salariée : cela ne corrige ni le réglage ni la consigne.', 'Interdire tout partage : les salariés utiliseraient leurs outils personnels.'], voir: ['btsrgpd', 'btsusages'] },
  ] }] }],
};
})(typeof window !== 'undefined' ? window : globalThis);

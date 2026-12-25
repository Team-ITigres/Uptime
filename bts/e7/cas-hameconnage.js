/* Uptime — module E7, cas court « analyse d'un message et sensibilisation ». Organisation, personnes et adresses inventées.
   Source relevée le 24/12/2026 : Cybermalveillance.gouv.fr, fiche hameçonnage. */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e7 = B.e7 || {};
B.e7['cas-hameconnage'] = {
  id: 'cas-hameconnage', org: 'Laboratoire dentaire Ivorel', title: 'Un message presque parfait', minutes: 35,
  contexte: [
    'Le laboratoire Ivorel fabrique des couronnes et des prothèses dentaires. Ses 50 salariés échangent chaque jour des commandes avec 120 cabinets de dentistes. L\'informatique est confiée à **Sémaphore IT**, où tu travailles.',
    'Le mardi 9 novembre 2027, une prothésiste transfère à l\'assistance un message qui l\'intrigue. Il vient d\'un cabinet client, bien réel. Le directeur, Anselme Forgeot, veut savoir s\'il faut s\'inquiéter.',
  ],
  lexique: [['En-têtes', 'Lignes techniques d\'un courriel, cachées par défaut, qui montrent son parcours et les contrôles effectués'], ['QR code', 'Dessin carré que le téléphone lit pour ouvrir une adresse'], ['Usurpation', 'Fait de se faire passer pour quelqu\'un d\'autre']],
  docs: [
    { id: 'message', title: 'Message reçu et en-têtes', body: [
      { pre: 'De :     Cabinet Dr Salomé Quint <contact@cabinet-quint.example>\nÀ :      atelier@ivorel.example\nDate :   mardi 9 novembre 2027, 06:12\nObjet :  Document partagé avec vous\n\nBonjour,\nUn document protégé vous attend. Il sera supprimé ce soir à 18:00.\nPour des raisons de sécurité, scannez le code ci-dessous\nAVEC VOTRE TÉLÉPHONE, puis connectez-vous avec votre messagerie.\n\n[QR code]\n\nL\'équipe Partage sécurisé' },
      { h: 'Adresse contenue dans le QR code' },
      { pre: 'https://partage-ivorel.example/connexion' },
      { h: 'Extrait des en-têtes' },
      { pre: 'Authentication-Results: mx.ivorel.example;\n  spf=pass  smtp.mailfrom=cabinet-quint.example;\n  dkim=pass header.d=cabinet-quint.example;\n  dmarc=pass header.from=cabinet-quint.example' },
      { ul: ['Le vrai et seul domaine du laboratoire est `ivorel.example`. Ses documents sont partagés dans `documents.ivorel.example`.', 'D\'habitude, le cabinet Quint écrit pour une commande précise, avec le numéro du patient, et signe du prénom de l\'assistante.'] },
    ] },
    { id: 'controles', title: 'Ce que vérifient SPF, DKIM et DMARC', body: [
      { ul: ['**SPF** : le serveur qui envoie est-il autorisé par le domaine indiqué ?', '**DKIM** : le message porte-t-il la signature de ce domaine, et a-t-il été modifié en route ?', '**DMARC** : le domaine affiché à l\'écran est-il bien celui qui a passé un de ces contrôles ?'] },
      '`pass` signifie que le contrôle est réussi.',
      { h: 'Appel au cabinet Quint, 9 novembre, 09:40' },
      { loi: ['« Ah, vous aussi ? Dix clients nous ont appelés ce matin. On n\'a rien envoyé. Samedi, notre assistante a tapé son mot de passe sur une page qui ressemblait à celle de la messagerie. »'] },
    ] },
    { id: 'exercices', title: 'Résultats des exercices d\'hameçonnage du laboratoire', body: [
      'Deux faux messages ont été envoyés aux 50 salariés, prévenus du principe mais pas de la date. Entre les deux, chacun a suivi un atelier de trente minutes.',
      { t: ['Exercice', 'Messages envoyés', 'Ont cliqué', 'Ont donné leur mot de passe', 'Ont signalé'], r: [['Mars 2027', '50', '18', '9', '4'], ['Octobre 2027', '50', '7', '2', '26']] },
      'Les résultats sont présentés par service, jamais par personne.',
    ] },
    { id: 'fiche', title: 'Conseils aux victimes', src: ['Cybermalveillance.gouv.fr, l\'hameçonnage', 'https://www.cybermalveillance.gouv.fr/tous-nos-contenus/fiches-reflexes/hameconnage-phishing'], body: [
      { ul: ['Au moindre doute, contacter directement l\'organisme concerné.', 'Conserver les preuves, en particulier le message reçu.', 'En cas de mot de passe communiqué, le changer aussitôt, ainsi que sur tous les services où il sert aussi.', 'Signaler le message à Signal Spam, et l\'adresse du site à Phishing Initiative.'] },
      'Au laboratoire, l\'assistance répond au poste 500. Un bouton « Signaler » existe dans la messagerie. Une dizaine d\'autres salariés ont reçu le même message ce matin.',
    ] },
  ],
  dossiers: [{ id: 'A', title: 'Traitement d\'un hameçonnage', missions: [{ title: 'Analyse du message et information des salariés', docs: ['message', 'controles', 'exercices', 'fiche'], intro: 'Tu analyses le message, tu expliques un résultat surprenant, puis tu t\'adresses aux salariés.', qs: [
    { id: 'A.1.1', comp: 'B3.3.b', lignes: 5, q: 'Relever trois indices qui montrent que ce message est un hameçonnage.',
      grille: [[1, 'L\'adresse du QR code, `partage-ivorel.example`, imite le laboratoire mais n\'est pas son domaine.'], [1, 'Le message détourne vers le téléphone, où l\'adresse se voit mal et où les protections du poste ne jouent pas, puis demande un mot de passe.'], [1, 'Un autre indice : urgence (18:00), envoi à 06:12, message vague, signature « Partage sécurisé » sans numéro de commande.']],
      rep: [{ ul: ['**L\'adresse** : `partage-ivorel.example` n\'appartient pas à `ivorel.example`. C\'est un autre nom, enregistré par n\'importe qui.', '**Le détour par le téléphone** : il évite le filtrage de l\'ordinateur et cache l\'adresse. Au bout, on demande le mot de passe de la messagerie.', '**Les habitudes** : pas de numéro de patient, pas de prénom, une signature inconnue et une limite le soir même.'] }],
      err: ['Citer l\'adresse de l\'expéditeur : c\'est la vraie adresse du cabinet, et c\'est tout le piège.', 'Citer la présence d\'un QR code seul : il n\'est suspect que par ce qu\'il demande.'], voir: ['btsusages'] },
    { id: 'A.1.2', comp: 'B3.3.b', lignes: 5, q: 'Expliquer pourquoi les trois contrôles sont réussis alors que le message est frauduleux.',
      grille: [[1, 'Les contrôles vérifient le domaine d\'envoi : le message vient vraiment de la messagerie du cabinet.'], [1, 'La boîte du cabinet est piratée : le fraudeur l\'utilise avec le mot de passe volé samedi ; aucun contrôle ne juge l\'intention ou le lien.']],
      rep: ['SPF, DKIM et DMARC répondent à une question : ce message vient-il bien de `cabinet-quint.example` ? Oui. Le fraudeur se sert de la **vraie boîte** du cabinet, avec le mot de passe donné samedi par l\'assistante.', 'Ces contrôles arrêtent celui qui imite une adresse. Ils ne disent rien de la personne qui tient le clavier, ni du lien.'],
      err: ['Conclure que le message est sûr puisque tout est à `pass`.', 'Conclure que SPF, DKIM et DMARC sont mal réglés : ils ont fait exactement leur travail.'], voir: ['btsidentite', 'btsusages'] },
    { id: 'A.1.3', comp: 'B3.3.d', lignes: 4, q: 'Calculer le taux de clic et le taux de signalement de l\'exercice d\'octobre, puis interpréter l\'évolution depuis mars.',
      champs: [{ id: 'c', label: 'Taux de clic, en %', type: 'num', ok: ['14'], pts: 1 }, { id: 's', label: 'Taux de signalement, en %', type: 'num', ok: ['52'], pts: 1 }],
      grille: [[1, 'Les clics baissent (36 % à 14 %) et les signalements montent (8 % à 52 %) ; il reste des clics, donc la sensibilisation ne suffit pas seule.']],
      rep: ['Clics : 7 ÷ 50 = **14 %**, contre 36 % en mars. Signalements : 26 ÷ 50 = **52 %**, contre 8 %.', 'L\'atelier semble utile, surtout pour le signalement : un seul message signalé permet de protéger tous les autres. Mais deux personnes ont encore donné leur mot de passe. Il faut un second facteur en complément. Prudence aussi : les deux faux messages n\'étaient peut-être pas aussi difficiles l\'un que l\'autre.'],
      err: ['Diviser par le nombre de clics : on compare au nombre de messages envoyés.', 'Demander la liste des sept personnes pour les sanctionner : plus personne ne signalera.'], voir: ['btsusages'] },
    { id: 'A.1.4', comp: 'B3.3.a', lignes: 9, q: 'Rédiger le message d\'alerte à envoyer aux 50 salariés ce matin.',
      grille: [[1, 'Le message permet de reconnaître le piège : expéditeur, objet, QR code, et le fait que l\'adresse du cabinet est vraie.'], [1, 'La conduite à tenir est simple : ne pas scanner, signaler par le bouton.'], [1, 'Le cas de la personne qui a donné son mot de passe est traité : le changer, appeler le 500, sans reproche.'], [1, 'Le ton est clair et court ; une règle utile pour la suite est donnée : vérifier par téléphone au numéro habituel.']],
      rep: [{ loi: ['Objet : alerte, faux document partagé du cabinet Quint', 'Bonjour à toutes et à tous,', 'Un message piégé circule ce matin. Il s\'intitule « Document partagé avec vous » et vient de la vraie adresse du cabinet Quint, dont la messagerie a été piratée.', '**Ne scannez pas le QR code.** Cliquez sur « Signaler » : le message sera retiré.', '**Vous l\'avez scanné et vous avez tapé votre mot de passe ?** Cela arrive, le piège est bien fait. Changez-le tout de suite, partout où il vous sert, et appelez le poste 500.', 'Le bon réflexe pour la suite : un message inhabituel, même d\'un client connu, se vérifie par téléphone, au numéro que vous utilisez d\'habitude.', 'Merci à la collègue qui a donné l\'alerte. L\'assistance, poste 500'] }],
      err: ['Écrire « méfiez-vous des expéditeurs inconnus » : celui-ci est connu.', 'Joindre le message ou le QR code d\'origine : quelqu\'un le scannera.', 'Nommer l\'assistante du cabinet.'], voir: ['btsusages', 'btssupport'] },
  ] }] }],
};
})(typeof window !== 'undefined' ? window : globalThis);

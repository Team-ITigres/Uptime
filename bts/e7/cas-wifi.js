/* Uptime — module E7, cas court « Wi-Fi invités et 802.1X ». Organisation, personnes et adresses inventées.
   Sources relevées le 24/12/2026 : ANSSI (Les essentiels, sécurisation des réseaux Wi-Fi), CNIL (accès internet public). */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e7 = B.e7 || {};
B.e7['cas-wifi'] = {
  id: 'cas-wifi', org: 'Espace de travail La Verrière', title: 'Wi-Fi des salariés et des visiteurs', minutes: 35,
  contexte: [
    'La Verrière loue des bureaux partagés à la journée. Neuf salariés y travaillent, et 150 personnes y passent chaque semaine. Le réseau est confié à **Opaline Réseaux**, ton employeur.',
    'La gérante, Capucine Lorrain, a reçu une plainte : un client a trouvé les contrats des autres dans un dossier partagé, visible depuis le Wi-Fi. Elle veut un nouveau Wi-Fi, simple pour les visiteurs et fermé pour le reste.',
  ],
  lexique: [['SSID', 'Nom d\'un réseau Wi-Fi, tel qu\'il s\'affiche sur un téléphone'], ['802.1X', 'Contrôle d\'accès au réseau : l\'appareil ou la personne prouve son identité avant d\'entrer'], ['RADIUS', 'Serveur qui vérifie cette identité et répond oui ou non à la borne Wi-Fi'], ['Certificat', 'Pièce d\'identité numérique, installée sur un appareil et valable jusqu\'à une date']],
  docs: [
    { id: 'etat', title: 'Wi-Fi actuel et besoins', body: [
      { t: ['Réglage actuel', 'Valeur'], r: [['Nom du réseau', '`LaVerriere`, unique pour tous'], ['Protection', 'WPA2, un mot de passe commun'], ['Mot de passe', 'Inchangé depuis 2023, affiché à l\'accueil'], ['Connexion par bouton (WPS)', 'Activée'], ['Réseau obtenu', '192.168.10.0/24, avec le serveur de fichiers et l\'imprimante'], ['Journal des connexions', 'Désactivé']] },
      { h: 'Qui se connecte ?' },
      { ul: ['Les **neuf salariés**, avec des ordinateurs portables fournis et gérés par l\'entreprise.', 'Les **visiteurs**, avec leurs propres appareils. Ils ont besoin d\'internet, de rien d\'autre.', '**Six capteurs** de qualité de l\'air. Ils acceptent WPA2-Enterprise mais pas WPA3, et parlent à un seul serveur.'] },
    ] },
    { id: 'anssi', title: 'Recommandations de l\'ANSSI', src: ['ANSSI, Les essentiels : sécurisation des réseaux Wi-Fi', 'https://messervices.cyber.gouv.fr/guides/essentiels-wifi'], body: [
      { loi: ['Désactiver systématiquement la fonction Wi-Fi Protected Setup (WPS) des points d\'accès.', '[…] en mode WPA3-Enterprise, utiliser uniquement les suites EAP […] supportant l\'authentification par certificats.', 'Cloisonner chaque Wi-Fi dans un VLAN distinct les uns des autres ainsi que des réseaux filaires.', 'Dans le cas d\'un réseau Wi-Fi invité, celui-ci est dédié et cloisonné des autres réseaux.'] },
      'Le guide propose un réseau à part, en WPA2-Enterprise, pour les objets connectés qui ne supportent pas WPA3. Les modes « Enterprise » s\'appuient sur 802.1X et un serveur RADIUS. Le mode WPA3-Personal repose sur un mot de passe commun.',
    ] },
    { id: 'radius', title: 'Journal du serveur RADIUS, premier jour du nouveau Wi-Fi', body: [
      { log: ['15/11/2027 08:31:07  accepté  PC-ACCUEIL   certificat valable jusqu\'au 02/11/2028', '15/11/2027 08:44:19  refusé   PC-COMPTA    certificat expiré le 14/11/2027', '15/11/2027 08:45:02  refusé   PC-COMPTA    certificat expiré le 14/11/2027', '15/11/2027 09:10:36  accepté  PC-GERANCE   certificat valable jusqu\'au 02/11/2028', '15/11/2027 11:52:48  refusé   (inconnu)    aucun certificat, appareil de type téléphone'] },
      'Ce serveur ne contrôle que le réseau des salariés. Il accepte les seuls appareils qui présentent un certificat de l\'entreprise en cours de validité.',
    ] },
    { id: 'cnil', title: 'Projet de page d\'accueil et règles de la CNIL', src: ['CNIL, fournir un accès internet public : quelles sont vos obligations ?', 'https://www.cnil.fr/fr/fournir-un-acces-internet-public-quelles-obligations'], body: [
      'Projet : pour se connecter, le visiteur remplirait nom, prénom, date de naissance, adresse et téléphone. « Obligatoire, c\'est la loi », dit le texte. Tout serait gardé dix ans.',
      { loi: ['L\'organisme qui offre un accès internet au public […] n\'est, en principe, pas obligé de relever et de conserver l\'identité de ses clients pour fournir une connexion […]. Il doit uniquement conserver les données techniques de connexion.', 'Les données techniques permettant d\'identifier la source de la connexion ou relatives aux appareils utilisés […] doivent être conservées pendant un délai de 1 an.'] },
      'Si l\'organisme choisit quand même d\'identifier ses clients, il doit pouvoir le justifier. L\'identité est alors conservée cinq ans. Le contenu des pages consultées n\'est jamais concerné.',
    ] },
  ],
  dossiers: [{ id: 'A', title: 'Nouveau Wi-Fi de La Verrière', missions: [{ title: 'Diagnostic, conception et contrôle', docs: ['etat', 'anssi', 'radius', 'cnil'], intro: 'Tu pars de l\'existant, tu proposes trois réseaux, puis tu vérifies le premier jour de service.', qs: [
    { id: 'A.1.1', comp: 'B3.5.a', lignes: 6, q: 'Expliquer trois faiblesses du Wi-Fi actuel, dont celle qui a permis au client de voir les contrats.',
      grille: [[1, 'Un seul réseau pour tous : le visiteur est dans le même réseau que le serveur de fichiers, cause de la plainte.'], [1, 'Mot de passe commun, affiché et inchangé depuis 2023 : aucun ancien client n\'a perdu l\'accès, et on ne sait pas qui se connecte.'], [1, 'Une troisième faiblesse : WPS activé, ou journal désactivé.']],
      rep: [{ ul: ['**Un seul réseau.** Le visiteur reçoit une adresse dans 192.168.10.0/24, comme le serveur de fichiers. Rien ne les sépare : c\'est la cause de la plainte.', '**Un mot de passe commun depuis 2023.** Tous les anciens clients le connaissent. Il ne distingue personne.', '**WPS activé**, que l\'ANSSI demande de désactiver. Et sans journal, impossible de savoir qui s\'est connecté.'] }],
      err: ['Proposer de cacher le nom du réseau : l\'ANSSI le déconseille, car les appareils diffusent alors eux-mêmes ce nom.', 'S\'arrêter au mot de passe : même parfait, il laisserait les visiteurs à côté des contrats.'], voir: ['btswifi', 'btsvlan'] },
    { id: 'A.1.2', comp: 'B3.5.b', q: 'Associer à chaque population la solution de connexion qui lui convient.',
      champs: [['s', 'Ordinateurs des neuf salariés', 'WPA3-Enterprise avec certificat'], ['v', 'Appareils des visiteurs', 'Réseau invité isolé, internet seulement'], ['c', 'Capteurs de qualité de l\'air', 'WPA2-Enterprise, réseau dédié']].map(([id, label, ok]) => ({ id, label, type: 'choix', options: ['WPA3-Enterprise avec certificat', 'WPA2-Enterprise, réseau dédié', 'Réseau invité isolé, internet seulement', 'Même réseau que le serveur de fichiers'], ok: [ok], pts: 1 })),
      rep: [{ t: ['Population', 'Solution', 'Raison'], r: [['Salariés', 'WPA3-Enterprise, certificat', 'Appareils gérés : le certificat s\'installe sans effort, et se révoque si un ordinateur est volé'], ['Visiteurs', 'Réseau invité isolé', 'Appareils inconnus : internet, et rien d\'autre. Les visiteurs ne doivent pas non plus se voir entre eux'], ['Capteurs', 'WPA2-Enterprise, réseau dédié', 'Pas de WPA3, donc un réseau à part, limité à leur serveur']] }],
      err: ['Installer un certificat sur les appareils des visiteurs : ils ne sont pas gérés par l\'entreprise et changent chaque jour.', 'Mettre les capteurs avec les salariés et baisser la protection de tous : l\'ANSSI déconseille ces modes mixtes.'], voir: ['btswifi'] },
    { id: 'A.1.3', comp: 'B3.5.e', lignes: 3, q: 'Relever dans le journal l\'ordinateur légitime qui est refusé et le numéro de la ligne qui montre un appareil étranger, puis proposer l\'action à mener pour le premier.',
      champs: [{ id: 'pc', label: 'Ordinateur légitime refusé', type: 'txt', ok: ['PC-COMPTA', 'PC COMPTA'], pts: 1 }, { id: 'l', label: 'Ligne de l\'appareil étranger', type: 'num', ok: ['5'], pts: 1 }],
      grille: [[1, 'Renouveler le certificat, expiré la veille, et prévoir un renouvellement automatique ou une alerte avant l\'échéance.']],
      rep: ['**`PC-COMPTA`** : son certificat a expiré le 14 novembre, la veille. Il faut le renouveler par le réseau filaire, puis activer le renouvellement automatique et une alerte trente jours avant l\'échéance.', '**Ligne 5** : un téléphone sans certificat est refusé. Le contrôle fait son travail. Son propriétaire peut utiliser le réseau des visiteurs.'],
      err: ['Désactiver la vérification de la date pour dépanner la comptable : un certificat ancien ou volé passerait aussi.', 'Voir une attaque dans les lignes 2 et 3 : le même poste essaie deux fois, avec un certificat périmé.'], voir: ['btswifi', 'btsdepan'] },
    { id: 'A.1.4', comp: 'B3.4.c', lignes: 6, q: 'Corriger le projet de page d\'accueil des visiteurs en s\'appuyant sur les règles rappelées par la CNIL.',
      grille: [[1, 'Le formulaire d\'identité est supprimé : la loi ne l\'impose pas, contrairement à ce que dit le texte.'], [1, 'Les données techniques de connexion sont conservées un an, puis effacées.'], [1, 'Le visiteur est informé clairement : données gardées, durée, contact pour ses droits ; le contenu des pages n\'est pas enregistré.']],
      rep: [{ ul: ['**Supprimer le formulaire.** Aucune loi n\'oblige La Verrière à relever l\'identité. Le mot « obligatoire » est faux.', '**Garder les données techniques un an** : adresse attribuée, appareil, date et heure. Puis les effacer. Les dix ans n\'ont aucun fondement.', '**Informer** : « Pour respecter la loi, nous conservons pendant un an les données techniques de votre connexion : appareil, date, heure. Nous n\'enregistrons pas les pages que vous consultez. Pour exercer vos droits, adressez-vous à l\'accueil. »'] }],
      err: ['Tout effacer chaque soir : les données techniques doivent être conservées.', 'Enregistrer aussi les sites visités : la CNIL les exclut.'], voir: ['btsrgpd', 'btswifi'] },
  ] }] }],
};
})(typeof window !== 'undefined' ? window : globalThis);

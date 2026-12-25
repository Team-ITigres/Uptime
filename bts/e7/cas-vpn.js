/* Uptime — module E7, cas court « accès distants et liaison entre deux sites ». Organisation, personnes et adresses inventées.
   Texte officiel cité : guide de l'ANSSI sur le nomadisme numérique, relevé le 24/12/2026. */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e7 = B.e7 || {};
B.e7['cas-vpn'] = {
  id: 'cas-vpn', org: 'Bureau d\'études Calvente', title: 'Télétravail et liaison entre deux sites', minutes: 35,
  contexte: [
    'Calvente dessine des charpentes. Ses 46 salariés travaillent au siège d\'Angers, dans une agence ouverte ce mois-ci à Vannes, ou chez eux deux jours par semaine.',
    'Tu travailles chez **Ponant Infogérance**, qui gère le réseau. Le directeur technique, Hervé Quillien, te signale trois problèmes : l\'agence n\'atteint pas les serveurs, une salariée ne peut pas imprimer à Vannes, et son téléphone a sonné sans arrêt mardi matin.',
  ],
  lexique: [['VPN', 'Tunnel chiffré qui relie, à travers internet, un ordinateur ou un site au réseau de l\'entreprise'], ['Second facteur', 'Preuve demandée en plus du mot de passe, ici une demande à valider sur le téléphone'], ['Groupe Diffie-Hellman', 'Réglage qui sert aux deux extrémités du tunnel à fabriquer une clé commune. Il doit être le même des deux côtés']],
  docs: [
    { id: 'plan', title: 'Plan des réseaux et problème d\'impression', body: [
      { svg: { w: 680, h: 250, zones: [{ x: 15, y: 20, w: 235, h: 215, t: 'Siège 10.30.0.0/16' }, { x: 445, y: 20, w: 220, h: 95, t: 'Agence de Vannes' }, { x: 445, y: 140, w: 220, h: 95, t: 'Domicile d\'Elsa Marsan' }], nodes: [{ id: 's', x: 95, y: 95, t: 'Serveurs', s: '10.30.10.0/24', w: 130 }, { id: 'p', x: 95, y: 185, t: 'Postes', s: '10.30.20.0/24', w: 130 }, { id: 'f', x: 205, y: 140, t: 'Pare-feu', k: 'fw', w: 80 }, { id: 'n', x: 345, y: 140, t: 'Internet', w: 90 }, { id: 'a', x: 555, y: 80, t: 'Agence', s: '192.168.1.0/24', w: 140 }, { id: 'e', x: 555, y: 200, t: 'Box et ordinateur', s: '192.168.1.0/24', w: 150 }], links: [['s', 'f'], ['p', 'f'], ['f', 'n'], ['n', 'a'], ['n', 'e']] }, alt: 'Le pare-feu du siège est relié par internet à l\'agence de Vannes et aux télétravailleurs. L\'agence et la box d\'Elsa Marsan utilisent la même plage d\'adresses, 192.168.1.0/24.' },
      'Les télétravailleurs reçoivent une adresse dans `10.30.90.0/24` une fois connectés au VPN. Depuis chez elle, Elsa Marsan atteint les serveurs du siège, mais pas l\'imprimante de l\'agence, `192.168.1.50`. Son ordinateur cherche l\'imprimante dans son salon.',
      'Beaucoup de box internet utilisent `192.168.0.0/24` ou `192.168.1.0/24`.',
    ] },
    { id: 'tunnel', title: 'Réglages du tunnel entre le siège et l\'agence', body: [
      { t: ['N°', 'Réglage', 'Siège', 'Agence'], r: [['1', 'Protocole', 'IKEv2', 'IKEv2'], ['2', 'Chiffrement', 'AES-256-GCM', 'AES-256-GCM'], ['3', 'Secret partagé', 'Identique, vérifié', 'Identique, vérifié'], ['4', 'Groupe Diffie-Hellman', '19', '14'], ['5', 'Durée avant renouvellement de la clé', '8 h', '4 h'], ['6', 'Réseau du siège à joindre', '10.30.0.0/16', '10.30.0.0/24'], ['7', 'Réseau de l\'agence', '192.168.1.0/24', '192.168.1.0/24']] },
      'Journal de l\'agence : « aucune proposition commune, négociation abandonnée ». D\'après la documentation des deux boîtiers, chacun renouvelle sa clé à son rythme : une durée différente ne bloque pas le tunnel.',
    ] },
    { id: 'direct', title: 'Demande des salariés et avis de l\'ANSSI', src: ['ANSSI, recommandations sur le nomadisme numérique', 'https://messervices.cyber.gouv.fr/guides/recommandations-sur-le-nomadisme-numerique'], body: [
      { loi: ['Message de l\'équipe : « Tout notre trafic passe par le siège, même les vidéos. Peut-on laisser internet en direct, et garder le VPN seulement pour les serveurs ? »'] },
      'Cette configuration s\'appelle le « split-tunneling ». Extrait du guide de l\'ANSSI :',
      { loi: ['Le split-tunneling doit être proscrit sur le poste nomade de l\'utilisateur. Une fois le tunnel monté entre le poste nomade et le SI de l\'entité, tous les flux doivent être acheminés uniquement vers le SI interne de l\'entité.'] },
      'Le guide explique qu\'un poste relié à la fois à internet et à l\'entreprise peut servir de rebond à un attaquant, et laisser sortir des données sans contrôle. SI : système d\'information.',
    ] },
    { id: 'journal', title: 'Journal du VPN, mardi 16 novembre 2027', body: [
      { log: ['08:02:15  e.marsan  192.0.2.77      mot de passe accepté  second facteur validé       connexion ouverte', '08:40:03  e.marsan  198.51.100.36   mot de passe accepté  second facteur sans réponse', '08:40:41  e.marsan  198.51.100.36   mot de passe accepté  second facteur refusé', '08:41:20  e.marsan  198.51.100.36   mot de passe accepté  second facteur sans réponse', '08:42:02  e.marsan  198.51.100.36   mot de passe accepté  second facteur refusé', '08:43:10  e.marsan  198.51.100.36   mot de passe accepté  second facteur validé       connexion ouverte', '08:44:30  e.marsan  198.51.100.36   serveur de plans : 412 fichiers ouverts en 8 minutes'] },
      'Elsa Marsan : « J\'étais déjà connectée. Mon téléphone n\'arrêtait pas de demander une validation. J\'ai refusé, puis j\'ai fini par accepter pour qu\'il se taise. »',
    ] },
  ],
  dossiers: [{ id: 'A', title: 'Accès distants de Calvente', missions: [{ title: 'Dépannage et contrôle des accès', docs: ['plan', 'tunnel', 'direct', 'journal'], intro: 'Tu traites les trois problèmes signalés, puis la demande des salariés.', qs: [
    { id: 'A.1.1', comp: 'B3.5.a', lignes: 3, q: 'Relever les numéros des deux réglages du tunnel à corriger, puis expliquer l\'effet de chacun.',
      champs: [{ id: 'n', label: 'Numéros des deux réglages', type: 'liste', ok: ['4, 6'], pts: 2, ex: 'ex. 1, 2' }], grille: [[1, 'Le groupe différent empêche l\'accord ; le masque /24 laisse les serveurs, en 10.30.10.x, hors du tunnel.']],
      rep: ['**Réglage 4** : 19 d\'un côté, 14 de l\'autre. Les deux boîtiers ne trouvent pas de proposition commune, le tunnel ne s\'établit pas. Il faut mettre 19 des deux côtés.', '**Réglage 6** : l\'agence n\'attend que `10.30.0.0/24`. Les serveurs sont en `10.30.10.0/24`, donc hors de cette plage. Il faut déclarer la même plage des deux côtés : `10.30.0.0/16`, ou mieux, seulement `10.30.10.0/24`.'],
      err: ['Citer le réglage 5 : il diffère, mais la documentation dit qu\'il ne bloque rien.', 'S\'arrêter au réglage 4 : le tunnel monterait, et les serveurs resteraient injoignables.'], voir: ['btsvpn', 'btsip'] },
    { id: 'A.1.2', comp: 'B3.5.b', lignes: 4, q: 'Expliquer pourquoi Elsa Marsan n\'atteint pas l\'imprimante de Vannes, puis choisir la nouvelle plage d\'adresses de l\'agence.',
      champs: [{ id: 'p', label: 'Nouvelle plage de l\'agence', type: 'choix', options: ['192.168.0.0/24', '10.30.90.0/24', '10.31.20.0/24'], ok: ['10.31.20.0/24'], pts: 1 }], grille: [[1, 'La cause : la box et l\'agence ont la même plage, l\'ordinateur croit l\'imprimante chez lui.'], [1, 'Le choix : les deux autres plages sont déjà prises, par les box ou par les nomades.']],
      rep: ['Pour son ordinateur, `192.168.1.50` appartient au réseau de la maison. La demande ne part donc jamais dans le tunnel.', '**`10.31.20.0/24`** : `192.168.0.0/24` est courante sur les box, et `10.30.90.0/24` sert déjà aux télétravailleurs. Il faut aussi mettre à jour le réglage 7 du tunnel, des deux côtés.'],
      err: ['Demander à chaque salarié de modifier sa box : le problème reviendrait à chaque nouvelle personne.', 'Accuser le pare-feu : la demande n\'arrive pas jusqu\'à lui.'], voir: ['btsvpn', 'btsip'] },
    { id: 'A.1.3', comp: 'B3.3.b', lignes: 4, q: 'Répondre à la demande de l\'équipe en t\'appuyant sur le guide de l\'ANSSI.',
      grille: [[1, 'Le refus est expliqué simplement : l\'ordinateur servirait de pont, sans le contrôle du siège.'], [1, 'Une réponse au vrai besoin est proposée : liaison du siège mieux dimensionnée, ou usage personnel sur un autre appareil.']],
      rep: [{ loi: ['« Nous gardons tout le trafic dans le VPN. Avec internet en direct, votre ordinateur serait relié en même temps à internet et à nos serveurs. S\'il est piégé, l\'attaquant passe de l\'un à l\'autre sans rencontrer notre pare-feu. L\'ANSSI le déconseille pour cette raison. En revanche, la lenteur est réelle : nous mesurons la liaison du siège et proposerons un débit supérieur. Pour vos vidéos personnelles, utilisez votre propre appareil. »'] }],
      err: ['Répondre « c\'est interdit » sans expliquer.', 'Couper internet pendant le télétravail : le trafic passe par le siège, il n\'est pas supprimé.'], voir: ['btsvpn', 'btsusages'] },
    { id: 'A.1.4', comp: 'B3.5.e', lignes: 6, q: 'Relever la ligne où l\'intrus entre dans le réseau, expliquer sa méthode, puis proposer deux actions.',
      champs: [{ id: 'l', label: 'Numéro de la ligne', type: 'num', ok: ['6'], pts: 1 }], grille: [[1, 'Méthode : il connaît déjà le mot de passe et répète les demandes jusqu\'à ce que la salariée cède.'], [1, 'Action immédiate : fermer la connexion, changer le mot de passe, vérifier les 412 fichiers et garder le journal.'], [1, 'Action durable : code à recopier au lieu d\'un simple accord, demandes limitées, alerte sur deux lieux simultanés, consigne aux salariés.']],
      rep: ['**Ligne 6**, à 08:43:10. L\'intrus a le bon mot de passe dès 08:40. Il répète les demandes : par lassitude, Elsa Marsan en valide une. Elle était déjà connectée depuis une autre adresse.', { ul: ['**Tout de suite** : couper cette connexion, changer le mot de passe, conserver le journal et lister les fichiers ouverts.', '**Ensuite** : faire recopier sur le téléphone un nombre affiché à l\'écran. Bloquer après trois refus. Dire à tous : une demande que l\'on n\'a pas provoquée se refuse et se signale.'] }],
      err: ['Retenir la ligne 2 : le mot de passe est accepté, mais personne n\'entre encore.', 'Supprimer le second facteur parce qu\'il a échoué : sans lui, l\'intrus entrait à 08:40.', 'Blâmer la salariée : le système a laissé passer cinq demandes sans alerte.'], voir: ['btsvpn', 'btsdetect'] },
  ] }] }],
};
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime — module E7, cas court « segmentation ». Organisation, personnes et adresses inventées. */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e7 = B.e7 || {};
B.e7['cas-segmentation'] = {
  id: 'cas-segmentation', org: 'Camping Les Ormes Blancs', title: 'Segmentation du réseau', minutes: 35,
  contexte: [
    'Le camping Les Ormes Blancs accueille jusqu\'à 600 personnes l\'été. Accueil, bar, caméras, Wi-Fi : tout a été branché au fil des ans sur un seul réseau.',
    'Sa directrice, Fanny Lescure, a confié la refonte à **Telmar Réseaux**, où tu travailles. L\'été dernier, un campeur a affiché une photo sur l\'écran de l\'accueil, depuis sa tente.',
  ],
  lexique: [['VLAN', 'Réseau séparé des autres sur le même commutateur'], ['Terminal de paiement', 'Appareil qui lit les cartes bancaires'], ['Moindre privilège', 'N\'autoriser que ce qui est nécessaire']],
  docs: [
    { id: 'inventaire', title: 'Inventaire et réseaux prévus', body: [
      { t: ['Équipement', 'Nombre', 'Usage'], r: [['Postes de l\'accueil et de la direction', '6', 'Réservations, comptabilité'], ['Imprimante de l\'accueil', '1', 'Factures et contrats'], ['Terminaux de paiement', '4', 'Joignent la banque par internet'], ['Caméras', '12', 'Envoient leurs images à l\'enregistreur'], ['Enregistreur vidéo', '1', 'Consulté depuis le poste de la directrice'], ['Téléphones et ordinateurs des campeurs', '600 au plus', 'Internet seulement'], ['Interfaces de gestion des commutateurs et des bornes Wi-Fi', '15', 'Réservées à Telmar']] },
      { t: ['VLAN', 'Nom', 'Réseau'], r: [['10', 'Bureau', '10.60.10.0/24'], ['20', 'Paiement', '10.60.20.0/24'], ['30', 'Vidéo', '10.60.30.0/24'], ['40', 'Campeurs', 'à dimensionner'], ['99', 'Gestion', '10.60.99.0/24']] },
    ] },
    { id: 'constats', title: 'Constats de l\'audit', body: [
      { ul: ['Les caméras ont encore leur mot de passe d\'usine. Deux d\'entre elles sont fixées à portée de main, au bord du parking.', 'Le poste de l\'accueil partage un dossier contenant les copies des pièces d\'identité des clients.', 'Un seul mot de passe Wi-Fi, affiché au bar, donne accès à tout.', 'Le pare-feu saura filtrer les échanges entre VLAN et suivra les connexions. Par défaut, il interdit tout.'] },
    ] },
    { id: 'masques', title: 'Nombre d\'adresses utilisables selon le masque', body: [
      { t: ['Masque', 'Adresses utilisables'], r: [['/24', '254'], ['/23', '510'], ['/22', '1 022'], ['/21', '2 046']] },
    ] },
  ],
  dossiers: [{ id: 'A', title: 'Refonte du réseau du camping', missions: [{ title: 'Conception de la segmentation', docs: ['inventaire', 'constats', 'masques'], intro: 'Tu prépares le plan des réseaux et la recette, avant l\'ouverture de la saison.', qs: [
    { id: 'A.1.1', comp: 'B3.5.b', q: 'Affecter chaque équipement au VLAN qui lui convient.',
      champs: [['pc', 'Poste de l\'accueil', 'Bureau'], ['imp', 'Imprimante de l\'accueil', 'Bureau'], ['tpe', 'Terminal de paiement', 'Paiement'], ['enr', 'Enregistreur vidéo', 'Vidéo'], ['cam', 'Téléphone d\'un campeur', 'Campeurs'], ['bor', 'Interface de gestion d\'une borne Wi-Fi', 'Gestion']].map(([id, label, ok]) => ({ id, label, type: 'choix', options: ['Bureau', 'Paiement', 'Vidéo', 'Campeurs', 'Gestion'], ok: [ok], pts: 0.5 })),
      rep: ['Poste et imprimante : **Bureau**. Terminal : **Paiement**. Enregistreur : **Vidéo**, avec ses caméras. Téléphone d\'un campeur : **Campeurs**. Interface de gestion de la borne : **Gestion**.', 'Une borne diffuse le Wi-Fi des campeurs, mais on l\'administre depuis un réseau à part. Un campeur ne doit pas voir sa page de réglage.'],
      err: ['Placer l\'interface de la borne chez les campeurs parce qu\'elle leur fournit le Wi-Fi.', 'Mettre le terminal de paiement avec les postes : il a son propre réseau pour réduire ce qui peut l\'atteindre.'], voir: ['btsvlan'] },
    { id: 'A.1.2', comp: 'B3.5.b', lignes: 3, q: 'Choisir le plus petit masque qui convient au réseau des campeurs, sachant que chacun des 600 visiteurs peut connecter un appareil.',
      champs: [{ id: 'm', label: 'Masque', type: 'choix', options: ['/24', '/23', '/22', '/21'], ok: ['/22'], pts: 1 }],
      rep: ['**/22**, avec 1 022 adresses. Un /23 n\'en offre que 510 : il manquerait des adresses en plein été.'],
      err: ['Choisir /21 « pour être tranquille » : la question demande le plus petit qui convient.', 'Choisir /23 : 510 est inférieur à 600.'], voir: ['btsip', 'btsvlan'] },
    { id: 'A.1.3', comp: 'B3.5.d', q: 'Indiquer, pour chacun des quatre échanges proposés, si le pare-feu doit l\'autoriser ou l\'interdire.',
      champs: [['a', 'Campeurs vers Bureau', 'interdire'], ['b', 'Paiement vers internet (banque)', 'autoriser'], ['c', 'Vidéo vers internet', 'interdire'], ['d', 'Poste de la directrice vers l\'enregistreur', 'autoriser']].map(([id, label, ok]) => ({ id, label, type: 'choix', options: ['autoriser', 'interdire'], ok: [ok], pts: 0.5 })),
      rep: [{ t: ['Échange', 'Décision', 'Raison'], r: [['Campeurs vers Bureau', 'interdire', 'Internet seulement'], ['Paiement vers internet', 'autoriser', 'Vers la banque uniquement'], ['Vidéo vers internet', 'interdire', 'Les caméras ne parlent qu\'à l\'enregistreur'], ['Directrice vers enregistreur', 'autoriser', 'Un seul poste, sur le port de consultation']] }],
      err: ['Autoriser la vidéo vers internet « pour les mises à jour » : le besoin n\'est pas exprimé, et Telmar peut les installer depuis le réseau de gestion.'], voir: ['btsparefeu', 'btsvlan'] },
    { id: 'A.1.4', comp: 'B3.5.a', lignes: 5, q: 'Expliquer deux risques liés aux caméras du parking et proposer une mesure pour chacun.',
      grille: [[1.5, 'Prise réseau accessible : un inconnu débranche la caméra et se connecte à sa place ; contrôler l\'accès au port, VLAN isolé, boîtier protégé.'], [1.5, 'Mot de passe d\'usine : prise de contrôle, images espionnées ; mot de passe unique et mise à jour.']],
      rep: [{ t: ['Risque', 'Mesure'], r: [['Un inconnu débranche une caméra et branche son ordinateur sur le câble', 'N\'accepter sur ce port que la caméra, isoler le VLAN Vidéo, fixer la prise dans un boîtier fermé'], ['Le mot de passe d\'usine est public : n\'importe qui regarde les images ou coupe la caméra', 'Un mot de passe différent par caméra, et les mises à jour du fabricant']] }],
      err: ['Croire que le VLAN suffit : il limite les dégâts, il n\'empêche pas de se brancher.', 'Citer deux fois le même risque.'], voir: ['btsdurcir', 'btsvlan'] },
    { id: 'A.1.5', comp: 'B3.5.c', lignes: 6, q: 'Proposer trois tests qui prouveront à la directrice que la segmentation fonctionne, avec le résultat attendu.',
      grille: [[1, 'Un test d\'interdiction depuis le réseau des campeurs, avec résultat attendu.'], [1, 'Un test d\'un usage autorisé, avec résultat attendu.'], [1, 'Un troisième test pertinent, avec résultat attendu.']],
      rep: [{ t: ['Test', 'Résultat attendu'], r: [['Depuis un téléphone en Wi-Fi campeurs, ouvrir le dossier partagé de l\'accueil', 'Échec, et une ligne « refusé » dans le journal du pare-feu'], ['Faire un paiement de 1 €, puis l\'annuler', 'Accepté par la banque'], ['Brancher un ordinateur sur la prise d\'une caméra', 'Aucun accès aux autres réseaux'], ['Consulter l\'enregistreur depuis le poste de la directrice, puis depuis celui de l\'accueil', 'Possible, puis refusé']] }, 'Trois tests suffisent. Il faut vérifier ce qui doit marcher **et** ce qui doit échouer.'],
      err: ['Tester seulement internet : cela ne prouve rien sur la séparation.', 'Oublier d\'écrire le résultat attendu.'], voir: ['btsdurcir', 'btsvlan'] },
  ] }] }],
};
})(typeof window !== 'undefined' ? window : globalThis);

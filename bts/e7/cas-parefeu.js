/* Uptime — module E7, cas court « règles de pare-feu et DMZ ». Organisation, personnes et adresses inventées. */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e7 = B.e7 || {};
B.e7['cas-parefeu'] = {
  id: 'cas-parefeu', org: 'Librairie Papyrine', title: 'Règles de pare-feu et DMZ', minutes: 35,
  contexte: [
    'La librairie Papyrine emploie 14 personnes et vend aussi en ligne. Son site marchand est hébergé sur place. Elle confie son réseau à l\'ESN **Cordelis**, où tu travailles.',
    'La gérante, Aline Marchetti, veut accepter plus de commandes en ligne. Avant cela, Cordelis doit revoir le pare-feu : la configuration actuelle a été écrite en 2019, puis complétée au fil des demandes.',
  ],
  lexique: [['DMZ', 'Zone du réseau placée entre internet et le réseau interne, pour les serveurs accessibles de l\'extérieur'], ['Site marchand', 'Site web sur lequel on commande et on paie']],
  docs: [
    { id: 'plan', title: 'Schéma actuel et projet', body: [
      { svg: { w: 660, h: 270, zones: [{ x: 15, y: 140, w: 630, h: 115, t: 'Réseau interne 192.168.30.0/24' }], nodes: [{ id: 'n', x: 90, y: 60, t: 'Internet' }, { id: 'f', x: 330, y: 60, t: 'Pare-feu', s: 'trois interfaces', k: 'fw', w: 140 }, { id: 'v', x: 565, y: 60, t: 'Wi-Fi clients', s: '192.168.80.0/24', w: 140 }, { id: 'w', x: 110, y: 205, t: 'SRV-WEB', s: '192.168.30.10' }, { id: 'b', x: 330, y: 205, t: 'SRV-BDD', s: '192.168.30.20' }, { id: 'p', x: 545, y: 205, t: 'Caisses et postes', s: '.50 à .90', w: 160 }], links: [['n', 'f'], ['f', 'v'], ['f', 'w'], ['f', 'b'], ['f', 'p']] }, alt: 'Aujourd\'hui, le serveur web, la base de données, les caisses et les postes sont dans le même réseau interne. Le Wi-Fi des clients est séparé.' },
      'Projet : créer une DMZ `172.16.5.0/24` et y placer `SRV-WEB`, avec l\'adresse `172.16.5.10`. `SRV-BDD` reste dans le réseau interne et garde son adresse. Il écoute sur TCP 3306.',
    ] },
    { id: 'regles', title: 'Règles actuelles du pare-feu', body: [
      'Lecture de haut en bas : la première règle qui correspond s\'applique. Le pare-feu suit les connexions.',
      { t: ['N°', 'Source', 'Destination', 'Service', 'Action'], r: [['1', 'internet', '192.168.30.10', 'TCP 443', 'autoriser'], ['2', '192.168.30.0/24', 'toutes', 'tous', 'autoriser'], ['3', '192.168.80.0/24', 'toutes', 'tous', 'autoriser'], ['4', '192.168.80.0/24', '192.168.30.0/24', 'tous', 'interdire'], ['5', 'toutes', 'toutes', 'tous', 'interdire']] },
      'Besoin validé : les clients en Wi-Fi vont sur internet, jamais sur le réseau de la librairie.',
    ] },
    { id: 'journal', title: 'Journal du pare-feu après la création de la DMZ', body: [
      { log: ['14:02:10  autorisé  203.0.113.54     172.16.5.10      TCP 443', '14:02:11  autorisé  172.16.5.10      192.168.30.20    TCP 3306', '14:07:32  refusé    198.51.100.23    172.16.5.10      TCP 22', '14:15:08  refusé    172.16.5.10      192.168.30.61    TCP 445', '14:15:08  refusé    172.16.5.10      192.168.30.62    TCP 445', '14:15:09  refusé    172.16.5.10      192.168.30.63    TCP 445', '14:20:44  autorisé  192.168.30.61    203.0.113.90     TCP 443'] },
      'Colonnes : heure, décision, source, destination, service. TCP 445 est le port du partage de fichiers. Le site marchand ne l\'utilise jamais.',
    ] },
  ],
  dossiers: [{ id: 'A', title: 'Révision du pare-feu de la librairie', missions: [{ title: 'Correction du filtrage et contrôle', docs: ['plan', 'regles', 'journal'], intro: 'Tu relis la configuration actuelle, tu prépares la DMZ, puis tu vérifies le journal du premier jour.', qs: [
    { id: 'A.1.1', comp: 'B3.5.a', lignes: 4, q: 'Relever le numéro de la règle qui n\'est jamais appliquée, puis expliquer pourquoi et comment corriger.',
      champs: [{ id: 'r', label: 'Numéro de la règle', type: 'num', ok: ['4'], pts: 1 }], grille: [[1, 'La règle 3, lue avant, autorise déjà tout le trafic du Wi-Fi.'], [1, 'Correction : placer l\'interdiction avant l\'autorisation.']],
      rep: ['**Règle 4.** Un échange du Wi-Fi vers le réseau interne correspond déjà à la règle 3, qui l\'autorise. La lecture s\'arrête là. Il faut inverser les règles 3 et 4 : interdire d\'abord le réseau interne, autoriser ensuite le reste.'],
      err: ['Répondre la règle 5 : elle s\'applique à tout ce que rien d\'autre n\'autorise.', 'Supprimer la règle 3 : les clients n\'auraient plus internet.'], voir: ['btsparefeu'] },
    { id: 'A.1.2', comp: 'B3.5.b', lignes: 4, q: 'Expliquer ce que le passage de `SRV-WEB` en DMZ change pour les caisses si le site marchand est piraté.',
      grille: [[1, 'Avant : même réseau, l\'attaquant atteint les caisses sans passer par le pare-feu.'], [1, 'Après : tout échange vers le réseau interne passe par le pare-feu, qui ne laisse que la base.']],
      rep: ['Aujourd\'hui, le site et les caisses sont dans le même réseau. Un attaquant qui prend le site joint les caisses directement. En DMZ, il doit franchir le pare-feu, qui n\'autorise que le port de la base. Les caisses restent hors de portée.'],
      err: ['Dire que la DMZ empêche le piratage du site : elle en limite les effets.'], voir: ['btsparefeu'] },
    { id: 'A.1.3', comp: 'B3.5.d', q: 'Écrire la règle qui permet au site placé en DMZ d\'interroger sa base de données.',
      champs: [{ id: 'src', label: 'Source', type: 'ip', ok: ['172.16.5.10'], pts: 1, ex: 'adresse ou réseau' }, { id: 'dst', label: 'Destination', type: 'ip', ok: ['192.168.30.20'], pts: 1, ex: 'adresse ou réseau' }, { id: 'srv', label: 'Protocole et port', type: 'port', ok: ['TCP 3306'], pts: 1, ex: 'ex. TCP 443' }, { id: 'act', label: 'Action', type: 'choix', options: ['autoriser', 'interdire'], ok: ['autoriser'], pts: 1 }],
      rep: [{ t: ['Source', 'Destination', 'Service', 'Action'], r: [['172.16.5.10', '192.168.30.20', 'TCP 3306', 'autoriser']] }, 'Il faut aussi changer la destination de la règle 1 : `172.16.5.10`.'],
      err: ['Reprendre l\'ancienne adresse `192.168.30.10`.', 'Autoriser toute la DMZ, ou tout le réseau interne.'], voir: ['btsparefeu'] },
    { id: 'A.1.4', comp: 'B3.5.e', lignes: 4, q: 'Analyser les lignes 4 à 6 du journal et proposer deux actions à mener.',
      grille: [[1, 'Interprétation : le site cherche à joindre les postes sur le partage de fichiers, un comportement anormal qui fait craindre un piratage.'], [1, 'Action 1 : isoler `SRV-WEB` du réseau, sans l\'éteindre, et conserver les journaux.'], [1, 'Action 2 : analyser le serveur (connexions, fichiers récents), corriger la faille avant la remise en service.']],
      rep: ['Le serveur web tente de joindre trois postes à la suite, sur un port dont il n\'a pas besoin. Il est probablement compromis et cherche à se propager. Le nouveau filtrage l\'a bloqué.', 'Il faut **isoler** le serveur sans l\'éteindre et garder les journaux, puis **analyser** ce qui a été modifié et corriger la faille avant de le remettre en ligne.'],
      err: ['Conclure « tout va bien, c\'est refusé » : le blocage protège les postes, mais le serveur reste compromis.', 'Ouvrir TCP 445 pour faire disparaître les refus.', 'S\'inquiéter surtout de la ligne 3 : un essai isolé depuis internet sur le port 22, refusé, est banal.'], voir: ['btsdetect', 'btsreponse'] },
  ] }] }],
};
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime — module E7, cas court « rapport de scan et plan de correctifs ». Organisation, personnes et adresses inventées.
   Texte officiel cité : guide d'hygiène informatique de l'ANSSI, relevé le 24/12/2026. */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e7 = B.e7 || {};
B.e7['cas-vulnerabilites'] = {
  id: 'cas-vulnerabilites', org: 'Imprimerie Vaucanson', title: 'Rapport de scan et correctifs', minutes: 35,
  contexte: [
    'L\'imprimerie Vaucanson emploie 38 personnes. Elle reçoit les fichiers de ses clients par son site web et les imprime sur une presse numérique qui tourne de 06:00 à 22:00.',
    'Tu travailles chez **Hélion Services**, son prestataire. Un scan de vulnérabilités vient d\'être réalisé pour la première fois. Le gérant, Marius Teyssier, a lu « 5 failles, dont 3 au rouge » et veut un plan clair.',
  ],
  lexique: [['Scan de vulnérabilités', 'Examen automatique des machines du réseau, à la recherche de failles connues'], ['Faux positif', 'Alerte donnée par erreur'], ['Contournement', 'Réglage provisoire qui empêche d\'utiliser une faille, en attendant le correctif'], ['Gravité', 'Note de 0 à 10. À partir de 9, la faille est critique']],
  docs: [
    { id: 'scan', title: 'Rapport de scan, dimanche 7 novembre 2027, 14:00', body: [
      { t: ['N°', 'Machine', 'Constat', 'Gravité'], r: [['V1', 'SRV-WEB, joignable depuis internet', 'Module de dépôt de fichiers 4.1.2 : exécution d\'un programme à distance, sans compte', '9,8'], ['V2', 'SRV-FIC, réseau interne', 'Service SSH 9.2 : prise de contrôle possible', '8,1'], ['V3', 'PC-PRESSE, réseau interne', 'Système sans correctif depuis 2023', '9,1'], ['V4', 'SRV-WEB', 'Ancienne version de chiffrement TLS 1.0 encore acceptée', '5,3'], ['V5', 'PC-ACCUEIL', 'Lecteur de documents ancien : un fichier piégé peut prendre le contrôle du poste', '7,8']] },
      'Machines ayant répondu : **24**. L\'inventaire de l\'entreprise en compte **31**. Le scan reconnaît un logiciel au numéro de version principal qu\'il annonce.',
    ] },
    { id: 'avis', title: 'Avis de sécurité et vérifications', body: [
      { h: 'V1 : avis de l\'éditeur du module, 4 novembre 2027' },
      { ul: ['Versions touchées : de 4.0 à 4.1.5. Correction : 4.1.6.', 'Des attaques sont observées sur internet depuis le 5 novembre.', 'Contournement : désactiver le dépôt de fichiers.', 'La mise à jour coupe le site 20 minutes et transforme la base de données. Un retour en arrière demande une sauvegarde faite juste avant.'] },
      { h: 'V2 : avis de la distribution Linux de SRV-FIC' },
      'La faille est corrigée dans le paquet `openssh 9.2p1-2+sec3` et les suivants. La distribution garde le numéro 9.2 et y ajoute seulement les corrections de sécurité. Paquet installé sur `SRV-FIC` : `openssh 9.2p1-2+sec7`.',
      { h: 'V3 : réponse du constructeur de la presse' },
      '« Notre logiciel de pilotage ne fonctionne que sur ce système. La version suivante sortira fin 2028. » `PC-PRESSE` reçoit ses travaux de `SRV-FIC`, sur TCP 445. Les opérateurs y consultent aussi leurs courriels.',
    ] },
    { id: 'regles', title: 'Contraintes de l\'imprimerie et mesures de l\'ANSSI', src: ['ANSSI, guide d\'hygiène informatique', 'https://messervices.cyber.gouv.fr/guides/guide-dhygiene-informatique'], body: [
      'Les clients déposent leurs fichiers entre 08:00 et 20:00. Pendant une coupure, ils peuvent les envoyer par courriel. Hélion dispose d\'une copie du site pour ses essais.',
      { h: 'Extraits du guide d\'hygiène informatique' },
      { loi: ['Il est donc primordial de s\'informer de l\'apparition de nouvelles vulnérabilités (CERT-FR) et d\'appliquer les correctifs de sécurité sur l\'ensemble des composants du système dans le mois qui suit leur publication par l\'éditeur.', 'Les composants obsolètes qui ne sont plus supportés par leurs fabricants doivent être isolés du reste du système.'] },
      'Le CERT-FR est le centre de l\'État qui publie des alertes et des avis de sécurité.',
    ] },
  ],
  dossiers: [{ id: 'A', title: 'Traitement du rapport de scan', missions: [{ title: 'Analyse, priorités et plan de correctifs', docs: ['scan', 'avis', 'regles'], intro: 'Lundi 8 novembre, 09:00. Marius Teyssier attend ton plan pour midi.', qs: [
    { id: 'A.1.1', comp: 'B3.5.c', lignes: 4, q: 'Identifier le constat qui est un faux positif, en expliquant l\'erreur du scan et la suite à donner.',
      champs: [{ id: 'v', label: 'Constat', type: 'choix', options: ['V1', 'V2', 'V3', 'V4', 'V5'], ok: ['V2'], pts: 1 }], grille: [[1, 'L\'explication : la version principale reste 9.2, mais le paquet installé, sec7, est plus récent que la correction, sec3.'], [1, 'La suite : noter la vérification et sa preuve dans le rapport, sans simplement effacer la ligne.']],
      rep: ['**V2.** Le scan lit « 9.2 » et s\'arrête là. La distribution corrige les failles sans changer ce numéro. La correction arrive avec `sec3`, et `SRV-FIC` possède `sec7`.', 'On inscrit dans le rapport : « vérifié le 8 novembre, paquet corrigé », avec le numéro complet. Au prochain scan, personne ne refera la recherche.'],
      err: ['Installer une version plus récente venue d\'ailleurs : elle ne recevrait plus les corrections de la distribution.', 'Écarter V3 parce que la machine est interne : la faille est réelle.'], voir: ['btsdurcir', 'btssrvlin'] },
    { id: 'A.1.2', comp: 'B3.5.d', lignes: 5, q: 'Déterminer la faille à traiter en premier et celle qu\'aucun correctif ne réglera avant fin 2028, puis justifier le traitement proposé pour chacune.',
      champs: [['p', 'À traiter en premier', 'V1'], ['s', 'Sans correctif avant fin 2028', 'V3']].map(([id, label, ok]) => ({ id, label, type: 'choix', options: ['V1', 'V2', 'V3', 'V4', 'V5'], ok: [ok], pts: 1 })), grille: [[1, 'V1 : version 4.1.2 touchée, joignable depuis internet, attaques en cours.'], [1, 'V3 : isoler le poste, seul l\'échange avec SRV-FIC sur TCP 445 est permis, plus de courriels ni d\'internet.']],
      rep: ['**V1 d\'abord** : la version 4.1.2 est touchée, `SRV-WEB` est ouvert sur internet, et des attaques sont observées depuis trois jours.', '**V3 : isoler.** `PC-PRESSE` va dans un réseau à part. Une seule règle reste, vers `SRV-FIC` sur TCP 445. Les opérateurs lisent leurs courriels sur un autre poste. Le risque restant est accepté par écrit jusqu\'en 2028.', 'V5 se corrige dans la semaine par une simple mise à jour, V4 à la prochaine maintenance.'],
      err: ['Traiter V3 avant V1, parce que la presse coûte cher : elle n\'est pas joignable depuis internet.', 'Demander l\'arrêt de la presse : l\'imprimerie ne travaillerait plus.'], voir: ['btsdurcir', 'btsvlan'] },
    { id: 'A.1.3', comp: 'B3.5.d', lignes: 7, q: 'Rédiger le plan de correction de V1, de ce matin jusqu\'à la vérification finale.',
      grille: [[1, 'Ce matin : contournement immédiat, avec information des clients, et recherche de traces d\'intrusion depuis le 5 novembre.'], [1, 'Avant : essai sur la copie, puis sauvegarde complète juste avant l\'opération, avec un retour en arrière prévu.'], [1, 'Ce soir après 20:00 : mise à jour, contrôle de la version, essai d\'un dépôt, puis réouverture.']],
      rep: [{ t: ['Moment', 'Action'], r: [['Lundi, 09:30', 'Désactiver le dépôt de fichiers. Afficher l\'adresse de courriel de remplacement'], ['Lundi matin', 'Relire les journaux depuis le 5 novembre : fichiers inconnus, connexions inhabituelles'], ['Lundi après-midi', 'Installer la 4.1.6 sur la copie, essayer un dépôt et une commande'], ['Lundi, 20:00', 'Sauvegarder le site et la base, vérifier la copie, puis installer. Coupure de 20 minutes'], ['Lundi, 20:30', 'Contrôler la version, essayer un dépôt, rouvrir. En cas d\'échec, restaurer la sauvegarde'], ['Mardi', 'Relancer le scan sur `SRV-WEB` et noter le résultat']] }],
      err: ['Attendre le délai d\'un mois : c\'est un maximum, et les attaques ont commencé.', 'Installer en pleine journée sans sauvegarde : la base est transformée, on ne pourrait pas revenir.', 'Oublier de chercher une intrusion : le correctif ferme la porte, il ne fait pas sortir celui qui est entré.'], voir: ['btsdurcir', 'btsdeploy'] },
    { id: 'A.1.4', comp: 'B3.3.d', lignes: 3, q: 'Calculer le nombre de machines que le scan n\'a pas examinées, puis proposer une façon de compléter le contrôle.',
      champs: [{ id: 'n', label: 'Machines non examinées', type: 'num', ok: ['7'], pts: 1 }], grille: [[1, 'La cause probable et la solution : postes éteints un dimanche, donc nouveau scan un jour ouvré, comparé à l\'inventaire.']],
      rep: ['31 - 24 = **7 machines**. Un dimanche à 14:00, des postes sont éteints et des portables sont chez leurs utilisateurs. Il faut relancer le scan un mardi matin, hors de la presse, puis comparer la liste des réponses à l\'inventaire, nom par nom.'],
      err: ['Conclure que les machines absentes du rapport sont saines : elles n\'ont pas été regardées.'], voir: ['btsdurcir', 'btsparc'] },
  ] }] }],
};
})(typeof window !== 'undefined' ? window : globalThis);

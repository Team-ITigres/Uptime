/* Uptime — module E7 : liste des sujets et des cas courts. Pour en ajouter un : créer bts/e7/<id>.js, puis une ligne ici.
   `id` = nom du fichier (a-z, 0-9, -) ; `org`, `minutes` et `points` reprennent ceux du fichier. */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e7 = B.e7 || {};
B.e7.index = {
  sujets: [
    { id: 'mairie', org: 'Commune de Saint-Aubrac-sur-Lenne', minutes: 240, points: 80, theme: 'Mairie · 9 400 habitants', text: 'Un portail famille mal protégé, un faux site au nom de la commune, et une intrusion dans la nuit. Trois dossiers.' },
    { id: 'clinique', org: 'Clinique des Hautes-Brandes', minutes: 240, points: 80, theme: 'Clinique · 140 lits, 320 salariés', text: 'Un dossier patient trop consulté, un échographe sans correctif, un devis contesté et un rançongiciel. Trois dossiers.' },
    { id: 'cooperative', org: 'Les Greniers du Valmorin', minutes: 240, points: 80, theme: 'Coopérative agricole · 640 adhérents', text: 'Un nom de domaine qui expire, une pesée arrêtée en pleine moisson, une fraude au virement et un bon contesté. Trois dossiers.' },
    { id: 'ecole', org: 'Groupe scolaire Les Grands Cèdres', minutes: 240, points: 80, theme: 'Collège et lycée privés · 860 élèves', text: 'Un faux compte qui vise des élèves, des notes modifiées depuis le CDI et une fuite chez l\'hébergeur. Deux dossiers.' },
    { id: 'transporteur', org: 'Transports Rocamber', minutes: 240, points: 80, theme: 'Transport et logistique · 210 salariés', text: 'Des conducteurs suivis jour et nuit, un entrepôt qui s\'arrête, et une clé publiée par erreur. Trois dossiers.' },
    { id: 'association', org: 'L\'Élan de Marsaillac', minutes: 240, points: 80, theme: 'Association sportive · 2 450 adhérents', text: 'Des liens partagés à tout va, une élection contestée, des robots à la billetterie et des fiches d\'enfants copiées. Deux dossiers.' },
  ],
  cas: [
    { id: 'cas-parefeu', org: 'Librairie Papyrine', minutes: 35, points: 12, theme: 'Pare-feu et DMZ', text: 'Corriger une règle jamais lue, écrire celle de la base, comprendre trois refus dans un journal.' },
    { id: 'cas-journal', org: 'Menuiserie Boisvif', minutes: 35, points: 12, theme: 'Journal d\'authentification', text: 'Retrouver qui est entré, pourquoi aucune alerte n\'a sonné, et rendre compte au gérant.' },
    { id: 'cas-registre', org: 'Auto-école Le Bon Cap', minutes: 35, points: 12, theme: 'Registre des traitements', text: 'Recenser trois traitements, corriger une caméra trop curieuse, répondre à un ancien élève.' },
    { id: 'cas-sauvegarde', org: 'Cabinet Trame et Volume', minutes: 35, points: 12, theme: 'Plan de sauvegarde', text: 'Calculer l\'espace, vérifier la chaîne de restauration, distinguer sauvegarde et archivage.' },
    { id: 'cas-segmentation', org: 'Camping Les Ormes Blancs', minutes: 35, points: 12, theme: 'Segmentation', text: 'Répartir les équipements, dimensionner le réseau des campeurs, prouver la séparation.' },
    { id: 'cas-violation', org: 'Agence Clairlogis', minutes: 35, points: 12, theme: 'Violation de données', text: 'Calculer un délai, évaluer le risque, écrire aux personnes et corriger la cause.' },
    { id: 'cas-wifi', org: 'Espace de travail La Verrière', minutes: 35, points: 12, theme: 'Wi-Fi et 802.1X', text: 'Séparer salariés, visiteurs et capteurs, lire un journal RADIUS, corriger une page d\'accueil trop curieuse.' },
    { id: 'cas-hameconnage', org: 'Laboratoire dentaire Ivorel', minutes: 35, points: 12, theme: 'Hameçonnage', text: 'Démasquer un message qui passe tous les contrôles, mesurer un exercice, alerter les salariés.' },
    { id: 'cas-droits', org: 'Théâtre du Quai Brumeux', minutes: 35, points: 12, theme: 'Habilitations', text: 'Calculer des droits réels sur un serveur de fichiers, corriger quatre écarts, organiser la revue.' },
    { id: 'cas-preuve', org: 'Imprimerie Colombel', minutes: 35, points: 12, theme: 'Preuves numériques', text: 'Repérer une collecte mal faite, choisir la bonne copie, comprendre signature et horodatage.' },
    { id: 'cas-charte', org: 'Bureau d\'études Hydralis', minutes: 35, points: 12, theme: 'Charte et équipements personnels', text: 'Corriger trois articles illégitimes, protéger des téléphones personnels, donner sa force à une charte.' },
    { id: 'cas-vpn', org: 'Bureau d\'études Calvente', minutes: 35, points: 12, theme: 'VPN et télétravail', text: 'Réparer la liaison d\'une agence, démêler deux réseaux identiques, repérer une connexion forcée.' },
    { id: 'cas-vulnerabilites', org: 'Imprimerie Vaucanson', minutes: 35, points: 12, theme: 'Vulnérabilités et correctifs', text: 'Trier un rapport de scan, écarter une fausse alerte, planifier un correctif urgent.' },
    { id: 'cas-archivage', org: 'Conserverie Ker Avel', minutes: 35, points: 12, theme: 'Conservation et archivage', text: 'Calculer des durées, choisir entre garder et effacer, retrouver une archive modifiée.' },
    { id: 'cas-identite', org: 'Fromagerie des Trois Vaux', minutes: 35, points: 12, theme: 'Nom de domaine et courriels', text: 'Lire un rapport DMARC, corriger SPF, comprendre un certificat, agir contre un faux site.' },
  ],
};
})(typeof window !== 'undefined' ? window : globalThis);

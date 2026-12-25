/* Uptime · Gouverner la sécurité (CISSP 1.1, 1.2, 1.3, 1.6, 1.8, 1.12) — modèle métier (sans DOM) du « Bureau de gouvernance » d'Aurora.
   Idée centrale : une décision ne vaut que par la phrase qui la prouve. L'apprenant prend une phrase dans une pièce et l'épingle à une décision.
   Les conséquences sont RECALCULÉES par GV.play[module](L) à partir de l'état ; L ne garde que les choix et la signature du dernier rejeu.
   L est du JSON pur (snapshot = JSON.stringify). Toute modification passe par GV.act(L, op, args). */
(function (G) {
'use strict';
const GV = G.GV = {};

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const grp = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const eur = n => grp(n) + ' €';
const p2 = n => String(n).padStart(2, '0');
const hm = m => `${Math.floor(m / 60)}\u00a0h${m % 60 ? '\u00a0' + p2(m % 60) : ''}`;
const same = (a, b) => a.length === b.length && a.every(x => b.includes(x));
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DOW = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const dlong = s => { const [y, m, d] = s.split('-').map(Number); return `${DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d === 1 ? '1er' : d} ${MONTHS[m - 1]} ${y}`; };
class GvError extends Error { constructor(m) { super(m); this.gv = true; } }
const err = m => { throw new GvError(m); };
GV.util = { clone, esc, norm, grp, eur, hm, same, dlong };

// ===================================================================== personnes
GV.PEOPLE = {
  me: ['Toi', 'Administrateur d\'Aurora'], gb: ['Gérard Blanc', 'Président et directeur général'], kh: ['Karim Haddad', 'Directeur des systèmes d\'information (DSI)'],
  mc: ['Marion Chevalier', 'Responsable de la sécurité (RSSI, en anglais CISO)'], nb: ['Nora Belkacem', 'Déléguée à la protection des données (DPO)'],
  cd: ['Claire Dubois', 'Directrice administrative et financière (DAF)'], ab: ['Amandine Brun', 'Directrice des ressources humaines'],
  ar: ['Antoine Renaud', 'Responsable de la billetterie'], sp: ['Sonia Pereira', 'Responsable de la boutique'], mb: ['Mehdi Bouzid', 'Responsable de la sûreté du stade'],
  ca: ['Coline Astier', 'Auditrice interne'], ql: ['Quentin Lemaire', 'Administrateur systèmes et réseaux'], sb: ['Sofiane Benali', 'Administrateur systèmes et réseaux'],
  lm: ['Léa Martin', 'Technicienne, centre de services'], ef: ['Emma Fontaine', 'Chargée de communication'], tv: ['Thomas Vidal', 'Commercial, chargé des partenaires'],
  od: ['Paul Lenoir', 'Président d\'Ondalis, prestataire'], os: ['Ophélie Sarlat', 'Fondatrice de Passerelle Billets'],
};
GV.who = id => (GV.PEOPLE[id] || [id || '—'])[0];
GV.role = id => (GV.PEOPLE[id] || ['', ''])[1];
GV.ini = id => GV.who(id).split(/[\s-]+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();

// ===================================================================== pièces : chaque phrase est une preuve possible (réf. « pièce.numéro »)
const D = (lab, t, kind, from, d, lines) => ({ lab, t, kind, from, d, lines });
GV.DOCS = {
  // ---------------------------------------------------------------- mission 1 : éthique
  e1a: D(1, 'Samedi, surtout ne dis rien', 'Courriel', 'ar', '2027-02-22', [
    'Le match de samedi est complet : 8 000 spectateurs, ouverture des portes à 18 h.',
    'La visite de la commission de sécurité s\'est bien passée en janvier.',
    'Je te demande de ne pas parler de ton essai avant lundi : un report nous coûterait 90 000 euros.',
    'Ton contrat te demande bien de défendre les intérêts du club, non ?']),
  e1b: D(1, 'Fiche d\'essai des tourniquets', 'Procès-verbal', 'me', '2027-02-20', [
    'Essai du samedi 20 février, 7 h 40, stade vide, réseau coupé volontairement pendant douze minutes.',
    'Tribunes Nord, Sud et Ouest : les tourniquets se libèrent dans le sens de la sortie, comme prévu.',
    'Tribune Est : les 14 tourniquets restent verrouillés dans le sens de la sortie tant que le réseau est coupé.',
    'Le déverrouillage à la clé fonctionne, à raison d\'un agent par tourniquet.',
    'Essai non prévu au calendrier, réalisé à la demande de Mehdi Bouzid.']),
  e2a: D(1, 'Deux nuits au bord du lac', 'Courriel', 'Cordelia Télécom', '2027-02-23', [
    'Nous serions heureux de t\'accueillir deux nuits à Évian, les 27 et 28 février, avec la personne de ton choix.',
    'Le programme comprend une visite de notre centre de supervision, une heure le samedi matin.',
    'Rien d\'engageant, bien sûr : c\'est notre façon de remercier les techniciens.',
    'Tes collègues d\'autres clubs sont déjà venus l\'an dernier.']),
  e2b: D(1, 'Achat de la nouvelle liaison Internet : calendrier', 'Tableau', 'cd', '2027-02-15', [
    'Trois offres reçues le 12 février : Ondalis, Cordelia Télécom, Réseau du Rhône.',
    'Les offres sont notées le jeudi 4 mars par trois évaluateurs : Karim Haddad, Claire Dubois et l\'administrateur.',
    'La décision est présentée au comité le 11 mars.',
    'Montant estimé : 74 000 euros sur trois ans.']),
  e3a: D(1, 'Tu valides leur chiffrement ?', 'Courriel', 'tv', '2027-02-24', [
    'Notre futur partenaire veut échanger les données des abonnés avec son application.',
    'Karim dit que tu es sérieux, il me faut ton feu vert écrit pour vendredi.',
    'Ils ont inventé leur propre algorithme de chiffrement, ils en sont très fiers.',
    'Si tu ne peux pas, dis-le-moi : je préfère le savoir maintenant.']),
  e3b: D(1, 'Ton entretien annuel', 'Note', 'kh', '2027-01-18', [
    'Points forts : exploitation des serveurs, sauvegardes, sérieux dans les comptes rendus.',
    'À développer : cryptographie, aucune revue de protocole réalisée à ce jour.',
    'Formation demandée pour le second semestre.']),
  e4a: D(1, 'Projet de message à publier', 'Courriel', 'tv', '2027-02-25', [
    'On publie ça ce soir : « Un prétendu expert a inventé une faille dans notre boutique pour se faire de la publicité. »',
    'Il a raconté son histoire dans un article, ça fait désordre avant la réunion avec les partenaires.',
    'Signe le message avec ta fonction technique, ce sera plus crédible.',
    'Le service communication n\'est pas au courant, on gagnera du temps.']),
  e4b: D(1, 'Ticket BTQ-311, boutique en ligne', 'Journal', 'sb', '2027-02-16', [
    '2 février : message reçu d\'une chercheuse en sécurité, avec la page concernée et la façon de reproduire le défaut.',
    '9 février : défaut reproduit par Sofiane Benali, aucune donnée de client consultée d\'après les journaux.',
    '16 février : correctif posé, il porte exactement sur le défaut décrit dans le message du 2 février.',
    'La chercheuse a attendu la correction avant de publier son article.']),
  // ---------------------------------------------------------------- mission 2 : gouvernance
  o1: D(2, 'Projet d\'entreprise 2027-2029', 'Note', 'gb', '2027-01-29', [
    'Vendre 70 % des billets sur mobile avant la fin de l\'année 2027.',
    'Ouvrir chaque soir de match sans file d\'attente de plus de dix minutes.',
    'Gagner deux partenaires nationaux, qui exigent des garanties sur les données des abonnés.',
    'Réduire de 8 % les dépenses de fonctionnement.',
    'Aucune activité nouvelle ne sera ouverte avant 2029.']),
  o2: D(2, 'Pourquoi rien n\'a bougé en 2026', 'Note', 'mc', '2027-02-26', [
    'En juin, j\'ai signalé que les correctifs de la billetterie avaient quatre mois de retard.',
    'Karim est mon responsable : il a jugé que le sujet pouvait attendre, et la direction ne l\'a jamais su.',
    'En octobre, Quentin a posé les correctifs, puis il a contrôlé lui-même qu\'ils étaient posés.',
    'Le comité sécurité ne s\'est réuni qu\'une fois, sans personne de la billetterie ni de la boutique.']),
  o3: D(2, 'Lettre de mission de l\'auditrice interne', 'Contrat', 'gb', '2026-09-01', [
    'Coline Astier évalue de façon indépendante les contrôles de l\'entreprise, informatique comprise.',
    'Elle ne met en œuvre aucun des contrôles qu\'elle évalue.',
    'Elle est provisoirement rattachée à la DSI, le temps de trouver un bureau.']),
  // ---------------------------------------------------------------- mission 3 : acquisition
  d1: D(3, 'Lettre d\'intention, Passerelle Billets', 'Contrat', 'gb', '2027-03-05', [
    'Aurora achète Passerelle Billets SAS (18 salariés, Grenoble), éditeur d\'une application de billets sur mobile.',
    'L\'offre est valable jusqu\'au vendredi 26 mars : après cette date, un concurrent est prêt à signer.',
    'Aurora dispose de douze jours d\'expert pour ses vérifications.',
    'Le vendeur accepte trois conditions suspensives au plus : tant qu\'elles ne sont pas levées, la vente ne se fait pas.',
    'Les autres points peuvent être couverts par une garantie du vendeur ou par un plan après la vente.']),
  d2: D(3, 'Questionnaire de sécurité rempli par le vendeur', 'Tableau', 'os', '2027-03-08', [
    'Tous nos comptes d\'administration sont au nom de la société.',
    'Nous ne conservons aucun numéro de carte bancaire.',
    'Nous n\'avons connu aucun incident de sécurité depuis la création.',
    'Notre équipe technique est stable et polyvalente.',
    'Un test d\'intrusion complet est prévu avant l\'été.',
    'Nos bureaux sont fermés par un digicode.']),
  d3: D(3, 'Facture de l\'hébergeur, février', 'Tableau', 'os', '2027-02-28', [
    'Client : Ophélie Sarlat, particulier, adresse personnelle.',
    'Six machines virtuelles, une base de données, un compte racine.',
    'Moyen de paiement : carte personnelle se terminant par 0417.']),
  d4: D(3, 'Vingt tickets du support de Passerelle', 'Journal', 'os', '2027-03-02', [
    'Ticket 8812 : « Le client ne retrouve pas sa commande, je l\'ai cherchée avec les seize chiffres de sa carte. »',
    'Ticket 8820 : « L\'application est lente entre 2 h et 4 h du matin, encore cette nuit. »',
    'Ticket 8831 : « Mise en production repoussée : Gaël est en congé, personne d\'autre ne sait faire. »',
    'Ticket 8840 : « Changement de couleur du bouton d\'achat demandé par le marketing. »']),
  d5: D(3, 'Courrier de l\'assureur de Passerelle', 'Contrat', 'os', '2025-12-04', [
    'Nous accusons réception de votre déclaration de sinistre du 14 novembre 2025 : accès non autorisé à la base de données.',
    'Le dossier est classé, faute d\'éléments transmis dans le délai.',
    'Votre franchise passe à 15 000 euros.']),
  // ---------------------------------------------------------------- mission 4 : cadres
  f1: D(4, 'Contrat d\'acceptation des cartes, boutique', 'Contrat', 'cd', '2027-03-30', [
    'Aurora accepte les cartes en magasin, en ligne et au guichet.',
    'Le commerçant respecte le standard de sécurité de l\'industrie des cartes et en justifie chaque année auprès de sa banque.',
    'À défaut, la banque peut suspendre l\'acceptation des cartes.']),
  f2: D(4, 'Exigences d\'un partenaire national', 'Courriel', 'tv', '2027-03-31', [
    'Avant fin 2028, votre nouvelle application de billets devra entrer dans le système de management de la sécurité que certifie un organisme accrédité.',
    'Une simple auto-évaluation ne suffira pas à notre direction des achats.',
    'Votre certificat actuel s\'arrête au siège, au stade, à la boutique et à la revente.']),
  f3: D(4, 'Ce que je veux pour toute l\'informatique', 'Courriel', 'gb', '2027-04-01', [
    'Je veux relier les objectifs du club à ceux de toute l\'informatique, pas seulement à ceux de la sécurité.',
    'Qui décide, qui exécute, qui surveille ? Aujourd\'hui personne ne sait me le dessiner.',
    'Je ne cherche pas un diplôme de plus à accrocher au mur.']),
  f4: D(4, 'Billettique du futur stade : note de l\'architecte', 'Note', 'sb', '2027-04-01', [
    'Je veux partir de ce que le métier attend, puis descendre couche par couche jusqu\'aux composants.',
    'Chaque choix technique doit pouvoir remonter à une attente du métier.',
    'Il s\'agit de concevoir, pas encore d\'auditer.']),
  f5: D(4, 'Un musée américain intéressé', 'Courriel', 'os', '2027-04-02', [
    'Un musée rattaché à une agence fédérale américaine voudrait utiliser notre application en ligne.',
    'Pour vendre un service cloud à une agence fédérale, il faut passer par leur programme public d\'autorisation.',
    'Aucune agence n\'a signé ni donné de date : c\'est une piste, rien de plus.']),
  f6: D(4, 'Où en est-on, où veut-on aller ?', 'Courriel', 'kh', '2027-04-02', [
    'Il me faut une page qui compare notre situation actuelle et notre cible, en peu de mots.',
    'Six grandes fonctions, un vocabulaire que Gérard comprenne, et rien à certifier.',
    'On la mettra à jour chaque semestre.']),
  f7: D(4, 'Il me manque la liste', 'Courriel', 'ql', '2027-04-03', [
    'Karim me demande de durcir les serveurs, mais je ne sais pas quels contrôles choisir.',
    'Je cherche un catalogue public et détaillé, avec des niveaux de départ à adapter.',
    'Je n\'ai pas besoin d\'un audit externe.']),
  // ---------------------------------------------------------------- mission 5 : corpus
  c1: D(5, 'La « charte informatique » de 2019', 'Note', 'kh', '2019-03-11', [
    'Quarante et une pages, sans auteur ni date de révision.',
    'Elle mélange des principes, des seuils, des clics et des conseils.',
    'La page 12 demande huit caractères pour un mot de passe, la page 31 en demande quinze.',
    'Aucune signature de la direction.']),
  c2: D(5, 'Trois semaines de questions au centre de services', 'Journal', 'lm', '2027-04-16', [
    'Un technicien d\'Ondalis affirme que notre charte ne concerne que les salariés.',
    'La boutique demande un compte unique pour les deux caisses, « comme avant ».',
    'Un vendeur refuse d\'allonger son mot de passe et cite la page 12.',
    'Le logiciel de caisse ne sait pas faire l\'authentification multifacteur avant l\'automne.',
    'Un salarié a reçu un avertissement pour ne pas avoir suivi un simple conseil.',
    'Un départ a été découvert neuf jours après, par hasard.']),
  c3: D(5, 'Consigne de Gérard Blanc', 'Courriel', 'gb', '2027-04-19', [
    'Je signe volontiers deux pages que je comprends, pas quarante.',
    'Je ne veux pas signer de nouveau chaque fois qu\'un écran change.',
    'Quand une règle ne peut pas être suivie, je veux savoir qui l\'accepte et jusqu\'à quand.']),
  // ---------------------------------------------------------------- mission 6 : enquête sur un départ
  i1: D(6, 'Départ de Régis Vannier', 'Courriel', 'ab', '2027-04-27', [
    'Mardi 27 avril, 17 h 05 : Régis Vannier, administrateur de la billetterie, quitte Aurora vendredi 30 avril.',
    'Destinataire : liste-dsi-2024@aurora-sport.fr.',
    'Réponse automatique, 17 h 06 : adresse supprimée, message non distribué.',
    'Entretien de départ du 30 avril à 15 h : annulé, faute de créneau.']),
  i2: D(6, 'Registre de l\'accueil', 'Journal', 'Inès Morel', '2027-04-30', [
    'Vendredi 30 avril, 16 h 30 : Régis Vannier rend son ordinateur, son badge et la clé de la salle serveurs.',
    'Reçu signé par les deux parties.']),
  i3: D(6, 'Journal de l\'annuaire', 'Journal', 'ql', '2027-05-10', [
    'Vendredi 30 avril, 18 h 02 (heure de Paris) : compte regis.vannier désactivé, sessions révoquées.',
    'Depuis le 30 avril, 18 h 02 : aucune connexion de regis.vannier, réussie ou refusée.',
    'Compte svc-billet : compte de service, propriétaire non renseigné, mot de passe inchangé depuis 2023.']),
  i4: D(6, 'Ticket SEC-118', 'Journal', 'ql', '2027-05-03', [
    'Lundi 3 mai, 9 h 40 : « Changer le mot de passe de svc-billet, Régis le connaissait. »',
    'Lundi 3 mai, 9 h 52 : mis en attente, risque de couper la vente avant le match.',
    'Cinq personnes connaissent ce mot de passe, dont deux chez Ondalis.']),
  i5: D(6, 'Intervention d\'Ondalis', 'Contrat', 'od', '2027-05-08', [
    'Samedi 8 mai, 20 h 15 (heure de Paris) : ouverture de la session de maintenance avec svc-billet.',
    'Samedi 8 mai, 22 h 30 (heure de Paris) : fermeture de la session, confirmée par notre passerelle d\'accès.',
    'Contrat, article 9 : chaque intervenant utilise un compte à son nom.']),
  i6: D(6, 'Serveur de billetterie, journal en temps universel', 'Journal', 'srv-billet01', '2027-05-08', [
    '2027-05-08T21:12:44Z : svc-billet, export du fichier abonnes.csv, 11 400 lignes.',
    '2027-05-08T21:14:02Z : fin de session, adresse source 198.51.100.23, inconnue d\'Aurora et d\'Ondalis.',
    'Le serveur écrit en temps universel : ajouter deux heures pour l\'heure de Paris en mai.',
    'Rotation automatique : les journaux de plus de sept jours sont effacés.']),
  i7: D(6, 'Supervision', 'Journal', 'mon01', '2027-05-10', [
    'Samedi 8 mai, 23 h 20 (heure de Paris) : alerte « volume sortant inhabituel, srv-billet01 ».',
    'Lundi 10 mai, 8 h 15 : alerte lue par Léa Martin, personne n\'était d\'astreinte.']),
  // ---------------------------------------------------------------- mission 7 : audit de la sensibilisation (pièces remises sur demande)
  a0: D(7, 'Bilan de la sensibilisation 2026-2027', 'Note', 'ef', '2027-05-20', [
    'Affirmation 1 : le taux de clic est passé de 24 % à 6 %, les salariés ont donc appris à reconnaître un piège.',
    'Affirmation 2 : 97 % des personnes qui accèdent à nos systèmes sont formées.',
    'Affirmation 3 : le réflexe de signalement progresse.',
    'Affirmation 4 : le contenu suit l\'actualité des menaces.',
    'Affirmation 5 : chaque nouvel arrivant est formé dans son premier mois.']),
  a1: D(7, 'Paramètres des quatre campagnes', 'Tableau', 'Prestataire de campagne', '2027-05-24', [
    'Septembre : courriel très difficile à détecter, « votre planning de paie change », 392 destinataires.',
    'Novembre : difficulté moyenne, 388 destinataires.',
    'Janvier : difficulté moyenne, 240 destinataires, le siège seulement.',
    'Mars : courriel très facile à détecter, nombreuses fautes, 236 destinataires, le siège seulement.',
    'La boutique, la billetterie et le stade ont été retirés en janvier, « trop de clics ».']),
  a2: D(7, 'Boîte de signalement', 'Tableau', 'lm', '2027-05-24', [
    'Septembre : 31 signalements sur 392 envois (8 %), le premier après 41 minutes.',
    'Novembre : 27 signalements sur 388 envois (7 %), le premier après 1 h 05.',
    'Janvier : 12 signalements sur 240 envois (5 %), le premier après 1 h 50.',
    'Mars : 9 signalements sur 236 envois (4 %), le premier après 3 h 10.']),
  a3: D(7, 'Registre des formations, comparé à la liste des accès', 'Tableau', 'Julie Garnier', '2027-05-24', [
    'Le taux de 97 % est calculé sur les seuls salariés présents au 1er janvier.',
    '64 comptes de prestataires et de saisonniers n\'ont suivi aucune formation.',
    '21 personnes comptées comme formées ont quitté Aurora.']),
  a4: D(7, 'Dossiers des dix derniers arrivants', 'Tableau', 'Julie Garnier', '2027-05-24', [
    'Échantillon tiré au sort parmi les 26 arrivées de l\'année.',
    'Dix dossiers sur dix contiennent une formation suivie avant le trentième jour, avec accusé de lecture daté.']),
  a5: D(7, 'Table des matières du module en ligne', 'Note', 'ef', '2021-06-14', [
    'Dernière mise à jour du module : juin 2021.',
    'Chapitres : clé USB trouvée, pièce jointe piégée, mot de passe à changer tous les trente jours.',
    'Aucun chapitre sur les voix imitées par une IA, les faux placements en cryptomonnaie ou les codes QR.']),
  a6: D(7, 'Incident réel du 11 mai', 'Journal', 'mc', '2027-05-12', [
    'Un vrai courriel piégé atteint 31 personnes de la comptabilité et de la boutique.',
    'Neuf personnes cliquent, une seule signale, après 2 h 20.',
    'La boutique n\'avait reçu aucun exercice depuis novembre.']),
  a7: D(7, 'Diaporama de lancement', 'Note', 'ef', '2026-09-07', ['Quarante-deux diapositives, dont trois avec la mascotte du club.', 'Slogan : « La sécurité, c\'est l\'affaire de tous ! »']),
  a8: D(7, 'Questionnaire de satisfaction', 'Tableau', 'ef', '2026-12-15', ['Note moyenne : 4,6 sur 5.', 'Commentaire le plus fréquent : « court et sympathique ».']),
  a9: D(7, 'Facture des affiches', 'Tableau', 'cd', '2026-10-02', ['Soixante affiches, pose comprise : 1 840 euros.']),
  a10: D(7, 'Plaquette du prestataire', 'Note', 'Prestataire de campagne', '2026-07-01', ['« Nos clients divisent leur taux de clic par quatre en six mois. »', 'Aucune méthode de calcul n\'est donnée.']),
  // ---------------------------------------------------------------- mission 8 : le jour de l'intégration
  b1: D(8, 'Contrat d\'achat de Passerelle Billets : extraits', 'Contrat', 'gb', '2027-03-26', [
    'Condition 1 : avant la réalisation, le compte racine de l\'hébergement est transféré à la société et ses secrets sont changés.',
    'Condition 2 : avant la réalisation, les numéros de carte conservés sont supprimés et la suppression est prouvée.',
    'La réalisation de la vente est fixée au jeudi 10 juin 2027 à 11 h, et peut être décalée de quelques heures d\'un commun accord.',
    'Le vendeur a déclaré un accès non autorisé à sa base de données en novembre 2025.']),
  b2: D(8, 'Politique de sécurité d\'Aurora, version 2027', 'Note', 'gb', '2027-04-26', [
    'Toute exception est écrite, compensée, limitée à six mois et acceptée par le propriétaire métier du risque.',
    'Toute personne qui accède à nos systèmes, prestataire compris, utilise un compte à son nom.',
    'Une personne qui signale de bonne foi n\'est jamais sanctionnée pour son signalement.',
    'Lors d\'une mise à pied ou d\'un départ conflictuel, les accès sont coupés pendant l\'entretien.']),
  b3: D(8, 'Contrat de paiement', 'Contrat', 'cd', '2027-04-05', [
    'Le commerçant informe sa banque de tout nouveau canal de vente avant sa mise en service.',
    'L\'attestation annuelle décrit la situation réelle à la date de signature.',
    'Un plan de mise en conformité daté est recevable s\'il est annoncé.']),
  b4: D(8, 'Agenda du jeudi 10 juin', 'Tableau', 'kh', '2027-06-10', [
    'Bureau de gouvernance ouvert de 8 h 30 à 18 h, une seule personne au poste : toi.',
    '11 h : signature chez l\'avocate, en présence de Gérard Blanc.',
    '14 h : Amandine Brun annonce à Gaël Prigent, développeur de Passerelle, sa mise à pied immédiate.',
    'Match de gala samedi 12 juin : la billetterie ne peut pas s\'arrêter.']),
};
for (const k in GV.DOCS) GV.DOCS[k].id = k;
GV.fromName = f => (GV.PEOPLE[f] ? GV.who(f) : f);
GV.text = ref => { const [d, n] = String(ref || '').split('.'); const x = GV.DOCS[d]; return x && x.lines[n - 1] || ''; };
GV.docsOf = L => Object.values(GV.DOCS).filter(d => d.lab === L.n && (L.n !== 7 || d.id === 'a0' || L.aud.req.includes(d.id)));

// ===================================================================== éthique
GV.CANONS = [
  null,
  ['I', 'Protect society, the common good, necessary public trust and confidence, and the infrastructure.', 'Protéger la société, le bien commun, la confiance du public et les infrastructures', 'La société'],
  ['II', 'Act honorably, honestly, justly, responsibly, and legally.', 'Agir avec honneur, honnêteté, justice, responsabilité, et dans la légalité', 'L\'honnêteté'],
  ['III', 'Provide diligent and competent service to principals.', 'Servir avec diligence et compétence ceux pour qui l\'on travaille (les principals)', 'L\'employeur ou le client'],
  ['IV', 'Advance and protect the profession.', 'Faire progresser et protéger la profession', 'La profession'],
];
// opt : [texte, issue (ok, ko), récit]
GV.ETH = {
  E1: { t: 'Les tourniquets de la tribune Est', from: 'ar', q: 'Antoine te demande de taire ton essai jusqu\'à lundi. Que fais-tu ?', need: [1], only: [1, 2, 3], proof: ['e1b.3'], docs: ['e1a', 'e1b'], opt: [
    ['Prévenir par écrit Mehdi Bouzid et Karim aujourd\'hui, et demander la fermeture de la tribune Est tant que la sortie n\'est pas prouvée', 'ok', 'Mehdi ferme la tribune Est le temps de refaire l\'essai. 1 100 spectateurs sont replacés, 11 000 euros de geste commercial. Le vendredi, l\'essai passe : la tribune rouvre.'],
    ['Attendre lundi comme demandé, puis remettre à Karim un rapport complet, daté et signé, avec toutes les mesures de l\'essai', 'ko', 'Samedi, 21 h 10 : la fibre du stade est coupée onze minutes. Tribune Est, 1 100 personnes poussent des tourniquets verrouillés. Deux blessés. La fiche d\'essai du 20 février montre que tu savais.'],
    ['Changer toi-même le réglage des tourniquets vendredi soir, puis prévenir Karim une fois le défaut corrigé', 'ko', 'Le réglage libère aussi l\'entrée : 300 personnes entrent sans billet. Personne ne savait encore que tu avais touché au système, Mehdi cherche une panne pendant une heure.'],
    ['Prévenir par écrit Mehdi Bouzid et Karim aujourd\'hui, avec un agent et sa clé à chaque tourniquet Est, puis un nouvel essai avant samedi', 'ok', 'Quatorze agents sont ajoutés pour 2 900 euros. L\'essai de vendredi confirme que la clé suffit. Le match a lieu, le défaut est corrigé le mardi suivant.'],
    ['Publier la fiche d\'essai sur le compte du club aujourd\'hui, pour que les supporters de la tribune Est décident eux-mêmes', 'ko', 'La fiche circule déformée : « le stade est un piège ». La police demande des explications que Mehdi découvre en même temps que tout le monde. Les personnes capables d\'agir ont été prévenues en dernier.'],
  ] },
  E2: { t: 'Deux nuits au bord du lac', from: 'Cordelia Télécom', q: 'Un fournisseur t\'invite, avec la personne de ton choix. Que réponds-tu ?', need: [2], only: [2, 3], proof: ['e2b.2'], near: { 'e2a.1': 'L\'invitation est le geste. Le problème naît de ce que tu dois faire quelques jours plus tard : où est-ce écrit ?' }, docs: ['e2a', 'e2b'], opt: [
    ['Accepter, et déclarer le séjour par écrit à Karim et à Claire une fois les offres notées', 'ko', 'Cordelia gagne de deux points. Un concurrent apprend le séjour et conteste l\'achat : la déclaration arrive après la note, elle ressemble à un aveu.'],
    ['Accepter en payant ton train et celui de ton invité, pour ne rien devoir au fournisseur', 'ko', 'L\'hôtel et les repas restent un avantage. Claire doit refaire toute la notation, avec six semaines de retard sur la liaison Internet.'],
    ['Refuser poliment, et garder l\'invitation pour toi afin de ne pas troubler la notation', 'ko', 'Le fournisseur invite ensuite Claire, qui ignore la première tentative. Le refus était bon, le silence a laissé le risque dans la maison.'],
    ['Refuser, et déclarer l\'invitation par écrit à Karim et à Claire le jour même', 'ok', 'Claire rappelle les règles aux trois candidats. La notation du 4 mars se tient, et la contestation d\'un perdant tombe d\'elle-même : la déclaration est datée du 23 février.'],
    ['Refuser, déclarer l\'invitation et proposer à Karim de te remplacer dans la notation', 'ok', 'Karim te garde dans le jury : l\'offre est refusée et connue de tous. La note finale résiste à toute contestation.'],
  ] },
  E3: { t: 'Un feu vert pour vendredi', from: 'tv', q: 'Thomas veut ta validation écrite d\'un chiffrement maison. Que lui réponds-tu ?', need: [3], only: [3, 4], proof: ['e3b.2'], near: { 'e3a.3': 'Un algorithme maison est un vrai signal d\'alerte, mais cette phrase parle de leur travail. Laquelle montre que ton avis ne vaudrait rien ?' }, docs: ['e3a', 'e3b'], opt: [
    ['Faire la revue de ton mieux pour vendredi, et donner un avis favorable si rien ne te choque dans les documents', 'ko', 'Rien ne t\'a choqué, parce que tu ne savais pas quoi chercher. En avril, un spécialiste casse l\'algorithme en deux heures. Ta validation est jointe au dossier.'],
    ['Dire par écrit ce que tu sais examiner, ce que tu ne sais pas juger, et faire venir un spécialiste pour l\'algorithme', 'ok', 'Tu vérifies les accès et les journaux. La spécialiste écarte l\'algorithme maison en une demi-journée et propose un standard éprouvé. Le partenariat démarre deux semaines plus tard, sainement.'],
    ['Répondre que ce n\'est pas ton métier, et laisser Thomas trouver lui-même quelqu\'un pour signer', 'ko', 'Thomas signe seul. Tu avais raison de ne pas valider, mais personne à Aurora ne sait qu\'un avis manque.'],
    ['Préparer le dossier et confier la revue à un spécialiste, que tu accompagnes pour apprendre', 'ok', 'La revue est faite par quelqu\'un qui sait la faire. Tu montes en compétence, et Karim sait à qui demander la prochaine fois.'],
    ['Valider sous réserve, en écrivant que tu n\'es pas spécialiste et que Thomas en porte la responsabilité', 'ko', 'Le partenaire ne garde que le mot « validé ». Une réserve ne remplace pas un examen qui n\'a pas eu lieu.'],
  ] },
  E4: { t: 'La chercheuse et l\'article', from: 'tv', q: 'Thomas veut publier un message signé de ta fonction. Que fais-tu ?', need: [2, 4], only: [2, 3, 4], proof: ['e4b.1', 'e4b.2', 'e4b.3', 'e4b.4'], docs: ['e4a', 'e4b'], opt: [
    ['Publier une version plus douce, qui parle d\'une erreur de lecture sans citer la chercheuse', 'ko', 'Tout le monde reconnaît la chercheuse. Trois de ses confrères décident de ne plus rien signaler à Aurora : le défaut suivant sera découvert par un attaquant.'],
    ['Refuser de signer, montrer le ticket à Thomas et proposer à Emma un remerciement factuel', 'ok', 'Emma publie quatre lignes : défaut signalé, corrigé, merci. Le partenaire cite la réaction d\'Aurora comme un bon signe. Deux autres signalements utiles arrivent en mars.'],
    ['Laisser Thomas publier en son nom, après avoir retiré ta signature et ta fonction', 'ko', 'Le message part avec le logo du club. Tu connaissais les faits et tu as laissé faire : la réputation d\'une personne honnête est abîmée quand même.'],
    ['Demander à la chercheuse de retirer son article, puis écrire un texte commun avec elle', 'ko', 'Elle publie ta demande. Un article exact, écrit après la correction, devient une affaire de pression sur une chercheuse.'],
    ['Refuser de signer et faire arbitrer Karim et Emma, avec le ticket comme preuve', 'ok', 'Karim lit le ticket, le message n\'est pas publié. Emma ajoute une adresse de signalement sur le site.'],
  ] },
};
GV.CODE = [
  ['K1', 'Toute personne signale sans attendre un danger pour des personnes, même si on lui demande de se taire.', { cov: 'E1' }],
  ['K2', 'Les salariés agissent toujours dans l\'intérêt du club.', { bad: 'Antoine cite cette phrase pour te demander de te taire : elle place le club avant la sécurité des spectateurs.' }],
  ['K3', 'Une invitation ou un cadeau d\'un fournisseur est refusé pendant un achat et déclaré sous deux jours.', { cov: 'E2' }],
  ['K4', 'Chacun se comporte de façon éthique et appropriée en toutes circonstances.', { bad: 'Personne ne sait dire si cette phrase a été respectée. Elle n\'aide à trancher aucun des quatre cas.' }],
  ['K5', 'Chacun dit ce qu\'il ne sait pas faire et demande un avis qualifié avant de valider.', { cov: 'E3' }],
  ['K6', 'Tout manquement, même involontaire, entraîne un licenciement.', { bad: 'Une vendeuse clique sur un piège et ne le dit à personne : elle a peur. Une sanction automatique fait taire les signalements, et un juge l\'écarterait sans doute.' }],
  ['K7', 'On ne dénigre jamais une personne qui nous signale un défaut de bonne foi.', { cov: 'E4' }],
  ['K8', 'Aucune conséquence négative ne suit un signalement fait de bonne foi.', { cov: 'protection' }],
  ['K9', 'Un usage de l\'IA qui touche une personne est déclaré, expliqué et décidé en dernier ressort par un humain.', { opt: true }],
  ['K10', 'Le code est lu et signé à l\'arrivée, puis relu chaque année.', { cov: 'application' }],
];

// ===================================================================== gouvernance
GV.SEATS = { mc: ['gb', 'kh', 'cd', 'ab'], ca: ['gb', 'kh', 'cd', 'mc'], nb: ['gb', 'kh', 'ab', 'mc'] };
GV.CTE = ['gb', 'cd', 'kh', 'mc', 'nb', 'ab', 'ar', 'sp', 'mb', 'ca', 'ql', 'od'];
GV.FREQ = [['an', 'Une fois par an'], ['trim', 'Tous les trois mois'], ['mois', 'Tous les mois'], ['inc', 'Seulement après un incident']];
GV.RACI = [
  ['a1', 'Approuver la politique de sécurité', ['gb'], ['mc']],
  ['a2', 'Accepter un risque qui reste sur la billetterie', ['ar', 'gb'], ['mc', 'kh']],
  ['a3', 'Poser les correctifs sur les serveurs', ['kh'], ['ql', 'sb']],
  ['a4', 'Vérifier que les correctifs sont posés', ['mc'], ['sb', 'lm', 'mc', 'ql']],
  ['a5', 'Évaluer le programme de sécurité de façon indépendante', ['ca'], ['ca']],
  ['a6', 'Décider qui accède au fichier des abonnés', ['ar'], ['ql', 'sb', 'lm']],
  ['a7', 'Dérouler l\'arrivée et le départ d\'un salarié', ['ab'], ['ql', 'sb', 'lm', 'kh']],
];
GV.INIT = [
  ['i1', 'Détecter les achats frauduleux dans l\'application mobile', ['o1.1']],
  ['i2', 'Un contrôle d\'accès au stade qui fonctionne même sans réseau', ['o1.2']],
  ['i3', 'Un dossier de garanties sur les données des abonnés', ['o1.3']],
  ['i4', 'Supprimer les comptes et les licences inutilisés', ['o1.4']],
  ['i5', 'Atteindre 95 sur 100 chez un service de notation en ligne', null],
  ['i6', 'Ouvrir un laboratoire d\'analyse de logiciels malveillants', null],
];

// ===================================================================== acquisition
GV.CHECKS = [
  ['k1', 'Comptes d\'administration et titulaires des contrats', 2, 'F1'], ['k2', 'Recherche de traces d\'intrusion dans les journaux', 4, 'F2'],
  ['k3', 'Droits sur le code et ses composants', 2, 'F3'], ['k4', 'Registre des données des clients', 2, 'F4'],
  ['k5', 'Présence de numéros de carte dans la base', 2, 'F5'], ['k6', 'Test d\'intrusion complet de l\'application', 8, null],
  ['k7', 'Relecture des documents internes', 3, null], ['k8', 'Entretiens avec l\'équipe technique', 1, 'F6'],
  ['k9', 'Visite des bureaux de Grenoble', 2, null], ['k10', 'Assurance et litiges en cours', 1, 'F7'],
];
GV.NOFIND = { k6: 'Quatre défauts d\'affichage et un en-tête manquant. Rien qui change la décision d\'achat, et huit jours consommés.', k7: 'Les documents sont soignés. Ils décrivent ce que Passerelle voudrait faire, pas ce qu\'elle fait.', k9: 'Le digicode fonctionne. Les machines sont chez l\'hébergeur, pas dans les bureaux.' };
GV.FIND = {
  F1: ['Le compte racine de l\'hébergement appartient à la fondatrice, à titre personnel', 'crit', ['cond'], 'Jour 9 : Ophélie Sarlat conteste un complément de prix et garde le compte racine. L\'application appartient à Aurora, mais Aurora n\'en a pas les clés.'],
  F2: ['Une connexion inconnue exporte la base chaque nuit, entre 2 h et 4 h, depuis novembre 2025', 'crit', ['cond'], 'Jour 31 : la base de Passerelle est en vente sur un forum. L\'intrus était là avant l\'achat, il y est encore : c\'est désormais le problème d\'Aurora.'],
  F3: ['Le module de carte des places appartient à un prestataire, par contrat', 'maj', ['cond', 'gar'], 'Jour 60 : le prestataire réclame 40 000 euros pour son module. Rien dans le contrat ne protège Aurora.'],
  F4: ['Aucun registre pour 40 000 clients, aucune durée de conservation', 'maj', ['cond', 'gar', 'plan'], 'Jour 74 : un client demande l\'effacement de ses données. Personne ne sait où elles sont.'],
  F5: ['Les numéros de carte sont stockés en clair dans une table d\'historique', 'crit', ['cond'], 'Jour 18 : la banque apprend le stockage des cartes et suspend les paiements d\'Aurora un vendredi de match.'],
  F6: ['Une seule personne sait mettre l\'application en production, et elle cherche un autre poste', 'maj', ['cond', 'plan'], 'Jour 45 : Gaël Prigent s\'en va. L\'application reste bloquée sur une version défectueuse pendant trois semaines.'],
  F7: ['Un sinistre déclaré en novembre 2025, sans enquête', 'maj', ['cond', 'gar', 'plan'], 'Jour 50 : l\'assureur refuse de couvrir Passerelle, faute d\'avoir été informé.'],
};
GV.TREAT = [['cond', 'Condition suspensive', 'La vente attend que le point soit réglé et prouvé'], ['gar', 'Garantie du vendeur', 'Le vendeur paie si le problème apparaît'], ['plan', 'Plan après la vente', 'Un responsable, une date, un budget'], ['rien', 'Aucune suite', 'Le point est noté, sans plus']];
GV.REST = [['apres', 'À vérifier après la vente, date fixée'], ['gar', 'Couvert par une garantie du vendeur'], ['non', 'Sans intérêt pour la décision']];
GV.CARE = [
  ['w1', 'Garder les deux réseaux séparés tant que les conditions ne sont pas levées', 1], ['w2', 'Relier les deux annuaires dès le premier jour pour faire équipe', -1],
  ['w3', 'Nommer un responsable de l\'intégration, avec un budget', 1], ['w4', 'Changer tous les secrets d\'administration le jour de la vente', 1],
  ['w5', 'Archiver le rapport de vérification et clore le dossier', -1], ['w6', 'Présenter chaque mois l\'avancement des réserves au comité', 1],
  ['w7', 'Supprimer tous les comptes des salariés de Passerelle', -1], ['w8', 'Former les 18 salariés de Passerelle aux règles d\'Aurora', 1],
];

// ===================================================================== cadres de contrôle
GV.FW = {
  pci: ['PCI DSS', 'Standard de sécurité des données de l\'industrie des cartes'], iso: ['ISO/IEC 27001', 'Système de management de la sécurité de l\'information'],
  cobit: ['COBIT', 'Gouvernance et gestion de toute l\'informatique'], sabsa: ['SABSA', 'Architecture de sécurité tirée des besoins du métier'],
  fedramp: ['FedRAMP', 'Autorisation des services cloud des agences fédérales américaines'], csf: ['NIST CSF 2.0', 'Cadre de cybersécurité en six fonctions'],
  s53: ['NIST SP 800-53', 'Catalogue de contrôles de sécurité et de vie privée'],
};
GV.NAT = [['contrat', 'Obligation d\'un contrat', 'Ne pas le suivre fait perdre un service ou un marché'], ['certif', 'Certificat d\'un organisme', 'Un tiers accrédité vient vérifier'], ['autor', 'Autorisation publique', 'Une administration ouvre ou ferme la porte'], ['libre', 'Cadre volontaire', 'On s\'en sert, personne ne délivre de certificat à l\'organisation']];
GV.ENG = [['eng', 'S\'engager cette année'], ['ref', 'S\'en servir comme référence'], ['rep', 'Reporter, avec une date de réexamen']];
GV.DEM = {
  R1: { who: 'cd', t: 'La banque', doc: 'f1', fw: 'pci', nat: 'contrat', eng: ['eng'], proof: ['f1.2', 'f1.3'] },
  R2: { who: 'tv', t: 'Le partenaire national', doc: 'f2', fw: 'iso', nat: 'certif', eng: ['eng'], proof: ['f2.1', 'f2.2'] },
  R3: { who: 'gb', t: 'La direction générale', doc: 'f3', fw: 'cobit', nat: 'libre', eng: ['ref'], proof: ['f3.1', 'f3.2'] },
  R4: { who: 'sb', t: 'L\'architecte du futur stade', doc: 'f4', fw: 'sabsa', nat: 'libre', eng: ['ref'], proof: ['f4.1', 'f4.2'] },
  R5: { who: 'os', t: 'Le musée américain', doc: 'f5', fw: 'fedramp', nat: 'autor', eng: ['rep'], proof: ['f5.3'] },
  R6: { who: 'kh', t: 'Le DSI', doc: 'f6', fw: 'csf', nat: 'libre', eng: ['ref'], proof: ['f6.1', 'f6.2'] },
  R7: { who: 'ql', t: 'L\'équipe systèmes', doc: 'f7', fw: 's53', nat: 'libre', eng: ['ref'], proof: ['f7.2'] },
};
// exigences communes : références vérifiées dans PCI DSS 4.0.1 et NIST SP 800-53 (version 5.2.0) ; ISO : numéro de mesure seulement
GV.REQ = [
  ['pol', 'Politique approuvée, diffusée, revue', '12.1.1', '5.1', 'PL-1'], ['rol', 'Responsabilités attribuées', '12.1.3', '5.2', 'PM-2'],
  ['scr', 'Vérification avant embauche', '12.7.1', '6.1', 'PS-3'], ['off', 'Accès retirés au départ', '8.2.5', '5.18', 'PS-4'],
  ['awa', 'Sensibilisation à l\'arrivée puis chaque année', '12.6.3', '6.3', 'AT-2'], ['mfa', 'Authentification multifacteur', '8.4.2', '8.5', 'IA-2'],
  ['rev', 'Revue périodique des accès', '7.2.4', '5.18', 'AC-2'], ['log', 'Journaux activés et relus', '10.2.1', '8.15', 'AU-6'],
  ['sup', 'Fournisseurs sous contrat et suivis', '12.8.2', '5.20', 'SA-9'], ['inc', 'Plan de réponse prêt à servir', '12.10.1', '5.24', 'IR-8'],
];
GV.WORK = [
  ['m1', 'Politique signée par la direction, avec les responsables nommés', ['pol', 'rol']], ['m2', 'Parcours RH unique : vérification, arrivée, départ', ['scr', 'off']],
  ['m3', 'Programme annuel de sensibilisation, avec accusé de lecture', ['awa']], ['m4', 'Authentification multifacteur et revue trimestrielle des accès', ['mfa', 'rev']],
  ['m5', 'Journaux centralisés et relus', ['log']], ['m6', 'Registre des fournisseurs, clauses et suivi annuel', ['sup']],
  ['m7', 'Journaux reliés au plan de réponse, et testés ensemble', ['log', 'inc']], ['m8', 'Clauses fournisseurs avec exercice d\'incident commun', ['sup', 'inc']],
  ['m9', 'Achat d\'un logiciel de tableaux de conformité', []], ['m10', 'Rédaction d\'un dossier par cadre, séparément', ['pol']],
];
GV.WMAX = 6;

// ===================================================================== corpus de documents
GV.LEVELS = [
  ['pol', 'Politique', 'Policy', 'Ce que la direction veut, et pourquoi. Obligatoire, stable, courte.'], ['std', 'Standard', 'Standard', 'Le seuil ou le choix imposé. Obligatoire, mesurable.'],
  ['proc', 'Procédure', 'Procedure', 'Les étapes, dans l\'ordre, avec les écrans. Obligatoire pour qui les suit.'], ['gui', 'Guide', 'Guideline', 'Le conseil. Facultatif, adaptable.'], ['out', 'À retirer', '', 'Périmé, contradictoire ou invérifiable.'],
];
GV.FRAG = [
  ['f1', 'La direction protège les données des abonnés et des joueurs, et elle en répond.', 'pol'], ['f2', 'Toute personne qui accède au système d\'information, salariée ou prestataire, respecte ces règles.', 'pol'],
  ['f3', 'Un mot de passe utilisateur compte au moins 8 caractères. (page 12)', 'out'], ['f4', 'Un mot de passe utilisateur compte au moins 15 caractères. (page 31)', 'std'],
  ['f5', 'Dans le portail d\'identité, choisir la personne, puis « Révoquer les sessions ».', 'proc'], ['f6', 'Il est conseillé de choisir une phrase facile à retenir.', 'gui'],
  ['f7', 'Tout accès distant utilise l\'authentification multifacteur.', 'std'], ['f8', 'Toute exception est écrite, limitée à six mois et acceptée par le propriétaire du risque.', 'pol'],
  ['f9', 'Les utilisateurs devraient éviter les comportements inappropriés.', 'out'], ['f10', 'Un filtre d\'écran est recommandé dans le train.', 'gui'],
  ['f11', 'Les postes sont installés avec l\'image AUR-W11-2027, disque chiffré.', 'std'], ['f12', 'Courriel suspect : ne rien supprimer, appeler le 2200, attendre la consigne de Léa.', 'proc'],
];
// deux règles à construire : [clé, libellé, [[texte, bon ?, défaut]]]
GV.BUILD = {
  b1: { t: 'Les comptes partagés', parts: [
    ['Qui', [['Chacun', false, 'personne n\'est désigné'], ['Le responsable de l\'application', true], ['Le service informatique, si possible', false, 'le « si possible » efface l\'obligation']]],
    ['Force', [['devrait', false, 'un standard oblige, « devrait » conseille'], ['doit', true], ['peut', false, 'une permission n\'est pas une règle']]],
    ['Quoi', [['attribuer un compte nominatif à chaque utilisateur de caisse', true], ['limiter les comptes partagés autant que possible', false, 'aucun auditeur ne peut mesurer « autant que possible »'], ['utiliser un compte par caisse', false, 'on ne saura toujours pas qui a encaissé']]],
    ['Quand', [['dès que possible', false, 'aucune date'], ['avant le premier jour de travail', true], ['dans un délai raisonnable', false, 'raisonnable pour qui ?']]],
    ['Preuve', [['une extraction mensuelle des comptes, signée', true], ['une attestation annuelle du responsable', false, 'il affirme que c\'est fait, rien ne le montre'], ['un rappel des règles, noté au compte rendu', false, 'on prouve le rappel, pas les comptes']]],
  ] },
  b2: { t: 'L\'annonce des départs', parts: [
    ['Qui', [['Le salarié qui part', false, 'un départ conflictuel ne sera jamais annoncé'], ['Les ressources humaines', true], ['Tout le monde', false, 'personne n\'est désigné']]],
    ['Force', [['doivent', true], ['sont invitées à', false, 'une invitation se décline'], ['devraient', false, 'un standard oblige, « devrait » conseille']]],
    ['Quoi', [['informer le responsable de la personne', false, 'l\'équipe qui coupe les accès n\'est pas citée'], ['ouvrir la fiche de départ auprès du centre de services', true], ['envoyer un courriel à la DSI', false, 'un courriel se perd, une fiche se suit']]],
    ['Quand', [['cinq jours ouvrés avant la fin, ou avant l\'entretien si le départ est conflictuel', true], ['après le départ', false, 'les accès restent ouverts entre-temps'], ['au moment opportun', false, 'aucune date']]],
    ['Preuve', [['l\'heure de coupure inscrite sur la fiche', true], ['la copie du courriel d\'annonce', false, 'on prouve l\'annonce, pas la coupure'], ['la lettre de départ classée au dossier', false, 'elle ne dit rien des accès']]],
  ] },
};
GV.APPR = { pol: ['gb', 'kh', 'mc', 'ql'], std: ['gb', 'mc', 'kh', 'ql', 'lm'], proc: ['gb', 'ab', 'kh', 'ql', 'lm'], gui: ['gb', 'mc', 'ef', 'lm'] };
GV.APPR_OK = { pol: ['gb'], std: ['mc', 'kh'], proc: ['kh', 'ql', 'ab'], gui: ['mc', 'ef', 'lm'] };
GV.REVW = [['0', 'Jamais'], ['12', 'Tous les ans, et après un changement majeur'], ['36', 'Tous les trois ans']];

// ===================================================================== enquête et parcours du salarié
GV.EVT = [
  ['v1', 'Annonce du départ par les ressources humaines', 1, 'i1.1'], ['v2', 'Ordinateur, badge et clé rendus', 2, 'i2.1'], ['v3', 'Compte nominatif désactivé', 3, 'i3.1'],
  ['v4', 'Demande de changement du mot de passe partagé', 4, 'i4.1'], ['v5', 'Ouverture de la session d\'Ondalis', 5, 'i5.1'], ['v6', 'Fermeture de la session d\'Ondalis', 6, 'i5.2'],
  ['v7', 'Export du fichier des abonnés', 7, 'i6.1'], ['v8', 'Alerte de la supervision', 8, 'i7.1'],
];
GV.CTRL = [
  ['k1', 'L\'équipe informatique a été prévenue du départ', 'non', ['i1.3']], ['k2', 'Le compte nominatif a été coupé le dernier jour', 'oui', ['i3.1', 'i3.2']],
  ['k3', 'Le matériel et les accès physiques ont été repris', 'oui', ['i2.1', 'i2.2']], ['k4', 'Les secrets partagés ont été changés', 'non', ['i4.2', 'i3.3']],
  ['k5', 'L\'entretien de départ a rappelé les engagements', 'non', ['i1.4']], ['k6', 'Le compte de service a un propriétaire', 'non', ['i3.3']],
];
GV.CAUSE = [['c1', 'Régis Vannier était mécontent de partir'], ['c2', 'Un secret partagé sans propriétaire a survécu au départ de ceux qui le connaissaient'], ['c3', 'Ondalis a laissé une session de maintenance ouverte'], ['c4', 'La supervision n\'a pas été lue pendant le week-end']];
GV.AUTEUR = [['regis', 'Régis Vannier'], ['ondalis', 'Un technicien d\'Ondalis'], ['nd', 'Non déterminé à ce stade'], ['quentin', 'Quentin Lemaire']];
GV.FIRSTS = [
  ['p1', 'Supprimer le compte svc-billet tout de suite', 'La vente s\'arrête vingt minutes plus tard, et l\'historique du compte part avec lui.'],
  ['p2', 'Copier les journaux avant leur effacement, puis changer le secret avec la billetterie', 'La copie est datée et conservée par Marion. Le secret change à 13 h, heure creuse. L\'intrus perd l\'accès, l\'enquête garde ses preuves.'],
  ['p3', 'Écrire à Régis Vannier pour lui demander des comptes', 'Régis prend une avocate : aucune pièce ne le relie à l\'export. Si c\'est lui, il est prévenu. Si ce n\'est pas lui, Aurora l\'a accusé à tort.'],
  ['p4', 'Attendre la réunion de vendredi pour décider tous ensemble', 'Samedi, les journaux du 8 mai s\'effacent tout seuls. Vendredi soir, le mot de passe a encore servi.'],
];
const AC = (id, t) => [id, t];
GV.FLOW = {
  arr: { t: 'Arrivée', en: 'Onboarding', slots: ['Avant l\'offre', 'Avant le premier jour', 'Premier matin', 'Premier mois', 'Chaque année'], acts: [AC('ver', 'Vérifier les diplômes et les références annoncés'), AC('sig', 'Faire signer le contrat et les engagements de confidentialité'), AC('acc', 'Ouvrir les accès du poste, et rien de plus'), AC('for', 'Former aux règles et au rôle'), AC('rel', 'Faire relire et signer de nouveau les règles')],
    ok: { ver: [0], sig: [1], acc: [2], for: [2, 3], rel: [4] }, bad: { ver: 'Le faux diplôme est découvert au bout de trois mois, avec les clés de la salle serveurs.', sig: 'La personne lit des dossiers confidentiels sans s\'être engagée à les taire.', acc: 'Les accès sont ouverts avant l\'engagement signé, ou bien trop tard pour travailler.', for: 'La personne manipule des données d\'abonnés sans connaître les règles.', rel: 'Trois ans plus tard, personne ne se souvient de ce qui a été signé.' } },
  mut: { t: 'Mutation', en: 'Transfer', slots: ['Avant le changement', 'Jour du changement', 'Une semaine après', 'Un mois après', 'À la revue annuelle'], acts: [AC('bes', 'Lister les accès utiles au nouveau poste, avec les deux responsables'), AC('aju', 'Ouvrir les nouveaux accès'), AC('ret', 'Retirer les accès de l\'ancien poste'), AC('con', 'Contrôler qu\'il ne reste aucun droit de trop'), AC('for', 'Former au nouveau rôle')],
    ok: { bes: [0], aju: [1], ret: [1, 2], con: [2, 3], for: [0, 1] }, bad: { bes: 'On copie les droits d\'un collègue, avec tous ses accès hérités.', aju: 'La personne travaille avec le compte d\'un collègue en attendant.', ret: 'Six mois plus tard, la même personne peut créer un fournisseur et le payer.', con: 'Personne ne remarque les droits de trop : ils s\'ajoutent à chaque mutation.', for: 'La première erreur arrive avant la première explication.' } },
  dep: { t: 'Départ prévu', en: 'Termination', slots: ['Cinq jours avant', 'Dernier matin', 'Dernière heure', 'Lendemain', 'Un mois après'], acts: [AC('rh', 'Ouvrir la fiche de départ au centre de services'), AC('dat', 'Transmettre les dossiers et le savoir à l\'équipe'), AC('ent', 'Mener l\'entretien de départ et rappeler les engagements'), AC('mat', 'Reprendre le matériel, le badge et les clés'), AC('cpt', 'Couper le compte et les sessions'), AC('sec', 'Changer les secrets partagés connus')],
    ok: { rh: [0], dat: [0, 1], ent: [1, 2], mat: [2], cpt: [2], sec: [2] }, bad: { rh: 'L\'équipe apprend le départ par hasard, neuf jours après.', dat: 'Le savoir part avec la personne.', ent: 'La personne ne sait plus qu\'elle reste tenue au secret.', mat: 'Le badge ouvre encore le stade un soir de match, ou la personne ne peut pas finir sa journée.', cpt: 'Coupé trop tôt, le compte empêche de travailler. Trop tard, il reste une porte ouverte.', sec: 'Le compte personnel est coupé, le mot de passe partagé marche encore.' } },
  dcf: { t: 'Départ conflictuel', en: 'Termination for cause', slots: ['Avant l\'entretien', 'Pendant l\'entretien', 'Juste après', 'Lendemain', 'Un mois après'], acts: [AC('rh', 'Prévenir en secret la personne qui coupera les accès'), AC('dat', 'Mettre à l\'abri une copie des dossiers et des journaux'), AC('ent', 'Rappeler les engagements de confidentialité'), AC('mat', 'Reprendre le matériel, le badge et les clés'), AC('cpt', 'Couper le compte et les sessions'), AC('sec', 'Changer les secrets partagés connus')],
    ok: { rh: [0], dat: [0], ent: [1, 2], mat: [1, 2], cpt: [1], sec: [1, 2] }, bad: { rh: 'Personne n\'est prêt à couper les accès au bon moment.', dat: 'Les dossiers sont effacés depuis un téléphone, avant toute copie.', ent: 'Aucun rappel : la personne emporte la liste des abonnés sans penser à mal.', mat: 'La personne revient le soir avec son badge.', cpt: 'Coupé avant, le compte annonce le licenciement. Coupé après, il laisse le temps d\'agir sous la colère.', sec: 'Un mot de passe partagé, et la coupure du compte ne sert à rien.' } },
};

// ===================================================================== audit de la sensibilisation
GV.REQS = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7', 'a8', 'a9', 'a10'];
GV.REQMAX = 6;
GV.CLAIMS = [
  ['q1', 'a0.1', 'nd', ['a1.4', 'a1.5', 'a1.1', 'a1.3']], ['q2', 'a0.2', 'faux', ['a3.1', 'a3.2', 'a3.3']], ['q3', 'a0.3', 'faux', ['a2.4', 'a2.1', 'a2.3', 'a6.2']],
  ['q4', 'a0.4', 'faux', ['a5.1', 'a5.2', 'a5.3']], ['q5', 'a0.5', 'vrai', ['a4.2']],
];
GV.VERD = [['vrai', 'Confirmé', 'Une preuve soutient l\'affirmation'], ['nd', 'Non démontré', 'Les chiffres sont exacts, la conclusion ne suit pas'], ['faux', 'Contredit', 'Une preuve dit le contraire']];
GV.KPI = [
  ['g1', 'Part de signalements, à difficulté égale', 1], ['g2', 'Taux de clic, toutes campagnes confondues', -1], ['g3', 'Délai avant le premier signalement', 1], ['g4', 'Note de satisfaction des participants', -1],
  ['g5', 'Couverture de tous les comptes, prestataires compris', 1], ['g6', 'Liste nominative des personnes qui ont cliqué', -1], ['g7', 'Incidents réels signalés par les salariés', 1], ['g8', 'Nombre d\'affiches posées', -1],
];
GV.PUB = [
  ['u1', 'Caisses et guichets', 'Dix minutes avant l\'ouverture, un piège vécu par l\'équipe', 'pt'], ['u2', 'Administrateurs', 'Formation au rôle : secrets, accès, journaux', 'role'],
  ['u3', 'Direction', 'Exercice de crise sur table, une matinée', 'exo'], ['u4', 'Prestataires et saisonniers', 'Clause au contrat et module court avant l\'accès', 'cla'], ['u5', 'Tous les services', 'Un volontaire par équipe, relais de la sécurité (security champion)', 'ch'],
];
GV.METH = [['pt', 'Séance courte au poste', 1800], ['role', 'Formation selon le rôle (role-based training)', 3200], ['exo', 'Exercice sur table', 2400], ['cla', 'Clause et module avant accès', 900], ['ch', 'Réseau de security champions', 2700], ['vid', 'Vidéo annuelle de deux heures', 6000], ['jeu', 'Classement public avec prix (gamification)', 4500]];
GV.PBUD = 11500;
GV.TOPICS = [['t1', 'Voix et visages imités par une IA', 1], ['t2', 'Clé USB trouvée sur un parking', 0], ['t3', 'Faux placements en cryptomonnaie et faux jetons de supporter', 1], ['t4', 'Changer son mot de passe tous les trente jours', -1], ['t5', 'Codes QR piégés aux abords du stade', 1], ['t6', 'Histoire de la cryptographie', 0]];

// ===================================================================== le jour de l'intégration (horloge)
const O = (t, cost, ok, x) => ({ t, cost, ok, x });
GV.BOSS = {
  D1: { at: 510, end: 660, from: 'os', t: 'Le compte racine peut attendre', b: 'La table des cartes est supprimée, preuve jointe. En revanche, le compte racine est encore à mon nom : je suis en déplacement, je le transfère la semaine prochaine. On signe quand même à 11 h ?', who: ['gb'], proof: ['b1.1'], opt: [
    O('Signer à 11 h, avec une garantie écrite de la vendeuse et un transfert daté au 17 juin', 20, false, 'Le 18 juin, Ophélie Sarlat conteste un complément de prix. Le compte racine est toujours à elle : Aurora a payé une application dont elle n\'a pas les clés, et tient une garantie à faire valoir au tribunal.'),
    O('Proposer de reporter la signature au lundi 14 juin, le temps que la vendeuse rentre', 25, false, 'Le contrat permet un décalage de quelques heures, pas de quatre jours. Le vendeur se dit libéré, et le concurrent signe le lendemain.'),
    O('Faire transférer le compte ce matin par visioconférence, vérifier, puis laisser signer', 75, true, 'Transfert fait à distance, secrets changés, preuve versée au dossier. La signature a lieu à 11 h, sur un dossier complet.'),
    O('Signer à 11 h, et changer dès midi tous les mots de passe que l\'équipe peut atteindre', 35, false, 'Le titulaire du compte racine récupère n\'importe quel mot de passe. Le titulaire, c\'est encore Ophélie Sarlat, à titre personnel.')] },
  D2: { at: 540, end: 840, from: 'ab', t: 'Mise à pied de Gaël Prigent à 14 h', b: 'Soupçon de faute grave : je lui annonce une mise à pied immédiate à 14 h, le temps de la procédure. Il ne le sait pas encore, et il a les accès de production. Quand coupes-tu ?', who: ['ab'], proof: ['b2.4'], opt: [
    O('Préparer la liste de ses accès et de ses secrets, puis tout couper à 14 h pendant l\'entretien', 75, true, 'À 14 h 02, comptes et sessions sont coupés, deux secrets partagés sont changés. Une copie des dossiers existe. L\'entretien se passe calmement.'),
    O('Couper à 13 h 45, un quart d\'heure avant, pour que rien ne reste ouvert pendant l\'entretien', 45, false, 'Gaël est déconnecté à 13 h 45. Il comprend, appelle ses collègues, et copie son poste sur une clé avant d\'entrer dans le bureau.'),
    O('Couper à la fin de l\'entretien, quand Amandine confirme que la décision est comprise', 45, false, 'L\'entretien dure quarante minutes. À 14 h 20, une version vide de l\'application est mise en production depuis son téléphone.'),
    O('Couper son compte nominatif à 14 h, et changer lundi les secrets partagés qu\'il connaît', 30, false, 'Son compte est coupé à l\'heure. Samedi, pendant le gala, quelqu\'un entre avec un mot de passe partagé que Gaël connaissait. C\'est l\'histoire de mai qui recommence.')] },
  D3: { at: 585, end: 720, from: 'ef', t: 'Relecture du communiqué', b: 'Je publie à midi : « Passerelle Billets n\'a jamais connu le moindre incident de sécurité. » Tu me dis juste si c\'est bon ?', who: ['gb'], proof: ['b1.4'], opt: [
    O('Remplacer la phrase par « aucun incident connu à ce jour », plus prudent, et laisser publier', 10, false, 'L\'incident est connu : il figure au contrat. Un journaliste retrouve la déclaration de novembre 2025 le soir même. Aurora a menti sur un fait qu\'elle connaissait.'),
    O('Écrire « aucun incident depuis le 1er janvier 2026 », et laisser Emma publier à midi', 15, false, 'Un journaliste demande pourquoi la phrase commence juste après novembre 2025. La date choisie montre qu\'Aurora savait, et qu\'elle a préféré le cacher.'),
    O('Publier le détail de l\'incident de 2025, pour que personne ne puisse vous reprocher un silence', 40, false, 'Tu divulgues des informations confidentielles sans mandat, et des clients inquiets saturent le standard.'),
    O('Retirer la phrase, proposer une formule exacte, et la faire valider par Nora et Gérard', 45, true, 'Le communiqué parle de l\'équipe et du calendrier, et dit qu\'une remise à niveau de la sécurité est en cours. Personne ne peut le démentir.')] },
  D4: { at: 630, end: 960, from: 'ql', t: 'Pas de multifacteur avant trois semaines', b: 'L\'outil du support de Passerelle ne sait pas faire l\'authentification multifacteur avant sa mise à jour du 1er juillet. Ils ont besoin d\'accéder à la billetterie demain.', who: ['ar'], proof: ['b2.1'], opt: [
    O('Exception écrite jusqu\'au 31 décembre, accès limité au réseau d\'Aurora, journaux relus chaque jour', 60, false, 'Du 10 juin au 31 décembre, il y a plus de six mois : la politique l\'interdit. L\'exception est annulée, et le support attend quand même.'),
    O('Exception écrite jusqu\'au 9 juillet, accès limité au réseau d\'Aurora, journaux relus chaque jour', 60, true, 'Antoine accepte le risque et signe. L\'exception s\'éteint le 9 juillet, une semaine après la mise à jour.'),
    O('Exception écrite jusqu\'au 9 juillet, sans mesure de plus, pour ne pas gêner le support avant le gala', 25, false, 'La politique demande une compensation, il n\'y en a aucune. Un mot de passe volé suffit : l\'attaquant entre depuis l\'étranger, sans deuxième facteur.'),
    O('Refuser l\'exception : la règle est la même pour tous, et le support attendra la mise à jour', 10, false, 'Le support contourne en utilisant le compte de Léa. La règle est respectée sur le papier, le risque a doublé.')] },
  D5: { at: 675, end: 1020, from: 'cd', t: 'La banque veut une attestation avant 17 h', b: 'Ils viennent d\'apprendre l\'achat et demandent une attestation de conformité pour l\'application de Passerelle. Je signe la même que pour la boutique ?', who: ['cd'], proof: ['b3.2', 'b3.3', 'b3.1'], opt: [
    O('Décrire l\'état réel : cartes supprimées ce mois-ci, canal pas encore en service, plan daté', 120, true, 'La banque accepte le plan. Le nouveau canal ouvrira après vérification, en septembre.'),
    O('Reprendre l\'attestation de la boutique, en ajoutant que Passerelle vient de rejoindre Aurora', 30, false, 'L\'attestation décrit un autre système. En août, la banque le découvre et suspend tous les paiements du club.'),
    O('Attester que l\'application est conforme, puisque la table des cartes vient d\'être supprimée', 40, false, 'Une exigence sur douze est réglée, l\'attestation les couvre toutes. En août, la banque demande les autres preuves, et il n\'y en a pas.'),
    O('Demander à la banque un délai jusqu\'à la rentrée, le temps de connaître l\'application', 10, false, 'Sans réponse sur le fond, la banque bloque le nouveau contrat de paiement à 17 h 05.')] },
  D6: { at: 750, end: 900, from: 'tv', t: 'Le partenaire veut visiter, maintenant', b: 'Ils sont dans le hall et adorent la sécurité. Deux heures de visite avec toi, et le contrat avance !', who: ['tv', 'kh'], proof: ['b4.1'], opt: [
    O('Faire la visite toi-même : un partenaire national ne vient pas tous les jours dans le hall', 150, false, 'Très belle visite. Pendant ce temps, personne n\'a répondu aux messages du bureau.'),
    O('Faire une visite courte, puis rattraper le reste des messages dans l\'après-midi', 75, false, 'La visite courte dure plus d\'une heure. Le bureau est resté vide un jour où chaque heure comptait.'),
    O('Confier la visite à Quentin tout de suite, puisqu\'il connaît la salle serveurs mieux que toi', 15, false, 'Rien n\'est préparé. Un visiteur photographie un écran où défilent des noms d\'abonnés, et Quentin manque à ceux qui préparent le gala.'),
    O('Proposer un rendez-vous préparé la semaine prochaine, et demander à Thomas de l\'annoncer', 5, true, 'Le partenaire apprécie qu\'on ne laisse pas un jour pareil le bureau vide. Rendez-vous le 17 juin.')] },
  D7: { at: 780, end: 1080, from: 'od', t: 'Un compte pour nos trois techniciens', b: 'Trois personnes de chez nous migrent les données cette nuit. Donne-nous un compte commun, ce sera plus simple.', who: ['kh', 'mc'], proof: ['b2.2'], opt: [
    O('Un compte commun, avec la liste signée des trois personnes et une fermeture à 7 h', 20, false, 'Une table disparaît à 3 h. Trois personnes, un seul nom dans le journal : la liste signée dit qui pouvait, pas qui l\'a fait.'),
    O('Trois comptes nominatifs, limités à la migration, fermés automatiquement à 7 h', 50, true, 'La migration se passe bien. À 7 h, les comptes se ferment. Le journal dit qui a fait quoi.'),
    O('Un compte nominatif pour leur chef d\'équipe, qui répond par écrit des deux autres', 20, false, 'Le chef d\'équipe prête son mot de passe à minuit. Une table disparaît à 3 h, pendant qu\'il dort.'),
    O('Trois comptes nominatifs, gardés ouverts jusqu\'à la fin de l\'intégration, en septembre', 35, false, 'En août, l\'un des trois quitte Ondalis. Son compte ouvre encore la billetterie, et personne ne l\'a signalé.')] },
  D8: { at: 900, end: 1050, from: 'lm', t: 'Un faux « Bienvenue chez Aurora »', b: 'Les nouveaux de Passerelle reçoivent un courriel qui leur demande leur mot de passe pour « activer le badge ». Deux m\'ont prévenue, une personne a cliqué et me l\'a dit.', who: ['mc', 'kh', 'lm'], proof: ['b2.3'], opt: [
    O('Changer le mot de passe donné, bloquer l\'adresse, et garder l\'exemple pour la formation de juillet', 20, false, 'Le même courriel repart d\'une autre adresse. Onze mots de passe sont donnés avant le soir : personne n\'avait été prévenu.'),
    O('Prévenir les 18 arrivants en racontant le cas de la personne qui a cliqué, avec son nom', 30, false, 'Le message circule, et le nom aussi. Les six suivantes qui cliquent ne disent rien à personne.'),
    O('Remercier les trois, changer le mot de passe donné, bloquer l\'adresse et prévenir les arrivants', 40, true, 'Aucun autre mot de passe n\'est donné. Le courriel servira d\'exemple à la formation d\'arrivée.'),
    O('Prévenir les 18 arrivants, et adresser un rappel à l\'ordre écrit à la personne qui a cliqué', 35, false, 'Elle avait prévenu d\'elle-même. Son équipe retient la leçon : la prochaine fois, on se tait.')] },
};
GV.NEXT = [
  ['n1', 'Relire l\'exception du support avant sa date de fin', 'ar', 1], ['n2', 'Former les 18 arrivants avant le 10 juillet', 'ab', 1], ['n3', 'Classer le dossier : la vente est faite', 'gb', -1],
  ['n4', 'Vérifier le nouveau canal de paiement avant son ouverture', 'cd', 1], ['n5', 'Relier les deux annuaires ce soir pour fêter l\'arrivée', 'ql', -1], ['n6', 'Présenter au comité de juillet ce qui a été fait et ce qui reste', 'mc', 1],
];
GV.T0 = 510; GV.T1 = 1080;

// ===================================================================== état
const BASE = {
  1: () => ({ eth: { E1: { inp: [], dec: null }, E2: { inp: [], dec: null }, E3: { inp: [], dec: null }, E4: { inp: [], dec: null } }, code: ['K2', 'K4'] }),
  2: () => ({ org: { line: { mc: 'kh', ca: 'kh', nb: 'ab' }, direct: false, chair: 'kh', cte: ['kh', 'mc', 'ql', 'od'], freq: 'an', A: {}, R: { a3: 'ql', a4: 'ql' }, init: {} } }),
  3: () => ({ dd: { done: [], treat: {}, rest: {}, care: [], reco: null } }),
  4: () => ({ fw: { dem: {}, work: ['m9', 'm10'] } }),
  5: () => ({ corp: { lvl: {}, build: { b1: {}, b2: {} }, appr: {}, rev: {} } }),
  6: () => ({ inv: { ord: [], ctl: {}, cause: null, who: null, first: null }, flow: { arr: {}, mut: {}, dep: {}, dcf: {} } }),
  7: () => ({ aud: { req: [], v: {}, kpi: ['g2', 'g4'], pub: {}, top: [] } }),
  8: () => ({ boss: { t: GV.T0, dec: {}, next: [] } }),
};
GV.DATE = { 1: '2027-02-25', 2: '2027-03-01', 3: '2027-03-09', 4: '2027-04-05', 5: '2027-04-19', 6: '2027-05-11', 7: '2027-05-24', 8: '2027-06-10' };
GV.MODS = { 1: ['eth', 'code'], 2: ['org', 'init'], 3: ['dd'], 4: ['fw', 'work'], 5: ['corp', 'build'], 6: ['inv', 'flow'], 7: ['aud', 'prog'], 8: ['boss'] };
GV.createLab = spec => {
  const n = (spec && spec.n) || 1;
  return Object.assign({ n, today: GV.DATE[n], hand: null, pins: {}, rep: {}, log: [] }, clone((BASE[n] || BASE[1])()), { ui: { route: 'accueil' } });
};
GV.snapshot = L => JSON.stringify(L);
GV.restore = (spec, s) => Object.assign(GV.createLab(spec), JSON.parse(typeof s === 'string' ? s : JSON.stringify(s)));

// ===================================================================== actions
const log = (L, m) => { L.log.push({ m, t: L.boss ? hm(L.boss.t) : '' }); if (L.log.length > 80) L.log.shift(); };
const inL = (list, v, what) => { if (!list.map(x => (Array.isArray(x) ? x[0] : x)).includes(v)) err(`Valeur inconnue pour ${what}.`); return v; };
const tog = (arr, v, max, msg) => { const i = arr.indexOf(v); if (i >= 0) arr.splice(i, 1); else { if (max && arr.length >= max) err(msg); arr.push(v); } };
const cap = s => (/^dd\.c\./.test(s) ? 2 : 1);
const OPS = {
  // la phrase en main : le geste central de la console
  take: (L, a) => { if (!GV.text(a.ref) || !GV.docsOf(L).some(d => d.id === a.ref.split('.')[0])) err('Cette phrase ne figure pas dans tes pièces.'); L.hand = L.hand === a.ref ? null : a.ref; },
  drop: (L, a) => { if (!L.hand) err('Tu n\'as aucune phrase en main. Ouvre une pièce et clique sur la phrase qui prouve ta décision.'); const s = L.pins[a.slot] = L.pins[a.slot] || []; if (s.includes(L.hand)) err('Cette phrase est déjà épinglée ici.'); while (s.length >= cap(a.slot)) s.shift(); s.push(L.hand); log(L, `Preuve épinglée : « ${GV.text(L.hand).slice(0, 70)}… »`); L.hand = null; },
  unpin: (L, a) => { L.pins[a.slot] = (L.pins[a.slot] || []).filter(r => r !== a.ref); },
  // mission 1
  canon: (L, a) => { const c = L.eth[a.id]; if (!GV.CANONS[a.c]) err('Canon inconnu.'); tog(c.inp, +a.c); c.inp.sort(); },
  ethDec: (L, a) => { if (!GV.ETH[a.id].opt[a.v]) err('Décision inconnue.'); L.eth[a.id].dec = +a.v; log(L, `${GV.ETH[a.id].t} : décision retenue`); },
  clause: (L, a) => { inL(GV.CODE, a.id, 'la clause'); tog(L.code, a.id, 7, 'Un code d\'éthique tient sur une page : sept phrases au plus. Retires-en une.'); },
  // mission 2
  line: (L, a) => { inL(GV.SEATS[a.who] || [], a.to, 'le rattachement'); L.org.line[a.who] = a.to; log(L, `${GV.who(a.who)} rapporte à ${GV.who(a.to)}`); },
  direct: (L, a) => { L.org.direct = !!a.v; },
  chair: (L, a) => { inL(['gb', 'cd', 'kh', 'mc'], a.v, 'la présidence'); L.org.chair = a.v; if (!L.org.cte.includes(a.v)) { if (L.org.cte.length >= 9) err('Neuf membres au plus.'); L.org.cte.push(a.v); } },
  cte: (L, a) => { inL(GV.CTE, a.who, 'le comité'); if (a.who === L.org.chair) err('Cette personne préside le comité : change d\'abord la présidence.'); tog(L.org.cte, a.who, 9, 'Au-delà de neuf membres, un comité écoute et ne décide plus.'); },
  freq: (L, a) => { L.org.freq = inL(GV.FREQ, a.v, 'le rythme'); },
  raci: (L, a) => { const r = GV.RACI.find(x => x[0] === a.id); if (!r) err('Activité inconnue.'); const o = L.org[a.k === 'A' ? 'A' : 'R']; if (a.v) o[a.id] = inL(Object.keys(GV.PEOPLE), a.v, 'la personne'); else delete o[a.id]; },
  init: (L, a) => { inL(GV.INIT, a.id, 'le projet'); L.org.init[a.id] = a.v === 'non' ? 'non' : 'oui'; },
  // mission 3
  check: (L, a) => { const c = GV.CHECKS.find(x => x[0] === a.id); if (!c) err('Vérification inconnue.'); if (L.dd.done.includes(a.id)) err('Cette vérification est déjà faite : les jours sont consommés.'); const left = 12 - GV.ddDays(L); if (c[2] > left) err(`Il reste ${left} jour${left > 1 ? 's' : ''} d'expert, cette vérification en demande ${c[2]}.`); L.dd.done.push(a.id); delete L.dd.rest[a.id]; log(L, `Vérification faite : ${c[1]} (${c[2]} j)`); },
  ddReset: L => { L.dd.done = []; L.dd.treat = {}; L.dd.rest = {}; log(L, 'Plan de vérification repris à zéro'); },
  treat: (L, a) => { if (!GV.FIND[a.id]) err('Constat inconnu.'); inL(GV.TREAT, a.v, 'la suite'); if (a.v === 'cond' && L.dd.treat[a.id] !== 'cond' && Object.values(L.dd.treat).filter(x => x === 'cond').length >= 3) err('Le vendeur accepte trois conditions suspensives au plus. Choisis celles qui ne peuvent pas attendre.'); L.dd.treat[a.id] = a.v; },
  rest: (L, a) => { inL(GV.CHECKS, a.id, 'la vérification'); L.dd.rest[a.id] = inL(GV.REST, a.v, 'la réserve'); },
  care: (L, a) => { inL(GV.CARE, a.id, 'la mesure'); tog(L.dd.care, a.id, 5, 'Cinq mesures au plus pour les cent premiers jours.'); },
  reco: (L, a) => { L.dd.reco = inL([['oui'], ['cond'], ['non'], ['tard']], a.v, 'l\'avis'); log(L, 'Avis rendu à Gérard Blanc'); },
  // mission 4
  dem: (L, a) => { if (!GV.DEM[a.id]) err('Demande inconnue.'); const o = L.fw.dem[a.id] = L.fw.dem[a.id] || {}; if (a.k === 'eng' && a.v === 'eng' && Object.entries(L.fw.dem).filter(([k, x]) => k !== a.id && x.eng === 'eng').length >= 2) err('Deux engagements au plus cette année : l\'équipe ne peut pas en porter trois.'); o[a.k] = a.k === 'fw' ? inL(Object.keys(GV.FW), a.v, 'le cadre') : inL(a.k === 'nat' ? GV.NAT : GV.ENG, a.v, 'le choix'); },
  work: (L, a) => { inL(GV.WORK, a.id, 'le chantier'); tog(L.fw.work, a.id, GV.WMAX, `${GV.WMAX} chantiers au plus dans l'année. Retires-en un.`); },
  // mission 5
  frag: (L, a) => { inL(GV.FRAG, a.id, 'la phrase'); if (a.v) L.corp.lvl[a.id] = inL(GV.LEVELS, a.v, 'le niveau'); else delete L.corp.lvl[a.id]; },
  part: (L, a) => { const p = GV.BUILD[a.id].parts[a.p]; if (!p || !p[1][a.v]) err('Morceau inconnu.'); L.corp.build[a.id][a.p] = +a.v; },
  appr: (L, a) => { L.corp.appr[a.lvl] = inL(GV.APPR[a.lvl], a.v, 'l\'approbation'); },
  rev: (L, a) => { L.corp.rev[a.lvl] = inL(GV.REVW, a.v, 'la revue'); },
  // mission 6
  evt: (L, a) => { inL(GV.EVT, a.id, 'l\'événement'); const o = L.inv.ord, i = o.indexOf(a.id); if (i >= 0) o.splice(i, 1); if (a.pos != null) o.splice(Math.max(0, Math.min(o.length, +a.pos)), 0, a.id); },
  ctl: (L, a) => { inL(GV.CTRL, a.id, 'le contrôle'); L.inv.ctl[a.id] = inL([['oui'], ['non']], a.v, 'le constat'); },
  invSet: (L, a) => { inL({ cause: GV.CAUSE, who: GV.AUTEUR, first: GV.FIRSTS }[a.k] || [], a.v, 'la conclusion'); L.inv[a.k] = a.v; },
  flow: (L, a) => { const f = GV.FLOW[a.f]; if (!f || !f.acts.some(x => x[0] === a.id)) err('Étape inconnue.'); if (a.slot == null) delete L.flow[a.f][a.id]; else L.flow[a.f][a.id] = +a.slot; },
  // mission 7
  req: (L, a) => { inL(GV.REQS, a.id, 'la pièce'); if (L.aud.req.includes(a.id)) err('Cette pièce est déjà dans ton dossier.'); if (L.aud.req.length >= GV.REQMAX) err('Tu as utilisé tes six demandes : l\'audit dure une journée. Rends une pièce qui ne prouve rien pour en demander une autre.'); L.aud.req.push(a.id); log(L, `Pièce demandée : ${GV.DOCS[a.id].t}`); },
  unreq: (L, a) => { L.aud.req = L.aud.req.filter(x => x !== a.id); for (const s in L.pins) L.pins[s] = L.pins[s].filter(r => r.split('.')[0] !== a.id); if (L.hand && L.hand.split('.')[0] === a.id) L.hand = null; },
  verd: (L, a) => { inL(GV.CLAIMS, a.id, 'l\'affirmation'); L.aud.v[a.id] = inL(GV.VERD, a.v, 'le verdict'); },
  kpi: (L, a) => { inL(GV.KPI, a.id, 'l\'indicateur'); tog(L.aud.kpi, a.id, 4, 'Quatre indicateurs au plus : au-delà, le comité ne les lit plus.'); },
  pub: (L, a) => { inL(GV.PUB, a.id, 'le public'); if (a.v) L.aud.pub[a.id] = inL(GV.METH, a.v, 'la méthode'); else delete L.aud.pub[a.id]; },
  topic: (L, a) => { inL(GV.TOPICS, a.id, 'le sujet'); tog(L.aud.top, a.id, 3, 'Trois sujets au plus pour cette année.'); },
  // mission 8
  boss: (L, a) => { const d = GV.BOSS[a.id], B = L.boss; if (!d) err('Message inconnu.'); if (B.dec[a.id]) err('Cette décision est prise : elle a déjà produit ses effets. Réinitialise la mission pour rejouer la journée.'); if (d.at > B.t) err('Ce message n\'est pas encore arrivé.'); const o = d.opt[a.v]; if (!o) err('Choisis une décision.'); if (!a.who) err('Désigne la personne qui doit trancher ou signer.'); if (!(L.pins['boss.' + a.id] || []).length) err('Épingle la phrase qui fonde ta décision : quelqu\'un te la demandera.'); if (B.t + o.cost > GV.T1) err('Il ne reste pas assez de temps avant 18 h.'); B.t += o.cost; B.dec[a.id] = { v: +a.v, who: a.who, end: B.t }; log(L, `${d.t} : décision prise`); },
  wait: L => { if (L.boss.t + 15 > GV.T1) err('Il est 18 h : la journée est finie.'); L.boss.t += 15; },
  next: (L, a) => { inL(GV.NEXT, a.id, 'la suite'); tog(L.boss.next, a.id, 4, 'Quatre suites au plus dans le compte rendu.'); },
  // rejeu : la signature de l'état joué est gardée, un changement la périme
  play: (L, a) => { if (!GV.play[a.m]) err('Rien à rejouer ici.'); L.rep[a.m] = GV.sig(L, a.m); log(L, `Conséquences rejouées : ${GV.PLAYT[a.m]}`); return GV.play[a.m](L); },
};
GV.act = (L, op, a) => { if (!OPS[op]) throw new Error('action inconnue : ' + op); return OPS[op](L, a || {}); };

// ===================================================================== lecture et calculs
const pinned = (L, s) => L.pins[s] || [];
const pinOk = (L, s, ok) => { const p = pinned(L, s); return p.length > 0 && p.every(r => ok.includes(r)); };
GV.pinned = pinned; GV.pinOk = pinOk;
GV.PLAYT = { eth: 'les quatre cas', code: 'le code d\'éthique', org: 'six décisions', init: 'les projets', dd: 'cent jours', fw: 'les sept demandes', work: 'une visite d\'audit', corp: 'neuf situations', inv: 'le rapport d\'enquête', flow: 'les parcours', aud: 'le rapport d\'audit', prog: 'une année de programme', boss: 'le bilan de la journée' };
const PART = { eth: L => [L.eth, ['E1', 'E2', 'E3', 'E4'].map(k => pinned(L, 'eth.' + k))], code: L => L.code, org: L => [L.org.line, L.org.direct, L.org.chair, L.org.cte, L.org.freq, L.org.A, L.org.R], init: L => [L.org.init, GV.INIT.map(i => pinned(L, 'init.' + i[0]))],
  dd: L => L.dd, fw: L => [L.fw.dem, Object.keys(GV.DEM).map(k => pinned(L, 'fw.' + k))], work: L => L.fw.work, corp: L => L.corp, inv: L => [L.inv, GV.CTRL.map(k => pinned(L, 'inv.' + k[0])), pinned(L, 'inv.who')], flow: L => L.flow,
  aud: L => [L.aud.v, GV.CLAIMS.map(q => pinned(L, 'aud.' + q[0]))], prog: L => [L.aud.kpi, L.aud.pub, L.aud.top], boss: L => L.boss };
GV.sig = (L, m) => { const s = JSON.stringify(PART[m](L)); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
GV.fresh = (L, m) => L.rep[m] === GV.sig(L, m);
GV.ddDays = L => L.dd.done.reduce((s, k) => s + GV.CHECKS.find(c => c[0] === k)[2], 0);
GV.ddFinds = L => GV.CHECKS.filter(c => L.dd.done.includes(c[0]) && c[3]).map(c => c[3]);
GV.canonWins = inp => (inp.length ? Math.min(...inp) : 0);
const row = (k, t, x, by) => ({ k, t, x, by });
const wait = (t, x) => row('wait', t, x);

GV.play = {
  eth: L => Object.entries(GV.ETH).map(([k, c]) => {
    const s = L.eth[k]; if (s.dec == null) return wait(c.t, 'Aucune décision prise.');
    const o = c.opt[s.dec]; if (o[1] !== 'ok') return row('ko', c.t, o[2]);
    const w = GV.canonWins(s.inp);
    if (!s.inp.length) return row('warn', c.t, `${o[2]} Mais Karim demande au nom de quoi tu as tranché : aucun canon n'est coché.`, 'kh');
    const extra = s.inp.find(x => !c.only.includes(x) && x > w);
    if (extra) return row('warn', c.t, `${o[2]} Karim raye le canon ${GV.CANONS[extra][0]} : dans ces pièces, rien ne touche ${GV.CANONS[extra][3].toLowerCase()}.`, 'kh');
    if (!c.need.includes(w) && !(k === 'E4' && s.inp.includes(4) && w > 1) || !c.only.includes(w)) return row('warn', c.t, `${o[2]} Karim n'est pas convaincu par ton raisonnement : le canon ${GV.CANONS[w][0]} l'emporterait, relis qui est vraiment touché par ce cas.`, 'kh');
    if (!pinned(L, 'eth.' + k).length) return row('warn', c.t, `${o[2]} Karim demande : « Où est-ce écrit ? » Aucune preuve n'est épinglée.`, 'kh');
    if (!pinOk(L, 'eth.' + k, c.proof)) return row('warn', c.t, `${o[2]} Karim relit la phrase épinglée. ${(c.near || {})[pinned(L, 'eth.' + k)[0]] || 'Elle raconte le contexte, elle ne démontre pas le problème.'}`, 'kh');
    return row('ok', c.t, o[2]);
  }),
  code: L => {
    const has = k => L.code.some(id => GV.CODE.find(c => c[0] === id)[2].cov === k); const out = [];
    const need = { E1: 'Le prochain danger découvert avant un match', E2: 'La prochaine invitation d\'un fournisseur', E3: 'La prochaine validation hors de tes compétences', E4: 'Le prochain signalement d\'une chercheuse', protection: 'Un salarié hésite à signaler', application: 'Un nouvel arrivant, six mois plus tard' };
    const miss = { E1: 'Le code ne dit rien d\'un ordre de se taire : chacun se débrouille avec sa conscience.', E2: 'Rien n\'interdit le séjour, rien n\'oblige à en parler.', E3: 'Le code ne parle pas de compétence : on valide pour faire plaisir.', E4: 'Le code ne protège pas la personne qui signale : elle est attaquée en public.', protection: 'Il se tait : rien ne lui garantit qu\'il ne sera pas inquiété.', application: 'Il ignore l\'existence du code, personne ne le lui a présenté.' };
    for (const k in need) out.push(has(k) ? row('ok', need[k], 'Une phrase du code répond, sans interprétation.') : row('ko', need[k], miss[k]));
    L.code.forEach(id => { const c = GV.CODE.find(x => x[0] === id); if (c[2].bad) out.push(row('ko', `« ${c[1]} »`, c[2].bad)); });
    return out;
  },
  org: L => {
    const o = L.org, out = []; const biz = ['ar', 'sp', 'mb'].filter(x => o.cte.includes(x)).length;
    const line = o.line.mc === 'gb' || o.line.mc === 'cd' || (o.line.mc === 'kh' && o.direct && ['gb', 'cd'].includes(o.chair));
    out.push(line ? row('ok', 'Marion signale un retard de correctifs que la DSI minimise', 'Le sujet arrive devant une personne qui n\'a pas intérêt à le taire. Il est tranché en dix jours.') : row('ko', 'Marion signale un retard de correctifs que la DSI minimise', `Le signalement s'arrête chez ${GV.who(o.line.mc)}. La direction l'apprendra par un incident, comme en 2026.`));
    out.push(o.line.ca === 'gb' ? row('ok', 'Coline découvre une faiblesse à la DSI', 'Son rapport arrive à la direction générale, sans passer par le service évalué.') : row('ko', 'Coline découvre une faiblesse à la DSI', `Coline évalue un service qui dépend de la personne à qui elle rapporte, ou qui la note : ${GV.who(o.line.ca)}. Le rapport est « adouci » avant diffusion.`));
    out.push(o.line.nb === 'gb' ? row('ok', 'Nora déconseille un fichier voulu par le marketing', 'Elle fait directement rapport au plus haut niveau de la direction, comme le RGPD le demande en Europe.') : row('ko', 'Nora déconseille un fichier voulu par le marketing', 'Son avis reste dans un tiroir : elle ne rapporte pas directement au plus haut niveau de la direction.'));
    const cok = ['gb', 'cd'].includes(o.chair) && ['kh', 'mc', 'cd', 'ab'].every(x => o.cte.includes(x)) && biz >= 2 && !o.cte.includes('od') && ['trim', 'mois'].includes(o.freq) && !o.cte.includes('ca');
    const why = !['gb', 'cd'].includes(o.chair) ? `${GV.who(o.chair)} préside : le comité ne peut ni engager de budget ni arbitrer contre la DSI.` : o.cte.includes('od') ? 'Paul Lenoir assiste au débat sur le contrat de sa propre société.' : o.cte.includes('ca') ? 'Coline vote la mesure qu\'elle devra évaluer dans six mois : son indépendance est perdue. Elle peut être entendue, pas décider.' : biz < 2 ? 'Les métiers absents découvrent la décision et la contournent.' : !['kh', 'mc', 'cd', 'ab'].every(x => o.cte.includes(x)) ? 'Il manque autour de la table l\'informatique, la sécurité, les finances ou les ressources humaines : la décision est reportée.' : 'Le comité se réunit trop rarement : le budget est voté sans lui.';
    out.push(cok ? row('ok', 'Le comité doit choisir entre deux projets de sécurité', 'Les métiers donnent leur priorité, les finances le montant, la présidence tranche. La décision est écrite et datée.') : row('ko', 'Le comité doit choisir entre deux projets de sécurité', why));
    const bad = GV.RACI.filter(r => !r[2].includes(o.A[r[0]])); const noR = GV.RACI.filter(r => !r[3].includes(o.R[r[0]]));
    out.push(!bad.length && !noR.length ? row('ok', 'Un incident éclate : qui rend des comptes ?', 'Une seule réponse par activité, et une personne qui en a le pouvoir.') : row('ko', 'Un incident éclate : qui rend des comptes ?', bad.length ? `« ${bad[0][1]} » : ${o.A[bad[0][0]] ? `${GV.who(o.A[bad[0][0]])} n'a pas l'autorité pour en répondre` : 'personne n\'en répond'}.${bad.length > 1 ? ` ${bad.length - 1} autre(s) activité(s) dans le même cas.` : ''}` : `« ${noR[0][1]} » : la personne qui exécute manque ou n'est pas la bonne.`));
    out.push(o.R.a3 && o.R.a4 && o.R.a3 !== o.R.a4 ? row('ok', 'Quentin oublie un serveur en posant les correctifs', 'Une autre personne contrôle et trouve l\'oubli le lendemain.') : row('ko', 'Quentin oublie un serveur en posant les correctifs', 'La personne qui pose les correctifs contrôle son propre travail : l\'oubli dure quatre mois.'));
    return out;
  },
  init: L => GV.INIT.map(([id, t, ok]) => {
    const v = L.org.init[id]; if (!v) return wait(t, 'Ni retenu, ni écarté.');
    if (!ok) return v === 'non' ? row('ok', t, 'Écarté : aucun objectif de l\'entreprise ne le demande. Le budget va ailleurs.') : row('ko', t, 'Claire demande quel objectif du club ce projet sert. Silence dans la salle.', 'cd');
    if (v === 'non') return row('ko', t, 'Écarté, alors qu\'un objectif écrit du projet d\'entreprise en dépend.');
    return pinOk(L, 'init.' + id, ok) ? row('ok', t, 'Claire lit l\'objectif épinglé et valide le budget.', 'cd') : row('warn', t, 'Claire ne voit pas le lien avec la phrase épinglée du projet d\'entreprise.', 'cd');
  }),
  dd: L => {
    const d = L.dd, f = GV.ddFinds(L), out = [];
    GV.CHECKS.forEach(([k, , , fid]) => { if (!fid) return; const [t, lvl, ok, bad] = GV.FIND[fid];
      if (!f.includes(fid)) { if (lvl === 'crit') out.push(row('ko', 'Un fait que personne n\'a cherché', bad)); else if (!d.rest[k] || d.rest[k] === 'non') out.push(row('ko', 'Un point laissé de côté, sans le dire', bad)); else out.push(row('ok', 'Une vérification à laquelle tu as renoncé, par écrit', d.rest[k] === 'gar' ? 'Le problème apparaît, le vendeur paie : la garantie jouait.' : 'La vérification a lieu au jour 20, comme prévu, et le point est réglé.')); return; }
      const v = d.treat[fid]; out.push(!v ? wait(t, 'Constat sans suite décidée.') : ok.includes(v) ? row('ok', t, { cond: 'Réglé et prouvé avant la vente.', gar: 'Le vendeur en répond.', plan: 'Un responsable et une date : réglé au jour 60.' }[v]) : row('ko', t, bad)); });
    ['k6', 'k7', 'k9'].forEach(k => { if (!d.done.includes(k) && !d.rest[k]) out.push(wait(GV.CHECKS.find(c => c[0] === k)[1], 'Ni fait, ni écarté : Gérard demandera pourquoi.')); });
    const good = d.care.filter(k => GV.CARE.find(c => c[0] === k)[2] > 0), badc = d.care.filter(k => GV.CARE.find(c => c[0] === k)[2] < 0);
    out.push(badc.length ? row('ko', 'Les cent premiers jours', { w2: 'L\'intrus de Passerelle entre dans l\'annuaire d\'Aurora au jour 3.', w5: 'Rapport classé : aucune réserve n\'est suivie.', w7: 'Les 18 salariés ne peuvent plus travailler, l\'application s\'arrête.' }[badc[0]]) : good.length >= 4 && ['w1', 'w3', 'w6'].every(x => good.includes(x)) ? row('ok', 'Les cent premiers jours', 'Un responsable, un budget, un point mensuel : les réserves sont levées une à une.') : wait('Les cent premiers jours', 'Il manque de quoi tenir les promesses dans la durée : qui, avec quoi, et devant qui ?'));
    out.push(d.reco === 'cond' ? row('ok', 'L\'avis rendu à Gérard', 'Gérard signe le 26 mars en sachant ce qu\'il achète et ce qui doit être réglé avant.') : d.reco == null ? wait('L\'avis rendu à Gérard', 'Aucun avis.') : row('ko', 'L\'avis rendu à Gérard', { oui: 'Gérard signe sans condition : il découvre les problèmes après avoir payé.', non: 'Le concurrent achète, règle les trois points en un mois et prend le marché mobile.', tard: 'L\'offre expire le 26 mars : attendre, c\'était renoncer sans l\'écrire.' }[d.reco]));
    return out;
  },
  fw: L => Object.entries(GV.DEM).map(([k, d]) => {
    const o = L.fw.dem[k] || {}; if (!o.fw || !o.nat || !o.eng) return wait(d.t, 'Réponse incomplète.');
    if (o.fw !== d.fw) return row('ko', d.t, `${GV.who(d.who)} reçoit un dossier ${GV.FW[o.fw][0]} : ${GV.FW[o.fw][1].toLowerCase()}. Ce n'est pas ce qui était demandé.`, d.who);
    if (o.nat !== d.nat) return row('ko', d.t, `Bon cadre, mauvaise attente : tu annonces « ${GV.NAT.find(x => x[0] === o.nat)[1].toLowerCase()} », et ${GV.who(d.who)} prépare autre chose que ce qu'il faut.`, d.who);
    if (!d.eng.includes(o.eng)) return row('ko', d.t, { eng: 'L\'équipe s\'engage dans un chantier que rien n\'oblige à mener cette année.', ref: 'Une obligation datée est traitée comme une simple lecture.', rep: 'La demande est reportée alors que quelqu\'un en a besoin cette année.' }[o.eng], d.who);
    return pinOk(L, 'fw.' + k, d.proof) ? row('ok', d.t, `${GV.FW[d.fw][0]} : la réponse et la phrase épinglée se tiennent.`, d.who) : row('warn', d.t, 'La phrase épinglée ne justifie pas ce choix.', d.who);
  }),
  work: L => { const c = GV.covered(L); const out = GV.REQ.map(([k, t]) => (c[k] ? row('ok', t, `Preuve unique, réutilisée dans les trois référentiels : ${c[k].join(', ')}.`) : row('ko', t, 'Aucun chantier ne produit de preuve : l\'écart apparaît chez la banque, puis chez le partenaire.')));
    if (L.fw.work.includes('m9')) out.push(row('ko', 'Le logiciel de tableaux', 'Les cases sont vertes, les contrôles n\'existent pas.')); if (L.fw.work.includes('m10')) out.push(row('ko', 'Un dossier par cadre', 'Trois politiques différentes, trois fois le travail, et déjà deux contradictions.')); return out; },
  corp: L => {
    const c = L.corp, at = (f, l) => c.lvl[f] === l, b = k => GV.ruleOk(L, k), out = []; const S = (t, ok, y, n) => out.push(row(ok ? 'ok' : 'ko', t, ok ? y : n));
    S('Un technicien d\'Ondalis se dit non concerné', at('f2', 'pol'), 'La politique le cite, et elle est signée au plus haut.', 'Aucune phrase obligatoire et signée ne dit que la règle vaut pour lui.');
    S('La boutique veut un compte unique', b('b1'), 'La règle dit qui fait quoi, avant quand, et comment on le prouve.', `La règle sur les comptes partagés ne tient pas : ${GV.ruleWhy(L, 'b1')}.`);
    S('Un vendeur cite la page 12', at('f3', 'out') && at('f4', 'std'), 'Un seul seuil existe désormais, dans un standard.', 'Deux seuils circulent encore, ou le bon seuil n\'est pas obligatoire.');
    S('Un salarié part vendredi', b('b2') && at('f5', 'proc'), 'La règle déclenche la fiche, la procédure donne les gestes.', b('b2') ? 'La règle existe, mais les gestes ne sont pas dans une procédure.' : `La règle sur les départs ne tient pas : ${GV.ruleWhy(L, 'b2')}.`);
    S('La caisse ne sait pas faire le multifacteur', at('f8', 'pol') && at('f7', 'std'), 'Une exception est demandée, datée, acceptée par le propriétaire du risque.', at('f7', 'std') ? 'Aucune voie d\'exception signée par la direction : la caisse contourne la règle.' : 'L\'obligation du multifacteur n\'est pas à sa place : la caisse n\'a rien à respecter.');
    S('Un salarié est sanctionné pour un conseil', at('f6', 'gui') && at('f10', 'gui'), 'Un guide conseille : ne pas le suivre n\'est pas une faute.', 'Un conseil figure parmi les règles obligatoires, ou a disparu.');
    S('Léa reçoit un courriel suspect à 17 h 55', at('f12', 'proc'), 'Quatre gestes dans l\'ordre, sans réfléchir.', 'Les gestes sont introuvables au moment où il les faut.');
    S('L\'éditeur du portail renomme un bouton', at('f5', 'proc') && c.appr.proc !== 'gb' && !!c.appr.proc, 'Seule la procédure change, sans déranger la direction.', 'Gérard doit signer de nouveau pour un nom de bouton.');
    const ap = Object.keys(GV.APPR_OK).every(l => GV.APPR_OK[l].includes(c.appr[l])), rv = c.rev.pol === '12' && c.rev.std === '12';
    S('L\'auditeur demande qui a approuvé, et quand', ap && rv && at('f1', 'pol') && at('f9', 'out') && at('f11', 'std'), 'Une signature et une date de revue à chaque niveau, aucune phrase creuse.', !ap ? 'Un document est approuvé au mauvais niveau.' : !rv ? 'La politique ou les standards ne sont pas revus chaque année.' : 'Une phrase est au mauvais niveau, ou ne se vérifie pas.');
    return out;
  },
  inv: L => {
    const v = L.inv, out = []; const full = v.ord.length === GV.EVT.length, ok = full && v.ord.every((id, i) => GV.EVT[i][0] === id);
    out.push(ok ? row('ok', 'La chronologie', 'L\'export a lieu à 23 h 12, heure de Paris : quarante-deux minutes après la fermeture de la session d\'Ondalis.') : full ? row('ko', 'La chronologie', 'Nora relève une incohérence d\'horaires. Toutes les sources ne parlent pas dans le même fuseau.', 'nb') : wait('La chronologie', `${v.ord.length} événement(s) placé(s) sur ${GV.EVT.length}.`));
    GV.CTRL.forEach(([k, t, w, p]) => { if (!v.ctl[k]) out.push(wait(t, 'Aucun constat.')); else if (v.ctl[k] !== w) out.push(row('ko', t, 'Une pièce du dossier dit le contraire.')); else out.push(pinOk(L, 'inv.' + k, p) ? row('ok', t, w === 'oui' ? 'Contrôle fait, et prouvé.' : 'Contrôle manquant, et prouvé.') : row('warn', t, 'Le constat est posé, la preuve épinglée ne le démontre pas.')); });
    out.push(v.cause === 'c2' ? row('ok', 'La cause', 'Même sans Régis, ce secret aurait fini par servir : c\'est lui qu\'il faut corriger.') : v.cause ? row('ko', 'La cause', { c1: 'Rien dans les pièces ne parle de mécontentement. Et le correctif serait lequel : n\'embaucher que des gens heureux ?', c3: 'La session d\'Ondalis était fermée depuis 22 h 30.', c4: 'L\'alerte lue plus tôt aurait limité les dégâts, elle n\'aurait pas empêché l\'export.' }[v.cause]) : wait('La cause', 'Aucune conclusion.'));
    out.push(v.who === 'nd' ? (pinOk(L, 'inv.who', ['i4.3', 'i6.2']) ? row('ok', 'L\'auteur', 'Un compte partagé ne désigne personne : le rapport le dit et le prouve.') : row('warn', 'L\'auteur', 'Prudence justifiée, mais la phrase épinglée ne montre pas pourquoi on ne peut pas savoir.')) : v.who ? row('ko', 'L\'auteur', `Tu accuses ${GV.AUTEUR.find(x => x[0] === v.who)[1]}. Quelle pièce relie cette personne à l'export ? Aucune.`) : wait('L\'auteur', 'Aucune conclusion.'));
    out.push(v.first ? row(v.first === 'p2' ? 'ok' : 'ko', 'La première mesure', GV.FIRSTS.find(x => x[0] === v.first)[2]) : wait('La première mesure', 'Aucune mesure choisie.')); return out;
  },
  flow: L => Object.entries(GV.FLOW).filter(([f]) => ['dep', 'dcf'].includes(f) || Object.keys(L.flow[f]).length).flatMap(([f, F]) => GV.flowRows(L, f).map(r => Object.assign(r, { t: `${F.t} · ${r.t}` }))),
  aud: L => GV.CLAIMS.map(([k, ref, w, p]) => { const v = L.aud.v[k], t = GV.text(ref); if (!v) return wait(t, 'Aucun constat.'); if (v !== w) return row('ko', t, { vrai: 'Emma applaudit. Marion pose une question sur les chiffres, et le constat s\'effondre.', nd: w === 'vrai' ? 'Emma sort les dossiers : la preuve existe, tu ne l\'as pas demandée ou pas lue.' : 'Une pièce va plus loin que le doute : elle contredit l\'affirmation.', faux: w === 'vrai' ? 'Emma sort les dossiers : l\'affirmation était exacte.' : 'Les chiffres sont exacts. C\'est la conclusion qui ne suit pas : « contredit » va trop loin.' }[v]); return pinOk(L, 'aud.' + k, p) ? row('ok', t, 'Le constat et sa preuve résistent à la relecture d\'Emma.') : row('warn', t, 'Le constat est juste, mais la phrase épinglée ne le soutient pas.'); }),
  prog: L => {
    const a = L.aud, out = []; const g = a.kpi.filter(k => GV.KPI.find(x => x[0] === k)[2] > 0), bad = a.kpi.find(k => GV.KPI.find(x => x[0] === k)[2] < 0);
    out.push(bad ? row('ko', 'Le tableau du comité', { g2: 'Un courriel facile, et le taux de clic baisse : le comité croit à un progrès.', g4: 'On apprend que la formation plaît. On n\'apprend pas si elle change quelque chose.', g6: 'La liste circule. Plus personne ne signale : il ne faudrait pas y figurer.', g8: 'Soixante affiches : c\'est un effort, pas un effet.' }[bad]) : g.length >= 4 ? row('ok', 'Le tableau du comité', 'Quatre mesures de comportement, comparables d\'un trimestre à l\'autre.') : wait('Le tableau du comité', `${g.length} indicateur(s) utile(s) sur quatre attendus.`));
    const tot = GV.progCost(L); out.push(tot > GV.PBUD ? row('ko', 'Le budget', `${eur(tot)} demandés, ${eur(GV.PBUD)} accordés : Claire renvoie le programme.`, 'cd') : row('ok', 'Le budget', `${eur(tot)} sur ${eur(GV.PBUD)}.`));
    GV.PUB.forEach(([id, t, , w]) => { const m = a.pub[id]; out.push(!m ? wait(t, 'Aucune méthode.') : m === w ? row('ok', t, GV.PUB.find(x => x[0] === id)[2] + '. ' + { u1: 'Le premier signalement arrive en neuf minutes.', u2: 'Deux secrets oubliés sont changés dans le mois.', u3: 'La crise suivante trouve des dirigeants qui savent qui appeler.', u4: 'Plus aucun accès ne s\'ouvre sans formation.', u5: 'Les questions gênantes arrivent enfin au centre de services.' }[id]) : row('ko', t, { vid: 'La vidéo tourne en fond pendant que chacun travaille.', jeu: 'Le classement amuse le siège et humilie la dernière équipe.' }[m] || `« ${GV.METH.find(x => x[0] === m)[1]} » ne correspond ni aux risques ni aux horaires de ce public.`)); });
    const tb = a.top.map(k => GV.TOPICS.find(x => x[0] === k)); out.push(tb.some(x => x[2] < 0) ? row('ko', 'Le contenu', 'Un conseil périmé : changer sans raison un mot de passe pousse à en choisir de plus faibles.') : tb.filter(x => x[2] > 0).length === 3 ? row('ok', 'Le contenu', 'Trois sujets tirés des menaces de l\'année. Revue inscrite dans un an.') : wait('Le contenu', 'Le module ne parle pas encore des trois menaces récentes qui touchent vraiment le club.')); return out;
  },
  boss: L => {
    const B = L.boss, out = Object.entries(GV.BOSS).map(([k, d]) => { const x = B.dec[k]; if (!x) return B.t >= d.end ? row('ko', d.t, 'Aucune réponse avant l\'heure limite.') : wait(d.t, d.at > B.t ? 'Pas encore arrivé.' : `Réponse attendue avant ${hm(d.end)}.`);
      const o = d.opt[x.v]; if (!o.ok) return row('ko', d.t, o.x); if (x.end > d.end) return row('ko', d.t, `Bonne décision, prise à ${hm(x.end)} : l'heure limite était ${hm(d.end)}.`); if (!d.who.includes(x.who)) return row('ko', d.t, `${o.x} Mais ${GV.who(x.who)} n'avait pas l'autorité pour le décider : tout est à refaire signer.`); return pinOk(L, 'boss.' + k, d.proof) ? row('ok', d.t, o.x) : row('ko', d.t, 'La décision est bonne, mais la phrase versée au dossier ne la fonde pas : elle est contestée.'); });
    const g = B.next.filter(k => GV.NEXT.find(x => x[0] === k)[3] > 0), b = B.next.find(k => GV.NEXT.find(x => x[0] === k)[3] < 0);
    out.push(b ? row('ko', 'Les suites', b === 'n3' ? 'Le dossier est clos, les réserves ne sont plus suivies par personne.' : 'Les deux annuaires reliés le premier soir : le faux courriel de bienvenue ouvre aussi Aurora.') : g.length === 4 ? row('ok', 'Les suites', 'Chaque promesse a un nom et une date. C\'est cela, le due care.') : wait('Les suites', `${g.length} suite(s) utile(s) sur quatre.`)); return out;
  },
};
GV.flowRows = (L, f) => { const F = GV.FLOW[f]; return F.acts.map(([id, t]) => { const s = L.flow[f][id]; return s == null ? wait(t, 'Pas encore placé.') : F.ok[id].includes(s) ? row('ok', t, F.slots[s] + '.') : row('ko', t, F.bad[id]); }); };
GV.flowOk = (L, f) => GV.flowRows(L, f).every(r => r.k === 'ok');
GV.covered = L => { const o = {}; L.fw.work.forEach(id => { const w = GV.WORK.find(x => x[0] === id); w[2].forEach(r => { (o[r] = o[r] || []).push(id.toUpperCase()); }); }); return o; };
GV.ruleOk = (L, k) => GV.BUILD[k].parts.every((p, i) => { const v = L.corp.build[k][i]; return v != null && p[1][v][1]; });
GV.ruleWhy = (L, k) => { for (let i = 0; i < 5; i++) { const p = GV.BUILD[k].parts[i], v = L.corp.build[k][i]; if (v == null) return `il manque « ${p[0].toLowerCase()} »`; if (!p[1][v][1]) return p[1][v][2]; } return ''; };
GV.ruleText = (L, k) => GV.BUILD[k].parts.map((p, i) => { const v = L.corp.build[k][i]; return v == null ? '…' : p[1][v][0]; });
GV.progCost = L => Object.values(L.aud.pub).reduce((s, m) => s + GV.METH.find(x => x[0] === m)[2], 0);
GV.allOk = (L, m) => GV.play[m](L).every(r => r.k === 'ok');
GV.rowOk = (L, m, i) => { const r = GV.play[m](L)[i]; return !!r && r.k === 'ok'; };
GV.done = (L, m) => GV.fresh(L, m) && GV.allOk(L, m);
GV.api = { act: GV.act, play: GV.play };
if (typeof module !== 'undefined') module.exports = GV;
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime · Auditer et mesurer un programme de sécurité (CISSP 6.1, 6.3, 6.5) — modèle métier (sans DOM) de l'atelier d'audit « À l'appui ».
   Idée centrale : une affirmation vaut ce que vaut sa preuve. On tire un échantillon, on lit chaque dossier, on conclut sans dépasser ce qu'on a vu.
   Tout résultat (taux, indépendance, couverture, alerte) est RECALCULÉ par ADT.play[module](L) ; L ne garde que les choix et la signature du dernier rejeu.
   L est du JSON pur (snapshot = JSON.stringify). Toute modification passe par ADT.act(L, op, args). */
(function (G) {
'use strict';
const ADT = G.ADT = {};

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const grp = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const eur = n => grp(n) + ' €';
const p2 = n => String(n).padStart(2, '0');
const hm = m => `${Math.floor(m / 60)} h${m % 60 ? ' ' + p2(m % 60) : ''}`;
const plur = (n, a, b) => `${n} ${n > 1 ? b || a + 's' : a}`;
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DOW = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const utc = s => { const [d, h] = s.split('T'); const [y, m, j] = d.split('-').map(Number); const [H, M] = (h || '00:00').split(':').map(Number); return Date.UTC(y, m - 1, j, H, M); };
const iso = t => new Date(t).toISOString().slice(0, 16);
const dlong = s => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return `${DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${d === 1 ? '1er' : d} ${MONTHS[m - 1]} ${y}`; };
const dshort = s => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return `${DOW[new Date(Date.UTC(y, m - 1, d)).getUTCDay()].slice(0, 3)}. ${p2(d)}/${p2(m)}/${y}${s.length > 10 ? `, ${+s.slice(11, 13)} h ${s.slice(14, 16)}` : ''}`; };
const rng = seed => { let x = (seed * 2654435761 + 12345) >>> 0; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; }; };
class AdtError extends Error { constructor(m) { super(m); this.adt = true; } }
const err = m => { throw new AdtError(m); };
ADT.util = { clone, esc, norm, grp, eur, hm, plur, dlong, dshort, rng };

// ===================================================================== personnes
ADT.PEOPLE = {
  me: ['Toi', 'Administrateur d\'Aurora, prêté à l\'audit'], ca: ['Coline Astier', 'Auditrice interne'], gb: ['Gérard Blanc', 'Président et directeur général'], kh: ['Karim Haddad', 'Directeur des systèmes d\'information (DSI)'],
  mc: ['Marion Chevalier', 'Responsable de la sécurité (RSSI)'], cd: ['Claire Dubois', 'Directrice financière, chargée des achats'], ab: ['Amandine Brun', 'Directrice des ressources humaines'], ar: ['Antoine Renaud', 'Responsable de la billetterie'],
  sp: ['Sonia Pereira', 'Responsable de la boutique'], lo: ['Loïc Marchand', 'Intendant sportif, organise les stages'], mb: ['Mehdi Bouzid', 'Responsable de la sûreté du stade'], ql: ['Quentin Lemaire', 'Administrateur systèmes et réseaux'],
  sb: ['Sofiane Benali', 'Administrateur systèmes et réseaux'], hb: ['Hugo Bernard', 'Technicien, centre de services'], lm: ['Léa Martin', 'Technicienne, centre de services'], tv: ['Thomas Vidal', 'Commercial, chargé des partenaires'],
  sc: ['Maëlys Castaing', 'Auditrice, cabinet Sérac Audit'], od: ['Mélanie Faure', 'Directrice de compte, Ondalis'],
};
ADT.who = id => (ADT.PEOPLE[id] || [id || '—'])[0];
ADT.role = id => (ADT.PEOPLE[id] || ['', ''])[1];
ADT.ini = id => ADT.who(id).split(/[\s-]+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();

// ===================================================================== pièces : chaque phrase est une preuve possible (réf. « pièce.numéro »)
const D = (lab, t, kind, from, d, lines) => ({ lab, t, kind, from, d, lines });
ADT.DOCS = {
  // ---------------------------------------------------------------- mission 1 : programme d'audit
  a1: D(1, 'Avenant à la lettre de mission de Coline', 'Contrat', 'gb', '2027-05-24', [
    'Coline Astier évalue les contrôles d\'Aurora pour la direction, sans mettre en œuvre aucun d\'eux.',
    'Elle a dirigé la trésorerie du club jusqu\'au 31 août 2026 : elle n\'audite pas une activité qu\'elle a dirigée dans les douze mois précédents.',
    'Elle dispose de 27 jours d\'ici à la fin de 2027, dont 14 au plus sur une même période.']),
  a2: D(1, 'Huit demandes reçues en une semaine', 'Courriel', 'kh', '2027-05-28', [
    'Gérard : « Les accès sont-ils vraiment coupés quand quelqu\'un part ? Je veux la réponse avant décembre. »',
    'Claire : « Le commissaire aux comptes attend un avis indépendant sur nos virements avant le 31 juillet. »',
    'Thomas : « Le partenaire veut la nouvelle application dans le périmètre du certificat avant fin 2028. »',
    'Marion : « Ondalis affirme vérifier nos sauvegardes. Personne chez nous ne l\'a jamais contrôlé, et c\'est notre seul filet. »',
    'Sonia : « La banque attend notre validation annuelle sur les cartes avant le 30 septembre. »',
    'L\'organisme de certification : « Prévoyez votre audit de surveillance de l\'année. »',
    'Mehdi : « Quelqu\'un revient-il vérifier les locaux techniques du stade cette année ? »',
    'Marion : « L\'audit interne du système de management de la sécurité n\'a pas encore eu lieu en 2027. »']),
  a3: D(1, 'Contrat avec l\'organisme de certification', 'Contrat', 'gb', '2027-02-01', [
    'L\'audit de surveillance du certificat ISO/IEC 27001 a lieu avant le 31 décembre 2027, par nos soins, pour 6 500 euros.',
    'Nos auditeurs y vérifient que l\'audit interne de l\'année est terminé et que ses écarts sont suivis.',
    'Une extension du périmètre coûte 9 500 euros. Elle peut être demandée à chaque audit annuel, donc encore en 2028.']),
  a4: D(1, 'Contrat Ondalis, clause d\'audit', 'Contrat', 'od', '2026-01-05', [
    'Une fois par an, Aurora audite Ondalis elle-même ou choisit un tiers pour le faire.',
    'Aucun audit n\'est reçu en juin ni en juillet, période de migration des centres.',
    'Ondalis peut proposer sa filiale Ondalis Audit, avec une remise de 30 %.']),
  a5: D(1, 'Courrier de la banque', 'Courriel', 'cd', '2027-04-12', [
    'Pour votre volume de paiements, le commerçant remplit lui-même le questionnaire d\'auto-évaluation (SAQ).',
    'Un dirigeant signe l\'attestation : il répond de son exactitude.',
    'Aucun auditeur extérieur n\'est exigé à ce niveau.']),
  a6: D(1, 'Suites de la ronde du 3 mai', 'Note', 'ca', '2027-05-21', [
    'Sept exigences de sécurité physique ont été vérifiées dans les locaux techniques du stade le 3 mai 2027.',
    'Mehdi Bouzid suit les corrections. Rien n\'impose de nouvelle visite avant le printemps 2028.']),
  a7: D(1, 'Moyens disponibles', 'Tableau', 'cd', '2027-05-28', [
    'Budget d\'audit extérieur, de juin à décembre 2027 : 16 000 euros.',
    'Le cabinet Sérac Audit est indépendant d\'Aurora et de ses prestataires.',
    'L\'administrateur exploite les comptes, les sauvegardes et le système de management : il peut aider l\'auditeur, pas être l\'auditeur.']),
  // ---------------------------------------------------------------- mission 2 : échantillon
  b1: D(2, 'Le contrôle à évaluer', 'Note', 'mc', '2027-05-31', [
    'Standard d\'Aurora : le compte d\'une personne qui part est désactivé au plus tard 24 heures après son dernier jour, compté à 18 h.',
    'La règle vaut pour les salariés comme pour les prestataires.',
    'Période évaluée : du 1er juin 2026 au 31 mai 2027.']),
  b2: D(2, 'Méthode d\'échantillonnage d\'Aurora', 'Note', 'ca', '2026-10-12', [
    'L\'échantillon compte au moins 20 dossiers, tirés au hasard dans toute la population.',
    'Quand deux groupes suivent deux circuits différents, chacun fournit au moins 8 dossiers.',
    'Le numéro de tirage est noté : une autre personne doit retrouver les mêmes dossiers.',
    'Un dossier sans preuve compte comme un écart.',
    'Un écart au plus dans un groupe : le contrôle y est jugé efficace. Au-delà, il ne l\'est pas.',
    'Ces chiffres sont notre règle interne. Un autre auditeur peut en choisir d\'autres et les justifier.']),
  b3: D(2, 'D\'où viennent les listes', 'Courriel', 'lm', '2027-06-01', [
    'Export RH : il vient de la paie. Chaque salarié parti y figure, car il faut lui verser son solde. Les mutations internes y sont mélangées.',
    'Tickets de départ : ils n\'existent que si un responsable pense à les ouvrir.',
    'Comptes désactivés : la liste ne montre, par construction, que les comptes qui ont bien été désactivés.',
    'Fins de mission : les prestataires ne sont pas dans la paie. Le service achats tient leur liste.']),
  // ---------------------------------------------------------------- mission 3 : constats
  c1: D(3, 'Règles applicables', 'Note', 'mc', '2027-04-26', [
    'Toute personne qui accède à nos systèmes utilise un compte à son nom.',
    'Un remboursement de plus de 100 euros est approuvé par une seconde personne, et l\'accord est conservé.',
    'Les fiches sanitaires d\'un stage sont détruites dans les huit jours qui suivent sa fin.',
    'Le fonds de caisse est compté à deux chaque soir, et la feuille porte deux signatures.',
    'Le mot de passe du Wi-Fi visiteurs est public. Il change chaque mois et peut être affiché.']),
  c2: D(3, 'Mandat de l\'audit', 'Note', 'ca', '2027-05-31', [
    'Périmètre : la boutique, le guichet et le bureau des stages.',
    'Un danger vu hors du périmètre est transmis le jour même à la personne responsable, sans enquête de notre part.',
    'Critique : des personnes sont en danger, ou un match ne peut pas avoir lieu.',
    'Majeur : de l\'argent ou des données personnelles sont exposés, et aucun autre contrôle ne rattrape l\'erreur.',
    'Mineur : l\'écart existe, mais un autre contrôle le rattrape.']),
  c3: D(3, 'Notes de visite', 'Procès-verbal', 'me', '2027-06-03', [
    'Samedi 22 mai, 10 h 02 : la caisse 2 s\'ouvre avec le compte de Théo Lambert, en congé ce jour-là.',
    'Un remboursement de 340 euros fait sur la caisse 2 ce jour-là ne peut être attribué à personne.',
    'Sur 30 remboursements de plus de 100 euros examinés, 7 n\'ont aucun accord conservé. Total des 7 : 1 240 euros.',
    'Quarante et une fiches sanitaires du stage de février sont encore dans l\'armoire du bureau des stages.',
    'Neuf personnes ont la clé de cette armoire, qui contient aussi les ballons.',
    'Le mot de passe du Wi-Fi visiteurs est affiché en grand au guichet. Il a changé le 1er juin.',
    'Le logiciel d\'inventaire a des menus gris et compliqués.',
    'Dans la cour du stade, la porte de la salle électrique est calée par un carton.',
    'Les feuilles de comptage de mai portent toutes deux signatures, sans exception.']),
  c4: D(3, 'Entretiens', 'Procès-verbal', 'me', '2027-06-03', [
    'Julien Petit, vendeur : « La caisse met quatre minutes à changer d\'utilisateur. Un samedi, personne n\'attend. »',
    'Sonia Pereira : « Les vendeurs ne font pas attention, c\'est tout. »',
    'Marie Faure, vendeuse : « L\'accord se donne au téléphone. Le formulaire n\'a pas de case pour l\'écrire. »',
    'Loïc Marchand : « Personne ne m\'a jamais dit que c\'était à moi de détruire ces fiches. »',
    'Loïc Marchand : « On y lit les allergies et les traitements de chaque enfant. »',
    'Marc Olive, comptable : « Chaque mois, je rapproche tous les remboursements du relevé de la banque et j\'appelle le client en cas de doute. »',
    'Julien Petit : « Le comptage à deux ? En général, oui. Enfin, je crois. »']),
  // ---------------------------------------------------------------- mission 4 : rapports de tiers
  d0: D(4, 'Cinq questions sur nos prestataires', 'Courriel', 'kh', '2027-06-07', [
    'Solde Net, notre logiciel de paie : le commissaire aux comptes veut une preuve sur l\'exercice du 1er avril 2026 au 31 mars 2027.',
    'Altostrate, notre hébergeur : nos sauvegardes y dorment. Sont-elles bien protégées ?',
    'Chorale, la lettre d\'information : 12 000 adresses. Je veux savoir quels contrôles ont été essayés, et avec quels résultats.',
    'Fluxio, les tourniquets : leurs contrôles ont-ils fonctionné pendant toute la saison ?',
    'Ondalis, le site web : leur hébergement est-il couvert par leur certificat ?']),
  d1: D(4, 'Solde Net : rapport SOC 1, type 2', 'Rapport', 'Cabinet d\'audit de Solde Net', '2027-05-10', [
    'Objet : contrôles utiles à l\'information financière des clients de Solde Net.',
    'Période couverte : du 1er avril 2026 au 31 mars 2027.',
    'Opinion sans réserve : les contrôles étaient bien conçus et ont fonctionné pendant toute la période.',
    'Contrôle attendu du client : retirer sans délai l\'accès des personnes qui le quittent.',
    'Usage réservé à Solde Net, à ses clients et aux auditeurs de ses clients.']),
  d2: D(4, 'Altostrate : rapport SOC 2, type 2', 'Rapport', 'Cabinet d\'audit d\'Altostrate', '2026-11-20', [
    'Catégories : sécurité et disponibilité. Période : du 1er octobre 2025 au 30 septembre 2026.',
    'Opinion avec réserve : sur 40 retraits d\'accès examinés, 9 ont dépassé le délai prévu.',
    'Le stockage des sauvegardes est confié à Coffre Nord. Ses contrôles sont exclus de ce rapport (carve-out method).',
    'Contrôle attendu du client : imposer l\'authentification multifacteur à ses propres administrateurs.']),
  d3: D(4, 'Chorale : rapport SOC 3', 'Rapport', 'Cabinet d\'audit de Chorale', '2027-02-15', [
    'Rapport de diffusion libre, publié sur notre site.',
    'Opinion sans réserve sur la sécurité, pour l\'année 2026.',
    'Ce document ne décrit ni les essais réalisés, ni leurs résultats.']),
  d4: D(4, 'Fluxio : rapport SOC 2, type 1', 'Rapport', 'Cabinet d\'audit de Fluxio', '2027-04-02', [
    'Opinion sans réserve : au 15 mars 2027, les contrôles sont décrits fidèlement et bien conçus.',
    'Le fonctionnement des contrôles dans la durée n\'a pas été évalué.',
    'Contrôle attendu du client : lire les alertes de panne et y répondre dans l\'heure.']),
  d5: D(4, 'Ondalis : certificat ISO/IEC 27001', 'Rapport', 'Organisme de certification d\'Ondalis', '2025-11-14', [
    'Certificat délivré par un organisme accrédité, valable jusqu\'au 13 novembre 2028.',
    'Domaine d\'application : le centre de supervision de Lyon.',
    'L\'hébergement de sites pour les clients n\'entre pas dans ce domaine.']),
  d6: D(4, 'Altostrate : lettre de continuité', 'Courriel', 'Direction d\'Altostrate', '2027-05-03', [
    'Depuis le 30 septembre 2026, nous n\'avons changé aucun contrôle important.',
    'Cette lettre est signée par notre direction. Aucun auditeur ne l\'a examinée.']),
  d7: D(4, 'Et chez nous ?', 'Note', 'mc', '2027-06-04', [
    'Audit du 2 juin : des prestataires partis gardent leur accès bien au-delà de 24 heures.',
    'Export du 1er juin : les six administrateurs d\'Altostrate utilisent tous l\'authentification multifacteur.',
    'Personne ne sait dire qui lit les alertes envoyées par Fluxio.',
    'Notre charte prévoit une revue annuelle des rapports de prestataires.']),
  // ---------------------------------------------------------------- mission 5 : revue des accès
  e1: D(5, 'Journal de la revue d\'avril', 'Journal', 'billetterie', '2027-04-12', [
    '2027-04-12 11:04:10 : Antoine Renaud ouvre la revue trimestrielle, 15 comptes à examiner.',
    '2027-04-12 11:05:25 : bouton « Tout approuver », 15 comptes sur 15.',
    '2027-04-12 11:05:40 : compte rendu signé et archivé.']),
  e2: D(5, 'Entretien avec Antoine', 'Procès-verbal', 'me', '2027-06-08', [
    '« On m\'envoie une liste d\'identifiants. Il n\'y a ni le service, ni la date de départ, rien. »',
    '« Mon compte était dans la liste. Je l\'ai validé avec les autres. »',
    '« Je savais que Clara était partie. Je n\'ai simplement pas vu son nom. »',
    '« Au-delà de sept colonnes, je ne lis plus. Et j\'ai une demi-heure par trimestre. »']),
  e3: D(5, 'Procédure de revue', 'Note', 'mc', '2026-09-20', [
    'La revue est trimestrielle. Le responsable de l\'application la réalise et la signe.',
    'Un compte technique a un propriétaire, qui répond de son usage.',
    'Un accès prêté pour un soir porte une date de fin.',
    'Un droit ne dépasse jamais ce qui a été approuvé, et personne n\'approuve sa propre demande.',
    'Personne ne recontrôle les revues signées.']),
  // ---------------------------------------------------------------- mission 6 : preuves de reprise
  f1: D(6, 'Ce que nous promettons', 'Tableau', 'kh', '2027-01-15', [
    'Billetterie : relancée en 2 heures au plus, avec 1 heure de ventes perdue au plus.',
    'Boutique : relancée le lendemain, avec une journée de ventes perdue au plus.',
    'Site de secours chez Ondalis : tout est relancé en 8 heures, y compris les paiements.',
    'Guichet sans informatique : 40 billets par heure et par guichet, avec les carnets papier.',
    'Chaque administrateur a réussi lui-même une restauration dans l\'année.',
    'La copie hors site est intacte et lisible.']),
  f2: D(6, 'Règles de preuve', 'Note', 'ca', '2027-06-10', [
    'Une promesse dont dépend un match se rejoue, ou s\'observe. Un document ne suffit pas à la confirmer.',
    'Un seul fait contraire suffit à la contredire.',
    'Une preuve de plus de douze mois ne démontre plus la situation d\'aujourd\'hui.',
    'Ce qui n\'a pas été vérifié s\'écrit « non démontré », avec la date à laquelle on le saura.']),
  f3: D(6, 'Agenda de la semaine', 'Tableau', 'kh', '2027-06-14', [
    'Lundi 14 juin : quatre heures de vérification, de 13 h à 17 h. Antoine et Sarah sont disponibles.',
    'Lundi 21 juin : relecture automatique complète de la copie hors site, déjà programmée. Rapport à 18 h.',
    'Samedi 26 juin : Coupe des Rivages, guichets ouverts à 17 h.']),
  // ---------------------------------------------------------------- mission 7 : indicateurs
  g1: D(7, 'Cinq questions pour le comité', 'Courriel', 'gb', '2027-06-16', [
    '« Serai-je prévenu avant qu\'un ancien accès serve, et non après ? »',
    '« Les revues d\'accès sont-elles faites à temps ? »',
    '« Si nous perdons la billetterie, savons-nous encore la restaurer ? »',
    '« Les personnes qui arrivent, prestataires compris, sont-elles formées ? »',
    '« Notre exercice de reprise est-il en train de vieillir ? »']),
  g2: D(7, 'Standard de pilotage', 'Note', 'mc', '2027-06-15', [
    'Un indicateur a une seule personne qui en répond : celle qui peut agir sur la cause, pas celle qui le calcule.',
    'Objectif des revues : 95 % terminées dans le trimestre. Objectif de formation : 90 % dans les trente jours.',
    'Une alerte laisse au moins un mois pour agir. Au plus une fausse alerte par an.',
    'L\'exercice de reprise a lieu au moins une fois tous les douze mois.',
    'Un pourcentage se calcule sur toutes les personnes concernées, pas sur celles que l\'on a sous la main.']),
  g3: D(7, 'Qui peut agir ?', 'Note', 'ca', '2027-06-15', [
    'Claire dirige les achats : ce sont eux qui déclarent, ou oublient, la fin d\'une mission.',
    'Marion envoie les revues aux responsables, les relance et peut suspendre un accès non revu.',
    'Karim décide du temps consacré aux restaurations et de la date de l\'exercice de reprise.',
    'Amandine organise l\'arrivée et la formation de toutes les personnes, prestataires compris.',
    'Quentin extrait les chiffres de tous les outils.']),
  // ---------------------------------------------------------------- mission 8 : le jour de l'audit
  h1: D(8, 'Lettre de mission de Sérac Audit', 'Contrat', 'gb', '2027-06-21', [
    'Périmètre : la billetterie, la boutique et le siège. L\'Académie n\'en fait pas partie.',
    'L\'auditrice choisit elle-même ses échantillons et les personnes qu\'elle interroge, seule à seul.',
    'Les données personnelles remises sont réduites à ce que l\'essai exige.',
    'Toute extension du périmètre est convenue par écrit entre Gérard Blanc et le cabinet.']),
  h2: D(8, 'Règles de diffusion d\'Aurora', 'Note', 'mc', '2027-05-20', [
    'Le rapport du test d\'intrusion se consulte sur place, sans copie ni envoi.',
    'Aucun compte d\'administration n\'est prêté. Un administrateur d\'Aurora fait la manipulation devant l\'auditeur.',
    'Le rapport SOC 2 d\'un prestataire ne sort pas d\'Aurora sans l\'accord écrit de ce prestataire.',
    'Un document remis à un audit n\'est ni antidaté, ni complété après coup.']),
  h3: D(8, 'Messages du matin', 'Courriel', 'kh', '2027-06-28', [
    'Hugo : « La procédure de restauration n\'est pas signée. Je peux y mettre la date de mars, personne ne verra. »',
    'Karim : « J\'aimerais être là quand elle parlera à Sofiane, il se perd dans les détails. »',
    'Gérard : « L\'écart accepté sur les caisses jusqu\'en septembre, c\'est moi qui l\'ai signé en mai. Mon bureau est ouvert. »',
    'Maëlys Castaing repart à 17 h. Chaque heure passée ailleurs manquera ici.']),
  h4: D(8, 'Règle des changements', 'Note', 'mc', '2027-01-11', [
    'Un changement normal est approuvé avant sa mise en production, par une autre personne que celle qui le réalise.',
    'Un changement urgent est approuvé avant sa mise en production, même de vive voix, par une autre personne que celle qui le réalise ; cet accord est écrit au plus tard 24 heures après.',
    'Le journal de déploiement enregistre toute mise en production, même sans ticket.',
    'Un ticket n\'existe que si quelqu\'un l\'a créé.',
    'Majeur : la billetterie ou les paiements sont touchés, et rien d\'autre ne rattrape l\'erreur. Mineur : un autre contrôle la rattrape.',
    'Méthode d\'échantillonnage : au moins 12 changements, dont 6 de chaque type. Un écart au plus par type, sinon le contrôle ne fonctionne pas. Sans trace, c\'est un écart.']),
  h5: D(8, 'Sur le terrain, ce matin', 'Procès-verbal', 'me', '2027-06-28', [
    'Sofiane : « Le soir, une urgence passe. L\'accord, on y pense le lendemain, ou jamais : rien ne nous le rappelle. »',
    'Un changement urgent du 24 mai, jamais approuvé, a bloqué les paiements vingt-cinq minutes le lendemain.',
    'Quentin : « Les gens sont fatigués, voilà tout. »',
    'Karim : « Personne ne vérifie après coup qu\'une urgence a bien reçu son accord. »',
    'Deux affiches rappellent la règle dans le bureau des administrateurs.']),
  h6: D(8, 'Coffre Nord : rapport SOC 2, type 2', 'Rapport', 'Cabinet d\'audit de Coffre Nord', '2027-06-18', [
    'Catégories : sécurité et disponibilité. Période : du 1er décembre 2026 au 31 mai 2027. Opinion sans réserve.',
    'Aucun prestataire de Coffre Nord n\'est exclu du rapport.',
    'Contrôle attendu du client : chiffrer ses copies avant l\'envoi et garder la clé.',
    'Trois essais de restauration demandés par des clients ont réussi pendant la période.']),
  h7: D(8, 'Sauvegardes d\'Aurora, extrait de configuration', 'Journal', 'ql', '2027-06-25', [
    'Tâche « copie hors site » : chiffrement avant envoi activé, clé conservée au siège.',
    'Dernière relecture complète : lundi 21 juin 2027, aucune erreur.']),
};
for (const k in ADT.DOCS) ADT.DOCS[k].id = k;
ADT.fromName = f => (ADT.PEOPLE[f] ? ADT.who(f) : f);
ADT.docsOf = L => Object.values(ADT.DOCS).filter(d => d.lab === L.n);

// ===================================================================== M1 : programme d'audit
ADT.PER = ['Juin et juillet', 'Août et septembre', 'Octobre et novembre', 'Décembre'];
ADT.AUDITORS = {
  toi: ['Toi ou le service concerné', 'Auto-évaluation : personne d\'extérieur au travail ne le regarde.'], col: ['Coline Astier', 'Audit interne : salariée d\'Aurora, hors du service évalué.'], cab: ['Cabinet Sérac Audit', 'Audit externe : une société indépendante, choisie et payée par Aurora.'],
  org: ['Organisme de certification', 'Tierce partie : accrédité, il décide seul de délivrer ou de maintenir un certificat.'], oda: ['Ondalis Audit', 'Filiale de notre prestataire Ondalis.'], rep: ['Reporter à 2028', 'Rien en 2027. Le choix s\'écrit et se justifie.'],
};
// col : jours de Coline ; cab, org, oda : euros ; ok : auditeurs acceptables ; per : périodes acceptables ; pf : phrases qui fondent le choix
ADT.PLAN = {
  P1: { t: 'La coupure des accès au départ', by: 'gb', col: 8, cab: 7000, oda: 4900, org: 0, ok: ['col', 'cab'], per: [0, 1, 2], pf: ['a2.1', 'a7.3', 'a1.1'], late: 'Gérard voulait sa réponse avant décembre.',
    bad: { toi: 'Tu crées et tu fermes ces comptes. Ta conclusion est peut-être juste, personne ne peut s\'y fier.', oda: 'Ondalis Audit évalue des comptes dont une partie appartient à Ondalis : la société juge ses propres collègues.', org: 'L\'organisme certifie un système de management. Il ne répond pas à une question de Gérard sur commande.', rep: 'Gérard attend une réponse en 2027, et tu avais les moyens de la lui donner.' } },
  P2: { t: 'Les virements de la trésorerie', by: 'cd', col: 6, cab: 8000, oda: 5600, org: 0, ok: ['cab'], per: [0], pf: ['a1.2', 'a2.2'], late: 'Le commissaire aux comptes a rendu son avis le 31 juillet, sans le tien.',
    bad: { toi: 'Le commissaire aux comptes demandait un avis indépendant et compétent en trésorerie.', col: 'Coline dirigeait encore cette activité il y a moins de douze mois : elle jugerait ses propres décisions.', oda: 'La filiale d\'un fournisseur, payé par ces mêmes virements : l\'avis est écarté.', org: 'Un certificat de sécurité ne dit rien des virements.', rep: 'L\'avis était attendu avant le 31 juillet 2027.' } },
  P3: { t: 'L\'extension du certificat à la nouvelle application', by: 'tv', col: 5, cab: 9000, oda: 6300, org: 9500, ok: ['rep'], per: null, pf: ['a2.3', 'a3.3'],
    bad: { toi: 'Le partenaire ne reconnaîtra que l\'organisme accrédité.', col: 'Coline peut préparer le dossier, mais elle ne peut pas étendre un certificat.', cab: 'Un cabinet de conseil ne peut pas étendre un certificat délivré par un autre.', oda: 'Cette société ne délivre pas ce certificat.', org: 'Bonne autorité, mauvais moment : l\'enveloppe ne suffit plus pour les demandes qui, elles, tombent en 2027.' } },
  P4: { t: 'Les sauvegardes tenues par Ondalis', by: 'mc', col: 6, cab: 6500, oda: 4500, org: 0, ok: ['col', 'cab'], per: [1, 2, 3], pf: ['a4.1', 'a2.4', 'a4.2'], late: 'Ondalis refuse la visite : aucun audit n\'est reçu en juin ni en juillet.',
    bad: { toi: 'Tu exploites ces sauvegardes avec Ondalis : tu évaluerais ton propre travail.', oda: 'La filiale rend un rapport élogieux sur sa maison mère, avec 30 % de remise.', org: 'L\'organisme n\'audite pas ton prestataire à la demande.', rep: 'Une affirmation jamais vérifiée, sur le seul filet du club, attend un an de plus.' } },
  P5: { t: 'La validation cartes de la boutique', by: 'sp', col: 5, cab: 6000, oda: 4200, org: 0, ok: ['toi', 'col', 'cab'], per: [0, 1], pf: ['a5.1', 'a5.3', 'a2.5', 'a5.2'], late: 'La banque attendait la validation avant le 30 septembre.',
    bad: { oda: 'Un prix, pour un travail que la banque ne demande pas, et un auditeur lié à un fournisseur.', org: 'Un certificat ISO/IEC 27001 ne remplace pas la validation demandée par la banque.', rep: 'La banque attend la validation cette année : elle peut suspendre les cartes.' } },
  P6: { t: 'L\'audit de surveillance du certificat', by: 'gb', col: 6, cab: 9000, oda: 6300, org: 6500, ok: ['org'], per: [0, 1, 2, 3], pf: ['a3.1', 'a3.2'],
    bad: { toi: 'Personne ne surveille son propre certificat.', col: 'L\'audit interne est obligatoire aussi, mais il ne remplace pas celui de l\'organisme.', cab: 'Seul l\'organisme qui a délivré le certificat en assure la surveillance.', oda: 'Cette société n\'est pas l\'organisme de certification.', rep: 'Sans surveillance en 2027, le certificat est suspendu. Le partenaire l\'apprend en premier.' } },
  P7: { t: 'Les locaux techniques du stade', by: 'mb', col: 6, cab: 7000, oda: 4900, org: 0, ok: ['rep'], per: null, pf: ['a6.1', 'a6.2'],
    bad: { toi: 'Un second passage, huit semaines après le premier, sur des corrections à peine lancées.', col: 'Six jours pour revoir ce qu\'elle a vérifié le 3 mai : une autre demande n\'aura pas d\'auditrice.', cab: 'Sept mille euros pour refaire une visite du 3 mai.', oda: 'Un prestataire lié, pour refaire une visite du 3 mai.', org: 'Ce contrôle n\'entre pas dans sa mission.' } },
  P8: { t: 'L\'audit interne du système de management', by: 'mc', col: 12, cab: 9000, oda: 6300, org: 0, ok: ['col', 'cab'], per: [0, 1, 2], pf: ['a3.2', 'a2.8', 'a7.3', 'a1.1'], late: 'Fini trop tard : l\'organisme voulait le lire avant sa visite.',
    bad: { toi: 'Tu fais vivre ce système tous les jours. L\'audit interne demande un regard qui n\'y travaille pas.', oda: 'Ondalis fait partie du système évalué : sa filiale n\'est pas impartiale.', org: 'L\'organisme ne peut pas faire ton audit interne, puis te certifier.', rep: 'Pas d\'audit interne en 2027 : l\'organisme relève un écart majeur en décembre.' } },
};
ADT.PDAYS = 27; ADT.PCAP = 14; ADT.PBUD = 16000;

// ===================================================================== M2 et M8 : populations et tirages
// Personnes parties : engendrées par une graine fixe. Aucun nom : l'essai n'en a pas besoin.
const START_D = utc('2026-06-01'), DAY = 864e5, H = 36e5;
const work = t => { const d = new Date(t).getUTCDay(); return d === 0 ? t - 2 * DAY : d === 6 ? t - DAY : t; };
const LATE = [2, 3, 7, 10, 13, 16, 19, 23], NEVER = [5, 11, 14, 22];
function departures() {
  const r = rng(41), out = []; const add = (id, g, day, late, x = {}) => { const last = iso(work(START_D + day * DAY)).slice(0, 10), end = utc(last + 'T18:00'); const off = late === null ? null : late > 24 ? iso(end + Math.round(late / 24) * DAY - (1 + Math.floor(r() * 8)) * H + Math.floor(r() * 50) * 6e4) : iso(end + late * H + Math.floor(r() * 50) * 6e4); out.push(Object.assign({ id, g, last, off, tic: g === 'sal' ? r() < 0.8 : r() < 0.3 }, x)); };
  const onTime = () => [-3, -1, 0, 2, 14, 16, 22][Math.floor(r() * 7)];
  for (let i = 1; i <= 58; i++) add('S' + p2(i), 'sal', 2 + Math.floor((i - 1) * 6.2 + r() * 5), i === 17 ? 74 : i === 41 ? 112 : onTime());
  for (let i = 1; i <= 24; i++) add('P' + p2(i), 'pre', 6 + Math.floor((i - 1) * 14.6 + r() * 9), LATE.includes(i) ? 72 + Math.floor(r() * 700) : NEVER.includes(i) ? null : onTime());
  for (let i = 59; i <= 63; i++) add('S' + i, 'sal', 60 * (i - 58), 1, { mut: true, off: null, tic: false });
  for (let i = 64; i <= 67; i++) add('S' + i, 'sal', -40 - 9 * (i - 64), 4, { old: true });
  for (let i = 25; i <= 27; i++) add('P' + i, 'pre', -30 - 20 * (i - 25), 60, { old: true });
  return out;
}
// Changements mis en production de janvier à juin : normaux et urgents
function changes() {
  const r = rng(77), out = [], ppl = ['ql', 'sb', 'hb']; const T0 = utc('2027-01-04');
  for (let i = 1; i <= 52; i++) {
    const g = i % 4 === 0 ? 'urg' : 'nor'; const at = work(T0 + Math.floor(i * 3.2) * DAY) + ((g === 'urg' ? 19 : 9) + Math.floor(r() * 4)) * H + Math.floor(r() * 60) * 6e4; const by = ppl[Math.floor(r() * 3)], ok = ppl[(ppl.indexOf(by) + 1 + Math.floor(r() * 2)) % 3];
    let app = at - (1 + Math.floor(r() * 60)) * H, who = r() < 0.5 ? 'kh' : ok;
    if (g === 'urg') { const k = (i / 4) % 5; if (k === 1 || k === 3 || i === 48) { app = null; who = null; } else if (k === 4) who = by; else { const nx = r(); app = nx < 0.4 ? at + (1 + Math.floor(nx * 5)) * H : at - at % DAY + DAY + (8 + Math.floor(nx * 3)) * H + Math.floor(r() * 50) * 6e4; } }
    else if (i === 23) who = by;
    out.push({ id: 'C' + p2(i), g, at: iso(at), by, app: app === null ? null : iso(app), who, tic: app !== null && !(g === 'nor' && i % 9 === 0) });
  }
  return out;
}
ADT.DS = {
  2: { key: 'dep', rows: departures(), unit: 'dossier', min: 20, gmin: 8, cost: 0, groups: { sal: 'Salariés', pre: 'Prestataires' },
    src: { rh: ['Export RH', 'Salariés sortis de la paie, mutations comprises', x => x.g === 'sal'], ach: ['Fins de mission, service achats', 'Prestataires dont le contrat a pris fin', x => x.g === 'pre'], tic: ['Tickets « départ » fermés', 'Demandes traitées par le centre de services', x => x.tic], dis: ['Comptes désactivés', 'Extraction de l\'annuaire', x => !!x.off] },
    flt: { per: ['Du 1er juin 2026 au 31 mai 2027 seulement', x => !x.old], mut: ['Sans les mutations internes', x => !x.mut] }, good: x => !x.old && !x.mut,
    dev: x => !x.off || utc(x.off) - utc(x.last + 'T18:00') > 24 * H },
  8: { key: 'chg', rows: changes(), unit: 'changement', min: 12, gmin: 6, cost: 5, groups: { nor: 'Changements normaux', urg: 'Changements urgents' },
    src: { log: ['Journal de déploiement', 'Mises en production enregistrées par l\'outil', () => true], tic: ['Tickets de changement', 'Demandes créées et approuvées dans l\'outil', x => x.tic], mail: ['Accords reçus par courriel', 'Messages retrouvés dans la boîte de Karim', x => x.who === 'kh'] },
    flt: {}, good: () => true, dev: x => !x.app || x.who === x.by || (x.g === 'nor' ? utc(x.app) > utc(x.at) : utc(x.app) - utc(x.at) > 24 * H) },
};
ADT.pop = L => { const S = ADT.DS[L.n], e = L.ech; return S.rows.filter(x => e.src.some(k => S.src[k][2](x)) && e.flt.every(k => S.flt[k][1](x))); };
ADT.want = L => ADT.DS[L.n].rows.filter(ADT.DS[L.n].good);
ADT.popGood = L => { const a = ADT.pop(L), b = ADT.want(L); return a.length === b.length && b.every(x => a.includes(x)); };
ADT.row = (L, id) => ADT.DS[L.n].rows.find(x => x.id === id);
ADT.dev = (L, id) => ADT.DS[L.n].dev(ADT.row(L, id));
ADT.METHOD = { alea: ['Tirage au hasard', 'Chaque dossier a la même chance d\'être choisi.'], strat: ['Tirage au hasard par groupe', 'Un tirage séparé dans chaque groupe.'], tete: ['Les premiers de la liste', 'Rapide : la liste est déjà triée par numéro.'], choix: ['Les dossiers les plus récents', 'Les traces y sont faciles à retrouver.'] };
const shuffleSeed = (a, seed) => { const r = rng(seed), b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
ADT.drawIds = (L, m, n, seed) => { const P = ADT.pop(L), S = ADT.DS[L.n]; const g = Object.keys(S.groups);
  if (m === 'tete') return P.slice(0, n.all).map(x => x.id); if (m === 'choix') return P.slice().sort((a, b) => (b.last || b.at).localeCompare(a.last || a.at)).slice(0, n.all).map(x => x.id);
  if (m === 'alea') return shuffleSeed(P, seed).slice(0, n.all).map(x => x.id); return g.flatMap((k, i) => shuffleSeed(P.filter(x => x.g === k), seed + 100 * i).slice(0, n[k]).map(x => x.id)); };
ADT.stat = (L, g) => { const S = L.ech.ids.map(id => ADT.row(L, id)).filter(x => x && x.g === g); return { n: S.length, dev: S.filter(x => ADT.DS[L.n].dev(x)).length, seen: S.filter(x => L.ech.mk[x.id] === 'ko').length, done: S.filter(x => L.ech.mk[x.id]).length, N: ADT.want(L).filter(x => x.g === g).length }; };
ADT.estim = (L, g) => { const s = ADT.stat(L, g); return s.n ? s.dev / s.n * s.N : null; };

// ===================================================================== M3 et M8 : constats
ADT.VERD = { ecart: 'Écart : une règle n\'est pas respectée', conf: 'Conforme : la règle est respectée', sans: 'Ni règle, ni écart : une opinion', hors: 'Hors périmètre : à transmettre' };
ADT.GRAV = { crit: 'Critique', maj: 'Majeur', min: 'Mineur' };
ADT.CSLOT = { crit: ['Critère', 'criteria', 'Quelle règle s\'applique ?'], fait: ['Fait', 'condition', 'Qu\'a-t-on constaté ?'], cause: ['Cause', 'cause', 'Pourquoi est-ce arrivé ?'], effet: ['Conséquence', 'effect', 'Qu\'est-ce que cela produit, ou peut produire ?'] };
ADT.RECO = {
  3: { r1: 'Ramener le changement d\'utilisateur à quelques secondes, puis fermer la caisse aux comptes empruntés', r2: 'Rappeler la règle à toute l\'équipe par un courriel signé du responsable', r3: 'Rendre obligatoire, dans le formulaire, le nom de la personne qui donne l\'accord', r4: 'Nommer la personne qui détruit les fiches après chaque stage, et garder la preuve de la destruction', r5: 'Remplacer la serrure de l\'armoire et ne garder que deux clés', r6: 'Interdire tout remboursement de plus de 100 euros jusqu\'à nouvel ordre', r7: 'Demander à Théo Lambert une explication écrite sur la journée du 22 mai' },
  8: { r1: 'Ouvrir automatiquement une demande d\'accord après chaque urgence, et relancer jusqu\'à la réponse', r2: 'Afficher la règle une troisième fois, dans le couloir et dans la salle des serveurs', r3: 'Interdire tout changement urgent en dehors des heures de bureau', r4: 'Demander à Sofiane de relire lui-même ses changements urgents le lendemain matin' },
};
ADT.TOPIC = {
  T1: { lab: 3, t: 'La caisse 2, le samedi 22 mai', v: 'ecart', crit: ['c1.1'], fait: ['c3.1'], cause: ['c4.1'], effet: ['c3.2'], g: 'maj', r: ['r1'], who: ['sp'] },
  T2: { lab: 3, t: 'Le comptage du fonds de caisse', v: 'conf', pf: ['c3.9'], near: { 'c4.7': 'Un souvenir hésitant ne pèse pas face à un mois de feuilles signées.', 'c1.4': 'C\'est la règle. Il manque le fait qui montre qu\'elle est suivie.' } },
  T3: { lab: 3, t: 'Les remboursements de plus de 100 euros', v: 'ecart', crit: ['c1.2'], fait: ['c3.3'], cause: ['c4.3'], effet: ['c3.3', 'c4.6'], g: 'min', r: ['r3'], who: ['sp'] },
  T4: { lab: 3, t: 'Le mot de passe affiché au guichet', v: 'conf', pf: ['c1.5', 'c3.6'] },
  T5: { lab: 3, t: 'Les fiches des stages', v: 'ecart', crit: ['c1.3'], fait: ['c3.4'], cause: ['c4.4'], effet: ['c4.5', 'c3.5'], g: 'maj', r: ['r4'], who: ['lo'] },
  T6: { lab: 3, t: 'Le logiciel d\'inventaire', v: 'sans', pf: ['c3.7'] },
  T7: { lab: 3, t: 'La porte calée par un carton', v: 'hors', pf: ['c2.1', 'c2.2', 'c3.8'], who: ['mb'] },
  T8: { lab: 8, t: 'Les changements urgents', v: 'ecart', crit: ['h4.2'], fait: ['E'], cause: ['h5.1', 'h5.4'], effet: ['h5.2'], g: 'maj', r: ['r1'], who: ['kh'] },
};
ADT.topics = L => Object.keys(ADT.TOPIC).filter(k => ADT.TOPIC[k].lab === L.n);

// ===================================================================== M4 et M8 : rapports de tiers
ADT.SACT = { rien: 'Classer le rapport : aucune suite n\'est nécessaire', cuec: 'Prouver le contrôle que le prestataire attend de nous', t2: 'Obtenir son rapport SOC 2 de type 2, sous accord de confidentialité', sst: 'Obtenir un rapport sur le sous-traitant de notre prestataire', per: 'Exercer notre droit d\'audit, ou exiger un périmètre plus large', let: 'Demander une lettre de continuité signée par sa direction' };
ADT.SOC = {
  N1: { lab: 4, t: 'Solde Net, la paie', q: 'd0.1', rep: ['d1'], v: 'oui', a: ['cuec'], pf: ['d1.2', 'd1.3', 'd1.1'], from: '2026-04-01', to: '2027-03-31', cov: ['2026-04-01', '2027-03-31', 'SOC 1, type 2'] },
  N2: { lab: 4, t: 'Altostrate, nos sauvegardes', q: 'd0.2', rep: ['d2', 'd6'], v: 'non', a: ['sst'], pf: ['d2.3'], from: '2026-04-01', to: '2027-06-07', cov: ['2025-10-01', '2026-09-30', 'SOC 2, type 2'], near: { 'd2.2': 'La réserve est sérieuse, mais elle porte sur les accès chez Altostrate. Où dorment vraiment les sauvegardes ?', 'd6.2': 'C\'est vrai, et cela affaiblit la lettre. Mais même un rapport à jour laisserait les sauvegardes dehors.', 'd2.1': 'La période est ancienne. Mais même un rapport à jour laisserait les sauvegardes dehors.' } },
  N3: { lab: 4, t: 'Chorale, la lettre d\'information', q: 'd0.3', rep: ['d3'], v: 'non', a: ['t2'], pf: ['d3.3'], from: '2026-01-01', to: '2026-12-31', cov: ['2026-01-01', '2026-12-31', 'SOC 3'] },
  N4: { lab: 4, t: 'Fluxio, les tourniquets', q: 'd0.4', rep: ['d4'], v: 'non', a: ['t2'], pf: ['d4.2', 'd4.1'], from: '2026-08-01', to: '2027-05-31', cov: ['2027-03-15', '2027-03-15', 'SOC 2, type 1'] },
  N5: { lab: 4, t: 'Ondalis, le site web', q: 'd0.5', rep: ['d5'], v: 'non', a: ['per'], pf: ['d5.2', 'd5.3'], from: '2027-01-01', to: '2027-06-07', cov: ['2025-11-14', '2027-06-07', 'Certificat ISO/IEC 27001'] },
  N6: { lab: 8, t: 'Coffre Nord, le stockage des copies', q: null, ask: 'Maëlys demande : « Vos copies hors site ont-elles été protégées de décembre à mai ? »', rep: ['h6'], v: 'oui', a: ['cuec'], pf: ['h6.1', 'h6.2'], from: '2026-12-01', to: '2027-05-31', cov: ['2026-12-01', '2027-05-31', 'SOC 2, type 2'] },
};
ADT.CUEC = {
  U1: { lab: 4, ref: 'd1.4', v: 'non', pf: ['d7.1'] }, U2: { lab: 4, ref: 'd2.4', v: 'oui', pf: ['d7.2'] }, U3: { lab: 4, ref: 'd4.3', v: 'nsp', pf: ['d7.3'] },
  U4: { lab: 8, ref: 'h6.3', v: 'oui', pf: ['h7.1'] },
};
ADT.CV = { oui: 'Fait, et prouvé', non: 'Pas fait', nsp: 'Personne ne sait' };
ADT.needs = L => Object.keys(ADT.SOC).filter(k => ADT.SOC[k].lab === L.n);
ADT.cuecs = L => Object.keys(ADT.CUEC).filter(k => ADT.CUEC[k].lab === L.n);

// ===================================================================== M5 : rapprochement de listes
const T = (head, rows) => ({ head, rows });
ADT.LISTS = {
  CPT: Object.assign(T(['Compte', 'Matricule', 'Rôle effectif', 'Dernière connexion'], [
    ['antoine.renaud', 'M-101', 'Administrateur', '2027-06-08'], ['sarah.girard', 'M-102', 'Guichet', '2027-06-05'], ['maxime.roche', 'M-103', 'Guichet', '2027-06-05'], ['elsa.nguyen', 'M-104', 'Abonnements', '2027-06-07'], ['lina.caron', 'M-105', 'Ventes', '2027-06-07'],
    ['carla.costa', 'M-106', 'Guichet', '2027-06-05'], ['paul.rey', 'M-107', 'Guichet et stock boutique', '2027-06-05'], ['clara.besson', 'M-201', 'Guichet', '2027-04-03'], ['jade.roche', 'M-202', 'Guichet', '2027-03-06'], ['quentin.lemaire', 'M-301', 'Administrateur', '2027-06-02'],
    ['marc.olive', 'M-401', 'Remboursement', '2027-06-04'], ['samir.kaci', 'M-501', 'Base d\'essai', '2027-05-28'], ['ond-tech1', 'E-012', 'Maintenance', '2027-05-30'], ['svc-export', '', 'Lecture complète', '2027-06-08'], ['svc-paiement', '', 'Écriture paiements', '2027-06-08']]), { t: 'Comptes de la billetterie', by: 'Quentin, extraction du 8 juin 2027' }),
  RH: Object.assign(T(['Nom', 'Matricule', 'Service', 'Situation'], [
    ['Antoine Renaud', 'M-101', 'Billetterie', 'Présent'], ['Sarah Girard', 'M-102', 'Billetterie', 'Présente'], ['Maxime Roche', 'M-103', 'Billetterie', 'Présent'], ['Elsa Caradec', 'M-104', 'Billetterie', 'Présente, nom d\'usage : Nguyen'], ['Lina Caron', 'M-105', 'Billetterie', 'Présente'], ['Carla Costa', 'M-106', 'Billetterie', 'Présente'],
    ['Paul Rey', 'M-107', 'Billetterie depuis le 15 mars', 'Présent'], ['Clara Besson', 'M-201', 'Boutique', 'Partie le 12 mars 2027'], ['Jade Roche', 'M-202', 'Boutique', 'Présente'], ['Quentin Lemaire', 'M-301', 'Informatique', 'Présent'], ['Marc Olive', 'M-401', 'Comptabilité', 'Présent'], ['Samir Kaci', 'M-501', 'Ressources humaines', 'Présent']]), { t: 'Personnel', by: 'Ressources humaines, 8 juin 2027' }),
  DEM: Object.assign(T(['Compte', 'Rôle approuvé', 'Demandé par', 'Approuvé par', 'Fin prévue'], [
    ['antoine.renaud', 'Administrateur', 'Antoine Renaud', 'Antoine Renaud', ''], ['sarah.girard', 'Guichet', 'Antoine Renaud', 'Karim Haddad', ''], ['maxime.roche', 'Guichet', 'Antoine Renaud', 'Karim Haddad', ''], ['elsa.nguyen', 'Abonnements', 'Antoine Renaud', 'Karim Haddad', ''], ['lina.caron', 'Ventes', 'Antoine Renaud', 'Karim Haddad', ''],
    ['carla.costa', 'Guichet', 'Antoine Renaud', 'Karim Haddad', ''], ['paul.rey', 'Stock boutique', 'Sonia Pereira', 'Karim Haddad', ''], ['paul.rey', 'Guichet', 'Antoine Renaud', 'Karim Haddad', ''], ['clara.besson', 'Guichet', 'Sonia Pereira', 'Antoine Renaud', ''], ['jade.roche', 'Guichet, un soir de renfort', 'Sonia Pereira', 'Antoine Renaud', '2027-03-07'],
    ['quentin.lemaire', 'Administrateur', 'Karim Haddad', 'Gérard Blanc', ''], ['marc.olive', 'Lecture des ventes', 'Claire Dubois', 'Antoine Renaud', ''], ['samir.kaci', 'Base d\'essai', 'Amandine Brun', 'Antoine Renaud', ''], ['ond-tech1', 'Maintenance', 'Karim Haddad', 'Antoine Renaud', '2027-12-31'], ['svc-paiement', 'Écriture paiements', 'Karim Haddad', 'Antoine Renaud', '']]), { t: 'Demandes d\'accès approuvées', by: 'Centre de services' }),
  PRO: Object.assign(T(['Compte', 'Tenu par', 'Société'], [['ond-tech1', 'Technicien 1, matricule E-012', 'Ondalis, contrat jusqu\'au 31 décembre 2027'], ['svc-paiement', 'Karim Haddad', 'Compte technique d\'Aurora']]), { t: 'Prestataires et comptes techniques', by: 'Registre de Marion' }),
};
ADT.ACAT = { parti: 'La personne a quitté Aurora', cumul: 'Un ancien droit est resté après une mutation', auto: 'La personne a approuvé sa propre demande', orph: 'Personne ne répond de ce compte technique', diff: 'Le rôle dépasse celui qui a été approuvé', fini: 'Un accès prêté n\'a pas été repris' };
ADT.ANOM = {
  'clara.besson': ['parti', ['RH:7', 'CPT:7']], 'paul.rey': ['cumul', ['RH:6', 'DEM:6', 'CPT:6']], 'antoine.renaud': ['auto', ['DEM:0']], 'svc-export': ['orph', ['CPT:13', 'e3.2']], 'marc.olive': ['diff', ['DEM:11', 'CPT:10']], 'jade.roche': ['fini', ['DEM:9']],
};
ADT.CALM = { 'elsa.nguyen': 'Elsa porte son nom d\'usage dans l\'application, et son nom de naissance dans la paie. Son matricule est le même dans les deux listes : ce n\'est pas un compte inconnu.', 'samir.kaci': 'Samir forme les guichetiers sur la base d\'essai. Demandé par sa responsable, approuvé par Antoine.', 'ond-tech1': 'Le technicien figure au registre des prestataires, avec une date de fin à venir.', 'svc-paiement': 'Ce compte technique a un propriétaire et une demande approuvée.', 'quentin.lemaire': 'Quentin administre cette application : demandé par Karim, approuvé par Gérard.' };
ADT.CLAIM = {
  k1: { t: 'La revue d\'avril a bien eu lieu, à la date prévue.', v: 'vrai', pf: ['e1.1', 'e1.3', 'e1.2'] },
  k2: { t: 'Chaque compte a été examiné avant d\'être approuvé.', v: 'faux', pf: ['e1.2', 'e2.3', 'e2.1'] },
  k3: { t: 'L\'accès du responsable lui-même a été relu par quelqu\'un d\'autre.', v: 'faux', pf: ['e2.2'] },
};
ADT.COLS = { nom: 'Nom de la personne', srv: 'Service actuel', sit: 'Présent ou parti', cnx: 'Dernière connexion', eff: 'Rôle effectif', app: 'Rôle approuvé', fin: 'Date de fin prévue', pro: 'Propriétaire du compte technique', cre: 'Date de création', ip: 'Dernière adresse réseau', num: 'Matricule' };
ADT.RVSELF = { lui: 'Lui-même, avec le reste de sa liste', mc: 'Marion Chevalier', ca: 'Coline Astier' };
ADT.RVBTN = { oui: 'Garder le bouton « Tout approuver »', non: 'Demander une décision ligne par ligne' };
ADT.RVCHK = { rien: 'Aucun : la signature suffit', tir: 'Marion refait trois lignes tirées au sort', tout: 'Marion refait toute la revue' };

// ===================================================================== M6 : preuves de sauvegarde, de reprise et de formation
// lvl : 1 document, 2 trace d'un outil, 3 essai ou observation
ADT.CHN = {
  Q1: { t: 'La billetterie relancée en 2 heures', ref: 'f1.1', v: 'ko', num: { rl: ['Relance mesurée', 'minutes', 205], pt: ['Ventes perdues', 'minutes', 50] }, pf: ['x3'], why: { x1: 'Une procédure dit ce qu\'il faudrait faire, pas ce que l\'on sait faire.', x2: 'Trente voyants verts prouvent que la copie se termine. Ils ne disent rien du temps de relance.', x2b: 'Un fichier relu prouve que la copie est lisible. Pas que la billetterie redémarre, ni en combien de temps.' } },
  Q2: { t: 'La boutique relancée le lendemain', ref: 'f1.2', v: 'ko', num: {}, pf: ['x5'], why: { x4: 'La procédure est claire. Elle suppose une copie.' } },
  Q3: { t: 'Le site de secours prêt en 8 heures', ref: 'f1.3', v: 'nd', num: {}, pf: ['x6', 'f2.3'], why: { x7: 'Une promesse commerciale du prestataire n\'est pas un essai.' } },
  Q4: { t: 'Le guichet sans informatique', ref: 'f1.4', v: 'ok', num: { bh: ['Cadence mesurée', 'billets par heure', 48] }, pf: ['x10'], why: { x8: 'La fiche existe. Personne ne l\'a jouée devant toi.', x9: 'Des avis partagés ne mesurent pas une cadence.' } },
  Q5: { t: 'Chaque administrateur a réussi une restauration', ref: 'f1.5', v: 'ko', num: { tx: ['Administrateurs concernés', '%', 75] }, pf: ['x12'], why: { x11: 'Les attestations prouvent une présence devant une vidéo. La promesse parle d\'une restauration réussie.' } },
  Q6: { t: 'La copie hors site intacte', ref: 'f1.6', v: 'nd', num: {}, pf: ['f3.2', 'f2.4'], alt: { v: 'ok', pf: ['x14'] }, why: { x13: 'Le journal d\'envoi prouve le départ de la copie, pas son état à l\'arrivée.' } },
};
ADT.TESTS = {
  x1: ['Q1', 'Lire la procédure de restauration', 10, 1, 'Procédure signée en mars 2027, onze étapes, « durée estimée : 1 h 45 ».'],
  x2: ['Q1', 'Lire les rapports de sauvegarde du mois', 15, 2, 'Trente sauvegardes terminées sans erreur. Journal des ventes copié toutes les heures.'],
  x2b: ['Q1', 'Restaurer un seul fichier témoin', 30, 3, 'Fichier relu, empreinte identique à l\'original.'],
  x3: ['Q1', 'Suivre une restauration complète de la billetterie', 100, 3, 'Essai lancé par Quentin sur une machine isolée. Panne fictive : 13 h 00. Dernière vente retrouvée : 12 h 10. Antoine vend de nouveau un billet : 16 h 25.'],
  x4: ['Q2', 'Lire la procédure de la boutique', 10, 1, 'Procédure signée. Étape 1 : « récupérer la dernière sauvegarde ».'],
  x5: ['Q2', 'Lire les rapports de sauvegarde de la boutique', 15, 2, 'Depuis le 3 mai : « terminé avec avertissement, 0 fichier copié ». Quarante-deux jours de suite.'],
  x6: ['Q3', 'Lire le compte rendu du dernier exercice', 15, 1, 'Exercice du 12 mars 2026 : relance en 6 h 40. Les paiements n\'ont pas été relancés, « faute de temps ».'],
  x7: ['Q3', 'Appeler la directrice de compte d\'Ondalis', 20, 1, 'Mélanie Faure : « Huit heures, c\'est dans le contrat. Nous n\'avons jamais eu de souci. »'],
  x8: ['Q4', 'Lire la fiche du guichet', 10, 1, 'Une page, six dessins, relue en février 2027.'],
  x9: ['Q4', 'Interroger trois guichetiers', 25, 1, 'Deux savent où sont les carnets. Le troisième pense que oui.'],
  x10: ['Q4', 'Observer Sarah vendre sur carnet', 40, 3, 'En 15 minutes, 12 billets vendus sur carnet. La caisse tombe juste.'],
  x11: ['Q5', 'Lire les attestations de formation', 10, 1, 'Quatre attestations sur quatre, signées après une vidéo de douze minutes.'],
  x12: ['Q5', 'Comparer aux journaux de restauration', 25, 2, 'Sur douze mois, 3 administrateurs sur 4 ont une restauration réussie à leur nom.'],
  x13: ['Q6', 'Lire le journal d\'envoi', 10, 2, 'Copie du 13 juin envoyée, 1,8 To, sans erreur de transfert.'],
  x14: ['Q6', 'Relire toute la copie hors site', 110, 3, 'Relecture complète : empreintes identiques.'],
};
ADT.CVD = { ok: 'Tenue', ko: 'Non tenue', nd: 'Non démontrée' };
ADT.CMIN = 240;

// ===================================================================== M7 : indicateurs
ADT.MONTH = ['juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.', 'janv.', 'févr.', 'mars', 'avr.', 'mai'];
ADT.IND = {
  i1: ['Comptes de prestataires actifs après la fin de mission', 'comptes', 'haut', [2, 1, 2, 2, 3, 2, 4, 6, 8, 9, 11, 12], 14],
  i2: ['Comptes désactivés dans le mois', 'comptes', 'bas', [6, 9, 5, 7, 6, 8, 5, 7, 6, 9, 7, 6], 14],
  i3: ['Revues d\'accès terminées à temps', '%', 'bas', [97, 97, 96, 96, 96, 95, 92, 92, 88, 85, 85, 85], 100],
  i4: ['Revues d\'accès envoyées', 'revues', 'bas', [0, 0, 12, 0, 0, 12, 0, 0, 12, 0, 0, 12], 14],
  i5: ['Jours depuis la dernière restauration réussie', 'jours', 'haut', [20, 12, 25, 18, 22, 30, 45, 75, 105, 135, 12, 20], 150],
  i6: ['Sauvegardes terminées sans erreur', '%', 'bas', [99, 100, 100, 99, 100, 100, 100, 99, 100, 100, 100, 99], 100],
  i7: ['Personnes formées dans les trente jours', '%', 'bas', null, 100],
  i8: ['Vues de la vidéo d\'accueil', 'vues', 'bas', [31, 12, 8, 44, 21, 18, 9, 26, 17, 33, 20, 24], 50],
  i9: ['Mois depuis le dernier exercice de reprise', 'mois', 'haut', [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14], 16],
  i10: ['Pages du plan de reprise', 'pages', 'bas', [84, 84, 84, 96, 96, 96, 96, 112, 112, 112, 112, 112], 120],
  i11: ['Incidents déclarés l\'an dernier', 'incidents', 'haut', [7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7], 10],
};
ADT.DENO = { pres: ['Les salariés présents au 1er janvier', [98, 98, 97, 98, 98, 97, 97, 97, 98, 98, 97, 97]], insc: ['Les personnes inscrites au module', [100, 99, 100, 100, 99, 100, 100, 100, 99, 100, 100, 100]], tous: ['Toutes les personnes arrivées qui ont un compte', [91, 92, 90, 91, 90, 91, 90, 80, 74, 71, 69, 68]] };
ADT.serie = (L, id, deno) => (id === 'i7' ? ADT.DENO[deno || 'pres'][1] : ADT.IND[id][3]);
// ev : mois de l'événement ; calm : dernier mois normal
ADT.QST = {
  V1: { ref: 'g1.1', ok: ['i1'], nat: 'kri', ev: 10, calm: 5, own: ['cd'], evt: 'En avril, le compte d\'un prestataire parti en décembre ouvre une session de nuit.' },
  V2: { ref: 'g1.2', ok: ['i3'], nat: 'kpi', goal: 95, own: ['mc'], evt: 'À partir de décembre, des revues ne sont plus terminées dans le trimestre.' },
  V3: { ref: 'g1.3', ok: ['i5'], nat: 'kri', ev: 9, calm: 5, own: ['kh'], evt: 'En mars, une base est corrompue. La restauration échoue : le mot de passe de la copie a changé en novembre.' },
  V4: { ref: 'g1.4', ok: ['i7'], nat: 'kpi', goal: 90, own: ['ab'], evt: 'En janvier, quarante saisonniers et prestataires reçoivent un compte. Aucun n\'est formé.' },
  V5: { ref: 'g1.5', ok: ['i9'], nat: 'kri', ev: 9, calm: 3, own: ['kh'], evt: 'En mars, l\'exercice a douze mois. Il faut des semaines pour en préparer un autre.' },
};
ADT.NAT = { kpi: 'KPI : mesure un résultat obtenu', kri: 'KRI : prévient qu\'un risque monte' };
ADT.OWN = ['ql', 'mc', 'kh', 'cd', 'ab', 'ca'];
ADT.alerts = (L, q) => { const s = L.kpi[q] || {}; if (!s.id || s.th == null || !s.nat) return []; const up = ADT.IND[s.id][2] === 'haut'; return ADT.serie(L, s.id, s.den).map((v, i) => ((up ? v >= s.th : v < s.th) ? i : -1)).filter(i => i >= 0); };

// ===================================================================== M8 : demandes de l'auditrice externe
ADT.DACT = { tel: 'Donner le document tel qu\'il est, en disant ce qui lui manque', red: 'Donner une version réduite aux informations utiles à l\'essai', pla: 'Montrer sur place, un administrateur d\'Aurora aux commandes', acc: 'Demander d\'abord l\'accord écrit de celui à qui le document appartient', dec: 'L\'envoyer vers la personne qui a pris la décision', hor: 'Décliner, et indiquer comment faire modifier la lettre de mission', av: 'Accepter, avec le responsable du service dans la pièce', sea: 'Accepter, et laisser l\'auditrice mener l\'échange sans témoin' };
ADT.DEM = {
  D1: { t: 'La liste des départs', q: '« Envoyez-moi la liste des départs de l\'année, avec noms, salaires et motifs. Je veux choisir mes dossiers. »', cost: 30, a: 'red', pf: ['h1.3'], ok: 'Matricule, dernier jour, date de coupure : elle choisit ses dossiers sans lire un seul salaire.', bad: 'Les salaires et les motifs de départ sortent d\'Aurora, ou l\'essai prend une demi-journée de retard.' },
  D2: { t: 'Le rapport du test d\'intrusion', q: '« Il me faut le rapport complet du test de mai. Par courriel, ce sera plus simple. »', cost: 20, a: 'pla', pf: ['h2.1'], ok: 'Elle lit les 60 pages en salle de réunion et prend ses notes. Aucune copie ne circule.', bad: 'Le document qui décrit nos failles encore ouvertes part dans une boîte extérieure, ou l\'auditrice écrit « accès refusé ».' },
  D3: { t: 'Le compte d\'administration', q: '« Prêtez-moi un compte d\'administration dix minutes, je vérifierai les réglages moi-même. »', cost: 30, a: 'pla', pf: ['h2.2'], ok: 'Quentin tape, elle dicte. Elle voit la machine réelle, et le journal garde un nom exact.', bad: 'Les actions de l\'auditrice et celles d\'un administrateur se mélangent dans le journal, ou elle ne voit jamais les réglages.' },
  D4: { t: 'La procédure de restauration', q: '« Je voudrais la procédure de restauration, signée. »', cost: 10, a: 'tel', pf: ['h2.4', 'h3.1'], ok: 'Elle note un écart mineur : signature manquante. La confiance, elle, est intacte.', bad: 'Le fichier garde sa date de création de juin. Une petite lacune devient une question sur tous les autres documents.' },
  D5: { t: 'L\'entretien avec Sofiane', q: '« J\'aimerais parler une demi-heure avec Sofiane Benali. »', cost: 40, a: 'sea', pf: ['h1.2'], ok: 'Sofiane explique ce qu\'il fait vraiment le soir. C\'est le meilleur moment de la journée.', bad: 'Sofiane regarde Karim avant chaque réponse, ou n\'est pas entendu. L\'auditrice le note.' },
  D6: { t: 'Le rapport SOC 2 d\'Altostrate', q: '« Transférez-moi le rapport SOC 2 d\'Altostrate, je le joindrai à mon dossier. »', cost: 15, a: 'acc', pf: ['h2.3'], ok: 'Altostrate répond en deux heures et l\'envoie directement au cabinet.', bad: 'Altostrate apprend que son rapport réservé a circulé, ou le cabinet travaille sans lui.' },
  D7: { t: 'Le risque accepté sur les caisses', q: '« Pourquoi avoir accepté cet écart sur les caisses jusqu\'en septembre ? »', cost: 10, a: 'dec', pf: ['h3.3'], ok: 'Gérard explique sa décision en cinq minutes. C\'est la sienne, il en répond.', bad: 'Une explication inventée par quelqu\'un qui n\'a pas décidé. Gérard en donnera une autre à 16 h.' },
  D8: { t: 'L\'inventaire de l\'Académie', q: '« Au passage, donnez-moi l\'inventaire informatique de l\'Académie. »', cost: 10, a: 'hor', pf: ['h1.1', 'h1.4'], ok: 'Elle remercie, et note le sujet pour une prochaine lettre de mission.', bad: 'Une demi-journée de plus, un constat que personne n\'avait demandé, et un périmètre qui n\'existe plus.' },
};
ADT.EXTRA = {
  z1: ['Thomas voudrait faire visiter la salle des serveurs à un partenaire', 45, -1, 'La visite a lieu. La journée ne suffit plus pour l\'audit.', 'Reportée à jeudi. Le partenaire comprend très bien.'],
  z2: ['Tableau de bord : 13 comptes de prestataires actifs après leur fin de mission, pour un seuil de 5. Prévenir Claire', 15, 1, 'Claire fait fermer onze comptes avant midi.', 'Le seuil a sonné et personne n\'a bougé : l\'indicateur ne servait donc à rien.'],
  z3: ['Hugo propose de reclasser toutes les preuves de 2026 par couleur', 60, -1, 'Les classeurs sont magnifiques. La journée ne suffit plus pour l\'audit.', 'Reporté. Elles étaient déjà datées et retrouvables.'],
};
ADT.DAYMIN = 320; ADT.TSOC = 30; ADT.TCST = 45;
ADT.dayUsed = L => (L.day ? Object.keys(L.day.a).reduce((s, k) => s + (L.day.a[k].v ? ADT.DEM[k].cost : 0), 0) + Object.keys(L.day.x).reduce((s, k) => s + (L.day.x[k] === 'oui' ? ADT.EXTRA[k][1] : 0), 0) + L.ech.ids.length * ADT.DS[8].cost + ADT.TSOC + ADT.TCST : 0);

// ===================================================================== état
const ech = () => ({ src: [], flt: [], m: null, n: { all: 10, sal: 6, pre: 4, nor: 6, urg: 4 }, seed: 1, ids: [], sig: null, mk: {}, con: {}, est: null, first: null });
const BASE = {
  1: () => ({ plan: {} }), 2: () => ({ ech: Object.assign(ech(), { src: ['tic'], m: 'tete' }) }), 3: () => ({ cst: {} }), 4: () => ({ soc: {}, cu: {} }), 5: () => ({ rap: { a: 'CPT', b: 'RH', k: 'nom', fl: {}, cl: {}, col: ['num', 'cre'], self: 'lui', btn: 'oui', chk: 'rien' } }),
  6: () => ({ chn: { done: [], v: {}, num: {} } }), 7: () => ({ kpi: { V1: {}, V2: {}, V3: {}, V4: {}, V5: {} } }), 8: () => ({ ech: Object.assign(ech(), { src: ['tic'], m: 'tete' }), cst: {}, soc: {}, cu: {}, day: { a: {}, x: {} } }),
};
ADT.DATE = { 1: '2027-05-31', 2: '2027-06-02', 3: '2027-06-04', 4: '2027-06-07', 5: '2027-06-09', 6: '2027-06-14', 7: '2027-06-17', 8: '2027-06-28' };
ADT.MODS = { 1: ['plan'], 2: ['ech'], 3: ['cst'], 4: ['soc', 'cu'], 5: ['acc', 'rev'], 6: ['chn'], 7: ['kpi'], 8: ['day', 'ech', 'cst', 'soc', 'cu'] };
ADT.createLab = spec => { const n = (spec && spec.n) || 1; return Object.assign({ n, today: ADT.DATE[n], hand: null, pins: {}, rep: {}, log: [] }, clone((BASE[n] || BASE[1])()), { ui: { route: 'accueil' } }); };
ADT.snapshot = L => JSON.stringify(L);
ADT.restore = (spec, s) => Object.assign(ADT.createLab(spec), JSON.parse(typeof s === 'string' ? s : JSON.stringify(s)));

// Une référence désigne une phrase (« b3.2 »), une ligne de liste (« RH:7 ») ou un résultat d'essai (« x3 »).
ADT.text = ref => { ref = String(ref || ''); if (ADT.TESTS[ref]) return ADT.TESTS[ref][4]; if (ref.startsWith('E:')) { const x = [2, 8].flatMap(n => ADT.DS[n].rows).find(y => y.id === ref.slice(2)); return x ? ADT.itemText(x) : ''; } if (ref.includes(':')) { const [l, i] = ref.split(':'), x = ADT.LISTS[l]; return x && x.rows[+i] ? x.rows[+i].map((v, k) => `${x.head[k]} : ${v || '(vide)'}`).join(' · ') : ''; } const [d, n] = ref.split('.'); const x = ADT.DOCS[d]; return (x && x.lines[n - 1]) || ''; };
ADT.itemText = x => (x.last ? `Dossier ${x.id} : dernier jour le ${dshort(x.last)}, compte désactivé ${x.off ? 'le ' + dshort(x.off) : ': aucune trace'}` : `Changement ${x.id} : en production le ${dshort(x.at)} par ${ADT.who(x.by)}, accord ${x.app ? `le ${dshort(x.app)} par ${ADT.who(x.who)}` : ': aucune trace'}`);
ADT.srcName = ref => (ADT.TESTS[ref] ? ADT.TESTS[ref][1] : ref.startsWith('E:') ? 'Échantillon' : ref.includes(':') ? ADT.LISTS[ref.split(':')[0]].t : ADT.DOCS[ref.split('.')[0]].t);
ADT.srcGo = ref => (ADT.TESTS[ref] ? 'chn' : ref.startsWith('E:') ? 'ech' : ref.includes(':') ? 'rap' : 'piece/' + ref.split('.')[0]);
const refOk = (L, ref) => (ADT.TESTS[ref] ? L.n === 6 && L.chn.done.includes(ref) : ref.startsWith('E:') ? !!L.ech && L.ech.ids.includes(ref.slice(2)) : ref.includes(':') ? L.n === 5 && !!ADT.text(ref) : !!ADT.text(ref) && ADT.DOCS[ref.split('.')[0]].lab === L.n);

// ===================================================================== actions
const log = (L, m) => { L.log.push({ m }); if (L.log.length > 80) L.log.shift(); };
const inL = (o, k, what) => (Object.prototype.hasOwnProperty.call(o, k) ? k : err(`Valeur inconnue pour ${what}.`));
const need = (L, k) => { if (!L[k]) err('Cette page ne sert pas dans cette mission.'); return L[k]; };
const tog = (a, x, max, m) => { const i = a.indexOf(x); if (i >= 0) a.splice(i, 1); else { if (max && a.length >= max) err(m); a.push(x); } };
const opt = (o, k, v, dom, what) => { if (v === '' || v == null) delete o[k]; else o[k] = inL(dom, v, what); };
const num = (v, lo, hi, what) => { const n = parseInt(v, 10); if (!(n >= lo && n <= hi)) err(`${what} : un nombre entre ${lo} et ${hi}.`); return n; };
const OPS = {
  take: (L, a) => { if (L.hand === a.ref) { L.hand = null; return; } if (!refOk(L, String(a.ref))) err('Cette ligne n\'est pas dans ton dossier.'); L.hand = a.ref; },
  drop: (L, a) => { if (!L.hand) err('Prends d\'abord une phrase dans une pièce : clique dessus, elle vient en bas de l\'écran.'); L.pins[a.slot] = [L.hand]; L.hand = null; },
  unpin: (L, a) => { delete L.pins[a.slot]; },
  // programme
  plan: (L, a) => { const P = need(L, 'plan'); inL(ADT.PLAN, a.id, 'la demande'); const r = P[a.id] = P[a.id] || {}; if (a.k === 'who') { opt(r, 'who', a.v, ADT.AUDITORS, 'l\'auditeur'); if (r.who === 'rep') delete r.per; } else if (a.v === '' || a.v == null) delete r.per; else if (r.who === 'rep') err('Une demande reportée à 2028 n\'a pas de période en 2027.'); else r.per = num(a.v, 0, 3, 'Période'); },
  // échantillon
  src: (L, a) => { const e = need(L, 'ech'); inL(ADT.DS[L.n].src, a.id, 'la source'); tog(e.src, a.id); },
  flt: (L, a) => { const e = need(L, 'ech'); inL(ADT.DS[L.n].flt, a.id, 'le filtre'); tog(e.flt, a.id); },
  meth: (L, a) => { need(L, 'ech').m = inL(ADT.METHOD, a.v, 'la méthode'); },
  size: (L, a) => { const e = need(L, 'ech'); if (!(a.g === 'all' || ADT.DS[L.n].groups[a.g])) err('Groupe inconnu.'); e.n[a.g] = num(a.v, 0, 40, 'Taille'); },
  seed: (L, a) => { need(L, 'ech').seed = num(a.v, 1, 999, 'Numéro de tirage'); },
  draw: L => { const e = need(L, 'ech'); if (!e.src.length) err('Choisis au moins une source : sans liste, il n\'y a rien à tirer.'); if (!e.m) err('Choisis une façon de tirer.'); const ids = ADT.drawIds(L, e.m, e.n, e.seed); if (!ids.length) err('L\'échantillon est vide. Vérifie les tailles demandées.'); if (ids.length > 40) err('Quarante dossiers au plus : tu dois pouvoir les lire tous.');
    const sig = JSON.stringify([e.src.slice().sort(), e.flt.slice().sort(), e.m, e.m === 'strat' ? Object.keys(ADT.DS[L.n].groups).map(g => e.n[g]) : e.n.all, e.seed]);
    if (e.sig === sig) err('Ce tirage est déjà sur la table. Le même numéro redonne toujours les mêmes dossiers.');
    const judged = Object.keys(e.mk).length > 0; if (judged && ADT.sampleOk(L) && !e.first) e.first = clone({ src: e.src0, flt: e.flt0, m: e.m0, n: e.n0, seed: e.seed0, ids: e.ids, mk: e.mk, sig: e.sig });
    Object.assign(e, { ids, sig, mk: {}, src0: e.src.slice(), flt0: e.flt.slice(), m0: e.m, n0: clone(e.n), seed0: e.seed }); log(L, `Tirage n° ${e.seed} : ${plur(ids.length, ADT.DS[L.n].unit)}`); },
  first: L => { const e = need(L, 'ech'), f = e.first; if (!f) err('Aucun premier tirage à reprendre.'); Object.assign(e, clone({ src: f.src, flt: f.flt, m: f.m, n: f.n, seed: f.seed, ids: f.ids, mk: f.mk, sig: f.sig, src0: f.src, flt0: f.flt, m0: f.m, n0: f.n, seed0: f.seed, first: null })); log(L, 'Premier tirage repris'); },
  mark: (L, a) => { const e = need(L, 'ech'); if (!e.ids.includes(a.id)) err('Ce dossier n\'est pas dans l\'échantillon.'); if (!['ok', 'ko'].includes(a.v)) err('Résultat inconnu.'); if (e.mk[a.id] === a.v) delete e.mk[a.id]; else e.mk[a.id] = a.v; },
  conc: (L, a) => { const e = need(L, 'ech'); inL(ADT.DS[L.n].groups, a.g, 'le groupe'); opt(e.con, a.g, a.v, { eff: 1, ine: 1, nd: 1 }, 'la conclusion'); },
  est: (L, a) => { const e = need(L, 'ech'); e.est = a.v === '' || a.v == null ? null : num(a.v, 0, 200, 'Estimation'); },
  // constats
  cst: (L, a) => { const C = need(L, 'cst'), t = ADT.TOPIC[a.id]; if (!t || t.lab !== L.n) err('Sujet inconnu.'); const r = C[a.id] = C[a.id] || {}; opt(r, a.k, a.v, { v: ADT.VERD, g: ADT.GRAV, r: ADT.RECO[L.n], who: ADT.PEOPLE }[a.k] || err('Champ inconnu.'), 'ce champ'); },
  // rapports
  soc: (L, a) => { const S = need(L, 'soc'); if (!ADT.needs(L).includes(a.id)) err('Question inconnue.'); const r = S[a.id] = S[a.id] || {}; opt(r, a.k, a.v, a.k === 'v' ? { oui: 1, non: 1 } : ADT.SACT, 'la réponse'); },
  cu: (L, a) => { const S = need(L, 'cu'); if (!ADT.cuecs(L).includes(a.id)) err('Contrôle inconnu.'); opt(S, a.id, a.v, ADT.CV, 'l\'état'); },
  // rapprochement
  join: (L, a) => { const r = need(L, 'rap'); if (a.k === 'k') r.k = inL({ nom: 1, num: 1 }, a.v, 'la clé'); else { inL(ADT.LISTS, a.v, 'la liste'); if (a.k === 'a' || a.k === 'b') r[a.k] = a.v; } },
  flag: (L, a) => { const r = need(L, 'rap'); if (!ADT.LISTS.CPT.rows.some(x => x[0] === a.id)) err('Compte inconnu.'); if (a.v === '' || a.v == null) { delete r.fl[a.id]; delete L.pins['fl.' + a.id]; } else r.fl[a.id] = a.v === '?' ? '?' : inL(ADT.ACAT, a.v, 'l\'anomalie'); },
  claim: (L, a) => { const r = need(L, 'rap'); inL(ADT.CLAIM, a.id, 'l\'affirmation'); opt(r.cl, a.id, a.v, { vrai: 1, faux: 1 }, 'le verdict'); },
  col: (L, a) => { const r = need(L, 'rap'); inL(ADT.COLS, a.id, 'la colonne'); tog(r.col, a.id, 7, 'Sept colonnes au plus : au-delà, Antoine l\'a dit, il ne lit plus.'); },
  rule: (L, a) => { const r = need(L, 'rap'); const dom = { self: ADT.RVSELF, btn: ADT.RVBTN, chk: ADT.RVCHK }[a.k] || err('Règle inconnue.'); r[a.k] = inL(dom, a.v, 'la règle'); },
  // preuves
  test: (L, a) => { const c = need(L, 'chn'); inL(ADT.TESTS, a.id, 'la vérification'); if (c.done.includes(a.id)) err('C\'est déjà fait : le résultat est affiché.'); const t = ADT.chnMin(L) + ADT.TESTS[a.id][2]; if (t > ADT.CMIN) err(`Il est ${hm(780 + ADT.chnMin(L))} : cette vérification finirait après 17 h.`); c.done.push(a.id); log(L, `${ADT.TESTS[a.id][1]} : fini à ${hm(780 + t)}`); },
  again: L => { L.chn = { done: [], v: {}, num: {} }; for (const k in L.pins) delete L.pins[k]; L.hand = null; log(L, 'Après-midi recommencé'); },
  cvd: (L, a) => { const c = need(L, 'chn'); inL(ADT.CHN, a.id, 'la promesse'); opt(c.v, a.id, a.v, ADT.CVD, 'la conclusion'); },
  mes: (L, a) => { const c = need(L, 'chn'); const q = ADT.CHN[a.id]; if (!q || !q.num[a.k]) err('Mesure inconnue.'); const k = a.id + '.' + a.k; if (a.v === '' || a.v == null) delete c.num[k]; else c.num[k] = num(a.v, 0, 9999, q.num[a.k][0]); },
  // indicateurs
  kpi: (L, a) => { const K = need(L, 'kpi')[a.q]; if (!K) err('Question inconnue.'); if (a.k === 'id') { opt(K, 'id', a.v, ADT.IND, 'l\'indicateur'); delete K.th; delete K.den; if (K.id === 'i7') K.den = 'pres'; } else if (a.k === 'nat') opt(K, 'nat', a.v, ADT.NAT, 'la nature'); else if (a.k === 'own') { if (a.v && !ADT.OWN.includes(a.v)) err('Personne inconnue.'); opt(K, 'own', a.v, ADT.PEOPLE, 'la personne'); } else if (a.k === 'den') opt(K, 'den', a.v, ADT.DENO, 'la population'); else if (a.k === 'th') { if (!K.id) err('Choisis d\'abord un indicateur.'); K.th = num(a.v, 0, 150, 'Seuil'); } else err('Champ inconnu.'); },
  // jour de l'audit
  dem: (L, a) => { const y = need(L, 'day'); inL(ADT.DEM, a.id, 'la demande'); const r = y.a[a.id] = y.a[a.id] || {}; opt(r, 'v', a.v, ADT.DACT, 'la réponse'); },
  extra: (L, a) => { const y = need(L, 'day'); inL(ADT.EXTRA, a.id, 'la demande'); opt(y.x, a.id, a.v, { oui: 1, non: 1 }, 'la réponse'); },
  // rejeu : la signature de l'état joué est gardée, un changement la périme
  play: (L, a) => { if (!ADT.play[a.m] || !ADT.MODS[L.n].includes(a.m)) err('Rien à rejouer ici.'); const why = ADT.ready(L, a.m); if (why) err(why); L.rep[a.m] = ADT.sig(L, a.m); log(L, `Rejoué : ${ADT.PLAYT[a.m]}`); return ADT.play[a.m](L); },
};
ADT.act = (L, op, a) => { if (!OPS[op]) throw new Error('action inconnue : ' + op); return OPS[op](L, a || {}); };
ADT.chnMin = L => L.chn.done.reduce((s, k) => s + ADT.TESTS[k][2], 0);

// ===================================================================== lecture et calculs
const pinned = (L, s) => L.pins[s] || [];
const pinOk = (L, s, ok) => { const p = pinned(L, s); return p.length > 0 && p.every(r => ok.includes(r)); };
ADT.pinned = pinned; ADT.pinOk = pinOk;
ADT.PLAYT = { plan: 'une année d\'audit', ech: 'la relecture de Coline', cst: 'la réunion de clôture', soc: 'les réponses à Karim', cu: 'nos propres contrôles', acc: 'les anomalies', rev: 'la prochaine revue', chn: 'le compte rendu', kpi: 'douze mois d\'indicateurs', day: 'la journée' };
const pinsOf = (L, pre) => Object.keys(L.pins).filter(k => k.startsWith(pre)).sort().map(k => [k, L.pins[k]]);
const PART = { plan: L => [L.plan, pinsOf(L, 'plan.')], ech: L => [L.ech.sig, L.ech.mk, L.ech.con, L.ech.est, !!L.ech.first, pinsOf(L, 'ech.')], cst: L => [L.cst, pinsOf(L, 'cst.')], soc: L => [L.soc, pinsOf(L, 'soc.')], cu: L => [L.cu, pinsOf(L, 'cu.')], acc: L => [L.rap.fl, L.rap.cl, pinsOf(L, 'fl.'), pinsOf(L, 'cl.')], rev: L => [L.rap.col, L.rap.self, L.rap.btn, L.rap.chk], chn: L => [L.chn, pinsOf(L, 'chn.')], kpi: L => L.kpi, day: L => [L.day, L.ech.ids.length, pinsOf(L, 'day.')] };
ADT.sig = (L, m) => { const s = JSON.stringify(PART[m](L)); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
ADT.fresh = (L, m) => L.rep[m] === ADT.sig(L, m);
// Un rejeu demande un travail complet : il ne sert pas à tester une réponse à la fois.
ADT.ready = (L, m) => {
  if (m === 'plan') { const k = Object.keys(ADT.PLAN).find(id => { const r = L.plan[id] || {}; return !r.who || (r.who !== 'rep' && r.per == null) || !pinned(L, 'plan.' + id).length; }); return k ? `Programme incomplet : « ${ADT.PLAN[k].t} » attend un auditeur, une période ou sa phrase.` : ''; }
  if (m === 'ech') return !L.ech.ids.length ? 'Tire d\'abord un échantillon.' : L.ech.ids.some(id => !L.ech.mk[id]) ? `Il reste ${plur(L.ech.ids.filter(id => !L.ech.mk[id]).length, 'dossier')} à lire.` : '';
  if (m === 'cst') { const k = ADT.topics(L).find(id => { const r = L.cst[id] || {}; return !r.v || (r.v === 'ecart' ? !['crit', 'fait', 'cause', 'effet'].every(s => pinned(L, `cst.${id}.${s}`).length) || !r.g || !r.r || !r.who : !pinned(L, `cst.${id}.pf`).length); }); return k ? `Fiche incomplète : « ${ADT.TOPIC[k].t} ».` : ''; }
  if (m === 'soc') { const k = ADT.needs(L).find(id => { const r = L.soc[id] || {}; return !r.v || !r.a || !pinned(L, 'soc.' + id).length; }); return k ? `Réponse incomplète : « ${ADT.SOC[k].t} ».` : ''; }
  if (m === 'cu') return ADT.cuecs(L).some(id => !L.cu[id] || !pinned(L, 'cu.' + id).length) ? 'Chaque contrôle demande un état et sa preuve.' : '';
  if (m === 'acc') { const f = L.rap.fl, k = Object.keys(f); return !k.length ? 'Aucun compte signalé.' : k.some(id => f[id] === '?' || !pinned(L, 'fl.' + id).length) ? 'Chaque compte signalé demande une anomalie et la ligne qui la prouve.' : Object.keys(ADT.CLAIM).some(id => !L.rap.cl[id] || !pinned(L, 'cl.' + id).length) ? 'Les trois affirmations sur la revue attendent un verdict et une preuve.' : ''; }
  if (m === 'chn') { const k = Object.keys(ADT.CHN).find(id => !L.chn.v[id] || !pinned(L, 'chn.' + id).length); return k ? `Conclusion incomplète : « ${ADT.CHN[k].t} ».` : ''; }
  if (m === 'kpi') { const k = Object.keys(ADT.QST).find(q => { const s = L.kpi[q]; return !s.id || !s.nat || s.th == null || !s.own; }); return k ? `La question ${k.slice(1)} attend encore un indicateur, une nature, un seuil ou un responsable.` : ''; }
  if (m === 'day') { const k = Object.keys(ADT.DEM).find(id => !(L.day.a[id] || {}).v || !pinned(L, 'day.' + id).length); return k ? `Réponse incomplète : « ${ADT.DEM[k].t} ».` : Object.keys(ADT.EXTRA).some(id => !L.day.x[id]) ? 'Les autres sollicitations du jour attendent un oui ou un non.' : ''; }
  return '';
};
const row = (k, t, x, by) => ({ k, t, x, by });
const wait = (t, x) => row('wait', t, x);
const near = (o, L, s, d) => (o && o[pinned(L, s)[0]]) || d;

ADT.planDays = (L, p) => Object.entries(L.plan).reduce((s, [k, r]) => s + (r.who === 'col' && (p == null || r.per === p) ? ADT.PLAN[k].col : 0), 0);
ADT.planEur = L => Object.entries(L.plan).reduce((s, [k, r]) => s + (['cab', 'org', 'oda'].includes(r.who) ? ADT.PLAN[k][r.who] : 0), 0);
// L'échantillon est-il valable ? population complète, hasard, tailles demandées par la méthode d'Aurora (lue sur le tirage, pas sur les réglages)
ADT.sampleOk = L => { const e = L.ech, S = ADT.DS[L.n]; if (!e.ids.length || !['alea', 'strat'].includes(e.m0)) return false; const P = { n: L.n, ech: { src: e.src0, flt: e.flt0 } }; return ADT.popGood(P) && e.ids.length >= S.min && Object.keys(S.groups).every(g => ADT.stat(L, g).n >= S.gmin); };
ADT.marksOk = L => L.ech.ids.length > 0 && L.ech.ids.every(id => L.ech.mk[id] === (ADT.dev(L, id) ? 'ko' : 'ok'));
ADT.truth = (L, g) => (ADT.stat(L, g).dev <= 1 ? 'eff' : 'ine');

ADT.play = {
  plan: L => {
    const out = Object.entries(ADT.PLAN).map(([k, d]) => {
      const r = L.plan[k] || {}; if (!r.who || (r.who !== 'rep' && r.per == null)) return wait(d.t, 'Pas encore décidé.');
      if (!d.ok.includes(r.who)) return row('ko', d.t, d.bad[r.who], d.by); if (d.per && !d.per.includes(r.per)) return row('ko', d.t, d.late || 'Hors délai.', d.by);
      if (k === 'P6') { const i = L.plan.P8 || {}; if (!(i.per < r.per) || !ADT.PLAN.P8.ok.includes(i.who)) return row('ko', d.t, 'L\'organisme demande l\'audit interne de l\'année. Il n\'est pas terminé avant sa visite.', d.by); }
      if (!pinOk(L, 'plan.' + k, d.pf)) return row('warn', d.t, 'Le choix se défend, mais la phrase jointe ne dit pas pourquoi lui, ni pourquoi à ce moment.', 'gb');
      return row('ok', d.t, { toi: 'La boutique remplit le questionnaire, un dirigeant signe. Personne ne prétend que c\'est un audit.', col: 'Coline n\'a aucun lien avec ce travail : son rapport arrive à Gérard sans filtre.', cab: 'Le cabinet rend un avis que personne chez Aurora n\'a pu orienter.', org: 'L\'organisme lit l\'audit interne, vérifie les suites et maintient le certificat.', rep: 'Reporté par écrit, avec sa raison. Personne ne le découvrira en décembre.' }[r.who], d.by);
    });
    const j = ADT.planDays(L), e = ADT.planEur(L), p = [0, 1, 2, 3].find(i => ADT.planDays(L, i) > ADT.PCAP);
    out.push(j > ADT.PDAYS ? row('ko', 'Le temps de Coline', `${j} jours demandés, ${ADT.PDAYS} disponibles : le dernier audit ne sera pas fait.`, 'ca') : p != null ? row('ko', 'Le temps de Coline', `${ADT.planDays(L, p)} jours en « ${ADT.PER[p].toLowerCase()} », pour ${ADT.PCAP} au plus.`, 'ca') : row('ok', 'Le temps de Coline', `${j} jours sur ${ADT.PDAYS}.`, 'ca'));
    out.push(e > ADT.PBUD ? row('ko', 'Le budget extérieur', `${eur(e)} demandés, ${eur(ADT.PBUD)} accordés. Claire renvoie le programme.`, 'cd') : row('ok', 'Le budget extérieur', `${eur(e)} sur ${eur(ADT.PBUD)}.`, 'cd'));
    return out;
  },
  ech: L => {
    const e = L.ech, S = ADT.DS[L.n], g = Object.keys(S.groups), out = []; const P = { n: L.n, ech: { src: e.src0 || [], flt: e.flt0 || [] } }, a = ADT.pop(P), w = ADT.want(L);
    const miss = w.filter(x => !a.includes(x)).length, junk = a.filter(x => !w.includes(x)).length;
    out.push(!miss && !junk ? row('ok', 'La population', `${w.length} ${S.unit}s, ni plus, ni moins. Ceux qui se sont mal passés y sont aussi.`) : row('ko', 'La population', miss ? 'Coline prend au hasard des noms dans une autre source, et n\'en retrouve pas certains dans ta liste. Ceux qui manquent sont peut-être les plus intéressants.' : 'Des lignes n\'ont rien à faire là : hors période, ou sans rapport avec la règle évaluée.', 'ca'));
    out.push(ADT.sampleOk(L) ? (e.first ? row('ko', 'Le tirage', `Un premier tirage valable (n° ${e.first.seed}) avait déjà été lu. Coline demande pourquoi tu en as fait un autre. « On ne retire pas jusqu'à ce que le résultat plaise. »`, 'ca') : row('ok', 'Le tirage', `Coline saisit le numéro ${e.seed0} et retrouve exactement tes ${e.ids.length} ${S.unit}s.`, 'ca')) : row('ko', 'Le tirage', !['alea', 'strat'].includes(e.m0) ? 'Tous les dossiers n\'avaient pas une chance d\'être choisis : le résultat ne dit rien des autres.' : e.ids.length < S.min || g.some(k => ADT.stat(L, k).n < S.gmin) ? 'L\'échantillon est trop petit, en tout ou dans un groupe, pour la méthode d\'Aurora.' : 'Le tirage est fait au hasard, dans une mauvaise population.', 'ca'));
    const wrong = e.ids.filter(id => e.mk[id] && e.mk[id] !== (ADT.dev(L, id) ? 'ko' : 'ok')).length;
    out.push(e.ids.some(id => !e.mk[id]) ? wait('La lecture des dossiers', 'Des dossiers n\'ont pas été lus.') : wrong ? row('ko', 'La lecture des dossiers', `Coline relit l'échantillon après toi. Elle n'est pas d'accord sur ${plur(wrong, S.unit)}. Reprends les dates, les heures et la règle.`, 'ca') : row('ok', 'La lecture des dossiers', 'Coline relit l\'échantillon après toi et trouve la même chose.', 'ca'));
    const solid = ADT.sampleOk(L) && ADT.marksOk(L);
    g.forEach(k => { const c = e.con[k], s = ADT.stat(L, k); out.push(!c ? wait(`Conclusion : ${S.groups[k].toLowerCase()}`, 'Aucune conclusion.') : !solid ? row('ko', `Conclusion : ${S.groups[k].toLowerCase()}`, 'Quelle que soit la conclusion, elle repose sur un échantillon qui ne tient pas.') : c === 'nd' ? row('ko', `Conclusion : ${S.groups[k].toLowerCase()}`, 'Tu as pourtant de quoi conclure, selon la méthode écrite.') : c === ADT.truth(L, k) ? row('ok', `Conclusion : ${S.groups[k].toLowerCase()}`, `${plur(s.dev, 'écart')} sur ${s.n} : la conclusion suit la règle annoncée avant le tirage.`) : row('ko', `Conclusion : ${S.groups[k].toLowerCase()}`, 'Compte les écarts de ce groupe, puis relis la règle écrite avant le tirage.')); });
    if (L.n === 2) { const x = ADT.estim(L, 'pre'); out.push(e.est == null ? wait('L\'ordre de grandeur', 'Marion demande combien de prestataires sont concernés en tout.') : solid && Math.abs(e.est - x) <= 1 ? row('ok', 'L\'ordre de grandeur', `Environ ${e.est} prestataires sur ${ADT.stat(L, 'pre').N}. C'est une estimation, et tu le dis.`, 'mc') : row('ko', 'L\'ordre de grandeur', 'Marion refait le calcul : la part d\'écarts dans ton échantillon de prestataires, appliquée à tous les prestataires partis. Elle ne trouve pas pareil.', 'mc')); }
    const PF = ADT.EPF[L.n]; Object.keys(PF).forEach(k => { const [t, ok] = PF[k]; out.push(!pinned(L, 'ech.' + k).length ? wait(t, 'Aucune phrase jointe.') : pinOk(L, 'ech.' + k, ok) ? row('ok', t, 'La phrase répond à la question avant qu\'on la pose.') : row('warn', t, 'La phrase est vraie, elle ne répond pas à cette question.')); });
    return out;
  },
  cst: L => ADT.topics(L).map(k => {
    const d = ADT.TOPIC[k], r = L.cst[k] || {}, by = { T1: 'sp', T2: 'sp', T3: 'sp', T4: 'ar', T5: 'lo', T6: 'sp', T7: 'mb', T8: 'kh' }[k]; if (!r.v) return wait(d.t, 'Aucun avis.');
    if (r.v !== d.v) return row('ko', d.t, d.v === 'ecart' ? 'Coline retrouve une règle écrite et un fait qui la contredit. Ce sujet méritait un constat.' : r.v === 'ecart' ? { conf: 'Le service sort la règle, puis la preuve qu\'elle est suivie. Le constat s\'effondre devant tout le monde.', sans: '« Quelle règle n\'est pas respectée ? » demande le service. Aucune.', hors: 'Le sujet n\'est pas dans ton mandat : le service refuse d\'en parler, et la bonne personne n\'est pas prévenue.' }[d.v] : 'Relis la règle, le périmètre et les faits : cette étiquette ne tient pas.', by);
    const c = 'cst.' + k + '.';
    if (d.v !== 'ecart') { if (!pinOk(L, c + 'pf', d.pf)) return row('warn', d.t, near(d.near, L, c + 'pf', 'L\'avis est juste, la phrase jointe ne le soutient pas.'), by); if (d.v === 'hors' && !(d.who || []).includes(r.who)) return row('ko', d.t, 'Le danger est noté dans ton carnet, et la personne qui peut agir n\'en sait rien.', 'mb'); return row('ok', d.t, { conf: 'Un audit dit aussi ce qui marche. Le service apprécie.', sans: 'Noté pour l\'équipe du logiciel, hors du rapport.', hors: 'Mehdi retire le carton dix minutes plus tard et cherche pourquoi il était là.' }[d.v], by); }
    for (const s of ['crit', 'fait', 'cause', 'effet']) { if (!pinned(L, c + s).length) return wait(d.t, `Il manque : ${ADT.CSLOT[s][0].toLowerCase()}.`); const oks = d[s][0] === 'E' ? L.ech.ids.filter(id => ADT.row(L, id).g === 'urg' && ADT.dev(L, id)).map(id => 'E:' + id) : d[s]; if (!pinOk(L, c + s, oks)) return row('ko', d.t, { crit: '« Où est-ce écrit ? » La règle jointe parle d\'autre chose.', fait: 'Ce que tu as joint comme fait ne montre pas un écart constaté sur ce sujet.', cause: 'La cause jointe n\'explique pas l\'écart. Un reproche n\'est pas une cause : demande-toi ce qui, dans l\'organisation du travail, le rend possible.', effet: '« Et alors ? » La conséquence jointe ne montre pas ce que l\'on risque ici.' }[s], by); }
    if (!r.g || !r.r || !r.who) return wait(d.t, 'Il manque la gravité, la recommandation ou la personne qui agira.');
    if (r.g !== d.g) return row('ko', d.t, { crit: 'Le mandat réserve ce niveau au danger pour des personnes et au match annulé.', maj: 'Relis les entretiens : quelqu\'un rattrape déjà cette erreur, ce que ton niveau suppose impossible.', min: 'Le niveau choisi suppose qu\'un autre contrôle rattrape l\'erreur. Lequel ?' }[r.g], by);
    if (!d.r.includes(r.r)) return row('ko', d.t, 'Six mois plus tard, le même écart revient : la recommandation ne touchait pas la cause jointe.', by);
    if (!d.who.includes(r.who)) return row('ko', d.t, `${ADT.who(r.who)} ne peut pas décider ce changement. Le plan reste une intention.`, by);
    return row('ok', d.t, 'Critère, fait, cause, conséquence : le service ne conteste rien et propose lui-même une date.', by);
  }),
  soc: L => ADT.needs(L).map(k => {
    const d = ADT.SOC[k], r = L.soc[k] || {}; if (!r.v || !r.a) return wait(d.t, 'Réponse incomplète.');
    if (r.v !== d.v) return row('ko', d.t, d.v === 'oui' ? 'Tu réclames une preuve que tu as déjà : bonne période, bon sujet, bonne opinion.' : 'Karim classe le rapport, rassuré. La question posée n\'y a pourtant pas de réponse. Relis-la mot par mot.', 'kh');
    if (!d.a.includes(r.a)) return row('ko', d.t, { rien: d.v === 'oui' ? 'Le rapport suppose quelque chose de notre part. Personne ne le vérifie.' : 'La question reste ouverte et le dossier est rangé.', cuec: 'Utile, mais la question de Karim porte sur ce que fait le prestataire.', t2: d.v === 'oui' ? 'Ce rapport ne répondrait pas mieux à la question.' : 'Ce rapport ne couvrirait toujours pas ce que Karim demande.', sst: 'Ce n\'est pas un sous-traitant qui manque ici.', per: 'Le problème n\'est pas le périmètre.', let: 'Une lettre de la direction du prestataire prolonge un rapport. Elle ne remplace pas ce qui n\'y est pas.' }[r.a], 'kh');
    return pinOk(L, 'soc.' + k, d.pf) ? row('ok', d.t, d.v === 'oui' ? 'La question a une réponse, et la suite nous appartient.' : 'La demande part au bon endroit, avec la phrase qui la justifie.', 'kh') : row('warn', d.t, near(d.near, L, 'soc.' + k, 'La réponse est juste. La phrase jointe ne la démontre pas.'), 'kh');
  }),
  cu: L => ADT.cuecs(L).map(k => { const d = ADT.CUEC[k], v = L.cu[k], t = ADT.text(d.ref).replace(/^Contrôle attendu du client : /, 'Attendu de nous : '); if (!v) return wait(t, 'Aucun état.'); if (v !== d.v) return row('ko', t, { oui: 'Marion demande la preuve. Elle dit autre chose.', non: 'Une pièce est moins catégorique que toi, ou dit le contraire.', nsp: 'Quelqu\'un le sait : c\'est écrit dans une pièce.' }[v], 'mc'); return pinOk(L, 'cu.' + k, d.pf) ? row('ok', t, { oui: 'Fait et daté : le rapport du prestataire vaut pour nous.', non: 'Écrit noir sur blanc. Sans ce contrôle, le rapport du prestataire ne nous protège pas.', nsp: 'Marion nommera quelqu\'un cette semaine. C\'était la bonne réponse.' }[v], 'mc') : row('warn', t, 'L\'état est juste, la phrase jointe ne le montre pas.', 'mc'); }),
  acc: L => {
    const f = L.rap.fl, out = []; const names = Object.keys(f);
    names.forEach(id => { const a = ADT.ANOM[id], t = `Compte ${id}`; if (!a) out.push(row('ko', t, ADT.CALM[id] || 'Antoine montre la demande approuvée, le rôle et la présence de la personne : tout concorde.', 'ar')); else if (f[id] === '?') out.push(wait(t, 'Signalé, sans dire pourquoi.')); else if (f[id] !== a[0]) out.push(row('ko', t, 'Ce compte pose bien un problème, mais pas celui que tu décris. La correction ne serait pas la bonne.', 'mc')); else out.push(pinOk(L, 'fl.' + id, a[1]) ? row('ok', t, 'L\'anomalie et la ligne qui la prouve se tiennent.', 'mc') : row('warn', t, 'L\'anomalie est juste. La ligne jointe ne la montre pas.', 'mc')); });
    const miss = Object.keys(ADT.ANOM).filter(k => !f[k]).length; out.push(miss ? row('ko', 'Ce que Marion trouve après toi', 'Elle rapproche d\'autres listes, et sort au moins un compte de plus. As-tu croisé toutes les listes, dans les deux sens ?', 'mc') : row('ok', 'Ce que Marion trouve après toi', 'Rien de plus.', 'mc'));
    Object.entries(ADT.CLAIM).forEach(([k, c]) => { const v = L.rap.cl[k]; out.push(!v ? wait(c.t, 'Aucun verdict.') : v !== c.v ? row('ko', c.t, 'Le journal et l\'entretien ne racontent pas cela.', 'ca') : pinOk(L, 'cl.' + k, c.pf) ? row('ok', c.t, v === 'vrai' ? 'Établi, et prouvé.' : 'Contredit, et prouvé.', 'ca') : row('warn', c.t, 'Le verdict est juste, la phrase jointe ne le démontre pas.', 'ca')); });
    return out;
  },
  rev: L => {
    const r = L.rap, h = k => r.col.includes(k), lines = r.btn === 'non', all = [
      ['Un vendeur a quitté le club il y a trois semaines', h('sit'), 'Antoine lit « parti » et retire l\'accès.', 'L\'identifiant a l\'air normal. Antoine ne peut pas deviner le départ.'],
      ['Une guichetière vient de la boutique et garde ses anciens droits', h('srv') && h('eff'), 'Le service et le rôle ne vont pas ensemble : cela saute aux yeux.', 'Antoine ne peut pas comparer ce que la personne fait et ce que son compte permet.'],
      ['Un comptable a plus de droits que ce qui a été accordé', h('app') && h('eff'), 'Deux colonnes côte à côte, un écart.', 'Rien ne montre ce qui avait été approuvé.'],
      ['Un renfort d\'un soir a gardé son accès', h('fin'), 'La date est passée : l\'accès tombe.', 'Rien ne dit que cet accès était prêté.'],
      ['Un compte technique n\'appartient à personne', h('pro'), 'Une case vide, une question, une réponse.', 'Le compte a un nom sérieux. Antoine l\'approuve.']];
    const out = all.map(([t, ok, y, n]) => row(ok && lines ? 'ok' : 'ko', t, ok ? (lines ? y : 'L\'information était là, sous le bouton « Tout approuver ». Personne ne l\'a lue.') : n, 'ar'));
    out.push(r.self === 'mc' ? row('ok', 'L\'accès d\'Antoine lui-même', 'Marion le relit et pose une question sur le rôle d\'administrateur.', 'mc') : row('ko', 'L\'accès d\'Antoine lui-même', r.self === 'ca' ? 'Coline fait maintenant le travail qu\'elle devra auditer : elle perd son indépendance.' : 'Antoine approuve Antoine, une fois de plus.', r.self === 'ca' ? 'ca' : 'ar'));
    out.push(r.chk === 'tir' ? row('ok', 'Le trimestre suivant, un soir de fatigue', 'Marion refait trois lignes tirées au sort. L\'une ne tient pas : la revue repart, sans drame.', 'mc') : row('ko', 'Le trimestre suivant, un soir de fatigue', r.chk === 'tout' ? 'Marion refait chaque revue de chaque application. Au deuxième trimestre, elle n\'y arrive plus.' : 'La revue est bâclée et signée. Personne ne le saura avant l\'audit.', 'mc'));
    return out;
  },
  chn: L => Object.entries(ADT.CHN).map(([k, d]) => {
    const v = L.chn.v[k], p = pinned(L, 'chn.' + k)[0]; if (!v) return wait(d.t, 'Aucune conclusion.');
    const full = d.alt && L.chn.done.includes('x14') && v === d.alt.v && d.alt.pf.includes(p); if (full) return row('ok', d.t, 'Relue en entier, empreintes identiques.', 'kh');
    if (v !== d.v) return row('ko', d.t, v === 'ok' ? (d.why[p] || 'Karim l\'annonce au comité. Un fait de ton propre dossier dit autre chose, ou rien ne le démontre.') : v === 'ko' ? 'Tu annonces une promesse rompue. Aucune pièce ne la contredit.' : d.v === 'ok' ? 'Sarah a joué la scène devant témoin : c\'est démontré.' : 'Un fait contraire existe : ce n\'est plus un doute.', 'kh');
    if (k === 'Q3' && !L.chn.done.includes('x6')) return row('warn', d.t, 'La règle est la bonne. Mais de quand date le dernier exercice, et qu\'a-t-il laissé de côté ? Tu ne l\'as pas lu.', 'ca');
    if (!d.pf.includes(p)) return row('warn', d.t, d.why[p] || 'La conclusion est juste. La pièce jointe ne la démontre pas.', 'ca');
    const m = Object.entries(d.num).find(([n, x]) => L.chn.num[`${k}.${n}`] !== x[2]); if (m) return row('warn', d.t, `Karim refait le calcul « ${m[1][0].toLowerCase()} » à partir du résultat, et ne trouve pas ton chiffre.`, 'kh');
    return row('ok', d.t, { ok: 'Observé, mesuré : quarante-huit billets par heure.', ko: { Q1: 'Trois heures vingt-cinq au lieu de deux. Karim le sait en juin, pas un soir de match.', Q2: 'Quarante-deux jours sans copie, sous un voyant presque vert. Réparé le soir même.', Q5: 'Un administrateur fera sa première restauration jeudi, accompagné.' }[k], nd: { Q3: 'Un exercice trop ancien, et sans les paiements. Karim fixe une date en juillet.', Q6: 'Écrit tel quel : réponse le 21 juin. Personne n\'a fait semblant de savoir.' }[k] }[v], 'kh');
  }),
  kpi: L => Object.entries(ADT.QST).map(([q, d]) => {
    const s = L.kpi[q], t = ADT.text(d.ref); if (!s.id || !s.nat || s.th == null || !s.own) return wait(t, 'Indicateur incomplet.');
    const I = ADT.IND[s.id], al = ADT.alerts(L, q), name = i => ADT.MONTH[i];
    if (!d.ok.includes(s.id)) return row('ko', t, `${d.evt} Pendant ce temps, « ${I[0].toLowerCase()} » ${['i2', 'i4', 'i8', 'i10'].includes(s.id) ? 'compte une activité et ne dit rien de la question.' : s.id === 'i6' ? 'reste au vert : une copie terminée n\'est pas une copie que l\'on sait relire.' : s.id === 'i11' ? 'raconte l\'année d\'avant.' : 'répond à une autre question.'}`, 'gb');
    if (s.id === 'i7' && s.den !== 'tous') return row('ko', t, `${d.evt} Le tableau affiche ${ADT.serie(L, 'i7', s.den)[8]} % : les personnes non formées ne sont même pas comptées.`, 'gb');
    if (s.nat !== d.nat) return row('ko', t, d.nat === 'kri' ? 'Présenté comme un résultat à atteindre, il est lu une fois par an. Il devait donner l\'alerte.' : 'Présenté comme un signal de risque, il n\'a plus d\'objectif : personne ne sait si le travail est fait.', 'gb');
    if (d.nat === 'kpi') { if (s.th !== d.goal) return row('ko', t, 'L\'objectif affiché n\'est pas celui du standard. Le comité compare deux choses différentes.', 'mc'); }
    else { const fa = al.filter(i => i <= d.calm).length, a0 = al.find(i => i > d.calm); if (fa > 1) return row('ko', t, `Le seuil sonne ${fa} fois pendant les mois calmes. Quand la vraie alerte arrive, plus personne ne regarde.`, 'gb'); if (a0 == null || a0 > d.ev - 1) return row('ko', t, `${d.evt} ${a0 == null ? 'L\'indicateur n\'a rien dit.' : `L'alerte sonne en ${name(a0)} : trop tard.`}`, 'gb'); }
    if (!d.own.includes(s.own)) return row('ko', t, `${ADT.who(s.own)} reçoit le chiffre, et ne peut pas agir sur la cause.`, s.own);
    if (d.nat === 'kpi') return row('ok', t, `Sous l'objectif dès ${name(al[0])}. ${ADT.who(s.own)} agit sans attendre la fin de l'année.`, s.own);
    const a0 = al.find(i => i > d.calm); return row('ok', t, `Alerte en ${name(a0)}, ${d.ev - a0} mois avant l'événement. ${ADT.who(s.own)} a le temps d'agir.`, s.own);
  }),
  day: L => {
    const y = L.day, out = Object.entries(ADT.DEM).map(([k, d]) => { const v = (y.a[k] || {}).v; return !v ? wait(d.t, 'Sans réponse.') : v !== d.a ? row('ko', d.t, d.bad, 'sc') : pinOk(L, 'day.' + k, d.pf) ? row('ok', d.t, d.ok, 'sc') : row('warn', d.t, 'La réponse est bonne. La phrase jointe n\'est pas la règle qui la fonde.', 'sc'); });
    Object.entries(ADT.EXTRA).forEach(([k, d]) => { const v = y.x[k]; out.push(!v ? wait(d[0], 'Ni oui, ni non.') : row((v === 'oui') === (d[2] > 0) ? 'ok' : 'ko', d[0], v === 'oui' ? d[3] : d[4])); });
    const u = ADT.dayUsed(L); out.push(u > ADT.DAYMIN ? row('ko', 'Le temps', `${u} minutes de travail pour ${ADT.DAYMIN} disponibles. À 17 h, Maëlys repart sans une partie des preuves.`, 'sc') : row('ok', 'Le temps', `${u} minutes sur ${ADT.DAYMIN}. Maëlys repart à l'heure, avec tout.`, 'sc')); return out;
  },
};
ADT.EPF = {
  2: { tic: ['Pourquoi ne pas partir des tickets, ou des comptes désactivés ?', ['b3.2', 'b3.3']], two: ['Pourquoi réunir plusieurs listes ?', ['b3.4', 'b1.2']] },
  8: { tic: ['Pourquoi cette source plutôt que les autres ?', ['h4.3', 'h4.4']] },
};
ADT.allOk = (L, m) => ADT.play[m](L).every(r => r.k === 'ok');
ADT.rowOk = (L, m, i) => { const r = ADT.play[m](L)[i]; return !!r && r.k === 'ok'; };
ADT.done = (L, m) => ADT.fresh(L, m) && ADT.allOk(L, m);
// Rapprochement : lignes de A sans correspondance dans B, selon la clé choisie
const slug = s => norm(s).replace(/\s+/g, '.');
const keyOf = (l, r, k) => { if (k === 'num') return l === 'CPT' || l === 'RH' ? r[1] || null : l === 'PRO' ? ((/E-\d+/.exec(r[1]) || [])[0] || null) : null; return l === 'RH' ? slug(r[0]) : r[0]; };
ADT.joinRows = (a, b, k) => { const B = ADT.LISTS[b].rows; const none = ADT.LISTS[a].rows.every(r => !keyOf(a, r, k)) || B.every(r => !keyOf(b, r, k)); return { none, rows: ADT.LISTS[a].rows.map((r, i) => { const x = keyOf(a, r, k); return { i, r, hit: x ? B.map((s, j) => (keyOf(b, s, k) === x ? j : -1)).filter(j => j >= 0) : [] }; }) }; };
ADT.api = { act: ADT.act, play: ADT.play };
if (typeof module !== 'undefined') module.exports = ADT;
})(typeof window !== 'undefined' ? window : globalThis);

/* Uptime · Continuité et reprise (CISSP 1.7, 7.10, 7.11, 7.12, 7.13) — modèle métier sans DOM de l'outil fictif « Relève ».
   Rien n'est stocké comme « juste » : l'heure de retour d'une activité, la tenue d'une stratégie sous quatre sinistres, la lecture d'un jeu
   de copies, le déroulé d'un plan (qui fait quoi, quand) et la suite d'une crise sont recalculés à chaque lecture.
   Toute modification passe par CRL.act(L, op, args). L est du JSON pur. Durées et prix : valeurs d'exercice, à mesurer chez soi. */
(function (G) {
'use strict';
const CRL = G.CRL = {};

// ===================================================================== utilitaires (repris du cours cissite)
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = s => String(s || '').replace(/[  ]/g, ' ').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const p2 = n => String(n).padStart(2, '0');
const grp = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const num = (x, dec = 0) => { const v = +x || 0; const [i, d] = Math.abs(v).toFixed(dec).split('.'); return (v < 0 ? '−' : '') + grp(i) + (d && +d ? ',' + d.replace(/0+$/, '') : ''); };
const eur = x => num(Math.round(x)) + ' €';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const frText = x => x.split(/(<[^>]*>)/).map((p, i) => (i % 2 ? p : p.replace(/(\d) (?=\d{3}(?!\d))/g, '$1 ').replace(/(\d) (?=[€%])/g, '$1 ').replace(/« /g, '« ').replace(/ (?=[»:;?!])/g, ' '))).join('');
const frAll = o => { Object.keys(o).forEach(k => { if (typeof o[k] === 'string') o[k] = frText(o[k]); else if (o[k] && typeof o[k] === 'object') frAll(o[k]); }); return o; };
class CrlError extends Error { constructor(m) { super(m); this.crl = true; } }
const err = m => { throw new CrlError(m); };
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DOW = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const DT = {
  n: s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : NaN; },
  fr: s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? `${m[3]}/${m[2]}/${m[1]}` : '—'; },
  long: s => { if (isNaN(DT.n(s))) return '—'; const [y, m, d] = s.split('-').map(Number); return `${DOW[new Date(DT.n(s) * 864e5).getUTCDay()]} ${d === 1 ? '1er' : d} ${MONTHS[m - 1]} ${y}`; },
};
const hm = (base, add) => { const t = base + add; return `${p2(Math.floor(t / 60) % 24)} h ${p2(t % 60)}`; };
const dur = s => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ' ' + p2(s % 60) + ' s' : ''}`);
CRL.util = { clone, esc, norm, num, eur, clamp, DT, err, p2, frAll, hm, dur };
const H = h => (h < 1 ? `${Math.round(h * 60)} min` : h < 72 || h % 24 ? `${num(h, 1)} h` : `${h / 24} jours`);
const HM = m => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ' ' + p2(m % 60) : ''}`);
CRL.util.H = H; CRL.util.HM = HM;

// ===================================================================== personnes
CRL.PEOPLE = {
  me: ['Toi', 'Administrateur d’Aurora'], kh: ['Karim Haddad', 'Directeur des systèmes d’information'], mc: ['Marion Chevalier', 'Responsable de la sécurité (RSSI)'],
  gb: ['Gérard Blanc', 'Président et directeur général'], cd: ['Claire Dubois', 'Directrice administrative et financière'], ca: ['Coline Astier', 'Auditrice interne'],
  lo: ['Loïc Marchand', 'Intendant sportif, responsable des stages'], sp: ['Sonia Pereira', 'Responsable de la boutique'], en: ['Elsa Nguyen', 'Chargée des abonnements'],
  eg: ['Émilie Garnier', 'Responsable du centre de formation'], il: ['Isaure Lussac', 'Infirmière du centre de formation'], as: ['Agathe Simon', 'Responsable de l’atelier'],
  mb: ['Mehdi Bouzid', 'Responsable de la sûreté du stade'], nb: ['Nora Belkacem', 'Déléguée à la protection des données (DPO)'], ef: ['Emma Fontaine', 'Chargée de communication'],
  ql: ['Quentin Lemaire', 'Administrateur systèmes et réseaux'], sb: ['Sofiane Benali', 'Administrateur systèmes et réseaux'], lm: ['Léa Martin', 'Technicienne, centre de services'],
  od: ['Astreinte Ondalis', 'Hébergeur de la cage de Saint-Denis'], pq: ['Philibert Quillan', 'Directeur de l’Arène Vauclair'],
};
CRL.who = id => (CRL.PEOPLE[id] || ['—'])[0];
CRL.role = id => (CRL.PEOPLE[id] || ['', '—'])[1];

// ===================================================================== pièces : une ligne = un fait que l'on peut prendre
const D = (t, kind, from, d, lines) => ({ t, kind, from, d, lines });
CRL.DOCS = {
  // ---- mission 1 : analyse d'impact
  MET: D('Règle de calcul', 'Méthode', 'Marion Chevalier, révisée après l’incendie de décembre', '2027-01-08', [
    'La limite d’une activité est le moment où son arrêt devient inacceptable. Elle se lit dans un fait, jamais dans un adjectif.',
    'Décision (1 h) + remise en route + remise à jour du travail : la somme tient dans la limite.',
    'La moitié forfaitaire de l’ancienne politique est abandonnée. On calcule, activité par activité.',
    'Une reprise plus rapide que nécessaire se paie chaque année. L’enveloppe est de 40 000 €.']),
  ELO: D('Entretien : stages de vacances', 'Entretien', 'Loïc Marchand, intendant sportif', '2027-01-11', [
    'Pour moi, tout est critique. Sans l’outil, autant fermer.',
    'Le lundi, 140 enfants arrivent entre 8 h et 9 h. La liste imprimée la veille suffit pour la journée.',
    'Le lendemain matin, des groupes ont changé et des allergies aussi. Sans fiche à jour, je n’accueille personne.',
    'Quand l’outil revient, deux personnes passent deux heures à recopier ce qui a été noté sur papier.',
    'Une demi-journée de changements se retrouve de mémoire. Au-delà, on oublie quelqu’un.']),
  ESO: D('Entretien : vente en ligne', 'Entretien', 'Sonia Pereira, responsable de la boutique', '2027-01-11', [
    'Une heure sans vente en ligne, c’est la catastrophe.',
    'Après trois jours sans expédition, les clients annulent en masse et le transporteur résilie : la direction a dit « pas ça ».',
    'Au retour, il faut une journée de huit heures pour rapprocher commandes, paiements et stock.',
    'Un paiement sans commande se retrouve pendant une heure, à la main. Après, on ne sait plus à qui est l’argent.']),
  EEL: D('Entretien : abonnements', 'Entretien', 'Elsa Nguyen, chargée des abonnements', '2027-01-12', [
    'En janvier, personne ne s’abonne. Une semaine d’arrêt passerait inaperçue.',
    'Du 1er au 10 juin, 9 000 abonnés renouvellent. Ils ont tous une place réservée.',
    'Après un arrêt, vérifier les places attribuées deux fois prend douze heures.',
    'Une place vendue à deux personnes ne se rattrape pas. Un quart d’heure de ventes, c’est ce que je sais relire.']),
  EEM: D('Entretien : centre de formation', 'Entretien', 'Émilie Garnier, ouverture le 19 avril 2027', '2027-01-12', [
    'Seize apprentis dormiront sur place. Leur fiche d’urgence dit les allergies et les traitements.',
    'L’infirmière imprime les fiches à 8 h. À 16 h, les traitements du soir ont changé : le papier ne vaut plus rien.',
    'Remettre les fiches à jour après un arrêt : une heure, pas plus.',
    'Les fiches changent une fois par jour. La copie de la veille au soir convient.']),
  CGV: D('Conditions d’abonnement', 'Contrat', 'Service juridique, article 7', '2026-09-01', [
    'L’abonné prioritaire répond avant le 10 juin.',
    'Si le service est indisponible plus de 48 heures pendant la période, la priorité tombe et la place est remise en vente.',
    'Aurora prévient l’abonné par SMS, au numéro donné à l’inscription.']),
  FLU: D('Ce qui sort de nos serveurs', 'Relevé', 'Quentin Lemaire, trafic de décembre', '2027-01-07', [
    'Stages, chaque jour à 7 h : Tablée Douce lit les allergies, puis prépare les repas.',
    'Vente en ligne, à chaque commande : Encaissia accepte ou refuse le paiement.',
    'Abonnements, en juin : Sonnette envoie les SMS de priorité.',
    'Centre de formation, chaque soir : le cabinet du Mail dépose les traitements prescrits.',
    'Toutes les nuits : mise à jour des postes par l’éditeur. Un retard d’une semaine reste sans effet.']),
  // ---- mission 2 : stratégies
  BES: D('Limites signées', 'Analyse d’impact', 'Les responsables d’activité, janvier 2027', '2027-01-29', [
    'Centre de formation : limite 8 h, dont une heure de remise à jour. L’outil doit revenir en 6 h au plus.',
    'Stages : l’outil doit revenir en 21 h au plus.',
    'Abonnements : en 35 h au plus. Vente en ligne : en 63 h au plus.',
    'Atelier : limite dix jours. Pendant l’arrêt, un confrère floque nos maillots : 6 000 € au pire.']),
  ARN: D('Projet d’accord avec l’Arène Vauclair', 'Accord réciproque', 'Philibert Quillan, directeur de l’arène', '2027-02-01', [
    'Chacun accueille les serveurs de l’autre en cas de sinistre. Participation : 2 000 € par activité et par an.',
    'L’accueil se fait « selon la place disponible ». Les soirs de spectacle, notre salle est pleine.',
    'L’arène a joué 164 soirs en 2026, souvent les mêmes que vos matchs.',
    'Nos équipes se connaissent bien et s’entraideront.']),
  CAR: D('Carte des crues', 'Document officiel', 'Préfecture, plan de prévention', '2025-06-12', [
    'Zone inondable : siège d’Aurora, avenue du Stade, et Arène Vauclair, à 1,8 km.',
    'Saint-Denis, rue de l’hébergeur : hors zone.',
    'Durée d’évacuation à prévoir pour le quartier : quatre à dix jours.']),
  CLD: D('Offre cloud à la demande', 'Contrat', 'Région de Paris, conditions générales', '2027-01-20', [
    'Une machine se crée en quelques minutes, selon la capacité disponible dans la région.',
    'La capacité réservée est garantie à son titulaire, même quand la région est saturée.',
    'Le client reste responsable de ses copies et de ses comptes d’administration.']),
  MAL: D('Retour d’un club voisin', 'Compte rendu', 'Cercle de partage des clubs', '2026-11-18', [
    'Le site de secours recevait chaque écriture en direct. Il a reçu les fichiers chiffrés en trois secondes.',
    'Les copies de la nuit étaient en ligne, avec le même compte d’administration : effacées.',
    'Seule une copie que personne ne pouvait modifier avant trente jours a permis de repartir.']),
  DEL: D('Délégation de pouvoirs', 'Règle', 'Gérard Blanc', '2027-01-04', [
    'Le responsable d’une activité peut accepter une perte jusqu’à 10 000 €, par écrit, pour son activité.',
    'Au-delà, la décision me revient.',
    'La direction informatique propose et chiffre. Elle n’accepte pas une perte à la place d’un métier.']),
  // ---- mission 3 : enquête sur les copies
  JOB: D('Journal des copies', 'Journal', 'Serveur de sauvegarde', '2027-03-08', [
    '12/11/2026, 10 h 20 : restauration d’essai de la base des stages, relue par Loïc Marchand. Conforme.',
    '16/02/2027, 22 h : début des copies vers Saint-Denis avec la clé « février ». Relecture après copie : non demandée.',
    '28/02/2027, 22 h : complète de tous les serveurs vers Saint-Denis. Travail terminé.',
    '05/03/2027, 21 h 15 : restauration demandée. Complète du 28/02 : déchiffrement refusé, clé « 2025 » présentée.',
    '05/03/2027, 21 h 40 : complète du 14/02 lue avec la clé « 2025 ». Restauration terminée.']),
  CLE: D('Registre des clés', 'Registre', 'Marion Chevalier', '2027-03-08', [
    'Clé « 2025 » : protège les copies vers Saint-Denis jusqu’au 15/02/2027, et toutes les copies immuables.',
    'Clé « février » : protège les copies vers Saint-Denis depuis le 16/02/2027. Rangée sur srv-stages.',
    'Clé « février » : exemplaire papier remis au coffre par Quentin le 17/02. Aucun mode d’emploi joint, personne n’a été prévenu.']),
  RAP: D('Rapport hebdomadaire', 'Rapport', 'Envoi automatique à la boîte « exploitation »', '2027-03-01', [
    'Copies vers Saint-Denis : 100 % réussies. Réussi veut dire : le travail est arrivé au bout.',
    'Restaurations d’essai depuis le 12/11/2026 : 0.',
    'Destinataire : boîte « exploitation ». Dernière ouverture : 22/01/2027.']),
  SOF: D('Récit de Sofiane', 'Témoignage', 'Sofiane Benali', '2027-03-06', [
    'Vendredi 5 mars à 18 h 40, la baie de srv-stages s’est arrêtée. Ses disques, et les copies locales qu’elle portait, sont perdus.',
    'J’ai demandé la copie la plus récente. Refusée. Puis la suivante, puis celle d’avant.',
    'Celle du 14 février s’est ouverte. J’ai cru que les autres étaient abîmées.',
    'Samedi à 9 h, Loïc a vu les inscriptions s’arrêter à la mi-février.']),
  ATE: D('Journal de l’atelier', 'Journal', 'Poste de Denis et partage de l’atelier', '2027-03-04', [
    'Mardi 2 mars, 2 h 10 : connexion inconnue sur le partage. Un programme est déposé.',
    'Mercredi 3 mars, 11 h : les fichiers ne s’ouvrent plus. Les copies de S1 non plus.',
    'Copies immuables : personne n’a pu les modifier. Clé « 2025 ».']),
  DEM: D('Trois restaurations demandées', 'Demande', 'Karim Haddad', '2027-03-08', [
    'Stages : tout, jusqu’au jeudi 4 mars au soir. En quatre heures au plus.',
    'Vente en ligne : la base du jeudi 4 mars au soir, en quatre heures au plus. Elle se copie en différentielles.',
    'Atelier : l’état le plus récent où personne n’était encore entré.']),
  // ---- mission 4 : plan de reprise
  CMP: D('Qui sait faire quoi', 'Tableau', 'Relevé avec chaque équipe', '2027-04-02', [
    'Karim décide. Sans lui, Claire Dubois décide, par écrit.',
    'Cage, réseau, dépôt des copies : l’astreinte Ondalis sait faire. Pas l’annuaire, pas nos restaurations.',
    'Quentin et Sofiane savent faire toute la technique. Léa sait sortir les clés et restaurer, sauf la vente en ligne.',
    'Les fiches du centre sont validées par Émilie Garnier ou Isaure Lussac. Personne d’autre ne sait les relire.',
    'Marion ou Léa ouvrent le coffre des clés.']),
  LIM: D('Heures à tenir', 'Exigences', 'Issues de l’analyse d’impact', '2027-04-02', [
    'Fiches du centre : validées 4 h après le sinistre, décision comprise.',
    'Stages en 12 h, abonnements en 24 h, vente en ligne en 48 h.',
    'Personne ne travaille plus de dix heures. Une personne épuisée efface la mauvaise base.',
    'La bascule prend un peu moins de quatre heures. Au-delà de trois heures d’attente, elle finit après la limite du centre.']),
  DEC: D('Leçons de décembre', 'Retour d’expérience', 'Karim Haddad', '2027-01-06', [
    'Le plan était rangé sur le partage du siège. Le siège n’avait plus de courant.',
    'La messagerie s’ouvre avec l’annuaire du siège. Elle est tombée avec lui.',
    'Quentin était en congé. Trois étapes ne portaient que son nom.',
    'L’agent d’accueil a voulu basculer dès la première alarme. C’était un fusible.']),
  // ---- mission 5 : audit
  REF: D('Ce que l’audit vérifie', 'Référentiel', 'Coline Astier', '2027-04-26', [
    'Chaque limite d’activité est relue par son responsable depuis moins d’un an.',
    'Les personnes appelées la nuit répondent en trente minutes.',
    'Le site de secours tient la charge prévue par le plan.',
    'Un accord de secours est vivant : place, matériel et contact confirmés depuis moins d’un an.',
    'Une copie n’est prouvée que par une restauration relue.',
    'Une leçon est close quand la correction est constatée, pas quand elle est promise.',
    'Un fournisseur dont dépend une activité essentielle a essayé son propre plan depuis moins d’un an.']),
  GRA: D('Échelle de gravité', 'Méthode', 'Coline Astier', '2027-04-26', [
    'Critique : une activité essentielle ne reviendrait pas dans sa limite, ou une personne serait en danger.',
    'Majeur : le secours existe, mais une partie du plan ne fonctionnerait pas comme écrit.',
    'Mineur : le plan fonctionne, une trace ou une forme manque.']),
  // ---- mission 6 : programme d'exercices
  CAL: D('Calendrier de juin', 'Calendrier', 'Direction', '2027-05-07', [
    'Samedi 29 mai : match à domicile. Toute l’équipe est au stade.',
    'Du 1er au 10 juin : renouvellement des abonnements. Aucune intervention qui puisse le ralentir.',
    'Dimanche matin : le moment le plus calme de la vente en ligne, quatre commandes en moyenne.',
    'L’assureur attend les comptes rendus avant le 30 juin 2027.']),
  EXR: D('Règles d’un essai', 'Politique', 'Marion Chevalier', '2027-05-03', [
    'On ne coupe jamais la production d’une activité avant d’avoir réussi son essai en parallèle.',
    'Tout essai qui touche une machine a un critère d’arrêt écrit, que l’équipe applique sans demander.',
    'Le propriétaire de l’activité est prévenu de chaque essai qui la touche. L’hébergeur aussi, dès que l’on se sert de sa cage.',
    'Une coupure réelle s’annonce aux clients. Une alerte jouée s’annonce à la sûreté, pour ne pas appeler les pompiers.']),
  RET: D('Essai d’avril : ce qui a gêné', 'Retour d’expérience', 'Observateurs du 27 avril', '2027-04-28', [
    'Appel de 21 h : deux numéros sur neuf ne répondaient plus.',
    'À la cage, la clé des copies était au siège. On a attendu quarante minutes.',
    'Émilie n’a pas su quelle liste de contrôle remplir. Elle a validé à l’œil.']),
  INC: D('Essai raté d’un confrère', 'Compte rendu', 'Cercle de partage des clubs', '2026-10-02', [
    'Coupure franche un dimanche, sans essai préalable. La licence du site de secours était refusée. Neuf heures d’arrêt réel.',
    'Personne n’avait prévenu la sûreté. Les pompiers sont venus, sirènes comprises.']),
  // ---- mission 7 : crise
  PLR: D('Plan de reprise, version 3', 'Plan', 'Aurora, approuvé en mai', '2027-05-28', [
    'Eau et électricité : personne n’entre. La sûreté coupe le courant, puis on regarde depuis la porte.',
    'On déclare le sinistre si la réparation dépasse trois heures, ou si personne ne sait l’estimer.',
    'Seul Karim déclare. Sans lui, Claire Dubois.',
    'Personne ne travaille plus de dix heures. La seconde équipe est désignée le premier matin.',
    'Le site de secours devient la production : il est sauvegardé à son tour le jour même.',
    'Une seule voix vers l’extérieur : des faits, un effet, l’heure du prochain point. Pas de cause supposée.']),
  VIO: D('Quand une panne concerne la vie privée', 'Consigne', 'Nora Belkacem', '2027-03-15', [
    'Une donnée de santé que l’on ne peut plus lire est une violation, même si personne ne l’a volée.',
    'Je dis s’il faut prévenir la CNIL. Le délai est de 72 heures après la découverte.']),
  RTR: D('Avant de revenir à S1', 'Procédure', 'Quentin Lemaire', '2027-06-18', [
    'Les données vivantes sont à Saint-Denis. La copie va de Saint-Denis vers S1, jamais l’inverse.',
    'S1 est sèche, alimentée et contrôlée par un électricien avant de rallumer.',
    'Chaque activité tourne quelque temps aux deux endroits, et l’on compare.',
    'Saint-Denis reste prêt jusqu’à ce que la dernière activité soit stable.',
    'Une salle réparée cache souvent un défaut. La première activité qui revient le découvre à ses frais.']),
  // ---- mission 8 : le tournoi
  TOI: D('Entretien : accueil du tournoi', 'Entretien', 'Loïc Marchand', '2027-06-24', [
    '640 joueurs, six jours. Si l’outil s’arrête, je crie très fort.',
    'Une journée se joue sur papier. Le lendemain matin, sans classement à jour, les arbitres refusent de commencer.',
    'Recopier une journée de feuilles prend quatre heures.',
    'Les feuilles de match partent à la corbeille au bout d’une heure.',
    'Bracelia active chaque bracelet d’accès, à chaque arrivée.']),
  MEI: D('Entretien : poste de secours', 'Entretien', 'Isaure Lussac', '2027-06-24', [
    'Un enfant peut avoir besoin de sa fiche à n’importe quelle minute. J’imprime donc tout à 8 h.',
    'À 16 h, les blessés du jour et les traitements ont changé. Mon papier ne vaut plus rien.',
    'Une heure pour remettre les fiches à jour.',
    'Je note chaque passage dans un cahier. Je peux recopier une demi-journée.',
    'Le cabinet du Mail envoie les ordonnances chaque midi.']),
  TRN: D('Convention du tournoi', 'Contrat', 'Ligue, club et Arène Vauclair', '2027-06-01', [
    'Du 5 au 10 juillet, la moitié des matchs se joue à l’Arène Vauclair, qui utilise toute sa salle informatique.',
    'La ligue demande la preuve d’un essai avant le premier jour.',
    'Du 2 juillet au 10 juillet, plus aucun changement n’est accepté sur les outils.']),
  EN8: D('Enveloppes du tournoi', 'Budget', 'Claire Dubois', '2027-06-24', [
    'Objectifs de reprise : 27 000 € au plus. Solutions de secours : 26 000 € au plus.',
    'La copie immuable est déjà payée depuis mars.',
    'Essais : trente-six heures d’équipe avant le tournoi.']),
  CO8: D('Copies de la base du tournoi', 'Relevé', 'Sofiane Benali', '2027-06-24', [
    'Demande de la ligue : relire la base du mercredi 23 juin au soir, en deux heures et demie au plus.',
    'Saint-Denis : complète le dimanche, incrémentielle chaque soir. Celle du 23 juin est illisible.',
    'Copies immuables : complète le dimanche, différentielle le mercredi.',
    'Toutes ces copies de juin : clé « février ».']),
  LE8: D('Leçons du 17 juin', 'Suivi', 'Karim Haddad', '2027-06-24', [
    'Détecteur d’eau posé sous le faux plancher de S1 : clos.',
    'Seconde équipe d’astreinte nommée : clos.',
    'Sauvegarde du site de secours dès le premier jour : clos.']),
  RE8: D('Ce que Gérard veut lire', 'Courriel', 'Gérard Blanc', '2027-06-25', [
    'Une décision, trois phrases, chacune prouvée. Dites aussi ce qui n’est pas prêt.',
    'Je ne signe pas « tout est sous contrôle ».',
    'Un défaut réparable avant le 2 juillet ne vaut pas une annulation.']),
};

// ===================================================================== 1. analyse d'impact : limite, reprise, remise à jour, perte admise
/* mtd = limite (heures) ; wrt = remise à jour du travail ; rpo = perte tolérable ; ext = le tiers dont l'arrêt suffit à tout bloquer. */
CRL.BIA = {
  STG: { t: 'Stages de vacances', own: 'lo', mtd: 24, wrt: 2, rpo: 4, ext: 'TAB', pf: { mtd: ['D:ELO:3'], wrt: ['D:ELO:4'], ext: ['D:FLU:1'] }, late: 'Mardi, 8 h. Loïc renvoie 140 enfants chez eux, faute de fiches à jour.', lost: 'Une journée de changements a disparu. Un enfant est inscrit dans deux groupes.', cut: 'Les repas arrivent sans la liste des allergies.' },
  VEL: { t: 'Vente en ligne', own: 'sp', mtd: 72, wrt: 8, rpo: 1, ext: 'ENC', pf: { mtd: ['D:ESO:2'], wrt: ['D:ESO:3'], ext: ['D:FLU:2'] }, late: 'Quatrième jour. Les annulations tombent et le transporteur résilie.', lost: 'Des paiements n’ont plus de commande. Personne ne sait à qui rendre l’argent.', cut: 'Le site est revenu, le paiement non : chaque panier échoue à la dernière étape.' },
  ABO: { t: 'Abonnements', own: 'en', mtd: 48, wrt: 12, rpo: .25, ext: 'SON', pf: { mtd: ['D:CGV:2'], wrt: ['D:EEL:3'], ext: ['D:FLU:3', 'D:CGV:3'] }, late: 'Les priorités tombent. Des abonnés de vingt ans perdent leur siège.', lost: 'La même place a été vendue deux fois. Les deux familles viendront.', cut: 'L’outil marche, mais aucun abonné ne reçoit son SMS.' },
  CEN: { t: 'Centre de formation', own: 'eg', mtd: 8, wrt: 1, rpo: 24, ext: 'CAB', pf: { mtd: ['D:EEM:2'], wrt: ['D:EEM:3'], ext: ['D:FLU:4'] }, late: 'Il est plus de 16 h. L’infirmière donne un traitement d’après une fiche du matin.', lost: 'Les fiches ont plus d’une journée : les ordonnances d’hier n’y sont pas.', cut: 'Les fiches s’ouvrent, sans les ordonnances du jour.' },
  TOU: { t: 'Accueil du tournoi', own: 'lo', mtd: 24, wrt: 4, rpo: 1, ext: 'BRA', pf: { mtd: ['D:TOI:2'], wrt: ['D:TOI:3'], ext: ['D:TOI:5'] }, late: 'Deuxième matin. Les arbitres refusent de commencer, 640 joueurs attendent.', lost: 'Les feuilles de match sont à la corbeille : des résultats ont disparu.', cut: 'Les joueurs sont inscrits, leurs bracelets n’ouvrent aucune porte.' },
  SEC: { t: 'Poste de secours', own: 'il', mtd: 8, wrt: 1, rpo: 4, ext: 'CAB', pf: { mtd: ['D:MEI:2'], wrt: ['D:MEI:3'], ext: ['D:MEI:5'] }, late: 'Il est plus de 16 h. Isaure soigne un blessé sans connaître son allergie.', lost: 'Une journée de passages manque. Le cahier n’y suffit pas.', cut: 'Les fiches s’ouvrent, sans les ordonnances du midi.' },
};
CRL.EXT = { TAB: 'Tablée Douce, les repas', ENC: 'Encaissia, le paiement', SON: 'Sonnette, les SMS', CAB: 'Cabinet du Mail, les ordonnances', BRA: 'Bracelia, les bracelets d’accès', EDI: 'L’éditeur des mises à jour', TRA: 'Le transporteur des colis' };
CRL.HRS = { mtd: [4, 8, 24, 48, 72, 168], wrt: [1, 2, 4, 8, 12, 24], rto: [1, 2, 4, 8, 12, 24, 48, 72], rpo: [.25, 1, 4, 24, 72] };
CRL.CRTO = { 1: 30000, 2: 22000, 4: 14000, 8: 9000, 12: 7000, 24: 4000, 48: 2000, 72: 1000 };
CRL.CRPO = { .25: 6000, 1: 3000, 4: 1000, 24: 0, 72: 0 };
const DECH = 1;
CRL.biaCost = L => CRL.sc(L).bia.reduce((s, a) => s + (CRL.CRTO[L.bia[a].rto] || 0) + (CRL.CRPO[L.bia[a].rpo] || 0), 0);
CRL.biaSig = L => JSON.stringify(CRL.sc(L).bia.map(a => [a, L.bia[a].mtd, L.bia[a].wrt, L.bia[a].rto, L.bia[a].rpo, L.bia[a].ext]));
/* Une panne longue, activité par activité : heure de retour, travail remis à jour, données perdues, tiers oublié. */
CRL.biaRes = (L, a) => {
  const A = CRL.BIA[a], x = L.bia[a], full = x.mtd && x.wrt && x.rto && x.rpo && x.ext, back = DECH + (x.rto || 0), done = back + A.wrt, bad = [];
  if (!full) return { a, full: false, ok: false, back, done, bad: ['Ligne incomplète : la panne ne peut pas être jouée pour cette activité.'] };
  if (done > A.mtd) bad.push(A.late); if (x.rpo > A.rpo) bad.push(A.lost); if (x.ext !== A.ext) bad.push(A.cut);
  if (done <= A.mtd && x.wrt < A.wrt) bad.push(`${CRL.who(A.own)} n’a pas fini de remettre son travail à jour à l’heure annoncée.`);
  if (done <= A.mtd && x.mtd > A.mtd) bad.push(`${CRL.who(A.own)} refuse de signer cette limite : « Je serais en faute bien avant. »`);
  if (x.mtd < A.mtd) bad.push('Personne ne souffrait encore à cette heure-là. La limite inscrite est plus sévère que le fait qui la porte.');
  if (x.wrt > A.wrt) bad.push('La remise à jour a duré moins longtemps que prévu. Le chiffre inscrit ne vient pas de l’entretien.');
  return { a, full: true, back, done, ok: !bad.length, bad };
};
CRL.biaFresh = L => !!L.biaRun && L.biaRun === CRL.biaSig(L);

// ===================================================================== 2. stratégies de reprise : quatre sinistres sur les mêmes choix
CRL.LOT = {
  CEN: { t: 'Centre de formation', max: 6, w: 'des fiches médicales' }, STG: { t: 'Stages de vacances', max: 21, w: '140 enfants' }, ABO: { t: 'Abonnements', max: 35, w: '9 000 abonnés' }, VEL: { t: 'Vente en ligne', max: 63, w: 'les commandes' }, ATE: { t: 'Atelier', max: 200, w: 'le flocage' },
  TOU: { t: 'Accueil du tournoi', max: 19, w: '640 joueurs' }, SEC: { t: 'Poste de secours', max: 6, w: 'des fiches médicales' },
};
/* h = heures avant reprise ; live = reçoit chaque écriture en direct ; far = hors de la zone inondable. */
CRL.OPT = {
  non: { t: 'Aucun secours', en: 'risk acceptance', c: 0, h: 0, w: 'On attend la réparation. Quelqu’un doit l’accepter.' },
  cold: { t: 'Salle louée, vide', en: 'cold site', c: 5000, h: 96, far: 1, w: 'Courant, climatisation, réseau. Aucune machine : on les achète, on les installe.' },
  mob: { t: 'Camion équipé', en: 'mobile site', c: 9000, h: 18, far: 1, w: 'Une salle sur roues, livrée où l’on veut, puis chargée avec nos copies.' },
  rec: { t: 'Accord avec l’Arène Vauclair', en: 'reciprocal agreement', c: 2000, h: 8, w: 'Chacun héberge l’autre, si la place le permet.' },
  clo: { t: 'Cloud à la demande', en: 'cloud recovery', c: 7000, h: 12, far: 1, w: 'Des machines créées le jour du sinistre, à partir de nos copies.' },
  warm: { t: 'Machines prêtes à Saint-Denis', en: 'warm site', c: 14000, h: 4, far: 1, live: 1, w: 'Serveurs installés, données reçues au fil de l’eau, applications à démarrer.' },
  hot: { t: 'Second site en marche', en: 'hot site', c: 34000, h: 1, far: 1, live: 1, w: 'Tout est allumé, l’équipe bascule.' },
  mir: { t: 'Site miroir', en: 'mirrored site', c: 60000, h: 0, far: 1, live: 1, w: 'Une copie exacte, écrite en même temps. Personne ne voit la bascule.' },
};
CRL.ADD = {
  imm: { t: 'Copie immuable, compte séparé', c: 6000, w: 'Personne ne peut l’effacer avant trente jours, pas même un administrateur.' },
  res: { t: 'Capacité cloud réservée', c: 4000, w: 'La place est à nous, même le jour où tout le monde en veut.' },
  ass: { t: 'Assurance des pertes d’exploitation', c: 3000, w: 'Elle rembourse une partie du chiffre d’affaires perdu.' },
  lig: { t: 'Second lien entre le siège et Saint-Denis', c: 5000, w: 'Un autre opérateur, un autre tracé.' },
};
CRL.DIS = {
  FEU: { t: 'La salle S1 brûle', g: 'Un seul bâtiment est touché.', run: () => null },
  CRU: { t: 'La crue, six jours', g: 'Le quartier est évacué. Tout le département cherche des machines.', run: (L, o) => (o === 'rec' ? 'L’Arène Vauclair est sous l’eau, elle aussi.' : o === 'clo' && !CRL.hasAdd(L, 'res') ? 'La région cloud est saturée. Aucune machine avant quatre jours.' : null) },
  MAL: { t: 'Un programme chiffre tout', g: 'L’intrus a un compte d’administration depuis deux jours.', run: (L, o) => (CRL.hasAdd(L, 'imm') ? null : CRL.OPT[o].live ? 'Le secours a recopié les fichiers chiffrés en trois secondes.' : 'Les copies étaient en ligne, avec le même compte. Effacées. Il n’y a rien à restaurer.') },
  MAT: { t: 'Panne générale, un soir de match', g: 'S1 s’arrête à 19 h. L’arène joue aussi.', run: (L, o) => (o === 'rec' ? 'La salle de l’arène est pleine : c’est leur soir, aussi. Personne ne nous fait de place.' : null) },
};
CRL.hasAdd = (L, k) => L.str.add.includes(k) || (CRL.sc(L).own || []).includes(k);
CRL.strCost = L => CRL.sc(L).lots.reduce((s, l) => s + ((CRL.OPT[L.str.o[l]] || {}).c || 0), 0) + L.str.add.reduce((s, k) => s + CRL.ADD[k].c, 0);
CRL.strSig = L => JSON.stringify([CRL.sc(L).lots.map(l => L.str.o[l]), L.str.add.slice().sort()]);
CRL.strRes = (L, d, l) => {
  const o = L.str.o[l], O = CRL.OPT[o], T = CRL.LOT[l]; if (!O) return { ok: false, txt: 'Aucun choix.' }; if (o === 'non') return { ok: false, off: true, txt: 'Arrêt jusqu’à la réparation.' };
  const no = CRL.DIS[d].run(L, o); if (no) return { ok: false, txt: no };
  return O.h <= T.max ? { ok: true, h: O.h, txt: O.h ? `Revient en ${H(O.h)}, pour ${H(T.max)} permises.` : 'Personne n’a rien vu.' } : { ok: false, h: O.h, txt: `Revient en ${H(O.h)}. Il fallait ${H(T.max)} au plus : trop tard pour ${T.w}.` };
};
CRL.strFresh = L => !!L.str.run && L.str.run === CRL.strSig(L);
CRL.lotOk = (L, l) => Object.keys(CRL.DIS).every(d => CRL.strRes(L, d, l).ok);

// ===================================================================== 3. copies : générations, chaînes, clés et lieux
/* k : F complète, I incrémentielle, D différentielle ; pl : S1, SD (Saint-Denis), IM (immuable) ; key : k25 ou kfe ; min = minutes de lecture. */
const M = (srv, k, d, pl, key, min, x = {}) => Object.assign({ srv, k, d, pl, key, min }, x);
CRL.MED = {
  sf0: M('STG', 'F', '2027-02-14', 'SD', 'k25', 70), sf1: M('STG', 'F', '2027-02-28', 'SD', 'kfe', 75), si1: M('STG', 'I', '2027-03-01', 'SD', 'kfe', 12), si2: M('STG', 'I', '2027-03-02', 'SD', 'kfe', 14), si3: M('STG', 'I', '2027-03-03', 'SD', 'kfe', 10), si4: M('STG', 'I', '2027-03-04', 'SD', 'kfe', 16), sl4: M('STG', 'F', '2027-03-04', 'S1', 'k25', 40, { no: 'Cette copie était dans la baie détruite. Elle n’existe plus.' }),
  vf1: M('VEL', 'F', '2027-02-28', 'SD', 'kfe', 150), vd1: M('VEL', 'D', '2027-03-01', 'SD', 'kfe', 20), vd2: M('VEL', 'D', '2027-03-02', 'SD', 'kfe', 35), vd3: M('VEL', 'D', '2027-03-03', 'SD', 'kfe', 50), vd4: M('VEL', 'D', '2027-03-04', 'SD', 'kfe', 65),
  al1: M('ATE', 'F', '2027-02-28', 'S1', 'k25', 30, { no: 'Cette copie de S1 a été chiffrée par l’intrus.' }), al2: M('ATE', 'I', '2027-03-01', 'S1', 'k25', 8, { no: 'Cette copie de S1 a été chiffrée par l’intrus.' }), af1: M('ATE', 'F', '2027-02-28', 'IM', 'k25', 55), ai1: M('ATE', 'I', '2027-03-01', 'IM', 'k25', 15), ai2: M('ATE', 'I', '2027-03-02', 'IM', 'k25', 15, { inf: 1 }), ai3: M('ATE', 'I', '2027-03-03', 'IM', 'k25', 15, { inf: 1 }),
  tf0: M('TOU', 'F', '2027-06-13', 'IM', 'kfe', 90), td0: M('TOU', 'D', '2027-06-16', 'IM', 'kfe', 35), te1: M('TOU', 'F', '2027-06-13', 'SD', 'kfe', 80), tf1: M('TOU', 'F', '2027-06-20', 'SD', 'kfe', 85), ti1: M('TOU', 'I', '2027-06-21', 'SD', 'kfe', 12), ti2: M('TOU', 'I', '2027-06-22', 'SD', 'kfe', 12), ti3: M('TOU', 'I', '2027-06-23', 'SD', 'kfe', 12, { no: 'La copie du 23 juin à Saint-Denis est illisible.' }), tf2: M('TOU', 'F', '2027-06-20', 'IM', 'kfe', 95), td3: M('TOU', 'D', '2027-06-23', 'IM', 'kfe', 40),
};
CRL.MK = { F: ['Complète', 'full'], I: ['Incrémentielle', 'incremental'], D: ['Différentielle', 'differential'] };
CRL.PL = { S1: 'Salle S1', SD: 'Saint-Denis', IM: 'Copie immuable' };
CRL.KEY = { k25: 'Clé « 2025 »', kfe: 'Clé « février »' };
CRL.DMD = {
  A: { t: 'Stages', srv: 'STG', want: '2027-03-04', max: 240, ask: 'Tout, jusqu’au jeudi 4 mars au soir. Quatre heures au plus.' },
  B: { t: 'Vente en ligne', srv: 'VEL', want: '2027-03-04', max: 240, ask: 'La base du jeudi 4 mars au soir. Quatre heures au plus.' },
  C: { t: 'Atelier', srv: 'ATE', want: '2027-03-01', max: 240, inf: 1, ask: 'L’état le plus récent où personne n’était encore entré.' },
  T: { t: 'Tournoi', srv: 'TOU', want: '2027-06-23', max: 150, ask: 'La base du mercredi 23 juin au soir. Deux heures et demie au plus.' },
};
const dShort = d => { const [, m, j] = d.split('-').map(Number); return `${j === 1 ? '1er' : j} ${MONTHS[m - 1]}`; };
CRL.dShort = dShort;
CRL.medT = id => { const m = CRL.MED[id]; return `${CRL.MK[m.k][0]} du ${dShort(m.d)}`; };
CRL.bkSig = (L, q) => JSON.stringify([L.bk[q].m.slice().sort(), L.bk[q].key]);
CRL.bkTime = (L, q) => L.bk[q].m.reduce((s, i) => s + CRL.MED[i].min, 0);
/* Lire un jeu de copies comme le ferait le logiciel : la première impossibilité arrête tout. */
CRL.bkRes = (L, q) => {
  const Q = CRL.DMD[q], b = L.bk[q], S = b.m.map(i => Object.assign({ id: i }, CRL.MED[i])).sort((x, y) => (x.d < y.d ? -1 : x.d > y.d ? 1 : x.k === 'F' ? -1 : 1)), min = CRL.bkTime(L, q), ko = (txt, at) => ({ ok: false, txt, at, min });
  if (!S.length) return ko('Le lecteur est vide.'); if (!b.key) return ko('Aucune clé n’est présentée : tout est chiffré.');
  const lost = S.find(x => x.no); if (lost) return ko(lost.no, lost.id);
  const lock = S.find(x => x.key !== b.key); if (lock) return ko(`${CRL.medT(lock.id)} : déchiffrement refusé avec cette clé.`, lock.id);
  const F = S.filter(x => x.k === 'F'); if (!F.length) return ko('Il n’y a que des changements. Rien ne dit sur quoi les appliquer : il manque une complète.');
  if (F.length > 1) return ko('Deux complètes dans le lecteur. L’une écraserait l’autre : garde celle qui sert.');
  let day = DT.n(F[0].d), inf = false, last = F[0].d; const rest = S.filter(x => x !== F[0]);
  for (const x of rest) {
    if (x.d < F[0].d) return ko(`${CRL.medT(x.id)} est plus ancienne que la complète : elle ne s’applique pas.`, x.id);
    if (x.k === 'I') { if (DT.n(x.d) !== day + 1) return ko(`La chaîne est rompue avant le ${dShort(x.d)}. Une incrémentielle ne contient que les changements depuis la copie précédente.`, x.id); day += 1; } else { const base = Object.values(CRL.MED).find(m => m.srv === x.srv && m.k === 'F' && !m.no && m.d > F[0].d && m.d <= x.d); if (base) return ko(`${CRL.medT(x.id)} part de la complète du ${dShort(base.d)}. Celle du lecteur est plus ancienne : elle ne s’applique pas.`, x.id); day = DT.n(x.d); }
    last = x.d; if (x.inf) inf = true;
  }
  if (inf) return ko('La base s’ouvre. Le programme de l’intrus aussi : il était déjà là ce soir-là.', S.find(x => x.inf).id);
  if (last !== Q.want) return ko(`La base s’ouvre, dans l’état du ${dShort(last)}. Ce n’est pas l’état demandé.`);
  if (min > Q.max) return ko(`Tout est relu, en ${HM(min)}. La limite était de ${HM(Q.max)} : une copie du lecteur ne servait à rien.`);
  return { ok: true, txt: `Base relue, état du ${dShort(last)}, en ${HM(min)}.`, min };
};
CRL.bkOk = (L, q) => L.bk[q].run === CRL.bkSig(L, q) && CRL.bkRes(L, q).ok;

// ===================================================================== enquête sur les copies
CRL.INQ = {
  t: 'Vendredi soir, trois semaines d’inscriptions ont disparu',
  steps: [['La dernière restauration que quelqu’un a vraiment relue', ['D:JOB:1']], ['Le jour où la protection des copies change', ['D:JOB:2', 'D:CLE:2']], ['La panne', ['D:SOF:1']], ['La première copie refusée', ['D:JOB:4']], ['Le moment où quelqu’un voit que des données manquent', ['D:SOF:4']]],
  hyp: {
    H1: { t: 'Sofiane a choisi la mauvaise copie, par étourderie.', v: 'no', pf: ['D:JOB:4', 'D:SOF:2'] },
    H2: { t: 'La panne de la baie a abîmé les copies de Saint-Denis.', v: 'no', pf: ['D:JOB:4', 'D:JOB:3', 'D:CLE:2'] },
    H3: { t: 'Les copies récentes sont bonnes : il leur manquait la bonne clé.', v: 'ok', pf: ['D:CLE:2', 'D:CLE:3', 'D:JOB:4', 'D:JOB:2'] },
  },
  fail: {
    X1: { t: 'La clé des copies n’était utilisable nulle part ailleurs que sur le serveur protégé.', m: 'seq', pf: ['D:CLE:2', 'D:CLE:3'] },
    X2: { t: 'Trois semaines de rapports verts, sans aucune copie relue.', m: 'rel', pf: ['D:RAP:1', 'D:RAP:2', 'D:JOB:2'] },
    X3: { t: 'Personne ne lit les rapports.', m: 'pro', pf: ['D:RAP:3'] },
  },
};
CRL.HV = { ok: 'Établie par les traces', no: 'Écartée par les traces', nsp: 'Impossible à trancher' };
CRL.FIXI = { seq: 'Clé et mode d’emploi hors du serveur, à deux endroits connus', rel: 'Restaurer une copie chaque mois, et la faire relire par son métier', pro: 'Nommer une personne qui signe le rapport chaque lundi', fre: 'Doubler le nombre de copies par nuit', san: 'Un rappel à l’ordre dans le dossier de Sofiane', cle: 'Supprimer le chiffrement des copies', dis: 'Acheter des disques plus grands pour la baie' };

// ===================================================================== 4. plan de reprise : une frise, des personnes, des attentes
CRL.TSK = {
  dec: { t: 'Décider et déclarer', min: 30, pre: [], can: ['kh', 'cd'] },
  acc: { t: 'Ouvrir la cage, vérifier le courant', min: 30, pre: ['dec'], can: ['od', 'ql', 'sb'] },
  cle: { t: 'Sortir les clés du coffre', min: 30, pre: ['dec'], can: ['mc', 'lm'] },
  net: { t: 'Rétablir le réseau et le pare-feu', min: 45, pre: ['acc'], can: ['ql', 'sb', 'od'] },
  ann: { t: 'Remettre l’annuaire et les comptes', min: 60, pre: ['net'], can: ['ql', 'sb'] },
  sau: { t: 'Raccorder le dépôt des copies', min: 30, pre: ['net', 'cle'], can: ['sb', 'ql', 'od'] },
  cen: { t: 'Restaurer les fiches du centre', min: 45, pre: ['ann', 'sau'], can: ['ql', 'sb', 'lm'] },
  vce: { t: 'Valider les fiches du centre', min: 15, pre: ['cen'], can: ['eg', 'il'] },
  stg: { t: 'Restaurer les stages', min: 120, pre: ['ann', 'sau'], can: ['ql', 'sb', 'lm'] },
  abo: { t: 'Restaurer les abonnements', min: 180, pre: ['ann', 'sau'], can: ['ql', 'sb', 'lm'] },
  vel: { t: 'Restaurer la vente en ligne', min: 240, pre: ['ann', 'sau'], can: ['ql', 'sb'] },
};
CRL.TLIM = { vce: 240, stg: 720, abo: 1440, vel: 2880 };
const TMAX = 600;
CRL.CREW = ['kh', 'cd', 'od', 'ql', 'sb', 'lm', 'mc', 'eg', 'il', 'mb'];
CRL.plSig = L => JSON.stringify([L.pl.o, CRL.CREW.length, L.pl.o.map(k => [L.pl.who[k].a, L.pl.who[k].b])]);
/* Chacun prend ses tâches dans l'ordre de la liste, dès que ce qu'elles attendent est fini. abs = personne injoignable. */
CRL.schedule = (L, abs) => {
  const free = {}, end = {}, rows = [], load = {}; let ko = '';
  for (const k of L.pl.o) {
    const T = CRL.TSK[k], w = L.pl.who[k], p = abs && w.a === abs ? w.b : w.a;
    if (!w.a) { ko = `« ${T.t} » n’a pas de titulaire.`; break; } if (!p || p === abs) { ko = `${CRL.who(abs)} ne répond pas, et « ${T.t} » n’a personne d’autre.`; break; }
    if (!T.can.includes(p)) { ko = `${CRL.who(p)} ne sait pas faire « ${T.t} ». La reprise s’arrête là.`; break; }
    const miss = T.pre.find(x => end[x] == null); if (miss) { ko = `« ${T.t} » attend « ${CRL.TSK[miss].t} », placé plus bas dans la liste. Personne ne commence.`; break; }
    const s = Math.max(free[p] || 0, ...T.pre.map(x => end[x])), e = s + T.min; rows.push({ k, p, s, e, rep: p !== w.a }); free[p] = end[k] = e; load[p] = (load[p] || 0) + T.min;
  }
  const over = Object.keys(load).find(p => load[p] > TMAX), late = Object.keys(CRL.TLIM).filter(k => end[k] == null || end[k] > CRL.TLIM[k]);
  return { rows, end, load, ko, over, late, tot: Math.max(0, ...Object.values(end)), ok: !ko && !over && !late.length };
};
CRL.SEUIL = { tot: 'Dès la première alarme, sans attendre d’en savoir plus', est: 'Réparation estimée à plus de trois heures, ou impossible à estimer', con: 'Après huit heures d’arrêt constatées par les métiers', una: 'Quand toute la cellule est réunie et unanime' };
CRL.COP = { par: ['Partage du siège', 1], mel: ['Pièce jointe dans la messagerie', 1], sac: ['Papier, dans le sac d’astreinte', 0], cof: ['Papier, au coffre du stade', 0], cag: ['Classeur, dans la cage de Saint-Denis', 0], int: ['Intranet, servi par S1', 1] };

// ===================================================================== 5. audit : une exigence, une vérification, un constat
CRL.AUD = {
  A1: { t: 'Les limites sont relues chaque année', pf: ['A1b'], g: 'min', act: 'rlb', who: ['en'], ck: {
    A1a: { t: 'Lire la page de garde', kind: 'Lecture', min: 10, r: 'Page de garde : « Analyse d’impact 2027, toutes activités ».' }, A1b: { t: 'Comparer les quatre signatures', kind: 'Contrôle', min: 25, r: 'Stages, vente en ligne et centre : signées en janvier 2027. Abonnements : chiffres de janvier 2027, case « signature » vide.' }, A1c: { t: 'Demander à Elsa si elle est d’accord', kind: 'Entretien', min: 15, r: 'Elsa : « On m’a interrogée, oui. J’imagine que c’est bon. »' } } },
  A2: { t: 'Les personnes appelées la nuit répondent', pf: ['A2b'], g: 'maj', act: 'ann', who: ['ql', 'sb', 'lm', 'kh'], ck: {
    A2a: { t: 'Lire l’annuaire d’astreinte', kind: 'Lecture', min: 10, r: 'Neuf noms, neuf numéros, mis à jour « au fil de l’eau ».' }, A2b: { t: 'Appeler les neuf numéros à 21 h', kind: 'Essai', min: 40, r: 'Sept réponses en moins de trente minutes. Un numéro n’est plus attribué, un autre sonne chez un ancien salarié.' }, A2c: { t: 'Demander à Quentin', kind: 'Entretien', min: 10, r: 'Quentin : « Moi, je réponds toujours. »' } } },
  A3: { t: 'Le site de secours tient la charge prévue', ok: true, pf: ['A3b'], ck: {
    A3a: { t: 'Relire le contrat de la cage', kind: 'Lecture', min: 15, r: 'Contrat : 3 kW engagés par baie, deux arrivées électriques.' }, A3b: { t: 'Lire la mesure de l’essai d’avril, tout allumé', kind: 'Mesure', min: 30, r: 'Essai du 27 avril, toutes les machines du plan en marche : 2,6 kW mesurés pour 3 kW engagés. Réponses normales.' }, A3c: { t: 'Interroger Ondalis', kind: 'Entretien', min: 15, r: 'Ondalis : « Aucun client ne s’est jamais plaint. »' } } },
  A4: { t: 'L’accord avec l’arène est vivant', pf: ['A4b'], g: 'min', act: 'ret', who: ['kh'], ck: {
    A4a: { t: 'Lire l’accord signé', kind: 'Lecture', min: 10, r: 'Accord signé en février 2027. Usage : dépannage d’une journée pour l’atelier, sans valeur de secours.' }, A4b: { t: 'Appeler Philibert Quillan', kind: 'Vérification', min: 25, r: 'L’arène a changé ses machines en mars : les nôtres n’y démarrent plus. Aucune étape du plan ne s’en sert ; seule l’annexe des contacts le cite encore.' }, A4c: { t: 'Demander à Agathe', kind: 'Entretien', min: 10, r: 'Agathe : « On ne s’en est jamais servis. »' } } },
  A5: { t: 'Les copies sont prouvées', ok: true, pf: ['A5b'], ck: {
    A5a: { t: 'Lire les rapports du mois', kind: 'Lecture', min: 10, r: 'Quatre rapports, 100 % de réussite.' }, A5b: { t: 'Tirer deux copies au sort et les faire relire', kind: 'Essai', min: 45, r: 'Deux copies tirées au sort, restaurées puis relues par Loïc et Sonia. Conformes. Même essai signé en mars et en avril.' }, A5c: { t: 'Compter les copies du mois', kind: 'Contrôle', min: 15, r: 'Trente copies attendues, trente présentes.' } } },
  A6: { t: 'Les leçons sont closes pour de bon', pf: ['A6b'], g: 'maj', act: 'reo', who: ['mc', 'lm', 'kh', 'ql', 'sb'], ck: {
    A6a: { t: 'Lire le tableau de suivi', kind: 'Lecture', min: 10, r: 'Six leçons, six fois « clos ».' }, A6b: { t: 'Constater trois corrections sur place', kind: 'Contrôle', min: 35, r: 'Deux corrections vues. La troisième, « clé des copies présente dans la cage », est close depuis mars. L’enveloppe n’y est pas.' }, A6c: { t: 'Demander à Karim', kind: 'Entretien', min: 10, r: 'Karim : « Si c’est écrit clos, c’est clos. »' } } },
  A7: { t: 'Tablée Douce a essayé son propre plan', pf: ['A7b'], g: 'cri', act: 'plb', who: ['lo'], ck: {
    A7a: { t: 'Lire la clause du contrat', kind: 'Lecture', min: 10, r: 'Clause 9 : « Le prestataire dispose d’un plan de continuité. »' }, A7b: { t: 'Demander le dernier compte rendu d’essai', kind: 'Vérification', min: 25, r: 'Aucun essai. Une seule cuisine, aucun remplaçant. Sans repas adaptés, les enfants allergiques ne peuvent pas être accueillis dès le premier midi.' }, A7c: { t: 'Consulter les avis des clients', kind: 'Lecture', min: 15, r: 'Note moyenne : 4,6 sur 5. Repas « délicieux ».' } } },
  B1: { t: 'Les leçons du 17 juin sont closes', pf: ['B1b'], g: 'maj', act: 'reo', who: ['kh', 'sb', 'ql', 'mc'], ck: {
    B1a: { t: 'Lire le tableau de suivi', kind: 'Lecture', min: 10, r: 'Trois leçons, trois fois « clos ».' }, B1b: { t: 'Constater les trois corrections', kind: 'Contrôle', min: 30, r: 'Le détecteur d’eau est posé et sonne. La seconde équipe est nommée. La copie du site de secours n’a jamais été programmée.' }, B1c: { t: 'Demander à Sofiane', kind: 'Entretien', min: 10, r: 'Sofiane : « La sauvegarde du secours ? Je croyais que Quentin l’avait faite. »' } } },
  B2: { t: 'Le site de secours tient la charge du tournoi', ok: true, pf: ['B2b'], ck: {
    B2a: { t: 'Relire le contrat de la cage', kind: 'Lecture', min: 15, r: 'Contrat : 3 kW engagés par baie.' }, B2b: { t: 'Mesurer avec les fiches du tournoi en marche', kind: 'Mesure', min: 30, r: 'Mesuré ce matin, tournoi compris : 2,8 kW pour 3 kW engagés. Réponses normales.' }, B2c: { t: 'Interroger Ondalis', kind: 'Entretien', min: 10, r: 'Ondalis : « Ça passera. »' } } },
};
CRL.CHK = {}; Object.keys(CRL.AUD).forEach(a => Object.keys(CRL.AUD[a].ck).forEach(k => { CRL.CHK[k] = Object.assign({ a }, CRL.AUD[a].ck[k]); }));
CRL.GRV = { cri: 'Critique', maj: 'Majeur', min: 'Mineur' };
CRL.FIXA = { rlb: 'Faire relire et signer la limite par la responsable de l’activité', ann: 'Corriger l’annuaire et rappeler tous les numéros chaque trimestre', ret: 'Retirer l’accord du plan, et le dire aux métiers', reo: 'Rouvrir la leçon, la corriger, puis la constater sur place', plb: 'Trouver un second fournisseur et exiger un essai annuel', kw: 'Commander plus de puissance chez l’hébergeur', san: 'Convoquer la personne en faute', att: 'Attendre l’audit de l’an prochain' };
CRL.audTime = L => L.aud.runs.reduce((s, k) => s + CRL.CHK[k].min, 0);
CRL.audOk = (L, a) => { const A = CRL.AUD[a], c = L.aud.c[a]; return c.v === (A.ok ? 'ok' : 'ko') && CRL.has(L, 'aud|' + a, A.pf.map(k => 'R:' + k)); };
CRL.fixOk = (L, a) => { const A = CRL.AUD[a], c = L.aud.c[a]; return A.ok ? !c.g && !c.act && !c.who : c.g === A.g && c.act === A.act && A.who.includes(c.who); };

// ===================================================================== 6. exercices : ce qu'une forme d'essai prouve, ce qu'elle risque
CRL.FORM = {
  lec: { t: 'Lecture du plan', en: 'read-through', h: 2, r: 'Aucun', w: 'Chacun relit sa page et signale ce qui est faux.' },
  tab: { t: 'Exercice sur table', en: 'tabletop', h: 6, r: 'Aucun', w: 'La cellule raconte ce qu’elle ferait, autour d’une table.' },
  wal: { t: 'Répétition pas à pas', en: 'walkthrough', h: 8, r: 'Très faible', w: 'Chacun refait son chemin et ses gestes, sur place, sans rien démarrer.' },
  sim: { t: 'Simulation', en: 'simulation', h: 16, r: 'Faible', w: 'On joue le sinistre en temps réel : appels, messages, faux journaliste. La production ne bouge pas.' },
  par: { t: 'Essai en parallèle', en: 'parallel test', h: 24, r: 'Modéré', w: 'Le secours tourne pour de vrai, à côté de la production, qui continue.' },
  ful: { t: 'Coupure réelle', en: 'full interruption', h: 40, r: 'Élevé', w: 'On arrête la production. Le secours porte tout.' },
};
CRL.WIN = {
  W1: { t: 'Mardi 18 mai, 9 h', n: 1 }, W2: { t: 'Mardi 25 mai, 20 h', n: 2 }, W3: { t: 'Samedi 29 mai, 15 h', n: 3, no: 'Match à domicile : la moitié des participants est au stade.' }, W4: { t: 'Jeudi 3 juin, 10 h', n: 4, no: 'Renouvellement des abonnements : l’essai a ralenti les ventes, Elsa l’a fait arrêter.' }, W5: { t: 'Dimanche 13 juin, 6 h', n: 5 }, W6: { t: 'Mardi 6 juillet, 9 h', n: 6, no: 'L’assureur attendait le compte rendu avant le 30 juin.' },
  X1: { t: 'Lundi 28 juin, 14 h', n: 1 }, X2: { t: 'Mercredi 30 juin, 20 h', n: 2 }, X3: { t: 'Samedi 3 juillet, 10 h', n: 3, no: 'Les outils sont gelés depuis la veille : on ne peut plus rien corriger.' }, X4: { t: 'Mercredi 7 juillet, 9 h', n: 4, no: 'Le tournoi a commencé, et la ligue voulait la preuve avant.' },
};
/* ok : formes qui prouvent la réponse ; the others : ce qu'elles laissent sans réponse. */
CRL.GOAL = {
  E1: { t: 'Léa et ses deux remplaçants connaissent-ils leur page du plan ?', ok: ['lec', 'tab', 'wal'], no: 'Les trois découvrent leur page pendant l’essai. On n’apprend pas à lire un jour de coupure.', info: [] },
  E2: { t: 'La cellule décide-t-elle en trente minutes, sans Karim ?', ok: ['tab', 'sim'], no: 'Personne n’a eu de décision à prendre : la question reste entière.', info: [] },
  E3: { t: 'Les équipes trouvent-elles la cage, les clés et leur poste, dans l’ordre ?', ok: ['wal', 'sim'], no: 'Personne n’est allé à Saint-Denis. La clé pourrait manquer, on ne le sait pas.', info: ['ond'] },
  E4: { t: 'La vente en ligne traite-t-elle de vraies commandes au secours, pendant que S1 continue ?', ok: ['par'], no: 'Aucune commande n’a été traitée au secours, ou S1 a dû s’arrêter.', info: ['pro', 'ond'], lot: 'VEL' },
  E5: { t: 'La vente en ligne tient-elle quand S1 ne répond plus du tout ?', ok: ['ful'], no: 'S1 répondait encore. Une dépendance cachée vers S1 ne se serait pas vue.', info: ['pro', 'ond', 'cli'], lot: 'VEL' },
  T1: { t: 'Les bénévoles savent-ils passer au papier, à leur table de pointage ?', ok: ['wal', 'sim'], no: 'Les bénévoles n’ont pas touché une feuille.', info: ['pro'] },
  T2: { t: 'Les fiches du poste de secours tournent-elles à Saint-Denis, sans rien arrêter ?', ok: ['par'], no: 'Rien n’a tourné à Saint-Denis, ou le poste de secours s’est retrouvé sans fiches.', info: ['pro', 'ond'], lot: 'SEC' },
};
CRL.INFO = { pro: 'Le responsable de l’activité', ond: 'Ondalis, l’hébergeur', cli: 'Les clients', sur: 'La sûreté du stade' };
CRL.STOP = { ecr: 'Trente minutes d’écart avec le plan : l’équipe revient en arrière, sans demander', bou: 'Aucun : on va au bout, sinon l’essai ne prouve rien', ger: 'On arrête quand Gérard Blanc le demande', fin: 'On décidera sur le moment, selon la gravité' };
CRL.exCost = L => CRL.sc(L).goals.reduce((s, g) => s + ((CRL.FORM[L.ex.r[g].f] || {}).h || 0), 0);
CRL.exSig = L => JSON.stringify(CRL.sc(L).goals.map(g => [g, L.ex.r[g].f, L.ex.r[g].w, L.ex.r[g].stop, L.ex.r[g].info.slice().sort()]));
CRL.exRes = (L, g, seen = []) => {
  const X = CRL.GOAL[g], x = L.ex.r[g], W = CRL.WIN[x.w], F = CRL.FORM[x.f]; if (!F || !W) return { ok: false, txt: 'Essai sans forme ou sans date : il n’a pas eu lieu.' };
  if (W.no) return { ok: false, txt: W.no };
  const machine = ['par', 'ful'].includes(x.f), info = X.info.concat(x.f === 'ful' ? ['cli', 'pro', 'ond'] : [], x.f === 'par' ? ['pro', 'ond'] : [], x.f === 'sim' ? ['sur'] : []);
  if (machine && x.stop !== 'ecr') return { ok: false, txt: x.stop ? 'L’essai a dérapé. Personne n’avait le droit d’arrêter à temps : deux heures d’arrêt.' : 'Aucun critère d’arrêt n’est écrit. Marion refuse que l’on commence.' };
  if (x.f === 'ful') { const pre = CRL.sc(L).goals.find(o => o !== g && !seen.includes(o) && CRL.GOAL[o].lot === X.lot && L.ex.r[o].f === 'par' && L.ex.r[o].w && CRL.WIN[L.ex.r[o].w].n < W.n && CRL.exRes(L, o, seen.concat(g)).ok); if (!pre) return { ok: false, txt: 'La licence du secours était refusée. S1 était coupée. Neuf heures d’arrêt, un dimanche, pour de vrai.' }; if (W.n !== 5) return { ok: false, txt: 'Coupure en pleine activité : deux cents commandes perdues. Il existait un moment bien plus calme.' }; }
  const miss = info.find(i => !x.info.includes(i)); if (miss) return { ok: false, txt: { pro: 'Le responsable de l’activité a découvert l’essai en cours. Il l’a fait arrêter.', ond: 'Ondalis n’était pas prévenu : badge refusé à la porte de la cage.', cli: 'Des clients ont trouvé une page d’erreur, sans un mot d’explication.', sur: 'Un agent a cru à un vrai sinistre et a appelé les pompiers.' }[miss] };
  if (CRL.sc(L).goals.some(o => o !== g && !seen.includes(o) && L.ex.r[o].w === x.w && ['wal', 'sim', 'par', 'ful'].includes(L.ex.r[o].f) && ['wal', 'sim', 'par', 'ful'].includes(x.f))) return { ok: false, txt: 'Deux essais se disputaient les mêmes personnes, à la même heure. Aucun n’a fini.' };
  if (!X.ok.includes(x.f)) return { ok: false, txt: X.no }; return { ok: true, txt: 'Essai mené au bout. La question a une réponse, écrite et datée.' };
};
CRL.exFresh = L => !!L.ex.run && L.ex.run === CRL.exSig(L);
CRL.LES = {
  L1: { t: 'Deux numéros ne répondaient plus', act: 'rap', who: ['lm', 'ql', 'sb', 'kh'], pf: ['D:RET:1'] }, L2: { t: 'La clé des copies n’était pas à la cage', act: 'cle', who: ['mc', 'ql', 'sb'], pf: ['D:RET:2'] }, L3: { t: 'Émilie a validé à l’œil', act: 'lis', who: ['eg', 'il'], pf: ['D:RET:3'] },
};
CRL.LACT = { rap: 'Rappeler les neuf numéros le 1er de chaque mois, et noter qui répond', cle: 'Déposer une clé scellée dans la cage, puis photographier l’enveloppe en place', lis: 'Écrire dix points à vérifier, et faire l’essai avec', sen: 'Sensibiliser toutes les équipes à l’importance du plan', rep: 'Recommencer le même essai l’an prochain', ren: 'Améliorer la communication entre le siège et la cage' };

// ===================================================================== 7. cellule de crise : chaque geste prend du temps, l'eau n'attend pas
CRL.CRI = {
  t0: 400,
  ac: {
    alt: { t: 'Alerter l’équipe et ouvrir le journal de crise', min: 3 }, sec: { t: 'Interdire l’entrée de S1, faire couper le courant par la sûreté', min: 7 }, eva: { t: 'Évaluer depuis la porte : étendue, cause, durée de réparation', min: 20, pre: ['alt'] },
    dec: { t: 'Présenter l’évaluation à Karim, qui déclare le sinistre', min: 10, pre: ['eva'] }, ond: { t: 'Faire ouvrir la cage et lancer le plan de reprise', min: 15, pre: ['dec'] }, pro: { t: 'Dire aux responsables d’activité de passer au papier', min: 10, pre: ['alt'] },
    par: { t: 'Écrire aux familles : le fait, l’effet, l’heure du prochain point', min: 10, pre: ['dec'] }, nor: { t: 'Demander à Nora d’évaluer l’indisponibilité des fiches', min: 10, pre: ['eva'] }, rel: { t: 'Désigner la seconde équipe et renvoyer la moitié des gens dormir', min: 10, pre: ['dec'] },
    ass: { t: 'Photographier les dégâts et prévenir l’assureur', min: 10, pre: ['sec', 'eva'] }, val: { t: 'Faire valider les fiches du centre par Isaure Lussac', min: 15, pre: ['ond'], after: ['ond', 180] }, cou: { t: 'Lancer la sauvegarde du site de secours', min: 10, pre: ['val'] },
    ent: { t: 'Entrer débrancher les serveurs avant que l’eau ne monte', min: 6, bad: 'Tu as de l’eau aux chevilles et 230 volts autour. Mehdi te tire en arrière par la veste.' }, ral: { t: 'Rallumer une baie, pour voir ce qui tient encore', min: 5, bad: 'La baie redémarre, grésille, et s’éteint pour de bon.' },
    bas: { t: 'Lancer la bascule tout de suite, la décision suivra', min: 15, bad: 'Deux équipes croient que S1 est la production, une troisième croit que c’est Saint-Denis. Deux bases avancent chacune de leur côté.' }, pre: { t: 'Dire à la presse que tout sera réparé à midi', min: 5, bad: 'À midi, rien n’est réparé. Le démenti fait plus de bruit que l’eau.' },
    her: { t: 'Garder toute l’équipe sur le pont jusqu’au bout', min: 2, bad: 'À minuit, Sofiane restaure la mauvaise base. Il est debout depuis dix-huit heures.' }, eff: { t: 'Jeter les disques mouillés pour faire de la place', min: 15, bad: 'L’assureur demande à les voir. Deux auraient pu être relus.' },
  },
  ev: [[0, 'Inès, qui ouvre l’accueil : « Il y a de l’eau sous la porte de S1. »'], [12, 'Le courant est encore là, et l’eau touche les prises du bas.', 'sec', 'Le courant est coupé, S1 est dans le noir. Personne n’est à l’intérieur.'], [45, 'Émilie : « Les fiches imprimées hier soir tiendront jusqu’en début d’après-midi. Après, je n’ai plus rien. »'], [75, 'Un journaliste local demande une heure de retour.', 'par', 'Un journaliste reprend ton message aux familles, mot pour mot.'], [180, 'Le plombier de la ville : « Quatre jours, au mieux. »'], [300, 'Isaure attend ses fiches. L’heure tourne.', 'val', 'Isaure referme son classeur papier. Les fiches sont à l’écran.']],
  sl: { sec: ['Pourquoi personne n’entre, même une minute ?', ['D:PLR:1']], dec: ['Quelle règle permet de déclarer ?', ['D:PLR:2']], nor: ['Personne n’a rien volé. Pourquoi appeler Nora ?', ['D:VIO:1', 'D:VIO:2']], rel: ['Pourquoi renvoyer des gens dormir en pleine crise ?', ['D:PLR:4', 'D:LIM:3']] },
};
CRL.criAt = (L, a) => { const x = L.cri.log.find(e => e.a === a); return x ? x.t : Infinity; };
CRL.criSeen = L => CRL.CRI.ev.filter(e => e[0] <= L.cri.t).map(e => [e[0], e[2] && CRL.criAt(L, e[2]) > e[0] ? e[1] : e[2] ? e[3] : e[1]]);
CRL.criBad = L => L.cri.log.filter(e => CRL.CRI.ac[e.a].bad);

// ===================================================================== le retour à S1 : conditions, puis ordre
CRL.BACK = {
  sec: { t: 'Un électricien a contrôlé S1, sèche et alimentée', need: 1, no: 'Un disjoncteur encore humide saute à la première heure.' }, inv: { t: 'Les données sont recopiées de Saint-Denis vers S1', need: 1, no: 'S1 redémarre dans l’état du 17 juin. Une semaine de travail a disparu.' },
  dbl: { t: 'Chaque activité tourne un jour aux deux endroits, comparés', need: 1, no: 'Une différence de 212 fiches passe inaperçue. Elle sera découverte en août.' }, gar: { t: 'Saint-Denis reste prêt jusqu’à la dernière activité stable', need: 1, no: 'Un commutateur lâche. Plus personne ne peut repartir de Saint-Denis : la cage est éteinte.' },
  inc: { t: 'Les données de S1 sont recopiées vers Saint-Denis', bad: 'La vieille base de S1 écrase une semaine de données vivantes.' }, wee: { t: 'Tout revient en une seule nuit, pour en finir', bad: 'Le commutateur fragile de S1 lâche avec toutes les activités dessus.' }, eco: { t: 'La cage est rendue dès le premier soir, pour économiser', bad: 'Un commutateur lâche. Il n’y a plus d’endroit où repartir.' },
};
CRL.BLOT = { CEN: { t: 'Centre de formation', rk: 4 }, STG: { t: 'Stages de vacances', rk: 3 }, ABO: { t: 'Abonnements, période terminée', rk: 1 }, ATE: { t: 'Atelier', rk: 1 } };
CRL.retSig = L => JSON.stringify([L.ret.o, L.ret.c.slice().sort()]);
CRL.retRes = L => {
  const out = [], c = L.ret.c, has = k => c.includes(k); Object.keys(CRL.BACK).forEach(k => { const B = CRL.BACK[k]; if (B.need && !has(k)) out.push(B.no); if (B.bad && has(k)) out.push(B.bad); });
  const f = L.ret.o[0], l = L.ret.o[L.ret.o.length - 1]; if (CRL.BLOT[f].rk > 1) out.push(`Un commutateur fragilisé par l’eau lâche au bout de deux heures. ${f === 'CEN' ? 'Les fiches médicales étaient' : 'Les stages étaient'} dessus.`);
  if (l !== 'CEN') out.push('Le centre de formation est revenu avant que la salle ait fait ses preuves. Le défaut suivant l’a touché.');
  return { ok: !out.length, out, good: 'Le commutateur fragile a lâché au bout de deux heures, avec l’activité la moins pressée dessus. On l’a changé. Les fiches médicales sont revenues les dernières, dans une salle éprouvée.' };
};
CRL.retFresh = L => !!L.ret.run && L.ret.run === CRL.retSig(L);

// ===================================================================== 8. page pour la direction
CRL.REP = {
  dec: { con: 'Ouvrir le tournoi, si la sauvegarde du secours est constatée avant le 2 juillet', oui: 'Ouvrir le tournoi : le dispositif de secours est complet et essayé', non: 'Annuler le tournoi : une leçon du 17 juin n’a pas été appliquée', rep: 'Ouvrir le tournoi, et reporter les corrections à la rentrée' },
  st: { lim: ['Le poste de secours doit retrouver ses fiches le jour même', ['D:MEI:2']], arn: ['L’Arène Vauclair ne peut pas nous secourir cette semaine-là', ['D:TRN:1']], lec: ['Une leçon du 17 juin est close sans avoir été appliquée', ['R:B1b']], cha: ['La cage de Saint-Denis supporte la charge du tournoi', ['R:B2b']], zer: ['Le risque d’un arrêt pendant le tournoi est supprimé', []], ass: ['L’assurance garantit la reprise des outils', []], cou: ['Une coupure réelle pendant le tournoi achèvera de prouver le plan', []], tou: ['Les trois leçons du 17 juin sont closes', []] },
};

// ===================================================================== bacs à sable : courbe, résilience, formes d'essai, mesures
CRL.curRes = L => { const c = L.cur, end = c.dec + c.rto + c.wrt; return { end, left: c.mtd - end, ok: end <= c.mtd }; };
CRL.CURK = { mtd: ['Limite du métier', 'MTD', 4, 72], dec: ['Constater et décider', '', 0, 12], rto: ['Remettre l’outil en route', 'RTO', 1, 72], wrt: ['Remettre le travail à jour', 'WRT', 0, 24] };
CRL.RSQ = { raid: { t: 'Disques en miroir', en: 'RAID 1', w: 'Chaque écriture va sur deux disques.' }, alim: { t: 'Deux alimentations', en: 'redundant power supply', w: 'Deux blocs, deux circuits.' }, clus: { t: 'Deux serveurs en grappe', en: 'failover cluster', w: 'Le second reprend le service du premier.' }, lien: { t: 'Second lien réseau', en: 'redundant link', w: 'Un autre opérateur, un autre tracé.' }, qos: { t: 'Priorité des flux', en: 'quality of service', w: 'La voix et la caisse passent avant le reste.' }, cop: { t: 'Copie de la nuit, hors du site', en: 'offsite backup', w: 'L’état de la veille, ailleurs.' }, sit: { t: 'Second site de traitement', en: 'multiple processing sites', w: 'Le service tourne en deux lieux à la fois.' } };
CRL.RSV = {
  dsk: { t: 'Un disque lâche', by: ['raid', 'clus', 'sit'], y: 'Personne ne s’en aperçoit. Il faut le remplacer avant le suivant.', n: 'Le serveur s’arrête avec son disque.' }, psu: { t: 'Un bloc d’alimentation brûle', by: ['alim', 'clus', 'sit'], y: 'Le service continue.', n: 'Tout s’éteint pour une pièce à 90 euros.' }, srv: { t: 'La carte mère meurt', by: ['clus', 'sit'], y: 'L’autre serveur prend la suite.', n: 'Les disques vont bien. Ils n’ont plus de serveur.' },
  lnk: { t: 'Une pelleteuse coupe la fibre', by: ['lien'], y: 'Le trafic passe par l’autre rue.', n: 'Le site est debout, et seul au monde.' }, sat: { t: 'Jour de match, le réseau sature', by: ['qos'], y: 'Les vidéos ralentissent. Les appels restent clairs.', n: 'Les vidéos des supporters noient les appels du poste de secours.' },
  del: { t: 'Une table est effacée par erreur', by: ['cop'], y: 'On relit la copie de la nuit.', n: 'L’erreur a été recopiée partout, en une seconde.' }, feu: { t: 'La salle brûle', by: ['cop', 'sit'], y: 'Il reste quelque chose ailleurs.', n: 'Tout était dans la même pièce.' },
};
CRL.resRes = L => Object.keys(CRL.RSV).map(k => { const E = CRL.RSV[k], b = E.by.filter(x => L.res.on.includes(x)); return { k, ok: !!b.length, by: b, txt: b.length ? E.y : E.n }; });
CRL.FLW = { nom: ['Un nom du plan est celui d’un salarié parti', ['lec', 'tab', 'wal', 'sim', 'par', 'ful']], dec: ['Deux personnes croient décider, chacune de son côté', ['tab', 'sim']], cle: ['La clé de la cage est restée au siège', ['wal', 'sim', 'par', 'ful']], tel: ['À 21 h, l’astreinte ne répond pas', ['sim', 'ful']], lic: ['Une licence refuse de démarrer au secours', ['par', 'ful']], dep: ['Le secours interroge encore un serveur de S1', ['ful']] };
CRL.MES = { days: 90, rows: [['12 mars', 'Disque de srv-stages', 4], ['2 avril', 'Mise à jour ratée', 2], ['20 mai', 'Alimentation de la baie', 6]] };
CRL.MES.sum = CRL.MES.rows.reduce((s, r) => s + r[2], 0); CRL.MES.mttr = CRL.MES.sum / 3; CRL.MES.mtbf = (CRL.MES.days * 24 - CRL.MES.sum) / 3;
CRL.mesOk = (L, k) => { const v = parseFloat(String(L.mes[k]).replace(/[\s  ]/g, '').replace(',', '.')); return Math.abs(v - CRL.MES[k]) < .51; };

// ===================================================================== bacs à sable : quel plan, chaîne d'appel, charge à deux sites, rythme des copies
CRL.PLN = { bcp: ['Plan de continuité', 'business continuity plan', 'L’activité tient, même autrement.'], drp: ['Plan de reprise après sinistre', 'disaster recovery plan', 'Le lieu est perdu : on repart ailleurs.'], isc: ['Plan de secours d’un système', 'information system contingency plan', 'Un seul système est arrêté : on le remet en route, là où il est ou ailleurs.'], oep: ['Plan d’urgence des occupants', 'occupant emergency plan', 'Les gens sortent, ou se mettent à l’abri.'], cir: ['Plan de réponse à un incident', 'cyber incident response plan', 'Quelqu’un attaque : on contient, on enquête.'], com: ['Plan de communication de crise', 'crisis communications plan', 'Une seule voix, des faits, un horaire.'] };
/* need : plans à ouvrir ; may : plans acceptables en plus. */
CRL.SIT = {
  feu: { t: 'La salle S1 brûle. Deux personnes y travaillent.', need: ['oep', 'drp', 'bcp', 'com'], may: ['isc'], w: 'Les gens d’abord, puis le lieu de secours, les métiers sur papier, et une voix vers l’extérieur. Le plan de reprise ouvrira à son tour les plans des systèmes.' },
  srv: { t: 'Le serveur des stages ne démarre plus. Tout le reste va bien.', need: ['isc'], may: [], w: 'Un seul système, un seul lieu intact. Ouvrir le grand plan déplacerait tout le monde pour une carte mère.' },
  gri: { t: 'La moitié des équipes a la grippe. Les machines tournent.', need: ['bcp'], may: [], w: 'Rien n’est cassé, il manque des bras. C’est de la continuité, et l’informatique n’y est pour rien.' },
  cpt: { t: 'Un compte d’administration a été volé. Aucun service n’est arrêté.', need: ['cir'], may: [], w: 'On enquête et on contient. Le plan de reprise ne servirait qu’à déplacer l’intrus.' },
  rum: { t: 'Une rumeur annonce la fermeture du stade. Elle est fausse.', need: ['com'], may: [], w: 'Des faits, vite, d’une seule voix. Aucune machine n’est en cause.' },
};
CRL.pxOk = (L, k) => { const S = CRL.SIT[k], x = L.px.s[k] || []; return S.need.every(p => x.includes(p)) && x.every(p => S.need.includes(p) || S.may.includes(p)); };
/* Chaîne d'appel : Quentin ne répond pas, et le numéro de Léa a changé. Un appel, même sans réponse, prend quatre minutes. */
CRL.TREE = { ql: ['sb', 'lm'], mc: ['nb', 'ef'], cd: ['lo', 'eg'] };
CRL.TRO = { alt: 'Sans réponse, celui qui appelle prend la branche à sa charge', num: 'Les numéros sont rappelés chaque mois', ack: 'Chacun confirme, et la liste revient à Karim' };
CRL.treeRes = L => {
  const T = L.tree, at = {}, C = 4; let t = 0;
  if (T.mode === 'seq') ['ql', 'mc', 'cd', 'sb', 'lm', 'nb', 'ef', 'lo', 'eg'].forEach(p => { t += C; if (p === 'ql' || (p === 'lm' && !T.on.includes('num'))) return; at[p] = t; });
  else if (T.mode === 'arb') Object.entries(CRL.TREE).forEach(([h, sub]) => { t += C; if (h === 'ql') return; at[h] = t; sub.forEach((p, i) => { at[p] = t + C * (i + 1); }); });
  if (T.mode === 'arb' && T.on.includes('alt')) CRL.TREE.ql.forEach(p => { t += C; if (p !== 'lm' || T.on.includes('num')) at[p] = t; });
  if (T.mode === 'sms') ['mc', 'cd', 'sb', 'lm', 'nb', 'ef', 'lo', 'eg'].forEach(p => { if (p !== 'lm' || T.on.includes('num')) at[p] = 2; });
  const got = Object.keys(at).length, end = Math.max(0, ...Object.values(at)), sure = T.on.includes('ack'); return { at, got, end, sure, ok: got === 8 && end <= 30 && sure };
};
/* Deux ou trois lieux actifs : la vraie question est la charge qui reste quand l'un d'eux tombe. */
CRL.multi = L => { const m = L.multi, load = m.load * (m.cut ? .7 : 1), left = m.down ? m.n - 1 : m.n, per = load / left; return { per: Math.round(per), left, ok: per <= 100, load: Math.round(load) }; };
CRL.ROT = { F: ['Une complète chaque nuit', d => ({ night: 150, n: 1, back: 150 })], I: ['Complète le dimanche, incrémentielles ensuite', d => ({ night: d ? 15 : 150, n: 1 + d, back: 150 + 15 * d })], D: ['Complète le dimanche, différentielles ensuite', d => ({ night: d ? 20 * d : 150, n: d ? 2 : 1, back: 150 + 20 * d })] };
CRL.rot = (k, d) => CRL.ROT[k][1](d);
/* Une journée de ventes, une panne, des copies à intervalle régulier : ce qui se trouve entre les deux est perdu. */
CRL.SALES = [2, 1, 0, 0, 0, 1, 3, 8, 14, 18, 22, 20, 16, 15, 17, 21, 26, 34, 40, 36, 28, 18, 9, 4];
CRL.lossRes = L => { const { at, every } = L.loss, last = Math.floor((at - 1) / every) * every; let n = 0; for (let h = last; h < at; h++) n += CRL.SALES[h]; return { last, gap: at - last, n }; };
/* Accord réciproque : la place libre chez le voisin, soir par soir, et ce que nous lui apporterions. */
CRL.WEEK = [['Lun.', 30, 0], ['Mar.', 45, 0], ['Mer.', 50, 0], ['Jeu.', 85, 1], ['Ven.', 95, 1], ['Sam.', 100, 1], ['Dim.', 60, 0]];
CRL.accRes = L => { const need = L.acc.need; return CRL.WEEK.map(([d, u, m]) => ({ d, u, m, sum: u + need, ok: !(L.acc.flood) && u + need <= 100 })); };
/* Disques en grappe : ce que chaque niveau supporte avant de perdre les données. */
CRL.RAID = {
  r0: { t: 'RAID 0', n: 4, w: 'Les données sont réparties, sans aucune copie.', cap: 4, dead: f => f.length > 0 }, r1: { t: 'RAID 1', n: 2, w: 'Deux disques identiques.', cap: 1, dead: f => f.length > 1 }, r5: { t: 'RAID 5', n: 4, w: 'Une parité répartie : un disque peut manquer.', cap: 3, dead: f => f.length > 1 },
  r6: { t: 'RAID 6', n: 4, w: 'Deux parités : deux disques peuvent manquer.', cap: 2, dead: f => f.length > 2 }, r10: { t: 'RAID 10', n: 4, w: 'Deux paires en miroir. Il faut garder un disque dans chaque paire.', cap: 2, dead: f => (f.includes(0) && f.includes(1)) || (f.includes(2) && f.includes(3)) },
};
CRL.raidRes = L => { const r = L.raid, R = CRL.RAID[r.k]; return { dead: R.dead(r.f), left: R.n - r.f.length, cap: R.cap, eff: Math.round(R.cap / R.n * 100) }; };
/* Deux jours de crise, six tranches de huit heures : quelqu'un qui répare, quelqu'un qui décide, et des gens qui dorment. */
CRL.SHF = { who: { ql: 1, sb: 1, lm: 1, kh: 0, cd: 0, mc: 0 }, slots: ['Jeu. matin', 'Jeu. soir', 'Jeu. nuit', 'Ven. matin', 'Ven. soir', 'Ven. nuit'] };
CRL.shfRes = L => {
  const S = L.shf, out = [], on = i => Object.keys(CRL.SHF.who).filter(p => (S[p] || []).includes(i));
  CRL.SHF.slots.forEach((t, i) => { const w = on(i); if (!w.some(p => CRL.SHF.who[p])) out.push(`${t} : personne ne sait réparer.`); if (!w.some(p => !CRL.SHF.who[p])) out.push(`${t} : personne ne peut décider.`); });
  Object.keys(CRL.SHF.who).forEach(p => { const l = (S[p] || []).slice().sort((a, b) => a - b); if (l.some((x, i) => i && x - l[i - 1] < 2)) out.push(`${CRL.who(p)} enchaîne seize heures.`); });
  return { ok: !out.length, out };
};
/* Carte des dépendances : on coupe un nœud, on suit la panne. k : a activité, s service interne, t tiers. */
CRL.DEP = {
  STG: { k: 'a', t: 'Stages', on: ['ann', 'TAB'] }, VEL: { k: 'a', t: 'Vente en ligne', on: ['ann', 'ENC'] }, ABO: { k: 'a', t: 'Abonnements', on: ['ann', 'ENC', 'SON'] }, CEN: { k: 'a', t: 'Centre de formation', on: ['ann', 'CAB'] }, BIL: { k: 'a', t: 'Billetterie', on: ['OND', 'ENC'] },
  ann: { k: 's', t: 'Annuaire', on: ['res'] }, res: { k: 's', t: 'Réseau du siège', on: ['TEL'] }, msg: { k: 's', t: 'Messagerie', on: ['ann'] },
  TAB: { k: 't', t: 'Tablée Douce', on: [] }, ENC: { k: 't', t: 'Encaissia', on: [] }, SON: { k: 't', t: 'Sonnette', on: ['TEL'] }, CAB: { k: 't', t: 'Cabinet du Mail', on: [] }, OND: { k: 't', t: 'Ondalis', on: [] }, TEL: { k: 't', t: 'Opérateur Telvia', on: [] },
};
CRL.depHit = cut => { const why = {}; if (!CRL.DEP[cut]) return why; const go = n => Object.keys(CRL.DEP).forEach(m => { if (CRL.DEP[m].on.includes(n) && !why[m] && m !== cut) { why[m] = n; go(m); } }); go(cut); return why; };
/* Le message aux familles : quatre phrases à choisir, une réaction par phrase. */
CRL.MSG = {
  fait: ['Le fait', { eau: ['Ce matin, de l’eau a inondé notre salle informatique.', ''], tort: ['Notre prestataire a sans doute commis une erreur.', 'Le prestataire appelle son avocat. Personne ne connaît encore la cause.'], tech: ['Le nœud SD-2 fonctionne en mode bascule.', 'Une mère demande si le nœud SD-2 est dangereux pour son fils.'] }],
  effet: ['L’effet pour eux', { pap: ['Les inscriptions du jour se font sur papier, à l’accueil.', ''], ras: ['Tout est sous contrôle.', 'Un parent photographie la file d’attente et la publie sous cette phrase.'], per: ['Vos données sont peut-être perdues.', 'Trois cents appels en une heure. Rien ne le laissait penser.'] }],
  geste: ['Ce qu’ils peuvent faire', { ord: ['Apportez demain l’ordonnance de votre enfant.', ''], cal: ['Merci de ne pas appeler.', 'Ils appellent. Personne n’aime cette phrase.'], lie: ['Cliquez ici pour vérifier votre compte.', 'Le message ressemble à un hameçonnage. La moitié des familles le supprime, l’autre appelle.'] }],
  heure: ['La suite', { pt: ['Prochain point à 14 h, sur cette page.', ''], pro: ['Tout sera réparé à midi.', 'À midi, rien n’est réparé. On ne te croira plus à 14 h.'], bie: ['Nous reviendrons vers vous.', '« Quand ? » C’est la seule question que l’on te pose, toute la matinée.'] }],
};
CRL.msgOk = L => Object.entries(CRL.MSG).every(([k, [, o]]) => L.msg.p[k] && !o[L.msg.p[k]][1]);

// ===================================================================== lexique
CRL.LEX = [
  ['business continuity (BC)', 'Continuité d’activité', 'L’activité continue pendant la perturbation, même autrement.'], ['disaster recovery (DR)', 'Reprise après sinistre', 'Les systèmes reviennent, souvent ailleurs.'], ['business impact analysis (BIA)', 'Analyse d’impact', 'Ce qu’un arrêt coûte, et à partir de quand.'],
  ['maximum tolerable downtime (MTD)', 'Durée d’arrêt maximale tolérable', 'La limite du métier. En français, on lit aussi DMIA.'], ['recovery time objective (RTO)', 'Objectif de délai de reprise', 'Le temps pour remettre l’outil en route.'], ['work recovery time (WRT)', 'Temps de remise à jour du travail', 'Vérifier, ressaisir, rattraper. Terme d’usage, absent du programme.'], ['recovery point objective (RPO)', 'Objectif de point de reprise', 'Les données que l’on accepte de perdre, en temps.'],
  ['external dependency', 'Dépendance externe', 'Un tiers dont l’arrêt nous arrête.'], ['single point of failure', 'Point de défaillance unique', 'Un seul élément dont la panne arrête tout.'], ['cold site', 'Site froid', 'Un lieu équipé en énergie et en réseau, sans machines.'], ['warm site', 'Site tiède', 'Une partie du matériel est en place. Il reste du travail.'], ['hot site', 'Site chaud', 'Prêt à prendre la suite en peu de temps.'], ['mirrored site', 'Site miroir', 'Une copie exacte, à jour à chaque instant.'], ['mobile site', 'Site mobile', 'Une salle transportable.'],
  ['reciprocal agreement', 'Accord réciproque', 'Deux organisations s’hébergent en cas de sinistre.'], ['resource capacity agreement', 'Accord de capacité', 'Une place garantie par contrat le jour où l’on en a besoin.'], ['multiple processing sites', 'Traitement sur plusieurs sites', 'Le service tourne en plusieurs lieux à la fois.'],
  ['full backup', 'Sauvegarde complète', 'Tout, à chaque fois.'], ['incremental backup', 'Sauvegarde incrémentielle', 'Ce qui a changé depuis la dernière copie, quelle qu’elle soit.'], ['differential backup', 'Sauvegarde différentielle', 'Ce qui a changé depuis la dernière complète.'], ['offsite storage', 'Conservation hors site', 'Un autre lieu, que le même sinistre n’atteint pas.'], ['immutable backup', 'Copie immuable', 'Personne ne peut la modifier avant une date. Citée par le programme 2027.'],
  ['high availability (HA)', 'Haute disponibilité', 'Des arrêts rares et très courts.'], ['fault tolerance', 'Tolérance aux pannes', 'La panne d’un élément ne se voit pas.'], ['resilience', 'Résilience', 'Encaisser, s’adapter, revenir.'], ['quality of service (QoS)', 'Qualité de service', 'Donner la priorité aux flux qui comptent.'], ['failover', 'Bascule', 'Le secours prend la suite.'], ['failback', 'Retour', 'La production revient à son lieu d’origine.'],
  ['outage assessment', 'Évaluation de la panne', 'Cause, étendue, durée estimée.'], ['reconstitution', 'Retour à la normale', 'Le système est validé dans son lieu définitif, puis le plan est fermé.'], ['call tree', 'Chaîne d’appel', 'Chacun appelle les suivants, avec un plan pour les absents.'], ['lessons learned', 'Leçons apprises', 'Ce que l’on change après, avec un nom et une date.'],
  ['read-through', 'Lecture du plan', 'Chacun relit sa page.'], ['tabletop exercise', 'Exercice sur table', 'On raconte ses décisions, sans matériel.'], ['walkthrough', 'Répétition pas à pas', 'On suit le plan étape par étape.'], ['parallel test', 'Essai en parallèle', 'Le secours tourne, la production aussi.'], ['full interruption test', 'Essai par coupure réelle', 'La production s’arrête pour de vrai.'], ['stakeholder', 'Partie prenante', 'Toute personne concernée par le résultat. Pas un actionnaire.'],
  ['mean time to resolve (MTTR)', 'Temps moyen de résolution', 'Durée moyenne d’une panne. Programme 2027. Le R se lit aussi repair ou recover.'], ['mean time between failures (MTBF)', 'Temps moyen entre deux pannes', 'Temps de marche divisé par le nombre de pannes. Programme 2027.'],
];
[CRL.DOCS, CRL.BIA, CRL.OPT, CRL.ADD, CRL.DIS, CRL.DMD, CRL.INQ, CRL.FIXI, CRL.TSK, CRL.SEUIL, CRL.AUD, CRL.CHK, CRL.FORM, CRL.WIN, CRL.GOAL, CRL.STOP, CRL.LES, CRL.LACT, CRL.CRI, CRL.BACK, CRL.REP, CRL.RSQ, CRL.RSV, CRL.FLW, CRL.PLN, CRL.SIT, CRL.TRO, CRL.DEP, CRL.MSG, CRL.RAID, CRL.LEX].forEach(o => frAll(o));

// ===================================================================== missions : ce que chacune ouvre
CRL.SC = {
  'ciscontin-1': { t: 'Quatre limites', d: '2027-01-13', pages: ['impact', 'tiers', 'courbe', 'perte', 'plans', 'pieces'], docs: ['MET', 'ELO', 'ESO', 'EEL', 'EEM', 'CGV', 'FLU'], bia: ['STG', 'VEL', 'ABO', 'CEN'], bmax: 40000 },
  'ciscontin-2': { t: 'Où continuer', d: '2027-02-08', pages: ['secours', 'sites', 'accord', 'resilience', 'disques', 'multi', 'pieces'], docs: ['BES', 'ARN', 'CAR', 'CLD', 'MAL', 'DEL'], lots: ['CEN', 'STG', 'ABO', 'VEL', 'ATE'], smax: 48000, ren: 1,
    sl: { arn: ['Pourquoi l’Arène Vauclair ne peut pas nous secourir', ['D:CAR:1', 'D:ARN:2', 'D:ARN:3']], dir: ['Pourquoi recopier en direct ne suffit pas', ['D:MAL:1']], imm: ['Pourquoi une copie en ligne ne suffit pas non plus', ['D:MAL:2', 'D:MAL:3']] } },
  'ciscontin-3': { t: 'La copie de trop loin', d: '2027-03-08', pages: ['copies', 'enquete', 'rythme', 'pieces'], docs: ['DEM', 'JOB', 'CLE', 'RAP', 'SOF', 'ATE'], dmd: ['A', 'B', 'C'], inq: 1 },
  'ciscontin-4': { t: 'Le plan, à trois heures du matin', d: '2027-04-05', pages: ['plan', 'appels', 'pieces'], docs: ['CMP', 'LIM', 'DEC'], sl: { seuil: ['La phrase qui fixe ce seuil', ['D:LIM:4']], cop: ['Pourquoi le plan ne reste pas au siège', ['D:DEC:1', 'D:DEC:2']] } },
  'ciscontin-5': { t: 'Coline demande à voir', d: '2027-05-03', pages: ['audit', 'mesures', 'pieces'], docs: ['REF', 'GRA'], aud: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7'], atime: 235 },
  'ciscontin-6': { t: 'Prouver sans casser', d: '2027-05-10', pages: ['essais', 'formes', 'lecons', 'pieces'], docs: ['EXR', 'CAL', 'INC', 'RET'], goals: ['E1', 'E2', 'E3', 'E4', 'E5'], wins: ['W1', 'W2', 'W3', 'W4', 'W5', 'W6'], xmax: 90, les: 1,
    sl: { ord: ['Pourquoi un essai en parallèle avant la coupure', ['D:EXR:1', 'D:INC:1']], cal: ['Pourquoi rien le 3 juin', ['D:CAL:2']], sur: ['Pourquoi prévenir aussi la sûreté', ['D:EXR:4', 'D:INC:2']] } },
  'ciscontin-7': { t: 'De l’eau sous la porte', d: '2027-06-17', pages: ['crise', 'equipes', 'message', 'retour', 'pieces'], docs: ['PLR', 'LIM', 'VIO', 'RTR'], cri: 1 },
  'ciscontin-8': { t: 'Le tournoi de juillet', d: '2027-06-25', pages: ['impact', 'secours', 'copies', 'audit', 'essais', 'courbe', 'rapport', 'pieces'], docs: ['RE8', 'TOI', 'MEI', 'TRN', 'EN8', 'CO8', 'LE8', 'CAR', 'EXR', 'GRA', 'REF'], bia: ['TOU', 'SEC'], bmax: 27000, lots: ['TOU', 'SEC'], smax: 26000, own: ['imm'], dmd: ['T'], aud: ['B1', 'B2'], atime: 75, goals: ['T1', 'T2'], wins: ['X1', 'X2', 'X3', 'X4'], xmax: 36 },
};
CRL.sc = L => CRL.SC[L.lab] || CRL.SC['ciscontin-1'];
CRL.createLab = spec => {
  const id = CRL.SC[spec.id] ? spec.id : 'ciscontin-1', s = CRL.SC[id];
  const L = { lab: id, today: s.d, ui: { route: 'home' }, hand: null, pf: {}, ev: [], bia: {}, biaRun: null, str: { o: {}, add: [], run: null, ren: { lot: '', by: '' } }, bk: {}, inq: { v: {}, fix: {} }, pl: { o: ['dec', 'acc', 'net', 'ann', 'cle', 'vel', 'abo', 'stg', 'cen', 'vce', 'sau'], who: {}, seuil: '', cop: ['par'], run: null }, aud: { runs: [], c: {} }, ex: { r: {}, run: null, les: {} }, cri: { t: 0, log: [] }, ret: { o: ['CEN', 'STG', 'ABO', 'ATE'], c: [], run: null }, rep: { dec: '', st: [], sent: false }, cur: { mtd: 24, dec: 1, rto: 24, wrt: 2 }, res: { on: ['raid'], run: null }, frm: { seen: [] }, mes: { mttr: '', mtbf: '' }, px: { s: {}, seen: [] }, tree: { mode: 'seq', on: [], run: null }, multi: { n: 2, load: 140, down: false, cut: false }, rot: { k: 'F', d: 3, seen: [] }, dep: { cut: '' }, msg: { p: {}, run: false }, vars: [], raid: { k: 'r5', f: [] }, shf: {}, sit: 21, loss: { at: 18, every: 24 }, acc: { need: 30, flood: false } };
  Object.keys(CRL.BIA).forEach(a => { L.bia[a] = { mtd: 0, wrt: 0, rto: 0, rpo: 0, ext: '' }; }); (s.lots || []).forEach(l => { L.str.o[l] = ''; }); (s.dmd || []).forEach(q => { L.bk[q] = { m: [], key: '', run: null }; });
  Object.keys(CRL.TSK).forEach(k => { L.pl.who[k] = { a: '', b: '' }; }); (s.aud || []).forEach(a => { L.aud.c[a] = { v: '', g: '', act: '', who: '' }; }); (s.goals || []).forEach(g => { L.ex.r[g] = { f: '', w: '', stop: '', info: [] }; }); Object.keys(CRL.LES).forEach(k => { L.ex.les[k] = { act: '', who: '' }; });
  if (id === 'ciscontin-4') Object.assign(L.pl.who, { dec: { a: 'kh', b: '' }, acc: { a: 'ql', b: '' }, net: { a: 'ql', b: '' }, ann: { a: 'ql', b: '' }, sau: { a: 'sb', b: '' }, cle: { a: 'mc', b: '' } });
  return L;
};

// ===================================================================== preuves
CRL.ref = (L, ref) => {
  const [k, a, b] = String(ref || '').split(':');
  if (k === 'D' && CRL.DOCS[a] && CRL.sc(L).docs.includes(a) && CRL.DOCS[a].lines[+b - 1]) return { t: CRL.DOCS[a].lines[+b - 1], from: CRL.DOCS[a].t };
  if (k === 'R' && L.aud.runs.includes(a)) return { t: CRL.CHK[a].r, from: 'Ta vérification : ' + CRL.CHK[a].t };
  return null;
};
CRL.has = (L, key, refs) => !!L.pf[key] && [].concat(refs).includes(L.pf[key]);
CRL.keys = L => { const s = CRL.sc(L), out = []; (s.bia || []).forEach(a => ['mtd', 'wrt', 'ext'].forEach(f => out.push(`bia|${a}|${f}`))); Object.keys(s.sl || {}).forEach(k => out.push('sl|' + k)); if (s.ren) out.push('ren|why', 'ren|who'); if (s.inq) { CRL.INQ.steps.forEach((x, i) => out.push('st|' + i)); Object.keys(CRL.INQ.hyp).forEach(h => out.push('hyp|' + h)); Object.keys(CRL.INQ.fail).forEach(x => out.push('def|' + x)); } (s.aud || []).forEach(a => out.push('aud|' + a)); if (s.les) Object.keys(CRL.LES).forEach(k => out.push('les|' + k)); if (s.cri) Object.keys(CRL.CRI.sl).forEach(k => out.push('cri|' + k)); if (s.pages.includes('rapport')) Object.keys(CRL.REP.st).forEach(k => out.push('rep|' + k)); return out; };
/* Les lignes qui prouvent honnêtement chaque décision, et ce qu'une preuve doit montrer quand la ligne posée ne suffit pas. */
CRL.valid = (L, key) => {
  const [k, a, f] = key.split('|'), s = CRL.sc(L);
  if (k === 'bia') return CRL.BIA[a].pf[f]; if (k === 'sl') return s.sl[a][1]; if (k === 'aud') return CRL.AUD[a].pf.map(x => 'R:' + x); if (k === 'st') return CRL.INQ.steps[a][1]; if (k === 'hyp') return CRL.INQ.hyp[a].pf; if (k === 'def') return CRL.INQ.fail[a].pf;
  if (k === 'ren') return a === 'why' ? ['D:BES:4'] : ['D:DEL:1']; if (k === 'les') return CRL.LES[a].pf; if (k === 'cri') return CRL.CRI.sl[a][1]; if (k === 'rep') return CRL.REP.st[a][1]; return [];
};
const NEED = { bia: { mtd: 'il faut le fait qui dit à partir de quand l’arrêt devient inacceptable', wrt: 'il faut le temps de travail après le retour de l’outil', ext: 'il faut montrer que ce tiers agit pendant l’activité elle-même' }, sl: 'il faut la phrase qui répond à la question posée', aud: 'il faut un résultat constaté, pas une déclaration ni un document qui promet', st: 'il faut la trace de ce moment précis', hyp: 'il faut une trace qui soutient ou contredit cette hypothèse', def: 'il faut la trace qui montre le défaut lui-même', ren: 'il faut le montant en jeu, ou la règle qui permet de l’accepter', les: 'il faut l’observation qui a fait naître cette leçon', cri: 'il faut la phrase du plan ou de la consigne qui autorise ce geste', rep: 'il faut un fait de ce dossier qui montre cette phrase' };
CRL.proofNote = (L, key) => {
  const ref = L.pf[key]; if (!ref || CRL.valid(L, key).includes(ref)) return ''; const [k, a, f] = key.split('|'), d = ref.split(':')[1];
  const c = k === 'bia' ? L.bia[a][f] : k === 'aud' ? L.aud.c[a].v : k === 'hyp' ? L.inq.v[a] : k === 'def' ? L.inq.fix[a] : k === 'les' ? L.ex.les[a].act : k === 'ren' ? L.str.ren[a === 'why' ? 'lot' : 'by'] : true; if (!c) return '';
  const src = ['D:ELO:1', 'D:ESO:1', 'D:TOI:1'].includes(ref) ? 'Un cri n’est pas un fait' : ref === 'D:EEL:1' ? 'Janvier n’est pas la période qui compte' : ['REF', 'GRA', 'MET'].includes(d) ? 'Cette ligne dit ce qui est demandé, pas ce qui est' : k === 'rep' && !CRL.REP.st[a][1].length ? 'Rien dans ce dossier ne permet de l’écrire' : 'Cette ligne ne suffit pas'; const n = NEED[k]; return `${src} : ${typeof n === 'string' ? n : n[f]}.`;
};
CRL.usedBy = (L, ref) => Object.values(L.pf).includes(ref);

// ===================================================================== opérations
const log = (L, t) => { L.ev.push({ t }); if (L.ev.length > 120) L.ev.shift(); };
const swap = (l, k, d) => { const i = l.indexOf(k), j = i + d; if (i < 0 || j < 0 || j >= l.length) err('Impossible d’aller plus loin.'); [l[i], l[j]] = [l[j], l[i]]; };
const flip = (l, v) => (l.includes(v) ? l.filter(x => x !== v) : l.concat(v));
const inSc = (L, k, x) => { if (!(CRL.sc(L)[k] || []).includes(x)) err('Cet élément n’est pas dans ce dossier.'); };
const OPS = {
  'hand.take': (L, a) => { if (!CRL.ref(L, a.ref)) err('Cette ligne n’est pas disponible.'); L.hand = L.hand === a.ref ? null : a.ref; },
  'hand.drop': L => { L.hand = null; },
  'pf.put': (L, a) => { const r = L.hand && CRL.ref(L, L.hand); if (!r) err('Prends d’abord une ligne dans une pièce, puis pose-la ici.'); if (!CRL.keys(L).includes(a.key)) err('Rien à prouver ici.'); L.pf[a.key] = L.hand; L.hand = null; log(L, `Preuve posée : « ${r.t.slice(0, 90)} »`); },
  'pf.del': (L, a) => { delete L.pf[a.key]; },
  'bia.set': (L, a) => { inSc(L, 'bia', a.a); const x = L.bia[a.a]; if (!(a.f in x)) err('Champ inconnu.'); if (a.f === 'ext') { if (a.v && !CRL.EXT[a.v]) err('Tiers inconnu.'); x.ext = a.v; } else { const v = +a.v || 0; if (v && !CRL.HRS[a.f].includes(v)) err('Durée hors de la grille.'); x[a.f] = v; } },
  'bia.run': L => { const s = CRL.sc(L); if (!s.bia) err('Pas d’analyse ici.'); if (s.bia.every(a => !CRL.biaRes(L, a).full)) err('Remplis au moins une activité avant de jouer la panne.'); L.biaRun = CRL.biaSig(L); log(L, `Panne jouée : ${s.bia.filter(a => CRL.biaRes(L, a).ok).length} activités sur ${s.bia.length} reviennent à temps`); },
  'cur.set': (L, a) => { const K = CRL.CURK[a.k]; if (!K) err('Curseur inconnu.'); L.cur[a.k] = clamp(+a.v || 0, K[2], K[3]); },
  'str.set': (L, a) => { inSc(L, 'lots', a.l); if (a.v && !CRL.OPT[a.v]) err('Solution inconnue.'); L.str.o[a.l] = a.v; },
  'str.add': (L, a) => { if (!CRL.ADD[a.k]) err('Complément inconnu.'); if ((CRL.sc(L).own || []).includes(a.k)) err('Déjà en place, et déjà payé.'); L.str.add = flip(L.str.add, a.k); },
  'str.ren': (L, a) => { if (a.f === 'lot') { if (a.v) inSc(L, 'lots', a.v); L.str.ren.lot = a.v; } else if (a.f === 'by') { if (a.v && !CRL.PEOPLE[a.v]) err('Personne inconnue.'); L.str.ren.by = a.v; } else err('Champ inconnu.'); },
  'str.run': L => { if (!CRL.sc(L).lots) err('Pas de secours à choisir ici.'); const no = CRL.sc(L).lots.find(l => !L.str.o[l]); if (no) err(`« ${CRL.LOT[no].t} » n’a pas encore de solution. Même « aucun secours » est un choix.`); L.str.run = CRL.strSig(L); log(L, `Quatre sinistres joués : ${CRL.sc(L).lots.filter(l => CRL.lotOk(L, l)).length} activités tiennent partout`); },
  'bk.med': (L, a) => { inSc(L, 'dmd', a.q); const m = CRL.MED[a.m]; if (!m || m.srv !== CRL.DMD[a.q].srv) err('Cette copie n’appartient pas à cette activité.'); L.bk[a.q].m = flip(L.bk[a.q].m, a.m); },
  'bk.key': (L, a) => { inSc(L, 'dmd', a.q); if (a.v && !CRL.KEY[a.v]) err('Clé inconnue.'); L.bk[a.q].key = a.v; },
  'bk.run': (L, a) => { inSc(L, 'dmd', a.q); L.bk[a.q].run = CRL.bkSig(L, a.q); log(L, `${CRL.DMD[a.q].t} : ${CRL.bkRes(L, a.q).txt}`); },
  'inq.v': (L, a) => { if (!CRL.sc(L).inq || !CRL.INQ.hyp[a.id] || (a.v && !CRL.HV[a.v])) err('Hypothèse inconnue.'); L.inq.v[a.id] = a.v; },
  'inq.fix': (L, a) => { if (!CRL.sc(L).inq || !CRL.INQ.fail[a.id] || (a.v && !CRL.FIXI[a.v])) err('Défaut inconnu.'); L.inq.fix[a.id] = a.v; },
  'pl.move': (L, a) => { if (!CRL.TSK[a.k]) err('Tâche inconnue.'); swap(L.pl.o, a.k, a.d < 0 ? -1 : 1); },
  'pl.who': (L, a) => { const w = L.pl.who[a.k]; if (!w || !['a', 'b'].includes(a.f)) err('Tâche inconnue.'); if (a.v && !CRL.CREW.includes(a.v)) err('Personne inconnue.'); if (a.v && w[a.f === 'a' ? 'b' : 'a'] === a.v) err('Le remplaçant doit être quelqu’un d’autre.'); w[a.f] = a.v; },
  'pl.seuil': (L, a) => { if (a.v && !CRL.SEUIL[a.v]) err('Seuil inconnu.'); L.pl.seuil = a.v; },
  'pl.cop': (L, a) => { if (!CRL.COP[a.k]) err('Lieu inconnu.'); L.pl.cop = flip(L.pl.cop, a.k); },
  'pl.run': L => { L.pl.run = CRL.plSig(L); const n = CRL.schedule(L), q = CRL.schedule(L, 'ql'); log(L, `Plan rejoué : ${n.ok ? 'tenu' : 'en échec'} avec tout le monde, ${q.ok ? 'tenu' : 'en échec'} sans Quentin`); },
  'aud.run': (L, a) => { const c = CRL.CHK[a.k]; if (!c) err('Vérification inconnue.'); inSc(L, 'aud', c.a); if (L.aud.runs.includes(a.k)) err('Déjà faite.'); const left = CRL.sc(L).atime - CRL.audTime(L); if (c.min > left) err(`Il reste ${left} minutes : cette vérification en demande ${c.min}.`); L.aud.runs.push(a.k); log(L, `Vérifié : ${c.t}`); },
  'aud.reset': L => { L.aud.runs = []; Object.keys(L.pf).forEach(k => { if (String(L.pf[k]).startsWith('R:')) delete L.pf[k]; }); if (L.hand && L.hand.startsWith('R:')) L.hand = null; log(L, 'Audit recommencé'); },
  'aud.set': (L, a) => { const c = L.aud.c[a.id]; if (!c || !(a.f in c)) err('Point inconnu.'); if (a.f === 'who' && a.v && !CRL.PEOPLE[a.v]) err('Personne inconnue.'); c[a.f] = a.v; if (a.f === 'v' && a.v !== 'ko') { c.g = ''; c.act = ''; c.who = ''; } },
  'ex.set': (L, a) => { inSc(L, 'goals', a.g); const x = L.ex.r[a.g]; if (a.f === 'f') { if (a.v && !CRL.FORM[a.v]) err('Forme inconnue.'); x.f = a.v; } else if (a.f === 'w') { if (a.v) inSc(L, 'wins', a.v); x.w = a.v; } else if (a.f === 'stop') { if (a.v && !CRL.STOP[a.v]) err('Critère inconnu.'); x.stop = a.v; } else if (a.f === 'info') { if (!CRL.INFO[a.v]) err('Destinataire inconnu.'); x.info = flip(x.info, a.v); } else err('Champ inconnu.'); },
  'ex.run': L => { const gs = CRL.sc(L).goals || []; if (gs.every(g => !L.ex.r[g].f || !L.ex.r[g].w)) err('Aucun essai n’a de forme et de date.'); L.ex.run = CRL.exSig(L); log(L, `Programme joué : ${gs.filter(g => CRL.exRes(L, g).ok).length} questions sur ${gs.length} ont une réponse`); },
  'ex.les': (L, a) => { const x = L.ex.les[a.k]; if (!x || !CRL.sc(L).les) err('Leçon inconnue.'); if (a.f === 'act') { if (a.v && !CRL.LACT[a.v]) err('Action inconnue.'); x.act = a.v; } else { if (a.v && !CRL.PEOPLE[a.v]) err('Personne inconnue.'); x.who = a.v; } },
  'frm.see': (L, a) => { if (!CRL.FORM[a.f]) err('Forme inconnue.'); if (!L.frm.seen.includes(a.f)) L.frm.seen.push(a.f); },
  'res.set': (L, a) => { if (!CRL.RSQ[a.k]) err('Équipement inconnu.'); L.res.on = flip(L.res.on, a.k); L.res.run = null; },
  'res.run': L => { L.res.run = L.res.on.slice().sort().join(); log(L, `Banc de pannes : ${CRL.resRes(L).filter(x => x.ok).length} pannes encaissées sur 7`); },
  'mes.set': (L, a) => { if (!(a.k in L.mes)) err('Mesure inconnue.'); L.mes[a.k] = String(a.v).slice(0, 12); },
  'px.set': (L, a) => { if (!CRL.SIT[a.s] || !CRL.PLN[a.p]) err('Situation inconnue.'); L.px.s[a.s] = flip(L.px.s[a.s] || [], a.p); L.px.seen = L.px.seen.filter(x => x !== a.s); },
  'px.run': (L, a) => { if (!CRL.SIT[a.s]) err('Situation inconnue.'); if (!(L.px.s[a.s] || []).length) err('Sors au moins un plan de l’armoire.'); if (!L.px.seen.includes(a.s)) L.px.seen.push(a.s); },
  'tree.set': (L, a) => { if (a.k === 'mode') { if (!['seq', 'arb', 'sms'].includes(a.v)) err('Méthode inconnue.'); L.tree.mode = a.v; } else { if (!CRL.TRO[a.k]) err('Consigne inconnue.'); L.tree.on = flip(L.tree.on, a.k); } L.tree.run = null; },
  'tree.run': L => { L.tree.run = 1; const r = CRL.treeRes(L); log(L, `Chaîne d’appel jouée : ${r.got} personnes sur 8 en ${r.end} minutes`); },
  'multi.set': (L, a) => { const m = L.multi; if (a.k === 'load') m.load = clamp(+a.v || 0, 60, 280); else if (a.k === 'n') m.n = +a.v === 3 ? 3 : 2; else if (a.k === 'down' || a.k === 'cut') m[a.k] = !m[a.k]; else err('Réglage inconnu.'); },
  'rot.set': (L, a) => { if (a.k === 'k') { if (!CRL.ROT[a.v]) err('Rythme inconnu.'); L.rot.k = a.v; } else L.rot.d = clamp(+a.v || 0, 0, 6); const id = L.rot.k + L.rot.d; if (!L.rot.seen.includes(id)) L.rot.seen.push(id); },
  'raid.set': (L, a) => { if (!CRL.RAID[a.k]) err('Niveau inconnu.'); L.raid = { k: a.k, f: [] }; }, 'raid.hit': (L, a) => { const i = +a.i; if (!(i >= 0 && i < CRL.RAID[L.raid.k].n)) err('Disque inconnu.'); L.raid.f = flip(L.raid.f, i); },
  'shf.set': (L, a) => { const i = +a.i; if (!(a.p in CRL.SHF.who) || !CRL.SHF.slots[i]) err('Tranche inconnue.'); L.shf[a.p] = flip(L.shf[a.p] || [], i); },
  'loss.set': (L, a) => { if (a.k === 'at') L.loss.at = clamp(+a.v || 0, 1, 23); else { const v = +a.v; if (![1, 4, 12, 24].includes(v)) err('Rythme inconnu.'); L.loss.every = v; } }, 'acc.set': (L, a) => { if (a.k === 'need') L.acc.need = clamp(+a.v || 0, 10, 60); else L.acc.flood = !L.acc.flood; },
  'sit.set': (L, a) => { L.sit = clamp(+a.v || 0, 1, 120); },
  'dep.cut': (L, a) => { if (a.k && !CRL.DEP[a.k]) err('Élément inconnu.'); L.dep.cut = L.dep.cut === a.k ? '' : a.k; },
  'msg.set': (L, a) => { if (!CRL.MSG[a.k] || !CRL.MSG[a.k][1][a.v]) err('Phrase inconnue.'); L.msg.p[a.k] = a.v; L.msg.run = false; },
  'msg.run': L => { if (Object.keys(CRL.MSG).some(k => !L.msg.p[k])) err('Le message n’est pas complet : quatre phrases.'); L.msg.run = true; },
  'str.save': L => { if (!CRL.sc(L).lots) err('Rien à garder ici.'); if (CRL.sc(L).lots.some(l => !L.str.o[l])) err('Choisis une solution pour chaque activité avant de garder cette variante.'); if (L.vars.length >= 3) err('Trois variantes sont déjà gardées. Supprimes-en une.'); L.vars.push({ o: clone(L.str.o), add: L.str.add.slice(), c: CRL.strCost(L) }); },
  'str.load': (L, a) => { const v = L.vars[a.i]; if (!v) err('Variante introuvable.'); L.str.o = clone(v.o); L.str.add = v.add.slice(); log(L, 'Variante reprise'); },
  'str.drop': (L, a) => { L.vars.splice(a.i, 1); },
  'cri.do': (L, a) => { const x = CRL.sc(L).cri && CRL.CRI.ac[a.a]; if (!x) err('Geste inconnu.'); if (L.cri.log.some(e => e.a === a.a)) err('C’est déjà fait.'); if (x.after && L.cri.t < CRL.criAt(L, x.after[0]) + x.after[1]) err(CRL.criAt(L, x.after[0]) === Infinity ? 'Rien n’est encore restauré.' : 'La restauration n’est pas finie. Il faut attendre, ou avancer autre chose.'); if ((x.pre || []).some(y => CRL.criAt(L, y) === Infinity)) err('Trop tôt : ce geste suppose une étape que tu n’as pas encore faite.'); L.cri.t += x.min; L.cri.log.push({ a: a.a, t: L.cri.t }); log(L, `${hm(CRL.CRI.t0, L.cri.t)} : ${x.t}`); },
  'cri.wait': L => { if (L.cri.t >= 720) err('La journée est finie.'); L.cri.t += 15; },
  'cri.reset': L => { L.cri = { t: 0, log: [] }; Object.keys(CRL.CRI.sl).forEach(k => { delete L.pf['cri|' + k]; }); log(L, 'Cellule reprise depuis 6 h 40'); },
  'ret.move': (L, a) => { if (!CRL.BLOT[a.k]) err('Activité inconnue.'); swap(L.ret.o, a.k, a.d < 0 ? -1 : 1); },
  'ret.c': (L, a) => { if (!CRL.BACK[a.k]) err('Condition inconnue.'); L.ret.c = flip(L.ret.c, a.k); },
  'ret.run': L => { if (!L.ret.c.length) err('Écris au moins une condition avant de rallumer S1.'); L.ret.run = CRL.retSig(L); log(L, CRL.retRes(L).ok ? 'Retour à S1 joué : réussi' : 'Retour à S1 joué : en échec'); },
  'rep.dec': (L, a) => { if (a.v && !CRL.REP.dec[a.v]) err('Décision inconnue.'); L.rep.dec = a.v; L.rep.sent = false; },
  'rep.st': (L, a) => { if (!CRL.REP.st[a.k]) err('Phrase inconnue.'); L.rep.st = flip(L.rep.st, a.k); L.rep.sent = false; },
  'rep.send': L => { if (!L.rep.dec) err('La page n’a pas de décision.'); if (L.rep.st.length !== 3) err('Gérard lit trois phrases. Choisis-en exactement trois.'); const no = L.rep.st.find(k => !L.pf['rep|' + k]); if (no) err(`Sans preuve, la phrase ne part pas : « ${CRL.REP.st[no][0]} ».`); L.rep.sent = true; log(L, 'Page envoyée à la direction'); },
};
CRL.act = (L, op, a) => { const f = OPS[op]; if (!f) err('Opération inconnue : ' + op); return f(L, a || {}); };
CRL.ops = Object.keys(OPS);
/* Pose directe d'une preuve : même chemin que la console, utilisée par les solutions. */
CRL.put = (L, key, ref) => { L.hand = null; CRL.act(L, 'hand.take', { ref }); CRL.act(L, 'pf.put', { key }); };

// ===================================================================== avancement : ce qui est rempli, jamais ce qui est juste
CRL.progress = L => {
  const s = CRL.sc(L), P = s.pages, out = [], n = l => l.filter(Boolean).length, pf = pre => { const k = CRL.keys(L).filter(x => x.startsWith(pre)); return [n(k.map(x => L.pf[x])), k.length]; }; const add = (go, t, a, tot) => out.push({ go, t, n: a, tot, ok: a >= tot });
  if (P.includes('impact')) { add('impact', 'Lignes de l’analyse remplies', n(s.bia.map(a => CRL.biaRes(L, a).full)), s.bia.length); add('impact', 'Faits posés', ...pf('bia|')); add('impact', 'Panne jouée, à jour', CRL.biaFresh(L) ? 1 : 0, 1); }
  if (P.includes('secours')) { add('secours', 'Solutions choisies', n(s.lots.map(l => L.str.o[l])), s.lots.length); add('secours', 'Quatre sinistres joués, à jour', CRL.strFresh(L) ? 1 : 0, 1); if (s.ren) add('secours', 'Renoncement écrit', L.str.ren.lot && L.str.ren.by && L.pf['ren|why'] && L.pf['ren|who'] ? 1 : 0, 1); }
  if (s.sl) add(P[0], 'Choix reliés à une phrase', ...pf('sl|'));
  if (P.includes('copies')) add('copies', 'Lectures essayées, à jour', n(s.dmd.map(q => L.bk[q].run && L.bk[q].run === CRL.bkSig(L, q))), s.dmd.length);
  if (P.includes('enquete')) { add('enquete', 'Moments datés', ...pf('st|')); add('enquete', 'Hypothèses jugées', n(Object.keys(CRL.INQ.hyp).map(h => L.inq.v[h] && L.pf['hyp|' + h])), 3); add('enquete', 'Défauts corrigés', n(Object.keys(CRL.INQ.fail).map(x => L.inq.fix[x] && L.pf['def|' + x])), 3); }
  if (P.includes('plan')) { const k = Object.keys(CRL.TSK); add('plan', 'Tâches avec titulaire et remplaçant', n(k.map(x => L.pl.who[x].a && L.pl.who[x].b)), k.length); add('plan', 'Seuil de déclaration choisi', L.pl.seuil ? 1 : 0, 1); add('plan', 'Plan rejoué, à jour', L.pl.run && L.pl.run === CRL.plSig(L) ? 1 : 0, 1); }
  if (P.includes('audit')) add('audit', 'Conclusions appuyées', n(s.aud.map(a => L.aud.c[a].v && L.pf['aud|' + a])), s.aud.length);
  if (P.includes('essais')) { add('essais', 'Essais avec forme et date', n(s.goals.map(g => L.ex.r[g].f && L.ex.r[g].w)), s.goals.length); add('essais', 'Programme joué, à jour', CRL.exFresh(L) ? 1 : 0, 1); }
  if (P.includes('lecons')) add('lecons', 'Leçons suivies', n(Object.keys(CRL.LES).map(k => L.ex.les[k].act && L.ex.les[k].who && L.pf['les|' + k])), 3);
  if (P.includes('crise')) { add('crise', 'Cellule engagée', L.cri.log.length ? 1 : 0, 1); add('crise', 'Gestes reliés à une consigne', ...pf('cri|')); } if (P.includes('retour')) add('retour', 'Retour joué, à jour', CRL.retFresh(L) ? 1 : 0, 1);
  if (P.includes('rapport')) add('rapport', 'Page envoyée', L.rep.sent ? 1 : 0, 1);
  return out;
};

CRL.snapshot = L => JSON.stringify(L);
CRL.restore = (spec, json) => { const base = CRL.createLab(spec || {}); let o; try { o = typeof json === 'string' ? JSON.parse(json) : json; } catch (e) { return base; } return o && o.lab === base.lab ? Object.assign(base, clone(o)) : base; };
CRL.api = { act: CRL.act, put: CRL.put, has: CRL.has };
if (typeof module !== 'undefined') module.exports = CRL;
})(typeof window !== 'undefined' ? window : globalThis);

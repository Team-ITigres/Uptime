/* Uptime · Mesurer et traiter le risque (CISSP 1.9, 1.10, 1.11) — modèle métier sans DOM de l'outil fictif « Contrepoids ».
   Un geste commun à toutes les pages : on PREND une ligne dans une pièce (L.hand), on la POSE sur une décision (L.pf[emplacement]).
   Aucun résultat n'est stocké : perte unique, perte annuelle, valeur d'une mesure, cas arrêtés, fournisseurs écartés et seuils
   franchis sont recalculés à chaque lecture. Toute modification passe par CQ.act(L, op, args). L est du JSON pur. */
(function (G) {
'use strict';
const CQ = G.CRQ = {};

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = s => String(s || '').replace(/[\u00a0\u202f]/g, ' ').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const p2 = n => String(n).padStart(2, '0');
const grp = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
function num(x, dec = 0) { const v = +x || 0; const a = Math.abs(v).toFixed(dec); const [i, d] = a.split('.'); return (v < 0 && +a !== 0 ? '−' : '') + grp(i) + (d && +d ? ',' + d.replace(/0+$/, '') : ''); }
const eur = x => num(Math.round(x)) + ' €';
const parseNum = s => { if (typeof s === 'number') return s; const t = String(s == null ? '' : s).replace(/[\s  €%]/g, '').replace(',', '.').replace('−', '-'); if (t === '' || !/^-?\d*(\.\d+)?$/.test(t)) return NaN; return +t; };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
/* Typographie : espace fine dans les milliers, espace insécable avant € et %, dans tous les textes d'un objet. */
const frText = x => x.split(/(<[^>]*>)/).map((p, i) => (i % 2 ? p : p.replace(/(\d) (?=\d{3}(?!\d))/g, '$1\u202f').replace(/(\d) (?=[€%])/g, '$1\u00a0'))).join('');
const frAll = o => { Object.keys(o).forEach(k => { if (typeof o[k] === 'string') o[k] = frText(o[k]); else if (o[k] && typeof o[k] === 'object') frAll(o[k]); }); return o; };
class CqError extends Error { constructor(m) { super(m); this.cq = true; } }
const err = m => { throw new CqError(m); };
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DOW = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const DT = {
  n: s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : NaN; },
  s: n => { const d = new Date(n * 864e5); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; },
  ok: s => { const n = DT.n(s); return !isNaN(n) && DT.s(n) === s; },
  add: (s, k) => DT.s(DT.n(s) + k),
  diff: (a, b) => DT.n(b) - DT.n(a),
  fr: s => { if (!DT.ok(s)) return '—'; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; },
  long: s => { if (!DT.ok(s)) return '—'; const [y, m, d] = s.split('-').map(Number); return `${DOW[new Date(DT.n(s) * 864e5).getUTCDay()]} ${d === 1 ? '1er' : d} ${MONTHS[m - 1]} ${y}`; },
};
CQ.util = { clone, esc, norm, num, eur, parseNum, clamp, DT, err, p2, frAll };

// ===================================================================== personnes
CQ.PEOPLE = {
  me: ['Toi', 'Administrateur d\'Aurora'], kh: ['Karim Haddad', 'Directeur des systèmes d\'information'], mc: ['Marion Chevalier', 'Responsable de la sécurité (RSSI)'],
  gb: ['Gérard Blanc', 'Président et directeur général'], cd: ['Claire Dubois', 'Directrice administrative et financière'], ar: ['Antoine Renaud', 'Responsable de la billetterie'],
  mb: ['Mehdi Bouzid', 'Responsable de la sûreté du stade'], nb: ['Nora Belkacem', 'Déléguée à la protection des données (DPO)'], sb: ['Sofiane Benali', 'Administrateur systèmes et réseaux'],
  ql: ['Quentin Lemaire', 'Administrateur systèmes et réseaux'], sp: ['Sonia Pereira', 'Responsable de la boutique'],
};
CQ.who = id => (CQ.PEOPLE[id] || ['—'])[0];
CQ.role = id => (CQ.PEOPLE[id] || ['', '—'])[1];

// ===================================================================== pièces (documents dont chaque ligne peut servir de preuve)
const D = (t, from, d, lines, kind = 'Note') => ({ t, from, d, lines, kind });
CQ.DOCS = {
  // ---- mission 1
  POL: D('Politique de risque, extrait', 'Gérard Blanc, direction', '2027-03-02', [
    'Perte unique : un seul événement ne doit pas pouvoir coûter plus de 150 000 € à Aurora.',
    'Perte annuelle : aucun risque ne doit dépasser 20 000 € de perte annuelle attendue.',
    'Dépasser un seul de ces deux seuils suffit pour remonter au comité de direction.',
    'Un chiffre sans source écrite ne remonte pas.'], 'Politique'),
  FIN: D('Recettes du stade et prix d\'achat', 'Claire Dubois, finances', '2027-03-04', [
    'Soirées à domicile en 2026 : 22, pour 3 960 000 € de recettes sur place.',
    'Recette moyenne d\'une soirée : 180 000 € (guichets, buvettes, boutique du stade).',
    'Soirée la plus forte de l\'année : 312 000 €.',
    'Lot de 90 terminaux mobiles : 72 000 € hors taxes, prix négocié et payé.'], 'Tableau'),
  ANT: D('Combien coûte une panne ?', 'Antoine Renaud, billetterie', '2027-03-03', [
    'Un soir de match, c\'est 312 000 € de recettes. Je te donne le chiffre de mémoire.',
    'Quand les terminaux sont tombés le 14 novembre, on a perdu 45 000 € sur une soirée à 180 000 €, soit un quart.',
    'Les files ont débordé sur l\'avenue. Mehdi était furieux.'], 'Courriel'),
  JRN: D('Journal des pannes du contrôle d\'accès', 'Quentin Lemaire, informatique', '2027-03-05', [
    'Période couverte : six années complètes, de 2021 à 2026.',
    'Pannes qui ont bloqué les entrées un soir de match : 3 en six ans (mars 2022, octobre 2024, novembre 2026).',
    'Autres pannes, réparées avant l\'ouverture des portes : 14.'], 'Journal'),
  VOL: D('Vols et pertes de matériel au stade', 'Mehdi Bouzid, sûreté', '2027-03-04', [
    'Vols de terminaux : 2 en 2025, 2 en 2026.',
    'À chaque vol, une caisse de charge disparaît : 9 terminaux sur les 90, soit 10 % du lot.',
    'Terminaux égarés puis retrouvés sous 48 heures : 5 en deux ans.'], 'Registre'),
  CAT: D('Catalogue public du terminal HX-20', 'Comptoir du Terminal, revendeur', '2027-01-15', [
    'Terminal HX-20 : 1 150 € l\'unité, prix public conseillé.',
    'Remise possible à partir de 50 unités.'], 'Catalogue'),
  DPO: D('Coût d\'une fuite du fichier des abonnés', 'Nora Belkacem, DPO', '2027-03-05', [
    '60 000 fiches. Coût complet d\'une fuite totale : 600 000 € (information des personnes, support, avocats, départs d\'abonnés).',
    'L\'application mobile n\'expose qu\'une partie des fiches : 40 % de ce coût si elle fuit.',
    'Fréquence retenue avec notre assureur, pour un club de notre taille : une fois tous les vingt ans.'], 'Note'),
  VES: D('Offre « Sérénité » de Vesperal', 'Service commercial de Vesperal', '2027-02-18', [
    'Une entreprise sur deux subit une fuite de données chaque année.',
    'Source : enquête menée auprès de 37 de nos clients.',
    'Module Sérénité : 14 000 € par an.'], 'Brochure'),
  OLD: D('Étude de valeur du fichier clients', 'Cabinet externe', '2019-06-11', [
    'Fichier des abonnés : 22 000 fiches, valeur estimée à 90 000 €.',
    'Étude réalisée avant l\'ouverture de la vente en ligne.'], 'Étude'),
  // ---- mission 2
  BUD: D('Règles pour le plan de la saison', 'Claire Dubois et Gérard Blanc', '2027-03-19', [
    'Enveloppe : 20 000 € par an pour ces quatre risques, coût complet (achat étalé, abonnement, temps passé).',
    'Après traitement, la perte annuelle attendue des quatre risques réunis ne dépasse pas 15 000 €.',
    'Je ne finance pas une mesure qui coûte plus cher que ce qu\'elle évite.',
    'Le risque restant est accepté par le responsable de l\'activité, pour douze mois au plus.',
    'La marge perdue en renonçant à un service n\'est pas prise sur l\'enveloppe.'], 'Cadrage'),
  ASS: D('Proposition d\'assurance cyber', 'Courtier d\'Aurora', '2027-03-16', [
    'Prime : 9 000 € par an. Franchise : 40 000 € par sinistre. Plafond : 500 000 €.',
    'Garantie acquise si l\'administration est protégée par un second facteur et si les sauvegardes sont testées.',
    'Exclusions : amendes administratives, perte d\'image, départ des abonnés après douze mois.'], 'Devis'),
  MAN: D('Saisie manuelle des cartes au guichet mobile', 'Antoine Renaud, billetterie', '2027-03-17', [
    'Taper le numéro de carte à la main dépanne quand la puce ne passe pas.',
    'Cela rapporte environ 4 000 € de marge par an.',
    'Sans cette fonction, le client paie en espèces ou à la caisse fixe.'], 'Courriel'),
  // ---- mission 3
  REF: D('Exigences des six mesures de sécurité', 'Marion Chevalier, RSSI', '2027-04-01', [
    'Chaque terminal mobile est chiffré. Aucun appareil n\'est dispensé.',
    'Échantillon : 10 % du parc au moins, tiré au hasard par la personne qui évalue.',
    'Coffres de charge : terminaux rangés, comptés et enfermés 30 minutes après la fin du match.',
    'Journaux de l\'application : lus chaque semaine, visa signé le jour de la lecture.',
    'Serveur d\'accès : remis en service en moins de 60 minutes.',
    'Application : nom, prénom, courriel et abonnement. Aucune autre donnée personnelle.',
    'Six entrées signalées « site sous vidéosurveillance ».'], 'Référentiel'),
  // ---- mission 4
  ARC: D('Application « Aurora Stade » : comment ça marche', 'Quentin Lemaire, informatique', '2027-04-12', [
    'L\'abonné utilise l\'application depuis chez lui ou dans la rue, par Internet.',
    'Les agents contrôlent les billets avec un terminal relié au réseau du stade.',
    'L\'API des billets est exposée dans la DMZ. C\'est le seul point d\'entrée.',
    'Le service d\'administration, la base des abonnés et le journal sont dans le réseau interne.',
    'Le paiement est confié à un prestataire extérieur, par une liaison dédiée.',
    'Capacité de développement avant l\'ouverture : 25 jours.'], 'Architecture'),
  USA: D('Ce qui doit continuer à marcher', 'Antoine Renaud, billetterie', '2027-04-13', [
    'Un abonné achète son billet depuis son canapé, à 23 heures.',
    'Huit mille personnes entrent en une heure. Une validation prend moins de deux secondes.',
    'Le support retrouve un abonné qui a changé de téléphone.',
    'Si le paiement tombe une demi-heure, on vend aux caisses fixes. J\'accepte ce risque, le contrat prévoit une pénalité.'], 'Courriel'),
  // ---- mission 5
  FAC: D('Facture et note de livraison du lot 4', 'Comptoir du Terminal, revendeur', '2027-04-20', [
    'Lot 4 : 30 terminaux HX-20, livrés le mardi 20 avril 2027.',
    '10 terminaux viennent du fabricant. 20 ont été achetés à un second fournisseur pour tenir le délai.',
    'Remise exceptionnelle de 35 % sur les 20 terminaux complémentaires.'], 'Facture'),
  TRA: D('Suivi du transport, palette du fabricant', 'Transporteur', '2027-04-20', [
    '15 avril, 9 h : départ de l\'usine Halden, 10 terminaux, palette scellée S-4471.',
    '16 avril, 18 h : arrêt dans un entrepôt de transit qui n\'était pas prévu au contrat.',
    '18 avril, 7 h : reprise de la palette. Scellé S-4471 absent, scellé S-9020 posé.',
    '20 avril, 8 h : livraison au stade avec les 20 autres terminaux.'], 'Suivi'),
  HAL: D('Réponse du fabricant', 'Solveig Arnal, Halden Électronique', '2027-04-22', [
    'Le numéro HX20-118842 correspond à un seul appareil, vendu en 2025 à un autre client.',
    'Empreinte officielle du micrologiciel 5.2.1 : 9f3c…a71e.',
    'Poids d\'un HX-20 sorti d\'usine : 412 g, à 3 g près.',
    'Au démarrage, chaque HX-20 prouve son identité grâce à une racine de confiance gravée dans la puce.',
    'Ne réinstallez rien et ne renvoyez rien : nous voulons examiner les appareils dans leur état.'], 'Courriel'),
  // ---- mission 6
  BES: D('Ce que la billetterie ne peut pas attendre', 'Antoine Renaud, billetterie', '2027-05-03', [
    'Un soir de match, un outil d\'entrée en panne doit repartir en moins de deux heures.',
    'Pour les affiches ou les gobelets, on peut attendre une semaine.'], 'Courriel'),
  RGP: D('Données personnelles chez un fournisseur', 'Nora Belkacem, DPO', '2027-05-04', [
    'En cas de violation, Aurora a 72 heures pour notifier la CNIL. Le fournisseur doit donc nous prévenir en 24 heures au plus.',
    'Je dois connaître tous les sous-traitants qui touchent les fiches.'], 'Note'),
  ACH: D('Retour du dernier appel d\'offres', 'Claire Dubois, finances', '2027-05-04', [
    'L\'imprimeur et le vendeur de gobelets ont renoncé : 140 questions de sécurité pour livrer du carton.',
    'Vesperal est solide, mais n\'a pas de certificat ISO/IEC 27001 : elle présente un test d\'intrusion récent.',
    'Le plus gros contrat de l\'année est celui des gobelets.',
    'Kiosque, qui gère la fidélité, tient en trois personnes : une auto-évaluation sérieuse est à sa portée, un audit complet non.'], 'Compte rendu'),
  // ---- mission 7
  AVI: D('Avis de sécurité : libqrdec', 'Centre d\'alerte', '2027-05-28', [
    'libqrdec, versions 2.3.0 à 2.3.7 : un QR code piégé exécute du code sur l\'appareil qui le lit.',
    'La faille est exploitée. Elle est corrigée à partir de la version 2.3.8.',
    'Empreinte de la version 2.3.5 : c4e1…88b2.',
    'Contournement : désactiver la lecture des QR codes étendus, dits « de type E ». Les billets d\'Aurora ne les utilisent pas.'], 'Alerte'),
  CON: D('Consignes de crise d\'Aurora', 'Karim Haddad, DSI', '2027-02-01', [
    'Un risque sur un soir de match se signale au DSI dans l\'heure.',
    'On garde les journaux avant de corriger un appareil.',
    'Un correctif passe d\'abord sur cinq appareils, puis sur tous.',
    'Personne ne communique au public avant que les faits soient établis.',
    'Les portes ouvrent le samedi 29 mai à 18 h 30. Le match commence à 20 h.'], 'Consigne'),
  // ---- mission 8
  CLE: D('La clé qui signe les billets mobiles', 'Antoine Renaud et Claire Dubois', '2027-06-09', [
    'Valeur en jeu si de faux billets circulent pendant une saison : 400 000 €.',
    'Un vol de la clé se verrait à la moitié de la saison : on perdrait 50 % de cette valeur.',
    'La campagne d\'abonnement rapporte 1 900 000 €, tous produits confondus.'], 'Note'),
  FRE: D('Fréquence des vols de clés de signature', 'Marion Chevalier, RSSI', '2027-06-10', [
    'Nos sources publiques et notre assureur convergent : un cas tous les dix ans pour une organisation comme la nôtre.',
    'Un blog cite un cas par semaine, mais il compte tous les éditeurs du monde.'], 'Note'),
  BU8: D('Cadre de la décision du 21 juin', 'Gérard Blanc, direction', '2027-06-11', [
    'Enveloppe pour ce risque : 10 000 € par an.',
    'Perte annuelle attendue après traitement : 5 000 € au plus. Perte unique : 150 000 € au plus.',
    'Je veux savoir ce qu\'on me demande, ce qui reste, et qui l\'assume.'], 'Cadrage'),
  AV8: D('Avis de sécurité : signkit', 'Centre d\'alerte', '2027-06-12', [
    'signkit, versions 0.9.0 à 0.9.4 : la clé privée reste lisible dans un fichier temporaire.',
    'Corrigé dans la version 0.9.5.'], 'Alerte'),
  MAT: D('Où en est notre gestion du risque ?', 'Marion Chevalier, RSSI', '2027-06-10', [
    'La direction a validé nos pratiques, mais la boutique et l\'Académie ne les appliquent pas encore.',
    'Objectif de l\'an prochain : une politique unique, appliquée et revue partout.'], 'Bilan'),
  EXT: D('Demande de l\'assureur', 'Courtier d\'Aurora', '2027-06-11', [
    'Merci de confirmer les mesures en place, la date du dernier test et le nom du responsable du risque.',
    'N\'envoyez pas de détail technique exploitable : votre dossier circule entre plusieurs services.'], 'Courriel'),
};

// ===================================================================== risques chiffrés : AV × EF = SLE, SLE × ARO = ALE
// truth : valeurs attendues et lignes qui les prouvent ; over : seuil franchi (ale, sle, none)
CQ.RISKS = {
  R1: { t: 'Contrôle d\'accès mobile en panne un soir de match', a: 'Recette d\'une soirée', av: 180000, ef: 25, aro: 0.5, own: ['ar', 'mb'], src: { av: ['D:FIN:2', 'D:FIN:1', 'D:ANT:2'], ef: ['D:ANT:2'], aro: ['D:JRN:2'] }, over: 'ale', osrc: ['D:POL:2'], ev: [.1, .3, .45, .7, .9], yr: [1, 3, 4, 7, 9] },
  R2: { t: 'Vol d\'une caisse de terminaux mobiles', a: 'Lot de 90 terminaux', av: 72000, ef: 10, aro: 2, own: ['mb'], src: { av: ['D:FIN:4'], ef: ['D:VOL:2'], aro: ['D:VOL:1'] }, over: 'none', osrc: ['D:POL:1', 'D:POL:2'], ev: [.05, .3, .5, .7, .9, .15, .35, .55, .75, .95, .2, .4, .6, .8, .1, .24, .45, .65, .85, .99], yr: [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10] },
  R3: { t: 'Fuite du fichier des abonnés par l\'application', a: 'Fichier de 60 000 fiches', av: 600000, ef: 40, aro: 0.05, own: ['ar'], src: { av: ['D:DPO:1'], ef: ['D:DPO:2'], aro: ['D:DPO:3'] }, over: 'sle', osrc: ['D:POL:1'], ev: [.35], yr: [6] },
  R4: { t: 'Vol de numéros de carte tapés à la main', a: 'Encaissements au guichet mobile', av: 500000, ef: 30, aro: 0.2, own: ['ar'], src: {}, over: 'ale', osrc: [], ev: [.2, .8], yr: [2, 8] },
  R5: { t: 'Vol de la clé qui signe les billets mobiles', a: 'Billetterie mobile d\'une saison', av: 400000, ef: 50, aro: 0.1, own: ['ar'], src: { av: ['D:CLE:1'], ef: ['D:CLE:2'], aro: ['D:FRE:1'] }, over: 'sle', osrc: ['D:BU8:2'], ev: [.15], yr: [5] },
  R0: { t: 'Incendie du local de charge', a: 'Local et chargeurs', av: 40000, ef: 60, aro: 0.02, own: ['mb'], src: {}, over: 'none', osrc: [], closed: 'Accepté par Mehdi Bouzid jusqu\'au 30/09/2027', ev: [], yr: [] },
};
// mesures : effet sur EF ou ARO (valeur absolue atteinte), ded = franchise d'assurance (perte supportée plafonnée)
CQ.CTRL = {
  C1: { t: 'Mode hors ligne : chaque terminal embarque la liste signée des billets', cost: 6000, eff: { R1: { ef: 5 } }, w: 'La panne arrive encore, mais les entrées continuent.' },
  C2: { t: 'Second lien réseau pour les terminaux du stade', cost: 9000, eff: { R1: { aro: 0.25 } }, w: 'Deux fois moins de pannes bloquantes.' },
  C3: { t: 'Coffres de charge fermés et comptage après chaque match', cost: 5000, eff: { R2: { aro: 0.5 } }, w: 'Un vol tous les deux ans au lieu de deux par an.' },
  C4: { t: 'Localisation et effacement à distance des terminaux', cost: 8000, eff: { R2: { ef: 8 } }, w: 'Quelques appareils retrouvés à chaque vol.' },
  C5: { t: 'Application allégée : moins de données, fiches chiffrées', cost: 5500, eff: { R3: { ef: 15 } }, w: 'Une fuite expose moins de données et coûte moins.' },
  C6: { t: 'Surveillance de l\'application 24 heures sur 24', cost: 36000, eff: { R3: { aro: 0.02 } }, w: 'Une fuite tous les cinquante ans au lieu de vingt.' },
  C7: { t: 'Assurance cyber, franchise de 40 000 €', cost: 9000, eff: { R3: { ded: 40000 } }, ins: true, w: 'Aurora supporte la franchise, l\'assureur paie le reste. La fuite reste aussi probable.' },
  C8: { t: 'Lecteurs de carte certifiés et sécurisés pour la saisie manuelle', cost: 28000, eff: { R4: { aro: 0.02 } }, w: 'Un vol tous les cinquante ans au lieu de cinq.' },
  E1: { t: 'Clé gardée dans un module matériel, signature à distance', cost: 8000, eff: { R5: { aro: 0.02 } }, w: 'La clé ne sort plus. Un vol tous les cinquante ans.' },
  E2: { t: 'Nouvelle clé chaque trimestre', cost: 1200, eff: { R5: { ef: 30 } }, w: 'Une clé volée sert moins longtemps.' },
  E3: { t: 'Assurance contre les faux billets, franchise de 100 000 €', cost: 12000, eff: { R5: { ded: 100000 } }, ins: true, w: 'La perte supportée est plafonnée, rien d\'autre ne change.' },
  E4: { t: 'Audit annuel complet de l\'éditeur', cost: 15000, eff: {}, w: 'Un rapport. Aucun effet chiffré tant que rien n\'est corrigé.' },
};
CQ.OPTS = { reduire: ['Réduire', 'mitigate'], transferer: ['Transférer ou partager', 'transfer, share'], eviter: ['Éviter', 'avoid'], accepter: ['Accepter tel quel', 'accept'] };
CQ.RENON = { valeur: 'Elle coûte plus que ce qu\'elle éviterait dans ce plan', budget: 'Elle fait dépasser l\'enveloppe', confort: 'Personne ne l\'a demandée', doublon: 'Une mesure technique suffit toujours' };
CQ.SRCWHY = { perime: 'Périmée : le contexte a changé', hors: 'Hors sujet : ce n\'est pas notre prix, notre parc ou notre cas', interet: 'Intéressée : l\'auteur vend la réponse, l\'échantillon est faible', ton: 'Ton trop familier pour un dossier' };

// ===================================================================== évaluation des mesures de sécurité (examine, interview, test)
CQ.NAT = { adm: ['Administrative', 'administrative'], tec: ['Technique', 'technical'], phy: ['Physique', 'physical'] };
CQ.FUN = { prev: ['Préventive', 'preventive'], det: ['Détective', 'detective'], cor: ['Corrective', 'corrective'], dis: ['Dissuasive', 'deterrent'], comp: ['Compensatoire', 'compensating'] };
CQ.AUD = {
  K1: { t: 'Chiffrement des terminaux', d: 'Le stockage de chaque terminal est chiffré avant sa mise en service.', nat: 'tec', fun: 'prev', ok: false, k: 0.7, pf: ['P:K1t'], own: ['sb', 'ql'] },
  K2: { t: 'Coffres de charge fermés à clé', d: 'Une armoire métallique verrouillée abrite les terminaux entre deux matchs.', nat: 'phy', fun: 'prev', ok: true, k: 0.6, pf: ['P:K2t'] },
  K3: { t: 'Lecture hebdomadaire des journaux', d: 'Une personne désignée lit les connexions à l\'application et signe un registre.', nat: 'adm', fun: 'det', ok: false, k: 0.8, pf: ['P:K3e'], own: ['sb', 'ql', 'kh'] },
  K4: { t: 'Remise en service du serveur d\'accès', d: 'Une copie du serveur est restaurée après une panne.', nat: 'tec', fun: 'cor', ok: true, k: 0.7, pf: ['P:K4t'] },
  K5: { t: 'Règle de minimisation des données', d: 'Une règle écrite limite les données demandées aux abonnés. C\'est une mesure de vie privée.', nat: 'adm', fun: 'prev', ok: false, k: 0.8, pf: ['P:K5t'], own: ['ar', 'ql', 'sb', 'kh'] },
  K6: { t: 'Panneaux « site sous vidéosurveillance »', d: 'Six panneaux visibles font renoncer une partie des voleurs.', nat: 'phy', fun: 'dis', ok: true, k: 0.95, pf: ['P:K6e'] },
  K7: { t: 'Revue des accès à l\'usine logicielle', d: 'Chaque mois, Vesperal compare les comptes de l\'outil qui fabrique l\'application à la liste de ses salariés, et signale ceux en trop.', nat: 'adm', fun: 'det', ok: false, k: 0.6, pf: ['P:K7t'], own: ['ql', 'kh', 'sb'] },
};
CQ.METH = { e: ['Examiner', 'examine'], i: ['Interroger', 'interview'], t: ['Tester', 'test'] };
CQ.PROC = {
  K1e: { h: 1, t: 'Lire la consigne de préparation des terminaux', r: 'La consigne demande de chiffrer tous les terminaux. Elle ne dit rien de leur état réel.' },
  K1i: { h: 1, t: 'Demander à Sofiane', r: '« Je les ai tous chiffrés en février. » Aucun relevé n\'est joint.' },
  K1t: { h: 3, t: 'Vérifier un échantillon de terminaux', sample: true },
  K2e: { h: 1, t: 'Lire le registre des clés', r: 'Un visa pour chacune des onze dernières soirées. Le registre ne dit pas si les terminaux sont comptés.' },
  K2t: { h: 2, t: 'Assister à la fermeture, samedi 3 avril', r: 'Fin du match à 22 h. À 22 h 24, les coffres sont fermés et les 90 terminaux comptés devant toi.' },
  K3e: { h: 1, t: 'Lire le registre des visas', r: 'Huit visas de huit semaines différentes portent la même date et la même heure : 29 mars, 8 h 02.' },
  K3i: { h: 1, t: 'Demander à l\'équipe', r: '« On les lit quand on a le temps. » Personne ne donne de date.' },
  K4e: { h: 1, t: 'Lire la procédure de restauration', r: 'La procédure tient en deux pages et annonce 45 minutes. Aucun essai n\'est mentionné.' },
  K4t: { h: 2, t: 'Restaurer le serveur sur une machine isolée', r: 'Serveur restauré et billet d\'essai validé en 41 minutes.' },
  K5e: { h: 1, t: 'Lire la notice présentée aux abonnés', r: 'La notice annonce quatre données : nom, prénom, courriel, abonnement.' },
  K5t: { h: 2, t: 'Lister les champs réellement enregistrés', r: 'La base contient aussi la date de naissance et une photo, gardées trois ans.' },
  K6e: { h: 1, t: 'Faire le tour des entrées', r: 'Six panneaux en place, lisibles, photographiés aujourd\'hui.' },
  K7e: { h: 1, t: 'Lire le compte rendu envoyé par Vesperal', r: 'Le document affirme : « revue effectuée ». Il est daté du mois dernier et ne liste aucun compte.' },
  K7i: { h: 1, t: 'Appeler Ulysse Kervella, chez Vesperal', r: '« C\'est automatique, on n\'y touche pas. »' },
  K7t: { h: 2, t: 'Comparer la liste des comptes à celle des salariés', r: 'Deux comptes actifs appartiennent à des personnes parties en janvier et en mars.' },
};

// ===================================================================== schéma de menaces (STRIDE)
CQ.STRIDE = {
  S: ['Spoofing', 'Se faire passer pour un autre', 'Authenticité'], T: ['Tampering', 'Modifier sans droit', 'Intégrité'], R: ['Repudiation', 'Nier avoir agi', 'Non-répudiation'],
  I: ['Information disclosure', 'Divulguer', 'Confidentialité'], D: ['Denial of service', 'Rendre indisponible', 'Disponibilité'], E: ['Elevation of privilege', 'Obtenir plus de droits', 'Autorisation'],
};
CQ.APPLI = { ext: 'SR', proc: 'STRIDE', store: 'TRID', flow: 'TID' };
CQ.KIND = { ext: 'Entité externe', proc: 'Traitement', store: 'Stockage', flow: 'Flux' };
CQ.ZONES = { net: 'Internet', stade: 'Réseau du stade', dmz: 'DMZ', int: 'Réseau interne', tiers: 'Prestataire' };
CQ.EL = {
  E1: { k: 'ext', t: 'Abonné', x: 80, y: 80, z: 'net' }, E2: { k: 'ext', t: 'Agent et terminal', x: 80, y: 300, z: 'stade' },
  P1: { k: 'proc', t: 'API des billets', x: 340, y: 190, z: 'dmz' }, P2: { k: 'proc', t: 'Administration', x: 600, y: 70, z: 'int' },
  S1: { k: 'store', t: 'Base des abonnés', x: 640, y: 190, z: 'int' }, S2: { k: 'store', t: 'Journal', x: 600, y: 310, z: 'int' }, X1: { k: 'ext', t: 'Paiement', x: 340, y: 360, z: 'tiers' },
  F1: { k: 'flow', t: 'Achat et connexion', a: 'E1', b: 'P1' }, F2: { k: 'flow', t: 'Validation des billets', a: 'E2', b: 'P1' }, F3: { k: 'flow', t: 'Lecture des fiches', a: 'P1', b: 'S1' },
  F4: { k: 'flow', t: 'Demande de paiement', a: 'P1', b: 'X1' }, F5: { k: 'flow', t: 'Gestion des fiches', a: 'P2', b: 'S1' }, F6: { k: 'flow', t: 'Écriture du journal', a: 'P1', b: 'S2' },
};
CQ.CARDS = {
  T1: { t: 'Un inconnu ouvre l\'application avec le mot de passe d\'un abonné, acheté sur un forum.', ok: ['E1:S', 'P1:S'] },
  T2: { t: 'Sur le réseau du stade, quelqu\'un change la réponse « billet refusé » en « billet valide » pendant son trajet.', ok: ['F2:T'] },
  T3: { t: 'Un agent a laissé entrer quarante personnes sans billet. Il affirme que ce n\'est pas lui.', ok: ['E2:R', 'P1:R'] },
  T4: { t: 'En changeant un numéro dans l\'adresse, un abonné obtient de l\'API la fiche d\'un autre.', ok: ['P1:I'] },
  T5: { t: 'La veille du derby, dix mille requêtes par seconde étouffent l\'API.', ok: ['P1:D'] },
  T6: { t: 'Un compte du support appelle une fonction réservée aux administrateurs, et le service obéit.', ok: ['P2:E'] },
  T7: { t: 'Un administrateur efface du journal les lignes qui parlent de lui.', ok: ['S2:T', 'S2:R'] },
  T8: { t: 'La copie de sauvegarde de la base part sur un disque que tout le monde peut lire.', ok: ['S1:I'] },
  T9: { t: 'La liaison avec le prestataire de paiement tombe pendant une demi-heure.', ok: ['F4:D'], acc: 'ar' },
  U1: { t: 'Chez l\'éditeur, un compte oublié modifie le code de l\'API avant sa mise en ligne.', ok: ['P1:T', 'P1:E', 'P2:T'] },
  U2: { t: 'Un billet signé avec la clé volée se fait passer pour un billet d\'Aurora.', ok: ['P1:S', 'E1:S'] },
};
CQ.MIT = {
  A1: { t: 'Second facteur à la connexion de l\'abonné', j: 4, at: ['P1', 'E1'], stop: ['T1'] },
  A2: { t: 'Terminal et API se prouvent leur identité, échange chiffré (TLS mutuel)', j: 3, at: ['F2'], stop: ['T2'] },
  A3: { t: 'Un compte par agent, chaque validation horodatée', j: 2, at: ['E2', 'P1', 'S2'], stop: ['T3'] },
  A4: { t: 'À chaque requête, vérifier que la fiche appartient au demandeur', j: 4, at: ['P1'], stop: ['T4'] },
  A5: { t: 'Limiter le nombre de requêtes par compte et par adresse', j: 3, at: ['P1', 'F1'], stop: ['T5'] },
  A6: { t: 'Vérifier le rôle sur le serveur, à chaque fonction', j: 3, at: ['P2'], stop: ['T6'] },
  A7: { t: 'Journal en ajout seul, copié hors de portée des administrateurs', j: 2, at: ['S2', 'F6'], stop: ['T7'] },
  A8: { t: 'Chiffrer les sauvegardes, garder la clé ailleurs', j: 3, at: ['S1'], stop: ['T8'] },
  B1: { t: 'N\'accepter que les adresses du siège', j: 1, at: ['P1', 'F1'], stop: ['T1', 'T4', 'T5'], kill: ['L1', 'L3'] },
  B2: { t: 'Test anti-robot à chaque validation de billet', j: 2, at: ['P1', 'F2'], stop: ['T5'], kill: ['L2'] },
  B3: { t: 'Pare-feu applicatif laissé en observation', j: 6, at: ['P1', 'F1'], stop: [] },
  B4: { t: 'Bandeau « accès réservé » sur la page d\'administration', j: 1, at: ['P2'], stop: [] },
  G1: { t: 'Deux personnes valident chaque publication, comptes revus chaque mois', j: 3, at: ['P1', 'P2'], stop: ['U1'] },
  G2: { t: 'Liste des clés retirées, contrôlée à chaque billet', j: 3, at: ['P1', 'F2'], stop: ['U2'] },
};
CQ.LEGIT = { L1: 'Un abonné achète depuis son canapé, à 23 heures', L2: 'Huit mille entrées en une heure', L3: 'Le support aide un abonné à distance' };

// ===================================================================== arbre d'attaque : OU = le moins cher, ET = la somme
CQ.TREE = {
  budget: 30, max: 2, root: { id: 'O', op: 'OU', t: 'Fabriquer de faux billets mobiles', c: [
    { id: 'A', op: 'ET', t: 'Voler la clé de signature', c: [{ id: 'a1', t: 'Entrer dans l\'usine logicielle', v: 6 }, { id: 'a2', t: 'Copier le fichier de la clé', v: 3 }] },
    { id: 'B', op: 'ET', t: 'Obtenir une signature sans la clé', c: [{ id: 'b1', t: 'Prendre le compte d\'un développeur', v: 8 }, { id: 'b2', t: 'Faire signer un lot de billets', v: 6 }] },
    { id: 'C', t: 'Casser l\'algorithme de signature', v: 9000 }] },
  def: {
    X1: { t: 'Clé dans un module matériel', add: { a2: 400 } }, X2: { t: 'Second facteur pour les développeurs', add: { b1: 25, a1: 4 } },
    X3: { t: 'Clé plus longue', add: { C: 9000 } }, X4: { t: 'Accord d\'une seconde personne pour signer un lot', add: { b2: 30 } },
    X5: { t: 'Journal des signatures relu chaque mois', add: {} }, X6: { t: 'Fichier de la clé renommé et mieux caché', add: { a2: 2 } },
  },
};

// ===================================================================== réception du lot 4
CQ.CHECKS = { seal: ['Emballage et scellé', 1], weight: ['Pesée', 2], serial: ['Numéro de série', 2], fw: ['Empreinte du micrologiciel', 5], attest: ['Preuve d\'identité au démarrage', 5], xray: ['Radiographie', 30] };
const OKU = (sn, w, seal = 'Carton intact.') => ({ seal, weight: `${w} g.`, serial: `HX20-${sn}, absent des alertes du fabricant.`, fw: 'Empreinte 9f3c…a71e.', attest: 'Identité prouvée par la puce. Démarrage conforme.', xray: 'Carte mère, batterie, lecteur. Rien d\'autre.' });
CQ.UNITS = {
  U1: { v: 'auth', c: OKU('204411', 412) },
  U2: { v: 'auth', c: OKU('204412', 413, 'Carton ouvert puis refermé par la douane, procès-verbal joint.') },
  U3: { v: 'cf', pf: ['serial', 'attest'], c: { seal: 'Carton intact.', weight: '396 g.', serial: 'HX20-118842.', fw: 'Empreinte 9f3c…a71e.', attest: 'Aucune réponse : la puce ne contient pas de racine de confiance.', xray: 'Carte mère différente, soudures irrégulières.' } },
  U4: { v: 'cf', pf: ['serial', 'attest'], c: { seal: 'Carton intact.', weight: '397 g.', serial: 'HX20-118842.', fw: 'Empreinte 9f3c…a71e.', attest: 'Aucune réponse : la puce ne contient pas de racine de confiance.', xray: 'Carte mère différente, soudures irrégulières.' } },
  U5: { v: 'alt', pf: ['fw', 'attest'], c: { seal: 'Carton intact, étiquette S-9020.', weight: '412 g.', serial: 'HX20-204415, absent des alertes du fabricant.', fw: 'Empreinte 41d0…c7b9.', attest: 'Identité prouvée par la puce, mais le démarrage mesuré n\'est pas celui du fabricant.', xray: 'Carte mère, batterie, lecteur. Rien d\'autre.' } },
  U6: { v: 'auth', c: OKU('204416', 411, 'Carton intact, étiquette S-9020.') },
  U7: { v: 'imp', pf: ['xray'], c: { seal: 'Carton intact, étiquette S-9020.', weight: '427 g.', serial: 'HX20-204417, absent des alertes du fabricant.', fw: 'Empreinte 9f3c…a71e.', attest: 'Identité prouvée par la puce. Démarrage conforme.', xray: 'Une carte fine avec antenne est soudée entre le clavier et la carte mère.' } },
  U8: { v: 'auth', c: OKU('204418', 413, 'Carton intact, étiquette S-9020.') },
};
CQ.VERD = { auth: ['Authentique', 'genuine'], cf: ['Contrefaçon', 'counterfeit'], alt: ['Logiciel altéré', 'product tampering'], imp: ['Implant matériel', 'implant'] };
CQ.STEPS = { usine: 'À l\'usine du fabricant', second: 'Chez le second fournisseur du revendeur', transit: 'Pendant l\'arrêt dans l\'entrepôt de transit', stade: 'Après la livraison, au stade' };
CQ.LOTACT = {
  q30: { t: 'Mettre les 30 terminaux du lot en quarantaine', good: 1 }, q4: { t: 'Isoler seulement les appareils prouvés mauvais, distribuer les autres', bad: 'Seuls 8 terminaux sur 30 ont été examinés : les autres ont suivi les mêmes chemins.' },
  off: { t: 'Interdire toute connexion du lot aux réseaux d\'Aurora', good: 1 }, hal: { t: 'Prévenir le fabricant et suivre sa consigne de conservation', good: 1 },
  int: { t: 'Prévenir Karim Haddad et Mehdi Bouzid', good: 1 }, ret: { t: 'Renvoyer le lot au revendeur pour échange', bad: 'Les appareils sont des preuves. Le revendeur est aussi une piste.' },
  fla: { t: 'Réinstaller le micrologiciel officiel sur tous les appareils', bad: 'Cela efface le logiciel altéré et ne retire ni la contrefaçon ni l\'implant.' },
};

// ===================================================================== règle fournisseurs
CQ.FLAGS = { acces: 'Son produit commande les entrées du stade', si: 'Il se connecte à notre système', perso: 'Il traite des données personnelles', dep: 'Son contrat dépasse 50 000 € par an', badge: 'Ses salariés entrent dans nos locaux', loc: 'Il est installé dans la région' };
CQ.TIERS = { crit: ['Critique', 'critical'], imp: ['Important', 'important'], cour: ['Courant', 'low'] };
CQ.REQS = {
  sbom: { t: 'Nomenclature logicielle (SBOM) à chaque version', o: [[0, 'Non demandée'], [1, 'Exigée']] },
  prov: { t: 'Provenance vérifiable du matériel', o: [[0, 'Non demandée'], [1, 'Exigée']] },
  notif: { t: 'Prévenir Aurora d\'un incident', o: [[0, 'Aucun délai'], [240, 'Sous 10 jours'], [72, 'Sous 72 heures'], [24, 'Sous 24 heures']], low: 1 },
  eval: { t: 'Preuve de sécurité', o: [[0, 'Aucune'], [1, 'Auto-évaluation'], [2, 'Preuve d\'un tiers : test, audit ou certificat'], [3, 'Certificat ISO/IEC 27001 obligatoire']] },
  patch: { t: 'Corriger une faille grave', o: [[0, 'Aucun délai'], [90, 'Sous 90 jours'], [30, 'Sous 30 jours'], [7, 'Sous 7 jours']], low: 1 },
  gtr: { t: 'Remettre le service en marche', o: [[0, 'Aucun délai'], [48, 'Sous 48 heures'], [8, 'Sous 8 heures'], [2, 'Sous 2 heures']], low: 1 },
  st: { t: 'Liste des sous-traitants tenue à jour', o: [[0, 'Non demandée'], [1, 'Exigée']] },
  audit: { t: 'Droit d\'audit inscrit au contrat', o: [[0, 'Non demandé'], [1, 'Exigé']] },
  ass: { t: 'Attestation d\'assurance', o: [[0, 'Non demandée'], [1, 'Exigée']] },
};
CQ.SUP = {
  F1: { t: 'Halden Électronique', d: 'Fabrique les terminaux', f: ['acces', 'dep'], h: { sbom: 1, prov: 1, notif: 24, eval: 3, patch: 7, gtr: 2, st: 1, audit: 1, ass: 1 }, keep: true },
  F2: { t: 'Comptoir du Terminal', d: 'Revend les terminaux', f: ['acces', 'dep', 'loc'], h: { sbom: 0, prov: 0, notif: 0, eval: 1, patch: 0, gtr: 8, st: 0, audit: 0, ass: 1 }, keep: false, why: 'Il ne prouve pas d\'où viennent ses appareils : le lot 4 l\'a montré.' },
  F3: { t: 'Vesperal', d: 'Développe l\'application mobile', f: ['si', 'perso', 'dep'], h: { sbom: 1, prov: 9, notif: 24, eval: 2, patch: 7, gtr: 2, st: 1, audit: 1, ass: 1 }, keep: true },
  F4: { t: 'Plume et Carton', d: 'Imprime les affiches', f: ['loc'], h: { sbom: 9, prov: 9, notif: 0, eval: 0, patch: 9, gtr: 0, st: 0, audit: 0, ass: 1 }, keep: true },
  F5: { t: 'Gobelets du Nord', d: 'Fournit les gobelets', f: ['dep'], h: { sbom: 9, prov: 9, notif: 0, eval: 0, patch: 9, gtr: 0, st: 0, audit: 0, ass: 1 }, keep: true },
  F6: { t: 'Agence Marée', d: 'Envoie les lettres d\'information aux abonnés', f: ['perso'], h: { sbom: 0, prov: 9, notif: 240, eval: 0, patch: 90, gtr: 48, st: 0, audit: 0, ass: 1 }, keep: false, why: 'Elle a le fichier des abonnés et nous préviendrait dix jours après une fuite.' },
  F7: { t: 'Portic Services', d: 'Dépanne les portiques à distance', f: ['si', 'acces', 'badge'], h: { sbom: 0, prov: 1, notif: 72, eval: 1, patch: 90, gtr: 48, st: 1, audit: 1, ass: 1 }, keep: false, why: 'Il est connecté en permanence aux entrées, corrige en 90 jours et répare en deux jours.' },
  F8: { t: 'Kiosque', d: 'Gère le programme de fidélité', f: ['perso'], h: { sbom: 1, prov: 9, notif: 24, eval: 1, patch: 30, gtr: 8, st: 1, audit: 1, ass: 1 }, keep: true },
  F9: { t: 'Net et Clair', d: 'Nettoie les bureaux et le stade', f: ['badge', 'loc'], h: { sbom: 9, prov: 9, notif: 0, eval: 0, patch: 9, gtr: 0, st: 0, audit: 0, ass: 1 }, keep: true },
};

// ===================================================================== nomenclatures logicielles et crise
const cpt = (n, v, h, sup) => ({ n, v, h, sup });
CQ.PROD = {
  V1: { t: 'Terminaux HX-20, version 5.2.1', by: 'Halden Électronique', want: 'aff', pf: ['S:V1:3'], c: [cpt('hx-scanui', '5.2.1', '77ab…10ce', 'Halden'), cpt('tinytls', '3.6.2', '0be2…4d19', 'Projet TinyTLS'), cpt('libqrdec', '2.3.5', 'c4e1…88b2', 'inclus dans hx-scanui')] },
  V2: { t: 'Application Aurora Stade, version 4.8', by: 'Vesperal', want: 'cor', pf: ['S:V2:2'], c: [cpt('vesp-core', '4.8.0', '9d10…e2f7', 'Vesperal'), cpt('libqrdec', '2.3.9', '5a7c…01dd', 'Projet QRDec'), cpt('mapview', '11.2.0', 'e6f0…93ab', 'Projet MapView')] },
  V3: { t: 'Bornes de la boutique, version 2.1', by: 'Aurora, équipe interne', want: 'aff', pf: ['S:V3:2'], c: [cpt('borne-ui', '2.1.4', 'aa03…7e55', 'Aurora'), cpt('lecteur-maison', '1.0', 'c4e1…88b2', 'copie renommée en 2025'), cpt('sqlite-mini', '3.45.1', '31f9…c0a4', 'Projet SQLite Mini')] },
  V4: { t: 'Portiques des entrées sud', by: 'Portic Services', want: 'inc', pf: ['S:V4:0'], c: [], none: 'Aucune nomenclature fournie. Le fournisseur n\'a jamais répondu à la demande de mars.' },
  V5: { t: 'Billetterie en ligne', by: 'Aurora, équipe interne', want: 'abs', pf: ['S:V5:2'], c: [cpt('billet-web', '7.3.0', '20c8…5b61', 'Aurora'), cpt('libqrgen', '1.9.2', 'f1e4…77c0', 'dessine les QR codes, ne les lit pas'), cpt('postgres-client', '17.4', '8842…d3e9', 'Projet PostgreSQL')] },
  V6: { t: 'Écrans d\'affichage du stade', by: 'Ondalis', want: 'nex', pf: ['S:V6:3', 'S:V6:2'], c: [cpt('ecran-player', '3.0.7', '6d2b…a9f1', 'Ondalis'), cpt('libqrdec', '2.3.5', 'c4e1…88b2', 'module désactivé à la fabrication')], vex: 'Avis d\'exploitabilité (VEX) signé par Ondalis : « non affecté, le code vulnérable n\'est jamais exécuté ».' },
  V7: { t: 'Application Aurora Stade, version 5.0 (candidate)', by: 'Vesperal', want: 'aff', pf: ['S:V7:2'], c: [cpt('vesp-core', '5.0.0', '4b1e…c8a0', 'Vesperal'), cpt('signkit', '0.9.3', '19fd…6a2e', 'inclus dans vesp-core'), cpt('libqrdec', '2.4.1', '7ce0…b31f', 'Projet QRDec')] },
  V8: { t: 'Terminaux HX-20, version 5.3.0', by: 'Halden Électronique', want: 'abs', pf: ['S:V8:2', 'S:V8:3'], c: [cpt('hx-scanui', '5.3.0', 'd5a2…0f94', 'Halden'), cpt('libqrdec', '2.3.8', '6612…ae07', 'inclus dans hx-scanui'), cpt('hx-verify', '2.0.1', '90bb…37d8', 'vérifie les billets, ne signe rien')] },
};
CQ.PST = { aff: 'Affecté', cor: 'Présent, déjà corrigé', nex: 'Présent, non exploitable', abs: 'Composant absent', inc: 'Inconnu : à demander' };
const T0 = 18 * 60 + 10; // vendredi 28 mai 2027, 18 h 10
CQ.NIGHT = 890; CQ.DOORS = 1460; // minutes après l'alerte : samedi 9 h, samedi 18 h 30
CQ.clock = m => { const a = T0 + m; const d = Math.floor(a / 1440); return `${d ? 'samedi' : 'vendredi'} ${Math.floor((a % 1440) / 60)} h ${p2(a % 60)}`; };
CQ.CRI = {
  kar: { t: 'Appeler Karim Haddad et Antoine Renaud', m: 10, r: 'Karim ouvre la cellule de crise. Antoine prépare un plan pour les entrées.' },
  cont: { t: 'Désactiver la lecture des QR codes de type E sur les 90 terminaux', m: 25, r: 'Les billets d\'Aurora passent toujours. Un QR code piégé n\'est plus lu.' },
  borne: { t: 'Arrêter les bornes de la boutique jusqu\'au correctif', m: 10, r: 'Sonia vend au comptoir ce week-end. La boutique perd un peu de confort, pas ses ventes.' },
  port: { t: 'Passer les portiques sud en ouverture manuelle, coupés du réseau', m: 20, r: 'Quatre agents de plus au sud. Mehdi confirme les effectifs.' },
  log: { t: 'Copier les journaux des terminaux et des bornes', m: 15, r: 'Journaux copiés et scellés. Aucun QR code de type E lu depuis trente jours.' },
  hal: { t: 'Demander à Halden la date du correctif', m: 15, r: 'Solveig Arnal confirme : version 5.2.2, avec libqrdec 2.3.8, livrée samedi à 9 h.' },
  tou: { t: 'Demander par écrit à Portic Services la liste de ses composants', m: 10, r: 'Message envoyé avec accusé de réception. Réponse promise lundi.' },
  nor: { t: 'Faire le point avec Nora Belkacem', m: 10, r: 'Aucun signe de violation de données. Nora consigne l\'analyse, il n\'y a rien à notifier à ce stade.' },
  pil: { t: 'Installer le correctif sur cinq terminaux et valider cent billets d\'essai', m: 40, need: ['hal'], after: 890, r: 'Cent billets validés, aucun rejet.' },
  dep: { t: 'Installer le correctif sur les 85 autres terminaux', m: 120, need: ['pil'], r: 'Les 90 terminaux sont en version 5.2.2.' },
  dir: { t: 'Installer le correctif sur les 90 terminaux d\'un coup', m: 120, need: ['hal'], after: 890, bad: 'Aucun essai avant le soir du match : si le correctif est défectueux, plus aucun terminal ne marche.' },
  com: { t: 'Publier « nos terminaux ont été piratés »', m: 10, bad: 'Aucun piratage n\'est établi. Le message affole les abonnés et trompe la presse.' },
  ouv: { t: 'Supprimer le contrôle des billets demain soir', m: 5, bad: 'Des milliers de personnes sans billet pourraient entrer : la sécurité des personnes passe avant tout.' },
  ann: { t: 'Reporter le match', m: 30, bad: 'Un contournement simple existe et les billets passent. La réponse coûte bien plus que le risque.' },
};

// ===================================================================== indicateurs de risque et rapport
CQ.KRI = {
  I1: { t: 'Terminaux sans mise à jour depuis 30 jours', v: [2, 3, 2, 4, 3, 5, 4, 7, 12, 19, 28, 41], inc: 10, w: 'Panne générale d\'une vieille version' },
  I2: { t: 'Comptes actifs de personnes parties, chez les fournisseurs', v: [0, 0, 1, 0, 1, 1, 0, 1, 2, 3, 4, 4], inc: 10, w: 'Un ancien compte sert à modifier l\'application' },
  I3: { t: 'Jours de retard moyens des correctifs des fournisseurs', v: [4, 6, 5, 7, 6, 8, 7, 11, 15, 22, 30, 33], inc: 10, w: 'Une faille connue est exploitée' },
  I4: { t: 'Billets vendus', v: [8100, 7900, 9200, 8800, 9100, 4000, 3900, 10200, 9800, 9900, 10400, 9700], inc: -1, w: 'Aucun : c\'est un indicateur d\'activité' },
};
CQ.REP = {
  ale: 'Perte annuelle attendue avant et après, avec les sources', ask: 'La décision demandée, son montant et sa date', res: 'Le risque restant et le nom de la personne qui l\'assume', kri: 'Trois indicateurs de risque et leurs seuils',
  mes: 'Les mesures en place et la date du dernier essai', own: 'Le nom du responsable du risque', vul: 'Le numéro de version vulnérable et la façon de l\'exploiter', cvss: 'La liste des 214 failles avec leur score', sup: 'Le nom des salariés de Vesperal dont le compte est resté ouvert',
};
CQ.REPW = { int: { need: ['ale', 'ask', 'res'], ok: ['ale', 'ask', 'res', 'kri', 'own', 'mes'] }, ext: { need: ['mes', 'own'], ok: ['mes', 'own', 'res'] } };
CQ.MATU = { 1: ['Partiel', 'Partial'], 2: ['Informé par le risque', 'Risk Informed'], 3: ['Reproductible', 'Repeatable'], 4: ['Adaptatif', 'Adaptive'] };

// ===================================================================== scénarios : ce que contient chaque mission
CQ.SC = {
  'cisrisque-1': { today: '2027-03-08', pages: ['home', 'risques', 'pieces', 'journal'], docs: ['POL', 'FIN', 'ANT', 'JRN', 'VOL', 'CAT', 'DPO', 'VES', 'OLD'], risks: ['R1', 'R2', 'R3', 'R0'], src: { CAT: 'hors', VES: 'interet', OLD: 'perime' }, lim: { sle: 150000, ale: 20000 }, t: 'Chiffrer trois risques du stade mobile' },
  'cisrisque-2': { today: '2027-03-22', pages: ['home', 'plan', 'rejeu', 'pieces', 'journal'], docs: ['BUD', 'ASS', 'MAN', 'POL'], risks: ['R1', 'R2', 'R3', 'R4'], given: true, ctrl: ['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8'], budget: 20000, target: 15000, lim: { sle: 150000, ale: 20000 }, avoid: { R4: 4000 }, t: 'Composer le plan de la saison' },
  'cisrisque-3': { today: '2027-04-05', pages: ['home', 'audit', 'pieces', 'journal'], docs: ['REF'], aud: ['K1', 'K2', 'K3', 'K4', 'K5', 'K6'], hours: 12, base: 64000, t: 'Évaluer six mesures de sécurité' },
  'cisrisque-4': { today: '2027-04-14', pages: ['home', 'schema', 'pieces', 'journal'], docs: ['ARC', 'USA'], cards: ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9'], mit: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'B1', 'B2', 'B3', 'B4'], days: 25, t: 'Modéliser les menaces de l\'application' },
  'cisrisque-5': { today: '2027-04-23', pages: ['home', 'lot', 'pieces', 'journal'], docs: ['FAC', 'TRA', 'HAL'], t: 'Enquêter sur le lot 4' },
  'cisrisque-6': { today: '2027-05-05', pages: ['home', 'regle', 'pieces', 'journal'], docs: ['BES', 'RGP', 'ACH'], t: 'Écrire la règle des fournisseurs' },
  'cisrisque-7': { today: '2027-05-28', pages: ['home', 'crise', 'nomen', 'pieces', 'journal'], docs: ['AVI', 'CON'], prod: ['V1', 'V2', 'V3', 'V4', 'V5', 'V6'], find: 'libqrdec', t: 'Répondre à l\'alerte libqrdec' },
  'cisrisque-8': { today: '2027-06-14', pages: ['home', 'risques', 'plan', 'rejeu', 'audit', 'schema', 'arbre', 'nomen', 'suivi', 'rapport', 'pieces', 'journal'], docs: ['CLE', 'FRE', 'BU8', 'AV8', 'MAT', 'EXT'], risks: ['R5'], ctrl: ['E1', 'E2', 'E3', 'E4'], budget: 10000, target: 5000, lim: { sle: 150000, ale: 5000 }, aud: ['K7'], hours: 3, base: 20000, cards: ['U1', 'U2'], mit: ['G1', 'G2', 'B1', 'B2', 'B3', 'B4'], days: 7, prod: ['V7', 'V8'], find: 'signkit', kri: ['I1', 'I2', 'I3', 'I4'], t: 'Décider avant l\'ouverture des ventes' },
};
[CQ.DOCS, CQ.CTRL, CQ.FLAGS, CQ.CRI, CQ.SUP].forEach(frAll);
CQ.sc = L => CQ.SC[L.lab] || CQ.SC['cisrisque-1'];

// ===================================================================== état initial, sauvegarde
CQ.createLab = spec => {
  const id = (spec && spec.id) || 'cisrisque-1'; const sc = CQ.SC[id] || CQ.SC['cisrisque-1'];
  const L = { v: 1, lab: id, today: sc.today, hand: null, pf: {}, risks: {}, src: {}, ctrl: [], renon: {}, opt: {}, acc: {}, replay: null, aud: { runs: {}, order: [], sample: { k: 'equipe', n: 5 }, ctl: {}, fix: {}, credit: {} }, dfd: { zone: {}, cards: {}, mit: [], acc: {}, replay: null }, tree: [], lot: { runs: {}, v: {}, orig: {}, acts: [], sealed: {} }, pol: { flag: {}, req: { crit: {}, imp: {}, cour: {} }, rev: {}, replay: null }, cri: { t: 0, done: [] }, st: {}, kri: {}, rep: { int: [], ext: [], mat: null, sent: null }, log: [], ui: { route: 'home' } };
  (sc.risks || []).forEach(r => { const R = CQ.RISKS[r]; L.risks[r] = sc.given || R.closed ? { av: R.av, ef: R.ef, aro: R.aro, over: null } : { av: null, ef: null, aro: null, over: null }; });
  (sc.aud || []).forEach(k => { L.aud.ctl[k] = { nat: '', fun: '', concl: '' }; L.aud.credit[k] = true; });
  Object.keys(CQ.FLAGS).forEach(f => { L.pol.flag[f] = 'cour'; });
  if (id === 'cisrisque-8') Object.keys(CQ.EL).forEach(e => { if (CQ.EL[e].z) L.dfd.zone[e] = CQ.EL[e].z; });
  ['crit', 'imp', 'cour'].forEach(t => { Object.keys(CQ.REQS).forEach(r => { L.pol.req[t][r] = 0; }); L.pol.rev[t] = 0; });
  return L;
};
CQ.snapshot = L => JSON.stringify(Object.assign({}, L, { ui: { route: (L.ui && L.ui.route) || 'home' } }));
CQ.restore = (spec, json) => { const L = typeof json === 'string' ? JSON.parse(json) : clone(json); L.ui = L.ui || { route: 'home' }; return L; };

// ===================================================================== calculs
const calc = (v) => { const ok = v && ['av', 'ef', 'aro'].every(k => typeof v[k] === 'number' && !isNaN(v[k])); const sle = v && typeof v.av === 'number' && typeof v.ef === 'number' ? v.av * v.ef / 100 : null; return { ok, sle, ale: ok ? sle * v.aro : null }; };
CQ.calc = calc;
/* Risque après une liste de mesures : la meilleure valeur de chaque facteur l'emporte ; l'assurance plafonne la perte supportée. */
CQ.after = (L, id, list = L.ctrl) => {
  const b = L.risks[id]; if (!b) return null; if (L.opt[id] === 'eviter') return { av: b.av, ef: 0, aro: 0, sle: 0, ale: 0, avoided: true };
  let { av, ef, aro } = b; let ded = null;
  list.forEach(c => { const e = CQ.CTRL[c].eff[id]; if (!e) return; if (e.ef != null) ef = Math.min(ef, e.ef); if (e.aro != null) aro = Math.min(aro, e.aro); if (e.ded != null) ded = e.ded; });
  const full = av * ef / 100; const sle = ded != null ? Math.min(full, ded) : full; return { av, ef, aro, ded, full, sle, ale: sle * aro };
};
const totalAle = (L, list) => Object.keys(L.risks).filter(r => !CQ.RISKS[r].closed).reduce((s, r) => s + (CQ.after(L, r, list).ale || 0), 0);
CQ.totalAle = (L, list = L.ctrl) => totalAle(L, list);
CQ.cost = (L, list = L.ctrl) => list.reduce((s, c) => s + CQ.CTRL[c].cost, 0);
/* Valeur d'une mesure DANS le plan : perte annuelle sans elle, moins perte annuelle avec elle, moins son coût annuel. */
CQ.value = (L, c) => { const without = L.ctrl.filter(x => x !== c); const withC = without.concat(c); const gain = totalAle(L, without) - totalAle(L, withC); return { gain, cost: CQ.CTRL[c].cost, val: gain - CQ.CTRL[c].cost }; };
CQ.renonOk = (L, c) => { const why = L.renon[c]; if (why === 'valeur') return CQ.value(L, c).val < 0; if (why === 'budget') return CQ.cost(L) + CQ.CTRL[c].cost > CQ.sc(L).budget; return false; };
CQ.sig = L => JSON.stringify([L.ctrl.slice().sort(), Object.entries(L.opt).filter(x => x[1] === 'eviter').map(x => x[0]).sort(), Object.values(L.risks).map(r => [r.av, r.ef, r.aro])]);
/* Rejeu de dix années : un tirage écrit d'avance, le même avec et sans le plan. Un événement évité est celui dont le tirage dépasse la nouvelle fréquence. */
CQ.years = (L, list) => {
  const rows = Array.from({ length: 10 }, (_, i) => ({ y: i + 1, ev: [], sum: 0 }));
  Object.keys(L.risks).forEach(r => { const R = CQ.RISKS[r], b = L.risks[r]; if (!calc(b).ok) return; const x = list ? CQ.after(L, r, list) : Object.assign({}, b, calc(b)); const ratio = b.aro ? x.aro / b.aro : 0;
    R.ev.forEach((u, i) => { if (u <= ratio) { const w = rows[R.yr[i] - 1]; w.ev.push([r, x.sle]); w.sum += x.sle; } }); });
  return { rows, total: rows.reduce((s, w) => s + w.sum, 0) };
};
// ---- audit
CQ.hours = L => L.aud.order.reduce((s, p) => s + L.aud.runs[p].h, 0);
CQ.residual = L => (CQ.sc(L).aud || []).reduce((x, k) => x * (L.aud.credit[k] ? CQ.AUD[k].k : 1), CQ.sc(L).base || 0);
// ---- schéma
CQ.zoneOf = (L, el) => L.dfd.zone[el] || null;
CQ.crossing = (L, f) => { const e = CQ.EL[f]; const a = CQ.zoneOf(L, e.a), b = CQ.zoneOf(L, e.b); return !!a && !!b && a !== b; };
CQ.cardOk = (L, c) => { const p = L.dfd.cards[c]; return !!p && CQ.CARDS[c].ok.includes(p.el + ':' + p.l); };
CQ.stopped = (L, c) => L.dfd.mit.some(m => CQ.MIT[m.id].stop.includes(c) && CQ.MIT[m.id].at.includes(m.el));
CQ.legitOk = (L, k) => !L.dfd.mit.some(m => (CQ.MIT[m.id].kill || []).includes(k) && CQ.MIT[m.id].at.includes(m.el));
CQ.days = L => L.dfd.mit.reduce((s, m) => s + CQ.MIT[m.id].j, 0);
CQ.dfdSig = L => JSON.stringify([L.dfd.mit, L.dfd.cards, L.dfd.zone]);
// ---- arbre
CQ.leaf = (L, n) => n.v + L.tree.reduce((s, x) => s + (CQ.TREE.def[x].add[n.id] || 0), 0);
CQ.node = (L, n) => (!n.c ? CQ.leaf(L, n) : n.op === 'ET' ? n.c.reduce((s, c) => s + CQ.node(L, c), 0) : Math.min(...n.c.map(c => CQ.node(L, c))));
CQ.cheapest = (L, n = CQ.TREE.root) => { if (!n.c) return [n.id]; if (n.op === 'ET') return [n.id].concat(...n.c.map(c => CQ.cheapest(L, c))); const m = Math.min(...n.c.map(c => CQ.node(L, c))); return [n.id].concat(CQ.cheapest(L, n.c.find(c => CQ.node(L, c) === m))); };
// ---- fournisseurs
const RANK = { crit: 2, imp: 1, cour: 0 };
CQ.tier = (L, s) => CQ.SUP[s].f.reduce((t, f) => (RANK[L.pol.flag[f]] > RANK[t] ? L.pol.flag[f] : t), 'cour');
CQ.meets = (req, want, has) => { if (!want) return true; if (has === 9) return true; const R = CQ.REQS[req]; return R.low ? has > 0 && has <= want : has >= want; };
CQ.judge = (L, s) => { const t = CQ.tier(L, s), rq = L.pol.req[t]; const miss = Object.keys(CQ.REQS).filter(r => !CQ.meets(r, rq[r], CQ.SUP[s].h[r])); return { t, miss, keep: !miss.length }; };
CQ.polSig = L => JSON.stringify([L.pol.flag, L.pol.req]);
CQ.nReq = (L, t) => Object.values(L.pol.req[t]).filter(Boolean).length;
// ---- crise
CQ.did = (L, a) => L.cri.done.find(x => x.a === a) || null;
// ---- indicateurs : premier mois où le seuil est atteint
CQ.alertAt = (k, thr) => CQ.KRI[k].v.findIndex(v => v >= thr);
CQ.kriState = (L, k) => { const s = L.kri[k]; const K = CQ.KRI[k]; if (!s) return 'vide'; if (s.off) return K.inc < 0 ? 'ok' : 'perdu'; if (K.inc < 0) return 'inutile'; const i = CQ.alertAt(k, s.thr); if (i < 0 || i >= K.inc) return 'tard'; if (i < 7) return 'faux'; if (i > 8) return 'tard'; return 'ok'; };

// ===================================================================== avancement du dossier : ce qui manque, jamais ce qui est faux
const filled = (n, tot) => ({ n, tot, ok: n >= tot });
CQ.progress = L => {
  const sc = CQ.sc(L), P = sc.pages, out = []; const add = (go, t, n, tot) => out.push(Object.assign({ go, t }, filled(n, tot)));
  const open = Object.keys(L.risks).filter(r => !CQ.RISKS[r].closed); const cnt = f => f.filter(Boolean).length;
  if (P.includes('risques')) {
    add('risques', 'Valeurs, parts perdues et fréquences saisies', cnt(open.flatMap(r => ['av', 'ef', 'aro'].map(f => L.risks[r][f] != null))), open.length * 3);
    add('risques', 'Preuves posées sur les chiffres', cnt(open.flatMap(r => ['av', 'ef', 'aro'].map(f => L.pf[`risk|${r}|${f}`]))), open.length * 3);
    add('risques', 'Risques comparés aux seuils', cnt(open.map(r => L.risks[r].over)), open.length);
  }
  if (P.includes('plan')) {
    const keep = open.filter(r => L.opt[r] !== 'eviter'); add('plan', 'Risques avec une décision', cnt(open.map(r => L.opt[r])), open.length);
    add('plan', 'Mesures retenues ou écartées par écrit', cnt(sc.ctrl.map(c => L.ctrl.includes(c) || L.renon[c])), sc.ctrl.length); add('plan', 'Risques restants acceptés', cnt(keep.map(r => L.acc[r])), keep.length);
    add('rejeu', 'Rejeu à jour sur ce plan', L.replay && L.replay === CQ.sig(L) ? 1 : 0, 1);
  }
  if (P.includes('audit')) {
    add('audit', 'Mesures classées par nature et fonction', cnt(sc.aud.flatMap(k => [L.aud.ctl[k].nat, L.aud.ctl[k].fun])), sc.aud.length * 2);
    add('audit', 'Conclusions appuyées sur un constat', cnt(sc.aud.map(k => L.aud.ctl[k].concl && L.pf['aud|' + k])), sc.aud.length);
  }
  if (P.includes('schema')) {
    if (L.lab !== 'cisrisque-8') add('schema', 'Éléments rangés dans une zone', Object.keys(L.dfd.zone).length, Object.keys(CQ.EL).filter(e => CQ.EL[e].k !== 'flow').length);
    add('schema', 'Menaces posées sur le schéma', Object.keys(L.dfd.cards).length, sc.cards.length); add('schema', 'Rejeu à jour sur ce schéma', L.dfd.replay && L.dfd.replay === CQ.dfdSig(L) ? 1 : 0, 1);
  }
  if (P.includes('arbre')) add('arbre', 'Mesures choisies sur l\'arbre d\'attaque', L.tree.length, CQ.TREE.max);
  if (P.includes('lot')) {
    add('lot', 'Appareils avec un verdict et une preuve', cnt(Object.keys(CQ.UNITS).map(u => L.lot.v[u] && L.pf['lot|' + u])), Object.keys(CQ.UNITS).length);
    add('lot', 'Origines établies avec une preuve', cnt(['cf', 'imp'].map(k => L.lot.orig[k] && L.pf['orig|' + k])), 2); add('lot', 'Décisions prises sur le lot', Math.min(L.lot.acts.length, 4), 4);
  }
  if (P.includes('regle')) {
    add('regle', 'Rythmes de contrôle fixés', cnt(['crit', 'imp', 'cour'].map(t => L.pol.rev[t])), 3); add('regle', 'Délais justifiés par une pièce', cnt(['notif', 'gtr'].map(r => L.pf['pol|' + r])), 2);
    add('regle', 'Règle essayée dans sa version actuelle', L.pol.replay && L.pol.replay === CQ.polSig(L) ? 1 : 0, 1);
  }
  if (P.includes('nomen')) add('nomen', 'Produits qualifiés avec une preuve', cnt(sc.prod.map(p => L.st[p] && L.pf['st|' + p])), sc.prod.length);
  if (P.includes('suivi')) add('suivi', 'Indicateurs réglés ou écartés', cnt(sc.kri.map(k => L.kri[k])), sc.kri.length);
  if (P.includes('rapport')) { add('rapport', 'Niveau de maturité choisi et prouvé', L.rep.mat && L.pf['rep|mat'] ? 1 : 0, 1); add('rapport', 'Envois remis', L.rep.sent ? 1 : 0, 1); }
  return out;
};
/* Où une ligne a-t-elle servi ? Affiché dans la pièce, pour retrouver ce que chaque phrase soutient. */
CQ.usedBy = (L, ref) => Object.keys(L.pf).filter(s => L.pf[s] === ref).length;

// ===================================================================== preuves : libellé et validité d'une ligne prise en main
CQ.ref = (L, ref) => {
  const [k, a, b] = String(ref || '').split(':');
  if (k === 'D') { const d = CQ.DOCS[a]; if (!d || !CQ.sc(L).docs.includes(a) || !d.lines[+b - 1]) return null; return { from: d.t, t: d.lines[+b - 1] }; }
  if (k === 'P') { const r = L.aud.runs[a]; return r ? { from: `Constat : ${CQ.PROC[a].t}`, t: r.r } : null; }
  if (k === 'U') { const u = CQ.UNITS[a]; return u && (L.lot.runs[a] || []).includes(b) ? { from: `${a}, ${CQ.CHECKS[b][0].toLowerCase()}`, t: u.c[b] } : null; }
  if (k === 'S') { const p = CQ.PROD[a]; if (!p || !(CQ.sc(L).prod || []).includes(a)) return null; const i = +b; if (i === 0) return p.none ? { from: p.t, t: p.none } : null; if (p.c[i - 1]) { const c = p.c[i - 1]; return { from: p.t, t: `${c.n} ${c.v}, empreinte ${c.h}, ${c.sup}` }; } if (p.vex && i === p.c.length + 1) return { from: p.t, t: p.vex }; return null; }
  return null;
};
CQ.has = (L, slot, list) => !!L.pf[slot] && list.includes(L.pf[slot]);

// ===================================================================== actions
const A = {};
const log = (L, op, msg) => { L.log.push({ d: L.today, op, msg }); if (L.log.length > 120) L.log.shift(); };
const inSc = (L, k, id, m) => { if (!(CQ.sc(L)[k] || []).includes(id)) err(m || 'Élément absent de ce dossier.'); };

A['hand.take'] = (L, { ref }) => { if (!CQ.ref(L, ref)) err('Cette ligne n\'est pas disponible.'); L.hand = L.hand === ref ? null : ref; return L.hand; };
A['hand.drop'] = L => { L.hand = null; };
A['proof.set'] = (L, { slot }) => { if (!L.hand) err('Prends d\'abord une ligne dans une pièce, puis pose-la ici.'); if (!CQ.ref(L, L.hand)) { L.hand = null; err('Cette ligne n\'est plus disponible.'); } L.pf[slot] = L.hand; log(L, 'preuve', `Preuve posée : ${CQ.ref(L, L.hand).from}`); L.hand = null; };
A['proof.del'] = (L, { slot }) => { delete L.pf[slot]; };

A['risk.set'] = (L, { id, f, v }) => {
  inSc(L, 'risks', id); if (CQ.RISKS[id].closed) err('Ce risque est accepté jusqu\'en septembre : il n\'est pas à revoir.'); if (CQ.sc(L).given) err('Les chiffres de ce dossier sont déjà validés.');
  if (String(v).trim() === '') { L.risks[id][f] = null; return; }
  let n = parseNum(v); if (f === 'aro' && /^\s*\d+([.,]\d+)?\s*\/\s*\d+([.,]\d+)?\s*$/.test(String(v))) { const [x, y] = String(v).split('/').map(parseNum); n = y ? x / y : NaN; }
  if (isNaN(n) || n < 0) err(f === 'aro' ? 'Écris un nombre de fois par an : 2, 0,5 ou 1/20.' : 'Écris un nombre positif.'); if (f === 'ef' && n > 100) err('La part perdue se compte de 0 à 100 %.');
  L.risks[id][f] = n; log(L, 'risque', `${id} : ${({ av: 'valeur', ef: 'part perdue', aro: 'fréquence' })[f]} = ${num(n, 4)}`);
};
A['risk.over'] = (L, { id, v }) => { inSc(L, 'risks', id); if (CQ.RISKS[id].closed) err('Ce risque est déjà décidé.'); if (!['ale', 'sle', 'none', ''].includes(v)) err('Choix inconnu.'); L.risks[id].over = v || null; log(L, 'risque', `${id} : comparaison aux seuils`); };
A['src.set'] = (L, { doc, why }) => { inSc(L, 'docs', doc); if (!why) { delete L.src[doc]; return; } if (!CQ.SRCWHY[why]) err('Motif inconnu.'); L.src[doc] = why; log(L, 'source', `Pièce écartée : ${CQ.DOCS[doc].t}`); };

A['ctrl.toggle'] = (L, { id, on }) => { inSc(L, 'ctrl', id); const has = L.ctrl.includes(id); if (on === has) return; if (on) { L.ctrl.push(id); delete L.renon[id]; } else L.ctrl = L.ctrl.filter(x => x !== id); log(L, 'plan', `${CQ.CTRL[id].t} : ${on ? 'retenue' : 'retirée'}`); };
A['ctrl.renon'] = (L, { id, why }) => { inSc(L, 'ctrl', id); if (L.ctrl.includes(id)) err('Cette mesure est dans le plan.'); if (!why) { delete L.renon[id]; return; } if (!CQ.RENON[why]) err('Motif inconnu.'); L.renon[id] = why; log(L, 'plan', `Renoncement écrit : ${CQ.CTRL[id].t}`); };
A['opt.set'] = (L, { id, v }) => {
  inSc(L, 'risks', id); if (!v) { delete L.opt[id]; return; } if (!CQ.OPTS[v]) err('Option inconnue.');
  if (v === 'eviter' && !(CQ.sc(L).avoid || {})[id]) err('Éviter ce risque reviendrait à abandonner le projet : la direction a déjà décidé de le faire.');
  L.opt[id] = v; if (v === 'eviter') delete L.acc[id]; log(L, 'plan', `${id} : ${CQ.OPTS[v][0].toLowerCase()}`);
};
A['plan.save'] = L => { L.saved = L.saved || []; if (L.saved.length >= 3) err('Trois plans gardés au plus.'); L.saved.push({ on: L.ctrl.slice(), opt: clone(L.opt) }); log(L, 'plan', 'Plan mis de côté pour comparer'); };
A['plan.load'] = (L, { i }) => { const s = (L.saved || [])[i] || err('Plan introuvable.'); L.ctrl = s.on.slice(); L.opt = clone(s.opt); L.ctrl.forEach(c => delete L.renon[c]); log(L, 'plan', 'Plan gardé repris'); };
A['plan.del'] = (L, { i }) => { L.saved = (L.saved || []).filter((s, k) => k !== i); };
CQ.optOk = (L, id) => { const o = L.opt[id]; const acts = L.ctrl.filter(c => CQ.CTRL[c].eff[id]); if (o === 'reduire') return acts.some(c => !CQ.CTRL[c].ins); if (o === 'transferer') return acts.some(c => CQ.CTRL[c].ins); if (o === 'eviter') return !!(CQ.sc(L).avoid || {})[id]; if (o === 'accepter') return !acts.length; return false; };
A['acc.set'] = (L, { id, by, until }) => {
  inSc(L, 'risks', id); if (L.opt[id] === 'eviter') err('Un risque évité n\'a rien à faire accepter.'); if (!CQ.PEOPLE[by]) err('Choisis la personne qui accepte.'); if (!DT.ok(until) || until <= L.today) err('Choisis une date de fin à venir.');
  L.acc[id] = { by, until, ale: Math.round(CQ.after(L, id).ale) }; log(L, 'plan', `${id} : risque restant accepté par ${CQ.who(by)} jusqu'au ${DT.fr(until)}`);
};
CQ.accOk = (L, id) => { const a = L.acc[id]; return !!a && CQ.RISKS[id].own.includes(a.by) && DT.diff(L.today, a.until) <= 366 && a.ale === Math.round(CQ.after(L, id).ale); };
A.replay = L => { if (!Object.keys(L.risks).some(r => calc(L.risks[r]).ok && !CQ.RISKS[r].closed)) err('Chiffre d\'abord un risque : le rejeu a besoin de sa perte et de sa fréquence.'); L.replay = CQ.sig(L); log(L, 'rejeu', 'Dix années rejouées, avec et sans le plan'); };

A['aud.sample'] = (L, { k, n }) => { if (L.aud.runs.K1t) err('Le contrôle est déjà fait. Recommence la campagne pour changer l\'échantillon.'); if (k != null) { if (!['equipe', 'hasard'].includes(k)) err('Mode inconnu.'); L.aud.sample.k = k; } if (n != null) { const x = parseNum(n); if (!(x >= 1 && x <= 90) || x % 1) err('Entre 1 et 90 terminaux.'); L.aud.sample.n = x; } };
A['aud.run'] = (L, { p }) => {
  const P = CQ.PROC[p] || err('Vérification inconnue.'); inSc(L, 'aud', p.slice(0, 2)); if (L.aud.runs[p]) err('Déjà fait.'); let h = P.h, r = P.r;
  if (P.sample) { const { k, n } = L.aud.sample; h = n > 15 ? 6 : 3; r = k === 'equipe' ? `${n} terminaux choisis par l'équipe : tous chiffrés. L'équipe a pu montrer les meilleurs.` : n < 9 ? `${n} terminaux tirés au hasard : tous chiffrés. L'échantillon est inférieur à 10 % du parc.` : `${n} terminaux tirés au hasard : ${Math.max(2, Math.round(n * 0.3))} ne sont pas chiffrés.`; }
  if (CQ.hours(L) + h > CQ.sc(L).hours) err(`Il reste ${CQ.sc(L).hours - CQ.hours(L)} h, cette vérification en demande ${h}. Recommence la campagne si tu veux répartir ton temps autrement.`);
  L.aud.runs[p] = { h, r, k: P.sample ? L.aud.sample.k : null, n: P.sample ? L.aud.sample.n : null }; L.aud.order.push(p); log(L, 'contrôle', `${CQ.METH[p[2]][0]} : ${P.t}`); return r;
};
A['aud.reset'] = L => { L.aud.runs = {}; L.aud.order = []; Object.keys(L.pf).filter(s => String(L.pf[s]).startsWith('P:')).forEach(s => delete L.pf[s]); if (String(L.hand).startsWith('P:')) L.hand = null; log(L, 'contrôle', 'Campagne recommencée'); };
A['aud.set'] = (L, { id, f, v }) => { inSc(L, 'aud', id); if (f === 'nat' ? !(v in CQ.NAT) && v : f === 'fun' ? !(v in CQ.FUN) && v : !['ok', 'ko', ''].includes(v)) err('Valeur inconnue.'); L.aud.ctl[id][f] = v; log(L, 'contrôle', `${CQ.AUD[id].t} : fiche mise à jour`); };
A['aud.credit'] = (L, { id, on }) => { inSc(L, 'aud', id); L.aud.credit[id] = !!on; log(L, 'contrôle', `${CQ.AUD[id].t} : effet ${on ? 'compté' : 'retiré'} dans le risque restant`); };
A['aud.fix'] = (L, { id, who, due }) => { inSc(L, 'aud', id); if (!CQ.PEOPLE[who]) err('Choisis un responsable.'); if (!DT.ok(due) || due <= L.today) err('Choisis une date à venir.'); L.aud.fix[id] = { who, due }; log(L, 'contrôle', `${CQ.AUD[id].t} : correction confiée à ${CQ.who(who)}`); };
CQ.fixOk = (L, id) => { const f = L.aud.fix[id]; return !!f && (CQ.AUD[id].own || []).includes(f.who) && DT.diff(L.today, f.due) <= 60; };

A['dfd.zone'] = (L, { el, z }) => { const E = CQ.EL[el]; if (!E || E.k === 'flow') err('Seuls les éléments se rangent dans une zone.'); if (!z) { delete L.dfd.zone[el]; return; } if (!CQ.ZONES[z]) err('Zone inconnue.'); L.dfd.zone[el] = z; log(L, 'schéma', `${E.t} rangé dans : ${CQ.ZONES[z]}`); };
A['dfd.card'] = (L, { c, el, l }) => {
  inSc(L, 'cards', c); if (!el) { delete L.dfd.cards[c]; delete L.dfd.acc[c]; return; } const E = CQ.EL[el] || err('Choisis un élément du schéma.'); if (!CQ.STRIDE[l]) err('Choisis une lettre de STRIDE.');
  if (!CQ.APPLI[E.k].includes(l)) err(`${CQ.KIND[E.k]} : la lettre ${l} ne s'y applique pas dans cette méthode. Lettres possibles : ${CQ.APPLI[E.k].split('').join(', ')}.`);
  L.dfd.cards[c] = { el, l }; log(L, 'schéma', `Menace posée sur ${E.t} (${CQ.STRIDE[l][0]})`);
};
A['dfd.mit'] = (L, { id, el, on }) => { inSc(L, 'mit', id); if (!CQ.EL[el]) err('Choisis d\'abord un élément du schéma.'); const cur = L.dfd.mit.some(m => m.id === id); if (on === false) { L.dfd.mit = L.dfd.mit.filter(m => m.id !== id); return; } if (cur) err('Parade déjà posée : retire-la pour la déplacer.'); if (CQ.days(L) + CQ.MIT[id].j > CQ.sc(L).days) err(`Il ne reste que ${CQ.sc(L).days - CQ.days(L)} jours de développement.`); L.dfd.mit.push({ id, el }); log(L, 'schéma', `Parade posée : ${CQ.MIT[id].t}`); };
A['dfd.accept'] = (L, { c, by }) => { inSc(L, 'cards', c); if (!by) { delete L.dfd.acc[c]; return; } if (!CQ.PEOPLE[by]) err('Personne inconnue.'); if (!L.dfd.cards[c]) err('Pose d\'abord la menace sur le schéma.'); L.dfd.acc[c] = by; log(L, 'schéma', `Menace ${c} acceptée par ${CQ.who(by)}`); };
A['dfd.replay'] = L => { if (!L.dfd.mit.length) err('Pose au moins une parade avant de rejouer.'); L.dfd.replay = CQ.dfdSig(L); log(L, 'schéma', 'Cas rejoués sur le schéma'); };
A['tree.toggle'] = (L, { id }) => { if (!CQ.TREE.def[id]) err('Mesure inconnue.'); if (L.tree.includes(id)) L.tree = L.tree.filter(x => x !== id); else { if (L.tree.length >= CQ.TREE.max) err('Deux mesures au plus : retire-en une.'); L.tree.push(id); } log(L, 'arbre', 'Mesures de l\'arbre modifiées'); };

A['lot.check'] = (L, { u, c }) => { if (!CQ.UNITS[u] || !CQ.CHECKS[c]) err('Contrôle inconnu.'); const r = (L.lot.runs[u] = L.lot.runs[u] || []); if (r.includes(c)) return; if (c === 'xray' && Object.values(L.lot.runs).filter(x => x.includes('xray')).length >= 2) err('Le laboratoire n\'a réservé que deux radiographies. Tu peux les rendre et choisir d\'autres appareils.'); r.push(c); log(L, 'lot', `${u} : ${CQ.CHECKS[c][0].toLowerCase()}`); };
A['lot.xreset'] = L => { Object.keys(L.lot.runs).forEach(u => { L.lot.runs[u] = L.lot.runs[u].filter(c => c !== 'xray'); }); Object.keys(L.pf).filter(s => /^U:.*:xray$/.test(L.pf[s])).forEach(s => delete L.pf[s]); if (/:xray$/.test(L.hand || '')) L.hand = null; };
A['lot.verdict'] = (L, { u, v }) => { if (!CQ.UNITS[u] || (v && !CQ.VERD[v])) err('Verdict inconnu.'); if (v) L.lot.v[u] = v; else delete L.lot.v[u]; log(L, 'lot', `${u} : ${v ? CQ.VERD[v][0].toLowerCase() : 'verdict retiré'}`); };
A['lot.orig'] = (L, { k, v }) => { if (!['cf', 'imp'].includes(k) || (v && !CQ.STEPS[v])) err('Étape inconnue.'); L.lot.orig[k] = v || null; log(L, 'lot', 'Origine du problème mise à jour'); };
A['lot.seal'] = (L, { u, on }) => { if (!CQ.UNITS[u]) err('Appareil inconnu.'); if (on === false) { delete L.lot.sealed[u]; return; } L.lot.sealed[u] = { by: 'me', d: L.today }; log(L, 'lot', `${u} placé sous scellé, remis à Mehdi Bouzid`); };
A['lot.act'] = (L, { a, on }) => { if (!CQ.LOTACT[a]) err('Décision inconnue.'); L.lot.acts = L.lot.acts.filter(x => x !== a).concat(on === false ? [] : [a]); log(L, 'lot', `${on === false ? 'Décision retirée' : 'Décision'} : ${CQ.LOTACT[a].t}`); };

A['pol.flag'] = (L, { f, t }) => { if (!CQ.FLAGS[f] || !CQ.TIERS[t]) err('Choix inconnu.'); L.pol.flag[f] = t; log(L, 'règle', `« ${CQ.FLAGS[f]} » : ${CQ.TIERS[t][0].toLowerCase()}`); };
A['pol.req'] = (L, { t, r, v }) => { const R = CQ.REQS[r]; if (!R || !CQ.TIERS[t] || !R.o.some(o => o[0] === +v)) err('Exigence inconnue.'); L.pol.req[t][r] = +v; log(L, 'règle', `${CQ.TIERS[t][0]} : ${R.t.toLowerCase()}`); };
A['pol.rev'] = (L, { t, v }) => { if (!CQ.TIERS[t] || ![0, 3, 6, 12, 36].includes(+v)) err('Rythme inconnu.'); L.pol.rev[t] = +v; };
A['pol.replay'] = L => { L.pol.replay = CQ.polSig(L); log(L, 'règle', 'Règle essayée sur les neuf fournisseurs'); };

A['cri.do'] = (L, { a }) => {
  const C = CQ.CRI[a] || err('Décision inconnue.'); if (CQ.did(L, a)) err('Déjà fait.'); (C.need || []).forEach(n => { if (!CQ.did(L, n)) err(n === 'hal' ? 'Aucun correctif n\'est annoncé : demande d\'abord au fabricant.' : 'Il manque l\'essai sur cinq terminaux.'); });
  if (C.after && L.cri.t < C.after) err('Le correctif arrive samedi à 9 h. Passe à samedi matin quand la soirée est terminée.');
  if (a === 'dep' && CQ.did(L, 'dir')) err('Les terminaux sont déjà corrigés.');
  L.cri.t += C.m; L.cri.done.push({ a, t: L.cri.t }); log(L, 'crise', `${CQ.clock(L.cri.t)} : ${C.t}`);
};
A['cri.night'] = L => { if (L.cri.t >= CQ.NIGHT) err('On est déjà samedi.'); L.cri.t = CQ.NIGHT; log(L, 'crise', 'Samedi 29 mai, 9 h'); };
A['cri.reset'] = L => { L.cri = { t: 0, done: [] }; log(L, 'crise', 'Retour à vendredi 18 h 10'); };
A['st.set'] = (L, { p, v }) => { inSc(L, 'prod', p); if (v && !CQ.PST[v]) err('État inconnu.'); if (v) L.st[p] = v; else delete L.st[p]; log(L, 'nomenclature', `${CQ.PROD[p].t} : ${v ? CQ.PST[v].toLowerCase() : 'à qualifier'}`); };
CQ.stOk = (L, p) => L.st[p] === CQ.PROD[p].want && CQ.has(L, 'st|' + p, CQ.PROD[p].pf);
CQ.findComp = (L, q) => { const n = norm(q).replace(/[….]{1,3}/g, '.'); if (n.length < 2) return []; const out = []; (CQ.sc(L).prod || []).forEach(p => CQ.PROD[p].c.forEach((c, i) => { if (norm(`${c.n} ${c.v} ${c.h} ${c.sup}`).replace(/[….]{1,3}/g, '.').includes(n)) out.push([p, i + 1, c]); })); return out; };

A['kri.set'] = (L, { k, thr, off }) => { inSc(L, 'kri', k); if (off) { L.kri[k] = { off: true }; return; } if (thr === '' || thr == null) { delete L.kri[k]; return; } const n = parseNum(thr); if (!(n >= 0)) err('Écris un seuil positif.'); L.kri[k] = { thr: n }; log(L, 'suivi', `Seuil d'alerte : ${CQ.KRI[k].t}`); };
A['rep.toggle'] = (L, { w, k }) => { if (!CQ.REPW[w] || !CQ.REP[k]) err('Élément inconnu.'); const a = L.rep[w]; L.rep[w] = a.includes(k) ? a.filter(x => x !== k) : a.concat(k); L.rep.sent = null; };
A['rep.mat'] = (L, { v }) => { if (v && !CQ.MATU[v]) err('Niveau inconnu.'); L.rep.mat = +v || null; L.rep.sent = null; };
A['rep.send'] = L => { if (!L.rep.int.length || !L.rep.ext.length) err('Compose les deux envois : la direction et l\'assureur.'); L.rep.sent = L.today; log(L, 'rapport', 'Synthèse remise à la direction et à l\'assureur'); };
CQ.repOk = (L, w) => { const W = CQ.REPW[w], a = L.rep[w]; return W.need.every(k => a.includes(k)) && a.every(k => W.ok.includes(k)); };

CQ.act = (L, op, a = {}) => { const f = A[op]; if (!f) err('Action inconnue : ' + op); return f(L, a); };
/* Pose directe d'une preuve : utilisée par les solutions des missions, même chemin que la console. */
CQ.put = (L, slot, ref) => { L.hand = null; CQ.act(L, 'hand.take', { ref }); CQ.act(L, 'proof.set', { slot }); };
CQ.api = { CQ, DT };
if (typeof module !== 'undefined') module.exports = CQ;
})(typeof window !== 'undefined' ? window : globalThis);

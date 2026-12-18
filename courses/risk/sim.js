/* Uptime · Analyse de risque et PSSI — modèle métier (sans DOM) de l'outil « Atelier Risques » d'Aurora.
   Étude EBIOS Risk Manager (ateliers 1 à 5) sur la billetterie, registre des risques, plan de traitement (PACS),
   déclaration d'applicabilité, homologation, PSSI et dérogations, tableau de bord du comité.
   Toute modification passe par RK.act(L, op, args) ; L est du JSON pur (snapshot = JSON.stringify).
   Aucun niveau de risque n'est stocké : gravité, vraisemblance, menace et niveaux sont recalculés à partir des saisies. */
(function (G) {
'use strict';
const RK = G.RK = {};

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const p2 = n => String(n).padStart(2, '0');
const grp = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const r2 = x => Math.round((+x || 0) * 100) / 100;
function num(x, dec = 0) { const v = +x || 0; const a = Math.abs(v).toFixed(dec); const [i, d] = a.split('.'); return (v < 0 && +a !== 0 ? '−' : '') + grp(i) + (d ? ',' + d : ''); }
const eur = x => num(x) + ' €';
const kEur = x => (Math.abs(x) >= 1000 ? num(x / 1000, x % 1000 ? 1 : 0) + ' k€' : eur(x));
const parseNum = s => { if (typeof s === 'number') return s; const t = String(s == null ? '' : s).replace(/[\s  €%]/g, '').replace(',', '.').replace('−', '-'); if (t === '' || !/^-?\d*(\.\d+)?$/.test(t)) return NaN; return +t; };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
class RkError extends Error { constructor(m) { super(m); this.rk = true; } }
const err = m => { throw new RkError(m); };
const need = (v, m) => { if (v == null || v === '' || (Array.isArray(v) && !v.length) || (typeof v === 'number' && isNaN(v))) err(m); return v; };
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DOWL = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const DT = {
  n: s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : NaN; },
  s: n => { const d = new Date(n * 864e5); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; },
  ok: s => { const n = DT.n(s); return !isNaN(n) && DT.s(n) === s; },
  add: (s, k) => DT.s(DT.n(s) + k),
  addMonths: (s, k) => { const [y, m, d] = s.split('-').map(Number); const t = y * 12 + (m - 1) + k; const Y = Math.floor(t / 12), M = t - Y * 12; const last = new Date(Date.UTC(Y, M + 1, 0)).getUTCDate(); return `${Y}-${p2(M + 1)}-${p2(Math.min(d, last))}`; },
  diff: (a, b) => DT.n(b) - DT.n(a),
  fr: s => { if (!DT.ok(s)) return '—'; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; },
  long: s => { if (!DT.ok(s)) return '—'; const [y, m, d] = s.split('-').map(Number); return `${DOWL[new Date(DT.n(s) * 864e5).getUTCDay()]} ${d === 1 ? '1er' : d} ${MONTHS[m - 1]} ${y}`; },
  short: s => { if (!DT.ok(s)) return '—'; const [, m, d] = s.split('-').map(Number); return `${d === 1 ? '1er' : d} ${MONTHS[m - 1]}`; },
};
RK.util = { clone, esc, norm, num, eur, kEur, parseNum, clamp, DT, err, need, r2 };
RK.Err = RkError;

// ===================================================================== acteurs (mêmes personnes que les cours ITIL, budget et management)
RK.PEOPLE = {
  me: ['Toi', 'Responsable infrastructure'], gb: ['Gérard Blanc', 'Directeur général'], kh: ['Karim Haddad', 'DSI'],
  mc: ['Marion Chevalier', 'RSSI'], ar: ['Antoine Renaud', 'Responsable billetterie et abonnements'], mb: ['Mehdi Bouzid', 'Responsable sûreté du stade'],
  cd: ['Claire Dubois', 'Directrice administrative et financière'], sf: ['Sandrine Faure', 'Chargée d\'applications métier (billetterie)'],
  nr: ['Nathalie Roux', 'Administratrice systèmes'], sb: ['Sofiane Benali', 'Ingénieur réseau'], ef: ['Emma Fontaine', 'Chargée de communication'],
  pl: ['Paul Leroy', 'Comptable'], dpo: ['DPO mutualisé', 'Délégué à la protection des données (cabinet externe)'],
};
RK.who = id => (RK.PEOPLE[id] || [id || '—'])[0];
RK.role = id => (RK.PEOPLE[id] || ['', ''])[1];
RK.initials = id => RK.who(id).split(/[\s-]+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase();
// rôles dans l'étude (proches de la matrice des participants du guide EBIOS RM)
RK.PROLES = [
  ['cmd', 'Commanditaire (valide le cadre, le PACS et les risques résiduels)'],
  ['pil', 'Pilote de l\'étude (anime les ateliers, tient le dossier)'],
  ['met', 'Métier (propriétaire de valeurs métier, cote la gravité)'],
  ['tec', 'Expert technique (biens supports, scénarios opérationnels)'],
  ['cnf', 'Conformité et protection des données'],
  ['fin', 'Finances (coût du plan de traitement)'],
];
RK.ATELIERS = [
  ['a1', 'Atelier 1', 'Cadrage et socle de sécurité'], ['a2', 'Atelier 2', 'Sources de risque'], ['a3', 'Atelier 3', 'Scénarios stratégiques'],
  ['a4', 'Atelier 4', 'Scénarios opérationnels'], ['a5', 'Atelier 5', 'Traitement du risque'],
];

// ===================================================================== cadre de l'étude
RK.OBJECTIVES = [
  ['plan', 'Décider et prioriser le plan de sécurité 2027 de la billetterie, puis faire accepter les risques résiduels par la direction'],
  ['iso', 'Obtenir la certification ISO/IEC 27001 de la billetterie avant le mois de juin'],
  ['vuln', 'Lister les vulnérabilités techniques des serveurs de la billetterie'],
  ['all', 'Analyser en une fois les risques de tout le système d\'information d\'Aurora'],
];
RK.SCOPES = [
  ['bil', 'Billetterie : vente en ligne, paiement, contrôle d\'accès au stade, relation abonnés, revente partenaire'],
  ['web', 'Site billetterie.aurora-sport.fr uniquement (serveurs web)'],
  ['si', 'Tout le système d\'information d\'Aurora (siège, boutique, stade, cloud)'],
];

// ===================================================================== atelier 1 : valeurs métier, biens supports, événements redoutés
RK.VM0 = [
  { id: 'VM1', label: 'Vendre les billets et les abonnements en ligne', nat: 'Processus', desc: 'Mises en vente par match, campagne d\'abonnements, paiement en ligne. 61 % de la recette guichet passe par le site.' },
  { id: 'VM2', label: 'Contrôler l\'accès des spectateurs les jours de match', nat: 'Processus', desc: '42 tourniquets à lecteur de QR code, 32 000 places. Mehdi Bouzid est responsable de la sûreté et des entrées du stade.' },
  { id: 'VM3', label: 'Gérer la relation avec les clients et les abonnés', nat: 'Information', desc: 'Fichier de 85 000 clients et 11 400 abonnés : identité, coordonnées, historique d\'achats, placement en tribune.' },
  { id: 'VM4', label: 'Payer les salaires du personnel et des joueurs', nat: 'Processus', desc: 'Ajouté par Karim « pour ne rien oublier ». Paie externalisée, sans lien avec la billetterie.' },
];
RK.BS0 = [
  { id: 'BS1', label: 'Application de billetterie (logiciel de l\'éditeur)', type: 'Logiciel', holder: 'Éditeur de la billetterie, hébergée chez Nuvalia (Lyon)', vm: ['VM1'] },
  { id: 'BS2', label: 'Base clients et abonnés (PostgreSQL)', type: 'Données', holder: 'Nuvalia (hébergement), Aurora (responsable de traitement)', vm: ['VM1'] },
  { id: 'BS3', label: 'Page de paiement du prestataire de services de paiement', type: 'Service externe', holder: 'Prestataire de paiement (PSP), redirection depuis le site', vm: ['VM1'] },
  { id: 'BS4', label: 'Contrôle d\'accès : serveur SRV-ACCES01 et 42 tourniquets', type: 'Système', holder: 'Aurora, salle technique du stade', vm: [] },
  { id: 'BS5', label: 'Réseau et Wi-Fi du stade', type: 'Réseau', holder: 'Aurora, maintenu par Ondalis', vm: [] },
  { id: 'BS6', label: 'Accès de télémaintenance de l\'éditeur', type: 'Accès distant', holder: 'Éditeur de la billetterie (compte partagé, outil de prise de main)', vm: [] },
  { id: 'BS7', label: 'Annuaire et comptes d\'administration (Entra ID, SRV-AD01)', type: 'Système', holder: 'Aurora, équipe infrastructure', vm: [] },
  { id: 'BS8', label: 'API de revente partenaire (TicketPlus)', type: 'Interface', holder: 'Aurora (API), TicketPlus (client)', vm: ['VM1'] },
];
// dimensions d'impact et échelle de gravité de l'étude (échelle à 4 niveaux du guide : G1 à G4)
RK.GLAB = ['', 'G1 · Mineure', 'G2 · Significative', 'G3 · Grave', 'G4 · Critique'];
RK.GSHORT = ['', 'Mineure', 'Significative', 'Grave', 'Critique'];
RK.DIMS = [
  ['mis', 'Missions et services', ['Gêne passagère, sans effet sur un match ni sur une vente', 'Service dégradé, ou indisponible quelques heures hors jour de match', 'Service indisponible plus de 24 h, ou perturbé un jour de match', 'Match reporté, joué à huis clos, ou entrées impossibles']],
  ['fin', 'Financier', ['Moins de 20 000 €', 'De 20 000 € à 150 000 €', 'De 150 000 € à 1 M€', 'Plus de 1 M€']],
  ['jur', 'Juridique et réglementaire', ['Aucune conséquence', 'Manquement contractuel, pénalités', 'Notification à la CNIL ou à l\'ANSSI, sanction possible', 'Sanction lourde, mise en cause des dirigeants']],
  ['img', 'Image et confiance', ['Aucun écho à l\'extérieur', 'Plaintes de clients, réseaux sociaux', 'Presse nationale, vague de désabonnements', 'Crise durable, perte de partenaires']],
  ['per', 'Sécurité des personnes', ['Aucun effet', 'Gêne, attente prolongée', 'Risque de blessures (foule bloquée, bousculade)', 'Risque vital']],
];
RK.ER0 = [
  { id: 'ER1', vm: 'VM1', label: 'Billetterie en ligne indisponible plus de 24 h pendant une mise en vente',
    facts: ['La mise en vente du derby du 6 février concentre 14 000 billets sur trois jours.', 'Ventes perdues ou reportées vers les guichets saturés : environ 180 000 €.', 'Les partenaires de revente facturent des pénalités prévues au contrat.', 'L\'arrêt serait relayé par la presse sportive nationale ; les abonnés menacent de ne pas renouveler.', 'Aucun effet sur la sécurité des personnes.'] },
  { id: 'ER2', vm: 'VM3', label: 'Vol et divulgation des données de 85 000 clients et abonnés',
    facts: ['La vente continue normalement : le vol est invisible pour les clients.', 'Coût estimé : environ 350 000 € (notification des personnes, avocats, gestes commerciaux, enquête).', 'Violation de données personnelles : notification à la CNIL sous 72 heures, sanction possible.', 'Couverture par la presse nationale et vague de désabonnements, comme lors de violations récentes dans le secteur.', 'Aucun effet sur la sécurité des personnes.'] },
  { id: 'ER3', vm: 'VM2', label: 'Contrôle d\'accès inopérant à l\'ouverture des portes un jour de match',
    facts: ['32 000 spectateurs bloqués aux tourniquets : sans contrôle, la préfecture fait fermer les portes et le match est reporté.', 'Recette du match, remboursements et frais de report : environ 600 000 €.', 'Pénalités de la ligue pour report imputable au club.', 'Images de foule bloquée diffusées en direct, presse nationale.', 'Foule compacte devant les portes : risque de bousculade et de blessures.'] },
  { id: 'ER4', vm: 'VM1', label: 'Stock de billets accaparé par des robots de revente',
    facts: ['La vente se poursuit, mais les meilleures places partent en quelques minutes vers des revendeurs.', 'Annulations, remboursements et contrôles supplémentaires : environ 60 000 €.', 'Aurora est victime : aucune conséquence juridique pour le club.', 'Plaintes des abonnés et des supporters sur les réseaux sociaux.', 'Aucun effet sur la sécurité des personnes.'] },
  { id: 'ER5', vm: 'VM2', label: 'Billets falsifiés ou dupliqués acceptés aux tourniquets',
    facts: ['Quelques dizaines de doublons par match : places occupées, litiges en tribune, service dégradé aux portes.', 'Pertes et gestes commerciaux : environ 40 000 € par saison.', 'Aucune conséquence juridique.', 'Plaintes de spectateurs, quelques messages sur les réseaux sociaux.', 'Attente prolongée et tensions aux portes, sans risque de blessures.'] },
];
// valeurs que justifient les faits (servent aux corrections du mentor et aux objectifs ; la gravité affichée est recalculée)
RK.ER_EXPECT = { ER1: { mis: 3, fin: 3, jur: 2, img: 3, per: 1 }, ER2: { mis: 1, fin: 3, jur: 3, img: 3, per: 1 }, ER3: { mis: 4, fin: 3, jur: 2, img: 3, per: 3 }, ER4: { mis: 2, fin: 2, jur: 1, img: 2, per: 1 }, ER5: { mis: 2, fin: 2, jur: 1, img: 2, per: 2 } };

// socle de sécurité : référentiels applicables et écarts
RK.REFS0 = [
  { id: 'HYG', label: 'Guide d\'hygiène informatique (ANSSI)', type: 'Recommandations', note: 'Base minimale attendue pour tout système. Plusieurs mesures non appliquées sur la billetterie (voir écarts).' },
  { id: 'ISO', label: 'ISO/IEC 27001:2022, annexe A (93 mesures)', type: 'Norme', note: 'SMSI en construction (cours Conformité) : déclaration d\'applicabilité à compléter avec le plan de traitement.' },
  { id: 'PCI', label: 'PCI DSS v4.0.1, questionnaire SAQ A', type: 'Norme contractuelle', note: 'Paiement entièrement délégué au PSP par redirection : SAQ A signé en octobre 2026, aucune donnée de carte chez Aurora.' },
  { id: 'RGPD', label: 'RGPD, article 32 (sécurité du traitement)', type: 'Réglementation', note: 'Registre à jour ; analyse d\'impact (AIPD) de la billetterie non revue depuis le changement d\'hébergeur.' },
];
RK.REF_STATUS = ['Appliqué sans restriction', 'Appliqué avec restrictions', 'Non appliqué'];
RK.REF_EXPECT = { HYG: 'Appliqué avec restrictions', ISO: 'Appliqué avec restrictions', PCI: 'Appliqué sans restriction', RGPD: 'Appliqué avec restrictions' };
RK.GAPS = [
  { id: 'EC1', ref: 'HYG', label: 'Comptes d\'administration de l\'éditeur partagés entre ses techniciens (non nominatifs)', scope: true },
  { id: 'EC2', ref: 'HYG', label: 'Télémaintenance de l\'éditeur ouverte en permanence, sans authentification multifacteur', scope: true },
  { id: 'EC3', ref: 'ISO', label: 'Restauration de la base billetterie jamais testée depuis 14 mois (mesure 8.13)', scope: true },
  { id: 'EC4', ref: 'HYG', label: 'Micrologiciel des 42 tourniquets jamais mis à jour depuis l\'installation', scope: true },
  { id: 'EC5', ref: 'HYG', label: 'Postes de la boutique du centre-ville sans chiffrement de disque', scope: false },
  { id: 'EC6', ref: 'RGPD', label: 'Charte informatique non signée par les stagiaires du service communication', scope: false },
  { id: 'EC7', ref: 'RGPD', label: 'AIPD de la billetterie à revoir après le changement d\'hébergeur', scope: true },
];

// ===================================================================== atelier 2 : sources de risque et objectifs visés
RK.CRIT = {
  m: ['Motivation', ['Peu motivé', 'Assez motivé', 'Motivé', 'Très motivé']],
  r: ['Ressources', ['Limitées', 'Significatives', 'Importantes', 'Illimitées']],
  a: ['Activité', ['Aucune attaque connue contre le secteur', 'Attaques dans des secteurs voisins', 'Attaques récentes dans le secteur (sport, événementiel, billetterie)', 'Attaques récentes contre Aurora']],
};
RK.CP0 = [
  { id: 'C1', sr: 'Cybercriminels (rançongiciel)', ov: 'Extorquer une rançon en paralysant la billetterie avant un grand match',
    ev: { m: 'Une billetterie bloquée à la veille d\'un derby met la victime sous une pression maximale : la cible idéale pour un rançongiciel. Très motivé.', r: 'Groupes organisés en « rançongiciel en tant que service », avec courtiers en accès initiaux : ressources importantes, pas illimitées.', a: 'Plusieurs clubs et organisateurs d\'événements européens attaqués par rançongiciel ces deux dernières années ; aucune attaque connue contre Aurora.' } },
  { id: 'C2', sr: 'Revendeurs illicites de billets', ov: 'Accaparer des billets à la mise en vente pour les revendre au marché noir',
    ev: { m: 'Marge de 300 à 800 % sur un derby : très motivé.', r: 'Robots d\'achat loués quelques centaines d\'euros, comptes créés en masse : ressources significatives.', a: 'Lors de la dernière mise en vente, 2 300 comptes ont été créés en dix minutes depuis les mêmes plages d\'adresses : attaque récente contre Aurora.' } },
  { id: 'C3', sr: 'Hacktivistes et groupes de supporters adverses', ov: 'Perturber la billetterie ou les entrées un jour de match',
    ev: { m: 'Rivalités locales, revendications ponctuelles : assez motivé.', r: 'Services de déni de service loués à bas prix, quelques personnes compétentes : ressources significatives.', a: 'Attaques en déni de service contre des sites de clubs et de fédérations sportives relevées l\'an dernier ; rien contre Aurora.' } },
  { id: 'C4', sr: 'Ancien prestataire ou salarié mécontent', ov: 'Se venger en sabotant la billetterie',
    ev: { m: 'Aucun départ conflictuel ni litige en cours avec un prestataire : peu motivé, mais à surveiller.', r: 'Connaissance interne mais accès révoqués lors des départs : ressources limitées.', a: 'Aucun cas connu dans le secteur.' } },
  { id: 'C5', sr: 'Cybercriminels (vol de données)', ov: 'Voler les données des clients pour les revendre ou les exploiter',
    ev: { m: 'Fichier riche (identité, coordonnées, habitudes) facilement monétisable : motivé.', r: 'Outils et accès achetés sur des forums spécialisés : ressources importantes.', a: 'Violation VIO-2026-01 : extraction de données d\'Aurora Revente par la clé d\'API du partenaire TicketPlus. Attaque récente contre Aurora.' } },
  { id: 'C6', sr: 'Service de renseignement étatique', ov: 'Espionner les dirigeants ou les déplacements des spectateurs',
    ev: { m: 'Aucun intérêt stratégique identifié pour un club de football régional : peu motivé.', r: 'Moyens d\'un État : ressources illimitées.', a: 'Aucune attaque connue contre le secteur.' } },
];
RK.CP_EXPECT = { C1: { m: 4, r: 3, a: 3 }, C2: { m: 4, r: 2, a: 4 }, C3: { m: 2, r: 2, a: 3 }, C4: { m: 1, r: 1, a: 1 }, C5: { m: 3, r: 3, a: 4 }, C6: { m: 1, r: 4, a: 1 } };
// règle de sélection de l'étude : score = motivation + ressources + activité (3 à 12)
RK.PERT = [['Faible', 0], ['Moyenne', 7], ['Élevée', 10]];
RK.pert = c => { if (!c || !c.m || !c.r || !c.a) return null; const s = c.m + c.r + c.a; return { s, lvl: s >= 10 ? 2 : s >= 7 ? 1 : 0, t: s >= 10 ? 'Élevée' : s >= 7 ? 'Moyenne' : 'Faible' }; };

// ===================================================================== atelier 3 : écosystème
RK.PPCRIT = {
  d: ['Dépendance', ['Relation non nécessaire aux missions', 'Relation utile aux missions', 'Relation indispensable, mais pas exclusive', 'Relation indispensable et unique (pas de substitution à court terme)']],
  p: ['Pénétration', ['Aucun accès, ou accès utilisateur à des postes', 'Accès administrateur à des postes, ou accès utilisateur à des serveurs', 'Accès administrateur à des serveurs métier', 'Accès administrateur à l\'infrastructure (annuaire, serveurs critiques), permanent']],
  m: ['Maturité cyber', ['Pas de prise en compte de la sécurité', 'Sécurité appliquée de façon ponctuelle', 'Démarche de sécurité suivie, quelques écarts', 'Démarche éprouvée, certifiée ou auditée']],
  c: ['Confiance', ['Intentions inconnues ou incident non expliqué', 'Intentions connues, relation récente ou dégradée', 'Relation établie, engagements tenus', 'Relation éprouvée, contrôles et audits concluants']],
};
RK.PPCAT = ['Prestataire', 'Partenaire', 'Fournisseur de service'];
RK.PP0 = [
  { id: 'PP1', name: 'Nuvalia', role: 'Hébergeur de la billetterie (cloud privé, Lyon)', cat: 'Prestataire', d: 4, p: 3, m: 3, c: 3,
    ev: { d: 'Héberge l\'application et la base : pas d\'alternative avant 2028.', p: 'Administre les machines virtuelles et la base (accès administrateur aux serveurs métier).', m: 'Certifié ISO/IEC 27001, un écart relevé à l\'audit de 2026.', c: 'Relation depuis 2023, engagements tenus, rapport d\'audit communiqué.' } },
  { id: 'PP2', name: 'Éditeur de la billetterie', role: 'Éditeur du logiciel, support et télémaintenance', cat: 'Prestataire', d: 4, p: 2, m: 2, c: 3,
    ev: { d: 'Seul capable de corriger et faire évoluer le logiciel.', p: 'Compte de télémaintenance partagé, administrateur des serveurs applicatifs et de l\'annuaire local de la billetterie, ouvert en permanence.', m: 'Pas de démarche de sécurité formalisée ; correctifs livrés irrégulièrement.', c: 'Relation depuis 2019, mais deux incidents de support mal expliqués en 2026 : relation dégradée.' } },
  { id: 'PP3', name: 'Prestataire de paiement (PSP)', role: 'Page de paiement hébergée, encaissement', cat: 'Fournisseur de service', d: 3, p: 1, m: 4, c: 4,
    ev: { d: 'Indispensable pour encaisser en ligne, mais d\'autres PSP existent.', p: 'Aucun accès au SI d\'Aurora : simple redirection.', m: 'Certifié PCI DSS niveau 1, audits annuels.', c: 'Contrôles et attestations annuelles concluants.' } },
  { id: 'PP4', name: 'Ondalis', role: 'Intégrateur et mainteneur du réseau et du Wi-Fi du stade', cat: 'Prestataire', d: 3, p: 3, m: 2, c: 3,
    ev: { d: 'Indispensable pour la maintenance du réseau du stade, remplaçable à moyen terme.', p: 'VPN de maintenance avec droits d\'administration sur les commutateurs et les serveurs du stade.', m: 'Pratiques de sécurité appliquées au cas par cas.', c: 'Relation établie depuis 2021, engagements tenus.' } },
  { id: 'PP5', name: 'TicketPlus', role: 'Revendeur partenaire, connecté par API', cat: 'Partenaire', d: 2, p: 3, m: 3, c: 4,
    ev: { d: 'Utile : 9 % des ventes, mais la vente directe suffit.', p: 'Clé d\'API avec droits de lecture et d\'écriture sur les commandes et les données clients (base métier).', m: 'Origine de la violation VIO-2026-01 (clé d\'API dérobée sur un poste de développeur) : aucune prise en compte sérieuse de la sécurité.', c: 'Rapport d\'incident jamais transmis malgré trois relances : relation dégradée.' } },
  { id: 'PP6', name: 'Distrinet', role: 'Intégrateur, comptes d\'administration Microsoft 365 et Entra ID', cat: 'Prestataire', d: 2, p: 3, m: 3, c: 3,
    ev: { d: 'Utile pour les licences et les projets, pas indispensable au quotidien.', p: 'Rôle délégué d\'administration sur le locataire Entra ID (pas sur la billetterie).', m: 'Démarche de sécurité suivie, partenaire Microsoft audité.', c: 'Relation depuis 2019, engagements tenus.' } },
  { id: 'PP7', name: 'Prestataire de sûreté', role: 'Agents aux portes et terminaux mobiles de contrôle', cat: 'Prestataire', d: 3, p: 2, m: 2, c: 2,
    ev: { d: 'Indispensable les jours de match, remplaçable en une saison.', p: 'Terminaux mobiles connectés au serveur de contrôle d\'accès avec un compte utilisateur.', m: 'Sécurité appliquée ponctuellement (terminaux sans gestion centralisée).', c: 'Nouveau contrat depuis septembre 2026 : relation récente.' } },
];
RK.PP_EXPECT = { PP1: { d: 4, p: 3, m: 3, c: 3 }, PP2: { d: 4, p: 4, m: 2, c: 2 }, PP3: { d: 3, p: 1, m: 4, c: 4 }, PP4: { d: 3, p: 3, m: 2, c: 3 }, PP5: { d: 2, p: 3, m: 1, c: 2 }, PP6: { d: 2, p: 3, m: 3, c: 3 }, PP7: { d: 3, p: 2, m: 2, c: 2 } };
RK.ZONES = { danger: 'Zone de danger', control: 'Zone de contrôle', watch: 'Zone de veille', out: 'Hors périmètre' };

// ===================================================================== atelier 4 : actions élémentaires (séquence Connaître, Rentrer, Trouver, Exploiter)
RK.PHASES = [['C', 'Connaître'], ['R', 'Rentrer'], ['T', 'Trouver'], ['E', 'Exploiter']];
RK.VLAB = ['', 'V1 · Peu vraisemblable', 'V2 · Vraisemblable', 'V3 · Très vraisemblable', 'V4 · Quasi certain'];
RK.VSHORT = ['', 'Peu vraisemblable', 'Vraisemblable', 'Très vraisemblable', 'Quasi certain'];
RK.ACTS = [
  // scénario de rançongiciel par la télémaintenance (SO-01, construit par l'apprenant)
  { id: 'A1', ph: 'C', so: 'SO-01', t: 'Identifier l\'éditeur et ses techniciens (références clients, réseaux professionnels)', tech: 'T1591, T1593', v: 4 },
  { id: 'A2', ph: 'C', so: 'SO-01', t: 'Scanner les services exposés d\'Aurora et de l\'éditeur', tech: 'T1595', v: 3 },
  { id: 'A3', ph: 'R', so: 'SO-01', t: 'Hameçonner un technicien de l\'éditeur pour obtenir ses identifiants', tech: 'T1566', v: 3 },
  { id: 'A4', ph: 'R', so: 'SO-01', t: 'Acheter les identifiants du compte de télémaintenance partagé (logiciel espion)', tech: 'T1078', v: 3 },
  { id: 'A5', ph: 'R', so: 'SO-01', t: 'Exploiter une vulnérabilité du portail captif du Wi-Fi invité du stade', tech: 'T1190', v: 1 },
  { id: 'A6', ph: 'T', so: 'SO-01', t: 'Se connecter par l\'outil de télémaintenance aux serveurs de la billetterie', tech: 'T1133, T1219', v: 4 },
  { id: 'A7', ph: 'T', so: 'SO-01', t: 'Élever ses privilèges et récupérer les secrets d\'administration', tech: 'T1003, T1078.002', v: 3 },
  { id: 'A8', ph: 'E', so: 'SO-01', t: 'Exfiltrer la base clients avant le chiffrement (double extorsion)', tech: 'T1567', v: 3 },
  { id: 'A9', ph: 'E', so: 'SO-01', t: 'Chiffrer les serveurs de la billetterie et supprimer les copies accessibles', tech: 'T1486, T1490', v: 3 },
  { id: 'A10', ph: 'E', so: 'SO-01', t: 'Saturer le site par un déni de service distribué', tech: 'T1498', v: 2 },
  // vol de données par l'API partenaire (SO-02, préparé par Marion)
  { id: 'B1', ph: 'C', so: 'SO-02', t: 'Repérer les partenaires connectés à l\'API de revente', tech: 'T1591', v: 4 },
  { id: 'B2', ph: 'R', so: 'SO-02', t: 'Dérober la clé d\'API sur un poste de développeur de TicketPlus', tech: 'T1199, T1552', v: 3 },
  { id: 'B3', ph: 'T', so: 'SO-02', t: 'Énumérer les commandes et les clients par l\'API', tech: 'T1213', v: 4 },
  { id: 'B4', ph: 'E', so: 'SO-02', t: 'Extraire la base clients en masse par l\'API', tech: 'T1567', v: 4 },
  // robots de revente (SO-03)
  { id: 'C1', ph: 'C', so: 'SO-03', t: 'Observer la date et le déroulé des mises en vente', tech: 'T1593', v: 4 },
  { id: 'C2', ph: 'R', so: 'SO-03', t: 'Créer des milliers de comptes clients automatiquement', tech: 'T1585', v: 4 },
  { id: 'C3', ph: 'T', so: 'SO-03', t: 'Automatiser les achats dès l\'ouverture de la vente', tech: 'T1059', v: 4 },
  { id: 'C4', ph: 'E', so: 'SO-03', t: 'Revendre les billets sur des places de marché non autorisées', tech: '—', v: 4 },
  // déni de service sur la validation des entrées (SO-04) ; D2 dépend de l'activité relevée pour le couple C3
  { id: 'D1', ph: 'C', so: 'SO-04', t: 'Repérer le calendrier et l\'adresse du service de validation en ligne', tech: 'T1590', v: 4 },
  { id: 'D2', ph: 'R', so: 'SO-04', t: 'Lancer un déni de service sur le lien du stade à l\'ouverture des portes', tech: 'T1498', v: 2, dyn: 'C3' },
  { id: 'D3', ph: 'T', so: 'SO-04', t: 'Rendre injoignable le serveur de validation pour les tourniquets', tech: 'T1499', v: 4 },
  { id: 'D4', ph: 'E', so: 'SO-04', t: 'Bloquer les entrées et provoquer la fermeture des portes', tech: '—', v: 3 },
];

// ===================================================================== catalogue des mesures (PACS)
// eff.pp : variation des critères d'une partie prenante ; eff.act : vraisemblance plafonnée d'une action ; eff.g : gravité réduite d'un risque
RK.MEAS = [
  { id: 'M01', t: 'Télémaintenance de l\'éditeur via le bastion : comptes nominatifs, MFA, ouverture sur demande', kind: 'eco', cost: 12000, iso: ['8.2', '8.5'], eff: { pp: { PP2: { p: -2 } }, act: { A4: 1, A6: 2 } } },
  { id: 'M02', t: 'Plan d\'assurance sécurité et clause d\'audit dans le contrat de l\'éditeur', kind: 'eco', cost: 2000, iso: ['5.20'], eff: { pp: { PP2: { m: 1 } } } },
  { id: 'M03', t: 'Clé d\'API TicketPlus en lecture seule, quotas, rotation à 90 jours, adresses autorisées', kind: 'eco', cost: 3000, iso: ['8.3'], eff: { pp: { PP5: { p: -1 } }, act: { B3: 2, B4: 2 } } },
  { id: 'M04', t: 'Exiger de TicketPlus le rapport d\'incident VIO-2026-01 et suivre son plan de remédiation', kind: 'eco', cost: 1000, iso: ['5.22'], eff: { pp: { PP5: { c: 1 } } } },
  { id: 'M05', t: 'Sauvegardes immuables hors ligne et test de restauration trimestriel de la billetterie', kind: 'op', cost: 9000, iso: ['8.13'], eff: { g: { R1: -1 } } },
  { id: 'M06', t: 'EDR sur les serveurs de la billetterie et surveillance 24 h/24', kind: 'op', cost: 18000, iso: ['8.7', '8.16'], eff: { act: { A7: 2, A9: 2 } } },
  { id: 'M07', t: 'File d\'attente virtuelle, détection des robots et plafond de billets par compte', kind: 'op', cost: 15000, iso: ['8.26'], eff: { act: { C2: 2, C3: 2 } } },
  { id: 'M08', t: 'Protection anti-déni de service chez l\'opérateur du stade (nettoyage de trafic)', kind: 'op', cost: 14000, iso: ['8.20'], eff: { act: { D2: 1 } } },
  { id: 'M09', t: 'Mode dégradé du contrôle d\'accès : liste des billets valides chargée sur chaque tourniquet', kind: 'op', cost: 8000, iso: ['5.30'], eff: { g: { R4: -1 } } },
  { id: 'M10', t: 'Sensibilisation à l\'hameçonnage exigée des techniciens de l\'éditeur', kind: 'op', cost: 1000, iso: ['6.3'], eff: { act: { A3: 2 } } },
  { id: 'M11', t: 'Test d\'intrusion annuel de la billetterie', kind: 'op', cost: 8000, iso: ['8.8'], eff: {} },
  { id: 'M12', t: 'Mise à jour du micrologiciel des tourniquets et cloisonnement du réseau du stade', kind: 'op', cost: 6000, iso: ['8.8', '8.22'], eff: { pp: { PP4: { p: -1 } } } },
];
RK.ISO = {
  '5.20': 'Prise en compte de la sécurité dans les accords avec les fournisseurs', '5.22': 'Surveillance, revue et gestion des changements des services fournisseurs',
  '5.30': 'Préparation des TIC pour la continuité d\'activité', '6.3': 'Sensibilisation, enseignement et formation à la sécurité de l\'information',
  '8.2': 'Droits d\'accès privilégiés', '8.3': 'Restriction d\'accès aux informations', '8.5': 'Authentification sécurisée', '8.7': 'Protection contre les programmes malveillants',
  '8.8': 'Gestion des vulnérabilités techniques', '8.13': 'Sauvegarde des informations', '8.16': 'Activités de surveillance', '8.20': 'Sécurité des réseaux',
  '8.22': 'Cloisonnement des réseaux', '8.26': 'Exigences de sécurité des applications', '7.4': 'Surveillance de la sécurité physique', '8.11': 'Masquage des données',
};
RK.SOA_JUST = ['Traitement d\'un risque (PACS)', 'Exigence légale ou contractuelle', 'Bonne pratique retenue', 'Exclue : non pertinente pour le périmètre'];
RK.PACS_STATUS = ['Prévue', 'En cours', 'Terminée', 'En retard', 'Abandonnée'];
RK.OPTS = ['Réduire', 'Transférer', 'Éviter', 'Accepter'];
RK.ENVELOPE = 50000;
RK.DERBY = '2027-02-06';

// grille de niveaux de risque de l'étude (gravité en ligne, vraisemblance en colonne) et règle d'acceptation
RK.LEVELS = ['Faible', 'Moyen', 'Élevé', 'Critique'];
RK.GRID = [[0, 0, 0, 1], [0, 0, 1, 2], [0, 1, 2, 3], [1, 2, 3, 3]];
RK.level = (g, v) => (g >= 1 && v >= 1 ? RK.GRID[clamp(g, 1, 4) - 1][clamp(v, 1, 4) - 1] : null);
RK.ACCEPT_RULE = [
  'Faible : acceptable en l\'état, documenté dans le registre.',
  'Moyen : acceptable par le propriétaire du risque, avec un suivi et une revue à 12 mois au plus.',
  'Élevé : à traiter ; acceptation temporaire par le directeur général seulement, 6 mois au plus.',
  'Critique : inacceptable, traitement immédiat.',
];

// ===================================================================== PSSI
RK.DOMAINS = ['Organisation et responsabilités', 'Identités et accès', 'Prestataires et accès distants', 'Mises à jour et vulnérabilités', 'Sauvegarde et continuité', 'Postes de travail', 'Réseau et cloisonnement', 'Journalisation et détection', 'Sensibilisation', 'Protection des données personnelles'];
RK.REQS = [['bastion', 'Passage obligatoire par le bastion'], ['nominatif', 'Compte nominatif pour chaque intervenant'], ['mfa', 'Authentification multifacteur'], ['demande', 'Ouverture sur demande, fermée par défaut'], ['journal', 'Sessions journalisées et revues'], ['contrat', 'Clauses de sécurité au contrat']];
RK.RULES0 = [
  ['R-ORG-01', 'Organisation et responsabilités', 'La direction générale approuve la PSSI ; le RSSI la tient à jour et la revoit au moins une fois par an.', 'mc', []],
  ['R-ORG-02', 'Organisation et responsabilités', 'Toute exception à une règle fait l\'objet d\'une dérogation écrite, limitée dans le temps et assortie de mesures compensatoires.', 'mc', []],
  ['R-IAM-01', 'Identités et accès', 'Chaque compte est nominatif ; les comptes partagés sont interdits, sauf dérogation.', '', ['PR-ACC-01']],
  ['R-IAM-02', 'Identités et accès', 'Les comptes d\'administration sont distincts des comptes de bureautique et protégés par une authentification multifacteur.', 'nr', ['CH-03']],
  ['R-IAM-03', 'Identités et accès', 'Les droits d\'accès aux applications métier sont revus tous les six mois avec leurs propriétaires.', '', []],
  ['R-PRE-01', 'Prestataires et accès distants', 'Les contrats des prestataires qui accèdent au SI comportent des clauses de sécurité : confidentialité, notification d\'incident, audit.', 'kh', ['CH-02']],
  ['R-MAJ-01', 'Mises à jour et vulnérabilités', 'Tous les correctifs de sécurité sont installés le jour de leur publication.', 'nr', []],
  ['R-SAV-01', 'Sauvegarde et continuité', 'Les données critiques sont sauvegardées chaque jour selon la règle 3-2-1, dont une copie hors ligne ou immuable.', 'nr', ['PR-SAV-01']],
  ['R-SAV-02', 'Sauvegarde et continuité', 'Les restaurations sont testées au moins une fois par trimestre.', '', ['PR-SAV-01']],
  ['R-POS-01', 'Postes de travail', 'Les postes sont chiffrés et protégés par l\'EDR ; les ports USB de stockage sont bloqués.', 'kh', ['CH-01']],
  ['R-RES-01', 'Réseau et cloisonnement', 'Les flux entre zones sont filtrés par le pare-feu fw01 selon le moindre privilège.', 'sb', []],
  ['R-LOG-01', 'Journalisation et détection', 'Les journaux de sécurité sont centralisés et conservés au moins un an.', 'mc', []],
  ['R-SEN-01', 'Sensibilisation', 'Chaque arrivant signe la charte informatique et suit la sensibilisation dans son premier mois.', 'kh', ['CH-01']],
  ['R-DON-01', 'Protection des données personnelles', 'Les exports de données personnelles passent par le service de transfert sécurisé, jamais par un support amovible.', 'dpo', []],
];
RK.DOCS = [
  ['PR-ACC-01', 'Procédure', 'Création, modification et suppression des comptes'], ['PR-ACC-04', 'Procédure', 'Ouverture et fermeture d\'une session de télémaintenance (brouillon)'],
  ['PR-VUL-01', 'Procédure', 'Gestion des vulnérabilités et des correctifs (P1 à P4)'], ['PR-SAV-01', 'Procédure', 'Sauvegarde et restauration'],
  ['CH-01', 'Charte', 'Charte informatique des utilisateurs'], ['CH-02', 'Charte', 'Charte de sécurité des prestataires'], ['CH-03', 'Charte', 'Charte des administrateurs'],
];
RK.SLA_REF = { P1: 24, P2: 168, P3: 720, P4: 2160 };   // délais de correction en heures, alignés sur la procédure PR-VUL-01 (cours Vulnérabilités)
RK.PSSI_SECTIONS = [
  ['1', 'Objet et enjeux', 'Pourquoi Aurora protège son information : continuité de la billetterie et du stade, confiance des abonnés, obligations légales (RGPD, NIS 2).'],
  ['2', 'Portée', 'Toutes les personnes, tous les systèmes et toutes les données d\'Aurora, y compris les prestataires qui y accèdent et les services hébergés à l\'extérieur.'],
  ['3', 'Organisation et responsabilités', 'Direction générale (approbation, arbitrage des risques), RSSI (pilotage), DSI (mise en œuvre), propriétaires métier (acceptation des risques), utilisateurs.'],
  ['4', 'Règles de sécurité', 'Règles applicables, regroupées par domaine. Chacune a un responsable et renvoie aux procédures et chartes qui la déclinent.'],
  ['5', 'Dérogations', 'Demande écrite, analyse de risque, mesures compensatoires, durée limitée à 6 mois, approbation selon le niveau de risque, registre tenu par le RSSI.'],
  ['6', 'Contrôle et sanctions', 'Contrôles internes, audits, indicateurs ; les manquements relèvent du règlement intérieur ou du contrat du prestataire.'],
  ['7', 'Revue et documents associés', 'Revue annuelle et après tout changement majeur ou incident grave ; liste des procédures et chartes.'],
];
// dérogations : demandes et mesures compensatoires
RK.COMP = [
  ['K1', 'Filtrage par adresse IP source : seules les adresses de l\'éditeur atteignent l\'outil', { A4: 2 }],
  ['K2', 'Accès fermé par défaut, ouvert sur ticket pour 4 heures par l\'équipe infrastructure', { A6: 2 }],
  ['K3', 'MFA activée dans l\'outil de télémaintenance de l\'éditeur', { A4: 1 }],
  ['K4', 'Revue hebdomadaire des journaux de connexion par le RSSI', {}],
  ['K5', 'Engagement écrit de l\'éditeur de livrer la version 8.2', {}],
];
RK.DRG0 = [
  { id: 'DRG-2027-01', from: 'sf', for: 'Éditeur de la billetterie', rule: 'R-IAM-01', meas: 'M01', risk: 'R1', at: '2027-01-15',
    ask: 'Garder la télémaintenance actuelle (compte partagé, sans bastion) jusqu\'à la fin de la saison, le 30 juin 2027.',
    why: 'L\'outil de prise de main de l\'éditeur ne sait pas passer par le bastion avant sa version 8.2, annoncée pour fin mars. Sans télémaintenance, aucun correctif d\'urgence possible les soirs de match.',
    state: 'À instruire', end: '', comp: [], approvers: [], motif: '', alt: '' },
  { id: 'DRG-2027-02', from: 'ef', for: 'Service communication', rule: 'R-DON-01', meas: '', risk: 'R2', at: '2027-01-16',
    ask: 'Exporter la base clients complète (85 000 lignes, coordonnées et historique d\'achat) sur une clé USB pour l\'agence événementielle qui organise la fête des abonnés.',
    why: 'L\'agence n\'a pas accès au service de transfert sécurisé et veut « tout le fichier pour cibler les invitations ».',
    state: 'À instruire', end: '', comp: [], approvers: [], motif: '', alt: '' },
  { id: 'DRG-2026-04', from: 'pl', for: 'Comptabilité', rule: 'R-POS-01', meas: '', risk: '', at: '2026-07-01',
    ask: 'Port USB ouvert sur le poste de Paul Leroy pour la clé de signature des virements bancaires.',
    why: 'La banque fournit la signature sur clé USB ; un jeton compatible avec la liste blanche USB est commandé.',
    state: 'Accordée', end: '2026-12-31', comp: ['Port limité à l\'identifiant matériel de la clé bancaire', 'Analyse EDR à chaque insertion'], approvers: ['mc', 'cd'], motif: 'Besoin métier justifié, durée de 6 mois.', alt: '' },
];
RK.DRG_OUT = ['À instruire', 'Accordée', 'Refusée', 'Clôturée'];

// ===================================================================== laboratoire
RK.createLab = function (spec = {}) {
  const L = {
    v: 1, id: spec.id || 'lab', today: '2027-01-11',
    study: { name: 'Billetterie 2027', ref: 'EBIOS-2027-01', obj: '', scope: '', sponsor: '', cycleS: null, cycleO: null, start: '2027-01-11', state: 'Brouillon', thr: { danger: 2.5, control: 0.9 } },
    parts: [{ who: 'mc', role: 'pil', at: ['a1', 'a2'] }, { who: 'kh', role: 'tec', at: ['a1'] }],
    wk: { a1: 'Non commencé', a2: 'Non commencé', a3: 'Non commencé', a4: 'Non commencé', a5: 'Non commencé' },
    vm: RK.VM0.map(v => ({ id: v.id, keep: null, why: '', owner: '' })),
    bs: RK.BS0.map(b => ({ id: b.id, vm: b.vm.slice() })),
    er: RK.ER0.map(e => ({ id: e.id, imp: { mis: null, fin: null, jur: null, img: null, per: null } })),
    refs: RK.REFS0.map(r => ({ id: r.id, status: '' })),
    gaps: [],
    cp: RK.CP0.map(c => ({ id: c.id, m: null, r: null, a: null, keep: null, why: '' })),
    pp: RK.PP0.map(p => ({ id: p.id, d: p.d, p: p.p, m: p.m, c: p.c, crit: false })),
    ss: [
      { id: 'SS-02', cp: 'C5', path: ['PP5'], er: ['ER2'], t: 'Des cybercriminels volent la clé d\'API d\'un revendeur partenaire et aspirent le fichier clients', by: 'mc' },
      { id: 'SS-03', cp: 'C2', path: [], er: ['ER4'], t: 'Des revendeurs illicites automatisent les achats à l\'ouverture de la vente', by: 'mc' },
      { id: 'SS-04', cp: 'C3', path: [], er: ['ER3'], t: 'Des hacktivistes saturent la validation des billets à l\'ouverture des portes', by: 'mc' },
    ],
    so: [
      { id: 'SO-01', ss: '', nodes: [], edges: [] },
      { id: 'SO-02', ss: 'SS-02', nodes: ['B1', 'B2', 'B3', 'B4'], edges: [['B1', 'B2'], ['B2', 'B3'], ['B3', 'B4']] },
      { id: 'SO-03', ss: 'SS-03', nodes: ['C1', 'C2', 'C3', 'C4'], edges: [['C1', 'C2'], ['C2', 'C3'], ['C3', 'C4']] },
      { id: 'SO-04', ss: 'SS-04', nodes: ['D1', 'D2', 'D3', 'D4'], edges: [['D1', 'D2'], ['D2', 'D3'], ['D3', 'D4']] },
    ],
    risks: [
      { id: 'R2', so: 'SO-02', t: 'Vol du fichier clients par l\'API d\'un revendeur partenaire', owner: '', opt: '', review: '', acc: null, ins: null },
      { id: 'R3', so: 'SO-03', t: 'Accaparement des billets par des robots de revente', owner: '', opt: '', review: '', acc: null, ins: null },
      { id: 'R4', so: 'SO-04', t: 'Entrées bloquées par un déni de service un jour de match', owner: '', opt: '', review: '', acc: null, ins: null },
    ],
    pacs: [], validated: null, homol: null,
    soa: {},
    pssi: { version: '1.3', state: 'Publiée', approved: '2024-03-12', approver: 'gb', next: '2025-03-12', diffused: '2024-03-20', draft: false,
      rules: RK.RULES0.map(([id, dom, text, owner, docs]) => ({ id, dom, text, owner, docs: docs.slice(), meas: [], req: [], sla: null, status: 'En vigueur' })), seq: 1 },
    drg: clone(RK.DRG0),
    inbox: [],
    cmt: { date: '2027-02-01', top: [], msg: '', asks: [], state: 'Brouillon', snap: null },
    log: [], ui: {},
  };
  if (spec.setup) spec.setup(L, RK);
  return L;
};
RK.snapshot = L => JSON.stringify(Object.assign({}, L, { ui: { route: L.ui && L.ui.route } }));
RK.restore = (spec, json) => { const L = typeof json === 'string' ? JSON.parse(json) : clone(json); L.ui = L.ui || {}; return L; };
function log(L, op, msg, ref) { L.log.push({ d: L.today, op, msg, ref: ref || '' }); if (L.log.length > 300) L.log.shift(); }
RK.log = log;

// ===================================================================== requêtes
const Q = RK.q = {
  vm: (L, id) => L.vm.find(x => x.id === id), vm0: id => RK.VM0.find(x => x.id === id),
  bs: (L, id) => L.bs.find(x => x.id === id), bs0: id => RK.BS0.find(x => x.id === id),
  er: (L, id) => L.er.find(x => x.id === id), er0: id => RK.ER0.find(x => x.id === id),
  cp: (L, id) => L.cp.find(x => x.id === id), cp0: id => RK.CP0.find(x => x.id === id),
  pp: (L, id) => L.pp.find(x => x.id === id), pp0: id => RK.PP0.find(x => x.id === id),
  ss: (L, id) => L.ss.find(x => x.id === id), so: (L, id) => L.so.find(x => x.id === id),
  risk: (L, id) => L.risks.find(x => x.id === id), riskBySo: (L, so) => L.risks.find(x => x.so === so),
  act: id => RK.ACTS.find(x => x.id === id), meas: id => RK.MEAS.find(x => x.id === id),
  pacs: (L, id) => L.pacs.find(x => x.m === id), rule: (L, id) => L.pssi.rules.find(x => x.id === id),
  drg: (L, id) => L.drg.find(x => x.id === id), doc: id => RK.DOCS.find(x => x[0] === id),
};

// ===================================================================== calculs : atelier 1
RK.erG = function (L, id) {
  const e = Q.er(L, id); if (!e) return null; const v = Object.values(e.imp);
  if (v.some(x => !x)) return null; return Math.max(...v);
};
RK.erDriver = function (L, id) { const e = Q.er(L, id); const g = RK.erG(L, id); if (!g) return []; return RK.DIMS.filter(d => e.imp[d[0]] === g).map(d => d[1]); };
RK.vmKept = L => L.vm.filter(v => v.keep === true).map(v => v.id);
RK.a1Checks = function (L) {
  const out = []; const s = L.study;
  if (!s.obj) out.push(['ko', 'Objectif de l\'étude non renseigné']); if (!s.scope) out.push(['ko', 'Périmètre non renseigné']); if (!s.sponsor) out.push(['ko', 'Commanditaire non désigné']);
  if (!s.cycleS || !s.cycleO) out.push(['ko', 'Durées des cycles stratégique et opérationnel non renseignées']);
  if (L.vm.some(v => v.keep == null)) out.push(['ko', 'Des valeurs métier ne sont ni retenues ni écartées']);
  L.vm.filter(v => v.keep === true && !v.owner).forEach(v => out.push(['ko', `${v.id} : propriétaire non désigné`]));
  L.vm.filter(v => v.keep === false && String(v.why || '').trim().length < 10).forEach(v => out.push(['ko', `${v.id} écartée sans justification`]));
  L.bs.forEach(b => { if (!b.vm.some(x => RK.vmKept(L).includes(x))) out.push(['warn', `${b.id} n'est rattaché à aucune valeur métier retenue`]); });
  L.er.forEach(e => { if (!RK.erG(L, e.id)) out.push(['ko', `${e.id} : gravité non cotée sur toutes les dimensions`]); });
  L.refs.forEach(r => { if (!r.status) out.push(['ko', `Socle : état d'application de « ${RK.REFS0.find(x => x.id === r.id).label} » non renseigné`]); });
  if (!L.gaps.length) out.push(['warn', 'Aucun écart au socle enregistré']);
  return out;
};

// ===================================================================== calculs : atelier 3 (menace des parties prenantes)
RK.measOn = function (L, mid, opt = {}) {
  const p = Q.pacs(L, mid); if (!p || p.status === 'Abandonnée') return false;
  if (opt.ignoreDrg) return true;
  // une dérogation accordée et en cours suspend l'effet de la mesure qu'elle concerne
  return !L.drg.some(d => d.meas === mid && d.state === 'Accordée' && d.end && L.today <= d.end);
};
RK.ppVals = function (L, id, resid) {
  const p = Q.pp(L, id); const v = { d: p.d, p: p.p, m: p.m, c: p.c };
  if (resid) for (const m of RK.MEAS) { const e = m.eff.pp && m.eff.pp[id]; if (e && RK.measOn(L, m.id)) for (const k in e) v[k] = clamp(v[k] + e[k], 1, 4); }
  return v;
};
RK.threat = function (v, thr) {
  const expo = v.d * v.p, fiab = v.m * v.c, men = Math.round(expo / fiab * 100) / 100;
  const t = thr || { danger: 2.5, control: 0.9 };
  return { expo, fiab, men, zone: men >= t.danger ? 'danger' : men >= t.control ? 'control' : 'watch' };
};
RK.ppThreat = (L, id, resid) => RK.threat(RK.ppVals(L, id, resid), L.study.thr);

// ===================================================================== calculs : atelier 4 (vraisemblance d'un scénario opérationnel)
// vraisemblance d'une action : valeur de la bibliothèque (ou dynamique), plafonnée par les mesures actives et les compensations d'une dérogation en cours
RK.actV = function (L, aid, resid, o = {}) {
  const a = Q.act(aid); if (!a) return null; let v = a.v;
  if (a.dyn) { const c = Q.cp(L, a.dyn); if (c && c.a === 4) v = 3; }
  if (!resid) return v;
  for (const m of RK.MEAS) { const cap = m.eff.act && m.eff.act[aid]; if (cap && (o.without === m.id ? false : RK.measOn(L, m.id))) v = Math.min(v, cap); }
  for (const d of L.drg) if ((d.state === 'Accordée' && d.end && L.today <= d.end) || (o.drg && o.drg.id === d.id)) { const comp = o.drg && o.drg.id === d.id ? o.drg.comp : d.comp; for (const k of comp || []) { const c = RK.COMP.find(x => x[0] === k); if (c && c[2][aid]) v = Math.min(v, c[2][aid]); } }
  return v;
};
RK.phIdx = ph => RK.PHASES.findIndex(p => p[0] === ph);
RK.soCheck = function (L, so) {
  const out = []; const n = so.nodes; if (!n.length) return ['Aucune action élémentaire'];
  for (const ph of RK.PHASES) if (!n.some(id => Q.act(id).ph === ph[0])) out.push(`Aucune action dans la phase « ${ph[1]} »`);
  for (const [f, t] of so.edges) if (RK.phIdx(Q.act(t).ph) < RK.phIdx(Q.act(f).ph)) out.push(`Lien ${f} → ${t} : retour vers une phase antérieure`);
  for (const id of n) {
    const inc = so.edges.some(e => e[1] === id), outg = so.edges.some(e => e[0] === id); const ph = Q.act(id).ph;
    if (!inc && ph !== 'C') out.push(`${id} n'a pas de prédécesseur alors qu'il n'est pas en phase « Connaître »`);
    if (!outg && ph !== 'E') out.push(`${id} ne mène nulle part : chaque chemin doit finir en phase « Exploiter »`);
  }
  return out;
};
// chemins du graphe, des sources (sans prédécesseur) aux puits (sans successeur)
RK.paths = function (so) {
  const n = so.nodes, src = n.filter(id => !so.edges.some(e => e[1] === id)); const out = [];
  const walk = (id, acc) => { if (acc.length > 12 || acc.includes(id)) return; const nx = so.edges.filter(e => e[0] === id).map(e => e[1]); if (!nx.length) { out.push(acc.concat(id)); return; } nx.forEach(x => walk(x, acc.concat(id))); };
  src.forEach(s => walk(s, [])); return out;
};
// règle de calcul retenue par l'étude : un chemin vaut sa maille la plus faible, le scénario vaut son chemin le plus vraisemblable
RK.soV = function (L, so, resid, o) {
  if (!so || RK.soCheck(L, so).length) return null;
  const ps = RK.paths(so); if (!ps.length) return null;
  return Math.max(...ps.map(p => Math.min(...p.map(a => RK.actV(L, a, resid, o)))));
};

// ===================================================================== risques
RK.riskEr = function (L, r) { const so = Q.so(L, r.so); const ss = so && Q.ss(L, so.ss); return ss ? ss.er : []; };
RK.riskG = function (L, r, resid, o = {}) {
  const gs = RK.riskEr(L, r).map(e => RK.erG(L, e)).filter(Boolean); if (!gs.length) return null; let g = Math.max(...gs);
  if (resid) for (const m of RK.MEAS) { const d = m.eff.g && m.eff.g[r.id]; if (d && (o.without === m.id ? false : RK.measOn(L, m.id))) g = clamp(g + d, 1, 4); }
  return g;
};
RK.riskV = (L, r, resid, o) => RK.soV(L, Q.so(L, r.so), resid, o);
RK.riskLvl = function (L, r, resid, o) { const g = RK.riskG(L, r, resid, o), v = RK.riskV(L, r, resid, o); return g && v ? RK.level(g, v) : null; };
RK.riskInfo = function (L, r) {
  const gb = RK.riskG(L, r, false), vb = RK.riskV(L, r, false), gr = RK.riskG(L, r, true), vr = RK.riskV(L, r, true);
  return { gb, vb, lb: gb && vb ? RK.level(gb, vb) : null, gr, vr, lr: gr && vr ? RK.level(gr, vr) : null };
};
// mesures du catalogue qui agissent sur un risque (vraisemblance d'une de ses actions, gravité)
RK.measFor = function (L, r) {
  const so = Q.so(L, r.so); const nodes = so ? so.nodes : [];
  return RK.MEAS.filter(m => (m.eff.g && m.eff.g[r.id]) || Object.keys(m.eff.act || {}).some(a => nodes.includes(a))).map(m => m.id);
};
// niveau du risque pendant une dérogation (mesure suspendue, compensations proposées)
RK.riskDuringDrg = function (L, r, d) {
  const g = RK.riskG(L, r, true, { without: d.meas }); const v = RK.soV(L, Q.so(L, r.so), true, { without: d.meas, drg: d });
  return g && v ? { g, v, l: RK.level(g, v) } : null;
};
RK.pacsCost = L => L.pacs.filter(p => p.status !== 'Abandonnée').reduce((s, p) => s + Q.meas(p.m).cost, 0);
RK.topRisks = function (L, n = 3) {
  return L.risks.map(r => ({ r, i: RK.riskInfo(L, r) })).filter(x => x.i.lr != null)
    .sort((a, b) => b.i.lr - a.i.lr || b.i.gr - a.i.gr || b.i.vr - a.i.vr || (b.i.lb || 0) - (a.i.lb || 0) || a.r.id.localeCompare(b.r.id)).slice(0, n).map(x => x.r.id);
};
RK.requiredAcceptor = function (L, r) { const l = RK.riskInfo(L, r).lr; return l == null ? null : l === 0 ? 'any' : l === 1 ? 'owner' : l === 2 ? 'gb' : 'none'; };

// ===================================================================== indicateurs du tableau de bord
RK.kpi = function (L) {
  const live = L.pacs.filter(p => p.status !== 'Abandonnée');
  const late = live.filter(p => p.status === 'En retard' || (p.status !== 'Terminée' && p.due && p.due < L.today));
  const info = L.risks.map(r => RK.riskInfo(L, r));
  const brut = [0, 0, 0, 0], res = [0, 0, 0, 0]; info.forEach(i => { if (i.lb != null) brut[i.lb]++; if (i.lr != null) res[i.lr]++; });
  const drgActive = L.drg.filter(d => d.state === 'Accordée' && d.end >= L.today), drgExpired = L.drg.filter(d => d.state === 'Accordée' && d.end && d.end < L.today);
  const cost = RK.pacsCost(L);
  return { nMeas: live.length, done: live.filter(p => p.status === 'Terminée').length, late: late.length, lateIds: late.map(p => p.m), pctDone: live.length ? Math.round(live.filter(p => p.status === 'Terminée').length / live.length * 100) : 0,
    brut, res, above: info.filter(i => i.lr != null && i.lr >= 2).length, cost, over: Math.max(0, cost - RK.ENVELOPE), drgActive: drgActive.length, drgExpired: drgExpired.length,
    noOwner: L.risks.filter(r => !r.owner).length, reviewLate: L.risks.filter(r => !r.review || r.review < L.today).length };
};
RK.MSGS = [
  ['green', 'Tous les indicateurs sont au vert : la billetterie est sécurisée, le plan se déroule comme prévu.'],
  ['tech', 'Le score CVSS moyen baisse, 14 mesures de l\'annexe A sont couvertes et 3 règles de pare-feu ont été ajoutées.'],
  ['facts', 'Avant le derby, un risque d\'entrées bloquées remonte à cause d\'une campagne de déni de service : il faut décider d\'un financement complémentaire. Le reste du plan avance, avec un retard maîtrisé sur la télémaintenance couvert par une dérogation.'],
  ['fear', 'Une attaque majeure est probable dans les prochains jours : nous demandons de doubler le budget de la sécurité.'],
];
RK.ASKS = [['budget', 'Financement complémentaire du plan de traitement'], ['drg', 'Prolongation de la dérogation de télémaintenance'], ['accept', 'Acceptation temporaire d\'un risque élevé'], ['avoid', 'Arrêt du partenariat TicketPlus']];

// ===================================================================== alertes et recherche
RK.alerts = function (L) {
  const out = []; const k = RK.kpi(L);
  if (L.wk.a1 !== 'Validé') out.push({ lvl: 'info', t: 'Atelier 1 en cours : cadrage, valeurs métier, événements redoutés et socle de sécurité.', go: 'study' });
  if (k.above) out.push({ lvl: 'ko', t: `${k.above} risque(s) résiduel(s) au niveau élevé ou critique.`, go: 'matrix' });
  if (k.over) out.push({ lvl: 'warn', t: `Plan de traitement : ${eur(RK.pacsCost(L))} pour une enveloppe de ${eur(RK.ENVELOPE)} (dépassement de ${eur(k.over)}).`, go: 'pacs' });
  if (k.late) out.push({ lvl: 'warn', t: `${k.late} mesure(s) du plan en retard.`, go: 'pacs' });
  if (k.drgExpired) out.push({ lvl: 'ko', t: `${k.drgExpired} dérogation(s) échue(s) toujours active(s).`, go: 'drg' });
  L.drg.filter(d => d.state === 'À instruire').forEach(d => out.push({ lvl: 'warn', t: `Demande de dérogation ${d.id} à instruire (${RK.who(d.from)}).`, go: 'drg/' + d.id }));
  if (L.pssi.next < L.today) out.push({ lvl: 'warn', t: `Revue annuelle de la PSSI dépassée depuis le ${DT.fr(L.pssi.next)}.`, go: 'pssi' });
  L.inbox.filter(m => !m.read).forEach(m => out.push({ lvl: 'info', t: `Message de ${m.from} : ${m.t}`, go: 'inbox' }));
  return out;
};
RK.search = function (L, q) {
  const n = norm(q); if (n.length < 2) return []; const out = [];
  RK.ER0.forEach(e => { if (norm(e.id + ' ' + e.label).includes(n)) out.push(['Événement redouté', e.id + ' · ' + e.label, 'er/' + e.id]); });
  RK.PP0.forEach(p => { if (norm(p.name + ' ' + p.role).includes(n)) out.push(['Partie prenante', p.name + ' · ' + p.role, 'eco/' + p.id]); });
  L.risks.forEach(r => { if (norm(r.id + ' ' + r.t).includes(n)) out.push(['Risque', r.id + ' · ' + r.t, 'register']); });
  RK.MEAS.forEach(m => { if (norm(m.id + ' ' + m.t).includes(n)) out.push(['Mesure', m.id + ' · ' + m.t, 'pacs']); });
  L.pssi.rules.forEach(r => { if (norm(r.id + ' ' + r.text).includes(n)) out.push(['Règle PSSI', r.id + ' · ' + r.text, 'pssi/' + r.id]); });
  L.drg.forEach(d => { if (norm(d.id + ' ' + d.ask).includes(n)) out.push(['Dérogation', d.id + ' · ' + d.for, 'drg/' + d.id]); });
  RK.ACTS.forEach(a => { if (norm(a.id + ' ' + a.t + ' ' + a.tech).includes(n)) out.push(['Action élémentaire', a.id + ' · ' + a.t, 'lib/acts']); });
  return out.slice(0, 14);
};

// ===================================================================== actions
const A = RK.A = {};
RK.act = function (L, op, a = {}) { const f = A[op]; if (!f) err(`Action inconnue : ${op}`); const r = f(L, a); return r; };
const touch = (L, k) => { if (L.wk[k] === 'Non commencé') L.wk[k] = 'En cours'; if (L.wk[k] === 'Validé') L.wk[k] = 'En cours'; };
const okLvl = (v, max = 4) => { const n = +v; if (!(n >= 1 && n <= max && Math.round(n) === n)) err('Valeur de cotation invalide (1 à 4).'); return n; };

// ---- étude et participants
A['study.set'] = (L, { field, value }) => {
  const s = L.study;
  if (field === 'obj') { if (!RK.OBJECTIVES.some(o => o[0] === value)) err('Choisis un objectif dans la liste.'); s.obj = value; }
  else if (field === 'scope') { if (!RK.SCOPES.some(o => o[0] === value)) err('Choisis un périmètre dans la liste.'); s.scope = value; }
  else if (field === 'sponsor') { if (!RK.PEOPLE[value] || value === 'me') err('Choisis le commanditaire parmi les personnes d\'Aurora.'); s.sponsor = value; }
  else if (field === 'cycleS' || field === 'cycleO') { const n = parseNum(value); if (!(n >= 1 && n <= 120)) err('Durée en mois invalide (1 à 120).'); s[field] = Math.round(n); }
  else if (field === 'name') { need(String(value || '').trim(), 'Nomme l\'étude.'); s.name = String(value).trim().slice(0, 80); }
  else if (field === 'thr') { const d = parseNum(value.danger), c = parseNum(value.control); if (!(d > 0 && c > 0 && c < d)) err('Le seuil de contrôle doit être positif et inférieur au seuil de danger.'); s.thr = { danger: d, control: c }; }
  else err('Champ inconnu.');
  touch(L, 'a1'); log(L, 'study', `Cadre de l'étude : ${field} mis à jour`); return s;
};
A['part.set'] = (L, { who, role, at }) => {
  if (!RK.PEOPLE[who]) err('Personne inconnue.'); if (!RK.PROLES.some(r => r[0] === role)) err('Choisis un rôle dans l\'étude.');
  const ats = (at || []).filter(x => RK.ATELIERS.some(a => a[0] === x)); if (!ats.length) err('Coche au moins un atelier auquel la personne participe.');
  if (role === 'cmd' && L.parts.some(p => p.role === 'cmd' && p.who !== who)) err('L\'étude a déjà un commanditaire : une seule personne porte la décision.');
  let p = L.parts.find(x => x.who === who); if (!p) { p = { who }; L.parts.push(p); }
  p.role = role; p.at = ats; touch(L, 'a1'); log(L, 'part', `${RK.who(who)} : ${RK.PROLES.find(r => r[0] === role)[1].split(' (')[0]}, ateliers ${ats.map(x => x.slice(1)).join(', ')}`); return p;
};
A['part.del'] = (L, { who }) => { L.parts = L.parts.filter(p => p.who !== who); log(L, 'part', `${RK.who(who)} retiré des participants`); return true; };

// ---- atelier 1
A['vm.set'] = (L, { id, keep, why, owner }) => {
  const v = Q.vm(L, id) || err('Valeur métier inconnue.');
  if (keep !== undefined) v.keep = keep === null ? null : !!keep;
  if (why !== undefined) v.why = String(why || '').slice(0, 300);
  if (owner !== undefined) { if (owner && !RK.PEOPLE[owner]) err('Personne inconnue.'); v.owner = owner || ''; }
  if (v.keep === false && String(v.why || '').trim().length < 10) err('Écarter une valeur métier demande une justification (10 caractères au moins) : le dossier doit dire pourquoi elle est hors périmètre.');
  if (v.keep === false) { v.owner = ''; L.bs.forEach(b => { b.vm = b.vm.filter(x => x !== id); }); }
  touch(L, 'a1'); log(L, 'vm', `${id} ${v.keep === true ? 'retenue' : v.keep === false ? 'écartée' : 'à qualifier'}${v.owner ? ', propriétaire ' + RK.who(v.owner) : ''}`, id); return v;
};
A['bs.link'] = (L, { id, vm, on }) => {
  const b = Q.bs(L, id) || err('Bien support inconnu.'); const v = Q.vm(L, vm) || err('Valeur métier inconnue.');
  if (on && v.keep === false) err(`${vm} est écartée du périmètre : on n'y rattache pas de bien support.`);
  b.vm = on ? [...new Set(b.vm.concat(vm))] : b.vm.filter(x => x !== vm); touch(L, 'a1'); log(L, 'bs', `${id} ${on ? 'rattaché à' : 'détaché de'} ${vm}`, id); return b;
};
A['er.rate'] = (L, { id, dim, v }) => {
  const e = Q.er(L, id) || err('Événement redouté inconnu.'); if (!RK.DIMS.some(d => d[0] === dim)) err('Dimension d\'impact inconnue.');
  e.imp[dim] = v == null || v === '' ? null : okLvl(v); touch(L, 'a1');
  const g = RK.erG(L, id); log(L, 'er', `${id} : ${RK.DIMS.find(d => d[0] === dim)[1]} = ${e.imp[dim] || '—'}${g ? ` → gravité ${RK.GLAB[g]}` : ''}`, id); return e;
};
A['ref.set'] = (L, { id, status }) => { const r = L.refs.find(x => x.id === id) || err('Référentiel inconnu.'); if (!RK.REF_STATUS.includes(status)) err('État d\'application inconnu.'); r.status = status; touch(L, 'a1'); log(L, 'socle', `${id} : ${status}`); return r; };
A['gap.add'] = (L, { id, why }) => {
  const g = RK.GAPS.find(x => x.id === id) || err('Écart inconnu.'); if (L.gaps.some(x => x.id === id)) err('Cet écart est déjà enregistré.');
  need(String(why || '').trim(), 'Décris l\'écart constaté (justification ou conséquence).');
  L.gaps.push({ id, why: String(why).trim().slice(0, 300) }); touch(L, 'a1'); log(L, 'socle', `Écart ${id} enregistré`, id); return g;
};
A['gap.del'] = (L, { id }) => { L.gaps = L.gaps.filter(x => x.id !== id); log(L, 'socle', `Écart ${id} retiré`, id); return true; };
A['wk.validate'] = (L, { a }) => {
  if (!L.wk[a]) err('Atelier inconnu.');
  const k = RK.wkChecks(L, a).filter(c => c[0] === 'ko'); if (k.length) err(`Impossible de valider : ${k[0][1]}${k.length > 1 ? ` (et ${k.length - 1} autre(s) point(s))` : ''}.`);
  L.wk[a] = 'Validé'; if (a === 'a1') L.study.state = 'En cours'; log(L, 'wk', `${RK.ATELIERS.find(x => x[0] === a)[1]} validé`); return true;
};
RK.wkChecks = function (L, a) {
  if (a === 'a1') return RK.a1Checks(L);
  if (a === 'a2') { const o = []; L.cp.forEach(c => { if (!RK.pert(c)) o.push(['ko', `${c.id} : cotation incomplète`]); else if (c.keep == null) o.push(['ko', `${c.id} : ni retenu ni écarté`]); else if (c.keep === false && String(c.why || '').trim().length < 10) o.push(['ko', `${c.id} écarté sans justification`]); }); return o; }
  if (a === 'a3') { const o = []; L.pp.forEach(p => { const t = RK.ppThreat(L, p.id, false); if (t.zone === 'danger' && !p.crit) o.push(['ko', `${p.id} est en zone de danger mais n'est pas marquée critique`]); }); if (!L.ss.some(s => s.path.length)) o.push(['ko', 'Aucun scénario stratégique ne passe par l\'écosystème']); return o; }
  if (a === 'a4') { const o = []; L.so.forEach(s => { if (s.ss && RK.soCheck(L, s).length) o.push(['ko', `${s.id} : graphe d'attaque incomplet`]); }); if (!Q.riskBySo(L, 'SO-01')) o.push(['ko', 'Le risque issu de SO-01 n\'est pas créé']); return o; }
  if (a === 'a5') { const o = []; L.risks.forEach(r => { if (!r.opt) o.push(['ko', `${r.id} : option de traitement non choisie`]); }); if (RK.pacsCost(L) > RK.ENVELOPE) o.push(['ko', 'Le plan dépasse l\'enveloppe']); return o; }
  return [];
};

// ---- atelier 2
A['cp.rate'] = (L, { id, crit, v }) => {
  const c = Q.cp(L, id) || err('Couple inconnu.'); if (!RK.CRIT[crit]) err('Critère inconnu.');
  c[crit] = v == null || v === '' ? null : okLvl(v); touch(L, 'a2');
  const p = RK.pert(c); log(L, 'cp', `${id} : ${RK.CRIT[crit][0]} = ${c[crit] || '—'}${p ? ` → pertinence ${p.t} (${p.s})` : ''}`, id); return c;
};
A['cp.keep'] = (L, { id, keep, why }) => {
  const c = Q.cp(L, id) || err('Couple inconnu.'); const p = RK.pert(c); if (!p) err('Cote d\'abord la motivation, les ressources et l\'activité.');
  if (why !== undefined) c.why = String(why || '').slice(0, 300);
  if (keep === false && String(c.why || '').trim().length < 10) err('Écarter un couple demande une justification (10 caractères au moins).');
  if (keep === true && p.lvl === 0 && String(c.why || '').trim().length < 10) err('Ce couple a une pertinence faible : justifie pourquoi tu le retiens malgré tout.');
  c.keep = keep == null ? null : !!keep;
  if (c.keep === false) { const used = L.ss.filter(s => s.cp === id); if (used.length) err(`${id} est utilisé par ${used.map(s => s.id).join(', ')} : supprime d'abord le scénario stratégique.`); }
  touch(L, 'a2'); log(L, 'cp', `${id} ${c.keep ? 'retenu' : 'écarté'}`, id); return c;
};

// ---- atelier 3
A['pp.rate'] = (L, { id, crit, v }) => {
  const p = Q.pp(L, id) || err('Partie prenante inconnue.'); if (!RK.PPCRIT[crit]) err('Critère inconnu.');
  p[crit] = okLvl(v); touch(L, 'a3'); const t = RK.ppThreat(L, id, false);
  log(L, 'pp', `${Q.pp0(id).name} : ${RK.PPCRIT[crit][0]} = ${p[crit]} → menace ${num(t.men, 2)} (${RK.ZONES[t.zone]})`, id); return p;
};
A['pp.crit'] = (L, { id, on }) => { const p = Q.pp(L, id) || err('Partie prenante inconnue.'); p.crit = !!on; touch(L, 'a3'); log(L, 'pp', `${Q.pp0(id).name} ${on ? 'marquée critique' : 'n\'est plus critique'}`, id); return p; };
A['ss.add'] = (L, { cp, path, er, t }) => {
  const c = Q.cp(L, cp) || err('Choisis un couple source de risque / objectif visé.'); if (c.keep !== true) err(`${cp} n'est pas retenu à l'atelier 2 : un scénario stratégique part d'un couple retenu.`);
  const ers = (er || []).filter(x => Q.er(L, x)); if (!ers.length) err('Choisis au moins un événement redouté atteint.');
  const pth = (path || []).filter(x => Q.pp(L, x)); need(String(t || '').trim(), 'Décris le scénario en une phrase.');
  let k = 1; while (L.ss.some(s => s.id === 'SS-' + p2(k))) k++; const id = 'SS-' + p2(k);
  const ss = { id, cp, path: pth, er: ers, t: String(t).trim().slice(0, 200), by: 'me' }; L.ss.push(ss);
  if (pth.length && !L.so.some(s => s.ss === id)) { const free = L.so.find(s => !s.ss); if (free) free.ss = id; }
  touch(L, 'a3'); log(L, 'ss', `${id} créé : ${cp} → ${pth.map(x => Q.pp0(x).name).join(' → ') || 'attaque directe'} → ${ers.join(', ')}`, id); return ss;
};
A['ss.del'] = (L, { id }) => {
  const ss = Q.ss(L, id) || err('Scénario inconnu.'); if (ss.by !== 'me') err('Ce scénario a été établi en atelier avec Marion : on ne le supprime pas seul.');
  const so = L.so.find(s => s.ss === id); if (so && Q.riskBySo(L, so.id)) err('Un risque est déjà issu de ce scénario.');
  if (so) so.ss = ''; L.ss = L.ss.filter(s => s.id !== id); log(L, 'ss', `${id} supprimé`, id); return true;
};
A['ss.link'] = (L, { ss, so }) => {
  const S = Q.ss(L, ss) || err('Scénario stratégique inconnu.'); const O = Q.so(L, so) || err('Scénario opérationnel inconnu.');
  if (O.ss && O.ss !== ss && Q.riskBySo(L, so)) err('Ce scénario opérationnel porte déjà un risque.');
  L.so.forEach(x => { if (x.ss === ss) x.ss = ''; }); O.ss = ss; log(L, 'so', `${so} rattaché à ${ss}`, so); return O;
};

// ---- atelier 4
A['so.node'] = (L, { so, a, on }) => {
  const S = Q.so(L, so) || err('Scénario opérationnel inconnu.'); if (so !== 'SO-01') err('Ce graphe a été validé en atelier : il est en lecture seule.');
  const act = Q.act(a) || err('Action élémentaire inconnue.'); if (act.so !== so) err('Cette action appartient à un autre mode opératoire.');
  if (on) { if (!S.nodes.includes(a)) S.nodes.push(a); } else { S.nodes = S.nodes.filter(x => x !== a); S.edges = S.edges.filter(e => e[0] !== a && e[1] !== a); }
  touch(L, 'a4'); log(L, 'so', `${so} : ${on ? 'ajout' : 'retrait'} de ${a}`, so); return S;
};
A['so.edge'] = (L, { so, from, to, on }) => {
  const S = Q.so(L, so) || err('Scénario opérationnel inconnu.'); if (so !== 'SO-01') err('Ce graphe a été validé en atelier : il est en lecture seule.');
  if (!S.nodes.includes(from) || !S.nodes.includes(to)) err('Les deux actions doivent figurer dans le graphe.'); if (from === to) err('Une action ne peut pas mener à elle-même.');
  if (on && RK.phIdx(Q.act(to).ph) < RK.phIdx(Q.act(from).ph)) err(`Un lien ne revient pas en arrière : ${Q.act(from).ph === 'E' ? 'Exploiter' : RK.PHASES[RK.phIdx(Q.act(from).ph)][1]} ne précède pas ${RK.PHASES[RK.phIdx(Q.act(to).ph)][1]}.`);
  S.edges = S.edges.filter(e => !(e[0] === from && e[1] === to)); if (on) S.edges.push([from, to]);
  touch(L, 'a4'); log(L, 'so', `${so} : lien ${from} → ${to} ${on ? 'ajouté' : 'retiré'}`, so); return S;
};
A['risk.create'] = (L, { so, owner, t }) => {
  const S = Q.so(L, so) || err('Scénario opérationnel inconnu.'); if (!S.ss) err('Rattache d\'abord ce scénario opérationnel à un scénario stratégique.');
  if (Q.riskBySo(L, so)) err('Un risque est déjà issu de ce scénario.'); const e = RK.soCheck(L, S); if (e.length) err(`Graphe incomplet : ${e[0]}.`);
  if (!RK.PEOPLE[owner]) err('Désigne le propriétaire du risque.');
  const r = { id: 'R1', so, t: String(t || 'Rançongiciel sur la billetterie par la télémaintenance de l\'éditeur').slice(0, 160), owner, opt: '', review: '', acc: null, ins: null };
  if (L.risks.some(x => x.id === 'R1')) r.id = 'R' + (L.risks.length + 1);
  L.risks.unshift(r); const i = RK.riskInfo(L, r); log(L, 'risk', `${r.id} créé : gravité ${i.gb}, vraisemblance ${i.vb}, niveau ${RK.LEVELS[i.lb]}`, r.id); return r;
};
A['risk.set'] = (L, { id, patch }) => {
  const r = Q.risk(L, id) || err('Risque inconnu.'); const p = patch || {};
  if ('owner' in p) { if (!RK.PEOPLE[p.owner]) err('Personne inconnue.'); r.owner = p.owner; }
  if ('opt' in p) {
    if (p.opt && !RK.OPTS.includes(p.opt)) err('Option de traitement inconnue.');
    if (p.opt === 'Éviter' && id === 'R2') err('Éviter R2 veut dire arrêter la revente partenaire : 9 % des ventes. Antoine Renaud refuse tant que la réduction n\'a pas été essayée ; c\'est une décision de direction, pas d\'atelier.');
    if (p.opt === 'Éviter') err('Éviter ce risque reviendrait à renoncer à l\'activité concernée : ce n\'est pas envisageable pour la billetterie.');
    if (p.opt === 'Transférer') err('Le transfert (assurance, contrat) ne fait pas baisser la vraisemblance ni la gravité : choisis l\'option principale, puis enregistre le transfert dans la fiche du risque.');
    r.opt = p.opt || '';
  }
  if ('review' in p) { if (p.review && !DT.ok(p.review)) err('Date de revue invalide.'); if (p.review && p.review < L.today) err('La prochaine revue ne peut pas être dans le passé.'); r.review = p.review || ''; }
  touch(L, 'a5'); log(L, 'risk', `${id} mis à jour`, id); return r;
};
A['risk.accept'] = (L, { id, by, until, cond }) => {
  const r = Q.risk(L, id) || err('Risque inconnu.'); const i = RK.riskInfo(L, r); if (i.lr == null) err('Niveau résiduel non calculable.');
  if (!r.owner) err('Le risque n\'a pas de propriétaire.');
  if (!DT.ok(until) || until <= L.today) err('Date de fin de validité invalide.');
  if (i.lr === 3) err('Un risque résiduel critique n\'est pas acceptable : il doit être traité.');
  if (i.lr === 2 && by !== 'gb') err('Un risque résiduel élevé ne peut être accepté que par le directeur général.');
  if (i.lr === 2 && DT.diff(L.today, until) > 183) err('Acceptation d\'un risque élevé : 6 mois au plus.');
  if (i.lr === 1 && by !== r.owner && by !== 'gb') err(`Un risque résiduel moyen est accepté par son propriétaire (${RK.who(r.owner)}) ou par la direction générale.`);
  if (DT.diff(L.today, until) > 366) err('Une acceptation se revoit au moins une fois par an : 12 mois au plus.');
  if (!RK.PEOPLE[by] || ['me', 'mc', 'kh'].includes(by) && i.lr > 0) err('Le RSSI, la DSI et toi instruisez le dossier : l\'acceptation revient au métier ou à la direction.');
  r.acc = { by, at: L.today, until, lvl: i.lr, g: i.gr, v: i.vr, cond: String(cond || '').trim().slice(0, 300) }; r.review = r.review && r.review < until ? r.review : until;
  log(L, 'risk', `${id} : risque résiduel ${RK.LEVELS[i.lr]} accepté par ${RK.who(by)} jusqu'au ${DT.fr(until)}`, id); return r;
};
A['risk.transfer'] = (L, { id, insurer, cap, ded, cond }) => {
  const r = Q.risk(L, id) || err('Risque inconnu.'); need(String(insurer || '').trim(), 'Indique l\'assureur ou le contrat.');
  const c = parseNum(cap), d = parseNum(ded); if (!(c > 0)) err('Plafond de garantie invalide.'); if (!(d >= 0)) err('Franchise invalide.');
  r.ins = { insurer: String(insurer).trim().slice(0, 80), cap: c, ded: d, cond: (cond || []).slice(0, 6) };
  log(L, 'risk', `${id} : transfert partiel vers ${r.ins.insurer} (plafond ${eur(c)}, franchise ${eur(d)})`, id); return r;
};

// ---- atelier 5 : PACS
A['meas.add'] = (L, { id }) => {
  const m = Q.meas(id) || err('Mesure inconnue.'); let p = Q.pacs(L, id);
  if (p && p.status !== 'Abandonnée') err('Cette mesure est déjà dans le plan.');
  if (p) p.status = 'Prévue'; else { p = { m: id, owner: '', due: '', status: 'Prévue', frein: '', added: L.today }; L.pacs.push(p); }
  touch(L, m.kind === 'eco' ? 'a3' : 'a5'); log(L, 'pacs', `${id} ajoutée au plan (${eur(m.cost)})`, id); return p;
};
A['meas.del'] = (L, { id }) => {
  const p = Q.pacs(L, id) || err('Mesure absente du plan.'); if (p.status === 'Terminée') err('Une mesure terminée reste dans le plan : elle fait partie de l\'historique.');
  L.pacs = L.pacs.filter(x => x.m !== id); log(L, 'pacs', `${id} retirée du plan`, id); return true;
};
A['meas.set'] = (L, { id, patch }) => {
  const p = Q.pacs(L, id) || err('Mesure absente du plan.'); const x = patch || {};
  if ('owner' in x) { if (x.owner && !RK.PEOPLE[x.owner]) err('Personne inconnue.'); p.owner = x.owner || ''; }
  if ('due' in x) { if (x.due && !DT.ok(x.due)) err('Échéance invalide.'); if (x.due && x.due < L.today && p.status !== 'Terminée') err('L\'échéance d\'une mesure à venir ne peut pas être dans le passé.'); if (x.due && x.due > '2027-12-31') err('Le plan couvre l\'exercice 2027 : échéance au 31 décembre 2027 au plus tard.'); p.due = x.due || ''; }
  if ('status' in x) { if (!RK.PACS_STATUS.includes(x.status)) err('Statut inconnu.'); p.status = x.status; if (x.status === 'Terminée') p.doneAt = L.today; }
  if ('frein' in x) p.frein = String(x.frein || '').slice(0, 300);
  if (p.status === 'En retard' && String(p.frein || '').trim().length < 10) err('Une mesure en retard doit dire ce qui la freine.');
  log(L, 'pacs', `${id} mise à jour (${p.status}${p.owner ? ', ' + RK.who(p.owner) : ''}${p.due ? ', ' + DT.fr(p.due) : ''})`, id); return p;
};
A['pacs.validate'] = (L, { by }) => {
  if (by !== L.study.sponsor && by !== 'gb') err('Le plan et les risques résiduels sont validés par le commanditaire de l\'étude.');
  if (by !== 'gb') err('Seul le directeur général peut engager Aurora sur le plan de traitement.');
  const k = RK.wkChecks(L, 'a5').filter(c => c[0] === 'ko'); if (k.length) err(k[0][1] + '.');
  if (L.pacs.some(p => p.status !== 'Abandonnée' && (!p.owner || !p.due))) err('Chaque mesure du plan doit avoir un responsable et une échéance.');
  for (const r of L.risks) { const i = RK.riskInfo(L, r); if (i.lr >= 2) err(`${r.id} reste au niveau ${RK.LEVELS[i.lr]} : traite-le ou fais-le accepter avant la validation.`); if (i.lr === 1 && (!r.acc || r.acc.lvl !== 1)) err(`${r.id} (moyen) n'a pas d'acceptation formelle de son propriétaire.`); }
  L.validated = { by, at: L.today, cost: RK.pacsCost(L), res: L.risks.map(r => [r.id, RK.riskInfo(L, r).lr]) }; L.wk.a5 = 'Validé';
  log(L, 'pacs', `PACS et risques résiduels validés par ${RK.who(by)} (${eur(L.validated.cost)})`); return L.validated;
};
A['soa.set'] = (L, { ctrl, app, just, impl }) => {
  if (!RK.ISO[ctrl]) err('Mesure de l\'annexe A inconnue dans ce périmètre.'); const s = L.soa[ctrl] = L.soa[ctrl] || { app: null, just: '', impl: '' };
  if (app !== undefined) s.app = app === null ? null : !!app;
  if (just !== undefined) { if (just && !RK.SOA_JUST.includes(just)) err('Justification inconnue.'); s.just = just || ''; }
  if (impl !== undefined) s.impl = impl;
  if (s.app === false && s.just && s.just !== RK.SOA_JUST[3]) err('Une mesure exclue se justifie par son absence de pertinence.');
  if (s.app === true && s.just === RK.SOA_JUST[3]) err('Une mesure applicable ne peut pas être justifiée comme « exclue ».');
  log(L, 'soa', `Annexe A ${ctrl} : ${s.app === true ? 'applicable' : s.app === false ? 'exclue' : 'à qualifier'}${s.just ? ' (' + s.just + ')' : ''}`); return s;
};
A['homol.decide'] = (L, { decision, by, months, cond }) => {
  if (!['Homologation', 'Homologation provisoire (avec réserves)', 'Refus d\'homologation'].includes(decision)) err('Décision inconnue.');
  if (by !== 'gb') err('L\'autorité d\'homologation est la personne qui assume les risques pour l\'organisation : ici, le directeur général.');
  const m = parseNum(months); if (decision !== 'Refus d\'homologation' && !(m >= 1 && m <= 60)) err('Durée de validité invalide.');
  const pending = L.pacs.filter(p => p.status !== 'Terminée' && p.status !== 'Abandonnée').length;
  if (decision === 'Homologation' && pending) err(`${pending} mesure(s) du plan ne sont pas encore réalisées : une homologation sans réserve ne serait pas sincère.`);
  if (decision !== 'Refus d\'homologation' && !L.validated) err('Le plan de traitement et les risques résiduels doivent être validés avant la décision d\'homologation.');
  L.homol = { decision, by, at: L.today, months: m || 0, until: m ? DT.addMonths(L.today, m) : '', cond: String(cond || '').trim().slice(0, 400) };
  log(L, 'homol', `${decision} signée par ${RK.who(by)}${m ? ` pour ${m} mois` : ''}`); return L.homol;
};

// ---- PSSI
const ruleCheck = r => { if (!RK.DOMAINS.includes(r.dom)) err('Choisis le domaine de la règle.'); if (String(r.text || '').trim().length < 20) err('Rédige la règle (20 caractères au moins) : une phrase vérifiable.'); };
A['pssi.draft'] = (L) => {
  const P = L.pssi; if (P.draft) err('Une nouvelle version est déjà en préparation.');
  P.draft = true; P.prev = P.version; P.version = (Math.floor(parseFloat(P.version)) + 1) + '.0'; P.state = 'Brouillon'; log(L, 'pssi', `Version ${P.version} de la PSSI ouverte en brouillon`); return P;
};
const needDraft = L => { if (!L.pssi.draft) err('La PSSI publiée ne se modifie pas directement : crée d\'abord une nouvelle version (brouillon).'); };
A['rule.add'] = (L, r) => {
  needDraft(L); ruleCheck(r); const P = L.pssi; const pre = { 'Prestataires et accès distants': 'PRE', 'Identités et accès': 'IAM', 'Mises à jour et vulnérabilités': 'MAJ', 'Sauvegarde et continuité': 'SAV', 'Postes de travail': 'POS', 'Réseau et cloisonnement': 'RES', Sensibilisation: 'SEN', 'Protection des données personnelles': 'DON', 'Organisation et responsabilités': 'ORG', 'Journalisation et détection': 'LOG' }[r.dom];
  const n = P.rules.filter(x => x.id.startsWith('R-' + pre)).length + 1; const id = `R-${pre}-${p2(n)}`;
  if (r.owner && !RK.PEOPLE[r.owner]) err('Personne inconnue.');
  const rule = { id, dom: r.dom, text: String(r.text).trim().slice(0, 400), owner: r.owner || '', docs: (r.docs || []).filter(d => Q.doc(d)), meas: (r.meas || []).filter(m => Q.meas(m)), req: (r.req || []).filter(q => RK.REQS.some(x => x[0] === q)), sla: null, status: 'En vigueur', isNew: true };
  P.rules.push(rule); log(L, 'pssi', `Règle ${id} ajoutée (${r.dom})`, id); return rule;
};
A['rule.set'] = (L, { id, patch }) => {
  needDraft(L); const r = Q.rule(L, id) || err('Règle inconnue.'); const p = patch || {};
  if ('text' in p) { if (String(p.text || '').trim().length < 20) err('Rédige la règle (20 caractères au moins).'); r.text = String(p.text).trim().slice(0, 400); }
  if ('owner' in p) { if (p.owner && !RK.PEOPLE[p.owner]) err('Personne inconnue.'); r.owner = p.owner || ''; }
  if ('docs' in p) r.docs = (p.docs || []).filter(d => Q.doc(d));
  if ('meas' in p) r.meas = (p.meas || []).filter(m => Q.meas(m));
  if ('req' in p) r.req = (p.req || []).filter(q => RK.REQS.some(x => x[0] === q));
  if ('sla' in p) { const s = p.sla; if (s) { const o = {}; for (const k of ['P1', 'P2', 'P3', 'P4']) { const v = parseNum(s[k]); if (!(v > 0)) err(`Délai ${k} invalide.`); o[k] = v; } if (!(o.P1 <= o.P2 && o.P2 <= o.P3 && o.P3 <= o.P4)) err('Les délais doivent croître de P1 à P4.'); r.sla = o; } else r.sla = null; }
  r.edited = true; log(L, 'pssi', `Règle ${id} modifiée`, id); return r;
};
A['rule.retire'] = (L, { id }) => { needDraft(L); const r = Q.rule(L, id) || err('Règle inconnue.'); r.status = r.status === 'Retirée' ? 'En vigueur' : 'Retirée'; log(L, 'pssi', `Règle ${id} : ${r.status}`, id); return r; };
A['pssi.approve'] = (L, { by, next }) => {
  const P = L.pssi; if (!P.draft) err('Aucune version en brouillon à approuver.');
  if (by !== 'gb') err('La PSSI est approuvée par la direction générale : c\'est elle qui engage l\'organisation (et qui en répond, NIS 2, article 20).');
  const live = P.rules.filter(r => r.status === 'En vigueur'); const noOwner = live.filter(r => !r.owner); if (noOwner.length) err(`${noOwner.length} règle(s) sans responsable : ${noOwner.map(r => r.id).join(', ')}.`);
  if (!DT.ok(next) || next <= L.today) err('Date de la prochaine revue invalide.'); if (DT.diff(L.today, next) > 366) err('La PSSI d\'Aurora se revoit au moins une fois par an.');
  P.draft = false; P.state = 'Approuvée'; P.approved = L.today; P.approver = by; P.next = next; P.diffused = null; log(L, 'pssi', `PSSI ${P.version} approuvée par ${RK.who(by)}, prochaine revue le ${DT.fr(next)}`); return P;
};
A['pssi.diffuse'] = (L) => { const P = L.pssi; if (P.state !== 'Approuvée') err('Seule une version approuvée se diffuse.'); P.state = 'Publiée'; P.diffused = L.today; log(L, 'pssi', `PSSI ${P.version} publiée sur l'intranet et diffusée à tous les collaborateurs et prestataires`); return P; };

// ---- dérogations
A['drg.decide'] = (L, { id, decision, end, comp, approvers, motif, alt }) => {
  const d = Q.drg(L, id) || err('Dérogation inconnue.'); if (d.state !== 'À instruire') err('Cette demande a déjà été instruite.');
  need(String(motif || '').trim(), 'Motive la décision : elle sera lue par le demandeur et par l\'auditeur.');
  if (decision === 'Refusée') {
    if (String(alt || '').trim().length < 10) err('Un refus sans solution de remplacement pousse au contournement : propose une alternative.');
    d.state = 'Refusée'; d.motif = String(motif).trim().slice(0, 300); d.alt = String(alt).trim().slice(0, 300); d.decidedAt = L.today;
    log(L, 'drg', `${id} refusée`, id); return d;
  }
  if (decision !== 'Accordée') err('Décision inconnue.');
  if (!DT.ok(end) || end <= L.today) err('Date de fin invalide.'); if (DT.diff(L.today, end) > 183) err('Une dérogation dure 6 mois au plus (PSSI, section 5).');
  const cs = (comp || []).filter(k => RK.COMP.some(c => c[0] === k)); if (cs.length < 2) err('Au moins deux mesures compensatoires.');
  const r = d.risk ? Q.risk(L, d.risk) : null; let lvl = 1;
  if (r) { const x = RK.riskDuringDrg(L, r, Object.assign({}, d, { comp: cs })); lvl = x ? x.l : 1; }
  if (lvl === 3) err('Pendant la dérogation, le risque serait critique : refuse ou renforce les compensations.');
  const ap = approvers || []; if (!ap.includes('mc')) err('Le RSSI instruit et vise chaque dérogation.');
  if (lvl === 2 && !ap.includes('gb')) err('Pendant la dérogation, le risque serait élevé : la direction générale doit approuver.');
  if (r && r.owner && !ap.includes(r.owner) && !ap.includes('gb')) err(`Le propriétaire du risque ${r.id} (${RK.who(r.owner)}) doit approuver.`);
  Object.assign(d, { state: 'Accordée', end, comp: cs, approvers: ap.slice(), motif: String(motif).trim().slice(0, 300), alt: '', decidedAt: L.today, lvl, start: L.today });
  log(L, 'drg', `${id} accordée jusqu'au ${DT.fr(end)} (risque pendant la dérogation : ${RK.LEVELS[lvl]})`, id); return d;
};
A['drg.extend'] = (L, { id, end, approvers, motif }) => {
  const d = Q.drg(L, id) || err('Dérogation inconnue.'); if (d.state !== 'Accordée') err('Seule une dérogation accordée se prolonge.');
  if (!DT.ok(end) || end <= d.end) err('La nouvelle fin doit être postérieure à l\'actuelle.'); if (DT.diff(d.start || d.at, end) > 183) err('Même prolongée, une dérogation ne dépasse pas 6 mois au total.');
  need(String(motif || '').trim(), 'Motive la prolongation.'); const ap = approvers || []; if (!ap.includes('mc')) err('Le RSSI vise la prolongation.');
  const r = d.risk ? Q.risk(L, d.risk) : null; if (r && r.owner && !ap.includes(r.owner) && !ap.includes('gb')) err(`Le propriétaire du risque ${r.id} doit approuver la prolongation.`);
  d.hist = (d.hist || []).concat({ at: L.today, from: d.end, to: end }); d.end = end; d.approvers = ap.slice(); d.motif = String(motif).trim().slice(0, 300);
  log(L, 'drg', `${id} prolongée jusqu'au ${DT.fr(end)}`, id); return d;
};
A['drg.close'] = (L, { id, note }) => { const d = Q.drg(L, id) || err('Dérogation inconnue.'); if (d.state !== 'Accordée') err('Seule une dérogation accordée se clôture.'); d.state = 'Clôturée'; d.closedAt = L.today; d.note = String(note || '').slice(0, 200); log(L, 'drg', `${id} clôturée`, id); return d; };

// ---- messagerie et comité
A['inbox.read'] = (L, { id }) => { const m = L.inbox.find(x => x.id === id) || err('Message inconnu.'); m.read = true; return m; };
A['cmt.set'] = (L, { field, value }) => {
  const C = L.cmt; if (C.state === 'Présentée') C.state = 'Brouillon';
  if (field === 'top') { const v = (value || []).filter(x => Q.risk(L, x)); if (v.length > 3) err('Trois risques au plus : le comité retient ce qu\'on lui montre en premier.'); C.top = v; }
  else if (field === 'msg') { if (!RK.MSGS.some(m => m[0] === value)) err('Message inconnu.'); C.msg = value; }
  else if (field === 'ask') { const { k, on, amount, ref } = value || {}; if (!RK.ASKS.some(a => a[0] === k)) err('Décision inconnue.'); C.asks = C.asks.filter(a => a.k !== k); if (on) { const a = { k }; if (k === 'budget') { const n = parseNum(amount); if (!(n > 0)) err('Montant demandé invalide.'); a.amount = n; } if (ref) a.ref = ref; C.asks.push(a); } }
  else err('Champ inconnu.');
  log(L, 'cmt', `Synthèse du comité : ${field} mis à jour`); return C;
};
A['cmt.present'] = (L) => {
  const C = L.cmt; if (!C.top.length) err('Choisis les risques à présenter.'); if (!C.msg) err('Choisis le message clé.'); if (!C.asks.length) err('Un comité sert à décider : formule au moins une demande de décision.');
  const k = RK.kpi(L); C.state = 'Présentée'; C.at = L.today;
  C.snap = { top: C.top.map(id => { const r = Q.risk(L, id); const i = RK.riskInfo(L, r); return { id, lb: i.lb, lr: i.lr, owner: r.owner }; }), pctDone: k.pctDone, late: k.late, cost: k.cost, over: k.over, drgActive: k.drgActive, drgExpired: k.drgExpired };
  log(L, 'cmt', `Synthèse présentée au comité de direction du ${DT.fr(C.date)}`); return C;
};

// ===================================================================== API passée aux objectifs
RK.api = { RK, q: Q, DT };
if (typeof module !== 'undefined') module.exports = RK;
})(typeof window !== 'undefined' ? window : globalThis);

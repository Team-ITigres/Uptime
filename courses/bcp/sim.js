/* Uptime · Continuité d'activité — modèle métier pur (sans DOM).
   Deux mondes partagent l'état L :
   - le système de management de la continuité d'Aurora (BIA, stratégies, plans, crise, exercices, ISO 22301) ;
   - l'infrastructure de reprise réellement jouée au terminal (PostgreSQL 17, keepalived/VRRP, DNS, HTTP). */
(function (G) {
'use strict';
const B = (G.BCP = {});
const clone = x => JSON.parse(JSON.stringify(x));
B.clone = clone;

/* ====================================================================== 1. Horloge et formats */
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const pad = (n, w = 2) => String(n).padStart(w, '0');
// En décembre, Paris est en CET (UTC+1) : toutes les heures affichées sont locales.
function local(L, offset = 0) { return new Date(L.epoch + (L.t + offset) * 1000 + 3600e3); }
B.local = local;
B.dateC = (L, off) => { const d = local(L, off); return `${DAYS[d.getUTCDay()]} ${MONTHS[d.getUTCMonth()]} ${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} CET ${d.getUTCFullYear()}`; };
B.hhmm = (L, t = L.t) => { const d = local(L, t - L.t); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
B.hhmmss = (L, t = L.t) => { const d = local(L, t - L.t); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`; };
B.dayFr = L => { const d = local(L); return `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} décembre ${d.getUTCFullYear()}`; };
B.stamp = (L, t = L.t, ms = 0) => { const d = local(L, t - L.t); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}${ms ? '.' + pad(ms, 3) : ''}`; };
B.ts = (L, t = L.t, frac = 412) => B.stamp(L, t) + '.' + pad((Math.round(frac) % 1000 + 1000) % 1000, 3) + '+01';
B.logTs = (L, t = L.t) => B.stamp(L, t) + '.' + pad(((Math.round(t) * 37) % 1000 + 1000) % 1000, 3) + ' CET';
B.syslogTs = (L, t = L.t) => { const d = local(L, t - L.t); return `${MONTHS[d.getUTCMonth()]} ${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`; };
B.dur = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60; return h ? `${h} h ${pad(m)} min` : m ? `${m} min ${pad(r)} s` : `${r} s`; };
B.mins = m => m == null || m === '' ? '—' : m >= 1440 && m % 1440 === 0 ? (m / 1440) + ' j' : m >= 60 && m % 60 === 0 ? (m / 60) + ' h' : m >= 60 ? Math.floor(m / 60) + ' h ' + pad(m % 60) : m + ' min';
B.interval = s => {
  if (s == null) return '';
  const neg = s < 0; s = Math.abs(s);
  const d = Math.floor(s / 86400), rest = s - d * 86400;
  const h = Math.floor(rest / 3600), m = Math.floor(rest % 3600 / 60), sec = rest % 60;
  const secStr = sec % 1 ? sec.toFixed(6).padStart(9, '0') : pad(Math.floor(sec));
  return (neg ? '-' : '') + (d ? `${d} day${d > 1 ? 's' : ''} ` : '') + `${pad(h)}:${pad(m)}:${secStr}`;
};
// LSN PostgreSQL : position d'octet dans le WAL, affichée « haut/bas » en hexadécimal.
const G32 = 4294967296;
B.lsn = n => n == null ? '' : Math.floor(n / G32).toString(16).toUpperCase() + '/' + (n % G32).toString(16).toUpperCase();
B.parseLsn = s => { const m = /^([0-9a-f]+)\/([0-9a-f]+)$/i.exec(String(s).trim()); return m ? parseInt(m[1], 16) * G32 + parseInt(m[2], 16) : null; };
B.walName = (tl, n) => (pad(tl.toString(16).toUpperCase(), 8) + pad(Math.floor(n / G32).toString(16).toUpperCase(), 8) + pad(Math.floor((n % G32) / 16777216).toString(16).toUpperCase(), 8));
B.size = b => b >= 1073741824 ? (b / 1073741824).toFixed(1).replace(/\.0$/, '') + ' GB' : b >= 1048576 ? Math.round(b / 1048576) + ' MB' : b >= 1024 ? Math.round(b / 1024) + ' kB' : b + ' bytes';
B.euro = k => Number(k).toLocaleString('fr-FR') + ' k€';

/* ====================================================================== 2. Référentiels métier */
B.HORIZONS = [['h1', '1 h', 60], ['h4', '4 h', 240], ['h24', '24 h', 1440], ['h72', '72 h', 4320], ['w1', '1 semaine', 10080]];
B.CRITERIA = [['fin', 'Financier'], ['img', 'Image et clients'], ['leg', 'Juridique et contractuel'], ['ops', 'Opérationnel et sécurité des personnes']];
B.LEVELS = ['0 · Négligeable', '1 · Limité', '2 · Important', '3 · Grave', '4 · Critique'];
B.THRESHOLD = 3; // seuil d'inacceptabilité fixé par la direction (politique de continuité, § 3)
B.TIERS = {
  1: { label: 'Criticité 1 · Vital', max: 240 },
  2: { label: 'Criticité 2 · Essentiel', max: 1440 },
  3: { label: 'Criticité 3 · Important', max: 4320 },
  4: { label: 'Criticité 4 · Différable', max: Infinity },
};
B.POLICY = {
  version: '1.2', owner: 'Hélène (directrice générale)', budget: 120,
  rules: [
    'Le seuil d’inacceptabilité d’un impact est le niveau 3 « Grave » sur l’un des quatre critères.',
    'La DMIA d’un processus est le premier horizon où ce seuil est atteint (équivalent français de la MTPD de l’ISO 22301).',
    'Le RTO retenu ne dépasse pas la moitié de la DMIA : l’autre moitié couvre la détection, la qualification et la décision d’activation.',
    'Le RPO retenu ne dépasse pas la PDMA déclarée par le responsable du processus.',
    'Toute stratégie retenue est approuvée en comité de pilotage par le DSI, dans l’enveloppe annuelle votée (120 k€).',
    'Le plan est exercé au moins une fois par an (exercice sur table, test technique et bascule réelle) et revu après chaque activation.',
  ],
};
B.APPS = {
  BIL: { label: 'Billetterie (application web + PostgreSQL sql-bil01)', site: 'Siège · réplique sql-bil02 chez Ondalis' },
  CTL: { label: 'Serveur des lecteurs du stade (ctl01)', site: 'Stade' },
  CAI: { label: 'Caisses de la boutique', site: 'Boutique' },
  PAIE: { label: 'Logiciel de paie en ligne (SaaS)', site: 'Éditeur' },
  ERP: { label: 'Comptabilité fournisseurs (ERP)', site: 'Siège' },
  M365: { label: 'Microsoft 365 (messagerie, Teams)', site: 'Cloud Microsoft' },
  TOIP: { label: 'Téléphonie IP (IPBX)', site: 'Siège' },
  DNS: { label: 'DNS public aurora-sport.fr', site: 'Primaire caché chez Ondalis + ns1/ns2' },
  RES: { label: 'Liens inter-sites (fibre siège ↔ Ondalis)', site: 'Opérateur' },
};
B.SUPPLIERS = {
  PSP: { label: 'Prestataire de services de paiement (PSP)', contract: 'Notification des paiements vers api.aurora-sport.fr' },
  OND: { label: 'Ondalis (hébergement du site de secours, astreinte N2)', contract: 'Salle de Saint-Denis, astreinte 24/7, GTR 4 h' },
  EDP: { label: 'Éditeur du logiciel de paie', contract: 'Reprise sous 24 h, perte maximale 24 h (annexe PCA du contrat)' },
  MS: { label: 'Microsoft (Microsoft 365)', contract: 'Engagement de disponibilité mensuelle 99,9 %, sans RTO contractuel' },
  OPE: { label: 'Opérateur télécom (fibre et SIP)', contract: 'GTR 4 h sur le lien du siège' },
  BANK: { label: 'Banque (virements SEPA)', contract: 'Portail de secours et fichiers de virement' },
};
B.PROCS = {
  billet: {
    label: 'Vente de billets en ligne', owner: 'Thomas', ownerRole: 'Directeur commercial', peak: 'Jours de match et ouvertures de billetterie',
    grid: { fin: [2, 3, 4, 4, 4], img: [2, 3, 3, 4, 4], leg: [0, 1, 2, 3, 3], ops: [1, 2, 3, 3, 4] }, pdma: 15,
    needApps: ['BIL', 'DNS', 'RES'], needSup: ['PSP', 'OND'], needProcs: [],
    interview: [
      ['Financier', 'Un samedi de match, on vend en moyenne 70 000 € de billets entre 10 h et le coup d’envoi. Une heure de coupure, on la rattrape en partie. Au-delà de quatre heures, c’est perdu : les supporters achètent ailleurs ou ne viennent pas.'],
      ['Image', 'Une heure, quelques messages agacés. Quatre heures un jour de match, la presse locale en parle. Au-delà d’une journée, ça devient la saison où « on ne peut plus acheter de billets chez Aurora ».'],
      ['Juridique', 'Nos CGV promettent un remboursement sous 14 jours si le billet ne peut être délivré. Au bout de trois jours, on commence à rater ces délais pour les matchs déjà vendus.'],
      ['Opérationnel', 'Les billets vendus alimentent la liste blanche des lecteurs du stade. Sans billetterie pendant une journée, le contrôle d’accès du match suivant est fragilisé.'],
      ['Perte de données', 'Les paiements restent chez le prestataire de paiement : on peut ressaisir au plus quinze minutes de ventes à partir de son relevé. Au-delà, on risque de revendre des sièges déjà payés.'],
    ],
  },
  acces: {
    label: 'Contrôle d’accès au stade', owner: 'Sofiane', ownerRole: 'Responsable de l’exploitation du stade', peak: 'Ouverture des portes, 2 h 30 avant le match',
    grid: { fin: [2, 3, 3, 3, 3], img: [3, 4, 4, 4, 4], leg: [3, 3, 4, 4, 4], ops: [4, 4, 4, 4, 4] }, pdma: 15,
    needApps: ['CTL'], needSup: [], needProcs: ['billet'],
    interview: [
      ['Sécurité', 'Dix-huit mille personnes devant des tourniquets bloqués, c’est un risque de bousculade en moins d’une heure. La préfecture peut reporter le match.'],
      ['Dépendance', 'Les lecteurs valident les billets contre la liste exportée par la billetterie. Sans billetterie, plus de nouveaux billets dans la liste.'],
      ['Capacité minimale', 'Il nous faut au moins 60 % du débit nominal des portes pour faire entrer tout le monde avant le coup d’envoi.'],
      ['Perte de données', 'Une liste blanche de plus de quinze minutes oublie les derniers billets vendus : on accepte ce décalage avec un contrôle manuel au guichet.'],
    ],
  },
  boutique: {
    label: 'Encaissement en boutique', owner: 'Thomas', ownerRole: 'Directeur commercial', peak: 'Samedis et fêtes de fin d’année',
    grid: { fin: [1, 2, 3, 3, 4], img: [0, 1, 2, 2, 3], leg: [0, 0, 1, 1, 2], ops: [0, 1, 2, 2, 2] }, pdma: 60,
    needApps: ['CAI'], needSup: ['PSP'], needProcs: [],
    interview: [['Financier', 'Une journée sans caisse en décembre, c’est 25 000 € de chiffre perdu.'], ['Perte de données', 'Les tickets de caisse d’une heure se reconstituent depuis les terminaux de paiement.']],
  },
  paie: {
    label: 'Paie et virements des salaires', owner: 'Léa', ownerRole: 'Directrice administrative et financière', peak: 'Du 20 au 27 de chaque mois',
    grid: { fin: [0, 0, 1, 2, 3], img: [0, 0, 1, 2, 3], leg: [0, 1, 2, 3, 4], ops: [0, 0, 1, 2, 3] }, pdma: 1440,
    needApps: ['PAIE'], needSup: ['EDP', 'BANK'], needProcs: [],
    interview: [['Juridique', 'Un retard de salaire au-delà de trois jours ouvrés, c’est un manquement de l’employeur et une alerte des représentants du personnel.'], ['Perte de données', 'Les variables de paie se ressaisissent sur une journée.']],
  },
  fourn: {
    label: 'Règlement des fournisseurs', owner: 'Léa', ownerRole: 'Directrice administrative et financière', peak: 'Fin de mois',
    grid: { fin: [0, 0, 1, 1, 2], img: [0, 0, 0, 1, 2], leg: [0, 0, 1, 2, 3], ops: [0, 0, 0, 1, 2] }, pdma: 1440,
    needApps: ['ERP'], needSup: ['BANK'], needProcs: [],
    interview: [['Juridique', 'Les pénalités de retard de paiement s’appliquent, mais une semaine se rattrape.']],
  },
  mail: {
    label: 'Messagerie et téléphonie', owner: 'Hugo', ownerRole: 'Responsable du centre de services', peak: 'Toute l’année',
    grid: { fin: [0, 1, 2, 2, 3], img: [1, 1, 2, 3, 3], leg: [0, 0, 1, 1, 2], ops: [1, 2, 3, 3, 4] }, pdma: 240,
    needApps: ['M365', 'TOIP'], needSup: ['MS', 'OPE'], needProcs: [],
    interview: [['Opérationnel', 'Sans messagerie ni téléphone une journée, plus personne ne coordonne rien.'], ['Perte de données', 'Microsoft conserve les boîtes ; ce qu’on craint, c’est l’accès, pas la perte.']],
  },
};
B.PROC_IDS = Object.keys(B.PROCS);

B.OPTIONS = {
  chaud: { label: 'Site de secours chaud', rto: 15, rpo: 1, cost: 140, applies: ['billet', 'acces', 'boutique', 'mail'],
    detail: 'Infrastructure complète active au site Ondalis, réplication synchrone et bascule automatisée. Prête en quelques minutes, mais doublement permanent des licences et de l’exploitation.' },
  tiede: { label: 'Site de secours tiède', rto: 120, rpo: 5, cost: 46, applies: ['billet', 'acces', 'boutique'],
    detail: 'Serveurs installés et données répliquées en continu (asynchrone) chez Ondalis ; applications arrêtées, démarrées et vérifiées lors de la bascule.' },
  cloud: { label: 'Reprise à la demande dans le cloud', rto: 480, rpo: 240, cost: 18, applies: ['billet', 'boutique', 'fourn'],
    detail: 'Copies des machines et des sauvegardes répliquées vers eu-west-3 ; instances créées et configurées au moment du sinistre.' },
  froid: { label: 'Site de secours froid', rto: 4320, rpo: 1440, cost: 9, applies: ['billet', 'boutique', 'fourn'],
    detail: 'Salle équipée (énergie, réseau) sans serveurs dédiés ; matériel livré puis restauré depuis la sauvegarde de la nuit.' },
  degrade: { label: 'Mode dégradé manuel', rto: 15, rpo: 15, cost: 4, applies: ['acces', 'boutique', 'mail', 'paie'],
    detail: 'Procédure manuelle préparée et entraînée : capacité réduite mais immédiate.',
    per: {
      acces: { mbcoMax: 70, note: 'Lecteurs autonomes avec liste blanche exportée toutes les 15 min, guichet de contrôle manuel ; 70 % du débit nominal.' },
      boutique: { mbcoMax: 80, note: 'Terminaux de paiement autonomes et caisse hors ligne ; 80 % des encaissements.' },
      mail: { mbcoMax: 60, note: 'Téléphones mobiles, liste SMS de crise et pont audio de l’opérateur ; 60 % des échanges.' },
      paie: { mbcoMax: 100, rto: 1440, rpo: 1440, note: 'Fichier de virement du mois précédent rejoué depuis le portail bancaire, régularisation le mois suivant.' },
    } },
  fournisseur: { label: 'Continuité assurée par le fournisseur', rto: null, rpo: null, cost: 0, applies: ['paie', 'mail'],
    detail: 'Engagement contractuel du fournisseur, à prouver : attestation de test de son propre plan de moins de 12 mois.',
    per: { paie: { rto: 1440, rpo: 1440, sup: 'EDP' }, mail: { rto: null, rpo: 240, sup: 'MS' } } },
};
B.OPTION_IDS = Object.keys(B.OPTIONS);

B.PRA_STEPS = {
  decision: { label: 'Décision d’activation par la cellule de crise', who: 'DG' },
  gel: { label: 'Gel des ventes : fermer les connexions applicatives au primaire', who: 'Quentin' },
  retard: { label: 'Mesurer le retard de réplication (LSN reçus et rejoués)', who: 'Quentin' },
  fencing: { label: 'Isoler l’ancien primaire (arrêt propre ou coupure confirmée)', who: 'Quentin / Ondalis' },
  promote: { label: 'Promouvoir sql-bil02 (pg_ctl promote)', who: 'Quentin' },
  reouvrir: { label: 'Réautoriser les connexions à la base billetterie', who: 'Quentin' },
  app: { label: 'Démarrer l’application au site de secours (web-sec01/02, VIP)', who: 'Quentin' },
  dns: { label: 'Basculer les enregistrements DNS publics (billetterie, api)', who: 'Quentin' },
  tests: { label: 'Achat témoin et contrôle de la notification du PSP', who: 'Thomas' },
  ouverture: { label: 'Réouverture au public et message aux clients', who: 'Inès' },
  restore: { label: 'Restaurer la sauvegarde de la nuit sur sql-bil02', trap: 'La réplique contient des données plus récentes que la sauvegarde : restaurer ferait perdre la journée de ventes.' },
  resync: { label: 'Resynchroniser l’ancien primaire avant toute promotion', trap: 'L’ancien primaire est inaccessible ou arrêté ; sa réintégration vient après le retour du service, jamais avant.' },
  dnsfirst: { label: 'Basculer le DNS dès la première alerte', trap: 'Basculer avant la décision et la promotion envoie les clients vers une base encore en lecture seule.' },
};
B.PRA_ORDER = ['decision', 'gel', 'retard', 'fencing', 'promote', 'reouvrir', 'app', 'dns', 'tests', 'ouverture'];
B.PRA_RULES = [
  ['decision', 'gel'], ['gel', 'promote'], ['retard', 'promote'], ['fencing', 'promote'], ['promote', 'reouvrir'],
  ['reouvrir', 'tests'], ['app', 'tests'], ['tests', 'ouverture'], ['dns', 'ouverture'], ['decision', 'dns'],
];

B.REFLEX = {
  siege: {
    label: 'Perte du site du siège', planHint: 'PRA billetterie',
    triggers: { alerte: 'Toute alerte de la supervision sur le siège', seuil: 'Siège inaccessible ou billetterie indisponible plus de 30 min un jour de vente', dg: 'Sur décision de la DG uniquement, sans critère écrit' },
    good: 'seuil',
    actions: { convoquer: 'Convoquer la cellule de crise par la liste SMS', ondalis: 'Appeler l’astreinte Ondalis et confirmer l’isolement du siège', main: 'Ouvrir la main courante horodatée', stade: 'Prévenir l’exploitation du stade (mode dégradé des lecteurs)', reboot: 'Redémarrer les serveurs du siège à distance pour voir s’ils reviennent', presse: 'Répondre aux journalistes au fil des appels' },
    goodActions: ['convoquer', 'ondalis', 'main', 'stade'], badActions: ['reboot', 'presse'],
  },
  cyber: {
    label: 'Cyberattaque (rançongiciel, compromission)', planHint: 'Réponse à incident + PRA après levée de doute',
    triggers: { alerte: 'Toute alerte de l’EDR', seuil: 'Compromission confirmée d’un serveur de production ou chiffrement en cours', dg: 'Sur décision de la DG uniquement, sans critère écrit' },
    good: 'seuil',
    actions: { convoquer: 'Convoquer la cellule de crise par la liste SMS', isoler: 'Isoler les segments touchés sans éteindre les machines', main: 'Ouvrir la main courante horodatée', anssi: 'Préparer les notifications (CNIL, ANSSI si applicable)', bascule: 'Basculer aussitôt vers le site de secours', reboot: 'Redémarrer les serveurs touchés' },
    goodActions: ['convoquer', 'isoler', 'main', 'anssi'], badActions: ['bascule', 'reboot'],
  },
  psp: {
    label: 'Défaillance du prestataire de paiement', planHint: 'Mode dégradé ventes au guichet',
    triggers: { alerte: 'Premier paiement refusé', seuil: 'Taux d’échec des paiements supérieur à 20 % pendant 15 min', dg: 'Sur décision de la DG uniquement, sans critère écrit' },
    good: 'seuil',
    actions: { convoquer: 'Convoquer la cellule de crise par la liste SMS', support: 'Ouvrir un incident prioritaire chez le PSP', guichet: 'Ouvrir la vente au guichet avec TPE autonomes', main: 'Ouvrir la main courante horodatée', bascule: 'Basculer la billetterie au site de secours' },
    goodActions: ['convoquer', 'support', 'guichet', 'main'], badActions: ['bascule'],
  },
  pers: {
    label: 'Indisponibilité massive du personnel', planHint: 'Plan de suppléance',
    triggers: { alerte: 'Premier arrêt maladie', seuil: 'Plus de 30 % d’absents dans une fonction critique', dg: 'Sur décision de la DG uniquement, sans critère écrit' },
    good: 'seuil',
    actions: { convoquer: 'Convoquer la cellule de crise par la liste SMS', suppleants: 'Activer les suppléants de l’annuaire', prioriser: 'Suspendre les activités de criticité 4', main: 'Ouvrir la main courante horodatée', bascule: 'Basculer la billetterie au site de secours' },
    goodActions: ['convoquer', 'suppleants', 'prioriser', 'main'], badActions: ['bascule'],
  },
};
B.PEOPLE = {
  helene: { name: 'Hélène', title: 'Directrice générale' },
  karim: { name: 'Karim', title: 'DSI' },
  ines: { name: 'Inès', title: 'Responsable communication' },
  thomas: { name: 'Thomas', title: 'Directeur commercial' },
  lea: { name: 'Léa', title: 'DAF' },
  sofiane: { name: 'Sofiane', title: 'Exploitation du stade' },
  quentin: { name: 'Quentin', title: 'Administrateur systèmes' },
  hugo: { name: 'Hugo', title: 'Centre de services' },
  ondalis: { name: 'Astreinte Ondalis', title: 'Prestataire, N2 24/7' },
  ondalis_rc: { name: 'Responsable de compte Ondalis', title: 'Prestataire, escalade' },
};
B.ROLES = {
  decideur: { label: 'Décideur (activation, arbitrages, fin de crise)', cell: 'strat' },
  coord: { label: 'Coordinateur de crise', cell: 'strat' },
  porte: { label: 'Porte-parole', cell: 'strat' },
  metier: { label: 'Représentant des métiers', cell: 'strat' },
  tech: { label: 'Pilote de la reprise technique', cell: 'ops' },
  stade: { label: 'Responsable du stade', cell: 'ops' },
  scribe: { label: 'Main courante', cell: 'ops' },
  hebergeur: { label: 'Hébergeur du site de secours', cell: 'ops' },
};
B.REPLI = { conseil: 'Salle du conseil au siège', stade: 'Salle de réunion du stade (hors siège)', teams: 'Réunion Teams uniquement' };
B.BRIDGE = { teams: 'Microsoft Teams', pont: 'Pont audio de l’opérateur (numéro fixe, code PIN)', whatsapp: 'Groupe de messagerie personnelle' };
B.COMMS = {
  clients: { label: 'Clients et supporters', channels: { bandeau: 'Bandeau sur billetterie.aurora-sport.fr', statut: 'Page de statut externe statut.aurora-sport.fr et réseaux sociaux', mail: 'Courriel depuis Microsoft 365' }, good: 'statut' },
  personnel: { label: 'Personnel', channels: { sms: 'SMS par le service d’alerte externe', mail: 'Courriel interne', intranet: 'Actualité sur l’intranet' }, good: 'sms' },
  presse: { label: 'Presse et partenaires', channels: { porte: 'Communiqué du porte-parole uniquement', libre: 'Chaque directeur répond à ses contacts', silence: 'Aucune communication avant la fin de crise' }, good: 'porte' },
  psp: { label: 'Prestataire de paiement', channels: { ticket: 'Incident prioritaire sur le portail du PSP', mail: 'Courriel au commercial du PSP', none: 'Pas de contact' }, good: 'ticket' },
};
B.EX_TYPES = {
  table: { label: 'Exercice sur table', detail: 'La cellule déroule un scénario en salle, sans toucher aux systèmes : décisions, rôles, communication.' },
  simulation: { label: 'Exercice de simulation de crise', detail: 'La cellule joue en temps réel face à des stimuli injectés par l’animation (chronogramme).' },
  technique: { label: 'Test technique', detail: 'Un composant est éprouvé isolément : restauration, réplication, bascule d’une VIP.' },
  reelle: { label: 'Bascule réelle', detail: 'La production passe réellement au site de secours, puis revient : la seule preuve complète.' },
};
B.EX_GOALS = {
  table: { decision: 'Décision d’activation prise en moins de 30 min à partir du critère écrit', roles: 'Chaque rôle de la cellule tenu par son titulaire ou son suppléant', vague: 'Sensibiliser la direction à la continuité' },
  simulation: { comm: 'Premier message clients publié en moins de 45 min', vague: 'Voir comment l’équipe réagit' },
  technique: { restore: 'Restauration de la base billetterie mesurée et comparée au RTO', vip: 'Bascule de la VIP de secours en moins de 5 s', vague: 'Vérifier que la sauvegarde fonctionne' },
  reelle: { rto: 'Billetterie servie depuis le secours en moins de 2 h, sans perte de vente', vague: 'Tester le site de secours' },
};
B.ISO = [
  ['4', 'Contexte de l’organisme', 'Enjeux, parties intéressées, exigences légales, périmètre du SMCA', 'scope'],
  ['5', 'Leadership', 'Engagement de la direction, politique de continuité, rôles et responsabilités', 'policy'],
  ['6', 'Planification', 'Risques et opportunités, objectifs de continuité, planification des changements', 'objectives'],
  ['7', 'Support', 'Ressources, compétences, sensibilisation, communication, informations documentées', 'support'],
  ['8.2', 'Analyse d’impact et appréciation des risques', 'BIA : impacts dans le temps, délais de reprise, dépendances, ressources', 'bia'],
  ['8.3', 'Stratégies et solutions de continuité', 'Choix argumentés, ressources nécessaires, approbation', 'strategy'],
  ['8.4', 'Plans et procédures', 'Structure de réponse, alerte et communication, plans de continuité et de reprise', 'plans'],
  ['8.5', 'Programme d’exercices', 'Exercices réguliers, objectifs, comptes rendus, actions', 'exercises'],
  ['8.6', 'Évaluation de la documentation et des capacités', 'Revue après exercice, incident ou changement', 'evaluation'],
  ['9.1', 'Surveillance, mesure, analyse', 'Indicateurs : RTO/RPO mesurés, couverture, retards de réplication', 'metrics'],
  ['9.2', 'Audit interne', 'Programme d’audit, auditeurs indépendants du périmètre', 'audit'],
  ['9.3', 'Revue de direction', 'Entrées et décisions de la direction, au moins annuelle', 'review'],
  ['10', 'Amélioration', 'Non-conformités, actions correctives, amélioration continue', 'improve'],
];

/* ====================================================================== 3. Infrastructure de reprise */
B.SITES = { siege: 'Siège (Paris)', secours: 'Site de secours Ondalis (Saint-Denis)' };
B.HOSTS = {
  'sql-bil01': { site: 'siege', ip: '10.20.10.21', kind: 'pg', label: 'PostgreSQL billetterie · primaire', iface: 'ens18' },
  'sql-bil02': { site: 'secours', ip: '10.60.10.21', kind: 'pg', label: 'PostgreSQL billetterie · secours', iface: 'ens18' },
  'sql-rec01': { site: 'secours', ip: '10.60.10.31', kind: 'pg', label: 'PostgreSQL de recette', iface: 'ens18' },
  'web-sec01': { site: 'secours', ip: '10.60.20.11', kind: 'web', label: 'Frontal billetterie de secours 1', iface: 'ens18' },
  'web-sec02': { site: 'secours', ip: '10.60.20.12', kind: 'web', label: 'Frontal billetterie de secours 2', iface: 'ens18' },
  'adm-sec01': { site: 'secours', ip: '10.60.0.5', kind: 'adm', label: 'Poste d’administration du secours', iface: 'ens18' },
  web01: { site: 'siege', ip: '10.20.20.11', kind: 'web', label: 'Frontal billetterie du siège', iface: 'ens18' },
};
B.byIp = ip => Object.keys(B.HOSTS).find(h => B.HOSTS[h].ip === ip) || null;
B.VIP = '10.60.20.10';
B.PUBLIC = { siege: '203.0.113.10', secours: '198.51.100.10' };
B.NS = {
  'ns1.aurora-sport.fr': { ip: '192.0.2.53', kind: 'auth' },
  'ns2.aurora-sport.fr': { ip: '198.51.100.54', kind: 'auth' },
  'ns-master.aurora-sport.fr': { ip: '10.60.0.53', kind: 'master' },
  'resolver': { ip: '10.60.0.2', kind: 'res' },
  'dns9': { ip: '9.9.9.9', kind: 'res' },
};
B.ZONE = 'aurora-sport.fr';
B.PGDATA = '/var/lib/postgresql/17/main';
B.PGBIN = '/usr/lib/postgresql/17/bin';
B.UNIT = 'postgresql@17-main';
B.SYSID = { 'sql-bil01': '7441930214387119876', 'sql-rec01': '7442218806617230411' };
B.MANIFEST = { file: '/srv/restore/billetterie-20261214.dump', rows: 1842317, lastSale: 'T02:36:58', size: 3114270720, sha: '6f1c0e9a4b7d2f38e5a19c07d4b2e8f13a6c5d9e0b7f2a4c8e1d3b5f7a9c0e2d' };

const HBA_PRIMARY = `# PostgreSQL Client Authentication Configuration File
# TYPE  DATABASE        USER            ADDRESS                 METHOD
local   all             postgres                                peer
local   all             all                                     peer
hostssl billetterie     bil_app         10.20.20.0/24           scram-sha-256
hostssl all             all             10.60.0.5/32            scram-sha-256
hostssl replication     replicator      10.60.10.21/32          scram-sha-256
hostssl postgres        replicator      10.60.10.21/32          scram-sha-256
`;
const HBA_STANDBY = `# PostgreSQL Client Authentication Configuration File
# TYPE  DATABASE        USER            ADDRESS                 METHOD
local   all             postgres                                peer
local   all             all                                     peer
hostssl billetterie     bil_app         10.60.20.0/24           scram-sha-256
hostssl all             all             10.60.0.5/32            scram-sha-256
`;
const HBA_REC = `# PostgreSQL Client Authentication Configuration File
# TYPE  DATABASE        USER            ADDRESS                 METHOD
local   all             postgres                                peer
local   all             all                                     peer
hostssl all             postgres        10.60.0.5/32            scram-sha-256
`;
const PGCONF = (name) => `# PostgreSQL 17 — ${name} (extrait géré par l'équipe infrastructure)
data_directory = '${B.PGDATA}'
hba_file = '/etc/postgresql/17/main/pg_hba.conf'
listen_addresses = '*'
port = 5432
max_connections = 200
ssl = on
shared_buffers = 4GB
wal_level = replica
max_wal_senders = 10
max_replication_slots = 10
max_wal_size = 4GB
min_wal_size = 1GB
wal_keep_size = 0
hot_standby = on
wal_log_hints = off
synchronous_commit = on
log_line_prefix = '%m [%p] %q%u@%d '
cluster_name = '17/main'
include_dir = 'conf.d'
`;
const KA_CONF = (h, vrid, prio, track) => `! Configuration File for keepalived — ${h}
global_defs {
    router_id ${h}
    enable_script_security
    script_user keepalived_script
}

vrrp_script chk_nginx {
    script "/usr/bin/pgrep -x nginx"
    interval 2
    fall 2
    rise 2
}

vrrp_instance VI_BIL {
    state BACKUP
    interface ens18
    virtual_router_id ${vrid}
    priority ${prio}
    advert_int 1
    virtual_ipaddress {
        ${B.VIP}/24 dev ens18
    }
${track ? '    track_script {\n        chk_nginx\n    }\n' : ''}}
`;
B.KA_CONF = KA_CONF;

function pgState(host, role) {
  return {
    exists: true, running: true, role, tl: 1, hist: [], lsn: 0, owner: 'postgres', signal: role === 'standby',
    conninfo: role === 'standby' ? 'user=replicator passfile=/var/lib/postgresql/.pgpass host=10.20.10.21 port=5432 sslmode=prefer application_name=17/main' : '',
    slotName: '', slots: {}, auto: {}, applied: { max_slot_wal_keep_size: '-1', wal_keep_size: '0', synchronous_standby_names: '' },
    dbs: { postgres: { allow: true }, billetterie: { allow: true } }, rows: 0, lastTx: 0, clean: false, base: '', minWal: 0,
    checksums: true, sessions: role === 'primary' ? 14 : 0, log: [], sysid: B.SYSID['sql-bil01'], walRecv: '', promotedAt: null,
  };
}
function host(name, extra = {}) {
  return Object.assign({ up: true, files: {}, svc: {}, log: {}, addrs: [B.HOSTS[name].ip + '/24'] }, extra);
}
function webHost(name, vrid, prio, track, kaEnabled) {
  const h = host(name, { ka: { conf: KA_CONF(name, vrid, prio, track), running: null, state: 'BACKUP' } });
  h.files['/etc/keepalived/keepalived.conf'] = { body: KA_CONF(name, vrid, prio, track), owner: 'root', mode: '644' };
  h.svc = { nginx: { active: true, enabled: true }, keepalived: { active: true, enabled: kaEnabled }, billetterie: { active: false, enabled: false } };
  h.log = { nginx: [], keepalived: [], billetterie: [] };
  return h;
}

/* ====================================================================== 4. État initial */
B.base = function (n) {
  const L = {
    n, t: 0, epoch: Date.UTC(2026, 11, 14, 8, 30), seq: 0, ev: [], seen: {}, ui: { route: 'home' }, R: {},
    // ----- système de management
    bia: {}, strat: {}, mbco: {}, attest: { paie: '2024-11-08', mail: '' }, decisions: [],
    pra: { steps: [] }, reflex: {}, contacts: {}, cell: { members: {}, repli: 'conseil', bridge: 'teams' }, comms: {},
    pca: { version: '0.4', status: 'Brouillon', approvedBy: '', offline: false, published: null },
    exercises: [], actions: [], reviews: [], journal: [],
    crisis: null, risks: {}, mco: {}, clauses: { PSP: ['notif'], OND: ['pca', 'rto', 'notif'], EDP: ['pca', 'rto'], MS: ['notif', 'sortie'], OPE: ['rto'], BANK: [] }, callTests: [],
    // ----- infrastructure
    h: {}, dns: null, app: { rate: 0.05, acc: 0, siege: true }, metrics: {}, ex: { t0: 0 },
  };
  for (const id of B.PROC_IDS) {
    const p = B.PROCS[id];
    L.bia[id] = { grid: clone(p.grid), rto: null, rpo: null, pdma: p.pdma, tier: null, apps: p.needApps.slice(), sup: p.needSup.slice(), procs: p.needProcs.slice(), signed: null };
  }
  // ce que Quentin a trouvé dans le classeur de 2023 : incomplet et incohérent
  const b = L.bia;
  b.billet.grid = { fin: [null, null, null, null, null], img: [null, null, null, null, null], leg: [null, null, null, null, null], ops: [null, null, null, null, null] };
  b.billet.apps = ['BIL']; b.billet.sup = []; b.billet.pdma = null;
  b.acces.procs = []; b.acces.rto = 480; b.acces.rpo = 15; b.acces.tier = 3;
  b.boutique.rto = 480; b.boutique.rpo = 60; b.boutique.tier = 2;
  b.paie.rto = null; b.paie.rpo = 1440; b.paie.tier = 3;
  b.fourn.rto = 4320; b.fourn.rpo = 1440; b.fourn.tier = 3;
  b.mail.rto = 480; b.mail.rpo = 240; b.mail.tier = 2;
  for (const id of B.PROC_IDS) L.strat[id] = null;
  L.strat.billet = 'chaud'; L.strat.mail = 'fournisseur';
  for (const k in B.REFLEX) L.reflex[k] = { trigger: '', owner: '', actions: [], plan: '', noFailover: false };
  L.reflex.siege = { trigger: 'alerte', owner: '', actions: ['reboot'], plan: '', noFailover: false };
  L.contacts = {
    decideur: { who: 'helene', deputy: '', mobile: true },
    coord: { who: 'karim', deputy: 'karim', mobile: true },
    porte: { who: 'ines', deputy: '', mobile: true },
    metier: { who: 'thomas', deputy: 'lea', mobile: true },
    tech: { who: 'quentin', deputy: 'ondalis', mobile: true },
    stade: { who: 'sofiane', deputy: 'hugo', mobile: false },
    scribe: { who: '', deputy: '', mobile: false },
    hebergeur: { who: 'ondalis', deputy: '', mobile: false },
  };
  L.contactsExport = null; L.contactsRev = 1;
  for (const k in B.COMMS) L.comms[k] = { channel: '', validatedBy: '', body: '' };
  L.comms.clients.channel = 'bandeau';
  for (const k in B.RISKS) L.risks[k] = { p: B.RISKS[k].p, i: B.RISKS[k].i, treatment: '', owner: '', measure: '' };
  for (const k in B.MCO) L.mco[k] = B.MCO[k].last;
  initInfra(L);
  return L;
};

function initInfra(L) {
  const h = L.h;
  h['sql-bil01'] = host('sql-bil01', { pg: pgState('sql-bil01', 'primary') });
  h['sql-bil02'] = host('sql-bil02', { pg: pgState('sql-bil02', 'standby') });
  h['sql-rec01'] = host('sql-rec01', { pg: pgState('sql-rec01', 'primary') });
  h['web-sec01'] = webHost('web-sec01', 51, 100, true, true);
  h['web-sec02'] = webHost('web-sec02', 52, 100, false, false);
  h['adm-sec01'] = host('adm-sec01');
  h.web01 = host('web01');
  for (const n of ['sql-bil01', 'sql-bil02', 'sql-rec01']) {
    const x = h[n];
    x.svc = { [B.UNIT]: { active: true, enabled: true }, postgresql: { active: true, enabled: true }, ssh: { active: true, enabled: true } };
    x.log = { [B.UNIT]: [`${B.syslogTs(L, -3 * 3600 - 9)} ${n} systemd[1]: Starting postgresql@17-main.service - PostgreSQL Cluster 17-main...`, `${B.syslogTs(L, -3 * 3600)} ${n} systemd[1]: Started postgresql@17-main.service - PostgreSQL Cluster 17-main.`] };
    x.files['/etc/postgresql/17/main/postgresql.conf'] = { body: PGCONF(n), owner: 'postgres', mode: '644' };
    x.files['/etc/postgresql/17/main/pg_hba.conf'] = { body: n === 'sql-bil01' ? HBA_PRIMARY : n === 'sql-bil02' ? HBA_STANDBY : HBA_REC, owner: 'postgres', mode: '640' };
    x.pg.hba = x.files['/etc/postgresql/17/main/pg_hba.conf'].body;
  }
  const p1 = h['sql-bil01'].pg, p2 = h['sql-bil02'].pg, rec = h['sql-rec01'].pg;
  p1.lsn = 0x2A * G32 + 0x5BF3C1D0; p1.rows = 1851402; p1.lastTx = -40; p1.minWal = p1.lsn - 0x40000000;
  p2.lsn = 0x29 * G32 + 0x7E3FA218; p2.rows = 1793110; p2.lastTx = -(3 * 86400 + 4 * 3600 + 12 * 60); p2.recvErr = 'removed';
  p2.conninfo = 'user=replicator passfile=/var/lib/postgresql/.pgpass host=10.20.10.21 port=5432 sslmode=prefer application_name=17/main';
  rec.lsn = 0x3 * G32 + 0x1A0000A0; rec.rows = 0; rec.sysid = B.SYSID['sql-rec01']; rec.dbs = { postgres: { allow: true } }; rec.sessions = 0;
  h['sql-rec01'].restore = null;
  pgLog(L, 'sql-bil02', 'LOG:  started streaming WAL from primary at 29/7E000000 on timeline 1', -(3 * 86400 + 4 * 3600 + 12 * 60 + 40));
  pgLog(L, 'sql-bil02', 'LOG:  replication terminated by primary server', -(3 * 86400 + 4 * 3600 + 12 * 60));
  for (let i = 0; i < 3; i++)
    pgLog(L, 'sql-bil02', 'FATAL:  could not receive data from WAL stream: ERROR:  requested WAL segment 00000001000000290000007E has already been removed', -15 + i * 5);
  // ----- DNS : primaire caché chez Ondalis, secondaires publics ns1 et ns2
  const rr = (ttl, ip) => ({ ttl, ips: [ip] });
  const zone = { serial: 2026121401, rr: { billetterie: rr(86400, B.PUBLIC.siege), api: rr(86400, B.PUBLIC.siege), www: rr(3600, B.PUBLIC.siege) } };
  L.dns = { master: zone, ns1: clone(zone), ns2: clone(zone), cache: { resolver: {}, dns9: {} } };
  L.dns.cache.resolver.billetterie = { ips: [B.PUBLIC.siege], exp: 86400 - 7380 };
  L.dns.cache.resolver.api = { ips: [B.PUBLIC.siege], exp: 86400 - 31220 };
  // web-sec : keepalived lancé avec des configurations divergentes
  for (const n of ['web-sec01', 'web-sec02']) startKeepalived(L, n, true);
  elect(L, true);
}

/* ====================================================================== 5. Événements, journaux, horloge */
B.ev = (L, k, pred) => L.ev.some(e => e.k === k && (!pred || pred(e)));
B.log = (L, k, data = {}) => { const e = Object.assign({ k, t: L.t, seq: ++L.seq }, data); L.ev.push(e); if (L.ev.length > 400) L.ev.splice(0, L.ev.length - 400); return e; };
function pgLog(L, hn, msg, at = L.t) {
  const x = L.h[hn]; if (!x) return;
  const pid = 1000 + ((hn.length * 97 + Math.abs(Math.round(at))) % 8000);
  x.pg.log.push(`${B.logTs(L, at)} [${pid}] ${msg}`);
  if (x.pg.log.length > 80) x.pg.log.splice(0, x.pg.log.length - 80);
}
B.pgLog = pgLog;
function sysLog(L, hn, unit, msg) {
  const x = L.h[hn]; if (!x) return;
  (x.log[unit] ||= []).push(`${B.syslogTs(L)} ${hn} ${msg}`);
  if (x.log[unit].length > 60) x.log[unit].splice(0, x.log[unit].length - 60);
}
B.sysLog = sysLog;

/* Avance l'horloge simulée de sec secondes : ventes, WAL, réplication, caches DNS. */
B.advance = function (L, sec) {
  sec = Math.max(0, Math.round(sec));
  if (!sec) { syncReplication(L); return; }
  const step = Math.min(sec, 30);
  let left = sec;
  while (left > 0) {
    const d = Math.min(step, left); left -= d; L.t += d;
    writeLoad(L, d);
    syncReplication(L);
  }
  elect(L);
};
function writer(L, site) {
  // la base sur laquelle écrit l'application d'un site, si elle est joignable et accepte les connexions
  if (site === 'siege') {
    if (!L.app.siege || !L.h.web01.up) return null;
    const x = L.h['sql-bil01']; return x.up && x.pg.running && x.pg.role === 'primary' && x.pg.dbs.billetterie?.allow ? 'sql-bil01' : null;
  }
  const holder = B.vipHolder(L); if (!holder || !L.h[holder].svc.billetterie?.active) return null;
  const x = L.h['sql-bil02']; return x.pg.running && x.pg.role === 'primary' && x.pg.dbs.billetterie?.allow ? 'sql-bil02' : null;
}
function publicSite(L, name = 'billetterie') {
  const c = L.dns.cache.resolver[name];
  const ips = c && c.exp > L.t ? c.ips : L.dns.ns1.rr[name]?.ips || [];
  return ips[0] === B.PUBLIC.secours ? 'secours' : ips[0] === B.PUBLIC.siege ? 'siege' : null;
}
B.publicSite = publicSite;
function writeLoad(L, d) {
  // trafic WAL de fond (checkpoints, autovacuum) sur tout primaire en marche
  for (const n of ['sql-bil01', 'sql-bil02']) {
    const x = L.h[n]; if (x.up && x.pg.running && x.pg.role === 'primary') x.pg.lsn += d * 2048;
  }
  const site = publicSite(L); if (!site) return;
  const w = writer(L, site); if (!w) return;
  if (w === 'sql-bil01' && !L.h[w].pg.sessions) L.h[w].pg.sessions = 14;
  L.app.acc += d * L.app.rate;
  const k = Math.floor(L.app.acc); L.app.acc -= k;
  if (k > 0) { const pg = L.h[w].pg; pg.rows += k; pg.lsn += k * 8192; pg.lastTx = L.t; L.metrics.lastSaleOn = w; }
}

/* ====================================================================== 6. PostgreSQL */
B.pg = (L, hn) => L.h[hn]?.pg;
B.conf = (L, hn, key) => {
  const x = L.h[hn]; if (!x?.pg) return null;
  if (key in x.pg.applied) return x.pg.applied[key];
  const m = new RegExp('^\\s*' + key + '\\s*=\\s*\'?([^\'#\\n]*)\'?', 'm').exec(x.files['/etc/postgresql/17/main/postgresql.conf']?.body || '');
  return m ? m[1].trim() : null;
};
B.unitSize = v => { const m = /^(-?\d+)\s*(kB|MB|GB|TB)?$/i.exec(String(v).trim()); if (!m) return null; const n = +m[1]; if (n < 0) return -1; return n * ({ kb: 1024, mb: 1048576, gb: 1073741824, tb: 1099511627776 }[(m[2] || 'MB').toLowerCase()]); };
B.parseHba = body => String(body).split('\n').map(l => l.replace(/#.*/, '').trim()).filter(Boolean).map(l => l.split(/\s+/)).map(f => f[0] === 'local' ? { type: 'local', db: f[1].split(','), user: f[2].split(','), method: f[3] } : { type: f[0], db: (f[1] || '').split(','), user: (f[2] || '').split(','), addr: f[3], method: f[4] });
function ipIn(ip, cidr) {
  if (!cidr) return false; const [net, bits = '32'] = cidr.split('/');
  const toN = a => a.split('.').reduce((s, o) => s * 256 + (+o), 0);
  const m = +bits === 0 ? 0 : (0xFFFFFFFF << (32 - +bits)) >>> 0;
  return ((toN(ip) & m) >>> 0) === ((toN(net) & m) >>> 0);
}
B.ipIn = ipIn;
B.hbaAllows = (L, hn, db, user, src) => {
  const x = L.h[hn]; const rules = B.parseHba(x.pg.hba);
  return rules.some(r => r.type !== 'local' && ipIn(src, r.addr) && (r.user.includes(user) || r.user.includes('all')) &&
    (db === 'replication' ? r.db.includes('replication') : r.db.includes(db) || r.db.includes('all')));
};
B.primaryOf = (L, hn) => { const m = /host=([\d.]+)/.exec(L.h[hn]?.pg?.conninfo || ''); return m ? B.byIp(m[1]) : null; };
B.appName = (L, hn) => { const m = /application_name=([^\s']+)/.exec(L.h[hn]?.pg?.conninfo || ''); return m ? m[1] : '17/main'; };
B.slotOf = (L, hn) => L.h[hn]?.pg?.slotName || '';
// La réplique peut-elle suivre la lignée de timelines du primaire sans diverger ?
function canFollow(sb, pr) {
  if (sb.sysid !== pr.sysid) return 'sysid';
  if (sb.tl === pr.tl) return sb.lsn <= pr.lsn ? 'ok' : 'ahead';
  if (sb.tl > pr.tl) return 'ahead';
  const fork = pr.hist.find(e => e.tl === sb.tl);
  if (!fork) return 'tl';
  return sb.lsn <= fork.end ? 'ok' : 'diverged';
}
B.canFollow = canFollow;
B.replState = function (L, sbn) {
  const sx = L.h[sbn], sb = sx?.pg;
  if (!sb || !sx.up || !sb.running || sb.role !== 'standby' || !sb.signal) return { ok: false, why: 'down' };
  const pn = B.primaryOf(L, sbn); const px = pn && L.h[pn];
  if (!px || !px.up) return { ok: false, why: 'unreachable', pn };
  const pr = px.pg;
  if (!pr.running) return { ok: false, why: 'refused', pn };
  if (pr.role !== 'primary' && pr.role !== 'standby') return { ok: false, why: 'refused', pn };
  if (!B.hbaAllows(L, pn, 'replication', 'replicator', B.HOSTS[sbn].ip)) return { ok: false, why: 'hba', pn };
  const f = canFollow(sb, pr);
  if (f === 'sysid') return { ok: false, why: 'sysid', pn };
  if (f === 'diverged' || f === 'ahead' || f === 'tl') return { ok: false, why: 'timeline', pn };
  const slot = sb.slotName && pr.slots[sb.slotName];
  if (sb.slotName && !slot) return { ok: false, why: 'noslot', pn };
  if (slot && slot.lost) return { ok: false, why: 'slotlost', pn };
  if (!slot && sb.lsn < pr.minWal) return { ok: false, why: 'removed', pn };
  return { ok: true, pn };
};
function syncReplication(L) {
  for (const sbn of ['sql-bil01', 'sql-bil02']) {
    const sx = L.h[sbn], sb = sx.pg; if (!sb || sb.role !== 'standby') continue;
    const st = B.replState(L, sbn);
    const was = sb.streaming;
    if (st.ok) {
      const pr = L.h[st.pn].pg;
      if (!was) pgLog(L, sbn, `LOG:  started streaming WAL from primary at ${B.lsn(Math.floor(sb.lsn / 16777216) * 16777216)} on timeline ${pr.tl}`);
      sb.lsn = pr.lsn; sb.rows = pr.rows; sb.lastTx = pr.lastTx; sb.tl = pr.tl; sb.hist = clone(pr.hist); sb.dbs = clone(pr.dbs); sb.streaming = true; sb.recvErr = '';
      if (sb.slotName && pr.slots[sb.slotName]) { pr.slots[sb.slotName].active = true; pr.slots[sb.slotName].restart = pr.lsn; }
    } else {
      sb.streaming = false;
      if (was || sb.recvErr !== st.why) {
        sb.recvErr = st.why;
        if (st.why === 'removed') pgLog(L, sbn, `FATAL:  could not receive data from WAL stream: ERROR:  requested WAL segment ${B.walName(sb.tl, sb.lsn)} has already been removed`);
        else if (st.why === 'refused' || st.why === 'unreachable') pgLog(L, sbn, `FATAL:  could not connect to the primary server: connection to server at "${B.HOSTS[st.pn || 'sql-bil01'].ip}", port 5432 failed: ${st.why === 'refused' ? 'Connection refused' : 'No route to host'}`);
        else if (st.why === 'hba') pgLog(L, sbn, `FATAL:  could not connect to the primary server: connection to server at "${B.HOSTS[st.pn].ip}", port 5432 failed: FATAL:  no pg_hba.conf entry for replication connection from host "${B.HOSTS[sbn].ip}", user "replicator", SSL encryption`);
        else if (st.why === 'timeline') { const pr = L.h[st.pn].pg; const fork = pr.hist.find(e => e.tl === sb.tl); pgLog(L, sbn, `FATAL:  requested timeline ${pr.tl} is not a child of this server's history\nDETAIL:  Latest checkpoint is at ${B.lsn(sb.lsn)} on timeline ${sb.tl}, but in the history of the requested timeline, the server forked off from that timeline at ${B.lsn(fork ? fork.end : 0)}.`); }
        else if (st.why === 'noslot') pgLog(L, sbn, `FATAL:  could not start WAL streaming: ERROR:  replication slot "${sb.slotName}" does not exist`);
        else if (st.why === 'slotlost') pgLog(L, sbn, `FATAL:  could not start WAL streaming: ERROR:  can no longer get changes from replication slot "${sb.slotName}"`);
      }
      const pn = st.pn; if (pn && L.h[pn].pg.slots[sb.slotName]) L.h[pn].pg.slots[sb.slotName].active = false;
    }
  }
  // rétention de WAL par les slots inactifs, bornée par max_slot_wal_keep_size
  for (const pn of ['sql-bil01', 'sql-bil02']) {
    const pr = L.h[pn].pg; if (!pr || pr.role !== 'primary') continue;
    pr.minWal = Math.max(pr.minWal, pr.lsn - 0x40000000 - (B.unitSize(pr.applied.wal_keep_size) || 0));
    const lim = B.unitSize(pr.applied.max_slot_wal_keep_size);
    for (const s of Object.values(pr.slots)) {
      if (!s.active && lim > 0 && pr.lsn - s.restart > lim && !s.lost) { s.lost = true; pgLog(L, pn, `LOG:  invalidating obsolete replication slot "${s.name}"`); }
    }
  }
}
B.syncReplication = syncReplication;
B.walStatus = (pr, s) => {
  if (s.lost) return 'lost';
  const lim = B.unitSize(pr.applied.max_slot_wal_keep_size);
  const kept = pr.lsn - s.restart;
  if (kept <= 0x40000000) return 'reserved';
  if (lim < 0) return 'extended';
  return kept < lim ? 'extended' : 'unreserved';
};

B.pgStart = function (L, hn) {
  const x = L.h[hn], pg = x.pg;
  if (pg.running) return { ok: true };
  if (!pg.exists) { pgLog(L, hn, `FATAL:  data directory "${B.PGDATA}" does not exist`); return { ok: false, err: 'nodata' }; }
  if (pg.owner !== 'postgres') { pgLog(L, hn, `FATAL:  data directory "${B.PGDATA}" has wrong ownership\nHINT:  The server must be started by the user that owns the data directory.`); return { ok: false, err: 'owner' }; }
  pg.running = true; pg.clean = false;
  for (const k in pg.auto) pg.applied[k] = pg.auto[k];
  pg.hba = x.files['/etc/postgresql/17/main/pg_hba.conf'].body;
  if (pg.signal) {
    pg.role = 'standby';
    pgLog(L, hn, 'LOG:  entering standby mode');
    pgLog(L, hn, `LOG:  redo starts at ${B.lsn(pg.lsn)}`);
    pgLog(L, hn, 'LOG:  consistent recovery state reached');
    pgLog(L, hn, 'LOG:  database system is ready to accept read-only connections');
    pg.streaming = false; pg.recvErr = 'init';
  } else {
    pg.role = 'primary';
    pgLog(L, hn, 'LOG:  database system was shut down at ' + B.logTs(L, L.t - 5));
    pgLog(L, hn, 'LOG:  database system is ready to accept connections');
  }
  x.svc[B.UNIT].active = true;
  syncReplication(L); elect(L);
  return { ok: true };
};
B.pgStop = function (L, hn, mode = 'fast') {
  const x = L.h[hn], pg = x.pg; if (!pg.running) return false;
  pgLog(L, hn, `LOG:  received ${mode} shutdown request`);
  if (pg.role === 'primary') {
    // arrêt propre : les walsenders envoient tout le WAL, checkpoint d'arrêt compris, avant de rendre la main
    pg.lsn += 0x98; syncReplication(L);
    for (const sbn of ['sql-bil01', 'sql-bil02']) { const sb = L.h[sbn].pg; if (sbn !== hn && sb?.streaming && B.primaryOf(L, sbn) === hn) { sb.lsn = pg.lsn; sb.rows = pg.rows; sb.lastTx = pg.lastTx; } }
    pgLog(L, hn, 'LOG:  checkpoint starting: shutdown immediate');
  } else pgLog(L, hn, 'LOG:  shutting down');
  pgLog(L, hn, 'LOG:  database system is shut down');
  pg.running = false; pg.clean = true; pg.streaming = false; pg.sessions = 0;
  x.svc[B.UNIT].active = false;
  for (const s of Object.values(pg.slots)) s.active = false;
  syncReplication(L);
  return true;
};
B.pgPromote = function (L, hn) {
  const x = L.h[hn], pg = x.pg;
  if (!pg.running) return 'down';
  if (pg.role !== 'standby') return 'notstandby';
  syncReplication(L);
  // fin de récupération : rejeu de tout ce qui a été reçu, nouvelle timeline
  const old = B.primaryOf(L, hn), ox = old && L.h[old];
  pgLog(L, hn, 'LOG:  received promote request');
  pgLog(L, hn, 'LOG:  redo done at ' + B.lsn(pg.lsn));
  if (pg.streaming) pgLog(L, hn, 'FATAL:  terminating walreceiver process due to administrator command');
  pg.hist = pg.hist.concat([{ tl: pg.tl, end: pg.lsn }]);
  pg.tl += 1; pg.role = 'primary'; pg.signal = false; pg.streaming = false; pg.promotedAt = L.t; pg.minWal = pg.lsn - 0x40000000;
  pgLog(L, hn, `LOG:  selected new timeline ID: ${pg.tl}`);
  pgLog(L, hn, 'LOG:  archive recovery complete');
  pgLog(L, hn, 'LOG:  database system is ready to accept connections');
  // mesure de la perte de données (RPO réel) et du gel au moment de la promotion
  const op = ox?.pg;
  const m = L.metrics;
  m.promotedAt = L.t; m.promoted = hn;
  if (op) {
    m.oldRunning = !!(ox.up && op.running); m.oldClean = !!op.clean && !op.running; m.oldUp = !!ox.up;
    m.frozen = !op.dbs.billetterie?.allow && (op.sessions || 0) === 0 || !op.running && op.clean && !op.dbs.billetterie?.allow;
    m.lostTx = Math.max(0, op.rows - pg.rows); m.lostSec = Math.max(0, op.lastTx - pg.lastTx);
    m.lostBytes = Math.max(0, op.lsn - pg.lsn);
  }
  elect(L);
  return 'ok';
};

/* ====================================================================== 7. keepalived / VRRP */
B.parseKa = function (body) {
  const out = { errors: [], vrid: null, prio: null, state: null, iface: null, vip: null, track: false, scripts: [], advert: null, nopreempt: false };
  const lines = String(body).split('\n');
  let depth = 0; const stack = [];
  const known = /^(global_defs|router_id|enable_script_security|script_user|vrrp_script|script|interval|fall|rise|weight|timeout|vrrp_instance|state|interface|virtual_router_id|priority|advert_int|virtual_ipaddress|track_script|track_interface|nopreempt|preempt_delay|authentication|auth_type|auth_pass|unicast_src_ip|unicast_peer|notify_master|notify_backup|notify_fault|notify|smtp_alert|vrrp_version|garp_master_delay|use_vmac|dont_track_primary)$/;
  lines.forEach((raw, i) => {
    const l = raw.replace(/[!#].*$/, '').trim(); if (!l) return;
    if (l === '}') { if (!depth) out.errors.push(`(Line ${i + 1}) Unexpected '}'`); else { depth--; stack.pop(); } return; }
    const opens = l.endsWith('{'); const body = opens ? l.slice(0, -1).trim() : l;
    const tok = body.split(/\s+/);
    const ctx = stack[stack.length - 1] || '';
    if (ctx === 'virtual_ipaddress') { if (/^\d+\.\d+\.\d+\.\d+(\/\d+)?/.test(tok[0])) out.vip = tok[0].split('/')[0]; else out.errors.push(`(Line ${i + 1}) Invalid virtual_ipaddress '${tok[0]}'`); }
    else if (ctx === 'track_script') { out.scripts.push(tok[0]); }
    else if (tok[0] && !known.test(tok[0]) && ctx !== 'unicast_peer') out.errors.push(`(Line ${i + 1}) Unknown keyword '${tok[0]}'`);
    if (ctx === 'vrrp_instance VI_BIL' || ctx.startsWith('vrrp_instance')) {
      if (tok[0] === 'virtual_router_id') { const v = +tok[1]; if (!(v >= 1 && v <= 255)) out.errors.push(`(Line ${i + 1}) VRRP Error : VRID not valid - must be between 1 & 255. reconfigure !`); else out.vrid = v; }
      if (tok[0] === 'priority') { const v = +tok[1]; if (!(v >= 1 && v <= 255)) out.errors.push(`(Line ${i + 1}) VRRP Error : Priority not valid - must be between 1 & 255. reconfigure !`); else out.prio = v; }
      if (tok[0] === 'state') out.state = tok[1];
      if (tok[0] === 'interface') out.iface = tok[1];
      if (tok[0] === 'advert_int') out.advert = +tok[1];
      if (tok[0] === 'nopreempt') out.nopreempt = true;
    }
    if (opens) { depth++; stack.push(body); }
  });
  if (depth) out.errors.push(`Missing '}' at end of configuration (${depth} block${depth > 1 ? 's' : ''} not closed)`);
  out.track = out.scripts.includes('chk_nginx');
  if (!out.vrid && !out.errors.length) out.errors.push('VRRP_Instance(VI_BIL) the virtual router id must be set');
  return out;
};
function startKeepalived(L, hn, quiet) {
  const x = L.h[hn]; const conf = x.files['/etc/keepalived/keepalived.conf'].body;
  const p = B.parseKa(conf);
  if (p.errors.length) { x.svc.keepalived.active = false; x.ka.running = null; sysLog(L, hn, 'keepalived', `Keepalived[${700 + hn.length}]: Stopping`); return false; }
  x.ka.running = p; x.ka.state = 'INIT'; x.svc.keepalived.active = true;
  if (!quiet) {
    sysLog(L, hn, 'keepalived', `Keepalived[${700 + hn.length}]: Starting Keepalived v2.3.3`);
    sysLog(L, hn, 'keepalived', `Keepalived_vrrp[${812 + hn.length}]: (VI_BIL) Entering BACKUP STATE (init)`);
  }
  return true;
}
B.startKeepalived = startKeepalived;
B.stopKeepalived = (L, hn) => { const x = L.h[hn]; if (!x.svc.keepalived.active) return; x.svc.keepalived.active = false; x.ka.running = null; sysLog(L, hn, 'keepalived', `Keepalived[${700 + hn.length}]: Stopping`); elect(L); };
function healthy(L, hn) { const x = L.h[hn]; return !(x.ka.running?.track) || x.svc.nginx.active; }
function elect(L, quiet) {
  const nodes = ['web-sec01', 'web-sec02'].filter(n => L.h[n]?.up && L.h[n].svc.keepalived.active && L.h[n].ka.running);
  const next = {};
  for (const n of ['web-sec01', 'web-sec02']) next[n] = 'STOP';
  const groups = {};
  for (const n of nodes) { if (!healthy(L, n)) { next[n] = 'FAULT'; continue; } (groups[L.h[n].ka.running.vrid] ||= []).push(n); }
  for (const g of Object.values(groups)) {
    // plus haute priorité, puis plus haute adresse IP ; nopreempt garde un maître en place
    const sorted = g.slice().sort((a, b) => (L.h[b].ka.running.prio - L.h[a].ka.running.prio) || (B.HOSTS[b].ip > B.HOSTS[a].ip ? 1 : -1));
    let master = sorted[0];
    const cur = g.find(n => L.h[n].ka.state === 'MASTER');
    if (cur && L.h[cur].ka.running.nopreempt) master = cur;
    for (const n of g) next[n] = n === master ? 'MASTER' : 'BACKUP';
  }
  for (const n of ['web-sec01', 'web-sec02']) {
    const x = L.h[n]; if (!x?.ka) continue;
    const before = x.ka.state; x.ka.state = next[n];
    const vip = B.VIP + '/24';
    const has = x.addrs.includes(vip);
    if (next[n] === 'MASTER' && !has) x.addrs.push(vip);
    if (next[n] !== 'MASTER' && has) x.addrs = x.addrs.filter(a => a !== vip);
    if (!quiet && before !== next[n] && next[n] !== 'STOP') {
      const pid = 812 + n.length;
      if (next[n] === 'FAULT') { sysLog(L, n, 'keepalived', `Keepalived_vrrp[${pid}]: VRRP_Script(chk_nginx) failed (exited with status 1)`); sysLog(L, n, 'keepalived', `Keepalived_vrrp[${pid}]: (VI_BIL) Entering FAULT STATE`); }
      else sysLog(L, n, 'keepalived', `Keepalived_vrrp[${pid}]: (VI_BIL) Entering ${next[n]} STATE`);
      if (before === 'FAULT' && next[n] !== 'FAULT') sysLog(L, n, 'keepalived', `Keepalived_vrrp[${pid}]: VRRP_Script(chk_nginx) succeeded`);
    }
  }
  if (quiet) for (const n of ['web-sec01', 'web-sec02']) if (L.h[n]?.ka?.state === 'MASTER') sysLog(L, n, 'keepalived', `Keepalived_vrrp[${812 + n.length}]: (VI_BIL) Entering MASTER STATE`);
}
B.elect = elect;
B.vipHolders = L => ['web-sec01', 'web-sec02'].filter(n => L.h[n]?.addrs.includes(B.VIP + '/24'));
B.vipHolder = L => { const v = B.vipHolders(L); return v.length === 1 ? v[0] : v[0] || null; };

/* ====================================================================== 8. DNS */
B.fqdn = n => n.replace(/\.$/, '');
B.label = name => { const n = B.fqdn(name).toLowerCase(); if (n === B.ZONE) return '@'; return n.endsWith('.' + B.ZONE) ? n.slice(0, -B.ZONE.length - 1) : null; };
B.serverOf = s => {
  s = String(s || '').replace(/^@/, '').replace(/\.$/, '');
  for (const [k, v] of Object.entries(B.NS)) if (k === s || v.ip === s) return k;
  return null;
};
B.dnsUpdate = function (L, ops) {
  const z = L.dns.master; let changed = false;
  for (const op of ops) {
    const rr = z.rr[op.label];
    if (op.op === 'delete') { if (rr) { if (op.ip) { rr.ips = rr.ips.filter(i => i !== op.ip); if (!rr.ips.length) delete z.rr[op.label]; } else delete z.rr[op.label]; changed = true; } }
    if (op.op === 'add') {
      if (!rr) z.rr[op.label] = { ttl: op.ttl, ips: [op.ip] };
      else { if (!rr.ips.includes(op.ip)) rr.ips.push(op.ip); rr.ttl = op.ttl; }
      changed = true;
    }
  }
  if (changed) {
    z.serial += 1;
    // NOTIFY puis IXFR vers les secondaires publics
    L.dns.ns1 = clone(z); L.dns.ns2 = clone(z);
  }
  return changed;
};
B.resolve = function (L, server, label) {
  const kind = B.NS[server]?.kind;
  if (kind === 'auth' || kind === 'master') {
    const z = kind === 'master' ? L.dns.master : L.dns[server.startsWith('ns1') ? 'ns1' : 'ns2'];
    const rr = z.rr[label];
    return rr ? { aa: true, ttl: rr.ttl, ips: rr.ips.slice(), serial: z.serial } : { aa: true, nx: true, serial: z.serial };
  }
  const key = server === 'dns9' ? 'dns9' : 'resolver';
  const c = L.dns.cache[key][label];
  if (c && c.exp > L.t) return { aa: false, ttl: c.exp - L.t, ips: c.ips.slice() };
  const rr = L.dns.ns1.rr[label];
  if (!rr) return { aa: false, nx: true };
  L.dns.cache[key][label] = { ips: rr.ips.slice(), exp: L.t + rr.ttl };
  return { aa: false, ttl: rr.ttl, ips: rr.ips.slice() };
};

/* ====================================================================== 9. HTTP de bout en bout */
B.http = function (L, ip, path = '/') {
  if (ip === B.PUBLIC.siege) {
    if (!L.h.web01.up) return { code: 0, err: 28 };
    const x = L.h['sql-bil01'];
    const ok = x.up && x.pg.running && x.pg.role === 'primary' && x.pg.dbs.billetterie?.allow;
    return { code: ok ? 200 : 503, site: 'siege' };
  }
  if (ip === B.PUBLIC.secours || ip === B.VIP) {
    const holder = B.vipHolder(L); if (!holder) return { code: 0, err: 28 };
    const w = L.h[holder]; if (!w.svc.nginx.active) return { code: 0, err: 7 };
    if (!w.svc.billetterie.active) return { code: 502, site: 'secours', holder };
    const x = L.h['sql-bil02'];
    const ok = x.pg.running && x.pg.role === 'primary' && x.pg.dbs.billetterie?.allow;
    return { code: ok ? 200 : 503, site: 'secours', holder };
  }
  return { code: 0, err: 7 };
};

/* ====================================================================== 10. Système de management : règles */
B.dmia = (L, id) => {
  const g = L.bia[id].grid;
  for (let i = 0; i < B.HORIZONS.length; i++) {
    const col = B.CRITERIA.map(([c]) => g[c][i]);
    if (col.some(v => v == null)) return null;
    if (Math.max(...col) >= B.THRESHOLD) return B.HORIZONS[i][2];
  }
  return B.CRITERIA.every(([c]) => g[c].every(v => v != null)) ? 20160 : null;
};
B.tierFor = m => m == null ? null : m <= 240 ? 1 : m <= 1440 ? 2 : m <= 4320 ? 3 : 4;
B.gridComplete = (L, id) => B.CRITERIA.every(([c]) => L.bia[id].grid[c].every(v => v != null));
B.gridMonotone = (L, id) => B.CRITERIA.every(([c]) => L.bia[id].grid[c].every((v, i, a) => i === 0 || v == null || a[i - 1] == null || v >= a[i - 1]));
B.gridMatches = (L, id) => B.CRITERIA.every(([c]) => L.bia[id].grid[c].every((v, i) => v === B.PROCS[id].grid[c][i]));
B.biaIssues = function (L, id) {
  const b = L.bia[id], out = [], d = B.dmia(L, id);
  if (!B.gridComplete(L, id)) out.push('Grille d’impact incomplète');
  else if (!B.gridMonotone(L, id)) out.push('Grille incohérente : un impact ne peut pas diminuer avec la durée');
  if (b.pdma == null) out.push('PDMA non renseignée');
  if (b.rto == null) out.push('RTO non renseigné');
  else if (d != null && b.rto > d / 2) out.push(`RTO ${B.mins(b.rto)} supérieur à la moitié de la DMIA (${B.mins(d / 2)})`);
  if (b.rpo == null) out.push('RPO non renseigné');
  else if (b.pdma != null && b.rpo > b.pdma) out.push(`RPO ${B.mins(b.rpo)} supérieur à la PDMA (${B.mins(b.pdma)})`);
  if (d != null && b.tier !== B.tierFor(d)) out.push(`Criticité ${b.tier || '—'} incohérente avec une DMIA de ${B.mins(d)} (attendu : ${B.tierFor(d)})`);
  const p = B.PROCS[id];
  for (const a of p.needApps) if (!b.apps.includes(a)) out.push(`Dépendance applicative manquante : ${a}`);
  for (const s of p.needSup) if (!b.sup.includes(s)) out.push(`Fournisseur critique manquant : ${B.SUPPLIERS[s].label}`);
  for (const q of p.needProcs) if (!b.procs.includes(q)) out.push(`Dépendance de processus manquante : ${B.PROCS[q].label}`);
  return out;
};
B.biaOk = (L, id) => !B.biaIssues(L, id).length;
B.achieved = (L, id, opt = L.strat[id]) => {
  const o = B.OPTIONS[opt]; if (!o) return null;
  const per = (o.per || {})[id] || {};
  return { rto: per.rto !== undefined ? per.rto : o.rto, rpo: per.rpo !== undefined ? per.rpo : o.rpo, cost: o.cost, mbcoMax: per.mbcoMax || null, note: per.note || o.detail, sup: per.sup };
};
B.attestFresh = (L, id) => { const d = L.attest[id]; return !!d && d >= '2025-12-16'; };
B.stratIssues = function (L, id) {
  const opt = L.strat[id], b = L.bia[id], out = [];
  if (!opt) return ['Aucune stratégie retenue'];
  const o = B.OPTIONS[opt];
  if (!o.applies.includes(id)) return [`${o.label} ne s’applique pas à ce processus`];
  const a = B.achieved(L, id);
  if (a.rto == null) out.push('Aucun délai de reprise garanti par le fournisseur');
  else if (b.rto != null && a.rto > b.rto) out.push(`RTO atteignable ${B.mins(a.rto)} > RTO cible ${B.mins(b.rto)}`);
  if (a.rpo != null && b.rpo != null && a.rpo > b.rpo) out.push(`RPO atteignable ${B.mins(a.rpo)} > RPO cible ${B.mins(b.rpo)}`);
  if (opt === 'degrade') {
    const m = L.mbco[id];
    if (!m) out.push('Capacité minimale (MBCO) non définie');
    else if (a.mbcoMax && m > a.mbcoMax) out.push(`MBCO ${m} % supérieur à la capacité du mode dégradé (${a.mbcoMax} %)`);
    else if (id === 'acces' && m < 60) out.push('MBCO inférieur aux 60 % exigés par l’exploitation du stade');
  }
  if (opt === 'fournisseur' && !B.attestFresh(L, id)) out.push('Attestation de test du fournisseur absente ou de plus de 12 mois');
  return out;
};
B.stratOk = (L, id) => !B.stratIssues(L, id).length;
B.totalCost = L => B.PROC_IDS.reduce((s, id) => s + (L.strat[id] ? B.OPTIONS[L.strat[id]].cost : 0), 0);
B.praIssues = function (L) {
  const s = L.pra.steps, out = [];
  for (const k of B.PRA_ORDER) if (!s.includes(k)) out.push(`Étape manquante : ${B.PRA_STEPS[k].label}`);
  for (const k of s) if (B.PRA_STEPS[k]?.trap) out.push(`Étape dangereuse : ${B.PRA_STEPS[k].label}`);
  for (const [a, b] of B.PRA_RULES) if (s.includes(a) && s.includes(b) && s.indexOf(a) > s.indexOf(b)) out.push(`« ${B.PRA_STEPS[a].label} » doit précéder « ${B.PRA_STEPS[b].label} »`);
  return out;
};
B.reflexIssues = function (L, k) {
  const r = L.reflex[k], d = B.REFLEX[k], out = [];
  if (r.trigger !== d.good) out.push('Critère d’activation absent ou non mesurable');
  if (!r.owner) out.push('Aucun responsable de la fiche');
  const good = r.actions.filter(a => d.goodActions.includes(a)).length;
  if (good < 3) out.push('Moins de trois premières actions utiles');
  for (const a of r.actions) if (d.badActions.includes(a)) out.push(`Action à proscrire : ${d.actions[a]}`);
  if (k === 'siege' && r.plan !== 'pra-bil') out.push('La fiche ne renvoie pas au PRA de la billetterie');
  if (k === 'cyber' && !r.noFailover) out.push('Bascule vers le secours non interdite avant levée de doute');
  return out;
};
B.contactIssues = function (L) {
  const out = [];
  for (const [k, r] of Object.entries(B.ROLES)) {
    const c = L.contacts[k];
    if (!c.who) out.push(`${r.label} : titulaire manquant`);
    if (!c.deputy) out.push(`${r.label} : suppléant manquant`);
    else if (c.deputy === c.who) out.push(`${r.label} : le suppléant est le titulaire`);
    if (!c.mobile) out.push(`${r.label} : aucun numéro joignable hors du SI`);
  }
  return out;
};
B.contactsExported = L => !!L.contactsExport && L.contactsExport.rev === L.contactsRev;
B.cellIssues = function (L) {
  const out = [], c = L.contacts;
  if (c.decideur.who !== 'helene') out.push('Le décideur doit être la directrice générale');
  if (c.coord.who !== 'karim') out.push('Le coordinateur de crise doit être le DSI');
  if (c.porte.who !== 'ines') out.push('Un porte-parole unique doit être désigné (communication)');
  if (!c.scribe.who) out.push('Personne ne tient la main courante');
  if (L.cell.repli !== 'stade') out.push('Le lieu de repli doit être hors du siège et indépendant du SI');
  if (L.cell.bridge !== 'pont') out.push('Le moyen de conférence de secours doit être indépendant du SI');
  return out;
};
B.commIssues = (L, k) => {
  const c = L.comms[k], out = [];
  if (c.channel !== B.COMMS[k].good) out.push('Canal inadapté (dépend du SI touché ou multiplie les voix)');
  if (c.validatedBy !== 'ines') out.push('Modèle non validé par le porte-parole');
  return out;
};
B.programIssues = L => {
  const out = [], ex = L.exercises.filter(e => e.status !== 'Annulé');
  for (const t of ['table', 'technique', 'reelle']) {
    const e = ex.find(x => x.type === t);
    if (!e) out.push(`Aucun exercice « ${B.EX_TYPES[t].label} » programmé`);
    else if (e.goal === 'vague') out.push(`${B.EX_TYPES[t].label} : objectif non mesurable`);
  }
  return out;
};
B.pcaReady = L => [
  ...B.PROC_IDS.flatMap(id => B.biaOk(L, id) ? [] : [`BIA ${B.PROCS[id].label}`]),
  ...B.PROC_IDS.flatMap(id => B.stratOk(L, id) ? [] : [`Stratégie ${B.PROCS[id].label}`]),
  ...(B.praIssues(L).length ? ['PRA billetterie'] : []),
  ...(B.reflexIssues(L, 'siege').length ? ['Fiche réflexe perte du siège'] : []),
  ...(B.reflexIssues(L, 'cyber').length ? ['Fiche réflexe cyberattaque'] : []),
  ...(B.contactIssues(L).length || !B.contactsExported(L) ? ['Annuaire de crise'] : []),
  ...(B.cellIssues(L).length ? ['Cellule de crise'] : []),
  ...(['clients', 'personnel'].some(k => B.commIssues(L, k).length) ? ['Modèles de communication'] : []),
];

/* ====================================================================== 11. Système de management : actions (console) */
const req = (c, m) => { if (!c) throw new Error(m); };
B.journal = (L, who, text) => { L.journal.push({ t: L.t, who, text }); };
B.setCell = (L, id, crit, i, v) => {
  req(B.PROCS[id] && B.CRITERIA.some(([c]) => c === crit) && i >= 0 && i < B.HORIZONS.length, 'Cellule inconnue.');
  req(v === null || (Number.isInteger(v) && v >= 0 && v <= 4), 'Niveau entre 0 et 4.');
  L.bia[id].grid[crit][i] = v; L.bia[id].signed = null;
};
B.setTargets = (L, id, f) => {
  const b = L.bia[id];
  const num = (v, name) => { if (v === '' || v == null) return null; const n = Number(v); req(Number.isInteger(n) && n > 0 && n <= 43200, `${name} : saisis un nombre entier de minutes entre 1 et 43 200.`); return n; };
  const rto = num(f.rto, 'RTO'), rpo = num(f.rpo, 'RPO'), pdma = num(f.pdma, 'PDMA');
  const tier = f.tier === '' || f.tier == null ? null : Number(f.tier);
  req(tier == null || [1, 2, 3, 4].includes(tier), 'Criticité entre 1 et 4.');
  Object.assign(b, { rto, rpo, pdma, tier }); b.signed = null;
};
B.toggleDep = (L, id, kind, key) => {
  const list = L.bia[id][kind]; req(Array.isArray(list), 'Type de dépendance inconnu.');
  if (kind === 'procs') req(key !== id, 'Un processus ne dépend pas de lui-même.');
  const i = list.indexOf(key); if (i >= 0) list.splice(i, 1); else list.push(key);
  L.bia[id].signed = null;
};
B.signBia = (L, id) => {
  const issues = B.biaIssues(L, id);
  req(!issues.length, 'Validation refusée : ' + issues.join(' · '));
  L.bia[id].signed = { by: B.PROCS[id].owner, t: L.t };
  B.journal(L, B.PROCS[id].owner, `BIA « ${B.PROCS[id].label} » validée`);
};
B.setStrategy = (L, id, opt) => {
  req(!opt || B.OPTIONS[opt], 'Option inconnue.');
  if (opt) req(B.OPTIONS[opt].applies.includes(id), `${B.OPTIONS[opt].label} ne s’applique pas à « ${B.PROCS[id].label} ».`);
  L.strat[id] = opt || null; L.decisions = L.decisions.filter(d => d.type !== 'strategie');
};
B.setMbco = (L, id, v) => { const n = Number(v); req(Number.isInteger(n) && n >= 1 && n <= 100, 'MBCO : pourcentage entier entre 1 et 100.'); L.mbco[id] = n; L.decisions = L.decisions.filter(d => d.type !== 'strategie'); };
B.requestAttest = (L, id) => {
  req(L.strat[id] === 'fournisseur', 'Retiens d’abord la continuité fournisseur pour ce processus.');
  const sup = B.achieved(L, id).sup;
  req(sup === 'EDP', 'Ce fournisseur ne délivre pas d’attestation de test de son plan de reprise.');
  L.attest[id] = '2026-11-20';
  B.journal(L, 'Léa', 'Attestation de test PCA reçue de l’éditeur de paie (exercice du 20/11/2026)');
};
B.approveStrategy = (L) => {
  const bad = B.PROC_IDS.filter(id => !B.stratOk(L, id));
  req(!bad.length, 'Arbitrage incomplet : ' + bad.map(id => B.PROCS[id].label + ' (' + B.stratIssues(L, id)[0] + ')').join(' · '));
  const total = B.totalCost(L);
  req(total <= B.POLICY.budget, `Coût annuel ${B.euro(total)} au-delà de l’enveloppe de ${B.euro(B.POLICY.budget)}.`);
  L.decisions = L.decisions.filter(d => d.type !== 'strategie');
  L.decisions.push({ type: 'strategie', by: 'Karim', t: L.t, total, choices: clone(L.strat) });
  B.journal(L, 'Karim', `Comité de pilotage : stratégies approuvées (${B.euro(total)} par an)`);
};
B.praAdd = (L, k) => { req(B.PRA_STEPS[k], 'Étape inconnue.'); req(!L.pra.steps.includes(k), 'Étape déjà présente.'); L.pra.steps.push(k); };
B.praRemove = (L, k) => { L.pra.steps = L.pra.steps.filter(x => x !== k); };
B.praMove = (L, k, d) => { const s = L.pra.steps, i = s.indexOf(k), j = i + d; if (i < 0 || j < 0 || j >= s.length) return; [s[i], s[j]] = [s[j], s[i]]; };
B.setReflex = (L, k, patch) => {
  req(B.REFLEX[k], 'Fiche inconnue.');
  const r = L.reflex[k];
  if ('trigger' in patch) { req(!patch.trigger || B.REFLEX[k].triggers[patch.trigger], 'Critère inconnu.'); r.trigger = patch.trigger; }
  if ('owner' in patch) { req(!patch.owner || B.ROLES[patch.owner], 'Rôle inconnu.'); r.owner = patch.owner; }
  if ('plan' in patch) r.plan = patch.plan;
  if ('noFailover' in patch) r.noFailover = !!patch.noFailover;
  if ('toggle' in patch) { const a = patch.toggle; req(B.REFLEX[k].actions[a], 'Action inconnue.'); const i = r.actions.indexOf(a); if (i >= 0) r.actions.splice(i, 1); else r.actions.push(a); }
};
B.setContact = (L, role, patch) => {
  req(B.ROLES[role], 'Rôle inconnu.');
  const c = L.contacts[role];
  if ('who' in patch) { req(!patch.who || B.PEOPLE[patch.who], 'Personne inconnue.'); c.who = patch.who; }
  if ('deputy' in patch) { req(!patch.deputy || B.PEOPLE[patch.deputy], 'Personne inconnue.'); req(!patch.deputy || patch.deputy !== c.who, 'Le suppléant doit être une autre personne que le titulaire.'); c.deputy = patch.deputy; }
  if ('mobile' in patch) c.mobile = !!patch.mobile;
  L.contactsRev++;
};
B.exportContacts = L => {
  const issues = B.contactIssues(L); req(!issues.length, 'Export refusé : ' + issues[0] + (issues.length > 1 ? ` (et ${issues.length - 1} autre${issues.length > 2 ? 's' : ''})` : ''));
  L.contactsExport = { t: L.t, rev: L.contactsRev, copies: ['Classeur papier au stade', 'Clé USB chiffrée du coordinateur', 'Coffre du site Ondalis'] };
  B.journal(L, 'Karim', 'Annuaire de crise exporté hors ligne (3 copies)');
};
B.setCellPlace = (L, patch) => {
  if ('repli' in patch) { req(B.REPLI[patch.repli], 'Lieu inconnu.'); L.cell.repli = patch.repli; }
  if ('bridge' in patch) { req(B.BRIDGE[patch.bridge], 'Moyen inconnu.'); L.cell.bridge = patch.bridge; }
};
B.setComm = (L, k, patch) => {
  req(B.COMMS[k], 'Public inconnu.');
  const c = L.comms[k];
  if ('channel' in patch) { req(!patch.channel || B.COMMS[k].channels[patch.channel], 'Canal inconnu.'); c.channel = patch.channel; c.validatedBy = ''; }
  if ('body' in patch) { c.body = String(patch.body).slice(0, 600); c.validatedBy = ''; }
};
B.validateComm = (L, k, who) => {
  req(B.COMMS[k], 'Public inconnu.');
  req(L.comms[k].channel, 'Choisis d’abord un canal.');
  req(who === L.contacts.porte.who && who, 'Seul le porte-parole désigné dans l’annuaire valide un message public.');
  L.comms[k].validatedBy = who;
};
B.publishPca = L => {
  const missing = B.pcaReady(L);
  req(!missing.length, 'Publication refusée, éléments non conformes : ' + missing.join(' · '));
  L.pca = { version: '1.0', status: 'Publié', approvedBy: 'helene', offline: true, published: L.t, diffusion: ['Cellule de crise', 'Responsables de processus', 'Ondalis (annexes techniques)'] };
  B.journal(L, 'Hélène', 'PCA version 1.0 approuvé et diffusé, copies hors ligne remises');
};
B.addExercise = (L, f) => {
  req(B.EX_TYPES[f.type], 'Type d’exercice inconnu.');
  req(B.EX_GOALS[f.type][f.goal], 'Objectif inconnu pour ce type d’exercice.');
  req(/^2027-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(f.date || ''), 'Date attendue au format AAAA-MM-JJ, en 2027.');
  req(f.scenario && f.scenario.trim().length >= 6, 'Décris le scénario en quelques mots.');
  const id = 'EX-' + String(L.exercises.length + 1).padStart(2, '0');
  L.exercises.push({ id, type: f.type, goal: f.goal, date: f.date, scenario: f.scenario.trim().slice(0, 120), status: 'Planifié' });
  return id;
};
B.cancelExercise = (L, id) => { const e = L.exercises.find(x => x.id === id); req(e, 'Exercice inconnu.'); e.status = 'Annulé'; };

/* ----- crise (mission finale) */
B.crisisStart = (L, at) => {
  L.crisis = { at, declared: null, criterion: '', activated: null, convened: null, isolation: null, degrade: null, comms: {}, retex: null, psp: null, ret: null, closed: null };
};
const cstep = (L, who, text, sec = 60) => { B.advance(L, sec); B.journal(L, who, text); };
B.crisisAct = function (L, act, f = {}) {
  const c = L.crisis; req(c, 'Aucune crise en cours.');
  req(!c.closed, 'La crise est close.');
  switch (act) {
    case 'declare':
      req(!c.declared, 'Incident déjà déclaré.');
      c.declared = { t: L.t }; cstep(L, 'Hugo', 'Incident déclaré : siège injoignable, billetterie en erreur'); break;
    case 'qualify':
      req(c.declared, 'Déclare d’abord l’incident.');
      req(B.REFLEX.siege.triggers[f.criterion], 'Choisis un critère de la fiche réflexe.');
      req(f.criterion === 'seuil', 'Ce critère ne figure pas dans la fiche réflexe publiée : qualifie au regard du seuil écrit.');
      c.criterion = f.criterion; c.qualified = { t: L.t }; cstep(L, 'Karim', 'Critère d’activation atteint : siège inaccessible, billetterie indisponible plus de 30 min un jour de match'); break;
    case 'activate':
      req(c.qualified, 'Qualifie d’abord l’incident au regard du critère d’activation.');
      req(f.by === L.contacts.decideur.who || f.by === L.contacts.decideur.deputy, 'Seul le décideur désigné (ou son suppléant) active le PCA.');
      c.activated = { t: L.t, by: f.by }; cstep(L, B.PEOPLE[f.by].name, 'PCA activé : scénario « perte du siège », PRA billetterie déclenché'); break;
    case 'convene':
      req(c.activated, 'Le PCA n’est pas activé.');
      c.convened = { t: L.t, place: L.cell.repli, bridge: L.cell.bridge }; cstep(L, 'Karim', `Cellule de crise convoquée par SMS (${B.REPLI[L.cell.repli]}, ${B.BRIDGE[L.cell.bridge]})`); break;
    case 'isolate':
      req(c.activated, 'Le PCA n’est pas activé.');
      c.isolation = { t: L.t }; cstep(L, 'Ondalis', 'Isolement confirmé : siège hors tension, lien inter-sites coupé côté Ondalis'); break;
    case 'degrade':
      req(c.activated, 'Le PCA n’est pas activé.');
      c.degrade = { t: L.t }; cstep(L, 'Sofiane', 'Contrôle d’accès en mode dégradé : lecteurs autonomes, liste blanche chargée'); break;
    case 'publish': {
      const k = f.audience; req(B.COMMS[k], 'Public inconnu.');
      req(c.activated, 'Le PCA n’est pas activé.');
      req(!B.commIssues(L, k).length, 'Le modèle n’est pas prêt : ' + B.commIssues(L, k).join(' · '));
      c.comms[k] = { t: L.t, channel: L.comms[k].channel }; cstep(L, 'Inès', `Message « ${B.COMMS[k].label} » publié (${B.COMMS[k].channels[L.comms[k].channel]})`); break;
    }
    case 'psp':
      req(L.metrics.promotedAt != null, 'Rien à rapprocher tant que la base de secours n’a pas été promue.');
      c.psp = { t: L.t, lost: L.metrics.lostTx || 0 }; cstep(L, 'Thomas', `Rapprochement PSP : ${L.metrics.lostTx || 0} paiement(s) sans billet, billets réémis`); break;
    case 'retex': {
      const rto = Number(f.rto), rpo = Number(f.rpo);
      req(Number.isInteger(rto) && rto >= 0, 'RTO réel : nombre entier de minutes.');
      req(Number.isInteger(rpo) && rpo >= 0, 'RPO réel : nombre entier de secondes.');
      c.retex = Object.assign(c.retex || { actions: [] }, { rto, rpo, t: L.t }); B.journal(L, 'Karim', `Compte rendu : RTO réel ${rto} min, RPO réel ${rpo} s`); break;
    }
    case 'action': {
      req(f.text && f.text.trim().length >= 8, 'Décris l’action en une phrase.');
      req(B.PEOPLE[f.owner], 'Choisis un responsable.');
      req(/^2027-\d{2}-\d{2}$/.test(f.due || ''), 'Échéance au format AAAA-MM-JJ, en 2027.');
      c.retex ||= { actions: [] };
      c.retex.actions.push({ text: f.text.trim().slice(0, 140), owner: f.owner, due: f.due }); break;
    }
    case 'return':
      req(['maintien', 'immediat', 'abandon'].includes(f.decision), 'Décision inconnue.');
      if (f.decision === 'immediat') req(false, 'Refusé : le siège n’est pas requalifié (énergie, baie, sql-bil01 non resynchronisé).');
      req(c.psp, 'Le rapprochement des paiements avec le PSP n’est pas fait.');
      req(/^2027-\d{2}-\d{2}$/.test(f.date || ''), 'Date de retour planifiée attendue (AAAA-MM-JJ, en 2027).');
      c.ret = { decision: f.decision, date: f.date, t: L.t, by: L.contacts.decideur.who }; cstep(L, 'Hélène', `Retour à la normale : maintien sur le secours, retour au siège planifié le ${f.date} après resynchronisation`); break;
    case 'close':
      req(c.ret, 'Décide d’abord des conditions du retour à la normale.');
      req(c.retex && c.retex.actions.length >= 3, 'Le compte rendu et le plan d’amélioration ne sont pas consignés.');
      c.closed = { t: L.t, by: L.contacts.decideur.who }; cstep(L, 'Hélène', 'Fin de crise prononcée, PCA désactivé, RETEX à froid programmé'); break;
    default: req(false, 'Action inconnue.');
  }
};
B.measuredRto = L => {
  const c = L.crisis; if (!c) return null;
  const e = L.ev.find(x => x.k === 'public' && x.code === 200 && x.site === 'secours' && x.t >= c.at);
  return e ? Math.round((e.t - c.at) / 60) : null;
};
B.measuredRpo = L => L.metrics.promotedAt != null ? Math.round(L.metrics.lostSec || 0) : null;

/* ====================================================================== 12. Synthèses pour la console */
B.readiness = L => {
  const parts = [
    ['BIA validées', B.PROC_IDS.filter(id => L.bia[id].signed).length, B.PROC_IDS.length],
    ['Stratégies conformes', B.PROC_IDS.filter(id => B.stratOk(L, id)).length, B.PROC_IDS.length],
    ['Fiches réflexes conformes', Object.keys(B.REFLEX).filter(k => !B.reflexIssues(L, k).length).length, Object.keys(B.REFLEX).length],
    ['Rôles de crise complets', Object.keys(B.ROLES).filter(k => { const c = L.contacts[k]; return c.who && c.deputy && c.deputy !== c.who && c.mobile; }).length, Object.keys(B.ROLES).length],
    ['Exercices programmés', Math.min(3, ['table', 'technique', 'reelle'].filter(t => L.exercises.some(e => e.type === t && e.goal !== 'vague' && e.status !== 'Annulé')).length), 3],
  ];
  return parts;
};
B.isoStatus = (L, key) => {
  const ok = {
    scope: true, policy: true, objectives: B.PROC_IDS.every(id => L.bia[id].rto != null && L.bia[id].rpo != null),
    support: B.contactsExported(L), bia: B.PROC_IDS.every(id => L.bia[id].signed),
    strategy: L.decisions.some(d => d.type === 'strategie'), plans: L.pca.status === 'Publié',
    exercises: !B.programIssues(L).length, evaluation: !!(L.crisis && L.crisis.retex),
    metrics: B.ev(L, 'lag') || L.metrics.promotedAt != null, audit: L.reviews.some(r => r.kind === 'audit'),
    review: L.reviews.some(r => r.kind === 'revue'), improve: !!(L.crisis && L.crisis.retex && L.crisis.retex.actions.length >= 3),
  };
  return ok[key] ? 'Conforme' : key === 'scope' || key === 'policy' ? 'Conforme' : 'À traiter';
};
B.scheduleReview = (L, kind, date) => {
  req(['audit', 'revue'].includes(kind), 'Type inconnu.');
  req(/^2027-\d{2}-\d{2}$/.test(date || ''), 'Date attendue au format AAAA-MM-JJ, en 2027.');
  L.reviews.push({ kind, date, t: L.t });
};

/* ====================================================================== 13. Infrastructure : vues synthétiques pour la console */
B.infraSummary = L => {
  const p1 = L.h['sql-bil01'].pg, p2 = L.h['sql-bil02'].pg;
  const prim = p1.role === 'primary' && p1.running ? 'sql-bil01' : p2.role === 'primary' && p2.running ? 'sql-bil02' : null;
  const sb = prim === 'sql-bil01' ? 'sql-bil02' : 'sql-bil01';
  const st = B.replState(L, sb);
  const lag = prim && L.h[sb].pg.role === 'standby' ? Math.max(0, L.h[prim].pg.lastTx - L.h[sb].pg.lastTx) : null;
  return {
    primary: prim, standby: L.h[sb].pg.role === 'standby' ? sb : null, streaming: st.ok, why: st.why, lagSec: lag,
    vip: B.vipHolders(L), billetterie: L.dns.ns1.rr.billetterie, api: L.dns.ns1.rr.api, serial: L.dns.master.serial,
    publicSite: publicSite(L),
  };
};

/* ====================================================================== 14. Appréciation des risques, ressources, maintien en condition */
B.RISKS = {
  incendie: { label: 'Incendie ou dégât des eaux dans le local technique du siège', cause: 'Local unique au sous-sol, détection sans extinction automatique', procs: ['billet', 'acces', 'boutique', 'mail'], p: 2, i: 4 },
  rancon: { label: 'Rançongiciel sur le système d’information de gestion', cause: 'Comptes à privilèges partagés, sauvegardes en ligne', procs: ['billet', 'paie', 'fourn', 'mail'], p: 3, i: 4 },
  psp: { label: 'Indisponibilité prolongée du prestataire de paiement', cause: 'Prestataire unique, pas de second acquéreur', procs: ['billet', 'boutique'], p: 2, i: 3 },
  fibre: { label: 'Coupure du lien fibre du siège', cause: 'Une seule adduction, GTR 4 h', procs: ['billet', 'mail'], p: 3, i: 2 },
  ondalis: { label: 'Site de secours indisponible au moment du sinistre', cause: 'Dépendance à un seul hébergeur de secours', procs: ['billet'], p: 1, i: 4 },
  energie: { label: 'Coupure électrique longue au siège', cause: 'Onduleur de 20 min, pas de groupe électrogène', procs: ['billet', 'acces', 'mail'], p: 2, i: 3 },
  absent: { label: 'Absentéisme massif (épidémie, grève des transports)', cause: 'Compétences concentrées sur quelques personnes', procs: ['paie', 'acces'], p: 2, i: 2 },
};
B.TREATMENTS = { reduire: 'Réduire (mesures de prévention ou de continuité)', transferer: 'Transférer (assurance, contrat)', accepter: 'Accepter (décision signée de la direction)', eviter: 'Éviter (supprimer l’activité ou la cause)' };
B.riskScore = (p, i) => p * i;
B.riskLevel = n => n >= 12 ? 'Critique' : n >= 8 ? 'Élevé' : n >= 4 ? 'Moyen' : 'Faible';
B.setRisk = (L, id, patch) => {
  req(B.RISKS[id], 'Risque inconnu.');
  const r = L.risks[id];
  if ('p' in patch) { const n = +patch.p; req([1, 2, 3, 4].includes(n), 'Vraisemblance entre 1 et 4.'); r.p = n; }
  if ('i' in patch) { const n = +patch.i; req([1, 2, 3, 4].includes(n), 'Gravité entre 1 et 4.'); r.i = n; }
  if ('treatment' in patch) {
    req(!patch.treatment || B.TREATMENTS[patch.treatment], 'Traitement inconnu.');
    if (patch.treatment === 'accepter' && B.riskScore(r.p, r.i) >= 8) req(false, 'Un risque élevé ou critique ne s’accepte que par décision signée de la direction : traite-le d’abord, ou réduis sa cotation après mesure.');
    r.treatment = patch.treatment;
  }
  if ('owner' in patch) { req(!patch.owner || B.PEOPLE[patch.owner], 'Personne inconnue.'); r.owner = patch.owner; }
  if ('measure' in patch) r.measure = String(patch.measure).slice(0, 160);
};
B.RESOURCES = {
  billet: [['J0 (4 premières heures)', '2 exploitants, 1 commercial', 'Aucun poste dédié (télétravail)', 'BIL au secours, DNS, PSP'], ['J+1', '4 personnes', '4 postes au stade', 'BIL, messagerie'], ['J+7', 'Équipe complète (9)', 'Locaux provisoires', 'Toutes les applications de vente']],
  acces: [['J0', '12 stadiers, 2 superviseurs', 'Lecteurs autonomes, 2 guichets', 'Liste blanche exportée'], ['J+1', 'Idem', 'Idem', 'CTL resynchronisé'], ['J+7', 'Idem', 'Idem', 'Fonctionnement nominal']],
  boutique: [['J0', '3 vendeurs', '2 TPE autonomes', 'Aucune (caisse hors ligne)'], ['J+1', '3 vendeurs', 'Caisses', 'CAI'], ['J+7', 'Équipe complète', 'Caisses', 'CAI, ERP']],
  paie: [['J0', '—', '—', '—'], ['J+1', '1 gestionnaire de paie', '1 poste', 'Paie SaaS, banque'], ['J+3', '2 gestionnaires', '2 postes', 'Paie SaaS, banque, messagerie']],
  fourn: [['J0', '—', '—', '—'], ['J+3', '1 comptable', '1 poste', 'ERP'], ['J+7', '2 comptables', '2 postes', 'ERP, banque']],
  mail: [['J0', '1 technicien', 'Téléphones mobiles', 'SMS de crise, pont audio'], ['J+1', '2 techniciens', 'Postes nomades', 'M365'], ['J+7', 'Centre de services complet', 'Locaux provisoires', 'M365, ToIP']],
};
B.MCO = {
  bia: { label: 'Revue de la BIA avec les responsables de processus', every: 12, last: '2023-10-12' },
  contacts: { label: 'Vérification de l’annuaire de crise (appel de test)', every: 3, last: '2026-06-02' },
  reflex: { label: 'Relecture des fiches réflexes', every: 6, last: '2025-11-20' },
  pra: { label: 'Revue du PRA billetterie après changement d’infrastructure', every: 6, last: '2026-02-03' },
  supplier: { label: 'Collecte des attestations de test des fournisseurs', every: 12, last: '2024-11-08' },
  training: { label: 'Formation des nouveaux membres de la cellule', every: 12, last: '2026-01-15' },
};
B.today = L => B.stamp(L).slice(0, 10);
B.addMonths = (d, m) => { const [y, mo, da] = d.split('-').map(Number); const t = new Date(Date.UTC(y, mo - 1 + m, da)); return t.toISOString().slice(0, 10); };
B.mcoDue = (L, k) => B.addMonths(L.mco[k], B.MCO[k].every);
B.mcoLate = (L, k) => B.mcoDue(L, k) < B.today(L);
B.markReviewed = (L, k) => { req(B.MCO[k], 'Élément inconnu.'); L.mco[k] = B.today(L); B.journal(L, 'Karim', `Maintien en condition : « ${B.MCO[k].label} » effectué`); };
B.setExercise = (L, id, patch) => {
  const e = L.exercises.find(x => x.id === id); req(e, 'Exercice inconnu.');
  req(e.status !== 'Annulé', 'Exercice annulé.');
  if ('lead' in patch) { req(!patch.lead || B.PEOPLE[patch.lead], 'Personne inconnue.'); e.lead = patch.lead; }
  if ('observer' in patch) { const o = patch.observer; req(B.PEOPLE[o], 'Personne inconnue.'); e.observers ||= []; const i = e.observers.indexOf(o); if (i >= 0) e.observers.splice(i, 1); else e.observers.push(o); }
  if ('status' in patch) {
    const order = ['Planifié', 'Préparé', 'Réalisé'];
    req(order.includes(patch.status), 'Statut inconnu.');
    if (patch.status === 'Préparé') req(e.lead && (e.observers || []).length >= 1, 'Un exercice se prépare avec un animateur et au moins un observateur.');
    if (patch.status === 'Réalisé') req(e.status === 'Préparé', 'Un exercice doit être préparé avant d’être réalisé.');
    e.status = patch.status;
  }
};
B.addFinding = (L, id, f) => {
  const e = L.exercises.find(x => x.id === id); req(e, 'Exercice inconnu.');
  req(e.status === 'Réalisé', 'Les constats se saisissent après la réalisation de l’exercice.');
  req(f.text && f.text.trim().length >= 8, 'Décris le constat en une phrase.');
  req(['ecart', 'point', 'bonne'].includes(f.kind), 'Nature du constat inconnue.');
  (e.findings ||= []).push({ kind: f.kind, text: f.text.trim().slice(0, 160) });
};
B.sitrep = L => {
  const c = L.crisis; if (!c) return null;
  const inf = B.infraSummary(L), rto = B.measuredRto(L);
  return {
    when: B.dayFr(L) + ', ' + B.hhmm(L),
    facts: ['Incendie dans le local technique du siège à ' + B.hhmm(L, c.at) + ' : sql-bil01, web01 et la téléphonie hors service.', c.isolation ? 'Isolement du siège confirmé par Ondalis à ' + B.hhmm(L, c.isolation.t) + '.' : 'Isolement du siège non confirmé.'],
    impacts: [rto != null ? 'Billetterie rétablie depuis le secours (' + rto + ' min après l’incident).' : 'Billetterie en ligne indisponible.', c.degrade ? 'Contrôle d’accès en mode dégradé depuis ' + B.hhmm(L, c.degrade.t) + '.' : 'Contrôle d’accès : mode dégradé non activé.', L.metrics.promotedAt != null ? (L.metrics.lostTx || 0) + ' paiement(s) sans billet à rapprocher.' : 'Perte de données non encore mesurée.'],
    tech: ['Base primaire : ' + (inf.primary || 'aucune'), 'VIP de secours : ' + (inf.vip.join(', ') || 'absente'), 'DNS public billetterie : ' + (inf.billetterie ? inf.billetterie.ips.join(', ') : '—')],
    next: c.closed ? 'Crise close.' : 'Prochain point de situation à ' + B.hhmm(L, L.t + 1800 - (L.t % 1800)) + '.',
  };
};


B.OBS_GRID = {
  table: ['Le critère d’activation a été cité avant la décision', 'Chaque rôle était tenu (titulaire ou suppléant)', 'La main courante était horodatée', 'Un seul porte-parole s’est exprimé', 'Le prochain point de situation était annoncé'],
  simulation: ['Les stimuli ont été traités dans l’ordre de priorité', 'Le premier message clients est parti dans le délai', 'Les décisions ont été consignées avec leur auteur', 'La cellule a demandé des faits, pas des hypothèses'],
  technique: ['La procédure utilisée était celle de l’annexe technique', 'La durée a été mesurée de bout en bout', 'Le résultat a été vérifié fonctionnellement', 'Les écarts de procédure ont été notés'],
  reelle: ['Le gel des ventes a précédé la promotion', 'La perte de données a été mesurée (LSN, ventes)', 'Le service a été vérifié par le nom public', 'L’ancien primaire a été réintégré', 'Le retour a été décidé sur critères'],
};
B.toggleObs = (L, id, i) => {
  const e = L.exercises.find(x => x.id === id); req(e, 'Exercice inconnu.');
  req(e.status === 'Réalisé', 'La grille d’observation se remplit pendant et après l’exercice.');
  req(B.OBS_GRID[e.type][i] != null, 'Critère inconnu.');
  e.observed ||= []; const k = e.observed.indexOf(i); if (k >= 0) e.observed.splice(k, 1); else e.observed.push(i);
};
B.crisisNote = (L, who, text) => {
  req(L.crisis && !L.crisis.closed, 'Aucune crise ouverte.');
  req(B.PEOPLE[who], 'Auteur inconnu.');
  req(text && text.trim().length >= 4, 'Saisis un fait daté, en une phrase.');
  B.advance(L, 30); B.journal(L, B.PEOPLE[who].name, text.trim().slice(0, 200));
};

/* ====================================================================== 15. Fournisseurs, arbre d'appel, écarts */
B.CLAUSES = {
  pca: 'Le fournisseur maintient et teste un plan de continuité couvrant le service',
  rto: 'Délai de reprise et perte de données maximale écrits au contrat',
  notif: 'Notification des incidents majeurs sous 4 h, avec point de contact 24/7',
  audit: 'Droit d’audit ou communication du rapport d’exercice annuel',
  sortie: 'Réversibilité : restitution des données dans un format exploitable',
};
B.setClause = (L, sup, k) => {
  req(B.SUPPLIERS[sup] && B.CLAUSES[k], 'Clause inconnue.');
  const list = (L.clauses[sup] ||= []); const i = list.indexOf(k); if (i >= 0) list.splice(i, 1); else list.push(k);
};
B.supplierScore = (L, sup) => (L.clauses[sup] || []).length;
B.callTree = L => {
  // appel de test : un rôle répond si le titulaire ou le suppléant est joignable hors SI
  const out = [];
  let t = 0;
  for (const [k, r] of Object.entries(B.ROLES)) {
    const c = L.contacts[k];
    t += 45;
    if (!c.who) { out.push({ role: r.label, who: '—', ok: false, t, note: 'Rôle sans titulaire' }); continue; }
    if (c.mobile) { out.push({ role: r.label, who: B.PEOPLE[c.who].name, ok: true, t, note: 'Répond au mobile' }); continue; }
    t += 120;
    if (c.deputy && c.deputy !== c.who) out.push({ role: r.label, who: B.PEOPLE[c.deputy].name, ok: true, t, note: 'Titulaire injoignable hors SI, suppléant joint' });
    else out.push({ role: r.label, who: B.PEOPLE[c.who].name, ok: false, t, note: 'Injoignable : pas de numéro hors SI ni de suppléant' });
  }
  return out;
};
B.runCallTree = L => {
  const r = B.callTree(L);
  L.callTests.push({ t: L.t, ok: r.filter(x => x.ok).length, total: r.length, dur: r[r.length - 1].t });
  B.journal(L, 'Hugo', `Test de l’arbre d’appel : ${r.filter(x => x.ok).length}/${r.length} rôles joints en ${Math.round(r[r.length - 1].t / 60)} min`);
  return r;
};
B.gaps = (L, risk) => {
  const R = B.RISKS[risk]; if (!R) return [];
  return R.procs.map(id => {
    const d = B.dmia(L, id), a = L.strat[id] ? B.achieved(L, id) : null;
    const rto = a ? a.rto : null;
    return { id, dmia: d, target: L.bia[id].rto, achievable: rto, ok: rto != null && L.bia[id].rto != null && rto <= L.bia[id].rto, risky: risk === 'ondalis' && L.strat[id] === 'tiede' };
  });
};
})(typeof window !== 'undefined' ? window : globalThis);

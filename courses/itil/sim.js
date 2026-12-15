/* Uptime · ITIL concret — simulateur de l'outil ITSM « Service Desk Aurora » (sans DOM).
   Modèle : incidents, demandes, changements, problèmes, CMDB (+ rapprochement NetBox), connaissances, supervision Centreon,
   SLA (horloge simulée, heures ouvrées), indicateurs. Toute modification passe par X.act(L, op, args) ; L est du JSON pur
   (snapshot = JSON.stringify). Temps : minutes depuis le 1er décembre 2026 00:00 (heure locale « naïve »). */
(function (G) {
'use strict';
const X = G.ITSM = {};
// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const D = 1440, H = 60;
const at = (day, h, m = 0) => (day - 1) * D + h * H + m;          // jour de décembre 2026
const atN = (day, h, m = 0) => (day - 31) * D + h * H + m;        // jour de novembre 2026
const BASE = Date.UTC(2026, 11, 1);
const dt = t => new Date(BASE + t * 60000);
const p2 = n => String(n).padStart(2, '0');
const DOW = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const DOWL = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MON = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const fmt = t => { const d = dt(t); return `${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };
const fmtS = t => { const d = dt(t); return `${DOW[d.getUTCDay()]} ${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };
const fmtH = t => { const d = dt(t); return `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };
const fmtDay = t => { const d = dt(t); return `${DOWL[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
const dow = t => dt(t).getUTCDay();
const dayStart = t => Math.floor(t / D) * D;
const dur = m => { m = Math.max(0, Math.round(m)); if (m < 60) return `${m} min`; const h = Math.floor(m / 60), r = m % 60; if (h < 48) return `${h} h${r ? ' ' + p2(r) : ''}`; const d = Math.floor(h / 24); return `${d} j ${h % 24} h`; };
const toLocal = t => { const d = dt(t); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}T${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}`; };
const fromLocal = s => { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(s || '')); if (!m) return null; return Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - BASE) / 60000); };
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const median = a => { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y); const k = b.length >> 1; return b.length % 2 ? b[k] : (b[k - 1] + b[k]) / 2; };
const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
X.util = { clone, esc, D, H, at, atN, fmt, fmtS, fmtH, fmtDay, dow, dur, toLocal, fromLocal, norm, median, mean, dt, dayStart, DOW, DOWL };

// ===================================================================== référentiels
X.STATES = ['Nouveau', 'En cours', 'En attente', 'Résolu', 'Clos', 'Annulé'];
X.HOLD = ['Attente de l\'appelant', 'Attente d\'un changement', 'Attente d\'un problème', 'Attente fournisseur'];
X.CODES = ['Résolu à distance (définitivement)', 'Résolu (définitivement)', 'Résolu à distance (contournement)', 'Résolu (contournement)', 'Non résolu (non reproductible)', 'Non résolu (trop coûteux)', 'Clos/résolu par l\'appelant', 'Doublon'];
X.IMPACT = { 1: '1 - Élevé', 2: '2 - Moyen', 3: '3 - Faible' };
X.URGENCY = { 1: '1 - Élevée', 2: '2 - Moyenne', 3: '3 - Faible' };
X.PRIO = { 1: '1 - Critique', 2: '2 - Haute', 3: '3 - Modérée', 4: '4 - Basse', 5: '5 - Planification' };
X.MATRIX = { '1,1': 1, '1,2': 2, '1,3': 3, '2,1': 2, '2,2': 3, '2,3': 4, '3,1': 3, '3,2': 4, '3,3': 5 };
X.prio = (i, u) => X.MATRIX[(+i || 3) + ',' + (+u || 3)];
X.CHANNELS = ['Téléphone', 'Portail libre-service', 'E-mail', 'Supervision (Centreon)', 'Sur place'];
X.CATS = {
  'Réseau': ['Wi-Fi', 'Connectivité', 'DHCP / DNS', 'Pare-feu / VPN'],
  'Matériel': ['Poste de travail', 'Imprimante', 'Téléphone', 'Serveur', 'Terminal de paiement'],
  'Logiciel': ['Application métier', 'Bureautique', 'Système'],
  'Identité et accès': ['Mot de passe', 'MFA', 'Droits d\'accès'],
  'Messagerie': ['Outlook', 'Mobile', 'Teams'],
  'Demande d\'information': ['Question'],
};
X.CHG_STATES = ['Nouveau', 'Évaluation', 'Autorisation', 'Planifié', 'Mise en œuvre', 'Revue', 'Clos', 'Annulé'];
X.CHG_TYPES = { standard: 'Standard', normal: 'Normal', urgent: 'Urgent' };
X.CHG_CODES = ['Réussi', 'Réussi avec des problèmes', 'Échec', 'Annulé'];
X.PRB_STATES = ['Nouveau', 'Évaluation', 'Analyse des causes', 'Correction en cours', 'Résolu', 'Clos'];
X.RISK_Q = [
  { k: 'imp', t: 'Impact sur les services si le changement échoue', o: [['Aucun', 0], ['Limité à un service secondaire', 1], ['Important : un service métier', 2], ['Critique : plusieurs services ou un service critique', 3]] },
  { k: 'exp', t: 'Ce changement a-t-il déjà été réalisé avec succès chez Aurora ?', o: [['Oui, plusieurs fois', 0], ['Une fois', 1], ['Jamais', 2]] },
  { k: 'back', t: 'Le retour arrière est-il documenté, testé et réalisable dans la fenêtre ?', o: [['Oui, testé', 0], ['Documenté mais non testé', 1], ['Non', 3]] },
  { k: 'users', t: 'Personnes privées de service pendant la fenêtre', o: [['Moins de 10', 0], ['De 10 à 100', 1], ['Plus de 100', 2]] },
];
X.riskOf = a => { if (!a || X.RISK_Q.some(q => a[q.k] == null)) return null; const s = X.RISK_Q.reduce((n, q) => n + (+a[q.k] || 0), 0); return s >= 7 ? 'Très élevé' : s >= 5 ? 'Élevé' : s >= 3 ? 'Modéré' : 'Faible'; };
X.SVC_STATUS = ['Opérationnel', 'Dégradé', 'Interruption'];

// SLA : P1/P2 en 24×7 ; P3-P5 en heures ouvrées (lun-ven 8 h-18 h)
X.SLA_DEFS = {
  1: { resp: 15, res: 4 * 60, cal: '24x7' },
  2: { resp: 30, res: 8 * 60, cal: '24x7' },
  3: { resp: 2 * 60, res: 20 * 60, cal: 'bh' },
  4: { resp: 4 * 60, res: 50 * 60, cal: 'bh' },
  5: { resp: 10 * 60, res: 100 * 60, cal: 'bh' },
};
X.CAL = { '24x7': '24 × 7', bh: 'Heures ouvrées (lun-ven 8 h-18 h)' };
function span(a, b, cal) { // minutes du calendrier entre a et b
  if (b <= a) return 0; if (cal !== 'bh') return b - a;
  let n = 0; for (let d = dayStart(a); d < b; d += D) { const w = dow(d); if (w === 0 || w === 6) continue; const s = Math.max(a, d + 8 * H), e = Math.min(b, d + 18 * H); if (e > s) n += e - s; }
  return n;
}
function addSpan(a, m, cal) { // instant où m minutes de calendrier seront écoulées depuis a
  if (cal !== 'bh') return a + m;
  let t = a, left = m;
  for (let guard = 0; guard < 400 && left > 0; guard++) { const d = dayStart(t); const w = dow(d); const s = d + 8 * H, e = d + 18 * H; if (w === 0 || w === 6 || t >= e) { t = d + D; continue; } if (t < s) t = s; const can = e - t; if (can >= left) return t + left; left -= can; t = d + D; }
  return t;
}
X.span = span; X.addSpan = addSpan;

// ===================================================================== données d'Aurora
const PEOPLE = [
  ['ql', 'Quentin Lemaire', 'Informatique', 'Administrateur réseau'], ['kh', 'Karim Haddad', 'Informatique', 'Directeur des systèmes d\'information'],
  ['mc', 'Marion Chevalier', 'Informatique', 'RSSI'], ['jp', 'Julien Petit', 'Informatique', 'Administrateur identité et messagerie'],
  ['lm', 'Léa Martin', 'Informatique', 'Technicienne support N1'], ['hb', 'Hugo Bernard', 'Informatique', 'Technicien support N1'],
  ['sb', 'Sofiane Benali', 'Informatique', 'Ingénieur réseau'], ['nr', 'Nathalie Roux', 'Informatique', 'Administratrice systèmes'],
  ['km', 'Kevin Morel', 'Informatique', 'Technicien de proximité'], ['sf', 'Sandrine Faure', 'Informatique', 'Chargée d\'applications métier'],
  ['yr', 'Yann Ricard', 'Ondalis (prestataire)', 'Ingénieur Wi-Fi'],
  ['gb', 'Gérard Blanc', 'Direction', 'Directeur général', 1], ['cd', 'Claire Dubois', 'Finance', 'Directrice administrative et financière', 1],
  ['ar', 'Antoine Renaud', 'Billetterie', 'Responsable billetterie'], ['sl', 'Sarah Lambert', 'Boutique', 'Responsable boutique'],
  ['pl', 'Paul Leroy', 'Finance', 'Comptable'], ['ef', 'Emma Fontaine', 'Communication', 'Chargée de communication'],
  ['jg', 'Julie Garnier', 'Ressources humaines', 'Gestionnaire RH'], ['ab', 'Amandine Brun', 'Ressources humaines', 'Directrice des ressources humaines'],
  ['mb', 'Mehdi Bouzid', 'Sûreté', 'Responsable sûreté du stade'], ['tv', 'Thomas Vidal', 'Sportif', 'Intendant'],
  ['cp', 'Camille Perrin', 'Marketing', 'Chargée de partenariats'], ['lr', 'Lucas Rey', 'Billetterie', 'Agent d\'accueil billetterie'],
  ['ic', 'Inès Caron', 'Exploitation du stade', 'Responsable exploitation'], ['ng', 'Nicolas Gauthier', 'Logistique', 'Logisticien'],
  ['vb', 'Valérie Bonnet', 'Billetterie', 'Chargée de billetterie'], ['rd', 'Romain David', 'Communication', 'Responsable digital'],
  ['centreon', 'Supervision Centreon', 'Informatique', 'Compte de service (intégration)'],
];
const GROUPS = [
  ['SD', 'Service Desk', ['lm', 'hb', 'ql'], 'lm', 'Premier niveau : prise d\'appels, mots de passe, demandes simples.'],
  ['NET', 'Réseau et sécurité', ['ql', 'sb'], 'kh', 'Pare-feu Palo Alto, switch cœur, commutateurs d\'accès, VLAN, VPN, Wi-Fi (avec Ondalis).'],
  ['SYS', 'Systèmes et virtualisation', ['nr'], 'kh', 'Cluster Hyper-V, serveurs Windows, sauvegarde, AD DS/DHCP/DNS.'],
  ['IAM', 'Identité et messagerie', ['jp', 'ql'], 'kh', 'Entra ID, comptes, MFA, Microsoft 365.'],
  ['PDT', 'Poste de travail', ['km'], 'lm', 'PC, imprimantes, téléphones, matériel.'],
  ['APP', 'Applications métier', ['sf'], 'kh', 'Billetterie, paie, caisses de la boutique.'],
  ['WIFI', 'Prestataire Wi-Fi (Ondalis)', ['yr'], 'yr', 'Infogérance du Wi-Fi du stade (contrat de support 24 × 7, rétablissement 2 h).'],
];
// CI : [id, nom, classe, groupe, criticité (1 critique - 4 faible), emplacement, source, propriétaire, extra]
const CIS = [
  ['SVC-BILLET', 'Billetterie et contrôle d\'accès', 'Service métier', 'APP', 1, 'Stade', 'Manuel', 'ar', { desc: 'Vente au guichet, contrôle des billets aux tourniquets (scanners Wi-Fi et filaires), badges des stadiers.' }],
  ['SVC-WIFI-STADE', 'Wi-Fi Stade', 'Service métier', 'NET', 1, 'Stade', 'Manuel', 'ic', { desc: 'SSID AURORA-STADE (opérations, scanners, presse) et AURORA-PUBLIC, VLAN 40/41.' }],
  ['SVC-WIFI-BUR', 'Wi-Fi Bureaux', 'Service métier', 'NET', 3, 'Siège', 'Manuel', 'kh', {}],
  ['SVC-LAN', 'Accès réseau des bureaux', 'Service métier', 'NET', 2, 'Siège', 'Manuel', 'kh', { desc: 'Prises filaires, VLAN 20 (utilisateurs), DHCP.' }],
  ['SVC-MAIL', 'Messagerie et collaboration (Microsoft 365)', 'Service métier', 'IAM', 2, 'Cloud', 'Manuel', 'kh', {}],
  ['SVC-VPN', 'Accès distant (GlobalProtect)', 'Service métier', 'NET', 2, 'Siège', 'Manuel', 'kh', {}],
  ['SVC-PAIE', 'Paie et RH', 'Service métier', 'APP', 2, 'Siège', 'Manuel', 'ab', {}],
  ['SVC-BOUT', 'Boutique (caisses et paiement)', 'Service métier', 'APP', 2, 'Stade', 'Manuel', 'sl', {}],
  ['SVC-VIDEO', 'Vidéoprotection', 'Service métier', 'SYS', 1, 'Stade', 'Manuel', 'mb', {}],
  ['SVC-TEL', 'Téléphonie (VoIP)', 'Service métier', 'NET', 2, 'Siège', 'Manuel', 'kh', {}],
  ['SVC-WEB', 'Site web et e-billetterie', 'Service métier', 'APP', 2, 'Hébergeur externe', 'Manuel', 'rd', { desc: 'Hébergé en SaaS chez l\'éditeur, indépendant du réseau d\'Aurora.' }],
  ['APP-BILLET', 'Logiciel de billetterie', 'Application', 'APP', 1, 'Salle serveurs', 'Manuel', 'ar', {}],
  ['APP-PAIE', 'Logiciel de paie', 'Application', 'APP', 2, 'Salle serveurs', 'Manuel', 'ab', {}],
  ['APP-CAISSE', 'Logiciel de caisse', 'Application', 'APP', 2, 'Stade', 'Manuel', 'sl', {}],
  ['SRV-BILLET01', 'SRV-BILLET01', 'Serveur virtuel', 'SYS', 1, 'Salle serveurs', 'Hyper-V', 'nr', { os: 'Windows Server 2022', ip: '10.10.100.21' }],
  ['SRV-PAIE01', 'SRV-PAIE01', 'Serveur virtuel', 'SYS', 2, 'Salle serveurs', 'Hyper-V', 'nr', { os: 'Windows Server 2022', ip: '10.10.100.22' }],
  ['SRV-DC01', 'SRV-DC01', 'Serveur virtuel', 'SYS', 1, 'Salle serveurs', 'Hyper-V', 'nr', { os: 'Windows Server 2022', ip: '10.10.100.10', desc: 'AD DS, DNS, DHCP (étendues VLAN 20, 30, 50).' }],
  ['SRV-VIDEO01', 'SRV-VIDEO01', 'Serveur virtuel', 'SYS', 1, 'Salle serveurs', 'Hyper-V', 'nr', { os: 'Windows Server 2022', ip: '10.10.60.10' }],
  ['SRV-TOIP01', 'SRV-TOIP01', 'Serveur virtuel', 'SYS', 2, 'Salle serveurs', 'Hyper-V', 'nr', { os: 'Debian 12', ip: '10.10.50.5' }],
  ['SRV-CENTREON01', 'SRV-CENTREON01', 'Serveur virtuel', 'SYS', 3, 'Salle serveurs', 'Hyper-V', 'ql', { os: 'Alma Linux 9', ip: '10.10.100.40' }],
  ['SRV-NETBOX01', 'SRV-NETBOX01', 'Serveur virtuel', 'SYS', 3, 'Salle serveurs', 'Hyper-V', 'ql', { os: 'Debian 12', ip: '10.10.100.41' }],
  ['HV-CLUSTER', 'HV-CLUSTER', 'Cluster Hyper-V', 'SYS', 1, 'Salle serveurs', 'Hyper-V', 'nr', { desc: 'Cluster de basculement à 2 nœuds.' }],
  ['HV-01', 'HV-01', 'Hôte Hyper-V', 'SYS', 1, 'Salle serveurs', 'NetBox', 'nr', { model: 'Serveur 2U, 512 Go', ip: '10.10.100.2' }],
  ['HV-02', 'HV-02', 'Hôte Hyper-V', 'SYS', 1, 'Salle serveurs', 'NetBox', 'nr', { model: 'Serveur 2U, 512 Go', ip: '10.10.100.3' }],
  ['FW-HA', 'FW-HA', 'Cluster de pare-feu', 'NET', 1, 'Salle serveurs', 'NetBox', 'ql', { desc: 'Paire haute disponibilité actif/passif. Route les VLAN, VPN GlobalProtect.' }],
  ['FW-PA-01', 'FW-PA-01', 'Pare-feu', 'NET', 1, 'Salle serveurs', 'NetBox', 'ql', { model: 'Palo Alto PA-3410', fw: 'PAN-OS 11.1.6', ip: '10.10.0.1' }],
  ['FW-PA-02', 'FW-PA-02', 'Pare-feu', 'NET', 1, 'Salle serveurs', 'NetBox', 'ql', { model: 'Palo Alto PA-3410', fw: 'PAN-OS 11.1.6', ip: '10.10.0.2' }],
  ['SW-CORE-01', 'SW-CORE-01', 'Commutateur cœur', 'NET', 1, 'Salle serveurs', 'NetBox', 'ql', { model: 'Châssis cœur 48 × 25G', fw: 'IOS XE 17.12', ip: '10.10.0.10' }],
  ['SW-ACC-ADM1', 'SW-ACC-ADM1', 'Commutateur d\'accès', 'NET', 2, 'Siège · 1er étage', 'NetBox', 'ql', { ip: '10.10.0.21' }],
  ['SW-ACC-ADM2', 'SW-ACC-ADM2', 'Commutateur d\'accès', 'NET', 2, 'Siège · 2e étage', 'NetBox', 'ql', { ip: '10.10.0.22' }],
  ['SW-ACC-TRIB-N', 'SW-ACC-TRIB-N', 'Commutateur d\'accès', 'NET', 1, 'Stade · tribune Nord', 'NetBox', 'ql', { ip: '10.10.0.31' }],
  ['SW-ACC-TRIB-S', 'SW-ACC-TRIB-S', 'Commutateur d\'accès', 'NET', 1, 'Stade · tribune Sud', 'NetBox', 'ql', { ip: '10.10.0.32' }],
  ['SW-ACC-BOUT', 'SW-ACC-BOUT', 'Commutateur d\'accès', 'NET', 2, 'Stade · boutique', 'NetBox', 'ql', { ip: '10.10.0.41' }],
  ['SW-DC-OLD', 'SW-DC-OLD', 'Commutateur d\'accès', 'NET', 3, 'Ancienne salle serveurs', 'Manuel', 'ql', { ip: '10.10.0.90', desc: 'Ancien commutateur de l\'ex-salle serveurs.' }],
  ['WLC-01', 'WLC-01', 'Contrôleur Wi-Fi', 'NET', 1, 'Salle serveurs', 'NetBox', 'ql', { ip: '10.10.0.50', desc: 'Contrôleur des 182 points d\'accès (stade et bureaux). Trunk vers SW-CORE-01 : VLAN 30, 40, 41.' }],
  ['AP-STADE', 'AP-STADE (162 bornes)', 'Groupe de points d\'accès', 'WIFI', 1, 'Stade', 'NetBox', 'ic', {}],
  ['AP-BUR', 'AP-BUR (20 bornes)', 'Groupe de points d\'accès', 'NET', 3, 'Siège', 'NetBox', 'ql', {}],
  ['LNK-INET-HA', 'Accès Internet (2 liens)', 'Cluster de liens', 'NET', 1, 'Salle serveurs', 'Manuel', 'ql', {}],
  ['LNK-INET-1', 'Lien Internet opérateur A (1 Gb/s)', 'Lien opérateur', 'NET', 2, 'Salle serveurs', 'NetBox', 'ql', {}],
  ['LNK-INET-2', 'Lien Internet opérateur B (1 Gb/s)', 'Lien opérateur', 'NET', 2, 'Salle serveurs', 'NetBox', 'ql', {}],
  ['ENTRA', 'Microsoft Entra ID (tenant Aurora)', 'Service cloud', 'IAM', 1, 'Cloud', 'Manuel', 'jp', {}],
  ['M365', 'Exchange Online et Teams', 'Service cloud', 'IAM', 2, 'Cloud', 'Manuel', 'jp', {}],
  ['EXT-WEB', 'Hébergeur du site (SaaS)', 'Service externe', 'APP', 2, 'Externe', 'Manuel', 'rd', {}],
  ['PRN-DG', 'PRN-DG (imprimante bureau DG)', 'Imprimante', 'PDT', 4, 'Siège · 3e étage', 'Manuel', 'km', {}],
];
const DEP = 'Dépend de::Utilisé par', RUN = 'S\'exécute sur::Exécute', CON = 'Connecté à::Connecté à', MEM = 'Membre de cluster';
const RELS = [
  ['SVC-BILLET', 'APP-BILLET', DEP], ['SVC-BILLET', 'SVC-WIFI-STADE', DEP], ['SVC-BILLET', 'FW-HA', DEP],
  ['SVC-WIFI-STADE', 'WLC-01', DEP], ['SVC-WIFI-STADE', 'AP-STADE', DEP], ['SVC-WIFI-STADE', 'FW-HA', DEP],
  ['SVC-WIFI-BUR', 'WLC-01', DEP], ['SVC-WIFI-BUR', 'AP-BUR', DEP],
  ['SVC-LAN', 'SW-ACC-ADM1', DEP], ['SVC-LAN', 'SW-ACC-ADM2', DEP], ['SVC-LAN', 'SRV-DC01', DEP], ['SVC-LAN', 'FW-HA', DEP],
  ['SVC-MAIL', 'M365', DEP], ['SVC-MAIL', 'ENTRA', DEP],
  ['SVC-VPN', 'FW-HA', DEP], ['SVC-VPN', 'ENTRA', DEP], ['SVC-VPN', 'LNK-INET-HA', DEP],
  ['SVC-PAIE', 'APP-PAIE', DEP], ['SVC-BOUT', 'APP-CAISSE', DEP], ['SVC-BOUT', 'SW-ACC-BOUT', DEP], ['SVC-BOUT', 'FW-HA', DEP],
  ['SVC-VIDEO', 'SRV-VIDEO01', DEP], ['SVC-TEL', 'SRV-TOIP01', DEP], ['SVC-TEL', 'SW-ACC-ADM1', DEP], ['SVC-TEL', 'SW-ACC-ADM2', DEP],
  ['SVC-WEB', 'EXT-WEB', DEP],
  ['APP-BILLET', 'SRV-BILLET01', RUN], ['APP-PAIE', 'SRV-PAIE01', RUN], ['APP-CAISSE', 'SRV-BILLET01', RUN],
  ['SRV-BILLET01', 'HV-CLUSTER', RUN], ['SRV-PAIE01', 'HV-CLUSTER', RUN], ['SRV-DC01', 'HV-CLUSTER', RUN], ['SRV-TOIP01', 'HV-CLUSTER', RUN],
  ['SRV-CENTREON01', 'HV-CLUSTER', RUN], ['SRV-NETBOX01', 'HV-CLUSTER', RUN],
  ['SRV-VIDEO01', 'SW-DC-OLD', CON],
  ['HV-CLUSTER', 'HV-01', MEM], ['HV-CLUSTER', 'HV-02', MEM], ['HV-01', 'SW-CORE-01', CON], ['HV-02', 'SW-CORE-01', CON],
  ['FW-HA', 'FW-PA-01', MEM], ['FW-HA', 'FW-PA-02', MEM], ['FW-HA', 'LNK-INET-HA', DEP], ['LNK-INET-HA', 'LNK-INET-1', MEM], ['LNK-INET-HA', 'LNK-INET-2', MEM],
  ['WLC-01', 'SW-CORE-01', CON], ['AP-STADE', 'SW-ACC-TRIB-N', CON], ['AP-STADE', 'SW-ACC-TRIB-S', CON], ['AP-BUR', 'SW-ACC-ADM1', CON], ['AP-BUR', 'SW-ACC-ADM2', CON],
  ['SW-ACC-ADM1', 'SW-CORE-01', CON], ['SW-ACC-ADM2', 'SW-CORE-01', CON], ['SW-ACC-TRIB-N', 'SW-CORE-01', CON], ['SW-ACC-TRIB-S', 'SW-CORE-01', CON], ['SW-ACC-BOUT', 'SW-CORE-01', CON],
  ['PRN-DG', 'SW-ACC-ADM2', CON],
];
X.REL = { DEP, RUN, CON, MEM };
X.REL_TYPES = [DEP, RUN, CON, MEM];
const relLabel = (t, dir) => { const [a, b] = t.split('::'); return dir === 'in' ? (b || a) : a; };
X.relLabel = relLabel;

const KB = [
  ['KB0010001', 'Guide de priorisation des incidents chez Aurora', 'Processus', `<p>La <b>priorité</b> n'est jamais saisie : elle est <b>calculée</b> à partir de l'impact et de l'urgence (matrice 3 × 3).</p><h4>Impact : combien et quoi ?</h4><ul><li><b>1 - Élevé</b> : toute l'organisation, un site entier, ou un service critique (billetterie, Wi-Fi stade et vidéoprotection les jours de match).</li><li><b>2 - Moyen</b> : un service métier, un bâtiment, un étage, un département ou un groupe de personnes.</li><li><b>3 - Faible</b> : une seule personne, ou une alerte préventive sans impact actuel.</li></ul><h4>Urgence : combien de temps peut-on attendre ?</h4><ul><li><b>1 - Élevée</b> : travail impossible sans contournement, ou échéance métier dans moins de 2 h.</li><li><b>2 - Moyenne</b> : travail fortement gêné, contournement pénible, ou échéance dans la journée.</li><li><b>3 - Faible</b> : gêne limitée, contournement simple, peut attendre.</li></ul><p>Le statut <b>VIP</b> déclenche un accompagnement attentionné (rappel, suivi), <b>pas</b> une priorité plus haute.</p><p>Une demande (« je voudrais… ») n'est pas un incident : convertis-la en <b>demande de service</b> (catalogue).</p>`, 'Publié', 'SD'],
  ['KB0010002', 'Choisir le bon groupe d\'affectation', 'Processus', `<ul><li><b>Service Desk</b> : mots de passe, déblocages, questions, demandes simples. Le N1 résout ce qu'il peut résoudre.</li><li><b>Réseau et sécurité</b> : pare-feu, switch cœur, commutateurs d'accès, VLAN, Wi-Fi des bureaux, VPN (infrastructure).</li><li><b>Prestataire Wi-Fi (Ondalis)</b> : bornes du stade, via le groupe Réseau et sécurité qui pilote le prestataire.</li><li><b>Systèmes et virtualisation</b> : serveurs, Hyper-V, disques, sauvegarde, AD/DHCP/DNS.</li><li><b>Identité et messagerie</b> : Entra ID, MFA, Outlook, Teams, mobiles.</li><li><b>Poste de travail</b> : PC, écrans, imprimantes, téléphones.</li><li><b>Applications métier</b> : billetterie, paie, caisses.</li></ul>`, 'Publié', 'SD'],
  ['KB0010042', 'Mot de passe expiré en télétravail : GlobalProtect refuse la connexion', 'Solution', `<p><b>Symptôme</b> : en télétravail, GlobalProtect affiche <code>Authentication failed</code>, et la page de connexion Microsoft indique <code>Your password has expired</code>.</p><p><b>Cause</b> : le mot de passe a expiré ; hors du réseau, Windows ne propose pas de le changer.</p><p><b>Solution</b> : l'utilisateur change son mot de passe en libre-service sur <code>https://aka.ms/sspr</code> (réinitialisation du mot de passe en libre-service, réécriture vers l'AD activée), puis se reconnecte à GlobalProtect avec le nouveau mot de passe. Verrouiller puis déverrouiller la session Windows une fois connecté.</p><p><b>À ne pas faire</b> : réinitialiser le mot de passe soi-même et le dicter par téléphone.</p>`, 'Publié', 'IAM'],
  ['KB0010050', 'Wi-Fi stade : procédure jour de match', 'Procédure', `<p>À partir de J-1 18 h : <b>gel des changements</b> sur tout le périmètre stade. Supervision renforcée de WLC-01 et des bornes AP-STADE. Contact Ondalis 24 × 7 : astreinte, engagement de rétablissement 2 h.</p><p>Si plus de 20 % des bornes sont injoignables ou si les scanners des tourniquets ne se connectent plus : proposer un <b>incident majeur</b> immédiatement.</p>`, 'Publié', 'NET'],
  ['KB0010061', 'Imprimante : file d\'attente bloquée', 'Solution', '<p>Redémarrer le service Spouleur d\'impression, vider <code>C:\\Windows\\System32\\spool\\PRINTERS</code>, relancer.</p>', 'Publié', 'PDT'],
  ['KB0010077', 'Outlook mobile ne synchronise plus', 'Solution', '<p>Vérifier la conformité de l\'appareil et l\'état de la stratégie d\'accès conditionnel dans les journaux de connexion Entra ; supprimer et recréer le compte dans Outlook mobile.</p>', 'Publié', 'IAM'],
];

const CATALOG = [
  { id: 'ecran', name: 'Écran supplémentaire', cat: 'Matériel', grp: 'PDT', appr: 'manager', delay: '3 jours ouvrés', vars: ['Modèle souhaité', 'Justification'], desc: 'Écran 27 pouces avec câble USB-C, livré et installé par le support de proximité.' },
  { id: 'pc', name: 'Ordinateur portable', cat: 'Matériel', grp: 'PDT', appr: 'manager', delay: '10 jours ouvrés', vars: ['Profil (standard / performance)', 'Date d\'arrivée'], desc: 'PC portable préparé par Autopilot, joint à Entra ID.' },
  { id: 'arrivee', name: 'Arrivée d\'un collaborateur', cat: 'Comptes et accès', grp: 'IAM', appr: 'manager', delay: '5 jours ouvrés', vars: ['Nom', 'Service', 'Date d\'arrivée'], desc: 'Compte Entra ID, licence, boîte aux lettres, groupes, badge.' },
  { id: 'vpn', name: 'Accès distant GlobalProtect', cat: 'Comptes et accès', grp: 'NET', appr: 'manager', delay: '2 jours ouvrés', vars: ['Justification'], desc: 'Ajout au groupe GRP-VPN-Users ; nécessite la MFA.' },
  { id: 'partage', name: 'Accès à un dossier partagé', cat: 'Comptes et accès', grp: 'SD', appr: 'owner', delay: '2 jours ouvrés', vars: ['Chemin', 'Lecture ou modification'], desc: 'Validation par le propriétaire du dossier.' },
  { id: 'flux', name: 'Ouverture de flux sur le pare-feu', cat: 'Réseau', grp: 'NET', appr: 'none', delay: '2 jours ouvrés', vars: ['Source', 'Destination', 'Port / application'], desc: 'Réalisée par le changement standard « Ouverture de flux pare-feu ».' },
];
const TEMPLATES = [
  { id: 'tpl-flux', name: 'Ouverture de flux pare-feu (règle de sécurité unitaire)', ci: 'FW-HA', grp: 'NET', risk: 'Faible', plan: 'Créer la règle dans Policies > Security (zones, adresses, App-ID, service application-default, profil de sécurité), Commit, vérifier les journaux de trafic.', back: 'Désactiver puis supprimer la règle, Commit.', test: 'Test de connexion depuis la source, vérification dans Monitor > Traffic.', dur: 30 },
  { id: 'tpl-ap', name: 'Redémarrage d\'un point d\'accès Wi-Fi', ci: 'AP-BUR', grp: 'NET', risk: 'Faible', plan: 'Redémarrer la borne depuis WLC-01.', back: 'Sans objet (redémarrage).', test: 'La borne réapparaît associée sur WLC-01, clients reconnectés.', dur: 15 },
  { id: 'tpl-vlan', name: 'Affectation d\'un VLAN à un port d\'accès', ci: 'SW-ACC-ADM1', grp: 'NET', risk: 'Faible', plan: 'switchport access vlan <id> sur l\'interface, description, sauvegarde de la configuration.', back: 'Remettre l\'ancien VLAN.', test: 'Le poste obtient une adresse dans le bon réseau.', dur: 15 },
  { id: 'tpl-cert', name: 'Renouvellement de certificat de portail GlobalProtect', ci: 'FW-HA', grp: 'NET', risk: 'Faible', plan: 'Importer le certificat, mettre à jour le profil SSL/TLS, Commit.', back: 'Réappliquer l\'ancien certificat (encore valide).', test: 'Connexion GlobalProtect depuis un poste de test.', dur: 30 },
];
X.CATALOG = CATALOG; X.TEMPLATES = TEMPLATES;

// ===================================================================== fabrique d'enregistrements
const pad7 = n => String(n).padStart(7, '0');
function mkInc(L, f) {
  const n = f.num || 'INC' + pad7(L.seq.inc++);
  const i = Object.assign({ id: n, num: n, opened: L.now, by: 'ql', caller: 'ql', channel: 'Téléphone', cat: '', sub: '', svc: '', ci: '', impact: 3, urgency: 3, group: '', assignee: '', state: 'Nouveau', hold: '', short: '', desc: '',
    notes: [], resCode: '', resNotes: '', resolvedAt: null, resolvedBy: '', closedAt: null, respondedAt: null, parent: '', problem: '', causedBy: '', kb: [], major: '', majorAt: null, bridge: null, comms: [], pir: null, reopen: 0, ritm: '', hist: [], vip: 0, csat: null, fcr: false, evt: [] }, f);
  i.priority = X.prio(i.impact, i.urgency);
  if (!f.hist) i.hist = [{ t: i.opened, f: 'state', v: i.state, by: i.by }];
  L.incs.push(i); return i;
}
function mkChg(L, f) {
  const n = f.num || 'CHG' + pad7(L.seq.chg++);
  const c = Object.assign({ id: n, num: n, opened: L.now, by: 'ql', type: 'normal', tpl: '', state: 'Nouveau', short: '', desc: '', just: '', ci: '', group: 'NET', assignee: 'ql', plan: '', back: '', test: '', start: null, end: null,
    risk: null, riskA: null, approvals: [], impacted: [], notes: [], closeCode: '', closeNotes: '', problem: '', incs: [], hist: [], cabAt: null, implAt: null, backedOut: false }, f);
  L.chgs.push(c); return c;
}
function mkPrb(L, f) {
  const n = f.num || 'PRB' + pad7(L.seq.prb++);
  const p = Object.assign({ id: n, num: n, opened: L.now, by: 'ql', state: 'Nouveau', short: '', desc: '', ci: '', svc: '', group: 'NET', assignee: 'ql', impact: 2, urgency: 2, cause: '', causeNotes: '', whys: ['', '', '', '', ''], workaround: '', ke: false, kb: '', fix: '', notes: [], hist: [] }, f);
  p.priority = X.prio(p.impact, p.urgency);
  L.prbs.push(p); return p;
}
function mkKb(L, f) {
  const n = f.num || 'KB' + pad7(L.seq.kb++);
  const k = Object.assign({ id: n, num: n, title: '', type: 'Solution', body: '', state: 'Brouillon', group: 'SD', views: 0, by: 'ql', at: L.now, src: '' }, f);
  L.kbs.push(k); return k;
}

// ===================================================================== historique de novembre (indicateurs)
const SVC_POOL = [['SVC-LAN', 'Réseau', 'Connectivité', 'NET'], ['SVC-MAIL', 'Messagerie', 'Outlook', 'IAM'], ['SVC-MAIL', 'Identité et accès', 'Mot de passe', 'SD'], ['SVC-WIFI-BUR', 'Réseau', 'Wi-Fi', 'NET'], ['SVC-BILLET', 'Logiciel', 'Application métier', 'APP'], ['SVC-PAIE', 'Logiciel', 'Application métier', 'APP'], ['SVC-TEL', 'Matériel', 'Téléphone', 'PDT'], ['SVC-VPN', 'Réseau', 'Pare-feu / VPN', 'NET'], ['SVC-BOUT', 'Matériel', 'Terminal de paiement', 'APP'], ['', 'Matériel', 'Poste de travail', 'PDT'], ['', 'Matériel', 'Imprimante', 'PDT'], ['SVC-MAIL', 'Identité et accès', 'MFA', 'IAM'], ['', 'Identité et accès', 'Mot de passe', 'SD'], ['SVC-MAIL', 'Messagerie', 'Outlook', 'SD'], ['', 'Demande d\'information', 'Question', 'SD']];
const SHORTS = { 'Question': 'Comment partager un calendrier ?', 'Connectivité': 'Plus de réseau sur la prise du bureau', 'Outlook': 'Outlook ne s\'ouvre plus', 'Mot de passe': 'Compte verrouillé', 'Wi-Fi': 'Wi-Fi lent en salle de réunion', 'Application métier': 'Erreur à l\'ouverture de l\'application', 'Téléphone': 'Téléphone IP sans tonalité', 'Pare-feu / VPN': 'VPN qui se coupe', 'Terminal de paiement': 'TPE de la boutique hors ligne', 'Poste de travail': 'PC très lent au démarrage', 'Imprimante': 'Impression bloquée', 'MFA': 'Nouveau téléphone : plus de MFA', 'DHCP / DNS': 'Pas d\'adresse IP (169.254…) au bâtiment Administration' };
const CALLERS = ['pl', 'ef', 'jg', 'ab', 'sl', 'ar', 'cp', 'lr', 'ng', 'vb', 'rd', 'tv', 'ic', 'cd'];
function history(L) {
  const r = rng(20261130); const pick = a => a[Math.floor(r() * a.length)];
  const days = []; for (let d = 2; d <= 30; d++) { const w = dow(atN(d, 0)); if (w !== 0 && w !== 6) days.push(d); }
  let num = 11201;
  const add = (o) => {
    const P = X.prio(o.impact, o.urgency), def = X.SLA_DEFS[P];
    const opened = o.opened; const resp = o.resp != null ? o.resp : addSpan(opened, Math.round(def.resp * (o.respK != null ? o.respK : 0.15 + r() * 0.7)), def.cal);
    const res = o.res != null ? o.res : addSpan(opened, Math.round(def.res * o.k), def.cal);
    const hist = [{ t: opened, f: 'state', v: 'Nouveau', by: 'lm' }, { t: resp, f: 'state', v: 'En cours', by: 'lm' }];
    if (o.hold) { hist.push({ t: o.hold[0], f: 'state', v: 'En attente', by: 'lm' }); hist.push({ t: o.hold[1], f: 'state', v: 'En cours', by: 'lm' }); }
    hist.push({ t: res, f: 'state', v: o.state || 'Résolu', by: 'lm' });
    const fin = o.state === 'Annulé';
    if (!fin && res + 3 * D < 0) hist.push({ t: res + 3 * D, f: 'state', v: 'Clos', by: 'system' });
    const i = mkInc(L, Object.assign({ num: 'INC' + pad7(num++), opened, caller: o.caller || pick(CALLERS), channel: o.channel || pick(['Téléphone', 'Téléphone', 'Portail libre-service', 'E-mail']), cat: o.cat, sub: o.sub, svc: o.svc, ci: o.ci || o.svc || '', impact: o.impact, urgency: o.urgency,
      group: o.group, assignee: (GROUPS.find(g => g[0] === o.group) || [0, 0, ['lm']])[2][0], state: fin ? 'Annulé' : (res + 3 * D < 0 ? 'Clos' : 'Résolu'), short: o.short || SHORTS[o.sub] || 'Incident', desc: '',
      respondedAt: resp, resolvedAt: res, resolvedBy: 'lm', closedAt: !fin && res + 3 * D < 0 ? res + 3 * D : null, resCode: o.code || (fin ? '' : pick(['Résolu à distance (définitivement)', 'Résolu (définitivement)', 'Résolu à distance (définitivement)', 'Résolu à distance (contournement)'])),
      resNotes: 'Voir notes de travail.', hist, csat: o.csat != null ? o.csat : null, fcr: !!o.fcr, problem: o.problem || '', hold: '' }, o.extra || {}));
    return i;
  };
  // fond : ~120 incidents ordinaires
  for (let n = 0; n < 118; n++) {
    const [svc, cat, sub, grp] = pick(SVC_POOL); const d = pick(days); const opened = atN(d, 8 + Math.floor(r() * 9), Math.floor(r() * 60));
    const roll = r(); const impact = roll < 0.06 ? 2 : roll < 0.18 ? 2 : 3; const urgency = r() < 0.25 ? 1 : r() < 0.7 ? 2 : 3;
    const fcr = grp === 'SD' && r() < 0.8;
    const k = fcr ? 0.02 + r() * 0.05 : r() < 0.9 ? 0.1 + r() * 0.75 : 1.05 + r() * 0.6;
    const csat = r() < 0.35 ? (k > 1 ? 1 + Math.floor(r() * 2) : 3 + Math.floor(r() * 3)) : null;
    add({ opened, svc, ci: svc, cat, sub, group: grp, impact, urgency, k, fcr, csat });
  }
  // P2 du mois
  for (const [d, h, svc, sub, grp, k] of [[3, 9, 'SVC-BILLET', 'Application métier', 'APP', 0.4], [6, 14, 'SVC-BOUT', 'Terminal de paiement', 'APP', 0.7], [10, 8, 'SVC-PAIE', 'Application métier', 'APP', 0.5], [13, 19, 'SVC-WIFI-BUR', 'Wi-Fi', 'NET', 0.9], [17, 10, 'SVC-VPN', 'Pare-feu / VPN', 'NET', 0.8], [24, 11, 'SVC-TEL', 'Téléphone', 'NET', 0.6], [26, 15, 'SVC-BILLET', 'Application métier', 'APP', 1.3]])
    add({ opened: atN(d, h, 12), svc, ci: svc, cat: sub === 'Wi-Fi' || sub === 'Pare-feu / VPN' ? 'Réseau' : sub === 'Téléphone' ? 'Matériel' : 'Logiciel', sub, group: grp, impact: 2, urgency: 1, k, csat: k > 1 ? 1 : 4 });
  // l'incident majeur de novembre
  const maj = add({ opened: atN(18, 9, 5), svc: 'SVC-MAIL', ci: 'M365', cat: 'Messagerie', sub: 'Outlook', group: 'IAM', impact: 1, urgency: 1, k: 0.85, short: 'Messagerie indisponible pour tous (incident Microsoft 365)', csat: 3, code: 'Résolu (définitivement)' });
  maj.major = 'accepted'; maj.majorAt = atN(18, 9, 12); maj.pir = { done: true, cause: 'Incident côté fournisseur (Microsoft 365), communication tardive vers la direction.', actions: ['Abonner le Service Desk aux alertes de l\'état du service Microsoft 365'], at: atN(20, 10) };
  // le problème DHCP : 7 incidents récurrents au bâtiment Administration
  for (const [d, h] of [[4, 8], [9, 8], [12, 9], [16, 8], [19, 8], [23, 8], [27, 9]])
    add({ opened: atN(d, h, 20), svc: 'SVC-LAN', ci: 'SW-ACC-ADM2', cat: 'Réseau', sub: 'DHCP / DNS', group: 'NET', impact: 2, urgency: 2, k: d % 2 ? 1.25 : 0.7, csat: 2, extra: { short: SHORTS['DHCP / DNS'], dhcp: true, resNotes: 'Libération de baux / redémarrage du poste. Revient régulièrement.' }, code: 'Résolu à distance (contournement)' });
  // l'incident en attente du fournisseur (valeur aberrante)
  add({ opened: atN(2, 10), svc: 'SVC-TEL', ci: 'SRV-TOIP01', cat: 'Matériel', sub: 'Téléphone', group: 'NET', impact: 3, urgency: 3, k: 0, res: atN(27, 16), hold: [atN(3, 9), atN(27, 10)], csat: 2, short: 'Messagerie vocale : pas de notification par e-mail (attente éditeur)' });
  // bruit : doublons et annulations
  for (let n = 0; n < 14; n++) { const d = pick(days); const o = atN(d, 9 + Math.floor(r() * 8), 5); const dup = n % 2 === 0; add({ opened: o, svc: 'SVC-MAIL', ci: 'M365', cat: 'Messagerie', sub: 'Outlook', group: 'SD', impact: 3, urgency: 3, k: 0, res: o + 4, resp: o + 2, state: dup ? 'Résolu' : 'Annulé', code: dup ? 'Doublon' : '', short: dup ? 'Même problème que mon collègue (doublon)' : 'Ticket ouvert par erreur', fcr: false }); }
  // incidents encore ouverts au 30 novembre (backlog)
  for (let n = 0; n < 9; n++) { const [svc, cat, sub, grp] = pick(SVC_POOL); const d = 18 + Math.floor(r() * 12); const o = atN(Math.min(30, d), 10, 0);
    const i = mkInc(L, { num: 'INC' + pad7(num++), opened: o, caller: pick(CALLERS), cat, sub, svc, ci: svc, impact: 3, urgency: 2, group: grp, assignee: (GROUPS.find(g => g[0] === grp))[2][0], state: n % 3 ? 'En cours' : 'En attente', hold: n % 3 ? '' : 'Attente fournisseur', short: SHORTS[sub] || 'Incident', respondedAt: o + 40,
      hist: [{ t: o, f: 'state', v: 'Nouveau', by: 'lm' }, { t: o + 40, f: 'state', v: n % 3 ? 'En cours' : 'En attente', by: 'lm' }] });
    i.backlog = true; }
}

// ===================================================================== laboratoire
X.createLab = function (spec = {}) {
  const L = { v: 1, id: spec.id || 'lab', me: 'ql', now: at(7, 8, 30), seq: { inc: 12001, ritm: 4101, chg: 30401, prb: 2101, kb: 10101, evt: 880101, req: 3101 },
    people: PEOPLE.map(([id, name, dept, title, vip]) => ({ id, name, dept, title, vip: !!vip })),
    groups: GROUPS.map(([id, name, members, mgr, desc]) => ({ id, name, members: members.slice(), mgr, desc })),
    cis: CIS.map(([id, name, cls, group, crit, loc, src, owner, ex]) => Object.assign({ id, name, cls, group, crit, loc, src, owner, status: 'Opérationnel', env: 'Production', svc: cls === 'Service métier' }, ex)),
    rels: RELS.map(([from, to, type], k) => ({ id: 'rel' + k, from, to, type })),
    incs: [], chgs: [], prbs: [], kbs: [], ritms: [], reqs: [], events: [], comms: [],
    svcStatus: {}, faults: {}, blackouts: [], sched: [], scripts: [], sx: {}, flags: {}, log: [],
    nb: { synced: null, diffs: [] }, report: null, ui: {} };
  for (const [num, title, type, body, state, group] of KB) mkKb(L, { num, title, type, body, state, group, at: atN(1, 9), by: 'lm' });
  history(L);
  // changements de fond (calendrier vivant)
  mkChg(L, { num: 'CHG0030398', type: 'standard', tpl: 'tpl-cert', state: 'Clos', short: 'Renouvellement du certificat du portail GlobalProtect', ci: 'FW-HA', start: atN(25, 22), end: atN(25, 22, 30), closeCode: 'Réussi', opened: atN(20, 10), risk: 'Faible' });
  mkChg(L, { num: 'CHG0030399', type: 'normal', state: 'Clos', short: 'Ajout de 8 bornes Wi-Fi en tribune Sud', ci: 'AP-STADE', start: atN(26, 9), end: atN(26, 17), closeCode: 'Réussi', opened: atN(16, 10), risk: 'Modéré', group: 'WIFI', assignee: 'yr' });
  L.blackouts.push({ id: 'bo1', name: 'Match Aurora – Lyon : gel des changements', start: at(11, 18), end: at(13, 2), scope: 'Tout le SI' });
  L.blackouts.push({ id: 'bo2', name: 'Match de coupe : gel des changements', start: at(15, 18), end: at(17, 2), scope: 'Tout le SI' });
  L.blackouts.push({ id: 'bo3', name: 'Clôture de la paie de décembre', start: at(22, 8), end: at(23, 18), scope: 'SVC-PAIE' });
  L.mwin = { name: 'Fenêtre de maintenance standard', days: [2, 3, 4], from: 22, to: 2 };
  // quelques incidents ouverts de fond (la file a de la vie)
  const bg = [
    ['INC0011990', 'jg', 'Badgeuse RH : export mensuel en erreur', 'Logiciel', 'Application métier', 'SVC-PAIE', 3, 3, 'APP', 'sf', 'En cours', at(3, 10)],
    ['INC0011991', 'tv', 'Écran de la salle vidéo du centre d\'entraînement HS', 'Matériel', 'Poste de travail', '', 3, 3, 'PDT', 'km', 'En attente', at(4, 11)],
    ['INC0011992', 'cp', 'Accès invité Wi-Fi refusé pour un partenaire', 'Réseau', 'Wi-Fi', 'SVC-WIFI-BUR', 3, 2, 'NET', 'sb', 'En cours', at(4, 15)],
  ];
  for (const [num, caller, short, cat, sub, svc, im, ur, grp, asg, st, o] of bg) mkInc(L, { num, caller, short, cat, sub, svc, ci: svc, impact: im, urgency: ur, group: grp, assignee: asg, state: st, hold: st === 'En attente' ? 'Attente fournisseur' : '', opened: o, respondedAt: o + 30, hist: [{ t: o, f: 'state', v: 'Nouveau', by: 'lm' }, { t: o + 30, f: 'state', v: st, by: asg }], by: 'lm' });
  L.report = { period: '2026-11', exclude: false, widgets: [], stat: 'mean', message: '', state: 'Brouillon', to: [], at: null };
  if (spec.setup) spec.setup(L, X);
  return L;
};
X.mk = { inc: mkInc, chg: mkChg, prb: mkPrb, kb: mkKb };
X.snapshot = L => JSON.stringify(Object.assign({}, L, { ui: { route: L.ui && L.ui.route } }));
X.restore = (spec, json) => { const L = JSON.parse(json); L.ui = L.ui || {}; return L; };

// ===================================================================== requêtes
const Q = X.q = {
  inc: (L, id) => L.incs.find(i => i.id === id || i.num === id),
  chg: (L, id) => L.chgs.find(c => c.id === id || c.num === id),
  prb: (L, id) => L.prbs.find(p => p.id === id || p.num === id),
  kb: (L, id) => L.kbs.find(k => k.id === id || k.num === id),
  ritm: (L, id) => L.ritms.find(r => r.id === id || r.num === id),
  ci: (L, id) => L.cis.find(c => c.id === id),
  person: (L, id) => L.people.find(p => p.id === id),
  group: (L, id) => L.groups.find(g => g.id === id),
  name: (L, id) => { const p = Q.person(L, id); return p ? p.name : (id || ''); },
  gname: (L, id) => { const g = Q.group(L, id); return g ? g.name : (id || ''); },
  ciname: (L, id) => { const c = Q.ci(L, id); return c ? c.name : (id || ''); },
  open: i => !['Résolu', 'Clos', 'Annulé'].includes(i.state),
  children: (L, id) => L.incs.filter(i => i.parent === id),
  rels: (L, id) => L.rels.filter(r => r.from === id || r.to === id),
  live: (L, id) => { const c = Q.ci(L, id); return !!c && c.status !== 'Retiré'; },
};

// ===================================================================== SLA
function pausedSpans(i) {
  const out = []; let s = null;
  for (const h of i.hist) { if (h.f !== 'state') continue; if (h.v === 'En attente' && s == null) s = h.t; else if (h.v !== 'En attente' && s != null) { out.push([s, h.t]); s = null; } }
  if (s != null) out.push([s, null]); return out;
}
X.sla = function (L, i) {
  const def = X.SLA_DEFS[i.priority] || X.SLA_DEFS[5]; const cal = def.cal; const now = L.now;
  const r = { prio: i.priority, cal };
  { const end = i.respondedAt != null ? i.respondedAt : now; const el = span(i.opened, end, cal);
    const breached = el > def.resp; const st = i.state === 'Annulé' ? 'Annulé' : i.respondedAt != null ? (breached ? 'Violé' : 'Atteint') : (breached ? 'Violé' : 'En cours');
    r.resp = { name: `P${i.priority} - Prise en charge (${dur(def.resp)})`, target: def.resp, elapsed: el, left: def.resp - el, pct: Math.round(el / def.resp * 100), state: st, due: addSpan(i.opened, def.resp, cal) }; }
  { const end = i.resolvedAt != null ? i.resolvedAt : now; let el = span(i.opened, end, cal); let pausedNow = false;
    for (const [a, b] of pausedSpans(i)) { const bb = b == null ? end : Math.min(b, end); if (b == null && i.resolvedAt == null) pausedNow = true; el -= span(a, bb, cal); }
    el = Math.max(0, el); const breached = el > def.res;
    const st = i.state === 'Annulé' ? 'Annulé' : i.resolvedAt != null ? (breached ? 'Violé' : 'Atteint') : breached ? 'Violé' : pausedNow ? 'Suspendu' : 'En cours';
    r.res = { name: `P${i.priority} - Résolution (${dur(def.res)})`, target: def.res, elapsed: el, left: def.res - el, pct: Math.round(el / def.res * 100), state: st, due: pausedNow ? null : addSpan(end, Math.max(0, def.res - el), cal) }; }
  return r;
};

// ===================================================================== CMDB : impact
X.down = function (L, failed) {
  const Dn = new Set(failed); const live = new Set(L.cis.filter(c => c.status !== 'Retiré').map(c => c.id));
  const rels = L.rels.filter(r => live.has(r.from) && live.has(r.to));
  let changed = true;
  while (changed) { changed = false;
    for (const c of L.cis) { if (Dn.has(c.id) || !live.has(c.id)) continue;
      const deps = rels.filter(r => r.from === c.id); const mem = deps.filter(r => r.type === MEM), oth = deps.filter(r => r.type !== MEM);
      if (oth.some(r => Dn.has(r.to)) || (mem.length && mem.every(r => Dn.has(r.to)))) { Dn.add(c.id); changed = true; } } }
  return Dn;
};
X.impact = (L, id) => { const d = X.down(L, [].concat(id)); [].concat(id).forEach(x => d.delete(x)); return [...d]; };
X.impactedServices = (L, id) => X.impact(L, id).filter(x => { const c = Q.ci(L, x); return c && c.svc; }).sort();
X.upstream = function (L, id) { const seen = new Set(); const st = [id]; while (st.length) { const x = st.pop(); for (const r of L.rels) if (r.from === x && !seen.has(r.to) && Q.live(L, r.to)) { seen.add(r.to); st.push(r.to); } } return [...seen]; };

// ===================================================================== changements : conflits
X.conflicts = function (L, c) {
  const out = []; if (c.start == null || c.end == null) return out;
  if (c.end <= c.start) out.push({ kind: 'window', t: 'La fin prévue précède le début prévu.' });
  for (const b of L.blackouts) if (c.start < b.end && c.end > b.start && (b.scope === 'Tout le SI' || b.scope === c.ci || (c.impacted || []).includes(b.scope) || X.impactedServices(L, c.ci).includes(b.scope))) out.push({ kind: 'blackout', ref: b.id, t: `Période de gel : ${b.name} (${fmtS(b.start)} → ${fmtS(b.end)})` });
  const mine = new Set([c.ci].concat(X.upstream(L, c.ci), X.impact(L, c.ci))); const svcA = new Set(X.impactedServices(L, c.ci).concat((Q.ci(L, c.ci) || {}).svc ? [c.ci] : []));
  for (const o of L.chgs) { if (o.id === c.id || ['Clos', 'Annulé', 'Nouveau'].includes(o.state) || o.start == null) continue;
    if (c.start < o.end && c.end > o.start) { const same = o.ci === c.ci; const rel = mine.has(o.ci); const shared = X.impactedServices(L, o.ci).filter(x => svcA.has(x));
      if (same || rel || shared.length) out.push({ kind: 'chg', ref: o.id, t: `${o.num} « ${o.short} » sur ${Q.ciname(L, o.ci)} (${fmtS(o.start)} → ${fmtH(o.end)})${same ? ' : même élément de configuration' : rel ? ' : élément lié dans la CMDB' : ' : services impactés en commun (' + shared.map(x => Q.ciname(L, x)).join(', ') + ')'}` }); } }
  if (L.mwin && c.type !== 'urgent') { const h = dt(c.start).getUTCHours(); const w = dow(c.start); const okDay = L.mwin.days.includes(w); const okH = h >= L.mwin.from || h < L.mwin.to; if (!(okDay && okH)) out.push({ kind: 'mwin', soft: true, t: `Hors fenêtre de maintenance standard (mar., mer., jeu. 22 h-2 h)` }); }
  return out;
};
X.hardConflicts = (L, c) => X.conflicts(L, c).filter(x => !x.soft);

// ===================================================================== indicateurs
X.metrics = function (L, o = {}) {
  const from = o.from != null ? o.from : atN(1, 0), to = o.to != null ? o.to : 0;
  let set = L.incs.filter(i => i.opened >= from && i.opened < to);
  const noise = i => i.state === 'Annulé' || i.resCode === 'Doublon';
  const all = set.length; const nNoise = set.filter(noise).length;
  if (o.exclude) set = set.filter(i => !noise(i));
  const res = set.filter(i => i.resolvedAt != null && i.resolvedAt <= to && i.state !== 'Annulé');
  const by = {}; for (let p = 1; p <= 5; p++) {
    const s = res.filter(i => i.priority === p); const d = s.map(i => i.resolvedAt - i.opened);
    const ok = s.filter(i => X.sla(Object.assign({}, L, { now: to }), i).res.state === 'Atteint').length;
    by[p] = { n: set.filter(i => i.priority === p).length, resolved: s.length, slaPct: s.length ? Math.round(ok / s.length * 100) : null, mean: mean(d), median: median(d) };
  }
  const slaAll = res.length ? Math.round(res.filter(i => X.sla(Object.assign({}, L, { now: to }), i).res.state === 'Atteint').length / res.length * 100) : null;
  const durs = res.map(i => i.resolvedAt - i.opened);
  const backlog = L.incs.filter(i => i.opened < to && !(i.resolvedAt != null && i.resolvedAt <= to) && i.state !== 'Annulé').length;
  const svcCount = {}; set.forEach(i => { if (i.svc && !noise(i)) svcCount[i.svc] = (svcCount[i.svc] || 0) + 1; });
  const top = Object.entries(svcCount).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const cs = set.filter(i => i.csat != null).map(i => i.csat);
  const sd = set.filter(i => i.group === 'SD' && !noise(i)); const fcr = sd.length ? Math.round(sd.filter(i => i.fcr).length / Math.max(1, set.filter(i => !noise(i)).length) * 100) : 0;
  const techs = {}; res.forEach(i => { if (i.resolvedBy) techs[i.resolvedBy] = (techs[i.resolvedBy] || 0) + 1; });
  const majors = set.filter(i => i.major === 'accepted');
  const dhcp = set.filter(i => i.dhcp).length;
  return { all, nNoise, count: set.length, resolved: res.length, by, slaAll, mean: mean(durs), median: median(durs), backlog, top, csat: cs.length ? Math.round(mean(cs) * 10) / 10 : null, csatN: cs.length, fcr, techs, majors: majors.map(i => i.num), dhcp };
};
X.WIDGETS = [
  { id: 'count', t: 'Nombre de tickets créés', good: false, why: 'Un volume seul ne dit ni si le service est bon, ni ce qu\'il faut décider : plus de tickets peut vouloir dire plus d\'utilisateurs, ou un problème non traité.' },
  { id: 'sla', t: 'Respect des SLA de résolution par priorité', good: true, req: true, why: 'Le cœur de l\'engagement : par priorité, sinon un bon P4 masque un mauvais P2.' },
  { id: 'ttr', t: 'Délai de résolution par priorité', good: true, req: true, why: 'Avec la médiane, une valeur aberrante (un ticket en attente éditeur 25 jours) ne déforme pas le chiffre.' },
  { id: 'backlog', t: 'Backlog : incidents ouverts en fin de mois', good: true, req: true, why: 'Dit si l\'équipe absorbe la charge ou prend du retard.' },
  { id: 'top', t: 'Top 5 des services en incident', good: true, req: true, why: 'Montre où agir : un service qui revient souvent cache souvent un problème.' },
  { id: 'major', t: 'Incidents majeurs et revues post-incident', good: true, why: 'La direction veut savoir ce qui s\'est arrêté, pourquoi, et ce qui a été fait.' },
  { id: 'csat', t: 'Satisfaction des utilisateurs (enquêtes)', good: true, req: true, why: 'Le contrepoids des SLA : sans elle, on risque l\'effet pastèque (vert dehors, rouge dedans).' },
  { id: 'fcr', t: 'Taux de résolution au premier contact', good: true, why: 'Bon indicateur d\'efficacité du Service Desk.' },
  { id: 'rank', t: 'Classement des techniciens par tickets clos', good: false, why: 'Pousse à fermer vite plutôt que bien, à refuser les tickets difficiles, et détruit la collaboration. À garder pour le management individuel, jamais pour la direction.' },
  { id: 'mails', t: 'Nombre d\'e-mails reçus par le support', good: false, why: 'Mesure d\'activité, pas de résultat.' },
];

// ===================================================================== journal et notifications
function log(L, op, msg, ref) { L.log.push({ t: L.now, op, msg, ref: ref || '' }); if (L.log.length > 400) L.log.shift(); }
function hist(L, rec, f, v, by = L.me) { rec.hist.push({ t: L.now, f, v, by }); }
X.log = log;
const err = m => { const e = new Error(m); e.itsm = true; throw e; };
X.err = err;

// ===================================================================== scripts de mission (événements datés)
const SCRIPTS = X.SCRIPTS = {};
function runSched(L, until) {
  L.sched.sort((a, b) => a.at - b.at);
  let guard = 0;
  while (L.sched.length && L.sched[0].at <= until && guard++ < 200) { const s = L.sched.shift(); const keep = L.now; L.now = Math.max(L.now, s.at); try { (X.EV[s.kind] || (() => {}))(L, s); } catch (e) { /* événement ignoré */ } L.now = Math.max(keep, L.now); }
}
X.EV = {
  inc: (L, s) => { const i = mkInc(L, Object.assign({ opened: s.at, by: s.f.caller || 'lm' }, s.f)); log(L, 'inc', `Nouvel incident ${i.num} : ${i.short}`, i.id); },
  evt: (L, s) => { X.raise(L, Object.assign({ t: s.at }, s.e)); },
  reply: (L, s) => { const i = Q.inc(L, s.inc); if (!i) return; i.notes.push({ t: L.now, by: i.caller, kind: 'comment', text: s.text }); if (i.state === 'En attente' && i.hold === 'Attente de l\'appelant') { i.state = 'En cours'; i.hold = ''; hist(L, i, 'state', 'En cours', i.caller); } log(L, 'reply', `${Q.name(L, i.caller)} a répondu sur ${i.num}`, i.id); },
  script: (L, s) => { const f = SCRIPTS[s.name]; if (f) f(L, s); },
};
X.raise = function (L, e) {
  const ev = Object.assign({ id: 'EVT' + (L.seq.evt++), t: L.now, host: '', service: '', state: 'CRITICAL', output: '', ci: '', inc: '', ack: false, auto: false }, e);
  L.events.unshift(ev);
  if (L.flags.autoTicket && ev.state !== 'OK') { const i = mkInc(L, { caller: 'centreon', by: 'centreon', channel: 'Supervision (Centreon)', short: `${ev.host}${ev.service ? ' - ' + ev.service : ''} : ${ev.state}`, desc: ev.output, ci: ev.ci, svc: '', cat: 'Réseau', sub: 'Connectivité', impact: 3, urgency: 2, group: 'NET', opened: ev.t, evt: [ev.id] }); ev.inc = i.id; ev.auto = true; }
  return ev;
};
function tick(L) { for (const n of L.scripts) { const f = SCRIPTS[n]; if (f) try { f(L, { tick: true }); } catch (e) { /* */ } } }
X.tick = tick;

// ===================================================================== actions
const A = X.ACT = {};
X.act = function (L, op, a = {}) {
  const f = A[op]; if (!f) err('Opération inconnue : ' + op);
  const r = f(L, a || {});
  if (L.flags.actCost && op !== 'clock.advance' && op !== 'flag' && op !== 'nb.sync') { const to = L.now + L.flags.actCost; runSched(L, to); L.now = to; }
  tick(L); return r;
};
const need = (v, m) => { if (v == null || v === '' || (Array.isArray(v) && !v.length)) err(m); return v; };
const getInc = (L, id) => Q.inc(L, id) || err('Incident introuvable : ' + id);
const getChg = (L, id) => Q.chg(L, id) || err('Changement introuvable : ' + id);
const getPrb = (L, id) => Q.prb(L, id) || err('Problème introuvable : ' + id);

A['clock.advance'] = (L, { min = 15 }) => { const to = L.now + Math.max(1, Math.min(7 * D, +min || 15)); runSched(L, to); L.now = to; log(L, 'clock', `Horloge avancée à ${fmtS(to)}`); return to; };
A.flag = (L, { k, v = true }) => { L.flags[k] = v; return v; };

// ---------- incidents
const INC_FIELDS = ['caller', 'channel', 'cat', 'sub', 'svc', 'ci', 'impact', 'urgency', 'group', 'assignee', 'state', 'hold', 'short', 'desc', 'resCode', 'resNotes', 'parent', 'problem', 'causedBy'];
A['inc.create'] = (L, f) => {
  need(f.caller, 'Le champ obligatoire « Appelant » n\'est pas renseigné.'); need(f.short, 'Le champ obligatoire « Description courte » n\'est pas renseigné.');
  const i = mkInc(L, Object.assign({ by: L.me, opened: L.now }, pick(f, INC_FIELDS), { impact: +f.impact || 3, urgency: +f.urgency || 3, state: 'Nouveau' }));
  if (f.group || f.assignee) A['inc.update'](L, { id: i.id, patch: pick(f, ['group', 'assignee', 'state', 'hold']) });
  log(L, 'inc.create', `${i.num} créé`, i.id); return i;
};
function pick(o, keys) { const r = {}; for (const k of keys) if (o[k] !== undefined) r[k] = o[k]; return r; }
A['inc.update'] = (L, { id, patch = {} }) => {
  const i = getInc(L, id); const p = pick(patch, INC_FIELDS);
  if (i.state === 'Clos' || i.state === 'Annulé') err(`${i.num} est ${i.state.toLowerCase()} : il ne peut plus être modifié.`);
  const next = Object.assign({}, i, p); next.impact = +next.impact || 3; next.urgency = +next.urgency || 3;
  if (p.group !== undefined && p.group !== i.group && p.assignee === undefined) next.assignee = '';
  if (next.assignee) { const g = Q.group(L, next.group); if (!g) err('Choisis d\'abord un groupe d\'affectation.'); if (!g.members.includes(next.assignee)) err(`${Q.name(L, next.assignee)} n'est pas membre du groupe ${g.name}.`); }
  if (next.state !== 'Nouveau' && next.state !== 'Annulé' && !next.group) err('Le champ « Groupe d\'affectation » est obligatoire au-delà de l\'état Nouveau.');
  if (['En cours', 'En attente', 'Résolu'].includes(next.state) && !next.assignee) err('Le champ « Affecté à » est obligatoire pour l\'état ' + next.state + '.');
  if (next.state === 'En attente' && !next.hold) err('Le champ « Raison de la mise en attente » est obligatoire pour l\'état En attente.');
  if (next.state !== 'En attente') next.hold = '';
  if (next.state === 'Résolu' && i.state !== 'Résolu') { need(next.resCode, 'Le champ « Code de résolution » est obligatoire pour résoudre.'); need(String(next.resNotes || '').trim(), 'Le champ « Notes de résolution » est obligatoire pour résoudre.'); if (!next.cat) err('Le champ « Catégorie » est obligatoire pour résoudre.'); }
  if (next.parent) { if (next.parent === i.id) err('Un incident ne peut pas être son propre parent.'); const par = getInc(L, next.parent); if (par.parent) err(`${par.num} est lui-même un incident enfant : rattache au parent ${par.parent}.`); if (Q.children(L, i.id).length) err(`${i.num} a déjà des enfants : il ne peut pas devenir enfant.`); }
  if (next.causedBy && !Q.chg(L, next.causedBy)) err('Changement introuvable : ' + next.causedBy);
  if (next.problem && !Q.prb(L, next.problem)) err('Problème introuvable : ' + next.problem);
  // application
  const prevState = i.state;
  for (const k of Object.keys(p)) if (k !== 'state' && JSON.stringify(i[k]) !== JSON.stringify(next[k])) hist(L, i, k, next[k]);
  Object.assign(i, next); i.priority = i.major === 'accepted' ? 1 : X.prio(i.impact, i.urgency);
  if (p.group !== undefined && p.group !== '' && i.assignee === '' && prevState === 'Nouveau') { /* affecté à un groupe seulement */ }
  if (i.state !== prevState) {
    if (prevState === 'Résolu' && i.state !== 'Clos') { i.reopen++; i.resolvedAt = null; i.resCode = i.state === 'Résolu' ? i.resCode : ''; log(L, 'inc.reopen', `${i.num} rouvert`, i.id); }
    hist(L, i, 'state', i.state);
    if (i.state === 'En cours' && i.respondedAt == null) i.respondedAt = L.now;
    if (i.state === 'Résolu') { i.resolvedAt = L.now; i.resolvedBy = L.me; if (i.respondedAt == null) i.respondedAt = L.now; for (const c of Q.children(L, i.id)) if (Q.open(c)) { c.state = 'Résolu'; c.resolvedAt = L.now; c.resolvedBy = L.me; c.resCode = i.resCode; c.resNotes = `Résolu avec l'incident parent ${i.num}.`; if (c.respondedAt == null) c.respondedAt = L.now; if (!c.assignee) { c.group = i.group; c.assignee = i.assignee; } hist(L, c, 'state', 'Résolu'); } }
  }
  if (i.parent && p.parent) { log(L, 'inc.link', `${i.num} rattaché à ${i.parent}`, i.id); }
  log(L, 'inc.update', `${i.num} mis à jour`, i.id); return i;
};
A['inc.take'] = (L, { id }) => { const i = getInc(L, id); const g = Q.group(L, i.group); const mine = L.groups.filter(x => x.members.includes(L.me));
  const grp = g && g.members.includes(L.me) ? g.id : (i.group ? err(`Tu n'es pas membre du groupe ${g.name} : réaffecte d'abord le ticket à un de tes groupes (${mine.map(x => x.name).join(', ')}).`) : mine[0].id);
  return A['inc.update'](L, { id, patch: { group: grp, assignee: L.me, state: i.state === 'Nouveau' ? 'En cours' : i.state } }); };
A['inc.note'] = (L, { id, kind = 'work', text }) => { const i = getInc(L, id); need(String(text || '').trim(), 'La note est vide.'); if (i.state === 'Clos' || i.state === 'Annulé') err('Ticket fermé.'); i.notes.push({ t: L.now, by: L.me, kind: kind === 'comment' ? 'comment' : 'work', text: String(text).trim() }); log(L, 'inc.note', `${kind === 'comment' ? 'Commentaire client' : 'Note de travail'} sur ${i.num}`, i.id); return i; };
A['inc.resolve'] = (L, { id, code, notes }) => A['inc.update'](L, { id, patch: { state: 'Résolu', resCode: code, resNotes: notes } });
A['inc.reopen'] = (L, { id, why }) => { const i = getInc(L, id); if (i.state !== 'Résolu') err('Seul un incident Résolu peut être rouvert (un incident clos ne se rouvre pas : on en crée un nouveau).'); if (why) i.notes.push({ t: L.now, by: L.me, kind: 'work', text: 'Réouverture : ' + why }); return A['inc.update'](L, { id, patch: { state: 'En cours' } }); };
A['inc.cancel'] = (L, { id, why }) => { const i = getInc(L, id); if (!Q.open(i)) err('Ce ticket n\'est plus ouvert.'); i.state = 'Annulé'; hist(L, i, 'state', 'Annulé'); if (why) i.notes.push({ t: L.now, by: L.me, kind: 'work', text: why }); log(L, 'inc.cancel', `${i.num} annulé`, i.id); return i; };
A['inc.kb'] = (L, { id, kb }) => { const i = getInc(L, id); const k = Q.kb(L, kb) || err('Article introuvable.'); if (!i.kb.includes(k.id)) i.kb.push(k.id); k.views++; i.notes.push({ t: L.now, by: L.me, kind: 'work', text: `Article de connaissance ${k.num} joint : ${k.title}` }); log(L, 'inc.kb', `${k.num} joint à ${i.num}`, i.id); return i; };
A['inc.toRequest'] = (L, { id, item }) => { const i = getInc(L, id); if (!Q.open(i)) err('Ce ticket n\'est plus ouvert.'); const it = CATALOG.find(c => c.id === item) || err('Article du catalogue introuvable.');
  const r = A['ritm.create'](L, { item, for: i.caller, vars: { 'Justification': i.desc || i.short }, from: i.id });
  i.state = 'Annulé'; i.ritm = r.id; i.resCode = 'Converti en demande'; hist(L, i, 'state', 'Annulé'); i.notes.push({ t: L.now, by: L.me, kind: 'comment', text: `Votre besoin relève du catalogue de services : la demande ${r.num} (« ${it.name} ») a été créée pour vous. Ce ticket d'incident est fermé.` }); log(L, 'inc.toRequest', `${i.num} converti en ${r.num}`, i.id); return r; };
// incident majeur
A['inc.major.propose'] = (L, { id, why }) => { const i = getInc(L, id); if (!Q.open(i)) err('Incident fermé.'); if (i.parent) err(`${i.num} est un incident enfant : propose plutôt son parent.`); if (i.major) err('Déjà proposé ou accepté.'); i.major = 'proposed'; hist(L, i, 'major', 'proposed'); i.notes.push({ t: L.now, by: L.me, kind: 'work', text: 'Proposé comme incident majeur' + (why ? ' : ' + why : '.') }); log(L, 'major', `${i.num} proposé comme incident majeur`, i.id); return i; };
A['inc.major.accept'] = (L, { id }) => { const i = getInc(L, id); if (i.major !== 'proposed') err('L\'incident doit d\'abord être proposé comme incident majeur.'); i.major = 'accepted'; i.majorAt = L.now; i.impact = 1; i.urgency = 1; i.priority = 1; if (!i.group) i.group = 'NET'; if (!i.assignee) i.assignee = L.me; if (i.state === 'Nouveau') { i.state = 'En cours'; hist(L, i, 'state', 'En cours'); if (i.respondedAt == null) i.respondedAt = L.now; } hist(L, i, 'major', 'accepted'); log(L, 'major', `${i.num} accepté comme incident majeur (P1)`, i.id); return i; };
A['inc.major.reject'] = (L, { id }) => { const i = getInc(L, id); if (i.major !== 'proposed') err('Rien à refuser.'); i.major = ''; hist(L, i, 'major', 'rejected'); return i; };
A['inc.bridge'] = (L, { id, groups = [] }) => { const i = getInc(L, id); if (i.major !== 'accepted') err('Le pont de crise s\'ouvre pour un incident majeur accepté.'); need(groups, 'Invite au moins un groupe sur le pont.'); i.bridge = { at: i.bridge ? i.bridge.at : L.now, groups: [...new Set((i.bridge ? i.bridge.groups : []).concat(groups))], link: 'Réunion Teams « Pont INC majeur »' }; i.notes.push({ t: L.now, by: L.me, kind: 'work', text: `Pont de crise ouvert : ${i.bridge.groups.map(g => Q.gname(L, g)).join(', ')}` }); log(L, 'bridge', `Pont de crise ${i.num}`, i.id); return i; };
A['inc.comm'] = (L, { id, aud = [], kind = 'Mise à jour', text, next }) => { const i = getInc(L, id); if (i.major !== 'accepted') err('Les communications structurées concernent un incident majeur accepté.'); need(aud, 'Choisis au moins un public.'); need(String(text || '').trim(), 'Le message est vide.'); const c = { t: L.now, aud: aud.slice(), kind, text: String(text).trim(), next: next ? +next : null, by: L.me }; i.comms.push(c); L.comms.push(Object.assign({ inc: i.id }, c)); log(L, 'comm', `Communication « ${kind} » ${i.num} → ${aud.join(', ')}`, i.id); return c; };
A['inc.pir'] = (L, { id, patch = {} }) => { const i = getInc(L, id); if (i.major !== 'accepted') err('La revue post-incident concerne un incident majeur.'); i.pir = Object.assign({ done: false, timeline: '', cause: '', actions: [], at: null }, i.pir || {}, pick(patch, ['timeline', 'cause', 'actions', 'lessons'])); if (patch.done) { if (['Nouveau', 'En cours', 'En attente'].includes(i.state)) err('La revue se fait une fois le service rétabli (incident résolu).'); need(String(i.pir.cause || '').trim(), 'Renseigne la cause.'); need((i.pir.actions || []).filter(Boolean), 'Ajoute au moins une action d\'amélioration.'); i.pir.done = true; i.pir.at = L.now; log(L, 'pir', `Revue post-incident ${i.num} terminée`, i.id); } return i.pir; };
A['svc.status'] = (L, { ci, status, msg = '' }) => { const c = Q.ci(L, ci) || err('Service introuvable.'); if (!c.svc) err('La page de statut affiche des services métier.'); if (!X.SVC_STATUS.includes(status)) err('Statut inconnu.'); L.svcStatus[ci] = { status, msg, t: L.now }; log(L, 'status', `Statut ${c.name} : ${status}`, ci); return L.svcStatus[ci]; };

// ---------- demandes
A['ritm.create'] = (L, { item, for: who, vars = {}, from }) => { const it = CATALOG.find(c => c.id === item) || err('Article du catalogue introuvable.'); need(who, 'Pour qui ?');
  const req = 'REQ' + pad7(L.seq.req++); const n = 'RITM' + pad7(L.seq.ritm++);
  const r = { id: n, num: n, req, item, name: it.name, for: who, by: L.me, opened: L.now, vars, group: it.grp, state: it.appr === 'none' ? 'En cours' : 'Approbation demandée', appr: it.appr === 'none' ? [] : [{ who: it.appr === 'owner' ? 'kh' : mgrOf(L, who), state: 'Demandée' }], from: from || '', hist: [] };
  L.ritms.push(r); log(L, 'ritm', `${n} « ${it.name} » pour ${Q.name(L, who)}`, n); return r; };
function mgrOf(L, who) { const p = Q.person(L, who); const m = { 'Finance': 'cd', 'Communication': 'rd', 'Ressources humaines': 'ab', 'Billetterie': 'ar', 'Boutique': 'sl', 'Direction': 'gb' }; return (p && m[p.dept] && m[p.dept] !== who) ? m[p.dept] : 'gb'; }
A['ritm.update'] = (L, { id, patch = {} }) => { const r = Q.ritm(L, id) || err('Demande introuvable.'); Object.assign(r, pick(patch, ['state', 'group'])); return r; };

// ---------- connaissances
A['kb.create'] = (L, f) => { need(String(f.title || '').trim(), 'Le titre est obligatoire.'); const k = mkKb(L, Object.assign({ by: L.me, at: L.now }, pick(f, ['title', 'type', 'body', 'group', 'src']))); log(L, 'kb', `${k.num} créé (brouillon)`, k.id); return k; };
A['kb.update'] = (L, { id, patch = {} }) => { const k = Q.kb(L, id) || err('Article introuvable.'); Object.assign(k, pick(patch, ['title', 'type', 'body', 'group'])); return k; };
A['kb.publish'] = (L, { id }) => { const k = Q.kb(L, id) || err('Article introuvable.'); if (String(k.body || '').replace(/<[^>]+>/g, '').trim().length < 40) err('Le contenu est trop court pour être publié (40 caractères minimum).'); k.state = 'Publié'; k.at = L.now; log(L, 'kb.publish', `${k.num} publié`, k.id); return k; };

// ---------- problèmes
A['prb.create'] = (L, f) => { need(String(f.short || '').trim(), 'Le champ « Énoncé du problème » est obligatoire.'); const p = mkPrb(L, Object.assign({ by: L.me, opened: L.now }, pick(f, ['short', 'desc', 'ci', 'svc', 'group', 'assignee', 'impact', 'urgency'])));
  p.priority = X.prio(p.impact, p.urgency); for (const id of f.incs || []) A['prb.link'](L, { id: p.id, inc: id }); log(L, 'prb.create', `${p.num} créé`, p.id); return p; };
A['prb.update'] = (L, { id, patch = {} }) => { const p = getPrb(L, id); const pp = pick(patch, ['short', 'desc', 'ci', 'svc', 'group', 'assignee', 'impact', 'urgency', 'state', 'cause', 'causeNotes', 'whys', 'workaround']);
  if (pp.state && pp.state !== p.state) { const order = X.PRB_STATES; if (['Correction en cours', 'Résolu'].includes(pp.state) && !(pp.cause || p.cause)) err('Renseigne la cause racine avant de passer à l\'état ' + pp.state + '.'); if (pp.state === 'Résolu' && !p.fix) err('Un problème est résolu par un changement : lie d\'abord le changement de correction.'); if (order.indexOf(pp.state) < 0) err('État inconnu.'); hist(L, p, 'state', pp.state); }
  Object.assign(p, pp); p.priority = X.prio(p.impact, p.urgency); return p; };
A['prb.link'] = (L, { id, inc }) => { const p = getPrb(L, id); const i = getInc(L, inc); if (i.problem && i.problem !== p.id) err(`${i.num} est déjà lié à ${i.problem}.`); i.problem = p.id; hist(L, i, 'problem', p.id); log(L, 'prb.link', `${i.num} lié à ${p.num}`, p.id); return p; };
A['prb.unlink'] = (L, { id, inc }) => { const i = getInc(L, inc); if (i.problem === id) { i.problem = ''; hist(L, i, 'problem', ''); } return i; };
A['prb.knownError'] = (L, { id }) => { const p = getPrb(L, id); need(p.cause, 'Une erreur connue a une cause identifiée : renseigne la cause racine.'); need(String(p.workaround || '').trim().length >= 20 ? 'ok' : '', 'Documente la solution de contournement (20 caractères minimum).'); p.ke = true; if (X.PRB_STATES.indexOf(p.state) < 2) { p.state = 'Analyse des causes'; } hist(L, p, 'ke', true); log(L, 'ke', `${p.num} : erreur connue`, p.id); return p; };
A['prb.kb'] = (L, { id }) => { const p = getPrb(L, id); if (!p.ke) err('Publie d\'abord le problème comme erreur connue.'); if (p.kb) return Q.kb(L, p.kb);
  const k = mkKb(L, { title: 'Erreur connue : ' + p.short, type: 'Erreur connue', group: p.group, by: L.me, at: L.now, src: p.id, body: `<p><b>Symptôme</b> : ${esc(p.short)}</p><p><b>Cause</b> : ${esc(p.cause)}</p><p><b>Solution de contournement</b> : ${esc(p.workaround)}</p><p><b>Problème</b> : ${p.num} (correction définitive en cours).</p>` }); p.kb = k.id; log(L, 'kb', `${k.num} créé depuis ${p.num}`, k.id); return k; };
A['prb.change'] = (L, { id, short }) => { const p = getPrb(L, id); if (!p.cause) err('Identifie d\'abord la cause racine.'); const c = mkChg(L, { short: short || 'Correction : ' + p.short, ci: p.ci, problem: p.id, just: `Correction définitive du problème ${p.num}. Cause : ${p.cause}`, opened: L.now }); p.fix = c.id; if (X.PRB_STATES.indexOf(p.state) < 3) { p.state = 'Correction en cours'; hist(L, p, 'state', p.state); } log(L, 'chg.create', `${c.num} créé depuis ${p.num}`, c.id); return c; };

// ---------- changements
const CHG_FIELDS = ['short', 'desc', 'just', 'ci', 'group', 'assignee', 'plan', 'back', 'test', 'start', 'end', 'impacted'];
A['chg.create'] = (L, f) => { const type = f.type || 'normal'; if (!X.CHG_TYPES[type]) err('Type inconnu.');
  if (type === 'standard') { const t = TEMPLATES.find(x => x.id === f.tpl) || err('Un changement standard se crée depuis un modèle approuvé.'); const c = mkChg(L, Object.assign({ type, tpl: t.id, short: t.name, ci: t.ci, group: t.grp, plan: t.plan, back: t.back, test: t.test, risk: t.risk, opened: L.now }, pick(f, ['short', 'ci', 'start', 'end', 'desc', 'just'])));
    if (c.start != null && c.end == null) c.end = c.start + t.dur; c.state = 'Planifié'; c.approvals = [{ who: 'modèle', state: 'Pré-approuvé', t: L.now, why: 'Changement standard : modèle pré-autorisé par le CAB.' }]; hist(L, c, 'state', 'Planifié'); log(L, 'chg.create', `${c.num} (standard) créé et planifié`, c.id); return c; }
  const c = mkChg(L, Object.assign({ type, opened: L.now }, pick(f, CHG_FIELDS))); log(L, 'chg.create', `${c.num} (${X.CHG_TYPES[type].toLowerCase()}) créé`, c.id); return c; };
A['chg.update'] = (L, { id, patch = {} }) => { const c = getChg(L, id); if (['Clos', 'Annulé'].includes(c.state)) err(`${c.num} est ${c.state.toLowerCase()}.`); const p = pick(patch, CHG_FIELDS);
  if (['Autorisation'].includes(c.state) && Object.keys(p).some(k => ['start', 'end', 'ci', 'plan', 'back'].includes(k))) err('Le changement est en cours d\'autorisation : retire-le (Revenir à Nouveau) avant de modifier la planification ou les plans.');
  if (c.state === 'Planifié' && c.type !== 'standard' && Object.keys(p).some(k => ['start', 'end', 'ci'].includes(k))) { c.state = 'Nouveau'; c.approvals = []; hist(L, c, 'state', 'Nouveau'); c.notes.push({ t: L.now, by: L.me, kind: 'work', text: 'Replanification : nouvelle autorisation nécessaire.' }); }
  for (const k of Object.keys(p)) if (JSON.stringify(c[k]) !== JSON.stringify(p[k])) hist(L, c, k, p[k]);
  Object.assign(c, p); if (c.start != null) c.start = +c.start; if (c.end != null) c.end = +c.end; return c; };
A['chg.risk'] = (L, { id, answers }) => { const c = getChg(L, id); const r = X.riskOf(answers); if (!r) err('Réponds à toutes les questions de l\'évaluation des risques.'); c.riskA = Object.assign({}, answers); c.risk = r; hist(L, c, 'risk', r); log(L, 'chg.risk', `${c.num} : risque ${r}`, c.id); return r; };
A['chg.impacted'] = (L, { id }) => { const c = getChg(L, id); need(c.ci, 'Renseigne l\'élément de configuration du changement.'); c.impacted = X.impactedServices(L, c.ci); const ci = Q.ci(L, c.ci); if (ci && ci.svc && !c.impacted.includes(ci.id)) c.impacted.unshift(ci.id); hist(L, c, 'impacted', c.impacted.slice()); log(L, 'chg.impacted', `${c.num} : ${c.impacted.length} service(s) impacté(s)`, c.id); return c.impacted; };
A['chg.submit'] = (L, { id }) => { const c = getChg(L, id); if (c.type === 'standard') err('Un changement standard est pré-approuvé.'); if (!['Nouveau', 'Évaluation'].includes(c.state)) err('Seul un changement Nouveau peut être soumis.');
  const miss = []; if (!c.ci) miss.push('Élément de configuration'); if (!c.short) miss.push('Description courte'); if (c.start == null || c.end == null) miss.push('Dates prévues'); if (!String(c.plan || '').trim()) miss.push('Plan de mise en œuvre'); if (!String(c.back || '').trim()) miss.push('Plan de retour arrière'); if (!String(c.test || '').trim()) miss.push('Plan de test'); if (!c.risk) miss.push('Évaluation des risques');
  if (miss.length) err('Champs obligatoires pour demander l\'approbation : ' + miss.join(', ') + '.');
  const ap = [{ who: 'kh', role: 'Président du CAB (DSI)' }]; if (c.type === 'normal') { ap.push({ who: 'mc', role: 'RSSI' }); for (const s of c.impacted || []) { const ci = Q.ci(L, s); if (ci && ci.crit === 1 && ci.owner && !ap.some(a => a.who === ci.owner)) ap.push({ who: ci.owner, role: 'Propriétaire du service ' + ci.name }); } }
  c.approvals = ap.map(a => Object.assign({ state: 'Demandée', t: null, why: '' }, a)); c.state = 'Autorisation'; hist(L, c, 'state', 'Autorisation');
  if (c.type === 'urgent') A['cab.meet'](L, { ids: [c.id], ecab: true });
  log(L, 'chg.submit', `${c.num} soumis ${c.type === 'urgent' ? 'à l\'ECAB' : 'au CAB'}`, c.id); return c; };
A['chg.withdraw'] = (L, { id }) => { const c = getChg(L, id); if (!['Autorisation', 'Planifié', 'Évaluation'].includes(c.state)) err('Rien à retirer.'); c.state = 'Nouveau'; c.approvals = []; hist(L, c, 'state', 'Nouveau'); return c; };
function verdict(L, c, who) {
  const why = []; const hard = X.hardConflicts(L, c);
  if (who === 'kh') { for (const h of hard) why.push(h.t); if (c.type === 'urgent' && !/(incident|panne|INC\d)/i.test(c.just + ' ' + c.desc) && !(c.incs || []).length) why.push('Un changement urgent répond à un incident ou à une faille en cours : rien ne le justifie ici. Passe en normal ou en standard.'); if (c.type === 'normal' && (c.risk === 'Faible') && (c.impacted || []).some(s => (Q.ci(L, s) || {}).crit === 1)) why.push('Risque « Faible » alors que des services critiques sont impactés : refais l\'évaluation.'); }
  if (who === 'mc') { if (String(c.back || '').trim().length < 30) why.push('Plan de retour arrière insuffisant : comment revenir en arrière, en combien de temps, à partir de quel critère ?'); if (String(c.test || '').trim().length < 20) why.push('Plan de test trop vague.'); }
  if (who !== 'kh' && who !== 'mc') { if (!(c.impacted || []).length) why.push('Quels services sont impactés ? Actualise l\'analyse d\'impact.'); if (hard.some(h => h.kind === 'blackout')) why.push('Pas pendant le gel : c\'est un jour de match.'); }
  return why;
}
A['cab.meet'] = (L, { ids, ecab } = {}) => { const list = L.chgs.filter(c => c.state === 'Autorisation' && (!ids || ids.includes(c.id))); if (!list.length) err('Aucun changement en attente d\'autorisation à l\'ordre du jour.');
  const out = []; for (const c of list) { let ok = true; for (const a of c.approvals) { if (a.state !== 'Demandée') { if (a.state === 'Rejetée') ok = false; continue; } const w = verdict(L, c, a.who); a.t = L.now; if (w.length) { a.state = 'Rejetée'; a.why = w.join(' '); ok = false; } else { a.state = 'Approuvée'; a.why = 'OK'; } }
    if (ok) { c.state = 'Planifié'; c.cabAt = L.now; hist(L, c, 'state', 'Planifié'); c.notes.push({ t: L.now, by: 'kh', kind: 'work', text: `${ecab ? 'ECAB' : 'CAB'} : changement autorisé.` }); }
    else { c.state = 'Nouveau'; hist(L, c, 'state', 'Nouveau'); c.notes.push({ t: L.now, by: 'kh', kind: 'work', text: `${ecab ? 'ECAB' : 'CAB'} : changement refusé. ${c.approvals.filter(a => a.state === 'Rejetée').map(a => Q.name(L, a.who) + ' : ' + a.why).join(' / ')}` }); c.rejected = (c.rejected || 0) + 1; }
    out.push({ id: c.id, ok }); }
  L.flags.cabHeld = (L.flags.cabHeld || 0) + 1; log(L, 'cab', `Réunion du ${ecab ? 'ECAB' : 'CAB'} : ${out.map(o => o.id + (o.ok ? ' autorisé' : ' refusé')).join(', ')}`); return out; };
A['chg.implement'] = (L, { id }) => { const c = getChg(L, id); if (c.state !== 'Planifié') err('Seul un changement Planifié peut être mis en œuvre.'); if (c.start != null && L.now < c.start - 5) err(`La fenêtre n'est pas ouverte : début prévu ${fmtS(c.start)}.`); c.state = 'Mise en œuvre'; c.implAt = L.now; hist(L, c, 'state', c.state); log(L, 'chg.implement', `${c.num} en mise en œuvre`, c.id); return c; };
A['chg.review'] = (L, { id }) => { const c = getChg(L, id); if (c.state !== 'Mise en œuvre') err('Le changement n\'est pas en mise en œuvre.'); c.state = 'Revue'; hist(L, c, 'state', 'Revue'); return c; };
A['chg.close'] = (L, { id, code, notes }) => { const c = getChg(L, id); if (!['Revue', 'Mise en œuvre'].includes(c.state)) err('Un changement se clôt après sa mise en œuvre (état Revue).'); need(code, 'Le champ « Code de clôture » est obligatoire.'); need(String(notes || '').trim(), 'Le champ « Notes de clôture » est obligatoire.'); c.state = 'Clos'; c.closeCode = code; c.closeNotes = notes; hist(L, c, 'state', 'Clos'); log(L, 'chg.close', `${c.num} clos : ${code}`, c.id); return c; };
A['chg.cancel'] = (L, { id }) => { const c = getChg(L, id); if (['Clos', 'Annulé', 'Mise en œuvre'].includes(c.state)) err('Impossible d\'annuler à cet état.'); c.state = 'Annulé'; hist(L, c, 'state', 'Annulé'); log(L, 'chg.cancel', `${c.num} annulé`, c.id); return c; };
A['chg.backout'] = (L, { id }) => { const c = getChg(L, id); if (!['Mise en œuvre', 'Revue'].includes(c.state)) err('Le retour arrière s\'exécute sur un changement mis en œuvre (Mise en œuvre ou Revue).'); if (!String(c.back || '').trim()) err('Aucun plan de retour arrière documenté !'); c.backedOut = true; c.state = 'Revue'; c.notes.push({ t: L.now, by: L.me, kind: 'work', text: 'Plan de retour arrière exécuté : ' + c.back }); hist(L, c, 'backout', true); if (c.fault) { delete L.faults[c.fault]; X.onRestore(L, c.fault); } log(L, 'chg.backout', `Retour arrière de ${c.num} exécuté`, c.id); return c; };
A['chg.note'] = (L, { id, text }) => { const c = getChg(L, id); need(String(text || '').trim(), 'La note est vide.'); c.notes.push({ t: L.now, by: L.me, kind: 'work', text: String(text).trim() }); return c; };
X.onRestore = (L, fault) => { const f = X.FAULT_RESTORE[fault]; if (f) f(L); };
X.FAULT_RESTORE = {};

// ---------- CMDB
A['ci.update'] = (L, { id, patch = {} }) => { const c = Q.ci(L, id) || err('Élément introuvable.'); Object.assign(c, pick(patch, ['status', 'group', 'owner', 'loc', 'crit', 'desc', 'fw'])); log(L, 'ci.update', `${c.name} mis à jour`, id); return c; };
A['rel.add'] = (L, { from, to, type = DEP }) => { const a = Q.ci(L, from) || err('Élément parent introuvable.'), b = Q.ci(L, to) || err('Élément enfant introuvable.'); if (from === to) err('Relation vers lui-même impossible.'); if (L.rels.some(r => r.from === from && r.to === to)) err('Cette relation existe déjà.'); if (X.upstream(L, to).includes(from)) err('Cette relation créerait une boucle de dépendances.');
  const r = { id: 'rel' + Date.now().toString(36) + L.rels.length, from, to, type }; L.rels.push(r); log(L, 'rel.add', `Relation ${a.name} ${relLabel(type)} ${b.name}`, from); return r; };
A['rel.remove'] = (L, { id }) => { const r = L.rels.find(x => x.id === id) || err('Relation introuvable.'); L.rels = L.rels.filter(x => x !== r); log(L, 'rel.remove', `Relation ${Q.ciname(L, r.from)} → ${Q.ciname(L, r.to)} supprimée`, r.from); return r; };
A['nb.sync'] = (L) => { L.nb.synced = L.now; log(L, 'nb.sync', 'Comparaison avec NetBox effectuée'); return L.nb; };
A['nb.apply'] = (L, { key, decision }) => { const d = L.nb.diffs.find(x => x.key === key) || err('Écart introuvable.'); if (!L.nb.synced) err('Lance d\'abord la comparaison avec NetBox.'); if (d.state !== 'À traiter') err('Écart déjà traité.');
  if (decision === 'ignore') { d.state = 'Ignoré'; log(L, 'nb', `Écart ${d.ci} ignoré`); return d; }
  for (const s of d.apply || []) { if (s.op === 'status') { const c = Q.ci(L, s.ci); c.status = s.v; if (s.v === 'Retiré') L.rels = L.rels.filter(r => r.from !== s.ci && r.to !== s.ci); } else if (s.op === 'rel.del') L.rels = L.rels.filter(r => !(r.from === s.from && r.to === s.to)); else if (s.op === 'rel.add') { if (!L.rels.some(r => r.from === s.from && r.to === s.to)) L.rels.push({ id: 'rel-nb-' + key + L.rels.length, from: s.from, to: s.to, type: s.type }); } else if (s.op === 'ci.add') { if (!Q.ci(L, s.ci.id)) L.cis.push(Object.assign({ status: 'Opérationnel', env: 'Production', svc: false }, s.ci)); } else if (s.op === 'ci.set') { const c = Q.ci(L, s.ci); Object.assign(c, s.v); } }
  d.state = 'Appliqué'; log(L, 'nb', `Écart ${d.ci} appliqué depuis NetBox`); return d; };

// ---------- supervision
A['evt.incident'] = (L, { id, impact = 3, urgency = 2 }) => { const e = L.events.find(x => x.id === id) || err('Événement introuvable.'); if (e.inc) err(`Déjà associé à ${e.inc}.`); const i = A['inc.create'](L, { caller: 'centreon', channel: 'Supervision (Centreon)', short: `${e.host}${e.service ? ' - ' + e.service : ''} : ${e.state}`, desc: e.output, ci: e.ci, cat: 'Réseau', sub: 'Connectivité', impact, urgency }); i.evt = [e.id]; e.inc = i.id; e.ack = true; return i; };
A['evt.link'] = (L, { id, inc }) => { const e = L.events.find(x => x.id === id) || err('Événement introuvable.'); const i = getInc(L, inc); e.inc = i.id; e.ack = true; if (!i.evt.includes(e.id)) i.evt.push(e.id); log(L, 'evt.link', `${e.id} corrélé à ${i.num}`, i.id); return e; };
A['evt.ack'] = (L, { id }) => { const e = L.events.find(x => x.id === id) || err('Événement introuvable.'); e.ack = true; return e; };

// ---------- rapport
A['report.update'] = (L, { patch = {} }) => { const r = L.report; if (r.state === 'Publié') { r.state = 'Brouillon'; r.at = null; } Object.assign(r, pick(patch, ['exclude', 'widgets', 'stat', 'message', 'to'])); if (r.widgets.length > 7) err('Sept indicateurs maximum : un rapport de direction tient sur une page.'); return r; };
A['report.publish'] = (L) => { const r = L.report; need(r.widgets, 'Ajoute des indicateurs.'); need(r.message, 'Choisis le message clé.'); need(r.to, 'Choisis les destinataires.'); r.state = 'Publié'; r.at = L.now; log(L, 'report', 'Rapport mensuel publié'); return r; };

// ===================================================================== API passée aux objectifs
X.api = { X, q: Q };
if (typeof module !== 'undefined') module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);

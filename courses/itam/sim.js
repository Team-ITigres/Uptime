/* Uptime · Gestion du parc et des licences — modèle métier (sans DOM) de l'outil de gestion de parc d'Aurora
   (structure et vocabulaire d'un GLPI 11 en français) : actifs (ordinateurs, moniteurs, matériels réseau, périphériques),
   équipements non gérés, règles d'import et listes noires, informations financières et administratives, contrats et coûts,
   documents, logiciels et dictionnaire, licences (par appareil, par utilisateur, par cœur), tickets, changements, projets,
   position de licences (ELP), export d'audit et indicateurs.
   Toute modification passe par X.act(L, op, args). L'état de départ est entièrement déterministe : le snapshot ne garde que
   le journal des opérations (L.ops), l'état est reconstruit en les rejouant. Aucun DOM ici. */
(function (G) {
'use strict';
const X = G.ITAM = {};

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const norm = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const p2 = n => String(n).padStart(2, '0');
const grp = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
function num(x, dec = 0) { const v = +x || 0; const a = Math.abs(v).toFixed(dec); const [i, d] = a.split('.'); return (v < 0 && +a !== 0 ? '−' : '') + grp(i) + (d ? ',' + d : ''); }
const eur = (x, d) => num(x, d != null ? d : (Math.abs((+x || 0) % 1) > 0.001 ? 2 : 0)) + ' €';
const parseNum = s => { if (typeof s === 'number') return s; const t = String(s == null ? '' : s).replace(/[\s  €]/g, '').replace(',', '.').replace('−', '-'); if (t === '' || !/^-?\d*(\.\d+)?$/.test(t)) return NaN; return +t; };
class ItamError extends Error { constructor(m) { super(m); this.itam = true; } }
const err = m => { throw new ItamError(m); };
// générateur pseudo-aléatoire déterministe (mulberry32) : le parc est identique à chaque chargement
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const ALNUM = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789';
const pickS = (r, s, n) => { let o = ''; for (let i = 0; i < n; i++) o += s[Math.floor(r() * s.length)]; return o; };

// ---------------------------------------------------------------- dates (chaînes ISO AAAA-MM-JJ, calcul en jours UTC)
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DOWL = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const DT = {
  n: s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : NaN; },
  s: n => { const d = new Date(n * 864e5); return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}-${p2(d.getUTCDate())}`; },
  ok: s => { const n = DT.n(s); return !isNaN(n) && DT.s(n) === s; },
  add: (s, k) => DT.s(DT.n(s) + k),
  addM: (s, k) => { const [y, m, d] = s.split('-').map(Number); const t = y * 12 + (m - 1) + k; const Y = Math.floor(t / 12), M = t - Y * 12; const last = new Date(Date.UTC(Y, M + 1, 0)).getUTCDate(); return `${Y}-${p2(M + 1)}-${p2(Math.min(d, last))}`; },
  diff: (a, b) => DT.n(b) - DT.n(a),
  fr: s => { if (!DT.ok(s)) return ''; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; },
  long: s => { if (!DT.ok(s)) return '—'; const [y, m, d] = s.split('-').map(Number); return `${DOWL[new Date(DT.n(s) * 864e5).getUTCDay()]} ${d === 1 ? '1er' : d} ${MONTHS[m - 1]} ${y}`; },
  // saisie française JJ/MM/AAAA ou ISO, renvoie l'ISO ou '' si invalide
  parse: v => { const t = String(v || '').trim(); if (DT.ok(t)) return t; const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t); if (!m) return ''; const s = `${m[3]}-${p2(m[2])}-${p2(m[1])}`; return DT.ok(s) ? s : ''; },
};
X.util = { clone, esc, norm, num, eur, parseNum, DT, MONTHS, err, rng };
X.Err = ItamError;

// ===================================================================== référentiels
X.TODAY = '2027-03-15';                 // lundi 15 mars 2027
X.GHOST_DAYS = 90;                      // politique d'Aurora : plus de 90 jours sans remontée = à vérifier
X.ENTITIES = { aurora: 'Aurora SAS', fondation: 'Fondation Aurora' };
X.ENT_FULL = { aurora: 'Entité racine > Aurora SAS', fondation: 'Entité racine > Fondation Aurora' };
// statuts des éléments (Configuration > Intitulés > Statuts des éléments), définis par Aurora
X.STATUSES = ['En stock', 'En service', 'En prêt', 'En réparation', 'Retour fournisseur', 'À localiser', 'En attente d\'effacement', 'Réformé', 'Cédé', 'Volé ou perdu'];
X.STATUS_OUT = ['Réformé', 'Cédé', 'Volé ou perdu'];
X.LOCATIONS = ['Siège', 'Siège > Étage 1', 'Siège > Étage 2', 'Siège > Salle serveurs', 'Siège > Stock IT', 'Boutique', 'Stade', 'Stade > Billetterie', 'Stade > Local technique', 'Télétravail', 'Fondation (bureaux du stade)'];
X.TYPES = { Computer: ['Portable', 'Fixe', 'Serveur', 'Machine virtuelle'], Monitor: ['Écran 24 pouces', 'Écran 27 pouces'], NetworkEquipment: ['Pare-feu', 'Commutateur', 'Borne Wi-Fi'], Peripheral: ['Baie de stockage', 'Onduleur', 'Station d\'accueil'] };
X.ITEMTYPES = { Computer: 'Ordinateurs', Monitor: 'Moniteurs', NetworkEquipment: 'Matériels réseau', Peripheral: 'Périphériques' };
X.ITEMTYPE1 = { Computer: 'Ordinateur', Monitor: 'Moniteur', NetworkEquipment: 'Matériel réseau', Peripheral: 'Périphérique' };
X.AMORT = ['Linéaire', 'Dégressif'];
X.DOC_CATS = ['Preuve d\'achat', 'Contrat', 'Avenant', 'Bon de livraison', 'Certificat d\'effacement', 'Certificat de destruction', 'Bordereau DEEE', 'Attestation de cession', 'Courrier', 'Devis', 'Rapport', 'Procédure'];

// ===================================================================== acteurs
X.PEOPLE = {
  me: ['Toi', 'Responsable infrastructure', 'Informatique'], 'karim.haddad': ['Karim Haddad', 'DSI', 'Informatique'], 'claire.dubois': ['Claire Dubois', 'Directrice administrative et financière', 'Finance'],
  'gerard.blanc': ['Gérard Blanc', 'Directeur général', 'Direction'], 'paul.leroy': ['Paul Leroy', 'Comptable', 'Finance'], 'quentin.lemaire': ['Quentin Lemaire', 'Administrateur réseau', 'Informatique'],
  'sofiane.benali': ['Sofiane Benali', 'Ingénieur réseau', 'Informatique'], 'lea.martin': ['Léa Martin', 'Technicienne Service Desk', 'Informatique'], 'hugo.bernard': ['Hugo Bernard', 'Technicien Service Desk', 'Informatique'],
  'nathalie.roux': ['Nathalie Roux', 'Administratrice systèmes', 'Informatique'], 'antoine.renaud': ['Antoine Renaud', 'Responsable billetterie', 'Billetterie'], 'ines.morel': ['Inès Morel', 'Chargée de communication', 'Communication'],
  'olivier.masson': ['Olivier Masson', 'Responsable logistique', 'Logistique'], 'thomas.martin': ['Thomas Martin', 'Commercial', 'Ventes'],
};
const FIRST = 'Adam Adèle Agathe Alexandre Alice Amandine Anaïs André Arthur Aurélie Bastien Benoît Camille Capucine Céline Charles Chloé Clément Coralie Damien David Delphine Denis Élodie Émile Émilie Emma Éric Étienne Fabien Fanny Florent Florian Francis Gaëlle Gaspard Guillaume Hélène Inès Isabelle Jade Jean Jeanne Jérôme Joël Julie Julien Justine Laure Laurent Léon Lina Louis Louise Lucas Lucie Manon Marc Margaux Marie Martin Mathilde Mathis Maxime Mélanie Nadia Nicolas Noé Océane Olivia Pascal Pauline Pierre Rachid Raphaël Romain Rose Samia Samuel Sarah Simon Sophie Thibault Valentin Victor Yasmine Yann Zoé'.split(' ');
const LAST = 'André Arnaud Aubert Barbier Baron Benoît Bertin Blanchard Boucher Bourgeois Brun Carpentier Caron Chevalier Clément Colin Collet Cordier Da Silva Dumont Dupuis Durand Fabre Faure Fleury Fontaine Fournier Gaillard Garnier Gautier Gérard Girard Guérin Guillot Hamon Huet Jacob Joly Lacroix Lambert Laurent Leclerc Lefebvre Legrand Lemoine Leroux Lopez Lucas Marchand Marie Mercier Meunier Meyer Michel Moreau Morin Muller Noël Perrin Petit Picard Pierre Renard Rey Riviere Robin Roche Rolland Rousseau Roussel Royer Schmitt Simon Vasseur Vidal Vincent Weber'.split(' ');
const DEPTS = ['Billetterie', 'Boutique', 'Ventes', 'Communication', 'Logistique', 'Finance', 'Ressources humaines', 'Sportif', 'Exploitation du stade', 'Médical', 'Direction'];
const ascii = s => norm(s).replace(/[^a-z]/g, '');
// départs (comptes encore actifs dans GLPI au moment de la mission 8, licences toujours affectées pour les 9 premiers)
const LEAVERS = [['marc.garnier', 'Marc Garnier', 'Ventes', '2026-10-30', 1], ['lucie.fontaine', 'Lucie Fontaine', 'Communication', '2026-11-13', 1], ['romain.perrin', 'Romain Perrin', 'Logistique', '2026-11-30', 1],
  ['jade.lacroix', 'Jade Lacroix', 'Finance', '2026-12-18', 1], ['victor.leroux', 'Victor Leroux', 'Billetterie', '2026-12-31', 1], ['nadia.colin', 'Nadia Colin', 'Ressources humaines', '2027-01-15', 1],
  ['bastien.guillot', 'Bastien Guillot', 'Sportif', '2027-01-29', 1], ['emma.roche', 'Emma Roche', 'Ventes', '2027-02-12', 1], ['simon.baron', 'Simon Baron', 'Exploitation du stade', '2027-02-26', 1],
  ['pascal.huet', 'Pascal Huet', 'Boutique', '2026-09-30', 0], ['coralie.weber', 'Coralie Weber', 'Médical', '2026-12-04', 0], ['fabien.joly', 'Fabien Joly', 'Ventes', '2027-01-08', 0], ['agathe.rey', 'Agathe Rey', 'Communication', '2027-02-19', 0]];
X.LEAVERS = LEAVERS.map(r => r[0]);
X.LEAVERS_LIC = LEAVERS.filter(r => r[4]).map(r => r[0]);
// arrivées annoncées par les RH (tickets de demande ouverts par Léa)
const HIRES = [['camille.vidal', 'Camille Vidal', 'Ventes', '2027-03-22'], ['noe.marchand', 'Noé Marchand', 'Billetterie', '2027-03-22'], ['zoe.meunier', 'Zoé Meunier', 'Communication', '2027-03-22'],
  ['yann.cordier', 'Yann Cordier', 'Finance', '2027-03-29'], ['sarah.fleury', 'Sarah Fleury', 'Logistique', '2027-03-29'], ['raphael.dumont', 'Raphaël Dumont', 'Sportif', '2027-03-29'], ['margaux.vasseur', 'Margaux Vasseur', 'Ressources humaines', '2027-04-06']];
X.HIRES = HIRES.map(r => r[0]);
function mkUsers() {
  const U = [];
  for (const [login, [name, title, dept]] of Object.entries(X.PEOPLE)) if (login !== 'me') U.push({ login, name, title, dept, active: true, since: '2018-09-01', left: null, arrival: null });
  U.push({ login: 'resp.infra', name: 'Responsable infrastructure (toi)', title: 'Responsable infrastructure', dept: 'Informatique', active: true, since: '2026-06-01', left: null, arrival: null });
  for (const [login, name, dept, left] of LEAVERS) U.push({ login, name, title: '', dept, active: true, since: '2021-01-04', left, arrival: null });
  for (const [login, name, dept, arrival] of HIRES) U.push({ login, name, title: '', dept, active: true, since: arrival, left: null, arrival });
  const r = rng(2027); const used = new Set(U.map(u => u.login));
  while (U.length < 412) {
    const f = FIRST[Math.floor(r() * FIRST.length)], l = LAST[Math.floor(r() * LAST.length)]; const login = ascii(f) + '.' + ascii(l);
    if (used.has(login)) continue; used.add(login);
    U.push({ login, name: f + ' ' + l, title: '', dept: DEPTS[Math.floor(r() * DEPTS.length)], active: true, since: DT.add('2015-01-05', Math.floor(r() * 4000)), left: null, arrival: null });
  }
  return U;
}

// ===================================================================== fournisseurs (Gestion > Fournisseurs)
X.SUPPLIERS = {
  distrinet: { name: 'Distrinet', type: 'Intégrateur et revendeur', town: 'Lyon', phone: '04 72 00 41 00', web: 'distrinet.example', note: 'Revendeur CSP Microsoft, partenaire Broadcom, revendeur Lenovo et HP. Contact : service commercial grands comptes.' },
  serveo: { name: 'Serveo', type: 'Constructeur (serveurs)', town: 'Montpellier', phone: '04 67 00 12 12', web: 'serveo.example', note: 'Support matériel des hôtes de virtualisation et de la baie de stockage.' },
  electra: { name: 'Électra Services', type: 'Mainteneur', town: 'Villeurbanne', phone: '04 78 00 33 90', web: 'electra-services.example', note: 'Maintenance des onduleurs de la salle serveurs.' },
  mobilix: { name: 'Mobilix', type: 'Éditeur', town: 'Paris', phone: '01 84 00 77 10', web: 'mobilix.example', note: 'Ancien outil de gestion des mobiles, remplacé par Intune en 2025.' },
  bureautix: { name: 'Bureautix', type: 'Loueur', town: 'Lyon', phone: '04 72 00 08 08', web: 'bureautix.example', note: 'Location et maintenance des copieurs.' },
  ondalis: { name: 'Ondalis', type: 'Intégrateur', town: 'Lyon', phone: '04 26 00 55 40', web: 'ondalis.example', note: 'Wi-Fi du stade. A aussi la main sur GLPI pour l\'inventaire réseau du stade.' },
  recyclea: { name: 'Recyclea', type: 'Reconditionneur (entreprise adaptée)', town: 'Vénissieux', phone: '04 78 00 21 60', web: 'recyclea.example', note: 'Collecte, effacement certifié, reconditionnement et filière DEEE. Contrat cadre depuis 2025.' },
  billetix: { name: 'Billetix', type: 'Éditeur', town: 'Nantes', phone: '02 40 00 90 30', web: 'billetix.example', note: 'Logiciel de billetterie et de contrôle d\'accès.' },
  paloreseller: { name: 'Distributeur Palo Alto Networks', type: 'Distributeur', town: 'Paris', phone: '01 70 00 64 00', web: '', note: 'Support et abonnements des PA-3410.' },
};

// ===================================================================== modèles et lots de postes
// [clé, fabricant, modèle, type, année du lot, date d'achat, prix HT, nb, préfixe de série, longueur]
const LOTS = [
  ['L21', 'LENOVO', 'ThinkPad T14 Gen 2', 'Portable', 2021, '2021-04-12', 980, 60, 'PF2', 5],
  ['L22', 'LENOVO', 'ThinkPad T14 Gen 3', 'Portable', 2022, '2022-05-20', 1010, 70, 'PF3', 5],
  ['L23', 'Dell Inc.', 'Latitude 7440', 'Portable', 2023, '2023-09-15', 1120, 60, '', 7],
  ['L24', 'HP', 'EliteBook 840 G11', 'Portable', 2024, '2024-10-07', 1090, 50, '5CG4', 6],
  ['L25', 'LENOVO', 'ThinkPad T14 Gen 5', 'Portable', 2025, '2025-06-02', 1040, 40, 'PF4', 5],
];
X.NEWLOT = { model: 'ThinkPad T14 Gen 6', mfr: 'LENOVO', n: 120, inGlpi: 118, supplier: 'distrinet', order: 'CMD-2027-0012', bl: 'BL-DN-270310-044', invoice: 'FAC-DN-27-01877', buy: '2027-01-15', delivery: '2027-03-10', value: 1050, wMonths: 36, amort: 'Linéaire', amortYears: 3, contract: 'CTR-0019' };
X.NEWLOT_MISSING = { rma: 'PF5XK2Q1', stock: 'PF5XK2Q7' };
// vague 1 du déploiement : [utilisateur, nom du nouveau poste]
X.WAVE1 = [['antoine.renaud', 'AUR-LT-0301'], ['thomas.martin', 'AUR-LT-0302'], ['ines.morel', 'AUR-LT-0303'], ['olivier.masson', 'AUR-LT-0304'], ['paul.leroy', 'AUR-LT-0305'], ['claire.dubois', 'AUR-LT-0306']];

// ===================================================================== logiciels bruts remontés par l'agent (nom, éditeur, version)
X.RAW = {
  m365: ['Microsoft 365 Apps for business - fr-fr', 'Microsoft Corporation', '16.0.18526.20168'],
  edge: ['Microsoft Edge', 'Microsoft Corporation', '134.0.3124.66'],
  chrome: ['Google Chrome', 'Google LLC', '134.0.6998.89'],
  ff: ['Mozilla Firefox (x64 fr)', 'Mozilla', '136.0.1'],
  zip: ['7-Zip 24.09 (x64)', 'Igor Pavlov', '24.09'],
  acro: ['Adobe Acrobat (64-bit)', 'Adobe', '25.001.20432'],
  vlc: ['VLC media player', 'VideoLAN', '3.0.21'],
  npp: ['Notepad++ (64-bit x64)', 'Notepad++ Team', '8.7.8'],
  agent: ['GLPI Agent 1.15', 'Teclib\'', '1.15'],
  vcr: ['Microsoft Visual C++ 2015-2022 Redistributable (x64) - 14.42.34433', 'Microsoft Corporation', '14.42.34433.0'],
  vcr86: ['Microsoft Visual C++ 2015-2022 Redistributable (x86) - 14.42.34433', 'Microsoft Corporation', '14.42.34433.0'],
  vcr13: ['Microsoft Visual C++ 2013 Redistributable (x64) - 12.0.40664', 'Microsoft Corporation', '12.0.40664.0'],
  visfr: ['Microsoft Visio LTSC Professionnel 2021 - fr-fr', 'Microsoft Corporation', '16.0.14332.20871'],
  visen: ['Microsoft Visio LTSC Professional 2021 - en-us', 'Microsoft Corporation', '16.0.14332.20871'],
  visp2: ['Microsoft Visio Plan 2 - fr-fr', 'Microsoft Corporation', '16.0.18526.20168'],
  j8: ['Java 8 Update 401', 'Oracle Corporation', '8.0.4010.10'],
  j8b: ['Java 8 Update 431 (64-bit)', 'Oracle Corporation', '8.0.4310.11'],
  jdk17: ['Java(TM) SE Development Kit 17.0.12 (64-bit)', 'Oracle Corporation', '17.0.12.0'],
  tem: ['Eclipse Temurin JDK with Hotspot 21.0.6+7 (x64)', 'Eclipse Adoptium', '21.0.6.7'],
  msjdk: ['Microsoft Build of OpenJDK with Hotspot 17.0.14+7 (x64)', 'Microsoft Corporation', '17.0.14.7'],
  rar: ['WinRAR 7.01 (64-bit)', 'win.rar GmbH', '7.01.0'],
  any: ['AnyDesk', 'AnyDesk Software GmbH', '9.0.4'],
  drop: ['Dropbox', 'Dropbox, Inc.', '219.4.4463'],
  zoom: ['Zoom Workplace (64-bit)', 'Zoom Communications, Inc.', '6.4.0'],
  bil: ['Billetix Guichet 9', 'Billetix', '9.4.2'],
  sql: ['Microsoft SQL Server 2022 (64-bit)', 'Microsoft Corporation', '16.0.4185.3'],
  sql19: ['Microsoft SQL Server 2019 (64-bit)', 'Microsoft Corporation', '15.0.4430.1'],
  ssms: ['SQL Server Management Studio 21', 'Microsoft Corporation', '21.1.3'],
  sw: ['Microsoft Windows Server 2025 Standard', 'Microsoft Corporation', '10.0.26100'],
};
X.RAW_KEYS = Object.keys(X.RAW);

// ===================================================================== serveurs et machines virtuelles
// hôtes physiques du cluster VMware (le cluster Proxmox pve01 à pve03 est en cours de déploiement, hors périmètre)
const HOSTS = [
  ['esx01', 'Serveur', 'Serveo', 'R650 (2 × Xeon Gold 6326, 16 cœurs)', 'SV7K1A2', 2, 16, 'VMware ESXi 8.0 Update 3'],
  ['esx02', 'Serveur', 'Serveo', 'R650 (2 × Xeon Gold 6326, 16 cœurs)', 'SV7K1A3', 2, 16, 'VMware ESXi 8.0 Update 3'],
  ['esx03', 'Serveur', 'Serveo', 'R650 (2 × Xeon Gold 6326, 16 cœurs)', 'SV7K1A4', 2, 16, 'VMware ESXi 8.0 Update 3'],
  ['SRV-BACKUP01', 'Serveur', 'Serveo', 'R550 (1 × Xeon Silver 4410Y, 12 cœurs)', 'SV9M3C8', 1, 12, 'Microsoft Windows Server 2025 Standard'],
];
// [nom, OS, vCPU, hôte, édition SQL, version SQL, rôle, pic CPU sur 30 jours (%)]
const VMS = [
  ['SRV-AD01', 'Microsoft Windows Server 2025 Standard', 4, 'esx01', '', '', 'Contrôleur de domaine', 12],
  ['SRV-AD02', 'Microsoft Windows Server 2025 Standard', 4, 'esx02', '', '', 'Contrôleur de domaine', 10],
  ['SRV-FICHIERS01', 'Microsoft Windows Server 2025 Standard', 4, 'esx02', '', '', 'Serveur de fichiers', 18],
  ['SRV-RDS01', 'Microsoft Windows Server 2025 Standard', 8, 'esx02', '', '', 'Bureaux à distance (RDS)', 47],
  ['SRV-ERP01', 'Microsoft Windows Server 2025 Standard', 8, 'esx01', 'Standard', '2022', 'ERP : réplica principal du groupe de disponibilité de base AG-ERP', 38],
  ['SRV-ERP02', 'Microsoft Windows Server 2025 Standard', 8, 'esx03', 'Standard', '2022', 'ERP : réplica secondaire du groupe de disponibilité de base AG-ERP (aucune lecture, aucune sauvegarde complète, aucun utilisateur)', 6],
  ['SRV-BI01', 'Microsoft Windows Server 2025 Standard', 6, 'esx03', 'Enterprise', '2022', 'Rapports et tableaux de bord (installé par un prestataire en 2025)', 15],
  ['SRV-VENTE01', 'Microsoft Windows Server 2025 Standard', 2, 'esx01', 'Standard', '2019', 'Application de vente de la boutique', 22],
  ['SRV-APP03', 'Microsoft Windows Server 2025 Standard', 4, 'esx03', 'Express', '2022', 'Logiciel de contrôle d\'accès (base locale)', 15],
  ['SRV-SQLTEST01', 'Microsoft Windows Server 2025 Standard', 4, 'esx01', 'Developer', '2022', 'Tests de montée de version (copies anonymisées, aucun utilisateur métier)', 9],
  ['SRV-BILLET01', 'Microsoft Windows Server 2025 Standard', 4, 'esx02', '', '', 'Billetterie (serveur d\'application)', 31],
  ['SRV-NPS01', 'Microsoft Windows Server 2025 Standard', 2, 'esx01', '', '', 'Serveur NPS (802.1X)', 7],
  ['srv-web01', 'Debian GNU/Linux 12', 4, 'esx01', '', '', 'Site web public', 12],
  ['srv-mon01', 'Rocky Linux 9', 8, 'esx02', '', '', 'Supervision Centreon', 20],
];
X.SQL_SERVERS = VMS.filter(v => v[4]).map(v => v[0]);
X.HOSTS = HOSTS.map(h => h[0]);
X.CLUSTER_CORES = HOSTS.slice(0, 3).reduce((a, h) => a + h[5] * h[6], 0);  // 96

// ===================================================================== licences acquises (Gestion > Licences)
// [id, logiciel normalisé, nom de la licence, type, métrique, quantité, date d'achat, expiration, fournisseur, entité, autoriser le dépassement, commentaire]
const LICS = [
  ['LIC-001', 'Microsoft SQL Server 2022', 'SQL Server Standard, 2 cœurs, abonnement 3 ans (CSP)', 'Abonnement', 'Cœur', 16, '2024-04-01', '2027-03-31', 'distrinet', 'aurora', 0, '8 packs de 2 cœurs. Abonnement : droits de basculement passif et licence par machine virtuelle inclus tant qu\'il est actif.'],
  ['LIC-002', 'Microsoft Windows Server 2025', 'Windows Server 2025 Datacenter, 16 cœurs', 'Volume', 'Cœur', 96, '2025-02-10', '', 'distrinet', 'aurora', 0, '6 packs de 16 cœurs, affectés aux hôtes esx01 à esx03 (32 cœurs chacun).'],
  ['LIC-003', 'Microsoft Windows Server CAL', 'Windows Server 2019 CAL utilisateur', 'Volume', 'Utilisateur', 380, '2020-06-15', '', 'distrinet', 'aurora', 0, 'Quantité reprise du tableur de 2023.'],
  ['LIC-004', 'Microsoft Visio LTSC Professional 2021', 'Visio LTSC Professionnel 2021 (volume)', 'Volume', 'Appareil', 30, '2022-02-01', '', 'distrinet', 'aurora', 0, ''],
  ['LIC-005', 'Microsoft 365 Business Premium', 'Microsoft 365 Business Premium (CSP, engagement annuel)', 'Abonnement', 'Utilisateur', 269, '2027-02-01', '2028-01-31', 'distrinet', 'aurora', 0, 'Renouvelé le 1er février 2027 à 269 postes (engagement annuel : pas de réduction avant l\'échéance).'],
  ['LIC-006', 'Microsoft 365 F3', 'Microsoft 365 F3 (CSP, engagement annuel)', 'Abonnement', 'Utilisateur', 100, '2027-02-01', '2028-01-31', 'distrinet', 'aurora', 0, 'Personnel de terrain : billetterie, boutique, stade.'],
  ['LIC-007', 'Adobe Acrobat Pro 2020', 'Acrobat Pro 2020 (licence perpétuelle, volume)', 'Volume', 'Appareil', 25, '2021-05-03', '', 'distrinet', 'aurora', 0, 'Licences perpétuelles transférables d\'un poste à l\'autre.'],
  ['LIC-008', 'VMware vSphere Foundation', 'VMware vSphere Foundation, 96 cœurs, abonnement 1 an', 'Abonnement', 'Cœur', 96, '2027-01-01', '2027-12-31', 'distrinet', 'aurora', 0, 'Année « pont » pendant la migration vers Proxmox VE.'],
];

// ===================================================================== contrats (Gestion > Contrats)
// [id, nom, numéro, type, fournisseur, début, durée (mois), préavis (mois), renouvellement, période de reconduction (mois), max éléments, statut, alerte, coût annuel, commentaire]
const CONTRACTS = [
  ['CTR-0004', 'Support matériel serveurs (4 h, 24×7)', 'SRV-SUP-2025-117', 'Support', 'serveo', '2025-01-01', 36, 0, 'Expresse', 0, 4, 'En cours', '', 18400, 'Couvre les numéros de série listés en annexe 1. Tout ajout passe par un avenant.'],
  ['CTR-0007', 'Maintenance des onduleurs de la salle serveurs', 'EL-2024-0388', 'Maintenance', 'electra', '2024-06-01', 36, 3, 'Tacite', 12, 0, 'En cours', '', 2400, 'Visite préventive annuelle, remplacement des batteries en option.'],
  ['CTR-0009', 'Gestion de flotte mobile (MDM)', 'MBX-AUR-23', 'Abonnement', 'mobilix', '2023-07-01', 24, 2, 'Tacite', 12, 0, 'En cours', '', 4800, 'Plus utilisé depuis la migration des mobiles vers Intune (juin 2025).'],
  ['CTR-0011', 'Location et maintenance des copieurs', 'BX-1182', 'Location', 'bureautix', '2022-01-01', 60, 3, 'Tacite', 12, 0, 'Résilié', 'Préavis', 3720, 'Résilié par lettre recommandée le 20/09/2026, fin au 31/12/2026.'],
  ['CTR-0012', 'Maintenance Wi-Fi du stade', 'OND-2025-07', 'Maintenance', 'ondalis', '2025-07-01', 24, 3, 'Tacite', 12, 0, 'En cours', 'Préavis', 16800, ''],
  ['CTR-0014', 'Support et abonnements de sécurité PA-3410', 'PAN-SUP-2026', 'Support', 'paloreseller', '2026-04-01', 12, 0, 'Expresse', 0, 2, 'En cours', 'Fin', 19600, ''],
  ['CTR-0015', 'Support du logiciel de billetterie', '', 'Support', 'billetix', '', 0, 0, 'Tacite', 0, 0, 'En cours', '', 9600, 'Fiche créée à la hâte en 2025 : dates à compléter depuis le contrat signé.'],
  ['CTR-0016', 'Abonnements Microsoft (CSP)', 'CSP-DN-2027', 'Abonnement', 'distrinet', '2027-02-01', 12, 0, 'Expresse', 0, 0, 'En cours', 'Fin', 0, 'Microsoft 365 Business Premium et F3, engagement annuel.'],
  ['CTR-0017', 'Abonnement SQL Server Standard (3 ans, CSP)', 'CSP-DN-SQL-24', 'Abonnement', 'distrinet', '2024-04-01', 36, 0, 'Expresse', 0, 0, 'En cours', 'Fin', 0, 'Arrive à échéance le 31/03/2027.'],
  ['CTR-0019', 'Garantie ThinkPad T14 Gen 6, 3 ans sur site', 'DN-W-2027-0012', 'Garantie', 'distrinet', '2027-03-10', 36, 0, 'Jamais', 0, 120, 'En cours', '', 0, 'Garantie constructeur 3 ans, intervention sur site J+1, conservation du disque en cas de remplacement.'],
];
X.CONTRACT_STATES = ['En cours', 'Résiliation envoyée', 'Résilié', 'Expiré'];
X.RENEWALS = ['Jamais', 'Tacite', 'Expresse'];
X.ALERTS = ['', 'Fin', 'Préavis', 'Fin + Préavis'];
X.CONTRACT_TYPES = ['Support', 'Maintenance', 'Abonnement', 'Location', 'Garantie'];
X.BUDGETS = [['BUD-2027-INF', 'Infrastructure 2027', 2027, 312000], ['BUD-2027-PDT', 'Postes de travail 2027', 2027, 168000], ['BUD-2027-LIC', 'Licences et abonnements 2027', 2027, 142000]];
// fiche contractuelle du support Billetix (document fourni, valeurs attendues)
X.BILLETIX = { begin: '2025-09-01', duration: 36, notice: 6, period: 12 };

// ===================================================================== champs des listes et de la recherche (critères)
const supName = id => (X.SUPPLIERS[id] || { name: id || '' }).name;
X.supName = supName;
X.wEnd = ic => (ic && DT.ok(ic.wStart) && +ic.wMonths > 0 ? DT.add(DT.addM(ic.wStart, +ic.wMonths), -1) : '');
const F = (k, t, type, get, opts, edit) => ({ k, t, type, get, opts, edit });
X.FIELDS = {
  Computer: [
    F('name', 'Nom', 'text', a => a.name, null, 'text'),
    F('ent', 'Entité', 'select', a => X.ENTITIES[a.ent] || '', () => Object.values(X.ENTITIES)),
    F('status', 'Statut', 'select', a => a.status || '', () => X.STATUSES, 'status'),
    F('mfr', 'Fabricant', 'text', a => a.mfr),
    F('serial', 'Numéro de série', 'text', a => a.serial, null, 'text'),
    F('inv', 'Numéro d\'inventaire', 'text', a => a.inv, null, 'text'),
    F('type', 'Type', 'select', a => a.type, () => X.TYPES.Computer),
    F('model', 'Modèle', 'text', a => a.model),
    F('os', 'Système d\'exploitation - Nom', 'text', a => a.os),
    F('loc', 'Lieu', 'select', a => a.loc || '', () => X.LOCATIONS, 'loc'),
    F('user', 'Utilisateur', 'text', a => a.user ? X.userName(a.user) : '', null, 'user'),
    F('group', 'Groupe', 'text', a => a.group || '', null, 'text'),
    F('lastInv', 'Dernier inventaire', 'date', a => a.lastInv || ''),
    F('src', 'Source de mise à jour', 'select', a => a.src || '', () => ['Agent GLPI', 'Manuel', 'Équipement non géré converti']),
    F('ic.supplier', 'Informations financières - Fournisseur', 'select', a => supName(a.ic.supplier), () => Object.values(X.SUPPLIERS).map(s => s.name), 'supplier'),
    F('ic.order', 'Informations financières - Numéro de commande', 'text', a => a.ic.order || '', null, 'text'),
    F('ic.bl', 'Informations financières - Bon de livraison', 'text', a => a.ic.bl || '', null, 'text'),
    F('ic.invoice', 'Informations financières - Numéro de facture', 'text', a => a.ic.invoice || '', null, 'text'),
    F('ic.buy', 'Informations financières - Date d\'achat', 'date', a => a.ic.buy || '', null, 'date'),
    F('ic.delivery', 'Informations financières - Date de livraison', 'date', a => a.ic.delivery || '', null, 'date'),
    F('ic.use', 'Informations financières - Date de mise en service', 'date', a => a.ic.use || '', null, 'date'),
    F('ic.value', 'Informations financières - Valeur', 'number', a => a.ic.value != null && a.ic.value !== '' ? a.ic.value : '', null, 'number'),
    F('ic.wStart', 'Informations financières - Date de début de garantie', 'date', a => a.ic.wStart || '', null, 'date'),
    F('ic.wMonths', 'Informations financières - Durée de garantie (mois)', 'number', a => a.ic.wMonths || '', null, 'number'),
    F('ic.wEnd', 'Informations financières - Date de fin de garantie', 'date', a => X.wEnd(a.ic)),
    F('ic.amort', 'Informations financières - Type d\'amortissement', 'select', a => a.ic.amort || '', () => X.AMORT, 'amort'),
    F('ic.amortYears', 'Informations financières - Durée d\'amortissement (années)', 'number', a => a.ic.amortYears || '', null, 'number'),
    F('ic.decom', 'Informations financières - Date de réforme', 'date', a => a.ic.decom || '', null, 'date'),
    F('contract', 'Contrats - Nom', 'text', (a, L) => (a.contracts || []).map(c => (X.q.contract(L, c) || {}).name || c).join(', ')),
    F('comment', 'Commentaires', 'text', a => a.comment || '', null, 'textarea'),
  ],
};
X.FIELDS.Monitor = X.FIELDS.Computer.filter(f => !['os', 'lastInv', 'src'].includes(f.k)).map(f => f.k === 'type' ? F('type', 'Type', 'select', a => a.type, () => X.TYPES.Monitor) : f);
X.FIELDS.NetworkEquipment = X.FIELDS.Monitor.map(f => f.k === 'type' ? F('type', 'Type', 'select', a => a.type, () => X.TYPES.NetworkEquipment) : f);
X.FIELDS.Peripheral = X.FIELDS.Monitor.map(f => f.k === 'type' ? F('type', 'Type', 'select', a => a.type, () => X.TYPES.Peripheral) : f);
X.field = (it, k) => (X.FIELDS[it] || X.FIELDS.Computer).find(f => f.k === k);
X.COLS = { Computer: ['name', 'ent', 'status', 'mfr', 'serial', 'type', 'model', 'os', 'loc', 'user', 'lastInv'], Monitor: ['name', 'ent', 'status', 'mfr', 'serial', 'model', 'loc', 'user'], NetworkEquipment: ['name', 'ent', 'status', 'mfr', 'serial', 'model', 'loc'], Peripheral: ['name', 'ent', 'status', 'mfr', 'serial', 'type', 'model', 'loc'] };
// opérateurs de recherche, libellés de l'interface
X.OPS = {
  text: [['contains', 'contient'], ['notcontains', 'ne contient pas'], ['is', 'est'], ['isnot', 'n\'est pas']],
  select: [['is', 'est'], ['isnot', 'n\'est pas'], ['contains', 'contient']],
  date: [['before', 'avant'], ['after', 'après'], ['is', 'est'], ['contains', 'contient']],
  number: [['is', 'est'], ['lt', 'inférieur à'], ['gt', 'supérieur à']],
};
// dates relatives proposées par la liste déroulante (comme « Il y a 3 mois » dans le vrai produit)
X.RELDATES = [['', 'Date précise…'], ['NOW', 'Maintenant'], ['-30', 'Il y a 30 jours'], ['-90', 'Il y a 90 jours'], ['-180', 'Il y a 6 mois'], ['-365', 'Il y a 1 an'], ['+90', 'Dans 90 jours']];
const relDate = v => { const t = String(v || '').trim(); if (t === 'NOW') return X.TODAY; if (/^[+-]\d+$/.test(t)) return DT.add(X.TODAY, +t); return DT.parse(t); };
X.relDate = relDate;
function critMatch(a, c, it, L) {
  const f = X.field(it, c.f); if (!f) return true; const raw = f.get(a, L); const v = String(raw == null ? '' : raw); const want = c.v == null ? '' : String(c.v);
  let ok;
  if (f.type === 'date' && (c.op === 'before' || c.op === 'after')) { const d = relDate(want); if (!d) return true; ok = !!v && (c.op === 'before' ? v < d : v > d); }
  else if (f.type === 'number' && (c.op === 'lt' || c.op === 'gt')) { const n = parseNum(want); if (isNaN(n) || v === '') ok = false; else ok = c.op === 'lt' ? +v < n : +v > n; }
  else if (c.op === 'is' || c.op === 'isnot') { const eq = f.type === 'date' ? v === (relDate(want) || want) : norm(v) === norm(want); ok = c.op === 'is' ? eq : !eq; }
  else { const has = norm(v).includes(norm(want)); ok = c.op === 'notcontains' ? !has : has; }
  return ok;
}
X.search = function (L, it, crit, o = {}) {
  let rows = L.assets.filter(a => a.it === it && !!a.del === !!o.trash);
  const cs = (crit || []).filter(c => c && c.f);
  if (cs.length) rows = rows.filter(a => { let res = null; for (const c of cs) { const m = critMatch(a, c, it, L); if (res === null) res = c.link === 'AND NOT' || c.link === 'OR NOT' ? !m : m; else if (c.link === 'OR') res = res || m; else if (c.link === 'AND NOT') res = res && !m; else if (c.link === 'OR NOT') res = res || !m; else res = res && m; } return res; });
  if (o.sort) { const f = X.field(it, o.sort); if (f) { const k = a => String(f.get(a, L) || ''); rows = rows.slice().sort((x, y) => { const r = k(x).localeCompare(k(y), 'fr', { numeric: true }); return o.desc ? -r : r; }); } }
  return rows;
};

// ===================================================================== génération déterministe du monde d'Aurora
const ROLE_LOC = { Informatique: 'Siège > Étage 1', Finance: 'Siège > Étage 2', 'Ressources humaines': 'Siège > Étage 2', Direction: 'Siège > Étage 2', Communication: 'Siège > Étage 1', Ventes: 'Siège > Étage 1', Logistique: 'Stade > Local technique', Sportif: 'Stade', 'Exploitation du stade': 'Stade', Médical: 'Stade', Billetterie: 'Stade > Billetterie', Boutique: 'Boutique' };
const FRONT = ['Billetterie', 'Boutique', 'Exploitation du stade'];
const serialOf = (r, pre, len) => pre ? pre + pickS(r, ALNUM, len) : pickS(r, ALNUM, len);
const OEM_SERIAL = 'To be filled by O.E.M.';
const OEM_UUID = '03000200-0400-0500-0006-000700080009';
X.OEM_SERIAL = OEM_SERIAL; X.OEM_UUID = OEM_UUID;
const uuidOf = r => [8, 4, 4, 4, 12].map(n => pickS(r, '0123456789ABCDEF', n)).join('-');
function blankIC() { return { supplier: '', order: '', bl: '', invoice: '', buy: '', delivery: '', use: '', value: '', wStart: '', wMonths: '', amort: '', amortYears: '', decom: '' }; }
function icOf(lot, extra) {
  const delivery = DT.add(lot[5], 18), use = DT.add(lot[5], 30);
  return Object.assign(blankIC(), { supplier: 'distrinet', order: `CMD-${lot[4]}-00${lot[0].slice(1)}`, bl: `BL-DN-${String(lot[4]).slice(2)}${lot[5].slice(5, 7)}-0${lot[0].slice(1)}`, invoice: `FAC-DN-${String(lot[4]).slice(2)}-00${lot[0].slice(1)}7`, buy: lot[5], delivery, use, value: lot[6], wStart: delivery, wMonths: 36, amort: 'Linéaire', amortYears: 3 }, extra || {});
}
// postes « stables » (hors cas particuliers) sur lesquels sont réparties les installations remarquables
const SPECIAL_LT = new Set([8, 11, 19, 24, 36, 41, 47, 55, 88, 104, 119, 131, 142, 163, 172, 177, 207]);
function base() {
  const users = mkUsers(); const r = rng(1789); const A = []; let id = 0;
  const push = o => { o.id = ++id; o.del = false; o.h = o.h || []; o.contracts = o.contracts || []; o.ic = o.ic || blankIC(); o.sw = o.sw || ''; A.push(o); return o; };
  const userOf = login => users.find(u => u.login === login);
  // ---------------- serveurs physiques
  for (const [name, type, mfr, model, serial, sockets, cores, os] of HOSTS) push({ it: 'Computer', name, ent: 'aurora', status: 'En service', type, mfr, model, serial, inv: 'AUR-SRV-' + name.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-5), uuid: uuidOf(r), os, loc: 'Siège > Salle serveurs', user: '', group: 'Infrastructure', lastInv: '2027-03-15', src: 'Agent GLPI', sockets, cores,
    ic: Object.assign(blankIC(), { supplier: 'serveo', order: name === 'SRV-BACKUP01' ? 'CMD-2025-0031' : 'CMD-2022-0007', buy: name === 'SRV-BACKUP01' ? '2025-01-20' : '2022-03-01', delivery: name === 'SRV-BACKUP01' ? '2025-02-12' : '2022-03-22', use: name === 'SRV-BACKUP01' ? '2025-03-03' : '2022-04-04', value: name === 'SRV-BACKUP01' ? 9800 : 14500, wStart: name === 'SRV-BACKUP01' ? '2025-02-12' : '2022-03-22', wMonths: name === 'SRV-BACKUP01' ? 12 : 36, amort: 'Linéaire', amortYears: 5 }),
    contracts: name === 'SRV-BACKUP01' ? [] : ['CTR-0004'], sw: name === 'SRV-BACKUP01' ? 'agent' : '', mdm: null, ad: name === 'SRV-BACKUP01' ? '2027-03-15' : null });
  // ---------------- machines virtuelles
  for (const [name, os, vcpu, host, sqlEd, sqlVer, role, cpuPeak] of VMS) push({ it: 'Computer', name, ent: 'aurora', status: 'En service', type: 'Machine virtuelle', mfr: 'VMware, Inc.', model: 'VMware20,1', serial: 'VMware-42 ' + pickS(r, '0123456789abcdef', 2) + ' ' + pickS(r, '0123456789abcdef', 2) + ' ' + pickS(r, '0123456789abcdef', 2) + ' ' + pickS(r, '0123456789abcdef', 2), inv: '', uuid: uuidOf(r), os, loc: 'Siège > Salle serveurs', user: '', group: 'Infrastructure', lastInv: '2027-03-15', src: 'Agent GLPI', vcpu, host, sql: sqlEd ? { ed: sqlEd, ver: sqlVer } : null, role, cpuPeak,
    sw: ['agent', sqlEd && (sqlVer === '2019' ? 'sql19' : 'sql'), (name === 'SRV-ERP01' || name === 'SRV-BI01') && 'ssms', /Windows/.test(os) && 'vcr'].filter(Boolean).join(','), mdm: null, ad: /Windows/.test(os) ? '2027-03-15' : null });
  // ---------------- postes portables par lots
  const pool = users.filter(u => !FRONT.includes(u.dept) && !u.arrival && !X.LEAVERS.includes(u.login) && u.login !== 'resp.infra');
  const wave = new Set(X.WAVE1.map(w => w[0])); const free = pool.filter(u => !wave.has(u.login)); let ui = 0;
  const L0 = { wave1Old: {}, newSerials: [] };
  let num = 0;
  for (const lot of LOTS) {
    const [key, mfr, model, type, year, buy, value, n, pre, len] = lot;
    for (let k = 0; k < n; k++) {
      num++; if (num === 219) num++;
      const name = 'AUR-LT-' + String(num).padStart(4, '0');
      const a = { it: 'Computer', name, ent: 'aurora', status: 'En service', type, mfr, model, serial: serialOf(r, pre, len), inv: `AUR-PC-${year}-${String(k + 1).padStart(3, '0')}`, uuid: uuidOf(r), os: 'Windows 11 Professionnel', loc: '', user: '', group: '', lastInv: DT.add('2027-03-01', Math.floor(r() * 15)), src: 'Agent GLPI', ic: icOf(lot), lot: key, sw: '', mdm: null, ad: null };
      a.mdm = DT.add(a.lastInv, Math.floor(r() * 3)); a.ad = DT.add(a.lastInv, -Math.floor(r() * 2));
      if (a.mdm > X.TODAY) a.mdm = X.TODAY;
      if (key === 'L21' && k < 6) { const login = X.WAVE1[k][0]; a.user = login; L0.wave1Old[login] = null; a._wave = login; }
      else if (key === 'L21' && [8, 11, 19, 24, 36, 41, 47, 55].includes(num)) { a.status = 'En attente d\'effacement'; a.loc = 'Siège > Stock IT'; a.lastInv = DT.add('2026-11-02', num); a.mdm = null; a.ad = DT.add('2026-10-20', num); }
      else if (key === 'L25' && k >= 30) { a.status = 'En stock'; a.loc = 'Siège > Stock IT'; }
      else if (key === 'L22' && k >= 67) { a.status = 'En prêt'; a.loc = 'Siège > Stock IT'; a.group = 'Pool de prêt'; }
      else if (key === 'L24' && k >= 48) { a.status = 'En réparation'; a.loc = 'Siège > Stock IT'; a.comment = 'Clavier défectueux, intervention constructeur demandée.'; }
      else if (key === 'L23' && k >= 48) { a.ent = 'fondation'; a.loc = 'Fondation (bureaux du stade)'; a.user = ''; a.group = 'Fondation'; a.inv = `FDA-PC-${year}-${String(k - 47).padStart(2, '0')}`; }
      else { const u = free[ui++ % free.length]; a.user = u.login; }
      if (a.user && !a.loc) a.loc = ROLE_LOC[(userOf(a.user) || {}).dept] || 'Siège';
      if (!a.loc) a.loc = 'Siège';
      // logiciels de base
      const sw = ['m365', 'edge', 'chrome', 'zip', 'acro', 'vcr', 'vcr86', 'agent'];
      if (r() < 0.4) sw.push('ff'); if (r() < 0.3) sw.push('vlc'); if (r() < 0.2) sw.push('vcr13');
      if ((userOf(a.user) || {}).dept === 'Informatique') sw.push('npp');
      a.sw = sw.join(',');
      push(a); if (a._wave) { L0.wave1Old[a._wave] = a.id; delete a._wave; }
    }
  }
  const byName = n => A.find(a => a.name === n && !a.del);
  // ---------------- cas particuliers du rapprochement (mission 1)
  const ghost = [['AUR-LT-0088', '2026-08-21', 'pascal.huet'], ['AUR-LT-0131', '2026-11-02', null], ['AUR-LT-0163', '2026-09-14', null], ['AUR-LT-0172', '2026-12-01', null]];
  for (const [n, d, u] of ghost) { const a = byName(n); a.lastInv = d; a.mdm = null; a.ad = DT.add(d, 6); if (u) { a.user = u; a.loc = 'Boutique'; } }
  { const a = byName('AUR-LT-0119'); a.lastInv = '2026-10-02'; a.mdm = '2027-03-14'; a.ad = '2027-03-13'; a.comment = ''; }
  { const a = byName('AUR-LT-0104'); a.comment = 'Poste de démonstration pour la visite de l\'outil.'; }
  const dupOf = (n, created, last, newName) => {
    const a = byName(n); a.lastInv = n === 'AUR-LT-0177' ? '2027-01-11' : n === 'AUR-LT-0142' ? '2026-11-18' : '2026-12-02'; a.mdm = null;
    const b = push({ it: 'Computer', name: newName, ent: 'aurora', status: '', type: a.type, mfr: a.mfr, model: a.model, serial: a.serial, inv: '', uuid: a.uuid, os: a.os, loc: '', user: '', group: '', lastInv: last, src: 'Agent GLPI', sw: a.sw, mdm: last, ad: last, created, dupOf: a.id });
    b.h.push({ d: created, by: 'Agent GLPI', f: 'Création', o: '', n: 'Ajout de l\'élément par l\'inventaire' });
    return [a.id, b.id];
  };
  // ---------------- postes fixes partagés : billetterie (12) et boutique (8)
  const desk = (name, loc, group, k) => push({ it: 'Computer', name, ent: 'aurora', status: 'En service', type: 'Fixe', mfr: 'Dell Inc.', model: 'OptiPlex 7010 Micro', serial: serialOf(r, '', 7), inv: `AUR-PF-2023-${String(k).padStart(3, '0')}`, uuid: uuidOf(r), os: 'Windows 11 Entreprise LTSC 2024', loc, user: '', group, lastInv: DT.add('2027-03-05', k % 10), src: 'Agent GLPI', ic: icOf(['F23', 'Dell Inc.', '', '', 2023, '2023-08-21', 640], { order: 'CMD-2023-0019' }), sw: ['edge', 'acro', 'vcr', 'agent', loc === 'Boutique' ? '' : 'bil'].filter(Boolean).join(','), mdm: DT.add('2027-03-08', k % 7), ad: DT.add('2027-03-06', k % 8) });
  for (let k = 1; k <= 12; k++) desk('AUR-BIL-' + p2(k), 'Stade > Billetterie', 'Billetterie', k);
  for (let k = 1; k <= 8; k++) desk('AUR-BTQ-' + p2(k), 'Boutique', 'Boutique', 12 + k);
  for (const n of ['AUR-BIL-09', 'AUR-BIL-11']) { const a = byName(n); a.serial = OEM_SERIAL; a.uuid = OEM_UUID; a.comment = 'Carte mère remplacée en décembre 2026 (numéro de série non programmé par le réparateur).'; }
  const DUPS = [dupOf('AUR-LT-0142', '2027-02-03', '2027-03-14', 'DESKTOP-7Q2M4TR'), dupOf('AUR-LT-0177', '2027-01-12', '2027-03-12', 'AUR-LT-0177'), dupOf('AUR-BIL-04', '2027-01-20', '2027-03-13', 'AUR-BIL-04')];
  // ---------------- nouveau lot : 118 ThinkPad T14 Gen 6 remontés par l'agent (préparés par Distrinet), 2 absents
  const NL = X.NEWLOT;
  for (let k = 0; k < NL.n; k++) {
    let serial = 'PF5' + pickS(r, ALNUM, 5); if (k === 37) serial = X.NEWLOT_MISSING.rma; if (k === 81) serial = X.NEWLOT_MISSING.stock;
    L0.newSerials.push(serial);
    if (k === 37 || k === 81) continue;
    const nm = 'AUR-LT-' + String(301 + L0.newSerials.filter(s => s !== X.NEWLOT_MISSING.rma && s !== X.NEWLOT_MISSING.stock).length - 1).padStart(4, '0');
    push({ it: 'Computer', name: nm, ent: 'aurora', status: '', type: 'Portable', mfr: NL.mfr, model: NL.model, serial, inv: 'AUR-PC-2027-' + String(k + 1).padStart(3, '0'), uuid: uuidOf(r), os: 'Windows 11 Professionnel', loc: '', user: '', group: '', lastInv: DT.add('2027-03-11', k % 2), src: 'Agent GLPI', sw: 'm365,edge,chrome,zip,acro,vcr,vcr86,agent', mdm: '2027-03-12', ad: '2027-03-12', lot: 'L27' });
  }
  // ---------------- moniteurs, matériels réseau, périphériques
  for (let k = 1; k <= 24; k++) push({ it: 'Monitor', name: 'ECR-' + String(k).padStart(3, '0'), ent: 'aurora', status: k > 20 ? 'En stock' : 'En service', type: k % 4 ? 'Écran 24 pouces' : 'Écran 27 pouces', mfr: k % 3 ? 'Dell Inc.' : 'LENOVO', model: k % 3 ? 'P2425H' : 'ThinkVision T24i-30', serial: serialOf(r, 'CN0', 6), inv: 'AUR-EC-' + String(k).padStart(3, '0'), loc: k > 20 ? 'Siège > Stock IT' : 'Siège > Étage 1', user: '', group: '', ic: Object.assign(blankIC(), { supplier: 'distrinet', buy: '2024-10-07', value: 165, wStart: '2024-10-25', wMonths: 36 }) });
  for (const [name, type, mfr, model, loc] of [['fw01', 'Pare-feu', 'Palo Alto Networks', 'PA-3410', 'Siège > Salle serveurs'], ['fw02', 'Pare-feu', 'Palo Alto Networks', 'PA-3410', 'Siège > Salle serveurs'], ['SW-CORE-01', 'Commutateur', 'Cisco', 'C9300-48P', 'Siège > Salle serveurs'], ['SW-CORE-02', 'Commutateur', 'Cisco', 'C9300-48P', 'Siège > Salle serveurs'], ['WLC-01', 'Borne Wi-Fi', 'Cisco', 'C9800-L', 'Stade > Local technique']])
    push({ it: 'NetworkEquipment', name, ent: 'aurora', status: 'En service', type, mfr, model, serial: serialOf(r, 'FX', 9), inv: '', loc, user: '', group: 'Réseau', contracts: /fw/.test(name) ? ['CTR-0014'] : [], ic: Object.assign(blankIC(), { supplier: /fw/.test(name) ? 'paloreseller' : 'distrinet', buy: /fw/.test(name) ? '2024-02-12' : '2019-05-20', wStart: /fw/.test(name) ? '2024-03-01' : '2019-06-01', wMonths: /fw/.test(name) ? 12 : 60 }) });
  push({ it: 'Peripheral', name: 'SAN-01', ent: 'aurora', status: 'En service', type: 'Baie de stockage', mfr: 'Serveo', model: 'Baie SAN 24 disques', serial: 'SV2B9Q1', inv: 'AUR-SAN-01', loc: 'Siège > Salle serveurs', user: '', group: 'Infrastructure', contracts: ['CTR-0004'], ic: Object.assign(blankIC(), { supplier: 'serveo', buy: '2022-09-15', value: 60000, wStart: '2022-10-01', wMonths: 60, amort: 'Linéaire', amortYears: 5 }) });
  for (const k of [1, 2]) push({ it: 'Peripheral', name: 'OND-0' + k, ent: 'aurora', status: 'En service', type: 'Onduleur', mfr: 'Eaton', model: '9PX 6000i', serial: serialOf(r, 'G', 9), inv: 'AUR-OND-0' + k, loc: 'Siège > Salle serveurs', user: '', group: 'Infrastructure', contracts: ['CTR-0007'], ic: Object.assign(blankIC(), { supplier: 'electra', buy: '2024-05-14', value: 4200 }) });

  // ---------------- installations remarquables, réparties sur les postes stables (lots 2023 à 2025, Aurora SAS, en service)
  const stable = A.filter(a => a.it === 'Computer' && a.type === 'Portable' && ['L23', 'L24', 'L25'].includes(a.lot) && a.ent === 'aurora' && a.status === 'En service' && !SPECIAL_LT.has(+a.name.slice(-4)));
  const take = (from, n, key) => { const out = []; for (let k = 0; k < n; k++) { const a = stable[(from + k * 3) % stable.length]; if (a.sw.split(',').includes(key)) continue; a.sw += ',' + key; out.push(a.id); } return out; };
  const VIS = { fr: take(0, 18, 'visfr'), en: take(55, 12, 'visen'), p2: take(1, 11, 'visp2') };
  take(2, 14, 'j8'); take(40, 5, 'j8b'); take(20, 4, 'jdk17'); take(5, 9, 'tem'); take(61, 3, 'msjdk');
  take(8, 12, 'rar'); take(14, 3, 'any'); take(25, 5, 'drop'); take(31, 7, 'zoom');

  // ---------------- équipements non gérés (découverte réseau)
  const unmanaged = [
    { id: 1, name: 'AUR-LT-0219', ip: '10.20.20.87', mac: 'a4:c3:f0:5e:21:9b', mfr: 'LENOVO', kind: 'Ordinateur (empreinte Windows, port 445 ouvert)', seen: '2027-03-14', src: 'Découverte réseau (SNMP et NetBIOS)', done: null },
    { id: 2, name: 'PC-PERSO-HUGO', ip: '10.20.20.143', mac: '3c:7c:3f:a8:90:12', mfr: 'ASUSTeK COMPUTER INC.', kind: 'Ordinateur (empreinte Windows, nom hors convention)', seen: '2027-03-12', src: 'Découverte réseau (SNMP et NetBIOS)', done: null },
    { id: 3, name: 'NPI3F2A1B', ip: '10.20.40.15', mac: '00:68:eb:3f:2a:1b', mfr: 'HP', kind: 'Imprimante (HP LaserJet M507)', seen: '2027-03-15', src: 'Découverte réseau (SNMP)', done: null },
  ];
  // ---------------- licences et affectations
  const lics = LICS.map(([id, sw, name, type, metric, qty, buy, expire, supplier, ent, over, comment]) => ({ id, sw, name, type, metric, qty, buy, expire, supplier, ent, allowOver: !!over, comment, items: [], users: [], docs: [] }));
  const lic = id => lics.find(l => l.id === id);
  lic('LIC-002').items = A.filter(a => /^esx0/.test(a.name)).map(a => a.id);
  lic('LIC-001').items = A.filter(a => ['SRV-ERP01', 'SRV-VENTE01'].includes(a.name)).map(a => a.id);
  lic('LIC-004').items = VIS.fr.concat(VIS.en).slice(0, 26).concat(VIS.p2.slice(0, 4));
  const acro = A.filter(a => a.it === 'Computer' && a.type === 'Portable' && a.status === 'En service' && a.ent === 'aurora' && a.lot === 'L23').slice(0, 22).map(a => a.id);
  lic('LIC-007').items = acro.concat([byName('AUR-LT-0011').id, byName('AUR-LT-0036').id, L0.wave1Old['thomas.martin']]);
  lic('LIC-008').items = A.filter(a => /^esx0/.test(a.name)).map(a => a.id);
  const office = users.filter(u => !FRONT.includes(u.dept) && !u.arrival && (!X.LEAVERS.includes(u.login) || X.LEAVERS_LIC.includes(u.login)));
  lic('LIC-005').users = office.slice(0, 268).map(u => u.login);
  lic('LIC-006').users = users.filter(u => FRONT.includes(u.dept) && !u.arrival && !X.LEAVERS.includes(u.login)).slice(0, 96).map(u => u.login);
  // ---------------- documents (Gestion > Documents)
  const docs = [];
  const doc = (id, name, cat, date, body, links) => { docs.push({ id, name, cat, date, body, links: links || [], file: name.replace(/[^\w.-]+/g, '_').slice(0, 48) + '.pdf', by: 'Import' }); };
  const missing = X.NEWLOT_MISSING;
  doc('DOC-101', 'Bon de livraison BL-DN-270310-044 (120 ThinkPad T14 Gen 6)', 'Bon de livraison', '2027-03-10', { kind: 'bl', serials: L0.newSerials.slice(), note: `Livraison en 6 palettes. Réserve à la réception : colis contenant le n° ${missing.rma} endommagé (écran fêlé), retour au constructeur demandé (RMA). Le poste ${missing.stock} n'a pas été préparé (carton non ouvert).` });
  doc('DOC-102', 'Plan de déploiement : vague 1 (billetterie, ventes, direction)', 'Procédure', '2027-03-12', { kind: 'wave', rows: X.WAVE1.slice(), note: 'Remise des nouveaux postes le lundi 15 mars. Les anciens postes (ThinkPad T14 Gen 2 de 2021) reviennent au stock IT, en attente d\'effacement par Recyclea.' });
  doc('DOC-103', 'Facture FAC-DN-27-01877 (120 ThinkPad T14 Gen 6)', 'Preuve d\'achat', '2027-03-11', { kind: 'invoice', lines: [['ThinkPad T14 Gen 6 (garantie 3 ans sur site incluse)', 120, 1050]], note: 'Commande CMD-2027-0012 du 15/01/2027.' });
  doc('DOC-110', 'Avenant n° 2 au contrat SRV-SUP-2025-117', 'Avenant', '2027-03-08', { kind: 'text', text: 'À compter du 1er avril 2027, le contrat de support matériel (4 h, 24×7) couvre en outre le serveur SRV-BACKUP01 (n° de série SV9M3C8). Le nombre d\'équipements couverts passe de 4 à 5. Redevance annuelle portée de 18 400 € HT à 20 500 € HT.' });
  doc('DOC-111', 'Contrat Billetix : support et maintenance (exemplaire signé)', 'Contrat', '2025-08-28', { kind: 'text', text: 'Article 4 : le contrat prend effet le 1er septembre 2025 pour une durée initiale de 36 mois. Article 5 : à l\'issue de la période initiale, il se renouvelle par tacite reconduction par périodes successives de 12 mois, sauf dénonciation par l\'une des parties par lettre recommandée avec accusé de réception au moins 6 mois avant l\'échéance. Redevance annuelle : 9 600 € HT.' });
  doc('DOC-120', 'Certificat d\'effacement Recyclea : enlèvement du 12/03/2027', 'Certificat d\'effacement', '2027-03-13', { kind: 'erase', serials: [] });
  doc('DOC-121', 'Certificat de destruction : SSD retiré du poste AUR-LT-0041', 'Certificat de destruction', '2027-03-13', { kind: 'text', text: '' });
  doc('DOC-122', 'Bordereau de suivi DEEE n° RC-2027-0311', 'Bordereau DEEE', '2027-03-12', { kind: 'text', text: 'Enlèvement de 12 ordinateurs portables par Recyclea, entreprise adaptée agréée, pour reconditionnement ou recyclage dans la filière DEEE professionnelle. Le bordereau vaut preuve de remise à un opérateur habilité.' });
  doc('DOC-123', 'Attestations de cession à des salariés (mars 2027)', 'Attestation de cession', '2027-03-15', { kind: 'cession', rows: [] });
  doc('DOC-130', 'Facture FAC-DN-24-00412 : SQL Server Standard 2 cœurs × 8, abonnement 3 ans', 'Preuve d\'achat', '2024-04-02', { kind: 'invoice', lines: [['SQL Server Standard, pack de 2 cœurs, abonnement 3 ans (CSP)', 8, 3972]], note: 'Période du 01/04/2024 au 31/03/2027.' });
  doc('DOC-131', 'Facture FAC-DN-25-00187 : Windows Server 2025 Datacenter 16 cœurs × 6', 'Preuve d\'achat', '2025-02-10', { kind: 'invoice', lines: [['Windows Server 2025 Datacenter, pack de 16 cœurs (licence perpétuelle)', 6, 5980]], note: '' });
  doc('DOC-132', 'Facture FAC-DN-20-00933 : Windows Server 2019 CAL utilisateur × 200', 'Preuve d\'achat', '2020-06-15', { kind: 'invoice', lines: [['Windows Server 2019 CAL utilisateur', 200, 38]], note: '' });
  doc('DOC-133', 'Facture FAC-DN-21-01402 : Windows Server 2019 CAL utilisateur × 130', 'Preuve d\'achat', '2021-03-09', { kind: 'invoice', lines: [['Windows Server 2019 CAL utilisateur', 130, 38]], note: '' });
  doc('DOC-134', 'Devis DEV-DN-27-0093 : Windows Server 2025 CAL', 'Devis', '2027-02-22', { kind: 'invoice', lines: [['Windows Server 2025 CAL utilisateur', 320, 44], ['Windows Server 2025 CAL appareil', 20, 41]], note: 'Devis non signé, valable 30 jours.' });
  doc('DOC-135', 'Relevé des abonnements CSP au 10/03/2027', 'Preuve d\'achat', '2027-03-10', { kind: 'text', text: 'Abonnements actifs : SQL Server Standard 2 cœurs × 8 (fin 31/03/2027) ; Microsoft 365 Business Premium × 269 et Microsoft 365 F3 × 100 (fin 31/01/2028).' });
  doc('DOC-136', 'Notification d\'audit de licences Microsoft (cabinet mandaté)', 'Courrier', '2027-03-12', { kind: 'text', text: 'Objet : vérification de l\'utilisation des logiciels Microsoft. Périmètre : Aurora SAS (les autres entités juridiques ne sont pas concernées). Produits : SQL Server, Windows Server et licences d\'accès client (CAL) Windows Server. Réunion de lancement et désignation d\'un interlocuteur unique au plus tard le 12/04/2027. Les données transmises seront couvertes par un accord de confidentialité.' });
  doc('DOC-137', 'Facture FAC-DN-22-00211 : Visio LTSC Professionnel 2021 × 30', 'Preuve d\'achat', '2022-02-01', { kind: 'invoice', lines: [['Visio LTSC Professionnel 2021 (volume)', 30, 545]], note: '' });
  doc('DOC-150', 'Politique de gestion du parc (version 3)', 'Procédure', '2026-11-30', { kind: 'text', text: 'Statuts autorisés, inventaire par l\'agent sur tout poste et serveur, revue mensuelle des postes sans remontée depuis plus de 90 jours, sortie de parc uniquement sur certificat d\'effacement ou de destruction rattaché à la fiche, cession aux salariés au prix forfaitaire de 50 € TTC pour un poste de plus de 5 ans.' });
  const D = id => docs.find(d => d.id === id);
  D('DOC-130').links = [{ t: 'License', id: 'LIC-001' }]; D('DOC-131').links = [{ t: 'License', id: 'LIC-002' }];
  D('DOC-134').links = [{ t: 'License', id: 'LIC-003' }]; D('DOC-137').links = [{ t: 'License', id: 'LIC-004' }];
  // ---------------- tickets existants : arrivées annoncées par les RH
  const tickets = HIRES.map(([login, name, dept, arrival], k) => ({ id: 2410 + k, type: 'Demande', title: `Arrivée de ${name} (${dept}) le ${DT.fr(arrival)} : poste et compte Microsoft 365 Business Premium`, content: `Merci de préparer un poste et d'attribuer une licence Microsoft 365 Business Premium à ${name} (identifiant ${login}).`, cat: 'Arrivée d\'un collaborateur', status: 'Nouveau', date: DT.add('2027-03-08', k % 4), by: 'lea.martin', items: [] }));
  tickets.push({ id: 2402, type: 'Incident', title: 'Imprimante du 2e étage : bourrage papier récurrent', content: '', cat: 'Impression', status: 'En cours (attribué)', date: '2027-03-11', by: 'hugo.bernard', items: [] });
  // ---------------- dictionnaire des logiciels (règles existantes, déjà rejouées)
  const dict = [
    { id: 1, name: 'Visio (toutes versions)', active: true, cond: 'AND', crit: [{ f: 'name', op: 'contains', v: 'Visio' }], act: { name: 'Microsoft Visio', publisher: 'Microsoft Corporation', ignore: false }, by: 'hugo.bernard', date: '2024-03-04' },
    { id: 2, name: 'Firefox', active: true, cond: 'AND', crit: [{ f: 'name', op: 'contains', v: 'Mozilla Firefox' }], act: { name: 'Mozilla Firefox', publisher: 'Mozilla', ignore: false }, by: 'hugo.bernard', date: '2024-03-04' },
    { id: 3, name: '7-Zip', active: true, cond: 'AND', crit: [{ f: 'name', op: 'contains', v: '7-Zip' }], act: { name: '7-Zip', publisher: 'Igor Pavlov', ignore: false }, by: 'hugo.bernard', date: '2024-03-04' },
  ];
  // ---------------- règles d'import et de liaison des équipements
  const rules = [
    { id: 1, name: 'Computer constraint (name)', active: true, desc: 'Refuse l\'import d\'un ordinateur sans nom.', kind: 'name' },
    { id: 2, name: 'Computer update (by serial + uuid)', active: false, desc: 'Met à jour la fiche existante dont le numéro de série et l\'UUID correspondent.', kind: 'serialuuid', off: 'Désactivée le 08/01/2027 par Ondalis après une fusion erronée de deux postes de billetterie.' },
    { id: 3, name: 'Computer update (by serial)', active: false, desc: 'Met à jour la fiche existante dont le numéro de série correspond.', kind: 'serial', off: 'Désactivée le 08/01/2027 par Ondalis (même incident).' },
    { id: 4, name: 'Computer update (by uuid)', active: false, desc: 'Met à jour la fiche existante dont l\'UUID correspond.', kind: 'uuid', off: 'Désactivée le 08/01/2027 par Ondalis (même incident).' },
    { id: 5, name: 'Computer update (by mac)', active: true, desc: 'Met à jour la fiche existante dont une adresse MAC correspond.', kind: 'mac' },
    { id: 6, name: 'Computer import (by name)', active: true, desc: 'Crée une nouvelle fiche si aucune règle de mise à jour ne s\'est appliquée.', kind: 'import' },
    { id: 7, name: 'Computer import denied', active: true, desc: 'Dernière règle : refuse tout le reste.', kind: 'deny' },
  ];
  const contracts = CONTRACTS.map(([id, name, num, type, supplier, begin, duration, notice, renewal, period, maxItems, status, alert, annual, comment]) => ({ id, name, num, type, supplier, begin, duration, notice, renewal, period, maxItems, status, alert, annual, comment, costs: [], docs: [] }));
  contracts.find(c => c.id === 'CTR-0007').costs = [{ id: 1, name: 'Redevance 2024-2027', begin: '2024-06-01', end: '2027-05-31', value: 7200, budget: '' }];
  contracts.find(c => c.id === 'CTR-0004').costs = [{ id: 2, name: 'Redevance 2025-2027', begin: '2025-01-01', end: '2027-12-31', value: 55200, budget: '' }];
  const L = {
    v: 1, id: 'lab', n: 1, today: X.TODAY, me: 'resp.infra',
    seq: { item: id, doc: 200, ticket: 2420, change: 318, project: 4, cost: 10, dict: 10, report: 1 },
    assets: A, unmanaged, users, lics, contracts, docs, tickets, changes: [], projects: [], dict, dictApplied: clone(dict), swMeta: {},
    rules, blacklist: [{ type: 'Adresse MAC', value: '00:00:00:00:00:00' }, { type: 'Numéro de série', value: 'Default string' }],
    inv: { pending: DUPS.map(([oldId, newId]) => ({ oldId, newId, done: false })), misMerge: false },
    elp: { rows: {}, cal: {}, frozen: null, docId: null }, auditExports: [], reports: [],
    meta: { wave1Old: L0.wave1Old, newSerials: L0.newSerials, dups: DUPS, vis: VIS },
    ops: [], seen: {}, log: [], ui: { route: 'home' },
  };
  // certificats de la mission 4 : 13 numéros (dont une faute de frappe sur AUR-LT-0024), cessions de deux anciens postes de la vague 1
  const pre = ['AUR-LT-0008', 'AUR-LT-0011', 'AUR-LT-0019', 'AUR-LT-0024', 'AUR-LT-0036', 'AUR-LT-0047', 'AUR-LT-0055'].map(n => byName(n));
  const typo = s => s.slice(0, -1) + (s.slice(-1) === 'K' ? 'X' : 'K');
  D('DOC-120').body.serials = pre.map(a => a.name === 'AUR-LT-0024' ? typo(a.serial) : a.serial).concat(Object.values(L0.wave1Old).map(i => A.find(a => a.id === i).serial));
  D('DOC-121').body.text = `Destruction physique par broyage, le 13/03/2027, du SSD retiré du poste AUR-LT-0041 (n° de série du poste ${byName('AUR-LT-0041').serial}), conservé depuis sa panne dans l'armoire forte du service informatique. Le poste lui-même ne contient plus aucun support de stockage.`;
  D('DOC-123').body.rows = [['ines.morel', A.find(a => a.id === L0.wave1Old['ines.morel']).serial, 50], ['olivier.masson', A.find(a => a.id === L0.wave1Old['olivier.masson']).serial, 50]];
  return L;
}
X.base = base;

// ===================================================================== lectures
const Q = X.q = {
  asset: (L, id) => L.assets.find(a => a.id === +id),
  byName: (L, n, it) => L.assets.find(a => a.name === n && !a.del && (!it || a.it === it)),
  allByName: (L, n) => L.assets.filter(a => a.name === n),
  bySerial: (L, s) => L.assets.filter(a => a.serial === s && !a.del),
  contract: (L, id) => L.contracts.find(c => c.id === id),
  lic: (L, id) => L.lics.find(l => l.id === id),
  doc: (L, id) => L.docs.find(d => d.id === id),
  user: (L, login) => L.users.find(u => u.login === login),
  ticket: (L, id) => L.tickets.find(t => t.id === +id),
  change: (L, id) => L.changes.find(c => c.id === +id),
  project: (L, id) => L.projects.find(p => p.id === +id),
  unmanaged: (L, id) => L.unmanaged.find(u => u.id === +id),
  docsOf: (L, t, id) => L.docs.filter(d => d.links.some(k => k.t === t && String(k.id) === String(id))),
  contractsOf: (L, a) => (a.contracts || []).map(c => Q.contract(L, c)).filter(Boolean),
  itemsOfContract: (L, cid) => L.assets.filter(a => !a.del && (a.contracts || []).includes(cid)),
  licsOfAsset: (L, a) => L.lics.filter(l => l.items.includes(a.id)),
  ticketsOf: (L, t, id) => L.tickets.filter(k => k.items.some(i => i.t === t && String(i.id) === String(id))),
  changesOf: (L, t, id) => L.changes.filter(k => k.items.some(i => i.t === t && String(i.id) === String(id))),
};
let USERMAP = null;
X.userName = login => { if (!login) return ''; if (login === 'resp.infra') return 'Responsable infrastructure (toi)'; const p = X.PEOPLE[login]; if (p) return p[0]; return USERMAP && USERMAP[login] ? USERMAP[login] : login; };

// ===================================================================== logiciels : dictionnaire et catalogue
function ruleMatch(rule, raw) {
  const test = c => { const v = c.f === 'publisher' ? raw[1] : raw[0]; const w = String(c.v || ''); if (!w) return false;
    if (c.op === 'is') return norm(v) === norm(w); if (c.op === 'starts') return norm(v).startsWith(norm(w)); if (c.op === 'notcontains') return !norm(v).includes(norm(w));
    if (c.op === 'regex') { try { return new RegExp(w, 'i').test(v); } catch (e) { return false; } }
    return norm(v).includes(norm(w)); };
  const cs = rule.crit || []; if (!cs.length) return false;
  return rule.cond === 'OR' ? cs.some(test) : cs.every(test);
}
X.ruleMatch = ruleMatch;
// application du dictionnaire (première règle active qui correspond, dans l'ordre)
X.normalize = function (rules, key) {
  const raw = X.RAW[key]; if (!raw) return null;
  for (const r of rules) { if (!r.active) continue; if (ruleMatch(r, raw)) { if (r.act.ignore) return { ignore: true, rule: r.id }; return { name: r.act.name || raw[0], publisher: r.act.publisher || raw[1], version: raw[2], rule: r.id }; } }
  return { name: raw[0], publisher: raw[1], version: raw[2], rule: null };
};
X.installs = function (L, rules) {
  const R = rules || L.dictApplied; const cache = {}; const out = [];
  for (const a of L.assets) { if (a.del || a.it !== 'Computer' || !a.sw) continue; for (const k of a.sw.split(',')) { if (!k) continue; const n = cache[k] || (cache[k] = X.normalize(R, k)); if (!n || n.ignore) continue; out.push({ a: a.id, key: k, name: n.name, publisher: n.publisher, version: n.version }); } }
  return out;
};
X.catalog = function (L, rules) {
  const by = {};
  for (const i of X.installs(L, rules)) { const s = by[i.name] || (by[i.name] = { name: i.name, publisher: i.publisher, versions: {}, n: 0, assets: [] }); s.n++; s.assets.push(i.a); s.versions[i.version] = (s.versions[i.version] || 0) + 1; }
  return Object.values(by).map(s => Object.assign(s, { cat: (L.swMeta[s.name] || {}).cat || '', lics: L.lics.filter(l => l.sw === s.name) })).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
};
X.swInstalls = (L, name) => X.installs(L).filter(i => i.name === name);
X.SW_CATS = ['Catalogue : autorisé', 'Catalogue : sous licence', 'Interdit', 'Composant système'];

// ===================================================================== contrats : échéances, préavis, couverture
X.contractInfo = function (L, c) {
  const today = L.today; const o = { end: '', curEnd: '', deadline: '', renewed: 0, lvl: 'ok', state: '', missing: false };
  if (!DT.ok(c.begin) || !(+c.duration > 0)) { o.missing = true; o.lvl = 'warn'; o.state = 'Dates incomplètes : aucune échéance ni alerte possible'; return o; }
  o.end = DT.add(DT.addM(c.begin, +c.duration), -1); let cur = o.end;
  if (c.renewal === 'Tacite' && +c.period > 0 && c.status === 'En cours') { while (cur < today) { cur = DT.add(DT.addM(DT.add(cur, 1), +c.period), -1); o.renewed++; } }
  o.curEnd = cur;
  if (+c.notice > 0) o.deadline = DT.add(DT.addM(DT.add(cur, 1), -(+c.notice)), -1);
  if (c.status === 'Résilié' || c.status === 'Expiré') { o.lvl = 'done'; o.state = c.status; return o; }
  if (c.status === 'Résiliation envoyée') { o.lvl = 'done'; o.state = 'Résiliation envoyée : fin au ' + DT.fr(cur); return o; }
  if (cur < today) { o.lvl = 'ko'; o.state = 'Échu le ' + DT.fr(cur); return o; }
  if (c.renewal === 'Tacite' && o.deadline) {
    if (o.deadline < today) { o.lvl = 'ko'; o.next = DT.add(DT.addM(DT.add(cur, 1), +c.period || 12), -1); o.state = `Préavis dépassé (${DT.fr(o.deadline)}) : reconduction acquise jusqu'au ${DT.fr(o.next)}`; return o; }
    const left = DT.diff(today, o.deadline); o.left = left; o.lvl = left <= 60 ? 'warn' : 'ok'; o.state = `Dénonciation possible jusqu'au ${DT.fr(o.deadline)} (${left} j)`; return o;
  }
  const left = DT.diff(today, cur); o.left = left; o.lvl = left <= 90 ? 'warn' : 'ok'; o.state = `Échéance le ${DT.fr(cur)} (${left} j)`; return o;
};

// ===================================================================== rapprochement GLPI / Intune / AD
X.recon = function (L) {
  const comp = L.assets.filter(a => !a.del && a.it === 'Computer' && (a.type === 'Portable' || a.type === 'Fixe') && a.ent === 'aurora');
  const serialCount = {}; comp.forEach(a => { serialCount[a.serial] = (serialCount[a.serial] || 0) + 1; });
  const limit = DT.add(L.today, -X.GHOST_DAYS); const rows = [];
  for (const a of comp) {
    const sig = [];
    if (serialCount[a.serial] > 1 && a.serial !== X.OEM_SERIAL) sig.push('Numéro de série en double');
    if (a.serial === X.OEM_SERIAL) sig.push('Numéro de série générique');
    if (a.lastInv && a.lastInv < limit) sig.push(`Inventaire > ${X.GHOST_DAYS} j`);
    const isNew = a.lot === 'L27';
    if (!a.mdm && !X.STATUS_OUT.includes(a.status) && a.status !== 'En attente d\'effacement' && a.status !== 'En stock') sig.push('Absent d\'Intune');
    if (a.status === 'En service' && !a.user && a.type === 'Portable') sig.push('En service sans utilisateur');
    if (!a.status && !isNew) sig.push('Sans statut');
    rows.push({ a, name: a.name, serial: a.serial, glpi: a.lastInv, intune: a.mdm, ad: a.ad, sig });
  }
  for (const u of L.unmanaged) if (u.name === 'AUR-LT-0219' && !u.done) rows.push({ a: null, name: 'AUR-LT-0219', serial: 'PF4' + 'R7T2M', glpi: '', intune: '2027-03-15', ad: '2027-03-14', sig: ['Absent de GLPI (vu par la découverte réseau)'] });
  return rows;
};

// ===================================================================== position de licences (ELP)
X.ELP_MODES = [['vm', 'Par machine virtuelle (cœurs virtuels, minimum 4)'], ['host', 'Hôte entier (tous les cœurs physiques)'], ['cal', 'Serveur + CAL'], ['passive', 'Non requis : basculement passif'], ['express', 'Non requis : édition Express gratuite'], ['dev', 'Non requis : édition Developer hors production']];
X.ELP_EXPECT = { 'SRV-ERP01': { mode: 'vm', ed: 'Standard', cores: 8 }, 'SRV-ERP02': { mode: 'passive', ed: '', cores: 0 }, 'SRV-BI01': { mode: 'vm', ed: 'Enterprise', cores: 6 }, 'SRV-VENTE01': { mode: 'vm', ed: 'Standard', cores: 4 }, 'SRV-APP03': { mode: 'express', ed: '', cores: 0 }, 'SRV-SQLTEST01': { mode: 'dev', ed: '', cores: 0 } };
X.CAL_FACTS = { accounts: 399, field: 87, shared: 20 };
X.CAL_EXPECT = { p1type: 'Utilisateur', p1qty: 312, p2type: 'Appareil', p2qty: 20, ver: '2025' };
X.elpTotals = function (L) {
  const t = { Standard: 0, Enterprise: 0 }; for (const [srv, r] of Object.entries(L.elp.rows)) { const c = +r.cores || 0; if (r.ed && t[r.ed] != null && !['passive', 'express', 'dev'].includes(r.mode)) t[r.ed] += c; }
  const own = { Standard: L.lics.filter(l => l.id === 'LIC-001' && (!l.expire || l.expire >= L.today)).reduce((a, l) => a + (+l.qty || 0), 0), Enterprise: 0 };
  return { req: t, own, gap: { Standard: own.Standard - t.Standard, Enterprise: own.Enterprise - t.Enterprise } };
};
X.elpRowOk = (L, srv) => { const r = L.elp.rows[srv] || {}; const e = X.ELP_EXPECT[srv]; return !!e && r.mode === e.mode && (+r.cores || 0) === e.cores && (e.ed ? r.ed === e.ed : true); };
X.calOk = L => { const c = L.elp.cal || {}; const e = X.CAL_EXPECT; return c.p1type === e.p1type && +c.p1qty === e.p1qty && c.p2type === e.p2type && +c.p2qty === e.p2qty && c.ver === e.ver; };
X.WS_POS = L => { const hosts = L.assets.filter(a => !a.del && /^esx0/.test(a.name)); const req = hosts.reduce((s, h) => s + Math.max(16, h.sockets * Math.max(8, h.cores)), 0); const own = (Q.lic(L, 'LIC-002') || {}).qty || 0; return { req, own, gap: own - req, hosts: hosts.length }; };

// ===================================================================== indicateurs
X.INDICATORS = [
  ['recon', 'Taux de rapprochement des postes (GLPI, Intune, annuaire)', 1, 'Mesure la fiabilité de l\'inventaire : la base de toute position de licences.'],
  ['warranty', 'Postes en service hors garantie', 1, 'Prépare le renouvellement et le budget, signale un risque de panne non couverte.'],
  ['elp', 'Écart de conformité par éditeur (position de licences, en unités et en valeur)', 1, 'C\'est le risque financier réel en cas d\'audit.'],
  ['reclaim', 'Licences récupérées ou réaffectées et achats évités', 1, 'Montre la valeur produite par la gestion des licences.'],
  ['disposal', 'Délai entre la restitution d\'un poste et sa sortie de parc certifiée', 1, 'Un poste qui attend son effacement est un risque de fuite de données.'],
  ['count', 'Nombre total de fiches dans l\'outil de gestion de parc', 0, 'Un volume, pas une qualité : il augmente aussi avec les doublons.'],
  ['tickets', 'Nombre de tickets ouverts par le Service Desk', 0, 'Indicateur du support, pas de la gestion des actifs.'],
  ['installs', 'Nombre total d\'installations logicielles détectées', 0, 'Brut et sans métrique de licence, il ne dit rien de la conformité.'],
  ['spend', 'Montant cumulé dépensé en licences depuis 2018', 0, 'Un historique de dépenses ne dit ni ce qui est utilisé, ni ce qui manque.'],
];

// ===================================================================== tableau de bord
X.dash = function (L) {
  const comp = L.assets.filter(a => !a.del && a.it === 'Computer');
  const byStatus = {}; comp.forEach(a => { const s = a.status || '(sans statut)'; byStatus[s] = (byStatus[s] || 0) + 1; });
  const wLimit = DT.add(L.today, 90);
  const wSoon = comp.filter(a => a.status === 'En service' && X.wEnd(a.ic) && X.wEnd(a.ic) >= L.today && X.wEnd(a.ic) <= wLimit).length;
  const wOut = comp.filter(a => a.status === 'En service' && a.type === 'Portable' && X.wEnd(a.ic) && X.wEnd(a.ic) < L.today).length;
  const ghosts = X.recon(L).filter(r => r.sig.some(s => /^Inventaire/.test(s))).length;
  const ctr = L.contracts.map(c => [c, X.contractInfo(L, c)]).filter(([, i]) => i.lvl === 'ko' || i.lvl === 'warn');
  const lic = L.lics.map(l => ({ l, used: l.metric === 'Utilisateur' ? l.users.length : l.metric === 'Cœur' ? null : l.items.length }));
  return { total: comp.length, byStatus, wSoon, wOut, ghosts, ctr, lic, monitors: L.assets.filter(a => !a.del && a.it === 'Monitor').length, sw: X.catalog(L).length, unmanaged: L.unmanaged.filter(u => !u.done).length };
};

// ===================================================================== recherche globale (barre du haut)
X.find = function (L, q) {
  const t = norm(q).trim(); if (t.length < 2) return [];
  const out = [];
  for (const a of L.assets) if (!a.del && (norm(a.name).includes(t) || norm(a.serial).includes(t) || norm(a.inv).includes(t))) { out.push([X.ITEMTYPE1[a.it], `${a.name} · ${a.serial}`, `asset/${a.id}`]); if (out.length > 7) break; }
  for (const c of L.contracts) if (norm(c.name + ' ' + c.num).includes(t)) out.push(['Contrat', c.name, 'contract/' + c.id]);
  for (const l of L.lics) if (norm(l.name).includes(t)) out.push(['Licence', l.name, 'license/' + l.id]);
  for (const d of L.docs) if (norm(d.name).includes(t)) out.push(['Document', d.name, 'document/' + d.id]);
  for (const u of L.users) if (norm(u.name + ' ' + u.login).includes(t)) { out.push(['Utilisateur', u.name, 'user/' + u.login]); if (out.length > 14) break; }
  return out.slice(0, 14);
};

// ===================================================================== journal et historique
X.log = (L, kind, msg, ref) => { L.log.push({ d: L.today, kind, msg, ref: ref || null }); if (L.log.length > 300) L.log.shift(); };
const hist = (a, f, o, n, by) => { a.h.push({ d: X.TODAY, by: by || 'Responsable infrastructure', f, o: o == null ? '' : String(o), n: n == null ? '' : String(n) }); if (a.h.length > 80) a.h.shift(); };

// ===================================================================== inventaire : effets des règles et des listes noires
const ruleOn = (L, kind) => !!(L.rules.find(r => r.kind === kind) || {}).active;
const blHas = (L, type, v) => L.blacklist.some(b => b.type === type && b.value === v);
function syncInventory(L) {
  const anyHw = ruleOn(L, 'serialuuid') || ruleOn(L, 'serial') || ruleOn(L, 'uuid');
  // 1. postes à numéro de série et UUID génériques : fusion à tort tant qu'ils ne sont pas en liste noire
  const blS = blHas(L, 'Numéro de série', X.OEM_SERIAL), blU = blHas(L, 'UUID', X.OEM_UUID);
  const mis = (ruleOn(L, 'serialuuid') && !blS && !blU) || (ruleOn(L, 'serial') && !blS) || (ruleOn(L, 'uuid') && !blU);
  const a9 = L.assets.find(a => a.serial === X.OEM_SERIAL && !a.del && (a.name === 'AUR-BIL-09' || a._oem === 9));
  if (a9) { a9._oem = 9;
    if (mis && !L.inv.misMerge) { L.inv.misMerge = true; hist(a9, 'Nom', a9.name, 'AUR-BIL-11', 'Agent GLPI'); a9.name = 'AUR-BIL-11'; a9.lastInv = L.today; X.log(L, 'inv', 'Inventaire de AUR-BIL-11 rattaché à la fiche de AUR-BIL-09 (numéro de série ou UUID identiques).', a9.id); }
    else if (!mis && L.inv.misMerge) { L.inv.misMerge = false; hist(a9, 'Nom', a9.name, 'AUR-BIL-09', 'Agent GLPI'); a9.name = 'AUR-BIL-09'; a9.lastInv = L.today; X.log(L, 'inv', 'Inventaire de AUR-BIL-09 de nouveau rattaché à sa propre fiche.', a9.id); }
  }
  // 2. doublons : quand la fiche récente est à la corbeille et qu'une règle matérielle est active, le prochain inventaire met à jour la fiche restante
  if (!anyHw) return;
  for (const p of L.inv.pending) {
    if (p.done) continue; const nw = Q.asset(L, p.newId), old = Q.asset(L, p.oldId); if (!nw || !old) continue;
    const keep = !nw.del && old.del ? nw : nw.del && !old.del ? old : null; if (!keep) continue;
    p.done = true;
    if (keep === old) { hist(old, 'Nom', old.name, nw.name, 'Agent GLPI'); old.name = nw.name; old.lastInv = nw.lastInv; old.mdm = nw.mdm; old.ad = nw.ad; old.os = nw.os; X.log(L, 'inv', `Inventaire de ${nw.name} rattaché à la fiche existante (n° de série ${old.serial}).`, old.id); }
  }
}
X.syncInventory = syncInventory;

// ===================================================================== actions (toute mutation passe par ici)
const A = X.A = {};
const asset = (L, id) => { const a = Q.asset(L, id); if (!a) err('Élément introuvable.'); return a; };
const IC_NUM = ['value', 'wMonths', 'amortYears'], IC_DATE = ['buy', 'delivery', 'use', 'wStart', 'decom'];
function setField(L, a, k, v) {
  v = v == null ? '' : typeof v === 'string' ? v.trim() : v;
  if (k.startsWith('ic.')) {
    const f = k.slice(3); if (!(f in a.ic)) err('Champ inconnu.');
    let nv = v;
    if (IC_DATE.includes(f)) { nv = v === '' ? '' : DT.parse(v); if (v !== '' && !nv) err(`Date invalide : « ${v} » (format attendu JJ/MM/AAAA).`); }
    else if (IC_NUM.includes(f)) { if (v === '') nv = ''; else { nv = parseNum(v); if (isNaN(nv) || nv < 0) err(`Valeur numérique invalide : « ${v} ».`); } }
    else if (f === 'supplier') { if (v && !X.SUPPLIERS[v]) { const s = Object.entries(X.SUPPLIERS).find(([, x]) => x.name === v); if (!s) err('Fournisseur inconnu.'); nv = s[0]; } }
    else if (f === 'amort') { if (v && !X.AMORT.includes(v)) err('Type d\'amortissement inconnu.'); }
    if (String(a.ic[f]) === String(nv)) return false;
    hist(a, X.field(a.it, k) ? X.field(a.it, k).t.replace('Informations financières - ', '') : f, f === 'supplier' ? supName(a.ic[f]) : a.ic[f], f === 'supplier' ? supName(nv) : nv); a.ic[f] = nv; return true;
  }
  if (k === 'status') { if (v && !X.STATUSES.includes(v)) err('Statut inconnu.'); }
  else if (k === 'loc') { if (v && !X.LOCATIONS.includes(v)) err('Lieu inconnu.'); }
  else if (k === 'user') { if (v && !Q.user(L, v)) err(`Utilisateur inconnu : « ${v} ».`); }
  else if (k === 'name') { if (!v) err('Le nom est obligatoire.'); }
  else if (!['serial', 'inv', 'comment', 'group'].includes(k)) err('Ce champ n\'est pas modifiable ici.');
  if (String(a[k] || '') === String(v)) return false;
  hist(a, (X.field(a.it, k) || { t: k }).t, k === 'user' ? X.userName(a[k]) : a[k], k === 'user' ? X.userName(v) : v); a[k] = v; return true;
}
A['asset.set'] = (L, { id, patch }) => { const a = asset(L, id); let n = 0; for (const [k, v] of Object.entries(patch || {})) if (setField(L, a, k, v)) n++; if (n) X.log(L, 'asset', `${a.name} : ${n} champ(s) modifié(s).`, a.id); return n; };
A['mass'] = (L, { ids, field, value }) => {
  if (!ids || !ids.length) err('Aucun élément sélectionné.'); if (!field) err('Choisis le champ à modifier.');
  const f = (X.FIELDS.Computer.find(x => x.k === field)); if (!f || !f.edit || f.edit === 'text' && field === 'name') err('Ce champ ne se modifie pas en masse.');
  let n = 0; for (const id of ids) { const a = asset(L, id); if (setField(L, a, field, value)) n++; }
  X.log(L, 'mass', `Action massive « Modifier » (${f.t}) sur ${ids.length} élément(s) : ${n} modifié(s).`); return n;
};
A['asset.trash'] = (L, { ids }) => { let n = 0; for (const id of [].concat(ids)) { const a = asset(L, id); if (a.del) continue; a.del = true; hist(a, 'Corbeille', '', 'Mis à la corbeille'); n++; L.lics.forEach(l => { l.items = l.items.filter(x => x !== a.id); }); X.log(L, 'asset', `${a.name} (n° ${a.serial}) mis à la corbeille.`, a.id); } syncInventory(L); return n; };
A['asset.restore'] = (L, { ids }) => { let n = 0; for (const id of [].concat(ids)) { const a = asset(L, id); if (!a.del) continue; a.del = false; hist(a, 'Corbeille', '', 'Restauré'); n++; X.log(L, 'asset', `${a.name} restauré depuis la corbeille.`, a.id); } return n; };
A['asset.add'] = (L, { it, fields }) => {
  const f = fields || {}; if (!f.name) err('Le nom est obligatoire.'); const type = it || 'Computer';
  if (f.serial && f.serial !== X.OEM_SERIAL && L.assets.some(a => !a.del && a.it === type && a.serial === f.serial)) err(`Un élément actif porte déjà le numéro de série ${f.serial}.`);
  const a = { id: ++L.seq.item, it: type, name: f.name, ent: f.ent || 'aurora', status: '', type: f.type || (type === 'Computer' ? 'Portable' : ''), mfr: f.mfr || '', model: f.model || '', serial: f.serial || '', inv: f.inv || '', os: f.os || '', loc: '', user: '', group: '', lastInv: '', src: f.src || 'Manuel', del: false, h: [], contracts: [], ic: blankIC(), sw: '', mdm: null, ad: null, lot: f.lot || '' };
  if (f.status && !X.STATUSES.includes(f.status)) err('Statut inconnu.'); if (f.loc && !X.LOCATIONS.includes(f.loc)) err('Lieu inconnu.');
  a.status = f.status || ''; a.loc = f.loc || ''; a.comment = f.comment || '';
  if (type === 'Computer' && a.model === X.NEWLOT.model && L.meta.newSerials.includes(a.serial)) a.lot = 'L27';
  hist(a, 'Création', '', 'Ajout manuel de l\'élément'); L.assets.push(a); X.log(L, 'asset', `${X.ITEMTYPE1[type]} ${a.name} ajouté (n° ${a.serial || '—'}).`, a.id); return a.id;
};
A['unmanaged.convert'] = (L, { id }) => {
  const u = Q.unmanaged(L, id); if (!u || u.done) err('Équipement non géré introuvable.');
  if (/imprimante/i.test(u.kind)) { u.done = 'converted'; X.log(L, 'inv', `Équipement non géré ${u.name} converti en imprimante.`); return null; }
  const nid = A['asset.add'](L, { it: 'Computer', fields: { name: u.name, mfr: u.mfr, model: u.name === 'AUR-LT-0219' ? 'ThinkPad T14 Gen 5' : '', serial: u.name === 'AUR-LT-0219' ? 'PF4R7T2M' : '', src: 'Équipement non géré converti', ent: 'aurora' } });
  const a = Q.asset(L, nid); a.lastInv = u.seen; a.mdm = u.name === 'AUR-LT-0219' ? '2027-03-15' : null; a.ad = u.name === 'AUR-LT-0219' ? '2027-03-14' : null; a.uip = u.ip;
  u.done = 'converted'; u.to = nid; X.log(L, 'inv', `Équipement non géré ${u.name} converti en ordinateur.`, nid); return nid;
};
A['rule.toggle'] = (L, { id, on }) => { const r = L.rules.find(x => x.id === +id); if (!r) err('Règle introuvable.'); r.active = !!on; if (on) delete r.off; X.log(L, 'rule', `Règle « ${r.name} » ${on ? 'activée' : 'désactivée'}.`); syncInventory(L); return true; };
A['blacklist.add'] = (L, { type, value }) => { const v = String(value || '').trim(); if (!v) err('La valeur est obligatoire.'); if (!['Numéro de série', 'UUID', 'Adresse MAC', 'Adresse IP', 'Modèle', 'Fabricant'].includes(type)) err('Type de liste noire inconnu.'); if (blHas(L, type, v)) err('Cette valeur est déjà en liste noire.'); L.blacklist.push({ type, value: v }); X.log(L, 'rule', `Liste noire : ${type} « ${v} » ajouté.`); syncInventory(L); return true; };
A['blacklist.del'] = (L, { type, value }) => { L.blacklist = L.blacklist.filter(b => !(b.type === type && b.value === value)); syncInventory(L); return true; };

// ---------------------------------------------------------------- tickets et changements
X.TICKET_STATES = ['Nouveau', 'En cours (attribué)', 'En attente', 'Résolu', 'Clos'];
X.CHANGE_STATES = ['Nouveau', 'Évaluation', 'Approbation', 'Appliqué', 'Clos', 'Annulé'];
const itemsNorm = items => (items || []).map(i => ({ t: i.t, id: i.t === 'Computer' || i.t === 'Unmanaged' || i.t === 'Monitor' ? +i.id : i.id }));
A['ticket.add'] = (L, { type, title, content, cat, items }) => { if (!String(title || '').trim()) err('Le titre est obligatoire.'); const t = { id: ++L.seq.ticket, type: type === 'Demande' ? 'Demande' : 'Incident', title: title.trim(), content: content || '', cat: cat || '', status: 'Nouveau', date: L.today, by: L.me, items: itemsNorm(items) }; L.tickets.push(t); X.log(L, 'ticket', `Ticket ${t.id} créé : ${t.title}`); return t.id; };
A['ticket.set'] = (L, { id, patch }) => { const t = Q.ticket(L, id); if (!t) err('Ticket introuvable.'); if (patch.status && !X.TICKET_STATES.includes(patch.status)) err('Statut inconnu.'); Object.assign(t, patch); return true; };
A['ticket.items'] = (L, { id, items }) => { const t = Q.ticket(L, id); if (!t) err('Ticket introuvable.'); for (const i of itemsNorm(items)) if (!t.items.some(x => x.t === i.t && x.id === i.id)) t.items.push(i); return true; };
A['change.add'] = (L, { title, content, items }) => { if (!String(title || '').trim()) err('Le titre est obligatoire.'); const c = { id: ++L.seq.change, title: title.trim(), content: content || '', status: 'Nouveau', date: L.today, by: L.me, items: itemsNorm(items) }; L.changes.push(c); X.log(L, 'change', `Changement ${c.id} créé : ${c.title}`); return c.id; };
A['change.items'] = (L, { id, items }) => { const c = Q.change(L, id); if (!c) err('Changement introuvable.'); let n = 0; for (const i of itemsNorm(items)) if (!c.items.some(x => x.t === i.t && x.id === i.id)) { c.items.push(i); n++; } X.log(L, 'change', `Changement ${c.id} : ${n} élément(s) lié(s).`); return n; };
A['change.set'] = (L, { id, patch }) => {
  const c = Q.change(L, id); if (!c) err('Changement introuvable.'); if (patch.status && !X.CHANGE_STATES.includes(patch.status)) err('Statut inconnu.');
  const was = c.status; Object.assign(c, patch);
  // un changement « rétrogradation de SRV-BI01 » appliqué puis clos : l'inventaire suivant remonte la nouvelle édition et 4 vCPU
  if (patch.status === 'Clos' && was !== 'Clos') { const bi = Q.byName(L, 'SRV-BI01'); if (bi && c.items.some(i => i.t === 'Computer' && i.id === bi.id) && /standard|r[ée]trograd/i.test(norm(c.title + ' ' + c.content))) { hist(bi, 'Édition SQL Server', bi.sql.ed, 'Standard', 'Agent GLPI'); hist(bi, 'Processeurs virtuels', bi.vcpu, 4, 'Agent GLPI'); bi.sql.ed = 'Standard'; bi.vcpu = 4; bi.lastInv = L.today; X.log(L, 'inv', 'SRV-BI01 : inventaire mis à jour après le changement (SQL Server 2022 Standard, 4 vCPU).', bi.id); } }
  X.log(L, 'change', `Changement ${c.id} : statut « ${c.status} ».`); return true;
};

// ---------------------------------------------------------------- contrats
A['contract.set'] = (L, { id, patch }) => {
  const c = Q.contract(L, id); if (!c) err('Contrat introuvable.'); const p = Object.assign({}, patch);
  if ('begin' in p) { if (p.begin === '') { /* vide */ } else { const d = DT.parse(p.begin); if (!d) err('Date de début invalide (JJ/MM/AAAA).'); p.begin = d; } }
  for (const k of ['duration', 'notice', 'period', 'maxItems']) if (k in p) { const n = p[k] === '' ? 0 : parseNum(p[k]); if (isNaN(n) || n < 0 || n % 1) err('Nombre entier positif attendu.'); p[k] = n; }
  if ('renewal' in p && !X.RENEWALS.includes(p.renewal)) err('Type de renouvellement inconnu.');
  if ('status' in p && !X.CONTRACT_STATES.includes(p.status)) err('Statut inconnu.');
  if ('alert' in p && !X.ALERTS.includes(p.alert)) err('Alerte inconnue.');
  if ('maxItems' in p && p.maxItems > 0 && Q.itemsOfContract(L, c.id).length > p.maxItems) err('Le maximum ne peut pas être inférieur au nombre d\'éléments déjà liés.');
  Object.assign(c, p); X.log(L, 'contract', `Contrat ${c.id} (${c.name}) mis à jour.`, c.id); return true;
};
A['contract.item.add'] = (L, { id, ids }) => {
  const c = Q.contract(L, id); if (!c) err('Contrat introuvable.'); let n = 0;
  for (const aid of [].concat(ids)) { const a = asset(L, aid); if (a.contracts.includes(c.id)) continue;
    if (c.maxItems > 0 && Q.itemsOfContract(L, c.id).length >= c.maxItems) err(`Nombre maximal d'éléments atteint pour ce contrat (${c.maxItems}). Mets d'abord à jour le contrat (avenant).`);
    a.contracts.push(c.id); hist(a, 'Contrats', '', c.name); n++; }
  X.log(L, 'contract', `Contrat ${c.id} : ${n} élément(s) ajouté(s).`, c.id); return n;
};
A['contract.item.del'] = (L, { id, ids }) => { const c = Q.contract(L, id); if (!c) err('Contrat introuvable.'); for (const aid of [].concat(ids)) { const a = asset(L, aid); if (a.contracts.includes(c.id)) { a.contracts = a.contracts.filter(x => x !== c.id); hist(a, 'Contrats', c.name, ''); } } return true; };
A['contract.cost.add'] = (L, { id, cost }) => {
  const c = Q.contract(L, id); if (!c) err('Contrat introuvable.'); const k = cost || {};
  const begin = DT.parse(k.begin), end = DT.parse(k.end), value = parseNum(k.value);
  if (!String(k.name || '').trim()) err('Le nom du coût est obligatoire.'); if (!begin || !end) err('Dates de début et de fin obligatoires (JJ/MM/AAAA).'); if (end < begin) err('La date de fin précède la date de début.'); if (isNaN(value) || value < 0) err('Montant invalide.');
  if (k.budget && !X.BUDGETS.some(b => b[0] === k.budget)) err('Budget inconnu.');
  c.costs.push({ id: ++L.seq.cost, name: k.name.trim(), begin, end, value, budget: k.budget || '' }); X.log(L, 'contract', `Contrat ${c.id} : coût « ${k.name} » ajouté (${eur(value)}).`, c.id); return true;
};
A['contract.cost.del'] = (L, { id, cost }) => { const c = Q.contract(L, id); if (!c) err('Contrat introuvable.'); c.costs = c.costs.filter(x => x.id !== +cost); return true; };

// ---------------------------------------------------------------- documents
A['doc.add'] = (L, { name, cat, text, date }) => { if (!String(name || '').trim()) err('Le nom du document est obligatoire.'); if (cat && !X.DOC_CATS.includes(cat)) err('Rubrique inconnue.'); const d = { id: 'DOC-' + (++L.seq.doc), name: name.trim(), cat: cat || '', date: DT.parse(date) || L.today, body: { kind: 'text', text: text || '' }, links: [], file: name.trim().replace(/[^\w.-]+/g, '_').slice(0, 48) + '.pdf', by: L.me }; L.docs.push(d); X.log(L, 'doc', `Document « ${d.name} » ajouté.`); return d.id; };
A['doc.link'] = (L, { doc, t, ids }) => { const d = Q.doc(L, doc); if (!d) err('Document introuvable.'); let n = 0; for (const id of [].concat(ids)) { const k = t === 'Computer' ? +id : id; if (!d.links.some(x => x.t === t && String(x.id) === String(k))) { d.links.push({ t, id: k }); n++; if (t === 'Computer') { const a = Q.asset(L, k); if (a) hist(a, 'Documents', '', d.name); } } } X.log(L, 'doc', `Document « ${d.name} » lié à ${n} élément(s).`); return n; };
A['doc.unlink'] = (L, { doc, t, id }) => { const d = Q.doc(L, doc); if (!d) err('Document introuvable.'); d.links = d.links.filter(x => !(x.t === t && String(x.id) === String(id))); X.log(L, 'doc', `Document « ${d.name} » délié.`); return true; };

// ---------------------------------------------------------------- dictionnaire des logiciels
const cleanRule = r => { const crit = (r.crit || []).filter(c => c && c.f && String(c.v || '').trim()).map(c => ({ f: c.f === 'publisher' ? 'publisher' : 'name', op: ['contains', 'is', 'starts', 'regex', 'notcontains'].includes(c.op) ? c.op : 'contains', v: String(c.v).trim() })); if (!crit.length) err('Ajoute au moins un critère.'); const act = { name: String((r.act || {}).name || '').trim(), publisher: String((r.act || {}).publisher || '').trim(), ignore: !!(r.act || {}).ignore }; if (!act.ignore && !act.name) err('Indique le nom du logiciel à affecter, ou coche « Ne pas importer ».'); return { crit, act, cond: r.cond === 'OR' ? 'OR' : 'AND' }; };
A['dict.add'] = (L, { rule }) => { if (!String((rule || {}).name || '').trim()) err('Le nom de la règle est obligatoire.'); const c = cleanRule(rule); const r = Object.assign({ id: ++L.seq.dict, name: rule.name.trim(), active: rule.active !== false, by: L.me, date: L.today }, c); if (rule.top) L.dict.unshift(r); else L.dict.push(r); X.log(L, 'dict', `Règle de dictionnaire « ${r.name} » créée.`); return r.id; };
A['dict.set'] = (L, { id, patch }) => { const r = L.dict.find(x => x.id === +id); if (!r) err('Règle introuvable.'); const p = Object.assign({}, patch); if (p.crit || p.act) { const c = cleanRule({ crit: p.crit || r.crit, act: p.act || r.act, cond: p.cond || r.cond }); Object.assign(r, c); } if ('active' in p) r.active = !!p.active; if (p.name) r.name = String(p.name).trim(); X.log(L, 'dict', `Règle de dictionnaire « ${r.name} » modifiée.`); return true; };
A['dict.move'] = (L, { id, dir }) => { const i = L.dict.findIndex(x => x.id === +id); if (i < 0) err('Règle introuvable.'); const j = dir === 'up' ? i - 1 : i + 1; if (j < 0 || j >= L.dict.length) return false; [L.dict[i], L.dict[j]] = [L.dict[j], L.dict[i]]; return true; };
A['dict.del'] = (L, { id }) => { L.dict = L.dict.filter(x => x.id !== +id); X.log(L, 'dict', 'Règle de dictionnaire supprimée.'); return true; };
A['dict.replay'] = (L) => { L.dictApplied = clone(L.dict); L.dictReplayed = L.today; const n = X.installs(L).length; X.log(L, 'dict', `Dictionnaire rejoué sur toutes les installations (${n} installations retenues).`); return n; };
A['sw.set'] = (L, { name, patch }) => { if (!name) err('Logiciel introuvable.'); if (patch.cat && !X.SW_CATS.includes(patch.cat)) err('Catégorie inconnue.'); L.swMeta[name] = Object.assign(L.swMeta[name] || {}, patch); X.log(L, 'sw', `Logiciel « ${name} » : catégorie « ${patch.cat || '—'} ».`); return true; };

// ---------------------------------------------------------------- licences
const lic = (L, id) => { const l = Q.lic(L, id); if (!l) err('Licence introuvable.'); return l; };
A['lic.set'] = (L, { id, patch }) => {
  const l = lic(L, id); const p = Object.assign({}, patch);
  if ('qty' in p) { const n = parseNum(p.qty); if (isNaN(n) || n < 0 || n % 1) err('Nombre entier positif attendu.'); p.qty = n; }
  if ('expire' in p && p.expire !== '') { const d = DT.parse(p.expire); if (!d) err('Date d\'expiration invalide (JJ/MM/AAAA).'); p.expire = d; }
  if ('allowOver' in p) p.allowOver = !!p.allowOver;
  Object.assign(l, p); X.log(L, 'lic', `Licence ${l.id} (${l.name}) mise à jour.`, l.id); return true;
};
A['lic.item.add'] = (L, { id, ids }) => {
  const l = lic(L, id); if (l.metric === 'Utilisateur') err('Cette licence s\'affecte à des utilisateurs, pas à des éléments.'); let n = 0;
  for (const aid of [].concat(ids)) { const a = asset(L, aid); if (l.items.includes(a.id)) continue; if (l.metric === 'Appareil' && !l.allowOver && l.items.length >= l.qty) err(`Toutes les licences de ce lot sont affectées (${l.items.length}/${l.qty}) et le dépassement n'est pas autorisé.`); l.items.push(a.id); hist(a, 'Licences', '', l.name); n++; }
  X.log(L, 'lic', `Licence ${l.id} : ${n} élément(s) affecté(s).`, l.id); return n;
};
A['lic.item.del'] = (L, { id, ids }) => { const l = lic(L, id); let n = 0; for (const aid of [].concat(ids)) { const k = +aid; if (l.items.includes(k)) { l.items = l.items.filter(x => x !== k); const a = Q.asset(L, k); if (a) hist(a, 'Licences', l.name, ''); n++; } } X.log(L, 'lic', `Licence ${l.id} : ${n} affectation(s) retirée(s).`, l.id); return n; };
A['lic.user.add'] = (L, { id, logins }) => {
  const l = lic(L, id); if (l.metric !== 'Utilisateur') err('Cette licence s\'affecte à des éléments, pas à des utilisateurs.'); let n = 0;
  for (const login of [].concat(logins)) { if (!Q.user(L, login)) err(`Utilisateur inconnu : « ${login} ».`); if (l.users.includes(login)) continue; if (!l.allowOver && l.users.length >= l.qty) err(`Toutes les licences de ce lot sont affectées (${l.users.length}/${l.qty}) et le dépassement n'est pas autorisé.`); l.users.push(login); n++; }
  X.log(L, 'lic', `Licence ${l.id} : ${n} utilisateur(s) affecté(s).`, l.id); return n;
};
A['lic.user.del'] = (L, { id, logins }) => { const l = lic(L, id); const s = new Set([].concat(logins)); const n0 = l.users.length; l.users = l.users.filter(u => !s.has(u)); X.log(L, 'lic', `Licence ${l.id} : ${n0 - l.users.length} affectation(s) retirée(s).`, l.id); return n0 - l.users.length; };

// ---------------------------------------------------------------- projets
A['project.add'] = (L, { name, code, manager, start, end, content }) => {
  if (!String(name || '').trim()) err('Le nom du projet est obligatoire.'); const e = end ? DT.parse(end) : ''; if (end && !e) err('Date de fin prévue invalide (JJ/MM/AAAA).'); const s = start ? DT.parse(start) : L.today;
  const p = { id: ++L.seq.project, name: name.trim(), code: code || '', manager: manager || '', start: s || L.today, end: e, content: content || '', status: 'Nouveau', team: [], tasks: [], items: [], date: L.today }; L.projects.push(p); X.log(L, 'project', `Projet « ${p.name} » créé.`); return p.id;
};
A['project.set'] = (L, { id, patch }) => { const p = Q.project(L, id); if (!p) err('Projet introuvable.'); const q = Object.assign({}, patch); if ('end' in q && q.end !== '') { const d = DT.parse(q.end); if (!d) err('Date de fin prévue invalide (JJ/MM/AAAA).'); q.end = d; } if ('manager' in q && q.manager && !Q.user(L, q.manager)) err('Utilisateur inconnu.'); Object.assign(p, q); return true; };
A['project.team'] = (L, { id, login, del }) => { const p = Q.project(L, id); if (!p) err('Projet introuvable.'); if (!Q.user(L, login)) err('Utilisateur inconnu.'); if (del) p.team = p.team.filter(x => x !== login); else if (!p.team.includes(login)) p.team.push(login); return true; };
A['project.task'] = (L, { id, name, end }) => { const p = Q.project(L, id); if (!p) err('Projet introuvable.'); if (!String(name || '').trim()) err('Le nom de la tâche est obligatoire.'); p.tasks.push({ id: p.tasks.length + 1, name: name.trim(), end: DT.parse(end) || '', pct: 0 }); return true; };
A['project.taskpct'] = (L, { id, task, pct }) => { const p = Q.project(L, id); if (!p) err('Projet introuvable.'); const t = p.tasks.find(x => x.id === +task); if (t) t.pct = Math.max(0, Math.min(100, +pct || 0)); return true; };

// ---------------------------------------------------------------- position de licences et audit
A['elp.row'] = (L, { srv, patch }) => {
  if (!X.SQL_SERVERS.includes(srv)) err('Serveur hors du périmètre SQL Server.'); const r = L.elp.rows[srv] = Object.assign(L.elp.rows[srv] || {}, {});
  if ('mode' in patch) { if (patch.mode && !X.ELP_MODES.some(m => m[0] === patch.mode)) err('Mode de licence inconnu.'); r.mode = patch.mode; }
  if ('ed' in patch) { if (patch.ed && !['Standard', 'Enterprise'].includes(patch.ed)) err('Édition inconnue.'); r.ed = patch.ed; }
  if ('cores' in patch) { const n = patch.cores === '' ? '' : parseNum(patch.cores); if (n !== '' && (isNaN(n) || n < 0 || n % 1)) err('Nombre de cœurs entier attendu.'); r.cores = n; }
  if ('why' in patch) r.why = String(patch.why || '');
  L.elp.frozen = null; return true;
};
A['elp.cal'] = (L, { patch }) => { const c = L.elp.cal; for (const k of ['p1type', 'p2type', 'ver']) if (k in patch) c[k] = patch[k]; for (const k of ['p1qty', 'p2qty']) if (k in patch) { const n = patch[k] === '' ? '' : parseNum(patch[k]); if (n !== '' && (isNaN(n) || n < 0 || n % 1)) err('Quantité entière attendue.'); c[k] = n; } L.elp.frozen = null; return true; };
A['elp.freeze'] = (L) => { const miss = X.SQL_SERVERS.filter(s => !(L.elp.rows[s] || {}).mode); if (miss.length) err(`Renseigne d'abord le mode de licence de : ${miss.join(', ')}.`); if (!L.elp.cal.ver) err('Renseigne d\'abord la position des CAL Windows Server.'); L.elp.frozen = { date: L.today, rows: clone(L.elp.rows), cal: clone(L.elp.cal), tot: X.elpTotals(L) }; X.log(L, 'elp', 'Position de licences SQL Server et CAL figée au ' + DT.fr(L.today) + '.'); return true; };
A['elp.export'] = (L) => { if (!L.elp.frozen) err('Fige d\'abord la position : un auditeur ne travaille que sur une position datée.'); const id = A['doc.add'](L, { name: `Position de licences Microsoft au ${DT.fr(L.today)} (SQL Server, Windows Server, CAL)`, cat: 'Rapport', text: 'Export de la position figée.' }); Q.doc(L, id).body = { kind: 'elp', frozen: clone(L.elp.frozen) }; L.elp.docId = id; return id; };
X.AUDIT_PRODUCTS = ['SQL Server', 'Windows Server', 'Windows Server CAL', 'Microsoft 365', 'Visio', 'Oracle Java SE', 'VMware vSphere'];
X.AUDIT_SCOPE = ['SQL Server', 'Windows Server', 'Windows Server CAL'];
A['audit.export'] = (L, { ent, products }) => {
  const pr = (products || []).filter(p => X.AUDIT_PRODUCTS.includes(p)); if (!pr.length) err('Choisis au moins un produit.'); if (!['aurora', 'all'].includes(ent)) err('Entité inconnue.');
  const id = A['doc.add'](L, { name: `Export de déploiement pour l'auditeur (${ent === 'all' ? 'toutes entités' : X.ENTITIES[ent]})`, cat: 'Rapport', text: '' });
  Q.doc(L, id).body = { kind: 'audit', ent, products: pr }; L.auditExports.push({ doc: id, ent, products: pr, date: L.today }); X.log(L, 'audit', `Export de déploiement généré (${pr.join(', ')}).`); return id;
};
A['report.save'] = (L, { name, ind }) => { if (!String(name || '').trim()) err('Le nom du rapport est obligatoire.'); const k = (ind || []).filter(x => X.INDICATORS.some(i => i[0] === x)); if (!k.length) err('Choisis au moins un indicateur.'); const ex = L.reports.find(r => r.name === name.trim()); if (ex) ex.ind = k; else L.reports.push({ id: ++L.seq.report, name: name.trim(), ind: k, date: L.today }); X.log(L, 'report', `Rapport « ${name.trim()} » enregistré (${k.length} indicateurs).`); return true; };
A['seen'] = (L, { k }) => { L.seen[k] = true; return true; };

X.act = function (L, op, args) {
  const f = A[op]; if (!f) err('Action inconnue : ' + op);
  const r = f(L, args || {});
  L.ops.push([op, args || {}]);
  return r;
};
X.seen = (L, k) => { if (!L.seen[k]) { L.seen[k] = true; L.ops.push(['seen', { k }]); } };

// ===================================================================== assistants pour les objectifs
X.api = {
  q: Q,
  byName: (L, n) => Q.byName(L, n),
  active: L => L.assets.filter(a => !a.del),
  ticketWith: (L, t, id) => L.tickets.some(k => k.items.some(i => i.t === t && String(i.id) === String(id))),
  linked: (L, doc, t, id) => { const d = Q.doc(L, doc); return !!d && d.links.some(k => k.t === t && String(k.id) === String(id)); },
  seen: (L, k) => !!L.seen[k],
  route: L => (L.ui && L.ui.route) || '',
};

// ===================================================================== cycle de vie d'une mission
// Les missions s'enchaînent : la mission n part de l'état laissé par les solutions des missions 1 à n−1.
// labs.js enregistre ses solutions dans X.SOLVES (référence gardée dans l'espace du cours, G.LABS disparaît après le chargement).
X.SOLVES = {}; X.SETUPS = {};
X.createLab = function (spec = {}) {
  const L = base(); USERMAP = {}; L.users.forEach(u => { USERMAP[u.login] = u.name; });
  const n = +spec.n || 1;
  for (let k = 1; k < n; k++) { const f = X.SOLVES[k]; if (f) f(L, X.api); }
  if (X.SETUPS[n]) X.SETUPS[n](L);
  L.ops = []; L.seen = {}; L.log = []; L.id = spec.id || 'lab'; L.n = n;
  L.ui = { route: (spec.console && spec.console.start) || 'home' };
  return L;
};
X.snapshot = L => JSON.stringify({ v: 1, n: L.n, ops: L.ops, seen: L.seen, ui: L.ui, log: L.log.slice(-60) });
X.restore = function (spec, snap) {
  let s = snap; try { if (typeof s === 'string') s = JSON.parse(s); } catch (e) { s = null; }
  const L = X.createLab(spec); if (!s || s.v !== 1 || !Array.isArray(s.ops)) return L;
  for (const [op, args] of s.ops) { try { X.act(L, op, args); } catch (e) { /* opération devenue invalide : ignorée */ } }
  L.seen = Object.assign(L.seen, s.seen || {}); L.ui = s.ui || L.ui; L.log = s.log || L.log;
  return L;
};
if (typeof module !== 'undefined') module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);

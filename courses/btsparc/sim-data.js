/* Uptime · Gérer le parc informatique (BTS SIO SISR) — le monde de départ : la boutique et la billetterie d'Aurora, novembre 2026.
   X.world() construit l'état initial (toujours identique) ; X.SETUPS[n] ajoute ce qui arrive entre deux missions (livraison, départ, vol…).
   C'est le seul fichier du moteur qui parle d'Aurora : un autre cours le remplace par le sien. */
(function (G) {
'use strict';
const X = G.GP, { serialGen, p2 } = X.util;

X.SERVER = 'https://parc.aurora-sport.fr';
X.AGENT = '1.21';
// date du jour dans la console, mission par mission
X.DAYS = { 1: '2026-11-16', 2: '2026-11-17', 3: '2026-11-18', 4: '2026-11-23', 5: '2026-11-25', 6: '2026-11-30', 7: '2026-12-03', 8: '2026-12-14' };

// ===================================================================== logiciels remontés par l'agent : clé → [nom, éditeur, version]
X.SOFT = {
  m365: ['Microsoft 365 Apps for business - fr-fr', 'Microsoft Corporation', '16.0'],
  edge: ['Microsoft Edge', 'Microsoft Corporation', '142.0'],
  zip: ['7-Zip 25.01 (x64)', 'Igor Pavlov', '25.01'],
  vlc: ['VLC media player', 'VideoLAN', '3.0.21'],
  acro: ['Adobe Acrobat (64-bit)', 'Adobe', '25.001'],
  bil: ['Billetix Guichet 9', 'Billetix', '9.6.1'],
  cai: ['Caisséo Encaissement 4', 'Caisséo', '4.2'],
  agent: ['GLPI Agent 1.21', 'Teclib\'', '1.21'],
  rar: ['WinRAR 7.13 (64-bit)', 'win.rar GmbH', '7.13.0'],
  any: ['AnyDesk', 'AnyDesk Software GmbH', '9.5'],
  qbt: ['qBittorrent', 'The qBittorrent project', '5.1.2'],
  spot: ['Spotify', 'Spotify AB', '1.2'],
};

// ===================================================================== personnes
const USERS = [
  ['alternant.sio', 'Toi (alternance)', 'Informatique', 'Alternant BTS SIO SISR'], ['lea.martin', 'Léa Martin', 'Informatique', 'Technicienne, centre de services'],
  ['hugo.bernard', 'Hugo Bernard', 'Informatique', 'Technicien, centre de services'], ['karim.haddad', 'Karim Haddad', 'Informatique', 'DSI'],
  ['claire.dubois', 'Claire Dubois', 'Finance', 'Directrice administrative et financière'], ['emma.fontaine', 'Emma Fontaine', 'Communication', 'Chargée de communication'],
  ['sonia.pereira', 'Sonia Pereira', 'Boutique', 'Responsable de la boutique'], ['theo.lambert', 'Théo Lambert', 'Boutique', 'Vendeur, arrivé le 02/11/2026'],
  ['marie.faure', 'Marie Faure', 'Boutique', 'Vendeuse'], ['julien.petit', 'Julien Petit', 'Boutique', 'Vendeur'],
  ['antoine.renaud', 'Antoine Renaud', 'Billetterie', 'Responsable de la billetterie'], ['sarah.girard', 'Sarah Girard', 'Billetterie', 'Guichetière'],
  ['maxime.roche', 'Maxime Roche', 'Billetterie', 'Guichetier'], ['elsa.nguyen', 'Elsa Nguyen', 'Billetterie', 'Chargée des abonnements'],
  ['lina.caron', 'Lina Caron', 'Billetterie', 'Chargée des ventes, arrivée le 23/11/2026'], ['pascal.huet', 'Pascal Huet', 'Boutique', 'Vendeur, parti le 30/09/2026', '2026-09-30'],
];

// ===================================================================== fournisseurs
const SUPPLIERS = [
  [1, 'Distrinet', 'Revendeur', 'Lyon', '04 72 00 41 00', 'commandes@distrinet.example', 'Vend à Aurora les ordinateurs, les écrans et les abonnements Microsoft et Adobe.'],
  [2, 'Ondalis', 'Intégrateur', 'Lyon', '04 26 00 55 40', 'support@ondalis.example', 'Prestataire informatique d\'Aurora : installe, relie et maintient les systèmes. Auteur du référentiel de gestion du parc.'],
  [3, 'Billetix', 'Éditeur', 'Nantes', '02 40 00 90 30', 'support@billetix.example', 'Écrit et fait évoluer le logiciel de billetterie.'],
  [4, 'Bureautix', 'Loueur', 'Lyon', '04 72 00 08 08', 'contrats@bureautix.example', 'Loue des imprimantes et assure leur entretien.'],
  [5, 'Recyclea', 'Reconditionneur', 'Vénissieux', '04 78 00 21 60', 'enlevements@recyclea.example', 'Reprend les vieux appareils, efface les données, répare ou recycle.'],
];

// ===================================================================== documents de référence, présents dès le départ
const REFERENTIEL = { kind: 'ref', intro: 'Référentiel de gestion du parc d\'Aurora, version 4, rédigé avec Ondalis. Il s\'inspire du guide d\'hygiène informatique de l\'ANSSI, des bonnes pratiques ITIL 4 et de la famille de normes ISO/IEC 19770.', secs: [
  ['1. Noms des éléments', ['Poste fixe de la boutique : AUR-BTQ- suivi de deux chiffres. Poste fixe de la billetterie : AUR-BIL- suivi de deux chiffres.', 'Caisse : AUR-CAI- suivi de deux chiffres. Ordinateur portable : AUR-LT- suivi de quatre chiffres.', 'Écran : ECR- et trois chiffres. Imprimante : IMP-BTQ-, IMP-BIL- ou IMP-SIE- et deux chiffres. Commutateur : SW- et borne Wi-Fi : AP-, avec le même code de lieu.', 'Un nouvel élément prend le premier numéro libre après le dernier utilisé. Un numéro ne sert jamais deux fois.']],
  ['2. Champs obligatoires d\'une fiche', ['Nom, statut, lieu, numéro de série, numéro d\'inventaire.', 'Numéro d\'inventaire : AUR-, deux lettres (PF poste fixe, PC portable, EC écran, IM imprimante, RX réseau), l\'année, trois chiffres. Il est écrit sur l\'étiquette collée par Aurora.']],
  ['3. Statuts', ['En stock, En service, En réparation, Retour fournisseur, À localiser, En attente d\'effacement, Réformé, Volé ou perdu.', 'Un élément introuvable pendant le tour physique passe en « À localiser ». On ne le met pas à la corbeille.']],
  ['4. Corbeille', ['La corbeille sert aux fiches créées par erreur : doublons et fautes de saisie. Entre deux fiches du même appareil, on garde celle que l\'inventaire automatique alimente.']],
  ['5. Sortie du parc', ['Aucun élément qui a contenu des données ne passe en « Réformé » sans un certificat d\'effacement ou de destruction, avec exactement son numéro de série, rattaché à sa fiche.']],
  ['6. Ordinateurs portables : exigences minimales', ['Windows 11 Professionnel, 16 Go de mémoire, recharge en USB-C, Wi-Fi 6 (une génération récente du Wi-Fi), garantie de 36 mois sur site.', 'Un portable livré qui ne respecte pas ces exigences repart chez le fournisseur.']],
  ['7. Logiciels', ['Un logiciel payant n\'est installé que si une licence est enregistrée, avec sa facture.', 'Compression de fichiers : 7-Zip, libre et gratuit. Prise en main à distance : uniquement l\'outil du centre de services.']],
] };
const CHARTE = { kind: 'ref', intro: 'Charte d\'utilisation des ressources numériques d\'Aurora, annexée au règlement intérieur. En vigueur depuis le 01/07/2025.', secs: [
  ['Article 2. Matériel', ['Seul le matériel fourni ou autorisé par le service informatique se connecte au réseau interne. Les appareils personnels utilisent le réseau « Aurora-Invités ».']],
  ['Article 3. Logiciels', ['L\'utilisateur n\'installe pas lui-même de logiciel de partage de fichiers, de prise en main à distance ou sans licence. Il en fait la demande au centre de services.']],
  ['Article 4. Usage personnel', ['Un usage personnel raisonnable est toléré s\'il ne gêne ni le travail, ni la sécurité : consulter un site, écouter de la musique. Les dossiers et messages personnels portent la mention « PERSONNEL ».']],
  ['Article 6. Contrôles', ['Le service informatique contrôle les logiciels installés et les appareils connectés au moyen de l\'outil de gestion de parc. Il n\'ouvre pas les dossiers et messages identifiés comme personnels, sauf dans les cas prévus par la loi.']],
  ['Article 7. Suites', ['Un écart est signalé au centre de services. Seule la direction, avec les ressources humaines, décide des suites.']],
] };
const REGISTRE_CHARTE = { kind: 'table', heads: ['Étape', 'Date', 'Preuve conservée'], rows: [
  ['Avis du comité social et économique (CSE)', '15/05/2025', 'Procès-verbal de réunion'], ['Envoi à l\'inspection du travail', '22/05/2025', 'Accusé de réception'], ['Dépôt au greffe du conseil de prud\'hommes', '22/05/2025', 'Récépissé'],
  ['Information du personnel (intranet et panneaux)', '26/05/2025', 'Capture datée, photo'], ['Entrée en vigueur', '01/07/2025', 'Plus d\'un mois après les formalités'], ['Remise aux nouveaux arrivants', 'à chaque arrivée', 'Accusé de lecture signé. Théo Lambert : signé le 02/11/2026'],
], note: 'Registre tenu par les ressources humaines. Copie remise au service informatique.' };
const PROCEDURE = { kind: 'ref', intro: 'Contrôler le respect de la charte, version 2. Rédigée par Léa Martin, validée par Karim Haddad et les ressources humaines.', secs: [
  ['Ce qu\'on regarde', ['La liste des logiciels installés (Parc > Logiciels) et les appareils inconnus vus sur le réseau (Parc > Actifs non gérés). Rien d\'autre.']],
  ['Ce qu\'on ne fait pas', ['Ouvrir un dossier ou un message personnel. Fouiller un appareil personnel. Accuser, sanctionner, ou en parler aux collègues.']],
  ['Comment on signale', ['Un ticket par constat, de type Incident, catégorie « Écart à la charte », rattaché à l\'élément concerné et attribué à Léa Martin.', 'La description donne des faits : quoi, où, quand, quel article. Pas d\'opinion, pas de supposition.', 'On classe aussi le logiciel en « Non autorisé » dans la liste des logiciels.']],
] };

// ===================================================================== construction du monde
const DELL = { mfr: 'Dell Inc.', model: 'OptiPlex 7010 Micro', type: 'Fixe' };
const PF = { os: 'Windows 11 Professionnel', ram: 16, cpu: 'Intel Core i5-13500T', disk: 'SSD 256 Go' };
const LEN = { mfr: 'LENOVO', model: 'ThinkPad T14 Gen 5', type: 'Portable', os: 'Windows 11 Professionnel', ram: 16, cpu: 'Intel Core Ultra 5 125U', disk: 'SSD 512 Go' };
const BASE = 'edge,zip,agent';

X.world = () => {
  const L = {
    v: 1, today: X.DAYS[1], me: 'alternant.sio', n: 1,
    users: USERS.map(([login, name, dept, title, left]) => ({ login, name, dept, title, left: left || '' })),
    locations: ['Boutique > Surface de vente', 'Boutique > Bureau', 'Boutique > Réserve', 'Stade > Billetterie', 'Stade > Bureau de la billetterie', 'Siège > Bureaux', 'Siège > Stock informatique'],
    suppliers: SUPPLIERS.map(([id, name, type, town, phone, mail, note]) => ({ id, name, type, town, phone, mail, note })),
    assets: [], unmanaged: [], contracts: [], lics: [], docs: [], tickets: [], swCat: { m365: 'Autorisé, sous licence', edge: 'Autorisé, libre ou gratuit', vlc: 'Autorisé, libre ou gratuit', agent: 'Autorisé, libre ou gratuit' },
    inv: { on: false, waiting: [], files: [], log: [] }, host: null,
    seq: { asset: 0, doc: 0, supplier: 5, contract: 0, lic: 0, ticket: 1840 }, ops: [], seen: {}, ui: { route: 'home' },
  };
  const sn = serialGen(1207);
  const add = o => { const a = X.newAsset(Object.assign({ id: ++L.seq.asset }, o)); a.h.push({ d: '2026-10-05', by: 'Hugo Bernard', f: 'Création', o: '', n: 'Repris du tableur de 2024' }); L.assets.push(a); return a; };
  const doc = (name, cat, date, body, links = []) => { L.docs.push({ id: ++L.seq.doc, name, cat, date, by: 'hugo.bernard', file: X.util.norm(name).replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/-+$/, '') + '.pdf', body, links }); };
  // poste avec agent : la fiche vient du tableur ; ce que l'agent sait attend que le serveur accepte les inventaires
  const pc = (o, probe) => { const a = add(o); L.inv.waiting.push(Object.assign({ name: a.name, serial: a.serial, mfr: a.mfr, model: a.model, type: a.type }, probe)); return a; };

  // ---------------- boutique : postes fixes (le 07 a été remplacé en octobre, sans fiche ni agent)
  for (const n of [1, 2, 3, 4, 6]) pc({ name: 'AUR-BTQ-' + p2(n), ...DELL, serial: sn('', 7), inv: `AUR-PF-2023-${p2(12 + n).padStart(3, '0')}`, status: 'En service', loc: 'Boutique > Surface de vente', group: 'Boutique', ic: { supplier: 1, buy: '2023-08-21', value: 640, wStart: '2023-09-08', wMonths: 36 } }, { ...PF, sw: BASE + ',m365' + (n === 4 ? ',any' : n === 1 ? ',vlc' : ''), contact: 'boutique' });
  add({ name: 'AUR-BTQ-05', ...DELL, serial: 'H7KORT3', inv: 'AUR-PF-2023-017', status: 'En service', loc: 'Boutique > Surface de vente', group: 'Boutique', ic: { supplier: 1, buy: '2023-08-21', value: 640, wStart: '2023-09-08', wMonths: 36 }, comment: 'Numéro de série recopié à la main depuis l\'étiquette.' });
  L.inv.waiting.push({ name: 'AUR-BTQ-05', serial: 'H7K0RT3', mfr: DELL.mfr, model: DELL.model, type: DELL.type, ...PF, sw: BASE + ',m365', contact: 'boutique' });
  add({ name: 'AUR-BTQ-08', ...DELL, serial: sn('', 7), inv: 'AUR-PF-2023-020', status: 'En service', loc: 'Boutique > Surface de vente', group: 'Boutique', ic: { supplier: 1, buy: '2023-08-21', value: 640, wStart: '2023-09-08', wMonths: 36 } });
  L.inv.waiting.push({ name: 'PC-ACCUEIL', serial: '4JX9VN3', mfr: DELL.mfr, model: DELL.model, type: DELL.type, ...PF, sw: BASE + ',m365', contact: 'boutique' });
  pc({ name: 'AUR-CAI-02', mfr: 'HP', model: 'Engage One Pro', type: 'Caisse', serial: '8CC3140K7D', inv: 'AUR-PF-2024-002', status: 'En service', loc: 'Boutique > Surface de vente', group: 'Boutique', ic: { supplier: 1, buy: '2024-03-04', value: 1480, wStart: '2024-03-20', wMonths: 36 } }, { os: 'Windows 11 IoT Entreprise LTSC 2024', ram: 8, cpu: 'Intel Core i3-10100E', disk: 'SSD 256 Go', sw: 'edge,cai,agent', contact: 'caisse' });
  // ---------------- billetterie : douze guichets
  for (let n = 1; n <= 12; n++) pc({ name: 'AUR-BIL-' + p2(n), ...DELL, serial: sn('', 7), inv: `AUR-PF-2023-${p2(n).padStart(3, '0')}`, status: 'En service', loc: 'Stade > Billetterie', group: 'Billetterie', ic: { supplier: 1, buy: '2023-08-21', value: 640, wStart: '2023-09-08', wMonths: 36 } }, { ...PF, sw: BASE + ',bil' + (n === 3 || n === 7 ? ',rar' : ''), contact: 'guichet' });
  // ---------------- portables
  const old = { mfr: 'LENOVO', model: 'ThinkPad T14 Gen 2', type: 'Portable', status: 'En attente d\'effacement', loc: 'Siège > Stock informatique', ic: { supplier: 1, buy: '2021-04-12', value: 980, wStart: '2021-04-30', wMonths: 36, use: '2021-05-12' } };
  add({ ...old, name: 'AUR-LT-0058', serial: 'PF2X8D4M', inv: 'AUR-PC-2021-058' }); add({ ...old, name: 'AUR-LT-0059', serial: 'PF2W6B8R', inv: 'AUR-PC-2021-059' });
  const mid = { mfr: 'LENOVO', model: 'ThinkPad T14 Gen 3', type: 'Portable', status: 'En service', ic: { supplier: 1, buy: '2022-05-20', value: 1010, wStart: '2022-06-07', wMonths: 36, use: '2022-06-20' } };
  const midP = { os: 'Windows 11 Professionnel', ram: 16, cpu: 'Intel Core i5-1235U', disk: 'SSD 512 Go' };
  pc({ ...mid, name: 'AUR-LT-0061', serial: 'PF3M2T9K', inv: 'AUR-PC-2022-061', loc: 'Boutique > Bureau', user: 'sonia.pereira' }, { ...midP, sw: BASE + ',m365,acro', contact: 'sonia.pereira' });
  pc({ ...mid, name: 'AUR-LT-0062', serial: 'PF3M7H2V', inv: 'AUR-PC-2022-062', loc: 'Stade > Bureau de la billetterie', user: 'antoine.renaud' }, { ...midP, sw: BASE + ',m365', contact: 'antoine.renaud' });
  add({ ...mid, name: 'AUR-LT-0064', serial: 'PF3N5C1Q', inv: 'AUR-PC-2022-064', loc: 'Boutique > Bureau', user: '', group: 'Boutique', comment: 'Portable de prêt de la boutique.' });
  // trois portables livrés en octobre et préparés par Ondalis : personne n'a créé leurs fiches
  [['0071', 'PF4C8J3N', 'elsa.nguyen', ',m365,spot'], ['0072', 'PF4C8J6X', 'sarah.girard', ',m365,bil'], ['0073', 'PF4C8K1B', 'maxime.roche', ',m365,qbt']].forEach(([n, serial, contact, sw]) => L.inv.waiting.push({ name: 'AUR-LT-' + n, serial, ...LEN, sw: BASE + sw, contact }));
  // ---------------- écrans, imprimantes, réseau, périphériques, téléphones
  for (let n = 21; n <= 30; n++) add({ it: 'Monitor', name: 'ECR-0' + n, type: 'Écran 24 pouces', mfr: 'Dell Inc.', model: 'P2425H', serial: sn('CN0', 7), inv: 'AUR-EC-2024-0' + n, status: 'En service', loc: n < 25 ? 'Boutique > Surface de vente' : 'Stade > Billetterie' });
  add({ it: 'Monitor', name: 'ECR-031', type: 'Écran 24 pouces', mfr: 'Dell Inc.', model: 'P2425H', serial: '', inv: 'AUR-EC-2024-031', comment: 'Fiche commencée puis abandonnée : statut, lieu et numéro de série manquants.' });
  add({ it: 'Printer', name: 'IMP-BIL-01', type: 'Ticket de caisse', mfr: 'EPSON', model: 'TM-T88VII', serial: 'X9FT014882', inv: 'AUR-IM-2025-001', status: 'En service', loc: 'Stade > Billetterie' });
  add({ it: 'Printer', name: 'IMP-BIL-02', type: 'Laser', mfr: 'HP', model: 'LaserJet Pro 4002dn', serial: 'VNB3K01188', inv: 'AUR-IM-2023-002', status: 'En service', loc: 'Stade > Bureau de la billetterie', comment: 'Louée à Bureautix.' });
  add({ it: 'NetworkEquipment', name: 'SW-BTQ-01', type: 'Commutateur', mfr: 'Cisco', model: 'C1200-24P-4G', serial: 'DNI2740A1XK', inv: 'AUR-RX-2024-001', status: 'En service', loc: 'Boutique > Réserve' });
  add({ it: 'NetworkEquipment', name: 'AP-BTQ-01', type: 'Borne Wi-Fi', mfr: 'Cisco', model: 'C9105AXI', serial: 'KWC26120QZ7', inv: 'AUR-RX-2024-002', status: 'En service', loc: 'Boutique > Surface de vente' });
  add({ it: 'Peripheral', name: 'LEC-01', type: 'Lecteur de codes-barres', mfr: 'Zebra', model: 'DS2208', serial: '23145010502981', inv: 'AUR-PE-2024-001', status: 'En service', loc: 'Boutique > Surface de vente' });
  add({ it: 'Phone', name: 'TEL-0014', type: 'Smartphone', mfr: 'Samsung', model: 'Galaxy A56', serial: 'RZCY40QK7TB', inv: 'AUR-TE-2025-014', status: 'En service', loc: 'Boutique > Bureau', user: 'sonia.pereira' });
  L.unmanaged = [
    { id: 1, name: 'switch-3f9a21', ip: '10.20.60.12', mac: '6c:29:d2:3f:9a:21', mfr: 'Cisco', guess: 'Équipement réseau', seen: '2026-11-17', to: 0 },
    { id: 2, name: 'PORTABLE-THEO', ip: '10.20.60.143', mac: '3c:7c:3f:a8:90:12', mfr: 'ASUSTeK COMPUTER INC.', guess: 'Ordinateur', seen: '2026-11-17', to: 0 },
  ];
  // ---------------- le poste sans agent et la caisse sans réseau
  L.host = { name: 'AUR-BTQ-07', installed: false, server: '', last: '', asset: 0, log: [], probe: { name: 'AUR-BTQ-07', serial: 'C6P2WX4', mfr: DELL.mfr, model: 'Pro Micro QCM1250', type: 'Fixe', os: 'Windows 11 Professionnel', ram: 16, cpu: 'Intel Core Ultra 5 235T', disk: 'SSD 512 Go', sw: 'edge,zip,m365,agent', contact: 'boutique' } };
  L.inv.files = [{ name: 'AUR-CAI-01-2026-11-17.json', done: false, probe: { name: 'AUR-CAI-01', serial: '8CC3140K2M', mfr: 'HP', model: 'Engage One Pro', type: 'Caisse', os: 'Windows 11 IoT Entreprise LTSC 2024', ram: 8, cpu: 'Intel Core i3-10100E', disk: 'SSD 256 Go', sw: 'cai', contact: 'caisse' } }];
  // ---------------- licences et contrats déjà enregistrés
  L.lics = [
    { id: 1, name: 'Microsoft 365 Business Premium', sw: 'm365', type: 'Abonnement, par utilisateur', qty: 12, expire: '2027-01-31', supplier: 1, over: false, items: [], users: ['sonia.pereira', 'theo.lambert', 'marie.faure', 'julien.petit', 'antoine.renaud', 'sarah.girard', 'maxime.roche', 'elsa.nguyen'] },
    { id: 2, name: 'Adobe Acrobat Pro', sw: 'acro', type: 'Abonnement, par utilisateur', qty: 3, expire: '2027-06-30', supplier: 1, over: false, items: [], users: ['sonia.pereira', 'emma.fontaine', 'pascal.huet'] },
  ]; L.seq.lic = 2;
  L.contracts = [
    { id: 1, name: 'Assistance informatique de la boutique et de la billetterie', num: 'OND-2025-31', type: 'Prestation de service', supplier: 2, begin: '2025-07-01', duration: 24, notice: 3, period: 12, renewal: 'Tacite', alert: 'Préavis', status: 'En cours', cost: 9600, comment: '', items: [] },
    { id: 2, name: 'Location de l\'imprimante du bureau de la billetterie', num: 'BX-2023-118', type: 'Location', supplier: 4, begin: '2023-02-01', duration: 36, notice: 1, period: 12, renewal: 'Tacite', alert: 'Aucune', status: 'En cours', cost: 540, comment: '', items: [L.assets.find(a => a.name === 'IMP-BIL-02').id] },
  ]; L.seq.contract = 2;
  // ---------------- documents
  doc('Référentiel de gestion du parc, version 4', 'Référentiel', '2026-09-01', REFERENTIEL);
  doc('Étiquettes à enregistrer (photos de Hugo)', 'Relevé', '2026-11-16', { kind: 'labels', labels: [
    { t: 'Imprimante du bureau de la boutique', brand: 'HP LaserJet Pro 4002dn', lines: [['Product No.', '2Z605F'], ['Serial No.', 'VNB3K07215'], ['MAC', 'B0:5C:DA:71:4E:08'], ['220-240V~', '50/60Hz 3A']], sticker: 'AUR-IM-2026-004' },
    { t: 'Écran neuf, dans son carton', brand: 'DELL P2425H', lines: [['Model', 'P2425Hc'], ['S/N', 'CN07HKTR9'], ['Rev.', 'A02'], ['100-240V~', '50/60Hz 1.5A']], sticker: 'AUR-EC-2024-031' },
  ], note: 'L\'imprimante marche, posée dans le bureau de Sonia. L\'écran attend en réserve, personne ne s\'en sert.' });
  doc('Charte d\'utilisation des ressources numériques', 'Charte et procédures', '2025-07-01', CHARTE);
  return L;
};

// ===================================================================== ce qui arrive entre deux missions
const pushDoc = (L, name, cat, body, links) => { L.docs.push({ id: ++L.seq.doc, name, cat, date: L.today, by: 'hugo.bernard', file: X.util.norm(name).replace(/[^a-z0-9]+/g, '-').slice(0, 40).replace(/-+$/, '') + '.pdf', body, links: links || [] }); };
X.SETUPS[3] = L => pushDoc(L, 'Relevé du tour physique : boutique et portables de la billetterie', 'Relevé', { kind: 'table', heads: ['Étiquette lue', 'Numéro de série', 'N° d\'inventaire', 'Lieu', 'Remarque'], rows: [
  ...L.assets.filter(a => /^AUR-BTQ-0[1346]$/.test(a.name)).map(a => [a.name, a.serial, a.inv, 'Boutique > Surface de vente', '']),
  ['AUR-BTQ-02', L.assets.find(a => a.name === 'AUR-BTQ-02').serial, 'AUR-PF-2023-014', 'Boutique > Bureau', 'Déplacé cet été pour Sonia'],
  ['AUR-BTQ-05', 'H7K0RT3', 'AUR-PF-2023-017', 'Boutique > Surface de vente', 'Le 4e caractère est un zéro, pas la lettre O'],
  ['AUR-BTQ-07', 'C6P2WX4', 'AUR-PF-2026-021', 'Boutique > Surface de vente', ''],
  ['aucune', '4JX9VN3', 'AUR-PF-2023-021', 'Boutique > Surface de vente', 'Affiche « PC-ACCUEIL ». Jamais renommé'],
  ['AUR-CAI-01', '8CC3140K2M', 'AUR-PF-2024-001', 'Boutique > Surface de vente', ''], ['AUR-CAI-02', '8CC3140K7D', 'AUR-PF-2024-002', 'Boutique > Surface de vente', ''],
  ['SW-BTQ-01', 'DNI2740A1XK', 'AUR-RX-2024-001', 'Boutique > Réserve', ''], ['SW-BTQ-02', 'DNI2913C4PZ', 'AUR-RX-2026-003', 'Boutique > Réserve', 'Second commutateur, posé par Ondalis cet été'],
  ['AUR-LT-0061', 'PF3M2T9K', 'AUR-PC-2022-061', 'Boutique > Bureau', ''],
  ['AUR-LT-0071', 'PF4C8J3N', 'AUR-PC-2026-071', 'Stade > Bureau de la billetterie', ''], ['AUR-LT-0072', 'PF4C8J6X', 'AUR-PC-2026-072', 'Stade > Bureau de la billetterie', ''], ['AUR-LT-0073', 'PF4C8K1B', 'AUR-PC-2026-073', 'Stade > Bureau de la billetterie', ''],
], note: 'Tour fait le 17/11/2026 avec Hugo, pièce par pièce, tiroirs et réserve compris. Tout ce qui a été vu est dans cette liste. Écrans, imprimantes et guichets ont été pointés à part : rien à signaler.' });

X.SETUPS[4] = L => {
  [['0081', 'PF5D2G7H'], ['0082', 'PF5D2G9P'], ['0083', 'PF5D2H1T'], ['0084', 'PF5D2H4W']].forEach(([n, serial]) => X.receive(L, Object.assign({ name: 'AUR-LT-' + n, serial }, LEN, { model: 'ThinkPad T14 Gen 6', cpu: 'Intel Core Ultra 5 225U', sw: BASE + ',m365' }, n === '0084' ? { os: 'Windows 11 Famille', ram: 8 } : {}), 'Agent'));
  L.assets.filter(a => /^AUR-LT-008/.test(a.name)).forEach(a => { a.inv = 'AUR-PC-2026-' + a.name.slice(-3); a.h[0].n = 'Ajout par l\'inventaire automatique, étiquette collée par Hugo'; });
  pushDoc(L, 'Bon de livraison BL-61180 (4 portables)', 'Bon de livraison', { kind: 'table', heads: ['Désignation', 'Numéro de série'], rows: [['ThinkPad T14 Gen 6', 'PF5D2G7H'], ['ThinkPad T14 Gen 6', 'PF5D2G9P'], ['ThinkPad T14 Gen 6', 'PF5D2H1T'], ['ThinkPad T14 Gen 6', 'PF5D2H4W']], note: 'Distrinet, livraison du 20/11/2026. Commande CMD-2026-0147 passée le 02/11/2026. 4 portables ThinkPad T14 Gen 6 avec Windows 11 Professionnel et 16 Go de mémoire. Garantie 36 mois sur site à partir du 20/11/2026.' });
  pushDoc(L, 'Facture F-2026-3391 (4 portables)', 'Facture', { kind: 'invoice', lines: [['ThinkPad T14 Gen 6, Windows 11 Pro, 16 Go, garantie 36 mois sur site', 4, 1090]], note: 'Distrinet, facture du 20/11/2026, commande CMD-2026-0147.' });
  pushDoc(L, 'Certificat d\'effacement Recyclea du 19/11/2026', 'Certificat d\'effacement', { kind: 'table', heads: ['Appareil', 'Numéro de série', 'Méthode', 'Résultat'], rows: [['ThinkPad T14 Gen 2', 'PF2X8D4M', 'Effacement sécurisé du SSD', 'Réussi, vérifié'], ['ThinkPad T14 Gen 2', 'PF2W6B3R', 'Effacement sécurisé du SSD', 'Réussi, vérifié']], note: 'Recyclea, Vénissieux. Les appareils sont ensuite reconditionnés ou confiés à la filière de recyclage des déchets électroniques (DEEE).' });
};
X.SETUPS[5] = L => pushDoc(L, 'Facture BTX-2026-0905 : Billetix Guichet 9', 'Facture', { kind: 'invoice', lines: [['Billetix Guichet 9, abonnement annuel, licence par poste installé', 12, 210]], note: 'Billetix, facture du 05/09/2026. Période du 01/09/2026 au 31/08/2027. Chaque poste sur lequel le logiciel est installé consomme une licence.' });
X.SETUPS[6] = L => {
  pushDoc(L, 'Contrat Caisséo MNT-2026-208 (signé)', 'Contrat', { kind: 'ref', intro: 'Contrat de maintenance des caisses, entre Aurora (le client) et Caisséo, mainteneur, 12 rue des Docks, 69009 Lyon, 04 78 00 63 63.', secs: [
    ['Article 1. Objet', ['Maintenance de deux caisses enregistreuses, numéros de série 8CC3140K2M et 8CC3140K7D : déplacement, pièces et main-d\'œuvre.']],
    ['Article 3. Durée', ['Le contrat commence le 1er décembre 2026, pour une durée initiale de 24 mois.']],
    ['Article 4. Reconduction', ['À la fin de cette durée, il se reconduit tacitement par périodes de 12 mois, sauf si l\'une des parties le dénonce par lettre recommandée avec un préavis de 3 mois.']],
    ['Article 6. Engagements', ['Intervention sur place dans les 4 heures ouvrées après l\'appel (garantie de temps d\'intervention). Remise en service sous 8 heures ouvrées (garantie de temps de rétablissement), ou prêt d\'une caisse. Pénalité : 5 % de la redevance mensuelle par heure de retard.']],
    ['Article 8. Prix', ['Redevance annuelle : 780 € hors taxes pour les deux caisses.']]] });
  pushDoc(L, 'Lettre recommandée à Bureautix (dénonciation du contrat BX-2023-118)', 'Courrier', { kind: 'text', text: ['Lettre recommandée avec accusé de réception, signée par Karim Haddad et postée le 30/11/2026.', 'Aurora dénonce le contrat de location BX-2023-118. Il prendra fin à l\'échéance de la période en cours, le 31/01/2027. L\'imprimante sera rendue à cette date.'] });
};
X.SETUPS[7] = L => {
  pushDoc(L, 'Contrôler le respect de la charte : procédure, version 2', 'Charte et procédures', PROCEDURE);
  pushDoc(L, 'Registre de mise en place de la charte', 'Charte et procédures', REGISTRE_CHARTE);
};
X.SETUPS[8] = L => {
  const bil6 = X.q.byName(L, 'AUR-BIL-06'), bil9 = X.q.byName(L, 'AUR-BIL-09');
  X.receive(L, { name: 'DESKTOP-5TR8KQ2', serial: bil6.serial, sw: bil6.sw }, 'Agent');       // réinstallé par un remplaçant qui a oublié le nom
  X.receive(L, { name: 'AUR-BIL-09', serial: bil9.serial, sw: bil9.sw + ',any' }, 'Agent');
  const id = X.receive(L, Object.assign({ name: 'AUR-LT-0085', serial: 'PF5F1B6J' }, LEN, { model: 'ThinkPad T14 Gen 6', cpu: 'Intel Core Ultra 5 225U', sw: BASE + ',m365' }), 'Agent');
  X.q.asset(L, id).inv = 'AUR-PC-2026-085';
  pushDoc(L, 'Bon de livraison BL-61544 (échange du portable non conforme)', 'Bon de livraison', { kind: 'table', heads: ['Désignation', 'Numéro de série'], rows: [['ThinkPad T14 Gen 6', 'PF5F1B6J']], note: 'Distrinet, livraison du 10/12/2026, en échange du portable PF5D2H4W. Commande CMD-2026-0147. Garantie 36 mois sur site à partir du 10/12/2026.' });
  pushDoc(L, 'Récépissé de dépôt de plainte : vol au guichet 12', 'Courrier', { kind: 'text', text: ['Plainte déposée le 12/12/2026 par Antoine Renaud pour le compte d\'Aurora, après l\'effraction de la nuit du 11 au 12/12/2026.', `Matériel volé : un poste fixe Dell OptiPlex 7010 Micro, numéro de série ${X.q.byName(L, 'AUR-BIL-12').serial}, étiquette AUR-BIL-12.`] });
  pushDoc(L, 'Contrat Billetix BTX-SUP-2025-044 (signé)', 'Contrat', { kind: 'ref', intro: 'Contrat de support du logiciel Billetix Guichet, entre Aurora et Billetix.', secs: [['Article 4. Durée', ['Le contrat commence le 1er septembre 2025, pour une durée initiale de 36 mois.']], ['Article 5. Reconduction', ['Reconduction tacite par périodes de 12 mois, sauf dénonciation par lettre recommandée avec un préavis de 6 mois.']]] });
  L.contracts.push({ id: ++L.seq.contract, name: 'Support du logiciel de billetterie', num: 'BTX-SUP-2025-044', type: 'Support', supplier: 3, begin: '', duration: 0, notice: 0, period: 0, renewal: 'Jamais', alert: 'Aucune', status: 'En cours', cost: 9600, comment: 'Fiche créée à la hâte : dates à reprendre dans le contrat signé.', items: [] });
};
})(typeof window !== 'undefined' ? window : globalThis);

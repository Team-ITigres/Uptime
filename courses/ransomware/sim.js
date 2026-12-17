/* Uptime · Anatomie d'un rançongiciel — simulateur (sans DOM).
   Scénario fil rouge « Aurora » : de l'accès VPN d'un prestataire sans MFA au chiffrement de la nuit du 21 novembre 2026.
   Tout est DÉFENSIF : on modélise ce que voit et fait un défenseur (journaux, alertes, isolement, comptes, sauvegardes).
   Aucune commande offensive : les lignes de commande des attaquants sont tronquées ou masquées dans les traces.
   État = base déterministe (graine fixe) + journal d'opérations rejouable (snapshot / restore). */
(function (G) {
'use strict';
const RW = G.RW = G.RW || {};

// ===================================================================== utilitaires
const clone = o => JSON.parse(JSON.stringify(o));
const pad = n => String(n).padStart(2, '0');
// Heures « locales Paris » stockées comme des horodatages UTC naïfs (simulation déterministe).
const T = (d, h, m, s = 0, mo = 10) => Date.UTC(2026, mo, d, h, m, s);
const MIN = 60000, H = 60 * MIN, D = 24 * H;
const DAYS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const dt = t => { const d = new Date(t); return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`; };
const hm = t => { const d = new Date(t); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
const hms = t => { const d = new Date(t); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`; };
const day = t => { const d = new Date(t); return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
const longd = t => { const d = new Date(t); return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} à ${hm(t)}`; };
const iso = t => new Date(t).toISOString().replace('.000', '');
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const gb = b => b >= 1e9 ? (b / 1e9).toFixed(1).replace('.', ',') + ' Go' : b >= 1e6 ? (b / 1e6).toFixed(1).replace('.', ',') + ' Mo' : Math.round(b / 1e3) + ' Ko';
RW.util = { clone, pad, T, MIN, H, D, dt, hm, hms, day, longd, iso, gb };

RW.DOMAIN = 'aurora-sport.fr'; RW.AD = 'aurora.local'; RW.NB = 'AURORA';
RW.NOW = T(21, 4, 5);            // samedi 21 novembre 2026, 04:05 : l'heure des missions 1 à 7
RW.BOSS_START = T(21, 3, 52);    // la nuit du boss commence au coup de téléphone
RW.INTRUSION = T(8, 2, 13);      // premier accès réussi (VPN)

// ===================================================================== tactiques MITRE ATT&CK (Enterprise)
RW.TACTICS = {
  TA0001: 'Accès initial', TA0002: 'Exécution', TA0003: 'Persistance', TA0004: 'Élévation de privilèges', TA0005: 'Évasion de la défense',
  TA0006: 'Accès aux identifiants', TA0007: 'Découverte', TA0008: 'Mouvement latéral', TA0009: 'Collecte', TA0010: 'Exfiltration', TA0011: 'Commande et contrôle', TA0040: 'Impact',
};

// ===================================================================== annuaire, parc, comptes
const PEOPLE = [
  ['l.marchand', 'Lucie Marchand', 'Comptabilité', 'PC-COMPTA-07'], ['s.lambert', 'Sarah Lambert', 'Ventes', 'PC-VENTES-12'], ['h.dupuis', 'Hugo Dupuis', 'Support informatique', 'PC-IT-05'],
  ['m.roux', 'Marc Roux', 'Logistique', 'PC-LOG-03'], ['a.benali', 'Amina Benali', 'Ressources humaines', 'PC-RH-03'], ['j.morel', 'Julie Morel', 'Marketing', 'PC-MKT-08'],
  ['p.garnier', 'Pierre Garnier', 'Direction financière', 'PC-DAF-01'], ['c.faure', 'Camille Faure', 'Ventes', 'PC-VENTES-04'], ['n.petit', 'Nicolas Petit', 'Production', 'PC-PROD-11'],
  ['e.blanc', 'Emma Blanc', 'Juridique', 'PC-JUR-02'], ['t.girard', 'Thomas Girard', 'Infrastructure', 'PC-IT-02'], ['k.haddad', 'Karim Haddad', 'Direction des systèmes d\'information', 'PC-DSI-01'],
  ['q.martin', 'Quentin Martin', 'Infrastructure', 'PC-IT-01'], ['v.lopez', 'Victor Lopez', 'Logistique', 'PC-LOG-06'], ['i.fontaine', 'Inès Fontaine', 'Comptabilité', 'PC-COMPTA-02'],
];
const DEVICES = [
  // id, os, ip, tier, rôle, intégré à l'EDR
  ['DC01', 'Windows Server 2022', '10.10.1.10', 0, 'Contrôleur de domaine', true],
  ['DC02', 'Windows Server 2022', '10.10.1.11', 0, 'Contrôleur de domaine', true],
  ['SRV-ADM01', 'Windows Server 2022', '10.10.1.20', 0, 'Serveur d\'administration', true],
  ['SRV-MAINT01', 'Windows Server 2019', '10.10.20.15', 1, 'Télémaintenance prestataire (Technalp)', true],
  ['SRV-FICHIERS01', 'Windows Server 2022', '10.10.20.21', 1, 'Serveur de fichiers', true],
  ['SRV-ERP01', 'Windows Server 2022', '10.10.20.30', 1, 'ERP et base SQL', true],
  ['SRV-BACKUP01', 'Windows Server 2022', '10.10.30.5', 1, 'Serveur de sauvegarde (joint au domaine)', true],
  ['HV-NODE01', 'Windows Server 2025 (Hyper-V)', '10.10.5.11', 0, 'Hôte Hyper-V (cluster)', true],
  ['HV-NODE02', 'Windows Server 2025 (Hyper-V)', '10.10.5.12', 0, 'Hôte Hyper-V (cluster)', true],
  ['SRV-IMPR01', 'Windows Server 2016', '10.10.20.40', 1, 'Serveur d\'impression', false],
  ['SRV-LEGACY02', 'Windows Server 2012 R2', '10.10.20.44', 1, 'Ancienne application métier (hors support)', false],
  ['NAS-SAUV01', 'Linux (appliance NAS)', '10.10.30.8', 1, 'NAS du dépôt de sauvegarde principal', false],
  ['PC-IT-01', 'Windows 11 Entreprise 24H2', '10.10.40.31', 2, 'Poste de Quentin', true],
  ['PAW-QUENTIN', 'Windows 11 Entreprise 24H2', '10.10.1.50', 0, 'Poste d\'administration (PAW)', true],
  ['PC-COMPTA-07', 'Windows 11 Entreprise 24H2', '10.10.40.57', 2, 'Poste utilisateur', true],
];
RW.EXT = { atk: ['198.51.100.23', '198.51.100.77', '203.0.113.140'], atkRegion: { '198.51.100.23': 'NL', '198.51.100.77': 'NL', '203.0.113.140': 'DE' }, exfil: 'upload.cloudbox-share.net', exfilIp: '192.0.2.88', atkHost: 'DESKTOP-7Q2M1LK' };

function buildBase(L) {
  const R = rng(20261121);
  L.rand = R;
  L.me = 'adm-quentin';
  L.devices = DEVICES.map(([id, os, ip, tier, role, onb]) => ({ id, os, ip, tier, role, onboarded: onb, isolated: null, pkg: false, av: false, restricted: false, off: false, reimaged: false, state: 'ok', risk: 'Aucun', tags: [] }));
  const dv = id => L.devices.find(d => d.id === id);
  ['SRV-FICHIERS01'].forEach(id => { dv(id).state = 'encrypting'; dv(id).risk = 'Élevé'; });
  ['SRV-MAINT01', 'SRV-ADM01', 'DC01', 'SRV-BACKUP01'].forEach(id => { dv(id).risk = id === 'SRV-MAINT01' ? 'Élevé' : 'Moyen'; });
  // comptes AD
  const acct = (sam, name, o = {}) => Object.assign({ sam, name, enabled: true, deleted: false, groups: ['Utilisateurs du domaine'], tier: 2, mfa: true, synced: true, sessionsRevoked: false, pwdReset: false, compromised: false, created: T(3, 9, 0, 0, 2), pwdLastSet: T(2, 9, 0, 0, 9), desc: '', ou: 'OU=Utilisateurs,OU=Aurora', spn: null }, o);
  L.accounts = PEOPLE.map(([sam, name, dep]) => acct(sam, name, { dep }));
  L.accounts.push(
    acct('adm-quentin', 'Quentin Martin (admin)', { groups: ['Utilisateurs du domaine', 'Admins du domaine', 'Protected Users'], tier: 0, synced: false, ou: 'OU=Tier0,OU=Admins', dep: 'Infrastructure', desc: 'Compte d\'administration Tier 0' }),
    acct('adm-thomas', 'Thomas Girard (admin)', { groups: ['Utilisateurs du domaine', 'Admins du domaine'], tier: 0, synced: false, ou: 'OU=Admins', dep: 'Infrastructure', desc: 'Compte d\'administration', pwdLastSet: T(14, 10, 2, 0, 3) }),
    acct('svc-technalp', 'Technalp (prestataire maintenance)', { groups: ['Utilisateurs du domaine', 'GP-Prestataires'], tier: 1, mfa: false, ou: 'OU=Prestataires', dep: 'Prestataire', desc: 'Compte VPN du prestataire de maintenance — exclu de la MFA', pwdLastSet: T(9, 11, 30, 0, 0) - 365 * D }),
    acct('svc-sauvegarde', 'Service sauvegarde', { groups: ['Utilisateurs du domaine', 'Admins du domaine'], tier: 1, mfa: false, synced: false, ou: 'OU=Services', desc: 'Compte de service du logiciel de sauvegarde' }),
    acct('svc-sql', 'Service SQL ERP', { groups: ['Utilisateurs du domaine', 'Admins du domaine'], tier: 1, mfa: false, synced: false, ou: 'OU=Services', desc: 'Compte de service SQL (ERP)', spn: 'MSSQLSvc/SRV-ERP01.aurora.local:1433', pwdLastSet: T(5, 14, 0, 0, 3) - 2 * 365 * D }),
    acct('svc-sauvegarde2', 'svc-sauvegarde2', { groups: ['Utilisateurs du domaine', 'Admins du domaine'], tier: 1, mfa: false, synced: false, ou: 'CN=Users', desc: '', created: T(13, 0, 12, 44), pwdLastSet: T(13, 0, 12, 44), compromised: false }),
    acct('krbtgt', 'krbtgt', { groups: ['Utilisateurs du domaine'], enabled: false, tier: 0, synced: false, ou: 'CN=Users', desc: 'Compte de service du centre de distribution de clés', pwdLastSet: T(12, 3, 0, 0, 5) - 3 * 365 * D }),
  );
  L.groups = ['Admins du domaine', 'Utilisateurs du domaine', 'Support-N1', 'GP-Prestataires', 'GP-Employes', 'Opérateurs de sauvegarde', 'Protected Users', 'Administrateurs de l\'entreprise'];
  L.accounts.find(a => a.sam === 'h.dupuis').groups.push('Support-N1');
  L.accounts.filter(a => a.tier === 2).forEach(a => a.groups.push('GP-Employes'));
  L.accounts.find(a => a.sam === 'q.martin').mfa = true;
  // incident et alertes
  L.inc = { id: 'INC-2026-0412', n: 412, title: 'Incident multi-étapes incluant Rançongiciel sur plusieurs points de terminaison', sev: 'Élevée', status: 'Nouveau', assigned: null, classification: null, determination: null, created: T(21, 3, 47, 31), tags: [], findings: {}, flagged: [], evidence: [], crisis: [], comments: [] };
  L.alerts = ALERTS.map(a => Object.assign({ status: 'Nouvelle', classification: null, assigned: null }, clone(a)));
  const ls = L.alerts.find(a => a.id === 'da-lsass'); ls.status = 'Résolue'; ls.classification = 'Faux positif'; ls.assigned = 'support@infogerance-alpes.fr'; ls.comment = 'Outil de diagnostic du prestataire, fermé. (infogérant, 11/11 08:52)';
  const sp = L.alerts.find(a => a.id === 'da-spray'); sp.status = 'Résolue'; sp.classification = 'Informatif, activité attendue'; sp.assigned = 'support@infogerance-alpes.fr'; sp.comment = 'Bruit Internet habituel, la MFA a bloqué. (infogérant, 09/11 10:15)';
  // sessions VPN actives
  L.gpUsers = [
    { user: 'svc-technalp', domain: 'aurora', computer: RW.EXT.atkHost, client: 'Microsoft Windows 10 Pro , 64-bit', vip: '10.10.250.23', pub: RW.EXT.atk[0], region: 'NL', tunnel: 'IPSec', login: T(21, 1, 58, 12), gw: 'GW-Aurora-Ext', auth: 'LDAP' },
    { user: 't.girard', domain: 'aurora', computer: 'PC-IT-02', client: 'Microsoft Windows 11 Enterprise , 64-bit', vip: '10.10.250.11', pub: '192.0.2.144', region: 'FR', tunnel: 'IPSec', login: T(21, 3, 58, 40), gw: 'GW-Aurora-Ext', auth: 'SAML' },
  ];
  // sauvegardes
  const pts = (job, repo, from, to, hh, extra = {}) => { const a = []; for (let d = from; d <= to; d++) a.push(Object.assign({ id: `${repo}-${job}-${d}`, job, repo, t: T(d, hh, 0), size: 0 }, extra)); return a; };
  L.backup = {
    console: { mfa: false, domainJoined: true, fourEyes: false, notify: false, authGroup: 'AURORA\\Admins du domaine', encrypt: true },
    repos: [
      { id: 'REPO-NAS01', name: 'REPO-NAS01', kind: 'Partage SMB', host: '\\\\NAS-SAUV01\\veeam', immutable: false, immDays: 0, offline: false, creds: 'AURORA\\svc-sauvegarde', capacity: 24e12, used: 0, wiped: T(21, 3, 6, 40), hardened: false },
      { id: 'REPO-OBJ01', name: 'REPO-OBJ01', kind: 'Stockage objet compatible S3 (hors site)', host: 's3.fr-par.obj-cloud.example / aurora-backup-copy', immutable: true, immDays: 30, offline: false, creds: 'Clé d\'accès dédiée (hors AD)', capacity: 60e12, used: 18.4e12, wiped: null },
      { id: 'TAPE-LTO', name: 'Bandes LTO-9 (coffre)', kind: 'Bande hors ligne', host: 'Coffre de la DAF, mensuel', immutable: true, immDays: 365, offline: true, creds: '—', capacity: 18e12, used: 9.1e12, wiped: null },
    ],
    jobs: [
      { id: 'JOB-AD', name: 'Contrôleurs de domaine', vms: ['DC01', 'DC02'], repo: 'REPO-NAS01', copy: 'REPO-OBJ01', last: T(20, 22, 0), status: 'Réussite', size: 96e9 },
      { id: 'JOB-FICHIERS', name: 'Serveur de fichiers', vms: ['SRV-FICHIERS01'], repo: 'REPO-NAS01', copy: 'REPO-OBJ01', last: T(20, 23, 0), status: 'Réussite', size: 4.1e12 },
      { id: 'JOB-ERP', name: 'ERP et SQL', vms: ['SRV-ERP01'], repo: 'REPO-NAS01', copy: 'REPO-OBJ01', last: T(20, 23, 30), status: 'Réussite', size: 820e9 },
    ],
    points: [].concat(
      pts('JOB-AD', 'REPO-OBJ01', 1, 20, 23), pts('JOB-FICHIERS', 'REPO-OBJ01', 1, 20, 23), pts('JOB-ERP', 'REPO-OBJ01', 1, 20, 23),
      [{ id: 'TAPE-LTO-ALL-31', job: '*', repo: 'TAPE-LTO', t: T(31, 18, 0, 0, 9), size: 0 }],
    ),
    tests: [], restores: [], verify: null,
    log: [
      { t: T(20, 23, 41), lvl: 'ok', msg: 'Tâche de copie « Copie hors site » : réussite, 3 machines, 412,6 Go transférés.' },
      { t: T(21, 3, 1, 12), lvl: 'info', msg: 'Ouverture de session sur la console : AURORA\\adm-thomas depuis 10.10.1.20 (SRV-ADM01).' },
      { t: T(21, 3, 2, 50), lvl: 'warn', msg: 'Paramètres de notification modifiés par AURORA\\adm-thomas : notifications par e-mail désactivées.' },
      { t: T(21, 3, 4, 2), lvl: 'warn', msg: 'Suppression des sauvegardes de « Contrôleurs de domaine » dans REPO-NAS01 demandée par AURORA\\adm-thomas.' },
      { t: T(21, 3, 5, 10), lvl: 'warn', msg: 'Suppression des sauvegardes de « Serveur de fichiers » dans REPO-NAS01 demandée par AURORA\\adm-thomas.' },
      { t: T(21, 3, 6, 40), lvl: 'warn', msg: 'Suppression des sauvegardes de « ERP et SQL » dans REPO-NAS01 demandée par AURORA\\adm-thomas. REPO-NAS01 : 0 point de restauration.' },
      { t: T(21, 3, 8, 15), lvl: 'err', msg: 'Suppression des sauvegardes de « Contrôleurs de domaine » dans REPO-OBJ01 : échec. Les objets sont verrouillés (immuables) jusqu\'au 20/12/2026.' },
      { t: T(21, 3, 8, 31), lvl: 'err', msg: 'Suppression de la tâche de copie « Copie hors site » : échec. Le dépôt REPO-OBJ01 contient des points immuables.' },
    ],
  };
  // chemins d'attaque AD
  L.graph = { fixed: [], broken: [], tried: [] };
  L.krb = { resets: [], scheduled: null, replicated: true };
  L.reco = { s1: [], s2: [], later: [] };
  L.settings = { tamper: false, autoDisrupt: false, retention: 90 };
  L.queries = [];
  // annuaire (état modifiable au terminal) : GPO, délégations, modèles de certificats, gMSA
  const OUSRV = 'OU=Serveurs,OU=Aurora,DC=aurora,DC=local';
  L.ad = {
    gpos: { 'Default Domain Policy': { reg: {} }, 'GPO-Serveurs-AdminsLocaux': { reg: {} }, 'GPO-Postes-Securite': { reg: {} } },
    links: { 'DC=aurora,DC=local': ['Default Domain Policy'], [OUSRV]: ['GPO-Serveurs-AdminsLocaux'], 'OU=Postes,OU=Aurora,DC=aurora,DC=local': ['GPO-Postes-Securite'] },
    lapsPerm: [], kds: false, gmsa: [],
    acl: { 'DC=aurora,DC=local': ['AURORA\\Support-N1'] },
    tpl: { 'Aurora-Utilisateur-Auth': { nameFlag: 1, enrollFlag: 41 } },
  };
  L.hosts = {};
  L.nas = { blocked: [] };
  L.events = []; L.seq = 1;
  buildEvents(L, R);
}

// ===================================================================== alertes (portail XDR)
const ALERTS = [
  { id: 'da-encrypt', t: T(21, 3, 47, 12), title: 'Activité de rançongiciel : chiffrement de fichiers en masse', sev: 'Élevée', dev: 'SRV-FICHIERS01', acct: 'svc-sauvegarde2', tac: 'TA0040', tech: 'T1486', src: 'EDR', ev: 'encrypt',
    desc: 'Un processus renomme et réécrit massivement des fichiers sur les partages (extension <code>.lockd</code>). Une note de rançon <code>LISEZ-MOI-RESTAURATION.txt</code> est déposée dans chaque dossier.', rec: 'Isoler l\'appareil, préserver les preuves (paquet d\'investigation), identifier le compte et le point d\'entrée.' },
  { id: 'da-shadow', t: T(21, 3, 38, 4), title: 'Suppression des clichés instantanés de volume', sev: 'Élevée', dev: 'SRV-FICHIERS01', acct: 'svc-sauvegarde2', tac: 'TA0040', tech: 'T1490', src: 'EDR', ev: 'shadow',
    desc: 'Les copies de restauration locales (VSS) du serveur ont été supprimées juste avant un chiffrement : comportement typique d\'un rançongiciel qui empêche la restauration.', rec: 'Vérifier l\'état des sauvegardes hors ligne et immuables.' },
  { id: 'da-tamper', t: T(21, 2, 31, 40), title: 'Tentative de désactivation de la protection antivirus', sev: 'Moyenne', dev: 'SRV-FICHIERS01', acct: 'svc-sauvegarde2', tac: 'TA0005', tech: 'T1562.001', src: 'EDR', ev: 'tamper',
    desc: 'Un script PowerShell a tenté de modifier les préférences de l\'antivirus (exclusions, surveillance en temps réel). La protection contre la falsification était <b>désactivée</b> sur cet appareil.', rec: 'Activer la protection contre la falsification sur tout le parc.' },
  { id: 'da-clear', t: T(21, 3, 12, 9), title: 'Effacement du journal de sécurité', sev: 'Moyenne', dev: 'DC01', acct: 'svc-sauvegarde2', tac: 'TA0005', tech: 'T1070.001', src: 'EDR', ev: 'clear1102',
    desc: 'Le journal Sécurité de DC01 a été vidé (événement 1102). Les événements antérieurs ne sont plus sur le serveur : seule la copie centralisée (SIEM) les conserve.', rec: 'Rechercher dans le SIEM les événements de DC01 antérieurs à 03:12.' },
  { id: 'da-backup', t: T(21, 3, 1, 12), title: 'Ouverture de session inhabituelle sur le serveur de sauvegarde', sev: 'Faible', dev: 'SRV-BACKUP01', acct: 'adm-thomas', tac: 'TA0008', tech: 'T1021.001', src: 'EDR', ev: 'rdp-backup',
    desc: 'Session Bureau à distance d\'un compte Admins du domaine sur SRV-BACKUP01 à 03:01, depuis SRV-ADM01. Aucune activité de ce compte à cette heure sur les 30 derniers jours.', rec: 'Vérifier la légitimité de la session auprès du propriétaire du compte.' },
  { id: 'da-exfil', t: T(19, 1, 10, 33), title: 'Volume inhabituel de données envoyées vers un service de stockage en ligne', sev: 'Moyenne', dev: 'SRV-FICHIERS01', acct: 'svc-sauvegarde2', tac: 'TA0010', tech: 'T1567.002', src: 'EDR', ev: 'exfil',
    desc: 'Le processus <code>svcupd.exe</code> (non signé, récent) a envoyé plusieurs dizaines de gigaoctets vers <code>upload.cloudbox-share.net</code> sur deux nuits.', rec: 'Évaluer les données volées (double extorsion), bloquer la destination au pare-feu.' },
  { id: 'da-svc', t: T(12, 23, 5, 51), title: 'Service suspect installé à distance', sev: 'Moyenne', dev: 'SRV-FICHIERS01', acct: 'adm-thomas', tac: 'TA0002', tech: 'T1569.002', src: 'EDR', ev: 'svc7045',
    desc: 'Un service au nom aléatoire (<code>xQvT7Lk</code>) a été créé depuis SRV-ADM01 et exécuté en LocalSystem : signature classique d\'une exécution à distance.', rec: 'Identifier l\'appareil source et le compte utilisé.' },
  { id: 'da-group', t: T(13, 0, 13, 2), title: 'Compte ajouté à un groupe sensible', sev: 'Moyenne', dev: 'DC01', acct: 'adm-thomas', tac: 'TA0003', tech: 'T1098', src: 'Identité', ev: 'grp4728',
    desc: 'Le compte <code>svc-sauvegarde2</code>, créé deux minutes plus tôt, a été ajouté à <b>Admins du domaine</b> par <code>adm-thomas</code>.', rec: 'Vérifier la demande de changement correspondante.' },
  { id: 'da-lsass', t: T(10, 22, 41, 18), title: 'Accès suspect à la mémoire du processus LSASS', sev: 'Élevée', dev: 'SRV-MAINT01', acct: 'svc-technalp', tac: 'TA0006', tech: 'T1003.001', src: 'EDR', ev: 'lsass',
    desc: 'Un processus a lu la mémoire de <code>lsass.exe</code>, qui contient les secrets des sessions ouvertes sur la machine. Une session de <b>adm-thomas</b> (Admins du domaine) était ouverte sur ce serveur.', rec: 'Considérer comme compromis tous les comptes ayant une session sur l\'appareil.' },
  { id: 'da-recon', t: T(8, 2, 24, 7), title: 'Énumération des comptes et groupes du domaine', sev: 'Faible', dev: 'SRV-MAINT01', acct: 'svc-technalp', tac: 'TA0007', tech: 'T1087.002', src: 'EDR', ev: 'recon',
    desc: 'Plusieurs requêtes d\'inventaire de l\'annuaire (groupes privilégiés, contrôleurs de domaine, approbations) depuis une session du prestataire, en pleine nuit.', rec: 'Corréler avec les connexions VPN.' },
  { id: 'da-spray', t: T(8, 0, 40, 0), title: 'Pulvérisation de mots de passe (password spray)', sev: 'Faible', dev: null, acct: null, tac: 'TA0006', tech: 'T1110.003', src: 'Identité', ev: 'spray',
    desc: 'Des dizaines de comptes différents ont reçu une ou deux tentatives de mot de passe chacun, depuis quelques adresses IP d\'hébergeurs. Le rythme reste sous le seuil de verrouillage.', rec: 'Identifier les comptes dont le mot de passe a été trouvé, même si la MFA a bloqué.' },
];

// ===================================================================== journaux (SIEM, XDR, pare-feu)
// Une seule liste d'événements, chaque événement est rangé dans une table (comme dans un SIEM).
const MSG = {
  4624: 'An account was successfully logged on.', 4625: 'An account failed to log on.', 4672: 'Special privileges assigned to new logon.', 4688: 'A new process has been created.',
  4720: 'A user account was created.', 4728: 'A member was added to a security-enabled global group.', 4732: 'A member was added to a security-enabled local group.',
  4698: 'A scheduled task was created.', 1102: 'The audit log was cleared.', 4634: 'An account was logged off.', 4740: 'A user account was locked out.', 4769: 'A Kerberos service ticket was requested.',
};
RW.MSGFR = {
  4624: 'L\'ouverture de session d\'un compte s\'est correctement déroulée.', 4625: 'Échec d\'ouverture de session d\'un compte.', 4672: 'Privilèges spéciaux attribués à la nouvelle ouverture de session.',
  4688: 'Un nouveau processus a été créé.', 4720: 'Un compte d\'utilisateur a été créé.', 4728: 'Un membre a été ajouté à un groupe global de sécurité.', 4732: 'Un membre a été ajouté à un groupe local de sécurité.',
  4698: 'Une tâche planifiée a été créée.', 1102: 'Le journal d\'audit a été effacé.', 7045: 'Un service a été installé dans le système.', 4634: 'Fermeture de session d\'un compte.', 4740: 'Un compte d\'utilisateur a été verrouillé.', 4769: 'Un ticket de service Kerberos a été demandé.',
};
RW.LOGON = { 2: 'Interactive', 3: 'Network', 4: 'Batch', 5: 'Service', 7: 'Unlock', 10: 'RemoteInteractive', 11: 'CachedInteractive' };
RW.LOGONFR = { 2: 'interactive (au clavier)', 3: 'réseau (partage, outil distant)', 4: 'tâche planifiée', 5: 'service', 7: 'déverrouillage', 10: 'Bureau à distance (RDP)', 11: 'interactive en cache' };

function buildEvents(L, R) {
  const E = L.events; let n = 1;
  const add = (table, t, o, tag) => { const e = Object.assign({ _id: 'e' + (n++), _t: table, t }, o); if (tag) e._tag = tag; E.push(e); return e; };
  const dip = id => (DEVICES.find(d => d[0] === id) || [])[2] || '';
  const sec = (t, id, comp, o, tag) => add('SecurityEvent', t, Object.assign({ EventID: id, Computer: comp + '.aurora.local', Activity: `${id} - ${MSG[id]}`, Channel: 'Security' }, o), tag);
  const logon = (t, comp, acc, type, ip, ws, tag, o = {}) => {
    sec(t, 4624, comp, Object.assign({ Account: `AURORA\\${acc}`, TargetUserName: acc, LogonType: type, LogonTypeName: `${type} - ${RW.LOGON[type]}`, IpAddress: ip || '-', WorkstationName: ws || '-', AuthenticationPackageName: type === 3 && !ws ? 'NTLM' : 'Kerberos', LogonProcessName: type === 10 ? 'User32' : type === 3 ? 'Kerberos' : 'Advapi' }, o), tag);
    add('DeviceLogonEvents', t, { DeviceName: comp.toLowerCase() + '.aurora.local', ActionType: 'LogonSuccess', AccountDomain: 'aurora', AccountName: acc, LogonType: RW.LOGON[type], RemoteIP: ip || '', RemoteDeviceName: ws || '', IsLocalAdmin: /adm-|svc-sauvegarde|svc-sql/.test(acc) }, tag);
  };
  const priv = (t, comp, acc, tag) => sec(t, 4672, comp, { Account: `AURORA\\${acc}`, SubjectUserName: acc, PrivilegeList: 'SeBackupPrivilege SeRestorePrivilege SeDebugPrivilege SeTakeOwnershipPrivilege…' }, tag);
  const proc = (t, comp, acc, file, cmd, parent, tag, o = {}) => {
    sec(t, 4688, comp, { Account: `AURORA\\${acc}`, SubjectUserName: acc, NewProcessName: `C:\\Windows\\System32\\${file}`, CommandLine: cmd, ParentProcessName: parent }, tag);
    add('DeviceProcessEvents', t, Object.assign({ DeviceName: comp.toLowerCase() + '.aurora.local', ActionType: 'ProcessCreated', AccountName: acc, FileName: file, ProcessCommandLine: cmd, InitiatingProcessFileName: parent.split('\\').pop() }, o), tag);
  };
  const gp = (t, eventid, status, user, ip, region, o = {}, tag) => add('GlobalProtect', t, Object.assign({ eventid, stage: eventid.startsWith('portal') ? 'login' : eventid === 'gateway-connected' ? 'tunnel' : eventid === 'gateway-logout' ? 'logout' : 'login', auth_method: 'LDAP', tunnel_type: eventid.startsWith('gateway') ? 'IPSec' : '', srcuser: user, srcregion: region, machinename: '', public_ip: ip, private_ip: '', client_ver: '6.2.4-561', client_os: 'Microsoft Windows 10 Pro , 64-bit', status, error: status === 'failure' ? 'Authentication failed: Invalid username or password' : '', portal: 'GP-Portal-Aurora', gateway: eventid.startsWith('gateway') ? 'GW-Aurora-Ext' : '', login_duration: '' }, o), tag);
  const signin = (t, upn, ip, loc, res, o = {}, tag) => add('SigninLogs', t, Object.assign({ UserPrincipalName: upn + '@' + RW.DOMAIN, AppDisplayName: 'OfficeHome', IPAddress: ip, Location: loc, ResultType: String(res), ResultDescription: SIGNRES[res] || '', ConditionalAccessStatus: res === 0 ? 'success' : res === 50074 ? 'notApplied' : 'notApplied', AuthenticationRequirement: 'singleFactorAuthentication', ClientAppUsed: 'Browser', UserAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }, o), tag);
  const traffic = (t, src, dst, app, bytes, o = {}, tag) => add('PanTraffic', t, Object.assign({ src, dst, srcuser: '', app, dport: 443, action: 'allow', bytes_sent: bytes, bytes_received: Math.round(bytes / 60), category: 'online-storage-and-backup', rule: 'Serveurs-vers-Internet', from_zone: 'Serveurs', to_zone: 'Untrust', session_end_reason: 'tcp-fin' }, o), tag);

  // ---------- bruit de fond : journées normales (2 → 20 novembre)
  const users = PEOPLE.map(p => p[0]);
  for (let d = 2; d <= 20; d++) {
    const wd = new Date(T(d, 12, 0)).getUTCDay(); const work = wd > 0 && wd < 6;
    for (const [u, , , pc] of PEOPLE) {
      if (!work && R() > .08) continue;
      const t0 = T(d, 7 + Math.floor(R() * 2), Math.floor(R() * 60), Math.floor(R() * 60));
      logon(t0, 'DC01', u, 3, '10.10.40.' + (20 + Math.floor(R() * 60)), pc, null);
      if (R() < .55) logon(t0 + Math.floor(R() * 4 * H), 'SRV-FICHIERS01', u, 3, '10.10.40.' + (20 + Math.floor(R() * 60)), pc, null);
      if (R() < .05) sec(t0 - 40000, 4625, 'DC01', { Account: `AURORA\\${u}`, TargetUserName: u, LogonType: 3, LogonTypeName: '3 - Network', IpAddress: '10.10.40.' + (20 + Math.floor(R() * 60)), WorkstationName: pc, Status: '0xc000006d', SubStatus: '0xc000006a', FailureReason: 'Unknown user name or bad password.' });
      if (R() < .35) signin(t0 + 15 * MIN, u, '192.0.2.' + (10 + Math.floor(R() * 200)), 'FR', 0, { AppDisplayName: R() < .5 ? 'Microsoft Teams' : 'Office 365 Exchange Online', ConditionalAccessStatus: 'success', AuthenticationRequirement: 'multiFactorAuthentication' });
    }
    if (work) {
      // services planifiés, admin légitime, VPN d'employés, prestataire en journée
      logon(T(d, 2, 0, 3), 'SRV-ERP01', 'svc-sql', 5, '-', '-', null);
      logon(T(d, 22, 0, 5), 'SRV-FICHIERS01', 'svc-sauvegarde', 3, '10.10.30.5', 'SRV-BACKUP01', null);
      if (R() < .7) { logon(T(d, 9, 40 + Math.floor(R() * 15), 11), 'SRV-ADM01', 'adm-quentin', 10, '10.10.1.50', 'PAW-QUENTIN', null); priv(T(d, 9, 56, 12), 'SRV-ADM01', 'adm-quentin', null); }
      for (const u of ['s.lambert', 'c.faure', 't.girard', 'p.garnier']) if (R() < .5) { const t1 = T(d, 8, Math.floor(R() * 59), Math.floor(R() * 59)); gp(t1, 'portal-auth', 'success', u, '192.0.2.' + (100 + Math.floor(R() * 80)), 'FR', { auth_method: 'SAML', machinename: 'PC-' + u.toUpperCase().replace('.', '') }); gp(t1 + 4000, 'gateway-connected', 'success', u, '192.0.2.' + (100 + Math.floor(R() * 80)), 'FR', { auth_method: 'SAML', machinename: 'PC-' + u.toUpperCase().replace('.', ''), private_ip: '10.10.250.' + (30 + Math.floor(R() * 60)), client_os: 'Microsoft Windows 11 Enterprise , 64-bit', login_duration: '' }); }
      if ([3, 5, 10, 12, 17, 19].includes(d)) { const t1 = T(d, 9, 12, 4); gp(t1, 'portal-auth', 'success', 'svc-technalp', '192.0.2.61', 'FR', { machinename: 'TECHNALP-PC04' }); gp(t1 + 3000, 'gateway-connected', 'success', 'svc-technalp', '192.0.2.61', 'FR', { machinename: 'TECHNALP-PC04', private_ip: '10.10.250.40' }); logon(t1 + 2 * MIN, 'SRV-MAINT01', 'svc-technalp', 10, '10.10.250.40', 'TECHNALP-PC04', null); gp(t1 + 3 * H, 'gateway-logout', 'success', 'svc-technalp', '192.0.2.61', 'FR', { machinename: 'TECHNALP-PC04', private_ip: '10.10.250.40', login_duration: '10812' }); }
    }
  }
  // ---------- 7-8 nov. : pulvérisation de mots de passe (VPN + Entra ID)
  const sprayUsers = users.concat(['admin', 'test', 'vpn', 'scanner', 'administrateur', 'compta', 'svc-backup', 'support']);
  let ts = T(7, 23, 31, 4), k = 0;
  for (let round = 0; round < 2; round++) for (const u of sprayUsers) {
    const ip = RW.EXT.atk[(k++) % 3]; ts += 20000 + Math.floor(R() * 40000);
    gp(ts, 'portal-auth', 'failure', u, ip, RW.EXT.atkRegion[ip], { machinename: '', client_os: '', client_ver: '' }, 'spray');
    if (PEOPLE.some(p => p[0] === u)) {
      const guessed = u === 'l.marchand' && round === 1;
      signin(ts + 7000, u, ip, RW.EXT.atkRegion[ip], guessed ? 50074 : 50126, { AppDisplayName: 'Office 365 Exchange Online', ClientAppUsed: 'Browser', UserAgent: 'python-requests/2.32', ConditionalAccessStatus: guessed ? 'failure' : 'notApplied', AuthenticationRequirement: guessed ? 'multiFactorAuthentication' : 'singleFactorAuthentication' }, guessed ? 'mfa-held' : 'spray');
    }
  }
  // le compte du prestataire tombe : VPN (LDAP, sans MFA) puis Entra ID (exclu de l'accès conditionnel)
  gp(T(8, 2, 13, 2), 'portal-auth', 'success', 'svc-technalp', RW.EXT.atk[0], 'NL', { machinename: RW.EXT.atkHost }, 'gp-success');
  gp(T(8, 2, 13, 5), 'gateway-auth', 'success', 'svc-technalp', RW.EXT.atk[0], 'NL', { machinename: RW.EXT.atkHost }, 'gp-success');
  gp(T(8, 2, 13, 9), 'gateway-connected', 'success', 'svc-technalp', RW.EXT.atk[0], 'NL', { machinename: RW.EXT.atkHost, private_ip: '10.10.250.23' }, 'gp-success');
  signin(T(8, 2, 9, 40), 'svc-technalp', RW.EXT.atk[0], 'NL', 0, { AppDisplayName: 'Office 365 Exchange Online', ConditionalAccessStatus: 'notApplied', AuthenticationRequirement: 'singleFactorAuthentication', UserAgent: 'python-requests/2.32' }, 'entra-svc');
  // ---------- 8 nov. : premiers pas (RDP sur le serveur du prestataire, inventaire de l'AD)
  logon(T(8, 2, 16, 30), 'SRV-MAINT01', 'svc-technalp', 10, '10.10.250.23', RW.EXT.atkHost, 'rdp-maint');
  proc(T(8, 2, 24, 7), 'SRV-MAINT01', 'svc-technalp', 'net.exe', 'net  group "Admins du domaine" /domain', 'C:\\Windows\\System32\\cmd.exe', 'recon');
  proc(T(8, 2, 24, 41), 'SRV-MAINT01', 'svc-technalp', 'nltest.exe', 'nltest  /dclist:aurora.local', 'C:\\Windows\\System32\\cmd.exe', 'recon');
  proc(T(8, 2, 31, 2), 'SRV-MAINT01', 'svc-technalp', 'adf.exe', 'adf.exe [arguments masqués par Uptime] (outil d\'inventaire de l\'annuaire, non signé, déposé dans C:\\Users\\Public)', 'C:\\Windows\\System32\\cmd.exe', 'recon', { SHA256: '9f1c…e07a (inconnu)' });
  gp(T(8, 4, 40, 0), 'gateway-logout', 'success', 'svc-technalp', RW.EXT.atk[0], 'NL', { machinename: RW.EXT.atkHost, private_ip: '10.10.250.23', login_duration: '8811' }, 'gp-atk');
  // ---------- 10 nov. : Thomas laisse une session ouverte ; vol d'identifiants
  logon(T(10, 16, 31, 22), 'SRV-MAINT01', 'adm-thomas', 10, '10.10.1.51', 'PAW-THOMAS', 'thomas-legit'); priv(T(10, 16, 31, 23), 'SRV-MAINT01', 'adm-thomas', 'thomas-legit');
  gp(T(10, 21, 55, 3), 'portal-auth', 'success', 'svc-technalp', RW.EXT.atk[1], 'NL', { machinename: RW.EXT.atkHost }, 'gp-atk'); gp(T(10, 21, 55, 9), 'gateway-connected', 'success', 'svc-technalp', RW.EXT.atk[1], 'NL', { machinename: RW.EXT.atkHost, private_ip: '10.10.250.23' }, 'gp-atk');
  logon(T(10, 22, 3, 14), 'SRV-MAINT01', 'svc-technalp', 10, '10.10.250.23', RW.EXT.atkHost, 'rdp-maint');
  proc(T(10, 22, 41, 18), 'SRV-MAINT01', 'svc-technalp', 'rundll32.exe', 'rundll32.exe [arguments masqués par Uptime] → lecture de la mémoire de lsass.exe', 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe', 'lsass');
  // ---------- mouvement latéral avec les identifiants de adm-thomas
  logon(T(10, 22, 52, 40), 'SRV-ADM01', 'adm-thomas', 3, '10.10.20.15', 'SRV-MAINT01', 'lat', { AuthenticationPackageName: 'NTLM' }); priv(T(10, 22, 52, 41), 'SRV-ADM01', 'adm-thomas', 'lat');
  logon(T(10, 22, 58, 2), 'SRV-ADM01', 'adm-thomas', 10, '10.10.20.15', 'SRV-MAINT01', 'lat');
  gp(T(10, 23, 30, 0), 'gateway-logout', 'success', 'svc-technalp', RW.EXT.atk[1], 'NL', { machinename: RW.EXT.atkHost, private_ip: '10.10.250.23', login_duration: '5691' }, 'gp-atk');
  gp(T(12, 22, 30, 7), 'portal-auth', 'success', 'svc-technalp', RW.EXT.atk[2], 'DE', { machinename: RW.EXT.atkHost }, 'gp-atk'); gp(T(12, 22, 30, 12), 'gateway-connected', 'success', 'svc-technalp', RW.EXT.atk[2], 'DE', { machinename: RW.EXT.atkHost, private_ip: '10.10.250.23' }, 'gp-atk');
  logon(T(12, 22, 41, 5), 'SRV-ADM01', 'adm-thomas', 10, '10.10.20.15', 'SRV-MAINT01', 'lat');
  logon(T(12, 23, 5, 44), 'SRV-FICHIERS01', 'adm-thomas', 3, '10.10.1.20', 'SRV-ADM01', 'lat', { AuthenticationPackageName: 'NTLM' }); priv(T(12, 23, 5, 45), 'SRV-FICHIERS01', 'adm-thomas', 'lat');
  add('Event', T(12, 23, 5, 51), { EventID: 7045, Computer: 'SRV-FICHIERS01.aurora.local', Source: 'Service Control Manager', EventLog: 'System', RenderedDescription: 'A service was installed in the system. Service Name: xQvT7Lk  Service File Name: %SystemRoot%\\xQvT7Lk.exe  Service Type: user mode service  Service Start Type: demand start  Service Account: LocalSystem', ServiceName: 'xQvT7Lk', ImagePath: '%SystemRoot%\\xQvT7Lk.exe', AccountName: 'LocalSystem' }, 'svc7045');
  add('DeviceProcessEvents', T(12, 23, 5, 52), { DeviceName: 'srv-fichiers01.aurora.local', ActionType: 'ProcessCreated', AccountName: 'system', FileName: 'xQvT7Lk.exe', ProcessCommandLine: 'C:\\Windows\\xQvT7Lk.exe', InitiatingProcessFileName: 'services.exe' }, 'svc7045');
  logon(T(12, 23, 20, 9), 'DC01', 'adm-thomas', 10, '10.10.1.20', 'SRV-ADM01', 'lat'); priv(T(12, 23, 20, 10), 'DC01', 'adm-thomas', 'lat');
  // ---------- persistance
  sec(T(13, 0, 12, 44), 4720, 'DC01', { Account: 'AURORA\\adm-thomas', SubjectUserName: 'adm-thomas', TargetUserName: 'svc-sauvegarde2', TargetAccount: 'AURORA\\svc-sauvegarde2' }, 'acct4720');
  sec(T(13, 0, 13, 2), 4728, 'DC01', { Account: 'AURORA\\adm-thomas', SubjectUserName: 'adm-thomas', MemberName: 'CN=svc-sauvegarde2,CN=Users,DC=aurora,DC=local', TargetUserName: 'Admins du domaine', TargetAccount: 'AURORA\\Admins du domaine' }, 'grp4728');
  sec(T(13, 0, 20, 31), 4698, 'SRV-ADM01', { Account: 'AURORA\\svc-sauvegarde2', SubjectUserName: 'svc-sauvegarde2', TaskName: '\\Microsoft\\Windows\\Maintenance\\SysHealthCheck', TaskContent: 'Action : C:\\ProgramData\\SysHealth\\svchealth.exe — déclencheur : au démarrage' }, 'task4698');
  gp(T(13, 1, 0, 0), 'gateway-logout', 'success', 'svc-technalp', RW.EXT.atk[2], 'DE', { machinename: RW.EXT.atkHost, private_ip: '10.10.250.23', login_duration: '9233' }, 'gp-atk');
  // ---------- 19-20 nov. : exfiltration (double extorsion)
  for (const d of [19, 20]) {
    gp(T(d, 0, 50, 0), 'portal-auth', 'success', 'svc-technalp', RW.EXT.atk[d - 19], 'NL', { machinename: RW.EXT.atkHost }, 'gp-atk'); gp(T(d, 0, 50, 6), 'gateway-connected', 'success', 'svc-technalp', RW.EXT.atk[d - 19], 'NL', { machinename: RW.EXT.atkHost, private_ip: '10.10.250.23' }, 'gp-atk');
    logon(T(d, 1, 2, 0), 'SRV-FICHIERS01', 'svc-sauvegarde2', 3, '10.10.1.20', 'SRV-ADM01', 'lat');
    for (let i = 0; i < 9; i++) {
      const t = T(d, 1, 10 + i * 22, 33); const b = 1.9e9 + Math.floor(R() * 0.6e9);
      add('DeviceNetworkEvents', t, { DeviceName: 'srv-fichiers01.aurora.local', ActionType: 'ConnectionSuccess', RemoteUrl: RW.EXT.exfil, RemoteIP: RW.EXT.exfilIp, RemotePort: 443, InitiatingProcessFileName: 'svcupd.exe', InitiatingProcessAccountName: 'svc-sauvegarde2', SentBytes: b }, 'exfil');
      traffic(t, '10.10.20.21', RW.EXT.exfilIp, 'ssl', b, { srcuser: 'aurora\\svc-sauvegarde2', url: RW.EXT.exfil }, 'exfil');
    }
    gp(T(d, 4, 40, 0), 'gateway-logout', 'success', 'svc-technalp', RW.EXT.atk[d - 19], 'NL', { machinename: RW.EXT.atkHost, private_ip: '10.10.250.23', login_duration: '13800' }, 'gp-atk');
  }
  for (let d = 2; d <= 20; d++) if (R() < .6) traffic(T(d, 11, Math.floor(R() * 59), 0), '10.10.20.30', '192.0.2.200', 'ssl', 12e6 + Math.floor(R() * 4e7), { category: 'business-and-economy', url: 'api.banque-partenaire.example', rule: 'Serveurs-vers-Internet' });
  // ---------- nuit du 21 : préparation de l'impact
  gp(T(21, 1, 58, 12), 'portal-auth', 'success', 'svc-technalp', RW.EXT.atk[0], 'NL', { machinename: RW.EXT.atkHost }, 'gp-atk'); gp(T(21, 1, 58, 18), 'gateway-connected', 'success', 'svc-technalp', RW.EXT.atk[0], 'NL', { machinename: RW.EXT.atkHost, private_ip: '10.10.250.23' }, 'gp-atk');
  logon(T(21, 2, 20, 0), 'SRV-ADM01', 'svc-sauvegarde2', 10, '10.10.20.15', 'SRV-MAINT01', 'lat');
  logon(T(21, 2, 30, 51), 'SRV-FICHIERS01', 'svc-sauvegarde2', 3, '10.10.1.20', 'SRV-ADM01', 'lat');
  proc(T(21, 2, 31, 40), 'SRV-FICHIERS01', 'svc-sauvegarde2', 'powershell.exe', 'powershell.exe -NoP -W Hidden [commande masquée par Uptime] (modification des préférences de l\'antivirus)', 'C:\\Windows\\xQvT7Lk.exe', 'tamper');
  logon(T(21, 3, 1, 12), 'SRV-BACKUP01', 'adm-thomas', 10, '10.10.1.20', 'SRV-ADM01', 'rdp-backup'); priv(T(21, 3, 1, 13), 'SRV-BACKUP01', 'adm-thomas', 'rdp-backup');
  sec(T(21, 3, 12, 9), 1102, 'DC01', { Account: 'AURORA\\svc-sauvegarde2', SubjectUserName: 'svc-sauvegarde2', Activity: '1102 - The audit log was cleared.' }, 'clear1102');
  proc(T(21, 3, 38, 4), 'SRV-FICHIERS01', 'svc-sauvegarde2', 'vssadmin.exe', 'vssadmin.exe delete shadows […]', 'C:\\Windows\\xQvT7Lk.exe', 'shadow');
  proc(T(21, 3, 47, 1), 'SRV-FICHIERS01', 'svc-sauvegarde2', 'lockd.exe', 'C:\\ProgramData\\lockd.exe [arguments masqués par Uptime]', 'C:\\Windows\\xQvT7Lk.exe', 'encrypt', { SHA256: '4be1…c9d2 (rançongiciel connu)' });
  add('DeviceFileEvents', T(21, 3, 47, 12), { DeviceName: 'srv-fichiers01.aurora.local', ActionType: 'FileRenamed', FileName: 'Budget-2027.xlsx.lockd', FolderPath: 'D:\\Partages\\DAF\\', InitiatingProcessFileName: 'lockd.exe', InitiatingProcessAccountName: 'svc-sauvegarde2', Count: 18412 }, 'encrypt');
  add('DeviceFileEvents', T(21, 3, 47, 20), { DeviceName: 'srv-fichiers01.aurora.local', ActionType: 'FileCreated', FileName: 'LISEZ-MOI-RESTAURATION.txt', FolderPath: 'D:\\Partages\\', InitiatingProcessFileName: 'lockd.exe', InitiatingProcessAccountName: 'svc-sauvegarde2', Count: 2210 }, 'encrypt');
  E.sort((a, b) => a.t - b.t);
  L.seq = n;
}
const SIGNRES = { 0: '', 50126: 'Error validating credentials due to invalid username or password.', 50053: 'Account is locked because user tried to sign in too many times with an incorrect user ID or password.', 50074: 'Strong Authentication is required.', 50057: 'The user account is disabled.', 53003: 'Access has been blocked by Conditional Access policies.' };
RW.SIGNRES = SIGNRES;

// tactiques par étiquette d'événement (pour la chronologie)
RW.TAGTAC = { spray: 'TA0006', 'mfa-held': 'TA0006', 'gp-success': 'TA0001', 'entra-svc': 'TA0001', 'gp-atk': 'TA0001', 'rdp-maint': 'TA0008', recon: 'TA0007', lsass: 'TA0006', lat: 'TA0008', svc7045: 'TA0002', acct4720: 'TA0003', grp4728: 'TA0004', task4698: 'TA0003', exfil: 'TA0010', tamper: 'TA0005', 'rdp-backup': 'TA0008', clear1102: 'TA0005', shadow: 'TA0040', encrypt: 'TA0040', 'thomas-legit': null };
RW.ev = (L, id) => L.events.find(e => e._id === id);
RW.evTag = (L, tag) => L.events.filter(e => e._tag === tag);

// ===================================================================== AD : graphe des chemins d'attaque
// Nœuds et arêtes (sens : « A peut agir sur B »). fix : remédiation qui supprime l'arête.
RW.GNODES = [
  { id: 'DU', label: 'Utilisateurs du domaine', kind: 'group', x: 70, y: 120, src: true },
  { id: 'SUP', label: 'Support-N1', kind: 'group', x: 200, y: 230, src: true },
  { id: 'TECH', label: 'svc-technalp', kind: 'user', x: 70, y: 340, src: true },
  { id: 'GPP', label: 'GP-Prestataires', kind: 'group', x: 230, y: 340 },
  { id: 'MAINT', label: 'SRV-MAINT01', kind: 'computer', x: 410, y: 310 },
  { id: 'BKP', label: 'SRV-BACKUP01', kind: 'computer', x: 330, y: 200 },
  { id: 'TPL', label: 'Modèle Aurora-Utilisateur-Auth', kind: 'template', x: 300, y: 40, top: true },
  { id: 'SQL', label: 'svc-sql', kind: 'user', x: 300, y: 120 },
  { id: 'THOMAS', label: 'adm-thomas', kind: 'user', x: 590, y: 300 },
  { id: 'SVCB', label: 'svc-sauvegarde', kind: 'user', x: 530, y: 200 },
  { id: 'DA', label: 'Admins du domaine', kind: 'group', x: 720, y: 170, target: true },
];
RW.GEDGES = [
  { id: 'e-du-maint', a: 'DU', b: 'MAINT', type: 'AdminTo', fix: 'laps', why: 'La GPO « GPO-Serveurs-AdminsLocaux » met <b>Utilisateurs du domaine</b> dans le groupe Administrateurs local des serveurs Tier 1. N\'importe quel compte devient administrateur de SRV-MAINT01.' },
  { id: 'e-du-bkp', a: 'DU', b: 'BKP', type: 'AdminTo', fix: 'laps', why: 'Même GPO : tout utilisateur est administrateur local du serveur de sauvegarde.' },
  { id: 'e-gpp-maint', a: 'GPP', b: 'MAINT', type: 'AdminTo', fix: 'vendor', why: 'Les comptes du prestataire sont administrateurs locaux permanents du serveur de télémaintenance.' },
  { id: 'e-tech-gpp', a: 'TECH', b: 'GPP', type: 'MemberOf', fix: null, why: 'Appartenance normale au groupe des prestataires.' },
  { id: 'e-maint-thomas', a: 'MAINT', b: 'THOMAS', type: 'HasSession', fix: 'tier', why: 'Un compte <b>Admins du domaine</b> a une session ouverte sur un serveur Tier 1. Quiconque est administrateur de ce serveur peut lire ses secrets en mémoire (LSASS).' },
  { id: 'e-bkp-svcb', a: 'BKP', b: 'SVCB', type: 'HasSession', fix: 'svcb', why: 'Le service de sauvegarde tourne sous <b>svc-sauvegarde</b> : son secret est sur le serveur.' },
  { id: 'e-svcb-da', a: 'SVCB', b: 'DA', type: 'MemberOf', fix: 'svcb', why: 'Le compte de service de la sauvegarde est membre de <b>Admins du domaine</b>, « parce que c\'était plus simple ».' },
  { id: 'e-thomas-da', a: 'THOMAS', b: 'DA', type: 'MemberOf', fix: null, why: 'Thomas est administrateur du domaine : légitime, à condition que ce compte ne serve que sur des machines Tier 0.' },
  { id: 'e-sup-thomas', a: 'SUP', b: 'THOMAS', type: 'ForceChangePassword', fix: 'acl', why: 'Une délégation posée à la racine du domaine permet au support de réinitialiser le mot de passe de <b>tous</b> les comptes, y compris ceux des administrateurs.' },
  { id: 'e-du-sql', a: 'DU', b: 'SQL', type: 'Kerberoastable', fix: 'gmsa', why: 'svc-sql a un nom de principal de service (SPN) et un mot de passe humain inchangé depuis plus de deux ans : n\'importe quel utilisateur peut demander un ticket de service et tenter de deviner ce mot de passe hors ligne.' },
  { id: 'e-sql-da', a: 'SQL', b: 'DA', type: 'MemberOf', fix: 'sqlda', why: 'Le compte SQL de l\'ERP est membre de <b>Admins du domaine</b> alors qu\'il n\'a besoin que de droits sur sa base.' },
  { id: 'e-du-tpl', a: 'DU', b: 'TPL', type: 'Enroll', fix: 'adcs', why: 'Tout utilisateur peut demander un certificat avec ce modèle.' },
  { id: 'e-tpl-da', a: 'TPL', b: 'DA', type: 'ADCSESC1', fix: 'adcs', why: 'Le modèle laisse le demandeur <b>fournir lui-même le nom du titulaire</b> et autorise l\'authentification client : un certificat au nom d\'un administrateur permet de s\'authentifier comme lui.' },
];
// remédiations proposées : bonnes et mauvaises (casse un service ou ne coupe rien)
RW.GFIX = {
  'e-du-maint': [['laps', true], ['localoff', false], ['ignore', false]],
  'e-du-bkp': [['laps', true], ['bkpoff', false]],
  'e-gpp-maint': [['vendor', true], ['vendoroff', false]],
  'e-maint-thomas': [['tier', true], ['logoff', false]],
  'e-bkp-svcb': [['svcb', true], ['svcbdisable', false]],
  'e-svcb-da': [['svcb', true], ['svcbdisable', false]],
  'e-sup-thomas': [['acl', true], ['supdel', false]],
  'e-du-sql': [['gmsa', true], ['sqldisable', false]],
  'e-sql-da': [['sqlda', true], ['sqldisable', false]],
  'e-du-tpl': [['adcs', true], ['caoff', false]],
  'e-tpl-da': [['adcs', true], ['caoff', false]],
};
RW.FIXES = {
  laps: { t: 'Retirer « Utilisateurs du domaine » de la GPO et gérer l\'administrateur local avec Windows LAPS', d: 'Un mot de passe administrateur local unique par machine, renouvelé automatiquement et stocké dans l\'AD (ou Entra ID). Le dépannage reste possible, le mouvement latéral par mot de passe partagé disparaît.', edges: ['e-du-maint', 'e-du-bkp'] },
  localoff: { t: 'Désactiver tous les comptes administrateurs locaux sans solution de remplacement', d: '', breaks: 'Plus aucun moyen de dépanner un serveur hors domaine : la prochaine panne de relation d\'approbation laisse le serveur inaccessible.', edges: [] },
  ignore: { t: 'Accepter le risque (le serveur est « interne »)', d: '', breaks: null, edges: [] },
  bkpoff: { t: 'Éteindre le serveur de sauvegarde en dehors des heures de sauvegarde', d: '', breaks: 'Les sauvegardes de nuit échouent la moitié du temps et le chemin reste ouvert quand il tourne.', edges: [] },
  vendor: { t: 'Retirer les droits permanents du prestataire : accès par bastion, compte nominatif, MFA et session enregistrée, ouvert à la demande', d: 'Le prestataire garde un accès, mais seulement quand on l\'ouvre, tracé et sans droits d\'administration permanents.', edges: ['e-gpp-maint'] },
  vendoroff: { t: 'Supprimer définitivement l\'accès du prestataire', d: '', breaks: 'Le contrat de maintenance de la ligne de production n\'est plus honoré : le prestataire ne peut plus intervenir.', edges: [] },
  tier: { t: 'Appliquer le tiering : les comptes Tier 0 ne peuvent plus ouvrir de session sur les serveurs Tier 1 (GPO « Refuser l\'ouverture de session ») et rejoignent « Protected Users »', d: 'Les secrets des administrateurs du domaine ne se retrouvent plus jamais dans la mémoire d\'un serveur moins protégé.', edges: ['e-maint-thomas'] },
  logoff: { t: 'Demander à Thomas de fermer sa session', d: 'Ça coupe ce chemin aujourd\'hui, mais rien n\'empêche la prochaine session : le chemin reviendra.', breaks: null, edges: [], temp: true },
  svcb: { t: 'Retirer svc-sauvegarde des Admins du domaine : droits « Opérateurs de sauvegarde » sur les machines sauvegardées, serveur de sauvegarde sorti du domaine', d: 'Le compte de sauvegarde n\'a plus que les droits nécessaires, et la console de sauvegarde ne dépend plus de l\'AD qu\'elle protège.', edges: ['e-bkp-svcb', 'e-svcb-da'] },
  svcbdisable: { t: 'Désactiver le compte svc-sauvegarde', d: '', breaks: 'Plus aucune sauvegarde ne tourne cette nuit.', edges: [] },
  acl: { t: 'Déplacer la délégation du support sur l\'OU « Utilisateurs » uniquement (les OU Admins et Tier 0 en sont exclues)', d: 'Le support réinitialise toujours les mots de passe des utilisateurs, plus jamais ceux des administrateurs.', edges: ['e-sup-thomas'] },
  supdel: { t: 'Retirer au support tout droit de réinitialisation de mot de passe', d: '', breaks: 'Les 400 utilisateurs n\'ont plus de support pour les mots de passe oubliés : les tickets s\'empilent chez toi.', edges: [] },
  gmsa: { t: 'Faire tourner SQL sous un compte de service géré de groupe (gMSA) : mot de passe de 240 caractères, renouvelé par l\'AD', d: 'Un ticket de service obtenu ne sert plus à rien : le mot de passe est impossible à deviner.', edges: ['e-du-sql'] },
  sqldisable: { t: 'Désactiver svc-sql', d: '', breaks: 'L\'ERP s\'arrête : plus de facturation ni de logistique.', edges: [] },
  sqlda: { t: 'Retirer svc-sql des Admins du domaine (droits limités à sa base et à son serveur)', d: 'Même si son mot de passe était trouvé, il n\'ouvrirait plus le domaine.', edges: ['e-sql-da'] },
  adcs: { t: 'Corriger le modèle : le nom du titulaire est construit depuis l\'AD (plus « fourni dans la demande ») et l\'émission exige l\'approbation d\'un gestionnaire de certificats', d: 'Les certificats Wi-Fi et VPN continuent d\'être émis, mais plus personne ne peut en demander un au nom d\'un autre.', edges: ['e-du-tpl', 'e-tpl-da'] },
  svcbnoright: { t: 'svc-sauvegarde retiré des Admins du domaine sans droits de remplacement', d: '', breaks: 'svc-sauvegarde n\'a plus aucun droit de sauvegarde : les tâches de cette nuit échoueront (ajoute-le à « Opérateurs de sauvegarde »).', edges: [] },
  supnoright: { t: 'Délégation du support retirée sans être recréée sur l\'OU Utilisateurs', d: '', breaks: 'Le support ne peut plus réinitialiser aucun mot de passe : les 400 utilisateurs n\'ont plus de dépannage.', edges: [] },
  caoff: { t: 'Arrêter l\'autorité de certification', d: '', breaks: 'Les certificats Wi-Fi (802.1X) et GlobalProtect ne se renouvellent plus : dans quelques semaines, plus personne ne se connecte.', edges: [] },
};
RW.graphLive = L => RW.GEDGES.filter(e => !L.graph.fixed.includes(e.id));
RW.graphPaths = (L, max = 20) => {
  const live = RW.graphLive(L); const out = [];
  const srcs = RW.GNODES.filter(n => n.src).map(n => n.id);
  const dfs = (n, path, seen) => { if (out.length >= max) return; if (n === 'DA') { out.push(path.slice()); return; } for (const e of live.filter(x => x.a === n)) { if (seen.has(e.b)) continue; seen.add(e.b); path.push(e.id); dfs(e.b, path, seen); path.pop(); seen.delete(e.b); } };
  for (const s of srcs) dfs(s, [], new Set([s]));
  return out;
};
RW.graphBroken = L => L.graph.broken.map(f => RW.FIXES[f].breaks).filter(Boolean);

// ===================================================================== recommandations (mission 7)
RW.RECO = [
  { id: 'mfa-vpn', t: 'MFA sur le VPN pour tous, prestataires compris (authentification SAML vers Entra ID + accès conditionnel)', eff: 5, imp: 5, cat: 'Identité', key: true },
  { id: 'tiering', t: 'Tiering : comptes Tier 0 interdits sur Tier 1 et 2, administrateurs dans Protected Users', eff: 8, imp: 5, cat: 'Identité', key: true },
  { id: 'laps', t: 'Windows LAPS sur tous les serveurs et postes', eff: 4, imp: 4, cat: 'Identité', key: true },
  { id: 'backup-immut', t: 'Sauvegarde : dépôt principal immuable, console hors domaine avec MFA, test de restauration mensuel', eff: 6, imp: 5, cat: 'Sauvegarde', key: true },
  { id: 'edr-unmanaged', t: 'Intégrer à l\'EDR les serveurs non gérés (SRV-IMPR01, SRV-LEGACY02)', eff: 3, imp: 4, cat: 'Détection', key: true },
  { id: 'tamper', t: 'Activer la protection contre la falsification de l\'EDR sur tout le parc', eff: 1, imp: 4, cat: 'Détection', key: true },
  { id: 'patch-edge', t: 'Correctifs des équipements exposés (pare-feu, VPN) sous 72 h, abonnement aux avis CERT-FR', eff: 4, imp: 4, cat: 'Vulnérabilités' },
  { id: 'phish', t: 'Sensibilisation à l\'hameçonnage et au vishing, exercice trimestriel', eff: 3, imp: 3, cat: 'Humain' },
  { id: 'seg', t: 'Segmentation : SMB et RDP entre serveurs filtrés par le pare-feu, flux d\'administration depuis les PAW uniquement', eff: 10, imp: 4, cat: 'Réseau' },
  { id: 'siem', t: 'SIEM : rétention des journaux portée à 12 mois, journaux des hyperviseurs et du VPN inclus', eff: 12, imp: 3, cat: 'Détection' },
  { id: 'pam', t: 'Bastion d\'administration avec enregistrement des sessions (projet)', eff: 20, imp: 3, cat: 'Identité' },
  { id: 'av-swap', t: 'Changer d\'éditeur d\'antivirus', eff: 12, imp: 1, cat: 'Détection', trap: 'Ce n\'est pas l\'antivirus qui a échoué : l\'alerte LSASS a été vue, puis fermée à tort. Changer d\'outil ne corrige ni le processus de tri ni les droits.' },
  { id: 'insurance', t: 'Souscrire une cyberassurance qui couvre le paiement des rançons', eff: 2, imp: 0, cat: 'Gouvernance', trap: 'Une assurance n\'empêche aucune intrusion, et payer ne garantit ni la clé de déchiffrement ni l\'effacement des données volées.' },
  { id: 'no-remote', t: 'Interdire le télétravail', eff: 2, imp: 0, cat: 'Gouvernance', trap: 'Le problème n\'est pas le télétravail mais un compte VPN sans MFA. La mesure fâche tout le monde et laisse la faille ouverte pour le prestataire.' },
];
RW.CAPACITY = 40;

// ===================================================================== opérations (journal rejouable)
const OPS = {};
const dev = (L, id) => { const d = L.devices.find(x => x.id === id); if (!d) throw new Error('Appareil introuvable : ' + id); return d; };
const acc = (L, sam) => { const a = L.accounts.find(x => x.sam.toLowerCase() === String(sam).toLowerCase().replace(/^aurora\\/, '')); if (!a) throw new Error('Compte introuvable : ' + sam); return a; };
RW.dev = (L, id) => L.devices.find(x => x.id === id);
RW.acc = (L, sam) => L.accounts.find(x => x.sam.toLowerCase() === String(sam).toLowerCase().replace(/^aurora\\/, ''));
const actlog = (L, o) => { L.actions = L.actions || []; L.actions.unshift(Object.assign({ t: L.now, by: 'adm-quentin', status: 'Terminée' }, o)); };
const cost = (L, m) => { if (L.spec.clock) RW.advance(L, m); };

OPS['inc.update'] = (L, a) => { Object.assign(L.inc, a.patch); };
OPS['alert.update'] = (L, a) => { const x = L.alerts.find(z => z.id === a.id); if (!x) throw new Error('Alerte introuvable'); Object.assign(x, a.patch); };
OPS['flag'] = (L, a) => { if (!RW.ev(L, a.id)) throw new Error('Événement introuvable'); if (!L.inc.flagged.includes(a.id)) L.inc.flagged.push(a.id); };
OPS['unflag'] = (L, a) => { L.inc.flagged = L.inc.flagged.filter(x => x !== a.id); };
OPS['evidence.add'] = (L, a) => { if (!RW.ev(L, a.id)) throw new Error('Événement introuvable'); if (!L.inc.evidence.includes(a.id)) L.inc.evidence.push(a.id); cost(L, 1); };
OPS['evidence.rm'] = (L, a) => { L.inc.evidence = L.inc.evidence.filter(x => x !== a.id); };
OPS['finding.set'] = (L, a) => { L.inc.findings[a.k] = a.v; };
OPS['crisis.add'] = (L, a) => { if (!L.inc.crisis.some(c => c.k === a.k)) L.inc.crisis.push({ k: a.k, t: L.now }); cost(L, 3); };
OPS['comment'] = (L, a) => { L.inc.comments.push({ t: L.now, txt: String(a.txt).slice(0, 500), by: 'adm-quentin' }); };
OPS['query'] = (L, a) => { const r = RW.query(L, a.q); L.queries.push({ q: a.q, src: a.src || 'logs', ok: !r.error, n: r.rows ? r.rows.length : 0, t: L.now }); if (L.queries.length > 80) L.queries.shift(); cost(L, 2); return r; };
OPS['dev.isolate'] = (L, a) => { const d = dev(L, a.id); if (!d.onboarded) throw new Error('Appareil non intégré à l\'EDR : action impossible.'); if (d.off) throw new Error('Appareil éteint : l\'action restera en attente.'); d.isolated = a.mode || 'full'; actlog(L, { kind: 'Isoler l\'appareil', target: d.id, detail: d.isolated === 'full' ? 'Isolement complet' : 'Isolement sélectif' }); cost(L, 2); };
OPS['dev.release'] = (L, a) => { const d = dev(L, a.id); d.isolated = null; actlog(L, { kind: 'Libérer de l\'isolement', target: d.id }); cost(L, 1); };
OPS['dev.pkg'] = (L, a) => { const d = dev(L, a.id); if (!d.onboarded) throw new Error('Appareil non intégré à l\'EDR.'); if (d.off || d.reimaged) throw new Error('Appareil injoignable : la collecte est impossible.'); d.pkg = true; actlog(L, { kind: 'Collecter le package d\'investigation', target: d.id, detail: 'Package_' + d.id + '.zip (journaux, processus, connexions, tâches planifiées, services)' }); cost(L, 1); };
OPS['dev.av'] = (L, a) => { const d = dev(L, a.id); d.av = true; actlog(L, { kind: 'Exécuter une analyse antivirus (complète)', target: d.id }); cost(L, 1); };
OPS['dev.restrict'] = (L, a) => { const d = dev(L, a.id); d.restricted = !d.restricted; if (d.restricted && d.state === 'encrypting') d.state = 'contained'; actlog(L, { kind: d.restricted ? 'Restreindre l\'exécution des applications' : 'Retirer les restrictions', target: d.id }); cost(L, 1); };
OPS['dev.shutdown'] = (L, a) => { const d = dev(L, a.id); d.off = true; actlog(L, { kind: 'Arrêt de l\'appareil', target: d.id, detail: 'Mémoire vive perdue (processus, connexions, clés éventuelles).' }); cost(L, 2); };
OPS['dev.reimage'] = (L, a) => { const d = dev(L, a.id); d.reimaged = true; d.state = 'ok'; actlog(L, { kind: 'Réinstallation de l\'appareil', target: d.id, detail: 'Disque effacé : preuves détruites.' }); cost(L, 5); };
OPS['dev.onboard'] = (L, a) => { const d = dev(L, a.id); if (/Linux \(appliance/.test(d.os)) throw new Error('Appliance non prise en charge par le capteur EDR : surveille-la par le réseau et isole-la au pare-feu.'); d.onboarded = true; actlog(L, { kind: 'Intégration au service EDR', target: d.id, detail: 'Script d\'intégration déployé par GPO' }); };
OPS['acct.disable'] = (L, a) => { const x = acc(L, a.sam); if (x.sam === L.me) throw new Error('Tu ne peux pas désactiver ton propre compte d\'intervention.'); x.enabled = false; actlog(L, { kind: 'Désactiver dans Active Directory', target: x.sam }); cost(L, 2); };
OPS['acct.enable'] = (L, a) => { const x = acc(L, a.sam); x.enabled = true; actlog(L, { kind: 'Activer dans Active Directory', target: x.sam }); };
OPS['acct.delete'] = (L, a) => { const x = acc(L, a.sam); x.deleted = true; x.enabled = false; actlog(L, { kind: 'Supprimer le compte', target: x.sam, detail: 'Objet supprimé : SID, groupes et historique perdus pour l\'enquête.' }); cost(L, 1); };
OPS['acct.revoke'] = (L, a) => { const x = acc(L, a.sam); if (!x.synced) throw new Error('Ce compte n\'existe que dans l\'AD local : aucune session Entra ID à révoquer.'); x.sessionsRevoked = true; actlog(L, { kind: 'Révoquer toutes les sessions (Entra ID)', target: x.sam }); cost(L, 2); };
OPS['acct.reset'] = (L, a) => { const x = acc(L, a.sam); if (x.sam === 'krbtgt') return OPS['krbtgt.reset'](L, a); x.pwdReset = true; x.pwdLastSet = L.now; actlog(L, { kind: 'Réinitialiser le mot de passe', target: x.sam }); cost(L, 2); };
OPS['acct.compromised'] = (L, a) => { const x = acc(L, a.sam); x.compromised = true; actlog(L, { kind: 'Marquer l\'utilisateur comme compromis', target: x.sam }); };
OPS['grp.remove'] = (L, a) => { const x = acc(L, a.sam); if (!x.groups.includes(a.group)) throw new Error(`${x.sam} n'est pas membre de « ${a.group} »`); x.groups = x.groups.filter(g => g !== a.group); actlog(L, { kind: 'Retirer du groupe', target: x.sam, detail: a.group }); cost(L, 1); };
OPS['krbtgt.reset'] = (L) => { const last = L.krb.resets[L.krb.resets.length - 1]; L.krb.resets.push(L.now); const k = acc(L, 'krbtgt'); k.pwdLastSet = L.now; if (last != null && L.now - last < 10 * H) L.krb.broken = true; actlog(L, { kind: 'Réinitialisation du mot de passe krbtgt', target: 'krbtgt', detail: `Réinitialisation n° ${L.krb.resets.length}` }); cost(L, 2); };
OPS['krbtgt.schedule'] = (L, a = {}) => { if (!L.krb.resets.length) throw new Error('Fais d\'abord la première réinitialisation.'); L.krb.scheduled = a.at || L.krb.resets[L.krb.resets.length - 1] + 10 * H + 30 * MIN; actlog(L, { kind: 'Seconde réinitialisation krbtgt planifiée', target: 'krbtgt', detail: 'Prévue le ' + RW.util.longd(L.krb.scheduled) + ' (après réplication et expiration des tickets de 10 h)' }); };
OPS['gp.logout'] = (L, a) => { const s = L.gpUsers.find(x => x.user === a.user); if (!s) throw new Error('Aucune session active pour ' + a.user); L.gpUsers = L.gpUsers.filter(x => x !== s); L.gpKicked = (L.gpKicked || []).concat(a.user); L.events.push({ _id: 'e' + (L.seq++), _t: 'GlobalProtect', t: L.now, eventid: 'gateway-logout', stage: 'logout', auth_method: s.auth, srcuser: s.user, srcregion: s.region, machinename: s.computer, public_ip: s.pub, private_ip: s.vip, status: 'success', error: 'Logout by administrator', portal: 'GP-Portal-Aurora', gateway: s.gw, login_duration: String(Math.round((L.now - s.login) / 1000)), client_os: s.client, client_ver: '6.2.4-561', tunnel_type: s.tunnel }); cost(L, 1); };
OPS['graph.fix'] = (L, a) => { const f = RW.FIXES[a.fix]; if (!f) throw new Error('Remédiation inconnue'); L.graph.tried.push(a.fix); if (f.breaks) { if (!L.graph.broken.includes(a.fix)) L.graph.broken.push(a.fix); } for (const e of f.edges) if (!L.graph.fixed.includes(e)) L.graph.fixed.push(e); if (a.fix === 'svcb') { const s = RW.acc(L, 'svc-sauvegarde'); s.groups = s.groups.filter(g => g !== 'Admins du domaine'); if (!s.groups.includes('Opérateurs de sauvegarde')) s.groups.push('Opérateurs de sauvegarde'); } if (a.fix === 'sqlda') { const s = RW.acc(L, 'svc-sql'); s.groups = s.groups.filter(g => g !== 'Admins du domaine'); } if (a.fix === 'tier') { const t = RW.acc(L, 'adm-thomas'); if (!t.groups.includes('Protected Users')) t.groups.push('Protected Users'); } };
OPS['graph.undo'] = (L, a) => { L.graph.broken = L.graph.broken.filter(f => f !== a.fix); };
OPS['bk.restore'] = (L, a) => { const p = L.backup.points.find(x => x.id === a.point); if (!p) throw new Error('Point de restauration introuvable'); const R0 = L.backup.repos.find(x => x.id === p.repo); if (R0 && R0.wiped && p.t <= R0.wiped) throw new Error('Ce point de restauration a été supprimé.'); const r = { id: 'R' + (L.backup.restores.length + 1), vm: a.vm, point: a.point, pt: p.t, repo: p.repo, target: a.target, scan: !!a.scan, scope: a.scope || 'full', t: L.now, status: 'Réussite' }; if (a.target === 'prod' && L.devices.some(d => d.state !== 'ok' && !d.isolated) ) r.warn = 'Restauré dans un réseau où l\'attaquant est peut-être encore présent.'; L.backup.restores.push(r); L.backup.log.unshift({ t: L.now, lvl: 'ok', msg: `Restauration de ${a.vm} depuis le point du ${RW.util.dt(p.t)} (${p.repo}) vers ${a.target === 'lab' ? 'le laboratoire isolé LAB-RESTAURATION' : 'la production'}${a.scan ? ', avec analyse antivirus préalable' : ''} : réussite.` }); cost(L, 10); };
OPS['bk.console'] = (L, a) => { Object.assign(L.backup.console, a.patch); L.backup.log.unshift({ t: L.now, lvl: 'info', msg: 'Paramètres de sécurité de la console modifiés par ' + (L.backup.console.domainJoined ? 'AURORA\\adm-quentin' : 'bkp-admin-quentin (compte local)') + '.' }); };
OPS['bk.repo'] = (L, a) => { const r = L.backup.repos.find(x => x.id === a.id); if (!r) throw new Error('Dépôt introuvable'); Object.assign(r, a.patch); L.backup.log.unshift({ t: L.now, lvl: 'info', msg: `Dépôt ${r.name} modifié${a.patch.hardened ? ' : converti en dépôt Linux durci, immuable ' + r.immDays + ' jours, identifiants à usage unique' : ''}.` }); };
OPS['bk.verify'] = (L, a) => { L.backup.verify = { freq: a.freq, jobs: a.jobs, t: L.now }; L.backup.log.unshift({ t: L.now, lvl: 'ok', msg: `Vérification automatique des sauvegardes planifiée (${a.freq}) dans le laboratoire isolé.` }); };
OPS['bk.lock'] = (L) => { L.backup.locked = true; L.backup.log.unshift({ t: L.now, lvl: 'warn', msg: 'Console verrouillée : sessions fermées, mots de passe des comptes de la console changés, accès réseau limité au poste d\'administration.' }); cost(L, 3); };
OPS['reco.set'] = (L, a) => { for (const k of ['s1', 's2', 'later']) L.reco[k] = L.reco[k].filter(x => x !== a.id); if (a.to) L.reco[a.to].push(a.id); };
OPS['settings'] = (L, a) => { Object.assign(L.settings, a.patch); actlog(L, { kind: 'Paramètres du portail modifiés', target: Object.keys(a.patch).join(', ') }); };
OPS['wait'] = (L, a) => { cost(L, a.min || 5); };
// ---------- opérations du terminal (hôtes Windows, annuaire, NAS) : même journal rejouable que les consoles
const OUSRV = 'OU=Serveurs,OU=Aurora,DC=aurora,DC=local';
RW.OUSRV = OUSRV;
RW.host = (L, id) => { L.hosts = L.hosts || {}; return L.hosts[id] || (L.hosts[id] = { rules: [], block: false, svc: {}, stopped: [], tasksOff: [], collected: [], exclRm: [], admRm: [], respawn: 0 }); };
RW.svcState = (L, id, name) => { const h = RW.host(L, id); const base = id === 'SRV-FICHIERS01' && /^xqvt7lk$/i.test(name) ? { status: 'Running', startup: 'Manual' } : null; if (!base) return null; return Object.assign(base, h.svc[name.toLowerCase()] || {}); };
RW.pawAllowed = (L, id) => RW.host(L, id).rules.some(r => r.dir === 'in' && r.action === 'allow' && /(^|,)\s*(10\.10\.1\.50|any)\s*(,|$)/i.test(r.remote));
OPS['host.fwrule'] = (L, a) => { const d = dev(L, a.id); const h = RW.host(L, d.id); h.rules.push({ name: a.name, dir: a.dir || 'in', action: a.action || 'allow', remote: a.remote || 'Any', port: a.port || 'Any' }); actlog(L, { kind: 'Règle de pare-feu Windows ajoutée', target: d.id, detail: `${a.name} (${a.dir === 'out' ? 'sortante' : 'entrante'}, ${a.action === 'block' ? 'bloquer' : 'autoriser'}, ${a.remote || 'Any'})` }); };
OPS['host.fwblock'] = (L, a) => { const d = dev(L, a.id); const h = RW.host(L, d.id); h.block = !!a.on; if (a.on) { if (!d.isolated) d.isolated = 'selective'; } else if (d.isolated === 'selective') d.isolated = null; actlog(L, { kind: a.on ? 'Isolement par le pare-feu Windows (tout bloqué sauf règles d\'autorisation)' : 'Pare-feu Windows : stratégie par défaut rétablie', target: d.id }); cost(L, 2); };
OPS['svc.stop'] = (L, a) => { const h = RW.host(L, a.id); const k = a.name.toLowerCase(); h.svc[k] = Object.assign({}, h.svc[k], { status: 'Stopped' }); actlog(L, { kind: 'Service arrêté', target: a.id, detail: a.name }); cost(L, 1); };
OPS['svc.set'] = (L, a) => { const h = RW.host(L, a.id); const k = a.name.toLowerCase(); h.svc[k] = Object.assign({}, h.svc[k], { startup: a.startup }); actlog(L, { kind: 'Type de démarrage du service modifié', target: a.id, detail: a.name + ' : ' + a.startup }); };
OPS['proc.stop'] = (L, a) => {
  const d = dev(L, a.id); const h = RW.host(L, d.id); const n = a.name.toLowerCase().replace(/\.exe$/, '');
  if (n === 'lockd') { const s = RW.svcState(L, d.id, 'xQvT7Lk'); if (s && s.status === 'Running') { h.respawn++; actlog(L, { kind: 'Processus arrêté puis relancé par le service xQvT7Lk', target: d.id, detail: 'lockd.exe' }); cost(L, 1); return; } if (d.state === 'encrypting') d.state = 'contained'; }
  if (!h.stopped.includes(n)) h.stopped.push(n); actlog(L, { kind: 'Processus arrêté', target: d.id, detail: n + '.exe' }); cost(L, 1);
};
OPS['task.disable'] = (L, a) => { const h = RW.host(L, a.id); if (!h.tasksOff.includes(a.name)) h.tasksOff.push(a.name); actlog(L, { kind: 'Tâche planifiée désactivée (conservée pour l\'enquête)', target: a.id, detail: a.name }); };
OPS['ir.collect'] = (L, a) => { const d = dev(L, a.id); if (d.off || d.reimaged) throw new Error('Appareil injoignable'); const h = RW.host(L, d.id); if (!h.collected.includes(a.kind)) h.collected.push(a.kind); if (['security', 'proc', 'net'].every(k => h.collected.includes(k)) && !d.pkg) { d.pkg = true; actlog(L, { kind: 'Collecte d\'investigation (terminal)', target: d.id, detail: 'Journal Sécurité, processus et connexions exportés dans C:\\IR' }); } cost(L, 1); };
OPS['mp.unexclude'] = (L, a) => { const h = RW.host(L, a.id); if (!h.exclRm.includes(a.path.toLowerCase())) h.exclRm.push(a.path.toLowerCase()); actlog(L, { kind: 'Exclusion antivirus retirée', target: a.id, detail: a.path }); };
OPS['local.rmadmin'] = (L, a) => { const h = RW.host(L, a.id); const m = a.member.toLowerCase(); if (!h.admRm.includes(m)) h.admRm.push(m); actlog(L, { kind: 'Retiré du groupe Administrateurs local', target: a.id, detail: a.member }); RW.syncGraph(L); };
OPS['ad.addgrp'] = (L, a) => { const x = acc(L, a.sam); if (!L.groups.includes(a.group)) throw new Error('Groupe introuvable'); if (!x.groups.includes(a.group)) x.groups.push(a.group); actlog(L, { kind: 'Ajouter au groupe', target: x.sam, detail: a.group }); RW.syncGraph(L); };
OPS['ad.set'] = (L, a) => { const x = acc(L, a.sam); if (a.logonWs !== undefined) x.logonWs = a.logonWs; if (a.spnRemove && x.spn && x.spn.toLowerCase() === a.spnRemove.toLowerCase()) x.spn = null; if (a.spnAdd) x.spn = a.spnAdd; if (a.mustChange !== undefined) x.mustChange = !!a.mustChange; actlog(L, { kind: 'Attributs du compte modifiés', target: x.sam, detail: Object.keys(a).filter(k => k !== 'sam').join(', ') }); RW.syncGraph(L); };
OPS['ad.kds'] = (L) => { L.ad.kds = true; };
OPS['ad.gmsa'] = (L, a) => { if (!L.ad.kds) throw new Error('Key does not exist'); let g = L.ad.gmsa.find(x => x.name.toLowerCase() === a.name.toLowerCase()); if (!g) { g = { name: a.name, dns: a.dns, hosts: a.hosts || [], spn: null }; L.ad.gmsa.push(g); } if (a.spnAdd) g.spn = a.spnAdd; if (a.spnRemove && g.spn === a.spnRemove) g.spn = null; actlog(L, { kind: 'Compte de service géré (gMSA)', target: a.name, detail: g.spn || 'créé' }); RW.syncGraph(L); };
OPS['gpo.new'] = (L, a) => { if (!L.ad.gpos[a.name]) L.ad.gpos[a.name] = { reg: {} }; };
OPS['gpo.reg'] = (L, a) => { const g = L.ad.gpos[a.name]; if (!g) throw new Error('GPO introuvable'); g.reg[(a.key + '\\' + a.value).toLowerCase()] = a.data; RW.syncGraph(L); };
OPS['gpo.link'] = (L, a) => { if (!L.ad.gpos[a.name]) throw new Error('GPO introuvable'); const l = L.ad.links[a.target] = L.ad.links[a.target] || []; if (!l.includes(a.name)) l.push(a.name); actlog(L, { kind: 'GPO liée', target: a.name, detail: a.target }); RW.syncGraph(L); };
OPS['gpo.unlink'] = (L, a) => { const l = L.ad.links[a.target] || []; if (!l.includes(a.name)) throw new Error('Lien introuvable'); L.ad.links[a.target] = l.filter(x => x !== a.name); actlog(L, { kind: 'Lien de GPO supprimé', target: a.name, detail: a.target }); RW.syncGraph(L); };
OPS['laps.perm'] = (L, a) => { if (!L.ad.lapsPerm.includes(a.ou)) L.ad.lapsPerm.push(a.ou); RW.syncGraph(L); };
OPS['acl.rm'] = (L, a) => { const k = a.dn.toLowerCase(); const cur = Object.keys(L.ad.acl).find(x => x.toLowerCase() === k); if (cur) L.ad.acl[cur] = L.ad.acl[cur].filter(w => w.toLowerCase() !== a.who.toLowerCase()); actlog(L, { kind: 'Délégation retirée', target: a.who, detail: a.dn }); RW.syncGraph(L); };
OPS['acl.grant'] = (L, a) => { const cur = Object.keys(L.ad.acl).find(x => x.toLowerCase() === a.dn.toLowerCase()) || a.dn; const l = L.ad.acl[cur] = L.ad.acl[cur] || []; if (!l.some(w => w.toLowerCase() === a.who.toLowerCase())) l.push(a.who); actlog(L, { kind: 'Délégation accordée (réinitialisation des mots de passe)', target: a.who, detail: a.dn }); RW.syncGraph(L); };
OPS['tpl.set'] = (L, a) => { const t = L.ad.tpl[a.name]; if (!t) throw new Error('Modèle introuvable'); if (a.nameFlag != null) t.nameFlag = +a.nameFlag; if (a.enrollFlag != null) t.enrollFlag = +a.enrollFlag; actlog(L, { kind: 'Modèle de certificat modifié', target: a.name }); RW.syncGraph(L); };
OPS['nas.block'] = (L, a) => { if (!L.nas.blocked.includes(a.src)) L.nas.blocked.push(a.src); cost(L, 1); };
OPS['nas.unblock'] = (L, a) => { L.nas.blocked = L.nas.blocked.filter(x => x !== a.src); };
// remédiations réalisées au terminal : le graphe constate l'état réel de l'annuaire (il n'ajoute jamais de correction fictive)
RW.syncGraph = L => {
  const ad = L.ad, has = (sam, g) => { const x = RW.acc(L, sam); return !!x && x.groups.includes(g); };
  const fix = f => { if (!L.graph.tried.includes(f)) L.graph.tried.push(f); for (const e of RW.FIXES[f].edges) if (!L.graph.fixed.includes(e)) L.graph.fixed.push(e); };
  const brk = (f, on) => { const i = L.graph.broken.indexOf(f); if (on && i < 0) L.graph.broken.push(f); if (!on && i >= 0) L.graph.broken.splice(i, 1); };
  const srvLinks = ad.links[OUSRV] || []; const laps = ad.gpos['GPO-LAPS-Serveurs'];
  const lapsOn = srvLinks.some(n => { const g = ad.gpos[n]; return g && +g.reg['hklm\\software\\microsoft\\policies\\laps\\backupdirectory'] >= 1; }) && ad.lapsPerm.some(o => o.toLowerCase() === OUSRV.toLowerCase());
  if (!srvLinks.includes('GPO-Serveurs-AdminsLocaux') && lapsOn) fix('laps');
  if (RW.host(L, 'SRV-MAINT01').admRm.includes('aurora\\gp-prestataires')) fix('vendor');
  const th = RW.acc(L, 'adm-thomas'); if (th && th.groups.includes('Protected Users') && th.logonWs && !th.logonWs.split(',').map(x => x.trim().toUpperCase()).some(w => { const d = RW.dev(L, w); return d && d.tier > 0; })) fix('tier');
  const sb = !has('svc-sauvegarde', 'Admins du domaine'); if (sb && has('svc-sauvegarde', 'Opérateurs de sauvegarde')) fix('svcb'); brk('svcbnoright', sb && !has('svc-sauvegarde', 'Opérateurs de sauvegarde'));
  if (!has('svc-sql', 'Admins du domaine')) fix('sqlda');
  const sq = RW.acc(L, 'svc-sql'); if (sq && !sq.spn && ad.gmsa.some(g => /^MSSQLSvc\/SRV-ERP01/i.test(g.spn || ''))) fix('gmsa');
  const root = Object.keys(ad.acl).find(k => k.toLowerCase() === 'dc=aurora,dc=local'); const sup = w => w.toLowerCase() === 'aurora\\support-n1';
  const rootOff = !(ad.acl[root] || []).some(sup), ouOn = Object.keys(ad.acl).some(k => /^ou=utilisateurs,ou=aurora,dc=aurora,dc=local$/i.test(k) && ad.acl[k].some(sup));
  if (rootOff && ouOn) fix('acl'); brk('supnoright', rootOff && !ouOn);
  const tp = ad.tpl['Aurora-Utilisateur-Auth']; if (!(tp.nameFlag & 1) && (tp.enrollFlag & 2)) fix('adcs');
};
RW.OPS = OPS;

function act(L, op, a = {}) {
  const f = OPS[op]; if (!f) throw new Error('Opération inconnue : ' + op);
  const r = f(L, a); if (!L._replaying) L.ops.push({ op, a: clone(a) }); return r;
}
RW.act = act;

// ===================================================================== horloge du boss (chaque action coûte du temps simulé)
// L'attaque se poursuit à heures fixes tant que l'attaquant garde un pied dans le réseau et des identifiants valides.
RW.SCHEDULE = [
  { id: 'wipe', at: T(21, 4, 0), t: 'Suppression des sauvegardes du dépôt principal' },
  { id: 'erp', at: T(21, 4, 8), t: 'Chiffrement de SRV-ERP01' },
  { id: 'hv', at: T(21, 4, 22), t: 'Chiffrement des disques des machines virtuelles sur le cluster Hyper-V' },
];
RW.foothold = L => { const vpn = L.gpUsers.some(s => s.user === 'svc-technalp') || (RW.acc(L, 'svc-technalp').enabled && !L.gpKicked); const host = !RW.dev(L, 'SRV-ADM01').isolated && !RW.dev(L, 'SRV-ADM01').off; return { vpn, host, ok: (vpn || !RW.dev(L, 'SRV-MAINT01').isolated) && host }; };
RW.creds = L => (RW.acc(L, 'adm-thomas').enabled && !RW.acc(L, 'adm-thomas').deleted) || (RW.acc(L, 'svc-sauvegarde2').enabled && !RW.acc(L, 'svc-sauvegarde2').deleted);
RW.advance = (L, m) => {
  const to = L.now + m * MIN;
  for (const s of RW.SCHEDULE) {
    if (s.at > to || s.at <= L.now || (L.fired || []).includes(s.id)) continue;
    L.fired = (L.fired || []).concat(s.id);
    const alive = RW.foothold(L).ok && RW.creds(L);
    if (s.id === 'wipe') { if (alive && !L.backup.locked && !RW.dev(L, 'SRV-BACKUP01').isolated && !(L.nas && L.nas.blocked.includes('10.10.30.5'))) { L.backup.repos[0].wiped = s.at; L.backup.log.unshift({ t: s.at, lvl: 'warn', msg: 'Suppression des sauvegardes dans REPO-NAS01 demandée par AURORA\\adm-thomas. REPO-NAS01 : 0 point de restauration.' }); L.lost = (L.lost || []).concat('wipe'); } else L.stopped = (L.stopped || []).concat('wipe'); }
    if (s.id === 'erp') { const d = RW.dev(L, 'SRV-ERP01'); if (alive && !d.isolated) { d.state = 'encrypted'; d.risk = 'Élevé'; L.lost = (L.lost || []).concat('erp'); L.alerts.unshift({ id: 'da-erp', t: s.at, title: 'Activité de rançongiciel : chiffrement de fichiers en masse', sev: 'Élevée', dev: 'SRV-ERP01', acct: 'svc-sauvegarde2', tac: 'TA0040', tech: 'T1486', src: 'EDR', ev: 'encrypt', status: 'Nouvelle', desc: 'Le chiffrement s\'est propagé à SRV-ERP01 : la base de l\'ERP est inaccessible.', rec: 'Couper les comptes et l\'accès de l\'attaquant.' }); } else L.stopped = (L.stopped || []).concat('erp'); }
    if (s.id === 'hv') { if (alive) { ['HV-NODE01', 'HV-NODE02'].forEach(id => { RW.dev(L, id).state = 'encrypted'; }); L.lost = (L.lost || []).concat('hv'); L.alerts.unshift({ id: 'da-hv', t: s.at, title: 'Chiffrement des disques virtuels sur les hôtes Hyper-V', sev: 'Élevée', dev: 'HV-NODE01', acct: 'adm-thomas', tac: 'TA0040', tech: 'T1486', src: 'EDR', ev: 'encrypt', status: 'Nouvelle', desc: 'Les fichiers VHDX du cluster sont chiffrés : toutes les machines virtuelles s\'arrêtent en même temps.', rec: '—' }); } else L.stopped = (L.stopped || []).concat('hv'); }
  }
  L.now = to;
};

// ===================================================================== création / persistance
function createLab(spec = {}) {
  const L = { spec, ops: [], ui: { route: (spec.start && spec.start.xdr) || 'home' }, now: RW.NOW };
  buildBase(L);
  if (spec.clock) {
    L.now = RW.BOSS_START;
    // la nuit du boss : le dépôt principal n'a pas encore été vidé, seule une partie des alertes est là
    L.backup.repos[0].wiped = null; L.backup.repos[0].used = 14.2e12;
    L.backup.log = L.backup.log.filter(x => !/REPO-NAS01|REPO-OBJ01|tâche de copie/.test(x.msg));
    for (const j of ['JOB-AD', 'JOB-FICHIERS', 'JOB-ERP']) for (let d = 7; d <= 20; d++) L.backup.points.push({ id: `REPO-NAS01-${j}-${d}`, job: j, repo: 'REPO-NAS01', t: T(d, 22, 0), size: 0 });
    L.gpUsers = L.gpUsers.filter(s => s.user === 'svc-technalp');
  }
  if (typeof spec.setup === 'function') { L._replaying = true; spec.setup(L, RW); L._replaying = false; }
  return L;
}
RW.createLab = createLab;
RW.snapshot = L => JSON.stringify({ v: 1, ops: L.ops, route: L.ui && L.ui.route, ui: L.ui ? { xr: L.ui.xr, fw: L.ui.fw, bk: L.ui.bk } : null, ps: L.ps ? L.ps.hist.slice(-200) : [] });
RW.restore = (spec, json) => {
  let d; try { d = typeof json === 'string' ? JSON.parse(json) : json; } catch (e) { return createLab(spec); }
  if (!d || d.v !== 1) return createLab(spec);
  const L = createLab(spec); L._replaying = true;
  for (const r of d.ops || []) { try { OPS[r.op](L, r.a); L.ops.push(r); } catch (e) { /* devenue invalide : ignorée */ } }
  L._replaying = false; if (d.route) L.ui.route = d.route; if (d.ui) { if (d.ui.xr) L.ui.xr = d.ui.xr; if (d.ui.fw) L.ui.fw = d.ui.fw; if (d.ui.bk) L.ui.bk = d.ui.bk; } if (d.ps && d.ps.length) { L.ps = L.ps || { hist: [] }; L.ps.hist = d.ps; }
  return L;
};

// ===================================================================== moteur de requêtes (KQL simplifié)
RW.TABLES = {
  SecurityEvent: { time: 'TimeGenerated', cols: ['TimeGenerated', 'Computer', 'EventID', 'Activity', 'Account', 'TargetUserName', 'LogonType', 'LogonTypeName', 'IpAddress', 'WorkstationName', 'AuthenticationPackageName', 'SubjectUserName', 'NewProcessName', 'CommandLine', 'ParentProcessName', 'MemberName', 'TargetAccount', 'TaskName', 'Status', 'SubStatus', 'PrivilegeList'], desc: 'Journal Sécurité des serveurs Windows (agent)' },
  Event: { time: 'TimeGenerated', cols: ['TimeGenerated', 'Computer', 'EventLog', 'Source', 'EventID', 'RenderedDescription', 'ServiceName', 'ImagePath', 'AccountName'], desc: 'Journal Système des serveurs Windows (installations de services…)' },
  GlobalProtect: { time: 'TimeGenerated', cols: ['TimeGenerated', 'eventid', 'stage', 'auth_method', 'tunnel_type', 'srcuser', 'srcregion', 'machinename', 'public_ip', 'private_ip', 'client_ver', 'client_os', 'status', 'error', 'portal', 'gateway', 'login_duration'], desc: 'Journaux GlobalProtect du pare-feu (syslog PAN-OS)' },
  PanTraffic: { time: 'TimeGenerated', cols: ['TimeGenerated', 'src', 'dst', 'srcuser', 'app', 'dport', 'url', 'category', 'action', 'rule', 'from_zone', 'to_zone', 'bytes_sent', 'bytes_received', 'session_end_reason'], desc: 'Journal de trafic du pare-feu (syslog PAN-OS)' },
  SigninLogs: { time: 'TimeGenerated', cols: ['TimeGenerated', 'UserPrincipalName', 'AppDisplayName', 'IPAddress', 'Location', 'ResultType', 'ResultDescription', 'ConditionalAccessStatus', 'AuthenticationRequirement', 'ClientAppUsed', 'UserAgent'], desc: 'Connexions Entra ID' },
  DeviceProcessEvents: { time: 'Timestamp', cols: ['Timestamp', 'DeviceName', 'ActionType', 'AccountName', 'FileName', 'ProcessCommandLine', 'InitiatingProcessFileName', 'SHA256'], desc: 'Processus créés sur les appareils (EDR)' },
  DeviceLogonEvents: { time: 'Timestamp', cols: ['Timestamp', 'DeviceName', 'ActionType', 'AccountDomain', 'AccountName', 'LogonType', 'RemoteIP', 'RemoteDeviceName', 'IsLocalAdmin'], desc: 'Ouvertures de session sur les appareils (EDR)' },
  DeviceNetworkEvents: { time: 'Timestamp', cols: ['Timestamp', 'DeviceName', 'ActionType', 'RemoteUrl', 'RemoteIP', 'RemotePort', 'InitiatingProcessFileName', 'InitiatingProcessAccountName', 'SentBytes'], desc: 'Connexions réseau des appareils (EDR)' },
  DeviceFileEvents: { time: 'Timestamp', cols: ['Timestamp', 'DeviceName', 'ActionType', 'FileName', 'FolderPath', 'InitiatingProcessFileName', 'InitiatingProcessAccountName', 'Count'], desc: 'Activité sur les fichiers (EDR)' },
};
RW.HUNT = ['DeviceProcessEvents', 'DeviceLogonEvents', 'DeviceNetworkEvents', 'DeviceFileEvents'];
RW.SIEM = ['SecurityEvent', 'Event', 'GlobalProtect', 'PanTraffic', 'SigninLogs'];
RW.rowsOf = (L, table) => { const tm = RW.TABLES[table].time; return L.events.filter(e => e._t === table).map(e => { const o = { [tm]: e.t }; for (const c of RW.TABLES[table].cols) if (c !== tm && e[c] !== undefined) o[c] = e[c]; Object.defineProperty(o, '_e', { value: e }); return o; }); };

// --- analyseur
function lex(s) {
  const out = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
    if (c === '"' || c === '\'') { let j = i + 1, v = ''; while (j < s.length && s[j] !== c) { if (s[j] === '\\' && s[j + 1]) { v += s[j + 1]; j += 2; continue; } v += s[j++]; } if (j >= s.length) throw qerr('Chaîne de caractères non terminée.'); out.push({ k: 'str', v }); i = j + 1; continue; }
    const two = s.slice(i, i + 3);
    if (/^(!~|!=|==|=~|>=|<=|\.\.)/.test(two)) { out.push({ k: 'op', v: two.slice(0, 2) }); i += 2; continue; }
    if ('|(),<>=![]*'.includes(c)) { out.push({ k: 'op', v: c }); i++; continue; }
    const dm = /^datetime\s*\(([^)]*)\)/.exec(s.slice(i));
    if (dm) { out.push({ k: 'id', v: 'datetime' }, { k: 'op', v: '(' }, { k: 'str', v: dm[1].trim() }, { k: 'op', v: ')' }); i += dm[0].length; continue; }
    const m = /^[A-Za-z_][\w\-~]*|^\d+(\.\d+)?[dhms]?/.exec(s.slice(i));
    if (m) { const w = m[0]; if (/^\d/.test(w)) out.push({ k: 'num', v: w }); else { const ww = w.replace(/-$/, ''); out.push({ k: 'id', v: ww }); i += ww.length; continue; } i += w.length; continue; }
    throw qerr(`Caractère inattendu « ${c} ».`);
  }
  return out;
}
const qerr = (m, kind = 'syntax') => Object.assign(new Error(m), { kind });
const KW = new Set(['and', 'or', 'not', 'has', 'contains', 'startswith', 'endswith', 'in', 'by', 'asc', 'desc', 'true', 'false', 'between', 'has_any', 'matches']);
RW.query = (L, q) => {
  try {
    const parts = splitPipe(String(q || '').trim());
    if (!parts[0]) throw qerr('Requête vide. Commence par le nom d\'une table, par exemple SecurityEvent.');
    const tname = parts[0].trim();
    const tdef = RW.TABLES[tname];
    if (!tdef) { const near = Object.keys(RW.TABLES).find(t => t.toLowerCase() === tname.toLowerCase()); throw qerr(`Impossible de résoudre la table ou l'expression nommée « ${tname} ».${near ? ` Les noms sont sensibles à la casse : tu voulais dire « ${near} » ?` : ''}`, 'semantic'); }
    let cols = tdef.cols.slice(); let rows = RW.rowsOf(L, tname); let sorted = false; const tm = tdef.time;
    for (const raw of parts.slice(1)) {
      const p = raw.trim(); const toks = lex(p); if (!toks.length) throw qerr('Opérateur manquant après « | ».');
      const op = toks[0].v; const rest = toks.slice(1);
      if (op === 'where') { if (!rest.length) throw qerr('« where » attend une condition.'); const ex = parseExpr(rest, cols); rows = rows.filter(r => truthy(evalE(ex, r, L))); }
      else if (op === 'project') { const want = listIds(rest); for (const c of want) if (!cols.includes(c)) throw unk(c, cols); cols = want; }
      else if (op === 'project-away') { const want = listIds(rest); for (const c of want) if (!cols.includes(c)) throw unk(c, cols); cols = cols.filter(c => !want.includes(c)); }
      else if (op === 'sort' || op === 'order') { if (!rest[0] || rest[0].v !== 'by') throw qerr(`« ${op} » doit être suivi de « by ».`); const c = rest[1] && rest[1].v; if (!cols.includes(c)) throw unk(c, cols); const asc = rest[2] && rest[2].v === 'asc'; rows = rows.slice().sort((a, b) => cmp(a[c], b[c]) * (asc ? 1 : -1)); sorted = true; }
      else if (op === 'take' || op === 'limit') { const nn = rest[0] && +rest[0].v; if (!(nn >= 0)) throw qerr(`« ${op} » attend un nombre.`); rows = rows.slice(0, nn); }
      else if (op === 'top') { const nn = rest[0] && +rest[0].v; if (!(nn >= 0) || !rest[1] || rest[1].v !== 'by') throw qerr('Syntaxe : top 10 by Colonne [asc|desc]'); const c = rest[2] && rest[2].v; if (!cols.includes(c)) throw unk(c, cols); const asc = rest[3] && rest[3].v === 'asc'; rows = rows.slice().sort((a, b) => cmp(a[c], b[c]) * (asc ? 1 : -1)).slice(0, nn); sorted = true; }
      else if (op === 'distinct') { const want = listIds(rest); for (const c of want) if (!cols.includes(c)) throw unk(c, cols); const seen = new Set(); rows = rows.filter(r => { const k = want.map(c => r[c]).join('\u0001'); if (seen.has(k)) return false; seen.add(k); return true; }).map(r => Object.fromEntries(want.map(c => [c, r[c]]))); cols = want; }
      else if (op === 'summarize') {
        const byI = rest.findIndex(t => t.v === 'by'); const agg = rest.slice(0, byI < 0 ? rest.length : byI); const by = byI < 0 ? [] : listIds(rest.slice(byI + 1));
        for (const c of by) if (!cols.includes(c)) throw unk(c, cols);
        let name = 'count_', fn = 'count', arg = null;
        if (agg.length >= 3 && agg[1].v === '=') { name = agg[0].v; agg.splice(0, 2); }
        if (!agg.length || !['count', 'dcount', 'sum', 'min', 'max'].includes(agg[0].v)) throw qerr('Agrégations prises en charge : count(), dcount(Col), sum(Col), min(Col), max(Col).');
        fn = agg[0].v; if (agg[1] && agg[1].v === '(' && agg[2] && agg[2].v !== ')') arg = agg[2].v;
        if (arg && !cols.includes(arg)) throw unk(arg, cols);
        if (name === 'count_' && fn !== 'count') name = fn + '_' + arg;
        const grp = new Map();
        for (const r of rows) { const k = by.map(c => r[c]).join('\u0001'); if (!grp.has(k)) grp.set(k, { key: Object.fromEntries(by.map(c => [c, r[c]])), rs: [] }); grp.get(k).rs.push(r); }
        rows = [...grp.values()].map(g => { let v; if (fn === 'count') v = g.rs.length; else if (fn === 'dcount') v = new Set(g.rs.map(r => r[arg])).size; else if (fn === 'sum') v = g.rs.reduce((s, r) => s + (+r[arg] || 0), 0); else if (fn === 'min') v = g.rs.reduce((m, r) => m == null || cmp(r[arg], m) < 0 ? r[arg] : m, null); else v = g.rs.reduce((m, r) => m == null || cmp(r[arg], m) > 0 ? r[arg] : m, null); return Object.assign({}, g.key, { [name]: v }); });
        rows.sort((a, b) => b[name] - a[name]); cols = by.concat(name); sorted = true;
      }
      else if (op === 'count') { rows = [{ Count: rows.length }]; cols = ['Count']; sorted = true; }
      else if (op === 'extend') throw qerr('« extend » n\'est pas pris en charge dans cette console simulée : utilise where, project, summarize, sort, take, distinct, top.');
      else throw qerr(`Opérateur de requête inconnu « ${op} ». Opérateurs pris en charge : where, project, project-away, sort by, order by, take, limit, top, distinct, summarize, count.`);
    }
    if (!sorted && rows.length && rows[0][tm] !== undefined) rows = rows.slice().sort((a, b) => b[tm] - a[tm]);
    const total = rows.length;
    return { cols, rows: rows.slice(0, 1000), total, time: tm };
  } catch (e) { return { error: e.message, kind: e.kind || 'syntax' }; }
};
const unk = (c, cols) => { const near = cols.find(x => x.toLowerCase() === String(c).toLowerCase()); return qerr(`Impossible de résoudre l'expression scalaire nommée « ${c} ».${near ? ` Les noms de colonnes sont sensibles à la casse : « ${near} » ?` : ''}`, 'semantic'); };
function splitPipe(s) { const out = []; let cur = '', q = null; for (const c of s) { if (q) { cur += c; if (c === q) q = null; continue; } if (c === '"' || c === '\'') { q = c; cur += c; continue; } if (c === '|') { out.push(cur); cur = ''; continue; } cur += c; } out.push(cur); return out; }
const listIds = toks => { const out = []; for (const t of toks) { if (t.v === ',') continue; if (t.k !== 'id') throw qerr(`Nom de colonne attendu, trouvé « ${t.v} ».`); out.push(t.v); } if (!out.length) throw qerr('Liste de colonnes vide.'); return out; };
const cmp = (a, b) => (typeof a === 'number' && typeof b === 'number') ? a - b : String(a == null ? '' : a).localeCompare(String(b == null ? '' : b), 'fr', { numeric: true });
const truthy = v => v === true;
function parseExpr(toks, cols) {
  let i = 0;
  const peek = () => toks[i], next = () => toks[i++];
  const expect = v => { const t = next(); if (!t || t.v !== v) throw qerr(`« ${v} » attendu${t ? ` au lieu de « ${t.v} »` : ' en fin de condition'}.`); };
  function orE() { let l = andE(); while (peek() && peek().v === 'or') { next(); l = { k: 'or', l, r: andE() }; } return l; }
  function andE() { let l = notE(); while (peek() && peek().v === 'and') { next(); l = { k: 'and', l, r: notE() }; } return l; }
  function notE() { if (peek() && peek().v === 'not') { next(); expect('('); const e = orE(); expect(')'); return { k: 'not', e }; } return cmpE(); }
  function cmpE() {
    if (peek() && peek().v === '(') { next(); const e = orE(); expect(')'); return e; }
    const l = val();
    const t = peek(); if (!t) return l;
    const ops = ['==', '!=', '=~', '!~', '>', '<', '>=', '<=', 'has', 'contains', 'startswith', 'endswith', 'in', 'between', 'has_any'];
    let neg = false; let opv = t.v;
    if (t.v === '!' && toks[i + 1] && ['has', 'contains', 'in', 'startswith', 'endswith'].includes(toks[i + 1].v)) { next(); neg = true; opv = peek().v; }
    if (t.v === '=' ) throw qerr('Pour comparer, utilise « == » (et non « = »).');
    if (!ops.includes(opv)) return l;
    next();
    if (opv === 'in' || opv === 'has_any') { let ci = false; if (peek() && peek().v === '~') { next(); ci = true; } expect('('); const items = []; while (peek() && peek().v !== ')') { if (peek().v === ',') { next(); continue; } items.push(val()); } expect(')'); return { k: 'in', l, items, neg, ci, any: opv === 'has_any' }; }
    if (opv === 'between') { expect('('); const a = val(); expect('..'); const b = val(); expect(')'); return { k: 'between', l, a, b }; }
    const r = val(); return { k: 'cmp', op: opv, l, r, neg };
  }
  function val() {
    const t = next(); if (!t) throw qerr('Valeur attendue en fin de condition.');
    if (t.k === 'str') return { k: 'lit', v: t.v };
    if (t.k === 'num') { if (/[dhms]$/.test(t.v)) throw qerr(`Une durée (« ${t.v} ») s'utilise dans ago(${t.v}).`); return { k: 'lit', v: +t.v }; }
    if (t.v === 'true' || t.v === 'false') return { k: 'lit', v: t.v === 'true' };
    if (t.k === 'id' && peek() && peek().v === '(') {
      const fn = t.v; next(); const args = []; while (peek() && peek().v !== ')') { if (peek().v === ',') { next(); continue; } const a = next(); args.push(a); } expect(')');
      if (fn === 'ago') { const m = /^(\d+)([dhms])$/.exec(args[0] && args[0].v || ''); if (!m) throw qerr('ago() attend une durée : ago(7d), ago(12h), ago(30m).'); return { k: 'ago', ms: +m[1] * { d: D, h: H, m: MIN, s: 1000 }[m[2]] }; }
      if (fn === 'datetime') { const s = args.map(a => a.v).join(' ').replace(/\s*-\s*/g, '-').replace(/\s*:\s*/g, ':'); const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T]?(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(s.replace(/(\d{4}-\d{2}-\d{2})(\d)/, '$1 $2')); if (!m) throw qerr('datetime() attend une date : datetime(2026-11-08) ou datetime(2026-11-08 02:00).'); return { k: 'lit', v: Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) }; }
      if (fn === 'tolower' || fn === 'toupper') { const c = args[0] && args[0].v; if (!cols.includes(c)) throw unk(c, cols); return { k: 'fn', fn, c }; }
      throw qerr(`Fonction « ${fn}() » non prise en charge ici (disponibles : ago, datetime, tolower, toupper).`);
    }
    if (t.k === 'id') { if (KW.has(t.v)) throw qerr(`Valeur attendue avant « ${t.v} ».`); if (!cols.includes(t.v)) throw unk(t.v, cols); return { k: 'col', c: t.v }; }
    throw qerr(`Valeur inattendue « ${t.v} ».`);
  }
  const e = orE(); if (i < toks.length) throw qerr(`Élément inattendu « ${toks[i].v} » dans la condition. Combine les conditions avec « and » / « or ».`);
  return e;
}
function evalE(e, r, L) {
  switch (e.k) {
    case 'or': return truthy(evalE(e.l, r, L)) || truthy(evalE(e.r, r, L));
    case 'and': return truthy(evalE(e.l, r, L)) && truthy(evalE(e.r, r, L));
    case 'not': return !truthy(evalE(e.e, r, L));
    case 'lit': return e.v; case 'col': return r[e.c]; case 'ago': return L.now - e.ms;
    case 'fn': { const v = String(r[e.c] == null ? '' : r[e.c]); return e.fn === 'tolower' ? v.toLowerCase() : v.toUpperCase(); }
    case 'in': { const v = evalE(e.l, r, L); const S = e.items.map(x => evalE(x, r, L)); let hit; if (e.any) hit = S.some(x => String(v).toLowerCase().includes(String(x).toLowerCase())); else hit = S.some(x => e.ci ? String(x).toLowerCase() === String(v).toLowerCase() : x == v); return e.neg ? !hit : hit; } // eslint-disable-line eqeqeq
    case 'between': { const v = evalE(e.l, r, L); return v >= evalE(e.a, r, L) && v <= evalE(e.b, r, L); }
    case 'cmp': {
      const a = evalE(e.l, r, L), b = evalE(e.r, r, L); const sa = String(a == null ? '' : a), sb = String(b == null ? '' : b); let v;
      switch (e.op) {
        case '==': v = typeof b === 'number' ? +a === b : sa === sb; break; case '!=': v = typeof b === 'number' ? +a !== b : sa !== sb; break;
        case '=~': v = sa.toLowerCase() === sb.toLowerCase(); break; case '!~': v = sa.toLowerCase() !== sb.toLowerCase(); break;
        case '>': v = cmp(a, b) > 0; break; case '<': v = cmp(a, b) < 0; break; case '>=': v = cmp(a, b) >= 0; break; case '<=': v = cmp(a, b) <= 0; break;
        case 'has': v = new RegExp('(^|[^A-Za-z0-9])' + sb.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^A-Za-z0-9])', 'i').test(sa); break;
        case 'contains': v = sa.toLowerCase().includes(sb.toLowerCase()); break;
        case 'startswith': v = sa.toLowerCase().startsWith(sb.toLowerCase()); break; case 'endswith': v = sa.toLowerCase().endsWith(sb.toLowerCase()); break;
        default: v = false;
      }
      return e.neg ? !v : v;
    }
    default: return false;
  }
}
RW.fmtCell = (c, v) => { if (v == null) return ''; if (/^(TimeGenerated|Timestamp)$/.test(c) && typeof v === 'number') return dt(v); if (/bytes|Bytes/.test(c) && typeof v === 'number') return v.toLocaleString('fr-FR'); return String(v); };

// ===================================================================== API des objectifs
RW.api = {
  dev: (L, id) => RW.dev(L, id), acc: (L, sam) => RW.acc(L, sam), alert: (L, id) => L.alerts.find(a => a.id === id),
  flaggedTags: L => L.inc.flagged.map(id => (RW.ev(L, id) || {})._tag).filter(Boolean),
  evidenceTags: L => L.inc.evidence.map(id => (RW.ev(L, id) || {})._tag).filter(Boolean),
  ranQuery: (L, re, src) => L.queries.some(q => q.ok && (!src || q.src === src) && re.test(q.q)),
  paths: L => RW.graphPaths(L).length, broken: L => RW.graphBroken(L),
  recoEffort: (L, k = 's1') => L.reco[k].reduce((s, id) => s + RW.RECO.find(r => r.id === id).eff, 0),
};
if (typeof module !== 'undefined') module.exports = RW;
})(typeof window !== 'undefined' ? window : globalThis);

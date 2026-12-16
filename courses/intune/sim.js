/* Uptime · Intune — modèle métier pur (sans DOM) : le locataire Intune d'Aurora.
   Namespace unique : G.INT.
   Modélise : appareils gérés (Windows, iOS), objets d'appareil Entra et groupes (affectés et dynamiques),
   inscriptions Autopilot et profils de déploiement, page d'état d'inscription (ESP), stratégies de conformité
   et paramètres de conformité du locataire, catalogue de paramètres et sécurité du point de terminaison
   (BitLocker, Windows LAPS), anneaux Windows Update for Business et profils de mise à jour des fonctionnalités,
   applications Win32 / Microsoft Store et filtres d'attribution, scripts de correction (remediations),
   accès conditionnel lié à la conformité, clés de récupération BitLocker, mots de passe LAPS, journal d'audit.
   Le « backend Graph » (INT.graph) est la seule porte d'écriture : cmdlets Microsoft Graph PowerShell,
   Invoke-MgGraphRequest et console d'administration passent tous par lui et partagent l'état L. */
(function (G) {
'use strict';
const INT = G.INT = G.INT || {};

// ===================================================================== utilitaires déterministes
const MIN = 60000, H = 60 * MIN, D = 24 * H;
const T0 = Date.UTC(2026, 11, 16, 8, 0, 0); // mercredi 16 décembre 2026, 9 h 00 (Paris)

function hash(s) {
  let h = 2166136261 >>> 0;
  s = String(s == null ? '' : s);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}
function rng(seed) {
  let x = hash(seed) || 1;
  return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
}
function hex(seed, n) {
  const r = rng(seed); let o = '';
  for (let i = 0; i < n; i++) o += Math.floor(r() * 16).toString(16);
  return o;
}
function gid(seed) {
  const o = hex('g:' + seed, 32);
  return `${o.slice(0, 8)}-${o.slice(8, 12)}-4${o.slice(13, 16)}-${'89ab'[hash(seed) & 3]}${o.slice(17, 20)}-${o.slice(20, 32)}`;
}
function digits(seed, n) {
  const r = rng('d:' + seed); let o = '';
  for (let i = 0; i < n; i++) o += Math.floor(r() * 10);
  return o;
}
function recoveryPassword(seed) {
  const r = rng('rp:' + seed), parts = [];
  for (let i = 0; i < 8; i++) parts.push(String(Math.floor(r() * 90909) * 11).padStart(6, '0'));
  return parts.join('-');
}
function lapsPassword(seed) {
  const cs = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!#%+=@?';
  const r = rng('laps:' + seed); let o = '';
  for (let i = 0; i < 16; i++) o += cs[Math.floor(r() * cs.length)];
  return o;
}
function norm(s) { return String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
function clone(o) { return o === undefined ? undefined : JSON.parse(JSON.stringify(o)); }
const pad = (n, w = 2) => String(n).padStart(w, '0');
function fmtFr(ms) {
  if (!ms) return '—';
  const d = new Date(ms + H);
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}
function fmtDay(ms) {
  if (!ms) return '—';
  const d = new Date(ms + H);
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}
function fmtIso(ms) { return ms ? new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z') : '0001-01-01T00:00:00Z'; }
function fmtPs(ms) {
  if (!ms) return '01/01/0001 00:00:00';
  const d = new Date(ms);
  return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}
function verCmp(a, b) {
  const x = String(a || '0').split('.').map(n => parseInt(n, 10) || 0), y = String(b || '0').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d < 0 ? -1 : 1; }
  return 0;
}
function lc(s) { return String(s == null ? '' : s).toLowerCase(); }
function getCI(o, k) {
  if (!o || typeof o !== 'object') return undefined;
  if (k in o) return o[k];
  const l = lc(k); for (const x of Object.keys(o)) if (lc(x) === l) return o[x];
  return undefined;
}
INT.util = { MIN, H, D, T0, hash, rng, hex, gid, digits, norm, clone, pad, fmtFr, fmtDay, fmtIso, fmtPs, verCmp, lc, getCI, recoveryPassword, lapsPassword };

// ===================================================================== constantes Aurora
INT.TENANT_ID = '9a4f7c12-58b1-4e23-91a4-7b2c8e90f4d1';
INT.DOMAIN = 'aurora-sport.fr';
INT.INITIAL = 'aurorasport.onmicrosoft.com';
INT.ADMIN = 'adm-infra@aurora-sport.fr';
INT.INCIDENT_T = T0 - 18 * H; // intervention d'Ondalis sur AUR-BIL-06 (mardi 15/12, 15 h)
INT.MIN_OS = '10.0.26100';
INT.OS = {
  w11_25h2: '10.0.26200.7462', w11_24h2: '10.0.26100.7462', w11_24h2_old: '10.0.26100.6584',
  w11_23h2: '10.0.22631.6060', ios: '26.1',
};
INT.SCOPES_ALL = [
  'DeviceManagementManagedDevices.Read.All', 'DeviceManagementManagedDevices.ReadWrite.All', 'DeviceManagementManagedDevices.PrivilegedOperations.All',
  'DeviceManagementConfiguration.Read.All', 'DeviceManagementConfiguration.ReadWrite.All',
  'DeviceManagementServiceConfig.Read.All', 'DeviceManagementServiceConfig.ReadWrite.All',
  'DeviceManagementApps.Read.All', 'DeviceManagementApps.ReadWrite.All', 'DeviceManagementRBAC.Read.All',
  'Group.Read.All', 'Group.ReadWrite.All', 'GroupMember.Read.All', 'Device.Read.All', 'Directory.Read.All', 'User.Read', 'User.Read.All',
  'BitlockerKey.Read.All', 'BitlockerKey.ReadBasic.All', 'DeviceLocalCredential.Read.All', 'DeviceLocalCredential.ReadBasic.All',
  'Policy.Read.All', 'Policy.ReadWrite.ConditionalAccess', 'Application.Read.All', 'AuditLog.Read.All',
];

// Définitions du catalogue de paramètres (sous-ensemble réel des CSP BitLocker / LAPS / Defender / Firewall)
INT.CATALOG = [
  { id: 'device_vendor_msft_bitlocker_requiredeviceencryption', cat: 'BitLocker', name: 'Require Device Encryption', fr: 'Exiger le chiffrement de l\'appareil', kind: 'choice', opts: { '_0': 'Désactivé', '_1': 'Activé' } },
  { id: 'device_vendor_msft_bitlocker_allowwarningforotherdiskencryption', cat: 'BitLocker', name: 'Allow Warning For Other Disk Encryption', fr: 'Autoriser l\'avertissement pour un autre chiffrement de disque', kind: 'choice', opts: { '_0': 'Désactivé (chiffrement silencieux)', '_1': 'Activé' } },
  { id: 'device_vendor_msft_bitlocker_allowwarningforotherdiskencryption_allowstandarduserencryption', cat: 'BitLocker', name: 'Allow Standard User Encryption', fr: 'Autoriser le chiffrement par un utilisateur standard', kind: 'choice', opts: { '_0': 'Désactivé', '_1': 'Activé' } },
  { id: 'device_vendor_msft_bitlocker_encryptionmethodbydrivetype', cat: 'BitLocker', name: 'Choose drive encryption method and cipher strength', fr: 'Méthode de chiffrement par type de lecteur', kind: 'choice', opts: { '_0': 'Désactivé', '_1': 'Activé' } },
  { id: 'device_vendor_msft_bitlocker_encryptionmethodbydrivetype_encryptionmethodwithxtsosdropdown_name', cat: 'BitLocker', name: 'Select the encryption method for operating system drives', fr: 'Méthode pour le lecteur du système', kind: 'choice', opts: { '_3': 'AES-CBC 128', '_4': 'AES-CBC 256', '_6': 'XTS-AES 128', '_7': 'XTS-AES 256' } },
  { id: 'device_vendor_msft_bitlocker_systemdrivesrecoveryoptions', cat: 'BitLocker', name: 'Choose how BitLocker-protected operating system drives can be recovered', fr: 'Options de récupération du lecteur système', kind: 'choice', opts: { '_0': 'Désactivé', '_1': 'Activé' } },
  { id: 'device_vendor_msft_bitlocker_systemdrivesrecoveryoptions_osrequireactivedirectorybackup_name', cat: 'BitLocker', name: 'Do not enable BitLocker until recovery information is stored to AD DS for operating system drives', fr: 'N\'activer BitLocker qu\'après sauvegarde des informations de récupération', kind: 'choice', opts: { '_0': 'Faux', '_1': 'Vrai' } },
  { id: 'device_vendor_msft_bitlocker_configurerecoverypasswordrotation', cat: 'BitLocker', name: 'Configure Recovery Password Rotation', fr: 'Rotation du mot de passe de récupération', kind: 'choice', opts: { '_0': 'Désactivée', '_1': 'Activée pour les appareils joints à Entra ID', '_2': 'Activée pour Entra ID et hybride' } },
  { id: 'device_vendor_msft_laps_policies_backupdirectory', cat: 'LAPS', name: 'Backup Directory', fr: 'Annuaire de sauvegarde', kind: 'choice', opts: { '_0': 'Désactivé (pas de sauvegarde)', '_1': 'Sauvegarder dans Microsoft Entra ID uniquement', '_2': 'Sauvegarder dans Active Directory uniquement' } },
  { id: 'device_vendor_msft_laps_policies_passwordagedays_aad', cat: 'LAPS', name: 'Password Age Days', fr: 'Âge du mot de passe (jours)', kind: 'int', min: 7, max: 365, def: 30 },
  { id: 'device_vendor_msft_laps_policies_passwordcomplexity', cat: 'LAPS', name: 'Password Complexity', fr: 'Complexité du mot de passe', kind: 'choice', opts: { '_1': 'Majuscules', '_2': 'Majuscules + minuscules', '_3': 'Majuscules + minuscules + chiffres', '_4': 'Majuscules + minuscules + chiffres + caractères spéciaux' } },
  { id: 'device_vendor_msft_laps_policies_passwordlength', cat: 'LAPS', name: 'Password Length', fr: 'Longueur du mot de passe', kind: 'int', min: 8, max: 64, def: 14 },
  { id: 'device_vendor_msft_laps_policies_postauthenticationactions', cat: 'LAPS', name: 'Post-authentication actions', fr: 'Actions post-authentification', kind: 'choice', opts: { '_1': 'Réinitialiser le mot de passe', '_3': 'Réinitialiser le mot de passe et déconnecter le compte', '_5': 'Réinitialiser le mot de passe et redémarrer' } },
  { id: 'device_vendor_msft_laps_policies_postauthenticationresetdelay', cat: 'LAPS', name: 'Post Authentication Reset Delay', fr: 'Délai avant action post-authentification (heures)', kind: 'int', min: 0, max: 24, def: 24 },
  { id: 'device_vendor_msft_policy_config_defender_allowrealtimemonitoring', cat: 'Defender', name: 'Allow Realtime Monitoring', fr: 'Autoriser la surveillance en temps réel', kind: 'choice', opts: { '_0': 'Non autorisé', '_1': 'Autorisé' } },
  { id: 'device_vendor_msft_policy_config_defender_signatureupdateinterval', cat: 'Defender', name: 'Signature Update Interval', fr: 'Intervalle de mise à jour des signatures (heures)', kind: 'int', min: 0, max: 24, def: 8 },
  { id: 'vendor_msft_firewall_mdmstore_domainprofile_enablefirewall', cat: 'Pare-feu', name: 'Enable Domain Network Firewall', fr: 'Activer le pare-feu (profil domaine)', kind: 'choice', opts: { '_false': 'Faux', '_true': 'Vrai' } },
  { id: 'vendor_msft_firewall_mdmstore_privateprofile_enablefirewall', cat: 'Pare-feu', name: 'Enable Private Network Firewall', fr: 'Activer le pare-feu (profil privé)', kind: 'choice', opts: { '_false': 'Faux', '_true': 'Vrai' } },
  { id: 'vendor_msft_firewall_mdmstore_publicprofile_enablefirewall', cat: 'Pare-feu', name: 'Enable Public Network Firewall', fr: 'Activer le pare-feu (profil public)', kind: 'choice', opts: { '_false': 'Faux', '_true': 'Vrai' } },
  { id: 'device_vendor_msft_policy_config_update_activehoursstart', cat: 'Windows Update', name: 'Active Hours Start', fr: 'Début des heures d\'activité', kind: 'int', min: 0, max: 23, def: 8 },
  { id: 'device_vendor_msft_policy_config_update_activehoursend', cat: 'Windows Update', name: 'Active Hours End', fr: 'Fin des heures d\'activité', kind: 'int', min: 0, max: 23, def: 17 },
  { id: 'device_vendor_msft_policy_config_experience_allowcortana', cat: 'Expérience', name: 'Allow Cortana', fr: 'Autoriser Cortana', kind: 'choice', opts: { '_0': 'Bloquer', '_1': 'Autoriser' } },
  { id: 'device_vendor_msft_policy_config_power_standbytimeoutpluggedin', cat: 'Alimentation', name: 'Standby Timeout Plugged In', fr: 'Délai de mise en veille sur secteur (s)', kind: 'int', min: 0, max: 86400, def: 1800 },
];
INT.catalogDef = id => INT.CATALOG.find(d => d.id === lc(id)) || null;

// ===================================================================== événements, audit
function ev(L, kind, data) { L.ev.push(Object.assign({ kind, t: L.now }, data || {})); if (L.ev.length > 400) L.ev.splice(0, L.ev.length - 400); }
function hasEv(L, kind, pred) { return (L.ev || []).some(e => e.kind === kind && (!pred || pred(e))); }
function audit(L, activity, target, cat, actor) {
  L.audit.unshift({ id: gid('aud' + L.seq++), when: L.now, actor: actor || L.actor || INT.ADMIN, activity, target: target || '', cat: cat || 'DeviceManagement', result: 'Success' });
  if (L.audit.length > 160) L.audit.length = 160;
}
INT.ev = ev; INT.hasEv = hasEv; INT.audit = audit;

// ===================================================================== construction du locataire
const PEOPLE = [
  ['quentin.lemaire', 'Quentin Lemaire', 'Informatique', '0142', 'w11_25h2'],
  ['marion.chevalier', 'Marion Chevalier', 'Informatique', '0145', 'w11_25h2'],
  ['julien.petit', 'Julien Petit', 'Informatique', '0150', 'w11_25h2'],
  ['sofiane.benali', 'Sofiane Benali', 'Informatique', '0153', 'w11_24h2'],
  ['karim.haddad', 'Karim Haddad', 'Direction', '0104', 'w11_24h2'],
  ['sarah.lambert', 'Sarah Lambert', 'Ventes', '0166', 'w11_24h2'],
  ['hugo.bernard', 'Hugo Bernard', 'Service Desk', '0207', 'w11_25h2'],
  ['lea.fontaine', 'Léa Fontaine', 'Service Desk', '0158', 'w11_24h2'],
  ['camille.dubois', 'Camille Dubois', 'Marketing', '0163', 'w11_24h2'],
  ['paul.mercier', 'Paul Mercier', 'Finance', '0171', 'w11_24h2'],
  ['emma.laurent', 'Emma Laurent', 'Ressources humaines', '0177', 'w11_24h2'],
  ['gerard.blanc', 'Gérard Blanc', 'Billetterie', '0119', 'w11_24h2_old'],
  ['nadia.ziani', 'Nadia Ziani', 'Juridique', '0131', 'w11_23h2'],
  ['olivier.masson', 'Olivier Masson', 'Logistique', '0188', 'w11_24h2'],
  ['ines.morel', 'Inès Morel', 'Communication', '0192', 'w11_25h2'],
  ['thomas.martin', 'Thomas Martin', 'Ventes', '0196', 'w11_24h2'],
];
const MODELS = [['LENOVO', 'ThinkPad T14 Gen 5'], ['LENOVO', 'ThinkPad X1 Carbon Gen 12'], ['HP', 'EliteBook 840 G11'], ['Dell Inc.', 'Latitude 7450']];

function mkUser(upn, displayName, dept, extra) {
  return Object.assign({ id: gid('user:' + upn), userPrincipalName: upn.includes('@') ? upn : `${upn}@${INT.DOMAIN}`, displayName, department: dept || '', accountEnabled: true }, extra || {});
}
function serialOf(name) { return (hash(name) % 2 ? 'PF' : '5CG') + hex('sn:' + name, 7).toUpperCase().replace(/[^0-9A-F]/g, '0'); }

function mkDevice(o) {
  const name = o.name;
  const r = rng('dev:' + name);
  const m = o.model || MODELS[hash(name) % MODELS.length];
  const enc = o.enc !== false;
  const d = {
    id: gid('md:' + name), deviceName: name, azureADDeviceId: gid('aad:' + name),
    userPrincipalName: o.upn || '', userDisplayName: o.userName || '', userId: o.upn ? gid('user:' + o.upn) : null,
    operatingSystem: o.os || 'Windows', osVersion: o.osVersion || INT.OS.w11_24h2,
    manufacturer: m[0], model: m[1], serialNumber: o.serial || serialOf(name),
    joinType: o.join || 'azureADJoined', managedDeviceOwnerType: o.owner || 'company', managementAgent: 'mdm',
    deviceEnrollmentType: o.enrollType || 'windowsAzureADJoin', enrollmentProfileName: o.profile || '',
    enrolledDateTime: o.enrolled || (T0 - Math.floor(60 + r() * 500) * D), lastSyncDateTime: o.lastSync || (T0 - Math.floor(r() * 7 * 60) * MIN - 20 * MIN),
    chassis: o.chassis || 'laptop', kind: o.kind || 'laptop', groupTag: o.groupTag || '',
    secureBoot: o.secureBoot !== false, codeIntegrity: true, tpm: o.tpm !== false, firewall: { domain: true, private: true, public: true },
    defender: { enabled: true, rtp: o.rtp !== false, sigAgeDays: o.sigAge || 0, version: '4.18.25110.5' },
    mdeRisk: o.risk || 'clear', passwordSet: true,
    bl: enc ? { status: 'FullyEncrypted', method: 'XtsAes256', percent: 100, protectors: [] } : { status: 'FullyDecrypted', method: 'None', percent: 0, protectors: [] },
    totalStorageSpaceInBytes: 512 * 1073741824, freeStorageSpaceInBytes: Math.floor((80 + r() * 300) * 1073741824),
    physicalMemoryInBytes: 16 * 1073741824, wiFiMacAddress: hex('mac' + name, 12).toUpperCase(),
    services: { Spooler: 'Running', IntuneManagementExtension: 'Running', WinDefend: 'Running', LanmanWorkstation: 'Running', wuauserv: 'Running' },
    applied: { configs: {}, apps: {}, rings: [], at: 0 }, apps: {}, compliance: {}, complianceState: 'unknown', ncSince: {},
    laps: { localPassword: lapsPassword(name + ':init'), lastSet: T0 - 90 * D, processed: 0, logonAfter: 0 },
    pendingActions: [], deviceActionResults: [], online: o.online !== false, lostMode: false, wiped: false,
  };
  if (enc) {
    d.bl.protectors.push({ id: '{' + gid('tpm:' + name).toUpperCase() + '}', type: 'Tpm' });
    d.bl.protectors.push({ id: '{' + gid('rp:' + name).toUpperCase() + '}', type: 'RecoveryPassword', pw: recoveryPassword(name) });
  }
  return d;
}

function buildBase() {
  const L = {
    now: T0, seq: 1, actor: INT.ADMIN,
    tenant: { id: INT.TENANT_ID, displayName: 'Aurora Sport', domain: INT.DOMAIN, initial: INT.INITIAL, mdmAuthority: 'intune', license: 'Microsoft 365 E3 (Intune Plan 1)', licenseCount: 420 },
    settings: { secureByDefault: false, deviceComplianceCheckinThresholdDays: 30, isScheduledActionEnabled: true, enhancedJailBreak: false },
    graph: { connected: false, account: '', consented: ['openid', 'profile', 'offline_access', 'User.Read'], scopes: [], authType: 'Delegated', app: 'Microsoft Graph Command Line Tools', clientId: '14d82eec-204b-4c2f-b7e8-296a70dab67e' },
    users: [], groups: [], devices: [], autopilot: [], apProfiles: [], esp: null,
    compliance: [], configs: [], deviceConfigs: [], featureProfiles: [], apps: [], filters: [], scripts: [], ca: [],
    bitlocker: [], laps: {}, audit: [], files: {}, hosts: {}, ev: [], seen: {}, ui: {}, R: {},
  };
  // ------------------------------------------------------------- utilisateurs
  for (const p of PEOPLE) L.users.push(mkUser(p[0], p[1], p[2]));
  L.users.push(mkUser('adm-infra', 'ADM Infrastructure', 'Informatique', { admin: true }));
  L.users.push(mkUser('bg-urgence-01@' + INT.INITIAL, 'Accès d\'urgence 01', '', { breakglass: true }));
  L.users.push(mkUser('bg-urgence-02@' + INT.INITIAL, 'Accès d\'urgence 02', '', { breakglass: true }));
  L.users.push(mkUser('kiosque.billetterie', 'Kiosque Billetterie (compte partagé)', 'Billetterie', { shared: true }));
  // ------------------------------------------------------------- appareils gérés
  for (const p of PEOPLE) {
    const name = 'AUR-LT-' + p[3];
    const o = { name, upn: `${p[0]}@${INT.DOMAIN}`, userName: p[1], osVersion: INT.OS[p[4]], groupTag: 'SIEGE', profile: 'AP - Siège - Utilisateur (Entra)' };
    if (name === 'AUR-LT-0163') o.rtp = false;               // RTP coupée par un logiciel de « nettoyage »
    if (name === 'AUR-LT-0171') o.sigAge = 9;                 // signatures Defender en retard
    if (name === 'AUR-LT-0188') o.lastSync = T0 - 41 * D;     // portable resté dans un tiroir
    if (name === 'AUR-LT-0119') { o.lastSync = T0 - 37 * D; o.model = ['HP', 'EliteBook 840 G8']; o.secureBoot = false; }
    if (name === 'AUR-LT-0177') o.enc = false;                // jamais chiffré
    if (name === 'AUR-LT-0131') o.model = ['Dell Inc.', 'Latitude 5420'];
    if (name === 'AUR-LT-0104') { o.join = 'hybridAzureADJoined'; o.enrollType = 'windowsCoManagement'; o.profile = ''; o.groupTag = ''; }
    L.devices.push(mkDevice(o));
  }
  for (let i = 1; i <= 8; i++) {
    const name = 'AUR-BIL-0' + i;
    const o = { name, upn: '', userName: '', osVersion: INT.OS.w11_24h2, model: ['LENOVO', 'ThinkCentre M70q Gen 5'], chassis: 'desktop', kind: 'kiosk', groupTag: 'BILLETTERIE', profile: 'AP - Billetterie - Auto-déploiement', enrollType: 'windowsAzureADJoinUsingDeviceAuth' };
    L.devices.push(mkDevice(o));
  }
  const iphones = [['sarah.lambert', 'Sarah Lambert'], ['karim.haddad', 'Karim Haddad'], ['thomas.martin', 'Thomas Martin']];
  for (const [u, n] of iphones) {
    const d = mkDevice({ name: `iPhone de ${n.split(' ')[0]}`, upn: `${u}@${INT.DOMAIN}`, userName: n, os: 'iOS', osVersion: INT.OS.ios, model: ['Apple', 'iPhone 16'], join: 'azureADRegistered', owner: 'company', kind: 'mobile', chassis: 'phone', enrollType: 'appleBulkWithUser' });
    d.bl = { status: 'NotApplicable', method: 'None', percent: 0, protectors: [] }; d.isIos = true;
    L.devices.push(d);
  }
  // BIL-06 : pare-feu coupé par le technicien d'Ondalis ; BIL-07 : signatures en retard
  const dv = n => L.devices.find(d => d.deviceName === n);
  dv('AUR-BIL-06').firewall = { domain: false, private: false, public: false };
  dv('AUR-BIL-06').laps.logonAfter = INT.INCIDENT_T;
  dv('AUR-BIL-07').defender.sigAgeDays = 6;
  dv('AUR-BIL-04').services.Spooler = 'Stopped'; dv('AUR-BIL-04').svcStart = { Spooler: 'Manual' }; // pilote d'imprimante thermique réinstallé par Ondalis
  // ------------------------------------------------------------- Autopilot (empreintes enregistrées)
  for (const d of L.devices) {
    if (d.operatingSystem !== 'Windows' || d.joinType === 'hybridAzureADJoined') continue;
    L.autopilot.push(mkAutopilot(L, d.serialNumber, d.groupTag, d.manufacturer, d.model, { managedDeviceId: d.id, azureAdDeviceId: d.azureADDeviceId, enrolled: true, profile: d.groupTag === 'BILLETTERIE' ? 'ap-bil' : 'ap-siege-legacy' }));
  }
  // ------------------------------------------------------------- groupes Entra
  const grp = (name, desc, o) => { const g = Object.assign({ id: gid('grp:' + name), displayName: name, description: desc, mailEnabled: false, mailNickname: name.toLowerCase().replace(/[^a-z0-9]/g, ''), securityEnabled: true, groupTypes: [], membershipRule: null, membershipRuleProcessingState: null, members: [], createdDateTime: T0 - 200 * D }, o || {}); L.groups.push(g); return g; };
  grp('GRP-INT-Postes-Windows', 'Tous les PC Windows d\'entreprise gérés par Intune', { groupTypes: ['DynamicMembership'], membershipRule: '(device.deviceOSType -eq "Windows") -and (device.deviceOwnership -eq "Company") -and (device.managementType -eq "MDM")', membershipRuleProcessingState: 'On' });
  grp('GRP-INT-Pilote', 'Anneau pilote : postes de la DSI (affectation directe)', { members: ['AUR-LT-0142', 'AUR-LT-0145', 'AUR-LT-0150', 'AUR-LT-0153'].map(n => dv(n).azureADDeviceId) });
  grp('GRP-INT-Siege', 'Portables du siège (nom AUR-LT-*)', { groupTypes: ['DynamicMembership'], membershipRule: '(device.displayName -startsWith "AUR-LT") -and (device.deviceOSType -eq "Windows")', membershipRuleProcessingState: 'On' });
  grp('GRP-INT-Billetterie', 'Kiosques de billetterie du stade (balise de groupe Autopilot BILLETTERIE)', { groupTypes: ['DynamicMembership'], membershipRule: '(device.devicePhysicalIds -any (_ -eq "[OrderID]:BILLETTERIE"))', membershipRuleProcessingState: 'On' });
  grp('GRP-INT-Utilisateurs-Siege', 'Utilisateurs licenciés du siège', { members: L.users.filter(u => !u.admin && !u.breakglass && !u.shared).map(u => u.id) });
  grp('GRP-BreakGlass', 'Comptes d\'accès d\'urgence — à exclure de TOUTES les stratégies d\'accès conditionnel', { members: L.users.filter(u => u.breakglass).map(u => u.id) });
  // ------------------------------------------------------------- profils Autopilot existants
  L.apProfiles.push(mkProfile(L, { id: 'ap-bil', '@odata.type': '#microsoft.graph.azureADWindowsAutopilotDeploymentProfile', displayName: 'AP - Billetterie - Auto-déploiement', description: 'Kiosques du stade : mode auto-déploiement, sans utilisateur', deviceNameTemplate: 'AUR-BIL-%RAND:2%', mode: 'selfDeploying', outOfBoxExperienceSettings: { hidePrivacySettings: true, hideEULA: true, userType: 'standard', deviceUsageType: 'shared', skipKeyboardSelectionPage: true, hideEscapeLink: true } }, [grpId(L, 'GRP-INT-Billetterie')]));
  L.apProfiles.push(mkProfile(L, { id: 'ap-siege-legacy', '@odata.type': '#microsoft.graph.azureADWindowsAutopilotDeploymentProfile', displayName: 'AP - Siège - Utilisateur (Entra)', description: 'Profil historique (2025) — affecté manuellement, à remplacer par un groupe dynamique', deviceNameTemplate: 'AUR-LT-%RAND:4%', mode: 'userDriven', outOfBoxExperienceSettings: { hidePrivacySettings: true, hideEULA: true, userType: 'administrator', deviceUsageType: 'singleUser', skipKeyboardSelectionPage: false, hideEscapeLink: true } }, []));
  L.esp = { id: 'esp-default', displayName: 'Toutes les inscriptions (par défaut)', showInstallationProgress: true, blockDeviceSetupRetryByUser: false, allowDeviceResetOnInstallFailure: true, allowLogCollectionOnInstallFailure: true, installProgressTimeoutInMinutes: 60, customErrorMessage: 'L\'installation a rencontré une erreur. Contactez le Service Desk Aurora (poste 4357).', allowDeviceUseOnInstallFailure: false, trackInstallProgressForAutopilotOnly: true, selectedMobileAppIds: [], installQualityUpdates: true };
  // ------------------------------------------------------------- conformité existante
  L.compliance.push(mkCompliance(L, {
    id: gid('cp:legacy'), '@odata.type': '#microsoft.graph.windows10CompliancePolicy', displayName: 'WIN - Conformité de base (2024)',
    description: 'Stratégie historique : antivirus et pare-feu uniquement. À remplacer par la conformité Aurora 2027.',
    osMinimumVersion: '10.0.19045', defenderEnabled: true, rtpEnabled: true, antivirusRequired: true, signatureOutOfDate: true, activeFirewallRequired: true,
    scheduledActionsForRule: [{ ruleName: 'PasswordRequired', scheduledActionConfigurations: [{ actionType: 'block', gracePeriodHours: 0, notificationTemplateId: '', notificationMessageCCList: [] }] }],
  }, [{ groupId: grpId(L, 'GRP-INT-Postes-Windows') }], T0 - 400 * D));
  L.compliance.push(mkCompliance(L, {
    id: gid('cp:ios'), '@odata.type': '#microsoft.graph.iosCompliancePolicy', displayName: 'IOS - Conformité smartphones', description: 'Code d\'accès 6 chiffres, iOS 18 minimum, pas de jailbreak.',
    passcodeRequired: true, passcodeMinimumLength: 6, osMinimumVersion: '18.0', securityBlockJailbrokenDevices: true,
    scheduledActionsForRule: [{ ruleName: 'PasswordRequired', scheduledActionConfigurations: [{ actionType: 'block', gracePeriodHours: 24, notificationTemplateId: '', notificationMessageCCList: [] }] }],
  }, [{ groupId: 'allDevices' }], T0 - 300 * D));
  // ------------------------------------------------------------- anneau historique (conflit à nettoyer)
  L.deviceConfigs.push(mkRing(L, { id: gid('ring:legacy'), displayName: 'WUfB - Tous les postes (2023)', description: 'Anneau unique historique : report 30 jours, aucune échéance', qualityUpdatesDeferralPeriodInDays: 30, featureUpdatesDeferralPeriodInDays: 365, deadlineForQualityUpdatesInDays: null, deadlineForFeatureUpdatesInDays: null, deadlineGracePeriodInDays: null }, [{ groupId: grpId(L, 'GRP-INT-Postes-Windows') }], T0 - 700 * D));
  // ------------------------------------------------------------- filtres d'attribution
  L.filters.push({ id: gid('flt:kiosk'), displayName: 'FLT - Kiosques billetterie', description: 'Nom commençant par AUR-BIL', platform: 'windows10AndLater', rule: '(device.deviceName -startsWith "AUR-BIL")', createdDateTime: T0 - 90 * D });
  L.filters.push({ id: gid('flt:lenovo'), displayName: 'FLT - Lenovo ThinkPad', description: 'Pilotes et firmware Lenovo', platform: 'windows10AndLater', rule: '(device.manufacturer -eq "LENOVO") and (device.model -startsWith "ThinkPad")', createdDateTime: T0 - 60 * D });
  // ------------------------------------------------------------- applications
  L.apps.push(mkApp(L, { id: gid('app:m365'), '@odata.type': '#microsoft.graph.officeSuiteApp', displayName: 'Microsoft 365 Apps pour les entreprises', publisher: 'Microsoft', version: 'Canal Entreprise mensuel', detect: { type: 'always' } }, [{ intent: 'required', groupId: grpId(L, 'GRP-INT-Siege') }]));
  L.apps.push(mkApp(L, { id: gid('app:7zip'), '@odata.type': '#microsoft.graph.win32LobApp', displayName: '7-Zip 25.01 (x64)', publisher: 'Igor Pavlov', version: '25.01', fileName: '7z2501-x64.intunewin', setupFilePath: '7z2501-x64.msi', installCommandLine: 'msiexec /i "7z2501-x64.msi" /qn', uninstallCommandLine: 'msiexec /x "{23170F69-40C1-2702-2501-000001000000}" /qn', installExperience: { runAsAccount: 'system', deviceRestartBehavior: 'suppress' }, detect: { type: 'msi', productCode: '{23170F69-40C1-2702-2501-000001000000}' }, realProduct: { type: 'msi', productCode: '{23170F69-40C1-2702-2501-000001000000}' } }, [{ intent: 'available', groupId: grpId(L, 'GRP-INT-Utilisateurs-Siege') }]));
  // ------------------------------------------------------------- accès conditionnel (extrait cohérent avec le cours Entra)
  const bg = grpId(L, 'GRP-BreakGlass');
  L.ca.push(mkCa('CA001 - Tous - Bloquer l\'authentification héritée', 'enabled', { users: { includeUsers: ['All'], excludeGroups: [bg] }, applications: { includeApplications: ['All'] }, clientAppTypes: ['exchangeActiveSync', 'other'] }, { operator: 'OR', builtInControls: ['block'] }));
  L.ca.push(mkCa('CA002 - Tous - Exiger la MFA', 'enabled', { users: { includeUsers: ['All'], excludeGroups: [bg] }, applications: { includeApplications: ['All'] }, clientAppTypes: ['all'] }, { operator: 'OR', builtInControls: ['mfa'] }));
  L.ca.push(mkCa('CA010 - Tous - Exiger un appareil conforme (Office 365)', 'enabledForReportingButNotEnforced', { users: { includeUsers: ['All'], excludeGroups: [], excludeUsers: [] }, applications: { includeApplications: ['Office365'] }, platforms: { includePlatforms: ['windows'] }, clientAppTypes: ['all'] }, { operator: 'OR', builtInControls: ['compliantDevice'] }));
  // ------------------------------------------------------------- clés BitLocker et LAPS déjà sauvegardées
  for (const d of L.devices) {
    if (d.isIos) continue;
    if (d.deviceName === 'AUR-LT-0207') continue; // chiffré à la main par l'atelier : clé jamais sauvegardée
    const rp = d.bl.protectors.find(p => p.type === 'RecoveryPassword');
    if (rp) L.bitlocker.push({ id: rp.id.replace(/[{}]/g, '').toLowerCase(), createdDateTime: d.enrolledDateTime + D, deviceId: d.azureADDeviceId, volumeType: 'operatingSystemVolume', key: rp.pw });
  }
  for (const d of L.devices) {
    if (d.isIos || d.joinType !== 'azureADJoined' || d.deviceName === 'AUR-LT-0207') continue;
    L.laps[d.azureADDeviceId] = { deviceName: d.deviceName, accountName: 'Administrator', accountSid: 'S-1-5-21-' + digits(d.deviceName, 10) + '-500', password: lapsPassword(d.deviceName + ':esc'), backupDateTime: T0 - 12 * D - (hash(d.deviceName) % 9) * D, history: [] };
    d.laps.localPassword = L.laps[d.azureADDeviceId].password; d.laps.lastSet = L.laps[d.azureADDeviceId].backupDateTime; d.laps.processed = d.laps.lastSet;
  }
  // stratégie LAPS historique (créée en 2025 pour les kiosques uniquement)
  L.configs.push(mkConfig(L, { id: gid('cfg:laps-bil'), name: 'ES - LAPS - Kiosques (2025)', description: 'Windows LAPS pour les kiosques de billetterie', templateFamily: 'endpointSecurityAccountProtection', templateDisplayName: 'Solution de mot de passe d\'administrateur local (Windows LAPS)', settings: { device_vendor_msft_laps_policies_backupdirectory: '_1', device_vendor_msft_laps_policies_passwordagedays_aad: 30, device_vendor_msft_laps_policies_passwordcomplexity: '_4', device_vendor_msft_laps_policies_passwordlength: 16, device_vendor_msft_laps_policies_postauthenticationactions: '_3', device_vendor_msft_laps_policies_postauthenticationresetdelay: 8 } }, [{ groupId: grpId(L, 'GRP-INT-Billetterie') }], T0 - 150 * D));
  L.configs.push(mkConfig(L, { id: gid('cfg:power'), name: 'SC - Alimentation - Kiosques', description: 'Pas de mise en veille pendant les matchs', templateFamily: 'none', templateDisplayName: '', settings: { device_vendor_msft_policy_config_power_standbytimeoutpluggedin: 0 } }, [{ groupId: grpId(L, 'GRP-INT-Billetterie') }], T0 - 120 * D));
  // ------------------------------------------------------------- premier passage : tout le monde a déjà ses stratégies
  for (const d of L.devices) if (!d.isIos) applyPolicies(L, d, true);
  // ------------------------------------------------------------- fichiers des postes d'administration
  buildFiles(L);
  buildHosts(L);
  recompute(L);
  for (const d of L.devices) for (const k of Object.keys(d.compliance)) if (d.compliance[k] === 'noncompliant') d.ncSince[k] = T0 - 2 * D;
  recompute(L);
  return L;
}

function grpId(L, name) { const g = L.groups.find(x => lc(x.displayName) === lc(name)); return g ? g.id : null; }
function mkAutopilot(L, serial, tag, manufacturer, model, o) {
  o = o || {};
  return {
    id: gid('ap:' + serial), serialNumber: serial, groupTag: tag || '', purchaseOrderIdentifier: '', productKey: '',
    manufacturer: manufacturer || '', model: model || '', enrollmentState: o.enrolled ? 'enrolled' : 'notContacted',
    lastContactedDateTime: o.enrolled ? T0 - 3 * D : 0, addressableUserName: '', userPrincipalName: '',
    managedDeviceId: o.managedDeviceId || '00000000-0000-0000-0000-000000000000', azureActiveDirectoryDeviceId: o.azureAdDeviceId || gid('aadap:' + serial),
    hardwareHashSha: hex('hh:' + serial, 24), deploymentProfileAssignmentStatus: o.profile ? 'assignedInSync' : 'notAssigned',
    deploymentProfileAssignedDateTime: o.profile ? T0 - 100 * D : 0, assignedProfileId: o.profile || null, importedAt: T0 - 120 * D,
  };
}
function mkProfile(L, p, groups) {
  return Object.assign({ language: 'os-default', deviceType: 'windowsPc', enableWhiteGlove: false, extractHardwareHash: true, roleScopeTagIds: ['0'], createdDateTime: T0 - 180 * D, lastModifiedDateTime: T0 - 30 * D, assignments: (groups || []).map(g => ({ id: gid('apa:' + p.id + g), groupId: g })) }, p);
}
function mkCompliance(L, p, assigns, created) {
  return Object.assign({ createdDateTime: created || L.now, lastModifiedDateTime: created || L.now, version: 1, roleScopeTagIds: ['0'], assignments: (assigns || []).map(a => ({ id: gid('cpa:' + p.id + a.groupId), groupId: a.groupId, mode: a.mode || 'include' })) }, p);
}
function mkRing(L, p, assigns, created) {
  return Object.assign({
    '@odata.type': '#microsoft.graph.windowsUpdateForBusinessConfiguration', description: '', automaticUpdateMode: 'autoInstallAtMaintenanceTime', microsoftUpdateServiceAllowed: true, driversExcluded: false,
    qualityUpdatesPaused: false, qualityUpdatesPauseExpiryDateTime: null, featureUpdatesPaused: false, featureUpdatesPauseExpiryDateTime: null, allowWindows11Upgrade: true,
    businessReadyUpdatesOnly: 'userDefined', skipChecksBeforeRestart: false, userPauseAccess: 'disabled', userWindowsUpdateScanAccess: 'enabled', autoRestartNotificationDismissal: 'notConfigured',
    createdDateTime: created || L.now, lastModifiedDateTime: created || L.now, version: 1, roleScopeTagIds: ['0'],
    assignments: (assigns || []).map(a => ({ id: gid('dca:' + p.id + a.groupId), groupId: a.groupId, mode: a.mode || 'include' })),
  }, p);
}
function mkConfig(L, p, assigns, created) {
  return { id: p.id, name: p.name, description: p.description || '', platforms: 'windows10', technologies: 'mdm', templateReference: { templateFamily: p.templateFamily || 'none', templateDisplayName: p.templateDisplayName || '' }, settings: Object.assign({}, p.settings), settingCount: Object.keys(p.settings).length, createdDateTime: created || L.now, lastModifiedDateTime: created || L.now, roleScopeTagIds: ['0'], assignments: (assigns || []).map(a => ({ id: gid('cfa:' + p.id + a.groupId), groupId: a.groupId, mode: a.mode || 'include' })), version: 1 };
}
function mkApp(L, p, assigns) {
  return Object.assign({ description: '', createdDateTime: T0 - 100 * D, lastModifiedDateTime: T0 - 20 * D, isFeatured: false, installExperience: { runAsAccount: 'system', deviceRestartBehavior: 'suppress' }, returnCodes: defaultReturnCodes(), requirement: { arch: 'x64', minOs: '1607' }, uploadState: 'commited', assignments: (assigns || []).map(a => ({ id: gid('mapa:' + p.id + a.groupId), intent: a.intent, groupId: a.groupId, filterId: a.filterId || null, filterType: a.filterType || 'none' })) }, p);
}
function defaultReturnCodes() { return [{ returnCode: 0, type: 'success' }, { returnCode: 1707, type: 'success' }, { returnCode: 3010, type: 'softReboot' }, { returnCode: 1641, type: 'hardReboot' }, { returnCode: 1618, type: 'retry' }]; }
function mkCa(name, state, conditions, grant) {
  return { id: gid('ca:' + name), displayName: name, state, createdDateTime: fmtIso(T0 - 300 * D), modifiedDateTime: fmtIso(T0 - 20 * D), conditions, grantControls: Object.assign({ customAuthenticationFactors: [], termsOfUse: [] }, grant), sessionControls: null };
}
INT.mk = { mkDevice, mkAutopilot, mkProfile, mkCompliance, mkRing, mkConfig, mkApp, mkCa, mkUser };

// ===================================================================== fichiers et hôtes (postes d'administration et postes clients)
const DETECT_BUG = `# Détection : le spouleur d'impression des kiosques doit tourner (imprimantes à billets)
# Auteur : Ondalis - 14/12/2026
$svc = Get-Service -Name Spooler -ErrorAction SilentlyContinue
if ($svc.Status -eq 'Running') {
    Write-Output "Spouleur OK"
    exit 0
} else {
    Write-Output "Spouleur arrete"
    exit 0
}
`;
const REMEDIATE = `# Correction : redémarre le spouleur et le passe en démarrage automatique
Set-Service -Name Spooler -StartupType Automatic
Start-Service -Name Spooler
$svc = Get-Service -Name Spooler
Write-Output "Spouleur : $($svc.Status)"
exit 0
`;
function settingJson(id, value) {
  const def = INT.catalogDef(id);
  if (def && def.kind === 'int') return { '@odata.type': '#microsoft.graph.deviceManagementConfigurationSetting', settingInstance: { '@odata.type': '#microsoft.graph.deviceManagementConfigurationSimpleSettingInstance', settingDefinitionId: id, simpleSettingValue: { '@odata.type': '#microsoft.graph.deviceManagementConfigurationIntegerSettingValue', value } } };
  return { '@odata.type': '#microsoft.graph.deviceManagementConfigurationSetting', settingInstance: { '@odata.type': '#microsoft.graph.deviceManagementConfigurationChoiceSettingInstance', settingDefinitionId: id, choiceSettingValue: { value: id + value, children: [] } } };
}
function policyJson(name, desc, family, tplId, settings) {
  return JSON.stringify({ name, description: desc, platforms: 'windows10', technologies: 'mdm', roleScopeTagIds: ['0'], templateReference: { templateId: tplId, templateFamily: family }, settings: Object.keys(settings).map(k => settingJson(k, settings[k])) }, null, 2) + '\n';
}
INT.policyJson = policyJson;
function buildFiles(L) {
  const adm = {};
  adm['C:\\Baselines\\BitLocker-Aurora.json'] = policyJson('ES - BitLocker - Postes Windows', 'Chiffrement silencieux XTS-AES 256, clé sauvegardée dans Entra ID avant activation, rotation du mot de passe de récupération.', 'endpointSecurityDiskEncryption', '46ddfc50-d10f-4867-b852-9434254b3bff_1', {
    device_vendor_msft_bitlocker_requiredeviceencryption: '_1',
    device_vendor_msft_bitlocker_allowwarningforotherdiskencryption: '_0',
    device_vendor_msft_bitlocker_allowwarningforotherdiskencryption_allowstandarduserencryption: '_1',
    device_vendor_msft_bitlocker_encryptionmethodbydrivetype: '_1',
    device_vendor_msft_bitlocker_encryptionmethodbydrivetype_encryptionmethodwithxtsosdropdown_name: '_7',
    device_vendor_msft_bitlocker_systemdrivesrecoveryoptions: '_1',
    device_vendor_msft_bitlocker_systemdrivesrecoveryoptions_osrequireactivedirectorybackup_name: '_1',
    device_vendor_msft_bitlocker_configurerecoverypasswordrotation: '_1',
  });
  adm['C:\\Baselines\\LAPS-Aurora.json'] = policyJson('ES - LAPS - Postes Windows', 'Windows LAPS : compte Administrator intégré, 16 caractères complexes, rotation 30 jours. Reprise de la GPO du domaine aurora.local.', 'endpointSecurityAccountProtection', 'adc46e5a-f4aa-4ff6-aeff-4f27bc525796_1', {
    device_vendor_msft_laps_policies_backupdirectory: '_2',
    device_vendor_msft_laps_policies_passwordagedays_aad: 30,
    device_vendor_msft_laps_policies_passwordcomplexity: '_4',
    device_vendor_msft_laps_policies_passwordlength: 16,
    device_vendor_msft_laps_policies_postauthenticationactions: '_3',
    device_vendor_msft_laps_policies_postauthenticationresetdelay: 8,
  });
  adm['C:\\Baselines\\LISEZMOI.txt'] = 'Exports JSON de stratégies (catalogue de paramètres) issus du locataire de recette.\r\nATTENTION : LAPS-Aurora.json a été généré à partir de la GPO du domaine (sauvegarde AD).\r\nLes nouveaux postes sont joints à Entra ID uniquement : relire backupdirectory avant import.\r\n';
  adm['C:\\Scripts\\Detect-Spouleur.ps1'] = DETECT_BUG;
  adm['C:\\Scripts\\Remediate-Spouleur.ps1'] = REMEDIATE;
  adm['C:\\Packages\\Guichet\\GuichetSetup-4.2.1.exe'] = '\u0000MZ (binaire Inno Setup 6.4, 48,2 Mo)';
  adm['C:\\Packages\\Guichet\\LISEZMOI.txt'] = 'Aurora Guichet 4.2.1 — client de billetterie (éditeur : Ondalis)\r\nInstallation silencieuse : GuichetSetup-4.2.1.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART\r\nDésinstallation : "C:\\Program Files\\Aurora\\Guichet\\unins000.exe" /VERYSILENT\r\nInstallé dans : C:\\Program Files\\Aurora\\Guichet\\Guichet.exe (version de fichier 4.2.1.0)\r\nCode retour 3010 : redémarrage requis (pilote d\'imprimante thermique).\r\nPrérequis : Windows 11 x64.\r\n';
  adm['C:\\Tools\\IntuneWinAppUtil.exe'] = '\u0000MZ (Microsoft Win32 Content Prep Tool 1.8.6)';
  adm['C:\\Rapports\\.keep'] = '';
  L.files['ADM-QL01'] = adm;
  L.files['DESKTOP-OOBE'] = {};
  L.files['AUR-LT-0207'] = { 'C:\\ProgramData\\Microsoft\\IntuneManagementExtension\\Logs\\IntuneManagementExtension.log': '' };
  L.files['AUR-BIL-04'] = {};
  L.files['AUR-BIL-06'] = {};
}
function buildHosts(L) {
  L.hosts['ADM-QL01'] = { name: 'ADM-QL01', kind: 'paw', ps: '7.5.4', edition: 'Core', user: 'adm-infra', home: 'C:\\Users\\adm-infra', device: 'AUR-LT-0142', modules: ['Microsoft.Graph.Authentication', 'Microsoft.Graph.DeviceManagement', 'Microsoft.Graph.DeviceManagement.Actions', 'Microsoft.Graph.DeviceManagement.Enrollment', 'Microsoft.Graph.Devices.CorporateManagement', 'Microsoft.Graph.Groups', 'Microsoft.Graph.Identity.DirectoryManagement', 'Microsoft.Graph.Identity.SignIns', 'Microsoft.Graph.Beta.DeviceManagement', 'Microsoft.Graph.Beta.DeviceManagement.Actions', 'Microsoft.Graph.Beta.DeviceManagement.Enrollment', 'Microsoft.Graph.Users', 'LAPS'] };
  L.hosts['DESKTOP-OOBE'] = { name: 'DESKTOP-OOBE', kind: 'oobe', ps: '5.1.26100.7462', edition: 'Desktop', user: 'defaultuser0', home: 'C:\\Windows\\system32', serial: '5CG5194KQ2', manufacturer: 'HP', model: 'EliteBook 840 G11', modules: [], scriptInstalled: false, policy: 'Restricted' };
  L.hosts['AUR-LT-0207'] = { name: 'AUR-LT-0207', kind: 'device', ps: '5.1.26100.7462', edition: 'Desktop', user: 'hugo.bernard (administrateur temporaire)', home: 'C:\\Windows\\system32', device: 'AUR-LT-0207', modules: ['LAPS', 'BitLocker', 'Defender', 'NetSecurity'] };
  L.hosts['AUR-BIL-04'] = { name: 'AUR-BIL-04', kind: 'device', ps: '5.1.26100.7462', edition: 'Desktop', user: 'Administrator (LAPS)', home: 'C:\\Windows\\system32', device: 'AUR-BIL-04', modules: ['LAPS', 'BitLocker', 'Defender', 'NetSecurity'] };
  L.hosts['AUR-BIL-06'] = { name: 'AUR-BIL-06', kind: 'device', ps: '5.1.26100.7462', edition: 'Desktop', user: 'Administrator (LAPS)', home: 'C:\\Windows\\system32', device: 'AUR-BIL-06', modules: ['LAPS', 'BitLocker', 'Defender', 'NetSecurity'] };
}
INT.DETECT_BUG = DETECT_BUG; INT.REMEDIATE = REMEDIATE;

// ===================================================================== requêtes de base
const Q = INT.Q = {
  dev: (L, k) => { const l = lc(k); return L.devices.find(d => lc(d.id) === l || lc(d.deviceName) === l || lc(d.azureADDeviceId) === l) || null; },
  grp: (L, k) => { const l = lc(k); return L.groups.find(g => lc(g.id) === l || lc(g.displayName) === l) || null; },
  user: (L, k) => { const l = lc(k); return L.users.find(u => lc(u.id) === l || lc(u.userPrincipalName) === l || lc(u.userPrincipalName.split('@')[0]) === l) || null; },
  cp: (L, k) => { const l = lc(k); return L.compliance.find(p => lc(p.id) === l || lc(p.displayName) === l) || null; },
  cfg: (L, k) => { const l = lc(k); return L.configs.find(p => lc(p.id) === l || lc(p.name) === l) || null; },
  ring: (L, k) => { const l = lc(k); return L.deviceConfigs.find(p => lc(p.id) === l || lc(p.displayName) === l) || null; },
  app: (L, k) => { const l = lc(k); return L.apps.find(p => lc(p.id) === l || lc(p.displayName) === l) || null; },
  script: (L, k) => { const l = lc(k); return L.scripts.find(p => lc(p.id) === l || lc(p.displayName) === l) || null; },
  ca: (L, k) => { const l = lc(k); return L.ca.find(p => lc(p.id) === l || lc(p.displayName) === l || lc(p.displayName).startsWith(l + ' ')) || null; },
  ap: (L, k) => { const l = lc(k); return L.autopilot.find(a => lc(a.id) === l || lc(a.serialNumber) === l) || null; },
  prof: (L, k) => { const l = lc(k); return L.apProfiles.find(p => lc(p.id) === l || lc(p.displayName) === l) || null; },
  filter: (L, k) => { const l = lc(k); return L.filters.find(f => lc(f.id) === l || lc(f.displayName) === l) || null; },
  fu: (L, k) => { const l = lc(k); return L.featureProfiles.find(f => lc(f.id) === l || lc(f.displayName) === l) || null; },
};

// ===================================================================== règles dynamiques Entra et filtres d'attribution
// Grammaire : expr := term ((-and|-or|and|or) term)* ; term := [-not] '(' expr ')' | prop op value | prop -any|-all '(' '_' op value ')'
const RULE_OPS = ['-eq', '-ne', '-startswith', '-notstartswith', '-contains', '-notcontains', '-match', '-notmatch', '-in', '-notin', '-endswith'];
function ruleTokens(s) {
  const t = []; let i = 0; s = String(s || '');
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '(' || c === ')' || c === '[' || c === ']' || c === ',') { t.push({ k: c }); i++; continue; }
    if (c === '"' || c === '\'') { let j = i + 1, v = ''; while (j < s.length && s[j] !== c) v += s[j++]; if (j >= s.length) throw new RuleError('Unterminated string literal'); t.push({ k: 'str', v }); i = j + 1; continue; }
    const m = /^-?[A-Za-z_][\w.]*/.exec(s.slice(i)) || /^\d+/.exec(s.slice(i));
    if (!m) throw new RuleError(`Unexpected character '${c}' at position ${i}`);
    t.push({ k: 'w', v: m[0] }); i += m[0].length;
  }
  return t;
}
function RuleError(msg) { this.message = msg; }
function parseRule(s) {
  const t = ruleTokens(s); let p = 0;
  const peek = () => t[p], take = () => t[p++];
  const isLogic = x => x && x.k === 'w' && /^-?(and|or)$/i.test(x.v);
  function expr() {
    let left = term();
    while (isLogic(peek())) { const op = take().v.replace(/^-/, '').toLowerCase(); const right = term(); left = { op, a: left, b: right }; }
    return left;
  }
  function value() {
    const x = take();
    if (!x) throw new RuleError('Missing value');
    if (x.k === 'str') return x.v;
    if (x.k === '[') { const arr = []; while (peek() && peek().k !== ']') { const y = take(); if (y.k === 'str') arr.push(y.v); } take(); return arr; }
    if (x.k === 'w' && /^(true|false|null)$/i.test(x.v)) return x.v.toLowerCase();
    if (x.k === 'w' && /^\d+$/.test(x.v)) return x.v;
    throw new RuleError(`Invalid value '${x.v || x.k}'`);
  }
  function term() {
    const x = peek();
    if (!x) throw new RuleError('Unexpected end of rule');
    if (x.k === 'w' && /^-not$/i.test(x.v)) { take(); return { op: 'not', a: term() }; }
    if (x.k === '(') { take(); const e = expr(); if (!peek() || peek().k !== ')') throw new RuleError('Missing closing parenthesis'); take(); return e; }
    if (x.k !== 'w' || !/^(device|user)\./i.test(x.v)) throw new RuleError(`Unknown property '${x.v || x.k}'`);
    const prop = take().v;
    const o = take();
    if (!o || o.k !== 'w') throw new RuleError('Missing operator');
    const op = o.v.toLowerCase();
    if (op === '-any' || op === '-all') {
      if (!peek() || peek().k !== '(') throw new RuleError(`Operator ${o.v} expects a lambda: (_ -eq "value")`);
      take(); const u = take(); if (!u || u.v !== '_') throw new RuleError('Lambda must start with _');
      const io = take(); if (!io || !RULE_OPS.includes(io.v.toLowerCase())) throw new RuleError('Invalid operator in lambda');
      const v = value(); if (!peek() || peek().k !== ')') throw new RuleError('Missing closing parenthesis'); take();
      return { prop, op: op.slice(1), inner: io.v.toLowerCase(), v };
    }
    if (!RULE_OPS.includes(op)) throw new RuleError(`Unsupported operator '${o.v}'`);
    return { prop, op, v: value() };
  }
  const e = expr();
  if (p < t.length) throw new RuleError(`Unexpected token '${t[p].v || t[p].k}'`);
  return e;
}
function cmpOp(op, a, v) {
  const A = lc(a);
  if (Array.isArray(v)) { const has = v.map(lc).includes(A); return op === '-notin' ? !has : has; }
  const V = lc(v);
  switch (op) {
    case '-eq': return A === V;
    case '-ne': return A !== V;
    case '-startswith': return A.startsWith(V);
    case '-notstartswith': return !A.startsWith(V);
    case '-endswith': return A.endsWith(V);
    case '-contains': return A.includes(V);
    case '-notcontains': return !A.includes(V);
    case '-match': try { return new RegExp(v, 'i').test(a); } catch (e) { return false; }
    case '-notmatch': try { return !new RegExp(v, 'i').test(a); } catch (e) { return true; }
    default: return false;
  }
}
function evalRule(ast, resolve) {
  if (ast.op === 'and') return evalRule(ast.a, resolve) && evalRule(ast.b, resolve);
  if (ast.op === 'or') return evalRule(ast.a, resolve) || evalRule(ast.b, resolve);
  if (ast.op === 'not') return !evalRule(ast.a, resolve);
  const val = resolve(ast.prop);
  if (ast.op === 'any' || ast.op === 'all') {
    const arr = Array.isArray(val) ? val : [];
    return ast.op === 'any' ? arr.some(x => cmpOp(ast.inner, x, ast.v)) : arr.length > 0 && arr.every(x => cmpOp(ast.inner, x, ast.v));
  }
  return cmpOp(ast.op, val == null ? '' : val, ast.v);
}
function ruleKind(ast) {
  if (!ast) return null;
  if (ast.prop) return lc(ast.prop).split('.')[0];
  const a = ruleKind(ast.a), b = ast.b ? ruleKind(ast.b) : a;
  return a === b ? a : 'mixed';
}
INT.rules = { parseRule, evalRule, ruleKind, RuleError };

// Objets d'appareil Entra : appareils gérés + empreintes Autopilot non encore inscrites
function entraDevices(L) {
  const out = [];
  const apBySerial = {};
  for (const a of L.autopilot) apBySerial[lc(a.serialNumber)] = a;
  for (const d of L.devices) {
    if (d.deleted) continue;
    const ap = apBySerial[lc(d.serialNumber)];
    const phys = [];
    if (ap) { phys.push('[ZTDId]:' + ap.id); if (ap.groupTag) phys.push('[OrderID]:' + ap.groupTag); phys.push('[PurchaseOrderId]:' + (ap.purchaseOrderIdentifier || '')); }
    if (d.joinType === 'hybridAzureADJoined') phys.push('[GID]:g:' + hex('gid' + d.deviceName, 16));
    out.push({ id: d.azureADDeviceId, objectId: gid('obj:' + d.azureADDeviceId), displayName: d.deviceName, deviceOSType: d.isIos ? 'IPhone' : 'Windows', deviceOSVersion: d.osVersion, deviceOwnership: d.managedDeviceOwnerType === 'company' ? 'Company' : 'Personal', managementType: 'MDM', devicePhysicalIds: phys, enrollmentProfileName: d.enrollmentProfileName, deviceModel: d.model, deviceManufacturer: d.manufacturer, accountEnabled: !d.disabled, trustType: d.joinType === 'azureADRegistered' ? 'Workplace' : d.joinType === 'hybridAzureADJoined' ? 'ServerAd' : 'AzureAd', isCompliant: d.complianceState === 'compliant' || d.complianceState === 'inGracePeriod', isManaged: true, managed: d });
  }
  for (const a of L.autopilot) {
    if (L.devices.some(d => lc(d.serialNumber) === lc(a.serialNumber) && !d.deleted)) continue;
    const phys = ['[ZTDId]:' + a.id, '[PurchaseOrderId]:' + (a.purchaseOrderIdentifier || '')];
    if (a.groupTag) phys.push('[OrderID]:' + a.groupTag);
    out.push({ id: a.azureActiveDirectoryDeviceId, objectId: gid('obj:' + a.azureActiveDirectoryDeviceId), displayName: a.serialNumber, deviceOSType: 'Windows', deviceOSVersion: '', deviceOwnership: 'Company', managementType: '', devicePhysicalIds: phys, enrollmentProfileName: '', deviceModel: a.model, deviceManufacturer: a.manufacturer, accountEnabled: true, trustType: 'AzureAd', isCompliant: null, isManaged: false, ap: a });
  }
  return out;
}
INT.entraDevices = entraDevices;

function deviceResolver(ed) {
  return prop => {
    const k = lc(prop).replace(/^device\./, '');
    const map = { displayname: ed.displayName, deviceostype: ed.deviceOSType, deviceosversion: ed.deviceOSVersion, deviceownership: ed.deviceOwnership, managementtype: ed.managementType, devicephysicalids: ed.devicePhysicalIds, enrollmentprofilename: ed.enrollmentProfileName, devicemodel: ed.deviceModel, devicemanufacturer: ed.deviceManufacturer, accountenabled: String(ed.accountEnabled), devicetrusttype: ed.trustType };
    return map[k];
  };
}
function userResolver(u) {
  return prop => { const k = lc(prop).replace(/^user\./, ''); const map = { department: u.department, userprincipalname: u.userPrincipalName, displayname: u.displayName, accountenabled: String(u.accountEnabled) }; return map[k]; };
}
function groupMembers(L, g) {
  if (!g) return { users: [], devices: [] };
  if ((g.groupTypes || []).includes('DynamicMembership')) {
    if (lc(g.membershipRuleProcessingState) !== 'on' || !g.membershipRule) return { users: [], devices: [] };
    let ast; try { ast = parseRule(g.membershipRule); } catch (e) { return { users: [], devices: [] }; }
    const kind = ruleKind(ast);
    if (kind === 'device') return { users: [], devices: entraDevices(L).filter(ed => evalRule(ast, deviceResolver(ed))).map(ed => ed.id) };
    if (kind === 'user') return { users: L.users.filter(u => evalRule(ast, userResolver(u))).map(u => u.id), devices: [] };
    return { users: [], devices: [] };
  }
  const ids = new Set(g.members || []);
  const devIds = entraDevices(L).filter(ed => ids.has(ed.id)).map(ed => ed.id);
  return { users: L.users.filter(u => ids.has(u.id)).map(u => u.id), devices: devIds };
}
INT.groupMembers = groupMembers;

function filterMatches(L, filterId, d) {
  const f = Q.filter(L, filterId); if (!f) return true;
  let ast; try { ast = parseRule(f.rule); } catch (e) { return false; }
  return evalRule(ast, prop => {
    const k = lc(prop).replace(/^device\./, '');
    const map = { devicename: d.deviceName, manufacturer: d.manufacturer, model: d.model, deviceownership: d.managedDeviceOwnerType === 'company' ? 'Corporate' : 'Personal', enrollmentprofilename: d.enrollmentProfileName, osversion: d.osVersion, devicetrusttype: d.joinType === 'azureADJoined' ? 'Azure AD joined' : d.joinType === 'hybridAzureADJoined' ? 'Hybrid Azure AD joined' : 'Azure AD registered' };
    return map[k];
  });
}
INT.filterMatches = filterMatches;

// Un appareil est-il ciblé par une liste d'affectations ? (inclusions par groupe d'appareils ou d'utilisateurs, exclusions, filtres)
function targeted(L, assigns, d, opt) {
  opt = opt || {};
  let inc = false, via = null;
  for (const a of assigns || []) {
    if (a.mode === 'exclude') continue;
    if (opt.intent && a.intent && a.intent !== opt.intent) continue;
    let hit = false;
    if (a.groupId === 'allDevices') hit = true;
    else if (a.groupId === 'allLicensedUsers') hit = !!d.userId;
    else { const g = Q.grp(L, a.groupId); if (g) { const m = groupMembers(L, g); hit = m.devices.includes(d.azureADDeviceId) || (d.userId && m.users.includes(d.userId)); } }
    if (hit && a.filterId && a.filterType && a.filterType !== 'none') { const fm = filterMatches(L, a.filterId, d); hit = a.filterType === 'include' ? fm : !fm; }
    if (hit) { inc = true; via = a; break; }
  }
  if (!inc) return null;
  for (const a of assigns || []) {
    if (a.mode !== 'exclude') continue;
    const g = Q.grp(L, a.groupId); if (!g) continue;
    const m = groupMembers(L, g);
    if (m.devices.includes(d.azureADDeviceId) || (d.userId && m.users.includes(d.userId))) return null;
  }
  return via;
}
INT.targeted = targeted;

// ===================================================================== conformité
const CP_RULES = [
  ['bitLockerEnabled', 'BitLocker', 'Exiger BitLocker', d => d.bl.status === 'FullyEncrypted'],
  ['secureBootEnabled', 'SecureBoot', 'Exiger le démarrage sécurisé', d => d.secureBoot],
  ['codeIntegrityEnabled', 'CodeIntegrity', 'Exiger l\'intégrité du code', d => d.codeIntegrity],
  ['storageRequireEncryption', 'StorageEncryption', 'Chiffrement du stockage', d => d.bl.status === 'FullyEncrypted'],
  ['tpmRequired', 'Tpm', 'Module de plateforme sécurisée (TPM)', d => d.tpm],
  ['defenderEnabled', 'DefenderEnabled', 'Microsoft Defender antimalware', d => d.defender.enabled],
  ['rtpEnabled', 'RealTimeProtection', 'Protection en temps réel', d => d.defender.rtp],
  ['antivirusRequired', 'Antivirus', 'Antivirus', d => d.defender.enabled],
  ['antiSpywareRequired', 'AntiSpyware', 'Antispyware', d => d.defender.enabled],
  ['signatureOutOfDate', 'SignatureOutOfDate', 'Renseignements de sécurité à jour', d => d.defender.sigAgeDays <= 3],
  ['activeFirewallRequired', 'ActiveFirewallRequired', 'Pare-feu actif', d => d.firewall.domain && d.firewall.private && d.firewall.public],
];
INT.CP_RULES = CP_RULES;
const RISK = ['clear', 'low', 'medium', 'high'];
function evalPolicyOnDevice(L, p, d) {
  const fails = [];
  if (/windows10CompliancePolicy/i.test(p['@odata.type'])) {
    if (d.isIos) return { state: 'notApplicable', fails };
    for (const [k, code, label, fn] of CP_RULES) if (p[k] && !fn(d)) fails.push({ setting: code, label });
    if (p.osMinimumVersion && verCmp(d.osVersion, p.osMinimumVersion) < 0) fails.push({ setting: 'OsMinimumVersion', label: `Version minimale du système d'exploitation (${p.osMinimumVersion})` });
    if (p.osMaximumVersion && verCmp(d.osVersion, p.osMaximumVersion) > 0) fails.push({ setting: 'OsMaximumVersion', label: 'Version maximale du système d\'exploitation' });
    if (p.deviceThreatProtectionEnabled && p.deviceThreatProtectionRequiredSecurityLevel && p.deviceThreatProtectionRequiredSecurityLevel !== 'unavailable') {
      const lvl = { secured: 0, low: 1, medium: 2, high: 3 }[p.deviceThreatProtectionRequiredSecurityLevel];
      if (lvl != null && RISK.indexOf(d.mdeRisk) > lvl) fails.push({ setting: 'DeviceThreatProtection', label: 'Score de risque Microsoft Defender for Endpoint' });
    }
  } else if (/iosCompliancePolicy/i.test(p['@odata.type'])) {
    if (!d.isIos) return { state: 'notApplicable', fails };
    if (p.osMinimumVersion && verCmp(d.osVersion, p.osMinimumVersion) < 0) fails.push({ setting: 'OsMinimumVersion', label: 'Version minimale d\'iOS' });
  } else return { state: 'notApplicable', fails };
  return { state: fails.length ? 'noncompliant' : 'compliant', fails };
}
function graceHours(p) {
  const r = (p.scheduledActionsForRule || [])[0];
  const b = r && (r.scheduledActionConfigurations || []).find(c => c.actionType === 'block');
  return b ? Number(b.gracePeriodHours) || 0 : 0;
}
function recomputeDevice(L, d) {
  const comp = {}, details = {};
  let any = false, worst = 'compliant';
  const rank = { compliant: 0, inGracePeriod: 1, noncompliant: 2 };
  for (const p of L.compliance) {
    if (!targeted(L, p.assignments, d)) continue;
    const r = evalPolicyOnDevice(L, p, d);
    if (r.state === 'notApplicable') continue;
    any = true;
    let st = r.state;
    if (st === 'noncompliant') {
      if (!d.ncSince[p.id]) d.ncSince[p.id] = L.now;
      if ((L.now - d.ncSince[p.id]) < graceHours(p) * H) st = 'inGracePeriod';
    } else delete d.ncSince[p.id];
    comp[p.id] = st; details[p.id] = r.fails;
    if (rank[st] > rank[worst]) worst = st;
  }
  if (!any && !d.isIos) worst = L.settings.secureByDefault ? 'noncompliant' : 'compliant';
  if (!any && !d.isIos) comp['__default'] = worst;
  const stale = (L.now - d.lastSyncDateTime) > L.settings.deviceComplianceCheckinThresholdDays * D;
  if (stale) { worst = 'noncompliant'; comp['__checkin'] = 'noncompliant'; }
  if (d.wiped) worst = 'noncompliant';
  d.compliance = comp; d.complianceDetails = details; d.complianceState = worst;
}
function recompute(L) { for (const d of L.devices) if (!d.deleted) recomputeDevice(L, d); }
INT.recompute = recompute; INT.evalPolicyOnDevice = evalPolicyOnDevice; INT.graceHours = graceHours;

// ===================================================================== application des stratégies (au moment de la synchronisation)
function cfgVal(c, id) { return c.settings[id]; }
function applyPolicies(L, d, initial) {
  if (d.isIos || d.wiped) return;
  const ap = d.applied;
  ap.configs = {};
  for (const c of L.configs) if (targeted(L, c.assignments, d)) ap.configs[c.id] = c.version;
  ap.rings = L.deviceConfigs.filter(r => targeted(L, r.assignments, d)).map(r => r.id);
  ap.at = L.now;
  // BitLocker : chiffrement silencieux et sauvegarde de la clé
  for (const id of Object.keys(ap.configs)) {
    const c = Q.cfg(L, id); if (!c) continue;
    if (cfgVal(c, 'device_vendor_msft_bitlocker_requiredeviceencryption') === '_1') {
      const silent = cfgVal(c, 'device_vendor_msft_bitlocker_allowwarningforotherdiskencryption') === '_0';
      if (d.bl.status !== 'FullyEncrypted' && silent && d.tpm) {
        const xts = cfgVal(c, 'device_vendor_msft_bitlocker_encryptionmethodbydrivetype_encryptionmethodwithxtsosdropdown_name') || '_6';
        d.bl = { status: 'FullyEncrypted', method: { _3: 'Aes128', _4: 'Aes256', _6: 'XtsAes128', _7: 'XtsAes256' }[xts] || 'XtsAes128', percent: 100, protectors: [{ id: '{' + gid('tpm2:' + d.deviceName + L.seq).toUpperCase() + '}', type: 'Tpm' }, { id: '{' + gid('rp2:' + d.deviceName + L.seq).toUpperCase() + '}', type: 'RecoveryPassword', pw: recoveryPassword(d.deviceName + L.seq++) }] };
        const rp = d.bl.protectors[1];
        L.bitlocker.push({ id: rp.id.replace(/[{}]/g, '').toLowerCase(), createdDateTime: L.now, deviceId: d.azureADDeviceId, volumeType: 'operatingSystemVolume', key: rp.pw });
        if (!initial) audit(L, 'BitLocker recovery key backed up', d.deviceName, 'KeyManagement', 'Intune');
      }
    }
  }
  // Applications requises
  for (const a of L.apps) {
    const req = targeted(L, a.assignments, d, { intent: 'required' });
    const unin = targeted(L, a.assignments, d, { intent: 'uninstall' });
    if (unin) { d.apps[a.id] = { state: 'notInstalled', at: L.now }; continue; }
    if (!req) continue;
    if (d.apps[a.id] && d.apps[a.id].state === 'installed') continue;
    d.apps[a.id] = installResult(L, a, d);
  }
}
function installResult(L, a, d) {
  if (a.requirement && a.requirement.minOsBuild && verCmp(d.osVersion, a.requirement.minOsBuild) < 0) return { state: 'notApplicable', err: '0x87D1041D', msg: 'Le poste ne remplit pas les conditions requises de l\'application.', at: L.now };
  if (!a.detect || a.detect.type === 'always') return { state: 'installed', at: L.now };
  if (a.uploadState !== 'commited') return { state: 'failed', err: '0x87D30067', msg: 'Le contenu de l\'application n\'a pas été chargé (upload non validé).', at: L.now };
  if (!/\/VERYSILENT|\/qn|\/S\b|\/quiet/i.test(a.installCommandLine || '') && a['@odata.type'] === '#microsoft.graph.win32LobApp') return { state: 'failed', err: '0x87D300C9', msg: 'Délai d\'installation dépassé : l\'installateur attend une interaction (60 min).', at: L.now };
  if (detectOk(a.detect, a.realProduct)) return { state: 'installed', at: L.now };
  return { state: 'failed', err: '0x87D1041C', msg: 'L\'application n\'a pas été détectée après une installation réussie.', at: L.now };
}
function detectOk(det, real) {
  if (!det || !real) return false;
  if (det.type === 'msi') return real.type === 'msi' && lc(det.productCode) === lc(real.productCode);
  if (det.type === 'file') {
    if (!real.path) return false;
    const full = (lc(det.path).replace(/\\+$/, '') + '\\' + lc(det.fileOrFolderName));
    if (full !== lc(real.path)) return false;
    if (det.detectionType === 'version') {
      const c = verCmp(real.version, det.detectionValue);
      if (det.operator === 'equal') return c === 0;
      if (det.operator === 'greaterThan') return c > 0;
      return c >= 0;
    }
    return true;
  }
  return false;
}
INT.applyPolicies = applyPolicies; INT.detectOk = detectOk; INT.installResult = installResult;

function syncDevice(L, d, from) {
  if (d.wiped) return false;
  if (!d.online) return false;
  for (const a of d.pendingActions) if (a.action === 'wipe' && a.state === 'pending') a.state = 'done';
  d.lastSyncDateTime = L.now;
  applyPolicies(L, d, false);
  recomputeDevice(L, d);
  ev(L, 'sync', { device: d.deviceName, from: from || 'device' });
  return true;
}
INT.syncDevice = syncDevice;

function lapsPolicyFor(L, d) {
  for (const id of Object.keys(d.applied.configs || {})) {
    const c = Q.cfg(L, id);
    if (c && c.settings.device_vendor_msft_laps_policies_backupdirectory != null) return c;
  }
  return null;
}
// Cycle de traitement Windows LAPS côté poste (Invoke-LapsPolicyProcessing ou cycle horaire)
function lapsProcess(L, d, force) {
  const c = lapsPolicyFor(L, d);
  if (!c) return { ok: false, code: 'notConfigured', msg: 'Windows LAPS is not configured on this device.' };
  const dir = c.settings.device_vendor_msft_laps_policies_backupdirectory;
  if (dir === '_0') return { ok: false, code: 'disabled', msg: 'Windows LAPS backup directory is disabled.' };
  if (dir === '_2' && d.joinType === 'azureADJoined') return { ok: false, code: 'notDomainJoined', msg: 'The device is not joined to an Active Directory domain. Unable to back up the password to Windows Server Active Directory (0x8007054B).' };
  const age = Number(c.settings.device_vendor_msft_laps_policies_passwordagedays_aad) || 30;
  const esc = L.laps[d.azureADDeviceId];
  const expired = !esc || (L.now - esc.backupDateTime) > age * D;
  const used = d.laps.logonAfter && (!esc || d.laps.logonAfter > esc.backupDateTime) && (L.now - d.laps.logonAfter) > (Number(c.settings.device_vendor_msft_laps_policies_postauthenticationresetdelay) || 24) * H;
  if (force || expired || used) {
    const pw = lapsPassword(d.deviceName + ':' + L.seq++);
    if (esc) esc.history.unshift({ password: esc.password, backupDateTime: esc.backupDateTime });
    L.laps[d.azureADDeviceId] = { deviceName: d.deviceName, accountName: 'Administrator', accountSid: 'S-1-5-21-' + digits(d.deviceName, 10) + '-500', password: pw, backupDateTime: L.now, history: esc ? esc.history.slice(0, 5) : [] };
    d.laps.localPassword = pw; d.laps.lastSet = L.now; d.laps.processed = L.now; d.laps.logonAfter = 0;
    ev(L, 'laps-rotate', { device: d.deviceName });
    return { ok: true, rotated: true };
  }
  d.laps.processed = L.now;
  return { ok: true, rotated: false };
}
INT.lapsProcess = lapsProcess; INT.lapsPolicyFor = lapsPolicyFor;

// ===================================================================== scripts de correction : exécution sur un appareil
// L'exécution réelle du PowerShell est déléguée à l'interpréteur (INT.psRun, fourni par engine.js).
// base64 et UTF-8 en JavaScript pur (aucune dépendance à btoa/atob/Buffer/TextEncoder : le cours tourne aussi sous Node vm)
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function utf8Bytes(str) {
  const out = []; str = String(str);
  for (let i = 0; i < str.length; i++) {
    let c = str.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) { const d = str.charCodeAt(i + 1); if (d >= 0xdc00 && d <= 0xdfff) { c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00); i++; } }
    if (c < 0x80) out.push(c); else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63)); else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)); else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}
function utf8Text(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length;) {
    const b = bytes[i]; let c;
    if (b < 0x80) { c = b; i++; } else if (b >= 0xf0) { c = ((b & 7) << 18) | ((bytes[i + 1] & 63) << 12) | ((bytes[i + 2] & 63) << 6) | (bytes[i + 3] & 63); i += 4; } else if (b >= 0xe0) { c = ((b & 15) << 12) | ((bytes[i + 1] & 63) << 6) | (bytes[i + 2] & 63); i += 3; } else { c = ((b & 31) << 6) | (bytes[i + 1] & 63); i += 2; }
    s += String.fromCodePoint(c);
  }
  return s;
}
function b64encode(txt) {
  const b = utf8Bytes(txt); let o = '';
  for (let i = 0; i < b.length; i += 3) { const n = (b[i] << 16) | ((b[i + 1] || 0) << 8) | (b[i + 2] || 0); o += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (i + 1 < b.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < b.length ? B64[n & 63] : '='); }
  return o;
}
function b64decode(s) {
  s = String(s == null ? '' : s).replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(s) || s.length % 4) return null;
  const out = [];
  for (let i = 0; i < s.length; i += 4) {
    const n = (B64.indexOf(s[i]) << 18) | (B64.indexOf(s[i + 1]) << 12) | ((s[i + 2] === '=' ? 0 : B64.indexOf(s[i + 2])) << 6) | (s[i + 3] === '=' ? 0 : B64.indexOf(s[i + 3]));
    out.push((n >> 16) & 255); if (s[i + 2] !== '=') out.push((n >> 8) & 255); if (s[i + 3] !== '=') out.push(n & 255);
  }
  try { return utf8Text(out); } catch (e) { return null; }
}
INT.utf8Bytes = utf8Bytes;
INT.b64decode = b64decode; INT.b64encode = b64encode;

function runHealthScript(L, s, d, trigger) {
  const det = b64decode(s.detectionScriptContent) || '';
  const rem = b64decode(s.remediationScriptContent) || '';
  const run = (code) => INT.psRun ? INT.psRun(L, d, code, { system: lc(s.runAsAccount) !== 'user', x64: !!s.runAs64Bit }) : { exit: 0, out: '' };
  const r1 = run(det);
  const st = { deviceId: d.id, deviceName: d.deviceName, lastStateUpdateDateTime: L.now, trigger: trigger || 'schedule', preRemediationDetectionScriptOutput: String(r1.out || '').slice(0, 2048), detectionState: r1.exit === 0 ? 'success' : 'fail', remediationState: 'skipped', postRemediationDetectionScriptOutput: '', remediationScriptErrorOutput: '' };
  if (r1.exit !== 0 && rem && s.runRemediation !== false) {
    const r2 = run(rem);
    const r3 = run(det);
    st.remediationState = r2.exit === 0 && r3.exit === 0 ? 'success' : 'remediationFailed';
    st.postRemediationDetectionScriptOutput = String(r3.out || '').slice(0, 2048);
    if (r2.err) st.remediationScriptErrorOutput = String(r2.err).slice(0, 2048);
  }
  s.runStates = s.runStates || {};
  s.runStates[d.id] = st;
  ev(L, 'remediation-run', { script: s.id, device: d.deviceName, detection: st.detectionState, remediation: st.remediationState });
  return st;
}
INT.runHealthScript = runHealthScript;

// ===================================================================== backend Microsoft Graph
function GraphError(status, code, message) { this.status = status; this.code = code; this.message = message; }
INT.GraphError = GraphError;
const REQ = [
  // [regex chemin, méthode (* = toutes), scopes acceptés en lecture, scopes acceptés en écriture]
  [/^deviceManagement\/managedDevices\/[^/]+\/(syncDevice|rebootNow|retire|wipe|cleanWindowsDevice|rotateLocalAdminPassword|rotateBitLockerKeys|initiateOnDemandProactiveRemediation|windowsDefenderScan|windowsDefenderUpdateSignatures|collectDiagnostics|locateDevice)$/i, 'POST', null, ['DeviceManagementManagedDevices.PrivilegedOperations.All']],
  [/^deviceManagement\/managedDevices/i, '*', ['DeviceManagementManagedDevices.Read.All', 'DeviceManagementManagedDevices.ReadWrite.All'], ['DeviceManagementManagedDevices.ReadWrite.All']],
  [/^deviceManagement\/(windowsAutopilotDeviceIdentities|importedWindowsAutopilotDeviceIdentities|windowsAutopilotDeploymentProfiles|windowsAutopilotSettings|deviceEnrollmentConfigurations)/i, '*', ['DeviceManagementServiceConfig.Read.All', 'DeviceManagementServiceConfig.ReadWrite.All'], ['DeviceManagementServiceConfig.ReadWrite.All']],
  [/^deviceManagement\/(deviceCompliancePolicies|deviceConfigurations|configurationPolicies|deviceHealthScripts|windowsFeatureUpdateProfiles|assignmentFilters|configurationSettings|deviceCompliancePolicyDeviceStateSummary)/i, '*', ['DeviceManagementConfiguration.Read.All', 'DeviceManagementConfiguration.ReadWrite.All'], ['DeviceManagementConfiguration.ReadWrite.All']],
  [/^deviceManagement\/auditEvents/i, '*', ['DeviceManagementApps.Read.All', 'DeviceManagementConfiguration.Read.All', 'DeviceManagementManagedDevices.Read.All', 'DeviceManagementRBAC.Read.All'], []],
  [/^deviceManagement$/i, '*', ['DeviceManagementConfiguration.Read.All', 'DeviceManagementConfiguration.ReadWrite.All', 'DeviceManagementServiceConfig.Read.All'], ['DeviceManagementConfiguration.ReadWrite.All', 'DeviceManagementServiceConfig.ReadWrite.All']],
  [/^deviceAppManagement\//i, '*', ['DeviceManagementApps.Read.All', 'DeviceManagementApps.ReadWrite.All'], ['DeviceManagementApps.ReadWrite.All']],
  [/^groups/i, '*', ['Group.Read.All', 'Group.ReadWrite.All', 'GroupMember.Read.All', 'Directory.Read.All'], ['Group.ReadWrite.All']],
  [/^devices/i, '*', ['Device.Read.All', 'Directory.Read.All'], ['Directory.AccessAsUser.All']],
  [/^informationProtection\/bitlocker\/recoveryKeys\/[^/?]+.*select=key/i, 'GET', ['BitlockerKey.Read.All'], []],
  [/^informationProtection\/bitlocker/i, 'GET', ['BitlockerKey.ReadBasic.All', 'BitlockerKey.Read.All'], []],
  [/^directory\/deviceLocalCredentials\/[^/?]+.*select=credentials/i, 'GET', ['DeviceLocalCredential.Read.All'], []],
  [/^directory\/deviceLocalCredentials/i, 'GET', ['DeviceLocalCredential.ReadBasic.All', 'DeviceLocalCredential.Read.All'], []],
  [/^identity\/conditionalAccess/i, '*', ['Policy.Read.All', 'Policy.ReadWrite.ConditionalAccess'], ['Policy.ReadWrite.ConditionalAccess']],
  [/^users/i, '*', ['User.Read.All', 'Directory.Read.All'], ['User.ReadWrite.All']],
  [/^me$/i, '*', ['User.Read'], []],
];
function checkScopes(L, method, path) {
  const g = L.graph;
  if (!g.connected) throw new GraphError(401, 'Authentication needed', 'Authentication needed. Please call Connect-MgGraph.');
  for (const [re, m, rd, wr] of REQ) {
    if (!re.test(path)) continue;
    if (m !== '*' && m !== method) continue;
    const need = method === 'GET' ? rd : wr;
    if (!need || !need.length) continue;
    if (need.some(s => g.scopes.some(x => lc(x) === lc(s)) || (method === 'GET' && g.scopes.some(x => lc(x) === lc(s.replace('.Read.', '.ReadWrite.')))))) return;
    if (/^deviceManagement|^deviceAppManagement/i.test(path))
      throw new GraphError(403, 'Forbidden', `{"_version":3,"Message":"Application is not authorized to perform this operation. Application must have one of the following scopes: ${need.join(', ')} - Operation ID (for customer support): ${gid('op' + L.seq)} - Activity ID: ${gid('act' + L.seq++)} - Url: https://fef.msub03.manage.microsoft.com/${path.split('/')[1] || 'DeviceFE'}","CustomApiErrorPhrase":"","RetryAfter":null,"ErrorSourceService":"","HttpHeaders":"{}"}`);
    throw new GraphError(403, 'Authorization_RequestDenied', 'Insufficient privileges to complete the operation.');
  }
}
// Analyse d'URL : version, chemin, paramètres OData
function parseUrl(url) {
  let u = String(url || '').trim().replace(/^https:\/\/graph\.microsoft\.com\/?/i, '');
  let version = 'v1.0';
  const m = /^(v1\.0|beta)\//i.exec(u);
  if (m) { version = m[1].toLowerCase(); u = u.slice(m[0].length); }
  const qi = u.indexOf('?');
  const path = (qi >= 0 ? u.slice(0, qi) : u).replace(/\/+$/, '');
  const query = {};
  if (qi >= 0) for (const part of u.slice(qi + 1).split('&')) { const e = part.indexOf('='); let k = e >= 0 ? part.slice(0, e) : part, v = e >= 0 ? part.slice(e + 1).replace(/\+/g, ' ') : ''; try { k = decodeURIComponent(k); v = decodeURIComponent(v); } catch (er) { /* garder brut */ } query[lc(k).replace(/^\$/, '')] = v; }
  return { version, path, query };
}
INT.parseUrl = parseUrl;

// ---------------------------------------------------------------- OData $filter
function odataTokens(s) {
  const t = []; let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '(' || c === ')' || c === ',') { t.push({ k: c }); i++; continue; }
    if (c === '\'') { let j = i + 1, v = ''; while (j < s.length) { if (s[j] === '\'' && s[j + 1] === '\'') { v += '\''; j += 2; continue; } if (s[j] === '\'') break; v += s[j++]; } t.push({ k: 'str', v }); i = j + 1; continue; }
    const dt = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z/.exec(s.slice(i)); if (dt) { t.push({ k: 'date', v: Date.parse(dt[0]) }); i += dt[0].length; continue; }
    const num = /^-?\d+(\.\d+)?/.exec(s.slice(i)); if (num) { t.push({ k: 'num', v: Number(num[0]) }); i += num[0].length; continue; }
    const w = /^[A-Za-z_][\w/.]*/.exec(s.slice(i)); if (w) { t.push({ k: 'w', v: w[0] }); i += w[0].length; continue; }
    throw new GraphError(400, 'BadRequest', `Invalid filter clause: syntax error at position ${i} in '${s}'.`);
  }
  return t;
}
function parseOData(s) {
  const t = odataTokens(s); let p = 0;
  const peek = () => t[p], take = () => t[p++];
  const bad = (m) => { throw new GraphError(400, 'BadRequest', `Invalid filter clause: ${m}`); };
  function or() { let a = and(); while (peek() && peek().k === 'w' && lc(peek().v) === 'or') { take(); a = { op: 'or', a, b: and() }; } return a; }
  function and() { let a = un(); while (peek() && peek().k === 'w' && lc(peek().v) === 'and') { take(); a = { op: 'and', a, b: un() }; } return a; }
  function un() { if (peek() && peek().k === 'w' && lc(peek().v) === 'not') { take(); return { op: 'not', a: un() }; } return cmp(); }
  function atom() {
    const x = take(); if (!x) bad('unexpected end of expression.');
    if (x.k === '(') { const e = or(); if (!peek() || peek().k !== ')') bad('missing closing parenthesis.'); take(); return e; }
    if (x.k === 'str') return { lit: x.v };
    if (x.k === 'num') return { lit: x.v };
    if (x.k === 'date') return { lit: x.v, date: true };
    if (x.k === 'w') {
      if (/^(true|false|null)$/i.test(x.v)) return { lit: lc(x.v) === 'null' ? null : lc(x.v) === 'true' };
      if (peek() && peek().k === '(') {
        take(); const args = [];
        while (peek() && peek().k !== ')') { args.push(or()); if (peek() && peek().k === ',') take(); }
        if (!peek()) bad('missing closing parenthesis.'); take();
        return { fn: lc(x.v), args };
      }
      return { prop: x.v };
    }
    bad(`unexpected token '${x.k}'.`);
    return null;
  }
  function cmp() {
    const a = atom();
    const o = peek();
    if (o && o.k === 'w' && /^(eq|ne|gt|ge|lt|le)$/i.test(o.v)) { take(); return { op: lc(o.v), a, b: atom() }; }
    return a;
  }
  const e = or(); if (p < t.length) bad(`unexpected token '${t[p].v || t[p].k}'.`);
  return e;
}
function odataEval(e, o) {
  if (e.op === 'or') return odataEval(e.a, o) || odataEval(e.b, o);
  if (e.op === 'and') return odataEval(e.a, o) && odataEval(e.b, o);
  if (e.op === 'not') return !odataEval(e.a, o);
  if (e.lit !== undefined) return e.lit;
  if (e.prop) return e.prop.split('/').reduce((x, k) => (x == null ? x : getCI(x, k)), o);
  if (e.fn) {
    const a = e.args.map(x => odataEval(x, o));
    if (e.fn === 'startswith') return lc(a[0]).startsWith(lc(a[1]));
    if (e.fn === 'endswith') return lc(a[0]).endsWith(lc(a[1]));
    if (e.fn === 'contains') return lc(a[0]).includes(lc(a[1]));
    if (e.fn === 'isof') return lc(o['@odata.type']) === '#' + lc(e.args[0].lit);
    throw new GraphError(400, 'BadRequest', `Invalid filter clause: unknown function '${e.fn}'.`);
  }
  if (e.op) {
    let x = odataEval(e.a, o), y = odataEval(e.b, o);
    if (e.b.date && typeof x === 'string') x = Date.parse(x);
    if (e.a.date && typeof y === 'string') y = Date.parse(y);
    if (typeof x === 'string' && typeof y === 'string') { x = lc(x); y = lc(y); }
    switch (e.op) { case 'eq': return x === y; case 'ne': return x !== y; case 'gt': return x > y; case 'ge': return x >= y; case 'lt': return x < y; case 'le': return x <= y; }
  }
  return false;
}
function applyQuery(list, q) {
  let out = list;
  if (q.filter) { const ast = parseOData(q.filter); out = out.filter(o => !!odataEval(ast, o)); }
  if (q.orderby) { const [k, dir] = q.orderby.split(/\s+/); out = out.slice().sort((a, b) => { const x = getCI(a, k), y = getCI(b, k); return (x > y ? 1 : x < y ? -1 : 0) * (lc(dir) === 'desc' ? -1 : 1); }); }
  if (q.top) out = out.slice(0, Number(q.top) || out.length);
  if (q.select) { const ks = q.select.split(',').map(s => s.trim()); out = out.map(o => { const r = {}; for (const k of ['id', ...ks]) { const v = getCI(o, k); if (v !== undefined) r[Object.keys(o).find(x => lc(x) === lc(k)) || k] = v; } if (o['@odata.type']) r['@odata.type'] = o['@odata.type']; return r; }); }
  return out;
}
INT.odata = { parseOData, odataEval, applyQuery };

// ---------------------------------------------------------------- vues JSON des ressources
const iso = fmtIso;
function devJson(L, d) {
  return {
    id: d.id, userId: d.userId || '', deviceName: d.deviceName, managedDeviceOwnerType: d.managedDeviceOwnerType, enrolledDateTime: iso(d.enrolledDateTime), lastSyncDateTime: iso(d.lastSyncDateTime),
    operatingSystem: d.operatingSystem, complianceState: d.complianceState, jailBroken: d.isIos ? 'False' : 'Unknown', managementAgent: d.managementAgent, osVersion: d.osVersion,
    easActivated: false, azureADRegistered: true, deviceEnrollmentType: d.deviceEnrollmentType, emailAddress: d.userPrincipalName, azureADDeviceId: d.azureADDeviceId,
    deviceRegistrationState: 'registered', isSupervised: !!d.isIos, isEncrypted: d.bl.status === 'FullyEncrypted', userPrincipalName: d.userPrincipalName, model: d.model, manufacturer: d.manufacturer,
    serialNumber: d.serialNumber, userDisplayName: d.userDisplayName, totalStorageSpaceInBytes: d.totalStorageSpaceInBytes, freeStorageSpaceInBytes: d.freeStorageSpaceInBytes,
    managedDeviceName: (d.userPrincipalName ? d.userPrincipalName.split('@')[0] : 'kiosque') + '_Windows_' + fmtDay(d.enrolledDateTime), partnerReportedThreatState: 'unknown',
    joinType: d.joinType, enrollmentProfileName: d.enrollmentProfileName, wiFiMacAddress: d.wiFiMacAddress, physicalMemoryInBytes: d.physicalMemoryInBytes, chassisType: d.chassis,
    deviceActionResults: d.deviceActionResults.map(a => ({ actionName: a.action, actionState: a.state, startDateTime: iso(a.t), lastUpdatedDateTime: iso(a.t) })),
  };
}
function cpJson(L, p) {
  const o = clone(p); delete o.assignments; o.createdDateTime = iso(p.createdDateTime); o.lastModifiedDateTime = iso(p.lastModifiedDateTime); return o;
}
function ringJson(L, r) {
  const o = clone(r); delete o.assignments; o.createdDateTime = iso(r.createdDateTime); o.lastModifiedDateTime = iso(r.lastModifiedDateTime);
  o.qualityUpdatesPauseExpiryDateTime = r.qualityUpdatesPauseExpiryDateTime ? iso(r.qualityUpdatesPauseExpiryDateTime) : '0001-01-01T00:00:00Z';
  o.featureUpdatesPauseExpiryDateTime = r.featureUpdatesPauseExpiryDateTime ? iso(r.featureUpdatesPauseExpiryDateTime) : '0001-01-01T00:00:00Z';
  return o;
}
function cfgJson(L, c, withSettings) {
  const o = { id: c.id, name: c.name, description: c.description, platforms: c.platforms, technologies: c.technologies, createdDateTime: iso(c.createdDateTime), lastModifiedDateTime: iso(c.lastModifiedDateTime), settingCount: Object.keys(c.settings).length, roleScopeTagIds: c.roleScopeTagIds, isAssigned: c.assignments.length > 0, templateReference: c.templateReference };
  if (withSettings) o.settings = Object.keys(c.settings).map(k => settingJson(k, c.settings[k]));
  return o;
}
function apJson(L, a) {
  return { id: a.id, deploymentProfileAssignmentStatus: a.deploymentProfileAssignmentStatus, deploymentProfileAssignmentDetailedStatus: 'none', deploymentProfileAssignedDateTime: iso(a.deploymentProfileAssignedDateTime), groupTag: a.groupTag, purchaseOrderIdentifier: a.purchaseOrderIdentifier, serialNumber: a.serialNumber, productKey: a.productKey, manufacturer: a.manufacturer, model: a.model, enrollmentState: a.enrollmentState, lastContactedDateTime: iso(a.lastContactedDateTime), addressableUserName: a.addressableUserName, userPrincipalName: a.userPrincipalName, azureActiveDirectoryDeviceId: a.azureActiveDirectoryDeviceId, managedDeviceId: a.managedDeviceId, displayName: a.displayName || '' };
}
function profJson(L, p) { const o = clone(p); delete o.assignments; delete o.mode; o.createdDateTime = iso(p.createdDateTime); o.lastModifiedDateTime = iso(p.lastModifiedDateTime); return o; }
function appJson(L, a) {
  const o = { '@odata.type': a['@odata.type'], id: a.id, displayName: a.displayName, description: a.description, publisher: a.publisher, createdDateTime: iso(a.createdDateTime), lastModifiedDateTime: iso(a.lastModifiedDateTime), isFeatured: a.isFeatured, publishingState: 'published', isAssigned: a.assignments.length > 0 };
  if (a['@odata.type'] === '#microsoft.graph.win32LobApp') Object.assign(o, { fileName: a.fileName, setupFilePath: a.setupFilePath, installCommandLine: a.installCommandLine, uninstallCommandLine: a.uninstallCommandLine, displayVersion: a.version, installExperience: a.installExperience, returnCodes: a.returnCodes, applicableArchitectures: (a.requirement && a.requirement.arch) || 'x64', minimumSupportedWindowsRelease: (a.requirement && a.requirement.minOs) || '1607', rules: detectRulesJson(a.detect) });
  if (a['@odata.type'] === '#microsoft.graph.winGetApp') Object.assign(o, { packageIdentifier: a.packageIdentifier, installExperience: { runAsAccount: (a.installExperience || {}).runAsAccount || 'user' } });
  return o;
}
function detectRulesJson(det) {
  if (!det) return [];
  if (det.type === 'msi') return [{ '@odata.type': '#microsoft.graph.win32LobAppProductCodeRule', ruleType: 'detection', productCode: det.productCode, productVersionOperator: 'notConfigured', productVersion: null }];
  if (det.type === 'file') return [{ '@odata.type': '#microsoft.graph.win32LobAppFileSystemRule', ruleType: 'detection', path: det.path, fileOrFolderName: det.fileOrFolderName, check32BitOn64System: false, operationType: det.detectionType === 'version' ? 'version' : 'exists', operator: det.operator || 'notConfigured', comparisonValue: det.detectionValue || null }];
  return [];
}
function scriptJson(L, s, full) {
  const o = { id: s.id, publisher: s.publisher, version: s.version || '1', displayName: s.displayName, description: s.description || '', runAsAccount: s.runAsAccount, runAs64Bit: s.runAs64Bit, enforceSignatureCheck: s.enforceSignatureCheck, createdDateTime: iso(s.createdDateTime), lastModifiedDateTime: iso(s.lastModifiedDateTime), isGlobalScript: false, deviceHealthScriptType: 'deviceHealthScript', roleScopeTagIds: ['0'] };
  if (full) { o.detectionScriptContent = s.detectionScriptContent; o.remediationScriptContent = s.remediationScriptContent; }
  return o;
}
function groupJson(L, g) { return { id: g.id, displayName: g.displayName, description: g.description, mailEnabled: g.mailEnabled, mailNickname: g.mailNickname, securityEnabled: g.securityEnabled, groupTypes: g.groupTypes.slice(), membershipRule: g.membershipRule, membershipRuleProcessingState: g.membershipRuleProcessingState, createdDateTime: iso(g.createdDateTime), isAssignableToRole: null }; }
function entraDevJson(ed) { return { id: ed.objectId, deviceId: ed.id, displayName: ed.displayName, operatingSystem: ed.deviceOSType, operatingSystemVersion: ed.deviceOSVersion, trustType: ed.trustType, isCompliant: ed.isCompliant, isManaged: ed.isManaged, accountEnabled: ed.accountEnabled, physicalIds: ed.devicePhysicalIds.slice(), enrollmentProfileName: ed.enrollmentProfileName, deviceOwnership: ed.deviceOwnership }; }
function caJson(L, p) { return clone(p); }
function asgJson(a, kind) {
  const target = a.groupId === 'allDevices' ? { '@odata.type': '#microsoft.graph.allDevicesAssignmentTarget' } : a.groupId === 'allLicensedUsers' ? { '@odata.type': '#microsoft.graph.allLicensedUsersAssignmentTarget' } : { '@odata.type': a.mode === 'exclude' ? '#microsoft.graph.exclusionGroupAssignmentTarget' : '#microsoft.graph.groupAssignmentTarget', groupId: a.groupId };
  if (a.filterId) { target.deviceAndAppManagementAssignmentFilterId = a.filterId; target.deviceAndAppManagementAssignmentFilterType = a.filterType || 'include'; }
  const o = { id: a.id, target };
  if (kind === 'app') { o.intent = a.intent; o.settings = null; }
  if (a.runSchedule) o.runSchedule = a.runSchedule;
  if (a.runRemediationScript != null) o.runRemediationScript = a.runRemediationScript;
  return o;
}
INT.json = { devJson, cpJson, ringJson, cfgJson, apJson, profJson, appJson, scriptJson, groupJson, entraDevJson, caJson, asgJson };

// ---------------------------------------------------------------- lecture d'une cible d'affectation
function readTarget(t, ownerId, prefix) {
  if (!t || typeof t !== 'object') throw new GraphError(400, 'BadRequest', 'The assignment target is missing or invalid.');
  const type = lc(getCI(t, '@odata.type'));
  let groupId = getCI(t, 'groupId'), mode = 'include';
  if (type.endsWith('alldevicesassignmenttarget')) groupId = 'allDevices';
  else if (type.endsWith('alllicensedusersassignmenttarget')) groupId = 'allLicensedUsers';
  else if (type.endsWith('exclusiongroupassignmenttarget')) mode = 'exclude';
  else if (!type.endsWith('groupassignmenttarget')) throw new GraphError(400, 'BadRequest', `Invalid @odata.type '${getCI(t, '@odata.type') || ''}' for target. Expected #microsoft.graph.groupAssignmentTarget.`);
  if (!groupId) throw new GraphError(400, 'BadRequest', 'The groupId of the assignment target is required.');
  const fid = getCI(t, 'deviceAndAppManagementAssignmentFilterId');
  const ft = getCI(t, 'deviceAndAppManagementAssignmentFilterType');
  return { id: gid((prefix || 'asg:') + ownerId + groupId + mode), groupId: String(groupId), mode, filterId: fid || null, filterType: fid ? (ft || 'include') : 'none' };
}
function checkGroup(L, a) {
  if (a.groupId === 'allDevices' || a.groupId === 'allLicensedUsers') return;
  if (!Q.grp(L, a.groupId) || !L.groups.some(g => lc(g.id) === lc(a.groupId))) throw new GraphError(400, 'BadRequest', `Group '${a.groupId}' was not found in the directory. Use the object ID (GUID) of an Entra ID group.`);
}
INT.readTarget = readTarget;

// ---------------------------------------------------------------- validations métier
function boolProp(b, k) { const v = getCI(b, k); return v === true || lc(v) === 'true'; }
function validateCompliance(body) {
  const t = lc(getCI(body, '@odata.type'));
  if (!t) throw new GraphError(400, 'BadRequest', 'Cannot create an abstract type \'microsoft.graph.deviceCompliancePolicy\'. Specify @odata.type (for example #microsoft.graph.windows10CompliancePolicy).');
  if (!/windows10compliancepolicy|ioscompliancepolicy|androiddeviceownercompliancepolicy|macoscompliancepolicy/.test(t)) throw new GraphError(400, 'BadRequest', `Invalid @odata.type '${getCI(body, '@odata.type')}'.`);
  if (!getCI(body, 'displayName')) throw new GraphError(400, 'BadRequest', 'Property \'displayName\' is required.');
  const sa = getCI(body, 'scheduledActionsForRule');
  if (!Array.isArray(sa) || !sa.length) throw new GraphError(400, 'BadRequest', '{"_version":3,"Message":"ScheduledActionsForRule must contain one rule with a \'block\' scheduled action configuration. - Operation ID (for customer support): 00000000-0000-0000-0000-000000000000"}');
  const cfgs = getCI(sa[0], 'scheduledActionConfigurations');
  if (!Array.isArray(cfgs) || !cfgs.some(c => lc(getCI(c, 'actionType')) === 'block')) throw new GraphError(400, 'BadRequest', 'ScheduledActionConfigurations must contain an actionType \'block\'.');
  const os = getCI(body, 'osMinimumVersion');
  if (os && !/^\d+\.\d+(\.\d+){0,2}$/.test(String(os))) throw new GraphError(400, 'BadRequest', `Invalid value '${os}' for osMinimumVersion. Expected format major.minor.build.revision (for example 10.0.26100).`);
}
function normCompliance(body, base) {
  const o = base || {};
  const keep = ['@odata.type', 'displayName', 'description', 'osMinimumVersion', 'osMaximumVersion', 'passwordRequired', 'bitLockerEnabled', 'secureBootEnabled', 'codeIntegrityEnabled', 'storageRequireEncryption', 'tpmRequired', 'defenderEnabled', 'rtpEnabled', 'antivirusRequired', 'antiSpywareRequired', 'signatureOutOfDate', 'activeFirewallRequired', 'deviceThreatProtectionEnabled', 'deviceThreatProtectionRequiredSecurityLevel', 'passcodeRequired', 'passcodeMinimumLength', 'securityBlockJailbrokenDevices'];
  for (const k of keep) { const v = getCI(body, k); if (v !== undefined) o[k] = (v === 'True' || v === 'False') ? v === 'True' : v; }
  const sa = getCI(body, 'scheduledActionsForRule');
  if (sa) o.scheduledActionsForRule = sa.map(r => ({ ruleName: getCI(r, 'ruleName') || 'PasswordRequired', scheduledActionConfigurations: (getCI(r, 'scheduledActionConfigurations') || []).map(c => ({ actionType: getCI(c, 'actionType'), gracePeriodHours: Number(getCI(c, 'gracePeriodHours')) || 0, notificationTemplateId: getCI(c, 'notificationTemplateId') || '', notificationMessageCCList: getCI(c, 'notificationMessageCCList') || [] })) }));
  return o;
}
INT.normCompliance = normCompliance; INT.validateCompliance = validateCompliance;
const RING_NUM = { qualityUpdatesDeferralPeriodInDays: [0, 30], featureUpdatesDeferralPeriodInDays: [0, 365], deadlineForQualityUpdatesInDays: [0, 30], deadlineForFeatureUpdatesInDays: [0, 30], deadlineGracePeriodInDays: [0, 7] };
function normRing(L, body, base) {
  const o = base || {};
  for (const k of ['displayName', 'description', 'automaticUpdateMode', 'microsoftUpdateServiceAllowed', 'driversExcluded', 'allowWindows11Upgrade', 'businessReadyUpdatesOnly', 'qualityUpdatesPaused', 'featureUpdatesPaused', 'userPauseAccess', 'skipChecksBeforeRestart', 'postponeRebootUntilAfterDeadline']) { const v = getCI(body, k); if (v !== undefined) o[k] = v; }
  for (const k of Object.keys(RING_NUM)) {
    const v = getCI(body, k); if (v === undefined) continue;
    if (v === null) { o[k] = null; continue; }
    const n = Number(v);
    if (!Number.isInteger(n) || n < RING_NUM[k][0] || n > RING_NUM[k][1]) throw new GraphError(400, 'BadRequest', `Invalid value '${v}' for property '${k}'. The value must be between ${RING_NUM[k][0]} and ${RING_NUM[k][1]}.`);
    o[k] = n;
  }
  if (getCI(body, 'qualityUpdatesPaused') !== undefined) o.qualityUpdatesPauseExpiryDateTime = o.qualityUpdatesPaused ? L.now + 35 * D : null;
  if (getCI(body, 'featureUpdatesPaused') !== undefined) o.featureUpdatesPauseExpiryDateTime = o.featureUpdatesPaused ? L.now + 35 * D : null;
  if (getCI(body, 'automaticUpdateMode') && !['userDefined', 'notifyDownload', 'autoInstallAtMaintenanceTime', 'autoInstallAndRebootAtMaintenanceTime', 'autoInstallAndRebootAtScheduledTime', 'autoInstallAndRebootWithoutEndUserControl', 'windowsDefault'].includes(getCI(body, 'automaticUpdateMode'))) throw new GraphError(400, 'BadRequest', `Requested value '${getCI(body, 'automaticUpdateMode')}' was not found for enum 'automaticUpdateMode'.`);
  return o;
}
INT.normRing = normRing;
// Aplatit les paramètres du catalogue (instances choix / simples, enfants compris) en { definitionId: valeur }
function flattenSettings(arr) {
  const out = {};
  const walk = (inst) => {
    if (!inst || typeof inst !== 'object') return;
    const id = lc(getCI(inst, 'settingDefinitionId'));
    const choice = getCI(inst, 'choiceSettingValue');
    const simple = getCI(inst, 'simpleSettingValue');
    if (id && choice) {
      const def = INT.catalogDef(id);
      if (!def) throw new GraphError(400, 'BadRequest', `Setting definition '${id}' was not found. Check the settingDefinitionId in the settings catalog.`);
      const v = lc(getCI(choice, 'value'));
      if (!v.startsWith(id + '_')) throw new GraphError(400, 'BadRequest', `Invalid choice value '${getCI(choice, 'value')}' for setting '${id}'.`);
      const suf = v.slice(id.length);
      if (!(suf in def.opts)) throw new GraphError(400, 'BadRequest', `Invalid choice value '${getCI(choice, 'value')}' for setting '${id}'.`);
      out[id] = suf;
      for (const ch of getCI(choice, 'children') || []) walk(ch);
    } else if (id && simple) {
      const def = INT.catalogDef(id);
      if (!def) throw new GraphError(400, 'BadRequest', `Setting definition '${id}' was not found. Check the settingDefinitionId in the settings catalog.`);
      const n = Number(getCI(simple, 'value'));
      if (def.kind === 'int' && (!Number.isFinite(n) || n < def.min || n > def.max)) throw new GraphError(400, 'BadRequest', `Value '${getCI(simple, 'value')}' is out of range for setting '${id}' (${def.min}-${def.max}).`);
      out[id] = def.kind === 'int' ? n : getCI(simple, 'value');
    }
  };
  for (const s of arr || []) walk(getCI(s, 'settingInstance') || s);
  return out;
}
INT.flattenSettings = flattenSettings;

function profileValidate(body) {
  const t = lc(getCI(body, '@odata.type'));
  if (!/azureadwindowsautopilotdeploymentprofile|activedirectorywindowsautopilotdeploymentprofile/.test(t)) throw new GraphError(400, 'BadRequest', 'Specify @odata.type #microsoft.graph.azureADWindowsAutopilotDeploymentProfile or #microsoft.graph.activeDirectoryWindowsAutopilotDeploymentProfile.');
  if (!getCI(body, 'displayName')) throw new GraphError(400, 'BadRequest', 'Property \'displayName\' is required.');
  const tpl = getCI(body, 'deviceNameTemplate');
  if (tpl) {
    const expanded = String(tpl).replace(/%SERIAL%/gi, 'X'.repeat(7)).replace(/%RAND:(\d+)%/gi, (m, n) => 'X'.repeat(Number(n)));
    if (expanded.length > 15) throw new GraphError(400, 'BadRequest', `Device name template '${tpl}' is invalid: the resulting name can exceed 15 characters.`);
    if (/[^A-Za-z0-9%:\-]/.test(tpl)) throw new GraphError(400, 'BadRequest', `Device name template '${tpl}' contains invalid characters (letters, digits and hyphens only).`);
    if (/^\d+$/.test(expanded)) throw new GraphError(400, 'BadRequest', 'Device name template cannot contain only digits.');
  }
}
INT.profileValidate = profileValidate;
function oobeOf(body) {
  const o = getCI(body, 'outOfBoxExperienceSettings') || {};
  const n = getCI(body, 'outOfBoxExperienceSetting');
  const r = { hidePrivacySettings: !!getCI(o, 'hidePrivacySettings'), hideEULA: !!getCI(o, 'hideEULA'), userType: getCI(o, 'userType') || 'administrator', deviceUsageType: getCI(o, 'deviceUsageType') || 'singleUser', skipKeyboardSelectionPage: !!getCI(o, 'skipKeyboardSelectionPage'), hideEscapeLink: !!getCI(o, 'hideEscapeLink') };
  if (n) { r.hidePrivacySettings = !!getCI(n, 'privacySettingsHidden'); r.hideEULA = !!getCI(n, 'eulaHidden'); r.userType = getCI(n, 'userType') || r.userType; r.deviceUsageType = getCI(n, 'deviceUsageType') || r.deviceUsageType; r.skipKeyboardSelectionPage = !!getCI(n, 'keyboardSelectionPageSkipped'); r.hideEscapeLink = !!getCI(n, 'escapeLinkHidden'); }
  if (!['standard', 'administrator'].includes(r.userType)) throw new GraphError(400, 'BadRequest', `Requested value '${r.userType}' was not found for enum 'windowsUserType'.`);
  return r;
}
INT.oobeOf = oobeOf;

// Recalcule le statut d'affectation des profils Autopilot (groupe dynamique de l'objet d'appareil Entra)
function refreshAutopilot(L) {
  const eds = entraDevices(L);
  for (const a of L.autopilot) {
    const ed = eds.find(e => e.ap === a || (e.managed && lc(e.managed.serialNumber) === lc(a.serialNumber)));
    let prof = null;
    for (const p of L.apProfiles.slice().sort((x, y) => x.createdDateTime - y.createdDateTime)) {
      if ((p.assignments || []).some(asg => { const g = Q.grp(L, asg.groupId); return g && ed && groupMembers(L, g).devices.includes(ed.id); })) { prof = p; break; }
    }
    if (!prof) {
      if (a.assignedProfileId && Q.prof(L, a.assignedProfileId) && a.enrollmentState === 'enrolled') continue; // profil historique conservé
      a.assignedProfileId = null; a.deploymentProfileAssignmentStatus = 'notAssigned'; continue;
    }
    if (a.assignedProfileId !== prof.id) { a.assignedProfileId = prof.id; a.deploymentProfileAssignmentStatus = 'assignedUnkownSyncState'; a.deploymentProfileAssignedDateTime = L.now; }
  }
}
INT.refreshAutopilot = refreshAutopilot;

function needBody(b) { if (!b || typeof b !== 'object') throw new GraphError(400, 'BadRequest', 'Empty Payload. JSON content expected.'); return b; }
function nf(what, id) { return new GraphError(404, 'ResourceNotFound', `Resource not found for the segment '${what}'.${id ? ' Id: ' + id : ''}`); }
function list(arr) { return { value: arr }; }

// ---------------------------------------------------------------- routeur REST
function graph(L, method, url, body) {
  method = String(method || 'GET').toUpperCase();
  const { version, path, query } = parseUrl(url);
  const seg = path.split('/');
  checkScopes(L, method, path + (query.select ? '?select=' + query.select : ''));
  const betaOnly = (what) => { if (version !== 'beta') throw new GraphError(400, 'BadRequest', `Resource not found for the segment '${what}'.`); };
  const W = () => { L.now += 20000; };
  const P = lc(path);

  if (P === 'me') return { id: gid('user:adm-infra'), userPrincipalName: INT.ADMIN, displayName: 'ADM Infrastructure' };

  // --------------------------------------------------------- deviceManagement (paramètres du locataire)
  if (P === 'devicemanagement') {
    if (method === 'GET') return { id: L.tenant.id, intuneBrand: { displayName: 'Aurora Sport — DSI' }, settings: clone(L.settings), subscriptionState: 'active' };
    if (method === 'PATCH') {
      const s = getCI(needBody(body), 'settings'); if (!s) throw new GraphError(400, 'BadRequest', 'Only the \'settings\' property can be updated on deviceManagement.');
      const v = getCI(s, 'deviceComplianceCheckinThresholdDays');
      if (v !== undefined && (Number(v) < 1 || Number(v) > 120)) throw new GraphError(400, 'BadRequest', 'deviceComplianceCheckinThresholdDays must be between 1 and 120.');
      for (const k of ['secureByDefault', 'deviceComplianceCheckinThresholdDays', 'isScheduledActionEnabled', 'enhancedJailBreak']) { const x = getCI(s, k); if (x !== undefined) L.settings[k] = k === 'deviceComplianceCheckinThresholdDays' ? Number(x) : (x === true || lc(x) === 'true'); }
      W(); audit(L, 'Patch DeviceManagementSettings', 'Paramètres de conformité', 'Compliance'); recompute(L); return null;
    }
  }

  // --------------------------------------------------------- appareils gérés
  if (P.startsWith('devicemanagement/manageddevices')) {
    const id = seg[2], action = seg[3];
    if (!id) {
      if (method !== 'GET') throw new GraphError(405, 'MethodNotAllowed', 'Managed devices are created by enrollment only.');
      return list(applyQuery(L.devices.filter(d => !d.deleted).map(d => devJson(L, d)), query));
    }
    const d = L.devices.find(x => lc(x.id) === lc(id) && !x.deleted);
    if (!d) throw new GraphError(404, 'ResourceNotFound', `{"_version":3,"Message":"An error has occurred - Operation ID (for customer support): ${gid('nf' + id)} - Activity ID: ${gid('nfa' + id)} - Url: https://fef.msub03.manage.microsoft.com/DeviceFE/StatelessDeviceFEService/deviceManagement/managedDevices('${id}')"}`);
    if (!action) {
      if (method === 'GET') return devJson(L, d);
      if (method === 'DELETE') { d.deleted = true; W(); audit(L, 'Delete ManagedDevice', d.deviceName, 'Device'); ev(L, 'delete-device', { device: d.deviceName }); recompute(L); return null; }
      if (method === 'PATCH') { const n = getCI(needBody(body), 'managedDeviceOwnerType'); if (n) d.managedDeviceOwnerType = n; W(); audit(L, 'Patch ManagedDevice', d.deviceName, 'Device'); return null; }
    }
    if (method === 'POST') {
      const res = (a, st) => { d.deviceActionResults.unshift({ action: a, state: st || 'pending', t: L.now }); };
      W();
      switch (lc(action)) {
        case 'syncdevice': res('syncDevice', 'done'); audit(L, 'syncDevice ManagedDevice', d.deviceName, 'Device'); if (d.online) syncDevice(L, d, 'admin'); return null;
        case 'rebootnow': res('rebootNow', 'done'); audit(L, 'rebootNow ManagedDevice', d.deviceName, 'Device'); ev(L, 'reboot', { device: d.deviceName }); return null;
        case 'retire': res('retire'); d.pendingActions.push({ action: 'retire', state: 'pending', t: L.now }); audit(L, 'retire ManagedDevice', d.deviceName, 'Device'); ev(L, 'retire', { device: d.deviceName }); return null;
        case 'wipe': {
          const b = body || {};
          res('wipe'); d.pendingActions.push({ action: 'wipe', state: 'pending', t: L.now, keepEnrollmentData: boolProp(b, 'keepEnrollmentData'), keepUserData: boolProp(b, 'keepUserData') });
          audit(L, 'wipe ManagedDevice', d.deviceName, 'Device'); ev(L, 'wipe', { device: d.deviceName, keepUserData: boolProp(b, 'keepUserData'), keepEnrollmentData: boolProp(b, 'keepEnrollmentData') }); return null;
        }
        case 'cleanwindowsdevice': res('cleanWindowsDevice'); audit(L, 'cleanWindowsDevice ManagedDevice', d.deviceName, 'Device'); ev(L, 'freshstart', { device: d.deviceName }); return null;
        case 'rotatelocaladminpassword': {
          betaOnly('rotateLocalAdminPassword');
          if (d.joinType !== 'azureADJoined' && d.joinType !== 'hybridAzureADJoined') throw new GraphError(400, 'BadRequest', 'The device does not support Windows LAPS.');
          if (!lapsPolicyFor(L, d)) throw new GraphError(400, 'BadRequest', 'Windows LAPS policy is not applied to this device.');
          res('rotateLocalAdminPassword', 'done'); audit(L, 'rotateLocalAdminPassword ManagedDevice', d.deviceName, 'Device');
          if (d.online) lapsProcess(L, d, true); return null;
        }
        case 'rotatebitlockerkeys': {
          betaOnly('rotateBitLockerKeys');
          if (d.bl.status !== 'FullyEncrypted') throw new GraphError(400, 'BadRequest', 'BitLocker is not enabled on this device.');
          const old = d.bl.protectors.find(p => p.type === 'RecoveryPassword');
          const np = { id: '{' + gid('rot:' + d.deviceName + L.seq).toUpperCase() + '}', type: 'RecoveryPassword', pw: recoveryPassword(d.deviceName + ':rot' + L.seq++) };
          d.bl.protectors = d.bl.protectors.filter(p => p !== old).concat([np]);
          L.bitlocker.push({ id: np.id.replace(/[{}]/g, '').toLowerCase(), createdDateTime: L.now, deviceId: d.azureADDeviceId, volumeType: 'operatingSystemVolume', key: np.pw });
          res('rotateBitLockerKeys', 'done'); audit(L, 'rotateBitLockerKeys ManagedDevice', d.deviceName, 'Device'); ev(L, 'bl-rotate', { device: d.deviceName }); return null;
        }
        case 'initiateondemandproactiveremediation': {
          betaOnly('initiateOnDemandProactiveRemediation');
          const sid = getCI(needBody(body), 'scriptPolicyId');
          const s = L.scripts.find(x => lc(x.id) === lc(sid));
          if (!s) throw new GraphError(404, 'ResourceNotFound', `Device health script '${sid}' not found.`);
          res('initiateOnDemandProactiveRemediation', 'done'); audit(L, 'initiateOnDemandProactiveRemediation ManagedDevice', d.deviceName, 'Device');
          if (d.online) runHealthScript(L, s, d, 'onDemand'); return null;
        }
        case 'windowsdefenderupdatesignatures': res('windowsDefenderUpdateSignatures', 'done'); audit(L, 'windowsDefenderUpdateSignatures ManagedDevice', d.deviceName, 'Device'); if (d.online) { d.defender.sigAgeDays = 0; d.lastSyncDateTime = L.now; recomputeDevice(L, d); } ev(L, 'sig-update', { device: d.deviceName }); return null;
        case 'windowsdefenderscan': res('windowsDefenderScan', 'done'); audit(L, 'windowsDefenderScan ManagedDevice', d.deviceName, 'Device'); ev(L, 'av-scan', { device: d.deviceName, quick: boolProp(body || {}, 'quickScan') }); return null;
        case 'collectdiagnostics': res('collectDiagnostics', 'done'); audit(L, 'collectDiagnostics ManagedDevice', d.deviceName, 'Device'); ev(L, 'diag', { device: d.deviceName }); return null;
        default: throw nf(action);
      }
    }
  }

  // --------------------------------------------------------- conformité
  if (P.startsWith('devicemanagement/devicecompliancepolicies')) {
    const id = seg[2], sub = seg[3];
    if (!id) {
      if (method === 'GET') return list(applyQuery(L.compliance.map(p => cpJson(L, p)), query));
      if (method === 'POST') {
        validateCompliance(needBody(body));
        const p = mkCompliance(L, normCompliance(body, { id: gid('cp:' + getCI(body, 'displayName') + L.seq++) }), [], L.now);
        if (getCI(body, 'assignments')) for (const a of getCI(body, 'assignments')) { const t = readTarget(getCI(a, 'target'), p.id, 'cpa:'); checkGroup(L, t); p.assignments.push(t); }
        L.compliance.push(p); W(); audit(L, 'Create DeviceCompliancePolicy', p.displayName, 'Compliance'); recompute(L);
        return cpJson(L, p);
      }
    }
    const p = L.compliance.find(x => lc(x.id) === lc(id)); if (!p) throw nf('deviceCompliancePolicies', id);
    if (!sub) {
      if (method === 'GET') return cpJson(L, p);
      if (method === 'PATCH') { const b = needBody(body); if (getCI(b, '@odata.type') && lc(getCI(b, '@odata.type')) !== lc(p['@odata.type'])) throw new GraphError(400, 'BadRequest', 'The @odata.type of the payload must match the type of the existing policy.'); normCompliance(b, p); p.version++; p.lastModifiedDateTime = L.now; W(); audit(L, 'Patch DeviceCompliancePolicy', p.displayName, 'Compliance'); recompute(L); return null; }
      if (method === 'DELETE') { L.compliance = L.compliance.filter(x => x !== p); W(); audit(L, 'Delete DeviceCompliancePolicy', p.displayName, 'Compliance'); recompute(L); return null; }
    }
    if (lc(sub) === 'assignments') {
      if (method === 'GET') return list(p.assignments.map(a => asgJson(a)));
      if (method === 'POST') { const t = readTarget(getCI(needBody(body), 'target'), p.id, 'cpa:'); checkGroup(L, t); p.assignments = p.assignments.filter(a => a.groupId !== t.groupId); p.assignments.push(t); W(); audit(L, 'Create DeviceCompliancePolicyAssignment', p.displayName, 'Compliance'); recompute(L); return asgJson(t); }
    }
    if (lc(sub) === 'assign' && method === 'POST') {
      const arr = getCI(needBody(body), 'assignments') || [];
      const next = arr.map(a => readTarget(getCI(a, 'target'), p.id, 'cpa:')); next.forEach(t => checkGroup(L, t));
      p.assignments = next; W(); audit(L, 'Assign DeviceCompliancePolicy', p.displayName, 'Compliance'); recompute(L); return list(next.map(a => asgJson(a)));
    }
    if (lc(sub) === 'devicestatuses' && method === 'GET') {
      return list(L.devices.filter(d => !d.deleted && p.id in d.compliance).map(d => ({ id: gid('st' + p.id + d.id), deviceDisplayName: d.deviceName, userName: d.userDisplayName, deviceModel: d.model, platform: d.isIos ? 2 : 12, complianceGracePeriodExpirationDateTime: d.ncSince[p.id] ? iso(d.ncSince[p.id] + graceHours(p) * H) : '9999-12-31T23:59:59Z', status: d.compliance[p.id], lastReportedDateTime: iso(d.lastSyncDateTime), userPrincipalName: d.userPrincipalName })));
    }
  }
  if (P === 'devicemanagement/devicecompliancepolicydevicestatesummary' && method === 'GET') {
    const c = { compliant: 0, noncompliant: 0, inGracePeriod: 0, unknown: 0 };
    for (const d of L.devices) if (!d.deleted) c[d.complianceState] = (c[d.complianceState] || 0) + 1;
    return { inGracePeriodCount: c.inGracePeriod, configManagerCount: 0, id: gid('sum'), unknownDeviceCount: c.unknown, notApplicableDeviceCount: 0, compliantDeviceCount: c.compliant, remediatedDeviceCount: 0, nonCompliantDeviceCount: c.noncompliant, errorDeviceCount: 0, conflictDeviceCount: 0 };
  }

  // --------------------------------------------------------- anneaux (deviceConfigurations)
  if (P.startsWith('devicemanagement/deviceconfigurations')) {
    const id = seg[2], sub = seg[3];
    if (!id) {
      if (method === 'GET') return list(applyQuery(L.deviceConfigs.map(r => ringJson(L, r)), query));
      if (method === 'POST') {
        const b = needBody(body);
        if (!/windowsUpdateForBusinessConfiguration/i.test(getCI(b, '@odata.type') || '')) throw new GraphError(400, 'BadRequest', getCI(b, '@odata.type') ? `Le simulateur Aurora ne gère que les anneaux de mise à jour (#microsoft.graph.windowsUpdateForBusinessConfiguration) ; reçu '${getCI(b, '@odata.type')}'.` : 'Cannot create an abstract type \'microsoft.graph.deviceConfiguration\'. Specify @odata.type.');
        if (!getCI(b, 'displayName')) throw new GraphError(400, 'BadRequest', 'Property \'displayName\' is required.');
        const r = mkRing(L, { id: gid('ring:' + getCI(b, 'displayName') + L.seq++), qualityUpdatesDeferralPeriodInDays: 0, featureUpdatesDeferralPeriodInDays: 0, deadlineForQualityUpdatesInDays: null, deadlineForFeatureUpdatesInDays: null, deadlineGracePeriodInDays: null }, [], L.now);
        normRing(L, b, r);
        L.deviceConfigs.push(r); W(); audit(L, 'Create DeviceConfiguration', r.displayName, 'DeviceConfiguration'); return ringJson(L, r);
      }
    }
    const r = L.deviceConfigs.find(x => lc(x.id) === lc(id)); if (!r) throw nf('deviceConfigurations', id);
    if (!sub) {
      if (method === 'GET') return ringJson(L, r);
      if (method === 'PATCH') { const b = needBody(body); if (!getCI(b, '@odata.type')) throw new GraphError(400, 'BadRequest', 'The @odata.type property is required when updating a deviceConfiguration (#microsoft.graph.windowsUpdateForBusinessConfiguration).'); normRing(L, b, r); r.version++; r.lastModifiedDateTime = L.now; W(); audit(L, 'Patch DeviceConfiguration', r.displayName, 'DeviceConfiguration'); if (r.qualityUpdatesPaused) ev(L, 'ring-pause', { ring: r.id }); return null; }
      if (method === 'DELETE') { L.deviceConfigs = L.deviceConfigs.filter(x => x !== r); W(); audit(L, 'Delete DeviceConfiguration', r.displayName, 'DeviceConfiguration'); return null; }
    }
    if (lc(sub) === 'assignments' && seg[4] && method === 'DELETE') { r.assignments = r.assignments.filter(a => lc(a.id) !== lc(seg[4])); W(); audit(L, 'Delete DeviceConfigurationAssignment', r.displayName, 'DeviceConfiguration'); return null; }
    if (lc(sub) === 'assignments') {
      if (method === 'GET') return list(r.assignments.map(a => asgJson(a)));
      if (method === 'POST') { const t = readTarget(getCI(needBody(body), 'target'), r.id, 'dca:'); checkGroup(L, t); r.assignments = r.assignments.filter(a => a.groupId !== t.groupId); r.assignments.push(t); W(); audit(L, 'Create DeviceConfigurationAssignment', r.displayName, 'DeviceConfiguration'); return asgJson(t); }
    }
    if (lc(sub) === 'assign' && method === 'POST') { const next = (getCI(needBody(body), 'assignments') || []).map(a => readTarget(getCI(a, 'target'), r.id, 'dca:')); next.forEach(t => checkGroup(L, t)); r.assignments = next; W(); audit(L, 'Assign DeviceConfiguration', r.displayName, 'DeviceConfiguration'); return list(next.map(a => asgJson(a))); }
  }

  // --------------------------------------------------------- catalogue de paramètres (beta)
  if (P.startsWith('devicemanagement/configurationpolicies')) {
    betaOnly('configurationPolicies');
    const id = seg[2], sub = seg[3];
    if (!id) {
      if (method === 'GET') return list(applyQuery(L.configs.map(c => cfgJson(L, c)), query));
      if (method === 'POST') {
        const b = needBody(body);
        if (!getCI(b, 'name')) throw new GraphError(400, 'BadRequest', 'Property \'name\' is required.');
        if (lc(getCI(b, 'platforms')) !== 'windows10') throw new GraphError(400, 'BadRequest', `Invalid platforms '${getCI(b, 'platforms') || ''}'. Expected 'windows10'.`);
        const settings = flattenSettings(getCI(b, 'settings'));
        if (!Object.keys(settings).length) throw new GraphError(400, 'BadRequest', 'A configuration policy must contain at least one setting.');
        const tr = getCI(b, 'templateReference') || {};
        const fam = getCI(tr, 'templateFamily') || 'none';
        const c = mkConfig(L, { id: gid('cfg:' + getCI(b, 'name') + L.seq++), name: getCI(b, 'name'), description: getCI(b, 'description') || '', templateFamily: fam, templateDisplayName: fam === 'endpointSecurityDiskEncryption' ? 'BitLocker' : fam === 'endpointSecurityAccountProtection' ? 'Solution de mot de passe d\'administrateur local (Windows LAPS)' : '', settings }, [], L.now);
        L.configs.push(c); W(); audit(L, 'Create DeviceManagementConfigurationPolicy', c.name, 'DeviceConfiguration'); return cfgJson(L, c, true);
      }
    }
    const c = L.configs.find(x => lc(x.id) === lc(id)); if (!c) throw nf('configurationPolicies', id);
    if (!sub) {
      if (method === 'GET') return cfgJson(L, c, query.expand === 'settings');
      if (method === 'PUT') { const s = flattenSettings(getCI(needBody(body), 'settings')); c.settings = s; c.version++; c.lastModifiedDateTime = L.now; W(); audit(L, 'Update DeviceManagementConfigurationPolicy', c.name, 'DeviceConfiguration'); return null; }
      if (method === 'DELETE') { L.configs = L.configs.filter(x => x !== c); W(); audit(L, 'Delete DeviceManagementConfigurationPolicy', c.name, 'DeviceConfiguration'); return null; }
    }
    if (lc(sub) === 'settings' && method === 'GET') return list(cfgJson(L, c, true).settings);
    if (lc(sub) === 'assignments' && method === 'GET') return list(c.assignments.map(a => asgJson(a)));
    if (lc(sub) === 'assign' && method === 'POST') { const next = (getCI(needBody(body), 'assignments') || []).map(a => readTarget(getCI(a, 'target'), c.id, 'cfa:')); next.forEach(t => checkGroup(L, t)); c.assignments = next; W(); audit(L, 'Assign DeviceManagementConfigurationPolicy', c.name, 'DeviceConfiguration'); return list(next.map(a => asgJson(a))); }
  }

  // --------------------------------------------------------- profils de mise à jour des fonctionnalités (beta)
  if (P.startsWith('devicemanagement/windowsfeatureupdateprofiles')) {
    betaOnly('windowsFeatureUpdateProfiles');
    const id = seg[2], sub = seg[3];
    const VERS = ['Windows 11, version 25H2', 'Windows 11, version 24H2', 'Windows 10, version 22H2'];
    if (!id) {
      if (method === 'GET') return list(L.featureProfiles.map(f => { const o = clone(f); delete o.assignments; return o; }));
      if (method === 'POST') {
        const b = needBody(body); const v = getCI(b, 'featureUpdateVersion');
        if (!getCI(b, 'displayName')) throw new GraphError(400, 'BadRequest', 'Property \'displayName\' is required.');
        if (!VERS.includes(v)) throw new GraphError(400, 'BadRequest', `Invalid featureUpdateVersion '${v || ''}'. Supported values: ${VERS.map(x => `'${x}'`).join(', ')}.`);
        const f = { id: gid('fu:' + getCI(b, 'displayName') + L.seq++), displayName: getCI(b, 'displayName'), description: getCI(b, 'description') || '', featureUpdateVersion: v, installLatestWindows10OnWindows11IneligibleDevice: !!getCI(b, 'installLatestWindows10OnWindows11IneligibleDevice'), rolloutSettings: getCI(b, 'rolloutSettings') || null, createdDateTime: iso(L.now), lastModifiedDateTime: iso(L.now), endOfSupportDate: v.includes('25H2') ? '2028-10-10T00:00:00Z' : v.includes('24H2') ? '2027-10-12T00:00:00Z' : '2025-10-14T00:00:00Z', assignments: [] };
        L.featureProfiles.push(f); W(); audit(L, 'Create WindowsFeatureUpdateProfile', f.displayName, 'SoftwareUpdates'); const o = clone(f); delete o.assignments; return o;
      }
    }
    const f = L.featureProfiles.find(x => lc(x.id) === lc(id)); if (!f) throw nf('windowsFeatureUpdateProfiles', id);
    if (!sub && method === 'GET') { const o = clone(f); delete o.assignments; return o; }
    if (!sub && method === 'DELETE') { L.featureProfiles = L.featureProfiles.filter(x => x !== f); W(); return null; }
    if (lc(sub) === 'assign' && method === 'POST') { const next = (getCI(needBody(body), 'assignments') || []).map(a => readTarget(getCI(a, 'target'), f.id, 'fua:')); next.forEach(t => checkGroup(L, t)); f.assignments = next; W(); audit(L, 'Assign WindowsFeatureUpdateProfile', f.displayName, 'SoftwareUpdates'); return null; }
    if (lc(sub) === 'assignments' && method === 'GET') return list(f.assignments.map(a => asgJson(a)));
  }

  // --------------------------------------------------------- Autopilot : identités d'appareils
  if (P.startsWith('devicemanagement/windowsautopilotdeviceidentities')) {
    const id = seg[2], action = seg[3];
    if (!id && method === 'GET') { refreshAutopilot(L); return list(applyQuery(L.autopilot.map(a => apJson(L, a)), query)); }
    const a = id && L.autopilot.find(x => lc(x.id) === lc(id)); if (!a) throw nf('windowsAutopilotDeviceIdentities', id);
    if (!action && method === 'GET') { refreshAutopilot(L); return apJson(L, a); }
    if (!action && method === 'DELETE') {
      if (L.devices.some(d => !d.deleted && lc(d.serialNumber) === lc(a.serialNumber))) throw new GraphError(400, 'BadRequest', 'ZtdDeviceAssignedToAnotherTenant: Unable to delete the Autopilot device while the corresponding Intune device object exists. Delete the Intune device first.');
      L.autopilot = L.autopilot.filter(x => x !== a); W(); audit(L, 'Delete WindowsAutopilotDeviceIdentity', a.serialNumber, 'Enrollment'); ev(L, 'ap-delete', { serial: a.serialNumber }); return null;
    }
    if (lc(action) === 'updatedeviceproperties' && method === 'POST') {
      const b = needBody(body);
      if (getCI(b, 'groupTag') !== undefined) a.groupTag = String(getCI(b, 'groupTag'));
      if (getCI(b, 'displayName') !== undefined) a.displayName = String(getCI(b, 'displayName'));
      if (getCI(b, 'userPrincipalName') !== undefined) { a.userPrincipalName = getCI(b, 'userPrincipalName'); a.addressableUserName = getCI(b, 'addressableUserName') || ''; }
      W(); audit(L, 'updateDeviceProperties WindowsAutopilotDeviceIdentity', a.serialNumber, 'Enrollment'); refreshAutopilot(L); return null;
    }
  }
  if (P === 'devicemanagement/importedwindowsautopilotdeviceidentities' && method === 'POST') {
    const b = needBody(body);
    const sn = getCI(b, 'serialNumber'), hh = getCI(b, 'hardwareIdentifier');
    if (!sn || !hh) throw new GraphError(400, 'BadRequest', 'serialNumber and hardwareIdentifier are required.');
    importAutopilot(L, sn, getCI(b, 'groupTag') || '', hh, getCI(b, 'assignedUserPrincipalName') || '');
    W(); return { id: gid('imp:' + sn), serialNumber: sn, groupTag: getCI(b, 'groupTag') || '', state: { deviceImportStatus: 'complete', deviceRegistrationId: gid('reg' + sn), deviceErrorCode: 0, deviceErrorName: '' } };
  }
  if (P === 'devicemanagement/windowsautopilotsettings/sync' && method === 'POST') {
    W(); refreshAutopilot(L);
    for (const a of L.autopilot) if (a.deploymentProfileAssignmentStatus === 'assignedUnkownSyncState' || a.deploymentProfileAssignmentStatus === 'assignedOutOfSync') a.deploymentProfileAssignmentStatus = 'assignedInSync';
    audit(L, 'Sync WindowsAutopilotSettings', 'Autopilot', 'Enrollment'); ev(L, 'ap-sync'); return null;
  }
  if (P.startsWith('devicemanagement/windowsautopilotdeploymentprofiles')) {
    betaOnly('windowsAutopilotDeploymentProfiles');
    const id = seg[2], sub = seg[3];
    if (!id) {
      if (method === 'GET') return list(applyQuery(L.apProfiles.map(p => profJson(L, p)), query));
      if (method === 'POST') {
        const b = needBody(body); profileValidate(b);
        const oobe = oobeOf(b);
        const p = mkProfile(L, { id: gid('ap:' + getCI(b, 'displayName') + L.seq++), '@odata.type': getCI(b, '@odata.type'), displayName: getCI(b, 'displayName'), description: getCI(b, 'description') || '', language: getCI(b, 'language') || 'os-default', deviceNameTemplate: getCI(b, 'deviceNameTemplate') || '', enableWhiteGlove: !!getCI(b, 'enableWhiteGlove'), extractHardwareHash: getCI(b, 'extractHardwareHash') !== false, deviceType: getCI(b, 'deviceType') || 'windowsPc', outOfBoxExperienceSettings: oobe, mode: oobe.deviceUsageType === 'shared' ? 'selfDeploying' : 'userDriven', createdDateTime: L.now, lastModifiedDateTime: L.now }, []);
        L.apProfiles.push(p); W(); audit(L, 'Create AzureADWindowsAutopilotDeploymentProfile', p.displayName, 'Enrollment'); return profJson(L, p);
      }
    }
    const p = L.apProfiles.find(x => lc(x.id) === lc(id)); if (!p) throw nf('windowsAutopilotDeploymentProfiles', id);
    if (!sub) {
      if (method === 'GET') return profJson(L, p);
      if (method === 'PATCH') { const b = needBody(body); if (getCI(b, 'deviceNameTemplate') !== undefined) profileValidate(Object.assign({ '@odata.type': p['@odata.type'], displayName: p.displayName }, b)); for (const k of ['displayName', 'description', 'deviceNameTemplate', 'enableWhiteGlove', 'language']) { const v = getCI(b, k); if (v !== undefined) p[k] = v; } if (getCI(b, 'outOfBoxExperienceSettings') || getCI(b, 'outOfBoxExperienceSetting')) p.outOfBoxExperienceSettings = oobeOf(b); p.lastModifiedDateTime = L.now; W(); audit(L, 'Patch WindowsAutopilotDeploymentProfile', p.displayName, 'Enrollment'); return null; }
      if (method === 'DELETE') { if (p.assignments.length) throw new GraphError(400, 'BadRequest', 'Cannot delete a deployment profile that is assigned. Remove its assignments first.'); L.apProfiles = L.apProfiles.filter(x => x !== p); W(); return null; }
    }
    if (lc(sub) === 'assignments') {
      if (method === 'GET') return list(p.assignments.map(a => ({ id: a.id, target: { '@odata.type': '#microsoft.graph.groupAssignmentTarget', groupId: a.groupId } })));
      if (method === 'POST') { const t = readTarget(getCI(needBody(body), 'target'), p.id, 'apa:'); checkGroup(L, t); p.assignments = p.assignments.filter(a => a.groupId !== t.groupId); p.assignments.push(t); W(); audit(L, 'Create WindowsAutopilotDeploymentProfileAssignment', p.displayName, 'Enrollment'); refreshAutopilot(L); return { id: t.id, target: { '@odata.type': '#microsoft.graph.groupAssignmentTarget', groupId: t.groupId } }; }
    }
  }

  // --------------------------------------------------------- scripts de correction (beta)
  if (P.startsWith('devicemanagement/devicehealthscripts')) {
    betaOnly('deviceHealthScripts');
    const id = seg[2], sub = seg[3];
    if (!id) {
      if (method === 'GET') return list(applyQuery(L.scripts.map(s => scriptJson(L, s)), query));
      if (method === 'POST') {
        const b = needBody(body);
        if (!getCI(b, 'displayName')) throw new GraphError(400, 'BadRequest', 'Property \'displayName\' is required.');
        if (!getCI(b, 'publisher')) throw new GraphError(400, 'BadRequest', 'Property \'publisher\' is required.');
        const det = getCI(b, 'detectionScriptContent');
        if (!det) throw new GraphError(400, 'BadRequest', 'detectionScriptContent is required (base64-encoded script).');
        if (!/^[A-Za-z0-9+/=\s]+$/.test(String(det)) || b64decode(det) == null) throw new GraphError(400, 'BadRequest', 'detectionScriptContent must be a base64-encoded byte array.');
        const ra = getCI(b, 'runAsAccount') || 'system';
        if (!['system', 'user'].includes(lc(ra))) throw new GraphError(400, 'BadRequest', `Requested value '${ra}' was not found for enum 'runAsAccountType'.`);
        const s = { id: gid('dhs:' + getCI(b, 'displayName') + L.seq++), displayName: getCI(b, 'displayName'), description: getCI(b, 'description') || '', publisher: getCI(b, 'publisher'), version: '1', detectionScriptContent: String(det).replace(/\s+/g, ''), remediationScriptContent: String(getCI(b, 'remediationScriptContent') || '').replace(/\s+/g, ''), runAsAccount: lc(ra), runAs64Bit: !!getCI(b, 'runAs64Bit'), enforceSignatureCheck: !!getCI(b, 'enforceSignatureCheck'), createdDateTime: L.now, lastModifiedDateTime: L.now, assignments: [], runStates: {} };
        L.scripts.push(s); W(); audit(L, 'Create DeviceHealthScript', s.displayName, 'DeviceConfiguration'); return scriptJson(L, s, true);
      }
    }
    const s = L.scripts.find(x => lc(x.id) === lc(id)); if (!s) throw nf('deviceHealthScripts', id);
    if (!sub) {
      if (method === 'GET') return scriptJson(L, s, true);
      if (method === 'PATCH') { const b = needBody(body); for (const k of ['displayName', 'description', 'publisher', 'detectionScriptContent', 'remediationScriptContent', 'runAsAccount', 'runAs64Bit', 'enforceSignatureCheck']) { const v = getCI(b, k); if (v !== undefined) s[k] = typeof v === 'string' && /ScriptContent$/.test(k) ? v.replace(/\s+/g, '') : v; } s.version = String(Number(s.version) + 1); s.lastModifiedDateTime = L.now; W(); audit(L, 'Patch DeviceHealthScript', s.displayName, 'DeviceConfiguration'); return null; }
      if (method === 'DELETE') { L.scripts = L.scripts.filter(x => x !== s); W(); return null; }
    }
    if (lc(sub) === 'assign' && method === 'POST') {
      const arr = getCI(needBody(body), 'deviceHealthScriptAssignments');
      if (!Array.isArray(arr)) throw new GraphError(400, 'BadRequest', 'The payload must contain \'deviceHealthScriptAssignments\'.');
      s.assignments = arr.map(a => {
        const t = readTarget(getCI(a, 'target'), s.id, 'dhsa:'); checkGroup(L, t);
        const rs = getCI(a, 'runSchedule');
        if (rs) { const ty = lc(getCI(rs, '@odata.type')); if (!/devicehealthscript(hourly|daily|runonce)schedule/.test(ty)) throw new GraphError(400, 'BadRequest', `Invalid runSchedule @odata.type '${getCI(rs, '@odata.type') || ''}'.`); }
        t.runSchedule = rs ? { '@odata.type': getCI(rs, '@odata.type'), interval: Number(getCI(rs, 'interval')) || 1, time: getCI(rs, 'time') || null } : { '@odata.type': '#microsoft.graph.deviceHealthScriptDailySchedule', interval: 1, time: '09:00:00' };
        const rr = getCI(a, 'runRemediationScript');
        t.runRemediationScript = !(rr === false || lc(rr) === 'false');
        return t;
      });
      W(); audit(L, 'Assign DeviceHealthScript', s.displayName, 'DeviceConfiguration'); return null;
    }
    if (lc(sub) === 'assignments' && method === 'GET') return list(s.assignments.map(a => asgJson(a)));
    if (lc(sub) === 'devicerunstates' && method === 'GET') {
      ev(L, 'runstates', { script: s.id });
      return list(Object.values(s.runStates || {}).map(st => ({ id: s.id + ':' + st.deviceId, detectionState: st.detectionState, remediationState: st.remediationState, lastStateUpdateDateTime: iso(st.lastStateUpdateDateTime), preRemediationDetectionScriptOutput: st.preRemediationDetectionScriptOutput, postRemediationDetectionScriptOutput: st.postRemediationDetectionScriptOutput, remediationScriptErrorOutput: st.remediationScriptErrorOutput, managedDevice: { id: st.deviceId, deviceName: st.deviceName } })));
    }
  }

  // --------------------------------------------------------- filtres d'attribution (beta)
  if (P.startsWith('devicemanagement/assignmentfilters')) {
    betaOnly('assignmentFilters');
    const id = seg[2];
    if (!id && method === 'GET') return list(applyQuery(L.filters.map(f => Object.assign({}, f, { createdDateTime: iso(f.createdDateTime) })), query));
    if (!id && method === 'POST') {
      const b = needBody(body); try { parseRule(getCI(b, 'rule')); } catch (e) { throw new GraphError(400, 'BadRequest', `Invalid filter rule: ${e.message}`); }
      const f = { id: gid('flt:' + getCI(b, 'displayName') + L.seq++), displayName: getCI(b, 'displayName'), description: getCI(b, 'description') || '', platform: getCI(b, 'platform') || 'windows10AndLater', rule: getCI(b, 'rule'), createdDateTime: L.now };
      L.filters.push(f); W(); audit(L, 'Create DeviceAndAppManagementAssignmentFilter', f.displayName, 'DeviceConfiguration'); return Object.assign({}, f, { createdDateTime: iso(f.createdDateTime) });
    }
  }

  // --------------------------------------------------------- applications
  if (P.startsWith('deviceappmanagement/mobileapps')) {
    const id = seg[2], sub = seg[3];
    if (!id && method === 'GET') return list(applyQuery(L.apps.map(a => appJson(L, a)), query));
    if (!id && method === 'POST') {
      const b = needBody(body); const t = lc(getCI(b, '@odata.type'));
      if (t === '#microsoft.graph.wingetapp') {
        const pid = getCI(b, 'packageIdentifier'); if (!pid) throw new GraphError(400, 'BadRequest', 'packageIdentifier is required for a winGetApp.');
        const a = mkApp(L, { id: gid('app:wg:' + pid + L.seq++), '@odata.type': '#microsoft.graph.winGetApp', displayName: getCI(b, 'displayName') || pid, publisher: getCI(b, 'publisher') || 'Microsoft Corporation', packageIdentifier: pid, installExperience: { runAsAccount: lc(getCI(getCI(b, 'installExperience') || {}, 'runAsAccount') || 'user') }, detect: { type: 'always' } }, []);
        a.createdDateTime = L.now; L.apps.push(a); W(); audit(L, 'Create WinGetApp', a.displayName, 'Application'); return appJson(L, a);
      }
      throw new GraphError(400, 'BadRequest', t === '#microsoft.graph.win32lobapp' ? 'Creating a win32LobApp requires uploading the .intunewin content (contentVersions, files, Azure Storage upload, commit). Use the admin center wizard or the IntuneWin32App module.' : `Unsupported @odata.type '${getCI(b, '@odata.type') || ''}'.`);
    }
    const a = id && L.apps.find(x => lc(x.id) === lc(id)); if (!a) throw nf('mobileApps', id);
    if (!sub && method === 'GET') return appJson(L, a);
    if (!sub && method === 'DELETE') { L.apps = L.apps.filter(x => x !== a); W(); return null; }
    if (lc(sub) === 'assignments' && method === 'GET') return list(a.assignments.map(x => asgJson(x, 'app')));
    if (lc(sub) === 'assignments' && method === 'POST') {
      const b = needBody(body); const intent = getCI(b, 'intent');
      if (!['required', 'available', 'uninstall', 'availableWithoutEnrollment'].includes(intent)) throw new GraphError(400, 'BadRequest', `Requested value '${intent || ''}' was not found for enum 'installIntent'.`);
      const t = readTarget(getCI(b, 'target'), a.id + intent, 'mapa:'); checkGroup(L, t); t.intent = intent;
      a.assignments = a.assignments.filter(x => x.groupId !== t.groupId); a.assignments.push(t); W(); audit(L, 'Create MobileAppAssignment', a.displayName, 'Application'); return asgJson(t, 'app');
    }
  }

  // --------------------------------------------------------- groupes
  if (P.startsWith('groups')) {
    const id = seg[1], sub = seg[2];
    if (!id) {
      if (method === 'GET') return list(applyQuery(L.groups.map(g => groupJson(L, g)), query));
      if (method === 'POST') {
        const b = needBody(body);
        for (const k of ['displayName', 'mailNickname']) if (getCI(b, k) == null || getCI(b, k) === '') throw new GraphError(400, 'Request_BadRequest', `Invalid value specified for property '${k}' of resource 'Group'.`);
        if (getCI(b, 'mailEnabled') !== false && lc(getCI(b, 'mailEnabled')) !== 'false') throw new GraphError(400, 'Request_BadRequest', 'Mail-enabled security groups cannot be created through Microsoft Graph. Set mailEnabled to false.');
        const types = getCI(b, 'groupTypes') || [];
        const dyn = [].concat(types).some(x => lc(x) === 'dynamicmembership');
        const rule = getCI(b, 'membershipRule');
        if (dyn) {
          if (!rule) throw new GraphError(400, 'Request_BadRequest', 'Property \'membershipRule\' is required for groups with dynamic membership.');
          try { const ast = parseRule(rule); if (ruleKind(ast) === 'mixed') throw new RuleError('A dynamic rule cannot mix user and device properties'); } catch (e) { throw new GraphError(400, 'Request_BadRequest', `Invalid value specified for property 'membershipRule' of resource 'Group'. ${e.message}`); }
        } else if (rule) throw new GraphError(400, 'Request_BadRequest', 'membershipRule can only be set on groups whose groupTypes contains DynamicMembership.');
        const g = { id: gid('grp:' + getCI(b, 'displayName') + L.seq++), displayName: getCI(b, 'displayName'), description: getCI(b, 'description') || null, mailEnabled: false, mailNickname: getCI(b, 'mailNickname'), securityEnabled: getCI(b, 'securityEnabled') !== false, groupTypes: dyn ? ['DynamicMembership'] : [], membershipRule: rule || null, membershipRuleProcessingState: dyn ? (getCI(b, 'membershipRuleProcessingState') || 'On') : null, members: [], createdDateTime: L.now };
        L.groups.push(g); W(); audit(L, 'Add group', g.displayName, 'GroupManagement'); refreshAutopilot(L); return groupJson(L, g);
      }
    }
    const g = L.groups.find(x => lc(x.id) === lc(id)); if (!g) throw new GraphError(404, 'Request_ResourceNotFound', `Resource '${id}' does not exist or one of its queried reference-property objects are not present.`);
    if (!sub && method === 'GET') return groupJson(L, g);
    if (!sub && method === 'PATCH') { const b = needBody(body); for (const k of ['displayName', 'description', 'membershipRule', 'membershipRuleProcessingState']) { const v = getCI(b, k); if (v !== undefined) { if (k === 'membershipRule') { try { parseRule(v); } catch (e) { throw new GraphError(400, 'Request_BadRequest', `Invalid value specified for property 'membershipRule' of resource 'Group'. ${e.message}`); } } g[k] = v; } } W(); refreshAutopilot(L); recompute(L); return null; }
    if (lc(sub) === 'members' && method === 'GET') {
      const m = groupMembers(L, g); const eds = entraDevices(L);
      return list(m.users.map(uid => { const u = L.users.find(x => x.id === uid); return { '@odata.type': '#microsoft.graph.user', id: u.id, displayName: u.displayName, userPrincipalName: u.userPrincipalName }; }).concat(m.devices.map(did => { const ed = eds.find(e => e.id === did); return Object.assign({ '@odata.type': '#microsoft.graph.device' }, entraDevJson(ed)); })));
    }
  }

  // --------------------------------------------------------- appareils Entra
  if (P.startsWith('devices')) {
    const id = seg[1];
    const all = entraDevices(L).map(entraDevJson);
    if (!id && method === 'GET') return list(applyQuery(all, query));
    const one = all.find(x => lc(x.id) === lc(id)); if (!one) throw new GraphError(404, 'Request_ResourceNotFound', `Resource '${id}' does not exist or one of its queried reference-property objects are not present.`);
    return one;
  }

  // --------------------------------------------------------- clés de récupération BitLocker
  if (P.startsWith('informationprotection/bitlocker/recoverykeys')) {
    const id = seg[3];
    if (!id) {
      if (!query.filter) throw new GraphError(400, 'BadRequest', 'Listing recovery keys requires a $filter on deviceId (deviceId eq \'<GUID>\').');
      const out = applyQuery(L.bitlocker.map(k => ({ id: k.id, createdDateTime: iso(k.createdDateTime), volumeType: k.volumeType, deviceId: k.deviceId })), query);
      ev(L, 'bl-list', { filter: query.filter, n: out.length, devices: out.map(k => k.deviceId) });
      return list(out);
    }
    const k = L.bitlocker.find(x => lc(x.id) === lc(id)); if (!k) throw new GraphError(404, 'NotFound', `BitLocker recovery key '${id}' not found.`);
    const o = { id: k.id, createdDateTime: iso(k.createdDateTime), volumeType: k.volumeType, deviceId: k.deviceId };
    if (/key/.test(lc(query.select || ''))) { o.key = k.key; ev(L, 'bl-key', { device: k.deviceId, key: k.id }); audit(L, 'Read BitLocker key', k.id, 'KeyManagement'); }
    return o;
  }

  // --------------------------------------------------------- mots de passe Windows LAPS
  if (P.startsWith('directory/devicelocalcredentials')) {
    const id = seg[2];
    const all = Object.keys(L.laps).map(k => ({ id: k, deviceName: L.laps[k].deviceName, lastBackupDateTime: iso(L.laps[k].backupDateTime), refreshDateTime: iso(L.laps[k].backupDateTime + 30 * D) }));
    if (!id) return list(applyQuery(all, query));
    const key = Object.keys(L.laps).find(k => lc(k) === lc(id));
    const e = key && L.laps[key];
    if (!e) throw new GraphError(404, 'NotFound', `Device local credential info for '${id}' was not found.`);
    const o = { id: key, deviceName: e.deviceName, lastBackupDateTime: iso(e.backupDateTime), refreshDateTime: iso(e.backupDateTime + 30 * D) };
    if (/credentials/.test(lc(query.select || ''))) {
      o.credentials = [{ accountName: e.accountName, accountSid: e.accountSid, backupDateTime: iso(e.backupDateTime), passwordBase64: b64encode(e.password) }].concat(e.history.map(h => ({ accountName: e.accountName, accountSid: e.accountSid, backupDateTime: iso(h.backupDateTime), passwordBase64: b64encode(h.password) })));
      ev(L, 'laps-read', { device: e.deviceName }); audit(L, 'Recover device local administrator password', e.deviceName, 'DeviceLocalCredential');
    }
    return o;
  }

  // --------------------------------------------------------- accès conditionnel
  if (P.startsWith('identity/conditionalaccess/policies')) {
    const id = seg[3];
    if (!id && method === 'GET') return list(applyQuery(L.ca.map(p => caJson(L, p)), query));
    if (!id && method === 'POST') {
      const b = needBody(body);
      if (!getCI(b, 'displayName')) throw new GraphError(400, 'BadRequest', 'displayName is required.');
      const p = mkCa(getCI(b, 'displayName'), getCI(b, 'state') || 'disabled', clone(getCI(b, 'conditions')) || {}, clone(getCI(b, 'grantControls')) || {});
      p.id = gid('ca:' + p.displayName + L.seq++); L.ca.push(p); W(); audit(L, 'Add conditional access policy', p.displayName, 'Policy'); return caJson(L, p);
    }
    const p = id && L.ca.find(x => lc(x.id) === lc(id)); if (!p) throw new GraphError(404, 'ResourceNotFound', `Conditional access policy '${id}' was not found.`);
    if (method === 'GET') return caJson(L, p);
    if (method === 'PATCH') {
      const b = needBody(body);
      const st = getCI(b, 'state');
      if (st !== undefined && !['enabled', 'disabled', 'enabledForReportingButNotEnforced'].includes(st)) throw new GraphError(400, 'BadRequest', `Requested value '${st}' was not found for enum 'conditionalAccessPolicyState'.`);
      const camel = (o) => { if (Array.isArray(o)) return o.map(camel); if (o && typeof o === 'object') { const r = {}; for (const k of Object.keys(o)) r[k.charAt(0).toLowerCase() + k.slice(1)] = camel(o[k]); return r; } return o; };
      const cond = getCI(b, 'conditions');
      if (cond) { const c2 = camel(clone(cond)); for (const k of Object.keys(c2)) p.conditions[k] = c2[k]; }
      const gc = getCI(b, 'grantControls'); if (gc) p.grantControls = Object.assign({ customAuthenticationFactors: [], termsOfUse: [] }, camel(clone(gc)));
      const us = (p.conditions || {}).users || {};
      if (!['includeUsers', 'includeGroups', 'includeRoles', 'includeGuestsOrExternalUsers'].some(k => (us[k] && (Array.isArray(us[k]) ? us[k].length : true)))) throw new GraphError(400, 'BadRequest', '1037: The policy contains invalid users: conditions.users must include at least one user, group or role (includeUsers, includeGroups or includeRoles). The users object sent in a PATCH replaces the existing one.');
      if (getCI(b, 'displayName')) p.displayName = getCI(b, 'displayName');
      if (st !== undefined) p.state = st;
      p.modifiedDateTime = iso(L.now); W(); audit(L, 'Update conditional access policy', p.displayName, 'Policy'); return null;
    }
  }

  // --------------------------------------------------------- journal d'audit Intune, utilisateurs
  if (P === 'devicemanagement/auditevents' && method === 'GET') {
    return list(applyQuery(L.audit.map(a => ({ id: a.id, displayName: a.activity, activity: a.activity, activityDateTime: iso(a.when), category: a.cat, actor: { userPrincipalName: a.actor }, resources: [{ displayName: a.target }], activityResult: a.result })), query));
  }
  if (P === 'users' && method === 'GET') return list(applyQuery(L.users.map(u => ({ id: u.id, displayName: u.displayName, userPrincipalName: u.userPrincipalName, department: u.department, accountEnabled: u.accountEnabled })), query));

  throw new GraphError(400, 'BadRequest', `Resource not found for the segment '${seg[seg.length - 1] || path}'.`);
}
INT.graph = graph;

// Import d'une empreinte matérielle (script Get-WindowsAutopilotInfo, CSV, ou API)
function importAutopilot(L, serial, tag, hh, upn) {
  let a = Q.ap(L, serial);
  if (!a) {
    const h = Object.values(L.hosts).find(x => lc(x.serial) === lc(serial));
    a = mkAutopilot(L, serial, tag, h ? h.manufacturer : 'HP', h ? h.model : 'EliteBook 840 G11', {});
    a.importedAt = L.now; a.hardwareHashSha = hex('hh:' + hh, 24);
    L.autopilot.push(a);
  } else a.groupTag = tag;
  if (upn) { a.userPrincipalName = upn; a.addressableUserName = upn.split('@')[0]; }
  audit(L, 'Import WindowsAutopilotDeviceIdentity', serial, 'Enrollment');
  ev(L, 'ap-import', { serial, tag });
  refreshAutopilot(L);
  return a;
}
INT.importAutopilot = importAutopilot;

// ===================================================================== opérations du centre d'administration (portail)
// Le portail appelle Graph avec le jeton de l'administrateur connecté : on réutilise le même routeur, avec tous les droits du rôle.
INT.portal = (L, method, url, body) => {
  const g = L.graph; const save = { c: g.connected, s: g.scopes };
  g.connected = true; g.scopes = INT.SCOPES_ALL.slice();
  try { L.actor = INT.ADMIN; return graph(L, method, url, body); } finally { g.connected = save.c; g.scopes = save.s; }
};
// Application Win32 (assistant du portail : le contenu .intunewin est chargé et validé par le navigateur)
INT.addWin32 = (L, o) => {
  if (!o.displayName) throw new GraphError(400, 'BadRequest', 'Le nom est obligatoire.');
  if (!o.installCommandLine) throw new GraphError(400, 'BadRequest', 'La commande d\'installation est obligatoire.');
  if (!o.uninstallCommandLine) throw new GraphError(400, 'BadRequest', 'La commande de désinstallation est obligatoire.');
  if (!o.detect) throw new GraphError(400, 'BadRequest', 'Au moins une règle de détection est obligatoire.');
  const a = mkApp(L, { id: gid('app:w32:' + o.displayName + L.seq++), '@odata.type': '#microsoft.graph.win32LobApp', displayName: o.displayName, description: o.description || '', publisher: o.publisher || '', version: o.version || '', fileName: o.fileName, setupFilePath: o.setupFilePath, installCommandLine: o.installCommandLine, uninstallCommandLine: o.uninstallCommandLine, installExperience: { runAsAccount: o.runAsAccount || 'system', deviceRestartBehavior: o.restart || 'basedOnReturnCode' }, returnCodes: o.returnCodes || defaultReturnCodes(), requirement: { arch: o.arch || 'x64', minOs: o.minOs || 'Windows11_21H2', minOsBuild: o.minOsBuild || '10.0.22000' }, detect: o.detect, realProduct: o.realProduct || null, uploadState: o.uploaded ? 'commited' : 'notUploaded' }, []);
  a.createdDateTime = L.now; a.lastModifiedDateTime = L.now;
  L.apps.push(a); L.now += 20000; audit(L, 'Create Win32LobApp', a.displayName, 'Application');
  return a;
};
INT.GUICHET = { type: 'file', path: 'C:\\Program Files\\Aurora\\Guichet\\Guichet.exe', version: '4.2.1.0' };

// ===================================================================== sérialisation
function snapshot(L) {
  const o = {};
  for (const k of Object.keys(L)) { if (k === 'R' || k === 'spec') continue; o[k] = L[k]; }
  return JSON.stringify(o);
}
function restoreInto(L, snap) {
  const o = typeof snap === 'string' ? JSON.parse(snap) : clone(snap);
  for (const k of Object.keys(o)) L[k] = o[k];
  L.R = {}; L.ev = L.ev || []; L.seen = L.seen || {}; L.ui = L.ui || {};
  return L;
}
INT.buildBase = buildBase; INT.snapshot = snapshot; INT.restoreInto = restoreInto;

// ===================================================================== aides d'inspection (labs, console)
INT.ringsOf = (L, d) => L.deviceConfigs.filter(r => targeted(L, r.assignments, d));
INT.conflicts = L => L.devices.filter(d => !d.deleted && !d.isIos && INT.ringsOf(L, d).length > 1).map(d => d.deviceName);
INT.counts = L => { const c = { total: 0, compliant: 0, noncompliant: 0, inGracePeriod: 0, unknown: 0 }; for (const d of L.devices) { if (d.deleted) continue; c.total++; c[d.complianceState] = (c[d.complianceState] || 0) + 1; } return c; };
// Évaluation simplifiée d'une connexion par l'accès conditionnel (pour la console « What If »)
INT.caEvaluate = (L, userUpn, devName, app) => {
  const u = Q.user(L, userUpn); const d = devName ? Q.dev(L, devName) : null;
  const res = [];
  for (const p of L.ca) {
    if (p.state === 'disabled') continue;
    const c = p.conditions || {}; const us = c.users || {};
    const incAll = (us.includeUsers || []).includes('All');
    const exG = (us.excludeGroups || []).some(gx => { const g = Q.grp(L, gx); return g && u && groupMembers(L, g).users.includes(u.id); });
    const exU = (us.excludeUsers || []).some(x => u && lc(x) === lc(u.id));
    if (!incAll || exG || exU) { res.push({ p, applies: false, why: exG || exU ? 'utilisateur exclu' : 'utilisateur non inclus' }); continue; }
    const apps = (c.applications || {}).includeApplications || [];
    if (!apps.includes('All') && !(apps.includes('Office365') && /office|exchange|sharepoint|teams|outlook/i.test(app || ''))) { res.push({ p, applies: false, why: 'application non ciblée' }); continue; }
    const plats = (c.platforms || {}).includePlatforms;
    if (plats && plats.length && !plats.includes('all')) { const os = d ? (d.isIos ? 'iOS' : 'windows') : 'windows'; if (!plats.map(lc).includes(lc(os))) { res.push({ p, applies: false, why: 'plateforme non ciblée' }); continue; } }
    const ctl = (p.grantControls || {}).builtInControls || [];
    let outcome = 'grant';
    if (ctl.includes('block')) outcome = 'block';
    else if (ctl.includes('compliantDevice')) outcome = d && (d.complianceState === 'compliant' || d.complianceState === 'inGracePeriod') ? 'grant' : 'block';
    else if (ctl.includes('mfa')) outcome = 'mfa';
    res.push({ p, applies: true, outcome, report: p.state === 'enabledForReportingButNotEnforced' });
  }
  return res;
};
})(typeof window !== 'undefined' ? window : globalThis);

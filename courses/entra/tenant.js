/* Uptime · Entra ID — modèle du tenant « Aurora » (sans DOM).
   État réaliste + journal d'opérations rejouable (snapshot/restore), moteur de règles d'appartenance dynamique,
   moteur d'accès conditionnel (What If + journaux de connexion), synchronisation Cloud Sync simplifiée. */
(function (G) {
'use strict';
const X = G.ENTRA = G.ENTRA || {};

// ===================================================================== utilitaires
const hash = s => { let h = 2166136261 >>> 0; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h >>> 0; };
const gid = seed => {
  let h = hash(seed) || 1, o = '';
  for (let i = 0; i < 32; i++) { h ^= h << 13; h >>>= 0; h ^= h >>> 17; h ^= h << 5; h >>>= 0; o += (h & 15).toString(16); }
  return `${o.slice(0, 8)}-${o.slice(8, 12)}-4${o.slice(13, 16)}-${'89ab'[hash(seed + '!') & 3]}${o.slice(17, 20)}-${o.slice(20, 32)}`;
};
const rng = seed => { let a = hash(seed) || 7; return () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; };
const norm = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const slug = s => norm(s).replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '');
const clone = o => JSON.parse(JSON.stringify(o));
const MIN = 60000, H = 60 * MIN, D = 24 * H;
X.util = { hash, gid, rng, norm, slug, clone, MIN, H, D };

// ===================================================================== référentiels
const DOMAIN = 'aurora-sport.fr', INITIAL = 'aurorasport.onmicrosoft.com';

const ROLE_DEFS = [
  ['62e90394-69f5-4237-9190-012177145e10', 'Administrateur général', 'Peut gérer tous les aspects de Microsoft Entra ID et des services Microsoft qui utilisent les identités Microsoft Entra.', 1],
  ['e8611ab8-c189-46e8-94e1-60213ab1f814', 'Administrateur de rôle privilégié', 'Peut gérer les attributions de rôles dans Microsoft Entra ID et tous les aspects de Privileged Identity Management.', 1],
  ['7be44c8a-adaf-4e2a-84d6-ab2649e08a13', 'Administrateur d\'authentification privilégiée', 'Peut accéder aux informations des méthodes d\'authentification de n\'importe quel utilisateur (administrateur ou non) et les réinitialiser.', 1],
  ['194ae4cb-b126-40b2-bd5b-6091b380977d', 'Administrateur de sécurité', 'Peut lire les informations et les rapports de sécurité, et gérer la configuration dans Microsoft Entra ID et Office 365.', 1],
  ['b1be1c3e-b65d-4f19-8427-f6fa0d97feb9', 'Administrateur de l\'accès conditionnel', 'Peut gérer les fonctionnalités d\'accès conditionnel.', 1],
  ['fe930be7-5e62-47db-91af-98c3a49a38b1', 'Administrateur d\'utilisateurs', 'Peut gérer tous les aspects des utilisateurs et des groupes, notamment la réinitialisation des mots de passe des administrateurs limités.', 1],
  ['c4e39bd9-1100-46d3-8c65-fb160da0071f', 'Administrateur d\'authentification', 'Peut accéder pour afficher, définir et réinitialiser les informations de méthode d\'authentification pour tout utilisateur non administrateur.', 1],
  ['0526716b-113d-4c15-b2c8-68e3c22b9f80', 'Administrateur de stratégie d\'authentification', 'Peut créer et gérer la stratégie de méthodes d\'authentification, les paramètres MFA à l\'échelle du locataire et la stratégie de protection par mot de passe.', 0],
  ['729827e3-9c14-49f7-bb1b-9608f156bbb8', 'Administrateur du support technique', 'Peut réinitialiser les mots de passe pour les non-administrateurs et les administrateurs du support technique.', 1],
  ['8ac3fc64-6eca-42ea-9e69-59f4c7b60eb2', 'Administrateur d\'identité hybride', 'Peut gérer la configuration de l\'approvisionnement cloud d\'Active Directory vers Microsoft Entra ID, Microsoft Entra Connect, l\'authentification directe (PTA), la synchronisation de hachage de mot de passe (PHS) et la fédération.', 1],
  ['9b895d92-2cd3-44c7-9d02-a6ac2d5ea5c3', 'Administrateur d\'application', 'Peut créer et gérer tous les aspects des inscriptions d\'applications et des applications d\'entreprise.', 1],
  ['158c047a-c907-4556-b7ef-446551a6b5f7', 'Administrateur d\'applications cloud', 'Peut créer et gérer tous les aspects des inscriptions d\'applications et des applications d\'entreprise, à l\'exception du proxy d\'application.', 1],
  ['fdd7a751-b60b-444a-984c-02652fe8fa1c', 'Administrateur de groupes', 'Les membres de ce rôle peuvent créer/gérer des groupes, créer/gérer des paramètres de groupes tels que des stratégies de nommage et d\'expiration.', 0],
  ['f2ef992c-3afb-46b9-b7cf-a126ee74c451', 'Lecteur général', 'Peut lire tout ce qu\'un administrateur général peut lire, mais ne peut rien mettre à jour.', 1],
  ['5d6b6bb7-de71-4623-b4af-96380a352509', 'Lecteur de sécurité', 'Peut lire les informations et les rapports de sécurité dans Microsoft Entra ID et Office 365.', 1],
  ['4a5d8f65-41da-4de4-8968-e035b65339cf', 'Lecteur de rapports', 'Peut lire les rapports d\'activité de connexion et d\'audit.', 0],
  ['3a2c62db-5318-420d-8d74-23affee5d9d5', 'Administrateur Intune', 'Peut gérer tous les aspects du produit Intune.', 1],
  ['29232cdf-9323-42fd-ade2-1d097af3e4de', 'Administrateur Exchange', 'Peut gérer tous les aspects du produit Exchange.', 0],
  ['4d6ac14f-3453-41d0-bef9-a3e0c569773a', 'Administrateur de licence', 'Peut gérer les attributions de produit et de licence sur les utilisateurs et les groupes.', 0],
].map(([id, name, desc, priv]) => ({ id, name, desc, priv: !!priv, builtIn: true }));
const ROLE_EN = { '62e90394-69f5-4237-9190-012177145e10': 'Global Administrator', 'e8611ab8-c189-46e8-94e1-60213ab1f814': 'Privileged Role Administrator', '7be44c8a-adaf-4e2a-84d6-ab2649e08a13': 'Privileged Authentication Administrator', '194ae4cb-b126-40b2-bd5b-6091b380977d': 'Security Administrator', 'b1be1c3e-b65d-4f19-8427-f6fa0d97feb9': 'Conditional Access Administrator', 'fe930be7-5e62-47db-91af-98c3a49a38b1': 'User Administrator', 'c4e39bd9-1100-46d3-8c65-fb160da0071f': 'Authentication Administrator', '0526716b-113d-4c15-b2c8-68e3c22b9f80': 'Authentication Policy Administrator', '729827e3-9c14-49f7-bb1b-9608f156bbb8': 'Helpdesk Administrator', '8ac3fc64-6eca-42ea-9e69-59f4c7b60eb2': 'Hybrid Identity Administrator', '9b895d92-2cd3-44c7-9d02-a6ac2d5ea5c3': 'Application Administrator', '158c047a-c907-4556-b7ef-446551a6b5f7': 'Cloud Application Administrator', 'fdd7a751-b60b-444a-984c-02652fe8fa1c': 'Groups Administrator', 'f2ef992c-3afb-46b9-b7cf-a126ee74c451': 'Global Reader', '5d6b6bb7-de71-4623-b4af-96380a352509': 'Security Reader', '4a5d8f65-41da-4de4-8968-e035b65339cf': 'Reports Reader', '3a2c62db-5318-420d-8d74-23affee5d9d5': 'Intune Administrator', '29232cdf-9323-42fd-ade2-1d097af3e4de': 'Exchange Administrator', '4d6ac14f-3453-41d0-bef9-a3e0c569773a': 'License Administrator' };
ROLE_DEFS.forEach(r => { r.en = ROLE_EN[r.id]; });
const RID = n => (ROLE_DEFS.find(r => r.id === n || r.name === n || norm(r.name) === norm(n) || norm(r.en) === norm(n)) || {}).id;
const GA = ROLE_DEFS[0].id;

// Ressources cibles (applications) connues du moteur CA
const APPS = [
  { key: 'O365', name: 'Office 365', appId: 'Office365', group: true, ms: true },
  { key: 'EXO', name: 'Office 365 Exchange Online', appId: '00000002-0000-0ff1-ce00-000000000000', in: ['O365'], ms: true },
  { key: 'SPO', name: 'Office 365 SharePoint Online', appId: '00000003-0000-0ff1-ce00-000000000000', in: ['O365'], ms: true },
  { key: 'TEAMS', name: 'Microsoft Teams Services', appId: 'cc15fd57-2c6c-4117-a88c-83b1d56b4bbe', in: ['O365'], ms: true },
  { key: 'ADMIN', name: 'Portails d\'administration Microsoft', appId: 'MicrosoftAdminPortals', group: true, ms: true },
  { key: 'AZURE', name: 'Windows Azure Service Management API', appId: '797f4846-ba00-4fd7-ba43-dac1f8f63013', ms: true },
  { key: 'GRAPHCLI', name: 'Microsoft Graph Command Line Tools', appId: '14d82eec-204b-4c2f-b7e8-296a70dab67e', ms: true },
  { key: 'MYAPPS', name: 'Mes applications', appId: '2793995e-0a7d-40d7-bd35-6968ba142197', ms: true },
  { key: 'INTUNE', name: 'Microsoft Intune', appId: '0000000a-0000-0000-c000-000000000000', ms: true },
  { key: 'INTUNEENR', name: 'Microsoft Intune Enrollment', appId: 'd4ebce55-015a-49b5-a083-c84d1797ae8c', ms: true },
];
// Applications « vues » dans les journaux : nom affiché → ressources CA concernées
const CLIENT_APPS = {
  'Outlook': { app: 'Office 365 Exchange Online', res: ['EXO'] },
  'SharePoint': { app: 'Office 365 SharePoint Online', res: ['SPO'] },
  'Teams': { app: 'Microsoft Teams', res: ['TEAMS'] },
  'EntraAdmin': { app: 'Centre d\'administration Microsoft Entra', res: ['ADMIN'] },
  'AzurePortal': { app: 'Portail Azure', res: ['ADMIN', 'AZURE'] },
  'GraphCLI': { app: 'Microsoft Graph Command Line Tools', res: ['GRAPHCLI'] },
  'MyApps': { app: 'Mes applications', res: ['MYAPPS'] },
};
X.APPS = APPS; X.CLIENT_APPS = CLIENT_APPS; X.ROLE_DEFS = ROLE_DEFS; X.RID = RID; X.GA = GA; X.DOMAIN = DOMAIN; X.INITIAL = INITIAL;

X.PLATFORMS = [['android', 'Android'], ['iOS', 'iOS'], ['windows', 'Windows'], ['macOS', 'macOS'], ['linux', 'Linux'], ['windowsPhone', 'Windows Phone']];
X.CLIENTS = [['browser', 'Navigateur'], ['mobileDesktop', 'Applications mobiles et clients de bureau'], ['eas', 'Clients Exchange ActiveSync'], ['other', 'Autres clients']];
X.COUNTRIES = { FR: 'France', ES: 'Espagne', BE: 'Belgique', CH: 'Suisse', DE: 'Allemagne', IT: 'Italie', GB: 'Royaume-Uni', US: 'États-Unis', MA: 'Maroc', NL: 'Pays-Bas', RU: 'Russie', CN: 'Chine', NG: 'Nigeria', BR: 'Brésil' };

// Méthodes d'authentification (stratégie) — ordre et libellés du portail
X.METHODS = [
  ['fido2', 'Clé d\'accès (FIDO2)'], ['authenticator', 'Microsoft Authenticator'], ['sms', 'SMS'], ['tap', 'Passe d\'accès temporaire'],
  ['hwoath', 'Jetons OATH matériels'], ['swoath', 'Jetons OATH logiciels tiers'], ['voice', 'Appel vocal'], ['email', 'OTP par e-mail'],
  ['cba', 'Authentification basée sur les certificats'], ['qr', 'Code QR'],
];
X.METHOD_LABEL = Object.fromEntries(X.METHODS);
X.USER_METHOD_LABEL = { password: 'Mot de passe', authenticator: 'Microsoft Authenticator', sms: 'Téléphone', voice: 'Téléphone (appel)', fido2: 'Clé d\'accès (FIDO2)', whfb: 'Windows Hello Entreprise', tap: 'Passe d\'accès temporaire', swoath: 'Jeton OATH logiciel', hwoath: 'Jeton OATH matériel', email: 'E-mail', cba: 'Certificat' };

// Forces d'authentification intégrées (combinaisons simplifiées en types de méthodes)
X.STRENGTHS = [
  { id: '00000000-0000-0000-0000-000000000002', name: 'Authentification multifacteur', builtIn: true, desc: 'Combinaisons de méthodes qui satisfont une authentification forte, comme un mot de passe + SMS.', ok: ['fido2', 'whfb', 'cba', 'authenticator', 'sms', 'voice', 'swoath', 'hwoath', 'tap'] },
  { id: '00000000-0000-0000-0000-000000000003', name: 'MFA sans mot de passe', builtIn: true, desc: 'Méthodes sans mot de passe qui satisfont une authentification forte, comme la connexion par téléphone Microsoft Authenticator.', ok: ['fido2', 'whfb', 'cba', 'authenticator'] },
  { id: '00000000-0000-0000-0000-000000000004', name: 'MFA résistante à l\'hameçonnage', builtIn: true, desc: 'Méthodes sans mot de passe et résistantes à l\'hameçonnage pour une authentification la plus forte, comme une clé d\'accès (FIDO2).', ok: ['fido2', 'whfb', 'cba'] },
];
X.PHISH = X.STRENGTHS[2].id; X.MFA_STR = X.STRENGTHS[0].id;
const MFA_TYPES = ['fido2', 'whfb', 'cba', 'authenticator', 'sms', 'voice', 'swoath', 'hwoath', 'tap'];

// Galerie (applications d'entreprise)
X.GALLERY = [
  { id: 'gp', name: 'Palo Alto Networks - GlobalProtect', pub: 'Palo Alto Networks', sso: ['saml'], cat: 'Sécurité', color: '#fa582d' },
  { id: 'pafw', name: 'Palo Alto Networks - Admin UI', pub: 'Palo Alto Networks', sso: ['saml'], cat: 'Sécurité', color: '#fa582d' },
  { id: 'snow', name: 'ServiceNow', pub: 'ServiceNow', sso: ['saml'], cat: 'Informatique', color: '#62d84e' },
  { id: 'zoom', name: 'Zoom', pub: 'Zoom Video Communications', sso: ['saml'], cat: 'Collaboration', color: '#2d8cff' },
  { id: 'adobe', name: 'Adobe Creative Cloud', pub: 'Adobe', sso: ['saml'], cat: 'Création', color: '#eb1000' },
  { id: 'sf', name: 'Salesforce', pub: 'Salesforce', sso: ['saml'], cat: 'Ventes', color: '#00a1e0' },
  { id: 'aws', name: 'AWS IAM Identity Center', pub: 'Amazon Web Services', sso: ['saml'], cat: 'Cloud', color: '#ff9900' },
  { id: 'github', name: 'GitHub Enterprise Cloud - Enterprise Account', pub: 'GitHub', sso: ['saml'], cat: 'Développement', color: '#24292f' },
  { id: 'slack', name: 'Slack', pub: 'Slack', sso: ['saml'], cat: 'Collaboration', color: '#4a154b' },
  { id: 'docusign', name: 'DocuSign', pub: 'DocuSign', sso: ['saml'], cat: 'Productivité', color: '#ffcc22' },
  { id: 'lucca', name: 'Lucca', pub: 'Lucca', sso: ['saml'], cat: 'Ressources humaines', color: '#4b60e4' },
  { id: 'fortinet', name: 'FortiGate SSL VPN', pub: 'Fortinet', sso: ['saml'], cat: 'Sécurité', color: '#da291c' },
];

// ===================================================================== données de base
const FIRST = ['Lucas', 'Emma', 'Hugo', 'Léa', 'Louis', 'Chloé', 'Gabriel', 'Manon', 'Arthur', 'Camille', 'Jules', 'Inès', 'Adam', 'Sarah', 'Raphaël', 'Jade', 'Nathan', 'Louise', 'Théo', 'Zoé', 'Tom', 'Alice', 'Paul', 'Lina', 'Maxime', 'Clara', 'Antoine', 'Juliette', 'Baptiste', 'Anaïs', 'Mathis', 'Laura', 'Romain', 'Pauline', 'Nicolas', 'Mathilde', 'Alexandre', 'Océane', 'Julien', 'Margaux', 'Thomas', 'Élodie', 'Kevin', 'Charlotte', 'Yanis', 'Lucie', 'Mehdi', 'Amandine', 'Sofiane', 'Nadia', 'Bruno', 'Sylvie', 'Éric', 'Isabelle', 'Patrick', 'Nathalie', 'Olivier', 'Sandrine', 'Karim', 'Aïcha', 'Vincent', 'Céline', 'Damien', 'Audrey', 'Florian', 'Marine', 'Quentin', 'Émilie', 'Sébastien', 'Hélène'];
const LAST = ['Martin', 'Bernard', 'Thomas', 'Petit', 'Robert', 'Richard', 'Durand', 'Dubois', 'Moreau', 'Laurent', 'Simon', 'Michel', 'Lefebvre', 'Leroy', 'Roux', 'David', 'Bertrand', 'Morel', 'Fournier', 'Girard', 'Bonnet', 'Dupont', 'Lambert', 'Fontaine', 'Rousseau', 'Vincent', 'Muller', 'Lefèvre', 'Faure', 'André', 'Mercier', 'Blanc', 'Guérin', 'Boyer', 'Garnier', 'Chevalier', 'François', 'Legrand', 'Gauthier', 'Garcia', 'Perrin', 'Robin', 'Clément', 'Morin', 'Nicolas', 'Henry', 'Roussel', 'Mathieu', 'Gautier', 'Masson', 'Marchand', 'Duval', 'Denis', 'Dumont', 'Marie', 'Lemaire', 'Noël', 'Meyer', 'Dufour', 'Meunier', 'Brun', 'Blanchard', 'Giraud', 'Joly', 'Rivière', 'Lucas', 'Brunet', 'Gaillard', 'Barbier', 'Arnaud', 'Haddad', 'Benali', 'Nguyen', 'Ziani', 'Da Silva', 'Lopez', 'Fernandez', 'Kaya', 'Diallo', 'Rossi'];
const DEPTS = [
  ['Ventes', 82, ['Commercial', 'Commerciale', 'Chargé de clientèle', 'Responsable grands comptes', 'Assistante commerciale']],
  ['Logistique', 70, ['Préparateur de commandes', 'Cariste', 'Chef d\'équipe logistique', 'Gestionnaire de stock', 'Responsable transport']],
  ['Production', 66, ['Technicien de production', 'Opérateur', 'Chef d\'atelier', 'Responsable qualité', 'Technicienne méthodes']],
  ['Service client', 54, ['Conseiller client', 'Conseillère client', 'Superviseur service client', 'Chargée SAV']],
  ['Marketing', 30, ['Chef de produit', 'Chargée de communication', 'Responsable digital', 'Graphiste', 'Community manager']],
  ['Finance', 24, ['Comptable', 'Contrôleur de gestion', 'Assistante comptable', 'Responsable paie']],
  ['Achats', 13, ['Acheteur', 'Acheteuse', 'Approvisionneur']],
  ['Ressources humaines', 15, ['Chargée de recrutement', 'Gestionnaire RH', 'Responsable formation']],
  ['Informatique', 9, ['Technicien support', 'Administrateur systèmes', 'Chef de projet informatique', 'Développeur']],
  ['Juridique', 5, ['Juriste', 'Responsable juridique']],
  ['Direction', 7, ['Directeur commercial', 'Directrice financière', 'Directeur des opérations', 'Assistante de direction']],
];

function baseUser(L, o) {
  const id = o.id || gid('user:' + o.upn);
  return Object.assign({
    id, upn: o.upn, displayName: o.displayName, givenName: '', surname: '', mailNickname: o.upn.split('@')[0], mail: o.upn,
    department: '', jobTitle: '', office: '', city: '', country: 'France', usageLocation: 'FR', companyName: 'Aurora', employeeId: '',
    enabled: true, userType: 'Member', source: 'cloud', created: L.t0 - 400 * D, lastSignIn: L.t0 - 2 * H, licenses: ['M365_E3'],
    methods: [{ id: gid(id + 'pwd'), type: 'password', created: L.t0 - 400 * D }], manager: null, pwdChanged: L.t0 - 60 * D, deleted: false, ext: null,
  }, o, { id });
}
function addMethod(u, type, extra = {}, when) {
  u.methods.push(Object.assign({ id: gid(u.id + type + u.methods.length), type, created: when || u.created + 3 * D }, extra));
}

function buildBase(L) {
  const R = rng('aurora-base'), pick = a => a[Math.floor(R() * a.length)];
  const users = L.users = [];
  const used = new Set();
  const mk = (o) => { const u = baseUser(L, o); users.push(u); used.add(u.upn); return u; };
  // ---------- comptes nommés
  const named = [
    { upn: `quentin.lemaire@${DOMAIN}`, displayName: 'Quentin Lemaire', givenName: 'Quentin', surname: 'Lemaire', department: 'Informatique', jobTitle: 'Administrateur réseau', city: 'Paris', office: 'Paris - Siège', source: 'ad', employeeId: 'E10422' },
    { upn: `adm-quentin@${DOMAIN}`, displayName: 'ADM Quentin Lemaire', givenName: 'Quentin', surname: 'Lemaire', department: 'Informatique', jobTitle: 'Compte d\'administration', city: 'Paris', licenses: [], admin: true },
    { upn: `marion.chevalier@${DOMAIN}`, displayName: 'Marion Chevalier', givenName: 'Marion', surname: 'Chevalier', department: 'Informatique', jobTitle: 'Responsable sécurité SI', city: 'Paris', office: 'Paris - Siège', source: 'ad', employeeId: 'E10377' },
    { upn: `adm-marion@${DOMAIN}`, displayName: 'ADM Marion Chevalier', givenName: 'Marion', surname: 'Chevalier', department: 'Informatique', jobTitle: 'Compte d\'administration', city: 'Paris', licenses: [], admin: true },
    { upn: `julien.petit@${DOMAIN}`, displayName: 'Julien Petit', givenName: 'Julien', surname: 'Petit', department: 'Informatique', jobTitle: 'Technicien support', city: 'Lyon', office: 'Lyon - Agence', source: 'ad', employeeId: 'E10511' },
    { upn: `adm-julien@${DOMAIN}`, displayName: 'ADM Julien Petit', givenName: 'Julien', surname: 'Petit', department: 'Informatique', jobTitle: 'Compte d\'administration', city: 'Lyon', licenses: [], admin: true },
    { upn: `karim.haddad@${DOMAIN}`, displayName: 'Karim Haddad', givenName: 'Karim', surname: 'Haddad', department: 'Direction', jobTitle: 'Directeur des systèmes d\'information', city: 'Paris', office: 'Paris - Siège', source: 'ad', employeeId: 'E10023' },
    { upn: `sarah.lambert@${DOMAIN}`, displayName: 'Sarah Lambert', givenName: 'Sarah', surname: 'Lambert', department: 'Ventes', jobTitle: 'Responsable grands comptes', city: 'Paris', office: 'Paris - Siège', source: 'ad', employeeId: 'E10288' },
    { upn: `hugo.bernard@${DOMAIN}`, displayName: 'Hugo Bernard', givenName: 'Hugo', surname: 'Bernard', department: 'Logistique', jobTitle: 'Chef d\'équipe logistique', city: 'Lyon', office: 'Lyon - Agence', source: 'ad', employeeId: 'E10601' },
    { upn: `camille.dubois@${DOMAIN}`, displayName: 'Camille Dubois', givenName: 'Camille', surname: 'Dubois', department: 'Marketing', jobTitle: 'Chargée de communication', city: 'Paris', office: 'Paris - Siège', source: 'ad', employeeId: 'E10655' },
    { upn: `lea.fontaine@${DOMAIN}`, displayName: 'Léa Fontaine', givenName: 'Léa', surname: 'Fontaine', department: 'Ressources humaines', jobTitle: 'Responsable RH', city: 'Paris', office: 'Paris - Siège', source: 'ad', employeeId: 'E10140' },
    { upn: `paul.mercier@${DOMAIN}`, displayName: 'Paul Mercier', givenName: 'Paul', surname: 'Mercier', department: 'Achats', jobTitle: 'Acheteur', city: 'Lyon', office: 'Lyon - Agence', source: 'cloud', lastSignIn: L.t0 - 187 * D, employeeId: 'E10702' },
    { upn: `emma.laurent@${DOMAIN}`, displayName: 'Emma Laurent', givenName: 'Emma', surname: 'Laurent', department: 'Marketing', jobTitle: 'Stagiaire marketing', city: 'Paris', source: 'cloud', lastSignIn: L.t0 - 124 * D, employeeId: 'S2026-07' },
    { upn: `gerard.blanc@${DOMAIN}`, displayName: 'Gérard Blanc', givenName: 'Gérard', surname: 'Blanc', department: 'Production', jobTitle: 'Chef d\'atelier', city: 'Lyon', office: 'Lyon - Agence', source: 'ad', employeeId: 'E10091' },
    { upn: `nadia.ziani@${DOMAIN}`, displayName: 'Nadia Ziani', givenName: 'Nadia', surname: 'Ziani', department: 'Service client', jobTitle: 'Conseillère client', city: 'Lyon', office: 'Lyon - Agence', source: 'ad', employeeId: 'E10733' },
    { upn: `olivier.masson@${DOMAIN}`, displayName: 'Olivier Masson', givenName: 'Olivier', surname: 'Masson', department: 'Logistique', jobTitle: 'Cariste', city: 'Lyon', office: 'Lyon - Agence', source: 'ad', employeeId: 'E10745' },
    { upn: `svc-backup@${DOMAIN}`, displayName: 'svc-backup', department: '', jobTitle: 'Compte de service sauvegarde M365', licenses: [], companyName: '', svc: true },
    { upn: `bg-urgence-01@${INITIAL}`, displayName: 'Accès d\'urgence 01', jobTitle: 'Compte d\'accès d\'urgence', licenses: [], companyName: '', breakglass: true, lastSignIn: L.t0 - 33 * D },
    { upn: `bg-urgence-02@${INITIAL}`, displayName: 'Accès d\'urgence 02', jobTitle: 'Compte d\'accès d\'urgence', licenses: [], companyName: '', breakglass: true, lastSignIn: L.t0 - 33 * D },
    { upn: `thomas.girard_infogerance-alpes.fr#EXT#@${INITIAL}`, displayName: 'Thomas Girard (Infogérance Alpes)', givenName: 'Thomas', surname: 'Girard', mail: 'thomas.girard@infogerance-alpes.fr', userType: 'Guest', jobTitle: 'Consultant', companyName: 'Infogérance Alpes', licenses: [], lastSignIn: L.t0 - 96 * D, ext: 'infogerance-alpes.fr' },
    { upn: `ines.morel_studio-kairos.fr#EXT#@${INITIAL}`, displayName: 'Inès Morel (Studio Kairos)', givenName: 'Inès', surname: 'Morel', mail: 'ines.morel@studio-kairos.fr', userType: 'Guest', jobTitle: 'Directrice artistique', companyName: 'Studio Kairos', licenses: [], lastSignIn: L.t0 - 9 * D, ext: 'studio-kairos.fr' },
  ];
  for (const n of named) {
    const u = mk(Object.assign({ created: L.t0 - (300 + Math.floor(R() * 900)) * D }, n));
    if (n.breakglass) { addMethod(u, 'fido2', { model: 'YubiKey 5 NFC', aaguid: 'fa2b99dc-9e39-4257-8f92-4a30d23c4118', kind: 'device-bound' }); u.created = L.t0 - 500 * D; }
    else if (n.svc) { /* mot de passe seul */ }
    else if (n.userType === 'Guest') { addMethod(u, 'authenticator', { device: 'iPhone 15' }); }
    else if (['gerard.blanc', 'nadia.ziani', 'olivier.masson'].includes(u.mailNickname)) { /* aucune MFA */ if (u.mailNickname === 'nadia.ziani') addMethod(u, 'sms', { phone: '+33 6•••••• 41' }); }
    else { addMethod(u, 'authenticator', { device: pick(['iPhone 14', 'iPhone 15', 'iPhone 16', 'Galaxy S24', 'Pixel 8', 'Galaxy A55']) }); addMethod(u, 'sms', { phone: '+33 6•••••• ' + (10 + Math.floor(R() * 89)) }); }
  }
  const U = up => users.find(u => u.upn.startsWith(up));
  addMethod(U('adm-quentin'), 'fido2', { model: 'YubiKey 5C NFC', aaguid: 'ee882879-721c-4913-9775-3dfcce97072a', kind: 'device-bound' });
  addMethod(U('quentin.lemaire'), 'whfb', { device: 'AUR-LT-0142' });
  // ---------- population générée (≈ 400 comptes au total)
  for (const [dept, n, jobs] of DEPTS) {
    for (let i = 0; i < n; i++) {
      const f = pick(FIRST), l = pick(LAST); let base = slug(f) + '.' + slug(l), upn = `${base}@${DOMAIN}`, k = 2;
      while (used.has(upn)) upn = `${base}${k++}@${DOMAIN}`;
      const city = R() < 0.62 ? 'Paris' : 'Lyon';
      const u = mk({ upn, displayName: `${f} ${l}`, givenName: f, surname: l, department: dept, jobTitle: pick(jobs), city, office: city === 'Paris' ? 'Paris - Siège' : 'Lyon - Agence', source: R() < 0.97 ? 'ad' : 'cloud', created: L.t0 - Math.floor(30 + R() * 1800) * D, lastSignIn: L.t0 - Math.floor(R() * 72) * H - Math.floor(R() * 50) * MIN, employeeId: 'E' + (11000 + users.length) });
      const r = R();
      if (r < 0.84) { addMethod(u, 'authenticator', { device: pick(['iPhone 13', 'iPhone 14', 'iPhone 15', 'Galaxy S23', 'Galaxy A54', 'Pixel 7', 'Redmi Note 13']) }); if (R() < 0.7) addMethod(u, 'sms', { phone: '+33 6•••••• ' + (10 + Math.floor(R() * 89)) }); }
      else if (r < 0.94) addMethod(u, 'sms', { phone: '+33 7•••••• ' + (10 + Math.floor(R() * 89)) });
    }
  }
  // ---------- groupes
  L.groups = [];
  const grp = (o) => { const g = Object.assign({ id: gid('group:' + o.name), desc: '', type: 'security', membership: 'assigned', rule: '', members: [], owners: [], source: 'cloud', roleAssignable: false, created: L.t0 - 300 * D, mail: '', kind: 'user', processing: 'Mise à jour terminée' }, o); L.groups.push(g); return g; };
  const ids = pref => users.filter(u => pref(u)).map(u => u.id);
  grp({ name: 'GRP-Tous-Employes', desc: 'Tous les employés actifs (dynamique)', membership: 'dynamic', rule: '(user.userType -eq "Member") -and (user.accountEnabled -eq true) -and (user.companyName -eq "Aurora")' });
  grp({ name: 'GRP-Ventes', desc: 'Service commercial', membership: 'dynamic', rule: 'user.department -eq "Ventes"' });
  grp({ name: 'GRP-Logistique', desc: 'Entrepôt et transport', membership: 'dynamic', rule: 'user.department -eq "Logistique"' });
  grp({ name: 'GRP-Site-Lyon', desc: 'Personnel de l\'agence de Lyon', membership: 'dynamic', rule: 'user.city -eq "Lyon"' });
  grp({ name: 'GRP-Informatique', desc: 'Équipe informatique (synchronisé depuis l\'AD)', source: 'ad', members: ids(u => u.department === 'Informatique' && u.source === 'ad') });
  grp({ name: 'GRP-VPN-Utilisateurs', desc: 'Accès VPN GlobalProtect (synchronisé depuis l\'AD)', source: 'ad', members: ids(u => u.source === 'ad' && ['Ventes', 'Direction', 'Informatique', 'Finance', 'Marketing'].includes(u.department)) });
  grp({ name: 'GRP-Admins-IT', desc: 'Comptes d\'administration du service informatique', roleAssignable: true, members: ids(u => u.admin) });
  grp({ name: 'GRP-BreakGlass', desc: 'Comptes d\'accès d\'urgence — à exclure de TOUTES les stratégies d\'accès conditionnel', roleAssignable: true, members: ids(u => u.breakglass) });
  grp({ name: 'GRP-CA-Exception-Voyage', desc: 'Exception temporaire au blocage géographique (déplacements professionnels, 30 jours max)' });
  grp({ name: 'Aurora - Communication', desc: 'Groupe Microsoft 365 de l\'équipe communication', type: 'm365', mail: `communication@${DOMAIN}`, members: ids(u => u.department === 'Marketing').slice(0, 12) });
  grp({ name: 'GRP-PC-Entra-Windows', desc: 'Postes Windows joints à Microsoft Entra (Autopilot)', membership: 'dynamic', kind: 'device', rule: '(device.deviceOSType -eq "Windows") -and (device.deviceTrustType -eq "AzureAD")' });
  for (const g of L.groups) g.owners = [U('adm-quentin').id];
  // ---------- rôles (état « sain » de référence ; les missions le dégradent)
  L.assign = [];
  const asg = (role, upn, type = 'active', extra = {}) => { const u = U(upn); L.assign.push(Object.assign({ id: gid('asg:' + role + u.id + type), roleId: RID(role), principalId: u.id, type, scope: '/', start: L.t0 - 200 * D, end: null, via: 'direct' }, extra)); };
  asg('Administrateur général', 'adm-quentin'); asg('Administrateur général', 'bg-urgence-01'); asg('Administrateur général', 'bg-urgence-02');
  asg('Administrateur de l\'accès conditionnel', 'adm-marion'); asg('Administrateur de sécurité', 'adm-marion');
  asg('Administrateur du support technique', 'adm-julien'); asg('Lecteur général', 'karim.haddad');
  // ---------- licences
  L.skus = [
    { id: 'M365_E3', sku: 'SPE_E3', name: 'Microsoft 365 E3', total: 420, includes: ['Microsoft Entra ID P1', 'Exchange Online (Plan 2)', 'SharePoint Online (Plan 2)', 'Microsoft Intune Plan 1', 'Microsoft 365 Apps for enterprise', 'Microsoft Teams'] },
    { id: 'P2_TRIAL', sku: 'AAD_PREMIUM_P2', name: 'Microsoft Entra ID P2 (essai)', total: 0, trial: true, includes: ['Privileged Identity Management', 'ID Protection (risque)', 'Révisions d\'accès'] },
  ];
  // ---------- stratégie de méthodes d'authentification
  L.authm = {
    migration: 'inprogress',
    methods: {
      fido2: { enabled: false, inc: [{ t: 'all' }], exc: [], selfService: true, attestation: false, keyRestrict: false, aaguids: [], restrictMode: 'allow', types: ['device-bound', 'synced'] },
      authenticator: { enabled: true, inc: [{ t: 'all' }], exc: [], mode: 'any', numberMatch: true, showApp: 'enabled', showLocation: 'enabled', otp: true },
      sms: { enabled: true, inc: [{ t: 'all' }], exc: [], signIn: false },
      tap: { enabled: false, inc: [{ t: 'all' }], exc: [], minLife: 60, maxLife: 480, defLife: 60, length: 8, oneTime: false },
      hwoath: { enabled: false, inc: [{ t: 'all' }], exc: [] },
      swoath: { enabled: false, inc: [{ t: 'all' }], exc: [] },
      voice: { enabled: false, inc: [{ t: 'all' }], exc: [], office: false },
      email: { enabled: true, inc: [{ t: 'all' }], exc: [], external: 'default' },
      cba: { enabled: false, inc: [{ t: 'all' }], exc: [] },
      qr: { enabled: false, inc: [{ t: 'all' }], exc: [] },
    },
    campaign: { state: 'microsoftManaged', snooze: 3 },
    customStrengths: [],
  };
  // ---------- emplacements nommés
  L.locs = [
    { id: gid('loc:paris'), name: 'Siège Paris', type: 'ip', ranges: ['203.0.113.0/27'], trusted: true, created: L.t0 - 280 * D },
    { id: gid('loc:lyon'), name: 'Agence Lyon', type: 'ip', ranges: ['198.51.100.0/28'], trusted: true, created: L.t0 - 280 * D },
    { id: gid('loc:pays'), name: 'Pays autorisés', type: 'country', countries: ['FR'], unknown: false, created: L.t0 - 250 * D },
  ];
  // ---------- applications d'entreprise / inscriptions
  L.apps = [];
  const app = o => { const a = Object.assign({ id: gid('sp:' + o.name), appId: gid('app:' + o.name), sso: 'none', assignReq: false, visible: true, assigned: [], owners: [], created: L.t0 - 200 * D, saml: null, enabled: true, kind: 'gallery', publisher: '', homepage: '', certExp: null, perms: [] }, o); L.apps.push(a); return a; };
  const G_ = n => L.groups.find(g => g.name === n);
  app({ name: 'Palo Alto Networks - GlobalProtect', gallery: 'gp', publisher: 'Palo Alto Networks', sso: 'saml', assignReq: true, assigned: [{ id: G_('GRP-VPN-Utilisateurs').id, role: 'Accès par défaut' }], saml: { entityId: 'https://vpn.aurora-sport.fr:443/SAML20/SP', replyUrl: 'https://vpn.aurora-sport.fr/SAML20/SP/ACS', signOn: 'https://vpn.aurora-sport.fr', relay: '', logout: '', claim: 'user.userprincipalname' }, certExp: L.t0 + 412 * D, homepage: 'https://vpn.aurora-sport.fr', created: L.t0 - 340 * D, color: '#fa582d' });
  app({ name: 'ServiceNow', gallery: 'snow', publisher: 'ServiceNow', sso: 'saml', assignReq: true, assigned: [{ id: G_('GRP-Informatique').id, role: 'User' }], saml: { entityId: 'https://aurora.service-now.com', replyUrl: 'https://aurora.service-now.com/navpage.do', signOn: 'https://aurora.service-now.com/login_with_sso.do?glide_sso_id=7d2e', relay: '', logout: '', claim: 'user.userprincipalname' }, certExp: L.t0 + 96 * D, homepage: 'https://aurora.service-now.com', color: '#62d84e' });
  app({ name: 'Zoom', gallery: 'zoom', publisher: 'Zoom Video Communications', sso: 'saml', assignReq: false, saml: { entityId: 'aurora.zoom.us', replyUrl: 'https://aurora.zoom.us/saml/SSO', signOn: 'https://aurora.zoom.us', relay: '', logout: '', claim: 'user.mail' }, certExp: L.t0 + 22 * D, homepage: 'https://aurora.zoom.us', color: '#2d8cff' });
  app({ name: 'Aurora Intranet', kind: 'own', publisher: 'Aurora', sso: 'oidc', assignReq: false, homepage: 'https://intranet.aurora-sport.fr', color: '#00a862' });
  app({ name: 'Microsoft Graph Command Line Tools', kind: 'ms', appId: '14d82eec-204b-4c2f-b7e8-296a70dab67e', publisher: 'Microsoft Corporation', sso: 'oidc', homepage: '', color: '#0078d4', perms: ['User.Read', 'openid', 'profile', 'offline_access'] });
  L.appRegs = [
    { id: gid('appreg:intranet'), appId: L.apps.find(a => a.name === 'Aurora Intranet').appId, name: 'Aurora Intranet', audience: 'single', redirects: [{ p: 'web', uri: 'https://intranet.aurora-sport.fr/signin-oidc' }], secrets: [{ id: gid('sec1'), desc: 'prod-2026', exp: L.t0 + 140 * D, hint: 'Qx8~' }], perms: [{ api: 'Microsoft Graph', perm: 'User.Read', type: 'Déléguée', consent: true }], created: L.t0 - 410 * D, owners: [] },
    { id: gid('appreg:backup'), appId: gid('app:backup-m365'), name: 'Sauvegarde M365 (Veeam)', audience: 'single', redirects: [], secrets: [{ id: gid('sec2'), desc: 'veeam', exp: L.t0 + 12 * D, hint: 'mT4~' }], perms: [{ api: 'Microsoft Graph', perm: 'Sites.Read.All', type: 'Application', consent: true }, { api: 'Microsoft Graph', perm: 'Mail.Read', type: 'Application', consent: true }], created: L.t0 - 220 * D, owners: [] },
  ];
  // ---------- appareils
  L.devices = [];
  const R2 = rng('aurora-devices'); let pcN = 100, ltN = 100;
  for (const u of users) {
    if (u.userType !== 'Member' || u.svc || u.breakglass || u.admin) continue;
    const r = R2();
    const entra = r < 0.24;
    const name = entra ? `AUR-LT-${String(ltN++).padStart(4, '0')}` : `AUR-PC-${String(pcN++).padStart(4, '0')}`;
    L.devices.push({ id: gid('dev:' + name), name, os: 'Windows', osVer: entra || R2() < 0.8 ? '10.0.26100.' + (2600 + Math.floor(R2() * 400)) : '10.0.19045.' + (5000 + Math.floor(R2() * 300)), join: entra ? 'AzureAD' : 'ServerAD', owner: u.id, mdm: entra || R2() < 0.85 ? 'Microsoft Intune' : '', compliant: entra ? R2() > 0.03 : R2() > 0.12, enabled: true, last: L.t0 - Math.floor(R2() * 96) * H, ownership: 'Company', registered: u.created + 5 * D });
    if (R2() < 0.3) { const ph = R2() < 0.6 ? 'iPhone' : 'Android'; L.devices.push({ id: gid('dev:ph:' + u.id), name: ph === 'iPhone' ? `iPhone de ${u.givenName}` : `${u.givenName} - ${pick(['Galaxy S24', 'Pixel 8', 'Galaxy A55'])}`, os: ph === 'iPhone' ? 'iOS' : 'Android', osVer: ph === 'iPhone' ? '26.1' : '16', join: 'Workplace', owner: u.id, mdm: R2() < 0.5 ? 'Microsoft Intune' : '', compliant: null, enabled: true, last: L.t0 - Math.floor(R2() * 200) * H, ownership: 'Personal', registered: u.created + 40 * D }); }
  }
  const ql = U('quentin.lemaire'); const qd = L.devices.find(d => d.owner === ql.id); if (qd) { qd.name = 'AUR-LT-0142'; qd.join = 'AzureAD'; qd.compliant = true; qd.mdm = 'Microsoft Intune'; qd.id = gid('dev:AUR-LT-0142'); }
  // ---------- accès conditionnel
  L.ca = [];
  const pol = (o) => L.ca.push(caNormalize(Object.assign({ id: gid('ca:' + o.name), created: L.t0 - 260 * D, modified: L.t0 - 40 * D }, o)));
  const bgG = G_('GRP-BreakGlass').id;
  pol({ name: 'CA001 - Tous - Bloquer l\'authentification héritée', state: 'enabled', users: { inc: { mode: 'all' }, exc: { groups: [bgG] } }, apps: { mode: 'all' }, cond: { client: { configured: true, list: ['eas', 'other'] } }, grant: { mode: 'block' } });
  pol({ name: 'CA002 - Tous - Exiger la MFA', state: 'enabled', users: { inc: { mode: 'all' }, exc: { groups: [bgG] } }, apps: { mode: 'all' }, grant: { mode: 'grant', mfa: true } });
  pol({ name: 'CA003 - Tous - Bloquer hors pays autorisés', state: 'enabled', users: { inc: { mode: 'all' }, exc: { groups: [bgG, G_('GRP-CA-Exception-Voyage').id] } }, apps: { mode: 'all' }, net: { configured: true, inc: 'any', exc: 'select', excSel: [gid('loc:pays')] }, grant: { mode: 'block' } });
  pol({ name: 'CA004 - Invités - Exiger la MFA', state: 'enabled', users: { inc: { mode: 'select', guests: true }, exc: { groups: [bgG] } }, apps: { mode: 'all' }, grant: { mode: 'grant', mfa: true } });
  pol({ name: 'Authentification multifacteur pour les administrateurs accédant aux portails d\'administration Microsoft', ms: true, state: 'enabled', created: L.t0 - 420 * D, modified: L.t0 - 420 * D, users: { inc: { mode: 'select', roles: ROLE_DEFS.filter(r => r.priv).map(r => r.id) }, exc: { groups: [bgG] } }, apps: { mode: 'select', inc: ['ADMIN'] }, grant: { mode: 'grant', mfa: true } });
  // ---------- synchronisation
  L.sync = {
    connect: { installed: true, server: 'SRV-ADCONNECT01', version: '2.5.79.0', forest: 'aurora.local', phs: true, pta: false, seamless: true, fed: false, last: L.t0 - 23 * MIN, health: 'Sain', objects: users.filter(u => u.source === 'ad').length },
    cloud: { agents: [], configs: [] }, ad: {}, plog: [],
  };
  // ---------- divers tenant
  L.tenant = { name: 'Aurora', id: gid('tenant-aurora'), domain: DOMAIN, initial: INITIAL, country: 'France', securityDefaults: false, p2: false, created: L.t0 - 2200 * D,
    domains: [{ name: DOMAIN, status: 'Vérifié', primary: true, fed: false }, { name: INITIAL, status: 'Disponible', primary: false, fed: false }, { name: 'aurora.local', status: 'Non vérifié (non routable)', primary: false, fed: false, hidden: true }],
    sspr: 'all', deviceJoin: 'all', deviceMfa: false, maxDevices: 20, laps: true, userCanRegisterApps: false, userConsent: 'verified', adminConsentWorkflow: false };
  L.me = U('adm-quentin').id;
  L.signins = []; L.audit = []; L.events = []; L.ps = { connected: false, scopes: [], account: null, history: [] };
}

// ===================================================================== normalisation d'une stratégie CA
function caNormalize(p) {
  const d = {
    id: p.id || null, name: p.name || '', state: p.state || 'reportOnly', created: p.created || 0, modified: p.modified || 0, ms: !!p.ms, template: p.template || null,
    users: { inc: { mode: 'none', guests: false, roles: [], users: [], groups: [] }, exc: { guests: false, roles: [], users: [], groups: [] } },
    apps: { mode: 'none', inc: [], exc: [], action: '' },
    net: { configured: false, inc: 'any', incSel: [], exc: 'none', excSel: [] },
    cond: { platforms: { configured: false, inc: 'any', incSel: [], exc: [] }, client: { configured: false, list: ['browser', 'mobileDesktop', 'eas', 'other'] }, signInRisk: { configured: false, levels: [] }, userRisk: { configured: false, levels: [] } },
    grant: { mode: 'none', mfa: false, strength: null, compliant: false, hybrid: false, approvedApp: false, appProtection: false, pwdChange: false, op: 'AND' },
    session: { sif: null, persistent: null },
  };
  const m = (a, b) => { for (const k in b) { if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object') m(a[k], b[k]); else if (b[k] !== undefined) a[k] = b[k]; } return a; };
  return m(d, clone(p));
}
X.caNormalize = caNormalize;

// ===================================================================== règles d'appartenance dynamique
const USER_PROPS = { accountenabled: 'bool', city: 's', companyname: 's', country: 's', department: 's', displayname: 's', employeeid: 's', givenname: 's', jobtitle: 's', mail: 's', mailnickname: 's', physicaldeliveryofficename: 's', surname: 's', userprincipalname: 's', usertype: 's', usagelocation: 's', onpremisessyncenabled: 'bool' };
const DEVICE_PROPS = { deviceostype: 's', deviceosversion: 's', devicetrusttype: 's', displayname: 's', deviceownership: 's', managementtype: 's', accountenabled: 'bool', ismanaged: 'bool' };
const OPS = ['-eq', '-ne', '-contains', '-notcontains', '-startswith', '-notstartswith', '-endswith', '-notendswith', '-match', '-notmatch', '-in', '-notin', '-like', '-notlike'];
X.RULE_PROPS = { user: USER_PROPS, device: DEVICE_PROPS };
X.RULE_PROP_NAMES = {
  user: ['accountEnabled', 'city', 'companyName', 'country', 'department', 'displayName', 'employeeId', 'givenName', 'jobTitle', 'mail', 'mailNickname', 'physicalDeliveryOfficeName', 'surname', 'userPrincipalName', 'userType', 'usageLocation', 'onPremisesSyncEnabled'],
  device: ['accountEnabled', 'deviceOSType', 'deviceOSVersion', 'deviceOwnership', 'deviceTrustType', 'displayName', 'isManaged', 'managementType'],
};
X.RULE_OPS = [['-eq', 'Equals'], ['-ne', 'Not Equals'], ['-startsWith', 'Starts With'], ['-notStartsWith', 'Not Starts With'], ['-contains', 'Contains'], ['-notContains', 'Not Contains'], ['-match', 'Match'], ['-notMatch', 'Not Match'], ['-in', 'In'], ['-notIn', 'Not In']];

function ruleTokens(s) {
  const T = []; let i = 0;
  const err = (m) => { const e = new Error(m); e.pos = i; throw e; };
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '(' || c === ')' || c === '[' || c === ']' || c === ',') { T.push({ t: c, p: i }); i++; continue; }
    if (c === '"' || c === '“' || c === '”') { let j = i + 1, v = ''; while (j < s.length && !'"“”'.includes(s[j])) { if (s[j] === '\\' && s[j + 1] === '"') { v += '"'; j += 2; continue; } v += s[j++]; } if (j >= s.length) err('Guillemet fermant manquant.'); T.push({ t: 'str', v, p: i }); i = j + 1; continue; }
    if (c === "'") err('Les valeurs de chaîne doivent être entre guillemets doubles (").');
    if (c === '-') { const m = /^-[a-zA-Z]+/.exec(s.slice(i)); if (!m) err('Opérateur invalide.'); T.push({ t: 'op', v: m[0].toLowerCase(), raw: m[0], p: i }); i += m[0].length; continue; }
    const m = /^[A-Za-z_][\w.]*/.exec(s.slice(i));
    if (m) { T.push({ t: 'word', v: m[0], p: i }); i += m[0].length; continue; }
    const n = /^\d+(\.\d+)?/.exec(s.slice(i)); if (n) { T.push({ t: 'num', v: +n[0], p: i }); i += n[0].length; continue; }
    err(`Caractère inattendu « ${c} ».`);
  }
  return T;
}
function parseRule(src) {
  const s = String(src || '').trim();
  if (!s) { const e = new Error('La règle est vide.'); e.pos = 0; throw e; }
  const T = ruleTokens(s); let k = 0; let kind = null;
  const peek = () => T[k], next = () => T[k++];
  const fail = (m, t) => { const e = new Error(m); e.pos = t ? t.p : s.length; throw e; };
  const val = () => {
    const t = next(); if (!t) fail('Valeur manquante.');
    if (t.t === 'str') return t.v;
    if (t.t === 'num') return t.v;
    if (t.t === 'word') { const w = t.v.toLowerCase(); if (w === 'true') return true; if (w === 'false') return false; if (w === 'null') return null; fail(`Valeur « ${t.v} » non reconnue : mets les chaînes entre guillemets doubles.`, t); }
    if (t.t === '[') { const a = []; while (peek() && peek().t !== ']') { a.push(val()); if (peek() && peek().t === ',') next(); } if (!peek()) fail('Crochet fermant manquant.'); next(); return a; }
    fail('Valeur attendue.', t);
  };
  const cmp = () => {
    const t = next(); if (!t) fail('Expression incomplète.');
    if (t.t !== 'word') fail('Propriété attendue (par exemple user.department).', t);
    const [obj, prop, extra] = t.v.split('.');
    if (!prop || extra) fail(`« ${t.v} » n'est pas une propriété valide. Forme attendue : user.propriete ou device.propriete.`, t);
    const o = obj.toLowerCase(); if (o !== 'user' && o !== 'device') fail(`Objet « ${obj} » inconnu : utilise user. ou device.`, t);
    if (kind && kind !== o) fail('Une règle ne peut pas mélanger des propriétés user et device.', t);
    kind = o;
    const table = o === 'user' ? USER_PROPS : DEVICE_PROPS; const pk = prop.toLowerCase();
    if (!table[pk]) fail(`La propriété « ${t.v} » n'est pas prise en charge dans les règles d'appartenance.`, t);
    const op = next(); if (!op || op.t !== 'op' || !OPS.includes(op.v)) fail(`Opérateur attendu après ${t.v} (par exemple -eq, -contains, -startsWith).`, op || t);
    const v = val();
    if ((op.v === '-in' || op.v === '-notin') !== Array.isArray(v)) fail(`L'opérateur ${op.raw} ${Array.isArray(v) ? 'n\'accepte pas de liste' : 'attend une liste ["a","b"]'}.`, op);
    if (table[pk] === 'bool' && typeof v !== 'boolean' && v !== null) fail(`La propriété ${t.v} attend true ou false (sans guillemets).`, op);
    return { k: 'cmp', obj: o, prop: pk, op: op.v, v };
  };
  const unary = () => {
    const t = peek(); if (!t) fail('Expression incomplète.');
    if (t.t === 'op' && t.v === '-not') { next(); return { k: 'not', a: unary() }; }
    if (t.t === '(') { next(); const e = or(); const c = next(); if (!c || c.t !== ')') fail('Parenthèse fermante manquante.', c); return e; }
    return cmp();
  };
  const and = () => { let a = unary(); while (peek() && peek().t === 'op' && peek().v === '-and') { next(); a = { k: 'and', a, b: unary() }; } return a; };
  const or = () => { let a = and(); while (peek() && peek().t === 'op' && peek().v === '-or') { next(); a = { k: 'or', a, b: and() }; } return a; };
  const ast = or();
  if (k < T.length) fail(`Élément inattendu « ${T[k].v || T[k].t} » : relie les conditions avec -and ou -or.`, T[k]);
  ast.kind = kind; return ast;
}
function userPropVal(u, p) {
  switch (p) {
    case 'accountenabled': return !!u.enabled; case 'city': return u.city; case 'companyname': return u.companyName; case 'country': return u.country;
    case 'department': return u.department; case 'displayname': return u.displayName; case 'employeeid': return u.employeeId; case 'givenname': return u.givenName;
    case 'jobtitle': return u.jobTitle; case 'mail': return u.mail; case 'mailnickname': return u.mailNickname; case 'physicaldeliveryofficename': return u.office;
    case 'surname': return u.surname; case 'userprincipalname': return u.upn; case 'usertype': return u.userType; case 'usagelocation': return u.usageLocation;
    case 'onpremisessyncenabled': return u.source === 'ad';
  } return null;
}
function devPropVal(d, p) {
  switch (p) {
    case 'deviceostype': return d.os; case 'deviceosversion': return d.osVer; case 'devicetrusttype': return d.join; case 'displayname': return d.name;
    case 'deviceownership': return d.ownership; case 'managementtype': return d.mdm ? 'MDM' : ''; case 'accountenabled': return !!d.enabled; case 'ismanaged': return !!d.mdm;
  } return null;
}
function evalRule(ast, o) {
  switch (ast.k) {
    case 'and': return evalRule(ast.a, o) && evalRule(ast.b, o);
    case 'or': return evalRule(ast.a, o) || evalRule(ast.b, o);
    case 'not': return !evalRule(ast.a, o);
  }
  const raw = ast.obj === 'user' ? userPropVal(o, ast.prop) : devPropVal(o, ast.prop);
  const v = ast.v;
  if (typeof raw === 'boolean' || typeof v === 'boolean') { const eq = raw === v; return ast.op === '-ne' ? !eq : ast.op === '-eq' ? eq : false; }
  const a = raw == null ? '' : String(raw).toLowerCase().trim();
  const lv = x => (x == null ? '' : String(x).toLowerCase());
  switch (ast.op) {
    case '-eq': return v === null ? !raw : a === lv(v);
    case '-ne': return v === null ? !!raw : a !== lv(v);
    case '-contains': return a.includes(lv(v)); case '-notcontains': return !a.includes(lv(v));
    case '-startswith': return a.startsWith(lv(v)); case '-notstartswith': return !a.startsWith(lv(v));
    case '-endswith': return a.endsWith(lv(v)); case '-notendswith': return !a.endsWith(lv(v));
    case '-like': case '-notlike': { const re = new RegExp('^' + lv(v).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$'); return ast.op === '-like' ? re.test(a) : !re.test(a); }
    case '-match': case '-notmatch': { let ok = false; try { ok = new RegExp(String(v), 'i').test(String(raw || '')); } catch (e) { ok = false; } return ast.op === '-match' ? ok : !ok; }
    case '-in': return v.some(x => lv(x) === a); case '-notin': return !v.some(x => lv(x) === a);
  }
  return false;
}
X.parseRule = parseRule; X.evalRule = evalRule;
X.ruleMatches = (rule, o) => evalRule(parseRule(rule), o);

function refreshDynamic(L) {
  for (const g of L.groups) {
    if (g.membership !== 'dynamic' || g.deleted) continue;
    let ast; try { ast = parseRule(g.rule); } catch (e) { g.processing = 'Erreur de traitement'; continue; }
    if (ast.kind === 'device') { g.kind = 'device'; g.members = L.devices.filter(d => evalRule(ast, d)).map(d => d.id); }
    else { g.kind = 'user'; g.members = L.users.filter(u => !u.deleted && evalRule(ast, u)).map(u => u.id); }
    g.processing = 'Mise à jour terminée';
  }
}
X.refreshDynamic = refreshDynamic;

// ===================================================================== requêtes
const Q = X.q = {
  user: (L, k) => { if (!k) return null; const n = norm(k); return L.users.find(u => !u.deleted && (u.id === k || norm(u.upn) === n || u.mailNickname === n || norm(u.displayName) === n)) || L.users.find(u => !u.deleted && (norm(u.upn).startsWith(n + '@') || norm(u.mail).startsWith(n + '@') || norm(u.mail) === n)) || null; },
  group: (L, k) => { if (!k) return null; const n = norm(k); return L.groups.find(g => !g.deleted && (g.id === k || norm(g.name) === n)) || null; },
  role: (L, k) => ROLE_DEFS.find(r => r.id === k || norm(r.name) === norm(k) || norm(r.en) === norm(k)) || null,
  ca: (L, k) => L.ca.find(p => p.id === k || norm(p.name) === norm(k)) || null,
  app: (L, k) => L.apps.find(a => a.id === k || a.appId === k || norm(a.name) === norm(k)) || null,
  loc: (L, k) => L.locs.find(l => l.id === k || norm(l.name) === norm(k)) || null,
  dev: (L, k) => L.devices.find(d => d.id === k || norm(d.name) === norm(k)) || null,
  obj: (L, id) => L.users.find(u => u.id === id) || L.groups.find(g => g.id === id) || L.devices.find(d => d.id === id) || L.apps.find(a => a.id === id) || null,
  name: (L, id) => { const o = Q.obj(L, id); return o ? (o.displayName || o.name) : id; },
  groupsOf: (L, uid) => { // transitif (groupes imbriqués)
    const res = new Set(); let frontier = [uid];
    while (frontier.length) { const nx = []; for (const g of L.groups) if (!g.deleted && !res.has(g.id) && g.members.some(m => frontier.includes(m))) { res.add(g.id); nx.push(g.id); } frontier = nx; }
    return [...res];
  },
  rolesOf: (L, uid, type = 'active') => { const gs = Q.groupsOf(L, uid); return L.assign.filter(a => (a.principalId === uid || gs.includes(a.principalId)) && (type === 'any' || a.type === type) && (!a.end || a.end > now(L))); },
  hasRole: (L, uid, roleName, type = 'active') => { const rid = RID(roleName) || roleName; return Q.rolesOf(L, uid, type).some(a => a.roleId === rid); },
  roleMembers: (L, roleName, type = 'active') => { const rid = RID(roleName) || roleName; return L.assign.filter(a => a.roleId === rid && a.type === type && (!a.end || a.end > now(L))); },
  gaUsers: (L) => { const ids = new Set(); for (const a of Q.roleMembers(L, GA)) { const o = Q.obj(L, a.principalId); if (!o) continue; if (o.upn) ids.add(o.id); else if (o.members) o.members.forEach(m => ids.add(m)); } return [...ids].map(id => L.users.find(u => u.id === id)).filter(u => u && !u.deleted); },
  methodTypes: (L, u) => u.methods.map(m => m.type).filter(t => t !== 'tap' || true),
};

// ===================================================================== méthodes utilisables (stratégie + héritage)
const LEGACY = ['authenticator', 'sms', 'voice', 'swoath'];
function methodEnabledFor(L, type, u) {
  const key = type === 'whfb' ? null : type;
  if (type === 'whfb' || type === 'password') return true;
  const m = L.authm.methods[key]; let ok = false;
  if (m && m.enabled) {
    const gs = Q.groupsOf(L, u.id);
    const inc = m.inc.some(t => t.t === 'all' || gs.includes(t.id));
    const exc = m.exc.some(t => gs.includes(t.id));
    ok = inc && !exc;
  }
  if (!ok && L.authm.migration !== 'complete' && LEGACY.includes(type)) ok = true; // stratégies MFA/SSPR héritées encore lues
  return ok;
}
function usableMethods(L, u) {
  const t = now(L);
  return u.methods.filter(m => m.type !== 'password' && (m.type !== 'tap' || (m.start <= t && m.start + m.life * MIN > t && !m.used)) && methodEnabledFor(L, m.type, u)).map(m => m.type);
}
X.methodEnabledFor = methodEnabledFor; X.usableMethods = usableMethods;
X.strengthOf = (L, id) => X.STRENGTHS.find(s => s.id === id) || (L.authm.customStrengths || []).find(s => s.id === id) || null;

// ===================================================================== réseau : IP / pays
const ip2n = ip => ip.split('.').reduce((a, b) => (a * 256) + (+b), 0);
const inCidr = (ip, cidr) => { const [b, m] = cidr.split('/'); const mask = m == null ? 32 : +m; const span = 2 ** (32 - mask); const s = Math.floor(ip2n(b) / span) * span; const v = ip2n(ip); return v >= s && v < s + span; };
X.inCidr = inCidr;
function locMatches(L, loc, ctx) {
  if (!loc) return false;
  if (loc.type === 'ip') return !!ctx.ip && loc.ranges.some(r => { try { return inCidr(ctx.ip, r); } catch (e) { return false; } });
  return loc.countries.includes(ctx.country) || (loc.unknown && !ctx.country);
}
const isTrusted = (L, ctx) => L.locs.some(l => l.trusted && l.type === 'ip' && locMatches(L, l, ctx));

// ===================================================================== moteur d'accès conditionnel
// ctx = { user, res: [clés CA], platform, client, ip, country, device: {compliant, join}|null, signInRisk, userRisk }
function caCheckApply(L, p, ctx) {
  const u = ctx.user, gs = Q.groupsOf(L, u.id), roles = Q.rolesOf(L, u.id, 'active').map(a => a.roleId);
  const guest = u.userType === 'Guest';
  const ui = p.users.inc, ue = p.users.exc;
  // Utilisateurs
  let inc = false;
  if (ui.mode === 'all') inc = true;
  else if (ui.mode === 'select') inc = (ui.guests && guest) || ui.users.includes(u.id) || ui.groups.some(g => gs.includes(g)) || ui.roles.some(r => roles.includes(r));
  if (!inc) return { applies: false, why: 'Utilisateurs', detail: 'L\'utilisateur n\'est pas inclus dans l\'étendue de la stratégie.' };
  if ((ue.guests && guest) || ue.users.includes(u.id) || ue.groups.some(g => gs.includes(g)) || ue.roles.some(r => roles.includes(r))) return { applies: false, why: 'Utilisateurs', detail: 'L\'utilisateur est exclu de la stratégie.' };
  // Ressources cibles
  const a = p.apps;
  const resHit = keys => ctx.res.some(r => keys.includes(r) || (APPS.find(x => x.key === r) || {}).in?.some(g => keys.includes(g)));
  if (a.mode === 'none') return { applies: false, why: 'Ressources cibles', detail: 'Aucune ressource cible sélectionnée.' };
  if (a.mode === 'userAction') { if (!ctx.action || ctx.action !== a.action) return { applies: false, why: 'Ressources cibles', detail: 'Action utilisateur non concernée.' }; }
  else if (a.mode === 'select' && !resHit(a.inc)) return { applies: false, why: 'Ressources cibles', detail: 'La ressource n\'est pas incluse.' };
  if (a.exc.length && resHit(a.exc)) return { applies: false, why: 'Ressources cibles', detail: 'La ressource est exclue.' };
  // Réseau
  const n = p.net;
  if (n.configured) {
    const trusted = isTrusted(L, ctx);
    let ni = n.inc === 'any' || (n.inc === 'trusted' && trusted) || (n.inc === 'select' && n.incSel.some(id => locMatches(L, Q.loc(L, id), ctx)));
    if (!ni) return { applies: false, why: 'Réseau', detail: 'L\'emplacement n\'est pas inclus.' };
    const ne = (n.exc === 'trusted' && trusted) || (n.exc === 'select' && n.excSel.some(id => locMatches(L, Q.loc(L, id), ctx)));
    if (ne) return { applies: false, why: 'Réseau', detail: 'L\'emplacement est exclu (' + (n.exc === 'trusted' ? 'emplacement approuvé' : n.excSel.map(id => (Q.loc(L, id) || {}).name).filter(Boolean).join(', ')) + ').' };
  }
  const c = p.cond;
  if (c.platforms.configured) {
    const pi = c.platforms.inc === 'any' || (c.platforms.incSel || []).includes(ctx.platform);
    if (!pi || (c.platforms.exc || []).includes(ctx.platform)) return { applies: false, why: 'Plateformes d\'appareils', detail: 'La plateforme n\'est pas concernée.' };
  }
  if (c.client.configured && !c.client.list.includes(ctx.client)) return { applies: false, why: 'Applications clientes', detail: 'Le type de client n\'est pas concerné.' };
  if (c.signInRisk.configured && c.signInRisk.levels.length) { if (!L.tenant.p2) return { applies: false, why: 'Risque de connexion', detail: 'Condition de risque ignorée : licence Microsoft Entra ID P2 requise.' }; if (!c.signInRisk.levels.includes(ctx.signInRisk || 'none')) return { applies: false, why: 'Risque de connexion', detail: 'Niveau de risque non concerné.' }; }
  if (c.userRisk.configured && c.userRisk.levels.length) { if (!L.tenant.p2) return { applies: false, why: 'Risque de l\'utilisateur', detail: 'Condition de risque ignorée : licence Microsoft Entra ID P2 requise.' }; if (!c.userRisk.levels.includes(ctx.userRisk || 'none')) return { applies: false, why: 'Risque de l\'utilisateur', detail: 'Niveau de risque non concerné.' }; }
  return { applies: true };
}
function grantText(L, p) {
  const g = p.grant; if (g.mode === 'block') return ['Bloquer l\'accès'];
  const t = [];
  if (g.mfa) t.push('Exiger l\'authentification multifacteur');
  if (g.strength) t.push('Exiger la force d\'authentification : ' + ((X.strengthOf(L, g.strength) || {}).name || '?'));
  if (g.compliant) t.push('Exiger que l\'appareil soit marqué comme conforme');
  if (g.hybrid) t.push('Exiger un appareil joint à Microsoft Entra hybride');
  if (g.approvedApp) t.push('Exiger une application cliente approuvée');
  if (g.appProtection) t.push('Exiger une stratégie de protection des applications');
  if (g.pwdChange) t.push('Exiger la modification du mot de passe');
  return t;
}
X.grantText = grantText;
// Évalue les contrôles d'octroi : renvoie { ok, need: 'mfa'|'strength'|..., code }
function caGrant(L, p, ctx, usable) {
  const g = p.grant; if (g.mode === 'block') return { ok: false, block: true, code: 53003, why: 'Bloquer l\'accès' };
  if (g.mode !== 'grant') return { ok: true };
  const checks = [];
  if (g.mfa) checks.push(usable.some(t => MFA_TYPES.includes(t)) ? { ok: true, mfa: true } : { ok: false, code: 50072, why: 'Inscription MFA requise', enroll: true });
  if (g.strength) { const s = X.strengthOf(L, g.strength); const hit = usable.filter(t => s && s.ok.includes(t)); checks.push(hit.length ? { ok: true, mfa: true, method: hit[0], strength: s.name } : { ok: false, code: 53003, why: 'Force d\'authentification non satisfaite : ' + (s ? s.name : '?') }); }
  if (g.compliant) checks.push(ctx.device && ctx.device.compliant ? { ok: true } : { ok: false, code: 53000, why: 'L\'appareil n\'est pas conforme ou n\'est pas géré' });
  if (g.hybrid) checks.push(ctx.device && ctx.device.join === 'ServerAD' ? { ok: true } : { ok: false, code: 53001, why: 'L\'appareil n\'est pas joint à Microsoft Entra hybride' });
  if (g.approvedApp) checks.push(ctx.client === 'mobileDesktop' ? { ok: true } : { ok: false, code: 53002, why: 'Application cliente non approuvée' });
  if (g.appProtection) checks.push(ctx.client === 'mobileDesktop' && /iOS|android/i.test(ctx.platform) ? { ok: true } : { ok: false, code: 53005, why: 'Stratégie de protection des applications requise' });
  if (g.pwdChange) checks.push({ ok: true });
  if (!checks.length) return { ok: true };
  if (g.op === 'OR') { const okc = checks.find(c => c.ok); return okc ? Object.assign({ ok: true }, okc) : Object.assign({ ok: false }, checks[0]); }
  const bad = checks.find(c => !c.ok); if (bad) return bad;
  return Object.assign({ ok: true }, checks.find(c => c.mfa) || {});
}
// Évaluation complète d'une connexion
function evaluate(L, ctx) {
  const usable = ctx.methodsOverride || usableMethods(L, ctx.user);
  const rows = [];
  for (const p of L.ca) {
    if (p.state === 'disabled') { rows.push({ p, applies: false, result: 'notEnabled' }); continue; }
    const ap = caCheckApply(L, p, ctx);
    if (!ap.applies) { rows.push({ p, applies: false, result: p.state === 'reportOnly' ? 'reportOnlyNotApplied' : 'notApplied', why: ap.why, detail: ap.detail }); continue; }
    const gr = caGrant(L, p, ctx, usable);
    rows.push({ p, applies: true, gr, result: null });
  }
  // décision des stratégies actives
  const enf = rows.filter(r => r.applies && r.p.state === 'enabled');
  const fail = enf.find(r => r.gr.block) || enf.find(r => !r.gr.ok);
  const mfaNeeded = enf.some(r => r.gr.ok && r.gr.mfa);
  let mfaDone = mfaNeeded && ctx.mfaResult !== 'deny';
  for (const r of rows) {
    if (!r.applies) continue;
    if (r.p.state === 'enabled') r.result = r.gr.ok ? (r.gr.mfa && ctx.mfaResult === 'deny' ? 'failure' : 'success') : 'failure';
    else r.result = r.gr.block ? 'reportOnlyFailure' : !r.gr.ok ? 'reportOnlyFailure' : r.gr.mfa && !mfaDone ? 'reportOnlyInterrupted' : 'reportOnlySuccess';
  }
  let status = 'success', code = 0, reason = '', authReq = mfaDone ? 'multiFactor' : 'singleFactor';
  if (fail) { status = fail.gr.enroll ? 'interrupted' : 'failure'; code = fail.gr.code; reason = fail.gr.enroll ? 'L\'utilisateur doit s\'inscrire à l\'authentification multifacteur.' : fail.gr.block ? 'L\'accès a été bloqué par les stratégies d\'accès conditionnel. La stratégie d\'accès n\'autorise pas l\'émission de jetons.' : fail.gr.why + '.'; }
  else if (mfaNeeded && ctx.mfaResult === 'deny') { status = 'failure'; code = 500121; reason = 'L\'authentification a échoué lors de la demande d\'authentification forte (l\'utilisateur a refusé).'; authReq = 'multiFactor'; }
  const caStatus = enf.length ? (fail || (mfaNeeded && ctx.mfaResult === 'deny') ? 'failure' : 'success') : 'notApplied';
  const strongMethod = (enf.find(r => r.gr.ok && r.gr.method) || {}).gr?.method || usable.find(t => MFA_TYPES.includes(t));
  return { rows, status, code, reason, authReq, caStatus, mfaMethod: mfaDone ? strongMethod : null, usable };
}
X.evaluate = evaluate; X.caCheckApply = caCheckApply;

// What If : n'évalue que les stratégies activées ou en rapport seul
function whatIf(L, ctx) {
  const usable = ctx.user ? usableMethods(L, ctx.user) : [];
  const apply = [], notApply = [];
  for (const p of L.ca) {
    if (p.state === 'disabled') continue;
    const ap = caCheckApply(L, p, ctx);
    if (ap.applies) apply.push({ p, grant: grantText(L, p), session: p.session.sif ? ['Fréquence de connexion : ' + p.session.sif.value + ' ' + p.session.sif.unit] : [], gr: caGrant(L, p, ctx, usable) });
    else notApply.push({ p, why: ap.why, detail: ap.detail });
  }
  return { apply, notApply };
}
X.whatIf = whatIf;

// ===================================================================== horloge / journal
const now = L => (L._clock != null ? L._clock : Date.now());
X.now = now;
function audit(L, o) {
  const me = L.actor || L.users.find(u => u.id === L.me);
  L.audit.unshift(Object.assign({ id: gid('audit' + L.seq++), time: now(L), status: 'success', by: o.by || (me ? me.upn : 'Microsoft'), byApp: o.byApp || (L.viaPS ? 'Microsoft Graph Command Line Tools' : ''), props: [], targets: [] }, o));
  if (L.audit.length > 600) L.audit.length = 600;
}
X.audit = audit;

// ===================================================================== simulation de connexion → journal
const CITIES = { FR: [['Paris', '203.0.113.'], ['Lyon', '198.51.100.'], ['Marseille', '92.184.'], ['Lille', '90.12.']], ES: [['Barcelone', '83.44.'], ['Madrid', '88.27.']], BE: [['Bruxelles', '81.164.']], DE: [['Berlin', '91.64.']], NG: [['Lagos', '102.89.']], RU: [['Moscou', '95.165.']], US: [['Ashburn', '20.106.']], GB: [['Londres', '81.2.']], IT: [['Milan', '93.34.']], CH: [['Genève', '178.197.']], MA: [['Casablanca', '105.66.']] };
X.CITIES = CITIES;
function simulateSignIn(L, a) {
  const u = Q.user(L, a.user); if (!u) throw new Error('Utilisateur introuvable.');
  const ca = CLIENT_APPS[a.app] || CLIENT_APPS.Outlook;
  const R = rng('si' + L.seq);
  let ip = a.ip, city = a.city, country = a.country || 'FR';
  if (!ip) { const opts = CITIES[country] || CITIES.FR; const c = city ? opts.find(x => x[0] === city) || opts[0] : opts[0]; city = c[0]; ip = c[1].split('.').length > 3 ? c[1] + (2 + Math.floor(R() * 20)) : c[1] + Math.floor(R() * 200) + '.' + (2 + Math.floor(R() * 250)); if (city === 'Paris') ip = '203.0.113.' + (2 + Math.floor(R() * 25)); if (city === 'Lyon') ip = '198.51.100.' + (2 + Math.floor(R() * 12)); }
  const dev = a.device ? Q.dev(L, a.device) : null;
  const platform = a.platform || (dev ? (dev.os === 'Windows' ? 'windows' : dev.os === 'iOS' ? 'iOS' : dev.os === 'Android' ? 'android' : 'macOS') : 'windows');
  const client = a.client || 'browser';
  const ctx = { user: u, res: ca.res, platform, client, ip, country, device: dev ? { compliant: !!dev.compliant, join: dev.join, name: dev.name, id: dev.id } : null, signInRisk: a.risk || 'none', userRisk: 'none', mfaResult: a.mfa || 'approve' };
  const log = { id: gid('signin' + L.seq++), corr: gid('corr' + L.seq), time: a.time || now(L), userId: u.id, user: u.displayName, upn: u.upn, app: ca.app, appKey: a.app, resource: ca.app, ip, city, country, platform, client, browser: client === 'browser' ? (platform === 'iOS' ? 'Safari 26' : platform === 'android' ? 'Chrome Mobile 142' : 'Edge 142.0') : client === 'mobileDesktop' ? (a.app === 'GraphCLI' ? 'PowerShell 7.5' : 'Application de bureau') : client === 'eas' ? 'Exchange ActiveSync' : 'Client SMTP/IMAP (authentification héritée)', device: ctx.device, interactive: true, risk: a.risk || 'none', note: a.note || '' };
  // échecs avant l'accès conditionnel
  if (!u.enabled) { Object.assign(log, { status: 'failure', code: 50057, reason: 'Le compte d\'utilisateur est désactivé.', caStatus: 'notApplied', ca: L.ca.map(p => ({ id: p.id, name: p.name, state: p.state, result: p.state === 'disabled' ? 'notEnabled' : p.state === 'reportOnly' ? 'reportOnlyNotApplied' : 'notApplied', grant: grantText(L, p), why: 'Authentification principale non réussie' })), authReq: 'singleFactor', auth: [{ step: 'Mot de passe', ok: false, detail: 'Compte désactivé' }] }); }
  else if (a.password === 'bad') { Object.assign(log, { status: 'failure', code: 50126, reason: 'Erreur de validation des informations d\'identification : nom d\'utilisateur ou mot de passe non valide.', caStatus: 'notApplied', ca: L.ca.map(p => ({ id: p.id, name: p.name, state: p.state, result: p.state === 'disabled' ? 'notEnabled' : p.state === 'reportOnly' ? 'reportOnlyNotApplied' : 'notApplied', grant: grantText(L, p), why: 'Authentification principale non réussie' })), authReq: 'singleFactor', auth: [{ step: 'Mot de passe', ok: false, detail: 'Mot de passe incorrect' }] }); }
  else {
    const ev = evaluate(L, ctx);
    const pwdLess = ev.mfaMethod && ['fido2', 'whfb', 'cba'].includes(ev.mfaMethod);
    const auth = [];
    if (pwdLess) auth.push({ step: X.USER_METHOD_LABEL[ev.mfaMethod], ok: ev.status === 'success', detail: ev.mfaMethod === 'fido2' ? 'Clé d\'accès vérifiée (liée à l\'origine login.microsoftonline.com)' : 'Authentification sans mot de passe' });
    else { auth.push({ step: 'Mot de passe', ok: true, detail: u.source === 'ad' ? 'Synchronisation du hachage de mot de passe' : 'Mot de passe cloud' }); if (ev.mfaMethod) auth.push({ step: X.USER_METHOD_LABEL[ev.mfaMethod], ok: ev.status === 'success', detail: ev.mfaMethod === 'authenticator' ? (ctx.mfaResult === 'deny' ? 'Notification refusée par l\'utilisateur' : 'Notification approuvée (correspondance de nombres)') : ev.mfaMethod === 'sms' ? 'Code SMS validé' : 'Validé' }); }
    if (!ev.mfaMethod && ev.status === 'failure' && ev.code === 500121) auth.push({ step: 'Microsoft Authenticator', ok: false, detail: 'Notification refusée par l\'utilisateur' });
    Object.assign(log, { status: ev.status, code: ev.code, reason: ev.reason, caStatus: ev.caStatus, authReq: ev.authReq, auth, ca: ev.rows.map(r => ({ id: r.p.id, name: r.p.name, state: r.p.state, result: r.result, grant: grantText(L, r.p), why: r.why || '', detail: r.detail || (r.gr && !r.gr.ok ? r.gr.why : '') })) });
  }
  if (log.status === 'success') u.lastSignIn = log.time;
  L.signins.unshift(log); if (L.signins.length > 800) L.signins.length = 800;
  return log;
}
X.simulateSignIn = simulateSignIn;

function seedSignins(L, n = 90) {
  const R = rng('seed-signins:' + (L.spec && L.spec.id || ''));
  const pool = L.users.filter(u => u.userType === 'Member' && !u.svc && !u.breakglass && u.enabled && u.lastSignIn > L.t0 - 30 * D);
  const apps = ['Outlook', 'Outlook', 'Teams', 'Teams', 'SharePoint', 'MyApps', 'Outlook'];
  const save = L._clock; const list = [];
  for (let i = 0; i < n; i++) {
    const u = pool[Math.floor(R() * pool.length)];
    const dev = L.devices.find(d => d.owner === u.id && d.os === 'Windows');
    const mobile = R() < 0.3; const ph = mobile ? L.devices.find(d => d.owner === u.id && d.os !== 'Windows') : null;
    list.push({ user: u.id, app: apps[Math.floor(R() * apps.length)], country: 'FR', city: u.city === 'Lyon' ? 'Lyon' : (R() < 0.8 ? 'Paris' : 'Marseille'), device: ((mobile ? ph : dev) || {}).id, platform: mobile ? (ph && ph.os === 'iOS' ? 'iOS' : 'android') : 'windows', client: mobile ? 'mobileDesktop' : (R() < 0.6 ? 'browser' : 'mobileDesktop'), password: R() < 0.04 ? 'bad' : 'ok', time: L.t0 - Math.floor(R() * 23 * H) - 5 * MIN });
  }
  list.sort((a, b) => a.time - b.time);
  for (const s of list) { L._clock = s.time; simulateSignIn(L, s); }
  L._clock = save;
}
X.seedSignins = seedSignins;

// ===================================================================== Cloud Sync (forêt AD simulée)
function syncCycle(L, cfg) {
  const forest = L.sync.ad[cfg.domain]; if (!forest) return;
  const t = now(L); cfg.errors = []; let created = 0, updated = 0, deleted = 0, skipped = 0;
  const inScope = ou => cfg.scope.mode === 'all' || cfg.scope.ous.some(dn => ou.dn === dn || ou.dn.endsWith(',' + dn));
  const want = new Map();
  for (const ou of forest.ous) for (const a of ou.users) { if (inScope(ou) && a.enabled !== false) want.set(a.upn.toLowerCase(), Object.assign({ ou: ou.dn }, a)); else skipped++; }
  // suppressions (objets synchronisés depuis ce domaine qui ne sont plus dans l'étendue)
  for (const u of L.users) {
    if (u.deleted || u.syncDomain !== cfg.domain) continue;
    if (!want.has(u.upn.toLowerCase())) { u.deleted = true; u.deletedAt = t; deleted++; L.sync.plog.unshift({ id: gid('pl' + L.seq++), time: t, cfg: cfg.id, obj: u.upn, action: 'Supprimer', status: 'Réussite', detail: 'Objet sorti de l\'étendue de synchronisation : supprimé de manière réversible dans Microsoft Entra ID.' }); }
  }
  for (const [k, a] of want) {
    const ex = L.users.find(u => !u.deleted && u.upn.toLowerCase() === k);
    if (ex && ex.syncDomain === cfg.domain) { updated++; continue; }
    if (ex) {
      // correspondance souple (UPN / SMTP) : bloquée si le compte cloud détient un rôle d'administrateur
      const adm = Q.rolesOf(L, ex.id, 'any').length > 0;
      if (adm) { cfg.errors.push({ id: gid('err' + k), obj: a.upn, code: 'Correspondance souple bloquée', msg: `Un objet cloud existant (${ex.upn}) porte déjà ce userPrincipalName. La correspondance souple est bloquée car ce compte cloud détient un rôle d'administrateur Microsoft Entra.`, fix: 'Retire les rôles d\'administrateur du compte cloud (ou supprime ce doublon), puis redémarre la synchronisation.' }); L.sync.plog.unshift({ id: gid('pl' + L.seq++), time: t, cfg: cfg.id, obj: a.upn, action: 'Créer', status: 'Échec', detail: 'Correspondance souple bloquée : le compte cloud existant détient un rôle d\'administrateur.' }); continue; }
      Object.assign(ex, { source: 'ad', syncDomain: cfg.domain, department: a.dept || ex.department, jobTitle: a.title || ex.jobTitle, onPremDn: 'CN=' + a.name + ',' + a.ou });
      updated++; L.sync.plog.unshift({ id: gid('pl' + L.seq++), time: t, cfg: cfg.id, obj: a.upn, action: 'Mettre à jour', status: 'Réussite', detail: 'Correspondance souple réussie (userPrincipalName) : le compte cloud est désormais géré depuis Active Directory.' });
      continue;
    }
    const nu = baseUser(L, { upn: a.upn, displayName: a.name, givenName: a.name.split(' ')[0], surname: a.name.split(' ').slice(1).join(' '), department: a.dept || '', jobTitle: a.title || '', city: 'Lille', office: 'Lille - Nordik', companyName: 'Nordik Outdoor', source: 'ad', syncDomain: cfg.domain, created: t, lastSignIn: 0, licenses: [], onPremDn: 'CN=' + a.name + ',' + a.ou });
    L.users.push(nu); created++;
    L.sync.plog.unshift({ id: gid('pl' + L.seq++), time: t, cfg: cfg.id, obj: a.upn, action: 'Créer', status: 'Réussite', detail: 'Utilisateur créé dans Microsoft Entra ID.' });
  }
  cfg.last = t; cfg.stats = { created, updated, deleted, skipped };
  cfg.status = !cfg.enabled ? 'disabled' : cfg.errors.length ? 'warning' : 'healthy';
  refreshDynamic(L);
}
X.syncCycle = syncCycle;

// ===================================================================== opérations (seul point de mutation)
const OPSX = {};
const reqName = (v, what) => { if (!v || !String(v).trim()) throw new Error(`Le champ « ${what} » est obligatoire.`); };
const upnOk = (L, upn) => { const m = /^([A-Za-z0-9._'-]+)@([A-Za-z0-9.-]+)$/.exec(upn || ''); if (!m) throw new Error('Le nom d\'utilisateur principal n\'est pas valide (format : prenom.nom@domaine).'); const dom = m[2].toLowerCase(); if (!L.tenant.domains.some(d => d.name === dom && /Vérifié|Disponible/.test(d.status))) throw new Error(`Le domaine « ${dom} » n'est pas un domaine vérifié du tenant.`); if (L.users.some(u => !u.deleted && u.upn.toLowerCase() === upn.toLowerCase())) throw new Error(`Un autre objet avec la même valeur de propriété « userPrincipalName » existe déjà.`); };

OPSX['user.create'] = (L, a) => {
  reqName(a.displayName, 'Nom complet'); upnOk(L, a.upn);
  const u = baseUser(L, { id: gid('nu:' + a.upn + L.seq++), upn: a.upn, displayName: a.displayName, givenName: a.givenName || '', surname: a.surname || '', mailNickname: a.mailNickname || a.upn.split('@')[0], department: a.department || '', jobTitle: a.jobTitle || '', city: a.city || '', office: a.office || '', usageLocation: a.usageLocation || '', companyName: a.companyName == null ? 'Aurora' : a.companyName, employeeId: a.employeeId || '', enabled: a.enabled !== false, userType: 'Member', source: 'cloud', created: now(L), lastSignIn: 0, licenses: a.licenses || [], manager: a.manager || null, pwdChanged: now(L), forceChange: a.forceChange !== false });
  L.users.push(u);
  for (const g of a.groups || []) { const gg = Q.group(L, g); if (gg && gg.membership === 'assigned') gg.members.push(u.id); }
  for (const r of a.roles || []) L.assign.push({ id: gid('asg' + L.seq++), roleId: RID(r) || r, principalId: u.id, type: 'active', scope: '/', start: now(L), end: null, via: 'direct' });
  refreshDynamic(L);
  audit(L, { service: 'Core Directory', cat: 'UserManagement', activity: 'Add user', targets: [u.upn], props: [['AccountEnabled', '', String(u.enabled)], ['DisplayName', '', u.displayName], ['Department', '', u.department], ['UserPrincipalName', '', u.upn]] });
  if (u.licenses.length) audit(L, { service: 'Core Directory', cat: 'UserManagement', activity: 'Change user license', targets: [u.upn] });
  return u;
};
const USER_FIELDS = { displayName: 'DisplayName', givenName: 'GivenName', surname: 'Surname', department: 'Department', jobTitle: 'JobTitle', city: 'City', office: 'PhysicalDeliveryOfficeName', usageLocation: 'UsageLocation', companyName: 'CompanyName', employeeId: 'EmployeeId', enabled: 'AccountEnabled', country: 'Country', mailNickname: 'MailNickname', manager: 'Manager' };
OPSX['user.update'] = (L, a) => {
  const u = Q.user(L, a.id); if (!u) throw new Error('Utilisateur introuvable.');
  const props = [];
  for (const k in a.patch) {
    if (!(k in USER_FIELDS) && k !== 'licenses' && k !== 'upn') continue;
    if (u.source === 'ad' && k !== 'licenses' && k !== 'usageLocation') throw new Error(`Unable to update the specified properties for on-premises mastered Directory Sync objects or objects currently undergoing migration. (« ${USER_FIELDS[k] || k} » : ce compte est synchronisé depuis Active Directory, modifie-le dans l'AD, la source d'autorité.)`);
    if (k === 'upn') { upnOk(L, a.patch.upn); props.push(['UserPrincipalName', u.upn, a.patch.upn]); u.upn = a.patch.upn; continue; }
    const old = u[k]; u[k] = a.patch[k]; props.push([USER_FIELDS[k] || 'AssignedLicense', String(old ?? ''), String(a.patch[k] ?? '')]);
  }
  refreshDynamic(L);
  if (props.length) audit(L, { service: 'Core Directory', cat: 'UserManagement', activity: props.some(p => p[0] === 'AccountEnabled') && props.length === 1 ? (u.enabled ? 'Enable account' : 'Disable account') : 'Update user', targets: [u.upn], props });
  return u;
};
OPSX['user.delete'] = (L, a) => { const u = Q.user(L, a.id); if (!u) throw new Error('Utilisateur introuvable.'); if (u.source === 'ad') throw new Error('Cet utilisateur est synchronisé depuis Active Directory : supprime-le (ou sors-le de l\'étendue) côté AD.'); if (u.id === L.me) throw new Error('Tu ne peux pas supprimer ton propre compte.'); u.deleted = true; u.deletedAt = now(L); L.assign = L.assign.filter(x => x.principalId !== u.id); for (const g of L.groups) g.members = g.members.filter(m => m !== u.id); audit(L, { service: 'Core Directory', cat: 'UserManagement', activity: 'Delete user', targets: [u.upn] }); };
OPSX['user.restore'] = (L, a) => { const u = L.users.find(x => x.id === a.id); if (!u) throw new Error('Introuvable'); u.deleted = false; refreshDynamic(L); audit(L, { service: 'Core Directory', cat: 'UserManagement', activity: 'Restore user', targets: [u.upn] }); };
OPSX['user.resetPassword'] = (L, a) => { const u = Q.user(L, a.id); if (u.source === 'ad' && !a.writeback) throw new Error('Réinitialisation impossible ici : le mot de passe de ce compte synchronisé est géré dans Active Directory (ou active la réécriture du mot de passe).'); u.pwdChanged = now(L); u.forceChange = true; audit(L, { service: 'Core Directory', cat: 'UserManagement', activity: 'Reset user password', targets: [u.upn] }); return 'Xv' + (hash(u.id + L.seq) % 9000 + 1000) + 'qT!' + (hash('p' + L.seq) % 90 + 10); };
OPSX['user.revokeSessions'] = (L, a) => { const u = Q.user(L, a.id); u.revoked = now(L); audit(L, { service: 'Core Directory', cat: 'UserManagement', activity: 'Invalidate all refresh tokens for user', targets: [u.upn] }); };
OPSX['user.addMethod'] = (L, a) => {
  const u = Q.user(L, a.id); if (!u) throw new Error('Utilisateur introuvable.');
  if (a.type === 'tap') {
    const p = L.authm.methods.tap; if (!p.enabled || !methodEnabledFor(L, 'tap', u)) throw new Error('La méthode Passe d\'accès temporaire n\'est pas activée pour cet utilisateur dans la stratégie de méthodes d\'authentification.');
    const life = +a.life || p.defLife; if (life < p.minLife || life > p.maxLife) throw new Error(`La durée doit être comprise entre ${p.minLife} et ${p.maxLife} minutes.`);
    u.methods = u.methods.filter(m => m.type !== 'tap');
    const code = 'Aur' + String(hash(u.id + L.seq) % 100000).padStart(5, '0').replace(/(\d{2})(\d{3})/, '$1k$2');
    const m = { id: gid('tap' + u.id + L.seq++), type: 'tap', created: now(L), start: a.start || now(L), life, oneTime: a.oneTime != null ? !!a.oneTime : p.oneTime, code: code.slice(0, p.length).padEnd(p.length, 'x'), used: false };
    u.methods.push(m);
    audit(L, { service: 'Authentication Methods', cat: 'UserManagement', activity: 'Admin registered temporary access pass method for user', targets: [u.upn] });
    return m;
  }
  if (a.type === 'sms' || a.type === 'phone') { addMethod(u, 'sms', { phone: a.phone || '+33 6•••••• 00' }, now(L)); audit(L, { service: 'Authentication Methods', cat: 'UserManagement', activity: 'Admin registered phone method for user', targets: [u.upn] }); return; }
  if (a.type === 'email') { addMethod(u, 'email', { email: a.email }, now(L)); audit(L, { service: 'Authentication Methods', cat: 'UserManagement', activity: 'Admin registered email method for user', targets: [u.upn] }); return; }
  if (a.type === 'fido2' || a.type === 'authenticator') { // utilisé par le simulateur (inscription par l'utilisateur)
    if (!methodEnabledFor(L, a.type, u)) throw new Error('Méthode non autorisée pour cet utilisateur par la stratégie de méthodes d\'authentification.');
    addMethod(u, a.type, a.type === 'fido2' ? { model: a.model || 'YubiKey 5C NFC', aaguid: 'ee882879-721c-4913-9775-3dfcce97072a', kind: 'device-bound' } : { device: a.device || 'iPhone 16' }, now(L));
    audit(L, { service: 'Authentication Methods', cat: 'UserManagement', activity: a.type === 'fido2' ? 'User registered Fido2 Authentication Method' : 'User registered security info', by: u.upn, targets: [u.upn] });
    return;
  }
  throw new Error('Type de méthode non pris en charge.');
};
OPSX['user.removeMethod'] = (L, a) => { const u = Q.user(L, a.id); const m = u.methods.find(x => x.id === a.methodId); if (!m) throw new Error('Méthode introuvable.'); if (m.type === 'password') throw new Error('Le mot de passe ne peut pas être supprimé.'); u.methods = u.methods.filter(x => x !== m); audit(L, { service: 'Authentication Methods', cat: 'UserManagement', activity: 'Admin deleted ' + m.type + ' authentication method for user', targets: [u.upn] }); };
OPSX['user.requireReregister'] = (L, a) => { const u = Q.user(L, a.id); u.methods = u.methods.filter(m => !['authenticator', 'sms', 'voice', 'swoath'].includes(m.type)); audit(L, { service: 'Authentication Methods', cat: 'UserManagement', activity: 'Admin required user to re-register MFA', targets: [u.upn] }); };

OPSX['group.create'] = (L, a) => {
  reqName(a.name, 'Nom du groupe');
  if (L.groups.some(g => !g.deleted && norm(g.name) === norm(a.name)) && a.type !== 'm365') { /* Entra autorise les doublons de nom, on prévient seulement */ }
  if (a.membership === 'dynamic') { try { parseRule(a.rule); } catch (e) { throw new Error('Règle d\'appartenance dynamique non valide : ' + e.message); } }
  if (a.membership === 'dynamic' && a.roleAssignable) throw new Error('Un groupe auquel des rôles peuvent être attribués ne peut pas avoir une appartenance dynamique.');
  const g = { id: gid('ng:' + a.name + L.seq++), name: a.name.trim(), desc: a.desc || '', type: a.type || 'security', membership: a.membership || 'assigned', rule: a.rule || '', members: [], owners: (a.owners || [L.me]).slice(), source: 'cloud', roleAssignable: !!a.roleAssignable, created: now(L), mail: a.type === 'm365' ? slug(a.name).replace(/\./g, '-') + '@' + DOMAIN : '', kind: 'user', processing: 'Mise à jour terminée' };
  if (g.membership === 'assigned') g.members = (a.members || []).map(m => (Q.user(L, m) || Q.group(L, m) || { id: m }).id).filter(Boolean);
  L.groups.push(g); refreshDynamic(L);
  audit(L, { service: 'Core Directory', cat: 'GroupManagement', activity: 'Add group', targets: [g.name], props: [['DisplayName', '', g.name], ['MembershipRule', '', g.rule], ['GroupTypes', '', g.membership === 'dynamic' ? 'DynamicMembership' : '']] });
  for (const m of g.members) audit(L, { service: 'Core Directory', cat: 'GroupManagement', activity: 'Add member to group', targets: [Q.name(L, m), g.name] });
  return g;
};
OPSX['group.update'] = (L, a) => {
  const g = Q.group(L, a.id); if (!g) throw new Error('Groupe introuvable.'); if (g.source === 'ad' && (a.patch.name || a.patch.rule)) throw new Error('Ce groupe est synchronisé depuis Active Directory : modifie-le côté AD.');
  if (a.patch.rule != null) { try { parseRule(a.patch.rule); } catch (e) { throw new Error('Règle d\'appartenance dynamique non valide : ' + e.message); } }
  const props = []; for (const k of ['name', 'desc', 'rule', 'membership']) if (a.patch[k] != null && a.patch[k] !== g[k]) { props.push([k === 'rule' ? 'MembershipRule' : k === 'name' ? 'DisplayName' : k === 'desc' ? 'Description' : 'GroupTypes', g[k], a.patch[k]]); g[k] = a.patch[k]; }
  if (a.patch.membership === 'assigned') g.rule = '';
  refreshDynamic(L); audit(L, { service: 'Core Directory', cat: 'GroupManagement', activity: 'Update group', targets: [g.name], props });
};
OPSX['group.delete'] = (L, a) => { const g = Q.group(L, a.id); if (g.source === 'ad') throw new Error('Groupe synchronisé : supprime-le dans Active Directory.'); g.deleted = true; L.assign = L.assign.filter(x => x.principalId !== g.id); audit(L, { service: 'Core Directory', cat: 'GroupManagement', activity: 'Delete group', targets: [g.name] }); };
OPSX['group.addMember'] = (L, a) => {
  const g = Q.group(L, a.id); if (!g) throw new Error('Groupe introuvable.');
  if (g.membership === 'dynamic') throw new Error('Impossible d\'ajouter des membres manuellement : l\'appartenance de ce groupe est dynamique (gérée par sa règle).');
  if (g.source === 'ad') throw new Error('Ce groupe est synchronisé depuis Active Directory : ajoute le membre dans l\'AD.');
  const o = Q.user(L, a.member) || Q.group(L, a.member) || Q.dev(L, a.member); if (!o) throw new Error('Objet introuvable.');
  if (g.members.includes(o.id)) throw new Error('One or more added object references already exist for the following modified properties: \'members\'.');
  g.members.push(o.id); refreshDynamic(L);
  audit(L, { service: 'Core Directory', cat: 'GroupManagement', activity: 'Add member to group', targets: [o.upn || o.name, g.name] });
};
OPSX['group.removeMember'] = (L, a) => { const g = Q.group(L, a.id); if (g.membership === 'dynamic') throw new Error('Appartenance dynamique : modifie la règle ou les attributs de l\'utilisateur.'); if (g.source === 'ad') throw new Error('Groupe synchronisé depuis l\'AD.'); g.members = g.members.filter(m => m !== a.member); audit(L, { service: 'Core Directory', cat: 'GroupManagement', activity: 'Remove member from group', targets: [Q.name(L, a.member), g.name] }); };
OPSX['group.addOwner'] = (L, a) => { const g = Q.group(L, a.id); const u = Q.user(L, a.owner); if (!g.owners.includes(u.id)) g.owners.push(u.id); audit(L, { service: 'Core Directory', cat: 'GroupManagement', activity: 'Add owner to group', targets: [u.upn, g.name] }); };

OPSX['role.assign'] = (L, a) => {
  const r = Q.role(L, a.roleId); if (!r) throw new Error('Rôle introuvable.');
  const o = Q.user(L, a.principal) || Q.group(L, a.principal); if (!o) throw new Error('Principal introuvable.');
  if (o.members && !o.roleAssignable) throw new Error('Ce groupe ne peut pas recevoir de rôle : l\'option « Des rôles Microsoft Entra peuvent être attribués au groupe » n\'a pas été activée à sa création.');
  const type = a.type || 'active';
  if (type === 'eligible' && !L.tenant.p2) throw new Error('Les attributions éligibles nécessitent Privileged Identity Management (licence Microsoft Entra ID P2 ou ID Governance).');
  if (L.assign.some(x => x.roleId === r.id && x.principalId === o.id && x.type === type)) throw new Error('Cette attribution existe déjà.');
  const asg = { id: gid('asg' + L.seq++), roleId: r.id, principalId: o.id, type, scope: '/', start: now(L), end: a.hours ? now(L) + a.hours * H : (a.days ? now(L) + a.days * D : null), via: L.tenant.p2 ? 'pim' : 'direct', just: a.just || '' };
  L.assign.push(asg);
  audit(L, { service: type === 'eligible' || L.tenant.p2 ? 'PIM' : 'Core Directory', cat: 'RoleManagement', activity: type === 'eligible' ? 'Add eligible member to role in PIM completed (permanent)' : 'Add member to role', targets: [o.upn || o.name, r.name] });
  return asg;
};
OPSX['role.unassign'] = (L, a) => {
  const x = L.assign.find(s => s.id === a.id); if (!x) throw new Error('Attribution introuvable.');
  const r = Q.role(L, x.roleId);
  if (x.roleId === GA && x.type === 'active') { const left = Q.roleMembers(L, GA).filter(s => s.id !== x.id); if (!left.length) throw new Error('Impossible de retirer le dernier Administrateur général du tenant.'); }
  if (x.principalId === L.me && x.roleId === GA && !a.force) { const others = Q.rolesOf(L, L.me).filter(s => s.roleId === GA && s.id !== x.id); if (!others.length && !a.confirmSelf) throw new Error('Tu es sur le point de retirer ton propre rôle d\'Administrateur général : tu perdrais l\'accès à cette console.'); }
  L.assign = L.assign.filter(s => s !== x);
  audit(L, { service: L.tenant.p2 ? 'PIM' : 'Core Directory', cat: 'RoleManagement', activity: 'Remove member from role', targets: [Q.name(L, x.principalId), r.name] });
};
OPSX['pim.activate'] = (L, a) => {
  const x = L.assign.find(s => s.id === a.id && s.type === 'eligible'); if (!x) throw new Error('Attribution éligible introuvable.');
  if (!a.just || a.just.trim().length < 5) throw new Error('Une justification est requise pour activer ce rôle.');
  const act = { id: gid('act' + L.seq++), roleId: x.roleId, principalId: x.principalId, type: 'active', scope: '/', start: now(L), end: now(L) + (a.hours || 4) * H, via: 'pim-activation', just: a.just };
  L.assign.push(act);
  audit(L, { service: 'PIM', cat: 'RoleManagement', activity: 'Add member to role completed (PIM activation)', targets: [Q.name(L, x.principalId), Q.role(L, x.roleId).name], props: [['Justification', '', a.just], ['Durée', '', (a.hours || 4) + ' h']] });
};
OPSX['tenant.securityDefaults'] = (L, a) => {
  if (a.on && L.ca.some(p => p.state === 'enabled' && !p.ms)) throw new Error('Les paramètres de sécurité par défaut ne peuvent pas être activés tant que des stratégies d\'accès conditionnel sont activées.');
  L.tenant.securityDefaults = !!a.on; audit(L, { service: 'Core Directory', cat: 'Policy', activity: 'Update policy', targets: ['Paramètres de sécurité par défaut'], props: [['IsEnabled', String(!a.on), String(!!a.on)], ['Raison', '', a.reason || '']] });
};
OPSX['tenant.p2trial'] = (L) => { if (L.tenant.p2) return; L.tenant.p2 = 'trial'; const s = L.skus.find(x => x.id === 'P2_TRIAL'); s.total = 100; s.until = now(L) + 30 * D; audit(L, { service: 'Core Directory', cat: 'DirectoryManagement', activity: 'Add subscription', targets: ['Microsoft Entra ID P2 (essai, 30 jours)'] }); };
OPSX['tenant.update'] = (L, a) => { for (const k in a.patch) { const old = L.tenant[k]; L.tenant[k] = a.patch[k]; audit(L, { service: 'Core Directory', cat: 'Policy', activity: 'Update policy', targets: [k], props: [[k, String(old), String(a.patch[k])]] }); } };

OPSX['authm.update'] = (L, a) => {
  const m = L.authm.methods[a.method]; if (!m) throw new Error('Méthode inconnue.');
  const p = a.patch, props = [];
  for (const k in p) { props.push([k, JSON.stringify(m[k]), JSON.stringify(p[k])]); m[k] = clone(p[k]); }
  audit(L, { service: 'Authentication Methods', cat: 'Policy', activity: 'Update authentication methods policy', targets: [X.METHOD_LABEL[a.method]], props });
};
OPSX['authm.migration'] = (L, a) => { const old = L.authm.migration; L.authm.migration = a.state; audit(L, { service: 'Authentication Methods', cat: 'Policy', activity: 'Update authentication methods policy', targets: ['Migration des stratégies héritées'], props: [['PolicyMigrationState', old, a.state]] }); };
OPSX['authm.campaign'] = (L, a) => { Object.assign(L.authm.campaign, a.patch); audit(L, { service: 'Authentication Methods', cat: 'Policy', activity: 'Update registration campaign', targets: ['Campagne d\'inscription'] }); };
OPSX['strength.create'] = (L, a) => { reqName(a.name, 'Nom'); if (!a.ok || !a.ok.length) throw new Error('Sélectionne au moins une combinaison de méthodes.'); const s = { id: gid('str' + a.name + L.seq++), name: a.name, desc: a.desc || '', builtIn: false, ok: a.ok.slice() }; L.authm.customStrengths.push(s); audit(L, { service: 'Conditional Access', cat: 'Policy', activity: 'Add authentication strength policy', targets: [s.name] }); return s; };

const caValidate = (L, p) => {
  reqName(p.name, 'Nom');
  if (L.ca.some(x => x.id !== p.id && norm(x.name) === norm(p.name))) throw new Error('Une stratégie porte déjà ce nom.');
  if (p.users.inc.mode === 'none') throw new Error('Sélectionne au moins un utilisateur, groupe ou rôle (Affectations > Utilisateurs).');
  if (p.users.inc.mode === 'select' && !p.users.inc.guests && !p.users.inc.users.length && !p.users.inc.groups.length && !p.users.inc.roles.length) throw new Error('Sélectionne au moins un utilisateur, groupe ou rôle à inclure.');
  if (p.apps.mode === 'none' || (p.apps.mode === 'select' && !p.apps.inc.length)) throw new Error('Sélectionne au moins une ressource cible.');
  if (p.grant.mode === 'none' && !p.session.sif && !p.session.persistent) throw new Error('Configure au moins un contrôle d\'accès (Accorder ou Session).');
  if (p.grant.mode === 'grant' && !['mfa', 'strength', 'compliant', 'hybrid', 'approvedApp', 'appProtection', 'pwdChange'].some(k => p.grant[k])) throw new Error('Sélectionne au moins un contrôle d\'octroi, ou « Bloquer l\'accès ».');
  if (p.grant.mfa && p.grant.strength) throw new Error('« Exiger l\'authentification multifacteur » et « Exiger la force d\'authentification » ne peuvent pas être sélectionnés ensemble.');
  if (L.tenant.securityDefaults && p.state === 'enabled') throw new Error('Désactive d\'abord les paramètres de sécurité par défaut : ils sont incompatibles avec des stratégies d\'accès conditionnel activées.');
};
X.caValidate = caValidate;
OPSX['ca.create'] = (L, a) => {
  const p = caNormalize(Object.assign({}, a.policy, { id: gid('nca:' + a.policy.name + L.seq++), created: now(L), modified: now(L) }));
  caValidate(L, p); L.ca.push(p);
  audit(L, { service: 'Conditional Access', cat: 'Policy', activity: 'Add conditional access policy', targets: [p.name], props: [['State', '', p.state]] });
  return p;
};
OPSX['ca.update'] = (L, a) => {
  const i = L.ca.findIndex(x => x.id === a.id); if (i < 0) throw new Error('Stratégie introuvable.');
  const old = L.ca[i]; const p = caNormalize(Object.assign({}, a.policy, { id: old.id, created: old.created, modified: now(L), ms: old.ms }));
  caValidate(L, p); L.ca[i] = p;
  audit(L, { service: 'Conditional Access', cat: 'Policy', activity: 'Update conditional access policy', targets: [p.name], props: old.state !== p.state ? [['State', old.state, p.state]] : [] });
  return p;
};
OPSX['ca.delete'] = (L, a) => { const p = Q.ca(L, a.id); if (p.ms) throw new Error('Les stratégies gérées par Microsoft ne peuvent pas être supprimées (tu peux les désactiver).'); L.ca = L.ca.filter(x => x !== p); audit(L, { service: 'Conditional Access', cat: 'Policy', activity: 'Delete conditional access policy', targets: [p.name] }); };
OPSX['loc.create'] = (L, a) => {
  reqName(a.name, 'Nom');
  if (a.type === 'ip') { if (!a.ranges || !a.ranges.length) throw new Error('Ajoute au moins une plage IPv4 au format CIDR.'); for (const r of a.ranges) if (!/^\d{1,3}(\.\d{1,3}){3}\/\d{1,2}$/.test(r)) throw new Error(`« ${r} » n'est pas une plage CIDR valide (ex. 203.0.113.0/27).`); }
  else if (!a.countries || !a.countries.length) throw new Error('Sélectionne au moins un pays.');
  const l = { id: gid('nloc' + a.name + L.seq++), name: a.name, type: a.type, ranges: a.ranges || [], countries: a.countries || [], trusted: !!a.trusted, unknown: !!a.unknown, created: now(L) };
  L.locs.push(l); audit(L, { service: 'Conditional Access', cat: 'Policy', activity: 'Add named location', targets: [l.name] }); return l;
};
OPSX['loc.update'] = (L, a) => { const l = Q.loc(L, a.id); Object.assign(l, a.patch); audit(L, { service: 'Conditional Access', cat: 'Policy', activity: 'Update named location', targets: [l.name] }); };
OPSX['loc.delete'] = (L, a) => { const l = Q.loc(L, a.id); if (L.ca.some(p => p.net.incSel.includes(l.id) || p.net.excSel.includes(l.id))) throw new Error('Cet emplacement est utilisé par une stratégie d\'accès conditionnel.'); L.locs = L.locs.filter(x => x !== l); audit(L, { service: 'Conditional Access', cat: 'Policy', activity: 'Delete named location', targets: [l.name] }); };

OPSX['app.create'] = (L, a) => {
  reqName(a.name, 'Nom');
  const gal = X.GALLERY.find(x => x.id === a.gallery);
  const ap = { id: gid('nsp' + a.name + L.seq++), appId: gid('napp' + a.name + L.seq), name: a.name, gallery: a.gallery || null, kind: gal ? 'gallery' : 'own', publisher: gal ? gal.pub : 'Aurora', sso: 'none', assignReq: false, visible: true, assigned: [], owners: [L.me], created: now(L), saml: null, enabled: true, homepage: '', certExp: null, color: gal ? gal.color : '#5c2d91', perms: [] };
  L.apps.push(ap); audit(L, { service: 'Core Directory', cat: 'ApplicationManagement', activity: 'Add service principal', targets: [ap.name] }); return ap;
};
OPSX['app.update'] = (L, a) => { const ap = Q.app(L, a.id); const props = []; for (const k in a.patch) { props.push([k, JSON.stringify(ap[k]), JSON.stringify(a.patch[k])]); ap[k] = clone(a.patch[k]); } if (a.patch.sso === 'saml' && !ap.certExp) ap.certExp = now(L) + 3 * 365 * D; audit(L, { service: 'Core Directory', cat: 'ApplicationManagement', activity: 'Update service principal', targets: [ap.name], props }); };
OPSX['app.assign'] = (L, a) => { const ap = Q.app(L, a.id); const o = Q.user(L, a.principal) || Q.group(L, a.principal); if (!o) throw new Error('Principal introuvable.'); if (ap.assigned.some(x => x.id === o.id)) throw new Error('Cet utilisateur ou ce groupe est déjà affecté.'); ap.assigned.push({ id: o.id, role: 'Accès par défaut' }); audit(L, { service: 'Core Directory', cat: 'ApplicationManagement', activity: 'Add app role assignment grant to ' + (o.upn ? 'user' : 'group'), targets: [o.upn || o.name, ap.name] }); };
OPSX['app.unassign'] = (L, a) => { const ap = Q.app(L, a.id); ap.assigned = ap.assigned.filter(x => x.id !== a.principal); audit(L, { service: 'Core Directory', cat: 'ApplicationManagement', activity: 'Remove app role assignment from group', targets: [Q.name(L, a.principal), ap.name] }); };
OPSX['app.delete'] = (L, a) => { const ap = Q.app(L, a.id); L.apps = L.apps.filter(x => x !== ap); audit(L, { service: 'Core Directory', cat: 'ApplicationManagement', activity: 'Remove service principal', targets: [ap.name] }); };
OPSX['appreg.create'] = (L, a) => { reqName(a.name, 'Nom'); const r = { id: gid('nreg' + a.name + L.seq++), appId: gid('nregapp' + a.name + L.seq), name: a.name, audience: a.audience || 'single', redirects: a.redirect ? [{ p: a.platform || 'web', uri: a.redirect }] : [], secrets: [], perms: [{ api: 'Microsoft Graph', perm: 'User.Read', type: 'Déléguée', consent: false }], created: now(L), owners: [L.me] }; L.appRegs.push(r); L.apps.push({ id: gid('regsp' + r.id), appId: r.appId, name: r.name, kind: 'own', publisher: 'Aurora', sso: 'oidc', assignReq: false, visible: true, assigned: [], owners: [L.me], created: now(L), saml: null, enabled: true, homepage: '', certExp: null, color: '#5c2d91', perms: [] }); audit(L, { service: 'Core Directory', cat: 'ApplicationManagement', activity: 'Add application', targets: [r.name] }); return r; };
OPSX['appreg.update'] = (L, a) => { const r = L.appRegs.find(x => x.id === a.id); Object.assign(r, clone(a.patch)); audit(L, { service: 'Core Directory', cat: 'ApplicationManagement', activity: 'Update application', targets: [r.name] }); };
OPSX['appreg.consent'] = (L, a) => { const r = L.appRegs.find(x => x.id === a.id); r.perms.forEach(p => p.consent = true); audit(L, { service: 'Core Directory', cat: 'ApplicationManagement', activity: 'Consent to application', targets: [r.name] }); };
OPSX['appreg.addSecret'] = (L, a) => { const r = L.appRegs.find(x => x.id === a.id); const s = { id: gid('sec' + L.seq++), desc: a.desc || 'secret', exp: now(L) + (a.days || 180) * D, hint: 'Ab' + (hash(L.seq + 'h') % 90 + 10) + '~', value: 'Ab' + (hash(L.seq + 'v') % 90 + 10) + '~' + gid('val' + L.seq).replace(/-/g, '').slice(0, 30) }; r.secrets.push(s); audit(L, { service: 'Core Directory', cat: 'ApplicationManagement', activity: 'Update application – Certificates and secrets management', targets: [r.name] }); return s; };
OPSX['appreg.removeSecret'] = (L, a) => { const r = L.appRegs.find(x => x.id === a.id); r.secrets = r.secrets.filter(s => s.id !== a.secret); audit(L, { service: 'Core Directory', cat: 'ApplicationManagement', activity: 'Update application – Certificates and secrets management', targets: [r.name] }); };
OPSX['appreg.removePerm'] = (L, a) => { const r = L.appRegs.find(x => x.id === a.id); r.perms = r.perms.filter(p => p.perm !== a.perm); audit(L, { service: 'Core Directory', cat: 'ApplicationManagement', activity: 'Remove delegated permission grant', targets: [r.name], props: [['Permission', a.perm, '']] }); };
OPSX['appreg.addPerm'] = (L, a) => { const r = L.appRegs.find(x => x.id === a.id); if (r.perms.some(p => p.perm === a.perm)) throw new Error('Autorisation déjà présente.'); r.perms.push({ api: 'Microsoft Graph', perm: a.perm, type: a.type || 'Déléguée', consent: false }); audit(L, { service: 'Core Directory', cat: 'ApplicationManagement', activity: 'Update application', targets: [r.name] }); };
OPSX['device.update'] = (L, a) => { const d = Q.dev(L, a.id); Object.assign(d, a.patch); refreshDynamic(L); audit(L, { service: 'Core Directory', cat: 'Device', activity: a.patch.enabled === false ? 'Disable device' : 'Update device', targets: [d.name] }); };

OPSX['sync.create'] = (L, a) => {
  const ag = L.sync.cloud.agents.find(x => x.domain === a.domain && x.status === 'active'); if (!ag) throw new Error('Aucun agent d\'approvisionnement actif pour ce domaine. Installe l\'agent sur un serveur joint au domaine.');
  if (L.sync.cloud.configs.some(c => c.domain === a.domain)) throw new Error('Une configuration existe déjà pour ce domaine.');
  const c = { id: gid('cfg' + a.domain + L.seq++), domain: a.domain, status: 'notStarted', enabled: false, scope: { mode: 'all', ous: [] }, phs: a.phs !== false, notif: '', threshold: 500, thresholdOn: true, last: null, errors: [], stats: null, created: now(L) };
  L.sync.cloud.configs.push(c); audit(L, { service: 'Microsoft Entra Cloud Sync', cat: 'ProvisioningManagement', activity: 'Add provisioning configuration', targets: [a.domain] }); return c;
};
OPSX['sync.update'] = (L, a) => { const c = L.sync.cloud.configs.find(x => x.id === a.id); if (!c) throw new Error('Configuration introuvable.'); for (const k in a.patch) c[k] = clone(a.patch[k]); audit(L, { service: 'Microsoft Entra Cloud Sync', cat: 'ProvisioningManagement', activity: 'Update provisioning configuration', targets: [c.domain], props: Object.keys(a.patch).map(k => [k, '', JSON.stringify(a.patch[k])]) }); if (c.enabled) syncCycle(L, c); };
OPSX['sync.enable'] = (L, a) => { const c = L.sync.cloud.configs.find(x => x.id === a.id); c.enabled = !!a.on; c.status = a.on ? 'healthy' : 'disabled'; audit(L, { service: 'Microsoft Entra Cloud Sync', cat: 'ProvisioningManagement', activity: a.on ? 'Enable provisioning configuration' : 'Disable provisioning configuration', targets: [c.domain] }); if (c.enabled) syncCycle(L, c); };
OPSX['sync.restart'] = (L, a) => { const c = L.sync.cloud.configs.find(x => x.id === a.id); if (!c.enabled) throw new Error('La configuration est désactivée : active-la d\'abord.'); syncCycle(L, c); audit(L, { service: 'Microsoft Entra Cloud Sync', cat: 'ProvisioningManagement', activity: 'Restart provisioning', targets: [c.domain] }); };

OPSX['signin.simulate'] = (L, a) => simulateSignIn(L, a);
OPSX['event'] = (L, a) => { L.events.push(Object.assign({ t: now(L) }, a)); };
OPSX['ps.connect'] = (L, a) => {
  const me = L.users.find(u => u.id === L.me);
  const log = simulateSignIn(L, { user: me.id, app: 'GraphCLI', client: 'mobileDesktop', platform: 'linux', country: 'FR', city: 'Paris', device: null });
  if (log.status !== 'success') { const e = new Error(`AADSTS${log.code}: ${log.reason}`); e.signin = log; throw e; }
  const prev = L.ps.scopes || [];
  L.ps.connected = true; L.ps.account = me.upn; L.ps.scopes = Array.from(new Set(['openid', 'profile', 'User.Read', 'email'].concat(prev, a.scopes || [])));
  const sp = L.apps.find(x => x.name === 'Microsoft Graph Command Line Tools'); if (sp) sp.perms = Array.from(new Set(sp.perms.concat(a.scopes || [])));
  if ((a.scopes || []).some(s => !prev.includes(s))) audit(L, { service: 'Core Directory', cat: 'ApplicationManagement', activity: 'Consent to application', targets: ['Microsoft Graph Command Line Tools'], props: [['Scopes', prev.join(' '), L.ps.scopes.join(' ')]] });
  return log;
};
OPSX['ps.disconnect'] = (L) => { L.ps.connected = false; };
X.OPS = OPSX;

function act(L, op, a = {}) {
  const f = OPSX[op]; if (!f) throw new Error('Opération inconnue : ' + op);
  const rec = { op, a: clone(a), t: L._replay ? L._replay : L._setup ? L._clock : Date.now() };
  const save = L._clock; L._clock = rec.t;
  try { const r = f(L, a); if (!L._replaying && !L._setup) L.ops.push(rec); return r; }
  finally { L._clock = save; }
}
X.act = act;

// ===================================================================== création d'une instance de lab
function createLab(spec = {}, opts = {}) {
  const L = { spec, ops: [], seq: 1, t0: opts.t0 || Date.now(), ui: { route: (spec.console && spec.console.start) || 'home' } };
  const save = L._clock; L._clock = L.t0;
  buildBase(L);
  L._setup = true;
  if (typeof spec.setup === 'function') spec.setup(L, X);
  refreshDynamic(L);
  if (!spec.noSeed) seedSignins(L, spec.seedSignins || 90);
  if (typeof spec.after === 'function') spec.after(L, X);
  L._setup = false; L._clock = save; L.seq = Math.max(L.seq, 1000);
  return L;
}
X.createLab = createLab;
X.snapshot = L => JSON.stringify({ v: 1, t0: L.t0, ops: L.ops, route: L.ui && L.ui.route, ps: L.ps && L.ps.history ? L.ps.history.slice(-200) : [] });
X.restore = (spec, json) => {
  let d; try { d = typeof json === 'string' ? JSON.parse(json) : json; } catch (e) { return createLab(spec); }
  if (!d || d.v !== 1) return createLab(spec);
  const L = createLab(spec, { t0: d.t0 });
  L._replaying = true;
  for (const r of d.ops || []) { try { L._replay = r.t; act(L, r.op, r.a); L.ops.push(r); } catch (e) { /* opération devenue invalide : ignorée */ } }
  L._replaying = false; delete L._replay;
  if (d.route) L.ui.route = d.route;
  if (d.ps) L.ps.history = d.ps;
  return L;
};

// ===================================================================== API des objectifs
X.api = {
  user: (L, k) => Q.user(L, k), group: (L, k) => Q.group(L, k), ca: (L, k) => Q.ca(L, k), app: (L, k) => Q.app(L, k),
  members: (L, g) => { const gg = Q.group(L, g); return gg ? gg.members.map(id => Q.obj(L, id)).filter(Boolean) : []; },
  hasRole: (L, u, r, type) => { const uu = Q.user(L, u); return !!uu && Q.hasRole(L, uu.id, r, type); },
  gaUsers: L => Q.gaUsers(L), rolesOf: (L, u, type) => { const uu = Q.user(L, u); return uu ? Q.rolesOf(L, uu.id, type).map(a => Q.role(L, a.roleId).name) : []; },
  event: (L, name, pred) => L.events.some(e => e.name === name && (!pred || pred(e))),
  usable: (L, u) => { const uu = Q.user(L, u); return uu ? usableMethods(L, uu) : []; },
  methodOn: (L, m, groupName) => { const x = L.authm.methods[m]; if (!x || !x.enabled) return false; if (!groupName) return true; const g = Q.group(L, groupName); return x.inc.some(t => t.t === 'all' || (g && t.id === g.id)); },
  excluded: (L, m, groupName) => { const g = Q.group(L, groupName); return !!g && L.authm.methods[m].exc.some(t => t.id === g.id); },
  findCA: (L, pred) => L.ca.find(pred) || null,
  signins: (L, pred) => L.signins.filter(pred),
};
})(typeof window !== 'undefined' ? window : globalThis);

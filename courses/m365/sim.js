/* Uptime · Microsoft 365 et collaboration — modèle du locataire « Aurora » (sans DOM).
   Un seul état L partagé par le terminal PowerShell (engine.js) et les cinq centres d'administration simulés (console.js) :
   licences et attribution par groupe, Exchange Online (boîtes, délégations, règles de flux, connecteurs, suivi des messages),
   SharePoint et OneDrive (paramètres de partage, sites, corbeille, restauration), Teams (équipes, canaux, stratégies,
   accès externe), Microsoft Purview (audit, rétention, eDiscovery), état du service, Microsoft 365 Backup, cycle de vie des groupes.
   Les erreurs levées reprennent le texte des vrais services ; la console les affiche en notification, le terminal au format PowerShell. */
(function (G) {
'use strict';
const X = G.M365 = G.M365 || {};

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
const lc = s => String(s == null ? '' : s).toLowerCase();
const clone = o => JSON.parse(JSON.stringify(o));
const MIN = 60000, H = 60 * MIN, D = 24 * H;
const T0 = Date.UTC(2026, 11, 14, 8, 30); // lundi 14 décembre 2026, 9 h 30 à Paris
X.util = { hash, gid, rng, norm, slug, lc, clone, MIN, H, D, T0 };

// ===================================================================== référentiels
const DOMAIN = 'aurora-sport.fr', INITIAL = 'aurorasport.onmicrosoft.com', SPO = 'aurorasport';
const SP_ROOT = `https://${SPO}.sharepoint.com`, SP_ADMIN = `https://${SPO}-admin.sharepoint.com`, OD_ROOT = `https://${SPO}-my.sharepoint.com`;
const TENANT_ID = '8f4c2a71-3d5e-4b19-9c0a-6e2f7d81b354';
Object.assign(X, { DOMAIN, INITIAL, SPO, SP_ROOT, SP_ADMIN, OD_ROOT, TENANT_ID });

// Plans de service (identifiants réels de Microsoft)
const PLANS = {
  EXCHANGE_S_ENTERPRISE: ['efb87545-963c-4e0d-99df-69c6916d9eb0', 'Exchange Online (Plan 2)'],
  EXCHANGE_S_DESKLESS: ['4a82b400-a79f-41a4-b4e2-e94f5787b113', 'Exchange Online Kiosk'],
  SHAREPOINTENTERPRISE: ['5dbe027f-2339-4123-9542-606e4d348a72', 'SharePoint (Plan 2)'],
  SHAREPOINTDESKLESS: ['902b47e5-dcb2-4fdc-858b-c63a90a2bdb9', 'SharePoint Kiosk'],
  TEAMS1: ['57ff2da0-773e-42df-b2af-ffb7a2317929', 'Microsoft Teams'],
  OFFICESUBSCRIPTION: ['43de0ff5-c92c-492b-9116-175376d08c38', 'Applications Microsoft 365 pour les entreprises'],
  OFFICEMOBILE_SUBSCRIPTION: ['c63d4d19-e8cb-460e-b37c-4d6c34603745', 'Office Mobile Apps pour Office 365'],
  YAMMER_ENTERPRISE: ['7547a3fe-08ee-4ccb-b430-5077c5041653', 'Viva Engage (Yammer Enterprise)'],
  INTUNE_A: ['c1ec4a95-1f05-45b3-a911-aa3fa01094f5', 'Microsoft Intune Plan 1'],
  AAD_PREMIUM: ['41781fb2-bc02-4b7c-bd55-b576c07bb09d', 'Microsoft Entra ID P1'],
  RMS_S_ENTERPRISE: ['bea4c11e-220a-4e6d-8eb8-8ea15d019f90', 'Microsoft Azure Rights Management'],
  MCOSTANDARD: ['0feaeb32-d00e-4d66-bd5a-43b5b83db82c', 'Skype Entreprise Online (Plan 2)'],
  FORMS_PLAN_E3: ['2789c901-c14e-48ab-a76a-be334d9d793a', 'Microsoft Forms (Plan E3)'],
  PROJECTWORKMANAGEMENT: ['b737dad2-2f6c-4c65-90e3-ca563267e8b9', 'Microsoft Planner'],
  SWAY: ['a23b959c-7ce8-4e57-9140-b90eb88a9e97', 'Sway'],
  BI_AZURE_P2: ['70d33638-9c74-4d01-bfd3-562de28bd4ba', 'Power BI Pro'],
};
const plan = k => ({ id: PLANS[k][0], name: k, friendly: PLANS[k][1] });
const SKUS = [
  { id: '05e9a617-0261-4cee-bb44-138d3ef5d965', part: 'SPE_E3', name: 'Microsoft 365 E3', price: 33.75,
    plans: ['EXCHANGE_S_ENTERPRISE', 'SHAREPOINTENTERPRISE', 'TEAMS1', 'OFFICESUBSCRIPTION', 'YAMMER_ENTERPRISE', 'INTUNE_A', 'AAD_PREMIUM', 'RMS_S_ENTERPRISE', 'MCOSTANDARD', 'FORMS_PLAN_E3', 'PROJECTWORKMANAGEMENT', 'SWAY'].map(plan) },
  { id: '66b55226-6b4f-492c-910c-a3b7a3c9d993', part: 'SPE_F1', name: 'Microsoft 365 F3', price: 7.5,
    plans: ['EXCHANGE_S_DESKLESS', 'SHAREPOINTDESKLESS', 'TEAMS1', 'OFFICEMOBILE_SUBSCRIPTION', 'YAMMER_ENTERPRISE', 'INTUNE_A', 'AAD_PREMIUM'].map(plan) },
  { id: 'f8a1db68-be16-40ed-86d5-cb42ce701560', part: 'POWER_BI_PRO', name: 'Power BI Pro', price: 13.6, plans: ['BI_AZURE_P2'].map(plan) },
];
X.SKUS = SKUS; X.PLANS = PLANS;
X.sku = k => SKUS.find(s => s.id === lc(k) || lc(s.part) === lc(k) || norm(s.name) === norm(k)) || null;
const E3 = SKUS[0].id, F3 = SKUS[1].id, PBI = SKUS[2].id;
X.E3 = E3; X.F3 = F3; X.PBI = PBI;

// Rôles d'administrateur proposés dans le centre d'administration Microsoft 365
const ROLES = [
  ['Global Administrator', 'Administrateur général'], ['Exchange Administrator', 'Administrateur Exchange'],
  ['SharePoint Administrator', 'Administrateur SharePoint'], ['Teams Administrator', 'Administrateur Teams'],
  ['User Administrator', 'Administrateur d\'utilisateurs'], ['License Administrator', 'Administrateur de licence'],
  ['Helpdesk Administrator', 'Administrateur du support technique'], ['Compliance Administrator', 'Administrateur de conformité'],
  ['Global Reader', 'Lecteur général'], ['Service Support Administrator', 'Administrateur du support des services'],
];
X.ROLES = ROLES;
X.roleFr = en => (ROLES.find(r => r[0] === en) || [en, en])[1];

// ===================================================================== population
const FIRST = ['Lucas', 'Emma', 'Hugo', 'Léa', 'Louis', 'Chloé', 'Gabriel', 'Manon', 'Arthur', 'Camille', 'Jules', 'Inès', 'Adam', 'Sarah', 'Raphaël', 'Jade', 'Nathan', 'Louise', 'Théo', 'Zoé', 'Tom', 'Alice', 'Paul', 'Lina', 'Maxime', 'Clara', 'Antoine', 'Juliette', 'Baptiste', 'Anaïs', 'Mathis', 'Laura', 'Romain', 'Pauline', 'Nicolas', 'Mathilde', 'Alexandre', 'Océane', 'Julien', 'Margaux', 'Élodie', 'Kevin', 'Charlotte', 'Yanis', 'Lucie', 'Mehdi', 'Amandine', 'Nora', 'Florian', 'Audrey', 'Samuel', 'Bastien', 'Émilie', 'Victor', 'Agathe'];
const LAST = ['Martin', 'Bernard', 'Thomas', 'Petit', 'Robert', 'Richard', 'Durand', 'Dubois', 'Moreau', 'Laurent', 'Simon', 'Michel', 'Lefebvre', 'Leroy', 'Roux', 'David', 'Bertrand', 'Morel', 'Fournier', 'Girard', 'Bonnet', 'Dupont', 'Lambert', 'Fontaine', 'Rousseau', 'Vincent', 'Muller', 'Lefèvre', 'Faure', 'André', 'Mercier', 'Blanc', 'Guérin', 'Boyer', 'Garnier', 'Chevalier', 'François', 'Legrand', 'Gauthier', 'Garcia', 'Perrin', 'Robin', 'Clément', 'Morin', 'Henry', 'Rousset', 'Benali', 'Nguyen', 'Marchand', 'Colin'];
const DEPTS = [
  ['Ventes', 80, ['Commercial', 'Commerciale', 'Chargé de clientèle', 'Responsable grands comptes', 'Assistante commerciale']],
  ['Logistique', 68, ['Préparateur de commandes', 'Cariste', 'Chef d\'équipe logistique', 'Gestionnaire de stock']],
  ['Production', 62, ['Technicien de production', 'Opérateur', 'Chef d\'atelier', 'Responsable qualité']],
  ['Service client', 50, ['Conseiller client', 'Conseillère client', 'Chargée SAV']],
  ['Marketing', 28, ['Chef de produit', 'Chargée de communication', 'Responsable digital', 'Graphiste']],
  ['Finance', 22, ['Comptable', 'Contrôleur de gestion', 'Assistante comptable']],
  ['Achats', 12, ['Acheteur', 'Acheteuse', 'Approvisionneur']],
  ['Ressources humaines', 13, ['Chargée de recrutement', 'Gestionnaire RH', 'Responsable formation']],
  ['Informatique', 8, ['Technicien support', 'Administrateur systèmes', 'Chef de projet informatique']],
  ['Juridique', 5, ['Juriste', 'Responsable juridique']],
  ['Direction', 6, ['Directeur commercial', 'Directrice financière', 'Directeur des opérations', 'Assistante de direction']],
  ['Boutique', 22, ['Vendeur', 'Vendeuse', 'Responsable de boutique']],
];
// comptes nommés (alignés sur les cours Entra ID, Intune et Sécurité de la messagerie)
const NAMED = [
  ['quentin.lemaire', 'Quentin Lemaire', 'Informatique', 'Administrateur réseau', 'Paris', 'ad'],
  ['adm-quentin', 'ADM Quentin Lemaire', 'Informatique', 'Compte d\'administration', 'Paris', 'cloud', { admin: true, roles: ['Global Administrator'] }],
  ['marion.chevalier', 'Marion Chevalier', 'Informatique', 'Responsable sécurité SI', 'Paris', 'ad'],
  ['adm-marion', 'ADM Marion Chevalier', 'Informatique', 'Compte d\'administration', 'Paris', 'cloud', { admin: true, roles: ['Compliance Administrator', 'Exchange Administrator'] }],
  ['julien.petit', 'Julien Petit', 'Informatique', 'Technicien support', 'Lyon', 'ad'],
  ['adm-julien', 'ADM Julien Petit', 'Informatique', 'Compte d\'administration', 'Lyon', 'cloud', { admin: true, roles: ['Helpdesk Administrator'] }],
  ['karim.haddad', 'Karim Haddad', 'Direction', 'Directeur des systèmes d\'information', 'Paris', 'ad'],
  ['sarah.lambert', 'Sarah Lambert', 'Ventes', 'Responsable grands comptes', 'Paris', 'ad'],
  ['hugo.bernard', 'Hugo Bernard', 'Logistique', 'Chef d\'équipe logistique', 'Lyon', 'ad'],
  ['camille.dubois', 'Camille Dubois', 'Marketing', 'Chargée de communication', 'Paris', 'ad'],
  ['lea.fontaine', 'Léa Fontaine', 'Ressources humaines', 'Responsable RH', 'Paris', 'ad'],
  ['paul.mercier', 'Paul Mercier', 'Achats', 'Acheteur', 'Lyon', 'ad'],
  ['isabelle.roux', 'Isabelle Roux', 'Achats', 'Responsable achats', 'Lyon', 'ad'],
  ['emma.laurent', 'Emma Laurent', 'Marketing', 'Stagiaire marketing', 'Paris', 'cloud'],
  ['gerard.blanc', 'Gérard Blanc', 'Production', 'Chef d\'atelier', 'Lyon', 'ad'],
  ['nadia.ziani', 'Nadia Ziani', 'Service client', 'Superviseure service client', 'Lyon', 'ad'],
  ['kevin.morel', 'Kevin Morel', 'Service client', 'Conseiller client', 'Lyon', 'ad'],
  ['olivier.masson', 'Olivier Masson', 'Logistique', 'Cariste', 'Lyon', 'ad'],
  ['chloe.vasseur', 'Chloé Vasseur', 'Événementiel', 'Responsable événementiel', 'Paris', 'cloud'],
  ['nicolas.ferrand', 'Nicolas Ferrand', 'Événementiel', 'Chargé d\'événements', 'Paris', 'cloud'],
  ['claire.andre', 'Claire André', 'Juridique', 'Responsable juridique', 'Paris', 'ad'],
  ['margaux.dupont', 'Margaux Dupont', 'Finance', 'Contrôleuse de gestion', 'Paris', 'cloud'],
  ['antoine.leroy', 'Antoine Leroy', 'Finance', 'Contrôleur de gestion', 'Paris', 'cloud'],
  ['sophie.marchand', 'Sophie Marchand', 'Direction', 'Directrice financière', 'Paris', 'ad'],
];

// ===================================================================== utilisateurs, groupes
function mkUser(L, o) {
  const upn = o.upn || `${o.nick}@${DOMAIN}`;
  return Object.assign({
    id: gid('user:' + upn), upn, name: o.name, given: '', sur: '', dept: '', job: '', city: 'Paris', company: 'Aurora',
    enabled: true, type: 'Member', src: 'cloud', ul: 'FR', direct: [{ sku: E3, dis: [] }], roles: [],
    created: T0 - 400 * D, lastSignIn: T0 - 3 * H, mail: upn, revokedAt: 0, mbx: true, phone: '',
  }, o, { upn });
}
function buildUsers(L) {
  const R = rng('aurora-m365'), pick = a => a[Math.floor(R() * a.length)];
  const users = L.users = [], used = new Set();
  const add = o => { const u = mkUser(L, o); users.push(u); used.add(u.upn); return u; };
  for (const [nick, name, dept, job, city, src, extra] of NAMED) {
    const [given, ...rest] = name.replace(/^ADM /, '').split(' ');
    const u = add(Object.assign({ nick, name, given, sur: rest.join(' '), dept, job, city, src, created: T0 - (200 + Math.floor(R() * 1500)) * D, lastSignIn: T0 - Math.floor(1 + R() * 30) * H }, extra || {}));
    if (u.admin) { u.direct = []; u.mbx = false; u.company = ''; }
  }
  for (const [dept, n, jobs] of DEPTS) for (let i = 0; i < n; i++) {
    let f = pick(FIRST), l = pick(LAST); while (NAMED.some(n => n[1] === `${f} ${l}`)) { f = pick(FIRST); l = pick(LAST); }
    const base = slug(f) + '.' + slug(l); let nick = base, k = 2;
    while (used.has(`${nick}@${DOMAIN}`)) nick = base + k++;
    const city = dept === 'Boutique' ? 'Lyon' : R() < 0.62 ? 'Paris' : 'Lyon';
    add({ nick, name: `${f} ${l}`, given: f, sur: l, dept, job: pick(jobs), city, src: R() < 0.96 ? 'ad' : 'cloud', created: T0 - Math.floor(30 + R() * 1800) * D, lastSignIn: T0 - Math.floor(R() * 70) * H - Math.floor(R() * 55) * MIN, _g: 1,
      direct: dept === 'Boutique' ? [{ sku: F3, dis: [] }] : [{ sku: E3, dis: [] }] });
  }
  // comptes techniques : boîtes partagées (comptes désactivés), salles
  const tech = [
    ['accueil', 'Accueil Siège', 'SharedMailbox'], ['factures', 'Factures fournisseurs', 'SharedMailbox'], ['rh-recrutement', 'Recrutement Aurora', 'SharedMailbox'],
    ['salle-everest', 'Salle Everest (12 places)', 'RoomMailbox'], ['salle-annapurna', 'Salle Annapurna (6 places)', 'RoomMailbox'], ['salle-lyon-fourviere', 'Lyon - Salle Fourvière', 'RoomMailbox'],
  ];
  for (const [nick, name, kind] of tech) add({ nick, name, dept: '', job: '', company: '', enabled: false, src: 'cloud', direct: [], tech: kind, created: T0 - 700 * D, lastSignIn: 0 });
  // invités
  add({ upn: `thomas.girard_infogerance-alpes.fr#EXT#@${INITIAL}`, name: 'Thomas Girard (Infogérance Alpes)', given: 'Thomas', sur: 'Girard', mail: 'thomas.girard@infogerance-alpes.fr', type: 'Guest', company: 'Infogérance Alpes', job: 'Consultant', direct: [], mbx: false, lastSignIn: T0 - 96 * D, ext: 'infogerance-alpes.fr' });
  add({ upn: `ines.morel_studio-kairos.fr#EXT#@${INITIAL}`, name: 'Inès Morel (Studio Kairos)', given: 'Inès', sur: 'Morel', mail: 'ines.morel@studio-kairos.fr', type: 'Guest', company: 'Studio Kairos', job: 'Directrice artistique', direct: [], mbx: false, lastSignIn: T0 - 9 * D, ext: 'studio-kairos.fr' });
  // comptes d'urgence (aucune licence)
  for (const n of ['01', '02']) add({ upn: `bg-urgence-${n}@${INITIAL}`, name: `Accès d'urgence ${n}`, company: '', direct: [], mbx: false, roles: ['Global Administrator'], lastSignIn: T0 - 33 * D });
}
const ruleFns = {
  'tous': u => u.type === 'Member' && u.enabled && u.company === 'Aurora' && u.dept !== 'Boutique',
  'ventes': u => u.dept === 'Ventes', 'boutique': u => u.dept === 'Boutique', 'lyon': u => u.city === 'Lyon' && u.company === 'Aurora',
  'direction': u => u.dept === 'Direction',
};
function buildGroups(L) {
  const U = nick => L.users.find(u => u.upn.startsWith(nick + '@'));
  const by = f => L.users.filter(f).map(u => u.id);
  L.groups = [];
  const g = o => { const x = Object.assign({ id: gid('group:' + o.name), desc: '', type: 'security', dyn: null, rule: '', members: [], owners: [U('adm-quentin').id], lic: [], mail: '', alias: '', vis: 'Private', created: T0 - 500 * D, renewed: T0 - 60 * D, team: false, src: 'cloud', hidden: false }, o); L.groups.push(x); return x; };
  g({ name: 'GRP-Tous-Employes', desc: 'Tous les employés actifs (dynamique)', dyn: 'tous', rule: '(user.userType -eq "Member") -and (user.accountEnabled -eq true) -and (user.companyName -eq "Aurora") -and (user.department -ne "Boutique")' });
  g({ name: 'GRP-Boutique-Lyon', desc: 'Personnel de la boutique Aurora Lyon Part-Dieu', dyn: 'boutique', rule: 'user.department -eq "Boutique"' });
  g({ name: 'GRP-Site-Lyon', desc: 'Personnel de l\'agence de Lyon', dyn: 'lyon', rule: '(user.city -eq "Lyon") -and (user.companyName -eq "Aurora")' });
  g({ name: 'GRP-Direction', desc: 'Comité de direction', dyn: 'direction', rule: 'user.department -eq "Direction"' });
  g({ name: 'GRP-Informatique', desc: 'Équipe informatique (synchronisé depuis l\'AD)', src: 'ad', members: by(u => u.dept === 'Informatique' && u.src === 'ad') });
  // groupes Microsoft 365 (avec boîte de groupe, site SharePoint et souvent une équipe Teams)
  const m = (name, alias, members, ownerNicks, o = {}) => g(Object.assign({ name, type: 'm365', mail: `${alias}@${DOMAIN}`, alias, members, owners: ownerNicks.map(n => U(n).id), team: true, desc: o.desc || '' }, o));
  m('Aurora - Ventes', 'ventes', by(u => u.dept === 'Ventes').slice(0, 40).concat([U('sarah.lambert').id]), ['sarah.lambert'], { desc: 'Équipe commerciale' });
  m('Aurora - Communication', 'communication', by(u => u.dept === 'Marketing').slice(0, 12).concat([U('camille.dubois').id]), ['camille.dubois'], { desc: 'Équipe communication' });
  m('Aurora - Informatique', 'informatique', by(u => u.dept === 'Informatique' && !u.admin), ['quentin.lemaire', 'marion.chevalier'], { desc: 'Service informatique' });
  m('Aurora - Ressources humaines', 'rh', by(u => u.dept === 'Ressources humaines'), ['lea.fontaine'], { desc: 'Équipe RH', team: false });
  m('Aurora - Direction', 'direction', by(u => u.dept === 'Direction'), ['karim.haddad'], { desc: 'Comité de direction', team: true });
  m('Aurora - Salon 2025', 'salon2025', by(u => u.dept === 'Ventes').slice(40, 52), [], { desc: 'Salon du Running 2025 (terminé)', team: true, renewed: T0 - 390 * D });
  m('Aurora - Logistique Lyon', 'logistique-lyon', by(u => u.dept === 'Logistique' && u.city === 'Lyon').slice(0, 25), ['hugo.bernard'], { desc: 'Entrepôt de Lyon', team: true });
  // groupes de distribution
  g({ name: 'Info Direction', type: 'distribution', mail: `info-direction@${DOMAIN}`, alias: 'info-direction', members: by(u => u.dept === 'Direction'), desc: 'Liste de diffusion du comité de direction' });
  g({ name: 'Alerte Informatique', type: 'distribution', mail: `it@${DOMAIN}`, alias: 'it', members: by(u => u.dept === 'Informatique' && !u.admin), desc: 'Alertes adressées au service informatique' });
}
X.members = (L, g) => {
  if (!g) return [];
  if (g.dyn) { const f = ruleFns[g.dyn]; return L.users.filter(u => f && f(u)).map(u => u.id); }
  return g.members.slice();
};
X.isMember = (L, g, uid) => X.members(L, g).includes(uid) || (g.type === 'm365' && g.owners.includes(uid));

// ===================================================================== licences (directe + par groupe)
// État calculé : pour chaque utilisateur, ses attributions { sku, dis, via: ['direct'|groupId], state, err }.
X.licState = function (L) {
  const st = {}; const used = {}; SKUS.forEach(s => { used[s.id] = 0; });
  for (const u of L.users) {
    st[u.id] = [];
    for (const a of u.direct || []) { st[u.id].push({ sku: a.sku, dis: a.dis.slice(), via: ['direct'], state: 'Active' }); used[a.sku]++; }
  }
  // attributions de groupe, dans un ordre stable (ancienneté du compte) : l'ordre décide qui manque de licence
  const order = L.users.slice().sort((a, b) => a.created - b.created || (a.upn < b.upn ? -1 : 1));
  for (const g of L.groups) for (const gl of g.lic || []) {
    const mem = new Set(X.members(L, g));
    for (const u of order) {
      if (!mem.has(u.id)) continue;
      const cur = st[u.id].find(x => x.sku === gl.sku && x.state === 'Active');
      if (cur) { cur.via.push(g.id); cur.dis = cur.dis.filter(p => gl.dis.includes(p)); continue; }
      const sku = SKUS.find(s => s.id === gl.sku); const total = (L.prepaid[gl.sku] || 0);
      if (!u.ul && !L.tenant.country) { st[u.id].push({ sku: gl.sku, dis: gl.dis.slice(), via: [g.id], state: 'Error', err: 'UsageLocationNotAllowed' }); continue; }
      if (used[gl.sku] >= total) { st[u.id].push({ sku: gl.sku, dis: gl.dis.slice(), via: [g.id], state: 'Error', err: 'CountViolation' }); continue; }
      used[gl.sku]++; st[u.id].push({ sku: gl.sku, dis: gl.dis.slice(), via: [g.id], state: 'Active' }); void sku;
    }
  }
  return { st, used };
};
X.userLic = (L, u, ls) => ((ls || X.licState(L)).st[u.id] || []);
X.hasLic = (L, u, sku, ls) => X.userLic(L, u, ls).some(a => a.sku === sku && a.state === 'Active');
X.consumed = (L, sku, ls) => (ls || X.licState(L)).used[sku] || 0;
X.planOn = (L, u, planName, ls) => X.userLic(L, u, ls).some(a => a.state === 'Active' && SKUS.find(s => s.id === a.sku).plans.some(p => p.name === planName && !a.dis.includes(p.id)));
X.licErrors = (L, ls) => { const s = ls || X.licState(L); const out = []; for (const u of L.users) for (const a of s.st[u.id] || []) if (a.state === 'Error') out.push({ u, a }); return out; };

function skuOrThrow(id) { const s = SKUS.find(x => x.id === lc(id)); if (!s) throw new Error(`License ${id} does not correspond to a valid company License.`); return s; }
X.assignUser = function (L, u, add = [], remove = []) {
  if (!u) throw new Error('Resource does not exist or one of its queried reference-property objects are not present.');
  for (const r of remove) { const s = skuOrThrow(r); if (!u.direct.some(a => a.sku === s.id)) throw new Error(`User does not have a corresponding license.`); }
  for (const a of add) {
    const s = skuOrThrow(a.sku);
    if (!u.ul) throw new Error('License assignment cannot be done for user with invalid usage location.');
    (a.dis || []).forEach(p => { if (!s.plans.some(x => x.id === lc(p))) throw new Error(`The service plan ${p} is not part of the SKU ${s.id}.`); });
    const already = u.direct.find(x => x.sku === s.id);
    if (!already) { const ls = X.licState(L); const has = X.hasLic(L, u, s.id, ls); if (!has && X.consumed(L, s.id, ls) >= (L.prepaid[s.id] || 0)) throw new Error(`Subscription with SKU ${s.id} does not have any available licenses.`); }
  }
  u.direct = u.direct.filter(a => !remove.map(lc).includes(a.sku));
  for (const a of add) { const s = skuOrThrow(a.sku); const cur = u.direct.find(x => x.sku === s.id); if (cur) cur.dis = (a.dis || []).map(lc); else u.direct.push({ sku: s.id, dis: (a.dis || []).map(lc) }); }
  X.log(L, 'license', { user: u.upn, add: add.map(a => a.sku), remove });
  mailboxLicenseCheck(L, u);
};
X.assignGroup = function (L, g, add = [], remove = []) {
  if (!g) throw new Error('Resource does not exist or one of its queried reference-property objects are not present.');
  if (g.type === 'distribution') throw new Error('Licenses can only be assigned to security-enabled groups.');
  for (const r of remove) skuOrThrow(r);
  g.lic = g.lic.filter(a => !remove.map(lc).includes(a.sku));
  for (const a of add) {
    const s = skuOrThrow(a.sku);
    (a.dis || []).forEach(p => { if (!s.plans.some(x => x.id === lc(p))) throw new Error(`The service plan ${p} is not part of the SKU ${s.id}.`); });
    const cur = g.lic.find(x => x.sku === s.id); if (cur) cur.dis = (a.dis || []).map(lc); else g.lic.push({ sku: s.id, dis: (a.dis || []).map(lc) });
  }
  X.log(L, 'grouplicense', { group: g.name, add: add.map(a => a.sku), remove });
};

// ===================================================================== Exchange Online
const DBS = ['EURP192DG045-db117', 'EURP192DG061-db042', 'EURP281DG012-db203', 'EURP192DG045-db098'];
function mkMbx(L, u, o = {}) {
  const R = rng('mbx' + u.upn);
  const alias = u.upn.split('@')[0].replace(/_.*/, '');
  const type = u.tech || 'UserMailbox';
  return Object.assign({
    id: u.id, uid: u.id, name: u.name, alias, smtp: u.upn, proxies: [`SMTP:${u.upn}`, `smtp:${alias}@${INITIAL}`], type,
    sizeGB: +(type === 'UserMailbox' ? 0.4 + R() * 18 : type === 'SharedMailbox' ? 2 + R() * 9 : 0.05 + R() * 0.3).toFixed(2), items: Math.floor(800 + R() * 42000),
    full: [], sendAs: [], sobo: [], fwdSmtp: null, fwd: null, deliverFwd: false, copySentAs: false, copySobo: false, rules: [],
    hold: false, holdSince: 0, archive: 'None', retainDays: 14, audit: true, db: DBS[Math.floor(R() * DBS.length)], created: u.created, hidden: false,
    soft: false, softAt: 0, lastLogon: u.lastSignIn || T0 - 5 * D, quotaGB: 100,
  }, o);
}
X.mbxList = (L) => {
  const out = [];
  for (const u of L.users) { if (!u.mbx) continue; const m = L.mbx[u.id] || X.virtualMbx(L, u); if (m) out.push(m); }
  for (const id of Object.keys(L.mbx)) if (!L.users.some(u => u.id === id)) out.push(L.mbx[id]);
  return out;
};
const vcache = new WeakMap();
X.virtualMbx = (L, u) => { let c = vcache.get(u); if (!c) { c = mkMbx(L, u); vcache.set(u, c); } return c; };
X.mbx = (L, ident, o = {}) => {
  if (ident == null) return null;
  const k = lc(ident).trim();
  const list = X.mbxList(L);
  const m = list.find(x => lc(x.smtp) === k || lc(x.alias) === k || lc(x.name) === k || lc(x.id) === k || x.proxies.some(p => lc(p.split(':')[1]) === k));
  if (!m) return null;
  if (o.write && !L.mbx[m.id]) L.mbx[m.id] = clone(m);
  return o.write ? L.mbx[m.id] : m;
};
X.mbxUser = (L, m) => L.users.find(u => u.id === m.uid) || null;
function mailboxLicenseCheck(L, u) {
  // une boîte utilisateur sans licence Exchange est déconnectée (30 jours de grâce) ; une boîte partagée > 50 Go a besoin d'une licence
  const m = X.mbx(L, u.upn); if (!m) return;
  const exo = X.planOn(L, u, 'EXCHANGE_S_ENTERPRISE') || X.planOn(L, u, 'EXCHANGE_S_DESKLESS');
  if (m.type === 'UserMailbox' && !exo && !m.soft) { const w = X.mbx(L, u.upn, { write: true }); w.soft = true; w.softAt = L.now; X.log(L, 'mbxsoft', { mbx: w.smtp }); }
  if (exo && m.soft) { const w = X.mbx(L, u.upn, { write: true }); w.soft = false; w.softAt = 0; }
}
X.mailboxLicenseCheck = mailboxLicenseCheck;
X.resolveUser = (L, ident) => {
  if (ident == null) return null; const k = lc(String(ident).trim());
  return L.users.find(u => lc(u.upn) === k || lc(u.id) === k || lc(u.mail) === k || lc(u.name) === k || lc(u.upn.split('@')[0]) === k) || null;
};
X.resolveGroup = (L, ident) => {
  if (ident == null) return null; const k = lc(String(ident).trim());
  return L.groups.find(g => lc(g.id) === k || lc(g.name) === k || (g.mail && lc(g.mail) === k) || (g.alias && lc(g.alias) === k)) || null;
};
X.newShared = function (L, o) {
  const alias = lc(o.alias || slug(o.name).replace(/\./g, ''));
  const smtp = lc(o.smtp || `${alias}@${DOMAIN}`);
  if (!/@/.test(smtp)) throw new Error(`The proxy address "SMTP:${smtp}" is invalid.`);
  if (L.users.some(u => lc(u.upn) === smtp || lc(u.mail) === smtp) || X.mbxList(L).some(m => m.proxies.some(p => lc(p.split(':')[1]) === smtp)))
    throw new Error(`The proxy address "SMTP:${smtp}" is already being used by the proxy addresses or LegacyExchangeDN. Please choose another proxy address.`);
  if (!smtp.endsWith('@' + DOMAIN) && !smtp.endsWith('@' + INITIAL)) throw new Error(`The domain "${smtp.split('@')[1]}" isn't an accepted domain for your organization.`);
  const u = mkUser(L, { upn: smtp, name: o.display || o.name, company: '', enabled: false, src: 'cloud', direct: [], tech: o.type || 'SharedMailbox', created: L.now, lastSignIn: 0 });
  L.users.push(u);
  const m = mkMbx(L, u, { sizeGB: 0, items: 0, created: L.now }); m.alias = alias; m.proxies = [`SMTP:${smtp}`, `smtp:${alias}@${INITIAL}`];
  L.mbx[u.id] = m; X.log(L, 'newmbx', { smtp, type: m.type });
  return m;
};
X.setMbx = function (L, ident, p) {
  const m = X.mbx(L, ident, { write: true });
  if (!m || m.soft) throw notFound(ident);
  const u = X.mbxUser(L, m);
  if (p.type) {
    const t = { shared: 'SharedMailbox', regular: 'UserMailbox', room: 'RoomMailbox', equipment: 'EquipmentMailbox' }[lc(p.type)];
    if (!t) throw new Error(`Cannot process argument transformation on parameter 'Type'. Cannot convert value "${p.type}" to type "Microsoft.Exchange.Data.Directory.Management.ConvertibleMailboxSubType".`);
    if (t === 'UserMailbox' && u && !(X.planOn(L, u, 'EXCHANGE_S_ENTERPRISE') || X.planOn(L, u, 'EXCHANGE_S_DESKLESS'))) m.soft = true;
    m.type = t; if (u) { u.tech = t === 'UserMailbox' ? undefined : t; if (t === 'SharedMailbox') { /* le compte reste tel quel : la désactivation est à faire */ } }
    if (t === 'SharedMailbox') { m.soft = false; m.softAt = 0; }
    X.log(L, 'convert', { mbx: m.smtp, type: t });
  }
  if ('fwdSmtp' in p) { m.fwdSmtp = p.fwdSmtp ? lc(p.fwdSmtp).replace(/^smtp:/, '') : null; X.log(L, 'fwd', { mbx: m.smtp, to: m.fwdSmtp }); }
  if ('fwd' in p) m.fwd = p.fwd || null;
  if ('deliverFwd' in p) m.deliverFwd = !!p.deliverFwd;
  if ('copySentAs' in p) m.copySentAs = !!p.copySentAs;
  if ('copySobo' in p) m.copySobo = !!p.copySobo;
  if ('hold' in p) { m.hold = !!p.hold; m.holdSince = p.hold ? L.now : 0; }
  if ('hidden' in p) m.hidden = !!p.hidden;
  if ('name' in p && p.name) m.name = p.name;
  if ('retainDays' in p) { const n = +p.retainDays; if (!(n >= 1 && n <= 30)) throw new Error('The value of property RetainDeletedItemsFor must be between 00:00:00 and 30.00:00:00.'); m.retainDays = n; }
  if ('sobo' in p) m.sobo = p.sobo;
  return m;
};
function notFound(ident) { const e = new Error(`The operation couldn't be performed because object '${ident}' couldn't be found on 'PR3P192MB0714.EURP192.PROD.OUTLOOK.COM'.`); e.code = 'ManagementObjectNotFoundException'; return e; }
X.notFound = notFound;
X.addFull = function (L, ident, who, auto = true) {
  const m = X.mbx(L, ident, { write: true }); if (!m) throw notFound(ident);
  const u = X.resolveUser(L, who) || X.resolveGroup(L, who); if (!u) throw new Error(`The user "${who}" either does not exist or does not have a security principal.`);
  if (u.type === 'distribution') throw new Error(`The user "${who}" either does not exist or does not have a security principal.`);
  if (!m.full.some(x => x.u === u.id)) m.full.push({ u: u.id, auto: !!auto && !u.members });
  X.log(L, 'fullaccess', { mbx: m.smtp, who: u.upn || u.name });
  return m;
};
X.removeFull = function (L, ident, who) {
  const m = X.mbx(L, ident, { write: true }); if (!m) throw notFound(ident);
  const u = X.resolveUser(L, who) || X.resolveGroup(L, who); if (!u || !m.full.some(x => x.u === u.id)) throw new Error(`Can't remove the access control entry on the object "${m.name}" for account "${who}" because the ACE doesn't exist on the object.`);
  m.full = m.full.filter(x => x.u !== u.id); return m;
};
X.addSendAs = function (L, ident, who) {
  const m = X.mbx(L, ident, { write: true }); if (!m) throw notFound(ident);
  const u = X.resolveUser(L, who) || X.resolveGroup(L, who); if (!u) throw new Error(`The user "${who}" either does not exist or does not have a security principal.`);
  if (!m.sendAs.includes(u.id)) m.sendAs.push(u.id);
  X.log(L, 'sendas', { mbx: m.smtp, who: u.upn || u.name }); return m;
};
X.removeSendAs = function (L, ident, who) {
  const m = X.mbx(L, ident, { write: true }); if (!m) throw notFound(ident);
  const u = X.resolveUser(L, who) || X.resolveGroup(L, who); if (!u || !m.sendAs.includes(u.id)) throw new Error(`Can't remove the access control entry on the object "${m.name}" for account "${who}" because the ACE doesn't exist on the object.`);
  m.sendAs = m.sendAs.filter(x => x !== u.id); return m;
};
X.removeInboxRule = function (L, ident, rule) {
  const m = X.mbx(L, ident, { write: true }); if (!m) throw notFound(ident);
  const r = m.rules.find(x => lc(x.name) === lc(rule) || lc(x.id) === lc(rule)); if (!r) throw notFound(rule);
  m.rules = m.rules.filter(x => x !== r); X.log(L, 'rmrule', { mbx: m.smtp, rule: r.name }); return r;
};

// règles de flux de messagerie, connecteurs, courrier indésirable sortant
X.rule = (L, ident) => L.trules.find(r => lc(r.name) === lc(ident) || lc(r.id) === lc(ident)) || null;
const EXT_RE = /^[a-z0-9]{1,10}$/i;
X.setRule = function (L, ident, p) {
  const r = X.rule(L, ident); if (!r) throw notFound(ident);
  if (p.attExt) { const v = p.attExt.map(x => lc(String(x).replace(/^\*?\./, ''))); if (v.some(x => !EXT_RE.test(x))) throw new Error('The value of the parameter AttachmentExtensionMatchesWords is invalid.'); r.cond.attExt = [...new Set(v)]; }
  if ('state' in p) r.state = p.state;
  if ('mode' in p) r.mode = p.mode;
  if ('prio' in p) r.prio = +p.prio;
  if ('comments' in p) r.comments = p.comments;
  if ('reject' in p) r.act.reject = p.reject;
  if ('prepend' in p) r.act.prepend = p.prepend;
  X.log(L, 'setrule', { rule: r.name }); return r;
};
X.newRule = function (L, p) {
  if (!p.name) throw new Error('Cannot validate argument on parameter \'Name\'. The argument is null or empty.');
  if (X.rule(L, p.name)) throw new Error(`A transport rule with the name ${p.name} already exists.`);
  const r = { id: gid('rule:' + p.name), name: p.name, prio: L.trules.length, state: 'Enabled', mode: p.mode || 'Enforce', comments: p.comments || '', cond: { attExt: (p.attExt || []).map(lc), fromScope: p.fromScope || null, sentToScope: p.sentToScope || null, subj: p.subj || [] }, act: { reject: p.reject || null, prepend: p.prepend || null, disclaimer: p.disclaimer || null }, created: L.now, by: 'adm-quentin@' + DOMAIN };
  L.trules.push(r); X.log(L, 'newrule', { rule: r.name }); return r;
};
X.removeRule = function (L, ident) { const r = X.rule(L, ident); if (!r) throw notFound(ident); L.trules = L.trules.filter(x => x !== r); L.trules.forEach((x, i) => { x.prio = i; }); return r; };
X.connector = (L, dir, ident) => L.conn[dir].find(c => lc(c.name) === lc(ident) || lc(c.id) === lc(ident)) || null;
const TLS = ['EncryptionOnly', 'CertificateValidation', 'DomainValidation'];
X.newOutbound = function (L, p) {
  if (!p.name) throw new Error('Cannot validate argument on parameter \'Name\'. The argument is null or empty.');
  if (X.connector(L, 'out', p.name)) throw new Error(`The connector ${p.name} already exists.`);
  const c = { id: gid('oc:' + p.name), name: p.name, enabled: p.enabled !== false, type: p.type || 'Partner', domains: (p.domains || []).map(lc), useMX: !!p.useMX, hosts: (p.hosts || []).map(lc), tls: p.tls || null, tlsDomain: p.tlsDomain || null, comment: p.comment || '', created: L.now, validated: false };
  validateOutbound(c); L.conn.out.push(c); X.log(L, 'newconn', { name: c.name }); return c;
};
function validateOutbound(c) {
  if (c.tls && !TLS.includes(c.tls)) throw new Error(`Cannot process argument transformation on parameter 'TlsSettings'. Cannot convert value "${c.tls}" to type "Microsoft.Exchange.Data.TlsAuthLevel".`);
  if (c.tls === 'DomainValidation' && !c.tlsDomain) throw new Error('TlsDomain is required when TlsSettings is set to DomainValidation.');
  if (c.tlsDomain && c.tls !== 'DomainValidation') throw new Error('TlsDomain can only be set when TlsSettings is set to DomainValidation.');
  if (!c.useMX && !c.hosts.length) throw new Error('You must specify SmartHosts when UseMXRecord is set to $false.');
  if (c.type === 'Partner' && !c.domains.length) throw new Error('RecipientDomains is required for partner connectors that aren\'t scoped to transport rules.');
}
X.setOutbound = function (L, ident, p) {
  const c = X.connector(L, 'out', ident); if (!c) throw notFound(ident);
  const n = Object.assign({}, c, p); validateOutbound(n); Object.assign(c, n); X.log(L, 'setconn', { name: c.name }); return c;
};
X.setOutSpam = function (L, ident, p) {
  const s = L.outspam.find(x => lc(x.name) === lc(ident || 'Default')); if (!s) throw notFound(ident);
  if (p.autoFwd) { const v = ['Automatic', 'On', 'Off'].find(x => lc(x) === lc(p.autoFwd)); if (!v) throw new Error(`Cannot process argument transformation on parameter 'AutoForwardingMode'. Cannot convert value "${p.autoFwd}" to type "Microsoft.Exchange.Data.AutoForwardingMode". Error: "Unable to match the identifier name ${p.autoFwd} to a valid enumerator name. Specify one of the following enumerator names and try again: Automatic, On, Off"`); s.autoFwd = v; }
  if ('notifySender' in p) s.notify = !!p.notifySender;
  X.log(L, 'outspam', { name: s.name, autoFwd: s.autoFwd }); return s;
};

// ---------- suivi des messages (généré à partir d'une graine, + les messages du scénario)
function buildTrace(L) {
  const R = rng('trace-aurora'); const out = [];
  const ext = ['contact@decathlon-pro.example', 'noreply@chronopost.example', 'factures@textiles-vosges.example', 'news@runnersworld.example', 'support@lucca.example', 'commande@sportdistri.example'];
  const subjects = ['Confirmation de commande', 'Votre colis est en route', 'Relance facture', 'Newsletter décembre', 'Invitation : point hebdo', 'Planning des livraisons', 'Devis maillots 2027', 'Compte rendu réunion'];
  const ints = L.users.filter(u => u._g && u.enabled).slice(0, 120);
  for (let i = 0; i < 70; i++) {
    const inbound = R() < 0.55; const u = ints[Math.floor(R() * ints.length)];
    const from = inbound ? ext[Math.floor(R() * ext.length)] : u.upn; const to = inbound ? u.upn : ext[Math.floor(R() * ext.length)];
    const st = R() < 0.06 ? 'FilteredAsSpam' : R() < 0.03 ? 'Quarantined' : 'Delivered';
    out.push(msg(L, { from, to, subject: subjects[Math.floor(R() * subjects.length)], at: L.now - Math.floor(R() * 46 * H), status: st, ip: inbound ? `52.${100 + (i % 50)}.${(i * 7) % 255}.${(i * 13) % 255}` : '10.10.20.41', size: Math.floor(8000 + R() * 900000) }));
  }
  return out;
}
function msg(L, o) {
  const id = gid('mt:' + o.from + o.to + o.at + o.subject);
  const mid = `<${id.slice(0, 8).toUpperCase()}${(o.at % 99991)}@${o.from.split('@')[1]}>`;
  const ev = o.events || [
    { at: o.at, event: 'Receive', action: '', detail: `Message received by: PR3P192MB0714.EURP192.PROD.OUTLOOK.COM using TLS1.3 with AES256` },
    { at: o.at + 1500, event: 'Submit', action: '', detail: 'The message was submitted.' },
    o.status === 'FilteredAsSpam' ? { at: o.at + 2800, event: 'Spam diagnostics', action: '', detail: 'SCL=6, SFV:SPM' } : null,
    o.status === 'Quarantined' ? { at: o.at + 2900, event: 'Quarantine', action: '', detail: 'Message was quarantined by the anti-malware policy.' } : null,
    o.status === 'Delivered' || o.status === 'FilteredAsSpam' ? { at: o.at + 3200, event: 'Deliver', action: '', detail: o.status === 'FilteredAsSpam' ? 'The message was delivered to the Junk Email folder.' : 'The message was successfully delivered.' } : null,
  ].filter(Boolean);
  return Object.assign({ id, mid, from: lc(o.from), to: lc(o.to), subject: o.subject, at: o.at, status: o.status, ip: o.ip || '', size: o.size || 24000, events: ev, toIP: '' });
}
X.msg = msg;
X.trace = function (L, f = {}) {
  const start = f.start != null ? f.start : L.now - 2 * D, end = f.end != null ? f.end : L.now;
  if (end < start) throw new Error('The StartDate must be earlier than the EndDate.');
  if (end - start > 10 * D) throw new Error('The time range must be less than or equal to 10 days.');
  if (L.now - start > 90 * D) throw new Error('Get-MessageTraceV2 can only query data from the last 90 days.');
  const like = (v, pat) => { if (!pat) return true; return pat.some(p => new RegExp('^' + lc(p).replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$').test(lc(v))); };
  const rows = L.msgs.filter(m => m.at >= start && m.at <= end && like(m.from, f.sender) && like(m.to, f.recipient) && (!f.status || f.status.map(lc).includes(lc(m.status))) && (!f.subject || lc(m.subject).includes(lc(f.subject))));
  X.log(L, 'trace', { sender: (f.sender || []).join(','), recipient: (f.recipient || []).join(','), status: (f.status || []).join(','), n: rows.length, ids: rows.map(r => r.id) });
  return rows.sort((a, b) => b.at - a.at);
};

// ===================================================================== SharePoint et OneDrive
const SHARING = ['Disabled', 'ExistingExternalUserSharingOnly', 'ExternalUserSharingOnly', 'ExternalUserAndGuestSharing'];
X.SHARING = SHARING;
X.SHARING_FR = { Disabled: 'Seules les personnes de votre organisation', ExistingExternalUserSharingOnly: 'Invités existants', ExternalUserSharingOnly: 'Invités nouveaux et existants', ExternalUserAndGuestSharing: 'Tout le monde' };
X.sharingRank = v => SHARING.indexOf(v);
X.site = (L, url) => { const k = lc(String(url || '').replace(/\/$/, '')); return L.spo.sites.find(s => lc(s.url) === k) || null; };
X.odUrl = upn => `${OD_ROOT}/personal/${lc(upn).replace(/[@.]/g, '_')}`;
function buildSpo(L) {
  const U = nick => L.users.find(u => u.upn.startsWith(nick + '@'));
  L.spo = {
    tenant: { sharing: 'ExternalUserAndGuestSharing', odSharing: 'ExternalUserAndGuestSharing', linkType: 'AnonymousAccess', linkPerm: 'Edit', domainMode: 'None', allowDomains: '', blockDomains: '',
      expireReq: false, expireDays: 60, anonExpire: 0, orphanDays: 30, odQuotaMB: 1048576, cap: 'AllowFullAccess', sameAccount: false, storageTB: 6.8, usedTB: 3.42, legacyAuth: true, showEveryone: false },
    sites: [], deleted: [], restores: [],
  };
  const s = (o) => { const x = Object.assign({ tpl: 'GROUP#0', quotaMB: 26214400, usedMB: 0, sharing: 'ExternalUserAndGuestSharing', group: null, created: T0 - 600 * D, activity: T0 - 2 * D, lock: 'Unlock', admins: [], hub: false, label: '', kind: 'site' }, o); L.spo.sites.push(x); return x; };
  const grp = n => L.groups.find(g => g.name === n);
  s({ url: SP_ROOT, title: 'Intranet Aurora', tpl: 'SITEPAGEPUBLISHING#0', owner: U('adm-quentin').upn, usedMB: 18400, sharing: 'Disabled', hub: true });
  s({ url: `${SP_ROOT}/sites/ventes`, title: 'Aurora - Ventes', owner: U('sarah.lambert').upn, usedMB: 212500, group: grp('Aurora - Ventes').id });
  s({ url: `${SP_ROOT}/sites/communication`, title: 'Aurora - Communication', owner: U('camille.dubois').upn, usedMB: 398200, group: grp('Aurora - Communication').id });
  s({ url: `${SP_ROOT}/sites/informatique`, title: 'Aurora - Informatique', owner: U('quentin.lemaire').upn, usedMB: 52300, group: grp('Aurora - Informatique').id, sharing: 'ExistingExternalUserSharingOnly' });
  s({ url: `${SP_ROOT}/sites/rh`, title: 'Aurora - Ressources humaines', owner: U('lea.fontaine').upn, usedMB: 86100, group: grp('Aurora - Ressources humaines').id });
  s({ url: `${SP_ROOT}/sites/direction`, title: 'Aurora - Direction', owner: U('karim.haddad').upn, usedMB: 41900, group: grp('Aurora - Direction').id, sharing: 'Disabled' });
  s({ url: `${SP_ROOT}/sites/salon2025`, title: 'Aurora - Salon 2025', owner: U('sarah.lambert').upn, usedMB: 30400, group: grp('Aurora - Salon 2025').id, activity: T0 - 380 * D });
  s({ url: `${SP_ROOT}/sites/logistiquelyon`, title: 'Aurora - Logistique Lyon', owner: U('hugo.bernard').upn, usedMB: 22800, group: grp('Aurora - Logistique Lyon').id });
  s({ url: `${SP_ROOT}/sites/qualite`, title: 'Qualité et normes', tpl: 'STS#3', owner: U('gerard.blanc').upn, usedMB: 9100 });
  s({ url: `${SP_ROOT}/sites/procedures`, title: 'Procédures internes', tpl: 'SITEPAGEPUBLISHING#0', owner: U('quentin.lemaire').upn, usedMB: 3200, sharing: 'Disabled' });
  for (const nick of ['paul.mercier', 'camille.dubois', 'sarah.lambert', 'karim.haddad', 'lea.fontaine', 'emma.laurent', 'nadia.ziani']) {
    const u = U(nick); const R = rng('od' + nick);
    s({ url: X.odUrl(u.upn), title: u.name, tpl: 'SPSPERS#10', owner: u.upn, usedMB: Math.floor(400 + R() * 60000), quotaMB: 1048576, sharing: 'ExternalUserAndGuestSharing', kind: 'onedrive', created: u.created + D });
  }
  L.spo.deleted.push({ url: `${SP_ROOT}/sites/salonrunning2026`, title: 'Salon Running 2026', tpl: 'STS#3', owner: U('sarah.lambert').upn, usedMB: 14800, quotaMB: 26214400, sharing: 'ExistingExternalUserSharingOnly', deletedAt: T0 - 11 * D, created: T0 - 300 * D, activity: T0 - 12 * D, lock: 'Unlock', admins: [], group: null, kind: 'site', by: 'emma.laurent@' + DOMAIN });
  // incident de la bibliothèque Communication (fichiers renommés en masse par une synchronisation défaillante)
  L.spo.lib = { site: `${SP_ROOT}/sites/communication`, incidentAt: T0 - 24 * H, files: 1842, damaged: 1311, restoredTo: 0 };
}
X.setTenantSpo = function (L, p) {
  const t = L.spo.tenant;
  const chk = (k, v, allowed) => { if (!allowed.includes(v)) throw new Error(`Cannot bind parameter '${k}'. Cannot convert value "${v}" to type "Microsoft.Online.SharePoint.TenantManagement.${k === 'SharingCapability' || k === 'OneDriveSharingCapability' ? 'SharingCapabilities' : k}". Error: "Unable to match the identifier name ${v} to a valid enumerator name. Specify one of the following enumerator names and try again: ${allowed.join(', ')}"`); return v; };
  if ('sharing' in p) { t.sharing = chk('SharingCapability', p.sharing, SHARING); if (X.sharingRank(t.odSharing) > X.sharingRank(t.sharing)) t.odSharing = t.sharing; for (const s of L.spo.sites) if (X.sharingRank(s.sharing) > X.sharingRank(t.sharing)) s.sharing = t.sharing; }
  if ('odSharing' in p) { const v = chk('OneDriveSharingCapability', p.odSharing, SHARING); if (X.sharingRank(v) > X.sharingRank(t.sharing)) throw new Error('The OneDrive sharing capability cannot be more permissive than the SharePoint sharing capability.'); t.odSharing = v; for (const s of L.spo.sites) if (s.kind === 'onedrive' && X.sharingRank(s.sharing) > X.sharingRank(v)) s.sharing = v; }
  if ('linkType' in p) t.linkType = chk('SharingLinkType', p.linkType, ['None', 'Direct', 'Internal', 'AnonymousAccess']);
  if ('linkPerm' in p) t.linkPerm = chk('SharingPermissionType', p.linkPerm, ['None', 'View', 'Edit']);
  if ('domainMode' in p) t.domainMode = chk('SharingDomainRestrictionModes', p.domainMode, ['None', 'AllowList', 'BlockList']);
  if ('allowDomains' in p) t.allowDomains = String(p.allowDomains || '').split(/[\s,;]+/).filter(Boolean).map(lc).join(' ');
  if ('blockDomains' in p) t.blockDomains = String(p.blockDomains || '').split(/[\s,;]+/).filter(Boolean).map(lc).join(' ');
  if ('expireReq' in p) t.expireReq = !!p.expireReq;
  if ('expireDays' in p) { const n = +p.expireDays; if (!(n >= 30 && n <= 730)) throw new Error('ExternalUserExpireInDays must be between 30 and 730.'); t.expireDays = n; }
  if ('anonExpire' in p) { const n = +p.anonExpire; if (!(n === 0 || (n >= 1 && n <= 730))) throw new Error('RequireAnonymousLinksExpireInDays must be between 1 and 730, or 0 to remove the expiration requirement.'); t.anonExpire = n; }
  if ('orphanDays' in p) { const n = +p.orphanDays; if (!(n >= 30 && n <= 3650)) throw new Error('The value of OrphanedPersonalSitesRetentionPeriod must be between 30 and 3650.'); t.orphanDays = n; }
  if ('odQuotaMB' in p) t.odQuotaMB = +p.odQuotaMB;
  if ('cap' in p) t.cap = chk('SPOConditionalAccessPolicyType', p.cap, ['AllowFullAccess', 'AllowLimitedAccess', 'BlockAccess']);
  if ('sameAccount' in p) t.sameAccount = !!p.sameAccount;
  if ('legacyAuth' in p) t.legacyAuth = !!p.legacyAuth;
  if (t.domainMode === 'AllowList' && !t.allowDomains) throw new Error('SharingAllowedDomainList must be specified when SharingDomainRestrictionMode is AllowList.');
  X.log(L, 'spotenant', clone(p));
};
X.setSite = function (L, url, p) {
  const s = X.site(L, url); if (!s) throw new Error(`Cannot get site ${url}.`);
  if ('sharing' in p) {
    if (!SHARING.includes(p.sharing)) throw new Error(`Cannot bind parameter 'SharingCapability'. Cannot convert value "${p.sharing}" to type "Microsoft.Online.SharePoint.TenantManagement.SharingCapabilities".`);
    const lim = s.kind === 'onedrive' ? L.spo.tenant.odSharing : L.spo.tenant.sharing;
    if (X.sharingRank(p.sharing) > X.sharingRank(lim)) throw new Error('The sharing capability of a site can\'t be more permissive than the organization-level setting. Change the organization-level setting first.');
    s.sharing = p.sharing;
  }
  if ('quotaMB' in p) { const q = +p.quotaMB; if (!(q > 0)) throw new Error('The storage quota must be greater than 0.'); if (q < s.usedMB) throw new Error(`The storage quota is lower than the current storage usage of the site (${s.usedMB} MB).`); s.quotaMB = q; }
  if ('owner' in p) { const u = X.resolveUser(L, p.owner); if (!u) throw new Error(`The user ${p.owner} does not exist.`); s.owner = u.upn; }
  if ('lock' in p) { if (!['Unlock', 'NoAccess', 'ReadOnly', 'NoAdditions'].includes(p.lock)) throw new Error(`Cannot bind parameter 'LockState'.`); s.lock = p.lock; }
  if ('title' in p) s.title = p.title;
  X.log(L, 'spsite', Object.assign({ url: s.url }, clone(p))); return s;
};
X.newSite = function (L, p) {
  const url = String(p.url || '').replace(/\/$/, '');
  if (!/^https:\/\/aurorasport\.sharepoint\.com\/(sites|teams)\/[A-Za-z0-9_-]+$/i.test(url)) throw new Error(`The URL ${url} is not valid. Site URLs must be in the form ${SP_ROOT}/sites/<nom>.`);
  if (X.site(L, url)) throw new Error(`A site already exists at url ${url}.`);
  if (L.spo.deleted.some(d => lc(d.url) === lc(url))) throw new Error(`A site already exists at url ${url}. It is in the Recycle Bin: restore it or remove it permanently before reusing the URL.`);
  const u = X.resolveUser(L, p.owner); if (!u) throw new Error(`The user ${p.owner} does not exist.`);
  const tpl = p.tpl || 'STS#3';
  if (!['STS#3', 'SITEPAGEPUBLISHING#0', 'STS#0'].includes(tpl)) throw new Error(`The template ${tpl} is not valid.`);
  const q = +(p.quotaMB || 26214400);
  const s = { url, title: p.title || url.split('/').pop(), tpl, owner: u.upn, quotaMB: q, usedMB: 2, sharing: L.spo.tenant.sharing === 'ExternalUserAndGuestSharing' ? 'ExternalUserSharingOnly' : L.spo.tenant.sharing, group: null, created: L.now, activity: L.now, lock: 'Unlock', admins: [], hub: false, label: '', kind: 'site' };
  L.spo.sites.push(s); X.log(L, 'newsite', { url }); return s;
};
X.restoreDeleted = function (L, url) {
  const i = L.spo.deleted.findIndex(d => lc(d.url) === lc(String(url).replace(/\/$/, '')));
  if (i < 0) throw new Error(`Unable to find the deleted site: ${url}.`);
  const d = L.spo.deleted.splice(i, 1)[0]; delete d.deletedAt; delete d.by; L.spo.sites.push(d);
  X.log(L, 'restoresite', { url: d.url }); return d;
};
X.siteAdmin = function (L, url, who, on) {
  const s = X.site(L, url); if (!s) throw new Error(`Cannot get site ${url}.`);
  const u = X.resolveUser(L, who); if (!u) throw new Error(`The user ${who} does not exist.`);
  s.admins = s.admins.filter(x => x !== u.upn); if (on) s.admins.push(u.upn);
  X.log(L, 'siteadmin', { url: s.url, who: u.upn, on: !!on }); return s;
};
X.restoreLibrary = function (L, to) {
  const lib = L.spo.lib; if (!lib) throw new Error('Nothing to restore.');
  if (!(to > 0) || to > L.now) throw new Error('Choose a date and time in the past.');
  if (L.now - to > 30 * D) throw new Error('You can restore to a point in time within the last 30 days only.');
  lib.restoredTo = to; X.log(L, 'restorelib', { to, before: to < lib.incidentAt }); return lib;
};

// ===================================================================== Teams
const MEETING_DEFAULT = () => ({
  AllowMeetNow: true, AllowChannelMeetingScheduling: true, AllowPrivateMeetingScheduling: true, AllowTranscription: true, AllowCloudRecording: true,
  AllowAnonymousUsersToJoinMeeting: true, AllowAnonymousUsersToStartMeeting: false, AutoAdmittedUsers: 'EveryoneInCompanyExcludingGuests', AllowPSTNUsersToBypassLobby: false,
  AllowExternalParticipantGiveRequestControl: false, AllowExternalNonTrustedMeetingChat: true, DesignatedPresenterRoleMode: 'EveryoneUserOverride', ScreenSharingMode: 'EntireScreen',
  AllowWatermarkForScreenSharing: false, MeetingChatEnabledType: 'Enabled', AllowedUsersForMeetingDetails: 'Everyone', ExplicitRecordingConsent: 'Disabled', NewMeetingRecordingExpirationDays: 120,
});
X.MEETING_ENUMS = {
  AutoAdmittedUsers: ['EveryoneInCompanyExcludingGuests', 'EveryoneInSameAndFederatedCompany', 'EveryoneInCompany', 'OrganizerOnly', 'InvitedUsers', 'Everyone'],
  DesignatedPresenterRoleMode: ['EveryoneUserOverride', 'EveryoneInCompanyUserOverride', 'EveryoneInSameAndFederatedCompanyUserOverride', 'OrganizerOnlyUserOverride'],
  ScreenSharingMode: ['EntireScreen', 'SingleApplication', 'Disabled'], MeetingChatEnabledType: ['Enabled', 'Disabled', 'EnabledExceptAnonymous', 'EnabledInMeetingOnlyForAll'],
  ExplicitRecordingConsent: ['Enabled', 'Disabled'], AllowedUsersForMeetingDetails: ['Everyone', 'UsersAllowedToByPassTheLobby'],
};
X.MEETING_DEFAULT = MEETING_DEFAULT;
const chId = seed => '19:' + gid('ch:' + seed).replace(/-/g, '').slice(0, 32) + '@thread.tacv2';
function buildTeams(L) {
  L.tm = {
    teams: L.groups.filter(g => g.team).map(g => ({ gid: g.id, archived: false, channels: [{ id: chId(g.id + 'gen'), name: 'Général', type: 'Standard', owners: [], members: [], desc: '' }].concat(g.alias === 'ventes' ? [{ id: chId(g.id + 'gc'), name: 'Grands comptes', type: 'Standard', owners: [], members: [], desc: 'Suivi des clients nationaux' }] : []) })),
    meeting: [Object.assign({ Identity: 'Global', Description: '' }, MEETING_DEFAULT()), Object.assign({ Identity: 'Tag:AllOn', Description: '' }, MEETING_DEFAULT(), { AutoAdmittedUsers: 'Everyone', AllowPSTNUsersToBypassLobby: true }), Object.assign({ Identity: 'Tag:RestrictedAnonymousAccess', Description: '' }, MEETING_DEFAULT(), { AllowAnonymousUsersToJoinMeeting: false })],
    userPol: {}, groupPol: [],
    fed: { AllowFederatedUsers: true, AllowedDomains: 'AllowAllKnownDomains', allow: [], block: [], AllowTeamsConsumer: true, AllowTeamsConsumerInbound: true, AllowPublicUsers: true },
    client: { AllowGuestUser: true, AllowDropBox: true, AllowBox: true, AllowGoogleDrive: true, AllowShareFile: true, AllowEgnyte: true, AllowEmailIntoChannel: true },
  };
}
X.team = (L, ident) => { const k = lc(ident); const t = L.tm.teams.find(t => lc(t.gid) === k); if (t) return t; const g = L.groups.find(g => g.team && (lc(g.name) === k || lc(g.alias) === k || lc(g.mail) === k)); return g ? L.tm.teams.find(t => t.gid === g.id) : null; };
X.teamGroup = (L, t) => L.groups.find(g => g.id === t.gid);
X.newTeam = function (L, p) {
  if (!p.name) throw new Error('Cannot validate argument on parameter \'DisplayName\'. The argument is null or empty.');
  const alias = p.alias || slug(p.name).replace(/\./g, '');
  if (L.groups.some(g => lc(g.alias) === lc(alias))) throw new Error(`Error occurred while executing New-Team\nCode: Request_BadRequest\nMessage: Another object with the same value for property mailNickname already exists.`);
  const owner = p.owner ? X.resolveUser(L, p.owner) : L.users.find(u => u.upn.startsWith('adm-quentin@'));
  if (!owner) throw new Error(`Error occurred while executing New-Team\nMessage: Owner ${p.owner} not found.`);
  const g = { id: gid('group:' + p.name + L.seq), name: p.name, desc: p.desc || p.name, type: 'm365', dyn: null, rule: '', members: [], owners: [owner.id], lic: [], mail: `${lc(alias)}@${DOMAIN}`, alias: lc(alias), vis: p.vis || 'Private', created: L.now, renewed: L.now, team: true, src: 'cloud', hidden: false };
  L.groups.push(g);
  L.tm.teams.push({ gid: g.id, archived: false, channels: [{ id: chId(g.id + 'gen'), name: 'Général', type: 'Standard', owners: [], members: [], desc: '' }] });
  L.spo.sites.push({ url: `${SP_ROOT}/sites/${alias}`, title: p.name, tpl: 'GROUP#0', owner: owner.upn, quotaMB: 26214400, usedMB: 1, sharing: L.spo.tenant.sharing === 'ExternalUserAndGuestSharing' ? 'ExternalUserSharingOnly' : L.spo.tenant.sharing, group: g.id, created: L.now, activity: L.now, lock: 'Unlock', admins: [], hub: false, label: '', kind: 'site' });
  X.log(L, 'newteam', { name: p.name }); return g;
};
X.teamUser = function (L, teamId, who, role = 'Member', remove = false) {
  const t = X.team(L, teamId); if (!t) throw new Error(`Error occurred while executing Add-TeamUser\nCode: Request_ResourceNotFound\nMessage: Resource '${teamId}' does not exist or one of its queried reference-property objects are not present.`);
  const g = X.teamGroup(L, t); const u = X.resolveUser(L, who); if (!u) throw new Error(`Error occurred while executing Add-TeamUser\nMessage: User ${who} not found.`);
  if (remove) { if (g.owners.includes(u.id) && g.owners.length === 1) throw new Error('Error occurred while executing Remove-TeamUser\nMessage: Last owner cannot be removed from the team.'); g.members = g.members.filter(x => x !== u.id); g.owners = g.owners.filter(x => x !== u.id); return g; }
  if (!g.members.includes(u.id)) g.members.push(u.id);
  if (lc(role) === 'owner' && !g.owners.includes(u.id)) g.owners.push(u.id);
  X.log(L, 'teamuser', { team: g.name, who: u.upn, role }); return g;
};
X.newChannel = function (L, teamId, p) {
  const t = X.team(L, teamId); if (!t) throw new Error(`Error occurred while executing New-TeamChannel\nCode: NotFound\nMessage: No team found with Group Id ${teamId}`);
  const g = X.teamGroup(L, t);
  if (!p.name) throw new Error('Cannot validate argument on parameter \'DisplayName\'. The argument is null or empty.');
  if (p.name.length > 50 || /[~#%&*{}+/\\:<>?|'"]/.test(p.name) || /^(_|\.)/.test(p.name)) throw new Error(`Error occurred while executing New-TeamChannel\nCode: BadRequest\nMessage: Channel name contains invalid characters or is too long.`);
  if (t.channels.some(c => lc(c.name) === lc(p.name))) throw new Error(`Error occurred while executing New-TeamChannel\nCode: BadRequest\nMessage: Channel name already existed, please use other name.`);
  const type = { standard: 'Standard', private: 'Private', shared: 'Shared' }[lc(p.type || 'Standard')];
  if (!type) throw new Error(`Cannot validate argument on parameter 'MembershipType'. The argument "${p.type}" does not belong to the set "Standard,Private,Shared".`);
  let owner = null;
  if (type !== 'Standard') {
    owner = p.owner ? X.resolveUser(L, p.owner) : null;
    if (!owner) throw new Error(`Error occurred while executing New-TeamChannel\nCode: BadRequest\nMessage: Owner is required for ${type.toLowerCase()} channel creation when using application or delegated admin context.`);
    if (!X.isMember(L, g, owner.id)) throw new Error(`Error occurred while executing New-TeamChannel\nCode: BadRequest\nMessage: The owner of a ${type.toLowerCase()} channel must be a member of the team.`);
  }
  const c = { id: chId(g.id + p.name), name: p.name, type, owners: owner ? [owner.id] : [], members: owner ? [owner.id] : [], desc: p.desc || '', partners: [] };
  t.channels.push(c); X.log(L, 'newchannel', { team: g.name, name: c.name, type }); return c;
};
X.channelUser = function (L, teamId, chName, who, role) {
  const t = X.team(L, teamId); if (!t) throw new Error(`Error occurred while executing Add-TeamChannelUser\nMessage: No team found with Group Id ${teamId}`);
  const g = X.teamGroup(L, t); const c = t.channels.find(x => lc(x.name) === lc(chName)); if (!c) throw new Error(`Error occurred while executing Add-TeamChannelUser\nCode: NotFound\nMessage: Channel ${chName} not found.`);
  if (c.type === 'Standard') throw new Error('Error occurred while executing Add-TeamChannelUser\nCode: BadRequest\nMessage: Membership of a standard channel is inherited from the team.');
  const u = X.resolveUser(L, who); if (!u) throw new Error(`Error occurred while executing Add-TeamChannelUser\nMessage: User ${who} not found.`);
  if (c.type === 'Private' && !X.isMember(L, g, u.id)) throw new Error(`Error occurred while executing Add-TeamChannelUser\nCode: BadRequest\nMessage: User must be a member of the team to be added to a private channel.`);
  if (!c.members.includes(u.id)) c.members.push(u.id);
  if (lc(role) === 'owner' && !c.owners.includes(u.id)) c.owners.push(u.id);
  X.log(L, 'chuser', { ch: c.name, who: u.upn }); return c;
};
X.meetingPol = (L, ident) => { const k = lc(ident).replace(/^tag:/, ''); return L.tm.meeting.find(p => lc(p.Identity.replace(/^Tag:/, '')) === k) || null; };
X.setMeeting = function (L, ident, p, create) {
  let pol = X.meetingPol(L, ident);
  if (create) { if (pol) throw new Error(`The policy "${ident}" already exists. Use Set-CsTeamsMeetingPolicy to modify it.`); pol = Object.assign({ Identity: 'Tag:' + ident, Description: '' }, MEETING_DEFAULT()); L.tm.meeting.push(pol); }
  if (!pol) throw new Error(`Policy "${ident}" not found.`);
  for (const [k, v] of Object.entries(p)) {
    const key = Object.keys(MEETING_DEFAULT()).concat(['Description']).find(x => lc(x) === lc(k));
    if (!key) throw new Error(`A parameter cannot be found that matches parameter name '${k}'.`);
    const def = MEETING_DEFAULT()[key];
    if (typeof def === 'boolean') pol[key] = v === true || lc(v) === 'true' || v === 1;
    else if (typeof def === 'number') pol[key] = +v;
    else if (X.MEETING_ENUMS[key]) { const e = X.MEETING_ENUMS[key].find(x => lc(x) === lc(v)); if (!e) throw new Error(`Cannot bind parameter '${key}'. Cannot convert value "${v}" to type. Valid values are: ${X.MEETING_ENUMS[key].join(', ')}.`); pol[key] = e; }
    else pol[key] = String(v);
  }
  X.log(L, 'meeting', { pol: pol.Identity }); return pol;
};
X.grantMeeting = function (L, o) {
  const pol = o.policy == null || o.policy === '' ? null : X.meetingPol(L, o.policy);
  if (o.policy && !pol) throw new Error(`Policy "${o.policy}" not found.`);
  if (o.group) {
    const g = X.resolveGroup(L, o.group); if (!g) throw new Error(`Group ${o.group} not found. Use the group object ID or the group email address.`);
    if (!(+o.rank >= 1)) throw new Error('Rank is required for a group policy assignment and must be greater than or equal to 1.');
    L.tm.groupPol = L.tm.groupPol.filter(x => x.gid !== g.id);
    if (pol) L.tm.groupPol.push({ gid: g.id, policy: pol.Identity.replace(/^Tag:/, ''), rank: +o.rank, at: L.now });
    X.log(L, 'grantgroup', { group: g.name, policy: pol && pol.Identity }); return;
  }
  const u = X.resolveUser(L, o.identity); if (!u) throw new Error(`Management object not found for identity "${o.identity}".`);
  if (pol) L.tm.userPol[u.id] = pol.Identity.replace(/^Tag:/, ''); else delete L.tm.userPol[u.id];
  X.log(L, 'grantuser', { who: u.upn });
};
X.effMeeting = (L, u) => { if (L.tm.userPol[u.id]) return L.tm.userPol[u.id]; const gs = L.tm.groupPol.filter(x => { const g = L.groups.find(y => y.id === x.gid); return g && X.isMember(L, g, u.id); }).sort((a, b) => a.rank - b.rank); return gs[0] ? gs[0].policy : 'Global'; };
X.setFed = function (L, p) {
  const f = L.tm.fed;
  for (const k of ['AllowFederatedUsers', 'AllowTeamsConsumer', 'AllowTeamsConsumerInbound', 'AllowPublicUsers']) if (k in p) f[k] = !!p[k];
  if (p.addAllowed) { f.AllowedDomains = 'List'; p.addAllowed.forEach(d => { if (!f.allow.includes(lc(d))) f.allow.push(lc(d)); }); }
  if (p.removeAllowed) f.allow = f.allow.filter(d => !p.removeAllowed.map(lc).includes(d));
  if (p.replaceAllowed) { f.AllowedDomains = 'List'; f.allow = p.replaceAllowed.map(lc); }
  if (p.allowAll) { f.AllowedDomains = 'AllowAllKnownDomains'; f.allow = []; }
  if (p.addBlocked) p.addBlocked.forEach(d => { if (!f.block.includes(lc(d))) f.block.push(lc(d)); });
  X.log(L, 'fed', clone(p)); return f;
};

// ===================================================================== Microsoft Purview
function buildPurview(L) {
  L.pv = {
    audit: true, auditOffAt: 0,
    ret: [{ name: 'Conversations Teams - 2 ans', id: gid('ret:teams'), enabled: true, mode: 'Enforce', loc: { TeamsChat: ['All'], TeamsChannel: ['All'] }, rules: [{ name: 'Conversations Teams - 2 ans', duration: 730, action: 'KeepAndDelete', type: 'CreationAgeInDays', publish: [] }], created: T0 - 400 * D, dist: 'Success' }],
    tags: [{ name: 'Pièce comptable - 10 ans', id: gid('tag:compta'), action: 'Keep', duration: 3650, type: 'CreationAgeInDays', comment: 'Art. L123-22 du Code de commerce', record: false, created: T0 - 300 * D }],
    cases: [], searches: [],
    dlp: [{ name: 'Données financières France', mode: 'TestWithNotifications', loc: ['Exchange', 'SharePoint', 'OneDrive', 'Teams'], sit: ['Numéro de carte de crédit', 'Code IBAN (International Banking Account Number)'], created: T0 - 60 * D }],
  };
  // enregistrements d'audit générés (graine) + ceux du scénario
  const R = rng('audit'); const recs = [];
  const ops = [['FileAccessed', 'SharePointFileOperation'], ['FileModified', 'SharePointFileOperation'], ['FileUploaded', 'SharePointFileOperation'], ['MailItemsAccessed', 'ExchangeItem'], ['UserLoggedIn', 'AzureActiveDirectoryStsLogon'], ['Send', 'ExchangeItem'], ['TeamsSessionStarted', 'MicrosoftTeams']];
  const people = L.users.filter(u => u._g && u.enabled).slice(0, 60);
  for (let i = 0; i < 90; i++) { const [op, rt] = ops[Math.floor(R() * ops.length)]; const u = people[Math.floor(R() * people.length)]; recs.push({ at: T0 - Math.floor(R() * 20 * D), op, rt, user: u.upn, obj: rt === 'SharePointFileOperation' ? `${SP_ROOT}/sites/ventes/Documents partages/Clients/Offre-${1000 + i}.docx` : '', ip: `10.10.${20 + (i % 3)}.${30 + (i % 90)}`, site: rt === 'SharePointFileOperation' ? `${SP_ROOT}/sites/ventes` : '' }); }
  L.pv.records = recs;
}
X.newCase = function (L, p) {
  if (!p.name) throw new Error('Cannot validate argument on parameter \'Name\'. The argument is null or empty.');
  if (L.pv.cases.some(c => lc(c.name) === lc(p.name))) throw new Error(`The compliance case "${p.name}" already exists.`);
  const c = { name: p.name, id: gid('case:' + p.name), desc: p.desc || '', status: 'Active', type: 'eDiscovery', created: L.now, holds: [], members: ['adm-quentin@' + DOMAIN] };
  L.pv.cases.push(c); X.log(L, 'newcase', { name: c.name }); return c;
};
X.caseOf = (L, n) => L.pv.cases.find(c => lc(c.name) === lc(n) || lc(c.id) === lc(n)) || null;
X.hold = (L, n) => { for (const c of L.pv.cases) for (const h of c.holds) if (lc(h.name) === lc(n) || lc(h.id) === lc(n)) return { c, h }; return null; };
X.newHold = function (L, p) {
  const c = X.caseOf(L, p.case); if (!c) throw new Error(`The compliance case "${p.case}" couldn't be found.`);
  if (c.status !== 'Active') throw new Error('The case is closed. Reopen the case before adding a hold.');
  if (X.hold(L, p.name)) throw new Error(`A policy with the name "${p.name}" already exists.`);
  const ex = (p.ex || []).map(e => { const m = X.mbx(L, e); if (!m) throw new Error(`The location "${e}" is not valid: the mailbox couldn't be found.`); return m.smtp; });
  const sp = (p.sp || []).map(s => { const site = X.site(L, s); if (!site) throw new Error(`The location "${s}" is not valid: the site couldn't be found.`); return site.url; });
  if (!ex.length && !sp.length && !(p.pf)) throw new Error('At least one location must be specified (ExchangeLocation, SharePointLocation or PublicFolderLocation).');
  const h = { name: p.name, id: gid('hold:' + p.name), enabled: p.enabled !== false, ex, sp, rules: [], created: L.now, dist: 'Pending' };
  c.holds.push(h); X.log(L, 'newhold', { name: h.name }); return h;
};
X.newHoldRule = function (L, p) {
  const f = X.hold(L, p.policy); if (!f) throw new Error(`The policy "${p.policy}" couldn't be found.`);
  if (f.h.rules.length) throw new Error('A case hold policy can only have one rule.');
  const r = { name: p.name || f.h.name, query: p.query || '' }; f.h.rules.push(r); f.h.dist = 'Success';
  X.log(L, 'newholdrule', { policy: f.h.name }); return r;
};
X.retPol = (L, n) => L.pv.ret.find(p => lc(p.name) === lc(n) || lc(p.id) === lc(n)) || null;
X.newRetPolicy = function (L, p) {
  if (!p.name) throw new Error('Cannot validate argument on parameter \'Name\'. The argument is null or empty.');
  if (X.retPol(L, p.name)) throw new Error(`A policy with the name "${p.name}" already exists.`);
  const loc = {};
  for (const [k, v] of Object.entries(p.loc || {})) { if (!v || !v.length) continue; loc[k] = v.map(x => lc(x) === 'all' ? 'All' : x); }
  if (!Object.keys(loc).length) throw new Error('At least one location must be specified.');
  if ((loc.TeamsChat || loc.TeamsChannel) && Object.keys(loc).some(k => !/^Teams/.test(k))) throw new Error('Teams locations can\'t be combined with other locations in the same retention policy.');
  const pol = { name: p.name, id: gid('ret:' + p.name), enabled: p.enabled !== false, mode: 'Enforce', loc, rules: [], created: L.now, dist: 'Pending', comment: p.comment || '' };
  L.pv.ret.push(pol); X.log(L, 'newret', { name: pol.name }); return pol;
};
X.newRetRule = function (L, p) {
  const pol = X.retPol(L, p.policy); if (!pol) throw new Error(`The policy "${p.policy}" couldn't be found.`);
  if (p.publish && p.publish.length) {
    const tags = p.publish.map(t => { const tag = L.pv.tags.find(x => lc(x.name) === lc(t)); if (!tag) throw new Error(`The retention label "${t}" couldn't be found.`); return tag.name; });
    if (pol.rules.some(r => r.duration)) throw new Error('A policy that retains or deletes content can\'t also publish labels.');
    const r = { name: p.name || pol.name + ' - publication', publish: tags }; pol.rules.push(r); pol.dist = 'Success'; X.log(L, 'publish', { policy: pol.name, tags }); return r;
  }
  if (pol.rules.some(r => r.publish && r.publish.length)) throw new Error('A label policy can\'t also retain or delete content.');
  const action = ['Keep', 'Delete', 'KeepAndDelete'].find(x => lc(x) === lc(p.action || 'Keep'));
  if (!action) throw new Error(`Cannot bind parameter 'RetentionComplianceAction'. Valid values are: Keep, Delete, KeepAndDelete.`);
  const dur = lc(p.duration) === 'unlimited' ? 'Unlimited' : +p.duration; if (dur !== 'Unlimited' && !(dur > 0)) throw new Error('RetentionDuration must be a positive number of days or "Unlimited".');
  const r = { name: p.name || pol.name, duration: dur, action, type: p.type || 'CreationAgeInDays', publish: [] };
  pol.rules.push(r); pol.dist = 'Success'; X.log(L, 'newretrule', { policy: pol.name }); return r;
};
X.newTag = function (L, p) {
  if (!p.name) throw new Error('Cannot validate argument on parameter \'Name\'. The argument is null or empty.');
  if (L.pv.tags.some(t => lc(t.name) === lc(p.name))) throw new Error(`A retention label with the name "${p.name}" already exists.`);
  const action = ['Keep', 'Delete', 'KeepAndDelete'].find(x => lc(x) === lc(p.action || ''));
  if (!action) throw new Error('RetentionAction is required. Valid values are: Keep, Delete, KeepAndDelete.');
  const dur = lc(p.duration) === 'unlimited' ? 'Unlimited' : +p.duration; if (dur !== 'Unlimited' && !(dur > 0)) throw new Error('RetentionDuration must be a positive number of days or "Unlimited".');
  const type = ['CreationAgeInDays', 'ModificationAgeInDays', 'TaggedAgeInDays', 'EventAgeInDays'].find(x => lc(x) === lc(p.type || 'CreationAgeInDays'));
  if (!type) throw new Error('RetentionType must be CreationAgeInDays, ModificationAgeInDays, TaggedAgeInDays or EventAgeInDays.');
  const t = { name: p.name, id: gid('tag:' + p.name), action, duration: dur, type, comment: p.comment || '', record: !!p.record, created: L.now };
  L.pv.tags.push(t); X.log(L, 'newtag', { name: t.name }); return t;
};
X.setAudit = function (L, on) { if (on && !L.pv.audit) L.pv.auditOnAt = L.now; if (!on && L.pv.audit) L.pv.auditOffFrom = L.now; L.pv.audit = !!on; X.log(L, 'audit', { on: !!on }); };
X.auditSearch = function (L, f) {
  if (!f.start || !f.end) throw new Error('StartDate and EndDate are required.');
  if (f.end < f.start) throw new Error('The StartDate must be earlier than the EndDate.');
  if (L.now - f.start > 180 * D) throw new Error('The audit log search is limited to the retention period of your audit records (180 days for Audit (Standard)).');
  const offFrom = L.pv.auditOffFrom || 0, offTo = L.pv.audit ? (L.pv.auditOnAt || 0) : L.now;
  let rows = L.pv.records.filter(r => r.at >= f.start && r.at <= f.end && !(offFrom && r.at >= offFrom && r.at < offTo));
  if (f.ops && f.ops.length) rows = rows.filter(r => f.ops.map(lc).includes(lc(r.op)));
  if (f.users && f.users.length) rows = rows.filter(r => f.users.map(lc).includes(lc(r.user)));
  if (f.rt) rows = rows.filter(r => lc(r.rt) === lc(f.rt));
  if (f.free) rows = rows.filter(r => lc(JSON.stringify(r)).includes(lc(f.free)));
  if (f.site) rows = rows.filter(r => lc(r.site) === lc(String(f.site).replace(/\/$/, '')));
  rows = rows.sort((a, b) => b.at - a.at).slice(0, f.size || 100);
  X.log(L, 'auditsearch', { ops: (f.ops || []).join(','), n: rows.length, enabled: L.pv.audit });
  return rows;
};

// ===================================================================== santé du service, sauvegarde, cycle de vie, rôles
function buildHealth(L) {
  L.health = {
    services: [['Exchange Online', 'serviceDegradation'], ['Microsoft Teams', 'serviceOperational'], ['SharePoint Online', 'serviceOperational'], ['OneDrive for Business', 'serviceOperational'], ['Microsoft Entra', 'serviceOperational'], ['Microsoft 365 suite', 'serviceOperational'], ['Microsoft Intune', 'serviceOperational'], ['Microsoft Purview', 'serviceOperational'], ['Applications Microsoft 365', 'serviceOperational'], ['Power BI', 'serviceOperational']],
    issues: [
      { id: 'EX1218734', title: 'Des utilisateurs peuvent constater des retards de remise des messages entrants', service: 'Exchange Online', status: 'serviceDegradation', cls: 'incident', start: T0 - 3 * H, impact: 'Les utilisateurs peuvent constater des retards de plusieurs minutes à la réception des messages provenant d\'expéditeurs externes.', feature: 'Flux de messagerie', updated: T0 - 25 * MIN, user: true },
      { id: 'TM1217902', title: 'Les utilisateurs ne voient pas la transcription de certaines réunions enregistrées', service: 'Microsoft Teams', status: 'serviceRestored', cls: 'advisory', start: T0 - 30 * H, impact: 'Les transcriptions apparaissent avec un délai pouvant atteindre 24 heures.', feature: 'Réunions', updated: T0 - 5 * H, user: true },
      { id: 'SP1216455', title: 'Le chargement de la page Sites actifs du Centre d\'administration SharePoint est lent', service: 'SharePoint Online', status: 'serviceRestored', cls: 'advisory', start: T0 - 3 * D, impact: 'Les administrateurs peuvent constater une lenteur.', feature: 'Administration', updated: T0 - 2 * D, user: false },
    ],
    messages: [
      { id: 'MC1189342', title: 'Retrait de Get-MessageTrace et Get-MessageTraceDetail : passez aux cmdlets V2', cat: 'Planifier le changement', service: 'Exchange Online', at: T0 - 70 * D, act: T0 - 60 * D },
      { id: 'MC1174411', title: 'Le journal d\'audit unifié devient obligatoire pour les nouvelles fonctionnalités de Copilot', cat: 'Rester informé', service: 'Microsoft Purview', at: T0 - 40 * D },
      { id: 'MC1201190', title: 'Microsoft 365 Backup : nouvelles options de restauration granulaire pour OneDrive', cat: 'Rester informé', service: 'Microsoft 365 suite', at: T0 - 12 * D },
      { id: 'MC1196024', title: 'Teams : les canaux partagés acceptent désormais l\'ajout de groupes de sécurité imbriqués', cat: 'Rester informé', service: 'Microsoft Teams', at: T0 - 20 * D },
    ],
  };
  L.backup = { billing: true, policies: [], restores: [] };
  L.lifecycle = null;
}
X.addRole = function (L, who, role, on) {
  const u = X.resolveUser(L, who); if (!u) throw new Error(`Resource '${who}' does not exist or one of its queried reference-property objects are not present.`);
  if (!ROLES.some(r => r[0] === role)) throw new Error(`Role ${role} not found.`);
  u.roles = u.roles.filter(r => r !== role); if (on) u.roles.push(role);
  X.log(L, 'role', { who: u.upn, role, on }); return u;
};
X.setUser = function (L, who, p) {
  const u = X.resolveUser(L, who); if (!u) throw new Error(`Resource '${who}' does not exist or one of its queried reference-property objects are not present.`);
  const synced = u.src === 'ad';
  for (const k of ['dept', 'job', 'city', 'name', 'company']) if (k in p && synced) throw new Error('Unable to update the specified properties for on-premises mastered Directory Sync objects or objects currently undergoing migration.');
  if ('ul' in p) { const v = String(p.ul || '').toUpperCase(); if (v && !/^[A-Z]{2}$/.test(v)) throw new Error(`Invalid value specified for property 'usageLocation' of resource 'User'.`); u.ul = v || null; }
  if ('enabled' in p) { if (synced) throw new Error('Unable to update the specified properties for on-premises mastered Directory Sync objects or objects currently undergoing migration.'); u.enabled = !!p.enabled; }
  for (const k of ['dept', 'job', 'city', 'name', 'company']) if (k in p) u[k] = p[k];
  X.log(L, 'setuser', Object.assign({ who: u.upn }, clone(p))); return u;
};
X.blockUser = function (L, who, block) {
  const u = X.resolveUser(L, who); if (!u) throw new Error(`Resource '${who}' does not exist.`);
  u.enabled = !block; if (block) u.revokedAt = L.now; X.log(L, 'block', { who: u.upn, block }); return u;
};
X.revoke = function (L, who) { const u = X.resolveUser(L, who); if (!u) throw new Error(`Resource '${who}' does not exist or one of its queried reference-property objects are not present.`); u.revokedAt = L.now; X.log(L, 'revoke', { who: u.upn }); return u; };
X.setLifecycle = function (L, p) {
  const days = +p.days; if (!(days >= 30)) throw new Error('Invalid value specified for property \'groupLifetimeInDays\'. The group lifetime must be at least 30 days.');
  const types = ['All', 'Selected', 'None'].find(x => lc(x) === lc(p.types || 'All')); if (!types) throw new Error('Invalid value specified for property \'managedGroupTypes\'. Valid values are All, Selected and None.');
  const mail = String(p.mail || '').trim(); if (!mail) throw new Error('One or more alternate notification email addresses are required for groups without owners.');
  L.lifecycle = { id: L.lifecycle ? L.lifecycle.id : gid('lcp' + L.seq), days, types, mail, selected: (L.lifecycle && L.lifecycle.selected) || [] };
  X.log(L, 'lifecycle', { days, types }); return L.lifecycle;
};
X.groupOwner = function (L, g, who, on = true) {
  const u = X.resolveUser(L, who); if (!u) throw new Error(`Resource '${who}' does not exist or one of its queried reference-property objects are not present.`);
  if (on && g.owners.includes(u.id)) throw new Error('One or more added object references already exist for the following modified properties: \'owners\'.');
  g.owners = g.owners.filter(x => x !== u.id); if (on) g.owners.push(u.id);
  X.log(L, 'owner', { group: g.name, who: u.upn, on }); return g;
};
X.newBackupPolicy = function (L, p) {
  if (!L.backup.billing) throw new Error('Configure la facturation à l\'utilisation avant d\'activer Microsoft 365 Backup.');
  const svc = ['Exchange', 'OneDrive', 'SharePoint'].find(x => lc(x) === lc(p.service)); if (!svc) throw new Error('Service inconnu.');
  if (L.backup.policies.some(x => x.service === svc)) throw new Error(`Une stratégie de protection ${svc} existe déjà : modifie-la.`);
  if (!p.items || !p.items.length) throw new Error('Ajoute au moins un élément à protéger.');
  const pol = { service: svc, name: p.name || `Stratégie de sauvegarde ${svc}`, items: p.items.slice(), status: 'Active', created: L.now, rpo: svc === 'Exchange' ? '10 minutes' : '10 minutes', keep: '1 an' };
  L.backup.policies.push(pol); X.log(L, 'backup', { service: svc, n: pol.items.length }); return pol;
};

// ===================================================================== événements, horloge, création, persistance
X.log = (L, k, f = {}) => { L.seq = (L.seq || 0) + 1; L.ev.push(Object.assign({ k, at: L.now, n: L.seq }, f)); if (L.ev.length > 400) L.ev.splice(0, L.ev.length - 400); };
X.hasEv = (L, k, f) => L.ev.some(e => e.k === k && (!f || f(e)));
X.tick = (L, dt) => { L.now += dt; return false; };

function base(spec) {
  const L = { spec: spec ? spec.id : null, now: T0, seq: 0, ev: [], ui: {}, R: {}, ps: {}, tenant: { name: 'Aurora', country: 'FR', id: TENANT_ID, domains: [DOMAIN, INITIAL, 'aurorasport.mail.onmicrosoft.com', 'billetterie.' + DOMAIN] } };
  buildUsers(L); buildGroups(L);
  L.prepaid = {};
  L.mbx = {};
  buildSpo(L); buildTeams(L); buildPurview(L); buildHealth(L);
  L.trules = [
    { id: gid('rule:ext'), name: 'Bloquer les pièces jointes exécutables', prio: 0, state: 'Enabled', mode: 'Enforce', comments: 'Créée par Ondalis (ticket ON-4471)', cond: { attExt: ['exe', 'js', 'vbs', 'ps1', 'bat', 'cmd', 'scr', 'msi'], fromScope: 'NotInOrganization', sentToScope: null, subj: [] }, act: { reject: 'Pièce jointe refusée par la politique de sécurité d\'Aurora.', prepend: null, disclaimer: null }, created: T0 - 210 * D, by: 'ondalis.support@' + DOMAIN },
    { id: gid('rule:disc'), name: 'Mention légale sortante', prio: 1, state: 'Enabled', mode: 'Enforce', comments: '', cond: { attExt: [], fromScope: 'InOrganization', sentToScope: 'NotInOrganization', subj: [] }, act: { reject: null, prepend: null, disclaimer: { text: 'Aurora SAS — Ce message et ses pièces jointes sont confidentiels.', loc: 'Append' } }, created: T0 - 500 * D, by: 'adm-quentin@' + DOMAIN },
  ];
  L.conn = { out: [], in: [{ id: gid('ic:print'), name: 'Relais multifonctions siège', enabled: true, type: 'OnPremises', senders: ['*'], requireTls: true, ips: ['203.0.113.24'], restrictIPs: true, comment: 'Imprimantes et scanners (envoi vers messagerie)', created: T0 - 640 * D }] };
  L.outspam = [{ name: 'Default', autoFwd: 'Automatic', notify: false, extLimit: 500, intLimit: 1000, dayLimit: 1000, action: 'BlockUserForToday', isDefault: true }];
  L.extTag = { enabled: false, allow: [] };
  L.orgAudit = true;
  return L;
}
X.base = base;
function finalize(L) {
  // nombre de licences achetées = consommées au démarrage + marge propre à chaque mission
  const ls = X.licState(L);
  for (const s of SKUS) if (L.prepaid[s.id] == null) L.prepaid[s.id] = ls.used[s.id] + (s.id === F3 ? 3 : s.id === PBI ? 6 : 0);
  if (!L.msgs) L.msgs = buildTrace(L);
}
X.createLab = function (spec) {
  const L = base(spec);
  const setup = X.setups[spec && spec.n];
  if (setup) setup(L, spec);
  if (spec && typeof spec.setup === 'function') spec.setup(L);
  finalize(L);
  L.ev = []; L.seq = 0; L.ui = {}; L.R = {}; L.ps = {};
  L.consoles = (spec && spec.consoles) || ['admin', 'exo', 'spo', 'teams', 'purview'];
  return L;
};
// persistance : les comptes générés inchangés sont stockés par identifiant seulement
X.snapshot = function (L) {
  const B = base({ id: L.spec }); const bmap = {}; B.users.forEach((u, i) => { bmap[u.id] = [i, JSON.stringify(u)]; });
  const o = Object.assign({}, L); delete o.R; delete o.ui; delete o.msgs; delete o.health;
  o.pv = Object.assign({}, L.pv); delete o.pv.records;
  o.users = L.users.map(u => (bmap[u.id] && bmap[u.id][1] === JSON.stringify(u)) ? bmap[u.id][0] : u);
  o.uiRoute = L.ui && L.ui.route || null;
  return JSON.stringify(o);
};
// le suivi des messages, les enregistrements d'audit et l'état du service ne changent pas pendant une mission : ils sont recalculés
X.restore = function (spec, json) {
  try {
    const o = typeof json === 'string' ? JSON.parse(json) : json;
    if (!o || !Array.isArray(o.users) || !o.spo) return X.createLab(spec);
    const B = base(spec); const F = X.createLab(spec);
    const L = Object.assign({}, o);
    L.users = o.users.map(x => typeof x === 'number' ? B.users[x] : x).filter(Boolean);
    L.msgs = F.msgs; L.health = F.health; L.pv = Object.assign({}, o.pv, { records: F.pv.records });
    L.ui = { route: o.uiRoute || null }; delete L.uiRoute; L.R = {}; L.ps = L.ps || {};
    return L;
  } catch (e) { return X.createLab(spec); }
};

// ===================================================================== mises en situation des missions
const Unick = (L, nick) => L.users.find(u => u.upn.startsWith(nick + '@'));
X.U = Unick;
X.setups = {
  // M1 — licences : 410 E3 toutes consommées, 6 comptes partis gardent la leur, recrues sans licence
  1: (L) => {
    const gone = L.users.filter(u => u._g && u.dept === 'Production').slice(0, 5).concat([Unick(L, 'emma.laurent')]);
    gone.forEach((u, i) => { u.enabled = false; u.lastSignIn = T0 - (40 + 9 * i) * D; u.job = u.job; });
    L.m1gone = gone.map(u => u.id);
    const fac = Unick(L, 'factures'); fac.direct = [{ sku: E3, dis: [] }]; L.mbx[fac.id] = mkMbx(L, fac, { sizeGB: 62.4, items: 184210, type: 'SharedMailbox' });
    const R = ['Maëlle Garnier', 'Yanis Benali', 'Lucie Perrin'];
    L.m1new = R.map((n, i) => { const [f, s] = n.split(' '); const u = mkUser(L, { nick: slug(f) + '.' + slug(s), name: n, given: f, sur: s, dept: 'Service client', job: 'Conseiller client', city: 'Lyon', src: 'ad', ul: null, direct: [], created: T0 - (3 - i) * D, lastSignIn: 0 }); L.users.push(u); return u.id; });
    for (const nick of ['margaux.dupont', 'antoine.leroy']) { const u = Unick(L, nick); u.ul = null; u.direct = []; u.created = T0 - 6 * D; }
    L.prepaid[PBI] = 15; // 9 utilisées par la Direction et la Finance
    L.users.filter(u => (u.dept === 'Finance' || u.dept === 'Direction') && !/^(margaux|antoine)\./.test(u.upn)).slice(0, 9).forEach(u => u.direct.push({ sku: PBI, dis: [] }));
  },
  // M2 — départ de Paul Mercier, boîte partagée du service client
  2: (L) => {
    const p = Unick(L, 'paul.mercier'); p.lastSignIn = T0 - 3 * D; p.enabled = false;
    const m = mkMbx(L, p, { sizeGB: 7.81, items: 21407, fwdSmtp: 'paul.mercier.perso@gmail.example', deliverFwd: true }); L.mbx[p.id] = m;
  },
  // M3 — flux de messagerie : PDF bloqués, partenaire Ondalis, transfert automatique
  3: (L) => {
    L.outspam[0].autoFwd = 'On';
    const r = L.trules[0]; r.cond.attExt = ['exe', 'js', 'vbs', 'ps1', 'bat', 'cmd', 'scr', 'msi', 'pdf', 'zip']; r.comments = 'Créée par Ondalis (ticket ON-4471) — ajout pdf, zip le 09/12 suite à une alerte';
    L.msgs = buildTrace(L);
    const fail = (subject, at, file) => msg(L, { from: 'facturation@ondalis.example', to: 'factures@' + DOMAIN, subject, at, status: 'Failed', ip: '198.51.100.73', size: 412000, events: [
      { at, event: 'Receive', action: '', detail: 'Message received by: PR3P192MB0714.EURP192.PROD.OUTLOOK.COM using TLS1.2 with AES256' },
      { at: at + 900, event: 'Transport rule', action: '', detail: `Transport rule: 'Bloquer les pièces jointes exécutables', rule ID: ${r.id}, action: RejectMessage. Attachment: ${file}` },
      { at: at + 1100, event: 'Fail', action: '', detail: 'Reason: [{LED=550 5.7.1 Pièce jointe refusée par la politique de sécurité d\'Aurora.};{MSG=};{FQDN=};{IP=};{LRT=}]. OutboundProxyTargetIP: . OutboundProxyTargetHostName: ' },
    ] });
    L.msgs.push(fail('Facture FA-2026-1187 — billetterie novembre', T0 - 20 * H, 'FA-2026-1187.pdf'), fail('Facture FA-2026-1192 — prestations décembre', T0 - 6 * H, 'FA-2026-1192.pdf'), fail('Relance : facture FA-2026-1187', T0 - 2 * H, 'FA-2026-1187.pdf'));
    L.msgs.push(msg(L, { from: 'facturation@ondalis.example', to: 'sarah.lambert@' + DOMAIN, subject: 'Planning billetterie Salon 2027', at: T0 - 26 * H, status: 'Delivered', ip: '198.51.100.73' }));
    L.msgs.push(msg(L, { from: 'camille.dubois@' + DOMAIN, to: 'camille.dubois.perso@gmail.example', subject: 'TR: Plan média 2027 (confidentiel)', at: T0 - 9 * H, status: 'Delivered', ip: '' }));
    const c = Unick(L, 'camille.dubois'); const cm = mkMbx(L, c); cm.rules.push({ id: gid('ir:cam'), name: 'Copie perso', enabled: true, prio: 1, fwdTo: ['camille.dubois.perso@gmail.example'], desc: 'If the message: includes these words in the subject... \'plan\'\nTake the following actions: forward the message to \'camille.dubois.perso@gmail.example\'' }); L.mbx[c.id] = cm;
  },
  // M4 — partage externe trop ouvert
  4: (L) => {
    L.spo.sites.filter(s => s.kind === 'site' && s.url !== SP_ROOT && !/direction|procedures/.test(s.url)).forEach(s => { s.sharing = 'ExternalUserAndGuestSharing'; });
  },
  // M5 — restauration
  5: (L) => {
    const p = Unick(L, 'paul.mercier'); p.enabled = false; p.lastSignIn = T0 - 18 * D; p.direct = [];
  },
  // M6 — Teams
  6: (L) => {},
  // M7 — conformité : audit coupé par Ondalis, litige Vertiflex
  7: (L) => {
    L.pv.audit = false; L.pv.auditOffFrom = T0 - 13 * D;
    const s = Unick(L, 'sarah.lambert'); const g = Unick(L, 'thomas.girard_infogerance-alpes.fr#EXT#') || L.users.find(u => /thomas\.girard/.test(u.upn));
    for (let i = 0; i < 14; i++) L.pv.records.push({ at: T0 - 17 * D + i * 9 * MIN, op: 'FileDeleted', rt: 'SharePointFileOperation', user: s.upn, obj: `${SP_ROOT}/sites/ventes/Documents partages/Clients/Vertiflex/${['Contrat-cadre-2024.pdf', 'Avenant-1.docx', 'Avenant-2.docx', 'Bon-de-commande-0412.pdf', 'PV-recette.pdf', 'Echanges-tarifs.xlsx', 'Devis-V3.docx'][i % 7]}`, ip: '10.10.20.57', site: `${SP_ROOT}/sites/ventes` });
    for (let i = 0; i < 6; i++) L.pv.records.push({ at: T0 - 16 * D + i * 13 * MIN, op: 'FileDeleted', rt: 'SharePointFileOperation', user: g.upn, obj: `${SP_ROOT}/sites/ventes/Documents partages/Clients/Vertiflex/Archives/Mail-${i + 1}.msg`, ip: '185.24.10.8', site: `${SP_ROOT}/sites/ventes` });
  },
  // M8 — l'audit de fin de contrat Ondalis
  8: (L) => {
    L.outspam[0].autoFwd = 'On';
    const c = Unick(L, 'camille.dubois'); const cm = mkMbx(L, c);
    cm.rules.push({ id: gid('ir:bec'), name: '.', enabled: true, prio: 1, fwdTo: ['compta.aurora-sport@outlook.example'], moveTo: 'RSS Subscriptions', markRead: true, desc: 'If the message: includes these words in the subject or body... \'facture\' or \'virement\' or \'IBAN\'\nTake the following actions: forward the message to \'compta.aurora-sport@outlook.example\' and mark the message as read and move the message to folder \'RSS Subscriptions\'' });
    L.mbx[c.id] = cm;
    const o = mkUser(L, { nick: 'ondalis.support', name: 'Ondalis Support (prestataire)', given: 'Ondalis', sur: 'Support', dept: 'Prestataire', job: 'Support infogérance', company: 'Ondalis', src: 'cloud', direct: [], mbx: false, roles: ['Exchange Administrator', 'SharePoint Administrator'], created: T0 - 700 * D, lastSignIn: T0 - 2 * D });
    L.users.push(o);
    const s = L.groups.find(g => g.name === 'Aurora - Salon 2025'); s.owners = [];
    const v = L.groups.find(g => g.name === 'Aurora - Ventes'); v.owners = [];
  },
};
if (typeof module !== 'undefined') module.exports = X;
})(typeof window !== 'undefined' ? window : globalThis);

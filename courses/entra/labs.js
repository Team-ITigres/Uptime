/* Uptime · Entra ID — missions (window.LABS). Console : solutionSteps + solve(L, api) ; PowerShell : solution.PS. */
(function (G) {
'use strict';
const X = G.ENTRA; const Q = X.q; const { gid, D, H, MIN } = X.util;
const NEW3 = [['chloe.vasseur', 'Chloé Vasseur', 'Chloé', 'Vasseur', 'Responsable événementiel'], ['nicolas.ferrand', 'Nicolas Ferrand', 'Nicolas', 'Ferrand', 'Chargé d\'événements'], ['ines.kader', 'Inès Kader', 'Inès', 'Kader', 'Chargée d\'événements']];
const upn = l => `${l}@${X.DOMAIN}`;
const u = (L, k) => Q.user(L, k);
const grp = (L, n) => Q.group(L, n);
const addRole = (L, role, who) => { const x = u(L, who); L.assign.push({ id: gid('lab-asg' + role + x.id), roleId: X.RID(role), principalId: x.id, type: 'active', scope: '/', start: L.t0 - 90 * D, end: null, via: 'direct' }); };
const dropRole = (L, role, who) => { const x = u(L, who); L.assign = L.assign.filter(a => !(a.principalId === x.id && a.roleId === X.RID(role))); };
const bgExcluded = (L, p) => { const bg = grp(L, 'GRP-BreakGlass'); const b1 = u(L, 'bg-urgence-01'), b2 = u(L, 'bg-urgence-02'); return p.users.exc.groups.includes(bg.id) || (p.users.exc.users.includes(b1.id) && p.users.exc.users.includes(b2.id)); };
const isAdminsPolicy = (L, p) => { const g = grp(L, 'GRP-Admins-IT'); return p.users.inc.mode === 'select' && (p.users.inc.groups.includes(g.id) || p.users.inc.roles.includes(X.GA)); };
const phishPol = L => L.ca.find(p => !p.ms && p.grant.mode === 'grant' && p.grant.strength === X.PHISH && isAdminsPolicy(L, p));
const tapValid = (L, who) => { const x = u(L, who); return !!x && x.methods.some(m => m.type === 'tap' && m.start + m.life * MIN > X.now(L) && !m.used); };
const act = (L, op, a) => X.act(L, op, a);
const NORDIK = 'nordik.local', EMP = 'OU=Employes,OU=Nordik,DC=nordik,DC=local';

G.LABS = [
// ======================================================================= 1
{ id: 'entra-1', n: 1, title: 'Le service Événementiel', level: 'Fondation', mins: 15, tag: 'Utilisateurs et groupes',
  console: { start: 'users' }, routers: {},
  brief: `<p>Aurora crée un service <b>Événementiel</b> pour ses salons et courses sponsorisées. Trois personnes arrivent lundi ; elles n'existent pas dans l'AD, tu les crées directement dans le cloud.</p>
  <ul><li><b>Chloé Vasseur</b>, Responsable événementiel — <code>chloe.vasseur@aurora-sport.fr</code></li><li><b>Nicolas Ferrand</b>, Chargé d'événements — <code>nicolas.ferrand@aurora-sport.fr</code></li><li><b>Inès Kader</b>, Chargée d'événements — <code>ines.kader@aurora-sport.fr</code></li></ul>
  <p>Service : <b>Événementiel</b> (avec l'accent), emplacement d'utilisation <b>France</b>, licence <b>Microsoft 365 E3</b>. Puis un groupe de sécurité <b>dynamique</b> <code>GRP-Evenementiel</code> qui les capture automatiquement, aujourd'hui et pour les prochaines recrues.</p>`,
  objectives: [
    { t: 'Les 3 comptes existent, activés, avec le service « Événementiel »', c: L => NEW3.every(([l]) => { const x = Q.user(L, upn(l)); return x && x.upn === upn(l) && x.enabled && x.department === 'Événementiel'; }) },
    { t: 'Chacun a l\'emplacement d\'utilisation France et une licence Microsoft 365 E3', c: L => NEW3.every(([l]) => { const x = Q.user(L, upn(l)); return x && x.upn === upn(l) && x.usageLocation === 'FR' && x.licenses.includes('M365_E3'); }) },
    { t: 'Le groupe de sécurité GRP-Evenementiel existe, à appartenance dynamique', c: L => { const g = grp(L, 'GRP-Evenementiel'); return !!g && g.type === 'security' && g.membership === 'dynamic'; } },
    { t: 'Sa règle capture exactement les 3 nouveaux comptes', c: L => { const g = grp(L, 'GRP-Evenementiel'); if (!g) return false; const want = NEW3.map(([l]) => (Q.user(L, upn(l)) || {}).id).filter(Boolean); return want.length === 3 && g.members.length === 3 && want.every(id => g.members.includes(id)); } },
  ],
  hints: ['Entra ID &gt; <b>Utilisateurs</b> &gt; <b>Nouvel utilisateur</b> &gt; <b>Créer un nouvel utilisateur</b>. Le service se renseigne dans l\'onglet <b>Propriétés</b>, avec l\'emplacement d\'utilisation (rubrique Paramètres).', 'La licence ne se donne pas dans l\'assistant : ouvre l\'utilisateur &gt; <b>Licences</b> &gt; <b>Affectations</b>. Sans emplacement d\'utilisation, l\'attribution échoue.', 'Groupes &gt; <b>Nouveau groupe</b> : type Sécurité, type d\'appartenance <b>Utilisateur dynamique</b>, puis <b>Ajouter une requête dynamique</b>.', 'Règle : <code>user.department -eq "Événementiel"</code>. Attention : la comparaison ignore la casse, pas les accents. « Evenementiel » ne capturerait personne.'],
  solutionSteps: ['Créer les 3 utilisateurs (Utilisateurs &gt; Nouvel utilisateur), service <b>Événementiel</b>, emplacement d\'utilisation <b>France</b>.', 'Pour chacun : Licences &gt; Affectations &gt; <b>Microsoft 365 E3</b>.', 'Groupes &gt; Nouveau groupe : Sécurité, <b>GRP-Evenementiel</b>, appartenance <b>Utilisateur dynamique</b>, règle <code>user.department -eq "Événementiel"</code>.'],
  solve: (L) => {
    for (const [l, dn, gn, sn, job] of NEW3) { let x = Q.user(L, upn(l)); if (!x || x.upn !== upn(l)) x = act(L, 'user.create', { upn: upn(l), displayName: dn, givenName: gn, surname: sn, jobTitle: job, department: 'Événementiel', usageLocation: 'FR', city: 'Paris' }); else act(L, 'user.update', { id: x.id, patch: x.source === 'ad' ? { usageLocation: 'FR' } : { department: 'Événementiel', usageLocation: 'FR', enabled: true } }); act(L, 'user.update', { id: x.id, patch: { licenses: ['M365_E3'] } }); }
    const g = grp(L, 'GRP-Evenementiel'); if (g) act(L, 'group.update', { id: g.id, patch: { rule: 'user.department -eq "Événementiel"' } }); else act(L, 'group.create', { name: 'GRP-Evenementiel', desc: 'Service Événementiel (dynamique)', type: 'security', membership: 'dynamic', rule: 'user.department -eq "Événementiel"' });
  } },
// ======================================================================= 2
{ id: 'entra-2', n: 2, title: 'Trop d\'administrateurs généraux', level: 'Intermédiaire', mins: 15, tag: 'Rôles et moindre privilège',
  console: { start: 'roles' }, routers: {},
  setup: (L) => { addRole(L, 'Administrateur général', 'adm-marion'); addRole(L, 'Administrateur général', 'adm-julien'); addRole(L, 'Administrateur général', 'thomas.girard'); addRole(L, 'Administrateur général', 'svc-backup'); dropRole(L, 'Administrateur du support technique', 'adm-julien'); dropRole(L, 'Administrateur de l\'accès conditionnel', 'adm-marion'); },
  brief: `<p>L'audit annuel tombe : le tenant compte <b>7 administrateurs généraux</b>. Karim (DSI) te demande d'appliquer le <b>moindre privilège</b> avant vendredi.</p>
  <ul><li><b>ADM Julien Petit</b> (support) réinitialise des mots de passe : il lui faut le rôle adapté, pas plus.</li><li><b>ADM Marion Chevalier</b> (RSSI) gère l'accès conditionnel et la sécurité.</li><li><b>Thomas Girard</b>, consultant invité d'Infogérance Alpes, a fini sa mission il y a trois mois.</li><li><b>svc-backup</b> est un vieux compte de service : la sauvegarde passe désormais par une inscription d'application (l'identité propre d'une application, vue au chapitre 9).</li></ul>
  <p>Garde ton compte d'administration et les <b>deux comptes d'accès d'urgence</b>. Pas de PIM ici : le tenant est en Entra ID P1.</p>`,
  objectives: [
    { t: 'Entre 2 et 4 administrateurs généraux au total', c: L => { const n = Q.gaUsers(L).length; return n >= 2 && n <= 4; } },
    { t: 'Les deux comptes d\'accès d\'urgence restent Administrateurs généraux', c: L => ['bg-urgence-01', 'bg-urgence-02'].every(k => Q.hasRole(L, u(L, k).id, 'Administrateur général')) },
    { t: 'ADM Julien : Administrateur du support technique, plus Administrateur général', c: L => { const x = u(L, 'adm-julien'); return Q.hasRole(L, x.id, 'Administrateur du support technique') && !Q.hasRole(L, x.id, 'Administrateur général'); } },
    { t: 'ADM Marion : Administrateur de l\'accès conditionnel et de sécurité, plus Administrateur général', c: L => { const x = u(L, 'adm-marion'); return Q.hasRole(L, x.id, 'Administrateur de l\'accès conditionnel') && Q.hasRole(L, x.id, 'Administrateur de sécurité') && !Q.hasRole(L, x.id, 'Administrateur général'); } },
    { t: 'L\'invité Thomas Girard n\'a plus aucun rôle et ne peut plus se connecter', c: L => { const x = u(L, 'thomas.girard'); return !!x && !x.enabled && Q.rolesOf(L, x.id, 'any').length === 0; } },
    { t: 'svc-backup n\'a plus aucun rôle', c: L => Q.rolesOf(L, u(L, 'svc-backup').id, 'any').length === 0 },
  ],
  hints: ['Rôles et administrateurs &gt; <b>Administrateur général</b> : coche les comptes en trop, puis <b>Supprimer les attributions</b>.', 'Pour Julien : rôle <b>Administrateur du support technique</b> (réinitialise les mots de passe des non-administrateurs). Pour Marion : <b>Administrateur de l\'accès conditionnel</b> (elle a déjà Administrateur de sécurité).', 'Bloquer un invité : ouvre son compte &gt; <b>Modifier les propriétés</b> &gt; décoche <b>Compte activé</b>. Retirer le rôle seul ne suffit pas : il garderait l\'accès aux ressources partagées.'],
  solutionSteps: ['Rôle Administrateur général : supprimer ADM Marion, ADM Julien, Thomas Girard et svc-backup (reste : ADM Quentin + 2 comptes d\'urgence).', 'Attribuer <b>Administrateur du support technique</b> à ADM Julien et <b>Administrateur de l\'accès conditionnel</b> à ADM Marion.', 'Thomas Girard : Modifier les propriétés &gt; décocher Compte activé.'],
  solve: (L) => {
    for (const k of ['adm-marion', 'adm-julien', 'thomas.girard', 'svc-backup']) { const x = u(L, k); for (const a of L.assign.filter(a => a.principalId === x.id && (a.roleId === X.GA || k === 'thomas.girard' || k === 'svc-backup'))) act(L, 'role.unassign', { id: a.id }); }
    if (!Q.hasRole(L, u(L, 'adm-julien').id, 'Administrateur du support technique')) act(L, 'role.assign', { roleId: X.RID('Administrateur du support technique'), principal: u(L, 'adm-julien').id });
    if (!Q.hasRole(L, u(L, 'adm-marion').id, 'Administrateur de l\'accès conditionnel')) act(L, 'role.assign', { roleId: X.RID('Administrateur de l\'accès conditionnel'), principal: u(L, 'adm-marion').id });
    act(L, 'user.update', { id: u(L, 'thomas.girard').id, patch: { enabled: false } });
  } },
// ======================================================================= 3
{ id: 'entra-3', n: 3, title: 'Des clés d\'accès pour les admins', level: 'Intermédiaire', mins: 18, tag: 'Authentification moderne',
  console: { start: 'authm/policies' }, routers: {},
  brief: `<p>Quentin a reçu un carton de <b>YubiKey 5C NFC</b>. Objectif : les comptes d'administration passent aux <b>clés d'accès (FIDO2)</b>, la méthode résistante à l'hameçonnage.</p>
  <ul><li>Active la méthode <b>Clé d'accès (FIDO2)</b> pour le groupe <code>GRP-Admins-IT</code>, avec la configuration en libre-service.</li><li>Active le <b>Passe d'accès temporaire</b> (TAP) pour ce même groupe, <b>à usage unique</b> : c'est lui qui permet d'inscrire la clé sans passer par un mot de passe.</li><li>Les admins ne doivent plus pouvoir utiliser le <b>SMS</b> : exclus leur groupe de cette méthode (garde-le pour les autres, beaucoup en dépendent encore).</li><li>Crée un TAP pour <b>ADM Marion</b> : elle inscrit sa clé cet après-midi.</li><li>Enfin, <b>termine la migration</b> des stratégies MFA/SSPR héritées, sans laisser personne sans méthode.</li></ul>`,
  objectives: [
    { t: 'Clé d\'accès (FIDO2) activée pour GRP-Admins-IT, libre-service autorisé', c: (L, api) => api.methodOn(L, 'fido2', 'GRP-Admins-IT') && L.authm.methods.fido2.selfService },
    { t: 'Passe d\'accès temporaire activé pour GRP-Admins-IT, à usage unique', c: (L, api) => api.methodOn(L, 'tap', 'GRP-Admins-IT') && L.authm.methods.tap.oneTime },
    { t: 'GRP-Admins-IT est exclu de la méthode SMS (toujours activée pour les autres)', c: (L, api) => api.excluded(L, 'sms', 'GRP-Admins-IT') && api.methodOn(L, 'sms') && L.authm.methods.sms.inc.some(t => t.t === 'all') },
    { t: 'ADM Marion a un passe d\'accès temporaire valide', c: L => tapValid(L, 'adm-marion') },
    { t: 'Migration terminée, et aucun utilisateur ne perd sa MFA', c: L => L.authm.migration === 'complete' && L.users.filter(x => !x.deleted && x.methods.some(m => ['authenticator', 'sms'].includes(m.type))).every(x => X.usableMethods(L, x).length > 0) },
  ],
  hints: ['Méthodes d\'authentification &gt; <b>Stratégies</b> : clique sur une méthode, onglet <b>Activer et cibler</b>, puis <b>Configurer</b>.', 'Cible : <b>Sélectionner des groupes</b> &gt; Ajouter des groupes &gt; GRP-Admins-IT. Pour le SMS, reste sur « Tous les utilisateurs » et utilise l\'onglet <b>Exclure</b>.', 'Le TAP d\'un utilisateur se crée dans sa fiche : Utilisateurs &gt; ADM Marion Chevalier &gt; <b>Méthodes d\'authentification</b> &gt; Ajouter une méthode.', '<b>Gérer la migration</b> &gt; Migration terminée. Le panneau te prévient si des utilisateurs perdraient leur méthode (méthodes autorisées seulement par l\'ancienne stratégie).'],
  solutionSteps: ['Clé d\'accès (FIDO2) : Activer, cible GRP-Admins-IT, Configurer &gt; libre-service Oui.', 'Passe d\'accès temporaire : Activer, cible GRP-Admins-IT, Configurer &gt; utilisation unique Oui.', 'SMS : onglet Exclure &gt; GRP-Admins-IT.', 'ADM Marion &gt; Méthodes d\'authentification &gt; Ajouter &gt; Passe d\'accès temporaire.', 'Gérer la migration &gt; Migration terminée.'],
  solve: (L) => {
    const g = grp(L, 'GRP-Admins-IT');
    act(L, 'authm.update', { method: 'fido2', patch: { enabled: true, inc: [{ t: 'group', id: g.id }], selfService: true } });
    act(L, 'authm.update', { method: 'tap', patch: { enabled: true, inc: [{ t: 'group', id: g.id }], oneTime: true } });
    act(L, 'authm.update', { method: 'sms', patch: { enabled: true, inc: [{ t: 'all' }], exc: [{ t: 'group', id: g.id }] } });
    act(L, 'user.addMethod', { id: u(L, 'adm-marion').id, type: 'tap', life: 60, oneTime: true });
    act(L, 'authm.migration', { state: 'complete' });
  } },
// ======================================================================= 4
{ id: 'entra-4', n: 4, title: 'MFA résistante à l\'hameçonnage pour les admins', level: 'Avancé', mins: 22, tag: 'Accès conditionnel',
  console: { start: 'ca/policies' }, routers: {},
  setup: (L) => { const g = grp(L, 'GRP-Admins-IT'); Object.assign(L.authm.methods.fido2, { enabled: true, inc: [{ t: 'group', id: g.id }] }); L.authm.migration = 'complete'; for (const k of ['adm-marion', 'adm-julien']) { const x = u(L, k); x.methods.push({ id: gid('fido-' + k), type: 'fido2', model: 'YubiKey 5C NFC', aaguid: 'ee882879-721c-4913-9775-3dfcce97072a', kind: 'device-bound', created: L.t0 - 3 * D }); } },
  brief: `<p>Les trois admins ont leur clé d'accès. Place à la règle : <b>tout compte d'administration doit présenter une MFA résistante à l'hameçonnage</b>, sur toutes les ressources.</p>
  <ol><li>Crée la stratégie <b>en rapport seul</b> : cible <code>GRP-Admins-IT</code> (ou les rôles d'annuaire), toutes les ressources, contrôle « Exiger la force d'authentification » = <b>MFA résistante à l'hameçonnage</b>.</li><li><b>Exclus les comptes d'accès d'urgence</b> (<code>GRP-BreakGlass</code>).</li><li>Vérifie l'effet avec <b>What If</b> sur un compte d'administration.</li><li>Puis active-la, sans t'enfermer dehors.</li></ol>`,
  objectives: [
    { t: 'Une stratégie cible les administrateurs (GRP-Admins-IT ou rôle Administrateur général) sur toutes les ressources', c: L => L.ca.some(p => !p.ms && isAdminsPolicy(L, p) && p.apps.mode === 'all') },
    { t: 'Elle exige la force « MFA résistante à l\'hameçonnage »', c: L => !!phishPol(L) },
    { t: 'Elle exclut les comptes d\'accès d\'urgence', c: L => { const p = phishPol(L); return !!p && bgExcluded(L, p); } },
    { t: 'Tu as testé avec What If l\'effet sur un compte d\'administration', c: L => { const p = phishPol(L); return !!p && L.events.some(e => e.name === 'whatif' && /^adm-/.test(e.user || '') && (e.apply || []).includes(p.id)); } },
    { t: 'La stratégie est activée', c: L => { const p = phishPol(L); return !!p && p.state === 'enabled' && bgExcluded(L, p); } },
  ],
  hints: ['Accès conditionnel &gt; Stratégies &gt; <b>Nouvelle stratégie</b>. Utilisateurs &gt; Inclure &gt; Sélectionner &gt; Utilisateurs et groupes &gt; GRP-Admins-IT. Onglet <b>Exclure</b> &gt; GRP-BreakGlass.', 'Ressources cibles &gt; Inclure &gt; <b>Toutes les ressources</b>. Accorder &gt; Accorder l\'accès &gt; <b>Exiger la force d\'authentification</b> &gt; MFA résistante à l\'hameçonnage.', 'Laisse <b>Rapport seul</b> et crée. Puis bouton <b>What If</b> : utilisateur ADM Marion, ressource Office 365 Exchange Online, plateforme Windows, navigateur.', 'Rouvre la stratégie, passe sur <b>Activé</b>, Enregistrer. Ton compte a une clé FIDO2 : pas de verrouillage.'],
  solutionSteps: ['Nouvelle stratégie « CA005 - Admins - MFA résistante à l\'hameçonnage » : inclure GRP-Admins-IT, exclure GRP-BreakGlass, toutes les ressources, force MFA résistante à l\'hameçonnage, Rapport seul.', 'What If sur ADM Marion : la stratégie apparaît dans « Stratégies qui s\'appliqueront ».', 'Rouvrir la stratégie, état Activé, Enregistrer.'],
  solve: (L) => {
    let p = phishPol(L); const g = grp(L, 'GRP-Admins-IT'), bg = grp(L, 'GRP-BreakGlass');
    const pol = { name: 'CA005 - Admins - MFA résistante à l\'hameçonnage', state: 'reportOnly', users: { inc: { mode: 'select', groups: [g.id] }, exc: { groups: [bg.id] } }, apps: { mode: 'all' }, grant: { mode: 'grant', strength: X.PHISH } };
    if (!p) p = act(L, 'ca.create', { policy: pol });
    const m = u(L, 'adm-marion'); const r = X.whatIf(L, { user: m, res: ['EXO'], platform: 'windows', client: 'browser', ip: '203.0.113.10', country: 'FR', device: null });
    act(L, 'event', { name: 'whatif', user: m.upn, res: 'EXO', apply: r.apply.map(a => a.p.id) });
    const np = X.util.clone(p); np.state = 'enabled'; if (!bgExcluded(L, np)) np.users.exc.groups.push(bg.id); act(L, 'ca.update', { id: p.id, policy: np });
  } },
// ======================================================================= 5
{ id: 'entra-5', n: 5, title: 'Pourquoi Sarah est bloquée ?', level: 'Intermédiaire', mins: 18, tag: 'Dépannage',
  console: { start: 'signins' }, routers: {}, simDefault: { user: 'sarah.lambert', app: 'Outlook', country: 'ES', platform: 'android', client: 'mobileDesktop' },
  setup: (L) => { const h = u(L, 'hugo.bernard'); h.methods = h.methods.filter(m => m.type === 'password'); },
  after: (L) => {
    const s = u(L, 'sarah.lambert'), h = u(L, 'hugo.bernard'); const ph = L.devices.find(d => d.owner === s.id && d.os !== 'Windows');
    const t = L.t0 - 50 * MIN;
    for (const [i, app] of [[0, 'Outlook'], [1, 'Teams'], [2, 'Outlook']]) { L._clock = t + i * 7 * MIN; X.simulateSignIn(L, { user: s.id, app, country: 'ES', city: 'Barcelone', platform: 'android', client: 'mobileDesktop', device: ph ? ph.id : null }); }
    for (const i of [0, 1]) { L._clock = t + 9 * MIN + i * 11 * MIN; X.simulateSignIn(L, { user: h.id, app: 'Outlook', country: 'FR', city: 'Lyon', platform: 'windows', client: 'browser', device: (L.devices.find(d => d.owner === h.id) || {}).id }); }
    L.signins.sort((a, b) => b.time - a.time);
  },
  brief: `<p>Lundi 8 h 40, deux tickets :</p><ul><li><b>Sarah Lambert</b> (grands comptes) est au salon ISPO à <b>Barcelone</b> : « Outlook et Teams refusent de se connecter sur mon téléphone ».</li><li><b>Hugo Bernard</b> (logistique, Lyon) revient de congé avec un <b>nouveau téléphone</b> : « on me demande de configurer une méthode et je n'y arrive pas ».</li></ul><p>Trouve la cause dans les <b>journaux de connexion</b> avant de toucher à quoi que ce soit, corrige proprement (sans désactiver de stratégie), puis vérifie. Le bouton <b>Simuler une connexion</b> (en haut) rejoue une tentative.</p>`,
  objectives: [
    { t: 'Tu as identifié dans les journaux la stratégie qui bloque Sarah (onglet Accès conditionnel)', c: L => L.events.some(e => e.name === 'signin-ca' && /^sarah\.lambert@/.test(e.user || '') && e.code === 53003) },
    { t: 'Sarah est ajoutée à l\'exception temporaire GRP-CA-Exception-Voyage', c: L => grp(L, 'GRP-CA-Exception-Voyage').members.includes(u(L, 'sarah.lambert').id) },
    { t: 'La stratégie de blocage géographique reste activée', c: L => { const p = L.ca.find(x => /CA003/.test(x.name)); return !!p && p.state === 'enabled' && p.net.configured && p.grant.mode === 'block'; } },
    { t: 'Une nouvelle connexion de Sarah depuis l\'Espagne réussit', c: L => L.signins.some(s => /^sarah\.lambert@/.test(s.upn) && s.country === 'ES' && s.status === 'success') },
    { t: 'Hugo a un passe d\'accès temporaire valide pour inscrire son nouveau téléphone', c: L => tapValid(L, 'hugo.bernard') },
  ],
  hints: ['Journaux de connexion : filtre sur Sarah, ouvre une ligne en <b>Échec</b> (code 53003) puis l\'onglet <b>Accès conditionnel</b>. Quelle stratégie affiche « Échec » ?', 'CA003 bloque tout ce qui n\'est pas en France, sauf les membres du groupe <b>GRP-CA-Exception-Voyage</b> (prévu pour ça). Ajoute Sarah au groupe plutôt que de désactiver la stratégie.', 'Hugo : code <b>50072</b>, il n\'a plus aucune méthode MFA. Active d\'abord le <b>Passe d\'accès temporaire</b> dans la stratégie de méthodes d\'authentification (pour tous, ou un groupe qui contient Hugo), puis crée-lui un TAP.', 'Vérifie avec <b>Simuler une connexion</b> : Sarah, Outlook, Espagne, Android.'],
  solutionSteps: ['Journaux de connexion &gt; connexion en échec de Sarah &gt; onglet Accès conditionnel : <b>CA003 - Tous - Bloquer hors pays autorisés</b> en Échec.', 'Groupes &gt; GRP-CA-Exception-Voyage &gt; Membres &gt; ajouter Sarah Lambert.', 'Simuler une connexion de Sarah depuis l\'Espagne : réussite (MFA Authenticator).', 'Méthodes d\'authentification &gt; Passe d\'accès temporaire : Activer (tous les utilisateurs). Hugo Bernard &gt; Méthodes d\'authentification &gt; Ajouter &gt; Passe d\'accès temporaire.'],
  solve: (L) => {
    const s = u(L, 'sarah.lambert'); const fail = L.signins.find(x => x.userId === s.id && x.code === 53003);
    act(L, 'event', { name: 'signin-ca', id: fail ? fail.id : '', user: s.upn, code: 53003 });
    const g = grp(L, 'GRP-CA-Exception-Voyage'); if (!g.members.includes(s.id)) act(L, 'group.addMember', { id: g.id, member: s.id });
    act(L, 'signin.simulate', { user: s.id, app: 'Outlook', country: 'ES', city: 'Barcelone', platform: 'android', client: 'mobileDesktop' });
    if (!L.authm.methods.tap.enabled) act(L, 'authm.update', { method: 'tap', patch: { enabled: true, inc: [{ t: 'all' }] } });
    act(L, 'user.addMethod', { id: u(L, 'hugo.bernard').id, type: 'tap', life: 60, oneTime: true });
  } },
// ======================================================================= 6
{ id: 'entra-6', n: 6, title: 'Cloud Sync : la forêt Nordik', level: 'Avancé', mins: 22, tag: 'Identité hybride',
  console: { start: 'connect' }, routers: {},
  setup: (L) => {
    L.tenant.domains.push({ name: 'nordik-outdoor.fr', status: 'Vérifié', primary: false, fed: false });
    L.sync.cloud.agents.push({ id: gid('ag1'), host: 'NDK-SYNC01.nordik.local', ip: '10.40.0.21', status: 'active', version: '1.1.1370.0', domain: NORDIK }, { id: gid('ag2'), host: 'NDK-SYNC02.nordik.local', ip: '10.40.0.22', status: 'active', version: '1.1.1370.0', domain: NORDIK });
    const emp = [['Eric Lund', 'Responsable atelier', 'Production'], ['Anna Berg', 'Directrice générale', 'Direction'], ['Lars Nilsen', 'Technicien', 'Production'], ['Sofia Holm', 'Comptable', 'Finance'], ['Jonas Dahl', 'Commercial', 'Ventes'], ['Maja Lind', 'Commerciale', 'Ventes'], ['Oskar Ek', 'Magasinier', 'Logistique'], ['Elsa Strand', 'Chargée RH', 'Ressources humaines'], ['Nils Vik', 'Technicien', 'Production'], ['Ida Moen', 'Designer', 'Marketing'], ['Hugo Sand', 'Acheteur', 'Achats'], ['Freja Aas', 'Assistante', 'Direction'], ['Emil Roos', 'Préparateur', 'Logistique'], ['Clara Fjell', 'Chargée de clientèle', 'Service client'], ['Theo Lie', 'Opérateur', 'Production'], ['Alma Nyberg', 'Responsable qualité', 'Production']];
    const mk = ([n, t, d]) => ({ name: n, upn: n.toLowerCase().replace(' ', '.') + '@nordik-outdoor.fr', title: t, dept: d, enabled: true });
    L.sync.ad[NORDIK] = { ous: [
      { dn: 'OU=Nordik,DC=nordik,DC=local', name: 'Nordik', users: [] },
      { dn: EMP, name: 'Employes', users: emp.map(mk) },
      { dn: 'OU=Comptes-Service,OU=Nordik,DC=nordik,DC=local', name: 'Comptes-Service', users: [['svc-sql', 'Compte de service SQL', ''], ['svc-veeam', 'Compte de service sauvegarde', ''], ['svc-scan', 'Compte copieur scan-to-mail', '']].map(([n, t]) => ({ name: n, upn: n + '@nordik-outdoor.fr', title: t, dept: '', enabled: true })) },
      { dn: 'OU=Anciens,OU=Nordik,DC=nordik,DC=local', name: 'Anciens', users: [['Karl Bakke', 'Ancien commercial', 'Ventes'], ['Liv Solberg', 'Ancienne stagiaire', 'Marketing']].map(mk) },
    ] };
    const e = Object.assign({}, { id: gid('user:eric.lund@nordik-outdoor.fr'), upn: 'eric.lund@nordik-outdoor.fr', displayName: 'Eric Lund', givenName: 'Eric', surname: 'Lund', mailNickname: 'eric.lund', mail: 'eric.lund@nordik-outdoor.fr', department: 'Production', jobTitle: 'Responsable atelier', office: '', city: 'Lille', country: 'France', usageLocation: 'FR', companyName: 'Nordik Outdoor', employeeId: '', enabled: true, userType: 'Member', source: 'cloud', created: L.t0 - 40 * D, lastSignIn: L.t0 - 2 * D, licenses: ['M365_E3'], methods: [{ id: gid('el-pwd'), type: 'password', created: L.t0 - 40 * D }], manager: null, pwdChanged: L.t0 - 40 * D, deleted: false, ext: null });
    L.users.push(e); L.assign.push({ id: gid('asg-eric'), roleId: X.RID('Lecteur de rapports'), principalId: e.id, type: 'active', scope: '/', start: L.t0 - 30 * D, end: null, via: 'direct' });
  },
  brief: `<p>Aurora rachète <b>Nordik Outdoor</b> (Lille), qui a sa propre forêt AD <code>nordik.local</code>, sans lien avec <code>aurora.local</code>. C'est le cas d'école de <b>Microsoft Entra Cloud Sync</b> : forêts déconnectées, agents légers, configuration dans le cloud. Deux agents sont déjà installés sur NDK-SYNC01 et NDK-SYNC02.</p>
  <ul><li>Crée la configuration pour <code>nordik.local</code> avec la <b>synchronisation de hachage de mot de passe</b>.</li><li>Limite l'étendue à l'UO <b>Employes</b> : ni comptes de service, ni anciens salariés dans le cloud.</li><li>Active-la, puis règle l'erreur de synchronisation qui apparaîtra.</li></ul><p>Rappel : il y a un mois, tu as créé à la main un compte cloud <b>eric.lund@nordik-outdoor.fr</b> pour qu'Eric puisse lire les rapports de connexion…</p>`,
  objectives: [
    { t: 'Une configuration Cloud Sync existe pour nordik.local, avec le hachage de mot de passe', c: L => L.sync.cloud.configs.some(c => c.domain === NORDIK && c.phs) },
    { t: 'L\'étendue se limite à l\'UO Employes', c: L => { const c = L.sync.cloud.configs.find(x => x.domain === NORDIK); return !!c && c.scope.mode === 'ous' && c.scope.ous.length === 1 && c.scope.ous[0] === EMP; } },
    { t: 'La configuration est activée et saine (aucune erreur)', c: L => { const c = L.sync.cloud.configs.find(x => x.domain === NORDIK); return !!c && c.enabled && c.status === 'healthy' && !c.errors.length; } },
    { t: 'Les 16 employés de Nordik sont synchronisés (Eric compris)', c: L => L.users.filter(x => !x.deleted && x.syncDomain === NORDIK).length === 16 && (u(L, 'eric.lund@nordik-outdoor.fr') || {}).syncDomain === NORDIK },
    { t: 'Aucun compte de service ni ancien salarié n\'est dans Microsoft Entra ID', c: L => !L.users.some(x => !x.deleted && /^(svc-|karl\.bakke|liv\.solberg)/.test(x.upn) && /nordik/.test(x.upn)) },
  ],
  hints: ['Entra Connect &gt; <b>Synchronisation cloud</b> &gt; onglet Configurations &gt; <b>Nouvelle configuration</b>, domaine nordik.local, case hachage de mot de passe cochée.', 'Dans la configuration : <b>Étendue</b> &gt; Unités d\'organisation sélectionnées &gt; coche uniquement <b>Employes</b>, Enregistrer. Puis Vue d\'ensemble &gt; <b>Activer la configuration</b>.', 'L\'erreur porte sur eric.lund : un compte cloud existe déjà avec cet UPN et il détient un <b>rôle d\'administrateur</b> (Lecteur de rapports). Pour des raisons de sécurité, la correspondance souple (soft match) est refusée sur un compte privilégié.', 'Retire le rôle du compte cloud d\'Eric (Utilisateurs &gt; Eric Lund &gt; Rôles attribués), puis <b>Redémarrer la synchronisation</b> : le compte cloud est rattaché à son compte AD.'],
  solutionSteps: ['Synchronisation cloud &gt; Nouvelle configuration : nordik.local, hachage de mot de passe activé.', 'Étendue : Unités d\'organisation sélectionnées &gt; Employes.', 'Activer la configuration : 15 créations, 1 erreur (eric.lund, correspondance souple bloquée).', 'Eric Lund (compte cloud) &gt; Rôles attribués &gt; supprimer Lecteur de rapports.', 'Redémarrer la synchronisation : configuration saine, 16 employés synchronisés.'],
  solve: (L) => {
    let c = L.sync.cloud.configs.find(x => x.domain === NORDIK); if (!c) c = act(L, 'sync.create', { domain: NORDIK, phs: true });
    act(L, 'sync.update', { id: c.id, patch: { phs: true, scope: { mode: 'ous', ous: [EMP] } } });
    const e = u(L, 'eric.lund@nordik-outdoor.fr'); for (const a of L.assign.filter(a => a.principalId === e.id)) act(L, 'role.unassign', { id: a.id });
    if (!c.enabled) act(L, 'sync.enable', { id: c.id, on: true }); else act(L, 'sync.restart', { id: c.id });
  } },
// ======================================================================= 7
{ id: 'entra-7', n: 7, title: 'Audit au Microsoft Graph', level: 'Intermédiaire', mins: 20, tag: 'PowerShell Graph',
  routers: { PS: {} }, noConsole: false, console: { start: 'authm/regdetails' },
  setup: (L) => { L.groups.push({ id: gid('group:GRP-Campagne-MFA'), name: 'GRP-Campagne-MFA', desc: 'Utilisateurs à relancer pour inscrire une méthode MFA', type: 'security', membership: 'assigned', rule: '', members: [], owners: [L.me], source: 'cloud', roleAssignable: false, created: L.t0 - 2 * D, mail: '', kind: 'user', processing: 'Mise à jour terminée' }); },
  brief: `<p>Karim veut deux chiffres pour le comité de sécurité, et des actions derrière. Tu vas le faire en <b>PowerShell</b> avec le module <b>Microsoft Graph</b> : c'est reproductible et ça se planifie.</p>
  <ol><li>Connecte-toi avec les autorisations nécessaires (et seulement elles).</li><li>Mets dans <code>GRP-Campagne-MFA</code> tous les <b>membres</b> qui n'ont <b>aucune méthode MFA</b> inscrite, sauf les comptes de service <code>svc-*</code>.</li><li><b>Désactive</b> les comptes (membres ou invités) dont la dernière connexion date de plus de <b>90 jours</b> — les comptes d'urgence n'en font pas partie.</li><li>Exporte la liste des comptes inactifs dans <code>inactifs.csv</code> pour la DSI.</li></ol>`,
  objectives: [
    { t: 'Session Graph ouverte avec User.ReadWrite.All, GroupMember.ReadWrite.All (ou Group.ReadWrite.All) et AuditLog.Read.All', c: L => L.ps.connected && ['User.ReadWrite.All', 'AuditLog.Read.All'].every(s => L.ps.scopes.includes(s)) && L.ps.scopes.some(s => /^(GroupMember|Group)\.ReadWrite\.All$/.test(s)) },
    { t: 'Tous les membres sans MFA (hors svc-*) sont dans GRP-Campagne-MFA', c: L => { const g = grp(L, 'GRP-Campagne-MFA'); const want = L.users.filter(x => !x.deleted && x.userType === 'Member' && !/^svc-/.test(x.upn) && !x.methods.some(m => ['authenticator', 'sms', 'voice', 'fido2', 'whfb', 'swoath', 'hwoath'].includes(m.type))); return want.length > 0 && want.every(x => g.members.includes(x.id)) && !g.members.some(id => /^svc-/.test((Q.obj(L, id) || {}).upn || '')); } },
    { t: 'Les comptes inactifs depuis plus de 90 jours sont désactivés', c: L => { const lim = L.t0 - 90 * D; const inact = L.users.filter(x => !x.deleted && x.lastSignIn && x.lastSignIn < lim); return inact.length >= 3 && inact.every(x => !x.enabled); } },
    { t: 'La liste des comptes inactifs est exportée dans inactifs.csv', c: L => L.events.some(e => e.name === 'ps-export' && /inactifs\.csv$/i.test(e.path) && e.rows >= 3) },
  ],
  hints: ['<code>Connect-MgGraph -Scopes "User.ReadWrite.All","GroupMember.ReadWrite.All","AuditLog.Read.All"</code>. Vérifie avec <code>Get-MgContext</code>.', 'Le rapport d\'inscription : <code>Get-MgReportAuthenticationMethodUserRegistrationDetail -Filter "isMfaRegistered eq false" -All</code>. Filtre ensuite avec <code>Where-Object { $_.UserType -eq "member" -and $_.UserPrincipalName -notlike "svc-*" }</code>.', 'Ajout au groupe : <code>$g = Get-MgGroup -Filter "displayName eq \'GRP-Campagne-MFA\'"</code> puis <code>| ForEach-Object { New-MgGroupMember -GroupId $g.Id -DirectoryObjectId $_.Id }</code>.', 'Piège : <code>Get-MgUser</code> ne renvoie pas SignInActivity par défaut. Demande-la : <code>-All -Property DisplayName,UserPrincipalName,AccountEnabled,SignInActivity</code>, puis compare à <code>(Get-Date).AddDays(-90)</code>.'],
  solution: { PS: [
    'Connect-MgGraph -Scopes "User.ReadWrite.All","GroupMember.ReadWrite.All","AuditLog.Read.All" -NoWelcome',
    '$g = Get-MgGroup -Filter "displayName eq \'GRP-Campagne-MFA\'"',
    '$sansMfa = Get-MgReportAuthenticationMethodUserRegistrationDetail -Filter "isMfaRegistered eq false" -All | Where-Object { $_.UserType -eq "member" -and $_.UserPrincipalName -notlike "svc-*" }',
    '$sansMfa | ForEach-Object { New-MgGroupMember -GroupId $g.Id -DirectoryObjectId $_.Id }',
    '$limite = (Get-Date).AddDays(-90)',
    '$inactifs = Get-MgUser -All -Property Id,DisplayName,UserPrincipalName,AccountEnabled,SignInActivity | Where-Object { $_.SignInActivity.LastSignInDateTime -and $_.SignInActivity.LastSignInDateTime -lt $limite }',
    '$inactifs | Select-Object DisplayName, UserPrincipalName, @{n="DerniereConnexion";e={$_.SignInActivity.LastSignInDateTime}}',
    '$inactifs | ForEach-Object { Update-MgUser -UserId $_.Id -AccountEnabled:$false }',
    '$inactifs | Select-Object DisplayName, UserPrincipalName, @{n="DerniereConnexion";e={$_.SignInActivity.LastSignInDateTime}} | Export-Csv -Path ./inactifs.csv -NoTypeInformation',
  ].join('\n') } },
// ======================================================================= 8
{ id: 'entra-8', n: 8, title: 'Boss : la nuit de la bascule', level: 'Avancé', mins: 30, tag: 'Finale',
  console: { start: 'home' }, routers: { PS: {} },
  setup: (L) => {
    const c1 = L.ca.find(p => /CA001/.test(p.name)); c1.state = 'reportOnly';
    const c2 = L.ca.find(p => /CA002/.test(p.name)); c2.users.exc.groups = [];
    const gp = L.apps.find(a => a.gallery === 'gp'); gp.assignReq = false; gp.assigned = [];
    addRole(L, 'Lecteur général', 'ines.morel');
    const r = L.appRegs.find(x => /Veeam/.test(x.name)); r.perms.push({ api: 'Microsoft Graph', perm: 'Directory.ReadWrite.All', type: 'Application', consent: true });
  },
  brief: `<p>Vendredi soir, 22 h. Demain, Aurora coupe les accès de l'ancien prestataire et ouvre GlobalProtect en SSO pour toute l'agence de Lyon. Marion a fait une revue rapide et t'a laissé une note : <i>« Six choses clochent. Je n'ai pas eu le temps de tout noter. »</i></p>
  <p>Inspecte le tenant (console et PowerShell, comme tu préfères) et corrige tout, proprement :</p>
  <ul><li>l'authentification héritée n'est toujours pas réellement bloquée ;</li><li>une stratégie pourrait enfermer tout le monde dehors, comptes d'urgence compris ;</li><li>GlobalProtect laisse entrer n'importe quel compte du tenant ;</li><li>un invité a un rôle qu'il n'a pas à avoir ;</li><li>la stagiaire marketing est partie en août ;</li><li>une application de sauvegarde a beaucoup trop de droits.</li></ul>`,
  objectives: [
    { t: 'L\'authentification héritée est réellement bloquée (CA001 activée)', c: L => { const p = L.ca.find(x => /CA001/.test(x.name)); return !!p && p.state === 'enabled' && p.grant.mode === 'block'; } },
    { t: 'Les comptes d\'urgence sont exclus de toutes les stratégies activées que tu gères', c: L => L.ca.filter(p => p.state === 'enabled' && !p.ms).every(p => bgExcluded(L, p)) },
    { t: 'GlobalProtect : affectation obligatoire et GRP-VPN-Utilisateurs affecté', c: L => { const a = L.apps.find(x => x.gallery === 'gp'); return !!a && a.assignReq && a.assigned.some(x => x.id === grp(L, 'GRP-VPN-Utilisateurs').id); } },
    { t: 'Aucun invité ne détient de rôle d\'administration', c: L => !L.users.some(x => !x.deleted && x.userType === 'Guest' && Q.rolesOf(L, x.id, 'any').length) },
    { t: 'Le compte d\'Emma Laurent (stage terminé) est désactivé', c: L => !u(L, 'emma.laurent').enabled },
    { t: 'L\'app « Sauvegarde M365 (Veeam) » n\'a plus Directory.ReadWrite.All', c: L => !L.appRegs.find(x => /Veeam/.test(x.name)).perms.some(p => p.perm === 'Directory.ReadWrite.All') },
  ],
  hints: ['Accès conditionnel &gt; Stratégies : regarde la colonne <b>État</b> et ouvre chaque stratégie activée, onglet Exclure.', 'Applications d\'entreprise &gt; Palo Alto Networks - GlobalProtect &gt; <b>Propriétés</b> (Affectation obligatoire) puis <b>Utilisateurs et groupes</b>.', 'Les rôles des invités : Utilisateurs, filtre Type d\'utilisateur = Invité, puis Rôles attribués de chacun. En PowerShell : <code>Get-MgRoleManagementDirectoryRoleAssignment -ExpandProperty Principal</code>.', 'Inscriptions d\'applications &gt; Sauvegarde M365 (Veeam) &gt; <b>Autorisations d\'API</b>.'],
  solutionSteps: ['CA001 : état <b>Activé</b>.', 'CA002 : Exclure &gt; GRP-BreakGlass.', 'GlobalProtect : Propriétés &gt; Affectation obligatoire Oui ; Utilisateurs et groupes &gt; GRP-VPN-Utilisateurs.', 'Inès Morel (invitée) : supprimer le rôle Lecteur général.', 'Emma Laurent : décocher Compte activé.', 'Sauvegarde M365 (Veeam) &gt; Autorisations d\'API : supprimer Directory.ReadWrite.All.'],
  solve: (L) => {
    const c1 = L.ca.find(p => /CA001/.test(p.name)); const n1 = X.util.clone(c1); n1.state = 'enabled'; act(L, 'ca.update', { id: c1.id, policy: n1 });
    const bg = grp(L, 'GRP-BreakGlass'); for (const p of L.ca.filter(p => p.state === 'enabled' && !p.ms && !bgExcluded(L, p))) { const np = X.util.clone(p); np.users.exc.groups.push(bg.id); act(L, 'ca.update', { id: p.id, policy: np }); }
    const gp = L.apps.find(a => a.gallery === 'gp'); act(L, 'app.update', { id: gp.id, patch: { assignReq: true } }); if (!gp.assigned.some(x => x.id === grp(L, 'GRP-VPN-Utilisateurs').id)) act(L, 'app.assign', { id: gp.id, principal: grp(L, 'GRP-VPN-Utilisateurs').id });
    for (const g of L.users.filter(x => x.userType === 'Guest')) for (const a of L.assign.filter(a => a.principalId === g.id)) act(L, 'role.unassign', { id: a.id });
    act(L, 'user.update', { id: u(L, 'emma.laurent').id, patch: { enabled: false } });
    const r = L.appRegs.find(x => /Veeam/.test(x.name)); act(L, 'appreg.removePerm', { id: r.id, perm: 'Directory.ReadWrite.All' });
  } },
];
})(typeof window !== 'undefined' ? window : globalThis);

(function (G) {
'use strict';
/* Uptime · Windows Server au quotidien — le modèle, partie 2 : les stratégies de groupe (GPO).
   Objets, liens, héritage, filtrage, ordre de traitement, puis effet réel sur chaque machine. Modèle repris du cours « Windows Server et GPO ». */
const W = G.SWX, { low, same, copy } = W, gop = (W.gop = {});
const DN = 'DC=aurora,DC=local', two = (n) => String(n).padStart(2, '0');

// ================================================================ catalogue des paramètres montrés dans l'éditeur
const K = {
  POL: 'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System', USB: 'HKLM\\Software\\Policies\\Microsoft\\Windows\\RemovableStorageDevices', EXP: 'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer',
  WU: 'HKLM\\Software\\Policies\\Microsoft\\Windows\\WindowsUpdate', AU: 'HKLM\\Software\\Policies\\Microsoft\\Windows\\WindowsUpdate\\AU', TS: 'HKLM\\Software\\Policies\\Microsoft\\Windows NT\\Terminal Services', LAPS: 'HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\LAPS',
  UEXP: 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\Explorer', USYS: 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System',
};
W.PKEYS = K;
// id, côté (c ordinateur, u utilisateur), chemin, nom, clé, valeur, type, valeurs activé et désactivé, options
W.ADMX = [
  { id: 'inact', side: 'c', sec: true, path: ['Stratégies locales', 'Options de sécurité'], name: 'Ouverture de session interactive : limite d’inactivité de l’ordinateur', key: K.POL, val: 'InactivityTimeoutSecs', type: 'DWord', on: 900, off: null, num: { label: 'L’ordinateur sera verrouillé après', unit: 'secondes', min: 0, max: 599940 },
    help: 'Windows verrouille la session après ce délai sans clavier ni souris. 0 : jamais. La personne retape son mot de passe et retrouve ses fenêtres.' },
  { id: 'usb', side: 'c', path: ['Système', 'Accès au stockage amovible'], name: 'Toutes les classes de stockage amovible : refuser tous les accès', key: K.USB, val: 'Deny_All', type: 'DWord', on: 1, off: 0,
    help: 'Les clés USB, disques externes et lecteurs de cartes ne s’ouvrent plus. Le clavier et la souris USB fonctionnent toujours.' },
  { id: 'autorun', side: 'c', path: ['Composants Windows', 'Stratégies d’exécution automatique'], name: 'Désactiver l’exécution automatique', key: K.EXP, val: 'NoDriveTypeAutoRun', type: 'DWord', on: 255, off: null,
    help: 'Aucun programme ne se lance tout seul quand on insère un support. 255 : tous les lecteurs.' },
  { id: 'nla', side: 'c', path: ['Composants Windows', 'Services Bureau à distance', 'Hôte de la session Bureau à distance', 'Sécurité'], name: 'Requérir l’authentification utilisateur pour les connexions à distance à l’aide de l’authentification au niveau du réseau', key: K.TS, val: 'UserAuthentication', type: 'DWord', on: 1, off: 0,
    help: 'Le mot de passe est vérifié avant l’ouverture de l’écran distant.' },
  { id: 'wuserver', side: 'c', path: ['Composants Windows', 'Windows Update', 'Gérer les mises à jour proposées à partir de Windows Server Update Service'], name: 'Spécifier l’emplacement intranet du service de mise à jour Microsoft', key: K.WU, val: 'WUServer', type: 'String', on: 'http://SRV-WSUS01.aurora.local:8530', off: null, text: 'Configurer le service de mise à jour intranet :', extra: [[K.WU, 'WUStatusServer'], [K.AU, 'UseWUServer', 'DWord', 1]],
    help: 'Les machines demandent leurs mises à jour à ce serveur, et non à internet.' },
  { id: 'au', side: 'c', path: ['Composants Windows', 'Windows Update', 'Gérer l’expérience de l’utilisateur final'], name: 'Configurer les mises à jour automatiques', key: K.AU, val: 'AUOptions', type: 'DWord', on: 4, off: null, opts: [[2, '2 - Notification des téléchargements et des installations'], [3, '3 - Téléchargement automatique et notification des installations'], [4, '4 - Téléchargement automatique et planification des installations']],
    help: '4 installe à l’heure prévue. 3 prépare, et attend un administrateur.' },
  { id: 'lapsdir', side: 'c', path: ['Système', 'LAPS'], name: 'Configurer le répertoire de sauvegarde des mots de passe', key: K.LAPS, val: 'BackupDirectory', type: 'DWord', on: 2, off: 0, opts: [[1, 'Microsoft Entra ID'], [2, 'Active Directory']],
    help: 'Active Windows LAPS et choisit l’endroit où le poste range le mot de passe de son administrateur local.' },
  { id: 'lapspw', side: 'c', path: ['Système', 'LAPS'], name: 'Paramètres du mot de passe', key: K.LAPS, val: 'PasswordAgeDays', type: 'DWord', on: 30, off: null, num: { label: 'Âge du mot de passe', unit: 'jours', min: 1, max: 365 }, extra: [[K.LAPS, 'PasswordLength', 'DWord', 14], [K.LAPS, 'PasswordComplexity', 'DWord', 4]],
    help: 'Longueur 14, quatre sortes de caractères, renouvellement tous les 30 jours : ce sont les valeurs par défaut.' },
  { id: 'lapsdec', side: 'c', path: ['Système', 'LAPS'], name: 'Configurer les déchiffreurs de mot de passe autorisés', key: K.LAPS, val: 'ADPasswordEncryptionPrincipal', type: 'String', on: 'AURORA\\GG-Admin-Postes', off: null, text: 'Déchiffreur de mot de passe autorisé :',
    help: 'Le mot de passe est chiffré dans l’annuaire. Seul ce groupe peut le lire. Sans ce réglage : Admins du domaine.' },
  { id: 'nocpl', side: 'u', path: ['Panneau de configuration'], name: 'Interdire l’accès au Panneau de configuration et à l’application Paramètres du PC', key: K.UEXP, val: 'NoControlPanel', type: 'DWord', on: 1, off: 0,
    help: 'La personne n’ouvre plus ni le Panneau de configuration, ni Paramètres.' },
  { id: 'noreg', side: 'u', path: ['Système'], name: 'Empêcher l’accès aux outils de modification du Registre', key: K.USYS, val: 'DisableRegistryTools', type: 'DWord', on: 1, off: 0,
    help: 'Regedit refuse de s’ouvrir pour la personne.' },
];
W.admx = (id) => W.ADMX.find((a) => a.id === id);
W.admxFor = (key, val) => W.ADMX.find((a) => same(a.key, key) && same(a.val, val)) || null;
W.LEVELS = ['None', 'GpoRead', 'GpoApply', 'GpoEdit', 'GpoEditDeleteModifySecurity'];
const PERMS = () => [{ t: 'Utilisateurs authentifiés', l: 'GpoApply' }, { t: 'Admins du domaine', l: 'GpoEditDeleteModifySecurity' }, { t: 'Système', l: 'GpoEditDeleteModifySecurity' }, { t: 'ENTERPRISE DOMAIN CONTROLLERS', l: 'GpoRead' }];
W.guid = (seed) => {
  let x = 7; for (const c of String(seed)) x = (Math.imul(x, 31) + c.charCodeAt(0)) >>> 0;
  const hex = (n) => { let s = ''; for (let i = 0; i < n; i++) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; s += (x >>> 20 & 15).toString(16); } return s; };
  return hex(8) + '-' + hex(4) + '-4' + hex(3) + '-a' + hex(3) + '-' + hex(12);
};
const newGpo = (L, name, o = {}) => (L.gp.gpos[name] = Object.assign({ name, id: W.guid(name), status: 'AllSettingsEnabled', comment: '', created: W.now(L), modified: W.now(L), owner: 'Admins du domaine', perms: PERMS(), ver: { c: 0, u: 0 }, reg: [], sec: [], prefs: [], lgrp: [] }, o));
W.newGpo = newGpo;
const reg = (id, value) => { const a = W.admx(id); return [{ side: a.side, key: a.key, val: a.val, type: a.type, value: value == null ? a.on : value }].concat((a.extra || []).map(([k, v, t, x]) => ({ side: a.side, key: k, val: v, type: t || 'String', value: x != null ? x : value == null ? a.on : value }))); };
W.regOf = reg;
W.baseGp = (L) => {
  L.gp = { gpos: {}, links: [], block: {}, backups: [] }; L.applied = {};
  const old = (y, m, d) => W.at(y, m, d, 9, 40);
  newGpo(L, 'Default Domain Policy', { id: '31b2f340-016d-11d2-945f-00c04fb984f9', created: old(2021, 3, 2), modified: old(2026, 9, 14), ver: { c: 14, u: 0 }, sec: [['Stratégies de comptes › Stratégie de mot de passe', 'Longueur minimale du mot de passe', '12 caractère(s)'], ['Stratégies de comptes › Stratégie de mot de passe', 'Conserver l’historique des mots de passe', '24 mots de passe mémorisés'], ['Stratégies de comptes › Stratégie de verrouillage du compte', 'Seuil de verrouillage du compte', '5 tentatives d’ouvertures de session non valides'], ['Stratégies de comptes › Stratégie de verrouillage du compte', 'Durée de verrouillage des comptes', '30 minutes']] });
  newGpo(L, 'Default Domain Controllers Policy', { id: '6ac1786c-016f-11d2-945f-00c04fb984f9', created: old(2021, 3, 2), modified: old(2024, 2, 6), ver: { c: 9, u: 0 }, sec: [['Stratégies locales › Attribution des droits utilisateur', 'Permettre l’ouverture d’une session locale', 'Administrateurs, Opérateurs de sauvegarde'], ['Stratégies locales › Stratégie d’audit', 'Auditer les événements de connexion aux comptes', 'Succès, Échec']] });
  newGpo(L, 'GPO-Postes-Socle', { comment: 'Réglages communs à tous les postes', created: old(2026, 5, 11), modified: old(2027, 6, 2), status: 'UserSettingsDisabled', ver: { c: 3, u: 0 }, reg: reg('autorun') });
  newGpo(L, 'GPO-Machines-WSUS', { comment: 'Postes et serveurs : mises à jour par SRV-WSUS01', created: old(2026, 5, 18), modified: old(2027, 1, 20), status: 'UserSettingsDisabled', ver: { c: 4, u: 0 }, reg: reg('wuserver').concat(reg('au', 3)) });
  newGpo(L, 'GPO-Utilisateurs-Lecteurs', { comment: 'Lecteur S: vers le dossier commun', created: old(2026, 6, 1), modified: old(2026, 6, 1), status: 'ComputerSettingsDisabled', ver: { c: 0, u: 2 }, prefs: [{ letter: 'S', path: '\\\\SRV-FICHIERS01\\Commun', label: 'Commun', action: 'Mettre à jour' }] });
  const l = (gpo, som) => L.gp.links.push({ gpo, som, on: true, enf: false, order: L.gp.links.filter((k) => k.som === som).length + 1 });
  l('Default Domain Policy', DN); l('Default Domain Controllers Policy', 'OU=Domain Controllers,' + DN); l('GPO-Postes-Socle', W.POSTES); l('GPO-Machines-WSUS', W.DELEG); l('GPO-Utilisateurs-Lecteurs', W.PATHS.users);
};

// ================================================================ lecture
W.gpo = (L, n) => { const s = String(n).replace(/[{}]/g, ''), k = Object.keys(L.gp.gpos).find((x) => same(x, s) || same(L.gp.gpos[x].id, s)); return k ? L.gp.gpos[k] : null; };
W.gpDate = (ms) => W.stamp(ms, true);
W.linksOf = (L, som) => L.gp.links.filter((k) => same(k.som, som)).sort((a, b) => a.order - b.order);
W.linksTo = (L, name) => L.gp.links.filter((k) => same(k.gpo, name));
// Conteneurs traversés, du domaine vers l'unité la plus proche
W.chain = (L, ou) => { const out = []; let d = ou; while (d && !same(d, L.dom.dn)) { if (/^OU=/i.test(d)) out.unshift(d); d = W.parentDn(d); if (/^DC=/i.test(d)) break; } return [L.dom.dn].concat(out); };
// Ordre de traitement : le dernier de la liste l'emporte. Un lien « appliqué » (forcé) passe après tous les autres et ignore le blocage.
W.processing = (L, chain) => {
  let normal = []; const forced = [];
  chain.forEach((som, depth) => { if (depth && L.gp.block[som]) normal = []; for (const k of W.linksOf(L, som).slice().reverse()) (k.enf && k.on ? forced : normal).push({ k, som, depth }); });
  forced.sort((a, b) => b.depth - a.depth || b.k.order - a.k.order); return normal.concat(forced);
};
W.hasSide = (g, side) => g.reg.some((r) => r.side === side) || (side === 'c' ? g.sec.length + g.lgrp.length > 0 : g.prefs.length > 0);
W.sideOff = (g, side) => g.status === 'AllSettingsDisabled' || (side === 'c' ? g.status === 'ComputerSettingsDisabled' : g.status === 'UserSettingsDisabled');
W.canReadGpo = (g, set) => g.perms.some((p) => p.l !== 'None' && set.has(p.t));
W.canApplyGpo = (g, set) => g.perms.some((p) => p.l === 'GpoApply' && set.has(p.t));
function evaluate(L, list, side, who, comp) {
  const applied = [], denied = [], last = new Map(); for (const e of list) last.set(e.k.gpo, e);
  for (const e of list.filter((x) => last.get(x.k.gpo) === x)) {
    const g = L.gp.gpos[e.k.gpo]; if (!g) continue; let why = null;
    if (!e.k.on) why = 'link'; else if (W.sideOff(g, side)) why = 'gpo'; else if (!W.hasSide(g, side)) why = 'empty';
    else if (!W.canApplyGpo(g, who) || (side === 'u' && !W.canReadGpo(g, comp))) why = 'sec';
    if (why) denied.push({ n: g.name, why, som: e.som }); else applied.push({ n: g.name, som: e.som, enf: e.k.enf });
  }
  denied.push({ n: 'Stratégie de groupe locale', why: 'empty', som: 'Local' }); return { applied, denied };
}
W.WHY = { link: 'Désactivé (lien)', gpo: 'Désactivé (objet GPO)', empty: 'Non appliqué (vide)', sec: 'Refusé (Sécurité)' };
const merge = (L, l, side) => { const out = {}; for (const a of l) { const g = L.gp.gpos[a.n]; for (const r of g.reg) if (r.side === side) out[low(r.key + '|' + r.val)] = { gpo: g.name, value: r.value }; if (side === 'u') for (const p of g.prefs) out['drive|' + p.letter] = Object.assign({ gpo: g.name, drive: true }, p); } return out; };
// Ce que recevrait une machine et la personne connectée si l'on actualisait maintenant
W.rsop = (L, host, user) => {
  const h = W.host(host), c0 = L.ad.comps[h], comp = W.groupsOf(L, h + '$'), c = evaluate(L, W.processing(L, W.chain(L, c0.ou)), 'c', comp, comp); c.set = merge(L, c.applied, 'c');
  let u = null; if (user && W.user(L, user)) { const x = W.user(L, user); u = evaluate(L, W.processing(L, W.chain(L, x.ou)), 'u', W.groupsOf(L, x.sam), comp); u.set = merge(L, u.applied, 'u'); u.user = x.sam; }
  return { c, u };
};
// Actualise : la machine relit ses stratégies auprès d'un contrôleur de domaine, puis les met en œuvre
W.gpupdate = (L, host, what = 'both', how = 'local') => {
  const h = W.host(host), s = L.sess[h]; if (!h || !L.ad.comps[h] || !W.up(L, h)) return 'nohost'; const dc = W.findDc(L, h); if (!dc) return 'nodc';
  const prev = L.applied[h] || {}, r = W.rsop(L, h, s && s.u), rec = { at: W.now(L), dc, how, c: what === 'user' && prev.c ? prev.c : r.c, u: what === 'computer' && prev.u ? prev.u : r.u }; L.applied[h] = rec;
  if (what !== 'user') for (const a of r.c.applied) for (const g of L.gp.gpos[a.n].lgrp) if (g.group === 'Administrateurs') L.loc[h] = (g.wipe ? ['Administrateur'] : L.loc[h].slice()).concat(g.add).filter((x, i, l) => l.indexOf(x) === i);
  if (what !== 'user' && W.lapsRun) W.lapsRun(L, h);
  W.log(L, 'gpupdate', { h, how, g: r.c.applied.map((x) => x.n) }); return null;
};
// Valeur réellement en place sur une machine
W.pol = (L, h, id) => { const a = W.admx(id), ap = L.applied[W.host(h)], s = ap && ap[a.side]; const r = s && s.set[low(a.key + '|' + a.val)]; return r ? r.value : null; };
W.polFrom = (L, h, id) => { const a = W.admx(id), ap = L.applied[W.host(h)], s = ap && ap[a.side]; const r = s && s.set[low(a.key + '|' + a.val)]; return r ? r.gpo : null; };
W.drives = (L, h) => { const u = (L.applied[W.host(h)] || {}).u; return u ? Object.values(u.set).filter((x) => x.drive) : []; };
W.gets = (L, h, gpo, side = 'c') => !!(((L.applied[W.host(h)] || {})[side] || {}).applied || []).some((a) => same(a.n, gpo));
W.under_ = (L, som) => Object.values(L.ad.comps).filter((c) => W.under(c.ou, som)).map((c) => c.name);
W.admxState = (g, a) => { const r = g.reg.find((x) => same(x.key, a.key) && same(x.val, a.val)); if (!r) return { state: 'Non configuré' }; return { state: a.off != null && String(r.value) === String(a.off) ? 'Désactivé' : 'Activé', value: r.value }; };

// ================================================================ opérations : null si tout va bien, sinon un code d'erreur
Object.assign(W.ERR, {
  gpdenied: ['Accès refusé. (Exception de HRESULT : 0x80070005 (E_ACCESSDENIED))', 'PermissionDenied', 'UnauthorizedAccessException', 'Karim t’a confié les stratégies de la branche Aurora. Le domaine entier et les contrôleurs de domaine restent à lui.'],
  gpnone: ['Aucun objet de stratégie de groupe ne porte ce nom dans le domaine aurora.local.', 'ObjectNotFound', 'GpoWithNameNotFound', 'Get-GPO -All liste les noms exacts.'],
  gpdup: ['Un objet de stratégie de groupe portant ce nom existe déjà dans le domaine aurora.local.', 'InvalidArgument', 'GpoWithNameAlreadyExists', 'Ouvre-la : c’est peut-être celle qu’il te faut.'],
  nosom: ['Cette étendue de gestion n’existe pas dans le domaine aurora.local.', 'InvalidArgument', 'SomDoesNotExist', 'Le chemin -Target doit exister. Tab complète après -Target.'],
  linkdup: ['Cet objet de stratégie de groupe est déjà lié à cette étendue de gestion.', 'InvalidArgument', 'GpoLinkAlreadyExists', 'Le lien existe déjà. Est-il activé ? Get-GPInheritance le montre.'],
  nolink: ['Cet objet de stratégie de groupe n’est pas lié à cette étendue de gestion.', 'InvalidArgument', 'GpoLinkNotFound', 'Regarde où elle est liée avec Get-GPInheritance.'],
});
const mine = (L, g) => W.isDa(L, L.who) || !/^Default Domain/.test(g.name);
const touch = (L, g, side) => { if (side) g.ver[side]++; g.modified = W.now(L); };
gop.create = (L, name, comment = '') => { const n = String(name).trim(); if (!n) return 'gpnone'; if (W.gpo(L, n)) return 'gpdup'; newGpo(L, n, { comment, owner: L.who }); W.log(L, 'gponew', { n }); return null; };
gop.remove = (L, name) => { const g = W.gpo(L, name); if (!g) return 'gpnone'; if (!mine(L, g) || /^Default/.test(g.name)) return 'gpdenied'; delete L.gp.gpos[g.name]; const soms = W.linksTo(L, g.name).map((k) => k.som); L.gp.links = L.gp.links.filter((k) => k.gpo !== g.name); soms.forEach((s) => renum(L, s)); W.log(L, 'gpodel', { n: g.name }); return null; };
const renum = (L, som) => W.linksOf(L, som).forEach((k, i) => { k.order = i + 1; });
const somOf = (L, dn) => { const c = W.container(L, dn); return c && !c.cn ? c.dn : null; };
const canLink = (L, som) => W.canAdmin(L, som);
gop.link = (L, name, dn, o = {}) => { const g = W.gpo(L, name), som = somOf(L, dn); if (!g) return 'gpnone'; if (!som) return 'nosom'; if (!canLink(L, som)) return 'gpdenied'; if (L.gp.links.some((k) => k.gpo === g.name && same(k.som, som))) return 'linkdup'; const n = W.linksOf(L, som).length + 1, at = o.order || n; for (const k of W.linksOf(L, som)) if (k.order >= at) k.order++; L.gp.links.push({ gpo: g.name, som, on: o.on !== false, enf: !!o.enf, order: at }); renum(L, som); W.log(L, 'gplink', { n: g.name, som }); return null; };
gop.setLink = (L, name, dn, f) => { const g = W.gpo(L, name), som = somOf(L, dn); if (!g) return 'gpnone'; if (!som) return 'nosom'; const k = L.gp.links.find((x) => x.gpo === g.name && same(x.som, som)); if (!k) return 'nolink'; if (!canLink(L, som)) return 'gpdenied'; if (f.on != null) k.on = f.on; if (f.enf != null) k.enf = f.enf; if (f.order) { const l = W.linksOf(L, som).filter((x) => x !== k); l.splice(f.order - 1, 0, k); l.forEach((x, i) => { x.order = i + 1; }); } W.log(L, 'gplinkset', { n: g.name, som }); return null; };
gop.unlink = (L, name, dn) => { const g = W.gpo(L, name), som = somOf(L, dn); if (!g) return 'gpnone'; if (!som) return 'nosom'; const i = L.gp.links.findIndex((x) => x.gpo === g.name && same(x.som, som)); if (i < 0) return 'nolink'; if (!canLink(L, som)) return 'gpdenied'; L.gp.links.splice(i, 1); renum(L, som); W.log(L, 'gpunlink', { n: g.name, som }); return null; };
gop.block = (L, dn, on) => { const som = somOf(L, dn); if (!som || same(som, L.dom.dn)) return 'nosom'; if (!canLink(L, som)) return 'gpdenied'; if (on) L.gp.block[som] = true; else delete L.gp.block[som]; W.log(L, 'gpblock', { som, on }); return null; };
gop.status = (L, name, st) => { const g = W.gpo(L, name); if (!g) return 'gpnone'; if (!mine(L, g)) return 'gpdenied'; g.status = st; touch(L, g); return null; };
gop.perm = (L, name, who, lvl, replace) => { const g = W.gpo(L, name); if (!g) return 'gpnone'; if (!mine(L, g)) return 'gpdenied'; const t = W.resolve(L, who); if (!t) return 'nomap'; const i = g.perms.findIndex((p) => p.t === t); if (lvl === 'None') { if (i >= 0) g.perms.splice(i, 1); } else if (i < 0) g.perms.push({ t, l: lvl }); else { if (!replace && W.LEVELS.indexOf(g.perms[i].l) >= W.LEVELS.indexOf(lvl)) return 'permhigh'; g.perms[i].l = lvl; } touch(L, g); W.log(L, 'gpperm', { n: g.name, t, lvl }); return null; };
gop.reg = (L, name, r) => { const g = W.gpo(L, name); if (!g) return 'gpnone'; if (!mine(L, g)) return 'gpdenied'; const i = g.reg.findIndex((x) => same(x.key, r.key) && same(x.val, r.val)); if (i >= 0) g.reg[i] = r; else g.reg.push(r); touch(L, g, r.side); W.log(L, 'gpreg', { n: g.name, v: r.val }); return null; };
gop.unreg = (L, name, key, val) => { const g = W.gpo(L, name); if (!g) return 'gpnone'; if (!mine(L, g)) return 'gpdenied'; const n = g.reg.length; g.reg = g.reg.filter((r) => !(same(r.key, key) && (val == null || same(r.val, val)))); if (g.reg.length === n) return 'noreg'; touch(L, g, /^HKCU/i.test(key) ? 'u' : 'c'); return null; };
gop.set = (L, name, a, state, value) => { const g = W.gpo(L, name); if (!g) return 'gpnone'; if (!mine(L, g)) return 'gpdenied'; const ks = [[a.key, a.val]].concat((a.extra || []).map((x) => [x[0], x[1]])); g.reg = g.reg.filter((r) => !ks.some(([k, v]) => same(r.key, k) && same(r.val, v))); if (state === 'Activé') g.reg.push(...reg(a.id, value)); else if (state === 'Désactivé' && a.off != null) g.reg.push({ side: a.side, key: a.key, val: a.val, type: a.type, value: a.off }); touch(L, g, a.side); W.log(L, 'gpreg', { n: g.name, v: a.val }); return null; };
gop.drive = (L, name, d, old) => { const g = W.gpo(L, name); if (!g) return 'gpnone'; if (!mine(L, g)) return 'gpdenied'; g.prefs = g.prefs.filter((p) => p.letter !== (old || d.letter)); if (d.path) g.prefs.push(d); touch(L, g, 'u'); W.log(L, 'gpdrive', { n: g.name }); return null; };
gop.lgrp = (L, name, x) => { const g = W.gpo(L, name); if (!g) return 'gpnone'; if (!mine(L, g)) return 'gpdenied'; g.lgrp = x ? [x] : []; touch(L, g, 'c'); W.log(L, 'gplgrp', { n: g.name }); return null; };
gop.backup = (L, h, path, names, comment) => { const gs = names.map((n) => copy(L.gp.gpos[n])); L.gp.backups.push({ h, path, at: W.now(L), comment: comment || '', gpos: gs }); W.log(L, 'gpbackup', { n: names.length, path }); return gs; };
gop.restore = (L, name, path) => { const b = L.gp.backups.slice().reverse().find((x) => same(x.path, path) && x.gpos.some((g) => same(g.name, name))); if (!b) return 'nobackup'; const g = copy(b.gpos.find((x) => same(x.name, name))); if (!mine(L, g)) return 'gpdenied'; const cur = W.gpo(L, name); g.ver = cur ? { c: cur.ver.c + 1, u: cur.ver.u + 1 } : g.ver; g.modified = W.now(L); L.gp.gpos[g.name] = g; W.log(L, 'gprestore', { n: g.name }); return null; };
Object.assign(W.ERR, { permhigh: ['Ce principal possède déjà ce niveau d’autorisation, ou un niveau supérieur, sur l’objet de stratégie de groupe.', 'InvalidOperation', 'HigherPermissionExists', 'Pour abaisser le niveau, ajoute -Replace.'], noreg: ['La clé ou la valeur est introuvable dans cet objet de stratégie de groupe.', 'InvalidArgument', 'UnableToRetrievePolicyRegistryItem', 'Get-GPRegistryValue montre ce que contient la GPO.'], nobackup: ['Aucune sauvegarde de cet objet n’a été trouvée dans ce dossier.', 'ObjectNotFound', 'BackupNotFound', 'Vérifie le chemin donné à Backup-GPO.'] });

// ================================================================ le texte de gpresult /r, en français
W.gpresult = (L, h, scope) => {
  const ap = L.applied[h], i = W.info(h), s = L.sess[h], u = ap.u && ap.u.user, at = (ms) => W.day(ms) + ' à ' + W.stamp(ms, true).slice(11), who = 'AURORA\\' + (u || h + '$');
  const title = 'Données RSOP pour ' + who + ' sur ' + h + ' : mode de journalisation';
  const o = ['', 'Outil de résultat de stratégie de groupe du système d’exploitation Microsoft (R) Windows (R) v2.0', '\u00a9 Microsoft Corporation. Tous droits réservés.', '', 'Créé le ' + at(W.now(L)), '', '', title, '-'.repeat(title.length), '', 'Configuration du système d’exploitation : ' + (i.kind === 'pc' || i.kind === 'adm' ? 'Station de travail membre' : W.isDc(L, h) ? 'Contrôleur de domaine' : 'Serveur membre'), 'Version du système d’exploitation :       ' + i.ver, 'Nom du site :                             ' + i.site, 'Profil local :                            ' + (u ? 'C:\\Users\\' + u : 'N/A'), 'Connexion via une liaison lente ? :       Non', ''];
  const block = (t, dn, r, gs, noun) => {
    o.push('', t, '-'.repeat(t.length + 1), '    ' + dn, '    Heure de la dernière application de la stratégie de groupe : ' + at(ap.at), '    Stratégie de groupe appliquée à partir de : ' + low(ap.dc) + '.aurora.local', '    Nom du domaine :                            AURORA', '', '    Objets Stratégie de groupe appliqués', '    -------------------------------------');
    const a = r.applied.slice().reverse(); if (!a.length) o.push('        N/A'); for (const x of a) o.push('        ' + x.n);
    o.push('', '    Les objets stratégie de groupe n’ont pas été appliqués car ils ont été refusés', '    -------------------------------------------------------------------------------'); for (const x of r.denied) o.push('        ' + x.n, '            Filtrage : ' + W.WHY[x.why], '');
    o.push('    ' + noun + ' fait partie des groupes de sécurité suivants', '    ' + '-'.repeat(56)); for (const g of gs) o.push('        ' + g);
  };
  const nice = (set) => [...set].filter((g) => !/\$$/.test(g) && g !== u && g !== 'INTERACTIF').map((g) => W.qual(L, g).replace(/^AURORA\\/, '')).sort((a, b) => a.localeCompare(b, 'fr'));
  if (scope !== 'user') block('PARAMÈTRES DE L’ORDINATEUR', W.dnOf(L, h + '$'), ap.c, nice(W.groupsOf(L, h + '$')), 'L’ordinateur');
  if (scope !== 'computer') { if (ap.u) block('PARAMÈTRES DE L’UTILISATEUR', W.dnOf(L, u), ap.u, nice(new Set(s ? s.set : [])), 'L’utilisateur'); else o.push('', 'PARAMÈTRES DE L’UTILISATEUR', '----------------------------', '    L’utilisateur ne dispose pas de données RSOP.'); }
  o.push(''); return o;
};
W.two = two;
})(typeof window !== 'undefined' ? window : globalThis);

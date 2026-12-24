/* Uptime · Premiers scripts d'administration (BTS SIO SISR) — simulateur, partie 3 : le poste d'administration Windows (sans DOM).
   ADM-ALT01, sous Windows 11, avec PowerShell 7.6 et les outils d'annuaire : fichiers, annuaire aurora.local, tâches planifiées, aide des commandes.
   Modèle réduit du cours « powershell ». L'horloge est commune avec srv-outils : L.now (UTC) côté Linux, L.wnow (heure de Paris) ici. */
(function (G) {
'use strict';
G.BSX = G.BSX || {};
const PW = G.BSX.PW = {};
const MIN = 60000, H = 60 * MIN, D = 24 * H, TZ = 3600e3;
const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const gid = seed => { let o = ''; for (let i = 0; i < 4; i++) o += hash(seed + ':' + i).toString(16).padStart(8, '0'); return `${o.slice(0, 8)}-${o.slice(8, 12)}-4${o.slice(13, 16)}-a${o.slice(17, 20)}-${o.slice(20, 32)}`; };
const sidOf = rid => `S-1-5-21-1908240311-2718281828-3141592653-${rid}`;
const clone = o => JSON.parse(JSON.stringify(o));
const pad = (n, w = 2) => String(n).padStart(w, '0');
PW.util = { MIN, H, D, hash, gid, sidOf, clone, pad };
PW.DOMAIN_DNS = 'aurora.local'; PW.DOMAIN_NETBIOS = 'AURORA'; PW.UPN_SUFFIX = 'aurora-sport.fr'; PW.HOST = 'ADM-ALT01'; PW.USER = 'adm-alt01'; PW.HOME = 'C:\\Users\\adm-alt01';
const BASE_OU = 'OU=Aurora,DC=aurora,DC=local';
PW.OU_SAIS = 'OU=Saisonniers,' + BASE_OU;

// ===================================================================== chemins et fichiers Windows
const isWinHost = () => true;
function normPath(L, host, p, cwd) {
  let s = String(p == null ? '' : p).trim();
  const home = (L && L.hosts && L.hosts[host] && L.hosts[host].home) || 'C:\\Users\\adm-alt01';
  const base = cwd || home;
  if (!s || s === '.') return base;
  if (s === '~' || s.startsWith('~/') || s.startsWith('~\\')) s = home + s.slice(1);
  s = s.replace(/\//g, '\\');
  let drive = 'C:';
  let rest = s;
  if (/^[A-Za-z]:/.test(s)) {
    drive = s.slice(0, 2).toUpperCase();
    rest = s.slice(2);
    if (!rest.startsWith('\\')) {
      const bRest = /^[A-Za-z]:/i.test(base) && base.slice(0, 2).toUpperCase() === drive ? base.slice(2) : '\\';
      rest = bRest.replace(/\\$/, '') + '\\' + rest;
    }
  } else if (s.startsWith('\\')) {
    drive = (/^[A-Za-z]:/.exec(base) || ['C:'])[0].toUpperCase();
  } else {
    drive = (/^[A-Za-z]:/.exec(base) || ['C:'])[0].toUpperCase();
    const bRest = base.slice(2) || '\\';
    rest = bRest.replace(/\\$/, '') + '\\' + rest;
  }
  const parts = [];
  for (const seg of rest.split('\\')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  return drive + '\\' + parts.join('\\');
}

function fsKey(L, host, fullPath) {
  return fullPath.toLowerCase();
}

function parentPath(L, host, fullPath) {
  if (/^[A-Za-z]:\\$/i.test(fullPath)) return null;
  const i = fullPath.lastIndexOf('\\');
  if (i <= 2) return fullPath.slice(0, 2) + '\\';
  return fullPath.slice(0, i);
}

function baseName(fullPath) {
  const s = String(fullPath).replace(/[\\/]+$/, '');
  const m = /([^\\/]+)$/.exec(s);
  return m ? m[1] : s;
}

function fsNode(L, host, p, cwd) {
  const h = L.hosts[host];
  if (!h) return null;
  const fp = normPath(L, host, p, cwd);
  return h.fs[fsKey(L, host, fp)] || null;
}

function fsMkdir(L, host, p, cwd) {
  const h = L.hosts[host];
  if (!h) return null;
  const fp = normPath(L, host, p, cwd);
  const par = parentPath(L, host, fp);
  if (par && !fsNode(L, host, par)) fsMkdir(L, host, par);
  const k = fsKey(L, host, fp);
  if (!h.fs[k]) h.fs[k] = { t: 'd', path: fp, mtime: (L.wnow || 0) };
  return h.fs[k];
}

function fsWrite(L, host, p, content, cwd, meta) {
  const h = L.hosts[host];
  if (!h) return null;
  const fp = normPath(L, host, p, cwd);
  const par = parentPath(L, host, fp);
  if (par) fsMkdir(L, host, par);
  const k = fsKey(L, host, fp);
  const text = String(content == null ? '' : content);
  h.fs[k] = Object.assign({ t: 'f', path: fp, c: text, size: text.length, mtime: (L.wnow || 0) }, meta || {});
  return h.fs[k];
}

function fsRead(L, host, p, cwd) {
  const n = fsNode(L, host, p, cwd);
  return n && n.t === 'f' ? n.c : null;
}

function fsDelete(L, host, p, cwd, recurse) {
  const h = L.hosts[host];
  if (!h) return false;
  const fp = normPath(L, host, p, cwd);
  const k = fsKey(L, host, fp);
  const n = h.fs[k];
  if (!n) return false;
  if (n.t === 'd') {
    const sep = '\\';
    const pref = k.endsWith(sep) ? k : k + sep;
    const kids = Object.keys(h.fs).filter(x => x.startsWith(pref));
    if (kids.length && !recurse) return false;
    kids.forEach(x => delete h.fs[x]);
  }
  delete h.fs[k];
  return true;
}

function fsList(L, host, p, cwd, recurse) {
  const h = L.hosts[host];
  if (!h) return [];
  const fp = normPath(L, host, p, cwd);
  const k = fsKey(L, host, fp);
  const n = h.fs[k];
  if (!n) return [];
  if (n.t === 'f') return [n];
  const sep = '\\';
  const pref = k.endsWith(sep) ? k : k + sep;
  const out = [];
  for (const [key, node] of Object.entries(h.fs)) {
    if (!key.startsWith(pref) || key === k) continue;
    const rel = key.slice(pref.length);
    if (!recurse && rel.includes(sep)) continue;
    out.push(node);
  }
  return out.sort((a, b) => (a.t === b.t ? a.path.localeCompare(b.path) : a.t === 'd' ? -1 : 1));
}
PW.fs = { isWinHost, normPath, fsKey, parentPath, baseName, fsNode, fsMkdir, fsWrite, fsRead, fsDelete, fsList };
PW.sig = { verifySignature: () => ({ status: 'NotSigned' }) };

// ===================================================================== journal d'événements : ce que les scripts ont vraiment fait
function ev(L, kind, data) { L.ev = L.ev || []; L.ev.push(Object.assign({ k: kind, t: L.now }, data || {})); if (L.ev.length > 500) L.ev.splice(0, L.ev.length - 500); }
PW.ev = ev; PW.hasEv = (L, kind, pred) => (L.ev || []).some(e => e.k === kind && (!pred || pred(e)));

// ===================================================================== recherche dans l'annuaire
const low = s => String(s == null ? '' : s).trim().toLowerCase();
const find = (list, keys) => id => { const s = low(id); return s ? list.find(o => keys.some(k => low(o[k]) === s)) || null : null; };
PW.q = {
  adUser: (L, id) => find(L.ad.users, ['sam', 'dn', 'sid', 'guid'])(id), adGroup: (L, id) => find(L.ad.groups, ['sam', 'dn', 'sid', 'guid'])(id), adComputer: (L, id) => find(L.ad.computers, ['name', 'sam', 'dn'])(id), adOU: (L, dn) => find(L.ad.ous, ['dn'])(dn),
  adObjectByDn: (L, dn) => find([...L.ad.users, ...L.ad.groups, ...L.ad.computers, ...L.ad.ous], ['dn'])(dn),
};

// ===================================================================== état de départ
const ADM = { MachinePolicy: 'Undefined', UserPolicy: 'Undefined', Process: 'Undefined', CurrentUser: 'Undefined', LocalMachine: 'RemoteSigned' }; // PowerShell 7 s'installe avec RemoteSigned
const mkUser = (o, i) => Object.assign({ displayName: o.name, givenName: o.name.split(' ')[0], surname: o.name.split(' ').slice(1).join(' '), upn: o.sam + '@' + PW.UPN_SUFFIX, mail: o.sam + '@' + PW.UPN_SUFFIX, city: 'Paris', office: '', company: 'Aurora', manager: null, dn: `CN=${o.name},${o.ou}`, sid: sidOf(1600 + i), guid: gid('u' + o.sam), enabled: true, lockedOut: false, passwordNeverExpires: false, mustChange: false, accountExpirationDate: null, lastLogon: null, pwdLastSet: null, description: '', department: '', title: '' }, o);
PW.newUser = mkUser;
function init(L) {
  const now = L.now + TZ, old = now - 200 * D; const OU = n => `OU=${n},${BASE_OU}`;
  const staff = [['Karim Haddad', 'karim.haddad', 'Informatique', 'DSI'], ['Quentin Lemaire', 'quentin.lemaire', 'Informatique', 'Administrateur systèmes'], ['Léa Martin', 'lea.martin', 'Informatique', 'Technicienne support'], ['Hugo Bernard', 'hugo.bernard', 'Informatique', 'Technicien support'], ['Thomas Vidal', 'thomas.vidal', 'Commercial', 'Commercial'], ['Antoine Renaud', 'antoine.renaud', 'Billetterie', 'Responsable billetterie'], ['Sonia Pereira', 'sonia.pereira', 'Boutique', 'Responsable boutique'], ['Lina Morel', 'lmorel', 'Boutique', 'Saisonnière']];
  const users = staff.map(([name, sam, department, title], i) => mkUser({ name, sam, department, title, ou: sam === 'lmorel' ? PW.OU_SAIS : OU('Utilisateurs'), created: old + i * D, pwdLastSet: old + i * D, lastLogon: now - (1 + i % 5) * 3 * H, accountExpirationDate: sam === 'lmorel' ? Date.UTC(2027, 9, 1) : null, description: sam === 'lmorel' ? 'Saisonnière, déjà présente cet hiver' : '' }, i));
  const grp = (sam, desc, mem = []) => ({ sam, name: sam, dn: `CN=${sam},${OU('Groupes')}`, sid: sidOf(2200 + hash(sam) % 700), guid: gid('g' + sam), groupScope: 'Global', groupCategory: 'Security', description: desc, members: mem.map(m => users.find(u => u.sam === m).dn) });
  L.ad = { users, computers: [], nextRid: 3100, ous: [['Aurora', 'DC=aurora,DC=local'], ['Utilisateurs', BASE_OU], ['Groupes', BASE_OU], ['Saisonniers', BASE_OU], ['Postes', BASE_OU]].map(([name, p]) => ({ name, dn: `OU=${name},${p}`, guid: gid('ou' + name) })),
    groups: [grp('GG_Informatique', 'Service informatique', ['karim.haddad', 'quentin.lemaire', 'lea.martin', 'hugo.bernard']), grp('GG_Boutique', 'Accès aux outils de la boutique', ['sonia.pereira', 'lmorel']), grp('GG_Billetterie', 'Accès à la billetterie', ['antoine.renaud']), grp('GG_Stade', 'Accueil et sécurité du stade'), grp('GG_Saisonniers', 'Tous les saisonniers', ['lmorel'])],
    domain: { DistinguishedName: 'DC=aurora,DC=local', DNSRoot: 'aurora.local', DomainMode: 'Windows2016Domain', Forest: 'aurora.local', Name: 'aurora', NetBIOSName: 'AURORA', PDCEmulator: 'SRV-AD01.aurora.local', UsersContainer: 'CN=Users,DC=aurora,DC=local' } };
  const svc = (Name, DisplayName, Status = 'Running', StartType = 'Automatic') => ({ Name, DisplayName, Status, StartType });
  L.hosts = { [PW.HOST]: { name: PW.HOST, os: { platform: 'Win32NT', caption: 'Microsoft Windows 11 Professionnel', version: '10.0.26200' }, home: PW.HOME, fs: {}, tasks: [], executionPolicy: Object.assign({}, ADM),
    services: [svc('EventLog', 'Journal d\'événements Windows'), svc('LanmanWorkstation', 'Station de travail'), svc('Schedule', 'Planificateur de tâches'), svc('Spooler', 'Spouleur d\'impression'), svc('W32Time', 'Temps Windows'), svc('WinDefend', 'Service antivirus Microsoft Defender'), svc('wuauserv', 'Windows Update', 'Stopped', 'Manual')],
    processes: [['explorer', 5120, 41.2, 168], ['Code', 7712, 88.5, 412], ['pwsh', 9044, 6.1, 121], ['spoolsv', 2844, 0.9, 18], ['svchost', 1204, 12.4, 36], ['msedge', 6640, 73.8, 290]].map(([ProcessName, Id, CPU, mb]) => ({ ProcessName, Id, CPU, WS: mb * 1048576, Path: '', StartTime: now - 3 * H })) } };
  Object.assign(L, { ev: [], ui: {}, psVars: {}, psHistory: [] });
  for (const d of ['C:\\Scripts', 'C:\\Journaux', 'C:\\RH', PW.HOME + '\\Documents', PW.HOME + '\\Downloads', 'C:\\Windows\\System32', 'C:\\Program Files\\PowerShell\\7']) fsMkdir(L, PW.HOST, d);
  const SH = G.BSX.SH; if (SH && SH.csv) fsWrite(L, PW.HOST, 'C:\\RH\\saisonniers.csv', SH.csv(SH.SAIS));
  fsWrite(L, PW.HOST, 'C:\\Scripts\\Bonjour.ps1', '# Premier essai de Quentin\n$nom = $env:USERNAME\nWrite-Host "Bonjour $nom, il est $(Get-Date -Format \'HH:mm\')."\n');
  for (const k in L.hosts[PW.HOST].fs) L.hosts[PW.HOST].fs[k].mtime = now - 2 * D;
}
// accès à l'heure de Paris, et au lot d'état côté Windows
const clock = L => Object.defineProperty(L, 'wnow', { get() { return L.now + TZ; }, configurable: true, enumerable: false });
const KEYS = ['hosts', 'ad', 'ev', 'ui', 'psVars', 'psHistory'];
PW.init = (L, spec) => { clock(L); init(L); if (spec && spec.win) spec.win(L, PW.helpers); L.ev = []; };
PW.attach = (L, o) => { clock(L); for (const k of KEYS) L[k] = o[k] != null ? o[k] : k === 'ev' || k === 'psHistory' ? [] : {}; };
G.BSX.packWin = L => { const o = {}; for (const k of KEYS) o[k] = L[k]; return o; };
G.BSX.putWin = (L, o) => { for (const k of KEYS) if (k !== 'ui') L[k] = o[k]; };
PW.helpers = {
  write: (L, p, c, meta) => { const n = fsWrite(L, PW.HOST, p, c, 'C:\\', meta); n.mtime = L.wnow - 20 * H; return n; },
  user: (L, o) => { const u = mkUser(Object.assign({ ou: PW.OU_SAIS, created: L.wnow - 100 * D, pwdLastSet: L.wnow - 100 * D, lastLogon: L.wnow - 9 * D }, o), L.ad.nextRid++ - 1600); L.ad.users.push(u); (o.groups || []).forEach(g => PW.q.adGroup(L, g).members.push(u.dn)); return u; },
  task: (L, t) => { L.hosts[PW.HOST].tasks.push(Object.assign({ TaskPath: '\\', State: 'Ready', WorkingDirectory: '', LastRunTime: null, LastTaskResult: 267011, Author: 'AURORA\\enzo', Description: '', hist: [] }, t)); },
};
PW.effectiveExecutionPolicy = L => { const ep = L.hosts[PW.HOST].executionPolicy; for (const s of ['MachinePolicy', 'UserPolicy', 'Process', 'CurrentUser', 'LocalMachine']) if (ep[s] && ep[s] !== 'Undefined') return ep[s]; return 'RemoteSigned'; };

// ===================================================================== aide : syntaxe, description et exemples (Get-Help)
const DOC = (name, mod, syn, desc, ex) => ({ name, mod, syn, desc, ex });
const U = 'Microsoft.PowerShell.Utility', M = 'Microsoft.PowerShell.Management', CR = 'Microsoft.PowerShell.Core', A = 'ActiveDirectory', T = 'ScheduledTasks';
PW.CMD_DOCS = [
  DOC('Get-Help', CR, 'Get-Help [[-Name] <String>] [-Examples] [-Full]', 'Affiche l\'aide d\'une commande : à quoi elle sert, ses paramètres, des exemples.', ['Get-Help Import-Csv -Examples']),
  DOC('Get-Command', CR, 'Get-Command [[-Name] <String>] [-Verb <String>] [-Noun <String>] [-Module <String>]', 'Cherche une commande par son nom, son verbe ou son sujet.', ['Get-Command -Noun ADUser', 'Get-Command *csv*']),
  DOC('Get-Member', U, 'Get-Member [[-Name] <String>] [-MemberType <String>]', 'Montre les propriétés et les méthodes des objets reçus.', ['Get-Date | Get-Member']),
  DOC('Where-Object', CR, 'Where-Object { <condition> }', 'Garde les objets qui remplissent une condition. $_ désigne l\'objet en cours.', ["Get-Service | Where-Object { $_.Status -eq 'Stopped' }"]),
  DOC('ForEach-Object', CR, 'ForEach-Object { <instructions> }', 'Exécute un bloc pour chaque objet reçu.', ['1..3 | ForEach-Object { "Poste $_" }']),
  DOC('Select-Object', U, 'Select-Object [[-Property] <Object[]>] [-First <Int32>] [-Last <Int32>]', 'Garde certaines propriétés, ou les premiers objets.', ['Import-Csv C:\\RH\\saisonniers.csv -Delimiter \';\' | Select-Object -First 2']),
  DOC('Sort-Object', U, 'Sort-Object [[-Property] <Object[]>] [-Descending]', 'Trie les objets selon une propriété.', ['Get-Service | Sort-Object Status']),
  DOC('Measure-Object', U, 'Measure-Object [[-Property] <String>] [-Sum] [-Average]', 'Compte les objets, ou calcule une somme.', ['Import-Csv C:\\RH\\saisonniers.csv -Delimiter \';\' | Measure-Object']),
  DOC('Import-Csv', U, 'Import-Csv [-Path] <String> [-Delimiter <Char>] [-Encoding <Encoding>]', 'Lit un fichier CSV : chaque ligne devient un objet, chaque colonne une propriété.', ["Import-Csv -Path C:\\RH\\saisonniers.csv -Delimiter ';'"]),
  DOC('Export-Csv', U, 'Export-Csv [-Path] <String> [-Delimiter <Char>] [-Append]', 'Écrit des objets dans un fichier CSV.', ["Get-Service | Export-Csv -Path C:\\Journaux\\services.csv -Delimiter ';'"]),
  DOC('Get-Content', M, 'Get-Content [-Path] <String> [-Tail <Int32>] [-TotalCount <Int32>] [-Raw]', 'Affiche le contenu d\'un fichier.', ['Get-Content C:\\Journaux\\comptes.log -Tail 5']),
  DOC('Set-Content', M, 'Set-Content [-Path] <String> [-Value] <Object[]>', 'Écrit un fichier, en remplaçant son contenu.', ["Set-Content -Path C:\\Scripts\\note.txt -Value 'Bonjour'"]),
  DOC('Add-Content', M, 'Add-Content [-Path] <String> [-Value] <Object[]>', 'Ajoute une ligne à la fin d\'un fichier.', ["Add-Content -Path C:\\Journaux\\comptes.log -Value 'Début'"]),
  DOC('Test-Path', M, 'Test-Path [-Path] <String> [-PathType <Leaf|Container>]', 'Répond True si le chemin existe, False sinon.', ['Test-Path C:\\RH\\saisonniers.csv']),
  DOC('New-Item', M, 'New-Item [-Path] <String> [-ItemType <File|Directory>]', 'Crée un fichier ou un dossier.', ['New-Item -Path C:\\Scripts\\essais -ItemType Directory']),
  DOC('Get-Date', U, 'Get-Date [[-Date] <DateTime>] [-Format <String>]', 'Donne la date et l\'heure, dans le format voulu.', ["Get-Date -Format 'yyyy-MM-dd HH:mm'"]),
  DOC('Read-Host', U, 'Read-Host [[-Prompt] <Object>] [-AsSecureString]', 'Pose une question et attend la réponse. -AsSecureString cache la frappe.', ["$mdp = Read-Host 'Mot de passe provisoire' -AsSecureString"]),
  DOC('Write-Host', U, 'Write-Host [[-Object] <Object>] [-ForegroundColor <ConsoleColor>]', 'Affiche un texte à l\'écran.', ["Write-Host 'Terminé' -ForegroundColor Green"]),
  DOC('Start-Transcript', 'Microsoft.PowerShell.Host', 'Start-Transcript [[-Path] <String>] [-Append]', 'Enregistre dans un fichier tout ce qui s\'affiche, jusqu\'à Stop-Transcript.', ['Start-Transcript -Path C:\\Journaux\\session.txt']),
  DOC('Unblock-File', U, 'Unblock-File [-Path] <String[]>', 'Retire la marque « vient d\'Internet » d\'un fichier. À faire après l\'avoir lu.', ['Unblock-File C:\\Scripts\\outil.ps1']),
  DOC('Get-ExecutionPolicy', 'Microsoft.PowerShell.Security', 'Get-ExecutionPolicy [[-Scope] <Scope>] [-List]', 'Affiche la règle qui dit quels scripts peuvent tourner.', ['Get-ExecutionPolicy -List']),
  DOC('Get-ADUser', A, 'Get-ADUser -Filter <String> [-SearchBase <String>] [-Properties <String[]>]\n    Get-ADUser [-Identity] <ADUser> [-Properties <String[]>]', 'Cherche des comptes dans l\'annuaire. -Filter ne se plaint pas quand il ne trouve rien, -Identity si.', ["Get-ADUser -Filter \"SamAccountName -eq 'lmorel'\"", 'Get-ADUser lmorel -Properties AccountExpirationDate']),
  DOC('New-ADUser', A, 'New-ADUser [-Name] <String> [-SamAccountName <String>] [-UserPrincipalName <String>] [-GivenName <String>] [-Surname <String>] [-Path <String>] [-AccountPassword <SecureString>] [-ChangePasswordAtLogon <Boolean>] [-AccountExpirationDate <DateTime>] [-Enabled <Boolean>] [-WhatIf]', 'Crée un compte dans l\'annuaire. Sans -Enabled $true, le compte est créé désactivé.', ["New-ADUser -Name 'Lina Morel' -SamAccountName lmorel -Path 'OU=Saisonniers,OU=Aurora,DC=aurora,DC=local' -WhatIf"]),
  DOC('Set-ADUser', A, 'Set-ADUser [-Identity] <ADUser> [-Description <String>] [-Department <String>] [-Title <String>] [-WhatIf]', 'Modifie un compte.', ["Set-ADUser lmorel -Description 'Boutique'"]),
  DOC('Disable-ADAccount', A, 'Disable-ADAccount [-Identity] <ADAccount> [-WhatIf]', 'Désactive un compte, sans rien supprimer.', ['Disable-ADAccount -Identity lmorel -WhatIf']),
  DOC('Search-ADAccount', A, 'Search-ADAccount [-AccountExpired] [-AccountDisabled] [-LockedOut] [-UsersOnly] [-SearchBase <String>]', 'Trouve les comptes expirés, désactivés ou verrouillés.', ["Search-ADAccount -AccountExpired -UsersOnly -SearchBase 'OU=Saisonniers,OU=Aurora,DC=aurora,DC=local'"]),
  DOC('Add-ADGroupMember', A, 'Add-ADGroupMember [-Identity] <ADGroup> [-Members] <ADPrincipal[]> [-WhatIf]', 'Ajoute des comptes à un groupe.', ['Add-ADGroupMember -Identity GG_Saisonniers -Members lmorel']),
  DOC('Get-ADGroupMember', A, 'Get-ADGroupMember [-Identity] <ADGroup>', 'Liste les membres d\'un groupe.', ['Get-ADGroupMember GG_Saisonniers | Select-Object Name']),
  DOC('New-ScheduledTaskAction', T, 'New-ScheduledTaskAction [-Execute] <String> [[-Argument] <String>]', 'Décrit ce qu\'une tâche planifiée doit lancer.', ["$action = New-ScheduledTaskAction -Execute 'pwsh.exe' -Argument '-NoProfile -File C:\\Scripts\\Bonjour.ps1'"]),
  DOC('New-ScheduledTaskTrigger', T, 'New-ScheduledTaskTrigger -Daily -At <DateTime>\n    New-ScheduledTaskTrigger -Weekly -DaysOfWeek <DayOfWeek[]> -At <DateTime>', 'Décrit quand une tâche planifiée se déclenche.', ["$quand = New-ScheduledTaskTrigger -Daily -At '06:30'"]),
  DOC('New-ScheduledTaskPrincipal', T, 'New-ScheduledTaskPrincipal [-UserId] <String> [[-LogonType] <LogonTypeEnum>] [[-RunLevel] <RunLevelEnum>]', 'Décrit avec quel compte une tâche planifiée tourne.', ["$qui = New-ScheduledTaskPrincipal -UserId 'AURORA\\gmsa-scripts$' -LogonType Password"]),
  DOC('Register-ScheduledTask', T, 'Register-ScheduledTask [-TaskName] <String> -Action <CimInstance[]> -Trigger <CimInstance[]> [-Principal <CimInstance>] [-Description <String>] [-Force]', 'Enregistre une tâche planifiée.', ["Register-ScheduledTask -TaskName 'Bonjour' -Action $action -Trigger $quand -Principal $qui"]),
  DOC('Get-ScheduledTaskInfo', T, 'Get-ScheduledTaskInfo [-TaskName] <String>', 'Donne le dernier passage d\'une tâche et son résultat. 0 : tout va bien.', ["Get-ScheduledTaskInfo -TaskName 'Bonjour'"]),
];
})(typeof window !== 'undefined' ? window : globalThis);

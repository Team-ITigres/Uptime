(function (G) {
'use strict';
/* Uptime · Windows Server au quotidien — Windows PowerShell, partie 2 : fichiers, annuaire, partages, réseau de la machine.
   Commandes reprises du cours « Comptes, groupes et droits », rendues capables de viser un autre serveur (-CimSession, -ComputerName). */
const W = G.SWX, C = W.core;
const { low, same } = W;
const { O, T, LST, FMT, HOST, isObj, cell, keysOf, render, arr, PSError, Ask, fail, notFound, prop, evalExpr, truthy, wild, dt, fmtDate, CMDS, def, alias, lookup, moduleOk, here, NATIVE, UNK } = C;

// ================================================================ aides communes
const M = (mod, o) => Object.assign({ mod }, o);
const AD = (o) => M('ActiveDirectory', o), SMB = (o) => M('SmbShare', o), FSM = 'Microsoft.PowerShell.Management';
const T2 = (s, w) => s.padEnd(w);
// Une commande inconnue : outil absent de ce poste, ou faute de frappe ?
const dist = (a, b) => { const d = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { let p = i - 1; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] === b[j - 1] ? 0 : 1)); p = t; } } return d[b.length]; };
function noCmd(S, name) {
  if (/^(OI|CI|IO)$/i.test(name)) return 'PowerShell prend les parenthèses pour une commande. Mets le droit entre guillemets : "GG-Boutique:(OI)(CI)M"';
  const c = lookup(name);
  if (c) { const h = here(S); return 'Cette commande vient du module ' + c.mod + ', absent de ' + h + '. ' + (c.mod === 'ADDSDeployment' ? 'Elle arrive avec le rôle : Install-WindowsFeature AD-Domain-Services -IncludeManagementTools' : /^SRV/.test(h) && c.mod !== 'ActiveDirectory' ? 'Installe ses outils ici avec Install-WindowsFeature … -IncludeManagementTools, ou lance la commande depuis PC-ADMIN.' : 'PC-ADMIN a tous les outils.'); }
  const all = Object.values(CMDS).map((x) => x.name).concat(Object.keys(NATIVE)); let best = null, bd = 4;
  for (const x of all) { const d = dist(low(name), low(x)); if (d < bd) { bd = d; best = x; } }
  return best ? 'Pensais-tu à ' + best + ' ? La touche Tab complète les noms.' : 'Une commande PowerShell s’écrit Verbe-Nom, par exemple Get-ADUser.';
}
// Poste du domaine sans session ouverte : la fenêtre demande un nom, puis un mot de passe
const closed = (S) => !S.task && !S.as && !W.sess(S.L, S.host);
function signIn(S, who) {
  const L = S.L; if (!who) return { out: '' };
  const enter = (p) => { const e = W.logon(L, S.host, who, p); if (e === 'must') return again(p, W.LOGERR.must); if (e) return [who + ' : ' + W.LOGERR[e]]; S.home = S.cwd = S.start = HOMES(W.user(L, who).sam); return ['[Uptime] Session ouverte sur ' + S.host + ' au nom de ' + W.user(L, who).sam + '.']; };
  const again = (old, m) => { throw new Ask([m], 'Nouveau mot de passe : ', (n) => { throw new Ask([], 'Confirmer le mot de passe : ', (c) => { const e = n === c ? W.changePw(L, who, old, n) : 'diff'; if (e) return again(old, e === 'diff' ? 'Les mots de passe ne correspondent pas.' : 'Ce mot de passe est refusé : ' + W.PWWHY[e.slice(3)] + '.'); return enter(n); }, true); }, true); };
  S.pending = { then: enter, line: who }; return { out: '', ask: 'Mot de passe : ', secret: true };
}
const token = (S) => S.as || (S.task ? { pc: S.host, u: S.task, set: [...W.groupsOf(S.L, S.task)] } : W.sess(S.L, S.host));
const me = (S) => (token(S) || {}).u || 'alternant';
const isAdm = (S) => W.isAdminOn(S.L, me(S), here(S));
W.whoami = me; W.isAdm = isAdm;
// Code d'erreur du modèle → erreur PowerShell
function die(cmd, code, what) {
  const [k, w] = String(code).split(':'), e = W.ERR[k] || [String(code), 'NotSpecified', 'Error', ''];
  fail(e[0], e[1] + ': (' + (what || '') + ':String) [' + cmd + '], ' + (/Windows System Error/.test(e[2]) ? 'CimException' : k === 'nopath' ? 'ADIdentityNotFoundException' : 'ADException'), e[2] + ',' + cmd, e[3] + (w ? ' Ici, ' + W.PWWHY[w] + '.' : ''));
}
const run = (cmd, code, what) => { if (code) die(cmd, code, what); };
const noId = (S, cmd, x) => notFound(cmd, cell(x), 'Impossible de trouver un objet avec l’identité : «' + cell(x) + '» sous : «' + (S.L.dom ? S.L.dom.dn : '') + '».', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,' + cmd, 'Aucun objet ne porte ce nom d’ouverture de session. Cherche-le avec -Filter, par exemple Get-ADUser -Filter \'Name -like "*dubois*"\'.');
const domain = (S, cmd) => { if (!S.L.dom) fail('Impossible de trouver un serveur par défaut avec les services Web Active Directory en cours d’exécution.', 'ResourceUnavailable: (:) [' + cmd + '], ADServerDownException', 'ActiveDirectoryServer:1355,' + cmd, 'Aucun domaine n’existe encore ici : il faut d’abord créer la forêt.'); };
const secure = (v, cmd, p) => { if (v && v.$sec != null) return v.$sec; fail('Impossible de lier le paramètre « ' + p + ' ». Impossible de convertir la valeur « ' + cell(v) + ' » de type « System.String » en type « System.Security.SecureString ».', 'InvalidArgument: (:) [' + cmd + '], ParameterBindingException', 'CannotConvertArgumentNoMessage,' + cmd, 'PowerShell refuse un mot de passe en clair. Prépare-le : $mdp = Read-Host "Mot de passe" -AsSecureString'); };
const secObj = (p) => O('SecureString', { Length: p.length }, null, { $sec: p, $str: 'System.Security.SecureString' });
// Les paramètres « date » de PowerShell se lisent à l'américaine : mois/jour/année, ou année-mois-jour
function psDate(v, cmd, p) {
  if (v && v.$ms != null) return v.$ms;
  const s = cell(v).trim(); let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(.*)$/.exec(s), ms = null;
  if (m) ms = +m[1] <= 12 ? W.parseDate(two(m[2]) + '/' + two(m[1]) + '/' + m[3] + m[4]) : null; else ms = W.parseDate(s);
  if (ms == null) fail('Impossible de lier le paramètre « ' + p + ' ». Impossible de convertir la valeur « ' + s + ' » en type « System.DateTime ».', 'InvalidArgument: (:) [' + cmd + '], ParameterBindingException', 'CannotConvertArgumentNoMessage,' + cmd, 'Ici, PowerShell lit les dates à l’américaine. Écris année-mois-jour : 2027-02-27.');
  return ms;
}
const two = (n) => String(n).padStart(2, '0');
const dstr = (ms) => (ms ? dt(ms) : null);
const bool = (v) => (typeof v === 'string' ? /^(true|1)$/i.test(v) : !!v);
// -Filter 'Nom -like "x*"' : les noms de propriété y sont écrits sans $_.
function filterFn(S, f, cmd) {
  const t = f && f.$sb != null ? f.$sb : cell(f); if (t.trim() === '*') return () => true;
  if (!/\s-(eq|ne|like|notlike|gt|ge|lt|le)\s/i.test(t)) fail('Erreur lors de l’analyse de la requête : « ' + t + ' ». Message d’erreur : « erreur de syntaxe » à la position : « 1 ».', 'ParserError: (:) [' + cmd + '], ADFilterParsingException', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADFilterParsingException,' + cmd, 'Un filtre s’écrit : Propriété -opérateur "valeur". Exemple : \'Name -like "Paul*"\'. L’étoile seule rend tout.');
  const e = t.replace(/(^|[\s(])(\$_\.)?([A-Za-z]+)(\s+-(?:eq|ne|like|notlike|gt|ge|lt|le)\s)/gi, '$1$$_.$3$4');
  return (o) => truthy(evalExpr(S, e, { it: o }));
}
const inBase = (S, a, cmd) => { if (!a.SearchBase) return () => true; const b = W.normDn(cell(a.SearchBase)); if (!W.container(S.L, b)) die(cmd, 'nopath', b); return (o) => W.under(o.DistinguishedName, b); };

// ================================================================ session, texte, fichiers
const MINE = ['alternant', 'adm-alternant', 'int-alternant'];
function fileRef(S, p) { // où vit ce fichier ?
  const abs = absPath(S, p), u = W.unc(abs); if (u) return { net: abs };
  const m = /^C:\\Users\\([^\\]+)(?:\\(.*))?$/i.exec(abs); if (m && !S.remote && MINE.includes(low(m[1]))) return { key: 'moi|' + low(m[2] || ''), abs, name: W.base(abs) };
  if (S.L.fs[here(S)] && /^D:\\/.test(abs)) return { fs: S.L.fs[here(S)], abs };
  return { key: here(S) + '|' + low(abs), abs, name: W.base(abs) };
}
const DENY = (cmd, p) => fail('L’accès au chemin d’accès « ' + p + ' » est refusé.', 'PermissionDenied: (' + p + ':String) [' + cmd + '], UnauthorizedAccessException', 'UnauthorizedAccess,Microsoft.PowerShell.Commands.' + cmd.replace('-', '') + 'Command', 'La session ouverte ici n’a pas ce droit. Regarde les deux portes : le partage, puis les droits du dossier.');
const NOPATH = (cmd, p) => notFound(cmd, p, 'Impossible de trouver le chemin d’accès « ' + p + ' », car il n’existe pas.', 'PathNotFound,Microsoft.PowerShell.Commands.' + cmd.replace('-', '') + 'Command');
function netErr(cmd, r, p) {
  if (!r.err) return r; if (r.err === 'denied') DENY(cmd, p); if (r.err === 'exists') fail('Le fichier « ' + p + ' » existe déjà.', 'WriteError: (' + p + ':String) [' + cmd + '], IOException', cmd + 'IOError');
  if (r.err === 'quota' || r.err === 'full') fail('Espace insuffisant sur le disque.', 'WriteError: (' + p + ':String) [' + cmd + '], IOException', cmd + 'WriterIOError', r.err === 'quota' ? 'Le disque n’est pas forcément plein : un quota strict annonce la même chose à la personne.' : '');
  if (r.err === 'screen') fail('L’accès au chemin d’accès « ' + p + ' » est refusé.', 'PermissionDenied: (' + p + ':String) [' + cmd + '], UnauthorizedAccessException', 'UnauthorizedAccess', 'Les droits sont bons. C’est un filtre de fichiers qui refuse cette extension.');
  if (r.err === 'nohost') notFound(cmd, p, 'Le chemin réseau n’a pas été trouvé.', 'ItemExistsIOError,Microsoft.PowerShell.Commands.' + cmd.replace('-', '') + 'Command', 'Le serveur ne répond pas : est-il allumé ? Son service Serveur tourne-t-il ?');
  NOPATH(cmd, p);
}
function readText(S, p, cmd) {
  const f = fileRef(S, p); if (f.net) return netErr(cmd, W.net(S.L, token(S) || {}, f.net, 'read'), f.net).text;
  if (f.fs) { const k = W.fileKey(f.fs, f.abs); if (!k) NOPATH(cmd, f.abs); return f.fs.files[k].t; }
  const x = S.L.files[f.key]; if (!x) NOPATH(cmd, f.abs); return x.t;
}
function writeFile(S, p, text, append, cmd = 'Out-File') {
  const f = fileRef(S, p);
  if (f.net) { netErr(cmd, W.net(S.L, token(S) || {}, f.net, append ? 'add' : 'write', text), f.net); return; }
  if (f.fs) { const k = W.fileKey(f.fs, f.abs) || f.abs; if (!W.dirKey(f.fs, W.parentOf(f.abs))) NOPATH(cmd, f.abs); const t = (append && f.fs.files[k] ? f.fs.files[k].t : '') + text; f.fs.files[k] = { t, by: 'Administrateurs', at: W.now(S.L), len: W.size(t) }; return; }
  if (!dirThere(S, W.parentOf(f.abs) || 'C:\\')) fail('Impossible de trouver une partie du chemin d’accès « ' + f.abs + ' ».', 'OpenError: (:) [' + cmd + '], DirectoryNotFoundException', 'FileOpenFailure,' + cmd);
  const old = S.L.files[f.key]; S.L.files[f.key] = { n: old ? old.n : f.name, t: (append && old ? old.t : '') + text, at: W.now(S.L) }; W.log(S.L, 'file', { n: f.name });
}
function absPath(S, p) {
  p = String(p).replace(/\//g, '\\'); if (/^~/.test(p)) p = S.home + p.slice(1);
  if (/^\\\\/.test(p)) return p.replace(/\\+$/, ''); if (/^[A-Za-z]:/.test(p)) return W.normPath(p);
  const net = /^\\\\/.test(S.cwd), parts = (S.cwd.replace(/^\\\\/, '') + '\\' + p).split('\\'), out = [];
  for (const x of parts) { if (x === '..') { if (out.length > 1) out.pop(); } else if (x && x !== '.') out.push(x); }
  return net ? '\\\\' + out.join('\\') : W.normPath(out.join('\\'));
}
function dirThere(S, abs) {
  if (/^\\\\/.test(abs)) { const r = W.net(S.L, token(S) || {}, abs, 'list'); return !!r.ok && !r.file; }
  const fs = S.L.fs[here(S)]; if (fs && W.dirKey(fs, abs)) return true;
  if (S.L.dirs.includes(here(S) + '|' + low(abs))) return true;
  return /^C:\\?$|^C:\\(Windows|Program Files|Users)$/i.test(abs) || new RegExp('^C:\\\\Users\\\\' + low(me(S)).replace(/[.\-]/g, '\\$&') + '(\\\\(Documents|Desktop|Downloads))?$', 'i').test(abs);
}
const item = (dir, name, len, at, isDir) => O('FileInfo', { Mode: isDir ? 'd-----' : '-a----', LastWriteTime: W.stamp(at), Length: isDir ? '' : len, Name: name }, { t: 'table', c: ['Mode', 'LastWriteTime', 'Length', 'Name'], head: () => dir, headLabel: 'Répertoire ' }, { $hidden: { FullName: W.join(dir, name), Extension: isDir ? '' : (/\.[^.]+$/.exec(name) || [''])[0], DirectoryName: dir } });
function childItems(S, abs, cmd, rec) {
  const L = S.L, old = L.t0 - 86400000 * 20, h = here(S); let out = [];
  if (/^\\\\/.test(abs)) {
    const r = netErr(cmd, W.net(L, token(S) || {}, abs, 'list'), abs); if (r.shares) notFound(cmd, abs, 'Impossible de trouver le chemin d’accès « ' + abs + ' », car il n’existe pas.', 'PathNotFound,Microsoft.PowerShell.Commands.GetChildItemCommand', 'PowerShell veut au moins un partage après le nom du serveur. Pour lister les partages : net view ' + abs);
    if (r.dfs) return r.dirs.map((d) => item(abs, W.base(d), 0, old, true)); const fs = L.fs[r.host]; if (r.file) { const f = fs.files[r.file]; return [item(W.parentOf(abs) || abs, W.base(r.file), f.len, f.at, false)]; }
    out = r.dirs.map((d) => item(abs, W.base(d), 0, fs.dirs[d].at || old, true)).concat(r.files.map((f) => item(abs, W.base(f), fs.files[f].len, fs.files[f].at, false)));
  } else {
    if (!dirThere(S, abs)) NOPATH(cmd, abs); const fs = L.fs[h], k = fs && W.dirKey(fs, abs), home = /^C:\\Users\\([^\\]+)\\?(.*)$/i.exec(abs), pre = (home && !S.remote && MINE.includes(low(home[1])) ? 'moi|' + low(home[2]) : h + '|' + low(abs)).replace(/\\$/, ''), key = pre + (/\|$/.test(pre) ? '' : '\\');
    const names = new Set(); const dir = (n, at) => { if (!names.has(low(n))) { names.add(low(n)); out.push(item(abs, n, 0, at || old, true)); } };
    if (k) for (const d of W.subdirs(fs, k)) dir(W.base(d), fs.dirs[d].at); if (home && !home[2]) ['Desktop', 'Documents', 'Downloads'].forEach((n) => dir(n)); if (/^C:\\?$/i.test(abs)) ['Program Files', 'Users', 'Windows'].forEach((n) => dir(n));
    for (const d of L.dirs) if (d.startsWith(key) && !d.slice(key.length).includes('\\')) dir((L.dirCase || {})[d] || d.slice(key.length), W.now(L));
    if (k) for (const f of W.filesIn(fs, k)) out.push(item(abs, W.base(f), fs.files[f].len, fs.files[f].at, false));
    if (!/^D:/i.test(abs)) for (const [n, f] of Object.entries(L.files)) if (n.startsWith(key) && !n.slice(key.length).includes('\\')) out.push(item(abs, f.n, W.size(f.t), f.at || W.now(L), false));
  }
  if (rec) for (const x of out.filter((y) => y.Mode[0] === 'd')) { try { out.push(...childItems(S, W.join(abs, x.Name), cmd, true)); } catch (e) { /* un sous-dossier fermé ne coupe pas la liste */ } }
  return out;
}
def('Get-Command', 'Name Module', { pos: ['Name'] }, (S, a) => {
  let l = Object.values(CMDS).filter((c) => moduleOk(S, c.mod));
  if (a.Module) l = l.filter((c) => arr(a.Module).some((m) => wild(c.mod, cell(m)))); if (a.Name) l = l.filter((c) => arr(a.Name).some((n) => wild(c.name, cell(n))));
  if (!l.length) notFound('Get-Command', cell(a.Name || a.Module), 'Le terme «' + cell(a.Name || a.Module) + '» n’est pas reconnu comme nom d’applet de commande, fonction, fichier de script ou programme exécutable.', 'CommandNotFoundException,Microsoft.PowerShell.Commands.GetCommandCommand');
  return l.sort((x, y) => x.name.localeCompare(y.name)).map((c) => O('CommandInfo', { CommandType: c.mod === 'SmbShare' ? 'Function' : 'Cmdlet', Name: c.name, Version: c.mod === 'ActiveDirectory' ? '1.0.1.0' : c.mod === 'SmbShare' ? '2.0.0.0' : '3.1.0.0', Source: c.mod === 'Microsoft.PowerShell.Core' ? FSM : c.mod }, T('CommandType', 'Name', 'Version', 'Source')));
}); alias('gcm', 'Get-Command');
def('Get-Help', 'Name Examples? Full? Detailed?', { pos: ['Name'] }, (S, a) => { if (!a.Name) return C.helpTopics(); const c = lookup(cell(a.Name)); return c ? C.syntax(c) : C.helpTopics(cell(a.Name)); }); alias('help', 'Get-Help'); alias('man', 'Get-Help');
def('Get-Module', 'Name ListAvailable?', { pos: ['Name'] }, (S, a) => [...new Set(Object.values(CMDS).map((c) => c.mod))].filter((m) => m !== 'Microsoft.PowerShell.Core' && moduleOk(S, m) && (!a.Name || wild(m, cell(a.Name)))).sort().map((m) => O('PSModuleInfo', { ModuleType: 'Manifest', Version: m === 'ActiveDirectory' ? '1.0.1.0' : '2.0.0.0', Name: m, ExportedCommands: Object.values(CMDS).filter((c) => c.mod === m).slice(0, 3).map((c) => c.name).concat(['...']) }, T('ModuleType', 'Version', 'Name', 'ExportedCommands'))));
def('Import-Module', 'Name*', { pos: ['Name'] }, (S, a) => { const n = cell(a.Name); if (!Object.values(CMDS).some((c) => same(c.mod, n) && moduleOk(S, c.mod))) fail('Le module « ' + n + ' » spécifié n’a pas été chargé, car aucun fichier de module valide n’a été trouvé dans un répertoire de modules.', 'ResourceUnavailable: (' + n + ':String) [Import-Module], FileNotFoundException', 'Modules_ModuleNotFound,Microsoft.PowerShell.Commands.ImportModuleCommand'); return []; });
def('Clear-Host', '', {}, (S) => { S.clear = true; return []; }); alias('cls', 'Clear-Host'); alias('clear', 'Clear-Host');
def('Get-Date', 'Date Format', { pos: ['Date'] }, (S, a) => { const n = a.Date != null ? psDate(a.Date, 'Get-Date', 'Date') : W.now(S.L); return [a.Format ? fmtDate(n, cell(a.Format)) : dt(n)]; });
def('Write-Output', 'InputObject', { pos: ['InputObject'] }, (S, a) => arr(a.InputObject)); alias('echo', 'Write-Output'); alias('write', 'Write-Output');
def('Write-Host', 'Object ForegroundColor BackgroundColor NoNewline?', { pos: ['Object'] }, (S, a) => [HOST([arr(a.Object).map(cell).join(' ')])]);
def('Write-Warning', 'Message*', { pos: ['Message'] }, (S, a) => [HOST(['AVERTISSEMENT : ' + cell(a.Message)])]);
def('Write-Error', 'Message*', { pos: ['Message'] }, (S, a) => fail(cell(a.Message), 'NotSpecified: (:) [Write-Error], WriteErrorException', 'Microsoft.PowerShell.Commands.WriteErrorException'));
def('Write-Verbose', 'Message*', { pos: ['Message'] }, () => []);
def('Start-Sleep', 'Seconds Milliseconds', { pos: ['Seconds'] }, (S, a) => { W.tick(S.L, (Number(a.Seconds) || 0) * 1000); return []; });
def('Get-Location', '', {}, (S) => [O('PathInfo', { Path: S.cwd }, T('Path'))]); alias('pwd', 'Get-Location');
def('Set-Location', 'Path', { pos: ['Path'] }, (S, a) => { const p = absPath(S, a.Path == null ? S.home : cell(a.Path)); if (!dirThere(S, p)) { if (/^\\\\/.test(p)) netErr('Set-Location', W.net(S.L, token(S) || {}, p, 'list'), p); NOPATH('Set-Location', p); } S.cwd = p; return []; }); alias('cd', 'Set-Location'); alias('sl', 'Set-Location');
def('Read-Host', 'Prompt AsSecureString?', { pos: ['Prompt'] }, (S, a) => { throw new Ask([], (a.Prompt ? cell(a.Prompt) + ': ' : ''), (v) => [a.AsSecureString ? secObj(v) : v], !!a.AsSecureString); });
def('ConvertTo-SecureString', 'String* AsPlainText? Force?', { pos: ['String'], mod: 'Microsoft.PowerShell.Security' }, (S, a) => { if (!a.AsPlainText) fail('Le format de la chaîne d’entrée est incorrect.', 'InvalidArgument: (:) [ConvertTo-SecureString], FormatException', 'ImportSecureString_InvalidArgument,Microsoft.PowerShell.Commands.ConvertToSecureStringCommand', 'Ajoute -AsPlainText -Force. Mieux : Read-Host -AsSecureString, qui ne laisse pas le mot de passe à l’écran.'); if (!a.Force) fail('Le système ne peut pas protéger l’entrée en texte clair. Pour supprimer cet avertissement et convertir le texte clair en SecureString, réexécutez la commande en spécifiant le paramètre Force.', 'InvalidArgument: (:) [ConvertTo-SecureString], ArgumentException', 'ImportSecureString_ForceRequired,Microsoft.PowerShell.Commands.ConvertToSecureStringCommand'); return [secObj(cell(a.String))]; });
def('Get-Credential', 'Credential Message', { pos: ['Credential'] }, (S, a) => { const go = (u) => new Ask([], 'Mot de passe de l’utilisateur ' + u + ' : ', (p) => [O('PSCredential', { UserName: u, Password: 'System.Security.SecureString' }, T('UserName', 'Password'), { $cred: { u, p }, $str: 'System.Management.Automation.PSCredential' })], true); if (a.Credential) throw go(cell(a.Credential)); fail('Indique le compte : Get-Credential LABO\\Administrateur', 'InvalidArgument: (:) [Get-Credential], ParameterBindingException', 'MissingArgument'); });
def('Get-Content', 'Path* Tail TotalCount', { pos: ['Path'], mod: FSM }, (S, a) => { let l = readText(S, cell(a.Path), 'Get-Content').replace(/\n$/, '').split('\n'); if (a.TotalCount) l = l.slice(0, +a.TotalCount); if (a.Tail) l = l.slice(-a.Tail); W.log(S.L, 'read', { n: low(W.base(cell(a.Path))) }); return l; }); alias('cat', 'Get-Content'); alias('type', 'Get-Content'); alias('gc', 'Get-Content');
const valText = (v, input) => arr(v != null ? v : input).map(cell).join('\n') + '\n';
def('Set-Content', 'Path* Value Encoding Force?', { pos: ['Path', 'Value'], pipe: true, mod: FSM }, (S, a, i) => { writeFile(S, cell(a.Path), valText(a.Value, i), false, 'Set-Content'); return []; }); alias('sc', 'Set-Content');
def('Add-Content', 'Path* Value Encoding Force?', { pos: ['Path', 'Value'], pipe: true, mod: FSM }, (S, a, i) => { writeFile(S, cell(a.Path), valText(a.Value, i), true, 'Add-Content'); return []; }); alias('ac', 'Add-Content');
def('Out-File', 'FilePath* Append? Encoding', { pos: ['FilePath'], pipe: true }, (S, a, i) => { writeFile(S, cell(a.FilePath), render(i) + '\n', a.Append); return []; });
def('Export-Csv', 'Path* NoTypeInformation? Delimiter Encoding Append? Force? UseCulture?', { pos: ['Path'], pipe: true }, (S, a, i) => {
  const rows = i.filter((x) => isObj(x) && !x.$fmt), c = rows.length ? keysOf(rows[0]) : [], d = a.Delimiter ? cell(a.Delimiter) : a.UseCulture ? ';' : ',', q = (v) => '"' + (typeof v === 'number' ? String(v).replace('.', d === ';' ? ',' : '.') : cell(v)).replace(/"/g, '""') + '"';
  let had = ''; if (a.Append) { try { had = readText(S, cell(a.Path), 'Export-Csv'); } catch (e) { had = ''; } } const lines = rows.map((r) => c.map((x) => q(prop(r, x))).join(d));
  writeFile(S, cell(a.Path), (had ? [] : (a.NoTypeInformation ? [] : ['#TYPE System.Management.Automation.PSCustomObject']).concat([c.map(q).join(d)])).concat(lines).join('\n') + '\n', !!had, 'Export-Csv'); return [];
}); alias('epcsv', 'Export-Csv');
def('Import-Csv', 'Path* Delimiter Encoding', { pos: ['Path'] }, (S, a) => { const d = a.Delimiter ? cell(a.Delimiter) : ',', cut = (l) => { const o = []; let c = '', q = false; for (const x of l) { if (x === '"') { q = !q; continue; } if (x === d && !q) { o.push(c); c = ''; } else c += x; } o.push(c); return o; }, l = readText(S, cell(a.Path), 'Import-Csv').split('\n').filter((x) => x.trim() && !x.startsWith('#TYPE')), h = cut(l[0] || ''); return l.slice(1).map((x) => { const v = cut(x), o = {}; h.forEach((k, j) => { o[k] = v[j]; }); return O('PSCustomObject', o); }); }); alias('ipcsv', 'Import-Csv');
def('Test-Path', 'Path*', { pos: ['Path'], mod: FSM }, (S, a) => { const p = absPath(S, cell(a.Path)); if (dirThere(S, p)) return [true]; try { readText(S, cell(a.Path), 'Test-Path'); return [true]; } catch (e) { return [false]; } });
def('Get-ChildItem', 'Path Filter Recurse? Directory? File? Force?', { pos: ['Path'], mod: FSM }, (S, a) => childItems(S, absPath(S, a.Path == null ? S.cwd : cell(a.Path)), 'Get-ChildItem', a.Recurse).filter((x) => (!a.Filter || wild(x.Name, cell(a.Filter))) && (!a.Directory || x.Mode[0] === 'd') && (!a.File || x.Mode[0] !== 'd'))); alias('dir', 'Get-ChildItem'); alias('ls', 'Get-ChildItem'); alias('gci', 'Get-ChildItem');
def('New-Item', 'Path* ItemType Name Value Force?', { pos: ['Path'], mod: FSM }, (S, a) => {
  let p = absPath(S, cell(a.Path)); if (a.Name) p = W.join(p, cell(a.Name)); const dir = /^(directory|container)$/i.test(cell(a.ItemType || 'File')), parent = /^\\\\/.test(p) ? p.slice(0, p.lastIndexOf('\\')) : W.parentOf(p);
  if (!dir) { writeFile(S, p, cell(a.Value || ''), false, 'New-Item'); return [item(parent, W.base(p), W.size(cell(a.Value || '')), W.now(S.L), false)]; }
  if (/^\\\\/.test(p)) { netErr('New-Item', W.net(S.L, token(S) || {}, p, 'mkdir'), p); return [item(parent, W.base(p), 0, W.now(S.L), true)]; }
  if (/^C:\\/i.test(p) && !/^C:\\DFSRoots/i.test(p)) { const k = here(S) + '|' + low(p); if (dirThere(S, p)) { if (a.Force) return []; fail('Un élément avec le nom spécifié ' + p + ' existe déjà.', 'ResourceExists: (' + p + ':String) [New-Item], IOException', 'DirectoryExist,Microsoft.PowerShell.Commands.NewItemCommand', W.ERR.direxists[3]); } S.L.dirs.push(k); (S.L.dirCase = S.L.dirCase || {})[k] = W.base(p); let up = W.parentOf(p); while (up && !dirThere(S, up)) { S.L.dirs.push(here(S) + '|' + low(up)); up = W.parentOf(up); } W.log(S.L, 'mkdir', { h: here(S), p }); return [item(parent, W.base(p), 0, W.now(S.L), true)]; }
  if (!S.L.fs[here(S)]) { fail('Impossible de trouver le lecteur. Aucun lecteur nommé « ' + p[0] + ' » n’existe.', 'ObjectNotFound: (' + p[0] + ':String) [New-Item], DriveNotFoundException', 'DriveNotFound,Microsoft.PowerShell.Commands.NewItemCommand', 'Tu es sur ' + here(S) + '. Le disque D: des partages est sur SRV-FICHIERS01 : ouvre une session avec Enter-PSSession SRV-FICHIERS01.'); }
  const e = W.op.mkdir(S.L, here(S), p); if (e === 'direxists') { if (a.Force) return []; fail('Un élément avec le nom spécifié ' + p + ' existe déjà.', 'ResourceExists: (' + p + ':String) [New-Item], IOException', 'DirectoryExist,Microsoft.PowerShell.Commands.NewItemCommand', W.ERR.direxists[3]); } if (e) NOPATH('New-Item', p);
  return [item(parent, W.base(p), 0, W.now(S.L), true)];
}); alias('ni', 'New-Item');
def('mkdir', 'Path*', { pos: ['Path'], mod: FSM }, (S, a) => CMDS['new-item'].fn(S, { Path: a.Path, ItemType: 'Directory' }, [])); alias('md', 'mkdir');
def('Remove-Item', 'Path* Recurse? Force?', { pos: ['Path'], mod: FSM }, (S, a) => {
  const f = fileRef(S, cell(a.Path)); if (f.net) { netErr('Remove-Item', W.net(S.L, token(S) || {}, f.net, 'del'), f.net); return []; }
  if (f.fs) { const k = W.fileKey(f.fs, f.abs); if (k) { delete f.fs.files[k]; return []; } const e = W.op.rmdir(S.L, here(S), f.abs, a.Recurse); if (e === 'notempty') fail('Le répertoire n’est pas vide.', 'WriteError: (' + f.abs + ':DirectoryInfo) [Remove-Item], IOException', 'RemoveFileSystemItemIOError', 'Ajoute -Recurse seulement après avoir lu ce que contient le dossier.'); if (e) NOPATH('Remove-Item', f.abs); return []; }
  if (!S.L.files[f.key]) NOPATH('Remove-Item', f.abs); delete S.L.files[f.key]; return [];
}); alias('del', 'Remove-Item'); alias('rm', 'Remove-Item'); alias('rd', 'Remove-Item');


// ================================================================ ActiveDirectory
const UP = { // propriété → [lecture, champ écrit par Set-ADUser]
  AccountExpirationDate: (u) => dstr(u.exp), BadLogonCount: (u) => u.bad || 0, CannotChangePassword: (u) => u.cant, Created: (u) => dstr(u.at), Department: (u) => u.dept || null, Description: (u) => u.desc || null, DisplayName: (u) => u.cn, EmailAddress: (u) => u.mail || null,
  LastLogonDate: (u) => dstr(u.last), LockedOut: (u) => !!u.lock, Office: (u) => u.office || null, OfficePhone: (u) => u.phone || null, PasswordExpired: (u) => u.must, PasswordLastSet: (u) => (u.must ? null : dstr(u.pwAt || u.at)), PasswordNeverExpires: (u) => u.never, Title: (u) => u.title || null,
};
const guid = (o) => { let x = o.rid * 2654435761 >>> 0; const h = (n) => { let s = ''; while (s.length < n) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; s += (x >>> 20 & 15).toString(16); } return s; }; return h(8) + '-' + h(4) + '-4' + h(3) + '-a' + h(3) + '-' + h(12); };
function uobj(S, u, props = []) {
  const L = S.L, o = { DistinguishedName: W.userDn(u), Enabled: u.on, GivenName: u.gn || null, Name: u.cn, ObjectClass: 'user', ObjectGUID: guid(u), SamAccountName: u.sam, SID: W.sid(u), Surname: u.sn || null, UserPrincipalName: u.upn || null };
  const more = { Manager: () => (u.mgr && W.user(L, u.mgr) ? W.userDn(W.user(L, u.mgr)) : null), MemberOf: () => W.directGroups(L, u.sam).map(W.groupDn) }, all = props.some((p) => p === '*');
  for (const k of Object.keys(UP).concat(Object.keys(more))) if (all || props.some((p) => same(p, k))) o[k] = more[k] ? more[k]() : UP[k](u);
  const known = Object.keys(o); for (const p of props) if (p !== '*' && !known.some((k) => same(k, p))) fail('Une ou plusieurs propriétés ne sont pas valides.\nNom du paramètre : ' + p, 'InvalidArgument: (:) [Get-ADUser], ArgumentException', 'ActiveDirectoryCmdlet:System.ArgumentException,Microsoft.ActiveDirectory.Management.Commands.GetADUser', 'Le nom de la propriété est en anglais. Get-ADUser <compte> -Properties * les montre toutes.');
  const sorted = {}; for (const k of Object.keys(o).sort((x, y) => x.localeCompare(y))) sorted[k] = o[k];
  return O('ADUser', sorted, LST(...Object.keys(sorted)), { $str: W.userDn(u), $id: u.sam, $tn: 'Microsoft.ActiveDirectory.Management.ADUser' });
}
const gobj = (S, g, props = []) => { const o = { DistinguishedName: W.groupDn(g), GroupCategory: g.cat, GroupScope: g.scope, Name: g.name, ObjectClass: 'group', ObjectGUID: guid(g), SamAccountName: g.name, SID: W.sid(g) }; const all = props.includes('*'), p = (k) => all || props.some((x) => same(x, k)); if (p('Description')) o.Description = g.desc || null; if (p('Members')) o.Members = g.m.map((m) => W.dnOf(S.L, m)); if (p('MemberOf')) o.MemberOf = W.directGroups(S.L, g.name).map(W.groupDn); return O('ADGroup', o, LST(...Object.keys(o)), { $str: W.groupDn(g), $id: g.name }); };
const cobj = (S, c, props = []) => { const h = W.info(c.name), o = { DistinguishedName: W.compDn(c), DNSHostName: low(c.name) + '.' + S.L.dom.dns, Enabled: c.on, Name: c.name, ObjectClass: 'computer', ObjectGUID: guid(c), SamAccountName: c.name + '$', SID: W.sid(c) }; const p = (k) => props.includes('*') || props.some((x) => same(x, k)); if (p('Description')) o.Description = c.desc || null; if (p('OperatingSystem')) o.OperatingSystem = h.os; if (p('IPv4Address')) o.IPv4Address = h.ip; return O('ADComputer', o, LST(...Object.keys(o)), { $str: W.compDn(c), $id: c.name + '$' }); };
const pobj = (S, id) => { const o = W.objects(S.L).find((x) => x.id === id); return O('ADPrincipal', { distinguishedName: o.dn, name: o.name, objectClass: o.k, objectGUID: guid(o), SamAccountName: o.id, SID: W.sid(o) }, LST('distinguishedName', 'name', 'objectClass', 'objectGUID', 'SamAccountName', 'SID'), { $id: o.id }); };
const props = (a) => arr(a.Properties).map(cell);
// Identités données en paramètre ou reçues du pipeline
function ids(S, a, input, cmd, get, key = 'Identity') {
  domain(S, cmd); const src = a[key] != null ? arr(a[key]) : input;
  return src.map((x) => { const k = x && x.$id ? x.$id : cell(x && isObj(x) ? prop(x, 'SamAccountName') || prop(x, 'DistinguishedName') : x), o = get(S.L, k); if (!o) noId(S, cmd, k); return o; });
}
const need1 = (S, a, cmd) => { domain(S, cmd); if (a.Identity == null && a.Filter == null) throw new Ask(['applet de commande ' + cmd + ' à la position 1 du pipeline de la commande', 'Fournissez des valeurs pour les paramètres suivants :'], 'Filter : ', (v) => CMDS[low(cmd)].fn(S, Object.assign({}, a, { Filter: v }), [])); };
const getter = (cmd, all, one, view) => (S, a, input) => {
  if (input.length && a.Identity == null) return ids(S, a, input, cmd, one).map((o) => view(S, o, props(a))); need1(S, a, cmd);
  if (a.Identity != null) return ids(S, a, [], cmd, one).map((o) => view(S, o, props(a)));
  const f = filterFn(S, a.Filter, cmd), b = inBase(S, a, cmd); W.log(S.L, 'search', { cmd });
  return all(S.L).filter((o) => { const v = view(S, o, ['*']); return f(v) && b(v); }).map((o) => view(S, o, props(a)));
};
def('Get-ADUser', 'Identity Filter Properties SearchBase Server', AD({ pos: ['Identity'], pipe: true }), getter('Get-ADUser', (L) => Object.values(L.ad.users), W.user, uobj));
def('Get-ADGroup', 'Identity Filter Properties SearchBase Server', AD({ pos: ['Identity'], pipe: true }), getter('Get-ADGroup', (L) => Object.values(L.ad.groups), W.group, gobj));
def('Get-ADComputer', 'Identity Filter Properties SearchBase Server', AD({ pos: ['Identity'], pipe: true }), getter('Get-ADComputer', (L) => Object.values(L.ad.comps), W.comp, cobj));
const ouObj = (S, o, p = []) => { const x = { City: null, DistinguishedName: o.dn, LinkedGroupPolicyObjects: [], ManagedBy: null, Name: o.name, ObjectClass: 'organizationalUnit' }; if (p.some((k) => k === '*' || same(k, 'Description'))) x.Description = o.desc; if (p.some((k) => k === '*' || same(k, 'ProtectedFromAccidentalDeletion'))) x.ProtectedFromAccidentalDeletion = o.prot; return O('ADOrganizationalUnit', x, LST(...Object.keys(x)), { $str: o.dn, $id: o.dn }); };
def('Get-ADOrganizationalUnit', 'Identity Filter Properties SearchBase', AD({ pos: ['Identity'], pipe: true }), getter('Get-ADOrganizationalUnit', (L) => L.ad.ous, W.ou, ouObj));
def('New-ADOrganizationalUnit', 'Name* Path Description ProtectedFromAccidentalDeletion PassThru?', AD({ pos: ['Name'] }), (S, a) => { const c = 'New-ADOrganizationalUnit'; domain(S, c); run(c, W.op.newOu(S.L, cell(a.Name), a.Path ? cell(a.Path) : null, cell(a.Description || ''), a.ProtectedFromAccidentalDeletion == null ? true : bool(a.ProtectedFromAccidentalDeletion)), cell(a.Path || a.Name)); return a.PassThru ? [ouObj(S, S.L.ad.ous[S.L.ad.ous.length - 1])] : []; });
def('Set-ADOrganizationalUnit', 'Identity* Description ProtectedFromAccidentalDeletion', AD({ pos: ['Identity'], pipe: true }), (S, a, i) => { for (const o of ids(S, a, i, 'Set-ADOrganizationalUnit', W.ou)) { const f = {}; if (a.Description != null) f.desc = cell(a.Description); if (a.ProtectedFromAccidentalDeletion != null) f.prot = bool(a.ProtectedFromAccidentalDeletion); run('Set-ADOrganizationalUnit', W.op.setOu(S.L, o.dn, f), o.dn); } return []; });
const onT = (verb, t) => 'Opération « ' + verb + ' » en cours sur la cible « ' + t + ' ».';
const firstDn = (S, a, input, get, dn) => { const x = a.Identity != null ? arr(a.Identity)[0] : input[0], o = get(S.L, x && x.$id ? x.$id : cell(x)); return o ? dn(o) : null; };
def('Remove-ADOrganizationalUnit', 'Identity* Recursive?', AD({ pos: ['Identity'], pipe: true, confirm: (S, a, i) => onT('Remove', firstDn(S, a, i, W.ou, (o) => o.dn) || cell(a.Identity)) }), (S, a, i) => { for (const o of ids(S, a, i, 'Remove-ADOrganizationalUnit', W.ou)) run('Remove-ADOrganizationalUnit', W.op.delOu(S.L, o.dn), o.dn); return []; });
const FIELDS = { GivenName: 'gn', Surname: 'sn', Description: 'desc', Title: 'title', Department: 'dept', Office: 'office', OfficePhone: 'phone', EmailAddress: 'mail', UserPrincipalName: 'upn' };
function ufields(S, a, cmd) {
  const f = {}; for (const k of Object.keys(FIELDS)) if (a[k] != null) f[FIELDS[k]] = cell(a[k]);
  if (a.ChangePasswordAtLogon != null) f.must = bool(a.ChangePasswordAtLogon); if (a.PasswordNeverExpires != null) f.never = bool(a.PasswordNeverExpires); if (a.CannotChangePassword != null) f.cant = bool(a.CannotChangePassword);
  if (a.Enabled != null) f.on = bool(a.Enabled); if (a.AccountExpirationDate != null) f.exp = psDate(a.AccountExpirationDate, cmd, 'AccountExpirationDate');
  if (a.Manager != null) { const m = W.user(S.L, a.Manager.$id || cell(a.Manager)); if (!m) noId(S, cmd, a.Manager); f.mgr = m.sam; }
  if (f.must && f.never) fail('Les paramètres ChangePasswordAtLogon et PasswordNeverExpires ne peuvent pas être vrais en même temps.', 'InvalidArgument: (:) [' + cmd + '], ADIllegalModifyOperationException', 'ActiveDirectoryServer:8648,' + cmd);
  return f;
}
const UOPT = 'GivenName Surname Description Title Department Office OfficePhone EmailAddress Manager UserPrincipalName Enabled ChangePasswordAtLogon PasswordNeverExpires CannotChangePassword AccountExpirationDate';
def('New-ADUser', 'Name* SamAccountName DisplayName Path AccountPassword ' + UOPT + ' PassThru? Server', AD({ pos: ['Name'] }), (S, a) => {
  const c = 'New-ADUser'; domain(S, c); const f = ufields(S, a, c), n = cell(a.Name);
  Object.assign(f, { cn: n, sam: cell(a.SamAccountName || n), ou: a.Path ? cell(a.Path) : null }); if (a.AccountPassword != null) f.pw = secure(a.AccountPassword, c, 'AccountPassword');
  run(c, W.op.newUser(S.L, f), a.Path && !W.container(S.L, cell(a.Path)) ? cell(a.Path) : 'CN=' + n); return a.PassThru ? [uobj(S, W.user(S.L, f.sam))] : [];
});
def('Set-ADUser', 'Identity* SamAccountName ' + UOPT + ' PassThru?', AD({ pos: ['Identity'], pipe: true }), (S, a, i) => { const f = ufields(S, a, 'Set-ADUser'); if (a.SamAccountName) f.sam = cell(a.SamAccountName); const us = ids(S, a, i, 'Set-ADUser', W.user); for (const u of us) run('Set-ADUser', W.op.setUser(S.L, u.sam, Object.assign({}, f)), W.userDn(u)); return a.PassThru ? us.map((u) => uobj(S, u)) : []; });
def('Remove-ADUser', 'Identity*', AD({ pos: ['Identity'], pipe: true, confirm: (S, a, i) => onT('Remove', firstDn(S, a, i, W.user, W.userDn) || cell(a.Identity)) }), (S, a, i) => { for (const u of ids(S, a, i, 'Remove-ADUser', W.user)) run('Remove-ADUser', W.op.del(S.L, u.sam), W.userDn(u)); return []; });
const anyAcc = (L, x) => W.user(L, x) || W.comp(L, x);
for (const [n, on] of [['Enable-ADAccount', true], ['Disable-ADAccount', false]]) def(n, 'Identity* PassThru?', AD({ pos: ['Identity'], pipe: true }), (S, a, i) => { for (const u of ids(S, a, i, n, anyAcc)) run(n, W.op.enable(S.L, u.sam || u.name, on), u.sam || u.name); return []; });
def('Unlock-ADAccount', 'Identity*', AD({ pos: ['Identity'], pipe: true }), (S, a, i) => { for (const u of ids(S, a, i, 'Unlock-ADAccount', W.user)) run('Unlock-ADAccount', W.op.unlock(S.L, u.sam), u.sam); return []; });
def('Set-ADAccountPassword', 'Identity* NewPassword Reset? OldPassword', AD({ pos: ['Identity'], pipe: true }), (S, a, i) => {
  const c = 'Set-ADAccountPassword', us = ids(S, a, i, c, W.user), go = (p) => { for (const u of us) run(c, W.op.setPw(S.L, u.sam, p), W.userDn(u)); return []; };
  if (!a.Reset) fail('Le mot de passe actuel est requis pour cette opération.', 'InvalidArgument: (:) [' + c + '], ADInvalidPasswordException', 'ActiveDirectoryServer:86,' + c, 'Tu ne connais pas l’ancien mot de passe, et c’est normal. Ajoute -Reset pour le remplacer.');
  if (a.NewPassword != null) return go(secure(a.NewPassword, c, 'NewPassword')); throw new Ask(['Entrez le mot de passe souhaité pour « ' + W.userDn(us[0]) + ' »'], 'Mot de passe : ', go, true);
});
def('Set-ADAccountExpiration', 'Identity* DateTime', AD({ pos: ['Identity', 'DateTime'], pipe: true }), (S, a, i) => { const d = psDate(a.DateTime, 'Set-ADAccountExpiration', 'DateTime'); for (const u of ids(S, a, i, 'Set-ADAccountExpiration', W.user)) run('Set-ADAccountExpiration', W.op.setUser(S.L, u.sam, { exp: d }), u.sam); return []; });
def('Clear-ADAccountExpiration', 'Identity*', AD({ pos: ['Identity'], pipe: true }), (S, a, i) => { for (const u of ids(S, a, i, 'Clear-ADAccountExpiration', W.user)) run('Clear-ADAccountExpiration', W.op.setUser(S.L, u.sam, { exp: null }), u.sam); return []; });
def('Search-ADAccount', 'TimeSpan SearchBase LockedOut? AccountDisabled? AccountInactive? AccountExpired? AccountExpiring? PasswordNeverExpires? UsersOnly?', AD(), (S, a) => {
  const c = 'Search-ADAccount'; domain(S, c); const n = W.now(S.L), sp = parseFloat(cell(a.TimeSpan || (a.AccountInactive ? '15' : '10'))) * 86400000;
  const t = a.LockedOut ? (u) => u.lock : a.AccountDisabled ? (u) => !u.on : a.AccountInactive ? (u) => !u.last || u.last < n - sp : a.AccountExpired ? (u) => u.exp && u.exp <= n : a.AccountExpiring ? (u) => u.exp && u.exp > n && u.exp < n + sp : a.PasswordNeverExpires ? (u) => u.never : null;
  if (!t) fail('Impossible de résoudre le jeu de paramètres à l’aide des paramètres nommés spécifiés.', 'InvalidArgument: (:) [' + c + '], ParameterBindingException', 'AmbiguousParameterSet,' + c, 'Dis ce que tu cherches : -LockedOut, -AccountDisabled, -AccountInactive -TimeSpan 90, -AccountExpired ou -PasswordNeverExpires.');
  W.log(S.L, 'audit', { what: Object.keys(a).join(' ') });
  return Object.values(S.L.ad.users).filter(t).filter((u) => !a.SearchBase || W.under(u.ou, cell(a.SearchBase))).map((u) => { const o = { AccountExpirationDate: dstr(u.exp), DistinguishedName: W.userDn(u), Enabled: u.on, LastLogonDate: dstr(u.last), LockedOut: !!u.lock, Name: u.cn, ObjectClass: 'user', PasswordExpired: u.must, PasswordNeverExpires: u.never, SamAccountName: u.sam, SID: W.sid(u), UserPrincipalName: u.upn }; return O('ADAccount', o, LST(...Object.keys(o)), { $id: u.sam }); });
});
const pick = (v, list, cmd, p) => { const k = list.find((x) => same(x, cell(v))); if (!k) fail('Impossible de valider l’argument sur le paramètre « ' + p + ' ». Impossible de faire correspondre l’identificateur « ' + cell(v) + ' » à un nom d’énumérateur valide. Spécifiez l’un des noms suivants : ' + list.join(', '), 'InvalidArgument: (:) [' + cmd + '], ParameterBindingException', 'CannotConvertArgumentNoMessage,' + cmd); return k; };
def('New-ADGroup', 'Name* GroupScope* GroupCategory Path Description SamAccountName DisplayName PassThru?', AD({ pos: ['Name', 'GroupScope'] }), (S, a) => { const c = 'New-ADGroup'; domain(S, c); run(c, W.op.newGroup(S.L, { name: cell(a.Name), scope: pick(a.GroupScope, ['DomainLocal', 'Global', 'Universal'], c, 'GroupScope'), cat: a.GroupCategory ? pick(a.GroupCategory, ['Distribution', 'Security'], c, 'GroupCategory') : 'Security', ou: a.Path ? cell(a.Path) : null, desc: cell(a.Description || '') }), 'CN=' + cell(a.Name)); return a.PassThru ? [gobj(S, W.group(S.L, cell(a.Name)))] : []; });
def('Set-ADGroup', 'Identity* Description GroupCategory GroupScope', AD({ pos: ['Identity'], pipe: true }), (S, a, i) => { const c = 'Set-ADGroup', f = {}; if (a.Description != null) f.desc = cell(a.Description); if (a.GroupCategory) f.cat = pick(a.GroupCategory, ['Distribution', 'Security'], c, 'GroupCategory'); if (a.GroupScope) f.scope = pick(a.GroupScope, ['DomainLocal', 'Global', 'Universal'], c, 'GroupScope'); for (const g of ids(S, a, i, c, W.group)) { if (f.scope && g.scope !== f.scope && f.scope !== 'Universal' && g.scope !== 'Universal') fail('Impossible de transformer un groupe local de domaine en groupe global, ou l’inverse, en une seule fois.', 'InvalidOperation: (' + g.name + ':ADGroup) [' + c + '], ADException', 'ActiveDirectoryServer:8520,' + c, 'Passe d’abord par Universal, puis par la portée voulue.'); run(c, W.op.setGroup(S.L, g.name, f), g.name); } return []; });
def('Remove-ADGroup', 'Identity*', AD({ pos: ['Identity'], pipe: true, confirm: (S, a, i) => onT('Remove', firstDn(S, a, i, W.group, W.groupDn) || cell(a.Identity)) }), (S, a, i) => { for (const g of ids(S, a, i, 'Remove-ADGroup', W.group)) run('Remove-ADGroup', W.op.del(S.L, g.name), g.name); return []; });
def('Get-ADGroupMember', 'Identity* Recursive?', AD({ pos: ['Identity'], pipe: true }), (S, a, i) => ids(S, a, i, 'Get-ADGroupMember', W.group).flatMap((g) => { W.log(S.L, 'members', { g: g.name }); const m = g.name === 'Utilisateurs du domaine' ? Object.keys(S.L.ad.users) : a.Recursive ? W.allMembers(S.L, g.name) : g.m; return m.map((x) => pobj(S, x)); }));
const memb = (cmd, f) => (S, a, i) => { const [g] = ids(S, a, i, cmd, W.group); for (const m of arr(a.Members)) { const k = m && m.$id ? m.$id : cell(m); if (!W.user(S.L, k) && !W.group(S.L, k) && !W.comp(S.L, k)) noId(S, cmd, k); run(cmd, f(S.L, g.name, k), W.groupDn(g)); } return []; };
def('Add-ADGroupMember', 'Identity* Members*', AD({ pos: ['Identity', 'Members'] }), memb('Add-ADGroupMember', W.op.addMember));
def('Remove-ADGroupMember', 'Identity* Members*', AD({ pos: ['Identity', 'Members'], confirm: (S, a) => onT('Set', firstDn(S, a, [], W.group, W.groupDn) || cell(a.Identity)) }), memb('Remove-ADGroupMember', W.op.delMember));
def('Get-ADPrincipalGroupMembership', 'Identity*', AD({ pos: ['Identity'], pipe: true }), (S, a, i) => ids(S, a, i, 'Get-ADPrincipalGroupMembership', (L, x) => W.user(L, x) || W.group(L, x)).flatMap((u) => { const id = u.sam || u.name; W.log(S.L, 'memberof', { u: id }); return (u.sam ? [W.group(S.L, 'Utilisateurs du domaine')] : []).concat(W.directGroups(S.L, id)).map((g) => { const o = { distinguishedName: W.groupDn(g), GroupCategory: g.cat, GroupScope: g.scope, name: g.name, objectClass: 'group', SamAccountName: g.name, SID: W.sid(g) }; return O('ADPrincipalGroup', o, LST(...Object.keys(o)), { $id: g.name }); }); }));
def('Move-ADObject', 'Identity* TargetPath*', AD({ pos: ['Identity', 'TargetPath'], pipe: true }), (S, a, i) => {
  const c = 'Move-ADObject'; domain(S, c); for (const x of a.Identity != null ? arr(a.Identity) : i) { const s = x && x.$id ? x.$id : cell(x); if (!(x && x.$id) && !/^(CN|OU)=/i.test(s)) notFound(c, s, 'Impossible de trouver un objet avec l’identité : «' + s + '» sous : «' + S.L.dom.dn + '».', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,' + c, 'Move-ADObject veut le chemin complet de l’objet. Le plus simple : Get-ADUser ' + s + ' | Move-ADObject -TargetPath "OU=…"'); if (!W.objects(S.L).some((o) => o.id === W.cnToSam(S.L, s))) noId(S, c, s); run(c, W.op.move(S.L, s, cell(a.TargetPath)), W.container(S.L, cell(a.TargetPath)) ? s : cell(a.TargetPath)); }
  return [];
});
const fq = (h) => low(h) + '.aurora.local';
def('Get-ADDomain', 'Identity', AD({ pos: ['Identity'] }), (S) => { domain(S, 'Get-ADDomain'); const d = S.L.dom, r = d.roles; W.log(S.L, 'getdomain', {}); const o = { DistinguishedName: d.dn, DNSRoot: d.dns, DomainControllersContainer: 'OU=Domain Controllers,' + d.dn, DomainMode: 'Windows2025Domain', Forest: d.dns, InfrastructureMaster: fq(r.InfrastructureMaster), Name: 'aurora', NetBIOSName: d.nb, ObjectClass: 'domainDNS', PDCEmulator: fq(r.PDCEmulator), ReplicaDirectoryServers: d.dcs.map(fq), RIDMaster: fq(r.RIDMaster), UsersContainer: 'CN=Users,' + d.dn }; return [O('ADDomain', o, LST(...Object.keys(o)))]; });
def('Get-ADForest', 'Identity', AD({ pos: ['Identity'] }), (S) => { domain(S, 'Get-ADForest'); const d = S.L.dom, o = { DomainNamingMaster: fq(d.roles.DomainNamingMaster), Domains: [d.dns], ForestMode: 'Windows2025Forest', GlobalCatalogs: d.dcs.map(fq), Name: d.dns, RootDomain: d.dns, SchemaMaster: fq(d.roles.SchemaMaster), Sites: ['Siege', 'Boutique'] }; return [O('ADForest', o, LST(...Object.keys(o)))]; });
def('Get-ADDomainController', 'Identity Filter Discover? Server', AD({ pos: ['Identity'] }), (S, a) => {
  domain(S, 'Get-ADDomainController'); const L = S.L; W.log(L, 'getdc', {}); let l = a.Filter ? L.dom.dcs : a.Identity ? L.dom.dcs.filter((h) => same(h, W.host(cell(a.Identity)))) : [W.findDc(L, here(S))]; if (!l.length || !l[0]) notFound('Get-ADDomainController', cell(a.Identity), 'Impossible de trouver un contrôleur de domaine avec l’identité : «' + cell(a.Identity) + '».', 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,Get-ADDomainController', 'Cette machine n’est pas un contrôleur de domaine. Get-ADDomainController -Filter * les liste tous.');
  return l.map((h) => { const o = { Domain: L.dom.dns, Enabled: true, Forest: L.dom.dns, HostName: fq(h), IPv4Address: W.info(h).ip, IsGlobalCatalog: true, IsReadOnly: false, Name: h, OperatingSystem: W.info(h).os, OperationMasterRoles: W.ROLES.map((r) => r[0]).filter((r) => L.dom.roles[r] === h), Site: W.info(h).site }; return O('ADDomainController', o, LST(...Object.keys(o))); });
});
def('Get-ADDefaultDomainPasswordPolicy', 'Identity', AD({ pos: ['Identity'] }), (S) => { domain(S, 'Get-ADDefaultDomainPasswordPolicy'); const o = { ComplexityEnabled: true, DistinguishedName: S.L.dom.dn, LockoutDuration: '00:30:00', LockoutObservationWindow: '00:30:00', LockoutThreshold: W.POLICY.lock, MaxPasswordAge: '00:00:00', MinPasswordAge: '1.00:00:00', MinPasswordLength: W.POLICY.min, objectClass: ['domainDNS'], PasswordHistoryCount: W.POLICY.history, ReversibleEncryptionEnabled: false }; return [O('ADDefaultDomainPasswordPolicy', o, LST(...Object.keys(o)))]; });

// ================================================================ réseau de la machine
const ipcfg = (S) => { const h = here(S); return { h, ip: W.info(h).ip, dns: (S.L.nic[h] || { dns: [] }).dns }; };
def('Get-NetIPAddress', 'AddressFamily InterfaceAlias', M('NetTCPIP'), (S) => { const c = ipcfg(S); return [O('NetIPAddress', { IPAddress: c.ip, InterfaceAlias: 'Ethernet', AddressFamily: 'IPv4', PrefixLength: 24, PrefixOrigin: 'Manual', AddressState: 'Preferred' }, LST('IPAddress', 'InterfaceAlias', 'AddressFamily', 'PrefixLength', 'PrefixOrigin', 'AddressState'))]; });
def('Get-DnsClientServerAddress', 'InterfaceAlias AddressFamily', M('DnsClient', { pos: ['InterfaceAlias'] }), (S) => [O('DnsClientServerAddress', { InterfaceAlias: 'Ethernet', InterfaceIndex: 7, AddressFamily: 'IPv4', ServerAddresses: ipcfg(S).dns.slice() }, T('InterfaceAlias', 'InterfaceIndex', 'AddressFamily', 'ServerAddresses'))]);
def('Set-DnsClientServerAddress', 'InterfaceAlias* ServerAddresses', M('DnsClient', { pos: ['InterfaceAlias'] }), (S, a) => { const c = 'Set-DnsClientServerAddress'; if (!same(cell(a.InterfaceAlias), 'Ethernet')) notFound(c, cell(a.InterfaceAlias), 'Aucun objet MSFT_DNSClientServerAddress trouvé avec la propriété « InterfaceAlias » égale à « ' + cell(a.InterfaceAlias) + ' ».', 'CmdletizationQuery_NotFound_InterfaceAlias,' + c, 'La carte réseau s’appelle Ethernet ici.'); if (!isAdm(S)) fail('Accès refusé.', 'PermissionDenied: (:) [' + c + '], CimException', 'Windows System Error 5,' + c); const l = arr(a.ServerAddresses).map(cell); if (!l.length || !l.every((x) => /^(\d{1,3}\.){3}\d{1,3}$/.test(x))) fail('Paramètre non valide ServerAddresses.', 'InvalidArgument: (:) [' + c + '], CimException', 'Windows System Error 87,' + c); S.L.nic[here(S)].dns = l; W.log(S.L, 'dns', { h: here(S) }); return []; });
def('Resolve-DnsName', 'Name* Type Server', M('DnsClient', { pos: ['Name'] }), (S, a) => {
  const L = S.L, n = cell(a.Name), h = here(S), srv = a.Server ? cell(a.Server) : null, ip0 = srv && (W.byIp(srv) ? srv : (W.info(srv) || {}).ip);
  if (srv && !W.dnsUp(L, ip0 || 'x', h)) fail(n + ' : Cette opération s’est terminée car le délai d’attente a expiré', 'OperationTimeout: (' + n + ':String) [Resolve-DnsName], Win32Exception', 'ERROR_TIMEOUT,Microsoft.DnsClient.Commands.ResolveDnsName', srv + ' ne rend pas de service DNS en ce moment.');
  if (a.Type && /^srv$/i.test(cell(a.Type))) return L.dom.dcs.map((d) => O('DnsRecord_SRV', { Name: low(n), Type: 'SRV', TTL: 600, Section: 'Answer', NameTarget: fq(d), Port: 389 }, T('Name', 'Type', 'TTL', 'Section', 'NameTarget', 'Port')));
  const ip = srv ? (W.host(n) ? W.info(n).ip : same(n, L.dom.dns) ? W.info(L.dom.dcs[0]).ip : null) : W.resolveName(L, h, n); if (!ip) fail(n + ' : Le nom DNS n’existe pas', 'ResourceUnavailable: (' + n + ':String) [Resolve-DnsName], Win32Exception', 'DNS_ERROR_RCODE_NAME_ERROR,Microsoft.DnsClient.Commands.ResolveDnsName', 'Cette machine interroge ' + ipcfg(S).dns.join(', ') + '.');
  W.log(L, 'resolve', { n, srv: ip0 || null }); return [O('DnsRecord_A', { Name: n, Type: 'A', TTL: 600, Section: 'Answer', IPAddress: ip }, T('Name', 'Type', 'TTL', 'Section', 'IPAddress'))];
});
def('Test-Connection', 'ComputerName* Count Quiet?', { pos: ['ComputerName'], mod: FSM }, (S, a) => { const L = S.L, n = cell(a.ComputerName), ip = W.byIp(n) ? n : W.resolveName(L, here(S), n), okk = !!ip && W.up(L, W.byIp(ip)); if (a.Quiet) return [okk]; if (!okk) fail('Le test de la connexion à l’ordinateur « ' + n + ' » a échoué : ' + (ip ? 'Erreur due à un manque de ressources' : 'Hôte inconnu'), 'ResourceUnavailable: (' + n + ':String) [Test-Connection], PingException', 'TestConnectionException,Microsoft.PowerShell.Commands.TestConnectionCommand'); return Array.from({ length: Math.min(+a.Count || 4, 8) }, () => O('Win32_PingStatus', { Source: here(S), Destination: n, IPV4Address: ip, Bytes: 32, 'Time(ms)': 0 }, T('Source', 'Destination', 'IPV4Address', 'Bytes', 'Time(ms)'))); });
def('Test-NetConnection', 'ComputerName Port InformationLevel', M('NetTCPIP', { pos: ['ComputerName', 'Port'] }), (S, a) => {
  const L = S.L, n = cell(a.ComputerName || ''), h = W.host(n) || W.byIp(n), src = W.info(here(S)).ip, p = a.Port != null ? Number(a.Port) : null, ip = h ? W.info(h).ip : ''; const up = !!h && W.up(L, h); let okk = up;
  if (p && up) { const r = L.fw[h].find((x) => x.port === String(p)); okk = r ? r.on && r.remote.some((c) => W.inNet(src, c)) && (p === 5985 ? L.rem[h].winrm && (L.svc[h] || {}).WinRM !== 'Stopped' : p === 3389 ? L.rem[h].rdp : W.svc(L, h, 'LanmanServer') === 'Running') : p === 53 ? W.svc(L, h, 'DNS') === 'Running' : [389, 88].includes(p) ? W.ntdsUp(L, h) : p === 8530 ? W.feat(L, h, 'UpdateServices') : false; }
  W.log(L, 'tnc', { h, p, ok: okk, from: here(S) }); const o = Object.assign({ ComputerName: n, RemoteAddress: ip }, p ? { RemotePort: p } : {}, { InterfaceAlias: 'Ethernet', SourceAddress: src }, p ? { TcpTestSucceeded: okk } : { PingSucceeded: okk }); return [O('TestNetConnectionResult', o, LST(...Object.keys(o)))];
}); alias('tnc', 'Test-NetConnection');

// ================================================================ SmbShare et Get-Acl
// Une machine visée par -CimSession ou -ComputerName : la porte s'ouvre-t-elle, et avec quel droit ?
const RMSG = {
  noname: ['Le client WinRM ne peut pas traiter la demande, car le nom du serveur ne peut pas être résolu.', 'Aucune machine du domaine ne porte ce nom.'],
  down: ['WinRM ne peut pas terminer l’opération. Vérifiez que le nom d’ordinateur spécifié est valide, que l’ordinateur est accessible sur le réseau et qu’une exception de pare-feu pour le service WinRM est activée et autorise l’accès à partir de cet ordinateur.', 'Aucune réponse : la machine est éteinte, ou son pare-feu ne laisse pas passer ton poste. Test-NetConnection <machine> -Port 5985 aide à trancher.'],
  winrm: ['Le client ne peut pas se connecter à la destination spécifiée dans la demande. Vérifiez que le service fonctionne sur la destination et qu’il accepte les demandes. Si la destination est le service WinRM, exécutez la commande suivante sur la destination pour analyser et configurer le service WinRM : « winrm quickconfig ».', 'La machine répond, mais la gestion à distance n’y est pas active. Enable-PSRemoting -Force, sur la machine elle-même, la met en marche.'],
  denied: ['Accès refusé.', 'Ton compte n’administre pas cette machine.'],
};
function target(S, v, cmd) {
  const n = cell(v && v.$t === 'ADComputer' ? v.Name : v), h = W.host(n), r = h && same(h, here(S)) ? null : W.reach(S.L, here(S), n, 'winrm', me(S)); if (!r) return h;
  const e = new PSError('La connexion au serveur distant ' + n + ' a échoué avec le message d’erreur suivant : ' + RMSG[r][0], (r === 'denied' ? 'PermissionDenied' : 'OpenError') + ': (' + n + ':String) [' + cmd + '], PSRemotingTransportException', r === 'denied' ? 'AccessDenied,PSSessionStateBroken' : r === 'winrm' ? 'CannotConnect,PSSessionStateBroken' : r === 'noname' ? 'NetworkPathNotFound,PSSessionStateBroken' : 'WinRMOperationTimeout,PSSessionStateBroken', RMSG[r][1]); W.log(S.L, 'reachfail', { h, r }); throw e;
}
const hostArg = (S, a, cmd) => { const v = a.CimSession != null ? a.CimSession : a.ComputerName, h = v != null ? target(S, arr(v)[0], cmd) : here(S); if (h === here(S) && !isAdm(S)) fail('Accès refusé.', 'PermissionDenied: (:) [' + cmd + '], CimException', 'Windows System Error 5,' + cmd, 'Cette opération demande un compte administrateur de ' + h + '. Depuis PC-ADMIN, ta session a ce droit sur les serveurs membres.'); return h; };
const noShare = (cmd, n) => notFound(cmd, n, 'Aucun objet MSFT_SMBShare trouvé avec la propriété « Name » égale à « ' + n + ' ». Vérifiez la valeur de la propriété et réessayez.', 'CmdletizationQuery_NotFound_Name,' + cmd, S_TIP);
const S_TIP = 'Get-SmbShare liste les partages de la machine où tu te trouves. Es-tu bien sur le serveur de fichiers ?';
W.DEFSH = [['ADMIN$', 'C:\\WINDOWS', 'Administration à distance'], ['C$', 'C:\\', 'Partage par défaut'], ['IPC$', '', 'IPC distant']];
const shObj = (h, n, s) => O('SmbShare', { Name: n, ScopeName: '*', Path: s.path, Description: s.desc }, T('Name', 'ScopeName', 'Path', 'Description'), { $hidden: { FolderEnumerationMode: s.abe ? 'AccessBased' : 'Unrestricted', ShareState: 'Online', EncryptData: false }, $id: n });
def('Get-SmbShare', 'Name CimSession', SMB({ pos: ['Name'] }), (S, a) => { const h = hostArg(S, a, 'Get-SmbShare'), fs = S.L.fs[h], r = W.DEFSH.concat(fs ? [['D$', 'D:\\', 'Partage par défaut']] : []).map((x) => shObj(h, x[0], { path: x[1], desc: x[2] })).concat(fs ? Object.keys(fs.shares).map((n) => shObj(h, n, fs.shares[n])) : []).sort((x, y) => x.Name.localeCompare(y.Name)); if (!a.Name) return r; const f = r.filter((x) => arr(a.Name).some((n) => wild(x.Name, cell(n)))); if (!f.length) noShare('Get-SmbShare', cell(a.Name)); return f; });
const RIGHT = (v, cmd) => pick(v, ['Full', 'Change', 'Read', 'Custom'], cmd, 'AccessRight');
const smb = (S, cmd, e, n) => { if (!e) return; if (e === 'noshare') noShare(cmd, n); const x = W.ERR[e]; fail(x[0], x[1] + ': (MSFT_SMBShare:ROOT/Microsoft/Windows/SMB/MSFT_SMBShare) [' + cmd + '], CimException', x[2] + ',' + cmd, x[3]); };
def('New-SmbShare', 'Name* Path* Description FullAccess ChangeAccess ReadAccess NoAccess FolderEnumerationMode CachingMode CimSession', SMB({ pos: ['Name', 'Path'] }), (S, a) => { const c = 'New-SmbShare', h = hostArg(S, a, c), acc = []; for (const [k, r, t] of [['FullAccess', 'Full'], ['ChangeAccess', 'Change'], ['ReadAccess', 'Read'], ['NoAccess', 'Full', 'D']]) for (const x of arr(a[k])) acc.push([cell(x), r, t]); smb(S, c, W.op.newShare(S.L, h, { name: cell(a.Name), path: W.normPath(cell(a.Path)), desc: cell(a.Description || ''), abe: same(cell(a.FolderEnumerationMode || ''), 'AccessBased'), acc }), cell(a.Name)); return [shObj(h, cell(a.Name), S.L.fs[h].shares[cell(a.Name)])]; });
def('Set-SmbShare', 'Name* FolderEnumerationMode Description CimSession Force?', SMB({ pos: ['Name'], confirm: (S, a) => onT('Modify', '*,' + cell(a.Name)) }), (S, a) => { const c = 'Set-SmbShare', f = {}; if (a.FolderEnumerationMode) f.abe = pick(a.FolderEnumerationMode, ['AccessBased', 'Unrestricted'], c, 'FolderEnumerationMode') === 'AccessBased'; if (a.Description != null) f.desc = cell(a.Description); smb(S, c, W.op.setShare(S.L, hostArg(S, a, c), cell(a.Name), f), cell(a.Name)); return []; });
def('Remove-SmbShare', 'Name* CimSession Force?', SMB({ pos: ['Name'], confirm: (S, a) => onT('Remove-Share', '*,' + cell(a.Name)) }), (S, a) => { smb(S, 'Remove-SmbShare', W.op.delShare(S.L, hostArg(S, a, 'Remove-SmbShare'), cell(a.Name)), cell(a.Name)); return []; });
const accRows = (S, h, n) => { const s = W.share(S.L, h, n); if (!s) noShare('Get-SmbShareAccess', n); return s.acc.map((x) => O('SmbShareAccess', { Name: s.name, ScopeName: '*', AccountName: W.qual(S.L, x.p), AccessControlType: x.t === 'D' ? 'Deny' : 'Allow', AccessRight: x.r }, T('Name', 'ScopeName', 'AccountName', 'AccessControlType', 'AccessRight'))); };
def('Get-SmbShareAccess', 'Name* CimSession', SMB({ pos: ['Name'], pipe: true }), (S, a, i) => { const h = hostArg(S, a, 'Get-SmbShareAccess'); return (a.Name != null ? arr(a.Name) : i.map((x) => x.Name)).flatMap((n) => accRows(S, h, cell(n))); });
def('Grant-SmbShareAccess', 'Name* AccountName* AccessRight* CimSession Force?', SMB({ pos: ['Name'], confirm: (S, a) => onT('Grant-Access', '*,' + cell(a.Name)) }), (S, a) => { const c = 'Grant-SmbShareAccess', h = hostArg(S, a, c), r = RIGHT(a.AccessRight, c); for (const x of arr(a.AccountName)) smb(S, c, W.op.shareGrant(S.L, h, cell(a.Name), cell(x), r), cell(a.Name)); return accRows(S, h, cell(a.Name)); });
def('Revoke-SmbShareAccess', 'Name* AccountName* CimSession Force?', SMB({ pos: ['Name'], confirm: (S, a) => onT('Revoke-Access', '*,' + cell(a.Name)) }), (S, a) => { const c = 'Revoke-SmbShareAccess', h = hostArg(S, a, c); for (const x of arr(a.AccountName)) smb(S, c, W.op.shareRevoke(S.L, h, cell(a.Name), cell(x)), cell(a.Name)); return accRows(S, h, cell(a.Name)); });
def('Get-Acl', 'Path', { pos: ['Path'], mod: 'Microsoft.PowerShell.Security' }, (S, a) => {
  const loc = locate(S, cell(a.Path || S.cwd)), l = loc && W.acl(loc.fs, loc.p); if (!l) NOPATH('Get-Acl', absPath(S, cell(a.Path || S.cwd))); if (loc.net && !W.net(S.L, token(S) || {}, loc.net, 'list').ok) DENY('Get-Acl', loc.net);
  W.log(S.L, 'readacl', { p: loc.p }); const rows = l.map((x) => O('FileSystemAccessRule', { FileSystemRights: W.PSR[W.maskName(x.m)], AccessControlType: x.t === 'D' ? 'Deny' : 'Allow', IdentityReference: W.qual(S.L, x.p), IsInherited: !!x.inh, InheritanceFlags: x.kids ? 'ContainerInherit, ObjectInherit' : 'None', PropagationFlags: x.me ? 'None' : 'InheritOnly' }, LST('FileSystemRights', 'AccessControlType', 'IdentityReference', 'IsInherited', 'InheritanceFlags', 'PropagationFlags')));
  const dir = loc.fs.dirs[W.dirKey(loc.fs, loc.p)] || { owner: 'Administrateurs' }; return [O('DirectorySecurity', { Path: W.base(loc.p) || loc.p, Owner: W.qual(S.L, dir.owner), Access: rows }, { t: 'acl', c: ['Path', 'Owner', 'Access'] }, { $hidden: { AreAccessRulesProtected: !!dir.prot } })];
});
function locate(S, p) { const abs = absPath(S, p), u = W.unc(abs); if (u) { const h = W.host(u.srv), s = h && u.share && W.share(S.L, h, u.share); return s ? { fs: S.L.fs[h], h, p: u.sub ? W.join(s.path, u.sub) : s.path, net: abs } : null; } const fs = S.L.fs[here(S)]; return fs ? { fs, h: here(S), p: abs } : null; }

// ================================================================ commandes classiques (définies dans sim.js)
W.installNatives({ NATIVE, here, locate, me, token, isAdm, Ask, ipcfg });
Object.assign(C, { M, AD, SMB, FSM, T2, me, token, isAdm, closed, signIn, noCmd, psDate, die, run, noId, domain, secure, secObj, two, bool, writeFile, readText, absPath, dirThere, childItems, item, target, hostArg, onT, pick, locate, ipcfg, fq, UP, RMSG, guid });
})(typeof window !== 'undefined' ? window : globalThis);

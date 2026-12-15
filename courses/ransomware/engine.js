/* Uptime · Anatomie d'un rançongiciel — terminal Windows PowerShell 5.1 de réponse à incident (module ActiveDirectory, simulé)
   et adaptateur window.ENGINE (contrat du SPEC). Le terminal partage l'état du lab avec les consoles (journal d'opérations).
   Commandes de défense uniquement : consulter les journaux et l'annuaire, désactiver, retirer d'un groupe, réinitialiser krbtgt. */
(function (G) {
'use strict';
const RW = G.RW; const { dt, H, MIN, pad } = RW.util;

// ===================================================================== utilitaires PowerShell
const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const guid = s => { const h = [hash(s), hash(s + 'a'), hash(s + 'b'), hash(s + 'c')].map(x => x.toString(16).padStart(8, '0')).join(''); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; };
const sid = s => `S-1-5-21-3623811015-3361044348-30300820-${1100 + hash(s) % 3000}`;
const DCDN = 'DC=aurora,DC=local';
const dnOf = a => `CN=${a.name},${a.ou === 'CN=Users' ? 'CN=Users' : a.ou},${DCDN}`;
const frDate = t => { const d = new Date(t); return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`; };
const LONGDAY = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'], LONGMON = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
class PSErr extends Error { constructor(m, o = {}) { super(m); Object.assign(this, o); } }
const errBlock = (cmd, line, msg, cat, fq) => `${cmd} : ${msg}\nAu caractère Ligne:1 : 1\n+ ${line}\n+ ${'~'.repeat(Math.min(60, Math.max(3, line.length)))}\n    + CategoryInfo          : ${cat}\n    + FullyQualifiedErrorId : ${fq}`;
const notFound = (cmd, line, id, cls) => new PSErr(errBlock(cmd, line, `Impossible de trouver un objet avec l'identité : '${id}' sous : '${DCDN}'.`, `ObjectNotFound: (${id}:${cls}) [${cmd}], ADIdentityNotFoundException`, `ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,Microsoft.ActiveDirectory.Management.Commands.${cmd.replace(/-/g, '')}`));

// découpe en jetons PowerShell (guillemets, @{…}, (…), {…} conservés en bloc)
function tokens(s) {
  const out = []; let i = 0;
  while (i < s.length) {
    if (/\s/.test(s[i])) { i++; continue; }
    if (s[i] === '"' || s[i] === '\'') { const q = s[i]; let j = i + 1, v = ''; while (j < s.length && s[j] !== q) v += s[j++]; out.push({ v, q: true }); i = j + 1; continue; }
    if (s[i] === '@' && s[i + 1] === '{' || s[i] === '(' || s[i] === '{') { const open = s[i] === '@' ? '{' : s[i], close = open === '(' ? ')' : '}'; let j = s[i] === '@' ? i + 2 : i + 1, depth = 1, q = null; while (j < s.length && depth) { const c = s[j]; if (q) { if (c === q) q = null; } else if (c === '"' || c === '\'') q = c; else if (c === open) depth++; else if (c === close) depth--; j++; } out.push({ v: s.slice(i, j), block: true }); i = j; continue; }
    let j = i, v = ''; while (j < s.length && !/\s/.test(s[j]) && !(s[j] === ',' && v && !v.startsWith('-'))) { if (s[j] === ',') { break; } v += s[j++]; }
    if (s[j] === ',') { out.push({ v }); out.push({ v: ',', comma: true }); i = j + 1; continue; }
    out.push({ v }); i = j;
  }
  // regroupe les listes « a, b, c »
  const merged = [];
  for (let k = 0; k < out.length; k++) { if (out[k].comma && merged.length) { const prev = merged[merged.length - 1]; const nx = out[++k]; if (nx) { prev.list = (prev.list || [prev.v]).concat(nx.v); } continue; } merged.push(out[k]); }
  return merged;
}
function splitPipes(s) { const out = []; let cur = '', q = null, depth = 0; for (const c of s) { if (q) { cur += c; if (c === q) q = null; continue; } if (c === '"' || c === '\'') { q = c; cur += c; continue; } if ('({'.includes(c)) depth++; if (')}'.includes(c)) depth--; if (c === '|' && !depth) { out.push(cur.trim()); cur = ''; continue; } cur += c; } out.push(cur.trim()); return out.filter(x => x !== ''); }
// arguments : positionnels + -Param valeur + -Switch / -Switch:$false
function args(toks) {
  const named = {}, pos = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (!t.q && /^-[A-Za-z]/.test(t.v)) {
      const m = /^-([A-Za-z]+)(?::(.*))?$/.exec(t.v); const k = m[1].toLowerCase();
      if (m[2] !== undefined) { named[k] = m[2] === '$false' ? false : m[2] === '$true' ? true : m[2]; continue; }
      const nx = toks[i + 1];
      if (nx && !(!nx.q && /^-[A-Za-z]/.test(nx.v))) { named[k] = nx.list ? nx.list : nx.v; i++; } else named[k] = true;
    } else pos.push(t.list ? t.list : t.v);
  }
  return { named, pos };
}
const P = (a, ...names) => { for (const n of names) if (a.named[n] !== undefined) return a.named[n]; return undefined; };
const hashtable = s => { const o = {}; const body = s.replace(/^@\{/, '').replace(/\}$/, ''); for (const part of body.split(/;|\n/)) { const m = /^\s*([A-Za-z]+)\s*=\s*(.+?)\s*$/.exec(part); if (!m) continue; let v = m[2].trim(); if (/^['"].*['"]$/.test(v)) v = v.slice(1, -1); else if (/,/.test(v)) v = v.split(',').map(x => x.trim().replace(/^['"]|['"]$/g, '')); o[m[1].toLowerCase()] = v; } return o; };

// ===================================================================== objets AD
const userObj = (L, a, props) => {
  const o = { DistinguishedName: dnOf(a), Enabled: a.enabled ? 'True' : 'False', GivenName: a.sam.startsWith('svc-') || a.sam === 'krbtgt' ? '' : a.name.split(' ')[0], Name: a.name, ObjectClass: 'user', ObjectGUID: guid(a.sam), SamAccountName: a.sam, SID: sid(a.sam), Surname: a.sam.startsWith('svc-') || a.sam === 'krbtgt' ? '' : a.name.split(' ').slice(1).join(' ').replace(/ \(admin\)$/, ''), UserPrincipalName: `${a.sam}@${RW.AD}` };
  const all = props === '*';
  const want = all ? ['Description', 'LastLogonDate', 'MemberOf', 'PasswordLastSet', 'ServicePrincipalName', 'whenCreated', 'AdminCount', 'LockedOut'] : (props || []);
  for (const p of want) {
    const k = p.toLowerCase();
    if (k === 'description') o.Description = a.desc;
    else if (k === 'lastlogondate') o.LastLogonDate = frDate(lastLogon(L, a.sam));
    else if (k === 'memberof') o.MemberOf = `{${a.groups.filter(g => g !== 'Utilisateurs du domaine').map(g => `CN=${g},CN=Users,${DCDN}`).join(', ')}}`;
    else if (k === 'passwordlastset') o.PasswordLastSet = frDate(a.pwdLastSet);
    else if (k === 'serviceprincipalname' || k === 'serviceprincipalnames') o.ServicePrincipalName = a.spn ? `{${a.spn}}` : '{}';
    else if (k === 'whencreated') o.whenCreated = frDate(a.created);
    else if (k === 'admincount') o.AdminCount = a.groups.includes('Admins du domaine') ? 1 : '';
    else if (k === 'lockedout') o.LockedOut = 'False';
  }
  return o;
};
const lastLogon = (L, sam) => { const e = L.events.filter(x => x._t === 'SecurityEvent' && x.EventID === 4624 && x.TargetUserName === sam); return e.length ? e[e.length - 1].t : RW.util.T(2, 8, 0); };
const compObj = d => ({ DistinguishedName: `CN=${d.id},OU=${d.tier === 0 ? 'Tier0' : d.tier === 1 ? 'Serveurs' : 'Postes'},OU=Aurora,${DCDN}`, DNSHostName: `${d.id}.${RW.AD}`, Enabled: 'True', Name: d.id, ObjectClass: 'computer', ObjectGUID: guid(d.id), SamAccountName: d.id + '$', SID: sid(d.id), UserPrincipalName: '' });
const memberObj = a => ({ distinguishedName: dnOf(a), name: a.name, objectClass: 'user', objectGUID: guid(a.sam), SamAccountName: a.sam, SID: sid(a.sam) });

// ===================================================================== événements Windows
const msgDetail = e => {
  const base = RW.MSGFR[e.EventID] || '';
  if (e.EventID === 4624) return `${base}\n\nSujet :\n\tID de sécurité :\t\tS-1-5-18\n\tNom du compte :\t\t${e.Computer.split('.')[0]}$\n\tDomaine du compte :\t\tAURORA\n\nInformations d'ouverture de session :\n\tType d'ouverture de session :\t\t${e.LogonType}\n\nNouvelle ouverture de session :\n\tNom du compte :\t\t${e.TargetUserName}\n\tDomaine du compte :\t\tAURORA\n\nInformations sur le réseau :\n\tNom de la station de travail :\t${e.WorkstationName}\n\tAdresse du réseau source :\t${e.IpAddress}\n\nInformations détaillées sur l'authentification :\n\tPackage d'authentification :\t${e.AuthenticationPackageName}`;
  if (e.EventID === 4625) return `${base}\n\nCompte pour lequel l'ouverture de session a échoué :\n\tNom du compte :\t\t${e.TargetUserName}\n\nInformations sur l'échec :\n\tRaison de l'échec :\t\tNom d'utilisateur inconnu ou mot de passe incorrect.\n\tStatut :\t\t\t${e.Status}\n\tSous-état :\t\t${e.SubStatus}`;
  if (e.EventID === 4720) return `${base}\n\nSujet :\n\tNom du compte :\t\t${e.SubjectUserName}\n\nNouveau compte :\n\tNom du compte :\t\t${e.TargetUserName}\n\tDomaine du compte :\t\tAURORA`;
  if (e.EventID === 4728) return `${base}\n\nSujet :\n\tNom du compte :\t\t${e.SubjectUserName}\n\nMembre :\n\tNom du compte :\t\t${e.MemberName}\n\nGroupe :\n\tNom du groupe :\t\t${e.TargetUserName}`;
  if (e.EventID === 4688) return `${base}\n\nSujet :\n\tNom du compte :\t\t${e.SubjectUserName}\n\nInformations sur le processus :\n\tNom du nouveau processus :\t${e.NewProcessName}\n\tNom du processus créateur :\t${e.ParentProcessName}\n\tLigne de commande du processus :\t${e.CommandLine}`;
  if (e.EventID === 4698) return `${base}\n\nSujet :\n\tNom du compte :\t\t${e.SubjectUserName}\n\nInformations sur la tâche :\n\tNom de la tâche :\t\t${e.TaskName}\n\tContenu de la tâche :\t\t${e.TaskContent}`;
  if (e.EventID === 1102) return `${base}\n\nSujet :\n\tNom du compte :\t${e.SubjectUserName}\n\tNom de domaine :\tAURORA`;
  if (e.EventID === 7045) return `${base}\n\nNom du service :  ${e.ServiceName}\nNom du fichier du service :  ${e.ImagePath}\nType de service :  service en mode utilisateur\nType de démarrage du service :  démarrage à la demande\nCompte de service :  LocalSystem`;
  if (e.EventID === 4672) return `${base}\n\nSujet :\n\tNom du compte :\t\t${e.SubjectUserName}\n\nPrivilèges :\t\t${e.PrivilegeList}`;
  return base;
};
function winEvents(L, filt, comp) {
  const log = String(filt.logname || '').toLowerCase();
  if (!log) throw new PSErr('Get-WinEvent : Le paramètre FilterHashtable doit contenir au moins LogName, ProviderName ou Path.');
  if (!['security', 'system'].includes(log)) return [];
  const ids = filt.id == null ? null : [].concat(filt.id).map(Number);
  const start = filt.starttime ? Date.parse(String(filt.starttime).replace(' ', 'T') + (String(filt.starttime).length <= 10 ? 'T00:00:00Z' : 'Z')) : null;
  const host = (comp || 'PAW-QUENTIN').toUpperCase();
  const cleared = host === 'DC01' ? (L.events.find(e => e._tag === 'clear1102') || {}).t : null;
  return L.events.filter(e => (log === 'security' ? e._t === 'SecurityEvent' : e._t === 'Event') && e.Computer && e.Computer.split('.')[0].toUpperCase() === host && (!ids || ids.includes(e.EventID)) && (!start || e.t >= start) && (!cleared || e.t >= cleared) && e.t <= L.now).sort((a, b) => b.t - a.t);
}
const evObj = e => ({ TimeCreated: frDate(e.t), Id: e.EventID, LevelDisplayName: 'Information', Message: msgDetail(e), ProviderName: e._t === 'Event' ? 'Service Control Manager' : 'Microsoft-Windows-Security-Auditing', MachineName: e.Computer });

// ===================================================================== mise en forme
const fmtList = objs => objs.map(o => { const ks = Object.keys(o); const w = Math.max(...ks.map(k => k.length)); return ks.map(k => `${k.padEnd(w)} : ${String(o[k]).split('\n').join('\n' + ' '.repeat(w + 3))}`).join('\n'); }).join('\n\n');
const fmtTable = (objs, cols) => {
  if (!objs.length) return '';
  cols = cols || Object.keys(objs[0]);
  const cell = (o, c) => String(o[c] == null ? '' : o[c]).split('\n')[0];
  const w = cols.map(c => Math.min(c === 'Message' ? 60 : 48, Math.max(c.length, ...objs.map(o => cell(o, c).length))));
  const fit = (s, n) => s.length > n ? s.slice(0, n - 3) + '...' : s;
  const row = vals => vals.map((v, i) => (i === vals.length - 1 ? v : fit(v, w[i]).padEnd(w[i]))).join(' ');
  return [row(cols), row(cols.map(c => '-'.repeat(c.length))), ...objs.map(o => row(cols.map((c, i) => i === cols.length - 1 ? fit(cell(o, c), 80) : cell(o, c))))].join('\n');
};

// ===================================================================== commandes
const ALIASES = { cls: 'clear-host', clear: 'clear-host', ft: 'format-table', fl: 'format-list', select: 'select-object', where: 'where-object', '?': 'where-object', measure: 'measure-object', gcm: 'get-command', help: 'get-help', man: 'get-help', h: 'get-history', history: 'get-history' };
const CMDS = ['Clear-Host', 'Disable-ADAccount', 'Enable-ADAccount', 'Format-List', 'Format-Table', 'Get-ADComputer', 'Get-ADGroupMember', 'Get-ADUser', 'Get-Command', 'Get-Date', 'Get-Help', 'Get-History', 'Get-WinEvent', 'Import-Module', 'Measure-Object', 'Remove-ADGroupMember', 'Remove-ADUser', 'Select-Object', 'Set-ADAccountPassword', 'Stop-Computer', 'Where-Object', 'repadmin', 'whoami', 'hostname'];
const HELP = {
  'get-aduser': ['Get-ADUser', 'Obtient un ou plusieurs utilisateurs Active Directory.', 'Get-ADUser [-Identity] <ADUser> [-Properties <String[]>]\nGet-ADUser -Filter <String> [-Properties <String[]>]', ['Get-ADUser adm-thomas -Properties LastLogonDate, PasswordLastSet, MemberOf', 'Get-ADUser -Filter \'Name -like "svc*"\' | Select-Object SamAccountName, Enabled']],
  'disable-adaccount': ['Disable-ADAccount', 'Désactive un compte Active Directory. Le compte et son historique sont conservés : c\'est le bon réflexe en réponse à incident (on ne supprime pas une preuve).', 'Disable-ADAccount [-Identity] <ADAccount>', ['Disable-ADAccount -Identity adm-thomas', 'Get-ADUser adm-thomas | Select-Object SamAccountName, Enabled']],
  'get-adgroupmember': ['Get-ADGroupMember', 'Obtient les membres d\'un groupe Active Directory.', 'Get-ADGroupMember [-Identity] <ADGroup> [-Recursive]', ['Get-ADGroupMember -Identity "Admins du domaine" | Select-Object Name, SamAccountName']],
  'remove-adgroupmember': ['Remove-ADGroupMember', 'Retire un ou plusieurs membres d\'un groupe Active Directory.', 'Remove-ADGroupMember [-Identity] <ADGroup> [-Members] <ADPrincipal[]> [-Confirm]', ['Remove-ADGroupMember -Identity "Admins du domaine" -Members svc-sauvegarde2 -Confirm:$false']],
  'get-winevent': ['Get-WinEvent', 'Lit les journaux d\'événements Windows, en local ou sur un ordinateur distant.', 'Get-WinEvent -FilterHashtable <Hashtable[]> [-ComputerName <String>] [-MaxEvents <Int64>]', ['Get-WinEvent -ComputerName DC01 -FilterHashtable @{LogName=\'Security\'; Id=4720,4728} -MaxEvents 20', 'Get-WinEvent -ComputerName SRV-FICHIERS01 -FilterHashtable @{LogName=\'System\'; Id=7045} | Format-List']],
  'set-adaccountpassword': ['Set-ADAccountPassword', 'Modifie ou réinitialise le mot de passe d\'un compte. Pour krbtgt : une réinitialisation, puis la seconde au moins 10 heures plus tard (après réplication et expiration des tickets).', 'Set-ADAccountPassword [-Identity] <ADAccount> -Reset -NewPassword <SecureString>', ['Set-ADAccountPassword -Identity krbtgt -Reset -NewPassword (ConvertTo-SecureString "<mot de passe aléatoire>" -AsPlainText -Force)']],
  'remove-aduser': ['Remove-ADUser', 'Supprime un utilisateur Active Directory. En réponse à incident, préfère Disable-ADAccount : la suppression efface le SID, les appartenances et les attributs utiles à l\'enquête.', 'Remove-ADUser [-Identity] <ADUser> [-Confirm]', []],
  'stop-computer': ['Stop-Computer', 'Arrête un ordinateur local ou distant. Attention : éteindre une machine compromise efface sa mémoire vive (processus, connexions, parfois clés de chiffrement).', 'Stop-Computer [-ComputerName <String[]>] [-Force]', []],
  'get-adcomputer': ['Get-ADComputer', 'Obtient un ou plusieurs ordinateurs Active Directory.', 'Get-ADComputer [-Identity] <ADComputer>\nGet-ADComputer -Filter <String>', ['Get-ADComputer -Filter * | Select-Object Name']],
  'repadmin': ['repadmin', 'Diagnostique la réplication entre contrôleurs de domaine.', 'repadmin /replsummary\nrepadmin /syncall /AdeP', ['repadmin /replsummary']],
};
RW.PSHELP = HELP;

function session(L, name) {
  L.ps = L.ps || { hist: [] };
  return { L, name, mode: 'exec', pending: null, noHelpKey: true };
}
const prompt = () => 'PS C:\\Users\\adm-quentin> ';
function exec(S, line) {
  const L = S.L; const raw = String(line);
  if (S.pending) { const p = S.pending; S.pending = null; const ans = raw.trim().toUpperCase(); if (ans === '' || ans === 'O' || ans === 'T') return p.yes(); return { out: '' }; }
  const t = raw.trim(); if (!t) return { out: '' };
  L.ps.hist.push(t); if (L.ps.hist.length > 300) L.ps.hist.shift();
  try { return run(S, t); } catch (e) { if (e instanceof PSErr) return { out: e.message, err: true }; console.error(e); return { out: 'Erreur interne du simulateur : ' + e.message, err: true }; }
}
function run(S, line) {
  const L = S.L; const stages = splitPipes(line);
  let objs = null, view = 'list', cols = null, out = '';
  for (let si = 0; si < stages.length; si++) {
    const toks = tokens(stages[si]); if (!toks.length) continue;
    let name = toks[0].v; const lname = ALIASES[name.toLowerCase()] || name.toLowerCase(); const a = args(toks.slice(1));
    const first = si === 0;
    if (!first && !['select-object', 'format-table', 'format-list', 'measure-object', 'where-object', 'disable-adaccount', 'remove-adgroupmember'].includes(lname)) throw new PSErr(errBlock(name, line, 'L\'objet d\'entrée ne peut être lié à aucun paramètre de la commande.', 'InvalidArgument: (:) [], ParameterBindingException', 'InputObjectNotBound'));
    switch (lname) {
      case 'clear-host': return { out: '', clear: true };
      case 'whoami': return { out: 'aurora\\adm-quentin' };
      case 'hostname': return { out: 'PAW-QUENTIN' };
      case 'get-date': { const d = new Date(L.now); return { out: `\n${LONGDAY[d.getUTCDay()]} ${d.getUTCDate()} ${LONGMON[d.getUTCMonth()]} ${d.getUTCFullYear()} ${RW.util.hms(L.now)}\n` }; }
      case 'import-module': return { out: '' };
      case 'get-history': return { out: fmtTable(L.ps.hist.slice(-20).map((c, i) => ({ Id: i + 1, CommandLine: c }))) };
      case 'get-command': { const mod = P(a, 'module'); const list = CMDS.filter(c => /-AD/.test(c) || !mod).filter(c => !/^(repadmin|whoami|hostname)$/.test(c)); return { out: '\n' + fmtTable(list.map(c => ({ CommandType: 'Cmdlet', Name: c, Version: /-AD/.test(c) ? '1.0.1.0' : '3.1.0.0', Source: /-AD/.test(c) ? 'ActiveDirectory' : /WinEvent|Computer|Date/.test(c) ? 'Microsoft.PowerShell.Diagnostics' : 'Microsoft.PowerShell.Utility' }))) + '\n' }; }
      case 'get-help': {
        const c = (a.pos[0] || '').toLowerCase(); const h = HELP[c];
        if (!h) return { out: c ? `Get-Help : Aucune rubrique d'aide trouvée pour « ${a.pos[0]} » dans cette simulation.\nCommandes documentées : ${Object.values(HELP).map(x => x[0]).join(', ')}` : `RUBRIQUE\n    Aide de Windows PowerShell (simulation)\n\nCommandes de réponse disponibles :\n    ${Object.values(HELP).map(x => x[0]).join('\n    ')}\n\nExemple : Get-Help Get-WinEvent -Examples`, err: !!c };
        return { out: `\nNOM\n    ${h[0]}\n\nRÉSUMÉ\n    ${h[1]}\n\nSYNTAXE\n    ${h[2].split('\n').join('\n    ')}\n${h[3].length ? `\nEXEMPLES\n${h[3].map((x, i) => `    -------------------------- EXEMPLE ${i + 1} --------------------------\n    PS C:\\> ${x}`).join('\n\n')}\n` : ''}` };
      }
      case 'get-aduser': {
        const id = P(a, 'identity') || a.pos[0]; const props = P(a, 'properties'); const pl = props === '*' ? '*' : props ? [].concat(props) : [];
        if (id) { const x = RW.acc(L, id); if (!x || x.deleted) throw notFound('Get-ADUser', line, id, 'ADUser'); objs = [userObj(L, x, pl)]; }
        else { const f = P(a, 'filter'); if (f === undefined) throw new PSErr('Get-ADUser : Paramètre manquant : spécifie -Identity ou -Filter.'); objs = L.accounts.filter(x => !x.deleted && filt(String(f), x)).map(x => userObj(L, x, pl)); }
        view = 'list'; break;
      }
      case 'get-adcomputer': {
        const id = P(a, 'identity') || a.pos[0];
        if (id) { const d = L.devices.find(x => x.id.toLowerCase() === String(id).toLowerCase().replace(/\$$/, '')); if (!d || /NAS/.test(d.id)) throw notFound('Get-ADComputer', line, id, 'ADComputer'); objs = [compObj(d)]; }
        else objs = L.devices.filter(d => !/NAS/.test(d.id)).map(compObj);
        view = 'list'; break;
      }
      case 'get-adgroupmember': {
        const g = P(a, 'identity') || a.pos[0]; const gg = L.groups.find(x => x.toLowerCase() === String(g || '').toLowerCase());
        if (!gg) throw notFound('Get-ADGroupMember', line, g, 'ADGroup');
        objs = L.accounts.filter(x => !x.deleted && x.groups.includes(gg)).map(memberObj); view = 'list'; break;
      }
      case 'disable-adaccount': case 'enable-adaccount': {
        const ids = first ? [].concat(P(a, 'identity') || a.pos[0] || []) : (objs || []).map(o => o.SamAccountName);
        if (!ids.length) throw new PSErr(`${name} : Paramètre manquant : -Identity.`);
        for (const id of ids) { const x = RW.acc(L, id); if (!x || x.deleted) throw notFound(name, line, id, 'ADAccount'); if (x.sam === 'adm-quentin') throw new PSErr(errBlock(name, line, 'Accès refusé (simulation : tu ne désactives pas ton propre compte d\'intervention).', 'PermissionDenied', 'ActiveDirectoryCmdlet:System.UnauthorizedAccessException')); RW.act(L, lname === 'disable-adaccount' ? 'acct.disable' : 'acct.enable', { sam: x.sam }); }
        return { out: '' };
      }
      case 'remove-aduser': {
        const id = P(a, 'identity') || a.pos[0]; const x = RW.acc(L, id || ''); if (!x || x.deleted) throw notFound('Remove-ADUser', line, id, 'ADUser');
        const doIt = () => { RW.act(L, 'acct.delete', { sam: x.sam }); return { out: '' }; };
        if (P(a, 'confirm') === false) return doIt();
        S.pending = { yes: doIt };
        return { out: `\nConfirmer\nVoulez-vous vraiment effectuer cette action ?\nOpération « Remove » en cours sur la cible « ${dnOf(x)} ».`, ask: '[O] Oui  [T] Oui pour tout  [N] Non  [U] Non pour tout  [S] Suspendre  [?] Aide (la valeur par défaut est « O ») : ' };
      }
      case 'remove-adgroupmember': {
        const g = P(a, 'identity') || a.pos[0]; const gg = L.groups.find(x => x.toLowerCase() === String(g || '').toLowerCase()); if (!gg) throw notFound('Remove-ADGroupMember', line, g, 'ADGroup');
        const mem = [].concat(P(a, 'members') || a.pos[1] || []); if (!mem.length) throw new PSErr('Remove-ADGroupMember : Paramètre manquant : -Members.');
        const xs = mem.map(m => { const x = RW.acc(L, m); if (!x || x.deleted) throw notFound('Remove-ADGroupMember', line, m, 'ADPrincipal'); return x; });
        const doIt = () => { for (const x of xs) { if (!x.groups.includes(gg)) return { out: errBlock('Remove-ADGroupMember', line, `Le membre spécifié n'appartient pas au groupe : '${x.sam}'`, 'NotSpecified: (' + gg + ':ADGroup) [Remove-ADGroupMember], ADException', 'ActiveDirectoryServer:1377,Microsoft.ActiveDirectory.Management.Commands.RemoveADGroupMember'), err: true }; RW.act(L, 'grp.remove', { sam: x.sam, group: gg }); } return { out: '' }; };
        if (P(a, 'confirm') === false) return doIt();
        S.pending = { yes: doIt };
        return { out: `\nConfirmer\nVoulez-vous supprimer tous les membres spécifiés du ou des groupes spécifiés ?`, ask: '[O] Oui  [T] Oui pour tout  [N] Non  [U] Non pour tout  [S] Suspendre  [?] Aide (la valeur par défaut est « O ») : ' };
      }
      case 'set-adaccountpassword': {
        const id = P(a, 'identity') || a.pos[0]; const x = RW.acc(L, id || ''); if (!x || x.deleted) throw notFound('Set-ADAccountPassword', line, id, 'ADAccount');
        if (!P(a, 'reset')) throw new PSErr(errBlock('Set-ADAccountPassword', line, 'Sans -Reset, il faut fournir l\'ancien mot de passe (-OldPassword). En réponse à incident, utilise -Reset.', 'InvalidArgument', 'MissingOldPassword'));
        if (!P(a, 'newpassword')) throw new PSErr('Set-ADAccountPassword : Paramètre manquant : -NewPassword (ConvertTo-SecureString …).');
        if (x.sam === 'krbtgt') { const before = L.krb.resets.length; RW.act(L, 'krbtgt.reset', {}); const warn = L.krb.broken ? `\nAVERTISSEMENT : seconde réinitialisation moins de 10 heures après la première. Les tickets Kerberos émis avant la première deviennent invalides partout et certains contrôleurs n'ont peut-être pas encore répliqué :\nles applications et sessions Kerberos d'Aurora vont échouer jusqu'à leur renouvellement.` : before === 0 ? `\n[Simulation] Réinitialisation n° 1 de krbtgt enregistrée sur DC01. Vérifie la réplication (repadmin /replsummary) puis planifie la seconde au moins 10 heures plus tard.` : ''; return { out: warn }; }
        RW.act(L, 'acct.reset', { sam: x.sam }); return { out: '' };
      }
      case 'stop-computer': case 'restart-computer': {
        const c = P(a, 'computername') || a.pos[0]; if (!c) throw new PSErr('Stop-Computer : dans cette simulation, précise -ComputerName (tu es sur ton poste d\'administration).');
        for (const id of [].concat(c)) { const d = RW.dev(L, String(id).toUpperCase()); if (!d) throw new PSErr(`Stop-Computer : Impossible de joindre l'ordinateur « ${id} ».`); RW.act(L, 'dev.shutdown', { id: d.id }); }
        return { out: `[Simulation] Arrêt demandé. La mémoire vive de ${[].concat(c).join(', ')} est perdue : processus, connexions réseau et artefacts en mémoire ne pourront plus être collectés.` };
      }
      case 'repadmin': {
        const sw = (a.pos[0] || '').toLowerCase();
        if (sw === '/replsummary') return { out: `Heure de début de la synthèse de la réplication : ${frDate(L.now)}\n\nDébut de la collecte des données pour la synthèse de la réplication, cela peut prendre un certain temps :\n  ....\n\nDSA source           delta le plus grand   échecs/total %%   erreur\n DC01                       ${L.krb.resets.length && L.now - L.krb.resets[L.krb.resets.length - 1] < 15 * MIN && !L.krb.synced ? '00h:04m:12s' : '00h:01m:48s'}    0 /   5    0\n DC02                       00h:01m:51s    0 /   5    0\n\nDSA de destination   delta le plus grand   échecs/total %%   erreur\n DC01                       00h:01m:51s    0 /   5    0\n DC02                       00h:01m:48s    0 /   5    0` };
        if (sw === '/syncall') { L.krb.synced = true; return { out: 'Synchronisation de toutes les partitions de DC01 avec tous les partenaires de réplication…\nSyncAll s\'est terminée sans erreur.' }; }
        return { out: 'repadmin : commande prise en charge dans la simulation : /replsummary, /syncall /AdeP', err: true };
      }
      case 'get-winevent': {
        const fh = P(a, 'filterhashtable'); const lg = P(a, 'logname') || a.pos[0];
        const filt = fh ? hashtable(String(fh)) : lg ? { logname: lg } : null;
        if (!filt) throw new PSErr('Get-WinEvent : précise -FilterHashtable @{LogName=\'Security\'; Id=4624} (ou -LogName Security).');
        if (filt.logname && !['security', 'system', 'application'].includes(String(filt.logname).toLowerCase())) throw new PSErr(`Get-WinEvent : Aucun journal des événements ne correspond à « ${filt.logname} » sur cet ordinateur.`);
        const comp = P(a, 'computername'); if (comp && !RW.dev(L, String(comp).toUpperCase())) throw new PSErr(`Get-WinEvent : Le serveur RPC n'est pas disponible (« ${comp} »).`);
        const d = comp && RW.dev(L, String(comp).toUpperCase()); if (d && (d.off || d.isolated === 'full')) throw new PSErr(`Get-WinEvent : Le serveur RPC n'est pas disponible. ${d.off ? '(appareil éteint)' : '(appareil isolé du réseau : utilise la console EDR, qui reste connectée)'}`);
        let ev = winEvents(L, filt, comp); const mx = +P(a, 'maxevents'); if (mx > 0) ev = ev.slice(0, mx);
        if (!ev.length) throw new PSErr(errBlock('Get-WinEvent', line, 'Aucun événement ne correspond aux critères de sélection spécifiés.', `ObjectNotFound: (:) [Get-WinEvent], Exception`, 'NoMatchingEventsFound,Microsoft.PowerShell.Commands.GetWinEventCommand'));
        objs = ev.map(evObj); view = 'events'; break;
      }
      case 'where-object': {
        if (!objs) throw new PSErr('Where-Object : rien à filtrer.');
        const b = stages[si].replace(/^\S+\s*/, '').replace(/^\{|\}$/g, '').trim();
        const m = /^\$_\.(\w+)\s+-(eq|ne|like|notlike|match)\s+(.+)$/i.exec(b);
        if (!m) throw new PSErr('Where-Object : forme prise en charge ici : Where-Object { $_.Propriété -eq valeur } (-eq, -ne, -like, -notlike, -match).');
        let v = m[3].trim(); if (/^\$true$/i.test(v)) v = 'True'; else if (/^\$false$/i.test(v)) v = 'False'; else v = v.replace(/^['"]|['"]$/g, '');
        const rx = new RegExp('^' + v.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i');
        objs = objs.filter(o => { const pv = String(o[Object.keys(o).find(k => k.toLowerCase() === m[1].toLowerCase())] ?? ''); const op = m[2].toLowerCase(); return op === 'eq' ? pv.toLowerCase() === v.toLowerCase() : op === 'ne' ? pv.toLowerCase() !== v.toLowerCase() : op === 'like' ? rx.test(pv) : op === 'notlike' ? !rx.test(pv) : new RegExp(v, 'i').test(pv); });
        break;
      }
      case 'select-object': {
        if (!objs) throw new PSErr('Select-Object : rien à sélectionner.');
        const f = +P(a, 'first'); if (f > 0) objs = objs.slice(0, f);
        const pr = P(a, 'property') || a.pos[0];
        if (pr) { const want = [].concat(pr).map(String); objs = objs.map(o => Object.fromEntries(want.map(w => { const k = Object.keys(o).find(x => x.toLowerCase() === w.toLowerCase()); return [k || w, k ? o[k] : '']; }))); view = want.length <= 4 ? 'table' : 'list'; cols = null; }
        break;
      }
      case 'format-table': { if (!objs) throw new PSErr('Format-Table : rien à afficher.'); view = 'table'; const pr = P(a, 'property') || a.pos[0]; cols = pr ? [].concat(pr).map(w => { const k = objs[0] && Object.keys(objs[0]).find(x => x.toLowerCase() === String(w).toLowerCase()); return k || w; }) : null; break; }
      case 'format-list': { if (!objs) throw new PSErr('Format-List : rien à afficher.'); view = 'list'; break; }
      case 'measure-object': { if (!objs) throw new PSErr('Measure-Object : rien à mesurer.'); objs = [{ Count: objs.length, Average: '', Sum: '', Maximum: '', Minimum: '', Property: '' }]; view = 'list'; break; }
      default: {
        if (/^(net|nltest|vssadmin|rundll32|mimikatz|psexec|procdump)/i.test(name)) throw new PSErr(`[Simulation] Cette console est réservée à la réponse à incident : « ${name} » n'y est pas disponible.`);
        throw new PSErr(errBlock(name, line, `Le terme «${name}» n'est pas reconnu comme nom d'applet de commande, fonction, fichier de script ou programme exécutable. Vérifiez l'orthographe du nom, ou si un chemin d'accès existe, vérifiez que le chemin d'accès est correct et réessayez.`, `ObjectNotFound: (${name}:String) [], CommandNotFoundException`, 'CommandNotFoundException'));
      }
    }
  }
  if (!objs) return { out };
  if (!objs.length) return { out: '' };
  if (view === 'events') return { out: `\n\n   ProviderName: ${objs[0].ProviderName}\n\n${fmtTable(objs, ['TimeCreated', 'Id', 'LevelDisplayName', 'Message'])}\n` };
  if (view === 'table') return { out: '\n' + fmtTable(objs, cols) + '\n' };
  return { out: '\n\n' + fmtList(objs) + '\n' };
}
// filtre AD (-Filter) : *, Prop -like "x*", Prop -eq "x"/$true/$false, combinés par -and
function filt(f, x) {
  f = f.replace(/^\{|\}$/g, '').trim(); if (f === '*') return true;
  return f.split(/\s+-and\s+/i).every(c => {
    const m = /^(\w+)\s+-(eq|ne|like|notlike)\s+(.+)$/i.exec(c.trim()); if (!m) throw new PSErr(`Get-ADUser : Erreur lors de l'analyse de la requête : '${f}' Message d'erreur : 'syntax error' à la position : '1'.`);
    const map = { name: x.name, samaccountname: x.sam, enabled: x.enabled ? 'true' : 'false', description: x.desc, admincount: x.groups.includes('Admins du domaine') ? '1' : '' };
    const pv = map[m[1].toLowerCase()]; if (pv === undefined) return false;
    let v = m[3].trim().replace(/^['"]|['"]$/g, ''); if (/^\$true$/i.test(v)) v = 'true'; if (/^\$false$/i.test(v)) v = 'false';
    const rx = new RegExp('^' + v.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i');
    const op = m[2].toLowerCase(); return op === 'eq' ? String(pv).toLowerCase() === v.toLowerCase() : op === 'ne' ? String(pv).toLowerCase() !== v.toLowerCase() : op === 'like' ? rx.test(pv) : !rx.test(pv);
  });
}
function complete(S, line) {
  const m = /(\S*)$/.exec(line); const w = m[1]; if (!w) return null;
  const pre = line.slice(0, line.length - w.length);
  if (w.startsWith('-')) { const PARAMS = ['-Identity', '-Properties', '-Filter', '-Members', '-Confirm:$false', '-FilterHashtable', '-ComputerName', '-MaxEvents', '-Reset', '-NewPassword', '-Recursive', '-First', '-Property', '-Force', '-Examples']; const c = PARAMS.filter(p => p.toLowerCase().startsWith(w.toLowerCase())); return c.length ? pre + c[0] : null; }
  const c = CMDS.filter(x => x.toLowerCase().startsWith(w.toLowerCase())); if (c.length) return pre + c[0];
  const acc = S.L.accounts.map(a => a.sam).concat(S.L.devices.map(d => d.id)).filter(x => x.toLowerCase().startsWith(w.toLowerCase())); return acc.length ? pre + acc[0] : null;
}
const classify = t => /^(Au caractère|\+ |\s+\+ (CategoryInfo|FullyQualifiedErrorId))/.test(t) || /^[\w-]+ : (Impossible|Le terme|Aucun|Le serveur|Paramètre|Accès|L'objet|Erreur|Sans -Reset|Le paramètre|dans cette)/.test(t) ? 'err' : /^AVERTISSEMENT/.test(t) ? 'chg' : /^\[Simulation\]/.test(t) ? 'sys' : /^(Confirmer|Voulez-vous)/.test(t) ? 'chg' : null;
RW.ps = { session, exec, prompt, complete, classify, tokens, args };

// ===================================================================== adaptateur ENGINE
const CONSOLES = {
  xdr: { label: 'Vigie XDR · Centre de sécurité', icon: 'shield', url: 'vigie-xdr.cloud/incidents' },
  fw: { label: 'PA-3410 · pare-feu Aurora', icon: 'net', url: 'fw-aurora.aurora.local/#monitor::globalprotect' },
  backup: { label: 'Rempart Backup · console', icon: 'server', url: 'srv-backup01.aurora.local:9443/home' },
};
G.ENGINE = {
  createLab: spec => RW.createLab(spec),
  api: RW.api,
  session: (L, name) => { L.R = L.R || {}; L.R[name] = L.R[name] || { out: [] }; return RW.ps.session(L, name); },
  exec: (S, line) => { const r = RW.ps.exec(S, line); return { out: r.out || '', clear: r.clear || undefined, ask: r.ask || undefined }; },
  prompt: S => RW.ps.prompt(S), help: () => '', complete: (S, line) => RW.ps.complete(S, line), classify: line => RW.ps.classify(line),
  noHelpKey: true,
  tabInfo: (L) => ({ ok: true, label: 'Windows PowerShell 5.1 · PAW-QUENTIN' }),
  termBanner: 'Windows PowerShell 5.1 · module ActiveDirectory (simulé) sur PAW-QUENTIN, ton poste d\'administration. Get-Help <commande> -Examples, Tab complète, ↑↓ historique.',
  consoles: L => (L.spec.consoles || ['xdr']).map(id => ({ id, label: CONSOLES[id].label, icon: CONSOLES[id].icon, url: CONSOLES[id].url, mount: (el, ctx) => RW.mount(id, el, Object.assign({}, ctx, { L: (ctx && ctx.L) || L })) })),
  snapshot: L => RW.snapshot(L),
  restore: (spec, json) => RW.restore(spec, json),
};
if (typeof module !== 'undefined') module.exports = G.ENGINE;
})(typeof window !== 'undefined' ? window : globalThis);

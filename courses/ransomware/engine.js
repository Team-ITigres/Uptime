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
  const want = all ? ['Description', 'LastLogonDate', 'MemberOf', 'PasswordLastSet', 'ServicePrincipalName', 'whenCreated', 'AdminCount', 'LockedOut', 'LogonWorkstations'] : (props || []);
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
    else if (k === 'logonworkstations') o.LogonWorkstations = a.logonWs || '';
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
const ALIASES = { etsn: 'enter-pssession', exsn: 'exit-pssession', gps: 'get-process', ps: 'get-process', kill: 'stop-process', spps: 'stop-process', gsv: 'get-service', sleep: 'start-sleep', ac: 'add-content', gc: 'get-content', cat: 'get-content', type: 'get-content', epcsv: 'export-csv', cls: 'clear-host', clear: 'clear-host', ft: 'format-table', fl: 'format-list', select: 'select-object', where: 'where-object', '?': 'where-object', measure: 'measure-object', gcm: 'get-command', help: 'get-help', man: 'get-help', h: 'get-history', history: 'get-history' };
const CMDS = ['Add-ADGroupMember', 'Add-Content', 'Add-KdsRootKey', 'Close-SmbSession', 'Connect-MgGraph', 'Disable-ScheduledTask', 'Enter-PSSession', 'Exit-PSSession', 'Export-Csv', 'Get-ADObject', 'Get-ADServiceAccount', 'Get-Content', 'Get-GPInheritance', 'Get-LocalGroupMember', 'Get-MgUser', 'Get-MpComputerStatus', 'Get-MpPreference', 'Get-MpThreatDetection', 'Get-NetFirewallProfile', 'Get-NetTCPConnection', 'Get-Process', 'Get-ScheduledTask', 'Get-Service', 'Get-SmbSession', 'New-ADServiceAccount', 'New-GPLink', 'New-GPO', 'New-NetFirewallRule', 'Register-ScheduledTask', 'Remove-Computer', 'Remove-GPLink', 'Remove-LocalGroupMember', 'Remove-MpPreference', 'Revoke-MgUserSignInSession', 'Set-ADObject', 'Set-ADServiceAccount', 'Set-ADUser', 'Set-GPRegistryValue', 'Set-LapsADComputerSelfPermission', 'Set-NetFirewallProfile', 'Set-Service', 'Start-Sleep', 'Stop-Process', 'Stop-Service', 'dsacls', 'netsh', 'rempart', 'ssh', 'vssadmin', 'wevtutil', 'Clear-Host', 'Disable-ADAccount', 'Enable-ADAccount', 'Format-List', 'Format-Table', 'Get-ADComputer', 'Get-ADGroupMember', 'Get-ADUser', 'Get-Command', 'Get-Date', 'Get-Help', 'Get-History', 'Get-WinEvent', 'Import-Module', 'Measure-Object', 'Remove-ADGroupMember', 'Remove-ADUser', 'Select-Object', 'Set-ADAccountPassword', 'Stop-Computer', 'Where-Object', 'repadmin', 'whoami', 'hostname'];
const SRCMOD = c => /-(AD|Kds)/.test(c) ? (/Kds/.test(c) ? 'Kds' : 'ActiveDirectory') : /GP(O|Link|Registry|Inheritance)/.test(c) ? 'GroupPolicy' : /Laps/.test(c) ? 'LAPS' : /-Mp/.test(c) ? 'Defender' : /NetFirewall/.test(c) ? 'NetSecurity' : /NetTCP/.test(c) ? 'NetTCPIP' : /Smb/.test(c) ? 'SmbShare' : /ScheduledTask/.test(c) ? 'ScheduledTasks' : /LocalGroup/.test(c) ? 'Microsoft.PowerShell.LocalAccounts' : /Mg/.test(c) ? (/Revoke/.test(c) ? 'Microsoft.Graph.Users.Actions' : /Connect/.test(c) ? 'Microsoft.Graph.Authentication' : 'Microsoft.Graph.Users') : /PSSession/.test(c) ? 'Microsoft.PowerShell.Core' : /WinEvent|Date/.test(c) ? 'Microsoft.PowerShell.Diagnostics' : /Process|Service|Computer|Content/.test(c) ? 'Microsoft.PowerShell.Management' : 'Microsoft.PowerShell.Utility';
const HELP = {
  'enter-pssession': ['Enter-PSSession', 'Ouvre une session interactive sur un ordinateur distant (WinRM). Les commandes suivantes s\'exécutent sur cet ordinateur jusqu\'à Exit-PSSession.', 'Enter-PSSession [-ComputerName] <String>\nExit-PSSession', ['Enter-PSSession -ComputerName SRV-FICHIERS01', 'Get-Process -Name lockd', 'Exit-PSSession']],
  'get-process': ['Get-Process', 'Liste les processus de l\'ordinateur local (ou de la session à distance).', 'Get-Process [[-Name] <String[]>] [-ComputerName <String[]>]', ['Get-Process -Name lockd, xQvT7Lk', 'Get-Process | Export-Csv -Path C:\\IR\\processus.csv -NoTypeInformation']],
  'stop-process': ['Stop-Process', 'Arrête un processus. Si un service le relance, arrête et désactive d\'abord le service.', 'Stop-Process [-Name] <String[]> [-Force]\nStop-Process [-Id] <Int32[]> [-Force]', ['Stop-Process -Name lockd -Force']],
  'get-service': ['Get-Service', 'Liste les services et leur état.', 'Get-Service [[-Name] <String[]>] [-ComputerName <String[]>]', ['Get-Service -Name xQvT7Lk']],
  'set-service': ['Set-Service', 'Modifie un service, par exemple son type de démarrage.', 'Set-Service [-Name] <String> -StartupType <Automatic|Manual|Disabled>', ['Stop-Service -Name xQvT7Lk -Force', 'Set-Service -Name xQvT7Lk -StartupType Disabled']],
  'new-netfirewallrule': ['New-NetFirewallRule', 'Crée une règle du pare-feu Windows. Pour isoler un serveur en gardant la main : autorise d\'abord ton poste, puis bloque tout par défaut.', 'New-NetFirewallRule -DisplayName <String> -Direction <Inbound|Outbound> -Action <Allow|Block> [-RemoteAddress <String[]>]', ['New-NetFirewallRule -DisplayName "IR-Autoriser-PAW" -Direction Inbound -RemoteAddress 10.10.1.50 -Action Allow', 'Set-NetFirewallProfile -All -DefaultInboundAction Block -DefaultOutboundAction Block']],
  'netsh': ['netsh advfirewall', 'Pare-feu Windows en ligne de commande (équivalent de New-NetFirewallRule et Set-NetFirewallProfile).', 'netsh advfirewall firewall add rule name=<nom> dir=in|out action=allow|block [remoteip=<ip>]\nnetsh advfirewall set allprofiles firewallpolicy blockinbound,blockoutbound\nnetsh advfirewall show allprofiles state', ['netsh advfirewall firewall add rule name="IR-Autoriser-PAW" dir=in action=allow remoteip=10.10.1.50', 'netsh advfirewall set allprofiles firewallpolicy blockinbound,blockoutbound']],
  'wevtutil': ['wevtutil', 'Interroge et exporte les journaux d\'événements. epl copie un journal entier (format .evtx) : c\'est la collecte de preuve de base.', 'wevtutil gli <journal>\nwevtutil qe <journal> /q:"*[System[(EventID=<id>)]]" /c:<n> /rd:true /f:text\nwevtutil epl <journal> <fichier.evtx>', ['wevtutil epl Security C:\\IR\\SRV-FICHIERS01-Security.evtx', 'wevtutil qe System /q:"*[System[(EventID=7045)]]" /c:5 /rd:true /f:text']],
  'vssadmin': ['vssadmin', 'Consulte les clichés instantanés de volume (VSS). Seules les commandes list sont disponibles ici.', 'vssadmin list shadows\nvssadmin list shadowstorage', ['vssadmin list shadows']],
  'get-smbsession': ['Get-SmbSession', 'Liste les sessions SMB ouvertes sur un serveur de fichiers (qui est connecté, depuis où).', 'Get-SmbSession [-CimSession <String>]', ['Get-SmbSession -CimSession SRV-FICHIERS01']],
  'get-nettcpconnection': ['Get-NetTCPConnection', 'Liste les connexions TCP et le processus propriétaire.', 'Get-NetTCPConnection [-State <String>] [-LocalPort <UInt16>] [-CimSession <String>]', ['Get-NetTCPConnection -State Established']],
  'get-scheduledtask': ['Get-ScheduledTask', 'Liste les tâches planifiées. Désactive (Disable-ScheduledTask) une tâche malveillante au lieu de la supprimer : elle reste une preuve.', 'Get-ScheduledTask [[-TaskName] <String>] [-TaskPath <String>] [-CimSession <String>]', ['Get-ScheduledTask -TaskPath "\\Microsoft\\Windows\\Maintenance\\"', 'Disable-ScheduledTask -TaskPath "\\Microsoft\\Windows\\Maintenance\\" -TaskName SysHealthCheck']],
  'get-mpthreatdetection': ['Get-MpThreatDetection', 'Historique des détections de Microsoft Defender Antivirus sur l\'ordinateur. Voir aussi Get-MpComputerStatus et Get-MpPreference (exclusions).', 'Get-MpThreatDetection [-CimSession <String>]', ['Get-MpThreatDetection -CimSession SRV-MAINT01', 'Get-MpPreference | Select-Object ExclusionPath']],
  'revoke-mgusersigninsession': ['Revoke-MgUserSignInSession', 'Révoque les jetons d\'actualisation et les sessions Entra ID d\'un utilisateur (module Microsoft Graph). Nécessite Connect-MgGraph.', 'Revoke-MgUserSignInSession -UserId <String>', ['Connect-MgGraph -Scopes "User.RevokeSessions.All"', 'Revoke-MgUserSignInSession -UserId svc-technalp@aurora-sport.fr']],
  'ssh': ['ssh', 'Client OpenSSH de Windows : pare-feu PA-3410 (admin@fw-aurora.aurora.local) et NAS de sauvegarde (admin@NAS-SAUV01).', 'ssh <utilisateur>@<hôte>', ['ssh admin@fw-aurora.aurora.local', 'show global-protect-gateway current-user', 'exit']],
  'add-adgroupmember': ['Add-ADGroupMember', 'Ajoute des membres à un groupe Active Directory.', 'Add-ADGroupMember [-Identity] <ADGroup> [-Members] <ADPrincipal[]>', ['Add-ADGroupMember -Identity "Protected Users" -Members adm-thomas']],
  'set-aduser': ['Set-ADUser', 'Modifie un utilisateur Active Directory.', 'Set-ADUser [-Identity] <ADUser> [-LogonWorkstations <String>] [-ServicePrincipalNames <Hashtable>] [-ChangePasswordAtLogon <Boolean>]', ['Set-ADUser -Identity adm-thomas -LogonWorkstations "PAW-THOMAS,DC01,DC02,SRV-ADM01"', 'Set-ADUser -Identity svc-sql -ServicePrincipalNames @{Remove="MSSQLSvc/SRV-ERP01.aurora.local:1433"}']],
  'new-adserviceaccount': ['New-ADServiceAccount', 'Crée un compte de service géré de groupe (gMSA). Prérequis : une clé racine KDS (Add-KdsRootKey).', 'New-ADServiceAccount [-Name] <String> -DNSHostName <String> -PrincipalsAllowedToRetrieveManagedPassword <ADPrincipal[]>', ['Add-KdsRootKey -EffectiveImmediately', 'New-ADServiceAccount -Name gmsa-sqlerp -DNSHostName gmsa-sqlerp.aurora.local -PrincipalsAllowedToRetrieveManagedPassword "SRV-ERP01$"']],
  'get-gpinheritance': ['Get-GPInheritance', 'Affiche les GPO liées à une OU et celles dont elle hérite.', 'Get-GPInheritance [-Target] <String>', ['Get-GPInheritance -Target "OU=Serveurs,OU=Aurora,DC=aurora,DC=local"']],
  'new-gplink': ['New-GPLink', 'Lie une GPO à une OU (Remove-GPLink supprime le lien). Voir aussi New-GPO et Set-GPRegistryValue.', 'New-GPLink [-Name] <String> [-Target] <String>\nRemove-GPLink [-Name] <String> [-Target] <String>', ['New-GPO -Name "GPO-LAPS-Serveurs"', 'Set-GPRegistryValue -Name "GPO-LAPS-Serveurs" -Key "HKLM\\Software\\Microsoft\\Policies\\LAPS" -ValueName "BackupDirectory" -Type DWord -Value 2', 'New-GPLink -Name "GPO-LAPS-Serveurs" -Target "OU=Serveurs,OU=Aurora,DC=aurora,DC=local"']],
  'dsacls': ['dsacls', 'Affiche et modifie les autorisations (ACL) d\'un objet de l\'annuaire. /R retire toutes les entrées d\'un compte, /G accorde un droit, /I:S l\'applique aux sous-objets.', 'dsacls <DN> [/R <compte>] [/I:S /G "<compte>:CA;Reset Password;user"]', ['dsacls "DC=aurora,DC=local" /R "AURORA\\Support-N1"', 'dsacls "OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local" /I:S /G "AURORA\\Support-N1:CA;Reset Password;user"']],
  'set-adobject': ['Set-ADObject', 'Modifie les attributs d\'un objet AD (par exemple un modèle de certificat). msPKI-Certificate-Name-Flag : bit 1 = « le demandeur fournit le nom ». msPKI-Enrollment-Flag : bit 2 = « approbation d\'un gestionnaire requise ».', 'Get-ADObject [-Identity] <DN> -Properties <String[]>\nSet-ADObject [-Identity] <DN> -Replace <Hashtable>', ['Get-ADObject -Identity "CN=Aurora-Utilisateur-Auth,CN=Certificate Templates,CN=Public Key Services,CN=Services,CN=Configuration,DC=aurora,DC=local" -Properties msPKI-Certificate-Name-Flag, msPKI-Enrollment-Flag']],
  'register-scheduledtask': ['Register-ScheduledTask', 'Enregistre une tâche planifiée (ici : la seconde réinitialisation de krbtgt, au moins 10 heures après la première).', 'Register-ScheduledTask [-TaskName] <String> -Trigger <CimInstance> -Action <CimInstance>', ['Register-ScheduledTask -TaskName "IR-krbtgt-reset-2" -Trigger (New-ScheduledTaskTrigger -Once -At "21/11/2026 15:00") -Action (New-ScheduledTaskAction -Execute "powershell.exe" -Argument "-File C:\\IR\\Reset-Krbtgt.ps1")']],
  'remove-computer': ['Remove-Computer', 'Sort l\'ordinateur du domaine (groupe de travail). Pour le serveur de sauvegarde : il ne doit plus dépendre de l\'AD qu\'il protège.', 'Remove-Computer -WorkgroupName <String> [-Force]', ['Enter-PSSession -ComputerName SRV-BACKUP01', 'Remove-Computer -WorkgroupName SAUVEGARDE -Force']],
  'rempart': ['rempart', 'CLI de la console Rempart Backup, installée sur SRV-BACKUP01. Tape « rempart help » sur ce serveur.', 'rempart <objet> <action> [--options]', ['Enter-PSSession -ComputerName SRV-BACKUP01', 'rempart point list --vm DC01 --repo REPO-OBJ01']],
  'start-sleep': ['Start-Sleep', 'Attend un certain temps. Pendant le boss, le temps simulé avance d\'autant.', 'Start-Sleep [-Seconds] <Int32>', ['Start-Sleep -Seconds 300']],
  'add-content': ['Add-Content', 'Ajoute une ligne à un fichier. La main courante de la cellule de crise est C:\\IR\\main-courante.txt.', 'Add-Content [-Path] <String> [-Value] <Object[]>', ['Add-Content -Path C:\\IR\\main-courante.txt -Value "Cellule de crise déclenchée"']],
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
  return { L, name, mode: 'exec', pending: null, noHelpKey: true, host: null, shell: null, mg: false };
}
const prompt = S => S && S.shell ? (S.shell.kind === 'panos' ? 'admin@PA-3410> ' : `${S.shell.user}@${S.shell.host}:~$ `) : S && S.host ? `[${S.host}]: PS C:\\Users\\adm-quentin\\Documents> ` : 'PS C:\\Users\\adm-quentin> ';
function exec(S, line) {
  const L = S.L; const raw = String(line);
  if (S.pending) { const p = S.pending; S.pending = null; const ans = raw.trim().toUpperCase(); if (ans === '' || ans === 'O' || ans === 'T') return p.yes(); return { out: '' }; }
  const t = raw.trim(); if (!t) return { out: '' };
  L.ps.hist.push(t); if (L.ps.hist.length > 300) L.ps.hist.shift();
  try { if (S.shell) return S.shell.kind === 'panos' ? panos(S, t) : linux(S, t); const rc = rawCmd(S, t); if (rc) return rc; return run(S, t); } catch (e) { if (e instanceof PSErr) return { out: e.message, err: true }; console.error(e); return { out: 'Erreur interne du simulateur : ' + e.message, err: true }; }
}
function run(S, line) {
  const L = S.L; const stages = splitPipes(line);
  if (/^\s*\||\|\s*(\||$)/.test(line.replace(/(["'])(?:(?!\1).)*\1/g, '""'))) throw new PSErr(`Au caractère Ligne:1 : ${line.length + 1}\n+ ${line}\nUn élément de canal vide n'est pas autorisé.\n    + CategoryInfo          : ParserError: (:) [], ParentContainsErrorRecordException\n    + FullyQualifiedErrorId : EmptyPipeElement`);
  let objs = null, view = 'list', cols = null, out = '', src = null, warn = '';
  for (let si = 0; si < stages.length; si++) {
    const toks = tokens(stages[si]); if (!toks.length) continue;
    let name = toks[0].v; const lname = ALIASES[name.toLowerCase()] || name.toLowerCase(); const a = args(toks.slice(1));
    const first = si === 0;
    if (!first && !['select-object', 'format-table', 'format-list', 'measure-object', 'where-object', 'disable-adaccount', 'remove-adgroupmember', 'export-csv', 'stop-process', 'disable-scheduledtask'].includes(lname)) throw new PSErr(errBlock(name, line, 'L\'objet d\'entrée ne peut être lié à aucun paramètre de la commande.', 'InvalidArgument: (:) [], ParameterBindingException', 'InputObjectNotBound'));
    switch (lname) {
      case 'clear-host': return { out: '', clear: true };
      case 'whoami': return { out: 'aurora\\adm-quentin' };
      case 'hostname': return { out: 'PAW-QUENTIN' };
      case 'get-date': { const d = new Date(L.now); return { out: `\n${LONGDAY[d.getUTCDay()]} ${d.getUTCDate()} ${LONGMON[d.getUTCMonth()]} ${d.getUTCFullYear()} ${RW.util.hms(L.now)}\n` }; }
      case 'import-module': return { out: '' };
      case 'get-history': return { out: fmtTable(L.ps.hist.slice(-20).map((c, i) => ({ Id: i + 1, CommandLine: c }))) };
      case 'get-command': { const mod = P(a, 'module'); const list = CMDS.filter(c => !mod || SRCMOD(c).toLowerCase() === String(mod).toLowerCase()).filter(c => /-/.test(c)).sort(); return { out: '\n' + fmtTable(list.map(c => ({ CommandType: 'Cmdlet', Name: c, Version: /-AD/.test(c) ? '1.0.1.0' : '3.1.0.0', Source: SRCMOD(c) }))) + '\n' }; }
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
        const comp = P(a, 'computername') || S.host; if (comp && !RW.dev(L, String(comp).toUpperCase())) throw new PSErr(`Get-WinEvent : Le serveur RPC n'est pas disponible (« ${comp} »).`);
        const d = comp && RW.dev(L, String(comp).toUpperCase()); if (d && (d.off || d.isolated === 'full')) throw new PSErr(`Get-WinEvent : Le serveur RPC n'est pas disponible. ${d.off ? '(appareil éteint)' : '(appareil isolé du réseau : utilise la console EDR, qui reste connectée)'}`);
        if (d && RW.host(L, d.id).block && !RW.pawAllowed(L, d.id)) throw new PSErr('Get-WinEvent : Le serveur RPC n\'est pas disponible. (pare-feu Windows de l\'hôte : tout est bloqué)');
        src = { cmd: 'get-winevent', host: d ? d.id : PAW, log: String(filt.logname).toLowerCase() };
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
        const st = { objs, first, src }; const r = extCmd(S, lname, name, a, toks, line, st);
        if (r) { if (st.warn) warn = st.warn; if (r.ret) return r.ret; objs = r.objs; view = r.view || view; cols = null; if (r.src) src = r.src; break; }
        if (/^(net|nltest|rundll32|mimikatz|psexec|procdump)/i.test(name)) throw new PSErr(`[Simulation] Cette console est réservée à la réponse à incident : « ${name} » n'y est pas disponible.`);
        throw new PSErr(errBlock(name, line, `Le terme «${name}» n'est pas reconnu comme nom d'applet de commande, fonction, fichier de script ou programme exécutable. Vérifiez l'orthographe du nom, ou si un chemin d'accès existe, vérifiez que le chemin d'accès est correct et réessayez.`, `ObjectNotFound: (${name}:String) [], CommandNotFoundException`, 'CommandNotFoundException'));
      }
    }
  }
  if (!objs) return { out };
  if (!objs.length) return { out: warn };
  if (warn) return { out: warn + '\n' + (view === 'table' ? '\n' + fmtTable(objs, cols) + '\n' : '\n' + fmtList(objs) + '\n'), err: false };
  if (view === 'events') return { out: `\n\n   ProviderName: ${objs[0].ProviderName}\n\n${fmtTable(objs, ['TimeCreated', 'Id', 'LevelDisplayName', 'Message'])}\n` };
  if (view === 'table') return { out: '\n' + fmtTable(objs, cols) + '\n' };
  return { out: '\n\n' + fmtList(objs) + '\n' };
}
// ===================================================================== hôtes Windows : sessions à distance, processus, services, pare-feu
const PAW = 'PAW-QUENTIN';
const remoteErr = (cmd, line, host, why, fq = 'WinRMOperationTimeout,PSSessionStateBroken') => new PSErr(errBlock(cmd, line, `La connexion au serveur distant ${host} a échoué avec le message d'erreur suivant : ${why}`, `OpenError: (${host}:String) [${cmd}], PSRemotingTransportException`, fq));
function reach(L, cmd, line, id) {
  id = String(id || PAW).toUpperCase().replace(/\.AURORA\.LOCAL$/, '');
  if (id === PAW || id === 'LOCALHOST' || id === '.') return RW.dev(L, PAW);
  const d = RW.dev(L, id);
  if (!d) throw remoteErr(cmd, line, id, 'Le client WinRM ne peut pas traiter la demande, car le nom du serveur ne peut pas être résolu.', 'ComputerNotFound,PSSessionOpenFailed');
  if (/Linux/.test(d.os)) throw remoteErr(cmd, line, id, 'Le client WinRM n\'a reçu aucune réponse (WinRM n\'existe pas sur cette appliance Linux : utilise ssh).', 'CannotConnect,PSSessionOpenFailed');
  if (d.off) throw remoteErr(cmd, line, id, 'Le client WinRM ne peut pas traiter la demande. L\'ordinateur ne répond pas (il est éteint).', 'CannotConnect,PSSessionOpenFailed');
  if (d.isolated === 'full') throw remoteErr(cmd, line, id, 'Le délai d\'attente de l\'opération WS-Management a expiré. (L\'appareil est isolé par l\'EDR : seule la console Vigie XDR lui parle encore.)', 'WinRMOperationTimeout,PSSessionOpenFailed');
  if (RW.host(L, d.id).block && !RW.pawAllowed(L, d.id)) throw remoteErr(cmd, line, id, 'Le délai d\'attente de l\'opération WS-Management a expiré. (Pare-feu Windows de l\'hôte : tout est bloqué et aucune règle n\'autorise ton poste 10.10.1.50.)', 'WinRMOperationTimeout,PSSessionOpenFailed');
  return d;
}
const tgt = (S, a) => String(P(a, 'computername', 'cimsession') || S.host || PAW).toUpperCase().replace(/\.AURORA\.LOCAL$/, '');
const SYSPROC = [['Idle', 0], ['System', 4], ['smss', 412], ['csrss', 588], ['wininit', 664], ['services', 736], ['lsass', 752], ['svchost', 896], ['svchost', 1012], ['svchost', 1188], ['spoolsv', 2240], ['MsMpEng', 2964], ['MsSense', 3180], ['wsmprovhost', 4412]];
const CRIT = ['idle', 'system', 'smss', 'csrss', 'wininit', 'services', 'lsass'], PROT = ['msmpeng', 'mssense'];
function procList(L, id) {
  const h = RW.host(L, id), d = RW.dev(L, id); const out = SYSPROC.map(([n, pid]) => ({ n, pid }));
  if (id === 'SRV-FICHIERS01') { const s = RW.svcState(L, id, 'xQvT7Lk'); if (s.status === 'Running') out.push({ n: 'xQvT7Lk', pid: 6120 }); if (d.state === 'encrypting') out.push({ n: 'lockd', pid: 7344 + h.respawn * 112 }); }
  if (id === 'SRV-ADM01') out.push({ n: 'svchealth', pid: 5236 });
  if (id === 'SRV-MAINT01') out.push({ n: 'explorer', pid: 5520 }, { n: 'rdpclip', pid: 5876 });
  if (id === 'SRV-BACKUP01') out.push({ n: 'Rempart.Backup.Service', pid: 3712 });
  return out.filter(p => !h.stopped.includes(p.n.toLowerCase()) || p.n === 'lockd').sort((a, b) => a.n.toLowerCase() < b.n.toLowerCase() ? -1 : 1);
}
const procObj = p => { const k = hash(p.n + p.pid); return { Handles: p.pid < 5 ? (p.pid ? 3120 : 0) : 90 + k % 1900, 'NPM(K)': p.pid ? 7 + k % 41 : 0, 'PM(K)': p.pid ? 1200 + k % 98000 : 60, 'WS(K)': p.pid ? 4800 + (k >>> 3) % 160000 : 8, 'CPU(s)': p.pid ? ((k >>> 5) % 90000 / 100).toFixed(2).replace('.', ',') : '', Id: p.pid, SI: p.pid < 600 || /svchost|services|lsass|wininit|MsMpEng|MsSense|spoolsv|xQvT7Lk|lockd|Rempart/.test(p.n) ? 0 : 2, ProcessName: p.n }; };
function svcList(L, id) {
  const base = [['Running', 'EventLog', 'Journal d\'événements Windows'], ['Running', 'LanmanServer', 'Serveur'], ['Running', 'Sense', 'Service Windows Defender Advanced Threat Protection'], ['Running', 'WinDefend', 'Service Antivirus Microsoft Defender'], ['Running', 'WinRM', 'Gestion à distance de Windows (Gestion WSM)'], ['Stopped', 'RemoteRegistry', 'Registre à distance'], ['Running', 'TermService', 'Services Bureau à distance']];
  const out = base.map(([Status, Name, DisplayName]) => ({ Status, Name, DisplayName, StartType: Status === 'Running' ? 'Automatic' : 'Disabled' }));
  if (id === 'SRV-FICHIERS01') { const s = RW.svcState(L, id, 'xQvT7Lk'); out.push({ Status: s.status, Name: 'xQvT7Lk', DisplayName: 'xQvT7Lk', StartType: s.startup }); }
  if (id === 'SRV-BACKUP01') out.push({ Status: 'Running', Name: 'RempartBackupSvc', DisplayName: 'Rempart Backup Service', StartType: 'Automatic' });
  return out.sort((a, b) => a.Name.toLowerCase() < b.Name.toLowerCase() ? -1 : 1);
}
function taskList(L, id) {
  const h = RW.host(L, id); const t = [['\\Microsoft\\Windows\\Defrag\\', 'ScheduledDefrag'], ['\\Microsoft\\Windows\\WindowsUpdate\\', 'Scheduled Start'], ['\\Microsoft\\Windows\\Windows Defender\\', 'Windows Defender Scheduled Scan']];
  if (id === 'SRV-ADM01') t.push(['\\Microsoft\\Windows\\Maintenance\\', 'SysHealthCheck']);
  const out = t.map(([TaskPath, TaskName]) => ({ TaskPath, TaskName, State: h.tasksOff.includes(TaskName) ? 'Disabled' : 'Ready' }));
  if (id === PAW && L.krb.scheduled) out.unshift({ TaskPath: '\\', TaskName: L.ps.krbTask || 'IR-krbtgt-reset-2', State: 'Ready' });
  return out;
}
const ipOf = (L, id) => (RW.dev(L, id) || {}).ip || '10.10.1.50';
function tcpList(L, S, id) {
  const h = RW.host(L, id), ip = ipOf(L, id), rows = [];
  const R = (la, lp, ra, rp, st, op) => rows.push({ LocalAddress: la, LocalPort: lp, RemoteAddress: ra, RemotePort: rp, State: st, AppliedSetting: st === 'Listen' ? '' : la === '0.0.0.0' ? '' : 'Datacenter', OwningProcess: op });
  for (const [p, op] of [[135, 1012], [445, 4], [3389, 1188], [5985, 4]]) R('0.0.0.0', p, '0.0.0.0', 0, 'Listen', op);
  if (S.host === id) R(ip, 5985, '10.10.1.50', 50211, 'Established', 4);
  R(ip, 50433, '20.190.159.2', 443, 'Established', 3180);
  const iso = h.block || RW.dev(L, id).isolated;
  if (id === 'SRV-FICHIERS01' && RW.acc(L, 'svc-sauvegarde2').enabled && !iso) R(ip, 445, '10.10.1.20', 51877, 'Established', 4);
  if (id === 'SRV-ADM01' && RW.foothold(L).vpn && !iso && !RW.host(L, 'SRV-MAINT01').block) R(ip, 3389, '10.10.20.15', 50122, 'Established', 1188);
  if (id === 'SRV-MAINT01' && L.gpUsers.some(u => u.user === 'svc-technalp') && !iso) R(ip, 3389, '10.10.250.23', 61504, 'Established', 1188);
  if (id === 'SRV-BACKUP01') R(ip, 49812, '10.10.30.8', 445, (L.nas.blocked.includes('10.10.30.5') ? 'SynSent' : 'Established'), 3712);
  return rows;
}
function smbList(L, id) {
  const h = RW.host(L, id), out = [];
  if (id === 'SRV-FICHIERS01' && RW.acc(L, 'svc-sauvegarde2').enabled && !h.block && !RW.dev(L, id).isolated) out.push({ SessionId: '1700851' + (RW.host(L, id).respawn || 2) + '45', ClientComputerName: '10.10.1.20', ClientUserName: 'AURORA\\svc-sauvegarde2', NumOpens: 37 });
  return out;
}
function localAdmins(L, id) {
  const d = RW.dev(L, id), h = RW.host(L, id), out = [{ ObjectClass: 'Utilisateur', Name: id + '\\Administrateur', PrincipalSource: 'Local' }, { ObjectClass: 'Groupe', Name: 'AURORA\\Admins du domaine', PrincipalSource: 'ActiveDirectory' }];
  if (d.tier === 1 && (L.ad.links[RW.OUSRV] || []).includes('GPO-Serveurs-AdminsLocaux')) out.push({ ObjectClass: 'Groupe', Name: 'AURORA\\Utilisateurs du domaine', PrincipalSource: 'ActiveDirectory' });
  if (id === 'SRV-MAINT01' && !h.admRm.includes('aurora\\gp-prestataires')) out.push({ ObjectClass: 'Groupe', Name: 'AURORA\\GP-Prestataires', PrincipalSource: 'ActiveDirectory' });
  return out;
}
const OK_HOSTS_FW = ['Domaine', 'Privé', 'Public'];
const gpoObj = (L, n) => ({ DisplayName: n, DomainName: RW.AD, Owner: 'AURORA\\Admins du domaine', Id: guid('gpo' + n), GpoStatus: 'AllSettingsEnabled', Description: '', CreationTime: frDate(L.now), ModificationTime: frDate(L.now), UserVersion: 'AD Version: 0, SysVol Version: 0', ComputerVersion: `AD Version: ${Object.keys((L.ad.gpos[n] || { reg: {} }).reg).length}, SysVol Version: ${Object.keys((L.ad.gpos[n] || { reg: {} }).reg).length}`, WmiFilter: '' });
const TPLDN = 'CN=Aurora-Utilisateur-Auth,CN=Certificate Templates,CN=Public Key Services,CN=Services,CN=Configuration,DC=aurora,DC=local';
const ouName = dn => (/^(?:OU|CN|DC)=([^,]+)/i.exec(dn) || [])[1] || dn;
// table de hachage à clés éventuellement entre guillemets : @{"msPKI-Enrollment-Flag"=2; Remove="x"}
const hashtable2 = s => { const o = {}; const body = String(s).replace(/^@\{/, '').replace(/\}$/, ''); for (const part of body.split(';')) { const m = /^\s*["']?([\w-]+)["']?\s*=\s*(.+?)\s*$/.exec(part); if (m) o[m[1].toLowerCase()] = m[2].replace(/^["']|["']$/g, ''); } return o; };
const CRISKEYS = [['cellule', /cellule de crise/i], ['anssi', /ANSSI|CERT-FR/i], ['plainte', /plainte/i], ['cnil', /CNIL/i], ['assureur', /assureur/i], ['negocier', /(contact\w*|écri\w*|répond\w*).{0,40}attaquant|négoci/i], ['rassurer', /aucune donnée (n'a été|n’a été)? ?volée|incident technique/i]];
const KINDS = { 'get-process': 'proc', 'get-nettcpconnection': 'net', 'get-scheduledtask': 'tasks', 'get-service': 'svc', 'get-smbsession': 'smb', 'get-winevent': 'events' };

function extCmd(S, lname, name, a, toks, line, st) {
  const L = S.L; const host = tgt(S, a);
  switch (lname) {
    case 'enter-pssession': {
      const c = P(a, 'computername') || a.pos[0]; if (!c) throw new PSErr('Enter-PSSession : Paramètre manquant : -ComputerName.');
      if (S.host) throw new PSErr(errBlock(name, line, 'Impossible d\'ouvrir une session à distance imbriquée depuis une session à distance. Quitte d\'abord la session (Exit-PSSession).', 'InvalidArgument: (:) [Enter-PSSession], ArgumentException', 'RemoteHostDoesNotSupportPushRunspace'));
      const d = reach(L, name, line, c); if (d.id === PAW) return { ret: { out: '' } };
      S.host = d.id; return { ret: { out: '' } };
    }
    case 'exit-pssession': case 'exit': { if (S.host) S.host = null; return { ret: { out: '' } }; }
    case 'get-process': {
      const d = reach(L, name, line, host); let ps = procList(L, d.id).map(procObj); const n = P(a, 'name') || a.pos[0];
      if (n) { const want = [].concat(n).map(x => String(x).toLowerCase().replace(/\.exe$/, '')); const miss = want.filter(w => !ps.some(p => p.ProcessName.toLowerCase() === w)); ps = ps.filter(p => want.includes(p.ProcessName.toLowerCase())); if (miss.length) { const err = errBlock('Get-Process', line, `Impossible de trouver un processus nommé « ${miss[0]} ». Vérifiez le nom du processus et appelez de nouveau l'applet de commande.`, `ObjectNotFound: (${miss[0]}:String) [Get-Process], ProcessCommandException`, 'NoProcessFoundForGivenName,Microsoft.PowerShell.Commands.GetProcessCommand'); if (!ps.length) throw new PSErr(err); st.warn = err; } }
      return { objs: ps, view: 'table', src: { cmd: lname, host: d.id } };
    }
    case 'stop-process': {
      const d = reach(L, name, line, S.host || PAW); let names = [].concat(P(a, 'name') || []).map(String); const pid = P(a, 'id');
      if (!st.first && st.objs) names = st.objs.map(o => o.ProcessName);
      const list = procList(L, d.id);
      if (pid !== undefined) { const p = list.find(x => String(x.pid) === String(pid)); if (!p) throw new PSErr(errBlock(name, line, `Impossible de trouver un processus ayant l'identificateur ${pid}. Vérifiez l'identificateur du processus et appelez de nouveau l'applet de commande.`, `ObjectNotFound: (${pid}:Int32) [Stop-Process], ProcessCommandException`, 'NoProcessFoundForGivenId,Microsoft.PowerShell.Commands.StopProcessCommand')); names = [p.n]; }
      if (!names.length) throw new PSErr('Stop-Process : Paramètre manquant : -Name ou -Id.');
      for (const n0 of names) {
        const n = n0.toLowerCase().replace(/\.exe$/, ''); const p = list.find(x => x.n.toLowerCase() === n);
        if (!p) throw new PSErr(errBlock(name, line, `Impossible de trouver un processus nommé « ${n0} ». Vérifiez le nom du processus et appelez de nouveau l'applet de commande.`, `ObjectNotFound: (${n0}:String) [Stop-Process], ProcessCommandException`, 'NoProcessFoundForGivenName,Microsoft.PowerShell.Commands.StopProcessCommand'));
        if (CRIT.includes(n)) throw new PSErr(`[Simulation] ${p.n} est un processus critique de Windows : l'arrêter provoque un arrêt immédiat du serveur (écran bleu), donc la perte de la mémoire vive. Refusé.`);
        if (PROT.includes(n)) throw new PSErr(errBlock(name, line, `Impossible d'arrêter le processus « ${p.n} (${p.pid}) » en raison de l'erreur suivante : Accès refusé`, `CloseError: (System.Diagnostics.Process (${p.n}):Process) [Stop-Process], ProcessCommandException`, 'CouldNotStopProcess,Microsoft.PowerShell.Commands.StopProcessCommand'));
        RW.act(L, 'proc.stop', { id: d.id, name: p.n });
      }
      return { ret: { out: '' } };
    }
    case 'get-service': {
      const d = reach(L, name, line, host); let sv = svcList(L, d.id); const n = P(a, 'name') || a.pos[0];
      if (n) { sv = sv.filter(s => s.Name.toLowerCase() === String(n).toLowerCase()); if (!sv.length) throw new PSErr(errBlock(name, line, `Impossible de trouver un service assorti du nom de service « ${n} ».`, `ObjectNotFound: (${n}:String) [Get-Service], ServiceCommandException`, 'NoServiceFoundForGivenName,Microsoft.PowerShell.Commands.GetServiceCommand')); }
      return { objs: sv.map(s => ({ Status: s.Status, Name: s.Name, DisplayName: s.DisplayName })), view: 'table', src: { cmd: lname, host: d.id } };
    }
    case 'stop-service': case 'set-service': {
      const d = reach(L, name, line, S.host || PAW); const n = String(P(a, 'name') || a.pos[0] || ''); if (!n) throw new PSErr(`${name} : Paramètre manquant : -Name.`);
      const s = svcList(L, d.id).find(x => x.Name.toLowerCase() === n.toLowerCase()); if (!s) throw new PSErr(errBlock(name, line, `Impossible de trouver un service assorti du nom de service « ${n} ».`, `ObjectNotFound: (${n}:String) [${name}], ServiceCommandException`, 'NoServiceFoundForGivenName'));
      if (/^(sense|windefend|eventlog|winrm)$/i.test(s.Name)) throw new PSErr(errBlock(name, line, `Le service « ${s.DisplayName} (${s.Name}) » ne peut pas être ${lname === 'stop-service' ? 'arrêté' : 'configuré'} en raison de l'erreur suivante : Impossible d'ouvrir le service ${s.Name} sur l'ordinateur « . ».`, `CloseError: (System.ServiceProcess.ServiceController:ServiceController) [${name}], ServiceCommandException`, 'CouldNotStopService'));
      if (!/^xqvt7lk$/i.test(s.Name)) return { ret: { out: '[Simulation] Service de production : laissé tel quel.' } };
      if (lname === 'stop-service') { RW.act(L, 'svc.stop', { id: d.id, name: s.Name }); return { ret: { out: `AVERTISSEMENT : En attente de l'arrêt du service « ${s.Name} (${s.Name}) »...` } }; }
      const stt = P(a, 'startuptype'); if (!stt) return { ret: { out: '' } };
      const v = ['Disabled', 'Manual', 'Automatic'].find(x => x.toLowerCase() === String(stt).toLowerCase()); if (!v) throw new PSErr(errBlock(name, line, `Impossible de lier le paramètre « StartupType ». Impossible de convertir la valeur « ${stt} » en type « System.ServiceProcess.ServiceStartMode ».`, 'InvalidArgument: (:) [Set-Service], ParameterBindingException', 'CannotConvertArgumentNoMessage'));
      RW.act(L, 'svc.set', { id: d.id, name: s.Name, startup: v }); return { ret: { out: '' } };
    }
    case 'get-scheduledtask': {
      const d = reach(L, name, line, host); let t = taskList(L, d.id); const n = P(a, 'taskname') || a.pos[0], p = P(a, 'taskpath');
      if (n) t = t.filter(x => x.TaskName.toLowerCase() === String(n).toLowerCase()); if (p) t = t.filter(x => x.TaskPath.toLowerCase() === String(p).toLowerCase());
      if (!t.length) throw new PSErr(errBlock(name, line, `Aucune ressource MSFT_ScheduledTask trouvée avec la propriété « TaskName » égale à « ${n || p} ». Vérifiez la valeur de la propriété et réessayez.`, `ObjectNotFound: (${n || p}:String) [Get-ScheduledTask], CimJobException`, 'CmdletizationQuery_NotFound_TaskName,Get-ScheduledTask'));
      return { objs: t, view: 'table', src: { cmd: lname, host: d.id } };
    }
    case 'disable-scheduledtask': {
      const d = reach(L, name, line, host); const n = P(a, 'taskname') || a.pos[0] || (st.objs && st.objs[0] && st.objs[0].TaskName);
      const t = taskList(L, d.id).find(x => x.TaskName.toLowerCase() === String(n || '').toLowerCase());
      if (!t) throw new PSErr(errBlock(name, line, `Le fichier spécifié est introuvable.`, `ObjectNotFound: (PS_ScheduledTask:Root/Microsoft/...S_ScheduledTask) [Disable-ScheduledTask], CimException`, 'HRESULT 0x80070002,Disable-ScheduledTask'));
      RW.act(L, 'task.disable', { id: d.id, name: t.TaskName });
      return { objs: [{ TaskPath: t.TaskPath, TaskName: t.TaskName, State: 'Disabled' }], view: 'table' };
    }
    case 'register-scheduledtask': {
      const tn = String(P(a, 'taskname') || a.pos[0] || ''); if (!tn) throw new PSErr('Register-ScheduledTask : Paramètre manquant : -TaskName.');
      const m = /-At\s+["']?(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})/i.exec(line); if (!m) throw new PSErr('Register-ScheduledTask : précise le déclencheur, ex. -Trigger (New-ScheduledTaskTrigger -Once -At "21/11/2026 15:00").');
      const at = Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4], +m[5]);
      if (/krbtgt/i.test(line)) {
        if (!L.krb.resets.length) throw new PSErr('[Simulation] La tâche lancerait la seconde réinitialisation de krbtgt, mais aucune première réinitialisation n\'a encore été faite.');
        RW.act(L, 'krbtgt.schedule', { at }); L.ps.krbTask = tn;
        const gap = at - L.krb.resets[L.krb.resets.length - 1];
        return { ret: { out: `\nTaskPath                                       TaskName                          State\n--------                                       --------                          -----\n\\                                              ${tn.padEnd(33)} Ready\n${gap < 10 * H ? '\n[Simulation] Attention : moins de 10 heures après la première réinitialisation. Des tickets émis avant elle seraient encore valides : risque de pannes Kerberos dans tout le domaine.' : ''}` } };
      }
      return { ret: { out: `\nTaskPath                                       TaskName                          State\n--------                                       --------                          -----\n\\                                              ${tn.padEnd(33)} Ready\n` } };
    }
    case 'get-smbsession': { const d = reach(L, name, line, host); return { objs: smbList(L, d.id), view: 'table', src: { cmd: lname, host: d.id } }; }
    case 'close-smbsession': { reach(L, name, line, host); return { ret: { out: '' } }; }
    case 'get-nettcpconnection': {
      const d = reach(L, name, line, host); let r = tcpList(L, S, d.id); const stt = P(a, 'state'); if (stt) r = r.filter(x => x.State.toLowerCase() === String(stt).toLowerCase());
      const lp = P(a, 'localport'); if (lp) r = r.filter(x => String(x.LocalPort) === String(lp));
      return { objs: r, view: 'table', src: { cmd: lname, host: d.id } };
    }
    case 'get-mpcomputerstatus': {
      const d = reach(L, name, line, host); return { objs: [{ AMRunningMode: 'Normal', AMServiceEnabled: 'True', AntivirusEnabled: 'True', AntivirusSignatureLastUpdated: frDate(L.now - 5 * H), BehaviorMonitorEnabled: 'True', IsTamperProtected: L.settings.tamper ? 'True' : 'False', OnAccessProtectionEnabled: 'True', RealTimeProtectionEnabled: 'True', ComputerID: guid(d.id) }], view: 'list' };
    }
    case 'get-mppreference': {
      const d = reach(L, name, line, host); const ex = d.id === 'SRV-FICHIERS01' && !RW.host(L, d.id).exclRm.includes('c:\\programdata') ? '{C:\\ProgramData}' : '';
      return { objs: [{ DisableRealtimeMonitoring: 'False', DisableBehaviorMonitoring: 'False', DisableTamperProtection: '', ExclusionExtension: '', ExclusionPath: ex, ExclusionProcess: '', MAPSReporting: '2', SubmitSamplesConsent: '1' }], view: 'list' };
    }
    case 'remove-mppreference': {
      const d = reach(L, name, line, S.host || PAW); const p = P(a, 'exclusionpath'); if (!p) throw new PSErr('Remove-MpPreference : précise -ExclusionPath <chemin>.');
      RW.act(L, 'mp.unexclude', { id: d.id, path: String(p) }); return { ret: { out: '' } };
    }
    case 'get-mpthreatdetection': {
      const d = reach(L, name, line, host);
      if (d.id !== 'SRV-MAINT01') return { ret: { out: '' } };
      return { objs: [{ ActionSuccess: 'False', AdditionalActionsBitMask: 0, AMProductVersion: '4.18.25090.3009', CleaningActionID: 0, CurrentThreatExecutionStatusID: 1, DetectionID: '{' + guid('det-lsass').toUpperCase() + '}', DetectionSourceTypeID: 2, DomainUser: 'AURORA\\svc-technalp', InitialDetectionTime: frDate(RW.util.T(10, 22, 41, 19)), LastThreatStatusChangeTime: frDate(RW.util.T(10, 22, 41, 19)), ProcessName: 'C:\\Windows\\System32\\rundll32.exe', RemediationTime: '', Resources: '{behavior:_process: C:\\Windows\\System32\\rundll32.exe, pid:4528}', ThreatID: 2147723456, ThreatStatusID: 1 }], view: 'list' };
    }
    case 'new-netfirewallrule': {
      const d = reach(L, name, line, S.host || PAW); const dn = String(P(a, 'displayname', 'name') || ''); if (!dn) throw new PSErr('New-NetFirewallRule : Paramètre manquant : -DisplayName.');
      const dir = /^out/i.test(String(P(a, 'direction') || 'Inbound')) ? 'out' : 'in'; const action = /^block/i.test(String(P(a, 'action') || 'Allow')) ? 'block' : 'allow'; const remote = [].concat(P(a, 'remoteaddress') || 'Any').join(',');
      RW.act(L, 'host.fwrule', { id: d.id, name: dn, dir, action, remote, port: String(P(a, 'localport') || 'Any') });
      return { objs: [{ Name: '{' + guid(d.id + dn) + '}', DisplayName: dn, Description: '', Group: '', Enabled: 'True', Profile: 'Any', Platform: '{}', Direction: dir === 'in' ? 'Inbound' : 'Outbound', Action: action === 'allow' ? 'Allow' : 'Block', EdgeTraversalPolicy: 'Block', PrimaryStatus: 'OK', Status: 'La règle a été analysée correctement à partir de la banque.', PolicyStoreSource: 'PersistentStore' }], view: 'list' };
    }
    case 'set-netfirewallprofile': {
      const d = reach(L, name, line, S.host || PAW); const ib = String(P(a, 'defaultinboundaction') || ''), ob = String(P(a, 'defaultoutboundaction') || '');
      if (!ib && !ob) return { ret: { out: '' } };
      if (d.id === PAW) throw new PSErr('[Simulation] Tu es sur ton propre poste d\'administration : ouvre d\'abord une session sur le serveur à isoler (Enter-PSSession -ComputerName …).');
      const on = /block/i.test(ib) && /block/i.test(ob);
      return fwApply(S, d, on);
    }
    case 'get-netfirewallprofile': {
      const d = reach(L, name, line, host); const h = RW.host(L, d.id);
      return { objs: [['Domain'], ['Private'], ['Public']].map(([n]) => ({ Name: n, Enabled: 'True', DefaultInboundAction: h.block ? 'Block' : 'NotConfigured', DefaultOutboundAction: h.block ? 'Block' : 'NotConfigured', AllowInboundRules: 'NotConfigured', LogBlocked: 'NotConfigured' })), view: 'table' };
    }
    case 'get-localgroupmember': {
      const d = reach(L, name, line, S.host || PAW); const g = String(P(a, 'group', 'name') || a.pos[0] || '');
      if (!/^administrateurs$/i.test(g)) throw new PSErr(errBlock(name, line, `Le groupe ${g || '(vide)'} est introuvable.`, `ObjectNotFound: (${g}:String) [Get-LocalGroupMember], GroupNotFoundException`, 'GroupNotFound,Microsoft.PowerShell.Commands.GetLocalGroupMemberCommand'));
      return { objs: localAdmins(L, d.id), view: 'table' };
    }
    case 'remove-localgroupmember': {
      const d = reach(L, name, line, S.host || PAW); const g = String(P(a, 'group', 'name') || a.pos[0] || ''); const m = String(P(a, 'member') || a.pos[1] || '');
      if (!/^administrateurs$/i.test(g)) throw new PSErr(errBlock(name, line, `Le groupe ${g} est introuvable.`, `ObjectNotFound: (${g}:String) [Remove-LocalGroupMember], GroupNotFoundException`, 'GroupNotFound'));
      const cur = localAdmins(L, d.id).find(x => x.Name.toLowerCase() === m.toLowerCase() || x.Name.toLowerCase().split('\\')[1] === m.toLowerCase());
      if (!cur) throw new PSErr(errBlock(name, line, `Le principal ${m} n'a pas été trouvé dans le groupe Administrateurs.`, `ObjectNotFound: (${m}:String) [Remove-LocalGroupMember], MemberNotFoundException`, 'MemberNotFound,Microsoft.PowerShell.Commands.RemoveLocalGroupMemberCommand'));
      if (/^administrateur$/i.test(cur.Name.split('\\')[1]) || /Admins du domaine/i.test(cur.Name)) throw new PSErr('[Simulation] Ce membre est nécessaire à l\'administration du serveur : laissé en place.');
      RW.act(L, 'local.rmadmin', { id: d.id, member: cur.Name });
      return { ret: { out: /Utilisateurs du domaine/i.test(cur.Name) ? '' : '' } };
    }
    case 'add-adgroupmember': {
      const g = P(a, 'identity') || a.pos[0]; const gg = L.groups.find(x => x.toLowerCase() === String(g || '').toLowerCase()); if (!gg) throw notFound(name, line, g, 'ADGroup');
      const mem = [].concat(P(a, 'members') || a.pos[1] || []); if (!mem.length) throw new PSErr('Add-ADGroupMember : Paramètre manquant : -Members.');
      for (const m of mem) { const x = RW.acc(L, m); if (!x || x.deleted) throw notFound(name, line, m, 'ADPrincipal'); RW.act(L, 'ad.addgrp', { sam: x.sam, group: gg }); }
      return { ret: { out: '' } };
    }
    case 'set-aduser': {
      const id = P(a, 'identity') || a.pos[0]; const x = RW.acc(L, id || ''); if (!x || x.deleted) throw notFound(name, line, id, 'ADUser');
      const o = { sam: x.sam }; const lw = P(a, 'logonworkstations'); if (lw !== undefined) o.logonWs = [].concat(lw).join(',');
      const spn = P(a, 'serviceprincipalnames', 'serviceprincipalname'); if (spn !== undefined) { const h = hashtable2(spn); if (h.remove) o.spnRemove = h.remove; if (h.add) o.spnAdd = h.add; if (!h.remove && !h.add) throw new PSErr('Set-ADUser : -ServicePrincipalNames attend @{Add="…"} ou @{Remove="…"}.'); if (h.remove && (!x.spn || x.spn.toLowerCase() !== h.remove.toLowerCase())) throw new PSErr(errBlock(name, line, 'La valeur spécifiée n\'existe pas pour cet attribut.', `NotSpecified: (${x.sam}:ADUser) [Set-ADUser], ADException`, 'ActiveDirectoryServer:8333,Microsoft.ActiveDirectory.Management.Commands.SetADUser')); }
      const cp = P(a, 'changepasswordatlogon'); if (cp !== undefined) o.mustChange = cp === true || /^\$?true$/i.test(String(cp));
      if (Object.keys(o).length === 1) return { ret: { out: '' } };
      RW.act(L, 'ad.set', o); return { ret: { out: '' } };
    }
    case 'add-kdsrootkey': {
      if (!P(a, 'effectiveimmediately') && !P(a, 'effectivetime')) throw new PSErr('Add-KdsRootKey : précise -EffectiveImmediately (laboratoire) ou -EffectiveTime.');
      RW.act(L, 'ad.kds', {}); return { ret: { out: `\nGuid\n----\n${guid('kds-root')}\n\n[Simulation] Clé racine KDS créée sur DC01. En production, attends sa réplication (jusqu'à 10 h) avant de créer des gMSA ailleurs.` } };
    }
    case 'new-adserviceaccount': {
      const n = String(P(a, 'name') || a.pos[0] || ''); if (!n) throw new PSErr('New-ADServiceAccount : Paramètre manquant : -Name.');
      if (!L.ad.kds) throw new PSErr(errBlock(name, line, 'Key does not exist', `NotSpecified: (CN=${n},CN=Mana...=aurora,DC=local:String) [New-ADServiceAccount], ADException`, 'ActiveDirectoryCmdlet:Microsoft.ActiveDirectory.Management.ADException,Microsoft.ActiveDirectory.Management.Commands.NewADServiceAccount'));
      RW.act(L, 'ad.gmsa', { name: n, dns: String(P(a, 'dnshostname') || n + '.' + RW.AD), hosts: [].concat(P(a, 'principalsallowedtoretrievemanagedpassword') || []) }); return { ret: { out: '' } };
    }
    case 'set-adserviceaccount': case 'get-adserviceaccount': {
      const n = String(P(a, 'identity') || a.pos[0] || ''); const g = L.ad.gmsa.find(x => x.name.toLowerCase() === n.toLowerCase().replace(/\$$/, '')); if (!g) throw notFound(name, line, n, 'ADServiceAccount');
      if (lname === 'set-adserviceaccount') { const h = hashtable2(P(a, 'serviceprincipalnames') || ''); if (!h.add && !h.remove) throw new PSErr('Set-ADServiceAccount : -ServicePrincipalNames attend @{Add="…"} ou @{Remove="…"}.'); RW.act(L, 'ad.gmsa', { name: g.name, spnAdd: h.add, spnRemove: h.remove }); return { ret: { out: '' } }; }
      return { objs: [{ DistinguishedName: `CN=${g.name},CN=Managed Service Accounts,${DCDN}`, DNSHostName: g.dns, Enabled: 'True', Name: g.name, ObjectClass: 'msDS-GroupManagedServiceAccount', SamAccountName: g.name + '$', ServicePrincipalNames: g.spn ? `{${g.spn}}` : '{}', PrincipalsAllowedToRetrieveManagedPassword: `{${g.hosts.join(', ')}}` }], view: 'list' };
    }
    case 'get-gpinheritance': {
      const t = String(P(a, 'target') || a.pos[0] || ''); const k = Object.keys(L.ad.links).find(x => x.toLowerCase() === t.toLowerCase());
      if (!k) throw new PSErr(errBlock(name, line, `Le conteneur « ${t} » est introuvable dans le domaine ${RW.AD}.`, 'ObjectNotFound: (:) [Get-GPInheritance], ArgumentException', 'GetGpInheritance,Microsoft.GroupPolicy.Commands.GetGPInheritanceCommand'));
      const own = L.ad.links[k]; const inh = own.concat(k.toLowerCase() === 'dc=aurora,dc=local' ? [] : L.ad.links['DC=aurora,DC=local']);
      return { objs: [{ Name: ouName(k).toLowerCase(), ContainerType: /^DC=/i.test(k) ? 'Domain' : 'OU', Path: k.toLowerCase(), GpoInheritanceBlocked: 'No', GpoLinks: `{${own.join(', ')}}`, InheritedGpoLinks: `{${inh.join(', ')}}` }], view: 'list' };
    }
    case 'new-gpo': { const n = String(P(a, 'name') || a.pos[0] || ''); if (!n) throw new PSErr('New-GPO : Paramètre manquant : -Name.'); if (L.ad.gpos[n]) throw new PSErr(errBlock(name, line, `Un objet GPO nommé « ${n} » existe déjà dans le domaine ${RW.AD}.`, 'ResourceExists: (:) [New-GPO], ArgumentException', 'GpoWithNameAlreadyExists,Microsoft.GroupPolicy.Commands.NewGpoCommand')); RW.act(L, 'gpo.new', { name: n }); return { objs: [gpoObj(L, n)], view: 'list' }; }
    case 'set-gpregistryvalue': {
      const n = String(P(a, 'name') || ''); if (!L.ad.gpos[n]) throw new PSErr(errBlock(name, line, `Objet de stratégie de groupe « ${n} » introuvable dans le domaine ${RW.AD}.`, 'ObjectNotFound: (:) [Set-GPRegistryValue], ArgumentException', 'GpoWithNameNotFound,Microsoft.GroupPolicy.Commands.SetGPRegistryValueCommand'));
      const key = String(P(a, 'key') || ''), vn = String(P(a, 'valuename') || ''), v = P(a, 'value'); if (!key || !vn || v === undefined) throw new PSErr('Set-GPRegistryValue : précise -Key, -ValueName, -Type et -Value.');
      if (!/^HK(LM|CU|EY_LOCAL_MACHINE)\\/i.test(key)) throw new PSErr(errBlock(name, line, `La clé « ${key} » n'est pas une clé de Registre valide. Elle doit commencer par HKLM ou HKCU.`, 'InvalidArgument', 'InvalidKey'));
      RW.act(L, 'gpo.reg', { name: n, key: key.replace(/^HKEY_LOCAL_MACHINE/i, 'HKLM'), value: vn, data: String(v) }); return { objs: [gpoObj(L, n)], view: 'list' };
    }
    case 'new-gplink': case 'remove-gplink': {
      const n = String(P(a, 'name') || a.pos[0] || ''), t = String(P(a, 'target') || a.pos[1] || ''); if (!n || !t) throw new PSErr(`${name} : précise -Name et -Target.`);
      if (!L.ad.gpos[n]) throw new PSErr(errBlock(name, line, `Objet de stratégie de groupe « ${n} » introuvable dans le domaine ${RW.AD}.`, `ObjectNotFound: (:) [${name}], ArgumentException`, 'GpoWithNameNotFound'));
      const k = Object.keys(L.ad.links).find(x => x.toLowerCase() === t.toLowerCase()) || t;
      if (lname === 'remove-gplink') { if (!(L.ad.links[k] || []).includes(n)) throw new PSErr(errBlock(name, line, `L'objet GPO « ${n} » n'est pas lié à « ${t} ».`, 'ObjectNotFound: (:) [Remove-GPLink], ArgumentException', 'GpLinkNotFound')); RW.act(L, 'gpo.unlink', { name: n, target: k }); return { ret: { out: '' } }; }
      if ((L.ad.links[k] || []).includes(n)) throw new PSErr(errBlock(name, line, `L'objet GPO « ${n} » est déjà lié à « ${t} ».`, 'ResourceExists: (:) [New-GPLink], ArgumentException', 'GpLinkExists'));
      RW.act(L, 'gpo.link', { name: n, target: k });
      return { objs: [{ GpoId: guid('gpo' + n), DisplayName: n, Enabled: 'True', Enforced: 'False', Target: k, Order: L.ad.links[k].length }], view: 'list' };
    }
    case 'set-lapsadcomputerselfpermission': {
      const ou = String(P(a, 'identity') || a.pos[0] || ''); if (!Object.keys(L.ad.links).some(x => x.toLowerCase() === ou.toLowerCase()) || !/^OU=/i.test(ou)) throw new PSErr(errBlock(name, line, `Impossible de trouver l'unité d'organisation « ${ou} ».`, 'ObjectNotFound: (:) [Set-LapsADComputerSelfPermission], ADIdentityNotFoundException', 'Microsoft.ActiveDirectory.Management.ADIdentityNotFoundException,Microsoft.Windows.LAPS.SetLapsADComputerSelfPermission'));
      RW.act(L, 'laps.perm', { ou: Object.keys(L.ad.links).find(x => x.toLowerCase() === ou.toLowerCase()) }); return { objs: [{ Name: ouName(ou), DistinguishedName: ou }], view: 'table' };
    }
    case 'get-adobject': case 'set-adobject': {
      const id = String(P(a, 'identity') || a.pos[0] || ''); if (id.toLowerCase() !== TPLDN.toLowerCase()) throw notFound(name, line, id, 'ADObject');
      const t = L.ad.tpl['Aurora-Utilisateur-Auth'];
      if (lname === 'set-adobject') { const r = P(a, 'replace'); if (!r) throw new PSErr('Set-ADObject : utilise -Replace @{"attribut"=valeur}.'); const h = hashtable2(r); const nf = h['mspki-certificate-name-flag'], ef = h['mspki-enrollment-flag']; if (nf === undefined && ef === undefined) throw new PSErr(errBlock(name, line, 'Le nom de l\'attribut n\'est pas valide pour cette classe d\'objets.', 'InvalidArgument', 'ActiveDirectoryServer:8317')); if ([nf, ef].some(v => v !== undefined && !/^-?\d+$/.test(v))) throw new PSErr(errBlock(name, line, 'La syntaxe de la valeur d\'attribut n\'est pas valide.', 'InvalidArgument', 'ActiveDirectoryServer:8311')); RW.act(L, 'tpl.set', { name: 'Aurora-Utilisateur-Auth', nameFlag: nf, enrollFlag: ef }); return { ret: { out: '' } }; }
      return { objs: [{ DistinguishedName: TPLDN, 'msPKI-Certificate-Name-Flag': t.nameFlag, 'msPKI-Enrollment-Flag': t.enrollFlag, Name: 'Aurora-Utilisateur-Auth', ObjectClass: 'pKICertificateTemplate', ObjectGUID: guid('tpl') }], view: 'list' };
    }
    case 'remove-computer': {
      const d = reach(L, name, line, S.host || PAW);
      if (d.id !== 'SRV-BACKUP01') throw new PSErr(`[Simulation] Sortir ${d.id} du domaine casserait la production. Seul le serveur de sauvegarde doit en sortir : ouvre une session sur SRV-BACKUP01.`);
      if (!L.backup.console.domainJoined) throw new PSErr(errBlock(name, line, `L'ordinateur « ${d.id} » n'est pas joint à un domaine.`, 'InvalidOperation', 'ComputerNotInDomain,Microsoft.PowerShell.Commands.RemoveComputerCommand'));
      if (!P(a, 'workgroupname')) throw new PSErr('Remove-Computer : précise -WorkgroupName (ex. SAUVEGARDE).');
      RW.act(L, 'bk.console', { patch: { domainJoined: false, authGroup: 'Comptes locaux SRV-BACKUP01' } });
      return { ret: { out: `AVERTISSEMENT : Les modifications seront prises en compte après le redémarrage de l'ordinateur ${d.id}.\n[Simulation] La console Rempart n'accepte plus que les comptes locaux de SRV-BACKUP01 (groupe « Administrateurs-Sauvegarde »).` } };
    }
    case 'connect-mggraph': { S.mg = true; return { ret: { out: 'Welcome to Microsoft Graph!\n\nConnected via delegated access using 14d82eec-204b-4c2f-b7e8-296a70dab67e\nReadme: https://aka.ms/graph/sdk/powershell\nSDK Docs: https://aka.ms/graph/sdk/powershell/docs\nAPI Docs: https://aka.ms/graph/docs\n\nNOTE: You can use the -NoWelcome parameter to suppress this message.' } }; }
    case 'revoke-mgusersigninsession': case 'get-mguser': {
      if (!S.mg) throw new PSErr(`${name} : Authentication needed. Please call Connect-MgGraph.`);
      const u = String(P(a, 'userid') || a.pos[0] || ''); const x = RW.acc(L, u.replace(/@.*$/, ''));
      if (!x || !x.synced || x.deleted) throw new PSErr(errBlock(name, line, `[Request_ResourceNotFound] : Resource '${u}' does not exist or one of its queried reference-property objects are not present.`, `ObjectNotFound: ({ UserId = ${u} }:<>f__AnonymousType0\`1) [${name}_Revoke], Exception`, `Request_ResourceNotFound,Microsoft.Graph.PowerShell.Cmdlets.${name.replace(/-/g, '')}_Revoke`));
      if (lname === 'get-mguser') return { objs: [{ DisplayName: x.name, Id: guid('mg' + x.sam), Mail: `${x.sam}@${RW.DOMAIN}`, UserPrincipalName: `${x.sam}@${RW.DOMAIN}` }], view: 'table' };
      RW.act(L, 'acct.revoke', { sam: x.sam }); return { ret: { out: 'True' } };
    }
    case 'start-sleep': {
      const s = +(P(a, 'seconds', 's') || a.pos[0] || 0) + 60 * +(P(a, 'minutes') || 0); if (!(s > 0)) throw new PSErr(P(a, 'seconds', 's') !== undefined && isNaN(+P(a, 'seconds', 's')) ? errBlock('Start-Sleep', line, `Impossible de traiter la transformation d'argument sur le paramètre « Seconds ». Impossible de convertir la valeur « ${P(a, 'seconds', 's')} » en type « System.Double ».`, 'InvalidData: (:) [Start-Sleep], ParameterBindingArgumentTransformationException', 'ParameterArgumentTransformationError,Microsoft.PowerShell.Commands.StartSleepCommand') : 'Start-Sleep : précise -Seconds <n>.');
      if (!L.spec.clock) return { ret: { out: '' } };
      RW.act(L, 'wait', { min: Math.max(1, Math.round(s / 60)) }); return { ret: { out: `[Simulation] +${Math.max(1, Math.round(s / 60))} min : il est ${RW.util.hm(L.now)}.` } };
    }
    case 'add-content': case 'get-content': case 'set-content': {
      const p = String(P(a, 'path') || a.pos[0] || ''); if (!p) throw new PSErr(`${name} : Paramètre manquant : -Path.`);
      const mc = /main-courante/i.test(p);
      if (lname === 'get-content') { if (!mc) throw new PSErr(errBlock(name, line, `Impossible de trouver le chemin d'accès « ${p} », car il n'existe pas.`, `ObjectNotFound: (${p}:String) [Get-Content], ItemNotFoundException`, 'PathNotFound,Microsoft.PowerShell.Commands.GetContentCommand')); return { ret: { out: L.inc.comments.map(c => c.txt).join('\n') } }; }
      const v = [].concat(P(a, 'value') || a.pos[1] || []).join(', '); if (!v) throw new PSErr(`${name} : Paramètre manquant : -Value.`);
      if (mc) { RW.act(L, 'comment', { txt: `${RW.util.hm(L.now)} ${v}` }); for (const [k, re] of CRISKEYS) if (re.test(v)) RW.act(L, 'crisis.add', { k }); }
      return { ret: { out: '' } };
    }
    case 'export-csv': {
      if (st.first || !st.objs) throw new PSErr('Export-Csv : rien à exporter (utilise une commande en amont du tube, ex. Get-Process | Export-Csv -Path C:\\IR\\processus.csv -NoTypeInformation).');
      const p = String(P(a, 'path') || a.pos[0] || ''); if (!p) throw new PSErr('Export-Csv : Paramètre manquant : -Path.');
      const src = st.src; if (src && src.host) { let k = KINDS[src.cmd]; if (k === 'events' && src.log === 'security') k = 'security'; if (k && src.host !== PAW) RW.act(L, 'ir.collect', { id: src.host, kind: k, path: p }); }
      return { ret: { out: '' } };
    }
  }
  return undefined;
}
function fwApply(S, d, on) {
  const L = S.L; RW.act(L, 'host.fwblock', { id: d.id, on });
  if (on && S.host === d.id && !RW.pawAllowed(L, d.id)) { S.host = null; return { ret: { out: `[Simulation] Le pare-feu de ${d.id} bloque désormais tout, y compris ta session WinRM : la session à distance est interrompue et tu ne pourras plus t'y reconnecter. Il fallait d'abord autoriser ton poste (10.10.1.50) en entrée. La console Vigie XDR reste disponible.`, err: true } }; }
  return { ret: { out: '' } };
}
// ===================================================================== commandes à syntaxe propre (netsh, wevtutil, vssadmin, dsacls, ssh, rempart)
const argvOf = s => { const out = []; const re = /"([^"]*)"|'([^']*)'|(\S+)/g; let m; while ((m = re.exec(s))) out.push(m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3]); return out; };
const VSSHEAD = 'vssadmin 1.1 - Outil ligne de commande d\'administration du service de cliché instantané de volume\n(C) Copyright 2001-2013 Microsoft Corp.\n';
function rawCmd(S, line) {
  const L = S.L; const av = argvOf(line); const c = (av[0] || '').toLowerCase().replace(/\.exe$/, '');
  if (c === 'netsh') {
    const d = reach(L, 'netsh', line, S.host || PAW); const t = av.slice(1).map(x => x.toLowerCase());
    if (t[0] !== 'advfirewall') return { out: `La commande suivante est introuvable : ${av.slice(1).join(' ')}.`, err: true };
    if (t[1] === 'show') { const h = RW.host(L, d.id); return { out: OK_HOSTS_FW.map(p => `\nParamètres Profil ${p === 'Domaine' ? 'de domaine' : p === 'Privé' ? 'privé' : 'public'} :\n----------------------------------------------------------------------\nÉtat                                  Actif\nStratégie de pare-feu                 ${h.block ? 'BlockInbound,BlockOutbound' : 'BlockInbound,AllowOutbound'}`).join('\n') + '\nOk.\n' }; }
    if (t[1] === 'set' && /profiles?$/.test(t[2]) && t[3] === 'firewallpolicy') {
      if (d.id === PAW) return { out: '[Simulation] Tu es sur ton propre poste d\'administration : ouvre d\'abord une session sur le serveur à isoler (Enter-PSSession -ComputerName …).', err: true };
      const pol = (t[4] || '').split(','); if (!pol[0] || !pol[1] || !pol.every(x => /^(block|allow)(inbound|outbound)$|^blockinboundalways$/.test(x))) return { out: 'Valeur incorrecte pour firewallpolicy. Utilisez blockinbound|blockinboundalways|allowinbound, allowoutbound|blockoutbound.\n', err: true };
      const r = fwApply(S, d, /^block/.test(pol[0]) && pol[1] === 'blockoutbound'); return r.ret.out ? r.ret : { out: 'Ok.\n' };
    }
    if (t[1] === 'firewall' && t[2] === 'add' && t[3] === 'rule') {
      const kv = {}; for (const x of av.slice(5)) { const m = /^(\w+)=(.*)$/.exec(x); if (m) kv[m[1].toLowerCase()] = m[2]; } const raw = av.slice(4).join(' '); const nm = (/name=("?)([^"]+)\1/i.exec(line) || [])[2] || kv.name;
      if (!nm || !kv.dir || !kv.action) return { out: 'Un ou plusieurs paramètres essentiels n\'ont pas été entrés.\nVérifiez les paramètres requis, puis réessayez.\n', err: true };
      RW.act(L, 'host.fwrule', { id: d.id, name: nm, dir: kv.dir === 'out' ? 'out' : 'in', action: kv.action === 'block' ? 'block' : 'allow', remote: kv.remoteip || 'Any', port: kv.localport || 'Any' }); void raw;
      return { out: 'Ok.\n' };
    }
    return { out: 'Commande netsh advfirewall prise en charge ici : show allprofiles state, set allprofiles firewallpolicy …, firewall add rule …', err: true };
  }
  if (c === 'wevtutil') {
    const d = reach(L, 'wevtutil', line, S.host || PAW); const sub = (av[1] || '').toLowerCase(); const log = (av[2] || '').toLowerCase();
    const known = ['security', 'system', 'application'];
    if (['cl', 'clear-log', 'sl', 'set-log'].includes(sub)) return { out: '[Simulation] Effacer ou reconfigurer un journal détruit des preuves : commande refusée dans cette console de réponse à incident.', err: true };
    if (!['qe', 'query-events', 'gli', 'get-loginfo', 'epl', 'export-log', 'el', 'enum-logs'].includes(sub)) return { out: `Échec de la commande : ${av[1] || ''}. Commandes utiles : el, gli, qe, epl.`, err: true };
    if (sub === 'el' || sub === 'enum-logs') return { out: 'Application\nSecurity\nSetup\nSystem\nMicrosoft-Windows-PowerShell/Operational\nMicrosoft-Windows-TerminalServices-LocalSessionManager/Operational' };
    if (!known.includes(log)) return { out: `Échec de l'opération ${sub}. Le canal spécifié est introuvable. Vérifiez la configuration du canal.`, err: true };
    const evs = winEvents(L, { logname: log }, d.id);
    if (sub === 'gli' || sub === 'get-loginfo') { const cl = d.id === 'DC01' && log === 'security'; return { out: `creationTime: 2026-01-12T09:14:31.0000000Z\nlastAccessTime: ${new Date(L.now).toISOString().replace('.000', '.0000000')}\nlastWriteTime: ${new Date(evs.length ? evs[0].t : L.now).toISOString().replace('.000', '.0000000')}\nfileSize: ${cl ? 69632 : 20975616}\nattributes: 32\nnumberOfLogRecords: ${evs.length + (cl ? 0 : 48211)}\noldestRecordNumber: ${cl ? 1 : 1180442}` }; }
    if (sub === 'epl' || sub === 'export-log') {
      const p = av[3]; if (!p) return { out: 'Échec de l\'opération epl. Le paramètre est incorrect.', err: true };
      if (d.id !== PAW) RW.act(L, 'ir.collect', { id: d.id, kind: log, path: p }); return { out: '' };
    }
    const q = /\/q:"?([^"]+)"?/i.exec(line); const id = q && /EventID=(\d+)/i.exec(q[1]); const cnt = +((/\/c:(\d+)/i.exec(line) || [])[1] || 0); const rd = /\/rd:true/i.test(line);
    let ev = evs.filter(e => !id || e.EventID === +id[1]); if (!rd) ev = ev.slice().reverse(); if (cnt) ev = ev.slice(0, cnt);
    if (!/\/f:text/i.test(line)) return { out: ev.map(e => `<Event xmlns='http://schemas.microsoft.com/win/2004/08/events/event'><System><Provider Name='${e._t === 'Event' ? 'Service Control Manager' : 'Microsoft-Windows-Security-Auditing'}'/><EventID>${e.EventID}</EventID><TimeCreated SystemTime='${new Date(e.t).toISOString()}'/><Computer>${e.Computer}</Computer></System></Event>`).join('\n') };
    return { out: ev.map((e, i) => `Event[${i}]:\n  Log Name: ${log === 'security' ? 'Security' : 'System'}\n  Source: ${e._t === 'Event' ? 'Service Control Manager' : 'Microsoft-Windows-Security-Auditing'}\n  Date: ${new Date(e.t).toISOString().replace('Z', '').replace('.000', '.000')}\n  Event ID: ${e.EventID}\n  Level: Information\n  Computer: ${e.Computer}\n  Description: \n${msgDetail(e)}`).join('\n\n') };
  }
  if (c === 'vssadmin') {
    const d = reach(L, 'vssadmin', line, S.host || PAW); const t = av.slice(1).map(x => x.toLowerCase());
    if (t[0] !== 'list') return { out: VSSHEAD + '\n[Simulation] Seules les commandes de consultation (vssadmin list …) sont disponibles dans cette console de réponse à incident.', err: true };
    if (t[1] === 'shadows') { if (d.id === 'SRV-FICHIERS01') return { out: VSSHEAD + '\nAucun élément trouvé satisfaisant la requête.' }; return { out: VSSHEAD + `\nContenu de l'ID du jeu de clichés instantanés : {${guid(d.id + 'set')}}\n   Contenait 1 clichés instantanés au moment de la création : 21/11/2026 00:00:12\n      ID du cliché instantané : {${guid(d.id + 'vss')}}\n         Volume d'origine : (C:)\\\\?\\Volume{${guid(d.id + 'vol')}}\\\n         Volume du cliché instantané : \\\\?\\GLOBALROOT\\Device\\HarddiskVolumeShadowCopy3\n         Ordinateur d'origine : ${d.id}.aurora.local\n         Type : ClientAccessibleWriters` }; }
    if (t[1] === 'shadowstorage') return { out: VSSHEAD + `\nAssociation de stockage des clichés instantanés\n   Pour le volume : (${d.id === 'SRV-FICHIERS01' ? 'D:' : 'C:'})\\\\?\\Volume{${guid(d.id + 'vol')}}\\\n   Volume de stockage des clichés instantanés : (${d.id === 'SRV-FICHIERS01' ? 'D:' : 'C:'})\n   Espace utilisé : ${d.id === 'SRV-FICHIERS01' ? '0 B (0%)' : '2,31 GB (3%)'}\n   Espace alloué : ${d.id === 'SRV-FICHIERS01' ? '0 B (0%)' : '2,62 GB (3%)'}\n   Espace maximal : 40 GB (10%)` };
    return { out: VSSHEAD + '\nCommandes prises en charge : list shadows, list shadowstorage, list writers.', err: t[1] !== 'writers' };
  }
  if (c === 'dsacls') {
    const dn = av[1] || ''; const k = Object.keys(L.ad.acl).find(x => x.toLowerCase() === dn.toLowerCase()) || (/^(DC=aurora,DC=local|OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local|OU=Admins,DC=aurora,DC=local|OU=Serveurs,OU=Aurora,DC=aurora,DC=local)$/i.test(dn) ? dn : null);
    if (!k) return { out: `Échec de la commande : ${dn}\nL'objet spécifié est introuvable.\n\nLa commande a échoué`, err: true };
    const ri = av.findIndex(x => /^\/R$/i.test(x)), gi = av.findIndex(x => /^\/G$/i.test(x));
    if (ri > 0) { const who = av[ri + 1] || ''; RW.act(L, 'acl.rm', { dn: k, who }); return { out: 'La commande s\'est correctement déroulée' }; }
    if (gi > 0) { const g = av[gi + 1] || ''; const m = /^([^:]+):CA;Reset Password(?:;user)?$/i.exec(g); if (!m) return { out: `Échec de la commande : ${g}\nSeule la délégation « Réinitialiser le mot de passe » est prise en charge ici, ex. "AURORA\\Support-N1:CA;Reset Password;user".\n\nLa commande a échoué`, err: true }; RW.act(L, 'acl.grant', { dn: k, who: m[1] }); return { out: 'La commande s\'est correctement déroulée' }; }
    const ws = L.ad.acl[k] || [];
    return { out: `Propriétaire : AURORA\\Admins du domaine\nGroupe : AURORA\\Admins du domaine\n\nEntrées d'accès :\nAutoriser AURORA\\Admins du domaine          CONTRÔLE TOTAL\nAutoriser AUTORITE NT\\SYSTEM                 CONTRÔLE TOTAL\nAutoriser AUTORITE NT\\Utilisateurs authentifiés   ACCÈS SPÉCIAL\n                                             LIRE LES AUTORISATIONS\n${ws.map(w => `Autoriser ${w.padEnd(32)} ACCÈS SPÉCIAL pour Reset Password   <Hérité pour les objets user>\n                                             CONTRÔLE D'ACCÈS`).join('\n')}\n\nLa commande s'est correctement déroulée` };
  }
  if (c === 'ssh') {
    const tg = av.slice(1).find(x => !x.startsWith('-')) || ''; const [u, hh] = tg.includes('@') ? tg.split('@') : ['adm-quentin', tg]; const hn = (hh || '').toLowerCase();
    if (!hn) return { out: 'usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-B bind_interface] [-b bind_address]\n           [-c cipher_spec] [-D [bind_address:]port] [-E log_file] ... destination [command [argument ...]]', err: true };
    if (S.host) return { out: `ssh : Le terme «ssh» n'est pas reconnu sur ${S.host} : lance ssh depuis ton poste d'administration (Exit-PSSession).`, err: true };
    if (/^(fw-aurora(\.aurora\.local)?|10\.10\.0\.1|pa-3410)$/.test(hn)) { if (u !== 'admin') return { out: `${u}@${hh}: Permission denied (publickey,keyboard-interactive).`, err: true }; S.shell = { kind: 'panos' }; return { out: 'Number of failed attempts since last successful login: 0\n\n' }; }
    if (/^(nas-sauv01(\.aurora\.local)?|10\.10\.30\.8)$/.test(hn)) { if (u !== 'admin') return { out: `${u}@${hh}: Permission denied (publickey).`, err: true }; S.shell = { kind: 'linux', host: 'NAS-SAUV01', user: 'admin' }; return { out: 'Linux NAS-SAUV01 6.1.0-27-amd64 #1 SMP PREEMPT_DYNAMIC Debian 6.1.115-1 (2024-11-01) x86_64\n\nLast login: Fri Nov 20 09:14:02 2026 from 10.10.1.50' }; }
    const d = RW.dev(L, hn.toUpperCase().replace(/\.AURORA\.LOCAL$/, '')); if (d) return { out: `ssh: connect to host ${hh} port 22: Connection refused`, err: true };
    return { out: `ssh: Could not resolve hostname ${hh}: Hôte inconnu.`, err: true };
  }
  if (c === 'rempart') return rempart(S, av.slice(1), line);
  return null;
}
// ===================================================================== CLI de la console de sauvegarde (installée sur SRV-BACKUP01)
const RHELP = `rempart — interface en ligne de commande de Rempart Backup 12.3 (à lancer sur SRV-BACKUP01)

  rempart log [--since "AAAA-MM-JJ HH:MM"]             journal de la console
  rempart repo list                                   dépôts et immuabilité
  rempart repo convert <dépôt> --hardened --host <hôte:/chemin> --immutable-days <n>
  rempart point list --vm <machine> [--repo <dépôt>]  points de restauration
  rempart restore start --vm <machine> --point <id> --target lab|prod --scope full|data [--secure-restore]
  rempart restore list                                restaurations lancées
  rempart security show | set --mfa on|off [--four-eyes on|off]
  rempart verify schedule --jobs <j1,j2> --frequency daily|weekly|monthly
  rempart console lock                                ferme les sessions et change les secrets de la console`;
function rempart(S, av, line) {
  const L = S.L; const B = L.backup;
  if (S.host !== 'SRV-BACKUP01') throw new PSErr(errBlock('rempart', line, `Le terme «rempart» n'est pas reconnu comme nom d'applet de commande, fonction, fichier de script ou programme exécutable. Vérifiez l'orthographe du nom, ou si un chemin d'accès existe, vérifiez que le chemin d'accès est correct et réessayez.`, 'ObjectNotFound: (rempart:String) [], CommandNotFoundException', 'CommandNotFoundException'));
  const opt = k => { const i = av.indexOf('--' + k); return i >= 0 ? (av[i + 1] && !av[i + 1].startsWith('--') ? av[i + 1] : true) : undefined; };
  const E = m => ({ out: 'rempart: erreur : ' + m, err: true });
  const [a0, a1] = av; const fmtT = t => dt(t);
  if (!a0 || a0 === 'help' || a0 === '--help' || a0 === '-h') return { out: RHELP };
  if (a0 === 'log') { const sn = opt('since'); const m = sn && /(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(sn); const from = m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) : 0; const rows = B.log.filter(x => x.t >= from && x.t <= L.now).slice().sort((x, y) => x.t - y.t); return { out: rows.map(x => `${fmtT(x.t)}  ${({ ok: 'OK   ', info: 'INFO ', warn: 'WARN ', err: 'ERR  ' })[x.lvl] || 'INFO '} ${x.msg}`).join('\n') || '(aucune entrée)' }; }
  if (a0 === 'repo' && a1 === 'list') return { out: 'ID           TYPE                                        IMMUABLE   POINTS   HÔTE\n' + B.repos.map(r => `${r.id.padEnd(12)} ${r.kind.slice(0, 42).padEnd(43)} ${(r.immutable ? r.immDays + ' j' : 'non').padEnd(10)} ${String(B.points.filter(p => p.repo === r.id && !(r.wiped && p.t <= r.wiped)).length).padEnd(8)} ${r.host}`).join('\n') };
  if (a0 === 'repo' && a1 === 'convert') {
    const id = av[2]; const r = B.repos.find(x => x.id === id); if (!r) return E(`dépôt inconnu : ${id || '(vide)'}`);
    if (r.id !== 'REPO-NAS01') return E(`${r.id} est déjà immuable.`);
    if (!opt('hardened')) return E('la conversion exige --hardened (dépôt Linux durci, XFS, identifiants à usage unique).');
    const days = +opt('immutable-days'); if (!(days >= 1)) return E('--immutable-days <n> est obligatoire (au moins 1).');
    const hp = String(opt('host') || 'repo-durci01.aurora.local:/backups');
    RW.act(L, 'bk.repo', { id: r.id, patch: { hardened: true, immutable: true, immDays: days, kind: 'Dépôt Linux durci (XFS)', host: hp, creds: 'Identifiants à usage unique (hors AD)', wiped: r.wiped } });
    return { out: `Dépôt ${r.id} converti : dépôt Linux durci ${hp}, immuabilité ${days} jours, identifiants à usage unique (non stockés sur le serveur de sauvegarde).${days < 7 ? '\nAVERTISSEMENT : moins de 7 jours d\'immuabilité, plus court que la durée moyenne de présence d\'un attaquant avant l\'impact.' : ''}` };
  }
  if (a0 === 'point' && a1 === 'list') {
    const vm = String(opt('vm') || '').toUpperCase(); const job = B.jobs.find(j => j.vms.includes(vm)); if (!job) return E(`aucune tâche ne protège ${vm || '(vide)'}`);
    const repo = opt('repo'); const rows = B.points.filter(p => (p.job === job.id || p.job === '*') && (!repo || p.repo === repo) && p.t <= L.now).filter(p => { const R0 = B.repos.find(x => x.id === p.repo); return !(R0 && R0.wiped && p.t <= R0.wiped); }).sort((x, y) => y.t - x.t);
    return { out: 'ID                              DATE                 DÉPÔT        REMARQUE\n' + rows.map(p => `${p.id.padEnd(31)} ${fmtT(p.t).padEnd(20)} ${p.repo.padEnd(12)} ${p.t < RW.INTRUSION ? 'antérieur à l\'intrusion (08/11 02:13)' : 'postérieur à l\'intrusion'}`).join('\n') };
  }
  if (a0 === 'restore' && a1 === 'list') return { out: B.restores.length ? 'ID   MACHINE          POINT                           CIBLE  PORTÉE  ANALYSE  ÉTAT\n' + B.restores.map(r => `${r.id.padEnd(4)} ${r.vm.padEnd(16)} ${r.point.padEnd(31)} ${r.target.padEnd(6)} ${r.scope.padEnd(7)} ${(r.scan ? 'oui' : 'non').padEnd(8)} ${r.status}`).join('\n') : '(aucune restauration)' };
  if (a0 === 'restore' && a1 === 'start') {
    const vm = String(opt('vm') || '').toUpperCase(), pt = opt('point'), target = opt('target'), scope = opt('scope') || 'full';
    if (!vm || !pt || !target) return E('--vm, --point et --target sont obligatoires.');
    if (!['lab', 'prod'].includes(target)) return E('--target attend lab (laboratoire isolé) ou prod.'); if (!['full', 'data'].includes(scope)) return E('--scope attend full ou data.');
    const p = B.points.find(x => x.id === pt); if (!p) return E(`point de restauration inconnu : ${pt}`);
    const job = B.jobs.find(j => j.vms.includes(vm)); if (!job || (p.job !== job.id && p.job !== '*')) return E(`le point ${pt} ne contient pas ${vm}.`);
    try { RW.act(L, 'bk.restore', { vm, point: pt, target, scan: !!opt('secure-restore'), scope }); } catch (e) { return E(e.message); }
    const r = B.restores[B.restores.length - 1];
    return { out: `Restauration ${r.id} lancée : ${vm} depuis ${pt} (${fmtT(p.t)}) vers ${target === 'lab' ? 'le laboratoire isolé (réseau sans route vers la production)' : 'la PRODUCTION'}, ${scope === 'data' ? 'volume de données seul' : 'machine complète'}${r.scan ? ', analyse antivirus avant montage' : ''}.\nÉtat : ${r.status}${r.warn ? '\nAVERTISSEMENT : ' + r.warn : ''}` };
  }
  if (a0 === 'security' && a1 === 'show') { const c = B.console; return { out: `MFA                     : ${c.mfa ? 'activée' : 'désactivée'}\nJoint au domaine        : ${c.domainJoined ? 'oui (aurora.local)' : 'non (groupe de travail)'}\nGroupe d'accès          : ${c.authGroup}\nApprobation à 4 yeux    : ${c.fourEyes ? 'activée' : 'désactivée'}\nChiffrement des données : ${c.encrypt ? 'activé' : 'désactivé'}\nConsole verrouillée     : ${B.locked ? 'oui' : 'non'}` }; }
  if (a0 === 'security' && a1 === 'set') { const patch = {}; const m = opt('mfa'), f = opt('four-eyes'); if (m !== undefined) patch.mfa = m === 'on'; if (f !== undefined) patch.fourEyes = f === 'on'; if (!Object.keys(patch).length) return E('rien à modifier (--mfa on|off, --four-eyes on|off).'); RW.act(L, 'bk.console', { patch }); return { out: 'Paramètres de sécurité enregistrés.' }; }
  if (a0 === 'verify' && a1 === 'schedule') { const jobs = String(opt('jobs') || '').split(',').filter(Boolean); const fr = { daily: 'quotidienne', weekly: 'hebdomadaire', monthly: 'mensuelle' }[opt('frequency')]; if (!jobs.length || !fr) return E('--jobs <j1,j2> et --frequency daily|weekly|monthly sont obligatoires.'); const bad = jobs.find(j => !B.jobs.some(x => x.id === j)); if (bad) return E(`tâche inconnue : ${bad}`); RW.act(L, 'bk.verify', { freq: fr, jobs }); return { out: `Vérification automatique planifiée (${fr}) pour ${jobs.join(', ')} : démarrage des machines dans le laboratoire isolé, tests de démarrage, de ping et d'application, rapport par e-mail.` }; }
  if (a0 === 'console' && a1 === 'lock') { RW.act(L, 'bk.lock', {}); return { out: 'Console verrouillée : sessions fermées, mots de passe des comptes de la console changés, accès réseau limité au poste d\'administration.' }; }
  return E(`commande inconnue : ${av.join(' ')}. Tape « rempart help ».`);
}
// ===================================================================== PAN-OS (ssh admin@fw-aurora.aurora.local)
function panos(S, line) {
  const L = S.L; const t = line.trim().split(/\s+/); const w = t.map(x => x.toLowerCase());
  if (['exit', 'quit', 'logout'].includes(w[0])) { S.shell = null; return { out: 'Connection to fw-aurora.aurora.local closed.' }; }
  const cur = u => { const s = L.gpUsers.filter(x => !u || x.user === u); const d = t => { const z = new Date(t); return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][z.getUTCMonth()]}.${pad(z.getUTCDate())} ${RW.util.hms(t)}`; };
    return `\nGlobalProtect Gateway: GW-Aurora-Ext (${s.length} users)\n` + s.map(x => `Tunnel Name          : GW-Aurora-Ext-N\n        Domain-User Name     : ${x.domain}\\${x.user}\n        Computer             : ${x.computer}\n        Client               : ${x.client}\n        VPN IP               : ${x.vip}\n        Public IP (connected) : ${x.pub}\n        Client IP            : ${x.pub}\n        Login Time           : ${d(x.login)}\n        Auth Method          : ${x.auth}\n        Inactivity TTL       : 10800\n`).join('\n'); };
  if (w[0] === 'show' && w[1] === 'global-protect-gateway' && w[2] === 'current-user') { if (w[3] === 'user') { const u = t[4]; if (!L.gpUsers.some(x => x.user === u)) return { out: `\nGlobalProtect Gateway: GW-Aurora-Ext (0 users)\n` }; return { out: cur(u) }; } if (w[3]) return { out: 'Invalid syntax.', err: true }; return { out: cur() }; }
  if (w[0] === 'request' && w[1] === 'global-protect-gateway' && w[2] === 'client-logout') {
    const g = w.indexOf('gateway'), u = w.indexOf('user'), r = w.indexOf('reason');
    if (g < 0 || u < 0 || r < 0 || !t[g + 1] || !t[u + 1] || !t[r + 1]) return { out: 'Invalid syntax.', err: true };
    if (!/^gw-aurora-ext(-n)?$/i.test(t[g + 1])) return { out: `Server error : gateway ${t[g + 1]} does not exist`, err: true };
    if (w[r + 1] !== 'force-logout') return { out: 'Invalid syntax.', err: true };
    const user = t[u + 1].replace(/^aurora\\/i, ''); if (!L.gpUsers.some(x => x.user === user)) return { out: `Server error : user ${user} is not logged in`, err: true };
    RW.act(L, 'gp.logout', { user }); return { out: `GlobalProtect gateway client logout: user aurora\\${user} disconnected (reason: force-logout).` };
  }
  if (w[0] === 'show' && w[1] === 'system' && w[2] === 'info') return { out: `\nhostname: PA-3410\nip-address: 10.10.0.1\nmodel: PA-3410\nsw-version: 11.1.6-h3\nglobal-protect-client-package-version: 6.2.4\nthreat-version: 8946-9211\noperational-mode: normal\n` };
  if (w[0] === 'configure') return { out: '[Simulation] Le mode configuration n\'est pas utilisé dans cette mission : la fermeture de session suffit.', err: true };
  if (w[0] === 'show' || w[0] === 'request') return { out: 'Invalid syntax.', err: true };
  return { out: `Unknown command: ${t[0]}`, err: true };
}
// ===================================================================== NAS-SAUV01 (Debian, ssh admin@NAS-SAUV01)
function nasAudit(L) {
  const R0 = L.backup.repos[0]; const out = [];
  const add = (t, s) => { if (t <= L.now) out.push({ t, s }); };
  add(RW.util.T(20, 22, 0, 4), 'svc-sauvegarde|10.10.30.5|srv-backup01|veeam|connect|ok|veeam');
  add(RW.util.T(20, 23, 41, 2), 'svc-sauvegarde|10.10.30.5|srv-backup01|veeam|pwrite|ok|ERP et SQL/SRV-ERP01.vib');
  if (R0.wiped) { const w = R0.wiped; add(w - 158000, 'svc-sauvegarde|10.10.30.5|srv-backup01|veeam|unlinkat|ok|Contrôleurs de domaine/DC01.vbk'); add(w - 157000, 'svc-sauvegarde|10.10.30.5|srv-backup01|veeam|unlinkat|ok|Contrôleurs de domaine/DC02.vbk'); add(w - 90000, 'svc-sauvegarde|10.10.30.5|srv-backup01|veeam|unlinkat|ok|Serveur de fichiers/SRV-FICHIERS01.vbk'); add(w, 'svc-sauvegarde|10.10.30.5|srv-backup01|veeam|unlinkat|ok|ERP et SQL/SRV-ERP01.vbk'); }
  return out.sort((a, b) => a.t - b.t);
}
const jdate = t => { const d = new Date(t); return `${['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'][d.getUTCMonth()]} ${pad(d.getUTCDate())} ${RW.util.hms(t)}`; };
function linux(S, line) {
  const L = S.L; const segs = line.split('|').map(x => x.trim());
  const run1 = (seg) => {
    let t = argvOf(seg); let sudo = false; if (t[0] === 'sudo') { sudo = true; t = t.slice(1); }
    const c = t[0];
    switch (c) {
      case 'exit': case 'logout': S.shell = null; return { out: 'logout\nConnection to NAS-SAUV01 closed.' };
      case 'hostname': return { out: 'NAS-SAUV01' }; case 'whoami': return { out: sudo ? 'root' : 'admin' };
      case 'uptime': return { out: ` ${RW.util.hms(L.now)} up 41 days,  3:12,  1 user,  load average: 0,41, 0,37, 0,30` };
      case 'df': return { out: 'Sys. de fichiers Taille Utilisé Dispo Uti% Monté sur\n/dev/md0            30G    6,1G   22G  22% /\n/dev/md127          22T    ' + (L.backup.repos[0].wiped ? '1,1T   21T   5%' : '14T    8,0T  64%') + ' /volume1' };
      case 'journalctl': {
        const u = t[t.indexOf('-u') + 1]; if (t.indexOf('-u') < 0 || !/^smbd(\.service)?$/.test(u || '')) return { out: '-- No entries --' };
        if (!sudo) return { out: 'Hint: You are currently not seeing messages from other users and the system.\n      Users in groups \'adm\', \'systemd-journal\' can see all messages.\n      Pass -q to turn off this notice.\n-- No entries --' };
        const tm = k => { const i = t.indexOf(k); const m = i >= 0 && /(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(t[i + 1] || ''); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) : null; };
        const s0 = tm('--since'), u0 = tm('--until'); const rows = nasAudit(L).filter(x => (s0 == null || x.t >= s0) && (u0 == null || x.t <= u0));
        return { lines: rows.map(x => `${jdate(x.t)} NAS-SAUV01 smbd_audit[2213]: ${x.s}`), out: null, empty: '-- No entries --' };
      }
      case 'grep': {
        const flags = t.filter(x => /^-[a-z]+$/.test(x)).join(''); const rest = t.filter(x => !/^-[a-z]+$/.test(x)); const pat = rest[1], file = rest[2];
        if (!pat) return { out: 'Utilisation : grep [OPTION]... MOTIFS [FICHIER]...', err: true };
        if (!file) return { grep: { pat, flags } };
        if (file !== '/var/log/samba/audit.log') return { out: `grep: ${file}: Aucun fichier ou dossier de ce type`, err: true };
        if (!sudo) return { out: `grep: ${file}: Permission non accordée`, err: true };
        return { lines: nasAudit(L).map(x => `${jdate(x.t)} NAS-SAUV01 smbd_audit[2213]: ${x.s}`), grep: { pat, flags } };
      }
      case 'ss': { if (!sudo && /p/.test(t[1] || '')) { /* sans root, -p n'affiche pas les processus */ }
        const est = !L.nas.blocked.includes('10.10.30.5');
        return { out: `State  Recv-Q Send-Q Local Address:Port  Peer Address:Port Process\n${est ? `ESTAB  0      0         10.10.30.8:445     10.10.30.5:49812 ${sudo ? 'users:(("smbd",pid=2213,fd=38))' : ''}\n` : ''}ESTAB  0      0         10.10.30.8:22      10.10.1.50:53112 ${sudo ? 'users:(("sshd",pid=3301,fd=4))' : ''}` };
      }
      case 'iptables': {
        if (!sudo) return { out: 'iptables v1.8.9 (nf_tables): Could not fetch rule set generation id: Permission denied (you must be root)', err: true };
        if (t[1] === '-L' || t[1] === '-S') return { out: `Chain INPUT (policy ACCEPT)\n${t.includes('--line-numbers') ? 'num  ' : ''}target     prot opt source               destination\n` + L.nas.blocked.map((s, i) => `${t.includes('--line-numbers') ? String(i + 1).padEnd(5) : ''}DROP       6    --  ${s.padEnd(20)} 0.0.0.0/0            tcp dpt:445`).join('\n') };
        if (t[1] === '-I' || t[1] === '-A') { const s = t[t.indexOf('-s') + 1]; const j = t[t.indexOf('-j') + 1]; if (t.indexOf('-s') < 0 || !/^\d+\.\d+\.\d+\.\d+$/.test(s || '') || !/^(DROP|REJECT)$/.test(j || '')) return { out: `iptables v1.8.9 (nf_tables): unknown option "${t[2] || ''}"\nTry \`iptables -h' or 'iptables --help' for more information.`, err: true }; RW.act(L, 'nas.block', { src: s }); return { out: '' }; }
        if (t[1] === '-D') { const n = +t[3]; const s = L.nas.blocked[n - 1]; if (!s) return { out: 'iptables: Index of deletion too big.', err: true }; RW.act(L, 'nas.unblock', { src: s }); return { out: '' }; }
        return { out: 'iptables v1.8.9 (nf_tables): no command specified\nTry `iptables -h\' or \'iptables --help\' for more information.', err: true };
      }
      case 'tail': case 'head': case 'wc': return { filt: t };
      default: return { out: `-bash: ${c}: commande introuvable`, err: true };
    }
  };
  let lines = null, last = null;
  for (let i = 0; i < segs.length; i++) {
    const r = run1(segs[i]);
    if (i === 0) { if (r.out != null && !r.lines) return { out: r.out, err: r.err }; lines = r.lines || []; if (r.grep) lines = grepf(lines, r.grep); last = r; continue; }
    if (r.grep) { lines = grepf(lines, r.grep); continue; }
    if (r.filt) { const f = r.filt; const n = +((f.find(x => /^-?\d+$/.test(x)) || '-10').replace('-', '')); if (f[0] === 'tail') lines = lines.slice(-n); else if (f[0] === 'head') lines = lines.slice(0, n); else lines = [String(lines.length)]; continue; }
    return { out: r.out, err: r.err };
  }
  if (!lines.length) return { out: last && last.empty ? last.empty : '' };
  return { out: lines.join('\n') };
}
const grepf = (lines, g) => { const rx = new RegExp(g.pat.replace(/[.+^${}()[\]\\]/g, '\\$&').replace(/\*/g, '.*'), /i/.test(g.flags) ? 'i' : ''); let r = lines.filter(l => /v/.test(g.flags) ? !rx.test(l) : rx.test(l)); if (/c/.test(g.flags)) r = [String(r.length)]; return r; };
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
  if (S.shell) { const W = S.shell.kind === 'panos' ? ['show', 'request', 'global-protect-gateway', 'current-user', 'client-logout', 'gateway', 'GW-Aurora-Ext-N', 'user', 'reason', 'force-logout', 'computer', 'system', 'info', 'exit', 'svc-technalp'] : ['sudo', 'journalctl', 'smbd', '--since', '--until', 'grep', 'unlinkat', '/var/log/samba/audit.log', 'iptables', 'ss', 'tail', 'df', 'hostname', 'exit']; const c = W.filter(x => x.toLowerCase().startsWith(w.toLowerCase())); return c.length ? pre + c[0] : null; }
  if (/^rempart\s/i.test(line)) { const c = ['point', 'list', 'restore', 'start', 'repo', 'convert', 'security', 'set', 'show', 'verify', 'schedule', 'console', 'lock', 'log', '--vm', '--point', '--target', '--scope', '--secure-restore', '--repo', '--mfa', '--hardened', '--host', '--immutable-days', '--jobs', '--frequency', 'REPO-NAS01', 'REPO-OBJ01'].filter(x => x.toLowerCase().startsWith(w.toLowerCase())); return c.length ? pre + c[0] : null; }
  if (w.startsWith('-')) { const PARAMS = ['-ComputerName', '-CimSession', '-Name', '-Force', '-Path', '-NoTypeInformation', '-DisplayName', '-Direction', '-RemoteAddress', '-Action', '-DefaultInboundAction', '-DefaultOutboundAction', '-StartupType', '-TaskName', '-TaskPath', '-Group', '-Member', '-Target', '-LogonWorkstations', '-ServicePrincipalNames', '-UserId', '-Scopes', '-Seconds', '-Value', '-ExclusionPath', '-WorkgroupName', '-Replace', '-Identity', '-Properties', '-Filter', '-Members', '-Confirm:$false', '-FilterHashtable', '-MaxEvents', '-Reset', '-NewPassword', '-Recursive', '-First', '-Property', '-Force', '-Examples']; const c = PARAMS.filter(p => p.toLowerCase().startsWith(w.toLowerCase())); return c.length ? pre + c[0] : null; }
  const c = CMDS.filter(x => x.toLowerCase().startsWith(w.toLowerCase())); if (c.length) return pre + c[0];
  const acc = S.L.accounts.map(a => a.sam).concat(S.L.devices.map(d => d.id)).filter(x => x.toLowerCase().startsWith(w.toLowerCase())); return acc.length ? pre + acc[0] : null;
}
const classify = t => /^(Invalid syntax\.|Unknown command:|Server error :|-bash: |rempart: erreur|iptables v[\d.]+ .*(denied|unknown|no command)|grep: |ssh: |Échec de |La commande a échoué|Valeur incorrecte|Un ou plusieurs paramètres)/.test(t) || /Permission denied/.test(t) ? 'err' : /^(Au caractère|\+ |\s+\+ (CategoryInfo|FullyQualifiedErrorId))/.test(t) || /^[\w-]+ : (Impossible|Le terme|Aucun|Le serveur|Paramètre|Accès|L'objet|Erreur|Sans -Reset|Le paramètre|dans cette)/.test(t) ? 'err' : /^AVERTISSEMENT/.test(t) ? 'chg' : /^\[Simulation\]/.test(t) ? 'sys' : /^(Confirmer|Voulez-vous)/.test(t) ? 'chg' : null;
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

/* Uptime · Premiers scripts d'administration — PowerShell, partie 3/4 : règle d'exécution, mots de passe, annuaire Active Directory et
   tâches planifiées (sans DOM). Copie allégée du cours « powershell », avec les refus d'un vrai domaine : mot de passe trop simple,
   compte en double, tâche sans droits ou qui attend une session ouverte. */
(function (G) {
'use strict';
const PW = G.BSX.PW;
const { H, D, gid, sidOf, clone, pad } = PW.util;
const { normPath, baseName, fsWrite, fsRead, fsList } = PW.fs;
const Q = PW.q;
const K = PW.core;
const {
  PSError, graphErr, parseScript, parse, T, isObj, toDate, parseTimeSpanArg, truthy, toStr, getProp, Scope,
  hostOf, runStatements, flat1, pget, execScriptBody, fmtTable, fmtObj, mkAdUserObj, mkAdGroupObj,
  def, shouldRun, handleCmdError, propList, checkPolicyForFile
} = K;

// ---------------- 6. Sécurité PowerShell : ExecutionPolicy, Signature Authenticode, SecretManagement, JEA
def('Get-ExecutionPolicy', { syn: 'Get-ExecutionPolicy [[-Scope] <ExecutionPolicyScope>] [-List]', d: 'Affiche la stratégie d\'exécution effective ou par portée.' }, (S, b) => {
  const h = hostOf(S);
  const scopes = ['MachinePolicy', 'UserPolicy', 'Process', 'CurrentUser', 'LocalMachine'];
  if (pget(b, 'List')) {
    return scopes.map(s => T('ExecutionPolicyRow', { Scope: s, ExecutionPolicy: h.executionPolicy[s] || 'Undefined' }));
  }
  const sc = pget(b, 'Scope') ?? b.pos[0];
  if (sc) {
    const match = scopes.find(x => x.toLowerCase() === toStr(sc).toLowerCase());
    if (!match) throw new PSError(`Cannot bind parameter 'Scope': '${sc}'.`, { cmd: 'Get-ExecutionPolicy' });
    return [h.executionPolicy[match] || 'Undefined'];
  }
  return [PW.effectiveExecutionPolicy(S.L, S.host)];
});

def('Set-ExecutionPolicy', { syn: 'Set-ExecutionPolicy [-ExecutionPolicy] <ExecutionPolicy> [[-Scope] <CurrentUser|LocalMachine|Process>] [-Force]', d: 'Modifie la stratégie d\'exécution PowerShell.' }, (S, b) => {
  const pol = toStr(pget(b, 'ExecutionPolicy') ?? b.pos[0] ?? '');
  const scopeRaw = toStr(pget(b, 'Scope') ?? b.pos[1] ?? 'LocalMachine');
  const validPols = ['Restricted', 'AllSigned', 'RemoteSigned', 'Unrestricted', 'Bypass', 'Undefined'];
  const pMatch = validPols.find(x => x.toLowerCase() === pol.toLowerCase());
  if (!pMatch) throw new PSError(`Cannot bind parameter 'ExecutionPolicy'. Cannot convert value "${pol}" to type Microsoft.PowerShell.ExecutionPolicy.`, { cmd: 'Set-ExecutionPolicy' });
  const validScopes = ['Process', 'CurrentUser', 'LocalMachine'];
  const sMatch = validScopes.find(x => x.toLowerCase() === scopeRaw.toLowerCase());
  if (!sMatch) throw new PSError(`Cannot set execution policy at scope '${scopeRaw}' (managed by Group Policy).`, { cmd: 'Set-ExecutionPolicy' });
  const h = hostOf(S);
  h.executionPolicy[sMatch] = pMatch;
  PW.ev(S.L, 'exec-policy', { host: S.host, scope: sMatch, policy: pMatch });
  return [];
});
// SecureString & Credential
def('ConvertTo-SecureString', { syn: 'ConvertTo-SecureString [-String] <String> [-AsPlainText] [-Force]', d: 'Convertit une chaîne en objet SecureString en mémoire.' }, (S, b) => {
  const str = toStr(pget(b, 'String') ?? b.pos[0] ?? '');
  if (!pget(b, 'AsPlainText')) throw new PSError('Input string was not in a correct DPAPI encrypted format (use -AsPlainText -Force when converting plain text).', { cmd: 'ConvertTo-SecureString' });
  return [T('SecureString', { Length: str.length, _plain: str })];
});

// ---------------- 7. Module ActiveDirectory (aurora.local)
function needAd(S, cmd) { if (S.as && /SYSTEM|SERVICE/i.test(S.as)) throw new PSError('Insufficient access rights to perform the operation', { cmd, id: 'ADException' }); }
const noObj = (key, cmd) => new PSError(`Cannot find an object with identity: '${key}' under: 'DC=aurora,DC=local'.`, { cmd, id: 'ADIdentityNotFoundException' });
function evalAdFilter(S, sc, filterNodeOrStr, obj) {
  if (filterNodeOrStr === '*' || String(filterNodeOrStr).trim() === '*') return true;
  let src = filterNodeOrStr && filterNodeOrStr.__sb ? filterNodeOrStr.src : toStr(filterNodeOrStr);
  // Convertir les noms de propriétés nus d'AD Filter (ex: "Enabled -eq $true -and Department -eq 'Logistique'") en expressions sur $_
  const adProps = ['SamAccountName', 'UserPrincipalName', 'Name', 'DisplayName', 'GivenName', 'Surname', 'Department', 'Title', 'City', 'Office', 'Company', 'Enabled', 'LockedOut', 'LastLogonDate', 'PasswordLastSet', 'PasswordNeverExpires', 'OperatingSystem', 'Description', 'Mail', 'EmailAddress', 'AccountExpirationDate'];
  for (const ap of adProps) {
    const re = new RegExp(`(^|[\\s(])(${ap})(?=\\s+-(?:eq|ne|like|notlike|gt|ge|lt|le|match))`, 'gi');
    src = src.replace(re, '$1$_.$2');
  }
  const ast = parse(src);
  const fScope = new Scope(S, sc, { _: obj });
  const r = runStatements(fScope, ast);
  return truthy(r.length === 1 ? r[0] : r);
}

def('Get-ADDomain', { syn: 'Get-ADDomain', d: 'Retourne les informations du domaine Active Directory aurora.local.' }, (S) => [T('ADDomain', clone(S.L.ad.domain))]);

def('Get-ADUser', { syn: 'Get-ADUser [-Identity <String> | -Filter <String>] [-SearchBase <String>] [-Properties <String[]>]', d: 'Récupère un ou plusieurs utilisateurs Active Directory.' }, (S, b, input, sc) => {
  const id = pget(b, 'Identity') ?? (!pget(b, 'Filter') && !pget(b, 'LDAPFilter') ? (b.pos[0] ?? (input && input.length === 1 ? input[0] : undefined)) : undefined);
  const filter = pget(b, 'Filter');
  const ldap = pget(b, 'LDAPFilter');
  const sb = pget(b, 'SearchBase');
  const props = propList(pget(b, 'Properties', 'Property')) || [];

  if (id === undefined && filter === undefined && ldap === undefined) {
    throw new PSError('Cannot process command because of missing mandatory parameter: Filter or Identity.', { cmd: 'Get-ADUser' });
  }
  if (id !== undefined) {
    const key = isObj(id) ? (id.SamAccountName || id.DistinguishedName) : toStr(id);
    const u = Q.adUser(S.L, key);
    if (!u) throw noObj(key, 'Get-ADUser'); // -ErrorAction n'y change rien, comme dans le vrai module
    return [mkAdUserObj(u, props)];
  }
  let list = S.L.ad.users.slice();
  if (sb) {
    const sbLc = toStr(sb).toLowerCase();
    list = list.filter(u => u.dn.toLowerCase().endsWith(sbLc));
  }
  const fullObjs = list.map(u => mkAdUserObj(u, ['*']));
  let indices = list.map((_, idx) => idx);
  if (filter !== undefined) {
    PW.ev(S.L, 'ad-filter', { cmd: 'Get-ADUser', filter: filter && filter.__sb ? filter.src : toStr(filter) });
    indices = indices.filter(idx => evalAdFilter(S, sc, filter, fullObjs[idx]));
  } else if (ldap !== undefined) {
    const ls = toStr(ldap).toLowerCase();
    indices = indices.filter(idx => {
      const u = list[idx];
      if (ls.includes('useraccountcontrol:1.2.840.113556.1.4.803:=2')) return !u.enabled;
      if (ls.includes('!useraccountcontrol:1.2.840.113556.1.4.803:=2')) return u.enabled;
      const dm = /\(department=([^)]+)\)/.exec(ls);
      if (dm) return (u.department || '').toLowerCase() === dm[1];
      return true;
    });
  }
  return indices.map(idx => mkAdUserObj(list[idx], props));
});

def('New-ADUser', { syn: 'New-ADUser [-Name] <String> -SamAccountName <String> [-UserPrincipalName <String>] [-GivenName <String>] [-Surname <String>] [-Department <String>] [-Title <String>] [-City <String>] [-Path <String>] [-AccountPassword <SecureString>] [-Enabled <Bool>] [-PassThru] [-WhatIf]', d: 'Crée un utilisateur Active Directory.' }, (S, b, input, sc) => {
  const name = toStr(pget(b, 'Name') ?? b.pos[0] ?? '').trim();
  const sam = toStr(pget(b, 'SamAccountName') || name.toLowerCase().replace(/\s+/g, '.')).trim();
  if (!name) throw new PSError('Missing mandatory parameter: Name.', { cmd: 'New-ADUser' });
  const ouPath = toStr(pget(b, 'Path') || S.L.ad.domain.UsersContainer);
  const dn = `CN=${name},${ouPath}`;
  if (!shouldRun(S, b, sc, dn, 'New')) return [];
  needAd(S, 'New-ADUser');
  if (!/^[^"/\\[\]:;|=,+*?<>\s]{1,20}$/.test(sam)) throw new PSError('The name provided is not a properly formed account name', { cmd: 'New-ADUser' });
  if (!Q.adOU(S.L, ouPath) && !/^CN=Users,/i.test(ouPath)) throw new PSError('Directory object not found', { cmd: 'New-ADUser', id: 'ADIdentityNotFoundException' });
  if (Q.adUser(S.L, sam)) throw new PSError('The specified account already exists', { cmd: 'New-ADUser', id: 'ADIdentityAlreadyExistsException' });
  if (S.L.ad.users.some(x => x.dn.toLowerCase() === dn.toLowerCase())) throw new PSError('An attempt was made to add an object to the directory with a name that is already in use', { cmd: 'New-ADUser' });

  const gn = toStr(pget(b, 'GivenName') || '');
  const sn = toStr(pget(b, 'Surname') || '');
  const upn = toStr(pget(b, 'UserPrincipalName') || '');
  const dept = toStr(pget(b, 'Department') || '');
  const title = toStr(pget(b, 'Title') || '');
  const city = toStr(pget(b, 'City') || 'Paris');
  const mgrRaw = pget(b, 'Manager');
  const mgrObj = mgrRaw ? Q.adUser(S.L, isObj(mgrRaw) ? mgrRaw.SamAccountName : toStr(mgrRaw)) : null;
  const enParam = pget(b, 'Enabled');
  const pwd = pget(b, 'AccountPassword');
  if (pwd !== undefined && !(isObj(pwd) && pwd.__t === 'SecureString')) throw new PSError(`Cannot bind parameter 'AccountPassword'. Cannot convert the "${toStr(pwd)}" value of type "System.String" to type "System.Security.SecureString".`, { cmd: 'New-ADUser', id: 'CannotConvertArgumentNoMessage' });
  const weak = t => t.length < 12 || [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(r => r.test(t)).length < 3;
  const bad = pwd !== undefined && weak(pwd._plain || ''), wantOn = truthy(enParam), enabled = wantOn && pwd !== undefined && !bad;
  const exp = pget(b, 'AccountExpirationDate') != null ? toDate(pget(b, 'AccountExpirationDate')) : null;
  if (pget(b, 'AccountExpirationDate') != null && !exp) throw new PSError(`Cannot bind parameter 'AccountExpirationDate'. Cannot convert value "${toStr(pget(b, 'AccountExpirationDate'))}" to type "System.DateTime".`, { cmd: 'New-ADUser', id: 'CannotConvertArgumentNoMessage' });

  const u = {
    sam,
    name,
    displayName: toStr(pget(b, 'DisplayName') || name),
    givenName: gn,
    surname: sn,
    upn,
    mail: toStr(pget(b, 'EmailAddress', 'Mail') || ''),
    department: dept,
    title,
    city,
    office: toStr(pget(b, 'Office') || ''),
    company: toStr(pget(b, 'Company') || 'Aurora'),
    manager: mgrObj ? mgrObj.dn : null,
    dn,
    sid: sidOf(S.L.ad.nextRid++),
    guid: gid('adu:' + sam + ':' + S.L.wnow),
    enabled,
    lockedOut: false,
    passwordNeverExpires: !!pget(b, 'PasswordNeverExpires'),
    mustChange: truthy(pget(b, 'ChangePasswordAtLogon')),
    lastLogon: null,
    pwdLastSet: pwd !== undefined ? S.L.wnow : null,
    accountExpirationDate: exp ? exp.getTime() : null,
    created: S.L.wnow,
    description: toStr(pget(b, 'Description') || ''),
  };
  S.L.ad.users.push(u);
  PW.ev(S.L, 'ad-new-user', { sam, dn, enabled, by: S.by });
  if (bad || (wantOn && pwd === undefined)) throw new PSError('The password does not meet the length, complexity, or history requirement of the domain.', { cmd: 'New-ADUser', id: 'ADPasswordComplexityException' });
  return pget(b, 'PassThru') ? [mkAdUserObj(u, ['*'])] : [];
});

def('Set-ADUser', { syn: 'Set-ADUser [-Identity] <ADUser> [-Department <String>] [-Title <String>] [-Description <String>] [-City <String>] [-Office <String>] [-Manager <String>] [-Enabled <Bool>] [-PassThru] [-WhatIf]', d: 'Modifie les attributs d\'un utilisateur AD.' }, (S, b, input, sc) => {
  const targets = flat1(pget(b, 'Identity') ?? (b.pos.length ? b.pos[0] : (input || []))).filter(Boolean);
  const out = [];
  for (const t of targets) {
    const key = isObj(t) ? (t.SamAccountName || t.DistinguishedName) : toStr(t);
    const u = Q.adUser(S.L, key);
    if (!u) { handleCmdError(S, b, sc, noObj(key, 'Set-ADUser')); continue; }
    if (!shouldRun(S, b, sc, u.dn, 'Set')) continue;
    needAd(S, 'Set-ADUser');
    if (pget(b, 'Department') !== undefined) u.department = toStr(pget(b, 'Department'));
    if (pget(b, 'Title') !== undefined) u.title = toStr(pget(b, 'Title'));
    if (pget(b, 'Description') !== undefined) u.description = toStr(pget(b, 'Description'));
    if (pget(b, 'City') !== undefined) u.city = toStr(pget(b, 'City'));
    if (pget(b, 'Office') !== undefined) u.office = toStr(pget(b, 'Office'));
    if (pget(b, 'DisplayName') !== undefined) u.displayName = toStr(pget(b, 'DisplayName'));
    if (pget(b, 'EmailAddress') !== undefined) u.mail = toStr(pget(b, 'EmailAddress'));
    if (pget(b, 'AccountExpirationDate') !== undefined) { const d = toDate(pget(b, 'AccountExpirationDate')); u.accountExpirationDate = d ? d.getTime() : null; }
    if (pget(b, 'ChangePasswordAtLogon') !== undefined) u.mustChange = truthy(pget(b, 'ChangePasswordAtLogon'));
    if (pget(b, 'Enabled') !== undefined) u.enabled = truthy(pget(b, 'Enabled'));
    if (pget(b, 'Manager') !== undefined) {
      const m = Q.adUser(S.L, toStr(pget(b, 'Manager')));
      u.manager = m ? m.dn : null;
    }
    const rep = pget(b, 'Replace');
    if (rep && isObj(rep)) {
      for (const rk of Object.keys(rep)) {
        if (/^department$/i.test(rk)) u.department = toStr(rep[rk]);
        if (/^title$/i.test(rk)) u.title = toStr(rep[rk]);
        if (/^description$/i.test(rk)) u.description = toStr(rep[rk]);
      }
    }
    PW.ev(S.L, 'ad-set-user', { sam: u.sam });
    if (pget(b, 'PassThru')) out.push(mkAdUserObj(u, ['*']));
  }
  return out;
});

def('Remove-ADUser', { syn: 'Remove-ADUser [-Identity] <ADUser> [-Confirm:$false] [-WhatIf]', d: 'Supprime un utilisateur Active Directory.' }, (S, b, input, sc) => {
  const targets = flat1(pget(b, 'Identity') ?? (b.pos.length ? b.pos[0] : (input || []))).filter(Boolean);
  for (const t of targets) {
    const key = isObj(t) ? (t.SamAccountName || t.DistinguishedName) : toStr(t);
    const u = Q.adUser(S.L, key);
    if (!u) { handleCmdError(S, b, sc, noObj(key, 'Remove-ADUser')); continue; }
    if (!shouldRun(S, b, sc, u.dn, 'Remove')) continue;
    needAd(S, 'Remove-ADUser');
    PW.ev(S.L, 'ad-remove', { sam: u.sam });
    S.L.ad.users = S.L.ad.users.filter(x => x !== u);
    S.L.ad.groups.forEach(g => { g.members = g.members.filter(dn => dn !== u.dn); });
  }
  return [];
});

function toggleAdAccount(S, b, input, sc, cmdName, fn) {
  const targets = flat1(pget(b, 'Identity') ?? (b.pos.length ? b.pos[0] : (input || []))).filter(Boolean);
  if (!targets.length) throw new PSError('Missing mandatory parameter: Identity.', { cmd: cmdName });
  const out = [];
  for (const t of targets) {
    const key = isObj(t) ? (t.SamAccountName || t.DistinguishedName) : toStr(t);
    const u = Q.adUser(S.L, key) || null;
    if (!u) { handleCmdError(S, b, sc, noObj(key, cmdName)); continue; }
    if (!shouldRun(S, b, sc, u.dn, 'Set')) continue;
    needAd(S, cmdName);
    fn(u);
    PW.ev(S.L, 'ad-account', { cmd: cmdName, by: S.by, sam: u.sam, enabled: u.enabled, lockedOut: !!u.lockedOut });
    if (pget(b, 'PassThru')) out.push(u.dnsHostName ? null : mkAdUserObj(u, ['*']));
  }
  return out;
}

def('Disable-ADAccount', { syn: 'Disable-ADAccount [-Identity] <ADAccount> [-PassThru] [-WhatIf]', d: 'Désactive un compte utilisateur ou ordinateur AD.' }, (S, b, input, sc) =>
  toggleAdAccount(S, b, input, sc, 'Disable-ADAccount', u => { u.enabled = false; }));

def('Enable-ADAccount', { syn: 'Enable-ADAccount [-Identity] <ADAccount> [-PassThru] [-WhatIf]', d: 'Active un compte utilisateur ou ordinateur AD.' }, (S, b, input, sc) =>
  toggleAdAccount(S, b, input, sc, 'Enable-ADAccount', u => { u.enabled = true; }));

def('Unlock-ADAccount', { syn: 'Unlock-ADAccount [-Identity] <ADAccount> [-PassThru] [-WhatIf]', d: 'Déverrouille un compte AD verrouillé.' }, (S, b, input, sc) =>
  toggleAdAccount(S, b, input, sc, 'Unlock-ADAccount', u => { u.lockedOut = false; }));

def('Set-ADAccountExpiration', { syn: 'Set-ADAccountExpiration [-Identity] <ADAccount> [[-DateTime] <DateTime>] [-WhatIf]', d: 'Fixe la date de fin d\'un compte.' }, (S, b, input, sc) => { const d = toDate(pget(b, 'DateTime') ?? b.pos[1]); return toggleAdAccount(S, b, input, sc, 'Set-ADAccountExpiration', u => { u.accountExpirationDate = d ? d.getTime() : null; }); });

def('Move-ADObject', { syn: 'Move-ADObject [-Identity] <ADObject> -TargetPath <String> [-PassThru] [-WhatIf]', d: 'Déplace un objet Active Directory vers une autre OU.' }, (S, b, input, sc) => {
  const targets = flat1(pget(b, 'Identity') ?? (b.pos.length ? b.pos[0] : (input || []))).filter(Boolean);
  const targetPath = toStr(pget(b, 'TargetPath') ?? b.pos[1] ?? '').trim();
  if (!targetPath) throw new PSError('Missing mandatory parameter: TargetPath.', { cmd: 'Move-ADObject' });
  if (!Q.adOU(S.L, targetPath) && !/^CN=(Users|Computers),DC=aurora,DC=local$/i.test(targetPath)) {
    throw new PSError('Directory object not found', { cmd: 'Move-ADObject' });
  }
  const out = [];
  for (const t of targets) {
    const key = isObj(t) ? (t.DistinguishedName || t.SamAccountName) : toStr(t);
    const obj = Q.adUser(S.L, key) || null;
    if (!obj) { handleCmdError(S, b, sc, new PSError(`Cannot find object '${key}'.`, { cmd: 'Move-ADObject' })); continue; }
    if (!shouldRun(S, b, sc, obj.dn, 'Move')) continue;
    needAd(S, 'Move-ADObject');
    const oldDn = obj.dn;
    const cnPart = oldDn.split(',')[0];
    obj.dn = `${cnPart},${targetPath}`;
    // Mettre à jour les références DN dans les groupes et managers
    for (const g of S.L.ad.groups) g.members = g.members.map(m => m.toLowerCase() === oldDn.toLowerCase() ? obj.dn : m);
    for (const u of S.L.ad.users) if (u.manager && u.manager.toLowerCase() === oldDn.toLowerCase()) u.manager = obj.dn;
    PW.ev(S.L, 'ad-move', { sam: obj.sam, from: oldDn, to: obj.dn });
    if (pget(b, 'PassThru')) out.push(obj.dnsHostName ? null : mkAdUserObj(obj, ['*']));
  }
  return out;
});

def('Search-ADAccount', { syn: 'Search-ADAccount [-LockedOut] [-AccountInactive] [-AccountExpired] [-AccountDisabled] [-TimeSpan <TimeSpan>] [-DateTime <DateTime>] [-UsersOnly] [-ComputersOnly] [-SearchBase <String>]', d: 'Recherche les comptes AD verrouillés, expirés, désactivés ou inactifs.' }, (S, b) => {
  const usersOnly = !!pget(b, 'UsersOnly');
  const compsOnly = !!pget(b, 'ComputersOnly');
  const sb = pget(b, 'SearchBase') ? toStr(pget(b, 'SearchBase')).toLowerCase() : null;
  let pool = [];
  if (!compsOnly) pool.push(...S.L.ad.users.map(u => ({ kind: 'user', o: u })));
  if (sb) pool = pool.filter(x => x.o.dn.toLowerCase().endsWith(sb));

  if (pget(b, 'LockedOut')) pool = pool.filter(x => !!x.o.lockedOut);
  if (pget(b, 'AccountDisabled')) pool = pool.filter(x => !x.o.enabled);
  if (pget(b, 'AccountExpired')) pool = pool.filter(x => x.o.accountExpirationDate && x.o.accountExpirationDate < S.L.wnow);
  if (pget(b, 'AccountInactive')) {
    const cutoff = pget(b, 'DateTime') ? toDate(pget(b, 'DateTime')).getTime()
                 : (S.L.wnow - parseTimeSpanArg(pget(b, 'TimeSpan') || '90.00:00:00'));
    pool = pool.filter(x => !x.o.lastLogon || x.o.lastLogon < cutoff);
  }
  PW.ev(S.L, 'ad-search', { count: pool.length });
  return pool.map(x => x.kind === 'computer' ? null : mkAdUserObj(x.o, ['LastLogonDate', 'LockedOut', 'Department', 'AccountExpirationDate']));
});

def('Get-ADGroup', { syn: 'Get-ADGroup [-Identity <String> | -Filter <String>] [-Properties <String[]>]', d: 'Récupère un ou plusieurs groupes Active Directory.' }, (S, b, input, sc) => {
  const id = pget(b, 'Identity') ?? (!pget(b, 'Filter') ? b.pos[0] : undefined);
  const filter = pget(b, 'Filter');
  const props = propList(pget(b, 'Properties')) || [];
  if (id !== undefined) {
    const g = Q.adGroup(S.L, isObj(id) ? id.SamAccountName : toStr(id));
    if (!g) return handleCmdError(S, b, sc, noObj(toStr(id), 'Get-ADGroup'));
    return [mkAdGroupObj(g, props)];
  }
  const all = S.L.ad.groups.map(g => mkAdGroupObj(g, ['*']));
  return S.L.ad.groups.filter((g, i) => filter ? evalAdFilter(S, sc, filter, all[i]) : true).map(g => mkAdGroupObj(g, props));
});

def('New-ADGroup', { syn: 'New-ADGroup [-Name] <String> [-GroupScope <Global|Universal|DomainLocal>] [-GroupCategory <Security|Distribution>] [-Path <String>] [-Description <String>] [-PassThru]', d: 'Crée un groupe Active Directory.' }, (S, b, input, sc) => {
  const name = toStr(pget(b, 'Name') ?? b.pos[0] ?? '').trim();
  const sam = toStr(pget(b, 'SamAccountName') || name);
  if (!name) throw new PSError('Missing mandatory parameter: Name.', { cmd: 'New-ADGroup' });
  if (Q.adGroup(S.L, sam)) throw new PSError('The specified group already exists', { cmd: 'New-ADGroup' });
  const path = toStr(pget(b, 'Path') || 'OU=Groupes,OU=Aurora,DC=aurora,DC=local');
  const dn = `CN=${name},${path}`;
  if (!shouldRun(S, b, sc, dn, 'New')) return [];
  needAd(S, 'New-ADGroup');
  const g = {
    sam, name, dn, sid: sidOf(S.L.ad.nextRid++), guid: gid('adg:' + sam),
    groupScope: toStr(pget(b, 'GroupScope') || 'Global'),
    groupCategory: toStr(pget(b, 'GroupCategory') || 'Security'),
    description: toStr(pget(b, 'Description') || ''),
    members: [],
  };
  S.L.ad.groups.push(g);
  return pget(b, 'PassThru') ? [mkAdGroupObj(g, ['*'])] : [];
});

def('Get-ADGroupMember', { syn: 'Get-ADGroupMember [-Identity] <ADGroup> [-Recursive]', d: 'Liste les membres d\'un groupe Active Directory.' }, (S, b) => {
  const id = pget(b, 'Identity') ?? b.pos[0];
  const g = Q.adGroup(S.L, isObj(id) ? id.SamAccountName : toStr(id));
  if (!g) throw noObj(toStr(id), 'Get-ADGroupMember');
  return g.members.map(dn => {
    const o = Q.adObjectByDn(S.L, dn);
    if (!o) return null;
    const cls = o.dnsHostName ? 'computer' : o.groupScope ? 'group' : 'user';
    return T('ADPrincipal', {
      DistinguishedName: o.dn,
      Name: o.name,
      objectClass: cls,
      objectGUID: o.guid,
      SamAccountName: o.sam,
      SID: o.sid,
    });
  }).filter(Boolean);
});

def('Add-ADGroupMember', { syn: 'Add-ADGroupMember [-Identity] <ADGroup> [-Members] <ADPrincipal[]> [-PassThru] [-WhatIf]', d: 'Ajoute des membres à un groupe Active Directory.' }, (S, b, input, sc) => {
  const gidArg = pget(b, 'Identity') ?? b.pos[0];
  const g = Q.adGroup(S.L, isObj(gidArg) ? gidArg.SamAccountName : toStr(gidArg));
  if (!g) throw noObj(toStr(gidArg), 'Add-ADGroupMember');
  const members = flat1(pget(b, 'Members') ?? b.pos[1] ?? (input || [])).filter(Boolean);
  if (!members.length) throw new PSError('Missing mandatory parameter: Members.', { cmd: 'Add-ADGroupMember' });
  if (!shouldRun(S, b, sc, g.dn, 'Set')) return [];
  needAd(S, 'Add-ADGroupMember');
  for (const m of members) {
    const key = isObj(m) ? (m.SamAccountName || m.DistinguishedName) : toStr(m);
    const obj = Q.adUser(S.L, key) || null || Q.adGroup(S.L, key);
    if (!obj) { handleCmdError(S, b, sc, noObj(key, 'Add-ADGroupMember')); continue; }
    if (!g.members.some(dn => dn.toLowerCase() === obj.dn.toLowerCase())) g.members.push(obj.dn);
    PW.ev(S.L, 'ad-group-add', { group: g.sam, member: obj.sam });
  }
  return pget(b, 'PassThru') ? [mkAdGroupObj(g, ['*'])] : [];
});

def('Remove-ADGroupMember', { syn: 'Remove-ADGroupMember [-Identity] <ADGroup> [-Members] <ADPrincipal[]> [-Confirm:$false] [-WhatIf]', d: 'Retire des membres d\'un groupe Active Directory.' }, (S, b, input, sc) => {
  const gidArg = pget(b, 'Identity') ?? b.pos[0];
  const g = Q.adGroup(S.L, isObj(gidArg) ? gidArg.SamAccountName : toStr(gidArg));
  if (!g) throw noObj(toStr(gidArg), 'Remove-ADGroupMember');
  const members = flat1(pget(b, 'Members') ?? b.pos[1] ?? (input || [])).filter(Boolean);
  if (!shouldRun(S, b, sc, g.dn, 'Set')) return [];
  needAd(S, 'Remove-ADGroupMember');
  for (const m of members) {
    const key = isObj(m) ? (m.SamAccountName || m.DistinguishedName) : toStr(m);
    const obj = Q.adUser(S.L, key) || null || Q.adGroup(S.L, key);
    if (obj) g.members = g.members.filter(dn => dn.toLowerCase() !== obj.dn.toLowerCase());
  }
  return [];
});

def('Get-ADOrganizationalUnit', { syn: 'Get-ADOrganizationalUnit -Filter <String> [-SearchBase <String>]', d: 'Liste les Unités d\'Organisation Active Directory.' }, (S, b) => {
  const sb = pget(b, 'SearchBase');
  let list = S.L.ad.ous.slice();
  if (sb) list = list.filter(o => o.dn.toLowerCase().endsWith(toStr(sb).toLowerCase()));
  return list.map(o => T('ADOrganizationalUnit', { Name: o.name, DistinguishedName: o.dn, ObjectClass: 'organizationalUnit', ObjectGUID: o.guid }));
});
// ---------------- 9. Tâches planifiées Windows (ScheduledTasks)
def('New-ScheduledTaskAction', { syn: 'New-ScheduledTaskAction -Execute <String> [-Argument <String>] [-WorkingDirectory <String>]', d: 'Définit l\'exécutable et les arguments d\'une tâche planifiée.' }, (S, b) => {
  const exe = toStr(pget(b, 'Execute') ?? b.pos[0] ?? 'pwsh.exe');
  const arg = toStr(pget(b, 'Argument') || '');
  const wd = toStr(pget(b, 'WorkingDirectory') || '');
  return [T('ScheduledTaskAction', { Execute: exe, Arguments: arg, WorkingDirectory: wd })];
});

def('New-ScheduledTaskTrigger', { syn: 'New-ScheduledTaskTrigger [-Daily] [-Weekly] [-Once] [-AtStartup] [-At <String>] [-DaysOfWeek <String[]>]', d: 'Définit le déclencheur horaire d\'une tâche planifiée.' }, (S, b) => {
  const freq = pget(b, 'Daily') ? 'Daily' : pget(b, 'Weekly') ? 'Weekly' : pget(b, 'AtStartup') ? 'AtStartup' : 'Once';
  if (freq !== 'AtStartup' && pget(b, 'At') == null) throw new PSError('Parameter set cannot be resolved using the specified named parameters.', { cmd: 'New-ScheduledTaskTrigger', id: 'AmbiguousParameterSet' });
  const atV = pget(b, 'At'), atRaw = atV instanceof Date ? `${pad(atV.getUTCHours())}:${pad(atV.getUTCMinutes())}` : toStr(atV || '00:00');
  // Normaliser "6:30am", "06:30", DateTime -> "HH:mm"
  let at = atRaw;
  const hm = /(\d{1,2}):(\d{2})\s*(am|pm)?/i.exec(atRaw);
  if (hm) {
    let hh = Number(hm[1]);
    if (hm[3] && hm[3].toLowerCase() === 'pm' && hh < 12) hh += 12;
    if (hm[3] && hm[3].toLowerCase() === 'am' && hh === 12) hh = 0;
    if (hh > 23 || Number(hm[2]) > 59) throw new PSError(`Cannot process argument transformation on parameter 'At'. Cannot convert value "${atRaw}" to type "System.DateTime".`, { cmd: 'New-ScheduledTaskTrigger' });
    at = `${pad(hh)}:${hm[2]}`;
  } else if (/^\d{1,2}\s*(am|pm)$/i.test(atRaw)) { const n = parseInt(atRaw, 10) % 12 + (/pm/i.test(atRaw) ? 12 : 0); at = `${pad(n)}:00`; }
  const days = propList(pget(b, 'DaysOfWeek')) || [];
  return [T('ScheduledTaskTrigger', { Frequency: freq, At: at, DaysOfWeek: days, Enabled: true })];
});

def('New-ScheduledTaskPrincipal', { syn: 'New-ScheduledTaskPrincipal [-UserId] <String> [-LogonType <ServiceAccount|S4U|Password|Interactive>] [-RunLevel <Limited|Highest>]', d: 'Définit le compte de sécurité (SYSTEM, gMSA…) exécutant la tâche.' }, (S, b) => {
  const uid = toStr(pget(b, 'UserId') ?? b.pos[0] ?? 'NT AUTHORITY\\SYSTEM');
  const lt = toStr(pget(b, 'LogonType') || (/SYSTEM|SERVICE/i.test(uid) ? 'ServiceAccount' : 'Interactive'));
  const rl = toStr(pget(b, 'RunLevel') || 'Limited');
  return [T('ScheduledTaskPrincipal', { UserId: uid, LogonType: lt, RunLevel: rl })];
});

def('New-ScheduledTaskSettingsSet', { syn: 'New-ScheduledTaskSettingsSet [-AllowStartIfOnBatteries] [-DontStopIfGoingOnBatteries] [-StartWhenAvailable]', d: 'Options d\'exécution de tâche planifiée.' }, () => [T('ScheduledTaskSettings', { Enabled: true, Hidden: false })]);

def('Register-ScheduledTask', { syn: 'Register-ScheduledTask [-TaskName] <String> [-TaskPath <String>] -Action <Object> -Trigger <Object> [-Principal <Object>] [-User <String>] [-Description <String>] [-Force]', d: 'Enregistre une tâche planifiée sur la machine Windows courante.' }, (S, b, input, sc) => {
  const h = hostOf(S);
  const name = toStr(pget(b, 'TaskName') ?? b.pos[0] ?? '').trim();
  if (!name) throw new PSError('Missing mandatory parameter: TaskName.', { cmd: 'Register-ScheduledTask' });
  let tpath = toStr(pget(b, 'TaskPath') || '\\');
  if (!tpath.startsWith('\\')) tpath = '\\' + tpath;
  if (!tpath.endsWith('\\')) tpath += '\\';
  const act = flat1(pget(b, 'Action'))[0];
  const trg = flat1(pget(b, 'Trigger'))[0];
  if (!act || !trg) throw new PSError('Missing mandatory parameters: Action and Trigger.', { cmd: 'Register-ScheduledTask' });
  const prn = pget(b, 'Principal') || {
    UserId: toStr(pget(b, 'User') || PW.USER),
    LogonType: /SYSTEM|SERVICE/i.test(toStr(pget(b, 'User') || '')) ? 'ServiceAccount' : pget(b, 'Password') ? 'Password' : 'Interactive', // sans précision : seulement quand la personne a une session ouverte
    RunLevel: pget(b, 'RunLevel') ? toStr(pget(b, 'RunLevel')) : 'Limited',
  };
  if (!shouldRun(S, b, sc, `${tpath}${name}`, 'Register-ScheduledTask')) return [];
  const existing = h.tasks.findIndex(t => t.TaskName.toLowerCase() === name.toLowerCase() && t.TaskPath.toLowerCase() === tpath.toLowerCase());
  if (existing >= 0 && !pget(b, 'Force')) {
    throw new PSError('Cannot create a file when that file already exists.', { cmd: 'Register-ScheduledTask' });
  }
  const task = {
    TaskName: name,
    TaskPath: tpath,
    State: 'Ready',
    Execute: act.Execute,
    Arguments: act.Arguments,
    WorkingDirectory: act.WorkingDirectory || '',
    hist: [],
    Trigger: { Frequency: trg.Frequency, At: trg.At, DaysOfWeek: trg.DaysOfWeek || [] },
    Principal: { UserId: prn.UserId, LogonType: prn.LogonType || 'ServiceAccount', RunLevel: prn.RunLevel || 'Limited' },
    LastRunTime: null,
    LastTaskResult: 267011, // SCHED_S_TASK_HAS_NOT_RUN
    NextRunTime: null,
    Author: 'AURORA\\adm-alt01',
    Description: toStr(pget(b, 'Description') || ''),
  };
  task.NextRunTime = nextTask(task, S.L.wnow);
  if (existing >= 0) h.tasks[existing] = task;
  else h.tasks.push(task);
  PW.ev(S.L, 'sched-register', { host: S.host, name, path: tpath });
  return [mkTaskObj(task)];
});

function mkTaskObj(t) {
  return T('ScheduledTask', {
    TaskPath: t.TaskPath,
    TaskName: t.TaskName,
    State: t.State,
    Description: t.Description,
    Author: t.Author,
    Actions: [T('ScheduledTaskAction', { Execute: t.Execute, Arguments: t.Arguments })],
    Triggers: [T('ScheduledTaskTrigger', t.Trigger)],
    Principal: T('ScheduledTaskPrincipal', t.Principal),
  });
}

def('Get-ScheduledTask', { syn: 'Get-ScheduledTask [[-TaskName] <String>] [-TaskPath <String>]', d: 'Liste les tâches planifiées enregistrées.' }, (S, b) => {
  const h = hostOf(S);
  const tn = pget(b, 'TaskName') ?? b.pos[0];
  const tp = pget(b, 'TaskPath');
  let list = h.tasks.slice();
  if (tn) {
    const re = new RegExp('^' + toStr(tn).replace(/\*/g, '.*') + '$', 'i');
    list = list.filter(t => re.test(t.TaskName));
    if (!list.length && !/\*/.test(toStr(tn))) throw new PSError(`No MSFT_ScheduledTask objects found with property 'TaskName' equal to '${toStr(tn)}'.  Verify the value of the property and retry.`, { cmd: 'Get-ScheduledTask' });
  }
  if (tp) {
    const re = new RegExp('^' + toStr(tp).replace(/\\/g, '\\\\').replace(/\*/g, '.*') + '$', 'i');
    list = list.filter(t => re.test(t.TaskPath));
  }
  return list.map(mkTaskObj);
});

// Le planificateur : prochaine heure prévue, puis exécution réelle du script, dans une session à part et sans personne devant l'écran
const DAYN = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
function nextTask(t, from) { const [hh, mm] = String(t.Trigger.At || '00:00').split(':').map(Number); if (t.Trigger.Frequency === 'AtStartup') return null; for (let d = 0; d < 9; d++) { const x = new Date(from + d * D); const at = Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate(), hh, mm); if (at <= from) continue; if (t.Trigger.Frequency === 'Weekly' && t.Trigger.DaysOfWeek.length && !t.Trigger.DaysOfWeek.some(n => String(n).toLowerCase() === DAYN[x.getUTCDay()])) continue; if (t.Trigger.Frequency === 'Once' && d > 1) return null; return at; } return null; }
function runTask(L, t, by) {
  const at = L.wnow, done = (code, note, out) => { t.LastRunTime = at; t.LastTaskResult = code; (t.hist = t.hist || []).unshift({ t: at, code, note, by }); t.hist.length = Math.min(t.hist.length, 20); PW.ev(L, 'sched-start', { name: t.TaskName, result: code, by, out: String(out || '').slice(0, 400) }); return code; };
  const exe = baseName(t.Execute || '').toLowerCase(); if (!/^(pwsh|powershell)(\.exe)?$/.test(exe)) return done(/^(cmd|notepad)/.test(exe) ? 0 : 2147942402, 'Le programme à lancer est introuvable.');
  const fm = /-(?:File|f)\s+(?:"([^"]+)"|(\S+))\s*(.*)$/i.exec(t.Arguments || '') || (/^\s*"?([^"\s-][^"]*?\.ps1)"?\s*()(.*)$/i.exec(t.Arguments || '')); if (!fm) return done(0, 'PowerShell s\'est ouvert, mais aucun script n\'est indiqué après -File.');
  const p = normPath(L, PW.HOST, fm[1] || fm[2], t.WorkingDirectory || 'C:\\Windows\\System32'); if (fsRead(L, PW.HOST, p) == null) return done(exe.startsWith('pwsh') ? 64 : 4294770688, `Script introuvable : ${p}`);
  const r = K.runFile(L, { p, line: fm[3] || '', by: 'task', as: t.Principal.UserId, bypass: /-(?:ExecutionPolicy|ep|ex)\s+Bypass/i.test(t.Arguments) }); return done(r.code, r.code ? 'Le script s\'est arrêté sur une erreur.' : 'Le script est allé au bout.', r.out);
}
G.BSX.winTick = (L, utc) => { const h = L.hosts && L.hosts[PW.HOST]; if (!h || !h.tasks.length || !L.wnow) return; const w = utc + 3600e3; for (const t of h.tasks) { if (t.State === 'Disabled') continue; if (t.NextRunTime == null) t.NextRunTime = nextTask(t, w - 1); if (t.NextRunTime == null || t.NextRunTime > w) continue; const n0 = L.now; L.now = Math.max(n0, utc); const hr = new Date(w).getUTCHours(); if (/Interactive/i.test(t.Principal.LogonType) && (hr < 8 || hr >= 18)) { (t.hist = t.hist || []).unshift({ t: w, code: null, note: `Pas exécutée : personne n'avait ouvert de session (${t.Principal.UserId}).`, by: 'heure' }); PW.ev(L, 'sched-miss', { name: t.TaskName }); } else runTask(L, t, 'heure'); L.now = Math.max(n0, L.now); t.NextRunTime = nextTask(t, w); } };
PW.sched = { nextTask, runTask };

def('Start-ScheduledTask', { syn: 'Start-ScheduledTask [-TaskName] <String>', d: 'Lance une tâche planifiée tout de suite, pour l\'essayer.' }, (S, b) => {
  const h = hostOf(S), tn = toStr(pget(b, 'TaskName') ?? b.pos[0] ?? ''), task = h.tasks.find(t => t.TaskName.toLowerCase() === tn.toLowerCase());
  if (!task) throw new PSError('The system cannot find the file specified.', { cmd: 'Start-ScheduledTask' });
  runTask(S.L, task, 'main'); return [];
});

def('Get-ScheduledTaskInfo', { syn: 'Get-ScheduledTaskInfo [-TaskName] <String>', d: 'Retourne le dernier code retour (LastTaskResult) et la prochaine exécution d\'une tâche.' }, (S, b) => {
  const h = hostOf(S);
  const tn = toStr(pget(b, 'TaskName') ?? b.pos[0] ?? '');
  const task = h.tasks.find(t => t.TaskName.toLowerCase() === tn.toLowerCase());
  if (!task) throw new PSError('The system cannot find the file specified.', { cmd: 'Get-ScheduledTaskInfo' });
  return [T('PSCustomObject', {
    TaskName: task.TaskName,
    TaskPath: task.TaskPath,
    LastRunTime: task.LastRunTime ? new Date(task.LastRunTime) : null,
    LastTaskResult: task.LastTaskResult,
    NextRunTime: task.NextRunTime ? new Date(task.NextRunTime) : null,
    NumberOfMissedRuns: (task.hist || []).filter(x => x.code == null).length,
  })];
});

def('Unregister-ScheduledTask', { syn: 'Unregister-ScheduledTask [-TaskName] <String> [-Confirm:$false]', d: 'Supprime une tâche planifiée.' }, (S, b) => {
  const h = hostOf(S);
  const tn = toStr(pget(b, 'TaskName') ?? b.pos[0] ?? '');
  h.tasks = h.tasks.filter(t => t.TaskName.toLowerCase() !== tn.toLowerCase());
  return [];
});
})(typeof window !== 'undefined' ? window : globalThis);

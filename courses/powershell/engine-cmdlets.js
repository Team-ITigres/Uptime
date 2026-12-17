/* Uptime · PowerShell — moteur, partie 2/4 : sorties et cmdlets locaux.
   Formatage des sorties (vues tableau/liste), constructeurs d'objets, registre des cmdlets et gestion des erreurs,
   cmdlets de découverte, pipeline d'objets, fichiers/CSV/JSON/HTML, système (services, processus, journaux, CIM),
   alias officiels et contrôle de la stratégie d'exécution. */
(function (G) {
'use strict';
const PW = G.PW;
const { MIN, H, D, gid, pad } = PW.util;
const { normPath, baseName, fsNode, fsMkdir, fsWrite, fsRead, fsDelete, fsList } = PW.fs;
const K = PW.core;
const {
  PSError, parseScript, T, isObj, typeFull, fmtDate, isoDate, toDate, makeTimeSpan, truthy, toStr, getProp,
  compare, formatDatePattern, Scope, hostOf, runSB, makeErrorRecord, flat1, pget, execScriptBody
} = K;

// ===================================================================== formatage des sorties PowerShell
const VIEWS = {
  ServiceController: ['Status', 'Name', 'DisplayName', 'StartType'],
  Process: ['Id', 'CPU', 'WS', 'ProcessName'],
  EventLogRecord: ['TimeCreated', 'Id', 'LevelDisplayName', 'Message'],
  FileInfo: ['Mode', 'LastWriteTime', 'Length', 'Name'],
  DirectoryInfo: ['Mode', 'LastWriteTime', 'Length', 'Name'],
  X509Certificate2: ['Thumbprint', 'Subject', 'EnhancedKeyUsageList'],
  Signature: ['SignerCertificate', 'Status', 'StatusMessage', 'Path'],
  PSSession: ['Id', 'Name', 'ComputerName', 'ComputerType', 'State', 'ConfigurationName', 'Transport'],
  MicrosoftGraphUser: ['DisplayName', 'Id', 'Mail', 'UserPrincipalName'],
  MicrosoftGraphGroup: ['DisplayName', 'Id', 'MailNickname', 'Description'],
  MicrosoftGraphSubscribedSku: ['SkuPartNumber', 'SkuId', 'ConsumedUnits', 'PrepaidUnits'],
  MicrosoftGraphDevice: ['DisplayName', 'OperatingSystem', 'TrustType', 'IsCompliant', 'AccountEnabled'],
  MicrosoftGraphApplication: ['DisplayName', 'Id', 'AppId', 'SignInAudience'],
  MicrosoftGraphSignIn: ['CreatedDateTime', 'UserPrincipalName', 'AppDisplayName', 'IPAddress', 'ConditionalAccessStatus'],
  MicrosoftGraphDirectoryObject: ['Id', 'DeletedDateTime'],
  SecretVaultInfo: ['Name', 'ModuleName', 'IsDefaultVault'],
  SecretInformation: ['Name', 'Type', 'VaultName'],
  ScheduledTask: ['TaskPath', 'TaskName', 'State'],
  CommandInfo: ['CommandType', 'Name', 'Version', 'Source'],
  ModuleInfo: ['ModuleType', 'Version', 'PreRelease', 'Name', 'ExportedCommands'],
  GroupInfo: ['Count', 'Name', 'Group'],
  HistoryInfo: ['Id', 'CommandLine'],
  ExecutionPolicyRow: ['Scope', 'ExecutionPolicy'],
  // Vues CIM réelles (CimCmdlets) : PSComputerName en dernière colonne
  Win32_OperatingSystem: ['SystemDirectory', 'Organization', 'BuildNumber', 'RegisteredUser', 'SerialNumber', 'Version', 'PSComputerName'],
  Win32_LogicalDisk: ['DeviceID', 'DriveType', 'ProviderName', 'VolumeName', 'Size', 'FreeSpace', 'PSComputerName'],
  Win32_Service: ['ProcessId', 'Name', 'StartMode', 'State', 'Status', 'ExitCode', 'PSComputerName'],
  Win32_ComputerSystem: ['Name', 'PrimaryOwnerName', 'Domain', 'TotalPhysicalMemory', 'Model', 'Manufacturer', 'PSComputerName'],
};

const LISTVIEW = new Set(['PSSessionConfiguration', 'AuthContext', 'MeasureInfo', 'TimeSpan', 'MicrosoftGraphOrganization']);
// Le module ActiveDirectory ne définit aucune vue tableau : ses objets s'affichent en liste, propriétés triées par nom.
const ADLIST = new Set(['ADDomain', 'ADUser', 'ADGroup', 'ADComputer', 'ADOrganizationalUnit', 'ADPrincipal', 'ADAccount', 'ADObject']);
const ENUM_LIMIT = 4; // $FormatEnumerationLimit
const W = 118;

function cell(v) {
  if (v == null) return '';
  if (v instanceof Date) return fmtDate(v);
  if (Array.isArray(v)) {
    const items = v.slice(0, ENUM_LIMIT).map(x => isObj(x) ? (x.Name || x.SkuId || typeFull(x.__t)) : toStr(x));
    return '{' + items.join(', ') + (v.length > ENUM_LIMIT ? '…' : '') + '}';
  }
  if (isObj(v)) {
    if (v.__t === 'X509Certificate2') return v.Thumbprint;
    if (v.__t === 'MicrosoftGraphLicenseUnitsDetail') return `Enabled=${v.Enabled}`;
    if (v.__t === 'PSCustomObject') return toStr(v);
    if (v.__t === 'Hashtable' || v.__t === 'OrderedDictionary') return '{' + Object.keys(v).join(', ') + '}';
    return toStr(v);
  }
  return toStr(v);
}

// Format-Table : une espace entre colonnes, nombres alignés à droite, troncature « … » au-delà de la largeur.
function fmtTable(objs, cols, minW, leftOnly) {
  if (!objs.length) return '';
  // Chaîne multiligne : seule la première ligne apparaît, suivie de « … » (PowerShell 7).
  const firstLine = t => { const k = t.search(/\r?\n/); return k < 0 ? t : t.slice(0, k).trimEnd() + '…'; };
  const rows = objs.map(o => cols.map(c => firstLine(cell(o == null ? null : getProp(o, c))).replace(/\t/g, ' ')));
  const nums = cols.map((c, i) => !leftOnly && rows.every(r => r[i] === '' || /^-?\d+([.,]\d+)?$/.test(r[i])) && rows.some(r => r[i] !== ''));
  const w = cols.map((c, i) => Math.max(c.length, (minW && minW[i]) || 0, ...rows.map(r => r[i].length)));
  const total = () => w.reduce((a, b) => a + b, 0) + (w.length - 1);
  while (total() > W) {
    const mx = Math.max(...w);
    const j = w.lastIndexOf(mx);
    if (mx <= 10 || j < 0) break;
    w[j] = Math.max(10, w[j] - Math.ceil((total() - W) / 2));
  }
  const fit = (s, n, i) => s.length > n ? s.slice(0, Math.max(1, n - 1)) + '…' : (nums[i] ? s.padStart(n) : s.padEnd(n));
  const lines = [
    '',
    cols.map((c, i) => fit(c, w[i], i)).join(' ').trimEnd(),
    cols.map((c, i) => fit('-'.repeat(c.length), w[i], i)).join(' ').trimEnd(),
  ];
  for (const r of rows) lines.push(r.map((x, i) => fit(x, w[i], i)).join(' ').trimEnd());
  lines.push('');
  return lines.join('\n');
}

function fmtList(objs, cols) {
  const out = [''];
  for (const o of objs) {
    const keys = cols && !cols.includes('*') ? cols : Object.keys(o);
    if (!keys.length) continue;
    const w = Math.max(...keys.map(k => k.length));
    for (const k of keys) {
      out.push(k.padEnd(w) + ' : ' + cell(getProp(o, k)).replace(/\n/g, '\n' + ' '.repeat(w + 3)));
    }
    out.push('');
  }
  return out.join('\n');
}

const fmtObj = text => T('Fmt', { __fmt: true, text });

// Vue par défaut de Get-ChildItem (FileSystem.format.ps1xml), culture fr-FR : un bloc par dossier parent.
function fmtDir(items) {
  const out = [];
  let cur = null;
  for (const it of items) {
    const full = String(it.FullName || it.Name || '');
    const k = Math.max(full.lastIndexOf('\\'), full.lastIndexOf('/'));
    const parent = it.DirectoryName || (k > 0 ? full.slice(0, k) : (k === 0 ? '/' : '')) || '';
    if (parent !== cur) {
      cur = parent;
      out.push('', `    Directory: ${parent}`, '',
        'Mode'.padEnd(7) + ' ' + 'LastWriteTime'.padStart(26) + ' ' + 'Length'.padStart(14) + ' Name',
        '----'.padEnd(7) + ' ' + '-------------'.padStart(26) + ' ' + '------'.padStart(14) + ' ----');
    }
    const d = it.LastWriteTime instanceof Date ? it.LastWriteTime : toDate(it.LastWriteTime);
    const when = d ? `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${(pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes())).padStart(8)}` : '';
    out.push(String(it.Mode || '').padEnd(7) + ' ' + when.padStart(26) + ' ' + (it.Length == null ? '' : String(it.Length)).padStart(14) + ' ' + it.Name);
  }
  out.push('');
  return out.join('\n');
}

// Vue par défaut de Get-Process (PowerShell 7.4+) : mémoire en Mo, CPU en secondes.
const SESSION0 = /^(system|idle|svchost|lsass|services|wininit|csrss|smss|spoolsv|sshd|winrm|ntds|dns|dfsrs|ismserv|w3wp|sqlservr|systemd|cron)$/i;
function fmtProcess(items) {
  const mb = n => (Number(n || 0) / 1048576).toFixed(2);
  const head = [['NPM(K)', 7], ['PM(M)', 8], ['WS(M)', 10], ['CPU(s)', 10], ['Id', 7], ['SI', 3]];
  const remote = items.some(p => p.PSComputerName);
  const nw = remote ? Math.max(11, ...items.map(p => String(p.ProcessName || p.Name || '').length)) : 0;
  const out = ['', head.map(([h, n]) => h.padStart(n)).join(' ') + ' ' + (remote ? 'ProcessName'.padEnd(nw) + ' PSComputerName' : 'ProcessName'),
    head.map(([h, n]) => '-'.repeat(h.length).padStart(n)).join(' ') + ' ' + (remote ? '-----------'.padEnd(nw) + ' --------------' : '-----------')];
  for (const p of items) {
    const name = p.ProcessName || p.Name || '';
    const npm = p.NPM != null ? p.NPM : 8 + (Number(p.Id || 0) % 57);
    const cpu = p.CPU == null ? '' : Number(p.CPU).toFixed(2);
    const si = p.SI != null ? p.SI : (SESSION0.test(name) ? 0 : 1);
    out.push([String(npm).padStart(7), mb(p.PM).padStart(8), mb(p.WS).padStart(10), cpu.padStart(10), String(p.Id).padStart(7), String(si).padStart(3)].join(' ') + ' ' + (remote ? name.padEnd(nw) + ' ' + (p.PSComputerName || '') : name));
  }
  out.push('');
  return out.join('\n');
}

// Objet DateTime affiché seul : format long de la culture fr-FR (dddd d MMMM yyyy HH:mm:ss).
const FR_DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const FR_MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const fmtLongDate = d => `${FR_DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${FR_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;

function render(values) {
  const vals = (values || []).filter(v => v !== undefined && v !== null);
  if (!vals.length) return '';
  const out = [];
  let i = 0;
  while (i < vals.length) {
    const v = vals[i];
    if (isObj(v) && v.__fmt) { out.push(v.text); i++; continue; }
    if (v instanceof Date) { out.push(fmtLongDate(v)); i++; continue; }
    if (!isObj(v)) { out.push(Array.isArray(v) ? v.map(toStr).join('\n') : toStr(v)); i++; continue; }
    const fsT = t => t === 'FileInfo' || t === 'DirectoryInfo';
    let j = i;
    while (j < vals.length && isObj(vals[j]) && !vals[j].__fmt && (vals[j].__t === v.__t || (fsT(v.__t) && fsT(vals[j].__t))) &&
           (v.__t !== 'PSCustomObject' || Object.keys(vals[j]).join(',') === Object.keys(v).join(','))) j++;
    const grp = vals.slice(i, j);
    i = j;
    if (v.__t === 'Hashtable' || v.__t === 'OrderedDictionary') {
      for (const h of grp) out.push(fmtTable(Object.keys(h).map(k => T('Row', { Name: k, Value: h[k] })), ['Name', 'Value'], [30, 0], true));
      continue;
    }
    if (fsT(v.__t)) { out.push(fmtDir(grp)); continue; }
    if (v.__t === 'Process') { out.push(fmtProcess(grp)); continue; }
    if (v.__t === 'X509Certificate2') {
      // Vue du fournisseur Cert: : un bloc par magasin, précédé de « PSParentPath: … »
      const EKU = { CodeSigning: 'Code Signing (1.3.6.1.5.5.7.3.3)', ServerAuthentication: 'Server Authentication (1.3.6.1.5.5.7.3.1)', ClientAuthentication: 'Client Authentication (1.3.6.1.5.5.7.3.2)' };
      for (let k = 0; k < grp.length;) {
        const parent = String(grp[k].PSPath || '').replace(/\\[^\\]*$/, '');
        let m = k;
        while (m < grp.length && String(grp[m].PSPath || '').replace(/\\[^\\]*$/, '') === parent) m++;
        const rows = grp.slice(k, m).map(c => T('Row', { Thumbprint: c.Thumbprint, Subject: c.Subject, EnhancedKeyUsageList: (c.EnhancedKeyUsageList || []).map(e => EKU[e] || e) }));
        out.push((parent ? `\n   PSParentPath: ${parent}\n` : '') + fmtTable(rows, VIEWS.X509Certificate2));
        k = m;
      }
      continue;
    }
    if (v.__t === 'EventLogRecord') {
      // Vue Get-WinEvent : un bloc par fournisseur, précédé de « ProviderName: … »
      for (let k = 0; k < grp.length;) {
        let m = k;
        while (m < grp.length && grp[m].ProviderName === grp[k].ProviderName) m++;
        out.push(`\n   ProviderName: ${grp[k].ProviderName}\n` + fmtTable(grp.slice(k, m), VIEWS.EventLogRecord));
        k = m;
      }
      continue;
    }
    if (LISTVIEW.has(v.__t)) { out.push(fmtList(grp, Object.keys(v).filter(k => k !== 'RunspaceId'))); continue; }
    if (v.__t === 'Signature') {
      // Vue Authenticode : un bloc par dossier, chemin réduit au nom du fichier
      for (let k = 0; k < grp.length;) {
        const dir = f => { const x = String(f.Path || ''); const i = Math.max(x.lastIndexOf('\\'), x.lastIndexOf('/')); return i > 0 ? x.slice(0, i) : ''; };
        let m = k;
        while (m < grp.length && dir(grp[m]) === dir(grp[k])) m++;
        const rows = grp.slice(k, m).map(g => T('Row', { SignerCertificate: g.SignerCertificate, Status: g.Status, StatusMessage: g.StatusMessage, Path: baseName(String(g.Path || '')) }));
        out.push((dir(grp[k]) ? `\n    Directory: ${dir(grp[k])}\n` : '') + fmtTable(rows, VIEWS.Signature));
        k = m;
      }
      continue;
    }
    if (ADLIST.has(v.__t)) {
      for (const o of grp) out.push(fmtList([o], Object.keys(o).sort((a, c) => a.toLowerCase().localeCompare(c.toLowerCase()))));
      continue;
    }
    let cols = VIEWS[v.__t] || Object.keys(v);
    // Résultat distant (Invoke-Command) : PowerShell ajoute la colonne PSComputerName à la vue
    if (VIEWS[v.__t] && v.PSComputerName && !cols.includes('PSComputerName')) cols = cols.concat('PSComputerName');
    if (!VIEWS[v.__t] && cols.length >= 5) out.push(fmtList(grp, cols));
    else out.push(fmtTable(grp, cols));
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/^\n+/, '\n').replace(/\n+$/, '');
}

// ===================================================================== constructeurs d'objets PowerShell du domaine Aurora
function mkServiceObj(s, compName) {
  const o = T('ServiceController', {
    Status: s.Status,
    Name: s.Name,
    DisplayName: s.DisplayName,
    StartType: s.StartType,
    ServiceName: s.Name,
    CanStop: s.Status === 'Running',
  });
  if (compName) o.PSComputerName = compName;
  return o;
}

function mkProcessObj(p, compName) {
  const o = T('Process', {
    Id: p.Id,
    ProcessName: p.ProcessName,
    Name: p.ProcessName,
    CPU: p.CPU,
    WS: p.WS,
    WorkingSet64: p.WS,
    PM: Math.round(p.WS * 1.15),
    Path: p.Path,
    StartTime: new Date(p.StartTime),
  });
  if (compName) o.PSComputerName = compName;
  return o;
}

function mkFileObj(node) {
  const name = baseName(node.path);
  const extIdx = name.lastIndexOf('.');
  if (node.t === 'd') {
    return T('DirectoryInfo', {
      Mode: 'd----',
      LastWriteTime: new Date(node.mtime),
      Length: null,
      Name: name,
      FullName: node.path,
      PSIsContainer: true,
    });
  }
  return T('FileInfo', {
    Mode: '-a---',
    LastWriteTime: new Date(node.mtime),
    Length: node.c ? node.c.length : (node.size || 0),
    Name: name,
    BaseName: extIdx > 0 ? name.slice(0, extIdx) : name,
    Extension: extIdx >= 0 ? name.slice(extIdx) : '',
    DirectoryName: PW.fs.parentPath(null, 'ADM-QL01', node.path) || '',
    FullName: node.path,
    PSIsContainer: false,
  });
}

function mkCertObj(c) {
  return T('X509Certificate2', {
    Thumbprint: c.thumbprint,
    Subject: c.subject,
    Issuer: c.issuer,
    NotBefore: new Date(c.notBefore),
    NotAfter: new Date(c.notAfter),
    HasPrivateKey: !!c.hasPrivateKey,
    EnhancedKeyUsageList: c.eku.slice(),
    PSPath: `Microsoft.PowerShell.Security\\Certificate::${c.store}\\${c.thumbprint}`,
  });
}

function mkAdUserObj(u, extraProps) {
  const wantAll = extraProps && extraProps.includes('*');
  const want = new Set((extraProps || []).map(p => p.toLowerCase()));
  const has = p => wantAll || want.has(p.toLowerCase());
  const o = T('ADUser', {
    DistinguishedName: u.dn,
    Enabled: u.enabled,
    GivenName: u.givenName,
    Name: u.name,
    ObjectClass: 'user',
    ObjectGUID: u.guid,
    SamAccountName: u.sam,
    SID: u.sid,
    Surname: u.surname,
    UserPrincipalName: u.upn,
  });
  if (has('Department')) o.Department = u.department || null;
  if (has('Title')) o.Title = u.title || null;
  if (has('DisplayName')) o.DisplayName = u.displayName || u.name;
  if (has('Mail') || has('EmailAddress')) { o.Mail = u.mail || null; o.EmailAddress = u.mail || null; }
  if (has('City')) o.City = u.city || null;
  if (has('Office') || has('PhysicalDeliveryOfficeName')) o.Office = u.office || null;
  if (has('Company')) o.Company = u.company || null;
  if (has('Manager')) o.Manager = u.manager || null;
  if (has('LockedOut')) o.LockedOut = !!u.lockedOut;
  if (has('LastLogonDate')) o.LastLogonDate = u.lastLogon ? new Date(u.lastLogon) : null;
  if (has('PasswordLastSet')) o.PasswordLastSet = u.pwdLastSet ? new Date(u.pwdLastSet) : null;
  if (has('PasswordNeverExpires')) o.PasswordNeverExpires = !!u.passwordNeverExpires;
  if (has('PasswordExpired')) o.PasswordExpired = !!u.passwordExpired;
  if (has('AccountExpirationDate')) o.AccountExpirationDate = u.accountExpirationDate ? new Date(u.accountExpirationDate) : null;
  if (has('Created') || has('whenCreated')) o.Created = new Date(u.created);
  if (has('Description')) o.Description = u.description || null;
  return o;
}

function mkAdGroupObj(g, extraProps) {
  const wantAll = extraProps && extraProps.includes('*');
  const want = new Set((extraProps || []).map(p => p.toLowerCase()));
  const o = T('ADGroup', {
    DistinguishedName: g.dn,
    GroupCategory: g.groupCategory,
    GroupScope: g.groupScope,
    Name: g.name,
    ObjectClass: 'group',
    ObjectGUID: g.guid,
    SamAccountName: g.sam,
    SID: g.sid,
  });
  if (wantAll || want.has('description')) o.Description = g.description;
  if (wantAll || want.has('members')) o.Members = g.members.slice();
  return o;
}

function mkAdComputerObj(c, extraProps) {
  const wantAll = extraProps && extraProps.includes('*');
  const want = new Set((extraProps || []).map(p => p.toLowerCase()));
  const o = T('ADComputer', {
    DistinguishedName: c.dn,
    DNSHostName: c.dnsHostName,
    Enabled: c.enabled,
    Name: c.name,
    ObjectClass: 'computer',
    ObjectGUID: c.guid,
    SamAccountName: c.sam,
    SID: c.sid,
  });
  if (wantAll || want.has('operatingsystem')) o.OperatingSystem = c.operatingSystem;
  if (wantAll || want.has('ipv4address')) o.IPv4Address = c.ipv4Address;
  if (wantAll || want.has('lastlogondate')) o.LastLogonDate = new Date(c.lastLogon);
  return o;
}

const MG_USER_DEF = ['Id', 'DisplayName', 'UserPrincipalName', 'Mail', 'GivenName', 'Surname', 'JobTitle', 'OfficeLocation'];
function mkMgUserObj(u, props) {
  const want = props ? props.map(p => p.toLowerCase()) : null;
  const full = {
    Id: u.id,
    DisplayName: u.displayName,
    UserPrincipalName: u.upn,
    Mail: u.mail || null,
    GivenName: u.givenName || null,
    Surname: u.surname || null,
    JobTitle: u.jobTitle || null,
    OfficeLocation: u.office || null,
    AccountEnabled: u.enabled,
    Department: u.department || null,
    City: u.city || null,
    Country: u.country || null,
    UsageLocation: u.usageLocation || null,
    UserType: u.userType || 'Member',
    MailNickname: u.mailNickname,
    OnPremisesSyncEnabled: u.onPremSync ? true : null,
    OnPremisesSamAccountName: u.onPremSam || null,
    OnPremisesDistinguishedName: u.onPremDn || null,
    CreatedDateTime: new Date(u.created),
    SignInActivity: T('MicrosoftGraphSignInActivity', {
      LastSignInDateTime: u.lastSignIn ? new Date(u.lastSignIn) : null,
    }),
    AssignedLicenses: (u.licenses || []).map(sku => T('MicrosoftGraphAssignedLicense', {
      SkuId: sku === 'SPE_E3' ? PW.SKU_E3 : sku === 'SPE_F1' ? PW.SKU_F3 : sku === 'AAD_PREMIUM' ? PW.SKU_P1 : sku,
      DisabledPlans: [],
    })),
  };
  const o = T('MicrosoftGraphUser', {});
  for (const k of Object.keys(full)) {
    const inc = want ? (want.includes(k.toLowerCase()) || k === 'Id') : MG_USER_DEF.includes(k);
    o[k] = inc ? full[k] : null;
  }
  return o;
}

function mkMgGroupObj(g) {
  return T('MicrosoftGraphGroup', {
    Id: g.id,
    DisplayName: g.displayName,
    Description: g.description || null,
    MailNickname: g.mailNickname,
    Mail: g.mail || null,
    MailEnabled: !!g.mailEnabled,
    SecurityEnabled: !!g.securityEnabled,
    GroupTypes: g.groupTypes.slice(),
    MembershipRule: g.membershipRule || null,
    MembershipRuleProcessingState: g.processingState || null,
  });
}

// ===================================================================== registre des cmdlets PowerShell 7
const C = {};
function def(name, help, fn) {
  C[name.toLowerCase()] = { name, help, f: fn };
}

// Pré-charger la doc riche de PW.CMD_DOCS
const DOC_BY_NAME = {};
for (const d of PW.CMD_DOCS || []) DOC_BY_NAME[d.name.toLowerCase()] = d;

function shouldRun(S, b, sc, target, action) {
  const whatIf = !!(pget(b, 'WhatIf') || sc.get('whatifpreference'));
  if (whatIf) {
    S.sideOut.push(`What if: Performing the operation "${action}" on target "${target}".`);
    PW.ev(S.L, 'whatif', { cmd: action, target: String(target) });
    return false;
  }
  return true;
}

function handleCmdError(S, b, sc, err) {
  const ea = String(pget(b, 'ErrorAction', 'ea') || sc.get('erroractionpreference') || 'Continue').toLowerCase();
  const evName = pget(b, 'ErrorVariable', 'ev');
  if (evName) {
    const clean = String(evName).replace(/^\+/, '');
    const prev = String(evName).startsWith('+') ? (sc.get(clean) || []) : [];
    sc.set(clean, [].concat(prev, [makeErrorRecord(err)]));
  }
  if (ea === 'silentlycontinue' || ea === 'ignore') {
    if (ea !== 'ignore') S.errors.push(err);
    S.lastOk = false;
    return [];
  }
  if (ea === 'stop') throw err;
  // Continue : affiche l'erreur non-terminante dans sideErr et continue le pipeline !
  S.errors.push(err);
  S.sideErr.push(errText(err));
  S.lastOk = false;
  return [];
}

function errText(e) {
  if (e && e.parse) {
    const src = (e.src || '').split('\n')[0];
    const pos = Math.max(0, Math.min(e.pos || 0, src.length));
    const len = Math.max(1, Math.min(e.len || 1, src.length - pos || 1));
    return [
      'ParserError:',
      'Line |',
      '   1 |  ' + src,
      '     |  ' + ' '.repeat(pos) + '~'.repeat(len),
      '     | ' + e.message,
    ].join('\n');
  }
  const exType = { RuntimeException: 'RuntimeException', ScriptHalted: 'Exception' };
  const prefix = e && e.cmd ? e.cmd + ': ' : (e && exType[e.id] ? exType[e.id] + ': ' : '');
  const head = prefix + (e && e.message ? e.message : String(e));
  if (e && e.graph && e.status) {
    return [head, '', `Status: ${e.status}`, `ErrorCode: ${e.code}`].join('\n');
  }
  return head;
}


// ---------------- 1. Découverte & réflexion (Get-Help, Get-Command, Get-Member, Get-Module)
def('Get-Help', { syn: 'Get-Help [[-Name] <String>] [-Examples] [-Full] [-Detailed]', d: 'Affiche l\'aide PowerShell 7 des cmdlets et fonctions disponibles.' }, (S, b) => {
  const n = toStr(pget(b, 'Name') ?? b.pos[0] ?? '').trim();
  PW.ev(S.L, 'help', { target: n || 'root' });
  if (!n) {
    return [fmtObj([
      '',
      'TOPIC',
      '    PowerShell 7.5 Help System — Aurora Infrastructure Lab',
      '',
      'SHORT DESCRIPTION',
      '    Explore cmdlets with Get-Command, inspect syntax with Get-Help <Cmdlet> -Examples,',
      '    and discover object properties/methods with <Command> | Get-Member.',
      '',
      'EXAMPLES',
      '    Get-Help Get-ADUser -Examples',
      '    Get-Help Invoke-Command -Full',
      '    Get-Command -Module ActiveDirectory',
      '    Get-Service | Get-Member',
      '',
    ].join('\n'))];
  }
  const key = ALIASES[n.toLowerCase()] || n.toLowerCase();
  const c = C[key];
  const fn = S.funcs[n.toLowerCase()];
  if (!c && !fn) throw new PSError(`Get-Help could not find ${n} in a help file in this session.`, { cmd: 'Get-Help' });
  if (fn) {
    const pNames = (fn.body.params || []).map(p => `[-${p.name}${p.type ? ' <' + p.type + '>' : ''}]`).join(' ');
    return [fmtObj(`\nNAME\n    ${fn.name}\n\nSYNTAX\n    ${fn.name} ${pNames}${fn.body.shouldProcess ? ' [-WhatIf] [-Confirm]' : ''}\n`)];
  }
  const doc = DOC_BY_NAME[key] || { name: c.name, mod: 'Microsoft.PowerShell.Core', syn: c.help.syn || c.name, desc: c.help.d || '', ex: c.help.ex || [] };
  const lines = [
    '',
    'NAME',
    '    ' + c.name,
    '',
    'MODULE',
    '    ' + (doc.mod || 'Microsoft.PowerShell.Core'),
    '',
    'SYNOPSIS',
    '    ' + (doc.desc || c.help.d || ''),
    '',
    'SYNTAX',
    '    ' + (doc.syn || c.help.syn || c.name),
    '',
  ];
  if ((doc.ex && doc.ex.length) && (pget(b, 'Examples') || pget(b, 'Full') || pget(b, 'Detailed') || true)) {
    lines.push('EXAMPLES');
    doc.ex.forEach((ex, i) => {
      lines.push(`    -------------------------- EXAMPLE ${i + 1} --------------------------`);
      lines.push(`    PS> ${ex}`, '');
    });
  }
  return [fmtObj(lines.join('\n'))];
});

const MODULES_CATALOG = {
  'Microsoft.PowerShell.Core': ['Get-Help', 'Get-Command', 'Get-Module', 'Import-Module', 'Where-Object', 'ForEach-Object', 'New-PSSession', 'Remove-PSSession', 'Get-PSSession', 'Enter-PSSession', 'Exit-PSSession', 'Invoke-Command', 'New-PSSessionConfigurationFile', 'New-PSRoleCapabilityFile', 'Test-PSSessionConfigurationFile', 'Register-PSSessionConfiguration', 'Get-PSSessionConfiguration', 'Unregister-PSSessionConfiguration', 'Get-History'],
  'Microsoft.PowerShell.Utility': ['Get-Member', 'Select-Object', 'Sort-Object', 'Group-Object', 'Measure-Object', 'Compare-Object', 'Tee-Object', 'Format-Table', 'Format-List', 'Out-Host', 'Out-File', 'Out-Null', 'Out-String', 'Export-Csv', 'Import-Csv', 'ConvertTo-Csv', 'ConvertFrom-Csv', 'ConvertTo-Json', 'ConvertFrom-Json', 'ConvertTo-Html', 'Write-Host', 'Write-Output', 'Write-Warning', 'Write-Verbose', 'Write-Error', 'Get-Date', 'New-TimeSpan', 'Get-Random', 'Start-Sleep', 'Read-Host'],
  'Microsoft.PowerShell.Management': ['Get-Service', 'Start-Service', 'Stop-Service', 'Restart-Service', 'Set-Service', 'Get-Process', 'Stop-Process', 'Get-ChildItem', 'Get-Item', 'Get-Content', 'Set-Content', 'Add-Content', 'New-Item', 'Remove-Item', 'Copy-Item', 'Move-Item', 'Test-Path', 'Set-Location', 'Get-Location', 'Clear-Host', 'Test-Connection'],
  'Microsoft.PowerShell.Diagnostics': ['Get-WinEvent'],
  'CimCmdlets': ['Get-CimInstance', 'New-CimSession'],
  'Microsoft.PowerShell.Security': ['Get-ExecutionPolicy', 'Set-ExecutionPolicy', 'Get-AuthenticodeSignature', 'Set-AuthenticodeSignature', 'ConvertTo-SecureString', 'New-Object', 'Get-Credential'],
  'Microsoft.PowerShell.SecretManagement': ['Register-SecretVault', 'Get-SecretVault', 'Unregister-SecretVault', 'Set-Secret', 'Get-Secret', 'Get-SecretInfo', 'Remove-Secret', 'Test-SecretVault'],
  'ActiveDirectory': ['Get-ADDomain', 'Get-ADUser', 'New-ADUser', 'Set-ADUser', 'Remove-ADUser', 'Enable-ADAccount', 'Disable-ADAccount', 'Unlock-ADAccount', 'Search-ADAccount', 'Move-ADObject', 'Get-ADGroup', 'New-ADGroup', 'Get-ADGroupMember', 'Add-ADGroupMember', 'Remove-ADGroupMember', 'Get-ADComputer', 'Get-ADOrganizationalUnit', 'New-ADOrganizationalUnit'],
  'Microsoft.Graph.Authentication': ['Connect-MgGraph', 'Disconnect-MgGraph', 'Get-MgContext'],
  'Microsoft.Graph.Users': ['Get-MgUser', 'New-MgUser', 'Update-MgUser', 'Remove-MgUser', 'Get-MgUserLicenseDetail', 'Get-MgUserMemberOf'],
  'Microsoft.Graph.Users.Actions': ['Set-MgUserLicense', 'Revoke-MgUserSignInSession'],
  'Microsoft.Graph.Groups': ['Get-MgGroup', 'New-MgGroup', 'Update-MgGroup', 'Remove-MgGroup', 'Get-MgGroupMember', 'New-MgGroupMember', 'Remove-MgGroupMemberDirectoryObjectByRef'],
  'Microsoft.Graph.Identity.DirectoryManagement': ['Get-MgOrganization', 'Get-MgSubscribedSku', 'Get-MgDevice'],
  'Microsoft.Graph.Applications': ['Get-MgApplication'],
  'Microsoft.Graph.Reports': ['Get-MgAuditLogSignIn'],
  'ScheduledTasks': ['New-ScheduledTaskAction', 'New-ScheduledTaskTrigger', 'New-ScheduledTaskPrincipal', 'New-ScheduledTaskSettingsSet', 'Register-ScheduledTask', 'Get-ScheduledTask', 'Start-ScheduledTask', 'Unregister-ScheduledTask'],
};

// Versions et types tels que Get-Module / Get-Command les affichent sous PowerShell 7.5.
const MOD_META = {
  'Microsoft.PowerShell.Core': ['Manifest', '7.5.4.0'],
  'Microsoft.PowerShell.SecretManagement': ['Binary', '1.1.2'],
  'ActiveDirectory': ['Manifest', '1.0.1.0'],
  'ScheduledTasks': ['Manifest', '1.0.0.0'],
  'CimCmdlets': ['Binary', '7.0.0.0'],
};
const modMeta = m => /^Microsoft\.Graph/.test(m) ? ['Manifest', '2.25.0'] : (MOD_META[m] || ['Manifest', '7.0.0.0']);

def('Get-Command', { syn: 'Get-Command [[-Name] <String>] [-Verb <String>] [-Noun <String>] [-Module <String>]', d: 'Liste les cmdlets, fonctions et alias.' }, (S, b) => {
  const mod = pget(b, 'Module'), name = pget(b, 'Name') ?? b.pos[0], verb = pget(b, 'Verb'), noun = pget(b, 'Noun');
  PW.ev(S.L, 'gcm', { name: name || '', mod: mod || '', verb: verb || '', noun: noun || '' });
  let list = [];
  for (const [m, cmds] of Object.entries(MODULES_CATALOG)) {
    for (const c of cmds) list.push({ type: /^Microsoft\.Graph|ScheduledTasks/.test(m) ? 'Function' : 'Cmdlet', name: c, ver: modMeta(m)[1], src: m });
  }
  for (const fn of Object.values(S.funcs)) {
    list.push({ type: 'Function', name: fn.name, ver: fn.modVer || '1.0.0', src: fn.modName || '' });
  }
  if (mod) {
    const re = new RegExp('^' + toStr(mod).replace(/\./g, '\\.').replace(/\*/g, '.*') + '$', 'i');
    list = list.filter(x => re.test(x.src));
  }
  if (name) {
    const target = ALIASES[toStr(name).toLowerCase()] && !/\*/.test(toStr(name)) ? C[ALIASES[toStr(name).toLowerCase()]].name : toStr(name);
    const re = new RegExp('^' + target.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i');
    list = list.filter(x => re.test(x.name));
    if (!list.length && !/\*/.test(toStr(name))) {
      throw new PSError(`The term '${name}' is not recognized as a name of a cmdlet, function, script file, or executable program.`, { cmd: 'Get-Command' });
    }
  }
  if (verb) {
    const re = new RegExp('^' + toStr(verb).replace(/\*/g, '.*') + '-', 'i');
    list = list.filter(x => re.test(x.name));
  }
  if (noun) {
    const re = new RegExp('-' + toStr(noun).replace(/\*/g, '.*') + '$', 'i');
    list = list.filter(x => re.test(x.name));
  }
  return list.map(x => T('CommandInfo', { CommandType: x.type, Name: x.name, Version: x.ver, Source: x.src }));
});

def('Get-Member', { syn: 'Get-Member [[-Name] <String>] [-MemberType <String>]', d: 'Inspecte le TypeName, les propriétés et les méthodes des objets du pipeline.' }, (S, b, input) => {
  const sample = (input || []).find(x => x !== null && x !== undefined);
  if (sample === undefined) throw new PSError('You must specify an object for the Get-Member cmdlet.', { cmd: 'Get-Member' });
  const mt = toStr(pget(b, 'MemberType') || '').toLowerCase();
  const filterName = pget(b, 'Name') ?? b.pos[0];
  const nameRe = filterName ? new RegExp('^' + toStr(filterName).replace(/\*/g, '.*') + '$', 'i') : null;
  const tName = sample instanceof Date ? 'System.DateTime' : typeof sample === 'string' ? 'System.String' : typeof sample === 'number' ? 'System.Int32' : isObj(sample) ? typeFull(sample.__t) : 'System.Object';
  PW.ev(S.L, 'gm', { typeName: tName });
  const rows = [];
  if (!mt || /method|all/.test(mt)) {
    const methods = sample instanceof Date ? ['AddDays', 'AddHours', 'AddMinutes', 'ToString', 'GetType']
      : typeof sample === 'string' ? ['Contains', 'EndsWith', 'Replace', 'Split', 'StartsWith', 'Substring', 'ToLower', 'ToUpper', 'Trim', 'GetType']
      : ['Equals', 'GetHashCode', 'GetType', 'ToString'];
    const SIG = {
      Equals: 'bool Equals(System.Object obj)', GetHashCode: 'int GetHashCode()', GetType: 'type GetType()',
      ToString: typeof sample === 'string' ? 'string ToString(), string ToString(System.IFormatProvider provider)' : sample instanceof Date ? 'string ToString(), string ToString(string format), string ToString(System.IFormatProvider provider)…' : 'string ToString()',
      AddDays: 'datetime AddDays(double value)', AddHours: 'datetime AddHours(double value)', AddMinutes: 'datetime AddMinutes(double value)',
      Contains: 'bool Contains(string value), bool Contains(char value)…', EndsWith: 'bool EndsWith(string value), bool EndsWith(char value)…',
      Replace: 'string Replace(string oldValue, string newValue), string Replace(char oldChar, char newChar)…',
      Split: 'string[] Split(char separator, System.StringSplitOptions options), string[] Split(string separator)…',
      StartsWith: 'bool StartsWith(string value), bool StartsWith(char value)…', Substring: 'string Substring(int startIndex), string Substring(int startIndex, int length)',
      ToLower: 'string ToLower(), string ToLower(cultureinfo culture)', ToUpper: 'string ToUpper(), string ToUpper(cultureinfo culture)', Trim: 'string Trim(), string Trim(char trimChar)…',
    };
    for (const m of methods) rows.push(T('MemberRow', { Name: m, MemberType: 'Method', Definition: SIG[m] || `${m}()` }));
  }
  if (!mt || /property|noteproperty|all/.test(mt)) {
    if (isObj(sample)) {
      const mType = sample.__t === 'PSCustomObject' ? 'NoteProperty' : 'Property';
      for (const k of Object.keys(sample)) {
        const val = sample[k];
        const PT = { Status: 'System.ServiceProcess.ServiceControllerStatus', StartType: 'System.ServiceProcess.ServiceStartMode' };
        const vt = (sample.__t === 'ServiceController' && PT[k]) || (val instanceof Date ? 'datetime' : typeof val === 'boolean' ? 'bool' : typeof val === 'number' ? (Number.isInteger(val) ? (Math.abs(val) > 2147483647 ? 'long' : 'int') : 'double') : Array.isArray(val) ? 'System.Object[]' : isObj(val) ? typeFull(val.__t) : 'string');
        const def = mType === 'NoteProperty' ? `${vt} ${k}=${cell(val)}` : `${vt} ${k} {get;}`;
        rows.push(T('MemberRow', { Name: k, MemberType: mType, Definition: def }));
      }
    } else if (typeof sample === 'string') {
      rows.push(T('MemberRow', { Name: 'Length', MemberType: 'Property', Definition: 'int Length {get;}' }));
    } else if (sample instanceof Date) {
      for (const k of ['Date', 'Day', 'DayOfWeek', 'Hour', 'Minute', 'Month', 'Second', 'Year']) {
        rows.push(T('MemberRow', { Name: k, MemberType: 'Property', Definition: `int ${k} {get;}` }));
      }
    }
  }
  const filtered = nameRe ? rows.filter(r => nameRe.test(r.Name)) : rows;
  filtered.sort((a, c) => a.Name.localeCompare(c.Name));
  return [fmtObj(`\n   TypeName: ${tName}\n` + fmtTable(filtered, ['Name', 'MemberType', 'Definition']))];
});

def('Get-Module', { syn: 'Get-Module [[-Name] <String>] [-ListAvailable]', d: 'Liste les modules chargés ou disponibles.' }, (S, b) => {
  const filter = pget(b, 'Name') ?? b.pos[0];
  const re = filter ? new RegExp('^' + toStr(filter).replace(/\./g, '\\.').replace(/\*/g, '.*') + '$', 'i') : null;
  let mods = Object.entries(MODULES_CATALOG).map(([name, cmds]) => ({
    type: modMeta(name)[0],
    ver: modMeta(name)[1],
    name,
    cmds,
  }));
  for (const um of Object.values(S.userModules || {})) {
    mods.push({ type: 'Script', ver: um.version || '1.0.0', name: um.name, cmds: um.exported });
  }
  if (!pget(b, 'ListAvailable') && !filter) {
    mods = mods.filter(m => !/^Microsoft\.Graph\./.test(m.name) || m.name === 'Microsoft.Graph.Authentication' || S.L.graph.connected);
  }
  if (re) mods = mods.filter(m => re.test(m.name));
  return mods.map(m => T('ModuleInfo', { ModuleType: m.type, Version: m.ver, Name: m.name, ExportedCommands: m.cmds }));
});

def('Import-Module', { syn: 'Import-Module [-Name] <String> [-Force]', d: 'Charge un module installé ou un fichier .psm1 / .psd1 local.' }, (S, b) => {
  const target = toStr(pget(b, 'Name') ?? b.pos[0] ?? '').trim();
  if (!target) throw new PSError('Cannot process command because of missing parameter: Name.', { cmd: 'Import-Module' });
  // Est-ce un module standard ?
  if (Object.keys(MODULES_CATALOG).some(m => m.toLowerCase() === target.toLowerCase() || (target.toLowerCase() === 'microsoft.graph' && m.startsWith('Microsoft.Graph')))) {
    PW.ev(S.L, 'import-module', { name: target });
    return [];
  }
  // Chercher dans le chemin donné ou dans C:\Scripts\Modules\<Name>
  const candidates = [
    target,
    target.endsWith('.psm1') || target.endsWith('.psd1') ? target : `${target}\\${baseName(target)}.psd1`,
    `${target}\\${baseName(target)}.psm1`,
    `C:\\Scripts\\Modules\\${target}\\${target}.psd1`,
    `C:\\Scripts\\Modules\\${target}\\${target}.psm1`,
    `C:\\Scripts\\Modules\\${target}.psm1`,
  ];
  let foundNode = null;
  for (const c of candidates) {
    const n = fsNode(S.L, S.host, c, S.cwd);
    if (n && n.t === 'f') { foundNode = n; break; }
  }
  if (!foundNode) throw new PSError(`The specified module '${target}' was not loaded because no valid module file was found in any module directory.`, { cmd: 'Import-Module' });

  let psmPath = foundNode.path;
  let modVersion = '1.0.0';
  let exportFilter = null;
  if (/\.psd1$/i.test(foundNode.path)) {
    const manifest = PW.parsePsDataText(foundNode.c);
    modVersion = manifest.ModuleVersion || '1.0.0';
    if (manifest.FunctionsToExport && manifest.FunctionsToExport.length && !manifest.FunctionsToExport.includes('*')) {
      exportFilter = manifest.FunctionsToExport.map(x => x.toLowerCase());
    }
    const dir = PW.fs.parentPath(S.L, S.host, foundNode.path);
    const rootMod = manifest.RootModule || baseName(foundNode.path).replace(/\.psd1$/i, '.psm1');
    psmPath = normPath(S.L, S.host, rootMod, dir);
  }
  const psmText = fsRead(S.L, S.host, psmPath, S.cwd);
  if (psmText == null) throw new PSError(`RootModule '${psmPath}' referenced by manifest was not found.`, { cmd: 'Import-Module' });
  checkPolicyForFile(S, psmPath, psmText, 'Import-Module');

  const modName = baseName(psmPath).replace(/\.(psm1|psd1)$/i, '');
  const modScope = new Scope(S, S.rootScope, {});
  const body = parseScript(psmText);
  const beforeFns = new Set(Object.keys(S.funcs));
  execScriptBody(modScope, body, { named: {}, pos: [] }, null, modName);
  const exported = [];
  for (const k of Object.keys(S.funcs)) {
    if (!beforeFns.has(k) || S.funcs[k].modName === modName) {
      if (exportFilter && !exportFilter.includes(k)) {
        delete S.funcs[k];
      } else {
        S.funcs[k].modName = modName;
        S.funcs[k].modVer = modVersion;
        exported.push(S.funcs[k].name);
      }
    }
  }
  S.userModules = S.userModules || {};
  S.userModules[modName.toLowerCase()] = { name: modName, version: modVersion, path: foundNode.path, exported };
  PW.ev(S.L, 'import-module', { name: modName, path: foundNode.path, exported });
  return pget(b, 'PassThru') ? [T('ModuleInfo', { ModuleType: 'Script', Version: modVersion, Name: modName, ExportedCommands: exported })] : [];
});

def('Test-ModuleManifest', { syn: 'Test-ModuleManifest [-Path] <String>', d: 'Valide un fichier manifeste de module .psd1.' }, (S, b) => {
  const p = toStr(pget(b, 'Path') ?? b.pos[0] ?? '');
  const txt = fsRead(S.L, S.host, p, S.cwd);
  if (txt == null) throw new PSError(`Cannot find path '${p}' because it does not exist.`, { cmd: 'Test-ModuleManifest' });
  const m = PW.parsePsDataText(txt);
  if (!m.ModuleVersion) throw new PSError(`The module manifest '${p}' is missing required key 'ModuleVersion'.`, { cmd: 'Test-ModuleManifest' });
  const modName = baseName(p).replace(/\.psd1$/i, '');
  return [T('ModuleInfo', { ModuleType: 'Manifest', Version: m.ModuleVersion, Name: modName, ExportedCommands: m.FunctionsToExport || [] })];
});

def('New-ModuleManifest', { syn: 'New-ModuleManifest [-Path] <String> [-RootModule <String>] [-ModuleVersion <String>] [-Author <String>] [-FunctionsToExport <String[]>]', d: 'Crée un fichier manifeste .psd1.' }, (S, b) => {
  const p = toStr(pget(b, 'Path') ?? b.pos[0] ?? '');
  if (!p) throw new PSError('Missing mandatory parameter: Path.', { cmd: 'New-ModuleManifest' });
  const root = toStr(pget(b, 'RootModule') || baseName(p).replace(/\.psd1$/i, '.psm1'));
  const ver = toStr(pget(b, 'ModuleVersion') || '1.0.0');
  const auth = toStr(pget(b, 'Author') || 'Quentin Lemaire (Aurora IT)');
  const fns = pget(b, 'FunctionsToExport');
  const fnArr = fns ? (Array.isArray(fns) ? fns : String(fns).split(',')).map(x => `'${String(x).trim()}'`).join(', ') : "'*'";
  const content = `@{\n    RootModule = '${root}'\n    ModuleVersion = '${ver}'\n    GUID = '${gid('manifest:' + p)}'\n    Author = '${auth}'\n    CompanyName = 'Aurora Sport'\n    PowerShellVersion = '7.4'\n    FunctionsToExport = @(${fnArr})\n}\n`;
  fsWrite(S.L, S.host, p, content, S.cwd);
  return [];
});

// ---------------- 2. Pipeline d'objets (Select, Where, ForEach, Sort, Group, Measure, Tee, Compare, Format)
const propList = v => v == null ? null : (Array.isArray(v) ? v : [v]).flatMap(x => typeof x === 'string' ? x.split(',').map(s => s.trim()).filter(Boolean) : [x]);

function evalCalculatedProp(S, sc, o, p) {
  if (isObj(p) && (p.__t === 'Hashtable' || p.__t === 'OrderedDictionary')) {
    const keys = Object.keys(p);
    const nk = keys.find(k => /^(name|n|label|l)$/i.test(k));
    const ek = keys.find(k => /^(expression|e)$/i.test(k));
    const label = nk ? toStr(p[nk]) : 'Expression';
    const expr = ek ? p[ek] : null;
    const val = expr && expr.__sb ? runSB(sc, expr, o) : getProp(o, toStr(expr));
    return [label, val];
  }
  const ps = toStr(p);
  return [ps, getProp(o, ps)];
}

def('Select-Object', { syn: 'Select-Object [[-Property] <Object[]>] [-ExpandProperty <String>] [-First <Int32>] [-Last <Int32>] [-Skip <Int32>] [-Unique]', d: 'Sélectionne ou calcule des propriétés sur les objets du pipeline.' }, (S, b, input, sc) => {
  let arr = (input || []).filter(x => x != null);
  const ex = pget(b, 'ExpandProperty');
  const excl = propList(pget(b, 'ExcludeProperty')) || [];
  const props = propList(pget(b, 'Property') ?? (b.pos.length ? b.pos[0] : null));
  if (pget(b, 'Unique')) {
    const seen = new Set();
    arr = arr.filter(x => {
      const k = isObj(x) ? JSON.stringify(x) : toStr(x);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
  const skip = pget(b, 'Skip'), first = pget(b, 'First'), last = pget(b, 'Last');
  if (skip != null) arr = arr.slice(Number(skip));
  if (first != null) arr = arr.slice(0, Number(first));
  if (last != null) arr = arr.slice(-Number(last));
  if (ex) {
    const out = [];
    for (const o of arr) {
      const v = getProp(o, toStr(ex));
      if (v == null) continue;
      if (Array.isArray(v)) out.push(...v);
      else out.push(v);
    }
    return out;
  }
  if (!props) return arr;
  return arr.map(o => {
    const r = T('PSCustomObject', {});
    for (const p of props) {
      if (p === '*') {
        if (isObj(o)) {
          for (const k of Object.keys(o)) {
            if (!excl.some(x => x.toLowerCase() === k.toLowerCase())) r[k] = o[k];
          }
        }
        continue;
      }
      const [n, v] = evalCalculatedProp(S, sc, o, p);
      if (excl.some(x => x.toLowerCase() === n.toLowerCase())) continue;
      const real = isObj(o) && Object.keys(o).find(k => k.toLowerCase() === n.toLowerCase());
      r[real || n] = v;
    }
    return r;
  });
});

def('Where-Object', { syn: 'Where-Object { <FilterScript> }  |  Where-Object <Property> -eq <Value>', d: 'Filtre les objets du pipeline.' }, (S, b, input, sc) => {
  const arr = (input || []).filter(x => x != null);
  const sb = pget(b, 'FilterScript') || b.pos.find(x => x && x.__sb);
  if (sb) return arr.filter(o => truthy(runSB(sc, sb, o)));
  const prop = pget(b, 'Property') ?? b.pos[0];
  if (prop == null) throw new PSError('Cannot process command because of missing parameter: FilterScript or Property.', { cmd: 'Where-Object' });
  const OPN = ['eq', 'ne', 'gt', 'ge', 'lt', 'le', 'like', 'notlike', 'match', 'notmatch', 'contains', 'notcontains', 'in', 'notin'];
  const op = OPN.find(o => o in b.named || ('c' + o) in b.named);
  if (!op) return arr.filter(o => truthy(getProp(o, toStr(prop))));
  let val = b.named[op] ?? b.named['c' + op];
  if (val === true && (b.named['__sw_' + op] || b.named['__sw_c' + op])) val = pget(b, 'Value') ?? b.pos[1];
  return arr.filter(o => truthy(compare(op, getProp(o, toStr(prop)), val, false)));
});

def('ForEach-Object', { syn: 'ForEach-Object [-Process] <ScriptBlock> [-Begin <ScriptBlock>] [-End <ScriptBlock>]', d: 'Exécute un bloc de script pour chaque objet du pipeline.' }, (S, b, input, sc) => {
  const arr = input || [];
  const sb = pget(b, 'Process') || b.pos.find(x => x && x.__sb);
  if (!sb) {
    const p = pget(b, 'MemberName') ?? b.pos[0];
    if (p == null) throw new PSError('Cannot process command because of missing parameter: Process.', { cmd: 'ForEach-Object' });
    return arr.map(o => getProp(o, toStr(p))).flat().filter(x => x !== null && x !== undefined);
  }
  const beg = pget(b, 'Begin'), end = pget(b, 'End');
  const out = [];
  if (beg && beg.__sb) out.push(...flat1(runSB(sc, beg, null)));
  for (const o of arr) {
    if (o === null && arr.length === 1) continue;
    const r = runSB(sc, sb, o);
    if (r !== null && r !== undefined) out.push(...flat1(r));
  }
  if (end && end.__sb) out.push(...flat1(runSB(sc, end, null)));
  return out.filter(x => x !== null && x !== undefined);
});

def('Sort-Object', { syn: 'Sort-Object [[-Property] <Object[]>] [-Descending] [-Unique]', d: 'Trie les objets selon leurs propriétés typées.' }, (S, b, input, sc) => {
  const props = propList(pget(b, 'Property') ?? b.pos[0]);
  const desc = !!pget(b, 'Descending');
  const key = o => props ? props.map(p => evalCalculatedProp(S, sc, o, p)[1]) : [o];
  const cmpv = (x, y) => {
    if (x == null && y == null) return 0;
    if (x == null) return -1;
    if (y == null) return 1;
    if (x instanceof Date && y instanceof Date) return x.getTime() - y.getTime();
    if (typeof x === 'number' && typeof y === 'number') return x - y;
    if (typeof x === 'boolean' && typeof y === 'boolean') return (x ? 1 : 0) - (y ? 1 : 0);
    return toStr(x).localeCompare(toStr(y), 'fr', { sensitivity: 'base' });
  };
  let arr = (input || []).slice().sort((a, b2) => {
    const ka = key(a), kb = key(b2);
    for (let i = 0; i < ka.length; i++) {
      const c = cmpv(ka[i], kb[i]);
      if (c) return desc ? -c : c;
    }
    return 0;
  });
  if (pget(b, 'Unique')) {
    const seen = new Set();
    arr = arr.filter(x => {
      const k = key(x).map(toStr).join('|');
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
  return arr;
});

def('Group-Object', { syn: 'Group-Object [[-Property] <Object[]>] [-NoElement]', d: 'Regroupe les objets par propriété.' }, (S, b, input, sc) => {
  const props = propList(pget(b, 'Property') ?? b.pos[0]) || ['ToString'];
  const noEl = !!pget(b, 'NoElement');
  const m = new Map();
  for (const o of (input || []).filter(x => x != null)) {
    const k = props[0] === 'ToString' && !isObj(o) ? toStr(o) : props.map(p => toStr(evalCalculatedProp(S, sc, o, p)[1])).join(', ');
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(o);
  }
  return [...m.entries()].sort((a, c) => c[1].length - a[1].length).map(([k, v]) => {
    const row = { Count: v.length, Name: k };
    if (!noEl) row.Group = v;
    return T('GroupInfo', row);
  });
});

def('Measure-Object', { syn: 'Measure-Object [[-Property] <String>] [-Sum] [-Average] [-Maximum] [-Minimum]', d: 'Compte et calcule Somme, Moyenne, Min et Max.' }, (S, b, input) => {
  const arr = (input || []).filter(x => x != null);
  const p = pget(b, 'Property') ?? b.pos[0];
  const vals = p ? arr.map(o => Number(getProp(o, toStr(p)))).filter(v => !isNaN(v)) : arr.filter(x => typeof x === 'number');
  return [T('MeasureInfo', {
    Count: arr.length,
    Average: pget(b, 'Average') ? (vals.length ? vals.reduce((a, c) => a + c, 0) / vals.length : 0) : null,
    Sum: pget(b, 'Sum') ? vals.reduce((a, c) => a + c, 0) : null,
    Maximum: pget(b, 'Maximum') ? (vals.length ? Math.max(...vals) : null) : null,
    Minimum: pget(b, 'Minimum') ? (vals.length ? Math.min(...vals) : null) : null,
    Property: p ? toStr(p) : null,
  })];
});

def('Compare-Object', { syn: 'Compare-Object [-ReferenceObject] <PSObject[]> [-DifferenceObject] <PSObject[]> [-Property <Object[]>]', d: 'Compare deux ensembles d\'objets (<= référence, => différence).' }, (S, b) => {
  const ref = flat1(pget(b, 'ReferenceObject') ?? b.pos[0] ?? []).filter(x => x != null);
  const dif = flat1(pget(b, 'DifferenceObject') ?? b.pos[1] ?? []).filter(x => x != null);
  const prop = pget(b, 'Property');
  const keyOf = x => prop ? toStr(getProp(x, toStr(prop))).toLowerCase() : toStr(x).toLowerCase();
  const refKeys = new Set(ref.map(keyOf));
  const difKeys = new Set(dif.map(keyOf));
  const out = [];
  for (const x of dif) if (!refKeys.has(keyOf(x))) out.push(T('PSCustomObject', prop ? { [toStr(prop)]: getProp(x, toStr(prop)), SideIndicator: '=>' } : { InputObject: x, SideIndicator: '=>' }));
  for (const x of ref) if (!difKeys.has(keyOf(x))) out.push(T('PSCustomObject', prop ? { [toStr(prop)]: getProp(x, toStr(prop)), SideIndicator: '<=' } : { InputObject: x, SideIndicator: '<=' }));
  return out;
});

def('Tee-Object', { syn: 'Tee-Object [-FilePath <String>] [-Variable <String>]', d: 'Bifurque le flux vers un fichier ou une variable tout en le laissant continuer dans le pipeline.' }, (S, b, input, sc) => {
  const arr = input || [];
  const vn = pget(b, 'Variable');
  const fp = pget(b, 'FilePath') ?? b.pos[0];
  if (vn) sc.set(toStr(vn), arr.length === 1 ? arr[0] : arr);
  if (fp) fsWrite(S.L, S.host, toStr(fp), render(arr) + '\n', S.cwd);
  return arr;
});

def('Format-Table', { syn: 'Format-Table [[-Property] <Object[]>] [-AutoSize] [-Wrap]', d: 'Formate les objets en tableau texte (fin de pipeline uniquement).' }, (S, b, input, sc) => {
  const arr = (input || []).filter(x => x != null);
  if (!arr.length) return [];
  let props = propList(pget(b, 'Property') ?? (b.pos.length ? b.pos[0] : null));
  if (!props) {
    const v = arr[0];
    if (!isObj(v)) return [fmtObj(arr.map(toStr).join('\n'))];
    props = VIEWS[v.__t] || Object.keys(v);
  }
  const rows = arr.map(o => {
    const r = T('Row', {});
    for (const p of props) {
      const [n, v] = evalCalculatedProp(S, sc, o, p);
      r[n] = v;
    }
    return r;
  });
  return [fmtObj(fmtTable(rows, Object.keys(rows[0])))];
});

def('Format-List', { syn: 'Format-List [[-Property] <Object[]>]', d: 'Formate chaque propriété sur une ligne dédiée.' }, (S, b, input, sc) => {
  const arr = (input || []).filter(x => x != null);
  if (!arr.length) return [];
  const props = propList(pget(b, 'Property') ?? (b.pos.length ? b.pos[0] : null));
  const rows = arr.map(o => {
    if (!isObj(o)) return T('Row', { Value: o });
    if (!props || props.includes('*')) {
      const c = T('Row', {});
      for (const k of Object.keys(o)) c[k] = o[k];
      return c;
    }
    const r = T('Row', {});
    for (const p of props) {
      const [n, v] = evalCalculatedProp(S, sc, o, p);
      r[n] = v;
    }
    return r;
  });
  return [fmtObj(fmtList(rows))];
});

def('Out-Null', { syn: 'Out-Null', d: 'Supprime toute sortie du pipeline.' }, () => []);
def('Out-Host', { syn: 'Out-Host', d: 'Envoie la sortie à la console.' }, (S, b, input) => input || []);
def('Out-String', { syn: 'Out-String', d: 'Convertit les objets en chaîne unique.' }, (S, b, input) => [render(input || [])]);
def('Out-File', { syn: 'Out-File [-FilePath] <String> [-Append] [-Encoding utf8]', d: 'Écrit le rendu texte dans un fichier.' }, (S, b, input) => {
  const p = toStr(pget(b, 'FilePath', 'Path') ?? b.pos[0] ?? '');
  if (!p) throw new PSError('Missing mandatory parameter: FilePath.', { cmd: 'Out-File' });
  const txt = render(input || []);
  const prev = pget(b, 'Append') ? (fsRead(S.L, S.host, p, S.cwd) || '') : '';
  fsWrite(S.L, S.host, p, prev + (prev && !prev.endsWith('\n') ? '\n' : '') + txt + '\n', S.cwd);
  PW.ev(S.L, 'file-write', { host: S.host, path: normPath(S.L, S.host, p, S.cwd) });
  return [];
});

// ---------------- 3. Fichiers, CSV, JSON, HTML & Utilitaires
def('Get-Location', { syn: 'Get-Location', d: 'Affiche le répertoire courant.' }, (S) => [fmtObj(`\nPath\n----\n${S.cwd}\n`)]);

def('Set-Location', { syn: 'Set-Location [[-Path] <String>]', d: 'Change le répertoire courant (alias : cd, sl).' }, (S, b) => {
  const raw = toStr(pget(b, 'Path') ?? b.pos[0] ?? '~');
  const np = normPath(S.L, S.host, raw, S.cwd);
  const n = fsNode(S.L, S.host, np, S.cwd);
  if (!n || n.t !== 'd') throw new PSError(`Cannot find path '${np}' because it does not exist.`, { cmd: 'Set-Location' });
  S.cwd = n.path;
  return [];
});

def('Test-Path', { syn: 'Test-Path [-Path] <String> [-PathType <Leaf|Container>]', d: 'Retourne $true si le fichier ou dossier existe.' }, (S, b) => {
  const p = toStr(pget(b, 'Path', 'LiteralPath') ?? b.pos[0] ?? '');
  if (/^cert:/i.test(p)) return [true];
  const n = fsNode(S.L, S.host, p, S.cwd);
  if (!n) return [false];
  const pt = toStr(pget(b, 'PathType') || '').toLowerCase();
  if (pt === 'leaf') return [n.t === 'f'];
  if (pt === 'container') return [n.t === 'd'];
  return [true];
});

def('Get-ChildItem', { syn: 'Get-ChildItem [[-Path] <String>] [-Filter <String>] [-Recurse] [-File] [-Directory] [-CodeSigningCert]', d: 'Liste le contenu d\'un dossier ou du lecteur Cert:\\.' }, (S, b, input, sc) => {
  const raw = toStr(pget(b, 'Path') ?? b.pos[0] ?? '.');
  // Fournisseur Cert:\CurrentUser\My ou Cert:\LocalMachine\My
  if (/^cert:/i.test(raw)) {
    let certs = S.L.certs.slice();
    if (/localmachine/i.test(raw)) certs = certs.filter(c => /LocalMachine/i.test(c.store));
    else if (/currentuser/i.test(raw)) certs = certs.filter(c => /CurrentUser/i.test(c.store));
    if (pget(b, 'CodeSigningCert')) certs = certs.filter(c => c.eku && c.eku.includes('CodeSigning'));
    return certs.map(mkCertObj);
  }
  // Wildcard dans le chemin : C:\Scripts\*.ps1
  let targetPath = raw;
  let filterPat = pget(b, 'Filter') ? toStr(pget(b, 'Filter')) : null;
  if (/[*?]/.test(baseName(raw))) {
    filterPat = baseName(raw);
    targetPath = PW.fs.parentPath(S.L, S.host, normPath(S.L, S.host, raw, S.cwd)) || '.';
  }
  if (!fsNode(S.L, S.host, targetPath, S.cwd)) {
    return handleCmdError(S, b, sc, new PSError(`Cannot find path '${normPath(S.L, S.host, targetPath, S.cwd)}' because it does not exist.`, { cmd: 'Get-ChildItem', id: 'PathNotFound' }));
  }
  const list = fsList(S.L, S.host, targetPath, S.cwd, !!pget(b, 'Recurse'));
  let items = list;
  if (pget(b, 'File')) items = items.filter(n => n.t === 'f');
  if (pget(b, 'Directory')) items = items.filter(n => n.t === 'd');
  if (filterPat) {
    const re = new RegExp('^' + filterPat.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i');
    items = items.filter(n => re.test(baseName(n.path)));
  }
  return items.map(mkFileObj);
});

def('Get-Item', { syn: 'Get-Item [-Path] <String>', d: 'Récupère un fichier, dossier ou certificat précis.' }, (S, b) => {
  const raw = toStr(pget(b, 'Path') ?? b.pos[0] ?? '.');
  if (/^cert:/i.test(raw)) {
    const th = baseName(raw);
    const c = S.L.certs.find(x => x.thumbprint.toLowerCase() === th.toLowerCase());
    if (!c) throw new PSError(`Cannot find certificate '${raw}'.`, { cmd: 'Get-Item' });
    return [mkCertObj(c)];
  }
  const n = fsNode(S.L, S.host, raw, S.cwd);
  if (!n) throw new PSError(`Cannot find path '${raw}' because it does not exist.`, { cmd: 'Get-Item' });
  return [mkFileObj(n)];
});

def('Get-Content', { syn: 'Get-Content [-Path] <String> [-Raw] [-Tail <Int32>] [-TotalCount <Int32>]', d: 'Lit le contenu d\'un fichier.' }, (S, b) => {
  const p = toStr(pget(b, 'Path', 'LiteralPath') ?? b.pos[0] ?? '');
  const txt = fsRead(S.L, S.host, p, S.cwd);
  if (txt == null) throw new PSError(`Cannot find path '${normPath(S.L, S.host, p, S.cwd)}' because it does not exist.`, { cmd: 'Get-Content', id: 'PathNotFound' });
  if (pget(b, 'Raw')) return [txt];
  let lines = txt.replace(/\r\n/g, '\n').split('\n');
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  const tc = pget(b, 'TotalCount', 'First', 'Head'), tail = pget(b, 'Tail', 'Last');
  if (tc != null) lines = lines.slice(0, Number(tc));
  if (tail != null) lines = lines.slice(-Number(tail));
  return lines;
});

def('Set-Content', { syn: 'Set-Content [-Path] <String> [-Value] <Object[]> [-Encoding utf8] [-WhatIf]', d: 'Écrit ou remplace le contenu d\'un fichier.' }, (S, b, input, sc) => {
  const p = toStr(pget(b, 'Path', 'LiteralPath') ?? b.pos[0] ?? '');
  if (!p) throw new PSError('Missing mandatory parameter: Path.', { cmd: 'Set-Content' });
  const valArg = pget(b, 'Value') ?? (b.pos.length > 1 ? b.pos[1] : undefined);
  const rawVals = valArg !== undefined ? flat1(valArg) : (input || []);
  const fp = normPath(S.L, S.host, p, S.cwd);
  if (!shouldRun(S, b, sc, fp, 'Set Content')) return [];
  const text = rawVals.map(toStr).join('\n');
  fsWrite(S.L, S.host, fp, text, S.cwd);
  PW.ev(S.L, 'file-write', { host: S.host, path: fp });
  return [];
});

def('Add-Content', { syn: 'Add-Content [-Path] <String> [-Value] <Object[]>', d: 'Ajoute des lignes à la fin d\'un fichier.' }, (S, b, input, sc) => {
  const p = toStr(pget(b, 'Path', 'LiteralPath') ?? b.pos[0] ?? '');
  const valArg = pget(b, 'Value') ?? (b.pos.length > 1 ? b.pos[1] : undefined);
  const rawVals = valArg !== undefined ? flat1(valArg) : (input || []);
  const fp = normPath(S.L, S.host, p, S.cwd);
  if (!shouldRun(S, b, sc, fp, 'Add Content')) return [];
  const prev = fsRead(S.L, S.host, fp, S.cwd) || '';
  const sep = prev && !prev.endsWith('\n') ? '\n' : '';
  fsWrite(S.L, S.host, fp, prev + sep + rawVals.map(toStr).join('\n') + '\n', S.cwd);
  PW.ev(S.L, 'file-write', { host: S.host, path: fp });
  return [];
});

def('New-Item', { syn: 'New-Item [-Path] <String> [-ItemType <File|Directory>] [-Value <String>] [-Force]', d: 'Crée un fichier ou un dossier.' }, (S, b, input, sc) => {
  let p = toStr(pget(b, 'Path') ?? b.pos[0] ?? '');
  const nm = pget(b, 'Name');
  if (nm) p = p ? `${p.replace(/[\\/]+$/, '')}\\${nm}` : toStr(nm);
  const it = toStr(pget(b, 'ItemType', 'Type') || 'File').toLowerCase();
  const fp = normPath(S.L, S.host, p, S.cwd);
  if (!shouldRun(S, b, sc, fp, 'New Item')) return [];
  if (/dir|container|folder/.test(it)) {
    const d = fsMkdir(S.L, S.host, fp, S.cwd);
    return [mkFileObj(d)];
  }
  const val = toStr(pget(b, 'Value') ?? (input && input.length ? input.map(toStr).join('\n') : ''));
  const f = fsWrite(S.L, S.host, fp, val, S.cwd);
  PW.ev(S.L, 'file-write', { host: S.host, path: fp });
  return [mkFileObj(f)];
});

def('Remove-Item', { syn: 'Remove-Item [-Path] <String> [-Recurse] [-Force] [-WhatIf]', d: 'Supprime un fichier ou un dossier.' }, (S, b, input, sc) => {
  const targets = flat1(pget(b, 'Path', 'LiteralPath') ?? (b.pos.length ? b.pos[0] : (input || []).map(x => isObj(x) ? x.FullName : x)));
  for (const t of targets) {
    const fp = normPath(S.L, S.host, toStr(t), S.cwd);
    if (!fsNode(S.L, S.host, fp, S.cwd)) {
      if (!pget(b, 'Force')) handleCmdError(S, b, sc, new PSError(`Cannot find path '${fp}' because it does not exist.`, { cmd: 'Remove-Item' }));
      continue;
    }
    if (!shouldRun(S, b, sc, fp, 'Remove File')) continue;
    fsDelete(S.L, S.host, fp, S.cwd, !!pget(b, 'Recurse'));
  }
  return [];
});

def('Copy-Item', { syn: 'Copy-Item [-Path] <String> [-Destination] <String> [-Force]', d: 'Copie un fichier.' }, (S, b) => {
  const src = toStr(pget(b, 'Path') ?? b.pos[0] ?? '');
  const dst = toStr(pget(b, 'Destination') ?? b.pos[1] ?? '');
  const txt = fsRead(S.L, S.host, src, S.cwd);
  if (txt == null) throw new PSError(`Cannot find path '${src}' because it does not exist.`, { cmd: 'Copy-Item' });
  const dstNode = fsNode(S.L, S.host, dst, S.cwd);
  const finalDst = dstNode && dstNode.t === 'd' ? `${dstNode.path}\\${baseName(src)}` : dst;
  fsWrite(S.L, S.host, finalDst, txt, S.cwd);
  return [];
});

def('Move-Item', { syn: 'Move-Item [-Path] <String> [-Destination] <String> [-Force]', d: 'Déplace ou renomme un fichier.' }, (S, b) => {
  const src = toStr(pget(b, 'Path') ?? b.pos[0] ?? '');
  const dst = toStr(pget(b, 'Destination') ?? b.pos[1] ?? '');
  const txt = fsRead(S.L, S.host, src, S.cwd);
  if (txt == null) throw new PSError(`Cannot find path '${src}' because it does not exist.`, { cmd: 'Move-Item' });
  const dstNode = fsNode(S.L, S.host, dst, S.cwd);
  const finalDst = dstNode && dstNode.t === 'd' ? `${dstNode.path}\\${baseName(src)}` : dst;
  fsWrite(S.L, S.host, finalDst, txt, S.cwd);
  fsDelete(S.L, S.host, src, S.cwd, false);
  return [];
});

// CSV
function parseCsvText(txt, delim = ',') {
  const lines = String(txt || '').replace(/\r\n/g, '\n').split('\n').filter(l => l.trim() && !l.startsWith('#TYPE'));
  if (!lines.length) return [];
  const splitRow = line => {
    const res = [];
    let cur = '', inQ = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQ && line[i + 1] === '"') { cur += '"'; i++; continue; }
        inQ = !inQ;
        continue;
      }
      if (ch === delim && !inQ) { res.push(cur); cur = ''; continue; }
      cur += ch;
    }
    res.push(cur);
    return res.map(x => x.trim());
  };
  const headers = splitRow(lines[0]);
  return lines.slice(1).map(l => {
    const vals = splitRow(l);
    const o = T('PSCustomObject', {});
    headers.forEach((h, idx) => { o[h] = vals[idx] ?? ''; });
    return o;
  });
}

function toCsvLines(objs, delim = ',') {
  const arr = (objs || []).filter(isObj);
  if (!arr.length) return [];
  const cols = Object.keys(arr[0]);
  const q = v => '"' + cell(v).replace(/"/g, '""') + '"';
  return [cols.map(q).join(delim)].concat(arr.map(o => cols.map(c => q(getProp(o, c))).join(delim)));
}

def('Import-Csv', { syn: 'Import-Csv [-Path] <String> [-Delimiter <Char>]', d: 'Importe un fichier CSV en collection de PSCustomObject.' }, (S, b) => {
  const p = toStr(pget(b, 'Path') ?? b.pos[0] ?? '');
  const txt = fsRead(S.L, S.host, p, S.cwd);
  if (txt == null) throw new PSError(`Cannot find path '${normPath(S.L, S.host, p, S.cwd)}' because it does not exist.`, { cmd: 'Import-Csv' });
  const delim = toStr(pget(b, 'Delimiter') || ',')[0] || ',';
  return parseCsvText(txt, delim);
});

def('Export-Csv', { syn: 'Export-Csv [-Path] <String> [-NoTypeInformation] [-Delimiter <Char>] [-Append]', d: 'Exporte les objets du pipeline vers un fichier CSV.' }, (S, b, input) => {
  const p = toStr(pget(b, 'Path', 'LiteralPath') ?? b.pos[0] ?? '');
  if (!p) throw new PSError('Missing mandatory parameter: Path.', { cmd: 'Export-Csv' });
  const delim = toStr(pget(b, 'Delimiter') || ',')[0] || ',';
  const lines = toCsvLines(input || [], delim);
  const fp = normPath(S.L, S.host, p, S.cwd);
  if (pget(b, 'Append') && fsRead(S.L, S.host, fp, S.cwd)) {
    const prev = fsRead(S.L, S.host, fp, S.cwd).replace(/\s+$/, '');
    fsWrite(S.L, S.host, fp, prev + '\n' + lines.slice(1).join('\n') + '\n', S.cwd);
  } else {
    fsWrite(S.L, S.host, fp, lines.join('\n') + (lines.length ? '\n' : ''), S.cwd);
  }
  PW.ev(S.L, 'export-csv', { host: S.host, path: fp, rows: Math.max(0, lines.length - 1) });
  return [];
});

def('ConvertTo-Csv', { syn: 'ConvertTo-Csv [-Delimiter <Char>] [-NoTypeInformation]', d: 'Convertit des objets en lignes CSV.' }, (S, b, input) => {
  const delim = toStr(pget(b, 'Delimiter') || ',')[0] || ',';
  return toCsvLines(input || [], delim);
});

def('ConvertFrom-Csv', { syn: 'ConvertFrom-Csv [-InputObject <String[]>] [-Delimiter <Char>]', d: 'Convertit des lignes CSV en PSCustomObject.' }, (S, b, input) => {
  const delim = toStr(pget(b, 'Delimiter') || ',')[0] || ',';
  const src = pget(b, 'InputObject') ?? (b.pos.length ? b.pos[0] : (input || []));
  const txt = Array.isArray(src) ? src.join('\n') : toStr(src);
  return parseCsvText(txt, delim);
});

// JSON & HTML
def('ConvertTo-Json', { syn: 'ConvertTo-Json [-Depth <Int32>] [-Compress]', d: 'Sérialise les objets en JSON.' }, (S, b, input) => {
  const depth = Number(pget(b, 'Depth') ?? 2);
  const conv = (v, d) => {
    if (v instanceof Date) return isoDate(v);
    if (Array.isArray(v)) return d > depth ? toStr(v) : v.map(x => conv(x, d + 1));
    if (isObj(v)) {
      if (d > depth) return typeFull(v.__t);
      const o = {};
      for (const k of Object.keys(v)) o[k] = conv(v[k], d + 1);
      return o;
    }
    return v;
  };
  const src = pget(b, 'InputObject') !== undefined ? flat1(pget(b, 'InputObject')) : (input || []);
  const arr = src.map(x => conv(x, 0));
  return [JSON.stringify(arr.length === 1 ? arr[0] : arr, null, pget(b, 'Compress') ? 0 : 2)];
});

def('ConvertFrom-Json', { syn: 'ConvertFrom-Json [-InputObject] <String>', d: 'Désérialise une chaîne JSON en PSCustomObject.' }, (S, b, input) => {
  const raw = pget(b, 'InputObject') ?? b.pos[0] ?? (input || []).join('\n');
  let parsed;
  try { parsed = JSON.parse(toStr(raw)); }
  catch (e) { throw new PSError(`Conversion from JSON failed with error: ${e.message}`, { cmd: 'ConvertFrom-Json' }); }
  const wrap = v => {
    if (Array.isArray(v)) return v.map(wrap);
    if (v && typeof v === 'object') {
      const o = T('PSCustomObject', {});
      for (const [k, val] of Object.entries(v)) o[k] = wrap(val);
      return o;
    }
    return v;
  };
  return flat1(wrap(parsed));
});

def('ConvertTo-Html', { syn: 'ConvertTo-Html [[-Property] <Object[]>] [-Title <String>] [-Head <String>] [-PreContent <String>] [-PostContent <String>] [-Fragment]', d: 'Génère un tableau ou rapport HTML complet à partir des objets du pipeline.' }, (S, b, input, sc) => {
  const arr = (input || []).filter(isObj);
  const props = propList(pget(b, 'Property') ?? (b.pos.length ? b.pos[0] : null));
  const cols = props || (arr.length ? (VIEWS[arr[0].__t] || Object.keys(arr[0])) : []);
  const escH = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  let tbl = '<table>\n<thead><tr>' + cols.map(c => `<th>${escH(isObj(c) ? (c.Name || c.n || c.Label || 'Col') : c)}</th>`).join('') + '</tr></thead>\n<tbody>\n';
  for (const o of arr) {
    tbl += '<tr>' + cols.map(c => `<td>${escH(cell(evalCalculatedProp(S, sc, o, c)[1]))}</td>`).join('') + '</tr>\n';
  }
  tbl += '</tbody></table>';
  const pre = pget(b, 'PreContent') ? [].concat(pget(b, 'PreContent')).join('\n') + '\n' : '';
  const post = pget(b, 'PostContent') ? '\n' + [].concat(pget(b, 'PostContent')).join('\n') : '';
  if (pget(b, 'Fragment')) return [pre + tbl + post];
  const title = escH(toStr(pget(b, 'Title') || 'Rapport PowerShell Aurora'));
  const head = pget(b, 'Head') ? [].concat(pget(b, 'Head')).join('\n') : '<style>body{font-family:Segoe UI,sans-serif;margin:20px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #cbd5e1;padding:6px 10px;text-align:left}th{background:#f1f5f9}</style>';
  const html = `<!DOCTYPE html>\n<html lang="fr">\n<head>\n<meta charset="utf-8">\n<title>${title}</title>\n${head}\n</head>\n<body>\n${pre}${tbl}${post}\n</body>\n</html>`;
  PW.ev(S.L, 'convert-html', { rows: arr.length, title });
  return [html];
});

// Écriture flux & dates
def('Write-Output', { syn: 'Write-Output [-InputObject] <PSObject[]>', d: 'Émet des objets dans le flux de sortie standard (Success stream #1).' }, (S, b, input) => {
  const objs = pget(b, 'InputObject') !== undefined ? flat1(pget(b, 'InputObject')) : (b.pos.length ? b.pos.flatMap(x => Array.isArray(x) ? x : [x]) : (input || []));
  return objs;
});

def('Write-Host', { syn: 'Write-Host [[-Object] <Object>] [-ForegroundColor <Color>]', d: 'Écrit directement sur l\'écran hôte (Information stream #6, ne traverse pas le pipeline).' }, (S, b) => {
  const txt = (b.pos.length ? b.pos : [pget(b, 'Object') ?? '']).map(toStr).join(' ');
  S.sideOut.push(txt);
  return [];
});

def('Write-Warning', { syn: 'Write-Warning [-Message] <String>', d: 'Écrit un avertissement dans le flux Warning (#3).' }, (S, b) => {
  const msg = toStr(pget(b, 'Message') ?? b.pos[0] ?? '');
  S.sideOut.push('WARNING: ' + msg);
  return [];
});

def('Write-Verbose', { syn: 'Write-Verbose [-Message] <String>', d: 'Écrit une trace détaillée dans le flux Verbose (#4).' }, (S, b, input, sc) => {
  const msg = toStr(pget(b, 'Message') ?? b.pos[0] ?? '');
  if (pget(b, 'Verbose') || String(sc.get('verbosepreference') || '').toLowerCase() === 'continue') {
    S.sideOut.push('VERBOSE: ' + msg);
  }
  return [];
});

def('Write-Error', { syn: 'Write-Error [-Message] <String> [-ErrorAction <ActionPreference>]', d: 'Émet une erreur non-terminante dans le flux Error (#2), ou terminante avec -ErrorAction Stop.' }, (S, b, input, sc) => {
  const msg = toStr(pget(b, 'Message') ?? b.pos[0] ?? 'Error');
  return handleCmdError(S, b, sc, new PSError(msg, { cmd: 'Write-Error' }));
});

def('Get-Date', { syn: 'Get-Date [[-Date] <DateTime>] [-Format <String>] [-UFormat <String>]', d: 'Retourne la date/heure courante (objet System.DateTime ou chaîne formatée).' }, (S, b) => {
  const base = pget(b, 'Date') ?? b.pos[0];
  const d = base ? (toDate(base) || new Date(S.L.now)) : new Date(S.L.now);
  const f = pget(b, 'Format');
  if (f) return [formatDatePattern(d, toStr(f))];
  return [d];
});

def('New-TimeSpan', { syn: 'New-TimeSpan [-Days <Int32>] [-Hours <Int32>] [-Minutes <Int32>] [-Start <DateTime>] [-End <DateTime>]', d: 'Crée un intervalle de temps System.TimeSpan.' }, (S, b) => {
  if (pget(b, 'Start')) {
    const st = toDate(pget(b, 'Start')), en = toDate(pget(b, 'End')) || new Date(S.L.now);
    return [makeTimeSpan((en ? en.getTime() : S.L.now) - (st ? st.getTime() : S.L.now))];
  }
  const ms = Number(pget(b, 'Days') || 0) * D + Number(pget(b, 'Hours') || 0) * H + Number(pget(b, 'Minutes') || 0) * MIN + Number(pget(b, 'Seconds') || 0) * 1000;
  return [makeTimeSpan(ms)];
});

def('Start-Sleep', { syn: 'Start-Sleep [-Seconds <Double>] [-Milliseconds <Int32>]', d: 'Pause d\'exécution (instantanée en simulation).' }, () => []);
def('Clear-Host', { syn: 'Clear-Host', d: 'Efface l\'écran du terminal.' }, (S) => { S.clear = true; return []; });
def('Get-History', { syn: 'Get-History', d: 'Affiche l\'historique des commandes de la session.' }, (S) => S.hist.map((c, i) => T('HistoryInfo', { Id: i + 1, CommandLine: c })));

// ---------------- 4. Système, Services, Processus, Journaux d'événements, Réseau & CIM
def('Get-Service', { syn: 'Get-Service [[-Name] <String[]>] [-DisplayName <String[]>]', d: 'Récupère les services de la machine courante.' }, (S, b, input, sc) => {
  const h = hostOf(S);
  const names = propList(pget(b, 'Name') ?? (b.pos.length ? b.pos[0] : (input && input.length ? input.map(x => isObj(x) ? x.Name : x) : null)));
  const disp = propList(pget(b, 'DisplayName'));
  let list = h.services.slice();
  if (names) {
    const out = [];
    for (const pat of names) {
      const sPat = toStr(pat);
      const re = new RegExp('^' + sPat.replace(/\*/g, '.*') + '$', 'i');
      const found = list.filter(s => re.test(s.Name));
      if (!found.length && !/\*/.test(sPat)) {
        handleCmdError(S, b, sc, new PSError(`Cannot find any service with service name '${sPat}'.`, { cmd: 'Get-Service', id: 'NoServiceFoundForGivenName' }));
      } else {
        out.push(...found);
      }
    }
    list = out;
  } else if (disp) {
    list = list.filter(s => disp.some(d => new RegExp('^' + toStr(d).replace(/\*/g, '.*') + '$', 'i').test(s.DisplayName)));
  }
  return list.map(s => mkServiceObj(s));
});

function mutateService(S, b, input, sc, cmdName, mutator) {
  const h = hostOf(S);
  const targets = propList(pget(b, 'Name') ?? (b.pos.length ? b.pos[0] : null)) || (input || []).map(x => isObj(x) ? x.Name : toStr(x));
  if (!targets.length) throw new PSError('Missing mandatory parameter: Name.', { cmd: cmdName });
  const out = [];
  for (const t of targets) {
    const svc = h.services.find(s => s.Name.toLowerCase() === toStr(t).toLowerCase());
    if (!svc) {
      handleCmdError(S, b, sc, new PSError(`Cannot find any service with service name '${t}'.`, { cmd: cmdName }));
      continue;
    }
    if (!shouldRun(S, b, sc, `${svc.DisplayName} (${svc.Name})`, cmdName)) continue;
    mutator(svc);
    PW.ev(S.L, 'service-change', { host: S.host, service: svc.Name, status: svc.Status, startType: svc.StartType, cmd: cmdName });
    if (pget(b, 'PassThru')) out.push(mkServiceObj(svc));
  }
  return out;
}

def('Start-Service', { syn: 'Start-Service [-Name] <String[]> [-PassThru] [-WhatIf]', d: 'Démarre un service arrêté.' }, (S, b, input, sc) =>
  mutateService(S, b, input, sc, 'Start-Service', svc => { svc.Status = 'Running'; }));

def('Stop-Service', { syn: 'Stop-Service [-Name] <String[]> [-Force] [-PassThru] [-WhatIf]', d: 'Arrête un service.' }, (S, b, input, sc) =>
  mutateService(S, b, input, sc, 'Stop-Service', svc => { svc.Status = 'Stopped'; }));

def('Restart-Service', { syn: 'Restart-Service [-Name] <String[]> [-Force] [-PassThru] [-WhatIf]', d: 'Redémarre un service.' }, (S, b, input, sc) =>
  mutateService(S, b, input, sc, 'Restart-Service', svc => { svc.Status = 'Running'; }));

def('Set-Service', { syn: 'Set-Service [-Name] <String> [-StartupType <Automatic|Manual|Disabled>] [-Status <Running|Stopped>] [-PassThru] [-WhatIf]', d: 'Configure le type de démarrage ou l\'état d\'un service.' }, (S, b, input, sc) =>
  mutateService(S, b, input, sc, 'Set-Service', svc => {
    const st = pget(b, 'StartupType', 'StartType');
    if (st) {
      const m = { automatic: 'Automatic', manual: 'Manual', disabled: 'Disabled' }[toStr(st).toLowerCase()];
      if (!m) throw new PSError(`Cannot bind parameter 'StartupType'. Cannot convert value "${st}" to type ServiceStartMode.`, { cmd: 'Set-Service' });
      svc.StartType = m;
    }
    const status = pget(b, 'Status');
    if (status) svc.Status = /^run/i.test(toStr(status)) ? 'Running' : 'Stopped';
  }));

def('Get-Process', { syn: 'Get-Process [[-Name] <String[]>] [-Id <Int32[]>]', d: 'Liste les processus en cours sur la machine.' }, (S, b, input, sc) => {
  const h = hostOf(S);
  const ids = propList(pget(b, 'Id'));
  const names = propList(pget(b, 'Name') ?? (b.pos.length ? b.pos[0] : null));
  let list = h.processes.slice();
  if (ids) {
    list = list.filter(p => ids.some(id => Number(id) === p.Id));
  } else if (names) {
    const out = [];
    for (const pat of names) {
      const sPat = toStr(pat);
      const re = new RegExp('^' + sPat.replace(/\*/g, '.*') + '$', 'i');
      const found = list.filter(p => re.test(p.ProcessName));
      if (!found.length && !/\*/.test(sPat)) {
        handleCmdError(S, b, sc, new PSError(`Cannot find a process with the name "${sPat}".`, { cmd: 'Get-Process' }));
      } else out.push(...found);
    }
    list = out;
  }
  return list.map(p => mkProcessObj(p));
});

def('Get-WinEvent', { syn: 'Get-WinEvent [-FilterHashtable <Hashtable>] [-LogName <String>] [-ComputerName <String>] [-MaxEvents <Int64>]', d: 'Lit les journaux d\'événements Windows avec filtrage serveur (-FilterHashtable).' }, (S, b) => {
  const comp = toStr(pget(b, 'ComputerName') || S.host).toUpperCase().replace(/\.AURORA\.LOCAL$/, '');
  const h = S.L.hosts[comp];
  if (!h) throw new PSError(`The RPC server is unavailable: '${comp}'.`, { cmd: 'Get-WinEvent' });
  if (h.os.platform !== 'Win32NT') throw new PSError('Get-WinEvent is only supported on Windows platforms.', { cmd: 'Get-WinEvent' });
  let list = h.eventLogs.slice();
  const fh = pget(b, 'FilterHashtable');
  const ln = pget(b, 'LogName') ?? (b.pos.length && !isObj(b.pos[0]) ? b.pos[0] : null);
  if (fh && isObj(fh)) {
    const getH = k => { const kk = Object.keys(fh).find(x => x.toLowerCase() === k.toLowerCase()); return kk ? fh[kk] : undefined; };
    const logN = getH('LogName');
    const idF = getH('Id');
    const lvlF = getH('Level');
    const stTime = getH('StartTime');
    const prov = getH('ProviderName');
    if (logN) { const logs = flat1(logN).map(x => toStr(x).toLowerCase()); list = list.filter(e => logs.includes(e.LogName.toLowerCase())); }
    if (idF !== undefined) { const ids = flat1(idF).map(Number); list = list.filter(e => ids.includes(e.Id)); }
    if (lvlF !== undefined) { const lvls = flat1(lvlF).map(Number); list = list.filter(e => lvls.includes(e.Level)); }
    if (prov) { const pr = toStr(prov).toLowerCase(); list = list.filter(e => e.ProviderName.toLowerCase().includes(pr)); }
    if (stTime) { const d = toDate(stTime); if (d) list = list.filter(e => e.TimeCreated >= d.getTime()); }
  } else if (ln) {
    const logs = flat1(ln).map(x => toStr(x).toLowerCase());
    list = list.filter(e => logs.includes(e.LogName.toLowerCase()));
  }
  list.sort((a, c) => c.TimeCreated - a.TimeCreated);
  const mx = pget(b, 'MaxEvents');
  if (mx != null) list = list.slice(0, Number(mx));
  PW.ev(S.L, 'winevent', { host: comp, filterHash: !!fh, lockout: list.some(x => x.Id === 4740 && x.LogName === 'Security'), count: list.length });
  return list.map(e => T('EventLogRecord', {
    Id: e.Id,
    LogName: e.LogName,
    ProviderName: e.ProviderName,
    LevelDisplayName: e.LevelDisplayName,
    Level: e.Level,
    TimeCreated: new Date(e.TimeCreated),
    Message: e.Message,
    MachineName: e.MachineName,
  }));
});

def('Get-CimInstance', { syn: 'Get-CimInstance [-ClassName] <String> [-ComputerName <String[]>] [-Filter <String>]', d: 'Interroge les classes CIM/WMI locales ou distantes via WS-Man.' }, (S, b, input, sc) => {
  const cls = toStr(pget(b, 'ClassName') ?? b.pos[0] ?? '');
  if (!cls) throw new PSError('Missing mandatory parameter: ClassName.', { cmd: 'Get-CimInstance' });
  const sess = pget(b, 'CimSession');
  const comps = sess ? flat1(sess).map(s => isObj(s) ? s.ComputerName : toStr(s))
                     : (propList(pget(b, 'ComputerName')) || [S.host]);
  const out = [];
  for (const c of comps) {
    const clean = toStr(c).replace(/\.aurora\.local$|\.aurora-sport\.fr$/i, '');
    const key = Object.keys(S.L.hosts).find(k => k.toLowerCase() === clean.toLowerCase());
    if (!key || S.L.hosts[key].os.platform !== 'Win32NT') {
      handleCmdError(S, b, sc, new PSError(`WinRM cannot complete the operation. Verify that the specified computer name '${c}' is valid, that the computer is accessible over the network, and that a firewall exception for the WinRM service is enabled.`, { cmd: 'Get-CimInstance', id: 'WinRMConnectionError' }));
      continue;
    }
    const items = PW.queryCimClass(S.L, key, cls) || [];
    for (const it of items) {
      const o = T(it.__cim || 'PSCustomObject', {});
      for (const k of Object.keys(it)) if (k !== '__cim') o[k] = it[k];
      out.push(o);
    }
  }
  PW.ev(S.L, 'cim', { className: cls, computers: comps });
  return out;
});

def('New-CimSession', { syn: 'New-CimSession [-ComputerName] <String[]>', d: 'Ouvre une session CIM WS-Man réutilisable.' }, (S, b) => {
  const comps = propList(pget(b, 'ComputerName') ?? b.pos[0]) || [S.host];
  return comps.map((c, idx) => T('CimSession', { Id: idx + 1, Name: `CimSession${idx + 1}`, ComputerName: toStr(c), Protocol: 'WSMAN' }));
});

def('Test-Connection', { syn: 'Test-Connection [-TargetName] <String[]> [-TcpPort <Int32>] [-Quiet] [-Count <Int32>]', d: 'Teste la connectivité ICMP ou un port TCP (PowerShell 7).' }, (S, b) => {
  const targets = propList(pget(b, 'TargetName', 'ComputerName') ?? b.pos[0]) || [];
  const port = pget(b, 'TcpPort') ? Number(pget(b, 'TcpPort')) : null;
  const quiet = !!pget(b, 'Quiet');
  const out = [];
  for (const t of targets) {
    const clean = toStr(t).replace(/\.aurora\.local$|\.aurora-sport\.fr$/i, '');
    const key = Object.keys(S.L.hosts).find(k => k.toLowerCase() === clean.toLowerCase());
    const h = key ? S.L.hosts[key] : null;
    let ok = !!h;
    if (h && port) {
      if (port === 5985 || port === 5986) ok = !!h.remoting.winrm;
      else if (port === 22) ok = !!h.remoting.ssh;
      else if (port === 445) ok = h.os.platform === 'Win32NT';
      else if (port === 389 || port === 636 || port === 9389) ok = h.name === 'SRV-AD01';
      else if (port === 80 || port === 443) ok = h.name === 'WEB01' || h.name === 'SRV-APP01';
    }
    if (quiet) out.push(ok);
    else out.push(T('PSCustomObject', { Source: S.host, Destination: t, Address: h ? h.ip : '0.0.0.0', Status: ok ? 'Success' : 'TimedOut', Latency: ok ? 1 : null, TcpPort: port }));
  }
  return out;
});

// ===================================================================== Alias officiels PowerShell 7 + résolution de scripts .ps1
const ALIASES = {
  select: 'select-object',
  where: 'where-object',
  '?': 'where-object',
  '%': 'foreach-object',
  foreach: 'foreach-object',
  sort: 'sort-object',
  group: 'group-object',
  measure: 'measure-object',
  compare: 'compare-object',
  diff: 'compare-object',
  tee: 'tee-object',
  ft: 'format-table',
  fl: 'format-list',
  gcm: 'get-command',
  gm: 'get-member',
  help: 'get-help',
  man: 'get-help',
  gmo: 'get-module',
  ipmo: 'import-module',
  gsv: 'get-service',
  sasv: 'start-service',
  spsv: 'stop-service',
  gps: 'get-process',
  ps: 'get-process',
  gci: 'get-childitem',
  ls: 'get-childitem',
  dir: 'get-childitem',
  gi: 'get-item',
  gc: 'get-content',
  cat: 'get-content',
  type: 'get-content',
  sc: 'set-content',
  ac: 'add-content',
  ni: 'new-item',
  ri: 'remove-item',
  rm: 'remove-item',
  del: 'remove-item',
  cpi: 'copy-item',
  cp: 'copy-item',
  copy: 'copy-item',
  mvi: 'move-item',
  mv: 'move-item',
  move: 'move-item',
  cd: 'set-location',
  sl: 'set-location',
  pwd: 'get-location',
  gl: 'get-location',
  cls: 'clear-host',
  clear: 'clear-host',
  echo: 'write-output',
  write: 'write-output',
  ipcsv: 'import-csv',
  epcsv: 'export-csv',
  icm: 'invoke-command',
  etsn: 'enter-pssession',
  exsn: 'exit-pssession',
  nsn: 'new-pssession',
  gsn: 'get-pssession',
  rsn: 'remove-pssession',
  gcim: 'get-ciminstance',
  h: 'get-history',
  history: 'get-history',
  sleep: 'start-sleep',
};

function checkPolicyForFile(S, fullPath, text, callerCmd) {
  const pol = PW.effectiveExecutionPolicy(S.L, S.host);
  if (pol === 'Bypass' || pol === 'Unrestricted') return;
  if (pol === 'Restricted') {
    throw new PSError(`File ${fullPath} cannot be loaded because running scripts is disabled on this system. For more information, see about_Execution_Policies.`, { cmd: callerCmd, id: 'UnauthorizedAccess' });
  }
  const sig = PW.sig.verifySignature(S.L, text);
  if (pol === 'AllSigned') {
    if (sig.status !== 'Valid') {
      throw new PSError(`File ${fullPath} cannot be loaded. The file ${fullPath} is not digitally signed (Status: ${sig.status}). You cannot run this script on the current system under AllSigned execution policy.`, { cmd: callerCmd, id: 'UnauthorizedAccess' });
    }
  } else if (pol === 'RemoteSigned') {
    const n = fsNode(S.L, S.host, fullPath, S.cwd);
    if (sig.status === 'HashMismatch') {
      throw new PSError(`File ${fullPath} cannot be loaded. The contents of file ${fullPath} might have been tampered with (HashMismatch).`, { cmd: callerCmd, id: 'UnauthorizedAccess' });
    }
    if (n && n.fromInternet && sig.status !== 'Valid') {
      throw new PSError(`File ${fullPath} cannot be loaded. The file was downloaded from the internet and is not digitally signed (RemoteSigned).`, { cmd: callerCmd, id: 'UnauthorizedAccess' });
    }
  }
}

Object.assign(K, {
  fmtTable, fmtObj, render, mkCertObj, mkAdUserObj, mkAdGroupObj, mkAdComputerObj, mkMgUserObj, mkMgGroupObj, C,
  def, DOC_BY_NAME, shouldRun, handleCmdError, propList, parseCsvText, ALIASES, checkPolicyForFile, errText
});
})(typeof window !== 'undefined' ? window : globalThis);

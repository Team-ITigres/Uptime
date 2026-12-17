/* Uptime · Stockage — Windows Server 2025 (SRV-FICHIERS01) : PowerShell 5.1 (iSCSI, MPIO, Storage, SMB) et vssadmin
   (partie de engine.js, chargée après lui). Le noyau appelle ST.ps.exec et ST.ps.prompt pour la session Windows. */
(function (G) {
'use strict';
const ST = G.STO;
if (!ST || !ST.sh) throw new Error('storage : sim.js et engine.js doivent être chargés avant engine-pwsh.js');
const U = ST.util;
const { wsz, parseSize, isoT, uuid, clone, KiB, MiB, GiB, TiB, p2 } = U;
const { WIN, ev, ipOf } = ST.sh;

// =====================================================================================  Windows Server 2025 : PowerShell 5.1
const PS = ST.ps = {};
const WD = (L) => L.win;
const ACCOUNTS = /^(AURORA\\(GG-[\w-]+|Admins du domaine|Utilisateurs du domaine|Domain Admins|Domain Users|svc-[\w-]+)|BUILTIN\\Administrators|BUILTIN\\Administrateurs|Everyone|Tout le monde|NT AUTHORITY\\Authenticated Users|Authenticated Users|CREATOR OWNER)$/i;
PS.prompt = S => `PS ${S.cwd}> `;
function psTok(line) { // jetons PowerShell : chaînes, blocs { }, opérateurs | ; , =
  const out = []; let i = 0;
  while (i < line.length) {
    const c = line[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === '#') break;
    if (c === "'" || c === '"') { let j = i + 1, s = ''; while (j < line.length && line[j] !== c) { if (c === '"' && line[j] === '`') { s += line[j + 1]; j += 2; continue; } s += line[j++]; } out.push({ s, q: c }); i = j + 1; continue; }
    if (c === '{') { let d = 0, j = i; for (; j < line.length; j++) { if (line[j] === '{') d++; if (line[j] === '}' && --d === 0) break; } out.push({ block: line.slice(i + 1, j).trim() }); i = j + 1; continue; }
    if (c === '|' || c === ';' || c === ',') { out.push({ op: c }); i++; continue; }
    if (c === '=' && !out.length) { out.push({ op: '=' }); i++; continue; }
    let j = i; while (j < line.length && !/[\s|;,]/.test(line[j]) && !(line[j] === '=' && out.length === 1 && out[0].s && out[0].s.startsWith('$') && j === i)) j++;
    const w = line.slice(i, j);
    if (/^\$\w+$/.test(w) && line.slice(j).trim().startsWith('=') && !out.length) { out.push({ s: w, v: true }); i = j; const k = line.indexOf('=', j); out.push({ op: '=' }); i = k + 1; continue; }
    out.push({ s: w }); i = j;
  }
  return out;
}
function psVal(S, t) {
  if (t.block != null) return { block: t.block };
  if (t.q) return t.q === '"' ? t.s.replace(/\$(\w+)/g, (m, n) => S.vars[n.toLowerCase()] != null ? String(S.vars[n.toLowerCase()]) : '') : t.s;
  const w = t.s;
  if (/^\$true$/i.test(w)) return true; if (/^\$false$/i.test(w)) return false; if (/^\$null$/i.test(w)) return null;
  if (/^\$\w+$/.test(w)) return S.vars[w.slice(1).toLowerCase()];
  const m = w.match(/^(\d+(?:\.\d+)?)(KB|MB|GB|TB)?$/i); if (m) return +m[1] * ({ KB: KiB, MB: MiB, GB: GiB, TB: TiB }[(m[2] || '').toUpperCase()] || 1);
  return w;
}
function psErr(cmd, msg, line, cat, fq) {
  return `${cmd} : ${msg}\nAt line:1 char:1\n+ ${line}\n+ ${'~'.repeat(Math.min(80, Math.max(3, line.length)))}\n    + CategoryInfo          : ${cat || `NotSpecified: (:) [${cmd}], CimException`}\n    + FullyQualifiedErrorId : ${fq && /,/.test(fq) ? fq : (fq || 'HRESULT 0x80070057') + ',' + cmd}`;
}
// ---------------------------------------------------------------------------------- objets et vues
const psSize = b => b == null ? '' : wsz(b);
function diskObj(L, d) { return { _t: 'Disk', Number: d.num, FriendlyName: d.name, SerialNumber: d.serial, HealthStatus: d.health, OperationalStatus: d.online ? 'Online' : 'Offline', Size: d.size, PartitionStyle: d.style, IsOffline: !d.online, IsReadOnly: d.ro, IsBoot: d.boot, IsSystem: !!d.sys, BusType: d.bus, NumberOfPartitions: (d.parts || []).length, OfflineReason: d.online ? null : (d.dup ? 'Redundant Path' : 'Policy'), _d: d }; }
function volObj(v) { return { _t: 'Volume', DriveLetter: v.letter, FriendlyName: v.label, FileSystemType: v.fs, DriveType: 'Fixed', HealthStatus: 'Healthy', OperationalStatus: 'OK', SizeRemaining: v.free, Size: v.size, AllocationUnitSize: v.au || 4096, _v: v }; }
function partObj(dk, p) { return { _t: 'Partition', DiskNumber: dk.num, PartitionNumber: p.num, DriveLetter: p.letter || '', Offset: p.off, Size: p.size, Type: p.type, _dk: dk, _p: p }; }
const VIEWS = {
  Disk: { kind: 'table', cols: [['Number', o => o.Number, 1], ['Friendly Name', o => o.FriendlyName.length > 34 ? o.FriendlyName.slice(0, 31) + '...' : o.FriendlyName], ['Serial Number', o => String(o.SerialNumber).slice(0, 15)], ['HealthStatus', o => o.HealthStatus], ['OperationalStatus', o => o.OperationalStatus], ['Total Size', o => psSize(o.Size), 1], ['Partition Style', o => o.PartitionStyle]] },
  Volume: { kind: 'table', cols: [['DriveLetter', o => o.DriveLetter], ['FriendlyName', o => o.FriendlyName], ['FileSystemType', o => o.FileSystemType], ['DriveType', o => o.DriveType], ['HealthStatus', o => o.HealthStatus], ['OperationalStatus', o => o.OperationalStatus], ['SizeRemaining', o => psSize(o.SizeRemaining), 1], ['Size', o => psSize(o.Size), 1]] },
  Partition: { kind: 'table', head: o => `\n   DiskPath: \\\\?\\scsi#disk&ven_lio-org&prod_${String(o._dk.name).split(' ')[1] || 'disk'}#1&1c121344&0&000000#{53f56307-b6bf-11d0-94f2-00a0c91efb8b}\n`, cols: [['PartitionNumber', o => o.PartitionNumber], ['DriveLetter', o => o.DriveLetter], ['Offset', o => o.Offset, 1], ['Size', o => psSize(o.Size), 1], ['Type', o => o.Type]] },
  Service: { kind: 'table', cols: [['Status', o => o.Status], ['Name', o => o.Name], ['DisplayName', o => o.DisplayName]] },
  SmbShare: { kind: 'table', cols: [['Name', o => o.Name], ['ScopeName', o => o.ScopeName], ['Path', o => o.Path], ['Description', o => o.Description]] },
  SmbShareAccess: { kind: 'table', cols: [['Name', o => o.Name], ['ScopeName', o => o.ScopeName], ['AccountName', o => o.AccountName], ['AccessControlType', o => o.AccessControlType], ['AccessRight', o => o.AccessRight]] },
  IscsiTarget: { kind: 'table', cols: [['IsConnected', o => show(o.IsConnected), 1], ['NodeAddress', o => o.NodeAddress], ['PSComputerName', () => '']] },
  Feature: { kind: 'table', cols: [['Display Name', o => `[${o.Installed ? 'X' : ' '}] ${o.DisplayName}`], ['Name', o => o.Name], ['Install State', o => o.InstallState, 1]] },
  ClaimSettings: { kind: 'table', cols: [['Name', o => o.Name], ['Value', o => show(o.Value)]] },
};
function fmtTable(objs, cols) {
  const rows = objs.map(o => cols.map(c => { const v = c[1](o); return v == null ? '' : typeof v === 'boolean' ? (v ? 'True' : 'False') : String(v); }));
  const w = cols.map((c, i) => Math.max(c[0].length, ...rows.map(r => r[i].length)));
  const fmt = r => r.map((x, i) => cols[i][2] ? x.padStart(w[i]) : (i === r.length - 1 ? x : x.padEnd(w[i]))).join(' ').replace(/\s+$/, '');
  return '\n' + [fmt(cols.map(c => c[0])), fmt(cols.map((c, i) => '-'.repeat(c[0].length).padEnd(cols[i][2] ? 0 : 0))), ...rows.map(fmt)].join('\n') + '\n';
}
function propsOf(o) { return Object.keys(o).filter(k => !k.startsWith('_')); }
function show(v) { return v == null ? '' : typeof v === 'boolean' ? (v ? 'True' : 'False') : Array.isArray(v) ? '{' + v.join(', ') + '}' : String(v); }
function fmtList(objs, props) { return '\n' + objs.map(o => { const ks = props || propsOf(o), w = Math.max(...ks.map(k => k.length)); return ks.map(k => `${k.padEnd(w)} : ${show(o[k])}`).join('\n'); }).join('\n\n') + '\n'; }
function psFormat(objs) {
  if (!objs.length) return '';
  if (objs.every(o => typeof o !== 'object' || o === null)) return objs.map(show).join('\n');
  const t = objs[0]._t, V = VIEWS[t];
  if (V && objs.every(o => o._t === t)) { const head = V.head ? V.head(objs[0]) : ''; return head + fmtTable(objs, V.cols); }
  const ks = propsOf(objs[0]);
  if (ks.length <= 4 && !objs[0]._list) return fmtTable(objs, ks.map(k => [k, o => show(o[k]), typeof objs[0][k] === 'number']));
  return fmtList(objs);
}
// ---------------------------------------------------------------------------------- évaluation d'un filtre Where-Object
function psCond(S, expr, o) {
  const m = String(expr).trim().match(/^\$_\.(\w+)\s+-(eq|ne|like|notlike|gt|lt|ge|le|match)\s+(.+)$/i) || String(expr).trim().match(/^(\w+)\s+-(eq|ne|like|notlike|gt|lt|ge|le|match)\s+(.+)$/i);
  if (!m) return true;
  let v = m[3].trim().replace(/^['"]|['"]$/g, ''); const a = o[Object.keys(o).find(k => k.toLowerCase() === m[1].toLowerCase())];
  if (/^\$true$/i.test(v)) v = true; else if (/^\$false$/i.test(v)) v = false; else if (/^\d+$/.test(v)) v = +v;
  const s = x => String(x).toLowerCase();
  switch (m[2].toLowerCase()) {
    case 'eq': return typeof v === 'boolean' ? a === v : s(a) === s(v);
    case 'ne': return typeof v === 'boolean' ? a !== v : s(a) !== s(v);
    case 'like': return new RegExp('^' + s(v).replace(/[.+^$()|\\]/g, '\\$&').replace(/\*/g, '.*') + '$').test(s(a));
    case 'notlike': return !new RegExp('^' + s(v).replace(/[.+^$()|\\]/g, '\\$&').replace(/\*/g, '.*') + '$').test(s(a));
    case 'match': return new RegExp(v, 'i').test(String(a));
    case 'gt': return +a > +v; case 'lt': return +a < +v; case 'ge': return +a >= +v; case 'le': return +a <= +v;
  }
  return true;
}
// ---------------------------------------------------------------------------------- cmdlets
const sw = 's', vl = 'v';
const COMMON = { Confirm: sw, Force: sw, Verbose: sw, WhatIf: sw, ErrorAction: vl, CimSession: vl, ThrottleLimit: vl, AsJob: sw };
const CM = {};
function cm(name, params, pos, fn) { CM[name.toLowerCase()] = { name, p: Object.assign({}, params, COMMON), pos: pos || [], fn }; }
const ALI = { ls: 'get-childitem', dir: 'get-childitem', gci: 'get-childitem', cls: 'clear-host', clear: 'clear-host', where: 'where-object', '?': 'where-object', select: 'select-object', ft: 'format-table', fl: 'format-list', sort: 'sort-object', cd: 'set-location', sl: 'set-location', echo: 'write-output', md: 'mkdir', gsv: 'get-service', sasv: 'start-service' };
function svcObj(W, n) { const s = W.svc[n]; return { _t: 'Service', Status: s.status, Name: n, DisplayName: s.disp, StartType: s.start }; }
function findSvc(W, n) { return Object.keys(W.svc).find(k => k.toLowerCase() === String(n || '').toLowerCase() || W.svc[k].disp.toLowerCase() === String(n || '').toLowerCase()); }
cm('Get-Service', { Name: vl, DisplayName: vl }, ['Name'], (S, P) => { const W = WD(S.L); if (!P.Name) return { objs: Object.keys(W.svc).map(n => svcObj(W, n)) }; const n = findSvc(W, P.Name); if (!n) return { err: `Cannot find any service with service name '${P.Name}'.`, cat: `ObjectNotFound: (${P.Name}:String) [Get-Service], ServiceCommandException`, fq: 'NoServiceFoundForGivenName,Microsoft.PowerShell.Commands.GetServiceCommand' }; ev(S, { t: 'ps-svc', svc: n }); return { objs: [svcObj(W, n)] }; });
cm('Set-Service', { Name: vl, StartupType: vl, Status: vl }, ['Name'], (S, P) => { const W = WD(S.L), n = findSvc(W, P.Name); if (!n) return { err: `Service ${P.Name} was not found on computer '.'.`, cat: `ObjectNotFound: (.:String) [Set-Service], InvalidOperationException` }; if (P.StartupType) { if (!/^(Automatic|Manual|Disabled|AutomaticDelayedStart)$/i.test(P.StartupType)) return { err: `Cannot bind parameter 'StartupType'. Cannot convert value "${P.StartupType}" to type "System.ServiceProcess.ServiceStartMode". Error: "Unable to match the identifier name ${P.StartupType} to a valid enumerator name. Specify one of the following enumerator names and try again:\nBoot, System, Automatic, Manual, Disabled"`, cat: 'InvalidArgument: (:) [Set-Service], ParameterBindingException' }; W.svc[n].start = P.StartupType.replace(/^./, c => c.toUpperCase()); } if (P.Status) W.svc[n].status = /run/i.test(P.Status) ? 'Running' : 'Stopped'; ev(S, { t: 'ps-set-service', svc: n }); return {}; });
for (const [v, st] of [['Start', 'Running'], ['Stop', 'Stopped'], ['Restart', 'Running']]) cm(v + '-Service', { Name: vl, DisplayName: vl, PassThru: sw }, ['Name'], (S, P) => { const W = WD(S.L), n = findSvc(W, P.Name || P.DisplayName); if (!n) return { err: `Cannot find any service with service name '${P.Name}'.`, cat: `ObjectNotFound: (${P.Name}:String) [${v}-Service], ServiceCommandException` }; if (v === 'Start' && W.svc[n].start === 'Disabled') return { err: `Service '${W.svc[n].disp} (${n})' cannot be started due to the following error: Cannot start service ${n} on computer '.'.`, cat: `OpenError: (System.ServiceProcess.ServiceController:ServiceController) [Start-Service], ServiceCommandException` }; W.svc[n].status = st; ev(S, { t: 'ps-svc-' + v.toLowerCase(), svc: n }); return { text: v === 'Start' ? `WARNING: Waiting for service '${W.svc[n].disp} (${n})' to start...` : '', objs: P.PassThru ? [svcObj(W, n)] : [] }; });
cm('Get-WindowsFeature', { Name: vl }, ['Name'], (S, P) => { const W = WD(S.L); const F = [{ _t: 'Feature', DisplayName: 'File and Storage Services', Name: 'FileAndStorage-Services', Installed: true, InstallState: 'Installed' }, { _t: 'Feature', DisplayName: 'Multipath I/O', Name: 'Multipath-IO', Installed: W.mpio.installed, InstallState: W.mpio.installed ? 'Installed' : 'Available' }, { _t: 'Feature', DisplayName: 'SMB 1.0/CIFS File Sharing Support', Name: 'FS-SMB1', Installed: false, InstallState: 'Available' }]; return { objs: F.filter(f => !P.Name || new RegExp('^' + String(P.Name).replace(/\*/g, '.*') + '$', 'i').test(f.Name)) }; });
cm('Install-WindowsFeature', { Name: vl, IncludeManagementTools: sw, Restart: sw }, ['Name'], (S, P) => { const W = WD(S.L); if (!/^Multipath-IO$/i.test(P.Name || '')) return { err: `ArgumentNotValid: Role, role service, or feature not found: '${P.Name}'.`, cat: 'InvalidArgument: (:) [Install-WindowsFeature], Exception' }; const was = W.mpio.installed; W.mpio.installed = true; return { objs: [{ Success: true, 'Restart Needed': was ? 'No' : 'Yes', 'Exit Code': was ? 'NoChangeNeeded' : 'SuccessRestartRequired', 'Feature Result': was ? '{}' : '{Multipath I/O}' }] }; });
cm('Get-MSDSMAutomaticClaimSettings', {}, [], S => { const W = WD(S.L); ev(S, { t: 'ps-mpio-claim' }); return { objs: [{ _t: 'ClaimSettings', Name: 'SAS', Value: false }, { _t: 'ClaimSettings', Name: 'iSCSI', Value: !!W.mpio.claim }] }; });
cm('Enable-MSDSMAutomaticClaim', { BusType: vl }, ['BusType'], (S, P) => { const W = WD(S.L); if (!/^(iSCSI|SAS)$/i.test(P.BusType || '')) return { err: `Cannot validate argument on parameter 'BusType'. The argument "${P.BusType}" does not belong to the set "iSCSI,SAS" specified by the ValidateSet attribute.`, cat: 'InvalidData: (:) [Enable-MSDSMAutomaticClaim], ParameterBindingValidationException' }; const was = W.mpio.claim; W.mpio.claim = true; return { text: was ? '' : 'WARNING: The changes will take effect after the computer is restarted.' }; });
cm('Get-MSDSMGlobalDefaultLoadBalancePolicy', {}, [], S => ({ objs: [WD(S.L).mpio.lb || 'None'] }));
cm('Set-MSDSMGlobalDefaultLoadBalancePolicy', { Policy: vl }, ['Policy'], (S, P) => { if (!/^(None|FOO|RR|LQD|LB)$/i.test(P.Policy || '')) return { err: `Cannot validate argument on parameter 'Policy'. The argument "${P.Policy}" does not belong to the set "None,FOO,RR,LQD,LB" specified by the ValidateSet attribute.`, cat: 'InvalidData: (:) [Set-MSDSMGlobalDefaultLoadBalancePolicy], ParameterBindingValidationException' }; WD(S.L).mpio.lb = P.Policy.toUpperCase(); return {}; });
cm('Get-MPIOSetting', {}, [], () => ({ objs: [{ _list: true, PathVerificationState: 'Disabled', PathVerificationPeriod: 30, PDORemovePeriod: 20, RetryCount: 3, RetryInterval: 1, UseCustomPathRecoveryTime: 'Disabled', CustomPathRecoveryTime: 40, DiskTimeoutValue: 60 }] }));
// ---------------------------------------------------------------------------------- iSCSI côté Windows
const LIOH = 'stor01';
function needIscsi(S, cmd) { const W = WD(S.L); return W.svc.MSiSCSI.status !== 'Running' ? { err: 'The Microsoft iSCSI initiator service has not been started.', cat: `NotSpecified: (MSFT_iSCSITargetPortal:ROOT/Microsoft/...TargetPortal) [${cmd}], CimException`, fq: 'HRESULT 0x80070426' } : null; }
function winReach(W, ip) { return W.ips.some(x => x.split('.').slice(0, 3).join('.') === ip.split('.').slice(0, 3).join('.')); }
function portalObj(W, p) { return { _list: true, InitiatorInstanceName: p.init ? 'ROOT\\ISCSIPRT\\0000_0' : '', InitiatorPortalAddress: p.init || '', IsDataDigest: false, IsHeaderDigest: false, TargetPortalAddress: p.addr, TargetPortalPortNumber: 3260, PSComputerName: '' }; }
function discovered(S) { const W = WD(S.L), T = S.L.h[LIOH].lio, set = new Set(); for (const p of W.portals) ST.lio.listening(T, p.addr).forEach(x => set.add(x.iqn)); return [...set]; }
function sessObj(W, c) { return { _list: true, AuthenticationType: c.auth ? 'ONEWAYCHAP' : 'NONE', InitiatorInstanceName: 'ROOT\\ISCSIPRT\\0000_0', InitiatorNodeAddress: W.iqn, InitiatorPortalAddress: c.init || '0.0.0.0', InitiatorSideIdentifier: '400001370' + String(c.sid).padStart(3, '0'), IsConnected: true, IsDataDigest: false, IsDiscovered: true, IsHeaderDigest: false, IsPersistent: !!c.persistent, NumberOfConnections: 1, SessionIdentifier: `ffffe30d1c8b2010-400001370000${String(c.sid).padStart(4, '0')}`, TargetNodeAddress: c.target, TargetSideIdentifier: '0' + c.sid + '00', PSComputerName: '' }; }
cm('New-IscsiTargetPortal', { TargetPortalAddress: vl, TargetPortalPortNumber: vl, InitiatorPortalAddress: vl, InitiatorInstanceName: vl, AuthenticationType: vl, ChapUsername: vl, ChapSecret: vl }, ['TargetPortalAddress'], (S, P) => {
  const W = WD(S.L), e = needIscsi(S, 'New-IscsiTargetPortal'); if (e) return e;
  const ip = P.TargetPortalAddress; if (!ip) return { err: 'Cannot process command because of one or more missing mandatory parameters: TargetPortalAddress.', cat: 'InvalidArgument: (:) [New-IscsiTargetPortal], ParameterBindingException', fq: 'MissingMandatoryParameter' };
  if (P.InitiatorPortalAddress && !W.ips.includes(P.InitiatorPortalAddress)) return { err: 'The specified initiator portal address is not valid.', fq: 'HRESULT 0xefff0013' };
  const T = S.L.h[LIOH].lio;
  if (!winReach(W, ip) || !ST.lio.listening(T, ip).length) return { err: 'Connection Failed.', fq: 'HRESULT 0xefff0003' };
  if (W.portals.some(p => p.addr === ip)) return { err: 'The target portal already exists.', fq: 'HRESULT 0xefff0033' };
  const p = { addr: ip, init: P.InitiatorPortalAddress || '' }; W.portals.push(p);
  ev(S, { t: 'win-portal', ip });
  return { objs: [portalObj(W, p)] };
});
cm('Get-IscsiTargetPortal', {}, [], S => ({ objs: WD(S.L).portals.map(p => portalObj(WD(S.L), p)) }));
cm('Remove-IscsiTargetPortal', { TargetPortalAddress: vl }, ['TargetPortalAddress'], (S, P) => { const W = WD(S.L); W.portals = W.portals.filter(p => p.addr !== P.TargetPortalAddress); return {}; });
cm('Update-IscsiTarget', { NodeAddress: vl }, [], () => ({}));
cm('Get-IscsiTarget', { NodeAddress: vl }, [], S => { const W = WD(S.L), e = needIscsi(S, 'Get-IscsiTarget'); if (e) return e; ev(S, { t: 'win-targets' }); return { objs: discovered(S).map(iqn => ({ _t: 'IscsiTarget', IsConnected: W.conns.some(c => c.target === iqn), NodeAddress: iqn })) }; });
cm('Connect-IscsiTarget', { NodeAddress: vl, TargetPortalAddress: vl, TargetPortalPortNumber: vl, InitiatorPortalAddress: vl, IsMultipathEnabled: vl, IsPersistent: vl, AuthenticationType: vl, ChapUsername: vl, ChapSecret: vl, InitiatorInstanceName: vl }, ['NodeAddress'], (S, P) => {
  const W = WD(S.L), L = S.L, e = needIscsi(S, 'Connect-IscsiTarget'); if (e) return e;
  const iqn = P.NodeAddress; if (!iqn) return { err: 'Cannot process command because of one or more missing mandatory parameters: NodeAddress.', cat: 'InvalidArgument: (:) [Connect-IscsiTarget], ParameterBindingException', fq: 'MissingMandatoryParameter' };
  if (!discovered(S).includes(iqn)) return { err: 'The target name is not found or is marked as hidden from login.', fq: 'HRESULT 0xefff003c' };
  const ip = P.TargetPortalAddress || W.portals[0].addr;
  if (W.conns.some(c => c.target === iqn && c.portal === ip)) return { err: 'The target has already been logged in via an iSCSI session.', fq: 'HRESULT 0xefff003f' };
  if (!winReach(W, ip)) return { err: 'Connection Failed.', fq: 'HRESULT 0xefff0003' };
  const auth = /chap/i.test(P.AuthenticationType || '') ? { method: 'CHAP', user: P.ChapUsername || W.iqn, pass: P.ChapSecret } : { method: 'None' };
  if (auth.pass && (auth.pass.length < 12 || auth.pass.length > 16)) return { err: 'The CHAP secret is invalid.', fq: 'HRESULT 0xefff0015' };
  const r = ST.lio.login(L, LIOH, iqn, ip, { iqn: W.iqn, auth });
  if (r.err) return { err: r.err === 'auth' ? 'Authentication Failure.' : r.err === 'notfound' ? 'The target name is not found or is marked as hidden from login.' : 'Connection Failed.', fq: r.err === 'auth' ? 'HRESULT 0xefff0024' : 'HRESULT 0xefff0003' };
  const c = { target: iqn, portal: ip, init: P.InitiatorPortalAddress || W.ips.find(x => winReach({ ips: [x] }, ip)), mpio: P.IsMultipathEnabled === true, persistent: P.IsPersistent === true, luns: r.luns, sid: W.conns.length + 1, auth: auth.method === 'CHAP' };
  W.conns.push(c);
  ev(S, { t: 'win-connect', iqn, portal: ip, mpio: c.mpio, persistent: c.persistent });
  return { objs: [sessObj(W, c)] };
});
cm('Disconnect-IscsiTarget', { NodeAddress: vl, SessionIdentifier: vl }, ['NodeAddress'], (S, P) => { const W = WD(S.L); const n = W.conns.length; W.conns = W.conns.filter(c => !(c.target === P.NodeAddress)); if (n === W.conns.length) return { err: 'The session does not exist.', fq: 'HRESULT 0xefff0040' }; return {}; });
cm('Get-IscsiSession', {}, [], S => { const W = WD(S.L); ev(S, { t: 'win-sessions' }); return { objs: W.conns.map(c => sessObj(W, c)) }; });
cm('Get-IscsiConnection', {}, [], S => ({ objs: WD(S.L).conns.map(c => ({ _list: true, ConnectionIdentifier: `ffffe30d1c8b2010-${c.sid}`, InitiatorAddress: c.init, InitiatorPortNumber: 51000 + c.sid, TargetAddress: c.portal, TargetPortNumber: 3260, PSComputerName: '' })) }));
cm('Register-IscsiSession', { SessionIdentifier: vl, IsMultipathEnabled: vl }, [], S => { WD(S.L).conns.forEach(c => { c.persistent = true; }); return {}; });
// ---------------------------------------------------------------------------------- disques, partitions, volumes
function getDisk(S, n) { return ST.win.disks(S.L).find(d => d.num === +n) || null; }
const noDisk = (cmd, n) => ({ err: `No MSFT_Disk objects found with property 'Number' equal to '${n}'.  Verify the value of the property and retry.`, cat: `ObjectNotFound: (${n}:UInt32) [${cmd}], CimJobException`, fq: `CmdletizationQuery_NotFound_Number,${cmd}` });
cm('Get-Disk', { Number: vl, FriendlyName: vl, SerialNumber: vl, UniqueId: vl }, ['Number'], (S, P) => { const ds = ST.win.disks(S.L); ev(S, { t: 'win-getdisk' }); if (P.Number != null) { const d = ds.find(x => x.num === +P.Number); return d ? { objs: [diskObj(S.L, d)] } : noDisk('Get-Disk', P.Number); } return { objs: ds.map(d => diskObj(S.L, d)) }; });
cm('Set-Disk', { Number: vl, IsOffline: vl, IsReadOnly: vl, InputObject: vl }, ['Number'], (S, P, inp) => {
  const d = inp && inp[0] && inp[0]._d ? inp[0]._d : getDisk(S, P.Number); if (!d) return noDisk('Set-Disk', P.Number);
  if (d.sys) return { err: 'The requested access path is already in use.', fq: 'StorageWMI 42002' };
  if (d.dup && P.IsOffline === false) return { err: 'The disk is a redundant path to a disk that is already online. Enable MPIO to aggregate paths.', fq: 'StorageWMI 40001' };
  if (P.IsOffline != null) d.st.online = !P.IsOffline;
  if (P.IsReadOnly != null) { if (!d.st.online) return { err: 'The disk is offline.', fq: 'StorageWMI 40001' }; d.st.ro = !!P.IsReadOnly; }
  ev(S, { t: 'win-setdisk', num: d.num }); return {};
});
cm('Initialize-Disk', { Number: vl, PartitionStyle: vl, InputObject: vl }, ['Number'], (S, P, inp) => {
  const d = inp && inp[0] && inp[0]._d ? inp[0]._d : getDisk(S, P.Number); if (!d) return noDisk('Initialize-Disk', P.Number);
  if (!d.online) return { err: 'The disk is offline.', fq: 'StorageWMI 41001' };
  if (d.ro) return { err: 'The media is write protected.', fq: 'StorageWMI 40001' };
  if (d.style !== 'RAW') return { err: 'The disk has already been initialized.', fq: 'StorageWMI 41001' };
  const ps = String(P.PartitionStyle || 'GPT').toUpperCase(); if (!/^(GPT|MBR)$/.test(ps)) return { err: `Cannot validate argument on parameter 'PartitionStyle'. The argument "${P.PartitionStyle}" does not belong to the set "Unknown,MBR,GPT" specified by the ValidateSet attribute.`, cat: 'InvalidData: (:) [Initialize-Disk], ParameterBindingValidationException' };
  if (ps === 'MBR' && d.size > 2 * TiB) return { err: 'The disk is too large to be initialized as MBR: use GPT for disks larger than 2 TB.', fq: 'StorageWMI 41006' };
  d.st.style = ps; d.st.parts = ps === 'GPT' ? [{ num: 1, type: 'Reserved', size: 16 * MiB - 16 * KiB, off: 17408 }] : [];
  ev(S, { t: 'win-init', num: d.num, style: ps }); return {};
});
cm('Get-Partition', { DiskNumber: vl, DriveLetter: vl }, ['DiskNumber'], (S, P) => { const out = []; for (const d of ST.win.disks(S.L)) { if (P.DiskNumber != null && d.num !== +P.DiskNumber) continue; if (d.dup) continue; for (const p of (d.parts || [])) if (!P.DriveLetter || p.letter === String(P.DriveLetter).toUpperCase()) out.push(partObj(d, p)); } return { objs: out }; });
cm('New-Partition', { DiskNumber: vl, UseMaximumSize: sw, Size: vl, DriveLetter: vl, AssignDriveLetter: sw, InputObject: vl, GptType: vl }, ['DiskNumber'], (S, P, inp) => {
  const d = inp && inp[0] && inp[0]._d ? inp[0]._d : getDisk(S, P.DiskNumber); if (!d) return noDisk('New-Partition', P.DiskNumber);
  if (d.style === 'RAW') return { err: 'The disk has not been initialized.', fq: 'StorageWMI 41008' };
  if (!d.online || d.ro) return { err: !d.online ? 'The disk is offline.' : 'The media is write protected.', fq: 'StorageWMI 40001' };
  const used = d.st.parts.reduce((x, p) => x + p.size, 0) + MiB, free = d.size - used;
  if (free < 16 * MiB) return { err: 'Not enough available capacity', fq: 'StorageWMI 40000' };
  const size = P.UseMaximumSize ? free : Math.min(free, +P.Size || free);
  let letter = P.DriveLetter ? String(P.DriveLetter).replace(':', '').toUpperCase() : P.AssignDriveLetter ? 'E' : '';
  if (letter && ST.win.volumes(S.L).some(v => v.letter === letter)) return { err: 'The requested access path is already in use.', fq: 'StorageWMI 42002' };
  const p = { num: d.st.parts.length + 1, type: 'Basic', size, letter, off: 16777216 + (d.st.parts.length - 1) * 0, vol: null };
  d.st.parts.push(p);
  ev(S, { t: 'win-part', num: d.num, letter }); return { objs: [partObj(d, p)] };
});
cm('Format-Volume', { DriveLetter: vl, FileSystem: vl, NewFileSystemLabel: vl, AllocationUnitSize: vl, Partition: vl, Full: sw }, ['DriveLetter'], (S, P, inp) => {
  let part = inp && inp[0] && inp[0]._p ? inp[0]._p : null;
  if (!part) { const letter = String(P.DriveLetter || '').replace(':', '').toUpperCase(); for (const st of Object.values(WD(S.L).lun)) for (const p of st.parts) if (p.letter === letter) part = p; if (!part) return { err: `No MSFT_Volume objects found with property 'DriveLetter' equal to '${letter}'.  Verify the value of the property and retry.`, cat: `ObjectNotFound: (${letter}:Char) [Format-Volume], CimJobException`, fq: 'CmdletizationQuery_NotFound_DriveLetter,Format-Volume' }; }
  const fs = String(P.FileSystem || 'NTFS').toUpperCase().replace('REFS', 'ReFS');
  if (!/^(NTFS|ReFS|FAT32|exFAT)$/i.test(fs)) return { err: `Cannot validate argument on parameter 'FileSystem'. The argument "${P.FileSystem}" does not belong to the set "FAT,FAT32,exFAT,NTFS,ReFS" specified by the ValidateSet attribute.`, cat: 'InvalidData: (:) [Format-Volume], ParameterBindingValidationException' };
  const au = +(P.AllocationUnitSize || 4096);
  if (![4096, 8192, 16384, 32768, 65536, 131072, 262144, 524288, 1048576, 2097152].includes(au) || (fs === 'ReFS' && ![4096, 65536].includes(au))) return { err: 'Invalid Parameter', fq: 'StorageWMI 5' };
  if (fs === 'FAT32' && part.size > 32 * GiB) return { err: 'The volume size is too big.', fq: 'StorageWMI 43' };
  part.vol = { label: P.NewFileSystemLabel || '', fs: fs === 'NTFS' ? 'NTFS' : fs, au, used: Math.round(part.size * (fs === 'ReFS' ? 0.009 : 0.0006)), files: {} };
  ev(S, { t: 'win-format', letter: part.letter, fs: part.vol.fs, au });
  return { objs: [volObj(ST.win.volumes(S.L).find(v => v.part === part))], dt: 8 };
});
cm('Get-Volume', { DriveLetter: vl, FileSystemLabel: vl }, ['DriveLetter'], (S, P) => { const vs = ST.win.volumes(S.L).filter(v => !P.DriveLetter || v.letter === String(P.DriveLetter).replace(':', '').toUpperCase()); if (P.DriveLetter && !vs.length) return { err: `No MSFT_Volume objects found with property 'DriveLetter' equal to '${P.DriveLetter}'.  Verify the value of the property and retry.`, cat: `ObjectNotFound: (${P.DriveLetter}:Char) [Get-Volume], CimJobException` }; ev(S, { t: 'win-getvol' }); return { objs: vs.map(volObj) }; });
// ---------------------------------------------------------------------------------- fichiers
function winResolve(S, p) { const abs = /^[A-Za-z]:/.test(p) ? p : S.cwd.replace(/\\$/, '') + '\\' + p; return ST.win.path(S.L, abs.replace(/\//g, '\\')); }
cm('New-Item', { Path: vl, ItemType: vl, Name: vl, Value: vl }, ['Path'], (S, P) => {
  const full = P.Name ? String(P.Path).replace(/\\$/, '') + '\\' + P.Name : P.Path, r = winResolve(S, full);
  if (!r) return { err: `Could not find a part of the path '${full}'.`, cat: `WriteError: (${full}:String) [New-Item], DirectoryNotFoundException`, fq: 'CreateDirectoryIOError,Microsoft.PowerShell.Commands.NewItemCommand' };
  if (r.vol.files[r.rel]) return { err: `An item with the specified name ${full} already exists.`, cat: `ResourceExists: (${full}:String) [New-Item], IOException`, fq: 'DirectoryExist,Microsoft.PowerShell.Commands.NewItemCommand' };
  const par = r.rel.includes('\\') ? r.rel.slice(0, r.rel.lastIndexOf('\\')) : '';
  if (par && !r.vol.files[par]) return { err: `Could not find a part of the path '${full}'.`, cat: `WriteError: (${full}:String) [New-Item], DirectoryNotFoundException` };
  const dir = /^dir/i.test(P.ItemType || 'File'); r.vol.files[r.rel] = dir ? { d: 1, m: S.L.clock } : { c: P.Value || '', sz: String(P.Value || '').length, m: S.L.clock };
  ev(S, { t: 'win-mkdir', path: full });
  const d = U.locd(S.L.clock);
  return { text: `\n\n    Directory: ${r.letter}:\\${par}\n\n\nMode                 LastWriteTime         Length Name\n----                 -------------         ------ ----\n${dir ? 'd-----' : '-a----'}        ${p2(d.getUTCDate())}/${p2(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}     ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}${dir ? '                ' : '              0 '}${r.rel.split('\\').pop()}\n` };
});
cm('Get-ChildItem', { Path: vl }, ['Path'], (S, P) => { const r = winResolve(S, P.Path || S.cwd); if (!r) return { err: `Cannot find path '${P.Path}' because it does not exist.`, cat: `ObjectNotFound: (${P.Path}:String) [Get-ChildItem], ItemNotFoundException` }; const pre = r.rel ? r.rel + '\\' : ''; const names = Object.keys(r.vol.files).filter(k => k.startsWith(pre) && !k.slice(pre.length).includes('\\') && k !== r.rel); return { text: names.length ? `\n\n    Directory: ${r.letter}:\\${r.rel}\n\n\nMode                 LastWriteTime         Length Name\n----                 -------------         ------ ----\n` + names.map(n => `${r.vol.files[n].d ? 'd-----' : '-a----'}        14/12/2026     09:12                ${n.slice(pre.length)}`).join('\n') + '\n' : '' }; });
cm('Set-Location', { Path: vl }, ['Path'], (S, P) => { const r = winResolve(S, P.Path || 'C:\\'); if (!r || (r.rel && !(r.vol.files[r.rel] || {}).d && r.letter !== 'C')) return { err: `Cannot find path '${P.Path}' because it does not exist.`, cat: `ObjectNotFound: (${P.Path}:String) [Set-Location], ItemNotFoundException` }; S.cwd = `${r.letter}:\\${r.rel}`; return {}; });
// ---------------------------------------------------------------------------------- partages SMB
function shareObj(n, s) { return { _t: 'SmbShare', Name: n, ScopeName: '*', Path: s.path, Description: s.desc || '', FolderEnumerationMode: s.abe ? 'AccessBased' : 'Unrestricted', EncryptData: !!s.enc, CachingMode: s.cache || 'Manual', CurrentUsers: 0 }; }
function findShare(W, n) { return Object.keys(W.shares).find(k => k.toLowerCase() === String(n || '').toLowerCase()); }
const noShare = (cmd, n) => ({ err: `No MSFT_SMBShare objects found with property 'Name' equal to '${n}'.  Verify the value of the property and retry.`, cat: `ObjectNotFound: (${n}:String) [${cmd}], CimJobException`, fq: `CmdletizationQuery_NotFound_Name,${cmd}` });
function accList(v) { return v == null ? [] : (Array.isArray(v) ? v : [v]).map(String); }
cm('New-SmbShare', { Name: vl, Path: vl, Description: vl, FullAccess: vl, ChangeAccess: vl, ReadAccess: vl, NoAccess: vl, FolderEnumerationMode: vl, EncryptData: vl, CachingMode: vl, ContinuouslyAvailable: vl, ConcurrentUserLimit: vl }, ['Name', 'Path'], (S, P) => {
  const W = WD(S.L);
  if (!P.Name || !P.Path) return { err: 'Cannot process command because of one or more missing mandatory parameters: ' + (!P.Name ? 'Name' : 'Path') + '.', cat: 'InvalidArgument: (:) [New-SmbShare], ParameterBindingException', fq: 'MissingMandatoryParameter' };
  if (findShare(W, P.Name)) return { err: 'The name has already been shared.', fq: 'Windows System Error 2118' };
  const r = winResolve(S, P.Path); if (!r || (r.rel && !(r.vol.files[r.rel] || {}).d)) return { err: 'The system cannot find the file specified.', fq: 'Windows System Error 2' };
  const acc = []; const add = (list, right) => { for (const a of accList(list)) { if (!ACCOUNTS.test(a)) return a; acc.push({ a, right, type: 'Allow' }); } return null; };
  const bad = add(P.FullAccess, 'Full') || add(P.ChangeAccess, 'Change') || add(P.ReadAccess, 'Read') || accList(P.NoAccess).find(a => !ACCOUNTS.test(a));
  if (bad) return { err: 'No mapping between account names and security IDs was done.', fq: 'Windows System Error 1332' };
  accList(P.NoAccess).forEach(a => acc.push({ a, right: 'Full', type: 'Deny' }));
  if (!acc.length) acc.push({ a: 'Everyone', right: 'Read', type: 'Allow' });
  if (P.FolderEnumerationMode && !/^(AccessBased|Unrestricted)$/i.test(P.FolderEnumerationMode)) return { err: `Cannot bind parameter 'FolderEnumerationMode'. Cannot convert value "${P.FolderEnumerationMode}" to type "Microsoft.Management.Infrastructure.CimInstance#ROOT/Microsoft/Windows/SMB/MSFT_SmbShare.FolderEnumerationMode".`, cat: 'InvalidArgument: (:) [New-SmbShare], ParameterBindingException' };
  W.shares[P.Name] = { path: `${r.letter}:\\${r.rel}`, desc: P.Description || '', abe: /^AccessBased$/i.test(P.FolderEnumerationMode || ''), enc: P.EncryptData === true, cache: P.CachingMode || 'Manual', acc };
  ev(S, { t: 'win-share', name: P.Name });
  return { objs: [shareObj(P.Name, W.shares[P.Name])] };
});
cm('Get-SmbShare', { Name: vl, Special: vl }, ['Name'], (S, P) => { const W = WD(S.L); if (P.Name) { const n = findShare(W, P.Name); if (!n) return noShare('Get-SmbShare', P.Name); return { objs: [shareObj(n, W.shares[n])] }; } return { objs: Object.keys(W.shares).sort().map(n => shareObj(n, W.shares[n])) }; });
cm('Set-SmbShare', { Name: vl, FolderEnumerationMode: vl, EncryptData: vl, CachingMode: vl, Description: vl }, ['Name'], (S, P) => { const W = WD(S.L), n = findShare(W, P.Name); if (!n) return noShare('Set-SmbShare', P.Name); const s = W.shares[n]; if (P.FolderEnumerationMode) s.abe = /^AccessBased$/i.test(P.FolderEnumerationMode); if (P.EncryptData != null) s.enc = P.EncryptData === true; if (P.CachingMode) s.cache = P.CachingMode; if (P.Description != null) s.desc = P.Description; ev(S, { t: 'win-share-set', name: n }); return { confirm: `Performing operation 'Modify' on Target '*,${n}'.` }; });
cm('Remove-SmbShare', { Name: vl }, ['Name'], (S, P) => { const W = WD(S.L), n = findShare(W, P.Name); if (!n) return noShare('Remove-SmbShare', P.Name); if (W.shares[n].special) return { err: 'Access is denied.', fq: 'Windows System Error 5' }; return { confirm: `Performing operation 'Delete' on Target '*,${n}'.`, then: () => { delete W.shares[n]; } }; });
function accObj(n, x) { return { _t: 'SmbShareAccess', Name: n, ScopeName: '*', AccountName: x.a, AccessControlType: x.type, AccessRight: x.right }; }
cm('Get-SmbShareAccess', { Name: vl }, ['Name'], (S, P) => { const W = WD(S.L), n = findShare(W, P.Name); if (!n) return noShare('Get-SmbShareAccess', P.Name); const s = W.shares[n]; ev(S, { t: 'win-share-acc', name: n }); return { objs: (s.acc || [{ a: 'BUILTIN\\Administrators', right: 'Full', type: 'Allow' }]).map(x => accObj(n, x)) }; });
cm('Grant-SmbShareAccess', { Name: vl, AccountName: vl, AccessRight: vl }, ['Name'], (S, P) => {
  const W = WD(S.L), n = findShare(W, P.Name); if (!n) return noShare('Grant-SmbShareAccess', P.Name);
  if (!/^(Full|Change|Read|Custom)$/i.test(P.AccessRight || '')) return { err: `Cannot validate argument on parameter 'AccessRight'. The argument "${P.AccessRight}" does not belong to the set "Full,Change,Read,Custom" specified by the ValidateSet attribute.`, cat: 'InvalidData: (:) [Grant-SmbShareAccess], ParameterBindingValidationException' };
  const list = accList(P.AccountName); if (list.some(a => !ACCOUNTS.test(a))) return { err: 'No mapping between account names and security IDs was done.', fq: 'Windows System Error 1332' };
  const s = W.shares[n]; s.acc = s.acc || [];
  return { confirm: `Performing operation 'Modify' on Target '*,${n}'.`, then: () => { for (const a of list) { s.acc = s.acc.filter(x => x.a.toLowerCase() !== a.toLowerCase() || x.type !== 'Allow'); s.acc.push({ a, right: P.AccessRight.replace(/^./, c => c.toUpperCase()), type: 'Allow' }); } ev(S, { t: 'win-grant', name: n }); return s.acc.map(x => accObj(n, x)); } };
});
cm('Revoke-SmbShareAccess', { Name: vl, AccountName: vl }, ['Name'], (S, P) => { const W = WD(S.L), n = findShare(W, P.Name); if (!n) return noShare('Revoke-SmbShareAccess', P.Name); const s = W.shares[n]; const list = accList(P.AccountName).map(x => x.toLowerCase()); return { confirm: `Performing operation 'Modify' on Target '*,${n}'.`, then: () => { s.acc = (s.acc || []).filter(x => !list.includes(x.a.toLowerCase())); ev(S, { t: 'win-revoke', name: n }); return s.acc.map(x => accObj(n, x)); } }; });
cm('Get-SmbServerConfiguration', {}, [], S => { const W = WD(S.L); return { objs: [{ _list: true, AnnounceServer: false, AuditSmb1Access: false, EnableSMB1Protocol: !!W.smb1, EnableSMB2Protocol: true, EncryptData: !!W.smbEnc, RejectUnencryptedAccess: true, RequireSecuritySignature: true, EnableSecuritySignature: true, EnableLeasing: true, EnableMultiChannel: true, ServerHidden: true }] }; });
cm('Set-SmbServerConfiguration', { EnableSMB1Protocol: vl, EncryptData: vl, RequireSecuritySignature: vl }, [], (S, P) => { const W = WD(S.L); return { confirm: "Performing operation 'Modify' on Target 'SMB Server Configuration'.", then: () => { if (P.EnableSMB1Protocol != null) W.smb1 = P.EnableSMB1Protocol === true; if (P.EncryptData != null) W.smbEnc = P.EncryptData === true; } }; });
// ---------------------------------------------------------------------------------- réseau et divers
cm('Test-NetConnection', { ComputerName: vl, Port: vl, InformationLevel: vl }, ['ComputerName'], (S, P) => {
  const W = WD(S.L), ip = ipOf(S, P.ComputerName || '') || P.ComputerName, port = +(P.Port || 0);
  const same = winReach(W, String(ip)), lan = /^10\.(10|30)\.10\./.test(ip);
  let ok = same || lan;
  if (ok && port === 3260) ok = !!S.L.h[LIOH].lio && ST.lio.listening(S.L.h[LIOH].lio, ip).length > 0;
  else if (ok && port && port !== 22 && port !== 445 && port !== 2049) ok = false;
  const src = W.ips.find(x => x.split('.').slice(0, 3).join('.') === String(ip).split('.').slice(0, 3).join('.')) || W.ips[0];
  const alias = src.startsWith('10.20.') ? 'SAN-A' : src.startsWith('10.21.') ? 'SAN-B' : 'Ethernet';
  ev(S, { t: 'win-tnc', ip, port, ok });
  const o = { _list: true, ComputerName: P.ComputerName, RemoteAddress: ip, RemotePort: port || undefined, InterfaceAlias: alias, SourceAddress: src };
  if (port) o.TcpTestSucceeded = ok; else o.PingSucceeded = same || lan;
  if (o.RemotePort === undefined) delete o.RemotePort;
  return { text: port && !ok ? `WARNING: TCP connect to (${ip} : ${port}) failed` : '', objs: [o] };
});
cm('Get-NetIPAddress', { AddressFamily: vl, InterfaceAlias: vl }, [], S => ({ objs: WD(S.L).ips.map(ip => ({ IPAddress: ip, InterfaceAlias: ip.startsWith('10.20.') ? 'SAN-A' : ip.startsWith('10.21.') ? 'SAN-B' : 'Ethernet', PrefixLength: 24, AddressFamily: 'IPv4' })) }));
cm('Clear-Host', {}, [], () => ({ clear: true }));
cm('Get-Date', {}, [], S => { const d = U.locd(S.L.clock); return { text: `\n${['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'][d.getUTCDay()]} ${d.getUTCDate()} ${['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][d.getUTCMonth()]} ${d.getUTCFullYear()} ${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}\n` }; });
cm('Write-Output', { InputObject: vl }, ['InputObject'], (S, P) => ({ objs: [P.InputObject] }));
cm('Get-Command', { Name: vl, Module: vl }, ['Name'], (S, P) => ({ text: '\nCommandType     Name                                               Version    Source\n-----------     ----                                               -------    ------\n' + Object.values(CM).map(c => c.name).filter(n => !P.Name || new RegExp('^' + String(P.Name).replace(/\*/g, '.*') + '$', 'i').test(n)).sort().map(n => `Cmdlet          ${n.padEnd(50)} ${'1.0.0.0'.padEnd(10)} ${/Iscsi/.test(n) ? 'iSCSI' : /Smb/.test(n) ? 'SmbShare' : /MSDSM|MPIO/.test(n) ? 'MPIO' : /Disk|Partition|Volume/.test(n) ? 'Storage' : 'Microsoft.PowerShell.Management'}`).join('\n') + '\n' }));
cm('Get-Help', { Name: vl }, ['Name'], () => ({ text: 'Cmdlets disponibles sur SRV-FICHIERS01 : tape Get-Command (ou Get-Command *Iscsi*, *Smb*, *Disk*).\nOutils natifs : vssadmin, mpclaim, ipconfig, hostname.\nTab complète les noms de cmdlets et de paramètres.' }));
// pipeline : filtres et mise en forme
cm('Where-Object', { FilterScript: vl, Property: vl, EQ: sw, Value: vl }, ['FilterScript'], (S, P, inp, raw) => ({ objs: (inp || []).filter(o => psCond(S, raw, o)) }));
cm('Select-Object', { Property: vl, First: vl, ExpandProperty: vl, Last: vl }, ['Property'], (S, P, inp) => { let a = inp || []; if (P.First) a = a.slice(0, +P.First); if (P.Last) a = a.slice(-P.Last); if (P.ExpandProperty) return { objs: a.map(o => o[Object.keys(o).find(k => k.toLowerCase() === P.ExpandProperty.toLowerCase())]) }; if (!P.Property) return { objs: a }; const props = accList(P.Property); return { objs: a.map(o => { const n = { _list: props.length > 4 }; props.forEach(p => { const k = Object.keys(o).find(x => x.toLowerCase() === p.toLowerCase()); n[k || p] = k ? o[k] : ''; }); return n; }) }; });
cm('Format-Table', { Property: vl, AutoSize: sw }, ['Property'], (S, P, inp) => { const a = inp || []; if (!a.length) return {}; const props = P.Property ? accList(P.Property) : (VIEWS[a[0]._t] ? null : propsOf(a[0])); if (!props) return { text: psFormat(a) }; return { text: fmtTable(a, props.map(p => [p, o => show(o[Object.keys(o).find(k => k.toLowerCase() === p.toLowerCase())])])) }; });
cm('Format-List', { Property: vl }, ['Property'], (S, P, inp) => { const a = inp || []; const props = P.Property && P.Property !== '*' ? accList(P.Property) : null; return { text: fmtList(a, props ? props.map(p => Object.keys(a[0] || {}).find(k => k.toLowerCase() === p.toLowerCase()) || p) : null) }; });
cm('Sort-Object', { Property: vl, Descending: sw }, ['Property'], (S, P, inp) => { const a = (inp || []).slice(); if (P.Property) a.sort((x, y) => String(x[P.Property]).localeCompare(String(y[P.Property]), 'fr', { numeric: true })); if (P.Descending) a.reverse(); return { objs: a }; });
cm('Measure-Object', {}, [], (S, P, inp) => ({ text: `\n\nCount    : ${(inp || []).length}\nAverage  :\nSum      :\nMaximum  :\nMinimum  :\nProperty :\n` }));
// ---------------------------------------------------------------------------------- outils natifs : vssadmin, mpclaim, ipconfig, hostname
const VSSH = 'vssadmin 1.1 - Volume Shadow Copy Service administrative command-line tool\n(C) Copyright 2001-2013 Microsoft Corp.\n';
function vssadmin(S, args) {
  const W = WD(S.L), a = args.map(x => x.toLowerCase()), kv = {}; args.forEach(x => { const m = x.match(/^\/(\w+)=(.+)$/); if (m) kv[m[1].toLowerCase()] = m[2]; });
  const vol = x => String(x || '').replace(/\\$/, '').toUpperCase().replace(/^([A-Z]):?$/, '$1');
  const volOk = l => l === 'C' || ST.win.volumes(S.L).some(v => v.letter === l && v.fs);
  const verb = a.slice(0, 2).join(' ');
  if (verb === 'list shadows') {
    const sh = W.vss.shadows.filter(x => !kv.for || x.for === vol(kv.for));
    ev(S, { t: 'vss-list' });
    if (!sh.length) return VSSH + '\nNo items found that satisfy the query.';
    return VSSH + '\n' + sh.map((x, i) => `Contents of shadow copy set ID: {${x.set}}\n   Contained 1 shadow copies at creation time: ${isoT(x.t).replace(/^(\d+)-(\d+)-(\d+)/, '$3/$2/$1')}\n      Shadow Copy ID: {${x.id}}\n         Original Volume: (${x.for}:)\\\\?\\Volume{${uuid('vol' + x.for)}}\\\n         Shadow Copy Volume: \\\\?\\GLOBALROOT\\Device\\HarddiskVolumeShadowCopy${i + 1}\n         Originating Machine: SRV-FICHIERS01.aurora.local\n         Service Machine: SRV-FICHIERS01.aurora.local\n         Provider: 'Microsoft Software Shadow Copy provider 1.0'\n         Type: ClientAccessible\n         Attributes: Persistent, Client-accessible, No auto release, No writers, Differential`).join('\n\n');
  }
  if (verb === 'list shadowstorage') { if (!W.vss.storage.length) return VSSH + '\nNo items found that satisfy the query.'; return VSSH + '\n' + W.vss.storage.map(x => { const v = ST.win.volumes(S.L).find(y => y.letter === x.on) || { size: 0 }; const max = /%$/.test(x.max) ? v.size * parseFloat(x.max) / 100 : x.max === 'UNBOUNDED' ? v.size : parseSize(x.max).bytes; return `Shadow Copy Storage association\n   For volume: (${x.for}:)\\\\?\\Volume{${uuid('vol' + x.for)}}\\\n   Shadow Copy Storage volume: (${x.on}:)\\\\?\\Volume{${uuid('vol' + x.on)}}\\\n   Used Shadow Copy Storage space: ${wsz(W.vss.shadows.filter(s => s.for === x.for).length * 312 * MiB)} (0%)\n   Allocated Shadow Copy Storage space: ${wsz(W.vss.shadows.filter(s => s.for === x.for).length * 320 * MiB)} (0%)\n   Maximum Shadow Copy Storage space: ${wsz(max)} (${/%$/.test(x.max) ? x.max : Math.round(max / v.size * 100) + '%'})`; }).join('\n\n'); }
  if (verb === 'add shadowstorage' || verb === 'resize shadowstorage') {
    const f = vol(kv.for), on = vol(kv.on || kv.for), max = String(kv.maxsize || 'UNBOUNDED').toUpperCase();
    if (!f || !volOk(f) || !volOk(on)) return { err: VSSH + '\nError: Invalid option value.' };
    if (!/^(UNBOUNDED|\d+%|\d+(KB|MB|GB|TB))$/.test(max)) return { err: VSSH + '\nError: Invalid option value.' };
    const ex = W.vss.storage.find(x => x.for === f);
    if (verb === 'add shadowstorage' && ex) return { err: VSSH + '\nError: The specified shadow copy storage association already exists.' };
    if (verb === 'resize shadowstorage' && !ex) return { err: VSSH + '\nError: The specified shadow copy storage association was not found.' };
    if (ex) ex.max = max; else W.vss.storage.push({ for: f, on, max });
    ev(S, { t: 'vss-storage', for: f, on, max });
    return VSSH + (verb === 'add shadowstorage' ? '\nSuccessfully added the shadow copy storage association' : '\nSuccessfully resized the shadow copy storage association');
  }
  if (verb === 'create shadow') {
    const f = vol(kv.for); if (!f || !volOk(f)) return { err: VSSH + '\nError: Invalid option value.' };
    W.svc.VSS.status = 'Running';
    const id = uuid('shadow' + f + S.L.clock), set = uuid('set' + f + S.L.clock), v = ST.win.volumes(S.L).find(y => y.letter === f);
    W.vss.shadows.push({ id, set, for: f, t: S.L.clock, files: v && v.vol ? clone(v.vol.files) : {} });
    ev(S, { t: 'vss-create', for: f });
    return VSSH + `\nSuccessfully created shadow copy for '${f}:\\'\n    Shadow Copy ID: {${id}}\n    Shadow Copy Volume Name: \\\\?\\GLOBALROOT\\Device\\HarddiskVolumeShadowCopy${W.vss.shadows.length}`;
  }
  if (verb === 'delete shadows') { const f = vol(kv.for); const n = W.vss.shadows.length; W.vss.shadows = a.includes('/oldest') ? W.vss.shadows.filter((x, i, l) => !(x.for === f && i === l.findIndex(y => y.for === f))) : W.vss.shadows.filter(x => x.for !== f && !a.includes('/all')); return VSSH + `\nSuccessfully deleted the ${n - W.vss.shadows.length} specified shadow copies.`; }
  return { err: VSSH + '\nError: Invalid command.\n\n---- Commands Supported ----\n\nAdd ShadowStorage     - Add a new volume shadow copy storage association\nCreate Shadow         - Create a new volume shadow copy\nDelete Shadows        - Delete volume shadow copies\nList Shadows          - List volume shadow copies\nList ShadowStorage    - List volume shadow copy storage associations\nResize ShadowStorage  - Resize a volume shadow copy storage association' };
}
function mpclaim(S, args) {
  const W = WD(S.L), disks = ST.win.disks(S.L).filter(d => d.mpio);
  if (args[0] === '-s' && args[1] === '-d' && args[2] != null) {
    const d = disks[+args[2]]; if (!d) return { err: `MPIO Disk${args[2]} not found.` };
    return `MPIO Disk${args[2]}: ${p2(d.paths)} Paths, ${({ RR: 'Round Robin', LQD: 'Least Queue Depth', FOO: 'Fail Over Only', LB: 'Least Blocks', NONE: 'Round Robin' })[(W.mpio.lb || 'RR').toUpperCase()]}, Symmetric Access\n    SN: ${d.serial}\n    Supported Load Balance Policies: FOO RR RRWS LQD WP LB\n\n    Path ID          State              SCSI Address      Weight\n    ---------------------------------------------------------------------------\n` + Array.from({ length: d.paths }, (_, i) => `    000000007703000${d.paths - 1 - i} Active/Optimized   003|000|00${d.paths - 1 - i}|000   0\n        TPG_State : Active/Optimized  , TPG_Id: 0, : 0`).join('\n\n');
  }
  if (args[0] === '-s' && args[1] === '-d') { ev(S, { t: 'win-mpclaim' }); return `For more information about a particular disk, use 'mpclaim -s -d #' where # is the MPIO disk number.\n\nMPIO Disk    System Disk  LB Policy    DSM Name\n-------------------------------------------------------------------------------\n` + (disks.length ? disks.map((d, i) => `MPIO Disk${i}   Disk ${d.num}       ${(W.mpio.lb || 'RR').padEnd(12)} Microsoft DSM`).join('\n') : 'No MPIO disks are present.'); }
  if (args[0] === '-h') return 'Hardware IDs claimed by MSDSM:\n-------------------------------------------------------------------------------\n' + (W.mpio.claim ? '"MSFT2005iSCSIBusType_0x9"' : '');
  return { err: 'mpclaim: usage : mpclaim -s -d [#] | mpclaim -h | mpclaim -r -i -a "" (requires a restart)' };
}
function ipconfig(S) { const W = WD(S.L); return '\nWindows IP Configuration\n\n' + W.ips.map(ip => `\nEthernet adapter ${ip.startsWith('10.20.') ? 'SAN-A' : ip.startsWith('10.21.') ? 'SAN-B' : 'Ethernet'}:\n\n   Connection-specific DNS Suffix  . : ${ip.startsWith('10.10.') ? 'aurora.local' : ''}\n   IPv4 Address. . . . . . . . . . . : ${ip}\n   Subnet Mask . . . . . . . . . . . : 255.255.255.0\n   Default Gateway . . . . . . . . . : ${ip.startsWith('10.10.') ? '10.10.10.1' : ''}`).join('\n'); }
const NATIVE = { vssadmin, mpclaim, 'mpclaim.exe': mpclaim, 'vssadmin.exe': vssadmin, ipconfig, hostname: () => WIN, whoami: () => 'aurora\\adm-ql01' };
// ---------------------------------------------------------------------------------- exécution PowerShell
function psConfirm(S, text, then) {
  return { ask: 'Confirm\nAre you sure you want to perform this action?\n' + text + '\n[Y] Yes  [A] Yes to All  [N] No  [L] No to All  [S] Suspend  [?] Help (default is "Y"): ', then };
}
function psRun(S, line) {
  const toks = psTok(line);
  if (!toks.length) return { out: '' };
  let assign = null;
  if (toks[0].v && toks[1] && toks[1].op === '=') { assign = toks[0].s.slice(1).toLowerCase(); toks.splice(0, 2); }
  const segs = [[]]; for (const t of toks) { if (t.op === '|') segs.push([]); else segs[segs.length - 1].push(t); }
  let objs = null, text = [], dt = 0;
  for (let si = 0; si < segs.length; si++) {
    const seg = segs[si]; if (!seg.length) return { out: "At line:1 char:" + (line.indexOf('|') + 2) + "\n+ " + line + "\nAn empty pipe element is not allowed.\n    + CategoryInfo          : ParserError: (:) [], ParentContainsErrorRecordException\n    + FullyQualifiedErrorId : EmptyPipeElement" };
    const name0 = seg[0].s || '';
    if (seg.length === 1 && /^\$\w+$/.test(name0)) { const v = S.vars[name0.slice(1).toLowerCase()]; objs = v == null ? [] : Array.isArray(v) ? v : [v]; continue; }
    const nat = NATIVE[name0.toLowerCase()];
    if (nat) { const r = nat(S, seg.slice(1).map(t => t.s != null ? t.s : '')); if (r && r.err) return { out: r.err }; text.push(String(r)); objs = null; continue; }
    const key = ALI[name0.toLowerCase()] || name0.toLowerCase();
    if (key === 'mkdir') { const p = seg[1] ? psVal(S, seg[1]) : ''; const r = CM['new-item'].fn(S, { Path: p, ItemType: 'Directory' }); if (r.err) return { out: psErr('New-Item', r.err, line, r.cat, r.fq) }; text.push(r.text); continue; }
    const c = CM[key];
    if (!c) return { out: `${name0} : The term '${name0}' is not recognized as the name of a cmdlet, function, script file, or operable program. Check the spelling of the name, or if a path was included, verify that the path is correct and try again.\nAt line:1 char:1\n+ ${line}\n+ ${'~'.repeat(Math.max(1, name0.length))}\n    + CategoryInfo          : ObjectNotFound: (${name0}:String) [], CommandNotFoundException\n    + FullyQualifiedErrorId : CommandNotFoundException` };
    // paramètres
    const P = {}; let pi = 0; const rawRest = [];
    for (let i = 1; i < seg.length; i++) {
      const t = seg[i];
      if (t.s && !t.q && /^-[A-Za-z]/.test(t.s) && !/^-\d/.test(t.s)) {
        const mm = t.s.slice(1).match(/^([A-Za-z0-9]+)(?::(.*))?$/); const pn = mm ? mm[1] : t.s.slice(1);
        const cands = Object.keys(c.p).filter(k => k.toLowerCase() === pn.toLowerCase());
        const pref = cands.length ? cands : Object.keys(c.p).filter(k => k.toLowerCase().startsWith(pn.toLowerCase()));
        if (key === 'where-object') { rawRest.push(t.s); continue; }
        if (pref.length !== 1) return { out: psErr(c.name, pref.length ? `Parameter cannot be processed because the parameter name '${pn}' is ambiguous. Possible matches include: ${pref.map(x => '-' + x).join(' ')}.` : `A parameter cannot be found that matches parameter name '${pn}'.`, line, `InvalidArgument: (:) [${c.name}], ParameterBindingException`, (pref.length ? 'AmbiguousParameter' : 'NamedParameterNotFound') + `,${c.name}`) };
        const k = pref[0];
        if (mm && mm[2] != null) { P[k] = psVal(S, { s: mm[2] }); continue; }
        if (c.p[k] === sw) { P[k] = true; continue; }
        const vals = []; let j = i + 1;
        while (j < seg.length) { vals.push(psVal(S, seg[j])); if (seg[j + 1] && seg[j + 1].op === ',') j += 2; else break; }
        if (!vals.length) return { out: psErr(c.name, `Missing an argument for parameter '${k}'. Specify a parameter of type 'System.String' and try again.`, line, `InvalidArgument: (:) [${c.name}], ParameterBindingException`, `MissingArgument,${c.name}`) };
        P[k] = vals.length > 1 ? vals : vals[0]; i = j; continue;
      }
      if (t.op === ',') continue;
      if (key === 'where-object') { rawRest.push(t.block != null ? t.block : t.q ? `'${t.s}'` : t.s); continue; }
      const vals = [psVal(S, t)]; let j = i; while (seg[j + 1] && seg[j + 1].op === ',' && seg[j + 2]) { vals.push(psVal(S, seg[j + 2])); j += 2; } i = j;
      const pk = c.pos[pi++]; if (!pk) return { out: psErr(c.name, `A positional parameter cannot be found that accepts argument '${t.s || t.block}'.`, line, `InvalidArgument: (:) [${c.name}], ParameterBindingException`, `PositionalParameterNotFound,${c.name}`) };
      P[pk] = vals.length > 1 ? vals : vals[0];
    }
    const r = c.fn(S, P, objs, rawRest.join(' ')) || {};
    if (r.err) return { out: (text.concat([psErr(c.name, r.err, line, r.cat, r.fq)])).filter(Boolean).join('\n') };
    if (r.clear) return { clear: true };
    dt += r.dt || 0;
    if (r.confirm) {
      const run2 = () => { const res = r.then ? r.then() : null; return res && res.length ? psFormat(res) : ''; };
      if (P.Force || P.Confirm === false) { const t2 = run2(); if (t2) text.push(t2); objs = null; continue; }
      const cf = psConfirm(S, r.confirm, run2); return { out: text.join('\n'), ask: cf.ask, pending: ans => ({ out: /^(y|a|)$/i.test(ans) ? cf.then() : '' }) };
    }
    if (r.text) text.push(r.text);
    objs = r.objs || null;
  }
  if (assign) { S.vars[assign] = objs && objs.length === 1 ? objs[0] : objs; return { out: text.join('\n'), dt }; }
  if (objs && objs.length) text.push(psFormat(objs));
  return { out: text.filter(x => x !== '').join('\n'), dt };
}
PS.exec = (S, line) => {
  line = String(line == null ? '' : line);
  if (S.pending) { const f = S.pending; S.pending = null; const r = f(line.trim()) || {}; S.L.clock += 2; return { out: String(r.out || '').replace(/\n+$/, '') }; }
  if (!line.trim()) return { out: '' };
  S.hist.push(line);
  const outs = []; let res = {};
  for (const part of line.split(/;(?=(?:[^'"]*['"][^'"]*['"])*[^'"]*$)/)) { if (!part.trim()) continue; res = psRun(S, part.trim()); if (res.clear) { S.L.clock += 1; return { clear: true, out: '' }; } if (res.out) outs.push(res.out); if (res.ask) break; }
  S.L.clock += Math.max(1, Math.round(res.dt || 2));
  const o = { out: outs.join('\n').replace(/^\n+/, '').replace(/\n+$/, '') };
  if (res.ask) { S.pending = res.pending; o.ask = res.ask.split('\n').pop(); o.out = (o.out ? o.out + '\n' : '') + res.ask.split('\n').slice(0, -1).join('\n'); }
  return o;
};

Object.assign(ST.sh, { CM, ALI, NATIVE }); // lus par la complétion (noyau)
})(typeof window !== 'undefined' ? window : globalThis);

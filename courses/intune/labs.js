/* Uptime · Intune — les 8 missions (G.LABS). Sept missions se réalisent entièrement au terminal (Microsoft Graph PowerShell
   sur ADM-QL01, outils du poste sur les postes clients) ; le centre d'administration simulé partage le même état et reste une
   alternative. La mission 5 (empaquetage et publication Win32) se fait dans l'assistant du centre d'administration.
   Les missions s'enchaînent : la mise en place d'une mission rejoue les solutions des précédentes. */
(function (G) {
'use strict';
const INT = G.INT; const { lc, D, H } = INT.util; const Q = INT.Q;
const ADM = 'ADM-QL01';
const dev = (L, n) => Q.dev(L, n);
const grp = (L, n) => Q.grp(L, n);
const gid = (L, n) => (grp(L, n) || {}).id;
const ev = (L, k, f) => INT.hasEv(L, k, f);
const fileOf = (L, host, p) => { const fs = L.files[host] || {}; const k = Object.keys(fs).find(x => lc(x) === lc(p)); return k ? fs[k] : null; };
// lit un CSV écrit par Export-Csv (séparateur , ou ;) en objets { colonne: valeur }
function csv(L, host, p) {
  const t = fileOf(L, host, p); if (t == null || /^\u0000/.test(t)) return null;
  const lines = t.replace(/\r\n/g, '\n').split('\n').filter(Boolean); if (!lines.length) return [];
  const del = lines[0].includes(';') && !lines[0].includes('","') ? ';' : ',';
  const cells = l => { const out = []; let cur = '', q = false; for (let i = 0; i < l.length; i++) { const c = l[i]; if (q) { if (c === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"') q = true; else if (c === del) { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out; };
  const h = cells(lines[0]).map(x => lc(x.trim()));
  return lines.slice(1).map(l => { const r = {}; cells(l).forEach((v, i) => { r[h[i]] = v; }); return r; });
}
const names = rows => (rows || []).map(r => lc(r.devicename || '')).filter(Boolean).sort();
const sameSet = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const winDevs = L => L.devices.filter(d => !d.deleted && !d.isIos);
const targets = (L, asg, d) => !!INT.targeted(L, asg, d);
const incl = (o, g, L) => (o.assignments || []).some(a => a.mode !== 'exclude' && lc(a.groupId) === lc(gid(L, g)));
const excl = (o, g, L) => (o.assignments || []).some(a => a.mode === 'exclude' && lc(a.groupId) === lc(gid(L, g)));
// --- conformité
const newCp = L => L.compliance.find(p => /windows10CompliancePolicy/i.test(p['@odata.type']) && !/2024/.test(p.displayName));
// --- catalogue de paramètres
const setting = (c, k) => c.settings[k];
const blPol = L => L.configs.find(c => setting(c, 'device_vendor_msft_bitlocker_requiredeviceencryption') === '_1');
const lapsPols = L => L.configs.filter(c => setting(c, 'device_vendor_msft_laps_policies_backupdirectory') != null);
const keyEscrowed = (L, d) => { const rp = d.bl.protectors.find(p => p.type === 'RecoveryPassword'); return !!rp && L.bitlocker.some(k => k.id === rp.id.replace(/[{}]/g, '').toLowerCase() && k.deviceId === d.azureADDeviceId); };
// --- Autopilot
const NEW_SN = '5CG5194KQ2';
const apNew = L => Q.ap(L, NEW_SN);
const apEntra = L => INT.entraDevices(L).find(e => e.ap && lc(e.ap.serialNumber) === lc(NEW_SN));
const apProf = L => L.apProfiles.find(p => p.id !== 'ap-siege-legacy' && p.id !== 'ap-bil');
const dynSiege = L => L.groups.find(g => (g.groupTypes || []).includes('DynamicMembership') && /\[OrderID\]:SIEGE/i.test(g.membershipRule || ''));
// --- mises à jour
const rings = L => L.deviceConfigs.filter(r => /windowsUpdateForBusinessConfiguration/i.test(r['@odata.type']));
const pilotRing = L => rings(L).find(r => incl(r, 'GRP-INT-Pilote', L));
const prodRing = L => rings(L).find(r => incl(r, 'GRP-INT-Postes-Windows', L));
// --- correction proactive
const hsOf = L => L.scripts.find(s => /spoul/i.test(s.displayName + ' ' + INT.b64decode(s.detectionScriptContent || '')));
const fakeDev = (L, running) => { const d = JSON.parse(JSON.stringify(dev(L, 'AUR-BIL-01'))); d.deviceName = 'TEST-' + (running ? 'ON' : 'OFF'); d.services.Spooler = running ? 'Running' : 'Stopped'; return d; };
const detectWorks = (L, code) => { if (!code || !INT.psRun) return false; const L2 = { now: L.now, seq: L.seq, ev: [], devices: [], files: {}, hosts: {} }; const off = INT.psRun(L2, fakeDev(L, false), code, {}); const on = INT.psRun(L2, fakeDev(L, true), code, {}); return off.exit !== 0 && on.exit === 0; };
// --- accès conditionnel
const ca010 = L => L.ca.find(p => /^CA010/.test(p.displayName));

// ===================================================================== solutions (une commande réelle par ligne)
const SOL = {};
SOL[1] = { [ADM]: `Get-Module -Name Microsoft.Graph.DeviceManagement
Connect-MgGraph -Scopes "DeviceManagementManagedDevices.Read.All","DeviceManagementConfiguration.Read.All" -NoWelcome
Get-MgContext | Select-Object Account, Scopes
$parc = Get-MgDeviceManagementManagedDevice -All
$parc | Group-Object ComplianceState -NoElement
Get-MgDeviceManagementDeviceCompliancePolicyDeviceStateSummary
$parc | Select-Object DeviceName, UserPrincipalName, OperatingSystem, OSVersion, ComplianceState, IsEncrypted, LastSyncDateTime | Export-Csv -Path C:\\Rapports\\parc.csv -Delimiter ';' -Encoding utf8
$parc | Where-Object { $_.LastSyncDateTime -lt (Get-Date).AddDays(-30) } | Select-Object DeviceName, UserPrincipalName, LastSyncDateTime | Export-Csv -Path C:\\Rapports\\inactifs.csv -Delimiter ';' -Encoding utf8
$parc | Where-Object { $_.OperatingSystem -eq 'Windows' -and -not $_.IsEncrypted } | Select-Object DeviceName, UserPrincipalName, Model | Export-Csv -Path C:\\Rapports\\non-chiffres.csv -Delimiter ';' -Encoding utf8
Import-Csv -Path C:\\Rapports\\inactifs.csv -Delimiter ';'
Get-ChildItem C:\\Rapports` };
SOL[2] = { [ADM]: `Connect-MgGraph -Scopes "DeviceManagementConfiguration.ReadWrite.All","DeviceManagementManagedDevices.Read.All","Group.Read.All" -NoWelcome
$grp = Get-MgGroup -Filter "displayName eq 'GRP-INT-Postes-Windows'"
$grp | Select-Object DisplayName, MembershipRule
$old = Get-MgDeviceManagementDeviceCompliancePolicy -Filter "displayName eq 'WIN - Conformité de base (2024)'"
$old.AdditionalProperties
$block = @{ ruleName = 'PasswordRequired'; scheduledActionConfigurations = @(@{ actionType = 'block'; gracePeriodHours = 72; notificationTemplateId = ''; notificationMessageCCList = @() }) }
$body = @{ '@odata.type' = '#microsoft.graph.windows10CompliancePolicy'; displayName = 'WIN - Conformité Aurora 2027'; description = 'Socle des postes Windows, exigé par CA010'; osMinimumVersion = '10.0.26100'; bitLockerEnabled = $true; secureBootEnabled = $true; codeIntegrityEnabled = $true; tpmRequired = $true; defenderEnabled = $true; rtpEnabled = $true; antivirusRequired = $true; antiSpywareRequired = $true; signatureOutOfDate = $true; activeFirewallRequired = $true; scheduledActionsForRule = @($block) }
$cp = New-MgDeviceManagementDeviceCompliancePolicy -BodyParameter $body
New-MgDeviceManagementDeviceCompliancePolicyAssignment -DeviceCompliancePolicyId $cp.Id -Target @{ '@odata.type' = '#microsoft.graph.groupAssignmentTarget'; groupId = $grp.Id }
Remove-MgDeviceManagementDeviceCompliancePolicy -DeviceCompliancePolicyId $old.Id
Update-MgDeviceManagement -Settings @{ secureByDefault = $true; deviceComplianceCheckinThresholdDays = 14 }
(Get-MgDeviceManagement).Settings | Format-List
Get-MgDeviceManagementDeviceCompliancePolicyDeviceStatus -DeviceCompliancePolicyId $cp.Id | Where-Object Status -ne 'compliant' | Format-Table DeviceDisplayName, Status, UserName` };
SOL[3] = {
  'DESKTOP-OOBE': `Get-ExecutionPolicy
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned -Force
Install-Script -Name Get-WindowsAutopilotInfo -Force
Get-WindowsAutopilotInfo -Online -GroupTag SIEGE`,
  [ADM]: `Connect-MgGraph -Scopes "DeviceManagementServiceConfig.ReadWrite.All","Group.ReadWrite.All","Device.Read.All" -NoWelcome
Get-MgDeviceManagementWindowsAutopilotDeviceIdentity -Filter "contains(serialNumber,'5CG5194KQ2')" | Format-List SerialNumber, GroupTag, DeploymentProfileAssignmentStatus
$g = New-MgGroup -DisplayName 'GRP-INT-Autopilot-Siege' -Description 'Appareils Autopilot du siège (balise SIEGE)' -MailNickname 'grpintautopilotsiege' -MailEnabled:$false -SecurityEnabled -GroupTypes 'DynamicMembership' -MembershipRule '(device.devicePhysicalIds -any (_ -eq "[OrderID]:SIEGE"))' -MembershipRuleProcessingState 'On'
$oobe = @{ privacySettingsHidden = $true; eulaHidden = $true; userType = 'standard'; deviceUsageType = 'singleUser'; keyboardSelectionPageSkipped = $true; escapeLinkHidden = $true }
$p = New-MgBetaDeviceManagementWindowsAutopilotDeploymentProfile -BodyParameter @{ '@odata.type' = '#microsoft.graph.azureADWindowsAutopilotDeploymentProfile'; displayName = 'AP - Siège - Entra - Standard'; description = 'Siège : jonction Entra, utilisateur standard'; deviceNameTemplate = 'AUR-%SERIAL%'; language = 'os-default'; outOfBoxExperienceSetting = $oobe }
New-MgBetaDeviceManagementWindowsAutopilotDeploymentProfileAssignment -WindowsAutopilotDeploymentProfileId $p.Id -BodyParameter @{ target = @{ '@odata.type' = '#microsoft.graph.groupAssignmentTarget'; groupId = $g.Id } }
Sync-MgBetaDeviceManagementWindowsAutopilotSetting
Get-MgDeviceManagementWindowsAutopilotDeviceIdentity -Filter "contains(serialNumber,'5CG5194KQ2')" | Format-List SerialNumber, GroupTag, DeploymentProfileAssignmentStatus` };
SOL[4] = {
  'AUR-LT-0207': `manage-bde -status C:
manage-bde -protectors -get C:
$kp = (Get-BitLockerVolume -MountPoint C:).KeyProtector | Where-Object KeyProtectorType -eq 'RecoveryPassword'
BackupToAAD-BitLockerKeyProtector -MountPoint C: -KeyProtectorId $kp.KeyProtectorId
dsregcmd /status`,
  [ADM]: `Connect-MgGraph -Scopes "DeviceManagementConfiguration.ReadWrite.All","DeviceManagementManagedDevices.ReadWrite.All","DeviceManagementManagedDevices.PrivilegedOperations.All","Group.Read.All","BitlockerKey.Read.All","DeviceLocalCredential.Read.All" -NoWelcome
$grp = Get-MgGroup -Filter "displayName eq 'GRP-INT-Postes-Windows'"
$asg = @{ assignments = @(@{ target = @{ '@odata.type' = '#microsoft.graph.groupAssignmentTarget'; groupId = $grp.Id } }) }
$bl = Invoke-MgGraphRequest -Method POST -Uri "beta/deviceManagement/configurationPolicies" -Body (Get-Content C:\\Baselines\\BitLocker-Aurora.json -Raw) -ContentType "application/json"
Invoke-MgGraphRequest -Method POST -Uri "beta/deviceManagement/configurationPolicies/$($bl.id)/assign" -Body $asg
Get-Content C:\\Baselines\\LISEZMOI.txt
Select-String -Path C:\\Baselines\\LAPS-Aurora.json -Pattern 'backupdirectory_'
(Get-Content C:\\Baselines\\LAPS-Aurora.json -Raw) -replace 'backupdirectory_2', 'backupdirectory_1' | Set-Content -Path C:\\Baselines\\LAPS-Aurora.json -NoNewline
$laps = Invoke-MgGraphRequest -Method POST -Uri "beta/deviceManagement/configurationPolicies" -Body (Get-Content C:\\Baselines\\LAPS-Aurora.json -Raw) -ContentType "application/json"
Invoke-MgGraphRequest -Method POST -Uri "beta/deviceManagement/configurationPolicies/$($laps.id)/assign" -Body $asg
$old = Get-MgBetaDeviceManagementConfigurationPolicy -Filter "name eq 'ES - LAPS - Kiosques (2025)'"
Remove-MgBetaDeviceManagementConfigurationPolicy -DeviceManagementConfigurationPolicyId $old.Id
$hugo = Get-MgDeviceManagementManagedDevice -Filter "deviceName eq 'AUR-LT-0207'"
$emma = Get-MgDeviceManagementManagedDevice -Filter "deviceName eq 'AUR-LT-0177'"
Sync-MgDeviceManagementManagedDevice -ManagedDeviceId $hugo.Id
Sync-MgDeviceManagementManagedDevice -ManagedDeviceId $emma.Id
Get-MgInformationProtectionBitlockerRecoveryKey -Filter "deviceId eq '$($emma.AzureAdDeviceId)'"
Invoke-MgBetaRotateDeviceManagementManagedDeviceLocalAdminPassword -ManagedDeviceId $hugo.Id
Get-LapsAADPassword -DeviceIds AUR-LT-0207` };
SOL[6] = { [ADM]: `Connect-MgGraph -Scopes "DeviceManagementConfiguration.ReadWrite.All","Group.Read.All" -NoWelcome
$all = Get-MgGroup -Filter "displayName eq 'GRP-INT-Postes-Windows'"
$pilote = Get-MgGroup -Filter "displayName eq 'GRP-INT-Pilote'"
Get-MgDeviceManagementDeviceConfiguration | Select-Object DisplayName, Id
$old = Get-MgDeviceManagementDeviceConfiguration -Filter "displayName eq 'WUfB - Tous les postes (2023)'"
$old.AdditionalProperties
$wufb = '#microsoft.graph.windowsUpdateForBusinessConfiguration'
$r1 = New-MgDeviceManagementDeviceConfiguration -BodyParameter @{ '@odata.type' = $wufb; displayName = 'WUfB - Anneau 1 - Pilote DSI'; qualityUpdatesDeferralPeriodInDays = 0; featureUpdatesDeferralPeriodInDays = 0; deadlineForQualityUpdatesInDays = 2; deadlineForFeatureUpdatesInDays = 5; deadlineGracePeriodInDays = 1; automaticUpdateMode = 'autoInstallAtMaintenanceTime'; allowWindows11Upgrade = $true }
$r2 = New-MgDeviceManagementDeviceConfiguration -BodyParameter @{ '@odata.type' = $wufb; displayName = 'WUfB - Anneau 2 - Production'; qualityUpdatesDeferralPeriodInDays = 7; featureUpdatesDeferralPeriodInDays = 0; deadlineForQualityUpdatesInDays = 5; deadlineForFeatureUpdatesInDays = 7; deadlineGracePeriodInDays = 2; automaticUpdateMode = 'autoInstallAtMaintenanceTime'; allowWindows11Upgrade = $true }
New-MgDeviceManagementDeviceConfigurationAssignment -DeviceConfigurationId $r1.Id -Target @{ '@odata.type' = '#microsoft.graph.groupAssignmentTarget'; groupId = $pilote.Id }
New-MgDeviceManagementDeviceConfigurationAssignment -DeviceConfigurationId $r2.Id -Target @{ '@odata.type' = '#microsoft.graph.groupAssignmentTarget'; groupId = $all.Id }
New-MgDeviceManagementDeviceConfigurationAssignment -DeviceConfigurationId $r2.Id -Target @{ '@odata.type' = '#microsoft.graph.exclusionGroupAssignmentTarget'; groupId = $pilote.Id }
Remove-MgDeviceManagementDeviceConfiguration -DeviceConfigurationId $old.Id
$fu = New-MgBetaDeviceManagementWindowsFeatureUpdateProfile -DisplayName 'FU - Windows 11 25H2' -FeatureUpdateVersion 'Windows 11, version 25H2'
Invoke-MgGraphRequest -Method POST -Uri "beta/deviceManagement/windowsFeatureUpdateProfiles/$($fu.Id)/assign" -Body @{ assignments = @(@{ target = @{ '@odata.type' = '#microsoft.graph.groupAssignmentTarget'; groupId = $all.Id } }) }
Get-MgDeviceManagementDeviceConfigurationAssignment -DeviceConfigurationId $r2.Id | Select-Object -ExpandProperty Target` };
SOL[7] = {
  'AUR-BIL-04': `Get-Service -Name Spooler | Select-Object Status, StartType, Name
Get-ScheduledTask -TaskName PushLaunch`,
  [ADM]: `Connect-MgGraph -Scopes "DeviceManagementConfiguration.ReadWrite.All","DeviceManagementManagedDevices.Read.All","DeviceManagementManagedDevices.PrivilegedOperations.All","Group.Read.All" -NoWelcome
Get-Content C:\\Scripts\\Detect-Spouleur.ps1
$det = (Get-Content C:\\Scripts\\Detect-Spouleur.ps1 -Raw) -replace '(arrete"\\s+)exit 0', '$1exit 1'
Set-Content -Path C:\\Scripts\\Detect-Spouleur.ps1 -Value $det -NoNewline
$det64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($det))
$rem64 = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes((Get-Content C:\\Scripts\\Remediate-Spouleur.ps1 -Raw)))
$body = @{ displayName = 'REM - Spouleur des kiosques'; description = 'Redémarre le spouleur arrêté (imprimantes à billets)'; publisher = 'DSI Aurora'; runAsAccount = 'system'; runAs64Bit = $true; enforceSignatureCheck = $false; detectionScriptContent = $det64; remediationScriptContent = $rem64 }
$hs = New-MgBetaDeviceManagementDeviceHealthScript -BodyParameter $body
$kiosques = Get-MgGroup -Filter "displayName eq 'GRP-INT-Billetterie'"
$asg = @{ deviceHealthScriptAssignments = @(@{ target = @{ '@odata.type' = '#microsoft.graph.groupAssignmentTarget'; groupId = $kiosques.Id }; runRemediationScript = $true; runSchedule = @{ '@odata.type' = '#microsoft.graph.deviceHealthScriptHourlySchedule'; interval = 1 } }) }
Invoke-MgGraphRequest -Method POST -Uri "beta/deviceManagement/deviceHealthScripts/$($hs.Id)/assign" -Body $asg
$bil04 = Get-MgDeviceManagementManagedDevice -Filter "deviceName eq 'AUR-BIL-04'"
Invoke-MgGraphRequest -Method POST -Uri "beta/deviceManagement/managedDevices/$($bil04.Id)/initiateOnDemandProactiveRemediation" -Body @{ scriptPolicyId = $hs.Id }
Get-MgBetaDeviceManagementDeviceHealthScriptDeviceRunState -DeviceHealthScriptId $hs.Id | Format-List DetectionState, RemediationState, PreRemediationDetectionScriptOutput, PostRemediationDetectionScriptOutput` };
SOL[8] = {
  'AUR-BIL-06': `Get-NetFirewallProfile | Select-Object Name, Enabled
Set-NetFirewallProfile -Profile Domain,Public,Private -Enabled True
Get-ScheduledTask -TaskName PushLaunch | Start-ScheduledTask
Reset-LapsPassword
Get-NetFirewallProfile | Select-Object Name, Enabled`,
  [ADM]: `Connect-MgGraph -Scopes "DeviceManagementManagedDevices.ReadWrite.All","DeviceManagementManagedDevices.PrivilegedOperations.All","Policy.Read.All","Policy.ReadWrite.ConditionalAccess","Group.Read.All","DeviceLocalCredential.ReadBasic.All" -NoWelcome
$parc = Get-MgDeviceManagementManagedDevice -All
$parc | Where-Object ComplianceState -ne 'compliant' | Format-Table DeviceName, ComplianceState, LastSyncDateTime
$parc | Where-Object { $_.DeviceName -in @('AUR-LT-0171', 'AUR-BIL-07') } | ForEach-Object { Update-MgDeviceManagementManagedDeviceWindowsDefenderSignature -ManagedDeviceId $_.Id }
$parc | Where-Object { $_.LastSyncDateTime -lt (Get-Date).AddDays(-30) } | ForEach-Object { Invoke-MgRetireDeviceManagementManagedDevice -ManagedDeviceId $_.Id }
Get-MgDirectoryDeviceLocalCredential -Filter "deviceName eq 'AUR-BIL-06'" | Format-List DeviceName, LastBackupDateTime
$bg = Get-MgGroup -Filter "displayName eq 'GRP-BreakGlass'"
$ca = Get-MgIdentityConditionalAccessPolicy | Where-Object DisplayName -like 'CA010*'
$ca.Conditions.Users | Format-List IncludeUsers, ExcludeGroups, ExcludeUsers
Update-MgIdentityConditionalAccessPolicy -ConditionalAccessPolicyId $ca.Id -Conditions @{ users = @{ includeUsers = @('All'); excludeGroups = @($bg.Id) } }
Update-MgIdentityConditionalAccessPolicy -ConditionalAccessPolicyId $ca.Id -State 'enabled'
Get-MgIdentityConditionalAccessPolicy -ConditionalAccessPolicyId $ca.Id | Format-List DisplayName, State` };
const ORDER = { 3: ['DESKTOP-OOBE', ADM], 4: ['AUR-LT-0207', ADM], 7: ['AUR-BIL-04', ADM], 8: ['AUR-BIL-06', ADM] };

// ===================================================================== mission 5 : application Win32 (assistant du centre d'administration)
const guichet = L => L.apps.find(a => a['@odata.type'] === '#microsoft.graph.win32LobApp' && /guichet/i.test(a.displayName + ' ' + (a.setupFilePath || '')));
const companyPortal = L => L.apps.find(a => a['@odata.type'] === '#microsoft.graph.winGetApp' && lc(a.packageIdentifier) === '9wzdncrfj3pz');
const kiosks = L => L.devices.filter(d => /^AUR-BIL/.test(d.deviceName) && !d.deleted);
function solve5(L) {
  const fs = L.files[ADM];
  if (!Object.keys(fs).some(k => /\.intunewin$/i.test(k))) { fs['C:\\Packages\\Out\\'] = '\u0000DIR'; fs['C:\\Packages\\Out\\GuichetSetup-4.2.1.intunewin'] = '\u0000intunewin:' + JSON.stringify({ setup: 'GuichetSetup-4.2.1.exe', source: 'C:\\Packages\\Guichet', at: L.now, size: 50544128 }); INT.ev(L, 'intunewin', { file: 'C:\\Packages\\Out\\GuichetSetup-4.2.1.intunewin', setup: 'GuichetSetup-4.2.1.exe' }); }
  if (!guichet(L)) {
    INT.addWin32(L, { displayName: 'Aurora Guichet 4.2.1', publisher: 'Ondalis', version: '4.2.1', description: 'Client de billetterie des kiosques du stade', fileName: 'GuichetSetup-4.2.1.intunewin', setupFilePath: 'GuichetSetup-4.2.1.exe', installCommandLine: 'GuichetSetup-4.2.1.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART', uninstallCommandLine: '"C:\\Program Files\\Aurora\\Guichet\\unins000.exe" /VERYSILENT', runAsAccount: 'system', restart: 'basedOnReturnCode', arch: 'x64', minOs: 'Windows11_21H2', minOsBuild: '10.0.22000', detect: { type: 'file', path: 'C:\\Program Files\\Aurora\\Guichet', fileOrFolderName: 'Guichet.exe', detectionType: 'version', operator: 'greaterThanOrEqual', detectionValue: '4.2.1.0' }, realProduct: INT.GUICHET, uploaded: true });
  }
  const a = guichet(L);
  INT.portal(L, 'POST', `v1.0/deviceAppManagement/mobileApps/${a.id}/assignments`, { intent: 'required', target: { '@odata.type': '#microsoft.graph.groupAssignmentTarget', groupId: gid(L, 'GRP-INT-Billetterie') } });
  for (const d of kiosks(L)) INT.portal(L, 'POST', `v1.0/deviceManagement/managedDevices/${d.id}/syncDevice`);
  let cp = companyPortal(L);
  if (!cp) cp = INT.portal(L, 'POST', 'v1.0/deviceAppManagement/mobileApps', { '@odata.type': '#microsoft.graph.winGetApp', displayName: 'Portail d\'entreprise', publisher: 'Microsoft Corporation', packageIdentifier: '9WZDNCRFJ3PZ', installExperience: { runAsAccount: 'user' } });
  INT.portal(L, 'POST', `v1.0/deviceAppManagement/mobileApps/${cp.id}/assignments`, { intent: 'available', target: { '@odata.type': '#microsoft.graph.groupAssignmentTarget', groupId: gid(L, 'GRP-INT-Utilisateurs-Siege') } });
}

// ===================================================================== enchaînement des missions
function replay(L, n) { const lab = LABS[n - 1]; if (lab.solution) for (const r of (lab.solOrder || Object.keys(lab.solution))) INT.replay(L, r, lab.solution[r]); else lab.solve(L, INT.api); }
const setupUpTo = n => L => { for (let k = 1; k < n; k++) replay(L, k); };

const LABS = [
// ------------------------------------------------------------------ 1
{ id: 'intune-1', n: 1, title: 'Inventaire du parc par Microsoft Graph', level: 'Fondation', mins: 20,
  routers: { [ADM]: {} }, consoles: ['intune'], firstWindow: 't:' + ADM,
  brief: `<p>Karim veut, avant jeudi, une photographie honnête du parc : combien de postes sont conformes, lesquels ne se sont pas synchronisés depuis un mois, lesquels ne sont pas chiffrés. Tu travailles depuis ton poste d'administration <b>ADM-QL01</b> (PowerShell 7, SDK Microsoft Graph installé).</p><p>Règle de la maison : <b>un inventaire se fait en lecture seule</b>. Le consentement aux autorisations Graph est durable : ce que tu consens aujourd'hui restera dans tes jetons demain.</p><ul><li>Ouvre une session Graph avec uniquement des autorisations de lecture (appareils gérés, configuration).</li><li>Consulte la synthèse de conformité du locataire.</li><li>Exporte dans <code>C:\\Rapports</code> : <code>parc.csv</code> (tous les appareils gérés, avec leur état de conformité), <code>inactifs.csv</code> (dernière synchronisation il y a plus de 30 jours) et <code>non-chiffres.csv</code> (postes Windows non chiffrés).</li></ul>`,
  objectives: [
    { t: 'Session Microsoft Graph ouverte sur ADM-QL01 avec la lecture des appareils gérés', c: L => L.graph.connected && L.graph.scopes.some(s => /^DeviceManagementManagedDevices\.Read(Write)?\.All$/i.test(s)) },
    { t: 'Moindre privilège : aucune autorisation d\'écriture n\'a été consentie (ni ReadWrite, ni PrivilegedOperations)', c: L => L.graph.connected && !L.graph.consented.some(s => /ReadWrite|PrivilegedOperations/i.test(s)) },
    { t: 'Synthèse de conformité du parc consultée', c: L => ev(L, 'compliance-summary') },
    { t: 'C:\\Rapports\\parc.csv : une ligne par appareil géré, avec les colonnes DeviceName et ComplianceState', c: L => { const r = csv(L, ADM, 'C:\\Rapports\\parc.csv'); if (!r || !r.length || !('compliancestate' in r[0])) return false; return sameSet(names(r), L.devices.filter(d => !d.deleted).map(d => lc(d.deviceName)).sort()); } },
    { t: 'C:\\Rapports\\inactifs.csv : exactement les appareils muets depuis plus de 30 jours', c: L => { const r = csv(L, ADM, 'C:\\Rapports\\inactifs.csv'); return !!r && sameSet(names(r), L.devices.filter(d => !d.deleted && L.now - d.lastSyncDateTime > 30 * D).map(d => lc(d.deviceName)).sort()); } },
    { t: 'C:\\Rapports\\non-chiffres.csv : exactement les postes Windows sans chiffrement', c: L => { const r = csv(L, ADM, 'C:\\Rapports\\non-chiffres.csv'); return !!r && r.length > 0 && sameSet(names(r), winDevs(L).filter(d => d.bl.status !== 'FullyEncrypted').map(d => lc(d.deviceName)).sort()); } },
  ],
  hints: [
    'Les cmdlets Intune sont dans le module <code>Microsoft.Graph.DeviceManagement</code>. Commence par <code>Connect-MgGraph -Scopes …</code> : quelles autorisations <b>Read</b> faut-il pour lire les appareils (<i>ManagedDevices</i>) et la synthèse de conformité (<i>Configuration</i>) ?',
    '<code>Connect-MgGraph -Scopes "DeviceManagementManagedDevices.Read.All","DeviceManagementConfiguration.Read.All" -NoWelcome</code>, puis <code>Get-MgContext</code> pour vérifier les autorisations réellement présentes dans le jeton.',
    'Récupère tout le parc une fois : <code>$parc = Get-MgDeviceManagementManagedDevice -All</code>. Filtre ensuite dans le pipeline : <code>Where-Object { $_.LastSyncDateTime -lt (Get-Date).AddDays(-30) }</code>. La synthèse : <code>Get-MgDeviceManagementDeviceCompliancePolicyDeviceStateSummary</code>.',
    'Exporte avec <code>Select-Object DeviceName, ComplianceState, … | Export-Csv -Path C:\\Rapports\\parc.csv -Delimiter \';\'</code>. Pour les postes non chiffrés : <code>Where-Object { $_.OperatingSystem -eq \'Windows\' -and -not $_.IsEncrypted }</code>.',
  ],
  solution: SOL[1] },
// ------------------------------------------------------------------ 2
{ id: 'intune-2', n: 2, title: 'Conformité Aurora 2027', level: 'Fondation', mins: 25,
  routers: { [ADM]: {} }, consoles: ['intune'], firstWindow: 't:' + ADM, setup: setupUpTo(2),
  brief: `<p>La stratégie historique « WIN - Conformité de base (2024) » ne vérifie que l'antivirus et le pare-feu, et accepte Windows 10. L'accès conditionnel CA010 (appareil conforme exigé pour Office 365) attend en mode rapport : avant de l'activer, la conformité doit enfin <b>dire la vérité</b>.</p><ul><li>Crée une stratégie Windows qui exige : BitLocker, démarrage sécurisé, intégrité du code, TPM, Windows 11 24H2 minimum (<code>10.0.26100</code>), Defender avec protection en temps réel et renseignements à jour, pare-feu actif.</li><li>Laisse un <b>délai de grâce de quelques jours</b> avant de marquer non conforme (lundi, personne ne doit être bloqué par surprise).</li><li>Affecte-la au groupe dynamique <code>GRP-INT-Postes-Windows</code> et retire l'ancienne stratégie.</li><li>Côté locataire : un appareil <b>sans stratégie</b> doit être considéré non conforme, et la période de validité de la conformité passe à 14 jours.</li></ul>`,
  objectives: [
    { t: 'Stratégie Windows exigeant BitLocker, démarrage sécurisé, intégrité du code et TPM', c: L => { const p = newCp(L); return !!p && !!(p.bitLockerEnabled && p.secureBootEnabled && p.codeIntegrityEnabled && p.tpmRequired); } },
    { t: 'Même stratégie : Windows 10.0.26100 minimum, Defender, protection en temps réel, renseignements à jour, pare-feu', c: L => { const p = newCp(L); return !!p && INT.util.verCmp(p.osMinimumVersion, '10.0.26100') >= 0 && !!(p.defenderEnabled && p.rtpEnabled && p.signatureOutOfDate && p.activeFirewallRequired); } },
    { t: 'Action « marquer non conforme » avec un délai de grâce de 1 à 7 jours', c: L => { const p = newCp(L); if (!p) return false; const h = INT.graceHours(p); return h >= 24 && h <= 168; } },
    { t: 'Stratégie affectée à GRP-INT-Postes-Windows et ancienne stratégie 2024 retirée', c: L => { const p = newCp(L); const old = L.compliance.find(x => /2024/.test(x.displayName)); return !!p && incl(p, 'GRP-INT-Postes-Windows', L) && (!old || !old.assignments.length); } },
    { t: 'Paramètre du locataire : les appareils sans stratégie de conformité sont non conformes', c: L => L.settings.secureByDefault === true },
    { t: 'Période de validité de la conformité ramenée à 14 jours', c: L => L.settings.deviceComplianceCheckinThresholdDays === 14 },
  ],
  hints: [
    'Une stratégie de conformité Windows se crée en Graph avec <code>New-MgDeviceManagementDeviceCompliancePolicy -BodyParameter $body</code>. Le corps doit préciser <code>\'@odata.type\' = \'#microsoft.graph.windows10CompliancePolicy\'</code> : la classe de base est abstraite.',
    'Graph refuse une stratégie sans <code>scheduledActionsForRule</code> contenant une action <code>block</code> : c\'est elle qui « marque non conforme ». Son <code>gracePeriodHours</code> est le délai de grâce (72 = 3 jours).',
    'Noms des propriétés : <code>bitLockerEnabled</code>, <code>secureBootEnabled</code>, <code>codeIntegrityEnabled</code>, <code>tpmRequired</code>, <code>osMinimumVersion</code>, <code>defenderEnabled</code>, <code>rtpEnabled</code>, <code>signatureOutOfDate</code>, <code>activeFirewallRequired</code>. Affecte ensuite avec <code>New-MgDeviceManagementDeviceCompliancePolicyAssignment -DeviceCompliancePolicyId $cp.Id -Target @{ \'@odata.type\' = \'#microsoft.graph.groupAssignmentTarget\'; groupId = $grp.Id }</code>.',
    'Paramètres du locataire : <code>Update-MgDeviceManagement -Settings @{ secureByDefault = $true; deviceComplianceCheckinThresholdDays = 14 }</code>. Ancienne stratégie : <code>Remove-MgDeviceManagementDeviceCompliancePolicy -DeviceCompliancePolicyId $old.Id</code>.',
  ],
  solution: SOL[2] },
// ------------------------------------------------------------------ 3
{ id: 'intune-3', n: 3, title: 'Autopilot : le premier portable du siège', level: 'Intermédiaire', mins: 30,
  routers: { 'DESKTOP-OOBE': {}, [ADM]: {} }, consoles: ['intune'], firstWindow: 't:DESKTOP-OOBE', setup: setupUpTo(3), solOrder: ORDER[3],
  brief: `<p>Un HP EliteBook 840 G11 neuf (numéro de série <code>5CG5194KQ2</code>) est arrivé sans que le revendeur ait déclaré son empreinte. Il est allumé sur l'écran de configuration (OOBE) ; Hugo a ouvert une invite PowerShell avec <kbd>Maj</kbd>+<kbd>F10</kbd>.</p><p>Objectif : que ce portable, et tous les suivants du siège, se configurent seuls avec un compte <b>utilisateur standard</b>, sans possibilité de créer un compte local.</p><ul><li>Sur <b>DESKTOP-OOBE</b> : enregistre l'empreinte matérielle dans Autopilot avec la balise de groupe <code>SIEGE</code>.</li><li>Sur <b>ADM-QL01</b> : crée un groupe dynamique d'appareils basé sur cette balise, un profil de déploiement (jonction Entra ID, utilisateur standard, OOBE simplifiée, nom <code>AUR-…</code>) affecté à ce groupe, puis synchronise Autopilot.</li></ul>`,
  objectives: [
    { t: 'Empreinte de 5CG5194KQ2 enregistrée dans Autopilot avec la balise de groupe SIEGE', c: L => { const a = apNew(L); return !!a && a.groupTag === 'SIEGE'; } },
    { t: 'Groupe dynamique d\'appareils sur [OrderID]:SIEGE, dont le nouveau portable est membre', c: L => { const g = dynSiege(L); const e = apEntra(L); return !!g && !!e && INT.groupMembers(L, g).devices.includes(e.id); } },
    { t: 'Profil de déploiement Entra ID en mode utilisateur, compte standard, un seul utilisateur', c: L => { const p = apProf(L); return !!p && /azureADWindowsAutopilotDeploymentProfile/i.test(p['@odata.type']) && p.outOfBoxExperienceSettings.userType === 'standard' && p.outOfBoxExperienceSettings.deviceUsageType === 'singleUser'; } },
    { t: 'OOBE : confidentialité et contrat masqués, lien de création d\'un compte local masqué', c: L => { const o = (apProf(L) || {}).outOfBoxExperienceSettings; return !!o && o.hidePrivacySettings && o.hideEULA && o.hideEscapeLink; } },
    { t: 'Modèle de nom d\'appareil commençant par AUR-', c: L => { const p = apProf(L); return !!p && /^AUR-.*%(SERIAL|RAND:\d+)%/i.test(p.deviceNameTemplate || ''); } },
    { t: 'Profil affecté au groupe dynamique et 5CG5194KQ2 « affecté et synchronisé » avec ce profil', c: L => { const p = apProf(L), g = dynSiege(L), a = apNew(L); return !!p && !!g && !!a && p.assignments.some(x => x.groupId === g.id) && a.assignedProfileId === p.id && a.deploymentProfileAssignmentStatus === 'assignedInSync'; } },
  ],
  hints: [
    'En OOBE, la stratégie d\'exécution est <code>Restricted</code> : un script de PowerShell Gallery ne se lancera pas. Change-la pour la seule session : <code>Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned -Force</code>.',
    '<code>Install-Script -Name Get-WindowsAutopilotInfo -Force</code>, puis <code>Get-WindowsAutopilotInfo -Online -GroupTag SIEGE</code> : le script lit l\'empreinte et l\'importe dans Intune (connexion avec ton compte d\'administration).',
    'Sur ADM-QL01, groupe dynamique : <code>New-MgGroup … -GroupTypes \'DynamicMembership\' -MembershipRule \'(device.devicePhysicalIds -any (_ -eq "[OrderID]:SIEGE"))\' -MembershipRuleProcessingState \'On\'</code> (autorisation <code>Group.ReadWrite.All</code>).',
    'Profil : <code>New-MgBetaDeviceManagementWindowsAutopilotDeploymentProfile -BodyParameter @{ \'@odata.type\' = \'#microsoft.graph.azureADWindowsAutopilotDeploymentProfile\'; displayName = …; deviceNameTemplate = \'AUR-%SERIAL%\'; outOfBoxExperienceSetting = @{ userType = \'standard\'; deviceUsageType = \'singleUser\'; privacySettingsHidden = $true; eulaHidden = $true; escapeLinkHidden = $true } }</code>, puis <code>New-MgBetaDeviceManagementWindowsAutopilotDeploymentProfileAssignment</code> et <code>Sync-MgBetaDeviceManagementWindowsAutopilotSetting</code>.',
  ],
  solution: SOL[3] },
// ------------------------------------------------------------------ 4
{ id: 'intune-4', n: 4, title: 'BitLocker et Windows LAPS', level: 'Intermédiaire', mins: 35,
  routers: { 'AUR-LT-0207': {}, [ADM]: {} }, consoles: ['intune'], firstWindow: 't:AUR-LT-0207', setup: setupUpTo(4), solOrder: ORDER[4],
  brief: `<p>Hugo a réinstallé à la main le portable de son collègue (<b>AUR-LT-0207</b>) : il est chiffré, mais <b>la clé de récupération n'existe nulle part ailleurs que sur le disque</b>. Le jour où la carte mère lâche, les données sont perdues. Et le poste d'Emma (<b>AUR-LT-0177</b>) n'a jamais été chiffré.</p><p>Deux exports du locataire de recette t'attendent dans <code>C:\\Baselines</code> : une stratégie BitLocker et une stratégie Windows LAPS. Lis le <code>LISEZMOI.txt</code> avant d'importer quoi que ce soit.</p><ul><li>Sur AUR-LT-0207 : sauvegarde le mot de passe de récupération dans Entra ID.</li><li>Sur ADM-QL01 : importe et affecte les deux stratégies à <code>GRP-INT-Postes-Windows</code> (Windows LAPS doit sauvegarder dans <b>Entra ID</b> : nos postes ne sont pas joints au domaine), sans laisser deux stratégies LAPS se contredire.</li><li>Fais appliquer les stratégies tout de suite sur 0207 et 0177, et assure-toi qu'un mot de passe LAPS de 0207 est sauvegardé.</li></ul>`,
  objectives: [
    { t: 'Stratégie BitLocker : chiffrement exigé et silencieux, XTS-AES 256, clé sauvegardée avant activation, affectée à GRP-INT-Postes-Windows', c: L => { const c = blPol(L); return !!c && setting(c, 'device_vendor_msft_bitlocker_allowwarningforotherdiskencryption') === '_0' && setting(c, 'device_vendor_msft_bitlocker_encryptionmethodbydrivetype_encryptionmethodwithxtsosdropdown_name') === '_7' && setting(c, 'device_vendor_msft_bitlocker_systemdrivesrecoveryoptions_osrequireactivedirectorybackup_name') === '_1' && incl(c, 'GRP-INT-Postes-Windows', L); } },
    { t: 'Stratégie Windows LAPS sauvegardant dans Microsoft Entra ID, affectée à GRP-INT-Postes-Windows', c: L => lapsPols(L).some(c => setting(c, 'device_vendor_msft_laps_policies_backupdirectory') === '_1' && incl(c, 'GRP-INT-Postes-Windows', L)) },
    { t: 'Aucun poste ne reçoit deux stratégies Windows LAPS', c: L => lapsPols(L).some(c => incl(c, 'GRP-INT-Postes-Windows', L)) && winDevs(L).every(d => lapsPols(L).filter(c => targets(L, c.assignments, d)).length <= 1) },
    { t: 'AUR-LT-0207 : son mot de passe de récupération BitLocker actuel est sauvegardé dans Entra ID', c: L => keyEscrowed(L, dev(L, 'AUR-LT-0207')) },
    { t: 'AUR-LT-0177 : chiffré en XTS-AES 256, clé de récupération dans Entra ID', c: L => { const d = dev(L, 'AUR-LT-0177'); return d.bl.status === 'FullyEncrypted' && d.bl.method === 'XtsAes256' && keyEscrowed(L, d); } },
    { t: 'AUR-LT-0207 : un mot de passe administrateur local Windows LAPS est sauvegardé dans Entra ID', c: L => !!L.laps[dev(L, 'AUR-LT-0207').azureADDeviceId] },
  ],
  hints: [
    'Sur le poste : <code>manage-bde -protectors -get C:</code> montre le protecteur « Numerical Password ». <code>(Get-BitLockerVolume -MountPoint C:).KeyProtector</code> donne le même, en objets. La sauvegarde vers Entra : <code>BackupToAAD-BitLockerKeyProtector</code> (ou <code>manage-bde -protectors -aadbackup C: -id {…}</code>).',
    'Les exports sont au format du catalogue de paramètres : on les envoie tels quels avec <code>Invoke-MgGraphRequest -Method POST -Uri "beta/deviceManagement/configurationPolicies" -Body (Get-Content … -Raw) -ContentType "application/json"</code>, puis l\'action <code>/assign</code>.',
    'Le LISEZMOI prévient : LAPS-Aurora.json vient de la GPO du domaine. <code>backupdirectory_2</code> = Active Directory, <code>_1</code> = Entra ID. Corrige le fichier : <code>(Get-Content … -Raw) -replace \'backupdirectory_2\', \'backupdirectory_1\' | Set-Content …</code>. La stratégie LAPS des kiosques (2025) ferait alors doublon sur GRP-INT-Billetterie.',
    '<code>Sync-MgDeviceManagementManagedDevice</code> applique les stratégies (0177 se chiffre et sauvegarde sa clé). Pour LAPS, force une rotation : <code>Invoke-MgBetaRotateDeviceManagementManagedDeviceLocalAdminPassword -ManagedDeviceId $hugo.Id</code>, puis <code>Get-LapsAADPassword -DeviceIds AUR-LT-0207</code>.',
  ],
  solution: SOL[4] },
// ------------------------------------------------------------------ 5
{ id: 'intune-5', n: 5, title: 'Guichet : empaqueter et déployer une application Win32', level: 'Intermédiaire', mins: 30,
  routers: { [ADM]: {} }, consoles: ['intune'], firstWindow: 'c:intune', setup: setupUpTo(5),
  brief: `<p>Ondalis livre <b>Aurora Guichet 4.2.1</b>, le client de billetterie, sous la forme d'un installateur <code>.exe</code> (Inno Setup) dans <code>C:\\Packages\\Guichet</code>. Il doit être présent sur les huit kiosques avant le match de samedi, <b>sans intervention</b>. Lis le <code>LISEZMOI.txt</code> du dossier : tout ce qu'il faut y est.</p><ul><li>Empaquette l'installateur au format <code>.intunewin</code> (outil <code>C:\\Tools\\IntuneWinAppUtil.exe</code>, sortie dans <code>C:\\Packages\\Out</code>).</li><li>Dans le centre d'administration (<i>Applications › Windows › Ajouter › Application Windows (Win32)</i>) : commandes silencieuses, règle de détection fiable, exigence Windows 11 x64.</li><li>Affecte-la en <b>obligatoire</b> à <code>GRP-INT-Billetterie</code> et vérifie l'installation sur les kiosques (synchronisation).</li><li>Publie aussi le <b>Portail d'entreprise</b> (Microsoft Store, nouveau) en <b>disponible</b> pour les utilisateurs du siège.</li></ul>`,
  objectives: [
    { t: 'Paquet GuichetSetup-4.2.1.intunewin généré dans C:\\Packages\\Out', c: L => !!fileOf(L, ADM, 'C:\\Packages\\Out\\GuichetSetup-4.2.1.intunewin') },
    { t: 'Application Win32 Guichet créée avec le contenu chargé et une installation silencieuse', c: L => { const a = guichet(L); return !!a && a.uploadState === 'commited' && /\/VERYSILENT/i.test(a.installCommandLine) && /\/VERYSILENT/i.test(a.uninstallCommandLine); } },
    { t: 'Règle de détection : Guichet.exe dans C:\\Program Files\\Aurora\\Guichet, version 4.2.1.0 ou plus', c: L => { const a = guichet(L); return !!a && INT.detectOk(a.detect, INT.GUICHET) && a.detect.type === 'file' && a.detect.detectionType === 'version'; } },
    { t: 'Affectée en obligatoire à GRP-INT-Billetterie', c: L => { const a = guichet(L); return !!a && a.assignments.some(x => x.intent === 'required' && x.groupId === gid(L, 'GRP-INT-Billetterie')); } },
    { t: 'Installée avec succès sur les 8 kiosques', c: L => { const a = guichet(L); return !!a && kiosks(L).length === 8 && kiosks(L).every(d => d.apps[a.id] && d.apps[a.id].state === 'installed'); } },
    { t: 'Portail d\'entreprise (Microsoft Store, 9WZDNCRFJ3PZ) disponible pour GRP-INT-Utilisateurs-Siege', c: L => { const a = companyPortal(L); return !!a && a.assignments.some(x => x.intent === 'available' && x.groupId === gid(L, 'GRP-INT-Utilisateurs-Siege')); } },
  ],
  hints: [
    'Dans le terminal d\'ADM-QL01 : <code>Get-Content C:\\Packages\\Guichet\\LISEZMOI.txt</code>. Il donne les commandes silencieuses (<code>/VERYSILENT /SUPPRESSMSGBOXES /NORESTART</code>), le chemin d\'installation et la version du fichier.',
    '<code>C:\\Tools\\IntuneWinAppUtil.exe -c C:\\Packages\\Guichet -s GuichetSetup-4.2.1.exe -o C:\\Packages\\Out -q</code> produit <code>GuichetSetup-4.2.1.intunewin</code> (le nom reprend celui de l\'installateur).',
    'Dans l\'assistant Win32 : la détection « MSI » est impossible (ce n\'est pas un MSI). Prends « Configurer manuellement les règles de détection › Fichier » : chemin <code>C:\\Program Files\\Aurora\\Guichet</code>, fichier <code>Guichet.exe</code>, méthode « Version de chaîne », opérateur « Supérieur ou égal à », valeur <code>4.2.1.0</code>.',
    'Affectations : « Obligatoire » › GRP-INT-Billetterie. Puis <i>Appareils</i> › sélectionner les kiosques › <i>Synchroniser</i>, et contrôler l\'état d\'installation de l\'application. Le Portail d\'entreprise : <i>Ajouter › Application du Microsoft Store (nouveau)</i>, recherche « Portail d\'entreprise ».',
  ],
  solutionSteps: [
    'Terminal ADM-QL01 : <code>C:\\Tools\\IntuneWinAppUtil.exe -c C:\\Packages\\Guichet -s GuichetSetup-4.2.1.exe -o C:\\Packages\\Out -q</code>.',
    'Applications › Windows › Ajouter › Application Windows (Win32) › sélectionner <code>GuichetSetup-4.2.1.intunewin</code>. Nom « Aurora Guichet 4.2.1 », éditeur Ondalis, version 4.2.1.',
    'Programme : installation <code>GuichetSetup-4.2.1.exe /VERYSILENT /SUPPRESSMSGBOXES /NORESTART</code>, désinstallation <code>"C:\\Program Files\\Aurora\\Guichet\\unins000.exe" /VERYSILENT</code>, comportement « Système », redémarrage « Déterminer le comportement en fonction des codes de retour » (3010 = redémarrage logiciel).',
    'Exigences : x64, Windows 11 21H2 minimum. Détection : fichier <code>C:\\Program Files\\Aurora\\Guichet</code> › <code>Guichet.exe</code>, version de chaîne supérieure ou égale à 4.2.1.0.',
    'Affectations : Obligatoire › GRP-INT-Billetterie. Créer. Puis Appareils › filtrer AUR-BIL › sélectionner les 8 kiosques › Synchroniser.',
    'Applications › Windows › Ajouter › Application du Microsoft Store (nouveau) › « Portail d\'entreprise » (9WZDNCRFJ3PZ), contexte utilisateur, affectation Disponible › GRP-INT-Utilisateurs-Siege.',
  ],
  solve: solve5 },
// ------------------------------------------------------------------ 6
{ id: 'intune-6', n: 6, title: 'Anneaux de mises à jour et version cible', level: 'Avancé', mins: 30,
  routers: { [ADM]: {} }, consoles: ['intune'], firstWindow: 't:' + ADM, setup: setupUpTo(6),
  brief: `<p>Aujourd'hui, un seul anneau « WUfB - Tous les postes (2023) » reporte les correctifs de 30 jours, <b>sans aucune échéance</b> : certains postes ont trois mois de retard, et le jour où un correctif pose problème, tout le parc le reçoit en même temps.</p><ul><li>Anneau 1 « pilote » pour les postes de la DSI (<code>GRP-INT-Pilote</code>) : correctifs sans report, échéance courte.</li><li>Anneau 2 « production » pour tous les autres (<code>GRP-INT-Postes-Windows</code> <b>sauf</b> le pilote) : une semaine de report, une échéance qui garantit l'installation.</li><li>La version de Windows se pilote par un <b>profil de mise à jour des fonctionnalités</b> : Windows 11 25H2 pour tout le parc. Les anneaux ne doivent plus reporter les mises à jour de fonctionnalités.</li><li>Supprime l'ancien anneau : chaque poste doit recevoir exactement un anneau.</li></ul>`,
  objectives: [
    { t: 'Ancien anneau « WUfB - Tous les postes (2023) » supprimé', c: L => !rings(L).some(r => /2023/.test(r.displayName)) },
    { t: 'Anneau pilote sur GRP-INT-Pilote : report qualité 0 jour, échéance de 3 jours au plus, grâce de 2 jours au plus', c: L => { const r = pilotRing(L); return !!r && r.qualityUpdatesDeferralPeriodInDays === 0 && r.deadlineForQualityUpdatesInDays != null && r.deadlineForQualityUpdatesInDays <= 3 && r.deadlineGracePeriodInDays != null && r.deadlineGracePeriodInDays <= 2; } },
    { t: 'Anneau production sur GRP-INT-Postes-Windows, pilote exclu : report qualité de 3 à 10 jours et échéance de 7 jours au plus', c: L => { const r = prodRing(L); return !!r && r !== pilotRing(L) && excl(r, 'GRP-INT-Pilote', L) && r.qualityUpdatesDeferralPeriodInDays >= 3 && r.qualityUpdatesDeferralPeriodInDays <= 10 && r.deadlineForQualityUpdatesInDays != null && r.deadlineForQualityUpdatesInDays <= 7; } },
    { t: 'Chaque poste Windows géré reçoit exactement un anneau', c: L => winDevs(L).every(d => INT.ringsOf(L, d).length === 1) && !rings(L).some(r => /2023/.test(r.displayName)) },
    { t: 'Les anneaux ne reportent plus les mises à jour de fonctionnalités (report à 0 jour)', c: L => rings(L).length >= 2 && rings(L).every(r => r.featureUpdatesDeferralPeriodInDays === 0) },
    { t: 'Profil de mise à jour des fonctionnalités Windows 11 25H2 affecté à GRP-INT-Postes-Windows', c: L => L.featureProfiles.some(f => f.featureUpdateVersion === 'Windows 11, version 25H2' && f.assignments.some(a => a.groupId === gid(L, 'GRP-INT-Postes-Windows'))) },
  ],
  hints: [
    'Les anneaux sont des <code>deviceConfigurations</code> de type <code>#microsoft.graph.windowsUpdateForBusinessConfiguration</code> : <code>Get-MgDeviceManagementDeviceConfiguration</code>, puis <code>$old.AdditionalProperties</code> pour voir le report et les échéances.',
    'Création : <code>New-MgDeviceManagementDeviceConfiguration -BodyParameter @{ \'@odata.type\' = \'#microsoft.graph.windowsUpdateForBusinessConfiguration\'; displayName = …; qualityUpdatesDeferralPeriodInDays = 0; featureUpdatesDeferralPeriodInDays = 0; deadlineForQualityUpdatesInDays = 2; deadlineGracePeriodInDays = 1 }</code>.',
    'Affectation : <code>New-MgDeviceManagementDeviceConfigurationAssignment -DeviceConfigurationId $r.Id -Target @{…}</code>. Pour exclure le pilote de la production, une deuxième affectation avec <code>\'@odata.type\' = \'#microsoft.graph.exclusionGroupAssignmentTarget\'</code>.',
    'Version cible : <code>New-MgBetaDeviceManagementWindowsFeatureUpdateProfile -DisplayName … -FeatureUpdateVersion \'Windows 11, version 25H2\'</code>, puis <code>Invoke-MgGraphRequest -Method POST -Uri "beta/deviceManagement/windowsFeatureUpdateProfiles/$($fu.Id)/assign" -Body @{ assignments = @(…) }</code>.',
  ],
  solution: SOL[6] },
// ------------------------------------------------------------------ 7
{ id: 'intune-7', n: 7, title: 'Correction proactive : le spouleur des kiosques', level: 'Avancé', mins: 30,
  routers: { 'AUR-BIL-04': {}, [ADM]: {} }, consoles: ['intune'], firstWindow: 't:AUR-BIL-04', setup: setupUpTo(7), solOrder: ORDER[7],
  brief: `<p>Depuis la mise à jour du pilote d'imprimante thermique par Ondalis, le service <b>Spouleur d'impression</b> du kiosque <b>AUR-BIL-04</b> ne redémarre plus : plus de billets imprimés à ce guichet. Ondalis a écrit une paire de scripts de correction (<code>C:\\Scripts</code> sur ADM-QL01) qui, selon eux, « ne se déclenche jamais ».</p><ul><li>Vérifie l'état sur le kiosque, puis lis le script de détection : trouve pourquoi la correction ne part jamais, et corrige le fichier.</li><li>Crée le script de correction dans Intune (exécution en SYSTEM, PowerShell 64 bits), affecté à <code>GRP-INT-Billetterie</code> toutes les heures, correction activée.</li><li>Lance-le tout de suite sur AUR-BIL-04 et vérifie le résultat par appareil.</li></ul>`,
  objectives: [
    { t: 'Le script de détection corrigé sort en erreur (code non nul) quand le spouleur est arrêté, et en 0 quand il tourne', c: L => { const s = hsOf(L); return !!s && detectWorks(L, INT.b64decode(s.detectionScriptContent)); } },
    { t: 'Script de correction créé : détection et correction présentes, exécution en SYSTEM et en 64 bits', c: L => { const s = hsOf(L); return !!s && /Start-Service/i.test(INT.b64decode(s.remediationScriptContent || '') || '') && s.runAsAccount === 'system' && s.runAs64Bit === true; } },
    { t: 'Affecté à GRP-INT-Billetterie avec correction activée et planification horaire', c: L => { const s = hsOf(L); return !!s && s.assignments.some(a => a.groupId === gid(L, 'GRP-INT-Billetterie') && a.runRemediationScript && /hourly/i.test((a.runSchedule || {})['@odata.type'] || '')); } },
    { t: 'Exécution à la demande sur AUR-BIL-04 : problème détecté puis corrigé', c: L => { const s = hsOf(L); const d = dev(L, 'AUR-BIL-04'); const st = s && s.runStates && s.runStates[d.id]; return !!st && st.detectionState === 'fail' && st.remediationState === 'success'; } },
    { t: 'AUR-BIL-04 : spouleur démarré et en démarrage automatique', c: L => { const d = dev(L, 'AUR-BIL-04'); return d.services.Spooler === 'Running' && (d.svcStart || {}).Spooler === 'Automatic'; } },
    { t: 'Résultats par appareil consultés dans Intune (deviceRunStates)', c: L => ev(L, 'runstates') },
  ],
  hints: [
    'Sur AUR-BIL-04 : <code>Get-Service -Name Spooler | Select-Object Status, StartType, Name</code>. Sur ADM-QL01 : <code>Get-Content C:\\Scripts\\Detect-Spouleur.ps1</code>. Intune ne lance la correction que si la détection se termine avec un code de sortie <b>différent de 0</b>.',
    'Les deux branches du <code>if</code> font <code>exit 0</code>. Corrige la seconde avec une expression régulière : <code>$det = (Get-Content C:\\Scripts\\Detect-Spouleur.ps1 -Raw) -replace \'(arrete"\\s+)exit 0\', \'$1exit 1\'</code>, puis <code>Set-Content -Path … -Value $det -NoNewline</code>.',
    'Graph attend les scripts en base64 : <code>[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($det))</code>. Puis <code>New-MgBetaDeviceManagementDeviceHealthScript -BodyParameter @{ displayName = …; publisher = …; runAsAccount = \'system\'; runAs64Bit = $true; detectionScriptContent = $det64; remediationScriptContent = $rem64 }</code>.',
    'Affectation : POST <code>beta/deviceManagement/deviceHealthScripts/{id}/assign</code> avec <code>deviceHealthScriptAssignments</code> (target, <code>runRemediationScript = $true</code>, <code>runSchedule</code> de type <code>#microsoft.graph.deviceHealthScriptHourlySchedule</code>). À la demande : POST <code>beta/deviceManagement/managedDevices/{id}/initiateOnDemandProactiveRemediation</code> avec <code>@{ scriptPolicyId = $hs.Id }</code>, puis <code>Get-MgBetaDeviceManagementDeviceHealthScriptDeviceRunState</code>.',
  ],
  solution: SOL[7] },
// ------------------------------------------------------------------ 8
{ id: 'intune-8', n: 8, title: 'Boss : lundi 9 h, l\'accès conditionnel passe en production', level: 'Avancé', mins: 40,
  routers: { 'AUR-BIL-06': {}, [ADM]: {} }, consoles: ['intune'], firstWindow: 't:' + ADM, setup: setupUpTo(8), solOrder: ORDER[8],
  brief: `<p>Le comité de direction a tranché : <b>CA010 (appareil conforme exigé pour Office 365) passe en production lundi à 9 h</b>. Tout ce que tu as construit sert maintenant en même temps. Karim te demande trois choses : que personne de légitime ne soit bloqué, que l'organisation ne puisse pas s'enfermer dehors, et que le passage d'Ondalis sur le kiosque <b>AUR-BIL-06</b> mardi ne laisse aucune trace exploitable.</p><ul><li>AUR-BIL-06 : le technicien a coupé le pare-feu et s'est connecté avec le compte administrateur local géré par LAPS. Remets le poste en état et renouvelle ce mot de passe.</li><li>Les postes dont les renseignements Defender ont du retard doivent être mis à jour à distance.</li><li>Les postes muets depuis plus de 30 jours sortent de la gestion (mise hors service) : ils seront réinstallés par Autopilot.</li><li>CA010 doit exclure les comptes d'accès d'urgence (<code>GRP-BreakGlass</code>) avant d'être activée.</li></ul>`,
  objectives: [
    { t: 'CA010 exclut GRP-BreakGlass et s\'applique toujours à tous les utilisateurs', c: L => { const p = ca010(L); const u = (p && p.conditions.users) || {}; return (u.includeUsers || []).includes('All') && (u.excludeGroups || []).map(lc).includes(lc(gid(L, 'GRP-BreakGlass'))); } },
    { t: 'CA010 activée (plus en mode rapport seul)', c: L => { const p = ca010(L); return !!p && p.state === 'enabled'; } },
    { t: 'AUR-BIL-06 : pare-feu actif sur les trois profils et poste de nouveau conforme dans Intune', c: L => { const d = dev(L, 'AUR-BIL-06'); return d.firewall.domain && d.firewall.private && d.firewall.public && d.complianceState === 'compliant'; } },
    { t: 'AUR-BIL-06 : mot de passe LAPS renouvelé et sauvegardé après le passage d\'Ondalis', c: L => { const e = L.laps[dev(L, 'AUR-BIL-06').azureADDeviceId]; return !!e && e.backupDateTime > INT.util.T0 && ev(L, 'laps-rotate', x => x.device === 'AUR-BIL-06'); } },
    { t: 'AUR-LT-0171 et AUR-BIL-07 : renseignements de sécurité Defender à jour', c: L => ['AUR-LT-0171', 'AUR-BIL-07'].every(n => dev(L, n).defender.sigAgeDays <= 1) },
    { t: 'Postes muets depuis plus de 30 jours (AUR-LT-0188, AUR-LT-0119) mis hors service', c: L => ['AUR-LT-0188', 'AUR-LT-0119'].every(n => (dev(L, n).pendingActions || []).some(a => a.action === 'retire')) },
  ],
  hints: [
    'Commence par l\'état des lieux : <code>Get-MgDeviceManagementManagedDevice -All | Where-Object ComplianceState -ne \'compliant\'</code>. Sur AUR-BIL-06 : <code>Get-NetFirewallProfile</code>.',
    'Sur le kiosque : <code>Set-NetFirewallProfile -Profile Domain,Public,Private -Enabled True</code>. Intune ne le saura qu\'à la prochaine synchronisation : <code>Get-ScheduledTask -TaskName PushLaunch | Start-ScheduledTask</code>. La synchronisation applique aussi la nouvelle stratégie LAPS : <code>Reset-LapsPassword</code> ne marchera qu\'après.',
    'À distance : <code>Update-MgDeviceManagementManagedDeviceWindowsDefenderSignature -ManagedDeviceId …</code> et <code>Invoke-MgRetireDeviceManagementManagedDevice -ManagedDeviceId …</code>, dans un <code>ForEach-Object</code> sur les postes filtrés.',
    'CA010 : <code>Update-MgIdentityConditionalAccessPolicy -ConditionalAccessPolicyId $ca.Id -Conditions @{ users = @{ includeUsers = @(\'All\'); excludeGroups = @($bg.Id) } }</code> — l\'objet <code>users</code> remplace l\'ancien, d\'où <code>includeUsers</code>. Puis <code>-State \'enabled\'</code> (autorisation <code>Policy.ReadWrite.ConditionalAccess</code>).',
  ],
  solution: SOL[8] },
];
G.LABS = LABS;
})(typeof window !== 'undefined' ? window : globalThis);

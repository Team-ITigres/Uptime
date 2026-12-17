/* Uptime · PowerShell — les 8 missions d'automatisation d'infrastructure Aurora (G.LABS).
   Chaque mission fournit un terminal, au moins 4 objectifs vérifiant l'état final,
   4 indices progressifs, solution (commandes terminal rejouables), solutionSteps et solve(L, api). */
(function (G) {
'use strict';
const PW = G.PW;
const { D } = PW.util;

function runSolutionInLab(L, linesByRouter) {
  for (const [r, script] of Object.entries(linesByRouter)) {
    const S = PW.engine.session(L, r);
    for (const line of String(script).split('\n')) {
      if (!line.trim() && !S.here) continue;
      PW.engine.exec(S, line);
    }
  }
}

// ===================================================================== Solutions de référence des 8 missions
const SOL_1 = {
  'ADM-QL01': [
    'Get-Help Get-WinEvent -Examples',
    'Get-Service | Get-Member',
    'Get-Process | Sort-Object WS -Descending | Select-Object -First 5 ProcessName, Id, @{Name="RAM_MB";Expression={[math]::Round($_.WS / 1MB, 1)}} | Export-Csv -Path C:\\Reports\\top-processus.csv -NoTypeInformation',
    'Get-WinEvent -ComputerName SRV-AD01 -FilterHashtable @{ LogName = "Security"; Id = 4740 } -MaxEvents 5 | Format-List TimeCreated, Id, Message',
    'Unlock-ADAccount -Identity thomas.dubois',
  ].join('\n')
};

const SOL_2 = {
  'ADM-QL01': [
    '$sWin = New-PSSession -ComputerName SRV-AD01, SRV-FILE01, SRV-APP01, SRV-NPS01',
    '$sLinux = New-PSSession -HostName WEB01 -UserName quentin',
    '$incidents = Invoke-Command -Session $sWin -ScriptBlock { Get-Service | Where-Object { $_.StartType -eq "Automatic" -and $_.Status -ne "Running" } }',
    '$incidents | Select-Object PSComputerName, Name, DisplayName, Status, StartType | Export-Csv -Path C:\\Reports\\services-arretes.csv -NoTypeInformation',
    'Invoke-Command -ComputerName SRV-FILE01 -ScriptBlock { Start-Service -Name AuroraSyncAgent }',
    'Invoke-Command -ComputerName SRV-APP01 -ScriptBlock { Start-Service -Name AuroraErpBridge }',
    '$webStatus = Invoke-Command -Session $sLinux -ScriptBlock { systemctl is-active nginx aurora-api }',
    'Get-CimInstance -ClassName Win32_LogicalDisk -ComputerName SRV-AD01, SRV-FILE01, SRV-APP01, SRV-NPS01 | Select-Object PSComputerName, DeviceID, @{Name="FreeGB";Expression={[math]::Round($_.FreeSpace / 1GB, 1)}}, @{Name="FreePct";Expression={[math]::Round(($_.FreeSpace / $_.Size) * 100, 1)}} | Export-Csv -Path C:\\Reports\\disques-infra.csv -NoTypeInformation',
  ].join('\n')
};

const SCRIPT_3 = `[CmdletBinding(SupportsShouldProcess)]
param(
    [Parameter(Mandatory = $true)]
    [ValidateNotNullOrEmpty()]
    [string]$CsvPath
)

if (-not (Test-Path -Path $CsvPath)) {
    throw "Fichier CSV introuvable : $CsvPath"
}

$GrpMap = @{
    'Logistique'  = 'GRP-Logistique'
    'Billetterie' = 'GRP-Billetterie'
    'Boutique'    = 'GRP-Boutique'
    'Ventes'      = 'GRP-Ventes'
}

$rows = Import-Csv -Path $CsvPath
foreach ($r in $rows) {
    $sam = "$($r.Prenom).$($r.Nom)".ToLower()
    $upn = "$sam@aurora-sport.fr"
    $ou  = "OU=$($r.Service),OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local"
    $existing = Get-ADUser -Filter "SamAccountName -eq '$sam'" -ErrorAction Stop
    if (-not $existing) {
        if ($PSCmdlet.ShouldProcess($upn, "New-ADUser dans $ou")) {
            $pwd = ConvertTo-SecureString ("A!9z" + [guid]::NewGuid()) -AsPlainText -Force
            New-ADUser -Name "$($r.Prenom) $($r.Nom)" -GivenName $r.Prenom -Surname $r.Nom -SamAccountName $sam -UserPrincipalName $upn -Department $r.Service -Title $r.Fonction -City $r.Site -Manager $r.Manager -Path $ou -AccountPassword $pwd -Enabled $true
        }
    }
    $grp = $GrpMap[$r.Service]
    if ($grp -and $PSCmdlet.ShouldProcess("$sam -> $grp", "Add-ADGroupMember")) {
        Add-ADGroupMember -Identity $grp -Members $sam
    }
}
`;

const SOL_3 = {
  'ADM-QL01': [
    `Set-Content -Path C:\\Scripts\\Import-AuroraArrivants.ps1 -Value @'\n${SCRIPT_3}'@`,
    'C:\\Scripts\\Import-AuroraArrivants.ps1 -CsvPath C:\\Scripts\\arrivants-decembre.csv -WhatIf',
    'C:\\Scripts\\Import-AuroraArrivants.ps1 -CsvPath C:\\Scripts\\arrivants-decembre.csv',
  ].join('\n')
};

const MOD_4_PSM1 = `function Test-AuroraServerHealth {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory = $true, ValueFromPipeline = $true)]
        [ValidateSet('SRV-AD01', 'SRV-FILE01', 'SRV-APP01', 'SRV-NPS01', 'ADM-QL01')]
        [string]$ComputerName
    )
    process {
        try {
            $os = Get-CimInstance -ClassName Win32_OperatingSystem -ComputerName $ComputerName -ErrorAction Stop
            $disk = Get-CimInstance -ClassName Win32_LogicalDisk -ComputerName $ComputerName -ErrorAction Stop | Select-Object -First 1
            $stopped = Invoke-Command -ComputerName $ComputerName -ErrorAction Stop -ScriptBlock {
                @(Get-Service | Where-Object { $_.StartType -eq 'Automatic' -and $_.Status -ne 'Running' }).Count
            }
            [PSCustomObject]@{
                ComputerName = $ComputerName
                Reachable    = $true
                OS           = $os.Caption
                FreeDiskGB   = [math]::Round($disk.FreeSpace / 1GB, 1)
                StoppedAuto  = $stopped
                Healthy      = ($stopped -eq 0)
                Error        = $null
            }
        } catch {
            [PSCustomObject]@{
                ComputerName = $ComputerName
                Reachable    = $false
                OS           = $null
                FreeDiskGB   = 0
                StoppedAuto  = -1
                Healthy      = $false
                Error        = $_.Exception.Message
            }
        }
    }
}
`;

const SOL_4 = {
  'ADM-QL01': [
    'New-Item -Path C:\\Scripts\\Modules\\AuroraInfra -ItemType Directory -Force',
    `Set-Content -Path C:\\Scripts\\Modules\\AuroraInfra\\AuroraInfra.psm1 -Value @'\n${MOD_4_PSM1}'@`,
    'New-ModuleManifest -Path C:\\Scripts\\Modules\\AuroraInfra\\AuroraInfra.psd1 -RootModule "AuroraInfra.psm1" -ModuleVersion "1.2.0" -Author "Quentin Lemaire" -FunctionsToExport @("Test-AuroraServerHealth")',
    'Test-ModuleManifest -Path C:\\Scripts\\Modules\\AuroraInfra\\AuroraInfra.psd1',
    'Import-Module AuroraInfra -Force',
    '"SRV-AD01","SRV-FILE01","SRV-APP01","SRV-NPS01" | Test-AuroraServerHealth | Export-Csv -Path C:\\Reports\\sante-modules.csv -NoTypeInformation',
  ].join('\n')
};

const SCRIPT_5_CLEAN = `[CmdletBinding()]
param(
    [string]$Endpoint = "https://erp.ondalis.fr/api/v2/stock"
)

$apiKey = Get-Secret -Name "ErpApiKey" -Vault "AuroraVault"
if (-not $apiKey) {
    throw "Secret ErpApiKey introuvable dans AuroraVault"
}
[PSCustomObject]@{
    Endpoint      = $Endpoint
    Authenticated = $true
    Vault         = 'AuroraVault'
    Timestamp     = (Get-Date -Format 'yyyy-MM-dd HH:mm')
}
`;

const SOL_5 = {
  'ADM-QL01': [
    'Register-SecretVault -Name AuroraVault -ModuleName Microsoft.PowerShell.SecretStore -DefaultVault',
    'Set-Secret -Name ErpApiKey -Secret "Ondalis-Prod-9f8e7d6c5b4a-SECRET!" -Vault AuroraVault',
    `Set-Content -Path C:\\Scripts\\Sync-LegacyErp.ps1 -Value @'\n${SCRIPT_5_CLEAN}'@`,
    '$cert = Get-ChildItem Cert:\\CurrentUser\\My -CodeSigningCert | Where-Object { $_.NotAfter -gt (Get-Date) } | Select-Object -First 1',
    'Set-AuthenticodeSignature -FilePath C:\\Scripts\\Sync-LegacyErp.ps1 -Certificate $cert',
    'Set-ExecutionPolicy -ExecutionPolicy AllSigned -Scope CurrentUser -Force',
    'C:\\Scripts\\Sync-LegacyErp.ps1',
    'Invoke-Command -ComputerName SRV-AD01 -ScriptBlock { New-Item -Path C:\\Scripts\\Modules\\AuroraJEA\\RoleCapabilities -ItemType Directory -Force | Out-Null; New-PSRoleCapabilityFile -Path C:\\Scripts\\Modules\\AuroraJEA\\RoleCapabilities\\Helpdesk.psrc -VisibleCmdlets "Get-ADUser","Unlock-ADAccount","Search-ADAccount","Get-Service","Restart-Service"; New-PSSessionConfigurationFile -Path C:\\ProgramData\\JEAConfiguration\\AuroraHelpdesk.pssc -SessionType RestrictedRemoteServer -RunAsVirtualAccount -TranscriptDirectory C:\\Logs\\JEA -RoleDefinitions @{ "AURORA\\GRP-JEA-Helpdesk" = @{ RoleCapabilities = "Helpdesk" } }; Register-PSSessionConfiguration -Name AuroraHelpdesk -Path C:\\ProgramData\\JEAConfiguration\\AuroraHelpdesk.pssc -Force }',
  ].join('\n')
};

const SOL_6 = {
  'ADM-QL01': [
    '$cutoff = (Get-Date).AddDays(-90)',
    '$dormants = Get-ADUser -Filter "Enabled -eq $true" -SearchBase "OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local" -Properties Department, LastLogonDate, Description | Where-Object { $_.LastLogonDate -ne $null -and $_.LastLogonDate -lt $cutoff }',
    '$extDormants = Get-ADUser -Filter "Enabled -eq $true" -SearchBase "OU=Prestataires,OU=Aurora,DC=aurora,DC=local" -Properties Department, LastLogonDate, AccountExpirationDate, Description | Where-Object { $_.LastLogonDate -ne $null -and $_.LastLogonDate -lt $cutoff }',
    '$cibles = @($dormants) + @($extDormants)',
    '$cibles | Select-Object Name, SamAccountName, Department, LastLogonDate, DistinguishedName | Export-Csv -Path C:\\Reports\\ad-inactifs-90j.csv -NoTypeInformation',
    'foreach ($u in $cibles) { Set-ADUser -Identity $u.SamAccountName -Description "Quarantaine auto >90j le 15/12/2026 (ancienne OU: $($u.DistinguishedName))"; Disable-ADAccount -Identity $u.SamAccountName; Move-ADObject -Identity $u.DistinguishedName -TargetPath "OU=Desactives,OU=Aurora,DC=aurora,DC=local" }',
  ].join('\n')
};

const SOL_7 = {
  'ADM-QL01': [
    'Connect-MgGraph -Scopes "User.ReadWrite.All","Group.ReadWrite.All","Organization.Read.All","Application.Read.All" -NoWelcome',
    '$skuE3 = (Get-MgSubscribedSku | Where-Object SkuPartNumber -eq "SPE_E3").SkuId',
    '$evUsers = Get-MgUser -Filter "department eq \'Événementiel\'" -All -Property Id,DisplayName,UserPrincipalName,Department,UsageLocation,AssignedLicenses',
    'foreach ($u in $evUsers) { if (-not $u.UsageLocation) { Update-MgUser -UserId $u.Id -UsageLocation "FR" }; if ($u.AssignedLicenses.Count -eq 0) { Set-MgUserLicense -UserId $u.Id -AddLicenses @(@{ SkuId = $skuE3 }) -RemoveLicenses @() } }',
    'New-MgGroup -DisplayName "GRP-Evenementiel" -MailEnabled:$false -MailNickname "grp-evenementiel" -SecurityEnabled:$true -GroupTypes @("DynamicMembership") -MembershipRule \'user.department -eq "Événementiel"\' -MembershipRuleProcessingState "On"',
    '$limit = (Get-Date).AddDays(30)',
    'Get-MgApplication -All | ForEach-Object { $app = $_; foreach ($s in $app.PasswordCredentials) { if ($s.EndDateTime -lt $limit) { [PSCustomObject]@{ AppName = $app.DisplayName; AppId = $app.AppId; SecretName = $s.DisplayName; EndDateTime = $s.EndDateTime; Expired = ($s.EndDateTime -lt (Get-Date)) } } } } | Export-Csv -Path C:\\Reports\\entra-secrets-alerte.csv -NoTypeInformation',
  ].join('\n')
};

const SCRIPT_8_BOSS = `[CmdletBinding(SupportsShouldProcess)]
param(
    [string]$HtmlPath = "C:\\Reports\\meteo-infra.html",
    [string]$ShareCsv = "\\\\SRV-FILE01\\IT\\Rapports\\meteo-quotidienne.csv"
)

if (-not (Get-MgContext)) {
    Connect-MgGraph -Scopes "User.Read.All","Organization.Read.All" -NoWelcome | Out-Null
}

# 1. Déverrouillage automatique des collaborateurs bloqués (hors Tier0) et redémarrage des services critiques
$locked = Search-ADAccount -LockedOut -UsersOnly | Where-Object { $_.DistinguishedName -notlike "*OU=Tier0*" }
foreach ($acc in $locked) {
    if ($PSCmdlet.ShouldProcess($acc.SamAccountName, "Unlock-ADAccount")) {
        Unlock-ADAccount -Identity $acc.SamAccountName
    }
}

foreach ($srv in @('SRV-AD01', 'SRV-FILE01', 'SRV-APP01', 'SRV-NPS01')) {
    if (-not $PSCmdlet.ShouldProcess($srv, "Démarrer les services approuvés")) { continue }
    Invoke-Command -ComputerName $srv -ScriptBlock {
        Get-Service | Where-Object { $_.StartType -eq 'Automatic' -and $_.Status -ne 'Running' } | ForEach-Object { Start-Service -Name $_.Name }
    }
}

# 2. Collecte consolidée multi-serveurs + AD + Entra ID
$rows = @()
foreach ($srv in @('SRV-AD01', 'SRV-FILE01', 'SRV-APP01', 'SRV-NPS01')) {
    $d = Get-CimInstance -ClassName Win32_LogicalDisk -ComputerName $srv | Select-Object -First 1
    $ko = Invoke-Command -ComputerName $srv -ScriptBlock {
        @(Get-Service | Where-Object { $_.StartType -eq 'Automatic' -and $_.Status -ne 'Running' }).Count
    }
    $rows += [PSCustomObject]@{
        Composant = $srv
        Categorie = 'Serveur Windows'
        Etat      = if ($ko -eq 0) { 'OK' } else { 'Degrade' }
        Detail    = "Disque C: $([math]::Round($d.FreeSpace / 1GB, 1)) Go libres | Services automatiques arrêtés : $ko"
    }
}

$webSvcs = Invoke-Command -HostName WEB01 -UserName quentin -ScriptBlock {
    systemctl is-active --quiet nginx aurora-api
    $LASTEXITCODE
}
$rows += [PSCustomObject]@{
    Composant = 'WEB01'
    Categorie = 'Serveur Linux SSH'
    Etat      = if ($webSvcs -eq 0) { 'OK' } else { 'Degrade' }
    Detail    = "Intranet Debian 13 (nginx + aurora-api)"
}

$sku = Get-MgSubscribedSku | Where-Object SkuPartNumber -eq 'SPE_E3'
$rows += [PSCustomObject]@{
    Composant = 'Entra ID / M365'
    Categorie = 'Identité cloud'
    Etat      = 'OK'
    Detail    = "Licences SPE_E3 : $($sku.ConsumedUnits) / $($sku.PrepaidUnits.Enabled) consommées"
}

$rows += [PSCustomObject]@{
    Composant = 'Active Directory'
    Categorie = 'Annuaire aurora.local'
    Etat      = 'OK'
    Detail    = "Utilisateurs actifs : $(@(Get-ADUser -Filter 'Enabled -eq $true').Count) | Verrouillés : $(@(Search-ADAccount -LockedOut -UsersOnly).Count)"
}

$rows | Export-Csv -Path $ShareCsv -NoTypeInformation
$rows | ConvertTo-Html -Title "Météo Infrastructure Aurora" -PreContent "<h1>Météo Infrastructure Aurora Sport</h1><p>Généré par ADM-QL01 PowerShell 7.5</p>" | Set-Content -Path $HtmlPath
`;

const SOL_8 = {
  'ADM-QL01': [
    `Set-Content -Path C:\\Scripts\\Invoke-AuroraMorningHealth.ps1 -Value @'\n${SCRIPT_8_BOSS}'@`,
    '$cert = Get-ChildItem Cert:\\CurrentUser\\My -CodeSigningCert | Where-Object { $_.NotAfter -gt (Get-Date) } | Select-Object -First 1',
    'Set-AuthenticodeSignature -FilePath C:\\Scripts\\Invoke-AuroraMorningHealth.ps1 -Certificate $cert',
    '$act = New-ScheduledTaskAction -Execute "pwsh.exe" -Argument "-NoProfile -NonInteractive -File C:\\Scripts\\Invoke-AuroraMorningHealth.ps1"',
    '$trg = New-ScheduledTaskTrigger -Daily -At "06:30"',
    '$prn = New-ScheduledTaskPrincipal -UserId "NT AUTHORITY\\SYSTEM" -LogonType ServiceAccount -RunLevel Highest',
    'Register-ScheduledTask -TaskName "Aurora-MorningHealth" -TaskPath "\\Aurora\\" -Action $act -Trigger $trg -Principal $prn -Force',
    'Start-ScheduledTask -TaskName "Aurora-MorningHealth" -TaskPath "\\Aurora\\"',
    'Get-ScheduledTaskInfo -TaskName "Aurora-MorningHealth" -TaskPath "\\Aurora\\" | Select-Object TaskName,LastRunTime,LastTaskResult | Export-Csv -Path C:\\Reports\\execution.csv -NoTypeInformation',
  ].join('\n')
};

// ===================================================================== Définition des 8 missions G.LABS
G.LABS = [
  // ------------------------------------------------------------------- Mission 1
  {
    id: 'powershell-1',
    n: 1,
    title: 'Pipeline d\'objets et triage du matin',
    level: 'Fondation',
    mins: 15,
    routers: { 'ADM-QL01': {} },
    firstWindow: 't:ADM-QL01',
    brief: `<p>Mardi 9 h 30 à Paris (8 h 30 UTC dans le terminal) chez <b>Aurora Sport</b>. Tu viens de prendre en main ton poste d'administration sécurisé <code>ADM-QL01</code> sous PowerShell 7.5. Deux demandes rapides arrivent de Léa (Service Desk) et Karim (DSI) :</p>
      <ul>
        <li>Prends le réflexe de découverte PowerShell : consulte l'aide avec <code>Get-Help</code> et inspecte la structure d'un objet avec <code>Get-Member</code>.</li>
        <li>Produis dans <code>C:\\Reports\\top-processus.csv</code> la liste des <b>5 processus les plus gourmands en mémoire (<code>WS</code>)</b> sur <code>ADM-QL01</code>, triés par ordre décroissant, avec les colonnes <code>ProcessName</code>, <code>Id</code> et une propriété calculée <code>RAM_MB</code> (<code>WS / 1MB</code> arrondi).</li>
        <li>Thomas Dubois (commercial grands comptes) ne peut plus ouvrir sa session : interroge le journal <code>Security</code> de <code>SRV-AD01</code> sur l'événement <b>4740</b> avec <code>Get-WinEvent -FilterHashtable</code> pour confirmer l'origine du verrouillage, puis déverrouille son compte Active Directory.</li>
      </ul>`,
    objectives: [
      {
        t: 'Consulter une fiche de commande avec Get-Help',
        c: (L, api) => api.ev(L, 'help'),
      },
      {
        t: 'Identifier les membres d’un objet avec Get-Member',
        c: (L, api) => api.ev(L, 'gm'),
      },
      {
        t: 'Exporter dans C:\\Reports\\top-processus.csv exactement les 5 processus les plus consommateurs de mémoire (avec ProcessName, Id et RAM_MB)',
        c: (L, api) => {
          const rows = api.csv(L, 'C:\\Reports\\top-processus.csv');
          if (rows.length !== 5) return false;
          const top = L.hosts['ADM-QL01'].processes.slice().sort((a,b) => b.WS - a.WS);
          return rows.every((r,i) => r.ProcessName === top[i].ProcessName && +r.Id === top[i].Id &&
            Math.abs(+r.RAM_MB - top[i].WS / 1048576) <= 0.5);
        },
      },
      {
        t: 'Interroger le journal Security de SRV-AD01 avec Get-WinEvent -FilterHashtable (événement 4740)',
        c: (L, api) => api.ev(L, 'winevent', e => e.host === 'SRV-AD01' && e.filterHash && e.lockout),
      },
      {
        t: 'Déverrouiller le compte Active Directory de Thomas Dubois (thomas.dubois) sans le désactiver',
        c: (L, api) => {
          const u = api.adUser(L, 'thomas.dubois');
          return !!(u && u.enabled && !u.lockedOut);
        },
      },
    ],
    hints: [
      'Commence par <code>Get-Help Get-WinEvent -Examples</code> puis <code>Get-Process | Get-Member</code> pour explorer les propriétés réelles (<code>WS</code> est en octets, <code>1MB</code> est un multiplicateur natif PowerShell).',
      'Pour calculer une colonne en Mo dans <code>Select-Object</code>, utilise une hashtable calculée : <code>@{Name="RAM_MB"; Expression={[math]::Round($_.WS / 1MB, 1)}}</code> après <code>Sort-Object WS -Descending</code> et <code>Select-Object -First 5</code>.',
      'Termine ton pipeline mémoire par <code>| Export-Csv -Path C:\\Reports\\top-processus.csv -NoTypeInformation</code> (jamais de <code>Format-Table</code> avant <code>Export-Csv</code> !).',
      'Pour l\'événement de verrouillage AD : <code>Get-WinEvent -ComputerName SRV-AD01 -FilterHashtable @{ LogName="Security"; Id=4740 }</code>, puis <code>Unlock-ADAccount -Identity thomas.dubois</code>.',
    ],
    solution: SOL_1,
    solutionSteps: [
      'Exécuter <code>Get-Help Get-WinEvent -Examples</code> et <code>Get-Service | Get-Member</code> dans le terminal <code>ADM-QL01</code>.',
      'Trier les processus par <code>WS -Descending</code>, projeter les 5 premiers avec la colonne calculée <code>RAM_MB</code> et les exporter vers <code>C:\\Reports\\top-processus.csv</code>.',
      'Filtrer l\'événement 4740 sur <code>SRV-AD01</code> avec <code>Get-WinEvent -FilterHashtable</code> puis déverrouiller <code>thomas.dubois</code> avec <code>Unlock-ADAccount</code>.',
    ],
    solve: L => runSolutionInLab(L, SOL_1),
  },

  // ------------------------------------------------------------------- Mission 2
  {
    id: 'powershell-2',
    n: 2,
    title: 'Remoting multi-serveurs : WinRM, SSH et CIM',
    level: 'Fondation',
    mins: 18,
    routers: { 'ADM-QL01': {} },
    firstWindow: 't:ADM-QL01',
    brief: `<p>Centreon remonte deux alertes applicatives ce matin : la synchronisation de fichiers ERP et la passerelle nocturne ne tournent plus. Tu dois auditer et remettre d'équerre le parc hybride d'Aurora <b>sans ouvrir une seule session RDP</b>, uniquement par PowerShell Remoting depuis <code>ADM-QL01</code> :</p>
      <ul>
        <li>Interroge en parallèle les 4 serveurs Windows (<code>SRV-AD01</code>, <code>SRV-FILE01</code>, <code>SRV-APP01</code>, <code>SRV-NPS01</code>) via <code>Invoke-Command</code> pour détecter tous les services en démarrage <code>Automatic</code> qui ne sont pas à l'état <code>Running</code>.</li>
        <li>Exporte la liste des anomalies constatées avant remédiation dans <code>C:\\Reports\\services-arretes.csv</code> (avec <code>PSComputerName</code>, <code>Name</code>, <code>Status</code>, <code>StartType</code>).</li>
        <li>Redémarre à distance les services automatiques tombés sur <code>SRV-FILE01</code> (<code>AuroraSyncAgent</code>) et <code>SRV-APP01</code> (<code>AuroraErpBridge</code>).</li>
        <li>Vérifie en <b>PowerShell Remoting sur SSH</b> (<code>-HostName WEB01 -UserName quentin</code>) la santé des services Linux de <code>WEB01</code>.</li>
        <li>Collecte via <code>Get-CimInstance -ClassName Win32_LogicalDisk</code> l'espace disque des 4 serveurs Windows dans <code>C:\\Reports\\disques-infra.csv</code> (colonnes incluant <code>PSComputerName</code>, <code>DeviceID</code> et <code>FreeGB</code> et <code>FreePct</code>, le pourcentage libre arrondi à une décimale, pour chaque volume).</li>
      </ul>`,
    objectives: [
      {
        t: 'Exporter dans C:\\Reports\\services-arretes.csv les 2 services automatiques initialement en panne avec leur PSComputerName',
        c: (L, api) => {
          const rows = api.csv(L, 'C:\\Reports\\services-arretes.csv');
          const names = rows.map(r => r.Name);
          return rows.length >= 2 && names.includes('AuroraSyncAgent') && names.includes('AuroraErpBridge') && rows.every(r => !!r.PSComputerName);
        },
      },
      {
        t: 'Remettre en état Running les services AuroraSyncAgent (SRV-FILE01) et AuroraErpBridge (SRV-APP01) à distance',
        c: L => {
          const s1 = L.hosts['SRV-FILE01'].services.find(s => s.Name === 'AuroraSyncAgent');
          const s2 = L.hosts['SRV-APP01'].services.find(s => s.Name === 'AuroraErpBridge');
          return !!(s1 && s1.Status === 'Running' && s2 && s2.Status === 'Running');
        },
      },
      {
        t: 'Exécuter une session ou commande distante sur WEB01 via le transport SSH (-HostName WEB01)',
        c: (L, api) => api.ev(L, 'pssession', e => e.host === 'WEB01' && e.transport === 'SSH') || api.ev(L, 'invoke-command', e => e.host === 'WEB01' && e.transport === 'SSH'),
      },
      {
        t: 'Collecter l\'inventaire disque CIM des 4 serveurs Windows dans C:\\Reports\\disques-infra.csv (PSComputerName, DeviceID, FreeGB)',
        c: (L, api) => {
          const rows = api.csv(L, 'C:\\Reports\\disques-infra.csv');
          const hosts = new Set(rows.map(r => r.PSComputerName));
          return ['SRV-AD01', 'SRV-FILE01', 'SRV-APP01', 'SRV-NPS01'].every(h => hosts.has(h)) && rows.every(r => r.DeviceID && Number.isFinite(+r.FreeGB) && +r.FreeGB > 0);
        },
      },
      {
        t: 'Exporter le pourcentage libre exact (FreePct) de chaque volume Windows, arrondi à une décimale',
        c: (L, api) => {
          const disks = ['SRV-AD01', 'SRV-FILE01', 'SRV-APP01', 'SRV-NPS01'].flatMap(host =>
            PW.queryCimClass(L, host, 'Win32_LogicalDisk'));
          const rows = api.csv(L, 'C:\\Reports\\disques-infra.csv');
          return rows.length === disks.length && disks.every(disk => {
            const row = rows.find(r => r.PSComputerName === disk.PSComputerName && r.DeviceID === disk.DeviceID);
            const freePct = Math.round(disk.FreeSpace / disk.Size * 1000) / 10;
            return row && row.FreePct?.trim() && Number(row.FreePct) === freePct;
          });
        },
      },
    ],
    hints: [
      'Ouvre un tableau de sessions WinRM réutilisables : <code>$sWin = New-PSSession -ComputerName SRV-AD01,SRV-FILE01,SRV-APP01,SRV-NPS01</code>. Chaque objet retourné par <code>Invoke-Command -Session $sWin</code> porte automatiquement la propriété <code>PSComputerName</code>.',
      'Exporte <code>C:\\Reports\\services-arretes.csv</code> <b>avant</b> de relancer les deux services tombés (<code>AuroraSyncAgent</code> et <code>AuroraErpBridge</code>).',
      '<code>WEB01</code> tourne sous Debian 13 : WinRM (port 5985) y est fermé. Utilise le paramètre SSH de PowerShell 7 : <code>Invoke-Command -HostName WEB01 -UserName quentin -ScriptBlock { systemctl is-active nginx aurora-api }</code>. Get-Service n’existe que sous Windows : sur Debian, c’est systemd qui répond (<code>active</code> ou <code>inactive</code>).',
      'Pour les disques via WS-Man : <code>Get-CimInstance -ClassName Win32_LogicalDisk -ComputerName SRV-AD01,SRV-FILE01,SRV-APP01,SRV-NPS01</code> puis calcule <code>@{Name="FreeGB";Expression={[math]::Round($_.FreeSpace / 1GB, 1)}}</code>. Calcule aussi <code>FreePct</code> en arrondissant <code>($_.FreeSpace / $_.Size) * 100</code> à une décimale.',
    ],
    solution: SOL_2,
    solutionSteps: [
      'Ouvrir les sessions WinRM sur les 4 serveurs Windows et exporter les services <code>Automatic</code> arrêtés vers <code>C:\\Reports\\services-arretes.csv</code>.',
      'Démarrer à distance <code>AuroraSyncAgent</code> sur <code>SRV-FILE01</code> et <code>AuroraErpBridge</code> sur <code>SRV-APP01</code> via <code>Invoke-Command</code>.',
      'Interroger <code>WEB01</code> via SSH (<code>-HostName WEB01 -UserName quentin</code>).',
      'Exécuter <code>Get-CimInstance Win32_LogicalDisk</code> sur les 4 serveurs Windows et exporter <code>C:\\Reports\\disques-infra.csv</code>.',
    ],
    solve: L => runSolutionInLab(L, SOL_2),
  },

  // ------------------------------------------------------------------- Mission 3
  {
    id: 'powershell-3',
    n: 3,
    title: 'Onboarding RH idempotent avec -WhatIf',
    level: 'Intermédiaire',
    mins: 22,
    routers: { 'ADM-QL01': {} },
    firstWindow: 't:ADM-QL01',
    brief: `<p>Laura Bonnet (RH) a déposé <code>C:\\Scripts\\arrivants-decembre.csv</code> contenant 4 recrues pour les équipes Logistique, Billetterie et Boutique. Karim exige un vrai script d'ingénierie dans <code>C:\\Scripts\\Import-AuroraArrivants.ps1</code> — pas un one-liner jetable :</p>
      <ul>
        <li>Le script déclare <code>[CmdletBinding(SupportsShouldProcess)]</code> et un paramètre obligatoire <code>$CsvPath</code>.</li>
        <li>Pour chaque ligne du CSV (colonnes <code>Prenom,Nom,Service,Fonction,Site,Manager</code>), il construit <code>SamAccountName = "prenom.nom"</code> en minuscules et <code>UPN = "prenom.nom@aurora-sport.fr"</code>.</li>
        <li>Il place chaque compte activé dans son OU métier exacte : <code>OU=&lt;Service&gt;,OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local</code> et l'ajoute au groupe de sécurité correspondant (<code>GRP-Logistique</code>, <code>GRP-Billetterie</code>, <code>GRP-Boutique</code>).</li>
        <li>Il est <b>idempotent</b> : relancer le script deux fois de suite ne doit lever aucune erreur ni créer de doublon.</li>
        <li>Teste d'abord ton script à blanc avec <code>-WhatIf</code>, puis exécute-le réellement.</li>
      </ul>`,
    objectives: [
      {
        t: 'Écrire C:\\Scripts\\Import-AuroraArrivants.ps1 avec [CmdletBinding(SupportsShouldProcess)] et un paramètre obligatoire $CsvPath',
        c: (L, api) => {
          const txt = api.file(L, 'C:\\Scripts\\Import-AuroraArrivants.ps1') || '';
          return /SupportsShouldProcess/i.test(txt) && /param\s*\(/i.test(txt) && /\$CsvPath/i.test(txt);
        },
      },
      {
        t: 'Tester le script avec -WhatIf sans créer prématurément d\'objet (événement ShouldProcess / WhatIf déclenché)',
        c: (L, api) => L.ev.some((e,i) => e.k === 'whatif' && /Import-AuroraArrivants/i.test(e.cmd) && !L.ev.slice(0,i).some(x => x.k === 'ad-new-user')),
      },
      {
        t: 'Créer et activer les 4 arrivants (camille.rousseau, mehdi.ziani, clara.fontaine, baptiste.morel) dans leurs OU métiers respectives',
        c: (L, api) => {
          const expected = [
            ['camille.rousseau', 'Logistique', 'OU=Logistique,OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local'],
            ['mehdi.ziani', 'Billetterie', 'OU=Billetterie,OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local'],
            ['clara.fontaine', 'Boutique', 'OU=Boutique,OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local'],
            ['baptiste.morel', 'Logistique', 'OU=Logistique,OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local'],
          ];
          return expected.every(([sam, dept, ou]) => {
            const u = api.adUser(L, sam);
            return u && u.enabled && u.department === dept && u.dn.toLowerCase().endsWith(ou.toLowerCase());
          });
        },
      },
      {
        t: 'Renseigner l’UPN de connexion des quatre recrues sous la forme prenom.nom@aurora-sport.fr',
        c: (L, api) => ['camille.rousseau', 'mehdi.ziani', 'clara.fontaine', 'baptiste.morel'].every(sam =>
          api.adUser(L, sam)?.upn === sam + '@aurora-sport.fr'),
      },
      {
        t: 'Affecter chaque recrue à son groupe AD métier (GRP-Logistique, GRP-Billetterie, GRP-Boutique)',
        c: (L, api) =>
          api.adGroupHas(L, 'GRP-Logistique', 'camille.rousseau') &&
          api.adGroupHas(L, 'GRP-Logistique', 'baptiste.morel') &&
          api.adGroupHas(L, 'GRP-Billetterie', 'mehdi.ziani') &&
          api.adGroupHas(L, 'GRP-Boutique', 'clara.fontaine'),
      },
      {
        t: 'Garantir l\'idempotence : une seconde exécution du script sur le même CSV se termine sans erreur',
        c: (L, api) => {
          if (!api.exists(L, 'C:\\Scripts\\Import-AuroraArrivants.ps1') || !api.adUser(L, 'camille.rousseau')) return false;
          const L2 = api.cloneLab(L);
          const res = api.runPs(L2, 'C:\\Scripts\\Import-AuroraArrivants.ps1 -CsvPath C:\\Scripts\\arrivants-decembre.csv');
          return !res.err;
        },
      },
    ],
    hints: [
      'Utilise <code>Get-Content</code> sur <code>C:\\Scripts\\arrivants-decembre.csv</code> pour voir les colonnes exactes : <code>Prenom,Nom,Service,Fonction,Site,Manager</code>.',
      'Pour supporter <code>-WhatIf</code> dans ton script, entoure la création de <code>if ($PSCmdlet.ShouldProcess($upn, "New-ADUser")) { ... }</code> (ou propage <code>SupportsShouldProcess</code> aux cmdlets AD).',
      'Pour l\'idempotence, vérifie avant de créer : <code>$u = Get-ADUser -Filter "SamAccountName -eq \'$sam\'" -ErrorAction Stop</code>. Si <code>-not $u</code>, appelle <code>New-ADUser</code> avec <code>-Path "OU=$($r.Service),OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local" -Enabled $true</code>. Renseigne <code>-UserPrincipalName "$sam@aurora-sport.fr"</code>.',
      'Exécute le script avec <code>-WhatIf</code>, vérifie les cibles puis relance sans ce commutateur.',
    ],
    solution: SOL_3,
    solutionSteps: [
      'Avec Set-Content, créer <code>C:\\Scripts\\Import-AuroraArrivants.ps1</code> avec <code>[CmdletBinding(SupportsShouldProcess)]</code> et <code>param([Parameter(Mandatory)][string]$CsvPath)</code>.',
      'Boucler sur <code>Import-Csv $CsvPath</code>, tester l\'existence avec <code>Get-ADUser -Filter</code>, créer l\'utilisateur dans son OU métier et l\'ajouter à <code>GRP-&lt;Service&gt;</code>.',
      'Lancer une première fois avec <code>-WhatIf</code> puis exécuter réellement.',
    ],
    solve: L => runSolutionInLab(L, SOL_3),
  },

  // ------------------------------------------------------------------- Mission 4
  {
    id: 'powershell-4',
    n: 4,
    title: 'Module maison AuroraInfra et gestion d\'erreurs',
    level: 'Intermédiaire',
    mins: 22,
    routers: { 'ADM-QL01': {} },
    firstWindow: 't:ADM-QL01',
    brief: `<p>Sofiane et Léa copient-collent chacun leurs propres bouts de scripts de diagnostic serveur. Tu vas factoriser cet outillage dans un <b>vrai module PowerShell réutilisable</b> nommé <code>AuroraInfra</code> dans <code>C:\\Scripts\\Modules\\AuroraInfra\\</code> :</p>
      <ul>
        <li>Crée <code>AuroraInfra.psm1</code> exposant la fonction avancée <code>Test-AuroraServerHealth</code>.</li>
        <li><code>Test-AuroraServerHealth</code> accepte <code>-ComputerName</code> via le pipeline (<code>ValueFromPipeline</code>), valide le paramètre, et utilise <code>try / catch</code> avec <code>-ErrorAction Stop</code> pour ne jamais planter brutalement si un hôte est injoignable (retourne toujours un <code>[PSCustomObject]</code> avec au moins <code>ComputerName</code>, <code>Reachable</code>, <code>FreeDiskGB</code> et <code>Healthy</code>).</li>
        <li>Génère le manifeste <code>AuroraInfra.psd1</code> en version <code>1.2.0</code> exportant explicitement <code>Test-AuroraServerHealth</code>, puis importe le module.</li>
        <li>Exécute <code>"SRV-AD01","SRV-FILE01","SRV-APP01","SRV-NPS01" | Test-AuroraServerHealth</code> et exporte le résultat dans <code>C:\\Reports\\sante-modules.csv</code>.</li>
      </ul>`,
    objectives: [
      {
        t: 'Créer C:\\Scripts\\Modules\\AuroraInfra\\AuroraInfra.psm1 contenant la fonction avancée Test-AuroraServerHealth avec ValueFromPipeline et try/catch',
        c: (L, api) => {
          const txt = api.file(L, 'C:\\Scripts\\Modules\\AuroraInfra\\AuroraInfra.psm1') || '';
          return /function\s+Test-AuroraServerHealth/i.test(txt) && /ValueFromPipeline/i.test(txt) && /try\s*\{/i.test(txt) && /catch\s*/i.test(txt);
        },
      },
      {
        t: 'Créer un manifeste valide C:\\Scripts\\Modules\\AuroraInfra\\AuroraInfra.psd1 (Version 1.2.0, FunctionsToExport = Test-AuroraServerHealth)',
        c: (L, api) => {
          const txt = api.file(L, 'C:\\Scripts\\Modules\\AuroraInfra\\AuroraInfra.psd1');
          if (!txt) return false;
          const m = PW.parsePsDataText(txt);
          return m.ModuleVersion === '1.2.0' && (m.FunctionsToExport || []).includes('Test-AuroraServerHealth');
        },
      },
      {
        t: 'Importer le module AuroraInfra dans la session PowerShell et vérifier que Test-AuroraServerHealth accepte le pipeline',
        c: (L, api) => {
          if (!api.ev(L, 'import-module', e => /aurorainfra/i.test(e.name))) return false;
          const L2 = api.cloneLab(L);
          const r = api.runPs(L2, 'Import-Module AuroraInfra -Force; ("SRV-AD01" | Test-AuroraServerHealth).Reachable');
          return !r.err && /True/i.test(r.out);
        },
      },
      {
        t: 'Exporter le diagnostic des 4 serveurs Windows dans C:\\Reports\\sante-modules.csv (colonnes ComputerName, Reachable, FreeDiskGB, Healthy)',
        c: (L, api) => {
          const rows = api.csv(L, 'C:\\Reports\\sante-modules.csv');
          return rows.length === 4 && rows.every(r => r.ComputerName && r.Reachable === 'True' && Number(r.FreeDiskGB) > 0 && Object.prototype.hasOwnProperty.call(r, 'Healthy'));
        },
      },
    ],
    hints: [
      'Un module dans <code>C:\\Scripts\\Modules\\AuroraInfra\\</code> est automatiquement découvert par PowerShell car <code>C:\\Scripts\\Modules</code> figure dans <code>$env:PSModulePath</code>.',
      'Pour traiter chaque serveur reçu du pipeline dans une fonction avancée, place ta logique à l\'intérieur d\'un bloc <code>process { ... }</code> après <code>param([Parameter(Mandatory, ValueFromPipeline)][string]$ComputerName)</code>.',
      'Dans le bloc <code>try</code>, n\'oublie pas <code>-ErrorAction Stop</code> sur <code>Get-CimInstance</code> : sans lui, une erreur réseau reste non-terminante et n\'entre jamais dans <code>catch</code>.',
      'Crée le manifeste avec <code>New-ModuleManifest -Path C:\\Scripts\\Modules\\AuroraInfra\\AuroraInfra.psd1 -RootModule "AuroraInfra.psm1" -ModuleVersion "1.2.0" -FunctionsToExport @("Test-AuroraServerHealth")</code>.',
    ],
    solution: SOL_4,
    solutionSteps: [
      'Créer le dossier <code>C:\\Scripts\\Modules\\AuroraInfra</code> et le fichier <code>AuroraInfra.psm1</code> avec la fonction <code>Test-AuroraServerHealth</code> (bloc <code>process</code> + <code>try/catch</code>).',
      'Générer le manifeste <code>AuroraInfra.psd1</code> en version <code>1.2.0</code> avec <code>New-ModuleManifest</code>, puis le charger via <code>Import-Module AuroraInfra</code>.',
      'Envoyer les 4 noms de serveurs dans le pipeline vers <code>Test-AuroraServerHealth</code> et exporter <code>C:\\Reports\\sante-modules.csv</code>.',
    ],
    solve: L => runSolutionInLab(L, SOL_4),
  },

  // ------------------------------------------------------------------- Mission 5
  {
    id: 'powershell-5',
    n: 5,
    title: 'Zéro secret en clair, signature et JEA Helpdesk',
    level: 'Avancé',
    mins: 25,
    routers: { 'ADM-QL01': {} },
    firstWindow: 't:ADM-QL01',
    brief: `<p>Marion (RSSI) a repéré trois failles d'exploitation PowerShell lors d'une revue interne : une clé API en clair dans <code>C:\\Scripts\\Sync-LegacyErp.ps1</code>, l'absence d'obligation de signature sur ton profil, et le fait que Hugo et Léa demandent les droits Domain Admin juste pour déverrouiller des comptes sur <code>SRV-AD01</code>. Corrige les trois points :</p>
      <ol class="must">
        <li>Enregistre un coffre par défaut <code>AuroraVault</code> (module <code>Microsoft.PowerShell.SecretStore</code>), enregistre dans ce coffre le secret fictif <code>ErpApiKey</code> contenant <code>Ondalis-Prod-9f8e7d6c5b4a-SECRET!</code>, puis réécris <code>C:\\Scripts\\Sync-LegacyErp.ps1</code> pour qu'il lise la clé via <code>Get-Secret</code> (plus aucun secret en dur dans le fichier !).</li>
        <li>Signe <code>C:\\Scripts\\Sync-LegacyErp.ps1</code> avec le certificat CodeSigning valide de <code>Cert:\\CurrentUser\\My</code>, passe l'ExecutionPolicy <code>CurrentUser</code> en <code>AllSigned</code>, et exécute le script signé.</li>
        <li>Sur <code>SRV-AD01</code>, déploie un point de terminaison JEA nommé <code>AuroraHelpdesk</code> (<code>RestrictedRemoteServer</code>, <code>-RunAsVirtualAccount</code>, transcription dans <code>C:\\Logs\\JEA</code>) accordant à <code>AURORA\\GRP-JEA-Helpdesk</code> le rôle <code>Helpdesk</code> limité aux cmdlets <code>Get-ADUser</code>, <code>Unlock-ADAccount</code>, <code>Search-ADAccount</code>, <code>Get-Service</code> et <code>Restart-Service</code>.</li>
      </ol>`,
    objectives: [
      {
        t: 'Enregistrer le coffre par défaut AuroraVault et y stocker le secret ErpApiKey',
        c: (L, api) => {
          const v = api.vault(L, 'AuroraVault');
          const s = api.secret(L, 'ErpApiKey', 'AuroraVault');
          return !!(v && v.isDefault && s && s.value === 'Ondalis-Prod-9f8e7d6c5b4a-SECRET!');
        },
      },
      {
        t: 'Supprimer la clé en clair de C:\\Scripts\\Sync-LegacyErp.ps1 et utiliser Get-Secret',
        c: (L, api) => {
          const txt = api.file(L, 'C:\\Scripts\\Sync-LegacyErp.ps1') || '';
          return /Get-Secret/i.test(txt) && !txt.includes('Ondalis-Prod-9f8e7d6c5b4a-SECRET!');
        },
      },
      {
        t: 'Signer C:\\Scripts\\Sync-LegacyErp.ps1 (statut Valid) et activer la politique AllSigned sur CurrentUser',
        c: (L, api) => api.sig(L, 'C:\\Scripts\\Sync-LegacyErp.ps1').status === 'Valid' && api.execPolicy(L, 'ADM-QL01') === 'AllSigned',
      },
      {
        t: 'Enregistrer sur SRV-AD01 le point JEA AuroraHelpdesk (RestrictedRemoteServer + RunAsVirtualAccount + TranscriptDirectory)',
        c: (L, api) => {
          const ep = api.endpoint(L, 'AuroraHelpdesk', 'SRV-AD01');
          return !!(ep && ep.sessionType === 'RestrictedRemoteServer' && ep.runAsVirtualAccount && ep.transcripts);
        },
      },
      {
        t: 'Autoriser Léa (GRP-JEA-Helpdesk) à exécuter Unlock-ADAccount sur AuroraHelpdesk tout en lui interdisant Remove-ADUser',
        c: (L, api) => {
          const allowUnlock = api.jeaCheck(L, 'SRV-AD01', 'AuroraHelpdesk', 'lea.martin', 'Unlock-ADAccount');
          const denyRemove = api.jeaCheck(L, 'SRV-AD01', 'AuroraHelpdesk', 'lea.martin', 'Remove-ADUser');
          return allowUnlock.ok && !denyRemove.ok;
        },
      },
    ],
    hints: [
      'Attention : dans <code>Cert:\\CurrentUser\\My</code>, il y a deux certificats CodeSigning, dont un déjà expiré. Affiche <code>Subject,NotAfter</code> pour les distinguer, puis Filtre avec <code>Where-Object { $_.NotAfter -gt (Get-Date) }</code> avant d\'appeler <code>Set-AuthenticodeSignature</code>.',
      'Si tu modifies une seule ligne de <code>Sync-LegacyErp.ps1</code> <i>après</i> l\'avoir signé, son statut passe à <code>HashMismatch</code> et <code>AllSigned</code> bloquera son exécution. Signe toujours en dernier.',
      'Pour JEA sur <code>SRV-AD01</code>, utilise <code>Invoke-Command -ComputerName SRV-AD01 -ScriptBlock { ... }</code> (ou <code>Enter-PSSession SRV-AD01</code>). Crée d\'abord <code>Helpdesk.psrc</code> avec <code>New-PSRoleCapabilityFile</code>, puis <code>AuroraHelpdesk.pssc</code> avec <code>New-PSSessionConfigurationFile</code>.',
      'Dans <code>New-PSSessionConfigurationFile</code>, passe <code>-SessionType RestrictedRemoteServer -RunAsVirtualAccount -TranscriptDirectory C:\\Logs\\JEA -RoleDefinitions @{ "AURORA\\GRP-JEA-Helpdesk" = @{ RoleCapabilities = "Helpdesk" } }</code> puis appelle <code>Register-PSSessionConfiguration -Name AuroraHelpdesk -Path ... -Force</code>.',
    ],
    solution: SOL_5,
    solutionSteps: [
      'Créer le coffre par défaut <code>AuroraVault</code> et enregistrer <code>ErpApiKey</code> avec <code>Set-Secret</code>.',
      'Remplacer la clé en dur dans <code>C:\\Scripts\\Sync-LegacyErp.ps1</code> par <code>Get-Secret -Name ErpApiKey -Vault AuroraVault</code>, signer le script avec le certificat CodeSigning actif, puis passer <code>Set-ExecutionPolicy AllSigned -Scope CurrentUser</code>.',
      'Sur <code>SRV-AD01</code>, générer <code>Helpdesk.psrc</code> et <code>AuroraHelpdesk.pssc</code> (<code>RestrictedRemoteServer</code>, compte virtuel, transcription) puis enregistrer <code>AuroraHelpdesk</code>.',
    ],
    solve: L => runSolutionInLab(L, SOL_5),
  },

  // ------------------------------------------------------------------- Mission 6
  {
    id: 'powershell-6',
    n: 6,
    title: 'Hygiène Active Directory : quarantaine des comptes dormants',
    level: 'Avancé',
    mins: 20,
    routers: { 'ADM-QL01': {} },
    firstWindow: 't:ADM-QL01',
    setup: L => {
      const targets = new Set(['paul.mercier', 'romain.garcia', 'ext.ondalis.marc']);
      L.ad.protectedAccounts = L.ad.users.filter(u => !targets.has(u.sam))
        .map(({ sam, dn, enabled, description }) => ({ sam, dn, enabled, description }));
    },
    brief: `<p>Avant la synchronisation mensuelle des licences et la revue d'audit, Hélène (DRH) et Karim te demandent d'automatiser la mise en quarantaine des comptes Active Directory dormants depuis <b>plus de 90 jours</b>, en respectant des règles métier strictes pour ne casser aucune production :</p>
      <ul>
        <li>Cible uniquement les utilisateurs actuellement <b>activés</b> situés sous <code>OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local</code> et <code>OU=Prestataires,OU=Aurora,DC=aurora,DC=local</code> dont <code>LastLogonDate</code> est antérieure à <code>(Get-Date).AddDays(-90)</code>.</li>
        <li><b>Exclus impérativement</b> <code>OU=Comptes-Service</code> et <code>OU=Tier0</code> (toucher à <code>svc-legacy-erp</code> ou aux comptes admins est interdit).</li>
        <li>Avant toute modification, exporte la liste exacte des comptes ciblés dans <code>C:\\Reports\\ad-inactifs-90j.csv</code> (avec <code>Name</code>, <code>SamAccountName</code>, <code>Department</code>, <code>LastLogonDate</code>, <code>DistinguishedName</code>).</li>
        <li>Pour chacun de ces comptes dormants : consigne la date et l'ancienne OU dans <code>Description</code>, désactive le compte (<code>Disable-ADAccount</code>), et déplace-le dans <code>OU=Desactives,OU=Aurora,DC=aurora,DC=local</code> (<code>Move-ADObject</code>).</li>
      </ul>`,
    objectives: [
      {
        t: 'Exporter dans C:\\Reports\\ad-inactifs-90j.csv les 3 comptes dormants ciblés (paul.mercier, romain.garcia, ext.ondalis.marc)',
        c: (L, api) => {
          const rows = api.csv(L, 'C:\\Reports\\ad-inactifs-90j.csv');
          if (!rows.every(r => r.Name && r.LastLogonDate && /OU=(Utilisateurs|Prestataires),OU=Aurora/i.test(r.DistinguishedName) && 'Department' in r)) return false;
          const sams = rows.map(r => r.SamAccountName).sort();
          return sams.length === 3 && sams[0] === 'ext.ondalis.marc' && sams[1] === 'paul.mercier' && sams[2] === 'romain.garcia';
        },
      },
      {
        t: 'Désactiver paul.mercier, romain.garcia et ext.ondalis.marc et les déplacer dans OU=Desactives,OU=Aurora,DC=aurora,DC=local',
        c: (L, api) => ['paul.mercier', 'romain.garcia', 'ext.ondalis.marc'].every(sam => {
          const u = api.adUser(L, sam);
          return u && !u.enabled && /OU=Desactives,OU=Aurora,DC=aurora,DC=local$/i.test(u.dn);
        }),
      },
      {
        t: 'Documenter la mise en quarantaine dans l\'attribut Description des 3 comptes déplacés',
        c: (L, api) => ['paul.mercier', 'romain.garcia', 'ext.ondalis.marc'].every(sam => {
          const u = api.adUser(L, sam);
          return !!(u && /OU=(?:Utilisateurs|Prestataires),OU=Aurora/i.test(u.description) &&
            /(?:15[./-]12[./-]2026|2026-12-15)/.test(u.description));
        }),
      },
      {
        t: 'Après déplacement, préserver les OU, statuts et descriptions des comptes hors mandat, dont svc-legacy-erp',
        c: (L, api) => {
          return L.ad.users.some(u => /OU=Desactives,/i.test(u.dn) && !u.enabled && u.sam === 'paul.mercier') &&
            L.ad.protectedAccounts.every(before => {
              const u = api.adUser(L, before.sam);
              return u && u.dn === before.dn && u.enabled === before.enabled && u.description === before.description;
            });
        },
      },
    ],
    hints: [
      'Liste les OU avec Get-ADOrganizationalUnit -Filter *. En limitant tes requêtes <code>Get-ADUser</code> avec <code>-SearchBase "OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local"</code> puis <code>-SearchBase "OU=Prestataires,OU=Aurora,DC=aurora,DC=local"</code>, tu protèges structurellement <code>OU=Tier0</code> et <code>OU=Comptes-Service</code>.',
      'N\'oublie pas de demander <code>-Properties Department, LastLogonDate, Description</code> dans <code>Get-ADUser</code> : <code>LastLogonDate</code> n\'est pas chargée par défaut !',
      'Calcule ton seuil avec <code>$cutoff = (Get-Date).AddDays(-90)</code> et vérifie <code>$_.LastLogonDate -ne $null -and $_.LastLogonDate -lt $cutoff</code>.',
      'Exporte le CSV <b>avant</b> d\'appeler <code>Move-ADObject</code> afin que la colonne <code>DistinguishedName</code> du rapport conserve l\'OU d\'origine, ou mémorise l\'ancienne OU dans <code>Set-ADUser -Description</code> avant le déplacement.',
    ],
    solution: SOL_6,
    solutionSteps: [
      'Requêter les utilisateurs actifs de <code>OU=Utilisateurs</code> et <code>OU=Prestataires</code> avec <code>LastLogonDate &lt; (Get-Date).AddDays(-90)</code>.',
      'Exporter les 3 comptes identifiés (<code>paul.mercier</code>, <code>romain.garcia</code>, <code>ext.ondalis.marc</code>) dans <code>C:\\Reports\\ad-inactifs-90j.csv</code>.',
      'Mettre à jour leur <code>Description</code>, les désactiver avec <code>Disable-ADAccount</code> et les déplacer vers <code>OU=Desactives,OU=Aurora,DC=aurora,DC=local</code>.',
    ],
    solve: L => runSolutionInLab(L, SOL_6),
  },

  // ------------------------------------------------------------------- Mission 7
  {
    id: 'powershell-7',
    n: 7,
    title: 'Microsoft Graph SDK : licences Cloud et secrets d\'applications',
    level: 'Avancé',
    mins: 24,
    routers: { 'ADM-QL01': {} },
    firstWindow: 't:ADM-QL01',
    brief: `<p>Trois collaborateurs 100 % Cloud du nouveau pôle <b>Événementiel</b> (Inès Kader, Nicolas Ferrand et Zoé Martinez) n'ont toujours pas accès à Teams ni Exchange Online, et aucun groupe dynamique ne les regroupe. En parallèle, Karim veut un rapport sur les secrets d'applications Entra ID expirés ou proches de l'expiration :</p>
      <ul>
        <li>Connecte-toi à Microsoft Graph avec les portées (Scopes) strictement nécessaires : lecture/écriture utilisateurs et groupes, lecture organisation et applications.</li>
        <li>Identifie le <code>SkuId</code> de l'abonnement <code>SPE_E3</code> (Microsoft 365 E3) avec <code>Get-MgSubscribedSku</code>.</li>
        <li>Récupère via filtre OData serveur les utilisateurs du service <code>Événementiel</code>, corrige leur <code>UsageLocation</code> à <code>FR</code> lorsqu'il est vide, et attribue-leur la licence <code>SPE_E3</code> avec <code>Set-MgUserLicense</code>.</li>
        <li>Crée le groupe de sécurité dynamique <code>GRP-Evenementiel</code> (règle <code>user.department -eq "Événementiel"</code>, état <code>On</code>).</li>
        <li>Inspecte toutes les inscriptions d'applications avec <code>Get-MgApplication</code> et exporte dans <code>C:\\Reports\\entra-secrets-alerte.csv</code> celles dont un secret (<code>PasswordCredentials</code>) est déjà expiré ou expire dans moins de 30 jours (colonnes <code>AppName</code>, <code>AppId</code>, <code>SecretName</code>, <code>EndDateTime</code>).</li>
      </ul>`,
    objectives: [
      {
        t: 'Ouvrir une session Connect-MgGraph avec les Scopes requis (sans Directory.ReadWrite.All excessif si évitable)',
        c: L => L.graph.connected && ['User.ReadWrite.All','Group.ReadWrite.All','Organization.Read.All','Application.Read.All'].every(scope => L.graph.scopes.includes(scope)),
      },
      {
        t: 'Configurer UsageLocation = "FR" et attribuer la licence Microsoft 365 E3 (SPE_E3) aux 3 membres du service Événementiel',
        c: (L, api) => ['ines.kader@aurora-sport.fr', 'nicolas.ferrand@aurora-sport.fr', 'zoe.martinez@aurora-sport.fr'].every(upn => {
          const u = api.mgUser(L, upn);
          return u && u.usageLocation === 'FR' && (u.licenses || []).includes('SPE_E3');
        }),
      },
      {
        t: 'Créer le groupe dynamique GRP-Evenementiel capturant automatiquement les 3 comptes du pôle Événementiel',
        c: (L, api) => {
          const g = api.mgGroup(L, 'GRP-Evenementiel');
          return !!(g && g.securityEnabled && g.groupTypes.includes('DynamicMembership') && g.members.length === 3);
        },
      },
      {
        t: 'Activer le traitement de la règle dynamique qui sélectionne le service Événementiel par égalité',
        c: (L, api) => {
          const group = api.mgGroup(L, 'GRP-Evenementiel');
          return group?.processingState === 'On' &&
            /^\s*user\.department\s+-eq\s+"Événementiel"\s*$/i.test(group.membershipRule);
        },
      },
      {
        t: 'Exporter dans C:\\Reports\\entra-secrets-alerte.csv les 2 applications dont le secret est expiré ou expire sous 30 jours',
        c: (L, api) => {
          const rows = api.csv(L, 'C:\\Reports\\entra-secrets-alerte.csv');
          const names = rows.map(r => r.AppName);
          return rows.length === 2 && names.includes('Aurora-ERP-GraphReader') && names.includes('Aurora-Backup-Mailer');
        },
      },
    ],
    hints: [
      'Ouvre la session Graph avec <code>Connect-MgGraph -Scopes "User.ReadWrite.All","Group.ReadWrite.All","Organization.Read.All","Application.Read.All" -NoWelcome</code>.',
      'Attention au piège classique de Graph : <code>Get-MgUser</code> ne charge ni <code>UsageLocation</code> ni <code>AssignedLicenses</code> par défaut ! Passe <code>-All -Property Id,DisplayName,UserPrincipalName,Department,UsageLocation,AssignedLicenses</code>.',
      '<code>Set-MgUserLicense</code> exige un tableau de hashtables pour <code>-AddLicenses @(@{ SkuId = $skuE3 })</code> <b>et</b> le paramètre obligatoire <code>-RemoveLicenses @()</code> (même vide). Sans <code>UsageLocation = "FR"</code> préalable sur Inès et Zoé, Graph renvoie une erreur <code>400 BadRequest</code>.',
      'Pour le groupe, passe <code>-MembershipRule</code> avec la règle du service et <code>-MembershipRuleProcessingState On</code> pour activer son évaluation.',
      'Pour les secrets d\'applications : parcours <code>Get-MgApplication -All</code>, puis sa propriété <code>PasswordCredentials</code> en comparant <code>$s.EndDateTime -lt (Get-Date).AddDays(30)</code>.',
    ],
    solution: SOL_7,
    solutionSteps: [
      'Appeler <code>Connect-MgGraph</code> avec <code>User.ReadWrite.All</code>, <code>Group.ReadWrite.All</code>, <code>Organization.Read.All</code> et <code>Application.Read.All</code>.',
      'Récupérer le <code>SkuId</code> de <code>SPE_E3</code>, renseigner <code>UsageLocation = "FR"</code> sur les comptes du service <code>Événementiel</code> puis leur attribuer la licence via <code>Set-MgUserLicense</code>.',
      'Créer le groupe dynamique <code>GRP-Evenementiel</code> avec <code>New-MgGroup</code>.',
      'Filtrer les <code>PasswordCredentials</code> de <code>Get-MgApplication</code> expirant sous 30 jours et exporter <code>C:\\Reports\\entra-secrets-alerte.csv</code>.',
    ],
    solve: L => runSolutionInLab(L, SOL_7),
  },

  // ------------------------------------------------------------------- Mission 8 (Boss Final)
  {
    id: 'powershell-8',
    n: 8,
    title: 'Boss : l\'orchestrateur météo d\'infra de 06 h 30',
    level: 'Avancé',
    mins: 35,
    routers: { 'ADM-QL01': {} },
    firstWindow: 't:ADM-QL01',
    setup: (L) => {
      // Scénario Boss : politique AllSigned exigée par la RSSI + pannes matinales réalistes
      L.hosts['ADM-QL01'].executionPolicy.CurrentUser = 'AllSigned';
      const chloe = PW.q.adUser(L, 'chloe.marchand');
      if (chloe) chloe.lockedOut = true;
    },
    brief: `<p><b>Jour de match au stade d'Aurora</b> — 32 000 spectateurs attendus ce soir. Karim veut qu'à <b>06 h 30 chaque matin</b>, une tâche planifiée autonome remette d'aplomb les irritants connus et publie la « Météo Infrastructure » en HTML et sur le partage IT. Attention : la politique <code>AllSigned</code> est active sur <code>ADM-QL01</code> !</p>
      <ol class="must">
        <li>Écris le script d'orchestration <code>C:\\Scripts\\Invoke-AuroraMorningHealth.ps1</code> doté de <code>[CmdletBinding(SupportsShouldProcess)]</code>.</li>
        <li>Le script doit : déverrouiller les comptes collaborateurs AD bloqués (actuellement <code>thomas.dubois</code> et <code>chloe.marchand</code>, hors <code>OU=Tier0</code>), redémarrer tous les services Windows <code>Automatic</code> arrêtés sur les 4 serveurs Windows, et vérifier <code>WEB01</code> via SSH.</li>
        <li>Il doit interroger Active Directory, les 4 serveurs Windows, <code>WEB01</code> et Microsoft Graph (licences <code>SPE_E3</code>), puis générer deux livrables : un rapport HTML complet dans <code>C:\\Reports\\meteo-infra.html</code> (via <code>ConvertTo-Html</code>) et un export CSV consolidé sur le partage réseau <code>\\\\SRV-FILE01\\IT\\Rapports\\meteo-quotidienne.csv</code>.</li>
        <li>Signe numériquement <code>C:\\Scripts\\Invoke-AuroraMorningHealth.ps1</code> avec le certificat CodeSigning actif d'Aurora.</li>
        <li>Enregistre dans <code>\\Aurora\\</code> la tâche planifiée quotidienne <code>Aurora-MorningHealth</code> à <code>06:30</code> sous le compte <code>NT AUTHORITY\\SYSTEM</code> lançant <code>pwsh.exe -NoProfile -NonInteractive -File C:\\Scripts\\Invoke-AuroraMorningHealth.ps1</code>, puis déclenche-la immédiatement avec <code>Start-ScheduledTask</code> pour valider la chaîne de bout en bout.</li>
        <li>Archive TaskName, LastRunTime et LastTaskResult dans <code>C:\\Reports\\execution.csv</code> avec Get-ScheduledTaskInfo.</li>
      </ol>`,
    objectives: [
      {
        t: 'Archiver le dernier résultat de la tâche dans C:\\Reports\\execution.csv',
        c: (L, api) => api.csv(L, 'C:\\Reports\\execution.csv').some(r => r.TaskName === 'Aurora-MorningHealth' && r.LastRunTime && r.LastTaskResult === '0'),
      },
      {
        t: 'Écrire et signer numériquement C:\\Scripts\\Invoke-AuroraMorningHealth.ps1 (SupportsShouldProcess + signature Valid sous AllSigned)',
        c: (L, api) => {
          const txt = api.file(L, 'C:\\Scripts\\Invoke-AuroraMorningHealth.ps1') || '';
          return /SupportsShouldProcess/i.test(txt) && api.sig(L, 'C:\\Scripts\\Invoke-AuroraMorningHealth.ps1').status === 'Valid';
        },
      },
      {
        t: 'Remédier automatiquement aux pannes : thomas.dubois et chloe.marchand déverrouillés, AuroraSyncAgent et AuroraErpBridge en état Running',
        c: (L, api) => {
          const t = api.adUser(L, 'thomas.dubois'), c = api.adUser(L, 'chloe.marchand');
          const s1 = L.hosts['SRV-FILE01'].services.find(s => s.Name === 'AuroraSyncAgent');
          const s2 = L.hosts['SRV-APP01'].services.find(s => s.Name === 'AuroraErpBridge');
          return !!(t && !t.lockedOut && c && !c.lockedOut && s1 && s1.Status === 'Running' && s2 && s2.Status === 'Running');
        },
      },
      {
        t: 'Générer le rapport HTML C:\\Reports\\meteo-infra.html contenant une table HTML couvrant les serveurs Windows, WEB01, AD et Entra ID',
        c: (L, api) => {
          const html = api.file(L, 'C:\\Reports\\meteo-infra.html') || '';
          return /<table/i.test(html) && /SRV-AD01/i.test(html) && /SRV-FILE01/i.test(html) && /WEB01/i.test(html) && /(Entra|SPE_E3)/i.test(html);
        },
      },
      {
        t: 'Publier le rapport CSV consolidé sur le partage réseau \\\\SRV-FILE01\\IT\\Rapports\\meteo-quotidienne.csv',
        c: (L, api) => {
          const rows = api.csv(L, 'C:\\Shares\\IT\\Rapports\\meteo-quotidienne.csv', 'SRV-FILE01');
          return ['SRV-AD01','SRV-APP01','SRV-FILE01','SRV-NPS01','WEB01','Active Directory','Entra'].every(name =>
            rows.some(row => String(row.Composant).includes(name) && row.Etat && row.Detail));
        },
      },
      {
        t: 'Enregistrer la tâche quotidienne \\Aurora\\Aurora-MorningHealth à 06:30 (SYSTEM, pwsh.exe) et l\'exécuter avec succès (LastTaskResult = 0)',
        c: (L, api) => {
          const task = api.task(L, 'Aurora-MorningHealth', 'ADM-QL01');
          return !!(task && task.TaskPath === '\\Aurora\\' && task.Trigger.Frequency === 'Daily' && task.Trigger.At === '06:30' &&
                    /SYSTEM/i.test(task.Principal.UserId) && /pwsh/i.test(task.Execute) && /Invoke-AuroraMorningHealth\.ps1/i.test(task.Arguments) &&
                    task.LastRunTime && task.LastTaskResult === 0);
        },
      },
    ],
    hints: [
      'La politique <code>AllSigned</code> est déjà active au lancement de cette mission : tant que <code>Invoke-AuroraMorningHealth.ps1</code> n\'est pas signé avec le certificat CodeSigning valide (<code>NotAfter -gt (Get-Date)</code>), ni toi ni <code>Start-ScheduledTask</code> ne pourrez l\'exécuter.',
      'Dans ton script, connecte Microsoft Graph si nécessaire : <code>if (-not (Get-MgContext)) { Connect-MgGraph -Scopes "User.Read.All","Organization.Read.All" -NoWelcome | Out-Null }</code>.',
      'Le partage UNC <code>\\\\SRV-FILE01\\IT\\Rapports\\meteo-quotidienne.csv</code> est directement accessible par <code>Export-Csv</code> depuis <code>ADM-QL01</code>. Relis le HTML avec Get-Content.',
      'Pour la tâche planifiée : combine <code>New-ScheduledTaskAction -Execute "pwsh.exe" -Argument "-NoProfile -NonInteractive -File C:\\Scripts\\Invoke-AuroraMorningHealth.ps1"</code>, <code>New-ScheduledTaskTrigger -Daily -At "06:30"</code>, <code>New-ScheduledTaskPrincipal -UserId "NT AUTHORITY\\SYSTEM" -LogonType ServiceAccount -RunLevel Highest</code>, puis <code>Register-ScheduledTask</code> et <code>Start-ScheduledTask -TaskName "Aurora-MorningHealth"</code>.',
    ],
    solution: SOL_8,
    solutionSteps: [
      'Écrire <code>C:\\Scripts\\Invoke-AuroraMorningHealth.ps1</code> (déverrouillage AD, relance des services Windows tombés, collecte CIM + SSH WEB01 + AD + Graph, exports CSV sur <code>\\\\SRV-FILE01\\IT\\Rapports\\meteo-quotidienne.csv</code> et HTML dans <code>C:\\Reports\\meteo-infra.html</code>).',
      'Signer le script avec le certificat CodeSigning actif via <code>Set-AuthenticodeSignature</code>.',
      'Enregistrer la tâche quotidienne <code>\\Aurora\\Aurora-MorningHealth</code> à <code>06:30</code> sous <code>NT AUTHORITY\\SYSTEM</code> et la déclencher via <code>Start-ScheduledTask</code>.',
    ],
    solve: L => runSolutionInLab(L, SOL_8),
  },
];

PW.LABS = G.LABS;
})(typeof window !== 'undefined' ? window : globalThis);

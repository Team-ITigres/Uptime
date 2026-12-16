(function (G) {
  'use strict';
  const A = G.AurAD;
  const manual = {
    ActiveDirectory: {
      'Get-ADDomain': 'Get-ADDomain',
      'Get-ADForest': 'Get-ADForest',
      'Get-ADDomainController': 'Get-ADDomainController -Filter *',
      'Get-ADUser': 'Get-ADUser -Filter * | Where-Object Department -eq Boutique',
      'Get-ADComputer': 'Get-ADComputer -Filter * | Select-Object Name,DNSHostName',
      'Get-ADGroup': 'Get-ADGroup -Filter *',
      'Get-ADGroupMember': 'Get-ADGroupMember -Identity "Domain Admins" -Recursive',
      'Get-ADPrincipalGroupMembership': 'Get-ADPrincipalGroupMembership -Identity lea',
      'Add-ADGroupMember': 'Add-ADGroupMember -Identity Reset-Boutique -Members Support',
      'Remove-ADGroupMember':
        'Remove-ADGroupMember "Domain Admins" -Members Support -Confirm:$false',
      'Disable-ADAccount': 'Disable-ADAccount -Identity ondalis',
      'Enable-ADAccount': 'Enable-ADAccount -Identity ondalis',
      'Get-ADOrganizationalUnit': 'Get-ADOrganizationalUnit -Filter *',
    },
    GroupPolicy: {
      'Get-GPO': 'Get-GPO -All',
      'Get-GPPermission': 'Get-GPPermission -Name GPO-DC -All',
      'Set-GPPermission':
        'Set-GPPermission -Name GPO-DC -TargetName Support -TargetType Group -PermissionLevel GpoRead -Replace',
      'Get-GPInheritance': 'Get-GPInheritance -Target "OU=Pilote,DC=aurora,DC=local"',
      'New-GPLink':
        'New-GPLink -Name Windows-LAPS -Target "OU=Pilote,DC=aurora,DC=local"',
      'Remove-GPLink':
        'Remove-GPLink -Name Windows-LAPS -Target "OU=Pilote,DC=aurora,DC=local" -Confirm:$false',
    },
    Aurora: {
      'Get-AuroraControl': 'Get-AuroraControl | Where-Object Effective -eq $false',
      'Set-AuroraControl': 'Set-AuroraControl -Name logon -Value PAW',
      'Get-AuroraPath': 'Get-AuroraPath | Group-Object Source',
      'Get-AuroraHealth': 'Get-AuroraHealth | Format-List',
      'Get-AuroraEvent': 'Get-AuroraEvent | Sort-Object Sequence -Descending',
      'Get-AuroraAuth':
        'Get-AuroraAuth | Where-Object Event -eq 4776 | Group-Object Site',
      'Get-AuroraStaff': 'Get-AuroraStaff | Group-Object Department',
    },
    PowerShell: {
      quser: 'quser /server:PC-LEA',
      logoff: 'logoff 3 /server:PC-LEA',
      dsacls: 'dsacls "CN=Ops-T0,OU=Groupes,DC=aurora,DC=local"',
      'Get-Command': 'Get-Command -Module GroupPolicy',
      'Get-Help': 'Get-Help Get-ADUser -Examples',
      'Import-Module': 'Import-Module ActiveDirectory',
      'Get-Module': 'Get-Module',
      'Where-Object': 'Get-ADUser -Filter * | Where-Object Enabled -eq $true',
      'Select-Object': 'Get-AuroraAuth | Select-Object -First 5',
      'Sort-Object': 'Get-AuroraAuth | Sort-Object Time -Descending',
      'Group-Object': 'Get-AuroraAuth | Group-Object Event',
      'Measure-Object': 'Get-ADUser -Filter * | Measure-Object',
      'Format-Table': 'Get-ADComputer -Filter * | Format-Table Name,DNSHostName',
      'Format-List': 'Get-ADDomain | Format-List',
      'Get-Content': 'Get-Content rapport.txt',
      'Get-ChildItem': 'Get-ChildItem',
      'Set-Location': 'Set-Location ~',
      'Get-Location': 'Get-Location',
      'Clear-Host': 'Clear-Host',
    },
  };

  Object.assign(manual.ActiveDirectory, {
    'Get-ADObject': 'Get-ADObject -Filter * -SearchBase "OU=Pilote,DC=aurora,DC=local"',
    'Get-ADRootDSE': 'Get-ADRootDSE',
    'Get-ADDefaultDomainPasswordPolicy': 'Get-ADDefaultDomainPasswordPolicy',
    'Get-ADReplicationPartnerMetadata':
      'Get-ADReplicationPartnerMetadata -Target SRV-AD01',
    'Get-ADReplicationFailure': 'Get-ADReplicationFailure -Target SRV-AD02',
    'Get-ADReplicationSite': 'Get-ADReplicationSite -Filter *',
    'Get-ADReplicationSubnet': 'Get-ADReplicationSubnet -Filter *',
    'Get-ADTrust': 'Get-ADTrust -Filter *',
    'Get-ADServiceAccount': 'Get-ADServiceAccount -Filter *',
    'Get-ADAccountAuthorizationGroup': 'Get-ADAccountAuthorizationGroup -Identity lea',
    'Get-ADUserResultantPasswordPolicy':
      'Get-ADUserResultantPasswordPolicy -Identity adm-ql01',
    'Get-ADFineGrainedPasswordPolicy': 'Get-ADFineGrainedPasswordPolicy -Filter *',
    'Search-ADAccount': 'Search-ADAccount -AccountDisabled -UsersOnly',
    'Unlock-ADAccount': 'Unlock-ADAccount -Identity u1117 -WhatIf',
    'New-ADUser':
      'New-ADUser -Name recette -DisplayName "Compte de recette" -Path "OU=Personnel,DC=aurora,DC=local" -PassThru',
    'New-ADGroup': 'New-ADGroup -Name Pilotes -GroupScope Global -GroupCategory Security',
    'New-ADOrganizationalUnit':
      'New-ADOrganizationalUnit -Name Recette -Path "DC=aurora,DC=local"',
    'Set-ADUser': 'Set-ADUser -Identity thomas -Office Siège -Description Commerce',
    'Set-ADComputer': 'Set-ADComputer -Identity SRV-VENTE01 -TrustedForDelegation $false',
    'Set-ADGroup': 'Set-ADGroup -Identity Support -Description "Assistance locale"',
    'Set-ADAccountControl':
      'Set-ADAccountControl -Identity ondalis -AccountNotDelegated $true',
    'Set-ADOrganizationalUnit':
      'Set-ADOrganizationalUnit -Identity "OU=Postes,DC=aurora,DC=local" -Description "Postes du siège"',
    'Move-ADObject':
      'Move-ADObject -Identity "CN=PC-LEA,OU=Postes,DC=aurora,DC=local" -TargetPath "OU=Pilote,DC=aurora,DC=local" -WhatIf',
  });
  Object.assign(manual.GroupPolicy, {
    'New-GPO': 'New-GPO -Name Recette -Comment "Essai de stratégie"',
    'Set-GPLink':
      'Set-GPLink -Name GPO-DC -Target "OU=Contrôleurs,DC=aurora,DC=local" -Enforced Yes',
    'Set-GPInheritance':
      'Set-GPInheritance -Target "OU=Postes,DC=aurora,DC=local" -IsBlocked Yes',
    'Get-GPRegistryValue':
      'Get-GPRegistryValue -Name GPO-DC -Key "HKLM\\Software\\Policies\\Aurora"',
    'Set-GPRegistryValue':
      'Set-GPRegistryValue -Name GPO-DC -Key "HKLM\\Software\\Policies\\Aurora" -ValueName Audit -Type DWord -Value 1',
    'Remove-GPRegistryValue':
      'Remove-GPRegistryValue -Name GPO-DC -Key "HKLM\\Software\\Policies\\Aurora" -ValueName Audit',
    'Get-GPOReport': 'Get-GPOReport -Name GPO-DC -ReportType Xml -Path controle.xml',
    'Get-GPResultantSetOfPolicy':
      'Get-GPResultantSetOfPolicy -Computer PC-TEST -ReportType Html -Path pilote.html',
    'Backup-GPO': 'Backup-GPO -Name GPO-DC -Path . -Comment "Avant recette"',
    'Restore-GPO': 'Restore-GPO -Name GPO-DC -Path . -WhatIf',
    'Invoke-GPUpdate': 'Invoke-GPUpdate -Computer PC-TEST -RandomDelayInMinutes 0',
  });
  manual.LAPS = {
    'Update-LapsADSchema': 'Update-LapsADSchema -WhatIf',
    'Set-LapsADComputerSelfPermission':
      'Set-LapsADComputerSelfPermission -Identity Pilote',
    'Set-LapsADReadPasswordPermission':
      'Set-LapsADReadPasswordPermission -Identity Pilote -AllowedPrincipals "AURORA\\Ops-T2"',
    'Set-LapsADResetPasswordPermission':
      'Set-LapsADResetPasswordPermission -Identity Pilote -AllowedPrincipals "AURORA\\Ops-T2"',
    'Find-LapsADExtendedRights': 'Find-LapsADExtendedRights -Identity Pilote',
    'Get-LapsADPassword': 'Get-LapsADPassword -Identity PC-TEST',
    'Set-LapsADPasswordExpirationTime':
      'Set-LapsADPasswordExpirationTime -Identity PC-TEST -WhatIf',
  };
  manual.DnsServer = {
    'Get-DnsServerZone': 'Get-DnsServerZone -Name aurora.local',
    'Get-DnsServerResourceRecord':
      'Get-DnsServerResourceRecord -ZoneName aurora.local -RRType A',
    'Get-DnsServerForwarder': 'Get-DnsServerForwarder -ComputerName SRV-AD01',
    'Get-DnsServerZoneAging': 'Get-DnsServerZoneAging -Name aurora.local',
    'Get-DnsServerScavenging': 'Get-DnsServerScavenging',
    'Get-DnsServerDiagnostics': 'Get-DnsServerDiagnostics',
    'Get-DnsServerStatistics': 'Get-DnsServerStatistics',
    'Add-DnsServerResourceRecordA':
      'Add-DnsServerResourceRecordA -ZoneName aurora.local -Name pilote -IPv4Address 10.20.10.44',
    'Add-DnsServerResourceRecordCName':
      'Add-DnsServerResourceRecordCName -ZoneName aurora.local -Name vente -HostNameAlias SRV-VENTE01.aurora.local',
    'Remove-DnsServerResourceRecord':
      'Remove-DnsServerResourceRecord -ZoneName aurora.local -Name pilote -RRType A -WhatIf',
  };
  manual.DnsClient = { 'Resolve-DnsName': 'Resolve-DnsName SRV-AD01.aurora.local' };
  Object.assign(manual.PowerShell, {
    'Export-Csv':
      'Get-ADUser -Filter * | Select-Object Name,Enabled | Export-Csv -Path comptes.csv -NoTypeInformation',
    'Import-Csv': 'Import-Csv comptes.csv | Where-Object Enabled -eq True',
    'ConvertTo-Csv': 'Get-ADComputer -Filter * | ConvertTo-Csv -NoTypeInformation',
    'Out-File': 'Get-AuroraHealth | Out-File -FilePath bilan.txt',
    'Test-Path': 'Test-Path comptes.csv',
    'Get-WinEvent': "Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4776} -MaxEvents 20",
  });
  // ---------------------------------------------------------------------------
  // Vraies cmdlets et outils Windows qui pilotent les contrôles du laboratoire.
  // Chaque commande agit sur l'état partagé avec la console (L.v, L.real) ;
  // l'état dérivé reste cohérent quand la console change un contrôle.
  // ---------------------------------------------------------------------------
  const templateDn =
    'CN=Aurora-NPS,CN=Certificate Templates,CN=Public Key Services,CN=Services,CN=Configuration,' +
    A.dn;
  const firewallStore = 'aurora.local\\Aurora-firewall';
  const archivePath = '\\\\SRV-FICHIERS01\\Archives-WEF';
  const firewallRules = [
    ['VENTE-HTTPS', 'Vente - HTTPS (TCP 443)', 'TCP', '443', '10.20.20.0/24'],
    ['VENTE-CLOTURE', 'Vente - Clôture SMB (TCP 445)', 'TCP', '445', '10.20.0.13'],
    ['VENTE-WINRM', 'Vente - Gestion WinRM (TCP 5985)', 'TCP', '5985', '10.20.0.12'],
  ];
  const subcategories = {
    'security group management': 'Gestion des groupes de sécurité',
    'gestion des groupes de sécurité': 'Gestion des groupes de sécurité',
    '{0cce9237-69ae-11d9-bed3-505054503030}': 'Gestion des groupes de sécurité',
    'directory service changes': 'Modification du service d’annuaire',
    'modification du service d’annuaire': 'Modification du service d’annuaire',
    "modification du service d'annuaire": 'Modification du service d’annuaire',
    '{0cce923c-69ae-11d9-bed3-505054503030}': 'Modification du service d’annuaire',
  };
  manual.ActiveDirectory = Object.assign(manual.ActiveDirectory, {
    'New-ADAuthenticationPolicy':
      "New-ADAuthenticationPolicy -Name T0-PAW -UserTGTLifetimeMins 240 -UserAllowedToAuthenticateFrom 'O:SYG:SYD:(XA;OICI;CR;;;WD;(@USER.ad://ext/AuthenticationSilo == \"T0-PAW\"))' -Enforce",
    'Get-ADAuthenticationPolicy': 'Get-ADAuthenticationPolicy -Filter *',
    'New-ADAuthenticationPolicySilo':
      'New-ADAuthenticationPolicySilo -Name T0-PAW -UserAuthenticationPolicy T0-PAW -ComputerAuthenticationPolicy T0-PAW -ServiceAuthenticationPolicy T0-PAW -Enforce',
    'Get-ADAuthenticationPolicySilo': 'Get-ADAuthenticationPolicySilo -Filter *',
    'Grant-ADAuthenticationPolicySiloAccess':
      'Grant-ADAuthenticationPolicySiloAccess -Identity T0-PAW -Account adm-ql01',
    'Set-ADObject':
      "Set-ADObject -Identity '" + templateDn + "' -Replace @{'msPKI-Certificate-Name-Flag'=402653184}",
    'Test-ADServiceAccount':
      'Invoke-Command -ComputerName SRV-SYNC01 -ScriptBlock { Test-ADServiceAccount -Identity provAgentgMSA }',
  });
  manual.NetSecurity = {
    'Get-NetFirewallProfile':
      "Get-NetFirewallProfile -PolicyStore 'aurora.local\\Aurora-firewall' -Profile Domain",
    'Set-NetFirewallProfile':
      "Set-NetFirewallProfile -PolicyStore 'aurora.local\\Aurora-firewall' -Profile Domain -Enabled True -DefaultInboundAction Block",
    'Get-NetFirewallRule':
      "Get-NetFirewallRule -PolicyStore 'aurora.local\\Aurora-firewall' -DisplayGroup 'Vente Aurora'",
    'Enable-NetFirewallRule':
      "Enable-NetFirewallRule -PolicyStore 'aurora.local\\Aurora-firewall' -DisplayGroup 'Vente Aurora'",
    'Disable-NetFirewallRule':
      "Disable-NetFirewallRule -PolicyStore 'aurora.local\\Aurora-firewall' -DisplayGroup 'Vente Aurora'",
  };
  manual.ScheduledTasks = {
    'Get-ScheduledTask': 'Get-ScheduledTask -CimSession SRV-VENTE01 -TaskName Cloture-Vente',
    'New-ScheduledTaskPrincipal':
      "$p = New-ScheduledTaskPrincipal -UserId 'AURORA\\gmsa-vente$' -LogonType Password",
    'Set-ScheduledTask':
      'Set-ScheduledTask -CimSession SRV-VENTE01 -TaskName Cloture-Vente -Principal $p',
  };
  manual.ConfigurationManager = {
    'Get-CMCollectionMember': "Get-CMCollectionMember -CollectionName 'Serveurs Tier 1'",
    'Remove-CMDeviceCollectionDirectMembershipRule':
      "Remove-CMDeviceCollectionDirectMembershipRule -CollectionName 'Serveurs Tier 1' -ResourceName SRV-SYNC01 -Force",
  };
  manual.Remoting = {
    'Invoke-Command':
      "Invoke-Command -ComputerName SRV-SYNC01 -ScriptBlock { Get-LocalGroupMember -Group Administrateurs }",
    'Get-LocalGroupMember':
      'Invoke-Command -ComputerName SRV-SYNC01 -ScriptBlock { Get-LocalGroupMember -Group Administrateurs }',
    'Remove-LocalGroupMember':
      "Invoke-Command -ComputerName SRV-SYNC01 -ScriptBlock { Remove-LocalGroupMember -Group Administrateurs -Member 'AURORA\\Ops-T1' }",
    'Get-ItemProperty':
      "Invoke-Command -ComputerName PC-TEST -ScriptBlock { Get-ItemProperty -Path 'HKLM:\\SOFTWARE\\Aurora\\Vente' }",
    'Set-ItemProperty':
      "Invoke-Command -ComputerName PC-TEST -ScriptBlock { Set-ItemProperty -Path 'HKLM:\\SOFTWARE\\Aurora\\Vente' -Name Serveur -Value srv-vente01.aurora.local }",
    auditpol:
      'Invoke-Command -ComputerName SRV-AD01,SRV-AD02 -ScriptBlock { auditpol /get /subcategory:"Security Group Management" }',
  };
  Object.assign(manual.PowerShell, {
    wecutil: 'wecutil gs DC-Securite',
    icacls: 'icacls \\\\SRV-FICHIERS01\\Archives-WEF',
  });
  const realNames = new Set(
    [
      'NetSecurity',
      'ScheduledTasks',
      'ConfigurationManager',
      'Remoting',
    ].flatMap((m) => Object.keys(manual[m])).concat([
      'New-ADAuthenticationPolicy',
      'Get-ADAuthenticationPolicy',
      'New-ADAuthenticationPolicySilo',
      'Get-ADAuthenticationPolicySilo',
      'Grant-ADAuthenticationPolicySiloAccess',
      'Set-ADObject',
      'Test-ADServiceAccount',
      'wecutil',
      'icacls',
    ]),
  );
  const real = (L) => A.realState(L);
  const hostName = (x) =>
    A.hosts.find(([h]) => same(h, String(x || '').replace(/\.aurora\.local$/i, '')))?.[0];
  const stripDomain = (x) => String(x || '').replace(/^AURORA\\/i, '');
  function siloReady(L) {
    const R = real(L);
    return Object.values(R.silos).some((s) => {
      const pol = R.policies[s.user];
      return (
        s.enforce &&
        pol?.enforce &&
        /AuthenticationSilo/i.test(pol.from || '') &&
        pol.from.toLowerCase().includes(lower(s.name)) &&
        ['adm-ql01', 'PAW-01'].every(
          (a) => s.access.includes(a) && R.assigned[a] === s.name,
        )
      );
    });
  }
  function settle(L) {
    if (siloReady(L) && L.v.logon !== 'PAW') A.set(L, 'logon', 'PAW');
  }
  function firewallProfile(L) {
    const v = L.v.firewall;
    return {
      Name: 'Domain',
      Enabled: v === 'Off' ? 'False' : 'True',
      DefaultInboundAction: v === 'Off' ? 'NotConfigured' : 'Block',
      DefaultOutboundAction: v === 'Off' ? 'NotConfigured' : 'Allow',
      LogBlocked: v === 'Off' ? 'NotConfigured' : 'True',
      PolicyStoreSourceType: 'GroupPolicy',
    };
  }
  const rulesOn = (L) => L.v.firewall === 'Metier' || real(L).fwRules;
  function remoteCommand(S, n, p, pos) {
    const L = S.L,
      host = S.host || 'PAW-01';
    switch (n) {
      case 'Get-LocalGroupMember':
      case 'Remove-LocalGroupMember': {
        const group = p.group || p.name || pos[0];
        if (!/^(administrators|administrateurs)$/i.test(group || ''))
          fail("Group " + group + " was not found.");
        const rows = [
          { ObjectClass: 'Groupe', Name: 'AURORA\\Domain Admins', PrincipalSource: 'ActiveDirectory' },
          { ObjectClass: 'Utilisateur', Name: host + '\\Administrateur', PrincipalSource: 'Local' },
        ];
        const shared = host === 'SRV-SYNC01' && L.v.agent === 'Shared';
        if (shared || (host === 'SRV-VENTE01'))
          rows.push({ ObjectClass: 'Groupe', Name: 'AURORA\\Ops-T1', PrincipalSource: 'ActiveDirectory' });
        if (n === 'Get-LocalGroupMember') return rows;
        const member = stripDomain(p.member || pos[1]);
        if (!rows.some((r) => same(stripDomain(r.Name), member)))
          fail('Member ' + (p.member || pos[1]) + ' was not found in group ' + group + '.');
        if (host !== 'SRV-SYNC01' || !same(member, 'Ops-T1'))
          fail('Garde-fou du labo : seul le retrait de AURORA\\Ops-T1 sur SRV-SYNC01 est simulé.');
        A.set(L, 'agent', 'Isolated');
        return [];
      }
      case 'Get-ItemProperty':
      case 'Set-ItemProperty': {
        const key = p.path || pos[0];
        if (!/^HKLM:\\SOFTWARE\\Aurora\\Vente\\?$/i.test(key || ''))
          fail("Cannot find path '" + key + "' because it does not exist.");
        if (host !== 'PC-TEST' && host !== 'CAISSE-01')
          fail("Cannot find path '" + key + "' because it does not exist.");
        const ip = A.dnsRows(L, 'SRV-VENTE01', 'A')[0]?.RecordData || '10.20.10.17';
        const current =
          host === 'CAISSE-01' ? ip : L.v.dns === 'FQDN' ? 'srv-vente01.aurora.local' : ip;
        if (n === 'Get-ItemProperty')
          return [{ Serveur: current, Port: 443, PSPath: 'Microsoft.PowerShell.Core\\Registry::HKEY_LOCAL_MACHINE\\SOFTWARE\\Aurora\\Vente', PSComputerName: host }];
        if (!same(p.name || pos[1], 'Serveur')) fail('Property ' + (p.name || pos[1]) + ' does not exist at path ' + key + '.');
        const value = p.value ?? pos[2];
        if (host !== 'PC-TEST')
          fail('Garde-fou du labo : CAISSE-01 reste sous exception, ne modifie que PC-TEST.');
        if (/^srv-vente01\.aurora\.local$/i.test(value || '')) A.set(L, 'dns', 'FQDN');
        else if (value === ip) A.set(L, 'dns', 'IP');
        else fail('Le client de vente ne joint aucun service à cette adresse.');
        return [];
      }
      case 'Test-ADServiceAccount': {
        const id = lower(p.identity || pos[0]);
        const ok =
          (id === 'provagentgmsa' && host === 'SRV-SYNC01') ||
          (id === 'gmsa-vente' && host === 'SRV-VENTE01');
        if (!['provagentgmsa', 'gmsa-vente'].includes(id))
          fail("Cannot find an object with identity: '" + (p.identity || pos[0]) + "' under: '" + A.dn + "'.");
        if (ok && id === 'provagentgmsa') A.set(L, 'identity', 'Managed');
        return [ok ? 'True' : 'False'];
      }
      case 'auditpol': {
        if (!['SRV-AD01', 'SRV-AD02'].includes(host))
          fail('Garde-fou du labo : la stratégie d’audit est vérifiée sur SRV-AD01 et SRV-AD02.');
        const verb = lower(pos[0] || '');
        const sub = pos.find((x) => /^\/subcategory:/i.test(x));
        const label = sub && subcategories[lower(sub.slice(13))];
        const R = real(L);
        const done = (R.audit[host] ??= L.v.audit === 'Both' ? Object.values(subcategories) : []);
        if (verb === '/get') {
          const names = label ? [label] : [...new Set(Object.values(subcategories))];
          const category = (x) => (/groupes/.test(x) ? 'Gestion des comptes' : 'Accès DS');
          return [
            'Stratégie d’audit système',
            'Catégorie/Sous-catégorie                  Paramètre',
            ...names.flatMap((x) => [
              category(x),
              '  ' + x.padEnd(40) + (L.v.audit === 'Both' || done.includes(x) ? 'Succès' : 'Pas d’audit'),
            ]),
          ];
        }
        if (verb !== '/set' || !label) fail('Syntaxe : auditpol /set /subcategory:"<nom>" /success:enable');
        if (!pos.some((x) => /^\/success:enable$/i.test(x)))
          fail('Le laboratoire attend /success:enable pour cette sous-catégorie.');
        if (!done.includes(label)) done.push(label);
        const all = ['SRV-AD01', 'SRV-AD02'].every((dc) =>
          new Set((R.audit[dc] || []).filter((x) => x)).size >= 2,
        );
        if (all) A.set(L, 'audit', 'Both');
        return ['La commande a été exécutée correctement.'];
      }
    }
    fail("The term '" + n + "' is not recognized as a name of a cmdlet, function, script file, or executable program.");
  }
  const realSignature = {
    'Invoke-Command': 'ComputerName ScriptBlock Credential',
    'Get-LocalGroupMember': 'Group Name Member',
    'Remove-LocalGroupMember': 'Group Name Member',
    'Get-ItemProperty': 'Path Name',
    'Set-ItemProperty': 'Path Name Value Type',
    'Test-ADServiceAccount': 'Identity',
    'New-ADAuthenticationPolicy':
      'Name Description UserTGTLifetimeMins UserAllowedToAuthenticateFrom ComputerTGTLifetimeMins Enforce ProtectedFromAccidentalDeletion',
    'Get-ADAuthenticationPolicy': 'Identity Filter',
    'New-ADAuthenticationPolicySilo':
      'Name Description UserAuthenticationPolicy ComputerAuthenticationPolicy ServiceAuthenticationPolicy Enforce ProtectedFromAccidentalDeletion',
    'Get-ADAuthenticationPolicySilo': 'Identity Filter',
    'Grant-ADAuthenticationPolicySiloAccess': 'Identity Account',
    'Set-ADObject': 'Identity Replace Add Clear',
    'Get-NetFirewallProfile': 'PolicyStore Profile Name',
    'Set-NetFirewallProfile':
      'PolicyStore Profile Name Enabled DefaultInboundAction DefaultOutboundAction LogBlocked',
    'Get-NetFirewallRule': 'PolicyStore DisplayGroup DisplayName Name',
    'Enable-NetFirewallRule': 'PolicyStore DisplayGroup DisplayName Name',
    'Disable-NetFirewallRule': 'PolicyStore DisplayGroup DisplayName Name',
    'Get-ScheduledTask': 'CimSession TaskName TaskPath',
    'Set-ScheduledTask': 'CimSession TaskName TaskPath Principal User Password',
    'New-ScheduledTaskPrincipal': 'UserId LogonType RunLevel GroupId',
    'Get-CMCollectionMember': 'CollectionName Name',
    'Remove-CMDeviceCollectionDirectMembershipRule': 'CollectionName ResourceName ResourceId Force',
  };
  function realCommand(S, n, p, pos) {
    const L = S.L,
      R = real(L),
      name = p.name || p.identity || pos[0];
    if (realSignature[n]) {
      const known = (realSignature[n] + ' Verbose WhatIf Confirm Confirm:$false Confirm:$true PassThru Server')
        .split(' ')
        .map(lower);
      for (const k of Object.keys(p))
        if (!known.includes(k))
          fail(n + ": A parameter cannot be found that matches parameter name '" + k + "'.");
    }
    if (p.whatif)
      return ['What if: Performing the operation "' + n + '" on target "' + (name || p.collectionname || p.policystore || 'aurora.local') + '".'];
    switch (n) {
      case 'auditpol':
        return remoteCommand(S, 'auditpol', {}, pos);
      case 'Invoke-Command': {
        const block = p.scriptblock;
        if (!block) fail('Invoke-Command: Missing an argument for parameter ScriptBlock.');
        const hosts = String(p.computername || '').split(',').filter(Boolean);
        if (!hosts.length) fail('Invoke-Command: Specify -ComputerName.');
        const out = [];
        for (const h of hosts) {
          const host = hostName(h);
          if (!host)
            fail('[' + h + '] Connecting to remote server ' + h + ' failed: WinRM cannot complete the operation.');
          const words = lex(block).map((t) => t.word ?? t.op);
          const inner = command(words[0]) || words[0];
          const parsed = params(words.slice(1), inner);
          const sub = { ...S, host };
          const rows = ['auditpol'].includes(lower(words[0]))
            ? remoteCommand(sub, 'auditpol', {}, words.slice(1))
            : remoteCommand(sub, inner, parsed.p, parsed.pos);
          out.push(
            ...rows.map((r) =>
              typeof r === 'object' ? { ...r, PSComputerName: host } : r,
            ),
          );
        }
        return out;
      }
      case 'Get-LocalGroupMember':
      case 'Remove-LocalGroupMember':
      case 'Get-ItemProperty':
      case 'Set-ItemProperty':
      case 'Test-ADServiceAccount':
        return remoteCommand(S, n, p, pos);
      case 'New-ADAuthenticationPolicy': {
        if (!name) fail('New-ADAuthenticationPolicy: Missing a mandatory parameter: Name.');
        if (R.policies[name]) fail('New-ADAuthenticationPolicy: The specified account already exists');
        const from = p.userallowedtoauthenticatefrom || '';
        if (from && !/^O:SYG:SYD:\(XA;OICI;CR;;;WD;\(.+\)\)$/i.test(from))
          fail('New-ADAuthenticationPolicy: The SDDL string contains an invalid ACE.');
        R.policies[name] = {
          name,
          from,
          tgt: p.usertgtlifetimemins ? A.numberIn(p.usertgtlifetimemins, 45, 2147483647) : null,
          enforce: !!p.enforce,
        };
        A.record(L, 'Stratégie ' + name, '—', p.enforce ? 'Imposée' : 'Audit', 5137);
        settle(L);
        return [];
      }
      case 'Get-ADAuthenticationPolicy':
        return Object.values(R.policies).map((x) => ({
          Name: x.name,
          Enforce: x.enforce,
          UserTGTLifetimeMins: x.tgt ?? '',
          UserAllowedToAuthenticateFrom: x.from,
          DistinguishedName: 'CN=' + x.name + ',CN=AuthN Policies,CN=AuthN Policy Configuration,CN=Services,CN=Configuration,' + A.dn,
        }));
      case 'New-ADAuthenticationPolicySilo': {
        if (!name) fail('New-ADAuthenticationPolicySilo: Missing a mandatory parameter: Name.');
        if (R.silos[name]) fail('New-ADAuthenticationPolicySilo: The specified account already exists');
        for (const k of ['userauthenticationpolicy', 'computerauthenticationpolicy', 'serviceauthenticationpolicy'])
          if (p[k] && !R.policies[p[k]])
            fail("New-ADAuthenticationPolicySilo: Cannot find an object with identity: '" + p[k] + "'.");
        R.silos[name] = { name, user: p.userauthenticationpolicy || '', enforce: !!p.enforce, access: [] };
        A.record(L, 'Silo ' + name, '—', p.enforce ? 'Imposé' : 'Audit', 5137);
        settle(L);
        return [];
      }
      case 'Get-ADAuthenticationPolicySilo':
        return Object.values(R.silos).map((s) => ({
          Name: s.name,
          Enforce: s.enforce,
          UserAuthenticationPolicy: s.user,
          Members: s.access.join(', '),
          DistinguishedName: 'CN=' + s.name + ',CN=AuthN Silos,CN=AuthN Policy Configuration,CN=Services,CN=Configuration,' + A.dn,
        }));
      case 'Grant-ADAuthenticationPolicySiloAccess': {
        const silo = R.silos[name];
        if (!silo) fail("Grant-ADAuthenticationPolicySiloAccess: Cannot find an object with identity: '" + name + "'.");
        const account = String(p.account || '').replace(/\$$/, '');
        const obj = A.object(L, account);
        if (!silo.access.includes(obj.Name)) silo.access.push(obj.Name);
        A.record(L, 'Silo ' + name, '—', obj.Name, 5136);
        settle(L);
        return [];
      }
      case 'Set-ADObject': {
        const id = p.identity || pos.find((x) => !x.startsWith('@'));
        if (!same(id, templateDn))
          fail("Set-ADObject: Garde-fou du labo : seul le modèle Aurora-NPS est modifiable ici.");
        const table = pos.find((x) => x.startsWith('@'));
        if (!p.replace || !table) fail('Set-ADObject: Supply -Replace @{attribut=valeur}.');
        const pairs = Object.fromEntries(
          table
            .slice(1)
            .split(';')
            .filter((x) => x.trim())
            .map((x) => {
              const m = /^\s*['"]?([\w-]+)['"]?\s*=\s*(.+?)\s*$/.exec(x);
              if (!m) fail("Set-ADObject: Missing '=' operator after key in hash literal.");
              return [lower(m[1]), m[2].replace(/^['"]|['"]$/g, '').replace(/['"]\s*,\s*['"]/g, ',')];
            }),
        );
        const known = ['mspki-certificate-name-flag', 'pkiextendedkeyusage', 'mspki-certificate-application-policy'];
        for (const k of Object.keys(pairs))
          if (!known.includes(k)) fail("Set-ADObject: The attribute '" + k + "' is not handled by this lab.");
        if (pairs['mspki-certificate-name-flag'] !== undefined) {
          const flag = Number(pairs['mspki-certificate-name-flag']);
          if (!Number.isInteger(flag) || flag < 0) fail('Set-ADObject: The value provided is not valid.');
          A.set(L, 'subject', flag & 1 ? 'Request' : 'Directory');
        }
        const eku = pairs.pkiextendedkeyusage ?? pairs['mspki-certificate-application-policy'];
        if (eku !== undefined) {
          const oids = eku.split(',').map((x) => x.trim());
          if (!oids.includes('1.3.6.1.5.5.7.3.1'))
            fail('Garde-fou du labo : un modèle NPS doit garder l’authentification serveur.');
          A.set(L, 'eku', oids.includes('1.3.6.1.5.5.7.3.2') ? 'Mixed' : 'Server');
        }
        return [];
      }
      case 'Get-NetFirewallProfile':
      case 'Set-NetFirewallProfile':
      case 'Get-NetFirewallRule':
      case 'Enable-NetFirewallRule':
      case 'Disable-NetFirewallRule': {
        if (!same(p.policystore, firewallStore))
          fail(
            n + ': Garde-fou du labo : utilise -PolicyStore ' + firewallStore + ' (le pare-feu local de PAW-01 reste inchangé).',
          );
        if (n === 'Get-NetFirewallProfile') return [firewallProfile(L)];
        if (n === 'Get-NetFirewallRule')
          return firewallRules.map(([Name, DisplayName, Protocol, LocalPort, RemoteAddress]) => ({
            Name,
            DisplayName,
            DisplayGroup: 'Vente Aurora',
            Enabled: rulesOn(L) ? 'True' : 'False',
            Direction: 'Inbound',
            Action: 'Allow',
            Protocol,
            LocalPort,
            RemoteAddress,
          }));
        if (n !== 'Set-NetFirewallProfile') {
          if (!same(p.displaygroup, 'Vente Aurora'))
            fail(n + ': No MSFT_NetFirewallRule objects found with property \'DisplayGroup\' equal to \'' + p.displaygroup + "'.");
          R.fwRules = n.startsWith('Enable');
          if (L.v.firewall !== 'Off') A.set(L, 'firewall', R.fwRules ? 'Metier' : 'DenyAll');
          return [];
        }
        if (!same(p.profile, 'Domain')) fail('Garde-fou du labo : seul le profil Domain du serveur est piloté.');
        if (p.enabled === undefined) return [];
        const on = bool(p.enabled);
        if (on && p.defaultinboundaction && !same(p.defaultinboundaction, 'Block'))
          fail('Garde-fou du labo : le profil métier bloque les flux entrants non documentés.');
        A.set(L, 'firewall', !on ? 'Off' : rulesOn(L) ? 'Metier' : 'DenyAll');
        return [];
      }
      case 'Get-ScheduledTask':
      case 'Set-ScheduledTask': {
        if (!same(hostName(p.cimsession), 'SRV-VENTE01'))
          fail(n + ': The system cannot find the file specified.');
        const task = p.taskname || pos[0];
        if (!same(task, 'Cloture-Vente')) fail(n + ': No MSFT_ScheduledTask objects found with property \'TaskName\' equal to \'' + task + "'.");
        const user = L.v.service === 'gMSA' ? 'AURORA\\gmsa-vente$' : 'AURORA\\svc-vente';
        if (n === 'Get-ScheduledTask')
          return [{ TaskPath: '\\Aurora\\', TaskName: 'Cloture-Vente', State: 'Ready', UserId: user, LogonType: L.v.service === 'gMSA' ? 'Password' : 'Password', PSComputerName: 'SRV-VENTE01' }];
        const ref = p.principal;
        const principal = ref?.startsWith('$') ? S.vars[lower(ref)]?.[0] : null;
        if (!principal || !principal.UserId)
          fail("Set-ScheduledTask: Cannot bind parameter 'Principal'. Supply a CimInstance created with New-ScheduledTaskPrincipal.");
        if (!same(principal.UserId, 'AURORA\\gmsa-vente$'))
          fail('Set-ScheduledTask: The user name or password is incorrect. (' + principal.UserId + ')');
        if (!same(principal.LogonType, 'Password'))
          fail('Set-ScheduledTask: A gMSA principal requires -LogonType Password.');
        A.set(L, 'service', 'gMSA');
        return [{ TaskPath: '\\Aurora\\', TaskName: 'Cloture-Vente', State: 'Ready' }];
      }
      case 'New-ScheduledTaskPrincipal':
        if (!p.userid) fail('New-ScheduledTaskPrincipal: Missing an argument for parameter UserId.');
        return [{ UserId: p.userid, LogonType: p.logontype || 'Interactive', RunLevel: p.runlevel || 'Limited' }];
      case 'Get-CMCollectionMember':
      case 'Remove-CMDeviceCollectionDirectMembershipRule': {
        if (!same(p.collectionname, 'Serveurs Tier 1'))
          fail(n + ": No object corresponds to the specified parameters.");
        const members = ['SRV-NPS01', 'SRV-FICHIERS01', 'SRV-VENTE01'].concat(
          L.v.deploy === 'All' ? ['SRV-SYNC01'] : [],
        );
        if (n === 'Get-CMCollectionMember')
          return members.map((Name, i) => ({ Name, ResourceID: 16777220 + i, Domain: 'AURORA', IsClient: 'True' }));
        const res = p.resourcename;
        if (!members.some((x) => same(x, res)))
          fail(n + ": No object corresponds to the specified parameters.");
        if (!same(res, 'SRV-SYNC01'))
          fail('Garde-fou du labo : les serveurs métiers restent dans la collection Tier 1.');
        if (!p.force && !p['confirm:$false'])
          fail(n + ': Ajoute -Force pour confirmer la suppression de la règle.');
        A.set(L, 'deploy', 'Tier1');
        return [];
      }
      case 'wecutil': {
        const [verb, sub, ...rest] = pos;
        const sources = ['SRV-AD01'].concat(L.v.forward === 'TwoDC' ? ['SRV-AD02'] : []);
        if (/^(es|enum-subscription)$/i.test(verb || '')) return ['DC-Securite'];
        if (!/^(gs|get-subscription|ss|set-subscription|gr|get-subscriptionruntimestatus)$/i.test(verb || ''))
          fail('wecutil : commande inconnue. Utilise es, gs, gr ou ss.');
        if (!same(sub, 'DC-Securite'))
          fail('Échec de l’ouverture de l’abonnement. Erreur = 0x3a99. L’abonnement spécifié est introuvable.');
        if (/^(gs|get-subscription)$/i.test(verb))
          return [
            'Subscription Id: DC-Securite',
            'SubscriptionType: CollectorInitiated',
            'Description: Journal de sécurité des contrôleurs de domaine',
            'Enabled: true',
            'Uri: http://schemas.microsoft.com/wbem/wsman/1/windows/EventLog',
            'ConfigurationMode: Custom',
            'DeliveryMode: Pull',
            'Query: <QueryList><Query Id="0"><Select Path="Security">*[System[(EventID=4728 or EventID=4729 or EventID=5136)]]</Select></Query></QueryList>',
            'LogFile: ForwardedEvents',
            ...sources.flatMap((x, i) => ['EventSource[' + i + ']:', '\tAddress: ' + x + '.aurora.local', '\tEnabled: true']),
          ];
        if (/^(gr|get-subscriptionruntimestatus)$/i.test(verb))
          return [
            'Subscription: DC-Securite',
            '\tRunTimeStatus: Active',
            ...['SRV-AD01', 'SRV-AD02'].flatMap((x) => [
              '\tEventSource:',
              '\t\tAddress: ' + x + '.aurora.local',
              '\t\tRunTimeStatus: ' + (sources.includes(x) ? 'Active' : 'Inactive'),
              '\t\tLastHeartbeatTime: ' + (sources.includes(x) ? '2026-12-15T08:55:12.000' : ''),
            ]),
          ];
        const add = rest.find((x) => /^\/esa:/i.test(x));
        if (!add) fail('Paramètre manquant. Utilise /esa:<adresse> pour ajouter une source.');
        const target = hostName(add.slice(5));
        if (!['SRV-AD01', 'SRV-AD02'].includes(target))
          fail('Garde-fou du labo : l’abonnement collecte uniquement les contrôleurs de domaine.');
        if (rest.some((x) => /^\/ese:false$/i.test(x))) fail('La source doit être activée (/ese:true).');
        if (target === 'SRV-AD02') A.set(L, 'forward', 'TwoDC');
        return [];
      }
      case 'icacls': {
        const target = pos[0];
        if (!same(target, archivePath)) fail(target + ': Le chemin d’accès spécifié est introuvable.');
        const append = L.v.store === 'Append';
        const list = () => [
          archivePath + ' ' + (append ? 'AURORA\\svc-wef:(OI)(CI)(RD,AD,WD,REA,WEA,RA,WA)' : 'AURORA\\svc-wef:(OI)(CI)(M)'),
          ' '.repeat(archivePath.length + 1) + 'AURORA\\Ops-Archives:(OI)(CI)(RX)',
          ' '.repeat(archivePath.length + 1) + 'BUILTIN\\Administrateurs:(OI)(CI)(F)',
          '',
          'Traitement réussi de 1 fichiers ; échec du traitement de 0 fichiers',
        ];
        if (pos.length === 1) return list();
        const grant = pos.findIndex((x) => /^\/grant(:r)?$/i.test(x));
        if (grant < 0) fail('Paramètre non valide : ' + pos[1]);
        const entries = pos.slice(grant + 1).filter((x) => !x.startsWith('/'));
        const wef = entries.find((x) => /^AURORA\\svc-wef:/i.test(x));
        if (!wef) fail('Garde-fou du labo : la règle porte sur le compte AURORA\\svc-wef.');
        const rights = (wef.match(/\(([^)]+)\)/g) || [])
          .map((x) => x.slice(1, -1))
          .flatMap((x) => x.split(','))
          .map((x) => x.toUpperCase());
        if (rights.some((x) => ['F', 'M', 'D', 'DE', 'DC'].includes(x))) A.set(L, 'store', 'Local');
        else if (rights.some((x) => ['W', 'AD', 'WD'].includes(x)) && /\/grant:r/i.test(pos.join(' '))) A.set(L, 'store', 'Append');
        else fail('Garde-fou du labo : le collecteur doit pouvoir déposer de nouveaux lots (AD, WD).');
        return ['fichier traité : ' + archivePath, 'Traitement réussi de 1 fichiers ; échec du traitement de 0 fichiers'];
      }
    }
    fail("The term '" + n + "' is not recognized as a name of a cmdlet, function, script file, or executable program.");
  }
  const entries = Object.entries(manual).flatMap(([Module, m]) =>
    Object.keys(m).map((Name) => ({ Name, Module })),
  );
  const names = entries.map((x) => x.Name);
  const aliases = {
    help: 'Get-Help',
    cls: 'Clear-Host',
    clear: 'Clear-Host',
    cat: 'Get-Content',
    ls: 'Get-ChildItem',
    dir: 'Get-ChildItem',
    cd: 'Set-Location',
    pwd: 'Get-Location',
    ft: 'Format-Table',
    fl: 'Format-List',
    select: 'Select-Object',
    sort: 'Sort-Object',
    where: 'Where-Object',
    group: 'Group-Object',
    measure: 'Measure-Object',
  };
  function fail(s) {
    throw Error(s);
  }
  const lower = (x) => String(x).toLowerCase();
  const same = (x, y) => lower(x) === lower(y);
  const command = (s) =>
    names.find((n) => same(n, s)) ||
    (Object.hasOwn(aliases, lower(s)) ? aliases[lower(s)] : null);
  function help(s) {
    if (!s)
      return (
        'PowerShell simulé · modules importés automatiquement\n' +
        Object.entries(manual)
          .map(([m, cmd]) => m + '\n  ' + Object.keys(cmd).join('  '))
          .join('\n') +
        '\nGet-Help <commande> -Examples · Tab complète les noms.\nInvoke-Command -ComputerName <hôte> -ScriptBlock { … } exécute Get/Set-ItemProperty, Get/Remove-LocalGroupMember, Test-ADServiceAccount ou auditpol à distance.\nAurora = procédures internes sans équivalent en ligne de commande (SACL, corrélation, Cloud Sync, applications). Get-AuroraControl indique les dépendances.\nSous-ensemble : filtres simples, pipelines, variables, ; && > >> 2>&1. État local partagé avec la console. Les secrets ne sont jamais affichés.'
      );
    const n = command(s),
      row = entries.find((x) => x.Name === n);
    if (!row) fail('Get-Help: No help found for ' + s);
    const extra =
      n === 'Set-AuroraControl'
        ? '\n' +
          A.rules
            .map((r) => r.key + ' : ' + r.options.join(' | ') + ' — ' + r.label)
            .join('\n')
        : '';
    return (
      row.Module +
      ' / ' +
      n +
      '\nPS> ' +
      manual[row.Module][n] +
      extra +
      '\nParamètres du simulateur · ' +
      parameters(n)
        .map((x) => '-' + x)
        .join(' ')
    );
  }
  // Les opérateurs hors guillemets sont des jetons séparés. Une chaîne citée
  // garde ses espaces, y compris dans les chemins et les noms de groupes.
  function lex(line) {
    let word = '',
      quote = '',
      tokens = [],
      started = false;
    function flush() {
      if (started) tokens.push({ word });
      word = '';
      started = false;
    }
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (!quote && c === '{') {
        const end = line.indexOf('}', i);
        if (end < 0) fail("ParserError: Missing closing '}' in statement block.");
        word += line
          .slice(i + 1, end)
          .trim()
          .replace(/^\$_\./, '');
        started = true;
        i = end;
        continue;
      }
      if (c === '\x60' && quote !== "'") {
        word += line[++i] || '';
        started = true;
        continue;
      }
      if (quote) {
        if (c === quote) {
          if (line[i + 1] === quote) {
            word += c;
            i++;
          } else quote = '';
        } else word += c;
        continue;
      }
      if (c === '"' || c === "'") {
        quote = c;
        started = true;
        continue;
      }
      if (c === '#' && !started) break;
      if (/\s/.test(c)) {
        flush();
        continue;
      }
      const op = /^(2>&1|>>|>|&&|;|\|)/.exec(line.slice(i));
      if (op) {
        flush();
        tokens.push({ op: op[0] });
        i += op[0].length - 1;
        continue;
      }
      word += c;
      started = true;
    }
    if (quote) fail('ParserError: The string is missing the terminator: ' + quote);
    flush();
    return tokens;
  }
  const switches = [
    'force',
    'notypeinformation',
    'append',
    'noclobber',
    'unique',
    'usersonly',
    'computersonly',
    'accountdisabled',
    'lockedout',
    'passwordneverexpires',
    'asplaintext',
    'includehistory',
    'verbose',
    'wrap',
    'confirm',
    'discover',
    'all',
    'recursive',
    'examples',
    'descending',
    'replace',
    'whatif',
    'confirm:$false',
    'confirm:$true',
    'autosize',
    'passthru',
    'enforce',
  ];
  function params(args, n) {
    const p = Object.create(null),
      pos = [];
    for (let i = 0; i < args.length; i++) {
      const a = args[i];
      if (!a.startsWith('-')) {
        pos.push(a);
        continue;
      }
      const key = lower(a.slice(1));
      if (Object.hasOwn(p, key)) fail('Parameter specified more than once: ' + key);
      if (
        switches.includes(key) &&
        (key !== 'passwordneverexpires' || n === 'Search-ADAccount')
      )
        p[key] = true;
      else if (i + 1 < args.length && !/^-[a-z]/i.test(args[i + 1])) {
        p[key] = args[++i];
        while (p[key].endsWith(',') && i + 1 < args.length) p[key] += args[++i];
      } else fail('Missing an argument for parameter ' + a);
    }
    return { p, pos };
  }
  function field(row, key) {
    const k = A.lookup(row, key);
    if (!k) fail('Property not found: ' + key);
    return row[k];
  }
  function where(rows, key, op, value) {
    const v = lower(value).replace(/^\$(true|false)$/, '$1');
    return rows.filter((r) => {
      const x = lower(field(r, key));
      switch (lower(op)) {
        case '-eq':
          return x === v;
        case '-ne':
          return x !== v;
        case '-like':
          return new RegExp(
            '^' +
              v
                .split('*')
                .map((z) => z.replace(/[.*+?^\x24{}()|[\]\\]/g, '\\$&'))
                .join('.*') +
              '$',
          ).test(x);
        case '-notlike':
          return !wildcard(x, v);
        case '-ge':
          return +x >= +v;
        case '-le':
          return +x <= +v;
        case '-gt':
          return +x > +v;
        case '-lt':
          return +x < +v;
        default:
          fail('Supported comparisons: -eq -ne -like -gt -lt');
      }
    });
  }
  function filter(rows, p, id, key) {
    if (id) {
      const found = rows.find((x) =>
        [x[key], x.DistinguishedName, x.Name, x.SamAccountName, x.SID, x.Id].some(
          (v) => v && same(v, id),
        ),
      );
      if (!found) fail("Cannot find an object with identity: '" + id + "' under: '" + A.dn + "'.");
      return [found];
    }
    if (p.filter === '*' || p.all) return rows;
    if (p.filter && /\s+-and\s+/i.test(p.filter))
      return p.filter
        .split(/\s+-and\s+/i)
        .reduce((a, expr) => filter(a, { filter: expr }, null, key), rows);
    const m = /^(\w+)\s+(-\w+)\s+['"]?([^'"]+)['"]?$/.exec(p.filter || '');
    if (!m) fail('Supply -Identity or -Filter * (simple comparisons supported).');
    return where(rows, ...m.slice(1));
  }
  function path(S, x) {
    if (!x) fail('Missing path');
    const parts = x.replace(/^~/, S.home).replace(/\//g, '\\');
    const abs = /^[Cc]:\\/.test(parts) ? parts : S.cwd + '\\' + parts;
    const stack = [];
    for (const a of abs.slice(3).split('\\')) {
      if (a === '..') stack.pop();
      else if (a && a !== '.') stack.push(a);
    }
    return 'C:\\' + stack.join('\\');
  }
  function eventFilter(value) {
    if (!value.startsWith('@'))
      fail('Cannot bind parameter FilterHashtable. Supply a hashtable literal.');
    const filter = Object.create(null);
    for (const entry of value.slice(1).split(';').filter((x) => x.trim())) {
      const match = /^\s*(LogName|Id)\s*=\s*(.+?)\s*$/i.exec(entry);
      if (!match) fail('FilterHashtable supports the keys LogName and Id in this lab.');
      const key = lower(match[1]);
      if (Object.hasOwn(filter, key)) fail('Duplicate key in FilterHashtable: ' + key);
      const values = match[2].split(',').map((x) => x.trim().replace(/^(['"])(.*)\1$/, '$2'));
      if (key === 'id') {
        if (values.some((x) => !/^\d+$/.test(x)))
          fail('The Id value must be an integer.');
        filter.id = values.map(Number);
      } else {
        if (values.length !== 1) fail('Specify one log name.');
        filter.logname = values[0];
      }
    }
    return filter;
  }
  function mutation(S, n, p, action) {
    if (p.whatif)
      return [
        'What if: Performing the operation "' +
          n +
          '" on target "' +
          (p.identity || p.target || p.name || p.path || 'aurora.local') +
          '".',
      ];
    if (
      (n.startsWith('Remove-') ||
        n === 'Disable-ADAccount' ||
        p.confirm ||
        p['confirm:$true']) &&
      !p['confirm:$false'] &&
      !S.confirmed
    ) {
      S.pending = action;
      return [];
    }
    const result = action();
    return Array.isArray(result) ? result : [];
  }
  function run(S, words, input) {
    const L = S.L,
      raw = words[0],
      args = words.slice(1),
      n = command(raw);
    if (!raw) fail('ParserError: An empty pipe element is not allowed.');
    if (raw.startsWith('$')) {
      if (!(lower(raw) in S.vars))
        fail('The variable ' + raw + ' cannot be retrieved because it has not been set.');
      return S.vars[lower(raw)];
    }
    if (!n)
      fail(
        "The term '" +
          raw +
          "' is not recognized as a name of a cmdlet, function, script file, or executable program.",
      );
    if (n === 'Where-Object') {
      const expr = args
        .join(' ')
        .replace(/^\{\s*\$_\./, '')
        .replace(/\s*\}$/, '');
      const m = /^(\w+)\s+(-\w+)\s+(.+)$/.exec(expr);
      if (!m) fail('Where-Object Property -eq Value');
      return where(input, m[1], m[2], m[3].replace(/^['\"]|['\"]$/g, ''));
    }
    const { p, pos } = params(args, n),
      id = p.identity || pos[0],
      name = p.name || pos[0];
    const prop = p.property || pos.join('').replace(/\s/g, '');
    const key = prop.split(',')[0];
    if (realNames.has(n)) return realCommand(S, n, p, pos, input);
    if (!['PowerShell', 'Aurora'].includes(entries.find((x) => x.Name === n).Module))
      return moduleCommand(S, n, p, pos, input);
    switch (n) {
      case 'quser':
      case 'logoff': {
        const [server, ...extra] = pos.filter((x) => /^\/server:/i.test(x));
        const values = pos.filter((x) => !/^\/server:/i.test(x));
        if (extra.length || !same(server, '/server:PC-LEA') || values.length > 1)
          fail('The supported Remote Desktop Session Host is PC-LEA.');
        if (n === 'quser' && !values.length && L.v.session === 'Closed')
          return ['No users exist for PC-LEA.'];
        if (L.v.session !== 'Open' || (values.length && !['3', 'adm-ql01', 'rdp-tcp#1'].some(
          (value) => same(value, values[0]))))
          fail('The specified session does not exist.');
        if (n === 'quser')
          return [
            ' USERNAME              SESSIONNAME        ID  STATE   IDLE TIME  LOGON TIME',
            ' adm-ql01              rdp-tcp#1           3  Disc        1:12  15/12/2026 07:58',
          ];
        if (!values.length) fail('Specify a remote session ID or name.');
        A.set(L, 'session', 'Closed');
        return [];
      }
      case 'dsacls':
        return dsacls(S, pos);
      case 'Get-WinEvent': {
        if (p.filterhashtable && p.logname)
          fail('Parameter set cannot be resolved using the specified named parameters.');
        const filter = p.filterhashtable ? eventFilter(p.filterhashtable) : {};
        const log = filter.logname || p.logname;
        if (!same(log, 'Security'))
          fail('There is not an event log that matches the specified log name.');
        const computer = p.computername?.replace(/\.aurora\.local$/i, '');
        if (computer && !A.hosts.some(([name]) => same(name, computer)))
          fail('The RPC server is unavailable.');
        const found = A.securityRows(L)
          .filter((x) => typeof x.Event === 'number' && x.Event !== 10018)
          .filter((x) => !computer || same(x.DC, computer))
          .filter((x) => !filter.id || filter.id.includes(x.Event))
          .sort((a, b) => b.Time.localeCompare(a.Time))
          .slice(0, A.numberIn(p.maxevents || 5000, 1, 100000))
          .map((x) => ({
            TimeCreated: x.Time,
            Id: x.Event,
            MachineName: x.DC,
            ProviderName: 'Microsoft-Windows-Security-Auditing',
            Message: [x.Account, x.Client, x.Service, x.Status].join(' · '),
          }));
        if (!found.length)
          fail('No events were found that match the specified selection criteria.');
        return found;
      }
      case 'Test-Path':
        return [Object.hasOwn(L.files, path(S, p.path || name)) ? 'True' : 'False'];
      case 'Export-Csv':
      case 'ConvertTo-Csv':
      case 'Import-Csv':
      case 'Out-File': {
        const sep = p.delimiter || ',';
        if (sep.length !== 1) fail("Cannot convert value to type 'System.Char'.");
        if (n === 'ConvertTo-Csv') return A.csv(input, sep).trimEnd().split('\r\n');
        const file = path(S, p.path || p.filepath || name);
        const exists = Object.hasOwn(L.files, file);
        if (n === 'Import-Csv') {
          if (!exists) fail("Could not find file '" + file + "'.");
          return A.readCsv(L.files[file], sep);
        }
        if (p.noclobber && exists) fail("The file '" + file + "' already exists.");
        const content =
          n === 'Out-File'
            ? format(input) + '\n'
            : A.csv(input, sep, !(exists && p.append));
        return mutation(S, n, p, () => {
          L.files[file] = (p.append && exists ? L.files[file] : '') + content;
          A.record(L, file, '—', input.length + ' lignes');
        });
      }
      case 'Get-Help':
        return [help(name)];
      case 'Clear-Host':
        S.clear = true;
        return [];
      case 'Get-Command':
        return entries.filter(
          (x) =>
            (!p.module || same(x.Module, p.module)) && (!name || wildcard(x.Name, name)),
        );
      case 'Get-Module':
        return Object.keys(manual)
          .filter((x) => x !== 'PowerShell' && (!name || wildcard(x, name)))
          .map((Name) => ({ Name }));
      case 'Import-Module':
        if (!A.lookup(manual, name)) fail('Module not found: ' + name);
        return [];
      case 'Set-Location':
        S.cwd = path(S, p.path || name || '~');
        return [];
      case 'Get-Location':
        return [{ Path: S.cwd }];
      case 'Get-ChildItem':
        return Object.entries(L.files).map(([Name, x]) => ({ Name, Length: x.length }));
      case 'Get-Content': {
        const file = path(S, p.path || name);
        if (!Object.hasOwn(L.files, file)) fail('Cannot find path ' + file);
        return L.files[file].split('\n');
      }
      case 'Get-AuroraControl':
        return A.rules
          .filter((r) => !name || same(r.key, name))
          .map((r) => A.evaluate(L, r));
      case 'Set-AuroraControl':
        return mutation(S, n, p, () => A.set(L, name, p.value || pos[1]));
      case 'Get-AuroraHealth':
        return [A.health(L)];
      case 'Get-AuroraPath':
        return A.paths(L).map((es) => ({
          Source: es[0][0],
          Path: es.map((e) => e[0] + ' → ' + e[1]).join(' → ') + ' → Tier 0',
        }));
      case 'Get-AuroraEvent':
        return L.ev.slice();
      case 'Get-AuroraAuth':
        return A.history.slice();
      case 'Get-AuroraStaff':
        return A.directory.slice();
      case 'Measure-Object':
        return [{ Count: input.length }];
      case 'Group-Object':
        return input.length
          ? A.stats(input, A.lookup(input[0], key) || fail('Property required'))
          : [];
      case 'Sort-Object': {
        const rows = input.slice().sort((a, b) => {
          for (const col of prop.split(',')) {
            const cmp = String(field(a, col)).localeCompare(String(field(b, col)), 'fr', {
              numeric: true,
            });
            if (cmp) return cmp * (p.descending ? -1 : 1);
          }
          return 0;
        });
        return p.unique
          ? rows.filter((x, i) => !i || field(x, key) !== field(rows[i - 1], key))
          : rows;
      }
      case 'Format-List':
        return (prop && prop !== '*' ? project(input, prop) : input).map(
          (x) =>
            Object.entries(x)
              .map(([k, v]) => k + ' : ' + v)
              .join('\n') + '\n',
        );
      case 'Format-Table':
      case 'Select-Object': {
        let rows = input;
        if (p.skip) rows = rows.slice(A.numberIn(p.skip, 0, 100000));
        if (p.first !== undefined) rows = rows.slice(0, A.numberIn(p.first, 0, 100000));
        if (p.last !== undefined) {
          const last = A.numberIn(p.last, 0, 100000);
          rows = last ? rows.slice(-last) : [];
        }
        if (p.expandproperty)
          return rows.flatMap((x) => [field(x, p.expandproperty)].flat().map(String));
        if (prop && prop !== '*')
          rows = rows.map((x) =>
            Object.fromEntries(prop.split(',').map((k) => [k, x[A.lookup(x, k)] ?? ''])),
          );
        if (p.unique)
          rows = [...new Map(rows.map((r) => [JSON.stringify(r), r])).values()];
        return rows;
      }
    }
  }

  // Sortie au format de dsacls.exe : propriétaire, liste d'accès, entrées héritées.
  const dsRight = {
    FullControl: 'FULL CONTROL',
    Manage: 'GENERIC WRITE',
    Read: 'GENERIC READ',
    WriteOffice: 'WRITE PROPERTY for Office Location',
    ResetPassword: 'SPECIAL ACCESS for Reset Password',
    LapsWrite: 'WRITE PROPERTY for msLAPS-EncryptedPassword',
    LapsRead: 'CONTROL ACCESS for msLAPS-EncryptedPassword',
    LapsReset: 'WRITE PROPERTY for msLAPS-PasswordExpirationTime',
  };
  function dsacls(S, pos) {
    const L = S.L,
      R = real(L);
    const [target, option, trustee] = pos;
    if (!target) fail('Aucun objet spécifié. Syntaxe : dsacls <nom unique> [/G | /R ...]');
    const line = (who, right) => 'Allow ' + who.padEnd(38) + right;
    const head = ['Owner: AURORA\\Domain Admins', 'Group: AURORA\\Domain Admins', '', 'Access list:'];
    const tail = ['The command completed successfully'];
    if (same(target, templateDn)) {
      const removed = (R.enrollRemoved ??= []);
      if (option) {
        const who = String(trustee || '').replace(/^"|"$/g, '');
        if (same(option, '/R') && same(who, 'AURORA\\Support')) A.set(L, 'caedit', 'PKI');
        else if (same(option, '/G') && /^AURORA\\SRV-NPS01\$:CA;Enroll$/i.test(who)) {
          R.nps = true;
          A.record(L, 'Aurora-NPS', '—', 'SRV-NPS01$ · Enroll', 5136);
        } else if (same(option, '/R') && /^AURORA\\Domain (Users|Computers)$/i.test(who)) {
          if (!R.nps && L.v.enroll !== 'NPS')
            fail('Garde-fou du labo : accorde d’abord Enroll à AURORA\\SRV-NPS01$ pour ne pas casser le renouvellement.');
          const g = /users/i.test(who) ? 'Domain Users' : 'Domain Computers';
          if (!removed.includes(g)) removed.push(g);
          if (['Domain Users', 'Domain Computers'].every((x) => removed.includes(x)))
            A.set(L, 'enroll', 'NPS');
        } else
          fail('Garde-fou du labo : sur ce modèle, retire Support ou les inscriptions larges, ou accorde Enroll à SRV-NPS01$.');
        return ['The command completed successfully'];
      }
      const rows = [
        line('AURORA\\Domain Admins', 'FULL CONTROL'),
        line('AURORA\\Enterprise Admins', 'FULL CONTROL'),
        line('AURORA\\Admins-PKI', 'FULL CONTROL'),
      ];
      if (L.v.caedit === 'Support') rows.push(line('AURORA\\Support', 'SPECIAL ACCESS'), '                                              WRITE DACL', '                                              WRITE PROPERTY');
      rows.push(line('NT AUTHORITY\\Authenticated Users', 'GENERIC READ'));
      if (L.v.enroll === 'All')
        for (const g of ['Domain Users', 'Domain Computers'])
          if (!removed.includes(g)) rows.push(line('AURORA\\' + g, 'Enroll'));
      if (L.v.enroll === 'NPS' || R.nps) rows.push(line('AURORA\\SRV-NPS01$', 'Enroll'));
      return [...head, ...rows, '', ...tail];
    }
    const root = same(target, A.dn);
    const object = root ? null : A.object(L, target);
    const name = root ? A.root : object.Name;
    if (option) {
      if (!same(option, '/R') || !same(trustee, 'AURORA\\Support') ||
          pos.length !== 3 || (!root && name !== 'Ops-T0'))
        fail('Garde-fou du labo : retire les entrées explicites de AURORA\\Support sur le domaine ou sur Ops-T0.');
      A.set(L, root ? 'inherit' : 'acl', root ? 'Boutique' : 'None');
      return ['The command completed successfully'];
    }
    const rows = A.acl(L).filter((row) => row.Target === name);
    const who = (t) => (/^(SELF|Everyone)$/.test(t) ? (t === 'SELF' ? 'NT AUTHORITY\\SELF' : 'Everyone') : 'AURORA\\' + t);
    const direct = rows.filter((r) => !['user', 'computer'].includes(r.AppliesTo));
    const inherited = rows.filter((r) => ['user', 'computer'].includes(r.AppliesTo));
    const out = [
      ...head,
      line('AURORA\\Domain Admins', 'FULL CONTROL'),
      line('NT AUTHORITY\\SYSTEM', 'FULL CONTROL'),
      line('NT AUTHORITY\\Authenticated Users', 'GENERIC READ'),
      ...direct.map((r) => line(who(r.Trustee), dsRight[r.Right] || r.Right)),
      '',
    ];
    if (inherited.length) {
      out.push('Permissions inherited to subobjects are:');
      for (const cls of ['user', 'computer']) {
        const list = inherited.filter((r) => r.AppliesTo === cls);
        if (!list.length) continue;
        out.push('Inherited to ' + cls);
        out.push(...list.map((r) => ' ' + line(who(r.Trustee), dsRight[r.Right] || r.Right)));
      }
      out.push('');
    }
    return [...out, ...tail];
  }
  // Mise en forme de PowerShell : tableau jusqu'à 4 propriétés, liste au-delà.
  const cell = (v) =>
    typeof v === 'boolean'
      ? v ? 'True' : 'False'
      : Array.isArray(v)
        ? '{' + v.join(', ') + '}'
        : String(v ?? '');
  function format(rows) {
    if (!rows.length) return '';
    if (typeof rows[0] !== 'object') return rows.join('\n');
    const keys = Object.keys(rows[0]);
    if (keys.length >= 5)
      return (
        '\n' +
        rows
          .map((r) => {
            const width = Math.max(...Object.keys(r).map((k) => k.length));
            return Object.entries(r)
              .map(([k, v]) => k.padEnd(width) + ' : ' + cell(v))
              .join('\n');
          })
          .join('\n\n') +
        '\n'
      );
    const data = rows.map((r) => keys.map((k) => cell(r[k])));
    const widths = keys.map((k, i) => Math.max(k.length, ...data.map((r) => r[i].length)));
    const right = keys.map((k, i) =>
      data.every((r) => /^(-?\d+(\.\d+)?|True|False|)$/.test(r[i])),
    );
    const pad = (v, i) => (right[i] ? v.padStart(widths[i]) : v.padEnd(widths[i]));
    return (
      '\n' +
      [
        keys.map(pad),
        keys.map((k, i) => pad('-'.repeat(k.length), i)),
        ...data.map((r) => r.map(pad)),
      ]
        .map((r) => r.join(' ').trimEnd())
        .join('\n') +
      '\n'
    );
  }
  const errorLines = new Set();
  function errorText(cmd, message) {
    const text = /^[\w.-]+: /.test(message) || !cmd ? message : cmd + ': ' + message;
    for (const l of text.split('\n')) errorLines.add(l);
    if (errorLines.size > 400) errorLines.clear();
    return text;
  }
  function exec(S, line) {
    S.clear = false;
    const out = [];
    let err = false;
    try {
      if (S.pending) {
        const f = S.pending;
        S.pending = null;
        if (/^(y|yes|o|oui)$/i.test(line.trim())) {
          f();
          return { out: 'OK · changement enregistré' };
        }
        return { out: 'Annulé.' };
      }
      let tokens = lex(line);
      while (tokens.length) {
        const stop = tokens.findIndex((t) => t.op === ';' || t.op === '&&');
        const part = tokens.splice(0, stop < 0 ? tokens.length : stop),
          join = tokens.shift()?.op;
        if (!part.length) continue;
        const redirect = part.findIndex((t) => ['>', '>>'].includes(t.op));
        const dest = redirect >= 0 ? part.splice(redirect) : null;
        const file = dest ? path(S, dest[1]?.word) : null;
        const merge = part.some((x) => x.op === '2>&1');
        const pipes = [[]];
        for (const t of part) {
          if (t.op === '|') pipes.push([]);
          else if (!t.op) pipes.at(-1).push(t.word);
        }
        const first = pipes[0];
        let variable;
        if (first[0]?.startsWith('$') && first[1] === '=') {
          variable = lower(first.shift());
          first.shift();
        }
        let rows = [],
          current = '';
        try {
          for (const words of pipes) {
            current = command(words[0]) || words[0];
            rows = run(S, words, rows);
            if (S.pending)
              return {
                out: out.join('\n'),
                ask: 'Confirmer ' + words.join(' ') + ' ? [O/N] ',
              };
          }
          S.code = 0;
        } catch (e) {
          rows = [errorText(current, e.message)];
          err = true;
          S.code = 1;
        }
        if (variable && !S.code) S.vars[variable] = rows;
        else if (file && (!S.code || merge)) {
          S.L.files[file] =
            (dest[0].op === '>>' ? S.L.files[file] || '' : '') + format(rows) + '\n';
          A.record(S.L, file, '—', rows.length + ' lignes');
        } else if (rows.length) out.push(format(rows));
        if (join === '&&' && S.code) break;
      }
    } catch (e) {
      err = true;
      S.code = 1;
      out.push(errorText('ParserError', e.message));
    }
    return { out: out.join('\n'), err, clear: S.clear };
  }
  function complete(S, line) {
    const prefix = line.match(/[^\s|;]*$/)[0],
      before = line.slice(0, line.length - prefix.length);
    const w = before.split(/[|;]/).at(-1).trim().split(/\s+/),
      n = command(w[0]),
      last = lower(w.at(-1));
    let options = names;
    if (before.trim() && !/[|;]\s*$/.test(before)) {
      if (prefix.startsWith('-')) options = parameters(n).map((x) => '-' + x);
      else if (last === '-module' || n === 'Import-Module') options = Object.keys(manual);
      else if (
        last === '-properties' ||
        last === '-property' ||
        last === '-expandproperty'
      ) {
        const source = line.split('|')[0].trim();
        const sample = /ADComputer/i.test(source)
          ? A.computers(S.L)[0]
          : /ADGroup/i.test(source)
            ? A.groupRows(S.L)[0]
            : /AuroraAuth/i.test(source)
              ? A.history[0]
              : A.users(S.L)[0];
        const fields = prefix.split(',').slice(0, -1);
        options = Object.keys(sample).map((x) => [...fields, x].join(','));
      } else if (last === '-zonename') options = [S.L.zone.ZoneName];
      else if (last === '-rrtype') options = ['A', 'CNAME', 'NS', 'SRV'];
      else if (last === '-permissionlevel')
        options = ['GpoRead', 'GpoApply', 'GpoEdit', 'None'];
      else if (last === '-targetname')
        options = [
          'Authenticated Users',
          ...Object.keys(S.L.groups),
          ...A.hosts.map((x) => x[0]),
        ];
      else if (last === '-searchscope') options = ['OneLevel', 'Base', 'Subtree'];
      else if (last === '-allowedprincipals') options = Object.keys(S.L.groups);
      else if (
        n?.includes('LapsAD') &&
        !n.includes('PasswordExpiration') &&
        n !== 'Get-LapsADPassword'
      )
        options = A.units(S.L).map((x) => x.Name);
      else if (last === '-value') options = A.byKey[w.at(-2)]?.options || [];
      else if (n?.includes('AuroraControl')) options = A.rules.map((r) => r.key);
      else if (n?.includes('Group') && last !== '-members')
        options = Object.keys(S.L.groups);
      else if (['-target', '-searchbase', '-path', '-targetpath'].includes(last))
        options = [A.dn, ...A.units(S.L).map((x) => x.DistinguishedName)];
      else if (
        n?.includes('Computer') ||
        last === '-computer' ||
        n?.includes('LapsADPassword')
      )
        options = A.hosts.map((x) => x[0]);
      else if (n?.includes('GP')) options = A.policyRows(S.L).map((x) => x.DisplayName);
      else if (n !== 'Get-Help')
        options = [
          ...Object.keys(S.L.people),
          ...Object.keys(S.L.groups),
          ...Object.keys(A.staff),
          ...A.hosts.map((x) => x[0]),
        ];
    }
    const found = options.filter((x) =>
      lower(x).startsWith(lower(prefix.replace(/^"/, ''))),
    );
    if (!found.length) return null;
    let common = found[0];
    while (common && !found.every((x) => lower(x).startsWith(lower(common))))
      common = common.slice(0, -1);
    return (
      before +
      (found.length === 1 && common.includes(' ') ? '"' + common + '"' : common) +
      (found.length === 1 ? ' ' : '')
    );
  }
  G.ENGINE = {
    api: A,
    createLab: A.create,
    snapshot: A.snapshot,
    restore: A.restore,
    session(L, name) {
      L.R[name] = { out: [] };
      const home = 'C:\\Users\\adm-ql01';
      return { L, name, home, cwd: home, vars: Object.create(null), code: 0 };
    },
    exec,
    complete,
    prompt: (S) => 'PS ' + S.cwd + '> ',
    noHelpKey: true,
    help: (S, line) => help(line),
    classify: (l) =>
      /^Error/.test(l) || errorLines.has(l) ? 'err' : /^OK/.test(l) ? 'okk' : /^PS /.test(l) ? 'ps' : null,
    tabInfo: () => ({ ok: true, label: 'PowerShell · aurora.local' }),
    termBanner:
      'PowerShell 7 · ActiveDirectory, GroupPolicy, LAPS, DnsServer, NetSecurity, ScheduledTasks, ConfigurationManager. Get-Help pour démarrer, Tab pour compléter.',
    consoles: (L) => [
      {
        id: 'ad',
        label: 'Administration AD DS',
        url: A.base + L.ui.route,
        icon: 'shield',
        mount: A.mount,
      },
    ],
  };

  function wildcard(value, pattern) {
    const source = String(pattern)
      .split('*')
      .map((x) => x.replace(/[.*+?^\x24{}()|[\]\\]/g, '\\$&'))
      .join('.*');
    return new RegExp('^' + source + '$', 'i').test(value);
  }
  // Un même schéma alimente l’aide, le contrôle des arguments et la complétion.
  const signature = {
    'Get-ADDomainController': 'Identity Discover Filter',
    'Get-ADReplicationPartnerMetadata': 'Target',
    'Get-ADReplicationFailure': 'Target',
    'Search-ADAccount':
      'UsersOnly ComputersOnly AccountDisabled LockedOut PasswordNeverExpires SearchBase SearchScope',
    'Get-ADGroupMember': 'Identity Recursive',
    'Add-ADGroupMember': 'Identity Members',
    'Remove-ADGroupMember': 'Identity Members',
    'New-ADUser':
      'Name SamAccountName Path DisplayName Description Office Department EmailAddress UserPrincipalName Enabled PasswordNeverExpires AccountNotDelegated',
    'New-ADGroup': 'Name SamAccountName GroupScope GroupCategory Path Description',
    'New-ADOrganizationalUnit': 'Name Path Description',
    'Set-ADUser':
      'Identity DisplayName Description Office Department EmailAddress UserPrincipalName Enabled PasswordNeverExpires AccountNotDelegated AuthenticationPolicySilo KerberosEncryptionType',
    'Set-ADGroup': 'Identity Description ManagedBy',
    'Set-ADComputer': 'Identity Location Description TrustedForDelegation AuthenticationPolicySilo',
    'Set-ADAccountControl': 'Identity Enabled PasswordNeverExpires AccountNotDelegated',
    'Set-ADOrganizationalUnit': 'Identity ProtectedFromAccidentalDeletion Description',
    'Move-ADObject': 'Identity TargetPath',
    'Get-GPO': 'Name Guid All',
    'New-GPO': 'Name Comment',
    'Get-GPPermission': 'Name Guid TargetType TargetName All',
    'Set-GPPermission': 'Name Guid TargetType TargetName PermissionLevel Replace',
    'Get-GPInheritance': 'Target',
    'Set-GPInheritance': 'Target IsBlocked',
    'New-GPLink': 'Name Guid Target LinkEnabled Enforced Order',
    'Set-GPLink': 'Name Guid Target LinkEnabled Enforced Order',
    'Remove-GPLink': 'Name Guid Target',
    'Get-GPRegistryValue': 'Name Guid Key ValueName',
    'Set-GPRegistryValue': 'Name Guid Key ValueName Type Value',
    'Remove-GPRegistryValue': 'Name Guid Key ValueName',
    'Get-GPOReport': 'Name Guid All ReportType Path',
    'Get-GPResultantSetOfPolicy': 'Computer ReportType Path',
    'Backup-GPO': 'Name Guid All Path Comment',
    'Restore-GPO': 'Name Guid BackupId Path',
    'Invoke-GPUpdate': 'Computer RandomDelayInMinutes',
    'Get-LapsADPassword': 'Identity IncludeHistory AsPlainText',
    'Set-LapsADReadPasswordPermission': 'Identity AllowedPrincipals',
    'Set-LapsADResetPasswordPermission': 'Identity AllowedPrincipals',
    'Update-LapsADSchema': '',
    'Get-DnsServerZone': 'Name',
    'Get-DnsServerZoneAging': 'Name',
    'Get-DnsServerResourceRecord': 'ZoneName Name RRType',
    'Add-DnsServerResourceRecordA': 'ZoneName Name IPv4Address TimeToLive',
    'Add-DnsServerResourceRecordCName': 'ZoneName Name HostNameAlias TimeToLive',
    'Remove-DnsServerResourceRecord': 'ZoneName Name RRType RecordData Force',
    'Resolve-DnsName': 'Name Type Server',
    'Get-Command': 'Module Name',
    'Get-Help': 'Name Examples',
    'Get-WinEvent': 'LogName FilterHashtable ComputerName MaxEvents',
    'Get-AuroraControl': 'Name',
    'Set-AuroraControl': 'Name Value',
    'Select-Object': 'Property First Last Skip ExpandProperty Unique',
    'Sort-Object': 'Property Descending Unique',
    'Format-Table': 'Property AutoSize Wrap',
    'Format-List': 'Property',
    'Group-Object': 'Property',
    'Export-Csv': 'Path Delimiter NoTypeInformation Append NoClobber Encoding',
    'ConvertTo-Csv': 'Delimiter NoTypeInformation',
    'Import-Csv': 'Path Delimiter Encoding',
    'Out-File': 'FilePath Append NoClobber Encoding',
    'Set-Location': 'Path',
    'Test-Path': 'Path',
    'Get-Content': 'Path',
    'Get-Module': 'Name',
    'Import-Module': 'Name',
  };
  for (const [k, v] of Object.entries(realSignature)) signature[k] ??= v;
  function parameters(n) {
    const row = entries.find((x) => x.Name === n);
    if (!row) return [];
    const { Module } = row;
    const defaults = ['ActiveDirectory', 'LAPS'].includes(Module) ? 'Identity' : '';
    const list = [signature[n] ?? defaults, 'Verbose'];
    if (
      /^(New|Set|Move|Add|Enable|Disable|Unlock|Remove|Restore|Backup|Invoke|Update|Export|Out)-/.test(
        n,
      )
    )
      list.push('WhatIf Confirm Confirm:$false Confirm:$true PassThru');
    if (Module === 'ActiveDirectory') {
      list.push('Server');
      if (
        /^Get-AD(User|Group|Object|Computer|OrganizationalUnit|ServiceAccount|ReplicationSite|ReplicationSubnet|FineGrainedPasswordPolicy|Trust)$/.test(
          n,
        )
      )
        list.push('Filter SearchBase SearchScope ResultSetSize Properties');
    }
    if (Module === 'GroupPolicy') list.push('Domain Server');
    if (Module === 'DnsServer') list.push('ComputerName');
    if (Module === 'LAPS') list.push('Domain DomainController');
    return list.join(' ').trim().split(/\s+/);
  }
  function validate(n, p) {
    const known = parameters(n).map(lower);
    for (const key of Object.keys(p))
      if (!known.includes(key))
        fail(
          n + ": A parameter cannot be found that matches parameter name '" + key + "'.",
        );
    if (
      (p.filter && p.identity) ||
      (p.all && n !== 'Get-GPPermission' && (p.name || p.guid)) ||
      (p.name && p.guid)
    )
      fail(
        n + ': Parameter set cannot be resolved using the specified named parameters.',
      );
    const server = p.server || p.computername || p.domaincontroller;
    if (server && !/^SRV-AD0[12](\.aurora\.local)?$|^aurora\.local$/i.test(server))
      fail('Unable to contact the server ' + server + '.');
    if (p.domain && !same(p.domain, 'aurora.local'))
      fail('The specified domain either does not exist or could not be contacted.');
  }
  function bool(s) {
    if (/^\$?true$|^yes$|^1$/i.test(s)) return true;
    if (/^\$?false$|^no$|^0$/i.test(s)) return false;
    fail("Cannot convert value '" + s + "' to type 'System.Boolean'.");
  }
  function project(rows, props, defaults) {
    if (props === '*' || (!defaults && !props)) return rows;
    const keys = [...new Set([...(defaults || []), ...(props ? props.split(',') : [])])];
    return rows.map((row) =>
      Object.fromEntries(
        keys.map((k) => {
          const name = A.lookup(row, k);
          if (!name && rows.length && k !== 'Location' && k !== 'ManagedBy')
            fail('One or more properties are invalid. Parameter name: ' + k);
          return [name || k, row[name] ?? ''];
        }),
      ),
    );
  }
  function directoryCommand(S, n, p, pos, input) {
    const L = S.L,
      id = p.identity || pos[0] || input[0]?.DistinguishedName;
    const required = (x) => x || fail(n + ': Missing a mandatory parameter.');
    if (
      (n === 'Set-ADUser' || n === 'Set-ADComputer') &&
      (p.authenticationpolicysilo !== undefined || p.kerberosencryptiontype !== undefined)
    ) {
      const obj = A.object(L, required(id));
      const R = real(L);
      return mutation(S, n, p, () => {
        if (p.authenticationpolicysilo !== undefined) {
          const silo = p.authenticationpolicysilo;
          if (silo && !R.silos[silo])
            fail(n + ": Cannot find an object with identity: '" + silo + "' under: '" + A.dn + "'.");
          R.assigned[obj.Name] = silo || '';
          A.record(L, obj.Name, '—', 'msDS-AssignedAuthNPolicySilo · ' + (silo || '—'), 5136);
          if (!silo && L.v.logon === 'PAW' && ['adm-ql01', 'PAW-01'].includes(obj.Name))
            A.set(L, 'logon', 'Any');
          settle(L);
        }
        if (p.kerberosencryptiontype !== undefined) {
          const types = p.kerberosencryptiontype.split(',').map((x) => x.trim());
          const valid = ['None', 'DES', 'RC4', 'AES128', 'AES256'];
          for (const t of types)
            if (!valid.some((v) => same(v, t)))
              fail("Cannot convert value '" + t + "' to type 'Microsoft.ActiveDirectory.Management.ADKerberosEncryptionType'.");
          if (obj.Name !== 'adm-ql01')
            fail('Garde-fou du labo : la recette Kerberos AES porte sur adm-ql01.');
          const aes = ['AES128', 'AES256'].every((t) => types.some((x) => same(x, t)));
          A.set(L, 'aes', aes && !types.some((x) => same(x, 'RC4') || same(x, 'DES')) ? 'Verified' : 'Unknown');
        }
        delete p.authenticationpolicysilo;
        delete p.kerberosencryptiontype;
        return [];
      });
    }
    const read = (rows, key = 'Name', defaults) => {
      if (p.searchbase) rows = A.searchBase(L, rows, p.searchbase, p.searchscope);
      const found = filter(rows, p, id, key);
      return project(
        p.resultsetsize ? found.slice(0, A.numberIn(p.resultsetsize, 1, 100000)) : found,
        p.properties,
        defaults,
      );
    };
    const base = ['Name', 'SamAccountName', 'ObjectClass', 'DistinguishedName', 'SID'];
    const policy = {
      MinPasswordLength: 14,
      ComplexityEnabled: true,
      LockoutThreshold: 10,
      LockoutDuration: '00:15:00',
      PasswordHistoryCount: 24,
      ReversibleEncryptionEnabled: false,
    };
    const privileged = {
      Name: 'PSO-Administration',
      ...policy,
      MinPasswordLength: 20,
      Precedence: 10,
      AppliesTo: 'Ops-T0',
    };
    const dc = A.hosts.slice(0, 2).map(([Name], i) => ({
      Name,
      HostName: Name + '.aurora.local',
      IPv4Address: A.dnsRows(L, Name, 'A')[0].RecordData,
      IsReadOnly: false,
      IsGlobalCatalog: true,
      Site: i ? 'Stade' : 'Siège',
      Domain: 'aurora.local',
    }));
    switch (n) {
      case 'Get-ADDomain':
        return [
          {
            DNSRoot: 'aurora.local',
            DomainMode: 'Windows2016Domain',
            PDCEmulator: dc[0].HostName,
            RIDMaster: dc[0].HostName,
            InfrastructureMaster: dc[1].HostName,
            DistinguishedName: A.dn,
            NetBIOSName: 'AURORA',
          },
        ];
      case 'Get-ADForest':
        return [
          {
            Name: 'aurora.local',
            Domains: 'aurora.local',
            SchemaMaster: dc[0].HostName,
            DomainNamingMaster: dc[0].HostName,
            ForestMode: 'Windows2016Forest',
            UPNSuffixes: 'aurora-sport.fr',
          },
        ];
      case 'Get-ADRootDSE':
        return [
          {
            defaultNamingContext: A.dn,
            configurationNamingContext: 'CN=Configuration,' + A.dn,
            schemaNamingContext: 'CN=Schema,CN=Configuration,' + A.dn,
            dnsHostName: dc[0].HostName,
            isSynchronized: true,
          },
        ];
      case 'Get-ADDefaultDomainPasswordPolicy':
        return [policy];
      case 'Get-ADFineGrainedPasswordPolicy':
        return read([privileged]);
      case 'Get-ADUserResultantPasswordPolicy':
        return A.members(L, 'Ops-T0').includes(A.find(A.users(L), id).Name)
          ? [privileged]
          : [];
      case 'Get-ADDomainController':
        return p.discover ? [dc[0]] : read(dc);
      case 'Get-ADReplicationPartnerMetadata':
      case 'Get-ADReplicationFailure': {
        const target = dc.find(
          (x) => same(x.Name, p.target) || same(x.HostName, p.target),
        );
        if (!target) fail('The specified directory server was not found.');
        if (n === 'Get-ADReplicationFailure') return [];
        return [
          A.dn,
          'CN=Configuration,' + A.dn,
          'CN=Schema,CN=Configuration,' + A.dn,
        ].map((Partition) => ({
          Server: target.HostName,
          Partner: dc.find((x) => x !== target).HostName,
          Partition,
          LastReplicationSuccess: '2026-12-15 08:55',
          LastReplicationResult: 0,
          ConsecutiveReplicationFailures: 0,
        }));
      }
      case 'Get-ADReplicationSite':
        return read(
          ['Siège', 'Stade', 'Boutique'].map((Name) => ({
            Name,
            DistinguishedName: 'CN=' + Name + ',CN=Sites,CN=Configuration,' + A.dn,
          })),
        );
      case 'Get-ADReplicationSubnet':
        return read(
          ['Siège', 'Stade', 'Boutique'].map((Site, i) => ({
            Name: '10.20.' + i * 10 + '.0/24',
            Site,
          })),
        );
      case 'Get-ADTrust':
        return read([]);
      case 'Get-ADServiceAccount':
        return read([
          {
            Name: 'gmsa-vente',
            ObjectClass: 'msDS-GroupManagedServiceAccount',
            SamAccountName: 'gmsa-vente$',
            Enabled: true,
            DNSHostName: 'gmsa-vente.aurora.local',
            PrincipalsAllowedToRetrieveManagedPassword: 'SRV-VENTE01$',
            DistinguishedName: 'CN=gmsa-vente,CN=Managed Service Accounts,' + A.dn,
          },
          {
            Name: 'provAgentgMSA',
            ObjectClass: 'msDS-GroupManagedServiceAccount',
            SamAccountName: 'provAgentgMSA$',
            Enabled: true,
            DNSHostName: 'provAgentgMSA.aurora.local',
            PrincipalsAllowedToRetrieveManagedPassword: 'SRV-SYNC01$',
            DistinguishedName: 'CN=provAgentgMSA,CN=Managed Service Accounts,' + A.dn,
          },
        ], 'Name', ['DistinguishedName', 'DNSHostName', 'Enabled', 'Name', 'ObjectClass', 'SamAccountName']);
      case 'Get-ADObject':
        return read([...A.objects(L), ...A.units(L)], 'Name', [
          'Name',
          'ObjectClass',
          'DistinguishedName',
        ]);
      case 'Get-ADOrganizationalUnit':
        return read(A.units(L));
      case 'Get-ADComputer':
        return read(A.computers(L), 'Name', [...base, 'Enabled', 'DNSHostName']);
      case 'Get-ADUser':
        return read(A.users(L), 'SamAccountName', [
          ...base,
          'Enabled',
          'UserPrincipalName',
          'DisplayName',
          'Department',
        ]);
      case 'Get-ADGroup':
        return read(A.groupRows(L), 'Name', [...base, 'GroupCategory', 'GroupScope']);
      case 'Get-ADGroupMember': {
        const g = A.find(A.groupRows(L), id).Name,
          rows = A.objects(L);
        return project(
          (p.recursive ? A.members(L, g) : L.groups[g]).map((x) => A.find(rows, x)),
          null,
          base,
        );
      }
      case 'Get-ADAccountAuthorizationGroup':
      case 'Get-ADPrincipalGroupMembership': {
        const names = A.parents(
          L,
          A.object(L, id).Name,
          n === 'Get-ADAccountAuthorizationGroup',
        );
        return A.groupRows(L).filter((x) => names.includes(x.Name));
      }
      case 'Search-ADAccount': {
        if (
          [p.accountdisabled, p.lockedout, p.passwordneverexpires].filter(Boolean)
            .length !== 1 ||
          (p.usersonly && p.computersonly)
        )
          fail('Parameter set cannot be resolved using the specified named parameters.');
        const rows = [
          ...(p.computersonly ? [] : A.users(L)),
          ...(p.usersonly ? [] : A.computers(L)),
        ];
        return A.searchBase(L, rows, p.searchbase, p.searchscope).filter((x) =>
          p.accountdisabled
            ? !x.Enabled
            : p.lockedout
              ? x.LockedOut
              : x.PasswordNeverExpires,
        );
      }
      case 'Add-ADGroupMember':
      case 'Remove-ADGroupMember': {
        const members = required(p.members || pos[1]).split(',');
        return mutation(S, n, p, () => {
          A.membership(L, id, members, n.startsWith('Add'), p.server);
          return p.passthru ? [A.object(L, id)] : [];
        });
      }
      case 'New-ADOrganizationalUnit':
        return mutation(S, n, p, () => {
          const ou = A.newUnit(L, required(p.name || pos[0]), p.path, p.description);
          return p.passthru ? [ou] : [];
        });
      case 'Set-ADOrganizationalUnit':
        return mutation(S, n, p, () => {
          const values = {};
          if (p.description !== undefined) values.Description = p.description;
          if (p.protectedfromaccidentaldeletion !== undefined)
            values.protectedOU = bool(p.protectedfromaccidentaldeletion);
          A.editUnit(L, id, values);
          return p.passthru ? [A.units(L).find((x) => x.Name === A.unit(L, id))] : [];
        });
    }
    const values = {};
    for (const k of [
      'DisplayName',
      'Department',
      'Office',
      'EmailAddress',
      'UserPrincipalName',
      'Description',
      'Location',
      'ManagedBy',
    ])
      if (p[lower(k)] !== undefined) values[k] = p[lower(k)];
    for (const k of ['PasswordNeverExpires', 'AccountNotDelegated'])
      if (p[lower(k)] !== undefined) values[k] = bool(p[lower(k)]);
    if (n === 'Set-ADComputer' && p.trustedfordelegation !== undefined)
      values.TrustedForDelegation = bool(p.trustedfordelegation);
    if (n === 'New-ADUser' || n === 'New-ADGroup') {
      if (n === 'New-ADUser' && p.samaccountname && !p.displayname && p.name)
        values.DisplayName = p.name;
      if (
        n === 'New-ADGroup' &&
        (!same(p.groupscope, 'Global') ||
          (p.groupcategory && !same(p.groupcategory, 'Security')))
      )
        fail('Only Global security groups are supported in this lab.');
      if (p.enabled && bool(p.enabled))
        fail('The account cannot be enabled before password provisioning.');
      return mutation(S, n, p, () => {
        const obj = A.newObject(
          L,
          n === 'New-ADUser' ? 'user' : 'group',
          required(p.samaccountname || p.name || pos[0]),
          p.path,
          values,
        );
        return p.passthru ? [obj] : [];
      });
    }
    const ids =
      p.identity || pos.length
        ? [id]
        : input.map((x) => x.DistinguishedName || x.Name || x);
    if (!ids.length) fail('Supply a value for Identity.');
    return mutation(S, n, p, () => {
      const result = [];
      for (const identity of ids) {
        const obj = A.object(L, identity);
        const expected = {
          'Set-ADUser': 'user',
          'Set-ADGroup': 'group',
          'Set-ADComputer': 'computer',
          'Unlock-ADAccount': 'user',
        }[n];
        if (expected && expected !== obj.ObjectClass)
          fail('The specified object is not a ' + expected + '.');
        if (n === 'Unlock-ADAccount') A.editObject(L, identity, { LockedOut: false });
        else if (n === 'Move-ADObject')
          A.editObject(L, identity, { OU: required(p.targetpath) });
        else if (n === 'Enable-ADAccount' || n === 'Disable-ADAccount')
          A.enable(L, identity, n.startsWith('Enable'));
        else {
          if (!Object.keys(values).length && p.enabled === undefined)
            fail('No writable attribute was specified.');
          if (Object.keys(values).length) A.editObject(L, identity, values);
          if (p.enabled !== undefined) A.enable(L, identity, bool(p.enabled));
        }
        if (p.passthru) result.push(A.object(L, obj.Name));
      }
      return result;
    });
  }

  function groupPolicyCommand(S, n, p, pos) {
    const L = S.L,
      name = p.name || p.guid || pos[0];
    const change = (fn) => mutation(S, n, p, fn);
    const policies = () =>
      p.all ? A.policyRows(L) : filter(A.policyRows(L), p, name, 'DisplayName');
    switch (n) {
      case 'Get-GPO':
        return policies().map((x) => ({
          DisplayName: x.DisplayName,
          DomainName: x.DomainName,
          Owner: x.Owner,
          Id: x.Id,
          GpoStatus: x.GpoStatus,
          Description: x.Description,
          CreationTime: '12/03/2025 09:14:02',
          ModificationTime: '15/12/2026 08:' + String(10 + (x.Version % 50)).padStart(2, '0') + ':41',
          UserVersion: 'AD Version: 0, SysVol Version: 0',
          ComputerVersion: 'AD Version: ' + x.Version + ', SysVol Version: ' + x.Version,
          WmiFilter: '',
        }));
      case 'New-GPO':
        return change(() => [A.addPolicy(L, name, p.comment)]);
      case 'Get-GPPermission': {
        const rows = A.permissions(L, name);
        if (!p.all && !p.targetname) fail('Specify -All or -TargetName and -TargetType.');
        return rows
          .filter((x) => p.all || same(x.Trustee, p.targetname))
          .map((x) => ({
            Trustee: x.Trustee,
            TrusteeType: /^(Authenticated Users)$/.test(x.Trustee) ? 'WellKnownGroup' : A.hosts.some(([h]) => h === x.Trustee) ? 'Computer' : 'Group',
            Permission: x.Permission,
            Inherited: false,
            Denied: false,
          }));
      }
      case 'Set-GPPermission':
        return change(() =>
          A.setPermission(L, name, p.targetname, p.permissionlevel, p.replace),
        );
      case 'Get-GPInheritance': {
        const unit = A.unit(L, p.target || pos[0]);
        const rows = A.inheritance(L, unit);
        const names = (rows) => rows.map((x) => x.DisplayName).join(', ');
        return [
          {
            Name: unit,
            Path: A.ouDn(L, unit),
            GpoInheritanceBlocked: L.policy.blocked.includes(unit),
            GpoLinks: names(rows.filter((x) => !x.Inherited)),
            InheritedGpoLinks: names(rows.filter((x) => !x.Blocked && x.Enabled)),
          },
        ];
      }
      case 'Set-GPInheritance':
        return change(() => A.block(L, p.target, bool(p.isblocked)));
      case 'New-GPLink':
      case 'Remove-GPLink':
      case 'Set-GPLink':
        return change(() => {
          const values = { Order: p.order };
          if (p.linkenabled !== undefined) values.Enabled = bool(p.linkenabled);
          if (p.enforced !== undefined) values.Enforced = bool(p.enforced);
          A.linkPolicy(L, name, p.target, lower(n.split('-')[0]), values);
          return A.links(L).filter(
            (x) => x.Target === A.unit(L, p.target) && same(x.DisplayName, name),
          );
        });
      case 'Get-GPRegistryValue':
        return A.registry(L, name, p.key, p.valuename);
      case 'Set-GPRegistryValue':
      case 'Remove-GPRegistryValue':
        return change(() =>
          A.registry(
            L,
            name,
            p.key,
            p.valuename,
            n.startsWith('Remove') ? null : { Type: p.type, Value: p.value },
          ),
        );
      case 'Backup-GPO':
        return change(() =>
          policies().map((x) =>
            A.backupPolicy(L, x.DisplayName, path(S, p.path), p.comment),
          ),
        );
      case 'Restore-GPO':
        return change(() => {
          const backup = L.policy.backups
            .slice()
            .reverse()
            .find(
              (x) =>
                same(x.Path, path(S, p.path)) &&
                (p.backupid ? same(x.BackupId, p.backupid) : same(x.DisplayName, name)),
            );
          if (!backup) fail('No matching backup was found.');
          A.restorePolicy(L, backup.BackupId);
        });
      case 'Invoke-GPUpdate':
        return change(() => {
          const host = A.find(A.computers(L), p.computer);
          const delay = A.numberIn(p.randomdelayinminutes ?? 10, 0, 44640);
          L.policy.refresh.push({
            Computer: host.Name,
            Delay: delay,
            Sequence: L.rev + 1,
          });
          A.record(L, host.Name, '—', 'GPUpdate · ' + delay + ' min');
          const laps = A.lapsStatus(L, host.Name);
          if (delay === 0 && laps.ready && (!laps.version || laps.expired))
            A.lapsAction(L, host.Name, 'rotate');
        });
      case 'Get-GPOReport':
      case 'Get-GPResultantSetOfPolicy': {
        const data =
          n === 'Get-GPOReport'
            ? policies().map((x) => ({
                ...x,
                Links: A.links(L).filter((r) => r.DisplayName === x.DisplayName),
                Permissions: A.permissions(L, x.DisplayName),
                Registry: A.policy(L, x.DisplayName).registry,
              }))
            : A.rsop(L, p.computer);
        const value = JSON.stringify(data, null, 2)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;');
        if (!/^(xml|html)$/i.test(p.reporttype)) fail('Specify -ReportType Xml or Html.');
        const content = same(p.reporttype, 'Xml')
          ? '<Report>' + value + '</Report>'
          : '<html><body><pre>' + value + '</pre></body></html>';
        if (!p.path) return [content];
        return change(() => {
          const file = path(S, p.path);
          L.files[file] = content;
          A.record(L, file, '—', n);
        });
      }
    }
  }
  function moduleCommand(S, n, p, pos, input) {
    validate(n, p);
    const L = S.L,
      id = p.identity || pos[0],
      name = p.name || pos[0];
    const module = entries.find((x) => x.Name === n).Module;
    if (module === 'ActiveDirectory') return directoryCommand(S, n, p, pos, input);
    if (module === 'GroupPolicy') return groupPolicyCommand(S, n, p, pos);
    if (module === 'LAPS') {
      switch (n) {
        case 'Update-LapsADSchema':
          return mutation(S, n, p, () => A.set(L, 'schema', 'Ready'));
        case 'Set-LapsADComputerSelfPermission':
          return mutation(S, n, p, () => A.grantLaps(L, id, 'SELF', 'LapsWrite'));
        case 'Set-LapsADReadPasswordPermission':
        case 'Set-LapsADResetPasswordPermission':
          return mutation(S, n, p, () => {
            if (!p.allowedprincipals) fail('Specify -AllowedPrincipals.');
            for (const trustee of p.allowedprincipals.split(','))
              A.grantLaps(L, id, trustee, n.includes('Read') ? 'LapsRead' : 'LapsReset');
          });
        case 'Find-LapsADExtendedRights': {
          const unit = A.unit(L, id);
          return [
            {
              ObjectDN: A.ouDn(L, unit),
              ExtendedRightHolders: A.acl(L)
                .filter((x) => x.Target === unit && x.Right === 'LapsRead')
                .map((x) => x.Trustee)
                .join(', '),
            },
          ];
        }
        case 'Set-LapsADPasswordExpirationTime':
          return mutation(S, n, p, () => {
            A.lapsAction(L, id, 'expire');
          });
        case 'Get-LapsADPassword': {
          const status = A.lapsStatus(L, id);
          if (!status.version) return [];
          return [status.updated, ...(p.includehistory ? status.history : [])].map(
            (time, i) => ({
              ComputerName: status.Name,
              PasswordUpdateTime: time,
              ExpirationTimestamp: i ? '' : status.expiration,
              Source: i ? 'EncryptedPasswordHistory' : 'EncryptedPassword',
              Password: '[redacted by simulator]',
              AuthorizedDecryptor: 'AURORA\\Ops-T2',
            }),
          );
        }
      }
    }
    const zone = L.zone;
    switch (n) {
      case 'Resolve-DnsName':
        return A.resolve(L, name)
          .filter((x) => !p.type || same(x.RecordType, p.type))
          .map((x) => ({
            Name: x.HostName + '.aurora.local',
            Type: x.RecordType,
            TTL: x.TimeToLive,
            Section: 'Answer',
            Data: x.RecordData,
          }));
      case 'Get-DnsServerZone': {
        const { ZoneName, ZoneType, IsDsIntegrated, DynamicUpdate, ReplicationScope } =
          A.checkZone(L, name || zone.ZoneName);
        return [{ ZoneName, ZoneType, IsDsIntegrated, DynamicUpdate, ReplicationScope }];
      }
      case 'Get-DnsServerForwarder':
        return [{ IPAddress: zone.forwarders.join(', '), UseRootHint: true, Timeout: 3 }];
      case 'Get-DnsServerZoneAging':
        return [
          {
            ZoneName: A.checkZone(L, name).ZoneName,
            AgingEnabled: false,
            RefreshInterval: '7.00:00:00',
            NoRefreshInterval: '7.00:00:00',
          },
        ];
      case 'Get-DnsServerScavenging':
        return [{ ScavengingState: false, ScavengingInterval: '7.00:00:00' }];
      case 'Get-DnsServerDiagnostics':
        return [
          {
            EnableLoggingToFile: false,
            EnableLogFileRollover: false,
            EnableLoggingForLocalLookupEvent: false,
          },
        ];
      case 'Get-DnsServerStatistics':
        return [
          { ZoneCount: 1, RecordCount: zone.records.length, ZoneSerial: zone.serial },
        ];
    }
    A.checkZone(L, p.zonename);
    if (n === 'Get-DnsServerResourceRecord') {
      const rows = A.dnsRows(L, name, p.rrtype);
      if (name && !rows.length)
        fail('Failed to get resource record ' + name + ' in zone ' + zone.ZoneName + '.');
      return rows;
    }
    const remove = n.startsWith('Remove');
    const type = remove ? p.rrtype : n.endsWith('CName') ? 'CNAME' : 'A';
    let ttl = p.timetolive;
    if (ttl?.includes(':')) {
      const fields = ttl.split(':').map(Number);
      if (fields.length !== 3 || fields.slice(1).some((x) => x > 59))
        fail('Invalid TimeSpan.');
      ttl = fields[0] * 3600 + fields[1] * 60 + fields[2];
    }
    if (p.force) p['confirm:$false'] = true;
    return mutation(S, n, p, () => {
      const rows = A.dnsWrite(
        L,
        name,
        type,
        p.ipv4address || p.hostnamealias || p.recorddata,
        ttl,
        remove,
      );
      return p.passthru ? rows : [];
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);

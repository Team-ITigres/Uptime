/* Uptime · Microsoft 365 et collaboration — les 8 missions (G.LABS).
   Chaque mission part d'un état propre du locataire Aurora (sim.js, X.setups[n]) : pas d'enchaînement caché entre missions.
   Missions 1, 2, 3, 4, 6 et 7 : entièrement réalisables au terminal PowerShell de ADM-QL01 (champ solution, vraies cmdlets).
   Missions 5 et 8 : la console est nécessaire pour une partie (restauration de bibliothèque, Microsoft 365 Backup).
   Toutes les missions ont aussi solutionSteps + solve : la console partage l'état L avec le terminal. */
(function (G) {
'use strict';
const X = G.M365; const { lc, D, H, T0 } = X.util;
const ADM = 'ADM-QL01';
const U = (L, nick) => X.U(L, nick);
const site = (L, path) => X.site(L, X.SP_ROOT + path);
const ev = (L, k, f) => X.hasEv(L, k, f);
const E3 = X.E3, PBI = X.PBI;
// rejoue un script PowerShell (une commande par ligne) dans une session neuve : sert à solve()
const replay = (L, script) => { const S = G.M365.ps.session(L, ADM); for (const l of script.split('\n')) if (l.trim()) G.M365.ps.exec(S, l); };
const sharedOk = (L, nick) => { const m = X.mbx(L, nick + '@' + X.DOMAIN); return !!m && m.type === 'SharedMailbox' && !m.soft; };
const fullTo = (L, mbxSmtp, nick) => { const m = X.mbx(L, mbxSmtp); const u = U(L, nick); return !!m && !!u && m.full.some(f => f.u === u.id); };
const team = L => { const g = L.groups.find(x => x.team && lc(x.name) === 'salon running 2027'); return g ? { g, t: L.tm.teams.find(t => t.gid === g.id) } : null; };
const clientsPol = L => X.meetingPol(L, 'Aurora-Clients');
const holdOf = L => { const c = X.caseOf(L, 'Litige Vertiflex'); return c ? c.holds.find(h => h.enabled && h.rules.length && h.ex.includes('sarah.lambert@' + X.DOMAIN) && h.sp.some(u => lc(u) === lc(X.SP_ROOT + '/sites/ventes'))) : null; };

const SOL = {};
SOL[1] = `Connect-MgGraph -Scopes "User.ReadWrite.All","Group.ReadWrite.All","Organization.Read.All" -NoWelcome
Get-MgSubscribedSku | Select-Object SkuPartNumber, ConsumedUnits, @{n='Achetées';e={$_.PrepaidUnits.Enabled}}
$e3 = Get-MgSubscribedSku | Where-Object SkuPartNumber -eq 'SPE_E3'
$off = Get-MgUser -Filter "accountEnabled eq false" -Property Id,DisplayName,UserPrincipalName,AssignedLicenses -All
$off | Select-Object DisplayName, UserPrincipalName, @{n='Licences';e={$_.AssignedLicenses.Count}}
$partis = $off | Where-Object { $_.AssignedLicenses.SkuId -contains $e3.SkuId -and $_.UserPrincipalName -ne 'factures@aurora-sport.fr' }
$partis | ForEach-Object { Set-MgUserLicense -UserId $_.Id -AddLicenses @() -RemoveLicenses @($e3.SkuId) }
$yammer = $e3.ServicePlans | Where-Object ServicePlanName -eq 'YAMMER_ENTERPRISE'
$grp = Get-MgGroup -Filter "displayName eq 'GRP-Tous-Employes'"
Set-MgGroupLicense -GroupId $grp.Id -AddLicenses @{SkuId = $e3.SkuId; DisabledPlans = @($yammer.ServicePlanId)} -RemoveLicenses @()
$pbi = Get-MgSubscribedSku | Where-Object SkuPartNumber -eq 'POWER_BI_PRO'
Update-MgUser -UserId margaux.dupont@aurora-sport.fr -UsageLocation FR
Update-MgUser -UserId antoine.leroy@aurora-sport.fr -UsageLocation FR
Set-MgUserLicense -UserId margaux.dupont@aurora-sport.fr -AddLicenses @{SkuId = $pbi.SkuId} -RemoveLicenses @()
Set-MgUserLicense -UserId antoine.leroy@aurora-sport.fr -AddLicenses @{SkuId = $pbi.SkuId} -RemoveLicenses @()
Get-MgUser -Filter "department eq 'Service client'" -Property DisplayName,LicenseAssignmentStates -All | Where-Object { $_.LicenseAssignmentStates.State -contains 'Error' }
Get-MgSubscribedSku | Select-Object SkuPartNumber, ConsumedUnits, @{n='Achetées';e={$_.PrepaidUnits.Enabled}}`;
SOL[2] = `Connect-ExchangeOnline -UserPrincipalName adm-quentin@aurora-sport.fr -ShowBanner:$false
Get-EXOMailbox -Identity paul.mercier@aurora-sport.fr -PropertySets Delivery
Set-Mailbox -Identity paul.mercier@aurora-sport.fr -ForwardingSmtpAddress $null -DeliverToMailboxAndForward $false
Set-Mailbox -Identity paul.mercier@aurora-sport.fr -Type Shared
Add-MailboxPermission -Identity paul.mercier@aurora-sport.fr -User isabelle.roux@aurora-sport.fr -AccessRights FullAccess -InheritanceType All -AutoMapping $true
Get-MailboxPermission -Identity paul.mercier@aurora-sport.fr
New-Mailbox -Shared -Name "Service client" -DisplayName "Service client Aurora" -Alias serviceclient -PrimarySmtpAddress serviceclient@aurora-sport.fr
Add-MailboxPermission -Identity serviceclient -User nadia.ziani@aurora-sport.fr -AccessRights FullAccess -InheritanceType All
Add-MailboxPermission -Identity serviceclient -User kevin.morel@aurora-sport.fr -AccessRights FullAccess -InheritanceType All
Add-RecipientPermission -Identity serviceclient -Trustee nadia.ziani@aurora-sport.fr -AccessRights SendAs -Confirm:$false
Set-Mailbox -Identity serviceclient -MessageCopyForSentAsEnabled $true -MessageCopyForSendOnBehalfEnabled $true
Get-RecipientPermission -Identity serviceclient
Connect-MgGraph -Scopes "User.ReadWrite.All","Organization.Read.All" -NoWelcome
$e3 = Get-MgSubscribedSku | Where-Object SkuPartNumber -eq 'SPE_E3'
Set-MgUserLicense -UserId paul.mercier@aurora-sport.fr -AddLicenses @() -RemoveLicenses @($e3.SkuId)
Get-Mailbox -Identity paul.mercier@aurora-sport.fr | Format-List RecipientTypeDetails,ProhibitSendQuota,ForwardingSmtpAddress`;
SOL[3] = `Connect-ExchangeOnline -UserPrincipalName adm-quentin@aurora-sport.fr -ShowBanner:$false
Get-MessageTraceV2 -StartDate (Get-Date).AddDays(-2) -EndDate (Get-Date) -SenderAddress *@ondalis.example
Get-MessageTraceV2 -SenderAddress facturation@ondalis.example -Status Failed | Select-Object -First 1 | Get-MessageTraceDetailV2
Get-TransportRule
Get-TransportRule -Identity "Bloquer les pièces jointes exécutables" | Format-List Name,State,AttachmentExtensionMatchesWords,Comments
Set-TransportRule -Identity "Bloquer les pièces jointes exécutables" -AttachmentExtensionMatchesWords exe,js,vbs,ps1,bat,cmd,scr,msi,zip -Comments "pdf retiré le 14/12 (INC-2291) : bloquait les factures d'Ondalis"
New-OutboundConnector -Name "TLS vers Ondalis" -ConnectorType Partner -RecipientDomains ondalis.example -UseMXRecord $true -TlsSettings DomainValidation -TlsDomain mail.ondalis.example
Get-OutboundConnector | Format-List Name,Enabled,RecipientDomains,TlsSettings,TlsDomain
Get-MessageTraceV2 -SenderAddress camille.dubois@aurora-sport.fr -RecipientAddress *@gmail.example
Get-InboxRule -Mailbox camille.dubois@aurora-sport.fr | Format-List Name,Enabled,Description
Remove-InboxRule -Mailbox camille.dubois@aurora-sport.fr -Identity "Copie perso" -Confirm:$false
Get-HostedOutboundSpamFilterPolicy | Format-List Name,AutoForwardingMode
Set-HostedOutboundSpamFilterPolicy -Identity Default -AutoForwardingMode Off
Set-ExternalInOutlook -Enabled $true
Get-ExternalInOutlook`;
SOL[4] = `Connect-SPOService -Url https://aurorasport-admin.sharepoint.com
Get-SPOTenant | Format-List Sharing*,OneDriveSharingCapability,DefaultSharingLinkType,DefaultLinkPermission,ExternalUserExpi*
Set-SPOTenant -SharingCapability ExternalUserSharingOnly -OneDriveSharingCapability ExistingExternalUserSharingOnly
Set-SPOTenant -SharingDomainRestrictionMode AllowList -SharingAllowedDomainList "studio-kairos.fr ondalis.example infogerance-alpes.fr"
Set-SPOTenant -ExternalUserExpirationRequired $true -ExternalUserExpireInDays 60
Set-SPOTenant -DefaultSharingLinkType Direct -DefaultLinkPermission View
Get-SPOSite -Limit All | Format-Table Url,Title,SharingCapability
Set-SPOSite -Identity https://aurorasport.sharepoint.com/sites/rh -SharingCapability Disabled
New-SPOSite -Url https://aurorasport.sharepoint.com/sites/campagne2027 -Owner camille.dubois@aurora-sport.fr -StorageQuota 51200 -Title "Campagne 2027" -Template SITEPAGEPUBLISHING#0
Set-SPOSite -Identity https://aurorasport.sharepoint.com/sites/campagne2027 -SharingCapability ExternalUserSharingOnly
Get-SPOSite -Identity https://aurorasport.sharepoint.com/sites/campagne2027 | Format-List Url,Owner,StorageQuota,SharingCapability`;
SOL[5] = `Connect-SPOService -Url https://aurorasport-admin.sharepoint.com
Get-SPODeletedSite
Restore-SPODeletedSite -Identity https://aurorasport.sharepoint.com/sites/salonrunning2026
Set-SPOTenant -OrphanedPersonalSitesRetentionPeriod 365
Set-SPOUser -Site https://aurorasport-my.sharepoint.com/personal/paul_mercier_aurora-sport_fr -LoginName isabelle.roux@aurora-sport.fr -IsSiteCollectionAdmin $true
Set-SPOTenant -ConditionalAccessPolicy AllowLimitedAccess`;
SOL[6] = `Connect-MicrosoftTeams
New-Team -DisplayName "Salon Running 2027" -Visibility Private -MailNickName SalonRunning2027 -Owner sarah.lambert@aurora-sport.fr -Description "Préparation du Salon du Running 2027"
$t = Get-Team -DisplayName "Salon Running 2027"
Add-TeamUser -GroupId $t.GroupId -User camille.dubois@aurora-sport.fr
Add-TeamUser -GroupId $t.GroupId -User hugo.bernard@aurora-sport.fr
Add-TeamUser -GroupId $t.GroupId -User chloe.vasseur@aurora-sport.fr
Add-TeamUser -GroupId $t.GroupId -User karim.haddad@aurora-sport.fr
Get-TeamUser -GroupId $t.GroupId
New-TeamChannel -GroupId $t.GroupId -DisplayName "Budget" -MembershipType Private -Owner sarah.lambert@aurora-sport.fr
Add-TeamChannelUser -GroupId $t.GroupId -DisplayName "Budget" -User karim.haddad@aurora-sport.fr
New-TeamChannel -GroupId $t.GroupId -DisplayName "Partenaire Ondalis" -MembershipType Shared -Owner sarah.lambert@aurora-sport.fr
Get-TeamChannel -GroupId $t.GroupId
New-CsTeamsMeetingPolicy -Identity "Aurora-Clients" -AutoAdmittedUsers EveryoneInCompanyExcludingGuests -ExplicitRecordingConsent Enabled -DesignatedPresenterRoleMode OrganizerOnlyUserOverride -AllowPSTNUsersToBypassLobby $false
Grant-CsTeamsMeetingPolicy -Group ventes@aurora-sport.fr -PolicyName "Aurora-Clients" -Rank 1
Get-CsGroupPolicyAssignment -PolicyType TeamsMeetingPolicy
Get-CsTenantFederationConfiguration
Set-CsTenantFederationConfiguration -AllowTeamsConsumer $false -AllowTeamsConsumerInbound $false
Set-CsTenantFederationConfiguration -AllowedDomainsAsAList @{Add="ondalis.example","infogerance-alpes.fr"}
Get-CsTenantFederationConfiguration`;
SOL[7] = `Connect-ExchangeOnline -UserPrincipalName adm-quentin@aurora-sport.fr -ShowBanner:$false
Get-AdminAuditLogConfig | Format-List UnifiedAuditLogIngestionEnabled
Set-AdminAuditLogConfig -UnifiedAuditLogIngestionEnabled $true
Search-UnifiedAuditLog -StartDate 11/20/2026 -EndDate 12/14/2026 -Operations FileDeleted -RecordType SharePointFileOperation -FreeText Vertiflex -ResultSize 100 | Select-Object CreationDate,UserIds,Operations
Connect-IPPSSession -UserPrincipalName adm-quentin@aurora-sport.fr -ShowBanner:$false
New-ComplianceCase -Name "Litige Vertiflex" -Description "Contentieux commercial Vertiflex (demande de Claire André)"
New-CaseHoldPolicy -Name "Conservation Vertiflex" -Case "Litige Vertiflex" -ExchangeLocation sarah.lambert@aurora-sport.fr -SharePointLocation https://aurorasport.sharepoint.com/sites/ventes -Enabled $true
New-CaseHoldRule -Name "Vertiflex - tout le contenu" -Policy "Conservation Vertiflex"
Get-CaseHoldPolicy -Case "Litige Vertiflex" | Format-List Name,Enabled,ExchangeLocation,SharePointLocation,DistributionStatus
New-RetentionCompliancePolicy -Name "Messagerie - 5 ans" -ExchangeLocation All
New-RetentionComplianceRule -Name "Messagerie - 5 ans - règle" -Policy "Messagerie - 5 ans" -RetentionDuration 1825 -RetentionComplianceAction KeepAndDelete -ExpirationDateOption CreationAgeInDays
New-ComplianceTag -Name "Contrat client - 10 ans" -RetentionAction Keep -RetentionDuration 3650 -RetentionType CreationAgeInDays -Comment "Contrats, avenants et bons de commande clients"
New-RetentionCompliancePolicy -Name "Publication contrats" -SharePointLocation All -OneDriveLocation All
New-RetentionComplianceRule -Name "Publication contrats - règle" -Policy "Publication contrats" -PublishComplianceTag "Contrat client - 10 ans"
Get-RetentionCompliancePolicy`;
SOL[8] = `Connect-ExchangeOnline -UserPrincipalName adm-quentin@aurora-sport.fr -ShowBanner:$false
Get-InboxRule -Mailbox camille.dubois@aurora-sport.fr | Format-List Name,Description,ForwardTo,MoveToFolder
Remove-InboxRule -Mailbox camille.dubois@aurora-sport.fr -Identity "." -Confirm:$false
Set-HostedOutboundSpamFilterPolicy -Identity Default -AutoForwardingMode Off
Connect-MgGraph -Scopes "User.ReadWrite.All","Group.ReadWrite.All","Directory.ReadWrite.All","RoleManagement.ReadWrite.Directory" -NoWelcome
Revoke-MgUserSignInSession -UserId camille.dubois@aurora-sport.fr
$o = Get-MgUser -UserId ondalis.support@aurora-sport.fr
Update-MgUser -UserId $o.Id -AccountEnabled:$false
Get-MgRoleManagementDirectoryRoleAssignment -Filter "principalId eq '$($o.Id)'" | ForEach-Object { Remove-MgRoleManagementDirectoryRoleAssignment -UnifiedRoleAssignmentId $_.Id }
$sarah = Get-MgUser -UserId sarah.lambert@aurora-sport.fr
$v = Get-MgGroup -Filter "displayName eq 'Aurora - Ventes'"
New-MgGroupOwner -GroupId $v.Id -DirectoryObjectId $sarah.Id
$s = Get-MgGroup -Filter "displayName eq 'Aurora - Salon 2025'"
New-MgGroupOwner -GroupId $s.Id -DirectoryObjectId $sarah.Id
New-MgGroupLifecyclePolicy -GroupLifetimeInDays 365 -ManagedGroupTypes All -AlternateNotificationEmails "it@aurora-sport.fr"`;

G.LABS = [
// ======================================================================= 1
{ id: 'm365-1', n: 1, title: 'Licences : reprendre la main', level: 'Fondation', mins: 25, tag: 'Licences',
  routers: { [ADM]: {} }, consoles: ['admin'], firstWindow: 't:' + ADM,
  brief: `<p>Lundi matin, Léa (RH) relance : les trois recrues du Service client arrivées vendredi à Lyon n'ont ni Outlook ni Teams, et les deux contrôleurs de gestion créés par Ondalis la semaine dernière n'ont pas Power BI. Le centre d'administration affiche <b>Microsoft 365 E3 : 0 disponible</b>. Ondalis attribuait les licences à la main, une par une, et ne les reprenait jamais.</p>
  <ul><li>Libère les licences E3 encore portées par les <b>comptes désactivés d'anciens salariés</b>. Attention : la boîte partagée <code>factures@</code> pèse 62 Go, elle <b>doit</b> garder sa licence.</li>
  <li>Passe à l'<b>attribution par groupe</b> : Microsoft 365 E3 sur <code>GRP-Tous-Employes</code>, sans Viva Engage (Karim n'en veut pas).</li>
  <li><b>Margaux Dupont</b> et <b>Antoine Leroy</b> reçoivent en plus <b>Power BI Pro</b>, attribuée directement.</li></ul>
  <p>Terminal : <code>ADM-QL01</code>, Microsoft Graph PowerShell. La console (Facturation &gt; Licences) montre le même état.</p>`,
  objectives: [
    { t: 'Les 6 comptes désactivés d\'anciens salariés ne consomment plus de licence Microsoft 365 E3', c: L => (L.m1gone || []).length === 6 && L.m1gone.every(id => { const u = L.users.find(x => x.id === id); return u && !X.userLic(L, u).some(a => a.sku === E3); }) },
    { t: 'Sans casser l\'existant : la boîte partagée Factures fournisseurs (62 Go) garde sa licence E3', c: L => { const u = U(L, 'factures'); return !!u && u.direct.some(a => a.sku === E3); } },
    { t: 'GRP-Tous-Employes porte Microsoft 365 E3 (attribution par groupe) avec Viva Engage désactivé', c: L => { const g = X.resolveGroup(L, 'GRP-Tous-Employes'); const a = g && g.lic.find(x => x.sku === E3); return !!a && a.dis.includes(X.PLANS.YAMMER_ENTERPRISE[0]); } },
    { t: 'Les 3 recrues du Service client et les 2 contrôleurs de gestion ont Microsoft 365 E3 active, sans erreur', c: L => { const ls = X.licState(L); const ids = (L.m1new || []).concat(['margaux.dupont', 'antoine.leroy'].map(n => (U(L, n) || {}).id)); return ids.length === 5 && ids.every(id => { const u = L.users.find(x => x.id === id); return u && X.hasLic(L, u, E3, ls) && !X.userLic(L, u, ls).some(a => a.state === 'Error'); }); } },
    { t: 'Margaux Dupont et Antoine Leroy : emplacement d\'utilisation FR et Power BI Pro attribuée directement', c: L => ['margaux.dupont', 'antoine.leroy'].every(n => { const u = U(L, n); return u && u.ul === 'FR' && u.direct.some(a => a.sku === PBI); }) },
  ],
  hints: [
    'Commence par l\'inventaire : <code>Get-MgSubscribedSku</code> donne <code>ConsumedUnits</code> et, dans <code>PrepaidUnits.Enabled</code>, le nombre acheté. Puis cherche les comptes désactivés : <code>Get-MgUser -Filter "accountEnabled eq false" -All</code>. Sans <code>-Property</code>, <code>AssignedLicenses</code> revient vide : Graph ne renvoie que les propriétés demandées.',
    'Parmi les comptes désactivés, il y a des boîtes partagées et des salles (leurs comptes sont désactivés par nature). Seule <code>factures@</code> porte une licence, et elle en a besoin : au-delà de 50 Go, une boîte partagée doit être licenciée. Filtre-la avec <code>Where-Object</code> avant de retirer quoi que ce soit.',
    'Retrait : <code>Set-MgUserLicense -UserId … -AddLicenses @() -RemoveLicenses @($e3.SkuId)</code>. Les deux paramètres sont obligatoires, même vides. Attribution par groupe : <code>Set-MgGroupLicense -GroupId $grp.Id -AddLicenses @{SkuId = $e3.SkuId; DisabledPlans = @($yammer.ServicePlanId)} -RemoveLicenses @()</code>, où <code>$yammer</code> est le plan <code>YAMMER_ENTERPRISE</code> de <code>$e3.ServicePlans</code>.',
    'Power BI Pro en direct échoue tant que l\'utilisateur n\'a pas d\'emplacement d\'utilisation (« invalid usage location ») : <code>Update-MgUser -UserId margaux.dupont@aurora-sport.fr -UsageLocation FR</code>, puis <code>Set-MgUserLicense … -AddLicenses @{SkuId = $pbi.SkuId} -RemoveLicenses @()</code>. Vérifie enfin les erreurs avec la propriété <code>LicenseAssignmentStates</code>.',
  ],
  solutionSteps: ['Graph : connexion avec <code>User.ReadWrite.All</code>, <code>Group.ReadWrite.All</code>, <code>Organization.Read.All</code>.', 'Retirer E3 aux 6 comptes désactivés d\'anciens salariés (pas à <code>factures@</code>).', 'Attribuer E3 à <code>GRP-Tous-Employes</code> en désactivant le plan <code>YAMMER_ENTERPRISE</code> : les recrues la reçoivent dès que des licences sont libres.', 'Emplacement d\'utilisation FR puis Power BI Pro en direct pour Margaux Dupont et Antoine Leroy.'],
  solve: L => replay(L, SOL[1]),
  solution: { [ADM]: SOL[1] } },
// ======================================================================= 2
{ id: 'm365-2', n: 2, title: 'Le départ de Paul et la boîte du Service client', level: 'Fondation', mins: 25, tag: 'Exchange Online',
  routers: { [ADM]: {} }, consoles: ['exo', 'admin'], firstWindow: 't:' + ADM,
  brief: `<p>Paul Mercier, acheteur à Lyon, a quitté Aurora vendredi ; Julien a désactivé son compte dans l'AD. Isabelle Roux, sa responsable, doit pouvoir lire ses échanges fournisseurs pendant un an. Et en regardant sa boîte, Julien a vu un <b>transfert automatique</b> vers une adresse personnelle.</p>
  <ul><li>Supprime le transfert, <b>convertis la boîte en boîte partagée</b> et donne l'accès total à <b>Isabelle Roux</b>. Ensuite seulement, libère sa licence E3.</li>
  <li>Le Service client veut une adresse commune <code>serviceclient@aurora-sport.fr</code> (« Service client Aurora ») : accès total pour <b>Nadia Ziani</b> et <b>Kevin Morel</b>, « Envoyer en tant que » pour Nadia, et une copie des messages envoyés dans la boîte partagée.</li></ul>
  <p>Terminal <code>ADM-QL01</code> (ExchangeOnlineManagement 3.9) ou Centre d'administration Exchange.</p>`,
  objectives: [
    { t: 'La boîte partagée serviceclient@aurora-sport.fr existe (type SharedMailbox)', c: L => sharedOk(L, 'serviceclient') },
    { t: 'Nadia Ziani et Kevin Morel ont l\'accès total (FullAccess) à la boîte Service client', c: L => fullTo(L, 'serviceclient@' + X.DOMAIN, 'nadia.ziani') && fullTo(L, 'serviceclient@' + X.DOMAIN, 'kevin.morel') },
    { t: 'Nadia peut « Envoyer en tant que » Service client, et ces envois sont copiés dans la boîte partagée', c: L => { const m = X.mbx(L, 'serviceclient@' + X.DOMAIN); const n = U(L, 'nadia.ziani'); return !!m && m.sendAs.includes(n.id) && m.copySentAs; } },
    { t: 'Le transfert de la boîte de Paul vers une adresse personnelle est supprimé', c: L => { const m = X.mbx(L, 'paul.mercier@' + X.DOMAIN); return !!m && !m.fwdSmtp && !m.fwd; } },
    { t: 'La boîte de Paul est une boîte partagée, en accès total pour Isabelle Roux', c: L => sharedOk(L, 'paul.mercier') && fullTo(L, 'paul.mercier@' + X.DOMAIN, 'isabelle.roux') },
    { t: 'Le compte de Paul ne consomme plus de licence E3, sans que sa boîte soit déconnectée', c: L => { const u = U(L, 'paul.mercier'); const m = X.mbx(L, u.upn); return !X.userLic(L, u).some(a => a.sku === E3) && !!m && m.type === 'SharedMailbox' && !m.soft; } },
  ],
  hints: [
    'Regarde d\'abord la boîte de Paul : <code>Get-EXOMailbox -Identity paul.mercier@aurora-sport.fr -PropertySets Delivery</code> affiche <code>ForwardingSmtpAddress</code> et <code>DeliverToMailboxAndForward</code>. Remets-les à zéro avec <code>Set-Mailbox … -ForwardingSmtpAddress $null -DeliverToMailboxAndForward $false</code>.',
    'L\'ordre compte : <b>convertir d\'abord</b> (<code>Set-Mailbox -Identity … -Type Shared</code>), <b>retirer la licence ensuite</b>. Sans licence Exchange, une boîte utilisateur est déconnectée et supprimée au bout de 30 jours. Une boîte partagée de moins de 50 Go n\'a pas besoin de licence.',
    'Accès total : <code>Add-MailboxPermission -Identity … -User … -AccessRights FullAccess -InheritanceType All</code>. « Envoyer en tant que » n\'est pas une permission de boîte en Exchange Online : c\'est <code>Add-RecipientPermission -Identity serviceclient -Trustee nadia.ziani@aurora-sport.fr -AccessRights SendAs -Confirm:$false</code>.',
    'Création : <code>New-Mailbox -Shared -Name "Service client" -DisplayName "Service client Aurora" -Alias serviceclient -PrimarySmtpAddress serviceclient@aurora-sport.fr</code>. Copie des envois : <code>Set-Mailbox -Identity serviceclient -MessageCopyForSentAsEnabled $true</code>. La licence de Paul se retire avec Graph : <code>Set-MgUserLicense … -AddLicenses @() -RemoveLicenses @($e3.SkuId)</code>.',
  ],
  solutionSteps: ['Exchange : supprimer le transfert de Paul, convertir sa boîte en boîte partagée, accès total pour Isabelle Roux.', 'Créer la boîte partagée <code>serviceclient@</code>, accès total pour Nadia et Kevin, « Envoyer en tant que » pour Nadia, copie des éléments envoyés.', 'Graph (ou centre d\'administration Microsoft 365) : retirer la licence E3 de Paul, une fois la boîte convertie.'],
  solve: L => replay(L, SOL[2]),
  solution: { [ADM]: SOL[2] } },
// ======================================================================= 3
{ id: 'm365-3', n: 3, title: 'Les factures d\'Ondalis ne passent plus', level: 'Intermédiaire', mins: 30, tag: 'Flux de messagerie',
  routers: { [ADM]: {} }, consoles: ['exo'], firstWindow: 'c:exo',
  brief: `<p>Ondalis, le prestataire billetterie, appelle la comptabilité : ses factures envoyées à <code>factures@aurora-sport.fr</code> reviennent avec une erreur 550 depuis la semaine dernière. Son contrat impose aussi que <b>les messages qu'Aurora lui envoie soient chiffrés en TLS</b> vers <code>mail.ondalis.example</code>, certificat vérifié.</p>
  <ul><li>Retrouve un message refusé dans le <b>suivi des messages</b> et lis son détail : qui l'a bloqué ?</li>
  <li>Corrige la règle fautive : les PDF doivent passer, les exécutables et scripts (<code>exe, js, vbs, ps1, bat, cmd, scr, msi</code>) restent bloqués.</li>
  <li>Crée le connecteur sortant vers <code>ondalis.example</code> exigé par le contrat.</li>
  <li>En passant, Marion signale qu'un message « Plan média 2027 » est parti vers une adresse Gmail. Coupe le <b>transfert automatique externe</b> pour toute l'organisation, nettoie la règle de boîte responsable et active le <b>marquage « Externe »</b> natif d'Outlook.</li></ul>`,
  objectives: [
    { t: 'Le détail du suivi d\'un message refusé d\'Ondalis a été consulté', c: L => ev(L, 'tracedetail', e => e.status === 'Failed' && /ondalis/.test(e.from)) },
    { t: 'La règle « Bloquer les pièces jointes exécutables » ne bloque plus .pdf mais bloque toujours exe, js, vbs, ps1, bat, cmd, scr et msi', c: L => { const r = X.rule(L, 'Bloquer les pièces jointes exécutables'); return !!r && r.state === 'Enabled' && !r.cond.attExt.includes('pdf') && ['exe', 'js', 'vbs', 'ps1', 'bat', 'cmd', 'scr', 'msi'].every(x => r.cond.attExt.includes(x)); } },
    { t: 'Un connecteur sortant actif vers ondalis.example impose TLS avec validation du domaine mail.ondalis.example', c: L => L.conn.out.some(c => c.enabled && c.domains.includes('ondalis.example') && c.tls === 'DomainValidation' && c.tlsDomain === 'mail.ondalis.example') },
    { t: 'Le transfert automatique vers l\'extérieur est désactivé (stratégie de courrier indésirable sortant par défaut)', c: L => L.outspam[0].autoFwd === 'Off' },
    { t: 'La règle de boîte « Copie perso » de Camille Dubois est supprimée ou désactivée', c: L => { const m = X.mbx(L, 'camille.dubois@' + X.DOMAIN); const r = m && m.rules.find(x => x.name === 'Copie perso'); return !!m && (!r || !r.enabled); } },
    { t: 'Le marquage « Externe » natif d\'Outlook est activé', c: L => L.extTag.enabled },
  ],
  hints: [
    'Suivi des messages : <code>Get-MessageTraceV2 -SenderAddress *@ondalis.example</code> (sans dates, les 48 dernières heures). L\'ancien <code>Get-MessageTrace</code> est retiré depuis septembre 2025. Pour le détail, envoie un résultat <code>Failed</code> dans <code>Get-MessageTraceDetailV2</code> par le pipeline. Dans la console : Flux de courrier &gt; Suivi des messages.',
    'Le détail cite la règle de flux et l\'extension en cause. <code>Get-TransportRule -Identity "…" | Format-List Name,AttachmentExtensionMatchesWords,Comments</code> montre la liste complète. <code>Set-TransportRule … -AttachmentExtensionMatchesWords</code> <b>remplace</b> la liste : redonne toutes les extensions à garder, sans pdf.',
    'Connecteur : <code>New-OutboundConnector -Name "TLS vers Ondalis" -ConnectorType Partner -RecipientDomains ondalis.example -UseMXRecord $true -TlsSettings DomainValidation -TlsDomain mail.ondalis.example</code>. <code>EncryptionOnly</code> chiffre sans vérifier le certificat : ce n\'est pas ce qu\'exige le contrat.',
    'Transfert externe : <code>Set-HostedOutboundSpamFilterPolicy -Identity Default -AutoForwardingMode Off</code>. La règle de Camille se voit avec <code>Get-InboxRule -Mailbox camille.dubois@aurora-sport.fr</code> et s\'enlève avec <code>Remove-InboxRule</code>. Marquage externe : <code>Set-ExternalInOutlook -Enabled $true</code>.',
  ],
  solutionSteps: ['Flux de courrier &gt; Suivi des messages : expéditeur <code>*@ondalis.example</code>, ouvrir un message « Échec » et lire les événements.', 'Flux de courrier &gt; Règles : modifier « Bloquer les pièces jointes exécutables », retirer <code>pdf</code>.', 'Flux de courrier &gt; Connecteurs : Office 365 vers organisation partenaire, domaine <code>ondalis.example</code>, TLS avec certificat émis pour <code>mail.ondalis.example</code>.', 'Courrier indésirable sortant : transfert automatique désactivé ; supprimer la règle « Copie perso » de Camille ; activer le marquage Externe (PowerShell).'],
  solve: L => replay(L, SOL[3]),
  solution: { [ADM]: SOL[3] } },
// ======================================================================= 4
{ id: 'm365-4', n: 4, title: 'Partage externe : refermer les portes', level: 'Intermédiaire', mins: 30, tag: 'SharePoint et OneDrive',
  routers: { [ADM]: {} }, consoles: ['spo', 'admin'], firstWindow: 'c:spo',
  brief: `<p>Marion a fait l'inventaire : <b>212 liens « Tout le monde »</b> actifs, dont un sur le dossier de paie du site RH. Ondalis avait laissé SharePoint et OneDrive grands ouverts « pour que les agences travaillent avec leurs clients ». Camille, elle, a besoin d'un site pour travailler la campagne 2027 avec le Studio Kairos.</p>
  <ul><li>Organisation : SharePoint limité aux <b>invités nouveaux et existants</b>, OneDrive aux <b>invités existants</b>, et seulement vers <code>studio-kairos.fr</code>, <code>ondalis.example</code>, <code>infogerance-alpes.fr</code>.</li>
  <li>Les accès invités expirent au bout de <b>60 jours</b> ; le lien proposé par défaut vise des <b>personnes spécifiques</b>, en <b>lecture</b>.</li>
  <li>Site RH : <b>aucun</b> partage externe. Nouveau site de communication <b>Campagne 2027</b> (<code>/sites/campagne2027</code>) pour Camille, <b>50 Go</b>, ouvert aux invités.</li></ul>`,
  objectives: [
    { t: 'SharePoint : partage externe limité aux invités nouveaux et existants (plus de liens « Tout le monde »)', c: L => L.spo.tenant.sharing === 'ExternalUserSharingOnly' },
    { t: 'OneDrive : partage limité aux invités existants', c: L => L.spo.tenant.odSharing === 'ExistingExternalUserSharingOnly' },
    { t: 'Partage externe autorisé uniquement vers studio-kairos.fr, ondalis.example et infogerance-alpes.fr', c: L => { const t = L.spo.tenant; const d = t.allowDomains.split(' ').filter(Boolean).sort().join(' '); return t.domainMode === 'AllowList' && d === 'infogerance-alpes.fr ondalis.example studio-kairos.fr'; } },
    { t: 'Les accès invités expirent automatiquement au bout de 60 jours au plus', c: L => L.spo.tenant.expireReq && L.spo.tenant.expireDays <= 60 },
    { t: 'Lien par défaut : personnes spécifiques, autorisation « Afficher »', c: L => L.spo.tenant.linkType === 'Direct' && L.spo.tenant.linkPerm === 'View' },
    { t: 'Site Ressources humaines : aucun partage externe', c: L => { const s = site(L, '/sites/rh'); return !!s && s.sharing === 'Disabled'; } },
    { t: 'Site Campagne 2027 (/sites/campagne2027) : propriétaire Camille Dubois, quota 50 Go, ouvert aux invités', c: L => { const s = site(L, '/sites/campagne2027'); return !!s && s.owner === 'camille.dubois@' + X.DOMAIN && s.quotaMB === 51200 && s.sharing === 'ExternalUserSharingOnly'; } },
  ],
  hints: [
    'Console : Stratégies &gt; <b>Partage</b>. Les deux curseurs SharePoint et OneDrive vont de « Tout le monde » à « Seules les personnes de votre organisation ». Au terminal, les valeurs s\'appellent <code>ExternalUserAndGuestSharing</code> (Tout le monde), <code>ExternalUserSharingOnly</code> (invités nouveaux et existants), <code>ExistingExternalUserSharingOnly</code> et <code>Disabled</code>.',
    'Même page, <b>Paramètres avancés pour le partage externe</b> : « Limiter le partage externe par domaine » (liste d\'autorisation) et « L\'accès invité à un site ou à OneDrive expirera automatiquement… ». En PowerShell : <code>-SharingDomainRestrictionMode AllowList -SharingAllowedDomainList "a.fr b.fr"</code> (domaines séparés par des espaces).',
    'Lien par défaut : <code>Set-SPOTenant -DefaultSharingLinkType Direct -DefaultLinkPermission View</code>. Un site ne peut jamais être plus ouvert que l\'organisation : ferme d\'abord en haut, puis règle chaque site (Sites actifs &gt; site &gt; <b>Paramètres</b> &gt; Partage externe, ou <code>Set-SPOSite -SharingCapability</code>).',
    'Nouveau site : Sites actifs &gt; <b>Créer</b> &gt; Site de communication, ou <code>New-SPOSite -Url https://aurorasport.sharepoint.com/sites/campagne2027 -Owner camille.dubois@aurora-sport.fr -StorageQuota 51200 -Title "Campagne 2027" -Template SITEPAGEPUBLISHING#0</code>. Le quota est en Mo : 50 Go = 51200.',
  ],
  solutionSteps: ['Stratégies &gt; Partage : SharePoint « Invités nouveaux et existants », OneDrive « Invités existants ».', 'Paramètres avancés : liste d\'autorisation <code>studio-kairos.fr</code>, <code>ondalis.example</code>, <code>infogerance-alpes.fr</code> ; expiration des invités à 60 jours.', 'Liens de fichiers et dossiers : « Personnes spécifiques », autorisation « Afficher ».', 'Sites actifs : site RH en « Seules les personnes de votre organisation » ; créer le site de communication Campagne 2027 (Camille, 50 Go), partage « Invités nouveaux et existants ».'],
  solve: L => replay(L, SOL[4]),
  solution: { [ADM]: SOL[4] } },
// ======================================================================= 5
{ id: 'm365-5', n: 5, title: 'Restaurer sans paniquer', level: 'Intermédiaire', mins: 25, tag: 'Restauration',
  routers: { [ADM]: {} }, consoles: ['spo', 'admin'], firstWindow: 'c:spo',
  brief: `<p>Trois demandes tombent le même matin.</p>
  <ul><li>Sarah : le site <b>Salon Running 2026</b> a disparu. Emma, stagiaire partie depuis, l'a supprimé il y a onze jours en « faisant du ménage ».</li>
  <li>Camille : hier à 9 h 30 (heure de Paris), une synchronisation OneDrive défaillante a renommé <b>1 311 fichiers</b> de la bibliothèque <i>Documents</i> du site <b>Aurora - Communication</b>. Restaure la bibliothèque à un instant <b>juste avant</b> l'incident, pas une semaine avant.</li>
  <li>Isabelle Roux doit récupérer les fichiers OneDrive de Paul Mercier, dont le compte est désactivé et sans licence : donne-lui l'accès administrateur à son OneDrive, et porte à <b>365 jours</b> la conservation des OneDrive des comptes supprimés (30 par défaut).</li></ul>
  <p>Marion ajoute une demande de sécurité : sur les appareils non gérés, SharePoint et OneDrive doivent passer en <b>accès web limité</b> (ni téléchargement, ni synchronisation).</p>`,
  objectives: [
    { t: 'Le site « Salon Running 2026 » supprimé est restauré', c: L => !!site(L, '/sites/salonrunning2026') },
    { t: 'La bibliothèque Documents du site Communication est restaurée à un instant antérieur à l\'incident, de moins de 6 heures', c: L => { const b = L.spo.lib; return b.restoredTo > 0 && b.restoredTo < b.incidentAt && b.incidentAt - b.restoredTo <= 6 * H; } },
    { t: 'Les OneDrive des comptes supprimés sont conservés au moins 365 jours', c: L => L.spo.tenant.orphanDays >= 365 },
    { t: 'Isabelle Roux est administratrice du OneDrive de Paul Mercier', c: L => { const s = X.site(L, X.odUrl('paul.mercier@' + X.DOMAIN)); return !!s && s.admins.includes('isabelle.roux@' + X.DOMAIN); } },
    { t: 'Appareils non gérés : accès web limité pour SharePoint et OneDrive', c: L => L.spo.tenant.cap === 'AllowLimitedAccess' },
  ],
  hints: [
    'Un site supprimé reste <b>93 jours</b> dans la corbeille de l\'organisation : Centre d\'administration SharePoint &gt; Sites &gt; <b>Sites supprimés</b> &gt; Restaurer. Au terminal : <code>Get-SPODeletedSite</code> puis <code>Restore-SPODeletedSite -Identity &lt;url&gt;</code>.',
    'La restauration d\'une bibliothèque se fait depuis le site lui-même : Sites actifs &gt; Aurora - Communication &gt; <b>Ouvrir le site</b> &gt; Paramètres de la bibliothèque &gt; <b>Restaurer cette bibliothèque</b>. Choisis « Date et heure personnalisées » et repère sur le graphique le pic d\'activité de l\'incident : vise juste avant, à 9 h 00. Les heures du sélecteur sont en heure de Paris.',
    'Conservation des OneDrive orphelins : Paramètres &gt; <b>Rétention OneDrive</b> (ou <code>Set-SPOTenant -OrphanedPersonalSitesRetentionPeriod 365</code>, entre 30 et 3650 jours). Accès d\'Isabelle : centre d\'administration Microsoft 365 &gt; utilisateur Paul &gt; OneDrive &gt; « Accès aux fichiers », ou <code>Set-SPOUser -Site &lt;url du OneDrive&gt; -LoginName … -IsSiteCollectionAdmin $true</code>.',
    'Accès limité : Stratégies &gt; <b>Contrôle d\'accès</b> &gt; Appareils non gérés &gt; « Autoriser l\'accès limité, web uniquement », ou <code>Set-SPOTenant -ConditionalAccessPolicy AllowLimitedAccess</code>. Côté Entra ID, cela crée une stratégie d\'accès conditionnel avec restrictions appliquées par l\'application.',
  ],
  solutionSteps: ['Sites supprimés : restaurer <b>Salon Running 2026</b>.', 'Site Aurora - Communication &gt; Restaurer cette bibliothèque &gt; date personnalisée 13/12 à 9 h 00 (avant le pic de 9 h 30) &gt; Restaurer.', 'Paramètres &gt; Rétention OneDrive : 365 jours ; OneDrive de Paul : Isabelle Roux administratrice.', 'Contrôle d\'accès &gt; Appareils non gérés : accès limité, web uniquement.'],
  solve: L => { replay(L, SOL[5]); X.restoreLibrary(L, L.spo.lib.incidentAt - 30 * 60000); },
  solution: { [ADM]: SOL[5] } },
// ======================================================================= 6
{ id: 'm365-6', n: 6, title: 'Une équipe pour le Salon du Running', level: 'Avancé', mins: 35, tag: 'Teams',
  routers: { [ADM]: {} }, consoles: ['teams', 'admin'], firstWindow: 't:' + ADM,
  brief: `<p>Sarah pilote le <b>Salon du Running 2027</b>. Elle veut une équipe Teams privée, un canal réservé au budget, et un espace partagé avec Ondalis qui gère la billetterie… sans lui donner accès au reste de l'équipe. Karim, de son côté, veut cadrer les réunions avec les clients et fermer Teams aux inconnus.</p>
  <ul><li>Équipe privée <b>Salon Running 2027</b>, propriétaire <b>Sarah Lambert</b>, membres Camille Dubois, Hugo Bernard, Chloé Vasseur et Karim Haddad.</li>
  <li>Canal privé <b>Budget</b> réservé à Sarah et Karim ; canal partagé <b>Partenaire Ondalis</b>.</li>
  <li>Stratégie de réunion <b>Aurora-Clients</b> pour le groupe <code>ventes@aurora-sport.fr</code> (rang 1) : salle d'attente pour toute personne extérieure à Aurora (invités compris), consentement explicite à l'enregistrement, seul l'organisateur présente par défaut, pas de contournement de la salle d'attente par téléphone.</li>
  <li>Accès externe : <b>fédération limitée</b> à <code>ondalis.example</code> et <code>infogerance-alpes.fr</code>, comptes Teams personnels bloqués dans les deux sens.</li></ul>`,
  objectives: [
    { t: 'L\'équipe privée « Salon Running 2027 » existe, avec Sarah Lambert comme propriétaire', c: L => { const x = team(L); return !!x && x.g.vis === 'Private' && x.g.owners.includes(U(L, 'sarah.lambert').id); } },
    { t: 'Camille Dubois, Hugo Bernard, Chloé Vasseur et Karim Haddad en sont membres', c: L => { const x = team(L); return !!x && ['camille.dubois', 'hugo.bernard', 'chloe.vasseur', 'karim.haddad'].every(n => X.isMember(L, x.g, U(L, n).id)); } },
    { t: 'Canal privé « Budget » : Sarah Lambert et Karim Haddad, et personne d\'autre', c: L => { const x = team(L); const c = x && x.t.channels.find(ch => ch.name === 'Budget'); if (!c || c.type !== 'Private') return false; const want = [U(L, 'sarah.lambert').id, U(L, 'karim.haddad').id].sort(); return c.members.slice().sort().join() === want.join(); } },
    { t: 'Canal partagé « Partenaire Ondalis » créé dans l\'équipe', c: L => { const x = team(L); return !!x && x.t.channels.some(ch => ch.name === 'Partenaire Ondalis' && ch.type === 'Shared'); } },
    { t: 'Stratégie de réunion Aurora-Clients : salle d\'attente hors Aurora, consentement à l\'enregistrement, organisateur seul présentateur, pas de contournement téléphonique', c: L => { const p = clientsPol(L); return !!p && p.AutoAdmittedUsers === 'EveryoneInCompanyExcludingGuests' && p.ExplicitRecordingConsent === 'Enabled' && p.DesignatedPresenterRoleMode === 'OrganizerOnlyUserOverride' && p.AllowPSTNUsersToBypassLobby === false; } },
    { t: 'Aurora-Clients est attribuée au groupe ventes@aurora-sport.fr (rang 1)', c: L => { const g = X.resolveGroup(L, 'ventes@' + X.DOMAIN); return L.tm.groupPol.some(x => x.gid === g.id && x.policy === 'Aurora-Clients' && x.rank === 1); } },
    { t: 'Accès externe limité à ondalis.example et infogerance-alpes.fr, comptes Teams personnels bloqués', c: L => { const f = L.tm.fed; return f.AllowFederatedUsers && f.AllowedDomains === 'List' && f.allow.slice().sort().join() === 'infogerance-alpes.fr,ondalis.example' && !f.AllowTeamsConsumer && !f.AllowTeamsConsumerInbound; } },
  ],
  hints: [
    '<code>Connect-MicrosoftTeams</code>, puis <code>New-Team -DisplayName "Salon Running 2027" -Visibility Private -MailNickName SalonRunning2027 -Owner sarah.lambert@aurora-sport.fr</code>. Garde l\'équipe dans une variable : <code>$t = Get-Team -DisplayName "Salon Running 2027"</code>, puis <code>Add-TeamUser -GroupId $t.GroupId -User …</code>.',
    'Un canal privé ou partagé exige un propriétaire : <code>New-TeamChannel -GroupId $t.GroupId -DisplayName "Budget" -MembershipType Private -Owner sarah.lambert@aurora-sport.fr</code>. On n\'ajoute à un canal privé que des <b>membres de l\'équipe</b> : si l\'ajout de Karim échoue, vérifie qu\'il est bien dans l\'équipe.',
    'Stratégie : <code>New-CsTeamsMeetingPolicy -Identity "Aurora-Clients" -AutoAdmittedUsers EveryoneInCompanyExcludingGuests -ExplicitRecordingConsent Enabled -DesignatedPresenterRoleMode OrganizerOnlyUserOverride -AllowPSTNUsersToBypassLobby $false</code>. Attribution au groupe : <code>Grant-CsTeamsMeetingPolicy -Group ventes@aurora-sport.fr -PolicyName "Aurora-Clients" -Rank 1</code>.',
    'Accès externe : <code>Set-CsTenantFederationConfiguration -AllowTeamsConsumer $false -AllowTeamsConsumerInbound $false</code>, puis <code>-AllowedDomainsAsAList @{Add="ondalis.example","infogerance-alpes.fr"}</code>. Dans le Centre d\'administration Teams : Utilisateurs &gt; Accès externe.',
  ],
  solutionSteps: ['Teams &gt; Gérer les équipes &gt; Ajouter : « Salon Running 2027 », privée, Sarah propriétaire ; ajouter les quatre membres.', 'Canaux : « Budget » (privé, Sarah propriétaire, ajouter Karim) et « Partenaire Ondalis » (partagé).', 'Réunions &gt; Stratégies de réunion &gt; Ajouter « Aurora-Clients » ; Attribution de stratégie de groupe &gt; ventes@, rang 1.', 'Utilisateurs &gt; Accès externe : autoriser uniquement les domaines Ondalis et Infogérance Alpes, désactiver les comptes Teams non gérés par une organisation.'],
  solve: L => replay(L, SOL[6]),
  solution: { [ADM]: SOL[6] } },
// ======================================================================= 7
{ id: 'm365-7', n: 7, title: 'Le litige Vertiflex', level: 'Avancé', mins: 35, tag: 'Purview',
  routers: { [ADM]: {} }, consoles: ['purview', 'exo'], firstWindow: 't:' + ADM,
  brief: `<p>Claire André, responsable juridique, reçoit une mise en demeure : le client <b>Vertiflex</b> conteste un contrat-cadre signé avec Sarah Lambert. Elle demande de <b>geler toute la correspondance et les documents</b> liés, et de savoir si des pièces ont été supprimées. Problème : Marion découvre qu'Ondalis a <b>désactivé le journal d'audit</b> il y a deux semaines « pour réduire le bruit ».</p>
  <ul><li>Réactive l'ingestion du journal d'audit unifié, puis recherche les suppressions de fichiers (<code>FileDeleted</code>) liées à Vertiflex.</li>
  <li>Crée l'affaire eDiscovery <b>Litige Vertiflex</b> et place en conservation la boîte de Sarah et le site <code>/sites/ventes</code>.</li>
  <li>Profites-en pour poser la gouvernance demandée par Claire : toutes les boîtes conservées <b>5 ans puis supprimées</b>, et une étiquette <b>Contrat client - 10 ans</b> publiée sur SharePoint et OneDrive.</li></ul>`,
  objectives: [
    { t: 'L\'ingestion du journal d\'audit unifié est réactivée', c: L => L.pv.audit === true },
    { t: 'Une recherche d\'audit sur FileDeleted a retrouvé les suppressions liées à Vertiflex', c: L => ev(L, 'auditsearch', e => /filedeleted/i.test(e.ops) && e.n > 0) },
    { t: 'L\'affaire eDiscovery « Litige Vertiflex » est créée et active', c: L => { const c = X.caseOf(L, 'Litige Vertiflex'); return !!c && c.status === 'Active'; } },
    { t: 'Conservation activée dans l\'affaire : boîte de Sarah Lambert et site Ventes, avec sa règle', c: L => !!holdOf(L) },
    { t: 'Stratégie de rétention sur toutes les boîtes : conserver 1 825 jours puis supprimer', c: L => L.pv.ret.some(p => p.enabled && (p.loc.Exchange || []).includes('All') && p.rules.some(r => r.duration === 1825 && r.action === 'KeepAndDelete')) },
    { t: 'Étiquette « Contrat client - 10 ans » (conserver 3 650 jours) publiée sur SharePoint', c: L => { const t = L.pv.tags.find(x => x.name === 'Contrat client - 10 ans'); return !!t && t.action === 'Keep' && t.duration === 3650 && L.pv.ret.some(p => (p.loc.SharePoint || []).length && p.rules.some(r => (r.publish || []).includes(t.name))); } },
  ],
  hints: [
    'L\'audit se règle dans <b>Exchange Online PowerShell</b> (pas dans la session Security & Compliance) : <code>Get-AdminAuditLogConfig | Format-List UnifiedAuditLogIngestionEnabled</code>, puis <code>Set-AdminAuditLogConfig -UnifiedAuditLogIngestionEnabled $true</code>. Les événements de la période coupée sont perdus, pas ceux d\'avant.',
    'Recherche : <code>Search-UnifiedAuditLog -StartDate 11/20/2026 -EndDate 12/14/2026 -Operations FileDeleted -FreeText Vertiflex</code>. Les dates passées en paramètre se lisent en culture invariante : mois/jour/année. Dans le portail : Solutions &gt; Audit &gt; Nouvelle recherche.',
    'eDiscovery : <code>Connect-IPPSSession</code>, puis <code>New-ComplianceCase -Name "Litige Vertiflex"</code>, <code>New-CaseHoldPolicy -Name … -Case "Litige Vertiflex" -ExchangeLocation sarah.lambert@aurora-sport.fr -SharePointLocation https://aurorasport.sharepoint.com/sites/ventes</code>. Une conservation n\'agit qu\'avec sa règle : <code>New-CaseHoldRule -Name … -Policy …</code> (sans requête, tout est conservé).',
    'Rétention : <code>New-RetentionCompliancePolicy -Name "Messagerie - 5 ans" -ExchangeLocation All</code> puis <code>New-RetentionComplianceRule -Policy … -RetentionDuration 1825 -RetentionComplianceAction KeepAndDelete</code>. Étiquette : <code>New-ComplianceTag -RetentionAction Keep -RetentionDuration 3650 …</code>, publiée par une stratégie distincte avec <code>-PublishComplianceTag</code>.',
  ],
  solutionSteps: ['Audit : réactiver l\'enregistrement (bannière de la page Audit), puis Nouvelle recherche sur FileDeleted, mot-clé Vertiflex.', 'eDiscovery &gt; Cas &gt; Créer un cas « Litige Vertiflex » &gt; Conservations &gt; Nouvelle stratégie : boîte de Sarah + site Ventes.', 'Gestion du cycle de vie des données &gt; Stratégies de rétention : Exchange, toutes les boîtes, 5 ans puis suppression.', 'Gestion des enregistrements &gt; Étiquettes : « Contrat client - 10 ans », puis Stratégies d\'étiquettes &gt; Publier sur SharePoint et OneDrive.'],
  solve: L => replay(L, SOL[7]),
  solution: { [ADM]: SOL[7] } },
// ======================================================================= 8
{ id: 'm365-8', n: 8, title: 'Fin de contrat Ondalis : l\'audit du locataire', level: 'Avancé', mins: 40, tag: 'Boss',
  routers: { [ADM]: {} }, consoles: ['admin', 'exo', 'spo', 'teams', 'purview'], firstWindow: 'c:admin',
  brief: `<p>Le contrat d'infogérance d'Ondalis se termine vendredi. Karim te confie l'audit complet du locataire avant la réunion de clôture. En une matinée, trois alertes et deux chantiers de gouvernance :</p>
  <ul><li><b>Compromission</b> : la boîte de Camille Dubois porte une règle nommée « . » qui transfère vers une adresse Outlook.com tout message contenant <i>facture</i>, <i>virement</i> ou <i>IBAN</i>, puis le cache dans un dossier. Supprime la règle, révoque ses sessions et coupe le transfert automatique externe.</li>
  <li><b>Compte fantôme</b> : <code>ondalis.support@aurora-sport.fr</code> est encore Administrateur Exchange et Administrateur SharePoint. Bloque-le et retire-lui tous ses rôles.</li>
  <li><b>Groupes orphelins</b> : « Aurora - Ventes » et « Aurora - Salon 2025 » n'ont plus de propriétaire ; donne-leur Sarah Lambert.</li>
  <li><b>Cycle de vie</b> : expiration des groupes Microsoft 365 au bout de <b>365 jours</b>, notifications des groupes sans propriétaire à <code>it@aurora-sport.fr</code>.</li>
  <li><b>Sauvegarde</b> : active une stratégie <b>Microsoft 365 Backup</b> pour Exchange couvrant les boîtes de la Direction.</li></ul>`,
  objectives: [
    { t: 'La règle de boîte « . » de Camille Dubois est supprimée', c: L => { const m = X.mbx(L, 'camille.dubois@' + X.DOMAIN); return !!m && !m.rules.some(r => r.name === '.'); } },
    { t: 'Les sessions de Camille sont révoquées et le transfert automatique externe est désactivé', c: L => U(L, 'camille.dubois').revokedAt >= T0 && L.outspam[0].autoFwd === 'Off' },
    { t: 'Le compte ondalis.support est bloqué et n\'a plus aucun rôle d\'administrateur', c: L => { const o = U(L, 'ondalis.support'); return !!o && !o.enabled && !o.roles.length; } },
    { t: '« Aurora - Ventes » et « Aurora - Salon 2025 » ont Sarah Lambert pour propriétaire', c: L => ['Aurora - Ventes', 'Aurora - Salon 2025'].every(n => X.resolveGroup(L, n).owners.includes(U(L, 'sarah.lambert').id)) },
    { t: 'Expiration des groupes Microsoft 365 : 365 jours au plus, tous les groupes, notifications à it@aurora-sport.fr', c: L => !!L.lifecycle && L.lifecycle.days <= 365 && L.lifecycle.types === 'All' && /it@aurora-sport\.fr/i.test(L.lifecycle.mail) },
    { t: 'Microsoft 365 Backup : une stratégie Exchange active protège les boîtes de Karim Haddad et Sophie Marchand', c: L => L.backup.policies.some(p => p.service === 'Exchange' && p.status === 'Active' && ['karim.haddad', 'sophie.marchand'].every(n => p.items.includes(n + '@' + X.DOMAIN))) },
  ],
  hints: [
    'Ordre d\'un incident de messagerie : d\'abord contenir (supprimer la règle, couper le transfert, révoquer les sessions), ensuite enquêter. Règle : Exchange &gt; boîte de Camille, ou <code>Get-InboxRule -Mailbox camille.dubois@aurora-sport.fr</code> puis <code>Remove-InboxRule -Identity "."</code>. Sessions : utilisateur &gt; « Se déconnecter de toutes les sessions », ou <code>Revoke-MgUserSignInSession</code>.',
    'Centre d\'administration Microsoft 365 &gt; Utilisateurs actifs &gt; Ondalis Support : « Bloquer la connexion », puis « Gérer les rôles » &gt; Utilisateur (pas d\'accès au Centre d\'administration). Au terminal : <code>Update-MgUser -AccountEnabled:$false</code> et <code>Get-MgRoleManagementDirectoryRoleAssignment -Filter "principalId eq \'…\'"</code> envoyé dans <code>Remove-MgRoleManagementDirectoryRoleAssignment</code>.',
    'Équipes et groupes &gt; Équipes et groupes actifs &gt; groupe &gt; Membres &gt; Propriétaires, ou <code>New-MgGroupOwner -GroupId $g.Id -DirectoryObjectId $sarah.Id</code>. L\'expiration se règle avec <code>New-MgGroupLifecyclePolicy -GroupLifetimeInDays 365 -ManagedGroupTypes All -AlternateNotificationEmails "it@aurora-sport.fr"</code>.',
    'Microsoft 365 Backup : Paramètres &gt; <b>Microsoft 365 Backup</b> &gt; Exchange &gt; Configurer, ajoute les boîtes de la Direction (Karim Haddad, Sophie Marchand…). La facturation à l\'utilisation est déjà reliée à l\'abonnement Azure d\'Aurora. C\'est la seule étape sans équivalent dans tes modules PowerShell.',
  ],
  solutionSteps: ['Exchange : supprimer la règle « . » de Camille ; courrier indésirable sortant en « Désactivé » pour le transfert automatique.', 'Utilisateur Camille : se déconnecter de toutes les sessions ; Ondalis Support : bloquer la connexion et retirer ses rôles.', 'Groupes « Aurora - Ventes » et « Aurora - Salon 2025 » : ajouter Sarah Lambert comme propriétaire ; stratégie d\'expiration 365 jours (Graph).', 'Paramètres &gt; Microsoft 365 Backup &gt; Exchange : protéger les boîtes de la Direction.'],
  solve: L => { replay(L, SOL[8]); X.newBackupPolicy(L, { service: 'Exchange', items: L.users.filter(u => u.dept === 'Direction' && u.mbx).map(u => u.upn) }); },
  solution: { [ADM]: SOL[8] } },
];
})(typeof window !== 'undefined' ? window : globalThis);

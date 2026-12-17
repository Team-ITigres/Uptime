(function (G) {
'use strict';
// Les huit missions du socle Windows Server d'Aurora. Chaque objectif lit l'état du modèle (G.WS), jamais la frappe.
const W = G.WS;
const OU = (p) => p + ',DC=aurora,DC=local';
const has = (list, items) => Array.isArray(list) && items.every((x) => list.includes(x)) && list.length === items.length;
const dc1 = (L) => L.dhcp['SRV-AD01'], dc2 = (L) => L.dhcp['SRV-AD02'];
const regOf = (g, key, val) => (g ? g.reg.find((r) => r.side === 'c' && W.same(r.key, key) && W.same(r.val, val)) : null);
const ap = (L, h) => L.applied[h] || {};
const uApplied = (L, h, gpo) => ((ap(L, h).u || {}).applied || []).some((a) => a.n === gpo);
const BASE_GPOS = ['Default Domain Policy', 'Default Domain Controllers Policy', 'GPO-Postes-Securite', 'GPO-Postes-WSUS', 'GPO-Serveurs-WSUS', 'GPO-Utilisateurs-Bureau', 'GPO-Support-Lecteurs', 'GPO-Caisses-Kiosque'];
const ACAD = '10.10.60.0';
const solve = (n, extra) => (L) => { W.fix[n](L); if (extra) extra(L); W.touch(L); };

G.LABS = [
// =================================================================== 1
{
  id: 'winsrv-1', n: 1, title: 'Le DNS que l’annuaire attend', level: 'Fondation', mins: 30,
  brief: `<p>Mardi, pendant le redémarrage mensuel, <b>SRV-AD02</b> est revenu sans publier ses enregistrements de localisation : les postes du stade s’authentifient tous sur SRV-AD01, et Karim veut savoir ce qui se passerait si celui-ci tombait. Tu travailles depuis une session PowerShell sur <b>SRV-AD01</b> ; SRV-AD02 se pilote à distance (<code>-ComputerName</code>, <code>-CimSession</code>, <code>/s:</code>).</p>
<ul><li>Fais parler <code>dcdiag /test:dns</code> sur SRV-AD02 avant de toucher quoi que ce soit ;</li>
<li>la configuration DNS de la carte de SRV-AD02 doit suivre la recommandation Microsoft : <b>le partenaire d’abord</b> (<code>10.10.20.10</code>), sa propre boucle locale ensuite ;</li>
<li>les enregistrements SRV du contrôleur doivent être republiés sans redémarrer le serveur ;</li>
<li>la zone inverse <code>20.10.10.in-addr.arpa</code> n’existe que dans un fichier sur SRV-AD01 : stocke-la dans l’annuaire, répliquée vers tous les DNS du domaine, en <b>mises à jour sécurisées</b> ;</li>
<li>crée la zone inverse du stade (<code>10.10.40.0/24</code>) dans les mêmes conditions et ferme la zone <code>aurora.local</code> aux mises à jour non sécurisées ;</li>
<li>termine par un <code>dcdiag /test:dns</code> propre sur SRV-AD02.</li></ul>`,
  routers: { 'SRV-AD01': {} },
  consoles: ['mmc', 'sm'],
  firstWindow: 't:SRV-AD01',
  objectives: [
    { t: 'La zone 20.10.10.in-addr.arpa est intégrée à Active Directory (sécurisée) et visible sur SRV-AD02', c: (L) => W.check.reverseAd(L) },
    { t: 'La zone inverse 40.10.10.in-addr.arpa existe, intégrée à AD, en mises à jour sécurisées', c: (L) => W.check.reverseStade(L) },
    { t: 'aurora.local n’accepte plus que les mises à jour dynamiques sécurisées', c: (L) => W.check.secure(L) },
    { t: 'SRV-AD02 interroge d’abord SRV-AD01 (10.10.20.10), puis sa boucle locale', c: (L) => W.check.ad02Client(L) },
    { t: 'Les enregistrements SRV et CNAME de SRV-AD02 sont publiés dans _msdcs et aurora.local', c: (L) => W.check.ad02Srv(L) },
    { t: 'Un dcdiag /test:dns sur SRV-AD02 passe sans avertissement après correction', c: (L) => W.seen(L, 'dcdiag', (e) => e.dc === 'SRV-AD02' && e.ok) && W.dnsTest(L, 'SRV-AD02').ok },
  ],
  hints: [
    'Commence par l’état des lieux, sans rien modifier : <code>dcdiag /test:dns /s:SRV-AD02</code>, puis <code>Get-DnsServerZone -ComputerName SRV-AD02</code>. Compare la liste des zones des deux contrôleurs : une zone qui n’existe que sur l’un d’eux n’est pas stockée dans l’annuaire.',
    'Le tableau « Summary of DNS test results » se lit colonne par colonne : <b>Basc</b> concerne la configuration cliente du contrôleur, <b>Dyn</b> la zone, <b>RReg</b> les enregistrements que Netlogon aurait dû publier. <code>Get-DnsClientServerAddress -CimSession SRV-AD02</code> montre la carte.',
    'Carte réseau : <code>Set-DnsClientServerAddress -CimSession SRV-AD02 -InterfaceAlias Ethernet -ServerAddresses 10.10.20.10,127.0.0.1</code>. Enregistrements du localisateur : <code>nltest /server:SRV-AD02 /dsregdns</code> (ou redémarrer le service Netlogon). <code>ipconfig /registerdns</code> ne republie que les enregistrements A.',
    'Zones : <code>ConvertTo-DnsServerPrimaryZone -Name 20.10.10.in-addr.arpa -ReplicationScope Domain -Force</code>, puis <code>Set-DnsServerPrimaryZone -Name 20.10.10.in-addr.arpa -DynamicUpdate Secure</code> ; <code>Add-DnsServerPrimaryZone -NetworkId 10.10.40.0/24 -ReplicationScope Domain -DynamicUpdate Secure</code> ; <code>Set-DnsServerPrimaryZone -Name aurora.local -DynamicUpdate Secure</code>. Relance enfin <code>dcdiag /test:dns /s:SRV-AD02</code>.',
  ],
  solution: {
    'SRV-AD01': `Get-DnsServerZone
Get-DnsServerZone -ComputerName SRV-AD02
dcdiag /test:dns /s:SRV-AD02
Get-DnsClientServerAddress -CimSession SRV-AD02
Set-DnsClientServerAddress -CimSession SRV-AD02 -InterfaceAlias Ethernet -ServerAddresses 10.10.20.10,127.0.0.1
nltest /server:SRV-AD02 /dsregdns
Resolve-DnsName -Type SRV _ldap._tcp.dc._msdcs.aurora.local
ConvertTo-DnsServerPrimaryZone -Name 20.10.10.in-addr.arpa -ReplicationScope Domain -Force
Set-DnsServerPrimaryZone -Name 20.10.10.in-addr.arpa -DynamicUpdate Secure
Add-DnsServerPrimaryZone -NetworkId 10.10.40.0/24 -ReplicationScope Domain -DynamicUpdate Secure
Set-DnsServerPrimaryZone -Name aurora.local -DynamicUpdate Secure
Get-DnsServerZone -ComputerName SRV-AD02
Resolve-DnsName 10.10.20.30 -Server 10.10.20.11
dcdiag /test:dns /s:SRV-AD02
repadmin /replsummary`,
  },
  solutionSteps: [
    'Dans « Outils d’administration » &gt; DNS &gt; SRV-AD01 &gt; Zones de recherche inversée, ouvre les propriétés de 20.10.10.in-addr.arpa : « Modifier… » à côté de Type, coche « Enregistrer la zone dans Active Directory », puis Réplication « Vers tous les serveurs DNS exécutés sur des contrôleurs de domaine dans ce domaine » et Mises à jour dynamiques « Sécurisé uniquement ».',
    'Clic droit sur « Zones de recherche inversée » &gt; « Nouvelle zone… » : zone principale intégrée, domaine, ID réseau 10.10.40, mises à jour sécurisées.',
    'Propriétés de aurora.local &gt; Mises à jour dynamiques : « Sécurisé uniquement ».',
    'Au terminal : <code>Set-DnsClientServerAddress -CimSession SRV-AD02 …</code>, <code>nltest /server:SRV-AD02 /dsregdns</code>, puis <code>dcdiag /test:dns /s:SRV-AD02</code>.',
  ],
  solve: solve(1),
},
// =================================================================== 2
{
  id: 'winsrv-2', n: 2, title: 'Une étendue pour l’Académie', level: 'Fondation', mins: 35,
  brief: `<p>Le centre de formation (<b>Académie</b>, VLAN 60) ouvre lundi : trois salles, des postes du domaine et un vidéoprojecteur qui n’est membre de rien. Le routeur relaie déjà les requêtes DHCP vers SRV-AD01 et SRV-AD02. Karim pose trois exigences : <b>un seul serveur actif</b> et un secours prêt, des noms DNS propres même pour le matériel hors domaine, et aucune dépendance au DNS Linux historique pour les postes Windows.</p>
<ul><li>étendue <code>Academie</code> : <code>10.10.60.20</code> à <code>10.10.60.240</code>, masque /24, bail de <b>8 heures</b> (une journée de cours) ; les adresses <code>.20</code> à <code>.39</code> sont réservées au matériel fixe (exclusion) ;</li>
<li>passerelle <code>10.10.60.1</code> au niveau de l’étendue ; DNS <code>10.10.20.10</code>, <code>10.10.20.11</code> et suffixe <code>aurora.local</code> au niveau <b>serveur</b>, sur les deux serveurs ;</li>
<li>réservation <code>10.10.60.50</code> pour <code>vp-acad01</code> (<code>2c-41-38-aa-60-01</code>) ;</li>
<li>le DHCP doit inscrire lui-même les clients dans le DNS sécurisé avec le compte <code>AURORA\\svc-dhcpdns</code>, protection des noms comprise ;</li>
<li>basculement en <b>secours à chaud</b> : SRV-AD01 actif, SRV-AD02 en attente, 5 % d’adresses de réserve, MCLT d’une heure, bascule automatique après une heure.</li></ul>`,
  routers: { 'SRV-AD01': {} },
  consoles: ['mmc', 'sm'],
  firstWindow: 't:SRV-AD01',
  objectives: [
    { t: 'Étendue 10.10.60.0 « Academie » active sur SRV-AD01 (.20 à .240, /24, bail de 8 h)', c: (L) => { const s = dc1(L).scopes[ACAD]; return !!s && s.state === 'Active' && s.start === '10.10.60.20' && s.end === '10.10.60.240' && s.mask === '255.255.255.0' && s.lease === 28800 && /^acad/i.test(s.name); } },
    { t: 'Exclusion .20 à .39 et réservation de vp-acad01 sur 10.10.60.50', c: (L) => { const s = dc1(L).scopes[ACAD]; return !!s && s.excl.some(([a, b]) => a === '10.10.60.20' && b === '10.10.60.39') && s.res.some((r) => r.ip === '10.10.60.50' && W.same(r.mac, '2c-41-38-aa-60-01')); } },
    { t: 'Passerelle dans l’étendue ; DNS des contrôleurs et suffixe aurora.local au niveau serveur sur SRV-AD01 et SRV-AD02', c: (L) => { const s = dc1(L).scopes[ACAD]; return !!s && has(s.opts[3], ['10.10.60.1']) && [dc1(L), dc2(L)].every((d) => has(d.sopts[6], ['10.10.20.10', '10.10.20.11']) && d.sopts[15] === 'aurora.local'); } },
    { t: 'Inscriptions DNS par le DHCP : toujours, suppression à expiration, protection des noms, compte svc-dhcpdns ; vp-acad01 résolu', c: (L) => [dc1(L), dc2(L)].every((d) => d.dns.dyn === 'Always' && d.dns.del && d.dns.nameprot && d.cred === 'AURORA\\svc-dhcpdns') && L.dns.zones['aurora.local'].recs.some((r) => r.n === 'vp-acad01' && r.d === '10.10.60.50') },
    { t: 'Basculement en secours à chaud : SRV-AD01 actif, réserve 5 %, MCLT 1 h, état Normal, étendue présente sur SRV-AD02', c: (L) => { const f = W.foFor(L, 'SRV-AD01', ACAD), g = W.foFor(L, 'SRV-AD02', ACAD); return !!f && !!g && f.mode === 'HotStandby' && f.role === 'Active' && g.role === 'Standby' && f.reserve === 5 && f.mclt === 3600 && f.auto && f.state === 'Normal' && !!dc2(L).scopes[ACAD]; } },
    { t: 'Les quatre clients de l’Académie ont un bail (bail consulté)', c: (L) => W.leases(L, ACAD).length === 4 && W.seen(L, 'leases', (e) => e.scope === ACAD) },
  ],
  hints: [
    'Regarde d’abord ce qui existe : <code>Get-DhcpServerInDC</code>, <code>Get-DhcpServerv4Scope</code>, <code>Get-DhcpServerv4OptionValue</code> (sans <code>-ScopeId</code> : niveau serveur). Les options serveur pointent encore vers les DNS BIND du VLAN 20 : un poste Windows ne trouverait pas ses contrôleurs.',
    'Étendue : <code>Add-DhcpServerv4Scope -Name Academie -StartRange 10.10.60.20 -EndRange 10.10.60.240 -SubnetMask 255.255.255.0 -LeaseDuration 08:00:00</code>, puis <code>Add-DhcpServerv4ExclusionRange</code> et <code>Add-DhcpServerv4Reservation</code>. L’identifiant de l’étendue est l’adresse de réseau : <code>10.10.60.0</code>.',
    'Options : <code>Set-DhcpServerv4OptionValue -ScopeId 10.10.60.0 -Router 10.10.60.1</code> ; sans <code>-ScopeId</code>, la commande vise le niveau serveur. Le basculement ne réplique pas les options serveur : répète-les avec <code>-ComputerName SRV-AD02</code>. DNS : <code>Set-DhcpServerv4DnsSetting -DynamicUpdates Always -DeleteDnsRROnLeaseExpiry $true -NameProtection $true</code> sur chaque serveur, puis <code>$cred = Get-Credential AURORA\\svc-dhcpdns</code> et <code>Set-DhcpServerDnsCredential -Credential $cred</code>.',
    'Basculement : <code>Add-DhcpServerv4Failover -Name AD01-AD02-Academie -PartnerServer SRV-AD02.aurora.local -ScopeId 10.10.60.0 -ServerRole Active -ReservePercent 5 -MaxClientLeadTime 01:00:00 -SharedSecret "…" -AutoStateTransition $true -StateSwitchInterval 01:00:00</code>. Vérifie avec <code>Get-DhcpServerv4Failover</code> puis <code>Get-DhcpServerv4Lease -ScopeId 10.10.60.0</code>.',
  ],
  solution: {
    'SRV-AD01': `Get-DhcpServerInDC
Get-DhcpServerv4Scope
Get-DhcpServerv4OptionValue
Add-DhcpServerv4Scope -Name "Academie" -StartRange 10.10.60.20 -EndRange 10.10.60.240 -SubnetMask 255.255.255.0 -LeaseDuration 08:00:00 -State Active
Add-DhcpServerv4ExclusionRange -ScopeId 10.10.60.0 -StartRange 10.10.60.20 -EndRange 10.10.60.39
Set-DhcpServerv4OptionValue -ScopeId 10.10.60.0 -Router 10.10.60.1
Set-DhcpServerv4OptionValue -DnsServer 10.10.20.10,10.10.20.11 -DnsDomain aurora.local
Set-DhcpServerv4OptionValue -ComputerName SRV-AD02 -DnsServer 10.10.20.10,10.10.20.11 -DnsDomain aurora.local
Add-DhcpServerv4Reservation -ScopeId 10.10.60.0 -IPAddress 10.10.60.50 -ClientId 2c-41-38-aa-60-01 -Name vp-acad01 -Description "Vidéoprojecteur salle 1"
Set-DhcpServerv4DnsSetting -DynamicUpdates Always -DeleteDnsRROnLeaseExpiry $true -NameProtection $true
Set-DhcpServerv4DnsSetting -ComputerName SRV-AD02 -DynamicUpdates Always -DeleteDnsRROnLeaseExpiry $true -NameProtection $true
$cred = Get-Credential AURORA\\svc-dhcpdns
Dhcp-Dns!Academie2026
Set-DhcpServerDnsCredential -Credential $cred
Set-DhcpServerDnsCredential -Credential $cred -ComputerName SRV-AD02
Add-DhcpServerv4Failover -Name "AD01-AD02-Academie" -PartnerServer SRV-AD02.aurora.local -ScopeId 10.10.60.0 -ServerRole Active -ReservePercent 5 -MaxClientLeadTime 01:00:00 -SharedSecret "Bascule-Academie-2026" -AutoStateTransition $true -StateSwitchInterval 01:00:00
Get-DhcpServerv4Failover
Get-DhcpServerv4ScopeStatistics -ScopeId 10.10.60.0
Get-DhcpServerv4Lease -ScopeId 10.10.60.0
Resolve-DnsName vp-acad01`,
  },
  solutionSteps: [
    'Dans « Outils d’administration » &gt; DHCP &gt; srv-ad01.aurora.local &gt; IPv4 : « Nouvelle étendue… » (nom Academie, plage .20 à .240, exclusion .20 à .39, bail 8 h, routeur 10.10.60.1).',
    'IPv4 &gt; Options de serveur : serveurs DNS 10.10.20.10 et 10.10.20.11, nom de domaine aurora.local — sur les deux serveurs.',
    'Réservations &gt; « Nouvelle réservation… » : vp-acad01, 10.10.60.50, 2c-41-38-aa-60-01.',
    'Propriétés d’IPv4 &gt; DNS : « Toujours mettre à jour… », « Ignorer les enregistrements… lors de la suppression du bail », protection des noms ; onglet Avancé &gt; « Informations d’identification… » : AURORA\\svc-dhcpdns.',
    'Clic droit sur l’étendue &gt; « Configurer un basculement… » : partenaire SRV-AD02, mode Serveur de secours, rôle Actif, réserve 5 %, MCLT 1 h, bascule automatique après 60 minutes.',
  ],
  solve: solve(2),
},
// =================================================================== 3
{
  id: 'winsrv-3', n: 3, title: 'Une stratégie qui tient la route', level: 'Fondation', mins: 35,
  brief: `<p>Les nouveaux postes de l’Académie ouvrent parfois la session <b>avant</b> que le réseau soit prêt : le lecteur commun n’apparaît qu’au deuxième démarrage et le Service Desk perd une demi-journée. Karim veut une GPO dédiée, testée sur le poste de recette avant d’être étendue, et une méthode que l’on pourra rejouer.</p>
<ul><li>sauvegarde <b>toutes</b> les GPO dans <code>C:\\Sauvegardes\\GPO</code> avant de commencer ;</li>
<li>crée le <b>magasin central</b> des modèles d’administration (<code>PolicyDefinitions</code> dans SYSVOL) à partir de celui de SRV-AD01 ;</li>
<li>crée <code>GPO-Postes-Demarrage</code> : « Toujours attendre le réseau lors du démarrage… » <b>activé</b> et « Afficher l’animation de la première connexion » <b>désactivé</b> ; la partie Utilisateur, vide, est désactivée ;</li>
<li>lie-la d’abord à l’OU <code>Pilote</code>, force l’application sur <b>PC-TEST</b> et produis un rapport RSoP dans <code>C:\\Rapports</code> ;</li>
<li>si tout est bon, lie-la à l’OU <code>Postes</code> et retire le lien de pilote devenu redondant.</li></ul>`,
  routers: { 'SRV-AD01': {} },
  consoles: ['mmc', 'sm'],
  firstWindow: 't:SRV-AD01',
  objectives: [
    { t: 'Toutes les GPO sont sauvegardées avant la création de la nouvelle stratégie', c: (L) => L.gp.backups.some((b) => b.all && b.count >= 8) },
    { t: 'Le magasin central PolicyDefinitions existe dans SYSVOL', c: (L) => L.gp.store },
    { t: 'GPO-Postes-Demarrage : SyncForegroundPolicy = 1, EnableFirstLogonAnimation = 0, partie Utilisateur désactivée', c: (L) => { const g = L.gp.gpos['GPO-Postes-Demarrage']; const a = regOf(g, W.PKEYS.P_WL, 'SyncForegroundPolicy'), b = regOf(g, W.PKEYS.P_POL, 'EnableFirstLogonAnimation'); return !!g && !!a && a.value === 1 && !!b && b.value === 0 && g.status === 'UserSettingsDisabled'; } },
    { t: 'PC-TEST applique GPO-Postes-Demarrage (mise à jour forcée)', c: (L) => W.appliedHas(L, 'PC-TEST', 'GPO-Postes-Demarrage') },
    { t: 'Un rapport RSoP de PC-TEST a été produit après application', c: (L) => W.seen(L, 'rsop', (e) => e.host === 'PC-TEST' && e.at >= (ap(L, 'PC-TEST').at || 0)) && W.appliedHas(L, 'PC-TEST', 'GPO-Postes-Demarrage') },
    { t: 'Liée et active sur l’OU Postes, sans lien redondant sur l’OU Pilote', c: (L) => L.gp.links.some((k) => k.gpo === 'GPO-Postes-Demarrage' && k.som === OU('OU=Postes,OU=Aurora') && k.on) && !L.gp.links.some((k) => k.gpo === 'GPO-Postes-Demarrage' && k.som === OU('OU=Pilote,OU=Postes,OU=Aurora')) },
  ],
  hints: [
    'Sauvegarde d’abord : <code>Backup-GPO</code> exige un dossier qui existe déjà (<code>New-Item -ItemType Directory -Path C:\\Sauvegardes\\GPO</code>), puis <code>Backup-GPO -All -Path C:\\Sauvegardes\\GPO</code>.',
    'Magasin central : <code>Test-Path \\\\aurora.local\\SYSVOL\\aurora.local\\Policies\\PolicyDefinitions</code> répond False. Copie le dossier local : <code>Copy-Item -Path C:\\Windows\\PolicyDefinitions -Destination \\\\aurora.local\\SYSVOL\\aurora.local\\Policies\\ -Recurse</code>. DFS-R le répliquera vers SRV-AD02.',
    'Les deux paramètres sont des valeurs de registre de stratégie : <code>Set-GPRegistryValue -Name GPO-Postes-Demarrage -Key "HKLM\\Software\\Policies\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon" -ValueName SyncForegroundPolicy -Type DWord -Value 1</code> et <code>-Key "HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -ValueName EnableFirstLogonAnimation … -Value 0</code>. L’état de la GPO se change par propriété : <code>(Get-GPO -Name GPO-Postes-Demarrage).GpoStatus = "UserSettingsDisabled"</code>.',
    'Pilote : <code>New-GPLink -Name GPO-Postes-Demarrage -Target "OU=Pilote,OU=Postes,OU=Aurora,DC=aurora,DC=local"</code>, <code>Invoke-GPUpdate -Computer PC-TEST -Force -RandomDelayInMinutes 0</code> (sans le dernier paramètre, la mise à jour part dans les dix minutes), <code>Get-GPResultantSetOfPolicy -Computer PC-TEST -ReportType Html -Path C:\\Rapports\\rsop-pc-test.html</code>. Puis <code>New-GPLink … -Target "OU=Postes,…"</code> et <code>Remove-GPLink … -Target "OU=Pilote,…"</code>.',
  ],
  solution: {
    'SRV-AD01': `Get-GPO -All | Select-Object DisplayName,GpoStatus,ModificationTime
New-Item -ItemType Directory -Path C:\\Sauvegardes\\GPO
Backup-GPO -All -Path C:\\Sauvegardes\\GPO -Comment "Avant GPO-Postes-Demarrage"
Test-Path \\\\aurora.local\\SYSVOL\\aurora.local\\Policies\\PolicyDefinitions
Copy-Item -Path C:\\Windows\\PolicyDefinitions -Destination \\\\aurora.local\\SYSVOL\\aurora.local\\Policies\\ -Recurse
Test-Path \\\\aurora.local\\SYSVOL\\aurora.local\\Policies\\PolicyDefinitions
New-GPO -Name "GPO-Postes-Demarrage" -Comment "Ouverture de session fiable sur les postes"
Set-GPRegistryValue -Name "GPO-Postes-Demarrage" -Key "HKLM\\Software\\Policies\\Microsoft\\Windows NT\\CurrentVersion\\Winlogon" -ValueName SyncForegroundPolicy -Type DWord -Value 1
Set-GPRegistryValue -Name "GPO-Postes-Demarrage" -Key "HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System" -ValueName EnableFirstLogonAnimation -Type DWord -Value 0
(Get-GPO -Name "GPO-Postes-Demarrage").GpoStatus = "UserSettingsDisabled"
New-GPLink -Name "GPO-Postes-Demarrage" -Target "OU=Pilote,OU=Postes,OU=Aurora,DC=aurora,DC=local"
Invoke-GPUpdate -Computer PC-TEST -Target Computer -Force -RandomDelayInMinutes 0
New-Item -ItemType Directory -Path C:\\Rapports
Get-GPResultantSetOfPolicy -Computer PC-TEST -ReportType Html -Path C:\\Rapports\\rsop-pc-test.html
gpresult /s PC-TEST /scope computer /r
New-GPLink -Name "GPO-Postes-Demarrage" -Target "OU=Postes,OU=Aurora,DC=aurora,DC=local" -LinkEnabled Yes
Remove-GPLink -Name "GPO-Postes-Demarrage" -Target "OU=Pilote,OU=Postes,OU=Aurora,DC=aurora,DC=local"
Get-GPInheritance -Target "OU=Siege,OU=Postes,OU=Aurora,DC=aurora,DC=local"`,
  },
  solutionSteps: [
    'Dans « Gestion de stratégie de groupe » : clic droit sur « Objets de stratégie de groupe » &gt; « Sauvegarder tout… » vers C:\\Sauvegardes\\GPO.',
    'Le magasin central se crée en copiant C:\\Windows\\PolicyDefinitions dans SYSVOL (au terminal).',
    'Clic droit sur l’OU Pilote &gt; « Créer un objet GPO dans ce domaine, et le lier ici… », puis « Modifier… » : Configuration ordinateur &gt; Stratégies &gt; Modèles d’administration &gt; Système &gt; Ouverture de session.',
    'Onglet Détails &gt; État GPO : « Paramètres de configuration utilisateur désactivés ». Clic droit sur l’OU Pilote &gt; « Mise à jour de la stratégie de groupe… », puis « Résultats de stratégie de groupe » pour PC-TEST.',
    'Lie la GPO à l’OU Postes et supprime le lien de l’OU Pilote.',
  ],
  solve: solve(3),
},
// =================================================================== 4
{
  id: 'winsrv-4', n: 4, title: 'Pourquoi ça ne s’applique pas', level: 'Intermédiaire', mins: 35,
  brief: `<p>Trois tickets sont arrivés le même matin, et Hugo jure que « personne n’a touché aux GPO ».</p>
<ul><li><b>Léa</b> (Service Desk) n’a plus son lecteur <code>T:</code> d’outils sur PC-LEA, alors que la GPO <code>GPO-Support-Lecteurs</code> la cible bien : quelqu’un a « nettoyé » le filtrage de sécurité ;</li>
<li>le socle <code>GPO-Postes-Securite</code> (exécution automatique désactivée) ne s’applique plus sur <b>PC-LEA</b> ni sur <b>PC-STADE07</b>, passés sous Windows 11. Il faut l’appliquer à <b>tous les postes de travail</b>, caisse comprise ;</li>
<li>sur <b>CAISSE-01</b>, Thomas ouvre sa session avec son bureau habituel au lieu de la session verrouillée de <code>GPO-Caisses-Kiosque</code>.</li></ul>
<p>Trouve la cause de chaque ticket avec les outils de diagnostic (Résultats de stratégie de groupe, <code>gpresult</code>, onglets Étendue et Délégation), corrige sans désactiver de GPO ni casser les autres liens, force la mise à jour sur les postes concernés et produis les résultats de stratégie de groupe de Léa.</p>`,
  routers: { 'SRV-AD01': {} },
  consoles: ['mmc', 'sm'],
  firstWindow: 'c:mmc',
  objectives: [
    { t: 'Léa reçoit GPO-Support-Lecteurs sur PC-LEA (lecteur T:)', c: (L) => uApplied(L, 'PC-LEA', 'GPO-Support-Lecteurs') && (ap(L, 'PC-LEA').u.set['drive|T'] || {}).gpo === 'GPO-Support-Lecteurs' },
    { t: 'GPO-Support-Lecteurs reste réservée au Service Desk et les ordinateurs peuvent la lire', c: (L) => { const g = L.gp.gpos['GPO-Support-Lecteurs']; const comp = W.groupsOf(L, 'PC-LEA'); return !!g && W.canApply(g, W.groupsOf(L, 'lea')) && !W.canApply(g, W.groupsOf(L, 'thomas')) && !W.canApply(g, W.groupsOf(L, 'claire')) && W.canRead(g, comp); } },
    { t: 'GPO-Postes-Securite s’applique sur PC-LEA, PC-STADE07 et CAISSE-01', c: (L) => ['PC-LEA', 'PC-STADE07', 'CAISSE-01'].every((h) => W.appliedHas(L, h, 'GPO-Postes-Securite')) },
    { t: 'Sur CAISSE-01, Thomas reçoit la session kiosque et plus le bureau standard (bouclage en mode Remplacer)', c: (L) => uApplied(L, 'CAISSE-01', 'GPO-Caisses-Kiosque') && !uApplied(L, 'CAISSE-01', 'GPO-Utilisateurs-Bureau') && (ap(L, 'CAISSE-01').u || {}).loopback === 2 },
    { t: 'Résultats de stratégie de groupe de Léa sur PC-LEA produits après correction', c: (L) => W.seen(L, 'rsop', (e) => e.host === 'PC-LEA' && e.user === 'lea' && e.at >= (ap(L, 'PC-LEA').at || 0)) && uApplied(L, 'PC-LEA', 'GPO-Support-Lecteurs') },
    { t: 'Aucune GPO supprimée ni désactivée, aucun lien désactivé', c: (L) => BASE_GPOS.every((n) => L.gp.gpos[n] && L.gp.gpos[n].status !== 'AllSettingsDisabled') && L.gp.links.every((k) => k.on) && BASE_GPOS.every((n) => L.gp.links.some((k) => k.gpo === n)) },
  ],
  hints: [
    'Ouvre « Gestion de stratégie de groupe » &gt; « Résultats de stratégie de groupe » pour Léa sur PC-LEA, ou lance <code>gpresult /s PC-LEA /user lea /r</code> au terminal : la section « filtered out » donne la raison exacte de chaque GPO écartée (Security, WMI Filter, Empty…).',
    '« Denied (Security) » alors que Léa est bien dans GG-Support : depuis le correctif MS16-072, les GPO utilisateur sont lues avec le compte <b>de l’ordinateur</b>. Sans lecture pour « Utilisateurs authentifiés » ou « Ordinateurs du domaine », la GPO est ignorée. Onglet Délégation &gt; Ajouter… avec la permission « Lire » (pas « Appliquer »), ou <code>Set-GPPermission -Name GPO-Support-Lecteurs -TargetName "Authenticated Users" -TargetType Group -PermissionLevel GpoRead</code>.',
    '« Denied (WMI Filter) » : regarde la requête du filtre lié à GPO-Postes-Securite (nœud « Filtres WMI »). La version de Windows 11 commence par 10.0.22… ou 10.0.26… Un filtre « Postes de travail » (ProductType = 1) existe déjà : choisis-le dans l’onglet Étendue, zone « Filtrage WMI ».',
    'Caisse : les paramètres utilisateur de GPO-Caisses-Kiosque sont liés à l’OU de l’<b>ordinateur</b>, et Thomas vit dans OU=Utilisateurs. Active le traitement par bouclage en mode Remplacer dans cette GPO (Configuration ordinateur &gt; … &gt; Système &gt; Stratégie de groupe). Puis clic droit sur l’OU Postes &gt; « Mise à jour de la stratégie de groupe… » et relance les Résultats de Léa.',
  ],
  solutionSteps: [
    'Gestion de stratégie de groupe &gt; GPO-Support-Lecteurs &gt; onglet Délégation &gt; « Ajouter… » : Utilisateurs authentifiés, permission « Lire ». Le filtrage de sécurité (Appliquer) reste limité à GG-Support.',
    'GPO-Postes-Securite &gt; onglet Étendue &gt; Filtrage WMI : sélectionne « Postes de travail » (ProductType = 1) et confirme.',
    'GPO-Caisses-Kiosque &gt; « Modifier… » &gt; Configuration ordinateur &gt; Stratégies &gt; Modèles d’administration &gt; Système &gt; Stratégie de groupe &gt; « Configurer le mode de traitement par bouclage de la stratégie de groupe utilisateur » : Activé, Mode « Remplacer ».',
    'Clic droit sur l’OU Postes &gt; « Mise à jour de la stratégie de groupe… » &gt; Oui.',
    '« Résultats de stratégie de groupe » &gt; « Assistant Résultats de stratégie de groupe… » : ordinateur PC-LEA, utilisateur lea.',
  ],
  solve: solve(4),
},
// =================================================================== 5
{
  id: 'winsrv-5', n: 5, title: 'Le partage de la comptabilité', level: 'Intermédiaire', mins: 40,
  brief: `<p>L’audit interne a ouvert <code>\\\\SRV-FICHIERS01\\Services</code> avec un compte de l’accueil : on y lit le budget 2027 et les factures. Dans l’autre sens, Claire, de la comptabilité, ne peut plus enregistrer ses fichiers sur <code>\\\\SRV-FICHIERS01\\Compta</code>. Tu as la main sur <b>SRV-FICHIERS01</b>.</p>
<ul><li>sur <code>D:\\Partages\\Compta</code>, coupe l’héritage en conservant une copie des droits, retire <code>BUILTIN\\Users</code> et l’ancienne entrée directe <code>GG-Compta</code>, puis applique <b>AGDLP</b> : <code>DL-Compta-Modif</code> en modification, <code>DL-Compta-Lecture</code> en lecture et exécution ;</li>
<li>les autorisations de <b>partage</b> de <code>Compta</code> doivent laisser passer l’écriture des utilisateurs authentifiés : c’est NTFS qui filtre ;</li>
<li>Léa ne doit plus voir, en ouvrant <code>Services</code>, les dossiers qu’elle ne peut pas lire ;</li>
<li>quota <b>strict</b> de 20 Go sur la comptabilité, filtre <b>actif</b> des fichiers exécutables sur tout <code>D:\\Partages</code> ;</li>
<li>clichés instantanés sur <code>D:</code> (15 % du volume au plus) et un premier cliché tout de suite.</li></ul>`,
  routers: { 'SRV-FICHIERS01': {} },
  consoles: ['mmc', 'sm'],
  firstWindow: 't:SRV-FICHIERS01',
  objectives: [
    { t: 'NTFS de Compta : héritage coupé, BUILTIN\\Users retiré, Claire en modification, Karim en lecture seule, Léa sans accès', c: (L) => { const d = L.fs['SRV-FICHIERS01'].dirs['D:\\Partages\\Compta']; const m = (u) => W.ntfs(L, 'SRV-FICHIERS01', 'D:\\Partages\\Compta', u); return d.prot && !d.aces.some((a) => /Users$/i.test(a.p) && !/Domain/.test(a.p)) && !d.aces.some((a) => /GG-Compta$/.test(a.p)) && W.canWrite(m('claire')) && W.canReadM(m('karim')) && !(m('karim') & 4) && m('lea') === 0; } },
    { t: 'Par le réseau, Claire écrit dans \\\\SRV-FICHIERS01\\Compta et Karim y lit', c: (L) => W.canWrite(W.effective(L, 'SRV-FICHIERS01', 'Compta', '', 'claire')) && W.canReadM(W.effective(L, 'SRV-FICHIERS01', 'Compta', '', 'karim')) && !(W.effective(L, 'SRV-FICHIERS01', 'Compta', '', 'karim') & 4) },
    { t: 'Énumération basée sur l’accès sur Services : Léa ne voit ni Compta, ni Direction, ni RH', c: (L) => { const s = W.share(L, 'SRV-FICHIERS01', 'Services'); const l = W.listing(L, 'SRV-FICHIERS01', 'Services', 'lea'); return s.abe && !['Compta', 'Direction', 'RH'].some((x) => l.includes(x)) && l.includes('Commun'); } },
    { t: 'Quota strict de 20 Go sur D:\\Partages\\Compta', c: (L) => { const q = W.quota(L, 'SRV-FICHIERS01', 'D:\\Partages\\Compta'); return !!q && q.size === 20 * W.GB && !q.soft && !q.disabled; } },
    { t: 'Filtre actif des fichiers exécutables sur D:\\Partages (sous-dossiers compris)', c: (L) => W.screened(L, 'SRV-FICHIERS01', 'D:\\Partages\\Commun', 'facture.pdf.exe') && W.screened(L, 'SRV-FICHIERS01', 'D:\\Partages\\Compta\\Factures', 'maj.js') && !W.screened(L, 'SRV-FICHIERS01', 'D:\\Partages\\Commun', 'plan.pdf') },
    { t: 'Clichés instantanés de D: : stockage limité entre 10 et 20 % et au moins un cliché', c: (L) => { const v = L.fs['SRV-FICHIERS01'].vss['D:']; return v.max != null && v.max >= 10 && v.max <= 20 && v.shadows.length >= 1; } },
  ],
  hints: [
    'Lis avant d’écrire : <code>Get-SmbShare</code>, <code>Get-SmbShareAccess -Name Compta</code>, <code>icacls D:\\Partages\\Compta</code>. Les lignes marquées <code>(I)</code> sont héritées de <code>D:\\</code> : <code>BUILTIN\\Users</code> (tous les utilisateurs du domaine) y a lecture et création. Le partage, lui, ne donne que Read à Everyone : voilà pourquoi Claire ne peut pas écrire.',
    'NTFS : <code>icacls D:\\Partages\\Compta /inheritance:d</code> (copie puis coupe), <code>/remove:g "BUILTIN\\Users"</code>, <code>/remove "AURORA\\GG-Compta"</code>, puis <code>/grant "AURORA\\DL-Compta-Modif:(OI)(CI)M"</code> et <code>/grant "AURORA\\DL-Compta-Lecture:(OI)(CI)RX"</code>. Les guillemets sont obligatoires : sans eux, PowerShell interprète les parenthèses.',
    'Partage : <code>Grant-SmbShareAccess -Name Compta -AccountName "Authenticated Users" -AccessRight Change -Force</code>, <code>Revoke-SmbShareAccess -Name Compta -AccountName Everyone -Force</code>. ABE : <code>Set-SmbShare -Name Services -FolderEnumerationMode AccessBased -Force</code>.',
    'FSRM : <code>New-FsrmQuota -Path D:\\Partages\\Compta -Size 20GB</code> (strict par défaut, <code>-SoftLimit</code> pour un quota d’avertissement), <code>New-FsrmFileScreen -Path D:\\Partages -IncludeGroup "Fichiers exécutables" -Active</code>. VSS : <code>vssadmin add shadowstorage /for=D: /on=D: /maxsize=15%</code> puis <code>vssadmin create shadow /for=D:</code>.',
  ],
  solution: {
    'SRV-FICHIERS01': `Get-SmbShare
Get-SmbShareAccess -Name Compta
icacls D:\\Partages\\Compta
icacls D:\\Partages\\Compta /inheritance:d
icacls D:\\Partages\\Compta /remove:g "BUILTIN\\Users"
icacls D:\\Partages\\Compta /remove "AURORA\\GG-Compta"
icacls D:\\Partages\\Compta /grant "AURORA\\DL-Compta-Modif:(OI)(CI)M"
icacls D:\\Partages\\Compta /grant "AURORA\\DL-Compta-Lecture:(OI)(CI)RX"
icacls D:\\Partages\\Compta
Grant-SmbShareAccess -Name Compta -AccountName "Authenticated Users" -AccessRight Change -Force
Grant-SmbShareAccess -Name Compta -AccountName Administrators -AccessRight Full -Force
Revoke-SmbShareAccess -Name Compta -AccountName Everyone -Force
Set-SmbShare -Name Services -FolderEnumerationMode AccessBased -Force
Get-SmbShare -Name Services | Format-List Name,Path,FolderEnumerationMode
Get-FsrmQuotaTemplate
New-FsrmQuota -Path D:\\Partages\\Compta -Size 20GB -Description "Comptabilité : 20 Go, limite stricte"
Get-FsrmFileGroup -Name "Fichiers exécutables"
New-FsrmFileScreen -Path D:\\Partages -IncludeGroup "Fichiers exécutables" -Active
vssadmin add shadowstorage /for=D: /on=D: /maxsize=15%
vssadmin create shadow /for=D:
vssadmin list shadowstorage
Get-Acl D:\\Partages\\Compta | Format-List Path,Owner,Access`,
  },
  solutionSteps: [
    'Dans « Outils d’administration » &gt; Gestion du serveur de fichiers &gt; Dossiers &gt; D:\\Partages\\Compta &gt; Sécurité &gt; Avancé : « Désactiver l’héritage » &gt; « Convertir les autorisations héritées en autorisations explicites ».',
    'Supprime les entrées Utilisateurs (BUILTIN) et GG-Compta, ajoute DL-Compta-Modif (Modification) et DL-Compta-Lecture (Lecture et exécution).',
    'Dossiers partagés &gt; Compta &gt; Autorisations du partage : Utilisateurs authentifiés « Modifier », retire Tout le monde. Partage Services &gt; « Activer l’énumération basée sur l’accès ».',
    'Gestionnaire de ressources du serveur de fichiers : quota strict de 20 Go sur Compta, filtre actif « Fichiers exécutables » sur D:\\Partages.',
    'Clichés instantanés : volume D:, « Paramètres… » limite 15 %, puis « Créer maintenant ».',
  ],
  solve: solve(5),
},
// =================================================================== 6
{
  id: 'winsrv-6', n: 6, title: 'Un nom, deux serveurs', level: 'Avancé', mins: 45,
  brief: `<p>Au stade, l’équipe sécurité ouvre <code>\\\\SRV-FICHIERS01\\Commun</code> à travers le lien MPLS : plans d’évacuation de 30 Mo, vidéos de matchs de 800 Mo. Karim veut un <b>nom unique</b>, <code>\\\\aurora.local\\Partages\\Commun</code>, servi au stade par <b>SRV-FICHIERS02</b> et au siège par SRV-FICHIERS01, les deux copies répliquées. Tu travailles sur SRV-FICHIERS01 ; SRV-FICHIERS02 se pilote à distance.</p>
<ul><li>installe sur SRV-FICHIERS02 les rôles DFS Namespaces et DFS Replication ;</li>
<li>crée l’espace de noms de domaine (mode Windows Server 2008) <code>\\\\aurora.local\\Partages</code> avec une cible racine sur <b>chaque</b> serveur de fichiers ;</li>
<li>publie le dossier <code>Commun</code> avec deux cibles, et partage <code>D:\\Partages\\Commun</code> sur SRV-FICHIERS02 ;</li>
<li>réplique <code>Commun</code> dans un groupe <code>RG-Commun</code> : SRV-FICHIERS01 <b>membre principal</b>, quota de transit dimensionné sur les 32 plus gros fichiers du dossier ;</li>
<li>force la lecture de la configuration dans l’annuaire et vérifie qu’il ne reste aucun retard de réplication.</li></ul>`,
  routers: { 'SRV-FICHIERS01': {} },
  consoles: ['mmc', 'sm'],
  firstWindow: 't:SRV-FICHIERS01',
  objectives: [
    { t: 'SRV-FICHIERS02 dispose des rôles DFS Namespaces et DFS Replication', c: (L) => W.feature(L, 'SRV-FICHIERS02', 'FS-DFS-Namespace') && W.feature(L, 'SRV-FICHIERS02', 'FS-DFS-Replication') },
    { t: '\\\\aurora.local\\Partages en mode DomainV2, cibles racines sur les deux serveurs', c: (L) => { const r = W.dfsRoot(L, '\\\\aurora.local\\Partages'); return !!r && r.type === 'DomainV2' && ['SRV-FICHIERS01', 'SRV-FICHIERS02'].every((h) => r.targets.some((t) => W.same(W.parseUnc(t.path).server, h) && t.state === 'Online' && W.uncOk(L, t.path))); } },
    { t: 'Commun : PC-STADE07 est envoyé vers SRV-FICHIERS02, PC-LEA vers SRV-FICHIERS01', c: (L) => { const a = W.referral(L, '\\\\aurora.local\\Partages\\Commun', 'PC-STADE07'), b = W.referral(L, '\\\\aurora.local\\Partages\\Commun', 'PC-LEA'); return a.length === 2 && b.length === 2 && a[0].server === 'SRV-FICHIERS02' && b[0].server === 'SRV-FICHIERS01'; } },
    { t: 'RG-Commun : deux membres reliés dans les deux sens, SRV-FICHIERS01 principal, quota de transit ≥ 32 plus gros fichiers', c: (L) => { const g = W.dfsrGroup(L, 'RG-Commun'); if (!g || !g.folders.Commun) return false; const need = Math.ceil(W.largest32() / W.MB); return ['SRV-FICHIERS01', 'SRV-FICHIERS02'].every((h) => { const m = g.memb[h + '|Commun']; return m && m.path && W.same(m.path, 'D:\\Partages\\Commun') && m.staging >= need; }) && g.memb['SRV-FICHIERS01|Commun'].primary && !g.memb['SRV-FICHIERS02|Commun'].primary && g.conns.some((c) => c.src === 'SRV-FICHIERS01' && c.dst === 'SRV-FICHIERS02' && c.on) && g.conns.some((c) => c.src === 'SRV-FICHIERS02' && c.dst === 'SRV-FICHIERS01' && c.on); } },
    { t: 'Réplication initiale terminée sur les deux membres, retard nul constaté', c: (L) => { const g = W.dfsrGroup(L, 'RG-Commun'); return !!g && ['SRV-FICHIERS01', 'SRV-FICHIERS02'].every((h) => W.dfsrState(L, g, 'Commun', h) === 'Normal') && W.seen(L, 'backlog', (e) => e.group === 'RG-Commun' && e.n === 0); } },
    { t: 'Au stade, Léa peut écrire dans \\\\SRV-FICHIERS02\\Commun', c: (L) => !!W.share(L, 'SRV-FICHIERS02', 'Commun') && W.canWrite(W.effective(L, 'SRV-FICHIERS02', 'Commun', '', 'lea')) },
  ],
  hints: [
    'État des lieux : <code>Get-WindowsFeature -Name FS-DFS* -ComputerName SRV-FICHIERS02</code>, <code>Get-SmbShare -CimSession SRV-FICHIERS02</code>. Une cible de racine ou de dossier est toujours un <b>partage existant</b> : DFS-N ne crée rien côté serveur.',
    'Rôles : <code>Install-WindowsFeature -Name FS-DFS-Namespace,FS-DFS-Replication -IncludeManagementTools -ComputerName SRV-FICHIERS02</code>. Racines : crée <code>C:\\DFSRoots\\Partages</code> et son partage sur chaque serveur (<code>Invoke-Command -ComputerName SRV-FICHIERS02 -ScriptBlock { … }</code> pour le dossier distant, <code>New-SmbShare … -CimSession SRV-FICHIERS02</code>), puis <code>New-DfsnRoot -Path \\\\aurora.local\\Partages -TargetPath \\\\SRV-FICHIERS01\\Partages -Type DomainV2</code> et <code>New-DfsnRootTarget</code>.',
    'Dossier : <code>New-DfsnFolder -Path \\\\aurora.local\\Partages\\Commun -TargetPath \\\\SRV-FICHIERS01\\Commun</code>, puis <code>New-DfsnFolderTarget</code> vers SRV-FICHIERS02. Le quota de transit se calcule : <code>Get-ChildItem D:\\Partages\\Commun -Recurse | Sort-Object Length -Descending | Select-Object -First 32 | Measure-Object -Property Length -Sum</code>, converti en Mo et arrondi au-dessus.',
    'Réplication : <code>New-DfsReplicationGroup</code>, <code>New-DfsReplicatedFolder</code>, <code>Add-DfsrMember -ComputerName SRV-FICHIERS01,SRV-FICHIERS02</code>, <code>Add-DfsrConnection</code> (bidirectionnelle par défaut), <code>Set-DfsrMembership … -ContentPath D:\\Partages\\Commun -PrimaryMember $true -StagingPathQuotaInMB 10240 -Force</code> sur 01, la même chose sans membre principal sur 02, puis <code>Update-DfsrConfigurationFromAD -ComputerName SRV-FICHIERS01,SRV-FICHIERS02</code> et <code>Get-DfsrBacklog … -Verbose</code>.',
  ],
  solution: {
    'SRV-FICHIERS01': `Get-WindowsFeature -Name FS-DFS* -ComputerName SRV-FICHIERS02
Install-WindowsFeature -Name FS-DFS-Namespace,FS-DFS-Replication -IncludeManagementTools -ComputerName SRV-FICHIERS02
Get-SmbShare -CimSession SRV-FICHIERS02
New-Item -ItemType Directory -Path C:\\DFSRoots\\Partages
New-SmbShare -Name Partages -Path C:\\DFSRoots\\Partages -ReadAccess Everyone
Invoke-Command -ComputerName SRV-FICHIERS02 -ScriptBlock { New-Item -ItemType Directory -Path C:\\DFSRoots\\Partages }
New-SmbShare -Name Partages -Path C:\\DFSRoots\\Partages -ReadAccess Everyone -CimSession SRV-FICHIERS02
New-SmbShare -Name Commun -Path D:\\Partages\\Commun -FullAccess Everyone -Description "Espace commun" -CimSession SRV-FICHIERS02
New-DfsnRoot -Path \\\\aurora.local\\Partages -TargetPath \\\\SRV-FICHIERS01\\Partages -Type DomainV2
New-DfsnRootTarget -Path \\\\aurora.local\\Partages -TargetPath \\\\SRV-FICHIERS02\\Partages
New-DfsnFolder -Path \\\\aurora.local\\Partages\\Commun -TargetPath \\\\SRV-FICHIERS01\\Commun
New-DfsnFolderTarget -Path \\\\aurora.local\\Partages\\Commun -TargetPath \\\\SRV-FICHIERS02\\Commun
Get-DfsnFolderTarget -Path \\\\aurora.local\\Partages\\Commun
Get-ChildItem D:\\Partages\\Commun -Recurse | Sort-Object Length -Descending | Select-Object -First 32 | Measure-Object -Property Length -Sum
New-DfsReplicationGroup -GroupName RG-Commun
New-DfsReplicatedFolder -GroupName RG-Commun -FolderName Commun -DfsnPath \\\\aurora.local\\Partages\\Commun
Add-DfsrMember -GroupName RG-Commun -ComputerName SRV-FICHIERS01,SRV-FICHIERS02
Add-DfsrConnection -GroupName RG-Commun -SourceComputerName SRV-FICHIERS01 -DestinationComputerName SRV-FICHIERS02
Set-DfsrMembership -GroupName RG-Commun -FolderName Commun -ComputerName SRV-FICHIERS01 -ContentPath D:\\Partages\\Commun -PrimaryMember $true -StagingPathQuotaInMB 10240 -Force
Set-DfsrMembership -GroupName RG-Commun -FolderName Commun -ComputerName SRV-FICHIERS02 -ContentPath D:\\Partages\\Commun -StagingPathQuotaInMB 10240 -Force
Update-DfsrConfigurationFromAD -ComputerName SRV-FICHIERS01,SRV-FICHIERS02
Get-DfsrMembership -GroupName RG-Commun | Format-Table ComputerName,ContentPath,PrimaryMember,StagingPathQuotaInMB,State
Get-DfsrBacklog -GroupName RG-Commun -FolderName Commun -SourceComputerName SRV-FICHIERS01 -DestinationComputerName SRV-FICHIERS02 -Verbose
Get-WinEvent -ComputerName SRV-FICHIERS02 -LogName "DFS Replication" -MaxEvents 5`,
  },
  solutionSteps: [
    'Au terminal : installe les rôles sur SRV-FICHIERS02 et crée les partages C:\\DFSRoots\\Partages (deux serveurs) et Commun (SRV-FICHIERS02).',
    'Dans « Outils d’administration » &gt; Gestion DFS &gt; Espaces de noms &gt; « Nouvel espace de noms… » : serveur SRV-FICHIERS01, nom Partages, « Espace de noms de domaine » avec le mode Windows Server 2008 ; ajoute ensuite le serveur d’espaces de noms SRV-FICHIERS02.',
    '« Nouveau dossier… » Commun avec les deux cibles ; accepte la création d’un groupe de réplication RG-Commun avec SRV-FICHIERS01 comme membre principal.',
    'Réplication &gt; RG-Commun &gt; onglet Appartenances &gt; Propriétés : quota de transit 10 240 Mo sur chaque membre.',
  ],
  solve: solve(6),
},
// =================================================================== 7
{
  id: 'winsrv-7', n: 7, title: 'Sortir de WSUS sans tout casser', level: 'Avancé', mins: 45,
  brief: `<p>SRV-WSUS01 (Windows Server 2019) distribue encore les correctifs de tout le parc. Microsoft a <b>déprécié WSUS</b> en septembre 2024 : il reste pris en charge, mais n’évolue plus. Et en octobre 2025, une faille critique (CVE-2025-59287) a été exploitée sur des serveurs WSUS exposés. Karim a tranché : les serveurs basculent par vagues vers <b>Azure Update Manager</b> via Azure Arc, en commençant par les deux serveurs de fichiers ; les postes suivront avec Windows Autopatch.</p>
<ul><li>sur SRV-WSUS01 : refuse les mises à jour <b>remplacées</b>, approuve pour <code>Serveurs-Pilote</code> les mises à jour de sécurité et critiques nécessaires, puis lance le nettoyage (mises à jour obsolètes, contenu inutile, ordinateurs disparus) ;</li>
<li>restreins le port 8530/8531 aux réseaux qui ont réellement besoin de WSUS : postes (<code>10.10.10.0/24</code>), serveurs (<code>10.10.20.0/24</code>) et stade (<code>10.10.40.0/24</code>) ;</li>
<li>connecte SRV-FICHIERS01 et SRV-FICHIERS02 à Azure Arc : groupe de ressources <code>rg-aurora-serveurs</code>, région <code>francecentral</code>, abonnement <code>8e4f2a6c-1d3b-4c5e-a7f9-0b2d4e6f8a1c</code>, locataire <code>5b2d8c1e-4a7f-4f0e-9b3a-2c6d1e8f7a90</code> ;</li>
<li>sors-les du groupe <code>GG-Serveurs-WSUS</code> qui filtre <code>GPO-Serveurs-WSUS</code>, et fais-leur oublier WSUS <b>sans redémarrer</b>.</li></ul>`,
  routers: { 'SRV-WSUS01': {}, 'SRV-AD01': {}, 'SRV-FICHIERS01': {}, 'SRV-FICHIERS02': {} },
  solOrder: ['SRV-WSUS01', 'SRV-AD01', 'SRV-FICHIERS01', 'SRV-FICHIERS02'],
  consoles: ['mmc', 'sm'],
  firstWindow: 't:SRV-WSUS01',
  objectives: [
    { t: 'Toutes les mises à jour remplacées sont refusées', c: (L) => L.wsus.updates.filter((u) => u.by).every((u) => u.declined) },
    { t: 'Sécurité et critiques nécessaires approuvées pour Serveurs-Pilote, aucune remplacée approuvée', c: (L) => L.wsus.updates.filter((u) => u.pilot && !u.by && ['Security Updates', 'Critical Updates'].includes(u.cls)).every((u) => u.approvals['Serveurs-Pilote'] === 'Install') && !L.wsus.updates.some((u) => u.by && Object.keys(u.approvals).length) },
    { t: 'Nettoyage WSUS effectué : mises à jour obsolètes, contenu inutile, ordinateurs disparus', c: (L) => L.wsus.cleaned && L.wsus.obsolete === 0 && !L.wsus.computers.some((c) => c.last > 30) },
    { t: 'Port WSUS limité aux réseaux postes, serveurs et stade (invités refusés)', c: (L) => ['10.10.10.57', '10.10.20.30', '10.10.40.107'].every((ip) => W.reachable(L, 'SRV-WSUS01', 8530, ip)) && !W.reachable(L, 'SRV-WSUS01', 8530, '10.10.30.44') && !W.reachable(L, 'SRV-WSUS01', 8531, '10.10.30.44') },
    { t: 'SRV-FICHIERS01 et SRV-FICHIERS02 connectés à Azure Arc (rg-aurora-serveurs, francecentral)', c: (L) => ['SRV-FICHIERS01', 'SRV-FICHIERS02'].every((h) => L.arc[h].status === 'Connected' && L.arc[h].rg === 'rg-aurora-serveurs' && L.arc[h].loc === 'francecentral') },
    { t: 'GPO-Serveurs-WSUS ne s’applique plus aux deux serveurs de fichiers, toujours à SRV-WSUS01', c: (L) => ['SRV-FICHIERS01', 'SRV-FICHIERS02'].every((h) => !W.appliedHas(L, h, 'GPO-Serveurs-WSUS') && !L.ad.groups['GG-Serveurs-WSUS'].includes(h + '$')) && W.appliedHas(L, 'SRV-WSUS01', 'GPO-Serveurs-WSUS') },
  ],
  hints: [
    'Sur SRV-WSUS01 : <code>Get-WsusComputer</code> et <code>Get-WsusUpdate -Approval AnyExceptDeclined | Where-Object { $_.UpdatesSupersedingThisUpdate -ne \'None\' }</code> listent les machines et les mises à jour remplacées. L’ordre compte : refuse les remplacées <b>avant</b> d’approuver, sinon tu approuves aussi les anciennes cumulatives.',
    'Refus : même commande, terminée par <code>| Deny-WsusUpdate</code>. Approbation : <code>Get-WsusUpdate -Classification Security -Approval Unapproved -Status FailedOrNeeded | Approve-WsusUpdate -Action Install -TargetGroupName "Serveurs-Pilote"</code>, puis la même chose avec <code>-Classification Critical</code>. Nettoyage : <code>Invoke-WsusServerCleanup -CleanupObsoleteUpdates -CleanupUnneededContentFiles -CleanupObsoleteComputers</code>.',
    'Pare-feu : <code>Get-NetFirewallRule -Name WSUS-8530-8531 | Get-NetFirewallAddressFilter</code> montre <code>Any</code>. <code>Set-NetFirewallRule -Name WSUS-8530-8531 -RemoteAddress 10.10.10.0/24,10.10.20.0/24,10.10.40.0/24</code>. Sur SRV-AD01 : <code>Remove-ADGroupMember -Identity GG-Serveurs-WSUS -Members SRV-FICHIERS01$,SRV-FICHIERS02$ -Confirm:$false</code>.',
    'Sur chaque serveur de fichiers : <code>azcmagent connect --resource-group rg-aurora-serveurs --tenant-id … --subscription-id … --location francecentral --use-device-code</code>. Un ordinateur ne voit ses nouveaux groupes qu’avec un nouveau ticket Kerberos : <code>klist purge -li 0x3e7</code> (session SYSTEM), puis <code>gpupdate /target:computer /force</code> et <code>gpresult /scope computer /r</code>.',
  ],
  solution: {
    'SRV-WSUS01': `Get-WsusServer
Get-WsusComputer
Get-WsusUpdate -Approval AnyExceptDeclined | Where-Object { $_.UpdatesSupersedingThisUpdate -ne 'None' }
Get-WsusUpdate -Approval AnyExceptDeclined | Where-Object { $_.UpdatesSupersedingThisUpdate -ne 'None' } | Deny-WsusUpdate
Get-WsusUpdate -Classification Security -Approval Unapproved -Status FailedOrNeeded | Approve-WsusUpdate -Action Install -TargetGroupName "Serveurs-Pilote"
Get-WsusUpdate -Classification Critical -Approval Unapproved -Status FailedOrNeeded | Approve-WsusUpdate -Action Install -TargetGroupName "Serveurs-Pilote"
Invoke-WsusServerCleanup -CleanupObsoleteUpdates -CleanupUnneededContentFiles -CleanupObsoleteComputers -DeclineExpiredUpdates
Get-NetFirewallRule -Name WSUS-8530-8531 | Get-NetFirewallAddressFilter
Set-NetFirewallRule -Name WSUS-8530-8531 -RemoteAddress 10.10.10.0/24,10.10.20.0/24,10.10.40.0/24
Get-NetFirewallRule -Name WSUS-8530-8531 | Get-NetFirewallAddressFilter`,
    'SRV-AD01': `Get-ADGroupMember -Identity GG-Serveurs-WSUS
Remove-ADGroupMember -Identity GG-Serveurs-WSUS -Members SRV-FICHIERS01$,SRV-FICHIERS02$ -Confirm:$false
Get-ADGroupMember -Identity GG-Serveurs-WSUS`,
    'SRV-FICHIERS01': `azcmagent show
azcmagent connect --resource-group rg-aurora-serveurs --tenant-id 5b2d8c1e-4a7f-4f0e-9b3a-2c6d1e8f7a90 --subscription-id 8e4f2a6c-1d3b-4c5e-a7f9-0b2d4e6f8a1c --location francecentral --use-device-code
azcmagent show
klist purge -li 0x3e7
gpupdate /target:computer /force
gpresult /scope computer /r`,
    'SRV-FICHIERS02': `azcmagent connect --resource-group rg-aurora-serveurs --tenant-id 5b2d8c1e-4a7f-4f0e-9b3a-2c6d1e8f7a90 --subscription-id 8e4f2a6c-1d3b-4c5e-a7f9-0b2d4e6f8a1c --location francecentral --use-device-code
klist purge -li 0x3e7
gpupdate /target:computer /force
gpresult /scope computer /r`,
  },
  solutionSteps: [
    'Dans « Outils d’administration » &gt; Services WSUS &gt; Mises à jour &gt; Toutes les mises à jour : filtre « Approbation : Non approuvées », sélectionne les mises à jour remplacées (colonne Remplacée) &gt; Refuser ; puis approuve les mises à jour de sécurité et critiques nécessaires pour Serveurs-Pilote.',
    'Options &gt; Assistant Nettoyage du serveur : coche mises à jour inutilisées, ordinateurs qui n’ont pas contacté le serveur, fichiers de mise à jour inutiles.',
    'Au terminal : règle de pare-feu, sortie du groupe GG-Serveurs-WSUS, azcmagent connect, klist purge -li 0x3e7 et gpupdate sur chaque serveur de fichiers.',
  ],
  solve: solve(7),
},
// =================================================================== 8
{
  id: 'winsrv-8', n: 8, title: 'Lundi de match', level: 'Avancé', mins: 45,
  brief: `<p>Lundi 7 h 10, après le derby. Le week-end a laissé des traces et le Service Desk ouvre dans cinquante minutes. Personne ne sait exactement qui a fait quoi, mais les symptômes sont là :</p>
<ul><li>les salles de l’Académie n’ont plus de secours DHCP, et une réservation ajoutée samedi pour le second vidéoprojecteur (<code>vp-acad02</code>) n’existe que d’un côté ;</li>
<li>certains postes du stade obtiennent une vieille adresse pour <code>srv-fichiers02</code> ;</li>
<li>au siège, <code>\\\\aurora.local\\Partages\\Commun</code> renvoie tout le monde vers le stade, à travers le lien MPLS ;</li>
<li>Claire ne peut plus rien enregistrer dans la comptabilité : la direction accorde <b>30 Go</b> ;</li>
<li>PC-STADE07 ne reçoit plus <b>aucune</b> GPO, pas même la stratégie de domaine : quelqu’un a « testé » quelque chose sur l’OU du stade vendredi soir.</li></ul>
<p>Rétablis le service, vérifie la santé de l’annuaire (<code>repadmin</code>, <code>dcdiag</code>) et laisse un état propre. Terminal ou console : à toi de choisir.</p>`,
  routers: { 'SRV-AD01': {}, 'SRV-FICHIERS01': {} },
  solOrder: ['SRV-AD01', 'SRV-FICHIERS01'],
  consoles: ['mmc', 'sm'],
  firstWindow: 't:SRV-AD01',
  objectives: [
    { t: 'DHCP : le service tourne sur SRV-AD02 et le basculement de l’Académie est revenu à l’état Normal', c: (L) => W.check.failoverOk(L) },
    { t: 'La réservation de vp-acad02 (10.10.60.51) existe aussi sur SRV-AD02', c: (L) => !!(L.dhcp['SRV-AD02'].scopes[ACAD] || { res: [] }).res.find((r) => r.ip === '10.10.60.51' && W.same(r.mac, '2c-41-38-aa-60-02')) },
    { t: 'srv-fichiers02.aurora.local ne renvoie plus que 10.10.40.30', c: (L) => { const r = W.lookup(L, 'SRV-AD01', 'srv-fichiers02.aurora.local', 'A'); return r.ans.length === 1 && r.ans[0].d === '10.10.40.30'; } },
    { t: 'Commun : les deux cibles sont en ligne et PC-LEA est servi par SRV-FICHIERS01', c: (L) => { const f = W.dfsFolder(L, '\\\\aurora.local\\Partages\\Commun'); const r = W.referral(L, '\\\\aurora.local\\Partages\\Commun', 'PC-LEA'); return !!f && f.targets.every((t) => t.state === 'Online') && r[0] && r[0].server === 'SRV-FICHIERS01'; } },
    { t: 'Quota strict de la comptabilité porté à 30 Go : Claire peut de nouveau enregistrer', c: (L) => { const q = W.quota(L, 'SRV-FICHIERS01', 'D:\\Partages\\Compta'); return !!q && q.size >= 30 * W.GB && !q.soft && !q.disabled && W.usage(L, 'SRV-FICHIERS01', 'D:\\Partages\\Compta') < q.size - 5 * W.GB; } },
    { t: 'OU Stade débloquée : PC-STADE07 applique de nouveau Default Domain Policy et GPO-Postes-Securite', c: (L) => !L.gp.block[OU('OU=Stade,OU=Postes,OU=Aurora')] && W.appliedHas(L, 'PC-STADE07', 'Default Domain Policy') && W.appliedHas(L, 'PC-STADE07', 'GPO-Postes-Securite') },
    { t: 'Santé de l’annuaire vérifiée : repadmin /replsummary et dcdiag lancés pendant l’intervention', c: (L) => W.seen(L, 'repadmin', (e) => e.fails === 0) && W.seen(L, 'dcdiag') },
  ],
  hints: [
    'Fais l’inventaire avant de corriger : <code>Get-DhcpServerv4Failover</code>, <code>Get-Service -ComputerName SRV-AD02 -Name DHCPServer</code>, <code>Resolve-DnsName srv-fichiers02</code>, <code>Get-GPInheritance -Target "OU=Stade,OU=Postes,OU=Aurora,DC=aurora,DC=local"</code>. Côté fichiers (terminal SRV-FICHIERS01) : <code>Get-DfsnFolderTarget -Path \\\\aurora.local\\Partages\\Commun</code> et <code>Get-FsrmQuota</code>.',
    'DHCP : <code>Get-Service -ComputerName SRV-AD02 -Name DHCPServer | Start-Service</code>. Le basculement revient en état Normal, mais la configuration modifiée pendant la coupure ne se recopie pas toute seule : <code>Invoke-DhcpServerv4FailoverReplication -ScopeId 10.10.60.0 -Force</code>.',
    'DNS : <code>Get-DnsServerResourceRecord -ZoneName aurora.local -Name srv-fichiers02</code> montre deux A, dont un statique. <code>Remove-DnsServerResourceRecord -ZoneName aurora.local -Name srv-fichiers02 -RRType A -RecordData 10.10.40.31 -Force</code>. GPO : <code>Set-GPInheritance -Target "OU=Stade,…" -IsBlocked No</code>, puis <code>Invoke-GPUpdate -Computer PC-STADE07 -Force -RandomDelayInMinutes 0</code>.',
    'Sur SRV-FICHIERS01 : <code>Set-DfsnFolderTarget -Path \\\\aurora.local\\Partages\\Commun -TargetPath \\\\SRV-FICHIERS01\\Commun -State Online</code> et <code>Set-FsrmQuota -Path D:\\Partages\\Compta -Size 30GB</code>. Termine par <code>repadmin /replsummary</code> et <code>dcdiag /test:dns</code> sur SRV-AD01.',
  ],
  solution: {
    'SRV-AD01': `Get-DhcpServerv4Failover
Get-Service -ComputerName SRV-AD02 -Name DHCPServer
Get-Service -ComputerName SRV-AD02 -Name DHCPServer | Start-Service
Get-DhcpServerv4Failover
Get-DhcpServerv4Reservation -ScopeId 10.10.60.0 -ComputerName SRV-AD02
Invoke-DhcpServerv4FailoverReplication -ScopeId 10.10.60.0 -Force
Get-DhcpServerv4Reservation -ScopeId 10.10.60.0 -ComputerName SRV-AD02
Resolve-DnsName srv-fichiers02
Get-DnsServerResourceRecord -ZoneName aurora.local -Name srv-fichiers02
Remove-DnsServerResourceRecord -ZoneName aurora.local -Name srv-fichiers02 -RRType A -RecordData 10.10.40.31 -Force
Get-GPInheritance -Target "OU=Stade,OU=Postes,OU=Aurora,DC=aurora,DC=local"
Set-GPInheritance -Target "OU=Stade,OU=Postes,OU=Aurora,DC=aurora,DC=local" -IsBlocked No
Invoke-GPUpdate -Computer PC-STADE07 -Force -RandomDelayInMinutes 0
gpresult /s PC-STADE07 /scope computer /r
repadmin /replsummary
dcdiag /test:dns`,
    'SRV-FICHIERS01': `Get-DfsnFolderTarget -Path \\\\aurora.local\\Partages\\Commun
Set-DfsnFolderTarget -Path \\\\aurora.local\\Partages\\Commun -TargetPath \\\\SRV-FICHIERS01\\Commun -State Online
Get-FsrmQuota -Path D:\\Partages\\Compta
Set-FsrmQuota -Path D:\\Partages\\Compta -Size 30GB
Get-FsrmQuota -Path D:\\Partages\\Compta | Format-List Path,Size,SoftLimit,Usage`,
  },
  solutionSteps: [
    'Gestionnaire de serveur &gt; Tous les serveurs : démarre le service DHCP de SRV-AD02. Dans DHCP, clic droit sur l’étendue 10.10.60.0 &gt; « Répliquer l’étendue ».',
    'DNS &gt; aurora.local : supprime l’enregistrement A statique srv-fichiers02 = 10.10.40.31.',
    'Gestion DFS &gt; Espaces de noms &gt; \\\\aurora.local\\Partages &gt; Commun : clic droit sur la cible \\\\SRV-FICHIERS01\\Commun &gt; « Activer la cible du dossier ».',
    'FSRM &gt; Quotas : modifie la limite de D:\\Partages\\Compta à 30 Go (quota inconditionnel).',
    'Gestion de stratégie de groupe &gt; OU Stade : décoche « Bloquer l’héritage », puis « Mise à jour de la stratégie de groupe… » sur l’OU. Lance repadmin /replsummary et dcdiag au terminal.',
  ],
  solve: (L) => {
    const fo = L.dhcp['SRV-AD01'].fo['AD01-AD02-Academie'];
    L.dhcp['SRV-AD02'].svc = 'Running'; fo.state = 'Normal'; fo.since = null; L.dhcp['SRV-AD02'].fo['AD01-AD02-Academie'].state = 'Normal';
    L.dhcp['SRV-AD02'].scopes[ACAD] = W.copy(L.dhcp['SRV-AD01'].scopes[ACAD]);
    const z = L.dns.zones['aurora.local']; z.recs = z.recs.filter((r) => !(r.n === 'srv-fichiers02' && r.d === '10.10.40.31'));
    L.dfsn.folders['\\\\aurora.local\\Partages\\Commun'].targets.forEach((t) => { t.state = 'Online'; });
    W.quota(L, 'SRV-FICHIERS01', 'D:\\Partages\\Compta').size = 30 * W.GB;
    delete L.gp.block[OU('OU=Stade,OU=Postes,OU=Aurora')];
    W.gpupdate(L, 'PC-STADE07', 'both', 'remote');
    W.log(L, 'repadmin', { fails: 0 }); W.log(L, 'dcdiag', { dc: 'SRV-AD01', ok: true });
    W.touch(L);
  },
},
];
})(typeof window !== 'undefined' ? window : globalThis);

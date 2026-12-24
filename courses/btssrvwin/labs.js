/* Uptime · Windows Server au quotidien — les huit missions. Chaque objectif lit l'état des serveurs, des stratégies et des postes, jamais la frappe.
   Les missions 1, 2, 3, 4, 6 et 7 se font entièrement dans PowerShell, au choix avec les consoles. Les missions 5 et 8 demandent les consoles. */
(function (G) {
'use strict';
const W = G.SWX, { op, gop, at, same, low, chk, GB } = W, F1 = W.F1, F2 = W.F2, DP = W.DP, WS = 'SRV-WSUS01', A1 = 'SRV-AD01', A2 = 'SRV-AD02';
const PILDN = '"OU=Pilote,OU=Postes,OU=Aurora,DC=aurora,DC=local"', PSTDN = '"OU=Postes,OU=Aurora,DC=aurora,DC=local"', BOUTDN = '"OU=Boutique,OU=Postes,OU=Aurora,DC=aurora,DC=local"', BURDN = '"OU=Bureaux,OU=Postes,OU=Aurora,DC=aurora,DC=local"', USRDN = '"OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local"';
const KPOL = '"HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System"', KUSB = '"HKLM\\Software\\Policies\\Microsoft\\Windows\\RemovableStorageDevices"', KLAPS = '"HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\LAPS"';
const TR = { t: 'Le compte rendu est rempli : Fait, Pourquoi, Vérifié (une vraie phrase chacun)', c: (L) => W.report(L) };
const TRACE = '<p><b>Ta trace pour le portfolio.</b> Termine par <code>Compte-rendu.txt</code> : ce que tu as fait, pourquoi, comment tu l’as vérifié. Dans l’onglet « Dossier », ou depuis PC-SUPPORT.</p>';
const SAFE = '<p class="tip"><b>Tu ne peux rien casser.</b> « Réinitialiser », en haut, remet tous les serveurs dans leur état de départ.</p>';
const cr = (a, b, c) => `Set-Content Compte-rendu.txt "Fait : ${a}"\nAdd-Content Compte-rendu.txt "Pourquoi : ${b}"\nAdd-Content Compte-rendu.txt "Vérifié : ${c}"`;
const crT = (L, a, b, c) => W.crSet(L, `Fait : ${a}\nPourquoi : ${b}\nVérifié : ${c}\n`);
const idx = (L, k, p) => L.ev.findIndex((e) => e.kind === k && (!p || p(e))), last = (L, k, p) => W.lastAt(L, k, p), okk = (L, ...c) => { for (const x of c) if (x) throw Error('btssrvwin, solution : ' + x); };
const LOCK = 'GPO-Postes-Verrouillage', PCS = W.pcsAll;

// ===================================================================== le monde après les missions précédentes
const ADMIPS = ['10.10.10.60', '10.10.20.40'];
const after1 = (L) => { W.fwRule(L, F2, 'WINRM-HTTP-In-TCP').remote = ADMIPS.slice(); W.fwRule(L, F2, 'RemoteDesktop-UserMode-In-TCP').remote = ['10.10.10.60']; };
const after2 = (L) => { after1(L); W.newGpo(L, LOCK, { comment: 'Verrouille les sessions oubliées, bloque les clés USB', owner: 'adm-alternant', status: 'UserSettingsDisabled', ver: { c: 2, u: 0 }, created: at(2028, 2, 8, 10, 5), modified: at(2028, 2, 8, 10, 9), reg: W.regOf('inact', 600).concat(W.regOf('usb')) }); L.gp.links.push({ gpo: LOCK, som: W.POSTES, on: true, enf: false, order: 2 }); };
const after4 = (L) => { after2(L); W.newGpo(L, 'GPO-Postes-LAPS', { comment: 'Mot de passe administrateur local géré', owner: 'adm-alternant', status: 'UserSettingsDisabled', ver: { c: 2, u: 0 }, reg: W.regOf('lapsdir').concat(W.regOf('lapsdec')) }); L.gp.links.push({ gpo: 'GPO-Postes-LAPS', som: W.POSTES, on: true, enf: false, order: 3 }); L.laps.self.push(W.POSTES); L.laps.read.push({ ou: W.POSTES, g: 'GG-Admin-Postes' }); L.deleg.push({ ou: W.PATHS.users, g: 'GG-Admin-Postes', right: 'reset' }); };
const after6 = (L) => { after4(L); L.feat[A2].push('AD-Domain-Services', 'DNS', 'FS-DFS-Replication', 'RSAT-AD-PowerShell', 'RSAT-ADDS', 'GPMC'); L.dom.dcs.push(A2); L.ad.comps[A2].ou = 'OU=Domain Controllers,' + L.dom.dn; L.nic[A1].dns = ['10.10.20.11', '127.0.0.1']; L.nic[A2].dns = ['10.10.20.10', '127.0.0.1']; for (const h of Object.keys(L.nic)) if (![A1, A2].includes(h)) L.nic[h].dns = ['10.10.20.10', '10.10.20.11']; for (const s of Object.values(L.dhcp)) s.dns = ['10.10.20.10', '10.10.20.11']; };

const DOC = {
1: `Tournée du lundi 7 février 2028
Karim Haddad

1. SRV-FICHIERS02, le nouveau serveur de la boutique
   Ondalis l'a installé vendredi et a coupé la gestion à distance.
   Il faut pouvoir l'administrer depuis nos bureaux.

   Gestion à distance (WinRM, port 5985)   seulement depuis
        PC-ADMIN     10.10.10.60
        SRV-WSUS01   10.10.20.40   il lancera bientôt nos scripts
   Bureau à distance (port 3389)           seulement depuis
        PC-ADMIN     10.10.10.60   avec authentification au niveau du réseau (NLA)

   En attendant, on l'ouvre par la console de sa machine virtuelle :
   c'est le terminal SRV-FICHIERS02 de cette mission.

2. Les autres serveurs
   Deux services se sont arrêtés pendant le week-end, sur deux serveurs.
   Trouve-les, relance-les.
`,
2: `Demande n° 611 : sessions oubliées
De : Claire Dubois. Validée par : Karim Haddad

« Hier midi, l'écran de l'accueil est resté ouvert une heure. N'importe quel
visiteur pouvait lire le planning. Et Hugo a encore retiré un virus venu
d'une clé USB. »

Réglage attendu sur TOUS les postes
  Nom de la GPO        GPO-Postes-Verrouillage
  Verrouillage         après 10 minutes sans activité (600 secondes)
  Clés USB             tout stockage amovible refusé
  Partie utilisateur   désactivée : elle ne contient rien

Méthode imposée par Karim
  1. Sauvegarder toutes les GPO avant de toucher à quoi que ce soit
     (sur PC-ADMIN, dossier C:\\Sauvegardes\\GPO).
  2. Pilote : lier à l'unité Pilote, vérifier sur PC-TEST.
  3. Ensuite seulement : lier à l'unité Postes, retirer le lien du pilote.
  4. Vérifier sur PC-ACCUEIL et PC-BOUT02.
`,
'2b': `Mémo : les deux valeurs du Registre derrière ces réglages

Verrouillage
  Clé      HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System
  Valeur   InactivityTimeoutSecs   DWord   durée en secondes

Clés USB
  Clé      HKLM\\Software\\Policies\\Microsoft\\Windows\\RemovableStorageDevices
  Valeur   Deny_All                DWord   1 pour refuser

Dans l'éditeur de stratégies, tu ne vois pas ces clés : tu coches un
paramètre en français, et l'éditeur écrit la valeur pour toi.
`,
3: `Tickets du vendredi 11 février 2028

N° 624, Sonia Pereira, boutique, PC-BOUT02
  « Tout le monde a l'écran qui se verrouille, sauf nous. Et ma clé USB
  marche toujours : c'est normal ? »

N° 625, Marc Olive, comptabilité, PC-COMPTA02
  « On m'avait dit dix minutes. Chez moi, ça se verrouille au bout d'une heure. »

N° 627, Gérard Blanc, direction, PC-DIR01
  « Mon lecteur U: a disparu depuis hier. »

Note de Karim
  Ondalis a fait des essais jeudi. Rien n'a été noté.
  Ne supprime aucune GPO, ne touche pas au contenu de GPO-Postes-Verrouillage :
  elle fonctionne ailleurs. GPO-Direction-Lecteurs reste réservée à GG-Direction.
`,
4: `Audit des pouvoirs sur les postes, mardi 15 février 2028
Karim Haddad

Constats
  - Des utilisateurs sont administrateurs de leur propre poste.
  - Le compte Administrateur local a le même mot de passe sur tous les postes.
    Un poste volé, et les autres s'ouvrent.
  - Léa et Hugo passent par moi pour chaque mot de passe oublié.

Décisions
  1. Administrateurs d'un poste : Admins du domaine et GG-Admin-Postes.
     Le compte local Administrateur reste. Personne d'autre.
  2. Windows LAPS sur tous les postes (unité Postes)
        GPO                      GPO-Postes-LAPS
        Répertoire               Active Directory (BackupDirectory = 2)
        Déchiffreur autorisé     AURORA\\GG-Admin-Postes
     Seul GG-Admin-Postes lit ces mots de passe.
  3. GG-Admin-Postes peut réinitialiser les mots de passe des comptes
     de l'unité Utilisateurs. Rien de plus : pas de contrôle total.
`,
'4b': `Mémo LAPS et délégation

GPO, clé HKLM\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\LAPS
  BackupDirectory               DWord    2
  ADPasswordEncryptionPrincipal String   AURORA\\GG-Admin-Postes

Dans l'annuaire, sur l'unité Postes
  le poste a le droit d'ÉCRIRE son mot de passe   Set-LapsADComputerSelfPermission
  le groupe a le droit de le LIRE                 Set-LapsADReadPasswordPermission

Déléguer la réinitialisation, sur l'unité Utilisateurs
  dsacls "OU=…" /I:S /G "AURORA\\Groupe:CA;Reset Password;user"
`,
5: `Le disque D: de SRV-FICHIERS01 est plein à 96 %
Vendredi 18 février 2028

Décisions de Gérard Blanc
  - Commun : 30 Go au plus, limite stricte.
  - Commun : plus aucun fichier audio ni vidéo.
  - On ne supprime rien sans l'accord écrit du propriétaire.

Accord reçu ce matin
  Thomas Vidal : « Les quatre vidéos Rallye-1 à Rallye-4 sont à moi, elles
  n'ont rien à faire là. Supprime-les. »

Clichés instantanés de D:
  Aujourd'hui : 2 % du disque, aucun horaire.
  À régler : 10 % du disque, deux clichés par jour, à 7 h et à 12 h.

Ticket n° 640, Marc Olive
  « J'ai effacé Budget-2028.txt dans Compta en voulant le renommer. Claire en
  a besoin à 14 h. » Marc est devant PC-COMPTA02 : aide-le à le retrouver
  lui-même.
`,
6: `Chantier : un second contrôleur de domaine
Mardi 22 février 2028. Karim Haddad

Pourquoi : si SRV-AD01 s'arrête, plus personne n'ouvre sa session.

  Serveur        SRV-AD02, 10.10.20.11, déjà membre du domaine
  Domaine        aurora.local, site Siege, avec le rôle DNS
  Mode DSRM      Secours-Aurora-2028 (à ranger au coffre)
  Compte         AURORA\\int-alternant, ouvert pour ce chantier seulement
                 mot de passe Chantier-22-fevrier!

DNS après l'installation
  SRV-AD01 interroge   10.10.20.11 puis 127.0.0.1
  SRV-AD02 interroge   10.10.20.10 puis 127.0.0.1
  Postes (DHCP sur SRV-AD01, étendues 10.10.10.0 et 10.10.30.0)
                       10.10.20.10 et 10.10.20.11

Essai autorisé aujourd'hui à 12 h 30, l'accueil est prévenu
  Redémarrer SRV-AD01. Pendant son absence, fermer et rouvrir la session
  d'Inès sur PC-ACCUEIL.

À la fin
  Les deux contrôleurs tournent, la réplication est sans erreur,
  et le compte int-alternant est désactivé.
`,
7: `Mises à jour de février 2028 : bilan du pilote
Léa Martin, vendredi 25 février. Numéros de KB inventés pour l'exercice.

Groupe Pilote (SRV-FICHIERS02 et PC-TEST), quinze jours d'essai
  KB5099101  Windows Server 2025      rien à signaler
  KB5099125  service d'impression     rien à signaler
  KB5099134  Windows 11               rien à signaler
  KB5099118  .NET Framework           le logiciel de caisse ne démarre plus.
             Retirée du pilote, ticket ouvert chez l'éditeur. NE PAS DIFFUSER.

Décision de Karim
  Serveurs   KB5099101 et KB5099125
  Postes     KB5099134
  Les deux cumulatives de janvier sont remplacées par celles de février :
  les refuser.
`,
'7b': `Demande n° 652 : l'état des serveurs, chaque lundi
Karim Haddad

Je veux un tableau chaque lundi à 7 h, sans que personne ne se connecte.

  Script      C:\\Scripts\\Etat-Serveurs.ps1 sur SRV-WSUS01 (Léa l'a commencé)
  Résultat    C:\\Rapports\\Etat-Serveurs.csv, séparateur ;
  Colonnes    Serveur ; DemarreLe ; LibreGo ; Etat
  Serveurs    SRV-FICHIERS01, SRV-FICHIERS02, SRV-WSUS01
  Tâche       Etat-Serveurs, compte de service gmsa-scripts$
              (mot de passe géré par Windows : LogonType Password)

LibreGo : place libre sur D:, en Go, sans décimale.
Un serveur éteint ne doit pas arrêter le script : sa ligne indique
« injoignable ». Ce matin, justement, SRV-FICHIERS02 est coupé :
l'électricien travaille à la boutique.
`,
8: `Projet Boutique : des dossiers qui ne dépendent plus du siège
Mardi 7 mars 2028. Validé par Gérard Blanc

Besoin de Sonia Pereira
  « Quand la liaison avec le siège tombe, je n'ai plus mes tarifs. Et je ne
  veux rien changer dans mes habitudes : mon lecteur B:, c'est tout. »

Solution retenue
  Chemin unique       \\\\aurora.local\\Partages\\Boutique
  Espace de noms      Partages, porté par SRV-FICHIERS01 et SRV-FICHIERS02
  Copies              D:\\Partages\\Boutique sur les deux serveurs,
                      partage Boutique, groupe de réplication RG-Boutique
  Contenu de départ   celui de SRV-FICHIERS01 fait foi
  Lecteur B:          GPO-Boutique-Lecteurs, à diriger vers le chemin unique

Recette
  Sonia enregistre un document : c'est SRV-FICHIERS02 qui répond.
  On arrête le service Serveur (LanmanServer) de SRV-FICHIERS02 :
  Sonia ouvre encore B:. Puis on relance le service.

À livrer avant de commencer
  Plan-deploiement.txt, cinq lignes (à remplir dans l'onglet Dossier).
`,
'8b': `Message de Karim, 8 h 50

Le contrat d'Ondalis pour les serveurs s'est terminé le 29 février. Leur compte
ext.ondalis est encore administrateur de SRV-FICHIERS02, et il est toujours actif.
Retire-le du groupe local et désactive le compte. On ne le supprime pas :
il apparaît dans des journaux.
`,
};
const PLAN8 = [['Quoi', 'Ce qui change, en une phrase, pour qui.'], ['Quand', 'Jour, heure de début, heure de fin.'], ['Contrôle', 'Comment on saura que ça marche.'], ['Retour arrière', 'Ce que l’on fait si ça ne marche pas.'], ['Qui prévenir', 'Noms et moyen de contact.']];

const LEA = `# Etat-Serveurs.ps1 : état des serveurs (Léa, 23/02/2028)
# À finir : un seul serveur, et rien si un serveur ne répond pas.
$serveurs = 'SRV-FICHIERS01'

foreach ($s in $serveurs) {
    $os = Get-CimInstance Win32_OperatingSystem -ComputerName $s
    $d  = Get-CimInstance Win32_LogicalDisk -ComputerName $s -Filter "DeviceID='D:'"
    [pscustomobject]@{
        Serveur   = $s
        DemarreLe = $os.LastBootUpTime
        LibreGo   = [math]::Round($d.FreeSpace / 1GB)
        Etat      = 'OK'
    }
}
`;
const FIN7 = `# Etat-Serveurs.ps1 : tableau du lundi (demande 652)
$serveurs = 'SRV-FICHIERS01', 'SRV-FICHIERS02', 'SRV-WSUS01'

$rapport = foreach ($s in $serveurs) {
    try {
        $os = Get-CimInstance Win32_OperatingSystem -ComputerName $s -ErrorAction Stop
        $d  = Get-CimInstance Win32_LogicalDisk -ComputerName $s -Filter "DeviceID='D:'" -ErrorAction Stop
        [pscustomobject]@{ Serveur = $s; DemarreLe = $os.LastBootUpTime; LibreGo = [math]::Round($d.FreeSpace / 1GB); Etat = 'OK' }
    }
    catch {
        [pscustomobject]@{ Serveur = $s; DemarreLe = ''; LibreGo = ''; Etat = 'injoignable' }
    }
}
$rapport | Export-Csv C:\\Rapports\\Etat-Serveurs.csv -Delimiter ';' -NoTypeInformation -Encoding UTF8`;
const DOCS = { LEA, FIN7 };

// ===================================================================== solutions PowerShell (rejouées telles quelles par solve)
const SOL = {
1: { 'SRV-FICHIERS02': `hostname
Enable-PSRemoting -Force
Get-NetFirewallRule | Format-Table Name, Enabled
Set-NetFirewallRule -Name WINRM-HTTP-In-TCP -RemoteAddress 10.10.10.60, 10.10.20.40
Set-NetFirewallRule -Name RemoteDesktop-UserMode-In-TCP -RemoteAddress 10.10.10.60
Get-ItemProperty "HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server\\WinStations\\RDP-Tcp" -Name UserAuthentication
Set-ItemProperty "HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server\\WinStations\\RDP-Tcp" -Name UserAuthentication -Value 1
Get-NetFirewallRule -Name WINRM-HTTP-In-TCP | Get-NetFirewallAddressFilter`, 'PC-ADMIN': `Get-Content Tournee.txt
Test-NetConnection SRV-FICHIERS02 -Port 5985
Test-WSMan SRV-FICHIERS02
Invoke-Command -ComputerName SRV-FICHIERS01, SRV-FICHIERS02, SRV-WSUS01 { Get-Service | Where-Object { $_.Status -eq "Stopped" -and $_.StartType -eq "Automatic" } }
Invoke-Command SRV-FICHIERS01 { Start-Service Spooler }
Invoke-Command SRV-WSUS01 { Start-Service W32Time }
Invoke-Command SRV-FICHIERS02 { Get-Volume }`, 'PC-SUPPORT': cr('gestion à distance rétablie et limitée sur SRV-FICHIERS02, deux services relancés', 'le serveur était livré fermé, et deux services s’étaient arrêtés ce week-end', 'Invoke-Command répond depuis PC-ADMIN, plus aucun service arrêté à tort') },
2: { 'PC-ADMIN': `Get-Content Demande-611.txt
Get-GPO -All | Format-Table DisplayName, GpoStatus
New-Item C:\\Sauvegardes\\GPO -ItemType Directory
Backup-GPO -All -Path C:\\Sauvegardes\\GPO
New-GPO -Name GPO-Postes-Verrouillage -Comment "Verrouille les sessions oubliées, bloque les clés USB"
Set-GPRegistryValue GPO-Postes-Verrouillage -Key ${KPOL} -ValueName InactivityTimeoutSecs -Type DWord -Value 600
Set-GPRegistryValue GPO-Postes-Verrouillage -Key ${KUSB} -ValueName Deny_All -Type DWord -Value 1
(Get-GPO GPO-Postes-Verrouillage).GpoStatus = "UserSettingsDisabled"
New-GPLink GPO-Postes-Verrouillage -Target ${PILDN}
Invoke-GPUpdate PC-TEST -RandomDelayInMinutes 0
gpresult /s PC-TEST /scope computer /r
New-GPLink GPO-Postes-Verrouillage -Target ${PSTDN}
Remove-GPLink GPO-Postes-Verrouillage -Target ${PILDN}
Get-GPInheritance ${BOUTDN}
Invoke-GPUpdate PC-ACCUEIL -RandomDelayInMinutes 0
Invoke-GPUpdate PC-BOUT02 -RandomDelayInMinutes 0
gpresult /s PC-ACCUEIL /scope computer /r
gpresult /s PC-BOUT02 /scope computer /r`, 'PC-SUPPORT': cr('GPO-Postes-Verrouillage créée, essayée sur le pilote, puis liée à l’unité Postes', 'demande 611, des sessions restaient ouvertes et une clé USB a apporté un virus', 'gpresult montre la GPO sur PC-TEST, PC-ACCUEIL et PC-BOUT02') },
3: { 'PC-ADMIN': `Get-Content Tickets.txt
gpresult /s PC-BOUT02 /scope computer /r
Get-GPInheritance ${BOUTDN}
Set-GPInheritance ${BOUTDN} -IsBlocked No
gpresult /s PC-COMPTA02 /scope computer /r
Get-GPInheritance ${BURDN}
Get-GPRegistryValue GPO-Essai-Ondalis -Key ${KPOL} -ValueName InactivityTimeoutSecs
Set-GPLink GPO-Essai-Ondalis -Target ${BURDN} -LinkEnabled No
gpresult /s PC-DIR01 /scope user /r
Get-GPPermission GPO-Direction-Lecteurs -All | Format-Table Trustee, Permission
Set-GPPermission GPO-Direction-Lecteurs -TargetName "Ordinateurs du domaine" -TargetType Group -PermissionLevel GpoRead
Invoke-GPUpdate PC-BOUT02, PC-COMPTA02, PC-DIR01, PC-ACCUEIL -RandomDelayInMinutes 0
gpresult /s PC-DIR01 /scope user /r
gpresult /s PC-BOUT02 /scope computer /r`, 'PC-SUPPORT': cr('héritage rétabli sur Boutique, lien GPO-Essai-Ondalis désactivé, lecture rendue aux ordinateurs sur GPO-Direction-Lecteurs', 'trois restes d’essais d’Ondalis, un par ticket', 'gpresult montre les bonnes GPO sur PC-BOUT02, PC-COMPTA02 et PC-DIR01') },
4: { 'PC-ADMIN': `Get-Content Audit.txt
$postes = Get-ADComputer -Filter * -SearchBase ${PSTDN} | Select-Object -ExpandProperty Name
$postes
Invoke-Command -ComputerName $postes { Get-LocalGroupMember Administrateurs }
Invoke-Command PC-COMPTA02 { Remove-LocalGroupMember Administrateurs -Member AURORA\\marc.olive }
Invoke-Command PC-COMM01 { Remove-LocalGroupMember Administrateurs -Member AURORA\\thomas.vidal }
Invoke-Command PC-ACCUEIL { Remove-LocalGroupMember Administrateurs -Member "AURORA\\Utilisateurs du domaine" }
New-GPO GPO-Postes-LAPS -Comment "Mot de passe administrateur local géré"
Set-GPRegistryValue GPO-Postes-LAPS -Key ${KLAPS} -ValueName BackupDirectory -Type DWord -Value 2
Set-GPRegistryValue GPO-Postes-LAPS -Key ${KLAPS} -ValueName ADPasswordEncryptionPrincipal -Type String -Value "AURORA\\GG-Admin-Postes"
Set-LapsADComputerSelfPermission -Identity ${PSTDN}
Set-LapsADReadPasswordPermission -Identity ${PSTDN} -AllowedPrincipals GG-Admin-Postes
New-GPLink GPO-Postes-LAPS -Target ${PSTDN}
Invoke-GPUpdate -Computer $postes -RandomDelayInMinutes 0
Get-LapsADPassword PC-ACCUEIL -AsPlainText
dsacls ${USRDN} /I:S /G "AURORA\\GG-Admin-Postes:CA;Reset Password;user"
dsacls ${USRDN} /I:S /G "AURORA\\GG-Admin-Postes:RPWP;pwdLastSet;user"
dsacls ${USRDN}`, 'PC-SUPPORT': cr('droits d’administrateur retirés sur trois postes, LAPS déployé, réinitialisation déléguée à GG-Admin-Postes', 'audit du 15 février, trop de pouvoirs et un mot de passe commun', 'chaque poste a son mot de passe dans l’annuaire, lu avec mon compte d’administration') },
6: { 'SRV-AD02': `whoami
Get-DnsClientServerAddress
Install-WindowsFeature AD-Domain-Services -IncludeManagementTools
Install-ADDSDomainController -DomainName aurora.local -SiteName Siege -InstallDns
Secours-Aurora-2028
Secours-Aurora-2028
O
Get-ADDomainController -Filter * | Select-Object Name, Site, IPv4Address
repadmin /replsummary
Set-DnsClientServerAddress -InterfaceAlias Ethernet -ServerAddresses 10.10.20.10, 127.0.0.1
Invoke-Command SRV-AD01 { Set-DnsClientServerAddress -InterfaceAlias Ethernet -ServerAddresses 10.10.20.11, 127.0.0.1 }
Invoke-Command SRV-AD01 { Set-DhcpServerv4OptionValue -ScopeId 10.10.10.0 -DnsServer 10.10.20.10, 10.10.20.11 }
Invoke-Command SRV-AD01 { Set-DhcpServerv4OptionValue -ScopeId 10.10.30.0 -DnsServer 10.10.20.10, 10.10.20.11 }
dcdiag /s:SRV-AD02 /test:dns
Restart-Computer SRV-AD01 -Force`, 'PC-ACCUEIL': `nltest /dsgetdc:aurora.local /force
logoff
whoami`, 'PC-ADMIN': `runas /user:AURORA\\int-alternant powershell
Chantier-22-fevrier!
Start-Sleep 240
repadmin /replsummary
dcdiag /s:SRV-AD01 /q
Disable-ADAccount int-alternant
exit`, 'PC-SUPPORT': cr('SRV-AD02 promu contrôleur de domaine, DNS croisés, deux DNS donnés aux postes', 'un seul contrôleur rendait toute l’entreprise dépendante de lui', 'pendant l’absence de SRV-AD01, Inès a ouvert sa session grâce à SRV-AD02') },
7: { 'SRV-WSUS01': `Get-WsusUpdate -Approval AnyExceptDeclined | Format-Table Title, Approved
Get-WsusUpdate | Where-Object { $_.Title -like "*KB5099101*" -or $_.Title -like "*KB5099125*" } | Approve-WsusUpdate -Action Install -TargetGroupName Serveurs
Get-WsusUpdate | Where-Object Title -like "*KB5099134*" | Approve-WsusUpdate -Action Install -TargetGroupName Postes
Get-WsusUpdate | Where-Object Title -like "2028-01*" | Deny-WsusUpdate
Get-Content C:\\Scripts\\Etat-Serveurs.ps1
New-Item C:\\Rapports -ItemType Directory
Set-Content C:\\Scripts\\Etat-Serveurs.ps1 @'
${FIN7}
'@
C:\\Scripts\\Etat-Serveurs.ps1
Import-Csv C:\\Rapports\\Etat-Serveurs.csv -Delimiter ";"
$action = New-ScheduledTaskAction -Execute powershell.exe -Argument "-NoProfile -File C:\\Scripts\\Etat-Serveurs.ps1"
$quand = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Monday -At 07:00
$qui = New-ScheduledTaskPrincipal -UserId AURORA\\gmsa-scripts$ -LogonType Password
Register-ScheduledTask Etat-Serveurs -Action $action -Trigger $quand -Principal $qui
Start-ScheduledTask Etat-Serveurs
Get-ScheduledTaskInfo Etat-Serveurs
Get-Content C:\\Rapports\\Etat-Serveurs.csv`, 'PC-SUPPORT': cr('mises à jour de février approuvées pour Serveurs et Postes, script Etat-Serveurs terminé et planifié le lundi à 7 h', 'bilan du pilote et demande 652', 'la tâche rend le code 0 et le CSV contient trois lignes, dont SRV-FICHIERS02 injoignable') },
};
const ORDER = { 1: ['SRV-FICHIERS02', 'PC-ADMIN', 'PC-SUPPORT'], 6: ['SRV-AD02', 'PC-ACCUEIL', 'PC-ADMIN', 'PC-SUPPORT'] };
const play = (n) => { const o = ORDER[n] || Object.keys(SOL[n]); return { routers: Object.fromEntries(o.map((k) => [k, {}])), solution: SOL[n], solOrder: o, solve: (L) => W.replay(L, SOL[n], o) }; };
W.LABDOC = { LEA, FIN7, PLAN8 };
const docs = (...l) => l;

// ===================================================================== lectures partagées par plusieurs objectifs
const link = (L, gpo, som) => L.gp.links.find((k) => k.gpo === gpo && same(k.som, som)), locksAt = (L, h, v = 600) => W.pol(L, h, 'inact') === v && W.polFrom(L, h, 'inact') === LOCK;
const plain = (L, h) => L.loc[h].every((m) => ['Administrateur', 'Admins du domaine', 'GG-Admin-Postes'].includes(m)) && L.loc[h].includes('GG-Admin-Postes');
const POSTES = PCS.slice();
const csv = (L) => { const f = L.files[WS + '|c:\\rapports\\etat-serveurs.csv']; if (!f) return null; const cut = (l) => l.split(';').map((x) => x.replace(/^"|"$/g, '')), l = f.t.trim().split('\n').filter((x) => !x.startsWith('#')).map(cut), h = (l[0] || []).map(low); return { at: f.at, heads: h, rows: l.slice(1).map((r) => Object.fromEntries(h.map((k, i) => [k, r[i]]))) }; };

G.LABS = [
// =================================================================== 1
Object.assign({ id: 'btssrvwin-1', n: 1, title: 'La tournée du matin', level: 'Fondation', mins: 25, consoles: ['dossier', 'sm'], firstWindow: 'c:dossier', topo: ['PC-ADMIN', F1, WS, F2],
  world: { now: at(2028, 2, 7, 8, 40), docs: docs(['Tournee.txt', DOC[1]]) },
  setup(L) { L.smOn = ['PC-ADMIN', F2]; Object.assign(L.rem[F2], { winrm: false, nla: false }); W.fwRule(L, F2, 'WINRM-HTTP-In-TCP').on = false; const d = L.t0; L.svc[F1] = { Spooler: 'Stopped' }; L.svc[WS] = { W32Time: 'Stopped' }; L.sysev[F1] = [{ at: d - 33 * 3600e3, id: 7034, lvl: 'Error', prov: 'Service Control Manager', msg: 'Le service Spouleur d’impression s’est terminé de manière inattendue. Ceci s’est produit 3 fois.' }]; L.sysev[WS] = [{ at: d - 30 * 3600e3, id: 7036, lvl: 'Information', prov: 'Service Control Manager', msg: 'Le service Temps Windows est entré dans l’état : arrêté.' }]; },
  brief: `<p><b>Lundi 7 février 2028, 8 h 40.</b> Première tournée des serveurs Windows. Un serveur tout neuf ne répond pas à distance, et deux services se sont arrêtés ce week-end.</p>${SAFE}<ul><li>Lis <b>Tournee.txt</b> dans l’onglet « Dossier ».</li><li>Commence par <b>SRV-FICHIERS02</b>, par la console de sa machine virtuelle : rends-le administrable, mais pas par n’importe qui.</li><li>Puis reviens sur <b>PC-ADMIN</b> et fais la tournée des autres.</li></ul>${TRACE}`,
  objectives: [
    { t: 'SRV-FICHIERS02 accepte la gestion à distance (WinRM)', c: (L) => L.rem[F2].winrm && W.fwRule(L, F2, 'WINRM-HTTP-In-TCP').on && (L.svc[F2] || {}).WinRM !== 'Stopped' },
    { t: 'Seules les adresses 10.10.10.60 et 10.10.20.40 peuvent s’en servir', c: (L) => { const r = W.fwRule(L, F2, 'WINRM-HTTP-In-TCP').remote; return r.length === 2 && ADMIPS.every((x) => r.some((y) => y.replace('/32', '') === x)); } },
    { t: 'Le Bureau à distance de SRV-FICHIERS02 exige NLA et n’accepte que PC-ADMIN', c: (L) => { const r = W.fwRule(L, F2, 'RemoteDesktop-UserMode-In-TCP'); return L.rem[F2].rdp && L.rem[F2].nla && r.on && r.remote.length === 1 && r.remote[0].replace('/32', '') === ADMIPS[0]; } },
    { t: 'Plus aucun service automatique n’est arrêté sur les serveurs que tu administres', c: (L) => [F1, F2, WS].every((h) => !W.broken(L, h).length) },
    { t: 'Depuis PC-ADMIN, tu as joint SRV-FICHIERS02 à distance après le réglage du pare-feu', c: (L) => { const f = Math.max(last(L, 'fw', (e) => e.h === F2), last(L, 'psremoting', (e) => e.h === F2)); return f >= 0 && !W.reach(L, 'PC-ADMIN', F2, 'winrm', 'adm-alternant') && Math.max(last(L, 'icm', (e) => e.h === F2), last(L, 'pss', (e) => e.h === F2), last(L, 'wsman', (e) => e.h === F2), last(L, 'sm', (e) => e.v === 'srv:' + F2)) > f; } },
    TR,
  ],
  hints: [
    'Tant que SRV-FICHIERS02 refuse la gestion à distance, rien ne passera depuis PC-ADMIN. Son propre terminal, ou l’onglet à son nom dans le Gestionnaire de serveur, est ta seule entrée.',
    'Trois réglages sur ce serveur : activer la gestion à distance, limiter deux règles de pare-feu, exiger NLA. Le premier : <code>Enable-PSRemoting -Force</code>.',
    'Pour le pare-feu : <code>Set-NetFirewallRule -Name WINRM-HTTP-In-TCP -RemoteAddress 10.10.10.60, 10.10.20.40</code>, puis la règle <code>RemoteDesktop-UserMode-In-TCP</code> avec une seule adresse. Pour trouver les services arrêtés : <code>Get-Service -ComputerName SRV-FICHIERS01 | Where-Object Status -eq Stopped</code>.',
    'NLA : <code>Set-ItemProperty "HKLM:\\System\\CurrentControlSet\\Control\\Terminal Server\\WinStations\\RDP-Tcp" -Name UserAuthentication -Value 1</code> écrit 1 dans le Registre, donc « exiger ». Services : <code>Invoke-Command SRV-FICHIERS01 { Start-Service Spooler }</code> relance l’impression, et la même commande avec <code>W32Time</code> sur SRV-WSUS01 relance l’horloge.',
  ],
  solutionSteps: ['Gestionnaire de serveur, onglet SRV-FICHIERS02, « Serveur local » : Gestion à distance, Modifier, cocher.', 'Au même endroit : Bureau à distance, Modifier, cocher NLA.', 'Règles d’entrée : « Gestion à distance de Windows », adresses 10.10.10.60 et 10.10.20.40 ; « Bureau à distance », adresse 10.10.10.60.', 'Onglet PC-ADMIN, « Tous les serveurs » : ouvrir SRV-FICHIERS01, démarrer Spouleur d’impression ; ouvrir SRV-WSUS01, démarrer Temps Windows.', 'Ouvrir SRV-FICHIERS02 depuis PC-ADMIN pour vérifier.', 'Remplir le compte rendu.'],
}, play(1)),

// =================================================================== 2
Object.assign({ id: 'btssrvwin-2', n: 2, title: 'Un réglage pour tous les postes', level: 'Fondation', mins: 30, consoles: ['dossier', 'mmc', 'poste'], firstWindow: 'c:dossier', topo: ['PC-ADMIN', A1, 'PC-TEST', 'PC-ACCUEIL', 'PC-BOUT02'],
  world: { now: at(2028, 2, 8, 10, 0), sess: { 'PC-TEST': 'lea.martin', 'PC-ACCUEIL': 'ines.morel', 'PC-BOUT02': 'sonia.pereira' }, near: ['ines.morel', 'sonia.pereira'], docs: docs(['Demande-611.txt', DOC[2]], ['Memo-registre.txt', DOC['2b']]) },
  setup(L) { after1(L); L.mmc = ['gp', 'ad']; },
  brief: `<p><b>Mardi 8 février, 10 h.</b> Une demande validée : verrouiller les sessions oubliées et bloquer les clés USB, sur tous les postes. Karim impose la méthode : sauvegarde, pilote, puis tout le monde.</p>${SAFE}<ul><li>Lis <b>Demande-611.txt</b>. Le mémo donne les valeurs du Registre, utiles seulement en PowerShell.</li><li>Travaille dans « Outils d’administration », ou dans le terminal PC-ADMIN.</li><li>Les postes de l’onglet « Postes » montrent l’effet réel.</li></ul>${TRACE}`,
  objectives: [
    { t: 'Toutes les GPO ont été sauvegardées avant la création de la nouvelle', c: (L) => { const g = W.gpo(L, LOCK); return L.gp.backups.some((b) => b.gpos.length >= 5 && (!g || b.at <= g.created)); } },
    { t: 'GPO-Postes-Verrouillage : 600 secondes, stockage amovible refusé, partie utilisateur désactivée', c: (L) => { const g = W.gpo(L, LOCK); return !!g && g.status === 'UserSettingsDisabled' && W.admxState(g, W.admx('inact')).value === 600 && W.admxState(g, W.admx('usb')).state === 'Activé'; } },
    { t: 'Le pilote d’abord : PC-TEST a reçu la GPO avant qu’elle soit liée à Postes', c: (L) => { const a = idx(L, 'gpupdate', (e) => e.h === 'PC-TEST' && e.g.includes(LOCK)), b = idx(L, 'gplink', (e) => e.n === LOCK && same(e.som, W.POSTES)); return a >= 0 && (b < 0 || a < b); } },
    { t: 'La GPO est liée à l’unité Postes, et le lien du pilote est retiré', c: (L) => { const k = link(L, LOCK, W.POSTES); return !!k && k.on && !link(L, LOCK, W.PILOTE); } },
    { t: 'PC-ACCUEIL et PC-BOUT02 l’appliquent', c: (L) => ['PC-ACCUEIL', 'PC-BOUT02'].every((h) => locksAt(L, h) && W.pol(L, h, 'usb') === 1) },
    { t: 'Tu as lu le résultat sur l’un de ces deux postes, après l’avoir actualisé', c: (L) => ['PC-ACCUEIL', 'PC-BOUT02'].some((h) => { const u = last(L, 'gpupdate', (e) => e.h === h && e.g.includes(LOCK)); return u >= 0 && Math.max(last(L, 'gpresult', (e) => e.h === h), last(L, 'away', (e) => e.pc === h), last(L, 'usb', (e) => e.pc === h)) > u; }) },
    TR,
  ],
  hints: [
    'Suis l’ordre de Karim, il est noté dans la demande. Une GPO créée n’agit sur personne tant qu’elle n’est pas liée, et un poste ne la voit qu’à sa prochaine actualisation.',
    'Dans la console : « Objets de stratégie de groupe », « Sauvegarder tout… ». Puis clic sur l’unité Pilote, « Créer un objet GPO dans ce domaine, et le lier ici… ». En PowerShell : <code>Backup-GPO -All -Path C:\\Sauvegardes\\GPO</code>, après avoir créé le dossier.',
    'Le verrouillage est dans Configuration ordinateur, Options de sécurité. Les clés USB sont dans Modèles d’administration, Système, Accès au stockage amovible. Actualiser : <code>Invoke-GPUpdate PC-TEST -RandomDelayInMinutes 0</code>.',
    `En PowerShell : <code>Set-GPRegistryValue GPO-Postes-Verrouillage -Key ${KPOL.replace(/</g, '&lt;')} -ValueName InactivityTimeoutSecs -Type DWord -Value 600</code> écrit le délai. <code>(Get-GPO GPO-Postes-Verrouillage).GpoStatus = "UserSettingsDisabled"</code> coupe la partie vide. Après le pilote : <code>New-GPLink GPO-Postes-Verrouillage -Target ${PSTDN}</code>, puis <code>Remove-GPLink</code> sur l’unité Pilote.`,
  ],
  solutionSteps: ['Outils d’administration, « Objets de stratégie de groupe » : Sauvegarder tout.', 'Unité Pilote : créer et lier GPO-Postes-Verrouillage.', 'Modifier : Options de sécurité, limite d’inactivité 600 ; Accès au stockage amovible, « Toutes les classes… » Activé.', 'Onglet Détails : « Paramètres de configuration utilisateur désactivés ».', 'Unité Pilote : « Mise à jour de la stratégie de groupe… », puis vérifier PC-TEST.', 'Unité Postes : lier l’objet existant. Unité Pilote : supprimer le lien. Mettre à jour Postes.', 'Lire les résultats de PC-ACCUEIL, puis remplir le compte rendu.'],
}, play(2)),

// =================================================================== 3
Object.assign({ id: 'btssrvwin-3', n: 3, title: 'Partout, sauf ici', level: 'Intermédiaire', mins: 30, consoles: ['dossier', 'mmc', 'poste'], firstWindow: 'c:dossier', topo: ['PC-ADMIN', A1, 'PC-DIR01', 'PC-COMPTA02', 'PC-BOUT02'],
  world: { now: at(2028, 2, 11, 9, 15), sess: { 'PC-BOUT02': 'sonia.pereira', 'PC-COMPTA02': 'marc.olive', 'PC-DIR01': 'gerard.blanc' }, near: ['sonia.pereira', 'marc.olive', 'gerard.blanc'], docs: docs(['Tickets.txt', DOC[3]]) },
  setup(L) {
    after2(L); L.mmc = ['gp', 'ad']; L.gp.block[W.POUT] = true;
    W.newGpo(L, 'GPO-Essai-Ondalis', { comment: '', owner: 'Admins du domaine', status: 'UserSettingsDisabled', ver: { c: 1, u: 0 }, created: at(2028, 2, 10, 15, 2), modified: at(2028, 2, 10, 15, 4), reg: W.regOf('inact', 3600) }); L.gp.links.push({ gpo: 'GPO-Essai-Ondalis', som: W.BUREAUX, on: true, enf: false, order: 1 });
    W.newGpo(L, 'GPO-Direction-Lecteurs', { comment: 'Lecteur U: de la direction', created: at(2027, 2, 9, 9, 0), modified: at(2028, 2, 10, 15, 21), status: 'ComputerSettingsDisabled', ver: { c: 0, u: 2 }, prefs: [{ letter: 'U', path: '\\\\SRV-FICHIERS01\\Direction', label: 'Direction', action: 'Mettre à jour' }], perms: [{ t: 'GG-Direction', l: 'GpoApply' }, { t: 'Admins du domaine', l: 'GpoEditDeleteModifySecurity' }, { t: 'Système', l: 'GpoEditDeleteModifySecurity' }, { t: 'ENTERPRISE DOMAIN CONTROLLERS', l: 'GpoRead' }] }); L.gp.links.push({ gpo: 'GPO-Direction-Lecteurs', som: W.PATHS.u('Direction'), on: true, enf: false, order: 1 });
  },
  brief: `<p><b>Vendredi 11 février, 9 h 15.</b> Trois tickets, trois postes, trois causes différentes. La stratégie de verrouillage marche presque partout. Presque.</p>${SAFE}<ul><li>Lis <b>Tickets.txt</b>, note de Karim comprise.</li><li>Pour chaque poste, commence par ce qu’il a <b>vraiment appliqué</b>, pas par ce que tu crois avoir réglé.</li><li>Corrige la cause au bon endroit, actualise, relis.</li></ul>${TRACE}`,
  objectives: [
    { t: 'N° 624 : PC-BOUT02 se verrouille après 600 secondes et refuse les clés USB', c: (L) => locksAt(L, 'PC-BOUT02') && W.pol(L, 'PC-BOUT02', 'usb') === 1 },
    { t: 'N° 625 : PC-COMPTA02 et PC-ACCUEIL se verrouillent après 600 secondes', c: (L) => locksAt(L, 'PC-COMPTA02') && locksAt(L, 'PC-ACCUEIL') },
    { t: 'N° 627 : Gérard retrouve son lecteur U: sur PC-DIR01', c: (L) => W.drives(L, 'PC-DIR01').some((d) => d.letter === 'U' && d.gpo === 'GPO-Direction-Lecteurs') },
    { t: 'GPO-Direction-Lecteurs ne s’applique toujours qu’à GG-Direction', c: (L) => { const g = W.gpo(L, 'GPO-Direction-Lecteurs'); return !!g && g.perms.filter((p) => p.l === 'GpoApply').every((p) => p.t === 'GG-Direction') && W.drives(L, 'PC-DIR01').some((d) => d.letter === 'U'); } },
    { t: 'Aucune GPO supprimée, contenu de GPO-Postes-Verrouillage intact, liens d’origine en place', c: (L) => { const g = W.gpo(L, LOCK), k = link(L, LOCK, W.POSTES); return ['GPO-Essai-Ondalis', 'GPO-Direction-Lecteurs', 'GPO-Postes-Socle'].every((n) => W.gpo(L, n)) && !!g && g.reg.length === 2 && W.admxState(g, W.admx('inact')).value === 600 && !!k && k.on && locksAt(L, 'PC-BOUT02'); } },
    { t: 'Tu as lu les résultats de stratégie d’au moins deux des trois postes', c: (L) => new Set(L.ev.filter((e) => e.kind === 'gpresult' && ['PC-BOUT02', 'PC-COMPTA02', 'PC-DIR01'].includes(e.h)).map((e) => e.h)).size >= 2 },
    TR,
  ],
  hints: [
    'Trois causes : quelque chose arrête la stratégie avant la boutique ; quelque chose passe après elle chez les bureaux ; quelque chose empêche un poste de lire une stratégie.',
    '« Résultats de stratégie de groupe », ou <code>gpresult /s PC-BOUT02 /scope computer /r</code>. À la boutique, GPO-Postes-Verrouillage n’est même pas refusée : elle est absente. Regarde l’unité Boutique.',
    `PC-COMPTA02 applique deux GPO qui règlent le même délai. La plus proche du poste a gagné. <code>Get-GPInheritance ${BURDN}</code> montre l’ordre. Pour Gérard, l’onglet Délégation : qui a le droit de <b>lire</b> GPO-Direction-Lecteurs ? Son poste, non.`,
    `<code>Set-GPInheritance ${BOUTDN} -IsBlocked No</code> rouvre le passage. <code>Set-GPLink GPO-Essai-Ondalis -Target ${BURDN} -LinkEnabled No</code> coupe le lien sans rien supprimer. <code>Set-GPPermission GPO-Direction-Lecteurs -TargetName "Ordinateurs du domaine" -TargetType Group -PermissionLevel GpoRead</code> rend la lecture aux postes, sans leur donner l’application. Puis <code>Invoke-GPUpdate</code> sur les postes.`,
  ],
  solutionSteps: ['Résultats de stratégie de groupe, PC-BOUT02 : la GPO est absente.', 'Unité Boutique : décocher « Bloquer l’héritage ».', 'Unité Bureaux, onglet Héritage : GPO-Essai-Ondalis passe devant. Décocher « Lien activé ».', 'GPO-Direction-Lecteurs, Délégation : ajouter « Ordinateurs du domaine » en lecture.', 'Unité Postes : « Mise à jour de la stratégie de groupe… », puis relire les résultats.', 'Remplir le compte rendu.'],
}, play(3)),

// =================================================================== 4
Object.assign({ id: 'btssrvwin-4', n: 4, title: 'Trop de pouvoirs', level: 'Intermédiaire', mins: 35, consoles: ['dossier', 'mmc', 'poste'], firstWindow: 'c:dossier', topo: ['PC-ADMIN', A1, 'PC-ACCUEIL', 'PC-COMM01', 'PC-COMPTA02', 'PC-BOUT02'],
  world: { now: at(2028, 2, 15, 9, 30), sess: { 'PC-ACCUEIL': 'ines.morel', 'PC-COMPTA02': 'marc.olive', 'PC-COMM01': 'thomas.vidal' }, near: ['ines.morel', 'marc.olive'], docs: docs(['Audit.txt', DOC[4]], ['Memo-LAPS.txt', DOC['4b']]) },
  setup(L) { after2(L); L.mmc = ['gp', 'ad']; for (const h of PCS) { L.rem[h].winrm = true; const r = W.fwRule(L, h, 'WINRM-HTTP-In-TCP'); r.on = true; r.remote = ['10.10.10.60']; } L.loc['PC-COMPTA02'].push('marc.olive'); L.loc['PC-COMM01'].push('thomas.vidal'); L.loc['PC-ACCUEIL'].push('Utilisateurs du domaine'); },
  brief: `<p><b>Mardi 15 février, 9 h 30.</b> Karim a compté les pouvoirs qui traînent sur les postes. Il y en a trop. Tu retires, tu remplaces, tu délègues juste ce qu’il faut.</p>${SAFE}<ul><li>Lis <b>Audit.txt</b> et <b>Memo-LAPS.txt</b>.</li><li>Ici, les postes acceptent PowerShell à distance depuis PC-ADMIN. En console, une GPO peut imposer le contenu du groupe Administrateurs.</li><li>Un poste ne range son mot de passe qu’après avoir reçu la GPO <b>et</b> le droit d’écrire.</li></ul>${TRACE}`,
  objectives: [
    { t: 'Plus aucun utilisateur n’est administrateur d’un poste ; GG-Admin-Postes l’est toujours', c: (L) => POSTES.every((h) => plain(L, h)) },
    { t: 'GPO-Postes-LAPS range les mots de passe dans Active Directory, pour GG-Admin-Postes, et elle est liée à Postes', c: (L) => { const g = W.gpo(L, 'GPO-Postes-LAPS'), k = g && link(L, g.name, W.POSTES); return !!g && !!k && k.on && W.admxState(g, W.admx('lapsdir')).value === 2 && /gg-admin-postes$/i.test(String(W.admxState(g, W.admx('lapsdec')).value || '')); } },
    { t: 'Les postes ont le droit d’écrire leur mot de passe, et seul GG-Admin-Postes a le droit de le lire', c: (L) => L.laps.self.some((ou) => same(ou, W.POSTES)) && L.laps.read.length > 0 && L.laps.read.every((r) => r.g === 'GG-Admin-Postes') },
    { t: 'Chaque poste de l’unité Postes a son propre mot de passe, lisible par Léa', c: (L) => { const p = POSTES.map((h) => W.lapsRead(L, 'adm-lea', h).pw); return p.every(Boolean) && new Set(p).size === p.length && !W.lapsRead(L, 'ines.morel', 'PC-ACCUEIL').pw; } },
    { t: 'Tu as affiché l’un de ces mots de passe avec ton compte d’administration', c: (L) => W.seen(L, 'lapsget', (e) => e.ok && e.u === 'adm-alternant') },
    { t: 'GG-Admin-Postes peut réinitialiser les mots de passe des utilisateurs, sans contrôle total', c: (L) => W.canReset(L, 'adm-lea', 'marc.olive') && W.canReset(L, 'adm-hugo', 'ines.morel') && !W.canReset(L, 'adm-lea', 'adm-karim') && !L.deleg.some((d) => d.right === 'full') },
    TR,
  ],
  hints: [
    'Trois chantiers indépendants : le groupe local des postes, LAPS, la délégation dans l’annuaire. Commence par regarder qui est administrateur de quoi.',
    `<code>$postes = Get-ADComputer -Filter * -SearchBase ${PSTDN} | Select-Object -ExpandProperty Name</code>, puis <code>Invoke-Command -ComputerName $postes { Get-LocalGroupMember Administrateurs }</code> : tout l’inventaire en deux lignes. Lis la colonne Name.`,
    'LAPS demande quatre choses, dans n’importe quel ordre : la GPO liée, le droit d’écrire du poste, le droit de lire du groupe, puis une actualisation des postes. S’il en manque une, l’onglet LAPS du poste reste vide.',
    `Retirer : <code>Invoke-Command PC-COMPTA02 { Remove-LocalGroupMember Administrateurs -Member AURORA\\marc.olive }</code>. LAPS : <code>Set-LapsADComputerSelfPermission -Identity ${PSTDN}</code>, puis <code>Set-LapsADReadPasswordPermission</code> avec <code>-AllowedPrincipals GG-Admin-Postes</code>. Déléguer : <code>dsacls ${USRDN} /I:S /G "AURORA\\GG-Admin-Postes:CA;Reset Password;user"</code> ne donne que la réinitialisation.`,
  ],
  solutionSteps: ['GPO-Postes-Admins, liée à Postes : Préférences, groupe local Administrateurs, tout supprimer, membres Admins du domaine et GG-Admin-Postes.', 'GPO-Postes-LAPS, liée à Postes : répertoire Active Directory, déchiffreur AURORA\\GG-Admin-Postes.', 'Terminal PC-ADMIN : Set-LapsADComputerSelfPermission et Set-LapsADReadPasswordPermission sur l’unité Postes.', 'Unité Postes : mise à jour de la stratégie de groupe.', 'Annuaire, PC-ACCUEIL, onglet LAPS : afficher le mot de passe.', 'Annuaire, unité Utilisateurs : « Délégation de contrôle… », GG-Admin-Postes, réinitialiser les mots de passe.', 'Remplir le compte rendu.'],
}, play(4)),

// =================================================================== 5
{ id: 'btssrvwin-5', n: 5, title: 'Le dossier qui déborde', level: 'Intermédiaire', mins: 35, consoles: ['dossier', 'sm', 'mmc', 'poste'], firstWindow: 'c:dossier', topo: ['PC-ADMIN', F1, 'PC-COMM01', 'PC-COMPTA02'], routers: { 'PC-ADMIN': {}, 'PC-SUPPORT': {} },
  world: { now: at(2028, 2, 18, 9, 0), sess: { 'PC-COMM01': 'thomas.vidal', 'PC-COMPTA02': 'marc.olive' }, near: ['thomas.vidal', 'marc.olive'], docs: docs(['Disque-plein.txt', DOC[5]]) },
  setup(L) {
    after4(L); L.mmc = ['fs']; const f = L.fs[F1], C = DP + 'Commun\\'; L.vols[F1]['D:'].base = 399 * GB;
    [['Rallye-1.mp4', 14.2, 'thomas.vidal'], ['Rallye-2.mp4', 17.8, 'thomas.vidal'], ['Rallye-3.mp4', 15.1, 'thomas.vidal'], ['Rallye-4.mp4', 16.4, 'thomas.vidal'], ['Plan-tribunes.zip', 6.2, 'antoine.renaud'], ['Dossier-partenaires.zip', 8.4, 'thomas.vidal'], ['Affiches-saison.zip', 3.9, 'sonia.pereira']].forEach(([n, g, by], i) => W.file(L, f, C + n, '', by, 20 + i * 3, Math.round(g * GB)));
    f.vss.max = 2; op.shadow(L, F1, L.t0 - 7 * 3600e3); delete f.files[DP + 'Compta\\Budget-2028.txt'];
  },
  brief: `<p><b>Vendredi 18 février, 9 h.</b> Le disque des dossiers partagés est plein à 96 %. Et Marc vient d’effacer le budget. Deux problèmes, un même serveur.</p>${SAFE}<ul><li>Lis <b>Disque-plein.txt</b> : les décisions sont prises, à toi de les appliquer.</li><li>Un rôle manque sur SRV-FICHIERS01 : le Gestionnaire de serveur l’installe.</li><li>Dans l’onglet « Postes », Thomas et Marc sont devant leur PC : fais-leur faire ce qui leur revient.</li></ul>${TRACE}`,
  objectives: [
    { t: 'Le Gestionnaire de ressources du serveur de fichiers est installé sur SRV-FICHIERS01', c: (L) => W.feat(L, F1, 'FS-Resource-Manager') },
    { t: 'Commun : quota strict de 30 Go, respecté par le contenu actuel', c: (L) => { const q = L.fs[F1].quotas.find((x) => same(x.path, DP + 'Commun')); return !!q && !q.soft && q.size === 30 * GB && W.usage(L, F1, q.path) < q.size; } },
    { t: 'Commun : filtre actif sur les fichiers audio et vidéo', c: (L) => L.fs[F1].screens.some((s) => s.active && same(s.path, DP + 'Commun') && s.groups.includes('Fichiers audio et vidéo')) },
    { t: 'Les quatre vidéos Rallye sont supprimées, et rien d’autre n’a disparu', c: (L) => { const k = Object.keys(L.fs[F1].files); return !k.some((p) => /Rallye-/.test(p)) && ['Plan-tribunes.zip', 'Dossier-partenaires.zip', 'Affiches-saison.zip', 'Annuaire-telephonique.txt'].every((n) => k.includes(DP + 'Commun\\' + n)); } },
    { t: 'Clichés de D: : 10 % du disque, deux par jour', c: (L) => { const v = L.fs[F1].vss; return v.max === 10 && !!v.sched; } },
    { t: 'Marc a retrouvé Budget-2028.txt lui-même, par les versions précédentes', c: (L) => !!L.fs[F1].files[DP + 'Compta\\Budget-2028.txt'] && W.seen(L, 'revert', (e) => /Budget-2028/.test(e.p) && e.u === 'marc.olive') },
    { t: 'Essai depuis un poste : une vidéo est refusée dans Commun, un document y entre', c: (L) => W.seen(L, 'fsrm', (e) => e.why === 'screen' && /Commun/.test(e.p)) && last(L, 'net', (e) => e.act === 'write' && e.ok && same(e.share, 'Commun')) > last(L, 'screen') && last(L, 'screen') >= 0 },
    TR,
  ],
  hints: [
    'Fais de la place d’abord : un quota de 30 Go sur un dossier qui en contient 82 bloquerait tout le monde aussitôt.',
    'Le rôle s’installe depuis « Gestionnaire de serveur », « Ajouter des rôles et des fonctionnalités ». Ensuite, dans « Outils d’administration », SRV-FICHIERS01 montre deux nouvelles lignes : Quotas et Filtres de fichiers.',
    'Les vidéos : Thomas les supprime depuis PC-COMM01, lecteur S:. Le budget : sur PC-COMPTA02, Marc ouvre <code>\\\\SRV-FICHIERS01\\Compta</code>, ne sélectionne rien, puis « Versions précédentes… ».',
    'Quota : « Créer un quota… », D:\\Partages\\Commun, 30 Go, <b>inconditionnel</b>, c’est-à-dire strict. Filtre : « Créer un filtre de fichiers… », groupe « Fichiers audio et vidéo », filtrage <b>actif</b>. Clichés : « Paramètres… », 10 %, deux clichés par jour. Essai : « Enregistrer un fichier… » dans S:, une fois la vidéo, une fois la note.',
  ],
  solutionSteps: ['Postes, PC-COMM01 : ouvrir S:, supprimer Rallye-1 à Rallye-4.', 'Gestionnaire de serveur : installer le Gestionnaire de ressources du serveur de fichiers sur SRV-FICHIERS01.', 'Outils d’administration, SRV-FICHIERS01, Quotas : D:\\Partages\\Commun, 30 Go, inconditionnel.', 'Filtres de fichiers : D:\\Partages\\Commun, audio et vidéo, actif.', 'Clichés instantanés, Paramètres : 10 %, 7 h et 12 h.', 'Postes, PC-COMPTA02 : \\\\SRV-FICHIERS01\\Compta, Versions précédentes, restaurer Budget-2028.txt.', 'PC-COMM01, S: : enregistrer la vidéo (refusée), puis la note (acceptée).', 'Remplir le compte rendu.'],
  solve(L) {
    L.who = 'adm-alternant'; const S = '\\\\SRV-FICHIERS01\\Commun\\'; for (let i = 1; i < 5; i++) W.net(L, 'PC-COMM01', S + 'Rallye-' + i + '.mp4', 'del'); op.addFeature(L, F1, ['FS-Resource-Manager'], true);
    okk(L, op.quota(L, F1, DP + 'Commun', { size: 30 * GB, soft: false }), op.screen(L, F1, DP + 'Commun', ['Fichiers audio et vidéo'], true), op.vssOn(L, F1, 10)); L.fs[F1].vss.sched = '7 h et 12 h, du lundi au vendredi';
    const b = DP + 'Compta\\Budget-2028.txt'; okk(L, op.revert(L, F1, b, W.versions(L, F1, b)[0].at, 'marc.olive')); W.net(L, 'PC-COMM01', S + 'Film-anniversaire.mp4', 'write', '', { len: 2.6e9 }); W.net(L, 'PC-COMM01', S + 'Note de service.txt', 'write', 'Essai d’enregistrement.\n');
    crT(L, 'quota de 30 Go et filtre vidéo sur Commun, clichés deux fois par jour, vidéos de Thomas supprimées', 'le disque D: était plein à 96 %, décisions de Gérard Blanc du 18 février', 'Thomas ne peut plus copier une vidéo mais enregistre un document, Marc a retrouvé le budget');
  } },

// =================================================================== 6
Object.assign({ id: 'btssrvwin-6', n: 6, title: 'Deux gardiens pour l’annuaire', level: 'Avancé', mins: 40, consoles: ['dossier', 'sm', 'poste'], firstWindow: 'c:dossier', topo: [A1, A2, 'PC-ADMIN', 'PC-ACCUEIL', 'PC-BOUT02'],
  world: { now: at(2028, 2, 22, 11, 40), pcs: ['PC-ACCUEIL'], sess: { 'PC-ACCUEIL': 'ines.morel', 'SRV-AD02': 'int-alternant' }, near: ['ines.morel'], docs: docs(['Chantier-AD02.txt', DOC[6]]) },
  setup(L) { after4(L); L.smOn = [A2]; Object.assign(L.ad.users['int-alternant'], { on: true, pw: 'Chantier-22-fevrier!' }); },
  brief: `<p><b>Mardi 22 février, 11 h 40.</b> Aujourd’hui, si SRV-AD01 s’arrête, plus personne n’ouvre sa session. Ce soir, il y aura deux gardiens.</p>${SAFE}<ul><li>Lis <b>Chantier-AD02.txt</b> en entier avant de commencer.</li><li>Le terminal <b>SRV-AD02</b> est ouvert avec le compte d’intervention <code>int-alternant</code>, administrateur du domaine pour la journée.</li><li>Un redémarrage dure environ quatre minutes : c’est la fenêtre de ton essai sur PC-ACCUEIL.</li><li>Pour finir, <code>runas /user:AURORA\\int-alternant powershell</code> marche aussi depuis PC-ADMIN.</li></ul>${TRACE}`,
  objectives: [
    { t: 'SRV-AD02 est contrôleur de domaine d’aurora.local, avec le rôle DNS', c: (L) => W.isDc(L, A2) && W.feat(L, A2, 'DNS') },
    { t: 'La réplication a été vérifiée après l’installation, sans erreur', c: (L) => { const p = last(L, 'promote', (e) => e.h === A2); return p >= 0 && W.seen(L, 'repadmin', (e) => e.ok && e.n === 2) && last(L, 'repadmin', (e) => e.ok && e.n === 2) > p; } },
    { t: 'Chaque contrôleur interroge d’abord l’autre, puis lui-même', c: (L) => String(L.nic[A1].dns) === '10.10.20.11,127.0.0.1' && String(L.nic[A2].dns) === '10.10.20.10,127.0.0.1' },
    { t: 'Le DHCP donne les deux serveurs DNS aux postes du siège et de la boutique', c: (L) => Object.values(L.dhcp).every((s) => s.dns.includes('10.10.20.10') && s.dns.includes('10.10.20.11')) },
    { t: 'Pendant l’absence de SRV-AD01, Inès a ouvert sa session grâce à SRV-AD02', c: (L) => { const r = last(L, 'restart', (e) => e.h === A1); return r >= 0 && L.ev.some((e, i) => i > r && e.kind === 'logon' && e.ok && e.u === 'ines.morel' && e.dc === A2); } },
    { t: 'À la fin, les deux contrôleurs répondent et la réplication est sans erreur', c: (L) => W.isDc(L, A2) && W.ntdsUp(L, A1) && W.ntdsUp(L, A2) && last(L, 'repadmin', (e) => e.ok) > last(L, 'restart') },
    { t: 'Le compte d’intervention int-alternant est désactivé', c: (L) => W.isDc(L, A2) && !L.ad.users['int-alternant'].on },
    TR,
  ],
  hints: [
    'L’ordre compte : installer le rôle, promouvoir, vérifier la copie, régler les DNS, prévenir les postes par le DHCP, et seulement ensuite éteindre SRV-AD01.',
    'Le rôle : <code>Install-WindowsFeature AD-Domain-Services -IncludeManagementTools</code>. La promotion : <code>Install-ADDSDomainController</code>, et non <code>Install-ADDSForest</code> qui créerait un autre domaine. Vérifier : <code>repadmin /replsummary</code>.',
    'Les DNS de SRV-AD01 et le DHCP se règlent à distance depuis SRV-AD02 : <code>Invoke-Command SRV-AD01 { … }</code>. Une étendue à la fois : 10.10.10.0, puis 10.10.30.0.',
    '<code>Install-ADDSDomainController -DomainName aurora.local -SiteName Siege -InstallDns</code> demande deux fois le mot de passe DSRM, puis O. DHCP : <code>Set-DhcpServerv4OptionValue -ScopeId 10.10.10.0 -DnsServer 10.10.20.10, 10.10.20.11</code>. Essai : <code>Restart-Computer SRV-AD01 -Force</code>, puis tout de suite <code>logoff</code> sur PC-ACCUEIL. Pour attendre le retour : <code>Start-Sleep 240</code>. Le compte : <code>Disable-ADAccount int-alternant</code>.',
  ],
  solutionSteps: ['Gestionnaire de serveur sur SRV-AD02 : ajouter le rôle Services AD DS, puis le drapeau « Promouvoir ».', 'Assistant : contrôleur supplémentaire, aurora.local, site Siege, DNS, mot de passe DSRM.', 'Terminal SRV-AD02 : repadmin /replsummary.', 'DNS de SRV-AD02 et de SRV-AD01, puis les deux étendues DHCP (PowerShell).', 'Restart-Computer SRV-AD01, puis fermer et rouvrir la session d’Inès sur PC-ACCUEIL.', 'Attendre le retour, relire la réplication, désactiver int-alternant.', 'Remplir le compte rendu.'],
}, play(6)),

// =================================================================== 7
Object.assign({ id: 'btssrvwin-7', n: 7, title: 'Le tableau du lundi', level: 'Avancé', mins: 40, consoles: ['dossier', 'mmc', 'ise'], firstWindow: 'c:dossier', topo: [WS, F1, 'PC-ADMIN', F2],
  world: { now: at(2028, 2, 25, 14, 0), docs: docs(['Bilan-pilote.txt', DOC[7]], ['Demande-652.txt', DOC['7b']]) },
  setup(L) {
    after6(L); L.mmc = ['wsus', 'task']; L.iseOn = WS; L.gmsa = { name: 'gmsa-scripts$' }; for (const h of [F1, F2, WS]) L.loc[h].push('gmsa-scripts$'); W.addPerson(L, 'gmsa-scripts$', 'gMSA', 'scripts', { cn: 'gmsa-scripts', ou: 'CN=Managed Service Accounts,DC=aurora,DC=local', desc: 'Compte de service géré des scripts' });
    for (const k of ['KB5099101', 'KB5099125', 'KB5099134', 'KB5099118']) W.upd(L, k).appr.Pilote = k === 'KB5099118' ? 'Uninstall' : 'Install'; L.hot[F2].unshift(['KB5099101', 'Security Update', 15], ['KB5099125', 'Update', 15]);
    L.dirs.push(WS + '|c:\\scripts'); L.dirCase = { [WS + '|c:\\scripts']: 'Scripts' }; L.files[WS + '|c:\\scripts\\etat-serveurs.ps1'] = { n: 'Etat-Serveurs.ps1', t: LEA, at: at(2028, 2, 23, 17, 10) }; L.down[F2] = true;
  },
  brief: `<p><b>Vendredi 25 février, 14 h.</b> Le pilote a parlé : on peut diffuser les mises à jour de février, sauf une. Et Karim veut un tableau de l’état des serveurs, chaque lundi, sans lever le petit doigt.</p>${SAFE}<ul><li>Lis <b>Bilan-pilote.txt</b> et <b>Demande-652.txt</b>.</li><li>Tout se passe sur <b>SRV-WSUS01</b> : la console WSUS, l’éditeur de scripts, le planificateur, ou le terminal.</li><li>SRV-FICHIERS02 est coupé ce matin. C’est parfait : ton script doit savoir vivre avec.</li></ul>${TRACE}`,
  objectives: [
    { t: 'KB5099101 et KB5099125 sont approuvées pour Serveurs, KB5099134 pour Postes', c: (L) => ['KB5099101', 'KB5099125'].every((k) => W.upd(L, k).appr.Serveurs === 'Install') && W.upd(L, 'KB5099134').appr.Postes === 'Install' },
    { t: 'KB5099118 n’est diffusée ni aux serveurs, ni aux postes', c: (L) => { const u = W.upd(L, 'KB5099118').appr; return u.Serveurs !== 'Install' && u.Postes !== 'Install' && u.Pilote !== 'Install' && !!W.upd(L, 'KB5099101').appr.Serveurs; } },
    { t: 'Les deux cumulatives de janvier, remplacées, sont refusées', c: (L) => ['KB5096240', 'KB5096251'].every((k) => W.upd(L, k).declined) },
    { t: 'Le CSV contient les trois serveurs, avec les quatre colonnes demandées', c: (L) => { const c = csv(L); return !!c && ['serveur', 'demarrele', 'librego', 'etat'].every((h) => c.heads.includes(h)) && c.rows.length === 3 && [F1, F2, WS].every((s) => c.rows.some((r) => same(r.serveur, s))); } },
    { t: 'SRV-FICHIERS02 y figure « injoignable », les deux autres ont leur place libre', c: (L) => { const c = csv(L); if (!c) return false; const g = (s) => c.rows.find((r) => same(r.serveur, s)) || {}; return /injoignable/i.test(g(F2).etat || '') && [F1, WS].every((s) => Number(g(s).librego) === Math.round(W.volFree(L, s, 'D:') / GB) && !/injoignable/i.test(g(s).etat)); } },
    { t: 'La tâche Etat-Serveurs tourne chaque lundi à 7 h avec gmsa-scripts$, même sans session ouverte', c: (L) => { const t = W.task(L, 'Etat-Serveurs'); return !!t && !!t.trig && t.trig.kind === 'Weekly' && t.trig.day === 'Monday' && t.trig.h === 7 && t.trig.m === 0 && low(t.user) === 'gmsa-scripts$' && t.logon !== 'Interactive'; } },
    { t: 'Lancée une fois, la tâche a rendu le code 0 et produit le CSV elle-même', c: (L) => { const t = W.task(L, 'Etat-Serveurs'), c = csv(L); return !!t && !!t.last && t.res === 0 && !!c && c.at >= t.last - 1000; } },
    TR,
  ],
  hints: [
    'Deux travaux séparés. Les mises à jour : le bilan dit quoi approuver, pour qui, et quoi refuser. Le script : lance d’abord celui de Léa tel quel, et regarde ce qui lui manque.',
    'Approuver en PowerShell : <code>Get-WsusUpdate | Where-Object Title -like "*KB5099101*" | Approve-WsusUpdate -Action Install -TargetGroupName Serveurs</code>. Refuser : la même chose, avec <code>Deny-WsusUpdate</code> au bout.',
    'Au script, il manque trois choses : la liste complète des serveurs, un <code>try { … } catch { … }</code> autour des deux lectures avec <code>-ErrorAction Stop</code>, et un <code>Export-Csv</code> à la fin. Le dossier C:\\Rapports n’existe pas encore.',
    'Range la boucle dans une variable : <code>$rapport = foreach ($s in $serveurs) { … }</code>, puis <code>$rapport | Export-Csv C:\\Rapports\\Etat-Serveurs.csv -Delimiter ";" -NoTypeInformation -Encoding UTF8</code>. Dans <code>catch</code>, crée la même ligne avec <code>Etat = \'injoignable\'</code>. La tâche : action <code>powershell.exe -NoProfile -File C:\\Scripts\\Etat-Serveurs.ps1</code>, compte <code>AURORA\\gmsa-scripts$</code>, <code>-LogonType Password</code>, puis <code>Start-ScheduledTask</code>.',
  ],
  solutionSteps: ['WSUS, Mises à jour : approuver KB5099101 et KB5099125 pour Serveurs, KB5099134 pour Postes.', 'Refuser KB5096240 et KB5096251.', 'Terminal : créer C:\\Rapports. PowerShell ISE : compléter Etat-Serveurs.ps1, puis F5.', 'Planificateur : tâche Etat-Serveurs, compte gmsa-scripts$, même sans session, chaque lundi 07:00, powershell.exe -NoProfile -File C:\\Scripts\\Etat-Serveurs.ps1.', 'Exécuter la tâche, contrôler le résultat 0x0 et le CSV.', 'Remplir le compte rendu.'],
}, play(7)),

// =================================================================== 8
{ id: 'btssrvwin-8', n: 8, title: 'La boutique sans coupure', level: 'Avancé', mins: 50, consoles: ['dossier', 'sm', 'mmc', 'poste'], firstWindow: 'c:dossier', topo: ['PC-ADMIN', A1, F1, F2, 'PC-BOUT02'], routers: { 'PC-ADMIN': {}, 'PC-SUPPORT': {} },
  world: { now: at(2028, 3, 7, 9, 0), sess: { 'PC-BOUT02': 'sonia.pereira' }, near: ['sonia.pereira'], docs: docs(['Projet-Boutique.txt', DOC[8]], ['Message-Karim.txt', DOC['8b']], ['Plan-deploiement.txt', PLAN8.map(([k]) => k + ' : ').join('\n') + '\n']) },
  setup(L) {
    after6(L); L.mmc = ['gp', 'fs', 'dfs', 'ad']; L.forms = { 'Plan-deploiement.txt': PLAN8 }; for (const h of [F1, F2]) L.feat[h].push('FS-Resource-Manager');
    W.newGpo(L, 'GPO-Boutique-Lecteurs', { comment: 'Lecteur B: de la boutique', status: 'ComputerSettingsDisabled', ver: { c: 0, u: 1 }, prefs: [{ letter: 'B', path: '\\\\SRV-FICHIERS01\\Boutique', label: 'Boutique', action: 'Mettre à jour' }] }); L.gp.links.push({ gpo: 'GPO-Boutique-Lecteurs', som: W.PATHS.u('Boutique'), on: true, enf: false, order: 1 });
    W.addPerson(L, 'ext.ondalis', 'Ondalis', 'Prestataire', { cn: 'Ondalis (prestataire)', ou: W.PATHS.u('Informatique'), desc: 'Compte du prestataire, contrat jusqu’au 29/02/2028' }); L.ad.users['ext.ondalis'].ou = W.PATHS.left; L.loc[F2].push('ext.ondalis');
  },
  brief: `<p><b>Mardi 7 mars, 9 h.</b> Le projet que Karim te confie en entier : les dossiers de la boutique doivent survivre à une coupure, sans que Sonia change ses habitudes.</p>${SAFE}<ul><li>Lis <b>Projet-Boutique.txt</b> et <b>Message-Karim.txt</b>.</li><li>Écris d’abord le <b>plan de déploiement</b>, dans l’onglet « Dossier ». Un déploiement sans plan est un pari.</li><li>La réplication avant la seconde cible : sinon, Sonia ouvrirait un dossier vide.</li><li>Finis par la recette, avec Sonia sur PC-BOUT02.</li></ul>${TRACE}`,
  objectives: [
    { t: 'Le plan de déploiement est rempli : Quoi, Quand, Contrôle, Retour arrière, Qui prévenir', c: (L) => W.formOk(L, 'Plan-deploiement.txt') },
    { t: 'L’espace de noms \\\\aurora.local\\Partages est porté par les deux serveurs', c: (L) => { const r = W.dfsRoot(L, '\\\\aurora.local\\Partages'); return !!r && [F1, F2].every((h) => r.targets.some((t) => W.host(W.unc(t.path).srv) === h)); } },
    { t: 'RG-Boutique réplique D:\\Partages\\Boutique, SRV-FICHIERS01 principal, sans retard', c: (L) => { const g = W.rg(L, 'RG-Boutique'); return !!g && [F1, F2].every((h) => W.rgState(L, g, h) === 'Normal' && same(g.memb[h].path, DP + 'Boutique')) && g.memb[F1].primary && !W.backlog(L, g, F1, F2).length && !W.backlog(L, g, F2, F1).length && !!L.fs[F2].files[DP + 'Boutique\\Tarifs.txt']; } },
    { t: 'Le dossier Boutique a deux cibles actives, une par serveur', c: (L) => { const f = W.dfsFolder(L, '\\\\aurora.local\\Partages\\Boutique'); return !!f && [F1, F2].every((h) => f.targets.some((t) => t.state === 'Online' && W.host(W.unc(t.path).srv) === h && W.shareOk(L, t.path))); } },
    { t: 'Le lecteur B: de Sonia mène au chemin unique, sur PC-BOUT02', c: (L) => W.drives(L, 'PC-BOUT02').some((d) => d.letter === 'B' && same(d.path, '\\\\aurora.local\\Partages\\Boutique')) },
    { t: 'Recette : Sonia enregistre un document, servi par SRV-FICHIERS02', c: (L) => W.seen(L, 'net', (e) => e.u === 'sonia.pereira' && e.ok && e.act === 'write' && e.h === F2 && !!e.via) },
    { t: 'Recette : service Serveur arrêté sur SRV-FICHIERS02, Sonia travaille encore ; puis tout est relancé', c: (L) => { const s = last(L, 'svc', (e) => e.h === F2 && e.k === 'LanmanServer' && e.verb === 'stop'); return s >= 0 && L.ev.some((e, i) => i > s && e.kind === 'net' && e.u === 'sonia.pereira' && e.ok && e.h === F1 && e.via) && [F1, F2].every((h) => !W.broken(L, h).length); } },
    { t: 'ext.ondalis n’est plus administrateur de SRV-FICHIERS02, et son compte est désactivé sans être supprimé', c: (L) => !L.loc[F2].includes('ext.ondalis') && !!L.ad.users['ext.ondalis'] && !L.ad.users['ext.ondalis'].on },
    TR,
  ],
  hints: [
    'Un ordre sûr : plan, rôles DFS sur les deux serveurs, dossier et partage sur SRV-FICHIERS02, réplication, espace de noms, seconde cible, et le lecteur en dernier. Tant que B: n’a pas bougé, Sonia ne risque rien.',
    'Les rôles s’appellent « Espaces de noms DFS » et « Réplication DFS » : <code>Install-WindowsFeature FS-DFS-Namespace, FS-DFS-Replication -ComputerName SRV-FICHIERS02 -IncludeManagementTools</code>, puis la même chose pour SRV-FICHIERS01.',
    'Avant de créer la cible \\\\SRV-FICHIERS02\\Boutique, le partage doit exister : Serveurs de fichiers, SRV-FICHIERS02, Partages, « Nouveau dossier et partage… ». L’assistant de réplication copie ensuite les fichiers et leurs droits.',
    'Le lecteur : GPO-Boutique-Lecteurs, « Modifier… », Préférences, Mappages de lecteurs, nouveau lecteur B: vers <code>\\\\aurora.local\\Partages\\Boutique</code> (il remplace l’ancien), puis « Actualiser les stratégies » sur PC-BOUT02. Ondalis : <code>Invoke-Command SRV-FICHIERS02 { Remove-LocalGroupMember Administrateurs -Member AURORA\\ext.ondalis }</code>, puis <code>Disable-ADAccount ext.ondalis</code>. Panne d’essai : <code>Invoke-Command SRV-FICHIERS02 { Stop-Service LanmanServer -Force }</code>.',
  ],
  solutionSteps: ['Dossier, Plan-deploiement.txt : remplir les cinq lignes.', 'Gestionnaire de serveur : Espaces de noms DFS et Réplication DFS sur les deux serveurs de fichiers.', 'Serveurs de fichiers, SRV-FICHIERS02, Partages : nouveau partage Boutique.', 'DFS, Réplication : RG-Boutique, D:\\Partages\\Boutique, membre principal SRV-FICHIERS01.', 'DFS, Espaces de noms : Partages sur SRV-FICHIERS01, ajouter SRV-FICHIERS02 ; dossier Boutique avec ses deux cibles.', 'GPO-Boutique-Lecteurs : B: vers \\\\aurora.local\\Partages\\Boutique.', 'PC-BOUT02 : actualiser, enregistrer un document dans B:.', 'Arrêter « Serveur » sur SRV-FICHIERS02, ouvrir B:, relancer le service.', 'Terminal : retirer ext.ondalis du groupe local, désactiver le compte.', 'Remplir le compte rendu.'],
  solve(L) {
    L.who = 'adm-alternant'; const R = '\\\\aurora.local\\Partages', auth = [['Utilisateurs authentifiés', 'Read']];
    W.formSet(L, 'Plan-deploiement.txt', 'Quoi : les dossiers de la boutique passent sur deux serveurs, derrière un chemin unique\nQuand : mardi 7 mars, de 9 h à 10 h, avant l’ouverture de la boutique\nContrôle : Sonia enregistre un document, puis travaille pendant l’arrêt d’un serveur\nRetour arrière : remettre B: vers SRV-FICHIERS01, dont les fichiers n’ont pas bougé\nQui prévenir : Sonia Pereira au 240, Karim Haddad au 211\n');
    for (const h of [F1, F2]) { op.addFeature(L, h, ['FS-DFS-Namespace', 'FS-DFS-Replication'], true); okk(L, op.mkdir(L, h, 'C:\\DFSRoots\\Partages'), op.newShare(L, h, { name: 'Partages', path: 'C:\\DFSRoots\\Partages', acc: auth })); }
    okk(L, op.mkdir(L, F2, DP + 'Boutique'), op.newShare(L, F2, { name: 'Boutique', path: DP + 'Boutique', acc: [['Utilisateurs authentifiés', 'Change']] }), op.rgNew(L, 'RG-Boutique'), op.rgFolder(L, 'RG-Boutique', 'Boutique', R + '\\Boutique'));
    for (const h of [F1, F2]) okk(L, op.rgMember(L, 'RG-Boutique', h), op.rgPath(L, 'RG-Boutique', h, { path: DP + 'Boutique', primary: h === F1 })); okk(L, op.rgConn(L, 'RG-Boutique', F1, F2)); for (const h of [F1, F2]) op.rgPoll(L, h);
    okk(L, op.dfsRoot(L, R, '\\\\SRV-FICHIERS01\\Partages'), op.dfsRootTarget(L, R, '\\\\SRV-FICHIERS02\\Partages'), op.dfsFolder(L, R + '\\Boutique', '\\\\SRV-FICHIERS01\\Boutique'), op.dfsTarget(L, R + '\\Boutique', '\\\\SRV-FICHIERS02\\Boutique'), gop.drive(L, 'GPO-Boutique-Lecteurs', { letter: 'B', path: R + '\\Boutique', label: 'Boutique', action: 'Mettre à jour' }), W.gpupdate(L, 'PC-BOUT02'));
    W.net(L, 'PC-BOUT02', R + '\\Boutique\\Note de service.txt', 'write', 'Essai d’enregistrement.\n'); okk(L, op.svc(L, F2, 'LanmanServer', 'stop')); W.net(L, 'PC-BOUT02', R + '\\Boutique', 'list'); okk(L, op.svc(L, F2, 'LanmanServer', 'start'));
    L.loc[F2] = L.loc[F2].filter((x) => x !== 'ext.ondalis'); okk(L, op.enable(L, 'ext.ondalis', false));
    crT(L, 'dossiers de la boutique répliqués sur deux serveurs, espace de noms Partages, lecteur B: dirigé vers le chemin unique', 'la boutique perdait ses fichiers à chaque coupure avec le siège', 'Sonia a enregistré un document, puis ouvert B: pendant l’arrêt de SRV-FICHIERS02');
  } },
];
W.solve = (n, L) => G2[n - 1].solve(L);
const G2 = G.LABS;
})(typeof window !== 'undefined' ? window : globalThis);

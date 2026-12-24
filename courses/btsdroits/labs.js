/* Uptime · Comptes, groupes et droits — les huit missions. Chaque objectif lit l'état de l'annuaire, du serveur et des postes, jamais la frappe.
   Les missions 3 à 8 se font au choix dans PowerShell ou dans les consoles : les deux agissent sur le même domaine. */
(function (G) {
'use strict';
const W = G.ADR, { op, chk, at, ace, dir, closed } = W, P = W.PATHS, { low } = W;
const H = 'SRV-FICHIERS01', D = 'D:\\Partages\\', DAY = 86400000;
const U = (L, s) => W.user(L, s), GR = (L, g) => W.group(L, g);
const set = (a, b) => a.length === b.length && b.every((x) => a.includes(x));
const inOu = (L, s, svc) => { const u = U(L, s); return !!u && W.same(u.ou, P.u(svc)); };
const endOf = (y, m, d) => at(y, m, d, 0, 0) + DAY; // le compte sert jusqu'au soir de ce jour
const good = (L, s) => { const u = U(L, s); return !!u && u.on && !!u.pw && !u.never && (u.must || W.seen(L, 'changepw', (e) => e.u === s)); };
const TR = { t: 'Le compte rendu est rempli : Fait, Pourquoi, Vérifié (une vraie phrase chacun)', c: (L) => W.report(L) };
const TRACE = '<p><b>Ta trace pour le portfolio.</b> Termine par le fichier <code>Compte-rendu.txt</code> : ce que tu as fait, pourquoi, comment tu l’as vérifié.</p>';
const SAFE = '<p class="tip"><b>Tu ne peux rien casser.</b> « Réinitialiser », en haut, remet le domaine dans son état de départ.</p>';
const WHERE = '<p class="tip"><b>PC-ADMIN</b> : ton compte d’administration, pour l’annuaire et le serveur. <b>PC-SUPPORT</b> : ton compte de tous les jours, pour lire la demande et écrire le compte rendu.</p>';
const cr = (a, b, c) => `Set-Content Compte-rendu.txt "Fait : ${a}"\nAdd-Content Compte-rendu.txt "Pourquoi : ${b}"\nAdd-Content Compte-rendu.txt "Vérifié : ${c}"`;
const crText = (a, b, c) => `Fait : ${a}\nPourquoi : ${b}\nVérifié : ${c}\n`;
const OUG = '"OU=Groupes,OU=Aurora,DC=aurora,DC=local"', OUU = (x) => `"OU=${x},OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local"`;
const run = (L, ...codes) => { for (const c of codes) if (c) throw Error('btsdroits, solution : ' + c); };

// ===================================================================== décors réutilisés
const fsOf = (L) => L.fs[H];
const share = (L, n, path, acc, o) => { fsOf(L).shares[n] = Object.assign({ path, desc: '', abe: false, acc: acc.map(([p, r]) => ({ p, r, t: 'A' })) }, o); };
const AUTH = [['Utilisateurs authentifiés', 'Change']];
const file = (L, p, t, by) => W.file(L, fsOf(L), p, t, by);
// Un service rangé dans les règles : GG dans DL, DL sur le dossier, partage ouvert aux utilisateurs authentifiés
function clean(L, svc, o = {}) {
  if (!GR(L, 'GG-' + svc)) W.addTeam(L, svc);
  W.addGroup(L, `DL-${svc}-M`, ['GG-' + svc], { desc: `Modification sur ${svc}` }); const l = [ace(`DL-${svc}-M`, 'M')];
  if (o.read) { W.addGroup(L, `DL-${svc}-L`, o.read, { desc: `Lecture sur ${svc}` }); l.push(ace(`DL-${svc}-L`, 'RX')); }
  fsOf(L).dirs[D + svc] = closed(...l); share(L, svc, D + svc, AUTH, { desc: (W.SERVICES.find((s) => s[0] === svc) || ['', ''])[1] });
}
const maud = (L) => W.addPerson(L, 'maud.perrin', 'Maud', 'Perrin', { ou: P.u('Compta'), title: 'Comptable', dept: 'Compta', office: '2e étage', phone: '233', mgr: 'claire.dubois', pw: 'Maud-seule-le-sait-27' });
const yanis = (L, exp) => W.addPerson(L, 'yanis.colin', 'Yanis', 'Colin', { ou: P.u('Commerce'), title: 'Stagiaire', dept: 'Commerce', mgr: 'thomas.vidal', pw: 'Yanis-seul-le-sait-27', exp });

const CONV = W.CONVENTION;
const DOC = {
1: `Demandes du mardi 2 février 2027

1. Inès Morel (accueil), en personne, 8 h 30
   « Je rentre de vacances. J'ai tapé cinq mots de passe, et maintenant
   l'écran dit que mon compte est verrouillé. Et je ne me souviens plus du bon. »
   Inès est devant toi, badge visible : son identité est vérifiée.

2. Inès a changé de bureau pendant les travaux.
   Bureau : Hall nord. Téléphone : 205.

3. Karim Haddad
   « Le compte de Paul Rey (boutique) traîne directement dans l'unité
   Utilisateurs depuis la migration. Range-le dans l'unité Boutique. »
`,
2: `Ressources humaines : arrivées de février 2027

ARRIVÉE 1
  Prénom, nom   : Maud Perrin
  Service       : Compta
  Fonction      : Comptable
  Bureau, tél.  : 2e étage, 233
  Responsable   : Claire Dubois
  Contrat       : CDI, à partir du lundi 8 février 2027

ARRIVÉE 2
  Prénom, nom   : Yanis Colin
  Service       : Commerce
  Fonction      : Stagiaire
  Bureau, tél.  : 1er étage, 252
  Responsable   : Thomas Vidal
  Contrat       : stage, dernier jour le vendredi 26 mars 2027

Règles du service informatique
  Un compte par personne, jamais partagé.
  Mot de passe provisoire remis en main propre, changé à la première connexion.
  Un contrat qui a une fin donne un compte qui a une fin.
  Les groupes seront ajoutés plus tard par Léa.
`,
3: `Labo : le domaine d'essai

Pourquoi : Karim veut essayer des réglages sans toucher au domaine d'Aurora.

  Serveur           SRV-LABO01      10.10.90.10 (adresse fixe, déjà réglée)
  Poste             PC-LABO01       10.10.90.51
  Nom du domaine    labo.aurora-sport.fr
  Nom court         LABO
  Mot de passe du mode de restauration (DSRM)   Secours-Labo-2027
  Compte LABO\\Administrateur                    Labo-Aurora-2027

À créer une fois le domaine en place
  Unité d'organisation   Equipe
  Compte                 essai.un (Essai Un), mot de passe Bac-a-sable-2027
                         compte d'essai : pas de changement de mot de passe demandé

Contrôle final : ouvrir une session avec essai.un depuis PC-LABO01.
`,
4: `Demande n° 418 : un dossier pour la boutique

De : Sonia Pereira, responsable de la boutique
Validée par : Gérard Blanc, directeur général

« Nos plannings et nos tarifs voyagent sur des clés USB. Il nous faut un
dossier commun, accessible depuis nos postes. »

Qui fait quoi
  Sonia Pereira et Paul Rey (la boutique)   lire et modifier
  La direction (groupe GG-Direction)      lire seulement
  Tous les autres                         rien

Réglages
  Groupe des vendeurs   GG-Boutique
  Dossier               D:\\Partages\\Boutique sur SRV-FICHIERS01
  Nom du partage        Boutique
`,
5: `Matrice d'habilitations : comptabilité
Décidée par Claire Dubois, validée par Gérard Blanc le 3 mars 2027

  Dossier          GG-Compta   GG-Paie   GG-Direction   Tous les autres
  Compta           M           M         L              -
  Compta\\Paie      -           M         L              -

  M : modification     L : lecture     - : aucun accès

GG-Paie n'existe pas encore : une seule personne, Claire Dubois.

Groupes d'accès à créer
  DL-Compta-M, DL-Compta-L, DL-Paie-M, DL-Paie-L

Constat de Karim
  Aujourd'hui, les droits sont donnés nom par nom, et tout le domaine
  peut lire les bulletins de paie. Plus aucun nom de personne sur ces dossiers.
`,
6: `Mouvements de mars 2027 : validés par les ressources humaines

ARRIVÉE, lundi 15 mars
  Carla Costa, Billetterie, fonction Guichetière, responsable Antoine Renaud, CDI

CHANGEMENT DE SERVICE, lundi 15 mars
  Paul Rey quitte la Boutique pour la Billetterie, même fonction.
  Nouveau responsable : Antoine Renaud
  Il n'a plus besoin des fichiers de la boutique.

DÉPART, ce vendredi 12 mars au soir
  Clara Besson, Boutique

PROLONGATION
  Yanis Colin, stagiaire au Commerce : nouveau dernier jour le vendredi 28 mai 2027

Procédure de départ du service informatique
  Désactiver le compte le jour même. Le retirer de tous ses groupes.
  Écrire « Départ le jj/mm/aaaa » dans sa description.
  Le déplacer dans l'unité Departs. Ne pas le supprimer avant 90 jours.
`,
7: `Contrôle des accès du premier trimestre 2027

Matrice en vigueur (M : modification, L : lecture, - : aucun accès)

  Dossier       GG-Billetterie  GG-Boutique  GG-Commerce  GG-Compta  GG-Direction
  Billetterie   M               -            -            -          L
  Boutique      -               M            -            -          L
  Commerce      -               -            M            -          L
  Compta        -               -            -            M          L
  Direction     -               -            -            -          M
  RH            -               -            -            -          M

Règles
  Chaque service ne contient que ses propres membres.
  Aucun droit donné à une personne ou à un compte supprimé.
  Aucun compte partagé actif.
  Admins du domaine : Administrateur et adm-karim, personne d'autre.
`,
'7b': `Effectifs au 30 mars 2027 (ressources humaines)

  Accueil       Inès Morel
  Billetterie   Antoine Renaud, Carla Costa, Paul Rey
  Boutique      Sonia Pereira
  Commerce      Thomas Vidal, Yanis Colin (stagiaire)
  Compta        Claire Dubois, Marc Olive, Maud Perrin
  Direction     Gérard Blanc
  Informatique  Karim Haddad, Léa Martin, Hugo Bernard, et toi

Ton périmètre : la branche Aurora de l'annuaire et le serveur de fichiers.
Un écart hors de ce périmètre ne se corrige pas : il s'écrit dans le compte
rendu, avec les noms, et Karim décide.
`,
8: `Demande n° 502 : ouverture du centre de formation, lundi 19 avril 2027
Validée par Gérard Blanc

Personnes
  Émilie Garnier          responsable du centre, CDI, encadrée par Gérard Blanc
  Jean-Baptiste Delacourt formateur extérieur, dernier jour le mercredi 28 juillet 2027,
                          encadré par Émilie Garnier

Annuaire
  Unité d'organisation Formation, à côté des autres services
  GG-Formation   Émilie Garnier
  GG-Formateurs  Jean-Baptiste Delacourt

Dossiers sur SRV-FICHIERS01                GG-Formation  GG-Formateurs  GG-Direction
  D:\\Partages\\Formation (partage Formation)   M             M              L
  D:\\Partages\\Formation\\Examens               M             -              L

  Groupes d'accès : DL-Formation-M, DL-Formation-L, DL-Examens-M, DL-Examens-L
  Les formateurs ne doivent même pas voir le dossier Examens (énumération basée sur l'accès).

Rappel : un nom d'ouverture de session compte 20 caractères au plus.
Prénom composé trop long : ses initiales (Marie-Claude Desrosiers devient mc.desrosiers).
`,
'8b': `Messages reçus ce vendredi 16 avril

9 h 12, Antoine Renaud (billetterie)
  « Depuis lundi, je lis mes fichiers mais je ne peux plus rien enregistrer
  dans Billetterie. Carla et Paul non plus. »

9 h 40, Thomas Vidal (commerce)
  « Tu peux m'ouvrir le dossier Examens ? J'ai besoin des sujets pour une
  plaquette. C'est urgent, je vois Gérard tout à l'heure pour la validation. »

10 h 05, Karim Haddad
  « Teste avec la session de Jean-Baptiste : il est là, sur PC-FORM01.
  Et je veux une trace écrite, y compris de ce que tu as refusé. »
`,
};

// ===================================================================== solutions PowerShell (rejouées telles quelles par solve)
const SOL = {
3: { 'SRV-LABO01': `Get-Content Fiche-labo.txt
hostname
Get-NetIPAddress
Get-WindowsFeature AD-Domain-Services
Install-WindowsFeature AD-Domain-Services -IncludeManagementTools
Install-ADDSForest -DomainName labo.aurora-sport.fr -DomainNetbiosName LABO -InstallDns
Secours-Labo-2027
Secours-Labo-2027
O
Get-ADDomain
New-ADOrganizationalUnit -Name Equipe
$mdp = Read-Host "Mot de passe" -AsSecureString
Bac-a-sable-2027
New-ADUser -Name "Essai Un" -SamAccountName essai.un -Path "OU=Equipe,DC=labo,DC=aurora-sport,DC=fr" -AccountPassword $mdp -Enabled $true
Get-ADUser essai.un`, 'PC-LABO01': `Resolve-DnsName labo.aurora-sport.fr
Get-DnsClientServerAddress
Set-DnsClientServerAddress -InterfaceAlias Ethernet -ServerAddresses 10.10.90.10
Resolve-DnsName labo.aurora-sport.fr
Add-Computer -DomainName labo.aurora-sport.fr -Credential LABO\\Administrateur -Restart
Labo-Aurora-2027
runas /user:LABO\\essai.un powershell
Bac-a-sable-2027
whoami
exit`, 'PC-SUPPORT': cr('domaine labo.aurora-sport.fr installé sur SRV-LABO01, PC-LABO01 joint au domaine', 'Karim veut essayer des réglages sans toucher au domaine d’Aurora', 'session ouverte sur PC-LABO01 avec essai.un, whoami répond labo') },
4: { 'PC-ADMIN': `Get-Content Demande-418.txt
Get-ADGroup -Filter 'Name -like "GG-*"' | Select-Object Name
New-ADGroup -Name GG-Boutique -GroupScope Global -Path ${OUG} -Description "Vendeurs de la boutique"
Add-ADGroupMember GG-Boutique -Members sonia.pereira, paul.rey
Get-ADGroupMember GG-Boutique | Select-Object name
Enter-PSSession SRV-FICHIERS01
New-Item D:\\Partages\\Boutique -ItemType Directory
New-SmbShare -Name Boutique -Path D:\\Partages\\Boutique -ChangeAccess "Utilisateurs authentifiés"
Get-SmbShareAccess Boutique
icacls D:\\Partages\\Boutique
icacls D:\\Partages\\Boutique /inheritance:r /grant "Administrateurs:(OI)(CI)F" "Système:(OI)(CI)F"
icacls D:\\Partages\\Boutique /grant "GG-Boutique:(OI)(CI)M" "GG-Direction:(OI)(CI)RX"
icacls D:\\Partages\\Boutique
exit`, 'PC-BOUT02': `whoami /groups
logoff
whoami /groups
echo "Planning de la semaine 4" > \\\\SRV-FICHIERS01\\Boutique\\Planning.txt
dir \\\\SRV-FICHIERS01\\Boutique`, 'PC-COMM01': `whoami
dir \\\\SRV-FICHIERS01\\Boutique`, 'PC-SUPPORT': cr('groupe GG-Boutique, dossier et partage Boutique créés, droits donnés aux groupes', 'demande 418 validée, les fichiers de la boutique voyageaient sur des clés USB', 'Paul a créé Planning.txt, Thomas reçoit accès refusé') },
5: { 'PC-ADMIN': `Get-Content Matrice-Compta.txt
New-ADGroup -Name GG-Paie -GroupScope Global -Path ${OUG}
Add-ADGroupMember GG-Paie -Members claire.dubois
New-ADGroup -Name DL-Compta-M -GroupScope DomainLocal -Path ${OUG}
New-ADGroup -Name DL-Compta-L -GroupScope DomainLocal -Path ${OUG}
New-ADGroup -Name DL-Paie-M -GroupScope DomainLocal -Path ${OUG}
New-ADGroup -Name DL-Paie-L -GroupScope DomainLocal -Path ${OUG}
Add-ADGroupMember DL-Compta-M -Members GG-Compta, GG-Paie
Add-ADGroupMember DL-Compta-L -Members GG-Direction
Add-ADGroupMember DL-Paie-M -Members GG-Paie
Add-ADGroupMember DL-Paie-L -Members GG-Direction
Enter-PSSession SRV-FICHIERS01
Get-SmbShareAccess Compta
Grant-SmbShareAccess Compta -AccountName "Utilisateurs authentifiés" -AccessRight Change -Force
Revoke-SmbShareAccess Compta -AccountName "Tout le monde" -Force
icacls D:\\Partages\\Compta
icacls D:\\Partages\\Compta /inheritance:r /grant "Administrateurs:(OI)(CI)F" "Système:(OI)(CI)F" "DL-Compta-M:(OI)(CI)M" "DL-Compta-L:(OI)(CI)RX"
icacls D:\\Partages\\Compta /remove claire.dubois marc.olive gerard.blanc
icacls D:\\Partages\\Compta\\Paie /inheritance:r /grant "Administrateurs:(OI)(CI)F" "Système:(OI)(CI)F" "DL-Paie-M:(OI)(CI)M" "DL-Paie-L:(OI)(CI)RX"
(Get-Acl D:\\Partages\\Compta\\Paie).Access | Format-Table IdentityReference, FileSystemRights, IsInherited
exit
Get-ADGroupMember DL-Compta-M -Recursive | Select-Object name`, 'PC-COMPTA02': `logoff
echo "Essai de Marc" > \\\\SRV-FICHIERS01\\Compta\\Essai-Marc.txt
dir \\\\SRV-FICHIERS01\\Compta\\Paie`, 'PC-SUPPORT': cr('droits de Compta et de Paie donnés par des groupes GG et DL, partage resserré', 'les droits étaient posés nom par nom et tout le domaine lisait la paie', 'Marc écrit dans Compta et reçoit accès refusé sur Paie') },
6: { 'PC-ADMIN': `Get-Content Mouvements.txt
$mdp = Read-Host "Mot de passe provisoire" -AsSecureString
Guichet-Provisoire-15
New-ADUser -Name "Carla Costa" -GivenName Carla -Surname Costa -SamAccountName carla.costa -UserPrincipalName carla.costa@aurora.local -Path ${OUU('Billetterie')} -Title "Guichetière" -Department Billetterie -Manager antoine.renaud -AccountPassword $mdp -ChangePasswordAtLogon $true -Enabled $true
Add-ADGroupMember GG-Billetterie -Members carla.costa, paul.rey
Get-ADPrincipalGroupMembership paul.rey | Select-Object name
Remove-ADGroupMember GG-Boutique -Members paul.rey, clara.besson -Confirm:$false
Set-ADUser paul.rey -Department Billetterie -Manager antoine.renaud
Get-ADUser paul.rey | Move-ADObject -TargetPath ${OUU('Billetterie')}
Disable-ADAccount clara.besson
Set-ADUser clara.besson -Description "Départ le 12/03/2027"
Get-ADPrincipalGroupMembership clara.besson | Select-Object name
Remove-ADGroupMember GG-Inventaire -Members clara.besson
O
Get-ADUser clara.besson | Move-ADObject -TargetPath "OU=Departs,OU=Aurora,DC=aurora,DC=local"
Set-ADAccountExpiration yanis.colin -DateTime 2027-05-29
Get-ADUser yanis.colin -Properties AccountExpirationDate | Select-Object Name, AccountExpirationDate
Search-ADAccount -AccountDisabled -UsersOnly | Select-Object Name, Enabled`, 'PC-BOUT02': `logoff
echo "Prise de poste" > \\\\SRV-FICHIERS01\\Billetterie\\Paul.txt
dir \\\\SRV-FICHIERS01\\Boutique`, 'PC-SUPPORT': cr('compte de Carla créé, Paul passé à la billetterie, Clara désactivée, Yanis prolongé', 'mouvements de mars validés par les ressources humaines', 'Paul écrit dans Billetterie et n’ouvre plus Boutique') },
7: { 'PC-ADMIN': `Get-Content Matrice.txt
Get-Content Effectifs.txt
Get-ADGroupMember GG-Compta | Select-Object name
Remove-ADGroupMember GG-Compta -Members thomas.vidal -Confirm:$false
Search-ADAccount -AccountInactive -TimeSpan 90.00:00:00 -UsersOnly | Select-Object Name, SamAccountName, LastLogonDate
Search-ADAccount -PasswordNeverExpires | Select-Object SamAccountName, Enabled
Get-ADPrincipalGroupMembership stage.commun | Select-Object name
Disable-ADAccount stage.commun
Remove-ADGroupMember GG-Commerce -Members stage.commun -Confirm:$false
Get-ADGroupMember "Admins du domaine" | Select-Object name
Enter-PSSession SRV-FICHIERS01
Get-SmbShare
icacls D:\\Partages\\RH
icacls D:\\Partages\\RH /remove "Utilisateurs du domaine"
icacls D:\\Partages\\Direction
icacls D:\\Partages\\Direction /remove marc.olive
(Get-Acl D:\\Partages\\Compta).Access | Format-Table IdentityReference, FileSystemRights
icacls D:\\Partages\\Compta /remove *S-1-5-21-2718281828-3141592653-1618033988-1187
icacls D:\\Partages\\Compta
exit`, 'PC-SUPPORT': cr('cinq écarts corrigés sur les groupes et les dossiers ; à signaler : hugo.bernard est membre de Admins du domaine', 'contrôle trimestriel demandé par Karim, matrice en vigueur comme référence', 'relecture de icacls et des membres de chaque groupe, plus aucun écart dans mon périmètre') },
8: { 'PC-ADMIN': `Get-Content Demande-502.txt
Get-Content Messages.txt
New-ADOrganizationalUnit -Name Formation -Path "OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local"
$mdp = Read-Host "Mot de passe provisoire" -AsSecureString
Ouverture-Centre-22
New-ADUser -Name "Émilie Garnier" -GivenName "Émilie" -Surname Garnier -SamAccountName emilie.garnier -Path ${OUU('Formation')} -Department Formation -Manager gerard.blanc -AccountPassword $mdp -ChangePasswordAtLogon $true -Enabled $true
New-ADUser -Name "Jean-Baptiste Delacourt" -GivenName Jean-Baptiste -Surname Delacourt -SamAccountName jb.delacourt -Path ${OUU('Formation')} -Department Formation -Manager emilie.garnier -AccountExpirationDate 2027-07-29 -AccountPassword $mdp -ChangePasswordAtLogon $true -Enabled $true
New-ADGroup -Name GG-Formation -GroupScope Global -Path ${OUG}
New-ADGroup -Name GG-Formateurs -GroupScope Global -Path ${OUG}
New-ADGroup -Name DL-Formation-M -GroupScope DomainLocal -Path ${OUG}
New-ADGroup -Name DL-Formation-L -GroupScope DomainLocal -Path ${OUG}
New-ADGroup -Name DL-Examens-M -GroupScope DomainLocal -Path ${OUG}
New-ADGroup -Name DL-Examens-L -GroupScope DomainLocal -Path ${OUG}
Add-ADGroupMember GG-Formation -Members emilie.garnier
Add-ADGroupMember GG-Formateurs -Members jb.delacourt
Add-ADGroupMember DL-Formation-M -Members GG-Formation, GG-Formateurs
Add-ADGroupMember DL-Formation-L -Members GG-Direction
Add-ADGroupMember DL-Examens-M -Members GG-Formation
Add-ADGroupMember DL-Examens-L -Members GG-Direction
Enter-PSSession SRV-FICHIERS01
New-Item D:\\Partages\\Formation -ItemType Directory
New-Item D:\\Partages\\Formation\\Examens -ItemType Directory
New-SmbShare -Name Formation -Path D:\\Partages\\Formation -ChangeAccess "Utilisateurs authentifiés" -FolderEnumerationMode AccessBased
icacls D:\\Partages\\Formation /inheritance:r /grant "Administrateurs:(OI)(CI)F" "Système:(OI)(CI)F" "DL-Formation-M:(OI)(CI)M" "DL-Formation-L:(OI)(CI)RX"
icacls D:\\Partages\\Formation\\Examens /inheritance:r /grant "Administrateurs:(OI)(CI)F" "Système:(OI)(CI)F" "DL-Examens-M:(OI)(CI)M" "DL-Examens-L:(OI)(CI)RX"
Get-SmbShareAccess Billetterie
Grant-SmbShareAccess Billetterie -AccountName "Utilisateurs authentifiés" -AccessRight Change -Force
exit`, 'PC-FORM01': `jb.delacourt
Ouverture-Centre-22
Stylo-Tableau-Craie-9
Stylo-Tableau-Craie-9
echo "Module 1" > \\\\SRV-FICHIERS01\\Formation\\Module-1.txt
dir \\\\SRV-FICHIERS01\\Formation
dir \\\\SRV-FICHIERS01\\Formation\\Examens`, 'PC-BILL01': `echo "Essai d’Antoine" > \\\\SRV-FICHIERS01\\Billetterie\\Essai-Antoine.txt`, 'PC-SUPPORT': cr('centre de formation ouvert : comptes, groupes, dossiers ; partage Billetterie réparé ; accès de Thomas à Examens refusé', 'demande 502 validée ; aucune validation pour Thomas', 'Jean-Baptiste écrit dans Formation, Examens lui est refusé, Antoine enregistre de nouveau') },
};
const ORD = { 3: ['SRV-LABO01', 'PC-LABO01', 'PC-SUPPORT'], 4: ['PC-ADMIN', 'PC-BOUT02', 'PC-COMM01', 'PC-SUPPORT'], 5: ['PC-ADMIN', 'PC-COMPTA02', 'PC-SUPPORT'], 6: ['PC-ADMIN', 'PC-BOUT02', 'PC-SUPPORT'], 7: ['PC-ADMIN', 'PC-SUPPORT'], 8: ['PC-ADMIN', 'PC-FORM01', 'PC-BILL01', 'PC-SUPPORT'] };
const play = (n) => ({ solution: SOL[n], solOrder: ORD[n], routers: Object.fromEntries(ORD[n].map((t) => [t, {}])), solve: (L) => W.replay(L, SOL[n], ORD[n]) });

// ===================================================================== lectures partagées
const fits = (L, n, sub, who) => Object.entries(who).every(([s, v]) => W.has(L, s, n, sub, v));
const tidy = (L, p, names) => chk.cut(L, p) && chk.safe(L, p) && set([...new Set(chk.names(L, p))], ['Administrateurs', 'Système', ...names]);
const MAT7 = { Billetterie: ['GG-Billetterie'], Boutique: ['GG-Boutique'], Commerce: ['GG-Commerce'], Compta: ['GG-Compta'], Direction: ['GG-Direction'], RH: ['GG-Direction'] };
const conform7 = (L) => Object.values(L.ad.users).filter((u) => W.under(u.ou, W.DELEG) && u.on && !chk.in(L, 'Admins du domaine', u.sam)).every((u) => Object.keys(MAT7).every((n) => W.has(L, u.sam, n, '', W.same(u.ou, P.u(n)) || (u.sam === 'gerard.blanc' && n === 'RH') ? 'M' : u.sam === 'gerard.blanc' ? 'L' : '-')));

G.LABS = [
// =================================================================== 1
{ id: 'btsdroits-1', n: 1, title: 'Le compte verrouillé', level: 'Fondation', mins: 15, routers: {}, consoles: ['dossier', 'adds', 'poste'], firstWindow: 'c:dossier',
  world: { now: at(2027, 2, 2, 8, 35), pcs: ['PC-ACCUEIL'], near: ['ines.morel'], docs: [['Demandes.txt', DOC[1]]] },
  setup(L) { for (const s of ['Accueil', 'Boutique', 'Commerce', 'Compta', 'Billetterie']) W.addTeam(L, s); const i = U(L, 'ines.morel'); i.lock = L.t0 - 420000; i.bad = 5; i.forgot = true; U(L, 'paul.rey').ou = P.users; },
  brief: `<p><b>Mardi 2 février, 8 h 35.</b> Inès est bloquée devant son PC. L’accueil ouvre dans dix minutes.</p>${SAFE}
    <ul><li>Lis <b>Demandes.txt</b> dans l’onglet « Dossier ».</li><li>Dans « Annuaire », ouvre <b>Aurora</b>, <b>Utilisateurs</b>, <b>Accueil</b>. Fais un clic droit sur Inès Morel, puis « Réinitialiser le mot de passe ».</li><li>Donne-lui un mot de passe <b>provisoire</b> : 12 caractères au moins, trois sortes de caractères, sans son nom.</li><li>Dans « Postes », laisse Inès ouvrir sa session et choisir le sien.</li><li>Corrige sa fiche, puis range le compte de Paul.</li></ul>${TRACE}`,
  objectives: [
    { t: 'Le compte d’Inès est déverrouillé et son mot de passe a été réinitialisé', c: (L) => !U(L, 'ines.morel').lock && !U(L, 'ines.morel').forgot },
    { t: 'Inès a choisi elle-même un nouveau mot de passe', c: (L) => W.seen(L, 'changepw', (e) => e.u === 'ines.morel') && !U(L, 'ines.morel').must },
    { t: 'La session d’Inès est ouverte sur PC-ACCUEIL', c: (L) => (W.sess(L, 'PC-ACCUEIL') || {}).u === 'ines.morel' },
    { t: 'Sa fiche indique le bureau « Hall nord » et le téléphone 205', c: (L) => /^hall nord$/i.test(U(L, 'ines.morel').office.trim()) && U(L, 'ines.morel').phone.trim() === '205' },
    { t: 'Le compte de Paul Rey est rangé dans l’unité Boutique', c: (L) => inOu(L, 'paul.rey', 'Boutique') },
    TR,
  ],
  hints: [
    'Un compte verrouillé porte un petit cadenas dans la liste. La fenêtre « Réinitialiser le mot de passe » propose aussi de le déverrouiller.',
    'Garde cochées les deux cases du bas : « L’utilisateur doit changer le mot de passe » et « Déverrouiller le compte ». Un exemple de provisoire : <code>Bonne-Annee-2027</code>.',
    'La fiche : clic droit sur Inès, « Propriétés », onglet « Général ». Paul est posé directement dans <b>Utilisateurs</b>, sous les unités des services : clic droit, « Déplacer… », puis Aurora, Utilisateurs, Boutique.',
    'Dans « Postes » : « Inès Morel ouvre sa session », puis « Laisser la personne choisir ». Enfin, « Dossier », <b>Compte-rendu.txt</b> : remplis les trois lignes et enregistre. Le déplacement change le classement du compte, pas ses droits.',
  ],
  solutionSteps: ['« Dossier » : lire Demandes.txt.', '« Annuaire » : Aurora, Utilisateurs, Accueil. Clic droit sur Inès Morel, « Réinitialiser le mot de passe… », provisoire <code>Bonne-Annee-2027</code>, les deux cases cochées.', '« Postes » : « Inès Morel ouvre sa session », puis « Laisser la personne choisir ».', 'Propriétés d’Inès, « Général » : bureau Hall nord, téléphone 205.', 'Unité Utilisateurs : clic droit sur Paul Rey, « Déplacer… », unité Boutique.', '« Dossier » : remplir le compte rendu.'],
  solve(L) { run(L, op.setPw(L, 'ines.morel', 'Bonne-Annee-2027'), op.setUser(L, 'ines.morel', { must: true, office: 'Hall nord', phone: '205' }), op.unlock(L, 'ines.morel'), op.move(L, 'paul.rey', P.u('Boutique')), W.changePw(L, 'ines.morel', 'Bonne-Annee-2027', 'Secret-de-l-accueil-1'), W.logon(L, 'PC-ACCUEIL', 'ines.morel', 'Secret-de-l-accueil-1')); W.crSet(L, crText('compte d’Inès déverrouillé, fiche corrigée, compte de Paul rangé dans Boutique', 'cinq essais ratés après les vacances, et un compte mal classé depuis la migration', 'Inès a choisi son mot de passe et ouvert sa session')); } },

// =================================================================== 2
{ id: 'btsdroits-2', n: 2, title: 'Deux arrivées', level: 'Fondation', mins: 20, routers: {}, consoles: ['dossier', 'adds', 'poste'], firstWindow: 'c:dossier',
  world: { now: at(2027, 2, 5, 10, 10), pcs: ['PC-COMPTA02'], near: ['maud.perrin'], docs: [['Arrivees-fevrier.txt', DOC[2]], ['Convention-de-noms.txt', CONV]] },
  setup(L) { for (const s of ['Accueil', 'Boutique', 'Commerce', 'Compta', 'Billetterie']) W.addTeam(L, s); },
  brief: `<p><b>Vendredi 5 février, 10 h 10.</b> Les ressources humaines annoncent deux arrivées. Maud passe ce matin pour essayer son poste ; Yanis commence lundi.</p><ul><li>La fiche et la convention de noms sont dans « Dossier ».</li><li>Crée les deux comptes dans la bonne unité, puis complète leurs fiches.</li><li>Le compte d’un stagiaire se ferme tout seul le bon soir.</li><li>Dans « Postes », fais essayer PC-COMPTA02 à Maud.</li></ul>${TRACE}`,
  objectives: [
    { t: 'Maud Perrin a un compte maud.perrin dans l’unité Compta', c: (L) => inOu(L, 'maud.perrin', 'Compta') && U(L, 'maud.perrin').cn === 'Maud Perrin' },
    { t: 'La fiche de Maud est complète : fonction, bureau, téléphone et responsable', c: (L) => { const u = U(L, 'maud.perrin'); return !!u && /comptable/i.test(u.title) && /2e/i.test(u.office) && u.phone.trim() === '233' && u.mgr === 'claire.dubois'; } },
    { t: 'Yanis Colin a un compte yanis.colin dans l’unité Commerce, avec Thomas Vidal comme responsable', c: (L) => inOu(L, 'yanis.colin', 'Commerce') && U(L, 'yanis.colin').mgr === 'thomas.vidal' },
    { t: 'Le compte de Yanis s’arrête à la fin du 26 mars 2027', c: (L) => !!U(L, 'yanis.colin') && U(L, 'yanis.colin').exp === endOf(2027, 3, 26) },
    { t: 'Chaque compte est actif et impose de choisir un mot de passe à la première connexion', c: (L) => good(L, 'maud.perrin') && good(L, 'yanis.colin') },
    { t: 'Maud a ouvert sa session sur PC-COMPTA02 avec un mot de passe qu’elle seule connaît', c: (L) => (W.sess(L, 'PC-COMPTA02') || {}).u === 'maud.perrin' && !U(L, 'maud.perrin').must },
    TR,
  ],
  hints: [
    'Ouvre l’unité du service <b>avant</b> de cliquer sur « Nouvel utilisateur » : le compte est créé là où tu te trouves.',
    'L’assistant demande le nom, puis le mot de passe. La fonction, le bureau, le responsable et la date de fin se règlent ensuite, dans « Propriétés ».',
    'Responsable : onglet « Organisation », bouton « Modifier… ». Date de fin : onglet « Compte », « Fin de », <code>26/03/2027</code>.',
    'Un mot de passe provisoire qui passe : <code>Bienvenue-Aurora-11</code>. Dans « Postes », clique sur « Maud Perrin ouvre sa session », puis « Laisser la personne choisir ». La case « doit changer le mot de passe » provoque cette demande.',
  ],
  solutionSteps: ['Unité Compta, « Nouvel utilisateur » : Maud Perrin, provisoire <code>Bienvenue-Aurora-11</code>, changement imposé.', 'Propriétés de Maud : Général (2e étage, 233), Organisation (Comptable, responsable Claire Dubois).', 'Unité Commerce, « Nouvel utilisateur » : Yanis Colin, même méthode.', 'Propriétés de Yanis : Compte, « Fin de » 26/03/2027 ; Organisation, responsable Thomas Vidal.', '« Postes » : Maud ouvre sa session et choisit son mot de passe.', '« Dossier » : remplir le compte rendu.'],
  solve(L) { run(L, op.newUser(L, { gn: 'Maud', sn: 'Perrin', cn: 'Maud Perrin', sam: 'maud.perrin', upn: 'maud.perrin@aurora.local', ou: P.u('Compta'), pw: 'Bienvenue-Aurora-11', on: true, must: true, title: 'Comptable', dept: 'Compta', office: '2e étage', phone: '233', mgr: 'claire.dubois' }), op.newUser(L, { gn: 'Yanis', sn: 'Colin', cn: 'Yanis Colin', sam: 'yanis.colin', upn: 'yanis.colin@aurora.local', ou: P.u('Commerce'), pw: 'Bienvenue-Aurora-12', on: true, must: true, title: 'Stagiaire', dept: 'Commerce', office: '1er étage', phone: '252', mgr: 'thomas.vidal', exp: endOf(2027, 3, 26) }), W.changePw(L, 'maud.perrin', 'Bienvenue-Aurora-11', 'Mon-secret-a-moi-8'), W.logon(L, 'PC-COMPTA02', 'maud.perrin', 'Mon-secret-a-moi-8')); W.crSet(L, crText('comptes maud.perrin et yanis.colin créés, fiches complètes', 'arrivées de février annoncées par les ressources humaines', 'Maud a ouvert sa session, le compte de Yanis expire le 26 mars')); } },

// =================================================================== 3
Object.assign({ id: 'btsdroits-3', n: 3, title: 'Monter un domaine d’essai', level: 'Intermédiaire', mins: 30, consoles: ['dossier', 'sm', 'adds', 'poste'], firstWindow: 't:SRV-LABO01',
  world: { kind: 'labo', now: at(2027, 2, 11, 9, 0), pcs: ['PC-LABO01'], docs: [['Fiche-labo.txt', DOC[3]]] },
  brief: `<p><b>Jeudi 11 février, 9 h.</b> Karim te confie deux machines neuves, à part du réseau de production. À toi d’en faire un domaine : un annuaire, un compte, un poste membre.</p>${SAFE}<ul><li>La fiche du labo donne tous les noms : « Dossier », ou <code>Get-Content Fiche-labo.txt</code>.</li><li>Sur <b>SRV-LABO01</b> : le rôle, puis la forêt, puis l’unité et le compte d’essai.</li><li>Sur <b>PC-LABO01</b> : le DNS, puis la jonction au domaine, puis l’essai.</li></ul><p>Tout est faisable en PowerShell, ou avec le Gestionnaire de serveur.</p>${TRACE}`,
  objectives: [
    { t: 'Le rôle Services AD DS et ses outils sont installés sur SRV-LABO01', c: (L) => W.feat(L, 'SRV-LABO01', 'AD-Domain-Services') && W.feat(L, 'SRV-LABO01', 'RSAT-AD-PowerShell') },
    { t: 'Le domaine labo.aurora-sport.fr existe, nom court LABO', c: (L) => !!L.dom && L.dom.dns === 'labo.aurora-sport.fr' && L.dom.nb === 'LABO' },
    { t: 'L’unité Equipe contient le compte actif essai.un', c: (L) => { const u = L.dom && U(L, 'essai.un'); return !!u && u.on && !u.must && /^OU=Equipe,/i.test(u.ou); } },
    { t: 'PC-LABO01 interroge le DNS du contrôleur de domaine', c: (L) => L.nic['PC-LABO01'].dns[0] === '10.10.90.10' },
    { t: 'PC-LABO01 est membre du domaine', c: (L) => !!L.ad.comps['PC-LABO01'] },
    { t: 'Une session a été ouverte sur PC-LABO01 avec essai.un', c: (L) => W.seen(L, 'logon', (e) => e.pc === 'PC-LABO01' && e.u === 'essai.un' && e.ok) },
    TR,
  ],
  hints: [
    'L’ordre compte : installer le rôle, créer la forêt, régler le DNS du poste, joindre le poste. Un poste ne peut pas rejoindre un domaine qui n’existe pas, ou qu’il ne trouve pas.',
    '<code>Install-WindowsFeature AD-Domain-Services -IncludeManagementTools</code> installe le rôle. <code>Install-ADDSForest</code> crée le domaine : le mot de passe demandé est celui du mode de réparation de l’annuaire (DSRM).',
    'Si le poste répond que le domaine n’a pas pu être contacté, lis <code>Get-DnsClientServerAddress</code>. Il interroge encore l’ancien serveur DNS.',
    'Sur PC-LABO01 : <code>Set-DnsClientServerAddress -InterfaceAlias Ethernet -ServerAddresses 10.10.90.10</code>, puis <code>Add-Computer -DomainName labo.aurora-sport.fr -Credential LABO\\Administrateur -Restart</code>. La première commande dit au poste à qui demander où est le domaine, la seconde l’y inscrit. Essai final : <code>runas /user:LABO\\essai.un powershell</code>.',
  ],
  solutionSteps: ['Gestionnaire de serveur, « Ajouter des rôles et des fonctionnalités » : Services AD DS.', '« Promouvoir ce serveur » : ajouter une nouvelle forêt, <code>labo.aurora-sport.fr</code>, mot de passe DSRM de la fiche, NetBIOS LABO.', '« Annuaire » : unité Equipe, puis utilisateur Essai Un (essai.un) sans changement de mot de passe imposé.', '« Postes », PC-LABO01 : « Carte réseau… » DNS 10.10.90.10, puis « Joindre un domaine… » avec LABO\\Administrateur.', 'Ouvrir la session de essai.un, puis remplir le compte rendu.'],
}, play(3)),

// =================================================================== 4
Object.assign({ id: 'btsdroits-4', n: 4, title: 'Un dossier pour la boutique', level: 'Intermédiaire', mins: 30, consoles: ['dossier', 'adds', 'fic', 'poste'], firstWindow: 'c:dossier',
  world: { now: at(2027, 2, 23, 9, 30), sess: { 'PC-BOUT02': 'paul.rey', 'PC-COMM01': 'thomas.vidal' }, near: ['paul.rey', 'thomas.vidal', 'sonia.pereira'], docs: [['Demande-418.txt', DOC[4]], ['Convention-de-noms.txt', CONV]] },
  setup(L) { maud(L); yanis(L, endOf(2027, 3, 26)); for (const s of ['Accueil', 'Commerce', 'Compta', 'Billetterie']) W.addTeam(L, s); },
  brief: `<p><b>Mardi 23 février, 9 h 30.</b> La demande de Sonia est validée. Tu crées le groupe, le dossier, le partage et les droits, puis tu essaies avec deux personnes.</p>${WHERE}<ul><li>Lis <b>Demande-418.txt</b>.</li><li>Paul est connecté sur <b>PC-BOUT02</b>, Thomas sur <b>PC-COMM01</b>.</li><li>Paul doit réussir à écrire. Thomas doit être refusé. Les deux essais comptent autant.</li></ul>${TRACE}`,
  objectives: [
    { t: 'GG-Boutique est un groupe global de sécurité, avec Sonia et Paul comme seuls membres', c: (L) => { const g = GR(L, 'GG-Boutique'); return !!g && g.scope === 'Global' && g.cat === 'Security' && W.same(g.ou, P.groups) && set(g.m, ['sonia.pereira', 'paul.rey']); } },
    { t: 'D:\\Partages\\Boutique est partagé sous le nom Boutique, sans contrôle total', c: (L) => { const s = W.share(L, H, 'Boutique'); return !!s && W.same(s.path, D + 'Boutique') && s.acc.some((a) => a.r === 'Change') && !s.acc.some((a) => a.r === 'Full' && a.p !== 'Administrateurs'); } },
    { t: 'L’héritage du dossier est coupé ; Administrateurs et Système gardent le contrôle total', c: (L) => chk.cut(L, D + 'Boutique') && chk.safe(L, D + 'Boutique') },
    { t: 'Aucun nom de personne dans les droits du dossier', c: (L) => chk.names(L, D + 'Boutique').length > 2 && !chk.personal(L, D + 'Boutique') },
    { t: 'Accès réels : la boutique modifie, la direction lit, les autres n’ont rien', c: (L) => fits(L, 'Boutique', '', { 'paul.rey': 'M', 'sonia.pereira': 'M', 'gerard.blanc': 'L', 'thomas.vidal': '-', 'claire.dubois': '-', 'yanis.colin': '-' }) },
    { t: 'Paul a créé un document depuis son poste, après le dernier réglage', c: (L) => chk.after(L, 'paul.rey', 'Boutique', 'new|write|add', true) },
    { t: 'Thomas a essayé d’ouvrir le dossier et a été refusé', c: (L) => chk.after(L, 'thomas.vidal', 'Boutique', 'list|read|new|write', false) },
    TR,
  ],
  hints: [
    'Quatre temps : le groupe, le dossier, le partage, les droits. Puis deux essais. GG-Direction existe déjà.',
    'Sur PC-ADMIN, <code>Enter-PSSession SRV-FICHIERS01</code> t’amène sur le serveur : c’est là que vit le disque D:. <code>exit</code> te ramène.',
    'Paul est refusé alors que tout semble bon ? Sa session date d’avant le groupe. <code>logoff</code> la ferme et la rouvre. Il est toujours refusé ? Regarde la première porte : <code>Get-SmbShareAccess Boutique</code>.',
    'Les droits : <code>icacls D:\\Partages\\Boutique /inheritance:r /grant "Administrateurs:(OI)(CI)F" "Système:(OI)(CI)F"</code> coupe l’héritage et garde les deux lignes indispensables. Puis <code>icacls D:\\Partages\\Boutique /grant "GG-Boutique:(OI)(CI)M" "GG-Direction:(OI)(CI)RX"</code> donne la modification à l’un, la lecture à l’autre.',
  ],
  solutionSteps: ['« Annuaire », unité Groupes : nouveau groupe GG-Boutique (Globale, Sécurité), membres Sonia Pereira et Paul Rey.', '« Serveur de fichiers », D:\\Partages : nouveau dossier Boutique.', 'Propriétés, « Partage », « Partage avancé… » : partager, Autorisations : retirer « Tout le monde », ajouter « Utilisateurs authentifiés » avec Modifier.', '« Sécurité », « Avancé », « Désactiver l’héritage » (convertir), puis « Modifier… » : retirer Utilisateurs, ajouter GG-Boutique (Modification) et GG-Direction (Lecture et exécution).', '« Postes » : fermer et rouvrir la session de Paul, créer un document ; ouvrir Boutique avec Thomas.', 'Remplir le compte rendu.'],
}, play(4)),

// =================================================================== 5
Object.assign({ id: 'btsdroits-5', n: 5, title: 'La paie n’est pas publique', level: 'Intermédiaire', mins: 35, consoles: ['dossier', 'adds', 'fic', 'poste'], firstWindow: 'c:dossier',
  world: { now: at(2027, 3, 4, 14, 0), sess: { 'PC-COMPTA02': 'marc.olive' }, near: ['marc.olive', 'claire.dubois', 'thomas.vidal'], docs: [['Matrice-Compta.txt', DOC[5]], ['Convention-de-noms.txt', CONV]] },
  setup(L) {
    maud(L); yanis(L, endOf(2027, 3, 26)); for (const s of ['Accueil', 'Commerce', 'Compta', 'Billetterie']) W.addTeam(L, s); clean(L, 'Boutique', { read: ['GG-Direction'] });
    const f = fsOf(L); f.dirs[D + 'Compta'] = dir([ace('claire.dubois', 'M'), ace('marc.olive', 'M'), ace('gerard.blanc', 'RX')]); f.dirs[D + 'Compta\\Paie'] = dir(); share(L, 'Compta', D + 'Compta', [['Tout le monde', 'Full']], { desc: 'Comptabilité' });
    file(L, D + 'Compta\\Factures-fevrier.txt', 'Factures fournisseurs de février : 42 pièces.\n', 'marc.olive'); file(L, D + 'Compta\\Paie\\Bulletins-fevrier.txt', 'Bulletins de février 2027 : document confidentiel.\n', 'claire.dubois');
  },
  brief: `<p><b>Jeudi 4 mars, 14 h.</b> Thomas a ouvert « par curiosité » le dossier Compta, puis Paie. Il a tout vu. Il l’a signalé, et c’est tout à son honneur.</p>${WHERE}<ul><li>La matrice validée est dans <b>Matrice-Compta.txt</b>.</li><li>Applique la chaîne : personne, groupe GG, groupe DL, dossier.</li><li>Paie est <b>dans</b> Compta : pense à l’héritage.</li><li>Marc est connecté sur PC-COMPTA02 pour les essais.</li></ul>${TRACE}`,
  objectives: [
    { t: 'Les quatre groupes DL existent, en étendue « domaine local »', c: (L) => ['DL-Compta-M', 'DL-Compta-L', 'DL-Paie-M', 'DL-Paie-L'].every((n) => { const g = GR(L, n); return !!g && g.scope === 'DomainLocal' && g.cat === 'Security'; }) },
    { t: 'GG-Paie contient Claire seule, et chaque GG est rangé dans le bon DL', c: (L) => { const m = (g) => (GR(L, g) || { m: [] }).m; return set(m('GG-Paie'), ['claire.dubois']) && m('DL-Compta-M').includes('GG-Compta') && set(m('DL-Compta-L'), ['GG-Direction']) && set(m('DL-Paie-M'), ['GG-Paie']) && set(m('DL-Paie-L'), ['GG-Direction']); } },
    { t: 'Compta : héritage coupé, seulement DL-Compta-M, DL-Compta-L, Administrateurs et Système', c: (L) => tidy(L, D + 'Compta', ['DL-Compta-M', 'DL-Compta-L']) },
    { t: 'Paie : héritage coupé, seulement DL-Paie-M, DL-Paie-L, Administrateurs et Système', c: (L) => tidy(L, D + 'Compta\\Paie', ['DL-Paie-M', 'DL-Paie-L']) },
    { t: 'Le partage Compta ne donne plus le contrôle total à tout le monde', c: (L) => { const s = W.share(L, H, 'Compta'); return !!s && !s.acc.some((a) => a.p === 'Tout le monde') && s.acc.some((a) => a.r === 'Change'); } },
    { t: 'Accès réels conformes à la matrice, sur les deux dossiers', c: (L) => fits(L, 'Compta', '', { 'claire.dubois': 'M', 'marc.olive': 'M', 'maud.perrin': 'M', 'gerard.blanc': 'L', 'thomas.vidal': '-', 'ines.morel': '-' }) && fits(L, 'Compta', 'Paie', { 'claire.dubois': 'M', 'marc.olive': '-', 'maud.perrin': '-', 'gerard.blanc': 'L', 'thomas.vidal': '-' }) },
    { t: 'Essai depuis PC-COMPTA02 : Marc écrit dans Compta et se voit refuser Paie', c: (L) => chk.after(L, 'marc.olive', 'Compta', 'new|write|add', true) && chk.after(L, 'marc.olive', 'Compta', 'list|read|new|write', false, 'Paie') },
    TR,
  ],
  hints: [
    'Commence par l’annuaire : GG-Paie, puis les quatre DL. Ensuite seulement, les dossiers. On ne peut pas donner un droit à un groupe qui n’existe pas.',
    'Dans un DL, on met des GG, jamais des personnes. Claire modifie aussi Compta : elle y arrive par GG-Compta, dont elle est membre.',
    'Sur Compta, coupe l’héritage, donne les droits aux DL, puis retire les trois noms de personnes avec <code>/remove</code>. Sur Paie, coupe aussi l’héritage : sinon, DL-Compta-M y descend.',
    '<code>icacls D:\\Partages\\Compta\\Paie /inheritance:r /grant "Administrateurs:(OI)(CI)F" "Système:(OI)(CI)F" "DL-Paie-M:(OI)(CI)M" "DL-Paie-L:(OI)(CI)RX"</code> coupe l’héritage et pose les quatre lignes. Pour le partage : <code>Grant-SmbShareAccess Compta -AccountName "Utilisateurs authentifiés" -AccessRight Change -Force</code>, puis <code>Revoke-SmbShareAccess Compta -AccountName "Tout le monde" -Force</code>. Avant l’essai, ferme et rouvre la session de Marc : <code>logoff</code>.',
  ],
  solutionSteps: ['« Annuaire », Groupes : GG-Paie (Globale) avec Claire ; DL-Compta-M, DL-Compta-L, DL-Paie-M, DL-Paie-L (Domaine local) avec les GG de la matrice.', '« Serveur de fichiers », Compta : partage, « Utilisateurs authentifiés » Modifier à la place de « Tout le monde ».', 'Compta, « Avancé » : désactiver l’héritage ; « Modifier… » : retirer Utilisateurs et les trois personnes, ajouter les deux DL.', 'Paie : même méthode avec DL-Paie-M et DL-Paie-L.', '« Postes » : rouvrir la session de Marc, écrire dans Compta, essayer Paie.', 'Remplir le compte rendu.'],
}, play(5)),

// =================================================================== 6
Object.assign({ id: 'btsdroits-6', n: 6, title: 'Une arrivée, un changement, un départ', level: 'Intermédiaire', mins: 30, consoles: ['dossier', 'adds', 'fic', 'poste'], firstWindow: 't:PC-ADMIN',
  world: { now: at(2027, 3, 12, 16, 30), sess: { 'PC-BOUT02': 'paul.rey' }, near: ['paul.rey'], docs: [['Mouvements.txt', DOC[6]], ['Convention-de-noms.txt', CONV]] },
  setup(L) { maud(L); yanis(L, endOf(2027, 3, 26)); W.addPerson(L, 'clara.besson', 'Clara', 'Besson', { ou: P.u('Boutique'), title: 'Vendeuse', dept: 'Boutique', mgr: 'sonia.pereira', pw: 'Clara-seule-le-sait-2' }); for (const s of ['Accueil', 'Commerce', 'Compta']) W.addTeam(L, s); clean(L, 'Boutique', { read: ['GG-Direction'] }); clean(L, 'Billetterie', { read: ['GG-Direction'] }); W.addGroup(L, 'GG-Inventaire', ['clara.besson', 'sonia.pereira'], { desc: 'Comptage annuel des stocks' }); file(L, D + 'Boutique\\Tarifs.txt', 'Tarifs 2027 de la boutique.\n', 'sonia.pereira'); },
  brief: `<p><b>Vendredi 12 mars, 16 h 30.</b> Quatre mouvements à traiter avant ce soir. La fiche des ressources humaines fait foi.</p>${WHERE}<ul><li>Lis <b>Mouvements.txt</b> en entier, procédure de départ comprise.</li><li>Paul est connecté sur PC-BOUT02 : fais-lui essayer ses nouveaux droits.</li><li>Un changement de service, c’est une arrivée <b>et</b> un départ.</li></ul>${TRACE}`,
  objectives: [
    { t: 'Carla Costa : compte carla.costa actif dans l’unité Billetterie, responsable Antoine, mot de passe à changer', c: (L) => inOu(L, 'carla.costa', 'Billetterie') && good(L, 'carla.costa') && U(L, 'carla.costa').mgr === 'antoine.renaud' && chk.in(L, 'GG-Billetterie', 'carla.costa') },
    { t: 'Paul : unité, service et responsable mis à jour', c: (L) => inOu(L, 'paul.rey', 'Billetterie') && /billetterie/i.test(U(L, 'paul.rey').dept) && U(L, 'paul.rey').mgr === 'antoine.renaud' },
    { t: 'Paul est entré dans GG-Billetterie et sorti de GG-Boutique', c: (L) => chk.in(L, 'GG-Billetterie', 'paul.rey') && !chk.in(L, 'GG-Boutique', 'paul.rey') },
    { t: 'Clara : compte désactivé, conservé, déplacé dans Departs, description « Départ le… »', c: (L) => { const u = U(L, 'clara.besson'); return !!u && !u.on && W.same(u.ou, P.left) && /d[ée]part.*12\/03\/2027/i.test(u.desc); } },
    { t: 'Clara n’appartient plus à aucun groupe', c: (L) => !!U(L, 'clara.besson') && W.directGroups(L, 'clara.besson').length === 0 },
    { t: 'Le compte de Yanis s’arrête à la fin du 28 mai 2027', c: (L) => U(L, 'yanis.colin').exp === endOf(2027, 5, 28) },
    { t: 'Essai avec la session de Paul : il écrit dans Billetterie, Boutique lui est refusé', c: (L) => chk.tried(L, 'paul.rey', 'Billetterie', 'new|write|add', true) && chk.tried(L, 'paul.rey', 'Boutique', 'list|read|new|write', false) },
    TR,
  ],
  hints: [
    'Traite une personne à la fois, dans l’ordre de la fiche. Pour Paul et Clara, demande d’abord la liste de leurs groupes : l’un d’eux n’est pas évident.',
    'Groupes d’une personne : <code>Get-ADPrincipalGroupMembership clara.besson | Select-Object name</code>. « Utilisateurs du domaine » est normal : c’est le groupe de tout le monde.',
    'Déplacer : <code>Get-ADUser paul.rey | Move-ADObject -TargetPath "OU=Billetterie,OU=Utilisateurs,OU=Aurora,DC=aurora,DC=local"</code>. La touche Tab complète le chemin après <code>-TargetPath</code>.',
    'Départ : <code>Disable-ADAccount clara.besson</code> bloque l’entrée, <code>Set-ADUser clara.besson -Description "Départ le 12/03/2027"</code> laisse la trace, <code>Remove-ADGroupMember</code> retire les accès. Date de Yanis : <code>Set-ADAccountExpiration yanis.colin -DateTime 2027-05-29</code>, car le compte se ferme à l’instant indiqué, à minuit. Essai de Paul : <code>logoff</code> d’abord.',
  ],
  solutionSteps: ['Unité Billetterie : créer Carla Costa, responsable Antoine Renaud, groupe GG-Billetterie.', 'Paul Rey : déplacer dans Billetterie, service et responsable, ajouter GG-Billetterie, retirer GG-Boutique.', 'Clara Besson : désactiver, description « Départ le 12/03/2027 », retirer de GG-Boutique et de GG-Inventaire, déplacer dans Departs.', 'Yanis Colin : onglet Compte, « Fin de » 28/05/2027.', '« Postes » : fermer et rouvrir la session de Paul, écrire dans Billetterie, essayer Boutique.', 'Remplir le compte rendu.'],
}, play(6)),

// =================================================================== 7
Object.assign({ id: 'btsdroits-7', n: 7, title: 'Le contrôle des accès', level: 'Avancé', mins: 35, consoles: ['dossier', 'adds', 'fic'], firstWindow: 'c:dossier',
  world: { now: at(2027, 3, 30, 9, 0), docs: [['Matrice.txt', DOC[7]], ['Effectifs.txt', DOC['7b']]] },
  setup(L) {
    maud(L); yanis(L, endOf(2027, 5, 28)); W.addPerson(L, 'carla.costa', 'Carla', 'Costa', { ou: P.u('Billetterie'), title: 'Guichetière', dept: 'Billetterie', mgr: 'antoine.renaud', pw: 'Carla-seule-le-sait-7' }); Object.assign(U(L, 'paul.rey'), { ou: P.u('Billetterie'), dept: 'Billetterie', mgr: 'antoine.renaud' });
    W.addPerson(L, 'clara.besson', 'Clara', 'Besson', { ou: P.left, on: false, desc: 'Départ le 12/03/2027', dept: 'Boutique', pw: 'Clara-seule-le-sait-2', last: L.t0 - 18 * DAY });
    W.addPerson(L, 'stage.commun', 'Stage', 'Commun', { cn: 'Stage commun', ou: P.u('Commerce'), desc: 'Compte partagé des stagiaires', never: true, pw: 'Stage-Stage-2024', last: L.t0 - 141 * DAY });
    W.addTeam(L, 'Accueil'); for (const s of ['Billetterie', 'Boutique', 'Commerce', 'Compta']) clean(L, s, { read: ['GG-Direction'] }); W.addGroup(L, 'DL-Direction-M', ['GG-Direction']); W.addGroup(L, 'DL-RH-M', ['GG-Direction']);
    const f = fsOf(L); f.dirs[D + 'Direction'] = closed(ace('DL-Direction-M', 'M'), ace('marc.olive', 'M')); share(L, 'Direction', D + 'Direction', AUTH, { desc: 'Direction générale' }); f.dirs[D + 'RH'] = closed(ace('DL-RH-M', 'M'), ace('Utilisateurs du domaine', 'RX')); share(L, 'RH', D + 'RH', AUTH, { desc: 'Ressources humaines' });
    f.dirs[D + 'Compta'].aces.push(ace('S-1-5-21-2718281828-3141592653-1618033988-1187', 'M')); GR(L, 'GG-Compta').m.push('thomas.vidal'); L.ad.groups['Admins du domaine'].m.push('hugo.bernard');
  },
  brief: `<p><b>Mardi 30 mars, 9 h.</b> Chaque trimestre, Karim compare la matrice et la réalité. Cette fois, c’est toi. Des écarts se sont glissés depuis janvier : à toi de les trouver.</p>${WHERE}<ul><li>La référence : <b>Matrice.txt</b> et <b>Effectifs.txt</b>.</li><li>Passe en revue les <b>groupes</b>, les <b>comptes</b>, puis les <b>droits des dossiers</b>.</li><li>Corrige ce qui est dans ton périmètre. Le reste se <b>signale</b> dans le compte rendu, avec les noms.</li></ul>${TRACE}`,
  objectives: [
    { t: 'GG-Compta ne contient que l’équipe de la comptabilité', c: (L) => set(GR(L, 'GG-Compta').m, ['claire.dubois', 'marc.olive', 'maud.perrin']) },
    { t: 'Le compte partagé est désactivé, sans être supprimé', c: (L) => !!U(L, 'stage.commun') && !U(L, 'stage.commun').on },
    { t: 'RH n’est plus lisible par tout le domaine', c: (L) => !chk.names(L, D + 'RH').includes('Utilisateurs du domaine') && chk.names(L, D + 'RH').includes('DL-RH-M') },
    { t: 'Direction : plus aucun droit donné à une personne', c: (L) => !chk.personal(L, D + 'Direction') && chk.names(L, D + 'Direction').includes('DL-Direction-M') },
    { t: 'Compta : la ligne d’un compte supprimé a disparu', c: (L) => !chk.names(L, D + 'Compta').some((p) => /^S-1-/.test(p)) && chk.names(L, D + 'Compta').includes('DL-Compta-M') },
    { t: 'Accès réels conformes à la matrice sur les six dossiers, pour tous les comptes de ton périmètre', c: (L) => conform7(L) },
    { t: 'L’écart hors de ton périmètre est signalé dans le compte rendu, avec le compte et le groupe', c: (L) => /hugo/i.test(W.crText(L)) && /admins? du domaine/i.test(W.crText(L)) },
    TR,
  ],
  hints: [
    'Il y a six écarts : deux dans les groupes, un dans les comptes, trois sur les dossiers. Un seul est hors de ton périmètre.',
    'Pour les groupes : <code>Get-ADGroupMember GG-Compta | Select-Object name</code>, puis compare avec les effectifs. Recommence pour chaque GG, et pour « Admins du domaine ». Pour les comptes : <code>Search-ADAccount -AccountInactive -TimeSpan 90.00:00:00 -UsersOnly</code>.',
    'Pour les dossiers : <code>icacls</code> sur chacun des six. Une ligne au nom d’une personne, un groupe trop large, ou un long numéro <code>S-1-5-21…</code> doivent t’arrêter. L’onglet « Audit des accès » du serveur donne la vue d’ensemble.',
    '<code>icacls D:\\Partages\\RH /remove "Utilisateurs du domaine"</code> retire la ligne trop large. Même commande avec <code>marc.olive</code> sur Direction, et avec le numéro complet sur Compta, précédé d’une étoile (<code>*S-1-5-21-…</code>). Dans le compte rendu, écris que <code>hugo.bernard</code> est membre de « Admins du domaine » : tu n’as pas le droit de le corriger, et c’est voulu.',
  ],
  solutionSteps: ['« Annuaire », Groupes : retirer Thomas Vidal de GG-Compta.', 'Requête « Sans connexion depuis 90 jours » : désactiver Stage commun et le retirer de GG-Commerce.', '« Serveur de fichiers », RH : retirer Utilisateurs du domaine ; Direction : retirer Marc Olive ; Compta : retirer le compte inconnu.', '« Audit des accès » : comparer avec la matrice.', 'Compte rendu : signaler hugo.bernard dans Admins du domaine.'],
}, play(7)),

// =================================================================== 8
Object.assign({ id: 'btsdroits-8', n: 8, title: 'Le centre de formation ouvre lundi', level: 'Avancé', mins: 45, consoles: ['dossier', 'adds', 'fic', 'poste'], firstWindow: 'c:dossier',
  world: { now: at(2027, 4, 16, 10, 15), pcs: ['PC-FORM01', 'PC-BILL01'], sess: { 'PC-BILL01': 'antoine.renaud' }, near: ['jb.delacourt', 'emilie.garnier', 'antoine.renaud', 'thomas.vidal'], docs: [['Demande-502.txt', DOC[8]], ['Messages.txt', DOC['8b']], ['Convention-de-noms.txt', CONV]] },
  setup(L) { maud(L); yanis(L, endOf(2027, 5, 28)); W.addPerson(L, 'carla.costa', 'Carla', 'Costa', { ou: P.u('Billetterie'), title: 'Guichetière', dept: 'Billetterie', mgr: 'antoine.renaud', pw: 'Carla-seule-le-sait-7' }); Object.assign(U(L, 'paul.rey'), { ou: P.u('Billetterie'), dept: 'Billetterie', mgr: 'antoine.renaud' }); W.addTeam(L, 'Accueil'); for (const s of ['Billetterie', 'Boutique', 'Commerce', 'Compta']) clean(L, s, { read: ['GG-Direction'] }); fsOf(L).shares.Billetterie.acc = [{ p: 'Utilisateurs authentifiés', r: 'Read', t: 'A' }]; file(L, D + 'Billetterie\\Plan-de-salle.txt', 'Plan de salle, match du 24 avril.\n', 'antoine.renaud'); },
  brief: `<p><b>Vendredi 16 avril, 10 h 15.</b> Le centre de formation d’Aurora ouvre lundi. Tu pars d’une demande validée, et tu mènes tout : annuaire, dossiers, essais, trace.</p>${WHERE}<ul><li>Lis <b>Demande-502.txt</b> et <b>Messages.txt</b>.</li><li>Une panne attend à la billetterie : cherche la porte qui bloque.</li><li>Une des demandes n’est pas validée. Tu sais quoi en faire.</li><li>Jean-Baptiste est devant PC-FORM01, Antoine devant PC-BILL01.</li></ul>${TRACE}`,
  objectives: [
    { t: 'L’unité Formation contient emilie.garnier et jb.delacourt, actifs, mot de passe à changer', c: (L) => ['emilie.garnier', 'jb.delacourt'].every((s) => U(L, s) && W.same(U(L, s).ou, 'OU=Formation,' + P.users) && good(L, s)) },
    { t: 'Le compte de Jean-Baptiste s’arrête à la fin du 28 juillet 2027 ; chacun a son responsable', c: (L) => { const j = U(L, 'jb.delacourt'), e = U(L, 'emilie.garnier'); return !!j && !!e && j.exp === endOf(2027, 7, 28) && !e.exp && j.mgr === 'emilie.garnier' && e.mgr === 'gerard.blanc'; } },
    { t: 'La chaîne GG puis DL est en place pour Formation et pour Examens', c: (L) => { const m = (g, s) => { const x = GR(L, g); return x && x.scope === s ? x.m : ['?']; }; return set(m('GG-Formation', 'Global'), ['emilie.garnier']) && set(m('GG-Formateurs', 'Global'), ['jb.delacourt']) && set(m('DL-Formation-M', 'DomainLocal'), ['GG-Formation', 'GG-Formateurs']) && set(m('DL-Formation-L', 'DomainLocal'), ['GG-Direction']) && set(m('DL-Examens-M', 'DomainLocal'), ['GG-Formation']) && set(m('DL-Examens-L', 'DomainLocal'), ['GG-Direction']); } },
    { t: 'Formation et Examens : héritage coupé, seulement leurs groupes DL, Administrateurs et Système', c: (L) => tidy(L, D + 'Formation', ['DL-Formation-M', 'DL-Formation-L']) && tidy(L, D + 'Formation\\Examens', ['DL-Examens-M', 'DL-Examens-L']) },
    { t: 'Le partage Formation cache ce que l’on ne peut pas ouvrir', c: (L) => { const s = W.share(L, H, 'Formation'); return !!s && s.abe && s.acc.some((a) => a.r === 'Change') && !s.acc.some((a) => a.r === 'Full' && a.p !== 'Administrateurs'); } },
    { t: 'Accès réels conformes, et Thomas n’a rien obtenu sans validation', c: (L) => fits(L, 'Formation', '', { 'emilie.garnier': 'M', 'jb.delacourt': 'M', 'gerard.blanc': 'L', 'thomas.vidal': '-' }) && fits(L, 'Formation', 'Examens', { 'emilie.garnier': 'M', 'jb.delacourt': '-', 'gerard.blanc': 'L', 'thomas.vidal': '-' }) },
    { t: 'Jean-Baptiste a écrit dans Formation et s’est vu refuser Examens', c: (L) => chk.tried(L, 'jb.delacourt', 'Formation', 'new|write|add', true) && chk.tried(L, 'jb.delacourt', 'Formation', 'list|read|new|write', false, 'Examens') },
    { t: 'La billetterie enregistre de nouveau : Antoine l’a vérifié', c: (L) => fits(L, 'Billetterie', '', { 'antoine.renaud': 'M', 'carla.costa': 'M', 'paul.rey': 'M', 'gerard.blanc': 'L', 'thomas.vidal': '-' }) && chk.tried(L, 'antoine.renaud', 'Billetterie', 'new|write|add', true) },
    TR,
  ],
  hints: [
    'Découpe : l’unité et les comptes, les deux GG, les quatre DL, les dossiers, le partage, puis la panne. Coche au fur et à mesure.',
    '« Je lis mais je n’enregistre plus », pour toute l’équipe d’un coup : le dossier n’a pas changé, c’est la première porte. <code>Get-SmbShareAccess Billetterie</code>.',
    '<code>jean-baptiste.delacourt</code> compte 23 caractères : la fiche donne la règle. Pour cacher Examens : <code>-FolderEnumerationMode AccessBased</code> à la création du partage, ou la case dans « Partage avancé ». Examens est dans Formation : coupe l’héritage.',
    'Partage : <code>New-SmbShare -Name Formation -Path D:\\Partages\\Formation -ChangeAccess "Utilisateurs authentifiés" -FolderEnumerationMode AccessBased</code>. Panne : <code>Grant-SmbShareAccess Billetterie -AccountName "Utilisateurs authentifiés" -AccessRight Change -Force</code> rend l’écriture à la première porte. Pour essayer Examens avec Jean-Baptiste, qui ne le voit pas, donne le chemin complet : <code>dir \\\\SRV-FICHIERS01\\Formation\\Examens</code>. Thomas : pas de validation écrite, pas d’accès, et une ligne dans le compte rendu.',
  ],
  solutionSteps: ['« Annuaire » : unité Formation, comptes emilie.garnier et jb.delacourt (fin 28/07/2027), responsables.', 'Groupes : GG-Formation, GG-Formateurs, puis les quatre DL avec leurs GG.', '« Serveur de fichiers » : dossiers Formation et Examens, héritage coupé, DL de la fiche ; partage Formation (Utilisateurs authentifiés : Modifier) avec énumération basée sur l’accès.', 'Partage Billetterie : remettre Modifier aux Utilisateurs authentifiés.', '« Postes » : Jean-Baptiste écrit dans Formation ; Antoine enregistre dans Billetterie.', 'Compte rendu, refus de Thomas compris.'],
}, play(8)),
];
W.labs = G.LABS;
})(typeof window !== 'undefined' ? window : globalThis);

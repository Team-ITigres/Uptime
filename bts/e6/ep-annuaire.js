/* Épreuve 3 : annuaire et droits. Commandes vérifiées dans courses/btsdroits (missions 3, 5 et 8). */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e6 = B.e6 || {};
B.e6["ep-annuaire"] = {
  lab: {
    need: ["Un Windows Server 2025 en évaluation, contrôleur du domaine `labo.aurora-sport.fr` (nom court `LABO`), et un poste Windows 11 membre du domaine."],
    start: [
      "Dans l'annuaire : une unité `Aurora`, avec dedans `Utilisateurs` et `Groupes`.",
      "Un groupe global `GG-Direction`, avec un compte d'essai `alice.martel` dedans.",
      "Un dossier `D:\\Partages` sur le serveur. Pas de second disque ? Utilise `C:\\Partages` et adapte les chemins.",
      "Le poste utilise le contrôleur comme serveur DNS. Prends un instantané des deux VM éteintes.",
    ],
    adapt: "Dans un vrai réseau, le partage serait sur un autre serveur que l'annuaire. Un labo à une seule machine suffit pour t'entraîner : dis cette limite au jury avant qu'il te la fasse remarquer.",
  },
  ctx: [
    "Aurora crée une équipe Événements. Deux salariées, Inès Caron et Maud Leroy, commencent lundi. Hugo Petit, stagiaire, les rejoint jusqu'au 30 juin 2027.",
    "Au dernier recrutement, les droits avaient été copiés depuis le compte d'un collègue. La nouvelle personne avait pu ouvrir les fiches de paie. La direction ne veut plus revoir cela.",
  ],
  exist: [
    "Un domaine Active Directory, avec une unité Aurora qui contient Utilisateurs et Groupes.",
    "Un groupe `GG-Direction`, déjà rempli.",
    "Un serveur de fichiers dont les dossiers sont dans `D:\\Partages`.",
    "Des postes Windows 11, membres du domaine.",
  ],
  need: [
    "Un dossier commun `Evenements` : l'équipe et le stagiaire y travaillent.",
    "Dedans, un dossier `Contrats` : seules les deux salariées le modifient. Le stagiaire ne doit pas y entrer, ni le voir.",
    "La direction lit les deux dossiers, sans rien modifier.",
    "Le compte du stagiaire s'arrête tout seul à la fin de sa convention.",
  ],
  limits: [
    "Demande validée par la direction, jointe au ticket. Rien de plus ne doit être ouvert.",
    "Le remplacement d'une salariée doit prendre une minute, sans toucher aux dossiers.",
    "Aucun mot de passe par messagerie.",
  ],
  out: ["La matrice des droits : qui, quel dossier, quel niveau.", "La liste des comptes et des groupes, avec leurs noms.", "Le cahier de tests, refus compris."],
  q1: [
    { id: "annuaire-1", c: "B2.1.a", q: "Montrez votre matrice des droits. Qui l'a validée ?",
      seek: "Une matrice par groupe, et l'idée que l'informatique applique une décision qui vient du métier.",
      weak: "« J'ai mis les droits qui me semblaient logiques. »",
      strong: "« Trois lignes : l'équipe modifie les deux dossiers, le stagiaire modifie Evenements seulement, la direction lit les deux. La demande est signée par la direction : je l'applique et je la garde avec le ticket. Si quelqu'un me demande un droit de plus, je redemande une validation écrite. »" },
    { id: "annuaire-2", c: "B2.1.c", q: "Pourquoi deux niveaux de groupes plutôt que des droits donnés aux personnes ?",
      seek: "La chaîne personne, groupe métier, groupe de droit, dossier, et ce qu'elle fait gagner.",
      weak: "« C'est la bonne pratique de Microsoft. »",
      strong: "« Le groupe `GG` dit qui est la personne : l'équipe Événements. Le groupe `DL` dit ce qu'on peut faire : modifier Contrats. Quand Maud est remplacée, je change un membre d'un groupe et je ne touche à aucun dossier. Et pour un contrôle, la liste des droits d'un dossier tient en quatre lignes lisibles. »" },
    { id: "annuaire-3", c: "B2.1.b", q: "Contrats est dans Evenements. Quel piège y voyez-vous ?",
      seek: "L'héritage des droits, et la façon de le traiter.",
      weak: "« Aucun, je mets des droits différents sur Contrats. »",
      strong: "« Les droits du dossier parent descendent. Si je ne coupe pas l'héritage sur Contrats, le stagiaire y garde l'écriture qu'il a sur Evenements. Je coupe donc l'héritage et je repose seulement les lignes voulues, sans oublier Administrateurs et Système. »" },
    { id: "annuaire-4", c: "B2.1.a", q: "Quelle question de droit pose le compte du stagiaire ?",
      seek: "Le moindre privilège, la fin d'accès, et la trace nominative. Pas de compte partagé.",
      weak: "« On peut lui donner le compte générique stagiaire. »",
      strong: "« Un compte commun empêcherait de savoir qui a fait quoi. Il a donc un compte à son nom, avec une date de fin : l'accès doit s'arrêter même si personne n'y pense. Et il a seulement ce qu'il faut pour sa mission, car des contrats contiennent des données personnelles. »" },
    { id: "annuaire-5", c: "B2.1.f", q: "Changement : Inès doit aussi pouvoir lire les Contrats depuis chez elle. Que faites-vous ?",
      seek: "Tu sépares le droit sur le dossier et le chemin pour y arriver.",
      weak: "« J'ouvre le partage sur internet, avec un bon mot de passe. »",
      strong: "« Son droit sur le dossier ne change pas. Ce qui manque est le chemin : un VPN, avec double authentification, limité au serveur de fichiers. On n'expose jamais le port 445 sur internet. Je le note comme demande séparée, à valider, et je continue la réalisation. »" },
  ],
  steps: [
    [5, "Vérifie le domaine, le poste et le compte d'essai de la direction."],
    [10, "Crée l'unité et les trois comptes, dont la date de fin du stagiaire."],
    [10, "Crée les groupes : deux `GG`, quatre `DL`. Range les membres dans l'ordre de la chaîne."],
    [15, "Crée les dossiers et le partage, puis pose les droits. Coupe l'héritage deux fois."],
    [12, "Teste avec les trois profils, depuis le poste, en ouvrant à chaque fois une nouvelle session."],
    [8, "Écris la fiche : matrice, groupes, procédure d'arrivée et de départ."],
  ],
  ref: [
    { t: "Comptes", code: String.raw`$base = "OU=Aurora,DC=labo,DC=aurora-sport,DC=fr"
New-ADOrganizationalUnit -Name Evenements -Path "OU=Utilisateurs,$base"
$ou = "OU=Evenements,OU=Utilisateurs,$base"
$mdp = Read-Host "Mot de passe provisoire" -AsSecureString
New-ADUser -Name "Inès Caron" -GivenName "Inès" -Surname Caron -SamAccountName ines.caron -Path $ou -AccountPassword $mdp -ChangePasswordAtLogon $true -Enabled $true
New-ADUser -Name "Maud Leroy" -GivenName Maud -Surname Leroy -SamAccountName maud.leroy -Path $ou -AccountPassword $mdp -ChangePasswordAtLogon $true -Enabled $true
New-ADUser -Name "Hugo Petit" -GivenName Hugo -Surname Petit -SamAccountName hugo.petit -Path $ou -AccountPassword $mdp -ChangePasswordAtLogon $true -Enabled $true -AccountExpirationDate 2027-07-01`, note: "La date de fin est le 1er juillet à minuit : le compte marche donc jusqu'à la fin du 30 juin. En vrai, chaque personne a son propre mot de passe provisoire." },
    { t: "Groupes et membres", code: String.raw`$og = "OU=Groupes,$base"
New-ADGroup -Name GG-Evenements -GroupScope Global -Path $og
New-ADGroup -Name GG-Evenements-Stage -GroupScope Global -Path $og
"DL-Evenements-M","DL-Evenements-L","DL-Contrats-M","DL-Contrats-L" | ForEach-Object { New-ADGroup -Name $_ -GroupScope DomainLocal -Path $og }
Add-ADGroupMember GG-Evenements -Members ines.caron, maud.leroy
Add-ADGroupMember GG-Evenements-Stage -Members hugo.petit
Add-ADGroupMember DL-Evenements-M -Members GG-Evenements, GG-Evenements-Stage
Add-ADGroupMember DL-Evenements-L -Members GG-Direction
Add-ADGroupMember DL-Contrats-M -Members GG-Evenements
Add-ADGroupMember DL-Contrats-L -Members GG-Direction` },
    { t: "Dossiers, partage et droits", code: String.raw`New-Item D:\Partages\Evenements\Contrats -ItemType Directory
New-SmbShare -Name Evenements -Path D:\Partages\Evenements -ChangeAccess "Utilisateurs authentifiés" -FolderEnumerationMode AccessBased
icacls D:\Partages\Evenements /inheritance:r /grant "Administrateurs:(OI)(CI)F" "Système:(OI)(CI)F" "DL-Evenements-M:(OI)(CI)M" "DL-Evenements-L:(OI)(CI)RX"
icacls D:\Partages\Evenements\Contrats /inheritance:r /grant "Administrateurs:(OI)(CI)F" "Système:(OI)(CI)F" "DL-Contrats-M:(OI)(CI)M" "DL-Contrats-L:(OI)(CI)RX"
icacls D:\Partages\Evenements\Contrats`, note: "Ces noms sont ceux d'un Windows en français. Sur un Windows en anglais : `Administrators`, `SYSTEM`, `Authenticated Users`. Remplace `SRV-LABO01`, plus bas, par le nom de ton serveur." },
    { t: "Essais sur le poste, dans la session du stagiaire", code: String.raw`whoami /groups
echo "essai" > \\SRV-LABO01\Evenements\essai-hugo.txt
dir \\SRV-LABO01\Evenements
dir \\SRV-LABO01\Evenements\Contrats` },
    { t: "Contrôler l'annuaire", code: String.raw`Get-ADGroupMember DL-Contrats-M -Recursive | Select-Object name
Get-ADUser hugo.petit -Properties AccountExpirationDate, MemberOf` },
  ],
  traps: [
    "Tu ajoutes une personne à un groupe, et rien ne change ? Sa session date d'avant. Ferme-la et rouvre-la.",
    "Deux portes à franchir : le partage, puis le dossier. Le plus strict gagne. Laisse « modifier » au partage et règle finement le dossier.",
    "Le dossier Contrats est caché au stagiaire par `AccessBased`. Pour prouver le refus, il faut taper le chemin complet.",
    "`/inheritance:r` retire tout ce qui était hérité. Si tu oublies Administrateurs dans la même commande, tu te fermes la porte.",
  ],
  tests: [
    ["Session d'Inès : créer un fichier dans Evenements, puis dans Contrats", "Les deux réussissent", "Capture avec `whoami`"],
    ["Session de Hugo : créer un fichier dans Evenements", "Réussi", "Capture"],
    ["Session de Hugo : afficher Evenements, puis ouvrir Contrats par son chemin complet", "Contrats n'apparaît pas, puis « Accès refusé »", "Capture"],
    ["Session d'Alice, direction : ouvrir un contrat, puis essayer de l'enregistrer", "Lecture possible, enregistrement refusé", "Capture"],
    ["Date de fin du compte de Hugo", "01/07/2027 00:00:00", "Sortie de `Get-ADUser`"],
    ["Retirer Maud de GG-Evenements, rouvrir sa session", "Elle n'ouvre plus rien, aucun dossier n'a été modifié", "Capture, puis remise en état"],
  ],
  q2: [
    { id: "annuaire-6", c: "B2.2.e", q: "Prouvez-nous que le stagiaire n'entre pas dans Contrats.",
      seek: "Une démonstration faite avec son compte, pas une lecture des réglages.",
      weak: "« Regardez, il n'est pas dans la liste des droits. »",
      strong: "« J'ouvre sa session. `whoami` montre son nom. Le dossier Contrats n'apparaît pas. Je tape le chemin complet : accès refusé. Puis je crée un fichier dans Evenements, pour prouver que le refus vient bien du droit et non d'une panne du partage. »" },
    { id: "annuaire-7", c: "B2.3.d", q: "Une salariée dit : « Je lis mes fichiers, mais je ne peux plus enregistrer. » Comment cherchez-vous ?",
      seek: "Un diagnostic dans l'ordre : une personne ou toutes, puis partage, groupe, dossier.",
      weak: "« Je lui remets le contrôle total. »",
      strong: "« Est-ce toute l'équipe ou elle seule ? Toute l'équipe : je regarde le partage avec `Get-SmbShareAccess`, puis le disque plein. Elle seule : ses groupes avec `whoami /groups`, et la date d'ouverture de sa session. Je corrige l'endroit fautif, sans ajouter un droit à son nom. »" },
    { id: "annuaire-8", c: "B2.2.d", q: "Que faites-vous du compte de Hugo après le 30 juin ?",
      seek: "La procédure de départ : désactiver, retirer des groupes, ranger, supprimer plus tard, transmettre ses fichiers.",
      weak: "« Je le supprime le jour même. »",
      strong: "« Il expire seul. Le lendemain, je le désactive, je le retire de ses groupes, j'écris la date dans la description et je le range dans l'unité Departs. Ses fichiers vont à sa responsable. Je supprime après le délai fixé par Aurora, 90 jours, car un compte recréé avec le même nom n'a pas le même identifiant. »" },
    { id: "annuaire-9", c: "B2.3.e", q: "Comment vérifiera-t-on, dans un an, que ces droits sont encore justes ?",
      seek: "Un contrôle régulier, avec le responsable métier, et une trace.",
      weak: "« Si personne ne se plaint, c'est bon. »",
      strong: "« Deux fois par an, j'exporte les membres de chaque groupe et je les fais relire par la responsable de l'équipe : elle seule sait qui doit y être. Elle signe, je corrige, je garde la liste. Je cherche aussi les comptes sans connexion depuis 90 jours. »" },
  ],
};
})(typeof window !== 'undefined' ? window : globalThis);

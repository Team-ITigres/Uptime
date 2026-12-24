/* Épreuve 10 : script. Commandes vérifiées dans courses/btsscript (missions 6 et 7) et courses/btsdroits (procédure de départ). */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e6 = B.e6 || {};
B.e6["ep-script"] = {
  lab: {
    need: ["Un Windows Server 2025 en évaluation, contrôleur du domaine `labo.aurora-sport.fr` (nom court `LABO`). Rien d'autre."],
    start: [
      "Dans l'annuaire : une unité `Aurora`, avec `Utilisateurs`, `Groupes` et `Departs`.",
      "Six comptes d'essai dans `Utilisateurs`, chacun membre de deux groupes au moins.",
      "Trois dossiers sur le serveur : `C:\\Scripts`, `C:\\RH` et `C:\\Journaux`.",
      "PowerShell 7 installé, si tu veux suivre le corrigé à la lettre. Prends un instantané : tu relanceras l'épreuve plusieurs fois.",
    ],
    adapt: "Tu es plus à l'aise en Bash ? Le même besoin existe sous Linux, avec des comptes locaux. Mais le corrigé porte sur l'annuaire, car c'est ce que demandent le plus souvent les entreprises.",
  },
  ctx: [
    "Chaque été, Aurora embauche des saisonniers. Les ressources humaines envoient un tableau des départs. Quelqu'un doit alors fermer les comptes, un par un.",
    "Un contrôle vient de trouver onze comptes encore actifs de personnes parties depuis des mois. L'un d'eux a ouvert une session en octobre. Karim veut un traitement automatique, qui laisse une trace.",
  ],
  exist: [
    "Un domaine Active Directory, avec une unité `Departs` prévue mais vide.",
    "Un fichier `departs.csv`, déposé par les ressources humaines : `login;depart`, avec la date au format 2027-08-31.",
    "Une procédure papier : désactiver, retirer des groupes, écrire la date de départ, ranger dans `Departs`, supprimer après 90 jours.",
    "PowerShell et le module Active Directory, sur le serveur.",
  ],
  need: [
    "Chaque matin, les comptes des personnes parties sont traités selon la procédure.",
    "Aucun compte n'est supprimé par le script.",
    "On peut voir à l'avance ce que le script ferait.",
    "On retrouve, pour chaque compte, ce qui a été fait et quand, groupes retirés compris.",
  ],
  limits: [
    "Le script ne doit jamais toucher un compte hors de l'unité Aurora.",
    "Un fichier mal rempli ne doit pas bloquer les autres lignes.",
    "Un collègue débutant doit pouvoir le relire.",
  ],
  out: ["L'algorithme en français, étape par étape.", "Les cas tordus que tu as prévus.", "Le fichier d'essai et le résultat attendu pour chaque ligne."],
  q1: [
    { id: "script-1", c: "B2.1.a", q: "Quelles questions posez-vous aux ressources humaines avant d'écrire une ligne ?",
      seek: "Tu sais qu'un script applique une règle, et que la règle vient du métier.",
      weak: "« Aucune, j'ai le fichier. »",
      strong: "« La date est-elle le dernier jour travaillé ou le premier jour d'absence ? Que faire si quelqu'un est prolongé après l'envoi ? Qui récupère ses fichiers et ses messages ? Le fichier est-il remplacé ou complété chaque matin ? La première question décide d'un signe dans mon script : une personne ne doit pas perdre son accès le matin de son dernier jour. »" },
    { id: "script-2", c: "B2.1.c", q: "Pourquoi un script, et pas la date d'expiration du compte, qui existe déjà ?",
      seek: "Tu connais la fonction existante et tu dis ce qu'elle ne fait pas.",
      weak: "« Je ne savais pas que ça existait. »",
      strong: "« Les deux. La date d'expiration ferme la porte toute seule, même si mon script est en panne : je la conseille dès l'embauche. Mais elle laisse le compte dans ses groupes et à sa place, et elle ne traite pas un départ anticipé. Le script fait le reste de la procédure et garde la trace. »" },
    { id: "script-3", c: "B2.1.b", q: "Quel est le pire que votre script puisse faire ?",
      seek: "L'imagination du risque, puis les garde-fous.",
      weak: "« S'arrêter avec une erreur. »",
      strong: "« Désactiver toute l'entreprise parce qu'un fichier est faux. J'ai quatre garde-fous. Il cherche seulement dans l'unité Aurora. Il désactive au lieu de supprimer. L'essai à blanc est obligatoire avant tout changement. Et je peux ajouter un plafond : plus de vingt départs d'un coup, il s'arrête et prévient. »" },
    { id: "script-4", c: "B2.1.f", q: "Que contient votre fichier d'essai ?",
      seek: "Un jeu d'essai pensé pour faire échouer le script.",
      weak: "« Deux ou trois comptes normaux. »",
      strong: "« Une personne partie hier. Une qui part aujourd'hui. Une qui part dans un mois. Un nom qui n'existe pas. Une date écrite à la française. Une personne déjà traitée. Pour chaque ligne, j'écris avant ce que je dois lire dans le journal. Si le résultat diffère, c'est mon script ou ma compréhension qui est faux. »" },
    { id: "script-5", c: "B2.1.a", q: "Nous modifions la demande : la directrice veut aussi garder les groupes de chaque personne, au cas où elle reviendrait. Comment faites-vous ?",
      seek: "Une adaptation courte, et une réserve de bon sens.",
      weak: "« Je ne retire plus les groupes. »",
      strong: "« Je les retire quand même, sinon le compte garde ses droits. Mais j'écris leur liste dans le journal avant de les retirer. À la réembauche, on peut la relire. Je conseille de ne pas les remettre automatiquement : le poste a peut-être changé, et les droits se redemandent. »" },
  ],
  steps: [
    [5, "Vérifie l'annuaire et crée le fichier d'essai avec ses six cas."],
    [10, "Écris la lecture du fichier et la boucle. Affiche, sans rien modifier."],
    [15, "Ajoute la recherche du compte, les contrôles, puis les quatre actions, avec le mode essai."],
    [10, "Lance l'essai à blanc, compare avec le résultat attendu, corrige."],
    [8, "Lance pour de vrai, vérifie l'annuaire, puis relance : rien ne doit changer."],
    [7, "Planifie la tâche, lance-la à la main, lis son résultat."],
    [5, "Écris le mode d'emploi en dix lignes, avec la façon d'annuler."],
  ],
  ref: [
    { t: "Le fichier d'essai : C:\\RH\\departs.csv", code: `login;depart
lea.simon;2026-08-31
noe.perrin;2099-12-31
personne.inconnue;2026-08-31
zoe.martel;31/08/2026`, note: "Mets des noms de comptes qui existent chez toi. Ajoute une ligne avec la date du jour : ce compte ne doit pas encore être touché." },
    { t: "C:\\Scripts\\Traiter-Departs.ps1", code: String.raw`# Traite les départs : désactive, retire des groupes, date et range le compte. Ne supprime rien.
param(
    [string]$Chemin = 'C:\RH\departs.csv',
    [switch]$Essai
)
$base    = 'OU=Aurora,DC=labo,DC=aurora-sport,DC=fr'
$departs = "OU=Departs,$base"
$journal = 'C:\Journaux\departs.log'

function Write-Journal($texte) {
    $ligne = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') $texte"
    Write-Host $ligne
    if (-not $Essai) { Add-Content -Path $journal -Value $ligne }
}

$liste = Import-Csv -Path $Chemin -Delimiter ';' -ErrorAction Stop

foreach ($p in $liste) {
    try {
        $fin = [datetime]::ParseExact($p.depart, 'yyyy-MM-dd', $null)
        if ($fin -ge (Get-Date).Date) {
            Write-Journal "Pas encore parti : $($p.login)"
            continue
        }

        $compte = Get-ADUser -Filter "SamAccountName -eq '$($p.login)'" -SearchBase $base -Properties MemberOf
        if (-not $compte) {
            Write-Journal "Inconnu dans Aurora : $($p.login)"
            continue
        }
        if ($compte.DistinguishedName -like "*,$departs") {
            Write-Journal "Déjà traité : $($p.login)"
            continue
        }

        $groupes = @($compte.MemberOf)
        Write-Journal "Départ de $($p.login), groupes : $($groupes -join ' | ')"

        Disable-ADAccount -Identity $compte.SamAccountName -WhatIf:$Essai -ErrorAction Stop
        foreach ($g in $groupes) {
            Remove-ADGroupMember -Identity $g -Members $compte.SamAccountName -Confirm:$false -WhatIf:$Essai -ErrorAction Stop
        }
        Set-ADUser -Identity $compte.SamAccountName -Description "Départ le $($p.depart)" -WhatIf:$Essai -ErrorAction Stop
        Move-ADObject -Identity $compte.DistinguishedName -TargetPath $departs -WhatIf:$Essai -ErrorAction Stop

        if (-not $Essai) { Write-Journal "Traité : $($p.login)" }
    } catch {
        Write-Journal "ERREUR pour $($p.login) : $($_.Exception.Message)"
    }
}`, note: "Le rangement dans `Departs` vient en dernier : si une étape échoue, le compte n'est pas marqué comme traité, et le script le reprend le lendemain. Avec Windows PowerShell 5.1, enregistre le fichier en UTF-8 avec BOM, sinon les accents sont abîmés." },
    { t: "Essayer, lancer, vérifier", code: String.raw`cd C:\Scripts
.\Traiter-Departs.ps1 -Essai
.\Traiter-Departs.ps1
.\Traiter-Departs.ps1
Get-ADUser lea.simon -Properties Description, MemberOf | Format-List Enabled, Description, MemberOf, DistinguishedName
Get-Content C:\Journaux\departs.log -Tail 10` },
    { t: "Planifier chaque matin à 6 h 30", code: String.raw`$quoi = New-ScheduledTaskAction -Execute 'pwsh.exe' -Argument '-NoProfile -File C:\Scripts\Traiter-Departs.ps1'
$quand = New-ScheduledTaskTrigger -Daily -At '06:30'
$qui = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest
Register-ScheduledTask -TaskName 'Departs' -Action $quoi -Trigger $quand -Principal $qui
Start-ScheduledTask -TaskName 'Departs'
Get-ScheduledTaskInfo -TaskName 'Departs'`, note: "`SYSTEM` sur un contrôleur de domaine peut tout modifier dans l'annuaire : acceptable dans un labo, pas en production. Là, on prend un compte de service gMSA, qui a seulement les droits utiles sur l'unité Aurora, comme dans {btsscript}. Avec Windows PowerShell, remplace `pwsh.exe` par `powershell.exe`." },
    { t: "Annuler pour une personne", code: String.raw`Get-Content C:\Journaux\departs.log | Select-String lea.simon
Get-ADUser lea.simon | Move-ADObject -TargetPath "OU=Utilisateurs,OU=Aurora,DC=labo,DC=aurora-sport,DC=fr"
Enable-ADAccount lea.simon`, note: "Puis remets les groupes un par un, à partir de la liste du journal, et retire la ligne du fichier." },
  ],
  traps: [
    "Un séparateur mal choisi et tout devient une seule colonne : le fichier des ressources humaines utilise le point-virgule.",
    "Sans `-ErrorAction Stop`, une erreur s'affiche mais `catch` ne la voit pas : le script continue comme si tout allait bien.",
    "`-WhatIf:$Essai` doit être sur chaque commande qui modifie. Une seule oubliée, et l'essai à blanc n'en est plus un.",
    "Une tâche qui affiche 0 a fini sans planter. Cela ne prouve pas qu'elle a bien travaillé : lis le journal.",
  ],
  tests: [
    ["`-Essai` sur le fichier complet", "Les actions sont annoncées, l'annuaire est intact, le journal ne bouge pas", "Sortie, et `Get-ADUser` avant et après"],
    ["Lancement réel : compte parti", "Désactivé, sans groupe, description datée, rangé dans Departs", "Sortie de `Get-ADUser`"],
    ["Lancement réel : départ futur ou du jour", "Compte intact, « Pas encore parti »", "Ligne du journal"],
    ["Lancement réel : nom inconnu, date au mauvais format", "Une ligne claire pour chacun, et les suivants sont traités", "Lignes du journal"],
    ["Second lancement", "« Déjà traité », aucune modification", "Lignes du journal"],
    ["Tâche planifiée lancée à la main", "`LastTaskResult` à 0 et de nouvelles lignes datées", "Les deux sorties"],
  ],
  q2: [
    { id: "script-6", c: "B2.3.b", q: "Expliquez-nous la ligne qui cherche le compte.",
      seek: "Tu lis ton propre code : le filtre, la limite de recherche, la propriété demandée.",
      weak: "« Elle récupère l'utilisateur. »",
      strong: "« Le filtre compare le nom de connexion à celui du fichier. `-SearchBase` limite la recherche à l'unité Aurora : un compte d'administration placé ailleurs ne sera jamais trouvé. `-Properties MemberOf` demande la liste des groupes, qui n'est pas fournie d'office. Si rien ne correspond, la variable est vide et je passe à la personne suivante. »" },
    { id: "script-7", c: "B2.2.e", q: "Relancez votre script. Pourquoi ne se passe-t-il rien ?",
      seek: "Le mot idempotent, ou au moins l'idée, reliée à un usage réel.",
      weak: "« Parce que les comptes n'existent plus. »",
      strong: "« Avant d'agir, il regarde l'état : le compte est déjà dans Departs, donc il l'écrit et passe. On dit que le script est idempotent. C'est indispensable, car il lit chaque matin le même fichier. Sans cela, il réécrirait des dates ou remplirait le journal d'erreurs. »" },
    { id: "script-8", c: "B2.3.a", q: "Avec quel compte la tâche tourne-t-elle, et qu'en pensez-vous ?",
      seek: "Le moindre privilège appliqué à l'automatisation, et une limite reconnue.",
      weak: "« Avec mon compte administrateur, comme ça il n'y a pas de problème de droits. »",
      strong: "« Dans mon labo, SYSTEM, et c'est trop de pouvoir : celui qui modifie mon script devient maître du domaine. En production, un compte de service géré, dont Windows change le mot de passe, avec une délégation sur l'unité Aurora seulement. Et le dossier Scripts ne doit être modifiable que par les administrateurs. »" },
    { id: "script-9", c: "B2.3.c", q: "Un auditeur demande la preuve que le compte de Léa a été fermé à temps. Que lui montrez-vous ?",
      seek: "Une trace exploitable, sa limite et sa durée de conservation.",
      weak: "« Je lui montre que le compte est désactivé. »",
      strong: "« La ligne du journal : date, heure, groupes retirés. La description du compte. Et le fichier reçu des ressources humaines. Je reconnais une limite : le journal est un fichier texte, qu'un administrateur peut modifier. Une copie envoyée au fur et à mesure vers le serveur de journaux vaudrait mieux. »" },
  ],
};
})(typeof window !== 'undefined' ? window : globalThis);

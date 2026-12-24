/* Épreuve 4 : déploiement. Menus de FOG, Sysprep et codes de retour vérifiés dans courses/btsdeploy (missions 3 à 5). */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e6 = B.e6 || {};
B.e6["ep-deploy"] = {
  lab: {
    need: ["Un serveur FOG, un contrôleur de domaine, et une VM vide qui démarre par le réseau. Prévois 100 Go libres et de la patience : une image met du temps à passer."],
    start: [
      "Une image Windows 11 déjà capturée, nommée `WIN11-BASE`. Elle contient l'agent de FOG et a été généralisée avec Sysprep.",
      "Le DHCP du labo annonce le serveur FOG : option 66 pour le serveur, option 67 pour le fichier `snponly.efi`.",
      "Une VM vide, avec démarrage UEFI, carte réseau en premier. FOG demande en général de couper Secure Boot : lis la documentation de ta version.",
      "Un petit logiciel au format MSI. Le corrigé prend 7-Zip, libre et gratuit, renommé `7z-x64.msi`.",
      "Fais tout cela la veille : la capture d'image ne tient pas dans l'heure.",
    ],
    adapt: "Machine trop petite pour FOG ? Fais l'épreuve sans l'image : installation silencieuse, déploiement du logiciel par script sur un poste du domaine, puis procédure. Le raisonnement reste le même.",
  },
  ctx: [
    "La mairie confie à Aurora l'accueil du gymnase municipal. Trois postes neufs arrivent mercredi. Ils serviront à inscrire les adhérents.",
    "Les derniers postes avaient été installés un par un. Résultat : trois versions différentes du même logiciel, et un poste sans antivirus. Karim veut des postes identiques.",
  ],
  exist: [
    "Un serveur de déploiement FOG, avec une image `WIN11-BASE` à jour.",
    "Un domaine Active Directory. Une unité est prévue pour les postes du gymnase.",
    "Quarante postes déjà en service, connus du serveur FOG.",
    "Un logiciel fourni au format MSI.",
  ],
  need: [
    "Trois postes identiques, nommés `AUR-GYM-01` à `03`, membres du domaine.",
    "Le logiciel présent dès la première ouverture de session.",
    "Un seul poste livré d'abord, essayé une journée, avant les deux autres.",
    "Une procédure qu'un collègue pourra suivre pour le quatrième poste.",
  ],
  limits: [
    "Aucun des quarante postes en service ne doit être touché.",
    "Une installation ne doit demander aucun clic sur le poste.",
    "Les licences Windows : vérifie ce que la copie d'image permet.",
  ],
  out: ["Ton ordre de travail et le poste pilote.", "Les critères qui diront si le pilote est réussi.", "Les risques, et comment tu évites d'effacer un mauvais poste."],
  q1: [
    { id: "deploy-1", c: "B2.1.a", q: "Combien de temps faut-il pour que le déploiement automatique soit rentable avec trois postes ?",
      seek: "Un vrai calcul, même rapide, et l'argument de la qualité à côté du temps.",
      weak: "« L'automatisation est toujours plus rapide. »",
      strong: "« À la main, je compte trois heures par poste, donc neuf heures. L'image existe déjà : il me reste une heure de préparation et quarante minutes d'attente. Mais le vrai gain est ailleurs : les postes seront identiques, et le quatrième coûtera dix minutes. Si l'image n'existait pas, trois postes ne suffiraient pas à la justifier. »" },
    { id: "deploy-2", c: "B2.1.b", q: "Quel est le pire accident possible, et comment l'empêchez-vous ?",
      seek: "Déployer une image efface le disque : la bonne cible est la première sécurité.",
      weak: "« Que l'image soit corrompue. »",
      strong: "« Envoyer l'image sur un poste en service : son disque est effacé. Je travaille avec un seul hôte à la fois, enregistré par son adresse MAC, que je relis à voix haute. Je n'utilise jamais un groupe qui contient des postes en service. Et je lance d'abord la tâche sur le pilote. »" },
    { id: "deploy-3", c: "B2.1.c", q: "Pourquoi ne pas mettre le logiciel directement dans l'image ?",
      seek: "Ce qui change vite reste hors de l'image.",
      weak: "« Ça marcherait aussi, c'est pareil. »",
      strong: "« Une image se refait deux ou trois fois par an, un logiciel peut changer chaque mois. Dedans, chaque mise à jour m'obligerait à recapturer. Dehors, je change un paquet et je peux aussi mettre à jour les postes déjà livrés. Dans l'image, je garde Windows, ses mises à jour et l'agent. »" },
    { id: "deploy-4", c: "B2.1.f", q: "Quels critères décideront que le pilote est réussi ?",
      seek: "Des critères mesurables, écrits avant, vérifiés par la personne qui utilisera le poste.",
      weak: "« Si l'accueil est content. »",
      strong: "« Quatre critères : la session s'ouvre en moins d'une minute, le logiciel s'ouvre sans message, dix inscriptions sont saisies sans erreur, et l'impression sort sur la bonne imprimante. L'agente d'accueil fait les essais, pas moi. Un critère raté bloque les deux autres postes. »" },
    { id: "deploy-5", c: "B2.1.b", q: "Et si le gymnase n'a qu'une liaison lente avec le siège ?",
      seek: "Tu adaptes la démarche au réseau, sans abandonner l'objectif.",
      weak: "« On attendra plus longtemps. »",
      strong: "« Une image de vingt gigaoctets sur une liaison lente bloquerait le gymnase. Je prépare les trois postes au siège, puis je les transporte. Ensuite, seuls les petits paquets de mise à jour passent par la liaison, la nuit. C'est à écrire dans la procédure : le lieu de préparation fait partie du choix. »" },
  ],
  steps: [
    [5, "Vérifie le serveur, l'image et l'accès au fichier MSI. Note l'adresse MAC du poste pilote."],
    [10, "Essaie l'installation silencieuse à la main sur une machine de test. Lis le code de retour."],
    [10, "Crée le snapin, puis l'hôte `AUR-GYM-01` : image, domaine, unité, snapin associé."],
    [20, "Lance la tâche de déploiement. Pendant l'attente, écris la procédure et le retour arrière."],
    [10, "Contrôle le poste : nom, domaine, logiciel, session d'une personne du domaine."],
    [5, "Remplis la fiche du pilote et décide : on continue, ou on corrige."],
  ],
  ref: [
    { t: "Essai silencieux, dans une invite de commandes ouverte en administrateur", code: String.raw`start /wait msiexec /i \\srv-deploy\sources\7z-x64.msi /qn /norestart
echo %errorlevel%`, note: "0 : réussi. 3010 : réussi, il faut redémarrer. 1641 : réussi, le redémarrage est lancé. Tout autre nombre est un échec : cherche-le avant d'aller plus loin." },
    { t: "Rappel : généraliser la machine modèle, la veille", code: String.raw`manage-bde -status C:
C:\Windows\System32\Sysprep\sysprep.exe /generalize /oobe /shutdown`, note: "Si le disque est chiffré, `manage-bde -off C:` d'abord. Après Sysprep, ne rallume pas la machine avant la capture." },
    { t: "Serveur FOG", list: [
      "« Snapins », « Créer un nouveau snapin » : nom `Installer 7-Zip`, modèle MSI, fichier `7z-x64.msi`, arguments `/qn /norestart`.",
      "« Hôtes », « Créer une nouvelle machine » : nom `AUR-GYM-01`, adresse MAC du pilote, image `WIN11-BASE`.",
      "Fiche de l'hôte, partie domaine : domaine `labo.aurora-sport.fr`, unité des postes du gymnase, compte qui a seulement le droit de joindre des postes.",
      "Fiche de l'hôte, « Snapins » : associe `Installer 7-Zip`.",
      "Fiche de l'hôte, « Tâches » : « Déployer ». Relis le nom et l'adresse MAC avant de confirmer.",
      "Démarre la VM par le réseau et suis la tâche jusqu'à « Terminée ».",
    ] },
    { t: "Contrôler le poste, en PowerShell", code: String.raw`hostname
(Get-CimInstance Win32_ComputerSystem).Domain
Test-ComputerSecureChannel
Test-Path "C:\Program Files\7-Zip\7zFM.exe"`, note: "`Test-ComputerSecureChannel` répond `True` si le poste et le domaine se font confiance. Lance-le en administrateur, dans Windows PowerShell 5.1." },
    { t: "Procédure, plan attendu", list: [
      "Avant : adresse MAC, nom du poste, unité, sauvegarde des données si le poste a déjà servi.",
      "Pendant : hôte, image, snapins, tâche. Une capture d'écran par étape.",
      "Après : les quatre contrôles, puis la signature de l'accueil.",
      "Retour arrière : relancer l'image, ou remettre l'ancien poste, gardé une semaine.",
    ] },
  ],
  traps: [
    "Le poste ne trouve pas le serveur au démarrage ? Vérifie les options 66 et 67 du DHCP, puis l'ordre de démarrage. Un fichier prévu pour l'ancien BIOS ne démarre pas en UEFI.",
    "Le poste a l'image mais pas le bon nom : l'agent n'est pas dans l'image, ou l'horloge du poste est fausse et le domaine le refuse.",
    "Code 1603 : l'installation a échoué. Relance-la avec `/l*v C:\\Windows\\Temp\\7zip.log` et lis la fin du journal.",
    "Licences : copier sa propre image de Windows suppose un support obtenu par un contrat de licences en volume, même édition et même version. Dis-le au jury.",
    "Ne mets jamais le compte Administrateur du domaine dans l'outil de déploiement. Un compte limité à la jonction suffit.",
  ],
  tests: [
    ["Installation silencieuse à la main", "Code 0 ou 3010, aucun écran", "Capture de `echo %errorlevel%`"],
    ["Liste des tâches de FOG avant de lancer", "Une seule cible, `AUR-GYM-01`", "Capture"],
    ["Nom et domaine du pilote", "`AUR-GYM-01`, `labo.aurora-sport.fr`", "Capture des commandes"],
    ["Session d'une personne du domaine, ouverture du logiciel", "Le logiciel s'ouvre sans message", "Capture"],
    ["Un autre poste connu du serveur", "Il n'a rien reçu", "Historique des tâches de cet hôte"],
    ["La procédure, suivie par une autre personne", "Elle va au bout sans poser de question", "Ses remarques, datées"],
  ],
  q2: [
    { id: "deploy-6", c: "B2.2.f", q: "Racontez ce qui se passe entre l'appui sur le bouton et le bureau de Windows.",
      seek: "La chaîne complète : PXE, DHCP, petit programme, image, agent.",
      weak: "« FOG installe Windows par le réseau. »",
      strong: "« La carte réseau demande une adresse. Le DHCP la donne, avec le nom du serveur et du fichier à charger. Le poste télécharge ce petit programme, qui demande à FOG s'il y a une tâche pour son adresse MAC. Il y en a une : l'image est écrite sur le disque. Au premier démarrage, Windows se crée une identité, puis l'agent donne le nom, joint le domaine et installe le logiciel. »" },
    { id: "deploy-7", c: "B2.2.f", q: "À quoi sert Sysprep, et que se passe-t-il sans lui ?",
      seek: "L'identité unique du poste, et l'usage prévu par l'éditeur.",
      weak: "« À nettoyer Windows pour gagner de la place. »",
      strong: "« Il retire ce qui est unique : le nom, l'identifiant de sécurité, certains réglages de matériel. Sans lui, toutes les copies auraient la même identité. Microsoft ne prend en charge la copie d'une installation que si elle a été généralisée. Et le poste ne se présenterait pas comme neuf au premier démarrage. »" },
    { id: "deploy-8", c: "B2.3.b", q: "Comment mettrez-vous ce logiciel à jour sur les quarante autres postes ?",
      seek: "La même méthode par vagues, avec un pilote et un retrait possible.",
      weak: "« J'envoie le snapin à tous les postes vendredi soir. »",
      strong: "« Trois postes pilotes pendant quelques jours, puis dix, puis le reste. Je prépare aussi le paquet de retrait et je l'essaie. Je suis les codes de retour : un poste éteint n'est pas un poste en échec. Et jamais un vendredi soir, car personne ne serait là pour voir le problème. »" },
    { id: "deploy-9", c: "B2.2.d", q: "Un technicien suit votre procédure et bloque à l'étape 4. Que vous dit cela ?",
      seek: "Tu te remets en cause : la procédure est l'objet testé.",
      weak: "« Il ne l'a pas lue correctement. »",
      strong: "« Que la procédure a un trou. Je lui demande ce qu'il a compris et ce qu'il voyait à l'écran, je corrige avec ses mots, et je fais repasser une autre personne depuis le début. Je change le numéro de version et la date, pour que personne ne garde l'ancienne. »" },
  ],
};
})(typeof window !== 'undefined' ? window : globalThis);

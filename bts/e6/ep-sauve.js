/* Épreuve 5 : sauvegarde. Outils vérifiés dans courses/btssauve (missions 3, 5 et 7), btssrvlin (mariadb-dump) et btsscript (cron, journaux). */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e6 = B.e6 || {};
B.e6["ep-sauve"] = {
  lab: {
    need: ["Deux Debian 13 sans bureau graphique : `srv-docs`, qui produit les données, et `srv-sauve`, qui les garde. Deux disques virtuels différents, si possible sur deux disques réels."],
    start: [
      "`srv-docs`, `10.10.10.12` : un dossier `/srv/partages` avec quelques dizaines de fichiers inventés, et une base MariaDB nommée `materiel` avec deux tables.",
      "`srv-sauve`, `10.10.10.20` : un dossier `/sauvegardes/srv-docs` et un compte ordinaire `sauvegarde`, propriétaire de ce dossier.",
      "SSH installé sur les deux. `rsync` installé sur les deux.",
      "Aucune sauvegarde en place. Prends un instantané des deux VM.",
    ],
    adapt: "Tu sauvegardes déjà tes VM avec Proxmox ? Garde-le, c'est un bon second niveau. Mais l'épreuve te demande de retrouver un fichier ou une base sans remonter toute une machine.",
  },
  ctx: [
    "La billetterie d'Aurora range ses contrats et ses plans de salle sur un petit serveur. L'application de prêt de matériel y a aussi sa base de données.",
    "Mardi, une salariée a écrasé un contrat signé. La dernière copie datait de onze jours, sur une clé USB dans un tiroir. Karim veut que cela n'arrive plus.",
  ],
  exist: [
    "Un serveur Debian 13, `srv-docs` : des partages dans `/srv/partages`, une base MariaDB `materiel`.",
    "Un second serveur Debian, `srv-sauve`, dans une autre pièce, avec 500 Go libres.",
    "Environ 40 Go de fichiers et une base de 300 Mo.",
    "Personne ne travaille entre 22 heures et 6 heures.",
  ],
  need: [
    "Ne jamais perdre plus d'une journée de travail.",
    "Retrouver un fichier effacé en moins de deux heures.",
    "Remonter à deux semaines en arrière.",
    "Être prévenu si une sauvegarde échoue, ou au moins pouvoir le voir d'un coup d'œil.",
  ],
  limits: [
    "Aucune licence à acheter.",
    "La copie doit survivre à un vol ou à une panne de `srv-docs`.",
    "Les contrats contiennent des noms et des signatures : une copie est aussi sensible que l'original.",
    "Une sauvegarde n'est acceptée que si une restauration a été montrée.",
  ],
  out: ["Les objectifs chiffrés : perte acceptée, durée de reprise acceptée.", "Ce qui est sauvegardé, quand, où, combien de temps.", "Le déroulé de l'essai de restauration."],
  q1: [
    { id: "sauve-1", c: "B2.1.a", q: "Traduisez la demande en deux chiffres. Que veulent dire RPO et RTO ici ?",
      seek: "Les deux notions, tirées du texte, expliquées sans jargon.",
      weak: "« RPO et RTO, c'est la durée de la sauvegarde. »",
      strong: "« RPO, la perte acceptée : 24 heures. Une copie par nuit suffit donc. RTO, l'attente acceptée : 2 heures. Cela m'oblige à garder une copie proche et une procédure essayée. Si Karim me disait une heure de perte au plus, mon choix changerait complètement. »" },
    { id: "sauve-2", c: "B2.1.d", q: "Où mettez-vous les copies, et contre quoi chacune protège-t-elle ?",
      seek: "La règle 3-2-1, appliquée honnêtement, avec ce qui manque.",
      weak: "« Sur srv-sauve, c'est suffisant. »",
      strong: "« Trois exemplaires : les données, la copie locale pour aller vite, la copie sur srv-sauve pour la panne ou le vol du premier serveur. Mais les deux serveurs sont dans le même bâtiment et reliés au réseau : un incendie ou un rançongiciel prendrait tout. Il manque une copie hors ligne et hors du site. Je la propose : un disque chaque semaine, rangé ailleurs. »" },
    { id: "sauve-3", c: "B2.1.b", q: "Pourquoi ne pas copier directement les fichiers de la base de données ?",
      seek: "La cohérence : une base vit pendant qu'on la copie.",
      weak: "« Parce qu'ils sont trop gros. »",
      strong: "« La base écrit pendant la copie. J'aurais le début d'un fichier de 2 heures et la fin de 2 h 03 : le résultat peut être inutilisable. `mariadb-dump --single-transaction` prend une photo cohérente des tables InnoDB, sans bloquer l'application. Je pourrais aussi arrêter la base, mais c'est une coupure inutile. »" },
    { id: "sauve-4", c: "B2.1.f", q: "Comment prouverez-vous que votre sauvegarde est bonne ?",
      seek: "Une restauration réelle, chronométrée et comparée. Une empreinte ne suffit pas.",
      weak: "« Le script affiche terminé et le fichier existe. »",
      strong: "« Trois preuves. L'empreinte recalculée sur srv-sauve montre que la copie est identique. Je restaure dans un dossier à part et je compare avec l'original. Je recharge la base sous un autre nom et je compte les lignes. Je note l'heure de début et de fin : c'est ce chiffre que je compare aux deux heures. »" },
    { id: "sauve-5", c: "B2.1.d", q: "Nous précisons : la billetterie ouvre désormais la nuit, les soirs de concert. Que devient votre plan ?",
      seek: "Tu vérifies l'effet sur la fenêtre de sauvegarde, sans tout refaire.",
      weak: "« Je décale d'une heure. »",
      strong: "« Ma méthode ne coupe rien, donc l'heure n'est pas bloquante. Il reste la lenteur : la compression occupe le processeur et le disque. Je mesure la durée, puis je lance le travail avec une priorité basse, `nice` et `ionice`, ou je le décale au matin ces soirs-là. Et je redemande si 24 heures de perte restent acceptables un soir de concert. »" },
  ],
  steps: [
    [5, "Vérifie les deux machines, la place libre et l'accès SSH."],
    [8, "Crée la clé dédiée à la sauvegarde et dépose-la sur `srv-sauve`."],
    [15, "Écris le script, contrôle-le avec `bash -n`, lance-le à la main."],
    [5, "Vérifie la copie et son empreinte sur `srv-sauve`. Lis le journal."],
    [5, "Provoque une erreur et vérifie qu'elle est notée."],
    [15, "Restaure un fichier et la base à partir de `srv-sauve`, dans un endroit à part. Chronomètre."],
    [7, "Planifie, relis la planification, écris la procédure de restauration."],
  ],
  ref: [
    { t: "srv-docs : une clé réservée à la sauvegarde", code: `sudo -i
ssh-keygen -t ed25519 -f /root/.ssh/id_sauvegarde -N ""
ssh-copy-id -i /root/.ssh/id_sauvegarde.pub sauvegarde@10.10.10.20
ssh -i /root/.ssh/id_sauvegarde sauvegarde@10.10.10.20 "ls -ld /sauvegardes/srv-docs"`, note: "La clé n'a pas de phrase de passe, car personne n'est là la nuit pour la taper. Elle ouvre donc un compte ordinaire, qui ne possède que ce dossier. Dis-le au jury." },
    { t: "/usr/local/sbin/sauve-docs.sh", code: String.raw`#!/bin/bash
# Sauvegarde chaque nuit les partages et la base, puis copie sur srv-sauve
set -euo pipefail
umask 077

jour=$(date +%F)
dossier=/var/sauvegardes
journal=/var/log/sauve-docs.log
cle=/root/.ssh/id_sauvegarde
distant=sauvegarde@10.10.10.20
cible=/sauvegardes/srv-docs

note() { echo "$(date '+%F %T') $1" >> "$journal"; }
trap 'note "ERREUR a la ligne $LINENO"' ERR

mkdir -p "$dossier"
cd "$dossier"

mariadb-dump --single-transaction materiel > "materiel-$jour.sql"
tar -czf "partages-$jour.tar.gz" -C /srv partages
sha256sum "materiel-$jour.sql" "partages-$jour.tar.gz" > "empreintes-$jour.sha256"

rsync -a -e "ssh -i $cle" "materiel-$jour.sql" "partages-$jour.tar.gz" "empreintes-$jour.sha256" "$distant:$cible/"
ssh -i "$cle" "$distant" "cd $cible && sha256sum -c --quiet empreintes-$jour.sha256"

find "$dossier" -type f -mtime +14 -delete
note "OK : sauvegarde du $jour copiee et verifiee"`, note: "`set -euo pipefail` arrête le script à la première erreur. Sans cela, il pourrait effacer les anciennes copies alors que la nouvelle a échoué. Le ménage vient en dernier pour la même raison." },
    { t: "Essayer, puis planifier", code: `bash -n /usr/local/sbin/sauve-docs.sh
chmod 700 /usr/local/sbin/sauve-docs.sh
/usr/local/sbin/sauve-docs.sh
cat /var/log/sauve-docs.log
crontab -e`, note: "Ligne à ajouter dans la table de root : `15 2 * * * /usr/local/sbin/sauve-docs.sh`. Relis avec `crontab -l`." },
    { t: "srv-sauve, compte sauvegarde : le ménage des vieilles copies", code: `crontab -e
# ligne à ajouter :
30 4 * * * find /sauvegardes/srv-docs -type f -mtime +14 -delete` },
    { t: "Restaurer, sur srv-docs, dans un endroit à part", code: `mkdir -p /root/essai && cd /root/essai
rsync -a -e "ssh -i /root/.ssh/id_sauvegarde" sauvegarde@10.10.10.20:/sauvegardes/srv-docs/ .
sha256sum -c empreintes-$(date +%F).sha256
tar -xzf partages-$(date +%F).tar.gz
diff -r /srv/partages /root/essai/partages && echo "Fichiers identiques"
mariadb -e "CREATE DATABASE materiel_essai"
mariadb materiel_essai < materiel-$(date +%F).sql
mariadb -e "SELECT COUNT(*) FROM materiel.objets; SELECT COUNT(*) FROM materiel_essai.objets"
mariadb -e "DROP DATABASE materiel_essai"`, note: "Remplace `objets` par le nom d'une de tes tables. On restaure toujours à côté, jamais par-dessus l'original." },
  ],
  traps: [
    "Tu sauvegardes, tu ne restaures pas : le jury te demandera la preuve. Garde quinze minutes pour cela, quoi qu'il arrive.",
    "Une clé acceptée à la main et refusée la nuit : cron tourne avec le compte dont tu modifies la table. Mets la tâche dans celle de root.",
    "Une copie faite sur le même disque ne protège que de l'erreur humaine.",
    "Le script peut écrire sur `srv-sauve`, donc un pirate installé sur `srv-docs` pourrait y effacer les copies. Seule une copie hors ligne ou immuable répond à ce risque.",
  ],
  tests: [
    ["Lancer le script à la main", "Trois fichiers sur chaque serveur, une ligne « OK » dans le journal", "`ls -l` des deux côtés et le journal"],
    ["Vérifier l'empreinte sur `srv-sauve`", "« Réussi » (ou « OK ») pour les deux fichiers", "Sortie de `sha256sum -c`"],
    ["Éteindre `srv-sauve`, relancer le script", "Le journal contient « ERREUR » et aucune ancienne copie n'a disparu", "Extrait du journal"],
    ["Effacer un fichier d'essai, le restaurer", "Contenu identique, durée notée", "`diff` sans différence, heures de début et de fin"],
    ["Recharger la base sous un autre nom", "Même nombre de lignes dans chaque table", "Les deux comptes"],
    ["Attendre la nuit, ou avancer la planification de cinq minutes", "Une nouvelle ligne datée, sans toi", "Le journal"],
  ],
  q2: [
    { id: "sauve-6", c: "B2.2.b", q: "Faites la recette devant nous : je viens d'effacer un contrat.",
      seek: "Un geste calme et sûr : bonne date, dossier à part, contrôle, puis remise en place.",
      weak: "« Je décompresse l'archive dans le dossier des partages. »",
      strong: "« Je demande quel fichier et quand il était encore bon. Je prends la copie de cette date, je la décompresse à part, j'extrais ce seul fichier. Je l'ouvre pour vérifier. Je le remets avec ses droits et je préviens la personne. Je n'écrase rien d'autre : les collègues ont travaillé depuis. »" },
    { id: "sauve-7", c: "B2.3.b", q: "À quoi servent `set -euo pipefail` et `trap` dans votre script ?",
      seek: "Tu comprends chaque ligne que tu présentes, même celles que tu as apprises ailleurs.",
      weak: "« C'est ce qu'on met toujours en haut. »",
      strong: "« `-e` arrête au premier échec, `-u` refuse une variable oubliée, `pipefail` voit une erreur au milieu d'un enchaînement. `trap ... ERR` écrit la ligne fautive dans le journal. Ensemble, ils évitent le pire : effacer les vieilles copies alors que la nouvelle est ratée. »" },
    { id: "sauve-8", c: "B2.3.c", q: "Votre sauvegarde échoue depuis cinq nuits. Qui le sait ?",
      seek: "Un journal que personne ne lit n'est pas une alerte.",
      weak: "« C'est écrit dans le journal. »",
      strong: "« Aujourd'hui, personne, et c'est ma première amélioration. La supervision peut contrôler l'âge de la dernière copie : plus de 26 heures, une alerte part. Je préfère ce contrôle à un courriel d'échec, car il voit aussi le cas où le script ne s'est pas lancé du tout. »" },
    { id: "sauve-9", c: "B2.3.e", q: "Vos archives sont complètes chaque nuit. Est-ce tenable avec dix fois plus de données ?",
      seek: "Un calcul, puis une évolution : incrémentielle, déduplication, ou outil dédié.",
      weak: "« On achètera un disque plus gros. »",
      strong: "« 40 Go fois 14 nuits, soit 560 Go au pire : c'est déjà plus que les 500 Go libres si rien ne se compresse. Avec dix fois plus, non. Je passerais à une complète par semaine et des incrémentielles, avec un défaut : la restauration rejoue une chaîne. Ou à un outil qui ne garde qu'une fois chaque bloc identique. »" },
  ],
};
})(typeof window !== 'undefined' ? window : globalThis);

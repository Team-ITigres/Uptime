/* Épreuve 9 : pare-feu et DMZ. Menus d'OPNsense et règles nftables vérifiés dans courses/btsparefeu (missions 2, 4 et 5). */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e6 = B.e6 || {};
B.e6["ep-dmz"] = {
  lab: {
    need: ["Ton pare-feu OPNsense avec une troisième carte réseau encore libre, une Debian 13 avec un site en HTTPS, une autre avec MariaDB, et un poste côté extérieur."],
    start: [
      "OPNsense : interne `10.10.10.1/24`, extérieur relié au réseau de ta maison. La troisième carte n'est pas assignée.",
      "`web01` en `10.10.10.40`, donc au milieu du réseau interne : un site en HTTPS, même avec un certificat fait par toi.",
      "`bdd01` en `10.10.10.11` : MariaDB, une base `materiel`, un compte `materiel` autorisé depuis `10.10.10.40`.",
      "Un transfert de port existe déjà : WAN 443 vers `10.10.10.40`. Vérifie que le site s'ouvre depuis le réseau de la maison.",
      "Instantané des deux VM. Sur l'interface WAN, retire le blocage des réseaux privés, seulement dans le labo.",
    ],
    adapt: "Le site n'a pas besoin d'être beau : une page qui lit une ligne de la base suffit. Si tu ne sais pas la faire, teste la base depuis `web01` avec la commande `mariadb`.",
  },
  ctx: [
    "Le site de prêt de matériel d'Aurora est ouvert aux clubs depuis internet. Il avait été installé vite, au milieu des machines internes.",
    "Un audit vient de tomber : « Un pirate qui prend ce serveur atteint les postes, l'annuaire et les sauvegardes en une étape. » Karim veut que ce soit corrigé avant l'ouverture de la saison.",
  ],
  exist: [
    "Un pare-feu OPNsense, avec un réseau interne 10.10.10.0/24 et une carte réseau libre.",
    "`web01`, en 10.10.10.40, ouvert à internet sur le port 443.",
    "`bdd01`, en 10.10.10.11, qui contient les prêts et les coordonnées des clubs.",
    "Aucun journal n'est gardé des accès refusés.",
  ],
  need: [
    "Le serveur web dans une zone séparée, 10.10.20.0/24.",
    "Internet ne voit que le site, en HTTPS.",
    "Le serveur web lit sa base, et ne joint rien d'autre à l'intérieur.",
    "Les tentatives refusées laissent une trace.",
  ],
  limits: [
    "Coupure du site de quinze minutes au plus, annoncée aux clubs.",
    "Le serveur web doit continuer à recevoir ses mises à jour.",
    "L'équipe doit toujours pouvoir l'administrer depuis le réseau interne.",
  ],
  out: ["Le tableau des flux : de, vers, port, pourquoi.", "Le schéma avant et après.", "L'ordre de bascule et le retour arrière."],
  q1: [
    { id: "dmz-1", c: "B2.1.a", q: "Expliquez l'audit à une directrice qui n'y connaît rien.",
      seek: "Une image juste, un risque concret, pas de jargon.",
      weak: "« Il faut une DMZ parce que le serveur est exposé. »",
      strong: "« Aujourd'hui, le guichet est installé dans la réserve. Quelqu'un qui force le guichet se retrouve au milieu des cartons. Nous allons mettre le guichet dans une pièce à part, avec une seule petite trappe vers la réserve. S'il est forcé, le reste est derrière une autre porte. »" },
    { id: "dmz-2", c: "B2.1.b", q: "Le serveur web change d'adresse. Qu'est-ce qui casse ?",
      seek: "Une liste d'impacts pensée avant, base de données comprise.",
      weak: "« Rien, le pare-feu s'occupe de tout. »",
      strong: "« Le transfert de port vise l'ancienne adresse. Le compte de la base est autorisé seulement depuis 10.10.10.40. Le nom interne du site pointe vers l'ancienne adresse. La supervision et la sauvegarde aussi. Je fais cette liste avant, et chaque ligne devient une étape et un test. »" },
    { id: "dmz-3", c: "B2.1.c", q: "Pourquoi laisser la base à l'intérieur, et pas dans la DMZ avec le site ?",
      seek: "Protéger la donnée, pas seulement la machine.",
      weak: "« Parce que la base est déjà installée là. »",
      strong: "« La valeur est dans la base : les coordonnées des clubs. Si je la mets avec le site, celui qui prend le site a la base à côté. À l'intérieur, il ne reste qu'un port ouvert, depuis une seule machine, avec un compte limité. Le risque n'est pas nul : ce que le site peut lire, un pirate installé dessus peut le lire aussi. »" },
    { id: "dmz-4", c: "B2.1.f", q: "Quels tests prouvent que l'audit est traité ?",
      seek: "Le point de vue du pirate : des essais depuis le serveur web lui-même.",
      weak: "« Le site s'ouvre depuis l'extérieur. »",
      strong: "« Je me place sur web01, comme si je l'avais pris. Un poste : refusé. L'annuaire : refusé. La page du pare-feu : refusée. La base sur 3306 : ouverte, et sur 22 : refusée. Ensuite depuis l'extérieur : 443 ouvert, 22 et 3306 refusés. Et je retrouve chaque refus dans le journal. »" },
    { id: "dmz-5", c: "B2.1.b", q: "Nous ajoutons une contrainte : quinze minutes, c'est trop. Le site ne peut pas s'arrêter plus de deux minutes. Que changez-vous ?",
      seek: "Préparer à côté, basculer vite, garder l'ancien prêt.",
      weak: "« Je vais travailler plus vite. »",
      strong: "« Je ne déplace plus, je double. Je copie web01 dans la DMZ sous une nouvelle adresse, je règle et je teste tout pendant que l'ancien sert. La bascule se réduit à changer la cible du transfert de port : quelques secondes. L'ancien reste éteint mais prêt pendant une semaine, puis je le supprime. »" },
  ],
  steps: [
    [5, "Vérifie que tout marche avant. Sauvegarde la configuration du pare-feu et la base."],
    [8, "Crée l'interface DMZ. Prépare les alias et les règles : elles ne gênent personne tant que la zone est vide."],
    [10, "Déplace `web01` : carte réseau, adresse, passerelle, serveur de noms."],
    [5, "Autorise la nouvelle adresse dans la base. Modifie la cible du transfert de port."],
    [10, "Teste les flux autorisés, puis les refus, depuis `web01` et depuis l'extérieur."],
    [12, "Pose le filtrage sur `web01` lui-même. Repasse les tests."],
    [10, "Lis le journal, sauvegarde la configuration finale, mets à jour schéma et tableau des flux."],
  ],
  ref: [
    { t: "OPNsense : la zone", list: [
      "Diagnostics / Sauvegarde et restauration : télécharge la configuration de départ.",
      "Interfaces / Assignations : ajoute la carte libre. Active-la, nomme-la `DMZ`, IPv4 statique `10.10.20.1/24`, enregistre, applique.",
      "Pare-feu / Alias : `RESEAUX_INTERNES`, type Réseau(x), avec `10.0.0.0/8`, `172.16.0.0/12` et `192.168.0.0/16`. Puis `PORTS_WEB`, type Port(s), avec 80 et 443.",
    ], note: "Dans ton labo, le réseau de ta maison fait partie de `192.168.0.0/16`. Il joue internet : c'est la raison pour laquelle `web01` ne pourra pas joindre ta box directement. Les vrais sites passent quand même." },
    { t: "OPNsense : règles de l'onglet DMZ, dans cet ordre", list: [
      "Autoriser TCP/UDP, de DMZ subnets vers DMZ address, port 53 : les noms.",
      "Autoriser TCP, de 10.10.20.40 vers 10.10.10.11, port 3306 : la base.",
      "Bloquer tout, de DMZ subnets vers Ce pare-feu, avec journal.",
      "Bloquer tout, de DMZ subnets vers `RESEAUX_INTERNES`, avec journal.",
      "Autoriser TCP, de DMZ subnets vers tout, port `PORTS_WEB` : les mises à jour.",
    ] },
    { t: "web01 : /etc/network/interfaces", code: `auto ens18
iface ens18 inet static
    address 10.10.20.40/24
    gateway 10.10.20.1`, note: "Relie d'abord la carte de la VM au réseau de la DMZ, dans l'hyperviseur. Dans `/etc/resolv.conf` : `nameserver 10.10.20.1`. Puis `systemctl restart networking`, depuis la console de la VM et non en SSH." },
    { t: "bdd01 : la base accepte la nouvelle adresse", code: `sudo mariadb-dump --single-transaction materiel > ~/avant-dmz.sql
sudo mariadb -e "RENAME USER 'materiel'@'10.10.10.40' TO 'materiel'@'10.10.20.40'"
sudo mariadb -e "SHOW GRANTS FOR 'materiel'@'10.10.20.40'"` },
    { t: "OPNsense : le transfert de port", list: [
      "Pare-feu / NAT / Transfert de port : modifie la règle WAN 443, nouvelle cible `10.10.20.40`, port 443, avec la règle associée. Applique.",
      "Vérifie qu'aucun autre transfert ne traîne.",
    ] },
    { t: "Tests depuis web01", code: `nc -zv -w 3 10.10.10.11 3306
nc -zv -w 3 10.10.10.11 22
nc -zv -w 3 10.10.20.1 443
nc -zv -w 3 10.10.10.1 443
curl -I https://deb.debian.org` },
    { t: "Tests depuis l'extérieur", code: `curl -kI https://ADRESSE_WAN_DU_PARE_FEU
nc -zv -w 3 ADRESSE_WAN_DU_PARE_FEU 22
nc -zv -w 3 ADRESSE_WAN_DU_PARE_FEU 3306`, note: "`-k` accepte ton certificat maison. À éviter partout ailleurs." },
    { t: "web01 : la seconde serrure, dans regles.nft", code: `#!/usr/sbin/nft -f
flush ruleset

table inet filter {
  chain input {
    type filter hook input priority filter; policy drop;
    iif "lo" accept
    ct state established,related accept
    ip protocol icmp accept
    tcp dport 443 accept
    ip saddr 10.10.10.0/24 tcp dport 22 accept
    log prefix "web01-refus: " drop
  }
  chain forward {
    type filter hook forward priority filter; policy drop;
  }
  chain output {
    type filter hook output priority filter; policy accept;
  }
}` },
    { t: "web01 : contrôler puis activer", code: `sudo nft -c -f regles.nft
sudo cp regles.nft /etc/nftables.conf
sudo systemctl enable nftables
sudo systemctl restart nftables
sudo journalctl -k | grep web01-refus` },
  ],
  traps: [
    "Le pare-feu lit de haut en bas et s'arrête à la première règle qui correspond. L'exception pour la base doit être au-dessus du blocage des réseaux internes.",
    "Une règle ajoutée mais pas appliquée ne fait rien : cherche le bandeau « Les modifications doivent être appliquées ».",
    "Les connexions déjà ouvertes survivent parfois à une nouvelle règle de blocage. Pour un essai honnête, vide la table des états ou ouvre une nouvelle connexion.",
    "La base refuse encore ? Trois verrous à vérifier : la règle du pare-feu, l'adresse d'écoute de MariaDB (`bind-address`), et le compte `'materiel'@'10.10.20.40'`.",
  ],
  tests: [
    ["Extérieur : `curl -kI https://ADRESSE_WAN`", "Une réponse du site, code 200", "Sortie de la commande"],
    ["Extérieur : ports 22 et 3306", "Aucune réponse", "Sorties de `nc`"],
    ["`web01` vers la base, port 3306, puis 22", "Ouvert, puis refusé", "Les deux sorties"],
    ["`web01` vers un poste et vers la page du pare-feu, par ses deux adresses", "Refusés", "Sorties, et lignes du journal du pare-feu"],
    ["`web01` : `apt update`", "Les dépôts répondent", "Sortie de la commande"],
    ["Poste interne : SSH vers `web01`", "Ouvert", "Capture"],
  ],
  q2: [
    { id: "dmz-6", c: "B2.2.a", q: "Lisez vos cinq règles DMZ à voix haute. Que se passe-t-il si j'inverse les deux dernières ?",
      seek: "Tu comprends l'ordre de lecture et sa conséquence concrète.",
      weak: "« Rien, le pare-feu applique toutes les règles. »",
      strong: "« Il s'arrête à la première qui correspond. Si l'accès au web passe avant le blocage, web01 peut ouvrir les pages internes en 80 et 443 : l'interface d'une imprimante, d'un hyperviseur, d'une sauvegarde. Le trou serait invisible, car les mises à jour marcheraient très bien. »" },
    { id: "dmz-7", c: "B2.3.c", q: "Montrez une tentative refusée et dites-nous ce qu'elle raconte.",
      seek: "La lecture d'une vraie ligne : heure, source, destination, port, règle.",
      weak: "« Il y a beaucoup de lignes rouges, donc ça bloque. »",
      strong: "« Voici mon essai : à 14 h 12, 10.10.20.40 vers 10.10.10.25, port 445, bloqué par la règle des réseaux internes. En temps normal, un serveur web ne cherche jamais un partage de fichiers. Si je voyais cette ligne sans avoir fait d'essai, je considérerais web01 comme suspect et je l'isolerais. »" },
    { id: "dmz-8", c: "B2.2.f", q: "Si tout avait échoué à la douzième minute, que faisiez-vous ?",
      seek: "Un retour arrière écrit, avec une heure limite décidée avant.",
      weak: "« J'aurais continué, j'étais presque au bout. »",
      strong: "« À dix minutes, je décide : si le site ne répond pas, je reviens. Je rebranche web01 sur le réseau interne avec son ancienne adresse, je remets la cible du transfert et le compte de la base. Trois gestes, écrits dans l'ordre. Je préviens Karim et je propose une nouvelle date. Dépasser l'heure annoncée coûte plus cher que recommencer. »" },
    { id: "dmz-9", c: "B2.2.d", q: "Dans deux ans, quelqu'un ajoutera une règle. Comment évitez-vous que ce soit n'importe quoi ?",
      seek: "Une règle documentée a un auteur, une raison et une date de fin.",
      weak: "« Il lira la configuration. »",
      strong: "« Chaque règle a une description : le besoin, le numéro de ticket, la date. Une règle provisoire porte sa date de fin. Le tableau des flux est la référence : si une règle n'y est pas, elle n'a rien à faire là. Et la configuration est exportée à chaque changement, pour pouvoir comparer. »" },
  ],
};
})(typeof window !== 'undefined' ? window : globalThis);

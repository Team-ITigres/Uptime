/* Épreuve 6 : supervision. Réglages de snmpd et menus de Centreon vérifiés dans courses/btssuperv (missions 2 à 5). */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e6 = B.e6 || {};
B.e6["ep-superv"] = {
  lab: {
    need: ["Une VM de supervision avec Centreon, un serveur Debian 13 avec un site web, et une boîte aux lettres de test."],
    start: [
      "`mon01`, `10.10.10.30` : Centreon installé, un premier hôte déjà surveillé, l'envoi de messages réglé vers ta boîte de test.",
      "`srv-pret`, `10.10.10.40` : Debian 13 avec un serveur web qui répond sur le port 80. Aucun agent.",
      "Dans Centreon : deux contacts d'essai, `Support` et `Astreinte`, et une période `workhours`.",
      "Prends un instantané des deux VM.",
    ],
    adapt: "Tu utilises Zabbix ? Le raisonnement est le même : agent, hôte, modèle, seuils, destinataire. Seuls les menus changent. Le corrigé donne ceux de Centreon, enseignés dans {btssuperv}.",
  },
  ctx: [
    "Aurora prête du matériel aux clubs. Le site de prêt tourne sur un nouveau serveur, `srv-pret`. Les guichets s'en servent toute la journée.",
    "Samedi, le disque s'est rempli sans que personne le voie. Le site a refusé les prêts pendant deux heures. C'est un entraîneur qui a appelé.",
  ],
  exist: [
    "Une plateforme Centreon, `mon01`, qui surveille déjà quelques machines.",
    "Le serveur `srv-pret`, sous Debian 13, avec son site web.",
    "Une équipe de support, présente de 8 h à 19 h, et une astreinte la nuit et le week-end.",
    "Aujourd'hui, l'astreinte reçoit trop de messages et n'en lit plus la moitié.",
  ],
  need: [
    "Être prévenu avant que le disque soit plein, assez tôt pour agir.",
    "Savoir en moins de cinq minutes que le site ne répond plus.",
    "Un message par problème, à la bonne équipe selon l'heure.",
    "Une fiche qui dit quoi faire quand l'alerte tombe.",
  ],
  limits: [
    "La supervision ne doit rien pouvoir modifier sur le serveur.",
    "Aucune autre machine ne doit pouvoir l'interroger.",
    "Pas d'alerte pour une pointe de quelques secondes.",
  ],
  out: ["La liste de ce que tu surveilles, avec les seuils et leur raison.", "Qui est prévenu, quand, et par quel message.", "Les pannes que tu provoqueras pour prouver que cela marche."],
  q1: [
    { id: "superv-1", c: "B2.1.a", q: "Le serveur répond au ping. Le service est-il rendu ?",
      seek: "La différence entre une machine allumée et un service utilisable.",
      weak: "« Oui, si le ping passe, le serveur marche. »",
      strong: "« Non. Le ping prouve que la machine est joignable, rien de plus. Samedi, elle répondait. Je surveille ce que voit l'utilisateur : la page du site, avec un code 200. Et ce qui annonce la panne : le disque, la mémoire, la charge. »" },
    { id: "superv-2", c: "B2.1.d", q: "Comment choisissez-vous vos seuils pour le disque ?",
      seek: "Un seuil calculé à partir du temps pour agir, pas une valeur recopiée.",
      weak: "« 80 et 90 %, c'est le standard. »",
      strong: "« Je pars du temps qu'il me faut. Le disque prend environ 2 % par jour d'après les courbes. À 80 %, j'ai dix jours : un simple avertissement au support. À 90 %, cinq jours : on agit aujourd'hui. Sur un disque de 2 To, je raisonnerais en gigaoctets restants, car 10 % seraient encore énormes. »" },
    { id: "superv-3", c: "B2.1.c", q: "Pourquoi SNMP, et quelle version ?",
      seek: "Un choix justifié et sa limite de sécurité, dite clairement.",
      weak: "« SNMP v2c, parce que c'est simple. »",
      strong: "« SNMP est compris par les serveurs comme par les switchs, et il ne demande qu'un petit agent. La version 2c envoie son mot de passe, la communauté, en clair. Je l'accepte ici en lecture seule, limitée à l'adresse de mon01, sur un réseau d'administration. La version 3, qui authentifie et chiffre, est préférable dès que le trafic traverse un autre réseau. »" },
    { id: "superv-4", c: "B2.1.f", q: "Quelles pannes allez-vous provoquer ?",
      seek: "Une panne par alerte promise, avec l'heure et le retour à la normale.",
      weak: "« Je regarderai si tout est vert. »",
      strong: "« Vert ne prouve rien. J'arrête le serveur web : message en moins de cinq minutes. Je crée un gros fichier pour franchir le seuil du disque. Je coupe l'agent, pour voir la différence entre inconnu et critique. Pour chaque panne, je note l'heure de départ, l'heure du message et l'heure du retour. »" },
    { id: "superv-5", c: "B2.1.d", q: "L'astreinte se plaint de recevoir trop de messages. Changez-vous votre démarche ?",
      seek: "Tu sais qu'une alerte sans action est une nuisance, et tu tries par importance.",
      weak: "« Je leur envoie moins d'alertes. »",
      strong: "« Je pose une question par alerte : que doit faire la personne à 3 heures du matin ? Rien : l'alerte attend le support à 8 heures. Le site arrêté un samedi : l'astreinte. Le disque à 80 % : jamais la nuit. Je demande aussi plusieurs contrôles ratés avant de prévenir, pour ignorer les pointes. »" },
  ],
  steps: [
    [5, "Vérifie que `mon01` joint `srv-pret` et que le site répond."],
    [12, "Installe l'agent SNMP, limite-le à `mon01`, teste depuis `mon01` et depuis une autre machine."],
    [13, "Déclare l'hôte, ajoute le disque et le site, exporte, attends les premiers résultats."],
    [8, "Règle les seuils, le nombre d'essais et les destinataires. Exporte de nouveau."],
    [15, "Provoque les pannes, note les heures, remets en état."],
    [7, "Écris la fiche de réaction et une ligne d'inventaire."],
  ],
  ref: [
    { t: "srv-pret : installer l'agent", code: `sudo -i
apt update
apt install -y snmpd
cp /etc/snmp/snmpd.conf /etc/snmp/snmpd.conf.orig
nano /etc/snmp/snmpd.conf` },
    { t: "/etc/snmp/snmpd.conf", code: `sysLocation    Siege, salle serveurs
sysContact     support@aurora-sport.fr
sysServices    72

agentaddress   udp:161

# Lecture seule, reservee a mon01
rocommunity    Choisis-Une-Phrase-28  10.10.10.30`, note: "Efface les lignes d'origine qui parlent de `public`. La communauté se choisit comme un mot de passe." },
    { t: "Relancer et vérifier sur place", code: `systemctl restart snmpd
systemctl is-enabled snmpd
ss -ulpn | grep 161` },
    { t: "Depuis mon01, puis depuis une autre machine", code: `snmpwalk -v 2c -c Choisis-Une-Phrase-28 10.10.10.40 .1.3.6.1.2.1.25.2.3.1.3`, note: "Ce numéro est la liste des disques et des mémoires (`hrStorageDescr`). Depuis `mon01`, elle s'affiche. Depuis ailleurs, tu dois lire « Timeout »." },
    { t: "Centreon", list: [
      "Configuration, Hôtes, Ajouter : nom `srv-pret`, adresse `10.10.10.40`, SNMP 2c et sa communauté, modèle `OS-Linux-SNMP-custom`. Garde les services liés sur Oui.",
      "Configuration, Services par hôte, Ajouter : `Disk-/`, modèle `OS-Linux-Disk-Generic-Name-SNMP-custom`, macro `DISKNAME` à `/`, seuils 80 et 90.",
      "Ajoute le site : modèle `App-Protocol-HTTP-Response-custom`, macro `HOSTNAME` avec le nom ou l'adresse du site.",
      "Onglet « Ordonnancement » du site : contrôle chaque minute, trois essais avant de confirmer.",
      "Onglet « Notifications » : le site prévient `Astreinte` tout le temps, le disque prévient `Support` pendant `workhours`, un seul message.",
      "Exporter la configuration. Sans export, rien ne change.",
    ] },
    { t: "Provoquer les pannes, sur srv-pret", code: `df -h /
fallocate -l 5G /var/tmp/essai.img
df -h /
rm /var/tmp/essai.img
systemctl stop nginx
date
systemctl start nginx
date`, note: "Adapte `5G` pour dépasser 80 % sans remplir le disque. Remplace `nginx` par ton serveur web." },
    { t: "Fiche de réaction, plan attendu", list: [
      "Ce que dit l'alerte, en une phrase, et ce que voient les guichets.",
      "Premier geste : vérifier le service avec `systemctl status` et la place avec `df -h`.",
      "Trouver ce qui remplit : `sudo du -xh --max-depth=1 /var | sort -h`.",
      "Qui appeler si rien ne marche en quinze minutes, et quoi écrire dans le ticket.",
    ] },
  ],
  traps: [
    "« Timeout » ne veut pas dire « mauvais mot de passe » : l'agent se tait dans tous les cas de refus. Vérifie dans l'ordre le service, l'adresse d'écoute, la communauté, le pare-feu.",
    "Tu as modifié un seuil et rien ne bouge : la configuration n'a pas été exportée.",
    "Un état « Inconnu » n'est pas une panne du service. C'est la supervision qui ne sait plus. Il mérite une alerte, mais pas la même.",
    "Fais le ménage après tes essais : un fichier de 5 Go oublié est une vraie panne en préparation.",
  ],
  tests: [
    ["Interroger l'agent depuis `mon01`, puis depuis une autre machine", "Réponse, puis « Timeout »", "Les deux sorties"],
    ["Statut des ressources après l'export", "Tout est « OK » pour `srv-pret`", "Capture"],
    ["Arrêter le serveur web", "Un message à l'astreinte en moins de cinq minutes, un seul", "Heure de l'arrêt et message reçu"],
    ["Relancer le serveur web", "Un message de retour à la normale", "Message reçu, avec l'heure"],
    ["Remplir le disque au-delà de 80 %", "Avertissement pour le support, rien pour l'astreinte", "Capture et message"],
    ["Faire suivre la fiche de réaction par une autre personne", "Elle retrouve la cause sans aide", "Ses remarques"],
  ],
  q2: [
    { id: "superv-6", c: "B2.2.a", q: "Montrez que l'agent ne répond qu'à la supervision.",
      seek: "Une preuve par l'essai, et la lecture de la ligne qui l'explique.",
      weak: "« C'est écrit dans le fichier de configuration. »",
      strong: "« La même commande, lancée depuis mon01, affiche les disques. Lancée depuis un autre serveur, elle finit en Timeout. La ligne `rocommunity` porte une seule adresse, et ce mot commence par ro, pour lecture seule. J'ajouterais une règle de pare-feu sur le port UDP 161 pour ne pas dépendre d'une seule protection. »" },
    { id: "superv-7", c: "B2.3.d", q: "Deux alertes tombent ensemble : le site ne répond plus, le disque est à 100 %. Par quoi commencez-vous ?",
      seek: "Tu relies les symptômes, tu rétablis le service, puis tu cherches la cause.",
      weak: "« Je redémarre le serveur. »",
      strong: "« Le disque plein explique sans doute le site. J'acquitte pour dire que je m'en occupe. Je cherche le plus gros dossier, souvent des journaux, je libère de quoi redémarrer le service et je vérifie la page. Ensuite seulement, je cherche pourquoi ça a grossi : sinon l'alerte revient demain. »" },
    { id: "superv-8", c: "B2.3.c", q: "Quels chiffres montreriez-vous à Karim à la fin du mois ?",
      seek: "Des indicateurs utiles à une décision, compréhensibles sans technique.",
      weak: "« Toutes les courbes de Centreon. »",
      strong: "« Trois chiffres. Le temps pendant lequel le site était utilisable, par exemple 99,6 %, soit environ trois heures d'arrêt sur le mois. Le nombre de pannes vues avant un appel des guichets. Et la date à laquelle le disque sera plein si rien ne change. Le dernier déclenche un achat, les deux autres jugent notre travail. »" },
    { id: "superv-9", c: "B2.3.e", q: "Qui surveille votre supervision ?",
      seek: "Le point aveugle : un silence peut vouloir dire que tout va bien, ou que l'outil est mort.",
      weak: "« Elle est fiable, elle ne tombe pas. »",
      strong: "« Si mon01 s'arrête, je ne reçois plus rien, comme les jours où tout va bien. Je fais donc surveiller mon01 par une autre machine, même avec un contrôle simple. Et chaque lundi, un message de bonne santé est attendu : s'il n'arrive pas, on cherche. »" },
  ],
};
})(typeof window !== 'undefined' ? window : globalThis);

/* Module E6 : dix entraînements de 25 minutes, sans labo. Mêmes thèmes que les épreuves, autre situation.
   { id, title, ask besoin, hint à noter, re reformulation attendue, q [[question, réponse en bref]], cmd commandes ou réglages, tests, warm mission } */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e6 = B.e6 || {};
B.e6.courtes = [
  {
    id: "vlan", title: "Les caméras parlent trop",
    ask: "La boutique d'Aurora a posé six caméras sur le réseau des caisses. Un client curieux a branché son portable sur une prise du magasin et a vu les images. Il faut isoler les caméras. Le poste de surveillance, dans le bureau du directeur, doit toujours les consulter. Les caméras n'ont pas besoin d'internet.",
    re: "Six appareils peu sûrs partagent le réseau des paiements. Il faut les mettre dans un réseau à part. Une seule machine, d'un autre réseau, peut ouvrir une connexion vers eux. Eux n'en ouvrent aucune.",
    q: [
      ["Pourquoi un VLAN ne suffit-il pas à lui seul ?", "Le VLAN sépare. Dès que le routeur relie les réseaux pour le poste de surveillance, tout le reste peut passer aussi. Il faut une liste qui dit qui parle à qui."],
      ["Où poser la liste, et dans quel sens ?", "À l'entrée de la passerelle du VLAN des caméras. Elle n'autorise que les réponses venant du port 443 des caméras vers le poste. Tout le reste est refusé d'office en fin de liste."],
      ["Et la prise du magasin où le client s'est branché ?", "C'est l'autre moitié du problème. Les ports inutilisés sont éteints ou rangés dans un VLAN sans issue. Sinon, un client peut encore se brancher sur le réseau des caisses."],
    ],
    cmd: `vlan 80
 name CAMERAS
interface range gi1/0/13-18
 switchport mode access
 switchport access vlan 80
 spanning-tree portfast
interface range gi1/0/19-22
 shutdown
! sur le routeur, à l'entrée de la passerelle des caméras
ip access-list extended CAMERAS
 permit tcp any eq 443 host 10.10.10.25
interface gi0/0/1.80
 encapsulation dot1Q 80
 ip address 10.10.80.1 255.255.255.0
 ip access-group CAMERAS in`,
    tests: ["Le poste de surveillance affiche les six images.", "Une caisse n'ouvre pas la page d'une caméra : la caméra ne peut pas lui répondre.", "Un portable branché sur une prise libre du magasin n'a aucun réseau.", "Après un redémarrage du switch, tout est encore en place."],
  },
  {
    id: "dhcp", title: "Deux adresses, un seul nom",
    ask: "À l'Académie, l'imprimante change d'adresse chaque semaine et disparaît des postes. En plus, un nouveau logiciel doit s'appeler `planning.academie.aurora-sport.fr`, alors que son serveur sera remplacé dans six mois. Le site a déjà un DHCP Kea et un DNS BIND.",
    re: "L'imprimante doit garder une adresse stable. Le logiciel doit avoir un nom qui survive au changement de serveur. Les deux services existent : on ajoute des réglages, on n'installe rien.",
    q: [
      ["Réservation DHCP ou adresse fixe sur l'imprimante ?", "La réservation : tout est au même endroit, et l'imprimante reçoit aussi la passerelle et le DNS à jour. L'adresse fixe se justifie pour les machines dont le DHCP dépend, comme le serveur lui-même."],
      ["Quel type d'enregistrement pour `planning`, et pourquoi ?", "Un alias, CNAME, vers le nom du serveur. Le jour du remplacement, on change une ligne. Les postes, eux, connaissent seulement `planning`."],
      ["Vous avez modifié la zone, et rien ne change. Pourquoi ?", "Le numéro de série n'a pas augmenté, la zone n'a pas été rechargée, ou le poste garde l'ancienne réponse en mémoire. Je vérifie avec `dig` en visant le serveur, puis je vide le cache du poste."],
    ],
    cmd: `# Kea, dans le bloc du réseau
"reservations": [
  { "hw-address": "00:1b:a9:6a:0c:08", "ip-address": "10.10.60.8", "hostname": "imprimante" }
]

# BIND, dans le fichier de zone (numéro de série augmenté)
srv-app   IN A      10.10.60.12
planning  IN CNAME  srv-app

kea-dhcp4 -t /etc/kea/kea-dhcp4.conf && systemctl restart kea-dhcp4-server
named-checkzone academie.aurora-sport.fr /etc/bind/db.academie && rndc reload
dig @10.10.60.5 +short planning.academie.aurora-sport.fr`,
    tests: ["L'imprimante, éteinte puis rallumée, garde la même adresse.", "`planning` donne l'adresse du serveur, en passant par l'alias.", "Les autres noms marchent toujours, internet compris.", "L'adresse réservée est hors de la plage distribuée aux autres."],
  },
  {
    id: "annuaire", title: "Le dossier que tout le monde a pu lire",
    ask: "Un contrôle montre que le partage `Direction` est lisible par tous les salariés. Les droits y sont donnés à huit personnes, une par une, dont trois ont quitté Aurora. Seules la direction et son assistante doivent y accéder. La direction modifie, l'assistante lit.",
    re: "Un dossier sensible est ouvert à tous, et ses droits ne suivent plus la réalité. Il faut deux niveaux d'accès, portés par des groupes, et une preuve que les autres n'entrent plus.",
    q: [
      ["Que faites-vous avant de toucher aux droits ?", "J'exporte les droits actuels avec `icacls /save`, pour pouvoir revenir en arrière. Et je fais valider la nouvelle liste par la direction, par écrit."],
      ["Pourquoi retirer les noms des trois personnes parties, si leurs comptes sont désactivés ?", "Un compte peut être réactivé par erreur. Et une liste pleine de vieux noms devient illisible : on ne voit plus le nom de trop."],
      ["Une copie du dossier a pu être faite avant votre correction. Que dites-vous ?", "Je le signale : fermer la porte n'efface pas ce qui est sorti. La direction décide s'il faut chercher dans les journaux, et si des données personnelles sont en cause, la personne chargée du RGPD est prévenue."],
    ],
    cmd: String.raw`icacls D:\Partages\Direction /save C:\Sauvegardes\acl-direction.txt /t
Add-ADGroupMember DL-Direction-M -Members GG-Direction
Add-ADGroupMember DL-Direction-L -Members GG-Assistance-Direction
icacls D:\Partages\Direction /inheritance:r /grant "Administrateurs:(OI)(CI)F" "Système:(OI)(CI)F" "DL-Direction-M:(OI)(CI)M" "DL-Direction-L:(OI)(CI)RX"
icacls D:\Partages\Direction /remove nom.prenom1 nom.prenom2
(Get-Acl D:\Partages\Direction).Access | Format-Table IdentityReference, FileSystemRights, IsInherited`,
    tests: ["Un membre de la direction crée et modifie un fichier.", "L'assistante ouvre ce fichier, mais ne peut pas l'enregistrer.", "Un salarié quelconque reçoit « Accès refusé ».", "La liste des droits ne contient plus aucun nom de personne."],
  },
  {
    id: "deploy", title: "La mise à jour qui ne doit pas gêner",
    ask: "L'éditeur du logiciel de caisse publie une correction urgente, au format MSI. Quarante postes sont concernés, dont dix caisses ouvertes de 10 h à 19 h. L'an dernier, une mise à jour avait fait redémarrer les caisses en plein après-midi.",
    re: "Installer partout, vite, la même correction, sans redémarrage pendant l'ouverture, avec une façon de revenir en arrière.",
    q: [
      ["Que répond un code 3010, et que faites-vous ?", "L'installation est réussie, mais un redémarrage est nécessaire. Avec `/norestart`, le poste n'a pas redémarré tout seul. Je planifie le redémarrage après la fermeture."],
      ["Dans quel ordre traitez-vous les postes ?", "Un poste de test, puis deux postes hors caisse, puis une caisse le soir, puis le reste par groupes. Chaque vague attend le résultat de la précédente."],
      ["Comment revenez-vous en arrière ?", "Un paquet de retrait essayé avant, avec `/x`, et l'ancienne version prête à être réinstallée. Je vérifie aussi si la mise à jour a modifié la base : dans ce cas, retirer le logiciel ne suffit pas."],
    ],
    cmd: String.raw`start /wait msiexec /i \\srv-deploy\sources\Caisse-3.2.1.msi /qn /norestart
echo %errorlevel%
rem retrait
start /wait msiexec /x \\srv-deploy\sources\Caisse-3.2.1.msi /qn /norestart
rem journal détaillé en cas d'échec
start /wait msiexec /i \\srv-deploy\sources\Caisse-3.2.1.msi /qn /norestart /l*v C:\Windows\Temp\caisse.log`,
    tests: ["La version affichée par le logiciel est la bonne.", "Une vente complète passe, ticket compris.", "Aucun poste n'a redémarré pendant l'ouverture.", "Le retrait a été essayé sur le poste de test."],
  },
  {
    id: "sauve", title: "La sauvegarde verte qui ne servait à rien",
    ask: "Le centre médical du sport utilise un petit serveur. Son responsable montre fièrement son écran : « Sauvegarde réussie » chaque nuit depuis un an. Personne n'a jamais restauré. La copie est sur un disque USB branché en permanence sur le serveur.",
    re: "La sauvegarde existe, mais rien ne prouve qu'elle est utilisable. Un seul incident, vol, incendie ou rançongiciel, prendrait l'original et la copie ensemble.",
    q: [
      ["Que faites-vous en premier ?", "Une restauration, aujourd'hui, dans un endroit à part, avec un fichier et la base. Avant d'améliorer, il faut savoir ce qu'on a vraiment."],
      ["Que manque-t-il pour respecter la règle 3-2-1 ?", "Trois exemplaires, sur deux supports différents, dont un hors du site. Ici, il y en a deux, au même endroit. J'ajoute un second disque, en rotation : l'un branché, l'autre rangé ailleurs."],
      ["Des données de santé sont sur ce disque. Qu'est-ce que cela change ?", "Ce sont des données sensibles au sens du RGPD. Le disque doit être chiffré, son transport organisé et la clé gardée ailleurs. Je vérifie aussi si un hébergeur certifié pour les données de santé est nécessaire, avant toute copie chez un prestataire."],
    ],
    cmd: `sha256sum -c empreintes.sha256
mkdir -p ~/essai && tar -xzf partages.tar.gz -C ~/essai
diff -r /srv/partages ~/essai/partages
sudo mount LABEL=coffre /media/coffre
sudo rsync -av /sauvegardes/ /media/coffre/
sudo umount /media/coffre`,
    tests: ["Un fichier restauré est identique à l'original.", "La base restaurée s'ouvre et contient les dernières lignes.", "La durée de la restauration est notée.", "Le disque de rotation est démonté, débranché et rangé hors du site."],
  },
  {
    id: "superv", title: "Cent messages par jour",
    ask: "La supervision du siège envoie environ cent messages par jour. L'équipe les supprime en bloc. Mardi, l'alerte du disque de la messagerie était au milieu. Karim demande de remettre de l'ordre, sans acheter un autre outil.",
    re: "Le problème n'est pas le manque d'alertes, mais leur nombre. Il faut que chaque message corresponde à une action, pour une personne, à un moment utile.",
    q: [
      ["Par quoi commencez-vous ?", "Je compte. Les messages d'une semaine, regroupés par service. En général, quatre ou cinq services produisent la plupart des messages. Je les traite un par un."],
      ["Que faites-vous d'une alerte processeur chaque nuit à 2 h 30 ?", "Je cherche ce qui tourne à cette heure, souvent la sauvegarde. Si c'est normal, j'allonge le nombre d'essais avant de confirmer. Je ne coupe pas la surveillance."],
      ["Comment éviter que tout le monde reçoive tout ?", "Trois niveaux d'importance. Vital : l'astreinte, à toute heure, avec rappel. Important : les administrateurs, aux heures de bureau. Confort : le support, un seul message."],
    ],
    cmd: `Centreon, Configuration, Services par hôte
  Ordonnancement : 5 contrôles avant validation, un par minute
  Notifications : groupe Astreinte, 24x7, intervalle 30   (vital)
  Notifications : groupe Support, workhours, intervalle 0 (confort)
Supervision, Plages de maintenance : prévues avant chaque intervention
Exporter la configuration`,
    tests: ["Une panne vitale simulée réveille l'astreinte, et elle seule.", "La sauvegarde de nuit ne produit plus de message.", "Une intervention annoncée n'envoie rien.", "Une semaine plus tard, le nombre de messages est compté de nouveau."],
  },
  {
    id: "ha", title: "Le serveur unique du samedi",
    ask: "La boutique en ligne d'Aurora tourne sur un seul serveur web. Il est redémarré à la main tous les mois pour les mises à jour : dix minutes d'arrêt. La responsable demande zéro coupure visible. Le budget permet deux petites machines virtuelles.",
    re: "Deux besoins se cachent dans la demande : supprimer l'arrêt prévu des mises à jour, et réduire l'arrêt non prévu en cas de panne. Zéro absolu n'existe pas : il faut un chiffre.",
    q: [
      ["Avec deux machines, que montez-vous ?", "Un second serveur web, et un répartiteur HAProxy devant les deux. Les mises à jour se font alors serveur par serveur. Le répartiteur devient le nouveau point faible : je le dis, et je propose de le doubler à l'étape suivante."],
      ["Le panier d'un client disparaît quand il change de serveur. Pourquoi ?", "La session est gardée en mémoire sur un serveur. Deux réponses : toujours envoyer le même client vers le même serveur, ou ranger les sessions dans un endroit commun. La seconde résiste à la panne d'un serveur."],
      ["Que répondez-vous à « zéro coupure » ?", "Je demande combien coûte une minute d'arrêt un samedi, et j'annonce un chiffre que je peux mesurer : aucune coupure pour une mise à jour, quelques secondes en cas de panne d'un serveur."],
    ],
    cmd: `backend be_boutique
    balance roundrobin
    cookie SERVEUR insert indirect nocache
    server web01 10.10.10.41:80 check cookie web01
    server web02 10.10.10.42:80 check cookie web02

haproxy -c -f /etc/haproxy/haproxy.cfg
systemctl reload haproxy`,
    tests: ["Le site répond pendant le redémarrage de `web01`.", "Un client garde son panier d'une page à l'autre.", "Un serveur web arrêté est retiré, puis repris tout seul.", "Une boucle de mesure montre la durée réelle de chaque coupure."],
  },
  {
    id: "vpn", title: "Le prestataire qui veut tout",
    ask: "Ondalis, le prestataire, doit intervenir à distance sur un seul serveur, `srv-app`, en SSH. Son technicien demande « un accès VPN complet, comme chez les autres clients ». L'intervention est prévue mardi, de 14 h à 17 h.",
    re: "Un tiers a besoin d'un accès étroit : une personne, un serveur, un port, un créneau. La demande dépasse le besoin.",
    q: [
      ["Que répondez-vous au technicien ?", "Je lui demande ce qu'il doit faire, puis je propose exactement cela : `srv-app`, port 22, mardi après-midi. Un accès complet nous rendrait responsables de tout ce qui passerait par son poste."],
      ["Comment limitez-vous l'accès dans le temps ?", "J'active son accès à 14 heures et je le retire à 17 heures, avec une alarme dans mon agenda. S'il revient souvent, un script planifié s'en charge. Un accès provisoire sans date de fin devient définitif."],
      ["Quelle trace gardez-vous ?", "Le ticket, le nom de la personne, l'heure d'ouverture et de fermeture, et le journal des connexions du serveur. Le contrat de prestation doit dire qui fait quoi et comment les accès sont gérés."],
    ],
    cmd: `# ouverture à 14 h : le pair et sa règle
wg set wg0 peer CLE_PUBLIQUE_ONDALIS allowed-ips 10.10.90.50/32
# règle dans la chaîne forward de /etc/nftables.conf
ip saddr 10.10.90.50 ip daddr 10.10.10.40 tcp dport 22 accept
# fermeture à 17 h
wg set wg0 peer CLE_PUBLIQUE_ONDALIS remove
# contrôle, sur srv-app
journalctl -u ssh --since "14:00" --until "17:00"`,
    tests: ["Le technicien ouvre une session SSH sur `srv-app`.", "Il ne joint aucun autre serveur ni aucun autre port.", "À 17 h 05, la connexion est impossible.", "Les autres utilisateurs du VPN n'ont rien remarqué."],
  },
  {
    id: "dmz", title: "Un port ouvert depuis trois ans",
    ask: "En relisant le pare-feu, tu trouves un transfert de port du bureau à distance, 3389, vers un vieux serveur. Sa description dit « test, a supprimer ». Le journal montre des centaines d'essais par nuit venus d'internet. Personne ne sait qui s'en sert.",
    re: "Une porte dangereuse est ouverte sans raison connue. Il faut la fermer vite, sans casser un usage caché, et vérifier si quelqu'un est déjà entré.",
    q: [
      ["Coupez-vous tout de suite, ou enquêtez-vous d'abord ?", "Je préviens Karim et je désactive la règle maintenant, sans la supprimer : le risque est immédiat, et réactiver prend dix secondes. Ensuite, je cherche les connexions réussies, pas seulement les échecs."],
      ["Des centaines d'échecs. Est-ce une attaque réussie ?", "Non, des échecs montrent qu'on essaie. Ce qui compte est une réussite, à une heure ou depuis une adresse inhabituelle. Je regarde le journal de sécurité du serveur : 4625 pour les échecs, 4624 pour les réussites."],
      ["Quelqu'un appelle : « Je ne peux plus travailler de chez moi. » Que proposez-vous ?", "Un accès par le VPN, avec son compte, vers sa seule machine. Son besoin est légitime, c'est le chemin qui ne l'était pas."],
    ],
    cmd: String.raw`OPNsense, Pare-feu / NAT / Transfert de port : désactiver la règle WAN 3389, appliquer
Diagnostics / États : fermer les connexions déjà ouvertes vers ce serveur

# depuis l'extérieur
nc -zv -w 3 ADRESSE_WAN 3389

# sur le serveur, en PowerShell administrateur
Get-WinEvent -FilterHashtable @{LogName='Security'; Id=4624; StartTime=(Get-Date).AddDays(-30)} |
  Where-Object { $_.Properties[8].Value -eq 10 } |
  Select-Object TimeCreated, @{n='Compte';e={$_.Properties[5].Value}}, @{n='Adresse';e={$_.Properties[18].Value}}`,
    tests: ["Depuis l'extérieur, le port 3389 ne répond plus.", "Le site public et les autres services marchent toujours.", "La liste des connexions réussies a été relue avec Karim.", "Aucune autre règle ne porte « test », « provisoire » ou une description vide."],
  },
  {
    id: "script", title: "Le ménage qui efface trop",
    ask: "Un script de Quentin efface chaque nuit les fichiers de plus de sept jours dans un dossier d'échange. Hier, le dossier n'était pas monté : le script a travaillé ailleurs et a effacé des fichiers utiles. Voici le cœur du script : `cd $DOSSIER`, puis `find . -mtime +7 -delete`.",
    re: "Le script ne vérifie rien : ni que le dossier existe, ni que le changement de dossier a réussi. Il faut des garde-fous, un essai à blanc et une trace.",
    q: [
      ["Quelle est l'erreur exacte ?", "Si `$DOSSIER` est vide ou absent, `cd` échoue ou va dans le dossier personnel. Le script continue, et `find .` efface là où il se trouve."],
      ["Quels garde-fous ajoutez-vous ?", "Arrêt à la première erreur, contrôle que le dossier est bien monté, chemin complet donné à `find`, guillemets autour des variables, et un mode essai qui affiche au lieu d'effacer."],
      ["Comment l'annoncez-vous à Quentin ?", "Avec les faits, sans reproche : ce qui s'est passé, la ligne en cause, ma proposition. Je lui demande de relire. Un script relu par deux personnes aurait évité l'incident."],
    ],
    cmd: String.raw`#!/bin/bash
# Efface les fichiers de plus de 7 jours du dossier d'échange. « essai » en argument : affiche seulement.
set -euo pipefail
dossier=/srv/echange
journal=/var/log/menage.log

if ! mountpoint -q "$dossier"; then
  echo "$(date '+%F %T') ERREUR : $dossier n'est pas monte" >> "$journal"
  exit 1
fi
if [ "${"$"}{1:-}" = "essai" ]; then
  find "$dossier" -type f -mtime +7 -print
  exit 0
fi
n=$(find "$dossier" -type f -mtime +7 -print -delete | wc -l)
echo "$(date '+%F %T') $n fichiers effaces dans $dossier" >> "$journal"`,
    tests: ["Avec `essai`, la liste s'affiche et rien n'est effacé.", "Dossier démonté : le script s'arrête et l'écrit dans le journal.", "Un fichier de huit jours part, un fichier de six jours reste.", "Un fichier dont le nom contient une espace est traité comme les autres."],
  },
];
})(typeof window !== 'undefined' ? window : globalThis);

/* Épreuve 1 : VLAN et routage. Commandes IOS vérifiées dans courses/btsvlan (missions 3 à 5) et courses/btsroutage (missions 6 et 8).
   Forme commune aux dix fichiers ep-*.js : lab, ctx, exist, need, limits, out, q1, steps, ref, traps, tests, q2. */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e6 = B.e6 || {};
B.e6["ep-vlan"] = {
  lab: {
    need: ["Un switch administrable et un routeur, reliés par un câble en trunk.", "Un poste, une machine qui joue le serveur, un poste de plus pour tester. Deux suffisent si tu les déplaces d'un port à l'autre."],
    start: [
      "Switch : VLAN 10 BUREAUX, 20 SERVEURS et 99 ADMIN. Port `Gi1/0/23` en trunk vers le routeur, limité à `10,20,99`.",
      "Routeur : une sous-interface par VLAN, `10.10.10.1`, `10.10.20.1` et `10.10.99.1`, toutes en `/24`. Une sortie vers internet avec traduction d'adresses.",
      "Serveur `10.10.20.11` : un dossier partagé (TCP 445). Serveur de noms `10.10.20.53`, ou le même serveur avec les deux rôles.",
      "Enregistre et exporte les deux configurations : tu partiras de là à chaque essai.",
    ],
    adapt: "Pas de routeur Cisco ? Garde le switch et confie le routage à OPNsense : une interface par VLAN, et les règles à la place des listes. Le cours {btsparefeu} montre les règles.",
  },
  ctx: [
    "Aurora vend des billets, du matériel et des formations pour les clubs de sport. Son siège occupe trois étages. Karim, le directeur informatique, reçoit une demande de la responsable des formations.",
    "Une salle de douze postes ouvre au deuxième étage. Des stagiaires extérieurs l'utiliseront chaque semaine. La même semaine, l'accueil veut proposer une prise réseau aux visiteurs.",
  ],
  exist: [
    "Un switch d'étage et un routeur, administrés en SSH depuis le réseau 10.10.99.0/24.",
    "Trois réseaux : bureaux 10.10.10.0/24, serveurs 10.10.20.0/24, administration 10.10.99.0/24.",
    "Un serveur de fichiers en 10.10.20.11 et un serveur de noms en 10.10.20.53.",
    "Le routeur traduit les adresses internes vers internet.",
  ],
  need: [
    "Les stagiaires ouvrent le dossier des supports de cours et consultent des sites web.",
    "Ils ne doivent atteindre aucune autre ressource d'Aurora.",
    "Les visiteurs ont le web, et rien d'autre.",
    "Les salariés ne doivent rien remarquer.",
  ],
  limits: [
    "Aucun achat : le switch a encore des ports libres.",
    "Une coupure de cinq minutes au plus, avant 8 heures.",
    "Un collègue doit pouvoir revenir en arrière sans toi.",
    "Pour l'essai, les postes ont des adresses fixes. Le DHCP suivra.",
  ],
  out: ["Un plan d'adressage et un tableau des flux.", "La liste des équipements touchés et le risque principal.", "Ton ordre de travail et ton cahier de tests."],
  q1: [
    { id: "vlan-1", c: "B2.1.a", q: "Reformulez la demande en deux phrases. Qu'est-ce qui n'est pas dit et que vous demanderiez ?",
      seek: "Tu comprends le besoin avant de parler de technique, et tu repères ce qui manque.",
      weak: "« Il faut créer deux VLAN et configurer le trunk. »",
      strong: "« Deux publics extérieurs arrivent sur le réseau : les stagiaires ont droit aux supports et au web, les visiteurs au web seul. Je demanderais si les visiteurs auront aussi du Wi-Fi, combien de temps garder les traces de connexion, et si les stagiaires écrivent dans le partage ou le lisent seulement. »" },
    { id: "vlan-2", c: "B2.1.b", q: "Quels équipements modifiez-vous, et que risque un salarié pendant l'opération ?",
      seek: "Une étude d'impact complète : le switch, le routeur, la traduction d'adresses, la documentation. Le risque du trunk doit être cité.",
      weak: "« Je touche seulement au switch, donc aucun risque. »",
      strong: "« Le switch pour les VLAN et le trunk. Le routeur pour les passerelles, les listes et la traduction d'adresses, qui énumère les réseaux autorisés. Le geste risqué est le trunk : si je retape la liste sans `add`, je coupe les bureaux et mon propre accès. Je sauvegarde d'abord et je travaille avant 8 heures. »" },
    { id: "vlan-3", c: "B2.1.c", q: "Pourquoi des VLAN plutôt qu'un second switch ? Et pourquoi filtrer sur le routeur ?",
      seek: "Un choix comparé en coût, délai et qualité, et la différence entre séparer et filtrer.",
      weak: "« Les VLAN, c'est ce qui se fait en entreprise. »",
      strong: "« Un second switch coûte environ le prix d'un équipement, prend une prise et une place, et il faudrait quand même un routage. Les ports libres suffisent. Le VLAN sépare. Mais dès que le routeur relie les réseaux, tout passe : c'est la liste posée à l'entrée de chaque nouveau réseau qui applique la règle. »" },
    { id: "vlan-4", c: "B2.1.f", q: "Quels tests prouveront que la demande est tenue ? Citez-en un qui doit échouer.",
      seek: "Des tests préparés avant, avec un résultat attendu, et au moins autant de refus que d'accès.",
      weak: "« Je ferai des pings entre les postes. »",
      strong: "« Depuis la formation : partage 445 ouvert, web ouvert, SSH vers le switch refusé. Depuis les visiteurs : web ouvert, partage refusé, un bureau refusé. Depuis un bureau : tout comme avant. Le ping ne suffit pas, car ma liste laisse passer le web et bloque le ping. »" },
    { id: "vlan-5", c: "B2.1.b", q: "Nous changeons une contrainte : la salle sera aussi utilisée par des salariés le soir. Que changez-vous ?",
      seek: "Tu ajustes sans tout refaire, et tu gardes la règle : le droit suit la personne, pas la pièce.",
      weak: "« J'autorise la salle de formation vers tous les serveurs. »",
      strong: "« Je n'ouvre pas la salle. Soit les salariés viennent avec leur portable et le VLAN est attribué à la connexion par 802.1X, soit ils passent par le VPN. Dans l'heure prévue, je garde la règle stricte et je note cette évolution comme une seconde étape. »" },
  ],
  steps: [
    [5, "Vérifie le départ : un bureau ouvre le partage et un site. Sauvegarde les deux configurations."],
    [10, "Switch : crée les VLAN 50 et 70, range les ports, protège-les, ajoute les VLAN au trunk avec `add`."],
    [10, "Routeur : crée les deux sous-interfaces. Teste une passerelle avant de filtrer quoi que ce soit."],
    [5, "Ajoute les deux réseaux à la traduction d'adresses. Teste le web depuis chaque réseau."],
    [12, "Écris les deux listes, relis-les à voix haute, puis pose-les à l'entrée des sous-interfaces."],
    [10, "Passe tous les tests, refus compris. Lis les compteurs des listes."],
    [8, "Enregistre, exporte, complète le plan d'adressage et le schéma."],
  ],
  ref: [
    { t: "Avant de commencer, sur les deux équipements", code: `show interfaces trunk
show ip interface brief
copy running-config flash:avant-formation.cfg` },
    { t: "Switch", code: `configure terminal
vlan 50
 name FORMATION
vlan 70
 name VISITEURS
interface range gi1/0/5-8
 description Salle de formation
 switchport mode access
 switchport access vlan 50
 spanning-tree portfast
 spanning-tree bpduguard enable
interface gi1/0/11
 description Prise visiteurs, accueil
 switchport mode access
 switchport access vlan 70
 spanning-tree portfast
 spanning-tree bpduguard enable
interface gi1/0/23
 switchport trunk allowed vlan add 50,70
end
show interfaces trunk
write memory`, note: "Adapte les noms des ports à ton modèle : un Catalyst 2960 dit souvent `fa0/5`." },
    { t: "Routeur : passerelles et traduction", code: `configure terminal
interface gi0/0/1.50
 encapsulation dot1Q 50
 ip address 10.10.50.1 255.255.255.0
 ip nat inside
interface gi0/0/1.70
 encapsulation dot1Q 70
 ip address 10.10.70.1 255.255.255.0
 ip nat inside
exit
ip access-list standard NAT-AURORA
 permit 10.10.50.0 0.0.0.255
 permit 10.10.70.0 0.0.0.255
end`, note: "`NAT-AURORA` est le nom de la liste dans le cours. Cherche celui de ton routeur avec `show running-config | include ip nat`." },
    { t: "Routeur : les deux listes", code: `configure terminal
ip access-list extended FORMATION
 permit udp any host 10.10.20.53 eq 53
 permit tcp any host 10.10.20.11 eq 445
 deny ip any 10.10.0.0 0.0.255.255
 permit tcp any any eq 80
 permit tcp any any eq 443
ip access-list extended VISITEURS
 permit udp any host 10.10.20.53 eq 53
 deny ip any 10.10.0.0 0.0.255.255
 permit tcp any any eq 80
 permit tcp any any eq 443
interface gi0/0/1.50
 ip access-group FORMATION in
interface gi0/0/1.70
 ip access-group VISITEURS in
end
show access-lists
write memory` },
    { t: "Essais depuis un poste Windows de la salle", code: `Test-NetConnection 10.10.20.11 -Port 445
Test-NetConnection 10.10.99.1 -Port 22
nslookup srv-fichiers
curl.exe -I https://www.debian.org` },
  ],
  traps: [
    "`switchport trunk allowed vlan 50,70` sans `add` remplace la liste : les bureaux tombent aussitôt.",
    "Une fois la liste posée, la passerelle ne répond plus au ping depuis la salle. C'est normal : `deny ip any 10.10.0.0` la couvre aussi. Teste la passerelle avant.",
    "Le web ne marche pas alors que tout le reste est bon ? Relis la liste de traduction d'adresses : elle énumère les réseaux.",
    "Le jour où les postes passeront en DHCP, il faudra une ligne `permit udp any eq bootpc any eq bootps` en tête de liste et un relais `ip helper-address`.",
  ],
  tests: [
    ["Depuis la salle : `Test-NetConnection 10.10.20.11 -Port 445`", "`TcpTestSucceeded : True`", "Capture, avec l'adresse du poste visible"],
    ["Depuis la salle : ouvrir un site en HTTPS", "La page s'affiche", "Capture"],
    ["Depuis la salle : port 22 du switch ou du routeur", "`TcpTestSucceeded : False`", "Capture, et compteur `deny` qui augmente"],
    ["Depuis la prise visiteurs : partage 445, puis un site web", "Refusé, puis ouvert", "Deux captures"],
    ["Depuis un bureau : partage et web", "Ouverts, comme avant", "Capture faite avant et après"],
    ["Redémarrage du switch", "Les VLAN et les ports sont toujours là", "`show vlan brief` après le redémarrage"],
  ],
  q2: [
    { id: "vlan-6", c: "B2.2.a", q: "Montrez-nous où passe un paquet, de la salle de formation au serveur de fichiers.",
      seek: "Tu suis le trajet réel : port d'accès, trunk, sous-interface, liste, retour par le même câble.",
      weak: "« Il va du VLAN 50 au VLAN 20. »",
      strong: "« Le poste voit que 10.10.20.11 n'est pas dans son réseau et l'envoie à sa passerelle. Le switch ajoute l'étiquette 50 sur le trunk. Le routeur le reçoit sur la sous-interface .50, la liste l'accepte, il ressort par la .20 avec l'étiquette 20. Voici `show access-lists` : la ligne 445 compte les paquets. »" },
    { id: "vlan-7", c: "B2.3.d", q: "Demain matin, plus personne n'a internet dans les bureaux. Que regardez-vous en premier ?",
      seek: "Une méthode : ce qui a changé, un test par couche, un retour arrière prêt.",
      weak: "« Je redémarre le routeur. »",
      strong: "« Je pars de ce qui a changé hier : le trunk et la traduction. `show interfaces trunk` dit si le VLAN 10 passe encore. Si oui, je teste la passerelle, puis le nom, puis le site. Si je ne trouve pas en dix minutes, je recharge la configuration d'avant et je préviens Karim. »" },
    { id: "vlan-8", c: "B2.2.f", q: "Comment avez-vous évité une coupure pour les salariés ?",
      seek: "Un ordre de travail réfléchi, avec une sauvegarde et un retour arrière.",
      weak: "« Ça n'a pas coupé, j'ai eu de la chance. »",
      strong: "« J'ai ajouté sans remplacer : VLAN neufs, sous-interfaces neuves, trunk modifié avec `add`. Les listes ne sont posées que sur les nouveaux réseaux. Mon poste de contrôle dans les bureaux envoyait un ping continu : aucun paquet perdu. »" },
    { id: "vlan-9", c: "B2.3.e", q: "Qu'amélioreriez-vous avec une journée de plus ?",
      seek: "Un regard critique, avec des priorités, et non une liste de technologies.",
      weak: "« Je mettrais des équipements plus puissants. »",
      strong: "« D'abord le DHCP des deux réseaux, car des adresses fixes sur douze postes ne tiendront pas. Ensuite l'envoi des refus vers le serveur de journaux. Enfin les ports inutilisés, à éteindre un par un et à noter dans le plan. »" },
  ],
};
})(typeof window !== 'undefined' ? window : globalThis);

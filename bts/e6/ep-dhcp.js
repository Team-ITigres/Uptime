/* Épreuve 2 : DHCP et DNS. Réglages de Kea et de BIND vérifiés dans courses/btsservices (missions 2, 4 et 8), variante Windows : mission 7. */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e6 = B.e6 || {};
B.e6["ep-dhcp"] = {
  lab: {
    need: ["Un serveur Debian 13 sans bureau graphique, un poste client, ton pare-feu. Le tout sur un réseau de labo séparé de ta maison."],
    start: [
      "Réseau du stand : `10.10.10.0/24`. Pare-feu en `10.10.10.1` : il donne l'accès à internet et répond aux demandes de noms.",
      "Serveur `srv-stand` en adresse fixe, `10.10.10.5`. Aucun service installé, sauf SSH.",
      "Un poste client en adresse automatique. Une seconde VM joue la caisse : note son adresse MAC.",
      "Coupe le DHCP que le pare-feu fait peut-être déjà sur ce réseau (menu Services d'OPNsense). Prends un instantané des VM.",
    ],
    adapt: "Tu préfères Windows Server ? La même épreuve se fait avec les rôles DNS et DHCP : les commandes sont dans la dernière partie du corrigé.",
  },
  ctx: [
    "Les jours de match, Aurora ouvre un stand au stade : une caisse, une imprimante, et une vingtaine de tablettes et de portables prêtés aux vendeurs.",
    "Aujourd'hui, chaque appareil est réglé à la main à partir d'une feuille plastifiée. Samedi, deux vendeurs ont tapé la même adresse. La caisse est tombée une demi-heure.",
  ],
  exist: [
    "Un petit serveur Debian 13, `srv-stand`, en 10.10.10.5.",
    "Un pare-feu en 10.10.10.1, qui donne accès à internet et relaie les demandes de noms.",
    "Une vingtaine d'appareils en adresse fixe, sans inventaire.",
    "Une page interne d'aide aux vendeurs, sur `srv-stand`, que tout le monde ouvre par son adresse.",
  ],
  need: [
    "Un appareil qu'on allume doit marcher sans réglage.",
    "La caisse doit garder toujours la même adresse : le logiciel de paiement la connaît.",
    "Les vendeurs ouvrent la page d'aide par un nom facile, `aide`.",
    "Deux appareils ne doivent plus jamais avoir la même adresse.",
  ],
  limits: [
    "Le stand ouvre six heures, puis tout est rangé : les adresses doivent vite redevenir libres.",
    "Aucun achat de licence.",
    "Le vendeur chef de stand n'est pas informaticien : il lui faut une fiche d'une page.",
    "Les anciennes adresses fixes, de .10 à .40, disparaîtront peu à peu, pas samedi.",
  ],
  out: ["Le plan d'adressage : fixes, réservées, distribuées.", "Ton choix de logiciels et ses raisons.", "Le cahier de tests, avec le cas de la double adresse."],
  q1: [
    { id: "dhcp-1", c: "B2.1.a", q: "Quelle est la vraie cause de la panne de samedi ?",
      seek: "Tu distingues le symptôme, la cause directe et la cause de fond.",
      weak: "« Un vendeur s'est trompé en tapant. »",
      strong: "« La cause directe est une adresse en double. La cause de fond est que chacun choisit son adresse sur une feuille. Tant que c'est manuel, cela reviendra. Il faut donc un service qui attribue et qui retient, et une plage qui évite les anciennes adresses fixes. »" },
    { id: "dhcp-2", c: "B2.1.c", q: "Pourquoi un serveur Debian plutôt que le DHCP du pare-feu ou un serveur Windows ?",
      seek: "Une comparaison honnête : le pare-feu suffirait peut-être, à toi de dire ce que tu gagnes et ce que tu perds.",
      weak: "« Linux est plus sécurisé que Windows. »",
      strong: "« Le pare-feu ferait l'affaire pour les adresses. Mais il faut aussi une zone de noms à nous, et `srv-stand` est déjà là, déjà payé. Windows Server ferait très bien les deux, avec une licence que le stand ne justifie pas. Le défaut de mon choix : si ce serveur tombe, les nouveaux appareils n'ont plus d'adresse. Je le dis dans le dossier. »" },
    { id: "dhcp-3", c: "B2.1.d", q: "Quelle durée de bail choisissez-vous, et pourquoi ?",
      seek: "Un chiffre relié au besoin, et l'effet d'un bail trop court ou trop long.",
      weak: "« Je laisse la valeur par défaut. »",
      strong: "« Deux heures. Le stand dure six heures et les appareils changent souvent de mains. Un bail de huit jours garderait les adresses d'appareils déjà rangés. Avec quelques minutes, le moindre arrêt du serveur se verrait. Avec deux heures, un poste demande à prolonger au bout d'une heure : le serveur peut redémarrer sans gêner. »" },
    { id: "dhcp-4", c: "B2.1.f", q: "Comment prouverez-vous qu'il n'y a qu'un seul DHCP sur le réseau ?",
      seek: "Tu connais le risque du serveur oublié, et tu sais le voir.",
      weak: "« Je n'en ai installé qu'un, donc c'est bon. »",
      strong: "« J'arrête mon service, je libère l'adresse du poste et j'en redemande une. S'il en reçoit une quand même, un autre serveur répond, souvent le pare-feu ou une box. `ipconfig /all` donne son adresse à la ligne Serveur DHCP. »" },
    { id: "dhcp-5", c: "B2.1.a", q: "Nous ajoutons une demande : des visiteurs voudront aussi se connecter au stand. Que répondez-vous ?",
      seek: "Tu refuses de mélanger, sans fermer la porte, et tu proposes une suite réaliste.",
      weak: "« Il reste des adresses dans la plage, donc oui. »",
      strong: "« Pas sur ce réseau : la caisse y est. Un visiteur aurait une adresse voisine de la sienne. Il faut un réseau à part, avec sa propre plage et une règle qui laisse seulement le web. Ce n'est pas faisable proprement dans l'heure. Je livre le stand, et je propose la zone visiteurs comme étape suivante. »" },
  ],
  steps: [
    [5, "Vérifie le départ : adresse du serveur, accès à internet, aucun autre DHCP sur le réseau."],
    [12, "Installe Kea, écris la configuration, contrôle-la avec `-t`, redémarre le service."],
    [8, "Prends une adresse sur le poste. Vérifie la plage, la passerelle, le DNS et la durée."],
    [5, "Réserve l'adresse de la caisse et vérifie qu'elle la reçoit."],
    [15, "Installe BIND, déclare la zone, écris le fichier de zone, contrôle et recharge."],
    [10, "Passe le cahier de tests, avec un redémarrage du serveur."],
    [5, "Écris la fiche d'une page pour le chef de stand."],
  ],
  ref: [
    { t: "Serveur : installer Kea", code: `sudo -i
apt update
apt install -y kea-dhcp4-server
ip -br a
cp /etc/kea/kea-dhcp4.conf /etc/kea/kea-dhcp4.conf.orig
nano /etc/kea/kea-dhcp4.conf`, note: "`ip -br a` donne le nom de la carte : souvent `ens18` sous Proxmox, `enp0s3` sous VirtualBox. Reporte-le dans le fichier." },
    { t: "/etc/kea/kea-dhcp4.conf", code: `{
  "Dhcp4": {
    "interfaces-config": { "interfaces": [ "ens18" ] },
    "valid-lifetime": 7200,
    "subnet4": [
      {
        "id": 1,
        "subnet": "10.10.10.0/24",
        "pools": [ { "pool": "10.10.10.100 - 10.10.10.180" } ],
        "option-data": [
          { "name": "routers", "data": "10.10.10.1" },
          { "name": "domain-name-servers", "data": "10.10.10.5" },
          { "name": "domain-name", "data": "stand.aurora-sport.fr" }
        ],
        "reservations": [
          { "hw-address": "aa:bb:cc:dd:ee:08", "ip-address": "10.10.10.8", "hostname": "caisse" }
        ]
      }
    ]
  }
}`, note: "Remplace l'adresse MAC par celle de ta caisse. Tant que BIND n'est pas prêt, mets `10.10.10.1` comme serveur de noms, puis change-le à la fin." },
    { t: "Contrôler et démarrer Kea", code: `kea-dhcp4 -t /etc/kea/kea-dhcp4.conf
systemctl restart kea-dhcp4-server
systemctl is-enabled kea-dhcp4-server
journalctl -u kea-dhcp4-server -n 15
cat /var/lib/kea/kea-leases4.csv` },
    { t: "Installer BIND", code: `apt install -y bind9 bind9-dnsutils
cp /etc/bind/named.conf.options /etc/bind/named.conf.options.orig` },
    { t: "/etc/bind/named.conf.local", code: `zone "stand.aurora-sport.fr" {
    type primary;
    file "/etc/bind/db.stand";
};` },
    { t: "/etc/bind/named.conf.options", code: `options {
    directory "/var/cache/bind";
    forwarders { 10.10.10.1; };
    allow-recursion { 127.0.0.1; 10.10.10.0/24; };
    dnssec-validation auto;
    listen-on { 127.0.0.1; 10.10.10.5; };
    listen-on-v6 { none; };
};` },
    { t: "/etc/bind/db.stand", code: `$TTL 3600
@          IN SOA  srv-stand.stand.aurora-sport.fr. admin.aurora-sport.fr. (
                   2027031501 ; numéro de série
                   3600       ; refresh
                   900        ; retry
                   1209600    ; expire
                   3600 )     ; réponse négative
@          IN NS   srv-stand.stand.aurora-sport.fr.
srv-stand  IN A    10.10.10.5
caisse     IN A    10.10.10.8
aide       IN CNAME srv-stand` },
    { t: "Contrôler BIND", code: `named-checkconf
named-checkzone stand.aurora-sport.fr /etc/bind/db.stand
systemctl restart named
dig @10.10.10.5 +short aide.stand.aurora-sport.fr
dig @10.10.10.5 +short www.debian.org` },
    { t: "Poste Windows", code: `ipconfig /release
ipconfig /renew
ipconfig /all
nslookup aide.stand.aurora-sport.fr
ping aide` },
    { t: "Variante Windows Server 2025", code: `Install-WindowsFeature DNS, DHCP -IncludeManagementTools
Add-DnsServerPrimaryZone -Name "stand.aurora-sport.fr" -ZoneFile "stand.aurora-sport.fr.dns"
Add-DnsServerResourceRecordA -ZoneName "stand.aurora-sport.fr" -Name "srv-stand" -IPv4Address 10.10.10.5
Add-DnsServerResourceRecordA -ZoneName "stand.aurora-sport.fr" -Name "caisse" -IPv4Address 10.10.10.8
Add-DnsServerResourceRecordCName -ZoneName "stand.aurora-sport.fr" -Name "aide" -HostNameAlias "srv-stand.stand.aurora-sport.fr"
Set-DnsServerForwarder -IPAddress 10.10.10.1
Add-DhcpServerv4Scope -Name "Stand" -StartRange 10.10.10.100 -EndRange 10.10.10.180 -SubnetMask 255.255.255.0 -LeaseDuration 02:00:00
Set-DhcpServerv4OptionValue -ScopeId 10.10.10.0 -Router 10.10.10.1 -DnsServer 10.10.10.5 -DnsDomain "stand.aurora-sport.fr"
Add-DhcpServerv4Reservation -ScopeId 10.10.10.0 -IPAddress 10.10.10.8 -ClientId "aa-bb-cc-dd-ee-08" -Description "Caisse"`, note: "Si ce serveur est membre d'un domaine, il faut aussi autoriser le DHCP dans l'annuaire : `Add-DhcpServerInDC`." },
  ],
  traps: [
    "Une virgule oubliée ou en trop dans le fichier de Kea : `kea-dhcp4 -t` donne la ligne et la colonne. Ne redémarre jamais sans ce contrôle.",
    "Dans la zone, un nom complet sans point final est complété une seconde fois : `srv-stand.stand.aurora-sport.fr.stand.aurora-sport.fr`.",
    "Zone modifiée, réponse ancienne ? Le numéro de série n'a pas augmenté, ou le poste garde l'ancienne réponse : `ipconfig /flushdns`.",
    "La plage distribuée doit éviter les anciennes adresses fixes, de .10 à .40, et l'adresse réservée.",
  ],
  tests: [
    ["Poste : `ipconfig /release`, puis `/renew`, puis `/all`", "Adresse entre .100 et .180, passerelle .1, DNS .5, serveur DHCP 10.10.10.5, bail de 2 h", "Capture"],
    ["Caisse : redemander une adresse deux fois", "Toujours 10.10.10.8", "Capture, et ligne du fichier des baux"],
    ["Poste : `nslookup aide.stand.aurora-sport.fr`", "Alias de srv-stand, 10.10.10.5", "Capture"],
    ["Poste : `nslookup www.debian.org`", "Une adresse publique", "Capture"],
    ["Arrêter Kea, puis `/release` et `/renew`", "Aucune adresse reçue : il n'y a pas d'autre serveur", "Capture du message d'erreur"],
    ["Redémarrer `srv-stand`, puis redemander une adresse", "Tout refonctionne sans rien toucher", "`systemctl is-active kea-dhcp4-server named`"],
  ],
  q2: [
    { id: "dhcp-6", c: "B2.2.a", q: "Décrivez les échanges entre le poste et le serveur quand il demande une adresse.",
      seek: "Les quatre messages, dans l'ordre, avec ce que chacun apporte.",
      weak: "« Le poste demande une adresse et le serveur la donne. »",
      strong: "« Le poste diffuse un Discover : y a-t-il un serveur ? Le serveur propose une adresse, c'est l'Offer. Le poste la demande officiellement avec un Request, diffusé lui aussi, pour que les autres serveurs sachent qu'ils ne sont pas choisis. Le serveur confirme par un Ack, avec la durée et les options. Je peux le montrer avec Wireshark, filtre `dhcp`. »" },
    { id: "dhcp-7", c: "B2.2.b", q: "Votre serveur tombe à la mi-temps. Que se passe-t-il, minute par minute ?",
      seek: "Tu connais le comportement réel d'un bail, et tu proposes un mode dégradé.",
      weak: "« Plus personne n'a de réseau. »",
      strong: "« Les appareils déjà connectés gardent leur adresse jusqu'à la fin du bail, au plus deux heures. Les nouveaux n'en reçoivent pas. En revanche les noms ne répondent plus tout de suite, sauf ceux déjà retenus par les postes. Mode dégradé : j'annonce le pare-feu comme second serveur de noms pour garder internet, en sachant qu'il ne connaît pas nos noms internes. Et la caisse a sa fiche avec l'adresse écrite. »" },
    { id: "dhcp-8", c: "B2.2.d", q: "Lisez-nous votre fiche pour le chef de stand.",
      seek: "Un écrit adapté au lecteur : des gestes, pas de vocabulaire technique, un numéro à appeler.",
      weak: "« Vérifier l'état du service kea-dhcp4-server avec systemctl. »",
      strong: "« Un appareil ne se connecte pas : coupez le Wi-Fi, comptez jusqu'à dix, rallumez. Toujours rien : regardez si le boîtier noir a sa lumière verte. S'il est éteint, rallumez-le et attendez trois minutes. Sinon, appelez le support et dites quel appareil et depuis quand. »" },
    { id: "dhcp-9", c: "B2.3.c", q: "Comment savoir, lundi, quels appareils étaient connectés samedi ?",
      seek: "Tu connais tes journaux, leurs limites et la règle sur la durée de conservation.",
      weak: "« C'est dans le serveur. »",
      strong: "« Le fichier des baux donne l'adresse, la carte et l'heure, et le journal garde chaque attribution. Je les copie vers le serveur de journaux, car le stand est rangé le soir. Ces traces concernent des personnes : on fixe une durée, on limite qui les lit, et on le dit aux vendeurs. »" },
  ],
};
})(typeof window !== 'undefined' ? window : globalThis);

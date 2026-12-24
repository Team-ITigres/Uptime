/* Épreuve 8 : VPN. WireGuard et nftables vérifiés dans courses/btsvpn (missions 4 et 5), menus d'OPNsense dans courses/btsparefeu (mission 4). */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e6 = B.e6 || {};
B.e6["ep-vpn"] = {
  lab: {
    need: ["Ton pare-feu OPNsense avec un réseau interne et une DMZ, un serveur de fichiers, une Debian 13 pour le VPN, et un poste placé côté extérieur."],
    start: [
      "OPNsense : interne `10.10.10.1/24`, DMZ `10.10.20.1/24`, extérieur relié au réseau de ta maison, qui joue internet.",
      "Serveur de fichiers en `10.10.10.10` : un partage `Commerce` (TCP 445) et le bureau à distance ouvert (TCP 3389), pour avoir quelque chose à refuser.",
      "`vpn01`, une Debian 13 à jour en `10.10.20.22`, dans la DMZ.",
      "Un portable ou une VM sur le réseau de la maison. Sur l'interface WAN d'OPNsense, retire le blocage des réseaux privés, seulement dans le labo.",
      "Sauvegarde la configuration du pare-feu et prends un instantané de `vpn01`.",
    ],
    adapt: "OPNsense sait faire WireGuard lui-même. Le corrigé utilise une Debian à part, comme dans {btsvpn} : tu vois mieux ce qui relève du tunnel, du routage et du filtrage. Les deux choix se défendent.",
  },
  ctx: [
    "Clara Besson, commerciale chez Aurora, passe trois jours par semaine en déplacement. Elle a besoin du dossier `Commerce` pour ses devis.",
    "En attendant, elle s'envoie les fichiers sur sa messagerie personnelle. Karim l'a découvert vendredi. Il veut une solution propre lundi, et rien de plus que ce dont elle a besoin.",
  ],
  exist: [
    "Un pare-feu OPNsense : réseau interne, DMZ, internet.",
    "Un serveur de fichiers interne, 10.10.10.10.",
    "Une machine Debian neuve, `vpn01`, dans la DMZ, en 10.10.20.22.",
    "Un portable Windows 11 fourni par Aurora, avec disque chiffré.",
  ],
  need: [
    "Clara ouvre le dossier Commerce depuis n'importe où.",
    "Elle n'atteint rien d'autre : ni les autres serveurs, ni le bureau à distance.",
    "Un portable volé doit pouvoir être coupé en une minute, sans gêner les autres.",
    "Sa visioconférence ne doit pas passer par Aurora.",
  ],
  limits: [
    "Un seul port ouvert côté internet.",
    "Le partage de fichiers ne doit jamais être exposé directement.",
    "Aucune clé privée ne circule par messagerie.",
  ],
  out: ["Le schéma du trajet, du portable au dossier.", "Le plan des adresses du tunnel.", "La liste de ce qui doit marcher et de ce qui doit être refusé."],
  q1: [
    { id: "vpn-1", c: "B2.1.a", q: "Que se passe-t-il aujourd'hui avec sa messagerie personnelle, et pourquoi est-ce un problème ?",
      seek: "Le contexte juridique et humain, sans accuser la salariée.",
      weak: "« Elle n'a pas le droit, il faut la sanctionner. »",
      strong: "« Des devis avec des noms de clients sortent chez un fournisseur avec qui Aurora n'a pas de contrat. Aurora reste responsable de ces données et ne peut plus les effacer. Clara a contourné parce qu'elle n'avait pas de solution : c'est à nous de lui en donner une plus simple que le contournement. »" },
    { id: "vpn-2", c: "B2.1.c", q: "Pourquoi WireGuard ? Citez une limite.",
      seek: "Une comparaison avec IPsec ou OpenVPN, et un défaut assumé.",
      weak: "« C'est le plus moderne et le plus rapide. »",
      strong: "« Peu de réglages, donc peu d'erreurs, et un seul port UDP. Il reconnecte seul quand Clara change de réseau. Sa limite : il reconnaît une machine par sa clé, pas une personne. Il n'y a ni mot de passe ni second facteur. Je compense par le disque chiffré et la session du portable. Entre deux sites avec des équipements de marques différentes, je prendrais plutôt IPsec. »" },
    { id: "vpn-3", c: "B2.1.b", q: "Pourquoi placer `vpn01` dans la DMZ ?",
      seek: "Une machine jointe depuis internet ne doit pas être au milieu du réseau interne.",
      weak: "« Parce qu'il y avait de la place. »",
      strong: "« Elle reçoit des paquets d'internet. Si elle est compromise, le pare-feu reste entre elle et le réseau interne. Et tout ce qui sort du tunnel repasse par ce pare-feu : j'ai un second contrôle et un journal. Il faut en échange une route de retour vers le réseau du tunnel. »" },
    { id: "vpn-4", c: "B2.1.f", q: "Quel test montrera que l'accès est limité ?",
      seek: "Des refus, testés depuis le tunnel, sur la même machine et sur d'autres.",
      weak: "« Je vérifie qu'elle ouvre son dossier. »",
      strong: "« Depuis le portable, tunnel actif : 445 sur le serveur de fichiers, ouvert. 3389 sur la même machine, refusé : cela prouve que je filtre par service. Un autre serveur, refusé. La page du pare-feu, refusée. Puis tunnel coupé : 445 refusé aussi, ce qui prouve qu'il n'y a pas d'autre chemin. »" },
    { id: "vpn-5", c: "B2.1.b", q: "Et si dix commerciaux en ont besoin le mois prochain ?",
      seek: "Tu sais ce qui passe à l'échelle et ce qui ne passe pas.",
      weak: "« Je copie la configuration de Clara sur leurs portables. »",
      strong: "« Surtout pas : une clé par appareil, sinon je ne peux plus en couper un seul. Techniquement, dix pairs ne posent aucun problème. Je réserve une plage d'adresses par métier, pour écrire une règle par groupe et non par personne. Et je tiens un registre : qui, quel appareil, quelle clé, depuis quand. »" },
  ],
  steps: [
    [5, "Vérifie l'existant et sauvegarde la configuration du pare-feu."],
    [12, "`vpn01` : installe WireGuard, fabrique les clés, écris le fichier, active le relais des paquets."],
    [8, "Portable : crée le tunnel dans l'application, échange seulement les clés publiques."],
    [12, "Pare-feu : transfert du port, route de retour, règle de la DMZ vers le serveur de fichiers."],
    [10, "`vpn01` : écris le filtrage, contrôle-le, active-le."],
    [8, "Passe les tests, refus compris, puis redémarre `vpn01` et recommence."],
    [5, "Remplis le registre et la fiche de connexion pour Clara."],
  ],
  ref: [
    { t: "vpn01 : installer et fabriquer les clés", code: `sudo -i
apt update
apt install -y wireguard nftables
cd /etc/wireguard
umask 077
wg genkey | tee prive.key | wg pubkey > public.key
cat public.key` },
    { t: "vpn01 : /etc/wireguard/wg0.conf", code: `[Interface]
Address = 10.10.90.1/24
ListenPort = 51820
PrivateKey = CLE_PRIVEE_DE_VPN01

[Peer]
# Portable de Clara Besson
PublicKey = CLE_PUBLIQUE_DU_PORTABLE
AllowedIPs = 10.10.90.3/32` },
    { t: "vpn01 : relais et démarrage", code: `echo "net.ipv4.ip_forward = 1" > /etc/sysctl.d/70-vpn.conf
sysctl --system
systemctl enable --now wg-quick@wg0
ls -l /etc/wireguard
wg show` },
    { t: "Portable : application WireGuard, « Ajouter un tunnel »", code: `[Interface]
PrivateKey = DEJA_REMPLIE_PAR_L_APPLICATION
Address = 10.10.90.3/32

[Peer]
PublicKey = CLE_PUBLIQUE_DE_VPN01
Endpoint = ADRESSE_WAN_DU_PARE_FEU:51820
AllowedIPs = 10.10.10.10/32, 10.10.90.1/32
PersistentKeepalive = 25`, note: "Choisis « Ajouter un tunnel vide » : la clé privée est créée sur le portable et n'en sort pas. `AllowedIPs` dit ce qui passe par le tunnel. Le reste, dont la visio, garde le chemin normal." },
    { t: "Pare-feu OPNsense", list: [
      "Pare-feu / NAT / Transfert de port : interface WAN, protocole UDP, destination WAN address, port 51820, vers 10.10.20.22, port 51820, avec la règle associée.",
      "Système / Passerelles / Configuration : une passerelle sur l'interface DMZ, adresse 10.10.20.22.",
      "Système / Routes / Configuration : réseau 10.10.90.0/24 par cette passerelle. Sans elle, les réponses ne reviennent pas.",
      "Pare-feu / Règles / DMZ : autoriser TCP, source 10.10.90.0/24, destination 10.10.10.10, port 445. Place-la au-dessus des blocages vers les réseaux internes.",
      "Applique après chaque page.",
    ] },
    { t: "vpn01 : /etc/nftables.conf", code: `#!/usr/sbin/nft -f

flush ruleset

table inet filter {
    chain forward {
        type filter hook forward priority filter; policy drop;
        ct state established,related accept

        # Clara Besson : le dossier Commerce, rien d'autre
        ip saddr 10.10.90.3 ip daddr 10.10.10.10 tcp dport 445 accept

        log prefix "vpn-refus: " drop
    }
}` },
    { t: "Contrôler, activer, puis tester depuis le portable", code: String.raw`# sur vpn01
nft -c -f /etc/nftables.conf
systemctl enable nftables
systemctl restart nftables
journalctl -k | grep vpn-refus

# sur le portable, en PowerShell
Test-NetConnection 10.10.10.10 -Port 445
Test-NetConnection 10.10.10.10 -Port 3389
dir \\10.10.10.10\Commerce` },
    { t: "Couper un portable volé, sur vpn01", code: `wg set wg0 peer CLE_PUBLIQUE_DU_PORTABLE remove
nano /etc/wireguard/wg0.conf`, note: "La première ligne coupe tout de suite. La seconde retire le bloc `[Peer]` du fichier, sinon l'accès revient au prochain redémarrage." },
  ],
  traps: [
    "`wg show` sans « latest handshake » : le paquet n'arrive pas. Vérifie le port UDP, le transfert, et les clés publiques, souvent inversées.",
    "Liaison établie mais dossier muet : c'est le routage ou le filtrage, plus le tunnel. Teste le relais, puis la route de retour, puis les règles.",
    "`AllowedIPs` sur le portable n'est pas une sécurité : la personne peut le modifier. Le vrai refus est écrit sur `vpn01` et sur le pare-feu.",
    "Teste depuis l'extérieur du pare-feu. Un essai depuis le réseau interne ne prouve rien.",
  ],
  tests: [
    ["Tunnel actif, `wg show` sur `vpn01`", "Une liaison récente avec 10.10.90.3", "Sortie de la commande"],
    ["Portable : ouvrir `\\\\10.10.10.10\\Commerce`", "Le dossier s'ouvre, un fichier se crée", "Capture, avec l'adresse du tunnel"],
    ["Portable : port 3389 de la même machine", "Refusé", "Capture, et ligne « vpn-refus »"],
    ["Portable, tunnel coupé : port 445", "Refusé", "Capture"],
    ["Adresse publique vue par un site web, tunnel actif puis coupé", "La même : internet ne passe pas par Aurora", "Deux captures"],
    ["Redémarrer `vpn01`", "Le tunnel et les refus reviennent seuls", "Les deux premiers tests, refaits"],
  ],
  q2: [
    { id: "vpn-6", c: "B2.2.a", q: "Suivez un paquet, du portable jusqu'au dossier, puis son retour.",
      seek: "Chaque saut, avec ce qui est chiffré et ce qui ne l'est plus.",
      weak: "« Il passe dans le tunnel et arrive au serveur. »",
      strong: "« Le portable chiffre le paquet et l'envoie en UDP 51820 à l'adresse publique. Le pare-feu le transfère à vpn01, qui le déchiffre. Il vérifie ses règles et le renvoie au pare-feu, qui vérifie les siennes, puis au serveur. La réponse revient au pare-feu, qui connaît la route vers 10.10.90.0/24 par vpn01. Entre vpn01 et le serveur, seul SMB protège encore le contenu, s'il est chiffré. »" },
    { id: "vpn-7", c: "B2.3.a", q: "Clara appelle : on lui a volé son portable. Que faites-vous, dans l'ordre ?",
      seek: "Couper d'abord, prévenir, puis évaluer. La trace et l'obligation légale ne sont pas oubliées.",
      weak: "« Je change la clé du serveur. »",
      strong: "« Je retire son pair sur vpn01 : une ligne, les autres ne remarquent rien. Je désactive son compte, je note l'heure. Je regarde dans les journaux si le tunnel a servi après le vol. Je préviens Karim et la personne chargée des données personnelles : si des données sont touchées, un délai de 72 heures court pour la CNIL. Le disque est chiffré, ce qui réduit beaucoup le risque. »" },
    { id: "vpn-8", c: "B2.2.e", q: "Pourquoi filtrer deux fois, sur `vpn01` et sur le pare-feu ?",
      seek: "Deux rôles différents, et ce qu'il se passe si l'un des deux est mal réglé.",
      weak: "« Deux protections valent mieux qu'une. »",
      strong: "« Elles ne disent pas la même chose. vpn01 sait quel appareil parle : il porte la règle de Clara. Le pare-feu protège le réseau interne contre toute la zone, même si vpn01 est compromis. Le défaut est l'entretien : un nouveau besoin se règle à deux endroits, et c'est écrit dans la procédure. »" },
    { id: "vpn-9", c: "B2.2.d", q: "Montrez la fiche que vous remettez à Clara.",
      seek: "Une page, ses gestes, ses mots, et quoi faire en cas de vol.",
      weak: "« Je lui donne le fichier de configuration. »",
      strong: "« Trois gestes : ouvrir WireGuard, cliquer sur Activer, ouvrir le raccourci Commerce. Si le dossier ne s'ouvre pas : vérifier qu'un site web s'ouvre, désactiver puis réactiver, sinon appeler. En rouge : portable perdu ou volé, appeler tout de suite, même la nuit. Et une phrase : n'envoyez plus de fichiers sur votre messagerie personnelle. »" },
  ],
};
})(typeof window !== 'undefined' ? window : globalThis);

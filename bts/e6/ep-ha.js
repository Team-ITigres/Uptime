/* Épreuve 7 : haute disponibilité. HAProxy et Keepalived vérifiés dans courses/btsha (missions 2, 5 et 8). */
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e6 = B.e6 || {};
B.e6["ep-ha"] = {
  lab: {
    need: ["Quatre petites Debian 13 sans bureau graphique : deux serveurs web et deux répartiteurs. 512 Mo de mémoire chacune suffisent. Plus un poste pour les essais."],
    start: [
      "`web01`, `10.10.10.41`, et `web02`, `10.10.10.42` : un serveur web, avec une page qui affiche le nom de la machine.",
      "`lb01`, `10.10.10.31` : HAProxy installé et réglé, qui partage les visites entre les deux.",
      "`lb02`, `10.10.10.32` : une Debian à jour, sans rien.",
      "Le poste d'essai ouvre `http://10.10.10.31/`. Prends un instantané des quatre VM.",
    ],
    adapt: "Sur un seul PC, les quatre VM partagent le même matériel : si le PC s'éteint, tout s'éteint. C'est une bonne maquette, pas une vraie haute disponibilité. Dis-le toi-même.",
  },
  ctx: [
    "L'intranet d'Aurora sert à prendre les commandes des clubs. Il y a six mois, après une panne, l'entreprise a mis deux serveurs web derrière un répartiteur de charge.",
    "La semaine dernière, le répartiteur a redémarré tout seul après une mise à jour. L'intranet a disparu quatre minutes, alors que les deux serveurs web allaient très bien.",
  ],
  exist: [
    "Deux serveurs web identiques, `web01` et `web02`.",
    "Un répartiteur HAProxy, `lb01`, en 10.10.10.31. Tous les postes utilisent cette adresse.",
    "Une seconde machine Debian, `lb02`, libre.",
    "La base de données est sur une autre machine, hors du sujet d'aujourd'hui.",
  ],
  need: [
    "La panne d'un répartiteur ne doit plus arrêter l'intranet plus de dix secondes.",
    "Même chose si c'est seulement le service HAProxy qui s'arrête, machine allumée.",
    "Les postes ne doivent connaître qu'une seule adresse.",
    "Les mises à jour doivent se faire en journée, sans coupure visible.",
  ],
  limits: [
    "Aucun achat.",
    "L'adresse 10.10.10.30 est réservée pour le service.",
    "Chaque affirmation doit être mesurée : pas de « ça bascule vite ».",
  ],
  out: ["Le schéma avant et après, avec les points uniques de défaillance entourés.", "Ton choix technique et sa limite.", "Le tableau des essais : ce que tu coupes, ce que tu attends."],
  q1: [
    { id: "ha-1", c: "B2.1.b", q: "Après votre solution, quels points uniques de défaillance restent ?",
      seek: "Une vision d'ensemble honnête : ta solution ne règle pas tout.",
      weak: "« Aucun, tout est doublé. »",
      strong: "« Il en reste au moins trois. La base de données, unique. Le switch qui relie tout. Et l'hyperviseur, si les deux répartiteurs sont dessus. Ma demande porte sur le répartiteur, je la traite. Mais je classe les autres par probabilité et par coût, et je les écris dans le dossier. »" },
    { id: "ha-2", c: "B2.1.d", q: "Que veut dire dix secondes par an, par rapport à dix secondes par panne ?",
      seek: "La différence entre durée d'interruption et taux de disponibilité.",
      weak: "« C'est pareil, il faut dix secondes. »",
      strong: "« Dix secondes par panne, c'est un temps de reprise. Le taux de disponibilité additionne toutes les interruptions, maintenance comprise. 99,9 % sur un an laissent encore près de neuf heures d'arrêt. Ici la demande est claire : chaque bascule en moins de dix secondes. Je mesure donc une bascule, pas une moyenne. »" },
    { id: "ha-3", c: "B2.1.c", q: "Pourquoi une adresse partagée plutôt que deux adresses dans le DNS ?",
      seek: "Le comportement réel des clients, pas une préférence.",
      weak: "« Le DNS, c'est plus lent. »",
      strong: "« Avec deux adresses dans le DNS, un poste qui tombe sur la mauvaise attend et réessaie, ou garde l'ancienne réponse en mémoire. On ne maîtrise pas ce délai. Avec VRRP, l'adresse passe d'une machine à l'autre et les postes ne changent rien. La limite : les deux répartiteurs doivent être sur le même réseau. »" },
    { id: "ha-4", c: "B2.1.f", q: "Comment mesurerez-vous la coupure ?",
      seek: "Un instrument simple, une mesure répétée, et le point de vue de l'utilisateur.",
      weak: "« Je regarderai la page dans le navigateur. »",
      strong: "« Une boucle demande la page chaque seconde et note l'heure et le code reçu. Je coupe, je compte les lignes en échec. Je fais trois essais par cas, car un seul peut être un coup de chance. Et je mesure depuis un poste, pas depuis le répartiteur. »" },
    { id: "ha-5", c: "B2.1.e", q: "Nous changeons une donnée : l'intranet passe en HTTPS. Qu'est-ce que cela ajoute à votre maquette ?",
      seek: "Où se termine le chiffrement, et la conséquence sur les deux répartiteurs.",
      weak: "« Il suffit d'ouvrir le port 443. »",
      strong: "« Je termine le chiffrement sur les répartiteurs. Le certificat porte le nom du service, pas celui d'une machine, et il doit être présent sur les deux, avec sa clé protégée. Son renouvellement doit donc toucher les deux aussi, sinon la bascule marchera, avec une alerte de sécurité chez tout le monde. »" },
  ],
  steps: [
    [5, "Vérifie l'existant : chaque serveur web seul, puis `lb01`."],
    [12, "Installe HAProxy sur `lb02` avec la même configuration. Teste `lb02` directement."],
    [15, "Installe Keepalived sur les deux. Écris les deux fichiers, contrôle-les, démarre."],
    [3, "Vérifie qu'une seule machine porte 10.10.10.30."],
    [17, "Lance la mesure, puis coupe : le service, la machine, un serveur web. Trois essais chacun."],
    [8, "Remets tout en marche, vérifie, remplis le tableau des bascules."],
  ],
  ref: [
    { t: "lb01 : la fin de /etc/haproxy/haproxy.cfg", code: `frontend fe_intranet
    bind *:80
    default_backend be_web

backend be_web
    balance roundrobin
    option redispatch 1
    server web01 10.10.10.41:80 check
    server web02 10.10.10.42:80 check`, note: "Garde les blocs `global` et `defaults` livrés par Debian. Ces lignes vont à la suite. `option redispatch 1` renvoie la visite vers l'autre serveur quand le premier refuse la connexion : sans elle, quelques visites tombent en erreur avant que `check` retire le serveur." },
    { t: "lb02 : la même chose, copiée et non retapée", code: `sudo -i
apt update
apt install -y haproxy keepalived
scp alternant@10.10.10.31:/etc/haproxy/haproxy.cfg /etc/haproxy/haproxy.cfg
haproxy -c -f /etc/haproxy/haproxy.cfg
systemctl enable haproxy
systemctl restart haproxy
sha256sum /etc/haproxy/haproxy.cfg`, note: "Installe aussi `keepalived` sur `lb01`. Compare l'empreinte du fichier des deux côtés. Remplace `alternant` par ton compte." },
    { t: "lb01 : /etc/keepalived/keepalived.conf", code: `global_defs {
    router_id lb01
    enable_script_security
    script_user root
}

vrrp_script verif_haproxy {
    script "/usr/bin/systemctl is-active --quiet haproxy"
    interval 2
    fall 2
    rise 2
    weight -30
}

vrrp_instance VI_INTRANET {
    state MASTER
    interface ens18
    virtual_router_id 30
    priority 120
    advert_int 1
    unicast_src_ip 10.10.10.31
    unicast_peer {
        10.10.10.32
    }
    virtual_ipaddress {
        10.10.10.30/24
    }
    track_script {
        verif_haproxy
    }
}`, note: "Sur `lb02`, cinq valeurs changent : `router_id lb02`, `state BACKUP`, `priority 100`, `unicast_src_ip 10.10.10.32` et `10.10.10.31` comme voisin. Vérifie le nom de la carte avec `ip -br a`." },
    { t: "Sur les deux", code: `keepalived -t
systemctl enable --now keepalived
ip -br a
journalctl -u keepalived -n 10 --no-pager` },
    { t: "Poste d'essai : mesurer chaque seconde", code: `while true; do
  printf '%s ' "$(date +%T)"
  curl -s -m 1 -o /dev/null -w '%{http_code}\\n' http://10.10.10.30/
  sleep 1
done | tee mesure.txt`, note: "200 : la page répond. 000 : aucune réponse. Compte les lignes 000 entre deux 200." },
    { t: "Les coupures", code: `systemctl stop haproxy      # sur lb01, puis : systemctl start haproxy
poweroff                    # sur lb01, puis rallume la VM
systemctl stop nginx        # sur web01, puis : systemctl start nginx`, note: "`poweroff` éteint proprement : `lb01` prévient l'autre avant de partir. Refais l'essai en coupant la VM de force depuis l'hyperviseur. C'est le vrai cas de panne, et la coupure est plus longue." },
  ],
  traps: [
    "Les deux machines portent l'adresse en même temps ? Elles ne s'entendent pas. Relis `unicast_peer` des deux côtés et le pare-feu : VRRP n'est ni TCP ni UDP, c'est le protocole IP 112.",
    "Le poids doit suffire : 120 moins 30 donne 90, en dessous de 100. Avec un poids de -10, `lb01` garderait l'adresse alors que son HAProxy est arrêté.",
    "Une copie de configuration faite une fois ne le reste pas. À chaque changement, modifie les deux, et compare les empreintes.",
    "Le port 80 de `lb02` doit répondre avant la bascule : teste-le par sa propre adresse.",
  ],
  tests: [
    ["`ip -br a` sur les deux répartiteurs", "10.10.10.30 sur `lb01` seulement", "Les deux sorties"],
    ["Arrêter le service HAProxy sur `lb01`", "Coupure de moins de 10 secondes, l'adresse passe sur `lb02`", "Extrait de `mesure.txt`"],
    ["Couper `lb01` de force, depuis l'hyperviseur", "Coupure de moins de 10 secondes", "Extrait de `mesure.txt`"],
    ["Rallumer `lb01`", "Il reprend l'adresse, coupure très courte", "Mesure et `ip -br a`"],
    ["Arrêter le serveur web de `web01`", "La page s'affiche toujours, et seul `web02` répond", "Pages affichées"],
    ["Redémarrer les deux répartiteurs l'un après l'autre", "Les services reviennent seuls", "`systemctl is-enabled haproxy keepalived`"],
  ],
  q2: [
    { id: "ha-6", c: "B2.2.b", q: "Je coupe `lb01` maintenant. Commentez ce qui se passe.",
      seek: "Tu relies ce qu'on voit au mécanisme, sans réciter.",
      weak: "« L'autre prend le relais automatiquement. »",
      strong: "« lb01 envoyait un message chaque seconde. lb02 n'en reçoit plus. Après environ trois secondes de silence, il se déclare maître, prend l'adresse et l'annonce au réseau pour que le switch et les postes mettent à jour leur table. Ma mesure montre quatre lignes sans réponse, puis des 200. »" },
    { id: "ha-7", c: "B2.3.d", q: "Que se passe-t-il si le câble entre les deux répartiteurs est coupé, mais que chacun voit encore des postes ?",
      seek: "Le cas des deux maîtres, ses effets, et comment le détecter.",
      weak: "« C'est impossible avec Keepalived. »",
      strong: "« Chacun croit l'autre mort et prend l'adresse. Deux machines ont alors la même : certains postes vont vers l'une, d'autres vers l'autre, avec des coupures étranges. Ici, les deux servent le même site, donc le mal est limité. Avec une base de données, ce serait grave. Je le surveille : une alerte si l'adresse est présente sur les deux. »" },
    { id: "ha-8", c: "B2.3.e", q: "Comment faites-vous une mise à jour en pleine journée ?",
      seek: "Une procédure tournante, avec une vérification entre chaque machine.",
      weak: "« Je mets à jour les deux en même temps pour finir vite. »",
      strong: "« Je commence par lb02, qui ne sert personne. Je redémarre, je teste son port 80 par sa propre adresse. Puis j'arrête Keepalived sur lb01 : la bascule est voulue, une seconde ou deux. Je mets lb01 à jour, je le remets, je vérifie. Si lb02 ne va pas bien après sa mise à jour, je m'arrête là : personne n'a rien vu. »" },
    { id: "ha-9", c: "B2.1.d", q: "Cette solution remplace-t-elle les sauvegardes ?",
      seek: "Une réponse nette : disponibilité et sauvegarde répondent à deux risques différents.",
      weak: "« En partie, puisque tout est en double. »",
      strong: "« Non. Le double répond à la panne d'une machine. Si quelqu'un efface une page ou si un rançongiciel chiffre les fichiers, les deux serveurs servent la même chose abîmée. Il faut des copies datées, à part, et des restaurations essayées. »" },
  ],
};
})(typeof window !== 'undefined' ? window : globalThis);

# Parcours certification : CCNP Enterprise, examen ENCOR 350-401

Section à part du parcours « responsable d'infra » (demande de l'équipe, 23/12/2026). Premier chantier : l'examen central
du CCNP Enterprise. La spécialisation (ENARSI 300-410) viendra après le retour de l'équipe sur ENCOR.

## Décisions de l'équipe
- Tout en français, questions d'entraînement comprises. Les termes Cisco, les commandes et le vocabulaire des questions
  restent en anglais dans le texte (l'examen réel est en anglais : l'apprenant doit reconnaître les mots).
- L'apprenant a déjà suivi les cours réseau d'Uptime (`netsvc`, `l2`, `ospf`, `ipv6`, `vpn`, `bgp`, `qos`, `wifi`,
  `nac`, `ngfw`, `vxlan`, `ha`, `auto`) : on s'appuie dessus et on y renvoie, on ne réexplique pas les bases.
- Toujours ludique, avec des labs. Objectif : avoir le niveau pour passer l'examen.
- Sous-agents : Claude Opus 5.6.

## L'examen (source : programme officiel Cisco, v1.2, lu le 23/12/2026)
`https://learningcontent.cisco.com/documents/marketing/exam-topics/350-401-ENCORE-v1.2.pdf`
ENCOR 350-401 v1.2 : 120 minutes. La v1.2 remplace la v1.1 depuis le 19 mars 2026 (d'après des sources tierces) ; le
Wi-Fi n'est plus au programme (déplacé vers les certifications Wireless) ; Cisco DNA Center s'appelle Catalyst Center.

| Poids | Domaine | Points du programme |
|---|---|---|
| 15 % | 1.0 Architecture | 1.1 Principes de conception (1.1.a 2-tier, 3-tier, fabric, cloud ; 1.1.b haute disponibilité : redondance, FHRP, SSO) · 1.2 Catalyst SD-WAN (1.2.a plans de contrôle et de données ; 1.2.b avantages et limites) · 1.3 SD-Access (1.3.a plans de contrôle et de données ; 1.3.b campus traditionnel interopérant avec SD-Access) · 1.4 Interpréter des configurations QoS |
| 10 % | 2.0 Virtualization | 2.1 Virtualisation des équipements (2.1.a hyperviseurs de type 1 et 2 ; 2.1.b machine virtuelle ; 2.1.c commutation virtuelle) · 2.2 Configurer et vérifier la virtualisation du chemin de données (2.2.a VRF ; 2.2.b tunnels GRE et IPsec) · 2.3 Concepts de virtualisation réseau (2.3.a LISP ; 2.3.b VXLAN) |
| 30 % | 3.0 Infrastructure | 3.1 Layer 2 (3.1.a dépanner les trunks 802.1q statiques et dynamiques ; 3.1.b dépanner les EtherChannels statiques et dynamiques ; 3.1.c configurer et vérifier RSTP, MST, root guard, BPDU guard) · 3.2 Layer 3 (3.2.a comparer EIGRP et OSPF : vecteur de distance avancé contre état de liens, répartition de charge, choix du chemin, métriques, types d'aires ; 3.2.b configurer OSPFv2/v3 simple : plusieurs aires normales, summarization, filtrage, adjacences, types de réseau point-to-point et broadcast, passive-interface ; 3.2.c configurer et vérifier eBGP entre voisins directement connectés : algorithme du meilleur chemin, relations de voisinage ; 3.2.d décrire le policy-based routing) · 3.3 IP Services (3.3.a interpréter NTP et PTP ; 3.3.b configurer NAT/PAT ; 3.3.c configurer HSRP, VRRP ; 3.3.d décrire le multicast : RPF check, PIM SM, IGMP v2/v3, SSM, bidir, MSDP) |
| 10 % | 4.0 Network Assurance | 4.1 Diagnostiquer avec debugs, conditional debugs, traceroute, ping, SNMP, syslog · 4.2 Flexible NetFlow · 4.3 SPAN/RSPAN/ERSPAN · 4.4 IP SLA · 4.5 Catalyst Center : configuration, supervision et gestion, flux traditionnels et assistés par IA · 4.6 NETCONF et RESTCONF |
| 20 % | 5.0 Security | 5.1 Contrôle d'accès aux équipements (5.1.a lignes et authentification locale ; 5.1.b authentification et autorisation avec AAA) · 5.2 Sécurité de l'infrastructure (5.2.a ACL ; 5.2.b CoPP) · 5.3 Sécurité des API REST · 5.4 Composants d'une architecture de sécurité (5.4.a threat defense ; 5.4.b endpoint security ; 5.4.c next-generation firewall ; 5.4.d TrustSec et MACsec) |
| 15 % | 6.0 Automation and Artificial Intelligence | 6.1 Interpréter des composants et scripts Python simples · 6.2 Construire des fichiers JSON valides · 6.3 Principes et avantages d'un langage de modélisation (YANG) · 6.4 API de Catalyst Center et de SD-WAN Manager · 6.5 Interpréter les codes de réponse REST et les résultats (Catalyst Center, RESTCONF) · 6.6 Construire un applet EEM · 6.7 Comparer les outils d'orchestration avec et sans agent |

Les verbes du programme comptent : « configure and verify » et « troubleshoot » appellent des labs au terminal ; « describe »,
« explain », « interpret » et « compare » appellent de la lecture de configuration, des schémas et des jeux.

## Découpage proposé : 14 cours et un examen blanc
Chaque cours est au format standard d'Uptime (`STANDARD.md`, `tools/CREATION.md`, `tools/PEDAGO.md`) : 12 chapitres, 8 missions.

| # | id | Titre | Programme couvert | Cours Uptime sur lesquels il s'appuie |
|---|---|---|---|---|
| 1 | `encdesign` | Concevoir un réseau d'entreprise | 1.1 | `l2`, `ha`, `vxlan` |
| 2 | `encl2` | Commutation : dépanner au niveau CCNP | 3.1 | `l2` |
| 3 | `encigp` | EIGRP et OSPF avancé | 3.2.a, 3.2.b | `ospf`, `ipv6` |
| 4 | `encbgp` | eBGP et policy-based routing | 3.2.c, 3.2.d | `bgp` |
| 5 | `encsvc` | Services IP : NTP, PTP, NAT, HSRP, VRRP | 3.3.a à 3.3.c | `netsvc`, `ha` |
| 6 | `encmcast` | Multicast | 3.3.d | `l2`, `ospf` |
| 7 | `encvirt` | Virtualisation, VRF et tunnels | 2.1, 2.2 | `virtu`, `vpn` |
| 8 | `encsda` | SD-Access, LISP et VXLAN | 1.3, 2.3 | `vxlan`, `nac` |
| 9 | `encsdwan` | Catalyst SD-WAN | 1.2 | `vpn`, `bgp`, `zerotrust` |
| 10 | `encqos` | Lire une configuration QoS | 1.4 | `qos` |
| 11 | `encassur` | Assurance réseau : diagnostic, NetFlow, SPAN, IP SLA | 4.1 à 4.4 | `supervision` |
| 12 | `encaaa` | Sécuriser les équipements : AAA, ACL, CoPP | 5.1, 5.2 | `nac`, `pam` |
| 13 | `encsec` | Architecture de sécurité : TrustSec, MACsec, API | 5.3, 5.4 | `ngfw`, `edr`, `nac` |
| 14 | `encprog` | Programmabilité : Python, JSON, YANG, NETCONF, RESTCONF, EEM, Catalyst Center | 4.5, 4.6, 6.1 à 6.7 | `auto`, `cicd` |
| 15 | — | Examen blanc ENCOR (dans l'application) | tout, pondéré comme l'examen | — |

Ordre conseillé : celui du tableau (le socle de commutation et de routage d'abord, 30 % de l'examen, puis les
architectures, puis l'assurance, la sécurité et la programmabilité).

## Dans l'application
- `catalog.js` : `tracks` décrit une certification (examen, domaines pondérés) ; un cours de certification porte
  `track: 'encor'` et `xdom` (domaine de l'examen), sans `phase`. Il ne compte pas dans le parcours responsable d'infra.
- Nouvelle section « Certifications » : liste des certifications, page d'une certification (domaines et poids, cours
  dans l'ordre conseillé, avancement, estimation de préparation pondérée par les poids de l'examen).
- Examen blanc : banque de questions par domaine, tirage pondéré, chronomètre de 120 minutes, bilan par domaine.

## Règles propres à ce chantier
- Aucune question réelle d'examen (les « dumps » sont interdits par Cisco et inutiles) : toutes les questions sont
  originales, écrites à partir du programme officiel et de la documentation publique.
- Exactitude : IOS XE récent (17.x). Toute affirmation sur le contenu ou le format de l'examen qui ne vient pas du
  programme officiel est signalée comme telle.
- Pas de logo ni de marque graphique Cisco ; ne pas présenter le parcours comme une formation officielle.

## Brief des agents créateurs d'un cours de certification
Tu crées UN cours du tableau ci-dessus dans `courses/<id>/`. Suis `tools/CREATION.md` en entier (règles absolues,
exigences, finition, validation `sh tools/level.sh <id>`, forme de la réponse), puis `tools/PEDAGO.md` (chaque notion
apprise avant d'être demandée). S'y ajoutent les règles suivantes, qui priment en cas de conflit.
- Périmètre : exactement les points du programme indiqués pour ton cours, tous, au niveau du verbe du programme
  (« configure », « troubleshoot » : missions au terminal où l'apprenant tape tout ; « describe », « interpret »,
  « compare » : lecture de sorties et de configurations, schémas, jeux). Ne déborde pas sur les points d'un autre cours.
- Niveau CCNP : l'apprenant a fait les cours Uptime cités dans la colonne « s'appuie sur ». Lis-les avant d'écrire :
  rappelle une base en une phrase, renvoie au cours, et va plus loin (cas tordus, dépannage, lecture de `show` et de `debug`).
- Simulateur : CLI Cisco IOS XE 17.x fidèle (modes, abréviations, `?`, erreurs `% Invalid input detected at '^' marker.`,
  sorties `show` au format exact). Pars du moteur du cours Uptime le plus proche (`courses/l2`, `courses/bgp`, `courses/ha`…)
  en le recopiant dans ton dossier, sans jamais modifier le cours d'origine.
- Langue : français ; termes Cisco, commandes et mots-clés du programme en anglais, expliqués à la première apparition.
- Préparation à l'examen : chaque chapitre se termine par des questions « style examen » originales (scénario, sortie à
  interpréter, choix de la bonne commande), avec une explication pour chaque proposition fausse. Jamais de question
  réelle d'examen. Le dernier chapitre est une révision qui balaie tous les points du programme du cours.
- `recap` de chaque chapitre : cite les numéros du programme couverts (ex. « 3.1.b »).
- Univers Aurora ; aucun logo ni marque graphique Cisco ; ne pas présenter le cours comme une formation officielle.
- Exactitude avant tout : en cas de doute sur un comportement IOS XE ou un point du programme, vérifie dans la
  documentation publique Cisco (recherche web) plutôt que d'affirmer ; signale dans ta réponse finale ce qui reste incertain.

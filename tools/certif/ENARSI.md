# Parcours certification : CCNP Enterprise, examen ENARSI 300-410

Deuxième partie du CCNP Enterprise (demande de l'équipe, 25/12/2026) : l'examen de spécialisation en routage et services
avancés, après l'examen central ENCOR 350-401 (`tools/certif/ENCOR.md`). Section « Certifications », à part du parcours
« responsable d'infra ». Même méthode et même forme qu'ENCOR ; ce fichier ne répète que ce qui change ou ce dont un agent a besoin.

## Décisions de l'équipe (reprises d'ENCOR)
- Tout en français, questions d'entraînement comprises. Les termes Cisco, les commandes et le vocabulaire des questions
  restent en anglais dans le texte (l'apprenant doit reconnaître les mots de l'examen).
- L'apprenant a déjà suivi les cours réseau d'Uptime (`netsvc`, `l2`, `ospf`, `ipv6`, `vpn`, `bgp`, `supervision`…) **et les
  14 cours ENCOR** (`enc*`) : on s'appuie dessus et on y renvoie, on ne réexplique pas ce qu'ils enseignent.
- Toujours ludique, avec des labs. Objectif : avoir le niveau pour passer l'examen.
- Sous-agents : Claude Opus 5.6.

## L'examen (source : programme officiel Cisco, v1.1, lu le 25/12/2026)
`https://learningcontent.cisco.com/documents/300-410-ENARSI-v1.1.7-2025.pdf`
(mention « 2025 Cisco Systems, Inc. », document « Cisco Public », fichier daté par le serveur du 25 février 2026)

ENARSI 300-410 v1.1 : 90 minutes, quatre domaines. Tout le tableau ci-dessous vient de ce PDF ; les énoncés sont traduits,
les verbes sont conservés. L'introduction officielle cite aussi « infrastructure automation », mais aucun domaine ni aucun point
du programme n'y correspond : on ne crée pas de cours pour cela.

| Poids | Domaine | Points du programme |
|---|---|---|
| 35 % | 1.0 Layer 3 Technologies | 1.1 Troubleshoot : distance administrative (tous les protocoles) · 1.2 Troubleshoot : route map pour tout protocole (attributs, tagging, filtrage) · 1.3 Troubleshoot : prévention des boucles (filtrage, tagging, split horizon, route poisoning) · 1.4 Troubleshoot : redistribution entre protocoles ou sources de routage · 1.5 Troubleshoot : summarization manuelle et automatique, tout protocole · 1.6 Configure and verify : policy-based routing · 1.7 Configure and verify : VRF-Lite · 1.8 Describe : Bidirectional Forwarding Detection · 1.9 Troubleshoot : EIGRP, modes classic et named, VRF et global (1.9.a familles d'adresses IPv4, IPv6 ; 1.9.b voisinage et authentification ; 1.9.c chemins sans boucle : RD, FD, FC, successor, feasible successor, stuck in active ; 1.9.d stubs ; 1.9.e répartition de charge à coût égal et inégal ; 1.9.f métriques) · 1.10 Troubleshoot : OSPF v2 et v3 (1.10.a familles d'adresses IPv4, IPv6 ; 1.10.b voisinage et authentification ; 1.10.c types de réseau, d'aire et de routeur : (i) point-to-point, multipoint, broadcast, nonbroadcast, (ii) aires backbone, normal, transit, stub, NSSA, totally stub, (iii) internal router, backbone router, ABR, ASBR, (iv) virtual link ; 1.10.d préférence des chemins) · 1.11 Troubleshoot : BGP interne et externe, unicast et VRF-Lite (1.11.a familles d'adresses IPv4, IPv6 ; 1.11.b voisinage et authentification : next-hop, multihop, 4-byte AS, private AS, route refresh, synchronization, operation, peer group, états et timers ; 1.11.c préférence des chemins : attributs et best-path ; 1.11.d route reflector (sont exclus de l'examen, tous les trois : route reflectors multiples, confédérations, dynamic peer ; aucune question de la banque dessus) ; 1.11.e politiques : filtrage entrant et sortant, manipulation des chemins) |
| 20 % | 2.0 VPN Technologies | 2.1 Describe : fonctionnement de MPLS (LSR, LDP, label switching, LSP) · 2.2 Describe : MPLS Layer 3 VPN · 2.3 Configure and verify : DMVPN à un seul hub (2.3.a GRE/mGRE ; 2.3.b NHRP ; 2.3.c IPsec ; 2.3.d dynamic neighbor ; 2.3.e spoke-to-spoke) |
| 20 % | 3.0 Infrastructure Security | 3.1 Troubleshoot : sécurité des équipements avec IOS AAA (TACACS+, RADIUS, base locale) · 3.2 Troubleshoot : fonctions de sécurité du routeur (3.2.a ACL IPv4 standard, extended, time-based ; 3.2.b IPv6 traffic filter ; 3.2.c unicast reverse path forwarding, uRPF) · 3.3 Troubleshoot : control plane policing, CoPP (Telnet, SSH, HTTP(S), SNMP, EIGRP, OSPF, BGP) · 3.4 Describe : IPv6 First Hop Security (RA guard, DHCP guard, binding table, ND inspection/snooping, source guard) |
| 25 % | 4.0 Infrastructure Services | 4.1 Troubleshoot : administration des équipements (4.1.a console et VTY ; 4.1.b Telnet, HTTP, HTTPS, SSH, SCP ; 4.1.c (T)FTP) · 4.2 Troubleshoot : SNMP (v2c, v3) · 4.3 Troubleshoot : diagnostic par les journaux (local, syslog, debugs, conditional debugs, timestamps, telemetry) · 4.4 Troubleshoot : DHCP IPv4 et IPv6 (client, serveur IOS, relais, options) · 4.5 Troubleshoot : performances avec IP SLA (jitter, tracking objects, delay, connectivity) · 4.6 Troubleshoot : NetFlow (v9, Flexible NetFlow, IPFIX) · 4.7 Troubleshoot : diagnostic avec Catalyst Center Assurance, ex Cisco DNA Center (connectivity, monitoring, device health, network health) |

### Ce qui a changé
Comparaison de trois PDF officiels : v1.0 (2019, copie de la Wayback Machine du 06/05/2021), v1.1 (première édition, 2023) et
v1.1 (édition en vigueur). Domaines, poids, durée et numérotation sont identiques dans les trois.
- v1.0 vers v1.1 (2023) : EIGRP précise « VRF and global » (1.9), BGP précise « unicast and VRF-Lite » (1.11).
- v1.1 de 2023 vers l'édition actuelle, **sans changement de numéro de version** : « telemetry » ajouté en 4.3 ; en 4.6, NetFlow v5
  sort et IPFIX entre ; en 4.7, « Catalyst Center Assurance » remplace « Cisco DNA Center assurance ».
- **Piège** : l'ancien PDF de 2023 (`…/marketing/exam-topics/300-410-ENARSI-v1.1.pdf`) est toujours en ligne et porte le même
  numéro. Beaucoup de sites tiers le recopient. Seule l'édition « 2025 » fait foi ici.

### Ce qui ne vient pas du programme officiel
- **Page de l'examen** (cisco.com, lue le 25/12/2026) : 90 minutes, anglais et japonais ; elle n'affiche pas de numéro de version.
- **Sources tierces**, lues le même jour : NetworkLessons (mise à jour d'octobre 2026) et CertAce (8 novembre 2026) donnent la v1.1
  comme version en cours, avec des questions à choix multiples, du glisser-déposer et des questions pratiques. Aucune annonce de v1.2
  ni de retrait trouvée. La date d'entrée en vigueur de l'édition actuelle n'est pas connue.
- Cisco ne publie ni le nombre de questions ni le seuil de réussite : ne jamais les affirmer.

### Les verbes
Sur les 25 points numérotés (1.1 à 4.7), 18 disent « troubleshoot », 3 « configure and verify » et 4 « describe » :
**ENARSI est un examen de dépannage.** « Configure and verify » ne concerne que PBR, VRF-Lite et DMVPN. « Describe » ne concerne que
BFD, MPLS, MPLS L3VPN et IPv6 First Hop Security : lecture de sorties, schémas et jeux, pas de syntaxe pointue exigée.

## Découpage proposé : 13 cours et un examen blanc
Chaque cours est au format standard d'Uptime (`STANDARD.md`, `tools/CREATION.md`, `tools/PEDAGO.md`) : 12 chapitres, 8 missions.

| # | id | Titre | Programme couvert | Cours sur lesquels il s'appuie | Moteur à copier |
|---|---|---|---|---|---|
| 1 | `enaeigrp` | EIGRP : dépanner classic et named mode | 1.9.a à 1.9.f ; part EIGRP de 1.3 et 1.5 | `encigp`, `encvirt` | `encigp` |
| 2 | `enaospf` | OSPFv2 et OSPFv3 : dépanner aires, liens et chemins | 1.10.a à 1.10.d ; part OSPF de 1.5 | `ospf`, `ipv6`, `encigp` | `encigp` |
| 3 | `enaredist` | Redistribution, route maps et boucles | 1.1, 1.2, 1.3, 1.4, 1.5 | `enaeigrp`, `enaospf`, `encbgp` | `enaeigrp`, plus `enaospf` et `encbgp` |
| 4 | `enabgp` | BGP : sessions, iBGP et IPv6 | 1.11.a, 1.11.b, 1.11.d | `bgp`, `encbgp`, `encvirt` | `encbgp` |
| 5 | `enapolicy` | BGP : politiques et choix du chemin | 1.11.c, 1.11.e ; part BGP de 1.2 et 1.5 | `bgp`, `encbgp`, `enabgp` | `enabgp` |
| 6 | `enavrf` | PBR, VRF-Lite et BFD | 1.6, 1.7, 1.8 | `encvirt`, `encbgp`, `encassur` | `encvirt`, plus PBR de `encbgp` |
| 7 | `enampls` | MPLS et VPN de niveau 3 | 2.1, 2.2 | `encvirt`, `enabgp`, `enavrf` | `encvirt` |
| 8 | `enadmvpn` | DMVPN : mGRE, NHRP et IPsec | 2.3.a à 2.3.e | `vpn`, `encvirt`, `enaeigrp`, `enaospf` | `encvirt` |
| 9 | `enactrl` | Protéger l'équipement : AAA et CoPP | 3.1, 3.3 | `encaaa` | `encaaa` |
| 10 | `enafiltre` | Filtrer : ACL, uRPF et IPv6 First Hop Security | 3.2.a à 3.2.c, 3.4 | `encaaa`, `ipv6`, `l2` | `ipv6`, plus ACL IPv4 de `encaaa` |
| 11 | `enadhcp` | DHCP IPv4 et IPv6 : client, serveur, relais | 4.4 | `netsvc`, `l2`, `ipv6` | `ipv6`, plus le serveur DHCP IOS de `btsqos` |
| 12 | `enamgmt` | Administrer à distance : accès, SNMP et journaux | 4.1.a à 4.1.c, 4.2, 4.3 | `encaaa`, `encassur`, `encprog`, `supervision` | `encassur`, plus lignes et SSH de `encaaa` |
| 13 | `enaperf` | Mesurer et prouver : IP SLA, NetFlow, Assurance | 4.5, 4.6, 4.7 | `encassur`, `encprog`, `supervision` | `encassur`, plus la console de `encprog` |
| 14 | — | Examen blanc ENARSI (dans l'application) | tout, pondéré comme l'examen | — | — |

### Pourquoi 13 cours
- **Le poids** : 6 cours pour 35 %, 2 pour 20 %, 2 pour 20 %, 3 pour 25 %. Le domaine 1 a plus de cours que sa part stricte, car il
  contient la moitié des points détaillés (23 sur 45) et trois protocoles complets. L'estimation de préparation reste juste : elle fait la moyenne
  des cours d'un domaine, puis applique les poids officiels.
- **Ce qui est regroupé** : AAA et CoPP (même équipement, même public) ; les filtres du routeur et First Hop Security (un seul
  point « describe », trop court pour 12 chapitres) ; PBR, VRF-Lite et BFD (trois sujets courts, déjà amorcés par ENCOR).
- **Ce qui est séparé** : BGP en deux cours (la session monte-t-elle ? la bonne route sort-elle ?), sinon 12 chapitres ne suffisent
  pas ; la redistribution, le sujet le plus piégeux, n'est pas diluée dans EIGRP et OSPF.
- **MPLS et DMVPN** : ensemble, ils valent 20 % et presque rien n'existe dans Uptime. Un cours chacun.

### Ce qu'ENCOR a déjà fait, et ce qu'ENARSI ajoute
Un cours `ena*` rappelle la base en une phrase, renvoie au cours, puis dépanne. Il ne refait ni un chapitre ni une mission d'ENCOR.

| Cours | Déjà acquis (ne pas refaire) | Ce qui est nouveau |
|---|---|---|
| `enaeigrp` | `encigp` : DUAL, métrique classique, variance, stub, résumé en mode classic IPv4 | named mode et `af-interface`, wide metrics, EIGRP for IPv6, authentification (key chain MD5, HMAC-SHA-256), EIGRP en VRF, stuck in active, `auto-summary`, split horizon |
| `enaospf` | `ospf`, `encigp` : aires, LSA, résumés, filtrage, OSPFv3 simple | OSPFv3 à familles d'adresses (IPv4 et IPv6), authentification SHA et OSPFv3, nonbroadcast et point-to-multipoint, transit et virtual link en panne, préférence O, O IA, E1, E2, N1, N2 |
| `enaredist` | `encigp` : distances administratives par défaut, `redistribute static` et `connected` | redistribution mutuelle entre OSPF, EIGRP et BGP, seed metric, `subnets`, tags, boucles à deux points de redistribution, `distance` ciblée, résumés de chaque protocole |
| `enabgp` | `bgp`, `encbgp` : eBGP direct, causes de session absente | iBGP et next-hop, route reflector, MP-BGP IPv6, BGP en VRF-Lite, 4-byte AS (AS_TRANS), private AS, route refresh, timers, héritage des peer groups, règle de synchronization |
| `enapolicy` | `bgp`, `encbgp` : ordre du best-path, local preference, MED, prepend | politiques qui ne s'appliquent pas, ordre des filtres, `deny` implicite, `continue`, expressions régulières, communities, `next-hop` inaccessible, agrégats et attributs perdus |
| `enavrf` | `encvirt` : VRF, sous-interfaces, fuite statique ; `encbgp` : PBR simple et suivi IP SLA | VRF-Lite de bout en bout en IPv4 et IPv6 avec protocole par VRF, PBR local, PBR et VRF, ordre `set ip next-hop` et `default next-hop`, BFD pour OSPF, EIGRP, BGP et routes statiques |
| `enactrl` | `encaaa` : listes de méthodes, TACACS+, RADIUS, accounting, CoPP de base | pannes croisées (clé, source, ordre des méthodes, `none`, autorisation qui verrouille), CoPP qui coupe EIGRP, OSPF, BGP, SNMP ou SSH, lecture des compteurs par classe |
| `enafiltre` | `encaaa` : ACL IPv4 numérotées et nommées ; `ipv6` : RA guard et DHCPv6 guard au premier usage | `time-range` en panne d'horloge, `ipv6 traffic-filter` et ND implicites, uRPF strict, loose, `allow-default` et ACL d'exception, binding table, ND inspection, source guard |
| `enadhcp` | `netsvc` : bail et relais ; `ipv6` : drapeaux M et O, relais DHCPv6 | serveur IOS (pools, exclusions, conflits, options 43, 66, 150), client IOS, relais avec VRF et option 82, DHCPv6 stateless, stateful et prefix delegation, dépannage par `debug` |
| `enamgmt` | `encaaa` : lignes, SSH ; `encassur` : syslog, SNMP, debugs | transferts SCP, TFTP et FTP qui échouent, HTTPS et certificat, SNMPv3 (moteur, vues, niveau de sécurité), debug conditionnel, horodatage faux, model-driven telemetry |
| `enaperf` | `encassur` : IP SLA, tracking, Flexible NetFlow ; `encprog` : tour de Catalyst Center | sonde juste mais mauvaise conclusion, responder et horloges, IPFIX et v9 côté collecteur, enquête complète dans Assurance recoupée avec le terminal |

Pour `enampls` et `enadmvpn`, tout est nouveau : ENCOR et `vpn` n'en donnent que le nom et l'idée générale.

Ordre conseillé : celui du tableau. EIGRP et OSPF d'abord, puis ce qui les mélange, puis BGP, puis la séparation (VRF), qui prépare
MPLS et DMVPN ; ensuite la sécurité, puis les services.

## Moteurs à construire
État vérifié le 25/12/2026 par recherche dans `courses/*/engine*.js` et `courses/*/sim*.js`. Règle inchangée : on **copie** le
moteur dans son dossier, on ne modifie jamais le cours d'origine.

| Moteur | Construit par | Ce qui existe déjà | Ce qui manque |
|---|---|---|---|
| EIGRP complet | `enaeigrp` | `encigp` : EIGRP classic IPv4 (DUAL, variance, stub, résumé, valeurs K) | named mode, IPv6, VRF, authentification, stuck in active, wide metrics ; `auto-summary` est refusé par le simulateur actuel |
| OSPF complet | `enaospf` | `encigp` : OSPFv2 riche (toutes les aires, quatre types de réseau, virtual link, MD5) ; OSPFv3 IPv6 à aires normales | OSPFv3 `address-family ipv4`, aires stub et NSSA en v3, authentification v3 et HMAC-SHA en v2 |
| **Table multi-protocole et redistribution** | `enaredist` | `encigp` calcule EIGRP et OSPF côte à côte ; `redistribute` limité à `static` et `connected` ; route maps dans `encbgp` | redistribution EIGRP, OSPF et BGP dans les deux sens, seed metric, `set tag` et `match tag`, `distance` par source, boucle visible au `traceroute` |
| MP-BGP | `enabgp` | `encbgp` : eBGP et iBGP, route reflector client, peer groups, `local-as`, `allowas-in`, en IPv4 seulement | `address-family ipv6`, `address-family ipv4 vrf`, AS_TRANS, `ORIGINATOR_ID` et `CLUSTER_LIST` affichés, `debug ip bgp` pour IPv6 et VRF |
| VRF, PBR et BFD | `enavrf` | `encvirt` : tables par VRF, OSPF par VRF, fuites statiques ; `encbgp` : PBR ; BFD seulement pour SD-WAN (`encsdwan`) | PBR dans un réseau à VRF, VRF IPv6, sessions BFD avec `show bfd neighbors` et bascule des protocoles |
| **MPLS et L3VPN** | `enampls` | rien : `route-target` est accepté sans effet dans `encvirt` | LIB, LFIB, LDP, push, swap et pop (PHP), VPNv4, RD et RT, routage PE-CE, `traceroute` avec labels |
| **DMVPN** | `enadmvpn` | `encvirt` : GRE point à point, IKEv2, IPsec, VRF de transport | mGRE, cache NHRP, enregistrement, `redirect` et `shortcut`, tunnels spoke-to-spoke, EIGRP, OSPF ou BGP au-dessus |
| **uRPF et First Hop Security** | `enafiltre` | `ipv6` : `traffic-filter`, RA guard, DHCPv6 guard ; `encaaa` : ACL IPv4 et `time-range` | uRPF (aucune trace), table `device-tracking`, ND inspection, source guard |
| DHCP IOS | `enadhcp` | `btsqos` : `ip dhcp pool` ; `l2` : relais et snooping ; `ipv6` : pool et relais DHCPv6 | conflits, exclusions, client IOS, prefix delegation, `debug ip dhcp server` et `debug ipv6 dhcp` |
| Transferts et telemetry | `enamgmt` | `encaaa` : lignes, SSH, serveur HTTP ; `encassur` : SNMP, syslog, debugs | `copy` vers SCP, TFTP et FTP, `ip scp server enable`, souscriptions `telemetry ietf` et leur collecteur |

`enapolicy`, `enactrl` et `enaperf` n'ont pas de moteur neuf : ils prolongent `enabgp`, `encaaa` (dont les ACL connaissent déjà EIGRP, OSPF
et BGP) et `encassur` (qui connaît déjà v9 et IPFIX).

**Ordre de lancement** : `enaredist` attend la publication de `enaeigrp` et `enaospf` ; `enapolicy` attend `enabgp`. Les autres peuvent
partir en même temps. `enadmvpn` ne porte pas le moteur EIGRP complet : une base EIGRP named, OSPF et BGP simple au-dessus du tunnel suffit.
`enaredist`, `enampls` et `enadmvpn` sont les plus lourds : les lancer tôt et prévoir une reprise.
Vagues proposées (6 à 8 agents) : 1. `enaeigrp`, `enaospf`, `enabgp`, `enavrf`, `enampls`, `enadmvpn` ;
2. `enaredist`, `enapolicy`, `enactrl`, `enafiltre`, `enadhcp`, `enamgmt`, `enaperf`.

## Table de couverture : chaque point du programme et son cours
Le cours en gras est responsable du point (il l'enseigne et l'évalue en entier) ; les autres le mettent en pratique dans leur contexte.

| Point | Cours | Point | Cours |
|---|---|---|---|
| 1.1 | **`enaredist`** | 1.11.d | **`enabgp`** |
| 1.2 | **`enaredist`** (tagging, filtrage), `enapolicy` (attributs) | 1.11.e | **`enapolicy`** |
| 1.3 | **`enaredist`** (filtrage, tagging, vue d'ensemble), `enaeigrp` (split horizon, route poisoning) | 2.1 | **`enampls`** |
| 1.4 | **`enaredist`** | 2.2 | **`enampls`** |
| 1.5 | **`enaredist`** (comparaison, boucles et trous noirs), `enaeigrp`, `enaospf`, `enapolicy` (chacun son protocole) | 2.3.a | **`enadmvpn`** |
| 1.6 | **`enavrf`** | 2.3.b | **`enadmvpn`** |
| 1.7 | **`enavrf`** | 2.3.c | **`enadmvpn`** |
| 1.8 | **`enavrf`** | 2.3.d | **`enadmvpn`** |
| 1.9.a | **`enaeigrp`** | 2.3.e | **`enadmvpn`** |
| 1.9.b | **`enaeigrp`** | 3.1 | **`enactrl`** |
| 1.9.c | **`enaeigrp`** | 3.2.a | **`enafiltre`** |
| 1.9.d | **`enaeigrp`** | 3.2.b | **`enafiltre`** |
| 1.9.e | **`enaeigrp`** | 3.2.c | **`enafiltre`** |
| 1.9.f | **`enaeigrp`** | 3.3 | **`enactrl`** |
| 1.10.a | **`enaospf`** | 3.4 | **`enafiltre`** |
| 1.10.b | **`enaospf`** | 4.1.a | **`enamgmt`** |
| 1.10.c (i) | **`enaospf`** | 4.1.b | **`enamgmt`** |
| 1.10.c (ii) | **`enaospf`** | 4.1.c | **`enamgmt`** |
| 1.10.c (iii) | **`enaospf`** | 4.2 | **`enamgmt`** |
| 1.10.c (iv) | **`enaospf`** | 4.3 | **`enamgmt`** |
| 1.10.d | **`enaospf`** | 4.4 | **`enadhcp`** |
| 1.11.a | **`enabgp`** | 4.5 | **`enaperf`** |
| 1.11.b | **`enabgp`** | 4.6 | **`enaperf`** |
| 1.11.c | **`enapolicy`** | 4.7 | **`enaperf`** |

« VRF and global » (1.9) est traité par `enaeigrp`, « VRF-Lite » (1.11) par `enabgp`.

## Dans l'application
- `catalog.js` : `tracks` contient `enarsi` ; chaque cours porte `track: 'enarsi'` et `xdom` (`route`, `vpn`, `sec` ou `serv`), sans `phase`.
- La section « Certifications » et la page `#cert-enarsi` s'affichent sans code nouveau.
- Examen blanc : mêmes règles qu'ENCOR (`tools/certif/EXAMEN.md`), 90 minutes, poids 35/20/20/25, banque dans
  `certif/enarsi/q-route.js`, `q-vpn.js`, `q-sec.js`, `q-serv.js`. Cible : 70, 40, 40 et 50 questions (200 au total, pour un examen de
  75 questions tirées selon les poids ; voir `tools/certif/BANQUE.md`).
- Fait le 25/12/2026 : `app/exam.js`, `app/views/exam.js` et `tools/certif/check-exam.js` sont génériques (toute certification de
  `tracks`). Pour ouvrir l'examen ENARSI : déclarer `enarsi: ALL` dans `BANKS` en tête de `app/exam.js`, une fois les quatre fichiers
  remplis et relus. Tant que l'entrée manque, la page affiche « Examen blanc : bientôt », ce qui est voulu.

## Règles propres à ce chantier
- Aucune question réelle d'examen (les « dumps » sont interdits par Cisco et inutiles) : toutes les questions sont
  originales, écrites à partir du programme officiel et de la documentation publique. Ne pas ouvrir de site de dumps, même pour vérifier.
- Pas de logo ni de marque graphique Cisco ; ne pas présenter le parcours comme une formation officielle ; Uptime n'est pas affilié à Cisco.
- Exactitude : IOS XE 17.x, **17.12 dans les labs** (comme `encaaa`). Les versions 17.18.2 et suivantes signalent les fonctions jugées peu
  sûres (`%SYS-4-INSECURE_DYNAMIC_WARNING`, dont `ip http server`), et 26.1.1 en bloque par défaut (FTP, communities SNMP) : source Cisco, « Resilient
  Infrastructure ». Le programme les cite encore : les enseigner pour les dépanner, et dire en une phrase par quoi les remplacer.
- Toute affirmation sur le contenu ou le format de l'examen qui ne vient pas du programme officiel est signalée comme telle.
- « Cisco DNA Center » s'appelle Catalyst Center ; citer l'ancien nom une fois, l'apprenant peut encore le croiser.

## Brief des agents créateurs d'un cours de certification ENARSI
Tu crées UN cours du tableau « Découpage » dans `courses/<id>/`. Suis `tools/CREATION.md` en entier (règles absolues,
exigences, finition, validation `sh tools/level.sh <id>`, forme de la réponse), puis `tools/PEDAGO.md` (chaque notion
apprise avant d'être demandée). S'y ajoutent les règles suivantes, qui priment en cas de conflit.
- **Périmètre** : exactement les points du programme de ta ligne, tous, au niveau du verbe. La table de couverture dit qui est
  responsable d'un point partagé. Ne déborde pas sur un autre cours et ne refais rien de la colonne « Déjà acquis ».
- **Niveau** : l'apprenant a fait ENCOR et les cours de la colonne « s'appuie sur ». Lis leur `story.js` et leur `labs.js` avant d'écrire.
  Un cours `ena*` que tu cites mais qui n'existe pas encore : lis sa ligne ici, et ne suppose rien de plus.
- **Le dépannage est le cœur du cours.** Pour les points « troubleshoot », au moins 5 des 8 missions sont des pannes au terminal :
  - la mission part d'un symptôme rapporté par quelqu'un (« depuis midi, le stade ne joint plus la billetterie »), jamais de la cause ;
  - le réseau est déjà configuré, avec une à trois fautes réalistes ; l'apprenant prouve la cause avec `show`, `ping`, `traceroute`
    et `debug`, puis corrige sans casser le reste ;
  - les objectifs vérifient **l'état du réseau** (voisin établi, route présente, flux qui passe), pas la frappe d'une commande précise :
    toute correction valable est acceptée ; un objectif refuse aussi le contournement grossier (route statique, protocole supprimé) ;
  - aucun objectif n'est déjà vrai au départ ; le brief et les indices ne nomment pas la cause avant le dernier indice ;
  - la dernière mission combine plusieurs pannes de points différents du cours.
- **Une méthode, répétée** : symptôme, périmètre, hypothèse, preuve, correction, contrôle. Chaque panne enseignée donne le mot exact de la
  sortie qui la trahit (état, compteur, code, drapeau).
- **Lecture de `show` et de `debug`** : au moins un écran par chapitre fait lire une vraie sortie IOS XE et y trouver l'information. Les `debug`
  utiles du sujet sont simulés, avec leurs messages d'erreur, et arrêtés proprement (`undebug all`) ; rappelle le risque en production.
- **« Configure and verify »** (1.6, 1.7, 2.3) : l'apprenant tape tout, puis prouve que cela marche ; deux missions au moins restent des pannes.
- **« Describe »** (1.8, 2.1, 2.2, 3.4) : schémas animés, jeux, lecture de sorties. Les missions existent quand même : réseau
  préconfiguré à explorer, relevés à faire (suivre un label, retrouver un RT, lire une table de liaisons), petites configurations guidées.
- **Simulateur** : CLI Cisco IOS XE 17.12 fidèle (modes, abréviations, `?`, erreurs `% Invalid input detected at '^' marker.`,
  sorties `show` au format exact). Pars du moteur de la colonne « Moteur à copier » en le recopiant dans ton dossier, sans jamais
  modifier le cours d'origine ; renomme son espace de noms global. Retire ce que ton cours n'utilise pas. Une commande réelle mais non simulée
  répond clairement qu'elle ne l'est pas, elle ne fait jamais semblant d'agir.
- **Sorties réelles** : compare avec la documentation Cisco et le dépôt GitHub public `CiscoTestAutomation/genieparser` (sorties IOS XE).
- **Préparation à l'examen** : chaque chapitre se termine par des questions « style examen » originales (scénario, sortie à
  interpréter, choix de la bonne commande, glisser-déposer), avec une explication pour chaque proposition fausse. Jamais de question
  réelle. La bonne réponse n'est pas toujours la plus longue. Le dernier chapitre balaie tous les points du programme du cours.
- `recap` de chaque chapitre : cite les numéros du programme couverts (ex. « 1.9.c »).
- **Langue** : français ; termes Cisco, commandes et mots-clés du programme en anglais, expliqués à la première apparition.
- Univers Aurora ; adresses privées ou de documentation, AS privés ; aucun logo ni marque graphique Cisco ; ne pas présenter
  le cours comme une formation officielle.
- **Taille** : aucun fichier de plus de 200 Ko. Les moteurs `enaredist`, `enampls` et `enadmvpn` risquent de dépasser : découpe-les en
  `sim-<partie>.js` ou `engine-<partie>.js` et donne la liste `files` exacte dans ta réponse finale. Ne touche pas à `catalog.js`.
- **Exactitude avant tout** : en cas de doute sur un comportement IOS XE ou un point du programme, vérifie dans la
  documentation publique Cisco plutôt que d'affirmer ; signale dans ta réponse finale ce qui reste incertain.

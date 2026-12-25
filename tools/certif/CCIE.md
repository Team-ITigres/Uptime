# Parcours certification : CCIE Enterprise Infrastructure, examen pratique v1.1

Suite du CCNP Enterprise (choix du propriétaire, 25/12/2026) : après ENCOR 350-401 (`tools/certif/ENCOR.md`), qui est aussi l'examen
écrit qualifiant du CCIE, et ENARSI 300-410 (`tools/certif/ENARSI.md`). Il ne reste donc à préparer que **l'examen pratique de
8 heures**. Section « Certifications », même méthode et même forme ; ce fichier ne répète que ce qui change ou ce dont un agent a besoin.

## Décisions de l'équipe (reprises d'ENCOR et d'ENARSI)
- Tout en français, entraînement compris. Les termes Cisco, les commandes et le vocabulaire de l'examen restent en anglais dans le texte.
- L'apprenant a suivi les 14 cours `enc*` **et** les 13 cours `ena*` : on s'appuie dessus et on y renvoie, on ne les refait pas.
- Toujours ludique, avec des labs. Objectif : le niveau du lab. Un simulateur ne remplace pas des heures sur une vraie maquette : le dire
  franchement à l'apprenant, une fois, dans la page de la certification.
- Sous-agents : Claude Opus 5.6.
- Les lignes de `catalog.js` et ce plan portent les mêmes titres : changer les deux ensemble.

## L'examen (source : programme officiel Cisco, v1.1, lu en entier le 25/12/2026)
`https://learningcontent.cisco.com/documents/marketing/exam-topics/CCIE_EI_v1.1_Blue_Print.pdf`
(« 2023 Cisco Systems, Inc. », document « Cisco Public », PDF produit le 27 mars 2023)

CCIE Enterprise Infrastructure v1.1 : lab de huit heures, au clavier. Le candidat doit « plan, design, operate, and optimize » des solutions
**dual-stack (IPv4 et IPv6)** pour des réseaux d'entreprise complexes, puis les programmer et les automatiser. Chaque point peut être évalué
sur **tout le cycle de vie du réseau**, sauf mention contraire. Tout le tableau vient de ce PDF : énoncés traduits, termes Cisco conservés.

| Poids | Domaine | Points du programme |
|---|---|---|
| 30 % | 1.0 Network Infrastructure | **1.1 Switched campus** : 1.1.a administration du switch ((i) table d'adresses MAC, (ii) errdisable recovery, (iii) L2 MTU) ; 1.1.b protocoles de couche 2 ((i) CDP, LLDP, (ii) UDLD) ; 1.1.c VLAN ((i) access ports, (ii) trunk ports 802.1Q, (iii) native VLAN, (iv) manual VLAN pruning, (v) normal range et extended range VLANs, (vi) voice VLAN) ; 1.1.d EtherChannel ((i) LACP, static, (ii) Layer 2, Layer 3, (iii) load balancing, (iv) EtherChannel misconfiguration guard, (v) reconnaître les cas d'usage du multichassis EtherChannel) ; 1.1.e Spanning Tree Protocol ((i) PVST+, Rapid PVST+, MST, (ii) switch priority, port priority, réglage du port/path cost, STP timers, (iii) PortFast, BPDU guard, BPDU filter, (iv) loop guard, root guard) · **1.2 Routing concepts** : 1.2.a administrative distance ; 1.2.b static routing (unicast, multicast) ; 1.2.c policy-based routing ; 1.2.d VRF-Lite ; 1.2.e routage par VRF avec BGP, EIGRP, OSPF et static ; 1.2.f route leaking entre VRF avec route maps et VASI ; 1.2.g route filtering avec BGP, EIGRP, OSPF et static ; 1.2.h redistribution entre BGP, EIGRP, OSPF et static ; 1.2.i authentification des protocoles de routage ; 1.2.j Bidirectional Forwarding Detection ; 1.2.k L3 MTU · **1.3 EIGRP** : 1.3.a adjacencies ; 1.3.b best path selection ((i) reported distance, computed distance, feasible distance, feasibility condition, successor, feasible successor, (ii) classic metrics et wide metrics) ; 1.3.c operations ((i) fonctionnement général, (ii) topology table, (iii) types de paquets, (iv) stuck-in-active, (v) graceful shutdown) ; 1.3.d named mode ; 1.3.e optimization, convergence, scalability ((i) query propagation boundaries, (ii) leak-map avec summary routes, (iii) EIGRP stub avec leak map) · **1.4 OSPF (v2 et v3)** : 1.4.a adjacencies ; 1.4.b OSPFv3 address family support ; 1.4.c network types, area types ; 1.4.d path preference ; 1.4.e operations ((i) fonctionnement général, (ii) graceful shutdown, (iii) GTSM, Generic TTL Security Mechanism) ; 1.4.f optimization, convergence, scalability ((i) metrics, (ii) LSA throttling, SPF tuning, (iii) stub router, (iv) prefix suppression) · **1.5 BGP** : 1.5.a relations IBGP et EBGP ((i) peer groups, templates, (ii) active, passive, (iii) timers, (iv) dynamic neighbors, (v) 4-byte AS numbers, (vi) private AS numbers) ; 1.5.b path selection ((i) attributes, (ii) best path selection algorithm, (iii) load balancing) ; 1.5.c routing policies ((i) attribute manipulation, (ii) conditional advertisement, (iii) outbound route filtering, (iv) standard et extended communities, (v) multihoming) ; 1.5.d AS path manipulations ((i) `local-as`, `allowas-in`, `remove-private-as`, (ii) AS path prepending, (iii) regular expressions) ; 1.5.e convergence and scalability ((i) route reflectors, (ii) aggregation, as-set) ; 1.5.f autres fonctions, dont soft reconfiguration et route refresh · **1.6 Multicast** : 1.6.a Layer 2 multicast ((i) IGMPv2, IGMPv3, (ii) IGMP snooping, PIM snooping, (iii) IGMP querier, (iv) IGMP filter, (v) MLD) ; 1.6.b reverse path forwarding check ; 1.6.c PIM ((i) sparse mode, (ii) static RP, BSR, Auto-RP, (iii) group-to-RP mapping, (iv) Source Specific Multicast, (v) multicast boundary, RP announcement filter, (vi) PIMv6 anycast RP, (vii) IPv4 anycast RP avec MSDP, (viii) multicast multipath) |
| 25 % | 2.0 Software-Defined Infrastructure | **2.1 Cisco SD-Access** : 2.1.a underlay ((i) manual, (ii) LAN automation / PnP, (iii) device discovery et device management, (iv) extended nodes / policy extended nodes) ; 2.1.b overlay ((i) LISP, BGP control planes, (ii) VXLAN data plane, (iii) Cisco TrustSec policy plane, (iv) L2 flooding, (v) native multicast) ; 2.1.c fabric design ((i) single-site campus, (ii) multisite, (iii) fabric in a box) ; 2.1.d fabric deployment ((i) host onboarding, (ii) authentication templates, (iii) port configuration, (iv) multisite remote border, (v) border priority, (vi) ajout d'équipements à la fabric) ; 2.1.e fabric border handoff ((i) SDA, SDWAN, IP transits, (ii) peer device, « fusion router », (iii) Layer 2 border handoff) ; 2.1.f segmentation ((i) macro segmentation par virtual networks, (ii) micro-level segmentation par SGT et SGACL) · **2.2 Cisco SD-WAN** : 2.2.a controller architecture ((i) management plane, vManage, (ii) orchestration plane, vBond, (iii) control plane, vSmart) ; 2.2.b SD-WAN underlay ((i) WAN Cloud Edge : AWS, Azure, Google Cloud, (ii) WAN Edge matériel, (iii) déploiements greenfield, brownfield et hybrid, (iv) system configuration : system IP, site ID, org name, adresse vBond, (v) transport configuration : interfaces underlay et tunnel, allowed services, TLOC extension) ; 2.2.c Overlay Management Protocol, OMP ((i) OMP attributes, (ii) IPsec key management, (iii) route aggregation, (iv) redistribution, (v) fonctions en plus : BGP AS path propagation, SDA integration) ; 2.2.d configuration templates ((i) CLI, (ii) feature, (iii) device templates) ; 2.2.e centralized policies ((i) data policies, (ii) application-aware routing policies, (iii) control policies) ; 2.2.f localized policies ((i) access lists, (ii) route policies) |
| 15 % | 3.0 Transport Technologies and Solutions | **3.1 Static point-to-point GRE tunnels** · **3.2 MPLS** : 3.2.a operations ((i) label stack, LSR, LSP, (ii) LDP, (iii) MPLS ping, MPLS traceroute) ; 3.2.b L3VPN ((i) routage PE-CE avec BGP, (ii) MP-BGP VPNv4/VPNv6 de base) · **3.3 DMVPN** : 3.3.a **troubleshoot** DMVPN Phase 3 avec dual hub ((i) NHRP, (ii) IPsec/IKEv2 avec preshared key) |
| 15 % | 4.0 Infrastructure Security and Services | **4.1 Device security on Cisco IOS XE** : 4.1.a control plane policing and protection ; 4.1.b AAA · **4.2 Network security** : 4.2.a sécurité du switch ((i) VACL, PACL, (ii) storm control, (iii) DHCP snooping, DHCP option 82, (iv) IP Source Guard, (v) Dynamic ARP Inspection, (vi) port security) ; 4.2.b sécurité du routeur ((i) IPv6 traffic filters, (ii) IPv4 access control lists, (iii) Unicast Reverse Path Forwarding) ; 4.2.c sécurité de l'infrastructure IPv6 ((i) RA Guard, (ii) DHCP Guard, (iii) binding table, (iv) device tracking, (v) ND Inspection/Snooping, (vi) Source Guard) · **4.3 System management** : 4.3.a device management ((i) console et VTY, (ii) SSH, SCP, (iii) RESTCONF, NETCONF) ; 4.3.b SNMP (v2c, v3) ; 4.3.c logging ((i) local logging, syslog, debugs, conditional debugs, (ii) configuration change notification and logging, (iii) timestamps) · **4.4 Quality of Service** : 4.4.a architecture DiffServ ; 4.4.b classification, trust boundary ; 4.4.c NBAR ; 4.4.d marquage DSCP dans les en-têtes IPv4 et IPv6 ; 4.4.e policing, shaping ; 4.4.f congestion management and avoidance ; 4.4.g HQoS ; 4.4.h QoS de couche 3 de bout en bout avec MQC · **4.5 Network services** : 4.5.a FHRP ((i) HSRP, VRRP, (ii) redondance par IPv6 RS/RA) ; 4.5.b synchronisation du temps ((i) NTP client, (ii) PTP, considérations de conception) ; 4.5.c DHCP sur équipements Cisco ((i) client, server, relay, (ii) options, (iii) intégration SLAAC/DHCPv6, (iv) stateful, stateless DHCPv6, (v) DHCPv6 Prefix Delegation) ; 4.5.d NAT IPv4 ((i) static NAT, PAT, (ii) dynamic NAT, PAT, (iii) policy-based NAT, PAT, (iv) VRF-aware NAT, PAT, (v) VASI NAT) · **4.6 Network optimization** : 4.6.a IP SLA (sondes ICMP, UDP, TCP) ; 4.6.b tracking objects and lists ; 4.6.c Flexible NetFlow · **4.7 Network operations** : 4.7.a capture de trafic ((i) SPAN, RSPAN, ERSPAN, (ii) embedded packet capture) ; 4.7.b outils de dépannage ((i) data path packet trace, (ii) conditional debugger, `debug platform condition`) |
| 15 % | 5.0 Infrastructure Automation and Programmability | **5.1 Data encoding formats** : 5.1.a JSON ; 5.1.b XML ; 5.1.c YAML ; 5.1.d Jinja · **5.2 Automation and scripting** : 5.2.a EEM applets ; 5.2.b Guest shell ((i) environnement Linux, (ii) CLI Python module, (iii) EEM Python module) · **5.3 Programmability** : 5.3.a API de vManage ((i) Python `requests` et Postman, (ii) monitoring endpoints, (iii) configuration endpoints) ; 5.3.b API de Cisco DNA Center en HTTP (GET, PUT, POST), par Python `requests` et Postman ; 5.3.c déployer et vérifier la model-driven telemetry ((i) souscription on-change avec gRPC) |

Soit 21 points numérotés, 85 sous-points à lettre et 166 détails en chiffres romains.

**Verbes** : le programme n'en donne presque pas ; par défaut, un point se conçoit, se déploie, s'exploite et se dépanne. Exceptions : 1.1.d (v)
« identify use cases » et 4.5.b (ii) « design considerations » (conception seulement), 3.3.a « troubleshoot », 5.3.c « deploy and verify ».

### Matériel et logiciels (liste officielle, lue le 25/12/2026)
`https://learningcontent.cisco.com/documents/marketing/exam-topics/CCIEEIv1.1-equipment_and_SW.pdf`
- Virtuel : Catalyst 8000V en **IOS XE 17.9**, IOSv en IOS 15.8, IOSv-L2 en IOS 15.2, **SD-WAN 20.9** (vManage, vBond, vSmart, cEdge), **DNA Center 2.3**.
- Physique : Catalyst 9300 en IOS XE 17.9. À côté : ISE 3.1 et un poste Linux.
- Des versions plus récentes peuvent apparaître, mais seules les fonctions présentes dans cette liste sont évaluées.

### Ce qui a changé de la v1.0 à la v1.1
Source : notes de version officielles (`…/exam-topics/CCIE_EI_v1.1_Release_Notes.pdf`, 27 mars 2023). Domaines et poids inchangés, moins de 20 % de différence.
- Sortis : VTP et VLAN database, EIGRP IP FRR, OSPF Loop-free alternate, BGP multipath et add-path, extranet MPLS, per-tunnel QoS, FlexVPN, API d'IOS XE en 5.3.
- Entrés : cas d'usage du multichassis EtherChannel, route leaking par route maps et VASI, L3 MTU, OSPFv3 address families, GRE statique, YAML, Jinja.
  SD-Access et SD-WAN entièrement réécrits. **802.1X n'a pas disparu** : il est couvert à travers SD-Access (2.1.d).
- **Piège** : une première version de ces notes (`CCIEEIv1.1_ReleaseNotes.pdf`, 6 mars 2023) est toujours en ligne et se contredit : elle retire
  la telemetry et garde le per-tunnel QoS dans son tableau. Le programme du 27 mars fait foi : telemetry gardée, per-tunnel QoS sorti.

### Format et avenir de l'examen
Les pages de `learningnetwork.cisco.com` ne se lisent pas automatiquement (contenu construit par JavaScript). Ce qui suit vient des
**extraits de recherche** de ces pages officielles, pas d'une lecture directe : à confirmer dans un navigateur avant de l'afficher dans l'application.
- **Module Design (DES), 3 h** : scénarios sur le web, documents fournis, aucun accès aux équipements ; retour en arrière impossible ; la valeur
  des questions n'est pas affichée. Formes citées : glisser-déposer, choix unique, choix multiple, liste déroulante.
- **Module Deploy, Operate and Optimize (DOO), 5 h** : équipements, plus des questions web ; retour en arrière possible. Pas de passage d'un module à l'autre.
- **Réussite** : dépasser le seuil global des deux modules **et** un minimum dans chacun. Aucune valeur chiffrée trouvée : ne jamais en affirmer une.
- **Changement annoncé** : Design passe à 2 h, DOO reste à 5 h, un module « AI DOO » d'1 h s'ajoute. Premier lab concerné : Data Center, juin 2027.
  Pour Enterprise Infrastructure : **février 2028, « to be confirmed »**. Mêmes exam topics pour tous les modules ; publication au moins six mois avant.
- Aucune v1.2 ni v2.0 officielle du programme trouvée. Des sites de vente de « dumps » annoncent un module d'IA dès avril 2026 : contredit par Cisco, à ignorer.
- Entrée en vigueur de la v1.1 : 20 septembre 2023, source tierce seulement.

## Découpage proposé : 17 cours et un lab blanc
Chaque cours est au format standard d'Uptime (`STANDARD.md`, `tools/CREATION.md`, `tools/PEDAGO.md`) : 12 chapitres, 8 missions.

| # | id | Titre | Programme couvert | Cours sur lesquels il s'appuie | Moteur à copier |
|---|---|---|---|---|---|
| 1 | `ccicampus` | Campus commuté : de la boucle à la conception | 1.1 | `l2`, `encl2`, `encdesign` | `encl2` |
| 2 | `cciigp` | EIGRP et OSPF : convergence et passage à l'échelle | 1.3, 1.4 | `encigp`, `enaeigrp`, `enaospf` | `enaospf`, plus `enaeigrp` |
| 3 | `cciroute` | Plusieurs tables, plusieurs protocoles | 1.2 (sauf le statique multicast) | `enaredist`, `enavrf` | `enaredist`, plus VRF et BFD d'`enavrf` |
| 4 | `ccibgp` | BGP expert : politiques, multihoming et échelle | 1.5 | `enabgp`, `enapolicy` | `enapolicy` |
| 5 | `ccimcast` | Multicast expert : IPv4, IPv6 et points de rendez-vous | 1.6 ; part multicast de 1.2.b | `encmcast`, `ipv6` | `encmcast` |
| 6 | `ccisda` | SD-Access : underlay, overlay et conception | 2.1.a, 2.1.b, 2.1.c | `encsda`, `encsec`, `ccimcast` | `encsda` |
| 7 | `ccisdaop` | SD-Access : déployer, raccorder et segmenter | 2.1.d, 2.1.e, 2.1.f | `ccisda`, `nac`, `encsec` | `ccisda` |
| 8 | `ccisdwan` | SD-WAN : contrôleurs, transports, OMP et templates | 2.2.a, 2.2.b, 2.2.c, 2.2.d | `encsdwan`, `cloudnet` | `encsdwan` |
| 9 | `ccisdwpol` | SD-WAN : politiques centralisées et localisées | 2.2.e, 2.2.f | `ccisdwan`, `encqos`, `enapolicy` | `ccisdwan` |
| 10 | `ccimpls` | MPLS et L3VPN dual-stack | 3.2 | `enampls`, `enabgp` | `enampls` |
| 11 | `ccidmvpn` | GRE et DMVPN Phase 3 à deux hubs | 3.1, 3.3 | `encvirt`, `enadmvpn` | `enadmvpn` |
| 12 | `ccisec` | Sécuriser le port, le routeur et le plan de contrôle | 4.1, 4.2 | `l2`, `enactrl`, `enafiltre` | `enafiltre`, plus `l2` et `enactrl` |
| 13 | `cciserv` | Services dual-stack : FHRP, DHCP, NAT et VASI | 4.5 | `encsvc`, `enadhcp`, `cciroute` | `encsvc`, plus `enadhcp` et la paire VASI de `cciroute` |
| 14 | `cciqos` | QoS de bout en bout et hiérarchique | 4.4 | `qos`, `encqos` | `encqos` |
| 15 | `cciops` | Exploiter et prouver : journaux, sondes et captures | 4.3, 4.6, 4.7 | `encassur`, `enamgmt`, `enaperf` | `encassur`, plus `enamgmt` |
| 16 | `cciauto` | Automatiser sur l'équipement | 5.1, 5.2 | `encprog`, `auto` | `encprog` |
| 17 | `cciapi` | Piloter par API : vManage, DNA Center et telemetry | 5.3 | `encprog`, `enamgmt`, `ccisdwan` | `encprog`, plus la telemetry d'`enamgmt` |
| 18 | — | Lab blanc CCIE (dans l'application) | tout, en deux modules | — | moteurs des cours `cci*` |

### Pourquoi 17 cours
- **Le poids** : 5 cours pour 30 %, 4 pour 25 %, 2 pour 15 %, 4 pour 15 %, 2 pour 15 %. Le domaine 4 est surreprésenté, car il réunit sept
  sujets sans rapport entre eux. L'estimation de préparation reste juste : moyenne des cours d'un domaine, puis poids officiels.
- **Ce qui est regroupé** : EIGRP et OSPF (déjà dépannés dans `ena*`, il ne reste que l'échelle et la convergence) ; GRE et DMVPN ;
  administration, mesure et capture ; formats de données, EEM et Guest Shell.
- **Ce qui est séparé** : SD-Access et SD-WAN en deux cours chacun (44 détails au programme, un seul cours ENCOR de découverte pour chacun).
- **La conception n'a pas son propre cours** : chaque cours contient un chapitre « côté concepteur » (voir le brief). Le module Design se
  prépare ainsi sur tous les sujets, et le lab blanc le met à l'épreuve.

### Ce qu'ENCOR et ENARSI ont déjà fait, et ce que le CCIE ajoute
Un cours `cci*` rappelle la base en une phrase, renvoie au cours, puis **combine, conçoit et dépanne en profondeur**.

| Cours | Déjà acquis (ne pas refaire) | Ce qui est nouveau |
|---|---|---|
| `ccicampus` | `encl2` : trunks, LACP et PAgP, RSTP, MST, root guard, BPDU guard ; `l2` : bases ; `encdesign` : modèles 2-tier et 3-tier | table MAC et son vieillissement, L2 MTU de bout en bout, UDLD contre loop guard, voice et extended VLANs, EtherChannel de couche 3 et choix du hachage, timers STP, effets de BPDU filter, multichassis EtherChannel : quand et pourquoi |
| `cciigp` | `enaeigrp` : named mode, wide metrics, SIA, stub, authentification ; `enaospf` : familles d'adresses, types de réseau et d'aire, préférence des chemins | bornes de query prouvées, `leak-map` sur résumé et sur stub, graceful shutdown des deux protocoles, GTSM, LSA et SPF throttling chiffrés, stub router, prefix suppression ; migration d'EIGRP vers OSPF sans coupure |
| `cciroute` | `enaredist` : redistribution mutuelle, tags, distances ; `enavrf` : VRF-Lite, PBR, BFD | tout cela **par VRF** et en dual-stack, fuites par route maps et `route-target`, VASI avec protocole au-dessus, boucles entre VRF, L3 MTU et adjacences bloquées, BFD et statiques |
| `ccibgp` | `enabgp` : sessions, route reflector, 4-byte AS, `bgp listen` ; `enapolicy` : attributs, communities, agrégats et leurs maps, `continue` | peer templates (session et policy, héritage), conditional advertisement avec `exist-map` et `non-exist-map`, ORF, extended communities, load balancing et `dmzlink-bw`, active et passive, multihoming complet sans transit, route reflectors redondants |
| `ccimcast` | `encmcast` : RPF, PIM SM, SSM, BSR et Auto-RP au premier usage, MSDP, IGMP snooping | multicast IPv6 (MLD, PIMv6, embedded RP pour situer), anycast RP en v4 et en v6, IGMP filter, `ip multicast boundary`, RP announcement filter, `ip mroute`, multipath, PIM snooping, conflits de group-to-RP mapping |
| `ccisda` | `encsda` : rôles, LISP, VXLAN, IS-IS d'underlay, MTU, tour de la console ; `encsec` : TrustSec | underlay manuel contre LAN Automation, PnP, discovery, extended et policy extended nodes, plan de contrôle LISP/BGP contre LISP Pub/Sub, L2 flooding, native multicast, choix single-site, multisite ou fabric in a box |
| `ccisdaop` | `encsda` : onboarding et sortie vers le routeur de fusion en version guidée ; `nac` : 802.1X et ISE ; `encsec` : SGT, SGACL, SXP | authentication templates (Open, Closed, Low Impact), ports et pools, border priority, remote border, transits SDA, SD-WAN et IP, Layer 2 handoff, ajout ou remplacement d'un nœud, matrice de politiques et dépannage du port jusqu'au pare-feu |
| `ccisdwan` | `encsdwan` : entrée d'un site, connexions de contrôle, OMP, VPN, BFD, premiers templates | TLOC extension, allowed services, NAT et `color`, WAN Edge cloud, greenfield, brownfield et hybrid, attributs OMP un par un, clés IPsec et rekey, agrégation, redistribution, AS path propagation, intégration SDA, templates à variables et par lot |
| `ccisdwpol` | `encsdwan` : une control policy, une app-route policy, un site hub | data policies (traffic, `nat use-vpn 0`, `set` vers TLOC ou service), topologies hub-and-spoke, régionale et maillage partiel, service insertion, seuils SLA et repli, ACL et route policies localisées, ordre d'application complet |
| `ccimpls` | `enampls` : LDP, PHP, VPNv4, RD, RT, OSPF et BGP en PE-CE, `as-override`, MPLS ping et traceroute | VPNv6 et 6VPE, client multihomé et `soo`, `allowas-in` contre `as-override`, route reflector VPN, MTU et labels, dépannage du CE au CE avec une seule faute par plan (IGP, LDP, MP-BGP, VRF) |
| `ccidmvpn` | `enadmvpn` : hub unique, phases 1 à 3, `redirect` et `shortcut`, IKEv2 ; `encvirt` : GRE et IPsec | deux hubs (un nuage ou deux), bascule et retour, routage au-dessus avec deux hubs, `tunnel key` et `shared`, IPv6 dans le tunnel, front-door VRF, récursion, MTU et MSS, GRE statique en secours |
| `ccisec` | `enactrl` : AAA, CoPP ; `enafiltre` : ACL, uRPF, First Hop Security IPv6 ; `l2` : port security, DHCP snooping et DAI au premier usage | VACL et PACL et leur ordre avec les ACL routées, storm control, option 82 et relais, chaîne snooping puis Source Guard puis DAI, control plane protection, stratégie complète d'un port d'accès dual-stack qui ne coupe personne |
| `cciserv` | `encsvc` : HSRP, VRRP, NAT, NTP, PTP ; `enadhcp` : serveur, relais, DHCPv6, prefix delegation | redondance par RS/RA et préférence, FHRP dual-stack avec suivi, NAT par route map, VRF-aware NAT, VASI NAT, DHCP par VRF, enchaînement délégation puis SLAAC, PTP côté conception |
| `cciqos` | `encqos` : lecture de toutes les politiques, WRED, policing ; `qos` : principes | **écrire** la politique entière : frontière de confiance, NBAR, marquage IPv4 et IPv6, HQoS (shape parent, files enfant), QoS à travers GRE, IPsec, MPLS et SD-WAN, preuve de bout en bout par les compteurs |
| `cciops` | `encassur` : SPAN, IP SLA, NetFlow, `packet-trace` ; `enamgmt` : SSH, SCP, SNMPv3, syslog ; `enaperf` : responder, IPFIX | embedded packet capture, archive et configuration change logging, listes d'objets suivis (booléennes, seuil, poids), lecture poussée de `packet-trace` (FIA trace), activer NETCONF et RESTCONF, choisir l'outil qui prouve en premier |
| `cciauto` | `encprog` : JSON, Python, EEM, NETCONF, RESTCONF ; `auto` : Ansible, Jinja | XML et YAML corrigés à la main, Jinja avec boucles, conditions et données dual-stack, Guest Shell (activation, réseau, modules `cli` et `eem`), politique EEM en Python, script qui répare sans aggraver |
| `cciapi` | `encprog` : jetons des deux API, inventaire, codes HTTP ; `enamgmt` : souscriptions telemetry côté équipement | vManage en écriture (template, attachement, suivi de la tâche), endpoints de monitoring, DNA Center en POST et PUT avec suivi de tâche, collections Postman, telemetry on-change en gRPC jusqu'au collecteur |

### Fichiers `story.js` utiles
À lire par leurs sommaires et `recap`, puis en entier seulement pour la ligne du cours à créer :
- Domaine 1 : `courses/{encl2,encdesign,enaeigrp,enaospf,enaredist,enavrf,enabgp,enapolicy,encmcast}/story.js`
- Domaine 2 : `courses/{encsda,encsdwan,encsec,nac,cloudnet}/story.js`
- Domaine 3 : `courses/{enampls,enadmvpn,encvirt}/story.js`
- Domaine 4 : `courses/{enactrl,enafiltre,encsvc,enadhcp,encqos,qos,encassur,enamgmt,enaperf,l2}/story.js`
- Domaine 5 : `courses/{encprog,auto,enamgmt}/story.js`

## Moteurs à construire
État vérifié le 25/12/2026 par recherche de mots-clés dans `courses/*/engine*.js`, `sim*.js` et `console*.js`, pas par des essais : un agent
confirme au terminal avant de s'appuyer dessus. Règle inchangée : on **copie** le moteur dans son dossier, on ne modifie jamais le cours d'origine.

| Moteur | Construit par | Ce qui existe déjà | Ce qui manque |
|---|---|---|---|
| Campus complet | `ccicampus` | `encl2` : trunks, EtherChannel et misconfig guard, RSTP, MST, errdisable | UDLD actif, table MAC réglable, MTU par lien, voice VLAN, port-channel routé |
| IGP à l'échelle | `cciigp` | `enaeigrp` et `enaospf`, deux moteurs séparés | les réunir ; `leak-map` (accepté par `enaredist` seulement), graceful shutdown, `ttl-security`, `prefix-suppression` et `timers throttle` (refusés par `enaospf` comme non simulés) |
| **Multi-VRF, multi-protocole et VASI** | `cciroute` | `enaredist` : redistribution complète, table globale ; `enavrf` : VRF, PBR, BFD | redistribution et filtrage dans chaque VRF, interfaces `vasileft` et `vasiright` (aucune trace), MTU IP et adjacences bloquées |
| BGP étendu | `ccibgp` | `enapolicy` : politiques, agrégats, voisins dynamiques | templates, ORF, `exist-map` et `non-exist-map`, extended communities, `dmzlink-bw` (aucune trace ; `advertise-map` n'existe que pour les agrégats) |
| **Multicast IPv6** | `ccimcast` | `encmcast` : IPv4 complet, `Multicast Multipath` et `PIM Snooping` affichés mais toujours inactifs | MLD, PIMv6, anycast RP v6, `ip multicast boundary`, RP announcement filter, IGMP filter |
| **Fabric à plusieurs sites** | `ccisda`, étendu par `ccisdaop` | `encsda` : une fabric, LISP, VXLAN, console de type contrôleur ; LAN Automation, extended nodes et transits présents dans la console | flooding, native multicast, second site, transits calculés, border priority, authentication templates, matrice SGACL (à reprendre d'`encsec`) |
| SD-WAN complet | `ccisdwan` | `encsdwan` : contrôle, OMP, BFD, templates, control et app-route policies | TLOC extension et data policy (aucune trace), clés, agrégation, redistribution, WAN Edge cloud |
| Politiques SD-WAN | `ccisdwpol` | moteur de `ccisdwan` | data policies, service insertion, ACL et route policies localisées |
| VPNv6 | `ccimpls` | `enampls` : IPv4 et VPNv4 seulement, les autres familles sont refusées | `vpnv6`, `address-family ipv6 vrf`, `soo`, route reflector VPN |
| DMVPN à deux hubs | `ccidmvpn` | `enadmvpn` : hub unique, Phase 3, IKEv2 | second hub, priorités NHS, IPv6 dans le tunnel, bascule dans le temps |
| Port d'accès sécurisé | `ccisec` | `enafiltre` : ACL, uRPF, IPv6 FHS ; `l2` : port security, snooping, DAI | réunir les deux ; VACL (aucune trace), PACL, storm control actif, chaîne IPv4 complète |
| NAT par VRF et VASI | `cciserv` | `encsvc` : NAT et `route-map` ; `enadhcp` : DHCP | NAT par VRF, VASI NAT, RS/RA à plusieurs routeurs |
| **Guest Shell et EEM Python** | `cciauto` | `encprog` : interpréteur Python, EEM en applets ; Jinja en partie | Guest Shell (aucune trace), modules `cli` et `eem`, rendu Jinja complet, YAML et XML |
| API en écriture et collecteur | `cciapi` | `encprog` : lecture `dataservice` et `dna/intent`, `requests` ; `enamgmt` : souscriptions on-change | écritures vManage et DNA Center avec tâches asynchrones, vue de type Postman, collecteur gRPC |
| Capture de paquets | `cciops` | `encassur` : SPAN, `packet-trace`, `debug platform condition` | `monitor capture` (aucune trace), `archive` et `log config` |

`cciqos` n'a pas de moteur neuf : il prolonge `encqos`, qui calcule déjà files, shaping hiérarchique et WRED ; ajouter les flux IPv6 et la copie du
DSCP dans l'en-tête d'un tunnel. Quatre moteurs sont vraiment lourds : `cciroute`, `ccimcast`, `ccisda` et `cciauto`.

### Ordre de lancement et dépendances
Ordre conseillé à l'apprenant : celui du tableau. Pour la création, un cours ne part que lorsque ceux dont il copie le moteur sont publiés :
- `ccisdaop` attend `ccisda` ; `ccisdwpol` attend `ccisdwan` ; `cciserv` attend `cciroute` (VASI).
- `ccisda` renvoie à `ccimcast` (native multicast) et `cciapi` à `ccisdwan` (templates) : ordre de lecture seulement, pas de moteur partagé.
- **Vague 1** (6 agents au plus) : `cciroute`, `cciigp`, `ccibgp`, `ccimcast`, `ccisda`, `ccisdwan`.
- **Vague 2** : `ccicampus`, `ccimpls`, `ccidmvpn`, `ccisec`, `cciauto`, `cciops`.
- **Vague 3** : `ccisdaop`, `ccisdwpol`, `cciserv`, `cciqos`, `cciapi`.
- **Vague 4** : lab blanc, une fois au moins un cours publié et relu par domaine.

## Table de couverture : chaque point du programme et son cours
Le cours en gras est responsable du point (il l'enseigne et l'évalue en entier, tous les détails en chiffres romains compris) ; les autres le
mettent en pratique dans leur contexte.

| Point | Cours | Point | Cours |
|---|---|---|---|
| 1.1.a (i) à (iii) | **`ccicampus`** | 2.2.d (i) à (iii) | **`ccisdwan`**, `cciapi` |
| 1.1.b (i), (ii) | **`ccicampus`** | 2.2.e (i) à (iii) | **`ccisdwpol`** |
| 1.1.c (i) à (vi) | **`ccicampus`** | 2.2.f (i), (ii) | **`ccisdwpol`** |
| 1.1.d (i) à (v) | **`ccicampus`** | 3.1 | **`ccidmvpn`** |
| 1.1.e (i) à (iv) | **`ccicampus`** | 3.2.a (i) à (iii) | **`ccimpls`** |
| 1.2.a | **`cciroute`** | 3.2.b (i), (ii) | **`ccimpls`** |
| 1.2.b, unicast | **`cciroute`** | 3.3.a (i), (ii) | **`ccidmvpn`** |
| 1.2.b, multicast | **`ccimcast`** | 4.1.a | **`ccisec`** |
| 1.2.c | **`cciroute`** | 4.1.b | **`ccisec`** |
| 1.2.d | **`cciroute`** | 4.2.a (i) à (vi) | **`ccisec`** |
| 1.2.e | **`cciroute`** | 4.2.b (i) à (iii) | **`ccisec`** |
| 1.2.f | **`cciroute`** | 4.2.c (i) à (vi) | **`ccisec`** |
| 1.2.g | **`cciroute`**, `ccibgp` | 4.3.a (i) à (iii) | **`cciops`** |
| 1.2.h | **`cciroute`** | 4.3.b | **`cciops`** |
| 1.2.i | **`cciroute`**, `cciigp`, `ccibgp` | 4.3.c (i) à (iii) | **`cciops`** |
| 1.2.j | **`cciroute`** | 4.4.a | **`cciqos`** |
| 1.2.k | **`cciroute`**, `ccidmvpn` | 4.4.b | **`cciqos`** |
| 1.3.a | **`cciigp`** | 4.4.c | **`cciqos`** |
| 1.3.b (i), (ii) | **`cciigp`** | 4.4.d | **`cciqos`** |
| 1.3.c (i) à (v) | **`cciigp`** | 4.4.e | **`cciqos`** |
| 1.3.d | **`cciigp`** | 4.4.f | **`cciqos`** |
| 1.3.e (i) à (iii) | **`cciigp`** | 4.4.g | **`cciqos`** |
| 1.4.a | **`cciigp`** | 4.4.h | **`cciqos`** |
| 1.4.b | **`cciigp`** | 4.5.a (i), (ii) | **`cciserv`** |
| 1.4.c | **`cciigp`** | 4.5.b (i), (ii) | **`cciserv`** |
| 1.4.d | **`cciigp`** | 4.5.c (i) à (v) | **`cciserv`** |
| 1.4.e (i) à (iii) | **`cciigp`** | 4.5.d (i) à (v) | **`cciserv`** |
| 1.4.f (i) à (iv) | **`cciigp`** | 4.6.a | **`cciops`** |
| 1.5.a (i) à (vi) | **`ccibgp`** | 4.6.b | **`cciops`**, `cciserv` |
| 1.5.b (i) à (iii) | **`ccibgp`** | 4.6.c | **`cciops`** |
| 1.5.c (i) à (v) | **`ccibgp`** | 4.7.a (i), (ii) | **`cciops`** |
| 1.5.d (i) à (iii) | **`ccibgp`**, `ccimpls` | 4.7.b (i), (ii) | **`cciops`** |
| 1.5.e (i), (ii) | **`ccibgp`** | 5.1.a | **`cciauto`** |
| 1.5.f | **`ccibgp`** | 5.1.b | **`cciauto`** |
| 1.6.a (i) à (v) | **`ccimcast`** | 5.1.c | **`cciauto`** |
| 1.6.b | **`ccimcast`** | 5.1.d | **`cciauto`** |
| 1.6.c (i) à (viii) | **`ccimcast`** | 5.2.a | **`cciauto`** |
| 2.1.a (i) à (iv) | **`ccisda`** | 5.2.b (i) à (iii) | **`cciauto`** |
| 2.1.b (i) à (v) | **`ccisda`** | 5.3.a (i) à (iii) | **`cciapi`** |
| 2.1.c (i) à (iii) | **`ccisda`** | 5.3.b | **`cciapi`** |
| 2.1.d (i) à (vi) | **`ccisdaop`** (802.1X compris) | 5.3.c (i) | **`cciapi`** |
| 2.1.e (i) à (iii) | **`ccisdaop`** | 2.2.a (i) à (iii) | **`ccisdwan`** |
| 2.1.f (i), (ii) | **`ccisdaop`** | 2.2.b (i) à (v) | **`ccisdwan`** |
| 2.2.c (i) à (v) | **`ccisdwan`** | | |

## L'entraînement final : un lab blanc, pas un QCM
### Ce que l'application sait déjà faire
- **`app/exam.js` et `tools/certif/EXAMEN.md`** : questions à choix unique ou multiple, bloc de sortie de 30 lignes, tirage pondéré, chronomètre
  unique, tout ou rien, bilan et historique. Ils ne connaissent ni document à consulter, ni ordre imposé, ni questions sans retour, ni
  glisser-déposer, ni équipement. Un tirage au hasard de questions indépendantes est l'inverse d'un scénario.
- **`app/views/mission.js`** : une mission, ses terminaux et consoles, et des objectifs vérifiés par l'état du réseau. C'est déjà le cœur d'un module
  DOO. Mais il affiche les réussites en direct, les indices et la solution, et il n'a ni chronomètre, ni points, ni enchaînement.
- **`app/store.js`** ne garde que les 3 dernières sauvegardes d'état de mission (500 Ko) : un lab de cinq sections perdrait son travail sans exception.
- Le module E6 du BTS (`app/views/bts-e6.js`) montre une épreuve à phases chronométrées, mais sans simulateur : modèle d'écran, pas de moteur.

### Recommandation : un lab blanc de 4 heures, moitié du vrai, en deux modules
Même proportion que l'examen actuel (3 h et 5 h), assez court pour être vraiment fait. L'application annonce « format Uptime, deux fois
plus court que l'examen », jamais une copie de l'épreuve. Une page (`#lab-ccie`), un fichier de calcul (`app/lab.js`), une vue (`app/views/lab.js`).

1. **Module Design, 1 h 30.** Un scénario suivi, une vingtaine de questions liées. À gauche, les documents (courriels, schéma, tableau d'adressage,
   exigences, extraits de configuration), dont certains n'arrivent qu'en cours de route ; à droite, la question.
   - Avance seulement : une réponse validée ne se change plus. Pas de correction ni de valeur affichée avant le bilan.
   - Trois formes suffisent : choix unique, choix multiple, association par listes déroulantes (utilisable au clavier et au téléphone).
   - Le bilan explique chaque proposition et cite **le document et la phrase** qui tranchent.
   - Données : `certif/ccie/des-<n>.js` ; aucun simulateur. C'est la partie la moins chère : la faire en premier.
2. **Module Deploy, Operate and Optimize, 2 h 30.** Cinq sections, une par domaine, ouvertes toutes ensemble sous un seul chronomètre ; on y revient librement.
   - Une section est une mission en « mode lab » : 4 à 8 tâches rédigées comme un cahier des charges (contraintes comprises), sans indice, sans
     solution, sans coche en direct. L'état est évalué une seule fois, à la remise ou à la fin du temps.
   - Chaque section réutilise **le moteur d'un cours `cci*` déjà publié** (`engine: 'cciroute'`). Données : `certif/ccie/doo-<xdom>-<n>.js`, au format de `labs.js`,
     avec des points par objectif. Les cinq réseaux sont ceux d'une même entreprise, mais **ils ne communiquent pas entre eux** :
     aucun moteur ne simule tout, et en construire un serait un projet à part. Le dire à l'apprenant.
   - Points répartis 30, 25, 15, 15, 15 comme les domaines. Une tâche vaut tout ou rien ; une section peut être réussie en partie.
   - Chaque section contient au moins une panne à trouver, une construction, et une tâche qui interdit de casser l'existant.
3. **Bilan** : une note par module et une note globale, le détail par domaine, le cours à revoir pour chaque tâche manquée, puis la solution rejouable.
   Pour être « prêt », il faut dépasser les repères globaux **et** celui de chaque module. Repères maison (proposition : 80 % au total, 65 % par module),
   présentés comme tels, puisque Cisco ne publie aucun chiffre.
4. **Volume** : un premier lab complet (1 scénario Design, 5 sections), relu et joué en entier, puis un second. Chaque section et chaque scénario
   se lancent aussi seuls, avec leur propre durée (45, 40, 25, 20 et 20 minutes) : c'est l'usage le plus probable au quotidien.

**À développer** (petit chantier d'application, à confier à un seul agent) :
- `mission.js` : une option « mode lab » qui masque coches, indices et solution, affiche le temps restant et suspend XP et félicitations ;
- sauvegarde d'état des sections du lab en cours à l'abri du nettoyage des 3 dernières, puis effacée à la remise ;
- chargement successif des moteurs de plusieurs cours (le registre `U.reg` le permet déjà), et reprise après rechargement de la page ;
- carte de la page `#cert-ccie` : « Lab blanc » au lieu d'« Examen blanc », qui annoncerait 480 minutes ;
- validateur `tools/certif/check-lab.js` : au départ, aucune tâche faite (sauf « ne pas casser ») ; après la solution, toutes ; total des points juste.

**Écarté** : une banque de QCM CCIE (l'écrit qualifiant est ENCOR, sa banque de 300 questions existe) ; un lab de 8 heures d'affilée
(personne ne le finirait dans un navigateur) ; un simulateur unique de tout le programme ; un module d'IA (pas avant 2028, date non confirmée).

## Dans l'application
- `catalog.js` : `tracks` contient `ccie` ; chaque cours porte `track: 'ccie'` et `xdom` (`net`, `sdi`, `trans`, `serv` ou `auto`), sans `phase`.
- La section « Certifications » et la page `#cert-ccie` s'affichent sans code nouveau. Ne **pas** déclarer `ccie` dans `BANKS` (`app/exam.js`).
- La page `#cert-ccie` affiche la carte « Lab blanc (4 h) », qui mène à `#lab-ccie` (lab complet n° 1 publié le 25/12/2026 : `des-1` et cinq sections `doo-*-1`, format dans `tools/certif/LAB.md`). « 480 min » reste la durée du vrai examen.

## Règles propres à ce chantier
- Aucune tâche réelle d'examen. Le lab est sous accord de confidentialité et les « dumps » sont interdits par Cisco : tout est original, écrit à partir du
  programme et de la documentation publique. Ne pas ouvrir de site de dumps, même pour vérifier ; ils polluent les recherches sur le CCIE.
- Pas de logo ni de marque graphique Cisco ; ne pas présenter le parcours comme une formation officielle ; Uptime n'est pas affilié à Cisco.
- Versions des labs : **IOS XE 17.9, SD-WAN 20.9, DNA Center 2.3**, celles de la liste officielle (les cours `ena*` sont en 17.12). Une commande
  apparue après 17.9 n'est pas enseignée.
- **Noms** : l'examen dit vManage, vBond, vSmart et DNA Center ; les produits s'appellent aujourd'hui SD-WAN Manager, Validator, Controller et
  Catalyst Center (noms utilisés par `encsdwan` et `encprog`). Donner les deux une fois, puis employer ceux de l'examen.
- **Dual-stack par défaut** : le programme le dit en introduction. Un réseau de mission a de l'IPv4 et de l'IPv6 dès que le sujet le permet.
- Toute affirmation sur le format qui ne vient pas du programme officiel est signalée comme telle.

## Brief des agents créateurs d'un cours de certification CCIE
Tu crées UN cours du tableau « Découpage » dans `courses/<id>/`. Suis `tools/CREATION.md` en entier (règles absolues, exigences, finition,
validation `sh tools/level.sh <id>`, forme de la réponse), puis `tools/PEDAGO.md` (chaque notion apprise avant d'être demandée).
S'y ajoutent les règles suivantes, qui priment en cas de conflit.
- **Périmètre** : exactement les points de ta ligne, avec tous leurs détails en chiffres romains. La table de couverture dit qui est responsable d'un point
  partagé. Ne déborde pas sur un autre cours et ne refais rien de la colonne « Déjà acquis ».
- **Niveau** : l'apprenant a fait ENCOR et ENARSI. Lis le `story.js` et le `labs.js` des cours de ta colonne « s'appuie sur ». Un rappel tient en une
  phrase et un lien. Un cours `cci*` cité mais pas encore publié : lis sa ligne ici, et ne suppose rien de plus.
- **Expert veut dire interactions.** Chaque chapitre met au moins deux technologies face à face (« le résumé EIGRP et le stub », « le NAT et la
  VRF ») et montre l'effet de l'une sur l'autre. La question centrale n'est plus « quelle commande ? », mais « que va-t-il se passer si… ? ».
- **Un chapitre « côté concepteur »**, avant la révision : un besoin en 2 à 4 documents courts (courriel, schéma, tableau, contrainte de budget ou
  de délai), puis 4 à 6 décisions liées. Les propositions fonctionnent toutes ; une seule respecte **toutes** les exigences, et l'explication cite la phrase qui
  écarte chaque autre. C'est l'entraînement au module Design.
- **Les 8 missions** :
  - au moins 3 pannes : symptôme rapporté par quelqu'un, 2 à 4 fautes qui se masquent l'une l'autre, sur des couches ou des protocoles différents ;
  - au moins 3 constructions : cahier des charges avec contraintes (« sans route statique », « sans toucher à R3 », « sans couper la voix ») ;
  - au moins 1 optimisation : le réseau marche, il faut le rendre plus rapide, plus sobre ou plus sûr, et le prouver par une mesure ;
  - la mission 8 mélange les trois, 45 minutes environ, rédigée comme une section de lab blanc.
- **Objectifs** : ils vérifient **l'état du réseau** (voisin, route, flux, compteur), jamais la frappe ; toute solution qui respecte les contraintes est
  acceptée, tout contournement interdit par l'énoncé est refusé. Un objectif au moins par mission vérifie que rien d'autre n'a cassé. À part
  celui-là, aucun n'est vrai au départ. Les indices ne nomment pas la cause avant le dernier.
- **Vitesse** : l'examen est une course. Enseigne l'ordre de lecture d'un gros énoncé, les vérifications qui prouvent beaucoup en une commande
  (`show … | section`, `| include`, `show ip route summary`), la préparation dans un éditeur, et quand abandonner une tâche.
- **3.3.a est « troubleshoot »** : dans `ccidmvpn`, toutes les missions DMVPN partent d'un nuage déjà configuré et en panne.
- **Simulateur** : CLI IOS XE 17.9 fidèle (modes, abréviations, `?`, erreurs `% Invalid input detected at '^' marker.`, sorties au format exact). Pars du
  moteur de la colonne « Moteur à copier » en le recopiant dans ton dossier, sans jamais modifier le cours d'origine ; renomme son espace de noms
  global et retire ce que ton cours n'utilise pas. Une commande réelle mais non simulée répond clairement qu'elle ne l'est pas.
- **Moteur réutilisable par le lab blanc** : `createLab` accepte n'importe quelle définition de mission, pas seulement les 8 tiennes ; `snapshot` et
  `restore` rendent tout l'état ; aucune solution ni aucun objectif ne dépend de l'identifiant de la mission.
- **Consoles** (`ccisda`, `ccisdaop`, `ccisdwan`, `ccisdwpol`, `cciapi`) : au moins la moitié de chaque diagnostic se fait au terminal, en recoupant la console avec
  les `show` de l'équipement.
- **Sorties réelles** : compare avec la documentation Cisco et le dépôt GitHub public `CiscoTestAutomation/genieparser` (sorties IOS XE).
- **Questions** : chaque chapitre finit par des questions originales de niveau expert (scénario, sortie, conséquence d'un changement), avec une
  explication pour chaque proposition fausse. La bonne réponse n'est pas toujours la plus longue. Le dernier chapitre balaie tous les points du cours.
- `recap` de chaque chapitre : cite les numéros du programme couverts (ex. « 1.4.f (iv) »).
- **Langue** : français ; termes Cisco, commandes et mots-clés du programme en anglais, expliqués à la première apparition.
- Univers Aurora ; adresses privées ou de documentation (IPv6 : `2001:db8::/32`), AS privés ; aucun logo ; pas de formation officielle.
- **Taille** : aucun fichier de plus de 200 Ko. `cciigp`, `cciroute`, `ccisec`, `ccisda`, `cciauto` et `cciapi` risquent de dépasser : découpe en `sim-<partie>.js` ou
  `engine-<partie>.js` et donne la liste `files` exacte dans ta réponse finale. Ne touche pas à `catalog.js`.
- **Exactitude avant tout** : en cas de doute sur un comportement IOS XE ou un point du programme, vérifie dans la documentation publique
  Cisco plutôt que d'affirmer ; signale dans ta réponse finale ce qui reste incertain.

## Points incertains et choix à confirmer
**À vérifier**
- **Format de l'examen** : durées, absence de retour en arrière, règle du double seuil et calendrier « AI DOO » viennent d'extraits de recherche des
  pages Cisco, non lues directement. Pages à ouvrir dans un navigateur : `CCIE-Practical-Exam-Format-with-AI-Module`, `ccie-practical-exam-format` et
  `ccie-enterpr-infrastructure-exam-topics`, sur `learningnetwork.cisco.com`.
- **Date d'effet de la v1.1** (20 septembre 2023) : source tierce. Aucune version officielle plus récente trouvée, mais la page des exam topics n'a pas pu être lue.
- **Accès à la documentation pendant le lab** : non confirmé ; ne rien affirmer.
- **IOSv 15.8 et IOSv-L2 15.2** : certaines fonctions changent de comportement d'une version à l'autre (par exemple `subnets` implicite dans
  `redistribute`, absent des anciennes). Les cours suivent IOS XE 17.9 et signalent les écarts connus.
- **PIM snooping sur Catalyst 9300** et **protocoles acceptés au-dessus d'une paire VASI** : à vérifier dans les guides 17.9 par `ccimcast` et `cciroute`. Le guide
  VASI 17.x exclut déjà MPLS, le multicast et les files QoS sur ces interfaces.
- **État des moteurs** : relevé par mots-clés, sans essai au terminal.

**Choix pris, réversibles (à confirmer)**
1. **17 cours.** Version plus courte possible à 14 : fusionner `cciauto` et `cciapi`, `cciserv` et `cciops`, `ccimpls` et `ccidmvpn`. Déconseillé : trois
   moteurs doubles, au-dessus de la limite de taille.
2. **Conception** : un chapitre dans chaque cours plutôt qu'un cours séparé.
3. **Lab blanc de 4 heures** (1 h 30 et 2 h 30), cinq réseaux indépendants, repères maison de 80 % et 65 %.
4. **Versions 17.9, 20.9 et 2.3**, et noms de l'examen (vManage, DNA Center) plutôt que les noms actuels.
5. **Module d'IA** : ignoré jusqu'à la publication des nouveaux exam topics. À surveiller à partir de l'été 2027.

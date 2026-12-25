# Parcours certification : CISSP (ISC2), programme d'avril 2024

Troisième certification de la file du README, après ENCOR, ENARSI et CCIE (`tools/certif/ENCOR.md`, `ENARSI.md`, `CCIE.md`). Section
« Certifications », même méthode et même forme ; ce fichier ne répète que ce qui change ou ce dont un agent a besoin.

> **À savoir avant tout.** Un nouveau programme entre en vigueur le **15 avril 2027**. Le programme en vigueur aujourd'hui (25/12/2026) reste
> celui du 15 avril 2024 : c'est lui que suit ce plan. Les 62 points gardent les mêmes numéros dans les deux versions ; seuls des intitulés, des
> puces et les poids changent. Chaque cours enseigne donc 2024 en entier **et** les ajouts de 2027, signalés comme tels.

## Décisions de l'équipe (reprises d'ENCOR, d'ENARSI et du CCIE)
- Tout en français, entraînement compris. Les termes du programme restent en anglais dans le texte, expliqués à leur première apparition.
  Ici, c'est vital : **l'examen n'existe pas en français**, l'apprenant doit reconnaître les mots anglais.
- L'apprenant a suivi le parcours « responsable d'infra » (`risk`, `compliance`, `bcp`, `pki`, `siem`…). On s'appuie dessus et on y renvoie, on ne le
  refait pas. **Aucun cours `enc*`, `ena*` ou `cci*` n'est supposé acquis** : on peut viser le CISSP sans passer par Cisco.
- Toujours ludique, avec des missions. Objectif : le niveau de l'examen.
- Sous-agents : Claude Opus 5.6.
- Les lignes de `catalog.js` et ce plan portent les mêmes titres : changer les deux ensemble.

## L'examen (source : programme officiel ISC2, en vigueur depuis le 15 avril 2024, lu en entier le 25/12/2026)
- Page : `https://www.isc2.org/certifications/cissp/cissp-certification-exam-outline` (« Effective Date: April 15, 2024 »).
- PDF anglais, lié depuis cette page (mention « v9/2024 », fichier daté par le serveur du 16 avril 2025) :
  `https://edge.sitecorecloud.io/internationf173-xmc4e73-prodbc0f-9660/media/Project/ISC2/Main/Media/documents/exam-outlines/CISSP-Exam-Outline-April-2024-English.pdf`

Le programme numérote 62 points (1.1 à 8.5). Sous un point, il donne des puces **sans numéro** : les chiffres entre parenthèses ci-dessous sont
**les nôtres**, dans l'ordre du PDF ou de la page, pour pouvoir les citer. Énoncés traduits, termes d'origine conservés.

| Poids | Domaine | Points du programme |
|---|---|---|
| 16 % | 1.0 Security and Risk Management | **1.1 Éthique professionnelle : comprendre, respecter, promouvoir** : (1) ISC2 Code of Professional Ethics, (2) code d'éthique de l'organisation · **1.2 Concepts de sécurité** : (1) confidentiality, integrity, availability, authenticity, nonrepudiation (« 5 Pillars ») · **1.3 Principes de gouvernance** : (1) alignement sur la stratégie, les objectifs et la mission, (2) processus de l'organisation (acquisitions, divestitures, governance committees), (3) rôles et responsabilités, (4) security control frameworks (ISO, NIST, COBIT, SABSA, PCI, FedRAMP), (5) due care, due diligence · **1.4 Droit, réglementation, conformité, vue d'ensemble** : (1) cybercrimes et data breaches, (2) licences et propriété intellectuelle, (3) import/export controls, (4) transborder data flow, (5) vie privée (GDPR, California Consumer Privacy Act, Personal Information Protection Law, Protection of Personal Information Act), (6) exigences contractuelles, légales, sectorielles et réglementaires · **1.5 Types d'enquête** (administrative, criminal, civil, regulatory, industry standards) · **1.6 Politique, standards, procedures, guidelines** : rédiger, documenter, appliquer · **1.7 Exigences de Business Continuity (BC)** : (1) business impact analysis (BIA), (2) dépendances externes · **1.8 Sécurité du personnel** : (1) candidate screening et recrutement, (2) contrats de travail et exigences des politiques, (3) onboarding, transfers, termination, (4) accords et contrôles des fournisseurs, consultants et sous-traitants · **1.9 Gestion des risques** : (1) menaces et vulnérabilités, (2) analyse, appréciation et périmètre, (3) risk response et treatment (cybersecurity insurance), (4) types de contrôles (preventive, detection, corrective), (5) control assessments (sécurité, vie privée), (6) surveillance et mesure continues, (7) reporting interne et externe, (8) amélioration continue (risk maturity modeling), (9) risk frameworks (ISO, NIST, COBIT, SABSA, PCI) · **1.10 Threat modeling** : concepts et méthodes · **1.11 Supply Chain Risk Management (SCRM)** : (1) risques liés aux produits et services acquis (product tampering, counterfeits, implants), (2) réponses (third-party assessment et monitoring, minimum security requirements, service level requirements, silicon root of trust, physically unclonable function, software bill of materials) · **1.12 Programme de sensibilisation, éducation et formation** : (1) méthodes (social engineering, phishing, security champions, gamification), (2) révision du contenu (cryptocurrency, AI, blockchain), (3) mesure de l'efficacité |
| 10 % | 2.0 Asset Security | **2.1 Identifier et classer informations et actifs** : (1) data classification, (2) asset classification · **2.2 Exigences de manipulation** (handling) · **2.3 Mettre à disposition en sécurité** : (1) propriété (ownership), (2) inventaire (tangible, intangible), (3) asset management · **2.4 Cycle de vie des données** : (1) rôles (owners, controllers, custodians, processors, users/subjects), (2) collection, (3) location, (4) maintenance, (5) retention, (6) remanence, (7) destruction · **2.5 Asset retention** (End of Life, End of Support) · **2.6 Contrôles de sécurité des données et conformité** : (1) data states (in use, in transit, at rest), (2) scoping et tailoring, (3) choix des standards, (4) méthodes de protection (DRM, DLP, CASB) |
| 13 % | 3.0 Security Architecture and Engineering | **3.1 Principes de conception sûre** : (1) threat modeling, (2) least privilege, (3) defense in depth, (4) secure defaults, (5) fail securely, (6) segregation of duties, (7) keep it simple and small, (8) zero trust ou trust but verify, (9) privacy by design, (10) shared responsibility, (11) secure access service edge · **3.2 Security models** (Biba, Star Model, Bell-LaPadula) · **3.3 Choisir les contrôles d'après les exigences** · **3.4 Capacités de sécurité des systèmes** (memory protection, TPM, encryption/decryption) · **3.5 Vulnérabilités des architectures et de leurs composants** : (1) client-based, (2) server-based, (3) database, (4) cryptographic systems, (5) Industrial Control Systems, (6) cloud (SaaS, IaaS, PaaS), (7) distributed systems, (8) IoT, (9) microservices (API), (10) containerization, (11) serverless, (12) embedded systems, (13) High-Performance Computing, (14) edge computing, (15) virtualized systems · **3.6 Solutions cryptographiques** : (1) cycle de vie (keys, algorithm selection), (2) méthodes (symmetric, asymmetric, elliptic curves, quantum), (3) PKI (quantum key distribution), (4) key management (rotation), (5) signatures et certificats numériques (non-repudiation, integrity) · **3.7 Attaques cryptanalytiques** : (1) brute force, (2) ciphertext only, (3) known plaintext, (4) frequency analysis, (5) chosen ciphertext, (6) implementation attacks, (7) side-channel, (8) fault injection, (9) timing, (10) Man-in-the-Middle, (11) pass the hash, (12) Kerberos exploitation, (13) ransomware · **3.8 Principes de sécurité du site et du bâtiment** · **3.9 Contrôles du site** : (1) wiring closets, (2) server rooms, data centers, (3) media storage, (4) evidence storage, (5) restricted et work areas, (6) utilities et HVAC, (7) environnement (natural disasters, man-made), (8) incendie : prevention, detection, suppression, (9) power (redundant, backup) · **3.10 Cycle de vie du système d'information** : (1) besoins des parties prenantes, (2) requirements analysis, (3) architectural design, (4) development/implementation, (5) integration, (6) verification et validation, (7) transition/deployment, (8) operations et maintenance, (9) retirement/disposal |
| 13 % | 4.0 Communication and Network Security | **4.1 Principes de conception sûre du réseau** : (1) modèles OSI et TCP/IP, (2) IPv4 et IPv6 (unicast, broadcast, multicast, anycast), (3) protocoles sûrs (IPSec, SSH, SSL/TLS), (4) multilayer protocols, (5) converged protocols (iSCSI, VoIP, InfiniBand over Ethernet, Compute Express Link), (6) transport architecture (topology, data/control/management plane, cut-through, store-and-forward), (7) performance (bandwidth, latency, jitter, throughput, signal-to-noise ratio), (8) traffic flows (north-south, east-west), (9) physical segmentation (in-band, out-of-band, air-gapped), (10) logical segmentation (VLAN, VPN, VRF, virtual domain), (11) micro-segmentation (overlays, distributed firewalls, IDS/IPS, zero trust), (12) edge networks (ingress/egress, peering), (13) sans-fil (Bluetooth, Wi-Fi, Zigbee, satellite), (14) réseaux mobiles (4G, 5G), (15) content distribution networks, (16) SDN (API, SD-WAN, network functions virtualization), (17) Virtual Private Cloud, (18) monitoring et management (observability, shaping, capacity, faults) · **4.2 Composants du réseau** : (1) exploitation (redundant power, warranty, support), (2) supports de transmission, (3) Network Access Control, (4) endpoint security · **4.3 Canaux de communication sûrs** : (1) voix, vidéo, collaboration, (2) remote access, (3) data communications (backhaul, satellite), (4) connexions de tiers (opérateurs, support matériel) |
| 13 % | 5.0 Identity and Access Management (IAM) | **5.1 Accès physique et logique aux actifs** : (1) information, (2) systems, (3) devices, (4) facilities, (5) applications, (6) services · **5.2 Stratégie d'identification et d'authentification** : (1) groups et roles, (2) AAA (MFA, password-less), (3) session management, (4) registration, proofing, establishment of identity, (5) Federated Identity Management, (6) credential management (password vault), (7) SSO, (8) Just-In-Time · **5.3 Fédération avec un service tiers** : (1) on-premises, (2) cloud, (3) hybrid · **5.4 Mécanismes d'autorisation** : (1) RBAC, (2) rule-based, (3) MAC, (4) DAC, (5) ABAC, (6) risk-based, (7) application des politiques (policy decision point, policy enforcement point) · **5.5 Cycle de vie des identités et des accès** : (1) account access review, (2) provisioning, deprovisioning, (3) définition et changement de rôle, (4) privilege escalation (`sudo`, audit de son usage), (5) service accounts · **5.6 Mettre en œuvre les systèmes d'authentification** |
| 12 % | 6.0 Security Assessment and Testing | **6.1 Stratégies d'évaluation, de test et d'audit** : (1) internal, (2) external, (3) third-party, (4) lieu (on-premises, cloud, hybrid) · **6.2 Tester les contrôles** : (1) vulnerability assessment, (2) penetration testing (red, blue, purple team), (3) log reviews, (4) synthetic transactions, benchmarks, (5) code review et testing, (6) misuse case testing, (7) coverage analysis, (8) interface testing (UI, réseau, API), (9) breach attack simulations, (10) compliance checks · **6.3 Collecter les données de processus** : (1) account management, (2) management review et approval, (3) key performance et risk indicators, (4) backup verification data, (5) training et awareness, (6) DR et BC · **6.4 Analyser et rendre compte** : (1) remediation, (2) exception handling, (3) ethical disclosure · **6.5 Conduire ou faciliter les audits** : (1) internal, (2) external, (3) third-party, (4) lieu (on-premises, cloud, hybrid) |
| 13 % | 7.0 Security Operations | **7.1 Enquêtes** : (1) evidence collection et handling, (2) reporting et documentation, (3) techniques d'enquête, (4) digital forensics (outils, tactiques, procédures), (5) artifacts (data, computer, network, mobile device) · **7.2 Journalisation et surveillance** : (1) IDPS, (2) SIEM, (3) continuous monitoring et tuning, (4) egress monitoring, (5) log management, (6) threat intelligence (feeds, hunting), (7) UEBA · **7.3 Configuration Management** (provisioning, baselining, automation) · **7.4 Concepts d'exploitation** : (1) need-to-know, least privilege, (2) segregation of duties, (3) privileged account management, (4) job rotation, (5) SLA · **7.5 Protection des ressources** : (1) media management, (2) media protection, (3) data at rest, in transit · **7.6 Gestion des incidents** : (1) detection, (2) response, (3) mitigation, (4) reporting, (5) recovery, (6) remediation, (7) lessons learned · **7.7 Mesures de détection et de prévention** : (1) firewalls (next generation, web application, network), (2) IDS et IPS, (3) whitelisting, blacklisting, (4) services de sécurité fournis par des tiers, (5) sandboxing, (6) honeypots, honeynets, (7) anti-malware, (8) outils à base de ML et d'AI · **7.8 Patch et vulnerability management** · **7.9 Change management** · **7.10 Stratégies de reprise** : (1) backup storage (cloud, onsite, offsite), (2) recovery sites (cold, hot, resource capacity agreements), (3) multiple processing sites, (4) resilience, HA, QoS, fault tolerance · **7.11 Disaster Recovery (DR)** : (1) response, (2) personnel, (3) communications, (4) assessment, (5) restoration, (6) training et awareness, (7) lessons learned · **7.12 Tester le Disaster Recovery Plan** : (1) read-through, tabletop, (2) walkthrough, (3) simulation, (4) parallel, (5) full interruption, (6) communications (stakeholders, test status, regulators) · **7.13 Participer à la planification et aux exercices de BC** · **7.14 Sécurité physique** : (1) perimeter controls, (2) internal controls · **7.15 Sécurité des personnes** : (1) travel, (2) formation (insider threat, social media, 2FA fatigue), (3) emergency management, (4) duress |
| 10 % | 8.0 Software Development Security | **8.1 Sécurité dans le SDLC** : (1) méthodes (Agile, Waterfall, DevOps, DevSecOps, Scaled Agile Framework), (2) maturity models (CMM, SAMM), (3) operation et maintenance, (4) change management, (5) Integrated Product Team · **8.2 Contrôles dans l'écosystème de développement** : (1) langages, (2) libraries, (3) tool sets, (4) IDE, (5) runtime, (6) CI/CD, (7) software configuration management, (8) code repositories, (9) tests de sécurité applicative (SAST, DAST, software composition analysis, IAST) · **8.3 Efficacité de la sécurité du logiciel** : (1) audit et journal des changements, (2) analyse et réduction des risques · **8.4 Logiciels acquis** : (1) COTS, (2) open source, (3) third-party, (4) managed services, (5) cloud services (SaaS, IaaS, PaaS) · **8.5 Secure coding** : (1) faiblesses du code source, (2) sécurité des API, (3) pratiques de codage sûr, (4) software-defined security |

Soit **62 points et 277 puces**. La page web oublie les deux dernières puces de 3.6 : le PDF fait foi.

### Le programme du 15 avril 2027
Sources ISC2, lues le 25/12/2026 : l'article du 24 novembre 2026 (`https://www.isc2.org/Insights/2026/11/cissp-exam-outline-update`) et le PDF complet
(« Effective Date: April 15, 2027 », mention « 09/26 », fichier du 16 octobre 2026) :
`https://edge.sitecorecloud.io/internationf173-xmc4e73-prodbc0f-9660/media/Project/ISC2/Main/Media/documents/exam-outlines/2027/EXAMS-CISSP-Exam-Outline-English-RB-Revised-1016-ENU-2.pdf`.
ISC2 dit : examen avant le 15 avril 2027, programme actuel ; à partir de cette date, le nouveau. Durée, nombre de questions, score et langues sont inchangés.

| Domaine | Poids 2024 | Poids 2027 | Ce que 2027 ajoute ou change (à enseigner avec la mention « programme 2027 ») |
|---|---|---|---|
| 1 | 16 | 13,6 | Devient « Security Governance and Risk Management ». 1.1 éthique de l'AI ; 1.3 « sustain » ; 1.4 et 1.9 HIPAA ; 1.5 perd « industry standards » ; 1.8 SLA des prestataires ; 1.11 risque de réputation ; 1.12 mesurer le programme, stakeholder engagement |
| 2 | 10 | 12 | 2.2 physique, numérique, destruction sûre des supports, chiffrement ; 2.4 data management policy ; 2.5 devient asset management (politique, conservation, mise au rebut) ; 2.6 choix des contrôles, CNAPP |
| 3 | 13 | 12,8 | 3.1 privacy-enhancing technologies, well-architected framework, rotation of duties, two-person integrity ; 3.4 HSM ; 3.5 OT, FaaS, supply chain risk, autonomous systems, quantum computing ; 3.6 post-quantum, accès aux clés ; 3.7 Adversary-in-the-Middle, zero-day, menaces de l'AI (adversarial AI, model poisoning, deepfake) ; 3.10 continuous security review |
| 4 | 13 | 12,8 | 4.1 software-defined security (vient de 8.5) ; 4.3 travail à distance |
| 5 | 13 | 13,6 | 5.1 provision, control, review, revoke, et « identities » ; 5.2 passwordless (FIDO, WebAuthn, passkeys, biométrie) ; 5.4 Risk-Adaptable Access Control (RAdAC) ; 5.6 authentification **et autorisation** |
| 6 | 12 | 11,2 | Vocabulaire : 6.2 attack simulations, 6.4 responsible disclosure |
| 7 | 13 | 12,8 | 7.2 SOAR ; 7.4 defense in depth, SLA retiré ; 7.5 data in use ; 7.7 allowlist/denylist, DDoS scrubbing, EDR, XDR ; 7.10 copies immuables et chiffrées, site warm ; 7.11 metrics (MTTR, MTBF) |
| 8 | 10 | 11,2 | 8.1 SSDF, SBOM, shift left ; 8.2 langages memory safe ; 8.4 SCA sous open source, FaaS |

### Format de l'examen
Sources ISC2, lues le 25/12/2026 : la page du programme, `https://www.isc2.org/certifications/computerized-adaptive-testing` et `https://www.isc2.org/exams/before-your-exam`.
- **Computerized Adaptive Testing (CAT)** pour tous. **3 heures au plus, 100 à 150 questions**, dont 25 questions d'essai non notées et non signalées.
- **Questions** : choix multiples et « advanced item types » (tableaux, calcul, mise en ordre, glisser-déposer, hotspots, scénarios, voire vidéo).
- **Réussite** : 700 sur 1 000, un score **pondéré**, pas 70 % de bonnes réponses. ISC2 précise que chacun répond juste à environ la moitié des
  questions. Le candidat reçoit « réussi » ou « échoué », sans note. Un domaine fort compense un domaine faible.
- **Pas de retour en arrière** : une réponse validée ne se revoit pas. Les domaines sont mélangés. Les pauses comptent dans le temps.
- L'examen s'arrête dès que le résultat est sûr à 95 %, à partir de 100 questions. Moins de 100 réponses à la fin du temps : échec.
- **Langues** : anglais, allemand, espagnol, japonais, chinois (celui-ci à certaines périodes). **Pas de français.** Centres Pearson agréés par ISC2.
- Nouvel essai après 30, 60 puis 90 jours ; quatre essais au plus en 12 mois.
- **Le diplôme demande cinq ans d'expérience** dans au moins deux des huit domaines (un an au plus peut être dispensé). Sans elle, la réussite donne
  le titre d'« Associate of ISC2 », avec six ans pour l'acquérir. À dire à l'apprenant, une fois, sur la page de la certification.

### Ce que demande une question CISSP
Le programme ne dit rien du style des questions ; ISC2 parle seulement de questions « experience-based ». Choix pédagogique d'Uptime, à présenter comme tel :
entraîner au **jugement** plus qu'au par cœur. Plusieurs propositions sont vraies, une seule répond le mieux au rôle, au risque et au moment
décrits. Les mots BEST, FIRST, MOST et LEAST sont donnés en anglais et expliqués dans `cisgouv`.

## Découpage proposé : 20 cours et un examen blanc
Chaque cours est au format standard d'Uptime (`STANDARD.md`, `tools/CREATION.md`, `tools/PEDAGO.md`) : 12 chapitres, 8 missions. Aucun identifiant existant ne commence par `cis`.

| # | id | xdom | Titre | Programme couvert | Prérequis | Moteur à copier |
|---|---|---|---|---|---|---|
| 1 | `cisgouv` | `gov` | Gouverner la sécurité : éthique, politiques et personnes | 1.1, 1.2, 1.3, 1.6, 1.8, 1.12 | `risk`, `compliance` | `risk`, plus la déclaration d'applicabilité de `compliance` |
| 2 | `cisrisque` | `gov` | Mesurer et traiter le risque, fournisseurs compris | 1.9, 1.10, 1.11 | `risk`, `cisgouv` | `risk` |
| 3 | `cisdroit` | `gov` | Droit, vie privée et types d'enquête | 1.4, 1.5 | `compliance`, `cisgouv` | `btsrgpd`, plus l'horloge des 72 h de `compliance` |
| 4 | `cisactif` | `actif` | Classer, conserver et détruire l'information | 2.1 à 2.6 | `itam`, `m365` | `itam`, plus le tri de fichiers de `btsrgpd` |
| 5 | `cisprinc` | `archi` | Principes et modèles : concevoir un système sûr | 3.1, 3.2, 3.3, 3.4, 3.10 | `zerotrust`, `cisrisque` | `btsconcevoir`, plus la décision d'accès de `zerotrust` |
| 6 | `cisarchi` | `archi` | Trouver les failles d'une architecture | 3.5 | `virtu`, `containers`, `cloud101`, `cisprinc` | `cloud101`, plus les schémas de `btsconcevoir` |
| 7 | `ciscrypto` | `archi` | Cryptographie : choisir, gérer les clés, résister | 3.6, 3.7 | `pki`, `ad` | `pki`, plus les empreintes et signatures de `btsidentite` |
| 8 | `cissite` | `archi` | Le site, le bâtiment et les personnes | 3.8, 3.9, 7.14, 7.15 | `dc`, `cisrisque` | `dc` |
| 9 | `cisreseau` | `net` | Du modèle OSI au réseau défendable | 4.1 (1) à (8) et (18), 4.2 | `l2`, `ipv6`, `nac`, `edr` | `btsparefeu`, plus le lecteur de trames de `btsreseau` |
| 10 | `cisliaison` | `net` | Segmenter, relier et communiquer sans fuite | 4.1 (9) à (17), 4.3 | `ngfw`, `wifi`, `vpn`, `cloudnet`, `cisreseau` | `zerotrust`, plus les zones de `ngfw` |
| 11 | `cisident` | `iam` | Prouver qui l'on est : authentification et fédération | 5.2, 5.3, 5.6 | `entra`, `ad` | `entra` |
| 12 | `cisautor` | `iam` | Autoriser, revoir et retirer les accès | 5.1, 5.4, 5.5 | `pam`, `linux`, `cisprinc`, `cisident` | `pam`, plus les ACL de `linux` et les étiquettes de `cisprinc` |
| 13 | `cistest` | `test` | Tester les contrôles et rendre un rapport utile | 6.2, 6.4 | `vuln`, `cisrisque` | `vuln`, plus les relevés de `btsdurcir` |
| 14 | `cisaudit` | `test` | Auditer et mesurer un programme de sécurité | 6.1, 6.3, 6.5 | `compliance`, `cisgouv`, `cistest` | `compliance` |
| 15 | `cisdetect` | `ops` | Surveiller, détecter, bloquer | 7.2, 7.7 | `siem`, `edr`, `ngfw` | `siem`, plus la sonde et le pot de miel de `btsdetect` |
| 16 | `cisincident` | `ops` | Conduire l'incident et l'enquête | 7.1, 7.6 | `incident`, `cisdroit`, `cisdetect` | `incident`, plus les preuves de `btsreponse` |
| 17 | `cisexploit` | `ops` | Exploiter sans dériver : configuration, correctifs, changements | 7.3, 7.4, 7.5, 7.8, 7.9 | `itil`, `vuln`, `cisautor` | `itil`, plus les anneaux de `vuln` |
| 18 | `ciscontin` | `ops` | Continuité et reprise : du BIA au plan testé | 1.7, 7.10, 7.11, 7.12, 7.13 | `bcp`, `backup`, `ha` | `bcp`, plus les générations de `backup` |
| 19 | `cislogiciel` | `dev` | La sécurité dans le cycle de développement | 8.1, 8.3, 8.4 | `project`, `cisrisque` | `btsprojet` |
| 20 | `ciscode` | `dev` | Code, dépôts et chaîne de livraison sûrs | 8.2, 8.5 | `cicd`, `containers`, `cislogiciel` | `cicd`, plus la page vulnérable de `btssql` |
| 21 | — | — | Examen blanc CISSP (dans l'application) | tout, pondéré comme l'examen | — | `app/exam.js` |

L'ordre du tableau est l'ordre conseillé à l'apprenant : chaque prérequis `cis*` précède le cours qui le cite.

### Pourquoi 20 cours
- **La densité** : 277 puces, soit 14 par cours en moyenne (251 sous-points et détails pour 17 cours au CCIE).
- **Le poids** : 3 cours pour 16 %, 1 pour 10 %, 4 pour 13 %, 2 pour 13 %, 2 pour 13 %, 2 pour 12 %, 4 pour 13 %, 2 pour 10 %. Les domaines 3 et 7 ont plus de
  cours, car ils contiennent 120 puces à eux deux. L'estimation de préparation reste juste : moyenne des cours d'un domaine, puis poids officiels.
- **Ce qui est regroupé** : le BIA (1.7) avec la continuité, la sécurité physique du domaine 7 (7.14, 7.15) avec le site du domaine 3 : les séparer ferait deux fois le
  même cours. Ces points comptent dans le domaine officiel pour la banque de questions, dans celui du cours pour l'avancement.
- **Ce qui est séparé** : tester (6.2) et auditer (6.5), deux métiers ; prouver son identité (5.2) et autoriser (5.4), la confusion la plus courante du domaine 5.

### Ce que le parcours a déjà fait, et ce que le CISSP ajoute
Un cours `cis*` rappelle la base en une phrase, renvoie au cours, puis change de point de vue : **celui qui décide, justifie et rend des comptes**.

| Cours | Déjà acquis (ne pas refaire) | Ce qui est nouveau |
|---|---|---|
| `cisgouv` | `risk` : PSSI et exceptions ; `compliance` : SMSI | les quatre canons d'ISC2 et leur ordre, due care contre due diligence, comités et fusions, COBIT, SABSA, FedRAMP, policy contre standard, procedure et guideline, départ d'un salarié, mesure d'une campagne |
| `cisrisque` | `risk` : EBIOS RM, matrice, traitement | analyse quantitative (SLE, ARO, ALE, valeur d'un contrôle), cadres NIST et ISO comparés, catégories et types de contrôles, risque résiduel, threat modeling (STRIDE, arbres d'attaque), SCRM matériel et logiciel |
| `cisdroit` | `compliance`, `btsrgpd` : RGPD, 72 heures | droit hors d'Europe (CCPA, PIPL, POPIA, HIPAA pour 2027), brevet, marque, droit d'auteur et secret, licences, contrôle des exportations, flux transfrontaliers, cinq types d'enquête et leur niveau de preuve |
| `cisactif` | `itam` : inventaire, sortie de parc ; `m365` : rétention | niveaux de classification et marquage, owner contre custodian, controller contre processor, rémanence par support, effacer, purger, détruire, scoping et tailoring, DRM, DLP et CASB |
| `cisprinc` | `zerotrust` : décision d'accès | Bell-LaPadula, Biba, Clark-Wilson et Brewer-Nash pour situer, reference monitor et TCB, protection de la mémoire, TPM contre HSM, fail secure contre fail safe, cycle de vie complet d'un système |
| `cisarchi` | `virtu`, `containers`, `cloud101` : fonctionnement | la même grille sur 15 familles de systèmes : ce qui casse, qui en répond, quel contrôle compense ; ICS, embarqué, HPC, edge, inférence en base de données |
| `ciscrypto` | `pki` : certificats, chaînes, révocation | choix d'un algorithme et de sa durée de vie, modes, échange de clés, séquestre, quantique et post-quantique, les 13 attaques du programme et ce qui révèle chacune |
| `cissite` | `dc` : énergie, froid, baies | CPTED, couches concentriques, clôtures, éclairage, sas, classes de feu et agents d'extinction, coffre de preuves, voyage, contrainte (duress), priorité absolue à la vie humaine |
| `cisreseau` | `l2`, `ipv6`, `nac` : configuration | attaques par couche, protocoles convergés et multicouches, plans data, control et management, mesures de performance, supports physiques et écoute |
| `cisliaison` | `ngfw`, `wifi`, `vpn`, `cloudnet` : mise en œuvre | choisir la bonne séparation (air gap, VLAN, VRF, microsegmentation), Bluetooth, Zigbee, satellite, 4G et 5G, CDN, NFV, téléphonie et visioconférence, accès des tiers |
| `cisident` | `entra`, `ad` : accès conditionnel, Kerberos | niveaux d'assurance, identity proofing, facteurs et erreurs biométriques (FAR, FRR, CER), SAML contre OIDC et OAuth, fédération des trois formes, sessions, JIT |
| `cisautor` | `pam`, `linux` : privilèges, droits | DAC, MAC, RBAC, ABAC et règles comparés sur la même demande, PDP et PEP, revues, cumul de droits lors d'une mutation, comptes de service |
| `cistest` | `vuln` : scans, priorités | règles d'engagement, connaissance préalable du testeur, red, blue et purple team, couverture, misuse cases, transactions synthétiques, tests d'interface, exception, divulgation responsable |
| `cisaudit` | `compliance` : audit d'étape 2 | auditeur interne, externe ou tiers, rapports SOC 1, 2 et 3, type 1 contre type 2, échantillonnage, KPI contre KRI, preuves de sauvegarde, de formation et de reprise |
| `cisdetect` | `siem`, `edr`, `ngfw` : outils | choisir et placer les capteurs, faux positifs et faux négatifs, egress, renseignement et chasse, UEBA, bac à sable, leurres et droit, MSSP, limites des outils d'AI |
| `cisincident` | `incident` : crise, scellés | les sept phases du programme dans l'ordre, ordre de volatilité, chaîne de possession, recevabilité, artefacts mobiles et cloud, qui parle à qui, enquête interne contre judiciaire |
| `cisexploit` | `itil` : changements ; `vuln` : anneaux | baseline et dérive, séparation des tâches en exploitation, rotation et congés obligatoires, supports, correctif urgent contre changement contrôlé |
| `ciscontin` | `bcp`, `backup`, `ha` : bascule réelle | MTD, RTO, RPO et WRT, sites cold, warm et hot, accords réciproques, cinq formes de test et leur risque, retour au site d'origine, DR contre BC |
| `cislogiciel` | `project` : cadrage | méthodes comparées, CMM et SAMM, IPT, exigences de sécurité, acceptation, séquestre de code, évaluer COTS, open source, SaaS |
| `ciscode` | `cicd` : pipeline, secrets | SAST, DAST, IAST et SCA comparés sur le même code, injections, débordements, conditions de course, API, dépôts et signatures, software-defined security |

### Fichiers `story.js` utiles
À lire par leurs sommaires et `recap`, puis en entier seulement pour la ligne du cours à créer :
- Domaines 1 et 2 : `courses/{risk,compliance,btsrgpd,btsrisque,itam,m365,lead,btsusages}/story.js`
- Domaine 3 : `courses/{zerotrust,btsconcevoir,virtu,containers,cloud101,pki,btsidentite,dc}/story.js`
- Domaine 4 : `courses/{l2,ipv6,nac,ngfw,wifi,vpn,cloudnet,btsparefeu}/story.js`
- Domaine 5 : `courses/{entra,ad,pam,linux,btsdroits}/story.js`
- Domaine 6 : `courses/{vuln,compliance,btsdurcir}/story.js`
- Domaine 7 : `courses/{siem,edr,incident,itil,bcp,backup,ha,btsdetect,btsreponse}/story.js`
- Domaine 8 : `courses/{cicd,containers,project,btsprojet,btssql}/story.js`

## Des missions pour des sujets sans terminal
L'application n'a besoin **d'aucun socle nouveau**. Au moins neuf cours marchent déjà sans terminal (`risk`, `itil`, `itam`, `budget`, `lead`, `btsrgpd`,
`btsrisque`, `btsprojet`, `btsconcevoir`) : `routers: {}`, une console riche, `solutionSteps` et `solve`. Les six types de scènes et les jeux du kit
(`match`, `sort`, `order`, `pick`, `diff`, `exchange`) suffisent aux chapitres.

| Forme | Ce que fait l'apprenant | L'état vérifié | Modèle existant |
|---|---|---|---|
| **Dossier à instruire** | lit des pièces qui se contredisent, remplit un registre | chaque ligne du registre et la pièce citée en preuve | `risk`, `compliance`, `btsrisque` |
| **Décision sous contrainte** | répartit un budget, un délai, des personnes | le plan retenu, puis ses effets rejoués sur une année | `risk` (« 50 000 euros, pas un de plus »), `budget`, `project` |
| **Classement argumenté** | classe données, contrôles, rôles ou clauses | la classe **et** le motif choisi | `btsrgpd` (« Trier dix fichiers ») |
| **Cellule de crise** | décide pendant que les nouvelles arrivent | l'ordre, l'heure, les personnes prévenues, ce qui n'a pas été détruit | `incident`, `itil` |
| **Enquête** | relie des indices, scelle, date | la chronologie, la chaîne de possession, la conclusion | `incident` (« Le cahier des scellés »), `btsreponse` |
| **Plan à équiper** | place contrôles, zones et capteurs sur un schéma | ce que traverse un intrus, une panne ou un flux | `dc`, `btsconcevoir`, `zerotrust` |
| **Audit** | choisit un échantillon, demande une preuve, rédige un constat | le constat, sa gravité, la preuve qui le soutient | `compliance` |
| **Atelier au terminal** | chiffre, signe, limite un droit, lit un journal, corrige un code | le fichier, le droit, la règle, le flux | `pki`, `pam`, `vuln`, `siem`, `cicd` |

Trois règles pour que ces missions ne deviennent pas des QCM déguisés :
1. **Une décision a des conséquences visibles.** La console rejoue la suite (coût, délai, fuite, client perdu). Un mauvais choix se voit avant d'être corrigé.
2. **La preuve compte autant que la réponse.** Un objectif demande la pièce, la ligne ou la phrase qui justifie. Cliquer au hasard ne suffit jamais.
3. **Plusieurs solutions valables sont acceptées** : on vérifie les contraintes respectées, pas une combinaison unique.

**Cours sans terminal (13)** : `cisgouv`, `cisrisque`, `cisdroit`, `cisactif`, `cisprinc`, `cisarchi`, `cissite`, `cisliaison`, `cisident`, `cisaudit`, `cisexploit`,
`ciscontin`, `cislogiciel`. Toutes leurs missions ont `routers: {}` : dès qu'une seule mission a un terminal, `tools/level.js` exige 4 missions
entièrement au terminal, 80 lignes et 20 commandes. Pas de demi-mesure. Copier `bcp`, `dc`, `zerotrust` ou `compliance` veut donc dire garder la
console et retirer les terminaux.
**Cours mixtes (7)** : `ciscrypto`, `cisreseau`, `cisautor`, `cistest`, `cisdetect`, `cisincident`, `ciscode`. Au moins 4 missions au terminal, les autres en console.

## Moteurs à construire
État vérifié le 25/12/2026 : cours chargés dans Node (consoles, terminaux et missions relevés), puis recherche de mots-clés dans `courses/`. Aucun essai au
clavier : un agent confirme avant de s'appuyer dessus. Règle inchangée : on **copie** le moteur dans son dossier, on ne modifie jamais le cours d'origine.

| Moteur | Construit par | Ce qui existe déjà | Ce qui manque |
|---|---|---|---|
| Bureau de gouvernance | `cisgouv` | `risk` : console « Atelier Risques », PSSI, exceptions ; `compliance` : applicabilité | cas d'éthique, hiérarchie des documents, parcours d'un salarié ; COBIT, SABSA, FedRAMP (aucune trace) |
| Risque chiffré | `cisrisque` | `risk` : matrice, budget, chemins d'attaque ; `vuln` et `containers` : SBOM | SLE, ARO, ALE, schéma de menaces STRIDE (aucune trace), fiche fournisseur |
| Dossiers juridiques | `cisdroit` | `btsrgpd` : registre, téléservice ; `compliance` : horloges | plusieurs droits à la fois, carte des flux, niveau de preuve par enquête |
| Cycle de l'information | `cisactif` | `itam` : cycle de vie, effacement ; `btsrgpd` : tri | étiquettes, rémanence par support, DRM (aucune trace) |
| **Moniteur de référence** | `cisprinc`, repris par `cisautor` | `zerotrust` : décision couche par couche | étiquettes et règles de Bell-LaPadula et Biba (aucune trace), lecture et écriture simulées |
| **Revue d'architecture** | `cisarchi` | `cloud101` : partage des responsabilités ; `btsconcevoir` : schéma et dossier | 15 familles de systèmes sur une seule grille, défauts plantés, contrôle compensatoire |
| Cryptanalyse | `ciscrypto` | `pki` et `btsidentite` : `openssl`, chaînes, empreintes | chiffre historique à casser, mode de chiffrement mal choisi, canal auxiliaire (aucune trace), rotation de clés |
| **Plan d'un site** | `cissite` | `dc` : baies, énergie, froid | plan SVG avec périmètre, sas, caméras, incendie, parcours d'intrusion et évacuation |
| Réseau défendable | `cisreseau` | `btsparefeu` : flux et règles ; `btsreseau` : trames | attaques par couche, protocoles convergés, port d'accès avec NAC |
| Choix de séparation | `cisliaison` | `zerotrust` et `ngfw` : flux, zones | même besoin joué avec VLAN, VRF, air gap ou microsegmentation ; accès tiers, voix |
| Fédération | `cisident` | `entra` : accès conditionnel, `oauthFlow`, `jwtRead` | échange SAML pas à pas, proofing, biométrie réglable (FAR, FRR) |
| Modèles d'accès | `cisautor` | `pam` : coffre, `sudo` ; `linux` : `chmod`, `setfacl` | ABAC (aucune trace), MAC par étiquettes, comparaison sur la même demande |
| Campagne de test | `cistest` | `vuln` : scans ; `btsdurcir` : `nmap`, rapport | règles d'engagement, couverture, rapport noté par son lecteur |
| Mission d'audit | `cisaudit` | `compliance` : audit d'étape 2, preuves | échantillonnage, rapports SOC, tableau KPI et KRI |
| Capteurs | `cisdetect` | `siem` : KQL, UEBA ; `btsdetect` : sonde, pot de miel | placement des capteurs, bac à sable, réglage chiffré des alertes |
| Enquête | `cisincident` | `incident` : crise ; `btsreponse` : captures, chronologie | ordre de volatilité jugé, artefacts mobiles, type d'enquête qui change en route |
| Exploitation | `cisexploit` | `itil` : changements, CMDB ; `vuln` : anneaux | baseline et dérive, séparation des tâches, supports |
| Continuité | `ciscontin` | `bcp` : impact, stratégie ; `backup` : chaînes, reprise | sites cold, warm et hot chiffrés, cinq formes d'exercice, retour au nominal |
| Usine logicielle | `cislogiciel` | `btsprojet` : planning, tableau, recette | portes de sécurité par phase, maturité, dossier d'achat |
| **Revue de code** | `ciscode` | `cicd` : dépôt, pipeline ; `btssql` : éditeur, injection SQL | SAST, DAST, IAST et SCA (SAST et DAST : aucune trace), débordement et condition de course expliqués pas à pas, API |

Cinq moteurs sont vraiment lourds : `cisprinc`, `cisarchi`, `cissite`, `cisident` et `ciscode`.

### Ordre de lancement et dépendances
16 Go et 8 cœurs : **6 agents au plus**, relecteurs compris, un seul Chromium à la fois. Une vague ne part pas d'un bloc : on remplace chaque agent rendu.
- **Moteurs partagés** : `cisautor` attend `cisprinc` (étiquettes). C'est la seule vraie dépendance entre moteurs. Un prérequis pédagogique n'est pas une attente.
- **Vague 1** : `cisgouv`, `cisrisque`, `cisactif`, `cisprinc`, `ciscrypto`, `cistest`.
- **Porte de contrôle** : relire et jouer le premier cours sans terminal publié avant de lancer la vague 2. C'est la première série de cours de certification
  sans ligne de commande : si les missions ressemblent à des QCM, corriger ce brief d'abord.
- **Vague 2** : `cisautor`, `cisdroit`, `cisarchi`, `cissite`, `cisident`, `cisreseau`.
- **Vague 3** : `cisliaison`, `cisaudit`, `cisdetect`, `cisincident`, `ciscontin`, `cislogiciel`.
- **Vague 4** : `cisexploit`, `ciscode`, relectures en retard, banques des domaines déjà publiés.
- **Vague 5** : fin de la banque, sa relecture, puis ouverture de l'examen blanc.

## Table de couverture : chaque point du programme et son cours
Le cours en gras est responsable du point (il l'enseigne et l'évalue en entier, **toutes ses puces comprises**) ; les autres le mettent en pratique.
Seul 4.1 est partagé entre deux responsables, puce par puce.

| Point | Cours | Point | Cours |
|---|---|---|---|
| 1.1 | **`cisgouv`** | 4.3 | **`cisliaison`** |
| 1.2 | **`cisgouv`**, `ciscrypto` | 5.1 | **`cisautor`**, `cissite` (facilities) |
| 1.3 | **`cisgouv`** | 5.2 | **`cisident`** |
| 1.4 | **`cisdroit`** | 5.3 | **`cisident`** |
| 1.5 | **`cisdroit`**, `cisincident` | 5.4 | **`cisautor`** |
| 1.6 | **`cisgouv`** | 5.5 | **`cisautor`** |
| 1.7 | **`ciscontin`** | 5.6 | **`cisident`** |
| 1.8 | **`cisgouv`**, `cisautor` (départs) | 6.1 | **`cisaudit`**, `cistest` |
| 1.9 | **`cisrisque`** | 6.2 | **`cistest`**, `ciscode` (code) |
| 1.10 | **`cisrisque`**, `cisprinc` | 6.3 | **`cisaudit`** |
| 1.11 | **`cisrisque`**, `cislogiciel` | 6.4 | **`cistest`** |
| 1.12 | **`cisgouv`** | 6.5 | **`cisaudit`** |
| 2.1 | **`cisactif`** | 7.1 | **`cisincident`** |
| 2.2 | **`cisactif`** | 7.2 | **`cisdetect`** |
| 2.3 | **`cisactif`** | 7.3 | **`cisexploit`** |
| 2.4 | **`cisactif`** | 7.4 | **`cisexploit`**, `cisautor` |
| 2.5 | **`cisactif`** | 7.5 | **`cisexploit`**, `cisactif` |
| 2.6 | **`cisactif`** | 7.6 | **`cisincident`** |
| 3.1 | **`cisprinc`** | 7.7 | **`cisdetect`** |
| 3.2 | **`cisprinc`** | 7.8 | **`cisexploit`** |
| 3.3 | **`cisprinc`** | 7.9 | **`cisexploit`** |
| 3.4 | **`cisprinc`** | 7.10 | **`ciscontin`** |
| 3.5 | **`cisarchi`** | 7.11 | **`ciscontin`** |
| 3.6 | **`ciscrypto`** | 7.12 | **`ciscontin`** |
| 3.7 | **`ciscrypto`** | 7.13 | **`ciscontin`** |
| 3.8 | **`cissite`** | 7.14 | **`cissite`** |
| 3.9 | **`cissite`** | 7.15 | **`cissite`** |
| 3.10 | **`cisprinc`** | 8.1 | **`cislogiciel`** |
| 4.1 (1) à (8) | **`cisreseau`** | 8.2 | **`ciscode`** |
| 4.1 (9) à (17) | **`cisliaison`** | 8.3 | **`cislogiciel`** |
| 4.1 (18) | **`cisreseau`** | 8.4 | **`cislogiciel`** |
| 4.2 | **`cisreseau`** | 8.5 | **`ciscode`** |

**Ajouts du programme 2027** : même numéro, même cours, avec trois précisions. « Software-defined security » passe de 8.5 à 4.1 : `ciscode` l'enseigne,
`cisliaison` la rappelle. L'AI est répartie entre 1.1 (`cisgouv`), 3.7 (`ciscrypto`) et 7.7 (`cisdetect`). Les nouvelles familles de systèmes de 3.5 vont à `cisarchi`.

## L'entraînement final : un examen blanc par QCM
Confirmé par le format officiel : une épreuve de questions sur ordinateur, sans équipement. Le moteur d'ENCOR et d'ENARSI (`app/exam.js`) convient.

- **Forme** : **150 questions en 180 minutes**, le maximum officiel. C'est déjà ce que calcule `EX.max` pour `minutes: 180` : rien à changer.
- **Tirage avec les poids 2024**, tel que le fait `EX.plan` : 24, 15, 20, 20, 19, 18, 19 et 15 questions.
- **Ne pas imiter le CAT.** Un test adaptatif a besoin de questions dont la difficulté a été mesurée sur de vrais candidats ; Uptime n'en a pas. Une
  imitation afficherait un verdict sans valeur. Examen de longueur fixe, donc, et on le dit à l'apprenant : « Le vrai examen s'adapte à toi, s'arrête
  entre 100 et 150 questions et ne permet pas de revenir en arrière. Celui-ci pose toujours 150 questions. »
- **Retour en arrière** : l'application le permet, le vrai examen non. Laissé tel quel, et signalé. Une option « sans retour » serait un petit ajout, plus tard.
- **Seuil** : garder le repère maison de 80 %, présenté comme tel. **Ne jamais convertir 700 sur 1 000 en 70 %** : ce score est pondéré.
- **Formes de question** : choix unique ou multiple seulement. Calcul (ALE), lecture de tableau et de journal passent par le champ `code`. Mise en ordre et
  glisser-déposer se travaillent dans les jeux des cours (`order`, `match`, `sort`).

**Banque** : `certif/cissp/q-<xdom>.js`, 400 questions (2,7 fois l'examen, comme ENARSI), au moins 3 questions pour chacun des 62 points.

| Fichier | Domaine | Points | Questions |
|---|---|---|---|
| `q-gov.js` | Security and Risk Management | 12 | 64 |
| `q-actif.js` | Asset Security | 6 | 40 |
| `q-archi.js` | Security Architecture and Engineering | 10 | 52 |
| `q-net.js` | Communication and Network Security | 3 | 52 |
| `q-iam.js` | Identity and Access Management | 6 | 52 |
| `q-test.js` | Security Assessment and Testing | 5 | 48 |
| `q-ops.js` | Security Operations | 15 | 52 |
| `q-dev.js` | Software Development Security | 5 | 40 |

- Le champ `pt` porte le numéro officiel (`4.1`), jamais le numéro de puce, qui est le nôtre. Une question suit le domaine de son **point** ; `see` peut viser un
  cours d'un autre domaine (1.7 va dans `q-gov.js` et renvoie à `ciscontin`).
- Pour les points à beaucoup de puces (3.5, 3.7, 4.1, 6.2), le rédacteur donne le nombre de questions par puce dans sa réponse.
- Jusqu'au 14 avril 2027, aucune question ne porte sur une notion présente **seulement** dans le programme 2027.

**Petites retouches d'application, à faire par l'orchestrateur** à l'ouverture de l'examen :
- `app/exam.js` : `cissp: ALL` dans `BANKS`, une fois les huit fichiers écrits et relus. Avant, la page affiche « Examen blanc : bientôt », ce qui est voulu.
- `tools/certif/check-exam.js` : `cissp: { doc: 'CISSP.md' }` dans `PROGRAMMES` (dès la première banque).
- `app/views/exam.js`, ligne 183 : la phrase « ISC2 ne publie pas le score nécessaire pour réussir » serait **fausse**. La remplacer pour le CISSP par
  « ISC2 demande 700 points sur 1 000, un score pondéré qui n'est pas un pourcentage de bonnes réponses. »
- `app/views/exam.js`, note de la page d'accueil de l'examen : ajouter la phrase sur le CAT ci-dessus.
- `EXAMEN.md`, `BANQUE.md`, `RELECTURE.md` : ajouter le CISSP (fichiers, cibles, sources : NIST, ISC2 et RFC au lieu de Cisco).

**Bascule du 15 avril 2027** : `catalog.js` (nom et poids des domaines, `version`), titre et poids de la table de ce plan, une quarantaine de questions sur les
ajouts. Le validateur lit un poids entier (`\d+ %`) : accepter la virgule de « 13,6 % ». Les identifiants, les fichiers et les numéros de point ne bougent pas.

## Dans l'application
La section « Certifications » et la page `#cert-cissp` s'affichent sans code nouveau. Lignes à ajouter à `catalog.js`.

Dans `tracks`, après `ccie` et avant `sisr` :

```js
    { id: 'cissp', name: 'CISSP', exam: 'CAT', vendor: 'ISC2', version: 'avril 2024', minutes: 180, hue: 140,
      desc: 'Gouverner, concevoir, exploiter et auditer la sécurité d\'une organisation, en huit domaines. Examen adaptatif de 100 à 150 questions, qui n\'existe pas en français. Un nouveau programme entre en vigueur le 15 avril 2027.',
      note: 'Préparation indépendante, écrite à partir du programme officiel de l\'examen. Uptime n\'est pas affilié à ISC2. Le titre demande aussi cinq ans d\'expérience ; sans elle, la réussite donne le statut d\'Associate of ISC2.',
      needs: ['l2', 'ipv6', 'vpn', 'wifi', 'nac', 'ngfw', 'zerotrust', 'cloudnet', 'linux', 'virtu', 'ad', 'entra', 'pki', 'pam', 'm365', 'vuln', 'edr', 'siem', 'incident', 'backup', 'ha', 'dc', 'cloud101', 'containers', 'cicd', 'itil', 'itam', 'project', 'risk', 'compliance', 'bcp'],
      domains: [
        { id: 'gov', n: '1.0', name: 'Security and Risk Management', weight: 16 },
        { id: 'actif', n: '2.0', name: 'Asset Security', weight: 10 },
        { id: 'archi', n: '3.0', name: 'Security Architecture and Engineering', weight: 13 },
        { id: 'net', n: '4.0', name: 'Communication and Network Security', weight: 13 },
        { id: 'iam', n: '5.0', name: 'Identity and Access Management (IAM)', weight: 13 },
        { id: 'test', n: '6.0', name: 'Security Assessment and Testing', weight: 12 },
        { id: 'ops', n: '7.0', name: 'Security Operations', weight: 13 },
        { id: 'dev', n: '8.0', name: 'Software Development Security', weight: 10 },
      ] },
```

Dans `courses`, après le dernier cours `cci*` :

```js
    // ---- Certification CISSP, programme d'avril 2024 (track 'cissp'), dans l'ordre conseillé (tools/certif/CISSP.md)
    { id: 'cisgouv', dom: 'pilotage', track: 'cissp', xdom: 'gov', title: 'Gouverner la sécurité : éthique, politiques et personnes', sub: 'Code d\'éthique, cadres de contrôle, politiques et standards, recrutement, départs et sensibilisation.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'cisrisque', dom: 'pilotage', track: 'cissp', xdom: 'gov', title: 'Mesurer et traiter le risque, fournisseurs compris', sub: 'Analyse chiffrée, types de contrôles, threat modeling et risques de la chaîne d\'approvisionnement.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'cisdroit', dom: 'pilotage', track: 'cissp', xdom: 'gov', title: 'Droit, vie privée et types d\'enquête', sub: 'Violations de données, propriété intellectuelle, exportations, flux transfrontaliers et niveaux de preuve.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'cisactif', dom: 'securite', track: 'cissp', xdom: 'actif', title: 'Classer, conserver et détruire l\'information', sub: 'Classification, rôles, cycle de vie, rémanence, DRM, DLP et CASB.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'cisprinc', dom: 'securite', track: 'cissp', xdom: 'archi', title: 'Principes et modèles : concevoir un système sûr', sub: 'Moindre privilège, défense en profondeur, Bell-LaPadula, Biba, TPM et cycle de vie du système.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'cisarchi', dom: 'securite', track: 'cissp', xdom: 'archi', title: 'Trouver les failles d\'une architecture', sub: 'Serveurs, bases, systèmes industriels, cloud, IoT, conteneurs, serverless et edge.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'ciscrypto', dom: 'securite', track: 'cissp', xdom: 'archi', title: 'Cryptographie : choisir, gérer les clés, résister', sub: 'Algorithmes, PKI, rotation des clés, signatures et attaques cryptanalytiques.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'cissite', dom: 'securite', track: 'cissp', xdom: 'archi', title: 'Le site, le bâtiment et les personnes', sub: 'Périmètre, salles, énergie, incendie, déplacements, urgence et contrainte.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'cisreseau', dom: 'reseau', track: 'cissp', xdom: 'net', title: 'Du modèle OSI au réseau défendable', sub: 'Protocoles sûrs et convergés, plans du réseau, performance, supports, NAC et postes.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'cisliaison', dom: 'reseau', track: 'cissp', xdom: 'net', title: 'Segmenter, relier et communiquer sans fuite', sub: 'Segmentation, sans-fil, mobile, SDN, VPC, voix, accès distant et connexions des tiers.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'cisident', dom: 'identite', track: 'cissp', xdom: 'iam', title: 'Prouver qui l\'on est : authentification et fédération', sub: 'MFA, passwordless, proofing, sessions, SSO, SAML et OpenID Connect.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'cisautor', dom: 'identite', track: 'cissp', xdom: 'iam', title: 'Autoriser, revoir et retirer les accès', sub: 'DAC, MAC, RBAC, ABAC, points de décision, revues, privilèges et comptes de service.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'cistest', dom: 'securite', track: 'cissp', xdom: 'test', title: 'Tester les contrôles et rendre un rapport utile', sub: 'Vulnérabilités, tests d\'intrusion, couverture, misuse cases, remédiation et divulgation.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'cisaudit', dom: 'pilotage', track: 'cissp', xdom: 'test', title: 'Auditer et mesurer un programme de sécurité', sub: 'Audits internes, externes et tiers, rapports SOC, échantillons, KPI et KRI.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'cisdetect', dom: 'securite', track: 'cissp', xdom: 'ops', title: 'Surveiller, détecter, bloquer', sub: 'SIEM, IDPS, trafic sortant, threat hunting, UEBA, pare-feu, bac à sable et leurres.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'cisincident', dom: 'securite', track: 'cissp', xdom: 'ops', title: 'Conduire l\'incident et l\'enquête', sub: 'De la détection aux leçons apprises, preuves, chaîne de possession et forensics.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'cisexploit', dom: 'securite', track: 'cissp', xdom: 'ops', title: 'Exploiter sans dériver : configuration, correctifs, changements', sub: 'Baselines, séparation des tâches, supports, vulnérabilités et gestion des changements.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'ciscontin', dom: 'pilotage', track: 'cissp', xdom: 'ops', title: 'Continuité et reprise : du BIA au plan testé', sub: 'Impact, sites de secours, sauvegardes, reprise après sinistre et exercices.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'cislogiciel', dom: 'securite', track: 'cissp', xdom: 'dev', title: 'La sécurité dans le cycle de développement', sub: 'Méthodes, maturité, changements, efficacité des contrôles et logiciels achetés.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'ciscode', dom: 'securite', track: 'cissp', xdom: 'dev', title: 'Code, dépôts et chaîne de livraison sûrs', sub: 'Failles du code, API, bibliothèques, CI/CD, SAST, DAST, IAST et analyse de composition.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
```

`exam: 'CAT'` donne « CISSP CAT » dans le fil d'Ariane et « Examen CAT » sur la page : l'application colle le nom et le premier mot de `exam`.

## Règles propres à ce chantier
- **Uptime n'est pas affilié à ISC2.** La mention figure sur la page de la certification et dans le prologue de chaque cours. Ne pas présenter le parcours comme
  une formation officielle.
- **Aucune question réelle d'examen.** L'accord d'examen d'ISC2 (`https://www.isc2.org/exams/exam-agreement`, lu le 25/12/2026) interdit aux candidats de divulguer
  les questions. Ne pas ouvrir de site de « dumps », même pour vérifier. Écarter aussi les souvenirs de candidats (« j'ai eu une question sur… »).
- **Rien n'est recopié d'un livre, d'un cours ou d'un site**, y compris les guides officiels, leurs moyens mnémotechniques et leurs tableaux. Tout est écrit à
  partir du programme officiel et de sources publiques primaires : NIST (SP 800 et FIPS), RFC, textes de loi, CNIL, ANSSI, OWASP, CISA.
- **Normes payantes** (ISO, SABSA, COBIT) : décrire l'objet et l'usage avec nos mots, sans citer leur texte ni recopier de liste.
- **Marques** : ISC2, CISSP et CBK sont des marques déposées. Les écrire seulement quand c'est nécessaire ; aucun logo. Dans une console simulée, nom d'outil fictif.
- **Exactitude** : une notion sans source primaire (par exemple une classification usuelle des livres de préparation) est présentée comme un usage, pas comme une
  règle. Quand deux cadres se contredisent (phases d'un incident, sens de SoD), dire lequel suit le programme.
- **Révisions** : donner le numéro et la révision **en vigueur** d'un document NIST, vérifiés en ligne le jour de l'écriture.
- **Droit** : l'examen est international. Le droit français ou européen sert d'exemple et est étiqueté comme tel ; ce n'est pas un conseil juridique.
- **2024 et 2027** : enseigner tous les points de 2024 ; un ajout de 2027 porte la mention « programme 2027 » et n'est jamais la seule clé d'une mission.
- **Posture défensive** : une attaque s'explique par ce qui la révèle et ce qui l'arrête. Aucun outil offensif prêt à l'emploi, aucune cible réelle.
- Toute affirmation sur le format ou le contenu de l'examen qui ne vient pas d'ISC2 est signalée comme telle.

## Brief des agents créateurs d'un cours de certification CISSP
Tu crées UN cours du tableau « Découpage » dans `courses/<id>/`. Suis `tools/CREATION.md` en entier (règles absolues, exigences, finition,
validation `sh tools/level.sh <id>`, forme de la réponse), puis `tools/PEDAGO.md` (chaque notion apprise avant d'être demandée).
S'y ajoutent les règles suivantes, qui priment en cas de conflit.
- **Périmètre** : exactement les points de ta ligne, avec **toutes** leurs puces, plus les ajouts de 2027 des mêmes points. La table de couverture dit qui est
  responsable d'un point partagé. Ne déborde pas et ne refais rien de la colonne « Déjà acquis ».
- **Niveau** : l'apprenant a fait le parcours d'infrastructure et les cours de ta colonne « Prérequis ». Lis leur `story.js` et leur `labs.js`. Un rappel tient en une phrase
  et un lien. Un cours `cis*` cité mais pas encore publié : lis sa ligne ici, et ne suppose rien de plus. Ne suppose aucun cours Cisco.
- **Point de vue** : l'apprenant conseille Karim (DSI) et la direction d'Aurora. La question centrale n'est pas « quelle commande ? », mais « que faut-il
  faire **d'abord**, qui en décide, et comment le prouver ? ». Un sujet technique va jusqu'à son mécanisme, puis revient à la décision.
- **Un chapitre « côté décideur »**, avant la révision : 2 à 4 documents courts (courriel, contrat, tableau, extrait de politique), puis 4 à 6 décisions liées. Les
  propositions sont toutes défendables ; une seule respecte **toutes** les exigences, et l'explication cite la phrase qui écarte chaque autre.
- **Les 8 missions** : choisis parmi les formes de « Des missions pour des sujets sans terminal », en respectant leurs trois règles.
  - au moins 4 formes différentes, et jamais la même deux fois de suite ;
  - au moins 2 enquêtes ou audits (une situation déjà mauvaise, dont on prouve la cause) ;
  - au moins 2 constructions (politique, plan, architecture ou règle qui doit tenir face à des cas que la console rejoue) ;
  - au moins 1 mission où le temps ou le budget manque, et où renoncer à quelque chose est la bonne décision ;
  - la mission 8 mélange tous les points du cours, 45 minutes environ.
- **Terminal ou non** : ta ligne dit « sans terminal » ou « mixte ». Sans terminal : `routers: {}` dans les 8 missions, `solutionSteps` et `solve`, `console.js` d'au moins
  95 Ko, `course.css` d'au moins 25 Ko, au moins 4 scènes `explore`. Mixte : au moins 4 missions entièrement au terminal, 80 lignes et 20 commandes distinctes.
- **Objectifs** : ils vérifient l'état (registre, décision, preuve jointe, droit effectif, flux), jamais un clic. Toute solution qui respecte les contraintes est
  acceptée ; choisir au hasard doit échouer. Un objectif au moins par mission vérifie que rien d'autre n'a été cassé ou oublié. À part celui-là, aucun n'est vrai au départ.
  Les indices ne donnent pas la réponse avant le dernier.
- **Leçons de la vague 1 (ajout du 25/12, porte de contrôle)** : la relecture de `cisprinc`, `cistest` et d'autres a trouvé des objectifs validés en un seul
  clic, et des réponses incomplètes affichées « Réglé ». Donc : aucun objectif ne passe en un geste ; chaque décision demande sa preuve (pièce, ligne de
  journal, phrase) ou son effet rejoué ; une saisie incomplète ou hors contrainte est un échec expliqué, jamais un succès. Avant de rendre, **mesure** : au moins
  200 parties de gestes au hasard par mission, zéro réussite, chiffre donné dans ta réponse. Joue **à la main** dans Chromium au moins quatre missions de bout en
  bout, dont la 8 ; `solve` seul ne prouve rien. Dis lesquelles tu n'as pas jouées.
- **Pas de QCM déguisé (ajout du 25/12, verdict de porte du relecteur de `cisgouv`)** : dans une mission, chaque proposition fausse est défendable, de
  longueur comparable à la bonne, et écartée par une phrase précise d'une pièce ou une règle déjà enseignée. La bonne n'est ni la plus longue ni la seule
  nuancée ; sa position varie. Aucune étiquette, liste de suites ou compteur ne révèle la réponse avant la décision ou le rejeu. Toute phrase qui prouve
  honnêtement la décision est acceptée ; sinon, le retour dit pourquoi elle ne suffit pas. Vérifie dans les cours prérequis ce qu'Aurora possède déjà
  (certificat, politique, rôles : Aurora est déjà auditée ISO 27001 dans `compliance`) avant d'en faire un besoin.
- **Quiz de fin de chapitre** : quatre propositions, comme à l'examen. Les quiz d'intuition peuvent en avoir trois.
- **Notions hors programme** : un modèle, un sigle ou une catégorie absents du texte ISC2 se signalent comme tels à l'apprenant, à chaque fois.
- **Personnages déjà créés par les cours `cis*`** (ne pas réemployer ces noms pour quelqu'un d'autre, les reprendre tels quels si le rôle convient) : Marion
  Chevalier (RSSI, venue de `risk`), Coline Astier, Régis Vannier, Ophélie Sarlat, Gaël Prigent, Tanguy (`cisgouv`), Solveig Arnal, Ulysse Kervella (`cisrisque`), Solène Astier (`cisprinc`), un Vannier (`cisactif`). « Tanguy » est un prénom (développeur d'Aurora). Le DPO est Nora dans `cisgouv`, externe dans `risk`.
  Lis le `story.js` du cours cité avant de reprendre l'un d'eux. Donne dans ta réponse les noms que tu crées.
- **Console** : ta console doit avoir son geste propre, tiré de la colonne « Ce qui manque », et non être un formulaire de plus. Pars du moteur de la colonne
  « Moteur à copier » en le recopiant dans ton dossier, sans jamais modifier le cours d'origine ; renomme son espace de noms global et ses classes CSS, et
  retire ce que ton cours n'utilise pas. Au terminal, une commande réelle mais non simulée répond clairement qu'elle ne l'est pas.
- **Vocabulaire** : chaque terme du programme apparaît en anglais avec son sens en français. Le dernier chapitre contient un jeu d'association anglais-français des
  termes du cours. Attention aux faux amis : *policy*, *standard*, *control*, *evidence*, *accountability*, *safety* et *security*.
- **Questions** : chaque chapitre finit par des questions originales de niveau examen (situation, rôle, contrainte, décision), avec une explication pour chaque
  proposition fausse, en disant quand elle serait la bonne. BEST, FIRST, MOST et LEAST restent en anglais. La bonne réponse n'est pas toujours la plus longue ni
  « prévenir la direction ». Le dernier chapitre balaie tous les points du cours.
- `recap` de chaque chapitre : cite les numéros officiels couverts (ex. « 3.7 »). Les numéros de puce entre parenthèses de ce plan sont internes : ne les affiche pas.
- **Langue** : français ; termes du programme en anglais, expliqués à la première apparition.
- **Univers** : Aurora, selon `tools/bts/UNIVERS.md` (a), (b) et (c) pour l'entreprise, les personnes et les machines. L'apprenant est l'administrateur
  d'Aurora, comme dans le parcours d'infrastructure, et non l'alternant du BTS. Récit au premier semestre 2027, sans rejouer un incident déjà raconté. Un personnage nouveau prend un prénom absent de ce fichier.
  Adresses privées ou de documentation. Nora Belkacem est la DPO, Mehdi Bouzid le responsable de la sûreté du stade.
- **Taille** : aucun fichier de plus de 200 Ko. `cisprinc`, `cisarchi`, `cissite`, `cisident` et `ciscode` risquent de dépasser : découpe en `sim-<partie>.js` ou
  `console-<partie>.js` et donne la liste `files` exacte dans ta réponse finale. Ne touche pas à `catalog.js`.
- **Exactitude avant tout** : en cas de doute, vérifie dans une source primaire publique plutôt que d'affirmer ; signale dans ta réponse finale ce qui reste incertain.
- **Interdits** : écris seulement dans `courses/<id>/` (fichiers temporaires dans un dossier `mktemp -d`, supprimé à la fin). Aucun commit, aucun push, aucun
  `git stash`. Jamais de `sudo`. Les commandes d'exemple d'un cours ne s'exécutent **jamais** sur la machine, seulement dans son simulateur. Jamais de
  `pkill` sans filtre précis : ne ferme que ton propre Chromium. Ne démarre aucun sous-agent.

### Message de lancement, à copier
« Dépôt : /home/matteo/.t3/projects/uptime-main (branche main). Ne touche pas à /home/matteo/.t3/projects/uptime. Réponds en français. Machine
partagée : un seul Chromium à la fois, ferme-le toujours (pour attendre qu'un autre se termine : `pgrep chrome-headless`, sans `-f`), pas de tests
lancés en parallèle. Crée le cours de certification `<id>` (« <titre> », programme CISSP <points>, <sans terminal | mixte>) dans `courses/<id>/`. Lis en entier
`tools/certif/CISSP.md` (programme, ta ligne du découpage, « Ce que le CISSP ajoute », « Des missions pour des sujets sans terminal », ta ligne des moteurs,
règles, « Brief des agents créateurs »), puis `tools/CREATION.md` et tout ce qu'il demande de lire, `tools/PEDAGO.md`, et `tools/bts/UNIVERS.md` (a) à (c). Le
cours est déjà déclaré dans `catalog.js` (status 'soon', 7 fichiers standard) : n'y touche pas ; si tu découpes, donne la liste `files` exacte dans ta réponse
finale. Écris uniquement dans `courses/<id>/`. Aucun commit, aucun push, aucun `git stash`, jamais de `sudo`, jamais de `pkill` sans filtre ; les commandes
d'exemple du cours ne s'exécutent jamais sur la machine. Chromium : `/home/matteo/outils/layout-shift/node_modules/playwright-core`. Réponse finale au format de
`tools/CREATION.md` (≤ 15 lignes) plus les points incertains et leurs sources. »

Relecture : `tools/certif/REVUE-COURS.md` appliqué à ce plan, avec une question de plus : « peut-on réussir une mission en cliquant au hasard ? ».

## Points incertains et choix à confirmer
**À confirmer par Matteo**
1. **Quand l'examen serait-il passé ?** Avant le 15 avril 2027, rien à changer. Après, la bascule des poids et des questions doit être faite avant la fin
   de la préparation. En attendant la réponse, on applique le choix 1 ci-dessous, qui sert les deux cas.

**À vérifier**
- **Traductions officielles** : la page lie, pour les autres langues, des PDF de mai 2021 et des PDF de 2027. Seuls les PDF anglais de 2024 et de 2027 ont été lus.
- **Programme 2027** : comparé au PDF de 2024 à la lecture. Le PDF contient des coquilles (« poisioning »), il peut encore être corrigé avant avril.
- **Références** : la liste de références d'ISC2 (`www.isc2.org/Certifications/References`) n'a pas été lue.
- **Contenu technique** des colonnes « Ce qui est nouveau » (CPTED, WRT, rapports SOC, Clark-Wilson…) : notions usuelles de ces domaines, **absentes du texte du
  programme**. Chaque agent les vérifie et les présente comme des compléments.
- **État des moteurs** : cours chargés et mots-clés cherchés, aucun essai au clavier. **Teinte 140** de la carte : à regarder en clair et en sombre.

**Choix pris, réversibles**
1. **Programme 2024 comme base, ajouts de 2027 enseignés et signalés.** Poids et banque en 2024 jusqu'au 14 avril 2027.
2. **20 cours.** Version plus courte possible à 16 : fusionner `cisgouv` et `cisdroit`, `cisreseau` et `cisliaison`, `cistest` et `cisaudit`, `cislogiciel` et `ciscode`.
   Déconseillé : quatre cours de 25 puces environ, au-dessus de la limite de taille.
3. **Examen blanc fixe** de 150 questions en 3 heures, sans imitation du CAT, repère maison de 80 %, banque de 400 questions.
4. **Entraînement en français** avec les termes en anglais, bien que l'examen soit en anglais. Une version anglaise des énoncés serait un autre chantier.
5. **Prérequis** : le parcours d'infrastructure, pas les certifications Cisco.
6. **13 cours sans terminal**, 7 mixtes, et une porte de contrôle après le premier cours sans terminal.
7. **Récit au premier semestre 2027**, avec l'administrateur du parcours d'infrastructure.
8. **Préfixe `cis`** : il rappelle aussi les CIS Benchmarks, sans collision dans le code.

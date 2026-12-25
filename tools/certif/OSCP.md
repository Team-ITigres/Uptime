# Parcours certification : OSCP et OSCP+ (OffSec), cours PEN-200

Quatrième certification de la file du README, après ENCOR et ENARSI, le CCIE et le CISSP (`tools/certif/ENCOR.md`, `ENARSI.md`, `CCIE.md`, `CISSP.md`). Section
« Certifications », même méthode et même forme ; ce fichier ne répète que ce qui change ou ce dont un agent a besoin.

> **À savoir avant tout.** L'examen est **pratique** : attaquer six machines, puis rendre un rapport. Depuis le **1er décembre 2026**, il n'y a plus de
> seuil à 70 points : OffSec convertit les points en un score de 100 à 500, et il faut 400. **Le nombre de points nécessaire change d'un jeu de machines à
> l'autre et n'est pas publié.** Presque tout ce qui circule en ligne parle encore de 70 points et de points bonus : c'est périmé.

## Décisions de l'équipe (reprises d'ENCOR, d'ENARSI, du CCIE et du CISSP)
- Tout en français, entraînement compris. Les termes du programme, les commandes et les sorties restent en anglais, expliqués à leur première apparition :
  **l'examen est en anglais**.
- L'apprenant a suivi le parcours « responsable d'infra » (`linux`, `winsrv`, `ad`, `powershell`, `vuln`, `siem`…). On s'appuie dessus et on y renvoie, on ne le refait
  pas. Aucun cours Cisco n'est supposé acquis. Trois cours d'autres parcours servent de prérequis précis : `cistest`, `ciscode` et `btssql`.
- Toujours ludique, avec des missions. Objectif : le niveau de l'examen. Ici, presque tout se passe au terminal.
- **On enseigne à attaquer pour apprendre à prouver et à corriger.** Chaque technique vient avec ce qui la détecte et ce qui la corrige.
- Sous-agents : Claude Opus 5.6.
- Les lignes de `catalog.js` et ce plan portent les mêmes titres : changer les deux ensemble.

## L'examen (sources : OffSec, lues le 25/12/2026)
Pages lues en entier, sauf mention contraire. La date est celle de la dernière modification du texte, indiquée par le centre d'aide.

| Source officielle | Date du texte | Ce qu'on y prend |
|---|---|---|
| OSCP+ Exam Guide : `https://help.offsec.com/hc/en-us/articles/360040165632-OSCP-Exam-Guide` | 30/11/2026 | Format, points, preuves, restrictions, rapport. **Fait foi** selon OffSec |
| OSCP+ Equated Scaled Scoring FAQ : `https://help.offsec.com/hc/en-us/articles/54589877508884-OSCP-Equated-Scaled-Scoring-FAQ` | 04/12/2026 | Score de 100 à 500, réussite à 400 |
| OSCP+ Exam FAQ : `https://help.offsec.com/hc/en-us/articles/4412170923924-OSCP-Exam-FAQ` | 01/12/2026 | Outils permis, pivot, points bonus supprimés |
| AI Usage Policy in OffSec Exams : `https://help.offsec.com/hc/en-us/articles/35549468971156-AI-Usage-Policy-in-OffSec-Exams` | 01/07/2026 | Assistants d'AI interdits |
| Authoritative References List : `https://help.offsec.com/hc/en-us/articles/37192004980628-Authoritative-References-List-OSCP` | 05/05/2025 | **Domaines, poids et tâches de l'examen** |
| OSCP+ Body of knowledge : `https://help.offsec.com/hc/en-us/articles/38543335188756-OSCP-Body-of-knowledge` | 23/04/2026 | **Modules, unités et objectifs du cours** |
| Exam with AD Preparation : `https://help.offsec.com/hc/en-us/articles/4547917816468-OffSec-OSCP-Exam-with-AD-Preparation` | 21/10/2026 | Mêmes poids, conseils de temps (lue en grande partie) |
| Page de PEN-200 : `https://www.offsec.com/courses/pen-200/` | servie le 23/12/2026 | Modules AWS, OSCP et OSCP+ |
| Syllabus PDF lié par cette page : `https://cdn.sanity.io/files/t7y0tkf4/production/7b2930618d2d091960bdf990c5a9ff4dc14a20a8.pdf` | fichier du 05/02/2026 | Intitulés des 19 modules |
| Reporting Requirements : `https://help.offsec.com/hc/en-us/articles/360046787731-OSCP-Reporting-Requirements` | 06/08/2026 | Rapport en PDF, captures et description |
| Exam Retake Policy : `https://help.offsec.com/hc/en-us/articles/4406830092564-What-is-the-Exam-Retake-Policy` | 29/06/2026 | Délais entre deux essais |
| PEN-200 FAQ : `https://help.offsec.com/hc/en-us/articles/12483872278932-PEN-200-FAQ` | 21/12/2026 | Langues, prérequis |
| OSCP+ Scoring Update : `https://www.offsec.com/blog/oscp-grading-update/` | avant le 01/12/2026 | Annonce du nouveau score |
| Mises à jour de septembre et d'octobre 2024 : `https://www.offsec.com/resources/product-updates/october-2024-content-platform-update/` (et `september-2024-…`) | octobre 2024 | Ajout d'AWS au cours (passages sur AWS) |

Le site du centre d'aide refuse la lecture automatique de ses pages web (403) ; le texte de ces articles a été lu par son interface publique
(`https://help.offsec.com/api/v2/help_center/en-us/articles/<numéro>.json`), qui donne aussi les dates.

### Les cinq domaines et leurs poids
OffSec publie cinq domaines, 20 tâches et des poids. Les tâches s'appellent « Task 1, 2… » dans chaque domaine : **la numérotation 1.1 à 5.2 est la nôtre**, pour pouvoir les citer.

| Poids | Domaine | Tâches officielles |
|---|---|---|
| 12 % | 1.0 Identifying Vulnerabilities | **1.1** Remote System Enumeration · **1.2** Remote Services Enumeration (SMB, SMTP, SNMP) · **1.3** Map to a Vulnerability Database · **1.4** Identify Common Vulnerabilities |
| 11 % | 2.0 Exploiting Systems | **2.1** Locate Vulnerability/Misconfiguration · **2.2** Modify Proof of Concept (PoC) or Execute Attack Path · **2.3** Achieve Low-Privileged Access · **2.4** Upgrade to Interactive Shell |
| 18 % | 3.0 Escalating Privileges | **3.1** Local System Enumeration · **3.2** Local Services Enumeration · **3.3** Locate Vulnerability/Misconfiguration · **3.4** Identify Privilege Escalation Path · **3.5** Achieve High-Privileged Access |
| 26 % | 4.0 Active Directory | **4.1** Domain Enumeration · **4.2** Account Enumeration · **4.3** Lateral Movement · **4.4** Identify and Exploit Common AD Vulnerabilities · **4.5** Achieve High-Privileged Domain Access |
| 33 % | 5.0 Documenting Findings | **5.1** Document Root Cause · **5.2** Document Steps to Reproduce |

**Le rapport pèse un tiers, plus que tout autre domaine.** OffSec ne dit pas comment ces poids se combinent avec les 100 points des machines : ne rien affirmer là-dessus.

### Le programme du cours : les modules
D'après le Body of knowledge : 20 modules, 61 unités et environ 197 objectifs (compte fait à la main). Les énoncés ci-dessous sont résumés avec nos mots. Le syllabus
PDF liste 19 modules : il ajoute *Introduction to CyberSecurity*, ne cite pas *Assembling the Pieces* et ne nomme pas *Port Redirection and SSH Tunneling* à part.

| Repère | Module officiel | Contenu, par unité |
|---|---|---|
| A | Introduction to CyberSecurity (syllabus seulement) | Notions de base de la sécurité |
| B | Report Writing for Penetration Testers | Prise de notes et captures ; rapport technique, synthèse pour la direction, constats, recommandations, annexes |
| C | Information Gathering | Cycle d'un test ; collecte passive (sources ouvertes, DNS, web) ; collecte active (ports, DNS, SMB, SMTP, SNMP, outils déjà présents sur le système) |
| D | Vulnerability Scanning | Fonctionnement et limites ; scan avec Nessus, authentifié ou non ; scripts NSE de Nmap |
| E | Introduction to Web Applications | Méthode et OWASP Top 10 ; proxy et énumération ; en-têtes, cookies, source, API ; XSS jusqu'à l'élévation de privilèges |
| F | Common Web Application Attacks | Directory traversal ; file inclusion locale et distante, wrappers PHP ; file upload ; command injection |
| G | SQL Injection Attacks | Types de bases ; injection manuelle (UNION, erreurs, aveugle) ; exécution de code, `xp_cmdshell`, sqlmap |
| H | Client-Side Attacks | Reconnaissance de la cible ; macros Office ; fichiers de bibliothèque et raccourcis Windows |
| I | Locating Public Exploits | Risques d'un code inconnu ; sources en ligne et hors ligne (SearchSploit, NSE) ; exploitation d'une cible |
| J | Fixing Exploits | Corruption de mémoire, compilation croisée, adaptation ; exploits web |
| K | Antivirus Evasion | Composants et moteurs de détection ; contournement en pratique |
| L | Password Attacks | Services réseau et formulaires ; cassage, listes et règles, gestionnaire de mots de passe, clé SSH ; NTLM, Net-NTLMv2, passage et relais |
| M | Windows Privilege Escalation | Énumération ; services (binaire, DLL, chemin sans guillemets) ; tâches planifiées, exploits, privilèges |
| N | Linux Privilege Escalation | Énumération ; secrets exposés ; cron et permissions ; SUID, capabilities, sudo, noyau |
| O | Port Redirection and SSH Tunneling | Redirection avec Socat ; tunnels SSH (local, dynamique, distant, distant dynamique) ; `ssh.exe`, Plink, Netsh |
| P | Advanced Tunneling | Tunnel HTTP (Chisel) et DNS (dnscat) à travers une inspection |
| Q | The Metasploit Framework | Modules ; payloads ; post-exploitation et pivot ; scripts de ressources |
| R | Active Directory Introduction and Enumeration | Outils anciens, PowerShell ; sessions, SPN, permissions, partages ; SharpHound et BloodHound |
| S | Attacking Active Directory Authentication | NTLM, Kerberos, identifiants en cache ; attaques de mots de passe, AS-REP roasting, Kerberoasting, silver ticket, DCSync |
| T | Lateral Movement in Active Directory | WMI, WinRS, WinRM, PsExec, pass the hash, overpass the hash, DCOM ; persistance : golden ticket, shadow copies |
| U | Assembling the Pieces | Un test complet, du réseau public au contrôleur de domaine |
| V | AWS (page du cours seulement) | Énumérer puis attaquer une infrastructure AWS |

Les lettres sont **les nôtres**. OffSec a changé plusieurs fois ses numéros de chapitre (Information Gathering : 6 ; Fixing Exploits : 13 ou 14 selon la page) : ne jamais les citer à l'apprenant.

### Format de l'examen
Source : Exam Guide, sauf mention contraire.
- **Durée : 23 h 45** pour les machines, dans un VPN privé, sous surveillance vidéo. Puis **24 heures pour envoyer le rapport**, comptées depuis la fin **prévue**.
- **Trois machines indépendantes, 60 points** : pour chacune, 10 points d'accès initial et 10 points d'élévation de privilèges.
- **Un ensemble Active Directory de trois machines, 40 points** : 10, 10 et 20. L'apprenant reçoit un nom d'utilisateur et un mot de passe : on part d'une intrusion déjà commencée.
- **Preuves** : `local.txt` (compte ordinaire) et `proof.txt` (root ou administrateur). Leur contenu se dépose dans le panneau de l'examen **avant la fin**, sans retour sur
  sa validité, **et** figure dans une capture avec l'adresse IP de la cible, depuis un shell interactif et l'emplacement d'origine du fichier. Un web shell ne compte pas.
- **Rapport** : un seul PDF, dans une archive `.7z` sans mot de passe, de 200 Mo au plus. Toutes les étapes, commandes et sorties, assez précises pour qu'un lecteur compétent
  reproduise l'attaque. Un exploit non modifié est cité par son adresse ; un exploit modifié est joint, avec les changements expliqués. Documentation insuffisante :
  points réduits ou nuls. Rien ne peut être ajouté après l'envoi.
- **Score** (Scaled Scoring FAQ) : pour tout examen commencé à partir du 1er décembre 2026 à 8 h GMT, les points bruts sont convertis sur une échelle de 100 à 500 ; **400 pour
  réussir, et cela ne veut pas dire 80 %**. Avant cette date, il fallait 70 points sur 100. OffSec conseille de viser tous les objectifs et de toujours rendre le rapport.
- **Plus aucun point bonus** (Exam FAQ).
- **Résultat** : sous 15 jours ouvrés. En cas d'échec, le score est communiqué. Nouvel essai après 4 semaines, puis 8, puis 12 (Retake Policy).
- **24 réinitialisations** de machines, compteur remis à neuf une fois. Un pivot peut être nécessaire (Exam FAQ). Notes personnelles et recherches en ligne permises.
- **Langue** : examen, labs et vidéos en anglais ; les modules écrits du cours se lisent aussi en français (PEN-200 FAQ).
- **Titres** (page de PEN-200) : la réussite donne l'OSCP, sans expiration, et l'OSCP+, valable trois ans. Aucun prérequis formel ; le cours n'est pas obligatoire.

### Outils interdits ou limités
| Règle | Détail (Exam Guide, Exam FAQ, AI Usage Policy) |
|---|---|
| **Interdit** | Usurpation (IP, ARP, DNS, NBNS) ; outils commerciaux (Metasploit Pro, Burp Pro) ; exploitation automatique (sqlmap, sqlninja, `db_autopwn`) ; scanners de masse (Nessus, OpenVAS, Nexpose) ; assistants d'AI et LLM, **rapport compris** ; toute fonction équivalente d'un autre outil |
| **Limité** | Modules Metasploit (auxiliary, exploit, post) et Meterpreter : **une seule machine**, choisie une fois pour toutes, même si l'essai échoue ; `check` compte. Donc jamais de pivot avec Metasploit |
| **Permis partout** | `multi/handler` et `msfvenom`, sans payload Meterpreter hors de la machine choisie |
| **Permis** | Nmap et ses scripts, Nikto, Burp gratuit, DirBuster ; BloodHound (Legacy ou Community), SharpHound, PowerView, Rubeus, Mimikatz, Impacket, evil-winrm, CrackMapExec, PrintSpoofer ; Responder **sans** empoisonnement ni usurpation |

Une faute coûte tous les points de la cible concernée. **Le cours enseigne Nessus et sqlmap, l'examen les interdit** : chaque cours le signale.

### Changements récents, et ce qu'il faut démentir
- **1er décembre 2026** : score converti, fin du seuil de 70. Format, durée, règles et contenu inchangés selon OffSec.
- **Points bonus** : supprimés. L'article de décembre 2021 (`https://www.offsec.com/blog/oscp-exam-structure/`) décrit 10 points bonus et un ensemble AD « tout ou rien » : périmé.
- **Buffer overflow** : l'article de 2021 en réduisait déjà la place. Le guide actuel ne le cite plus ; le programme n'en garde que la théorie et l'adaptation d'un exploit (module J).
- **AWS** : la page du cours l'affiche ; OffSec a annoncé un lab d'énumération (septembre 2024), puis le module *Attacking AWS Cloud Infrastructure* (octobre 2024). Mais ni le
  syllabus PDF, ni le Body of knowledge, ni la liste des tâches ne le citent, et le guide de l'examen ne décrit que des machines. Voir « Points incertains ».

### Ce que demande l'examen
Une **méthode** plus qu'un catalogue de failles : énumérer, noter, tester une hypothèse, abandonner à temps, énumérer de nouveau avec les droits gagnés. OffSec conseille deux à trois
heures par machine indépendante, quatre pour l'ensemble AD, et de vraies pauses (Exam with AD Preparation). Choix pédagogique d'Uptime : chaque mission se joue
**avec le carnet ouvert** ; une réussite sans preuve ni étape notée est une réussite perdue.

## Découpage proposé : 19 cours et un examen blanc pratique
Chaque cours est au format standard d'Uptime (`STANDARD.md`, `tools/CREATION.md`, `tools/PEDAGO.md`) : 12 chapitres, 8 missions. Aucun identifiant existant ne commence par `osc`.

| # | id | xdom | Titre | Modules et tâches couverts | Prérequis | Moteur à copier |
|---|---|---|---|---|---|---|
| 1 | `osccadre` | `rap` | Le mandat, le carnet et la preuve | A ; B (prise de notes) ; C (cycle d'un test) ; 5.2 | `cistest`, `linux` | `cistest` (carnet), plus les règles d'engagement |
| 2 | `oscrecon` | `enum` | Voir ce qui répond : reconnaissance et énumération | C ; 1.1, 1.2 | `netsvc`, `linux`, `osccadre` | `btsdurcir` (`nmap`, hôtes), plus `netsvc` (DNS) |
| 3 | `oscscan` | `enum` | De la version à la faille : scanner, vérifier, chercher | D, I ; 1.3, 1.4 | `vuln`, `oscrecon` | socle d'`oscrecon`, plus la console de scan de `btsdurcir` |
| 4 | `oscweb` | `expl` | L'application web : proxy, API et XSS | E ; 2.1 | `ciscode`, `oscrecon` | socle, plus les pages rendues de `btssql` |
| 5 | `oscfichier` | `expl` | Du fichier au shell : traversal, inclusion, upload, commandes | F ; 2.3, 2.4 | `linux`, `oscweb` | socle, plus le module web d'`oscweb` |
| 6 | `oscsql` | `expl` | L'injection SQL, de l'apostrophe au système | G ; 2.1, 2.3 | `btssql`, `db`, `oscweb` | socle, module web, plus l'interpréteur SQL de `btssql` |
| 7 | `oscexploit` | `expl` | Adapter un exploit public sans se faire piéger | J ; 2.2 | `ciscode`, `oscscan` | socle, plus l'atelier Python de `ciscode` |
| 8 | `oscmdp` | `expl` | Les mots de passe : deviner, casser, réutiliser | L ; 2.3 | `ad`, `pam`, `oscrecon` | socle, plus les empreintes de `pki` |
| 9 | `osclinux` | `priv` | De l'utilisateur à root : Linux | N ; 3.1 à 3.5 | `linux`, `cisautor`, `oscrecon` | socle, plus `linux` (droits, cron, sudo) |
| 10 | `oscwin` | `priv` | De l'utilisateur à SYSTEM : Windows | M ; 3.1 à 3.5 | `winsrv`, `powershell`, `oscrecon` | socle, plus `powershell` et les ACL de `winsrv` |
| 11 | `oscclient` | `expl` | Le poste de l'utilisateur et l'antivirus | H, K ; 2.2, 2.3 | `email`, `edr`, `oscweb`, `oscwin` | socle, module Windows, plus les alertes d'`edr` |
| 12 | `oscpivot` | `ad` | Passer par une machine : redirections et tunnels | O, P ; 4.3 | `linux`, `ngfw`, `oscrecon` | socle, plus les flux de `btsparefeu` |
| 13 | `oscmsf` | `expl` | Metasploit, et une seule cible à l'examen | Q ; 2.4 | `oscexploit`, `oscwin`, `oscpivot` | socle, plus les modules d'`oscexploit` et d'`oscpivot` |
| 14 | `oscadenum` | `ad` | Lire un domaine avec un simple compte | R ; 4.1, 4.2 | `ad`, `powershell`, `oscwin` | socle, module Windows, plus l'annuaire d'`ad` |
| 15 | `oscadauth` | `ad` | Kerberos et NTLM sous attaque | S ; 4.4 | `oscmdp`, `oscadenum` | module AD d'`oscadenum` |
| 16 | `oscadlat` | `ad` | Se déplacer dans le domaine, et le reprendre | T ; 4.3, 4.5 | `siem`, `oscpivot`, `oscadauth` | module AD d'`oscadauth` |
| 17 | `osccloud` | `expl` | Un compte AWS vu par l'attaquant | V | `aws1`, `aws2`, `cicd`, `osccadre` | `aws1` et le pipeline de `cicd` |
| 18 | `oscrapport` | `rap` | Le rapport que l'on peut rejouer | B (rapport technique) ; 5.1, 5.2 | `cistest`, `osccadre`, `oscrecon` | carnet d'`osccadre` |
| 19 | `oscfinal` | `rap` | Tout assembler : du site public au contrôleur de domaine | U ; toutes les tâches | tous les cours `osc*`, sauf `osccloud` | tous les modules du socle |
| 20 | — | — | Examen blanc OSCP (dans l'application) | tout | — | `app/lab.js` et le moteur d'`oscfinal` |

L'ordre du tableau est l'ordre conseillé à l'apprenant : chaque prérequis `osc*` précède le cours qui le cite.

### Pourquoi 19 cours
- **La densité** : environ 197 objectifs, soit 10 à 11 par cours. C'est moins qu'au CISSP, parce qu'ici chaque objectif demande une cible simulée, pas une explication.
- **Un module, un cours**, sauf quand deux modules forment un seul geste : D et I (trouver la faille, trouver l'exploit), H et K (le poste et sa défense), O et P (les tunnels).
  B est partagé : les notes au début, le rapport à la fin.
- **Le poids** : 2 cours pour 12 %, 8 pour 11 %, 2 pour 18 %, 4 pour 26 %, 3 pour 33 %. L'exploitation a beaucoup de cours, car elle contient neuf modules ; l'estimation de préparation
  reste juste : moyenne des cours d'un domaine, puis poids officiels. Conséquence à connaître : `osccadre`, `oscrapport` et `oscfinal` comptent pour un tiers de la jauge.
- **Rattachements qui sont les nôtres** : la liste des références d'OffSec ne rattache ni les mots de passe, ni SQL, ni les postes clients, ni les tunnels à un domaine. Nous mettons les tunnels
  en 4.0, puisque OffSec prévoit un pivot possible dans l'ensemble AD, et les autres en 2.0.
- **Ce qui est séparé** : Linux et Windows (deux systèmes, 18 % à eux deux) ; énumérer un domaine, attaquer son authentification et s'y déplacer (26 %).

### Ce que le parcours a déjà fait, et ce que l'OSCP ajoute
Un cours `osc*` rappelle la base en une phrase, renvoie au cours, puis change de point de vue : **celui qui n'a qu'une adresse IP, et qui devra tout prouver**.

| Cours | Déjà acquis (ne pas refaire) | Ce qui est nouveau |
|---|---|---|
| `osccadre` | `cistest` : règles d'engagement, périmètre, arrêt, divulgation ; `linux` : terminal | cycle d'un test pratique, carnet tenu en direct, capture recevable, journal de terminal, gestion du temps et des impasses, règles de l'examen |
| `oscrecon` | `netsvc` : `dig`, DNS, DHCP ; `btsdurcir` : premiers `nmap` ; `supervision` : SNMP | types de scan et leurs traces, UDP, transfert de zone, SMB, SMTP et SNMP vus de l'extérieur, sources ouvertes, énumérer sans outil installé |
| `oscscan` | `vuln` : CVE, CVSS, scan authentifié, faux positifs | scanner de l'extérieur, NSE, version trompeuse, chercher et **lire** un exploit avant de le lancer, juger une source |
| `oscweb` | `ciscode` : failles dans le code, API ; `cistest` : contrôle d'accès défaillant | la même faille **sans le code** : proxy, répertoires cachés, en-têtes, cookies, API devinée, XSS stocké et réfléchi jusqu'au compte d'administration |
| `oscfichier` | `linux` : arborescence, droits ; `ciscode` : injection de commandes expliquée | traversal et encodages, inclusion locale et distante, wrappers, upload filtré, passer d'une page à un shell interactif |
| `oscsql` | `btssql` : SQL, première injection et requête préparée ; `db` : droits | injections UNION, par erreur et aveugle, différences entre moteurs, exécution de commandes par SQL Server, sqlmap et pourquoi l'examen l'interdit |
| `oscexploit` | `ciscode` : lire et corriger du Python | lire un exploit inconnu, repérer un piège, adapter cible, port et chemin, compilation croisée, principe du dépassement de tampon |
| `oscmdp` | `ad` : NTLM, Kerberos ; `pam` : LAPS, coffres ; `pki` : empreintes | attaque en ligne contre hors ligne, verrouillage de compte, listes et règles, hachage reconnu à sa forme, clé SSH et coffre, passage et relais Net-NTLMv2 |
| `osclinux` | `linux`, `pam`, `cisautor` : droits, sudo, un sudo mal réglé | énumération méthodique, secrets dans l'historique, cron modifiable, SUID, capabilities, règle sudo contournable, faille de noyau en dernier recours |
| `oscwin` | `winsrv` : services, ACL ; `powershell` : objets, journaux | jetons, privilèges et niveaux d'intégrité, historique PowerShell, binaire de service, DLL, chemin sans guillemets, tâche planifiée, privilège d'usurpation |
| `oscclient` | `email` : hameçonnage ; `edr` : détection | préparer un scénario **autorisé**, macros, fichier de bibliothèque et raccourci, moteurs d'antivirus, ce qu'un contournement change et ce qu'il laisse voir |
| `oscpivot` | `linux`, `btsparefeu` : SSH, règles, premier tunnel local | choisir un tunnel d'après les flux permis, SOCKS, tunnel distant et distant dynamique, outils Windows, HTTP et DNS à travers une inspection |
| `oscmsf` | rien d'équivalent (outil refusé par le simulateur de `cistest`) | modules, payloads staged et non staged, sessions, post-exploitation, pivot, scripts de ressources, et la règle de la cible unique |
| `oscadenum` | `ad` : objets, délégations, chemins de contrôle vus du défenseur | la même lecture avec un compte ordinaire, sessions ouvertes, SPN, permissions, partages, collecte puis graphe, choix du chemin le plus court |
| `oscadauth` | `ad`, `ransomware`, `siem` : Kerberoasting et DCSync expliqués et détectés | les exécuter en simulation, AS-REP roasting, password spraying sans verrouiller, silver ticket, identifiants en cache |
| `oscadlat` | `ransomware` : mouvement latéral lu dans les journaux | WMI, WinRM, PsExec, DCOM, pass the hash et overpass the hash comparés par leurs droits et leurs traces, golden ticket, shadow copies, remise en état |
| `osccloud` | `aws1`, `aws2` : IAM, S3, CloudTrail | partir d'une clé trouvée, savoir qui l'on est, énumérer sans alerter, chaîne de livraison trop bavarde, dépendance détournée |
| `oscrapport` | `cistest` : rapport noté par ses lecteurs | cause profonde, étapes reproductibles, preuve par preuve, exploit modifié, synthèse, remise dans les délais |
| `oscfinal` | tous les cours `osc*` | enchaîner sans qu'on dise quelle technique employer |

### Fichiers `story.js` et `labs.js` utiles
À lire par leurs sommaires et `recap`, puis en entier seulement pour la ligne du cours à créer :
- Cadre et rapport : `courses/{cistest,cisincident,vuln}/`
- Réseau et énumération : `courses/{netsvc,btsdurcir,supervision,ngfw,btsparefeu,btsvpn}/`
- Web, code et bases : `courses/{ciscode,btssql,btsweb,db,cisdetect}/`
- Linux : `courses/{linux,btslinux,btssrvlin,pam,cisautor}/`
- Windows et domaine : `courses/{winsrv,powershell,ad,pam,ransomware,btssrvwin}/`
- Ce que voit la défense : `courses/{siem,edr,btsdetect,btsreponse,email}/`
- AWS : `courses/{aws1,aws2,cicd}/`

## Moteurs à construire
État vérifié le 25/12/2026 : treize cours chargés dans Node (chapitres, missions, terminaux, taille de l'état sauvegardé), puis recherche de mots-clés dans `courses/`. Aucun essai au
clavier : un agent confirme avant de s'appuyer dessus. Règle inchangée : on **copie** le moteur dans son dossier, on ne modifie jamais le cours d'origine.

### Ce qui n'existe pas du tout
Aucune trace dans `courses/` : Rubeus, Impacket, SharpHound, AS-REP, Chisel, proxychains, Meterpreter, evil-winrm, SearchSploit, enum4linux, LinPEAS, Shodan, Burp,
privilège SeImpersonate. Les moteurs de `cistest` et de `cisdetect` **refusent exprès** hydra, sqlmap, gobuster, john, hashcat, Metasploit, Mimikatz et CrackMapExec. Aucun moteur actuel ne relie
plusieurs machines Linux et Windows attaquables sur un même réseau : c'est le vrai chantier.

### Un socle commun, et des modules
Une machine d'examen demande une faille web **puis** une élévation de privilèges **sur le même hôte**. Si chaque cours construit son moteur isolé, l'examen blanc est
impossible. D'où une règle nouvelle pour ce chantier :

1. **`oscrecon` construit le socle** : poste d'attaque, réseau, hôtes, services, sessions, preuves, journal. Fichiers `osc-base.js` et suivants, sans aucune donnée du cours.
2. **Le socle est une fabrique** : `G.OSCBASE(NS)` installe le moteur dans l'espace de noms qu'on lui donne et ne garde aucun état global. Deux cours chargés dans la même page ne se gênent pas.
3. **Il est figé à la porte de contrôle**, puis copié **à l'identique** dans chaque cours. Chaque cours ajoute son module : `osc-web.js`, `osc-sql.js`, `osc-lin.js`, `osc-win.js`, `osc-ad.js`…
4. **Une correction du socle ou d'un module passe par l'orchestrateur**, qui la reporte dans toutes les copies ; `cmp` prouve qu'elles sont identiques.
5. **`oscfinal` réunit tous les modules** : son moteur est celui de l'examen blanc.

Contrat du socle, à écrire en tête de `osc-base.js` :

| Élément | Exigence |
|---|---|
| Hôte | système, adresses, fichiers avec droits, comptes, services, processus, tâches, journaux ; Linux ou Windows |
| Session | sur quel hôte, sous quel compte, avec quels privilèges, interactive ou non, par quel chemin réseau. **Tout droit est calculé**, jamais écrit en dur |
| Réseau | un paquet passe ou non selon routes, pare-feu et tunnels ouverts. Un port non joignable se comporte comme tel |
| Preuves | `local.txt` et `proof.txt` tirés d'une graine, lisibles avec les bons droits seulement |
| Journal | chaque commande avec son heure, sa session et sa sortie ; **rejouable** sur un labo neuf avec la même graine et le même résultat |
| Trace | chaque action écrit ce que la défense verrait (journal web, authentification, événement Windows, pare-feu) |
| Création libre | `createLab` accepte n'importe quelle définition ; aucun objectif ne dépend de l'identifiant de la mission |
| Sauvegarde | `snapshot` ne garde que **l'écart** avec l'état de départ : 100 Ko au plus pour trois hôtes. Le moteur de `linux` en fait 237 Ko pour un seul : ne pas reprendre sa méthode |

### Les modules
| Moteur | Construit par | Ce qui existe déjà | Ce qui manque |
|---|---|---|---|
| Carnet de test | `osccadre`, repris par tous | `cistest` : console « Carnet d'essais », règles d'engagement | notes liées aux commandes, capture d'un terminal, chronomètre par cible, panneau de preuves |
| **Socle d'attaque** | `oscrecon` | `btsdurcir` : `nmap` et hôtes ; `netsvc` : `dig` ; `btssuperv` : `snmpwalk` | tout le contrat ci-dessus ; scans TCP, SYN et UDP, NSE, SMB, SMTP, SNMP ; moteur de recherche fictif |
| Base de failles | `oscscan` | `vuln` et `btsdurcir` : scanner, rapport | catalogue d'exploits fictifs, avec sources sûres et douteuses, version corrigée sans changer de numéro |
| **Application web** | `oscweb`, repris par `oscfichier` et `oscsql` | `btssql` : pages et formulaire ; `ciscode` : API | proxy qui intercepte et rejoue, sessions, découverte de répertoires, navigateur d'une victime pour le XSS |
| Système de fichiers exposé | `oscfichier` | `ciscode` : injection expliquée | normalisation des chemins, inclusion, filtres d'upload, shell limité puis interactif |
| Injection SQL | `oscsql` | `btssql` : interpréteur et injection jouée | UNION, erreurs, mesure du temps, dialectes, `xp_cmdshell` (seule l'option est connue de `db`) |
| Atelier d'exploit | `oscexploit` | `ciscode` : code Python réellement exécuté | mémoire dessinée case par case, compilation croisée, exploit à corriger contre un logiciel fictif |
| Mots de passe | `oscmdp` | `pki` : empreintes | vitesse de cassage, listes et règles, verrouillage, relais |
| **Hôte Linux** | `osclinux` | `linux` : droits, cron, systemd ; `cisautor` : `getcap`, sudo | droits effectifs réels (SUID, capabilities, groupes), exploitation d'un script modifiable |
| **Hôte Windows** | `oscwin` | `powershell` : langage et remoting ; `winsrv` : `icacls`, services | jetons, privilèges, intégrité, démarrage d'un service détourné, ordre de recherche des DLL |
| Poste et antivirus | `oscclient` | `edr` : alertes ; `email` : messages | utilisateur simulé qui ouvre ou non, antivirus fictif à trois moteurs (signature, heuristique, comportement) |
| **Tunnels** | `oscpivot` | `btsparefeu` : flux ; `btssrvlin`, `btsvpn` : `ssh -L` | `-R`, `-D`, SOCKS, Socat, Netsh, Plink, tunnels HTTP et DNS, inspection de trafic |
| Console Metasploit | `oscmsf` | rien | recherche, options, sessions, routes, scripts, compteur de cible unique |
| **Domaine attaquable** | `oscadenum`, repris par `oscadauth` et `oscadlat` | `ad` : annuaire, ACL, chemins (48 Ko d'état) | requêtes sous un compte ordinaire, collecte, graphe interrogeable, tickets, empreintes, sessions, DCOM |
| Compte AWS | `osccloud` | `aws1`, `aws2` : console et CLI ; `cicd` : pipeline | clé fuitée, énumération IAM vue de l'attaquant, secret de pipeline, dépendance piégée |
| Rapport rejouable | `oscrapport` | `cistest` : rapport noté | constats structurés, étapes prises dans le journal, **rejeu automatique**, écarts montrés |
| Assemblage | `oscfinal` | les modules ci-dessus | leur réunion, et un réseau complet de cinq ou six hôtes |

Six moteurs sont vraiment lourds : `oscrecon`, `oscweb`, `oscwin`, `oscpivot`, `oscadenum` et `oscfinal`.

### Que simuler vraiment, que simplifier
Pour chaque technique : ce qui la détecte et ce qui la corrige sont enseignés **dans le même chapitre**, et une mission sur deux au moins demande de lire la trace laissée.

| Sujet | Simulé pour de vrai (l'état est calculé) | Simplifié, et dit à l'apprenant | Ce qui la détecte | Ce qui la corrige |
|---|---|---|---|---|
| Énumération | ports, bannières, filtrage, durée d'un scan, réponses SMB, SMTP, SNMP, DNS | paquets non affichés un par un ; NSE limité à une liste | pics de connexions au pare-feu, sonde IDS | fermer, filtrer, retirer les bannières, SNMPv3, interdire les transferts de zone |
| Web et API | requêtes et réponses, cookies, contrôle d'accès, filtre, rendu | petit moteur de pages ; pas de vrai navigateur ni de JavaScript libre | journaux HTTP, WAF, erreurs 4xx en série | contrôle côté serveur, encodage de sortie, CSP, liste d'autorisation des fichiers |
| Injection SQL | la requête construite est réellement interprétée | sous-ensemble de SQL, trois dialectes | erreurs SQL, requêtes inhabituelles, temps de réponse | requêtes préparées, droits minimaux, `xp_cmdshell` désactivé |
| Adapter un exploit | un programme fictif contre un service fictif ; pile dessinée | aucun code machine exécuté, aucun shellcode réel | arrêt du service, rapport de plantage, EDR | mise à jour, ASLR, DEP, compilation durcie |
| Mots de passe | essais, verrouillage, vitesse, résultat selon la liste et l'algorithme | cassage par table préparée, liste de mots fictive de quelques centaines d'entrées | échecs 4625 et 4771, journal SSH, un même secret essayé partout | longueur, MFA, verrouillage raisonné, signature SMB, abandon de NTLM |
| Linux | droits effectifs, SUID, capabilities, cron, sudo, services | noyau : une faille fictive, décrite et non programmée | `auditd`, journal sudo, intégrité des fichiers | droits, chemins absolus, règles sudo étroites, mises à jour |
| Windows | jetons, ACL, services, tâches, historique | quelques privilèges seulement ; outils de compromission réduits à leur effet | événements 4688, 4698, 7045, journal PowerShell 4104 | ACL des services, guillemets, comptes gérés, moindre privilège |
| Poste client | message, ouverture, moteur de protection, session obtenue | **aucune macro fonctionnelle** : le document est décrit, son effet est simulé | passerelle de messagerie, processus enfant d'Office, EDR | macros d'Internet bloquées, règles de réduction de surface, sensibilisation |
| Antivirus | ce que chaque moteur voit d'un fichier **inerte** fictif | injection en mémoire expliquée par un schéma, **sans code** | analyse comportementale, AMSI, télémétrie | EDR, contrôle d'application, journaux centralisés |
| Tunnels | chaque flux suit les routes et les règles, dans les deux sens | débit non modélisé ; un seul format d'encapsulation HTTP et DNS | connexions longues, volume DNS, processus réseau inattendu | filtrage sortant, `AllowTcpForwarding no`, segmentation, DNS interne imposé |
| Metasploit | modules fictifs, options, sessions, routes | une vingtaine de modules, nommés comme fictifs | signatures connues, EDR | corriger la faille ; l'outil n'est pas la cause |
| Énumérer un domaine | annuaire, ACL, sessions, SPN, graphe calculé | petit domaine de 40 à 80 objets, une forêt | requêtes LDAP massives, objets leurres | nettoyer les ACL, limiter les sessions d'administration, tiering |
| Attaquer Kerberos et NTLM | tickets, chiffrement, droits de réplication, empreintes fictives | pas de cryptographie réelle | événements 4768, 4769, 4771, 4662 | AES, comptes de service gérés, préauthentification, droits de réplication retirés |
| Se déplacer | droit demandé par chaque méthode, session obtenue, trace | un comportement par méthode, sans variantes d'outil | 4624, 4648, 5145, 7045, WMI | LAPS, pare-feu entre postes, tiering, Credential Guard ; double renouvellement de `krbtgt` |
| AWS | politiques IAM évaluées, S3, pipeline, CloudTrail | deux comptes, six services | CloudTrail, GuardDuty | clés temporaires, moindre privilège, secrets hors du dépôt, dépendances figées |

Les numéros d'événements sont à vérifier par chaque agent dans la documentation de Microsoft avant publication.

### Ordre de lancement et dépendances
16 Go et 8 cœurs : **6 agents au plus**, relecteurs compris, un seul Chromium à la fois. Les dépendances entre moteurs sont ici **réelles** : une vague attend les modules qu'elle copie.
- **Vague 1** : `oscrecon` (socle), `osccadre` (carnet), `osccloud` (indépendant du socle).
- **Porte de contrôle** : avant la vague 2, un relecteur vérifie le contrat du socle : machine Linux et machine Windows minimales, un tunnel, un rejeu identique, deux copies dans la même
  page, sauvegarde sous 100 Ko. Il joue deux missions d'`oscrecon` à la main. Le socle est alors figé. C'est l'étape la plus importante du chantier.
- **Vague 2** : `oscscan`, `oscweb`, `osclinux`, `oscwin`, `oscpivot`, `oscrapport`.
- **Vague 3** : `oscfichier`, `oscsql`, `oscexploit`, `oscmdp`, `oscadenum` ; plus l'agent d'application, qui généralise `app/lab.js` (voir « L'entraînement final »).
- **Vague 4** : `oscclient`, `oscmsf`, `oscadauth`, relectures en retard.
- **Vague 5** : `oscadlat`, puis `oscfinal`, seul, une fois tous les modules relus.
- **Vague 6** : premier jeu d'examen (trois machines et un ensemble AD), relecture par un agent qui le joue sans la solution, puis ouverture ; second jeu ensuite.

`oscmsf` attend `oscexploit`, `oscwin` et `oscpivot` ; `oscclient` attend `oscweb` et `oscwin` ; `oscadenum` attend `oscwin` ; `oscadauth` attend `oscadenum` et `oscmdp` ; `oscadlat` attend `oscadauth` et `oscpivot`.

## Table de couverture : chaque module, chaque tâche et son cours
Le cours en gras est responsable (il enseigne et évalue en entier, **toutes les unités comprises**) ; les autres mettent en pratique.

| Module | Cours | Module | Cours |
|---|---|---|---|
| A Introduction to CyberSecurity | **`osccadre`** (rappel ; fond dans le parcours) | L Password Attacks | **`oscmdp`**, `oscadauth` |
| B Report Writing, prise de notes | **`osccadre`** | M Windows Privilege Escalation | **`oscwin`** |
| B Report Writing, rapport technique | **`oscrapport`**, `oscfinal` | N Linux Privilege Escalation | **`osclinux`** |
| C Information Gathering, cycle d'un test | **`osccadre`** | O Port Redirection and SSH Tunneling | **`oscpivot`** |
| C Information Gathering, passif et actif | **`oscrecon`** | P Advanced Tunneling | **`oscpivot`** |
| D Vulnerability Scanning | **`oscscan`** | Q The Metasploit Framework | **`oscmsf`** |
| E Introduction to Web Applications | **`oscweb`** | R AD Introduction and Enumeration | **`oscadenum`** |
| F Common Web Application Attacks | **`oscfichier`** | S Attacking AD Authentication | **`oscadauth`** |
| G SQL Injection Attacks | **`oscsql`** | T Lateral Movement in AD | **`oscadlat`** |
| H Client-Side Attacks | **`oscclient`** | U Assembling the Pieces | **`oscfinal`** |
| I Locating Public Exploits | **`oscscan`**, `oscexploit` | V AWS | **`osccloud`** |
| J Fixing Exploits | **`oscexploit`** | Règles de l'examen | **`osccadre`**, `oscmsf` |
| K Antivirus Evasion | **`oscclient`** | | |

| Tâche | Cours | Tâche | Cours |
|---|---|---|---|
| 1.1 | **`oscrecon`** | 3.3 | **`osclinux`** et **`oscwin`** |
| 1.2 | **`oscrecon`** | 3.4 | **`osclinux`** et **`oscwin`** |
| 1.3 | **`oscscan`** | 3.5 | **`osclinux`** et **`oscwin`**, `oscfinal` |
| 1.4 | **`oscscan`**, `oscweb` | 4.1 | **`oscadenum`** |
| 2.1 | **`oscweb`**, `oscsql` | 4.2 | **`oscadenum`**, `oscmdp` |
| 2.2 | **`oscexploit`**, `oscclient` | 4.3 | **`oscadlat`**, `oscpivot` |
| 2.3 | **`oscfichier`**, `oscsql`, `oscmdp`, `oscclient` | 4.4 | **`oscadauth`** |
| 2.4 | **`oscfichier`**, `oscmsf` | 4.5 | **`oscadlat`**, `oscadauth` |
| 3.1 | **`osclinux`** et **`oscwin`** | 5.1 | **`oscrapport`** |
| 3.2 | **`osclinux`** et **`oscwin`** | 5.2 | **`oscrapport`**, `osccadre` |

Les cinq tâches du domaine 3 ont deux responsables, un par système. Toutes les tâches sont remises en jeu dans `oscfinal`.

## L'entraînement final : un examen blanc pratique, avec rapport à rendre
L'examen réel n'a aucun QCM : une banque de questions entraînerait à autre chose. Le lab blanc du CCIE (`app/lab.js`, `tools/certif/LAB.md`) est le bon point de départ.

### Ce que `app/lab.js` permet déjà
- Des sections jouées dans le moteur d'un cours publié, sans coche, ni indice, ni solution (`mission.js`, « mode lab »).
- Plusieurs sections ouvertes ensemble sous **un seul chronomètre**, qui continue si l'on quitte la page ; circulation libre entre elles.
- Une **pause libre** entre deux modules : exactement ce qu'il faut entre l'attaque et le rapport.
- Une évaluation unique à la remise, d'après l'état sauvegardé ou, à défaut, **le journal des commandes rejoué sur un labo neuf** : le rapport rejouable part de là.
- Des points par tâche, un bilan par domaine, un historique de dix tentatives, la correction rejouable, chaque section jouable seule.

### Ce qui manque
| Besoin | État actuel | À faire |
|---|---|---|
| Une deuxième certification | `TID = 'ccie'`, durées, fichiers et textes en dur ; route `#lab-ccie` seule ; `labCard` réservée au CCIE | une description par certification (modules, durées, fichiers, repères, textes), route `#lab-<certification>`. **Historique et adresses du CCIE inchangés** |
| Un module « Rapport » | seulement Design (questions) et DOO (terminal) | un troisième type de module, décrit plus bas |
| Points par section libres | une section = un domaine, et son poids en points | une section = une cible (20, 20, 20, 40) ; chaque objectif porte sa tâche (`pt`), donc son domaine |
| Panneau d'examen | absent | dépôt des preuves sans dire si elles sont justes, objectifs et points, réinitialisation d'une machine (24, compteur remis à neuf une fois) |
| Preuves propres à chaque tentative | `build()` donne toujours le même objet | graine de la tentative (`run.s`) transmise à `build(s)` : les contenus changent, pas la solution |
| Règles de l'examen | absentes | outils interdits refusés avec la raison ; compteur Metasploit partagé entre les sections |
| Place | 1,5 Mo au plus par compte (`server/uptime_api.py`) ; 100 Ko par section dans le lab CCIE | quatre sections de 100 Ko au plus, captures en texte, brouillon de rapport de 60 Ko au plus |
| Validateur | `check-lab.js` ne connaît que le CCIE | une description par certification ; joue la solution, dépose les preuves, rend un rapport modèle et vérifie qu'il est rejouable |
| Durée affichée | « 1425 min », et une carte « Examen blanc : bientôt » avec un texte de QCM | heures au-delà de 300 minutes, carte propre à l'OSCP : **à faire en même temps que l'ajout au catalogue** |

### Forme proposée : 4 heures d'attaque, 1 h 30 de rapport
L'application annonce « format Uptime, bien plus court que l'examen », jamais une copie de l'épreuve. Six fois plus court pour l'attaque : une vraie nuit de recherche ne tient pas dans un navigateur.

1. **Module Attaque, 4 heures, 100 points bruts**, comme l'examen. Une lettre de mission et des règles d'engagement ouvrent l'épreuve.
   - **Trois machines indépendantes** (45 minutes chacune si on les joue seules) : 10 points d'accès, 10 points d'élévation. Au moins une Linux et une Windows, trois voies d'entrée différentes.
   - **Un ensemble Active Directory de trois machines** (1 h 45 seul), avec un compte fourni : 10, 10 et 20 points. Au moins un jeu sur deux demande un pivot.
   - Une fausse piste crédible par machine, jamais deux. Une machine se résout par la méthode, pas par une astuce.
2. **Pause libre**, 24 heures au plus, comme la fenêtre d'envoi réelle. Au-delà, l'épreuve est notée sans rapport.
3. **Module Rapport, 1 h 30.** L'apprenant n'a plus accès aux machines, seulement à son carnet, à son journal et à ses captures. Un constat par faille :
   - **les étapes**, choisies et ordonnées dans son journal, avec une phrase pour chacune ;
   - **la cause profonde**, la gravité et l'effet pour Aurora, choisis et justifiés ;
   - **la correction**, et le moyen de vérifier qu'elle tient ;
   - **les captures**, dont celles de `local.txt` et `proof.txt` avec l'adresse de la cible ;
   - une synthèse d'une page pour Gérard Blanc et Karim Haddad.
4. **Correction du rapport, sans AI ni serveur** :
   - **le rejeu** : le programme joue les étapes du rapport, et elles seules, sur un labo neuf. Si elles mènent à la preuve, le constat est reproductible ; sinon, il montre **la première étape qui échoue** ;
   - la cause, la correction et la preuve sont comparées à l'état du labo ;
   - la synthèse et les phrases libres ne sont **pas notées** : un rapport modèle et une liste de contrôle permettent de se relire. Le dire franchement.
5. **Bilan**, en deux colonnes : **points obtenus au clavier** et **points documentés**. Seuls les seconds comptent, comme à l'examen : l'écart entre les deux est la leçon. Un point demande
   l'accès obtenu, la preuve déposée à temps, la capture recevable **et** des étapes rejouables. Puis le détail par domaine, le cours à revoir, la solution rejouable et ce que la défense a vu.
6. **Repère maison** : 80 points documentés sur 100, présenté comme le nôtre. **Ne jamais afficher de score sur 500, ni « réussi » ou « échoué », ni un seuil de 70 points** : la conversion
   d'OffSec n'est pas publiée.
7. **Volume** : un premier jeu relu et joué, puis un second. Une machine ou l'ensemble AD se lance aussi seul, avec un court rapport (15 minutes par machine).

**Fichiers** : `certif/oscp/ind-<a|b|c>-<n>.js` (20 points chacun), `certif/oscp/ad-<n>.js` (40 points), `certif/oscp/rap-<n>.js` (rapport modèle, causes et corrections admises). Tous emploient
`engine: 'oscfinal'`. Contrat des auteurs à écrire dans `tools/certif/LAB.md`, dans une partie OSCP, par l'agent d'application.

**Écarté** : une banque de QCM ; une épreuve de 24 heures ; la notation du texte libre par une AI (l'application n'a pas de serveur pour cela, et l'examen interdit ces outils) ; un verdict
imitant le score d'OffSec.

## Dans l'application
La section « Certifications » et la page `#cert-oscp` s'affichent sans page nouvelle, avec les deux retouches signalées plus haut (durée, carte de l'examen). Lignes à ajouter à `catalog.js`.
Ne **pas** déclarer `oscp` dans `BANKS` (`app/exam.js`).

Dans `tracks`, après `cissp` et avant `sisr` :

```js
    { id: 'oscp', name: 'OSCP', exam: 'PEN-200', vendor: 'OffSec', version: 'décembre 2026', minutes: 1425, hue: 84,
      desc: 'Tester la sécurité d\'un réseau comme un attaquant autorisé : énumérer, exploiter, élever ses privilèges, traverser un domaine Active Directory, puis le prouver dans un rapport. Examen pratique de 23 h 45, en anglais, suivi de 24 heures pour rendre le rapport.',
      note: 'Préparation indépendante, écrite à partir des informations publiques d\'OffSec. Uptime n\'est pas affilié à OffSec. Toutes les cibles sont fictives et simulées dans ton navigateur : n\'emploie jamais ces techniques sans autorisation écrite. Un simulateur ne remplace pas la pratique sur de vraies machines de labo.',
      needs: ['netsvc', 'linux', 'winsrv', 'powershell', 'db', 'ad', 'pam', 'pki', 'ngfw', 'vuln', 'edr', 'siem', 'email', 'aws1', 'aws2', 'cicd', 'btssql', 'cistest', 'ciscode', 'cisautor'],
      domains: [
        { id: 'enum', n: '1.0', name: 'Identifying Vulnerabilities', weight: 12 },
        { id: 'expl', n: '2.0', name: 'Exploiting Systems', weight: 11 },
        { id: 'priv', n: '3.0', name: 'Escalating Privileges', weight: 18 },
        { id: 'ad', n: '4.0', name: 'Active Directory', weight: 26 },
        { id: 'rap', n: '5.0', name: 'Documenting Findings', weight: 33 },
      ] },
```

Dans `courses`, après le dernier cours `cis*` :

```js
    // ---- Certification OSCP, cours PEN-200 (track 'oscp'), dans l'ordre conseillé (tools/certif/OSCP.md)
    { id: 'osccadre', dom: 'securite', track: 'oscp', xdom: 'rap', title: 'Le mandat, le carnet et la preuve', sub: 'Cycle d\'un test, périmètre, notes, captures recevables, temps et règles de l\'examen.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'oscrecon', dom: 'securite', track: 'oscp', xdom: 'enum', title: 'Voir ce qui répond : reconnaissance et énumération', sub: 'Sources ouvertes, Nmap, DNS, SMB, SMTP et SNMP.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'oscscan', dom: 'securite', track: 'oscp', xdom: 'enum', title: 'De la version à la faille : scanner, vérifier, chercher', sub: 'Nessus, scripts NSE, faux positifs, bases d\'exploits et lecture avant exécution.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'oscweb', dom: 'securite', track: 'oscp', xdom: 'expl', title: 'L\'application web : proxy, API et XSS', sub: 'Proxy, répertoires cachés, en-têtes, cookies, API et cross-site scripting.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'oscfichier', dom: 'securite', track: 'oscp', xdom: 'expl', title: 'Du fichier au shell : traversal, inclusion, upload, commandes', sub: 'Directory traversal, file inclusion, file upload, command injection et shell interactif.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'oscsql', dom: 'securite', track: 'oscp', xdom: 'expl', title: 'L\'injection SQL, de l\'apostrophe au système', sub: 'UNION, erreurs, injection aveugle, exécution de commandes et requêtes préparées.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'oscexploit', dom: 'securite', track: 'oscp', xdom: 'expl', title: 'Adapter un exploit public sans se faire piéger', sub: 'Lire, corriger et compiler un exploit, principe du dépassement de tampon, exploits web.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'oscmdp', dom: 'securite', track: 'oscp', xdom: 'expl', title: 'Les mots de passe : deviner, casser, réutiliser', sub: 'Services réseau, formulaires, listes et règles, NTLM, Net-NTLMv2 et clés SSH.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'osclinux', dom: 'systemes', track: 'oscp', xdom: 'priv', title: 'De l\'utilisateur à root : Linux', sub: 'Secrets exposés, cron, permissions, SUID, capabilities, sudo et noyau.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'oscwin', dom: 'systemes', track: 'oscp', xdom: 'priv', title: 'De l\'utilisateur à SYSTEM : Windows', sub: 'Jetons, privilèges, services, DLL, tâches planifiées et traces PowerShell.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'oscclient', dom: 'securite', track: 'oscp', xdom: 'expl', title: 'Le poste de l\'utilisateur et l\'antivirus', sub: 'Macros, fichiers de bibliothèque, raccourcis, moteurs de détection et leurs limites.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'oscpivot', dom: 'reseau', track: 'oscp', xdom: 'ad', title: 'Passer par une machine : redirections et tunnels', sub: 'Socat, tunnels SSH, SOCKS, Plink, Netsh, HTTP et DNS.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'oscmsf', dom: 'securite', track: 'oscp', xdom: 'expl', title: 'Metasploit, et une seule cible à l\'examen', sub: 'Modules, payloads, sessions, post-exploitation, pivot et scripts de ressources.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'oscadenum', dom: 'identite', track: 'oscp', xdom: 'ad', title: 'Lire un domaine avec un simple compte', sub: 'PowerShell, PowerView, sessions, SPN, permissions, partages et BloodHound.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'oscadauth', dom: 'identite', track: 'oscp', xdom: 'ad', title: 'Kerberos et NTLM sous attaque', sub: 'Password spraying, AS-REP roasting, Kerberoasting, silver ticket et DCSync.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'oscadlat', dom: 'identite', track: 'oscp', xdom: 'ad', title: 'Se déplacer dans le domaine, et le reprendre', sub: 'WMI, WinRM, PsExec, pass the hash, DCOM, golden ticket et shadow copies.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'osccloud', dom: 'cloud', track: 'oscp', xdom: 'expl', title: 'Un compte AWS vu par l\'attaquant', sub: 'Clé trouvée, énumération IAM, secrets de pipeline, dépendances et CloudTrail.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'oscrapport', dom: 'securite', track: 'oscp', xdom: 'rap', title: 'Le rapport que l\'on peut rejouer', sub: 'Cause profonde, étapes reproductibles, preuves, recommandations et synthèse.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
    { id: 'oscfinal', dom: 'securite', track: 'oscp', xdom: 'rap', title: 'Tout assembler : du site public au contrôleur de domaine', sub: 'Un test complet, de la lettre de mission au rapport, sans indication de technique.', status: 'soon', files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
```

`exam: 'PEN-200'` donne « OSCP PEN-200 » dans le fil d'Ariane et « Examen PEN-200 » sur la page : l'application colle le nom et le premier mot de `exam`. Les cours auront plus de sept fichiers
(socle et modules) : la liste `files` est corrigée à la publication, par `accept.sh`.

## Règles propres à ce chantier
**Indépendance et contenu d'OffSec**
- **Uptime n'est pas affilié à OffSec.** La mention figure sur la page de la certification et dans le prologue de chaque cours. Ne pas présenter le parcours comme une formation officielle.
- **Rien n'est recopié du cours PEN-200** : ni texte, ni exercice, ni nom de machine, ni enchaînement d'une démonstration. Du programme public, on ne prend que les intitulés et la portée.
- **Aucune machine d'examen, de lab officiel ou de Proving Grounds n'est décrite**, même de mémoire, même modifiée. Ne pas ouvrir de site de solutions, de « dumps » ou de *write-ups*, y
  compris pour vérifier ; écarter aussi les récits de candidats. Les conditions d'OffSec (`https://www.offsec.com/legal//`, parcourues par mots-clés) classent les solutions de ses labs comme confidentielles.
- **Marques** : OffSec, OSCP, PEN-200 et Kali sont des marques ; les écrire quand c'est nécessaire, sans logo ni habillage. Le poste simulé s'appelle `poste-attaque`, pas Kali.
- Toute affirmation sur l'examen qui ne vient pas d'OffSec est signalée comme telle. Le guide de l'examen prime sur toute autre page. Relire le guide avant de publier `osccadre` et l'examen blanc.

**Cadre légal et cibles**
- **Tout se passe dans un test autorisé** : lettre de mission signée par quelqu'un qui en a le pouvoir, périmètre, exclusions, dates, règles d'engagement, contact d'arrêt, rapport. Chaque mission rappelle
  son périmètre, et **en sortir fait échouer la mission**, même si la technique marche. Un tiers, comme Ondalis ou AWS, doit avoir donné son accord ou être exclu.
- **Cibles fictives seulement**, dans l'univers d'Aurora, simulées dans le navigateur. Aucune commande ne sort du simulateur, aucune requête réseau n'est émise.
- **Adresses et noms** : IPv4 de documentation (RFC 5737 : `192.0.2.0/24`, `198.51.100.0/24`, `203.0.113.0/24`), IPv6 `2001:db8::/32`, domaines en `.example`. **Ni adresse réelle, ni `10.10.0.0/16`, ni
  `aurora-sport.fr`** : c'est une exception assumée à `UNIVERS.md`, expliquée par le récit (voir le brief). Compte AWS d'exemple `123456789012`.
- Chaque cours commence par un rappel court : ces gestes sans autorisation sont un délit (en France, articles 323-1 et suivants du Code pénal). L'agent vérifie le texte en vigueur ; ce n'est pas un conseil juridique.

**Niveau technique**
- **Enseigner ce que le programme exige, pas davantage.** Une technique absente de la table des modules n'entre pas dans un cours, sauf pour dire qu'elle existe.
- **Chaque technique vient avec ce qui la détecte et ce qui la corrige**, dans le même chapitre. Une attaque sans sa correction n'est pas publiable.
- **Aucun code d'exploitation prêt à l'emploi contre un logiciel réel.** Les logiciels vulnérables, leurs failles et leurs identifiants sont inventés (`AUR-2027-014`, jamais un numéro CVE inventé). Une faille
  réelle peut être citée pour son histoire, sans son code. Les outils réels apparaissent avec leur syntaxe publique, et ne font d'effet que dans le simulateur.
- **Jamais de code malveillant fonctionnel**, même « pour l'exemple » : ni macro active, ni injection en mémoire, ni shellcode, ni programme de contournement d'antivirus. On montre le mécanisme par un schéma,
  l'effet par l'état du labo, et la trace par les journaux. Les fichiers simulés sont inertes et le disent.
- **Persistance et discrétion** : enseignées pour les reconnaître et les retirer. Toute mission qui en pose une se termine par la remise en état, vérifiée par un objectif.
- **Pas de données personnelles réalistes** : une preuve est un fichier témoin, jamais une base de clients. Copier plus que nécessaire est une faute signalée.
- **Outils interdits à l'examen** (Nessus, sqlmap, assistants d'AI) : enseignés si le programme les cite, avec l'étiquette « interdit à l'examen », et jamais seule voie d'une mission.

## Brief des agents créateurs d'un cours de certification OSCP
Tu crées UN cours du tableau « Découpage » dans `courses/<id>/`. Suis `tools/CREATION.md` en entier (règles absolues, exigences, finition,
validation `sh tools/level.sh <id>`, forme de la réponse), puis `tools/PEDAGO.md` (chaque notion apprise avant d'être demandée).
S'y ajoutent les règles suivantes, qui priment en cas de conflit, et **toutes** les « Règles propres à ce chantier ».
- **Périmètre** : exactement les modules et les tâches de ta ligne, avec **toutes** les unités de la table des modules. La table de couverture dit qui est responsable. Ne déborde pas et ne refais rien de la colonne
  « Déjà acquis ».
- **Niveau** : l'apprenant a fait le parcours d'infrastructure et les cours de ta colonne « Prérequis ». Lis leur `story.js` et leur `labs.js`. Un rappel tient en une phrase et un lien. Un cours `osc*` cité mais pas
  encore publié : lis sa ligne ici, et ne suppose rien de plus.
- **Méthode avant outil.** Chaque chapitre suit la même boucle : *que sait-on ? quelle hypothèse ? quel essai le moins coûteux ? qu'a-t-on appris ?* La question centrale n'est pas « quelle commande ? », mais « **que faire
  maintenant, et comment le prouver ?** ». Toute technique est d'abord faite à la main ; l'outil qui l'automatise vient ensuite.
- **Un chapitre « côté défense »**, avant la révision : les traces laissées par les missions du cours, ce qui les aurait révélées, la correction et la preuve qu'elle tient.
- **Un moment « impasse »** au moins : une piste crédible qui ne mène nulle part, et les signes qui disent de l'abandonner.
- **Les 8 missions** :
  - au moins 6 entièrement au terminal ; `osccadre` et `oscrapport` peuvent descendre à 4, les autres en console ;
  - au moins 2 enquêtes sans indication de technique : le brief donne une adresse et un objectif, rien d'autre ;
  - au moins 2 missions où l'on **corrige** la faille exploitée, puis où l'attaque rejouée échoue sans casser le service ;
  - au moins 1 mission où il faut **s'arrêter** ou renoncer : périmètre, service fragile, trace d'un vrai intrus, exploit douteux ;
  - la mission 8 dure 45 à 60 minutes et a la forme d'une machine d'examen : accès, élévation, preuves, court rapport. Pour `osccadre`, `oscscan`, `oscmdp`, `oscpivot` et `osccloud`, adapte-la à ton sujet et dis comment.
- **Objectifs** : ils vérifient l'état (session obtenue et sous quel compte, fichier lu avec le bon droit, flux ouvert, faille corrigée), jamais la frappe. Toute voie qui respecte le mandat est acceptée. Un objectif au moins par
  mission vérifie que le périmètre est respecté et que rien n'est cassé ; un autre, que la preuve et l'étape sont au carnet. À part celui-là, aucun n'est vrai au départ. Les indices ne nomment pas la faille avant le dernier.
- **Résistance aux contournements** : une preuve devinée, copiée d'une autre partie ou lue sans le bon droit est refusée. Essaie à la main au moins deux contournements par mission et raconte-les dans ta réponse. Pour une
  mission en console, mesure aussi au moins 200 parties de gestes au hasard : zéro réussite.
- **Pas de QCM déguisé** : chaque proposition fausse est défendable, de longueur comparable à la bonne, et écartée par une ligne précise d'une sortie ou une règle déjà enseignée. La bonne n'est ni la plus longue ni la seule nuancée.
- **Simulateur** : pars du socle et des modules de ta ligne, copiés **à l'identique** ; n'y change rien. S'il manque une fonction, ajoute-la dans ton module, et signale dans ta réponse ce qui devrait remonter dans le socle. Si ta ligne dit que tu
  **construis** le socle ou un module, le contrat de « Un socle commun, et des modules » est ton premier livrable, documenté en tête de fichier. Espaces de noms et classes CSS propres à ton cours.
- **Sorties réelles** : format fidèle à l'outil (documentation, page de manuel, dépôt public de l'outil), erreurs comprises. Une commande ou une option réelle mais non simulée répond clairement qu'elle ne l'est pas. Une
  commande dangereuse hors mandat (`rm -rf`, saturation, chiffrement) est refusée avec la raison.
- **Moteur réutilisable par l'examen blanc** : `createLab` accepte n'importe quelle définition ; `snapshot` et `restore` rendent tout l'état, en 100 Ko au plus ; le journal rejoué donne le même résultat ; rien ne dépend de l'identifiant de la mission.
- **Règles de l'examen** : signale à chaque outil s'il est permis, limité ou interdit, d'après la table de ce plan. Ne donne jamais 70 points comme seuil et ne convertis pas 400 sur 500 en pourcentage.
- **Questions** : chaque chapitre finit par des questions originales de niveau examen, à quatre propositions : une sortie à lire, une décision à prendre, la suite d'un échec. L'explication dit pourquoi chaque autre choix coûterait du temps
  ou la preuve. Le dernier chapitre balaie tout le cours et contient un jeu d'association anglais-français des termes.
- `recap` de chaque chapitre : nomme le module officiel et les tâches couvertes. Les lettres et les numéros 1.1 à 5.2 de ce plan sont internes : ne les affiche pas comme officiels.
- **Langue** : français ; termes du programme, commandes et sorties en anglais, expliqués à la première apparition.
- **Univers** : Aurora, selon `tools/bts/UNIVERS.md` (a), (b) et (c) pour l'entreprise et les personnes. Récit d'**octobre à décembre 2027**, après les cours `cis*`, sans rejouer un incident déjà raconté.
  - L'apprenant est l'administrateur d'Aurora, **détaché trois mois** auprès du cabinet Trame Sûreté (créé par `cistest`), sous la direction de Solène Arbogast, avec Idriss Koné. C'est elle qui signe les rapports : un administrateur
    ne peut pas être seul à tester son propre réseau.
  - Le mandat est signé par Gérard Blanc ; Karim Haddad est le contact d'arrêt. Les cibles sont une **réplique isolée** du réseau d'Aurora, montée pour le test, d'où des adresses et des noms différents de ceux de `UNIVERS.md` :
    poste d'attaque en `198.51.100.0/24`, zone exposée en `203.0.113.0/24`, réseaux internes en sous-réseaux de `192.0.2.0/24`, domaine `replique.aurora.example`.
  - Un personnage nouveau prend un nom absent de `UNIVERS.md`, du brief de `CISSP.md` et de la section CISSP de `SUIVI.md`. Donne dans ta réponse les noms que tu crées.
- **Taille** : aucun fichier de plus de 200 Ko. Découpe en `sim-<partie>.js`, `engine-<partie>.js` ou `osc-<module>.js`, et donne la liste `files` exacte, dans l'ordre, dans ta réponse finale. Ne touche pas à `catalog.js`.
- **Exactitude avant tout** : sources primaires et publiques (documentation des outils, Microsoft, pages de manuel, RFC, OWASP, MITRE ATT&CK, NIST, ANSSI, AWS). En cas de doute, vérifie plutôt que d'affirmer ; signale dans ta réponse
  finale ce qui reste incertain.
- **Interdits** : écris seulement dans `courses/<id>/` (fichiers temporaires dans un dossier `mktemp -d`, supprimé à la fin). Aucun commit, aucun push, aucun `git stash`. Jamais de `sudo`. **Aucun outil d'attaque n'est installé ni lancé sur la
  machine**, même contre elle-même : les commandes du cours n'existent que dans son simulateur. Aucun téléchargement d'exploit. Jamais de `pkill` sans filtre précis : ne ferme que ton propre Chromium. Ne démarre aucun sous-agent.

### Message de lancement, à copier
« Dépôt : /home/matteo/.t3/projects/uptime-main (branche main). Ne touche pas à /home/matteo/.t3/projects/uptime. Réponds en français. Machine
partagée : un seul Chromium à la fois, ferme-le toujours (pour attendre qu'un autre se termine : `pgrep chrome-headless`, sans `-f`), pas de tests
lancés en parallèle. Crée le cours de certification `<id>` (« <titre> », programme OSCP <modules et tâches>) dans `courses/<id>/`. C'est un cours de test d'intrusion **autorisé**, sur des cibles
fictives simulées dans le navigateur : applique à la lettre les « Règles propres à ce chantier ». Lis en entier `tools/certif/OSCP.md` (examen, ta ligne du découpage, « Ce que l'OSCP ajoute », « Moteurs à construire » avec le contrat
du socle, règles, « Brief des agents créateurs »), puis `tools/CREATION.md` et tout ce qu'il demande de lire, `tools/PEDAGO.md`, et `tools/bts/UNIVERS.md` (a) à (c). Modules à copier à l'identique : <fichiers et cours
d'origine, ou « aucun, tu construis le socle »>. Le cours est déjà déclaré dans `catalog.js` (status 'soon', 7 fichiers standard) : n'y touche pas ; donne la liste `files` exacte dans ta réponse finale. Écris uniquement dans
`courses/<id>/`. Aucun commit, aucun push, aucun `git stash`, jamais de `sudo`, jamais de `pkill` sans filtre ; aucun outil d'attaque installé ou lancé sur la machine, les commandes du cours n'existent que dans son simulateur. Chromium :
`/home/matteo/outils/layout-shift/node_modules/playwright-core`. Réponse finale au format de `tools/CREATION.md` (≤ 15 lignes) plus les contournements essayés, les noms créés, ce qui devrait remonter dans le socle, et les points incertains avec
leurs sources. »

Relecture : `tools/certif/REVUE-COURS.md` appliqué à ce plan, avec quatre questions de plus : « peut-on obtenir la preuve sans l'attaque ? », « chaque technique a-t-elle sa détection et sa correction ? », « un extrait du cours serait-il
utilisable tel quel contre un vrai système ? » et « les copies du socle sont-elles identiques ? ».

## Points incertains et choix à confirmer
**À confirmer par Matteo**
1. **Garder AWS ?** La page du cours l'annonce, les documents de l'examen ne le citent pas. En attendant : `osccloud` est au plan, présenté comme « au cours, non cité pour l'examen », absent de l'examen blanc et des prérequis d'`oscfinal`.
   Le retirer ne coûte rien aux autres cours et ramène le parcours à 18.
2. **Socle commun copié, ou fichiers partagés ?** Le plan garde la règle du dépôt (chaque cours est autonome) au prix de copies à tenir identiques. Un dossier partagé serait plus propre, mais demande de vérifier le chargeur, `accept.sh`, les
   validateurs et la règle « aucun cours ne dépend d'un autre ». À trancher **avant la vague 1**.
3. **Durée de l'examen blanc** : 4 heures et 1 h 30. Plus long serait plus fidèle, mais rarement terminé.
4. **Limite de ce qui est montré** : le plan refuse tout code réel pour les postes clients, l'antivirus et la corruption de mémoire. Le candidat devra donc pratiquer ces gestes dans un vrai labo ; on le lui dit.

**Tranché par l'orchestrateur le 25/12/2026, en l'absence de réponse (réversible, à confirmer par Matteo)**
- Point 1 : `osccloud` reste au plan, mais passe **en dernier**, après `oscfinal` et le premier jeu d'examen : AWS n'est cité dans aucun document d'examen lu. Le retirer plus tard ne coûte rien.
- Point 2 : **socle copié à l'identique** dans chaque cours (règle du dépôt : un cours ne dépend d'aucun autre) ; l'orchestrateur reporte les corrections et `cmp` prouve l'identité.
- Point 3 : examen blanc de 4 heures d'attaque et 1 h 30 de rapport.
- Point 4 : aucun code réel pour les postes clients, l'antivirus et la corruption de mémoire ; le cours dit à l'apprenant de pratiquer en labo.
- Vague 1 réduite à `oscrecon` et `osccadre`.

**Non lu à la source, ou lu en partie**
- Le contenu payant de PEN-200 : jamais consulté, et à ne pas consulter. Les unités viennent du Body of knowledge, public ; sa dernière ligne (*Gaining Access to the Domain Controller*) y reprend par erreur les objectifs du module H.
- **AWS** : contenu connu par deux phrases d'annonces et la page du cours. Les objectifs d'`osccloud` sont donc **les nôtres**.
- Les pages « Myths vs. Facts » et le webinaire sur le score, l'Academic Policy (seulement un renvoi trouvé), les modèles de rapport Word et LibreOffice : non lus. Conditions générales : parcourues par mots-clés. Plans de 12 et 24 semaines : le second, en partie.
- **Langue du rapport** : l'examen est en anglais ; aucune phrase lue ne dit explicitement dans quelle langue écrire le rapport. Ne rien affirmer ; conseiller l'anglais.
- **Date de naissance de l'OSCP+** et du départ avec un compte fourni : souvent données pour fin 2024, non retrouvées sur une page officielle lue ici. Ne pas citer de date.
- **Poids des domaines** : présents dans deux articles, absents du guide de l'examen. Leur lien avec les points n'est pas expliqué.

**À vérifier pendant le chantier**
- **Le guide de l'examen change souvent** : le relire avant de publier `osccadre`, `oscmsf` et l'examen blanc.
- **État des moteurs** : cours chargés et mots-clés cherchés, aucun essai au clavier. Taille de 100 Ko pour trois hôtes : objectif, pas mesure.
- **Contenu technique** de la table « Que simuler vraiment » (événements, protections) : de mémoire, à vérifier par chaque agent.
- **Teinte 84** de la carte : à regarder en clair et en sombre.

**Choix pris, réversibles**
1. **19 cours.** Version plus courte possible à 15 : retirer `osccloud`, fusionner `oscmsf` et `oscexploit`, `osccadre` et `oscrapport`, `oscfichier` et `oscsql`. Déconseillé pour les deux dernières fusions : le rapport pèse un tiers, et les moteurs web sont lourds.
2. **Domaines et poids officiels** pour la jauge, avec nos numéros de tâches ; tunnels en 4.0, mots de passe, SQL et postes clients en 2.0.
3. **Examen blanc pratique** en deux temps, points bruts de l'examen, repère maison de 80 points documentés, aucun score sur 500.
4. **Rapport noté par rejeu**, sans AI ; le texte libre se relit avec un modèle.
5. **Entraînement en français**, termes et sorties en anglais. Un rapport en anglais serait un autre chantier.
6. **Prérequis** : le parcours d'infrastructure, plus `cistest`, `ciscode`, `cisautor` et `btssql`. Rien n'est bloqué dans l'application.
7. **Récit d'octobre à décembre 2027**, administrateur détaché chez Trame Sûreté, sur une réplique isolée.
8. **Préfixe `osc`**, sans collision dans le catalogue.

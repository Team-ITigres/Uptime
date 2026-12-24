# L'univers du parcours BTS SIO SISR : le canon

Référence unique pour les 39 cours `courses/bts*/`. Un cours qui contredit ce fichier a tort. Relevé et arbitré le 24/12/2026.

Règle d'arbitrage : la version la plus fréquente dans les cours BTS, départagée par les cours d'infrastructure
(`itil`, `itam`, `budget`, `lead`, `risk`), où ces personnages sont nés. Les 23 cours de première année sont alignés,
ainsi que quinze cours de deuxième année (24/12/2026) : voir (f) pour les corrections, les exceptions et les écarts d'adresses.

## (a) Aurora et Ondalis

| Fait | Version retenue |
|---|---|
| Nom | **Aurora**. Nom d'usage du club et du site : **Aurora Sport**. Dans un récit : « Aurora », « le club », « l'entreprise » |
| Forme | **SAS** au capital de 250 000 €, RCS Paris 900 000 017 (fictif). Jamais une association. `itam` lui connaît une Fondation Aurora, entité distincte |
| Activité | Club de sport professionnel : billetterie, boutique (magasin et vente en ligne), stade, stages et école de sport |
| Taille | Environ **400 personnes**. Donc un CSE, un règlement intérieur, un registre des traitements complet |
| Siège | 12 avenue du Stade, 75000 Paris (adresse fictive) |
| Sites | **Siège**, **boutique**, **stade** (8 000 places, avec la billetterie et l'atelier). Septembre 2026 : une boutique éphémère en ville. Deuxième année : l'Académie (à 4 km du siège), le dépôt de Lyon, l'antenne d'Annecy, un gymnase |
| Direction | **Gérard Blanc**, président de la SAS et directeur général. Il signe et il est directeur de la publication |
| Internet | `aurora-sport.fr` et ses sous-domaines. Messagerie : `prenom.nom@aurora-sport.fr` |
| Annuaire | Domaine Active Directory `aurora.local` |
| Hébergement du site | Septembre 2026 : `www` est servi par `WEB01`, dans la DMZ du siège (203.0.113.10). À partir de janvier 2027 : **hébergé par Ondalis**. C'est Ondalis que citent les mentions légales |
| Secteur public | Aurora est privée : pas de Code de la commande publique |

| Fait | Version retenue |
|---|---|
| Nom et forme | **Ondalis SAS**, 8 rue des Câbles, 69000 Lyon, 04 65 71 20 00 (fictif) |
| Rôle | Prestataire informatique : liaison Internet, infogérance, hébergement du site, matériel, logiciels de caisse (Comptoir) et de facturation (Factura) |
| Personnes | **Paul Lenoir**, président. **Mélanie Faure**, directrice de compte. Les techniciens n'ont pas de nom |
| Domaine | `ondalis.example`. `btsusages` emploie `ondalis.fr` : toléré, à ne pas reprendre |

## (b) Les personnes

### Service informatique
| Personne | Poste | Compte |
|---|---|---|
| L'apprenant | Alternance BTS SIO SISR. Jamais nommé, sauf « Camille Arnaud », double d'exercice de `btsveille` | `alternant`, admin `adm-alt01` |
| **Léa Martin** | Technicienne, centre de services. Tutrice de l'apprenant | `lea.martin` |
| **Hugo Bernard** | Technicien, centre de services | `hugo.bernard` |
| **Quentin Lemaire** | Administrateur systèmes et réseaux | `quentin.lemaire`, admin `adm-ql01` |
| **Sofiane Benali** | Administrateur systèmes et réseaux | `sofiane.benali`, admin `adm-sb01` |
| **Karim Haddad** | Directeur des systèmes d'information (DSI) | `karim.haddad` |

Passés par le service : **Salma**, alternante de l'année d'avant (`btsprog`) ; **Bruno**, stagiaire parti début novembre
2026 (`btslinux`, `btssauve`) ; **Enzo**, stagiaire parti le 25 mars 2027 (`btsvirtu`, `btsscript`).

### Les autres services
| Personne | Poste | Service |
|---|---|---|
| **Gérard Blanc** | Président et directeur général | Direction |
| **Claire Dubois** | Directrice administrative et financière (DAF) | Finance et comptabilité |
| **Marc Olive** | Comptable | Comptabilité |
| **Maud Perrin** | Comptable, arrivée le 8 février 2027 | Comptabilité |
| **Nadia** (sans nom de famille) | Comptable, prépare la paie | Comptabilité |
| **Amandine Brun** | Directrice des ressources humaines | RH |
| **Julie Garnier** | Gestionnaire RH | RH |
| **Samir Kaci** | Formateur billetterie | RH |
| **Inès Morel** | **Agente d'accueil**, au siège | Accueil |
| **Emma Fontaine** | Chargée de communication : site, réseaux, affiches | Communication |
| **Thomas Vidal** | Commercial, chargé des partenaires | Commerce |
| **Maya Roux** | Assistante commerciale | Commerce |
| **Yanis Colin** | Stagiaire au commerce, de février à mai 2027 | Commerce |
| **Sonia Pereira** | **Responsable de la boutique** | Boutique |
| **Marie Faure** | Vendeuse. Elle tenait la boutique éphémère en septembre 2026 | Boutique |
| **Théo Lambert** | Vendeur, arrivé le 2 novembre 2026 | Boutique |
| **Julien Petit** | Vendeur | Boutique |
| **Paul Rey** | Vendeur, arrivé le 13 octobre 2026. **Guichetier** à partir du 15 mars 2027 | Boutique, puis billetterie |
| **Pascal Huet** | Vendeur, parti le 30 septembre 2026 | Boutique |
| **Clara Besson** | Vendeuse, partie le 12 mars 2027 | Boutique |
| **Jade Roche** | Vendeuse, contrat au 1er février 2027 | Boutique |
| **Antoine Renaud** | **Responsable de la billetterie** | Billetterie |
| **Sarah Girard**, **Maxime Roche** | Guichetière, guichetier | Billetterie |
| **Elsa Nguyen** | Chargée des abonnements | Billetterie |
| **Lina Caron** | Chargée des ventes, arrivée le 23 novembre 2026 | Billetterie |
| **Carla Costa** | Guichetière, arrivée le 15 mars 2027 | Billetterie |
| **Lucas**, **Aya** | Guichetiers | Billetterie |
| **Agathe Simon** | Responsable de l'atelier du stade (couture, flocage, réparation du matériel) | Atelier |
| **Denis** | Salarié de l'atelier | Atelier |
| **Loïc Marchand** | Intendant sportif, organise les stages | Sport |
| **Mehdi Bouzid** | Responsable sûreté du stade | Sûreté |
| **Nora Belkacem** | Déléguée à la protection des données (DPO) | Rattachée à la direction |
| **Émilie Garnier** | Responsable du centre de formation, ouvert le 19 avril 2027 | Formation |
| **Bruno**, **Hélène** | Guides du stade (`btssql`) | Stade |
| **Sylvie Marchal** | Responsable d'exploitation du stade, deuxième année (`btsauto`, `btsqos`) | Stade |
| **Fanny** (sans nom de famille) | Commerciale, deuxième année (`btsvpn`, `PC-FANNY`) | Commerce |
| **Rémi Tessier** | Technicien. Il a installé les serveurs d'affichage à la main (`btsauto`, « Rémi T. ») | Informatique |
| **Noé Lambert** | Stagiaire, parti début 2028 (`btswifi`). Sans lien avec Théo Lambert | Stagiaire |
| **Inès Caron** | Directrice de l'Académie, deuxième année seulement. Toujours citée avec son nom, pour ne pas la confondre avec Inès Morel | Académie |

Homonymes tolérés, parce qu'ils ne jouent aucun rôle suivi : clients et auteurs d'avis (`btsweb`, `btssql`), personnes
concernées de `btsrgpd` (Inès Lacombe, Hugo Lenoir), Bruno Vasseur (ancien titulaire du nom de domaine, `btsidentite`),
Lucie Morel (photographe, `btswin`), Nora Petit (rédactrice, `btslinux`), Lina Morel et les autres saisonniers
(`btsscript`), Marc Vidal (imposteur au téléphone, `btssupport`), camarades de classe de `btsveille`.
N'en crée pas d'autres : prends un prénom absent de ce fichier.

### Comptes
- Messagerie et Active Directory : `prenom.nom`, sans accent (`ines.morel`).
- Saisonniers : initiale et nom (`lmorel`), dans `btsscript` seulement.
- Machines Linux d'exercice et PC hors domaine : prénom seul (`ines`, `hugo`).

## (c) Machines et adresses

| Machine | Rôle | Adresse la plus fréquente |
|---|---|---|
| `SRV-AD01` | Contrôleur de domaine et DNS de l'annuaire | 10.10.20.10 |
| `SRV-FICHIERS01` | Serveur de fichiers | 10.10.20.30 (`btsdroits`, `btssrvwin`). `SRV-FICHIERS` est en 10.10.20.11 dans les cours de réseau |
| `srv-dns01` | DNS interne | 10.10.20.53 |
| `srv-docs`, `srv-sauve` | Documents, sauvegardes (Debian) | 10.20.10.25, 10.20.10.60 |
| `SRV-BOUT01` | Serveur de la boutique | 10.10.40.5 |
| `srv-atelier` | Serveur de l'atelier | 10.10.60.5 |
| `pve` | Serveur de virtualisation (Proxmox VE) | 10.10.20.30 dans `btsvirtu` |
| `fw01`, `mon01`, `srv-log01`, `srv-app01` | Pare-feu, supervision, journaux, application de prêt | 10.20.99.1, 10.20.0.45, 10.20.10.45, 10.20.10.40 |
| `rt-siege`, `rt-boutique`, `rt-stade` | Routeurs des trois sites | Voir `btsip` |
| Postes | `PC-ACCUEIL`, `PC-COMPTA02`, `PC-BOUT02`… ; dans l'inventaire GLPI, `AUR-LT-0087`, `AUR-BTQ-03`, `AUR-BIL-04` | |

| Plage | Usage |
|---|---|
| **10.10.0.0/16** | **Référence** : réseau d'Aurora dans les cours de réseau, d'annuaire et de services |
| 10.10.10.0/24, 10.10.20.0/24 | Bureaux du siège, serveurs du siège |
| 10.10.30.0/24 et 10.10.40.0/24 | Stade et billetterie, boutique (découpées selon les cours) |
| 10.10.60.0/24 | Atelier du stade |
| 10.10.90.0/24 | Laboratoire de `btsdroits`, nomades de `btsvpn` |
| 10.20.0.0/16 | Serveurs Linux, supervision et sécurité dans une partie des cours. `btsconcevoir` la donne à l'Académie |
| 192.168.1.0/24 | Boutique éphémère et réseaux domestiques |
| 203.0.113.0/24 | Adresses publiques fictives d'Aurora |

Les adresses n'ont **pas** été réécrites : elles sont calculées par les moteurs et vérifiées par les objectifs. Un nouveau
cours part de 10.10.0.0/16. Un cours existant garde sa plage.

## (d) Chronologie

L'ordre est celui du tableau (c) de `SISR.md`. Un cours peut durer plusieurs semaines et chevaucher le suivant : ce qui
compte, c'est que son **début** ne précède pas celui du cours d'avant de plus de quelques jours. Première année, semestre 1 : septembre 2026 à
janvier 2027. Semestre 2 : février à juin 2027, prolongé en juillet, car l'alternance continue l'été.

| N° | Cours | Mois | Dates du récit |
|---|---|---|---|
| 1 | `btsposte` | Septembre 2026 | 7 septembre, premier jour |
| 2 | `btswin` | Septembre 2026 | 17 septembre au 14 novembre |
| 3 | `btsreseau` | Septembre 2026 | À partir du 21 septembre |
| 4 | `btsip` | Octobre 2026 | Aucune date écrite |
| 5 | `btslinux` | Novembre 2026 | 9 au 23 novembre |
| 6 | `btsusages` | Novembre 2026 | 16 novembre au 14 décembre |
| 7 | `btsparc` | Novembre 2026 | 16 novembre au 14 décembre |
| 8 | `btssupport` | Janvier 2027 | 4 au 23 janvier |
| 9 | `btsprog` | Janvier 2027 | 4 au 15 janvier |
| 10 | `btsweb` | Janvier 2027 | 4 au 13 janvier, bilan le 4 février |
| 11 | `btssql` | Janvier 2027 | 11 au 20 janvier |
| 12 | `btsrgpd` | Janvier 2027 | 11 au 13 janvier, bilan le 4 février |
| 13 | `btsidentite` | Janvier 2027 | 12 au 15 janvier |
| 14 | `btsveille` | Janvier 2027 | 11 janvier au 26 février |
| 15 | `btsdroits` | Février 2027 | 1er février au 16 avril |
| 16 | `btsservices` | Février 2027 | 8 au 26 février |
| 17 | `btsvlan` | Février 2027 | 8 au 22 février |
| 18 | `btsvirtu` | Mars 2027 | 1er au 24 mars |
| 19 | `btssauve` | Mars 2027 | 8 au 27 mars |
| 20 | `btsscript` | Mars 2027 | 15 au 26 mars |
| 21 | `btsprojet` | Avril 2027 | 12 avril au 14 juin |
| 22 | `btsdeploy` | Juin 2027 | 21 juin au 29 juillet |
| 23 | `btsrisque` | Juin 2027 | 21 juin au 16 juillet |

Deuxième année : septembre 2027 à mai 2028. « Décalage » : nombre de jours ajoutés au récit d'origine, multiple de 7, donc
les jours de la semaine restent justes. Les seules dates déplacées d'un jour sont signalées.

| N° | Cours | Mois | Dates du récit | Décalage |
|---|---|---|---|---|
| 24 | `btsconcevoir` | Septembre 2027 | 13 septembre au 25 octobre 2027 | Aucun |
| 25 | `btsroutage` | Octobre 2027 | 4 octobre 2027 | Aucun |
| 26 | `btsparefeu` | Décembre 2027 | 13 décembre 2027 au 7 janvier 2028 | Aucun |
| 27 | `btsvpn` | Janvier 2028 | 17 janvier 2028 | Aucun |
| 28 | `btswifi` | Janvier 2028 | 24 janvier au 16 février 2028 | Aucun |
| 29 | `btssrvlin` | Février 2028 | 31 janvier au 21 février 2028 | Appliqué : +392 |
| 30 | `btssrvwin` | Février 2028 | 7 février au 7 mars 2028 | Appliqué : +91 |
| 31 | `btssuperv` | Février 2028 | 7 février au 9 mars 2028 | Aucun |
| 32 | `btsha` | Mars 2028 | 6 au 24 mars 2028 | Aucun |
| 33 | `btsqos` | Mars 2028 | 6 mars 2028 | Aucun |
| 34 | `btsauto` | Mars 2028 | 27 mars au 15 avril 2028 | Appliqué : +385. Heure d'été |
| 35 | `btscloud` | Avril 2028 | 3 avril au 18 mai 2028 | Appliqué : +56. Mission 6 le mardi 18 avril (lundi de Pâques le 17). Le 8 mai est férié : c'est la raison du report au 15 mai. Les stages « de printemps » sont devenus « d'été » |
| 36 | `btsdepan` | Avril 2028 | 3 au 15 avril 2028 | Appliqué : **+28**, et non +49, qui plaçait la mission 6 le 1er mai et à cheval sur deux mois. Commence le même jour que `btscloud` |
| 37 | `btsdurcir` | Avril 2028 | 24 avril au 19 mai 2028, ouverture le 15 mai | Appliqué : +420. Exceptions : le lundi 8 mars devient le **mardi 2 mai** (1er mai férié), le 15 mars le mardi 9 mai |
| 38 | `btsdetect` | Mars 2028 | 13 au 19 mars 2028, archive du 1er mars | **Aucun, exception justifiée** : même incident que `btsreponse`, dont la date est retenue |
| 39 | `btsreponse` | Mars 2028 | 17 au 25 mars 2028 (dimanche 19 : l'incident ; samedi 25 : le derby) | **Aucun, date retenue.** Tout se passe avant l'heure d'été du 26 mars : journaux, sauvegardes, chapitre 5 et mission 4 comptent sur UTC+1. `btsdetect` raconte le même incident : ne pas le décaler non plus |

Heure d'été : elle commence le 26 mars 2028. `btsauto`, `btscloud`, `btsdepan` et `btsdurcir` affichent donc l'heure de Paris en
UTC+2 (« CEST », +0200). `btssrvlin`, `btssrvwin`, `btsdetect` et `btsreponse` restent en UTC+1. Dans `btsdepan` et `btsdurcir`,
l'écart est une constante (`TZ` dans `sim.js`) : tout nouveau décalage qui franchit le 26 mars doit la changer aussi.

### Matchs à domicile
26 septembre 2026 (Belfort, 20 h), 27 novembre (gala), 9 janvier 2027 (Lyon, 19 h), 16 janvier (portes ouvertes et match, 20 h),
23 janvier (Rennes, 20 h), 6 février (Nantes), 20 février (complet), 24 avril. Une seule rencontre par date.

## (e) Écarts corrigés en première année

| Cours | Ce qui contredisait le canon |
|---|---|
| `btsposte` | Inès au commercial (devient Maya Roux), Nadia Benali à l'accueil (Inès Morel), Sofiane Haddad à la boutique (Sonia Pereira), Thomas Martin |
| `btswin` | Inès Marchand, à l'accueil et à la boutique (Inès Morel et Marie Faure), Nadia Klein partie le 9 octobre (Pascal Huet, le 30 septembre), Thomas Weber, Antoine Muller, Karim Benali |
| `btsreseau` | Inès gérante de la boutique (Marie), récit commençant avant celui de `btswin` (+7 jours) |
| `btsip` | Inès à l'atelier (Agathe) |
| `btslinux` | Inès « arrive » alors qu'elle est là depuis septembre, récit en décembre (−28 jours) |
| `btsusages` | Inès Colin, Thomas Weber, Paul Rey déjà à la billetterie (Maxime Roche) |
| `btsparc` | Inès Morel à la communication (Emma Fontaine) |
| `btssupport` | La même, Quentin Leroy, Sofiane Amrani, match du 23 janvier contre Dijon (Rennes) |
| `btsprog` | Inès à la boutique (Marie), Paul Mercier (Antoine Renaud), Thomas Girard, Nadia ancienne alternante (Salma), récit en décembre (+28 jours) |
| `btsweb` | Inès à la communication (Emma), Claire Morel présidente (Gérard Blanc), récit en décembre (+28 jours). L'audience compare donc décembre à novembre, avec les mêmes totaux |
| `btssql` | Inès à la communication (Emma) |
| `btsrgpd` | Sarah Lambert à la boutique (Sonia Pereira), Thomas Vidal intendant (Loïc Marchand), récit en décembre (+28 jours). Les violations deviennent V-2027-01 à V-2027-03 |
| `btsidentite` | Association dirigée par Claire Dumas et hébergée chez elle, Ondalis « gérant », Nadia Roche responsable de la boutique (Jade Roche, vendeuse), récit en décembre (+28 jours) |
| `btsdroits` | Anne Vasseur directrice, Julie Nguyen à la billetterie, Samia Colin à la boutique, Nadia Benali (Clara Besson), Lina Costa (Carla Costa), Claire « responsable comptable », récit en janvier (+28 jours) |
| `btsservices` | Inès et Marc à l'atelier (Agathe et Denis), récit en janvier (+28 jours) |
| `btsvirtu` | Bruno encore stagiaire (Enzo), récit en février (+28 jours) |
| `btssauve` | Sofiane responsable de la billetterie (Antoine Renaud), date de départ de Bruno |
| `btsscript` | Hugo Petit, Thomas Girard, Nadia Roux, Samir Kaci responsable de la boutique (Sonia Pereira), Bruno (Enzo), comptes `khaddad` (`karim.haddad`) |
| `btsprojet` | Samir Benali (Samir Kaci) |
| `btsrisque` | Sarah Lambert (Sonia Pereira) |
| `btsveille`, `btsvlan`, `btsdeploy` | Rien |

## (f) Deuxième année : écarts corrigés, exceptions et adresses

### Corrigés
| Cours | Ce qui contredisait le canon |
|---|---|
| `btsconcevoir` | Inès Caron : nom complet à la première apparition de chaque chapitre, dans les missions et dans la console |
| `btsroutage` | Inès à l'atelier (Agathe). L'atelier ne « déménage plus au stade », il y change de local, et il répare le matériel du club, pas des vélos |
| `btsparefeu` | Inès à la billetterie (Lina Caron) |
| `btsvpn` | Inès commerciale (Maya Roux, `PC-MAYA`), Nadia commerciale (Fanny, `PC-FANNY`) |
| `btswifi` | Anne, directrice (Gérard Blanc), Julie Nguyen (Elsa Nguyen, `elsa.nguyen`), Karim « responsable informatique » (DSI) |
| `btssrvlin` | Récit en janvier 2027 |
| `btssrvwin` | Samia Colin (Sonia Pereira), Julie Nguyen (Antoine Renaud), Anne Vasseur (Gérard Blanc), Lina Costa (Carla Costa), fonctions de Claire et de Karim, récit en novembre 2027. Le contrat d'Ondalis qui se termine le 29 février ne porte que sur les serveurs |
| `btsqos` | Inès à l'atelier (Agathe), « directrice du stade » (Sylvie Marchal) |
| `btsauto` | Nadia responsable du stade (Sylvie), Bruno (Rémi), noms abrégés, adresses de messagerie sans nom, récit en mars 2027 |
| `btscloud` | Adresse `karim@` (`karim.haddad@`), récit commençant avant `btsha` |
| `btsdepan` | Claire « responsable de la comptabilité » (DAF), récit en mars |
| `btsdurcir` | Récit en mars 2027 |
| `btsdetect` | Comptes `l.martin`, `i.roche`, `h.petit`, `t.garnier` (`maud.perrin`, `ines.morel`, `hugo.bernard`, `thomas.vidal`) |
| `btssuperv`, `btsha` | Rien |

### Reste à faire
| Cours | À corriger |
|---|---|
| `btsreponse` | « Claire, la directrice, parle au nom d'Aurora » : c'est Gérard Blanc, ou Claire Dubois en tant que DAF déléguée. Sofiane « technicien » : administrateur systèmes et réseaux. Récit en mars |
| `btsreponse` | Comptes `l.martin`, `i.roche`, `h.petit`, `t.garnier` dans `sim-siem.js` : reprendre ceux de `btsdetect` |

### Adresses et noms d'équipements : écarts recensés, non réécrits
Les objectifs et les moteurs s'appuient sur ces valeurs. Chaque cours est cohérent avec lui-même.

| Élément | Écart |
|---|---|
| `srv-bdd01` | 10.20.10.51 dans `btsha`, 10.10.20.90 dans `btsdepan` |
| 10.10.20.90 | `srv-bdd01` dans `btsdepan`, `srv-docker` dans `btscloud` |
| 10.20.10.45 | `srv-log01` (`btssuperv`, `btsdetect`, `btsreponse`), `mon01` dans `btsha`, `srv-club01` dans `btsdurcir` |
| `mon01` | 10.20.0.45, sauf `btsha` |
| 10.10.20.11 | `SRV-FICHIERS` dans les cours de réseau, `SRV-AD02` dans `btssrvwin` |
| `SRV-FICHIERS01` | 10.10.20.30 dans `btssrvwin`, 10.20.10.20 dans `btssuperv`, `btsdetect` et `btsreponse` |
| `SRV-AD01` | 10.10.20.10 dans `btssrvwin`, 10.20.10.10 dans `btssuperv`, `btsdetect` et `btsreponse` |
| `web01` | 10.10.43.10 dans `btsparefeu` (DMZ du stade). `srv-web01` est en 10.10.20.80 ailleurs |
| Cœur de réseau | `sw-coeur` dans `btsdepan`, `sw-core01` dans `btssuperv`, `btsdetect` et `btsreponse` |
| 10.20.0.0/16 | Réservée à l'Académie par `btsconcevoir`, serveurs du siège ailleurs |
| 10.10.60.0 | Nouveau réseau, absent du plan, dans `btsroutage`, alors que `btsservices` y place déjà `srv-atelier` |
| Opérateur | `btsdepan` nomme Télévia, opérateur de la fibre du siège. Compatible avec Ondalis, qui assure l'infogérance |

Cours d'infrastructure, pour mémoire et sans correction demandée : `itam` et `intune` placent Inès Morel à la
communication, `itil` nomme Sarah Lambert à la boutique et Thomas Vidal intendant, `risk` a un DPO externe.

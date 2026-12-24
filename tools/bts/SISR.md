# Parcours BTS SIO, option A SISR

Section à part de l'application, distincte du parcours « responsable d'infra » et des certifications (demande de l'équipe,
23/12/2026). Ce document est le plan : programme officiel, découpage en cours, aides aux épreuves, brief des agents.

> **Numérotation des épreuves.** Depuis la session 2025, les épreuves professionnelles s'appellent **E5, E6 et E7**, et
> non plus E4, E5 et E6 (arrêté du 8 juillet 2024). L'épreuve E4 actuelle est la culture économique, juridique et
> managériale (CEJM), hors de notre périmètre. Partout ici, on emploie les numéros actuels.
>
> | Demande de l'équipe (numéros 2022 à 2024) | Numéro actuel | Épreuve |
> |---|---|---|
> | E4 | **E5** | Support et mise à disposition de services informatiques |
> | E5 | **E6** | Administration des systèmes et des réseaux |
> | E6 | **E7** | Cybersécurité des services informatiques |

## Décisions de l'équipe
- Périmètre informatique seulement : les trois blocs professionnels. Pas de mathématiques, d'anglais, de culture générale ni de CEJM.
- L'apprenant est un grand débutant : il ne connaît rien à l'informatique. De nouveaux cours partent de zéro ; les
  simulateurs des cours existants sont réutilisables **par copie**.
- Aides aux trois épreuves professionnelles incluses.
- XP, rangs et succès communs à tous les parcours.
- Section distincte dans l'interface.
- Sous-agents : Claude Opus 5.6.

Conséquence du périmètre : les « savoirs économiques, juridiques et managériaux » rattachés aux blocs 1, 2 et 3 (licences,
contrats, RGPD, preuve, responsabilité de l'administrateur) **restent au programme**. Ils font partie des blocs
professionnels ; seule l'épreuve de CEJM est exclue.

## (a) Le diplôme et ses épreuves

### Textes et sources
Lus le 23/12/2026.

| Source | Ce qu'on en tire | Accès |
|---|---|---|
| [Référentiel consolidé, eduscol](https://referentiels-professionnels.eduscol.education.fr/referentiels_BTS/BTS_ServicesInformatiquesOrganisations.pdf) (123 pages) ; copie identique sur [enqdip.sup.adc.education.fr](https://enqdip.sup.adc.education.fr/bts/referentiel/BTS_ServicesInformatiquesOrganisations.pdf) | **Source principale** : arrêté du 8 juillet 2024 (NOR ESRS2414616A, JO du 10 juillet 2024) suivi du référentiel de 2019 (arrêté du 29 avril 2019, JO du 30 mai 2019). Compétences, indicateurs, savoirs, épreuves, environnement technologique, horaires, stages | Lu en entier pour les parties utiles |
| [Circulaire nationale, session 2026, et annexes](https://www.toutatice.fr/toutatice-portail-cms-nuxeo/binary/BTS+SIO+2026+-+Circulaire+nationale+et+annexes.pdf?type=ATTACHED_FILE&path=%2Facademie.1221136265052%2Fressources-publidoc%2Fpublidoc-dexaco%2Fbts-sio-2020&portalName=default&index=2&t=1778941146) (académie de Poitiers, pilote national, 22 décembre 2025 ; copie de l'académie de Rennes) | Organisation, conformité des dossiers, déroulement d'E5 et E6, modèles de fiches, grilles, pénalités, calendrier | Lue |
| [Guide d'accompagnement du 30 octobre 2020](https://www.reseaucerta.org/sites/default/files/sio/GuideAccompagnement30oct.pdf) (Réseau CERTA) | Codes B1.1 à B3.5, progression par semestre, étendue des notions, exemples d'outils | Lu en partie ; antérieur à 2024, donc anciens numéros d'épreuves |
| [Recommandations pour l'élaboration d'un sujet](https://www.reseaucerta.org/wp-content/uploads/sujets/public/2022_Recommandations-aux-auteurs-SIO_E6_26052020.pdf) (inspection générale, 2020) | Construction d'un sujet de cybersécurité (ancienne E6, actuelle E7) | Règles de construction lues (pages 1 à 9 sur 26) ; à lire en entier avant d'écrire les sujets |
| [Page BTS SIO du Réseau CERTA](https://www.reseaucerta.org/bts-sio) | Index des documents, sujet zéro SISR | Lue |
| [Fiche RNCP40792](https://www.francecompetences.fr/recherche/rncp/40792/) (France compétences) | Enregistrement du 1er septembre 2025 au 31 août 2028 ; remplace RNCP35340 | Lue |
| [Sujet SISR 2022](https://pedagogie.ac-lille.fr/ecogestion/wp-content/uploads/sites/53/2024/04/BTS-SIO-E6-SISR-22mr-CaledoBank-copie.pdf) et [sujet SISR 2023](https://pedagogie.ac-lille.fr/ecogestion/wp-content/uploads/sites/53/2024/04/BTS-SIO-23-E-6sisr_villeduparc_sujet_bat_2023-copie.pdf) (académie de Lille) | Format seulement (dossiers, points, volume). **Aucun contenu à reprendre** | Structure relevée |

Sources inaccessibles depuis cette machine :
- **Légifrance** ([arrêté de 2024](https://www.legifrance.gouv.fr/jorf/id/JORFTEXT000049926463)) refuse les robots (403). Son texte est lu dans le PDF
  d'eduscol, qui reproduit le Journal officiel.
- **sup.adc.education.fr/btslst** : le nom de domaine ne répond pas. Le site voisin `enqdip.sup.adc.education.fr` répond.
- **education.gouv.fr** et **enseignementsup-recherche.gouv.fr** (Bulletin officiel) : 403. Cela touche seulement la question Pix, plus bas.
- **siec.education.fr** : documents 2025 et 2026 introuvables (404). La circulaire 2026 a été lue sur le site de l'académie de Rennes.
- Aucune circulaire de la session 2027 trouvée (celle de 2026 datait du 22 décembre 2025 : elle peut paraître d'un jour à l'autre), ni de modification du référentiel postérieure à juillet 2024. Ce n'est
  pas une preuve d'absence : à revérifier sur Légifrance avec un navigateur.

### Le diplôme
- BTS « Services informatiques aux organisations », deux options : A « Solutions d'infrastructure, systèmes et réseaux »
  (SISR) et B « Solutions logicielles et applications métiers » (SLAM). L'option commence au deuxième semestre.
- **Stages** (voie scolaire) : 10 semaines, dont 4 à 5 consécutives en fin de première année et 5 à 6 consécutives en deuxième année.
- **Horaires des blocs professionnels** (voie scolaire, à titre indicatif) : bloc 1, 258 h ; bloc 2, 306 h ; bloc 3, 216 h.
  Total 780 h, plus 216 h d'ateliers de professionnalisation.

| Épreuve | Unité | Coef. | Forme pour un candidat ponctuel | Dans notre périmètre |
|---|---|---|---|---|
| E1 Culture générale et expression | U1 | 2 | Écrit, 3 h | Non |
| E2 Expression et communication en langue anglaise | U2 | 2 | Écrit, 2 h, et oral, 20 min | Non |
| E3 Mathématiques pour l'informatique | U3 | 3 | Écrit, 2 h, ou contrôle en cours de formation | Non |
| E4 Culture économique, juridique et managériale | U4 | 3 | Écrit, 4 h | Non |
| **E5 Support et mise à disposition de services informatiques** | U5 | **4** | Oral, 40 min | **Oui** |
| **E6 Administration des systèmes et des réseaux** | U6 | **4** | Pratique et oral, 40 min, plus 1 h 30 de préparation | **Oui** |
| **E7 Cybersécurité des services informatiques** | U7 | **4** | Écrit, 4 h | **Oui** |
| EF1 à EF4 (facultatives) | UF1 à UF4 | points au-dessus de 10 | Langue vivante 2, mathématiques approfondies, certification complémentaire, engagement étudiant | Voir plus bas |

Les épreuves professionnelles pèsent 12 coefficients sur 22. E5 et E6 se passent en contrôle en cours de formation (CCF)
dans les établissements habilités, sous la même forme. E7 est toujours un écrit ponctuel : 21 mai 2026 pour la session 2026.

### E5 : oral de 40 minutes sur le parcours
- 10 minutes au plus : le candidat présente son parcours de professionnalisation et justifie comment il a acquis les compétences du bloc 1.
- 30 minutes d'échange : retour sur le parcours, puis approfondissement d'une ou plusieurs réalisations.
- **Dossier numérique** : un portfolio ; un **tableau de synthèse** des réalisations (modèle `.xlsx` joint à la circulaire :
  intitulé court, période, productions associées, compétences mobilisées) ; les attestations de stage ou certificats de travail.
- Les réalisations couvrent ensemble toutes les compétences du bloc 1, dans un environnement conforme à l'annexe II.E.
- Jury : un enseignant de la spécialité et un professionnel (ou, à défaut, un second enseignant).
- Pénalités 2026 : portfolio inaccessible, 10 points ; tableau de synthèse absent, 2 points.
- **Conformité du dossier, en E5 et en E6** : dossier absent ou déposé en retard, stage trop court, documents non signés. La mention « non valide » est alors attribuée
  à l'épreuve : pas d'interrogation, et pas de diplôme.
- Chaque compétence est évaluée sur une échelle : non évaluable, non maîtrisé, maîtrise partielle, bonne, excellente. La
  capacité à montrer **sa contribution personnelle** dans une équipe est évaluée à part.

### E6 : épreuve pratique sur une réalisation du candidat

| Étape | Durée | Ce qui se passe |
|---|---|---|
| Préparation 1 | 30 min | Étude, sur table, d'une **expression de besoins** écrite par le jury à partir d'une des deux réalisations du candidat |
| Entretien 1 | 20 min au plus | Analyse du besoin, spécifications, choix d'outils, démarche. Le jury peut faire ajuster la démarche |
| Préparation 2 | 1 h | Réalisation, seul, dans l'environnement technique |
| Entretien 2 | 20 min au plus | Recette de la solution, justification, questions |

- **Dossier numérique** : deux **fiches descriptives de réalisation professionnelle** et leurs éléments (ressources, schémas, documentation).
  Rubriques de la fiche : organisation support, intitulé, période, lieu, seul ou en équipe, compétences travaillées,
  conditions de réalisation (ressources fournies, résultats attendus), ressources utilisées, accès aux productions et à la
  documentation ; au verso, le descriptif et les schémas.
- Les deux réalisations couvrent ensemble toutes les compétences du bloc 2.
- Internet est autorisé, mais aucune communication avec un tiers.
- Pénalités 2026 : une réalisation absente, 10 points ; les deux, 20 points ; environnement non conforme à l'annexe II.E, jusqu'à 15 points.
- Jury : deux enseignants des blocs professionnels, dont au moins un de la spécialité SISR.

### E7 : étude de cas écrite de 4 heures
- Étude de cas de production de services informatiques sécurisés, construite à partir d'une situation réelle, en plusieurs
  dossiers couvrant différentes missions, avec un dossier documentaire (contexte, architecture, moyens, cadre juridique, besoins).
- Recommandations de 2020 aux auteurs : contexte (organisation cliente, prestataire, relation de service), dossiers indépendants, missions numérotées, questions d'une phrase
  commençant par un verbe à l'infinitif, pas de question de cours, documentation dans le dossier documentaire, rien qui dépende d'un logiciel précis.
- Observé sur les sujets 2022 et 2023, **sans valeur de règle** : deux ou trois dossiers découpés en missions, 80 points au
  total, 18 à 19 pages dont 12 à 13 de documents.

### Contexte et « organisation support »
- Le référentiel ne parle pas du Cned ; la circulaire 2026 cite seulement le centre national d'enseignement à distance parmi ses destinataires. Aucun **contexte
  national fourni** n'a été trouvé : le candidat travaille sur ses réalisations (stage, atelier, alternance), pour une
  « organisation support ».
- Les candidats individuels ou à distance passent E6 sur le matériel du centre ou sur le leur. Ils doivent se
  renseigner avant sur l'équipement disponible.
- Ce que le Cned fournit à ses inscrits n'a pas été vérifié.

### Certifications : obligatoires ou non ?
- **Aucune certification de cybersécurité n'est exigée** par le référentiel. Le MOOC SecNumacadémie de l'ANSSI est cité comme
  ressource par le guide de 2020 ; [la plateforme](https://secnumacademie.gouv.fr/) était fermée pour refonte lors de la lecture.
- **EF3 « Parcours de certification complémentaire »** est facultative : oral de 20 minutes sur la démarche. Seuls les points au-dessus de 10 comptent.
- **Pix** (compétences numériques) : le référentiel n'en parle pas. La circulaire 2026 demande d'indiquer dans le livret
  scolaire si le certificat Pix est obtenu. D'après des sources secondaires, la passation est obligatoire en deuxième année
  de BTS dans les lycées, sans effet sur l'obtention du diplôme ; ces sources se contredisent en partie, et le Bulletin officiel
  n'a pas pu être ouvert. **Ne rien affirmer dans l'application avant vérification.**

### Annexe II.E : l'environnement technologique, et la limite d'Uptime
> « Une solution d'infrastructure réduite à une simulation par un logiciel ne peut être acceptée. » (annexe II.E, 2)

**Uptime ne remplace donc pas une maquette réelle.** Il apprend et il entraîne ; les réalisations présentées en E5 et E6
doivent être faites sur de vrais équipements ou de vraies machines. L'application doit le dire clairement dans la section BTS et dans
les modules E5 et E6.

| Élément exigé par l'annexe II.E | Cours qui y prépare |
|---|---|
| Service d'authentification | `btsdroits`, `btssrvwin`, `btswifi` |
| SGBD | `btssql`, `btssrvlin` |
| Accès sécurisé à internet | `btsparefeu` |
| Environnement de travail collaboratif | `btsprojet`, `btscloud` |
| Deux serveurs de systèmes différents, dont un open source | `btssrvlin`, `btssrvwin` |
| Solution de sauvegarde | `btssauve` |
| Ressources à accès sécurisé et soumis à habilitation | `btsdroits` |
| Deux types de terminaux, dont un mobile | `btsposte`, `btswifi` |
| Gestion des incidents | `btssupport`, `btsreponse` |
| Détection et prévention des intrusions | `btsdetect` |
| Chiffrement | `btsidentite`, `btsvpn` |
| Analyse de trafic, logiciel d'analyse de trames | `btsreseau`, `btsdetect` |
| Plusieurs périmètres de sécurité | `btsvlan`, `btsparefeu` |
| Service avec contrat, contraintes de sécurité et de haute disponibilité | `btsconcevoir`, `btsha` |
| Gestion des configurations | `btsparc`, `btsauto` |
| Administration à distance sécurisée | `btssrvlin`, `btssrvwin`, `btsvpn` |
| Supervision avec remontée d'alertes | `btssuperv` |
| Accès sécurisé à un service, interne ou externe | `btsparefeu`, `btsvpn` |
| Continuité d'un service, tolérance de panne, répartition de charge | `btssauve`, `btsha` |
| Au moins une parmi : liaison sécurisée entre deux sites ; déploiement des postes ; procédures automatisées par script ; détection d'intrusions | `btsvpn` ; `btsdeploy` ; `btsscript`, `btsauto` ; `btsdetect` |

## (b) Compétences, indicateurs et savoirs

Textes repris du référentiel (annexe I.B). Le référentiel ne numérote pas ses compétences : les codes B1.1 à B3.5 viennent du guide
d'accompagnement ; **les lettres (B1.1.a…) sont les nôtres**, pour suivre la couverture.

### Bloc 1 : Support et mise à disposition de services informatiques (unité U5, épreuve E5)

#### B1.1 Gérer le patrimoine informatique

| Code | Compétence détaillée |
|---|---|
| B1.1.a | Recenser et identifier les ressources numériques |
| B1.1.b | Exploiter des référentiels, normes et standards adoptés par le prestataire informatique |
| B1.1.c | Mettre en place et vérifier les niveaux d’habilitation associés à un service |
| B1.1.d | Vérifier les conditions de la continuité d’un service informatique |
| B1.1.e | Gérer des sauvegardes |
| B1.1.f | Vérifier le respect des règles d’utilisation des ressources numériques |

Indicateurs de performance :
- Le recensement du patrimoine informatique est exhaustif et réalisé au moyen d’un outil de gestion des actifs informatiques.
- Les référentiels, normes et standards sont mobilisés de façon pertinente.
- Les droits mis en place correspondent aux habilitations des acteurs.
- Les conditions de continuité et de reprise d’un service sont vérifiées et les manquements sont signalés.
- Les sauvegardes sont réalisées dans les conditions prévues conformément au plan de sauvegarde.
- Les restaurations sont testées et opérationnelles.
- Les écarts par rapport aux règles d’utilisation des ressources numériques sont détectés et signalés.

Savoirs technologiques :
- Patrimoine informatique : définition, outils de gestion
- Système informatique
- Système d’exploitation : gestion des utilisateurs, habilitations et droits d’accès
- Disponibilité d’un service informatique : enjeux techniques, économiques et juridiques
- Plans de continuité et de reprise d’activité
- Typologie et techniques de sauvegarde et de restauration
- Typologie des supports de sauvegarde

Savoirs économiques, juridiques et managériaux :
- Typologie des acteurs de l’industrie informatique
- Normes et standards : enjeux techniques et économiques
- Typologie des licences logicielles, modalités de tarification
- Gestion des actifs informatiques : méthodes, enjeux techniques, financiers, organisationnels et juridiques pour l’organisation
- Contrat de prestation de service informatique et autres contrats liés à la gestion du patrimoine informatique
- Obligations légales en matière de conservation et d’archivage des données
- Charte informatique et sa valeur juridique
- Responsabilités du salarié utilisateur des ressources informatiques

#### B1.2 Répondre aux incidents et aux demandes d’assistance et d’évolution

| Code | Compétence détaillée |
|---|---|
| B1.2.a | Collecter, suivre et orienter des demandes |
| B1.2.b | Traiter des demandes concernant les services réseau et système, applicatifs |
| B1.2.c | Traiter des demandes concernant les applications |

Indicateurs de performance :
- En utilisant les outils adaptés, les demandes d’assistance ont été prises en compte, correctement diagnostiquées et leur traitement correspond aux attentes.
- La réponse à une demande d’assistance est conforme à la procédure et adaptée à l’utilisateur.
- La méthode de diagnostic de résolution d’un incident est adéquate et efficiente.
- Une solution à l’incident est trouvée et mise en œuvre.
- Le cycle de résolution des demandes respecte les normes et standards du prestataire informatique.
- L’utilisation d’un logiciel de gestion de parc et d’incidents est maîtrisée.
- Le compte rendu d’intervention est clair et explicite.
- La communication écrite et orale est adaptée à l’interlocuteur.

Savoirs technologiques :
- Outils et méthodes de gestion des incidents
- Méthodologie de repérage de la cause d’un incident, d’une panne
- Base de connaissances d’un centre d’assistance (helpdesk)
- Prise de contrôle d’un poste de travail
- Normes et standards concernant la gestion des configurations et la gestion d’incidents
- Méthodes et outils de diagnostic
- Bases du réseau : modèles de référence, médias d’interconnexion, protocoles de base et services associés, adressage, nommage, routage, principaux composants matériels, notion de périmètres réseau
- Principaux composants matériels des équipements utilisateur et des serveurs
- Système d’exploitation : logiciels des équipements utilisateur et des serveurs, fonctionnalités des systèmes d’exploitation des équipements utilisateur et serveurs, virtualisation
- Bases de la programmation : structures de données et de contrôle, procédures, fonctions, utilisation d’objets
- Langage de commande d’un système d’exploitation : commandes usuelles et script

Savoirs économiques, juridiques et managériaux :
- Entente de niveau de service et contrat d’assistance : obligations et responsabilités

#### B1.3 Développer la présence en ligne de l’organisation

| Code | Compétence détaillée |
|---|---|
| B1.3.a | Participer à la valorisation de l’image de l’organisation sur les médias numériques en tenant compte du cadre juridique et des enjeux économiques |
| B1.3.b | Référencer les services en ligne de l’organisation et mesurer leur visibilité |
| B1.3.c | Participer à l’évolution d’un site Web exploitant les données de l’organisation |

Indicateurs de performance :
- L’image de l’organisation est conforme aux attentes et valorisée.
- Les enjeux économiques liés à l’image de l’organisation sont identifiés et les obligations juridiques sont respectées.
- Les mentions légales sont accessibles et conformes à la législation.
- La visibilité des services en ligne de l’organisation est satisfaisante.
- Le site Web a évolué conformément au besoin exprimé.

Savoirs technologiques :
- Référencement et mesure d’audience d’un service en ligne
- Conventions d’écriture électronique
- Charte graphique
- Bases de la programmation Web : langage de présentation et de mise en forme, langage d’accès aux données, langage de contrôle
- Langage d’interrogation de données
- Système de gestion de contenus : fonctionnalités et paramétrage

Savoirs économiques, juridiques et managériaux :
- E-réputation d’une organisation : modalités de construction, atteintes, protection juridique et enjeux économiques
- Responsabilité de l’éditeur et de l’hébergeur du site Web
- Mentions légales et conditions générales d’utilisation d’un site Web
- Réglementation en matière de collecte, de traitement et de conservation des données à caractère personnel
- Droit d’utilisation des contenus externes
- Nom de domaine : formalisme, organismes d’attribution et de gestion, conflits et résolution

#### B1.4 Travailler en mode projet

| Code | Compétence détaillée |
|---|---|
| B1.4.a | Analyser les objectifs et les modalités d’organisation d’un projet |
| B1.4.b | Planifier les activités |
| B1.4.c | Évaluer les indicateurs de suivi d’un projet et analyser les écarts |

Indicateurs de performance :
- Les objectifs et les modalités d’organisation du projet sont explicités.
- L’analyse des besoins et de l’existant est pertinente.
- Les activités personnelles sont planifiées selon une méthodologie donnée et les ressources humaines, matérielles et logicielles nécessaires sont mobilisées de manière efficace et pertinente.
- Le découpage en tâches est réaliste.
- Les livrables sont conformes.
- Le projet est documenté.
- Un compte rendu clair et concis est réalisé et les écarts sont justifiés.
- La communication écrite et orale est adaptée à l’interlocuteur.

Savoirs technologiques :
- Planification de projet : approche prédictive et séquentielle, approche agile.
- Outil de gestion de projet : fonctionnalités et paramétrage

#### B1.5 Mettre à disposition des utilisateurs un service informatique

| Code | Compétence détaillée |
|---|---|
| B1.5.a | Réaliser les tests d’intégration et d’acceptation d’un service |
| B1.5.b | Déployer un service |
| B1.5.c | Accompagner les utilisateurs dans la mise en place d’un service |

Indicateurs de performance :
- Des tests pertinents d’intégration et d’acceptation sont rédigés et effectués.
- Les outils de test sont utilisés de manière appropriée.
- Un rapport de test du service est produit.
- Un support d’information est disponible.
- Les modalités d’accompagnement sont définies.
- Le service déployé est opérationnel et donne satisfaction à l’utilisateur.

Savoirs technologiques :
- Service informatique : prestations, moyens techniques, rôles des parties prenantes
- Principes d’architecture d'un service
- Services et protocoles réseaux standard et de base
- Techniques et outils de déploiement des services informatiques
- Techniques et outils de test des services informatiques

#### B1.6 Organiser son développement professionnel

| Code | Compétence détaillée |
|---|---|
| B1.6.a | Mettre en place son environnement d’apprentissage personnel |
| B1.6.b | Mettre en œuvre des outils et stratégies de veille informationnelle |
| B1.6.c | Gérer son identité professionnelle |
| B1.6.d | Développer son projet professionnel |

Indicateurs de performance :
- Les besoins de formation sont identifiés pour assurer le support ou mettre à disposition un service.
- L’environnement d’apprentissage personnel est délimité et expliqué.
- La veille est régulière et vise à : - repérer les techniques et technologies émergentes du secteur informatique ; - d’utiliser de manière approfondie des moyens de recherche d'information ; - de renforcer de ses compétences.
- L’identité professionnelle est pertinente et visible sur un réseau social professionnel.

Savoirs technologiques :
- Gestion des relations professionnelles : identité numérique professionnelle, techniques de rédaction de curriculum vitae et de lettre de motivation, présence sur les réseaux sociaux professionnels (outils, atouts et risques)
- Veille informationnelle et curation : sources d’information, stratégies et outils.
- Panorama des métiers de l’informatique

### Bloc 2, option SISR : Administration des systèmes et des réseaux (unité U6, épreuve E6)

Le référentiel donne une seule liste de savoirs pour les trois compétences du bloc : elle est placée à la fin.

#### B2.1 Concevoir une solution d’infrastructure réseau

| Code | Compétence détaillée |
|---|---|
| B2.1.a | Analyser un besoin exprimé et son contexte juridique |
| B2.1.b | Étudier l’impact d’une évolution d’un élément d’infrastructure sur le système informatique |
| B2.1.c | Élaborer un dossier de choix d’une solution d’infrastructure et rédiger les spécifications techniques |
| B2.1.d | Choisir les éléments nécessaires pour assurer la qualité et la disponibilité d’un service |
| B2.1.e | Maquetter et prototyper une solution d’infrastructure permettant d’atteindre la qualité de service attendue |
| B2.1.f | Déterminer et préparer les tests nécessaires à la validation de la solution d’infrastructure retenue |

Indicateurs de performance :
- Les fonctionnalités et les exigences liées à la qualité attendue de la solution d’infrastructure sont identifiées.
- Les contextes d’utilisation, les processus et les acteurs sur lesquels la solution d’infrastructure à produire aura un impact sont décrits.
- Les composants de l’architecture technique sur lesquels la solution d’infrastructure à produire aura un impact sont recensés.
- Les risques liés à une mauvaise utilisation ou à un dysfonctionnement de la solution d’infrastructure sont identifiés.
- Les choix de solutions répondant au besoin exprimé (adaptation d’une solution existante ou réalisation d’une nouvelle) sont décrits et justifiés en termes de coût, de délai et de qualité.
- La solution proposée tient compte des limites de responsabilité du prestataire informatique vis-à-vis de son métier et de son environnement.
- Le dossier de choix et l’argumentaire technique sont rédigés et prennent en compte des préoccupations éthiques et environnementales.
- Les éléments permettant d’assurer la qualité et la continuité des services sont justifiés et caractérisés : - les éléments à sauvegarder et à journaliser pour assurer la continuité du service et la traçabilité des transactions sont identifiés ; - les procédures d’alerte associées au service sont spécifiées ; - les solutions de fonctionnement en mode dégradé et les procédures de reprise du service sont décrites.
- La maquette et le prototype sont conformes au besoin exprimé.
- Les tests d’acceptation nécessaires à la validation de la solution d’infrastructure sont recensés.
- Les jeux d’essai pertinents et les procédures pour la réalisation des tests sont préparés.

#### B2.2 Installer, tester et déployer une solution d’infrastructure réseau

| Code | Compétence détaillée |
|---|---|
| B2.2.a | Installer et configurer des éléments d’infrastructure |
| B2.2.b | Installer et configurer des éléments nécessaires pour assurer la continuité des services |
| B2.2.c | Installer et configurer des éléments nécessaires pour assurer la qualité de service |
| B2.2.d | Rédiger ou mettre à jour la documentation technique et utilisateur d’une solution d’infrastructure |
| B2.2.e | Tester l’intégration et l’acceptation d’une solution d’infrastructure |
| B2.2.f | Déployer une solution d’infrastructure |

Indicateurs de performance :
- Des éléments d’infrastructure (élément d’interconnexion, service, serveur, équipement utilisateur) sont installés et configurés.
- Les éléments d’infrastructure permettant d’assurer la continuité de service sont installés et configurés.
- Le service fonctionne avec la disponibilité attendue.
- Une procédure de remplacement ou de migration d’un élément d’infrastructure est élaborée et mise en œuvre en respectant la continuité d’un service.
- Les éléments d’infrastructure permettant d’assurer la qualité de service sont installés et configurés.
- Le service fonctionne avec la qualité attendue.
- La solution d’infrastructure est installée et configurée dans les règles de l’art : - l’environnement de test est mis en place ; - les tests pertinents d’intégration et d’acceptation sont effectués ; - le rapport de tests est rédigé ; - la documentation est à jour et disponible ; - la solution d’infrastructure tient compte des préoccupations de développement durable.
- L’intégration de la solution ne génère pas de dysfonctionnement du réseau ou dans le réseau.
- Une procédure claire de déploiement de la solution est rédigée.
- La solution d’infrastructure est déployée selon la procédure et la planification définies.

#### B2.3 Exploiter, dépanner et superviser une solution d’infrastructure réseau

| Code | Compétence détaillée |
|---|---|
| B2.3.a | Administrer sur site et à distance des éléments d’une infrastructure |
| B2.3.b | Automatiser des tâches d’administration |
| B2.3.c | Gérer des indicateurs et des fichiers d’activité des éléments d’une infrastructure |
| B2.3.d | Identifier, qualifier, évaluer et réagir face à un incident ou à un problème |
| B2.3.e | Évaluer, maintenir et améliorer la qualité d’un service |

Indicateurs de performance :
- Un dispositif d’administration sur site et à distance est configuré et exploité.
- Les conditions d’administration des éléments d’infrastructure sont maîtrisées.
- L’automatisation des tâches d’administration répond au besoin exprimé.
- Les outils nécessaires à la production d’indicateurs d’activité et à l’exploitation de fichiers d’activité sont installés et configurés.
- Les dysfonctionnements récurrents dans une solution d’infrastructure sont repérés et leurs causes identifiées.
- Le degré d'urgence et le niveau d’intervention sont définis.
- Les conséquences techniques du problème sont évaluées.
- L’incident est résolu ou escaladé de manière efficiente, en tenant compte des délais et procédures en vigueur.
- Le problème est résolu ou escaladé de manière efficiente, en tenant compte des délais et procédures en vigueur.
- Les rapports d’incidents et les comptes rendus de problèmes sont rédigés et adaptés à chaque destinataire tant par leur contenu que par leur présentation.
- Des mesures correctives sont proposées ou mises en œuvre pour maintenir ou améliorer la qualité d’un service.
- Les éléments d’une solution d’infrastructure et leur utilisation sont supervisés.
- Les indicateurs et les fichiers d’audit sont analysés et exploités.
- Des alertes adaptées à la criticité du service sont générées.
- Les procédures d’alerte destinées à rétablir la qualité du service sont appliquées.
- Le fonctionnement du service en mode dégradé et la disponibilité des éléments d’infrastructure permettant une reprise du service sont périodiquement vérifiés.
- Le rétablissement de la qualité du service est assuré dans les délais prévus.

#### Savoirs communs à B2.1, B2.2 et B2.3

Savoirs technologiques :
- Principes avancés d’architecture des infrastructures réseaux : principes, protocoles, composants, modèles de référence, normes et technologies, plan d’adressage et de nommage, routage, filtrage, périmètres de réseau, services à l’utilisateur, services système et services réseau, virtualisation
- Cahier des charges techniques et formalismes usuels de représentation d’une architecture technique.
- Disponibilité des services, des systèmes, des serveurs et des infrastructures réseaux : méthodes, technologies, techniques, normes et standards associés
- Qualité de service : méthodes, technologies, techniques, normes et standards associés
- Langage de commande d’un système d’exploitation : commandes et script d’administration d’une solution d’infrastructure
- Outil de conception et de simulation d’architecture réseau : techniques, fonctionnalités et paramétrage
- Composition du coût de possession d’une solution d’infrastructure
- Déploiement d’éléments d’infrastructure : méthodes, technologies, techniques, normes et standards associés
- Supervision et métrologie des infrastructures réseaux : méthodes, technologies, techniques, normes et standards associés
- Plans de continuité et de reprise d’activité
- Sauvegarde et restauration : stratégies, techniques, typologie des supports de sauvegarde et technologies associées
- Techniques et outils de test des services informatiques
- Techniques, outils et protocoles d’administration à distance
- Technologie, techniques, normes et standards, outils et méthodes associés au diagnostic et à la gestion des incidents et des problèmes
- Techniques de rédaction d'un compte rendu, d’un argumentaire technique, d’une documentation utilisateur et technique, d’une procédure d’installation et de configuration

Savoirs économiques, juridiques et managériaux :
- Contraintes éthiques et environnementales dans le choix d'une solution d'infrastructure réseau
- Cahier des charges et ses enjeux juridiques.
- Contrat de prestation de services informatiques (formation, exécution, inexécution) et ses clauses spécifiques
- Responsabilité civile et pénale de l’administrateur système et réseau

### Bloc 3, option SISR : Cybersécurité des services informatiques (unité U7, épreuve E7)

Les savoirs de B3.1 à B3.4 sont communs aux deux options et forment une seule liste ; B3.5 (propre à SISR) a les siens.

#### B3.1 Protéger les données à caractère personnel

| Code | Compétence détaillée |
|---|---|
| B3.1.a | Recenser les traitements sur les données à caractère personnel au sein de l’organisation |
| B3.1.b | Identifier les risques liés à la collecte, au traitement, au stockage et à la diffusion des données à caractère personnel |
| B3.1.c | Appliquer la réglementation en matière de collecte, de traitement et de conservation des données à caractère personnel |
| B3.1.d | Sensibiliser les utilisateurs à la protection des données à caractère personnel |

Indicateurs de performance :
- La collecte, le traitement et la conservation des données à caractère personnel sont effectués conformément à la réglementation en vigueur.
- La charte informatique contient des dispositions destinées à protéger les données à caractère personnel.
- Des supports de communication pertinents sont accessibles et adaptés aux utilisateurs.
- Le recensement des traitements des données à caractère personnel est exhaustif.
- Des moyens de protection sont mis en place pour garantir la confidentialité et l’intégrité des données à caractère personnel en tenant compte des risques identifiés.

#### B3.2 Préserver l'identité numérique de l’organisation

| Code | Compétence détaillée |
|---|---|
| B3.2.a | Protéger l’identité numérique d’une organisation |
| B3.2.b | Déployer les moyens appropriés de preuve électronique |

Indicateurs de performance :
- L’identité numérique de l’organisation est protégée en s’appuyant sur des moyens techniques et juridiques.
- La preuve électronique est déployée de manière sécurisée et dans le respect de la législation.

#### B3.3 Sécuriser les équipements et les usages des utilisateurs

| Code | Compétence détaillée |
|---|---|
| B3.3.a | Informer les utilisateurs sur les risques associés à l’utilisation d’une ressource numérique et promouvoir les bons usages à adopter |
| B3.3.b | Identifier les menaces et mettre en œuvre les défenses appropriées |
| B3.3.c | Gérer les accès et les privilèges appropriés |
| B3.3.d | Vérifier l’efficacité de la protection |

Indicateurs de performance :
- Des supports de communication interne sont accessibles aux utilisateurs et adaptés à leurs destinataires.
- Les outils de défense mis en œuvre permettent de prévenir les menaces identifiées : - l’accès physique au terminal et à ses données est sécurisé ; - les applications installées sont vérifiées par des procédures automatisées et des logiciels de sécurité ; - les flux réseaux sont identifiés et sécurisés.
- Les accès et privilèges respectent les règles organisationnelles : - les utilisateurs sont authentifiés ; - les habilitations sont configurées ; - l’accès aux données est contrôlé ; - les privilèges sont restreints.
- L’efficacité de la protection mise en œuvre est évaluée.

#### B3.4 Garantir la disponibilité, l’intégrité et la confidentialité des services informatiques et des données de l’organisation face à des cyberattaques

| Code | Compétence détaillée |
|---|---|
| B3.4.a | Caractériser les risques liés à l’utilisation malveillante d’un service informatique |
| B3.4.b | Recenser les conséquences d’une perte de disponibilité, d’intégrité ou de confidentialité |
| B3.4.c | Identifier les obligations légales qui s’imposent en matière d’archivage et de protection des données de l’organisation |
| B3.4.d | Organiser la collecte et la conservation des preuves numériques |
| B3.4.e | Appliquer les procédures garantissant le respect des obligations légales |

Indicateurs de performance :
- Les risques associés à l’utilisation malveillante d’un service informatique sont caractérisés.
- Les conséquences des actes malveillants sur un service informatique sont identifiées.
- Les obligations légales en matière d’archivage et de protection des données sont identifiées et respectées.
- Les preuves numériques sont conservées de manière sécurisée et dans le respect de la législation.
- Des procédures garantissant le respect des obligations légales sont opérationnelles et appliquées : - un schéma présentant la segmentation du réseau est disponible ; - les principes de mise en œuvre des contrôles des connexions aux réseaux sont validés ; - l'authentification et la confidentialité des échanges sont vérifiées ; - la sécurité de l'administration est prise en compte ; - les accès physiques et logiques à un serveur ou à un service sont vérifiés en fonction des habilitations et des privilèges définis ; - les accès aux données sont contrôlés à chaque étape d’une transaction ; - les systèmes et les applications sont actualisés en fonction des alertes de sécurité ; - les vulnérabilités connues sont contrôlées.

#### Savoirs communs à B3.1, B3.2, B3.3 et B3.4

Savoirs technologiques :
- Typologie des risques et leurs impacts.
- Principes de la sécurité : disponibilité, intégrité, confidentialité, preuve.
- Sécurité et sûreté : périmètre respectif.
- Sécurité des terminaux utilisateurs et de leurs données : principes et outils.
- Authentification, privilèges et habilitations des utilisateurs : principes et techniques.
- Gestion des droits d’accès aux données : principes et techniques.
- Sécurité des communications numériques : rôle des protocoles, segmentation, administration, restriction physique et logique.
- Protection et archivage des données : principes et techniques.
- Chiffrement, authentification et preuve : principes et techniques.
- Sécurité des applications Web : risques, menaces et protocoles.
- Outils de contrôle de la sécurité : plans de secours, traçabilité et audit technique.

Savoirs économiques, juridiques et managériaux :
- Les données à caractère personnel : définition, réglementation, rôle de la CNIL.
- L’identité numérique de l’organisation : risques et protection juridique.
- Droit de la preuve électronique.
- La sécurité des équipements personnels des utilisateurs et de leurs usages : prise en compte des nouvelles modalités de travail, rôle de la charte informatique.
- Les risques des cyberattaques pour l’organisation : économique, juridique, atteinte à l’identité de l’entreprise.
- Obligations légales de notification en cas de faille de sécurité.
- Réglementation en matière de lutte contre la fraude informatique : infractions, sanctions.
- Les organisations de lutte contre la cybercriminalité.

#### B3.5 Assurer la cybersécurité d’une infrastructure réseau, d’un système, d’un service

| Code | Compétence détaillée |
|---|---|
| B3.5.a | Participer à la vérification des éléments contribuant à la sûreté d’une infrastructure informatique |
| B3.5.b | Prendre en compte la sécurité dans un projet de mise en œuvre d’une solution d’infrastructure |
| B3.5.c | Mettre en œuvre et vérifier la conformité d’une infrastructure à un référentiel, une norme ou un standard de sécurité |
| B3.5.d | Prévenir les attaques |
| B3.5.e | Détecter les actions malveillantes |
| B3.5.f | Analyser les incidents de sécurité, proposer et mettre en œuvre des contre-mesures |

Indicateurs de performance :
- Les dispositifs participant à la disponibilité sont validés (les éléments critiques sont résilients, la charge est répartie efficacement, la qualité des services sensibles est assurée).
- Les failles potentielles sont identifiées grâce à une activité de veille sur les vulnérabilités.
- Les bonnes pratiques de sécurité sont prises en compte.
- Les éléments de sécurité de l’architecture sont conformes et documentés.
- Les exigences de sécurité sont prises en compte dans le projet de mise en en œuvre d’une solution d’infrastructure.
- Les dispositifs de détection et de protection des attaques sont opérationnels.
- Les processus de résolution d’un incident ou d’un problème sont respectés.
- Le compte rendu d’intervention est clair et explicite.
- Les contre-mesures mises en place corrigent et préviennent les incidents de sécurité
- Les contre-mesures sont documentées de manière à en assurer le suivi.
- La communication écrite et orale est adaptée à l’interlocuteur.

Savoirs technologiques :
- Sûreté des infrastructures réseaux : bonnes pratiques, normes et standards.
- Cybersécurité : bonnes pratiques, normes et standards.
- Technologies et équipements de la sécurité informatique des infrastructures réseau, systèmes et services.
- Outils de sécurité : prévention et détection des attaques, gestion d’incidents.

Savoirs économiques, juridiques et managériaux :
- Responsabilité civile et pénale de l’administrateur système et réseau.

## (c) Découpage : 39 cours

Chaque cours est au format standard d'Uptime (`STANDARD.md`, `tools/CREATION.md`, `tools/PEDAGO.md`) : 12 chapitres, 8 missions.
L'ordre du tableau est l'ordre pédagogique : un cours ne suppose connus que ceux qui le précèdent.

### Première année, semestre 1 : partir de zéro (tronc commun)

| # | id | Titre | Bloc | Compétences | Notions | Simulateur ou console | Moteur à copier |
|---|---|---|---|---|---|---|---|
| 1 | `btsposte` | L'ordinateur, de zéro | 1 | B1.1.a, B1.2.c | Ce qu'il y a dans un PC et dans un serveur, mémoire et stockage, octets et unités, binaire et hexadécimal utiles, démarrage, périphériques, terminaux mobiles, système informatique | Console « atelier » (monter un PC, lire une fiche technique, trouver la pièce en panne) | Console neuve ; habillage de `itam` |
| 2 | `btswin` | Windows : fichiers, comptes et réglages | 1 | B1.1.c, B1.2.b, B1.2.c | Bureau, fichiers et extensions, installation d'applications, comptes locaux, droits simples, gestionnaire des tâches, observateur d'événements, premières commandes | Bureau Windows simulé et invite de commandes | `winsrv` (terminal), `intune` (poste) |
| 3 | `btsreseau` | Le réseau, de zéro | 1 | B1.2.b | Câble, switch, box, adresse MAC, adresse IP, DHCP, DNS et HTTP vus par l'utilisateur, modèles OSI et TCP/IP, câblage et fibre, périmètres | Schéma animé, `ipconfig`, `ping`, `arp`, `nslookup`, `tracert`, lecteur de trames simple | `netsvc`, `l2` |
| 4 | `btsip` | Adresses IP, masques et premières routes | 1 | B1.2.b, B2.1.b | Binaire appliqué à l'IP, masque, réseau, diffusion, découpage simple, passerelle, table de routage, IPv6 pour débuter, plan d'adressage et de nommage | Calculateur à manipuler, postes et routeur au terminal | `ospf` (routeur), `ipv6` |
| 5 | `btslinux` | Linux : premières commandes | 1 | B1.1.c, B1.2.b | Terminal, arborescence, fichiers, aide, comptes et groupes, `chmod`, paquets, services, SSH pour se connecter | Terminal bash Debian | `linux` |
| 6 | `btsusages` | Menaces et bons usages | 3 | B3.3.a, B3.3.b, B3.3.d | Hameçonnage, mots de passe et gestionnaire, double authentification, antivirus, mises à jour, clé USB, télétravail, affiche et message de sensibilisation, mesurer l'effet d'une campagne | Messagerie et poste à trier, console de campagne | `email`, `edr` |
| 7 | `btsparc` | Gérer le parc informatique | 1 | B1.1.a, B1.1.b, B1.1.f | Inventaire automatique et manuel, cycle de vie, licences, contrats, acteurs du marché, normes et standards, charte informatique et contrôle de son respect | Console de type GLPI, partie parc | `itam` |
| 8 | `btssupport` | Le centre de services : du ticket à la solution | 1 | B1.2.a, B1.2.b, B1.2.c | Accueil, qualification, impact et urgence, diagnostic par étapes, prise en main à distance, escalade, base de connaissances, SLA, compte rendu | Console de type GLPI, partie tickets, et postes à dépanner | `itil`, `itam` |
| 9 | `btsprog` | Premiers programmes | 1 | B1.2.c | Variables, conditions, boucles, listes, dictionnaires, fonctions, procédures, objets utilisés, lire un message d'erreur, corriger une petite application | Éditeur et interpréteur d'un sous-ensemble de Python, exécution pas à pas | `encprog` s'il convient une fois publié, sinon interpréteur neuf |
| 10 | `btsweb` | Le site de l'organisation | 1 | B1.3.a, B1.3.b, B1.3.c | HTML, CSS, un peu de JavaScript, CMS, charte graphique, référencement, mesure d'audience, accessibilité, mentions légales, droit d'auteur, e-réputation | Éditeur avec aperçu dans une iframe isolée, CMS simulé | Console neuve ; structure de `m365` (pages) |
| 11 | `btssql` | Des données et un site : SQL | 1 | B1.2.c, B1.3.c | Tables, clés, `SELECT`, `JOIN`, `INSERT`, `UPDATE`, SGBD, comptes de base, page web qui lit une base, injection SQL expliquée | Terminal SQL et page web reliée à la base | `db` (`sim-sql.js`) |
| 12 | `btsrgpd` | Protéger les données personnelles | 3 | B3.1.a, B3.1.b, B3.1.c, B3.1.d | Donnée personnelle et sensible, RGPD, CNIL, registre des traitements, base légale, durées, droits des personnes, violation et notification, sensibilisation | Console « registre » et traitement de demandes | `compliance` |
| 13 | `btsidentite` | Identité numérique et preuve électronique | 3 | B1.3.a, B3.2.a, B3.2.b | Nom de domaine, usurpation, SPF, DKIM et DMARC pour débuter, empreinte, chiffrement, certificat, HTTPS, signature électronique, horodatage, valeur d'une preuve | Navigateur et certificats, zone DNS, outil de signature | `pki`, `email` |
| 14 | `btsveille` | Apprendre, faire sa veille, se présenter | 1 | B1.6.a, B1.6.b, B1.6.c, B1.6.d | Métiers, environnement d'apprentissage, sources fiables, flux RSS, alertes, fiche de veille, CV, lettre, profil professionnel, début du portfolio | Lecteur de flux, éditeur de CV et de portfolio | `lead` (formulaires), console neuve |

### Première année, semestre 2 : premiers services et premiers équipements

| # | id | Titre | Bloc | Compétences | Notions | Simulateur ou console | Moteur à copier |
|---|---|---|---|---|---|---|---|
| 15 | `btsdroits` | Comptes, groupes et droits dans un domaine | 1 | B1.1.c, B2.2.a, B3.3.c | Annuaire, domaine, utilisateurs, groupes, partages, droits NTFS, moindre privilège, arrivée et départ d'un salarié | Consoles Active Directory et serveur de fichiers, PowerShell simple | `winsrv`, `ad` |
| 16 | `btsservices` | Installer les services du réseau | 2 | B1.2.b, B1.5.b, B2.2.a, B2.2.e | Client et serveur, ports, DHCP, DNS, web, transfert de fichiers, NTP, installer, tester depuis un poste, lire un journal | Terminal Linux et Windows, postes clients | `netsvc`, `linux` |
| 17 | `btsvlan` | Commutateurs et VLAN | 2 | B2.1.e, B2.2.a, B2.3.a | Interface d'un switch, enregistrer sa configuration, VLAN, trunk, routage entre VLAN, boucle et spanning tree, agrégation, SSH sur l'équipement | CLI de switch et de routeur, maquette | `l2` |
| 18 | `btsvirtu` | Machines virtuelles | 2 | B2.1.e, B2.2.a, B2.3.a | Hyperviseur, VM, disque et réseau virtuels, instantané, modèle, maquette de test, ressources | Console Proxmox VE et terminal | `virtu` |
| 19 | `btssauve` | Sauvegarder, restaurer, reprendre | 1 | B1.1.d, B1.1.e, B2.2.b | RAID, supports, complète, incrémentielle, différentielle, 3-2-1, hors ligne, RPO et RTO expliqués, test de restauration, PCA et PRA, vérifier un plan | Console de sauvegarde et terminal | `backup`, `storage`, `bcp` |
| 20 | `btsscript` | Premiers scripts d'administration | 2 | B1.2.b, B2.3.b | Bash puis PowerShell, variables, boucles, fichier CSV, création de comptes, tâche planifiée, journal d'un script, test à blanc | Deux terminaux et éditeur | `linux`, `powershell` |
| 21 | `btsprojet` | Travailler en mode projet | 1 | B1.4.a, B1.4.b, B1.4.c | Besoin, périmètre, tâches, Gantt, tableau Kanban, sprint, risques, indicateurs, écarts, compte rendu, livrables | Console de projet (Gantt et Kanban) | `project` |
| 22 | `btsdeploy` | Mettre un service à disposition | 1 | B1.5.a, B1.5.b, B1.5.c, B2.2.d, B2.2.e, B2.2.f | Cahier de tests, intégration et acceptation, pilote, déploiement de postes par image et de logiciels, retour arrière, procédure, guide utilisateur, formation | Console de déploiement de postes, cahier de recette | `intune`, `winsrv` |
| 23 | `btsrisque` | Risques, obligations et preuves | 3 | B3.4.a, B3.4.b, B3.4.c, B3.4.d, B3.4.e | Disponibilité, intégrité, confidentialité, preuve, menaces et impacts, fraude informatique et sanctions, archivage, collecte et conservation des preuves, organismes d'aide | Console d'analyse de risque, coffre de preuves | `risk`, `compliance` |

### Deuxième année : concevoir, exploiter et défendre

| # | id | Titre | Bloc | Compétences | Notions | Simulateur ou console | Moteur à copier |
|---|---|---|---|---|---|---|---|
| 24 | `btsconcevoir` | Concevoir une solution | 2 | B2.1.a, B2.1.b, B2.1.c, B2.1.d, B2.1.e, B2.1.f | Lire un cahier des charges, exigences, impact, comparer trois solutions, coût de possession, contrat et responsabilités, environnement, schéma, plan d'adressage, spécifications, plan de tests | Console « dossier de choix » et éditeur de schéma réseau | `project`, `budget` |
| 25 | `btsroutage` | Routage, NAT et listes de filtrage | 2 | B2.1.b, B2.2.a, B2.3.d | Routes statiques, OSPF simple, NAT et PAT, ACL, redondance de passerelle présentée, méthode de panne | CLI de routeur | `ospf`, `encsvc`, `encaaa` |
| 26 | `btsparefeu` | Pare-feu, DMZ et proxy | 3 | B3.3.b, B3.4.e, B3.5.b, B3.5.d | Zones, règles, ordre, journal, DMZ, publication d'un site, proxy et filtrage, schéma de segmentation | Console de pare-feu à zones et terminal de test | `ngfw` |
| 27 | `btsvpn` | Relier les sites et les télétravailleurs | 3 | B2.2.a, B2.3.a, B3.5.d | Tunnel, chiffrement, IPsec entre deux sites, WireGuard ou équivalent pour les nomades, bastion, bureau à distance sûr | CLI et console, capture avant et après chiffrement | `vpn` |
| 28 | `btswifi` | Wi-Fi, mobiles et accès au réseau | 3 | B2.2.a, B3.3.c, B3.5.d | Radio, canaux, WPA2 et WPA3, réseau invités, RADIUS, 802.1X, gestion d'une flotte mobile, appareils personnels | Console de contrôleur Wi-Fi, switch et RADIUS | `wifi`, `nac`, `intune` |
| 29 | `btssrvlin` | Serveurs Linux en production | 2 | B2.2.a, B2.3.a, B2.3.c, B2.3.d | Serveur web et TLS, base de données, volumes, services, journaux, SSH par clé, mises à jour, disque plein, documentation | Terminal Linux complet | `linux`, `db`, `storage` |
| 30 | `btssrvwin` | Windows Server au quotidien | 2 | B2.2.a, B2.2.f, B2.3.a, B2.3.b, B3.3.c | GPO, serveur de fichiers, quotas, DFS, mises à jour, administration à distance, second contrôleur de domaine, scripts PowerShell | Consoles Windows Server et PowerShell | `winsrv`, `powershell`, `ad` |
| 31 | `btssuperv` | Superviser : sondes, journaux et alertes | 2 | B2.3.c, B2.3.e | SNMP, indicateurs, seuils, criticité, notifications, syslog centralisé, tableau de bord, métrologie, taux de disponibilité | Console Centreon et terminal | `supervision`, `siem` |
| 32 | `btsha` | Tolérer la panne et répartir la charge | 2 | B2.1.d, B2.2.b, B2.3.e, B3.5.a | Point unique de défaillance, agrégation, VRRP, cluster, réplication, répartiteur HAProxy, mode dégradé, tests de bascule, migration sans coupure | Terminal, page de statistiques, cluster | `ha`, `virtu` |
| 33 | `btsqos` | Qualité de service et téléphonie IP | 2 | B2.1.d, B2.2.c, B2.3.e | Débit, latence, gigue, perte, marquage, files, téléphonie SIP, VLAN voix, mesurer avant et après | CLI de switch et de routeur, mesures d'appel | `qos` |
| 34 | `btsauto` | Automatiser avec Ansible et Git | 2 | B2.2.d, B2.2.f, B2.3.b | Inventaire, YAML, playbook, idempotence, modèles, gestion des configurations, Git, relecture, documentation versionnée | Terminal Ansible et dépôt Git | `cicd`, `auto` |
| 35 | `btscloud` | Cloud et conteneurs | 2 | B2.1.c, B2.2.a, B2.2.f | IaaS, PaaS, SaaS, responsabilité partagée, facture, réseau et VM cloud, image et conteneur, Compose | Portail cloud et terminal Docker | `azure`, `cloud101`, `containers` |
| 36 | `btsdepan` | Dépanner : incidents et problèmes | 2 | B2.1.f, B2.2.d, B2.2.e, B2.3.d, B2.3.e | Méthode par couches, hypothèses, incident contre problème, cause racine, escalade, rapport adapté au destinataire, tests après correction ; pannes mêlant réseau, système et service | Infrastructure complète en panne (switch, routeur, serveurs, postes) | `l2`, `netsvc`, `itil` |
| 37 | `btsdurcir` | Durcir et vérifier la conformité | 3 | B3.3.d, B3.4.e, B3.5.a, B3.5.b, B3.5.c | Surface d'attaque, guide d'hygiène de l'ANSSI, référentiels CIS, avis du CERT-FR, scan de vulnérabilités, correctifs, écarts, plan d'action | Scanner, terminal et rapport d'audit | `vuln`, `edr`, `linux` |
| 38 | `btsdetect` | Détecter une attaque | 3 | B3.5.d, B3.5.e | Analyse de trames, IDS et IPS, signature et comportement, pot de miel, corrélation de journaux, faux positif, règle de détection | Lecteur de trames, IDS, console SIEM | `siem`, `encassur` ; lecteur et IDS neufs |
| 39 | `btsreponse` | Répondre à un incident de sécurité | 3 | B3.4.d, B3.5.e, B3.5.f | Qualifier, isoler, préserver les preuves, chronologie, contre-mesures, reprise, notification, compte rendu pour la direction et pour l'équipe technique | Console d'incident et terminal | `incident`, `ransomware` |

### Pourquoi 39 cours
- **Le programme est large.** 60 compétences détaillées, et trois métiers différents : support, administration, cybersécurité. ENCOR tient en 14 cours
  parce que l'apprenant y connaît déjà les réseaux. Ici, tout est à construire.
- **Répartition** : bloc 1, 15 cours ; bloc 2, 14 ; bloc 3, 10. Par période : 14 au premier semestre, 9 au deuxième, 16 en deuxième année.
- **Le départ de zéro coûte 5 cours** (`btsposte`, `btswin`, `btsreseau`, `btsip`, `btslinux`) que le parcours responsable d'infra n'a pas.
- **Plus de cours n'apporterait rien.** Les notions avancées (BGP, VXLAN, SD-WAN, EVPN, Kubernetes, Terraform) ne sont pas nommées par le référentiel : l'apprenant
  les trouvera dans le parcours responsable d'infra.
- **Durée pour l'apprenant** : les cours actuels annoncent 394 minutes en médiane (44 cours mesurés). À ce rythme, 39 cours font environ 256 heures, pour 780 heures
  officielles de blocs professionnels. Uptime complète donc la formation, il ne la remplace pas.
- **Poids** : les cours existants pèsent le plus souvent de 400 à 740 Ko. Compter environ 20 Mo pour 39 cours, chargés un par un.

**Si l'équipe veut réduire** à 33 cours, six fusions sont possibles, au prix de cours plus denses pour un débutant :
`btsreseau` et `btsip` ; `btsweb` et `btssql` ; `btsrgpd` et `btsidentite` ; `btsvirtu` et `btscloud` ; `btsscript` et `btsauto` ;
`btsdetect` et `btsreponse`. Avis : ne pas fusionner la première paire, c'est là que les débutants décrochent.

### Ordre de fabrication proposé
1. **Pilote, 3 cours** : `btsposte` (console sans terminal), `btsreseau` (schéma et commandes), `btslinux` (terminal). À faire essayer par un vrai débutant avant de continuer.
2. **Premier semestre** : les 11 autres cours, et la section dans l'application.
3. **Deuxième semestre** : 9 cours, puis le module E5 (utile dès le premier stage).
4. **Deuxième année** : 16 cours, puis les modules E6 et E7.

### Moteurs à construire
Aucun moteur de cours ne simule aujourd'hui les outils suivants (recherche par nom dans les fichiers `engine`, `sim` et `console`) : lecteur de trames
graphique, IDS, CMS, déploiement de postes par image, pare-feu open source. Il faut aussi un bureau Windows pour débutant, un interpréteur
Python simple et un éditeur de schéma réseau. Construire chacun **une fois**, dans le premier cours qui en a besoin, puis le copier.

| Moteur neuf | Premier cours | Copié ensuite dans |
|---|---|---|
| Bureau Windows pour débutant | `btswin` | `btsusages`, `btssupport`, `btsdepan` |
| Lecteur de trames | `btsreseau` | `btsvpn`, `btsdetect`, module E7 |
| Console de type GLPI (à partir d'`itam` et `itil`) | `btsparc` | `btssupport`, `btsdepan` |
| Interpréteur Python simple | `btsprog` | aucun |
| Éditeur web, aperçu et CMS | `btsweb` | `btssql` |
| Déploiement de postes | `btsdeploy` | aucun |
| Éditeur de schéma réseau | `btsconcevoir` | module E6 |
| IDS | `btsdetect` | `btsreponse` |

### Table de couverture
Les 60 compétences détaillées sont couvertes chacune par au moins un cours. 29 ne le sont que par un seul : ce cours doit donc les traiter à fond.

| Code | Compétence détaillée | Cours |
|---|---|---|
| B1.1.a | Recenser et identifier les ressources numériques | `btsposte`, `btsparc` |
| B1.1.b | Exploiter des référentiels, normes et standards adoptés par le prestataire informatique | `btsparc` |
| B1.1.c | Mettre en place et vérifier les niveaux d’habilitation associés à un service | `btswin`, `btslinux`, `btsdroits` |
| B1.1.d | Vérifier les conditions de la continuité d’un service informatique | `btssauve` |
| B1.1.e | Gérer des sauvegardes | `btssauve` |
| B1.1.f | Vérifier le respect des règles d’utilisation des ressources numériques | `btsparc` |
| B1.2.a | Collecter, suivre et orienter des demandes | `btssupport` |
| B1.2.b | Traiter des demandes concernant les services réseau et système, applicatifs | `btswin`, `btsreseau`, `btsip`, `btslinux`, `btssupport`, `btsservices`, `btsscript` |
| B1.2.c | Traiter des demandes concernant les applications | `btsposte`, `btswin`, `btssupport`, `btsprog`, `btssql` |
| B1.3.a | Participer à la valorisation de l’image de l’organisation sur les médias numériques en tenant compte du cadre juridique et des enjeux économiques | `btsweb`, `btsidentite` |
| B1.3.b | Référencer les services en ligne de l’organisation et mesurer leur visibilité | `btsweb` |
| B1.3.c | Participer à l’évolution d’un site Web exploitant les données de l’organisation | `btsweb`, `btssql` |
| B1.4.a | Analyser les objectifs et les modalités d’organisation d’un projet | `btsprojet` |
| B1.4.b | Planifier les activités | `btsprojet` |
| B1.4.c | Évaluer les indicateurs de suivi d’un projet et analyser les écarts | `btsprojet` |
| B1.5.a | Réaliser les tests d’intégration et d’acceptation d’un service | `btsdeploy` |
| B1.5.b | Déployer un service | `btsservices`, `btsdeploy` |
| B1.5.c | Accompagner les utilisateurs dans la mise en place d’un service | `btsdeploy` |
| B1.6.a | Mettre en place son environnement d’apprentissage personnel | `btsveille` |
| B1.6.b | Mettre en œuvre des outils et stratégies de veille informationnelle | `btsveille` |
| B1.6.c | Gérer son identité professionnelle | `btsveille` |
| B1.6.d | Développer son projet professionnel | `btsveille` |
| B2.1.a | Analyser un besoin exprimé et son contexte juridique | `btsconcevoir` |
| B2.1.b | Étudier l’impact d’une évolution d’un élément d’infrastructure sur le système informatique | `btsip`, `btsconcevoir`, `btsroutage` |
| B2.1.c | Élaborer un dossier de choix d’une solution d’infrastructure et rédiger les spécifications techniques | `btsconcevoir`, `btscloud` |
| B2.1.d | Choisir les éléments nécessaires pour assurer la qualité et la disponibilité d’un service | `btsconcevoir`, `btsha`, `btsqos` |
| B2.1.e | Maquetter et prototyper une solution d’infrastructure permettant d’atteindre la qualité de service attendue | `btsvlan`, `btsvirtu`, `btsconcevoir` |
| B2.1.f | Déterminer et préparer les tests nécessaires à la validation de la solution d’infrastructure retenue | `btsconcevoir`, `btsdepan` |
| B2.2.a | Installer et configurer des éléments d’infrastructure | `btsdroits`, `btsservices`, `btsvlan`, `btsvirtu`, `btsroutage`, `btsvpn`, `btswifi`, `btssrvlin`, `btssrvwin`, `btscloud` |
| B2.2.b | Installer et configurer des éléments nécessaires pour assurer la continuité des services | `btssauve`, `btsha` |
| B2.2.c | Installer et configurer des éléments nécessaires pour assurer la qualité de service | `btsqos` |
| B2.2.d | Rédiger ou mettre à jour la documentation technique et utilisateur d’une solution d’infrastructure | `btsdeploy`, `btsauto`, `btsdepan` |
| B2.2.e | Tester l’intégration et l’acceptation d’une solution d’infrastructure | `btsservices`, `btsdeploy`, `btsdepan` |
| B2.2.f | Déployer une solution d’infrastructure | `btsdeploy`, `btssrvwin`, `btsauto`, `btscloud` |
| B2.3.a | Administrer sur site et à distance des éléments d’une infrastructure | `btsvlan`, `btsvirtu`, `btsvpn`, `btssrvlin`, `btssrvwin` |
| B2.3.b | Automatiser des tâches d’administration | `btsscript`, `btssrvwin`, `btsauto` |
| B2.3.c | Gérer des indicateurs et des fichiers d’activité des éléments d’une infrastructure | `btssrvlin`, `btssuperv` |
| B2.3.d | Identifier, qualifier, évaluer et réagir face à un incident ou à un problème | `btsroutage`, `btssrvlin`, `btsdepan` |
| B2.3.e | Évaluer, maintenir et améliorer la qualité d’un service | `btssuperv`, `btsha`, `btsqos`, `btsdepan` |
| B3.1.a | Recenser les traitements sur les données à caractère personnel au sein de l’organisation | `btsrgpd` |
| B3.1.b | Identifier les risques liés à la collecte, au traitement, au stockage et à la diffusion des données à caractère personnel | `btsrgpd` |
| B3.1.c | Appliquer la réglementation en matière de collecte, de traitement et de conservation des données à caractère personnel | `btsrgpd` |
| B3.1.d | Sensibiliser les utilisateurs à la protection des données à caractère personnel | `btsrgpd` |
| B3.2.a | Protéger l’identité numérique d’une organisation | `btsidentite` |
| B3.2.b | Déployer les moyens appropriés de preuve électronique | `btsidentite` |
| B3.3.a | Informer les utilisateurs sur les risques associés à l’utilisation d’une ressource numérique et promouvoir les bons usages à adopter | `btsusages` |
| B3.3.b | Identifier les menaces et mettre en œuvre les défenses appropriées | `btsusages`, `btsparefeu` |
| B3.3.c | Gérer les accès et les privilèges appropriés | `btsdroits`, `btswifi`, `btssrvwin` |
| B3.3.d | Vérifier l’efficacité de la protection | `btsusages`, `btsdurcir` |
| B3.4.a | Caractériser les risques liés à l’utilisation malveillante d’un service informatique | `btsrisque` |
| B3.4.b | Recenser les conséquences d’une perte de disponibilité, d’intégrité ou de confidentialité | `btsrisque` |
| B3.4.c | Identifier les obligations légales qui s’imposent en matière d’archivage et de protection des données de l’organisation | `btsrisque` |
| B3.4.d | Organiser la collecte et la conservation des preuves numériques | `btsrisque`, `btsreponse` |
| B3.4.e | Appliquer les procédures garantissant le respect des obligations légales | `btsrisque`, `btsparefeu`, `btsdurcir` |
| B3.5.a | Participer à la vérification des éléments contribuant à la sûreté d’une infrastructure informatique | `btsha`, `btsdurcir` |
| B3.5.b | Prendre en compte la sécurité dans un projet de mise en œuvre d’une solution d’infrastructure | `btsparefeu`, `btsdurcir` |
| B3.5.c | Mettre en œuvre et vérifier la conformité d’une infrastructure à un référentiel, une norme ou un standard de sécurité | `btsdurcir` |
| B3.5.d | Prévenir les attaques | `btsparefeu`, `btsvpn`, `btswifi`, `btsdetect` |
| B3.5.e | Détecter les actions malveillantes | `btsdetect`, `btsreponse` |
| B3.5.f | Analyser les incidents de sécurité, proposer et mettre en œuvre des contre-mesures | `btsreponse` |

## (d) Aides aux épreuves E5, E6 et E7

Trois modules, à côté des cours. Ils n'ont **pas** la forme « 12 chapitres, 8 missions » : ce sont des outils et des entraînements, proches de
l'examen blanc ENCOR (`app/exam.js`, `tools/certif/EXAMEN.md`). Tous les contenus sont originaux : **aucun sujet officiel recopié, traduit ou reformulé**.

### Module E5 : portfolio et oral
- **Tableau de synthèse** : saisie des réalisations (intitulé, période, productions, compétences du bloc 1). L'outil signale les compétences non couvertes.
  Rappel visible : le document à rendre est le modèle officiel de la session.
- **Fiche de réalisation guidée** : contexte, besoin, ce que **j'ai** fait, preuves, difficultés, résultat. L'outil repère un « on » sans contribution personnelle.
- **Liste de contrôle du portfolio** : accessible en ligne sans compte, liens valides, attestations signées, aucune donnée confidentielle de l'entreprise ni donnée personnelle d'un tiers.
- **Oral** : plan de 10 minutes avec chronomètre, puis 30 minutes de questions tirées d'une banque d'au moins 80 questions, 10 au moins par compétence du bloc 1. Pour chaque
  question : ce que le jury cherche, une réponse faible, une réponse solide, et une auto-évaluation sur les niveaux de la grille.
- **Exemples** : trois portfolios fictifs (alternance, stage, reconversion), signalés comme fictifs. Ils servent de modèle de méthode, pas de texte à copier.

### Module E6 : réalisations et épreuve pratique
- **Fiche descriptive guidée** : toutes les rubriques du modèle, couverture du bloc 2 sur les deux réalisations, liste de contrôle de l'annexe II.E.
- **Idées de réalisations** à monter **pour de vrai** (matériel ou machines virtuelles), avec le matériel nécessaire et les compétences visées.
- **10 épreuves d'entraînement** au vrai rythme : 30 min, 20 min, 1 h, 20 min. Une expression de besoins, un entretien (questions à choix ou réponse libre puis corrigé),
  la réalisation dans un simulateur, la recette avec objectifs vérifiés par l'état. Thèmes : VLAN et routage, DHCP et DNS, annuaire et droits, déploiement, sauvegarde,
  supervision, haute disponibilité, VPN, pare-feu et DMZ, script.
- **Version courte** de 25 minutes pour s'exercer souvent. **Questions de jury** : au moins 60.

### Module E7 : études de cas
- **6 sujets complets** originaux, 4 heures, 80 points, deux ou trois dossiers, documents fournis (schéma, configurations, journaux, contrat, extrait de texte de loi).
  Chacun dans une organisation fictive différente : mairie, clinique, coopérative agricole, école, transporteur, association sportive.
- **15 cas courts** de 30 à 40 minutes, un thème chacun, à faire pendant l'année.
- **Correction** : réponse attendue, barème par compétence, erreurs fréquentes. Les réponses rédigées sont **auto-évaluées** avec une grille : l'application ne prétend pas les noter.
  Les réponses fermées (règle de filtrage, ligne de journal, adresse) sont vérifiées automatiquement.
- **Méthode** : lire un dossier documentaire, gérer 4 heures, justifier, rédiger une réponse de trois lignes. Bilan par compétence, avec renvoi vers les cours.
- **Forme** : suivre les recommandations aux auteurs résumées en (a), avec un vocabulaire métier expliqué et des questions indépendantes entre elles.
- Chaque sujet couvre les cinq compétences du bloc 3, savoirs juridiques compris.

## (e) Dans l'application

### Données (`catalog.js`)
On garde le mécanisme `tracks` : un cours qui porte `track` sort du parcours responsable d'infra (`M.infra`). On ajoute une nature et des années.

```js
{ id: 'sisr', kind: 'diplome', name: 'BTS SIO', exam: 'SISR', vendor: 'Diplôme national', hue: 24,
  desc: '…', note: 'Préparation indépendante, écrite à partir du référentiel officiel.', needs: [],
  years: [{ id: 'a1', name: 'Première année' }, { id: 'a2', name: 'Deuxième année' }],
  domains: [ // un domaine = un bloc de compétences ; poids = coefficient de l'épreuve
    { id: 'b1', n: 'Bloc 1', name: 'Support et mise à disposition de services', weight: 4, exam: 'E5' },
    { id: 'b2', n: 'Bloc 2', name: 'Administration des systèmes et des réseaux', weight: 4, exam: 'E6' },
    { id: 'b3', n: 'Bloc 3', name: 'Cybersécurité des services informatiques', weight: 4, exam: 'E7' } ] }

{ id: 'btsreseau', dom: 'reseau', track: 'sisr', xdom: 'b1', year: 'a1', sem: 1, comp: ['B1.2.b'], title: '…', sub: '…', status: 'soon', files: [/* 7 fichiers */] }
```

- `xdom` est le bloc principal du cours (colonne « Bloc » du découpage). `comp` liste toutes les compétences, même d'un autre bloc.
- `M.trackFrac` et `M.xdomFrac` fonctionnent sans changement : trois poids égaux donnent la moyenne des trois blocs.
- `dom` reste obligatoire (teinte et icône) : il prend l'un des six domaines existants.

### Écrans
- **Navigation** : une entrée « BTS SIO SISR », séparée de « Parcours » et de « Certifications ». Route `#bts`.
- **Page** : les trois blocs avec leur avancement et l'épreuve associée ; puis les cours **par année et par semestre**, avec un filtre par bloc ; puis les trois modules
  d'épreuve. Rappel visible sur la maquette réelle (annexe II.E).
- **Avancement par compétence** : une compétence passe « vue » quand un cours qui la porte est terminé. Ne pas parler de compétence « acquise » : seul un jury l'évalue.
- **Ordre** conseillé, non imposé, comme pour les certifications ; un bouton « Commencer ici » mène un débutant à `btsposte`.

### Points du code à adapter
| Fichier | Pourquoi |
|---|---|
| `app/views/certs.js` | La liste affiche tous les `tracks` : ne garder que ceux qui n'ont pas `kind: 'diplome'`. Les mentions « de l'examen », « Version » et les minutes ne conviennent pas à un diplôme |
| `app/views/bts.js` (nouveau) et `index.html` | Page `#bts`. Fichier à part, pour ne pas compliquer `certs.js` |
| `app/router.js` | Entrée de navigation et route ; `navKey` renvoie aujourd'hui tout cours à `track` vers « certs » |
| `app/ui.js` | `ui.upLink` et le message « cette certification » |
| `app/views/course.js`, `app/views/search.js` | Fil d'Ariane et groupe de recherche « Certifications » écrits en dur |
| `app/model.js` | Avancement par année et par compétence ; `M.trackName` lit `t.exam` : donner `exam: 'SISR'` affiche « BTS SIO SISR » |
| `app/exam.js` | Réutilisable pour les questions fermées ; les sujets E7 demandent un nouvel écran (documents à côté des réponses, brouillon conservé) |
| `tools/certif/accept.sh` | Script générique ; seul son en-tête parle de certification |

### Données personnelles
Avec un compte, la progression part sur le serveur (`app/account.js`). Un portfolio contient un nom, un employeur, des dates de stage. Proposition : garder les textes
des modules E5 et E6 **dans le navigateur seulement**, avec export et effacement, et n'envoyer au serveur que l'état d'avancement. À trancher (questions ouvertes).

## (f) Règles et brief des agents

### Règles propres à ce chantier
- Aucun sujet officiel recopié ou adapté. Les sujets passés servent à connaître le format, rien d'autre.
- Le parcours ne se présente pas comme une formation officielle et ne promet pas le diplôme. Ni logo ni marque graphique.
- Ce qui concerne l'examen (durée, coefficient, pénalité) vient de ce document. Les pénalités sont celles de la **session 2026** : l'écrire quand on les cite.
- Droit : citer le texte et sa source officielle (CNIL, Légifrance, ANSSI). Au moindre doute, le signaler au lieu d'affirmer.

### Brief des agents créateurs d'un cours BTS
Tu crées UN cours du tableau (c) dans `courses/<id>/`. Suis `tools/CREATION.md` en entier (règles absolues, finition, validation
`sh tools/level.sh <id>`, forme de la réponse), puis `tools/PEDAGO.md`. S'y ajoutent les règles suivantes, qui priment en cas de conflit.

**Ton apprenant**
- Il ne connaît rien à l'informatique. Il a suivi seulement les cours `bts` placés avant le tien. Ne suppose rien d'autre, et ne renvoie jamais à un cours du parcours
  responsable d'infra comme s'il était acquis.
- Il se sert d'un téléphone et d'un navigateur, mais ignore ce qu'est un terminal, un serveur ou une adresse. Il a peur de casser : montre tôt que le simulateur se réinitialise.

**Vocabulaire**
- Chaque mot technique, sigle ou anglicisme est expliqué à sa première apparition **dans le cours**, en une phrase simple, avec un exemple. Dix mots nouveaux au plus par chapitre.
- Ordre fixe : la situation concrète, l'image du quotidien, le mot exact, puis l'usage. Une image fausse est pire que pas d'image : dis où elle s'arrête.
- Chaque commande est décomposée la première fois : le nom, chaque option, ce qui s'affiche. Écris « tape ceci, puis Entrée » dans les premiers cours.
- Les cartes de révision reprennent tout le vocabulaire nouveau.

**Progression**
- Une seule notion nouvelle par écran. Jamais plus de deux `say` d'affilée (le standard en permet trois).
- Alterne : montrer, refaire à l'identique, refaire avec un changement, faire seul.
- Chapitre 0 : une situation de travail et un premier geste réussi en moins de deux minutes.
- Mission 1 très guidée, missions 2 à 4 avec un guidage qui diminue, missions 5 à 7 autonomes, mission 8 de synthèse. Quatre indices par mission ; le dernier donne la commande et l'explique.
- Une erreur ne bloque jamais : le message du simulateur reste fidèle à l'outil, et une aide en français l'explique à côté.

**Ludique**
- Au moins cinq mini-jeux propres au cours (le standard en demande quatre), à manipuler : brancher, trier, ranger, régler, trouver l'intrus.
- Chaque chapitre contient une action sur la console, au terminal ou dans un jeu. Un cours sans labo est refusé.
- Humour léger, jamais aux dépens du débutant.

**Univers**
- L'apprenant est en **alternance chez Aurora**, au service informatique, auprès de Léa et Hugo (centre de services) puis de Karim (DSI). Ondalis est le prestataire. On obtient ainsi les deux
  rôles du référentiel : organisation cliente et prestataire informatique.
- Il gagne en autonomie : support au premier semestre, petits services au deuxième, projets et sécurité en deuxième année.

**Référentiel**
- Traite **toutes** les compétences détaillées de ta ligne, au niveau de leur verbe : « installer », « configurer », « gérer » demandent des missions ; « identifier », « recenser »,
  « analyser » demandent des documents à exploiter ; « rédiger », « informer » demandent un écrit à produire.
- Vérifie que les indicateurs de performance concernés sont tous travaillés. Le `recap` de chaque chapitre cite les codes couverts (ex. « B1.2.a »).
- Traite aussi les savoirs juridiques et économiques rattachés à ces compétences, par un cas concret, jamais par un exposé.
- Ne déborde pas sur les compétences d'un autre cours. Reste au niveau BTS : ni expert, ni certification.

**Vers les épreuves**
- Chaque mission se termine par une trace à garder pour le portfolio : deux ou trois lignes « ce que j'ai fait, pourquoi, comment je l'ai vérifié ».
- Le dernier chapitre contient un entraînement court lié à l'épreuve du bloc : questions de jury (E5), expression de besoins (E6) ou étude de documents (E7).
- Rappelle une fois que le simulateur entraîne, mais que la réalisation présentée au jury se fait sur du matériel ou des machines réels.

**Simulateur**
- Pars d'une **copie** du moteur indiqué dans ta ligne, dans ton dossier. Ne modifie jamais le cours d'origine. Retire ce qu'un débutant n'utilise pas, mais garde les vraies erreurs de l'outil.
- Outils et versions courants en 2026, vérifiés dans la documentation publique.

**Réponse finale** : celle de `tools/CREATION.md`, plus les compétences couvertes (code, chapitre, mission), les mots introduits par chapitre et les points incertains.

### Contrôle avant publication
1. `sh tools/level.sh <id>`, puis `tools/certif/accept.sh`.
2. Relecture « débutant » par un autre agent, qui n'a droit qu'aux cours précédents : il liste chaque mot, sigle ou commande employé avant d'être expliqué. La liste doit être vide.
3. Relecture « référentiel » : chaque code de la ligne est rattaché à un chapitre et à une mission.

## (g) Décisions (Matteo, 24/12/2026, et choix de l'orchestrateur)
Matteo, 24/12 : « fais-toi confiance, travaille » : l'orchestrateur tranche seul les choix réversibles et les consigne ici.

| Sujet | Décision | Qui |
|---|---|---|
| Volume | 39 cours, pas de fusion | Matteo |
| Public | Candidat individuel, à distance. Les conseils (stage, CCF, matériel d'E6) sont écrits pour lui ; ils conviennent aussi au scolaire et à l'alternant | Matteo |
| Matériel réel | Oui : un quatrième module, « Monter son labo chez soi » (machines virtuelles, vieux PC, switch d'occasion) | Matteo |
| Portfolio | Textes des modules E5 et E6 dans le navigateur seulement, avec export et effacement. Seul l'avancement part sur le serveur | Matteo |
| Pilote | Non : tout lancer, corrections après les retours de l'équipe | Matteo |
| Option SLAM | Non : SISR seulement, rien de prévu | Matteo |
| Numéros d'épreuves | E5, E6, E7, avec une note pour l'ancienne numérotation | Orchestrateur |
| Session visée | 2027. Les pénalités et modèles cités sont ceux de 2026 : l'écrire quand on les cite | Orchestrateur |
| Seuils de `tools/level.sh` | Inchangés. Un cours sans terminal est un cours à console (`routers: {}`), déjà prévu par `tools/CREATION.md` | Orchestrateur |
| Épreuves facultatives et Pix | Rien dans l'application | Orchestrateur |
| Ordre de fabrication | Celui du tableau (c), les cours qui construisent un moteur neuf avant ceux qui le copient | Orchestrateur |
| Chromium à la publication | `accept.sh` est lancé par l'orchestrateur sans attendre qu'aucun Chromium ne tourne (16 Go, test court) ; les agents gardent la règle « un seul à la fois » | Orchestrateur |
| Relecture du semestre 1 | Deux agents (sept cours chacun) corrigent directement les mots non expliqués, puis nouvelle passe d'`accept.sh` par cours modifié ; les références de droit ne sont changées que si vérifiées sur une source officielle | Orchestrateur |
| `btswifi` | Lancé deux fois par erreur le 24/12 : version FreeRADIUS gardée, ébauche NPS abandonnée | Orchestrateur |

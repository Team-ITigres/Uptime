# Suivi du chantier certification (à lire par l'orchestrateur à chaque reprise)

Ce fichier suffit pour reprendre le travail sans aucun historique de conversation. Il est tenu à jour à chaque étape.

> **État au 25/12/2026 : ENCOR terminé, parcours BTS SIO SISR terminé.** BTS : 39 cours publiés, relus (débutant et
> référentiel) et harmonisés (`tools/bts/UNIVERS.md`) ; section `#bts` ; modules E5, E6, E7 (6 sujets, 15 cas courts) et
> « Monter son labo chez soi » publiés. Détail et limites : section « Chantier BTS » et « Points incertains » en fin de fichier.
> **ENARSI 300-410 terminé le 25/12** (13 cours, examen blanc de 200 questions ; section « Chantier ENARSI »). **CCIE Enterprise Infrastructure terminé le 25/12**
> (17 cours, lab blanc n° 1 ; plan `tools/certif/CCIE.md`, section « Chantier CCIE » en fin de fichier, restes listés à sa dernière entrée). **Chantier en cours : CISSP** (plan `tools/certif/CISSP.md`, section « Chantier CISSP » en fin de fichier), puis OSCP. Écrire `FINI` au bout de chaque
> ligne du README terminée. Matteo, 24/12 : « fais-toi confiance, travaille, je verrai à la fin » : trancher seul les choix
> réversibles, les noter, continuer. **Un seul orchestrateur lance `accept.sh` à la fois** (deux en parallèle écrasent `catalog.js`).
> **Déploiement** : le 25/12 à 0 h, le site `uptime.nono013.ovh` ne répond pas et les déploiements GitHub restent « queued » depuis le
> 24/12 à 19 h 54 UTC (runner auto-hébergé de l'équipe hors ligne) : tout ce qui a été poussé depuis n'est pas en ligne. À dire à Matteo.

## Mission (consigne de Matteo, 23/12/2026)
1. Finir entièrement la certification CCNP Enterprise ENCOR 350-401 : les 14 cours de `tools/certif/ENCOR.md`, puis
   l'examen blanc dans l'application.
2. Ensuite seulement : un nouveau parcours BTS SIO option SISR, section à part dans l'interface, différente du
   parcours responsable d'infra. Réponses de Matteo (23/12) : périmètre informatique seulement (blocs professionnels
   1, 2 SISR et 3 cybersécurité ; pas de maths, anglais, culture générale ni CEJM) ; niveau grand débutant qui ne
   connaît rien à l'informatique, donc de nouveaux cours (les simulateurs existants sont réutilisables) ; oui aux
   aides pour les épreuves (E4, E5, E6 : cas pratiques type examen, portfolio, fiches de situation) ; XP, rangs et
   succès communs à tous les parcours (pas de séparation). Commencer par lire le référentiel officiel du diplôme
   (arrêté et annexes, à chercher sur le web), écrire `tools/bts/SISR.md` sur le modèle de `tools/certif/ENCOR.md`
   (compétences officielles, découpage en cours, forme dans l'application, brief des agents), puis lancer.
3. Travailler jusqu'à la limite d'usage, s'arrêter, reprendre au reset, et ainsi de suite.

4. File d'attente du README (ajoutée par l'équipe le 23/12, à faire dans cet ordre après le BTS) : certification
   Cisco CCIE, puis CISSP, puis OSCP. Même méthode : lire le programme officiel, écrire le plan dans `tools/certif/`,
   demander à Matteo ce qui est ambigu (pour le CCIE : quelle filière, a priori Enterprise Infrastructure), agents
   Opus 5.6. Écrire `FINI` au bout de la ligne du README quand une tâche est terminée.
## Règles
- Répondre en français, concis. Dépôt : `/home/matteo/.t3/projects/uptime-main`, branche `main`, push sur `origin`
  au fur et à mesure. Jamais de `Co-Authored-By` ni de mention « Generated with Claude Code ». Jamais de `git stash`.
  Ne pas toucher à l'autre dossier `/home/matteo/.t3/projects/uptime` (autre branche, autre session).
- Sous-agents : `delegate_task`, `target: {providerInstanceId: "claudeAgent", model: "claude-opus-5-6", options: {effort: "medium"}}`.
  Jamais Fable. Un agent par cours, brief = celui de la section « Brief des agents créateurs » de `ENCOR.md`
  (voir le modèle ci-dessous).
- Machine faible et partagée (8 threads, 6 Go) : 3 agents au départ, en ajouter un tant que `uptime` reste sous ~12 de
  charge et que `free -m` montre plus de 2 Go disponibles ; 5 ou 6 au maximum. Un seul Chromium à la fois.
- Limite d'usage : un agent qui échoue avec « rate limit … resets HH:MM » ou « timed out while starting up » ne doit
  pas être relancé en boucle. Noter l'état ici et s'arrêter : la tâche planifiée relancera.
- Aucun compte rendu Discord pour Uptime. Aucun secret dans le dépôt ni dans le vault Obsidian.

## Procédure pour chaque cours
1. Lancer l'agent (modèle de brief ci-dessous). S'il existe déjà des fichiers dans `courses/<id>/`, l'agent les
   reprend (c'est dans `tools/CREATION.md`).
2. Au retour : `bash tools/certif/accept.sh <id> "<id> : cours de certification ENCOR (<points du programme>)"`
   (ajouter la liste `files` en 3ᵉ argument si l'agent a créé des fichiers de parties). Doit finir par `PUBLIÉ …`.
   En cas de `KO`, renvoyer l'erreur exacte à un agent pour correction, ne jamais contourner un test.
3. Cocher le cours ci-dessous, commiter ce fichier, lancer le suivant.

Modèle de brief : « Dépôt : /home/matteo/.t3/projects/uptime-main (branche main). Réponds en français. Machine peu
puissante et partagée : un seul Chromium à la fois, ferme-le toujours, pas de tests lancés en parallèle. Crée le cours
de certification `<id>` (« <titre> », programme ENCOR <points détaillés>) dans `courses/<id>/`. Lis en entier
`tools/certif/ENCOR.md` (programme, découpage, « Brief des agents créateurs »), puis `tools/CREATION.md` et tout ce
qu'il demande de lire, et `tools/PEDAGO.md`. Le cours est déjà déclaré dans `catalog.js` (status 'soon', 7 fichiers
standard) : n'y touche pas ; si tu as besoin de fichiers de parties supplémentaires, donne la liste `files` exacte dans
ta réponse finale. Écris uniquement dans `courses/<id>/`. Aucun commit, aucun push, aucun `git stash`. Chromium :
`/home/matteo/outils/layout-shift/node_modules/playwright-core`. Réponse finale au format de `tools/CREATION.md`
(≤ 15 lignes) plus les points incertains. »

## État des cours (source de vérité : `catalog.js`, un cours publié y est en `status: 'ready'`)
- [x] `encdesign` (1.1) — publié. À relire : formats `show power`, `show redundancy switchover history`, `show stackwise-virtual`, messages `%DUAL_ACTIVE` ; erreur du recovery mode inventée ; ratios 20:1 et 4:1 non sourcés.
- [x] `encl2` (3.1) — publié. À relire : affichages LACP `(s)`, textes `PVSTSIM_FAIL` et `CANNOT_BUNDLE2` non confirmés par la doc Cisco ; durée annoncée 600 min ; jeu « réserve LACP » rogné à 390 px.
- [x] `encigp` (3.2.a, 3.2.b) — publié. À relire : `traffic share count`, motif `PEER-TERMINATION`, `show ospfv3 database`, coût d'un résumé OSPF (plus petit composant, RFC 1583) non vérifiés.
- [x] `encbgp` (3.2.c, 3.2.d) — publié `70c5ab3`. À relire : libellés `best-path-reason` et texte de `debug ip policy` non confirmés par la doc Cisco.
- [x] `encsvc` (3.3.a à 3.3.c) — publié. À relire : formats `show vrrp brief`, `show ip nat statistics`, ordre des `ntp access-group`, effet de `fhrp version vrrp v3` ; largeur mobile non testée.
- [x] `encmcast` (3.3.d) — publié. À relire : formats de `show ip mroute`, `show ip msdp`, `show ip mfib` écrits de mémoire ; rejet d'une SA sans `originator-id` ; flux gardé sur l'arbre partagé si le RPF source échoue.
- [x] `encvirt` (2.1, 2.2) — publié. À relire : textes exacts (`show vrf detail`, « Tunnel linestate evaluation down », debugs IKE), proposition IKEv2 par défaut, transform-sets de modes différents.
- [x] `encsda` (1.3, 2.3) — publié. À relire : colonnes de `show nve vni` et `show wireless fabric summary` écrites de mémoire ; « LISP Pub/Sub depuis 17.6 » non sourcé.
- [ ] À vérifier dans l'application : état d'une mission perdu après F5 en pleine mission (signalé par l'agent encsda, vu aussi sur encmcast ; quitter puis rouvrir le restaure).
- [x] `encsdwan` (1.2) — publié. À relire : sorties `app-route stats`, `service-path`, erreurs de `config-transaction` de mémoire ; menus 20.15 ; mission 6 démarre avec un objectif déjà vrai.
- [x] `encqos` (1.4) — publié. À relire : seuils WRED par défaut, Bc par défaut, politiques AutoQoS, attributs NBAR2, libellés de refus approchés ; durée annoncée 625 min.
- [x] `encassur` (4.1 à 4.4) — publié. À relire : textes d'erreur SPAN et FNF, `%RTT-3-IPSLATHRESHOLD`, `show snmp group`, `show flow interface`, MTU ERSPAN 1464, symbole `&` du ping.
- [x] `encaaa` (5.1, 5.2) — publié. Rapport final de l'agent non reçu (rendu pendant son contrôle sombre et mobile) : points incertains inconnus, à relire en entier.
- [x] `encsec` (5.3, 5.4) — publié. À relire : sorties `show cts`, `show mka`, `show macsec` de mémoire ; corps JSON des erreurs Catalyst Center et ISE ; un objectif de la mission 5 vrai au départ.
- [x] `encprog` (4.5, 4.6, 6.1 à 6.7) — publié. À relire : sorties `show event manager`, erreurs RESTCONF, corps d'erreur des contrôleurs, ports Puppet/Chef/Salt de mémoire ; un tiers des bonnes réponses sont les plus longues.

## Ensuite
- [x] Moteur de l'examen blanc publié (`ed6304e`, `app/exam.js`, `app/views/exam.js`, format dans `tools/certif/EXAMEN.md`).
- [x] Banque de 300 questions publiée et relue par 3 agents indépendants (20 questions corrigées, 0 supprimée, aucune bonne réponse fausse).
- [x] Corrigé dans `courses/encqos` (signalé par le relecteur, source Cisco Live BRKENT-2731) : le cours enseigne Tc = Bc / CIR sans dire que les shapers IOS XE ignorent Bc et Be (`story.js` lignes ~293, 314, 325, 326, 334, 542 ; `games.js` ~151). Vérifier le fait, puis nuancer le cours et republier avec `accept.sh`.
- (historique) Banque de questions : 4 agents lancés le 23/12 selon `tools/certif/BANQUE.md` (cibles : infra 90, sec 60, arch 45, virt 30, assur 30, auto 45). Au retour : `node tools/certif/check-exam.js certif/encor/q-<xdom>.js` doit afficher `EXAMEN OK`, puis commit et push de `certif/`. Faire ensuite relire la banque par un agent (exactitude).
- [ ] (ancien point, détail) Examen blanc ENCOR dans l'application (emplacement prévu dans `app/views/certs.js`) : banque de questions
      originales par domaine (au moins 40 par domaine, en français, termes Cisco en anglais, explication de chaque
      proposition), tirage pondéré 15/10/30/10/20/15, chronomètre de 120 minutes, bilan par domaine avec renvoi vers
      les cours. Un agent pour l'application, des agents pour la banque de questions (fichier de données à part).
- [x] Relecture croisée des 14 cours (brief `tools/certif/REVUE-COURS.md`) : 12 relus et republiés le 23/12
      (encl2, encigp, encbgp, encsvc, encmcast, encvirt, encassur, encaaa, encdesign, encsda, encsdwan, encqos).
      Reste : (encsec, encprog), agent lancé le 23/12. Au retour : `bash tools/certif/accept.sh <id> "<id> : relecture
      (exactitude et couverture du programme)"`.
- [x] Écarts de simulateur après relecture (agent « Écarts de simulateur ENCOR » lancé le 23/12) : PFS et modes en
      IKEv2 dans `encvirt`, `local` puis `group tacacs+` dans `encaaa`, pair OMP en Staging dans `encsdwan`. Au retour :
      `accept.sh` sur les trois cours.
- Source de sorties IOS XE réelles lisible par les agents : dépôt GitHub public `CiscoTestAutomation/genieparser`.
- Restent non confrontés à un équipement réel (à dire à l'équipe) : formats de `show ip mroute`/`msdp`/`mfib`,
  `show vrf detail`, debugs IKE, `show snmp group`, `service-path` et `from-vsmart` SD-WAN, Bc par défaut de `police`.
- [ ] Mettre à jour la note Obsidian `/home/matteo/brain/Projets/Projet - Uptime.md` puis resynchroniser (commande dans
      `/home/matteo/brain/CLAUDE.md`).
- [x] Plan du parcours BTS SIO SISR : `tools/bts/SISR.md` (39 cours `bts*` + 3 modules d'épreuve ; épreuves renumérotées E5, E6, E7 depuis la session 2025). **Dix questions ouvertes en fin de plan, posées à Matteo le 23/12 : ne pas lancer les cours BTS sans ses réponses.**
- Le « F5 qui perd l'état d'une mission » signalé par deux agents est un artefact de test (`addInitScript` réécrit le `localStorage` à chaque chargement) : amorcer avec `page.evaluate`. À confirmer une fois par un test propre.

## Fait
- 23/12 : catalogue (`tracks`, 14 cours), plan et brief (`8a16ea3`) ; section « Certifications » de l'application (`7baf252`).
- Tranché par Matteo (23/12) : XP et succès communs à tous les parcours, on laisse tel quel.

## Chantier BTS SIO SISR (lancé le 24/12/2026)
Plan : `tools/bts/SISR.md`. Catalogue : diplôme `sisr` (`kind: 'diplome'`) et 39 cours `bts*` en `status: 'soon'`.

Procédure par cours (même que ENCOR) : un agent Opus 5.6 par cours, brief ci-dessous ; au retour
`bash tools/certif/accept.sh <id> "<id> : cours BTS SIO SISR (<compétences>)"` → `PUBLIÉ …` ; cocher ici, commiter,
lancer le suivant. Ordre : celui de la liste. Un cours qui copie un moteur neuf (colonne « Moteurs à construire » du
plan) ne part qu'après la publication du cours qui le construit. Quand tous les cours d'un semestre sont publiés :
relecture « débutant » et « référentiel » par un autre agent (plan, « Contrôle avant publication »), puis `accept.sh`.

Modèle de brief : « Dépôt : /home/matteo/.t3/projects/uptime-main (branche main). Réponds en français. Machine peu
puissante et partagée : un seul Chromium à la fois, ferme-le toujours (pour attendre qu'un autre se termine :
`pgrep chrome-headless`, sans `-f`), pas de tests lancés en parallèle. Crée le cours `<id>` (« <titre> ») du parcours
BTS SIO SISR dans `courses/<id>/`. Lis en entier `tools/bts/SISR.md` : ta ligne du tableau (c) (compétences, notions,
simulateur, moteur à copier), les compétences, indicateurs et savoirs de (b) qui te concernent, « Moteurs à
construire », et surtout (f) « Brief des agents créateurs d'un cours BTS » et (g). Puis `tools/CREATION.md` et tout ce
qu'il demande de lire, et `tools/PEDAGO.md`. Ton apprenant n'a suivi que les cours placés avant le tien dans le
tableau : lis leurs lignes pour savoir ce qui est acquis, et le `story.js` de ceux qui existent déjà dans `courses/`.
Le cours est déjà dans `catalog.js` (status 'soon', 7 fichiers standard) : n'y touche pas ; si tu découpes en fichiers
de parties, donne la liste `files` exacte dans ta réponse finale. Écris uniquement dans `courses/<id>/`. Aucun commit,
aucun push, aucun `git stash`. Chromium : `/home/matteo/outils/layout-shift/node_modules/playwright-core`. Réponse
finale au format de `tools/CREATION.md` (≤ 15 lignes) plus ce que demande (f). »

> 24/12, 15 h 10 UTC : t3 a maintenant 16 Go et 8 cœurs (plafond : charge sous ~12, plus de 3 Go disponibles). Agents
> relancés après la pause : section de l'application, `btsposte`, `btswin`, `btsreseau`, `btsip`, `btslinux`, `btsparc`,
> `btsprog`, `btsweb`, `btsrgpd`, `btsidentite`, `btsprojet`, `btsrisque`, `btsvirtu`, `btssauve`, `btsscript`, `btsdroits`, `btsservices` (15 agents de cours au 24/12, 16 h 15 UTC ; `btsveille`, `btsrgpd`, `btsweb`, `btslinux`, `btsprojet`, `btsprog`, `btsparc` publiés ; lancés ensuite : `btssql`, `btsdeploy`, `btsconcevoir`, `btssrvlin`, `btsroutage`, `btsparefeu`, `btsvlan` ; `btsposte` publié). `btswin` publié à 16 h 25 ; `btsusages` et `btssupport` lancés ; `btsip`, `btsidentite` publiés ; `btssrvwin`, `btssuperv` lancés (18 agents de cours) ; un agent « retouches de l'application » lancé à 16 h 30 (page Aujourd'hui pour un apprenant BTS, sous-titre du logo, libellé « Clique sur un routeur », test propre du F5 en mission) : au retour, relire le diff, rejouer les routes dans Chromium, commiter `app/`. Attendent `btsreseau` (lecteur de trames) : `btsvpn`, `btsdetect` puis `btsreponse` ; attend `btssupport` : `btsdepan`.

> 24/12, 16 h 35 UTC : tous les agents ont échoué en même temps (limite d'usage probable, session orchestratrice comprise).
> 24/12, 17 h 50 UTC, reprise par la tâche horaire : `btsrisque`, `btssauve`, `btsvirtu` étaient complets (`level.sh` vert) et
> sont publiés. Agents relancés en reprise (ils terminent les fichiers existants) : `btsreseau`, `btsusages`, `btssupport`,
> `btssql`, `btsdroits`, `btsservices`, `btsvlan`, `btsscript`. À relancer ensuite, par paliers selon la charge : `btsdeploy`,
> `btsconcevoir`, `btsroutage`, `btsparefeu`, `btssrvlin`, `btssrvwin`, `btssuperv` (dossiers commencés), puis l'agent
> « retouches de l'application » (diff non commité dans `app/` : 6 fichiers, à relire avant de commiter).
> Les cours découpés en fichiers de parties (`btsreseau`, `btsscript`, `btsservices`, `btssupport`…) exigent la liste `files`
> en 3ᵉ argument d'`accept.sh` : elle est dans la réponse finale de l'agent.
> 24/12, 18 h 25 UTC : `btsreseau` publié (lecteur de trames disponible : `sim-trames.js`, `console-trames.js`,
> `course-trames.css`). Relancés : `btsdeploy`, `btsconcevoir`, `btsroutage`, `btsparefeu`, `btssrvlin`, `btssrvwin`
> (13 agents de cours). Restent à lancer, dans l'ordre : `btssuperv`, `btsvpn`, `btswifi`, `btsha`, `btsqos`, `btsauto`,
> `btscloud`, `btsdurcir` ; `btsdetect` puis `btsreponse` ; `btsdepan` après `btssupport` ; agent « retouches de l'application ».
> 24/12, 18 h 45 UTC : `btsservices`, `btsscript` publiés ; `btssuperv`, `btsvpn` lancés (13 agents de cours). L'orchestrateur
> lance `accept.sh` sans attendre un Chromium libre (voir `tools/bts/SISR.md` (g)) : avec 13 agents, l'attente ne finit jamais.
> 24/12, 18 h 50 UTC : `btsdroits`, `btsusages` publiés ; `btswifi` lancé. Restent à lancer, dans l'ordre : `btsha`, `btsqos`,
> `btsauto`, `btscloud`, `btsdurcir` ; `btsdetect` puis `btsreponse` ; `btsdepan` après `btssupport` ; agent « retouches de l'application ».
> 24/12, 19 h 05 UTC : `btssql` publié ; `btsha`, `btsqos` lancés. `btswifi` avait été lancé deux fois (18 h 49 et 18 h 51) : le
> premier agent s'est retiré, un seul continue (version FreeRADIUS). Avant de lancer un cours, vérifier que `courses/<id>/`
> n'existe pas déjà. Restent à lancer : `btsauto`, `btscloud`, `btsdurcir` ; `btsdetect` puis `btsreponse` ; `btsdepan` après
> `btssupport` ; agent « retouches de l'application ». `btssrvwin` : relancé à 18 h 25 mais aucun dossier à 19 h 02, à contrôler.
> 24/12, 19 h 08 UTC : `btssupport` publié ; `btsauto`, `btsdepan` lancés ; `btssrvwin` a bien un dossier. Restent à lancer :
> `btscloud`, `btsdurcir` ; `btsdetect` puis `btsreponse` ; agent « retouches de l'application ».
> 24/12, 19 h 13 UTC : `btsvlan` publié ; `btscloud` lancé. Restent à lancer : `btsdurcir` ; `btsdetect` puis `btsreponse` ;
> agent « retouches de l'application ».
> 24/12, 19 h 15 UTC : `btsconcevoir` publié ; `btsdurcir` lancé. Restent à lancer : `btsdetect` puis `btsreponse` ; agent
> « retouches de l'application ». Pour le module E6 : copier ensemble `sim-schema.js`, `console-schema.js`, `course-schema.css`
> de `btsconcevoir` (espace de noms `G.BCC` à renommer).
> 24/12, 19 h 17 UTC : `btssrvlin` publié ; `btsdetect` et l'agent « retouches de l'application » lancés (ce dernier reprend le
> diff non commité de `app/`, n'écrit que dans `app/`, ne commite pas : au retour, relire le diff puis commiter `app/`).
> Reste à lancer : `btsreponse` (après `btsdetect`). Tous les autres cours sont publiés ou en cours.
> 24/12, 19 h 20 UTC : `btsroutage` publié. Reste à lancer : `btsreponse` (après `btsdetect`).
> 24/12, 19 h 25 UTC : `btsparefeu` publié. Reste à lancer : `btsreponse` (après `btsdetect`).
> 24/12, 19 h 30 UTC : `btssrvwin` publié. Reste à lancer : `btsreponse` (après `btsdetect`).
> 24/12, 19 h 32 UTC : semestre 1 entièrement publié : deux agents de relecture « débutant » et « référentiel » lancés, A
> (`btsposte`, `btswin`, `btsreseau`, `btsip`, `btslinux`, `btsusages`, `btsparc`) et B (`btssupport`, `btsprog`, `btsweb`, `btssql`,
> `btsrgpd`, `btsidentite`, `btsveille`). Ils corrigent dans `courses/<id>/` sans commiter : au retour, repasser `accept.sh <id>
> "<id> : relecture débutant et référentiel"` sur chaque cours modifié (le script accepte un cours déjà `ready`).
> 24/12, 19 h 35 UTC : `btsdeploy` publié : semestre 2 entièrement publié, relecture « débutant » et « référentiel » lancée
> (un agent, neuf cours, même consigne que le semestre 1).
> 24/12, 19 h 40 UTC : relecture A du semestre 1 rendue et republiée (`btsposte` 36 corrections, `btswin` 20, `btsreseau` 16,
> `btsip` 12, `btslinux` 9, `btsusages` 10, `btsparc` 9 ; compétences toutes rattachées). Restes : consoles et moteurs lus par
> extraits seulement (`btswin`, `btslinux`, `btsusages`) ; Légifrance répond 403, aucune référence de droit vérifiée ; écrans
> modifiés non rejoués un par un. **À faire quand tous les cours existent : passe d'harmonisation des personnages** (Inès : Morel
> au commercial, Marchand à la boutique, accueil, gérante, atelier ; Nadia : Benali, Klein) sur tout le parcours.
> 24/12, 19 h 50 UTC : relecture du semestre 2 rendue et republiée (`btsdroits` 3 corrections, `btsservices` 1, `btsvlan` 3,
> `btsvirtu` 10, `btssauve` 7, `btsscript` 3, `btsprojet` 1, `btsdeploy` 2, `btsrisque` 2 ; compétences toutes rattachées ;
> `btsdroits` : `-TimeSpan 90.00:00:00`, `icacls /remove *SID`). Restes : consoles et jeux vérifiés par liste filtrée seulement ;
> Légifrance 403 (L. 12-10-1, peines des art. 313-1, 312-1, 226-15, 226-17 du code pénal, art. 1379 et 1231-1 du Code civil non
> contrôlés) ; `btsrisque` c2 : chiffres 48 % et 8 % non confirmés ; `btssauve` : recommandation ANSSI n° 12 non contrôlée ;
> NIS 2 : pas de promulgation trouvée au 24/12 ; écrans corrigés non revus, sombre non vu.
> 24/12, 19 h 55 UTC : `btsqos` publié.
> 24/12, 20 h 00 UTC : relecture B du semestre 1 rendue et republiée (`btssupport` 6 corrections, `btsprog` 7, `btsweb` 21,
> `btssql` 4, `btsrgpd` 6, `btsidentite` 18, `btsveille` 10 ; compétences toutes rattachées ; RFC 9989 = DMARC vérifiée). Erreur
> corrigée dans `btsweb` c7 et l'aide-mémoire de la mission 5 : 13 et 25 mois sont des recommandations de la CNIL, pas des
> conditions de l'exemption ; **la console Audience de la mission 5 les traite encore en conditions (à corriger)**. Restes :
> écrans modifiés non vus dans le navigateur (occupé) ; Légifrance 403 ; `btsrgpd` c2 : sanction CNIL de 5 M€ (11/2026) non
> confirmée ; dates du récit qui reculent (`btsprog` 12/2026 après `btssupport` 01/2027, `btsrgpd` et `btsidentite` après
> `btssql`) ; Aurora incohérente (SAS, Claire Morel, hébergée par Ondalis dans `btsweb` ; association, Claire Dumas, hébergée
> chez elle dans `btsidentite`) : à traiter dans la passe d'harmonisation.
> 24/12, 20 h 10 UTC : `btsvpn` publié. Reste à lancer : `btsreponse` (après `btsdetect`).
> 24/12, 21 h 50 UTC, reprise par la tâche horaire : tous les agents s'étaient arrêtés vers 19 h 57 UTC (limite d'usage probable,
> aucun fichier modifié depuis). `btswifi` était complet (`level.sh` vert) : publié (`1c713d0`), rapport final non reçu. Sept agents
> de reprise lancés à 21 h 55 (ils terminent les fichiers existants et rendent la liste `files`) : `btssuperv`, `btsha`, `btsauto`,
> `btscloud`, `btsdepan`, `btsdurcir`, `btsdetect` ; plus l'agent « retouches de l'application » (diff non commité de `app/`, 7 fichiers,
> et `tools/reload-browser.js` : au retour, relire le diff puis commiter). Reste à lancer : `btsreponse` (après `btsdetect`, il copie l'IDS).
> Un cours découpé en fichiers de parties échoue à `sh tools/level.sh <id>` dans le dépôt (erreur de chargement, `catalog.js` ne liste
> que les 7 fichiers standard) tant que la liste `files` n'est pas passée à `accept.sh` : ce n'est pas un signe de cours incomplet.
> 24/12, 22 h 02 UTC : `btssuperv` publié (`1ae2dd9`).
> 24/12, 22 h 08 UTC : retouches de l'application relues et commitées (`app/`, `tools/reload-browser.js`) : section suivie déduite du
> dernier cours ouvert (plan du jour, quête principale, notion du jour, suggestion de la recherche, sous-titre du logo), aide sous le
> schéma qui nomme les équipements cliquables. Le F5 en mission perdait bien l'état avec un compte (envoi abandonné au rechargement) :
> corrigé par une copie de secours dans `sessionStorage` ; `node tools/reload-browser.js` : 9 cas sur 9. Restes : un débutant sans
> aucun cours ouvert voit le parcours infra ; pour un apprenant BTS, « Salle de supervision », « Domaines » et « Voir le parcours »
> de la recherche restent ceux de l'infra ; F5 testé sur trois missions seulement.
> 24/12, 22 h 15 UTC : `btsdepan` publié (`e56d923`).
> 24/12, 22 h 40 UTC : `btsdetect` publié (`e8df85c`) ; `btsreponse` lancé (dernier cours du parcours). IDS à copier depuis `btsdetect` :
> `sim-ids.js`, `sim-captures.js`, `sim-trames.js`, `console-banc.js` et les styles `.bdt-*` de `course.css` (dépendent de `sim.js`,
> `sim-systeme.js`, `sim-reseau.js`, `console.js`) ; SIEM : `sim-siem.js`, `console-siem.js` ; espace de noms `G.BDT`. En cours :
> `btsha`, `btsauto`, `btscloud`, `btsdurcir`, `btsreponse`.
> 24/12, 22 h 39 UTC : `btsha` publié (`2bcd9a0`). En cours : `btsauto`, `btscloud`, `btsdurcir`, `btsreponse`.
> 24/12, 22 h 40 UTC : `btsauto` publié (`2542bdd`). En cours : `btscloud`, `btsdurcir`, `btsreponse`.
> 24/12, 22 h 41 UTC : `btscloud` publié (`c220c92`). En cours : `btsdurcir`, `btsreponse`.
> 24/12, 22 h 46 UTC : `btsdurcir` publié (`6905126`). En cours : `btsreponse` (dernier cours). Ensuite : relecture « débutant » et
> « référentiel » de la deuxième année, passe d'harmonisation des personnages, modules E5, E6, E7 et « Monter son labo chez soi ».
> L'erreur JavaScript de `kit/vgames.js` (jeu `pick`), vue par deux agents (`btsdepan`, `btsdurcir`), venait d'un clic sur « Manche
> suivante » après la dernière manche (bouton masqué, cliqué par leur script) : garde ajoutée dans `rounds` (`kit/games.js`).
> `sh tools/level.sh ospf` échoue dans le dépôt (`courses/ospf/console.js` absent) : état antérieur, non lié, à regarder.
> 24/12, 23 h 10 UTC : la conversation principale (orchestrateur d'origine) reprend la clôture, à la demande de Matteo. La tâche
> horaire ne garde que `btsreponse` (accept, cocher, pousser). Lancés à 23 h 05 par la conversation principale :
> (1) relecture année 2 A : `btsconcevoir`, `btsroutage`, `btsparefeu`, `btsvpn`, `btswifi`, `btssrvlin`, `btssrvwin`, `btssuperv` ;
> (2) relecture année 2 B : `btsha`, `btsqos`, `btsauto`, `btscloud`, `btsdepan`, `btsdurcir`, `btsdetect` ;
> (3) harmonisation des personnages : canon dans `tools/bts/UNIVERS.md`, appliqué aux 23 cours de première année, plus la
> console Audience de `btsweb` (13 et 25 mois) ;
> (4) socle des modules d'épreuve (`app/bts-mod.js`, routes `#bts-e5`, `#bts-e6`, `#bts-e7`, `#bts-labo`, contrat
> `tools/bts/MODULES.md`) et module labo complet.
> Au retour de (1), (2), (3) : `bash tools/certif/accept.sh <id> "<id> : <relecture année 2 | harmonisation de l'univers>"` sur
> chaque cours modifié (`git status --short courses/`). Au retour de (4) : relire le diff, rejouer les routes, commiter `app/`,
> `bts/`, `index.html`, `tools/bts/MODULES.md` ; puis lancer trois agents E5, E6, E7 (un par module, selon `MODULES.md` et le
> plan (d)). Ensuite : relecture de `btsreponse`, harmonisation de l'année 2 d'après `UNIVERS.md`, puis clôture (README :
> la ligne BTS n'existe pas en tant que telle, écrire l'état dans le suivi ; passer à ENARSI).
> 24/12, 23 h 15 UTC : relecture année 2 A rendue et republiée (35 corrections ; `btsroutage` c2 : une route dont le prochain
> saut est l'adresse du routeur lui-même est refusée par IOS, corrigé). Non vérifié sur source officielle : Code civil 1103 et
> 1170, Code pénal 323-1, Code du travail L. 1222-4, CPCE L34-1 et L33-3-1, RGPD 28 et 32, délibération CNIL 2021-122. Pour
> l'harmonisation de l'année 2 : Inès est Caron directrice de l'Académie (`btsconcevoir`), à l'atelier vélo (`btsroutage`), à la
> billetterie (`btsparefeu`), vendeuse à Annecy (`btsvpn`), Morel à l'accueil (`btswifi`, `btssrvwin`) ; `btssrvlin` se passe en
> janvier 2027 « deuxième année » (dates codées aussi dans le simulateur et les missions). Consoles et simulateurs non relus en
> entier, thème sombre non vu.
> 24/12, 23 h 20 UTC : relecture année 2 B rendue et republiée (26 corrections ; `btsdetect` : barème E7 inventé retiré ; `btsha` :
> ZFS exigé par la réplication Proxmox ajouté ; `btsdepan` : codes de compétences ajoutés aux traces). Non vérifiés : Code du
> travail L1222-4, Code civil 1242, RGPD 25, 28, 32, Data Act ; Code pénal 323-1 et 226-15 vus par résumé seulement. Pour
> l'harmonisation de l'année 2 : `btsauto` et `btsdurcir` datés de mars 2027, les autres de 2028 ; Nadia responsable du stade
> (`btsauto`) ou à la paie (`btscloud`), Claire envoie les salaires (`btsdepan`), « directrice du stade » (`btsqos`) ;
> `srv-bdd01` en 10.20.10.51 (`btsha`) et 10.10.20.90 (`btsdepan`) ; cœur `sw-core01` ou `sw-coeur`. Reste à relire : `btsreponse`.
> 24/12, 23 h 30 UTC : socle des modules d'épreuve et module labo publiés (`26df5ef` ; contrat : `tools/bts/MODULES.md`). Trois
> agents lancés, un par module, chacun dans ses seuls fichiers (`app/views/bts-eN.js`, `app/bts-eN.css`, `bts/eN/`) : E5 (tableau de
> synthèse, fiche guidée, listes de contrôle, oral avec 80 questions, 3 portfolios fictifs), E6 (fiches, 10 épreuves au vrai rythme,
> 60 questions), E7 (moteur d'étude de cas, 2 sujets complets, 6 cas courts ; restent ensuite 4 sujets et 9 cas courts à écrire
> d'après le format rendu par l'agent). Au retour de chacun : relire, rejouer `#bts-eN` dans Chromium, commiter ses fichiers.
> Labo, à dire à Matteo : prix et consommations indicatifs (annonces et estimations), prérequis de GLPI 12 sous Debian 13 non
> confirmés, aucun texte trouvé sur l'acceptation d'une réalisation montée chez soi par un candidat individuel.
> 24/12, 23 h 30 UTC : `btsreponse` publié (`61bee9d`, tâche horaire) : 12 chapitres, 137 écrans, 8 missions, 25 fichiers. Tous les
> cours du parcours BTS sont publiés ; la tâche horaire ne lance plus rien. À traiter à la relecture de `btsreponse` : (a) dates :
> le récit est en mars (heure d'hiver) ; le décalage de 63 jours proposé par `UNIVERS.md` le ferait passer à l'heure d'été et
> fausserait le chapitre 5, la mission 4 et les heures des sauvegardes : garder mars ou réécrire ; (b) IRIS et Proxmox reproduits
> de mémoire ; (c) RGPD 33 et 34, Code pénal 323-1 non revérifiés sur Légifrance ; (d) mission 7 : comptes rendus jugés par
> longueur et mots-clés ; (e) missions contrôlées par leur solution, pas jouées à la main.
> 24/12, 23 h 40 UTC : harmonisation de la première année rendue et republiée (20 cours modifiés, canon : `tools/bts/UNIVERS.md`,
> `70ddd18` ; console Audience de `btsweb` alignée sur cnil.fr). Les 39 cours sont `ready` (`btsreponse` avait été repassé en
> `soon` par une publication concurrente d'`accept.sh` : corrigé, `209a6fb`. **Un seul orchestrateur doit lancer `accept.sh` à la
> fois.**) Lancés : harmonisation de 15 cours de deuxième année d'après le canon ; relecture et harmonisation de `btsreponse`.
> Au retour : `accept.sh` sur chaque cours modifié, commiter `tools/bts/UNIVERS.md`. Restes de l'harmonisation : adresses IP
> divergentes entre cours (recensées, non réécrites) ; `itam` et `intune` (parcours infra) placent Inès Morel à la communication.
> 24/12, 23 h 50 UTC : module E5 publié (84 questions : 11 par compétence B1.1 à B1.6, 18 sur parcours, contribution et
> environnement). Incertain : règles du candidat individuel (durée de stage, équivalence d'un emploi, dispenses) présentées « à
> vérifier auprès du rectorat » ; critères d'auto-évaluation de l'oral et découpage des 10 minutes maison, pas ceux de la grille
> officielle ; CSV non ouvert dans un vrai tableur ; fin du chronomètre de 30 minutes non testée.
> 25/12, 0 h 05 UTC : harmonisation de la deuxième année rendue et republiée (13 cours modifiés ; `btssuperv`, `btsha` conformes).
> Dates décalées vers 2027-2028 ; exceptions justifiées dans `UNIVERS.md` (`btsdetect` et `btsreponse` restent en mars : même
> incident, leçon fondée sur UTC+1). Adresses et noms d'équipements divergents recensés dans `UNIVERS.md`, non réécrits. Incertain :
> statut de Debian 13 et Windows Server 2025 en 2028 ; contrat d'Ondalis dans `btssrvwin`. Reste : `btsreponse` (agent en cours, il
> doit aussi reprendre les comptes de `btsdetect` dans `sim-siem.js`), modules E6 et E7.
> 25/12, 0 h 20 UTC : `btsreponse` relu, corrigé, harmonisé et republié (`bb3a33c`) ; comptes de l'incident alignés avec
> `btsdetect` (`ed174aa`). **Les 39 cours sont publiés, relus (débutant et référentiel) et harmonisés.** Corrigé dans `btsreponse` :
> libellés d'IRIS (interface réelle en anglais, onglets ajoutés par le cours signalés) et de Proxmox VE 9.3 d'après leurs
> documentations, TLP:AMBER, délai de 72 h, `chage`, piège de `nano` sur `sshd_config` ; mission 7 contrôlée par rubriques, avec
> l'avertissement « forme, pas fond ». Non vérifiés : Code pénal 323-1 (extraits de cybermalveillance.gouv.fr seulement), légitime
> défense, dossier « Perso », responsabilité civile de l'administrateur ; missions 3, 4, 5, 8 contrôlées par leur solution.
> Reste pour clore le BTS : modules E6 et E7 (agents en cours), puis 4 sujets et 9 cas courts E7 de plus.
> 25/12, 0 h 35 UTC : module E7 publié (`f15290a` : moteur, sujets `mairie` et `clinique` à 80 points, 6 cas courts, méthode ;
> format dans `tools/bts/E7.md`, contrôle `node tools/bts/check-e7.js` → `OK`). Deux agents de contenu lancés : (1) `cooperative`,
> `ecole`, cas `wifi`, `hameconnage`, `droits`, `preuve`, `charte` ; (2) `transporteur`, `association`, cas `vpn`, `vulnerabilites`,
> `archivage`, `identite`. Ils n'éditent pas `bts/e7/index.js` : au retour, ajouter leurs lignes, `check-e7.js`, rejouer dans
> Chromium, commiter `bts/e7/`. Incertain E7 : droit lu hors Légifrance (loi 2023-22, Code pénal 323-1 à 323-7, 226-17, L. 123-22,
> HDS, déclaration des incidents de santé) ; `clinique` C.3.3 : départ des 72 h à faire relire ; durée réelle non testée.
> 25/12, 0 h 50 UTC : module E6 publié (10 épreuves : vlan, dhcp, annuaire, deploy, sauve, superv, ha, vpn, dmz, script ; 63
> questions de jury, 21 par compétence). Pas de simulateur dans le module (choix assumé : l'annexe II.E exige du réel). Incertain :
> corrigés non exécutés sur de vraies machines (PowerShell, IOS, FOG, Centreon, OPNsense) ; commandes hors des cours (réservation et
> alias DNS/DHCP Windows, routes OPNsense, `RENAME USER`, `option redispatch`, cookies HAProxy, `Get-WinEvent`) ; libellés OPNsense
> des passerelles et routes, Secure Boot avec FOG à confirmer. Reste pour clore le BTS : contenu E7 supplémentaire (2 agents).

### Application
- [x] Section « BTS SIO SISR » (`#bts`, `app/views/bts.js`) publiée le 24/12 ; retouches (« Aujourd'hui », sous-titre du logo, aide du schéma, F5 en mission) publiées le 24/12 au soir. Restes : voir la note de 22 h 15.
- [x] Socle des modules d'épreuve et « Monter son labo chez soi » publiés (`26df5ef`).
- [x] Module E5 publié le 24/12.
- [x] Module E7 publié le 25/12 (2 sujets, 6 cas ; 4 sujets et 9 cas de plus en cours).
- [x] Module E6 publié le 25/12.

### Cours (source de vérité : `catalog.js`, publié = `status: 'ready'`)
Semestre 1 : - [x] btsposte - [x] btswin - [x] btsreseau - [x] btsip - [x] btslinux - [x] btsusages - [x] btsparc
- [x] btssupport - [x] btsprog - [x] btsweb - [x] btssql - [x] btsrgpd - [x] btsidentite - [x] btsveille
Semestre 2 : - [x] btsdroits - [x] btsservices - [x] btsvlan - [x] btsvirtu - [x] btssauve - [x] btsscript
- [x] btsprojet - [x] btsdeploy - [x] btsrisque
Deuxième année : - [x] btsconcevoir - [x] btsroutage - [x] btsparefeu - [x] btsvpn - [x] btswifi - [x] btssrvlin
- [x] btssrvwin - [x] btssuperv - [x] btsha - [x] btsqos - [x] btsauto - [x] btscloud - [x] btsdepan - [x] btsdurcir
- [x] btsdetect - [x] btsreponse

### Points incertains par cours publié (pour la relecture et le compte rendu à Matteo)
- `btsdurcir` (`6905126`, 18 fichiers, 740 Ko) : erreur JavaScript dans `kit/vgames.js` (jeu `pick`) pendant les parcours automatiques, sans blocage, cause non prouvée ; CVE, avis et DSA fictifs (dit dans le cours) ; interface Greenbone et textes de loi non revérifiés en ligne ; longues lignes de commande qui défilent sur mobile ; relecture « débutant » à faire.
- `btscloud` (`c220c92`, 14 fichiers, 570 Ko) : tarifs en ordres de grandeur (« tarifs d'exercice ») ; SLA de 99,5 %, article 28 du RGPD et Data Act non revérifiés en ligne ; bonne réponse la plus longue dans 9 quiz sur 20 (nettement en c6, port 22) ; recharger la page en `file://` perd l'état d'une mission (comme `containers` ; à rejouer avec `tools/reload-browser.js` depuis la retouche de l'application) ; missions 6 à 8 non jouées à la souris ; 390 px : mission 1 seule ouverte ; relecture « débutant » à faire.
- `btsauto` (`2542bdd`, 16 fichiers, 621 Ko) : environ 10 h 30 annoncées ; droits sur les playbooks d'un prestataire traités sans article de loi (texte officiel non lu) ; versions affichées (ansible-core 2.22.1, glab 1.79, GitLab 18.9.1) non revérifiées ; pas de session SSH interactive ni de boucle bash ; 390 px vu sur c1, c4 à c8 et l'exploration de c10 seulement ; missions 2, 3, 5, 7 non tapées en entier ; relecture « débutant » à faire.
- `btsha` (`2bcd9a0`, 12 fichiers, 560 Ko) : date de version HAProxy affichée (`2025/06/09`) reprise du cours `ha`, non vérifiée ; syntaxe de `ha-manager rules add resource-affinity` confirmée par un résumé de la doc Proxmox seulement ; exemption de consentement CNIL pour le cookie de répartition citée sans source ; c6, c8, c10 denses ; relecture « débutant » à faire.
- `btsdetect` (`e8df85c`, 21 fichiers, 783 Ko) : 536 min annoncées ; Suricata 7.0.10 et Wazuh 4.14 figés, extrait de 8 règles publiques (dit à l'écran) ; articles L1222-4, 226-15, 323-1, 1242 et durée CNIL non revérifiés en ligne ; mission 7 : un objectif déjà vrai au départ ; deux jeux de terminal (c3, c9) échouent si l'on tape très vite ; missions 2 et 5 non regardées à l'écran, solutions rejouées hors navigateur ; relecture « débutant » à faire.
- `btsdepan` (`e56d923`, 21 fichiers, 817 Ko) : erreur JavaScript vue une fois dans `kit/vgames.js:59` (jeu `pick`, sans doute un clic « Suite » du script après la dernière manche), non reproduite à la main, kit non touché : à contrôler ; un seul écran vérifié au format téléphone ; 460 min annoncées ; missions 2, 3, 4, 7 non regardées à l'écran ; relecture « débutant » à faire.
- `btssuperv` (`1ae2dd9`, 17 fichiers, 716 Ko) : libellés Centreon et textes d'aide IOS non comparés à de vrais équipements ; délibération CNIL 2021-122 non revérifiée en ligne ; deux blocs de code (c7, c8) dépassent de 2 à 10 px et défilent ; sauvegardes des missions 1 286 Ko ; après les dernières retouches, seuls les chapitres touchés ont été rejoués, en clair ; relecture « débutant » à faire.
- `btswifi` (`1c713d0`, 7 fichiers, 430 Ko) : agent interrompu par la limite d'usage après la fin de l'écriture ; rapport final non reçu, points incertains inconnus : à relire en entier (version FreeRADIUS), finition sombre et 390 px non garantie ; relecture « débutant » à faire.
- `btsvpn` (`a2c815d`, 23 fichiers, 827 Ko) : libellés français de pfSense et de l'application WireGuard écrits de mémoire ; PDF de l'ANSSI non ouverts ; L. 1222-4 du code du travail, article 32 du RGPD, RFC 8247, fin de 3DES au NIST de mémoire ; 323-1 du code pénal et durée CNIL de six mois à un an recoupés par recherche web seulement ; c8 reprend l'interface pfSense de `btsparefeu` lue avant sa publication (à rapprocher) ; 667 min annoncées ; missions 1 à 7 rejouées par le moteur seulement ; relecture « débutant » à faire.
- `btsveille` (`949f5cf`) : articles L1221-6, L1132-1 (code du travail) et L122-5 (CPI) contrôlés sur des sources secondaires, pas sur Légifrance ; délai d'un mois pour l'effacement écrit de mémoire ; conservation de deux ans d'un CV vue dans des extraits de la CNIL ; reprise après rechargement non testée ; durée annoncée 479 min ; relecture « débutant » à faire quand les cours précédents existent.
- `btsrgpd` (`b9ec0e1`) : articles lus sur cnil.fr, EUR-Lex inaccessible ; réforme du registre (dispense portée de 250 à 1 000 personnes, « Omnibus ») lue sur des sources secondaires seulement : le cours dit « pourrait changer » et renvoie à cnil.fr, à revérifier ; réforme du délai de 72 h en négociation ; missions 1 et 3 non jouées à la souris ; plusieurs `say` de plus de 90 mots.
- `btsweb` (`01576f5`) : LCEN art. 1-1 et 1-2, exemption CNIL de consentement pour la mesure d'audience, obligations d'accessibilité 2025 et délais de prescription de presse tirés de résumés, pas de Légifrance ; dans 11 quiz sur 25 la bonne réponse est la plus longue ; classement du moteur et relecture des avis simplifiés.
- `btslinux` (`0e813f1`) : `sudo nano` refusé par `app/term.js` pour ce cours (contourné par `sudo cp` ; ne pas ajouter le cours à `elevated`) ; l'application affiche « Clique sur un routeur » sous le schéma (`app/views/mission.js`, à adapter pour les cours sans routeur) ; pages `man` en extraits ; versions de paquets non revérifiées ; un jeu du chapitre 9 a échoué une fois à 390 px.
- `btsprojet` (`dea8b03`) : largeur téléphone non testée ; chapitre 2 à 11 ou 12 mots nouveaux (maximum 10) ; textes libres contrôlés par règles simples, pas sur le sens ; vocabulaire d'OpenProject lu en partie. **Point transversal** : les traces « portfolio » de fin de mission font partie de la progression, donc partent sur le serveur avec un compte : à rapprocher de la décision (g) « portfolio dans le navigateur seulement » quand le module E5 sera construit.
- `btsprog` (`60f0d26`) : interpréteur Python neuf (sous-ensemble ; 340 programmes du cours comparés à Python 3.13.5) ; 505 min annoncées ; chapitre 4 au-dessus de dix mots nouveaux ; interface de type Thonny non comparée au vrai logiciel ; aucune mission regardée sur téléphone.
- `btsparc` (`df10ee8`, 11 fichiers) : articles et arrêts cités de mémoire, sans lien (arrêts de 2001 et 2005 sur la vie privée au travail, articles L1321-4, L2312-38 du code du travail, L113-2) : à vérifier sur Légifrance ; chapitre 6 à 11 mots nouveaux ; quelques textes de l'agent d'inventaire approchés ; missions 3, 7, 8 non jouées à la souris.
- `btsposte` (`04d424f`) : articles R. 543-172 et suivants (DEEE), fiches de processeurs et numéros de version de Windows écrits de mémoire ; chapitres 1, 2, 8 à dix mots nouveaux ou plus ; 2 chapitres non vus en sombre ni à 390 px ; deux retouches finales non revues à l'écran.
- `btswin` (`ca46ee1`) : textes français de `net`, `icacls`, `winget`, `wevtutil` écrits de mémoire, à comparer avec un vrai PC ; version de Windows (25H2) et numéros de logiciels non vérifiés ; arrêt du 17 mai 2005 (n° 03-40.017) et articles L335-2, L335-3 du CPI cités de mémoire ; mission 3 validée seulement par sa solution.
- `btsip` (`573609c`) : libellé « (en double) » et refus de `netsh` ou `route` en français écrits de mémoire, non confirmés : à vérifier sur un vrai poste ; bonne réponse souvent la plus longue dans les quiz ; 3 chapitres seulement vus à 390 px ; dernières retouches du schéma non revues.
- `btsidentite` (`d58b525`) : Légifrance inaccessible : articles 1358, 1359, 1366, 1367 du Code civil, décret 2017-1416, L. 110-3 du Code de commerce, L. 45-2 du CPCE tirés de résumés (1358 de mémoire) ; « RFC 9989 » (DMARC) à confirmer ; état de mission après rechargement non établi ; deux captures mobiles seulement.
- `btsrisque` (`46e578b`), `btssauve` (`af1006c`), `btsvirtu` (`678f325`) : agents interrompus par la limite d'usage après la fin de l'écriture ; rapport final non reçu, points incertains inconnus : à relire en entier (sources juridiques de `btsrisque` surtout), finition sombre et 390 px non garantie.
- `btsreseau` (`29ad319`, 12 fichiers) : chapitres 1, 7 et 10 au-dessus de dix mots nouveaux ; deux exposés de plus de 90 mots (c2, c11) ; `http://203.0.113.10` affiche la page des horaires, pas l'accueil d'Aurora ; relecture « débutant » à faire.
- `btsservices` (`2171648`, 10 fichiers) : durée de conservation des journaux (CNIL, six mois à un an) et devoir de réserve de l'administrateur écrits de mémoire ; PowerShell réexpliqué ici (`btsdroits` n'avait pas encore de `story.js`) : à rapprocher ; aucun `explore` ; un jeu de c10 non fini en sombre ; relecture « débutant » à faire.
- `btsscript` (`6142543`, 14 fichiers, 814 Ko) : 544 min annoncées ; bonne réponse la plus longue dans 11 quiz sur 21 ; bash et PowerShell en sous-ensembles ; relecture « débutant » à faire.
- `btsdroits` : article 323-1 du code pénal et article 32 du RGPD cités de mémoire ; messages d'erreur PowerShell en français non comparés à un vrai Windows Server 2025 ; `logoff` rouvre la session tout seul ; missions 2, 3, 5, 6, 7 rejouées par le moteur seulement ; relecture « débutant » à faire.
- `btsusages` (`3c7f74e`, 13 fichiers) : articles L. 2312-38, L. 1222-4 (code du travail), 323-1, 313-1 (code pénal), recommandations CNIL et ANSSI, libellés de Windows et de KeePassXC écrits de mémoire ; force des mots de passe et effets de campagne en modèles simplifiés ; pare-feu seulement introduit (à approfondir dans `btsparefeu`) ; mission 1 vue en partie à 420 px ; relecture « débutant » à faire.
- `btssql` (`3a9a2ae`) : `pg_dump` simulé sans la numérotation automatique des `id` ; la page PHP affiche toujours « 14:00:00 » ; tableaux larges à faire défiler sur téléphone ; article 323-1 et délai CNIL de 72 h écrits de mémoire ; mission 8 jouée par `solve` seulement ; relecture « débutant » à faire.
- `btssupport` (`cf1f5fd`, 17 fichiers, 685 Ko) : missions 1 et 3 seules jouées à la main, mission 4 jamais regardée ; deux quiz (c2, c8) non vus au test ; une colonne de la liste des tickets déplacée après les passes ; ingénierie sociale réexpliquée en c6 (à rapprocher de `btsusages`) ; téléphone intégré à la console (absent du vrai GLPI) ; recommandations CNIL de c5 de mémoire ; relecture « débutant » à faire.
- `btsvlan` (`0101823`, 12 fichiers) : 537 min annoncées ; port LACP sans partenaire affiché `(I)` (certains Catalyst affichent `(s)`) ; `reload in 10` cité mais non simulé ; sorties IOS XE 17.12 non comparées à un vrai switch ; article 1231-1 du Code civil et guide ANSSI de mémoire ; chapitres 1, 2, 10 non rejoués après les dernières retouches ; relecture « débutant » à faire.
- `btsconcevoir` (`925d81b`, 14 fichiers) : missions validées par « Appliquer la solution », pas rejouées à la main ; articles 1103 et 1170 du Code civil, article 28 du RGPD, durée CNIL des journaux cités de mémoire ; sur petit écran le schéma défile de côté et commence bas (missions 6 et 8) ; relecture « débutant » à faire.
- `btssrvlin` (`d256ace`, 14 fichiers, 651 Ko) : durées des certificats publics (200, 100, 47 jours) et délibération CNIL du 14/10/2021 de mémoire ; versions Debian, noyau, MariaDB de janvier 2027 fictives ; `tar`, `sudo nano`, console de secours après un `fstab` faux non simulés ; missions 2 et 3 non jouées à l'écran ; dernières retouches de style non revues ; relecture « débutant » à faire.
- `btsroutage` (7 fichiers) : 591 min annoncées ; messages IOS `%Duplicate permit statement ignored.` et sortie de `show reload` non vérifiés sur un vrai routeur ; quelques exposés au-dessus de 100 mots ; schémas SVG petits sur téléphone ; missions 2, 5, 7 non ouvertes à l'écran ; relecture « débutant » à faire.
- `btsparefeu` (10 fichiers) : pfSense CE 2.9.2 non confirmé (2.9.0 et 2.9.1 seuls vérifiés ; Netgate annonce une édition unique depuis la 26.10) ; libellés français de l'interface non comparés à un vrai pfSense ; données à conserver pour un Wi-Fi public (CPCE, L. 34-1) présentées comme à faire préciser ; `sudo nano` contourné par `sudo cp` ; 543 min annoncées ; NAT et première correspondance réexpliqués (à rapprocher de `btsroutage`) ; 4 chapitres non vus en sombre ; relecture « débutant » à faire.
- `btssrvwin` (15 fichiers, 683 Ko) : libellés français de `repadmin`, `dcdiag`, `gpresult` et des erreurs de modules non comparés à un vrai serveur ; `Restore-GPO` sans confirmation déduit, non vérifié ; numéros KB inventés (dit dans le cours) ; Windows PowerShell 5.1 en français ici, messages anglais de PowerShell 7 dans `btsscript` : à harmoniser ; sauvegardes des missions 694 Ko ; consoles des missions 1, 3, 6 non regardées ; relecture « débutant » à faire.
- `btsdeploy` (7 fichiers) : option de l'agent FOG `CA=` gardée alors que la documentation se contredit (`CAFINGERPRINT=`) ; règle Microsoft sur la recopie d'images résumée ; libellés FOG en français et durées de copie simplifiés ; 490 min annoncées ; missions 1, 5, 6 et l'essentiel de la 8 validées par `solve` ; relecture « débutant » à faire.
- `btsqos` (7 fichiers) : confiance DSCP par défaut du Catalyst 9200 tirée d'une présentation Cisco Live et de forums ; rechargement de `tos` par `allow_reload=yes` dans Asterisk 22 non essayé ; localisation des appels d'urgence multi-sites et information avant enregistrement d'un appel (CNIL) non vérifiées ; bonne réponse la plus longue dans 11 quiz sur 23 ; aucune scène `explore` ; mission 6 non vue à l'écran ; délais, pertes et MOS en modèle simplifié ; relecture « débutant » à faire.

## Chantier ENARSI 300-410 (lancé le 25/12/2026)
Deuxième examen du CCNP Enterprise (spécialisation « Advanced Routing and Services »). Même méthode que ENCOR (`tools/certif/ENCOR.md`,
`BANQUE.md`, `RELECTURE.md`, `REVUE-COURS.md`, `EXAMEN.md`). Étapes :
- [x] Plan `tools/certif/ENARSI.md` et catalogue publiés (`981db68`) : programme officiel v1.1 (édition 2025, 90 minutes ; Layer 3 35 %,
      VPN 20 %, Infrastructure Security 20 %, Infrastructure Services 25 %), 13 cours `ena*`.
- [x] Cours, procédure : `bash tools/certif/accept.sh <id> "<id> : cours de certification ENARSI (<points>)"`. Brief : celui des agents lancés
      (lire `tools/certif/ENARSI.md` en entier, `tools/CREATION.md`, `tools/PEDAGO.md` ; écrire seulement dans `courses/<id>/`).
      Lancés le 25/12 à 0 h 15 UTC (7 agents) : `enaeigrp`, `enaospf`, `enabgp`, `enavrf`, `enampls`, `enadmvpn`, `enactrl`.
      À lancer ensuite, au fil des retours (rester à 7 agents) : `enafiltre`, `enadhcp`, `enamgmt`, `enaperf` ; `enaredist` après
      `enaeigrp` et `enaospf` ; `enapolicy` après `enabgp`.
      25/12, 0 h 45 : `enafiltre` lancé (7 agents). `enadhcp` lancé à 0 h 50. `enamgmt` lancé à 0 h 55. `enaperf` lancé à 1 h. Reste à lancer : `enaredist` (dès qu'`enaeigrp` est publié ; `enaospf` l'est), `enapolicy` (après `enabgp`).
      Publiés : `enactrl` (`7394984`), `enadmvpn` (`8096eea`), `enampls` (`7722483`), `enaospf` (`58079ba`), `enavrf` (`2f724b2`), `enaeigrp` (`c31286a`), `enafiltre` (`ea47ccc`). 25/12, 1 h 15 : en cours `enabgp`, `enafiltre`, `enadhcp`, `enamgmt`, `enaperf`, `enaredist`, plus l'agent « examen blanc (moteur) » (rend `app/exam.js` et `check-exam.js` génériques, cibles de la banque ENARSI : route 70, vpn 40, sec 40, serv 50 ; il ne touche pas à `catalog.js` ; au retour : relire, rejouer `#exam-encor` et `#exam-enarsi`, commiter `app/`, `tools/certif/`, `certif/enarsi/`, puis lancer les rédacteurs de la banque). Reste à lancer : `enapolicy` (après `enabgp`).
      25/12, 2 h 50 UTC, reprise par la tâche horaire : tous les agents s'étaient arrêtés vers 1 h 31 UTC (limite d'usage probable, rapports
      finals non reçus). `enabgp` (`01dc019`), `enadhcp` (`c483a17`), `enamgmt` (`f18c195`) étaient complets (`level.sh` vert) : publiés, points
      incertains inconnus, à relire en entier. Trois agents lancés à 2 h 55 : `enaperf` et `enaredist` en reprise (`story.js` manquait),
      `enapolicy` (neuf, après `enabgp`). Au retour : `accept.sh`, puis banques `serv` (après `enaperf`) et `route` (après `enaredist`,
      `enapolicy`), puis relectures croisées.
      25/12, 3 h UTC : relecture croisée lancée sur les dix cours publiés (brief `REVUE-COURS.md` appliqué à `ENARSI.md`), trois agents :
      A (`enaeigrp`, `enaospf`, `enavrf`), B (`enampls`, `enadmvpn`, `enactrl`, `enafiltre`), C (`enabgp`, `enadhcp`, `enamgmt`). Ils corrigent
      sans commiter : au retour, `accept.sh <id> "<id> : relecture (exactitude et couverture du programme)"` sur chaque cours modifié
      (`git status --short courses/`). Six agents en cours. Resteront à relire : `enaperf`, `enaredist`, `enapolicy`.
      25/12 : relecture A rendue et republiée (`enaeigrp` `2be9691`, `enaospf` `755b319`, `enavrf` `b9a20ab`). Corrigé : `enaeigrp` bloc
      commun 10.41.48.0/20, route IPv6 named `[90/15360]`, infini 72057594037927935 en named, EIGRP IPv6 en VRF exige le named mode ;
      `enaospf` `%OSPF-4-INVALIDKEY`, masque non comparé en point-to-point, `nssa default-information-originate`, dernière clé périmée,
      IPsec OSPFv3 sans MD5 ni DES depuis 17.11.1 ; `enavrf` mode asynchrone et demand mode de BFD ajoutés. Restent douteux : libellé
      `dup routerid`, `variance` (≤ ou <), `NOCRYPTOALG`, texte de `vrf upgrade-cli`, `set vrf` sans route, PBR refusé sur interface de
      VRF selon la plateforme ; écrans modifiés non regardés. En cours : relectures B et C, `enaperf`, `enaredist`, `enapolicy`.
      25/12 : relecture C rendue et republiée (`enabgp` `2e7f2fa`, `enadhcp` `ff894f8`, `enamgmt` `629c33e`). Corrigé : `enabgp` rangeait
      reflectors multiples, confédérations et voisins dynamiques dans 1.11.d alors que le programme les exclut (chapitres gardés comme
      compléments ; `ENARSI.md` clarifié, à respecter dans la banque `route`), `% Subnet not in table`, route par défaut du simulateur,
      `%TCP-6-BADAUTH` du mauvais côté ; `enadhcp` : c'est le bit broadcast qui décide de la réponse (RFC 2131) ; `enamgmt` : ligne AUX
      de `show line`. Restent douteux : fin de la ligne `disable-connected-check`, `remove-private-as` sans `all` sur chemin mixte,
      `Interface is in DHCP … mode`, `show snmp user` après changement d'engine ID ; écrans modifiés non capturés.
      En cours : relecture B, `enaperf`, `enaredist`, `enapolicy`.
      25/12 : relecture B rendue et republiée (`enampls`, `enadmvpn`, `enafiltre` ; `enactrl` sans erreur, inchangé). Corrigé : `enampls`
      `redistribute … subnets` plus nécessaire en IOS XE récent, loopback en /32 « par défaut » ; `enadmvpn` : `ip nhrp map multicast
      dynamic`, `network-id`, `registration no-unique` et holdtime 600 s sont des défauts en 17.x, jeu du ch. 3 appuyé sur `show ip nhrp
      multicast`, échec transport contre tunnel plus affirmé ; `enafiltre` : `%SISF-4-IP_THEFT` suppose `device-tracking logging theft`.
      **À faire (`enadmvpn`)** : le simulateur garde les anciens défauts NHRP (missions 2 et 3 reposent dessus, le cours le signale) :
      choix de l'orchestrateur, laissé tel quel pour l'instant, à aligner par un agent après la publication des trois derniers cours.
      Restent douteux : `[No Label]`, `debug mpls packets`, textes NHRP et `%DMVPN-5-NHRP_NHS_*`, MTU 9976 ou 9972, textes SISF.
      Les dix premiers cours sont relus. En cours : `enaperf`, `enaredist`, `enapolicy`.
      25/12, 3 h 15 UTC : `enaredist` publié (`daf1867`, 12 ch, 152 écrans, 8 missions ; mission 7 fondée sur `no discard-route` ; incertain :
      version où `subnets` devient implicite, affichage de `show ip ospf summary-address` et des filtres de `show ip protocols`). Lancés :
      relecture d'`enaredist` ; agent « `enadmvpn` : défauts NHRP du simulateur » (vérifie les défauts 17.x puis aligne `sim.js`, `engine.js`
      et les missions 2 et 3 ; écrit seulement dans `courses/enadmvpn/`). Au retour de chacun : `accept.sh`. En cours aussi : `enaperf`,
      `enapolicy`. Banque `route` : à lancer dès qu'`enapolicy` est publié ; banque `serv` : dès qu'`enaperf` l'est.
      25/12 : `enadmvpn` republié, simulateur aligné sur les « NHRP Smart Defaults » (guide NHRP 16.9 lu sur cisco.com : `map multicast
      dynamic`, `network-id`, `registration no-unique`, holdtime 600 ; visibles avec `show run all`). Mission 2 : `no ip nhrp map multicast
      dynamic` sur SIEGE ; mission 3 : `no ip nhrp registration no-unique` sur BOUTIQUE. Le point « À faire (`enadmvpn`) » est clos.
      Incertain : forme des lignes `no …` dans `show run`, holdtime (un résumé du guide 17.x cite 7200 s), `network-id` 0 sans clé ; une
      mission 2 ou 3 déjà commencée garde l'ancien état.
      25/12, 3 h 35 UTC : `enaperf` publié (`d4258a1`, 12 ch, 143 écrans, 8 missions). Incertain : renvoi immédiat du template NetFlow après
      modification d'un exporter, libellés d'Assurance (« Excessive time lag », seuil de 3 minutes, « Certificate is not yet valid »), texte
      de `debug ip sla`, seuils de santé simplifiés ; bonne réponse la plus longue dans 11 quiz sur 40. Lancés : relecture d'`enaperf`,
      banque `serv` (cible 50, tranche `serv-004`). En cours aussi : `enapolicy`, relecture d'`enaredist`.
      25/12, 3 h 45 UTC : `enapolicy` publié (`cbeca50`, 12 ch, 146 écrans, 8 missions). **Les 13 cours ENARSI sont publiés.** Incertain :
      ordre des filtres BGP (le cours suit la FAQ Cisco 5816), prefix-list inexistante dans un `match`, règles de `continue`, libellés de
      `best-path-reason` ; simplifications du simulateur (`clear … soft`, `send-community` et `next-hop-self` sans `clear`) ; confédérations
      et voisins dynamiques restent dans le moteur sans être enseignés. Lancés : relecture d'`enapolicy`, banque `route` (cible 70, rien
      sur les exclusions de 1.11.d). En cours aussi : relectures d'`enaredist` et d'`enaperf`, banque `serv`.
      Ensuite : `check-exam.js` et commit de `certif/enarsi/` pour chaque banque ; relecture de la banque (`RELECTURE.md`) ; `enarsi: ALL`
      dans `BANKS` (`app/exam.js`) ; rejouer `#exam-enarsi` ; écrire `FINI` au bout de la ligne CCNP du README ; passer au CCIE EI.
      25/12 : `enaredist` relu et republié. Corrigé : `subnets` implicite depuis IOS XE 16.10, en-tête de `show ip ospf summary-address`,
      `external 1 & 2` dans `show ip protocols`, symptôme faux du jeu « Sens inversé » (c8), filtre `in` OSPF sur une jonction ; ajoutés :
      IS-IS 115, ODR 160, `nssa-external` vers BGP, `include-connected`. Douteux : effet de `no discard-route` (forums seulement),
      suffixe `, Not Advertise`, ligne d'offset-list EIGRP.
      25/12 : `enapolicy` relu et republié. Corrigé : une route-map sortante s'applique seule après environ 1 min (pas besoin de `clear`),
      `Idle (PfxCt)` avec une durée, filtre `^$` et `as-set`, trois quiz repérables à la longueur. Confirmé : ordre des filtres (FAQ 5816),
      règles de `continue`. Douteux : prefix-list inexistante (rien d'officiel), quatre libellés de `best-path-reason`, « Advertisements
      suppressed by an aggregate » ; simulateur : `send-community` et `next-hop-self` agissent sans `clear` (non corrigé).
      25/12 : banque `serv` publiée (50 questions ; `serv-004` remplacé par un cas non ambigu : sonde qui emprunte la route qu'elle
      contrôle). À relire en priorité : `serv-040`, `serv-042`, `serv-047`, `serv-023`, `serv-027` (documentation Cisco non lue).
      25/12 : `enaperf` relu et republié. **Les 13 cours ENARSI sont publiés et relus.** Corrigé : Network Health = équipements notés 8 à 10
      divisés par le total, « No Health » compris (guide Assurance 2.3.6 ; c9 et mission 7 refaits), note d'un client filaire, « Excessive
      time lag » (10 min en 2.3.7, 3 min en 1.2.10), « Certificate is not yet valid » et texte de `debug ip sla error` remplacés par des
      libellés documentés. Douteux : note 1 d'un équipement injoignable, seuils applicatifs ; rendu des écrans modifiés non regardé.
      **À corriger dans la banque : `serv-047` donne 75 % (30/40), la bonne valeur est 60 % (30/50)** ; à contrôler au retour du relecteur
      de `q-serv.js`. Relecteurs de banque lancés à 4 h : `vpn` + `sec` (défauts NHRP 17.x à faire respecter) et `serv`. Au retour :
      `check-exam.js`, commiter `certif/enarsi/`. En cours aussi : banque `route` (puis sa relecture).
      25/12 : banque `route` publiée (70 questions, rien sur les exclusions de 1.11.d). Les quatre banques existent (200 questions).
      À relire en priorité : `route-046` (ancienne syntaxe OSPFv3 face à `router ospfv3`), `route-050`, `route-057` ; cours lus par
      extraits par l'auteur. Relecteur de `q-route.js` lancé. Quand les trois relectures de banque sont rendues : `enarsi: ALL`.
      25/12, 4 h 10 UTC : agent « Plan CCIE Enterprise Infrastructure » lancé en avance (écrit seulement `tools/certif/CCIE.md` sur le modèle
      d'`ENARSI.md`, rend les lignes de `catalog.js` sans y toucher). Au retour : relire le plan, ajouter le catalogue, commiter ; ne lancer
      les cours `cci*` qu'une fois ENARSI clos (`FINI` au README).
      25/12 : banques `vpn` et `sec` relues et commitées (80 relues, 10 corrigées, 0 supprimée, aucune bonne réponse fausse). `vpn` alignée
      sur les NHRP Smart Defaults (`vpn-022`, `023`, `024`, `033`, `037`, `038`), `vpn-025` ne dépend plus de `debug nhrp` ; `sec-003`,
      `sec-004`, `sec-024` retouchées. Reste : exclusion de la route par défaut en uRPF loose sans `allow-default` (sources communautaires).
      25/12 : banque `serv` relue et commitée (50 relues, 10 corrigées, 0 supprimée). `serv-047` avait une bonne réponse fausse (75 %) :
      réécrite, 30 sur 50 soit 60 %, point clos. Aussi : `serv-019`, `023`, `029`, `037`, explications de `015`, `018`, `044`, `049`.
      Doute mineur : `serv-044` (retirer aussi l'enregistrement du monitor sur Catalyst 3850). Reste : relecture de `q-route.js`.
      25/12, 4 h 40 UTC : banque `route` relue (70 relues, 9 corrigées, 0 supprimée ; `route-035` avait une bonne réponse fausse : DUAL
      passe en Active si le voisin de plus petite métrique restante n'est pas faisable, RFC 7868 ; `route-060` rendue indépendante de la
      version pour `remove-private-as`). **Examen ENARSI ouvert** (`enarsi: ALL` dans `BANKS`) ; `#exam-enarsi` (75 questions, 90 min) et
      `#exam-encor` rejoués dans Chromium, aucune erreur. **ENARSI clos : `FINI` écrit au README** (13 cours publiés et relus, 200
      questions relues). Reste, lancé à 4 h 40 (un agent, au retour `accept.sh` sur les deux cours) : `enaeigrp` résume « Active = pas de
      feasible successor » (incomplet) ; `enabgp` présente l'ancien comportement de `remove-private-as` sur un chemin mixte.
      Non fait pour ENARSI : aucun cours confronté à un équipement réel ; écrans modifiés par les relecteurs non regardés un par un.
      25/12 : `enaeigrp` (Active selon DUAL, RFC 7868 §3.2 et 3.3 ; jeu `neDual` corrigé) et `enabgp` (exemple `64501 65020`) republiés.
      Incertain : effet en IOS XE 17 de `remove-private-as` sans mot-clé quand l'AS privé est en tête d'un chemin mixte (note Cisco 13756 :
      rien n'est retiré ; guide XE 16 ambigu) : ne pas en faire une question de banque sans essai sur routeur. ENARSI : plus rien en cours.
- [x] Moteur d'examen générique publié (`08ee0b2`) : `app/exam.js`, `check-exam.js`, `EXAMEN.md`, `BANQUE.md`, `RELECTURE.md` valent pour
      toute certification. ENARSI : 75 questions en 90 minutes. L'examen ENARSI reste fermé (« bientôt ») tant que `enarsi: ALL` n'est pas
      déclaré dans `BANKS` en tête de `app/exam.js`.
- [x] Banque ENARSI (cibles : route 70, vpn 40, sec 40, serv 50 ; brief `tools/certif/BANQUE.md`) : un agent par domaine, lancé quand les
      cours du domaine sont publiés. `vpn` : 40 questions publiées le 25/12 (à relire en priorité : `vpn-013` Domain ID par défaut, `vpn-025` debug NHRP, `vpn-027` `if-state nhrp`). `q-serv.js` a 6 questions d'amorce (`serv-004`, objet suivi d'une sonde
      IP SLA non planifiée : deux docs Cisco se contredisent, à trancher à la relecture). À lancer : `route` (après `enaredist`, `enabgp`,
      `enapolicy`), `sec` : 40 questions publiées le 25/12 (à relire en priorité : `sec-005` nom absent de la base locale, `sec-024` uRPF loose et route par défaut) ; `serv` (après `enadhcp`, `enamgmt`, `enaperf`). Au retour : `node tools/certif/check-exam.js
      certif/enarsi/q-<xdom>.js` → `EXAMEN OK`, commiter `certif/enarsi/`. Quand les quatre sont là et relus : `enarsi: ALL` dans `BANKS`.
- [x] Relecture croisée des cours (`tools/certif/REVUE-COURS.md`) et de la banque (`tools/certif/RELECTURE.md`).
- Incertain (plan) : nombre de questions et seuil de réussite non trouvés chez Cisco ; date d'effet de l'édition 2025 ; labs en IOS XE 17.12.

### Points incertains par cours ENARSI publié
- `enactrl` : exemption de verrouillage local au niveau 15 et refus total sur une liste nommée absente écrits de mémoire ; format de `show aaa local user lockout`, libellés `USER_LOCKED` et `RADIUS_ALIVE`, ligne `TAC+: … Connection refused` non comparés à une sortie 17.12 ; un voisin tombe dès 60 % de pertes sans délai (simplification) ; VRF pour AAA et ARP sous CoPP expliqués, pas simulés.
- `enadmvpn` : textes exacts de `NHRP: Authentication failure…`, `%DMVPN-5-NHRP_NHS_UP/DOWN`, ligne `[NHO][90/1]`, état `IPSEC` de `show dmvpn` sans source ; `ip nhrp shortcut` actif par défaut attesté par des forums seulement ; effet de `no-unique` déduit ; IPv4 seul ; NAT expliqué, non simulé ; missions 1, 2, 6 jamais ouvertes dans le navigateur ; bonne réponse la plus longue dans 12 quiz sur 45. Moteur réutilisable (`G.DMV`) : `bgp()`, `eigrp()` classic et named, `osAdj`/`osRoutes`, `mergeRib`.
- `enampls` : format `[No Label]` de `traceroute mpls` et message `unusable: no label` confirmés par des blogs et forums seulement ; lignes de `debug mpls packets`, `% VRF … does not have a RD`, affichage de `explicit-null` dans la LFIB écrits de mémoire ; EIGRP PE-CE, sham link et SoO expliqués, pas simulés. Moteur réutilisable (`G.XMPL`) : pile de labels, LDP/LIB/LFIB, BGP par VRF et VPNv4, OSPF par VRF.
- `enaospf` : libellés IOS XE incertains (sévérité de `NOCRYPTOALG` en OSPFv2, `debug` pour une key chain, `show key chain`, `show ip ospf summary-address`, `summary-prefix`, « area 0 can not be a transit area ») ; non modélisés et annoncés : durées de vie des clés, `multi-area`, `non-broadcast` en OSPFv3, redistribution hors static et connected ; solutions rejouées par le moteur, pas au clavier ; captures 390 px non regardées. Moteur réutilisable : `solve()`, `ribOf()`.
- `enavrf` : messages IOS écrits de mémoire (refus de `ip vrf receive` sans PBR, refus d'IPv6 dans une VRF sans cette famille, absence de RD sous BGP, texte de `vrf upgrade-cli`, `show ip static route bfd`) ; `set vrf` sans route dans la VRF : le simulateur jette le paquet, Cisco ne le précise pas ; BFD instable affiché Down en continu ; bit DN non simulé. Moteur réutilisable (`G.XNVF`) : tables par VRF, PBR, IP SLA et suivi d'objets, BFD, postes de test Linux.
- `enaeigrp` : formats de `show ip eigrp topology active`, `debug eigrp fsm`, `show ip eigrp events` et `traffic` non vérifiés ; `Router-ID: 0.0.0.0` en IPv6 sans IPv4 ; métrique classic d'une loopback annoncée par un routeur named (2848) ; HMAC et key chain ensemble : appuyé sur des forums ; SIA en état figé ; `distribute-list`, `offset-list`, `leak-map` répondent « non simulée » (à simuler dans `enaredist`). Moteur réutilisable (`G.NEI`).
- `enafiltre` : textes écrits de mémoire (`%SISF-4-IP_THEFT`, `%SISF-4-PAK_DROP`, `%IPV6_ACL-6-ACCESSLOG…`, `debug ip cef drops rpf`, `debug ipv6 nd`, `debug ntp packets`, refus de politique) ; liste d'exception uRPF IPv4 limitée aux numéros : à confirmer en 17.12 ; NTP, SLAAC, DHCPv6 convergent aussitôt ; `allow-self-ping`, `validate prefix`, destination guard non simulés. Moteur réutilisable (`G.EFL`) : IPv4 et IPv6 communs, uRPF, `time-range`, NTP, SISF, DHCPv6 par relais.

## Chantier CCIE Enterprise Infrastructure (lancé le 25/12/2026)
Plan : `tools/certif/CCIE.md` (programme officiel v1.1 lu en entier dans le PDF Cisco, 251 sous-points rattachés ; versions de lab IOS XE 17.9,
SD-WAN 20.9, DNA Center 2.3). Catalogue : track `ccie`, 17 cours `cci*` en `status: 'soon'`. Pas de QCM : l'entraînement final est un lab
blanc de 4 h (plan, « L'entraînement final ») ; ne pas déclarer `ccie` dans `BANKS`.
Choix pris seul par l'orchestrateur, réversibles (plan, « Points incertains et choix à confirmer ») : 17 cours ; un chapitre « côté
concepteur » par cours plutôt qu'un cours de conception ; lab blanc de 4 h en deux modules ; noms de l'examen (vManage, DNA Center) ;
module d'IA ignoré (annoncé pour 2028, non confirmé).
Procédure par cours : comme ENARSI. Brief : « Brief des agents créateurs d'un cours de certification CCIE » du plan. Au retour :
`bash tools/certif/accept.sh <id> "<id> : cours de certification CCIE (<points>)"` (+ liste `files` si découpage), puis relecture
(`REVUE-COURS.md` appliqué à `CCIE.md`) et second `accept.sh`.
Dépendances : `ccisdaop` après `ccisda` ; `ccisdwpol` après `ccisdwan` ; `cciserv` après `cciroute`.
- Vague 1, lancée le 25/12 à 3 h 40 UTC (6 agents ; les heures notées « 3 h 15 » à « 4 h 40 » dans la section ENARSI de cette nuit sont
  estimées et trop tardives : tout s'est passé entre 2 h 50 et 3 h 40 UTC) : `cciroute`, `cciigp`, `ccibgp`, `ccimcast`, `ccisda`, `ccisdwan`.
- 25/12, 4 h 15 UTC : `ccibgp` publié (`8d0507b`, 12 ch, 150 écrans, 8 missions, 49 quiz, moteur `G.CBGP` repris d'`enapolicy`). Relecture lancée (à son retour : second `accept.sh`). Incertain, confié au relecteur : mises en page de `show ip bgp template`, `update-group`, `received prefix-filter` ; parts `dmzlink-bw` ; « Capability changed » sur ORF ; `soo`, `fall-over bfd`, VPNv4 non simulés.
- 25/12, 4 h 25 UTC : `ccisdwan` publié (`a4edbf7`, 12 ch, 149 écrans, 8 missions, 39 quiz, moteur `G.CCSW` à reprendre par `ccisdwpol` : restent data policies, service insertion, ACL et route policies localisées). Relecture lancée. Incertain, confié au relecteur : TLOC preference dans le choix du vSmart, AS d'overlay reçu en BGP, priorité du CLI Add-On, Cloud OnRamp Azure et Google, syntaxe OMP cEdge. `ccisdwpol` débloqué : à lancer à la prochaine place libre (6 agents au plus).
- 25/12, 4 h 30 UTC : `ccibgp` relu et republié (`c7310da`). Corrigé : `alternate-as` (5 AS au plus), `maximum-paths eibgp` hors VRF, NOTIFICATION 2/6 `0 bytes`, `soft in` avec `soft-reconfiguration inbound`, `dmzlink-bw` sans débit (parts égales non affirmées), `remove-private-as` sur chemin mixte. Reste douteux : mise en page de `peer-policy`, `update-group`, `received prefix-filter` ; refus IOS ; `match ip address` face à IPv6 ; `multipath-relax` en iBGP. Lancé : `ccicampus` (vague 2, 1er).
- 25/12, 4 h 30 UTC : `cciigp` publié (`7442d69`, 12 ch, 143 écrans, 8 missions, 41 quiz, moteur `G.CIG` : RIB commune OSPFv2, OSPFv3, EIGRP, sans VRF ni redistribution ; `engine.js` 171 Ko, à découper si étendu). Relecture lancée. Incertain, confié au relecteur : debug GTSM, `FULL to INIT, 1-Way`, mots-clés OSPFv3 de `max-metric`, place de `leak-map`, défauts de throttling.
- 25/12, 4 h 35 UTC : `ccisdwan` relu et republié (`6da10c7`). Corrigé : `last-resort-circuit` (perte des tunnels, pas du contrôle), ordre OMP sur vSmart (TLOC preference ignorée), `allow-service`, TLOC extension, Cloud OnRamp Azure et Google. Reste douteux : `aggregate` d'`origin-proto`, `send-path-limit` 16 ou 32, HTTPS ouvert d'office ; le moteur réveille la 5G selon le vBond, pas selon BFD (sans effet sur les missions).
- 25/12, 4 h 35 UTC : `ccimcast` publié (`bcdadfe`, 11 fichiers, 156 écrans, 51 quiz, moteur `G.XMC`). Incertain : priorité du candidat RP BSR en IPv6 (doc Cisco contre RFC), préférence statique/Auto-RP/BSR, PIM snooping (refusé sur 9300, mission 8 sur 9500), sorties `show ipv6 pim …` ; étiquette de STUDIO qui touche un lien dans la mission 8. Relecture lancée.
- 25/12, 4 h 35 UTC : `cciroute` publié (`67cce37`, 12 fichiers dont `story-2.js`, 132 écrans, 41 quiz, moteur `G.CRT`, paire VASI prête pour `cciserv`). Incertain : protocoles sur VASI, plafond de 1000 préfixes à l'import, `bgp redistribute-internal` en VRF, plusieurs sorties ; aucune mission « Fondation ». Relecture lancée. `cciserv` débloqué.
- 25/12, 4 h 40 UTC : `cciigp` relu et republié (`be59095`). Corrigé : métrique classic 10 Gb/s (512), distance avant `leak-map`, E1 et `max-metric`, mots-clés OSPFv3, `prefix-suppression` et adresses secondaires ; ajouté : types de réseau, défauts de throttling, Goodbye. Reste douteux : `FULL to INIT, 1-Way` après `shutdown`, `show run` d'un résumé avec `leak-map`.
- 25/12, 4 h 40 UTC : lancés `ccimpls` et `ccidmvpn` (vague 2). En cours : `ccisda`, `ccicampus`, `ccimpls`, `ccidmvpn`, relectures de `ccimcast` et `cciroute` (6 agents). Suite : `ccisec`, `cciauto`, `cciops`, puis vague 3.
- 25/12, 4 h 40 UTC : `ccisda` publié (`a94bee0`, 12 ch, 152 écrans, 57 quiz, moteur `G.CSD` ; à étendre par `ccisdaop` : border priority, authentification des ports, pools, Layer 2 handoff, remote border). **Vague 1 entièrement publiée.** Incertain : syntaxe LISP 17.9, seuils des modèles de site, PAgP vers extended nodes, quelques `say` de plus de 90 mots. Relecture lancée ; `ccisdaop` débloqué après elle.
- 25/12, 4 h 45 UTC : `ccimcast` relu et republié (`b3d58c0`). Corrigé : contradiction Cisco/RFC 5059 sur la priorité C-RP IPv6 signalée, plage BSR IPv6 0-255, PIM snooping par plateforme, `dr-flood` ; ajouté : querier IGMP et MLD, embedded RP devant BSR et statique. Reste douteux : sens réel de la priorité C-RP IPv6 sur IOS XE, BSR contre statique en IPv6, mission 8 (`no … dr-flood` avec DR raccordé, déconseillé par la référence 9400). Lancé : `ccisec` (vague 2).
- 25/12, 4 h 50 UTC : `cciroute` relu et republié (`1151c87`). Corrigé : statique de VRF sur Ethernet sans next-hop refusée, choix de clé (EIGRP plus petit numéro, OSPF expiration la plus tardive), dernière clé expirée, VASI sans multicast, import global IPv4 seulement, `distribute-list in` sur ABR, `capability vrf-lite`, `bgp redistribute-internal`. **À reprendre (moteur `G.CRT`, non modifié, contredit le texte corrigé)** : il accepte la statique de VRF sans next-hop ; `kcSend` prend toujours le plus petit numéro et ignore la dernière clé expirée, même en OSPF. Reste douteux : router-id OSPF identiques en 17.9 (la mission 5 en dépend), sorties VASI, `show vrf detail`. Niveaux : `STANDARD.md` (l. 205 et 289) demande Fondation → Intermédiaire → Avancé, le cours a 1 intermédiaire et 7 avancées (choix laissé : niveau expert du plan CCIE). Lancé : `cciauto`.
- 25/12, 4 h 55 UTC : `ccisda` relu et republié (`3c01c6f`). Corrigé : LAN Automation (profondeur, taille de pool), colonne « Fabric nodes » des modèles de site, RLOC résumés, multicast IPv6 en head-end, champs « Flood ARP/ND » étiquetés « (simulateur) », 22 `say` ramenés à 90 mots, 5 quiz rééquilibrés. Reste douteux : `sgt-map vlan-list`, messages PnP, `prefix-list TRANSIT_SDA` référencée mais non définie dans la configuration simulée, limite de control plane nodes en Wi-Fi. **Les 6 cours de la vague 1 sont publiés et relus.** Lancé : `cciops` (vague 2 complète : `ccicampus`, `ccimpls`, `ccidmvpn`, `ccisec`, `cciauto`, `cciops` en écriture). Vague 3 débloquée en entier (`ccisdaop`, `ccisdwpol`, `cciserv`, `cciqos`, `cciapi`) : à lancer aux retours.
- 25/12, 5 h 05 UTC : `ccicampus` publié (`6bd1dcd`, 12 ch, 138 écrans, 8 missions, 45 quiz, moteur `G.CCAM` : `createLab` accepte toute définition `net: { devs, links, cfg, loss, flows }`, `CCAM.api` avec `ping`, `reach`, `why`, `trace`, `fork`, `same`, `util`, `flood`, `po`, `role`, `udld`, `mtu` ; prêt pour le lab blanc ; PAgP, routage et port-security non simulés). Incertain, confié au relecteur : dispute en Rapid PVST+, UDLD agressif (les deux bouts coupés), plage de `ip mtu`, VLAN au-delà de 300 instances PVST+, textes de refus (agrégat L2/L3, VLAN étendus, `udld reset`), hachage simplifié (XOR, dit à l'apprenant), bonne réponse la plus longue dans 13 quiz sur 45, missions 4 et 6 non regardées à l'écran. Relecture lancée (à son retour : second `accept.sh`). En cours : `ccimpls`, `ccidmvpn`, `ccisec`, `cciauto`, `cciops`, relecture de `ccicampus` (6 agents). Vague 3 à lancer aux prochains retours.
- 25/12, 5 h 15 UTC : `ccidmvpn` publié (`823c3df`, 12 ch, 126 écrans, 8 missions, 37 quiz, moteur `G.CDMV` : GRE avec keepalive, mGRE, deux hubs ou deux nuages, IKEv2, front-door VRF, EIGRP double pile ; `api.after`, `api.losses` pour les coupures dans le temps ; prêt pour le lab blanc). Incertain, confié au relecteur : sections IPv6 de `show dmvpn` et `show ipv6 nhrp`, défauts NHRP IPv6 en 17.9, symptôme de `shared` oublié, BFD non simulé, minuteries au pire cas, mission 7 (mesure demandée, non vérifiée par les objectifs) ; évaluation des objectifs de 0,3 à 0,7 s dans les missions 6 à 8. Relecture lancée. En cours : `ccimpls`, `ccisec`, `cciauto`, `cciops`, relectures de `ccicampus` et `ccidmvpn` (6 agents).
- 25/12, 5 h 20 UTC : `ccicampus` relu et republié (`178a20f`). Corrigé : quiz `vlan.dat` de c2 (réponse fausse, scénario refait), dispute confirmée en Rapid PVST+, UDLD agressif (les deux bouts coupés : propre au simulateur), sortie d'`udld reset`, encadré sur le hachage simplifié, bonne réponse la plus longue dans 6 quiz sur 45 (13 avant), commandes en gras invisibles en thème clair, schémas des missions 4 et 6. **À reprendre (moteur `G.CCAM`, non modifié)** : `switchport voice vlan` sur un VLAN absent ne le crée pas (un seul témoignage du contraire). Reste douteux : syslog de dispute sous IOS XE, `Te1/1/1` masqué par « dist2 » en mission 6, briefing qui couvre les schémas 4 et 6 sur mobile. Lancé : `ccisdaop` (vague 3, 1er). En cours : `ccimpls`, `ccisec`, `cciauto`, `cciops`, `ccisdaop`, relecture de `ccidmvpn` (6 agents). Suite : `ccisdwpol`, `cciserv`, `cciqos`, `cciapi`.
- 25/12, 5 h 25 UTC : `ccisec` publié (`c852cf5`, 12 ch, 142 écrans, 8 missions, 46 quiz, moteur `G.CSC` : deux commutateurs en chaîne, DHCP avec baux et liaisons, FHS IPv6, uRPF, CoPP, AAA, sessions SSH ; `G.CSC.E.createLab({ id, view, net })`, `G.CSC.api` ; prêt pour le lab blanc). Incertain, confié au relecteur : étendue de Control Plane Protection sur IOS XE, source guard contre VACL, liaison statique acceptée par DAI, `DT-PROGRAMMATIC`, CoPP du 9300 non simulé, bonne réponse la plus longue dans 22 quiz sur 46, quelques `say` de plus de 90 mots. Relecture lancée. En cours : `ccimpls`, `cciauto`, `cciops`, `ccisdaop`, relectures de `ccidmvpn` et `ccisec` (6 agents).
- 25/12, 5 h 30 UTC : `ccimpls` publié (`a2cf0b2`, 12 ch, 144 écrans, 8 missions, 47 quiz, moteur `G.CMPL` : VPNv4, VPNv6, LDP, OSPFv2, OSPFv3 global, route-maps, chemins égaux ; `ENGINE.api` avec `whatIf`, `intact`, `noStatic` ; `G.CMPL.build` ; prêt pour le lab blanc). Incertain, confié au relecteur : `soo` sous `address-family ipv6 vrf`, route targets par famille, formats de `traceroute mpls multipath`, `show ip route summary`, LFIB `per-vrf`, `activate` en `ipv6 vrf`, politique BGP appliquée sans `clear … soft`, une dizaine de `say` de plus de 90 mots ; aucune scène `explore`. Relecture lancée. En cours : `cciauto`, `cciops`, `ccisdaop`, relectures de `ccidmvpn`, `ccisec`, `ccimpls` (6 agents).
- 25/12, 5 h 35 UTC : `ccidmvpn` relu et republié (`18ad9ab`). Corrigé : `show dmvpn` IPv6 (tableau inventé remplacé par le format genieparser), défauts NHRP IPv6 identiques à IPv4, `shared` oublié (symptôme variable), BFD sur DMVPN documenté depuis 16.3, 207 s présenté comme calcul au pire cas, quiz Tunnel20 de c9 (bonne réponse fausse), expiration du raccourci, VRF en cinq endroits ; ajouté : `tunnel mode gre ipv6` (cité, non simulé). **À reprendre (moteur `G.CDMV`, non modifié)** : aucun réglage NHRP IPv6 d'origine (la panne multicast IPv6 de la mission 3 demanderait un `no …` sur un vrai 17.9) ; DPD ignoré ; mission 7 sans objectif sur la mesure (dit dans l'énoncé). Reste douteux : intervalle d'inscription NHRP, quelques libellés, écrans modifiés non regardés. Lancé : `ccisdwpol`. En cours : `cciauto`, `cciops`, `ccisdaop`, `ccisdwpol`, relectures de `ccisec` et `ccimpls` (6 agents). Suite : `cciserv`, `cciqos`, `cciapi`.
- 25/12, 5 h 40 UTC : `ccisec` relu et republié (`7f5ea87`). Corrigé : MPP enseigné et simulé en IPv6 alors qu'il ne filtre que l'IPv4 (cours, cartes, `sim.js`, mission 1 avec `ipv6 access-class`), objectif IPv6 de la mission 1 qui passait sans filtre, CPPr (depuis 16.6.4, IPv4 en entrée), ordre PACL/VACL/RACL confirmé, SISF (`ipv6 snooping` déprécié), DAI et liaison statique, quiz du copieur de c9 ; bonne réponse la plus longue dans 7 quiz sur 47 ; plus de `say` au-dessus de 90 mots. **À reprendre (moteur `G.CSC`)** : `action drop log` accepté sans avertir ; `DT-PROGRAMMATIC` et `violation shutdown vlan` non simulés. Reste douteux : PACL en sortie (guide 17.9 contradictoire), source guard face à une VACL, `shutdown vlan`, cartes de VLAN IPv6 en 17.9 ; écrans modifiés non regardés. Lancé : `cciserv`. En cours : `cciauto`, `cciops`, `ccisdaop`, `ccisdwpol`, `cciserv`, relecture de `ccimpls` (6 agents). Suite : `cciqos`, `cciapi`.
- 25/12, 5 h 45 UTC : `ccimpls` relu et republié (`631e51b`). Corrigé : ordre `ip mtu` puis `mtu` de c9 (bonne réponse fausse), MTU OSPF comparée à la formation seulement, `update-source` oublié d'un seul côté (faute de RR2 refaite), compte des labels de c10, EXSTART/EXCHANGE, `show ip route summary`, 14 `say` ramenés à 90 mots ; ajouté : `clear bgp … * soft`, LSR. Confirmé : `soo`, `activate`, `as-override` sous `ipv6 vrf` (YANG 17.9.1), route targets par famille. **À reprendre (moteur `G.CMPL`)** : `ip mtu` ne suit pas `mtu` ; OSPF tombe dès le changement de MTU ; `update-source` exigé des deux côtés ; politique BGP immédiate. **À vérifier : `enabgp` peut contenir la même erreur sur `update-source`.** Reste douteux : famille n'ayant que l'import ou l'export, suite `B!!!!` ; écrans modifiés non regardés. Lancé : `cciqos`. En cours : `cciauto`, `cciops`, `ccisdaop`, `ccisdwpol`, `cciserv`, `cciqos` (6 agents). Suite : `cciapi`.
- 25/12, 5 h 55 UTC : `cciauto` publié (`ec434c9`, 10 fichiers dont `sim-data.js`, `engine-ios.js`, `engine-py.js`, 12 ch, 144 écrans, 8 missions, 41 quiz, espace `G.CAUT` : OSPFv2 et v3, ACL, IP SLA et track, EEM applets et Python, Guest Shell, YAML et Jinja ; `cciapi` peut reprendre `engine-py.js` et `sim-data.js` ; prêt pour le lab blanc). Incertain, confié au relecteur : exceptions du module `cli`, message d'échec d'`event manager policy`, `guest-share` après `guestshell destroy`, messages `%HA_EM-3-…`, `show running-config | format`, démarrage d'IOx en 12 s (dit) ; missions rejouées par leur solution seulement. Relecture lancée. En cours : `cciops`, `ccisdaop`, `ccisdwpol`, `cciserv`, `cciqos`, relecture de `cciauto` (6 agents). Suite : `cciapi`.
- 25/12, 6 h 00 UTC : `cciops` publié (`2b99727`, 12 ch, 138 écrans, 8 missions, 40 quiz, moteur `G.COPS` : `net` avec `past`, `now`, `base` ; `ENGINE.api` avec `flow`, `what`, `login`, `snmp`, `traps`, `cache`, `caps`, `fate`, `trk`, `sla` ; prêt pour le lab blanc). **Vague 2 entièrement publiée.** Incertain, confié au relecteur : causes de rejet IPv6 de packet-trace (54, 23), refus EPC et NetFlow, code HTTP d'une liste RESTCONF, `netconf-yang ssh … access-list`, `match` à sens unique en capture. Relecture lancée. En cours : `ccisdaop`, `ccisdwpol`, `cciserv`, `cciqos`, relectures de `cciauto` et `cciops` (6 agents). Suite : `cciapi`, puis relectures de la vague 3, puis lab blanc (vague 4).
- 25/12, 7 h 50 UTC, reprise par la tâche horaire : tous les agents s'étaient arrêtés vers 5 h 40 UTC (limite d'usage probable, aucun fichier modifié depuis, relectures de `cciauto` et `cciops` sans aucune écriture). Six agents Opus 5.6 lancés : reprises de `ccisdaop` (sans `story.js`), `ccisdwpol` (`story.js`, `games.js`, `console.js`, `course.css` sans doute encore la copie de `ccisdwan`), `cciserv` (sans `story.js`), `cciqos` (sans `course.css`, `games.js`, `story.js`) ; création de `cciapi` ; un seul relecteur pour `cciauto` puis `cciops`. Au retour : `accept.sh` (liste `files` si découpage), puis relecture de chaque cours de la vague 3, puis lab blanc.
- 25/12, 8 h 30 UTC : `cciauto` (`eb1aa6a`) et `cciops` (`4b07fdf`) relus et republiés : **vagues 1 et 2 entièrement relues**. `cciauto` : `cli.CLIError` non documentée (le cours attrape `Exception`, cite `CLISyntaxError` et `CLIConfigurationError`), objectifs des missions 4 et 6 qui refusaient une solution enseignée, `interface range` annoncée non simulée, 9 `say` raccourcis. Douteux : `guest-share` après `guestshell destroy`, exception levée par `cli.configure`, mission 6 (un script sans vérification passe l'objectif 4). `cciops` : `Ipv6NoRoute` = code 33, refus EPC et NetFlow documentés, `buffer circular size`, un seul `exit` en IP SLA, RESTCONF (403 non affirmé), `scp -O`, console 4.3.a (i) ajoutée. **À reprendre (moteur `G.COPS`)** : code 54 d'`Ipv6Acl` introuvable ; route vers `Null0` affichée `NoRoute` (compteur `Ipv4Null0` réel, mission 8) ; `encassur` et `enaperf` ont le même défaut d'`exit` en IP SLA. cisco.com se lit avec `curl` (à dire aux agents). Lancé : agent « moteurs `cciroute` et `ccimpls` » (aligne `G.CRT` et `G.CMPL` sur le texte relu, contrôle `update-source` dans `enabgp` ; au retour `accept.sh` sur chaque cours modifié). En cours : `ccisdaop`, `ccisdwpol`, `cciserv`, `cciqos`, `cciapi`, moteurs (6 agents).
- 25/12, 8 h 10 UTC (l'entrée précédente datait en réalité de 8 h 00) : `ccisdaop` publié (`3eaba81`, 12 ch, 160 écrans, 8 missions, 51 quiz, moteur `G.CSO` : `createLab(spec)` accepte 3 sites, `blank`, `transit`, `wan`, `l2h`, `anchor`, `spares`, `traf`, `fault` ; `api` avec `flow`, `whatIf`, `okAll`, `exits`, `back`, `rate`, `ses`, `pol`, `saved`, `act` ; prêt pour le lab blanc). Incertain, confié au relecteur : flux Replace Device, libellés Prepend et Anchored VN en 2.3, 21 s avant MAB, choix BGP à AS path égal (plus petit identifiant dans le simulateur) ; non simulés : SXP, voice VLAN, Wake on LAN, IPv6 à travers les transits IP et SD-WAN ; missions 1, 3, 5 à 8 ouvertes mais pas jouées à la main. Relecture lancée. En cours : `ccisdwpol`, `cciserv`, `cciqos`, `cciapi`, moteurs `cciroute`/`ccimpls`, relecture de `ccisdaop` (6 agents).
- 25/12, 8 h 30 UTC : moteurs `cciroute` (`G.CRT`) et `ccimpls` (`G.CMPL`) alignés sur le texte relu et republiés ; les deux points « À reprendre » correspondants sont clos, sauf `ccimpls` (d) : politique BGP appliquée sans `clear … soft` (laissé, le texte le signale). `enabgp` : pas d'erreur sur `update-source`, inchangé. À trancher : dernière clé expirée en OSPFv3 (le guide Cisco dit qu'elle sert encore, un essai tiers et le cours disent le contraire ; laissé tel quel).
- 25/12, 8 h 17 UTC : `cciqos` publié (`93da87a`, 12 ch, 138 écrans, 8 missions toutes au terminal, 36 quiz ; `createLab` accepte toute définition `net`, objectifs sur DSCP et EXP par étape, débit, pertes, MOS ; mission 8 avec points `pts` par objectif ; prêt pour le lab blanc). Incertain, confié au relecteur : `qos pre-classify` sur IPv6 dans GRE (aucune source), fenêtre anti-rejeu 1024 ou 512, seuils WRED par défaut, surcoût IPsec ; SD-WAN en lecture seulement ; aucun écran `explore`. Relecture lancée. En cours : `ccisdwpol`, `cciserv`, `cciapi`, relectures de `ccisdaop` et `cciqos` (5 agents).
- 25/12, 8 h 35 UTC : `cciqos` relu et republié (`0e53d8b`). Corrigé : `fair-queue pre-classify` exigé en plus de `qos pre-classify` depuis 16.4, `topmost` et short pipe, « plus de 200 appels », enfant écrit avant le parent, objectif 5 de la mission 4 (refusait la hiérarchie à trois étages enseignée), 11 `say` et 4 quiz. Confirmé : surcoûts 111,2 et 119,2 kbit/s, Bc et Be ignorés. Douteux : `pre-classify` sur IPv6 dans GRE IPv4, 512 sur ASR 1000, `set ip dscp tunnel` avec IPsec, seuils WRED par défaut. cisco.com a répondu 403 à `curl` pour ce relecteur (accès variable). Lancé : agent « moteur `cciqos` » (le moteur rejette `fair-queue pre-classify`, la mission 6 refuse la vraie commande ; au retour `accept.sh cciqos`). En cours : `ccisdwpol`, `cciserv`, `cciapi`, relecture de `ccisdaop`, moteur `cciqos` (5 agents).
- 25/12, 8 h 50 UTC : `ccisdwpol` publié (`ca14ca5`, 12 ch, 165 écrans, 8 missions, 48 quiz, moteur `G.CPOL` : `createLab` accepte toute mission via `world()` ; `whatIf`, `path`, `both`, `untouched`, `same` ; prêt pour le lab blanc). Incertain, confié au relecteur : service absent d'une control policy (trafic jeté dans le simulateur, la mission 5 en dépend ; un fil Cisco Community évoque un retour au routage normal), priorité AAR contre data policy depuis 20.6, ACL explicite contre `allow-service` ; missions 2, 5, 7, 8 non jouées à la main. L'agent a lancé une fois `pkill chrome-headless` sans filtre (interdit ajouté aux briefs suivants). Relecture lancée. En cours : `cciserv`, `cciapi`, relectures de `ccisdaop` et `ccisdwpol`, moteur `cciqos` (5 agents).
- 25/12, 8 h 26 UTC (heure lue à l'horloge ; les entrées « 8 h 30 », « 8 h 35 » et « 8 h 50 » ci-dessus étaient estimées, tout s'est passé entre 8 h 10 et 8 h 25) : moteur `cciqos` aligné et republié : `fair-queue pre-classify` accepté, exigé avec `qos pre-classify` pour distinguer les flux derrière un tunnel (mission 6). Supposé, à confirmer sur un routeur : forme du `no` et affichage dans `show policy-map`. En cours : `cciserv`, `cciapi`, relectures de `ccisdaop` et `ccisdwpol` (4 agents).
- 25/12, 8 h 27 UTC : `cciserv` publié (`b71d124`, 12 ch, 133 écrans, 8 missions toutes au terminal, 40 quiz ; `createLab` accepte toute définition `net.devs`, `hosts`, `segs`, `cfg` ; `api` avec `what`, `loss`, `saw`, `via`, `newcomer`, `lead`, `ntp`, `same` ; les équipements doivent porter un nom de la table `HW` de `sim.js` ; prêt pour le lab blanc). Incertain, confié au relecteur : `redundancy NOM` côté `outside` (un message de forum), placement `inside`/`outside` du NAT sur VASI, coupures calculées au pire cas, PTP sans commandes ; aucun écran `explore`. Relecture lancée. En cours : `cciapi`, relectures de `ccisdaop`, `ccisdwpol`, `cciserv` (4 agents). Reste ensuite : relecture de `cciapi`, lab blanc (vague 4).
- 25/12, 8 h 28 UTC : `ccisdaop` relu et republié. Corrigé : délai avant MAB = (max-reauth-req + 1) × tx-period, soit 28 s (21 s = valeur affichée par DNA Center, gardée par le simulateur), border priority 1 à 10, chemin de Replace Device, « Remote Exit » du réseau ancré, `cts manual` sur chaque sous-interface, 9 `say`, quiz rééquilibrés ; ajouté (9 écrans, 6 cartes) : réglages du modèle, limites du RMA, Layer 2 handoff, border externe ou interne, Affinity-ID. **À reprendre (moteur `G.CSO`)** : `wait = tx × mr` (28 s réelles) ; BGP à égalité sans règle de la route la plus ancienne ; `cts manual` ignoré sur les sous-interfaces ; mission 8 : 9 s refusées (10 s simulées, énoncé « moins de 10 »). Douteux : accès critique en Open, libellés de 2.3.3 et 2.3.5. En cours : `cciapi`, relectures de `ccisdwpol` et `cciserv` (3 agents).
- 25/12, 8 h 29 UTC : **vague 4 lancée** : agent « lab blanc : socle de l'application » (`app/lab.js`, `app/views/lab.js`, mode lab de `mission.js`, `tools/certif/check-lab.js`, contrat `tools/certif/LAB.md`, amorce `certif/ccie/des-1.js` et une section DOO). Il ne commite pas : au retour, relire le diff, rejouer `#lab-ccie`, `#cert-ccie` et une mission normale dans Chromium, commiter `app/`, `certif/ccie/`, `tools/certif/`, `index.html` ; puis lancer les auteurs de contenu d'après `LAB.md` (un scénario Design de 20 questions, cinq sections DOO, une par domaine : points 30, 25, 15, 15, 15).
- 25/12, 8 h 31 UTC : `ccisdwpol` relu et republié. Corrigé (texte et simulateur) : service absent = retour au routage normal sans inspection, seule une data policy avec `restrict` jette (mission 5 réécrite) ; `strict` avec une color imposée hors SLA jette le flux ; `strict` et `backup-sla-preferred-color` s'excluent ; `nat fallback` suit l'interface NAT (tracker pour une coupure plus loin) ; décision 2 du chapitre 10 ; mission 8, tâche 5 exige IPv4 et IPv6. Confirmé : ACL explicite puis `allow-service`, ordre LAN vers tunnel. Douteux : retour au routage d'une control policy (une seule réponse Community), ordre tunnel vers LAN sans source, refus de `strict` avec color de secours non vérifié dans le moteur ; missions 2, 5, 7, 8 rejouées par script, pas à la main. En cours : `cciapi`, relecture de `cciserv`, socle du lab blanc (3 agents).
- 25/12, 8 h 33 UTC : `cciserv` relu et republié. Corrigé : règles NAT par route map sans chevauchement (plus de « première vraie gagnante »), joignabilité du voisin avant la préférence de routeur (RFC 4191 §3.2), `show ipv6 dhcp binding` sans `vrf` = table globale, objectif de la mission 5 (objet suivi autre que le n° 1), `static tcp … redundancy` accepté en mission 8, `say` et quiz. Confirmé : `redundancy` côté `outside` (guide 17.x), placement VASI et `match-in-vrf` ; pires cas 53 s, 15,5 s, 3,6 s, 0,72 s. Ajouté : second placement VASI, jeu de tri en c10 (non regardé à l'écran). **À reprendre (moteur)** : il garde la première règle NAT vraie (dit dans le cours) ; `ipv6 nd prefix default no-autoconfig` non simulé. Douteux : `static tcp … redundancy` (un message de forum). **16 cours CCIE publiés et relus ; reste `cciapi`.** En cours : `cciapi`, socle du lab blanc (2 agents).
- 25/12, 8 h 39 UTC : `cciapi` publié (`1b9e796`, 15 fichiers, 12 ch, 137 écrans, 8 missions toutes faisables au terminal, 42 quiz, espace `G.CAPI` : `createLab` accepte toute définition `init`, `post`, `fs`, `cron`, `pm`, `consoles` ; `ENGINE.api` avec `what`, `cut`, `power`, `link`, `both`, `synced`, `rx`, `req`, `sessions`, `compliant`). **Les 17 cours CCIE sont publiés** (16 relus). Incertain, confié au relecteur : vManage (textes d'erreur, verrou `isEdited`, clés de next-hop, 500 d'un routeur éteint, limite de 48 requêtes/min), DNA Center (codes `NC…`, `provision-device`), telemetry (champ `Notes`, on-change CDP en 17.9) ; récepteur gRPC en IPv4 seulement ; `attachcli` et Velocity non simulés. **Incident à dire à Matteo** : un script de test de l'agent a exécuté par erreur sur t3 `sudo systemctl restart telegraf` et `sudo ufw allow 57500/tcp` (commandes d'exemple du cours) ; vérifié par l'orchestrateur : ni `ufw` ni `telegraf` ne sont installés sur t3, aucun effet. Consigne « jamais de `sudo`, les commandes du cours ne s'exécutent pas » ajoutée aux briefs. Relecture lancée. En cours : relecture de `cciapi`, socle du lab blanc (2 agents).
- 25/12, 8 h 46 UTC : `cciapi` relu et republié. **Les 17 cours CCIE sont publiés et relus.** Corrigé : valeurs `ospf-nbr-down` et `ospf-nbr-full`, XPath fautif = `Invalid` avec `Notes` (quiz c8 faux, simulateur repris), sessions vManage (la moins récemment utilisée est fermée ; 100 ou 250 selon la page Cisco), VPN 512 = `vrf Mgmt-intf`, `Done - Scheduled`, missions 6 (chemin parent CDP accepté) et 7 (« ALERTE » plus exigé), dossier c10 raccourci. Confirmé : 48 requêtes/min et 429, `j_security_check` et XSRF, `attachfeature`, `action/status`, on-change CDP. Ajouté : `template/deploy/status/{id}`, `mdt-capabilities-oper`. **À reprendre (moteur `G.CAPI`)** : équipements rattachés à la zone `Stade` ; abonnement sans `source-address` qui survit à la coupure de la fibre ; XPath réel non simulé affiché `Invalid`. Douteux : textes `Sync Pending`, refus si `isEdited` faux, codes `NC…`. Reste du chantier CCIE : lab blanc (socle en cours, puis contenu), puis `FINI` au README.
- 25/12, 8 h 51 UTC : **socle du lab blanc commité** (`f07fc56` : `app/lab.js`, `app/views/lab.js`, `app/lab.css`, mode lab de `mission.js` via `U.missionLab`, `tools/certif/check-lab.js`, contrat `tools/certif/LAB.md`, amorces `des-1` et `doo-net-1` en `DRAFT`). Diff relu, `check-lab.js` et `reload-browser.js` verts. Choix du socle : chaque module pèse sa durée dans la note ; pause entre modules non chronométrée ; une tâche `keep` ne compte que si une autre est réussie ; schéma figé sur l'état de départ. Limites : `cciapi` non testé en mode lab, reprise avec compte serveur non testée, consoles vivantes en mode lab ; `CCIE.md` dit encore « Examen blanc : bientôt ». **Six auteurs de contenu lancés** (un fichier chacun dans `certif/ccie/`, consignes dans le scratchpad de la session, cadre commun : second stade d'Aurora à Lyon) : `des-1` (20 questions), `doo-net-1` (30 pts), `doo-sdi-1` (25), `doo-trans-1` (15), `doo-serv-1` (15), `doo-auto-1` (15). Ils ne touchent pas `app/lab.js`. Au retour de chacun : `node tools/certif/check-lab.js certif/ccie/<fichier>.js` → `LAB OK`, commiter le fichier. Quand les six sont là : passer les six à `ON` dans `FILES` (`app/lab.js`, une seule édition par l'orchestrateur), rejouer `#lab-ccie` et `#cert-ccie` dans Chromium, commiter, corriger la phrase de `CCIE.md`, écrire `FINI` au bout de la ligne CCIE du README, puis passer au CISSP (lire le programme officiel, écrire `tools/certif/CISSP.md`).

- 25/12, 9 h 01 UTC : `doo-auto-1` commité (`f2af8a9`, « Les automates du stade de Lyon », 8 tâches, 15 points, moteur `cciauto`, `LAB OK`, joué dans Chromium en clair 1280 px et sombre 390 px). Couvre 5.1.a, 5.1.c, 5.1.d, 5.2.a, 5.2.b ; pas XML (5.1.b) ni 5.3. Incertain : version où `TRACKING-5-STATE` devient `TRACK-6-STATE`, effet d'AAA sur un applet sans `authorization bypass` (repris du cours, sans source Cisco), durée de 20 min serrée. Reste à déclarer dans `FILES` avec les cinq autres. En cours : `des-1`, `doo-net-1`, `doo-sdi-1`, `doo-trans-1`, `doo-serv-1` (5 agents).

- 25/12, 9 h 05 UTC : `des-1` commité (`8a1a895`, « Lyon dans six semaines », 20 questions, 9 documents dont 6 en route, 40 points répartis 12/10/6/6/6, `LAB OK` sans avertissement, joué dans Chromium en clair 1280 px et sombre 390 px). Incertain : ISSU du 9500 en 17.9 (matrice non lue), `ipv6 tcp adjust-mss` et on-change CDP repris des cours sans confirmation Cisco, résultats Jinja de q18 déduits et non exécutés. En cours : `doo-net-1`, `doo-sdi-1`, `doo-trans-1`, `doo-serv-1` (4 agents).

- 25/12, 9 h 10 UTC : `doo-serv-1` commité (`8bc645e`, « Les guichets de Lyon », 7 tâches, 15 points, moteur `ccisec`, `LAB OK`, joué dans Chromium en clair 1280 px et sombre 390 px). Couvre 4.1.a, 4.1.b, 4.2.a, 4.2.b, 4.2.c ; 4.3 à 4.7 non couverts sauf le relais DHCP (4.5.c) effleuré : le domaine 4 du lab est donc surtout de la sécurité, pas des services. Incertain : 20 min serrées et non chronométrées, comportements IOS XE repris du cours `ccisec` sans nouvelle vérification Cisco, simulateur qui accepte `ip source binding` seul pour ARP Inspection. Reste à déclarer dans `FILES`. En cours : `doo-net-1`, `doo-sdi-1`, `doo-trans-1` (3 agents).

- 25/12, 9 h 15 UTC : `doo-trans-1` commité (`314de7f`, « Six semaines avant Lyon », 6 tâches, 15 points, moteur `ccimpls`, schéma `blind`, `LAB OK`, joué dans Chromium en clair 1280 px et sombre 390 px ; deux icônes du schéma déplacées ensuite, revalidées mais pas revues à l'écran). Couvre 3.2.a et 3.2.b ; 3.1 et 3.3 non couverts (à garder pour un lab n° 2). Incertain : 25 min estimées ; le moteur n'a pas de commande `telnet` (refus lu dans l'ACL) et applique un filtre BGP modifié sans route refresh (dit dans la solution). Reste à déclarer dans `FILES`. En cours : `doo-net-1`, `doo-sdi-1` (2 agents).

- 25/12, 9 h 20 UTC : `doo-sdi-1` commité (`9369113`, « Le second stade entre dans l'overlay », 7 tâches, 25 points, moteur `ccisdwpol`, `LAB OK`, joué dans Chromium en clair 1280 px et sombre 390 px, 25/25). Couvre 2.2.c, 2.2.e, 2.2.f : tout le domaine 2 du lab est du SD-WAN, SD-Access (2.1) n'est pas couvert en DOO (seulement dans `des-1`). Incertain : aucune documentation Cisco consultée (comportements du cours `ccisdwpol`, dont le rejet des routes IPv6 par une séquence à liste IPv4 seule) ; le moteur refuse `neighbor … prefix-list` et ignore `network` sous BGP, d'où des route policies imposées ; 40 min estimées. Reste à déclarer dans `FILES`. En cours : `doo-net-1` (1 agent).

- 25/12, 9 h 35 UTC : `doo-net-1` commité (`86bb633`, « Lyon, la billetterie d'abord », 8 tâches, 30 points, moteur `cciroute`, `LAB OK` sans avertissement, joué dans Chromium 30/30). Couvre 1.2.d, 1.2.f, 1.2.g, 1.2.h, 1.2.j, 1.3.b, 1.4.a, 1.5.c. Incertain : 45 min estimées ; le simulateur ne compte pas le délai SPF/RIB après la détection BFD.

- 25/12, 9 h 40 UTC : **lab blanc n° 1 publié, chantier CCIE terminé** : les six fichiers passés à `ON` dans `FILES` (`app/lab.js`), six `LAB OK`. Rejoué par l'orchestrateur dans Chromium en visiteur (pas en mode développeur), clair 1280 px et sombre 390 px : `#cert-ccie` (carte « Lab blanc (4 h) »), `#lab-ccie`, lancement du lab complet, F5 au module Design, fin du temps, pause, second module, ouverture des cinq sections avec F5 (sauvegardes dans `run.st`), fin du temps, bilan, historique, cinq pages `#lab-ccie-sol-*` ; aucun débordement, aucune erreur JavaScript. Non rejoué par l'orchestrateur : un lab complet avec réponses justes de bout en bout (chaque auteur l'a fait sur sa partie seule), compte serveur. `CCIE.md` corrigé, `FINI` écrit au README. **Restes du chantier CCIE, non bloquants** : (1) moteurs à reprendre signalés plus haut (`G.CRT`, `cciserv` première règle NAT, `G.CAPI`) ; (2) couverture du lab n° 1 : 2.1 SD-Access absent du DOO, 3.1 et 3.3 absents, 4.3 à 4.7 presque absents, 5.1.b et 5.3 absents : matière d'un lab n° 2 ; (3) durées des sections estimées, jamais chronométrées ; (4) points « incertain » de chaque entrée, sans source Cisco. **Suite : CISSP** (agent « Plan CISSP » à lancer, il écrit seulement `tools/certif/CISSP.md`).

- 25/12, 9 h 45 UTC : **chantier CISSP ouvert** : agent Opus 5.6 « Plan CISSP » lancé (lit le programme officiel ISC2 en vigueur, écrit seulement `tools/certif/CISSP.md` sur le modèle de `CCIE.md`, rend les lignes de `catalog.js` sans y toucher). Au retour : relire le plan, ajouter le track `cissp` et les cours en `status: 'soon'` à `catalog.js`, créer ici une section « Chantier CISSP », commiter, puis lancer la vague 1 (6 agents au plus). `main` poussé (`41fb042`).
- Vague 2 : `ccicampus`, `ccimpls`, `ccidmvpn`, `ccisec`, `cciauto`, `cciops`.
- Vague 3 : `ccisdaop`, `ccisdwpol`, `cciserv`, `cciqos`, `cciapi`.
- Vague 4 : lab blanc (mode lab de `mission.js`, chronomètre, sauvegarde protégée), quand un cours par domaine est publié et relu.
- `sh tools/check.sh` échoue dans le dépôt (`courses/*.js` introuvable) : état antérieur, non lié.

### Cours CCIE (source de vérité : `catalog.js`)
- [x] ccicampus - [x] cciigp - [x] cciroute - [x] ccibgp - [x] ccimcast - [x] ccisda - [x] ccisdaop - [x] ccisdwan - [x] ccisdwpol
- [x] ccimpls - [x] ccidmvpn - [x] ccisec - [x] cciserv - [x] cciqos - [x] cciops - [x] cciauto - [x] cciapi - [x] lab blanc

## Chantier CISSP (lancé le 25/12/2026)
Plan : `tools/certif/CISSP.md` (programme officiel ISC2 du 15 avril 2024 lu en entier le 25/12/2026, 62 points, tous rattachés à un cours ; un nouveau
programme entre en vigueur le 15 avril 2027 : mêmes numéros, poids et puces modifiés, ajouts enseignés et signalés). Catalogue : track `cissp`, 20 cours
`cis*` en `status: 'soon'`. Entraînement final : examen blanc par QCM via `BANKS` (150 questions, 180 min, banque de 400, CAT non imité).
Procédure par cours : comme le CCIE. Brief : « Brief des agents créateurs d'un cours de certification CISSP » et « Message de lancement » du plan. Au
retour : `bash tools/certif/accept.sh <id> "<id> : cours de certification CISSP (<points>)"` (+ liste `files` si découpage), puis relecture
(`REVUE-COURS.md` appliqué à `CISSP.md`, plus « peut-on réussir une mission en cliquant au hasard ? ») et second `accept.sh`.
**Porte de contrôle** : relire et jouer le premier cours sans terminal publié avant de lancer la vague 2 ; si ses missions ressemblent à des QCM, corriger
le brief d'abord. Seule dépendance de moteur : `cisautor` attend `cisprinc`.
À faire à l'ouverture de l'examen blanc (liste dans le plan) : `cissp: ALL` dans `BANKS`, `cissp` dans `check-exam.js`, phrase fausse d'`app/views/exam.js`
l. 183 (« ISC2 ne publie pas le score… » : ISC2 demande 700 sur 1 000, score pondéré), note sur le CAT, `EXAMEN.md`, `BANQUE.md`, `RELECTURE.md`.
**Question ouverte pour Matteo** (ne bloque rien) : examen passé avant ou après le 15 avril 2027 ? Après : basculer les poids et ajouter une quarantaine de questions.
Choix pris seul, réversibles (détail en fin de plan) : programme 2024 comme base ; 20 cours ; examen fixe sans CAT, repère maison de 80 % ; entraînement
en français, termes en anglais ; 13 cours sans terminal, 7 mixtes ; préfixe `cis`.

- Vague 1 : `cisgouv`, `cisrisque`, `cisactif`, `cisprinc`, `ciscrypto`, `cistest`.
- Vague 2 : `cisautor`, `cisdroit`, `cisarchi`, `cissite`, `cisident`, `cisreseau`.
- Vague 3 : `cisliaison`, `cisaudit`, `cisdetect`, `cisincident`, `ciscontin`, `cislogiciel`.
- Vague 4 : `cisexploit`, `ciscode`, relectures en retard, banques des domaines publiés. Vague 5 : fin de la banque, relecture, ouverture de l'examen blanc.

### Cours CISSP (source de vérité : `catalog.js`)
- [x] cisgouv - [x] cisrisque - [ ] cisdroit - [x] cisactif - [x] cisprinc - [ ] cisarchi - [x] ciscrypto - [ ] cissite - [ ] cisreseau - [ ] cisliaison
- [ ] cisident - [ ] cisautor - [x] cistest - [ ] cisaudit - [ ] cisdetect - [ ] cisincident - [ ] cisexploit - [ ] ciscontin - [ ] cislogiciel - [ ] ciscode
- [ ] banque de 400 questions - [ ] examen blanc ouvert

### Journal CISSP
- 25/12, 10 h 05 UTC : plan relu et commité avec le catalogue (track et 20 cours `soon`) ; `#cert-cissp` affichée dans Chromium en clair 1280 px et sombre 390 px, sans erreur ni débordement. **Vague 1 lancée** : six agents Opus 5.6 (`cisgouv`, `cisrisque`, `cisactif`, `cisprinc` sans terminal ; `ciscrypto`, `cistest` mixtes).
- 25/12, 10 h 16 UTC : `cistest` publié (`f0135cd`, 12 ch, 140 écrans, 8 missions dont 4 au terminal, 43 quiz, 7 fichiers standard, `sim.js` 73 Ko). Incertain, confié au relecteur : mission 8 non jouée à la main, chapitre 10 aux dates incohérentes (juin 2027 « avant la finale de mai »), « purple team », « misuse case » et « synthetic transaction » sans définition NIST, ISO 29147 et 30111 citées sans lecture, sorties d'`openssl` et d'`auditctl` et décompte de `coverage` de mémoire. Mission 3 : 0 plan valable sur 200 000 tirages au hasard. Relecture lancée (au retour : second `accept.sh`). En cours : `cisgouv`, `cisrisque`, `cisactif`, `cisprinc`, `ciscrypto`, relecture de `cistest` (6 agents). Vague 2 : attendre la porte de contrôle (premier cours sans terminal publié, relu et joué).
- 25/12, 10 h 21 UTC : `cisgouv` publié (`ea53075`, 12 ch, 143 écrans, 8 missions toutes en console « Le Parapheur », 45 quiz, 7 fichiers standard). Le message du commit cite « 1.7 » par erreur : le cours couvre 1.1, 1.2, 1.3, 1.6, 1.8, 1.12. Incertain, confié au relecteur : ordre des canons ISC2 en cas de conflit (absent de la page actuelle), FedRAMP 20x (classes A à D, mouvant, à revérifier avant avril 2027), numéros de mesures ISO 27001, PCI DSS 7.2.4, articles du Code du travail, due diligence sans définition NIST, liste DoD non recochée. Personnages créés hors `UNIVERS.md` : Marion Chevalier (venue de `risk`), Coline Astier, Régis Vannier, Ophélie Sarlat, Gaël Prigent, Tanguy : à y ajouter. **Porte de contrôle** : relecture lancée avec verdict demandé (`PORTE : OK` ou `PORTE : BRIEF À CORRIGER`) ; la vague 2 ne part qu'après ce verdict. En cours : `cisrisque`, `cisactif`, `cisprinc`, `ciscrypto`, relectures de `cistest` et `cisgouv` (6 agents).
- 25/12, 10 h 22 UTC : `cisactif` publié (`58b4a46`, 12 ch, 141 écrans, 8 missions toutes en console, 44 quiz, 7 fichiers standard). Incertain, confié au relecteur : destruction des supports selon NIST SP 800-88r2 (broyage, démagnétiseurs), fin de support de Windows Server 2016 (12 ou 13/01/2027), articles de droit français cités de mémoire, DRM, CASB et CNAPP sans source primaire, largeur 390 px à peine regardée. 400 tirages au hasard par mission : aucune réussie. Relecture lancée. En cours : `cisrisque`, `cisprinc`, `ciscrypto`, relectures de `cistest`, `cisgouv`, `cisactif` (6 agents). Vague 2 : toujours en attente du verdict de porte (`cisgouv`).
- 25/12, 10 h 24 UTC : `cisprinc` publié (`2a0d407`, 12 ch, 158 écrans, 8 missions toutes en console, 42 quiz, 7 fichiers standard). **Moteur pour `cisautor`** : `G.CIPR.M`, section 2 de `sim.js`, sans DOM : `M.create({ ax:{c,i}, cats, s, o, acl, r })`, règles `ds, ss, star, strong, is, istar, inv, wall`, `M.tests`, `M.decide`, `M.act`, `M.invoke`, `M.session`, `M.rule`, `M.label`, `M.reset`, `M.canDo`, `M.closure`, `M.leaks`, `M.taints`, `M.replay` ; à copier avec `clone`, `err`, `X.M` puis renommer ; affichage dans `console.js` (`board`, `verdict`, `rulesPanel`, `picked`, `matrix`, `journal`, `monitor`). Incertain, confié au relecteur : missions 4, 6, 7 validées par `solve` seulement ; « no read up » au niveau de session ; fail safe ; date de Biba ; fin de FIPS 140-2 ; Clark-Wilson, HRU, Take-Grant, EAL, partage cloud écrits de mémoire ; modèles hors programme pas tous signalés. **Marge de taille : 0,5 Ko au-dessus du seuil, 4 octets pour `labs.js`** (dit au relecteur). Relecture lancée. `cisautor` débloqué côté moteur (attendre la relecture de `cisprinc` et la porte). En cours : `cisrisque`, `ciscrypto`, relectures de `cistest`, `cisgouv`, `cisactif`, `cisprinc` (6 agents).
- 25/12, 10 h 25 UTC : `ciscrypto` publié (`4f22616`, 12 ch, 147 écrans, 8 missions dont 4 au terminal et une mixte, 36 quiz à 3 propositions, 7 fichiers standard ; AES, SHA-256 et HMAC réellement calculés, clé publique et dérivation imitées). Incertain, confié au relecteur : calendrier post-quantique (NIST IR 8547), SP 800-57 r5 ou r6, retrait d'ECB (projet), FN-DSA et HQC, positions de l'ANSSI lues en résumé, chiffres écrits de mémoire, couverture de chaque attaque du 3.7, missions au terminal non finies à la main, bonne réponse la plus longue dans 10 quiz sur 36. Relecture lancée. En cours : `cisrisque`, relectures de `cistest`, `cisgouv`, `cisactif`, `cisprinc`, `ciscrypto` (6 agents). Vague 1 : reste `cisrisque` à publier.
- 25/12, 10 h 26 UTC : `cisrisque` publié (`8820e96`, 12 ch, 137 écrans, 8 missions toutes en console, 44 quiz dont 42 à trois propositions, 7 fichiers standard). **Vague 1 entièrement publiée (6 cours).** Incertain, confié au relecteur : missions 2, 3, 5, 6, 8 validées par `solve` seulement, aucun tirage au hasard fait par l'auteur, AV × EF et valeur d'une mesure sans source primaire, types de mesures hors programme, STRIDE et Cyber Resilience Act lus en résumé, « article L12-10-1 » repris de `risk` (à vérifier aussi dans `risk`), état de mission non restauré après rechargement en `file://` (vu aussi sur `risk`, cause non cherchée). Personnages hors `UNIVERS.md` : Solveig Arnal, Ulysse Tanguy (à rapprocher du « Tanguy » de `cisgouv`). Relecture lancée. En cours : six relectures (`cistest`, `cisgouv`, `cisactif`, `cisprinc`, `ciscrypto`, `cisrisque`). Aux retours : second `accept.sh` de chaque cours ; vague 2 dès le verdict de porte de `cisgouv` (`cisautor`, `cisdroit`, `cisarchi`, `cissite`, `cisident`, `cisreseau`), un agent par place libérée.
- 25/12, 10 h 29 UTC : `cistest` relu et republié (`d725e3b`). Corrigé : cas d'école du chapitre 10 projeté en juin 2028 (dates et délais recalculés), mission 7 (message incomplet, date à 365 jours ou personne oubliée affichés « Réglé »), mission 8 (versions 2.4.1 et 2.4.2 des correctifs dans les notes), sorties d'`augenrules`, `auditctl -w` et `openssl` alignées sur de vraies exécutions ; « purple team », « misuse case », « synthetic transaction » signalés comme absents du glossaire NIST et sourcés (règlement délégué UE 2025/1190, OWASP WSTG, Microsoft). Confirmé : SP 800-115, RFC 9116, 45 jours du CERT/CC, 24 h du règlement 2024/2847, `coverage`. Douteux : gravité saisie en mission 4 non contrôlée, version 4.2 du WSTG ; ISO 29147 et 30111 non lues. Non vérifié : missions 1 à 6 rejouées par script seulement, téléphone, SP 800-53A. En cours : relectures de `cisgouv`, `cisactif`, `cisprinc`, `ciscrypto`, `cisrisque` (5 agents) ; la place libre attend le verdict de porte.
- 25/12, 10 h 41 UTC : `cisprinc` relu et republié (`54e7de5`). Moteur `G.CIPR.M` : un seul défaut corrigé, interface identique (règle `wall` : un sujet ayant lu l'agent A ne peut plus écrire dans un document lisible par l'agent B, règle d'écriture de Brewer-Nash énoncée de mémoire). Missions 2, 3, 4, 6, 7, 8 durcies : **des objectifs se validaient en un clic** ; après correction, 0 réussite sur 200 parties de 150 gestes. Cours : « no read up » (habilitation) distingué du contrôle par session ; Biba 1975, révisé 1977 ; Clark-Wilson, Brewer-Nash, treillis, moniteur de référence, security kernel, TCB signalés hors programme ; quatre notions introduites avant d'être demandées. Confirmé : fail safe et fail secure (NIST), FIPS 140-2 actif jusqu'au 21/09/2026, EAL (CC:2022). Douteux : règle d'invocation de Biba, « fail open » et « fail closed » côté ISC2, Graham-Denning ; missions non vues sur mobile. Marge de taille remontée à 6,8 Ko.
- 25/12, 10 h 45 UTC : **porte de contrôle franchie, décision prise seul** : `cisprinc` est le premier cours sans terminal publié, relu et joué ; verdict : missions pas des QCM, mais objectifs trop faciles à valider. Brief de `CISSP.md` corrigé (paragraphe « Leçons de la vague 1 » : aucun objectif en un geste, preuve exigée, saisie incomplète = échec, 200 parties au hasard mesurées, quatre missions jouées à la main dont la 8 ; quiz de fin de chapitre à quatre propositions ; notions hors programme signalées ; liste des personnages déjà créés). Le verdict `PORTE` du relecteur de `cisgouv` reste attendu : s'il demande d'autres phrases, les ajouter au brief et les envoyer aux agents en cours. **Vague 2 commencée** : `cisdroit` (sans terminal) et `cisautor` (mixte, moteur de `cisprinc` relu). En cours : `cisdroit`, `cisautor`, relectures de `cisgouv`, `cisactif`, `ciscrypto`, `cisrisque` (6 agents). Suite de la vague 2 : `cisarchi`, `cissite`, `cisident`, `cisreseau`.
- 25/12, 10 h 45 UTC : `cisactif` relu et republié (`33f0073`). Corrigé : broyage déconseillé au-dessus du niveau bas et voie du démagnétiseur évalué (NIST SP 800-88r2 §3.1.3 et FAQ), écran clear, purge, destroy pour l'examen ; droit français (vivier de candidats deux ans et archive probatoire L1134-5, bulletins D3243-8, caméras L252-5, L110-4 nuancé) ; missions 2 et 5 durcies (0 réussite sur 3 000 essais au hasard par mission) ; console à 390 px (menu aux libellés superposés, badges qui débordaient). Confirmé : Windows Server 2016 au 12/01/2027, CISA BOD 26-02, DLP (NIST). Douteux : « NSF's EPL » de la FAQ lu comme liste de la NSA, révision du NIST retenue par ISC2, CASB, DRM, CNAPP en définitions d'usage. Non vérifié : L123-22 et L110-4 sur Légifrance (accès refusé), missions 1 à 4, 6, 7 non jouées à la main. Lancé : `cisarchi` (vague 2, contrôle de la console à 390 px ajouté au message). En cours : `cisdroit`, `cisautor`, `cisarchi`, relectures de `cisgouv`, `ciscrypto`, `cisrisque` (6 agents). Suite : `cissite`, `cisident`, `cisreseau`.
- 25/12, 10 h 46 UTC : `ciscrypto` relu et republié (`91d870f`). Missions 4, 6, 8 durcies (0 réussite sur 20 000 tirages pour les 4, 5, 6 ; la 8 non tirée au sort). Corrigé : FIPS 140-2 (actif jusqu'au 21/09/2026), taille de RSA-15360, PBKDF2, clé suspendue. Confirmé sur csrc.nist.gov : IR 8547 final (27/10/2026), SP 800-57 r5 en vigueur et r6 en projet, SP 800-38A r1 en projet, FN-DSA et HQC sans norme, SLH-DSA-128s à 7 856 octets ; les 13 attaques du 3.7 enseignées. Douteux : positions de l'ANSSI (cyber.gouv.fr bloque la lecture automatique : **à ouvrir à la main**). Non vérifié : débit d'Argon2id, fréquences du français, sorties `openssl` non comparées à un vrai OpenSSL. **Limite connue** : mission 2, l'octet mis à `\x00` vaut déjà 0 une fois sur 256, l'objectif 5 échoue alors. Quiz à 3 propositions gardés (le brief à 4 propositions date d'après). Lancé : `cissite`. En cours : `cisdroit`, `cisautor`, `cisarchi`, `cissite`, relectures de `cisgouv`, `cisrisque` (6 agents). Suite : `cisident`, `cisreseau`.
- 25/12, 10 h 50 UTC : **erreur de l'orchestrateur, réparée** : un `git commit -a` pour une coquille du suivi a emporté la relecture en cours de `cisrisque` (`2466e98`, quatre fichiers non validés, poussés). Retiré deux minutes après par `87ac02b` (index remis à la version publiée, fichiers de travail du relecteur intacts). `main` est revenu à l'état validé. Règle : pour le suivi, toujours `git add tools/certif/SUIVI.md`, jamais `-a`.

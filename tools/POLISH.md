# Passe de finition d'un cours (référence visuelle : `courses/entra`)

Tu reprends UN cours existant et déjà en ligne, donné dans ta tâche, pour le porter au niveau de finition de `courses/entra` : son centre d'administration simulé ressemble au vrai produit au point de surprendre. L'équipe veut ce niveau partout. On retravaille, on ne réécrit pas : le récit, les missions et la progression des apprenants restent.

## À lire d'abord
1. `STANDARD.md` (contrat technique, Definition of Done), `tools/CREATION.md` (règles absolues, exigences 5 et 6), `tools/UPGRADE.md`.
2. `courses/entra` en entier, comme étalon : `console.js` + `pages.js` (cadre du portail, navigation, composants, pages), `entra.css`, et la façon dont le cours est découpé en fichiers par responsabilité.
3. Ton cours en entier.

## Ce que tu dois regarder, dans l'ordre
1. **Interface graphique** (si le cours a une console web). Compare chaque écran à la vraie interface du produit simulé en 2026 et rapproche-le : cadre général (barre du haut, recherche, menu du compte, navigation latérale avec les vrais libellés et le vrai regroupement), fil d'Ariane, barres de commandes, tableaux (colonnes réelles, tri, filtre, sélection, états vides), volets et panneaux latéraux, assistants en étapes avec les vrais noms de champs, onglets des pages de détail, bandeaux et notifications, typographie, densité, espacements, couleurs et états (survol, focus, sélection, désactivé). Vocabulaire de l'interface localisée en français quand elle existe. Aucun logo officiel, aucune image distante, aucune marque graphique copiée : on reproduit la structure et le vocabulaire, pas l'identité visuelle protégée. Thèmes clair et sombre tous deux soignés.
2. **Terminal** (si le cours en a un). Sorties au format exact de l'outil réel (colonnes, alignement, en-têtes, messages d'erreur authentiques), invite correcte selon le mode, complétion, options courantes acceptées, abréviations IOS. Corrige ce qui sonne faux.
3. **Topologie SVG et mini-jeux propres** : lisibilité, états visibles, cohérence visuelle avec le reste du cours.
4. **Détails de contenu** : exactitude technique en 2026, cohérence de l'univers Aurora (noms, machines, adresses), français, indices et briefs alignés sur ce que l'interface affiche vraiment. Corrige les défauts relevés par la DoD (jamais plus de 3 `say` d'affilée, etc.).
5. **Quiz** (exigence 5 de `tools/CREATION.md`) : si la bonne réponse est concentrée sur une position ou si des propositions sont trop évidentes, réécris les mauvaises réponses en vraies erreurs de professionnel et répartis l'index `a` également. Aucune explication ne désigne une proposition par sa position.
6. **Architecture des fichiers** : le découpage en 7 fichiers n'est pas une obligation. Si un fichier mélange trop de responsabilités ou devient difficile à maintenir (ex. `console.js` de plus de 150 Ko), découpe-le comme `courses/entra` (cadre et composants d'un côté, pages de l'autre ; modèle d'un côté, interpréteur de l'autre). Supprime le code mort et les doublons. N'optimise que ce qui apporte quelque chose : pas de refonte pour le principe. Si tu ajoutes, renommes ou supprimes un fichier, donne dans ta réponse finale la liste `files` exacte et ordonnée à mettre dans `catalog.js` (tu n'y touches pas toi-même), Les outils (`tools/check.sh`, `tools/level.sh`) suivent la liste `files` de `catalog.js` : les 7 noms standard restent obligatoires, les fichiers ajoutés se placent où il faut dans l'ordre de chargement. Nomme une partie découpée `<nom>-<partie>.js` (ex. `console-pages.js`, `sim-fs.js`) : sa taille compte alors avec celle de `<nom>.js` dans les seuils.

## Vérifier dans un vrai navigateur (obligatoire)
Un Chromium sans écran est installé. Module : `/home/matteo/outils/layout-shift/node_modules/playwright-core` (`const { chromium } = require(...)`). Ouvre `file:///home/matteo/.t3/projects/uptime/index.html#m-<id>-<id>-1` (mission) ou `#p-<id>-c0` (chapitre) avec `waitUntil: 'domcontentloaded'` (la page charge des polices externes, n'attends pas `load`). Fais des captures d'écran (`page.screenshot`) des écrans principaux, en clair et en sombre, **regarde-les** (outil de lecture d'image) et corrige ce qui ne va pas : débordements, alignements, contrastes, zones vides, texte coupé. Vérifie aussi qu'aucune erreur JavaScript n'apparaît (`page.on('pageerror')`). Écris tes scripts et captures dans `/tmp`, jamais dans le dépôt.

Piège connu : après le chargement d'un cours, `app/loader.js` supprime `G.LABS`, `G.ENGINE`, `G.CHAPTERS` et `G.COURSE`. Un moteur qui les relit plus tard (par exemple `createLab` qui rejoue les solutions des missions précédentes) marche sous `tools/level.sh` mais pas dans le navigateur : garde une référence dans l'espace du cours au chargement. Vérifie dans Chromium qu'une mission tardive reprend bien l'état laissé par les précédentes. Les missions verrouillées s'ouvrent si tu mets la progression dans `localStorage` (format dans `app/store.js`) : regarde au moins 3 missions différentes à l'écran.

Astuces : sans profil, l'application affiche d'abord l'écran d'accueil. Passe-le avec `page.addInitScript(() => localStorage.setItem('uptime-v2', JSON.stringify({ v: 2, onboarded: true, name: 'Test' })))`. Dans une mission, la console s'ouvre en cliquant son onglet à côté de celui du terminal. Un fichier supplémentaire (au-delà des 7 standard) n'est chargé par l'application que s'il figure dans `catalog.js` : pour tes tests, injecte-le toi-même dans la page, et signale-le en tête de ta réponse finale.

## Règles absolues
- Écris UNIQUEMENT dans `courses/<id>/`. Ne touche jamais `catalog.js`, `app/`, `kit/`, `tools/`, `STANDARD.md`, `README.md` ni un autre cours : d'autres agents travaillent en parallèle dans le même dossier.
- Aucun commit git, aucun `git add`, aucun `git stash`, aucun push.
- Ne change aucun identifiant (cours, chapitres, missions, succès, cartes, clés d'état sauvegardé) : la progression des apprenants en dépend. `snapshot`/`restore` doit rester compatible.
- Chaque mission doit toujours se résoudre : `solution` et `solve` valident 100 % des objectifs. Indices et `solutionSteps` citent les libellés réellement affichés.
- Pas de données générées en masse, pas de remplissage, aucun fichier de plus de 1 Mo, jamais de boucle d'écriture sans fin.

## Validation
`sh tools/level.sh <id>` doit toujours afficher `OK :` puis `NIVEAU OSPF OK : <id>` (pour les cours à l'ancien format, que ce script ne gère pas : vérifie à la main que le cours se charge et que les solutions de toutes les missions passent).

## Réponse finale (≤ 15 lignes)
- Les deux dernières lignes de `sh tools/level.sh <id>`.
- Ce que tu as changé, par rubrique (interface, terminal, contenu, quiz, fichiers), en une ligne chacune.
- La répartition finale des index `a` des quiz.
- La liste `files` à mettre dans `catalog.js` si elle change.
- Ce que tu as vu dans le navigateur et ce qui reste imparfait ou incertain, honnêtement.

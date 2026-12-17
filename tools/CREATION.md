# Création d'un cours au niveau OSPF (brief commun des agents créateurs)

Tu crées ou termines UN cours Uptime dans `courses/<id>/`, au niveau d'exigence du cours de référence `courses/ospf`. L'id, le titre, le sous-titre, le domaine, la phase et le simulateur attendu sont dans ta tâche. Le cours est déjà déclaré dans `catalog.js` en `status: 'soon'`.

## À lire d'abord, en entier
1. `tools/BRIEF.md` (règles absolues), 2. `STANDARD.md` (contrat technique et Definition of Done), 3. `tools/UPGRADE.md` (niveau OSPF, exigé dès la création).
4. `courses/ospf` (l'apprenant tape lui-même toute la configuration, objectifs vérifiés par l'état), puis deux cours 7 fichiers proches de ton sujet qui passent `tools/level.sh` (ex. terraform, containers, ipv6, aws2, cloudnet, azure, zerotrust, backup, itil pour le pilotage). Reprends leurs patterns d'API, pas leur contenu.

## Règles absolues
- Écris UNIQUEMENT dans `courses/<id>/`. Ne touche jamais `catalog.js`, `app/`, `kit/`, `tools/`, `STANDARD.md`, `README.md` ni un autre cours : d'autres agents travaillent en parallèle dans le même dossier.
- Aucun commit git, aucun `git add`, aucun push.
- Aucun fichier hors de `courses/<id>/`, sauf des fichiers temporaires dans `/tmp`. Jamais de boucle d'écriture sans fin ; aucun fichier de plus de 1 Mo.
- Si des fichiers existent déjà dans `courses/<id>/`, un agent précédent a été interrompu : lis-les, garde ce qui est bon, et termine le cours au lieu de repartir de zéro.

## Exigences (cumulatives)
1. Contenu original, techniquement exact en 2026, profond, français soigné, univers Aurora (`STANDARD.md` §3.1). Le parcours forme un futur responsable d'infrastructure IT : vise ce qu'il doit réellement savoir faire et décider.
2. Vraies commandes et vraies syntaxes de l'outil réel : sorties fidèles, erreurs authentiques, complétion. Rien d'inventé pour cocher un objectif.
3. Cours avec terminal : au moins 4 des 8 missions faisables entièrement au terminal (`solution` rejouée par `ENGINE.exec`, sans `solve`), ≥ 80 lignes de solution, ≥ 20 commandes distinctes. Cours de pilotage sans terminal (`routers: {}`) : console riche, `solutionSteps` + `solve`, `console.js` ≥ 95 Ko et `course.css` ≥ 25 Ko.
4. Dans tous les cas : ≥ 40 objectifs vérifiés par l'état, ≥ 18 quiz dont ≥ 2 `try: true`.
5. **Quiz (demande de l'équipe)** : toutes les propositions doivent être crédibles — de vraies erreurs que ferait un professionnel, de longueur et de précision comparables à la bonne réponse. La bonne réponse ne doit pas se deviner à la forme. Varie sa position : sur l'ensemble du cours, l'index `a` doit se répartir à peu près également entre toutes les positions (jamais « presque toujours celle du milieu »). L'explication dit pourquoi la bonne est juste et pourquoi chaque autre est un piège réel.
6. Consoles web : s'approcher de la vraie interface du produit (disposition, vocabulaire, libellés des menus et des boutons, enchaînement des écrans), sans copier de logo ni de marque graphique.
7. Pas de données générées en masse ni de remplissage pour atteindre les tailles.

## Finition dès la création (niveau `courses/entra`)
Lis aussi `tools/POLISH.md` et applique-le dès la création : interface proche du vrai produit, sorties de terminal au format exact, « Piège connu » (ne jamais relire `G.LABS`, `G.ENGINE`, `G.CHAPTERS`, `G.COURSE` après le chargement : garde des références dans l'espace du cours), aucun fichier de plus de 200 Ko (découpe en `<nom>-<partie>.js` et donne la liste `files` ordonnée dans ta réponse finale).
Vérifie dans Chromium comme le décrit `tools/POLISH.md`. Le cours étant encore en `status: 'soon'`, l'application refuse de le charger : dans ton script de test, sers un catalogue modifié avec `page.route('**/catalog.js*', ...)` (remplace `status: 'soon'` par `status: 'ready'` sur ta ligne, et ajuste `files` si tu as découpé). Regarde au moins 3 missions et 2 chapitres, en clair et en sombre, sans erreur JavaScript.

## Validation
Boucle jusqu'au vert, sans jamais contourner un test : `sh tools/level.sh <id>` doit afficher `OK : …` puis `NIVEAU OSPF OK : <id>`. Relis ensuite la DoD de `STANDARD.md` point par point (points éditoriaux 32-34 compris) et vérifie la répartition des index `a` des quiz.

## Réponse finale (≤ 15 lignes)
- Les deux dernières lignes de `sh tools/level.sh <id>`.
- La répartition des bonnes réponses des quiz par position (ex. `a=0:7, 1:8, 2:7`).
- Les points de la DoD non respectés ou incertains, honnêtement.
- Les 8 missions, une ligne chacune (terminal ou console).

# STANDARD Uptime — Spécification de référence des cours

Ce document définit le contrat technique, la structure pédagogique, le niveau d'exigence et la procédure de validation applicables aux cours du parcours **Uptime** (racine du dépôt). Il fait foi pour la création des 32 cours `status: 'soon'` déclarés dans `catalog.js`.

Les seuils et conventions ci-dessous sont établis par mesure directe sur les **6 cours de référence au format 7 fichiers** : `pki`, `ngfw`, `linux`, `ransomware`, `itil` et `aws1`.

---

## 1. Contrat technique

### 1.1 Architecture globale et contraintes d'exécution
* **Application statique pure** : aucun bundler, aucun transpileur, compatible protocole `file://` et exécution hors navigateur (Node `vm`) pour les tests.
* **Zéro dépendance externe** : aucun `import` ES module, aucun `fetch()` / `XMLHttpRequest`, aucune bibliothèque tierce, aucune image ou police distante dans les cours. Toutes les icônes et topologies sont en **SVG inline**.
* **Encapsulation IIFE obligatoire** : chaque fichier `.js` s'ouvre par `(function (G) { 'use strict'; ... })(typeof window !== 'undefined' ? window : globalThis);` pour fonctionner aussi bien dans le navigateur que sous Node.

### 1.2 Cycle de chargement (`app/loader.js`)
Les cours sont chargés séquentiellement dans une file d'attente unique via injection de balises `<link>` (`.css`) et `<script>` (`.js`, `async = false`), dans l'ordre exact du tableau `files` de `catalog.js`.

Avant d'injecter un cours `cid`, `app/loader.js` exécute :
```js
G.GAMES = Object.create(BASE.games); // hérite par prototype de kit/widgets.js + games.js + vgames.js
G.GAMEKIT = BASE.kit;                // { rounds, fb, shuffle, tween, esc, reduce }
G.ROUTER_SVG = BASE.rt;              // ROUTER(x, y, r, cls)
delete G.CHAPTERS; delete G.LABS; delete G.ENGINE; delete G.COURSE;
```
Après l'injection des 7 fichiers, `loader.js` exige `Array.isArray(G.CHAPTERS) && G.CHAPTERS.length > 0`, puis capture le registre :
```js
U.reg[cid] = {
  chapters: G.CHAPTERS,         // obligatoire (Array non vide)
  labs:     G.LABS || [],       // missions (Array)
  engine:   G.ENGINE || null,   // moteur de simulation (Object)
  course:   G.COURSE || {},     // métadonnées, bannière terminal, succès (Object)
  games:    G.GAMES,            // mini-jeux du cours + hérités du kit
};
```
Les cours partagent `window` : un cours **ne doit exposer qu'un seul namespace interne court** (`G.PK`, `G.FW`, `G.LXSIM`, `G.RW`, `G.ITSM`, `G.AWS1`…) en plus des 4 globales consommées (`G.ENGINE`, `G.LABS`, `G.CHAPTERS`, `G.COURSE`) et des clés ajoutées sur `G.GAMES`.

### 1.3 Enregistrement dans `catalog.js`
Pour activer un cours existant dans `U.catalog.courses`, passer son `status` de `'soon'` à `'ready'` et déclarer les **7 fichiers dans cet ordre exact** :
```js
{ id: '<id>', dom: '<dom>', phase: '<p1..p4>', title: '…', sub: '…',
  status: 'ready',
  files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js'] },
```
Ne pas modifier `id`, `dom`, `phase` (les teintes `--h`, icônes de domaine et jalons de certification `SC-300`, `Security+`, `AWS SAA`, `ITIL 5` en dépendent).

### 1.4 Rôle exact des 7 fichiers (`courses/<id>/`)

| Ordre | Fichier | Rôle et responsabilités | Globales lues / écrites |
| :--- | :--- | :--- | :--- |
| 1 | `course.css` | Styles des consoles simulées, de la topologie éventuelle, de la coloration terminal et des mini-jeux propres au cours. Support obligatoire clair + sombre. | Aucune |
| 2 | `sim.js` | Modèle métier pur (**sans DOM**) : état initial du monde d'Aurora, structures de données, logique d'évaluation/validation, journal d'événements (`L.ev`), sérialisation (`snapshot` / `restore`). | Écrit `G.<NS>` |
| 3 | `console.js` | Interfaces web / outils graphiques simulés montés dans le navigateur simulé (`U.wm.browser`). Si le cours est 100 % terminal + topologie (ex. `linux`), fichier d'une ligne explicative en commentaire. | Lit/enrichit `G.<NS>` |
| 4 | `engine.js` | Interpréteur CLI éventuel (parseur, exécution, complétion `Tab`, aide, coloration) + adaptateur officiel `G.ENGINE`. | Lit `G.<NS>`, écrit `G.ENGINE` |
| 5 | `labs.js` | Définition des 8 missions (`G.LABS`), objectifs vérifiés par prédicats `c(L, api)`, indices progressifs, scripts `solution` et/ou fonctions `solve(L, api)`. | Lit `G.<NS>`, écrit `G.LABS` |
| 6 | `games.js` | Mini-jeux interactifs spécifiques au domaine du cours, enregistrés sur `G.GAMES.<nomJeu>`. | Lit `G.GAMES`, `G.GAMEKIT` |
| 7 | `story.js` | Métadonnées `G.COURSE` (succès `ach`, `missionAch`, `termBanner`) et arbre complet des chapitres, scènes et cartes Leitner (`G.CHAPTERS`). | Écrit `G.COURSE`, `G.CHAPTERS` |

### 1.5 Contrat des API consommées par `app/` et `kit/`

#### A. `G.COURSE`
```js
G.COURSE = {
  termBanner: '…', // texte affiché en tête de terminal après « <nom> — »
  ach: [ ['<cid>-slug', 'Titre court', 'Description du succès'], /* 8 entrées */ ],
  missionAch: { '<cid>-1': '<cid>-slug', /* correspondance lab.id -> achId */ },
};
```
*Note* : les identifiants de succès doivent être préfixés par le cours (ex. `pki-inv`, `aws-root`, `lx-boss`) car `U.store` les agrège globalement.

#### B. `G.ENGINE` (consommé par `player.js`, `mission.js`, `term.js`, `wm.js`)
* **Cycle de vie et persistance (obligatoire)** :
  * `createLab(labSpec) → L` : instancie et retourne un état isolé `L` pour la mission `labSpec` (sans muter `labSpec`). Si les missions s'enchaînent narrativement (ex. `pki`), rejoue `setup` + `solve` des missions précédentes puis vide `L.ev`, `L.seen`, `L.ui`, `L.R`.
  * `api` : objet d'assistants passé en 2ᵉ argument à tous les prédicats `c(L, api)` et `solve(L, api)`.
  * `snapshot(L) → string|object` et `restore(labSpec, snap) → L` : sérialisation JSON complète de l'état de la mission (appelée après chaque commande ou action console et sur `pagehide`).
  * `tick(L, dtMs) → boolean` *(optionnel)* : appelé toutes les 1 000 ms (`dtMs <= 5000`). Retourne `false` si rien n'a bougé, `true` si l'UI/topologie/snapshot doit être rafraîchie.
* **Terminaux simulés (obligatoire dès qu'un `lab.routers` est non vide)** :
  * `session(L, routerName) → S` : initialise la session CLI et prépare `L.R[routerName] = { out: [] }` (file de sorties asynchrones vidée par `term.flush()`).
  * `prompt(S) → string` : invite courante (ex. `'quentin@web01:~$ '`, `'fw01# '`).
  * `exec(S, line) → { out?: string, clear?: boolean, ask?: string, secret?: boolean }` : exécute `line`. Si `ask` est défini, le terminal passe en saisie interactive (et masque la frappe hors historique si `secret: true`, ex. mot de passe / passphrase).
  * `complete(S, line) → string | null` : complétion sur touche `Tab` (retourne la ligne complétée ou `null`).
  * `help(S, line) → string` : aide contextuelle sur touche `?` (désactivée si `ENGINE.noHelpKey: true` ou `S.noHelpKey: true` pour les shells Unix/PowerShell/AWS où `?` est un caractère normal).
  * `classify(line) → string | null` : classe CSS de coloration par ligne de sortie (`'err'`, `'okk'`, `'chg'`, `'pb'`, `'ps'`, `'sys'` ou classe préfixée du cours).
  * `tabInfo(L, routerName) → { ok: boolean, label: string }` : pastille d'état et sous-titre dans l'onglet du gestionnaire de fenêtres.
* **Consoles graphiques dans le navigateur simulé (`U.wm.browser`)** :
  * `consoles(L) → Array<{ id, label, url, icon?, mount(el, ctx) }>`
  * `ctx` fournit : `{ L, api, setUrl(url), changed(), toast(html) }`. **Important** : appeler `ctx.changed()` après toute mutation utilisateur dans la console (déclenche `snapshot()` + réévaluation immédiate des objectifs `check()`), et mettre à jour `L.ui.route` avant `ctx.setUrl(...)` pour gérer les boutons Précédent/Suivant/Recharger du navigateur simulé.
  * `mount(el, ctx)` retourne `{ destroy?(), go?(route) }`. **Attention** : ne pas utiliser l'attribut `data-a` sur des éléments hors de `.u-bf-view` (réservé au cadre navigateur, `wm.js` ignore ceux contenus dans `view`).
* **Topologie SVG interactive *(optionnel, si `lab.routers` présent)*** :
  * `drawTopo(svgEl, lab, L, selectedRouter, ROUTER_SVG, esc)` : dessine dans un `<svg viewBox="0 0 760 300">`. Tout groupe cliquable portant `data-r="<routerName>"` ouvre le terminal correspondant au clic.
  * `legend` : HTML de légende affiché sous la topologie.

#### C. `G.LABS` (consommé par `mission.js`, `course.js`, `player.js`)
```js
{
  id: '<cid>-1', n: 1, title: '…', level: 'Fondation', // 'Fondation' | 'Intermédiaire' | 'Avancé'
  mins: 15,
  routers: { 'adm-01': {} },     // clés = onglets de terminaux (objet vide {} si mission 100 % console)
  consoles: ['fw'],              // filtrage interne éventuel lu par ENGINE.consoles(L)
  firstWindow: 'c:fw',           // 'c:<consoleId>', 't:<routerName>' ou 'topo'
  brief: '<p>…</p><ul>…</ul>',   // HTML affiché dans le panneau latéral (.prose)
  objectives: [
    { t: 'Libellé vérifiable en français', c: (L, api) => Boolean }, // >= 4 objectifs
  ],
  hints: [ 'Indice 1 (HTML)…', 'Indice 2…', 'Indice 3…', 'Indice 4…' ], // >= 3 indices progressifs
  // Solution terminal (affiche le code + bouton « Rejouer la solution dans les terminaux ») :
  solution: { 'adm-01': 'cmd1\ncmd2' },
  solOrder: ['adm-01'],          // optionnel : ordre de relecture multi-terminaux
  // Solution console / mixte (affiche les étapes + bouton « Appliquer la solution » si solve est fourni) :
  solutionSteps: [ 'Étape 1…', 'Étape 2…' ],
  solve: (L, api) => { /* applique l'état résolu complet */ },
}
```
*Règle critique* : toute mission utilisant une console graphique **doit** fournir `solutionSteps` **et** `solve(L, api)`. Toute mission 100 % terminal fournit `solution` (et optionnellement `solve`). Après exécution de `solve` ou relecture de `solution`, **100 % des `objectives[k].c(L, api)` doivent valoir `true`**.

#### D. `G.GAMES` et outils de `kit/`
Signature universelle d'un mini-jeu : `G.GAMES.<nom> = (el, opts = {}, solve = () => {}) => { ... }`. Appeler `solve()` dès que l'apprenant atteint l'objectif pédagogique (débloque le bouton Continuer et octroie 20 XP).

Jeux génériques déjà disponibles par héritage sur `G.GAMES` (via `kit/games.js` et `kit/vgames.js`) :
* `match` (`{ pairs: [[gauche, droite], …] }`) — association de paires ;
* `sort` (`{ cats: ['Cat A', 'Cat B'], items: [['Texte', catIdx, 'Explication'], …], intro? }`) — tri par catégorie ;
* `order` (`{ items: ['Étape 1', 'Étape 2', …] }`) — remise dans l'ordre chronologique/logique ;
* `pick` (`{ intro?, rounds: [{ p: 'HTML/question', o: ['Choix 1', …], a: idx, w: 'Explication' }] }`) — manches de cas pratiques ;
* `diff` (`{ intro?, heads: ['Col A', 'Col B'], rounds: [{ p?, f: [['Champ', 'Val A', 'Val B'], …], a: rowIdx, w: 'Explication' }] }`) — repérage de ligne fautive / écart de config ;
* `exchange` (`{ names: ['A', 'B'], intro?, steps: [{ from: 0|1, label, detail, text }] }`) — diagramme d'échange protocolaire pas à pas.

Utilitaires fournis dans `G.GAMEKIT` : `{ rounds(el, R, renderRound, solve, intro), fb(el, ok, html), shuffle(arr), tween(ms, fn, done), esc(str), reduce() }`.

#### E. `G.CHAPTERS` et types de scènes (`player.js`, `codex.js`, `review.js`)
```js
{
  id: 'c0',                      // 'c0' à 'c11'
  name: 'Prologue',              // 'Prologue', 'Chapitre 1'..'Chapitre 10', 'Finale'
  title: 'Titre du chapitre',
  mins: 12,
  pitch: 'Une phrase d\'accroche affichée dans le détail du cours.',
  learn: ['Compétence 1', 'Compétence 2', 'Compétence 3'], // >= 3 items (« Ce que tu vas apprendre »)
  scenes: [ /* voir types ci-dessous */ ],
  cards: [ ['Question recto concise ?', 'Réponse verso directe et précise.'], /* 4 à 7 cartes */ ],
}
```
Les **6 types de scènes (`s.k`)** reconnus par `app/views/player.js` :
1. **`say`** (10 XP) : `{ k: 'say', t: 'Titre', b: '<p>HTML…</p>' }`. Composants CSS natifs de `.prose` (`app/work.css`) à réutiliser : `<pre class="cfgx">` (avec `<span class="cm">`, `<span class="ok">`, `<span class="ch">`, `<span class="ko">`), `<div class="duo"><div><h4>…</h4><p>…</p></div>…</div>`, `<div class="idgrid"><div><b>Titre</b><span>Texte</span></div>…</div>`, `<ol class="must"><li>…</li></ol>`, `<div class="tip">…</div>`.
2. **`quiz`** (15 XP, ou 5–10 XP si `try: true`) : `{ k: 'quiz', q: 'Question HTML/texte', o: ['Opt 1', 'Opt 2', 'Opt 3'], a: 1, e: 'Explication détaillée affichée après réponse.', try?: true }`.
   * **Règle d'or pédagogique** : aucune notion n'est évaluée avec pénalité avant d'avoir été enseignée. Toute question d'intuition posée *avant* l'explication doit porter `try: true` (« Intuition · aucune pénalité, fais un pari » — ne casse pas le combo en cas d'erreur).
3. **`game`** (20 XP) : `{ k: 'game', g: 'nomDuJeu', t: 'Titre', b: 'Consigne courte', opts: { … } }`.
4. **`explore`** (20 XP) : `{ k: 'explore', lab: '<labId>', console: '<consoleId>', t: 'Titre', b: 'Contexte', goal: { t: 'Consigne impérative courte', c: (L, api) => Boolean } }`. Monte une console du cours directement dans la leçon avec une consigne guidée.
5. **`mission`** (15 XP/objectif + 60 XP bonus) : `{ k: 'mission', lab: '<labId>', t: 'Titre', b: 'Accroche' }`.
6. **`recap`** (10 XP) : `{ k: 'recap', pts: ['Point clé 1', 'Point clé 2', 'Point clé 3'] }`. Toujours en **dernier écran** de chaque chapitre ; déclenche l'aperçu des nouvelles cartes ajoutées à la mémoire espacée (système de Leitner 1-2-4-8-16-32 jours dans `review.js` et indexation dans `codex.js` + `search.js`).

### 1.6 Conventions CSS (`course.css`)
* **Préfixe court unique par cours** (`2` à `4` lettres + tiret) sur toutes les classes CSS du cours : ex. `.pk-*` (`pki`), `.fw-*` (`ngfw`), `.lx-*` (`linux`), `.rw-*` (`ransomware`), `.it-*` (`itil`), `.aws-*` (`aws1`). Ne jamais surcharger les sélecteurs globaux (`.btn`, `.u-*`, `body`, `table`, `input` nus) hors du conteneur racine préfixé (ex. `:where(.pk-root) button`).
* **Thème clair et thème sombre obligatoires** : définir les variables de palette sur `.xx-root` (clair par défaut), puis les surcharger sous `:root[data-theme=dark] .xx-root` **et** sous `@media (prefers-color-scheme:dark){ :root:not([data-theme=light]) .xx-root { … } }`.
* **Responsive en vue scindée** : utiliser `container-type: inline-size` sur la racine de console et `@container` pour que l'interface reste utilisable lorsque le gestionnaire de fenêtres (`wm.js`) affiche console et terminal côte à côte.

---

## 2. Structure pédagogique et métriques de référence

Mesures exactes relevées sur les 6 cours de référence (`pki`, `ngfw`, `linux`, `ransomware`, `itil`, `aws1`) :

### 2.1 Volumétrie pédagogique

| Métrique | `pki` | `ngfw` | `linux` | `ransomware` | `itil` | `aws1` | **Min** | **Moy.** | **Max** |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Chapitres** (`c0`..`c11`) | 12 | 12 | 12 | 12 | 12 | 12 | **12** | **12,0** | **12** |
| **Écrans totaux (`scenes`)** | 97 | 122 | 125 | 107 | 116 | 91 | **91** | **109,7** | **125** |
| Écrans par chapitre (min–max) | 6–11 | 8–12 | 5–15 | 6–11 | 7–13 | 5–9 | **5** | **9,2** | **15** |
| Scènes `say` (exposés) | 44 | 60 | 60 | 47 | 47 | 34 | **34** | **48,7** | **60** |
| **Questions de `quiz`** | 17 | 17 | 15 | 18 | 24 | 13 | **13** | **17,3** | **24** |
| — dont paris `try: true` | 3 | 2 | 3 | 3 | 5 | 2 | **2** | **3,0** | **5** |
| Scènes `game` (mini-jeux) | 12 | 14 | 30 | 17 | 15 | 13 | **12** | **16,8** | **30** |
| — dont mini-jeux dédiés (`games.js`) | 5 | 4 | 5 | 4 | 5 | 4 | **4** | **4,5** | **5** |
| Scènes `explore` (console guidée) | 4 | 11 | 0* | 5 | 10 | 11 | **0*** | **6,8** | **11** |
| Total interactif (`game` + `explore`) | 16 | 25 | 30 | 22 | 25 | 24 | **16** | **23,7** | **30** |
| **Missions (`LABS` & scènes `mission`)** | 8 | 8 | 8 | 8 | 8 | 8 | **8** | **8,0** | **8** |
| Objectifs de mission cumulés | 41 | 37 | 39 | 46 | 47 | 41 | **37** | **41,8** | **47** |
| Objectifs par mission (min–max) | 5–6 | 4–6 | 4–5 | 5–7 | 5–7 | 4–6 | **4** | **5,2** | **7** |
| Indices par mission (min–max) | 4–4 | 4–4 | 4–4 | 4–4 | 4–4 | 3–4 | **3** | **3,98** | **4** |
| **Entrées Codex / cartes Leitner** | 63 | 71 | 72 | 63 | 60 | 62 | **60** | **65,2** | **72** |
| Cartes par chapitre (min–max) | 4–7 | 4–7 | 4–7 | 4–7 | 4–6 | 4–6 | **4** | **5,4** | **7** |
| Objectifs `learn` cumulés | 44 | 43 | 36 | 36 | 43 | 36 | **36** | **39,7** | **44** |
| Succès du cours (`COURSE.ach`) | 8 | 8 | 8 | 8 | 8 | 8 | **8** | **8,0** | **8** |
| Durée estimée totale (`mins`) | 397 | 382 | 398 | 361 | 333 | 336 | **333** | **367,8** | **398** |

*\* `linux` n'a pas de console web (`explore = 0`), mais compense par 13 mini-terminaux guidés `lxterm` intégrés en scènes `game` (30 scènes `game` au total). Tout cours doté d'une console graphique (`console.js`) compte au moins **4** scènes `explore`.*

### 2.2 Taille des fichiers en Ko (1 Ko = 1 024 octets)

| Fichier | `pki` | `ngfw` | `linux` | `ransomware` | `itil` | `aws1` | **Min** | **Moy.** | **Max** |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `course.css` | 27,4 | 26,5 | 7,5 | 39,5 | 36,9 | 35,9 | **7,5** | **29,0** | **39,5** |
| `sim.js` | 79,3 | 76,2 | 389,6* | 83,1 | 80,0 | 89,3 | **76,2** | **132,9** | **389,6** |
| `console.js` | 101,9 | 157,9 | 0,1* | 112,9 | 119,7 | 252,0 | **0,1** | **124,1** | **252,0** |
| `engine.js` | 95,5 | 74,5 | 0,8* | 34,8 | 1,0* | 100,9 | **0,8** | **51,3** | **100,9** |
| `labs.js` | 48,7 | 52,5 | 35,3 | 31,9 | 56,0 | 37,6 | **31,9** | **43,7** | **56,0** |
| `games.js` | 17,9 | 14,3 | 14,0 | 19,2 | 13,4 | 11,2 | **11,2** | **15,0** | **19,2** |
| `story.js` | 55,8 | 74,6 | 72,5 | 62,8 | 66,5 | 59,8 | **55,8** | **65,3** | **74,6** |
| **Total cours** | **426,5** | **476,4** | **519,8** | **384,2** | **373,3** | **586,8** | **373,3** | **461,2** | **586,8** |

*\* Répartition architecturale : dans `linux`, l'interpréteur bash complet réside dans `sim.js` (389,6 Ko) et `engine.js` est un simple adaptateur ; dans `itil`, il n'y a pas de CLI terminal (`engine.js` = 1,0 Ko) ; dans les cours hybrides console + CLI (`pki`, `ngfw`, `ransomware`, `aws1`), `sim.js` pèse 76–89 Ko, `console.js` 102–252 Ko et `engine.js` 35–101 Ko.*

### 2.3 Arc type d'un cours (12 chapitres, 8 missions)
1. **`c0` — `Prologue`** (sans mission, 6–9 écrans, ~8–9 min) : mise en situation chez Aurora, intuition `try: true`, vue d'ensemble, première exploration ou jeu d'accroche, `recap`.
2. **`c1` à `c10` — `Chapitre 1` à `Chapitre 10`** : progression du fondamental vers l'exploitation avancée. Alternance rythmée (jamais plus de 3 écrans `say` consécutifs sans interaction `quiz`, `game` ou `explore`). 7 missions (`<cid>-1` à `<cid>-7`, niveaux `Fondation` → `Intermédiaire` → `Avancé`) sont réparties en fin des chapitres clés, toujours précédées des notions et commandes nécessaires.
3. **`c11` — `Finale`** : synthèse opérationnelle et **Mission 8 (« Boss »)** (`level: 'Avancé'`, 30 à 45 min, 5 à 7 objectifs transversaux combinant plusieurs pannes ou un audit complet sous contrainte réaliste).

---

## 3. Niveau de qualité attendu

### 3.1 Narration, univers Aurora et ton
* **Tutoiement professionnel** : ton direct, concret, pair-à-pair entre ingénieurs d'infrastructure. Pas de jargon creux, pas d'anglicismes gratuits quand le terme français existe, tout en enseignant le terme anglais exact des interfaces et RFC.
* **Continuité du monde d'Aurora** : l'apprenant incarne l'administrateur/responsable d'infra d'**Aurora** (~400 utilisateurs, domaine `aurora-sport.fr` / `aurora.local`, siège + boutique + billetterie / stade, région cloud `eu-west-3` Paris). Personnages récurrents : **Karim** (DSI), **Quentin** (`adm-ql01`), **Sofiane**, **Léa** et **Hugo** (Service Desk), **Thomas** (commercial), **Ondalis** (prestataire). Équipements cohérents d'un cours à l'autre : `fw01` (PA-3410 PAN-OS), `bastion`, `web01` / `srv-web01`, `mon01` (Centreon), `SRV-AD01`, `SRV-NPS01`, Intune / Entra ID.
* **Posture strictement défensive et responsable** : sur les sujets sécurité (AD, rançongiciel, vulnérabilités, EDR), les chemins d'attaque sont expliqués pour **détecter, contenir, durcir et reconstruire**, avec sources chiffrées à jour (ANSSI, MITRE ATT&CK, DBIR, M-Trends, CIS, RFC, CA/B Forum).

> **Extrait représentatif — Narration d'ouverture (`courses/ransomware/story.js`)**
> ```js
> say('Le téléphone sonne', `<p>Samedi 21 novembre 2026, 3 h 52. Le téléphone d'astreinte vibre sur ta table de nuit. Un message de la console de sécurité : <b>« Activité de rançongiciel : chiffrement de fichiers en masse » sur SRV-FICHIERS01.</b></p><p>Sur les partages de la DAF, les fichiers deviennent <code>Budget-2027.xlsx.lockd</code>. (…) Ce cours raconte cette nuit, et surtout les semaines qui l'ont précédée. Pas pour apprendre à attaquer : pour savoir <b>où regarder, quoi couper, et dans quel ordre</b>.</p>`)
> ```

### 3.2 Profondeur pédagogique et qualité des feedbacks
Chaque quiz et chaque manche de mini-jeu explique **pourquoi** la bonne réponse est vraie et pourquoi les pièges courants échouent en production :

> **Extrait représentatif — Quiz d'intuition et explication métier (`courses/ngfw/story.js`)**
> ```js
> quiz('Pourquoi PAN-OS consulte-t-il la politique NAT avant la politique de sécurité ?',
>   ['Pour savoir dans quelle zone le paquet sortira vraiment après traduction', 'Parce que le NAT est plus rapide', 'Par habitude historique'],
>   0,
>   'Une traduction de destination peut changer la route, donc la zone de sortie. La règle de sécurité utilise cette zone <b>post-NAT</b>. Tout le chapitre NAT repose là-dessus.',
>   { try: true })
> ```

### 3.3 Réalisme du simulateur, de la console et du terminal
* **État partagé réel, pas de décor en carton** : le terminal et la console graphique lisent et modifient **le même modèle de données `L`** dans `sim.js`. Une modification faite en CLI est visible dans l'interface web (ex. configuration candidate vs active avant `Commit` dans `ngfw` et `pki`) et inversement.
* **Validation par l'état final (et non par regex fragile sur la frappe)** : les objectifs de mission vérifient l'état réel du système simulé (chaîne TLS effectivement servie par nginx, règle de pare-feu active qui laisse passer le flux légitime et bloque le reste, fichier présent avec les bons droits/ACL, politique IAM simulée sur des actions précises), complété par un journal d'événements `L.ev` uniquement pour les actions d'observation (`openssl x509 -text`, test de connectivité).
* **Fidélité des outils simulés** :
  * *Terminaux* : lexer gérant guillemets simples/doubles, pipes `|`, redirections `>`, `>>`, `2>&1`, heredocs `<<'EOF'`, `&&` / `;`, codes de retour, variables ou chemins relatifs/absolus (`cd`, `~`), invitations interactives (`ask` / `secret`), messages d'erreur authentiques (en anglais si l'outil réel est en anglais : OpenSSL, bash, nginx, AWS CLI, PAN-OS, PowerShell), complétion `Tab` contextuelle.
  * *Consoles web* : navigation multi-vues synchronisée avec la barre d'adresse du navigateur simulé (`ctx.setUrl`), tableaux triables/filtrables, formulaires avec validation et messages d'erreur réalistes, modales accessibles (`Escape` pour fermer), notifications internes, aucune marque ou logo propriétaire copié (icônes SVG maison).

> **Extrait représentatif — Prédicat d'objectif vérifiant le modèle réel (`courses/pki/labs.js`)**
> ```js
> { t: 'Intranet : certificat de l\'émettrice (serverAuth, SAN) servi avec sa chaîne, Verify return code 0',
>   c: L => { const ch = served(L, 'intranet.aurora-sport.fr'); const c = C(L, ch[0]);
>     return !!c && issuedBy(L, c.id, issCA(L)) && ch.includes(issCA(L)) && PK.hasEku(c, 'serverAuth')
>       && !!c.ext.eku && PK.sanDNS(c).includes('intranet.aurora-sport.fr')
>       && ev(L, 's_client', e => e.host === 'intranet.aurora-sport.fr' && e.code === 0 && e.chain[0] === c.id); } }
> ```

### 3.4 Langue française, typographie et accessibilité
* **Français irréprochable** : tous les accents sur les majuscules inclus (`À`, `É`, `Ê`, `Ç`), guillemets français `« … »`, apostrophes et accords soignés (`U.typo` injecte automatiquement les espaces fines insécables devant `: ; ? ! »` hors balises `code`/`pre`/`svg`).
* **Accessibilité** : attributs `aria-label` sur les boutons icônes, `role="dialog" aria-modal="true"` sur les modales de console, `aria-live="polite"` sur les zones de verdict, navigation complète au clavier (`focus-visible` visible, `Enter`/`Escape`), respect de `prefers-reduced-motion: reduce` (via `G.GAMEKIT.reduce()` ou `@media`), contrastes lisibles en thème clair comme en thème sombre.

---

## 4. Checklist « Definition of Done » (DoD)

Un relecteur (humain ou agent) doit pouvoir cocher **chacun des 34 points** ci-dessous avant d'accepter un nouveau cours :

### Contrat fichiers et intégration
1. [ ] **Aucun fichier hors périmètre modifié** : seuls `courses/<id>/*` (les 7 fichiers) et l'entrée `<id>` de `catalog.js` sont touchés.
2. [ ] **7 fichiers exacts présents** dans `courses/<id>/` : `course.css`, `sim.js`, `console.js`, `engine.js`, `labs.js`, `games.js`, `story.js`.
3. [ ] **Déclaration `catalog.js` conforme** : `status: 'ready'` et `files: ['course.css', 'sim.js', 'console.js', 'engine.js', 'labs.js', 'games.js', 'story.js']` dans cet ordre exact.
4. [ ] **Zéro dépendance externe** : aucun `fetch`, `XMLHttpRequest`, `import`, `<script src>`, `<img src="http…">` ni police externe.
5. [ ] **Compatibilité multi-environnement** : chaque fichier `.js` est encapsulé dans une IIFE `'use strict'` prenant `(typeof window !== 'undefined' ? window : globalThis)` et passe `node --check` sans erreur.
6. [ ] **Isolation de l'espace global** : au plus un namespace interne `G.<NS>` propre au cours, en plus de `G.ENGINE`, `G.LABS`, `G.COURSE`, `G.CHAPTERS` et des méthodes ajoutées à `G.GAMES`.
7. [ ] **Taille minimale substantielle** : volume total du cours **≥ 370 Ko** (`story.js` ≥ 55 Ko, `sim.js` ≥ 75 Ko, `labs.js` ≥ 31 Ko, `games.js` ≥ 11 Ko).

### CSS, thèmes et accessibilité
8. [ ] **Préfixe CSS strict** : toutes les classes de `course.css` portent le préfixe unique du cours (aucune fuite de style sur l'application hôte ou sur les autres cours chargés dans la même session).
9. [ ] **Double thème clair / sombre** : `course.css` implémente `:root[data-theme=dark]` **et** `@media (prefers-color-scheme:dark){ :root:not([data-theme=light]) … }` sans texte illisible ni fond blanc oublié.
10. [ ] **Mise en page adaptative** : la console et les jeux restent utilisables en vue scindée (`@container` / grilles fluides, pas de débordement horizontal bloquant).
11. [ ] **Accessibilité clavier et ARIA** : contrôles interactifs en `<button type="button">` ou `<input>` labellisés, `:focus-visible` net, modales fermables par `Escape`, animations coupées si `prefers-reduced-motion: reduce`.

### Structure pédagogique et seuils minimaux
12. [ ] **12 chapitres minimum** (`id: 'c0'` à `'c11'`), commençant par `name: 'Prologue'` et se terminant par `name: 'Finale'`.
13. [ ] **Métadonnées complètes par chapitre** : `id`, `name`, `title`, `mins` (> 0), `pitch` non vide, `learn` (**≥ 3** objectifs par chapitre, **≥ 36** sur le cours), `scenes`, `cards`.
14. [ ] **91 écrans (`scenes`) minimum** au total sur le cours, et **≥ 5 écrans** dans chaque chapitre.
15. [ ] **Rythme interactif** : chaque chapitre se termine par une scène `recap` (≥ 3 points clés) et n'enchaîne pas plus de 3 écrans `say` sans interaction (`quiz`, `game`, `explore` ou `mission`).
16. [ ] **13 questions de `quiz` minimum** sur le cours, chacune avec 3 options (2 pour un vrai/faux justifié), index `a` valide et explication `e` détaillée.
17. [ ] **Règle d'or respectée (`try: true`)** : **≥ 2** quiz d'intuition avec `try: true`, et **aucune** question notée (`!s.try`) portant sur une notion non encore exposée dans un écran antérieur.
18. [ ] **12 scènes `game` minimum** sur le cours (et **≥ 16** scènes `game` + `explore` combinées).
19. [ ] **4 mini-jeux dédiés minimum** dans `games.js` (spécifiques au métier du cours, pas de simples clones de QCM), complétés par les jeux du kit (`match`, `sort`, `order`, `pick`, `diff`, `exchange`), chacun appelant `solve()` à la réussite.
20. [ ] **Explorations guidées** : si le cours comporte une console graphique (`console.js`), **≥ 4** scènes `explore` valides dont le `goal.c(L, api)` passe de `false` à `true` lorsque l'action demandée est effectuée.
21. [ ] **60 cartes de révision (Codex / Leitner) minimum** au total, avec **≥ 4 cartes** `[question, réponse]` dans chaque chapitre, autonomes et factuelles.
22. [ ] **8 succès minimum** déclarés dans `COURSE.ach` avec identifiants préfixés par `<id>-` et reliés aux 8 missions via `COURSE.missionAch`.

### Simulateur, terminaux, consoles et missions
23. [ ] **8 missions minimum** dans `G.LABS` (`n: 1` à `8`), chacune référencée par une scène `mission` dans `G.CHAPTERS`, avec progression `Fondation` → `Intermédiaire` → `Avancé` et une mission 8 de type « Boss » en `Finale`.
24. [ ] **4 objectifs minimum par mission** (**≥ 37** objectifs cumulés sur le cours), formulés clairement et vérifiés par des prédicats `c(L, api)` sans erreur d'exécution.
25. [ ] **État initial non résolu** : à l'appel de `ENGINE.createLab(lab)`, une mission fraîche n'a jamais tous ses objectifs déjà à `true` (et idéalement 0 objectif pré-validé, sauf objectif explicite de « ne pas casser l'existant »).
26. [ ] **3 indices progressifs minimum par mission** (standard : 4), guidant du diagnostic vers la syntaxe sans donner brutalement un copier-coller intégral dès l'indice 1.
27. [ ] **Solutions complètes et exécutables** : chaque mission terminal fournit `solution` ; chaque mission avec console fournit `solutionSteps` **et** `solve(L, api)`.
28. [ ] **Auto-validation à 100 %** : l'exécution de `lab.solve(L, ENGINE.api)` (ou la relecture ligne à ligne de `lab.solution` via `ENGINE.exec`) fait passer **tous** les objectifs de la mission à `true`, pour les 8 missions sans exception.
29. [ ] **Persistance `snapshot` / `restore` fidèle** : `ENGINE.restore(lab, ENGINE.snapshot(L))` restitue un état `L2` où tous les objectifs résolus restent à `true` et où l'utilisateur peut continuer à travailler.
30. [ ] **Contrat terminal complet** (si `routers` utilisé) : `session`, `prompt`, `exec`, `complete` (`Tab`), `help` (ou `noHelpKey: true` + commande `help`), `classify` et `tabInfo` fonctionnent et gèrent proprement les erreurs de syntaxe/commandes inconnues sans lever d'exception JS.
31. [ ] **Contrat console complet** (si `consoles` utilisé) : `ctx.changed()` est appelé à chaque modification d'état, `ctx.setUrl()` reflète la navigation interne et `inst.go(route)` restaure la vue lors d'un Précédent/Recharger.

### Qualité éditoriale
32. [ ] **Cohérence avec l'univers Aurora** : noms de machines, domaines, adressage, personnages et contexte alignés avec le reste du parcours.
33. [ ] **Exactitude technique 2026** : versions, commandes, drapeaux CLI, limites protocolaires et chiffres cités exacts et contemporains.
34. [ ] **Français et typographie soignés** : orthographe, grammaire, majuscules accentuées, guillemets `« … »`, absence d'anglais non traduit hors termes techniques/interfaces d'origine.

---

## 5. Vérification automatisée sans navigateur

Tout nouveau cours `<id>` doit passer les deux étapes ci-dessous sans aucune erreur. *(Si `node` n'est pas dans le `PATH` mais que l'agent tourne sous T3 Code, remplacer `node` par `ELECTRON_RUN_AS_NODE=1 "$T3_ACP_MCP_NODE"`).*

### 5.1 Vérification syntaxique rapide
```sh
for f in courses/<id>/*.js; do node --check "$f" || exit 1; done
```

### 5.1 bis Index des résumés (`index-meta.js`)
L'application affiche accueil, parcours, recherche, révision, codex et profil à partir de `index-meta.js` et ne charge un cours qu'à son ouverture.
Relancer `node tools/build-index.js` (puis commiter `index-meta.js`) dès qu'un cours change de chapitres, d'écrans, de missions, de cartes ou de succès.
Le déploiement le régénère ; si l'index est périmé, le résumé recalculé au chargement du cours fait foi.

### 5.2 Validation fonctionnelle de bout en bout (chargement, seuils DoD, exécution des 8 solutions et `snapshot`/`restore`)
Exécuter cette commande depuis la racine du dépôt en passant l'identifiant du cours en argument :

```sh
node -e '
const fs = require("fs"), vm = require("vm"), path = require("path");
const cid = process.argv[1]; if (!cid) { console.error("Usage: node -e ... <courseId>"); process.exit(2); }
const errs = [], ok = (c, m) => { if (!c) errs.push(m); };
const files = ["course.css", "sim.js", "console.js", "engine.js", "labs.js", "games.js", "story.js"];

let totalBytes = 0;
for (const f of files) {
  const p = path.join("courses", cid, f);
  ok(fs.existsSync(p), "Fichier manquant : " + p);
  if (fs.existsSync(p)) totalBytes += fs.statSync(p).size;
}
ok(totalBytes >= 370 * 1024, `Volume total insuffisant : ${(totalBytes / 1024).toFixed(1)} Ko < 370 Ko`);

const ctx = {
  console, setTimeout, clearTimeout, setInterval, clearInterval,
  performance: { now: () => 0 }, matchMedia: () => ({ matches: false }), requestAnimationFrame: () => 0,
  document: { createElement: () => ({}), createElementNS: () => ({}), head: { appendChild: () => {} }, addEventListener: () => {} },
  navigator: {}, localStorage: { getItem: () => null, setItem: () => {} }
};
ctx.window = ctx.globalThis = ctx.self = ctx;
vm.createContext(ctx);

for (const f of ["catalog.js", "kit/widgets.js", "kit/games.js", "kit/vgames.js"])
  vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });

const cat = ctx.Uptime.catalog.courses.find(c => c.id === cid);
ok(cat && cat.status === "ready", "catalog.js : status !== ready");
ok(cat && JSON.stringify(cat.files) === JSON.stringify(files), "catalog.js : tableau files non conforme");

ctx.GAMES = Object.create(ctx.GAMES);
for (const f of files.filter(x => x.endsWith(".js")))
  vm.runInContext(fs.readFileSync(path.join("courses", cid, f), "utf8"), ctx, { filename: `${cid}/${f}` });

const { CHAPTERS: CH, LABS, ENGINE: E, COURSE: CO, GAMES } = ctx;
ok(Array.isArray(CH) && CH.length >= 12, `CHAPTERS < 12 (${CH && CH.length})`);
ok(Array.isArray(LABS) && LABS.length >= 8, `LABS < 8 (${LABS && LABS.length})`);
ok(E && typeof E.createLab === "function" && typeof E.snapshot === "function" && typeof E.restore === "function", "ENGINE incomplet");
ok(CO && Array.isArray(CO.ach) && CO.ach.length >= 8, "COURSE.ach < 8");
ok(Object.keys(GAMES || {}).length >= 4, `Mini-jeux propres < 4 (${Object.keys(GAMES || {}).length})`);

const scenes = (CH || []).flatMap(c => c.scenes || []);
const count = k => scenes.filter(s => s.k === k).length;
const cards = (CH || []).reduce((a, c) => a + (c.cards || []).length, 0);
const learn = (CH || []).reduce((a, c) => a + (c.learn || []).length, 0);
ok(scenes.length >= 91, `Scènes < 91 (${scenes.length})`);
ok(count("quiz") >= 13 && scenes.filter(s => s.k === "quiz" && s.try).length >= 2, "Quiz < 13 ou try:true < 2");
ok(count("game") >= 12 && count("game") + count("explore") >= 16, "Jeux/explorations insuffisants");
ok(count("mission") === (LABS || []).length, "Nombre de scènes mission !== LABS.length");
ok(cards >= 60 && learn >= 36, `Cartes (${cards} < 60) ou learn (${learn} < 36)`);

(CH || []).forEach(c => {
  ok((c.scenes || []).length >= 5, `${c.id} : < 5 scènes`);
  ok(c.scenes && c.scenes[c.scenes.length - 1].k === "recap", `${c.id} : ne finit pas par recap`);
  ok((c.cards || []).length >= 4 && (c.learn || []).length >= 3, `${c.id} : cards < 4 ou learn < 3`);
});
scenes.filter(s => s.k === "game").forEach(s => ok(typeof GAMES[s.g] === "function", `Jeu inconnu : ${s.g}`));
scenes.filter(s => s.k === "explore").forEach(s => {
  const lb = (LABS || []).find(l => l.id === s.lab); ok(lb, `Explore lab inconnu : ${s.lab}`);
  if (lb && E.consoles) ok(E.consoles(E.createLab(lb)).some(d => d.id === s.console), `Console ${s.console} absente (${s.lab})`);
});

for (const lab of (LABS || [])) {
  ok((lab.objectives || []).length >= 4 && (lab.hints || []).length >= 3, `${lab.id} : objectifs < 4 ou hints < 3`);
  const L = E.createLab(lab);
  ok(!lab.objectives.every(o => !!o.c(L, E.api)), `${lab.id} : déjà résolu à l initialisation`);
  if (lab.solve) lab.solve(L, E.api);
  else if (lab.solution) for (const r of (lab.solOrder || Object.keys(lab.solution))) {
    const S = E.session(L, r); for (const l of String(lab.solution[r]).split("\n")) E.exec(S, l);
  } else errs.push(`${lab.id} : aucune solution exécutable`);
  const ko = lab.objectives.map((o, i) => o.c(L, E.api) ? 0 : i + 1).filter(Boolean);
  ok(!ko.length, `${lab.id} : objectifs en échec après solution : [${ko}]`);
  const L2 = E.restore(lab, E.snapshot(L));
  ok(lab.objectives.every(o => !!o.c(L2, E.api)), `${lab.id} : échec après snapshot/restore`);
}

if (errs.length) { console.error("ÉCHEC :", errs); process.exit(1); }
console.log(`OK : ${cid} (${CH.length} ch, ${scenes.length} écrans, ${LABS.length} missions, ${cards} cartes, ${(totalBytes/1024).toFixed(1)} Ko)`);
' <id>
```

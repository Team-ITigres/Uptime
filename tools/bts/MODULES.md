# Modules d'épreuve du BTS : contrat des agents

Quatre modules, à côté des cours : `e5`, `e6`, `e7`, `labo`. Ce document dit où écrire, avec quoi, et ce qu'il ne faut pas toucher.
À lire avant : `tools/bts/SISR.md`, parties (a), (d), (e) et (g). Module complet à imiter : `app/views/bts-labo.js` et `bts/labo/`.

## Tes fichiers, et eux seuls

| Module | Vue | Style | Données | Routes |
|---|---|---|---|---|
| E5 | `app/views/bts-e5.js` | `app/bts-e5.css` | `bts/e5/*.js` | `#bts-e5`, `#bts-e5-<sous-page>` |
| E6 | `app/views/bts-e6.js` | `app/bts-e6.css` | `bts/e6/*.js` | `#bts-e6`, `#bts-e6-<sous-page>` |
| E7 | `app/views/bts-e7.js` | `app/bts-e7.css` | `bts/e7/*.js` | `#bts-e7`, `#bts-e7-<sous-page>` |

Tout est déjà branché : `index.html` charge ta vue et ta feuille de style, le routeur connaît tes routes, `#bts` affiche ta carte.

**Ne modifie jamais** : `index.html`, `app/router.js`, `app/store.js`, `app/account.js`, `app/views/bts.js`, `app/views.css`, `app/bts-mod.js`,
`app/bts-mod.css`, `catalog.js`, `courses/`, ni les fichiers d'un autre module. S'il manque quelque chose à la bibliothèque commune, écris-le
dans ta vue et signale-le dans ta réponse. Aucun commit, aucun `git stash`.

Si ta vue dépasse environ 60 Ko, mets la logique dans un fichier de `bts/<module>/` chargé à la demande : `index.html` ne peut pas accueillir de nouvelle vue.

## Une vue

```js
(function (G) {
'use strict';
const U = G.Uptime, BM = U.btsMod;
const MOD = 'e7';
BM.define({ id: MOD, ready: true, icon: 'list', kicker: 'Épreuve E7', name: 'Études de cas', text: 'Texte de la carte sur #bts.',
  full: sub => sub.startsWith('faire-') }); // facultatif : sous-pages en plein écran (sans barre latérale)

U.views['bts-e7'] = (main, r) => BM.open(main, r, ['sujets'], () => { // r.sub : sous-page, '' à l'accueil
  const S = BM.data(MOD, 'sujets');
  BM.steps(MOD, S.map(x => 'fait-' + x.id));      // toutes les étapes du module : donne le total
  main.innerHTML = BM.page(MOD, { title: 'Études de cas', lead: '…', crumb: '', body: '…' });
  BM.bind(main, MOD, { onStep(id, on) {}, onText(cle, texte) {}, onRate(cle, niveau) {} }); // une fois, après innerHTML
});
})(window);
```

- **Drapeau « contenu prêt »** : `ready` dans `BM.define`. À `false`, la carte de `#bts` porte « À venir » et l'en-tête n'a pas d'anneau.
  Passe-le à `true` quand ton module est complet.
- Une sous-route inconnue doit retomber sur l'accueil du module, sans erreur. Une sous-route s'écrit en `a-z`, `0-9` et `-`.
- Les écouteurs passent par `U.listen`, les minuteries par `U.every`, le nettoyage par `U.onLeave` : tout s'arrête au changement de page.

## Deux sortes de données, à ne jamais mélanger

| | Textes personnels et auto-évaluations | Avancement |
|---|---|---|
| Où | `localStorage`, clé `uptime-bts-perso` | `U.store.P.bts[<module>]` |
| Part sur le serveur | **Jamais** | Oui, avec la progression |
| Contenu | Tout ce que l'apprenant saisit | Identifiants d'étapes seulement |
| API | `BM.text`, `BM.level`, `BM.grid`, `BM.editor` | `BM.steps`, `BM.step`, `BM.done`, `BM.prog` |

**Règle absolue** : rien de saisi par l'apprenant ne va dans `U.store.P` (donc ni nom, ni titre de réalisation, ni réponse). `BM.step` refuse ce
qui n'est pas un identifiant (`a-z`, `0-9`, `-`, 40 caractères au plus). N'écris pas d'autre champ dans `U.store.P`.

```js
BM.text.set('e5', 'realisations', [{ titre: '…', comp: ['B1.1.a'] }]); // chaîne, nombre, tableau ou objet JSON ; false si le navigateur refuse
BM.text.get('e5', 'realisations', []);  // troisième argument : valeur par défaut
BM.text.del('e5', 'realisations');  BM.text.all('e5');

BM.step('e5', 'portfolio-lien', true);  BM.done('e5', 'portfolio-lien');  BM.prog('e5'); // { done, n, frac }
BM.level('e7', 'bilan.B3.1');           // 0 à 4, ou null
```

- Clés de texte : lettres, chiffres, `_ . : -`, 80 caractères au plus. Clés et étapes sont **stables** : ne les renomme jamais.
- `all`, `get` peuvent rendre des données importées : vérifie leur forme, et **échappe tout** à l'affichage (`U.esc`).
- Tu peux lire les textes d'un autre module (`BM.text.get('labo', 'journal.dispo')`), pas y écrire.
- `BM.step` compte l'activité du jour. Il ne donne pas d'XP : une case se coche trop facilement. Pour un entraînement vérifié par l'application,
  donne l'XP une seule fois : `if (!BM.done(MOD, id)) U.store.addXP(20, bouton)`, puis `BM.step(MOD, id)`.

## Composants

Tous rendent du HTML, sauf `timer`, `print`, `download` et `bind`.

| Appel | Rôle |
|---|---|
| `BM.page(mod, { title, lead, crumb, body })` | Page, fil d'Ariane, titre, anneau. `crumb` : nom de la sous-page |
| `BM.tabs(mod, sub, [['', 'Accueil'], ['oral', 'Oral']])` | Onglets de sous-pages |
| `BM.sec(id, titre, html, aCote)` | Section titrée |
| `BM.real(suite)` | Bandeau « maquette réelle », citation exacte de l'annexe II.E. Obligatoire en E5 et E6 |
| `BM.facts([['Forme', 'Oral'], ['Jury', ['un', 'deux']]])` | Liste de faits ; un tableau devient une liste à puces |
| `BM.check(mod, etape, texte)`, `BM.checks(mod, [[etape, texte]])` | Cases à cocher, reliées à l'avancement |
| `BM.editor(mod, { key, label, hint, rows, placeholder })` | Zone de rédaction : brouillon gardé, mots comptés. La valeur est une chaîne |
| `BM.grid(mod, [[cle, critere]])` | Auto-évaluation sur les cinq niveaux du jury (`BM.LEVELS`) |
| `BM.jury(mod, { id, q, seek, weak, strong }, { draft: true, rate: true })` | Question de jury : ce qu'il cherche, réponse faible, réponse solide |
| `BM.panel()` | Export, import, effacement des textes. **Obligatoire** sur l'accueil de tout module qui fait écrire |
| `BM.printBtn('Imprimer', '#ma-fiche')` | Imprime la page, ou le seul élément désigné |
| `BM.fmt(texte)` | Texte des données : `` `code` ``, `**gras**`, `{btsvlan}` (lien vers le cours), `[lien](https://…)` ou `[lien](#bts-labo)` |
| `BM.course(id)` | Lien vers un cours, ou « (bientôt) » s'il n'est pas prêt |
| `BM.COMPS`, `BM.comps(1)`, `BM.compName('B1.1.a')` | Compétences du référentiel, codes d'un bloc, intitulé d'un code |
| `BM.download(nom, texte, type)`, `BM.print(element)` | Fichier à enregistrer, impression |

Chronomètre :

```js
const t = BM.timer(U.$('#chrono', main), { mod: 'e6', id: 'prep-vlan', secs: 1800, label: 'Préparation', warn: [600, 60], onEnd() {}, onTick(reste) {} });
t.start(); t.pause(); t.reset(); t.left(); t.running();
```

Son état est gardé dans le navigateur : il survit à un rechargement et continue si la page est fermée (`onEnd` est alors appelé au retour).
Boutons, son et annonce vocale sont inclus. Un `id` par chronomètre.

Impression : les boutons, onglets et panneaux disparaissent, les zones de rédaction sortent en entier, les volets s'ouvrent (sauf les réponses de
jury). `data-bx-noprint` retire un élément de plus.

## Données : `bts/<module>/<nom>.js`

```js
(function (G) {
'use strict';
const B = G.UPTIME_BTS = G.UPTIME_BTS || {}; B.e7 = B.e7 || {};
B.e7.sujets = [ /* … */ ];            // la clé porte le même nom que le fichier : bts/e7/sujets.js
})(typeof window !== 'undefined' ? window : globalThis);
```

- Chargées par `BM.open(main, r, ['sujets'], dessiner)` ou `BM.load(mod, noms)`. Charge ce qu'il faut, pas tout : un gros sujet a son fichier.
- 200 Ko au plus par fichier. Texte simple, mis en forme par `BM.fmt`, jamais de HTML.

## Style et texte

- Tout sélecteur de ta feuille commence par `.bx-e5`, `.bx-e6` ou `.bx-e7` (classe posée par `BM.page`). La classe nue `.bx` appartient au kit : ne l'emploie pas.
- Couleurs par les jetons (`--ink`, `--ink2`, `--mute`, `--line`, `--card`, `--dom`, `--signal`, `--down`…) : clair et sombre marchent sans autre règle.
- Texte courant en 15 px au moins, zones de saisie en 16 px, cibles de 44 px, focus visible, rien par la couleur seule, aucun débordement à 390 px.
- Pas de dépendance, pas de build, pas de fichier externe. Le site doit aussi s'ouvrir en `file://`.
- Tutoiement, phrases courtes, chaque mot technique expliqué ou relié à un cours. Aucun sujet officiel recopié ou adapté.
- Durées, coefficients et pénalités : ceux de `SISR.md` (a). Écrire « session 2026 » à côté de chaque pénalité.

## Tester

1. `node --check` sur chaque fichier `.js`.
2. Chromium : `/home/matteo/outils/layout-shift/node_modules/playwright-core`. Un seul à la fois sur la machine (`pgrep chrome-headless`, sans `-f`), fermé dans un `finally`.
   Ouvre `file://<dossier>/index.html`, puis `page.evaluate(() => { const S = Uptime.store; S.P.onboarded = true; S.P.name = 'Test'; S.save(true); })`, puis change `location.hash`.
3. À vérifier : 0 erreur JavaScript sur `#bts` et toutes tes sous-pages ; captures claires, sombres et à 390 px relues ; saisie, rechargement, export,
   effacement ; aucune saisie dans `Uptime.store.exportJSON()`, qui contient tout ce qui part au serveur ; aperçu avant impression.

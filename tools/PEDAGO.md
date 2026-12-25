# Passe pédagogique d'un cours : ne jamais interroger sur ce qui n'a pas été appris

Retour des apprenants : dans certains cours, une question arrive alors que la notion n'a pas encore été expliquée, ou
trop vite. Tu reprends UN cours existant, donné dans ta tâche, pour que chaque notion soit apprise avant d'être
demandée, en restant interactif et agréable. On enrichit, on ne réécrit pas : le récit, les missions et le ton restent.

## À lire d'abord
`STANDARD.md` (types d'écrans : `say`, `quiz`, `game`, `explore`, `mission`, `recap` ; mini-jeux du `kit/`), puis ton
cours en entier, dans l'ordre où un débutant le suit. Mets-toi à sa place : il ne connaît que ce que le cours et les
cours précédents du parcours lui ont montré (ordre dans `catalog.js`).

## Ce que tu dois contrôler, écran par écran
1. **Chaque quiz normal** (sans `try: true`) : la notion testée ET chaque terme, sigle ou commande de la question et des
   propositions ont-ils été expliqués AVANT, dans ce chapitre ou un chapitre précédent ? « Mentionné en passant » ne
   suffit pas : il faut que l'apprenant ait pu comprendre de quoi il s'agit et pourquoi.
2. **Chaque quiz d'intuition** (`try: true`) : il est posé exprès avant l'explication. Il doit pouvoir se raisonner avec le
   bon sens et ce qui a déjà été vu (pas de vocabulaire inconnu dans l'énoncé), et l'écran qui suit doit enseigner la
   notion pour de bon. Sinon, corrige.
3. **Chaque mini-jeu et chaque exploration de console** : la consigne s'appuie-t-elle sur des notions déjà vues ?
4. **Chaque mission** : chaque commande ou geste de la solution a-t-il été montré dans un chapitre précédent, ou est-il
   donné dans le brief ou les indices ? Une mission peut demander de combiner, pas de deviner une syntaxe jamais vue.
5. **Renvois entre cours** : le parcours a été réordonné. Le cours ne doit jamais renvoyer à un cours placé APRÈS lui
   dans `catalog.js` comme si l'apprenant l'avait déjà suivi (« tu l'as vu dans le cours X ») : pointe vers un cours
   déjà suivi qui enseigne la notion, ou explique-la ici. Annoncer un cours à venir (« tu y reviendras dans X ») reste permis.
6. **Sigles et jargon** : développés à leur première apparition. **Progressivité** : pas deux notions nouvelles dans le
   même écran, un exemple concret de l'univers Aurora avant la règle générale.

## Comment corriger (dans cet ordre de préférence)
- **Ajouter juste avant un moment d'apprentissage court et interactif** : un mini-jeu ou un widget du `kit/` ou propre au
  cours (manipuler, trier, relier, faire varier un curseur, lire une sortie réelle et y trouver l'information), une
  exploration de console, un petit exercice au terminal, un schéma SVG parlant. C'est la forme à privilégier.
- **Sinon un écran `say` court** : une idée, 90 mots au plus, un exemple d'abord, une image mentale ou une analogie du
  quotidien quand elle est juste. Jamais plus de 3 `say` d'affilée : alterne avec de l'action.
- **Ou déplacer le quiz** après l'écran qui explique, **ou le transformer** en quiz d'intuition si la question s'y prête
  (l'explication qui suit doit alors enseigner).
- **Enrichir l'explication du quiz** (champ affiché après la réponse) quand elle est trop sèche : pourquoi la bonne
  réponse est juste, pourquoi chaque autre est un piège réel, sans désigner une proposition par sa position.
Ne rallonge pas pour rallonger : un chapitre doit rester jouable d'une traite. Vise le plaisir d'apprendre : de l'action,
des exemples vécus, un peu d'humour quand il sert, jamais de mur de texte.

## Règles absolues
- Écris UNIQUEMENT dans `courses/<id>/` du dossier indiqué dans ta tâche. Aucune opération git qui modifie l'état.
- Ne change aucun identifiant (cours, chapitres, missions, succès) et ne touche pas aux cartes de révision existantes :
  leur identifiant est `cours:chapitre:index`, donc n'en supprime et n'en réordonne aucune (ajoute à la fin si besoin).
- Tu peux insérer et déplacer des écrans dans un chapitre. Ne supprime pas de quiz ; garde les règles des quiz de
  `tools/CREATION.md` (exigence 5) et le « Piège connu » de `tools/POLISH.md`.
- Exactitude technique : ce que tu ajoutes doit être vrai en 2026. Dans le doute, vérifie ou reste général.
- Aucun fichier de plus de 200 Ko (découpe en `<nom>-<partie>.js` et donne la liste `files` dans ta réponse).

## Validation
- `sh tools/level.sh <id>` affiche toujours `OK :` puis `NIVEAU OSPF OK : <id>` (les cours `ospf` et `entra`, à l'ancien
  format, ne passent pas ce script : vérifie à la main que le cours se charge et que les solutions passent).
- Chromium sans écran (module `/home/matteo/outils/layout-shift/node_modules/playwright-core`, page
  `file://<dossier>/index.html#p-<id>-<chapitre>` avec `waitUntil: 'domcontentloaded'` et
  `page.addInitScript(() => { localStorage.setItem('uptime-v2', JSON.stringify({ v: 2, onboarded: true, name: 'Test' })); localStorage.setItem('uptime-dev', '1'); })`) :
  joue chaque écran que tu as ajouté ou modifié (clique, réponds, manipule le mini-jeu jusqu'à sa réussite), en clair et
  en sombre, regarde les captures, corrige ce qui déborde ou se lit mal ; aucune erreur JavaScript.
  Attention : `addInitScript` réécrit `uptime-v2` à chaque chargement, donc efface la progression à chaque F5. Pour
  tester un rechargement (état d'une mission restauré), écris le profil une seule fois par `page.evaluate`, puis recharge.
- **Joue TOUS les mini-jeux et quiz du cours jusqu'à leur réussite**, pas seulement ceux que tu as touchés (écris un
  script qui parcourt chaque chapitre). Un jeu impossible à réussir est un bogue bloquant à corriger. Cas déjà rencontré :
  l'application applique une typographie française aux textes affichés (espace insécable avant « : », « ; », « ? »,
  « ! »), si bien qu'une vérification qui compare le TEXTE affiché à la bonne réponse échoue toujours : compare un
  index ou un identifiant, jamais un libellé.
  Scripts et captures dans `/tmp`, jamais dans le dépôt.

## Réponse finale (≤ 15 lignes)
- Les deux dernières lignes de `sh tools/level.sh <id>`.
- Le bilan chiffré : quiz contrôlés, quiz qui interrogeaient avant d'avoir appris, missions dont une commande n'avait
  jamais été montrée, et ce que tu as fait pour chacun (écrans interactifs ajoutés, `say` ajoutés, quiz déplacés ou
  passés en intuition, explications enrichies).
- Les 5 corrections les plus importantes, une ligne chacune (chapitre, notion, forme choisie).
- Ce que tu as vu dans le navigateur, et ce qui reste imparfait ou incertain, honnêtement.

# Brief de création d'un cours Uptime

Tu crées UN cours complet du parcours Uptime (app web statique, français, apprenant = futur responsable d'infrastructure chez Aurora).
Projet : `/Users/quentin.magnan/Desktop/Uptime`. Ton cours (id, titre, sous-titre, domaine, phase) t'est donné dans ta tâche ; il est déjà déclaré dans `catalog.js` en `status: 'soon'`.

## Règles absolues
- Écris UNIQUEMENT dans `courses/<id>/` (les 7 fichiers : course.css, sim.js, console.js, engine.js, labs.js, games.js, story.js). Ne modifie JAMAIS `catalog.js`, `app/`, `kit/`, `STANDARD.md`, `tools/` ni un autre cours : d'autres agents travaillent en parallèle, l'orchestrateur activera le cours dans le catalogue.
- `STANDARD.md` fait foi : lis-le en entier avant de commencer. Toute sa checklist « Definition of Done » (34 points) doit être respectée, seuils chiffrés compris.
- Étudie au moins deux cours de référence proches de ton sujet avant d'écrire (`courses/pki`, `ngfw`, `linux`, `ransomware`, `itil`, `aws1`, `entra` pour l'identité). Reprends leurs patterns d'API, pas leur contenu.
- Le contenu doit être original, techniquement exact en 2026, profond (niveau des cours de référence, pas un résumé), en français soigné, dans l'univers Aurora (personnages, machines, domaines cohérents, voir STANDARD.md §3.1).
- Simulateur réel : terminal et/ou console web partagent l'état `L` ; les objectifs de mission vérifient l'état final, pas la frappe.
- Si le cours a une console web : console.js ≥ 95 Ko (vraie console multi-vues, formulaires, tableaux, comme `courses/ngfw/console.js` ou `courses/aws1/console.js`) et course.css ≥ 25 Ko. Si le cours a un terminal : un interpréteur riche (dizaines de commandes réelles avec options, erreurs authentiques, complétion), comme `courses/linux/sim.js` ou `courses/pki/engine.js`.
- Interdit : générer des centaines de lignes de données (journaux, listes d'utilisateurs) pour atteindre la taille. `tools/check.sh` refuse > 250 lignes de tableaux bruts par fichier ; génère les jeux de données par code (boucle + graine déterministe) si besoin.
- Ne gonfle pas artificiellement la taille (pas de commentaires de remplissage, pas de duplication) : le volume doit venir de la richesse du simulateur et du contenu.

## Méthode conseillée
1. Plan : 12 chapitres (Prologue → Chapitre 1..10 → Finale), 8 missions de difficulté croissante, 4-5 mini-jeux propres, le modèle de simulation.
2. sim.js + engine.js (+ console.js) d'abord, puis labs.js avec solutions, puis story.js et games.js, puis course.css.
3. Valide en boucle jusqu'au vert :
   `/Users/quentin.magnan/Desktop/Uptime/tools/check.sh <id>`
   (syntaxe + chargement + seuils + exécution des 8 solutions + snapshot/restore). Corrige chaque erreur ; ne contourne jamais un test.
4. Relis toi-même la DoD point par point (les points éditoriaux 32-34 et la règle d'or `try: true` ne sont pas testés automatiquement).

## Réponse finale (courte, ≤ 15 lignes)
- Ligne de sortie de `tools/check.sh <id>` (doit commencer par `OK :`).
- Points de la DoD non respectés ou incertains (honnêtement).
- Liste des 8 missions et des mini-jeux propres, une ligne chacun.

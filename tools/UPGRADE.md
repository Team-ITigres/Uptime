# Mise à niveau « OSPF » d'un cours existant

Le cours `courses/ospf` est l'étalon d'exigence du parcours : l'apprenant y **tape lui-même toute la configuration** au terminal (184 lignes de commandes réelles, 31 commandes distinctes sur 8 missions), chaque mission se vérifie par l'état réel du réseau simulé, et le cours compte 22 quiz. Ton cours est bon sur le récit et la console, mais trop de missions se résolvent en cliquant : la pratique au terminal est insuffisante.

Règles : lis `tools/BRIEF.md` (règles absolues inchangées : n'écris que dans `courses/<id>/`). Étudie `courses/ospf/labs.js` (solutions terminal) et `courses/linux/labs.js`. GARDE le récit, la console, les mini-jeux et la structure en 12 chapitres : on enrichit, on ne réécrit pas.

À faire :
1. **Missions au terminal** : au moins 4 des 8 missions doivent être réalisables ENTIÈREMENT au terminal, avec un champ `solution` (script de commandes réelles, une par ligne) dont la relecture via `ENGINE.exec` — sans appeler `solve` — fait passer tous les objectifs à vrai. La console reste une alternative (elle partage l'état `L`). Enrichis l'interpréteur (`engine.js`/`sim.js`) avec les commandes nécessaires, sorties fidèles et erreurs authentiques.
2. **Volume de pratique** : sur l'ensemble des `solution`, au moins 80 lignes de commandes et au moins 20 commandes distinctes (les deux premiers mots comptent), comme un administrateur le ferait réellement.
2 bis. **Vraies commandes uniquement** : les solutions doivent utiliser les commandes réelles de l'outil (IOS, bash, PowerShell, cmdlets Microsoft existantes, CLI officielles…), avec leur vraie syntaxe. Interdit d'inventer des cmdlets « Aurora* » ou des commandes qui n'existent pas pour cocher les objectifs : `tools/level.sh` refuse plus de 30 % de lignes « Aurora* ». Une seule CLI d'outil maison crédible (ex. pour une console SaaS) est tolérée, avec parcimonie.
3. **Objectifs** : au moins 40 objectifs cumulés sur les 8 missions, chacun vérifié par l'état réel (pas par la frappe).
4. **Quiz** : au moins 18 quiz (dont au moins 2 `try: true` placés avant l'explication), chacun avec une explication qui dit pourquoi la bonne réponse est juste ET pourquoi les autres sont des pièges réels. Insère-les dans les chapitres existants, sans casser le rythme (jamais plus de 3 `say` consécutifs).
5. Mets à jour les indices (`hints`) et les scènes `mission` si les missions évoluent.

Validation : ne rends PAS la main tant que `/Users/quentin.magnan/Desktop/Uptime/tools/level.sh <id>` n'affiche pas `OK :` puis `NIVEAU OSPF OK`. Réponse finale courte : la sortie de `tools/level.sh <id>` et les missions désormais faisables au terminal.

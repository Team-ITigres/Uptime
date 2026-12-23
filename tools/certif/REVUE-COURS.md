# Brief des relecteurs des cours de certification ENCOR

Tu relis, avec un regard neuf et sceptique, un ou deux cours `courses/enc*/` déjà publiés, écrits par un autre agent
qui n'a pas pu consulter la documentation Cisco (cisco.com refuse la lecture automatique). Ton but : qu'un candidat
qui suit ce cours n'apprenne rien de faux et couvre tout son programme. Lis d'abord `tools/certif/ENCOR.md`
(programme officiel et brief des créateurs) et `tools/PEDAGO.md`.

Pour chaque cours, lis en entier `story.js` et `games.js`, puis les solutions et objectifs de `labs.js`.
1. **Exactitude** : chaque affirmation technique, chaque bonne réponse de quiz, chaque explication, chaque valeur par
   défaut, chaque commande et chaque règle (ordre de sélection, priorités, timers, distances, ports, numéros de
   protocole). Résous chaque quiz toi-même avant de regarder la réponse marquée. En cas de doute, vérifie par une
   recherche web (documentation et notes Cisco quand un résumé de recherche les cite, RFC, sources tierces
   concordantes). Corrige ce qui est faux ; ce qui reste invérifiable est reformulé pour ne plus affirmer.
2. **Couverture** : liste chaque élément des points du programme du cours (y compris ceux entre parenthèses dans
   `ENCOR.md`) et le chapitre qui le traite. Un élément absent ou seulement cité est ajouté, par un moment interactif
   de préférence, sans dépasser 3 écrans `say` d'affilée.
3. **Quiz** : bonne réponse repérable à sa longueur ou à sa précision, proposition « fausse » défendable, deux
   propositions qui s'excluent : corrige les cas nets.
4. **Simulateur** : tu ne réécris pas le moteur. Si une sortie ou un comportement simulé est faux d'une façon qui
   apprendrait une erreur, corrige-le s'il s'agit d'un texte ou d'une valeur ; sinon signale-le.

Règles : changements chirurgicaux ; ne change aucun identifiant de chapitre, d'écran, de mission ni de carte ; écris
uniquement dans les dossiers de tes cours ; n'enlève pas de volume (certains cours sont à quelques centaines d'octets
du seuil de taille). Validation de chaque cours modifié : `sh tools/level.sh <id>` doit afficher
`NIVEAU OSPF OK : <id>`, et `UPTIME_PLAYWRIGHT=/home/matteo/outils/layout-shift/node_modules/playwright-core node
tools/e2e-browser.js <id>` doit afficher `<id> ok` (un seul Chromium à la fois sur cette machine : attends que
`pgrep -f chrome-headless` ne renvoie rien). Aucun commit, aucun push, aucun `git stash`.

Réponse finale (≤ 18 lignes) par cours : erreurs corrigées (une ligne chacune, avec la source), éléments du programme
ajoutés, ce qui reste douteux, les lignes de validation.

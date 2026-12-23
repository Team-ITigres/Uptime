# Brief des agents qui remplissent la banque de questions ENCOR

Tu complètes un ou deux fichiers `certif/encor/q-<xdom>.js` (ceux que ta tâche nomme, aucun autre fichier du dépôt).
Lis en entier `tools/certif/EXAMEN.md` (format et règles d'écriture), `tools/certif/ENCOR.md` (programme officiel) et
les questions déjà présentes dans ton fichier. Lis aussi les `story.js` des cours Uptime de ton domaine (colonne
« id » du découpage dans `ENCOR.md`, dossier `courses/<id>/`) : une question doit pouvoir être résolue par quelqu'un
qui a suivi ces cours, et son champ `see` renvoie vers le bon cours.

- Garde les questions existantes et leurs identifiants ; continue la numérotation.
- Répartis les questions sur TOUS les points du programme de ton domaine, à peu près selon leur importance ; aucun
  point sans au moins 3 questions. Donne dans ta réponse le nombre de questions par point.
- Niveau CCNP : scénarios, sorties `show` ou configurations à interpréter, choix de la commande, recherche de la cause
  d'une panne. Peu de questions de pure définition. Environ une question sur six à plusieurs bonnes réponses.
- Exactitude avant tout (IOS XE 17.x) : en cas de doute, vérifie par une recherche web ou n'écris pas la question.
  Une question dont la bonne réponse est discutable est pire qu'une question absente.
- Questions originales uniquement : rien de copié ni de paraphrasé d'un examen réel, d'un recueil ou d'un site de
  « dumps ».
- Français ; termes Cisco, commandes et mots-clés du programme en anglais.
- Validation : `node tools/certif/check-exam.js certif/encor/q-<xdom>.js` doit afficher `EXAMEN OK`.
- Aucun commit, aucun push, aucun `git stash`. Pas de Chromium.
- Réponse finale (≤ 12 lignes) : la ligne `EXAMEN OK`, le nombre de questions par point du programme, les questions
  dont tu n'es pas sûr (identifiants).

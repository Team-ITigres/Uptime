# Brief des agents qui remplissent une banque de questions (ENCOR, ENARSI)

Tu complètes un ou deux fichiers `certif/<certif>/q-<xdom>.js` (ceux que ta tâche nomme, aucun autre fichier du dépôt ;
crée le fichier s'il n'existe pas). `<certif>` vaut `encor` ou `enarsi` ; `<PROGRAMME>` désigne `tools/certif/ENCOR.md` ou
`tools/certif/ENARSI.md`. Lis en entier `tools/certif/EXAMEN.md` (format et règles d'écriture), `<PROGRAMME>` (programme officiel) et
les questions déjà présentes dans ton fichier (fichier neuf : lis plutôt un fichier de `certif/encor/`). Lis aussi les `story.js`
des cours Uptime de ton domaine (colonne « id » du découpage dans `<PROGRAMME>`, dossier `courses/<id>/`) : une question doit pouvoir être résolue par quelqu'un
qui a suivi ces cours, et son champ `see` renvoie vers le bon cours.

- Nombre de questions visé pour ENARSI : `route` 70, `vpn` 40, `sec` 40, `serv` 50 (200 en tout, questions existantes comprises).
  Ces cibles remplacent celles d'`ENARSI.md`. ENCOR : la banque est complète (300) ; n'y ajoute que ce que ta tâche demande.
- Garde les questions existantes et leurs identifiants ; continue la numérotation.
- Répartis les questions sur TOUS les points du programme de ton domaine, à peu près selon leur importance ; aucun
  point sans au moins 3 questions (2 suffisent pour ENARSI `route`, qui compte 23 points et sous-points). Donne dans ta réponse le nombre de questions par point.
- Niveau CCNP : scénarios, sorties `show` ou configurations à interpréter, choix de la commande, recherche de la cause
  d'une panne. Peu de questions de pure définition. Environ une question sur six à plusieurs bonnes réponses.
- Exactitude avant tout (IOS XE 17.x) : en cas de doute, vérifie par une recherche web ou n'écris pas la question.
  Une question dont la bonne réponse est discutable est pire qu'une question absente.
- Questions originales uniquement : rien de copié ni de paraphrasé d'un examen réel, d'un recueil ou d'un site de
  « dumps ».
- Français ; termes Cisco, commandes et mots-clés du programme en anglais.
- Chaque proposition, juste ou fausse, a son explication (`why`).
- Validation : `node tools/certif/check-exam.js certif/<certif>/q-<xdom>.js` doit afficher `EXAMEN OK`.
- Ne touche pas à `app/exam.js` : l'orchestrateur y déclare ton fichier (`BANKS`) à la publication.
- Aucun commit, aucun push, aucun `git stash`. Pas de Chromium.
- Réponse finale (≤ 12 lignes) : la ligne `EXAMEN OK`, le nombre de questions par point du programme, les questions
  dont tu n'es pas sûr (identifiants).

## CISSP
Même brief, avec `<certif>` = `cissp` et `<PROGRAMME>` = `tools/certif/CISSP.md`. Cibles et règles propres : `tools/certif/EXAMEN.md`, section « CISSP ». Surveiller le biais de longueur : sur les questions à réponse unique, la bonne réponse est strictement la plus longue dans 25 % des cas environ, et strictement la plus courte dans 25 % environ ; donner les chiffres dans la réponse finale.

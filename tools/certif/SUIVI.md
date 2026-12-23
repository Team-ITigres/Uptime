# Suivi du chantier certification (à lire par l'orchestrateur à chaque reprise)

Ce fichier suffit pour reprendre le travail sans aucun historique de conversation. Il est tenu à jour à chaque étape.

## Mission (consigne de Matteo, 23/12/2026)
1. Finir entièrement la certification CCNP Enterprise ENCOR 350-401 : les 14 cours de `tools/certif/ENCOR.md`, puis
   l'examen blanc dans l'application.
2. Ensuite seulement : un nouveau parcours BTS SIO option SISR (partie informatique, selon le référentiel du diplôme),
   section à part dans l'interface. **Quatre questions sont posées à Matteo et restent sans réponse** (périmètre des
   blocs, niveau débutant avec nouveaux cours, préparation des épreuves E4/E5/E6, XP commune ou séparée) : ne pas
   commencer le BTS sans ses réponses ; préparer seulement le plan (lecture du référentiel officiel) et le lui présenter.
3. Travailler jusqu'à la limite d'usage, s'arrêter, reprendre au reset, et ainsi de suite.

## Règles
- Répondre en français, concis. Dépôt : `/home/matteo/.t3/projects/uptime-main`, branche `main`, push sur `origin`
  au fur et à mesure. Jamais de `Co-Authored-By` ni de mention « Generated with Claude Code ». Jamais de `git stash`.
  Ne pas toucher à l'autre dossier `/home/matteo/.t3/projects/uptime` (autre branche, autre session).
- Sous-agents : `delegate_task`, `target: {providerInstanceId: "claudeAgent", model: "claude-opus-5-6", options: {effort: "medium"}}`.
  Jamais Fable. Un agent par cours, brief = celui de la section « Brief des agents créateurs » de `ENCOR.md`
  (voir le modèle ci-dessous).
- Machine faible et partagée (8 threads, 6 Go) : 3 agents au départ, en ajouter un tant que `uptime` reste sous ~12 de
  charge et que `free -m` montre plus de 2 Go disponibles ; 5 ou 6 au maximum. Un seul Chromium à la fois.
- Limite d'usage : un agent qui échoue avec « rate limit … resets HH:MM » ou « timed out while starting up » ne doit
  pas être relancé en boucle. Noter l'état ici et s'arrêter : la tâche planifiée relancera.
- Aucun compte rendu Discord pour Uptime. Aucun secret dans le dépôt ni dans le vault Obsidian.

## Procédure pour chaque cours
1. Lancer l'agent (modèle de brief ci-dessous). S'il existe déjà des fichiers dans `courses/<id>/`, l'agent les
   reprend (c'est dans `tools/CREATION.md`).
2. Au retour : `bash tools/certif/accept.sh <id> "<id> : cours de certification ENCOR (<points du programme>)"`
   (ajouter la liste `files` en 3ᵉ argument si l'agent a créé des fichiers de parties). Doit finir par `PUBLIÉ …`.
   En cas de `KO`, renvoyer l'erreur exacte à un agent pour correction, ne jamais contourner un test.
3. Cocher le cours ci-dessous, commiter ce fichier, lancer le suivant.

Modèle de brief : « Dépôt : /home/matteo/.t3/projects/uptime-main (branche main). Réponds en français. Machine peu
puissante et partagée : un seul Chromium à la fois, ferme-le toujours, pas de tests lancés en parallèle. Crée le cours
de certification `<id>` (« <titre> », programme ENCOR <points détaillés>) dans `courses/<id>/`. Lis en entier
`tools/certif/ENCOR.md` (programme, découpage, « Brief des agents créateurs »), puis `tools/CREATION.md` et tout ce
qu'il demande de lire, et `tools/PEDAGO.md`. Le cours est déjà déclaré dans `catalog.js` (status 'soon', 7 fichiers
standard) : n'y touche pas ; si tu as besoin de fichiers de parties supplémentaires, donne la liste `files` exacte dans
ta réponse finale. Écris uniquement dans `courses/<id>/`. Aucun commit, aucun push, aucun `git stash`. Chromium :
`/home/matteo/outils/layout-shift/node_modules/playwright-core`. Réponse finale au format de `tools/CREATION.md`
(≤ 15 lignes) plus les points incertains. »

## État des cours (source de vérité : `catalog.js`, un cours publié y est en `status: 'ready'`)
- [ ] `encdesign` (1.1)
- [ ] `encl2` (3.1) — agent lancé le 23/12
- [ ] `encigp` (3.2.a, 3.2.b) — agent lancé le 23/12
- [ ] `encbgp` (3.2.c, 3.2.d) — agent lancé le 23/12
- [ ] `encsvc` (3.3.a à 3.3.c) — agent lancé le 23/12
- [ ] `encmcast` (3.3.d) — agent lancé le 23/12
- [ ] `encvirt` (2.1, 2.2)
- [ ] `encsda` (1.3, 2.3)
- [ ] `encsdwan` (1.2)
- [ ] `encqos` (1.4)
- [ ] `encassur` (4.1 à 4.4)
- [ ] `encaaa` (5.1, 5.2)
- [ ] `encsec` (5.3, 5.4)
- [ ] `encprog` (4.5, 4.6, 6.1 à 6.7)

## Ensuite
- [ ] Examen blanc ENCOR dans l'application (emplacement prévu dans `app/views/certs.js`) : banque de questions
      originales par domaine (au moins 40 par domaine, en français, termes Cisco en anglais, explication de chaque
      proposition), tirage pondéré 15/10/30/10/20/15, chronomètre de 120 minutes, bilan par domaine avec renvoi vers
      les cours. Un agent pour l'application, des agents pour la banque de questions (fichier de données à part).
- [ ] Relecture croisée : un agent vérifie que chaque point du programme de `ENCOR.md` est couvert par un cours.
- [ ] Mettre à jour la note Obsidian `/home/matteo/brain/Projets/Projet - Uptime.md` puis resynchroniser (commande dans
      `/home/matteo/brain/CLAUDE.md`).
- [ ] Plan du parcours BTS SIO SISR (voir « Mission », point 2).

## Fait
- 23/12 : catalogue (`tracks`, 14 cours), plan et brief (`8a16ea3`) ; section « Certifications » de l'application (`7baf252`).
- À trancher par Matteo : les cours de certification donnent de l'XP et des succès communs avec le parcours principal.

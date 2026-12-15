# Plan d'orchestration (Claude = orchestrateur/relecteur uniquement)
Création déléguée via delegate_task : alterner codex gpt-6.2-sol (choix de l'utilisateur ; terra low abandonne en 30 s, astra jugé trop gourmand par l'utilisateur — ne pas changer de modèle sans lui demander) (reasoningEffort low) et antigravity gemini-4-neon (thought_level low ; choix de l'utilisateur, ne pas changer sans lui demander) ; monter d'un cran (medium) seulement après un refus en relecture. Tâche = "Lis tools/BRIEF.md puis STANDARD.md" + id/titre/sous-titre/dom/phase + contenu + simulateur attendu.
Relecture Claude : tools/check.sh <id> + tailles par fichier + échantillon story/console ; si OK, activer dans catalog.js (status ready + files 7 fichiers). Claude seul modifie catalog.js.

## Acceptés
powershell, ad, incident, backup, nac

## Partiels GPT (quota OpenAI épuisé à ~12h, reset 15h59) — à reprendre sur GPT-6.2 Sol low à 16h05 en lisant l'existant : email, zerotrust, supervision

## Partiels (quota épuisé le 15/12 ~10h50) — à reprendre sur Gemini à 15h20 en lisant l'existant
vuln (sim.js, console.js), edr (sim.js, engine.js), siem (rien)

## Restants (status 'soon' dans catalog.js)
cloud101, aws2, azure, terraform, containers, cloudnet, ipv6, virtu, storage, intune, pam, compliance, budget, project, bcp, lead, wifi, vxlan, l2, netsvc, qos

## Boucle d'orchestration (à appliquer sans demander à l'utilisateur)
1. Retour d'un créateur → Claude lance `tools/check.sh <id>`, regarde les tailles par fichier, échantillonne story.js (exposés, quiz) et le simulateur (console/terminal réels, pas de données en masse).
2. Accepté → activer dans catalog.js, mettre à jour ce fichier, lancer le cours suivant pour garder 3 créations GPT + 3 Gemini en vol.
3. Refusé ou inachevé → relancer le MÊME modèle avec un correctif précis : ce qui est bon et doit rester, la liste numérotée des écarts constatés (fichier, mesure, attendu), les fichiers de référence à imiter, et l'obligation de finir sur `OK :` de check.sh. (Modèle : la reprise du cours `ad`.)
4. Deuxième échec du même cours → monter l'effort d'un cran (low → medium), même modèle. Changer de MODÈLE uniquement avec l'accord de l'utilisateur.
5. N'informer l'utilisateur qu'en bref (accepté / renvoyé et pourquoi) ; ne lui poser de questions que pour un changement de modèle ou un blocage réel (quota).

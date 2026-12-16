# Plan d'orchestration (Claude = orchestrateur/relecteur uniquement)
Création déléguée via delegate_task : alterner codex gpt-6.2-sol (choix de l'utilisateur ; terra low abandonne en 30 s, astra jugé trop gourmand par l'utilisateur — ne pas changer de modèle sans lui demander) (reasoningEffort low) et antigravity gemini-4-neon (thought_level low ; choix de l'utilisateur, ne pas changer sans lui demander) ; monter d'un cran (medium) seulement après un refus en relecture. Tâche = "Lis tools/BRIEF.md puis STANDARD.md" + id/titre/sous-titre/dom/phase + contenu + simulateur attendu.
Relecture Claude : tools/check.sh <id> + tailles par fichier + échantillon story/console ; si OK, activer dans catalog.js (status ready + files 7 fichiers). Claude seul modifie catalog.js.

## Acceptés
powershell, ad, incident, backup, nac, edr, vuln, siem, zerotrust, supervision (terminal moyen : à juger en relecture finale), cloud101, email

## Mise à niveau OSPF (tools/UPGRADE.md + tools/level.sh) — TERMINÉ 16/12 : 12/12 au niveau OSPF (cloud101 ACCEPTÉ : aws ce/budgets/compute-optimizer/s3api, az consumption/advisor/policy/rest, alias cloud 7 % ; à polir : « az reservations list » → « az reservations reservation-order list » ; zerotrust ACCEPTÉ 16/12 : resolvectl, nft, ip, cryptsetup, openssl, Microsoft Graph, ztna 11 % ; supervision ACCEPTÉ 16/12 : centreon CLAPI, net-snmp, plugins Nagios, promtool, nfdump, monctl 6 % ; cloud101 passé sur GPT : « finis les cours avec gpt »)
## File d'attente mise à niveau : vide


## Restants (status 'soon') — NE PAS LANCER : consigne utilisateur 15/12 19h40, finir seulement les cours en cours
aws2, azure, terraform, containers, cloudnet, ipv6, virtu, storage, intune, pam, compliance, budget, project, bcp, lead, wifi, vxlan, l2, netsvc, qos

## Boucle d'orchestration (à appliquer sans demander à l'utilisateur)
1. Retour d'un créateur → Claude lance `tools/check.sh <id>`, regarde les tailles par fichier, échantillonne story.js (exposés, quiz) et le simulateur (console/terminal réels, pas de données en masse).
2. Accepté → activer dans catalog.js, mettre à jour ce fichier, NE PAS lancer de nouveau cours (consigne utilisateur du 15/12).
3. Refusé ou inachevé → relancer le MÊME modèle avec un correctif précis : ce qui est bon et doit rester, la liste numérotée des écarts constatés (fichier, mesure, attendu), les fichiers de référence à imiter, et l'obligation de finir sur `OK :` de check.sh. (Modèle : la reprise du cours `ad`.)
4. Deuxième échec du même cours → monter l'effort d'un cran (low → medium), même modèle. Changer de MODÈLE uniquement avec l'accord de l'utilisateur.
5. N'informer l'utilisateur qu'en bref (accepté / renvoyé et pourquoi) ; ne lui poser de questions que pour un changement de modèle ou un blocage réel (quota).

## Relecture finale (demande utilisateur 15/12) — à faire quand tous les cours en cours sont terminés
Claude Opus 5.5 lui-même (pas de délégation) relit chaque nouveau cours accepté (powershell, ad, incident, backup, nac, edr, vuln, siem, zerotrust, email, supervision, cloud101) en le comparant au cours de référence `courses/ospf` (niveau d'exigence visé par l'utilisateur) : profondeur des exposés, justesse technique, réalisme du terminal/simulateur, qualité des explications de quiz, missions vérifiées par l'état. Pour chaque cours : verdict au niveau / pas au niveau + écarts précis ; les cours pas au niveau sont renvoyés à leur créateur avec un correctif précis (boucle d'orchestration).

## Niveau OSPF atteint (tools/level.sh)
powershell
backup (vaultctl ~25 %)
email (2e passe : nsupdate, rndc, postfix, Exchange Online)
incident (CLI ir 20 %)
edr (2e passe : vraies commandes, edrctl 27 %)
ad (27 % de Set-AuroraControl, sous le plafond)
siem (CLI siem dominante mais 18 vraies requêtes KQL ; collecteur en vraies commandes)
nac (26 lignes `lab` sur 107, sous le plafond)
vuln (finition : `unattended-upgrades --enable` → vraie commande `dpkg-reconfigure -plow unattended-upgrades`)

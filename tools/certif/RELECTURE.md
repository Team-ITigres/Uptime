# Brief des relecteurs de la banque de questions (ENCOR, ENARSI)

Tu relis, avec un regard neuf et sceptique, un ou plusieurs fichiers `certif/<certif>/q-<xdom>.js` (`encor` ou `enarsi`) écrits par un
autre agent. Lis d'abord `tools/certif/EXAMEN.md` (format, règles) et le programme officiel de la certification
(`tools/certif/ENCOR.md` ou `tools/certif/ENARSI.md`).
Ton but : qu'aucune question ne puisse apprendre quelque chose de faux à un candidat au CCNP.

Pour CHAQUE question, sans te fier à la réponse marquée `ok` : résous-la toi-même, puis compare.
- La réponse marquée est-elle la seule juste (ou exactement les bonnes, pour une question à plusieurs réponses) ?
  Une proposition « fausse » est-elle en réalité défendable ?
- L'énoncé, la sortie ou la configuration affichée sont-ils cohérents et réalistes pour IOS XE 17.x ?
- Chaque explication (`why`) est-elle exacte ?
- La question relève-t-elle bien du point du programme indiqué (`pt`) et du cours indiqué (`see`) ?
- La question est-elle originale ? Aucune reprise d'un examen réel, d'un recueil ou d'un site de « dumps ».
- En cas de doute sur un fait, vérifie par une recherche web (documentation Cisco, RFC). Si le doute persiste,
  la question est réécrite pour ne plus dépendre du point douteux, ou supprimée.
- Repère aussi les indices involontaires : bonne réponse nettement plus longue ou plus précise que les autres,
  deux propositions qui s'excluent, formulations absolues.

Corrige directement dans le fichier (garde les identifiants ; une question supprimée n'est pas remplacée par un numéro
réutilisé). Ne touche à aucun autre fichier. `node tools/certif/check-exam.js <fichier>` doit rester `EXAMEN OK`.
Aucun commit, aucun push, aucun `git stash`. Pas de Chromium.

Réponse finale (≤ 15 lignes) : nombre de questions relues, corrigées (avec les identifiants et, en quelques mots, la
faute), supprimées, et celles qui restent douteuses malgré la vérification.

## CISSP
Même brief pour `certif/cissp/q-<xdom>.js` : programme dans `tools/certif/CISSP.md`, sources NIST, ISC2, RFC, OWASP, CISA à la place de Cisco, pas de contrainte IOS XE. En plus : mesurer le biais de longueur (bonne réponse la plus longue, la plus courte : 25 % environ chacune) et lister les puces du programme sans question.

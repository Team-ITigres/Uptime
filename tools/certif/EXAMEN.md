# Banque de questions de l'examen blanc ENCOR

Ce document fixe le format des fichiers `certif/encor/q-<xdom>.js` et les règles d'écriture des questions.
Le programme officiel, ses points et ses poids sont dans `tools/certif/ENCOR.md` : le lire d'abord.
Exemples à imiter : les questions déjà présentes dans les six fichiers.

## Fichiers

| Fichier | Tableau rempli | Domaine | Poids |
|---|---|---|---|
| `certif/encor/q-arch.js` | `UPTIME_EXAM.encor.arch` | 1.0 Architecture | 15 % |
| `certif/encor/q-virt.js` | `UPTIME_EXAM.encor.virt` | 2.0 Virtualization | 10 % |
| `certif/encor/q-infra.js` | `UPTIME_EXAM.encor.infra` | 3.0 Infrastructure | 30 % |
| `certif/encor/q-assur.js` | `UPTIME_EXAM.encor.assur` | 4.0 Network Assurance | 10 % |
| `certif/encor/q-sec.js` | `UPTIME_EXAM.encor.sec` | 5.0 Security | 20 % |
| `certif/encor/q-auto.js` | `UPTIME_EXAM.encor.auto` | 6.0 Automation and Artificial Intelligence | 15 % |

L'application charge ces six fichiers seulement à l'ouverture de `#exam-encor`. Il n'y a rien à déclarer ailleurs :
ajouter une question au tableau suffit. Le nombre de questions de l'examen s'adapte à la banque : c'est le plus grand
nombre, 100 au plus, qui respecte les poids. Pour atteindre 100, il faut au moins 15, 10, 30, 10, 20 et 15 questions ;
viser trois à quatre fois plus pour que deux examens de suite soient différents.

## Format d'un fichier

```js
(function (G) {
'use strict';
const B = G.UPTIME_EXAM = G.UPTIME_EXAM || {}; B.encor = B.encor || {};
B.encor.infra = [
  { id: 'infra-001', pt: '3.1.a', see: 'encl2',
    q: "Énoncé, avec une `commande` si besoin.",
    code: ["SW1# show interfaces trunk", "", "Port        Mode         Encapsulation  Status"],
    o: [
      { t: "Une proposition fausse", why: "Pourquoi elle est fausse ici." },
      { t: "La bonne réponse", ok: 1, why: "Pourquoi elle est juste." },
      { t: "Une proposition fausse", why: "Pourquoi elle est fausse ici." },
      { t: "Une proposition fausse", why: "Pourquoi elle est fausse ici." },
    ] },
];
})(typeof window !== 'undefined' ? window : globalThis);
```

| Champ | Obligatoire | Contenu |
|---|---|---|
| `id` | oui | `<xdom>-` et trois chiffres (`infra-001`). **Stable** : la progression s'y réfère. Ne jamais renuméroter ni réutiliser l'identifiant d'une question supprimée ; une nouvelle question prend le numéro suivant. |
| `pt` | oui | Point du programme, au niveau le plus fin : `3.1.b`, ou `4.2` quand le point n'est pas découpé. |
| `see` | oui | Cours à revoir : identifiant `enc…` de `catalog.js`. |
| `q` | oui | Énoncé, terminé par une question. |
| `code` | non | Sortie ou configuration affichée en chasse fixe : tableau, une chaîne par ligne, espaces d'alignement compris, sans tabulation. 30 lignes au plus, 80 caractères par ligne de préférence. |
| `pick` | si plusieurs bonnes réponses | Nombre de bonnes réponses (`2` ou `3`). L'application affiche elle-même « Choisis-en deux » : ne pas l'écrire dans l'énoncé. |
| `o` | oui | 4 à 6 propositions. Avec plusieurs bonnes réponses, au moins 3 fausses (donc 5 propositions pour `pick: 2`). |
| `o[].t` | oui | Texte de la proposition. |
| `o[].ok` | sur les bonnes | `1`. Ne rien écrire sur les fausses. |
| `o[].why` | oui, sur **toutes** | Explication : pourquoi c'est juste, ou pourquoi c'est faux dans ce cas précis. |

Tous les textes sont du texte simple : pas de HTML. Seul balisage : `` `code` `` pour une commande, un mot-clé ou une valeur.
Utiliser des chaînes entre guillemets doubles ; pour un texte qui contient des guillemets doubles (JSON), des guillemets simples.

L'application **mélange l'ordre des propositions** à l'affichage. Une proposition ou une explication ne doit donc jamais
citer une position (« la réponse B ») ni renvoyer aux autres (« toutes les réponses », « aucune de ces réponses »).

## Règles de rédaction

1. **Questions originales.** Aucune question copiée, traduite ou reformulée depuis un examen réel, un recueil ou un site
   de « dumps ». Partir du programme officiel, des cours Uptime et de la documentation publique de Cisco.
2. **Exactitude.** IOS XE 17.x. Une seule lecture possible, une seule bonne réponse (ou exactement `pick`). Au moindre
   doute sur un comportement ou une sortie, vérifier dans la documentation Cisco ; si le doute reste, abandonner la question.
   Attention aux cas où une « fausse » proposition fonctionne aussi.
3. **Formes variées.** Dans chaque domaine, mélanger : scénario (un besoin, un choix), lecture d'une sortie `show`, d'un
   message ou d'une configuration, choix de la commande, dépannage (cause ou correction), comparaison. Au moins 40 % des
   questions avec un bloc `code` là où le programme dit « configure », « troubleshoot » ou « interpret ». Éviter la définition récitée.
4. **Verbe du programme.** « Describe » n'appelle pas une syntaxe pointue ; « configure and verify » et « troubleshoot » l'appellent.
5. **Propositions crédibles.** Chaque fausse proposition est une erreur que commet vraiment un apprenant. Pas de
   proposition absurde, pas de commande inventée, sauf si l'erreur de syntaxe est le sujet et que `why` le dit.
6. **Longueurs comparables.** La bonne réponse ne doit pas se repérer parce qu'elle est la plus longue ou la plus précise.
7. **Positions variées.** Répartir les bonnes réponses entre les positions 1 à 4 du fichier (environ un quart chacune).
8. **Explications utiles.** Chaque `why` apprend quelque chose : la règle, le mot de la sortie qui tranche, ou le cas où la
   proposition serait juste. Une à trois phrases. Pas de « Faux. » ni de répétition de la proposition.
9. **Langue.** Français, tutoiement évité dans l'énoncé, phrases courtes. Termes Cisco en anglais (trunk, root guard,
   feasible successor), commandes et sorties en anglais. Pas de piège de vocabulaire ni de double négation.
10. **Plusieurs réponses.** 10 à 20 % des questions. Pas de point partiel : tout doit être juste.
11. **Couverture.** Tous les points du domaine, en proportion de leur étendue. Le validateur liste les points sans question.
12. **Univers.** Entreprise Aurora, adresses privées ou de documentation (192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24),
    AS privés. Aucun logo, aucune mention d'une provenance officielle, aucune affirmation sur le contenu réel de l'examen.

## Validation

```sh
node tools/certif/check-exam.js certif/encor/q-infra.js   # un fichier
node tools/certif/check-exam.js                           # toute la banque
```

Le fichier est valide quand la dernière ligne est `EXAMEN OK : <fichier> (<n> questions)`. Le validateur refuse : structure ou
champ inconnu, identifiant mal formé ou en double, point du programme inexistant, cours absent du parcours, nombre de
propositions, `pick` incohérent, HTML, renvoi à une autre proposition, question en double, bonne réponse placée trop souvent
ou trop rarement à une position (10 à 45 % chacune), bonne réponse trop souvent la plus longue (45 % au plus). Il signale en
avertissement les longueurs très inégales, les blocs trop longs et les points sans question.
Il ne juge pas l'exactitude technique : relire chaque question comme un candidat, sans regarder `ok`.

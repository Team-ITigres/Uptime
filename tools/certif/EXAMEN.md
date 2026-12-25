# Banques de questions des examens blancs (ENCOR, ENARSI)

Ce document fixe le format des fichiers `certif/<certif>/q-<xdom>.js` et les règles d'écriture des questions, pour toutes les
certifications. `<certif>` est l'identifiant de `tracks` dans `catalog.js` : `encor` ou `enarsi`.
Le programme officiel, ses points et ses poids sont dans `tools/certif/ENCOR.md` ou `tools/certif/ENARSI.md` : le lire d'abord.
Exemples à imiter : les questions déjà présentes dans les fichiers, surtout ceux d'ENCOR.

## Fichiers

**ENCOR 350-401** (120 minutes, 100 questions au plus)

| Fichier | Tableau rempli | Domaine | Poids |
|---|---|---|---|
| `certif/encor/q-arch.js` | `UPTIME_EXAM.encor.arch` | 1.0 Architecture | 15 % |
| `certif/encor/q-virt.js` | `UPTIME_EXAM.encor.virt` | 2.0 Virtualization | 10 % |
| `certif/encor/q-infra.js` | `UPTIME_EXAM.encor.infra` | 3.0 Infrastructure | 30 % |
| `certif/encor/q-assur.js` | `UPTIME_EXAM.encor.assur` | 4.0 Network Assurance | 10 % |
| `certif/encor/q-sec.js` | `UPTIME_EXAM.encor.sec` | 5.0 Security | 20 % |
| `certif/encor/q-auto.js` | `UPTIME_EXAM.encor.auto` | 6.0 Automation and Artificial Intelligence | 15 % |

**ENARSI 300-410** (90 minutes, 75 questions au plus)

| Fichier | Tableau rempli | Domaine | Poids | Cible |
|---|---|---|---|---|
| `certif/enarsi/q-route.js` | `UPTIME_EXAM.enarsi.route` | 1.0 Layer 3 Technologies | 35 % | 70 |
| `certif/enarsi/q-vpn.js` | `UPTIME_EXAM.enarsi.vpn` | 2.0 VPN Technologies | 20 % | 40 |
| `certif/enarsi/q-sec.js` | `UPTIME_EXAM.enarsi.sec` | 3.0 Infrastructure Security | 20 % | 40 |
| `certif/enarsi/q-serv.js` | `UPTIME_EXAM.enarsi.serv` | 4.0 Infrastructure Services | 25 % | 50 |

Soit 200 questions pour ENARSI. Ces cibles remplacent celles écrites dans `ENARSI.md`.

L'application charge les fichiers d'une certification seulement à l'ouverture de `#exam-<certif>`. Ajouter une question à un
fichier déjà publié suffit : rien à déclarer. Le nombre de questions de l'examen s'adapte à la banque : c'est le plus grand
nombre qui respecte les poids, dans la limite d'un examen complet, calculée sur la durée (100 questions pour 120 minutes, 75 pour
90). Pour l'atteindre, il faut au moins 15, 10, 30, 10, 20 et 15 questions pour ENCOR, et 26, 15, 15 et 19 pour ENARSI ;
viser environ trois fois plus pour que deux examens de suite soient différents.

**Publier un nouveau fichier** : `BANKS`, en tête de `app/exam.js`, liste les domaines dont le fichier existe (`enarsi: ['serv']`).
Y ajouter le domaine en même temps que son fichier, puis écrire `ALL` quand la banque est complète. Un domaine non listé s'affiche
« Questions à venir » et l'examen porte sur les autres. Une certification absente de `BANKS` affiche « Examen blanc : bientôt ».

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
| `pt` | oui | Point du programme, au niveau le plus fin : `3.1.b`, ou `4.2` quand le point n'est pas découpé. ENARSI seulement : un point découpé est accepté sans lettre (`1.9` pour EIGRP en VRF, `1.11` pour BGP en VRF-Lite), avec un avertissement ; à réserver à ce qu'aucune lettre ne couvre. |
| `see` | oui | Cours à revoir : identifiant d'un cours du même parcours dans `catalog.js` : `enc…` pour ENCOR, `ena…` pour ENARSI. |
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
   ENARSI est un examen de dépannage (18 points sur 25) : partir d'un symptôme et d'une sortie, demander la cause ou la correction.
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
node tools/certif/check-exam.js certif/enarsi/q-serv.js   # un fichier (certification déduite du dossier)
node tools/certif/check-exam.js encor                     # toute la banque d'une certification
node tools/certif/check-exam.js enarsi /tmp/q-serv.js     # un fichier rangé ailleurs
node tools/certif/check-exam.js                           # toutes les banques (un fichier absent est une erreur)
```

Le fichier est valide quand la dernière ligne est `EXAMEN OK : <fichier> (<n> questions)`. Le validateur refuse : structure ou
champ inconnu, identifiant mal formé ou en double, point du programme inexistant, cours absent du parcours, nombre de
propositions, `pick` incohérent, HTML, renvoi à une autre proposition, question en double, bonne réponse placée trop souvent
ou trop rarement à une position (10 à 45 % chacune), bonne réponse trop souvent la plus longue (45 % au plus). Il signale en
avertissement les longueurs très inégales, les blocs trop longs et les points sans question.
Il ne juge pas l'exactitude technique : relire chaque question comme un candidat, sans regarder `ok`.

## CISSP
Banque `certif/cissp/q-<xdom>.js` : 400 questions (`gov` 64, `actif` 40, `archi` 52, `net` 52, `iam` 52, `test` 48, `ops` 52, `dev` 40), au moins 3 par point. Programme et règles : `tools/certif/CISSP.md` (sections « L'entraînement final » et « Règles propres à ce chantier »). `pt` porte le numéro officiel (`4.1`), `see` un cours `cis…` ou un prérequis. Sources : NIST, ISC2, RFC, OWASP, CISA, textes de loi, à la place de Cisco ; pas de contrainte IOS XE. Questions de jugement (BEST, MOST, FIRST) avec un critère de choix explicite dans l'énoncé. Jusqu'au 14 avril 2027, aucune question sur une notion présente seulement dans le programme 2027.

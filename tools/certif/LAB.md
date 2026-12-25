# Lab blanc CCIE : contrat des auteurs de contenu

Ce document fixe le format des scénarios Design (`certif/ccie/des-<n>.js`) et des sections Deploy, Operate and Optimize
(`certif/ccie/doo-<xdom>-<n>.js`). Le programme, les poids et les décisions sont dans `tools/certif/CCIE.md` : le lire d'abord.
Le socle est dans `app/lab.js` (calcul), `app/views/lab.js` (vue) et `app/views/mission.js` (option « mode lab ») : un auteur n'y touche pas,
sauf une ligne de `FILES`. Exemples à lire avant d'écrire : `certif/ccie/des-1.js` et `certif/ccie/doo-net-1.js` (amorces, courtes, à remplacer).

## Le lab, vu par l'apprenant

| Partie | Fichier | Durée seule | Points |
|---|---|---|---|
| Module Design | `des-<n>.js` | 90 min | ceux des questions, ramenés en % |
| 1.0 Network Infrastructure | `doo-net-<n>.js` | 45 min | 30 |
| 2.0 Software-Defined Infrastructure | `doo-sdi-<n>.js` | 40 min | 25 |
| 3.0 Transport Technologies and Solutions | `doo-trans-<n>.js` | 25 min | 15 |
| 4.0 Infrastructure Security and Services | `doo-serv-<n>.js` | 20 min | 15 |
| 5.0 Infrastructure Automation and Programmability | `doo-auto-<n>.js` | 20 min | 15 |

- **Lab complet n° n** : `des-<n>` (1 h 30), pause libre, puis les cinq `doo-*-<n>` sous un seul chronomètre de 2 h 30. Il faut les six fichiers publiés.
- Chaque partie publiée se lance aussi seule. Les durées et les poids sont dans le code : ne pas les écrire dans les fichiers.
- Rien n'est corrigé avant le bilan. Une section est évaluée une seule fois, à la remise ou à la fin du temps. Chaque tâche ou question vaut tout ou rien.
- Note globale : chaque module compte selon sa durée (1 h 30 et 2 h 30). Repères maison : 80 % au total, 65 % dans chaque module.

## Déclarer un fichier

Dans `app/lab.js` : `const FILES = { 'des-1': ON, 'doo-net-1': DRAFT, … }`.
- `DRAFT` : amorce ou brouillon. Visible seulement en mode développeur. `ON` : publié, visible de tous.
- Tant qu'aucun fichier n'est `ON`, la page `#cert-ccie` affiche « Lab blanc : bientôt ». Un seul `ON` suffit à ouvrir la page du lab.
- Un fichier déclaré mais absent ou illisible bloque toute la page du lab : déclarer le fichier en même temps qu'on l'ajoute.
- `draft: 1` dans les données affiche « Amorce » et assouplit le validateur. Le retirer avant de passer à `ON`.
- Un fichier publié ne se renumérote pas, et l'ordre de ses tâches ou l'`id` de ses questions ne change plus : l'historique s'y réfère.

## Valider et jouer

```sh
node tools/certif/check-lab.js certif/ccie/doo-net-1.js   # un fichier ; sans argument : tout certif/ccie/
```
Le fichier est valide quand la dernière ligne est `LAB OK : …`. Lire aussi les avertissements : une commande de la solution refusée par le
simulateur, par exemple. Le validateur ne juge ni l'exactitude technique, ni les contournements : les essayer à la main.

Jouer dans le navigateur : ouvrir `index.html`, taper `localStorage.setItem('uptime-dev', '1')` dans la console du navigateur, recharger, puis aller à `#lab-ccie`.
- En mode développeur, un lab complet se lance même avec une partie des sections.
- `Uptime.lab.run().end = Date.now() + 5000` : fin du temps dans cinq secondes.
- `#lab-ccie-sol-net-1` : la correction de la section, avec coches et solution à rejouer (hors lab en cours).

À vérifier au moins : 1280 px en clair, 390 px en sombre, F5 en pleine section, remise, bilan, solution rejouée, aucune erreur JavaScript.

## Scénario Design : `des-<n>.js`

```js
(function (G) {
'use strict';
const L = G.UPTIME_LAB = G.UPTIME_LAB || {}; L.ccie = L.ccie || {};
L.ccie['des-2'] = {
  title: 'Un stade de plus',
  docs: [
    { id: 'karim', t: 'Courriel de Karim', body: [ /* blocs */ ] },
    { id: 'secours', t: 'Second courriel de l\'opérateur', at: 'q4', body: [ /* … */ ] },   // arrive avec la question q4
  ],
  qs: [
    { id: 'q1', pt: '1.4.c', see: 'cciigp', pts: 2, q: 'Question ?', o: [ { t: '…', ok: 1, why: '…', ref: ['karim', 'phrase exacte'] }, … ] },
    { id: 'q4', pt: '1.2.k', see: 'cciroute', pts: 3, pick: 2, q: 'Question ?', o: [ … ] },
    { id: 'q5', pt: '1.4.c', see: 'cciigp', pts: 3, q: 'Question ?', opts: ['ABR', 'ASBR', …], rows: [ { t: 'S1', a: 0, why: '…', ref: [ … ] }, … ] },
  ],
};
})(typeof window !== 'undefined' ? window : globalThis);
```

**Documents.** `id` en minuscules, `t` titre court (il sert d'onglet), `at` facultatif (id de la question avec laquelle il arrive), `body` : une liste de blocs.

| Bloc | Forme |
|---|---|
| Paragraphe | `'texte'` |
| En-tête de courriel | `{ meta: [['De', 'Karim, DSI'], ['Objet', '…']] }` |
| Liste | `{ list: ['…', '…'] }` |
| Tableau | `{ table: { head: ['…'], rows: [['…']] } }` |
| Configuration ou sortie | `{ code: ['ligne', …] }`, sans tabulation |
| Schéma | `{ svg: '<svg viewBox="0 0 560 210" …>…</svg>', alt: 'description' }`. Classes prêtes, claires et sombres : `n` (boîte), `l` (lien), `text` et `text.s` (petit). Aucune couleur en dur, ni image, ni lien, ni logo. `alt` s'affiche sous le schéma : tout ce qui compte y est écrit. |

**Questions.**

| Champ | Contenu |
|---|---|
| `id` | `q1`, `q2`… dans l'ordre du scénario |
| `pt` | point du programme, au niveau le plus fin (`1.2.k`, ou `3.1`). Il décide du domaine dans le bilan. |
| `see` | cours `cci*` à revoir |
| `pts` | 1 à 3 en général. Jamais affiché avant le bilan. |
| `q`, `code` | énoncé, et bloc de lignes facultatif |
| `o`, `pick` | choix unique : 4 à 6 propositions, une seule `ok: 1`, pas de `pick`. Choix multiple : `pick` égal au nombre de bonnes réponses (2 ou 3), deux fausses au moins. |
| `opts`, `rows` | association : `opts`, au moins 3 textes simples ; `rows`, au moins 3 lignes, `a` = rang dans `opts` (0 pour le premier). Une proposition peut servir plusieurs fois ou jamais. |
| `why`, `ref` | sur **chaque** proposition et chaque ligne, juste ou fausse. `ref: [document, phrase]` : la phrase doit se trouver mot pour mot dans un seul bloc (ou une cellule) d'un document **déjà arrivé**. |

Texte simple partout, avec `` `code` ``. Aucun HTML. L'ordre des propositions est mélangé à l'affichage : ne jamais citer une position.

**Rédaction** (en plus d'`EXAMEN.md`, dont les règles s'appliquent)
- Une vingtaine de questions (16 à 24) sur **un** scénario suivi : les décisions s'enchaînent, et une question peut révéler le choix de la précédente (il n'y a pas de retour).
- 5 à 9 documents courts, dont 2 au moins arrivent en route et changent la donne : contrainte nouvelle, chiffre corrigé, budget réduit.
- Les propositions fonctionnent toutes, ou presque ; une seule respecte **toutes** les exigences. La phrase citée en `ref` est celle qui écarte la proposition.
- Les cinq domaines sont couverts, à peu près selon leur poids. IPv4 et IPv6 partout où le sujet le permet.
- Les trois formes : environ 60 % de choix unique, 20 % de choix multiple, 20 % d'association.

## Section DOO : `doo-<xdom>-<n>.js`

```js
L.ccie['doo-net-2'] = {
  title: 'La billetterie du stade',
  engine: 'cciroute',                 // cours publié du même domaine
  build: () => ({                     // la mission, au format de labs.js
    brief: '<p>…</p>',                // HTML simple : p, ul, li, b, code, blockquote, table
    routers: { … }, links: [ … ],     // et tout ce que lit createLab du moteur
    firstWindow: 'topo',              // facultatif : 'topo', 't:<terminal>', 'c:<console>'
    objectives: [
      { t: 'Énoncé de la tâche, en texte simple.', pts: 10, pt: '1.2.k', see: 'cciroute', why: 'Ce qu\'il fallait faire, avec du `code`.', c: (L, A) => true },
      { t: 'Ne casse rien : …', pts: 4, pt: '1.2.d', see: 'cciroute', keep: 1, why: '…', c: (L, A) => true },
    ],
    solution: { SIEGE: 'enable\nconfigure terminal\n…' }, solOrder: ['SIEGE'],
    // ou, avec une console : solutionSteps: ['Étape (HTML)…'], solve: (L, A) => { … }
  }),
};
```

- **`build` est une fonction** parce que le fichier est chargé sur l'accueil, avant le moteur. L'espace de noms du cours (`G.CRT`…) ne s'utilise que dans `build` et dans les
  fonctions qu'elle contient. Elle renvoie un objet neuf à chaque appel, toujours le même : la sauvegarde d'état est relue avec une nouvelle définition.
- Interdits dans `build` : `id`, `n`, `title`, `level`, `mins`, `hints`.
- `L` et `A` sont l'état et l'`api` du moteur, comme dans les missions du cours.
- **`keep: 1`** : tâche « ne pas casser l'existant ». Vraie au départ et après la solution. Elle ne rapporte ses points que si une autre tâche de la section est réussie,
  sinon une section jamais travaillée en gagnerait. L'interface le dit à l'apprenant.
- Toutes les autres tâches sont fausses au départ. Le total fait exactement 30, 25, 15, 15 ou 15 points.
- `solution` et `solve` peuvent coexister : le validateur joue les deux.
- La sauvegarde d'état ne dépasse pas 250 Ko (les missions 8 des cours en font 22 à 90).

**Rédaction**
- 4 à 8 tâches rédigées comme un cahier des charges, contraintes comprises (« sans route statique », « sans toucher à DEPOT »). Au moins une **panne à trouver**,
  une **construction** et une tâche **« ne pas casser »**. Tout tient dans la durée du domaine, pour quelqu'un qui connaît le cours.
- La tâche dit le résultat attendu, jamais la commande. Le brief donne le symptôme, pas la cause. Aucun indice nulle part.
- Une tâche ne dépend pas d'une autre plus que nécessaire : tout ou rien, donc une tâche longue se coupe en deux.
- Un objectif lit **l'état du réseau** (voisin, route, flux, compteur), jamais la frappe ni un nom choisi par l'apprenant. Toute solution conforme passe ; tout contournement interdit échoue.
  Essayer à la main au moins deux contournements par tâche.
- Ne pas s'appuyer sur ce qui s'efface tout seul (cache, minuterie, journal) : le temps passe entre la dernière commande et l'évaluation, parfois des heures.
- `why` explique la cause et la correction en deux phrases : c'est ce que lit l'apprenant qui a manqué la tâche.
- Les cinq sections racontent la même entreprise (Aurora) et le même moment, mais leurs réseaux ne communiquent pas : ne jamais faire dépendre une section d'une autre.
- 3.3.a est « troubleshoot » : une tâche DMVPN part d'un nuage déjà configuré et en panne.
- Tout est original : aucune tâche d'examen, aucun site de « dumps ». IOS XE 17.9, SD-WAN 20.9, DNA Center 2.3. Adresses privées ou de documentation, AS privés, aucun logo.

**Ce que voit l'apprenant** : le brief, les tâches et leurs points, le temps restant, les terminaux et consoles. Ni coche, ni pastille d'état sur les onglets. Le schéma est figé sur
l'**état de départ** : ses couleurs montrent donc les pannes initiales. Vérifier qu'il ne donne pas la réponse ; certains moteurs ont un réglage (`blind: true` dans `ccimpls`,
`view` dans `ccisec`, `cciserv` et `cciops`). Les consoles, elles, restent vivantes.

## Moteurs

Vérifié dans Node le 25/12/2026 : les seize moteurs chargés dans la même page, les 8 missions de chaque cours créées sous un identifiant inventé, résolues, sauvegardées, reprises
et réévaluées, sans aucun écart. Tous ont `createLab`, `snapshot` (une chaîne JSON) et `restore`. `cciapi` n'était pas encore publié.
La forme exacte de la définition est dans le commentaire au-dessus de `createLab` (`courses/<id>/sim.js`) ; le meilleur modèle est la mission 8 du cours, rédigée comme une section de lab.
Les petites fonctions d'écriture des configurations de `labs.js` sont privées, sauf mention : recopier celles dont on a besoin.

**Équipements libres** : noms, liens et adresses au choix.

| Cours | Espace | Définition lue par `createLab` | À savoir |
|---|---|---|---|
| `cciroute` | `G.CRT` | `routers: { NOM: { phy: ['Gi0/0/0'], cfg, sw, off } }`, `links: [['A:Gi0/0/0', 'B:Gi0/0/0', { via, a, b, t, mtu, gap }]]`, `hosts: [{ n, r, ifn, ip, gw, ip6, gw6 }]`, `after(L, NS)`, `pos`, `hpos`, `vc`, `tag` | `cfg` en IOS. Une ligne refusée au démarrage n'arrête pas : relire avec `show run`. Coupures : `A.whatIf`, `A.cut`. `init` contre `G.CRT.runText(r)` : routeur intact. |
| `cciigp` | `G.CIG` | `routers: { nom: { ifs: { Gi1: { ip: 'a/l', v6, ll, bw, dly, shut, up } }, cfg } }`, `links`, `stubs`, `show`, `watch`, `churn`, `areas`, `pos` | `show` choisit les protocoles affichés (`o2`, `a4`, `a6`, `e4`, `e6`). Pas de `tick`. |
| `ccibgp` | `G.CBGP` | `routers: { NOM: { ifs: { …: { ip, ip6, ll, vrf } }, cfg, ro, old } }`, `links`, `pos`, `side`, `ases`, `tag` | `ro: true` : routeur en lecture seule (opérateur). Politiques sortantes appliquées au bout d'une minute, ou par `clear … soft out`. |
| `ccimcast` | `G.XMC` | `routers: { NOM: { ifs, cfg } }`, ou `{ kind: 'switch', vlan, ports }`, ou `{ kind: 'host', ip, ip6, send, want }`, `hosts`, `links`, `lans`, `pos` | OSPF actif d'office sur les interfaces (`ospf: false`, `ospf6: false` pour l'éviter). |
| `ccimpls` | `G.CMPL` | `routers: { NOM: { phy, cfg, off } }`, `links`, `hosts`, `pos`, `zones`, `vc`, `blind` | 14 routeurs jouent encore bien. Pas de `tick`. |
| `ccidmvpn` | `G.CDMV` | `routers: { NOM: { phy, cfg } }`, `infra` (sans terminal), `links`, `hosts`, `hubs`, `cloud`, `start(L, api)`, `pos`, `hpos` | Une ligne de `cfg` invalide lève une exception. Bascule mesurée par `A.after` et `A.loss`. |

**Équipements d'un catalogue** : les noms viennent d'une liste du moteur, la configuration est libre. Un autre nom fait échouer la création ou disparaît sans un mot.

| Cours | Espace | Définition | Noms acceptés |
|---|---|---|---|
| `ccicampus` | `G.CCAM` | `routers`, `net: { devs, links: [[sw, port, sw, port]], cfg: { nom: 'IOS' }, flows }`, `vlan`, `pos` | `HW` et `HOSTS` de `sim.js` : `coeur1`, `dist1`, `dist2`, `pile1`, `acc1` à `acc3`, `presse1`, `mini-sw`. Le VLAN et l'adresse prévue des postes sont fixes. |
| `ccisec` | `G.CSC` | `routers`, `net: { devs, hosts, segs, cfg, adj, routes, traffic, … }`, `pos`, `seg`, `view` | `HW` : `rt-siege01`, `rt-siege02`, `rt-stade01`, `rt-oper01`, `rt-oper02`, `sw-acces01`, `sw-dist01` ; postes : `HOSTS`. Aides : `G.CSC.LAB`. |
| `cciserv` | `G.CSRV` | `routers`, `net: { devs, hosts, segs, sw, cfg, late, warm, at, init(L) }`, `pos`, `seg`, `view` | `HW` : `rt-siege01`, `rt-siege02`, `rt-bout01`, `sw-siege01`, `sw-stade01`… ; postes libres (`mac`, `os`, `dhcp`, `ip`, `v6`…). |
| `cciqos` | `G.CQOS` | `routers`, `net: { devs, ios: { nom: 'IOS' }, flows: { VL4: {} }, via, wan, core, sdwan, sdacl }`, `kind` | `RT` : `rt-siege`, `rt-lyon`, `rt-nantes`, `pe-paris`, `pe-lyon` ; `SW` : `sw-siege`, `sw-lyon` ; flux : `FLOWS`. Topologie fixe ; `via` vaut `'wan'` ou `'mpls'`. Évaluation lente (jusqu'à 0,3 s). Configurations de référence : `G.CQOS.CFG`. |
| `cciops` | `G.COPS` | `routers`, `net: { devs, hosts, links, cfg, run, traffic, past, age, now }`, `pos`, `view` | `HW` : `rt-siege01`, `rt-stade01`, `op-a`, `op-b`, `sw-coeur01`, `sw-acces07`, `sw-dist01`, `sw-stade01` ; postes : `HOSTS`. Modèles de réseau : `G.COPS.NET`. |
| `cciauto` | `G.CAUT` | `routers`, `parc`, `devs`, `links`, `hosts`, `fs`, `dirs`, `init(L, X)`, `base` | Parc par défaut `PARC` (`rt-ligue`, `rt-nord`, `sw-nord`, `rt-cap`), remplaçable par `parc`. Le poste `ctrl` a un vrai interpréteur Python. Objectifs lents quand ils rejouent un incident (`A.what`, jusqu'à 0,7 s). |

**Réseau construit par le moteur** : on choisit les équipements présents et les réglages, puis on abîme avec `fault`. Une définition nouvelle est une variante de ce réseau.

| Cours | Espace | Définition | À savoir |
|---|---|---|---|
| `ccisda` | `G.CSD` | `routers: { 'EN-01': {}, 'PC-LEA': { kind: 'host' } }`, `extra`, `hosts`, `hostOpt`, `blank`, `fiabOff`, `cpMode`, `flood`, `mcast`, `transit`, `streams`, `fault(L, api)`, `consoles: ['dnac']`, `pos` | Noms de `DEVS` et `HOSTS`. Sites siège, stade, boutique. Actions de la console : `G.CSD` et `A.act`, à utiliser dans `solve`. |
| `ccisdaop` | `G.CSO` | comme `ccisda`, plus `pools`, `auth`, `wan`, `l2h`, `anchor`, `traf`, `spares`, `lost` | Noms de `DEVS` et `HOSTS`. Sites siège, stade, entrepôt. |
| `ccisdwan` | `G.CCSW` | `routers: { 'SIEGE-E1': {}, vsmart01: {} }`, `consoles: ['mgr']`, `world: () => ({ edges, nbrs, ctl, policies, … })` | `world` s'écrit avec `NS.world([noms], retouches, plus)`, `NS.device`, `NS.edgeCfg`. Noms de `NS.DBASE`. Pas de `tick`. |
| `ccisdwpol` | `G.CPOL` | comme `ccisdwan`, avec `svcs`, `flows`, `lists`, `sla`, `policies` | Mêmes aides ; `NS.DBASE` n'a pas les mêmes équipements (pas d'AWS-E1). Pas de `tick`. |

**`api` des objectifs.** Lire l'objet `api` de `sim.js` (ou d'`engine.js`), et surtout les objectifs de `labs.js`. Les plus utiles :

| Cours | Fonctions |
|---|---|
| `cciroute` | `nbr adj rib src code table flow both none bulk detect bfd inj saved whatIf cut` |
| `cciigp` | `nbr eig enbr route code via path scope sia conv churn whatIf same noStatic` |
| `ccibgp` | `est best paths adv rib path groups cond orf shares whatIf saved noStatic` |
| `ccimcast` | `rp how rx only mr oil rpf dr querier msdp snoop copied whatIf saved` |
| `ccicampus` | `reach oper carried fwd rootOf role po udld mtu util sim err saved` |
| `ccisda`, `ccisdaop` | `adj sess reg ok ok6 exits bgp flood sgtOf rate whatIf saved` ; `ses tcp pol` (`ccisdaop`) |
| `ccisdwan`, `ccisdwpol` | `ctl omp bfd rib route sent learnt path both split whatIf synced` ; `svc exit natExit untouched` (`ccisdwpol`) |
| `ccimpls` | `lsp ldp est rib vpnIn host both big path whatIf intact saved noStatic` |
| `ccidmvpn` | `reg nhs sa eg host host6 path direct direct6 after loss clean saved` |
| `ccisec` | `ok flow spoof lease plug nb ssh cp loss cpu try saved` |
| `cciserv` | `can saw via gw loss leads slaac dhcp6 leaseOf conflicts what saved same` |
| `cciqos` | `fl mos inClass leaf prio obs pol bloat health saved` |
| `cciops` | `login flow got traps cap sla trk exp snmp what saved` |
| `cciauto` | `reach both nbrs saved gs json yaml xml jinja run2 what` |

Un « et si… ? » (`whatIf`, `what`, `after`, `cut`) travaille sur une copie : c'est la bonne façon d'évaluer une bascule sans toucher à l'état de l'apprenant.
